import { __, sprintf, cfg, debounce, fill, h, icon, model, models, label, titleOf, typeOfId, api, qs, popover, fail, emojiOf, input, select, switchControl, button, state, helpDot } from './core.js';

export const KINDS = [
  { id: 'text', name: __('Text'), icon: 'text', color: '#5b5bf6', text: __('Titles, names, short or long plain text.'), def: { kind: 'text', max: 255 } },
  { id: 'richtext', name: __('Rich text'), icon: 'richtext', color: '#7c4dff', text: __('Formatted content with headings, links and images.'), def: { kind: 'richtext' } },
  { id: 'number', name: __('Number'), icon: 'hash', color: '#0ea5e9', text: __('Prices, quantities, ratings, scores.'), def: { kind: 'number' } },
  { id: 'bool', name: __('Boolean'), icon: 'toggle', color: '#10b981', text: __('Yes or no: featured, published, in stock.'), def: { kind: 'bool', default: false } },
  { id: 'time', name: __('Date & time'), icon: 'calendar', color: '#f59e0b', text: __('Publish dates, events, deadlines.'), def: { kind: 'time' } },
  { id: 'enum', name: __('Options'), icon: 'enum', color: '#ec4899', text: __('One value from a fixed list: status, size, category.'), def: { kind: 'enum', values: ['draft', 'published'] } },
  { id: 'email', name: __('Email'), icon: 'mail', color: '#6366f1', text: __('Email address, stored in lower case.'), def: { kind: 'text', max: 254, normalise: ['trim', 'lower'], pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', format: 'email' } },
  { id: 'slug', name: __('Slug'), icon: 'slug', color: '#14b8a6', text: __('URL-friendly identifier, unique per model.'), def: { kind: 'text', max: 200, normalise: ['slug'], format: 'slug' }, unique: true },
  { id: 'url', name: __('Web address'), icon: 'link', color: '#0284c7', text: __('A link to a page or file, checked to be a valid address.'), def: { kind: 'text', max: 2048, format: 'url' } },
  { id: 'color', name: __('Color'), icon: 'sun', color: '#e11d48', text: __('A color picked from a palette, like #5b5bf6.'), def: { kind: 'text', max: 7, format: 'color' } },
  { id: 'embed', name: __('Video or embed'), icon: 'external', color: '#dc2626', text: __('A YouTube, Vimeo, Spotify or other link shown as an embed.'), def: { kind: 'text', max: 2048, format: 'embed' } },
  { id: 'date', name: __('Date'), icon: 'calendar', color: '#d97706', text: __('A day without a time, like a birthday or a deadline.'), def: { kind: 'time', format: 'date' } },
  { id: 'password', name: __('Password'), icon: 'password', color: '#64748b', text: __('Stored as a one-way hash; can be verified, never read.'), def: { kind: 'text', secret: 'hash', format: 'password' } },
  { id: 'media', name: __('Media'), icon: 'image', color: '#f97316', text: __('An image or file from the media library.'), def: { kind: 'media' } },
  { id: 'gallery', name: __('Gallery'), icon: 'image', color: '#ea580c', text: __('Several images from the media library, in order.'), def: { kind: 'list', of: 'media', max: 100, format: 'gallery' } },
  { id: 'file', name: __('File'), icon: 'file', color: '#9a3412', text: __('A document or download from the media library.'), def: { kind: 'media', format: 'file' } },
  { id: 'multi', name: __('Multiple options'), icon: 'enum', color: '#db2777', text: __('Several values from a fixed list, shown as checkboxes.'), def: { kind: 'list', of: 'enum', values: ['one', 'two'], max: 20, format: 'multi' } },
  { id: 'link', name: __('Link'), icon: 'link', color: '#0369a1', text: __('A button or link: address, label and whether it opens in a new tab.'), def: { kind: 'object', format: 'link', fields: { url: { kind: 'text', max: 2048, format: 'url', label: __('Address') }, title: { kind: 'text', max: 255, label: __('Label') }, target: { kind: 'enum', values: ['_self', '_blank'], label: __('Opens in') } } } },
  { id: 'map', name: __('Location'), icon: 'globe', color: '#059669', text: __('An address with map coordinates.'), def: { kind: 'object', format: 'map', fields: { address: { kind: 'text', max: 500, label: __('Address') }, lat: { kind: 'number', min: -90, max: 90, label: __('Latitude') }, lng: { kind: 'number', min: -180, max: 180, label: __('Longitude') } } } },
  { id: 'wp', name: __('WordPress content'), icon: 'relation', color: '#3b82f6', text: __('Link to posts, pages, products, users or categories of this site.'), def: { kind: 'wp', target: 'post' } },
  { id: 'list', name: __('List'), icon: 'repeat', color: '#8b5cf6', text: __('Several values: tags, keywords, phone numbers.'), def: { kind: 'list', of: 'text', max: 50 } },
  { id: 'json', name: __('JSON'), icon: 'braces', color: '#334155', text: __('Any structured data your app needs as-is.'), def: { kind: 'json' } },
  { id: 'object', name: __('Group'), icon: 'object', color: '#0891b2', text: __('Fields grouped together, like an address.'), def: { kind: 'object', fields: {} } },
  { id: 'component', name: __('Component'), icon: 'component', color: '#a855f7', text: __('A reusable group of fields, shared across models.'), def: { kind: 'component' } },
  { id: 'dynamic', name: __('Dynamic zone'), icon: 'dynamic', color: '#d946ef', text: __('A page builder: editors stack blocks from chosen components.'), def: { kind: 'dynamic', components: [] } },
  { id: 'relation', name: __('Relation'), icon: 'relation', color: '#22c55e', text: __('Link to entries of another model (or the same).'), relation: true },
];

export function kindOf(def) {
  if (!def) return KINDS[0];
  if (def.relation) return KINDS.find((k) => k.id === 'relation');
  if (def.kind === 'wp') return KINDS.find((k) => k.id === 'wp');
  if (def.format) {
    const preset = KINDS.find((k) => k.id === def.format);
    if (preset) return preset;
  }
  if (def.secret === 'hash') return KINDS.find((k) => k.id === 'password');
  return KINDS.find((k) => k.id === def.kind) || KINDS[0];
}

export function kindIcon(def, size = 30) {
  const k = kindOf(def);
  return h('span', { class: 'mx-kind-icon', style: { background: k.color, width: size + 'px', height: size + 'px' } }, icon(k.icon, Math.round(size * 0.53)));
}

export function scalarCell(value, def) {
  if (value === null || value === undefined || value === '') return h('span', { class: 'mx-faint' }, '—');
  if (def && def.secret) return h('span', { class: 'mx-faint' }, '••••••');
  const kind = def ? def.kind : typeof value;
  if (kind === 'time') return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  if (kind === 'bool' || typeof value === 'boolean') return value ? h('span', { class: 'mx-badge is-success' }, __('Yes')) : h('span', { class: 'mx-badge' }, __('No'));
  if (kind === 'enum') return h('span', { class: 'mx-badge is-accent' }, String(value));
  if (kind === 'richtext') return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (kind === 'list') return h('span', { class: 'mx-row' }, (value || []).slice(0, 4).map((v) => h('span', { class: 'mx-badge' }, typeof v === 'object' ? '{…}' : String(v))), value.length > 4 ? h('span', { class: 'mx-faint' }, '+' + (value.length - 4)) : null);
  if (kind === 'media') return h('span', { class: 'mx-row mx-faint' }, icon('image', 14), '#' + value);
  if (typeof value === 'object') return h('span', { class: 'mx-faint mx-mono' }, JSON.stringify(value).slice(0, 60));
  if (kind === 'number') return Number(value).toLocaleString();
  return String(value);
}

let editorSeq = 0;

export function editor(def, value, name, opts = {}) {
  const fresh = !!opts.fresh;
  if (def.secret) {
    const el = input('', { type: 'password', placeholder: value ? __('•••••• (unchanged)') : __('Set a value'), autocomplete: 'new-password' });
    return { el, get: () => (el.value === '' ? undefined : el.value) };
  }
  switch (def.kind) {
    case 'text': {
      if (def.format === 'color') {
        const swatch = h('input', { type: 'color', value: value || '#5b5bf6', style: { width: '40px', height: '34px', padding: '2px', border: '1px solid var(--mx-border-strong)', borderRadius: '6px', background: 'var(--mx-bg)' } });
        const text = input(value ?? '', { code: true, placeholder: '#5b5bf6', style: { width: '120px' } });
        swatch.addEventListener('input', () => { text.value = swatch.value; text.dispatchEvent(new Event('input', { bubbles: true })); });
        text.addEventListener('change', () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) swatch.value = text.value; });
        return { el: h('div', { class: 'mx-row' }, swatch, text), get: () => (text.value === '' ? null : text.value.toLowerCase()) };
      }
      if (def.format === 'url' || def.format === 'embed') {
        const el = input(value ?? '', { type: 'url', placeholder: def.format === 'embed' ? 'https://youtube.com/watch?v=…' : 'https://' });
        return { el, get: () => (el.value === '' ? null : el.value) };
      }
      const long = !def.format && (def.multiline || (def.max || 0) > 255);
      const el = long ? h('textarea', { class: 'mx-textarea', rows: 3, maxlength: def.max || null }) : input(value ?? '', { maxlength: def.max || null, placeholder: def.placeholder || (def.format === 'email' ? 'name@example.com' : __('Empty')), type: def.format === 'email' ? 'email' : 'text' });
      if (long) el.value = value ?? '';
      return { el, get: () => (el.value === '' ? null : el.value) };
    }
    case 'richtext': {
      const id = 'mx-rich-' + (++editorSeq);
      const area = h('textarea', { id, rows: 10, class: 'mx-textarea' });
      area.value = value ?? '';
      const el = h('div', { class: 'mx-rich' }, area);
      setTimeout(() => { if (window.wp && wp.editor && wp.editor.initialize && document.getElementById(id)) { const cs = getComputedStyle(area); const v = (n) => cs.getPropertyValue(n).trim(); wp.editor.initialize(id, { tinymce: { wpautop: true, height: 260, content_style: 'body{font-family:' + v('--mx-font').replace(/"/g, "'") + ';font-size:15px;line-height:1.65;color:' + v('--mx-text') + ';background:' + v('--mx-bg') + ';margin:14px 16px;max-width:none}a{color:' + v('--mx-accent') + '}p{margin:0 0 .9em}h1,h2,h3,h4{line-height:1.25;font-weight:650}blockquote{margin:0;padding-left:14px;border-left:3px solid ' + v('--mx-border') + ';color:' + v('--mx-text-2') + '}code{font-family:' + v('--mx-mono').replace(/"/g, "'") + ';font-size:13px}' }, quicktags: true, mediaButtons: true }); } }, 0);
      return { el, get: () => { const v = window.tinymce && tinymce.get(id) && wp.editor.getContent ? wp.editor.getContent(id) : area.value; return v === '' ? null : v; }, destroy: () => { if (window.wp && wp.editor && wp.editor.remove) wp.editor.remove(id); } };
    }
    case 'number': {
      const el = input(value ?? '', { type: 'number', step: def.integer ? '1' : 'any', min: def.min ?? null, max: def.max ?? null, placeholder: __('Empty') });
      return { el, get: () => (el.value === '' ? null : Number(el.value)) };
    }
    case 'bool': {
      let on = value === undefined || value === null ? !!def.default : !!value;
      const el = switchControl(on, (v) => { on = v; }, def.label || name);
      return { el, get: () => on };
    }
    case 'time': {
      if (def.format === 'date') {
        const el = input(value ? new Date(value).toISOString().slice(0, 10) : '', { type: 'date' });
        return { el, get: () => (el.value === '' ? null : Date.parse(el.value + 'T00:00:00Z')) };
      }
      const el = input('', { type: 'datetime-local', step: 60 });
      if (value) { const d = new Date(value); el.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
      return { el, get: () => (el.value === '' ? null : new Date(el.value).getTime()) };
    }
    case 'wp':
      return wpEditor(def, value);
    case 'enum': {
      const el = select([['', __('Empty')]].concat((def.values || []).map((v) => [v, v])), value ?? (fresh ? def.default ?? '' : ''));
      return { el, get: () => (el.value === '' ? null : el.value) };
    }
    case 'id': {
      const el = input(value ?? '', { code: true, placeholder: 'abc_…' });
      return { el, get: () => (el.value === '' ? null : el.value) };
    }
    case 'media':
      return mediaEditor(def, value);
    case 'json': {
      const el = h('textarea', { class: 'mx-textarea is-code', rows: 5, placeholder: '{ }' });
      el.value = value === undefined || value === null ? '' : JSON.stringify(value, null, 2);
      return { el, get: () => { if (el.value.trim() === '') return null; try { return JSON.parse(el.value); } catch (e) { throw Object.assign(new Error(sprintf(__('%1$s is not valid JSON: %2$s'), name, e.message)), { field: name }); } } };
    }
    case 'object':
    case 'component': {
      const fields = def.kind === 'object' ? def.fields || {} : ((model(def.component) || {}).fields || {});
      const group = groupEditor(fields, value || {}, fresh);
      return { el: h('div', { class: 'mx-group' }, group.el), get: group.get };
    }
    case 'dynamic':
      return dynamicEditor(def, value || [], fresh);
    case 'list':
      if (def.of === 'enum' && def.format === 'multi') return checksEditor(def, value || []);
      if (def.of === 'media' && def.format === 'gallery') return galleryEditor(def, value || []);
      return listEditor(def, value || [], name);
  }
  const el = input(value ?? '');
  return { el, get: () => el.value };
}

export function groupEditor(fields, value, fresh) {
  const rows = Object.entries(fields).map(([name, def]) => [name, def, editor(def, value[name], name, { fresh })]);
  const extra = {};
  Object.keys(value || {}).forEach((k) => { if (!(k in fields)) extra[k] = value[k]; });
  return {
    el: h('div', { class: 'mx-stack' }, rows.map(([name, def, ed]) => h('div', { class: 'mx-field' },
      h('span', { class: 'mx-label' }, def.label || name, def.required ? h('span', { class: 'mx-req' }, '*') : null, def.help ? helpDot(def.help) : null), ed.el))),
    get: () => {
      const out = Object.assign({}, extra);
      rows.forEach(([name, , ed]) => { const v = ed.get(); if (v === undefined || (v === null && fresh)) return; out[name] = v; });
      return out;
    },
  };
}

function checksEditor(def, value) {
  const chosen = new Set(value.map(String));
  return {
    el: h('div', { class: 'mx-row wrap', style: { padding: '6px 4px' } }, (def.values || []).map((v) => h('label', { class: 'mx-check' },
      h('input', { type: 'checkbox', checked: chosen.has(String(v)), onchange: (e) => { if (e.target.checked) chosen.add(String(v)); else chosen.delete(String(v)); } }), String(v)))),
    get: () => (def.values || []).map(String).filter((v) => chosen.has(v)),
  };
}

function galleryEditor(def, value) {
  const ids = value.slice();
  const box = h('div', { class: 'mx-row wrap' });
  const draw = () => {
    fill(box, ids.map((id, i) => {
      const img = h('img', { class: 'mx-media-thumb', alt: '' });
      if (window.wp && wp.media && wp.media.attachment) { const a = wp.media.attachment(id); a.fetch().then(() => { const s = a.get('sizes'); img.src = s && s.thumbnail ? s.thumbnail.url : a.get('icon'); }).catch(() => {}); }
      return h('span', { style: { position: 'relative' } }, img, h('button', { type: 'button', class: 'mx-btn is-sm is-icon', style: { position: 'absolute', top: '2px', right: '2px' }, 'aria-label': __('Remove'), onclick: () => { ids.splice(i, 1); draw(); } }, icon('x', 12)));
    }), button(ids.length ? __('Add images') : __('Choose images'),{ small: true, icon: 'image', onClick: () => {
      const frame = wp.media({ title: def.label || __('Gallery'), multiple: true, library: { type: 'image' } });
      frame.on('select', () => { frame.state().get('selection').toJSON().forEach((a) => { if (!ids.includes(a.id)) ids.push(a.id); }); draw(); });
      frame.open();
    } }));
  };
  draw();
  return { el: box, get: () => ids.slice() };
}

function wpRoute(target) {
  if (target === 'user') return 'users';
  if (target === 'term' || target.startsWith('term:')) { const tax = target === 'term' ? 'category' : target.slice(5); return tax === 'category' ? 'categories' : tax === 'post_tag' ? 'tags' : tax; }
  return target === 'post' ? 'posts' : target === 'page' ? 'pages' : target;
}

async function wpFetch(target, params) {
  const base = (cfg.root || '').replace(/morphic\/v1\/?$/, 'wp/v2/');
  const res = await fetch(base + wpRoute(target) + (base.includes('?') ? qs(Object.assign({ per_page: 20, _fields: 'id,title,name' }, params)).replace('?', '&') : qs(Object.assign({ per_page: 20, _fields: 'id,title,name' }, params))), { credentials: 'same-origin', headers: { 'X-WP-Nonce': cfg.nonce } });
  if (!res.ok) throw new Error(sprintf(__('Could not load %s'), wpRoute(target)));
  return (await res.json()).map((x) => ({ id: x.id, title: x.title ? (x.title.rendered || '').replace(/<[^>]*>/g, '') || '#' + x.id : x.name || '#' + x.id }));
}

function wpEditor(def, value) {
  const target = def.target || 'post';
  const many = !!def.multiple;
  const selected = (many ? value || [] : value ? [value] : []).map((id) => ({ id, title: '#' + id }));
  const box = h('div', { class: 'mx-chips' });
  if (selected.length) wpFetch(target, { include: selected.map((s) => s.id).join(','), per_page: 100 }).then((rows) => { rows.forEach((r) => { const s = selected.find((x) => x.id === r.id); if (s) s.title = r.title; }); draw(); }).catch(() => {});
  const draw = () => fill(box, selected.map((s, i) => h('span', { class: 'mx-chip' }, h('span', {}, s.title), h('button', { type: 'button', 'aria-label': __('Remove'), onclick: () => { selected.splice(i, 1); draw(); } }, icon('x', 12)))),
    (() => {
      const add = h('button', { type: 'button', class: 'mx-btn is-ghost is-sm' }, icon('plus', 14), many || !selected.length ? __('Link') : __('Change'));
      add.addEventListener('click', () => {
        const search = h('input', { class: 'mx-input', type: 'search', placeholder: __('Search…') });
        const list = h('div');
        const load = debounce(async () => {
          try {
            const rows = await wpFetch(target, search.value.trim() ? { search: search.value.trim() } : {});
            fill(list, rows.length ? rows.map((r) => h('button', { type: 'button', class: 'mx-menu-item', onclick: () => { if (!selected.some((s) => s.id === r.id)) { if (!many) selected.length = 0; selected.push(r); } pop.close(); draw(); } }, r.title)) : h('div', { class: 'mx-menu-label' }, __('Nothing found')));
          } catch (e) { fail(e); }
        }, 200);
        search.addEventListener('input', load);
        const pop = popover(add, () => [h('div', { style: { padding: '4px' } }, search), list], { width: 320 });
        load();
      });
      return add;
    })());
  draw();
  return { el: box, get: () => (many ? selected.map((s) => s.id) : selected[0] ? selected[0].id : null) };
}

function moveButtons(items, i, draw) {
  return [
    button('', { ghost: true, small: true, icon: 'arrowUp', title: __('Move up'), disabled: i === 0, onClick: () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); draw(); } }),
    button('', { ghost: true, small: true, icon: 'arrowDown', title: __('Move down'), disabled: i === items.length - 1, onClick: () => { items.splice(i + 1, 0, items.splice(i, 1)[0]); draw(); } }),
    button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { items.splice(i, 1); draw(); } }),
  ];
}

function listEditor(def, value, name) {
  const element = { kind: def.of || 'text', values: def.values, fields: def.fields, max: def.of === 'text' ? 255 : undefined };
  const items = value.map((v) => editor(element, v, name));
  const box = h('div', { class: 'mx-repeat' });
  const draw = () => {
    fill(box, ...items.map((ed, i) => element.kind === 'object'
      ? h('div', { class: 'mx-repeat-item' }, h('div', { class: 'mx-repeat-head' }, sprintf(__('Item %d'), i + 1),h('span', { class: 'mx-spacer' }), moveButtons(items, i, draw)), h('div', { class: 'mx-repeat-body' }, ed.el))
      : h('div', { class: 'mx-repeat-inline' }, ed.el, moveButtons(items, i, draw))),
    button(sprintf(__('Add %s'), def.itemLabel || __('item')),{ small: true, icon: 'plus', onClick: () => { items.push(editor(element, undefined, name, { fresh: true })); draw(); } }));
  };
  draw();
  return { el: box, get: () => items.map((ed) => ed.get()).filter((v) => v !== null && v !== undefined) };
}

function dynamicEditor(def, value, fresh) {
  const make = (component, data, isFresh) => ({ component, group: groupEditor((model(component) || { fields: {} }).fields || {}, data || {}, isFresh) });
  const items = value.map((item) => make(item.__component, item, fresh));
  const box = h('div', { class: 'mx-repeat' });
  const draw = () => {
    fill(box, ...items.map((item, i) => {
      const m = model(item.component);
      return h('div', { class: 'mx-repeat-item' },
        h('div', { class: 'mx-repeat-head' }, h('span', {}, emojiOf(m)), label(m) || item.component, h('span', { class: 'mx-spacer' }), moveButtons(items, i, draw)),
        h('div', { class: 'mx-repeat-body' }, item.group.el));
    }), (() => {
      const add = button(__('Add block'),{ small: true, icon: 'plus' });
      add.addEventListener('click', () => popover(add, (pop) => (def.components || []).map((c) => {
        const m = model(c);
        return h('button', { type: 'button', class: 'mx-menu-item', onclick: () => { pop.close(); items.push(make(c, {}, true)); draw(); } }, h('span', {}, emojiOf(m)), label(m) || c);
      })));
      return add;
    })());
  };
  draw();
  return { el: box, get: () => items.map((i) => Object.assign({ __component: i.component }, i.group.get())) };
}

function mediaEditor(def, value) {
  let current = value || null;
  const box = h('div', { class: 'mx-row' });
  const draw = (thumb) => {
    fill(box, 
      current ? (thumb ? h('img', { class: 'mx-media-thumb', src: thumb, alt: '' }) : h('span', { class: 'mx-badge' }, icon('image', 12), '#' + current)) : null,
      button(current ? __('Replace') : __('Choose file'),{ small: true, icon: 'image', onClick: () => {
        const frame = wp.media({ title: def.label || __('Choose media'), multiple: false });
        frame.on('select', () => { const a = frame.state().get('selection').first().toJSON(); current = a.id; draw(a.sizes && a.sizes.thumbnail ? a.sizes.thumbnail.url : a.icon); });
        frame.open();
      } }),
      current ? button(__('Remove'), { small: true, ghost: true, onClick: () => { current = null; draw(); } }) : null);
  };
  draw();
  if (current && window.wp && wp.media && wp.media.attachment) {
    const att = wp.media.attachment(current);
    att.fetch().then(() => { const s = att.get('sizes'); draw(s && s.thumbnail ? s.thumbnail.url : att.get('icon')); }).catch(() => draw());
  }
  return { el: box, get: () => current };
}

export function relationEditor(definition, current, opts = {}) {
  const many = (definition.cardinality || 'many') === 'many';
  const selected = (current || []).filter(Boolean).map((n) => (typeof n === 'string' ? { id: n, title: n } : { id: n.id, title: titleOf(n) }));
  const box = h('div', { class: 'mx-chips' });
  const targets = (definition.to || []).includes('*') ? models('node').map((m) => m.type) : definition.to || [];
  const draw = () => {
    fill(box, ...selected.map((s, i) => {
      const type = typeOfId(s.id);
      return h('span', { class: 'mx-chip' }, h('span', {}, emojiOf(model(type))),
        h('a', { href: '#/c/' + type + '/' + s.id, onclick: (e) => { if (opts.onOpen) { e.preventDefault(); opts.onOpen(type, s.id); } } }, s.title),
        h('button', { type: 'button', 'aria-label': __('Remove'), onclick: () => { selected.splice(i, 1); draw(); } }, icon('x', 12)));
    }), (() => {
      const add = h('button', { type: 'button', class: 'mx-btn is-ghost is-sm' }, icon('plus', 14), many || !selected.length ? __('Link') : __('Change'));
      add.addEventListener('click', () => picker(add, targets, (node) => {
        if (selected.some((s) => s.id === node.id)) return;
        if (!many) selected.length = 0;
        selected.push({ id: node.id, title: titleOf(node) });
        draw();
      }));
      return add;
    })());
  };
  draw();
  return { el: box, get: () => selected.map((s) => s.id) };
}

export function picker(anchor, targets, onPick) {
  let type = targets[0];
  const search = h('input', { class: 'mx-input', placeholder: __('Search…'), type: 'search' });
  const list = h('div', {});
  const typeSel = targets.length > 1 ? select(targets.map((t) => [t, label(model(t))]), type, { onchange: (e) => { type = e.target.value; cache = null; load(); } }) : null;
  let cache = null;
  const load = async () => {
    const m = model(type);
    const q = search.value.trim();
    try {
      const fulltext = m && Object.values(m.fields || {}).some((f) => f.index && f.index.kind === 'fulltext');
      let items;
      if (q && fulltext) items = (await api('GET', 'search/' + type + qs({ q, limit: 20 }))).items;
      else {
        if (!cache) cache = (await api('GET', 'items/' + type + qs({ limit: 200, reverse: 1 }))).items;
        const low = q.toLowerCase();
        items = cache.filter((n) => !low || titleOf(n).toLowerCase().includes(low) || n.id.includes(low)).slice(0, 30);
      }
      fill(list, ...(items.length ? items.map((n) => h('button', { type: 'button', class: 'mx-menu-item', onclick: () => { onPick(n); handle.close(); } },
        h('span', {}, emojiOf(m)), h('span', { class: 'mx-truncate' }, titleOf(n)), h('span', { class: 'mx-menu-hint mx-mono' }, n.id.slice(-6)))) : [h('div', { class: 'mx-menu-label' }, __('No entries found'))]));
    } catch (error) { fail(error); }
  };
  let t;
  search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 200); });
  const handle = popover(anchor, () => [h('div', { style: { padding: '4px' }, class: 'mx-stack' }, typeSel, search), list], { width: 340 });
  load();
  return handle;
}

export function formatHint(def) {
  const parts = [];
  if (def.max && ['text', 'richtext'].includes(def.kind)) parts.push(sprintf(__('up to %d characters'), def.max));
  if (def.kind === 'number' && (def.min !== undefined || def.max !== undefined)) parts.push(sprintf(__('%1$s to %2$s'), def.min ?? '−∞', def.max ?? '∞'));
  if (def.kind === 'list' && def.max) parts.push(sprintf(__('up to %d items'), def.max));
  return parts.join(' · ');
}

export function canWrite(m, action) {
  const rules = (m && m.access && m.access[action]) || [];
  return state.user.admin || rules.length > 0;
}
