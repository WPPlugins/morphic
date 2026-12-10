import * as core from './core.js';
import * as fields from './fields.js';
import { __, sprintf, fill, h, icon, state, cfg, refresh, models, label, emojiOf, navigate, menu, theme, applyTheme, overlay, closeOverlays, shortcut, hasPro, fail, tip } from './core.js';
import { GUIDES } from './guides.js';
import { languageButton } from './langswitch.js';

const app = document.getElementById('morphic-app');
const ext = { contentNav: [], routes: {}, entryPanels: [], entryAside: [], modelSections: [], settingsTabs: [], homeCards: [], templates: [], bulkActions: [] };
let crumbs = [];
let saveHandler = null;
let leaveGuard = null;
let shownHash = location.hash;
let guardOpen = false;
let collapsed = localStorage.getItem('morphic.sidebar') === 'collapsed';


const ctx = Object.assign({}, core, fields, {
  ext,
  setCrumbs: (list) => { crumbs = list; drawTopbar(); },
  onSave: (fn) => { saveHandler = fn; },
  onLeave: (fn) => { leaveGuard = fn; },
  guides: GUIDES,
  render: () => route(),
});

const views = {
  home: () => import('./views/home.js'),
  collection: () => import('./views/collection.js'),
  entry: () => import('./views/entry.js'),
  models: () => import('./views/models.js'),
  api: () => import('./views/api.js'),
  help: () => import('./views/help.js'),
  settings: () => import('./views/settings.js'),
  pro: () => import('./views/pro.js'),
  migrate: () => import('./views/migrate.js'),
};

const shell = {
  sidebar: h('aside', { class: 'mx-sidebar' }),
  topbar: h('header', { class: 'mx-topbar' }),
  view: h('main', { class: 'mx-view' }),
};

function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query || '') };
}

function navItem({ href, iconName, emoji, text, count, active, lock, onClick, badgeEl }) {
  const el = h('a', { class: 'mx-nav-item' + (active ? ' is-active' : ''), href: href || '#', onclick: onClick ? (e) => { e.preventDefault(); onClick(); } : null },
    emoji ? h('span', { class: 'mx-emoji' }, emoji) : icon(iconName, 16), h('span', { class: 'mx-truncate' }, text),
    count !== undefined && count !== null ? h('span', { class: 'mx-count', title: Number(count).toLocaleString() }, count >= 1000 ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(count) : count) : null,
    lock ? h('span', { class: 'mx-lock mx-faint' }, icon('lock', 13)) : null, badgeEl || null);
  return el;
}

function drawSidebar() {
  const { parts } = parse();
  const top = parts[0] || '';
  const proOn = state.pro && state.pro.licensed;
  const collections = models('node').filter((m) => !m.single);
  const singles = models('node').filter((m) => m.single);
  const section = (title, items, action) => h('div', { class: 'mx-nav-section' }, h('div', { class: 'mx-nav-title' }, h('span', {}, title), action || null), items);
  const newModel = state.user.admin ? tip(h('button', { class: 'mx-btn is-ghost is-icon is-sm', type: 'button', onclick: () => navigate('#/models/new?kind=node') }, icon('plus', 14)), __('New model')) : null;
  fill(shell.sidebar, 
    h('div', { class: 'mx-brand' },
      h('img', { src: cfg.assets + 'brand/logo.svg', alt: '' }),
      h('div', {}, h('div', { class: 'mx-brand-name' }, 'Morphic'), h('div', { class: 'mx-brand-sub mx-truncate' }, state.site.name || '')),
      h('span', { class: 'mx-plan' + (proOn ? ' is-pro' : '') }, proOn ? __('Pro') : __('Lite'))),
    h('div', { class: 'mx-side-search', role: 'button', tabindex: 0, onclick: palette, onkeydown: (e) => { if (e.key === 'Enter') palette(); } }, icon('search', 15), __('Search or jump to…'), h('kbd', {}, shortcut('K'))),
    h('nav', { class: 'mx-nav' },
      navItem({ href: '#/', iconName: 'home', text: __('Home'), active: top === '' }),
      section(__('Content'), (collections.length ? collections.map((m) => navItem({ href: '#/c/' + m.type, emoji: emojiOf(m), text: label(m), count: state.counts[m.type], active: top === 'c' && parts[1] === m.type }))
        : [h('div', { class: 'mx-hint', style: { padding: '2px 8px' } }, __('No models yet'))]).concat(
        ext.contentNav.map((n) => navItem({ href: n.href, emoji: n.emoji, iconName: n.icon, text: n.label, active: location.hash.split('?')[0] === n.href }))), newModel),
      singles.length ? section(__('Settings pages'),singles.map((m) => navItem({ href: '#/s/' + m.type, emoji: emojiOf(m), text: label(m), active: top === 's' && parts[1] === m.type }))) : null,
      state.user.admin ? section(__('Build'), [
        navItem({ href: '#/models', iconName: 'layers', text: __('Models'), active: top === 'models' }),
        navItem({ href: '#/api', iconName: 'code', text: __('API & integration'), active: top === 'api' }),
        navItem({ href: '#/settings/webhooks', iconName: 'webhook', text: __('Webhooks'), active: top === 'settings' && parts[1] === 'webhooks' }),
        navItem({ href: '#/migrate', iconName: 'download', text: __('Import from WordPress'), active: top === 'migrate' }),
      ]) : section(__('Build'), [navItem({ href: '#/api', iconName: 'code', text: __('API & integration'), active: top === 'api' })])),
    h('div', { class: 'mx-nav-foot' },
      navItem({ href: '#/help', iconName: 'help', text: __('Help & docs'), active: top === 'help' }),
      state.user.admin ? navItem({ href: '#/settings', iconName: 'settings', text: __('Settings'), active: top === 'settings' && parts[1] !== 'webhooks' }) : null,
      state.user.admin && !proOn ? navItem({ href: '#/pro', iconName: 'sparkles', text: __('Upgrade to Pro'), active: top === 'pro' && !parse().params.get('feature') }) : null,
      h('div', { class: 'mx-user' }, state.user.avatar ? h('img', { src: state.user.avatar, alt: '' }) : null, h('span', { class: 'mx-truncate' }, state.user.name || ''))));
}

