export const cfg = window.MORPHIC || {};

const I18N = cfg.i18n || {};
const MESSAGES = I18N.messages || {};
const pluralIndex = (() => {
  try {
    return new Function('n', 'return Number(' + (I18N.plural || 'n != 1') + ');');
  } catch (error) {
    return (n) => Number(n != 1);
  }
})();

export function __(text) {
  const found = MESSAGES[text];
  return typeof found === 'string' && found !== '' ? found : text;
}

export function _x(text, context) {
  const found = MESSAGES[context + '\u0004' + text];
  return typeof found === 'string' && found !== '' ? found : text;
}

export function _n(single, plural, count) {
  const found = MESSAGES[single];
  const index = pluralIndex(count);
  if (Array.isArray(found) && typeof found[index] === 'string' && found[index] !== '') {
    return found[index];
  }
  return count == 1 ? single : plural;
}

export function sprintf(format, ...args) {
  let next = 0;
  return String(format).replace(/%(?:(\d+)\$)?([sd%])/g, (match, position, type) => {
    if (type === '%') {
      return '%';
    }
    const value = position ? args[Number(position) - 1] : args[next++];
    return type === 'd' ? String(parseInt(value, 10) || 0) : String(value ?? '');
  });
}

export function h(tag, attrs, ...children) {
  const svg = tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'line' || tag === 'polyline' || tag === 'g';
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') el.setAttribute('class', value);
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key === 'value' && !svg) el.value = value;
    else if (key === 'checked' && !svg) el.checked = !!value;
    else if (key === 'ref' && typeof value === 'function') value(el);
    else if (key === 'html') el.innerHTML = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === true) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

export function frag(...children) {
  const f = document.createDocumentFragment();
  append(f, children);
  return f;
}

const PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  database: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  layers: 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 4.5 9-4.5',
  puzzle: 'M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3h7z',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM4 21.5A2.5 2.5 0 0 0 6.5 24M8 7h8M8 11h6',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  key: 'M15.5 7.5a4 4 0 1 1-5.6 5.6 4 4 0 0 1 5.6-5.6zM10 13l-7 7M6 17l3 3M3 20l3 1',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  x: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  translate: 'M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6',
  chevronRight: 'm9 18 6-6-6-6',
  chevronDown: 'm6 9 6 6 6-6',
  chevronLeft: 'm15 18-6-6 6-6',
  more: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6',
  restore: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  external: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  sparkles: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 3v4M21 5h-4M5 17v4M7 19H3',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9z',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2',
  filter: 'M3 4h18l-7 8.5V19l-4 2v-8.5z',
  sort: 'M3 6h12M3 12h8M3 18h4M17 4v16M14 17l3 3 3-3',
  columns: 'M3 4h18v16H3zM9 4v16M15 4v16',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z',
  text: 'M4 7V4h16v3M9 20h6M12 4v16',
  richtext: 'M4 6h16M4 10h16M4 14h10M4 18h7',
  hash: 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18',
  toggle: 'M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7zM16 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  calendar: 'M4 5h16v16H4zM16 3v4M8 3v4M4 11h16',
  enum: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  image: 'M4 4h16v16H4zM9 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM20 15l-5-5L4 20',
  braces: 'M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1',
  fingerprint: 'M12 11v3a8 8 0 0 1-1 4M8 10a4 4 0 0 1 8 0v2M5 13v-3a7 7 0 0 1 14 0v4a12 12 0 0 1-.5 3.5M15 15a16 16 0 0 1-1 4.5M8.5 14a10 10 0 0 1-.7 5',
  object: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  component: 'M5 3h6v6H5zM13 3h6v6h-6zM5 13h6v6H5zM16 13v6M13 16h6',
  dynamic: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  relation: 'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8.6 7.5l6.8 9',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  slug: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  password: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z',
  monitor: 'M3 4h18v12H3zM8 20h8M12 16v4',
  sidebar: 'M3 4h18v16H3zM9 4v16',
  arrowLeft: 'M19 12H5M12 19l-7-7 7-7',
  arrowRight: 'M5 12h14M12 5l7 7-7 7',
  arrowUp: 'M12 19V5M5 12l7-7 7 7',
  arrowDown: 'M12 5v14M19 12l-7 7-7-7',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  terminal: 'M4 17l6-6-6-6M12 19h8',
  code: 'm16 18 6-6-6-6M8 6l-6 6 6 6',
  webhook: 'M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  gauge: 'M12 14l4-4M3.3 19A10 10 0 1 1 20.7 19',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  panel: 'M3 4h18v16H3zM15 4v16',
  maximize: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  refresh: 'M21 12a9 9 0 0 1-15 6.7L3 16M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M3 21v-5h5',
  star: 'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  rocket: 'M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5',
  view: 'M3 3h18v4H3zM3 10h18v4H3zM3 17h18v4H3z',
  table: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18',
  crown: 'M2 18h20M3 7l5 5 4-7 4 7 5-5-2 11H5z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  type: 'M4 7V4h16v3M9 20h6M12 4v16',
};

