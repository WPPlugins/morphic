<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Key
{
    public const END = "\xFF";

    public static function element($value, string $kind, bool $descending = false): string
    {
        if ($value === null) {
            return "\x00";
        }
        switch ($kind) {
            case 'bool':
                $tag = "\x04";
                $body = $value ? "\x01" : "\x00";
                break;
            case 'time':
                $tag = "\x02";
                $body = pack('J', ((int) $value) ^ PHP_INT_MIN);
                break;
            case 'number':
                $tag = "\x03";
                $body = self::float((float) $value);
                break;
            default:
                $tag = "\x01";
                $body = str_replace("\x00", "\x00\xFF", self::text((string) $value)) . "\x00";
        }
        if ($descending) {
            $body = ~$body;
        }
        return $tag . $body;
    }

    public static function tuple(array $elements): string
    {
        $out = '';
        foreach ($elements as [$value, $kind, $descending]) {
            $out .= self::element($value, $kind, $descending);
        }
        return $out;
    }

    public static function after(string $prefix): ?string
    {
        $trimmed = rtrim($prefix, "\xFF");
        if ($trimmed === '') {
            return null;
        }
        $last = strlen($trimmed) - 1;
        return substr($trimmed, 0, $last) . chr(ord($trimmed[$last]) + 1);
    }

    public static function text(string $value): string
    {
        if (class_exists('Normalizer')) {
            $normal = \Normalizer::normalize($value, \Normalizer::FORM_C);
            if (is_string($normal)) {
                return $normal;
            }
        }
        return $value;
    }

    private static function float(float $value): string
    {
        if ($value == 0) {
            $value = 0.0;
        }
        $bytes = pack('E', $value);
        if ($value < 0) {
            return ~$bytes;
        }
        return chr(ord($bytes[0]) ^ 0x80) . substr($bytes, 1);
    }
}
