<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Secret
{
    public static function hash(string $plain): string
    {
        return 'hash:' . wp_hash_password($plain);
    }

    public static function verify(string $plain, $stored): bool
    {
        if (!is_string($stored) || !str_starts_with($stored, 'hash:')) {
            return false;
        }
        return wp_check_password($plain, substr($stored, 5));
    }
}
