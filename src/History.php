<?php

namespace Morphic;

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

final class History
{
    public const OPTION = 'morphic_history';
    public const MOST = 10000000;
    private const STATE = 'history:state';
    private const CHUNK = 50000;
    private const WINDOW = 200000;
    private const SUBJECTS = 10000;
    private const ENTRY_KINDS = ['put', 'delete', 'restore'];
    private static ?array $saved = null;

    public static function routes(): void
    {
        Rest::route('/history', 'GET', function () {
            Rest::admin();
            return self::show();
        });
        Rest::route('/history', 'PUT', function (\WP_REST_Request $request) {
            Rest::admin();
            self::change(Rest::body($request));
            return self::show();
        });
        Rest::route('/history', 'DELETE', function () {
            Rest::admin();
            return self::clearAll();
        });
        Rest::route('/history/(?P<type>[a-z][a-z0-9_]{0,63})', 'DELETE', function (\WP_REST_Request $request) {
            Rest::admin();
            return self::clear((string) $request['type'], null, microtime(true) + Builder::REQUEST_BUDGET);
        });
        Rest::route('/items/(?P<type>[a-z][a-z0-9_]{0,63})/(?P<id>[a-z]{3}_[0-9a-f]{32})/history', 'DELETE', function (\WP_REST_Request $request) {
            Rest::admin();
            return self::clear((string) $request['type'], (string) $request['id'], microtime(true) + Builder::REQUEST_BUDGET);
        });
    }

    public static function available(): bool
    {
        return (bool) apply_filters('morphic/history_available', false);
    }

    public static function show(): array
    {
        $settings = self::all();
        foreach ($settings['types'] as $type => $rule) {
            if (isset($rule['fields'])) {
                $settings['types'][$type]['fields'] = (object) $rule['fields'];
            }
        }
        $settings['types'] = (object) $settings['types'];
        return ['settings' => $settings, 'available' => self::available()];
    }

    public static function all(): array
    {
        $saved = self::saved();
        $out = ['on' => self::available() && (bool) $saved['on'], 'versions' => (int) $saved['versions'], 'days' => (int) $saved['days'], 'types' => []];
        foreach ($saved['types'] as $type => $rule) {
            $clean = self::cleanRule((array) $rule);
            foreach ((array) ($rule['fields'] ?? []) as $field => $fieldRule) {
                $clean['fields'][$field] = self::cleanRule((array) $fieldRule);
            }
            $out['types'][$type] = $clean;
        }
        return $out;
    }

    public static function change(array $changes): array
    {
        if (!self::available()) {
            throw new Failure('pro_required', __('History needs Morphic Pro', 'morphic'));
        }
        $registry = Registry::instance();
        $next = self::saved();
        if (array_key_exists('on', $changes)) {
            $next['on'] = self::flag('on', $changes['on']);
        }
        foreach (['versions', 'days'] as $key) {
            if (array_key_exists($key, $changes)) {
                $next[$key] = self::number($key, $changes[$key]);
            }
        }
        if (array_key_exists('types', $changes)) {
            if (!is_array($changes['types'])) {
                throw Failure::invalid('types', 'type', __('types is an object of model settings', 'morphic'));
            }
            foreach ($changes['types'] as $type => $rule) {
                $type = (string) $type;
                if ($rule === null) {
                    unset($next['types'][$type]);
                    continue;
                }
                if (!$registry->has($type, 'node')) {
                    /* translators: %s: model name */
                    throw Failure::invalid('types.' . $type, 'unknown', sprintf(__('%s is not a model', 'morphic'), $type));
                }
                if (!is_array($rule)) {
                    /* translators: %s: setting path such as types.article */
                    throw Failure::invalid('types.' . $type, 'type', sprintf(__('%s is an object with on, versions, days or fields', 'morphic'), 'types.' . $type));
                }
                $current = self::patchRule('types.' . $type, $next['types'][$type] ?? [], $rule);
                if (array_key_exists('fields', $rule)) {
                    if (!is_array($rule['fields'])) {
                        /* translators: %s: setting path such as types.article.fields */
                        throw Failure::invalid('types.' . $type . '.fields', 'type', sprintf(__('%s is an object of field settings', 'morphic'), 'types.' . $type . '.fields'));
                    }
                    $manifest = $registry->get($type);
                    foreach ($rule['fields'] as $field => $fieldRule) {
                        $field = (string) $field;
                        $path = 'types.' . $type . '.fields.' . $field;
                        if ($fieldRule === null) {
                            unset($current['fields'][$field]);
                            continue;
                        }
                        if (!isset($manifest->fields[$field])) {
                            /* translators: 1: field name, 2: model name */
                            throw Failure::invalid($path, 'unknown', sprintf(__('%1$s is not a field of %2$s', 'morphic'), $field, $type));
                        }
                        if (!is_array($fieldRule)) {
                            /* translators: %s: setting path such as types.article.fields.title */
                            throw Failure::invalid($path, 'type', sprintf(__('%s is an object with on, versions or days', 'morphic'), $path));
                        }
                        $clean = self::patchRule($path, $current['fields'][$field] ?? [], $fieldRule);
                        if ($clean) {
                            $current['fields'][$field] = $clean;
                        } else {
                            unset($current['fields'][$field]);
                        }
                    }
                    if (empty($current['fields'])) {
                        unset($current['fields']);
                    }
                }
                if ($current) {
                    $next['types'][$type] = $current;
                } else {
                    unset($next['types'][$type]);
                }
            }
        }
        update_option(self::OPTION, $next, false);
        self::$saved = $next;
        return self::all();
    }

