import { h, icon, state, button, navigate, cfg, badge, __, _n, sprintf } from '../core.js';

export const FEATURES = [
  { id: 'history', icon: 'history', title: __('History, compare and restore'), text: __('Every change to an entry with who made it. Compare any version with the current one field by field and restore it with one click; a restore can itself be undone.') },
  { id: 'review', icon: 'check', title: __('Approval workflow'), text: __('Writers ask for a review; only the roles you choose can publish or change live entries. Publishers get an email and a review queue on their home page.') },
  { id: 'translations', icon: 'translate', title: __('Translation workflow'), text: __('See which languages are missing or outdated on every entry, translate side by side, and exchange XLIFF files with translators.') },
  { id: 'collab', icon: 'users', title: __('Comments and assignments'), text: __('Discuss entries with @mentions, resolve threads, and assign work with due dates. Everyone sees their own work on the home page.') },
  { id: 'fieldAccess', icon: 'eyeOff', title: __('Field-level permissions'), text: __('Hide fields from the public API and reveal them to chosen roles with "full access". Staff see internal notes; visitors never do.') },
  { id: 'audit', icon: 'activity', title: __('Audit log'), text: __('Every change on the site: who, when, which fields. Filter by model, kind or person and export to CSV for compliance.') },
  { id: 'blocks', icon: 'columns', title: __('Gutenberg blocks'), text: __('Morphic list, entry and field blocks with filters, sorting and layouts in the sidebar and a live preview. No shortcodes.') },
  { id: 'acf', icon: 'plug', title: __('ACF compatibility'), text: __('get_field(), the_field(), have_rows() and the_row() read Morphic values, so you can switch ACF off without touching your theme.') },
  { id: 'bulk', icon: 'edit', title: __('Bulk edit'), text: __('Select entries in a list and set a field on all of them at once.') },
  { id: 'templates', icon: 'layers', title: __('Model templates'), text: __('Ready models for real estate, recipes, jobs, courses, team, FAQ, testimonials, portfolio and documentation.') },
  { id: 'sync', icon: 'columns', title: __('Model sync'), text: __('Compare the models of two sites and copy changes from staging to live in one step.') },
  { id: 'keyRules', icon: 'key', title: __('API key permissions'), text: __('Limit each API key to chosen fields and a number of requests a minute.') },
  { id: 'hookLog', icon: 'activity', title: __('Webhook delivery log'), text: __('Every delivery with its answer, failures highlighted, and replay with the same signed body.') },
  { id: 'exports', icon: 'download', title: __('Scheduled exports'), text: __('Email a CSV or JSON export of any model every day or week.') },
  { id: 'fast', icon: 'zap', title: __('Fast endpoint'), text: __('Public reads served without loading your theme or other plugins, with ETags for CDNs and memory caching when an object cache is installed.') },
  { id: 'views', icon: 'view', title: __('Views with live counts and sums'), text: __('Lists for your screens and APIs with fields copied from related entries, grouped and sorted, plus totals per group. One lookup at any size, kept current on every save.') },
  { id: 'schedule', icon: 'calendar', title: __('Scheduled publishing'), text: __('Set a date and the entry goes live by itself.') },
  { id: 'csv', icon: 'table', title: __('CSV import and export'), text: __('Bring spreadsheets in and take them out, checked like any save.') },
  { id: 'sealed', icon: 'lock', title: __('Sealed fields'), text: __('Encrypt values such as tokens or personal data at rest. People with full access read them; history, webhooks and exports never contain them.') },
  { id: 'kv', icon: 'key', title: __('Key-value store and counters'), text: __('Sessions, feature flags, rate limits and high-traffic counters with expiry, sharded so busy counters never block.') },
  { id: 'batch', icon: 'layers', title: __('Batch transactions'), text: __('Up to 100 creates, edits, deletes and links that succeed or fail together. Safe imports and multi-step changes.') },
];

const PLANS = [
  { sites: 1, price: 39 },
  { sites: 5, price: 99, per: '€19.80', save: __('Save 49%'), best: true },
  { sites: 10, price: 139, per: '€13.90', save: __('Save 64%') },
];

const COMPARE = [
  [__('Unlimited models, entries, fields and languages'), true, true],
  [__('Components, dynamic zones, relations, trees'), true, true],
  [__('Filters, unique values, full-text search'), true, true],
  [__('REST API, OpenAPI, TypeScript types'), true, true],
  [__('API keys with read and write, webhooks'), true, true],
  [__('Roles per model, password fields'), true, true],
  [__('Drafts, publishing, bin'), true, true],
  [__('Website pages in any theme, shortcodes, PHP API'), true, true],
  [__('SEO plugins, sitemaps, menus, fields on posts and users'), true, true],
  [__('Import from WordPress and ACF, JSON import and export'), true, true],
  [__('History, compare and restore'), false, true],
  [__('Approval workflow with review queue'), false, true],
  [__('Translation workflow, side-by-side editor, XLIFF'), false, true],
  [__('Comments, mentions and assignments'), false, true],
  [__('Bulk edit, more model templates'), false, true],
  [__('Model sync between sites'), false, true],
  [__('API key field permissions and rate limits'), false, true],
  [__('Webhook delivery log with replay'), false, true],
  [__('Scheduled exports by email'), false, true],
  [__('Field-level permissions and sealed fields'), false, true],
  [__('Audit log'), false, true],
  [__('Gutenberg blocks'), false, true],
  [__('ACF compatibility (get_field without ACF)'), false, true],
  [__('Fast endpoint'), false, true],
  [__('Views with counts and sums'), false, true],
  [__('Scheduled publishing, CSV import and export'), false, true],
  [__('Key-value store, batch transactions'), false, true],
  [__('Priority support'), false, true],
];

