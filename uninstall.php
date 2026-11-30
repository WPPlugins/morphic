<?php

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

wp_clear_scheduled_hook('morphic_tick');
wp_clear_scheduled_hook('morphic_work');

global $wpdb;
$wpdb->query(
    "DELETE FROM {$wpdb->options} WHERE option_name LIKE '\\_transient\\_morphic\\_%' OR option_name LIKE '\\_transient\\_timeout\\_morphic\\_%'" // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
);

delete_option('morphic_version');
