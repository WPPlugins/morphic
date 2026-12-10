<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Webhooks
{
    public const OPTION = 'morphic_webhooks';
    private const CURSOR = 'consumer:webhooks';
    private const RETRY_DELAYS = [30, 60, 120, 300, 900, 1800, 3600];

    public static function all(): array
    {
        $hooks = get_option(self::OPTION, []);
        return is_array($hooks) ? array_values($hooks) : [];
    }

    public static function save(array $hooks): array
    {
        $clean = [];
        $previous = [];
        foreach (self::all() as $old) {
            $previous[(string) ($old['url'] ?? '')] = (string) ($old['secret'] ?? '');
        }
        foreach ($hooks as $i => $hook) {
            $url = (string) ($hook['url'] ?? '');
            if (!wp_http_validate_url($url)) {
                throw Failure::invalid('webhooks.' . $i . '.url', 'format', __('webhook urls are public http or https urls', 'morphic'));
            }
            $clean[] = [
                'url' => $url,
                'secret' => array_key_exists('secret', $hook) ? (string) $hook['secret'] : ($previous[$url] ?? ''),
                'types' => array_values(array_filter(array_map('strval', (array) ($hook['types'] ?? [])))),
                'kinds' => array_values(array_filter(array_map('strval', (array) ($hook['kinds'] ?? [])))),
                'enabled' => !array_key_exists('enabled', $hook) || !empty($hook['enabled']),
            ];
        }
        update_option(self::OPTION, $clean, false);
        $store = Store::instance();
        if ($store->meta(self::CURSOR) === null) {
            $store->setMeta(self::CURSOR, ['seq' => self::head($store), 'error' => null, 'attempts' => 0, 'retryAt' => 0]);
        }
        if ($clean) {
            Builder::kick();
        }
        return $clean;
    }

    private static function head(Store $store): int
    {
        global $wpdb;
        return (int) $wpdb->get_var($wpdb->prepare('SELECT next FROM %i WHERE name = %s', Schema::table('seq'), 'op'));
    }

    public static function status(): array
    {
        $cursor = Store::instance()->meta(self::CURSOR);
        return ['seq' => (int) ($cursor['seq'] ?? 0), 'error' => $cursor['error'] ?? null, 'attempts' => (int) ($cursor['attempts'] ?? 0), 'retryAt' => (int) ($cursor['retryAt'] ?? 0), 'head' => self::head(Store::instance())];
    }

    public static function behind(): bool
    {
        $enabled = fn ($h) => $h['enabled'];
        if (!(PHP_VERSION_ID >= 80400 ? array_any(self::all(), $enabled) : (bool) array_filter(self::all(), $enabled))) {
            return false;
        }
        $status = self::status();
        return $status['seq'] < $status['head'] && ($status['error'] === null || time() >= $status['retryAt']);
    }

    public static function retryAt(): ?int
    {
        $status = self::status();
        return $status['error'] !== null && $status['seq'] < $status['head'] ? $status['retryAt'] : null;
    }

    public static function deliver(Store $store, float $deadline): void
    {
        $hooks = array_values(array_filter(self::all(), fn ($h) => $h['enabled']));
        if (!$hooks) {
            $cursor = $store->meta(self::CURSOR);
            if (($cursor['error'] ?? null) !== null) {
                $store->setMeta(self::CURSOR, ['seq' => (int) $cursor['seq'], 'error' => null, 'attempts' => 0, 'retryAt' => 0]);
            }
            return;
        }
        $cursor = $store->meta(self::CURSOR) ?? ['seq' => self::head($store), 'error' => null, 'attempts' => 0, 'retryAt' => 0];
        if (($cursor['error'] ?? null) !== null && time() < (int) $cursor['retryAt']) {
            return;
        }
        while (microtime(true) < $deadline) {
            $page = $store->ops((int) $cursor['seq'], Builder::opsBatch());
            if (!$page['items']) {
                break;
            }
            foreach ($page['items'] as $op) {
                if (microtime(true) >= $deadline) {
                    break;
                }
                $type =$op['payload']['type'] ?? null;
                if ($type === null && preg_match('/^([a-z]{3})_/', $op['subject'], $m)) {
                    $type = Registry::instance()->typeOfPrefix($m[1]);
                }
                $body = (string) wp_json_encode($op);
                $headers = ['Content-Type' => 'application/json', 'X-Morphic-Seq' => (string) $op['seq']];
                foreach ($hooks as $hook) {
                    if (($hook['types'] && !in_array($type, $hook['types'], true)) || ($hook['kinds'] && !in_array($op['kind'], $hook['kinds'], true))) {
                        continue;
                    }
                    $hookHeaders = $headers;
                    if ($hook['secret'] !== '') {
                        $hookHeaders['X-Morphic-Signature'] = 'sha256=' . hash_hmac('sha256', $body, $hook['secret']);
                    }
                    $response = wp_safe_remote_post($hook['url'], ['body' => $body, 'headers' => $hookHeaders, 'timeout' => 5]);
                    $code = is_wp_error($response) ? 0 : (int) wp_remote_retrieve_response_code($response);
                    do_action('morphic/webhook_delivered', $hook, $op, $code, is_wp_error($response) ? $response->get_error_message() : null);
                    if ($code < 200 || $code >= 300) {
                        /* translators: 1: webhook URL, 2: error message or "HTTP %d" status text, 3: operation sequence number, %d: HTTP status code */
                        $cursor['error'] = sprintf(__('%1$s answered %2$s for op %3$s', 'morphic'), $hook['url'], is_wp_error($response) ? $response->get_error_message() : sprintf(__('HTTP %d', 'morphic'), $code), $op['seq']);
                        $attempts = (int) ($cursor['attempts'] ?? 0) + 1;
                        $cursor['attempts'] = $attempts;
                        $cursor['retryAt'] = time() + self::RETRY_DELAYS[min($attempts, count(self::RETRY_DELAYS)) - 1];
                        $store->setMeta(self::CURSOR, $cursor);
                        return;
                    }
                }
                $cursor = ['seq' => $op['seq'], 'error' => null, 'attempts' => 0, 'retryAt' => 0];
            }
            $store->setMeta(self::CURSOR, $cursor);
        }
    }
}
