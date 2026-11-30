<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Query
{
    public static function plan(Manifest $manifest, array $where, ?string $order = null): ?array
    {
        if ($where === [] && $order === null) {
            return null;
        }

        $descending = $order !== null && str_starts_with($order, '-');
        $orderField = $order === null ? null : ($descending ? substr($order, 1) : $order);

        $eq = [];
        $range = [];
        foreach ($where as $field => $condition) {
            if (is_array($condition)) {
                $range[$field] = $condition;
            } else {
                $eq[$field] = $condition;
            }
        }

        if (count($range) > 1) {
            return null;
        }

        $eqNames = array_keys($eq);
        sort($eqNames);
        $count = count($eq);

        foreach ($manifest->indexes as $index) {
            $fields = $index['fields'];
            $names = array_column($fields, 0);
            $prefix = array_slice($names, 0, $count);
            sort($prefix);
            if ($prefix !== $eqNames) {
                continue;
            }

            $next = $names[$count] ?? null;
            if ($range !== [] && $next !== array_key_first($range)) {
                continue;
            }
            if ($orderField !== null && $next !== $orderField) {
                continue;
            }

            return [
                'index' => $index['name'],
                'eq' => $eq,
                'range' => $range === [] ? [] : (PHP_VERSION_ID >= 80500 ? array_first($range) : reset($range)),
                'reverse' => $orderField !== null && $descending !== (bool) $fields[$count][2],
            ];
        }

        return null;
    }
}