export function icon(name, size = 16, extra = {}) {
  const el = h('svg', Object.assign({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, extra));
  el.append(h('path', { d: PATHS[name] || PATHS.info }));
  return el;
}

export class ApiError extends Error {
  constructor(status, body) {
    const error = body && body.error ? body.error : {};
    super(error.message || (body && body.message) || sprintf(__('Request failed (%d)'), status));
    this.status = status;
    this.code = error.code || (body && body.code) || 'unavailable';
    this.field = error.field || null;
    this.reason = error.reason || null;
  }
}

export async function api(method, path, body) {
  if (/(^|\/)\.\.?(\/|\?|$)/.test(String(path).split('?')[0])) throw new Error(__('Invalid address'));
  const response = await fetch(cfg.root + (cfg.root.includes('?') ? String(path).replace('?', '&') : path), {
    method,
    credentials: 'same-origin',
    headers: { 'X-WP-Nonce': cfg.nonce, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch (e) { json = { error: { code: 'unavailable', message: text.slice(0, 200) } }; }
  if (!response.ok) throw new ApiError(response.status, json);
  return json;
}

export function qs(params) {
  const parts = [];
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => parts.push(encodeURIComponent(key) + '[]=' + encodeURIComponent(v)));
    else if (typeof value === 'object') Object.entries(value).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) parts.push(encodeURIComponent(key) + '[' + encodeURIComponent(k) + ']=' + encodeURIComponent(v)); });
    else parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
  }
  return parts.length ? '?' + parts.join('&') : '';
}

export const state = {
  types: [],
  builds: {},
  user: {},
  site: {},
  urls: {},
  pro: { active: false, licensed: false, features: [] },
  counts: {},
  persistentCache: false,
  extensions: [],
  listeners: new Set(),
};

export function emit() {
  state.listeners.forEach((fn) => fn());
}

export async function refresh() {
  const boot = await api('GET', 'bootstrap');
  Object.assign(state, { wp: boot.wp || { postTypes: [], taxonomies: [] }, languages: boot.languages || [], historyDays: boot.historyDays || 0, pending: !!boot.pending, roles: boot.roles || {}, capabilities: boot.capabilities || [], types: boot.types, builds: boot.builds || {}, user: boot.user, site: boot.site, urls: boot.urls, pro: boot.pro || state.pro, persistentCache: boot.persistentCache, version: boot.version });
  state.counts = boot.counts || {};
  emit();
}

export function model(type) {
  return state.types.find((m) => m.type === type) || null;
}

export function models(kind) {
  return state.types.filter((m) => (m.kind || 'node') === kind);
}

export function hasPro(feature) {
  return !!(state.pro && state.pro.licensed && (state.pro.features || []).includes(feature));
}

export function label(m) {
  return m ? m.label || titleCase(m.type) : '';
}

export function singular(m) {
  return m ? m.singular || (m.label ? m.label.replace(/s$/, '') : titleCase(m.type)) : '';
}

