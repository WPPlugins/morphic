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
            throw new Failure('pro_required', sprintf(__('%1$s is a %2$s model; it needs Morphic Pro', 'morphic'), $type, $kind));
        }
        $manifest = $this->registry->get($type);
        if (!($this->can)($manifest, $action)) {
            /* translators: 1: action name, 2: model type name */
            throw new Failure('forbidden', sprintf(__('you may not %1$s %2$s', 'morphic'), $action, $type));
        }
        return $manifest;
    }

    private function full(Manifest $manifest): bool
    {
        return ($this->can)($manifest, 'full');
    }

    private function hidden(Manifest $manifest, array $node): bool
    {
        $field = $manifest->publishField();
        return $field !== null && ($node['data'][$field] ?? null) !== 'published' && !($this->can)($manifest, 'update');
    }

    public function language(?string $lang): self
    {
        $this->lang = $lang !== null && $lang !== '' && $lang !== 'all' ? strtolower($lang) : $lang;
        return $this;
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
                if (($this->can)($otherManifest, 'read') && !$this->hidden($otherManifest, $other)) {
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
            $this->language((string) $q['lang']);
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
            $this->language((string) $q['lang']);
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

    public function find(string $type, string $index, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (array_key_exists('lang', $q)) {
            $this->language((string) $q['lang']);
        }
        $range = [];
        foreach (['gt', 'gte', 'lt', 'lte'] as $op) {
            if (isset($q[$op]) && $q[$op] !== '') {
                $range[$op] = $q[$op];
            }
        }
        $page = $this->store->find($type, $index, is_array($q['eq'] ?? null) ? $q['eq'] : [], $range, $q['cursor'] ?? null, $q['limit'] ?? null, !empty($q['reverse']));
        $ordered = $page['items'];
        $ordered = array_values(array_filter($ordered, fn ($n) => !$this->hidden($manifest, $n)));
        $expand = self::words($q['expand'] ?? '');
        return ['items' => $this->shapeMany($ordered, $expand, !empty($q['relations']) || $expand), 'next' => $page['next']];
    }

    public function by(string $type, string $unique, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        if (array_key_exists('lang', $q)) {
            $this->language((string) $q['lang']);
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

    public function search(string $type, array $q): array
    {
        $manifest = $this->manifest($type, 'read');
        foreach (['lang', 'q', 'field'] as $key) {
            if (isset($q[$key]) && !is_scalar($q[$key])) {
                throw Failure::invalid($key, 'invalid', __('must be a single value', 'morphic'));
            }
        }
        if (array_key_exists('lang', $q)) {
            $this->language((string) $q['lang']);
        }
        $query = trim((string) ($q['q'] ?? ''));
        if ($query === '') {
            throw Failure::invalid('q', 'required', __('search needs q', 'morphic'));
        }
        $hits = $this->store->search($type, isset($q['field']) && $q['field'] !== '' ? (string) $q['field'] : null, $query, $q['limit'] ?? null);
        $ordered = array_column($hits, 'node');
        $ordered = array_values(array_filter($ordered, fn ($n) => !$this->hidden($manifest, $n)));
        $shaped = $this->shapeMany($ordered, self::words($q['expand'] ?? ''), false);
        foreach ($shaped as $i => $node) {
            $shaped[$i]['score'] = $hits[array_search($node['id'], array_column($hits, 'id'), true)]['score'];
        }
        return ['items' => $shaped, 'next' => null];
    }
}
