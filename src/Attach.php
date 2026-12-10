<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Attach
{
    private static array $memo = [];

    public static function models(): array
    {
        $out = [];
        foreach (Registry::instance()->raw() as $type => $raw) {
            if (!empty($raw['retired']) || ($raw['kind'] ?? 'node') !== 'node') {
                continue;
            }
            $to = $raw['attach']['to'] ?? '';
            if (is_string($to) && $to !== '') {
                $out[(string) $type] = $to;
            }
        }
        return $out;
    }

    private static function typesFor(string $target): array
    {
        return array_keys(self::models(), $target, true);
    }

    private static function label(string $type): string
    {
        $label = (string) (Registry::instance()->raw()[$type]['label'] ?? '');
        return $label !== '' ? $label : ucfirst($type);
    }

    private static function rule(Manifest $manifest): ?string
    {
        foreach ($manifest->unique as $name => $rule) {
            if ($rule['fields'] === ['wpId']) {
                return (string) $name;
            }
        }
        return null;
    }

    public static function entry(string $type, int $wpId): ?array
    {
        $key = $type . ':' . $wpId;
        if (array_key_exists($key, self::$memo)) {
            return self::$memo[$key];
        }
        $rule = self::rule(Registry::instance()->get($type));
        if ($rule === null) {
            return null;
        }
        try {
            return self::$memo[$key] = Store::instance()->getBy($type, $rule, ['wpId' => $wpId]);
        } catch (Failure) {
            return self::$memo[$key] = null;
        }
    }

    public static function forObject(string $target, int $wpId): array
    {
        $out = [];
        foreach (self::typesFor($target) as $type) {
            $entry = self::entry($type, $wpId);
            if ($entry !== null) {
                $out[$type] = $entry;
            }
        }
        return $out;
    }

    public static function save(string $type, int $wpId, array $data): void
    {
        $existing = self::entry($type, $wpId);
        $data['wpId'] = $wpId;
        try {
            if ($existing !== null) {
                Store::instance()->put($type, $existing['id'], $data, (int) $existing['rev'], false, Access::actor(), null, null, true);
            } else {
                Store::instance()->put($type, null, $data, null, null, Access::actor(), 'attach:' . $type . ':' . $wpId);
            }
        } catch (Failure $failure) {
            if (is_admin()) {
                set_transient('morphic_attach_error_' . get_current_user_id(), $failure->getMessage(), 60);
            }
        } finally {
            unset(self::$memo[$type . ':' . $wpId]);
        }
    }

    public static function remove(string $target, int $wpId): void
    {
        foreach (self::typesFor($target) as $type) {
            $existing = self::entry($type, $wpId);
            if ($existing === null) {
                continue;
            }
            try {
                Store::instance()->delete($existing['id'], (int) $existing['rev'], Access::actor(), null);
            } catch (Failure $failure) {
                set_transient('morphic_attach_error_' . get_current_user_id(), $failure->getMessage(), 60);
            } finally {
                unset(self::$memo[$type . ':' . $wpId]);
            }
        }
    }

    public static function register(): void
    {
        add_action('add_meta_boxes', function (string $postType): void {
            foreach (self::typesFor($postType) as $type) {
                add_meta_box('morphic-' . $type, self::label($type), [self::class, 'box'], $postType, 'normal', 'high', ['type' => $type, 'target' => $postType]);
            }
        }, 10, 1);

        add_action('save_post', function (int $postId, \WP_Post $post): void {
            if (wp_is_post_revision($postId) || (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) || !current_user_can('edit_post', $postId)) {
                return;
            }
            self::fromRequest($post->post_type, $postId);
        }, 10, 2);

        add_action('show_user_profile', [self::class, 'userBox']);
        add_action('edit_user_profile', [self::class, 'userBox']);
        add_action('personal_options_update', function (int $id): void {
            if (current_user_can('edit_user', $id)) {
                self::fromRequest('user', $id);
            }
        });
        add_action('edit_user_profile_update', function (int $id): void {
            if (current_user_can('edit_user', $id)) {
                self::fromRequest('user', $id);
            }
        });

        add_action('init', function (): void {
            $taxonomies = [];
            foreach (self::models() as $target) {
                if (str_starts_with($target, 'term:')) {
                    $taxonomies[substr($target, 5)] = true;
                }
            }
            foreach (array_keys($taxonomies) as $tax) {
                $tax = (string) $tax;
                add_action($tax . '_edit_form_fields', fn ($term) => self::termBox($term, $tax));
                add_action('edited_' . $tax, function (int $termId) use ($tax): void {
                    if (current_user_can('manage_categories')) {
                        self::fromRequest('term:' . $tax, $termId);
                    }
                });
            }
        }, 20);

        add_action('before_delete_post', function (int $id, \WP_Post $post): void {
            self::remove($post->post_type, $id);
        }, 10, 2);
        add_action('deleted_user', fn (int $id) => self::remove('user', $id));
        add_action('delete_term', fn (int $termId, int $tt, string $tax) => self::remove('term:' . $tax, $termId), 10, 3);

        add_action('admin_notices', function (): void {
            $msg = get_transient('morphic_attach_error_' . get_current_user_id());
            if (is_string($msg) && $msg !== '') {
                delete_transient('morphic_attach_error_' . get_current_user_id());
                /* translators: %s: error message */
                echo '<div class="notice notice-error"><p>' . esc_html(sprintf(__('Morphic fields were not saved: %s', 'morphic'), $msg)) . '</p></div>';
            }
        });

        add_action('admin_enqueue_scripts', function (string $hook): void {
            if (in_array($hook, ['post.php', 'post-new.php', 'profile.php', 'user-edit.php', 'term.php', 'edit-tags.php'], true) && self::models() !== []) {
                wp_enqueue_media();
            }
        });
    }

    private static function fromRequest(string $target, int $wpId): void
    {
        if (!isset($_POST['morphic_attach'], $_POST['morphic_attach_nonce']) || !is_array($_POST['morphic_attach'])) {
            return;
        }
        if (!wp_verify_nonce(sanitize_text_field(wp_unslash((string) $_POST['morphic_attach_nonce'])), 'morphic_attach')) {
            return;
        }
        $models = self::models();
        $posted = (array) wp_unslash($_POST['morphic_attach']); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- each JSON value is decoded and sanitized per field in clean().
        foreach ($posted as $type => $json) {
            $type = sanitize_key((string) $type);
            $json = is_string($json) ? $json : '';
            if (($models[$type] ?? null) !== $target || $json === '') {
                continue;
            }
            $data = json_decode($json, true);
            if (is_array($data)) {
                self::save($type, $wpId, self::clean(Registry::instance()->get($type)->fields, $data));
            }
        }
    }

    private static function clean(array $fields, array $data): array
    {
        $out = [];
        foreach ($fields as $name => $field) {
            if (array_key_exists($name, $data) && empty($field['secret'])) {
                $out[$name] = self::sanitize($field, $data[$name], $name);
            }
        }
        return $out;
    }

    private static function sanitize(array $field, $value, string $name)
    {
        if ($value === null) {
            return null;
        }
        $kind = (string) ($field['kind'] ?? '');
        if ($kind === 'list') {
            $element = ['kind' => $field['of'] ?? ''] + array_intersect_key($field, array_flip(['fields', 'format']));
            return is_array($value) ? array_map(static fn ($item) => self::sanitize($element, $item, $name), array_values($value)) : $value;
        }
        if ($kind === 'object') {
            return is_array($value) ? self::clean(is_array($field['fields'] ?? null) ? $field['fields'] : [], $value) : $value;
        }
        if ($kind === 'component') {
            return is_array($value) ? self::clean(Registry::instance()->get((string) $field['component'], 'component')->fields, $value) : $value;
        }
        if ($kind === 'dynamic') {
            if (!is_array($value)) {
                return $value;
            }
            $out = [];
            foreach (array_values($value) as $item) {
                $name = is_array($item) ? sanitize_key((string) ($item['__component'] ?? '')) : '';
                $out[] = in_array($name, (array) ($field['components'] ?? []), true) ? ['__component' => $name] + self::clean(Registry::instance()->get($name, 'component')->fields, $item) : [];
            }
            return $out;
        }
        if ($kind === 'json') {
            return self::scrub($value);
        }
        if (!is_string($value)) {
            return is_scalar($value) ? $value : null;
        }
        $format = (string) ($field['format'] ?? '');
        if ($kind === 'richtext') {
            return wp_kses_post($value);
        }
        if ($kind === 'text' && ($format === 'url' || $format === 'embed')) {
            return esc_url_raw($value);
        }
        if ($kind === 'text' && $format === 'email') {
            $email = sanitize_email($value);
            if ($email === '' && $value !== '') {
                /* translators: %s: field name */
                throw Failure::invalid($name, 'email', sprintf(__('%s needs a valid email address, for example name@example.com', 'morphic'), $name));
            }
            return $email;
        }
        return sanitize_textarea_field($value);
    }

    private static function scrub($value)
    {
        if (is_array($value)) {
            $out = [];
            foreach ($value as $key => $item) {
                $out[is_int($key) ? $key : sanitize_text_field((string) $key)] = self::scrub($item);
            }
            return $out;
        }
        return is_string($value) ? sanitize_textarea_field($value) : $value;
    }

    public static function box(\WP_Post $post, array $box): void
    {
        self::render($box['args']['type'], (int) $post->ID);
    }

    public static function userBox(\WP_User $user): void
    {
        foreach (self::typesFor('user') as $type) {
            echo '<h2>' . esc_html(self::label($type)) . '</h2>';
            self::render($type, (int) $user->ID);
        }
    }

    public static function termBox($term, string $tax): void
    {
        foreach (self::typesFor('term:' . $tax) as $type) {
            echo '<tr class="form-field"><th>' . esc_html(self::label($type)) . '</th><td>';
            self::render($type, (int) $term->term_id);
            echo '</td></tr>';
        }
    }

    private static function render(string $type, int $wpId): void
    {
        $entry = self::entry($type, $wpId);
        $model = Registry::instance()->get($type);
        static $noncePrinted = false;
        static $assetsEnqueued = false;
        if (!$noncePrinted) {
            $noncePrinted = true;
            wp_nonce_field('morphic_attach', 'morphic_attach_nonce');
        }
        echo '<div class="morphic-attach" data-type="' . esc_attr($type) . '" data-model="' . esc_attr((string) wp_json_encode($model->raw)) . '" data-entry="' . esc_attr((string) wp_json_encode($entry)) . '"></div>';
        echo '<input type="hidden" name="morphic_attach[' . esc_attr($type) . ']" value="' . esc_attr((string) wp_json_encode($entry['data'] ?? new \stdClass())) . '">';
        if (!$assetsEnqueued) {
            $assetsEnqueued = true;
            $dir = dirname(MORPHIC_FILE) . '/assets/';
            $base = plugins_url('assets/', MORPHIC_FILE);
            $imports = [];
            foreach (array_merge(glob($dir . 'app/*.js') ?: [], [$dir . 'attach.js']) as $file) {
                $imports[$base . substr($file, strlen($dir))] = $base . substr($file, strlen($dir)) . '?ver=' . filemtime($file);
            }
            $config = ['root' => esc_url_raw(rest_url(Rest::NS . '/')), 'nonce' => wp_create_nonce('wp_rest'), 'assets' => $base];
            wp_enqueue_style('morphic-app', $base . 'app/app.css', [], (string) filemtime($dir . 'app/app.css'));
            wp_print_inline_script_tag('window.MORPHIC=window.MORPHIC||' . wp_json_encode($config) . ';');
            wp_print_inline_script_tag((string) wp_json_encode(['imports' => $imports], JSON_UNESCAPED_SLASHES), ['type' => 'importmap']);
            wp_print_script_tag(['type' => 'module', 'src' => $imports[$base . 'attach.js']]);
        }
    }

    public static function routes(): void
    {
        Rest::route('/attached/(?P<target>[a-z0-9_:-]+)/(?P<id>\d+)', 'GET', function (\WP_REST_Request $request): array {
            $target = (string) $request['target'];
            $id = (int) $request['id'];
            if ($target === 'user' ? !get_userdata($id) : (str_starts_with($target, 'term:') ? !get_term($id) : !get_post($id))) {
                throw Failure::notFound($target . ' ' . $id);
            }
            $allowed = $target === 'user' ? current_user_can('edit_user', $id) : (str_starts_with($target, 'term:') ? current_user_can('edit_term', $id) : current_user_can('edit_post', $id));
            if (!$allowed) {
                throw new Failure('forbidden', __('you may not see the fields attached to this item', 'morphic'));
            }
            return ['items' => self::forObject($target, $id)];
        });
    }
}
