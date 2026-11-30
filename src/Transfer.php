<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Transfer
{
    public const CHUNK = 100;
    public const MAX = 50000;

    public static function routes(): void
    {
        Rest::route('/export/(?P<type>[a-z][a-z0-9_]{0,63})', 'GET', [self::class, 'export']);
        Rest::route('/import/(?P<type>[a-z][a-z0-9_]{0,63})', 'POST', [self::class, 'import']);
    }

    public static function export(\WP_REST_Request $r): array
    {
        Rest::admin();
        $type = (string) $r['type'];
        $manifest = Registry::instance()->get($type);
        $entries = self::rows($type);

        return [
            'format' => 'morphic.export.v1',
            'model' => $manifest->raw,
            'exported' => time(),
            'count' => count($entries),
            'entries' => $entries,
        ];
    }

    public static function rows(string $type): array
    {
        $manifest = Registry::instance()->get($type);
        $relations = array_keys($manifest->relations);
        $entries = [];
        $cursor = null;

        do {
            $page = Store::instance()->byType($type, $cursor, 500);
            $items = $page['items'];
            $related = $items === [] ? [] : Store::instance()->relationIds(array_column($items, 'id'), $relations);

            foreach ($items as $item) {
                $entries[] = self::entry($manifest, $item, $related[$item['id']] ?? []);
                if (count($entries) >= self::MAX) {
                    break 2;
                }
            }

            $cursor = $page['next'];
        } while ($cursor !== null);

        return $entries;
    }

    public static function import(\WP_REST_Request $r): array
    {
        Rest::admin();
        $body = Rest::body($r);
        $type = (string) $r['type'];
        if (isset($body['format']) && $body['format'] !== 'morphic.export.v1') {
            throw Failure::invalid('format', 'unsupported', __('this is not a Morphic export file', 'morphic'));
        }
        $entries = is_array($body['entries'] ?? null) ? array_values($body['entries']) : [];
        $mode = ($body['mode'] ?? 'create') === 'upsert' ? 'upsert' : 'create';

        return self::run($type, $entries, $mode);
    }

    public static function run(string $type, array $entries, string $mode): array
    {
        $manifest = Registry::instance()->get($type);

        if (count($entries) > self::MAX) {
            /* translators: %d: maximum number of entries */
            throw Failure::invalid('entries', 'max', sprintf(__('import at most %d entries at once', 'morphic'), self::MAX));
        }

        $result = ['created' => 0, 'updated' => 0, 'failed' => [], 'total' => count($entries)];

        foreach (array_chunk($entries, self::CHUNK, true) as $chunk) {
            try {
                $counts = Store::instance()->atomic(fn () => self::apply($manifest, $mode, $chunk));
                $result['created'] += $counts['created'];
                $result['updated'] += $counts['updated'];
            } catch (Failure $failure) {
                foreach ($chunk as $index => $entry) {
                    try {
                        $single = [$index => $entry];
                        $counts = Store::instance()->atomic(fn () => self::apply($manifest, $mode, $single));
                        $result['created'] += $counts['created'];
                        $result['updated'] += $counts['updated'];
                    } catch (Failure $entryFailure) {
                        $result['failed'][] = [
                            'index' => $index,
                            'id' => is_string($entry['id'] ?? null) ? $entry['id'] : null,
                            'error' => $entryFailure->getMessage(),
                        ];
                    }
                }
            }
        }

        return $result;
    }

    private static function entry(Manifest $manifest, array $item, array $related): array
    {
        $data = (array) ($item['data'] ?? []);

        foreach ($manifest->fields as $name => $field) {
            if (!empty($field['secret'])) {
                unset($data[$name]);
            }
        }

        $links = [];
        foreach (array_keys($manifest->relations) as $relation) {
            $links[$relation] = $related[$relation] ?? [];
        }

        return [
            'id' => $item['id'],
            'parent' => $item['parent'] ?? null,
            'data' => $data,
            'relations' => $links,
        ];
    }

    private static function apply(Manifest $manifest, string $mode, array $chunk): array
    {
        $counts = ['created' => 0, 'updated' => 0];

        foreach ($chunk as $entry) {
            $data = (array) ($entry['data'] ?? []);
            $relations = isset($entry['relations']) && is_array($entry['relations'])
                ? array_intersect_key($entry['relations'], $manifest->relations)
                : null;
            $existing = $mode === 'upsert' && is_string($entry['id'] ?? null)
                ? self::existing($entry['id'])
                : null;

            if ($existing !== null) {
                Store::instance()->put($manifest->type, $entry['id'], $data, $existing['rev'], false, Access::actor(), null, $relations, true);
                $counts['updated']++;
            } else {
                Store::instance()->put($manifest->type, null, $data, null, $entry['parent'] ?? null, Access::actor(), null, $relations);
                $counts['created']++;
            }
        }

        return $counts;
    }

    private static function existing(string $id): ?array
    {
        try {
            return Store::instance()->get($id);
        } catch (Failure $failure) {
            if ($failure->failure === 'not_found') {
                return null;
            }

            throw $failure;
        }
    }
}
