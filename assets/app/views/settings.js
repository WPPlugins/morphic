import { fill, h, icon, api, state, model, models, label, button, input, select, switchControl, field, badge, fail, toast, confirmDialog, theme, applyTheme, segment, codeBlock, copy, cfg, ago, __, _n, sprintf } from '../core.js';
import { languageList } from '../langswitch.js';

export default async function settings({ tab }, ctx) {
  if (!state.user.admin) throw Object.assign(new Error(__('Only administrators can change settings.')), { code: 'forbidden' });
  const injected = ctx.ext.settingsTabs;
  const lockedTabs = [['activity', __('Activity log'), 'activity', 'audit', __('Every change on the site with who made it and which fields changed, filterable and exportable to CSV for audits and compliance.')]]
    .filter(([id]) => !injected.some((t) => t.id === id));
  const tabs = [['general', __('General'), 'settings'], ['history', __('History'), 'history'], ['languages', __('Languages'), 'globe'], ['keys', __('API keys'), 'key'], ['webhooks', __('Webhooks'), 'webhook'], ['appearance', __('Appearance'), 'sun']]
    .concat(injected.map((t) => [t.id, t.label, t.icon]))
    .concat(lockedTabs.map(([id, text, i]) => [id, text, i, true]));
  ctx.setCrumbs([{ text: __('Settings'), href: '#/settings' }, { text: (tabs.find((t) => t[0] === tab) || tabs[0])[1], href: '#/settings/' + tab }]);
  const plugged = injected.find((t) => t.id === tab);
  const lockedTab = lockedTabs.find((t) => t[0] === tab);
  const body = plugged ? await plugged.render(ctx) : lockedTab ? ctx.locked(lockedTab[3], lockedTab[1], lockedTab[4])
    : tab === 'languages' ? await languages(ctx) : tab === 'keys' ? await keys(ctx) : tab === 'webhooks' ? await webhooks(ctx) : tab === 'appearance' ? appearance() : tab === 'history' ? await history() : await general(ctx);
  const tabBar = h('div', { class: 'mx-tabs' }, tabs.map(([id, text, i, isLocked]) => h('a', { class: 'mx-tab' + (tab === id ? ' is-active' : ''), href: '#/settings/' + id }, icon(i, 14), text, isLocked ? h('span', { class: 'mx-badge is-pro' }, __('Pro')) : null)));
  requestAnimationFrame(() => tabBar.querySelector('.is-active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
  return h('div', { class: 'mx-page' },
    h('div', { class: 'mx-page-head' }, h('div', {}, h('div', { class: 'mx-page-title' }, __('Settings')))),
    tabBar,
    body);
}

async function history() {
  const data = await api('GET', 'history');
  const limits = data.limits;
  const pro = limits.versions === 0 && limits.days === 0;
  let saved = data.settings;
  const values = JSON.parse(JSON.stringify(saved));
  const num = (raw) => (raw === '' ? null : Number(raw));
  const most = (key) => (limits[key] ? { min: 1, max: limits[key] } : { min: 0 });
  const site = h('div');
  const perModel = h('div', { class: 'mx-stack', style: { gap: '14px' } });
  const addBox = h('div');
  const onChoice = (value) => (value === true ? 'on' : value === false ? 'off' : '');
  const onFrom = (raw) => (raw === 'on' ? true : raw === 'off' ? false : null);
  const set = (target, key, value) => { if (value === null || Number.isNaN(value)) delete target[key]; else target[key] = value; };
  const labelled = (text, control) => h('label', { class: 'mx-stack', style: { gap: '4px' } }, h('span', { class: 'mx-hint' }, text), control);
  const numberIn = (key, value, placeholder, name, onInput) => labelled(key === 'days' ? __('Days') : __('Versions'), input(value ?? '', Object.assign({ type: 'number', placeholder, 'aria-label': name, style: { width: '110px' }, oninput: (e) => onInput(num(e.target.value)) }, most(key))));
  const inherit = (value, unit) => (value ? sprintf(unit, value) : __('No limit'));
  const drawSite = () => fill(site, h('div', { class: 'mx-stack', style: { gap: '16px' } },
    h('div', { class: 'mx-row', style: { gap: '12px' } }, switchControl(values.on, (v) => { values.on = v; }, __('Keep history')), h('span', { style: { fontWeight: 550 } }, __('Keep history'))),
    h('div', { class: 'mx-grid cols-2' },
      field(__('Versions per entry'), input(values.versions || (pro ? '' : limits.versions), Object.assign({ type: 'number', placeholder: __('No limit'), style: { width: '140px' }, oninput: (e) => { values.versions = num(e.target.value) ?? 0; } }, most('versions'))), { hint: pro ? __('Leave empty for no limit.') : sprintf(__('1 to %d.'), limits.versions) }),
      field(__('Days to keep'), input(values.days || (pro ? '' : limits.days), Object.assign({ type: 'number', placeholder: __('No limit'), style: { width: '140px' }, oninput: (e) => { values.days = num(e.target.value) ?? 0; } }, most('days'))), { hint: pro ? __('Leave empty to keep forever.') : sprintf(__('1 to %d.'), limits.days) }))));
  const fieldRows = (type, rule, m) => {
    const fields = rule.fields || {};
    const box = h('div', { class: 'mx-stack', style: { gap: '8px', paddingLeft: '14px', borderLeft: '2px solid var(--mx-border)' } });
    const draw = () => fill(box, Object.keys(fields).map((name) => {
      const f = fields[name];
      const text = (m.fields[name] && m.fields[name].label) || name;
      return h('div', { class: 'mx-row', style: { gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' } },
        h('span', { style: { flex: '1 1 140px', minWidth: 0, paddingBottom: '9px' } }, text),
        labelled(__('History'), select([['', __('Same as the entry')], ['off', __('Not kept')]], f.on === false ? 'off' : '', { style: { width: '210px' }, onchange: (e) => { set(f, 'on', e.target.value === 'off' ? false : null); } })),
        numberIn('versions', f.versions, inherit(rule.versions ?? values.versions, __('%d versions')), __('Versions') + ' ' + text, (v) => set(f, 'versions', v)),
        numberIn('days', f.days, inherit(rule.days ?? values.days, __('%d days')), __('Days') + ' ' + text, (v) => set(f, 'days', v)),
        button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { delete fields[name]; draw(); } }));
    }), select([['', __('Add a field')]].concat(Object.keys(m.fields).filter((n) => !(n in fields)).map((n) => [n, (m.fields[n].label) || n])), '', { style: { width: '200px' }, onchange: (e) => { if (e.target.value) { fields[e.target.value] = {}; rule.fields = fields; draw(); } } }));
    draw();
    return box;
  };
  const clearModel = async (type, name) => {
    if (!(await confirmDialog({ title: sprintf(__('Clear the history of %s?'), name), text: __('Earlier versions of every entry are removed for good. The entries themselves stay as they are.'), confirm: __('Clear history'), danger: true }))) return;
    try {
      let total = 0;
      let r;
      do { r = await api('DELETE', 'history/' + type); total += r.deleted; } while (r.more);
      toast(sprintf(__('%d changes removed'), total));
    } catch (e) { fail(e); }
  };
  const drawModels = () => fill(perModel, Object.keys(values.types).map((type) => {
    const m = model(type);
    if (!m) return null;
    const rule = values.types[type];
    const name = label(m);
    return h('div', { class: 'mx-stack', style: { gap: '10px', paddingBottom: '14px', borderBottom: '1px solid var(--mx-border)' } },
      h('div', { class: 'mx-row', style: { gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' } },
        h('span', { style: { fontWeight: 600, flex: '1 1 140px', minWidth: 0, paddingBottom: '9px' } }, name),
        labelled(__('History'), select([['', __('Same as the site')], ['on', __('Kept')], ['off', __('Not kept')]], onChoice(rule.on), { style: { width: '210px' }, onchange: (e) => set(rule, 'on', onFrom(e.target.value)) })),
        numberIn('versions', rule.versions, inherit(values.versions, __('%d versions')), __('Versions') + ' ' + name, (v) => set(rule, 'versions', v)),
        numberIn('days', rule.days, inherit(values.days, __('%d days')), __('Days') + ' ' + name, (v) => set(rule, 'days', v)),
        button('', { ghost: true, small: true, icon: 'history', title: __('Clear history'), onClick: () => clearModel(type, name) }),
        button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { delete values.types[type]; drawModels(); drawAdd(); } })),
      fieldRows(type, rule, m));
  }));
  const drawAdd = () => fill(addBox, select([['', __('Add a model')]].concat(models('node').filter((m) => !(m.type in values.types)).map((m) => [m.type, label(m)])), '', { style: { width: '220px' }, onchange: (e) => { if (e.target.value) { values.types[e.target.value] = {}; drawModels(); drawAdd(); } } }));
  const redraw = () => { drawSite(); drawModels(); drawAdd(); };
  redraw();
  const payload = () => {
    const types = {};
    Object.keys(saved.types).forEach((type) => { if (!(type in values.types)) types[type] = null; });
    Object.entries(values.types).forEach(([type, rule]) => {
      const fields = {};
      Object.keys((saved.types[type] || {}).fields || {}).forEach((f) => { if (!(f in (rule.fields || {}))) fields[f] = null; });
      Object.entries(rule.fields || {}).forEach(([f, r]) => { fields[f] = { on: r.on ?? null, versions: r.versions ?? null, days: r.days ?? null }; });
      types[type] = { on: rule.on ?? null, versions: rule.versions ?? null, days: rule.days ?? null, fields };
    });
    return { on: values.on, versions: values.versions || (pro ? 0 : limits.versions), days: values.days || (pro ? 0 : limits.days), types };
  };
  return h('div', { class: 'mx-stack', style: { gap: '18px', maxWidth: '900px' } },
    pro ? null : h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-row', style: { gap: '12px', flexWrap: 'wrap' } },
      h('span', { class: 'mx-muted', style: { flex: '1 1 300px' } }, sprintf(__('Morphic keeps up to %1$d versions of each entry for up to %2$d days. Pro keeps as many as you like, for as long as you like.'), limits.versions, limits.days)),
      h('a', { href: '#/pro?feature=history', class: 'mx-badge is-pro' }, __('Pro')))),
    h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack', style: { gap: '16px' } },
      h('div', { class: 'mx-section-title' }, __('Whole site')),
      h('p', { class: 'mx-muted', style: { margin: 0 } }, __('History lets you see who changed what and restore earlier versions. Changes not yet delivered to a webhook are always kept.')),
      site)),
    h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack', style: { gap: '16px' } },
      h('div', { class: 'mx-section-title' }, __('Per model and field')),
      h('p', { class: 'mx-muted', style: { margin: 0 } }, __('Empty boxes follow the setting above. A field can keep fewer versions or days than its entry, or not be kept at all.')),
      perModel,
      addBox)),
    h('div', { class: 'mx-row' }, h('span', { class: 'mx-spacer' }),
      button(__('Save'), { primary: true, onClick: async () => {
        try {
          const r = await api('PUT', 'history', payload());
          saved = r.settings;
          Object.assign(values, JSON.parse(JSON.stringify(saved)));
          redraw();
          toast(__('History settings saved'));
        } catch (e) { fail(e); }
      } })));
}