function themeButton() {
  const current = theme();
  const btn = h('button', { class: 'mx-btn is-ghost is-icon', type: 'button', 'aria-label': __('Theme') }, icon(current === 'dark' ? 'moon' : current === 'light' ? 'sun' : 'monitor', 16));
  btn.addEventListener('click', () => menu(btn, [
    { text: __('Light'), icon: 'sun', onClick: () => { applyTheme('light'); drawTopbar(); } },
    { text: __('Dark'), icon: 'moon', onClick: () => { applyTheme('dark'); drawTopbar(); } },
    { text: __('Match system'), icon: 'monitor', onClick: () => { applyTheme('system'); drawTopbar(); } },
  ], { align: 'end' }));
  return tip(btn, __('Appearance'));
}

function drawTopbar() {
  const list = [{ text: 'Morphic', href: '#/' }].concat(crumbs);
  fill(shell.topbar, 
    tip(h('button', { class: 'mx-btn is-ghost is-icon', type: 'button', 'aria-label': __('Toggle sidebar'), onclick: toggleSidebar }, icon('sidebar', 16)), __('Toggle sidebar')),
    h('div', { class: 'mx-crumbs' }, list.map((c, i) => [
      i ? h('span', { class: 'mx-crumb-sep' }, '/') : null,
      h('a', { href: c.href || '#', class: i === list.length - 1 ? 'is-last' : '' }, c.emoji ? c.emoji + ' ' : '', c.text),
    ])),
    h('div', { class: 'mx-topbar-actions' },
      tip(h('button', { class: 'mx-btn is-ghost is-icon', type: 'button', 'aria-label': __('Search'), onclick: palette }, icon('search', 16)), sprintf(__('Search %s'), shortcut('K'))),
      languageButton(),
      tip(h('a', { class: 'mx-btn is-ghost is-icon', href: '#/help', 'aria-label': __('Help') }, icon('help', 16)), __('Help & docs')),
      themeButton()));
}

function toggleSidebar() {
  if (window.matchMedia('(max-width: 782px)').matches) { app.classList.toggle('mx-nav-open'); return; }
  collapsed = !collapsed;
  localStorage.setItem('morphic.sidebar', collapsed ? 'collapsed' : 'open');
  app.classList.toggle('mx-collapsed', collapsed);
}

