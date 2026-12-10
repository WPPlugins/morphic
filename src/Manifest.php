<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Manifest
{
    public const FIELD_KINDS = ['text', 'richtext', 'number', 'bool', 'time', 'enum', 'id', 'object', 'component', 'dynamic', 'list', 'json', 'media', 'wp'];
    public const INDEXABLE = ['text' => 'text', 'number' => 'number', 'bool' => 'bool', 'time' => 'time', 'enum' => 'text', 'id' => 'text', 'media' => 'number', 'wp' => 'number'];
    public const SYSTEM = ['id' => 'text', 'parent' => 'text', 'root' => 'text', 'created' => 'time', 'updated' => 'time', 'rev' => 'number'];
    public const LIMITS = [
        'maxBytes' => 262144,
        'single' => 8,
        'composite' => 4,
        'derived' => 2,
        'writeCost' => 64,
        'multikey' => 64,
        'ordered' => 256,
    ];
    public const UPGRADE_OPS = ['rename', 'drop', 'set', 'map'];

    public array $raw;
    public string $type;
    public string $kind;
    public int $v;
    public array $fields;
    public array $relations;
    public array $indexes = [];
    public array $unique = [];
    public array $fulltext = [];
    public ?string $clash = null;
    public array $access;
    public array $parentTypes;
    public string $partition;
    public int $maxBytes;

    public function __construct(array $raw)
    {
        $this->raw = $raw;
        $this->type = (string) ($raw['type'] ?? '');
        $this->kind = (string) ($raw['kind'] ?? 'node');
        $this->v = (int) ($raw['v'] ?? 1);
        $this->fields = is_array($raw['fields'] ?? null) ? $raw['fields'] : [];
        $this->relations = is_array($raw['relations'] ?? null) ? $raw['relations'] : [];
        $this->parentTypes = is_array($raw['parent'] ?? null) ? array_values($raw['parent']) : [];
        $this->partition = (string) ($raw['partition'] ?? ($this->parentTypes ? 'parent' : 'self'));
        $this->maxBytes = (int) ($raw['maxBytes'] ?? self::LIMITS['maxBytes']);
        $this->access = is_array($raw['access'] ?? null) ? $raw['access'] : [];
        $this->compile();
    }

    public function prefix(): string
    {
        return (string) ($this->raw['prefix'] ?? '');
    }

    public function retired(): bool
    {
        return !empty($this->raw['retired']);
    }

    public function display(): string
    {
        return (string) ($this->raw['display'] ?? '');
    }

    public function fieldKind(string $name): ?string
    {
        if (isset($this->fields[$name])) {
            return self::INDEXABLE[$this->fields[$name]['kind'] ?? ''] ?? null;
        }
        if (isset($this->relations[$name])) {
            return 'text';
        }
        return self::SYSTEM[$name] ?? null;
    }

    public function publishField(): ?string
    {
        $field = $this->raw['publishing']['field'] ?? null;
        return is_string($field) && isset($this->fields[$field]) ? $field : null;
    }

    private function compile(): void
    {
        foreach ($this->fields as $name => $field) {
            $index = $field['index'] ?? false;
            if ($index === true || (is_array($index) && ($index['kind'] ?? 'ordered') === 'ordered')) {
                $kind = $field['kind'] ?? '';
                $multikey = $kind === 'list';
                $elementKind = $multikey ? (self::INDEXABLE[$field['of'] ?? ''] ?? 'text') : (self::INDEXABLE[$kind] ?? 'text');
                $this->indexes[$name] = [
                    'name' => $name,
                    'fields' => [[$name, $elementKind, false]],
                    'where' => [],
                    'multikey' => $multikey ? $name : null,
                ];
            } elseif (is_array($index) && ($index['kind'] ?? '') === 'fulltext') {
                $this->fulltext[] = $name;
            }
        }
        foreach ($this->raw['indexes'] ?? [] as $entry) {
            $list = isset($entry['fields']) ? $entry['fields'] : $entry;
            if (!is_array($list)) {
                continue;
            }
            $parts = [];
            foreach ($list as $spec) {
                $descending = is_string($spec) && str_starts_with($spec, '-');
                $field = ltrim((string) $spec, '-');
                $parts[] = [$field, $this->fieldKind($field) ?? 'text', $descending];
            }
            $name = (string) ($entry['name'] ?? implode('_', array_map(fn ($p) => $p[0], $parts)));
            if (isset($this->indexes[$name])) {
                $this->clash = $name;
            }
            $this->indexes[$name] = [
                'name' => $name,
                'fields' => $parts,
                'where' => is_array($entry['where'] ?? null) ? $entry['where'] : [],
                'multikey' => null,
                'composite' => true,
            ];
        }
        foreach ($this->raw['unique'] ?? [] as $entry) {
            $list = isset($entry['fields']) ? $entry['fields'] : $entry;
            if (!is_array($list) || !$list) {
                continue;
            }
            $name = (string) ($entry['name'] ?? implode('_', $list));
            $this->unique[$name] = [
                'name' => $name,
                'fields' => array_values($list),
                'within' => $entry['within'] ?? 'scope',
            ];
        }
    }

    public function writeCost(): int
    {
        return 1 + count($this->indexes) + count($this->unique) + count($this->fulltext) + (int) apply_filters('morphic/write_cost', 0, $this);
    }

    public static function kinds(): array
    {
        return (array) apply_filters('morphic/kinds', ['node', 'component']);
    }

    public static function secretKinds(): array
    {
        return (array) apply_filters('morphic/secret_kinds', ['hash']);
    }

    public function check(Registry $registry, ?Manifest $previous = null): void
    {
        $type = $this->type;
        if (!preg_match('/^[a-z][a-z0-9_]{0,63}$/', $type)) {
            throw Failure::invalid('type', 'name', __('type names are lowercase snake, up to 64 characters', 'morphic'));
        }
        if (!in_array($this->kind, self::kinds(), true) && ($previous === null || $previous->kind !== $this->kind)) {
            /* translators: %s: list of allowed kinds */
            throw Failure::invalid('kind', 'enum', sprintf(__('kind is one of %s', 'morphic'), implode(', ', self::kinds())));
        }
        if (!in_array($this->kind, ['node', 'component'], true)) {
            do_action('morphic/manifest/check', $this, $registry);
            return;
        }
        if ($this->kind === 'node') {
            if (!preg_match('/^[a-z]{3}$/', $this->prefix())) {
                throw Failure::invalid('prefix', 'format', __('prefix is exactly three lowercase letters', 'morphic'));
            }
            $owner = $registry->typeOfPrefix($this->prefix());
            if ($owner !== null && $owner !== $type) {
                /* translators: 1: prefix, 2: type name that owns it */
                throw Failure::invalid('prefix', 'taken', sprintf(__('prefix %1$s belongs to %2$s', 'morphic'), $this->prefix(), $owner));
            }
            if ($this->maxBytes < 1 || $this->maxBytes > self::LIMITS['maxBytes']) {
                /* translators: %d: maximum byte size */
                throw Failure::invalid('maxBytes', 'range', sprintf(__('maxBytes is 1 to %d', 'morphic'), self::LIMITS['maxBytes']));
            }
            if (!in_array($this->partition, ['self', 'parent'], true)) {
                throw Failure::invalid('partition', 'enum', __('partition is self or parent', 'morphic'));
            }
            foreach ($this->parentTypes as $parentType) {
                if ($parentType !== $type && !$registry->has((string) $parentType, 'node')) {
                    /* translators: %s: parent type name */
                    throw Failure::invalid('parent', 'unknown_type', sprintf(__('parent type %s does not exist', 'morphic'), $parentType));
                }
            }
        }
        $this->checkFields($this->fields, 'fields', $registry, 0);
        if ($this->kind === 'component') {
            foreach ($this->fields as $name => $field) {
                if (isset($field['secret'])) {
                    throw Failure::invalid('fields.' . $name . '.secret', 'component', __('secret fields are not supported inside components', 'morphic'));
                }
            }
            return;
        }
        foreach ($this->relations as $name => $relation) {
            if (!preg_match('/^[a-z][a-z0-9_]{0,63}$/', (string) $name)) {
                throw Failure::invalid('relations.' . $name, 'name', __('relation names are lowercase snake', 'morphic'));
            }
            if (isset($this->fields[$name])) {
                throw Failure::invalid('relations.' . $name, 'clash', __('a relation cannot share a name with a field', 'morphic'));
            }
            $to = $relation['to'] ?? [];
            if (!is_array($to) || !$to) {
                throw Failure::invalid('relations.' . $name . '.to', 'required', __('a relation names its target types', 'morphic'));
            }
            foreach ($to as $target) {
                if ($target !== '*' && $target !== $type && !$registry->has((string) $target, 'node')) {
                    /* translators: %s: target type name */
                    throw Failure::invalid('relations.' . $name . '.to', 'unknown_type', sprintf(__('target type %s does not exist', 'morphic'), $target));
                }
            }
            if (!in_array($relation['cardinality'] ?? 'many', ['one', 'many'], true)) {
                throw Failure::invalid('relations.' . $name . '.cardinality', 'enum', __('cardinality is one or many', 'morphic'));
            }
        }
        if ($this->clash !== null) {
            /* translators: %s: index name */
            throw Failure::invalid('indexes.' . $this->clash, 'clash', sprintf(__('index name %s is used twice', 'morphic'), $this->clash));
        }
        $single = 0;
        $composite = 0;
        foreach ($this->indexes as $name => $index) {
            if (!empty($index['composite'])) {
                $composite++;
                if (count($index['fields']) < 2 || count($index['fields']) > 4) {
                    throw Failure::invalid('indexes.' . $name, 'size', __('a composite index has 2 to 4 fields', 'morphic'));
                }
                foreach ($index['fields'] as [$field]) {
                    $this->checkIndexable($field, 'indexes.' . $name);
                }
                foreach ($index['where'] as $field => $values) {
                    $this->checkIndexable((string) $field, 'indexes.' . $name . '.where');
                }
            } else {
                $single++;
                $field = $this->fields[$name];
                $kind = ($field['kind'] ?? '') === 'list' ? ($field['of'] ?? '') : ($field['kind'] ?? '');
                if (!isset(self::INDEXABLE[$kind])) {
                    throw Failure::invalid('fields.' . $name . '.index', 'kind', __('only text, number, bool, time, enum, id and media are indexable', 'morphic'));
                }
                if ($kind === 'text' && (int) ($field['max'] ?? 0) > self::LIMITS['ordered']) {
                    /* translators: %1$d: maximum length of an ordered index */
                    throw Failure::invalid('fields.' . $name . '.index', 'too_long', sprintf(__('an ordered index needs max of at most %1$d; use fulltext', 'morphic'), self::LIMITS['ordered']));
                }
                if (!empty($field['secret'])) {
                    throw Failure::invalid('fields.' . $name . '.index', 'secret', __('secret fields are not indexable', 'morphic'));
                }
            }
        }
        if ($single > self::LIMITS['single']) {
            /* translators: %d: maximum number of single-field indexes */
            throw Failure::invalid('fields', 'index_limit', sprintf(__('at most %d single-field indexes', 'morphic'), self::LIMITS['single']));
        }
        if ($composite > self::LIMITS['composite']) {
            /* translators: %d: maximum number of composite indexes */
            throw Failure::invalid('indexes', 'limit', sprintf(__('at most %d composite indexes', 'morphic'), self::LIMITS['composite']));
        }
        if (count($this->fulltext) > self::LIMITS['derived']) {
            /* translators: %d: maximum number of fulltext fields */
            throw Failure::invalid('fields', 'derived_limit', sprintf(__('at most %d fulltext fields', 'morphic'), self::LIMITS['derived']));
        }
        foreach ($this->unique as $name => $rule) {
            if (!in_array($rule['within'], ['scope', 'parent'], true)) {
                throw Failure::invalid('unique.' . $name . '.within', 'enum', __('within is scope or parent', 'morphic'));
            }
            foreach ($rule['fields'] as $field) {
                if (!isset($this->fields[$field]) && !isset(self::SYSTEM[$field])) {
                    /* translators: 1: field name, 2: type name */
                    throw Failure::invalid('unique.' . $name, 'unknown_field', sprintf(__('%1$s is not a field of %2$s', 'morphic'), $field, $this->type));
                }
                $this->checkIndexable((string) $field, 'unique.' . $name);
                if (!empty($this->fields[$field]['secret'])) {
                    throw Failure::invalid('unique.' . $name, 'secret', __('secret fields cannot be unique', 'morphic'));
                }
            }
        }
        if (isset($this->raw['publishing'])) {
            $field = (string) ($this->raw['publishing']['field'] ?? '');
            $def = $this->fields[$field] ?? null;
            if ($def === null || ($def['kind'] ?? '') !== 'enum' || !in_array('published', array_map('strval', $def['values'] ?? []), true)) {
                throw Failure::invalid('publishing.field', 'enum', __('publishing needs an options field that has the value published', 'morphic'));
            }
            if (($def['index'] ?? null) !== true) {
                /* translators: %s: field name */
                throw Failure::invalid('publishing.field', 'index', sprintf(__('turn on "Filter by this field" for %s', 'morphic'), $field));
            }
        }
        if (isset($this->raw['attach'])) {
            $to = (string) ($this->raw['attach']['to'] ?? '');
            if (!preg_match('/^(user|term:[a-z0-9_-]+|[a-z0-9_-]{1,20})$/', $to)) {
                throw Failure::invalid('attach.to', 'target', __('choose posts, pages, users, a taxonomy or a post type', 'morphic'));
            }
            $wpId = $this->fields['wpId'] ?? null;
            $hasRule = false;
            foreach ($this->unique as $rule) {
                if ($rule['fields'] === ['wpId']) {
                    $hasRule = true;
                }
            }
            if (($wpId['kind'] ?? '') !== 'number' || ($wpId['index'] ?? null) !== true || !$hasRule) {
                throw Failure::invalid('attach', 'wpId', __('attached models need a filterable, unique number field called wpId', 'morphic'));
            }
        }
        do_action('morphic/manifest/check', $this, $registry);
        if ($this->writeCost() > self::LIMITS['writeCost']) {
            /* translators: 1: write cost in keys, 2: maximum write cost in keys */
            throw Failure::invalid('indexes', 'write_cost', sprintf(__('write cost %1$d keys exceeds %2$d', 'morphic'), $this->writeCost(), self::LIMITS['writeCost']));
        }
        foreach (['read', 'create', 'update', 'delete', 'full'] as $action) {
            if (isset($this->access[$action]) && !is_array($this->access[$action])) {
                throw Failure::invalid('access.' . $action, 'list', __('access rules are lists', 'morphic'));
            }
        }
        foreach ($this->raw['upgrade'] ?? [] as $from => $steps) {
            if (!is_array($steps)) {
                throw Failure::invalid('upgrade.' . $from, 'list', __('an upgrade step is a list of operations', 'morphic'));
            }
            foreach ($steps as $step) {
                if (!in_array($step['op'] ?? '', self::UPGRADE_OPS, true)) {
                    /* translators: %s: list of upgrade operations */
                    throw Failure::invalid('upgrade.' . $from, 'op', sprintf(__('upgrade operations are %s', 'morphic'), implode(', ', self::UPGRADE_OPS)));
                }
            }
        }
    }

    public function checkIndexable(string $field, string $where): void
    {
        if ($this->fieldKind($field) === null) {
            /* translators: %s: field name */
            throw Failure::invalid($where, 'unknown_field', sprintf(__('%s is not an indexable field, relation or system field', 'morphic'), $field));
        }
        if (isset($this->relations[$field]) && ($this->relations[$field]['cardinality'] ?? 'many') !== 'one') {
            /* translators: %s: field name */
            throw Failure::invalid($where, 'cardinality', sprintf(__('relation %s must have cardinality one to be used here', 'morphic'), $field));
        }
        if (!empty($this->fields[$field]['secret'])) {
            /* translators: %s: field name */
            throw Failure::invalid($where, 'secret', sprintf(__('%s is secret and cannot be indexed, sorted or grouped', 'morphic'), $field));
        }
    }

    private function checkFields(array $fields, string $path, Registry $registry, int $depth): void
    {
        if ($depth > 8) {
            throw Failure::invalid($path, 'depth', __('fields nest at most 8 levels', 'morphic'));
        }
        foreach ($fields as $name => $field) {
            $at = $path . '.' . $name;
            if (!preg_match('/^[a-z][a-zA-Z0-9]{0,63}$/', (string) $name)) {
                throw Failure::invalid($at, 'name', __('field names are lowerCamel', 'morphic'));
            }
            if ($depth === 0 && isset(self::SYSTEM[$name])) {
                /* translators: %s: field name */
                throw Failure::invalid($at, 'reserved', sprintf(__('%s is a system field', 'morphic'), $name));
            }
            if (!is_array($field) || !in_array($field['kind'] ?? '', self::FIELD_KINDS, true)) {
                /* translators: %s: list of field kinds */
                throw Failure::invalid($at . '.kind', 'enum', sprintf(__('field kind is one of %s', 'morphic'), implode(', ', self::FIELD_KINDS)));
            }
            $kind = $field['kind'];
            if ($kind === 'enum' && (!is_array($field['values'] ?? null) || !$field['values'])) {
                throw Failure::invalid($at . '.values', 'required', __('an enum lists its values', 'morphic'));
            }
            if ($kind === 'wp') {
                $target = (string) ($field['target'] ?? '');
                $validTarget = $target === 'user' || $target === 'term'
                    || (str_starts_with($target, 'term:') && preg_match('/^[a-z0-9_-]+$/', substr($target, 5)))
                    || preg_match('/^[a-z0-9_-]{1,20}$/', $target);
                if (!$validTarget) {
                    throw Failure::invalid($at . '.target', 'target', __('choose what this field links to: posts, pages, users or terms', 'morphic'));
                }
                if (!empty($field['multiple']) && !empty($field['index'])) {
                    throw Failure::invalid($at . '.index', 'multiple', __('a field that links to several items cannot be a filter', 'morphic'));
                }
            }
            if ($kind === 'object') {
                $this->checkFields(is_array($field['fields'] ?? null) ? $field['fields'] : [], $at . '.fields', $registry, $depth + 1);
            }
            if ($kind === 'component' && !$registry->has((string) ($field['component'] ?? ''), 'component')) {
                /* translators: %s: component name */
                throw Failure::invalid($at . '.component', 'unknown_component', sprintf(__('component %s does not exist', 'morphic'), $field['component'] ?? ''));
            }
            if ($kind === 'dynamic') {
                $components = $field['components'] ?? [];
                if (!is_array($components) || !$components) {
                    throw Failure::invalid($at . '.components', 'required', __('a dynamic zone lists its components', 'morphic'));
                }
                foreach ($components as $component) {
                    if (!$registry->has((string) $component, 'component')) {
                        /* translators: %s: component name */
                        throw Failure::invalid($at . '.components', 'unknown_component', sprintf(__('component %s does not exist', 'morphic'), $component));
                    }
                }
            }
            if ($kind === 'list') {
                $of = $field['of'] ?? '';
                if (!in_array($of, ['text', 'number', 'bool', 'time', 'enum', 'id', 'media', 'object'], true)) {
                    throw Failure::invalid($at . '.of', 'enum', __('a list holds text, number, bool, time, enum, id, media or object', 'morphic'));
                }
                if ($of === 'object') {
                    $this->checkFields(is_array($field['fields'] ?? null) ? $field['fields'] : [], $at . '.fields', $registry, $depth + 1);
                }
                if ($of === 'enum' && (!is_array($field['values'] ?? null) || !$field['values'])) {
                    throw Failure::invalid($at . '.values', 'required', __('an enum list lists its values', 'morphic'));
                }
                if (!empty($field['index']) && (int) ($field['max'] ?? self::LIMITS['multikey'] + 1) > self::LIMITS['multikey']) {
                    /* translators: %d: maximum value of max for an indexed list */
                    throw Failure::invalid($at . '.max', 'multikey', sprintf(__('an indexed list sets max of at most %d', 'morphic'), self::LIMITS['multikey']));
                }
            }
            if (isset($field['secret']) && !in_array($field['secret'], self::secretKinds(), true)) {
                /* translators: 1: list of secret kinds, 2: Pro upgrade notice (empty or a sentence) */
                throw Failure::invalid($at . '.secret', 'enum', sprintf(__('secret is one of %1$s%2$s', 'morphic'), implode(', ', self::secretKinds()), ($field['secret'] === 'seal' ? __('; sealed fields need Morphic Pro', 'morphic') : '')));
            }
            if (isset($field['secret']) && !in_array($kind, ['text'], true)) {
                throw Failure::invalid($at . '.secret', 'kind', __('only text fields can be secret', 'morphic'));
            }
            if (isset($field['index']) && is_array($field['index'])) {
                $indexKind = $field['index']['kind'] ?? 'ordered';
                if (!in_array($indexKind, ['ordered', 'fulltext'], true)) {
                    throw Failure::invalid($at . '.index.kind', 'enum', __('index kind is ordered or fulltext', 'morphic'));
                }
                if ($indexKind === 'fulltext' && !in_array($kind, ['text', 'richtext'], true)) {
                    throw Failure::invalid($at . '.index.kind', 'kind', __('only text and richtext fields take a fulltext index', 'morphic'));
                }
            }
            if (isset($field['secret']) && $depth > 0) {
                throw Failure::invalid($at . '.secret', 'depth', __('only top-level fields can be secret', 'morphic'));
            }
            if (
                !empty($field['translatable'])
                && ($depth > 0
                    || !in_array($kind, ['text', 'richtext', 'list', 'json', 'object', 'component', 'dynamic', 'media'], true)
                    || !empty($field['secret']))
            ) {
                throw Failure::invalid($at . '.translatable', 'kind', __('only top-level, non-secret content fields can be translated', 'morphic'));
            }
            if (isset($field['pattern']) && @preg_match('/' . str_replace('/', '\/', (string) $field['pattern']) . '/u', '') === false) {
                throw Failure::invalid($at . '.pattern', 'regex', __('pattern is not a valid regular expression', 'morphic'));
            }
            foreach ($field['normalise'] ?? [] as $step) {
                if (!in_array($step, ['trim', 'lower', 'upper', 'slug'], true)) {
                    throw Failure::invalid($at . '.normalise', 'enum', __('normalise steps are trim, lower, upper, slug', 'morphic'));
                }
            }
        }
    }

    public function translatable(): array
    {
        return array_keys(array_filter($this->fields, fn ($f) => !empty($f['translatable'])));
    }

    public function sourceTypes(string $hop): array
    {
        if ($hop === 'parent') {
            return $this->parentTypes;
        }
        return $this->relations[$hop]['to'] ?? [];
    }

    public static function duration(string $text): ?int
    {
        if (!preg_match('/^(\d+)(s|m|h|d)$/', $text, $m)) {
            return null;
        }
        return (int) $m[1] * ['s' => 1000, 'm' => 60000, 'h' => 3600000, 'd' => 86400000][$m[2]];
    }

    public static function upgrade(array $data, array $steps): array
    {
        foreach ($steps as $step) {
            switch ($step['op']) {
                case 'rename':
                    if (array_key_exists($step['from'], $data) && !array_key_exists($step['to'], $data)) {
                        $data[$step['to']] = $data[$step['from']];
                    }
                    unset($data[$step['from']]);
                    break;
                case 'drop':
                    unset($data[$step['field']]);
                    break;
                case 'set':
                    if (!array_key_exists($step['field'], $data)) {
                        $data[$step['field']] = $step['value'] ?? null;
                    }
                    break;
                case 'map':
                    $value = $data[$step['field']] ?? null;
                    if (is_scalar($value) && isset($step['map'][(string) $value])) {
                        $data[$step['field']] = $step['map'][(string) $value];
                    }
                    break;
            }
        }
        return $data;
    }
}
