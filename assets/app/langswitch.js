import { h, icon, api, cfg, fill, popover, fail, tip, __ } from './core.js';

function flagFor(code) {
  const entry = (cfg.locales || []).find((l) => l.code === code);
  if (!entry || !entry.flag) return h('span', { class: 'mx-flag is-empty', 'aria-hidden': 'true' }, icon('globe', 13));
  return h('img', { class: 'mx-flag', src: cfg.flags + entry.flag + '.svg', alt: '', width: '16', height: '12' });
}

function shortCode(code) {
  return (code || cfg.siteLocale || 'en_US').split(/[_-]/)[0].toUpperCase();
}

export function languageList(selected, onPick) {
  let current = selected || '';
  const options = [{ code: '', name: __('Site default') }].concat(cfg.locales || []);
  const list = h('div', { class: 'mx-lang-list', role: 'listbox', 'aria-label': __('Interface language') });
  const row = (option) => {
    const on = option.code === current;
    return h('button', {
      class: 'mx-lang-row' + (on ? ' is-selected' : ''), type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false',
      onclick: () => { current = option.code; paint(); onPick(option.code); },
    }, flagFor(option.code || cfg.siteLocale), h('span', { class: 'mx-lang-name' }, option.name), h('span', { class: 'mx-lang-tick' }, on ? icon('check', 14) : null));
  };
  const paint = () => fill(list, options.map(row));
  paint();
  return list;
}

async function save(code) {
  try { await api('POST', 'me/language', { locale: code }); location.reload(); } catch (error) { fail(error); }
}

export function languageButton() {
  const code = cfg.locale || cfg.siteLocale;
  const btn = h('button', { class: 'mx-btn is-ghost mx-lang-btn', type: 'button', 'aria-label': __('Interface language'), 'aria-haspopup': 'listbox' },
    flagFor(code), h('span', { class: 'mx-lang-code' }, shortCode(code)));
  btn.addEventListener('click', () => popover(btn, (handle) => h('div', { class: 'mx-lang-panel' },
    languageList(cfg.locale || '', (picked) => { handle.close(); save(picked); })), { align: 'end', width: 260 }));
  return tip(btn, __('Interface language'));
}