async function general(ctx) {
  const status = await api('GET', 'status');
  const builds = Object.entries(status.builds || {});
  const row = (k, v, hint) => h('div', { class: 'mx-row', style: { padding: '12px 0', borderBottom: '1px solid var(--mx-border)' } }, h('div', { style: { width: '220px', fontWeight: 550 } }, k, hint ? ctx.helpDot(hint) : null), h('div', { style: { flex: 1, minWidth: 0 } }, v));
  return h('div', { class: 'mx-stack', style: { gap: '24px' } },
    h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, h('div', { class: 'mx-card-title' }, __('This installation'))), h('div', { class: 'mx-card-body', style: { paddingTop: 0 } },
      row('Morphic', h('span', { class: 'mx-row' }, sprintf(__('Version %s'), state.version), state.pro.licensed ? badge(__('Pro'), 'pro') : badge(__('Lite')))),
      row(__('Models'), sprintf(__('%1$d models · %2$d components'), models('node').length, models('component').length)),
      row(__('REST API'), h('span', { class: 'mx-row' }, h('code', { class: 'mx-truncate' }, state.urls.rest), button('', { ghost: true, small: true, icon: 'copy', title: __('Copy'), onClick: () => copy(state.urls.rest) }))),
      status.fast ? row(__('Fast endpoint'), h('span', { class: 'mx-row' }, h('code', { class: 'mx-truncate' }, status.fast), button('', { ghost: true, small: true, icon: 'copy', title: __('Copy'), onClick: () => copy(status.fast) })), __('Serves public models without loading themes and other plugins.')) : null,
      row(__('Object cache'), status.persistentCache ? badge(__('Persistent cache active'), 'success') : h('span', { class: 'mx-row wrap' }, badge(__('Not installed'), 'warning'), h('span', { class: 'mx-small mx-muted' }, __('Install Redis or Memcached for cached reads across requests.')))),
      row(__('Background work'), builds.length ? h('div', { class: 'mx-stack', style: { gap: '4px' } }, builds.map(([k, b]) => h('span', { class: 'mx-row' }, badge(b.state, b.state === 'failed' ? 'danger' : 'warning'), h('code', {}, k), b.error ? h('span', { class: 'mx-small mx-muted' }, b.error) : null))) : badge(__('Idle'), 'success'), __('Indexes and views are filled in the background after a model changes.')))),
    interfaceLanguage(),
    h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, h('div', { class: 'mx-card-title' }, __('Encryption key for sealed fields'))), h('div', { class: 'mx-card-body mx-stack' },
      h('p', { class: 'mx-muted' }, __('Sealed fields are encrypted with a key derived from your WordPress salts. To keep them readable after changing salts or moving sites, set your own key in wp-config.php:')),
      codeBlock([{ label: 'wp-config.php', lang: 'php', code: "define('MORPHIC_SEAL_KEY', 'a long random secret');" }]))));
}