export function titleCase(text) {
  return String(text || '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
}

export function emojiOf(m) {
  return (m && m.icon) || ((m && m.kind) === 'component' ? '🧩' : (m && m.kind) === 'kv' ? '🔑' : '📄');
}

export function displayField(m) {
  if (!m) return null;
  if (m.display && m.fields && m.fields[m.display]) return m.display;
  return Object.keys(m.fields || {}).find((name) => ['text', 'enum'].includes(m.fields[name].kind) && !m.fields[name].secret && !m.fields[name].hidden) || null;
}

export function titleOf(node) {
  if (!node) return '';
  const m = model(node.type);
  const field = displayField(m);
  const value = field && node.data ? node.data[field] : null;
  return value !== null && value !== undefined && value !== '' ? String(value) : __('Untitled');
}

export function typeOfId(id) {
  const m = state.types.find((t) => t.prefix && String(id).startsWith(t.prefix + '_'));
  return m ? m.type : null;
}

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function slugify(text, sep = '_') {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, sep).replace(sep ? new RegExp('^' + sep.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&') + '+|' + sep.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&') + '+$', 'g') : /$^/, '');
}

export function camel(text) {
  const parts = slugify(text, ' ').split(' ').filter(Boolean);
  return parts.map((p, i) => (i ? p[0].toUpperCase() + p.slice(1) : p)).join('').replace(/^[^a-z]+/, '');
}

export function ago(ms) {
  if (!ms) return '';
  const diff = (Date.now() - ms) / 1000;
  if (diff < 45) return __('just now');
  if (diff < 3600) return sprintf(__('%dm ago'), Math.round(diff / 60));
  if (diff < 86400) return sprintf(__('%dh ago'), Math.round(diff / 3600));
  if (diff < 86400 * 7) return sprintf(__('%dd ago'), Math.round(diff / 86400));
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function when(ms) {
  return ms ? new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
}

export function layer() {
  let el = document.querySelector('.mx-layer');
  if (!el) {
    el = h('div', { class: 'mx-layer' }, h('div', { class: 'mx-toasts' }));
    document.body.append(el);
  }
  return el;
}

export function toast(message, kind = 'success') {
  const box = layer().querySelector('.mx-toasts');
  const el = h('div', { class: 'mx-toast is-' + kind }, icon(kind === 'error' ? 'alert' : 'check', 16), h('span', {}, message));
  box.append(el);
  setTimeout(() => { el.style.transition = 'opacity .2s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, kind === 'error' ? 6000 : 2600);
}

export function fail(error) {
  const text = error && error.message ? error.message : String(error);
  toast(text.charAt(0).toUpperCase() + text.slice(1), 'error');
}

const stack = [];

function onKey(e) {
  const top = stack[stack.length - 1];
  if (top && e.key === 'Escape') { e.preventDefault(); top.close(); }
}
document.addEventListener('keydown', onKey);

export function closeOverlays() {
  while (stack.length) stack[stack.length - 1].close();
}

export function overlay(build, { closeOnBackdrop = true, onClose, canClose } = {}) {
  const root = layer();
  const backdrop = h('div', { class: 'mx-overlay' });
  const handle = { close() {
    if (canClose && !canClose()) return;
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    backdrop.remove();
    content.remove();
    if (onClose) onClose();
  } };
  const content = build(handle);
  if (closeOnBackdrop) backdrop.addEventListener('mousedown', () => handle.close());
  root.insertBefore(backdrop, root.querySelector('.mx-toasts'));
  root.insertBefore(content, root.querySelector('.mx-toasts'));
  stack.push(handle);
  const focus = content.querySelector('[autofocus], input:not([type=checkbox]), textarea, select');
  if (focus) setTimeout(() => focus.focus(), 30);
  return handle;
}

export function modal({ title, body, actions, wide, icon: iconName, onClose }) {
  return overlay((handle) => h('div', { class: 'mx-modal' + (wide ? ' is-wide' : ''), role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'mx-modal-head' }, iconName ? icon(iconName, 18) : null, h('div', { class: 'mx-modal-title' }, title), h('div', { class: 'mx-spacer' }),
      h('button', { class: 'mx-btn is-ghost is-icon is-sm', type: 'button', onclick: () => handle.close(), 'aria-label': __('Close') }, icon('x', 16))),
    h('div', { class: 'mx-modal-body' }, typeof body === 'function' ? body(handle) : body),
    actions ? h('div', { class: 'mx-modal-foot' }, typeof actions === 'function' ? actions(handle) : actions) : null), { onClose });
}

export function confirmDialog({ title, text, confirm = __('Confirm'), danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const handle = modal({
      title,
      body: h('p', { class: 'mx-muted' }, text),
      actions: (m) => [
        h('button', { class: 'mx-btn', type: 'button', onclick: () => m.close() }, __('Cancel')),
        h('button', { class: 'mx-btn ' + (danger ? 'is-danger is-solid' : 'is-primary'), type: 'button', autofocus: true, onclick: () => { done = true; m.close(); resolve(true); } }, confirm),
      ],
      onClose: () => { if (!done) resolve(false); },
    });
    return handle;
  });
}

export function popover(anchor, build, { align = 'start', width } = {}) {
  const root = layer();
  const rect = anchor.getBoundingClientRect();
  const catcher = h('div', { style: { position: 'absolute', inset: '0', pointerEvents: 'auto' } });
  const place = () => {
    const r = anchor.getBoundingClientRect();
    const vh = window.innerHeight;
    box.style.maxHeight = '';
    const belowSpace = vh - 8 - (r.bottom + 6);
    const aboveSpace = r.top - 6 - 8;
    const flip = belowSpace < box.offsetHeight && aboveSpace > belowSpace;
    box.style.maxHeight = Math.max(120, Math.min(420, flip ? aboveSpace : belowSpace)) + 'px';
    const w = box.offsetWidth;
    const hgt = box.offsetHeight;
    let left = align === 'end' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    let top = flip ? r.top - hgt - 6 : r.bottom + 6;
    top = Math.max(8, Math.min(top, vh - hgt - 8));
    box.style.left = left + 'px';
    box.style.top = top + 'px';
  };
  const handle = { close() {
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    window.removeEventListener('scroll', place, true);
    window.removeEventListener('resize', place);
    catcher.remove();
    box.remove();
  } };
  const box = h('div', { class: 'mx-popover', style: width ? { width: width + 'px', maxWidth: width + 'px' } : {} });
  append(box, [build(handle)]);
  catcher.addEventListener('mousedown', () => handle.close());
  root.insertBefore(catcher, root.querySelector('.mx-toasts'));
  root.insertBefore(box, root.querySelector('.mx-toasts'));
  place();
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);
  stack.push(handle);
  const focus = box.querySelector('input');
  if (focus) setTimeout(() => focus.focus(), 20);
  return handle;
}

