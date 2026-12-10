<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

use Morphic\Failure;

final class Bridge
{
    public const BACKFILL = 'bridge:backfill:';
    public const BATCH = 100;

    private static array $postIds = [];
    private static array $entries = [];
    private static bool $syncing = false;

    public static function postType(string $type): string
    {
        return substr('mx_' . $type, 0, 20);
    }

    public static function models(): array
    {
        $models = [];
        foreach (Registry::instance()->raw() as $type => $raw) {
            if (empty($raw['retired']) && ($raw['kind'] ?? 'node') === 'node' && !empty($raw['bridge'])) {
                $models[] = $type;
            }
        }
        return $models;
    }

    public static function registerType(string $type): void
    {
        if (post_type_exists(self::postType($type))) {
            return;
        }
        $raw = Registry::instance()->raw()[$type] ?? [];
        register_post_type(self::postType($type), [
            'label' => $raw['label'] ?? ucfirst($type),
            'public' => true,
            'publicly_queryable' => true,
            'show_ui' => false,
            'show_in_menu' => false,
            'show_in_nav_menus' => !empty($raw['bridge']),
            'show_in_rest' => true,
            'rest_base' => 'morphic-' . $type,
            'exclude_from_search' => empty($raw['bridge']),
            'has_archive' => false,
            'rewrite' => false,
            'query_var' => false,
            'supports' => ['title', 'editor', 'excerpt', 'thumbnail', 'author', 'custom-fields'],
            'map_meta_cap' => true,
        ]);
    }

    public static function register(): void
    {
        add_action('init', function () {
            foreach (self::models() as $type) {
                self::registerType($type);
            }
        }, 5);
        add_action('morphic/written', [self::class, 'written'], 20, 6);
        add_action('morphic/deleted', [self::class, 'deleted'], 20, 4);
        add_action('morphic/deleted_many', [self::class, 'deletedMany'], 20, 4);
        add_filter('post_type_link', [self::class, 'link'], 10, 2);
        add_filter('get_post_metadata', [self::class, 'meta'], 10, 4);
        add_action('morphic/work', [self::class, 'backfill'], 20, 2);
        add_action('morphic/model_saved', function ($manifest) {
            if (!empty($manifest->raw['bridge'])) {
                Store::instance()->setMeta(self::BACKFILL . $manifest->type, ['after' => null]);
            }
        });
    }

    public static function postId(string $entryId): ?int
    {
        if (!isset(self::$postIds[$entryId])) {
            $id = Store::instance()->meta('mirror:' . $entryId)['post'] ?? null;
            if (!$id) {
                return null;
            }
            self::$postIds[$entryId] = (int) $id;
        }
        return self::$postIds[$entryId];
    }

    public static function remember(int $postId, array $entry): void
    {
        self::$entries[$postId] = $entry;
        if ($postId < Theme::VIRTUAL) {
            self::$postIds[$entry['id']] = $postId;
        }
    }

    public static function entryOf(int $postId): ?array
    {
        if (!array_key_exists($postId, self::$entries)) {
            $entryId = get_post_meta($postId, '_morphic_id', true);
            try {
                self::$entries[$postId] = is_string($entryId) && $entryId !== '' ? Store::instance()->get($entryId) : null;
            } catch (Failure $failure) {
                self::$entries[$postId] = null;
            }
        }
        return self::$entries[$postId];
    }

    public static function sync(Manifest $m, array $node): void
    {
        if (in_array($m->type, self::models(), true)) {
            self::registerType($m->type);
        }
        if (self::$syncing || !in_array($m->type, self::models(), true)) {
            return;
        }
        self::$syncing = true;
        try {
            $field = $m->publishField();
            $live = $node['deleted'] === null && ($field === null || ($node['data'][$field] ?? null) === 'published');
            $postId = self::postId($node['id']);
            if (!$live) {
                if ($postId !== null) {
                    wp_delete_post($postId, true);
                    Store::instance()->setMeta('mirror:' . $node['id'], null);
                    unset(self::$postIds[$node['id']], self::$entries[$postId]);
                }
                return;
            }
            $post = array_merge(Theme::fields($node), [
                'post_type' => self::postType($m->type),
                'post_status' => 'publish',
                'comment_status' => 'closed',
                'ping_status' => 'closed',
            ]);
            if ($postId !== null) {
                $post['ID'] = $postId;
                wp_update_post($post);
                unset(self::$entries[$postId]);
                self::copyMeta($m, $node, $postId);
            } else {
                $new = wp_insert_post($post);
                if (!is_wp_error($new) && $new) {
                    add_post_meta($new, '_morphic_id', $node['id'], true);
                    Store::instance()->setMeta('mirror:' . $node['id'], ['post' => (int) $new]);
                    self::copyMeta($m, $node, (int) $new);
                    self::$postIds[$node['id']] = (int) $new;
                }
            }
        } finally {
            self::$syncing = false;
        }
    }

