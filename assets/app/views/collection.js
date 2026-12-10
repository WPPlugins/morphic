import { fill, h, icon, api, qs, model, label, singular, emojiOf, displayField, titleOf, button, navigate, popover, menu, fail, toast, empty, skeletonRows, overlay, confirmDialog, hasPro, ago, state, input, select, tip, __, _n, sprintf } from '../core.js';
import { scalarCell } from '../fields.js';
import { openEntry } from './entry.js';

const SCALAR = ['text', 'number', 'bool', 'time', 'enum', 'richtext', 'media', 'id', 'list'];

export default async function collection({ type, params }, ctx) {
  const m = model(type);
  if (!m || (m.kind || 'node') !== 'node') throw Object.assign(new Error(sprintf(__('There is no model called %s'), type)), { code: 'not_found' });
  ctx.setCrumbs([{ text: label(m), emoji: emojiOf(m), href: '#/c/' + type }]);
  const info = await api('GET', 'types/' + type);
  const fields = m.fields || {};
  const titleField = displayField(m);
  const candidates = Object.keys(fields).filter((f) => f !== titleField && SCALAR.includes(fields[f].kind) && !fields[f].secret);
  const storeKey = 'morphic.columns.' + type;
  let columns = JSON.parse(localStorage.getItem(storeKey) || 'null') || candidates.slice(0, 4);
  columns = columns.filter((c) => candidates.includes(c));
  const searchable = info.paths.filter((p) => p.op === 'search');
  const indexes = info.paths.filter((p) => p.op === 'find');
  const lenses = hasPro('lenses') ? info.paths.filter((p) => p.op === 'lens') : [];
  const st = { view: params.get('view') || 'all', reverse: true, filter: null, q: '', items: [], next: null, loading: false, selected: new Set(), everything: false };

  const root = h('div', { class: 'mx-page is-wide' });
  const head = h('div', { class: 'mx-page-head' });
  const tabs = h('div', { class: 'mx-tabs', style: { marginBottom: '0' } });
  const toolbar = h('div', { class: 'mx-toolbar' });
  const chips = h('div', { class: 'mx-chipbar' });
  const body = h('div');
  const bulk = h('div');

  const canCreate = state.user.admin || ((m.access || {}).create || []).length > 0;

  fill(head,
    h('div', { class: 'mx-page-icon' }, emojiOf(m)),
    h('div', {}, h('div', { class: 'mx-page-title' }, label(m)), h('div', { class: 'mx-page-sub' }, m.description || sprintf(_n('%s entry', '%s entries', state.counts[type] ?? 0), (state.counts[type] ?? 0).toLocaleString()))),
    h('div', { class: 'mx-page-actions' },
      canCreate ? button(sprintf(__('New %s'), singular(m).toLowerCase()), { primary: true, icon: 'plus', onClick: () => openEntry(type, null, { onSaved: reload, ctx }) }) : null,
      (() => {
        const more = button('', { icon: 'more', title: __('More') });
        more.addEventListener('click', () => menu(more, [
          state.user.admin ? { text: __('Edit model'), icon: 'layers', onClick: () => navigate('#/models/' + type) } : null,
          { text: sprintf(__('API for %s'), label(m)), icon: 'code', onClick: () => navigate('#/api/' + type) },
          { text: __('Copy API address'), icon: 'link', onClick: () => ctx.copy(state.urls.rest + 'items/' + type) },
          state.user.admin ? '-' : null,
          state.user.admin ? { text: __('Export as JSON'), icon: 'download', onClick: exportJson } : null,
          state.user.admin ? { text: __('Import from JSON'), icon: 'upload', onClick: () => importJson('json') } : null,
          state.user.admin ? { text: hasPro('csv') ? __('Export as CSV') : __('Export as CSV (Pro)'), icon: hasPro('csv') ? 'download' : 'lock', onClick: () => (hasPro('csv') ? exportCsv() : ctx.navigate(state.pro && state.pro.active ? '#/settings/license' : '#/pro?feature=csv')) } : null,
          state.user.admin ? { text: hasPro('csv') ? __('Export as Parquet') : __('Export as Parquet (Pro)'), icon: hasPro('csv') ? 'download' : 'lock', onClick: () => (hasPro('csv') ? exportParquet() : ctx.navigate(state.pro && state.pro.active ? '#/settings/license' : '#/pro?feature=csv')) } : null,
          state.user.admin ? { text: hasPro('csv') ? __('Import from CSV') : __('Import from CSV (Pro)'), icon: hasPro('csv') ? 'upload' : 'lock', onClick: () => (hasPro('csv') ? importJson('csv') : ctx.navigate(state.pro && state.pro.active ? '#/settings/license' : '#/pro?feature=csv')) } : null,
        ], { align: 'end' }));
        return more;
      })()));

  async function exportJson() {
    try {
      const data = await api('GET', 'export/' + type);
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: type + '-' + new Date().toISOString().slice(0, 10) + '.json' });
      a.click();
      toast(sprintf(_n('%d entry exported', '%d entries exported', data.count), data.count));
    } catch (error) { fail(error); }
  }

  async function exportCsv() {
    try {
      const data = await api('GET', 'export/' + type + '/csv');
      const a = h('a', { href: URL.createObjectURL(new Blob([data.csv], { type: 'text/csv' })), download: data.filename });
      a.click();
      toast(sprintf(_n('%d entry exported', '%d entries exported', data.rows), data.rows));
    } catch (error) { fail(error); }
  }

  async function exportParquet() {
    try {
      const data = await api('GET', 'export/' + type + '/parquet');
      const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
      const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.apache.parquet' })), download: data.filename });
      a.click();
      toast(sprintf(_n('%d entry exported', '%d entries exported', data.rows), data.rows));
    } catch (error) { fail(error); }
  }

  function importJson(format) {
    const csv = format === 'csv';
    const file = h('input', { type: 'file', accept: csv ? 'text/csv,.csv' : 'application/json,.json' });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      const text = await file.files[0].text();
      let entries = [];
      if (!csv) {
        let parsed;
        try { parsed = JSON.parse(text); } catch (e) { fail(new Error(__('That file is not valid JSON'))); return; }
        entries = Array.isArray(parsed) ? parsed : parsed.entries || [];
      }
      let mode = 'upsert';
      ctx.modal({ title: csv ? sprintf(__('Import CSV into %s'), label(m)) : sprintf(_n('Import %d entry into %s', 'Import %d entries into %s', entries.length), entries.length, label(m)), icon: 'upload',
        body: h('div', { class: 'mx-stack' }, h('p', { class: 'mx-muted' }, __('Entries are checked like any save. Failed entries are listed and skipped; the rest are imported.')),
          ctx.field(__('When an entry with the same id exists'), ctx.segment([['upsert', __('Update it')], ['create', __('Create a copy')]], mode, (v) => { mode = v; }))),
        actions: (hd) => [button(__('Cancel'), { onClick: () => hd.close() }), button(__('Import'), { primary: true, onClick: async () => {
          hd.close();
          try {
            const res = csv ? await api('POST', 'import/' + type + '/csv', { csv: text, mode }) : await api('POST', 'import/' + type, { entries, mode });
            toast(res.failed.length ? sprintf(__('%1$d created, %2$d updated, %3$d failed'), res.created, res.updated, res.failed.length) : sprintf(__('%1$d created, %2$d updated'), res.created, res.updated), res.failed.length ? 'error' : 'success');
            if (res.failed.length) ctx.modal({ title: sprintf(_n('%d entry was not imported', '%d entries were not imported', res.failed.length), res.failed.length), body: h('div', { class: 'mx-stack' }, res.failed.slice(0, 50).map((f) => h('div', { class: 'mx-small' }, h('strong', {}, '#' + (f.index + 1) + ' '), f.error))) });
            await ctx.refresh();
            reload();
          } catch (error) { fail(error); }
        } })] });
    });
    file.click();
  }

  function drawTabs() {
    const tab = (id, text, iconName, extra) => h('button', { type: 'button', class: 'mx-tab' + (st.view === id ? ' is-active' : ''), onclick: () => { st.view = id; st.filter = null; st.q = ''; drawTabs(); drawToolbar(); reload(); } }, icon(iconName, 14), text, extra || null);
    fill(tabs,
      tab('all', __('All'), 'table'),
      lenses.map((l) => tab('lens:' + l.name, ctx.titleCase(l.name), 'view')),
      hasPro('lenses') ? null : tab('locked:views', __('Views'), 'view', h('span', { class: 'mx-badge is-pro' }, __('Pro'))),
      tab('bin', __('Bin'), 'trash'));
  }

  function drawToolbar() {
    const isLens = st.view.startsWith('lens:');
    const parts = [];
    if (searchable.length && st.view === 'all') {
      const box = input(st.q, { type: 'search', placeholder: sprintf(__('Search %s…'), label(m).toLowerCase()) });
      box.addEventListener('input', ctx.debounce(() => { st.q = box.value.trim(); st.filter = null; reload(); }, 250));
      parts.push(h('div', { class: 'mx-search' }, icon('search', 14), box));
    }
    if (st.view === 'all' && indexes.length) {
      const btn = button(__('Filter'), { small: true, ghost: true, icon: 'filter' });
      btn.addEventListener('click', () => filterPopover(btn));
      parts.push(btn);
    } else if (st.view === 'all' && state.user.admin) {
      parts.push(tip(button(__('Filter'), { small: true, ghost: true, icon: 'filter', onClick: () => navigate('#/models/' + type + '?tab=fields') }), __('Turn on "Filter by this field" on a field to filter by it')));
    }
    if (isLens) {
      const path = lenses.find((l) => 'lens:' + l.name === st.view);
      if (path.fields.length) {
        const btn = button(sprintf(__('Group: %s'), path.fields.join(', ')), { small: true, ghost: true, icon: 'filter' });
        btn.addEventListener('click', () => lensPopover(btn, path));
        parts.push(btn);
      }
    }
    const order = button(st.reverse ? __('Newest first') : __('Oldest first'), { small: true, ghost: true, icon: 'sort', onClick: () => { st.reverse = !st.reverse; drawToolbar(); reload(); } });
    if (!st.q) parts.push(order);
    if (!isLens) {
      const cols = button(__('Columns'), { small: true, ghost: true, icon: 'columns' });
      cols.addEventListener('click', () => popover(cols, () => candidates.map((c) => h('label', { class: 'mx-menu-item' },
        h('input', { type: 'checkbox', checked: columns.includes(c), onchange: (e) => {
          columns = e.target.checked ? candidates.filter((x) => columns.includes(x) || x === c) : columns.filter((x) => x !== c);
          localStorage.setItem(storeKey, JSON.stringify(columns));
          drawTable();
        } }), fields[c].label || ctx.titleCase(c)))));
      parts.push(cols);
    }
    fill(toolbar, ...parts, h('div', { class: 'mx-spacer' }), h('span', { class: 'mx-faint mx-small' }, st.items.length ? sprintf(__('%s shown'), st.items.length + (st.next ? '+' : '')) : ''));
    fill(chips, ...(st.filter ? [h('span', { class: 'mx-filter-chip' }, st.filter.text, h('button', { type: 'button', 'aria-label': __('Clear filter'), onclick: () => { st.filter = null; drawToolbar(); reload(); } }, icon('x', 12)))] : []));
  }

  function filterPopover(anchor) {
    let chosen = indexes[0];
    const values = {};
    popover(anchor, (pop) => {
      const box = h('div', { class: 'mx-stack', style: { padding: '8px', width: '300px' } });
      const draw = () => {
        const fieldInputs = chosen.fields.map((f) => {
          const name = f.replace(/^-/, '');
          const def = fields[name] || {};
          const control = def.kind === 'enum' ? select([['', __('Any')]].concat(def.values.map((v) => [v, v])), values['eq:' + name] || '')
            : def.kind === 'bool' ? select([['', __('Any')], ['true', __('Yes')], ['false', __('No')]], values['eq:' + name] || '')
            : input(values['eq:' + name] || '', { placeholder: __('Any'), type: def.kind === 'number' ? 'number' : def.kind === 'time' ? 'date' : 'text' });
          control.addEventListener('change', () => { values['eq:' + name] = control.value; });
          control.addEventListener('input', () => { values['eq:' + name] = control.value; });
          return ctx.field(sprintf(__('%s is'), def.label || ctx.titleCase(name)), control);
        });
        const from = input(values.gte || '', { placeholder: __('From') });
        const to = input(values.lte || '', { placeholder: __('To') });
        from.addEventListener('input', () => { values.gte = from.value; });
        to.addEventListener('input', () => { values.lte = to.value; });
        fill(box,
          indexes.length > 1 ? ctx.field(__('Filter by'), select(indexes.map((p) => [p.name, p.fields.map((f) => ctx.titleCase(f.replace(/^-/, ''))).join(' + ')]), chosen.name, { onchange: (e) => { chosen = indexes.find((p) => p.name === e.target.value); Object.keys(values).forEach((k) => delete values[k]); draw(); box.querySelector('.mx-select').focus(); } })) : null,
          fieldInputs,
          ctx.field(__('Range on the next field'), h('div', { class: 'mx-row' }, from, to), { hint: __('Fill equality from the top, then a range on the first empty field.') }),
          h('div', { class: 'mx-row' }, h('div', { class: 'mx-spacer' }), button(__('Apply'), { primary: true, small: true, onClick: () => {
            const eq = {};
            const used = [];
            for (const f of chosen.fields) {
              const name = f.replace(/^-/, '');
              const v = values['eq:' + name];
              if (v === undefined || v === '') break;
              eq[name] = v;
              used.push(sprintf(__('%1$s = %2$s'), ctx.titleCase(name), v));
            }
            if (values.gte) used.push(sprintf(__('≥ %s'), values.gte));
            if (values.lte) used.push(sprintf(__('≤ %s'), values.lte));
            st.filter = { index: chosen.name, eq, gte: values.gte || '', lte: values.lte || '', rangeField: (chosen.fields[Object.keys(eq).length] || '').replace(/^-/, ''), text: used.length ? used.join(', ') : sprintf(__('Sorted by %s'), chosen.name) };
            pop.close();
            drawToolbar();
            reload();
          } })));
      };
      draw();
      return box;
    }, { width: 316 });
  }

  function lensPopover(anchor, path) {
    popover(anchor, (pop) => {
      const inputs = path.fields.map((f) => input((st.lensKey || [])[path.fields.indexOf(f)] || '', { placeholder: f === 'author' || (m.relations || {})[f] ? __('Entry id') : __('Value') }));
      return h('div', { class: 'mx-stack', style: { padding: '8px', width: '280px' } },
        inputs.map((el, i) => ctx.field(ctx.titleCase(path.fields[i]), el)),
        h('div', { class: 'mx-hint' }, __('Fill from the top; leave empty to see every group.')),
        button(__('Apply'), { primary: true, small: true, onClick: () => {
          st.lensKey = [];
          for (const el of inputs) { if (!el.value) break; st.lensKey.push(el.value); }
          pop.close();
          reload();
        } }));
    });
  }

  async function load(cursor) {
    const isLens = st.view.startsWith('lens:');
    if (st.view === 'bin') return api('GET', 'items/' + type + qs({ bin: 1, cursor, limit: 50, reverse: st.reverse ? 1 : '' }));
    if (isLens) return api('GET', 'lens/' + type + '/' + st.view.slice(5) + qs({ key: st.lensKey || [], cursor, limit: 50, reverse: st.reverse ? 1 : '' }));
    if (st.q) return api('GET', 'search/' + type + qs({ q: st.q, limit: 50 }));
    if (st.filter) return api('GET', 'find/' + type + '/' + st.filter.index + qs({ eq: st.filter.eq, gte: st.filter.gte, lte: st.filter.lte, cursor, limit: 50, reverse: st.reverse ? 1 : '' }));
    return api('GET', 'items/' + type + qs({ cursor, limit: 50, reverse: st.reverse ? 1 : '', parent: params.get('parent') || undefined }));
  }

  async function reload() {
    st.selected.clear();
    if (st.view === 'locked:views') {
      st.items = [];
      st.next = null;
      fill(body, ctx.locked('views', sprintf(__('Saved views for %s'), label(m).toLowerCase()), sprintf(__('Lists such as "%s by author, newest first" with columns from linked entries and live counts and sums, kept current on every save and read in one step.'), label(m).toLowerCase())));
      fill(toolbar);
      return;
    }
    fill(body, h('div', { class: 'mx-table-wrap', style: { padding: '12px 16px' } }, skeletonRows(8)));
    try {
      const page = await load(null);
      st.items = page.items;
      st.next = page.next;
    } catch (error) {
      st.items = [];
      st.next = null;
      fill(body, empty({ art: error.code === 'index_building' ? '⏳' : '⚠️', title: error.code === 'index_building' ? __('Getting this ready') : __('Could not load entries'), text: error.message, action: button(__('Try again'), { onClick: reload }) }));
      drawToolbar();
      return;
    }
    drawToolbar();
    drawTable();
  }

  async function more() {
    try {
      const page = await load(st.next);
      st.items = st.items.concat(page.items);
      st.next = page.next;
      drawToolbar();
      drawTable();
    } catch (error) { fail(error); }
  }

  function open(id) {
    openEntry(type, id, { bin: st.view === 'bin', onSaved: reload, ctx });
  }

  function drawTable() {
    if (!st.items.length) {
      const filtered = st.q || st.filter || st.view !== 'all';
      fill(body, empty(filtered
        ? { art: st.view === 'bin' ? '🗑️' : '🔍', title: st.view === 'bin' ? __('The bin is empty') : __('Nothing matches'), text: st.view === 'bin' ? __('Deleted entries appear here and can be restored.') : __('Try another search or filter.') }
        : { art: emojiOf(m), title: sprintf(__('No %s yet'), label(m).toLowerCase()), text: __('Create the first one. It will be available in the API right away.'), action: canCreate ? button(sprintf(__('New %s'), singular(m).toLowerCase()), { primary: true, icon: 'plus', onClick: () => openEntry(type, null, { onSaved: reload, ctx }) }) : null }));
      drawBulk();
      return;
    }
    const isLens = st.view.startsWith('lens:');
    let table;
    if (isLens) {
      const keys = Object.keys(st.items[0]).filter((k) => k !== 'rev' && k !== 'id');
      table = h('table', { class: 'mx-table' },
        h('thead', {}, h('tr', {}, keys.map((k) => h('th', {}, ctx.titleCase(k))))),
        h('tbody', {}, st.items.map((row) => h('tr', { onclick: () => open(row.id) }, keys.map((k, i) => h('td', { class: i === 0 ? 'mx-cell-title' : '' }, scalarCell(row[k], fields[k])))))));
    } else {
      const all = st.items.length > 0 && st.items.every((n) => st.selected.has(n.id));
      table = h('table', { class: 'mx-table' },
        h('thead', {}, h('tr', {},
          h('th', { class: 'mx-cell-check' }, h('input', { type: 'checkbox', checked: all, 'aria-label': __('Select all'), onchange: (e) => { st.items.forEach((n) => (e.target.checked ? st.selected.add(n.id) : st.selected.delete(n.id))); drawTable(); } })),
          h('th', {}, h('span', { class: 'mx-th' }, icon('text', 13), titleField ? fields[titleField].label || ctx.titleCase(titleField) : __('Entry'))),
          columns.map((c) => h('th', {}, h('span', { class: 'mx-th' }, icon(ctx.kindOf(fields[c]).icon, 13), fields[c].label || ctx.titleCase(c)))),
          h('th', {}, h('span', { class: 'mx-th' }, icon('history', 13), st.view === 'bin' ? __('Deleted') : __('Updated'))))),
        h('tbody', {}, st.items.map((n) => h('tr', { class: st.selected.has(n.id) ? 'is-selected' : '', onclick: (e) => { if (e.target.type !== 'checkbox') open(n.id); } },
          h('td', { class: 'mx-cell-check' }, h('input', { type: 'checkbox', checked: st.selected.has(n.id), 'aria-label': __('Select'), onchange: (e) => { e.target.checked ? st.selected.add(n.id) : st.selected.delete(n.id); drawTable(); } })),
          h('td', { class: 'mx-cell-title' }, titleOf(n)),
          columns.map((c) => h('td', {}, scalarCell(n.data[c], fields[c]))),
          h('td', { class: 'mx-cell-faint' }, ago(st.view === 'bin' ? n.deleted : n.updated))))));
    }
    fill(body, h('div', { class: 'mx-table-wrap' }, table), st.next ? h('div', { class: 'mx-pager' }, button(__('Load more'), { onClick: more })) : null);
    drawBulk();
  }

  function drawBulk() {
    if (!st.selected.size) { st.everything = false; fill(bulk, ); return; }
    const page = st.items.length > 0 && st.items.every((n) => st.selected.has(n.id));
    if (!page) st.everything = false;
    const bin = st.view === 'bin';
    const canAll = page && (st.next || (st.q && !bin)) && (st.view === 'all' || bin);
    const matching = !bin && !selector().all;
    const total = state.counts[type] ?? 0;
    const chosen = st.items.filter((n) => st.selected.has(n.id));
    const count = st.everything ? (bin ? null : total) : st.selected.size;
    const summary = st.everything ? (bin ? __('Everything in the bin is selected') : matching ? __('All matching entries are selected') : sprintf(_n('All %s entry selected', 'All %s entries selected', total), total.toLocaleString())) : sprintf(__('%s selected'), st.selected.size);
    const act = (action, iconName, text, ask, extra = {}) => h('button', { class: 'mx-btn is-sm', type: 'button', onclick: async () => {
      if (ask && !(await confirmDialog(ask))) return;
      await runBulk(action, extra);
    } }, icon(iconName, 14), text);
    const eraseAsk = { title: st.everything ? __('Empty the bin?') : sprintf(_n('Erase %d entry forever?', 'Erase %d entries forever?', count), count), text: __('This removes the entries and their links permanently. It cannot be undone.'), confirm: __('Erase forever'), danger: true };
    const deleteAsk = { title: st.everything && matching ? __('Move all matching entries to the bin?') : st.everything ? sprintf(_n('Move all %d entry to the bin?', 'Move all %d entries to the bin?', total), total) : sprintf(_n('Move %d entry to the bin?', 'Move %d entries to the bin?', count), count), text: __('You can restore them from the bin later.'), confirm: __('Move to bin'), danger: true };
    const wipeAsk = { title: st.everything && matching ? __('Erase all matching entries forever?') : sprintf(_n('Erase %d entry forever?', 'Erase %d entries forever?', count), count), text: __('This skips the bin and removes the entries and their links permanently. It cannot be undone.'), confirm: __('Erase forever'), danger: true };
    fill(bulk, h('div', { class: 'mx-bulkbar' }, h('span', {}, summary),
      canAll && !st.everything ? h('button', { class: 'mx-btn is-sm is-ghost', type: 'button', style: { color: 'inherit' }, onclick: () => { st.everything = true; drawBulk(); } }, bin ? __('Select everything in the bin') : matching ? __('Select all matching entries') : sprintf(_n('Select all %s entry', 'Select all %s entries', total), total.toLocaleString())) : null,
      bin ? act('restore', 'restore', __('Restore')) : act('delete', 'trash', __('Delete'), deleteAsk),
      state.user.admin ? (bin ? act('purge', 'trash', __('Erase forever'), eraseAsk) : act('purge', 'trash', __('Erase forever'), wipeAsk, { skip_bin: true })) : null,
      bin || st.everything ? null : ctx.ext.bulkActions.map((a) => h('button', { class: 'mx-btn is-sm', type: 'button', onclick: () => a.run({ type, model: m, chosen, ctx, done: async () => { st.selected.clear(); await ctx.refresh(); reload(); } }) }, icon(a.icon || 'edit', 14), a.label)),
      h('button', { class: 'mx-btn is-sm is-ghost', type: 'button', style: { color: 'inherit' }, onclick: () => { st.selected.clear(); st.everything = false; drawTable(); } }, __('Clear'))));
  }

  function selector() {
    if (st.view === 'bin') return { all: true };
    if (st.q) return { q: st.q };
    if (st.filter) {
      const where = { ...st.filter.eq };
      const range = {};
      if (st.filter.gte) range.gte = st.filter.gte;
      if (st.filter.lte) range.lte = st.filter.lte;
      if (Object.keys(range).length && st.filter.rangeField) where[st.filter.rangeField] = range;
      if (Object.keys(where).length) return { where };
    }
    if (params.get('parent')) return { parent: params.get('parent') };
    return { all: true };
  }

  async function runBulk(action, extra = {}) {
    const ids = st.everything ? null : [...st.selected];
    let done = 0;
    const failed = [];
    const progress = () => fill(bulk, h('div', { class: 'mx-bulkbar', role: 'status' }, h('span', {}, sprintf(__('Working… %d done'), done))));
    progress();
    try {
      if (ids === null) {
        let cursor = '';
        do {
          const r = await api('POST', 'items/' + type + '/bulk', { action, ...extra, ...selector(), cursor });
          done += r.done;
          failed.push(...r.failed);
          cursor = r.next;
          progress();
        } while (cursor);
      } else {
        for (let i = 0; i < ids.length; i += 100000) {
          const r = await api('POST', 'items/' + type + '/bulk', { action, ...extra, ids: ids.slice(i, i + 100000) });
          done += r.done;
          failed.push(...r.failed);
          progress();
        }
      }
    } catch (error) { fail(error); }
    const text = { delete: __('%d moved to the bin'), restore: __('%d restored'), purge: __('%d erased forever') }[action];
    toast(sprintf(text, done));
    if (failed.length) fail(sprintf(_n('%1$d entry could not be changed: %2$s', '%1$d entries could not be changed: %2$s', failed.length), failed.length, failed[0].error.message));
    st.everything = false;
    await ctx.refresh();
    reload();
  }

  drawTabs();
  drawToolbar();
  root.append(head, tabs, toolbar, chips, bulk, body);
  reload();
  return root;
}
