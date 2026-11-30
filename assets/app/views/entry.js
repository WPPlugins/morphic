import { fill, h, icon, api, qs, model, label, singular, emojiOf, displayField, titleOf, button, navigate, menu, fail, toast, overlay, confirmDialog, hasPro, ago, when, state, codeBlock, copy, modal, refresh, typeOfId, helpDot, __, sprintf } from '../core.js';
import { editor, relationEditor, kindOf, formatHint } from '../fields.js';

const PROPERTY_KINDS = ['number', 'bool', 'time', 'enum', 'media', 'id'];

function isProperty(def) {
  if (def.secret) return true;
  if (PROPERTY_KINDS.includes(def.kind)) return true;
  if (def.kind === 'text' && !(def.max > 255) && !def.multiline) return true;
  if (def.kind === 'list' && def.of !== 'object') return true;
  return false;
}

export async function singlePage({ type }, ctx) {
  const m = model(type);
  if (!m) throw Object.assign(new Error(sprintf(__('There is no model called %s'), type)), { code: 'not_found' });
  const view = await buildEditor(type, null, { mode: 'page', single: true, ctx, onSaved: () => {}, onGone: () => navigate('#/') });
  ctx.setCrumbs([{ text: label(m), emoji: emojiOf(m), href: '#/s/' + type }]);
  ctx.onSave(view.save);
  return view.el;
}

export default async function entryPage({ type, id, params }, ctx) {
  const m = model(type);
  if (!m) throw Object.assign(new Error(sprintf(__('There is no model called %s'), type)), { code: 'not_found' });
  const view = await buildEditor(type, id, { mode: 'page', bin: params.get('bin') === '1', parent: params.get('parent'), ctx,
    onSaved: (node, created) => { if (created) navigate('#/c/' + type + '/' + node.id); },
    onGone: () => navigate('#/c/' + type) });
  ctx.setCrumbs([{ text: label(m), emoji: emojiOf(m), href: '#/c/' + type }, { text: view.title(), href: location.hash }]);
  view.onTitle = (t) => ctx.setCrumbs([{ text: label(m), emoji: emojiOf(m), href: '#/c/' + type }, { text: t, href: location.hash }]);
  ctx.onSave(view.save);
  return view.el;
}

export function openEntry(type, id, { bin, onSaved, ctx, parent } = {}) {
  let handle;
  let view;
  const panel = h('div', { class: 'mx-peek', role: 'dialog' }, h('div', { class: 'mx-peek-body' }, h('div', { style: { padding: '40px' } }, ctx.skeletonRows(10))));
  const discardOk = () => !(view && view.dirty()) || confirm(__('Discard unsaved changes?'));
  handle = overlay(() => panel, { canClose: discardOk, onClose: () => { ctx.onLeave(null); if (view && view.destroy) view.destroy(); } });
  buildEditor(type, id, { mode: 'peek', bin, ctx, parent,
    onSaved: (node, created) => { if (onSaved) onSaved(node, created); },
    onGone: () => { handle.close(); if (onSaved) onSaved(); },
    onClose: () => handle.close() }).then((v) => {
    view = v;
    ctx.onLeave(discardOk);
    fill(panel, v.el);
    const keys = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); v.save(); } };
    panel.addEventListener('keydown', keys, true);
  }).catch((error) => { handle.close(); fail(error); });
}