async function route() {
  saveHandler = null;
  leaveGuard = null;
  app.classList.remove('mx-nav-open');
  const { parts, params } = parse();
  drawSidebar();
  const top = parts[0] || '';
  let loader;
  let args;
  if (top === '') { loader = views.home; args = {}; }
  else if (top === 's' && parts[1]) { loader = async () => ({ default: (await views.entry()).singlePage }); args = { type: parts[1] }; }
  else if (top === 'migrate') { loader = views.migrate; args = { params }; }
  else if (top === 'c' && parts[1] && parts[2]) { loader = views.entry; args = { type: parts[1], id: parts[2] === 'new' ? null : parts[2], params }; }
  else if (top === 'c' && parts[1]) { loader = views.collection; args = { type: parts[1], params }; }
  else if (top === 'models') { loader = views.models; args = { type: parts[1] === 'new' ? null : parts[1] || null, isNew: parts[1] === 'new', params }; }
  else if (top === 'api') { loader = views.api; args = { type: parts[1] || null }; }
  else if (top === 'help') { loader = views.help; args = { guide: parts[1] || null, params }; }
  else if (top === 'settings') { loader = views.settings; args = { tab: parts[1] || 'general' }; }
  else if (ext.routes[top]) { loader = null; args = { parts, params }; }
  else if (top === 'license') { navigate('#/settings/license'); return; }
  else if (top === 'pro') { loader = views.pro; args = { feature: params.get('feature') }; }
  else { loader = async () => { throw Object.assign(new Error(__('This entry or page does not exist.')), { code: 'not_found' }); }; args = {}; }
  crumbs = [];
  drawTopbar();
  fill(shell.view, h('div', { class: 'mx-page' }, core.skeletonRows(8)));
  try {
    const el = loader ? await (await loader()).default(args, ctx) : await ext.routes[top](args, ctx);
    fill(shell.view, el);
    shell.view.scrollTop = 0;
  } catch (error) {
    const missing = error.code === 'not_found' || error.status === 404;
    fill(shell.view, h('div', { class: 'mx-page' }, core.empty({ art: '⚠️', title: missing ? __('Not found') : __('Something went wrong'), text: missing ? __('This entry or page does not exist.') : error.message, action: core.button(__('Go home'), { onClick: () => navigate('#/') }) })));
  }
}

function palette() {
  overlay((handle) => {
    const inputEl = h('input', { placeholder: __('Search models, entries, docs, actions…'), autofocus: true, 'aria-label': __('Search') });
    const list = h('div', { class: 'mx-palette-list' });
    const base = [];
    const go = (hash) => () => navigate(hash);
    base.push({ group: __('Go to'), icon: 'home', text: __('Home'), run: go('#/') });
    models('node').forEach((m) => {
      base.push({ group: __('Content'), emoji: emojiOf(m), text: label(m), run: go('#/c/' + m.type) });
      base.push({ group: __('Create'), icon: 'plus', text: sprintf(__('New %s'), core.singular(m).toLowerCase()), hint: label(m), run: go('#/c/' + m.type + '/new') });
    });
    if (state.user.admin) {
      base.push({ group: __('Go to'), icon: 'layers', text: __('Models'), run: go('#/models') });
      base.push({ group: __('Create'), icon: 'plus', text: __('New model'), run: go('#/models/new?kind=node') });
      base.push({ group: __('Create'), icon: 'plus', text: __('New component'), run: go('#/models/new?kind=component') });
      state.types.forEach((m) => base.push({ group: __('Models'), emoji: emojiOf(m), text: sprintf(__('Edit %s model'), label(m)), run: go('#/models/' + m.type) }));
      base.push({ group: __('Go to'), icon: 'webhook', text: __('Webhooks'), run: go('#/settings/webhooks') });
      base.push({ group: __('Go to'), icon: 'settings', text: __('Settings'), run: go('#/settings') });
    }
    base.push({ group: __('Go to'), icon: 'code', text: __('API & integration'), run: go('#/api') });
    ext.contentNav.forEach((n) => base.push({ group: __('Content'), emoji: n.emoji, icon: n.icon, text: n.label, run: go(n.href) }));
    ext.settingsTabs.forEach((t) => base.push({ group: __('Settings'), icon: t.icon, text: t.label, run: go('#/settings/' + t.id) }));
    GUIDES.forEach((g) => base.push({ group: __('Help'), icon: 'book', text: g.title, hint: g.category, keywords: g.summary, run: go('#/help/' + g.id) }));
    base.push({ group: __('Appearance'), icon: 'sun', text: __('Light theme'), run: () => { applyTheme('light'); drawTopbar(); } });
    base.push({ group: __('Appearance'), icon: 'moon', text: __('Dark theme'), run: () => { applyTheme('dark'); drawTopbar(); } });
    let focus = 0;
    let shown = [];
    let remote = [];
    const draw = () => {
      const q = inputEl.value.trim().toLowerCase();
      shown = base.filter((i) => !q || (i.text + ' ' + (i.hint || '') + ' ' + (i.keywords || '')).toLowerCase().includes(q)).concat(remote).slice(0, 60);
      focus = Math.min(focus, Math.max(0, shown.length - 1));
      let group = null;
      fill(list, ...(shown.length ? shown.flatMap((item, i) => {
        const out = [];
        if (item.group !== group) { group = item.group; out.push(h('div', { class: 'mx-menu-label' }, group)); }
        out.push(h('button', { type: 'button', class: 'mx-menu-item' + (i === focus ? ' is-focus' : ''), onmousemove: () => { if (focus !== i) { focus = i; draw(); } }, onclick: () => { handle.close(); item.run(); } },
          item.emoji ? h('span', {}, item.emoji) : icon(item.icon, 15), h('span', { class: 'mx-truncate' }, item.text), item.hint ? h('span', { class: 'mx-menu-hint' }, item.hint) : null));
        return out;
      }) : [h('div', { class: 'mx-menu-label' }, __('Nothing matches'))]));
      const active = list.querySelector('.is-focus');
      if (active) active.scrollIntoView({ block: 'nearest' });
    };
    const searchEntries = core.debounce(async () => {
      const q = inputEl.value.trim();
      remote = [];
      if (q.length < 2) { draw(); return; }
      const searchable = models('node').filter((m) => Object.values(m.fields || {}).some((f) => f.index && f.index.kind === 'fulltext'));
      const results = await Promise.all(searchable.map((m) => core.api('GET', 'search/' + m.type + core.qs({ q, limit: 5 })).then((r) => r.items.map((n) => ({ group: __('Entries'), emoji: emojiOf(m), text: core.titleOf(n), hint: label(m), run: go('#/c/' + m.type + '/' + n.id) }))).catch(() => [])));
      remote = results.flat();
      draw();
    }, 220);
    inputEl.addEventListener('input', () => { focus = 0; draw(); searchEntries(); });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); focus = Math.min(focus + 1, shown.length - 1); draw(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); focus = Math.max(focus - 1, 0); draw(); }
      if (e.key === 'Enter' && shown[focus]) { e.preventDefault(); handle.close(); shown[focus].run(); }
    });
    draw();
    return h('div', { class: 'mx-palette', role: 'dialog' },
      h('div', { class: 'mx-palette-input' }, icon('search', 18), inputEl, h('kbd', {}, __('Esc'))),
      list,
      h('div', { class: 'mx-palette-foot' }, h('span', {}, __('↑↓ to move')), h('span', {}, __('↵ to open')), h('span', {}, __('Esc to close'))));
  });
}

