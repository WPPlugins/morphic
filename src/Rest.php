<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Rest
{
    public const NS = 'morphic/v1';
    private const NAME = '(?P<%s>[a-z][a-z0-9_]{0,63})';
    private const ID = '(?P<%s>[a-z]{3}_[0-9a-f]{32})';

    public static function register(): void
    {
        $name = fn ($p) => sprintf(self::NAME, $p);
        $id = fn ($p) => sprintf(self::ID, $p);
        $routes = [
            ['/types', 'GET', 'types'],
            ['/types/' . $name('type'), 'GET', 'type'],
            ['/types/' . $name('type'), 'PUT', 'saveType'],
            ['/types/' . $name('type'), 'DELETE', 'retireType'],
            ['/types/' . $name('type') . '/versions', 'GET', 'versions'],
            ['/types/' . $name('type') . '/builds/(?P<struct>[a-z]+)/' . $name('name') . '/retry', 'POST', 'retryBuild'],
            ['/items/' . $name('type'), 'GET', 'items'],
            ['/items/' . $name('type'), 'POST', 'create'],
            ['/items/' . $name('type') . '/bulk', 'POST', 'bulk'],
            ['/items/' . $name('type') . '/' . $id('id'), 'GET', 'item'],
            ['/items/' . $name('type') . '/' . $id('id'), 'PUT', 'update'],
            ['/items/' . $name('type') . '/' . $id('id'), 'PATCH', 'patch'],
            ['/items/' . $name('type') . '/' . $id('id'), 'DELETE', 'delete'],
            ['/items/' . $name('type') . '/' . $id('id') . '/restore', 'POST', 'restore'],
            ['/items/' . $name('type') . '/' . $id('id') . '/verify', 'POST', 'verify'],
            ['/find/' . $name('type') . '/' . $name('index'), 'GET', 'find'],
            ['/by/' . $name('type') . '/' . $name('unique'), 'GET', 'by'],
            ['/edges/' . $id('id') . '/' . $name('rel'), 'GET', 'edges'],
            ['/edges/' . $id('src') . '/' . $name('rel') . '/' . $id('dst'), 'PUT', 'edgePut'],
            ['/edges/' . $id('src') . '/' . $name('rel') . '/' . $id('dst'), 'DELETE', 'edgeDelete'],
            ['/search/' . $name('type'), 'GET', 'search'],
            ['/settings/webhooks', 'GET', 'webhooks'],
            ['/settings/webhooks', 'PUT', 'saveWebhooks'],
            ['/settings/general', 'PUT', 'saveGeneral'],
            ['/me/language', 'POST', 'saveLanguage'],
            ['/work', 'POST', 'work'],
            ['/status', 'GET', 'status'],
            ['/bootstrap', 'GET', 'bootstrap'],
            ['/stats', 'GET', 'stats'],
            ['/openapi', 'GET', 'openapi'],
        ];
        foreach ($routes as [$path, $method, $handler]) {
            register_rest_route(self::NS, $path, [
                'methods' => $method,
                'permission_callback' => '__return_true',
                'callback' => fn (\WP_REST_Request $request) => self::run([self::class, $handler], $request),
            ]);
        }
        Transfer::routes();
        Keys::routes();
        Languages::routes();
        Singles::routes();
        Attach::routes();
        Migrate::routes();
        do_action('morphic/rest', new RouteRegistrar());
    }

    public static function route(string $path, string $method, callable $handler): void
    {
        register_rest_route(self::NS, $path, [
            'methods' => $method,
            'permission_callback' => '__return_true',
            'callback' => fn (\WP_REST_Request $request) => self::run($handler, $request),
        ]);
    }

    private static function run(callable $handler, \WP_REST_Request $request): \WP_REST_Response
    {
        try {
            $result = $handler($request);
            if ($result instanceof \WP_REST_Response) {
                return $result;
            }
            $response = new \WP_REST_Response($result, $handler === [self::class, 'create'] ? 201 : 200);
            if ($request->get_method() === 'GET') {
                return self::conditional($request, $response);
            }
            return $response;
        } catch (Failure $failure) {
            $status = $failure->failure === 'forbidden' && !is_user_logged_in() ? rest_authorization_required_code() : $failure->status();
            return new \WP_REST_Response($failure->body(), $status);
        } catch (\Throwable $e) {
            wp_trigger_error(__METHOD__, 'Morphic: ' . $e->getMessage(), E_USER_WARNING);
            $failure = Failure::unavailable(__('the request could not be completed; see the server error log', 'morphic'));
            return new \WP_REST_Response($failure->body(), $failure->status());
        }
    }

    private static function conditional(\WP_REST_Request $request, \WP_REST_Response $response): \WP_REST_Response
    {
        $etag = '"' . md5((string) wp_json_encode($response->get_data()) . '|' . get_current_user_id()) . '"';
        $response->header('ETag', $etag);
        $response->header('Cache-Control', 'private, no-cache');
        if (trim((string) $request->get_header('if_none_match')) === $etag) {
            $response->set_status(304);
            $response->set_data(null);
        }
        return $response;
    }

    public static function api(): Api
    {
        return new Api([Access::class, 'can'], true);
    }

    public static function admin(): void
    {
        if (!Access::admin()) {
            throw new Failure('forbidden', __('administrators only', 'morphic'));
        }
    }

    public static function body(\WP_REST_Request $request): array
    {
        $body = $request->get_json_params();
        return is_array($body) ? $body : [];
    }

    public static function rev($value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (filter_var($value, FILTER_VALIDATE_INT) === false || (int) $value < 0) {
            throw Failure::invalid('rev', 'invalid', __('rev must be a whole number', 'morphic'));
        }
        return (int) $value;
    }

    private static function types(\WP_REST_Request $request): array
    {
        $registry = Registry::instance();
        $out = [];
        foreach ($registry->raw() as $type => $raw) {
            if (!empty($raw['retired'])) {
                continue;
            }
            $kind = $raw['kind'] ?? 'node';
            if (Access::admin() || ($kind !== 'component' && Access::can($registry->get($type, $kind), 'read')) || $kind === 'component') {
                $out[] = $raw;
            }
        }
        return ['items' => $out, 'builds' => Access::admin() ? $registry->builds() : []];
    }

    private static function type(\WP_REST_Request $request): array
    {
        $registry = Registry::instance();
        $type = (string) $request['type'];
        $raw = $registry->raw()[$type] ?? null;
        if ($raw === null || !empty($raw['retired'])) {
            /* translators: %s: type name */
            throw Failure::notFound(sprintf(__('type %s', 'morphic'), $type));
        }
        $manifest = $registry->get($type, $raw['kind'] ?? 'node');
        if ($manifest->kind !== 'component' && !Access::can($manifest, 'read')) {
            /* translators: %s: type name */
            throw new Failure('forbidden', sprintf(__('you may not read %s', 'morphic'), $type));
        }
        $paths = [];
        foreach ($manifest->indexes as $name => $index) {
            $paths[] = ['op' => 'find', 'name' => $name, 'fields' => array_map(fn ($f) => ($f[2] ? '-' : '') . $f[0], $index['fields']), 'where' => $index['where'] ?: null, 'multikey' => $index['multikey'] !== null];
        }
        foreach ($manifest->unique as $name => $rule) {
            $paths[] = ['op' => 'by', 'name' => $name, 'fields' => $rule['fields'], 'within' => $rule['within']];
        }
        foreach ($manifest->fulltext as $field) {
            $paths[] = ['op' => 'search', 'name' => $field, 'fields' => [$field]];
        }
        $paths = (array) apply_filters('morphic/paths', $paths, $manifest);
        $builds = [];
        foreach ($registry->builds() as $key => $state) {
            if (str_starts_with($key, $type . ':')) {
                $builds[substr($key, strlen($type) + 1)] = $state;
            }
        }
        return ['manifest' => $raw, 'writeCost' => $manifest->kind === 'node' ? $manifest->writeCost() : null, 'paths' => $paths, 'builds' => Access::admin() && $builds ? $builds : new \stdClass()];
    }

    private static function saveType(\WP_REST_Request $request): array
    {
        self::admin();
        $body = self::body($request);
        $raw = is_array($body['manifest'] ?? null) ? $body['manifest'] : [];
        $raw['type'] = (string) $request['type'];
        $steps = is_array($body['steps'] ?? null) ? $body['steps'] : [];
        $base = isset($body['base']) ? (int) $body['base'] : null;
        return Registry::instance()->save($raw, $steps, $base)->raw;
    }

    private static function retireType(\WP_REST_Request $request): array
    {
        self::admin();
        Registry::instance()->retire((string) $request['type']);
        return ['retired' => (string) $request['type']];
    }

    private static function versions(\WP_REST_Request $request): array
    {
        self::admin();
        return ['items' => Registry::instance()->versions((string) $request['type'])];
    }

    private static function retryBuild(\WP_REST_Request $request): array
    {
        self::admin();
        $type = (string) $request['type'];
        $struct = (string) $request['struct'];
        $name = (string) $request['name'];
        $manifest = Registry::instance()->get($type);
        if (!array_key_exists($struct . ':' . $name, Builder::structures($manifest))) {
            throw Failure::notFound($type . ' ' . $struct . ':' . $name);
        }
        Builder::retry($type, $struct, $name);
        return ['state' => 'building'];
    }

    public static function query(\WP_REST_Request $request): array
    {
        $params = $request->get_query_params();
        foreach ($params as $key => $value) {
            if ($key === 'eq' && is_array($value)) {
                foreach ($value as $inner) {
                    if (!is_scalar($inner)) {
                        throw Failure::invalid('eq', 'invalid', __('must be field=value pairs', 'morphic'));
                    }
                }
                continue;
            }
            if (!is_scalar($value)) {
                throw Failure::invalid((string) $key, 'invalid', __('must be a single value', 'morphic'));
            }
        }
        return $params;
    }

    private static function paged(\WP_REST_Request $request, ?string $type, callable $list): array
    {
        $query = self::query($request);
        $limit = Paging::client($request)
            ? Paging::size($type, $query['limit'] ?? null, 'api')
            : Store::limit($query['limit'] ?? null);
        $query['limit'] = $limit;
        return ['limit' => $limit] + $list($query);
    }

    private static function items(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        return self::paged($request, $type, fn (array $query) => self::api()->items($type, $query));
    }

    private static function item(\WP_REST_Request $request): array
    {
        return self::api()->item((string) $request['type'], (string) $request['id'], self::query($request));
    }

    private static function write(\WP_REST_Request $request, ?string $id, bool $merge): array
    {
        $type = (string) $request['type'];
        $api = self::api();
        $manifest = $api->manifest($type, $id === null ? 'create' : 'update');
        $body = self::body($request);
        $hasData = is_array($body['data'] ?? null);
        if (!$hasData && (!$merge || isset($body['data']))) {
            throw Failure::invalid('data', 'required', __('data must be an object', 'morphic'));
        }
        $data = $hasData ? $body['data'] : [];
        $relations = is_array($body['relations'] ?? null) ? $body['relations'] : null;
        $parent = $id === null ? ($body['parent'] ?? null) : (array_key_exists('parent', $body) ? $body['parent'] : false);
        $request_key = isset($body['request']) ? (string) $body['request'] : ($request->get_header('idempotency_key') ?: null);
        $node = Store::instance()->put($type, $id, $data, self::rev($body['rev'] ?? null), $parent, Access::actor(), $request_key, $relations, $merge);
        return $api->language('all')->shapeMany([$node], [], true)[0];
    }

    private static function create(\WP_REST_Request $request): array
    {
        return self::write($request, null, false);
    }

    private static function update(\WP_REST_Request $request): array
    {
        return self::write($request, (string) $request['id'], false);
    }

    private static function patch(\WP_REST_Request $request): array
    {
        return self::write($request, (string) $request['id'], true);
    }

    private static function owned(string $type, string $id): void
    {
        if (Id::prefix($id) !== Registry::instance()->get($type)->prefix()) {
            throw Failure::notFound($type . ' ' . $id);
        }
    }

    private static function delete(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        $id = (string) $request['id'];
        $manifest = self::api()->manifest($type, 'delete');
        self::owned($type, $id);
        if (!empty($request['purge'])) {
            self::admin();
            Store::instance()->purge($id, Access::actor());
            return ['purged' => $id];
        }
        $node = Store::instance()->delete($id, self::rev($request['rev']), Access::actor(), $request['request'] ?: null);
        return Access::shape($manifest, $node, Access::can($manifest, 'full'));
    }

    private static function bulk(\WP_REST_Request $request): array
    {
        $body = self::body($request);
        if (($body['action'] ?? null) === 'purge') {
            self::admin();
        }
        return self::api()->bulk((string) $request['type'], $body, microtime(true) + Builder::REQUEST_BUDGET, Access::actor());
    }

    private static function restore(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        $id = (string) $request['id'];
        self::api()->manifest($type, 'delete');
        self::owned($type, $id);
        $body = self::body($request);
        $rev = self::rev($body['rev'] ?? $request['rev']);
        if ($rev === null) {
            throw Failure::invalid('rev', 'required', __('rev must be a whole number', 'morphic'));
        }
        $node = Store::instance()->restore($id, $rev, Access::actor(), $body['request'] ?? null);
        return self::api()->shapeMany([$node], [], true)[0];
    }

    private static function verify(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        self::api()->item($type, (string) $request['id'], []);
        $body = self::body($request);
        $value = (string) ($body['value'] ?? '');
        if (strlen($value) > 4096) {
            throw Failure::invalid('value', 'max', __('value is too long', 'morphic'));
        }
        $bucket = 'morphic_verify_' . md5((string) $request['id'] . '|' . (Access::actor() ?? sanitize_text_field(wp_unslash((string) ($_SERVER['REMOTE_ADDR'] ?? '')))));
        $tries = (int) get_transient($bucket);
        if ($tries >= 10) {
            throw new Failure('quota', __('too many attempts; try again in a few minutes', 'morphic'));
        }
        set_transient($bucket, $tries + 1, 5 * MINUTE_IN_SECONDS);
        return ['match' => Store::instance()->verify((string) $request['id'], (string) ($body['field'] ?? ''), $value)];
    }

    private static function find(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        return self::paged($request, $type, fn (array $query) => self::api()->find($type, (string) $request['index'], $query));
    }

    private static function by(\WP_REST_Request $request): array
    {
        return self::api()->by((string) $request['type'], (string) $request['unique'], self::query($request));
    }

    private static function edges(\WP_REST_Request $request): array
    {
        return self::paged($request, null, fn (array $query) => self::api()->edges((string) $request['id'], (string) $request['rel'], $query));
    }

    private static function edgeWriter(string $src): void
    {
        $type = Registry::instance()->forId($src)->type;
        self::api()->manifest($type, 'update');
    }

    private static function edgePut(\WP_REST_Request $request): array
    {
        self::edgeWriter((string) $request['src']);
        $body = self::body($request);
        return Store::instance()->edgePut((string) $request['src'], (string) $request['rel'], (string) $request['dst'],
            isset($body['rank']) ? (string) $body['rank'] : null, $body['data'] ?? null, Access::actor());
    }

    private static function edgeDelete(\WP_REST_Request $request): array
    {
        self::edgeWriter((string) $request['src']);
        Store::instance()->edgeDelete((string) $request['src'], (string) $request['rel'], (string) $request['dst'], Access::actor());
        return ['deleted' => true];
    }

    private static function search(\WP_REST_Request $request): array
    {
        $type = (string) $request['type'];
        return self::paged($request, $type, fn (array $query) => self::api()->search($type, $query));
    }

    private static function webhooks(\WP_REST_Request $request): array
    {
        self::admin();
        return ['items' => Webhooks::all(), 'status' => Webhooks::status()];
    }

    private static function saveWebhooks(\WP_REST_Request $request): array
    {
        self::admin();
        $body = self::body($request);
        return ['items' => Webhooks::save(is_array($body['items'] ?? null) ? $body['items'] : []), 'status' => Webhooks::status()];
    }

    private static function work(\WP_REST_Request $request): array
    {
        self::admin();
        if (Builder::pending()) {
            Builder::run(Builder::REQUEST_BUDGET);
        }
        return ['pending' => Builder::pending(), 'last' => (int) get_option('morphic_last_work', 0)];
    }

    private static function saveGeneral(\WP_REST_Request $request): array
    {
        self::admin();
        $body = self::body($request);
        if (isset($body['historyDays']) && !is_numeric($body['historyDays'])) {
            throw Failure::invalid('historyDays', 'range', __('history days is zero (keep forever) or more', 'morphic'));
        }
        $days = (int) ($body['historyDays'] ?? 0);
        if ($days < 0) {
            throw Failure::invalid('historyDays', 'range', __('history days is zero (keep forever) or more', 'morphic'));
        }
        update_option(Builder::RETENTION, $days, false);
        return ['historyDays' => $days];
    }

    private static function saveLanguage(\WP_REST_Request $request): array
    {
        self::admin();
        $code = (string) (self::body($request)['locale'] ?? '');
        if ($code !== '' && !in_array($code, array_column(I18n::choices(), 'code'), true)) {
            throw Failure::invalid('locale', 'choice', __('choose a language from the list', 'morphic'));
        }
        $updated = wp_update_user(['ID' => get_current_user_id(), 'locale' => $code]);
        if (is_wp_error($updated)) {
            throw Failure::unavailable($updated->get_error_message());
        }
        return ['ok' => true, 'locale' => $code];
    }

    private static function status(\WP_REST_Request $request): array
    {
        self::admin();
        return [
            'builds' => Registry::instance()->builds(),
            'webhooks' => Webhooks::status(),
            'historyDays' => (int) get_option(Builder::RETENTION, 0),
            'lastWork' => (int) get_option('morphic_last_work', 0),
            'fast' => apply_filters('morphic/fast_url', null),
            'persistentCache' => wp_using_ext_object_cache(),
        ];
    }

    private static function bootstrap(\WP_REST_Request $request): array
    {
        $user = wp_get_current_user();
        $types = self::types($request);
        return [
            'types' => $types['items'],
            'builds' => $types['builds'] ?: new \stdClass(),
            'user' => [
                'id' => $user->ID,
                'name' => $user->display_name,
                'avatar' => get_avatar_url($user->ID, ['size' => 64]),
                'admin' => Access::admin(),
                'profile' => admin_url('profile.php#application-passwords-section'),
            ],
            'site' => ['name' => get_bloginfo('name'), 'url' => home_url('/')],
            'roles' => wp_roles()->get_names() ?: new \stdClass(),
            'capabilities' => Access::admin() ? self::capabilities() : [],
            'wp' => [
                'postTypes' => array_values(array_map(fn ($t) => ['name' => $t->name, 'label' => $t->label], array_filter(get_post_types(['show_ui' => true], 'objects'), fn ($t) => !in_array($t->name, ['attachment', 'wp_block', 'wp_template', 'wp_template_part', 'wp_navigation', 'wp_global_styles', 'wp_font_family', 'wp_font_face'], true) && !str_starts_with($t->name, 'mx_') && !str_starts_with($t->name, 'acf-')))),
                'taxonomies' => array_values(array_map(fn ($t) => ['name' => $t->name, 'label' => $t->label], get_taxonomies(['show_ui' => true], 'objects'))),
            ],
            'urls' => [
                'rest' => rest_url(self::NS . '/'),
                'fast' => apply_filters('morphic/fast_url', null),
                'openapi' => rest_url(self::NS . '/openapi'),
            ],
            'version' => MORPHIC_VERSION,
            'pro' => (array) apply_filters('morphic/pro', ['active' => false, 'licensed' => false, 'features' => []]),
            'persistentCache' => wp_using_ext_object_cache(),
            'counts' => self::stats($request)['counts'],
            'historyDays' => (int) get_option(Builder::RETENTION, 0),
            'pending' => Builder::pending(),
            'lastWork' => (int) get_option('morphic_last_work', 0),
            'languages' => Languages::all(),
        ];
    }

    private static function stats(\WP_REST_Request $request): array
    {
        $out = [];
        $registry = Registry::instance();
        foreach ($registry->raw() as $type => $raw) {
            if (($raw['kind'] ?? 'node') !== 'node' || !empty($raw['retired']) || !Access::can($registry->get($type), 'read')) {
                continue;
            }
            $out[$type] = Store::instance()->count($type);
        }
        return ['counts' => $out ?: new \stdClass(), 'cap' => Store::COUNT_CAP];
    }

    private static function openapi(\WP_REST_Request $request): array
    {
        return OpenApi::document();
    }

    private static function capabilities(): array
    {
        $out = [];
        foreach (wp_roles()->roles as $role => $definition) {
            foreach ((array) ($definition['capabilities'] ?? []) as $cap => $granted) {
                if ($granted && !preg_match('/^level_\d+$/', (string) $cap)) {
                    $out[$cap][] = translate_user_role($definition['name']);
                }
            }
        }
        ksort($out);
        $list = [];
        foreach ($out as $cap => $roles) {
            $list[] = ['cap' => (string) $cap, 'roles' => $roles];
        }
        return $list;
    }
}
