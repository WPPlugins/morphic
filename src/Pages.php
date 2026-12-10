<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Pages
{
    public const FLUSH = 'morphic_pages_flush';

    private static ?array $entry = null;
    private static ?array $list = null;
    private static ?string $type = null;
    private static int $number = 1;

    public static function register(): void
    {
        add_action('init', [self::class, 'rules'], 20);
        add_filter('query_vars', fn (array $v) => array_merge($v, ['morphic_type', 'morphic_slug', 'morphic_page', 'morphic_lang']));
        add_action('wp', [self::class, 'resolve'], 5);
        add_filter('template_include', [self::class, 'template'], 99);
        add_filter('pre_get_document_title', [self::class, 'title']);
        add_action('morphic/model_saved', fn () => update_option(self::FLUSH, 1, true));
    }

    public static function routes(): array
    {
        $routes = [];
        foreach (Registry::instance()->raw() as $type => $manifest) {
            if (!empty($manifest['retired']) || ($manifest['kind'] ?? 'node') !== 'node') {
                continue;
            }
            $base = $manifest['pages']['base'] ?? '';
            $slug = $manifest['pages']['slug'] ?? '';
            if (!is_string($base) || !is_string($slug)) {
                continue;
            }
            $base = trim($base, '/');
            if ($base === '' || !isset($manifest['fields'][$slug])) {
                continue;
            }
            $routes[(string) $type] = ['base' => $base, 'slug' => $slug];
        }
        return $routes;
    }

    public static function rules(): void
    {
        $prefixes = self::prefixes();
        foreach (self::routes() as $type => $route) {
            $base = preg_quote($route['base'], '#');
            foreach ($prefixes as $code) {
                $lang = '&morphic_lang=' . $code . (function_exists('pll_languages_list') ? '&lang=' . $code : '');
                $at = '^' . preg_quote($code, '#') . '/' . $base;
                add_rewrite_rule($at . '/page/([0-9]+)/?$', 'index.php?morphic_type=' . $type . '&morphic_page=$matches[1]' . $lang, 'top');
                add_rewrite_rule($at . '/([^/]+)/?$', 'index.php?morphic_type=' . $type . '&morphic_slug=$matches[1]' . $lang, 'top');
                add_rewrite_rule($at . '/?$', 'index.php?morphic_type=' . $type . $lang, 'top');
            }
            add_rewrite_rule('^' . $base . '/page/([0-9]+)/?$', 'index.php?morphic_type=' . $type . '&morphic_page=$matches[1]', 'top');
            add_rewrite_rule('^' . $base . '/([^/]+)/?$', 'index.php?morphic_type=' . $type . '&morphic_slug=$matches[1]', 'top');
            add_rewrite_rule('^' . $base . '/?$', 'index.php?morphic_type=' . $type, 'top');
        }
        if (get_option(self::FLUSH)) {
            delete_option(self::FLUSH);
            flush_rewrite_rules(false);
        }
    }

    public static function prefixes(): array
    {
        $codes = Languages::codes();
        $default = Languages::default();
        if (function_exists('pll_languages_list')) {
            $codes = array_merge($codes, (array) pll_languages_list(['fields' => 'slug']));
            $default = function_exists('pll_default_language') ? (string) pll_default_language('slug') : $default;
        }
        $wpml = apply_filters('wpml_active_languages', null);
        if (is_array($wpml)) {
            $codes = array_merge($codes, array_keys($wpml));
            $default = (string) apply_filters('wpml_default_language', $default);
        }
        return array_values(array_filter(array_unique(array_map('strval', $codes)), static fn (string $c): bool => $c !== '' && $c !== $default && preg_match('/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/', $c)));
    }

    public static function resolve(): void
    {
        $type = (string) get_query_var('morphic_type');
        $routes = self::routes();
        if ($type === '' || !isset($routes[$type])) {
            return;
        }
        $route = $routes[$type];
        $api = Frontend::api();
        $manifest = Registry::instance()->get($type);
        $slug = (string) get_query_var('morphic_slug');
        self::$type = $type;
        try {
            if ($slug !== '') {
                $value = urldecode($slug);
                $rule = null;
                foreach ($manifest->unique as $name => $unique) {
                    if ($unique['fields'] === [$route['slug']]) {
                        $rule = $name;
                        break;
                    }
                }
                if ($rule !== null) {
                    self::$entry = $api->by($type, $rule, [$route['slug'] => $value]);
                } elseif (array_key_exists($route['slug'], $manifest->indexes)) {
                    $page = $api->find($type, $route['slug'], ['eq' => [$route['slug'] => $value], 'limit' => 1]);
                    self::$entry = $page['items'][0] ?? null;
                }
            } else {
                $per = Paging::size($type, null, 'archive');
                $number = max(1, (int) get_query_var('morphic_page'));
                $cursor = null;
                $page = ['items' => [], 'next' => null];
                for ($i = 1; $i <= $number && $number <= 200; $i++) {
                    $page = $api->items($type, ['limit' => $per, 'cursor' => $cursor, 'reverse' => 1]);
                    $cursor = $page['next'];
                    if ($cursor === null && $i < $number) {
                        $page = ['items' => [], 'next' => null];
                        break;
                    }
                }
                self::$list = $page;
                self::$number = $number;
            }
        } catch (Failure) {
            self::notFound();
            return;
        }
        if (($slug !== '' && self::$entry === null) || (self::$list !== null && self::$list['items'] === [] && self::$number > 1)) {
            self::notFound();
            return;
        }
        if (self::$entry === null && self::$list === null) {
            return;
        }
        status_header(200);
        if (self::$entry !== null) {
            Theme::single(self::$entry);
        } else {
            Theme::archive($type, self::$list['items'], self::$number, self::$list['next'] !== null);
        }
    }

    private static function notFound(): void
    {
        global $wp_query;
        self::$entry = null;
        self::$list = null;
        $wp_query->set_404();
        status_header(404);
    }

    public static function current(): ?array
    {
        return self::$entry;
    }

    public static function listing(): ?array
    {
        return self::$list;
    }

    public static function type(): ?string
    {
        return self::$type;
    }

    public static function template(string $template): string
    {
        if (self::$type === null) {
            return $template;
        }
        if (self::$entry !== null) {
            $found = locate_template(['morphic-' . self::$type . '.php', 'morphic-single.php']);
        } elseif (self::$list !== null) {
            $found = locate_template(['morphic-' . self::$type . '-archive.php', 'morphic-archive.php']);
        } else {
            return $template;
        }
        return $found ?: $template;
    }

    public static function title($title)
    {
        if (self::$entry !== null) {
            return esc_html(wp_strip_all_tags((Theme::seo(self::$entry)['title'] ?? Frontend::title(self::$entry)) . ' – ' . get_bloginfo('name')));
        }
        if (self::$list !== null) {
            $label = Registry::instance()->raw()[self::$type]['label'] ?? ucfirst((string) self::$type);
            return esc_html(wp_strip_all_tags($label . ' – ' . get_bloginfo('name')));
        }
        return $title;
    }

    public static function url(array $entry): ?string
    {
        $routes = self::routes();
        $route = $routes[$entry['type'] ?? ''] ?? null;
        if ($route === null) {
            return null;
        }
        $value = $entry['data'][$route['slug']] ?? null;
        if ($value === null || $value === '') {
            return null;
        }
        $lang = (string) ($entry['lang'] ?? '');
        $prefix = $lang !== '' && in_array($lang, self::prefixes(), true) ? $lang . '/' : '';
        return home_url('/' . $prefix . $route['base'] . '/' . rawurlencode((string) $value) . '/');
    }
}
