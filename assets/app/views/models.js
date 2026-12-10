import { fill, h, icon, api, state, model, models, label, emojiOf, button, navigate, modal, confirmDialog, fail, toast, refresh, clone, camel, slugify, titleCase, popover, input, select, switchControl, field, helpDot, hasPro, proBadge, badge, segment, empty, tip, __, _n, sprintf } from '../core.js';
import { KINDS, kindOf, kindIcon } from '../fields.js';

const EMOJI = ['📄', '📰', '📝', '📚', '📖', '🗂️', '🏷️', '🛍️', '📦', '💳', '🧾', '👤', '👥', '🏢', '📍', '🗺️', '📅', '🎟️', '🎬', '🎵', '🖼️', '📸', '💬', '⭐', '❓', '💡', '🧩', '⚙️', '🔑', '🚀', '🍽️', '🏠', '🚗', '✈️', '🏋️', '🎓', '🩺', '🧪', '🌱', '🔔'];
const RESERVED = ['id', 'parent', 'root', 'created', 'updated', 'rev'];

function unloadGuard(event) {
  event.preventDefault();
  event.returnValue = '';
}

const TEMPLATES = [
  { id: 'blog', icon: '📰', title: __('Blog'), text: __('Authors, categories and articles with SEO and page blocks.'), types: [
    { type: 'seo', kind: 'component', label: __('SEO'), icon: '🔎', fields: { metaTitle: { kind: 'text', max: 70, label: __('Meta title') }, metaDescription: { kind: 'text', max: 160, label: __('Meta description') }, shareImage: { kind: 'media', label: __('Share image') } } },
    { type: 'quote', kind: 'component', label: __('Quote'), icon: '💬', fields: { text: { kind: 'text', max: 500, required: true, label: __('Quote') }, by: { kind: 'text', max: 120, label: __('By') } } },
    { type: 'author', kind: 'node', prefix: 'aut', label: __('Authors'), singular: __('Author'), icon: '👤', display: 'name', fields: { name: { kind: 'text', max: 120, required: true, label: __('Name'), index: { kind: 'fulltext' } }, email: { kind: 'text', max: 254, label: __('Email'), format: 'email', normalise: ['trim', 'lower'], pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' }, bio: { kind: 'richtext', label: __('Bio') }, avatar: { kind: 'media', label: __('Avatar') } }, unique: [['email']], access: { read: ['public'] } },
    { type: 'category', kind: 'node', prefix: 'cat', label: __('Categories'), singular: __('Category'), icon: '🏷️', display: 'title', fields: { title: { kind: 'text', max: 80, required: true, label: __('Title') }, slug: { kind: 'text', max: 120, format: 'slug', normalise: ['slug'], label: __('Slug') } }, unique: [['slug']], access: { read: ['public'] } },
    { type: 'article', kind: 'node', prefix: 'art', label: __('Articles'), singular: __('Article'), icon: '📰', display: 'title', fields: { title: { kind: 'text', max: 200, required: true, label: __('Title'), index: { kind: 'fulltext' } }, slug: { kind: 'text', max: 200, format: 'slug', normalise: ['slug'], label: __('Slug') }, status: { kind: 'enum', values: ['draft', 'published'], default: 'draft', index: true, label: __('Status') }, published: { kind: 'time', label: __('Published') }, cover: { kind: 'media', label: __('Cover image') }, body: { kind: 'richtext', label: __('Body'), index: { kind: 'fulltext' } }, blocks: { kind: 'dynamic', components: ['quote', 'seo'], label: __('Blocks') }, seo: { kind: 'component', component: 'seo', label: __('SEO') } },
      relations: { author: { to: ['author'], cardinality: 'one', mustExist: true }, categories: { to: ['category'], cardinality: 'many', mustExist: true } }, unique: [['slug']], indexes: [{ fields: ['status', '-published'] }], access: { read: ['public'] } },
  ] },
  { id: 'shop', icon: '🛍️', title: __('Product catalog'), text: __('Brands, categories and products with prices, stock and variants.'), types: [
    { type: 'brand', kind: 'node', prefix: 'brd', label: __('Brands'), singular: __('Brand'), icon: '🏢', display: 'name', fields: { name: { kind: 'text', max: 120, required: true, label: __('Name') }, logo: { kind: 'media', label: __('Logo') } }, access: { read: ['public'] } },
    { type: 'product_category', kind: 'node', prefix: 'pct', label: __('Product categories'), singular: __('Product category'), icon: '🗂️', display: 'title', parent: ['product_category'], partition: 'self', fields: { title: { kind: 'text', max: 120, required: true, label: __('Title') } }, access: { read: ['public'] } },
    { type: 'product', kind: 'node', prefix: 'prd', label: __('Products'), singular: __('Product'), icon: '📦', display: 'name', fields: { name: { kind: 'text', max: 200, required: true, label: __('Name'), index: { kind: 'fulltext' } }, sku: { kind: 'text', max: 64, required: true, normalise: ['trim', 'upper'], label: __('SKU') }, price: { kind: 'number', min: 0, label: __('Price'), index: true }, stock: { kind: 'number', integer: true, min: 0, label: __('Stock') }, active: { kind: 'bool', default: true, label: __('Active'), index: true }, images: { kind: 'list', of: 'media', max: 12, label: __('Images') }, description: { kind: 'richtext', label: __('Description'), index: { kind: 'fulltext' } }, variants: { kind: 'list', of: 'object', max: 50, label: __('Variants'), fields: { name: { kind: 'text', max: 80, label: __('Name') }, sku: { kind: 'text', max: 64, label: __('SKU') }, price: { kind: 'number', min: 0, label: __('Price') } } } },
      relations: { brand: { to: ['brand'], cardinality: 'one', mustExist: true }, categories: { to: ['product_category'], cardinality: 'many', mustExist: true } }, unique: [['sku']], indexes: [{ fields: ['active', 'price'] }], access: { read: ['public'] } },
  ] },
  { id: 'events', icon: '📅', title: __('Events'), text: __('Venues and events with dates, tickets and a live upcoming list.'), types: [
    { type: 'venue', kind: 'node', prefix: 'ven', label: __('Venues'), singular: __('Venue'), icon: '📍', display: 'name', fields: { name: { kind: 'text', max: 120, required: true, label: __('Name') }, address: { kind: 'object', label: __('Address'), fields: { street: { kind: 'text', max: 200, label: __('Street') }, city: { kind: 'text', max: 100, label: __('City') }, country: { kind: 'text', max: 100, label: __('Country') } } }, capacity: { kind: 'number', integer: true, min: 0, label: __('Capacity') } }, access: { read: ['public'] } },
    { type: 'event', kind: 'node', prefix: 'evt', label: __('Events'), singular: __('Event'), icon: '🎟️', display: 'title', fields: { title: { kind: 'text', max: 200, required: true, label: __('Title'), index: { kind: 'fulltext' } }, startsAt: { kind: 'time', required: true, label: __('Starts'), index: true }, endsAt: { kind: 'time', label: __('Ends') }, price: { kind: 'number', min: 0, label: __('Ticket price') }, soldOut: { kind: 'bool', default: false, label: __('Sold out') }, details: { kind: 'richtext', label: __('Details') } },
      relations: { venue: { to: ['venue'], cardinality: 'one', mustExist: true } }, access: { read: ['public'] } },
  ] },
];

const CAP_LABELS = {
  read: __('Read the dashboard'),
  edit_posts: __('Write posts'),
  edit_others_posts: __('Edit other people’s posts'),
  edit_published_posts: __('Edit published posts'),
  publish_posts: __('Publish posts'),
  delete_posts: __('Delete own posts'),
  delete_others_posts: __('Delete other people’s posts'),
  edit_pages: __('Write pages'),
  edit_others_pages: __('Edit other people’s pages'),
  publish_pages: __('Publish pages'),
  upload_files: __('Upload files'),
  moderate_comments: __('Moderate comments'),
  manage_categories: __('Manage categories'),
  manage_links: __('Manage links'),
  unfiltered_html: __('Use any HTML'),
  list_users: __('See the user list'),
  edit_users: __('Edit users'),
  create_users: __('Add users'),
  delete_users: __('Delete users'),
  promote_users: __('Change user roles'),
  manage_options: __('Change site settings'),
  edit_theme_options: __('Customize the theme'),
  switch_themes: __('Switch themes'),
  install_plugins: __('Install plugins'),
  activate_plugins: __('Activate plugins'),
  edit_plugins: __('Edit plugin code'),
  update_core: __('Update WordPress'),
  export: __('Export content'),
  import: __('Import content'),
  manage_woocommerce: __('Manage the shop'),
  view_woocommerce_reports: __('See shop reports'),
  edit_products: __('Edit products'),
  edit_shop_orders: __('Edit orders'),
};

function capLabel(cap) {
  return CAP_LABELS[cap] || cap.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function capabilityPicker(anchor, taken, onPick) {
  const all = (state.capabilities || []).filter((c) => !taken.includes(c.cap));
  const search = h('input', { class: 'mx-input', type: 'search', placeholder: __('Search permissions, e.g. publish or shop') });
  const list = h('div', { class: 'mx-cap-list' });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = all.filter((c) => !q || (capLabel(c.cap) + ' ' + c.cap + ' ' + c.roles.join(' ')).toLowerCase().includes(q))
      .sort((a, b) => (CAP_LABELS[b.cap] ? 1 : 0) - (CAP_LABELS[a.cap] ? 1 : 0) || capLabel(a.cap).localeCompare(capLabel(b.cap)));
    fill(list, shown.length ? shown.slice(0, 200).map((c) => h('button', { type: 'button', class: 'mx-cap-item', onclick: () => { handle.close(); onPick(c.cap); } },
      icon('key', 14), h('span', {}, capLabel(c.cap), h('small', {}, c.roles.length > 3 ? sprintf(__('Held by %1$s and %2$d more'), c.roles.slice(0, 3).join(', '), c.roles.length - 3) : sprintf(__('Held by %s'), c.roles.join(', ')))))) : [h('div', { class: 'mx-menu-label' }, __('No permission matches'))]);
  };
  search.addEventListener('input', draw);
  draw();
  const handle = popover(anchor, () => [h('div', { style: { padding: '6px' } }, search), list], { width: 360 });
  return handle;
}

export default async function models_({ type, isNew, params }, ctx) {
  if (!state.user.admin) throw Object.assign(new Error(__('Only administrators can change models.')), { code: 'forbidden' });
  ctx.setCrumbs([{ text: __('Models'), href: '#/models' }].concat(type ? [{ text: label(model(type)) || type, emoji: emojiOf(model(type)), href: '#/models/' + type }] : isNew ? [{ text: __('New'), href: location.hash }] : []));
  const layout = h('div', { class: 'mx-builder' });
  const side = h('div', { class: 'mx-builder-side' });
  const main = h('div', { class: 'mx-builder-main' });
  layout.append(side, main);
  drawSide(side, type);
  if (isNew) main.append(newModelPanel(params.get('kind') || 'node', ctx));
  else if (type) main.append(await editorPanel(type, params, ctx));
  else main.append(overview(ctx));
  return layout;
}

function drawSide(side, current) {
  const group = (kind, title, newText, locked) => h('div', { style: { marginBottom: '16px' } },
    h('div', { class: 'mx-nav-title' }, h('span', {}, title), locked ? null : tip(h('button', { class: 'mx-btn is-ghost is-icon is-sm', type: 'button', onclick: () => navigate('#/models/new?kind=' + kind) }, icon('plus', 14)), newText)),
    locked ? h('a', { class: 'mx-nav-item', href: '#/pro?feature=kv' }, icon('lock', 14), h('span', { class: 'mx-faint' }, __('Available in Pro')))
      : models(kind).length ? models(kind).map((m) => h('a', { class: 'mx-nav-item' + (m.type === current ? ' is-active' : ''), href: '#/models/' + m.type }, h('span', { class: 'mx-emoji' }, emojiOf(m)), h('span', { class: 'mx-truncate' }, label(m))))
        : h('div', { class: 'mx-hint', style: { padding: '2px 8px' } }, __('None yet')));
  fill(side,
    group('node', __('Models'), __('New model')),
    group('component', __('Components'), __('New component')),
    group('kv', __('Key-value'), __('New namespace'), !hasPro('kv')));
}

function overview(ctx) {
  const nodes = models('node');
  return h('div', { class: 'mx-page' },
    h('div', { class: 'mx-page-head' }, h('div', {}, h('div', { class: 'mx-page-title' }, __('Models')), h('div', { class: 'mx-page-sub' }, __('A model describes one kind of content. Components are field groups you reuse inside models.'))),
      h('div', { class: 'mx-page-actions' }, button(__('New component'), { icon: 'puzzle', onClick: () => navigate('#/models/new?kind=component') }), button(__('New model'), { primary: true, icon: 'plus', onClick: () => navigate('#/models/new?kind=node') }))),
    h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Start from a template')), helpDot(__('Creates ready-made models you can change afterwards. Names and id prefixes already in use are changed to free ones.'))),
      h('div', { class: 'mx-tiles' }, TEMPLATES.concat(ctx.ext.templates).map((t) => h('button', { type: 'button', class: 'mx-card is-hover mx-tile', style: { textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }, onclick: () => applyTemplate(t) },
        h('div', { class: 'mx-tile-icon' }, t.icon), h('div', { class: 'mx-tile-title' }, t.title), h('div', { class: 'mx-tile-meta' }, t.text),
        h('div', { class: 'mx-row wrap', style: { marginTop: '6px' } }, t.types.map((x) => badge((x.icon || '') + ' ' + (x.label || x.type))))))
        .concat(ctx.ext.templates.length || !state.user.admin ? [] : [h('a', { class: 'mx-card is-hover mx-tile', href: '#/pro?feature=templates', style: { color: 'inherit' } }, h('div', { class: 'mx-tile-icon' }, '✨'), h('div', { class: 'mx-row' }, h('div', { class: 'mx-tile-title' }, __('More templates')), h('span', { class: 'mx-badge is-pro' }, 'Pro')), h('div', { class: 'mx-tile-meta' }, __('Real estate, recipes, jobs, courses, team, FAQ, testimonials, portfolio, docs and more.')))]))),
    nodes.length ? h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Your models'))),
      h('div', { class: 'mx-tiles' }, state.types.map((m) => h('a', { class: 'mx-card is-hover mx-tile', href: '#/models/' + m.type },
        h('div', { class: 'mx-tile-icon' }, emojiOf(m)), h('div', { class: 'mx-row' }, h('div', { class: 'mx-tile-title' }, label(m)), m.kind === 'component' ? badge(__('Component')) : m.kind === 'kv' ? badge(__('Key-value')) : null),
        h('div', { class: 'mx-tile-meta' }, sprintf(__('%1$s · v%2$s'), sprintf(_n('%d field', '%d fields', Object.keys(m.fields || {}).length), Object.keys(m.fields || {}).length), m.v) + (m.prefix ? sprintf(__(' · %s_'), m.prefix) : '')))))) : null);
}

const REFERENCE_KEYS = ['to', 'parent', 'components', 'component'];

function freeTypeName(type, taken) {
  let name = type;
  for (let n = 2; taken.has(name); n++) name = type + '_' + n;
  return name;
}

function freePrefix(prefix, taken) {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const candidates = [prefix].concat([...letters].map((c) => prefix.slice(0, 2) + c));
  for (const a of letters) for (const b of letters) for (const c of letters) candidates.push(a + b + c);
  return candidates.find((p) => !taken.has(p)) || '';
}

function renameReferences(node, renames) {
  if (Array.isArray(node)) return node.map((item) => renameReferences(item, renames));
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, REFERENCE_KEYS.includes(key) ? renameTypeReferences(value, renames) : renameReferences(value, renames)]));
}

