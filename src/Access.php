<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Access
{
    public const ACTIONS = ['read', 'create', 'update', 'delete', 'full'];
    private const DEPTH = 8;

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
        $key = Keys::current();
        if ($key !== null && !Keys::allows($manifest, $action) && (in_array($action, ['create', 'update', 'delete'], true) || self::admin())) {
            return false;
        }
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
            } else {
                $node['data'][$name] = self::nested($field, $node['data'][$name], $full, 0);
            }
        }
        if (!$full) {
            $node['data'] = array_intersect_key($node['data'], $manifest->fields + ['_i18n' => true]);
            unset($node['actor']);
        }
        if (is_array($node['data']['_i18n'] ?? null)) {
            foreach ($node['data']['_i18n'] as $lang => $values) {
                $node['data']['_i18n'][$lang] = is_array($values) ? self::translated($manifest, $values, $full) : [];
            }
        }
        return (array) apply_filters('morphic/shape', $node, $manifest, $full);
    }

    public static function fields(array $fields, array $data, bool $full, int $depth): array
    {
        foreach ($fields as $name => $field) {
            if (!array_key_exists($name, $data)) {
                continue;
            }
            if (!empty($field['hidden']) && !$full) {
                unset($data[$name]);
                continue;
            }
            $data[$name] = !empty($field['secret']) && $data[$name] !== null ? Validator::REDACTED : self::nested($field, $data[$name], $full, $depth + 1);
        }
        return $full ? $data : array_intersect_key($data, $fields);
    }

    public static function nested(array $field, $value, bool $full, int $depth)
    {
        $kind = $field['kind'] ?? '';
        if (!is_array($value) || !in_array($kind, ['component', 'dynamic', 'object', 'list'], true)) {
            return $value;
        }
        if ($depth > self::DEPTH) {
            return Validator::REDACTED;
        }
        $registry = Registry::instance();
        switch ($kind) {
            case 'component':
                $component = (string) ($field['component'] ?? '');
                return $registry->has($component, 'component') ? self::fields($registry->get($component, 'component')->fields, $value, $full, $depth) : null;
            case 'object':
                return self::fields(is_array($field['fields'] ?? null) ? $field['fields'] : [], $value, $full, $depth);
            case 'dynamic':
                $blocks = [];
                foreach ($value as $item) {
                    if (is_array($item)) {
                        $blocks[] = self::block($field, $item, $full, $depth);
                    }
                }
                return $blocks;
            case 'list':
                if (($field['of'] ?? '') !== 'object') {
                    return $value;
                }
                $fields = is_array($field['fields'] ?? null) ? $field['fields'] : [];
                return array_map(static fn ($item) => is_array($item) ? self::fields($fields, $item, $full, $depth) : $item, $value);
        }
        return $value;
    }

    private static function block(array $field, array $item, bool $full, int $depth): array
    {
        $name = (string) ($item['__component'] ?? '');
        $registry = Registry::instance();
        if (!in_array($name, array_map('strval', (array) ($field['components'] ?? [])), true) || !$registry->has($name, 'component')) {
            return ['__component' => $name];
        }
        unset($item['__component']);
        return ['__component' => $name] + self::fields($registry->get($name, 'component')->fields, $item, $full, $depth);
    }

    private static function translated(Manifest $manifest, array $values, bool $full): array
    {
        if (!$full) {
            $values = array_filter($values, static fn ($key): bool => isset($manifest->fields[$key]) && empty($manifest->fields[$key]['hidden']) && empty($manifest->fields[$key]['secret']), ARRAY_FILTER_USE_KEY);
        }
        foreach ($values as $key => $value) {
            if (isset($manifest->fields[$key])) {
                $values[$key] = self::nested($manifest->fields[$key], $value, $full, 0);
            }
        }
        return $values;
    }
}
