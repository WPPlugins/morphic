<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Languages
{
    public const OPTION = 'morphic_languages';
    public static function all(): array
    {
        $stored = self::stored();
        if (is_array($stored) && $stored && (PHP_VERSION_ID >= 80100 ? array_is_list($stored) : Validator::isList($stored)) && self::wellFormed($stored)) {
            return $stored;
        }
        if (!empty($stored) && function_exists('wp_trigger_error')) {
            wp_trigger_error(__METHOD__, __('Morphic: the stored languages are invalid, so the site locale is used.', 'morphic'), E_USER_WARNING);
        }
        $code = 'en';
        if (function_exists('get_locale')) {
            $code = strtolower(substr((string) get_locale(), 0, 2)) ?: 'en';
        }

        return [['code' => $code, 'name' => strtoupper($code)]];
    }

    public static function default(): string
    {
        return self::all()[0]['code'];
    }

    public static function codes(): array
    {
        return array_column(self::all(), 'code');
    }

    public static function save(array $list): array
    {
        $normalised = [];
        foreach ($list as $item) {
            $item = is_array($item) ? $item : [];
            $code = is_string($item['code'] ?? null) ? strtolower(trim($item['code'])) : '';
            if (!preg_match('/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/', $code)) {
                throw Failure::invalid('languages', 'code', __('language codes look like en, fr or pt-br', 'morphic'));
            }
            $name = mb_substr(sanitize_text_field(is_string($item['name'] ?? null) ? $item['name'] : ''), 0, 60);
            $normalised[$code] ??= ['code' => $code, 'name' => $name !== '' ? $name : strtoupper($code)];
        }
        if (!$normalised) {
            throw Failure::invalid('languages', 'required', __('keep at least one language', 'morphic'));
        }
        if (count($normalised) > 100) {
            throw Failure::invalid('languages', 'max', __('at most 100 languages', 'morphic'));
        }
        $saved = array_values($normalised);
        update_option(self::OPTION, $saved, true);
        update_option(Pages::FLUSH, 1, true);

        return $saved;
    }

    public static function routes(): void
    {
        Rest::route('/settings/languages', 'GET', function (\WP_REST_Request $r) {
            return ['items' => self::all()];
        });
        Rest::route('/settings/languages', 'PUT', function (\WP_REST_Request $r) {
            Rest::admin();
            $b = Rest::body($r);

            return ['items' => self::save(is_array($b['items'] ?? null) ? $b['items'] : [])];
        });
    }

    private static function stored(): mixed
    {
        if (function_exists('get_option')) {
            return get_option(self::OPTION, []);
        }
        global $wpdb;

        return maybe_unserialize($wpdb->get_var($wpdb->prepare("SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", self::OPTION)));
    }

    private static function wellFormed(array $list): bool
    {
        foreach ($list as $item) {
            if (!is_array($item) || !is_string($item['code'] ?? null) || !is_string($item['name'] ?? null)) {
                return false;
            }
        }

        return true;
    }
}
