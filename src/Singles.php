<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Singles
{
    private static array $cache = [];

    public static function id(string $type): ?string
    {
        $m = Store::instance()->meta('single:' . $type);
        return is_array($m) && is_string($m['id'] ?? null) ? $m['id'] : null;
    }

    private static function assertSingle(string $type): void
    {
        if (empty(Registry::instance()->get($type)->raw['single'])) {
            /* translators: %s: type name */
            throw new Failure('not_found', sprintf(__('%s is not a settings page', 'morphic'), $type));
        }
    }

    public static function entry(string $type): ?array
    {
        self::assertSingle($type);
        if (array_key_exists($type, self::$cache)) {
            return self::$cache[$type];
        }
        $id = self::id($type);
        if ($id === null) {
            return null;
        }
        try {
            $node = Store::instance()->get($id);
        } catch (Failure $e) {
            return null;
        }
        return self::$cache[$type] = $node;
    }

    public static function value(string $type, string $field)
    {
        $e = self::entry($type);
        return $e['data'][$field] ?? null;
    }

    public static function save(string $type, array $data, ?int $rev): array
    {
        $m = Registry::instance()->get($type);
        if (empty($m->raw['single'])) {
            /* translators: %s: type name */
            throw Failure::invalid('type', 'single', sprintf(__('%s is not a settings page', 'morphic'), $type));
        }
        foreach (array_keys($data) as $name) {
            if ($name !== '_i18n' && !isset($m->fields[$name])) {
                /* translators: 1: field name, 2: model name */
                throw Failure::invalid((string) $name, 'unknown', sprintf(__('%1$s is not a field of %2$s', 'morphic'), $name, $type));
            }
        }
        $node = Store::instance()->atomic(function () use ($type, $data, $rev) {
            $id = self::id($type);
            if ($id === null) {
                $node = Store::instance()->put($type, null, $data, null, null, Access::actor(), null);
                Store::instance()->setMeta('single:' . $type, ['id' => $node['id']]);
                return $node;
            }
            return Store::instance()->put($type, $id, $data, $rev, false, Access::actor(), null, null, true);
        });
        unset(self::$cache[$type]);
        return $node;
    }

    public static function routes(): void
    {
        Rest::route('/single/(?P<type>[a-z][a-z0-9_]{0,63})', 'GET', function (\WP_REST_Request $r) {
            $type = (string) $r['type'];
            $m = Registry::instance()->get($type);
            if (!Access::can($m, 'read')) {
                /* translators: %s: type name */
                throw new Failure('forbidden', sprintf(__('you may not read %s', 'morphic'), $type));
            }
            self::assertSingle($type);
            $id = self::id($type);
            if ($id === null) {
                return ['id' => null, 'type' => $type, 'rev' => 0, 'data' => new \stdClass()];
            }
            return (new Api([Access::class, 'can'], true))->item($type, $id, Rest::query($r));
        });
        Rest::route('/single/(?P<type>[a-z][a-z0-9_]{0,63})', 'PUT', function (\WP_REST_Request $r) {
            $type = (string) $r['type'];
            $m = Registry::instance()->get($type);
            if (!Access::can($m, 'update')) {
                /* translators: %s: type name */
                throw new Failure('forbidden', sprintf(__('you may not update %s', 'morphic'), $type));
            }
            $b = Rest::body($r);
            $node = self::save($type, is_array($b['data'] ?? null) ? $b['data'] : [], Rest::rev($b['rev'] ?? null));
            return (new Api([Access::class, 'can'], true))->language('all')->shapeMany([$node], [], false)[0];
        });
    }
}
