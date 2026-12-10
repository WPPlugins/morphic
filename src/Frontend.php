<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Frontend
{
    private static array $stack = [];

    private static int $listCount = 0;

    public static function register(): void
    {
        add_action('init', fn () => [
            add_shortcode('morphic_list', [self::class, 'listShortcode']),
            add_shortcode('morphic_entry', [self::class, 'entryShortcode']),
            add_shortcode('morphic_field', [self::class, 'fieldShortcode']),
        ]);
        add_action('wp_enqueue_scripts', fn () => wp_register_style(
            'morphic-front',
            plugins_url('assets/front.css', MORPHIC_FILE),
            [],
            (string) filemtime(dirname(MORPHIC_FILE) . '/assets/front.css')
        ));
    }

    public static function api(): Api
    {
        $api = new Api(
            static fn ($manifest, string $action): bool => in_array($action, ['update', 'full'], true) && !(isset($_GET['preview']) && current_user_can('edit_posts')) ? false : Access::can($manifest, $action), // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only preview flag, gated by current_user_can().
            true
        );
        if (get_query_var('morphic_lang') !== '' && get_query_var('morphic_lang') !== null) {
            $api->language(sanitize_key((string) get_query_var('morphic_lang')));
        } elseif (isset($_GET['lang'])) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only language choice for public pages.
            $api->language(sanitize_key(wp_unslash($_GET['lang']))); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only language choice for public pages.
        } elseif (function_exists('pll_current_language')) {
            $api->language((string) pll_current_language('slug'));
        } elseif (defined('ICL_LANGUAGE_CODE')) {
            $api->language((string) ICL_LANGUAGE_CODE);
        }

        return $api;
    }

    public static function title(?array $entry): string
    {
        if ($entry === null) {
            return '';
        }
        $titleField = self::titleField(Registry::instance()->get($entry['type']));
        if ($titleField === null) {
            return __('Untitled', 'morphic');
        }
        $value = $entry['data'][$titleField] ?? null;

        return is_scalar($value) && (string) $value !== '' ? (string) $value : __('Untitled', 'morphic');
    }

    private static function allowedHtml(): array
    {
        return wp_kses_allowed_html('post') + ['iframe' => ['src' => true, 'width' => true, 'height' => true, 'title' => true, 'frameborder' => true, 'allow' => true, 'allowfullscreen' => true, 'loading' => true, 'referrerpolicy' => true]];
    }

    public static function value(Manifest $m, string $name, $value): string
    {
        return self::valueOf($m->fields[$name] ?? [], $value);
    }

    public static function valueOf(array $def, $value): string
    {
        if ($value === null || $value === '' || $value === []) {
            return '';
        }
        if (!empty($def['secret']) || !empty($def['hidden'])) {
            return '';
        }

        $kind = $def['kind'] ?? '';
        $format = (string) ($def['format'] ?? '');
        if ($kind === 'text' && $format === 'url') {
            return '<a href="' . esc_url($value) . '">' . esc_html($value) . '</a>';
        }
        if ($kind === 'text' && $format === 'embed') {
            return wp_kses((string) (wp_oembed_get((string) $value) ?: '<a href="' . esc_url($value) . '">' . esc_html($value) . '</a>'), self::allowedHtml());
        }
        if ($kind === 'text' && $format === 'color') {
            return '<span class="morphic-color" style="display:inline-block;width:1em;height:1em;border-radius:3px;vertical-align:middle;background:' . esc_attr($value) . '"></span> ' . esc_html($value);
        }
        if ($kind === 'time' && $format === 'date') {
            return esc_html(date_i18n(get_option('date_format'), intdiv((int) $value, 1000)));
        }
        if ($kind === 'wp') {
            return self::wpLinks($def, $value);
        }

        return match ($kind) {
            'richtext' => wp_kses_post($value),
            'time' => esc_html(date_i18n(
                get_option('date_format') . ' ' . get_option('time_format'),
                intdiv((int) $value, 1000)
            )),
            'bool' => esc_html($value ? __('Yes', 'morphic') : __('No', 'morphic')),
            'media' => wp_get_attachment_image((int) $value, 'large') ?: '',
            'list' => self::listOf($def, (array) $value),
            'object' => self::block((array) ($def['fields'] ?? []), (array) $value, 'object'),
            'component' => self::component((string) ($def['component'] ?? ''), (array) $value),
            'dynamic' => implode('', array_map(static fn ($item): string => is_array($item) ? self::component((string) ($item['__component'] ?? ''), $item) : '', (array) $value)),
            'json' => '<pre class="morphic-json">'
                . esc_html(wp_json_encode($value, JSON_PRETTY_PRINT))
                . '</pre>',
            'number' => esc_html(number_format_i18n(
                (float) $value,
                floor((float) $value) == (float) $value ? 0 : 2
            )),
            default => esc_html((string) $value),
        };
    }

    private static function listOf(array $def, array $items): string
    {
        $element = ['kind' => (string) ($def['of'] ?? 'text')] + array_intersect_key($def, array_flip(['fields', 'component', 'components', 'format', 'values']));
        if (in_array($element['kind'], ['object', 'component', 'dynamic', 'richtext', 'media'], true)) {
            return implode('', array_map(static fn ($item): string => self::valueOf($element, $item), $items));
        }
        return implode(', ', array_filter(array_map(static fn ($item): string => self::valueOf($element, $item), $items), static fn (string $s): bool => $s !== ''));
    }

    private static function component(string $name, array $data): string
    {
        $registry = Registry::instance();
        if ($name === '' || !$registry->has($name, 'component')) {
            return '';
        }
        return self::block($registry->get($name, 'component')->fields, $data, $name);
    }

    private static function block(array $fields, array $data, string $name): string
    {
        $quote = null;
        $cite = null;
        foreach (['quote', 'text', 'body'] as $key) {
            if ($quote === null && isset($fields[$key]) && empty($fields[$key]['secret']) && empty($fields[$key]['hidden']) && is_string($data[$key] ?? null)) {
                $quote = $key;
            }
        }
        foreach (['by', 'author', 'cite', 'source'] as $key) {
            if ($cite === null && isset($fields[$key]) && empty($fields[$key]['secret']) && empty($fields[$key]['hidden']) && is_string($data[$key] ?? null)) {
                $cite = $key;
            }
        }
        if ($quote !== null && count(array_filter($data, static fn ($v, $k) => $k !== '__component' && $v !== null && $v !== '', ARRAY_FILTER_USE_BOTH)) <= 2 && (str_contains($name, 'quote') || $cite !== null)) {
            return '<blockquote class="wp-block-quote morphic-block morphic-block-' . esc_attr($name) . '"><p>' . esc_html($data[$quote]) . '</p>'
                . ($cite !== null ? '<cite>' . esc_html($data[$cite]) . '</cite>' : '') . '</blockquote>';
        }
        $html = '';
        foreach ($fields as $key => $def) {
            $value = self::valueOf(is_array($def) ? $def : [], $data[$key] ?? null);
            if ($value === '') {
                continue;
            }
            $html .= ($def['kind'] ?? '') === 'richtext'
                ? '<div class="morphic-body">' . $value . '</div>'
                : '<div class="morphic-field"><span class="morphic-label">' . esc_html((string) (($def['label'] ?? '') !== '' ? $def['label'] : ucfirst((string) $key))) . '</span> <span class="morphic-value">' . $value . '</span></div>';
        }
        return $html === '' ? '' : '<div class="morphic-block morphic-block-' . esc_attr($name) . '">' . $html . '</div>';
    }

    private static function wpLinks(array $def, $value): string
    {
        $target = (string) ($def['target'] ?? 'post');
        $links = [];
        foreach (is_array($value) ? $value : [$value] as $id) {
            $id = (int) $id;
            if ($target === 'user') {
                $user = get_userdata($id);
                if ($user) {
                    $links[] = esc_html($user->display_name);
                }
                continue;
            }
            if ($target === 'term' || str_starts_with($target, 'term:')) {
                $term = get_term($id);
                if ($term instanceof \WP_Term) {
                    $links[] = '<a href="' . esc_url((string) get_term_link($term)) . '">' . esc_html($term->name) . '</a>';
                }
                continue;
            }
            if (get_post($id) && (get_post_status($id) === 'publish' && !post_password_required($id) || current_user_can('read_post', $id))) {
                $links[] = '<a href="' . esc_url((string) get_permalink($id)) . '">' . esc_html((string) get_the_title($id)) . '</a>';
            }
        }

        return implode(', ', $links);
    }

    public static function entry(?array $entry, ?array $fields = null): string
    {
        if ($entry === null) {
            return '';
        }
        wp_enqueue_style('morphic-front');
        $m = Registry::instance()->get($entry['type']);
        $titleField = self::titleField($m);
        $html = '';
        foreach ($fields ?? array_keys($m->fields) as $name) {
            if ($name === $titleField || !isset($m->fields[$name])) {
                continue;
            }
            $value = self::value($m, $name, $entry['data'][$name] ?? null);
            if ($value === '') {
                continue;
            }
            $html .= '<div class="morphic-field morphic-field-' . esc_attr($name) . '">'
                . '<span class="morphic-label">' . esc_html(self::label($m, $name)) . '</span>'
                . '<div class="morphic-value">' . $value . '</div>'
                . '</div>';
        }

        return '<div class="morphic-fields">' . $html . '</div>';
    }

    public static function cards(array $items, ?array $fields = null, string $layout = 'cards'): string
    {
        wp_enqueue_style('morphic-front');
        if ($items === []) {
            return '<p class="morphic-empty">' . esc_html__('Nothing here yet.', 'morphic') . '</p>';
        }

        return match ($layout) {
            'list' => self::listLayout($items),
            'table' => self::tableLayout($items, $fields),
            default => self::cardLayout($items, $fields),
        };
    }

    public static function listShortcode($atts): string
    {
        $atts = shortcode_atts(
            ['model' => '', 'where' => '', 'order' => '', 'limit' => '', 'layout' => 'cards', 'fields' => '', 'lang' => ''],
            $atts
        );
        $model = (string) $atts['model'];
        if ($model === '' || !Registry::instance()->has($model)) {
            return '';
        }
        self::$listCount++;
        $pageArg = self::$listCount === 1 ? 'mx_page' : 'mx_page_' . self::$listCount;
        $number = max(1, absint(wp_unslash($_GET[$pageArg] ?? 1)));
        $size = Paging::size($model, $atts['limit'] !== '' ? $atts['limit'] : null, 'shortcode');
        $where = self::parseWhere((string) $atts['where']);
        $order = (string) $atts['order'];
        $lang = $atts['lang'] !== '' ? ['lang' => $atts['lang']] : [];
        try {
            if ($where === [] && in_array($order, ['', '-created'], true)) {
                $page = self::walk(
                    fn ($cursor) => self::api()->items($model, ['limit' => $size, 'reverse' => 1, 'cursor' => $cursor] + $lang),
                    $number
                );
            } else {
                $plan = Query::plan(
                    Registry::instance()->get($model),
                    $where,
                    $order !== '' ? $order : null
                );
                if ($plan === null) {
                    return current_user_can('manage_options')
                        ? '<p class="morphic-error">' . esc_html(sprintf(
                            /* translators: 1: model name, 2: comma-separated list of field names */
                            __('No filter of %1$s matches this list. Turn on "Filter by this field" for: %2$s', 'morphic'),
                            $model,
                            implode(', ', $where === [] ? [$order] : array_keys($where))
                        )) . '</p>'
                        : '';
                }
                $q = ['eq' => $plan['eq'], 'limit' => $size, 'reverse' => ($plan['reverse'] || $order === '') ? 1 : 0]
                    + $plan['range']
                    + $lang;
                $page = self::walk(
                    fn ($cursor) => self::api()->find($model, $plan['index'], $q + ['cursor' => $cursor]),
                    $number
                );
            }
        } catch (Failure $e) {
            return self::failure($e);
        }

        return self::cards($page['items'], self::fieldList((string) $atts['fields']), (string) $atts['layout'])
            . self::pager($number, $page['next'] !== null, $pageArg);
    }

    private static function walk(callable $fetch, int $number): array
    {
        $cursor = null;
        $page = ['items' => [], 'next' => null];
        for ($i = 1; $i <= $number && $number <= 200; $i++) {
            $page = $fetch($cursor);
            $cursor = $page['next'];
            if ($cursor === null && $i < $number) {
                return ['items' => [], 'next' => null];
            }
        }

        return $page;
    }

    private static function pager(int $number, bool $hasNext, string $pageArg): string
    {
        if ($number === 1 && !$hasNext) {
            return '';
        }
        $links = '';
        if ($number > 1) {
            $links .= '<a class="morphic-pager-prev" rel="prev" href="' . esc_url(add_query_arg($pageArg, $number - 1))
                . '">' . esc_html__('Previous', 'morphic') . '</a>';
        }
        /* translators: %d: page number */
        $links .= '<span class="morphic-pager-current" aria-current="page">' . esc_html(sprintf(__('Page %d', 'morphic'), $number)) . '</span>';
        if ($hasNext) {
            $links .= '<a class="morphic-pager-next" rel="next" href="' . esc_url(add_query_arg($pageArg, $number + 1))
                . '">' . esc_html__('Next', 'morphic') . '</a>';
        }

        return '<nav class="morphic-pager" aria-label="' . esc_attr__('Pages', 'morphic') . '">' . $links . '</nav>';
    }

    public static function entryShortcode($atts, $content = null): string
    {
        $atts = shortcode_atts(
            ['id' => '', 'model' => '', 'slug' => '', 'unique' => 'slug', 'fields' => '', 'lang' => ''],
            $atts
        );
        $model = (string) $atts['model'];
        if ($model === '' || !Registry::instance()->has($model)) {
            return '';
        }
        try {
            $entry = self::resolveEntry($model, $atts);
        } catch (Failure $e) {
            return self::failure($e);
        }
        if ($entry === null) {
            return '';
        }
        if ((string) $content !== '') {
            self::$stack[] = $entry;
            try {
                return wp_kses(do_shortcode((string) $content), self::allowedHtml());
            } finally {
                array_pop(self::$stack);
            }
        }

        return '<div class="morphic-entry"><h2>' . esc_html(self::title($entry)) . '</h2>'
            . self::entry($entry, self::fieldList((string) $atts['fields'])) . '</div>';
    }

    public static function fieldShortcode($atts): string
    {
        $atts = shortcode_atts(['name' => '', 'id' => '', 'model' => ''], $atts);
        try {
            $entry = self::$stack === [] ? null : (PHP_VERSION_ID >= 80500 ? array_last(self::$stack) : self::$stack[array_key_last(self::$stack)]);
            $entry ??= Pages::current();
            if ($entry === null && (string) $atts['model'] !== '' && (string) $atts['id'] !== '') {
                $entry = self::api()->item((string) $atts['model'], (string) $atts['id'], []);
            }
        } catch (Failure $e) {
            return self::failure($e);
        }
        if ($entry === null) {
            return '';
        }
        $name = (string) $atts['name'];
        $m = Registry::instance()->get($entry['type']);
        if ($name === 'title' && !isset($m->fields['title'])) {
            return esc_html(self::title($entry));
        }
        if ($name === 'url') {
            return esc_url(Pages::url($entry) ?? '');
        }

        if (!isset($m->fields[$name])) {
            return '';
        }
        return self::value($m, $name, $entry['data'][$name] ?? null);
    }

    public static function titleFieldOf(Manifest $m): ?string
    {
        return self::titleField($m);
    }

    public static function content(?array $entry): string
    {
        if ($entry === null) {
            return '';
        }
        $m = Registry::instance()->get($entry['type']);
        $roles = Theme::roles($m);
        $chosen = $m->raw['pages']['fields'] ?? null;
        $chosen = is_array($chosen) && $chosen !== [] ? array_values(array_filter($chosen, 'is_string')) : null;
        $skip = array_filter([$roles['title'], $roles['slug'], $roles['status'], $roles['excerpt'], $roles['image'], $roles['date'], $roles['author'], $roles['seo'], 'wpId']);
        $body = '';
        $blocks = '';
        $rows = '';
        foreach ($chosen ?? array_keys($m->fields) as $name) {
            $def = $m->fields[$name] ?? null;
            if ($def === null || !empty($def['secret']) || ($chosen === null && (!empty($def['hidden']) || in_array($name, $skip, true)))) {
                continue;
            }
            $value = self::value($m, $name, $entry['data'][$name] ?? null);
            if ($value === '') {
                continue;
            }
            $kind = ($def['kind'] ?? '') === 'list' ? (string) ($def['of'] ?? '') : (string) ($def['kind'] ?? '');
            if ($kind === 'richtext') {
                $body .= '<div class="morphic-body morphic-field-' . esc_attr($name) . '">' . $value . '</div>';
            } elseif (in_array($kind, ['dynamic', 'component', 'object'], true)) {
                $blocks .= '<div class="morphic-blocks morphic-field-' . esc_attr($name) . '">' . $value . '</div>';
            } else {
                $rows .= '<div class="morphic-field morphic-field-' . esc_attr($name) . '"><dt class="morphic-label">' . esc_html(self::label($m, $name)) . '</dt><dd class="morphic-value">' . $value . '</dd></div>';
            }
        }
        $html = $body . $blocks . ($rows !== '' ? '<dl class="morphic-fields">' . $rows . '</dl>' : '');
        if ($html !== '') {
            wp_enqueue_style('morphic-front');
        }
        return $html;
    }

    private static function titleField(Manifest $m): ?string
    {
        $display = $m->raw['display'] ?? null;
        if (is_string($display) && isset($m->fields[$display])) {
            return $display;
        }
        foreach ($m->fields as $name => $def) {
            if (in_array($def['kind'] ?? '', ['text', 'enum'], true) && empty($def['secret']) && empty($def['hidden'])) {
                return (string) $name;
            }
        }

        return null;
    }

    private static function label(Manifest $m, string $name): string
    {
        $label = (string) ($m->fields[$name]['label'] ?? '');

        return $label !== '' ? $label : ucfirst($name);
    }

    private static function link(array $entry, string $text): string
    {
        $url = Pages::url($entry);

        return $url === null ? esc_html($text) : '<a href="' . esc_url($url) . '">' . esc_html($text) . '</a>';
    }

    private static function listLayout(array $items): string
    {
        $out = '';
        foreach ($items as $entry) {
            $out .= '<li>' . self::link($entry, self::title($entry)) . '</li>';
        }

        return '<ul class="morphic-list">' . $out . '</ul>';
    }

    private static function tableLayout(array $items, ?array $fields): string
    {
        $first = Registry::instance()->get($items[0]['type']);
        $titleField = self::titleField($first);
        $names = array_values(array_filter(
            $fields ?? array_keys($first->fields),
            fn ($name) => $name !== $titleField && isset($first->fields[$name])
        ));
        $head = '<th>' . esc_html($titleField === null ? __('Title', 'morphic') :self::label($first, $titleField)) . '</th>';
        foreach ($names as $name) {
            $head .= '<th>' . esc_html(self::label($first, $name)) . '</th>';
        }
        $rows = '';
        foreach ($items as $entry) {
            $manifest = Registry::instance()->get($entry['type']);
            $row = '<td>' . self::link($entry, self::title($entry)) . '</td>';
            foreach ($names as $name) {
                $row .= '<td>' . self::value($manifest, $name, $entry['data'][$name] ?? null) . '</td>';
            }
            $rows .= '<tr>' . $row . '</tr>';
        }

        return '<table class="morphic-table"><thead><tr>' . $head . '</tr></thead><tbody>' . $rows
            . '</tbody></table>';
    }

    private static function cardLayout(array $items, ?array $fields): string
    {
        $out = '';
        foreach ($items as $entry) {
            $cardFields = $fields ?? array_slice(
                array_keys(Registry::instance()->get($entry['type'])->fields),
                0,
                3
            );
            $out .= '<article class="morphic-card"><h3 class="morphic-card-title">'
                . self::link($entry, self::title($entry))
                . '</h3>' . self::entry($entry, $cardFields) . '</article>';
        }

        return '<div class="morphic-cards">' . $out . '</div>';
    }

    private static function parseWhere(string $where): array
    {
        $ops = ['>=' => 'gte', '<=' => 'lte', '>' => 'gt', '<' => 'lt', ':' => 'eq'];
        $out = [];
        foreach (array_filter(array_map('trim', explode(',', $where))) as $term) {
            if (preg_match('/^([^:<>]+)(>=|<=|>|<|:)(.*)$/', $term, $matches) !== 1) {
                continue;
            }
            $field = trim($matches[1]);
            if ($matches[2] === ':') {
                $out[$field] = trim($matches[3]);
                continue;
            }
            $out[$field] = (isset($out[$field]) && is_array($out[$field]) ? $out[$field] : []) + [$ops[$matches[2]] => trim($matches[3])];
        }

        return $out;
    }

    private static function fieldList(string $fields): ?array
    {
        $list = array_values(array_filter(array_map('trim', explode(',', $fields))));

        return $list === [] ? null : $list;
    }

    private static function resolveEntry(string $model, array $atts): ?array
    {
        if ($atts['id'] !== '') {
            return self::api()->item($model, (string) $atts['id'], $atts['lang'] !== '' ? ['lang' => $atts['lang']] : []);
        }
        if ($atts['slug'] !== '') {
            $unique = (string) $atts['unique'];

            return self::api()->by($model, $unique, [$unique => (string) $atts['slug']]);
        }

        return null;
    }

    private static function failure(Failure $e): string
    {
        return current_user_can('manage_options')
            ? '<p class="morphic-error">' . esc_html($e->getMessage()) . '</p>'
            : '';
    }
}
