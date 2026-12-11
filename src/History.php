<?php

namespace Morphic;

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

final class History
{
    public const OPTION = 'morphic_history';
    public const LITE = ['versions' => 3, 'days' => 7];
    public const MOST = 10000000;
    private const STATE = 'history:state';
    private const BATCH = 5000;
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
        Rest::route('/history/(?P<type>[a-z][a-z0-9_]{0,63})', 'DELETE', function (\WP_REST_Request $request) {
            Rest::admin();
            return self::clear((string) $request['type'], null, microtime(true) + Builder::REQUEST_BUDGET);
        });
        Rest::route('/items/(?P<type>[a-z][a-z0-9_]{0,63})/(?P<id>[a-z]{3}_[0-9a-f]{32})/history', 'DELETE', function (\WP_REST_Request $request) {
            Rest::admin();
            return self::clear((string) $request['type'], (string) $request['id'], microtime(true) + Builder::REQUEST_BUDGET);
        });
    }

    public static function limits(): array
    {
        $limits = (array) apply_filters('morphic/history_limits', self::LITE);
        return ['versions' => max(0, (int) ($limits['versions'] ?? self::LITE['versions'])), 'days' => max(0, (int) ($limits['days'] ?? self::LITE['days']))];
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
        return ['settings' => $settings, 'limits' => self::limits()];
    }

    public static function all(): array
    {
        $limits = self::limits();
        $saved = self::saved();
        $out = ['on' => (bool) $saved['on'], 'versions' => self::cap($saved['versions'], $limits['versions']), 'days' => self::cap($saved['days'], $limits['days']), 'types' => []];
        foreach ($saved['types'] as $type => $rule) {
            $clean = self::capRule((array) $rule, $limits);
            foreach ((array) ($rule['fields'] ?? []) as $field => $fieldRule) {
                $clean['fields'][$field] = self::capRule((array) $fieldRule, $limits);
            }
            $out['types'][$type] = $clean;
        }
        return $out;
    }

    public static function change(array $changes): array
    {
        $limits = self::limits();
        $registry = Registry::instance();
        $next = self::saved();
        if (array_key_exists('on', $changes)) {
            $next['on'] = self::flag('on', $changes['on']);
        }
        foreach (['versions', 'days'] as $key) {
            if (array_key_exists($key, $changes)) {
                $next[$key] = self::number($key, $changes[$key], $limits[$key]);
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
                $current = self::patchRule('types.' . $type, $next['types'][$type] ?? [], $rule, $limits);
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
                        $clean = self::patchRule($path, $current['fields'][$field] ?? [], $fieldRule, $limits);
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
        $table = $store->table('op');
        $guard = self::guard();
        if ($id !== null) {
            if (Id::prefix($id) !== $manifest->prefix()) {
                throw Failure::notFound($type . ' ' . $id);
            }
            $where = '(subject = ' . $store->str($id) . ' OR subject LIKE ' . $store->str($store->db()->esc_like($id . '/') . '%') . ')';
        } else {
            [$low, $high] = self::range($type);
            $where = '((subject >= ' . $store->str($low) . ' AND subject < ' . $store->str($high) . ') OR subject = ' . $store->str($type) . ')';
        }
        $deleted = 0;
        do {
            $seqs = array_column($store->rows("SELECT seq FROM $table WHERE $where AND seq <= $guard ORDER BY seq LIMIT " . self::BATCH), 'seq');
            if ($seqs) {
                self::remove($store, $seqs);
                $deleted += count($seqs);
            }
            $more = count($seqs) === self::BATCH;
        } while ($more && microtime(true) < $deadline);
        return ['deleted' => $deleted, 'more' => $more];
    }

    public static function trim(Store $store, float $deadline, ?int $now = null): void
    {
        $rules = self::all();
        $state = $store->meta(self::STATE) ?? [];
        $guard = self::guard();
        $head = self::head($store);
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
        $state['v'] ??= min($guard, $head);
        $now ??= Clock::now();
        $bounds = [];
        $cut = function (bool $on, ?int $days) use ($store, $guard, $head, $now, &$bounds): ?int {
            if (!$on) {
                return min($guard, $head);
            }
            if (!$days) {
                return null;
            }
            $bounds[$days] ??= self::boundary($store, $now - $days * 86400000);
            return min($guard, $bounds[$days]);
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
            if ($bound === null || microtime(true) >= $deadline) {
                continue;
            }
            if (!isset($state['d'][$key]) && $type !== null) {
                $state['c'][$key] ??= ['s' => '', 'q' => 0, 'b' => $bound];
                $state['c'][$key] = self::catchUp($store, $state['c'][$key], $type, $field, $types, $deadline);
                if ($state['c'][$key] !== null) {
                    $store->setMeta(self::STATE, $state);
                    continue;
                }
                unset($state['c'][$key]);
                $state['d'][$key] = $groups[$key][0];
            }
            $state['d'][$key] = self::sweep($store, (int) ($state['d'][$key] ?? 0), $bound, $type, $field, $types, $deadline);
            $store->setMeta(self::STATE, $state);
        }
        foreach ($state['vc'] as $type => $after) {
            if (microtime(true) >= $deadline) {
                break;
            }
            $rule = in_array($type, $types, true) ? self::rule($rules, $type) : null;
            $next = $rule !== null && self::counted($rule) ? self::catchUpVersions($store, $type, $rule, (string) $after, $guard, $deadline) : null;
            if ($next === null) {
                unset($state['vc'][$type]);
            } else {
                $state['vc'][$type] = $next;
            }
            $store->setMeta(self::STATE, $state);
        }
        $state['v'] = self::versions($store, $rules, $types, (int) $state['v'], min($guard, $head), $guard, $deadline);
        $store->setMeta(self::STATE, $state);
    }

    private static function catchUp(Store $store, array $cursor, string $type, ?string $field, array $types, float $deadline): ?array
    {
        $table = $store->table('op');
        [$low, $high] = self::range($type);
        $bound = (int) $cursor['b'];
        if ($cursor['s'] === '') {
            $cursor['s'] = $low;
            if ($field === null) {
                self::remove($store, array_column($store->rows("SELECT seq FROM $table WHERE subject = " . $store->str($type) . " AND seq <= $bound"), 'seq'));
            }
        }
        while (microtime(true) < $deadline) {
            $from = $store->str($cursor['s']);
            $rows = $store->rows("SELECT seq, kind, subject FROM $table WHERE subject >= $from AND subject < " . $store->str($high) . " AND (subject > $from OR seq > " . (int) $cursor['q'] . ") AND seq <= $bound ORDER BY subject, seq LIMIT " . self::BATCH);
            $hits = [];
            foreach ($rows as $row) {
                if (self::owner((string) $row['subject'], $types) === $type && ($field === null || (in_array($row['kind'], self::ENTRY_KINDS, true) && Id::valid((string) $row['subject'])))) {
                    $hits[] = (int) $row['seq'];
                }
            }
            if ($hits) {
                $field === null ? self::remove($store, $hits) : self::strip($store, array_fill_keys($hits, [$field]));
            }
            if (count($rows) < self::BATCH) {
                return null;
            }
            $last = $rows[count($rows) - 1];
            $cursor['s'] = (string) $last['subject'];
            $cursor['q'] = (int) $last['seq'];
        }
        return $cursor;
    }

    private static function catchUpVersions(Store $store, string $type, array $rule, string $after, int $guard, float $deadline): ?string
    {
        $table = $store->table('op');
        [$low, $high] = self::range($type);
        $after = $after === '' ? $low : $after;
        while (microtime(true) < $deadline) {
            $subjects = array_column($store->rows("SELECT DISTINCT subject FROM $table WHERE subject > " . $store->str($after) . ' AND subject < ' . $store->str($high) . ' ORDER BY subject LIMIT 1000'), 'subject');
            if (!$subjects) {
                return null;
            }
            $after = (string) end($subjects);
            $entries = array_values(array_filter($subjects, fn ($subject) => Id::valid((string) $subject)));
            if ($entries) {
                self::prune($store, array_fill_keys($entries, $rule), 0, $guard);
            }
        }
        return $after;
    }

    private static function sweep(Store $store, int $done, int $bound, ?string $type, ?string $field, array $types, float $deadline): int
    {
        $table = $store->table('op');
        while ($done < $bound && microtime(true) < $deadline) {
            $rows = $store->rows("SELECT seq, kind, subject FROM $table WHERE seq > $done AND seq <= $bound ORDER BY seq LIMIT " . self::BATCH);
            $hits = [];
            foreach ($rows as $row) {
                if (self::owner((string) $row['subject'], $types) !== $type) {
                    continue;
                }
                if ($field === null || (in_array($row['kind'], self::ENTRY_KINDS, true) && Id::valid((string) $row['subject']))) {
                    $hits[] = (int) $row['seq'];
                }
            }
            if ($hits) {
                $field === null ? self::remove($store, $hits) : self::strip($store, array_fill_keys($hits, [$field]));
            }
            $done = count($rows) < self::BATCH ? $bound : (int) $rows[count($rows) - 1]['seq'];
        }
        return $done;
    }

    private static function versions(Store $store, array $rules, array $types, int $from, int $top, int $guard, float $deadline): int
    {
        $table = $store->table('op');
        while ($from < $top && microtime(true) < $deadline) {
            $rows = $store->rows("SELECT seq, subject FROM $table WHERE seq > $from AND seq <= $top ORDER BY seq LIMIT " . self::BATCH);
            $subjects = [];
            foreach ($rows as $row) {
                $subject = (string) $row['subject'];
                $type = Id::valid($subject) ? self::owner($subject, $types) : null;
                if ($type === null) {
                    continue;
                }
                $rule = self::rule($rules, $type);
                if (self::counted($rule)) {
                    $subjects[$subject] = $rule;
                }
            }
            if ($subjects) {
                self::prune($store, $subjects, $from, $guard);
            }
            $from = count($rows) < self::BATCH ? $top : (int) $rows[count($rows) - 1]['seq'];
        }
        return $from;
    }

    private static function prune(Store $store, array $subjects, int $from, int $guard): void
    {
        $table = $store->table('op');
        foreach (array_chunk(array_keys($subjects), 1000) as $chunk) {
            $ops = [];
            foreach ($store->rows("SELECT seq, kind, subject FROM $table WHERE subject IN " . $store->in($chunk) . ' ORDER BY subject, seq DESC') as $op) {
                $ops[$op['subject']][] = $op;
            }
            $drop = [];
            $strip = [];
            foreach ($ops as $subject => $list) {
                $rule = $subjects[$subject];
                $fresh = $from === 0 ? count($list) : count(array_filter($list, fn ($op) => (int) $op['seq'] > $from));
                foreach ($list as $index => $op) {
                    $seq = (int) $op['seq'];
                    if ($seq > $guard) {
                        continue;
                    }
                    if ($rule['versions'] > 0 && $index >= $rule['versions']) {
                        $drop[] = $seq;
                        continue;
                    }
                    if (!in_array($op['kind'], self::ENTRY_KINDS, true)) {
                        continue;
                    }
                    foreach ($rule['fields'] as $field => $fieldRule) {
                        $keep = (int) ($fieldRule['versions'] ?? 0);
                        if ($keep > 0 && $index >= $keep && $index < $keep + $fresh) {
                            $strip[$seq][] = (string) $field;
                        }
                    }
                }
            }
            if ($drop) {
                self::remove($store, $drop);
            }
            if ($strip) {
                self::strip($store, $strip);
            }
        }
    }

    private static function counted(array $rule): bool
    {
        return $rule['on'] && ($rule['versions'] > 0 || (bool) array_filter(array_column($rule['fields'], 'versions')));
    }

    private static function range(string $type): array
    {
        $prefix = Registry::instance()->get($type)->prefix();
        return [$prefix . '_', $prefix . '`'];
    }

    private static function remove(Store $store, array $seqs): void
    {
        foreach (array_chunk($seqs, 1000) as $chunk) {
            $store->exec('DELETE FROM ' . $store->table('op') . ' WHERE seq IN (' . implode(',', array_map('intval', $chunk)) . ')');
        }
    }

    private static function strip(Store $store, array $fieldsBySeq): void
    {
        $table = $store->table('op');
        foreach (array_chunk(array_keys($fieldsBySeq), 200) as $chunk) {
            $list = implode(',', array_map('intval', $chunk));
            $cases = [];
            foreach ($store->rows("SELECT seq, payload FROM $table WHERE seq IN ($list)") as $row) {
                $payload = json_decode((string) $row['payload'], true);
                if (!is_array($payload) || !is_array($payload['data'] ?? null)) {
                    continue;
                }
                $changed = false;
                foreach ($fieldsBySeq[(int) $row['seq']] as $field) {
                    if (array_key_exists($field, $payload['data'])) {
                        unset($payload['data'][$field]);
                        $changed = true;
                    }
                    foreach ((array) ($payload['data']['_i18n'] ?? []) as $lang => $values) {
                        if (is_array($values) && array_key_exists($field, $values)) {
                            unset($payload['data']['_i18n'][$lang][$field]);
                            $changed = true;
                        }
                    }
                }
                if ($changed) {
                    $cases[] = 'WHEN ' . (int) $row['seq'] . ' THEN ' . $store->str((string) wp_json_encode($payload));
                }
            }
            if ($cases) {
                $store->exec("UPDATE $table SET payload = CASE seq " . implode(' ', $cases) . " END WHERE seq IN ($list)");
            }
        }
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

    private static function owner(string $subject, array $types): ?string
    {
        $prefix = substr($subject, 0, 3);
        if (isset($types[$prefix]) && Id::valid(substr($subject, 0, 36))) {
            return $types[$prefix];
        }
        return in_array($subject, $types, true) ? $subject : null;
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
                $saved = ['on' => true, 'versions' => 0, 'days' => max(0, (int) get_option(Builder::RETENTION, 0)), 'types' => []];
            }
            $saved += ['on' => true, 'versions' => 0, 'days' => 0, 'types' => []];
            $saved['types'] = (array) $saved['types'];
            self::$saved = $saved;
        }
        return self::$saved;
    }

    private static function cap($value, int $limit): int
    {
        $value = (int) $value;
        return $limit === 0 ? $value : ($value === 0 ? $limit : min($value, $limit));
    }

    private static function capRule(array $rule, array $limits): array
    {
        $clean = [];
        if (isset($rule['on'])) {
            $clean['on'] = (bool) $rule['on'];
        }
        foreach (['versions', 'days'] as $key) {
            if (isset($rule[$key])) {
                $clean[$key] = self::cap($rule[$key], $limits[$key]);
            }
        }
        return $clean;
    }

    private static function patchRule(string $path, array $current, array $rule, array $limits): array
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
                $current[$key] = self::number($path . '.' . $key, $rule[$key], $limits[$key]);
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

    private static function number(string $path, $value, int $limit): int
    {
        if (!is_numeric($value) || (int) $value != $value) {
            /* translators: %s: setting name */
            throw Failure::invalid($path, 'type', sprintf(__('%s is a whole number', 'morphic'), $path));
        }
        $value = (int) $value;
        if ($limit === 0 && ($value < 0 || $value > self::MOST)) {
            /* translators: 1: setting name, 2: highest allowed value */
            throw Failure::invalid($path, 'range', sprintf(__('%1$s is 0 (no limit) to %2$d', 'morphic'), $path, self::MOST));
        }
        if ($limit > 0 && ($value < 1 || $value > $limit)) {
            /* translators: 1: setting name, 2: highest allowed value */
            throw Failure::invalid($path, 'range', sprintf(__('%1$s is 1 to %2$d; Morphic Pro has no limit', 'morphic'), $path, $limit));
        }
        return $value;
    }
}