export function menu(anchor, items, opts) {
  return popover(anchor, (handle) => items.filter(Boolean).map((item) => {
    if (item === '-') return h('div', { class: 'mx-menu-sep' });
    if (item.label && !item.onClick && !item.href) return h('div', { class: 'mx-menu-label' }, item.label);
    return h(item.href ? 'a' : 'button', { class: 'mx-menu-item' + (item.danger ? ' is-danger' : ''), type: item.href ? null : 'button', href: item.href || null, target: item.external ? '_blank' : null,
      onclick: () => { handle.close(); if (item.onClick) item.onClick(); } },
      item.icon ? icon(item.icon, 15) : item.emoji ? h('span', {}, item.emoji) : null, h('span', {}, item.text), item.hint ? h('span', { class: 'mx-menu-hint' }, item.hint) : null);
  }), opts);
}

export function tip(el, text) {
  let box = null;
  el.addEventListener('mouseenter', () => {
    box = h('div', { class: 'mx-tip' }, text);
    layer().append(box);
    const r = el.getBoundingClientRect();
    const w = box.offsetWidth;
    box.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8)) + 'px';
    box.style.top = (r.top - box.offsetHeight - 8 < 8 ? r.bottom + 8 : r.top - box.offsetHeight - 8) + 'px';
  });
  el.addEventListener('mouseleave', () => { if (box) box.remove(); box = null; });
  return el;
}

export function helpDot(text) {
  return tip(h('button', { type: 'button', class: 'mx-help-dot', 'aria-label': text, onclick: (e) => e.preventDefault() }, icon('help', 14)), text);
}

export function button(text, { primary, ghost, danger, small, icon: iconName, onClick, type = 'button', disabled, title, pro, large } = {}) {
  const cls = ['mx-btn', primary && 'is-primary', ghost && 'is-ghost', danger && 'is-danger', small && 'is-sm', large && 'is-lg', pro && 'is-pro', !text && 'is-icon'].filter(Boolean).join(' ');
  const el = h('button', { class: cls, type, disabled: disabled || null, onclick: onClick || null, 'aria-label': title || null }, iconName ? icon(iconName, small ? 14 : 16) : null, text || null);
  return title ? tip(el, title) : el;
}

