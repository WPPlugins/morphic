<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Registry
{
    public const OPTION = 'morphic_registry';

    private static ?self $instance = null;
    private ?array $latest = null;
    private ?array $builds = null;
    private array $compiled = [];

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    private function load(): void
    {
        if ($this->latest !== null) {
            return;
        }
        $cached = wp_cache_get('registry', 'morphic');
        if (is_array($cached)) {
            [$this->latest, $this->builds] = $cached;
            return;
        }
        $snapshot = function_exists('get_option') ? get_option(self::OPTION, null) : $this->snapshotRow();
        if (is_array($snapshot) && isset($snapshot['latest'], $snapshot['builds'])) {
            $this->latest = $snapshot['latest'];
            $this->builds = $snapshot['builds'];
            wp_cache_set('registry', [$this->latest, $this->builds], 'morphic');
            return;
        }
        global $wpdb;
        $types = Schema::table('type');
        $rows = $wpdb->get_results(
            $wpdb->prepare('SELECT t.type, t.manifest FROM %i t JOIN (SELECT type, MAX(v) AS v FROM %i GROUP BY type) m ON m.type = t.type AND m.v = t.v', $types, $types),
            ARRAY_A
        );
        if ($rows === null || $wpdb->last_error !== '') {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
        $this->latest = [];
        foreach ($rows as $row) {
            $this->latest[$row['type']] = json_decode($row['manifest'], true);
        }
        $meta = Schema::table('meta');
        $states = $wpdb->get_results($wpdb->prepare('SELECT k, value FROM %i WHERE k LIKE %s', $meta, 'build:%'), ARRAY_A);
        if ($states === null || $wpdb->last_error !== '') {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
        $this->builds = [];
        foreach ($states as $row) {
            $this->builds[substr($row['k'], 6)] = json_decode($row['value'], true);
        }
        wp_cache_set('registry', [$this->latest, $this->builds], 'morphic');
        if (function_exists('update_option')) {
            update_option(self::OPTION, ['latest' => $this->latest, 'builds' => $this->builds], true);
        }
    }

    public function forget(): void
    {
        $this->latest = null;
        $this->builds = null;
        $this->compiled = [];
    }

    public function flush(): void
    {
        $this->latest = null;
        $this->builds = null;
        $this->compiled = [];
        wp_cache_delete('registry', 'morphic');
        if (function_exists('delete_option')) {
            delete_option(self::OPTION);
        }
    }

    public function raw(): array
    {
        $this->load();
        return $this->latest;
    }

    public function has(string $type, ?string $kind = null): bool
    {
        $this->load();
        $raw = $this->latest[$type] ?? null;
        if ($raw === null || !empty($raw['retired'])) {
            return false;
        }
        return $kind === null || ($raw['kind'] ?? 'node') === $kind;
    }

    public function kindOf(string $type): ?string
    {
        $this->load();
        $raw = $this->latest[$type] ?? null;
        if ($raw === null || !empty($raw['retired'])) {
            return null;
        }
        return (string) ($raw['kind'] ?? 'node');
    }

    public function get(string $type, string $kind = 'node'): Manifest
    {
        if (!$this->has($type, $kind)) {
            /* translators: %s: type name */
            throw Failure::notFound($kind === 'node' ? sprintf(__('type %s', 'morphic'), $type) : $kind . ' ' . $type);
        }
        return $this->compiled[$type] ??= new Manifest($this->latest[$type]);
    }

    public function typeOfPrefix(string $prefix): ?string
    {
        $this->load();
        foreach ($this->latest as $type => $raw) {
            if (($raw['prefix'] ?? null) === $prefix) {
                return $type;
            }
        }
        return null;
    }

    public function forId(string $id): Manifest
    {
        $type = Id::valid($id) ? $this->typeOfPrefix(Id::prefix($id)) : null;
        if ($type === null) {
            /* translators: %s: node id */
            throw Failure::notFound(sprintf(__('node %s', 'morphic'), $id));
        }
        return $this->get($type);
    }

    public function build(string $type, string $struct, string $name): ?array
    {
        $this->load();
        return $this->builds[$type . ':' . $struct . ':' . $name] ?? null;
    }

    public function builds(): array
    {
        $this->load();
        return $this->builds;
    }

    public function ready(string $type, string $struct, string $name): void
    {
        $state = $this->build($type, $struct, $name);
        if ($state !== null && ($state['state'] ?? '') !== 'ready') {
            /* translators: 1: index kind, 2: type name, 3: index name, 4: index state */
            throw new Failure('index_building', sprintf(__('%1$s %2$s.%3$s is %4$s', 'morphic'), $struct, $type, $name, $state['state'] ?? 'building'));
        }
    }

    public function upgrade(Manifest $manifest, int $from, array $data): array
    {
        $steps = $manifest->raw['upgrade'] ?? [];
        for ($v = $from; $v < $manifest->v; $v++) {
            if (isset($steps[(string) $v])) {
                $data = Manifest::upgrade($data, $steps[(string) $v]);
            }
        }
        return $data;
    }

    public function versions(string $type): array
    {
        global $wpdb;
        $rows = $wpdb->get_results(
            $wpdb->prepare('SELECT v, manifest, created FROM %i WHERE type = %s ORDER BY v', Schema::table('type'), $type),
            ARRAY_A
        );
        if ($rows === null || $wpdb->last_error !== '') {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
        return array_map(fn ($r) => ['v' => (int) $r['v'], 'created' => (int) $r['created'], 'manifest' => json_decode($r['manifest'], true)], $rows);
    }

    public function save(array $raw, array $steps, ?int $base = null): Manifest
    {
        $type = (string) ($raw['type'] ?? '');
        return $this->locked($type, function () use ($raw, $steps, $base, $type): Manifest {
            $previous = $this->latestRow($type);
            unset($raw['retired']);
            if ($previous !== null) {
                if ($base !== null && (int) $previous['v'] !== $base) {
                    throw new Failure('conflict', __('the model changed since you opened it; reload and apply your changes again', 'morphic'));
                }
                if (($previous['kind'] ?? 'node') !== ($raw['kind'] ?? 'node')) {
                    throw Failure::invalid('kind', 'immutable', __('the kind of a type never changes', 'morphic'));
                }
                if (($previous['kind'] ?? 'node') === 'node' && ($previous['prefix'] ?? '') !== ($raw['prefix'] ?? '')) {
                    throw Failure::invalid('prefix', 'immutable', __('the prefix of a type never changes', 'morphic'));
                }
                if (empty($previous['retired']) && !$steps && self::unversioned($raw) == self::unversioned($previous)) {
                    return new Manifest($previous);
                }
            }
            $v = $previous !== null ? (int) $previous['v'] + 1 : 1;
            $upgrade = $previous['upgrade'] ?? [];
            if ($previous !== null && $steps) {
                $upgrade[(string) ($v - 1)] = array_values($steps);
            }
            $raw['v'] = $v;
            if ($upgrade) {
                $raw['upgrade'] = $upgrade;
            } else {
                unset($raw['upgrade']);
            }
            $manifest = new Manifest($raw);
            $old = $previous !== null && empty($previous['retired']) ? new Manifest($previous) : null;
            $manifest->check($this, $old);
            $this->insert($type, $v, $raw);
            Builder::plan($old, $manifest);
            $this->flush();
            do_action('morphic/model_saved', $manifest);
            return $this->get($type, $manifest->kind);
        });
    }

    public function retire(string $type): void
    {
        $this->load();
        $raw = $this->latest[$type] ?? null;
        if ($raw === null || !empty($raw['retired'])) {
            /* translators: %s: type name */
            throw Failure::notFound(sprintf(__('type %s', 'morphic'), $type));
        }
        foreach ($this->latest as $other => $otherRaw) {
            if ($other === $type || !empty($otherRaw['retired'])) {
                continue;
            }
            $uses = in_array($type, $otherRaw['parent'] ?? [], true);
            foreach ($otherRaw['relations'] ?? [] as $relation) {
                $uses = $uses || in_array($type, $relation['to'] ?? [], true);
            }
            $uses = $uses || self::usesComponent($otherRaw['fields'] ?? [], $type);
            if ($uses) {
                /* translators: 1: type name, 2: name of the type that references it */
                throw Failure::invalid('type', 'in_use', sprintf(__('%1$s is referenced by %2$s', 'morphic'), $type, $other));
            }
        }
        $this->locked($type, function () use ($type): void {
            $raw = $this->latestRow($type);
            $raw['v'] = (int) $raw['v'] + 1;
            $raw['retired'] = true;
            $this->insert($type, (int) $raw['v'], $raw);
            $this->flush();
        });
    }

    private function locked(string $type, callable $work): mixed
    {
        global $wpdb;
        $lock = 'morphic_type_' . $type;
        $acquired = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock));
        if ($wpdb->last_error !== '') {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
        if ((string) $acquired !== '1') {
            throw new Failure('conflict', __('the model was changed at the same time; reload and try again', 'morphic'));
        }
        try {
            return $work();
        } finally {
            $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
        }
    }

    private function latestRow(string $type): ?array
    {
        global $wpdb;
        $row = $wpdb->get_row(
            $wpdb->prepare('SELECT v, manifest FROM %i WHERE type = %s ORDER BY v DESC LIMIT 1', Schema::table('type'), $type),
            ARRAY_A
        );
        if ($wpdb->last_error !== '') {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
        return $row === null ? null : json_decode($row['manifest'], true);
    }

    private static function unversioned(array $manifest): array
    {
        return array_diff_key($manifest, ['v' => true, 'upgrade' => true, 'retired' => true]);
    }

    private static function usesComponent(array $fields, string $component): bool
    {
        foreach ($fields as $field) {
            if (($field['component'] ?? null) === $component || in_array($component, $field['components'] ?? [], true)) {
                return true;
            }
            if (is_array($field['fields'] ?? null) && self::usesComponent($field['fields'], $component)) {
                return true;
            }
        }
        return false;
    }

    private function snapshotRow(): ?array
    {
        global $wpdb;
        $raw = $wpdb->get_var($wpdb->prepare("SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", self::OPTION));
        $value = is_string($raw) ? maybe_unserialize($raw) : null;
        return is_array($value) ? $value : null;
    }

    private function insert(string $type, int $v, array $raw): void
    {
        global $wpdb;
        $ok = $wpdb->insert(Schema::table('type'), [
            'type' => $type,
            'v' => $v,
            'manifest' => wp_json_encode($raw),
            'created' => Clock::now(),
        ], ['%s', '%d', '%s', '%d']);
        if ($ok === false) {
            wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
        }
    }
}
