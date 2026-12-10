<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Api
{
    private Store $store;
    private Registry $registry;
    private $can;
    private bool $media;
    private ?string $lang = null;
    private array $grants = [];

    public function __construct(callable $can, bool $media)
    {
        $this->store = Store::instance();
        $this->registry = Registry::instance();
        $this->can = $can;
        $this->media = $media;
    }

    public function manifest(string $type, string $action): Manifest
    {
        $kind = $this->registry->kindOf($type);
        if ($kind !== null && !in_array($kind, Manifest::kinds(), true)) {
            /* translators: 1: model name, 2: model kind */
            throw new Failure('pro_required', sprintf(__('%1$s is a %2$s model; it needs Morphic Pro', 'morphic'), $type, $kind));
        }
        $manifest = $this->registry->get($type);
        if (!($this->can)($manifest, $action)) {
            /* translators: 1: action name, 2: model type name */
            throw new Failure('forbidden', sprintf(__('you may not %1$s %2$s', 'morphic'), $action, $type));
        }
        return $manifest;
    }

    private function allows(Manifest $manifest, string $action): bool
    {
        $key = $manifest->type . ':' . $action;
        $this->grants[$key] ??= ($this->can)($manifest, $action);
        return $this->grants[$key];
    }

    private function full(Manifest $manifest): bool
    {
        return $this->allows($manifest, 'full');
    }

    private function hidden(Manifest $manifest, array $node): bool
    {
        $field = $manifest->publishField();
        return $field !== null && ($node['data'][$field] ?? null) !== 'published' && !$this->allows($manifest, 'update');
    }

    public function language(?string $lang): self
    {
        $this->lang = $lang !== null && $lang !== '' && $lang !== 'all' ? strtolower($lang) : $lang;
        return $this;
    }

    private function requestedLanguage($lang): string
    {
        $code = strtolower((string) $lang);
        if ($code !== '' && $code !== 'all' && !in_array($code, Languages::codes(), true)) {
            throw Failure::invalid('lang', 'invalid', __('unknown language', 'morphic'));
        }
        return (string) $lang;
    }

    private function translate(array $node): array
    {
        if ($this->lang === 'all') {
            return $node;
        }
        $all = is_array($node['data']['_i18n'] ?? null) ? $node['data']['_i18n'] : [];
        unset($node['data']['_i18n']);
        if ($this->lang !== null && $this->lang !== Languages::default() && isset($all[$this->lang]) && is_array($all[$this->lang])) {
            $node['data'] = array_merge($node['data'], $all[$this->lang]);
            $node['lang'] = $this->lang;
        }
        return $node;
    }

    public function shapeMany(array $nodes, array $expand, bool $relations): array
    {
        if (!$nodes) {
            return [];
        }
        $byType = [];
        foreach ($nodes as $node) {
            $byType[$node['type']] = true;
        }
        $rels = [];
        $mediaFields = [];
        foreach (array_keys($byType) as $type) {
            $manifest = $this->registry->get($type);
            foreach ($manifest->relations as $rel => $_) {
                if ($relations || in_array($rel, $expand, true)) {
                    $rels[$rel] = true;
                }
            }
            foreach ($manifest->fields as $name => $field) {
                if (($field['kind'] ?? '') === 'media' || (($field['kind'] ?? '') === 'list' && ($field['of'] ?? '') === 'media')) {
                    if (in_array($name, $expand, true)) {
                        $mediaFields[$name] = true;
                    }
                }
            }
        }
        $links = $rels ? $this->store->relationIds(array_column($nodes, 'id'), array_keys($rels)) : [];
        $wanted = [];
        foreach ($links as $byRel) {
            foreach ($byRel as $rel => $dsts) {
                foreach ($dsts as $dst) {
                    $wanted[$dst] = in_array($rel, $expand, true) || ($wanted[$dst] ?? false);
                }
            }
        }
        $related = [];
        $visible = [];
        foreach ($wanted ? $this->store->getMany(array_keys($wanted)) : [] as $id => $other) {
            if ($this->registry->has($other['type'])) {
                $otherManifest = $this->registry->get($other['type']);
                if ($this->allows($otherManifest, 'read') && !$this->hidden($otherManifest, $other)) {
                    $visible[$id] = true;
                    if ($wanted[$id]) {
                        $related[$id] = $this->translate(Access::shape($otherManifest, $other, $this->full($otherManifest)));
                    }
                }
            }
        }
        $out = [];
        foreach ($nodes as $node) {
            $manifest = $this->registry->get($node['type']);
            $shaped = $this->translate(Access::shape($manifest, $node, $this->full($manifest)));
            if ($rels) {
                $shaped['relations'] = [];
                foreach ($manifest->relations as $rel => $definition) {
                    if (!isset($rels[$rel])) {
                        continue;
                    }
                    $ids = $links[$node['id']][$rel] ?? [];
                    $value = in_array($rel, $expand, true) ? array_values(array_filter(array_map(fn ($id) => $related[$id] ?? null, $ids))) : array_values(array_filter($ids, fn ($id) => isset($visible[$id])));
                    $shaped['relations'][$rel] = ($definition['cardinality'] ?? 'many') === 'one' ? ($value[0] ?? null) : $value;
                }
            }
            if ($this->media && $mediaFields) {
                foreach (array_keys($mediaFields) as $name) {
                    if (isset($shaped['data'][$name])) {
                        $shaped['media'][$name] = is_array($shaped['data'][$name])
                            ? array_map([self::class, 'attachment'], $shaped['data'][$name])
                            : self::attachment($shaped['data'][$name]);
                    }
                }
            }
            $out[] = $shaped;
        }
        return $out;
    }

    public static function attachment($id): ?array
    {
        $id = (int) $id;
        $url = wp_get_attachment_url($id);
        if (!$url) {
            return null;
        }
        $meta = wp_get_attachment_metadata($id) ?: [];
        $sizes = [];
        foreach (array_keys($meta['sizes'] ?? []) as $size) {
            $image = wp_get_attachment_image_src($id, $size);
            if ($image) {
                $sizes[$size] = ['url' => $image[0], 'width' => $image[1], 'height' => $image[2]];
            }
        }
        return [
            'id' => $id,
            'url' => $url,
            'mime' => get_post_mime_type($id),
            'alt' => (string) get_post_meta($id, '_wp_attachment_image_alt', true),
            'title' => get_the_title($id),
            'width' => $meta['width'] ?? null,
            'height' => $meta['height'] ?? null,
            'sizes' => $sizes,
        ];
    }

    public static function words($value): array
    {
        if (is_array($value)) {
            return array_values(array_filter(array_map('strval', $value)));
        }
        return array_values(array_filter(array_map('trim', explode(',', (string) $value))));
    }

    public function item(string $type, string $id, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (array_key_exists('lang', $q)) {
            $this->language($this->requestedLanguage($q['lang']));
        }
        $bin = !empty($q['bin']);
        if ($bin && !($this->can)($manifest, 'delete')) {
            /* translators: %s: model type name */
            throw new Failure('forbidden', sprintf(__('you may not see deleted %s', 'morphic'), $type));
        }
        $node = $this->store->get($id, $bin);
        if ($node['type'] !== $type) {
            throw Failure::notFound($type . ' ' . $id);
        }
        if ($this->hidden($manifest, $node)) {
            throw Failure::notFound($type . ' ' . $id);
        }
        return $this->shapeMany([$node], self::words($q['expand'] ?? ''), true)[0];
    }

    public function items(string $type, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (!empty($manifest->raw['single']) && !array_key_exists('parent', $q)) {
            $id = Singles::id($type);
            $single = $id === null ? [] : array_values(array_filter($this->store->getMany([$id]), fn ($n) => !$this->hidden($manifest, $n)));
            return ['items' => $this->shapeMany($single, [], false), 'next' => null];
        }
        if (array_key_exists('lang', $q)) {
            $this->language($this->requestedLanguage($q['lang']));
        }
        $field = $manifest->publishField();
        if ($field !== null && !($this->can)($manifest, 'update') && !array_key_exists('parent', $q) && empty($q['bin'])) {
            $page = $this->store->find($type, $field, [$field => 'published'], [], $q['cursor'] ?? null, $q['limit'] ?? null, !empty($q['reverse']));
            $expand = self::words($q['expand'] ?? '');
            return ['items' => $this->shapeMany($page['items'], $expand, !empty($q['relations']) || $expand), 'next' => $page['next']];
        }
        $bin = !empty($q['bin']);
        if ($bin && !($this->can)($manifest, 'delete')) {
            /* translators: %s: model type name */
            throw new Failure('forbidden', sprintf(__('you may not see deleted %s', 'morphic'), $type));
        }
        $reverse = filter_var($q['reverse'] ?? false, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) === true;
        if (array_key_exists('parent', $q)) {
            $parent = $q['parent'] === '' || $q['parent'] === 'null' ? null : (string) $q['parent'];
            $page = $this->store->children($parent, $type, $q['cursor'] ?? null, $q['limit'] ?? null, $bin, $reverse);
        } else {
            $page = $this->store->byType($type, $q['cursor'] ?? null, $q['limit'] ?? null, $bin, $reverse);
        }
        $page['items'] = array_values(array_filter($page['items'], fn ($n) => !$this->hidden($manifest, $n)));
        $expand = self::words($q['expand'] ?? '');
        return ['items' => $this->shapeMany($page['items'], $expand, !empty($q['relations']) || $expand), 'next' => $page['next']];
    }

    private function equality(Manifest $manifest, string $index, $eq): array
    {
        if (is_array($eq)) {
            return $eq;
        }
        if (!is_scalar($eq)) {
            throw Failure::invalid('eq', 'invalid', __('eq must be a value or a list of values', 'morphic'));
        }
        $fields = $manifest->indexes[$index]['fields'] ?? [];
        if (count($fields) !== 1) {
            throw Failure::invalid('eq', 'invalid', __('a composite index needs an eq value for each field', 'morphic'));
        }
        return [$fields[0][0] => $eq];
    }

    public function find(string $type, string $index, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (array_key_exists('lang', $q)) {
            $this->language($this->requestedLanguage($q['lang']));
        }
        $range = [];
        foreach (['gt', 'gte', 'lt', 'lte'] as $op) {
            if (isset($q[$op]) && $q[$op] !== '') {
                $range[$op] = $q[$op];
            }
        }
        $page = $this->store->find($type, $index, $this->equality($manifest, $index, $q['eq'] ?? []), $range, $q['cursor'] ?? null, $q['limit'] ?? null, !empty($q['reverse']));
        $ordered = $page['items'];
        $ordered = array_values(array_filter($ordered, fn ($n) => !$this->hidden($manifest, $n)));
        $expand = self::words($q['expand'] ?? '');
        return ['items' => $this->shapeMany($ordered, $expand, !empty($q['relations']) || $expand), 'next' => $page['next']];
    }

    public function by(string $type, string $unique, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (array_key_exists('lang', $q)) {
            $this->language($this->requestedLanguage($q['lang']));
        }
        $values = $q;
        unset($values['within'], $values['expand']);
        $node = $this->store->getBy($type, $unique, $values, isset($q['within']) ? (string) $q['within'] : null);
        if ($this->hidden($manifest, $node)) {
            throw Failure::notFound($type);
        }
        return $this->shapeMany([$node], self::words($q['expand'] ?? ''), true)[0];
    }

    public function edges(string $id, string $rel, array $q): array
    {
        $direction = ($q['dir'] ?? 'out') === 'in' ? 'in' : 'out';
        $node = $this->store->get($id);
        try {
            $sourceManifest = $this->manifest($node['type'], 'read');
        } catch (Failure $failure) {
            throw Failure::notFound($id);
        }
        if ($this->hidden($sourceManifest, $node)) {
            throw Failure::notFound($node['type'] . ' ' . $id);
        }
        $page = $this->store->edges($id, $rel, $direction, $q['cursor'] ?? null, $q['limit'] ?? null);
        $end = fn (array $edge): string => $direction === 'in' ? $edge['src'] : $edge['dst'];
        $visible = [];
        foreach ($this->store->getMany(array_map($end, $page['items'])) as $other) {
            if ($this->registry->has($other['type']) && ($this->can)($this->registry->get($other['type']), 'read') && !$this->hidden($this->registry->get($other['type']), $other)) {
                $visible[$other['id']] = $other;
            }
        }
        $page['items'] = array_values(array_filter($page['items'], fn (array $edge): bool => isset($visible[$end($edge)])));
        if (!empty($q['nodes'])) {
            $shaped = [];
            foreach ($this->shapeMany(array_values($visible), [], false) as $other) {
                $shaped[$other['id']] = $other;
            }
            foreach ($page['items'] as &$edge) {
                $edge['node'] = $shaped[$end($edge)] ?? null;
            }
            unset($edge);
        }
        return $page;
    }

    public function bulk(string $type, array $q, float $deadline, ?string $actor): array
    {
        $action = $q['action'] ?? null;
        if (!in_array($action, ['delete', 'restore', 'purge'], true)) {
            throw Failure::invalid('action', 'invalid', __('action must be delete, restore or purge', 'morphic'));
        }
        $manifest = $this->manifest($type, 'delete');
        $modes = array_values(array_intersect(['ids', 'all', 'parent', 'where', 'q'], array_keys($q)));
        if (count($modes) !== 1 || ($modes[0] === 'all' && $q['all'] !== true)) {
            throw Failure::invalid('ids', 'required', __('send exactly one of ids, all, parent, where or q', 'morphic'));
        }
        $mode = $modes[0];
        $skipBin = $action === 'purge' && ($q['skip_bin'] ?? false) === true;
        $bin = $skipBin ? null : $action !== 'delete';
        if ($bin === true && in_array($mode, ['where', 'q'], true)) {
            throw Failure::invalid($mode, 'invalid', __('where and q select entries outside the bin; use them to delete, or to purge with "skip_bin": true', 'morphic'));
        }
        $field = $manifest->publishField();
        $visible = $field !== null && !$this->allows($manifest, 'update') ? $this->store->jsonField($field) . " = 'published'" : '';
        if ($mode === 'ids') {
            $ids = $q['ids'];
            if (!is_array($ids) || !$ids || count($ids) > Store::BULK_LIST || array_values($ids) !== $ids || array_filter($ids, 'is_string') !== $ids) {
                /* translators: %d: largest number of ids in one call */
                throw Failure::invalid('ids', 'invalid', sprintf(__('ids must be a list of 1 to %d entry ids', 'morphic'), Store::BULK_LIST));
            }
            $failed = [];
            if ($visible !== '') {
                $allowed = array_flip($this->store->matching($type, $ids, $visible));
                foreach ($ids as $id) {
                    if (!isset($allowed[$id])) {
                        $failed[] = ['id' => $id] + Failure::notFound($type . ' ' . $id)->body();
                    }
                }
                $ids = array_keys($allowed);
            }
            $result = $this->store->bulk($type, $action, $ids, $actor, $skipBin);
            return ['done' => $result['done'], 'failed' => array_slice(array_merge($failed, $result['failed']), 0, 100), 'next' => null];
        }
        $done = 0;
        $failed = [];
        if ($mode === 'q') {
            $text = is_scalar($q['q']) ? trim((string) $q['q']) : '';
            if ($text === '') {
                throw Failure::invalid('q', 'required', __('search needs q', 'morphic'));
            }
            $in = isset($q['field']) && is_string($q['field']) && $q['field'] !== '' ? $q['field'] : null;
            do {
                $ids = array_column(array_filter(array_column($this->store->search($type, $in, $text, Store::PAGE_MAX), 'node'), fn ($n) => !$this->hidden($manifest, $n)), 'id');
                $result = $this->store->bulk($type, $action, $ids, $actor, $skipBin);
                $done += $result['done'];
                $failed = array_slice(array_merge($failed, $result['failed']), 0, 100);
                $more = $result['done'] > 0;
            } while ($more && microtime(true) < $deadline);
            return ['done' => $done, 'failed' => $failed, 'next' => $more ? 'more' : null];
        }
        $parent = null;
        if ($mode === 'parent') {
            $parent = is_string($q['parent']) && Id::valid($q['parent']) ? $q['parent'] : null;
            if ($parent === null) {
                throw Failure::invalid('parent', 'invalid', __('parent must be an entry id', 'morphic'));
            }
        }
        $where = $visible;
        if ($mode === 'where') {
            if (!is_array($q['where']) || !$q['where']) {
                throw Failure::invalid('where', 'required', __('where needs at least one field', 'morphic'));
            }
            $where = implode(' AND ', array_filter([$visible, $this->whereSql($manifest, $q['where'])]));
        }
        $cursor = $q['cursor'] ?? '';
        if (!is_string($cursor) || ($cursor !== '' && !Id::valid($cursor))) {
            throw Failure::invalid('cursor', 'invalid', __('cursor is not one this server issued', 'morphic'));
        }
        do {
            $page = $this->store->bulkIds($type, $bin, $parent, $where, $cursor, Store::BULK_LIST);
            $result = $this->store->bulk($type, $action, $page['ids'], $actor, $skipBin);
            $done += $result['done'];
            $failed = array_slice(array_merge($failed, $result['failed']), 0, 100);
            $cursor = $page['next'];
        } while ($cursor !== null && microtime(true) < $deadline);
        return ['done' => $done, 'failed' => $failed, 'next' => $cursor];
    }

    private function whereSql(Manifest $manifest, array $where): string
    {
        $operators = ['eq' => '=', 'ne' => '<>', 'gt' => '>', 'gte' => '>=', 'lt' => '<', 'lte' => '<='];
        $parts = [];
        foreach ($where as $name => $condition) {
            $name = (string) $name;
            $column = in_array($name, ['created', 'updated'], true) ? $name : null;
            $kind = $column !== null ? 'number' : ($manifest->fields[$name]['kind'] ?? null);
            if (!preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $name) || !in_array($kind, ['text', 'number', 'bool', 'enum', 'time', 'id'], true)) {
                /* translators: %s: field name */
                throw Failure::invalid('where.' . $name, 'field', sprintf(__('%s cannot be used in where; use a text, number, yes/no, choice, date or id field, created or updated', 'morphic'), $name));
            }
            $expression = $column ?? $this->store->jsonField($name);
            $numeric = $kind === 'number';
            $conditions = is_array($condition) ? $condition : ['eq' => $condition];
            if (!$conditions) {
                throw Failure::invalid('where.' . $name, 'invalid', __('where needs a value or a range such as {"gte": 1}', 'morphic'));
            }
            foreach ($conditions as $operator => $value) {
                $operator = (string) $operator;
                $values = $operator === 'in' && is_array($value) && $value && array_values($value) === $value ? $value : [$value];
                if (($operator !== 'in' && !isset($operators[$operator])) || array_filter($values, fn ($v) => !is_scalar($v) || ($numeric && !is_numeric($v)))) {
                    /* translators: %s: field name */
                    throw Failure::invalid('where.' . $name, 'invalid', sprintf(__('%s needs a value, or eq, ne, gt, gte, lt, lte or in with plain values', 'morphic'), $name));
                }
                $sql = array_map(fn ($v) => $numeric ? (string) ($v + 0) : $this->store->str($kind === 'bool' ? (filter_var($v, FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false') : (string) $v), $values);
                $left = $numeric && $column === null ? "CAST($expression AS DECIMAL(65,10))" : $expression;
                $parts[] = $operator === 'in' ? "$left IN (" . implode(', ', $sql) . ')' : "$left {$operators[$operator]} {$sql[0]}";
            }
        }
        return implode(' AND ', $parts);
    }

    public function search(string $type, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        foreach (['lang', 'q', 'field'] as $key) {
            if (isset($q[$key]) && !is_scalar($q[$key])) {
                throw Failure::invalid($key, 'invalid', __('must be a single value', 'morphic'));
            }
        }
        if (array_key_exists('lang', $q)) {
            $this->language($this->requestedLanguage($q['lang']));
        }
        $query = trim((string) ($q['q'] ?? ''));
        if ($query === '') {
            throw Failure::invalid('q', 'required', __('search needs q', 'morphic'));
        }
        $hits = $this->store->search($type, isset($q['field']) && $q['field'] !== '' ? (string) $q['field'] : null, $query, $q['limit'] ?? null);
        $ordered = array_column($hits, 'node');
        $ordered = array_values(array_filter($ordered, fn ($n) => !$this->hidden($manifest, $n)));
        $shaped = $this->shapeMany($ordered, self::words($q['expand'] ?? ''), false);
        $scores = array_column($hits, 'score', 'id');
        foreach ($shaped as $i => $node) {
            $shaped[$i]['score'] = $scores[$node['id']];
        }
        return ['items' => $shaped, 'next' => null];
    }
}
