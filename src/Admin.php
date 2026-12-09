<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Admin
{
    public const SLUG = 'morphic';

    public static function boot(): void
    {
        add_action('admin_menu', [self::class, 'menu']);
        add_action('admin_enqueue_scripts', [self::class, 'assets']);
        add_filter('admin_body_class', [self::class, 'bodyClass']);
        add_action('admin_head', [self::class, 'head']);
        add_filter('plugin_action_links_' . plugin_basename(MORPHIC_FILE), [self::class, 'links']);
    }

    private static function on(): bool
    {
        return isset($_GET['page']) && sanitize_key(wp_unslash((string) $_GET['page'])) === self::SLUG; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only check of the current admin screen.
    }

    public static function menu(): void
    {
        $icon = 'data:image/svg+xml;base64,' . base64_encode((string) file_get_contents(dirname(MORPHIC_FILE) . '/assets/brand/menu.svg'));
        add_menu_page('Morphic', 'Morphic', 'read', self::SLUG, [self::class, 'page'], $icon);
    }

    public static function links(array $links): array
    {
        array_unshift($links, '<a href="' . esc_url(admin_url('admin.php?page=' . self::SLUG)) . '">' . esc_html__('Open', 'morphic') . '</a>',
            '<a href="' . esc_url(admin_url('admin.php?page=' . self::SLUG . '#/help')) . '">' . esc_html__('Help', 'morphic') . '</a>');
        return $links;
    }

    public static function bodyClass(string $classes): string
    {
        return self::on() ? $classes . ' folded morphic-screen' : $classes;
    }

    public static function head(): void
    {
        if (!self::on()) {
            return;
        }
        $logo = plugins_url('assets/brand/logo.svg', MORPHIC_FILE);
        echo '<link rel="icon" type="image/svg+xml" href="' . esc_url($logo) . '">' . "\n";
    }

    public static function assets(string $hook): void
    {
        if ($hook !== 'toplevel_page_' . self::SLUG) {
            return;
        }
        wp_register_script('morphic-theme', false, [], MORPHIC_VERSION, false);
        wp_enqueue_script('morphic-theme');
        wp_add_inline_script('morphic-theme', '(function(){try{var s=localStorage.getItem("morphic.theme")||"system";var d=s==="dark"||(s==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.mxTheme=d?"dark":"light";}catch(e){}})();');
        wp_enqueue_media();
        wp_enqueue_editor();
        $dir = dirname(MORPHIC_FILE) . '/assets/app/';
        $base = plugins_url('assets/app/', MORPHIC_FILE);
        wp_enqueue_style('morphic-app', $base . 'app.css', [], (string) filemtime($dir . 'app.css'));
        $pro = (array) apply_filters('morphic/pro', ['active' => false, 'licensed' => false, 'features' => []]);
        $config = [
            'root' => esc_url_raw(rest_url(Rest::NS . '/')),
            'nonce' => wp_create_nonce('wp_rest'),
            'assets' => plugins_url('assets/', MORPHIC_FILE),
            'version' => MORPHIC_VERSION,
            'proScript' => (string) ($pro['script'] ?? ''),
            'upgradeUrl' => (string) apply_filters('morphic/upgrade_url', 'https://morphicwp.com'),
            'i18n' => (array) apply_filters('morphic/i18n', I18n::messages('morphic', MORPHIC_FILE)),
            'locales' => I18n::choices(),
            'flags' => plugins_url('assets/flags/', MORPHIC_FILE),
            'siteLocale' => (string) get_locale(),
            'locale' => (string) get_user_meta(get_current_user_id(), 'locale', true),
        ];
        wp_register_script('morphic-config', false, [], MORPHIC_VERSION, false);
        wp_enqueue_script('morphic-config');
        wp_add_inline_script('morphic-config', 'window.MORPHIC=' . wp_json_encode($config) . ';');
        $imports = [];
        foreach (array_merge(glob($dir . '*.js') ?: [], glob($dir . 'views/*.js') ?: []) as $file) {
            $relative = substr($file, strlen($dir));
            $imports[$base . $relative] = $base . $relative . '?ver=' . filemtime($file);
        }
        add_action('admin_footer', static function () use ($base, $imports): void {
            wp_print_inline_script_tag((string) wp_json_encode(['imports' => $imports], JSON_UNESCAPED_SLASHES), ['type' => 'importmap']);
            wp_print_script_tag(['type' => 'module', 'src' => $imports[$base . 'main.js'] ?? $base . 'main.js']);
        });
    }

    public static function page(): void
    {
        echo '<div id="morphic-app" class="mx-root"><div class="mx-boot"><img src="' . esc_url(plugins_url('assets/brand/logo.svg', MORPHIC_FILE)) . '" alt="" width="40" height="40"></div></div>';
    }
}
