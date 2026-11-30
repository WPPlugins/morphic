<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Keys
{
    public const OPTION = 'morphic_keys';

    private static ?array $current = null;
    private static bool $resolved = false;

    public static function all(): array
    {
        $entries = get_option(self::OPTION, []);
        return is_array($entries) ? $entries : [];
    }

    public static function list(): array
    {
        return array_map([self::class, 'shape'], self::all());
    }

    public static function create(string $name, bool $write, array $models): array
    {
        $plain = 'mk_' . bin2hex(random_bytes(20));
        $entry = [
            'id' => bin2hex(random_bytes(6)),
            'name' => $name !== '' ? $name : __('API key', 'morphic'),
            'prefix' => substr($plain, 0, 7),
            'hash' => hash_hmac('sha256', $plain, wp_salt('auth')),
            'write' => $write,
            'models' => array_values(array_map('strval', $models)),
            'created' => time(),
            'used' => null,
        ];
        $entries = self::all();
        $entries[] = $entry;
        self::save($entries);
        return self::shape($entry) + ['key' => $plain];
    }

    public static function delete(string $id): void
    {
        $entries = self::all();
        $kept = array_values(array_filter($entries, fn ($entry) => ($entry['id'] ?? '') !== $id));
        if (count($kept) === count($entries)) {
            /* translators: %s: key identifier */
            throw Failure::notFound(sprintf(__('key %s', 'morphic'), $id));
        }
        self::save($kept);
    }

    public static function current(): ?array
    {
        if (!self::$resolved) {
            self::$resolved = true;
            $plain = sanitize_text_field(wp_unslash((string) ($_SERVER['HTTP_X_MORPHIC_KEY'] ?? '')));
            $authorization = sanitize_text_field(wp_unslash((string) ($_SERVER['HTTP_AUTHORIZATION'] ?? '')));
            if (str_starts_with($authorization, 'Bearer mk_')) {
                $plain = substr($authorization, 7);
            }
            if (str_starts_with($plain, 'mk_')) {
                $hash = hash_hmac('sha256', $plain, wp_salt('auth'));
                $entries = self::all();
                foreach ($entries as $i => $entry) {
                    if (!hash_equals((string) ($entry['hash'] ?? ''), $hash)) {
                        continue;
                    }
                    self::$current = $entry;
                    do_action('morphic/key_used', $entry);
                    $used = $entry['used'] ?? null;
                    if ($used === null || time() - (int) $used > 300) {
                        self::$current['used'] = time();
                        $fresh = self::all();
                        foreach ($fresh as $j => $row) {
                            if (hash_equals((string) ($row['hash'] ?? ''), $hash)) {
                                $fresh[$j]['used'] = time();
                                self::save($fresh);
                                break;
                            }
                        }
                    }
                    break;
                }
            }
        }
        return self::$current;
    }

    public static function allows(Manifest $manifest, string $action): bool
    {
        $key = self::current();
        if ($key === null) {
            return false;
        }
        if (!empty($key['models']) && !in_array($manifest->type, $key['models'], true)) {
            return false;
        }
        return $action === 'read' || ($key['write'] && in_array($action, ['create', 'update', 'delete'], true));
    }

    public static function routes(): void
    {
        Rest::route('/keys', 'GET', function (\WP_REST_Request $r): array {
            Rest::admin();
            return ['items' => self::list()];
        });
        Rest::route('/keys', 'POST', function (\WP_REST_Request $r): array {
            Rest::admin();
            $b = Rest::body($r);
            return self::create((string) ($b['name'] ?? ''), !empty($b['write']), (array) ($b['models'] ?? []));
        });
        Rest::route('/keys/(?P<id>[a-f0-9]{12})', 'DELETE', function (\WP_REST_Request $r): array {
            Rest::admin();
            self::delete((string) $r['id']);
            return ['deleted' => true];
        });
    }

    private static function shape(array $entry): array
    {
        return [
            'id' => (string) ($entry['id'] ?? ''),
            'name' => (string) ($entry['name'] ?? ''),
            'prefix' => (string) ($entry['prefix'] ?? ''),
            'write' => (bool) ($entry['write'] ?? false),
            'models' => array_values((array) ($entry['models'] ?? [])),
            'created' => (int) ($entry['created'] ?? 0),
            'used' => isset($entry['used']) ? (int) $entry['used'] : null,
        ];
    }

    private static function save(array $entries): void
    {
        update_option(self::OPTION, array_values($entries), false);
    }
}