document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); }
  if (mod && e.key.toLowerCase() === 's' && saveHandler) { e.preventDefault(); saveHandler(); }
});

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (theme() === 'system') applyTheme('system'); });
document.addEventListener('click', (e) => { if (app.classList.contains('mx-nav-open') && !e.target.closest('.mx-sidebar, [aria-label="Toggle sidebar"]')) app.classList.remove('mx-nav-open'); });

async function boot() {
  try {
    await refresh();
  } catch (error) {
    fill(app, h('div', { class: 'mx-page' }, core.empty({ art: '⚠️', title: __('Morphic could not load'), text: error.message })));
    return;
  }
  if (cfg.proScript && state.pro && state.pro.active) {
    try {
      const mod = await import(cfg.proScript);
      const added = mod.default(ctx) || {};
      ['contentNav', 'entryPanels', 'entryAside', 'modelSections', 'settingsTabs', 'homeCards', 'templates', 'bulkActions'].forEach((k) => { if (added[k]) ext[k].push(...added[k]); });
      Object.assign(ext.routes, added.routes || {});
    } catch (error) {
      fail(new Error(sprintf(__('Morphic Pro could not load: %s'), error.message)));
    }
  }
  app.classList.toggle('mx-collapsed', collapsed);
  fill(app, shell.sidebar, h('div', { class: 'mx-main' }, shell.topbar, shell.view));
  state.listeners.add(drawSidebar);
  window.addEventListener('hashchange', async () => {
    if (guardOpen) return;
    if (leaveGuard) {
      guardOpen = true;
      const allowed = await leaveGuard();
      guardOpen = false;
      if (!allowed) { history.replaceState(null, '', shownHash); return; }
    }
    shownHash = location.hash;
    closeOverlays();
    route();
  });
  route();
  if (state.user.admin && state.pending) core.api('POST', 'work').then((r) => { if (!r.pending) refresh(); }).catch(() => {});
}

export { hasPro };
boot();
