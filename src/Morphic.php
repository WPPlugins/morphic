<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Morphic
{
    public static function define(array $manifest): array
    {
        $type = (string) $manifest['type'];
        $stored = Registry::instance()->raw()[$type] ?? null;

        if ($stored !== null) {
            $incoming = wp_json_encode(self::sorted(self::comparable($manifest)));
            $current = wp_json_encode(self::sorted(self::comparable($stored)));
            if ($incoming === $current) {
                return $stored;
            }
        }

        $saved = Registry::instance()->save($manifest, [])->raw;

        if (array_key_exists($type, Pages::routes())) {
            update_option(Pages::FLUSH, 1, true);
        }

        return $saved;
    }

    public static function model(string $type): ?array
    {
        $stored = Registry::instance()->raw()[$type] ?? null;

        if ($stored === null || !empty($stored['retired'])) {
            return null;
        }

        return $stored;
    }

    public static function get(string $id): ?array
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

    public static function many(array $ids): array
    {
        return array_values(Store::instance()->getMany($ids));
    }

    public static function list(string $type, array $args = []): array
    {
        $store = Store::instance();
        $cursor = $args['cursor'] ?? null;
        $limit = $args['limit'] ?? 100;
        $bin = !empty($args['bin']);
        $reverse = !empty($args['reverse']);

        if (isset($args['parent'])) {
            return $store->children($args['parent'], $type, $cursor, $limit, $bin, $reverse);
        }

        return $store->byType($type, $cursor, $limit, $bin, $reverse);
    }

    public static function query(string $type, array $where = [], array $args = []): array
    {
        $order = $args['order'] ?? null;

        if ($where === [] && $order === null) {
            return self::list($type, $args);
        }

        $plan = Query::plan(Registry::instance()->get($type), $where, $order);
        if ($plan === null) {
            /* translators: %s: content type name */
            throw Failure::invalid('where', 'no_access_path', sprintf(__('no index of %s answers this query; add a filter for these fields', 'morphic'), $type));
        }

        $result = Store::instance()->find(
            $type,
            $plan['index'],
            $plan['eq'],
            $plan['range'],
            $args['cursor'] ?? null,
            $args['limit'] ?? 100,
            $plan['reverse'] xor !empty($args['reverse'])
        );

        return ['items' => $result['items'], 'next' => $result['next']];
    }

    public static function by(string $type, string $unique, array $values, ?string $within = null): ?array
    {
        try {
            return Store::instance()->getBy($type, $unique, $values, $within);
        } catch (Failure $failure) {
            if ($failure->failure === 'not_found') {
                return null;
            }

            throw $failure;
        }
    }

    public static function search(string $type, string $q, int $limit = 20): array
    {
        return array_column(Store::instance()->search($type, null, $q, $limit), 'node');
    }

    public static function create(string $type, array $data, array $opts = []): array
    {
        return Store::instance()->put(
            $type,
            null,
            $data,
            null,
            $opts['parent'] ?? null,
            $opts['actor'] ?? Access::actor(),
            $opts['request'] ?? null,
            $opts['relations'] ?? null
        );
    }

    public static function update(string $id, array $data, int $rev, array $opts = []): array
    {
        $node = Store::instance()->get($id);

        return Store::instance()->put(
            $node['type'],
            $id,
            $data,
            $rev,
            array_key_exists('parent', $opts) ? $opts['parent'] : false,
            $opts['actor'] ?? Access::actor(),
            $opts['request'] ?? null,
            $opts['relations'] ?? null,
            $opts['merge'] ?? true
        );
    }

    public static function delete(string $id, int $rev): array
    {
        return Store::instance()->delete($id, $rev, Access::actor(), null);
    }

    public static function restore(string $id, int $rev): array
    {
        return Store::instance()->restore($id, $rev, Access::actor(), null);
    }

    public static function bulk(string $type, string $action, array $select = ['all' => true]): array
    {
        return (new Api(fn () => true, true))->bulk($type, ['action' => $action] + $select, INF, Access::actor());
    }

    public static function history(): array
    {
        return History::all();
    }

    public static function setHistory(array $changes): array
    {
        return History::change($changes);
    }

    public static function clearHistory(?string $type = null, ?string $id = null): array
    {
        return $type === null ? History::clearAll() : History::clear($type, $id, INF);
    }

    public static function link(string $src, string $rel, string $dst): array
    {
        return Store::instance()->edgePut($src, $rel, $dst, null, null, Access::actor());
    }

    public static function unlink(string $src, string $rel, string $dst): void
    {
        Store::instance()->edgeDelete($src, $rel, $dst, Access::actor());
    }

    public static function related(string $id, string $rel, string $direction = 'out', array $args = []): array
    {
        $store = Store::instance();
        $edges = $store->edges($id, $rel, $direction, $args['cursor'] ?? null, $args['limit'] ?? 100);
        $ends = array_column($edges['items'], $direction === 'in' ? 'src' : 'dst');
        $nodes = $store->getMany($ends);

        return [
            'items' => array_values(array_filter(array_map(
                static fn (string $end): ?array => $nodes[$end] ?? null,
                $ends
            ))),
            'next' => $edges['next'],
        ];
    }

    public static function field(array $node, string $field): mixed
    {
        return $node['data'][$field] ?? null;
    }

    public static function transaction(callable $fn): mixed
    {
        return Store::instance()->atomic($fn);
    }

    public static function setting(string $type, ?string $field = null)
    {
        return $field === null ? Singles::entry($type) : Singles::value($type, $field);
    }

    public static function saveSetting(string $type, array $data, ?int $rev = null): array
    {
        return Singles::save($type, $data, $rev);
    }

    private static function comparable(array $manifest): array
    {
        return array_diff_key($manifest, array_flip(['v', 'upgrade', 'retired']));
    }

    private static function sorted(array $value): array
    {
        foreach ($value as $key => $item) {
            if (is_array($item)) {
                $value[$key] = self::sorted($item);
            }
        }
        ksort($value);

        return $value;
    }
}