    public static function clear(string $type, ?string $id, float $deadline): array
    {
        $manifest = Registry::instance()->get($type);
        $store = Store::instance();
        if ($id !== null) {
            if (Id::prefix($id) !== $manifest->prefix()) {
                throw Failure::notFound($type . ' ' . $id);
            }
            $where = '(subject = ' . $store->str($id) . ' OR subject LIKE ' . $store->str($store->db()->esc_like($id . '/') . '%') . ')';
        } else {
            $where = self::member($store, $type, self::types());
        }
        $where .= ' AND seq <= ' . self::guard();
        $deleted = 0;
        do {
            $count = self::deleteWhere($store, $where);
            $deleted += $count;
            $more = $count === self::CHUNK;
        } while ($more && microtime(true) < $deadline);
        return ['deleted' => $deleted, 'more' => $more];
    }

    public static function clearAll(): array
    {
        $store = Store::instance();
        $table = $store->table('op');
        $deleted = (int) ($store->one("SELECT COUNT(*) AS c FROM $table")['c'] ?? 0);
        $store->exec(self::sqlite() ? "DELETE FROM $table" : "TRUNCATE TABLE $table");
        $store->setMeta(self::STATE, null);
        return ['deleted' => $deleted, 'more' => false];
    }

    public static function trim(Store $store, float $deadline, ?int $now = null): void
    {
        $rules = self::all();
        $state = $store->meta(self::STATE) ?? [];
        $guard = self::guard();
        $top = min($guard, self::head($store));
        $types = self::types();
        $hash = md5((string) wp_json_encode($rules));
        if (($state['hash'] ?? '') !== $hash) {
            $state['hash'] = $hash;
            $state['vc'] = [];
            foreach ($types as $type) {
                if (self::counted(self::rule($rules, $type))) {
                    $state['vc'][$type] = '';
                }
            }
        }
        $state['v'] ??= $top;
        if (!$rules['on']) {
            self::drain($store, $top, $deadline);
            $store->setMeta(self::STATE, ['hash' => $hash, 'v' => $top, 'd' => [], 'vc' => []]);
            return;
        }
        $now ??= Clock::now();
        $bounds = [];
        $cut = function (bool $on, ?int $days) use ($store, $top, $now, &$bounds): ?int {
            if (!$on) {
                return $top;
            }
            if (!$days) {
                return null;
            }
            $bounds[$days] ??= self::boundary($store, $now - $days * 86400000);
            return min($top, $bounds[$days]);
        };
        $groups = [];
        foreach ($types as $type) {
            $rule = self::rule($rules, $type);
            $groups['t:' . $type] = [$cut($rule['on'], $rule['days']), $type, null];
            if (!$rule['on']) {
                continue;
            }
            foreach ($rule['fields'] as $field => $fieldRule) {
                $groups['f:' . $type . ':' . $field] = [$cut($fieldRule['on'] ?? true, $fieldRule['days'] ?? null), $type, (string) $field];
            }
        }
        $groups['site'] = [$cut($rules['on'], $rules['days']), null, null];
        foreach ($groups as $key => [$bound, $type, $field]) {
            $done = (int) ($state['d'][$key] ?? 0);
            if ($bound === null || $done >= $bound || microtime(true) >= $deadline) {
                continue;
            }
            $where = "seq > $done AND seq <= $bound AND " . self::member($store, $type, $types);
            if ($field !== null) {
                $where .= ' AND LENGTH(subject) = 36 AND kind IN ' . $store->in(self::ENTRY_KINDS);
            }
            if (self::repeat($deadline, fn () => $field === null ? self::deleteWhere($store, $where) : self::stripWhere($store, $where, $field))) {
                $state['d'][$key] = $bound;
                $store->setMeta(self::STATE, $state);
            }
        }
        foreach ($state['vc'] as $type => $after) {
            if (microtime(true) >= $deadline) {
                break;
            }
            $next = in_array($type, $types, true) && self::counted(self::rule($rules, $type)) ? self::catchUpVersions($store, $type, self::rule($rules, $type), (string) $after, $guard, $deadline) : null;
            if ($next === null) {
                unset($state['vc'][$type]);
            } else {
                $state['vc'][$type] = $next;
            }
            $store->setMeta(self::STATE, $state);
        }
        $state['v'] = self::versions($store, $rules, $types, (int) $state['v'], $top, $guard, $deadline);
        $store->setMeta(self::STATE, $state);
    }