function renameTypeReferences(value, renames) {
  if (Array.isArray(value)) return value.map((item) => renameTypeReferences(item, renames));
  if (typeof value === 'string') return renames.get(value) || value;
  return renameReferences(value, renames);
}

async function applyTemplate(t) {
  if (!(await confirmDialog({ title: sprintf(__('Create the %s template?'), t.title), text: sprintf(__('This adds %s. You can change or remove them afterwards.'), t.types.map((x) => x.label || x.type).join(', ')), confirm: __('Create') }))) return;
  try {
    const takenTypes = new Set(state.types.map((m) => m.type));
    const takenPrefixes = new Set(state.types.map((m) => m.prefix).filter(Boolean));
    const renames = new Map();
    const planned = t.types.map((x) => {
      const type = freeTypeName(x.type, takenTypes);
      takenTypes.add(type);
      renames.set(x.type, type);
      if (x.kind !== 'node') return Object.assign({}, x, { type });
      const prefix = freePrefix(x.prefix, takenPrefixes);
      if (!prefix) throw new Error(__('No free id prefix is left for this template'));
      takenPrefixes.add(prefix);
      return Object.assign({}, x, { type, prefix });
    });
    for (const x of planned) await api('PUT', 'types/' + x.type, { manifest: renameReferences(x, renames), steps: [] });
    await refresh();
    toast(sprintf(__('%s template created'), t.title));
    const first = planned.find((x) => x.kind === 'node');
    navigate(first ? '#/models/' + first.type : '#/models');
  } catch (error) { fail(error); }
}

function suggestPrefix(name) {
  const taken = new Set(state.types.map((m) => m.prefix).filter(Boolean));
  const letters = slugify(name, '').replace(/[^a-z]/g, '');
  const consonants = letters[0] ? letters[0] + letters.slice(1).replace(/[aeiou]/g, '') : '';
  const options = [consonants.slice(0, 3), letters.slice(0, 3), (consonants + letters + 'xxx').slice(0, 3)];
  for (const o of options) if (o.length === 3 && !taken.has(o)) return o;
  for (let i = 0; i < 26 * 26; i++) {
    const p = (letters[0] || 'm') + String.fromCharCode(97 + Math.floor(i / 26)) + String.fromCharCode(97 + (i % 26));
    if (!taken.has(p)) return p;
  }
  return '';
}

function emojiPicker(anchor, onPick) {
  popover(anchor, (pop) => h('div', { class: 'mx-emoji-grid' }, EMOJI.map((e) => h('button', { type: 'button', onclick: () => { pop.close(); onPick(e); } }, e))));
}

function newModelPanel(kind, ctx) {
  if (kind === 'kv' && !hasPro('kv')) { navigate('#/pro?feature=kv'); return h('div'); }
  const st = { icon: kind === 'component' ? '🧩' : kind === 'kv' ? '🔑' : '📄', label: '', type: '', prefix: '', touchedType: false, touchedPrefix: false, description: '' };
  const emojiBtn = h('button', { type: 'button', class: 'mx-emoji-btn' }, st.icon);
  emojiBtn.addEventListener('click', () => emojiPicker(emojiBtn, (e) => { st.icon = e; emojiBtn.textContent = e; }));
  const labelIn = input('', { placeholder: kind === 'component' ? __('SEO, Address, Call to action') : kind === 'kv' ? __('Sessions, Counters') : __('Articles, Products, Events'), autofocus: true });
  const typeIn = input('', { code: true, placeholder: 'article' });
  const prefixIn = input('', { code: true, maxlength: 3, placeholder: 'art' });
  const descIn = input('', { placeholder: __('What editors put here (optional)') });
  labelIn.addEventListener('input', () => {
    st.label = labelIn.value;
    if (!st.touchedType) { const base = slugify(labelIn.value).replace(/^[^a-z]+/, ''); st.type = kind === 'node' ? base.replace(/ies$/, 'y').replace(/s$/, '') : base; typeIn.value = st.type; }
    if (!st.touchedPrefix && kind === 'node') { st.prefix = suggestPrefix(st.type || labelIn.value); prefixIn.value = st.prefix; }
  });
  typeIn.addEventListener('input', () => { st.touchedType = true; st.type = typeIn.value; });
  prefixIn.addEventListener('input', () => { st.touchedPrefix = true; st.prefix = prefixIn.value.toLowerCase(); });
  descIn.addEventListener('input', () => { st.description = descIn.value; });
  const create = async () => {
    if (!st.label || !st.label.trim()) { fail(new Error(__('Enter a name'))); return; }
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(st.type || '')) { fail(new Error(__('Type names are lowercase snake, up to 64 characters'))); return; }
    if (kind === 'node' && !/^[a-z]{3}$/.test(st.prefix || '')) { fail(new Error(__('Prefix is exactly three lowercase letters'))); return; }
    if (model(st.type)) { fail(new Error(sprintf(__('There is already a %s called %s'), what, st.type))); return; }
    const manifest = kind === 'kv'
      ? { type: st.type, kind: 'kv', label: st.label, icon: st.icon, shards: 1, access: {} }
      : kind === 'component' ? { type: st.type, kind: 'component', label: st.label, icon: st.icon, fields: {} }
        : { type: st.type, kind: 'node', prefix: st.prefix, label: st.label, singular: st.label.replace(/ies$/, 'y').replace(/s$/, ''), icon: st.icon, fields: {}, relations: {}, access: { read: [], create: [], update: [], delete: [] } };
    if (st.description) manifest.description = st.description;
    try {
      await api('PUT', 'types/' + st.type, { manifest, steps: [] });
      await refresh();
      toast(sprintf(__('%s created. Now add fields.'), titleCase(kind === 'node' ? __('model') : kind === 'kv' ? __('namespace') : __('component'))));
      navigate('#/models/' + st.type);
    } catch (error) { fail(error); }
  };
  const what = kind === 'node' ? __('model') : kind === 'component' ? __('component') : __('key-value namespace');
  return h('div', { class: 'mx-page is-narrow' },
    h('div', { class: 'mx-page-title' }, sprintf(__('New %s'), what)),
    h('div', { class: 'mx-page-sub', style: { marginBottom: '24px' } }, kind === 'node' ? __('A model is a kind of content with its own list, editor and API.') : kind === 'component' ? __('A component is a group of fields you can add to any model, once or as blocks in a dynamic zone.') : __('A namespace holds small values by key, with optional expiry and sharded counters.')),
    h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack', style: { gap: '18px' } },
      h('div', { class: 'mx-row', style: { gap: '14px', alignItems: 'flex-end' } }, emojiBtn, h('div', { style: { flex: 1 } }, field(__('Name'), labelIn, { required: true }))),
      h('div', { class: 'mx-grid ' + (kind === 'node' ? 'cols-2' : '') },
        field(__('API name'), typeIn, { help: sprintf(__('Used in API addresses, for example /items/%s. Lowercase letters, digits and underscores. Cannot change later.'), st.type || 'article'), required: true }),
        kind === 'node' ? field(__('Id prefix'), prefixIn, { help: __('Three letters that start every entry id, for example art_018f…. Unique per model. Cannot change later.'), required: true }) : null),
      kind !== 'kv' ? field(__('Description'), descIn) : null,
      h('div', { class: 'mx-row' }, h('div', { class: 'mx-spacer' }), button(__('Cancel'), { onClick: () => history.back() }), button(sprintf(__('Create %s'), what), { primary: true, onClick: create })))));
}

