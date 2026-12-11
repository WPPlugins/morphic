<?php

if (!defined('ABSPATH')) {
    exit;
}

const MORPHIC_HEADER = <<<'HEADER'
Plugin Name: Morphic – Adaptive Content Engine
Description: Speed up WordPress data: custom fields, content models, plugin data and app backends in indexed tables, for performance that scales.
Version: 2.10.4
Requires at least: 6.9
Requires PHP: 8.0
License: GPL-2.0-or-later
Text Domain: morphic
Domain Path: /languages
HEADER;

if (PHP_VERSION_ID < 80000) {
    add_action('admin_notices', function () {
        if (current_user_can('activate_plugins')) {
            /* translators: %s: current PHP version, for example 7.4 */
            echo '<div class="notice notice-error"><p>' . esc_html(sprintf(__('Morphic needs PHP 8.0 or newer. This site runs PHP %s, so Morphic is paused. Ask your host to switch to PHP 8.0 or newer.', 'morphic'), PHP_VERSION)) . '</p></div>';
        }
    });
    return;
}

define('MORPHIC_FILE', __FILE__);
define('MORPHIC_VERSION', '2.10.4');

require __DIR__ . '/src/autoload.php';
require __DIR__ . '/src/functions.php';
require __DIR__ . '/src/compat.php';

function morphic_setup(): void
{
    try {
        Morphic\Schema::install();
    } catch (Throwable $error) {
        wp_trigger_error('morphic_setup', 'Morphic setup failed: ' . $error->getMessage(), E_USER_WARNING);
        return;
    }
    if (!wp_next_scheduled('morphic_tick')) {
        wp_schedule_event(time() + 60, 'morphic_minute', 'morphic_tick');
    }
    update_option(Morphic\Pages::FLUSH, 1, true);
    update_option('morphic_version', MORPHIC_VERSION, true);
}

register_activation_hook(__FILE__, 'morphic_setup');

register_deactivation_hook(__FILE__, static function (): void {
    wp_clear_scheduled_hook('morphic_tick');
    wp_clear_scheduled_hook(Morphic\Builder::HOOK);
});

add_filter('cron_schedules', static function (array $schedules): array {
    $schedules['morphic_minute'] = ['interval' => 60, 'display' => did_action('init') ? __('Every minute (Morphic)', 'morphic') : 'Every minute (Morphic)'];
    return $schedules;
});

add_action('plugins_loaded', static function (): void {
    if (get_option('morphic_version') !== MORPHIC_VERSION || (int) get_option('morphic_schema', 0) !== Morphic\Schema::VERSION) {
        morphic_setup();
    }
    if (!wp_next_scheduled('morphic_tick')) {
        wp_schedule_event(time() + 60, 'morphic_minute', 'morphic_tick');
    }
});

add_action('morphic_tick', [Morphic\Builder::class, 'run']);
add_action(Morphic\Builder::HOOK, [Morphic\Builder::class, 'run']);
add_action('rest_api_init', [Morphic\Rest::class, 'register']);
Morphic\Pages::register();
Morphic\Frontend::register();
Morphic\Migrate::register();
Morphic\Bridge::register();
Morphic\Attach::register();
Morphic\Theme::register();
add_filter('acf/pre_load_value', static function ($value, $postId, $field) {
    if ($value !== null || !is_array($field) || !empty($field['key']) || !is_string($field['name'] ?? null)) {
        return $value;
    }
    return morphic_values_for($postId)[$field['name']] ?? null;
}, 10, 3);
add_action('init', static function (): void {
    Morphic\I18n::load('morphic', MORPHIC_FILE);
}, 0);
add_action('init', static function (): void {
    do_action('morphic/ready');
}, 5);

if (is_admin()) {
    Morphic\Admin::boot();
}