    private static function keepPublished(int $postId): void
    {
        if (get_post_status($postId) === 'future') {
            global $wpdb;
            $wpdb->update($wpdb->posts, ['post_status' => 'publish'], ['ID' => $postId]);
            wp_clear_scheduled_hook('publish_future_post', [$postId]);
            clean_post_cache($postId);
        }
    }

    private static function copyMeta(Manifest $m, array $node, int $postId): void
    {
        self::keepPublished($postId);
        $thumbnail = Theme::thumbnail($node);
        if ($thumbnail !== null) {
            update_post_meta($postId, '_thumbnail_id', $thumbnail);
        } else {
            delete_post_meta($postId, '_thumbnail_id');
        }
        if (empty($m->raw['bridgeMeta'])) {
            return;
        }
        foreach ($m->fields as $name => $def) {
            if (!empty($def['secret']) || $name === 'wpId') {
                continue;
            }
            $value = $node['data'][$name] ?? null;
            if ($value === null) {
                delete_post_meta($postId, (string) $name);
            } else {
                update_post_meta($postId, (string) $name, is_bool($value) ? (int) $value : $value);
            }
        }
    }

    public static function written($store, Manifest $m, array $node, $old, array $changed, string $kind): void
    {
        self::sync($m, $node);
    }

    public static function deleted($store, Manifest $m, array $node, int $at): void
    {
        self::sync($m, $node);
    }

    public static function deletedMany($store, Manifest $m, array $ids, int $at): void
    {
        if (!in_array($m->type, self::models(), true)) {
            return;
        }
        foreach (array_chunk($ids, 500) as $chunk) {
            foreach ($store->getMany($chunk, true) as $node) {
                self::sync($m, ['deleted' => $at] + $node);
            }
        }
    }

    public static function link(string $url, \WP_Post $post): string
    {
        if (!str_starts_with($post->post_type, 'mx_')) {
            return $url;
        }
        $entry = self::entryOf($post->ID);
        $target = $entry ? Pages::url($entry) : null;
        return $target ?? $url;
    }

    public static function meta($value, $objectId, $metaKey, $single)
    {
        if (self::$syncing || !is_string($metaKey) || $metaKey === '' || ($metaKey !== '_thumbnail_id' && str_starts_with($metaKey, '_'))) {
            return $value;
        }
        if (!str_starts_with((string) get_post_type((int) $objectId), 'mx_')) {
            return $value;
        }
        $entry = self::entryOf((int) $objectId);
        if ($entry !== null && $metaKey === '_thumbnail_id') {
            $thumbnail = Theme::thumbnail($entry);
            return $thumbnail === null ? $value : [(string) $thumbnail];
        }
        if ($entry === null || !array_key_exists($metaKey, $entry['data'])) {
            return $value;
        }
        $field = Registry::instance()->has($entry['type']) ? (Registry::instance()->get($entry['type'])->fields[$metaKey] ?? null) : null;
        if ($field === null || !empty($field['secret']) || !empty($field['hidden'])) {
            return $value;
        }
        return [$entry['data'][$metaKey]];
    }

    public static function backfill($store, float $deadline): void
    {
        $engine = Store::instance();
        foreach ($engine->metaPrefix(self::BACKFILL) as $key => $state) {
            $type = substr($key, strlen(self::BACKFILL));
            if (!in_array($type, self::models(), true)) {
                $engine->setMeta($key, null);
                continue;
            }
            $state = is_array($state) ? $state : ['after' => null];
            $manifest = Registry::instance()->get($type);
            while (microtime(true) < $deadline) {
                $page = $engine->byType($type, $state['after'] ?? null, self::BATCH);
                foreach ($page['items'] as $node) {
                    self::sync($manifest, $node);
                }
                if ($page['next'] === null) {
                    $engine->setMeta($key, null);
                    break;
                }
                $state['after'] = $page['next'];
                $engine->setMeta($key, $state);
            }
        }
    }
}
