import { cfg, fill, h, icon, codeBlock, navigate, badge, __, _n, sprintf } from '../core.js';
import { GUIDES, CATEGORIES, guide } from '../guides.js';

function inline(text) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[0].startsWith('**') ? h('strong', {}, m[0].slice(2, -2)) : h('code', {}, m[0].slice(1, -1)));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderBlock(block) {
  const [kind, a, b, c] = block;
  switch (kind) {
    case 'p': return h('p', {}, inline(a));
    case 'h': return h('h2', {}, a);
    case 'list': return h('ul', {}, a.map((item) => h('li', {}, inline(item))));
    case 'steps': return h('div', { class: 'mx-steps' }, a.map((item) => h('div', { class: 'mx-step' }, h('div', { style: { paddingTop: '2px' } }, inline(item)))));
    case 'code': return codeBlock(a);
    case 'callout': return h('div', { class: 'mx-callout is-' + a, style: { margin: '14px 0' } }, icon(a === 'warning' ? 'alert' : 'info', 16), h('div', {}, inline(b)));
    case 'table': return h('div', { class: 'mx-table-wrap', style: { margin: '12px 0 18px' } }, h('table', { class: 'mx-table' },
      h('thead', {}, h('tr', {}, a.map((col) => h('th', {}, col)))), h('tbody', {}, b.map((row) => h('tr', { style: { cursor: 'default' } }, row.map((cell, i) => h('td', { class: i === 0 ? 'mx-cell-title' : '', style: { whiteSpace: 'normal' } }, inline(cell))))))));
    case 'links': return h('div', { class: 'mx-tiles', style: { marginTop: '16px' } }, a.map((id) => { const g = guide(id); return g ? h('a', { class: 'mx-card is-hover mx-tile', href: '#/help/' + id }, h('div', { class: 'mx-tile-title' }, g.title), h('div', { class: 'mx-tile-meta' }, g.summary)) : null; }));
  }
  return null;
}

const START = ['welcome', 'first-model', 'website'];
const POPULAR = ['first-model', 'website', 'api-basics', 'import-wordpress', 'field-types'];

function readTime(g) {
  const words = JSON.stringify(g.body()).split(/\s+/).length;
  return sprintf(__('%d min read'), Math.max(1, Math.round(words / 200)));
}

const HELP_LANGUAGES = ['bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr', 'ga', 'hr', 'hu', 'it', 'lt', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'sl', 'sv'];

function fullGuideLink(g) {
  const code = String(cfg.locale || cfg.siteLocale || '').split(/[_-]/)[0].toLowerCase();
  const prefix = HELP_LANGUAGES.includes(code) ? '/' + code : '';
  return h('a', { class: 'mx-btn is-ghost', href: 'https://morphicwp.com' + prefix + '/help/' + g.doc + '/', target: '_blank', rel: 'noopener', 'aria-label': sprintf(__('Read the full guide: %s'), g.title) }, __('Read the full guide'), icon('arrowRight', 14));
}

function guideRow(g) {
  return h('a', { class: 'mx-help-row', href: '#/help/' + g.id },
    h('div', { class: 'mx-help-row-text' }, h('div', { class: 'mx-help-row-title' }, g.title, g.category === 'pro' ? badge(__('Pro'), 'pro') : null), h('div', { class: 'mx-help-row-sub' }, g.summary)),
    icon('chevronRight', 16));
}

export default function help({ guide: id, params }, ctx) {
  if (id) return article(id, ctx);
  const category = params.get('category') || '';
  if (category && CATEGORIES.some((c) => c.id === category)) return categoryPage(category, ctx);
  ctx.setCrumbs([{ text: __('Help & docs'), href: '#/help' }]);
  const results = h('div');
  const home = h('div');
  const search = h('input', { class: 'mx-input', type: 'search', placeholder: __('Search the docs, for example "filter by date" or "webhook signature"'), autofocus: true });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    if (!q) { fill(results); home.hidden = false; return; }
    home.hidden = true;
    const hits = GUIDES.filter((g) => (g.title + ' ' + g.summary + ' ' + JSON.stringify(g.body())).toLowerCase().includes(q));
    fill(results, hits.length ? h('div', { class: 'mx-help-list' }, h('div', { class: 'mx-help-list-head' }, sprintf(_n('%d guide for "%s"', '%d guides for "%s"', hits.length), hits.length, search.value.trim())), hits.map(guideRow))
      : ctx.empty({ art: '🔍', title: __('No guide matches'), text: __('Try other words, or browse the categories below.') }));
  };
  search.addEventListener('input', draw);
  fill(home,
    h('div', { class: 'mx-help-section' }, h('div', { class: 'mx-help-section-title' }, __('Start here')),
      h('div', { class: 'mx-help-start' }, START.map((sid, n) => { const g = guide(sid); return g ? h('a', { class: 'mx-help-start-card', href: '#/help/' + sid },
        h('span', { class: 'mx-help-start-num' }, String(n + 1)), h('div', { class: 'mx-help-row-title' }, g.title), h('div', { class: 'mx-help-row-sub' }, g.summary), h('span', { class: 'mx-help-start-meta' }, readTime(g))) : null; }))),
    h('div', { class: 'mx-help-section' }, h('div', { class: 'mx-help-section-title' }, __('Browse by topic')),
      h('div', { class: 'mx-help-cats' }, CATEGORIES.map((c) => {
        const list = GUIDES.filter((g) => g.category === c.id);
        return h('div', { class: 'mx-help-cat' + (c.id === 'pro' ? ' is-pro' : '') },
          h('a', { class: 'mx-help-cat-head', href: '#/help?category=' + c.id }, h('span', { class: 'mx-help-cat-icon' }, icon(c.icon, 18)), h('div', {}, h('div', { class: 'mx-help-cat-title' }, c.title), h('div', { class: 'mx-help-row-sub' }, c.text))),
          h('div', { class: 'mx-help-cat-links' }, list.slice(0, 4).map((g) => h('a', { href: '#/help/' + g.id }, g.title))),
          h('a', { class: 'mx-help-cat-all', href: '#/help?category=' + c.id }, (list.length > 4 ? sprintf(__('All %d guides'), list.length) : __('Open topic')), icon('arrowRight', 14)));
      }))));
  return h('div', { class: 'mx-page mx-help' },
    h('div', { class: 'mx-help-hero' }, h('div', { class: 'mx-help-hero-icon' }, icon('book', 22)), h('div', { class: 'mx-page-title' }, __('How can we help?')),
      h('div', { class: 'mx-page-sub' }, sprintf(__('%d guides for modeling content, showing it on your site and connecting your apps.'), GUIDES.length)),
      h('div', { class: 'mx-help-search' }, icon('search', 18), search),
      h('div', { class: 'mx-help-popular' }, h('span', {}, __('Popular:')), POPULAR.map((pid) => { const g = guide(pid); return g ? h('a', { href: '#/help/' + pid }, g.title) : null; }))),
    results, home);
}

