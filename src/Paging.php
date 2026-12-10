<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Paging
{
    public const SIZE = 20;

    public static function size(?string $type = null, $requested = null, string $context = 'api'): int
    {
        return max(1, min(Store::PAGE_MAX, (int) apply_filters('morphic/page_size', self::SIZE, $type, $requested, $context)));
    }

    public static function client(\WP_REST_Request $request): bool
    {
        return !(is_user_logged_in() && wp_verify_nonce($request->get_header('x_wp_nonce'), 'wp_rest'));
    }
}
