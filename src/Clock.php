<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Clock
{
    public static function now(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
}
