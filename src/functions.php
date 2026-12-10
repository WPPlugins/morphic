<?php

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('morphic_define')) {
    function morphic_define(array $manifest): array
    {
        return \Morphic\Morphic::define($manifest);
    }
}

if (!function_exists('morphic_get')) {
    function morphic_get(string $id): ?array
    {
        return \Morphic\Morphic::get($id);
    }
}

if (!function_exists('morphic_query')) {
    function morphic_query(string $type, array $where = [], array $args = []): array
    {
        return \Morphic\Morphic::query($type, $where, $args);
    }
}

if (!function_exists('morphic_field')) {
    function morphic_field($entry, string $field)
    {
        if (is_string($entry)) {
            $entry = \Morphic\Morphic::get($entry);
            if ($entry === null) {
                return null;
            }
        }

        return \Morphic\Morphic::field($entry, $field);
    }
}

if (!function_exists('morphic_create')) {
    function morphic_create(string $type, array $data, array $opts = []): array
    {
        return \Morphic\Morphic::create($type, $data, $opts);
    }
}

if (!function_exists('morphic_update')) {
    function morphic_update(string $id, array $data, int $rev, array $opts = []): array
    {
        return \Morphic\Morphic::update($id, $data, $rev, $opts);
    }
}

if (!function_exists('morphic_page_size')) {
    function morphic_page_size(?string $type = null): int
    {
        return \Morphic\Paging::size($type, null, 'php');
    }
}

if (!function_exists('morphic_setting')) {
    function morphic_setting(string $type, ?string $field = null)
    {
        return \Morphic\Morphic::setting($type, $field);
    }
}