    private static function catchUpVersions(Store $store, string $type, array $rule, string $after, int $guard, float $deadline): ?string
    {
        $table = $store->table('op');
        [$low, $high] = self::range(Registry::instance()->get($type)->prefix());
        $after = $after === '' ? $low : $after;
        while (microtime(true) < $deadline) {
            $edge = $store->one("SELECT DISTINCT subject FROM $table WHERE subject > " . $store->str($after) . ' AND subject < ' . $store->str($high) . ' ORDER BY subject LIMIT 1 OFFSET ' . (self::SUBJECTS - 1));
            $upTo = $edge === null ? $high : (string) $edge['subject'];
            $subjects = "SELECT DISTINCT subject FROM $table WHERE subject > " . $store->str($after) . ' AND subject ' . ($edge === null ? '<' : '<=') . ' ' . $store->str($upTo) . ' AND LENGTH(subject) = 36';
            if (!self::prune($store, $subjects, $rule, $guard, $deadline)) {
                return $after === $low ? '' : $after;
            }
            if ($edge === null) {
                return null;
            }
            $after = $upTo;
        }
        return $after;
    }

    private static function versions(Store $store, array $rules, array $types, int $from, int $top, int $guard, float $deadline): int
    {
        $table = $store->table('op');
        $counted = [];
        foreach ($types as $prefix => $type) {
            $rule = self::rule($rules, $type);
            if (self::counted($rule)) {
                $counted[$prefix] = $rule;
            }
        }
        if (!$counted) {
            return $top;
        }
        while ($from < $top && microtime(true) < $deadline) {
            $to = min($top, $from + self::WINDOW);
            foreach ($counted as $prefix => $rule) {
                [$low, $high] = self::range((string) $prefix);
                self::prune($store, "SELECT DISTINCT subject FROM $table WHERE seq > $from AND seq <= $to AND subject >= " . $store->str($low) . ' AND subject < ' . $store->str($high) . ' AND LENGTH(subject) = 36', $rule, $guard, INF);
            }
            $from = $to;
        }
        return $from;
    }