export function switchControl(on, onChange, accessibleName) {
  const el = h('button', { type: 'button', class: 'mx-switch' + (on ? ' is-on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': accessibleName });
  el.addEventListener('click', () => { on = !on; el.classList.toggle('is-on', on); el.setAttribute('aria-checked', on ? 'true' : 'false'); onChange(on); });
  return el;
}

export function segment(options, value, onChange) {
  const el = h('div', { class: 'mx-segment' });
  const buttons = options.map(([v, text]) => h('button', { type: 'button', class: v === value ? 'is-active' : '', onclick: () => { value = v; buttons.forEach((b, i) => b.classList.toggle('is-active', options[i][0] === v)); onChange(v); } }, text));
  fill(el, ...buttons);
  return el;
}

export function badge(text, kind) {
  return h('span', { class: 'mx-badge' + (kind ? ' is-' + kind : '') }, text);
}

export function proBadge() {
  return h('span', { class: 'mx-badge is-pro' }, 'Pro');
}

export function locked(feature, title, text) {
  return h('div', { class: 'mx-upsell' }, h('div', { class: 'mx-row' }, icon('lock', 16), h('div', { class: 'mx-section-title' }, title), h('span', { class: 'mx-badge is-pro' }, 'Pro')),
    h('p', { class: 'mx-muted', style: { margin: '8px 0 16px', maxWidth: '64ch' } }, text),
    h('a', { class: 'mx-btn is-pro', href: state.pro && state.pro.active ? '#/settings/license' : '#/pro?feature=' + feature }, icon('sparkles', 16), state.pro && state.pro.active ? __('Activate your licence') : __('Unlock with Pro')));
}

export function empty({ art, title, text, action }) {
  return h('div', { class: 'mx-empty' }, h('div', { class: 'mx-empty-art' }, art || '✨'), h('div', { class: 'mx-empty-title' }, title), text ? h('div', { class: 'mx-empty-text' }, text) : null, action || null);
}

export function skeletonRows(n = 6) {
  return h('div', { class: 'mx-stack', style: { padding: '8px 0' } }, Array.from({ length: n }, (_, i) => h('div', { class: 'mx-skeleton', style: { width: 60 + ((i * 17) % 35) + '%' } })));
}

export function field(labelText, control, { hint, help, required, error } = {}) {
  return h('label', { class: 'mx-field' + (error ? ' has-error' : '') },
    h('span', { class: 'mx-label' }, labelText, required ? h('span', { class: 'mx-req' }, '*') : null, help ? helpDot(help) : null),
    control,
    error ? h('span', { class: 'mx-error-text' }, error) : hint ? h('span', { class: 'mx-hint' }, hint) : null);
}

export function input(value, attrs = {}) {
  return h('input', Object.assign({ class: 'mx-input' + (attrs.code ? ' is-code' : ''), type: 'text', value: value ?? '' }, attrs, { code: null }));
}

let openSelect = null;
let selectSeq = 0;

function selectChild(o, value) {
  if (!Array.isArray(o) && o && Array.isArray(o.options)) return h('optgroup', { label: o.label }, o.options.map((x) => selectChild(x, value)));
  const [v, text, extra = {}] = Array.isArray(o) ? o : [o, o];
  return h('option', { value: v, disabled: extra.disabled ? true : null, selected: String(v) === String(value ?? '') ? 'selected' : null }, text);
}

export function select(options, value, attrs = {}) {
  const { style, disabled, ...nativeAttrs } = attrs;
  const id = 'mx-select-' + ++selectSeq;
  const native = h('select', Object.assign({ class: 'mx-select-native', hidden: true, tabindex: '-1', 'aria-hidden': 'true' }, nativeAttrs), options.map((o) => selectChild(o, value)));
  const text = h('span', { class: 'mx-select-label' });
  const button = h('button', { type: 'button', class: 'mx-select', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id + '-list' }, text);
  const wrap = h('span', { class: 'mx-select-wrap', style }, button, native);
  let listEl = null;
  let popHandle = null;
  let items = [];
  let active = -1;
  let typed = '';
  let typedTimer = null;
  let closedAt = 0;

  const paintLabel = () => {
    const picked = native.options[native.selectedIndex];
    text.textContent = picked ? picked.textContent : '';
    button.classList.toggle('is-placeholder', !picked || picked.value === '');
  };
  for (const key of ['value', 'selectedIndex']) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, key);
    Object.defineProperty(native, key, { configurable: true, get: () => descriptor.get.call(native), set: (v) => { descriptor.set.call(native, v); paintLabel(); } });
  }
  native.disabled = !!disabled;
  button.disabled = !!disabled;
  paintLabel();

  const highlight = (pos) => {
    if (!items.length) return;
    active = Math.max(0, Math.min(items.length - 1, pos));
    items.forEach((item, i) => item.row.classList.toggle('is-focus', i === active));
    button.setAttribute('aria-activedescendant', items[active].row.id);
    items[active].row.scrollIntoView({ block: 'nearest' });
  };
  const closeMenu = () => { if (popHandle) popHandle.close(); };
  const detach = () => {
    popHandle = null;
    listEl = null;
    items = [];
    active = -1;
    closedAt = performance.now();
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    if (openSelect === closeMenu) openSelect = null;
  };
  const pick = (index) => {
    const changed = native.selectedIndex !== index;
    native.selectedIndex = index;
    closeMenu();
    button.focus();
    if (changed) {
      native.dispatchEvent(new Event('input', { bubbles: true }));
      native.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  const optionRow = (option) => {
    const index = Array.prototype.indexOf.call(native.options, option);
    const chosen = index === native.selectedIndex;
    const row = h('div', {
      class: 'mx-lang-row mx-select-option' + (chosen ? ' is-selected' : '') + (option.value === '' ? ' is-placeholder' : '') + (option.disabled ? ' is-disabled' : ''),
      role: 'option', id: id + '-o' + index, 'aria-selected': chosen ? 'true' : 'false', 'aria-disabled': option.disabled ? 'true' : null,
    }, h('span', { class: 'mx-lang-name' }, option.textContent), h('span', { class: 'mx-lang-tick' }, chosen ? icon('check', 14) : null));
    if (!option.disabled) {
      const pos = items.length;
      items.push({ row, index });
      row.addEventListener('pointerenter', () => highlight(pos));
      row.addEventListener('click', () => pick(index));
    }
    return row;
  };
  const openMenu = () => {
    if (button.disabled || listEl) return;
    if (openSelect) openSelect();
    items = [];
    const nodes = [];
    for (const node of native.children) {
      if (node.tagName === 'OPTGROUP') nodes.push(h('div', { class: 'mx-menu-label', role: 'presentation' }, node.label), Array.from(node.children).map(optionRow));
      else nodes.push(optionRow(node));
    }
    listEl = h('div', { class: 'mx-lang-list mx-select-list', role: 'listbox', id: id + '-list' }, nodes);
    popHandle = popover(button, () => listEl, { width: Math.max(button.offsetWidth, 240) });
    listEl.parentElement.style.minWidth = Math.max(button.offsetWidth, 140) + 'px';
    const closeBox = popHandle.close;
    popHandle.close = () => { closeBox(); detach(); };
    openSelect = closeMenu;
    button.setAttribute('aria-expanded', 'true');
    const selected = items.findIndex((item) => item.index === native.selectedIndex);
    highlight(selected >= 0 ? selected : 0);
  };
  const typeAhead = (key) => {
    clearTimeout(typedTimer);
    typed += key.toLowerCase();
    typedTimer = setTimeout(() => { typed = ''; }, 600);
    const from = Math.max(active, 0) + (typed.length === 1 ? 1 : 0);
    for (let k = 0; k < items.length; k++) {
      const pos = (from + k) % items.length;
      if (items[pos].row.textContent.toLowerCase().startsWith(typed)) { highlight(pos); return; }
    }
  };

  button.addEventListener('click', () => { if (performance.now() - closedAt > 300) openMenu(); });
  button.addEventListener('keydown', (e) => {
    if (!listEl) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openMenu(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { openMenu(); typeAhead(e.key); }
      return;
    }
    if (e.key === 'Tab') { closeMenu(); return; }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'ArrowDown') highlight(active + 1);
    else if (e.key === 'ArrowUp') highlight(active - 1);
    else if (e.key === 'Home') highlight(0);
    else if (e.key === 'End') highlight(items.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { if (items[active]) pick(items[active].index); else closeMenu(); }
    else if (e.key === 'Escape') closeMenu();
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeAhead(e.key);
  });

  Object.defineProperties(wrap, {
    value: { get: () => native.value, set: (v) => { native.value = v; } },
    selectedIndex: { get: () => native.selectedIndex, set: (v) => { native.selectedIndex = v; } },
    options: { get: () => native.options },
    name: { get: () => native.name, set: (v) => { native.name = v; } },
    disabled: { get: () => native.disabled, set: (v) => { native.disabled = !!v; button.disabled = !!v; } },
    focus: { value: () => button.focus() },
  });
  return wrap;
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(__('Copied to clipboard')); } catch (e) { fail(new Error(__('Copy failed; select the text and copy it by hand'))); }
}

