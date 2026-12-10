<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Migrate
{
    private const SKIPPED = ['message', 'tab', 'accordion', 'clone'];
    private const STRUCTURED = ['group', 'repeater', 'flexible_content'];
    private const RESERVED = ['id', 'parent', 'root', 'created', 'updated', 'rev'];
    private const SCAN_SKIP = ['attachment', 'wp_block', 'wp_template', 'wp_template_part', 'wp_navigation', 'wp_global_styles', 'wp_font_family', 'wp_font_face'];

    public static function register(): void
    {
        add_action('morphic/work', [self::class, 'work'], 30, 2);
    }

    public static function routes(): void
    {
        Rest::route('/migrate/scan', 'GET', static function (): array {
            Rest::admin();
            return ['items' => self::scan()];
        });
        Rest::route('/migrate/start', 'POST', static function (\WP_REST_Request $r): array {
            Rest::admin();
            $b = Rest::body($r);
            return self::start((string) ($b['postType'] ?? ''), (string) ($b['model'] ?? ''), !empty($b['pages']));
        });
        Rest::route('/migrate/status', 'GET', static function (): array {
            Rest::admin();
            return ['items' => array_values(Store::instance()->metaPrefix('migrate:'))];
        });
    }

    private static function acfGroups(string $postType): array
    {
        if (!function_exists('acf_get_field_groups')) {
            return [];
        }
        $fields = [];
        foreach (acf_get_field_groups(['post_type' => $postType]) as $group) {
            foreach (acf_get_fields($group) ?: [] as $field) {
                $fields[] = $field;
            }
        }
        return $fields;
    }

    private static function countPosts(string $postType): int
    {
        $counts = (array) wp_count_posts($postType);
        return (int) array_sum($counts) - (int) ($counts['trash'] ?? 0) - (int) ($counts['auto-draft'] ?? 0);
    }

    private static function rewriteSlug(object $obj, string $postType): string
    {
        return is_array($obj->rewrite) ? (string) ($obj->rewrite['slug'] ?? $postType) : $postType;
    }

    public static function scan(): array
    {
        $items = [];
        foreach (get_post_types(['show_ui' => true], 'objects') as $name => $obj) {
            if (in_array($name, self::SCAN_SKIP, true) || str_starts_with($name, 'mx_') || str_starts_with($name, 'acf-')) {
                continue;
            }
            $model = substr(preg_replace('/[^a-z0-9_]/', '_', strtolower($name)), 0, 40);
            $items[] = [
                'postType' => $name,
                'label' => $obj->label,
                'count' => self::countPosts($name),
                'acfFields' => count(self::acfGroups($name)),
                'rewrite' => self::rewriteSlug($obj, $name),
                'suggestedModel' => $model,
                'exists' => Registry::instance()->has($model),
            ];
        }
        return $items;
    }

    private static function fieldKey(string $name): string
    {
        $key = lcfirst(str_replace(' ', '', ucwords(preg_replace('/[^a-zA-Z0-9]+/', ' ', $name))));
        if ($key === '' || ctype_digit($key[0])) {
            $key = 'f' . $key;
        }
        if (in_array($key, self::RESERVED, true)) {
            $key .= 'Field';
        }
        return $key;
    }

    private static function componentType(string $model, string $layoutName): string
    {
        return substr($model . '_' . preg_replace('/[^a-z0-9_]/', '_', strtolower($layoutName)), 0, 60);
    }

    private static function choices(array $f): array
    {
        return array_map('strval', array_keys((array) ($f['choices'] ?? [])));
    }

    private static function multiple(array $f): bool
    {
        return match ($f['type'] ?? '') {
            'relationship' => true,
            'taxonomy' => in_array($f['field_type'] ?? 'checkbox', ['checkbox', 'multi_select'], true),
            default => !empty($f['multiple']),
        };
    }

    private static function mapFields(array $fields, string $model, array &$components): array
    {
        $out = [];
        foreach ($fields as $f) {
            $def = self::mapField($f, $model, $components);
            if ($def !== null) {
                $out[self::fieldKey($f['name'])] = $def;
            }
        }
        return $out;
    }

    public static function mapField(array $f, string $model, array &$components): ?array
    {
        $def = match ($f['type'] ?? '') {
            'text', 'password' => ['kind' => 'text', 'max' => 255],
            'textarea' => ['kind' => 'text', 'max' => 65535, 'multiline' => true],
            'email' => ['kind' => 'text', 'max' => 254, 'format' => 'email', 'normalise' => ['trim', 'lower']],
            'url', 'page_link' => ['kind' => 'text', 'max' => 2048, 'format' => 'url'],
            'oembed' => ['kind' => 'text', 'max' => 2048, 'format' => 'embed'],
            'number', 'range' => self::numberDef($f),
            'true_false' => ['kind' => 'bool'],
            'select' => !empty($f['multiple'])
                ? ['kind' => 'list', 'of' => 'enum', 'values' => self::choices($f), 'max' => 64]
                : ['kind' => 'enum', 'values' => self::choices($f)],
            'radio', 'button_group' => ['kind' => 'enum', 'values' => self::choices($f)],
            'checkbox' => ['kind' => 'list', 'of' => 'enum', 'values' => self::choices($f)],
            'date_picker' => ['kind' => 'time', 'format' => 'date'],
            'date_time_picker' => ['kind' => 'time'],
            'time_picker' => ['kind' => 'text', 'max' => 8],
            'color_picker' => ['kind' => 'text', 'format' => 'color', 'max' => 7],
            'wysiwyg' => ['kind' => 'richtext'],
            'image', 'file' => ['kind' => 'media'],
            'gallery' => ['kind' => 'list', 'of' => 'media', 'max' => 200],
            'link' => [
                'kind' => 'object',
                'fields' => [
                    'url' => ['kind' => 'text', 'max' => 2048],
                    'title' => ['kind' => 'text', 'max' => 255],
                    'target' => ['kind' => 'text', 'max' => 20],
                ],
            ],
            'google_map' => [
                'kind' => 'object',
                'fields' => [
                    'address' => ['kind' => 'text', 'max' => 500],
                    'lat' => ['kind' => 'number'],
                    'lng' => ['kind' => 'number'],
                ],
            ],
            'post_object', 'relationship' => ['kind' => 'wp', 'target' => self::firstPostType($f), 'multiple' => self::multiple($f)],
            'user' => ['kind' => 'wp', 'target' => 'user', 'multiple' => self::multiple($f)],
            'taxonomy' => ['kind' => 'wp', 'target' => 'term:' . ($f['taxonomy'] ?: 'category'), 'multiple' => self::multiple($f)],
            'group' => ['kind' => 'object', 'fields' => self::mapFields($f['sub_fields'] ?? [], $model, $components)],
            'repeater' => ['kind' => 'list', 'of' => 'object', 'fields' => self::mapFields($f['sub_fields'] ?? [], $model, $components), 'max' => 500],
            'flexible_content' => self::flexibleDef($f, $model, $components),
            default => null,
        };
        if ($def === null) {
            return null;
        }
        $def['label'] = $f['label'] ?? '';
        if (!empty($f['required'])) {
            $def['required'] = true;
        }
        return $def;
    }

    private static function numberDef(array $f): array
    {
        $def = ['kind' => 'number'];
        if (is_numeric($f['min'] ?? null)) {
            $def['min'] = +$f['min'];
        }
        if (is_numeric($f['max'] ?? null)) {
            $def['max'] = +$f['max'];
        }
        return $def;
    }

    private static function firstPostType(array $f): string
    {
        return array_values((array) ($f['post_type'] ?? []))[0] ?? 'post';
    }

    private static function flexibleDef(array $f, string $model, array &$components): array
    {
        $types = [];
        foreach ((array) ($f['layouts'] ?? []) as $layout) {
            $type = self::componentType($model, $layout['name']);
            $fields = self::mapFields($layout['sub_fields'] ?? [], $model, $components);
            $components[] = ['type' => $type, 'kind' => 'component', 'label' => $layout['label'] ?? '', 'fields' => $fields];
            $types[] = $type;
        }
        return ['kind' => 'dynamic', 'components' => $types];
    }

    private static function prefixFor(string $model): string
    {
        $taken = array_column(Registry::instance()->raw(), 'prefix');
        $letters = preg_replace('/[^a-z]/', '', $model);
        $candidate = substr(str_pad(substr($letters, 0, 3), 3, 'x'), 0, 3);
        if (!in_array($candidate, $taken, true)) {
            return $candidate;
        }
        $start = (ord($letters[0]) - 97) * 676;
        for ($n = 0; $n < 17576; $n++) {
            $i = ($start + $n) % 17576;
            $prefix = chr(97 + intdiv($i, 676)) . chr(97 + intdiv($i, 26) % 26) . chr(97 + $i % 26);
            if (!in_array($prefix, $taken, true)) {
                return $prefix;
            }
        }
        /* translators: %s: model name */
        throw Failure::invalid('model', 'prefix', sprintf(__('no free prefix for %s', 'morphic'), $model));
    }

    public static function manifest(string $postType, string $model, bool $pages): array
    {
        $obj = get_post_type_object($postType);
        $fields = [
            'title' => ['kind' => 'text', 'max' => 255, 'required' => true, 'label' => __('Title', 'morphic'), 'index' => ['kind' => 'fulltext']],
            'slug' => ['kind' => 'text', 'max' => 200, 'format' => 'slug', 'normalise' => ['slug'], 'label' => __('Slug', 'morphic')],
            'status' => ['kind' => 'enum', 'values' => ['draft', 'published'], 'default' => 'draft', 'index' => true, 'label' => __('Status', 'morphic')],
            'published' => ['kind' => 'time', 'label' => __('Published', 'morphic'), 'index' => true],
            'body' => ['kind' => 'richtext', 'label' => __('Content', 'morphic'), 'index' => ['kind' => 'fulltext']],
            'excerpt' => ['kind' => 'text', 'max' => 1000, 'multiline' => true, 'label' => __('Excerpt', 'morphic')],
            'image' => ['kind' => 'media', 'label' => __('Featured image', 'morphic')],
            'author' => ['kind' => 'wp', 'target' => 'user', 'label' => __('Author', 'morphic')],
            'wpPost' => ['kind' => 'number', 'integer' => true, 'index' => true, 'label' => __('Original post', 'morphic'), 'hidden' => true],
        ];
        $components = [];
        $map = [];
        foreach (self::acfGroups($postType) as $f) {
            $base = self::fieldKey($f['name']);
            $key = $base;
            for ($n = 1; array_key_exists($key, $fields); $n++) {
                $key = $base . 'Field' . ($n > 1 ? $n : '');
            }
            $def = self::mapField($f, $model, $components);
            if ($def === null) {
                continue;
            }
            $fields[$key] = $def;
            $map[$key] = $f['name'];
        }
        $filters = 3;
        foreach ($map as $key => $acfName) {
            if ($filters >= 8) {
                break;
            }
            if (in_array($fields[$key]['kind'] ?? '', ['enum', 'bool', 'number', 'time'], true)) {
                $fields[$key]['index'] = true;
                $filters++;
            }
        }
        $manifest = [
            'type' => $model,
            'kind' => 'node',
            'prefix' => self::prefixFor($model),
            'label' => $obj->label,
            'icon' => '📄',
            'display' => 'title',
            'fields' => $fields,
            'unique' => [['slug'], ['wpPost']],
            'indexes' => [['status', '-published']],
            'publishing' => ['field' => 'status'],
            'access' => ['read' => ['public']],
            'bridge' => true,
        ];
        if ($pages) {
            $manifest['pages'] = ['base' => self::rewriteSlug($obj, $postType), 'slug' => 'slug'];
        }
        return ['manifest' => $manifest, 'components' => $components, 'map' => $map];
    }

    public static function start(string $postType, string $model, bool $pages): array
    {
        if (!post_type_exists($postType) || in_array($postType, self::SCAN_SKIP, true) || str_starts_with($postType, 'mx_') || str_starts_with($postType, 'acf-')) {
            /* translators: %s: post type name */
            throw Failure::invalid('postType', 'unknown', sprintf(__('post type %s cannot be imported', 'morphic'), $postType));
        }
        if (!preg_match('/^[a-z][a-z0-9_]{0,63}$/', $model)) {
            throw Failure::invalid('model', 'format', __('model must start with a letter and use only a-z, 0-9 and _ (max 64)', 'morphic'));
        }
        if (Registry::instance()->has($model)) {
            /* translators: %s: model name */
            throw Failure::invalid('model', 'exists', sprintf(__('a model called %s already exists', 'morphic'), $model));
        }
        $built = self::manifest($postType, $model, $pages);
        foreach ($built['components'] as $component) {
            Registry::instance()->save($component, []);
        }
        Registry::instance()->save($built['manifest'], []);
        $total = 0;
        foreach (self::scan() as $item) {
            if ($item['postType'] === $postType) {
                $total = $item['count'];
            }
        }
        $state = [
            'model' => $model,
            'postType' => $postType,
            'map' => $built['map'],
            'state' => 'running',
            'after' => 0,
            'done' => 0,
            'failed' => 0,
            'errors' => [],
            'total' => $total,
            'started' => time(),
            'finished' => null,
            'speed' => null,
        ];
        Store::instance()->setMeta('migrate:' . $model, $state);
        Builder::kick();
        return $state;
    }

    private static function subValues(array $fields, array $row, int $postId, string $model): array
    {
        $out = [];
        foreach ($fields as $sub) {
            if (in_array($sub['type'] ?? '', self::SKIPPED, true)) {
                continue;
            }
            $v = self::value($sub, $row[$sub['name']] ?? null, $postId, $model);
            if ($v !== null) {
                $out[self::fieldKey($sub['name'])] = $v;
            }
        }
        return $out;
    }

    public static function value(array $f, $raw, int $postId, string $model)
    {
        $type = (string) ($f['type'] ?? '');
        if (in_array($type, self::STRUCTURED, true)) {
            $rows = is_array($raw) ? $raw : maybe_unserialize($raw);
            if (!is_array($rows)) {
                return null;
            }
            if ($type === 'group') {
                return self::subValues($f['sub_fields'] ?? [], $rows, $postId, $model);
            }
            if ($type === 'repeater') {
                return array_values(array_map(
                    fn ($row) => self::subValues($f['sub_fields'] ?? [], (array) $row, $postId, $model),
                    $rows
                ));
            }
            $items = [];
            foreach ($rows as $row) {
                $layout = null;
                foreach ((array) ($f['layouts'] ?? []) as $candidate) {
                    if (($candidate['name'] ?? null) === ($row['acf_fc_layout'] ?? null)) {
                        $layout = $candidate;
                        break;
                    }
                }
                if ($layout === null) {
                    continue;
                }
                $item = self::subValues($layout['sub_fields'] ?? [], (array) $row, $postId, $model);
                $item['__component'] = self::componentType($model, $layout['name']);
                $items[] = $item;
            }
            return $items;
        }
        if ($raw === null || $raw === '') {
            return null;
        }
        return match ($type) {
            'true_false' => (bool) $raw,
            'number', 'range' => is_numeric($raw) ? +$raw : null,
            'date_picker' => ($d = \DateTime::createFromFormat('Ymd', (string) $raw, new \DateTimeZone('UTC'))) ? $d->setTime(0, 0)->getTimestamp() * 1000 : null,
            'date_time_picker' => ($t = strtotime($raw . ' UTC')) === false ? null : $t * 1000,
            'image', 'file' => get_post_type((int) $raw) === 'attachment' ? (int) $raw : null,
            'gallery' => array_values(array_filter(array_map('intval', (array) maybe_unserialize($raw)), static fn (int $id): bool => get_post_type($id) === 'attachment')),
            'checkbox' => array_values(array_map('strval', (array) maybe_unserialize($raw))),
            'select' => !empty($f['multiple'])
                ? array_values(array_map('strval', (array) maybe_unserialize($raw)))
                : (string) $raw,
            'post_object', 'relationship', 'user', 'taxonomy' => self::ids($raw, self::multiple($f), $f['type']),
            'link', 'google_map' => (array) maybe_unserialize($raw),
            default => (string) $raw,
        };
    }

    private static function ids($raw, bool $multiple, string $type)
    {
        $exists = match ($type) {
            'user' => static fn (int $id): bool => get_userdata($id) !== false,
            'taxonomy' => static fn (int $id): bool => get_term($id) instanceof \WP_Term,
            default => static fn (int $id): bool => get_post_status($id) !== false,
        };
        $list = array_values(array_filter(array_map('intval', (array) maybe_unserialize($raw)), static fn (int $id): bool => $id > 0 && $exists($id)));
        if ($multiple) {
            return $list;
        }
        return $list[0] ?? null;
    }

    private static function acfDefinitions(string $postType): array
    {
        $defs = [];
        foreach (self::acfGroups($postType) as $f) {
            $defs[$f['name']] = $f;
        }
        return $defs;
    }

    private static function batch($store, array $state): array
    {
        global $wpdb;
        $after = (int) $state['after'];
        $where = static function (string $sql) use ($wpdb, $after): string {
            return $sql . " AND {$wpdb->posts}.ID > " . $after;
        };
        add_filter('posts_where', $where);
        $posts = get_posts([
            'post_type' => $state['postType'],
            'post_status' => ['publish', 'draft', 'pending', 'future', 'private'],
            'orderby' => 'ID',
            'order' => 'ASC',
            'numberposts' => 100,
            'suppress_filters' => false,
            'no_found_rows' => true,
            'update_post_term_cache' => false,
            'fields' => 'all',
            'date_query' => [],
        ]);
        remove_filter('posts_where', $where);
        if ($posts === []) {
            $state['state'] = 'measuring';
            return $state;
        }
        $defs = self::acfDefinitions($state['postType']);
        foreach ($posts as $post) {
            $state['after'] = $post->ID;
            $data = [
                'title' => $post->post_title,
                'slug' => $post->post_name,
                'status' => $post->post_status === 'publish' && $post->post_password === '' ? 'published' : 'draft',
                'published' => strtotime($post->post_date_gmt . ' UTC') * 1000,
                'body' => $post->post_content,
                'excerpt' => $post->post_excerpt,
                'image' => get_post_thumbnail_id($post->ID) ?: null,
                'author' => (int) $post->post_author ?: null,
                'wpPost' => $post->ID,
            ];
            foreach ($state['map'] as $key => $acfName) {
                $raw = function_exists('get_field')
                    ? get_field($acfName, $post->ID, false)
                    : get_post_meta($post->ID, $acfName, true);
                $f = $defs[$acfName] ?? ['name' => $acfName, 'type' => 'text'];
                $data[$key] = self::value($f, $raw, $post->ID, $state['model']);
            }
            $data = array_filter($data, static fn ($v) => $v !== null);
            try {
                $store->put($state['model'], null, $data, null, null, Access::actor(), 'migrate:' . $post->ID);
                $state['done']++;
            } catch (Failure $e) {
                $state['failed']++;
                if (count($state['errors']) < 50) {
                    $state['errors'][] = ['post' => $post->ID, 'error' => $e->getMessage()];
                }
            }
        }
        return $state;
    }

    private static function timed(callable $fn): float
    {
        $start = hrtime(true);
        $fn();
        return (hrtime(true) - $start) / 1000000;
    }

    private static function median(array $samples): float
    {
        sort($samples);
        return $samples[intdiv(count($samples), 2)];
    }

    private static function measure(array $state): array
    {
        $m = Registry::instance()->get($state['model']);
        foreach ($state['map'] as $name => $acfName) {
            $def = $m->fields[$name] ?? [];
            if (($def['kind'] ?? '') !== 'enum' || ($def['index'] ?? null) !== true) {
                continue;
            }
            $sample = Store::instance()->find($state['model'], $name, [], [], null, 1)['items'][0]['data'][$name] ?? null;
            if ($sample === null) {
                continue;
            }
            $query = ['post_type' => $state['postType'], 'posts_per_page' => 20, 'no_found_rows' => true, 'post_status' => 'publish', 'orderby' => 'date', 'order' => 'DESC',
                'meta_query' => [['key' => $acfName, 'value' => (string) $sample]]];
            $wp = [];
            $morphic = [];
            for ($i = 0; $i < 5; $i++) {
                $wp[] = self::timed(static function () use ($query): void {
                    wp_cache_flush_runtime();
                    new \WP_Query($query);
                });
                $morphic[] = self::timed(static function () use ($state, $name, $sample): void {
                    Store::instance()->find($state['model'], $name, [$name => $sample], [], null, 20);
                });
            }
            $wpMs = self::median($wp);
            $morphicMs = self::median($morphic);
            /* translators: 1: field label, 2: sample value */
            $state['speed'] = ['wordpress' => $wpMs, 'morphic' => $morphicMs, 'factor' => round($wpMs / max(0.001, $morphicMs), 1), 'question' => sprintf(__('20 with %1$s = %2$s', 'morphic'), $def['label'] ?? $name, $sample)];
            $state['state'] = 'done';
            $state['finished'] = time();
            return $state;
        }
        $query = [
            'post_type' => $state['postType'],
            'posts_per_page' => 20,
            'no_found_rows' => true,
            'meta_key' => '_edit_last',
            'orderby' => 'date',
            'order' => 'DESC',
            'post_status' => 'publish',
        ];
        $wp = [];
        $morphic = [];
        for ($i = 0; $i < 5; $i++) {
            $wp[] = self::timed(static function () use ($query): void {
                wp_cache_flush_runtime();
                new \WP_Query($query);
            });
            $morphic[] = self::timed(static function () use ($state): void {
                Store::instance()->find($state['model'], 'status_published', ['status' => 'published'], [], null, 20);
            });
        }
        $wpMs = self::median($wp);
        $morphicMs = self::median($morphic);
        $state['speed'] = ['wordpress' => $wpMs, 'morphic' => $morphicMs, 'factor' => round($wpMs / $morphicMs, 1)];
        $state['state'] = 'done';
        $state['finished'] = time();
        return $state;
    }

    public static function work($store, float $deadline): void
    {
        foreach ($store->metaPrefix('migrate:') as $state) {
            while (microtime(true) < $deadline && in_array($state['state'] ?? '', ['running', 'measuring'], true)) {
                $state = $state['state'] === 'measuring' ? self::measure($state) : self::batch($store, $state);
                $store->setMeta('migrate:' . $state['model'], $state);
            }
        }
    }
}
