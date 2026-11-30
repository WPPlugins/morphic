import { h, icon, state, models, label, emojiOf, button, navigate, proBadge, __, _n, sprintf } from '../core.js';
import { CATEGORIES } from '../guides.js';

export default function home(args, ctx) {
  ctx.setCrumbs([{ text: __('Home'), href: '#/' }]);
  const nodes = models('node');
  const total = Object.values(state.counts || {}).reduce((a, b) => a + (b || 0), 0);
  const hour = new Date().getHours();
  const greet = hour < 12 ? __('Good morning') : hour < 18 ? __('Good afternoon') : __('Good evening');
  const steps = [
    { done: nodes.length > 0, title: __('Create your first model'), text: __('Describe a kind of content, such as Articles or Products.'), href: '#/models/new?kind=node', cta: __('New model') },
    { done: total > 0, title: __('Add an entry'), text: __('Fill in your first piece of content.'), href: nodes[0] ? '#/c/' + nodes[0].type + '/new' : '#/models/new?kind=node', cta: __('Add entry') },
    { done: nodes.some((m) => (m.access && m.access.read || []).includes('public')), title: __('Publish a model to the API'), text: __('Give read access to public so your site can fetch it without a login.'), href: nodes[0] ? '#/models/' + nodes[0].type + '?tab=access' : '#/models', cta: __('Set access') },
    { done: localStorage.getItem('morphic.visited.api') === '1', title: __('Connect your frontend'), text: __('Copy a ready-made request for Next.js, Astro, PHP or curl.'), href: '#/api', cta: __('Open API') },
    { done: nodes.some((m) => Object.values(m.fields || {}).some((f) => f.index)), title: __('Add a filter'), text: __('Make lists like "published, newest first" instant.'), href: '#/help/indexes', cta: __('Learn how') },
  ];
  const done = steps.filter((s) => s.done).length;
  const proOn = state.pro && state.pro.licensed;
  return h('div', { class: 'mx-page' },
    h('div', { class: 'mx-page-head' }, h('div', {},
      h('div', { class: 'mx-page-title' }, state.user.name ? sprintf(__('%1$s, %2$s'), greet, state.user.name.split(' ')[0]) : greet),
      h('div', { class: 'mx-page-sub' }, nodes.length ? sprintf(_n('%1$s entry across %2$d models on %3$s.', '%1$s entries across %2$d models on %3$s.', total), total.toLocaleString(), nodes.length, state.site.name || __('this site')) : __('Let\'s set up your content. It takes about five minutes.'))),
      h('div', { class: 'mx-page-actions' }, state.user.admin ? button(__('New model'), { icon: 'plus', primary: true, onClick: () => navigate('#/models/new?kind=node') }) : null)),
    done < steps.length && state.user.admin ? h('div', { class: 'mx-card', style: { marginBottom: '28px' } },
      h('div', { class: 'mx-card-head' }, icon('rocket', 16), h('div', { class: 'mx-card-title' }, __('Get started')), h('span', { class: 'mx-faint mx-small' }, sprintf(__('%1$d of %2$d done'), done, steps.length)),
        h('div', { class: 'mx-spacer' }), h('div', { class: 'mx-progress', style: { width: '160px' } }, h('div', { style: { width: (done / steps.length * 100) + '%' } }))),
      h('div', { class: 'mx-checklist' }, steps.map((s) => h('div', { class: 'mx-check-item' + (s.done ? ' is-done' : '') },
        h('span', { class: 'mx-check-mark' }, icon('check', 13)),
        h('div', { style: { flex: 1 } }, h('div', { class: 'mx-check-title', style: { fontWeight: 550 } }, s.title), h('div', { class: 'mx-small mx-muted' }, s.text)),
        s.done ? null : button(s.cta, { small: true, onClick: () => navigate(s.href) }))))) : null,
    ctx.ext.homeCards.map((card) => card.render(ctx)),
    nodes.length ? h('div', { class: 'mx-section' },
      h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Content'))),
      h('div', { class: 'mx-tiles' }, nodes.map((m) => h('a', { class: 'mx-card is-hover mx-tile', href: '#/c/' + m.type },
        h('div', { class: 'mx-tile-icon' }, emojiOf(m)),
        h('div', { class: 'mx-tile-title' }, label(m)),
        h('div', { class: 'mx-tile-meta' }, Object.keys(m.relations || {}).length ? sprintf(__('%1$s entries · %2$d fields · %3$d relations'), state.counts[m.type] ?? '—', Object.keys(m.fields || {}).length, Object.keys(m.relations).length) : sprintf(__('%1$s entries · %2$d fields'), state.counts[m.type] ?? '—', Object.keys(m.fields || {}).length)))))) : null,
    h('div', { class: 'mx-section' },
      h('div', { class: 'mx-section-head' }, h('div', { class: 'mx-section-title' }, __('Learn')), h('div', { class: 'mx-spacer' }), h('a', { href: '#/help', class: 'mx-small mx-muted' }, __('All help →'))),
      h('div', { class: 'mx-tiles' }, CATEGORIES.map((c) => h('a', { class: 'mx-card is-hover mx-tile', href: '#/help?category=' + c.id },
        h('div', { class: 'mx-tile-icon' }, icon(c.icon, 17)), h('div', { class: 'mx-tile-title' }, c.title), h('div', { class: 'mx-tile-meta' }, c.text))))),
    !proOn && state.user.admin ? h('div', { class: 'mx-upsell mx-row', style: { gap: '20px' } },
      h('div', { style: { flex: 1 } }, h('div', { class: 'mx-row' }, h('div', { class: 'mx-section-title' }, __('Growing fast?')), proBadge()),
        h('div', { class: 'mx-muted', style: { marginTop: '6px' } }, __('Pro adds live views with counts and sums, field-level permissions, revision restore with a full audit log, a key-value store and batch writes.'))),
      button(__('See Pro'), { pro: true, icon: 'sparkles', onClick: () => navigate('#/pro') })) : null);
}
