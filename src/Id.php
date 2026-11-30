<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Id
{
    public const PATTERN = '/^[a-z]{3}_[0-9a-f]{32}$/';

    public static function mint(string $prefix, ?string $root = null): string
    {
        $ms = (int) floor(microtime(true) * 1000);
        $time = str_pad(dechex($ms), 12, '0', STR_PAD_LEFT);
        $random = bin2hex(random_bytes(10));
        $variant = dechex(8 + (hexdec($random[3]) & 3));
        $tag = $root !== null ? substr($root, -4) : substr($random, 15, 4);
        return $prefix . '_' . $time . '7' . substr($random, 0, 3) . $variant . substr($random, 4, 11) . $tag;
    }

    public static function valid(string $id): bool
    {
        return (bool) preg_match(self::PATTERN, $id);
    }

    public static function prefix(string $id): string
    {
        return substr($id, 0, 3);
    }
}
