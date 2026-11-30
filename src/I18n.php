<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class I18n
{
    private const NATIVE = [
        'en_US' => 'English (United States)',
        'bg_BG' => 'Български',
        'cs_CZ' => 'Čeština',
        'da_DK' => 'Dansk',
        'de_DE' => 'Deutsch',
        'el' => 'Ελληνικά',
        'es_ES' => 'Español',
        'et' => 'Eesti',
        'fi' => 'Suomi',
        'fr_FR' => 'Français',
        'ga' => 'Gaeilge',
        'hr' => 'Hrvatski',
        'hu_HU' => 'Magyar',
        'it_IT' => 'Italiano',
        'lt_LT' => 'Lietuvių',
        'lv' => 'Latviešu',
        'mt_MT' => 'Malti',
        'nl_NL' => 'Nederlands',
        'pl_PL' => 'Polski',
        'pt_PT' => 'Português',
        'ro_RO' => 'Română',
        'sk_SK' => 'Slovenčina',
        'sl_SI' => 'Slovenščina',
        'sv_SE' => 'Svenska',
    ];

    private const FLAGS = [
        'en_US' => 'gb',
        'bg_BG' => 'bg',
        'cs_CZ' => 'cz',
        'da_DK' => 'dk',
        'de_DE' => 'de',
        'el' => 'gr',
        'es_ES' => 'es',
        'et' => 'ee',
        'fi' => 'fi',
        'fr_FR' => 'fr',
        'ga' => 'ie',
        'hr' => 'hr',
        'hu_HU' => 'hu',
        'it_IT' => 'it',
        'lt_LT' => 'lt',
        'lv' => 'lv',
        'mt_MT' => 'mt',
        'nl_NL' => 'nl',
        'pl_PL' => 'pl',
        'pt_PT' => 'pt',
        'ro_RO' => 'ro',
        'sk_SK' => 'sk',
        'sl_SI' => 'si',
        'sv_SE' => 'se',
    ];

    public static function choices(): array
    {
        $bundled = [];
        foreach (glob(dirname(MORPHIC_FILE) . '/languages/morphic-*.po') ?: [] as $file) {
            $bundled[] = substr(basename($file, '.po'), strlen('morphic-'));
        }
        $choices = [];
        foreach (self::NATIVE as $code => $name) {
            if ($code === 'en_US') {
                $choices[] = ['code' => $code, 'name' => __('English (United States)', 'morphic'), 'flag' => self::FLAGS[$code]];
            } elseif (in_array($code, $bundled, true)) {
                $choices[] = ['code' => $code, 'name' => $name, 'flag' => self::FLAGS[$code]];
            }
        }
        return $choices;
    }

    public static function load(string $domain, string $file): void
    {
        load_plugin_textdomain($domain, false, dirname(plugin_basename($file)) . '/languages');
    }

    public static function messages(string $domain, string $file, ?string $locale = null): array
    {
        $locale = $locale ?? (is_admin() ? get_user_locale() : determine_locale());
        $path = dirname($file) . '/languages/' . $domain . '-' . $locale . '-app.json';
        if ($locale === 'en_US' || !is_readable($path)) {
            return ['plural' => 'n != 1', 'nplurals' => 2, 'messages' => []];
        }
        $data = json_decode((string) file_get_contents($path), true);
        return is_array($data) && is_array($data['messages'] ?? null)
            ? ['plural' => is_string($data['plural'] ?? null) ? $data['plural'] : 'n != 1', 'nplurals' => (int) ($data['nplurals'] ?? 2), 'messages' => $data['messages']]
            : ['plural' => 'n != 1', 'nplurals' => 2, 'messages' => []];
    }

    public static function jed(string $domain, string $file): array
    {
        $data = self::messages($domain, $file);
        $jed = ['' => ['domain' => $domain, 'plural-forms' => 'nplurals=' . max(2, (int) ($data['nplurals'] ?? 2)) . '; plural=' . $data['plural'] . ';']];
        foreach ($data['messages'] as $key => $value) {
            $jed[$key] = is_array($value) ? $value : [$value];
        }
        return ['domain' => $domain, 'locale_data' => [$domain => $jed]];
    }
}