    private static function prune(Store $store, string $subjects, array $rule, int $guard, float $deadline): bool
    {
        $complete = true;
        if ($rule['versions'] > 0) {
            $older = self::older($store, $subjects, $rule['versions']);
            $complete = self::repeat($deadline, fn () => self::deleteWhere($store, "seq <= $guard AND seq IN (SELECT seq FROM ($older) kept)"));
        }
        foreach ($rule['fields'] as $field => $fieldRule) {
            $keep = (int) ($fieldRule['versions'] ?? 0);
            if ($keep > 0 && ($rule['versions'] === 0 || $keep < $rule['versions'])) {
                $older = self::older($store, $subjects, $keep);
                $complete = self::repeat($deadline, fn () => self::stripWhere($store, "seq <= $guard AND kind IN " . $store->in(self::ENTRY_KINDS) . " AND seq IN (SELECT seq FROM ($older) kept)", (string) $field)) && $complete;
            }
        }
        return $complete;
    }

    private static function older(Store $store, string $subjects, int $keep): string
    {
        $table = $store->table('op');
        return "SELECT o.seq FROM $table o JOIN (SELECT s.subject, (SELECT i.seq FROM $table i WHERE i.subject = s.subject ORDER BY i.seq DESC LIMIT 1 OFFSET " . ($keep - 1) . ") AS cut FROM ($subjects) s) c ON o.subject = c.subject AND o.seq < c.cut";
    }

    private static function repeat(float $deadline, callable $step): bool
    {
        do {
            $count = $step();
        } while ($count === self::CHUNK && microtime(true) < $deadline);
        return $count < self::CHUNK;
    }

    private static function deleteWhere(Store $store, string $where): int
    {
        $table = $store->table('op');
        $sql = self::sqlite()
            ? "DELETE FROM $table WHERE seq IN (SELECT seq FROM $table WHERE $where LIMIT " . self::CHUNK . ')'
            : "DELETE FROM $table WHERE $where LIMIT " . self::CHUNK;
        return (int) $store->exec($sql);
    }

    private static function stripWhere(Store $store, string $where, string $field): int
    {
        $table = $store->table('op');
        $paths = ['$.data."' . $field . '"'];
        foreach (Languages::codes() as $code) {
            $paths[] = '$.data._i18n."' . $code . '"."' . $field . '"';
        }
        $quoted = implode(', ', array_map([$store, 'str'], $paths));
        if (self::sqlite()) {
            $has = '(' . implode(' OR ', array_map(fn ($path) => 'json_type(payload, ' . $store->str($path) . ') IS NOT NULL', $paths)) . ')';
            return (int) $store->exec("UPDATE $table SET payload = json_remove(payload, $quoted) WHERE seq IN (SELECT seq FROM $table WHERE $where AND $has LIMIT " . self::CHUNK . ')');
        }
        return (int) $store->exec("UPDATE $table SET payload = JSON_REMOVE(payload, $quoted) WHERE $where AND JSON_CONTAINS_PATH(payload, 'one', $quoted) LIMIT " . self::CHUNK);
    }

    private static function drain(Store $store, int $top, float $deadline): void
    {
        if (!Webhooks::all() && !self::sqlite()) {
            $store->exec('TRUNCATE TABLE ' . $store->table('op'));
            return;
        }
        self::repeat($deadline, fn () => self::deleteWhere($store, "seq <= $top"));
    }

    private static function member(Store $store, ?string $type, array $types): string
    {
        $ranges = [];
        foreach ($types as $prefix => $name) {
            [$low, $high] = self::range((string) $prefix);
            $ranges[$name] = '(subject >= ' . $store->str($low) . ' AND subject < ' . $store->str($high) . ')';
        }
        if ($type !== null) {
            return '(' . ($ranges[$type] ?? '1 = 0') . ' OR subject = ' . $store->str($type) . ')';
        }
        return $ranges ? 'NOT (' . implode(' OR ', $ranges) . ' OR subject IN ' . $store->in(array_values($types)) . ')' : '1 = 1';
    }

    private static function counted(array $rule): bool
    {
        return $rule['on'] && ($rule['versions'] > 0 || (bool) array_filter(array_column($rule['fields'], 'versions')));
    }

    private static function range(string $prefix): array
    {
        return [$prefix . '_', $prefix . '`'];
    }

    private static function sqlite(): bool
    {
        return (defined('DB_ENGINE') && DB_ENGINE === 'sqlite') || class_exists('WP_SQLite_DB', false);
    }