async function editorPanel(type, params, ctx) {
  const original = model(type);
  if (!original) throw Object.assign(new Error(sprintf(__('There is no model called %s'), type)), { code: 'not_found' });
  const info = await api('GET', 'types/' + type);
  const draft = clone(original);
  delete draft.v;
  const upgrade = draft.upgrade;
  delete draft.upgrade;
  const kind = draft.kind || 'node';
  draft.fields = draft.fields || {};
  if (kind === 'node') {
    draft.relations = draft.relations || {};
    draft.indexes = (draft.indexes || []).map((ix) => (Array.isArray(ix) ? { fields: ix } : ix));
    draft.unique = (draft.unique || []).map((u) => (Array.isArray(u) ? { fields: u } : u));
    draft.access = draft.access || {};
  }
  const renames = [];
  const baseline = JSON.stringify(draft);
  const tabs = kind === 'node' ? [['fields', __('Fields'), 'text'], ['filters', __('Filters & search'), 'filter'], ['access', __('Access'), 'shield']].concat(ctx.ext.modelSections.map((s) => [s.id, s.label, s.icon]).concat(hasPro('lenses') ? [] : [['views', __('Views'), 'view']])).concat([['advanced', __('Advanced'), 'settings'], ['json', __('JSON'), 'braces']])
    : kind === 'component' ? [['fields', __('Fields'), 'text'], ['json', __('JSON'), 'braces']]
      : [['general', __('General'), 'settings'], ['access', __('Access'), 'shield'], ['json', __('JSON'), 'braces']];
  let tab = params.get('tab') && tabs.some((t) => t[0] === params.get('tab')) ? params.get('tab') : tabs[0][0];
  const wrap = h('div');
  const head = h('div', { class: 'mx-model-head' });
  const tabBar = h('div', { class: 'mx-tabs', style: { margin: '18px 32px 0' } });
  const body = h('div', { class: 'mx-builder-body' });

  const isDirty = () => JSON.stringify(draft) !== baseline;
  const actions = h('div', { class: 'mx-row' });
  const changed = () => drawActions();

  function syncUnloadGuard() {
    if (isDirty()) window.addEventListener('beforeunload', unloadGuard);
    else window.removeEventListener('beforeunload', unloadGuard);
  }

  function drawActions() {
    syncUnloadGuard();
    fill(actions,
      kind === 'node' ? button(__('Open content'), { icon: 'table', onClick: () => navigate('#/c/' + type) }) : null,
      isDirty() ? h('span', { class: 'mx-row mx-small', style: { color: 'var(--mx-warning)' } }, h('span', { class: 'mx-dot' }), __('Unsaved changes')) : null,
      isDirty() ? button(__('Discard'), { ghost: true, onClick: () => ctx.render() }) : null,
      button(isDirty() ? __('Save changes') : __('Saved'), { primary: true, disabled: !isDirty(), icon: isDirty() ? null : 'check', onClick: save }));
  }

  function drawHead() {
    const emojiBtn = h('button', { type: 'button', class: 'mx-emoji-btn', 'aria-label': __('Icon') }, draft.icon || emojiOf(draft));
    emojiBtn.addEventListener('click', () => emojiPicker(emojiBtn, (e) => { draft.icon = e; emojiBtn.textContent = e; changed(); }));
    const titleIn = h('input', { class: 'mx-entry-title', style: { fontSize: '24px', margin: 0 }, value: draft.label || '', placeholder: titleCase(type) });
    titleIn.addEventListener('input', () => { draft.label = titleIn.value; changed(); });
    const builds = Object.entries(info.builds || {});
    fill(head, emojiBtn,
      h('div', { style: { flex: 1, minWidth: 0 } }, titleIn,
        h('div', { class: 'mx-row wrap mx-small mx-muted', style: { marginTop: '4px' } },
          badge(kind === 'node' ? __('Model') : kind === 'component' ? __('Component') : __('Key-value'), 'accent'),
          h('code', {}, type), draft.prefix ? h('span', {}, __('ids') + ' ', h('code', {}, draft.prefix + '_…')) : null, h('span', {}, sprintf(__('version %s'), original.v)),
          builds.length ? h('span', { class: 'mx-badge is-warning' }, icon('refresh', 12), sprintf(__('%d building'), builds.length)) : null)),
      actions);
    drawActions();
  }

  function drawTabs() {
    fill(tabBar, ...tabs.map(([id, text, iconName]) => h('button', { type: 'button', class: 'mx-tab' + (tab === id ? ' is-active' : ''), onclick: () => { tab = id; drawTabs(); drawBody(); } }, icon(iconName, 14), text,
      id === 'views' && !hasPro('lenses') ? proBadge() : null)));
  }

  function drawBody() {
    fill(body, );
    if (tab === 'fields') body.append(fieldsTab());
    else if (tab === 'filters') body.append(filtersTab());
    else if (tab === 'access') body.append(accessTab());
    else if (tab === 'advanced') body.append(advancedTab());
    else if (tab === 'general') body.append(kvTab());
    else if (tab === 'json') body.append(jsonTab());
    else if (tab === 'views' && !hasPro('lenses')) body.append(lockedViews());
    else {
      const section = ctx.ext.modelSections.find((s) => s.id === tab);
      if (section) body.append(section.render({ draft, info, changed: () => { changed(); }, ctx, type }));
    }
  }

  function fieldBadges(name, def) {
    const out = [];
    if (def.required) out.push(badge(__('Required')));
    if (draft.display === name) out.push(badge(__('Title'), 'accent'));
    if (def.index === true) out.push(badge(__('Filter'), 'info'));
    if (def.index && def.index.kind === 'fulltext') out.push(badge(__('Search'), 'info'));
    if ((draft.unique || []).some((u) => u.fields.length === 1 && u.fields[0] === name)) out.push(badge(__('Unique'), 'success'));
    if (def.hidden) out.push(badge(__('Hidden'), 'warning'));
    if (def.secret) out.push(badge(def.secret === 'seal' ? __('Sealed') : __('Hashed'), 'warning'));
    return out;
  }

  function fieldsTab() {
    const list = h('div', { class: 'mx-fieldlist' });
    const names = Object.keys(draft.fields);
    let dragFrom = null;
    function moveField(from, to) {
      if (to < 0 || to >= names.length) return;
      const order = names.slice();
      order.splice(to, 0, order.splice(from, 1)[0]);
      const next = {};
      order.forEach((n) => { next[n] = draft.fields[n]; });
      draft.fields = next;
      changed();
      drawBody();
      const moved = names[from];
      let region = document.getElementById('mx-live-region');
      if (!region) {
        region = h('div', { id: 'mx-live-region', role: 'status', 'aria-live': 'polite', style: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } });
        document.body.append(region);
      }
      region.textContent = sprintf(__('%s moved to position %d of %d'), draft.fields[moved].label || titleCase(moved), to + 1, names.length);
      document.querySelector('[data-move-field="' + CSS.escape(moved) + '"]')?.focus();
    }
    const rows = names.map((name, i) => {
      const def = draft.fields[name];
      const k = kindOf(def);
      const row = h('div', { class: 'mx-fieldrow', draggable: 'true', onclick: () => fieldDialog(name) },
        h('span', { class: 'mx-grip', tabindex: '0', role: 'button', 'aria-label': sprintf(__('Move %s'), def.label || titleCase(name)), 'data-move-field': name, onkeydown: (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); moveField(i, i + (e.key === 'ArrowUp' ? -1 : 1)); } } }, icon('grip', 16)), kindIcon(def),
        h('div', { style: { minWidth: 0 } }, h('div', { class: 'mx-fieldrow-name' }, def.label || titleCase(name)), h('div', { class: 'mx-fieldrow-meta' }, k.name + ' · ', h('code', {}, name),
          def.kind === 'component' ? ' · ' + label(model(def.component)) : def.kind === 'dynamic' ? ' · ' + sprintf(_n('%d component', '%d components', (def.components || []).length), (def.components || []).length) : def.kind === 'list' ? sprintf(__(' of %s'), def.of) : '')),
        h('div', { class: 'mx-fieldrow-badges' }, fieldBadges(name, def)));
      row.addEventListener('dragstart', (e) => { dragFrom = i; row.classList.add('is-dragging'); e.dataTransfer.effectAllowed = 'move'; });
      row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('is-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('is-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('is-over');
        if (dragFrom === null || dragFrom === i) return;
        moveField(dragFrom, i);
      });
      return row;
    });
    const relRows = kind === 'node' ? Object.entries(draft.relations).map(([rel, def]) => h('div', { class: 'mx-fieldrow', onclick: () => relationDialog(rel) },
      h('span', { class: 'mx-grip', style: { visibility: 'hidden' } }, icon('grip', 16)), kindIcon({ relation: true }),
      h('div', {}, h('div', { class: 'mx-fieldrow-name' }, def.label || titleCase(rel)), h('div', { class: 'mx-fieldrow-meta' }, __('Relation') + ' · ', h('code', {}, rel), ' → ', (def.to || []).map((t) => (t === '*' ? __('any model') : label(model(t)) || t)).join(', '))),
      h('div', { class: 'mx-fieldrow-badges' }, badge((def.cardinality || 'many') === 'one' ? __('Links to one') : __('Links to many'), 'accent'), def.ordered ? badge(__('Ordered')) : null))) : [];
    list.append(...rows, ...relRows);
    return h('div', {},
      h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, sprintf(_n('%d field', '%d fields', names.length + relRows.length), names.length + relRows.length)), h('div', { class: 'mx-spacer' }), button(__('Add field'), { primary: true, icon: 'plus', onClick: () => typePicker() })),
      names.length || relRows.length ? list : empty({ art: '🧱', title: __('No fields yet'), text: kind === 'component' ? __('Add the fields this component groups together.') : __('Add a title first, then everything else your content needs.'), action: button(__('Add field'), { primary: true, icon: 'plus', onClick: () => typePicker() }) }),
      upgrade ? h('div', { class: 'mx-hint', style: { marginTop: '16px' } }, sprintf(__('Earlier versions are upgraded on read: %s'), Object.values(upgrade).flat().map((s) => s.op === 'rename' ? s.from + ' → ' + s.to : s.op).join(', '))) : null);
  }

  function typePicker() {
    const kinds = KINDS.filter((k) => kind === 'node' || (k.id !== 'relation' && (kind !== 'component' || k.id !== 'dynamic')));
    modal({ title: __('Add a field'), wide: true, body: (handle) => h('div', { class: 'mx-typegrid' }, kinds.map((k) => h('button', { type: 'button', class: 'mx-typecard', onclick: () => { handle.close(); if (k.relation) relationDialog(null); else fieldDialog(null, k); } },
      h('span', { class: 'mx-kind-icon', style: { background: k.color } }, icon(k.icon, 16)),
      h('div', {}, h('div', { class: 'mx-typecard-title' }, k.name), h('div', { class: 'mx-typecard-text' }, k.text))))) });
  }

  function fieldDialog(existingName, preset) {
    const isNew = existingName === null;
    const def = isNew ? clone(preset.def) : clone(draft.fields[existingName]);
    const k = isNew ? preset : kindOf(def);
    let name = existingName || '';
    let nameTouched = !isNew;
    let unique = !isNew ? (draft.unique || []).some((u) => u.fields.length === 1 && u.fields[0] === existingName) : !!preset.unique;
    let isTitle = !isNew && draft.display === existingName;
    let inner = 'basic';
    const content = h('div');
    const labelIn = input(def.label || (isNew ? '' : titleCase(name)), { placeholder: k.name, autofocus: true });
    const nameIn = input(name, { code: true, placeholder: 'fieldName' });
    labelIn.addEventListener('input', () => { def.label = labelIn.value; if (!nameTouched) { name = camel(labelIn.value); nameIn.value = name; } });
    nameIn.addEventListener('input', () => { nameTouched = true; name = nameIn.value.trim(); });
    const helpIn = input(def.help || '', { placeholder: __('Shown to editors under the field') });
    helpIn.addEventListener('input', () => { if (helpIn.value) def.help = helpIn.value; else delete def.help; });
    const toggleRow = (text, hintText, on, onChange, extra) => h('div', { class: 'mx-row', style: { justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--mx-border)' } },
      h('div', {}, h('div', { class: 'mx-row', style: { fontWeight: 550 } }, text, extra || null), h('div', { class: 'mx-hint' }, hintText)), switchControl(on, onChange, text));
    const setNum = (key) => (e) => { if (e.target.value === '') delete def[key]; else def[key] = Number(e.target.value); };

    function basic() {
      const parts = [h('div', { class: 'mx-grid cols-2' }, field(__('Label'), labelIn), field(__('API name'), nameIn, { help: __('The key in the API data. Renaming later is safe: existing entries are upgraded.') })), field(__('Help text'), helpIn)];
      if (def.kind === 'enum' || (def.kind === 'list' && def.of === 'enum')) parts.push(valuesEditor());
      if (def.kind === 'wp') {
        const targets = [['post', __('Posts')], ['page', __('Pages')], ['user', __('Users')]]
          .concat((state.wp.postTypes || []).filter((t) => !['post', 'page'].includes(t.name)).map((t) => [t.name, t.label]))
          .concat((state.wp.taxonomies || []).map((t) => ['term:' + t.name, t.label]));
        parts.push(h('div', { class: 'mx-grid cols-2' },
          field(__('Links to'), select(targets, def.target || 'post', { onchange: (e) => { def.target = e.target.value; } })),
          field(__('How many'), select([['', __('One')], ['1', __('Several')]], def.multiple ? '1' : '', { onchange: (e) => { if (e.target.value) { def.multiple = true; delete def.index; } else delete def.multiple; } }))));
      }
      if (def.kind === 'list') parts.push(field(__('Each item is'), select([['text', __('Text')], ['number', __('Number')], ['bool', __('Boolean')], ['time', __('Date & time')], ['enum', __('Option')], ['media', __('Media')], ['id', __('Entry id')], ['object', __('Group of fields')]], def.of, { onchange: (e) => { def.of = e.target.value; if (def.of === 'object') def.fields = def.fields || {}; if (def.of === 'enum') def.values = def.values || ['a', 'b']; draw(); } })));
      if (def.kind === 'component') parts.push(field(__('Component'), select([['', __('Choose…')]].concat(models('component').map((c) => [c.type, emojiOf(c) + ' ' + label(c)])), def.component || '', { onchange: (e) => { def.component = e.target.value; } }), { hint: models('component').length ? null : __('Create a component first under Models → Components.') }));
      if (def.kind === 'dynamic') parts.push(field(__('Blocks editors can add'), h('div', { class: 'mx-row wrap' }, models('component').map((c) => h('label', { class: 'mx-check mx-badge', style: { height: '28px', padding: '0 10px' } },
        h('input', { type: 'checkbox', checked: (def.components || []).includes(c.type), onchange: (e) => { def.components = (def.components || []).filter((x) => x !== c.type); if (e.target.checked) def.components.push(c.type); } }), emojiOf(c) + ' ' + label(c)))), { hint: models('component').length ? null : __('Create components first under Models → Components.') }));
      if (def.kind === 'object' || (def.kind === 'list' && def.of === 'object')) parts.push(nestedEditor());
      if (def.kind === 'text' && !def.format) parts.push(toggleRow(__('Long text'), __('Show a multi-line box. Long text cannot be a filter.'), !!def.multiline, (v) => { if (v) { def.multiline = true; def.max = def.max && def.max > 255 ? def.max : 5000; } else { delete def.multiline; if (def.max > 255) def.max = 255; } }));
      parts.push(toggleRow(__('Required'), __('Entries cannot be saved without a value.'), !!def.required, (v) => { if (v) def.required = true; else delete def.required; }));
      if (kind === 'node' && ['text', 'richtext', 'list', 'json', 'object', 'component', 'dynamic', 'media'].includes(def.kind) && !def.secret) parts.push(toggleRow(__('Translatable'), (state.languages || []).length > 1 ? sprintf(__('Editors can write it in %s.'), state.languages.slice(1).map((l) => l.name).join(', ')) : __('Add languages under Settings → Languages to translate it.'), !!def.translatable, (v) => { if (v) def.translatable = true; else delete def.translatable; }));
      if (kind === 'node' && ['text', 'enum'].includes(def.kind) && !def.secret) parts.push(toggleRow(__('Use as title'), __('Shown as the entry name in lists, links and search.'), isTitle, (v) => { isTitle = v; }));
      if (!['object', 'component', 'dynamic', 'json', 'media'].includes(def.kind) && !def.secret) parts.push(defaultEditor());
      return parts;
    }

    function valuesEditor() {
      const box = h('div', { class: 'mx-chips', style: { border: '1px solid var(--mx-border-strong)', padding: '4px 6px' } });
      const add = input('', { placeholder: __('Add option and press Enter'), style: { border: 0, width: '200px', height: '28px', flex: 1 } });
      const draw2 = () => fill(box, ...(def.values || []).map((v, i) => h('span', { class: 'mx-chip' }, v, h('button', { type: 'button', onclick: () => { def.values.splice(i, 1); draw(); } }, icon('x', 12)))), add);
      add.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); const v = add.value.trim(); if (v && !(def.values || []).includes(v)) { def.values = (def.values || []).concat([v]); } add.value = ''; draw(); content.querySelector('input[placeholder="Add option and press Enter"]')?.focus(); } });
      draw2();
      return field(__('Options'), box, { hint: __('Renaming an option creates a new value; old entries keep the old one.') });
    }

    function nestedEditor() {
      def.fields = def.fields || {};
      const box = h('div', { class: 'mx-stack', style: { gap: '6px' } });
      const draw2 = () => fill(box, ...Object.entries(def.fields).map(([n, d]) => h('div', { class: 'mx-row' },
        kindIcon(d, 24), input(n, { code: true, style: { width: '160px' }, onchange: (e) => { const nn = e.target.value.trim(); if (!nn || nn === n) return; const next = {}; Object.entries(def.fields).forEach(([a, b]) => { next[a === n ? nn : a] = b; }); def.fields = next; draw2(); } }),
        select(KINDS.filter((x) => ['text', 'richtext', 'number', 'bool', 'time', 'enum', 'media', 'json'].includes(x.id)).map((x) => [x.id, x.name]), d.kind, { style: { width: '150px' }, onchange: (e) => { def.fields[n] = clone(KINDS.find((x) => x.id === e.target.value).def); draw2(); } }),
        input(d.label || '', { placeholder: __('Label'), onchange: (e) => { d.label = e.target.value; } }),
        button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { delete def.fields[n]; draw2(); } }))),
        button(__('Add sub-field'), { small: true, icon: 'plus', onClick: () => { let i = 1; while (def.fields['field' + i]) i++; def.fields['field' + i] = { kind: 'text', max: 255 }; draw2(); } }));
      draw2();
      return field(__('Fields in this group'), box);
    }

    function defaultEditor() {
      let control;
      if (def.kind === 'bool') control = select([['', __('No default')], ['true', __('On')], ['false', __('Off')]], def.default === undefined ? '' : String(def.default), { onchange: (e) => { if (e.target.value === '') delete def.default; else def.default = e.target.value === 'true'; } });
      else if (def.kind === 'enum') control = select([['', __('No default')]].concat((def.values || []).map((v) => [v, v])), def.default ?? '', { onchange: (e) => { if (e.target.value === '') delete def.default; else def.default = e.target.value; } });
      else if (def.kind === 'number') control = input(def.default ?? '', { type: 'number', step: 'any', onchange: (e) => { if (e.target.value === '') delete def.default; else def.default = Number(e.target.value); } });
      else if (def.kind === 'list') return null;
      else control = input(def.default ?? '', { onchange: (e) => { if (e.target.value === '') delete def.default; else def.default = e.target.value; } });
      return field(__('Default value'), control, { hint: __('Used when a new entry leaves this empty.') });
    }

    function validation() {
      const parts = [];
      if (['text', 'richtext'].includes(def.kind) || (def.kind === 'list' && def.of === 'text')) {
        if (def.kind !== 'list') parts.push(h('div', { class: 'mx-grid cols-2' }, field(__('Minimum length'),input(def.min ?? '', { type: 'number', min: 0, onchange: setNum('min') })), field(__('Maximum length'), input(def.max ?? '', { type: 'number', min: 1, onchange: setNum('max') }), { hint: __('Up to 256 to allow a filter.') })));
        parts.push(field(__('Pattern'),input(def.pattern || '', { code: true, placeholder: '^[A-Z]{3}-\\d+$', onchange: (e) => { if (e.target.value) def.pattern = e.target.value; else delete def.pattern; } }), { help: __('A regular expression values must match.') }));
        parts.push(field(__('Clean up values'), h('div', { class: 'mx-row wrap' }, [['trim', __('Trim spaces')], ['lower', __('lower case')], ['upper', __('UPPER CASE')], ['slug', __('slug-format')]].map(([step, text]) => h('label', { class: 'mx-check' },
          h('input', { type: 'checkbox', checked: (def.normalise || []).includes(step), onchange: (e) => { def.normalise = (def.normalise || []).filter((s) => s !== step); if (e.target.checked) def.normalise.push(step); if (!def.normalise.length) delete def.normalise; } }), text))), { help: __('Applied before saving, filtering and uniqueness checks.') }));
      }
      if (def.kind === 'number') {
        parts.push(h('div', { class: 'mx-grid cols-2' }, field(__('Minimum'), input(def.min ?? '', { type: 'number', step: 'any', onchange: setNum('min') })), field(__('Maximum'),input(def.max ?? '', { type: 'number', step: 'any', onchange: setNum('max') }))));
        parts.push(toggleRow(__('Whole numbers only'), __('Refuse decimals.'), !!def.integer, (v) => { if (v) def.integer = true; else delete def.integer; }));
      }
      if (['list', 'dynamic'].includes(def.kind)) parts.push(h('div', { class: 'mx-grid cols-2' }, field(__('Minimum items'), input(def.min ?? '', { type: 'number', min: 0, onchange: setNum('min') })), field(__('Maximum items'), input(def.max ?? '', { type: 'number', min: 1, onchange: setNum('max') }), { hint: def.index ? __('At most 64 when used as a filter.') : null })));
      if (def.kind === 'json') parts.push(field(__('Maximum size in bytes'),input(def.max ?? '', { type: 'number', min: 1, onchange: setNum('max') })));
      return parts.length ? parts : [h('p', { class: 'mx-muted' }, __('This field type has no extra validation.'))];
    }

    function behaviour() {
      const parts = [];
      const filterable = ['text', 'number', 'bool', 'time', 'enum', 'id', 'media'].includes(def.kind === 'list' ? def.of : def.kind) && !def.secret && !(def.kind === 'text' && (def.multiline || def.max > 256));
      const searchable = ['text', 'richtext'].includes(def.kind) && !def.secret;
      if (kind === 'node') {
        if (filterable) parts.push(toggleRow(__('Filter by this field'), __('Makes lists filtered or sorted by this field instant. Adds a little work to each save.'), def.index === true, (v) => { if (v) def.index = true; else if (def.index === true) delete def.index; draw(); }));
        if (searchable) parts.push(toggleRow(__('Searchable'), __('Include in full-text search.'), !!(def.index && def.index.kind === 'fulltext'), (v) => { if (v) def.index = { kind: 'fulltext' }; else if (def.index && def.index.kind === 'fulltext') delete def.index; draw(); }));
        if (filterable && def.kind !== 'list') parts.push(toggleRow(__('Unique'), __('Refuse two entries with the same value. Also allows lookups by this value.'), unique, (v) => { unique = v; }));
        if (!filterable && !searchable) parts.push(h('p', { class: 'mx-muted' }, __('Fields of this type cannot be filtered or searched.')));
      }
      const pro = hasPro('fieldAccess');
      parts.push(toggleRow(__('Hidden'), pro ? __('Only administrators and people with full access see this field in the API.') : __('Only administrators see this field in the API.'),!!def.hidden, (v) => { if (v) def.hidden = true; else delete def.hidden; }));
      if (def.kind === 'text') {
        parts.push(field(__('Secret'), select([['', __('Not secret')], ['hash', __('Hashed: verify only, never readable')], ['seal', hasPro('sealed') ? __('Sealed: encrypted, readable with full access') : __('Sealed: encrypted, readable with full access (Pro)')]], def.secret || '', { onchange: (e) => {
          if (e.target.value === 'seal' && !hasPro('sealed')) { e.target.value = def.secret || ''; navigate('#/pro?feature=sealed'); return; }
          if (e.target.value) {
            def.secret = e.target.value;
            delete def.translatable;
            delete def.index;
            unique = false;
            draft.unique = (draft.unique || []).filter((u) => !(u.fields.length === 1 && u.fields[0] === name));
          } else delete def.secret;
          draw();
        } }), { help: __('Secrets are redacted in history, webhooks and exports and cannot be filtered.') }));
      }
      return parts;
    }

    function draw() {
      fill(content, 
        h('div', { class: 'mx-tabs' }, [['basic', __('Basic')], ['validation', __('Validation')], ['behaviour', __('Filtering & privacy')]].map(([id, text]) => h('button', { type: 'button', class: 'mx-tab' + (inner === id ? ' is-active' : ''), onclick: () => { inner = id; draw(); } }, text))),
        h('div', { class: 'mx-stack', style: { gap: '14px' } }, inner === 'basic' ? basic() : inner === 'validation' ? validation() : behaviour()));
    }
    draw();

    const apply = (handle) => {
      if (!/^[a-z][a-zA-Z0-9]{0,63}$/.test(name)) { fail(new Error(__('The API name starts with a lowercase letter and uses only letters and digits, like coverImage'))); inner = 'basic'; draw(); return; }
      if (RESERVED.includes(name)) { fail(new Error(sprintf(__('%s is reserved; choose another API name'), name))); return; }
      if (name !== existingName && (draft.fields[name] || (draft.relations || {})[name])) { fail(new Error(sprintf(__('There is already a field called %s'), name))); return; }
      if (def.kind === 'enum' && !(def.values || []).length) { fail(new Error(__('Add at least one option'))); return; }
      if (def.kind === 'component' && !def.component) { fail(new Error(__('Choose a component'))); return; }
      if (!def.label) delete def.label;
      const next = {};
      if (isNew) { Object.assign(next, draft.fields); next[name] = def; }
      else Object.entries(draft.fields).forEach(([n, d]) => { next[n === existingName ? name : n] = n === existingName ? def : d; });
      draft.fields = next;
      if (!isNew && name !== existingName) {
        const prior = renames.find((r) => r.to === existingName);
        if (prior) prior.to = name; else renames.push({ op: 'rename', from: existingName, to: name });
        renameReferences(existingName, name);
      }
      if (kind === 'node') {
        draft.unique = (draft.unique || []).filter((u) => !(u.fields.length === 1 && (u.fields[0] === name || u.fields[0] === existingName)));
        if (unique) draft.unique.push({ fields: [name] });
        if (isTitle) draft.display = name;
        else if (draft.display === existingName || draft.display === name) delete draft.display;
      }
      handle.close();
      changed();
      drawBody();
    };
    modal({ title: isNew ? sprintf(__('New %s field'), k.name) : sprintf(__('%s field'), k.name), icon: k.icon, wide: true, body: content,
      actions: (handle) => [
        !isNew ? button(__('Delete field'), { danger: true, icon: 'trash', onClick: async () => {
          if (!(await confirmDialog({ title: sprintf(__('Delete %s?'), def.label || existingName), text: __('The field leaves the model. Values already saved stay in the database and come back if you add a field with the same API name.'), confirm: __('Delete field'), danger: true }))) return;
          delete draft.fields[existingName];
          draft.unique = (draft.unique || []).filter((u) => !u.fields.includes(existingName));
          draft.indexes = (draft.indexes || []).filter((ix) => !ix.fields.some((f) => f.replace(/^-/, '') === existingName));
          if (draft.display === existingName) delete draft.display;
          handle.close();
          changed();
          drawBody();
        } }) : null,
        h('div', { class: 'mx-spacer' }),
        button(__('Cancel'), { onClick: () => handle.close() }),
        button(isNew ? __('Add field') : __('Done'), { primary: true, onClick: () => apply(handle) }),
      ] });
  }

  function renameReferences(from, to) {
    const swap = (f) => f.replace(/^(-?)(.*)$/, (m0, d, n) => d + (n === from ? to : n));
    (draft.indexes || []).forEach((ix) => { ix.fields = ix.fields.map(swap); if (ix.where && from in ix.where) { ix.where[to] = ix.where[from]; delete ix.where[from]; } });
    (draft.unique || []).forEach((u) => { u.fields = u.fields.map((f) => (f === from ? to : f)); });
    Object.values(draft.lenses || {}).forEach((l) => {
      l.key = (l.key || []).map((f) => (f === from ? to : f));
      l.sort = (l.sort || []).map(swap);
      l.sum = (l.sum || []).map((f) => (f === from ? to : f));
      const inc = {};
      Object.entries(l.include || {}).forEach(([s, a]) => { inc[s === from ? to : s] = a; });
      l.include = inc;
    });
    if (draft.facets) {
      draft.facets.fields = (draft.facets.fields || []).map((f) => (f === from ? to : f));
      draft.facets.ranges = (draft.facets.ranges || []).map((f) => (f === from ? to : f));
      draft.facets.scopes = (draft.facets.scopes || []).map((f) => (f === from ? to : f));
      if (draft.facets.where && from in draft.facets.where) { draft.facets.where[to] = draft.facets.where[from]; delete draft.facets.where[from]; }
    }
  }

  function relationDialog(existing) {
    const isNew = existing === null;
    const def = isNew ? { to: [], cardinality: 'one', mustExist: true } : clone(draft.relations[existing]);
    let name = existing || '';
    let touched = !isNew;
    const content = h('div', { class: 'mx-stack', style: { gap: '16px' } });
    const nameIn = input(name, { code: true, placeholder: 'author', autofocus: true });
    const labelIn = input(def.label || '', { placeholder: __('Author') });
    labelIn.addEventListener('input', () => { def.label = labelIn.value; if (!touched) { name = slugify(labelIn.value); nameIn.value = name; } });
    nameIn.addEventListener('input', () => { touched = true; name = nameIn.value.trim(); });
    const targets = models('node');
    const any = (def.to || []).includes('*');
    const mode = any ? 'any' : def.cardinality === 'one' ? 'one' : 'many';
    let current = mode;
    const pictures = { one: '●──○', many: '●══○○', any: '●──◇' };
    const draw = () => {
      fill(content, 
        h('div', { class: 'mx-grid cols-2' }, field(__('Label'), labelIn), field(__('API name'), nameIn, { help: __('Lowercase letters, digits and underscores. Used in relations and expand.') })),
        field(sprintf(__('Each %s links to'), (draft.singular || label(draft)).toLowerCase()),h('div', { class: 'mx-cardinality', style: { gridTemplateColumns: 'repeat(3, 1fr)' } }, [['one', __('One entry'), __('An article has one author')], ['many', __('Many entries'), __('A product has many categories')], ['any', __('Entries of any model'), __('Related content of any kind')]].map(([id, text, ex]) =>
          h('button', { type: 'button', class: current === id ? 'is-active' : '', onclick: () => { current = id; if (id === 'any') { def.to = ['*']; def.cardinality = 'many'; } else { def.to = (def.to || []).filter((t) => t !== '*'); def.cardinality = id; } draw(); } },
            h('span', { class: 'mx-mono', style: { fontSize: '15px', letterSpacing: '1px' } }, pictures[id]), h('strong', {}, text), h('span', { class: 'mx-faint', style: { fontWeight: 400 } }, ex))))),
        current !== 'any' ? field(__('Of model'), select([['', __('Choose…')]].concat(targets.map((t) => [t.type, emojiOf(t) + ' ' + label(t)])).concat([[type, sprintf(__('%s (this model)'), emojiOf(draft) + ' ' + (label(draft) || type))]]).filter((o, i, all) => all.findIndex((x) => x[0] === o[0]) === i), (def.to || [])[0] || '', { onchange: (e) => { def.to = e.target.value ? [e.target.value] : []; } })) : null,
        h('div', { class: 'mx-row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', { style: { fontWeight: 550 } }, __('Must exist')), h('div', { class: 'mx-hint' }, __('Refuse links to entries that do not exist.'))), switchControl(def.mustExist !== false, (v) => { def.mustExist = v; }, __('Must exist'))),
        current !== 'one' ? h('div', { class: 'mx-row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', { style: { fontWeight: 550 } }, __('Keep order')), h('div', { class: 'mx-hint' }, __('Remember the order editors choose, for curated lists.'))), switchControl(!!def.ordered, (v) => { if (v) def.ordered = true; else delete def.ordered; }, __('Keep order'))) : null,
        h('div', { class: 'mx-callout is-info' }, icon('info', 16), h('div', {}, sprintf(__('The other side does not need a field: read backlinks with %s.'), 'GET edges/{id}/' + (name || 'relation') + '?dir=in'))));
    };
    draw();
    modal({ title: isNew ? __('New relation') : __('Relation'), icon: 'relation', wide: true, body: content,
      actions: (handle) => [
        !isNew ? button(__('Delete relation'), { danger: true, icon: 'trash', onClick: async () => {
          if (!(await confirmDialog({ title: sprintf(__('Delete %s?'), existing), text: __('Links already saved stay in the database but are no longer shown or returned.'), confirm: __('Delete relation'), danger: true }))) return;
          delete draft.relations[existing];
          handle.close();
          changed();
          drawBody();
        } }) : null,
        h('div', { class: 'mx-spacer' }),
        button(__('Cancel'), { onClick: () => handle.close() }),
        button(isNew ? __('Add relation') : __('Done'), { primary: true, onClick: () => {
          if (!/^[a-z][a-z0-9_]{0,63}$/.test(name)) { fail(new Error(__('The API name uses lowercase letters, digits and underscores, like author'))); return; }
          if (!(def.to || []).length) { fail(new Error(__('Choose which model it links to'))); return; }
          if (name !== existing && (draft.relations[name] || draft.fields[name])) { fail(new Error(sprintf(__('There is already a field called %s'), name))); return; }
          if (!def.label) delete def.label;
          const next = {};
          if (isNew) { Object.assign(next, draft.relations); next[name] = def; } else Object.entries(draft.relations).forEach(([n, d]) => { next[n === existing ? name : n] = n === existing ? def : d; });
          draft.relations = next;
          handle.close();
          changed();
          drawBody();
        } }),
      ] });
  }

  function filtersTab() {
    const singles = Object.entries(draft.fields).filter(([, d]) => d.index === true);
    const searchables = Object.entries(draft.fields).filter(([, d]) => d.index && d.index.kind === 'fulltext');
    const filterable = Object.keys(draft.fields).filter((n) => ['text', 'number', 'bool', 'time', 'enum', 'id', 'media'].includes(draft.fields[n].kind) && !draft.fields[n].secret)
      .concat(Object.keys(draft.relations).filter((r) => draft.relations[r].cardinality === 'one')).concat(['created', 'updated']);
    const cost = 1 + singles.length + (draft.indexes || []).length + (draft.unique || []).length + searchables.length;
    const build = (key) => (info.builds || {})[key];
    const status = (key) => {
      const b = build(key);
      if (!b) return badge(__('Ready'), 'success');
      if (b.state === 'failed') return h('span', { class: 'mx-row' }, badge(__('Failed'), 'danger'), h('span', { class: 'mx-small mx-muted' }, b.error), button(__('Retry'), { small: true, onClick: async () => { const [s, n] = key.split(':'); try { await api('POST', 'types/' + type + '/builds/' + s + '/' + n + '/retry'); toast(__('Rebuilding')); ctx.render(); } catch (e) { fail(e); } } }));
      return badge(__('Building…'), 'warning');
    };
    const compositeRows = (draft.indexes || []).map((ix, i) => {
      const chips = h('div', { class: 'mx-row wrap' });
      const drawChips = () => fill(chips, ...ix.fields.map((f, j) => h('span', { class: 'mx-chip' },
        h('button', { type: 'button', title: __('Toggle direction'), onclick: () => { ix.fields[j] = f.startsWith('-') ? f.slice(1) : '-' + f; changed(); drawChips(); } }, icon(f.startsWith('-') ? 'arrowDown' : 'arrowUp', 12)),
        titleCase(f.replace(/^-/, '')), h('button', { type: 'button', onclick: () => { ix.fields.splice(j, 1); changed(); drawChips(); } }, icon('x', 12)))),
      ix.fields.length < 4 ? (() => { const s = select([['', __('+ field')]].concat(filterable.filter((f) => !ix.fields.some((x) => x.replace(/^-/, '') === f)).map((f) => [f, titleCase(f)])), '', { style: { width: '130px', height: '28px' }, onchange: (e) => { if (e.target.value) { ix.fields.push(e.target.value); changed(); drawChips(); } } }); return s; })() : null);
      drawChips();
      const name = ix.name || ix.fields.map((f) => f.replace(/^-/, '')).join('_');
      return h('div', { class: 'mx-fieldrow', style: { cursor: 'default', alignItems: 'flex-start' } }, h('span', { class: 'mx-kind-icon', style: { background: '#0ea5e9' } }, icon('filter', 15)),
        h('div', { class: 'mx-stack', style: { flex: 1, gap: '8px' } }, chips,
          h('div', { class: 'mx-row' }, input(ix.name || '', { placeholder: __('Name (optional)'), code: true, style: { width: '200px', height: '28px' }, onchange: (e) => { if (e.target.value) ix.name = e.target.value.trim(); else delete ix.name; changed(); } }),
            input(ix.where ? JSON.stringify(ix.where) : '', { placeholder: __('Only when, for example {"status":["published"]}'), code: true, style: { height: '28px' }, onchange: (e) => { if (!e.target.value.trim()) { delete ix.where; changed(); return; } try { ix.where = JSON.parse(e.target.value); changed(); } catch (err) { fail(new Error(__('Only when must be JSON like {"status": ["published"]}'))); } } }))),
        h('div', { class: 'mx-stack', style: { alignItems: 'flex-end', gap: '6px' } }, status('idx:' + name), button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { draft.indexes.splice(i, 1); changed(); drawBody(); } })));
    });
    return h('div', {},
      h('div', { class: 'mx-callout', style: { marginBottom: '24px' } }, icon('gauge', 18),
        h('div', { style: { flex: 1 } }, h('div', { style: { fontWeight: 600 } }, sprintf(__('Each save does %d small writes (limit 64)'), cost)), h('div', { class: 'mx-muted mx-small' }, __('Filters and search are prepared on every save, so reads stay instant at any size. Only add the ones your site uses.'))),
        h('div', { class: 'mx-progress', style: { width: '140px', alignSelf: 'center' } }, h('div', { style: { width: Math.min(100, cost / 64 * 100) + '%' } }))),
      h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Single-field filters')), helpDot(__('Turn on "Filter by this field" in a field to add it here.'))),
        singles.length ? h('div', { class: 'mx-fieldlist' }, singles.map(([n, d]) => h('div', { class: 'mx-fieldrow', onclick: () => fieldDialog(n) }, kindIcon(d), h('div', {}, h('div', { class: 'mx-fieldrow-name' }, d.label || titleCase(n)), h('div', { class: 'mx-fieldrow-meta mx-mono' }, 'find/' + type + '/' + n + '?eq[' + n + ']=…')), h('div', { class: 'mx-fieldrow-badges' }, status('idx:' + n)))))
          : h('p', { class: 'mx-muted' }, __('No field is filterable yet. Open a field and turn on "Filter by this field".'))),
      h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Combined filters')), h('div', { class: 'mx-spacer' }),
        button(__('Add combined filter'), { small: true, icon: 'plus', disabled: (draft.indexes || []).length >= 4, onClick: () => { draft.indexes.push({ fields: [] }); changed(); drawBody(); } })),
        h('div', { class: 'mx-section-text' }, __('Answer questions like "published, newest first" in one step. Fill equality from the left, then a range on the next field. Up to 4.')),
        compositeRows.length ? h('div', { class: 'mx-fieldlist' }, compositeRows) : null),
      h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Unique values')), h('div', { class: 'mx-spacer' }),
        button(__('Add rule'), { small: true, icon: 'plus', onClick: () => { draft.unique.push({ fields: [], within: 'scope' }); changed(); drawBody(); } })),
        h('div', { class: 'mx-fieldlist' }, (draft.unique || []).map((u, i) => h('div', { class: 'mx-fieldrow', style: { cursor: 'default' } }, h('span', { class: 'mx-kind-icon', style: { background: '#10b981' } }, icon('fingerprint', 15)),
          h('div', { class: 'mx-row wrap', style: { flex: 1 } }, u.fields.map((f, j) => h('span', { class: 'mx-chip' }, titleCase(f), h('button', { type: 'button', onclick: () => { u.fields.splice(j, 1); changed(); drawBody(); } }, icon('x', 12)))),
            select([['', __('+ field')]].concat(Object.keys(draft.fields).filter((f) => !u.fields.includes(f) && !draft.fields[f].secret && ['text', 'number', 'bool', 'time', 'enum', 'id', 'media'].includes(draft.fields[f].kind)).map((f) => [f, titleCase(f)])), '', { style: { width: '130px', height: '28px' }, onchange: (e) => { if (e.target.value) { u.fields.push(e.target.value); changed(); drawBody(); } } }),
            select([['scope', __('across the site')], ['parent', __('within the same parent')]], u.within || 'scope', { style: { width: '190px', height: '28px' }, onchange: (e) => { u.within = e.target.value; changed(); } })),
          status('uniq:' + (u.name || u.fields.join('_'))), button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { draft.unique.splice(i, 1); changed(); drawBody(); } }))))),
      h('div', { class: 'mx-section' }, h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Full-text search'))),
        searchables.length ? h('div', { class: 'mx-row wrap' }, searchables.map(([n, d]) => h('span', { class: 'mx-row' }, badge(d.label || titleCase(n), 'info'), status('text:' + n))), searchables.length > 2 ? badge(__('At most 2 searchable fields'), 'danger') : null)
          : h('p', { class: 'mx-muted' }, __('Turn on "Searchable" in up to two text or rich text fields.'))));
  }

  function accessTab() {
    const roles = state.roles || {};
    draft.access = draft.access || {};
    const actions = kind === 'kv' ? [['read', __('See')], ['update', __('Change')], ['delete', __('Delete')]] : [['read', __('See entries')], ['create', __('Create')], ['update', __('Edit')], ['delete', __('Delete')], ['full', __('See hidden fields')]];
    const columns = [['public', __('Everyone'), __('Anyone, without logging in. Use this for content your website or app shows to visitors.')], ['authenticated', __('Logged-in users'), __('Anyone with an account on this site.')]]
      .concat(Object.entries(roles).filter(([r]) => r !== 'administrator').map(([r, n]) => ['role:' + r, n, sprintf(__('People with the %s role.'), n)]));
    const has = (action, rule) => (draft.access[action] || []).includes(rule);
    const toggle = (action, rule, on) => { const list = (draft.access[action] || []).filter((x) => x !== rule); if (on) list.push(rule); draft.access[action] = list; changed(); };
    const custom = (action) => (draft.access[action] || []).filter((r) => !columns.some((c) => c[0] === r));
    const presets = [
      [__('Public website'), __('Everyone can see; editors manage.'), { read: ['public'], create: ['role:editor'], update: ['role:editor'], delete: ['role:editor'] }],
      [__('Members only'), __('Logged-in users can see; editors manage.'), { read: ['authenticated'], create: ['role:editor'], update: ['role:editor'], delete: ['role:editor'] }],
      [__('Private'), __('Only administrators.'), { read: [], create: [], update: [], delete: [] }],
    ];
    const advancedCount = actions.reduce((n, [a]) => n + custom(a).length, 0);
    const advanced = h('details', { class: 'mx-card', style: { marginTop: '16px' }, open: advancedCount ? true : null },
      h('summary', { style: { padding: '14px 16px', cursor: 'pointer', fontWeight: 600 } }, __('Advanced: allow by WordPress permission'), advancedCount ? ' (' + advancedCount + ')' : ''),
      h('div', { class: 'mx-card-body mx-stack' },
        h('p', { class: 'mx-muted mx-small' }, __('Most sites never need this. Use it when a plugin adds its own permission (for example a membership or shop plugin) and you want everyone who has it to get access, whatever their role.')),
        actions.map(([action, text]) => {
          const lockedFull = action === 'full' && !hasPro('fieldAccess');
          const cell = h('div', { class: 'mx-cap-cell' });
          const draw = () => fill(cell, custom(action).map((cap) => h('span', { class: 'mx-chip' }, capLabel(cap), h('button', { type: 'button', 'aria-label': __('Remove'), onclick: () => { toggle(action, cap, false); draw(); } }, icon('x', 12)))),
            lockedFull ? null : (() => { const add = button(__('Add permission'),{ small: true, ghost: true, icon: 'plus' }); add.addEventListener('click', () => capabilityPicker(add, custom(action), (cap) => { toggle(action, cap, true); draw(); })); return add; })());
          draw();
          return h('div', { class: 'mx-row', style: { alignItems: 'flex-start' } }, h('div', { style: { width: '150px', paddingTop: '4px', fontWeight: 550 } }, text), cell);
        })));
    return h('div', {},
      h('div', { class: 'mx-section-text' }, __('Tick who may do what. Administrators can always do everything, and an empty row means only administrators.')),
      h('div', { class: 'mx-row wrap', style: { marginBottom: '14px' } }, h('span', { class: 'mx-small mx-muted' }, __('Quick setup:')), presets.map(([name, hint, rules]) => tip(button(name, { small: true, onClick: () => {
        Object.entries(rules).forEach(([a, list]) => { draft.access[a] = list.filter((r) => !r.startsWith('role:') || roles[r.slice(5)]).concat(custom(a)); });
        changed();
        drawBody();
      } }), hint))),
      h('div', { class: 'mx-table-wrap' }, h('table', { class: 'mx-table' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), columns.map(([, n, hint]) => h('th', { style: { textAlign: 'center' } }, h('span', { class: 'mx-th' }, n, helpDot(hint)))))),
        h('tbody', {}, actions.map(([action, text]) => {
          const lockedFull = action === 'full' && !hasPro('fieldAccess');
          return h('tr', { style: { cursor: 'default' } },
            h('td', { class: 'mx-cell-title' }, h('span', { class: 'mx-row' }, text, action === 'full' ? helpDot(__('Fields marked hidden or sealed are shown only to the people ticked here.')) : null, lockedFull ? proBadge() : null)),
            columns.map(([rule]) => h('td', { style: { textAlign: 'center' } }, (action === 'full' && rule === 'public') ? h('span', { class: 'mx-faint' }, '—') : h('input', { type: 'checkbox', 'aria-label': sprintf(__('%1$s: %2$s'), text, rule), disabled: lockedFull || null, checked: has(action, rule), onchange: (e) => toggle(action, rule, e.target.checked) }))));
        })))),
      advanced,
      kind === 'node' && has('read', 'public') && state.urls.fast ? h('div', { class: 'mx-callout is-info', style: { marginTop: '16px' } }, icon('zap', 16), h('div', {}, __('Public models are also served by the fast endpoint:') + ' ',h('code', {}, 'fast.php/items/' + type))) : null);
  }

  function publishingSection() {
    const enums = Object.keys(draft.fields).filter((f) => draft.fields[f].kind === 'enum' && (draft.fields[f].values || []).includes('published'));
    const on = !!(draft.publishing && draft.publishing.field);
    return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, icon('eye', 16), h('div', { class: 'mx-card-title' }, __('Drafts & publishing')), h('div', { class: 'mx-spacer' }),
      switchControl(on, (v) => {
        if (v) {
          if (!enums.length) {
            draft.fields.status = Object.assign({ kind: 'enum', values: ['draft', 'published'], default: 'draft', index: true, label: __('Status') }, draft.fields.status && draft.fields.status.kind === 'enum' ? draft.fields.status : {});
            if (!draft.fields.status.values.includes('published')) draft.fields.status.values.push('published');
            draft.fields.status.index = true;
          }
          const f = enums[0] || 'status';
          draft.fields[f].index = true;
          draft.publishing = { field: f };
        } else delete draft.publishing;
        changed();
        drawBody();
      }, __('Drafts & publishing'))),
      h('div', { class: 'mx-card-body mx-stack' },
        h('p', { class: 'mx-muted mx-small' }, __('Entries are drafts until their status is "published". Visitors, API keys and the website only see published entries; editors see everything.')),
        on && enums.length > 1 ? field(__('Status field'),select(enums.map((f) => [f, draft.fields[f].label || titleCase(f)]), draft.publishing.field, { onchange: (e) => { draft.publishing.field = e.target.value; draft.fields[e.target.value].index = true; changed(); } })) : null,
        on ? h('div', { class: 'mx-row' }, badge(sprintf(__('Uses field: %s'), (draft.fields[draft.publishing.field] || {}).label || draft.publishing.field), 'accent')) : null,
        on ? (hasPro('schedule')
          ? field(__('Publish automatically at'), select([['', __('Off')]].concat(Object.keys(draft.fields).filter((f) => draft.fields[f].kind === 'time').map((f) => [f, draft.fields[f].label || titleCase(f)])).concat([['__new', __('+ Add a "Publish at" field')]]), draft.publishing.at || '', { onchange: (e) => {
            let v = e.target.value;
            if (v === '__new') { draft.fields.publishAt = { kind: 'time', label: __('Publish at'), index: true }; v = 'publishAt'; }
            if (v) { draft.publishing.at = v; draft.fields[v].index = true; } else delete draft.publishing.at;
            changed();
            drawBody();
          } }), { hint: __('Drafts whose date has passed go live within a minute.') })
          : h('div', { class: 'mx-row' }, icon('lock', 14), h('span', { class: 'mx-small mx-muted' }, __('Scheduled publishing')), h('a', { href: state.pro && state.pro.active ? '#/settings/license' : '#/pro?feature=schedule', class: 'mx-badge is-pro' }, __('Pro')))) : null));
  }

  function pagesSection() {
    const slugCandidates = Object.keys(draft.fields).filter((f) => draft.fields[f].kind === 'text' && !draft.fields[f].secret);
    const on = !!(draft.pages && draft.pages.base);
    const site = (state.site.url || '/').replace(/\/$/, '');
    return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, icon('globe', 16), h('div', { class: 'mx-card-title' }, __('Website pages')), h('div', { class: 'mx-spacer' }),
      switchControl(on, (v) => {
        if (v) {
          const slug = slugCandidates.find((f) => draft.fields[f].format === 'slug') || slugCandidates.find((f) => f === 'slug') || slugCandidates[0];
          if (!slug) { fail(new Error(__('Add a Slug field first; it becomes the page address.'))); drawBody(); return; }
          draft.pages = { base: slugify(label(draft) || type, '-'), slug };
          if (!(draft.unique || []).some((u) => u.fields.length === 1 && u.fields[0] === slug)) draft.unique = (draft.unique || []).concat([{ fields: [slug] }]);
        } else delete draft.pages;
        changed();
        drawBody();
      }, __('Website pages'))),
      h('div', { class: 'mx-card-body mx-stack' },
        h('p', { class: 'mx-muted mx-small' }, hasPro('blocks') ? __('Give every entry its own page on your site, using your theme. Lists can also be placed on any page with shortcodes or the Morphic blocks.') : __('Give every entry its own page on your site, using your theme. Lists can also be placed on any page with shortcodes; Pro adds Gutenberg blocks.')),
        on ? h('div', { class: 'mx-grid cols-2' },
          field(__('Address'), input(draft.pages.base, { code: true, onchange: (e) => { draft.pages.base = slugify(e.target.value, '-'); e.target.value = draft.pages.base; changed(); drawBody(); } }), { hint: site + '/' + draft.pages.base + '/…' }),
          field(__('Page address comes from'), select(slugCandidates.map((f) => [f, draft.fields[f].label || titleCase(f)]), draft.pages.slug, { onchange: (e) => { draft.pages.slug = e.target.value; if (!(draft.unique || []).some((u) => u.fields.length === 1 && u.fields[0] === e.target.value)) draft.unique = (draft.unique || []).concat([{ fields: [e.target.value] }]); changed(); } }), { hint: __('Made unique so every page has one address.') })) : null,
        on ? pageRoles() : null,
        on ? h('div', { class: 'mx-callout' }, icon('globe', 16), h('div', { class: 'mx-small' }, __('Pages use your theme\'s own post layout, header and footer.'), ' ', sprintf(__('Block themes: design them in Appearance → Editor → Templates → "Single item: %s".'), label(draft) || type), ' ', __('Classic themes can add'), ' ', h('code', {}, 'single-mx_' + type + '.php'), ' ', __('or'), ' ', h('code', {}, 'morphic-' + type + '.php'), '. ', h('a', { href: '#/help/website', style: { color: 'var(--mx-accent-text)' } }, __('How →')))) : null));
  }

  function pageRoles() {
    const names = Object.keys(draft.fields).filter((f) => !draft.fields[f].secret && f !== 'wpId');
    const of = (kinds) => [['', __('Automatic')]].concat(names.filter((f) => kinds.includes(draft.fields[f].kind)).map((f) => [f, draft.fields[f].label || titleCase(f)]));
    const set = (key) => (e) => { if (e.target.value) draft.pages[key] = e.target.value; else delete draft.pages[key]; changed(); };
    const shown = Array.isArray(draft.pages.fields) ? draft.pages.fields : null;
    const toggle = (f, on) => { const list = (shown || []).filter((x) => x !== f); if (on) list.push(f); if (list.length) draft.pages.fields = names.filter((n) => list.includes(n)); else delete draft.pages.fields; changed(); drawBody(); };
    return h('div', { class: 'mx-stack' },
      h('div', { class: 'mx-grid cols-3' },
        field(__('Featured image'), select(of(['media']), draft.pages.image || '', { onchange: set('image') })),
        field(__('Excerpt'), select(of(['text']), draft.pages.excerpt || '', { onchange: set('excerpt') })),
        field(__('Date'), select(of(['time']), draft.pages.date || '', { onchange: set('date') }))),
      field(__('Shown in the page body'),h('div', { class: 'mx-row wrap', style: { gap: '6px 14px' } }, names.map((f) => h('label', { class: 'mx-check mx-small' },
        h('input', { type: 'checkbox', checked: shown ? shown.includes(f) : false, onchange: (e) => toggle(f, e.target.checked) }), draft.fields[f].label || titleCase(f)))),
        { hint: shown ? __('Only the ticked fields are shown, in model order.') : __('Nothing ticked: every field except the title, address, status, image, excerpt, date and SEO is shown.') }));
  }

  function ensureWpId() {
    draft.fields.wpId = Object.assign({ kind: 'number', integer: true, label: __('WordPress id'), hidden: true }, draft.fields.wpId || {}, { index: true });
    if (!(draft.unique || []).some((u) => u.fields.length === 1 && u.fields[0] === 'wpId')) draft.unique = (draft.unique || []).concat([{ fields: ['wpId'] }]);
  }

  function wordpressSection() {
    const targets = [['post', __('Posts')], ['page', __('Pages')], ['user', __('Users')]]
      .concat((state.wp.postTypes || []).filter((t) => !['post', 'page'].includes(t.name)).map((t) => [t.name, t.label]))
      .concat((state.wp.taxonomies || []).map((t) => ['term:' + t.name, t.label]));
    const attached = !!(draft.attach && draft.attach.to);
    const row = (title, text, on, onChange, extra) => h('div', { style: { padding: '12px 0', borderBottom: '1px solid var(--mx-border)' } },
      h('div', { class: 'mx-row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', { style: { fontWeight: 600 } }, title), h('div', { class: 'mx-hint' }, text)), switchControl(on, onChange, title)), extra || null);
    return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, icon('plug', 16), h('div', { class: 'mx-card-title' }, __('WordPress'))),
      h('div', { class: 'mx-card-body', style: { paddingTop: 0 } },
        row(__('Settings page'), __('One entry only, like "Site settings" or "Footer". Read it with morphic_setting() or get_field(…, "option").'), !!draft.single, (v) => { if (v) draft.single = true; else delete draft.single; changed(); drawBody(); },
          draft.single ? h('label', { class: 'mx-check mx-small', style: { marginTop: '8px' } }, h('input', { type: 'checkbox', checked: !!draft.options, onchange: (e) => { if (e.target.checked) draft.options = true; else delete draft.options; changed(); } }), __('Answer get_field(…, "option") from this page')) : null),
        row(__('Add these fields to WordPress content'), __('Show this model as a box on posts, pages, products, users or categories, like ACF. Values are stored and filtered by Morphic.'), attached, (v) => { if (v) { draft.attach = { to: 'post' }; ensureWpId(); } else delete draft.attach; changed(); drawBody(); },
          attached ? field(__('Show on'), select(targets, draft.attach.to, { onchange: (e) => { draft.attach.to = e.target.value; changed(); } })) : null),
        row(__('Show in WordPress'), __('Mirror published entries as WordPress posts so SEO plugins, sitemaps, menus and site search include them. Theme code can use get_field() and get_post_meta().'), !!draft.bridge, (v) => { if (v) draft.bridge = true; else { delete draft.bridge; delete draft.bridgeMeta; } changed(); drawBody(); },
          draft.bridge ? h('label', { class: 'mx-check mx-small', style: { marginTop: '8px' } }, h('input', { type: 'checkbox', checked: !!draft.bridgeMeta, onchange: (e) => { if (e.target.checked) draft.bridgeMeta = true; else delete draft.bridgeMeta; changed(); } }), __('Also copy values into post meta, for plugins that read the database directly (uses more space)')) : null)));
  }

  function advancedTab() {
    const nodeTypes = models('node').map((m) => m.type);
    return h('div', { class: 'mx-stack', style: { gap: '22px', maxWidth: '720px' } },
      publishingSection(),
      pagesSection(),
      wordpressSection(),
      h('div', { class: 'mx-grid cols-2' },
        field(__('Singular name'),input(draft.singular || '', { placeholder: __('Article'), onchange: (e) => { if (e.target.value) draft.singular = e.target.value; else delete draft.singular; changed(); } })),
        field(__('Description'), input(draft.description || '', { onchange: (e) => { if (e.target.value) draft.description = e.target.value; else delete draft.description; changed(); } }))),
      field(__('Can be placed under'),h('div', { class: 'mx-row wrap' }, nodeTypes.map((t) => h('label', { class: 'mx-check mx-badge', style: { height: '28px', padding: '0 10px' } },
        h('input', { type: 'checkbox', checked: (draft.parent || []).includes(t), onchange: (e) => { draft.parent = (draft.parent || []).filter((x) => x !== t); if (e.target.checked) draft.parent.push(t); if (!draft.parent.length) delete draft.parent; changed(); drawBody(); } }), emojiOf(model(t)) + ' ' + label(model(t))))), { help: __('Entries can have a parent of these models, like chapters in a book or pages in a section.') }),
      (draft.parent || []).length ? h('div', { class: 'mx-grid cols-2' },
        field(__('Moving'), select([['', __('Default')], ['self', __('Entries can move to another parent')], ['parent', __('Entries stay under their parent (faster for huge trees)')]], draft.partition || '', { onchange: (e) => { if (e.target.value) draft.partition = e.target.value; else delete draft.partition; changed(); } })),
        field(__('Parent'), select([['', __('Optional')], ['1', __('Required')]], draft.parentRequired ? '1' : '', { onchange: (e) => { if (e.target.value) draft.parentRequired = true; else delete draft.parentRequired; changed(); } }))) : null,
      field(__('Maximum size of one entry'),input(draft.maxBytes || '', { type: 'number', placeholder: '262144', onchange: (e) => { if (e.target.value) draft.maxBytes = Number(e.target.value); else delete draft.maxBytes; changed(); } }), { hint: __('In bytes, up to 262144 (256 KB). Use media fields for files.') }),
      h('div', { class: 'mx-callout is-danger' }, icon('alert', 16), h('div', { style: { flex: 1 } }, h('div', { style: { fontWeight: 600 } }, __('Retire this model')), h('div', { class: 'mx-small' }, __('It disappears from the editor and the API. Its entries stay in the database.'))),
        button(__('Retire'),{ danger: true, onClick: retire })));
  }

  function kvTab() {
    return h('div', { class: 'mx-grid cols-3', style: { maxWidth: '760px' } },
      field(__('Largest value'),input(draft.maxValue || 65536, { type: 'number', onchange: (e) => { draft.maxValue = Number(e.target.value); changed(); } }), { hint: __('Bytes, up to 65536.') }),
      field(__('Default expiry'), input(draft.ttl || '', { placeholder: __('30m, 2h, 7d'),onchange: (e) => { if (e.target.value) draft.ttl = e.target.value; else delete draft.ttl; changed(); } }), { hint: __('Empty keeps values until deleted.') }),
      field(__('Counter shards'),input(draft.shards || 1, { type: 'number', min: 1, max: 64, onchange: (e) => { draft.shards = Number(e.target.value); changed(); } }), { help: __('Spread a very busy counter over several rows. Reads add them up.') }));
  }

  function lockedViews() {
    return h('div', { class: 'mx-upsell' }, h('div', { class: 'mx-row' }, h('div', { class: 'mx-section-title' }, __('Views')), proBadge()),
      h('p', { class: 'mx-muted', style: { margin: '8px 0 16px', maxWidth: '64ch' } }, __('Precomputed lists for your screens and APIs: group by author, sort by date, copy the author name and category title into every row, and keep live counts and sums. Reads take one step at any size.')),
      button(__('Learn about Pro'),{ pro: true, icon: 'sparkles', onClick: () => navigate('#/pro?feature=views') }));
  }

  function jsonTab() {
    const area = h('textarea', { class: 'mx-textarea is-code', rows: 24, spellcheck: 'false' });
    area.value = JSON.stringify(draft, null, 2);
    return h('div', { class: 'mx-stack' },
      h('div', { class: 'mx-section-text' }, __('The full definition of this model. Edit it directly if you prefer, then apply and save. Renames made here are not tracked; use the field editor to rename safely.')),
      area,
      h('div', { class: 'mx-row' }, button(__('Copy'), { icon: 'copy', onClick: () => ctx.copy(area.value) }), h('div', { class: 'mx-spacer' }), button(__('Apply JSON'),{ primary: true, onClick: () => {
        try {
          const parsed = JSON.parse(area.value);
          Object.keys(draft).forEach((k) => delete draft[k]);
          Object.assign(draft, parsed, { type, kind });
          toast(__('Applied. Save to keep it.'));
          changed();
          drawBody();
        } catch (error) { fail(new Error(sprintf(__('Not valid JSON: %s'), error.message))); }
      } })));
  }

  function tightenedRules() {
    const sourceName = (n) => (renames.find((r) => r.to === n) || { from: n }).from;
    const uniqueFieldNames = (list) => (list || []).map((u) => (Array.isArray(u) ? u : u.fields)).filter((f) => f.length === 1).map((f) => f[0]);
    const wasUnique = uniqueFieldNames(original.unique);
    const lines = [];
    Object.keys(draft.fields).forEach((n) => {
      const def = draft.fields[n];
      if (def.required && !(original.fields[sourceName(n)] || {}).required) lines.push(sprintf(__('Some existing entries may have no value for %s. They will need one the next time they are saved.'), def.label || titleCase(n)));
    });
    uniqueFieldNames(draft.unique).forEach((n) => {
      if (!wasUnique.includes(sourceName(n))) lines.push(sprintf(__('Duplicates of %s may exist among existing entries. They will need a unique value the next time they are saved.'), draft.fields[n].label || titleCase(n)));
    });
    return lines;
  }

  async function save() {
    const manifest = clone(draft);
    if (manifest.indexes) manifest.indexes = manifest.indexes.filter((ix) => ix.fields.length >= 2);
    if (manifest.unique) manifest.unique = manifest.unique.filter((u) => u.fields.length);
    if (renames.length && !(await confirmDialog({ title: sprintf(_n('Rename %d field?', 'Rename %d fields?', renames.length), renames.length), text: sprintf(__('%s. Existing entries are upgraded automatically; API clients will see the new names.'), renames.map((r) => r.from + ' → ' + r.to).join(', ')), confirm: __('Save and rename') }))) return;
    const tightened = tightenedRules();
    if (tightened.length && !(await confirmDialog({ title: __('Save stricter rules?'), text: tightened.join(' '), confirm: __('Save anyway') }))) return;
    try {
      const saved = await api('PUT', 'types/' + type, { manifest, steps: renames, base: original.v });
      await refresh();
      toast(sprintf(__('Saved as version %s'), saved.v));
      ctx.render();
    } catch (error) {
      if (error.field) {
        const top = error.field.split('.')[0];
        tab = top === 'indexes' || top === 'unique' ? 'filters' : top === 'access' ? 'access' : top === 'parent' || top === 'partition' || top === 'maxBytes' ? 'advanced' : top === 'lenses' || top === 'facets' ? (ctx.ext.modelSections.find((x) => x.id === (top === 'lenses' ? 'views' : 'facets')) || {}).id || tab : 'fields';
        drawTabs();
        drawBody();
      }
      fail(error);
    }
  }

  async function retire() {
    if (!(await confirmDialog({ title: sprintf(__('Retire %s?'), label(draft) || type), text: __('It disappears from the editor and the API. Entries stay in the database. Other models that link to it must be changed first.'), confirm: __('Retire'), danger: true }))) return;
    try { await api('DELETE', 'types/' + type); await refresh(); toast(__('Retired')); navigate('#/models'); } catch (error) { fail(error); }
  }

  drawHead();
  drawTabs();
  drawBody();
  wrap.append(head, tabBar, body);
  ctx.onSave(() => { if (isDirty()) save(); });
  ctx.onLeave(async () => {
    if (!isDirty()) return true;
    const leave = await confirmDialog({ title: __('Leave without saving?'), text: __('Your model changes are not saved yet. Leaving now drops them.'), confirm: __('Leave'), danger: true });
    if (leave) window.removeEventListener('beforeunload', unloadGuard);
    return leave;
  });
  return wrap;
}