const KEYWORDS = new Set(['const', 'let', 'var', 'await', 'async', 'function', 'return', 'import', 'from', 'export', 'type', 'interface', 'new', 'echo', 'use', 'fn', 'if', 'else', 'true', 'false', 'null', 'for', 'in', 'of', 'print', 'def', 'do', 'while']);
const BASH_WORDS = new Set(['curl', 'export', 'npm', 'npx', 'wp']);

function highlight(code, lang) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (cls, t) => '<span class="' + cls + '">' + esc(t) + '</span>';
  const comment = lang === 'bash' || lang === 'text' || lang === 'json' ? null : lang === 'py' || lang === 'php' ? '(?:\/\/|#)[^\n]*' : '\/\/[^\n]*';
  const re = new RegExp([comment, '"(?:[^"\\\\\n]|\\\\.)*"', "'(?:[^'\\\\\n]|\\\\.)*'", '\\b\\d+(?:\\.\\d+)?\\b', '--?[A-Za-z][\\w-]*', '[A-Za-z_$][\\w$]*'].filter(Boolean).join('|'), 'g');
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code))) {
    const t = m[0];
    out += esc(code.slice(last, m.index));
    last = m.index + t.length;
    if ((t.startsWith('//') || t.startsWith('#')) && comment) out += span('tk-c', t);
    else if (t[0] === '"' || t[0] === "'") out += span('tk-s', t);
    else if (/^\d/.test(t)) out += span('tk-n', t);
    else if (t[0] === '-') out += lang === 'bash' ? span('tk-p', t) : esc(t);
    else if (lang === 'bash' ? BASH_WORDS.has(t) : KEYWORDS.has(t)) out += span('tk-k', t);
    else out += esc(t);
  }
  return out + esc(code.slice(last));
}

