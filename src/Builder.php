<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Builder
{
    public const HOOK = 'morphic_work';
    public const RETENTION = 'morphic_history_days';
    private const BUDGET = 20;
    private const CLEAR_BATCH = 5000;
    private const FILL_BATCH = 200;
    private const OPS_BATCH = 100;
    private const TRIM_BATCH = 5000;

    public static function structures(Manifest $manifest): array
    {
        $out = [];
        foreach ($manifest->indexes as $name => $index) {
            $out['idx:' . $name] = wp_json_encode($index);
        }
        foreach ($manifest->unique as $name => $rule) {
            $normalise = [];
            foreach ($rule['fields'] as $field) {
                $normalise[$field] = [$manifest->fields[$field]['normalise'] ?? [], $manifest->fieldKind($field)];
            }
            $out['uniq:' . $name] = wp_json_encode([$rule, $normalise]);
        }
        foreach ($manifest->fulltext as $field) {
            $out['text:' . $field] = $field;
        }
        return (array) apply_filters('morphic/structures', $out, $manifest);
    }

    public static function plan(?Manifest $old, Manifest $new): void
    {
        if ($new->kind !== 'node') {
            return;
        }
        $store = Store::instance();
        $before = $old !== null ? self::structures($old) : [];
        $after = self::structures($new);
        $reshaped = $old !== null && isset($new->raw['upgrade'][(string) $old->v]);
        $populated = $store->hasNodes($new->type);
        foreach ($before as $key => $signature) {
            if (!isset($after[$key])) {
                [$struct, $name] = explode(':', $key, 2);
                $store->setMeta('drop:' . $new->type . ':' . $struct . ':' . $name, ['at' => Clock::now()]);
            }
        }
        foreach ($after as $key => $signature) {
            $changed = !isset($before[$key]) || $before[$key] !== $signature || $reshaped;
            if (!$changed || !$populated) {
                continue;
            }
            [$struct, $name] = explode(':', $key, 2);
            $store->setMeta('drop:' . $new->type . ':' . $struct . ':' . $name, null);
            $store->setMeta('build:' . $new->type . ':' . $struct . ':' . $name, [
                'state' => 'building',
                'phase' => isset($before[$key]) ? 'clear' : 'fill',
                'after' => '',
                'started' => Clock::now(),
            ]);
        }
        self::kick();
    }

    public static function retry(string $type, string $struct, string $name): void
    {
        $store = Store::instance();
        $store->setMeta('build:' . $type . ':' . $struct . ':' . $name, ['state' => 'building', 'phase' => 'clear', 'after' => '', 'started' => Clock::now()]);
        Registry::instance()->flush();
        self::kick();
    }

    private static function migrating(array $states): bool
    {
        $running = fn ($s) => in_array($s['state'] ?? '', ['running', 'measuring'], true);
        return PHP_VERSION_ID >= 80400 ? array_any($states, $running) : (bool) array_filter($states, $running);
    }

    public static function kick(): void
    {
        if (!wp_next_scheduled(self::HOOK)) {
            wp_schedule_single_event(time(), self::HOOK);
        }
    }

    public static function pending(): bool
    {
        $store = Store::instance();
        foreach (['build:', 'drop:'] as $prefix) {
            foreach ($store->metaPrefix($prefix) as $value) {
                if (($value['state'] ?? 'building') !== 'failed') {
                    return true;
                }
            }
        }
        return Webhooks::behind() || (bool) Store::instance()->metaPrefix('bridge:backfill:') || self::migrating(Store::instance()->metaPrefix('migrate:')) || (bool) apply_filters('morphic/pending', false);
    }

    public static function run(): void
    {
        global $wpdb;
        $lock = 'morphic_work_' . md5(DB_NAME . '.' . $wpdb->prefix);
        if ((int) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 0)', $lock)) !== 1) {
            return;
        }
        try {
            $deadline = microtime(true) + self::BUDGET;
            update_option('morphic_last_work', time(), false);
            $store = Store::instance();
            $registry = Registry::instance();
            while (microtime(true) < $deadline && self::builds($store, $registry, $deadline)) {
            }
            self::drops($store, $deadline);
            do_action('morphic/work', $store, $deadline);
            self::trim($store, $deadline);
            Webhooks::deliver($store, $deadline);
            if (self::pending()) {
                wp_schedule_single_event(time() + 5, self::HOOK);
            }
        } finally {
            $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
        }
    }

    public static function trim(Store $store, float $deadline): void
    {
        $days = (int) get_option(self::RETENTION, 0);
        if ($days < 1) {
            return;
        }
        $before = Clock::now() - $days * 86400000;
        $guard = Webhooks::status()['seq'];
        $where = 'at < ' . $before . (Webhooks::all() ? ' AND seq <= ' . (int) $guard : '');
        while (microtime(true) < $deadline) {
            $store->exec('DELETE FROM ' . $store->table('op') . " WHERE $where ORDER BY seq LIMIT " . self::TRIM_BATCH);
            if ((int) $store->db()->rows_affected < self::TRIM_BATCH) {
                break;
            }
        }
    }

    private static function builds(Store $store, Registry $registry, float $deadline): bool
    {
        $worked = false;
        foreach ($store->metaPrefix('build:') as $key => $state) {
            if (($state['state'] ?? '') !== 'building' || microtime(true) >= $deadline) {
                continue;
            }
            [, $type, $struct, $name] = explode(':', $key, 4);
            if (!$registry->has($type)) {
                $store->setMeta($key, null);
                continue;
            }
            try {
                if ($state['phase'] === 'clear') {
                    if ($store->clear($type, $struct, $name, self::CLEAR_BATCH) === 0) {
                        $state['phase'] = 'fill';
                    }
                    $store->setMeta($key, $state);
                } else {
                    $ids = $store->idsOfType($type, (string) $state['after'], max(1, (int) apply_filters('morphic/fill_batch', self::FILL_BATCH, $type, $struct, $name)));
                    if (!$ids) {
                        $store->setMeta($key, null);
                    } else {
                        $error = $store->fill($type, $struct, $name, $ids);
                        if ($error !== null) {
                            $store->setMeta($key, ['state' => 'failed', 'error' => $error, 'at' => Clock::now()]);
                        } else {
                            $state['after'] = PHP_VERSION_ID >= 80500 ? array_last($ids) : end($ids);
                            $store->setMeta($key, $state);
                        }
                    }
                }
            } catch (Failure $failure) {
                $store->setMeta($key, ['state' => 'failed', 'error' => $failure->getMessage(), 'at' => Clock::now()]);
            }
            $worked = true;
            $registry->flush();
        }
        return $worked;
    }

    private static function drops(Store $store, float $deadline): void
    {
        foreach ($store->metaPrefix('drop:') as $key => $_) {
            [, $type, $struct, $name] = explode(':', $key, 4);
            while (microtime(true) < $deadline) {
                if ($store->clear($type, $struct, $name, self::CLEAR_BATCH) === 0) {
                    $store->setMeta($key, null);
                    break;
                }
            }
        }
    }

    public static function opsBatch(): int
    {
        return self::OPS_BATCH;
    }
}
