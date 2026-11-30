<?php

if (!defined('ABSPATH')) {
    exit;
}

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'Morphic\\')) {
        $file = __DIR__ . '/' . substr($class, 8) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
