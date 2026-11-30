<?php

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('morphic_values_for')) {
    function morphic_values_for($postId = false): array
    {
        if ($postId === false || $postId === null || $postId === 0) {
            $postId = get_the_ID();
        }

        if ($postId instanceof \WP_Post) {
            $postId = $postId->ID;
        } elseif ($postId instanceof \WP_User) {
            $postId = 'user_' . $postId->ID;
        } elseif ($postId instanceof \WP_Term) {
            $postId = 'term_' . $postId->term_id;
        }

        $merge = static fn(array $entries): array => array_merge(
            [],
            ...array_map(static fn(array $entry): array => $entry['data'] ?? [], array_values($entries))
        );

        $values = [];

        if (in_array($postId, ['option', 'options'], true)) {
            $raws = \Morphic\Registry::instance()->raw();
            $type = null;
            foreach ($raws as $name => $raw) {
                if (!empty($raw['single']) && !empty($raw['options'])) {
                    $type = (string) $name;
                    break;
                }
            }
            if ($type === null) {
                foreach ($raws as $name => $raw) {
                    if (!empty($raw['single'])) {
                        $type = (string) $name;
                        break;
                    }
                }
            }
            $entry = $type === null ? null : \Morphic\Singles::entry($type);
            $values = $entry['data'] ?? [];
        } elseif (is_string($postId) && preg_match('/^user_(\d+)$/', $postId, $matches)) {
            $values = $merge(\Morphic\Attach::forObject('user', (int) $matches[1]));
        } elseif (is_string($postId) && preg_match('/^term_(\d+)$/', $postId, $matches)) {
            $term = get_term((int) $matches[1]);
            if ($term instanceof \WP_Term) {
                $values = $merge(\Morphic\Attach::forObject('term:' . $term->taxonomy, $term->term_id));
            }
        } else {
            $id = (int) $postId;
            $entry = \Morphic\Bridge::entryOf($id);
            $values = $entry !== null
                ? ($entry['data'] ?? [])
                : $merge(\Morphic\Attach::forObject(get_post_type($id) ?: 'post', $id));
        }

        unset($values['wpId'], $values['_i18n']);

        return $values;
    }
}