async function languages(ctx) {
  const data = await api('GET', 'settings/languages');
  const items = data.items.map((l) => Object.assign({}, l));
  const list = h('div', { class: 'mx-stack' });
  const draw = () => fill(list, items.map((l, i) => h('div', { class: 'mx-row' },
    input(l.code, { code: true, style: { width: '110px' }, placeholder: 'fr', oninput: (e) => { l.code = e.target.value.trim().toLowerCase(); } }),
    input(l.name, { placeholder: __('Français'), oninput: (e) => { l.name = e.target.value; } }),
    i === 0 ? badge(__('Default'), 'accent') : button('', { ghost: true, small: true, icon: 'trash', title: __('Remove'), onClick: () => { items.splice(i, 1); draw(); } }))),
    button(__('Add language'), { small: true, icon: 'plus', onClick: () => { items.push({ code: '', name: '' }); draw(); } }));
  draw();
  return h('div', { class: 'mx-stack', style: { gap: '18px', maxWidth: '640px' } },
    h('p', { class: 'mx-muted' }, __('The first language is the default: it is what the normal fields hold. Mark fields as Translatable in a model, then switch language in the editor. Readers ask for a language with ?lang=fr; the website follows Polylang or WPML when they are active.')),
    list,
    h('div', { class: 'mx-row' }, h('div', { class: 'mx-spacer' }), button(__('Save languages'), { primary: true, onClick: async () => {
      try { await api('PUT', 'settings/languages', { items: items.filter((l) => l.code) }); toast(__('Languages saved')); await ctx.refresh(); ctx.render(); } catch (error) { fail(error); }
    } })));
}