    private static function rule(array $rules, string $type): array
    {
        $own = $rules['types'][$type] ?? [];
        return [
            'on' => $rules['on'] && ($own['on'] ?? true),
            'versions' => (int) ($own['versions'] ?? $rules['versions']),
            'days' => (int) ($own['days'] ?? $rules['days']),
            'fields' => (array) ($own['fields'] ?? []),
        ];
    }

    private static function types(): array
    {
        $registry = Registry::instance();
        $out = [];
        foreach (array_keys($registry->raw()) as $type) {
            if ($registry->has((string) $type, 'node')) {
                $out[$registry->get((string) $type)->prefix()] = (string) $type;
            }
        }
        return $out;
    }

    private static function guard(): int
    {
        return Webhooks::all() ? (int) Webhooks::status()['seq'] : PHP_INT_MAX;
    }

    private static function head(Store $store): int
    {
        $row = $store->one('SELECT seq FROM ' . $store->table('op') . ' ORDER BY seq DESC LIMIT 1');
        return $row === null ? 0 : (int) $row['seq'];
    }

    private static function boundary(Store $store, int $before): int
    {
        $table = $store->table('op');
        $first = $store->one("SELECT seq, at FROM $table ORDER BY seq LIMIT 1");
        if ($first === null || (int) $first['at'] >= $before) {
            return 0;
        }
        $last = $store->one("SELECT seq, at FROM $table ORDER BY seq DESC LIMIT 1");
        if ((int) $last['at'] < $before) {
            return (int) $last['seq'];
        }
        $low = (int) $first['seq'];
        $high = (int) $last['seq'];
        while ($high - $low > 1) {
            $mid = intdiv($low + $high, 2);
            $row = $store->one("SELECT seq, at FROM $table WHERE seq >= $mid ORDER BY seq LIMIT 1");
            if ((int) $row['seq'] >= $high) {
                $high = $mid;
            } elseif ((int) $row['at'] < $before) {
                $low = (int) $row['seq'];
            } else {
                $high = (int) $row['seq'];
            }
        }
        return $low;
    }

    private static function saved(): array
    {
        if (self::$saved === null) {
            $saved = get_option(self::OPTION, null);
            if (!is_array($saved)) {
                $saved = ['on' => false, 'versions' => 0, 'days' => max(0, (int) get_option(Builder::RETENTION, 0)), 'types' => []];
            }
            $saved += ['on' => false, 'versions' => 0, 'days' => 0, 'types' => []];
            $saved['types'] = (array) $saved['types'];
            self::$saved = $saved;
        }
        return self::$saved;
    }

    private static function cleanRule(array $rule): array
    {
        $clean = [];
        if (isset($rule['on'])) {
            $clean['on'] = (bool) $rule['on'];
        }
        foreach (['versions', 'days'] as $key) {
            if (isset($rule[$key])) {
                $clean[$key] = (int) $rule[$key];
            }
        }
        return $clean;
    }

    private static function patchRule(string $path, array $current, array $rule): array
    {
        if (array_key_exists('on', $rule)) {
            if ($rule['on'] === null) {
                unset($current['on']);
            } else {
                $current['on'] = self::flag($path . '.on', $rule['on']);
            }
        }
        foreach (['versions', 'days'] as $key) {
            if (!array_key_exists($key, $rule)) {
                continue;
            }
            if ($rule[$key] === null) {
                unset($current[$key]);
            } else {
                $current[$key] = self::number($path . '.' . $key, $rule[$key]);
            }
        }
        return $current;
    }

    private static function flag(string $path, $value): bool
    {
        if (!is_bool($value)) {
            /* translators: %s: setting name */
            throw Failure::invalid($path, 'type', sprintf(__('%s is true or false', 'morphic'), $path));
        }
        return $value;
    }

    private static function number(string $path, $value): int
    {
        if (!is_numeric($value) || (int) $value != $value) {
            /* translators: %s: setting name */
            throw Failure::invalid($path, 'type', sprintf(__('%s is a whole number', 'morphic'), $path));
        }
        $value = (int) $value;
        if ($value < 0 || $value > self::MOST) {
            /* translators: 1: setting name, 2: highest allowed value */
            throw Failure::invalid($path, 'range', sprintf(__('%1$s is 0 (no limit) to %2$d', 'morphic'), $path, self::MOST));
        }
        return $value;
    }
}
