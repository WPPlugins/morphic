<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Access
{
    public const ACTIONS = ['read', 'create', 'update', 'delete', 'full'];

    public static function admin(): bool
    {
        return current_user_can('manage_options');
    }

    public static function rules(Manifest $manifest, string $action): array
    {
        $rules = $manifest->access[$action] ?? [];
        return is_array($rules) ? array_map('strval', $rules) : [];
    }

    public static function publicRead(Manifest $manifest): bool
    {
        return in_array('public', self::rules($manifest, 'read'), true);
    }

    public static function can(Manifest $manifest, string $action): bool
    {
        if (self::admin()) {
            return true;
        }
        if (Keys::allows($manifest, $action)) {
            return true;
        }
        if ($action === 'full') {
            return (bool) apply_filters('morphic/can_full', false, $manifest);
        }
        foreach (self::rules($manifest, $action) as $rule) {
            if ($rule === 'public') {
                return true;
            }
            if ($rule === 'authenticated' && is_user_logged_in()) {
                return true;
            }
            if (str_starts_with($rule, 'role:')) {
                $user = wp_get_current_user();
                if (in_array(substr($rule, 5), (array) $user->roles, true)) {
                    return true;
                }
                continue;
            }
            if ($rule !== 'authenticated' && current_user_can($rule)) {
                return true;
            }
        }
        return false;
    }

    public static function require(Manifest $manifest, string $action): void
    {
        if (!self::can($manifest, $action)) {
            /* translators: 1: action name, 2: model type name */
            throw new Failure('forbidden', sprintf(__('you may not %1$s %2$s', 'morphic'), $action, $manifest->type));
        }
    }

    public static function actor(): ?string
    {
        $user = get_current_user_id();
        return $user > 0 ? 'wp:' . $user : null;
    }

    public static function shape(Manifest $manifest, array $node, bool $full): array
    {
        foreach ($manifest->fields as $name => $field) {
            if (!array_key_exists($name, $node['data'])) {
                continue;
            }
            if (!empty($field['hidden']) && !$full) {
                unset($node['data'][$name]);
                continue;
            }
            if (($field['secret'] ?? '') === 'hash') {
                $node['data'][$name] = Validator::REDACTED;
            } elseif (($field['secret'] ?? '') === 'seal') {
                $plain = $full ? apply_filters('morphic/unseal', null, $node['data'][$name], $field, $manifest) : null;
                $node['data'][$name] = is_string($plain) ? $plain : Validator::REDACTED;
            }
        }
        if (!$full) {
            $node['data'] = array_intersect_key($node['data'], $manifest->fields + ['_i18n' => true]);
            if (is_array($node['data']['_i18n'] ?? null)) {
                foreach ($node['data']['_i18n'] as $lang => $values) {
                    $node['data']['_i18n'][$lang] = is_array($values) ? array_filter($values, static fn ($key): bool => isset($manifest->fields[$key]) && empty($manifest->fields[$key]['hidden']) && empty($manifest->fields[$key]['secret']), ARRAY_FILTER_USE_KEY) : [];
                }
            }
            unset($node['actor']);
        }
        return (array) apply_filters('morphic/shape', $node, $manifest, $full);
    }
}
