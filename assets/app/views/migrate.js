import { __, sprintf, _n, fill, h, icon, api, state, button, navigate, input, field, switchControl, fail, toast, refresh, badge, empty, skeletonRows, modal, model, emojiOf } from '../core.js';

export default async function migrate(args, ctx) {
  if (!state.user.admin) throw Object.assign(new Error(__('Only administrators can import content.')), { code: 'forbidden' });
  ctx.setCrumbs([{ text: __('Import from WordPress'), href: '#/migrate' }]);
  const list = h('div');
  const jobs = h('div', { class: 'mx-stack', style: { gap: '12px', marginBottom: '24px' } });
  let timer = null;

  async function loadJobs() {
    let res;
    try { res = await api('GET', 'migrate/status'); } catch (error) { fail(error); return; }
    const running = res.items.some((j) => ['running', 'measuring'].includes(j.state));
    fill(jobs, res.items.map((j) => {
      const total = Math.max(1, j.total || 0);
      const pct = Math.min(100, Math.round(((j.done || 0) + (j.failed || 0)) / total * 100));
      const m = model(j.model);
      return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack' },
        h('div', { class: 'mx-row' }, h('strong', {}, (m ? emojiOf(m) + ' ' : '') + j.postType + ' → ' + j.model),
          badge(j.state === 'done' ? __('Finished') : j.state === 'measuring' ? __('Measuring speed') : __('Importing'), j.state === 'done' ? 'success' : 'warning'),
          h('span', { class: 'mx-spacer' }), j.state === 'done' ? button(sprintf(__('Open %s'), m ? m.label || j.model : j.model), { small: true, icon: 'table', onClick: () => navigate('#/c/' + j.model) }) : null),
        h('div', { class: 'mx-progress' }, h('div', { style: { width: (j.state === 'done' ? 100 : pct) + '%' } })),
        h('div', { class: 'mx-small mx-muted' }, j.failed
          ? sprintf(__('%1$d imported, %2$d failed of %3$d posts'), j.done || 0, j.failed, j.total || 0)
          : sprintf(__('%1$d imported of %2$d posts'), j.done || 0, j.total || 0)),
        j.speed ? h('div', { class: 'mx-callout is-pro' }, icon('zap', 18), h('div', {},
          h('div', { style: { fontWeight: 650, fontSize: '15px' } }, sprintf(__('%s× faster on your own content'), j.speed.factor)),
          h('div', { class: 'mx-small mx-muted' }, sprintf(__('%1$s: WordPress %2$s ms, Morphic %3$s ms (median of 5, caches emptied).'), j.speed.question || __('Latest 20 published'), Math.round(j.speed.wordpress * 100) / 100, Math.round(j.speed.morphic * 100) / 100)))) : null,
        (j.errors || []).length ? h('details', {}, h('summary', { class: 'mx-small', style: { cursor: 'pointer' } }, sprintf(_n('%d post could not be imported', '%d posts could not be imported', j.errors.length), j.errors.length)),
          h('div', { class: 'mx-stack', style: { gap: '4px', marginTop: '6px' } }, j.errors.map((e) => h('div', { class: 'mx-small' }, h('strong', {}, '#' + e.post + ' '), e.error)))) : null));
    }));
    clearTimeout(timer);
    if (running) {
      api('POST', 'work').catch(() => {});
      timer = setTimeout(() => { if (document.body.contains(jobs)) loadJobs(); }, 2000);
    } else if (res.items.some((j) => j.state === 'done')) {
      refresh();
    }
  }

  async function loadScan() {
    fill(list, skeletonRows(5));
    let res;
    try { res = await api('GET', 'migrate/scan'); } catch (error) { fill(list, empty({ art: '⚠️', title: __('Could not scan this site'), text: error.message })); return; }
    const rows = res.items.filter((r) => r.count > 0 || r.acfFields > 0);
    fill(list, rows.length ? h('div', { class: 'mx-table-wrap' }, h('table', { class: 'mx-table' },
      h('thead', {}, h('tr', {}, h('th', {}, __('Content type')), h('th', {}, __('Posts')), h('th', {}, __('ACF fields')), h('th', {}, __('Address')), h('th', {}, ''))),
      h('tbody', {}, rows.map((r) => h('tr', { style: { cursor: 'default' } },
        h('td', { class: 'mx-cell-title' }, r.label, h('span', { class: 'mx-faint mx-small' }, '  ' + r.postType)),
        h('td', {}, r.count.toLocaleString()), h('td', {}, r.acfFields ? badge(sprintf(_n('%d field', '%d fields', r.acfFields), r.acfFields), 'accent') : h('span', { class: 'mx-faint' }, '—')),
        h('td', { class: 'mx-mono mx-small' }, '/' + r.rewrite + '/…'),
        h('td', { style: { textAlign: 'right' } }, r.exists ? badge(__('Imported'), 'success') : button(__('Import'), { small: true, primary: true, icon: 'download', onClick: () => start(r) }))))))) : empty({ art: '📭', title: __('Nothing to import'), text: __('No custom post types with content were found on this site.') }));
  }

  function start(r) {
    const name = input(r.suggestedModel, { code: true });
    let pages = true;
    modal({ title: sprintf(__('Import %s'), r.label), icon: 'download', body: h('div', { class: 'mx-stack' },
      h('p', { class: 'mx-muted' }, r.acfFields
        ? sprintf(__('%1$s posts and %2$d ACF fields become a Morphic model. Your posts stay where they are; nothing is deleted.'), r.count.toLocaleString(), r.acfFields)
        : sprintf(__('%s posts become a Morphic model. Your posts stay where they are; nothing is deleted.'), r.count.toLocaleString())),
      field(__('Model name'), name, { hint: sprintf(__('Used in the API, for example /items/%s'), r.suggestedModel) }),
      h('div', { class: 'mx-row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', { style: { fontWeight: 550 } }, __('Serve the same addresses')), h('div', { class: 'mx-hint' }, sprintf(__('Entries open at /%s/slug/, like before.'), r.rewrite))), switchControl(true, (v) => { pages = v; })),
      h('div', { class: 'mx-callout is-info' }, icon('info', 16), h('div', { class: 'mx-small' }, __('The model also shows in WordPress, so SEO plugins, sitemaps and get_field() keep working.')))),
      actions: (hd) => [button(__('Cancel'), { onClick: () => hd.close() }), button(__('Start import'), { primary: true, icon: 'download', onClick: async () => {
        try {
          await api('POST', 'migrate/start', { postType: r.postType, model: name.value.trim(), pages });
          hd.close();
          toast(__('Import started'));
          await refresh();
          loadScan();
          loadJobs();
        } catch (error) { fail(error); }
      } })] });
  }

  loadJobs();
  loadScan();
  return h('div', { class: 'mx-page' },
    h('div', { class: 'mx-page-head' }, h('div', {}, h('div', { class: 'mx-page-title' }, __('Import from WordPress')),
      h('div', { class: 'mx-page-sub' }, __('Move custom post types and their ACF fields into Morphic in one step. Repeaters, flexible content, relationships and images come along, and you get a speed report on your own content.')))),
    jobs, list);
}
