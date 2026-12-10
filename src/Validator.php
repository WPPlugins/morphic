<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Validator
{
    public const REDACTED = '<redacted>';

    private Registry $registry;

    public function __construct(Registry $registry)
    {
        $this->registry = $registry;
    }

    public function data(Manifest $manifest, array $incoming, ?array $old): array
    {
        $i18n = array_key_exists('_i18n', $incoming) ? $incoming['_i18n'] : null;
        unset($incoming['_i18n']);
        $oldI18n = $old !== null && is_array($old['_i18n'] ?? null) ? $old['_i18n'] : null;
        if ($old !== null) {
            unset($old['_i18n']);
        }
        $out = $old !== null ? $this->unknown($manifest->fields, $old) : [];
        foreach ($incoming as $name => $value) {
            if (isset($manifest->relations[$name])) {
                throw Failure::invalid($name, 'relation', __('a relation is sent under the relations key', 'morphic'));
            }
            if (!isset($manifest->fields[$name])) {
                $out[$name] = $value;
            }
        }
        foreach ($manifest->fields as $name => $field) {
            $present = array_key_exists($name, $incoming);
            $value = $present ? $incoming[$name] : null;
            if (!empty($field['secret'])) {
                if (!$present || $value === self::REDACTED) {
                    if ($old !== null && array_key_exists($name, $old)) {
                        $out[$name] = $old[$name];
                    } elseif (!empty($field['required'])) {
                        throw Failure::invalid($name, 'required');
                    }
                    continue;
                }
                if ($value === null || $value === '') {
                    if ($old !== null && array_key_exists($name, $old)) {
                        $out[$name] = $old[$name];
                    } elseif (!empty($field['required'])) {
                        throw Failure::invalid($name, 'required');
                    }
                    continue;
                }
                $plain = $this->value($field, $value, $name, 0);
                if ($field['secret'] === 'hash') {
                    $out[$name] = Secret::hash((string) $plain);
                    continue;
                }
                $sealed = apply_filters('morphic/seal', null, (string) $plain, $field, $manifest);
                if (!is_string($sealed)) {
                    /* translators: %s: field name */
                    throw Failure::invalid($name, 'pro_required', sprintf(__('%s is a sealed field; sealing needs Morphic Pro', 'morphic'), $name));
                }
                $out[$name] = $sealed;
                continue;
            }
            $clean = $this->field($field, $present, $value, $name, 0);
            if ($clean !== null) {
                $out[$name] = $clean;
            } else {
                unset($out[$name]);
            }
        }
        $translations = $i18n === null ? $oldI18n : $this->translations($manifest, $i18n);
        if ($translations) {
            $out['_i18n'] = $translations;
        } else {
            unset($out['_i18n']);
        }
        if ($old === null) {
            $source = $manifest->display() !== '' ? $manifest->display() : null;
            foreach ($manifest->fields as $name => $field) {
                if (($field['format'] ?? '') !== 'slug' || isset($out[$name]) || !empty($incoming[$name])) {
                    continue;
                }
                $isSource = fn ($f) => ($f['kind'] ?? '') === 'text' && empty($f['secret']) && ($f['format'] ?? '') !== 'slug';
                $source ??= PHP_VERSION_ID >= 80400 ? array_find_key($manifest->fields, $isSource) : array_key_first(array_filter($manifest->fields, $isSource));
                $title = $source !== null && is_string($out[$source] ?? null) ? $out[$source] : '';
                if ($title !== '') {
                    $out[$name] = substr(self::normalise($title, ['slug']), 0, (int) ($field['max'] ?? 200));
                }
            }
        }
        $bytes = strlen((string) wp_json_encode($out ?: new \stdClass()));
        if ($bytes > $manifest->maxBytes) {
            /* translators: 1: bytes received, 2: byte limit */
            throw Failure::invalid('data', 'too_large', sprintf(__('data is %1$d bytes; the limit is %2$d', 'morphic'), $bytes, $manifest->maxBytes));
        }
        return $out;
    }

    private function translations(Manifest $manifest, $i18n): array
    {
        if (!is_array($i18n) || ($i18n && (PHP_VERSION_ID >= 80100 ? array_is_list($i18n) : self::isList($i18n)))) {
            throw Failure::invalid('_i18n', 'type', __('translations are an object keyed by language code', 'morphic'));
        }
        $allowed = array_diff(Languages::codes(), [Languages::default()]);
        $fields = $manifest->translatable();
        $out = [];
        foreach ($i18n as $code => $values) {
            if (!in_array((string) $code, $allowed, true)) {
                /* translators: %s: language code */
                throw Failure::invalid('_i18n.' . $code, 'language', sprintf(__('%s is the default language. Enter its values in the main fields.', 'morphic'), $code));
            }
            if (!is_array($values)) {
                /* translators: %s: language code */
                throw Failure::invalid('_i18n.' . $code, 'type', sprintf(__('translations of %s are an object', 'morphic'), $code));
            }
            $clean = [];
            foreach ($values as $name => $value) {
                if (!in_array((string) $name, $fields, true)) {
                    /* translators: %s: field name */
                    throw Failure::invalid('_i18n.' . $code . '.' . $name, 'translatable', sprintf(__('%s is not translatable', 'morphic'), $name));
                }
                if ($value === null || $value === '' || $value === []) {
                    continue;
                }
                $clean[$name] = $this->value($manifest->fields[$name], $value, '_i18n.' . $code . '.' . $name, 0);
            }
            if ($clean) {
                $out[(string) $code] = $clean;
            }
        }
        return $out;
    }

    private function unknown(array $fields, array $old): array
    {
        $out = [];
        foreach ($old as $name => $value) {
            if (!isset($fields[$name])) {
                $out[$name] = $value;
            }
        }
        return $out;
    }

    private function field(array $field, bool $present, $value, string $path, int $depth)
    {
        if (!$present || $value === null || $value === '' || $value === []) {
            if (!$present && array_key_exists('default', $field)) {
                return $this->value($field, $field['default'], $path, $depth);
            }
            if (!empty($field['required'])) {
                throw Failure::invalid($path, 'required');
            }
            return null;
        }
        return $this->value($field, $value, $path, $depth);
    }

    public static function wpExists(string $target, int $id): bool
    {
        if (!function_exists('get_post')) {
            return true;
        }
        if ($target === 'user') {
            return get_userdata($id) !== false;
        }
        if ($target === 'term' || str_starts_with($target, 'term:')) {
            $term = get_term($id);
            return $term instanceof \WP_Term && ($target === 'term' || $term->taxonomy === substr($target, 5));
        }
        $post = get_post($id);
        return $post instanceof \WP_Post && ($target === 'post' && $post->post_type !== 'attachment' ? true : $post->post_type === $target || $target === 'post');
    }

    private function value(array $field, $value, string $path, int $depth)
    {
        $kind = $field['kind'];
        switch ($kind) {
            case 'text':
            case 'richtext':
                if (!is_string($value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is text', 'morphic'), $path));
                }
                $value = self::normalise(Key::text((string) $value), $field['normalise'] ?? []);
                if ($kind === 'richtext' && function_exists('wp_kses_post') && !current_user_can('unfiltered_html')) {
                    $value = wp_kses_post($value);
                }
                $length = mb_strlen($value);
                if (isset($field['min']) && $length < (int) $field['min']) {
                    /* translators: 1: field path, 2: minimum length */
                    throw Failure::invalid($path, 'min', sprintf(__('%1$s is shorter than %2$s', 'morphic'), $path, $field['min']));
                }
                if (isset($field['max']) && $length > (int) $field['max']) {
                    /* translators: 1: field path, 2: maximum length */
                    throw Failure::invalid($path, 'max', sprintf(__('%1$s is longer than %2$s', 'morphic'), $path, $field['max']));
                }
                if (isset($field['pattern']) && !preg_match('/' . str_replace('/', '\/', (string) $field['pattern']) . '/u', $value)) {
                    /* translators: 1: field path, 2: pattern */
                    throw Failure::invalid($path, 'pattern', sprintf(__('%1$s does not match %2$s', 'morphic'), $path, $field['pattern']));
                }
                $format = (string) ($field['format'] ?? '');
                if (($format === 'url' || $format === 'embed') && !preg_match('#^https?://[^\s]+$#i', $value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'url', sprintf(__('%s is a web address starting with http:// or https://', 'morphic'), $path));
                }
                if ($format === 'color') {
                    $value = strtolower($value);
                    if (!preg_match('/^#[0-9a-f]{6}$/', $value)) {
                        /* translators: %s: field path */
                        throw Failure::invalid($path, 'color', sprintf(__('%s is a color like #5b5bf6', 'morphic'), $path));
                    }
                }
                return $value;
            case 'number':
                if (is_string($value) && is_numeric($value)) {
                    $value = $value + 0;
                }
                if ((!is_int($value) && !is_float($value)) || !is_finite((float) $value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a number', 'morphic'), $path));
                }
                if (!empty($field['integer']) && floor((float) $value) != $value) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'integer', sprintf(__('%s is a whole number', 'morphic'), $path));
                }
                if (isset($field['min']) && $value < $field['min']) {
                    /* translators: 1: field path, 2: minimum value */
                    throw Failure::invalid($path, 'min', sprintf(__('%1$s is below %2$s', 'morphic'), $path, $field['min']));
                }
                if (isset($field['max']) && $value > $field['max']) {
                    /* translators: 1: field path, 2: maximum value */
                    throw Failure::invalid($path, 'max', sprintf(__('%1$s is above %2$s', 'morphic'), $path, $field['max']));
                }
                return $value;
            case 'bool':
                if (!is_bool($value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is true or false', 'morphic'), $path));
                }
                return $value;
            case 'time':
                if (is_string($value) && !is_numeric($value)) {
                    $seconds = strtotime($value);
                    if ($seconds === false) {
                        /* translators: %s: field path */
                        throw Failure::invalid($path, 'type', sprintf(__('%s is a time in Unix milliseconds or ISO 8601', 'morphic'), $path));
                    }
                    $ms = $seconds * 1000;
                    return ($field['format'] ?? '') === 'date' ? intdiv($ms, 86400000) * 86400000 : $ms;
                }
                if (!is_numeric($value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a time in Unix milliseconds', 'morphic'), $path));
                }
                $ms = (int) $value;
                return ($field['format'] ?? '') === 'date' ? intdiv($ms, 86400000) * 86400000 : $ms;
            case 'wp':
                $ids = !empty($field['multiple']) ? (is_array($value) ? $value : [$value]) : [$value];
                if (!empty($field['multiple'])) {
                    $this->size($field, $ids, $path);
                    if (count($ids) > 500) {
                        /* translators: %s: field path */
                        throw Failure::invalid($path, 'max', sprintf(__('%s links to more than 500 items', 'morphic'), $path));
                    }
                    $ids = array_values(array_unique(array_map(static fn ($id): string => is_scalar($id) ? (string) $id : '', $ids)));
                }
                $out = [];
                foreach ($ids as $i => $id) {
                    if (!is_numeric($id) || (int) $id < 1) {
                        /* translators: %s: field path */
                        throw Failure::invalid($path, 'type', sprintf(__('%s holds WordPress ids', 'morphic'), $path));
                    }
                    if (!self::wpExists((string) ($field['target'] ?? 'post'), (int) $id)) {
                        /* translators: %s: field path */
                        throw Failure::invalid($path, 'not_found', sprintf(__('%s links to something that does not exist', 'morphic'), $path));
                    }
                    $out[] = (int) $id;
                }
                return !empty($field['multiple']) ? array_values(array_unique($out)) : $out[0];
            case 'enum':
                if (!is_scalar($value) || !in_array((string) $value, array_map('strval', $field['values']), true)) {
                    /* translators: 1: field path, 2: comma-separated allowed values */
                    throw Failure::invalid($path, 'enum', sprintf(__('%1$s is one of %2$s', 'morphic'), $path, implode(', ', $field['values'])));
                }
                return (string) $value;
            case 'id':
                if (!is_string($value) || !Id::valid($value)) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a node id', 'morphic'), $path));
                }
                return $value;
            case 'media':
                if (!is_numeric($value) || (int) $value < 1) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a media library attachment id', 'morphic'), $path));
                }
                if (function_exists('get_post_type') && get_post_type((int) $value) !== 'attachment') {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'not_found', sprintf(__('%s is not a media library attachment', 'morphic'), $path));
                }
                return (int) $value;
            case 'json':
                $bytes = strlen((string) wp_json_encode($value));
                if (isset($field['max']) && $bytes > (int) $field['max']) {
                    /* translators: 1: field path, 2: byte limit */
                    throw Failure::invalid($path, 'max', sprintf(__('%1$s is larger than %2$s bytes', 'morphic'), $path, $field['max']));
                }
                return $value;
            case 'object':
                return $this->object(is_array($field['fields'] ?? null) ? $field['fields'] : [], $value, $path, $depth);
            case 'component':
                $component = $this->registry->get((string) $field['component'], 'component');
                return $this->object($component->fields, $value, $path, $depth);
            case 'dynamic':
                if (!is_array($value) || !(PHP_VERSION_ID >= 80100 ? array_is_list($value) : self::isList($value))) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a list of components', 'morphic'), $path));
                }
                $this->size($field, $value, $path);
                $out = [];
                foreach ($value as $i => $item) {
                    $name = is_array($item) ? (string) ($item['__component'] ?? '') : '';
                    if (!in_array($name, $field['components'], true)) {
                        /* translators: %s: comma-separated component names */
                        throw Failure::invalid($path . '.' . $i, 'component', sprintf(__('each item names one of %s in __component', 'morphic'), implode(', ', $field['components'])));
                    }
                    unset($item['__component']);
                    $component = $this->registry->get($name, 'component');
                    $out[] = ['__component' => $name] + $this->object($component->fields, $item, $path . '.' . $i, $depth, false);
                }
                return $out;
            case 'list':
                if (!is_array($value) || !(PHP_VERSION_ID >= 80100 ? array_is_list($value) : self::isList($value))) {
                    /* translators: %s: field path */
                    throw Failure::invalid($path, 'type', sprintf(__('%s is a list', 'morphic'), $path));
                }
                $this->size($field, $value, $path);
                $element = ['kind' => $field['of']] + array_intersect_key($field, array_flip(['values', 'fields', 'normalise', 'pattern']));
                $out = [];
                foreach ($value as $i => $item) {
                    $out[] = $this->value($element, $item, $path . '.' . $i, $depth + 1);
                }
                return $out;
        }
        /* translators: %s: unknown kind name */
        throw Failure::invalid($path, 'kind', sprintf(__('unknown kind %s', 'morphic'), $kind));
    }

    public static function isList(array $value): bool
    {
        $next = 0;
        foreach ($value as $key => $unused) {
            if ($key !== $next++) {
                return false;
            }
        }
        return true;
    }

    private function size(array $field, array $value, string $path): void
    {
        if (isset($field['min']) && count($value) < (int) $field['min']) {
            /* translators: 1: field path, 2: minimum item count */
            throw Failure::invalid($path, 'min', sprintf(__('%1$s has fewer than %2$s items', 'morphic'), $path, $field['min']));
        }
        if (isset($field['max']) && count($value) > (int) $field['max']) {
            /* translators: 1: field path, 2: maximum item count */
            throw Failure::invalid($path, 'max', sprintf(__('%1$s has more than %2$s items', 'morphic'), $path, $field['max']));
        }
    }

    private function object(array $fields, $value, string $path, int $depth, bool $strict = true): array
    {
        if (!is_array($value) || ($value && (PHP_VERSION_ID >= 80100 ? array_is_list($value) : self::isList($value)))) {
            /* translators: %s: field path */
            throw Failure::invalid($path, 'type', sprintf(__('%s is an object', 'morphic'), $path));
        }
        if ($depth > 8) {
            /* translators: %s: field path */
            throw Failure::invalid($path, 'depth', sprintf(__('%s nests too deep', 'morphic'), $path));
        }
        $out = [];
        foreach ($value as $name => $item) {
            if (!isset($fields[$name])) {
                if ($strict) {
                    throw Failure::invalid($path . '.' . $name, 'unknown', __('this key is not a declared field', 'morphic'));
                }
                $out[$name] = $item;
            }
        }
        foreach ($fields as $name => $field) {
            $clean = $this->field($field, array_key_exists($name, $value), $value[$name] ?? null, $path . '.' . $name, $depth + 1);
            if ($clean !== null) {
                $out[$name] = $clean;
            }
        }
        return $out;
    }

    public static function normalise(string $value, array $steps): string
    {
        foreach ($steps as $step) {
            switch ($step) {
                case 'trim':
                    $value = trim($value);
                    break;
                case 'lower':
                    $value = mb_strtolower($value);
                    break;
                case 'upper':
                    $value = mb_strtoupper($value);
                    break;
                case 'slug':
                    $value = function_exists('sanitize_title') ? sanitize_title($value) : strtolower(trim((string) preg_replace('/[^a-z0-9]+/i', '-', $value), '-'));
                    break;
            }
        }
        return $value;
    }
}
