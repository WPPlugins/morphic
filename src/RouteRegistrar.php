<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class RouteRegistrar
{
    public function add(string $path, string $method, callable $handler): void
    {
        Rest::route($path, $method, $handler);
    }
}