function categoryPage(cid, ctx) {
  const c = CATEGORIES.find((x) => x.id === cid);
  ctx.setCrumbs([{ text: __('Help & docs'), href: '#/help' }, { text: c.title, href: '#/help?category=' + cid }]);
  const list = GUIDES.filter((g) => g.category === cid);
  return h('div', { class: 'mx-page mx-help' },
    h('div', { class: 'mx-help-cat-hero' }, h('span', { class: 'mx-help-cat-icon is-lg' }, icon(c.icon, 22)), h('div', {}, h('div', { class: 'mx-page-title' }, c.title), h('div', { class: 'mx-page-sub' }, c.text + ' ' + sprintf(_n('%d guide.', '%d guides.', list.length), list.length)))),
    h('div', { class: 'mx-help-list' }, list.map(guideRow)),
    h('div', { class: 'mx-help-section' }, h('div', { class: 'mx-help-section-title' }, __('Other topics')),
      h('div', { class: 'mx-help-chips' }, CATEGORIES.filter((x) => x.id !== cid).map((x) => h('a', { href: '#/help?category=' + x.id }, icon(x.icon, 14), x.title)))));
}

function article(id, ctx) {
  const g = guide(id);
  if (!g) throw Object.assign(new Error(__('That guide does not exist')), { code: 'not_found' });
  const cat = CATEGORIES.find((c) => c.id === g.category);
  ctx.setCrumbs([{ text: __('Help & docs'), href: '#/help' }, { text: cat.title, href: '#/help?category=' + cat.id }, { text: g.title, href: '#/help/' + id }]);
  const same = GUIDES.filter((x) => x.category === g.category);
  const index = same.indexOf(g);
  const prev = same[index - 1] || null;
  const next = same[index + 1] || null;
  const blocks = g.body();
  const headings = blocks.filter((b) => b[0] === 'h').map((b) => b[1]);
  const slug = (t) => 'h-' + t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const body = blocks.map((b) => { const el = renderBlock(b); if (el && b[0] === 'h') el.id = slug(b[1]); return el; });
  const pn = (x, label, dir) => x ? h('a', { class: 'mx-help-pn' + (dir === 'next' ? ' is-next' : ''), href: '#/help/' + x.id }, h('span', { class: 'mx-help-pn-label' }, dir === 'prev' ? icon('arrowLeft', 13) : null, label, dir === 'next' ? icon('arrowRight', 13) : null), h('span', { class: 'mx-help-pn-title' }, x.title)) : h('span');
  return h('div', { class: 'mx-page mx-help' }, h('div', { class: 'mx-help-article' },
    h('article', { class: 'mx-guide mx-doc' },
      h('div', { class: 'mx-row', style: { marginBottom: '10px' } }, h('a', { href: '#/help?category=' + cat.id }, badge(cat.title, g.category === 'pro' ? 'pro' : 'accent')), h('span', { class: 'mx-faint mx-small' }, readTime(g))),
      h('h1', { class: 'mx-help-title' }, g.title),
      h('p', { class: 'mx-help-lede' }, g.summary),
      body,
      fullGuideLink(g),
      h('div', { class: 'mx-help-pns' }, pn(prev, __('Previous'), 'prev'), pn(next, __('Next'), 'next'))),
    h('aside', { class: 'mx-help-side' },
      headings.length > 1 ? h('div', { class: 'mx-help-side-block' }, h('div', { class: 'mx-help-side-title' }, __('In this guide')),
        headings.map((t) => h('a', { href: '#/help/' + id, onclick: (e) => { e.preventDefault(); const el = document.getElementById(slug(t)); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, t))) : null,
      h('div', { class: 'mx-help-side-block' }, h('div', { class: 'mx-help-side-title' }, cat.title),
        same.map((x) => h('a', { class: x.id === id ? 'is-active' : '', href: '#/help/' + x.id }, x.title))))));
}