async function keys(ctx) {
  const data = await api('GET', 'keys');
  const create = () => {
    let write = false;
    const chosen = [];
    const name = input('', { placeholder: __('Website, Mobile app, Build server…'), autofocus: true });
    ctx.modal({ title: __('New API key'), icon: 'key', body: h('div', { class: 'mx-stack' },
      field(__('Name'), name, { hint: __('So you remember where it is used.') }),
      field(__('Models'), h('div', { class: 'mx-row wrap' }, models('node').map((m) => h('label', { class: 'mx-check mx-badge', style: { height: '26px', padding: '0 8px' } },
        h('input', { type: 'checkbox', onchange: (e) => { const i = chosen.indexOf(m.type); if (e.target.checked && i < 0) chosen.push(m.type); if (!e.target.checked && i >= 0) chosen.splice(i, 1); } }), label(m)))), { hint: __('None ticked means every model.') }),
      h('div', { class: 'mx-row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', { style: { fontWeight: 550 } }, __('Can also create, edit and delete')), h('div', { class: 'mx-hint' }, __('Otherwise the key can only read.'))),
        switchControl(false, (v) => { write = v; }, __('Can also create, edit and delete')))),
      actions: (hd) => [button(__('Cancel'), { onClick: () => hd.close() }), button(__('Create key'), { primary: true, onClick: async () => {
        try {
          const made = await api('POST', 'keys', { name: name.value, write, models: chosen });
          hd.close();
          ctx.modal({ title: __('Copy your key now'), icon: 'key', body: h('div', { class: 'mx-stack' }, h('p', { class: 'mx-muted' }, __('It is shown only once. Send it with every request:')),
            ctx.codeBlock([{ label: __('Header'), lang: 'bash', code: 'curl -H "X-Morphic-Key: ' + made.key + '" "' + state.urls.rest + 'items/…"' }]), button(__('Copy key'), { primary: true, icon: 'copy', onClick: () => ctx.copy(made.key) })),
            onClose: () => ctx.render() });
        } catch (error) { fail(error); }
      } })] });
  };
  return h('div', { class: 'mx-stack', style: { gap: '18px' } },
    h('p', { class: 'mx-muted' }, __('Keys let an app or website read content without a WordPress account. They work on the REST API; public models need no key at all.')),
    data.items.length ? h('div', { class: 'mx-table-wrap' }, h('table', { class: 'mx-table' },
      h('thead', {}, h('tr', {}, h('th', {}, __('Name')), h('th', {}, __('Key')), h('th', {}, __('Can')), h('th', {}, __('Models')), h('th', {}, __('Last used')), h('th', {}, ''))),
      h('tbody', {}, data.items.map((k) => h('tr', { style: { cursor: 'default' } }, h('td', { class: 'mx-cell-title' }, k.name), h('td', { class: 'mx-mono' }, k.prefix + '…'),
        h('td', {}, badge(k.write ? __('Read & write') : __('Read only'), k.write ? 'warning' : null)), h('td', {}, k.models.length ? k.models.join(', ') : __('All')), h('td', { class: 'mx-cell-faint' }, k.used ? ago(k.used * 1000) : __('Never')),
        h('td', { style: { textAlign: 'right' } }, button('', { ghost: true, small: true, icon: 'trash', title: __('Delete key'), onClick: async () => {
          if (!(await confirmDialog({ title: sprintf(__('Delete %s?'), k.name), text: __('Apps using it stop working immediately.'), confirm: __('Delete key'), danger: true }))) return;
          try { await api('DELETE', 'keys/' + k.id); toast(__('Key deleted')); ctx.render(); } catch (error) { fail(error); }
        } }))))))) : ctx.empty({ art: '🔑', title: __('No API keys yet'), text: __('Create one for each app or site that reads your content.') }),
    h('div', { class: 'mx-row' }, h('div', { class: 'mx-spacer' }),
      button(__('New API key'), { primary: true, icon: 'plus', onClick: create })));
}