export function codeBlock(variants) {
  const list = Array.isArray(variants) ? variants : [{ label: '', lang: 'text', code: variants }];
  let current = Number(localStorage.getItem('morphic.lang') || 0);
  if (!list[current]) current = 0;
  const pre = h('pre');
  const head = h('div', { class: 'mx-code-head' });
  const draw = () => {
    pre.innerHTML = highlight(list[current].code, list[current].lang);
    fill(head, 
      ...list.map((v, i) => (v.label ? h('button', { type: 'button', class: i === current ? 'is-active' : '', onclick: () => { current = i; localStorage.setItem('morphic.lang', String(i)); draw(); } }, v.label) : null)),
      h('span', { class: 'mx-spacer' }),
      h('button', { type: 'button', onclick: () => copy(list[current].code) }, __('Copy')));
  };
  draw();
  return h('div', { class: 'mx-code' }, head, pre);
}

export function theme() {
  return localStorage.getItem('morphic.theme') || 'system';
}

export function applyTheme(value) {
  localStorage.setItem('morphic.theme', value);
  const dark = value === 'dark' || (value === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.mxTheme = dark ? 'dark' : 'light';
}

export function isMac() {
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

export function shortcut(key) {
  return (isMac() ? '⌘' : 'Ctrl ') + key;
}
