<?php

// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Schema
{
    public const VERSION = 1;

    public static function table(string $name): string
    {
        global $wpdb;
        return $wpdb->prefix . 'morphic_' . $name;
    }

    public static function install(): void
    {
        global $wpdb;
        $charset = $wpdb->get_charset_collate();
        $id = 'CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin';
        $name = 'VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin';
        $tail = "ENGINE=InnoDB ROW_FORMAT=DYNAMIC $charset";
        $t = [];
        foreach (['type', 'node', 'edge', 'idx', 'uniq', 'seq', 'op', 'text', 'meta'] as $table) {
            $t[$table] = self::table($table);
        }
        $statements = [
            "CREATE TABLE IF NOT EXISTS {$t['type']} (
                type $name NOT NULL,
                v INT UNSIGNED NOT NULL,
                manifest LONGTEXT NOT NULL,
                created BIGINT NOT NULL,
                PRIMARY KEY (type, v)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['node']} (
                id $id NOT NULL,
                type $name NOT NULL,
                v INT UNSIGNED NOT NULL,
                root $id NOT NULL,
                parent $id NULL,
                rev INT UNSIGNED NOT NULL,
                created BIGINT NOT NULL,
                updated BIGINT NOT NULL,
                actor VARCHAR(64) NULL,
                deleted BIGINT NULL,
                data LONGTEXT NOT NULL,
                PRIMARY KEY (id),
                KEY node_type (type, deleted, id),
                KEY node_parent (parent, type, deleted, id),
                KEY node_root (root)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['edge']} (
                src $id NOT NULL,
                rel $name NOT NULL,
                dst $id NOT NULL,
                rnk VARBINARY(191) NOT NULL DEFAULT '',
                rev INT UNSIGNED NOT NULL,
                created BIGINT NOT NULL,
                updated BIGINT NOT NULL,
                actor VARCHAR(64) NULL,
                deleted BIGINT NULL,
                data LONGTEXT NULL,
                PRIMARY KEY (src, rel, dst),
                KEY edge_out (src, rel, deleted, rnk, dst),
                KEY edge_in (dst, rel, deleted, src)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['idx']} (
                type $name NOT NULL,
                name $name NOT NULL,
                k VARBINARY(1100) NOT NULL,
                id $id NOT NULL,
                PRIMARY KEY (type, name, k, id),
                KEY idx_id (id)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['uniq']} (
                type $name NOT NULL,
                name $name NOT NULL,
                within VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
                value VARBINARY(1100) NOT NULL,
                id $id NOT NULL,
                PRIMARY KEY (type, name, within, value),
                KEY uniq_id (id)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['seq']} (
                name $name NOT NULL,
                next BIGINT UNSIGNED NOT NULL,
                PRIMARY KEY (name)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['op']} (
                seq BIGINT UNSIGNED NOT NULL,
                actor VARCHAR(64) NULL,
                at BIGINT NOT NULL,
                kind $name NOT NULL,
                subject VARCHAR(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
                request VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
                payload LONGTEXT NOT NULL,
                PRIMARY KEY (seq),
                KEY op_subject (subject, seq),
                UNIQUE KEY op_request (request)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['text']} (
                type $name NOT NULL,
                field $name NOT NULL,
                id $id NOT NULL,
                body LONGTEXT NOT NULL,
                PRIMARY KEY (type, field, id),
                KEY text_id (id),
                FULLTEXT KEY text_body (body)
            ) $tail",
            "CREATE TABLE IF NOT EXISTS {$t['meta']} (
                k VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
                value LONGTEXT NOT NULL,
                PRIMARY KEY (k)
            ) $tail",
            "INSERT IGNORE INTO {$t['seq']} (name, next) VALUES ('op', 0)",
        ];
        foreach ($statements as $sql) {
            if ($wpdb->query($sql) === false) { // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter
                wp_trigger_error(__METHOD__, 'Morphic database error: ' . $wpdb->last_error, E_USER_WARNING);
            throw Failure::unavailable(__('the database could not complete the request; see the server error log', 'morphic'));
            }
        }
        update_option('morphic_schema', self::VERSION, true);
    }
}
