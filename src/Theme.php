<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Theme
{
    public const VIRTUAL = 9000000000000000;
    private const DATE_NAMES = ['publishedAt', 'published_at', 'publishedOn', 'published', 'date', 'releasedOn', 'released_on'];
    private const EXCERPT_NAMES = ['excerpt', 'summary', 'description', 'intro', 'lead', 'teaser'];

    private static array $roles = [];

    public static function register(): void
    {
        add_action('init', [self::class, 'types'], 6);
        add_action('init', [self::class, 'bindings'], 20);
        add_action('template_redirect', [self::class, 'canonical'], 1);
        add_filter('get_edit_post_link', [self::class, 'editLink'], 10, 2);
        add_filter('post_type_link', [self::class, 'link'], 5, 2);
        add_filter('posts_pre_query', [self::class, 'query'], 10, 2);
        add_filter('render_block', [self::class, 'renderBlock'], 10, 3);
        add_filter('the_author', [self::class, 'author']);
        add_action('wp_head', [self::class, 'head'], 1);
        foreach (['wpseo_metadesc', 'wpseo_opengraph_desc', 'rank_math/frontend/description', 'aioseo_description', 'seopress_titles_desc'] as $hook) {
            add_filter($hook, [self::class, 'seoDescription'], 20);
        }
        foreach (['wpseo_title', 'wpseo_opengraph_title', 'rank_math/frontend/title', 'aioseo_title', 'seopress_titles_title'] as $hook) {
            add_filter($hook, [self::class, 'seoTitle'], 20);
        }
    }

    public static function types(): void
    {
        foreach (array_keys(Pages::routes()) as $type) {
            Bridge::registerType((string) $type);
            add_filter('rest_prepare_' . Bridge::postType((string) $type), [self::class, 'restGuard'], 10, 3);
        }
    }

    public static function restGuard($response, $post, $request)
    {
        $manifest = null;
        foreach (Registry::instance()->raw() as $name => $raw) {
            if (Bridge::postType((string) $name) === $post->post_type) {
                $manifest = Registry::instance()->get((string) $name);
                break;
            }
        }
        if (!$manifest instanceof Manifest || !Access::can($manifest, 'read')) {
            return new \WP_Error('rest_forbidden', __('Not allowed', 'morphic'),['status' => rest_authorization_required_code()]);
        }
        return $response;
    }

    public static function roles(Manifest $m): array
    {
        if (isset(self::$roles[$m->type])) {
            return self::$roles[$m->type];
        }
        $pages = is_array($m->raw['pages'] ?? null) ? $m->raw['pages'] : [];
        $pick = static function (?string $chosen, callable $test, array $names = []) use ($m): ?string {
            if ($chosen !== null && $chosen !== '') {
                return isset($m->fields[$chosen]) ? $chosen : null;
            }
            foreach ($names as $name) {
                if (isset($m->fields[$name]) && $test($m->fields[$name])) {
                    return $name;
                }
            }
            if ($names !== []) {
                return null;
            }
            foreach ($m->fields as $name => $def) {
                if ($test($def)) {
                    return (string) $name;
                }
            }
            return null;
        };
        $visible = static fn (array $def): bool => empty($def['secret']) && empty($def['hidden']);
        return self::$roles[$m->type] = [
            'title' => Frontend::titleFieldOf($m),
            'slug' => isset($pages['slug']) && is_string($pages['slug']) ? $pages['slug'] : null,
            'status' => $m->publishField(),
            'excerpt' => $pick($pages['excerpt'] ?? null, static fn (array $d): bool => ($d['kind'] ?? '') === 'text' && $visible($d), self::EXCERPT_NAMES),
            'image' => $pick($pages['image'] ?? null, static fn (array $d): bool => ($d['kind'] ?? '') === 'media' && $visible($d)),
            'date' => $pick($pages['date'] ?? null, static fn (array $d): bool => ($d['kind'] ?? '') === 'time' && $visible($d), self::DATE_NAMES),
            'author' => $pick($pages['author'] ?? null, static fn (array $d): bool => ($d['kind'] ?? '') === 'wp' && ($d['target'] ?? '') === 'user' && empty($d['multiple']) && $visible($d)),
            'seo' => $pick(null, static fn (array $d): bool => in_array($d['kind'] ?? '', ['object', 'component'], true), ['seo', 'meta']),
            'byline' => self::relation($m, $pages['byline'] ?? null, ['author', 'authors', 'writer', 'byline', 'createdBy']),
            'category' => self::relation($m, $pages['category'] ?? null, ['categories', 'category', 'topics', 'sections']),
            'post_tag' => self::relation($m, $pages['tags'] ?? null, ['tags', 'tag', 'keywords']),
        ];
    }

    private static function relation(Manifest $m, $chosen, array $names): ?string
    {
        if (is_string($chosen) && $chosen !== '') {
            return isset($m->relations[$chosen]) ? $chosen : null;
        }
        foreach ($names as $name) {
            if (isset($m->relations[$name])) {
                return $name;
            }
        }
        return null;
    }

    private static array $linked = [];

    public static function linked(array $entry, string $role): array
    {
        $roles = self::roles(Registry::instance()->get($entry['type']));
        $rel = $roles[$role] ?? null;
        if ($rel === null) {
            return [];
        }
        $key = $entry['id'] . '|' . $rel;
        if (!isset(self::$linked[$key])) {
            try {
                $page = Frontend::api()->edges($entry['id'], $rel, ['nodes' => 1, 'limit' => 20]);
                self::$linked[$key] = array_values(array_filter(array_map(static fn (array $e) => $e['node'] ?? null, $page['items'])));
            } catch (Failure) {
                self::$linked[$key] = [];
            }
        }
        return self::$linked[$key];
    }

    private static function links(array $nodes, string $separator): string
    {
        return implode($separator, array_map(static function (array $node): string {
            $url = Pages::url($node);
            $title = esc_html(Frontend::title($node));
            return $url === null ? $title : '<a href="' . esc_url($url) . '">' . $title . '</a>';
        }, $nodes));
    }

    private static function entryFor($block): ?array
    {
        $postId = (int) ($block->context['postId'] ?? get_the_ID());
        $post = $postId !== 0 ? get_post($postId) : null;
        if (!$post instanceof \WP_Post || !str_starts_with($post->post_type, 'mx_')) {
            return null;
        }
        return Bridge::entryOf($post->ID);
    }

    public static function renderBlock(string $content, array $parsed, $block): string
    {
        $name = $parsed['blockName'] ?? '';
        if (!in_array($name, ['core/post-author-name', 'core/post-terms'], true) || trim(wp_strip_all_tags($content)) !== '' || !is_object($block)) {
            return $content;
        }
        $entry = self::entryFor($block);
        if ($entry === null) {
            return $content;
        }
        if ($name === 'core/post-author-name') {
            $html = self::links(array_slice(self::linked($entry, 'byline'), 0, 3), esc_html(', '));
            return $html === '' ? $content : '<div class="wp-block-post-author-name">' . $html . '</div>';
        }
        $taxonomy = (string) ($parsed['attrs']['term'] ?? '');
        if (!in_array($taxonomy, ['category', 'post_tag'], true)) {
            return $content;
        }
        $html = self::links(self::linked($entry, $taxonomy), esc_html((string) ($parsed['attrs']['separator'] ?? ', ')));
        return $html === '' ? $content : '<div class="taxonomy-' . esc_attr($taxonomy) . ' wp-block-post-terms">' . $html . '</div>';
    }

    public static function author($name)
    {
        $post = get_post();
        if ((string) $name !== '' || !$post instanceof \WP_Post || !str_starts_with($post->post_type, 'mx_')) {
            return $name;
        }
        $entry = Bridge::entryOf($post->ID);
        $nodes = $entry ? self::linked($entry, 'byline') : [];
        return $nodes ? implode(', ', array_map(static fn (array $node): string => esc_html(Frontend::title($node)), array_slice($nodes, 0, 3))) : $name;
    }

    public static function head(): void
    {
        $entry = Pages::current();
        if ($entry !== null) {
            self::alternates($entry);
        }
        if ($entry === null || defined('WPSEO_VERSION') || defined('RANK_MATH_VERSION') || defined('SEOPRESS_VERSION') || defined('AIOSEO_VERSION')) {
            return;
        }
        $seo = self::seo($entry);
        $description = (string) ($seo['description'] ?? '');
        if ($description === '') {
            $description = wp_trim_words(wp_strip_all_tags((string) self::post($entry)->post_excerpt), 30);
        }
        if ($description !== '') {
            echo '<meta name="description" content="' . esc_attr($description) . '">' . "\n";
        }
        $image = self::thumbnail($entry);
        echo '<meta property="og:type" content="article"><meta property="og:title" content="' . esc_attr((string) ($seo['title'] ?? Frontend::title($entry))) . '"><meta property="og:url" content="' . esc_url((string) Pages::url($entry)) . '">';
        if ($description !== '') {
            echo '<meta property="og:description" content="' . esc_attr($description) . '">';
        }
        if ($image !== null && ($src = wp_get_attachment_image_url($image, 'large'))) {
            echo '<meta property="og:image" content="' . esc_url($src) . '">';
        }
        echo "\n";
    }

    public static function seoDescription($value)
    {
        $entry = Pages::current();
        if ($entry === null || (is_string($value) && $value !== '' && empty(self::seo($entry)['description']))) {
            return $value;
        }
        $description = self::seo($entry)['description'] ?? '';
        return $description !== '' ? $description : wp_trim_words(wp_strip_all_tags((string) self::post($entry)->post_excerpt), 30);
    }

    public static function seoTitle($value)
    {
        $entry = Pages::current();
        $title = $entry !== null ? (self::seo($entry)['title'] ?? null) : null;
        return $title !== null ? wp_strip_all_tags($title . ' - ' . get_bloginfo('name')) : $value;
    }

    private static function alternates(array $entry): void
    {
        $codes = array_unique(array_merge([Languages::default()], Languages::codes(), Pages::prefixes()));
        if (count($codes) < 2) {
            return;
        }
        try {
            $all = Store::instance()->get($entry['id'])['data']['_i18n'] ?? [];
        } catch (Failure) {
            return;
        }
        foreach ($codes as $code) {
            if ($code !== Languages::default() && empty($all[$code])) {
                continue;
            }
            $url = Pages::url(array_merge($entry, ['lang' => $code === Languages::default() ? '' : $code]));
            if ($url !== null) {
                echo '<link rel="alternate" hreflang="' . esc_attr($code) . '" href="' . esc_url($url) . '">' . "\n";
            }
        }
    }

    public static function seo(array $entry): array
    {
        $roles = self::roles(Registry::instance()->get($entry['type']));
        $value = $roles['seo'] !== null ? ($entry['data'][$roles['seo']] ?? null) : null;
        if (!is_array($value)) {
            return [];
        }
        $find = static function (array $names) use ($value): ?string {
            foreach ($names as $name) {
                if (is_string($value[$name] ?? null) && $value[$name] !== '') {
                    return $value[$name];
                }
            }
            return null;
        };
        return array_filter(['title' => $find(['metaTitle', 'title', 'seoTitle']), 'description' => $find(['metaDescription', 'description', 'seoDescription'])]);
    }

    public static function post(array $entry, bool $mirror = true): \WP_Post
    {
        $m = Registry::instance()->get($entry['type']);
        $roles = self::roles($m);
        $data = $entry['data'] ?? [];
        $id = $mirror && empty($entry['lang']) ? Bridge::postId($entry['id']) : null;
        if ($id !== null) {
            $post = get_post($id);
            if ($post instanceof \WP_Post) {
                Bridge::remember($id, $entry);
                return $post;
            }
        }
        $id = self::VIRTUAL + crc32($entry['id'] . '|' . ($entry['lang'] ?? ''));
        $fields = self::fields($entry);
        $post = new \WP_Post((object) array_merge($fields, [
            'ID' => $id,
            'post_status' => 'publish',
            'comment_status' => 'closed',
            'ping_status' => 'closed',
            'post_password' => '',
            'to_ping' => '',
            'pinged' => '',
            'post_content_filtered' => '',
            'post_parent' => 0,
            'guid' => (string) Pages::url($entry),
            'menu_order' => 0,
            'post_type' => Bridge::postType($entry['type']),
            'post_mime_type' => '',
            'comment_count' => 0,
            'filter' => 'raw',
        ]));
        wp_cache_set($id, $post, 'posts');
        $meta = ['_morphic_id' => [$entry['id']]];
        if ($roles['image'] !== null && is_int($data[$roles['image']] ?? null)) {
            $meta['_thumbnail_id'] = [(string) $data[$roles['image']]];
        }
        wp_cache_set($id, $meta, 'post_meta');
        Bridge::remember($id, $entry);
        return $post;
    }

    public static function fields(array $entry): array
    {
        $m = Registry::instance()->get($entry['type']);
        $roles = self::roles($m);
        $data = $entry['data'] ?? [];
        $published = $roles['date'] !== null && is_int($data[$roles['date']] ?? null) ? $data[$roles['date']] : (int) $entry['created'];
        $excerpt = $roles['excerpt'] !== null && is_string($data[$roles['excerpt']] ?? null) ? $data[$roles['excerpt']] : '';
        $content = Frontend::content($entry);
        $gmt = static fn (int $ms): string => gmdate('Y-m-d H:i:s', intdiv($ms, 1000));
        $local = static fn (int $ms): string => get_date_from_gmt($gmt($ms));
        $slug = $roles['slug'] !== null ? (string) ($data[$roles['slug']] ?? '') : '';
        return [
            'post_author' => $roles['author'] !== null ? (int) ($data[$roles['author']] ?? 0) : 0,
            'post_date' => $local($published),
            'post_date_gmt' => $gmt($published),
            'post_modified' => $local((int) $entry['updated']),
            'post_modified_gmt' => $gmt((int) $entry['updated']),
            'post_title' => Frontend::title($entry),
            'post_name' => sanitize_title($slug !== '' ? $slug : Frontend::title($entry)),
            'post_excerpt' => $excerpt !== '' ? $excerpt : wp_trim_words(trim((string) preg_replace('/\s+/', ' ', wp_strip_all_tags(str_replace('<', ' <', $content)))), 55),
            'post_content' => $content,
        ];
    }

    public static function thumbnail(array $entry): ?int
    {
        $roles = self::roles(Registry::instance()->get($entry['type']));
        $value = $roles['image'] !== null ? ($entry['data'][$roles['image']] ?? null) : null;
        return is_int($value) ? $value : null;
    }

    public static function single(array $entry): void
    {
        global $wp_query, $post;
        $post = self::post($entry);
        self::reset($wp_query);
        $wp_query->posts = [$post];
        $wp_query->post = $post;
        $wp_query->post_count = 1;
        $wp_query->found_posts = 1;
        $wp_query->max_num_pages = 1;
        $wp_query->queried_object = $post;
        $wp_query->queried_object_id = $post->ID;
        $wp_query->is_single = true;
        $wp_query->is_singular = true;
        $wp_query->set('post_type', $post->post_type);
        $wp_query->set('p', $post->ID);
        $wp_query->set('name', $post->post_name);
    }

    public static function archive(string $type, array $items, int $page, bool $more): void
    {
        global $wp_query, $post;
        $posts = array_map([self::class, 'post'], $items);
        self::reset($wp_query);
        $postType = Bridge::postType($type);
        $wp_query->posts = $posts;
        $wp_query->post = $posts[0] ?? null;
        $post = $posts[0] ?? null;
        $wp_query->post_count = count($posts);
        $wp_query->found_posts = ($page - 1) * max(1, (int) get_option('posts_per_page', 10)) + count($posts) + ($more ? 1 : 0);
        $wp_query->max_num_pages = $more ? $page + 1 : $page;
        $wp_query->is_archive = true;
        $wp_query->is_post_type_archive = true;
        $wp_query->is_paged = $page > 1;
        $wp_query->set('post_type', $postType);
        $wp_query->set('paged', $page);
        $wp_query->queried_object = get_post_type_object($postType);
        $wp_query->queried_object_id = 0;
    }

    private static function reset(\WP_Query $query): void
    {
        foreach (['is_404', 'is_home', 'is_front_page', 'is_page', 'is_single', 'is_singular', 'is_archive', 'is_post_type_archive', 'is_search', 'is_posts_page', 'is_paged', 'is_tax', 'is_category', 'is_tag', 'is_author', 'is_date', 'is_year', 'is_month', 'is_day', 'is_time', 'is_attachment', 'is_feed', 'is_comment_feed', 'is_trackback', 'is_privacy_policy'] as $flag) {
            $query->$flag = false;
        }
        $query->current_post = -1;
        $query->in_the_loop = false;
    }

    public static function canonical(): void
    {
        if (Pages::type() !== null || !is_singular()) {
            return;
        }
        $post = get_queried_object();
        if (!$post instanceof \WP_Post || !str_starts_with($post->post_type, 'mx_')) {
            return;
        }
        $entry = Bridge::entryOf($post->ID);
        $url = $entry ? Pages::url($entry) : null;
        if ($url === null) {
            global $wp_query;
            $wp_query->set_404();
            status_header(404);
            return;
        }
        wp_safe_redirect($url, 301);
        exit;
    }

    public static function link(string $url, \WP_Post $post): string
    {
        if ($post->ID < self::VIRTUAL || !str_starts_with($post->post_type, 'mx_')) {
            return $url;
        }
        return $post->guid !== '' ? $post->guid : $url;
    }

    public static function editLink($link, $postId)
    {
        $post = get_post((int) $postId);
        if (!$post instanceof \WP_Post || !str_starts_with($post->post_type, 'mx_')) {
            return $link;
        }
        $entry = Bridge::entryOf($post->ID);
        if ($entry === null) {
            return $link;
        }
        return admin_url('admin.php?page=morphic#/c/' . rawurlencode($entry['type']) . '/' . rawurlencode($entry['id']));
    }

    public static function bindings(): void
    {
        if (!function_exists('register_block_bindings_source')) {
            return;
        }
        register_block_bindings_source('morphic/field', [
            'label' => __('Morphic field', 'morphic'),
            'get_value_callback' => [self::class, 'bound'],
            'uses_context' => ['postId', 'postType'],
        ]);
    }

    public static function bound(array $args, $block)
    {
        $postId = (int) ($block->context['postId'] ?? get_the_ID());
        $entry = $postId !== 0 ? Bridge::entryOf($postId) : Pages::current();
        $name = (string) ($args['key'] ?? '');
        if ($entry === null || $name === '') {
            return null;
        }
        $m = Registry::instance()->get($entry['type']);
        if (!isset($m->fields[$name])) {
            return null;
        }
        return Frontend::value($m, $name, $entry['data'][$name] ?? null);
    }

    public static function query($posts, \WP_Query $query)
    {
        if ($posts !== null) {
            return $posts;
        }

        $morphic = $query->get('morphic');
        if (!is_array($morphic) || $morphic === []) {
            return null;
        }

        $limit = min(100, (int) ($morphic['limit'] ?? ($query->get('posts_per_page') ?: 10)));
        $args = ['limit' => $limit];
        if (isset($morphic['order'])) {
            $args['order'] = $morphic['order'];
        }

        try {
            $result = Morphic::query($morphic['type'], $morphic['where'] ?? [], $args);
        } catch (Failure $failure) {
            return null;
        }

        $attached = !empty(Registry::instance()->raw()[$morphic['type']]['attach']);
        $ids = [];
        foreach ($result['items'] as $item) {
            $id = $attached ? (int) ($item['data']['wpId'] ?? 0) : Bridge::postId($item['id']);
            if ($id) {
                $ids[] = $id;
            }
        }
        if ($attached && $ids !== []) {
            _prime_post_caches($ids, false, true);
        }

        $query->found_posts = count($ids);
        $query->max_num_pages = 1;

        return $query->get('fields') !== 'ids' ? array_map('get_post', $ids) : $ids;
    }
}
