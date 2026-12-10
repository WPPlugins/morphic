<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Store
{
    public const PAGE_DEFAULT = 100;
    public const PAGE_MAX = 500;
    public const MANY_MAX = 100;
    public const COUNT_CAP = 10000;
    private const COLUMNS = 'id, type, v, root, parent, rev, created, updated, actor, deleted, data';

    private static ?self $instance = null;
    private \wpdb $db;
    private Registry $registry;
    private Validator $validator;
    private int $depth = 0;
    private bool $bulk = false;
    private array $touched = [];
    private array $pendingOps = [];
    private array $pendingCounts = [];
    private array $t = [];
    private const RETRY_ERRORS = ['Record has changed since last read', 'Deadlock found'];
    private const ATTEMPTS = 3;
    private const MEMO_MAX = 2000;
    private array $memo = [];
    private static ?bool $readCommitted = null;
    private string $lastDbError = '';

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    private function __construct()
    {
        global $wpdb;
        $this->db = $wpdb;
        $this->db->suppress_errors(true);
        $this->registry = Registry::instance();
        $this->validator = new Validator($this->registry);
        foreach (['node', 'edge', 'idx', 'uniq', 'seq', 'op', 'text', 'meta'] as $name) {
            $this->t[$name] = Schema::table($name);
        }
    }

    public function registry(): Registry
    {
        return $this->registry;
    }

    public function table(string $name): string
    {
        return $this->t[$name] ?? Schema::table($name);
    }

    public function db(): \wpdb
    {
        return $this->db;
    }

    public function atomic(callable $work)
    {
        if ($this->depth > 0) {
            return $this->transaction($work);
        }
        for ($attempt = 1; ; $attempt++) {
            $this->lastDbError = '';
            try {
                return $this->transaction($work);
            } catch (Failure $e) {
                if ($attempt >= self::ATTEMPTS || !$this->retryable()) {
                    throw $e;
                }
                usleep(random_int(5000, 25000) * $attempt);
            }
        }
    }

    private function transaction(callable $work)
    {
        if ($this->depth === 0) {
            if ($this->readCommitted()) {
                $this->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
            }
            $this->exec('START TRANSACTION');
            $this->touched = [];
            $this->pendingOps = [];
            $this->pendingCounts = [];
        }
        $this->depth++;
        try {
            $result = $work();
        } catch (\Throwable $e) {
            $this->depth = 0;
            $this->db->query('ROLLBACK');
            $this->touched = [];
            $this->pendingOps = [];
            $this->pendingCounts = [];
            throw $e;
        }
        $this->depth--;
        if ($this->depth === 0) {
            try {
                $this->flushPending();
            } catch (\Throwable $e) {
                $this->db->query('ROLLBACK');
                $this->touched = [];
                $this->pendingOps = [];
                $this->pendingCounts = [];
                throw $e;
            }
            $this->exec('COMMIT');
            $this->invalidate();
        }
        return $result;
    }

    private function retryable(): bool
    {
        foreach (self::RETRY_ERRORS as $needle) {
            if (str_contains($this->lastDbError, $needle)) {
                return true;
            }
        }
        return false;
    }

    private function isMysql(): bool
    {
        return !(defined('DB_ENGINE') && DB_ENGINE === 'sqlite') && !class_exists('WP_SQLite_DB', false);
    }

    private function readCommitted(): bool
    {
        if (self::$readCommitted === null) {
            $format = $this->isMysql() ? $this->db->get_var('SELECT @@SESSION.binlog_format') : null;
            self::$readCommitted = $this->isMysql() && strtoupper((string) $format) !== 'STATEMENT';
        }
        return self::$readCommitted;
    }

    private function invalidate(): void
    {
        foreach ($this->touched['ids'] ?? [] as $id => $_) {
            $this->forget((string) $id);
        }
        foreach ($this->touched['types'] ?? [] as $type => $_) {
            self::bump($type);
        }
        $this->touched = [];
    }

    private function cached(array $ids): array
    {
        if (wp_using_ext_object_cache()) {
            $found = wp_cache_get_multiple(array_map(fn ($id) => 'n:' . $id, $ids), 'morphic');
            $out = [];
            foreach ($ids as $id) {
                $row = $found['n:' . $id] ?? false;
                if (is_array($row)) {
                    $out[$id] = $row;
                }
            }
            return $out;
        }
        return array_intersect_key($this->memo, array_flip($ids));
    }

    private function remember(array $rows): void
    {
        if (wp_using_ext_object_cache()) {
            $set = [];
            foreach ($rows as $row) {
                $set['n:' . $row['id']] = $row;
            }
            if ($set) {
                wp_cache_set_multiple($set, 'morphic');
            }
            return;
        }
        foreach ($rows as $row) {
            unset($this->memo[$row['id']]);
            $this->memo[$row['id']] = $row;
        }
        if (count($this->memo) > self::MEMO_MAX) {
            $this->memo = array_slice($this->memo, -self::MEMO_MAX, null, true);
        }
    }

    private function forget(string $id): void
    {
        wp_cache_delete('n:' . $id, 'morphic');
        unset($this->memo[$id]);
    }

    public static function generation(string $type): int
    {
        $gen = wp_cache_get('g:' . $type, 'morphic');
        if ($gen === false) {
            $gen = Clock::now();
            wp_cache_set('g:' . $type, $gen, 'morphic');
        }
        return (int) $gen;
    }

    private static function bump(string $type): void
    {
        wp_cache_set('g:' . $type, Clock::now() . random_int(0, 999), 'morphic');
    }

    public function touch(string $id, ?string $type = null): void
    {
        $this->touched['ids'][$id] = true;
        if ($type !== null) {
            $this->touched['types'][$type] = true;
        }
    }

    public function exec(string $sql)
    {
        $result = $this->db->query($sql);
        if ($result === false) {
            throw $this->dbFailure();
        }
        return $result;
    }

    public function rows(string $sql): array
    {
        $rows = $this->db->get_results($sql, ARRAY_A);
        if ($this->db->last_error !== '') {
            throw $this->dbFailure();
        }
        return $rows ?? [];
    }

    public function one(string $sql): ?array
    {
        $rows = $this->rows($sql);
        return $rows[0] ?? null;
    }

    public function str($value): string
    {
        return $value === null ? 'NULL' : "'" . $this->db->_real_escape((string) $value) . "'";
    }

    public function bin(string $bytes): string
    {
        return $bytes === '' ? "''" : "UNHEX('" . bin2hex($bytes) . "')";
    }

    public function in(array $values): string
    {
        return '(' . implode(',', array_map([$this, 'str'], array_values($values))) . ')';
    }

    public static function limit($limit): int
    {
        if ($limit === null || $limit === '') {
            return self::PAGE_DEFAULT;
        }
        $limit = (int) $limit;
        if ($limit < 1 || $limit > self::PAGE_MAX) {
            /* translators: %d: maximum page size */
            throw Failure::invalid('limit', 'range', sprintf(__('limit is 1 to %d', 'morphic'), self::PAGE_MAX));
        }
        return $limit;
    }

    public static function cursor(array $position): string
    {
        return rtrim(strtr(base64_encode((string) wp_json_encode($position)), '+/', '-_'), '=');
    }

    public static function position(?string $cursor): ?array
    {
        if ($cursor === null || $cursor === '') {
            return null;
        }
        $decoded = json_decode((string) base64_decode(strtr($cursor, '-_', '+/')), true);
        if (!is_array($decoded)) {
            throw Failure::invalid('cursor', 'format', __('cursor is not one this server issued', 'morphic'));
        }
        return $decoded;
    }

    public function wire(array $row): array
    {
        $data = json_decode((string) $row['data'], true);
        $invalid = !is_array($data);
        $data = $invalid ? [] : $data;
        $v = (int) $row['v'];
        if (!$invalid && $this->registry->has($row['type'], 'node')) {
            $manifest = $this->registry->get($row['type']);
            if ($v < $manifest->v) {
                $data = $this->registry->upgrade($manifest, $v, $data);
                $v = $manifest->v;
            }
        }
        $node = [
            'id' => $row['id'],
            'type' => $row['type'],
            'v' => $v,
            'root' => $row['root'],
            'parent' => $row['parent'],
            'rev' => (int) $row['rev'],
            'created' => (int) $row['created'],
            'updated' => (int) $row['updated'],
            'actor' => $row['actor'],
            'deleted' => $row['deleted'] === null ? null : (int) $row['deleted'],
            'data' => $data,
        ];
        if ($invalid) {
            $node['invalid'] = true;
        }
        return $node;
    }

    private function fetch(string $id): ?array
    {
        $hit = $this->cached([$id]);
        if (isset($hit[$id])) {
            return $hit[$id];
        }
        $row = $this->one('SELECT ' . self::COLUMNS . " FROM {$this->t['node']} WHERE id = " . $this->str($id));
        if ($row !== null) {
            $this->remember([$row]);
        }
        return $row;
    }

    private function locked(string $id): ?array
    {
        return $this->one('SELECT ' . self::COLUMNS . " FROM {$this->t['node']} WHERE id = " . $this->str($id) . ' FOR UPDATE');
    }

    public function get(string $id, bool $bin = false): array
    {
        if (!Id::valid($id)) {
            /* translators: %s: node id */
            throw Failure::notFound(sprintf(__('node %s', 'morphic'), $id));
        }
        $row = $this->fetch($id);
        if ($row === null || ($row['deleted'] !== null && !$bin)) {
            /* translators: %s: node id */
            throw Failure::notFound(sprintf(__('node %s', 'morphic'), $id));
        }
        return $this->wire($row);
    }

    public function getMany(array $ids, bool $bin = false): array
    {
        $ids = array_values(array_unique(array_filter($ids, fn ($id) => is_string($id) && Id::valid($id))));
        $out = [];
        foreach (array_chunk($ids, self::MANY_MAX) as $chunk) {
            $hits = $this->cached($chunk);
            $rows = [];
            $missing = [];
            foreach ($chunk as $id) {
                if (isset($hits[$id])) {
                    $rows[$id] = $hits[$id];
                } else {
                    $missing[] = $id;
                }
            }
            if ($missing) {
                $fresh = [];
                foreach ($this->rows('SELECT ' . self::COLUMNS . " FROM {$this->t['node']} WHERE id IN " . $this->in($missing)) as $row) {
                    $rows[$row['id']] = $row;
                    $fresh[] = $row;
                }
                if ($fresh) {
                    $this->remember($fresh);
                }
            }
            foreach ($chunk as $id) {
                if (isset($rows[$id]) && ($bin || $rows[$id]['deleted'] === null)) {
                    $out[$id] = $this->wire($rows[$id]);
                }
            }
        }
        return $out;
    }

    public function page(array $rows, int $limit, callable $position): array
    {
        $next = null;
        if (count($rows) > $limit) {
            $rows = array_slice($rows, 0, $limit);
            $next = self::cursor($position(PHP_VERSION_ID >= 80500 ? array_last($rows) : end($rows)));
        }
        return [$rows, $next];
    }

    public function byType(string $type, ?string $cursor, $limit, bool $bin = false, bool $reverse = false): array
    {
        $this->registry->get($type);
        return $this->scanNodes('type = ' . $this->str($type), $cursor, $limit, $bin, $reverse);
    }

    public function children(?string $parent, string $type, ?string $cursor, $limit, bool $bin = false, bool $reverse = false): array
    {
        $this->registry->get($type);
        $where = ($parent === null ? 'parent IS NULL' : 'parent = ' . $this->str($parent)) . ' AND type = ' . $this->str($type);
        return $this->scanNodes($where, $cursor, $limit, $bin, $reverse);
    }

    private function scanNodes(string $where, ?string $cursor, $limit, bool $bin, bool $reverse): array
    {
        $limit = self::limit($limit);
        $position = self::position($cursor);
        $sql = 'SELECT ' . self::COLUMNS . " FROM {$this->t['node']} WHERE $where AND deleted IS " . ($bin ? 'NOT NULL' : 'NULL');
        if ($position !== null) {
            $sql .= ' AND id ' . ($reverse ? '<' : '>') . ' ' . $this->str((string) ($position[0] ?? ''));
        }
        $sql .= ' ORDER BY id ' . ($reverse ? 'DESC' : 'ASC') . ' LIMIT ' . ($limit + 1);
        [$rows, $next] = $this->page($this->rows($sql), $limit, fn ($r) => [$r['id']]);
        return ['items' => array_map([$this, 'wire'], $rows), 'next' => $next];
    }

    public function coerce(Manifest $manifest, string $field, $value)
    {
        if ($value === null || $value === 'null') {
            return null;
        }
        $kind = $manifest->fieldKind($field) ?? 'text';
        switch ($kind) {
            case 'number':
                if (!is_numeric($value)) {
                    /* translators: %s: field name */
                    throw Failure::invalid($field, 'type', sprintf(__('%s is a number', 'morphic'), $field));
                }
                return $value + 0;
            case 'time':
                if (is_string($value) && !is_numeric($value)) {
                    $seconds = strtotime($value);
                    if ($seconds === false) {
                        /* translators: %s: field name */
                        throw Failure::invalid($field, 'type', sprintf(__('%s is a time', 'morphic'), $field));
                    }
                    return $seconds * 1000;
                }
                return (int) $value;
            case 'bool':
                return $value === true || $value === 'true' || $value === '1' || $value === 1;
        }
        $definition = $manifest->fields[$field] ?? [];
        return Validator::normalise(Key::text((string) $value), $definition['normalise'] ?? []);
    }

    public function find(string $type, string $name, array $eq, array $range, ?string $cursor, $limit, bool $reverse = false): array
    {
        $manifest = $this->registry->get($type);
        $index = $manifest->indexes[$name] ?? null;
        if ($index === null) {
            /* translators: 1: model name, 2: index name */
            throw Failure::invalid('index', 'no_access_path', sprintf(__('%1$s has no index %2$s', 'morphic'), $type, $name));
        }
        $this->registry->ready($type, 'idx', $name);
        $limit = self::limit($limit);
        $prefix = '';
        $used = 0;
        foreach ($index['fields'] as [$field, $kind, $descending]) {
            if (!array_key_exists($field, $eq)) {
                break;
            }
            $prefix .= Key::element($this->coerce($manifest, $field, $eq[$field]), $kind, $descending);
            $used++;
        }
        if ($used !== count($eq)) {
            /* translators: %s: comma-separated index field names */
            throw Failure::invalid('eq', 'not_prefix', sprintf(__('equality fields must be a prefix of %s', 'morphic'), implode(', ', array_map(fn ($f) => $f[0], $index['fields']))));
        }
        $low = $prefix;
        $high = Key::after($prefix);
        if ($range) {
            if (!isset($index['fields'][$used])) {
                throw Failure::invalid('range', 'no_next_field', __('a range needs the next field of the index after the equality prefix', 'morphic'));
            }
            [$field, $kind, $descending] = $index['fields'][$used];
            foreach ($range as $op => $value) {
                if ($descending) {
                    $op = ['gt' => 'lt', 'gte' => 'lte', 'lt' => 'gt', 'lte' => 'gte'][$op] ?? $op;
                }
                $bound = $prefix . Key::element($this->coerce($manifest, $field, $value), $kind, $descending);
                switch ($op) {
                    case 'gt':
                        $low = max($low, (string) Key::after($bound));
                        break;
                    case 'gte':
                        $low = max($low, $bound);
                        break;
                    case 'lt':
                        $high = $high === null ? $bound : min($high, $bound);
                        break;
                    case 'lte':
                        $after = Key::after($bound);
                        $high = $after === null ? $high : ($high === null ? $after : min($high, $after));
                        break;
                    default:
                        throw Failure::invalid('range', 'operator', __('range operators are gt, gte, lt, lte', 'morphic'));
                }
            }
        }
        $sql = "SELECT HEX(i.k) AS k, i.id, n.type, n.v, n.root, n.parent, n.rev, n.created, n.updated, n.actor, n.deleted, n.data FROM {$this->t['idx']} i " . ($this->isMysql() ? 'STRAIGHT_JOIN' : 'JOIN') . " {$this->t['node']} n ON n.id = i.id WHERE i.type = " . $this->str($type) . ' AND i.name = ' . $this->str($name)
            . ' AND i.k >= ' . $this->bin($low) . ($high === null ? '' : ' AND i.k < ' . $this->bin($high));
        $position = self::position($cursor);
        if ($position !== null) {
            $k = $this->bin((string) hex2bin((string) ($position[0] ?? '')));
            $id = $this->str((string) ($position[1] ?? ''));
            $sql .= $reverse ? " AND (i.k < $k OR (i.k = $k AND i.id < $id))" : " AND (i.k > $k OR (i.k = $k AND i.id > $id))";
        }
        $sql .= $reverse ? ' ORDER BY i.k DESC, i.id DESC' : ' ORDER BY i.k ASC, i.id ASC';
        $sql .= ' LIMIT ' . ($limit + 1);
        [$rows, $next] = $this->page($this->rows($sql), $limit, fn ($r) => [strtolower($r['k']), $r['id']]);
        $items = [];
        $nodes = [];
        foreach ($rows as $row) {
            $node = $row;
            unset($node['k']);
            $nodes[] = $node;
            $items[] = $this->wire($node);
        }
        $this->remember($nodes);
        return ['ids' => array_column($rows, 'id'), 'items' => $items, 'next' => $next];
    }

    public function count(string $type): ?int
    {
        $key = $this->str('count:' . $type);
        $value = $this->db->get_var("SELECT value FROM {$this->t['meta']} WHERE k = $key");
        if ($value === null) {
            $this->exec("INSERT IGNORE INTO {$this->t['meta']} (k, value) SELECT $key, COUNT(*) FROM {$this->t['node']} WHERE type = " . $this->str($type) . ' AND deleted IS NULL');
            $value = $this->db->get_var("SELECT value FROM {$this->t['meta']} WHERE k = $key");
        }
        return $value === null ? null : (int) $value;
    }

    public function counted(string $type, int $delta): void
    {
        if ($this->depth > 0) {
            $this->pendingCounts[$type] = ($this->pendingCounts[$type] ?? 0) + $delta;
            return;
        }
        $this->writeCount($type, $delta);
    }

    private function writeCount(string $type, int $delta): void
    {
        $this->exec("UPDATE {$this->t['meta']} SET value = GREATEST(0, CAST(value AS SIGNED) + ($delta)) WHERE k = " . $this->str('count:' . $type));
    }

    public function getBy(string $type, string $name, array $values, ?string $within = null): array
    {
        $manifest = $this->registry->get($type);
        $rule = $manifest->unique[$name] ?? null;
        if ($rule === null) {
            /* translators: 1: model name, 2: unique rule name */
            throw Failure::invalid('unique', 'no_access_path', sprintf(__('%1$s has no unique rule %2$s', 'morphic'), $type, $name));
        }
        $this->registry->ready($type, 'uniq', $name);
        $parts = [];
        foreach ($rule['fields'] as $field) {
            if (!array_key_exists($field, $values)) {
                /* translators: %s: unique rule name */
                throw Failure::invalid($field, 'required', sprintf(__('getBy needs every field of %s', 'morphic'), $name));
            }
            $parts[] = [$this->coerce($manifest, $field, $values[$field]), $manifest->fieldKind($field) ?? 'text', false];
        }
        $scope = $rule['within'] === 'parent' ? (string) $within : '';
        $row = $this->one("SELECT id FROM {$this->t['uniq']} WHERE type = " . $this->str($type) . ' AND name = ' . $this->str($name)
            . ' AND within = ' . $this->str($scope) . ' AND value = ' . $this->bin(Key::tuple($parts)));
        if ($row === null) {
            /* translators: 1: model name, 2: lookup field name */
            throw Failure::notFound(sprintf(__('%1$s with that %2$s', 'morphic'), $type, $name));
        }
        return $this->get($row['id']);
    }

    public function edges(string $id, string $rel, string $direction, ?string $cursor, $limit): array
    {
        $limit = self::limit($limit);
        $position = self::position($cursor);
        $base = "SELECT src, rel, dst, HEX(rnk) AS rnk, rev, created, updated, actor, deleted, data FROM {$this->t['edge']}";
        if ($direction === 'in') {
            $sql = "$base WHERE dst = " . $this->str($id) . ' AND rel = ' . $this->str($rel) . ' AND deleted IS NULL';
            if ($position !== null) {
                $sql .= ' AND src > ' . $this->str((string) ($position[0] ?? ''));
            }
            $sql .= ' ORDER BY src LIMIT ' . ($limit + 1);
            [$rows, $next] = $this->page($this->rows($sql), $limit, fn ($r) => [$r['src']]);
        } else {
            $sql = "$base WHERE src = " . $this->str($id) . ' AND rel = ' . $this->str($rel) . ' AND deleted IS NULL';
            if ($position !== null) {
                $rank = $this->bin((string) hex2bin((string) ($position[0] ?? '')));
                $dst = $this->str((string) ($position[1] ?? ''));
                $sql .= " AND (rnk > $rank OR (rnk = $rank AND dst > $dst))";
            }
            $sql .= ' ORDER BY rnk, dst LIMIT ' . ($limit + 1);
            [$rows, $next] = $this->page($this->rows($sql), $limit, fn ($r) => [strtolower($r['rnk']), $r['dst']]);
        }
        return ['items' => array_map([$this, 'edgeWire'], $rows), 'next' => $next];
    }

    public function relationIds(array $srcs, array $rels): array
    {
        $out = [];
        if (!$srcs || !$rels) {
            return $out;
        }
        foreach (array_chunk(array_values($srcs), self::MANY_MAX) as $chunk) {
            $rows = $this->rows("SELECT src, rel, dst FROM {$this->t['edge']} WHERE src IN " . $this->in($chunk)
                . ' AND rel IN ' . $this->in($rels) . ' AND deleted IS NULL ORDER BY src, rel, rnk, dst');
            foreach ($rows as $row) {
                $out[$row['src']][$row['rel']][] = $row['dst'];
            }
        }
        return $out;
    }

    private function edgeWire(array $row): array
    {
        $data = $row['data'] === null ? null : json_decode((string) $row['data'], true);
        return [
            'src' => $row['src'],
            'rel' => $row['rel'],
            'dst' => $row['dst'],
            'rank' => $row['rnk'] === '' ? null : (string) hex2bin(strtolower((string) $row['rnk'])),
            'rev' => (int) $row['rev'],
            'created' => (int) $row['created'],
            'updated' => (int) $row['updated'],
            'actor' => $row['actor'],
            'deleted' => $row['deleted'] === null ? null : (int) $row['deleted'],
            'data' => $data,
        ];
    }

    public function search(string $type, ?string $field, string $query, $limit): array
    {
        $manifest = $this->registry->get($type);
        if (!$manifest->fulltext || ($field !== null && !in_array($field, $manifest->fulltext, true))) {
            /* translators: 1: model name, 2: field name; or %s: model name when no field is given */
            throw Failure::invalid('search', 'no_access_path', $field !== null ? sprintf(__('%1$s has no fulltext index on %2$s', 'morphic'), $type, $field) : sprintf(__('%s has no fulltext index', 'morphic'), $type));
        }
        foreach ($field !== null ? [$field] : $manifest->fulltext as $name) {
            $this->registry->ready($type, 'text', $name);
        }
        $limit = self::limit($limit);
        $match = 'MATCH(body) AGAINST(' . $this->str($query) . ' IN NATURAL LANGUAGE MODE)';
        $inner = "SELECT id, MAX($match) AS score FROM {$this->t['text']} WHERE type = " . $this->str($type)
            . ($field !== null ? ' AND field = ' . $this->str($field) : '') . " AND $match GROUP BY id ORDER BY score DESC LIMIT $limit";
        $sql = "SELECT s.id, s.score, n.type, n.v, n.root, n.parent, n.rev, n.created, n.updated, n.actor, n.deleted, n.data FROM ($inner) s JOIN {$this->t['node']} n ON n.id = s.id AND n.deleted IS NULL ORDER BY s.score DESC";
        $rows = $this->rows($sql);
        $result = array_map(function ($r) {
            $score = (float) $r['score'];
            unset($r['score']);
            return ['id' => $r['id'], 'score' => $score, 'node' => $this->wire($r)];
        }, $rows);
        $this->remember(array_map(function ($r) {
            unset($r['score']);
            return $r;
        }, $rows));
        return $result;
    }

    public function ops(int $after, $limit): array
    {
        $limit = self::limit($limit);
        $rows = $this->rows("SELECT seq, actor, at, kind, subject, payload FROM {$this->t['op']} WHERE seq > $after ORDER BY seq LIMIT " . ($limit + 1));
        [$rows, $next] = $this->page($rows, $limit, fn ($r) => [(int) $r['seq']]);
        return ['items' => array_map([$this, 'opWire'], $rows), 'next' => $next];
    }

    public function opWire(array $row): array
    {
        return [
            'seq' => (int) $row['seq'],
            'actor' => $row['actor'],
            'at' => (int) $row['at'],
            'kind' => $row['kind'],
            'subject' => $row['subject'],
            'payload' => json_decode((string) $row['payload'], true),
        ];
    }

    private function replay(?string $request): ?array
    {
        if ($request === null || $request === '') {
            return null;
        }
        if (strlen($request) > 128) {
            throw Failure::invalid('request', 'max', __('request keys are 1 to 128 characters', 'morphic'));
        }
        $row = $this->one("SELECT kind, payload FROM {$this->t['op']} WHERE request = " . $this->str($request));
        if ($row === null) {
            return null;
        }
        $payload = json_decode((string) $row['payload'], true);
        unset($payload['changed']);
        return $payload;
    }

    public function op(string $kind, string $subject, array $payload, ?string $actor, ?string $request): int
    {
        $row = [$actor, Clock::now(), $kind, $subject, $request !== '' ? $request : null, wp_json_encode($payload)];
        if ($this->depth > 0) {
            $this->pendingOps[] = $row;
            return 0;
        }
        return $this->writeOps([$row]);
    }

    private function writeOps(array $rows): int
    {
        $count = count($rows);
        $this->exec("UPDATE {$this->t['seq']} SET next = LAST_INSERT_ID(next + $count) WHERE name = 'op'");
        $last = (int) $this->db->get_var('SELECT LAST_INSERT_ID()');
        if ($last < $count) {
            throw Failure::unavailable('sequence');
        }
        $seq = $last - $count + 1;
        $values = [];
        foreach ($rows as [$actor, $at, $kind, $subject, $request, $payload]) {
            $values[] = '(' . $seq++ . ', ' . $this->str($actor) . ', ' . (int) $at . ', ' . $this->str($kind) . ', ' . $this->str($subject) . ', ' . $this->str($request) . ', ' . $this->str($payload) . ')';
        }
        foreach (array_chunk($values, 500) as $chunk) {
            $sql = "INSERT INTO {$this->t['op']} (seq, actor, at, kind, subject, request, payload) VALUES " . implode(', ', $chunk);
            if ($this->db->query($sql) === false) {
                if (str_contains($this->db->last_error, 'Duplicate')) {
                    throw new Failure('conflict', __('a request key was used concurrently', 'morphic'));
                }
                throw $this->dbFailure();
            }
        }
        return $last;
    }

    private function flushPending(): void
    {
        if ($this->pendingOps !== []) {
            $this->writeOps($this->pendingOps);
        }
        $counts = array_filter($this->pendingCounts);
        ksort($counts);
        foreach ($counts as $type => $delta) {
            $this->writeCount((string) $type, (int) $delta);
        }
        $this->pendingOps = [];
        $this->pendingCounts = [];
    }

    private function dbFailure(): Failure
    {
        $this->lastDbError = $this->db->last_error;
        wp_trigger_error(__METHOD__, 'Morphic database error: ' . $this->db->last_error, E_USER_WARNING);
        return Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
    }

    private function redact(Manifest $manifest, array $node): array
    {
        foreach ($manifest->fields as $name => $field) {
            if (!array_key_exists($name, $node['data'])) {
                continue;
            }
            $node['data'][$name] = !empty($field['secret']) ? Validator::REDACTED : Access::nested($field, $node['data'][$name], true, 0);
        }
        return $node;
    }

    private function checkParent(Manifest $manifest, ?string $parent): ?array
    {
        if ($parent === null) {
            if (!empty($manifest->raw['parentRequired'])) {
                throw Failure::invalid('parent', 'required');
            }
            return null;
        }
        if (!$manifest->parentTypes) {
            /* translators: %s: model name */
            throw Failure::invalid('parent', 'not_allowed', sprintf(__('%s has no parent types', 'morphic'), $manifest->type));
        }
        $row = Id::valid($parent) ? $this->locked($parent) : null;
        if ($row === null || $row['deleted'] !== null) {
            /* translators: %s: parent node id */
            throw Failure::invalid('parent', 'not_found', sprintf(__('parent %s does not exist', 'morphic'), $parent));
        }
        if (!in_array($row['type'], $manifest->parentTypes, true)) {
            /* translators: 1: model name, 2: parent model name */
            throw Failure::invalid('parent', 'type', sprintf(__('a %1$s cannot be under a %2$s', 'morphic'), $manifest->type, $row['type']));
        }
        return $row;
    }

    public function put(string $type, ?string $id, array $data, ?int $rev, $parent, ?string $actor, ?string $request, ?array $relations = null, bool $merge = false): array
    {
        return $this->atomic(function () use ($type, $id, $data, $rev, $parent, $actor, $request, $relations, $merge) {
            $replayed = $this->replay($request);
            if ($replayed !== null) {
                return $replayed;
            }
            $manifest = $this->registry->get($type);
            $now = Clock::now();
            $old = null;
            $oldData = null;
            if ($id === null) {
                $parentId = is_string($parent) && $parent !== '' ? $parent : null;
                $parentRow = $this->checkParent($manifest, $parentId);
                $root = $parentRow !== null && $manifest->partition === 'parent' ? $parentRow['root'] : null;
                $id = Id::mint($manifest->prefix(), $root);
                $root ??= $id;
                $clean = $this->validator->data($manifest, $data, null);
                do_action('morphic/writing', $manifest, $clean, null, $actor);
                $node = ['id' => $id, 'type' => $type, 'v' => $manifest->v, 'root' => $root, 'parent' => $parentId, 'rev' => 1,
                    'created' => $now, 'updated' => $now, 'actor' => $actor, 'deleted' => null, 'data' => $clean];
                $this->claimUnique($manifest, $node, null);
                $this->exec("INSERT INTO {$this->t['node']} (" . self::COLUMNS . ') VALUES ('
                    . implode(', ', [$this->str($id), $this->str($type), $manifest->v, $this->str($root), $this->str($parentId), 1, $now, $now,
                        $this->str($actor), 'NULL', $this->str(wp_json_encode($clean ?: new \stdClass()))]) . ')');
                $this->counted($type, 1);
                $changed = array_keys($clean);
            } else {
                if (!Id::valid($id) || Id::prefix($id) !== $manifest->prefix()) {
                    throw Failure::notFound($type . ' ' . $id);
                }
                $row = $this->locked($id);
                if ($row === null || $row['deleted'] !== null) {
                    throw Failure::notFound($type . ' ' . $id);
                }
                if ($rev === null) {
                    throw Failure::invalid('rev', 'required', __('an update sends the rev it read', 'morphic'));
                }
                if ((int) $row['rev'] !== $rev) {
                    /* translators: 1: node id, 2: current revision, 3: requested revision */
                    throw new Failure('conflict', sprintf(__('%1$s is at rev %2$s, not %3$s', 'morphic'), $id, $row['rev'], $rev));
                }
                $old = $this->wire($row);
                $oldData = $old['data'];
                if ($merge) {
                    foreach ($oldData as $name => $value) {
                        if (!array_key_exists($name, $data) && empty($manifest->fields[$name]['secret'])) {
                            $data[$name] = $value;
                        }
                    }
                }
                $parentId = $old['parent'];
                if ($parent !== false && $parent !== $old['parent']) {
                    $parentId = is_string($parent) && $parent !== '' ? $parent : null;
                    if ($manifest->partition === 'parent') {
                        /* translators: %s: model name */
                        throw Failure::invalid('parent', 'immutable', sprintf(__('a %s stays under its partition root; set partition self to move it', 'morphic'), $type));
                    }
                    if ($parentId === $id) {
                        throw Failure::invalid('parent', 'cycle', __('a node cannot be its own parent', 'morphic'));
                    }
                    $this->checkParent($manifest, $parentId);
                }
                $clean = $this->validator->data($manifest, $data, $oldData);
                do_action('morphic/writing', $manifest, $clean, $oldData, $actor);
                $node = ['id' => $id, 'type' => $type, 'v' => $manifest->v, 'root' => $old['root'], 'parent' => $parentId, 'rev' => $rev + 1,
                    'created' => $old['created'], 'updated' => $now, 'actor' => $actor, 'deleted' => null, 'data' => $clean];
                $this->claimUnique($manifest, $node, $old);
                $this->exec("UPDATE {$this->t['node']} SET v = {$manifest->v}, parent = " . $this->str($parentId) . ', rev = ' . ($rev + 1)
                    . ", updated = $now, actor = " . $this->str($actor) . ', data = ' . $this->str(wp_json_encode($clean ?: new \stdClass()))
                    . ' WHERE id = ' . $this->str($id) . " AND rev = $rev");
                $changed = self::changed($oldData, $clean);
                if ($parentId !== $old['parent']) {
                    $changed[] = 'parent';
                }
            }
            $this->touch($id, $type);
            if ($relations !== null) {
                foreach ($relations as $rel => $dsts) {
                    $this->setEdges($node, $manifest, (string) $rel, is_array($dsts) ? array_values($dsts) : ($dsts === null ? [] : [$dsts]), $actor);
                }
            }
            if ($old !== null && $this->usesRelationsInIndexes($manifest)) {
                $this->exec("DELETE FROM {$this->t['idx']} WHERE id = " . $this->str($id));
                $old = null;
            }
            $this->writeIndexes($manifest, $node, $old);
            $this->writeText($manifest, $node, $old);
            do_action('morphic/written', $this, $manifest, $node, $old, $changed, $old === null ? 'create' : 'update');
            $payload = $this->redact($manifest, $node) + ['changed' => $changed];
            $this->op('put', $id, $payload, $actor, $request);
            return $node;
        });
    }

    private static function changed(array $old, array $new): array
    {
        $changed = [];
        foreach (array_unique(array_merge(array_keys($old), array_keys($new))) as $name) {
            if (!array_key_exists($name, $old) || !array_key_exists($name, $new) || wp_json_encode($old[$name]) !== wp_json_encode($new[$name])) {
                $changed[] = $name;
            }
        }
        return $changed;
    }

    public function delete(string $id, ?int $rev, ?string $actor, ?string $request): array
    {
        return $this->atomic(function () use ($id, $rev, $actor, $request) {
            $replayed = $this->replay($request);
            if ($replayed !== null) {
                return $replayed;
            }
            $row = Id::valid($id) ? $this->locked($id) : null;
            if ($row === null || $row['deleted'] !== null) {
                /* translators: %s: node id */
                throw Failure::notFound(sprintf(__('node %s', 'morphic'), $id));
            }
            if ($rev === null) {
                throw Failure::invalid('rev', 'required', __('a delete sends the rev it read', 'morphic'));
            }
            if ((int) $row['rev'] !== $rev) {
                /* translators: 1: node id, 2: current revision, 3: requested revision */
                throw new Failure('conflict', sprintf(__('%1$s is at rev %2$s, not %3$s', 'morphic'), $id, $row['rev'], $rev));
            }
            $manifest = $this->registry->get($row['type']);
            $old = $this->wire($row);
            $now = Clock::now();
            $this->exec("UPDATE {$this->t['node']} SET deleted = $now, rev = rev + 1, updated = $now, actor = " . $this->str($actor) . ' WHERE id = ' . $this->str($id));
            $this->counted($row['type'], -1);
            $node = ['deleted' => $now, 'rev' => $rev + 1, 'updated' => $now, 'actor' => $actor] + $old;
            $this->clearDerived($id);
            $this->touch($id, $row['type']);
            do_action('morphic/deleting', $this, $manifest, $node, $now);
            $this->cascadeEdges($id, $now, $actor);
            do_action('morphic/deleted', $this, $manifest, $node, $now);
            $this->op('delete', $id, $this->redact($manifest, $node), $actor, $request);
            return $node;
        });
    }

    public function restore(string $id, ?int $rev, ?string $actor, ?string $request): array
    {
        return $this->atomic(function () use ($id, $rev, $actor, $request) {
            $replayed = $this->replay($request);
            if ($replayed !== null) {
                return $replayed;
            }
            $row = Id::valid($id) ? $this->locked($id) : null;
            if ($row === null || $row['deleted'] === null) {
                /* translators: %s: node id */
                throw Failure::notFound(sprintf(__('deleted node %s', 'morphic'), $id));
            }
            if ($rev === null || (int) $row['rev'] !== $rev) {
                /* translators: 1: node id, 2: current revision */
                throw new Failure('conflict', sprintf(__('%1$s is at rev %2$s', 'morphic'), $id, $row['rev']));
            }
            $manifest = $this->registry->get($row['type']);
            if ($row['parent'] !== null) {
                $parent = $this->fetch($row['parent']);
                if ($parent === null || $parent['deleted'] !== null) {
                    /* translators: %s: parent node id */
                    throw Failure::invalid('parent', 'deleted', sprintf(__('restore the parent %s first', 'morphic'), $row['parent']));
                }
            }
            $deletedAt = (int) $row['deleted'];
            $now = Clock::now();
            $node = ['deleted' => null, 'rev' => $rev + 1, 'updated' => $now, 'actor' => $actor] + $this->wire($row);
            $this->claimUnique($manifest, $node, null);
            $this->exec("UPDATE {$this->t['node']} SET deleted = NULL, rev = rev + 1, updated = $now, actor = " . $this->str($actor) . ' WHERE id = ' . $this->str($id));
            $this->counted($row['type'], 1);
            $this->writeIndexes($manifest, $node, null);
            $this->writeText($manifest, $node, null);
            $this->touch($id, $row['type']);
            $this->restoreEdges($id, $deletedAt, $actor);
            do_action('morphic/written', $this, $manifest, $node, null, array_keys($node['data']), 'restore');
            $this->op('restore', $id, $this->redact($manifest, $node), $actor, $request);
            return $node;
        });
    }

    public function purge(string $id, ?string $actor): void
    {
        $this->atomic(function () use ($id, $actor) {
            $row = Id::valid($id) ? $this->locked($id) : null;
            if ($row === null) {
                /* translators: %s: node id */
                throw Failure::notFound(sprintf(__('node %s', 'morphic'), $id));
            }
            if ($row['deleted'] === null) {
                throw Failure::invalid('deleted', 'live', __('delete a node before purging it', 'morphic'));
            }
            $this->clearDerived($id);
            $this->exec("DELETE FROM {$this->t['edge']} WHERE src = " . $this->str($id) . ' OR dst = ' . $this->str($id));
            $this->exec("DELETE FROM {$this->t['node']} WHERE id = " . $this->str($id));
            $this->touch($id, $row['type']);
            $this->op('purge', $id, ['id' => $id, 'type' => $row['type']], $actor, null);
        });
    }

    public const BULK_LIST = 100000;
    private const BULK_CHUNK = 10000;

    public function bulk(string $type, string $action, array $ids, ?string $actor, bool $skipBin = false): array
    {
        $done = 0;
        $failed = [];
        foreach (array_chunk($ids, self::BULK_CHUNK) as $chunk) {
            try {
                $result = $this->atomic(fn () => $this->bulkBatch($type, $action, $chunk, $actor, $skipBin));
            } catch (Failure $failure) {
                $result = ['done' => 0, 'failed' => array_map(fn ($id) => ['id' => $id] + $failure->body(), $chunk)];
            }
            $done += $result['done'];
            $failed = array_merge($failed, array_slice($result['failed'], 0, max(0, 100 - count($failed))));
        }
        return ['done' => $done, 'failed' => $failed];
    }

    public function bulking(): bool
    {
        return $this->bulk;
    }

    public function bulkIds(string $type, ?bool $bin, ?string $parent, string $where, string $after, int $limit): array
    {
        $sql = "SELECT id FROM {$this->t['node']} WHERE type = " . $this->str($type) . ($bin === null ? '' : ' AND deleted ' . ($bin ? 'IS NOT NULL' : 'IS NULL'))
            . ($parent !== null ? ' AND parent = ' . $this->str($parent) : '') . ' AND id > ' . $this->str($after) . " ORDER BY id LIMIT $limit";
        if ($where === '') {
            $ids = array_column($this->rows($sql), 'id');
            return ['ids' => $ids, 'next' => count($ids) === $limit ? end($ids) : null];
        }
        $rows = $this->rows(str_replace('SELECT id FROM', "SELECT id, ($where) AS hit FROM", $sql));
        $ids = [];
        foreach ($rows as $row) {
            if ((int) $row['hit'] === 1) {
                $ids[] = $row['id'];
            }
        }
        $last = $rows ? $rows[count($rows) - 1]['id'] : null;
        return ['ids' => $ids, 'next' => count($rows) === $limit ? $last : null];
    }

    public function matching(string $type, array $ids, string $where): array
    {
        $out = [];
        foreach (array_chunk(array_values(array_filter($ids, fn ($id) => Id::valid($id))), self::BULK_CHUNK) as $chunk) {
            $out = array_merge($out, array_column($this->rows("SELECT id FROM {$this->t['node']} WHERE id IN " . $this->in($chunk) . ' AND type = ' . $this->str($type) . " AND ($where)"), 'id'));
        }
        return $out;
    }

    public function jsonField(string $field): string
    {
        $path = $this->str('$."' . $field . '"');
        return $this->isMysql() ? "JSON_UNQUOTE(JSON_EXTRACT(data, $path))" : "json_extract(data, $path)";
    }

    private function bulkBatch(string $type, string $action, array $ids, ?string $actor, bool $skipBin = false): array
    {
        $valid = array_values(array_unique(array_filter($ids, fn ($id) => is_string($id) && Id::valid($id))));
        $rows = [];
        if ($valid) {
            foreach ($this->rows("SELECT id, type, rev, deleted FROM {$this->t['node']} WHERE id IN " . $this->in($valid) . ' FOR UPDATE') as $row) {
                if ($row['type'] === $type) {
                    $rows[$row['id']] = $row;
                }
            }
        }
        $failed = [];
        $ready = [];
        foreach ($ids as $id) {
            $row = is_string($id) ? ($rows[$id] ?? null) : null;
            $live = $row !== null && $row['deleted'] === null;
            if ($row === null || ($action === 'delete' && !$live) || ($action === 'restore' && $live)) {
                $failed[] = ['id' => $id] + Failure::notFound($type . ' ' . (is_string($id) ? $id : ''))->body();
                continue;
            }
            if ($action === 'purge' && $live && !$skipBin) {
                $failed[] = ['id' => $id] + Failure::invalid('deleted', 'live', __('delete a node before purging it', 'morphic'))->body();
                continue;
            }
            $ready[$id] = $row;
        }
        if (!$ready) {
            return ['done' => 0, 'failed' => $failed];
        }
        if ($action === 'restore') {
            foreach ($ready as $id => $row) {
                $this->restore($id, (int) $row['rev'], $actor, null);
            }
            return ['done' => count($ready), 'failed' => $failed];
        }
        $this->bulk = true;
        try {
            if ($action === 'purge') {
                $live = array_keys(array_filter($ready, fn ($row) => $row['deleted'] === null));
                if ($live) {
                    $this->deleteMany($type, $live, $actor);
                }
                $this->purgeMany($type, array_keys($ready), $actor);
            } else {
                $this->deleteMany($type, array_keys($ready), $actor);
            }
        } finally {
            $this->bulk = false;
        }
        return ['done' => count($ready), 'failed' => $failed];
    }

    private function deleteMany(string $type, array $ids, ?string $actor): void
    {
        $manifest = $this->registry->get($type);
        $now = Clock::now();
        $this->exec("UPDATE {$this->t['node']} SET deleted = $now, rev = rev + 1, updated = $now, actor = " . $this->str($actor) . ' WHERE id IN ' . $this->in($ids));
        $this->counted($type, -count($ids));
        $this->clearDerivedMany($manifest, $ids);
        $edges = $this->linkable($type) ? $this->cascadeEdgesMany($ids, $now, $actor) : [];
        $this->touchMany($type, $ids);
        do_action('morphic/deleted_many', $this, $manifest, $ids, $now);
        $this->op('delete_many', $type, ['type' => $type, 'ids' => $ids, 'edges' => $edges, 'deleted' => $now], $actor, null);
    }

    private function purgeMany(string $type, array $ids, ?string $actor): void
    {
        $list = $this->in($ids);
        if ($this->linkable($type)) {
            $this->exec("DELETE FROM {$this->t['edge']} WHERE src IN $list");
            $this->exec("DELETE FROM {$this->t['edge']} WHERE dst IN $list");
        }
        $this->exec("DELETE FROM {$this->t['node']} WHERE id IN $list");
        $this->touchMany($type, $ids);
        $this->op('purge_many', $type, ['type' => $type, 'ids' => $ids], $actor, null);
    }

    private function touchMany(string $type, array $ids): void
    {
        $this->touched['types'][$type] = true;
        foreach ($ids as $id) {
            $this->touched['ids'][$id] = true;
        }
    }

    private function clearDerivedMany(Manifest $manifest, array $ids): void
    {
        $list = $this->in($ids);
        if ($manifest->indexes) {
            $this->exec("DELETE FROM {$this->t['idx']} WHERE id IN $list");
        }
        if ($manifest->unique) {
            $this->exec("DELETE FROM {$this->t['uniq']} WHERE id IN $list");
        }
        if ($manifest->fulltext) {
            $this->exec("DELETE FROM {$this->t['text']} WHERE id IN $list");
        }
        do_action('morphic/cleared_many', $this, $ids, $manifest);
    }

    private function linkable(string $type): bool
    {
        foreach ($this->registry->raw() as $other => $_) {
            if (!$this->registry->has((string) $other, 'node')) {
                continue;
            }
            $manifest = $this->registry->get((string) $other);
            if ($other === $type && $manifest->relations) {
                return true;
            }
            foreach ($manifest->relations as $relation) {
                $to = (array) ($relation['to'] ?? []);
                if (in_array($type, $to, true) || in_array('*', $to, true)) {
                    return true;
                }
            }
        }
        return false;
    }

    private function cascadeEdgesMany(array $ids, int $now, ?string $actor): array
    {
        $list = $this->in($ids);
        $rows = array_merge(
            $this->rows("SELECT src, rel, dst FROM {$this->t['edge']} WHERE src IN $list AND deleted IS NULL"),
            $this->rows("SELECT src, rel, dst FROM {$this->t['edge']} WHERE dst IN $list AND src NOT IN $list AND deleted IS NULL")
        );
        if (!$rows) {
            return [];
        }
        $set = "SET deleted = $now, rev = rev + 1, updated = $now, actor = " . $this->str($actor);
        $this->exec("UPDATE {$this->t['edge']} $set WHERE src IN $list AND deleted IS NULL");
        $this->exec("UPDATE {$this->t['edge']} $set WHERE dst IN $list AND deleted IS NULL");
        $gone = array_flip($ids);
        $others = [];
        $edges = [];
        foreach ($rows as $row) {
            $edges[] = $row['src'] . '/' . $row['rel'] . '/' . $row['dst'];
            foreach ([$row['src'], $row['dst']] as $end) {
                if (!isset($gone[$end])) {
                    $others[$end] = true;
                }
            }
        }
        foreach (array_keys($others) as $other) {
            $this->touch($other, $this->typeOf($other));
        }
        $this->refreshNodes(array_keys($others));
        return $edges;
    }

    private function clearDerived(string $id): void
    {
        $this->exec("DELETE FROM {$this->t['idx']} WHERE id = " . $this->str($id));
        $this->exec("DELETE FROM {$this->t['uniq']} WHERE id = " . $this->str($id));
        $this->exec("DELETE FROM {$this->t['text']} WHERE id = " . $this->str($id));
        do_action('morphic/cleared', $this, $id);
    }

    private function cascadeEdges(string $id, int $now, ?string $actor): void
    {
        $rows = $this->rows("SELECT src, rel, dst, HEX(rnk) AS rnk, rev, created, updated, actor, deleted, data FROM {$this->t['edge']}
            WHERE (src = " . $this->str($id) . ' OR dst = ' . $this->str($id) . ') AND deleted IS NULL');
        if (!$rows) {
            return;
        }
        $this->exec("UPDATE {$this->t['edge']} SET deleted = $now, rev = rev + 1, updated = $now, actor = " . $this->str($actor)
            . ' WHERE (src = ' . $this->str($id) . ' OR dst = ' . $this->str($id) . ') AND deleted IS NULL');
        $others = [];
        foreach ($rows as $row) {
            $edge = ['deleted' => $now, 'rev' => (int) $row['rev'] + 1, 'updated' => $now, 'actor' => $actor] + $this->edgeWire($row);
            $this->touch($row['src'], $this->typeOf($row['src']));
            $this->touch($row['dst'], $this->typeOf($row['dst']));
            $this->op('edge_delete', $row['src'] . '/' . $row['rel'] . '/' . $row['dst'], $edge, $actor, null);
            $others[$row['src'] === $id ? $row['dst'] : $row['src']] = true;
        }
        $this->refreshNodes(array_keys($others));
    }

    private function restoreEdges(string $id, int $deletedAt, ?string $actor): void
    {
        $rows = $this->rows("SELECT e.src, e.rel, e.dst, HEX(e.rnk) AS rnk, e.rev, e.created, e.updated, e.actor, e.deleted, e.data FROM {$this->t['edge']} e
            JOIN {$this->t['node']} o ON o.id = IF(e.src = " . $this->str($id) . ', e.dst, e.src) AND o.deleted IS NULL
            WHERE (e.src = ' . $this->str($id) . ' OR e.dst = ' . $this->str($id) . ") AND e.deleted = $deletedAt");
        $now = Clock::now();
        $sources = [];
        foreach ($rows as $row) {
            $this->exec("UPDATE {$this->t['edge']} SET deleted = NULL, rev = rev + 1, updated = $now, actor = " . $this->str($actor)
                . ' WHERE src = ' . $this->str($row['src']) . ' AND rel = ' . $this->str($row['rel']) . ' AND dst = ' . $this->str($row['dst']));
            $edge = ['deleted' => null, 'rev' => (int) $row['rev'] + 1, 'updated' => $now, 'actor' => $actor] + $this->edgeWire($row);
            $this->touch($row['src'], $this->typeOf($row['src']));
            $this->touch($row['dst'], $this->typeOf($row['dst']));
            $this->op('edge_put', $row['src'] . '/' . $row['rel'] . '/' . $row['dst'], $edge, $actor, null);
            if ($row['src'] !== $id) {
                $sources[$row['src']] = true;
            }
        }
        $this->refreshNodes(array_keys($sources));
    }

    public function typeOf(string $id): ?string
    {
        return Id::valid($id) ? $this->registry->typeOfPrefix(Id::prefix($id)) : null;
    }

    public function edgePut(string $src, string $rel, string $dst, ?string $rank, $data, ?string $actor): array
    {
        return $this->atomic(function () use ($src, $rel, $dst, $rank, $data, $actor) {
            $row = Id::valid($src) ? $this->locked($src) : null;
            if ($row === null || $row['deleted'] !== null) {
                /* translators: %s: node id */
                throw Failure::notFound(sprintf(__('node %s', 'morphic'), $src));
            }
            $manifest = $this->registry->get($row['type']);
            $edge = $this->putEdge($this->wire($row), $manifest, $rel, $dst, $rank, $data, $actor);
            $this->refreshNodes([$src]);
            return $edge;
        });
    }

    public function edgeDelete(string $src, string $rel, string $dst, ?string $actor): void
    {
        $this->atomic(function () use ($src, $rel, $dst, $actor) {
            if (!$this->deleteEdge($src, $rel, $dst, $actor)) {
                /* translators: %s: edge id */
                throw Failure::notFound(sprintf(__('edge %s', 'morphic'), $src . '/' . $rel . '/' . $dst));
            }
            $this->refreshNodes([$src]);
        });
    }

    private function putEdge(array $node, Manifest $manifest, string $rel, string $dst, ?string $rank, $data, ?string $actor): array
    {
        $relation = $manifest->relations[$rel] ?? null;
        if ($relation === null) {
            /* translators: 1: model name, 2: relation name */
            throw Failure::invalid($rel, 'unknown_relation', sprintf(__('%1$s has no relation %2$s', 'morphic'), $manifest->type, $rel));
        }
        $dstType = $this->typeOf($dst);
        if ($dstType === null) {
            /* translators: %s: node id */
            throw Failure::invalid($rel, 'type', sprintf(__('%s is not a node id of a known type', 'morphic'), $dst));
        }
        if (!in_array('*', $relation['to'], true) && !in_array($dstType, $relation['to'], true)) {
            /* translators: 1: relation name, 2: allowed model names, 3: actual model name */
            throw Failure::invalid($rel, 'type', sprintf(__('%1$s links to %2$s, not %3$s', 'morphic'), $rel, implode(', ', $relation['to']), $dstType));
        }
        if ($relation['mustExist'] ?? true) {
            $target = $this->fetch($dst);
            if ($target === null || $target['deleted'] !== null) {
                /* translators: %s: node id */
                throw Failure::invalid($rel, 'not_found', sprintf(__('%s does not exist', 'morphic'), $dst));
            }
        }
        $src = $node['id'];
        if (($relation['cardinality'] ?? 'many') === 'one') {
            foreach ($this->rows("SELECT dst FROM {$this->t['edge']} WHERE src = " . $this->str($src) . ' AND rel = ' . $this->str($rel)
                . ' AND deleted IS NULL AND dst <> ' . $this->str($dst)) as $other) {
                $this->deleteEdge($src, $rel, $other['dst'], $actor);
            }
        }
        $now = Clock::now();
        $json = $data === null ? 'NULL' : $this->str(wp_json_encode($data));
        $rnk = $rank === null ? "''" : $this->bin($rank);
        $this->exec("INSERT INTO {$this->t['edge']} (src, rel, dst, rnk, rev, created, updated, actor, deleted, data) VALUES ("
            . $this->str($src) . ', ' . $this->str($rel) . ', ' . $this->str($dst) . ", $rnk, 1, $now, $now, " . $this->str($actor) . ", NULL, $json)
            ON DUPLICATE KEY UPDATE rnk = VALUES(rnk), data = VALUES(data), rev = rev + 1, updated = VALUES(updated), actor = VALUES(actor), deleted = NULL");
        $row = $this->one("SELECT src, rel, dst, HEX(rnk) AS rnk, rev, created, updated, actor, deleted, data FROM {$this->t['edge']} WHERE src = "
            . $this->str($src) . ' AND rel = ' . $this->str($rel) . ' AND dst = ' . $this->str($dst));
        $edge = $this->edgeWire($row);
        $this->touch($src, $manifest->type);
        $this->touch($dst, $dstType);
        $this->op('edge_put', $src . '/' . $rel . '/' . $dst, $edge, $actor, null);
        return $edge;
    }

    private function deleteEdge(string $src, string $rel, string $dst, ?string $actor): bool
    {
        $where = ' WHERE src = ' . $this->str($src) . ' AND rel = ' . $this->str($rel) . ' AND dst = ' . $this->str($dst);
        $row = $this->one("SELECT src, rel, dst, HEX(rnk) AS rnk, rev, created, updated, actor, deleted, data FROM {$this->t['edge']}$where AND deleted IS NULL FOR UPDATE");
        if ($row === null) {
            return false;
        }
        $now = Clock::now();
        $this->exec("UPDATE {$this->t['edge']} SET deleted = $now, rev = rev + 1, updated = $now, actor = " . $this->str($actor) . $where);
        $edge = ['deleted' => $now, 'rev' => (int) $row['rev'] + 1, 'updated' => $now, 'actor' => $actor] + $this->edgeWire($row);
        $this->touch($src, $this->typeOf($src));
        $this->touch($dst, $this->typeOf($dst));
        $this->op('edge_delete', $src . '/' . $rel . '/' . $dst, $edge, $actor, null);
        return true;
    }

    private function setEdges(array $node, Manifest $manifest, string $rel, array $dsts, ?string $actor): void
    {
        $relation = $manifest->relations[$rel] ?? null;
        if ($relation === null) {
            /* translators: 1: model name, 2: relation name */
            throw Failure::invalid($rel, 'unknown_relation', sprintf(__('%1$s has no relation %2$s', 'morphic'), $manifest->type, $rel));
        }
        $dsts = array_values(array_unique(array_map('strval', $dsts)));
        if (($relation['cardinality'] ?? 'many') === 'one' && count($dsts) > 1) {
            /* translators: %s: relation name */
            throw Failure::invalid($rel, 'cardinality', sprintf(__('%s links to one node', 'morphic'), $rel));
        }
        $current = array_column($this->rows("SELECT dst FROM {$this->t['edge']} WHERE src = " . $this->str($node['id'])
            . ' AND rel = ' . $this->str($rel) . ' AND deleted IS NULL'), 'dst');
        foreach (array_diff($current, $dsts) as $gone) {
            $this->deleteEdge($node['id'], $rel, $gone, $actor);
        }
        $ordered = !empty($relation['ordered']);
        foreach ($dsts as $i => $dst) {
            if ($ordered || !in_array($dst, $current, true)) {
                $this->putEdge($node, $manifest, $rel, $dst, $ordered ? Key::element($i, 'time') : null, null, $actor);
            }
        }
    }

    private function uniqueEntries(Manifest $manifest, array $node): array
    {
        $entries = [];
        foreach ($manifest->unique as $name => $rule) {
            $parts = [];
            foreach ($rule['fields'] as $field) {
                $value = $this->resolve($node, $field, []);
                if ($value === null) {
                    continue 2;
                }
                $parts[] = [$value, $manifest->fieldKind($field) ?? 'text', false];
            }
            $within = $rule['within'] === 'parent' ? (string) $node['parent'] : '';
            $entries[$name . "\x00" . $within . "\x00" . bin2hex(Key::tuple($parts))] = [$name, $within, Key::tuple($parts), $rule['fields'][0]];
        }
        return $entries;
    }

    private function claimUnique(Manifest $manifest, array $node, ?array $old): void
    {
        $new = $this->uniqueEntries($manifest, $node);
        $previous = $old !== null ? $this->uniqueEntries($manifest, $old) : [];
        $gone = [];
        foreach (array_diff_key($previous, $new) as [$name, $within, $value]) {
            $gone[] = '(name = ' . $this->str($name) . ' AND within = ' . $this->str($within) . ' AND value = ' . $this->bin($value) . ')';
        }
        if ($gone) {
            $this->exec("DELETE FROM {$this->t['uniq']} WHERE type = " . $this->str($manifest->type) . ' AND id = ' . $this->str($node['id'])
                . ' AND (' . implode(' OR ', $gone) . ')');
        }
        foreach (array_diff_key($new, $previous) as [$name, $within, $value, $field]) {
            $sql = "INSERT INTO {$this->t['uniq']} (type, name, within, value, id) VALUES (" . $this->str($manifest->type) . ', '
                . $this->str($name) . ', ' . $this->str($within) . ', ' . $this->bin($value) . ', ' . $this->str($node['id']) . ')';
            if ($this->db->query($sql) === false) {
                if (str_contains($this->db->last_error, 'Duplicate')) {
                    /* translators: 1: model name, 2: unique field names */
                    throw Failure::invalid($field, 'unique', sprintf(__('another %1$s already has this %2$s', 'morphic'), $manifest->type, implode(' + ', $manifest->unique[$name]['fields'])));
                }
                throw $this->dbFailure();
            }
        }
    }

    public function indexEntries(Manifest $manifest, array $node, ?string $only = null): array
    {
        $entries = [];
        if ($node['deleted'] !== null) {
            return $entries;
        }
        $relations = null;
        foreach ($manifest->indexes as $name => $index) {
            if ($only !== null && $only !== $name) {
                continue;
            }
            foreach ($index['where'] as $field => $values) {
                if (!$this->matches($this->resolve($node, (string) $field, $relations ??= $this->relationsFor($manifest, [$node])[$node['id']] ?? []), $values)) {
                    continue 2;
                }
            }
            if ($index['multikey'] !== null) {
                [, $kind] = $index['fields'][0];
                foreach (array_slice(array_unique((array) ($node['data'][$index['multikey']] ?? []), SORT_REGULAR), 0, Manifest::LIMITS['multikey']) as $element) {
                    if (is_scalar($element)) {
                        $key = Key::element($element, $kind);
                        $entries[$name . "\x00" . bin2hex($key)] = [$name, $key];
                    }
                }
                continue;
            }
            $parts = [];
            foreach ($index['fields'] as [$field, $kind, $descending]) {
                $value = $this->resolve($node, $field, $relations ??= $this->relationsFor($manifest, [$node])[$node['id']] ?? []);
                if ($value === null && empty($index['composite'])) {
                    continue 2;
                }
                $parts[] = [$value, $kind, $descending];
            }
            $key = Key::tuple($parts);
            $entries[$name . "\x00" . bin2hex($key)] = [$name, $key];
        }
        return $entries;
    }

    private function writeIndexes(Manifest $manifest, array $node, ?array $old): void
    {
        $new = $this->indexEntries($manifest, $node);
        $previous = $old !== null ? $this->indexEntries($manifest, $old) : [];
        $gone = [];
        foreach (array_diff_key($previous, $new) as [$name, $key]) {
            $gone[] = '(name = ' . $this->str($name) . ' AND k = ' . $this->bin($key) . ')';
        }
        if ($gone) {
            $this->exec("DELETE FROM {$this->t['idx']} WHERE type = " . $this->str($manifest->type) . ' AND id = ' . $this->str($node['id'])
                . ' AND (' . implode(' OR ', $gone) . ')');
        }
        $values = [];
        foreach (array_diff_key($new, $previous) as [$name, $key]) {
            $values[] = '(' . $this->str($manifest->type) . ', ' . $this->str($name) . ', ' . $this->bin($key) . ', ' . $this->str($node['id']) . ')';
        }
        if ($values) {
            $this->exec("INSERT IGNORE INTO {$this->t['idx']} (type, name, k, id) VALUES " . implode(', ', $values));
        }
    }

    private function writeText(Manifest $manifest, array $node, ?array $old): void
    {
        foreach ($manifest->fulltext as $field) {
            $body = self::plain($node['data'][$field] ?? null);
            if ($old !== null && $body === self::plain($old['data'][$field] ?? null)) {
                continue;
            }
            if ($body === '') {
                $this->exec("DELETE FROM {$this->t['text']} WHERE type = " . $this->str($manifest->type) . ' AND field = ' . $this->str($field) . ' AND id = ' . $this->str($node['id']));
                continue;
            }
            $this->exec("REPLACE INTO {$this->t['text']} (type, field, id, body) VALUES (" . $this->str($manifest->type) . ', ' . $this->str($field)
                . ', ' . $this->str($node['id']) . ', ' . $this->str($body) . ')');
        }
    }

    public static function plain($value): string
    {
        if (is_array($value)) {
            return implode(' ', array_map([self::class, 'plain'], $value));
        }
        if (!is_scalar($value)) {
            return '';
        }
        return trim(html_entity_decode(wp_strip_all_tags((string) $value), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }

    public function matches($value, $allowed): bool
    {
        $allowed = is_array($allowed) ? $allowed : [$allowed];
        $text = is_bool($value) ? ($value ? 'true' : 'false') : (string) $value;
        foreach ($allowed as $candidate) {
            $candidateText = is_bool($candidate) ? ($candidate ? 'true' : 'false') : (string) $candidate;
            if ($value !== null && $candidate !== null && $candidateText === $text) {
                return true;
            }
            if ($value === null && $candidate === null) {
                return true;
            }
        }
        return false;
    }

    public function resolve(array $node, string $field, array $relations)
    {
        if (isset(Manifest::SYSTEM[$field])) {
            return $node[$field] ?? null;
        }
        if (array_key_exists($field, $relations)) {
            return $relations[$field][0] ?? null;
        }
        $value = $node['data'][$field] ?? null;
        return is_array($value) ? null : $value;
    }

    public function relationsFor(Manifest $manifest, array $nodes, array $extra = []): array
    {
        $rels = [];
        foreach ($manifest->indexes as $index) {
            foreach ($index['fields'] as [$field]) {
                if (isset($manifest->relations[$field])) {
                    $rels[$field] = true;
                }
            }
            foreach ($index['where'] as $field => $_) {
                if (isset($manifest->relations[$field])) {
                    $rels[$field] = true;
                }
            }
        }
        foreach ($extra as $rel) {
            if (isset($manifest->relations[$rel])) {
                $rels[$rel] = true;
            }
        }
        if (!$rels) {
            return [];
        }
        $found = $this->relationIds(array_column($nodes, 'id'), array_keys($rels));
        $out = [];
        foreach ($nodes as $node) {
            foreach (array_keys($rels) as $rel) {
                $out[$node['id']][$rel] = $found[$node['id']][$rel] ?? [];
            }
        }
        return $out;
    }

    public function refreshNodes(array $ids): void
    {
        $byType = [];
        foreach ($this->getMany($ids, true) as $node) {
            $byType[$node['type']][] = $node;
        }
        foreach ($byType as $type => $nodes) {
            if ($this->registry->has($type)) {
                $manifest = $this->registry->get($type);
                do_action('morphic/refresh', $this, $manifest, $nodes);
                if ($this->usesRelationsInIndexes($manifest)) {
                    foreach (array_chunk(array_column($nodes, 'id'), 500) as $chunk) {
                        $this->exec("DELETE FROM {$this->t['idx']} WHERE id IN (" . implode(', ', array_map(fn (string $id): string => $this->str($id), $chunk)) . ')');
                    }
                    foreach ($nodes as $node) {
                        $this->writeIndexes($manifest, $node, null);
                    }
                }
            }
        }
    }

    private function usesRelationsInIndexes(Manifest $manifest): bool
    {
        foreach ($manifest->indexes as $index) {
            foreach (array_merge(array_column($index['fields'], 0), array_keys($index['where'])) as $field) {
                if (isset($manifest->relations[$field])) {
                    return true;
                }
            }
        }
        return false;
    }

    public function verify(string $id, string $field, string $plain): bool
    {
        $node = $this->get($id);
        $manifest = $this->registry->get($node['type']);
        if (($manifest->fields[$field]['secret'] ?? '') !== 'hash') {
            /* translators: %s: field name */
            throw Failure::invalid($field, 'not_hash', sprintf(__('%s is not a hashed secret', 'morphic'), $field));
        }
        return Secret::verify($plain, $node['data'][$field] ?? null);
    }

    public function meta(string $key): ?array
    {
        $row = $this->one("SELECT value FROM {$this->t['meta']} WHERE k = " . $this->str($key));
        return $row === null ? null : json_decode((string) $row['value'], true);
    }

    public function setMeta(string $key, ?array $value): void
    {
        if ($value === null) {
            $this->exec("DELETE FROM {$this->t['meta']} WHERE k = " . $this->str($key));
            return;
        }
        $this->exec("REPLACE INTO {$this->t['meta']} (k, value) VALUES (" . $this->str($key) . ', ' . $this->str(wp_json_encode($value)) . ')');
    }

    public function metaPrefix(string $prefix): array
    {
        $out = [];
        foreach ($this->rows("SELECT k, value FROM {$this->t['meta']} WHERE k LIKE " . $this->str($this->db->esc_like($prefix) . '%') . ' ORDER BY k') as $row) {
            $out[$row['k']] = json_decode((string) $row['value'], true);
        }
        return $out;
    }

    public function idsOfType(string $type, string $after, int $limit): array
    {
        return array_column($this->rows("SELECT id FROM {$this->t['node']} WHERE type = " . $this->str($type) . ' AND deleted IS NULL AND id > '
            . $this->str($after) . " ORDER BY id LIMIT $limit"), 'id');
    }

    public function hasNodes(string $type): bool
    {
        return $this->one("SELECT id FROM {$this->t['node']} WHERE type = " . $this->str($type) . ' LIMIT 1') !== null;
    }

    public function fill(string $type, string $struct, string $name, array $ids): ?string
    {
        $manifest = $this->registry->get($type);
        $nodes = array_values($this->getMany($ids));
        return $this->atomic(function () use ($manifest, $struct, $name, $nodes) {
            if (!in_array($struct, ['idx', 'uniq', 'text'], true)) {
                $nodes = apply_filters('morphic/fill_many', $nodes, $this, $manifest, $struct, $name);
            }
            foreach ($nodes as $node) {
                switch ($struct) {
                    case 'idx':
                        $values = [];
                        foreach ($this->indexEntries($manifest, $node, $name) as [$index, $key]) {
                            $values[] = '(' . $this->str($manifest->type) . ', ' . $this->str($index) . ', ' . $this->bin($key) . ', ' . $this->str($node['id']) . ')';
                        }
                        if ($values) {
                            $this->exec("INSERT IGNORE INTO {$this->t['idx']} (type, name, k, id) VALUES " . implode(', ', $values));
                        }
                        break;
                    case 'uniq':
                        foreach ($this->uniqueEntries($manifest, $node) as [$rule, $within, $value]) {
                            if ($rule !== $name) {
                                continue;
                            }
                            $existing = $this->one("SELECT id FROM {$this->t['uniq']} WHERE type = " . $this->str($manifest->type) . ' AND name = ' . $this->str($rule)
                                . ' AND within = ' . $this->str($within) . ' AND value = ' . $this->bin($value));
                            if ($existing !== null && $existing['id'] !== $node['id']) {
                                /* translators: 1: node id, 2: existing node id, 3: unique rule name */
                                return sprintf(__('%1$s and %2$s share a value of %3$s', 'morphic'), $node['id'], $existing['id'], $rule);
                            }
                            if ($existing === null) {
                                $this->exec("INSERT INTO {$this->t['uniq']} (type, name, within, value, id) VALUES (" . $this->str($manifest->type) . ', '
                                    . $this->str($rule) . ', ' . $this->str($within) . ', ' . $this->bin($value) . ', ' . $this->str($node['id']) . ')');
                            }
                        }
                        break;
                    case 'text':
                        $body = self::plain($node['data'][$name] ?? null);
                        if ($body !== '') {
                            $this->exec("REPLACE INTO {$this->t['text']} (type, field, id, body) VALUES (" . $this->str($manifest->type) . ', '
                                . $this->str($name) . ', ' . $this->str($node['id']) . ', ' . $this->str($body) . ')');
                        }
                        break;
                    default:
                        $error = apply_filters('morphic/fill', null, $this, $manifest, $struct, $name, $node);
                        if ($error !== null) {
                            return (string) $error;
                        }
                }
            }
            return null;
        });
    }

    public function clear(string $type, string $struct, string $name, int $limit): int
    {
        switch ($struct) {
            case 'idx':
                $this->exec("DELETE FROM {$this->t['idx']} WHERE type = " . $this->str($type) . ' AND name = ' . $this->str($name) . " LIMIT $limit");
                return (int) $this->db->rows_affected;
            case 'uniq':
                $this->exec("DELETE FROM {$this->t['uniq']} WHERE type = " . $this->str($type) . ' AND name = ' . $this->str($name) . " LIMIT $limit");
                return (int) $this->db->rows_affected;
            case 'text':
                $this->exec("DELETE FROM {$this->t['text']} WHERE type = " . $this->str($type) . ' AND field = ' . $this->str($name) . " LIMIT $limit");
                return (int) $this->db->rows_affected;
        }
        return (int) apply_filters('morphic/clear', 0, $this, $type, $struct, $name, $limit);
    }
}