export async function buildEditor(type, id, opts) {
  const m = model(type);
  const ctx = opts.ctx;
  const rels = Object.keys(m.relations || {});
  let node = opts.single ? await api('GET', 'single/' + type + qs({ expand: rels.join(','), lang: 'all' })) : id ? await api('GET', 'items/' + type + '/' + id + qs({ expand: rels.join(','), bin: opts.bin ? 1 : '', lang: 'all' })) : null;
  if (node && node.id === null) node = null;
  const languages = state.languages || [];
  const translatable = Object.keys(m.fields || {}).filter((f) => m.fields[f].translatable);
  let lang = languages[0] ? languages[0].code : '';
  const fields = m.fields || {};
  const titleField = displayField(m);
  let editors = {};
  let relEditors = {};
  let parentEditor = null;
  let dirty = false;
  let saving = false;
  let titleListener = null;
  const errors = {};

  const root = h('div', {});
  const bar = h('div', { class: 'mx-savebar', style: opts.mode === 'peek' ? { padding: '8px 16px' } : {} });
  const content = h('div', {});
  const aside = h('aside', { class: 'mx-aside' });

  function markDirty() {
    if (!dirty) { dirty = true; drawBar(); }
  }

  function title() {
    return node ? titleOf(node) : sprintf(__('New %s'), singular(m).toLowerCase());
  }

  function drawBar() {
    const deleted = node && node.deleted;
    const moreBtn = button('', { ghost: true, icon: 'more', title: __('More') });
    moreBtn.addEventListener('click', () => menu(moreBtn, [
      node ? { text: __('Copy id'), icon: 'copy', onClick: () => copy(node.id) } : null,
      node ? { text: __('Copy API address'), icon: 'link', onClick: () => copy(state.urls.rest + 'items/' + type + '/' + node.id) } : null,
      node && !deleted ? { text: __('Duplicate'), icon: 'copy', onClick: duplicate } : null,
      node && m.pages && m.pages.base && node.data[m.pages.slug] ? { text: __('View on site'), icon: 'external', onClick: () => window.open((state.site.url || '/').replace(/\/$/, '') + '/' + m.pages.base + '/' + encodeURIComponent(node.data[m.pages.slug]) + '/', '_blank') } : null,
      state.user.admin ? { text: __('Edit model'), icon: 'layers', onClick: () => { if (opts.onClose) opts.onClose(); navigate('#/models/' + type); } } : null,
      node && !deleted ? '-' : null,
      node && !deleted ? { text: __('Move to bin'), icon: 'trash', danger: true, onClick: remove } : null,
    ], { align: 'end' }));
    fill(bar, 
      opts.mode === 'peek' ? button('', { ghost: true, icon: 'chevronRight', title: __('Close'), onClick: () => opts.onClose() }) : null,
      opts.mode === 'peek' && node ? button('', { ghost: true, icon: 'maximize', title: __('Open as page'), onClick: () => { opts.onClose(); navigate('#/c/' + type + '/' + node.id); } }) : null,
      h('span', { class: 'mx-row mx-small mx-muted' },
        deleted ? h('span', { class: 'mx-badge is-danger' }, __('In the bin')) : dirty ? h('span', { class: 'mx-row', style: { color: 'var(--mx-warning)' } }, h('span', { class: 'mx-dot' }), __('Unsaved changes')) : node ? h('span', { class: 'mx-row' }, icon('check', 14), sprintf(__('Saved %s'), ago(node.updated))) : __('Not saved yet'),
        node ? h('span', { class: 'mx-badge is-square' }, sprintf(__('rev %s'), node.rev)) : null),
      h('div', { class: 'mx-spacer' }),
      deleted ? button(__('Restore'), { icon: 'restore', onClick: restore }) : null,
      deleted && state.user.admin ? button(__('Erase forever'),{ danger: true, icon: 'trash', onClick: purge }) : null,
      !deleted && m.publishing && editors[m.publishing.field] ? publishButton() : null,
      !deleted ? button(saving ? __('Saving…') : __('Save'),{ primary: true, disabled: saving, onClick: save, title: (navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+') + 'S' }) : null,
      moreBtn);
  }

  function publishButton() {
    const f = m.publishing.field;
    const live = node && node.data[f] === 'published';
    return button(live ? __('Unpublish') : __('Publish'),{ icon: live ? 'eyeOff' : 'globe', onClick: async () => {
      const el = editors[f] && editors[f].el;
      if (el && el.tagName === 'SELECT') el.value = live ? (fields[f].values.find((v) => v !== 'published') || '') : 'published';
      await save();
    } });
  }

  function prop(name, def, ed) {
    const k = kindOf(def);
    return h('div', { class: 'mx-prop' + (errors[name] ? ' has-error' : ''), 'data-field': name },
      h('div', { class: 'mx-prop-name' }, icon(k.icon, 15), h('span', { class: 'mx-truncate' }, def.label || ctx.titleCase(name)), def.required ? h('span', { class: 'mx-req', style: { color: 'var(--mx-danger)' } }, '*') : null, def.help ? helpDot(def.help) : null),
      h('div', { class: 'mx-prop-value' }, ed.el, errors[name] ? h('div', { class: 'mx-error-text', style: { padding: '2px 10px' } }, errors[name]) : null));
  }

  function block(name, def, ed, extra) {
    const k = kindOf(def);
    return h('div', { class: 'mx-block', 'data-field': name },
      h('div', { class: 'mx-block-title' }, icon(k.icon, 14), def.label || ctx.titleCase(name), def.required ? h('span', { style: { color: 'var(--mx-danger)' } }, '*') : null, def.help ? helpDot(def.help) : null,
        h('span', { class: 'mx-faint', style: { fontWeight: 400 } }, formatHint(def)), extra || null),
      ed.el, errors[name] ? h('div', { class: 'mx-error-text' }, errors[name]) : null);
  }

  function langBar() {
    if (languages.length < 2 || !translatable.length || !node) return null;
    return h('div', { class: 'mx-row', style: { marginBottom: '14px' } }, icon('globe', 15), ctx.segment(languages.map((l) => [l.code, l.name]), lang, (v) => {
      if (dirty && !confirm(__('Switch language and drop unsaved changes?'))) { drawForm(); return; }
      lang = v;
      dirty = false;
      drawBar();
      drawForm();
    }), lang !== languages[0].code ? h('span', { class: 'mx-small mx-muted' }, sprintf(__('Only translatable fields are shown. Empty fields fall back to %s.'), languages[0].name)) : null);
  }

  function drawForm(draft) {
    Object.values(editors).forEach((e) => e.destroy && e.destroy());
    const translating = languages.length > 1 && lang !== languages[0].code;
    const fresh = !node;
    const data = draft || (translating ? Object.assign({}, ((node.data._i18n || {})[lang]) || {}) : node ? node.data : {});
    editors = {};
    relEditors = {};
    const deleted = node && node.deleted;
    const props = [];
    const blocks = [];
    let titleInput = null;
    if (titleField && (!translating || fields[titleField].translatable)) {
      titleInput = h('input', { class: 'mx-entry-title', placeholder: fields[titleField].label || __('Untitled'), value: data[titleField] ?? '', maxlength: fields[titleField].max || null, 'aria-label': fields[titleField].label || titleField });
      titleInput.addEventListener('input', () => { if (titleListener) titleListener(titleInput.value || __('Untitled')); });
      editors[titleField] = { el: titleInput, get: () => (titleInput.value === '' ? null : titleInput.value) };
    }
    if ((m.parent || []).length) {
      parentEditor = relationEditor({ to: m.parent, cardinality: 'one' }, node && node.parent ? [node.parent] : opts.parent ? [opts.parent] : []);
      props.push(h('div', { class: 'mx-prop' }, h('div', { class: 'mx-prop-name' }, icon('layers', 15), __('Parent')), h('div', { class: 'mx-prop-value' }, parentEditor.el)));
    }
    for (const [name, def] of Object.entries(fields)) {
      if (name === titleField) continue;
      if (translating && !def.translatable) continue;
      if (name === 'wpId' && m.attach) continue;
      const ed = editor(def, data[name], name, { fresh });
      editors[name] = ed;
      (isProperty(def) ? props : blocks).push(isProperty(def) ? prop(name, def, ed) : block(name, def, ed));
    }
    for (const rel of translating ? [] : rels) {
      const definition = m.relations[rel];
      const current = node ? [].concat(node.relations[rel] || []) : [];
      const ed = relationEditor(definition, current, { onOpen: (t, i) => { if (opts.onClose) opts.onClose(); navigate('#/c/' + t + '/' + i); } });
      relEditors[rel] = ed;
      const item = { kind: 'relation', relation: true, label: definition.label || ctx.titleCase(rel) };
      if ((definition.cardinality || 'many') === 'one') props.push(prop(rel, item, ed));
      else blocks.push(block(rel, item, ed, h('span', { class: 'mx-faint', style: { fontWeight: 400 } }, '→ ' + definition.to.map((t) => t === '*' ? __('any model') : label(model(t))).join(', '))));
    }
    fill(content, 
      langBar(),
      deleted ? h('div', { class: 'mx-callout is-danger', style: { marginBottom: '20px' } }, icon('trash', 16), h('div', {}, sprintf(__('This entry is in the bin since %s. Restore it to edit; its links come back too.'), when(node.deleted)))) : null,
      h('div', { style: { fontSize: '40px', lineHeight: 1, marginBottom: '6px' } }, emojiOf(m)),
      titleInput || h('div', { class: 'mx-entry-title' }, title()),
      props.length ? h('div', { class: 'mx-props' }, props) : null,
      props.length && blocks.length ? h('div', { style: { borderTop: '1px solid var(--mx-border)', margin: '0 0 22px' } }) : null,
      blocks,
      ctx.ext.entryPanels.map((p) => p.render ? p.render({ type, node, model: m, ctx, reload: reloadNode }) : null));
    if (deleted) content.querySelectorAll('input, textarea, select, button').forEach((el) => { if (!el.closest('.mx-savebar')) el.disabled = true; });
  }

  async function drawAside() {
    if (!node) {
      fill(aside, h('div', { class: 'mx-aside-section' }, h('div', { class: 'mx-aside-title' }, __('Tips')),
        h('div', { class: 'mx-small mx-muted mx-stack' }, h('div', {}, __('Fields marked * are required.')), h('div', {}, sprintf(__('Press %s to save.'), navigator.platform.includes('Mac') ? '⌘S' : 'Ctrl+S')), h('a', { href: '#/help/first-entries', class: 'mx-small', style: { color: 'var(--mx-accent-text)' } }, __('Editing content →')))));
      return;
    }
    const children = state.types.filter((t) => (t.parent || []).includes(type) && (t.kind || 'node') === 'node');
    fill(aside, 
      h('div', { class: 'mx-aside-section' }, h('div', { class: 'mx-aside-title' }, __('Details')),
        h('dl', { class: 'mx-kv' },
          h('dt', {}, __('ID')), h('dd', { class: 'mx-mono' }, node.id),
          h('dt', {}, __('Revision')), h('dd', {}, node.rev),
          h('dt', {}, __('Created')), h('dd', {}, when(node.created)),
          h('dt', {}, __('Updated')), h('dd', {}, when(node.updated)),
          node.parent ? [h('dt', {}, __('Parent')), h('dd', {}, h('a', { href: '#/c/' + typeOfId(node.parent) + '/' + node.parent, class: 'mx-mono' }, node.parent))] : null)),
      children.length ? h('div', { class: 'mx-aside-section' }, h('div', { class: 'mx-aside-title' }, __('Children')),
        h('div', { class: 'mx-stack', style: { gap: '6px' } }, children.map((c) => h('div', { class: 'mx-row' },
          h('a', { href: '#/c/' + c.type + '?parent=' + node.id, class: 'mx-row' }, emojiOf(c), label(c)), h('span', { class: 'mx-spacer' }),
          button(__('Add'), { small: true, icon: 'plus', onClick: () => { if (opts.onClose) opts.onClose(); navigate('#/c/' + c.type + '/new?parent=' + node.id); } }))))) : null,
      historyBox(),
      h('div', { class: 'mx-aside-section' }, h('div', { class: 'mx-aside-title' }, __('Fetch this entry')),
        codeBlock([
          { label: 'curl', lang: 'bash', code: 'curl "' + state.urls.rest + 'items/' + type + '/' + node.id + '"' },
          { label: 'JS', lang: 'js', code: "const res = await fetch('" + state.urls.rest + 'items/' + type + '/' + node.id + "');\nconst entry = await res.json();" },
        ])));
  }

  function historyBox() {
    const panels = ctx.ext.entryAside.map((p) => p.render({ type, node, model: m, ctx, reload: async () => { await reloadNode(); if (opts.onSaved) opts.onSaved(node, false); } })).filter(Boolean);
    if (panels.length) return panels;
    return state.user.admin ? h('div', { class: 'mx-aside-section' }, h('div', { class: 'mx-aside-title mx-row' }, __('History'), h('span', { class: 'mx-spacer' }), h('a', { href: '#/pro?feature=history', class: 'mx-badge is-pro' }, __('Pro'))),
      h('div', { class: 'mx-small mx-muted' }, __('See every change, who made it, compare versions and restore any of them.'))) : null;
  }

  function collect() {
    const data = {};
    for (const [name, ed] of Object.entries(editors)) {
      const v = ed.get();
      if (v === undefined) continue;
      if (v === null && !node) continue;
      data[name] = v;
    }
    const relations = {};
    for (const [rel, ed] of Object.entries(relEditors)) relations[rel] = ed.get();
    const body = { data, relations };
    if (parentEditor) body.parent = parentEditor.get()[0] || null;
    if (node) body.rev = node.rev;
    return body;
  }

  async function save() {
    if (saving || (node && node.deleted)) return;
    let body;
    try { body = collect(); } catch (error) { fail(error); return; }
    saving = true;
    drawBar();
    Object.keys(errors).forEach((k) => delete errors[k]);
    try {
      const created = !node;
      const translating = languages.length > 1 && node && lang !== languages[0].code;
      let saved;
      if (translating) {
        const i18n = Object.assign({}, node.data._i18n || {});
        i18n[lang] = body.data;
        saved = await api('PATCH', 'items/' + type + '/' + node.id, { rev: node.rev, data: { _i18n: i18n } });
      } else if (opts.single) {
        saved = await api('PUT', 'single/' + type, { data: body.data, rev: node ? node.rev : undefined });
      } else {
        saved = created ? await api('POST', 'items/' + type, body) : await api('PUT', 'items/' + type + '/' + node.id, body);
      }
      node = await api('GET', 'items/' + type + '/' + saved.id + qs({ expand: rels.join(','), lang: 'all' }));
      dirty = false;
      toast(created ? sprintf(__('%s created'), singular(m)) : __('Saved'));
      if (created) refresh();
      if (opts.onSaved) opts.onSaved(node, created && !opts.single);
      if (!created || opts.mode === 'peek' || opts.single) { drawForm(); drawAside(); }
    } catch (error) {
      if (error.code === 'conflict') conflict();
      else {
        if (error.field) {
          errors[error.field.split('.')[0]] = error.message;
          drawForm(body.data);
          const el = content.querySelector('[data-field="' + error.field.split('.')[0] + '"]');
          if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        fail(error);
      }
    } finally {
      saving = false;
      drawBar();
    }
  }

  function conflict() {
    modal({ title: __('Someone else saved this entry'), icon: 'alert',
      body: h('p', { class: 'mx-muted' }, __('Another editor or an API client saved a newer version while you were editing. Load their version to continue; copy anything you want to keep first.')),
      actions: (handle) => [button(__('Keep editing'), { onClick: () => handle.close() }), button(__('Load latest'),{ primary: true, onClick: async () => { handle.close(); await reloadNode(); } })] });
  }

  async function reloadNode() {
    node = await api('GET', 'items/' + type + '/' + node.id + qs({ expand: rels.join(','), bin: node.deleted ? 1 : '', lang: 'all' }));
    dirty = false;
    drawBar();
    drawForm();
    drawAside();
  }

  async function remove() {
    if (!(await confirmDialog({ title: sprintf(__('Move "%s" to the bin?'), title()), text: __('Its links are hidden too. You can restore it with everything intact.'), confirm: __('Move to bin'), danger: true }))) return;
    try {
      await api('DELETE', 'items/' + type + '/' + node.id + qs({ rev: node.rev }));
      toast(__('Moved to the bin'));
      refresh();
      opts.onGone();
    } catch (error) { fail(error); }
  }

  async function restore() {
    try {
      await api('POST', 'items/' + type + '/' + node.id + '/restore', { rev: node.rev });
      toast(__('Restored'));
      refresh();
      node.deleted = null;
      await reloadNode();
      if (opts.onSaved) opts.onSaved(node, false);
    } catch (error) { fail(error); }
  }

  async function purge() {
    if (!(await confirmDialog({ title: sprintf(__('Erase "%s" forever?'), title()), text: __('This removes the entry and its links permanently. It cannot be undone.'), confirm: __('Erase'), danger: true }))) return;
    try {
      await api('DELETE', 'items/' + type + '/' + node.id + qs({ purge: 1 }));
      toast(__('Erased'));
      opts.onGone();
    } catch (error) { fail(error); }
  }

  async function duplicate() {
    try {
      const body = collect();
      delete body.rev;
      const data = body.data;
      if (titleField && data[titleField]) data[titleField] = sprintf(__('%s (copy)'), data[titleField]);
      Object.entries(fields).forEach(([f, def]) => { if (def.secret || def.format === 'slug') delete data[f]; });
      const copyNode = await api('POST', 'items/' + type, body);
      toast(__('Duplicated'));
      refresh();
      if (opts.onClose) opts.onClose();
      navigate('#/c/' + type + '/' + copyNode.id);
    } catch (error) { fail(error); }
  }

  drawBar();
  drawForm();
  drawAside();
  content.addEventListener('input', markDirty);
  content.addEventListener('change', markDirty);
  content.addEventListener('click', (e) => { if (e.target.closest('.mx-switch, .mx-chip button, .mx-repeat button, .mx-btn')) markDirty(); });
  const grid = opts.mode === 'page'
    ? h('div', { class: 'mx-page', style: { maxWidth: '1180px' } }, h('div', { class: 'mx-entry-grid' }, h('div', { class: 'mx-doc' }, content), aside))
    : h('div', { style: { padding: '28px 40px 60px' } }, content, h('div', { style: { marginTop: '28px' } }, aside));
  if (opts.mode === 'peek') {
    root.className = 'mx-peek-inner';
    root.append(bar, h('div', { class: 'mx-peek-body' }, grid));
  } else {
    root.append(bar, grid);
  }
  const view = { el: root, save, title, dirty: () => dirty, destroy: () => Object.values(editors).forEach((e) => e.destroy && e.destroy()) };
  Object.defineProperty(view, 'onTitle', { set: (fn) => { titleListener = fn; } });
  return view;
}