export default function pro({ feature }, ctx) {
  ctx.setCrumbs([{ text: 'Morphic Pro', href: '#/pro' }]);
  const licensed = state.pro && state.pro.licensed;
  const installed = state.pro && state.pro.active;
  const focus = FEATURES.find((f) => f.id === feature);
  const cta = licensed
    ? button(__('Manage licence'), { pro: true, large: true, icon: 'key', onClick: () => navigate('#/settings/license') })
    : installed
      ? button(__('Activate your licence'), { pro: true, large: true, icon: 'key', onClick: () => navigate('#/settings/license') })
      : button(__('Get Morphic Pro'), { pro: true, large: true, icon: 'sparkles', onClick: () => { if (cfg.upgradeUrl) window.open(cfg.upgradeUrl, '_blank', 'noopener,noreferrer'); else navigate('#/help/pro-overview'); } });
  return h('div', { class: 'mx-page' },
    h('div', { class: 'mx-upsell', style: { textAlign: 'center', padding: '44px 28px' } },
      h('img', { src: cfg.assets + 'brand/logo.svg', alt: '', width: 56, height: 56, style: { borderRadius: '14px', boxShadow: 'var(--mx-shadow)' } }),
      h('div', { class: 'mx-page-title', style: { marginTop: '16px', fontSize: '32px' } }, focus ? focus.title : 'Morphic Pro'),
      h('div', { class: 'mx-page-sub', style: { margin: '10px auto 22px', fontSize: '16px' } }, focus ? focus.text : __('Everything in Lite, plus what teams and growing sites need: approval and translation workflows, history and restore, comments, bulk edit, model sync, Gutenberg blocks, ACF compatibility, the fast endpoint and live totals.')),
      h('div', { class: 'mx-row', style: { justifyContent: 'center' } }, cta, button(__('How licensing works'), { large: true, ghost: true, onClick: () => navigate('#/help/pro-overview') })),
      licensed ? h('div', { style: { marginTop: '14px' } }, badge(__('Your licence is active on this site'), 'success')) : installed ? h('div', { class: 'mx-small mx-muted', style: { marginTop: '14px' } }, __('Morphic Pro is installed. Enter your key or connect your account to switch it on.')) : h('div', { class: 'mx-small mx-muted', style: { marginTop: '14px' } }, __('Licensed per site. Your content stays yours: if a licence ends, Pro features pause and nothing is deleted.'))),
    licensed ? null : h('div', { class: 'mx-grid cols-3', style: { marginTop: '28px' } }, PLANS.map((p) => h('div', { class: 'mx-card', style: { padding: '22px', outline: p.best ? '2px solid var(--mx-accent)' : null, position: 'relative' } },
      p.best ? h('span', { class: 'mx-badge is-pro', style: { position: 'absolute', top: '-10px', left: '22px' } }, __('Most popular')) : null,
      h('div', { class: 'mx-muted', style: { fontWeight: 600 } }, sprintf(_n('%d website', '%d websites', p.sites), p.sites)),
      h('div', { style: { fontSize: '34px', fontWeight: 750, letterSpacing: '-.02em', margin: '6px 0 2px' } }, '€' + p.price, h('span', { class: 'mx-muted', style: { fontSize: '14px', fontWeight: 500, marginLeft: '6px' } }, __('/ month'))),
      h('div', { class: 'mx-small mx-muted', style: { minHeight: '20px' } }, p.per ? sprintf(__('%s per site'), p.per) : __('For one website'), p.save ? h('span', { class: 'mx-badge is-success', style: { marginLeft: '8px' } }, p.save) : null),
      h('div', { style: { marginTop: '14px' } }, button(installed ? __('Activate licence') : __('Choose'), { pro: p.best, onClick: () => { if (installed) navigate('#/settings/license'); else if (cfg.upgradeUrl) window.open(cfg.upgradeUrl + (cfg.upgradeUrl.includes('?') ? '&' : '?') + 'sites=' + p.sites, '_blank', 'noopener,noreferrer'); else navigate('#/help/pro-overview'); } }))))),
    licensed ? null : h('div', { class: 'mx-small mx-muted', style: { marginTop: '10px', textAlign: 'center' } }, __('Prices in EUR, billed monthly, with updates and support for each paid month. One activation per website; move it any time.')),
    h('div', { class: 'mx-grid cols-2', style: { marginTop: '28px' } }, FEATURES.map((f) => h('div', { class: 'mx-card', style: { padding: '18px', outline: f.id === feature ? '2px solid var(--mx-accent)' : null } },
      h('div', { class: 'mx-feature' }, h('div', { class: 'mx-feature-icon' }, icon(f.icon, 17)), h('div', {}, h('div', { style: { fontWeight: 600, marginBottom: '4px' } }, f.title), h('div', { class: 'mx-muted mx-small' }, f.text)))))),
    h('div', { class: 'mx-section', style: { marginTop: '36px' } }, h('div', { class: 'mx-section-title', style: { marginBottom: '12px' } }, __('Lite and Pro')),
      h('div', { class: 'mx-table-wrap' }, h('table', { class: 'mx-compare' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Lite'), h('th', {}, h('span', { class: 'mx-badge is-pro' }, 'Pro')))),
        h('tbody', {}, COMPARE.map(([text, lite, p]) => h('tr', {}, h('td', {}, text), [lite, p].map((v) => h('td', {}, typeof v === 'string' ? h('span', { class: 'mx-small' }, v) : v ? h('span', { class: 'mx-yes' }, icon('check', 16)) : h('span', { class: 'mx-no' }, '—'))))))))));
}