async function webhooks(ctx) {
  const data = await api('GET', 'settings/webhooks');
  let items = data.items.map((x) => Object.assign({}, x));
  const st = data.status;
  const list = h('div', { class: 'mx-stack' });
  const nodeTypes = models('node');
  const kinds = [['put', __('Created or edited')], ['delete', __('Moved to bin')], ['restore', __('Restored')], ['purge', __('Erased')], ['delete_many', __('Many moved to bin')], ['purge_many', __('Many erased')], ['edge_put', __('Linked')], ['edge_delete', __('Unlinked')]];
  const draw = () => fill(list, ...(items.length ? items.map((hook, i) => h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack' },
    h('div', { class: 'mx-row' }, h('div', { style: { flex: 1 } }, field(__('Address'), input(hook.url, { type: 'url', placeholder: 'https://example.com/hooks/morphic', oninput: (e) => { hook.url = e.target.value; } }))),
      h('div', { style: { paddingTop: '22px' } }, switchControl(hook.enabled !== false, (v) => { hook.enabled = v; }, __('Enabled'))),
      h('div', { style: { paddingTop: '22px' } }, button('', { ghost: true, icon: 'trash', title: __('Remove'), onClick: () => { items.splice(i, 1); draw(); } }))),
    h('div', { class: 'mx-grid cols-2' },
      field(__('Signing secret'), h('div', { class: 'mx-row' }, input(hook.secret, { code: true, placeholder: __('optional'), oninput: (e) => { hook.secret = e.target.value; } }),
        button(__('Generate'), { small: true, onClick: (e) => { const s = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''); hook.secret = s; e.target.closest('.mx-row').querySelector('input').value = s; } })), { help: __('Each call carries X-Morphic-Signature: sha256=HMAC of the raw body with this secret.') }),
      field(__('Models'), h('div', { class: 'mx-row wrap' }, nodeTypes.map((m) => h('label', { class: 'mx-check mx-badge', style: { height: '26px', padding: '0 8px' } },
        h('input', { type: 'checkbox', checked: (hook.types || []).includes(m.type), onchange: (e) => { hook.types = (hook.types || []).filter((t) => t !== m.type); if (e.target.checked) hook.types.push(m.type); } }), label(m)))), { hint: __('None ticked means all models.') })),
    field(__('Changes'), h('div', { class: 'mx-row wrap' }, kinds.map(([k, text]) => h('label', { class: 'mx-check mx-badge', style: { height: '26px', padding: '0 8px' } },
      h('input', { type: 'checkbox', checked: (hook.kinds || []).includes(k), onchange: (e) => { hook.kinds = (hook.kinds || []).filter((t) => t !== k); if (e.target.checked) hook.kinds.push(k); } }), text))), { hint: __('None ticked means every change.') }))))
    : [ctx.empty({ art: '🪝', title: __('No webhooks yet'), text: __('Send every change to your build pipeline, search service or app, in order and signed.') })]));
  draw();
  const behind = st.head - st.seq;
  return h('div', { class: 'mx-stack', style: { gap: '18px' } },
    h('div', { class: 'mx-callout' + (st.error ? ' is-danger' : '') }, icon(st.error ? 'alert' : 'activity', 16), h('div', { style: { flex: 1 } },
      h('div', { style: { fontWeight: 600 } }, st.error ? __('Delivery paused') : behind > 0 && items.length ? sprintf(_n('%d change waiting', '%d changes waiting', behind), behind) : __('Up to date')),
      h('div', { class: 'mx-small mx-muted' }, st.error ? sprintf(__('%s. Morphic retries every minute until the address answers 2xx.'), st.error) : sprintf(__('Delivered up to change #%1$s of %2$s. Delivery runs in the background every minute.'), st.seq, st.head)))),
    list,
    h('div', { class: 'mx-row' }, button(__('Add webhook'), { icon: 'plus', onClick: () => { items.push({ url: '', secret: '', types: [], kinds: [], enabled: true }); draw(); } }), h('div', { class: 'mx-spacer' }),
      ctx.button(__('How to verify signatures'), { ghost: true, icon: 'book', onClick: () => ctx.navigate('#/help/webhooks') }),
      button(__('Save webhooks'), { primary: true, onClick: async () => {
        try { const saved = await api('PUT', 'settings/webhooks', { items: items.filter((x) => x.url) }); items = saved.items; toast(__('Webhooks saved')); draw(); } catch (error) { fail(error); }
      } })));
}

function interfaceLanguage() {
  let chosen = cfg.locale || '';
  return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-head' }, h('div', { class: 'mx-card-title' }, __('Interface language'))), h('div', { class: 'mx-card-body mx-stack' },
    field(__('Language'), languageList(chosen, (code) => { chosen = code; }), { hint: __('Changes the language of the Morphic admin screens for your user only.') }),
    h('div', { class: 'mx-row' }, h('div', { class: 'mx-spacer' }), button(__('Save'), { primary: true, onClick: async () => {
      try { await api('POST', 'me/language', { locale: chosen }); location.reload(); } catch (error) { fail(error); }
    } }))));
}

function appearance() {
  return h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body mx-stack', style: { gap: '20px' } },
    field(__('Theme'), segment([['light', __('Light')], ['dark', __('Dark')], ['system', __('Match system')]], theme(), (v) => applyTheme(v)), { hint: __('Saved in this browser.') }),
    field(__('Sidebar'), segment([['open', __('Expanded')], ['collapsed', __('Collapsed')]], localStorage.getItem('morphic.sidebar') || 'open', (v) => { localStorage.setItem('morphic.sidebar', v); document.getElementById('morphic-app').classList.toggle('mx-collapsed', v === 'collapsed'); }))));
}
