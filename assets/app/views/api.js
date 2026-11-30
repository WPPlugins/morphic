import { fill, h, icon, api, state, model, models, label, emojiOf, button, navigate, codeBlock, copy, input, select, fail, badge, cfg, helpDot, __, sprintf } from '../core.js';

function prose(html, attrs) {
  const p = h('p', attrs);
  p.innerHTML = html;
  return p;
}

function sample(schema, schemas, depth = 0) {
  if (!schema || depth > 5) return null;
  if (schema.$ref) return sample(schemas[schema.$ref.split('/').pop()], schemas, depth + 1);
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((s) => sample(s, schemas, depth + 1) || {}));
  if (schema.oneOf) return sample(schema.oneOf[0], schemas, depth + 1);
  if (schema.const !== undefined) return schema.const;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === 'object' || schema.properties) {
    const out = {};
    Object.entries(schema.properties || {}).slice(0, 14).forEach(([k, v]) => { out[k] = sample(v, schemas, depth + 1); });
    return out;
  }
  if (type === 'array') return [sample(schema.items, schemas, depth + 1)].filter((v) => v !== null);
  if (type === 'integer') return schema.description && schema.description.includes('milliseconds') ? Date.now() : 1;
  if (type === 'number') return 9.99;
  if (type === 'boolean') return true;
  if (type === 'string') return schema.pattern && schema.pattern.includes('_[0-9a-f]{32}') ? schema.pattern.slice(1, 4) + '_018f3c2e9a7b7c1d8e4f5a6b7c8e0011' : 'text';
  return null;
}

function tsType(def, indent) {
  switch (def.kind) {
    case 'text': case 'richtext': case 'id': return 'string';
    case 'number': case 'time': case 'media': return 'number';
    case 'bool': return 'boolean';
    case 'enum': return (def.values || []).map((v) => JSON.stringify(String(v))).join(' | ') || 'string';
    case 'json': return 'unknown';
    case 'object': return tsObject(def.fields || {}, indent);
    case 'component': return pascal(def.component || '');
    case 'dynamic': return 'Array<' + ((def.components || []).map((c) => '(' + pascal(c) + " & { __component: '" + c + "' })").join(' | ') || 'never') + '>';
    case 'list': return 'Array<' + tsType({ kind: def.of, values: def.values, fields: def.fields }, indent) + '>';
  }
  return 'unknown';
}

function tsObject(fields, indent = '') {
  const inner = indent + '  ';
  return '{\n' + Object.entries(fields).map(([n, d]) => inner + n + (d.required ? '' : '?') + ': ' + tsType(d, inner) + ';' + (d.help ? ' // ' + d.help : '')).join('\n') + '\n' + indent + '}';
}

function pascal(text) {
  return String(text).split(/[_\s-]+/).map((p) => (p ? p[0].toUpperCase() + p.slice(1) : '')).join('');
}

export function typescript() {
  const lines = ['export interface Page<T> { items: T[]; next: string | null }', '', 'export interface Entry<D, R = Record<string, unknown>> {', '  id: string; type: string; v: number; root: string; parent: string | null; rev: number;', '  created: number; updated: number; actor: string | null; deleted: number | null;', '  data: D; relations?: R;', '}', ''];
  models('component').forEach((c) => lines.push('export type ' + pascal(c.type) + ' = ' + tsObject(c.fields || {}) + ';', ''));
  models('node').forEach((m) => {
    lines.push('export type ' + pascal(m.type) + 'Data = ' + tsObject(m.fields || {}) + ';', '');
    const rels = Object.entries(m.relations || {});
    lines.push('export type ' + pascal(m.type) + ' = Entry<' + pascal(m.type) + 'Data' + (rels.length ? ', { ' + rels.map(([r, d]) => r + '?: ' + ((d.cardinality || 'many') === 'one' ? 'string | Entry<unknown> | null' : 'Array<string | Entry<unknown>>')).join('; ') + ' }' : '') + '>;', '');
  });
  return lines.join('\n');
}

export default async function apiView({ type }, ctx) {
  localStorage.setItem('morphic.visited.api', '1');
  ctx.setCrumbs([{ text: __('API & integration'), href: '#/api' }].concat(type ? [{ text: label(model(type)), emoji: emojiOf(model(type)), href: '#/api/' + type }] : []));
  const base = state.urls.rest;
  const fastBase = state.urls.fast;
  let tab = type ? 'endpoints' : 'start';
  let doc = null;
  let current = type || (models('node')[0] || {}).type || null;
  const root = h('div', { class: 'mx-page' });
  const tabs = h('div', { class: 'mx-tabs' });
  const body = h('div');

  async function loadDoc() {
    if (!doc) doc = await api('GET', 'openapi');
    return doc;
  }

  function drawTabs() {
    fill(tabs, ...[['start', __('Quick start'), 'rocket'], ['endpoints', __('Endpoints'), 'code'], ['types', 'TypeScript', 'braces'], ['fast', __('Fast endpoint'), 'zap'], ['playground', __('Playground'), 'terminal']]
      .map(([id, text, i]) => h('button', { type: 'button', class: 'mx-tab' + (tab === id ? ' is-active' : ''), onclick: () => { tab = id; drawTabs(); draw(); } }, icon(i, 14), text)));
  }

  function urlRow(text, url, hint) {
    return h('div', { class: 'mx-row', style: { padding: '10px 0', borderBottom: '1px solid var(--mx-border)' } },
      h('div', { style: { width: '170px', fontWeight: 550 } }, text, hint ? helpDot(hint) : null), h('code', { class: 'mx-truncate', style: { flex: 1 } }, url), ctx.button('', { ghost: true, small: true, icon: 'copy', title: __('Copy'), onClick: () => copy(url) }));
  }

  function start() {
    const example = models('node').find((m) => (m.access && m.access.read || []).includes('public')) || models('node')[0];
    const t = example ? example.type : 'article';
    return h('div', { class: 'mx-stack', style: { gap: '28px' } },
      h('div', { class: 'mx-card' }, h('div', { class: 'mx-card-body' },
        urlRow(__('REST API'), base, __('Every model is under /items/{model}.')),
        fastBase ? urlRow(__('Fast endpoint'), fastBase + '/items/' + t, __('Public models only. Skips the WordPress bootstrap.')) : null,
        urlRow(__('OpenAPI'), state.urls.openapi, __('A machine-readable description for client generators.')))),
      h('div', {}, h('div', { class: 'mx-section-title', style: { marginBottom: '6px' } }, __('1. Decide who can read')),
        prose(sprintf(__('Public content needs no login: give <strong>%1$s</strong> to <strong>%2$s</strong> in a model\'s Access tab. Everything else uses an application password.'), __('Read'), __('Everyone')), { class: 'mx-muted', style: { marginBottom: '10px' } }),
        h('div', { class: 'mx-row' }, ctx.button(__('Create an application password'), { icon: 'key', onClick: () => { window.open(state.user.profile, '_blank'); } }), example ? ctx.button(sprintf(__('Access for %s'), label(example)), { ghost: true, onClick: () => navigate('#/models/' + example.type + '?tab=access') }) : null)),
      h('div', {}, h('div', { class: 'mx-section-title', style: { marginBottom: '10px' } }, __('2. Fetch content')),
        codeBlock([
          { label: 'curl', lang: 'bash', code: 'curl "' + base + 'items/' + t + '?limit=10&reverse=1"' },
          { label: 'JavaScript', lang: 'js', code: "const res = await fetch('" + base + 'items/' + t + "?limit=10&reverse=1');\nconst { items, next } = await res.json();" },
          { label: 'Next.js', lang: 'js', code: "export const revalidate = 60;\n\nexport default async function Page() {\n  const res = await fetch('" + base + 'items/' + t + "?limit=10&reverse=1');\n  const { items } = await res.json();\n  return <ul>{items.map((e) => <li key={e.id}>{e.data.title}</li>)}</ul>;\n}" },
          { label: 'PHP', lang: 'php', code: "$response = wp_remote_get('" + base + 'items/' + t + "?limit=10');\n$page = json_decode(wp_remote_retrieve_body($response), true);" },
          { label: 'Python', lang: 'py', code: "import requests\n\npage = requests.get('" + base + 'items/' + t + "', params={'limit': 10}).json()\nfor entry in page['items']:\n    print(entry['id'], entry['data'])" },
        ])),
      h('div', {}, h('div', { class: 'mx-section-title', style: { marginBottom: '10px' } }, __('3. Write with authentication')),
        codeBlock([
          { label: 'curl', lang: 'bash', code: 'curl -u "' + (state.user.name || 'admin').toLowerCase().replace(/\s+/g, '') + ':xxxx xxxx xxxx xxxx" -X POST "' + base + 'items/' + t + '" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"data": {}}\'' },
          { label: 'JavaScript', lang: 'js', code: "const auth = 'Basic ' + btoa(process.env.WP_USER + ':' + process.env.WP_APP_PASSWORD);\nawait fetch('" + base + 'items/' + t + "', {\n  method: 'POST',\n  headers: { Authorization: auth, 'Content-Type': 'application/json' },\n  body: JSON.stringify({ data: {} }),\n});" },
        ])),
      h('div', { class: 'mx-tiles' }, [['api-basics', __('Using the REST API'), 'book'], ['frontend', __('Connect a frontend'), 'globe'], ['webhooks', __('Webhooks'), 'webhook'], ['errors', __('Error codes'), 'alert']].map(([id, text, i]) =>
        h('a', { class: 'mx-card is-hover mx-tile', href: '#/help/' + id }, h('div', { class: 'mx-tile-icon' }, icon(i, 17)), h('div', { class: 'mx-tile-title' }, text)))));
  }

  async function endpoints() {
    const d = await loadDoc();
    const nodes = models('node');
    if (!nodes.length) return ctx.empty({ art: '🧱', title: __('No models yet'), text: __('Create a model and its endpoints appear here.'), action: ctx.button(__('New model'), { primary: true, onClick: () => navigate('#/models/new?kind=node') }) });
    const m = model(current) || nodes[0];
    current = m.type;
    const prefix = '/items/' + m.type;
    const own = Object.entries(d.paths).filter(([p]) => p.startsWith(prefix) || p.startsWith('/find/' + m.type + '/') || p.startsWith('/by/' + m.type + '/') || p === '/search/' + m.type || p.startsWith('/lens/' + m.type + '/'));
    const list = h('div', { class: 'mx-table-wrap' });
    const rows = [];
    own.forEach(([path, ops]) => Object.entries(ops).forEach(([method, op]) => { if (method !== 'parameters') rows.push({ path, method, op, shared: ops.parameters || [] }); }));
    let open = null;
    const drawList = () => fill(list, ...rows.flatMap((r, i) => {
      const out = [h('div', { class: 'mx-endpoint' + (open === i ? ' is-open' : ''), onclick: () => { open = open === i ? null : i; drawList(); } },
        h('span', { class: 'mx-method ' + r.method }, r.method.toUpperCase()), h('span', { class: 'mx-endpoint-path' }, r.path), h('span', { class: 'mx-endpoint-sum' }, r.op.summary || ''), icon(open === i ? 'chevronDown' : 'chevronRight', 14))];
      if (open === i) out.push(detail(r, d));
      return out;
    }));
    drawList();
    return h('div', { class: 'mx-row', style: { alignItems: 'flex-start', gap: '20px' } },
      h('div', { style: { width: '200px', flex: 'none' }, class: 'mx-stack' }, nodes.map((x) => h('a', { class: 'mx-nav-item' + (x.type === current ? ' is-active' : ''), href: '#/api/' + x.type, onclick: (e) => { e.preventDefault(); current = x.type; history.replaceState(null, '', '#/api/' + x.type); draw(); } }, h('span', { class: 'mx-emoji' }, emojiOf(x)), label(x)))),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { class: 'mx-row', style: { marginBottom: '12px' } }, h('div', { class: 'mx-section-title' }, emojiOf(m) + ' ' + label(m)),
          (m.access && m.access.read || []).includes('public') ? badge(__('Public read'), 'success') : badge(__('Login needed to read')),
          h('div', { class: 'mx-spacer' }), ctx.button(__('Edit model'), { small: true, ghost: true, icon: 'layers', onClick: () => navigate('#/models/' + m.type) })),
        list));
  }

  function detail(r, d) {
    const params = r.shared.concat(r.op.parameters || []);
    const reqSchema = r.op.requestBody && r.op.requestBody.content ? r.op.requestBody.content['application/json'].schema : null;
    const ok = r.op.responses && (r.op.responses['200'] || r.op.responses['201']);
    const resSchema = ok && ok.content ? ok.content['application/json'].schema : null;
    const example = r.path.replace('{id}', (model(current) || {}).prefix + '_…');
    const reqBody = reqSchema ? JSON.stringify(sample(reqSchema, d.components.schemas), null, 2) : null;
    const query = params.filter((p) => p.in === 'query' && p.required).map((p) => p.name + '=…').join('&');
    const url = base.replace(/\/$/, '') + example.replace(/^\//, '/') + (query ? '?' + query : '');
    return h('div', { class: 'mx-endpoint-detail mx-stack' },
      params.length ? h('table', { class: 'mx-compare' }, h('thead', {}, h('tr', {}, h('th', {}, __('Parameter')), h('th', { style: { textAlign: 'left', width: 'auto' } }, __('Description')))),
        h('tbody', {}, params.map((p) => h('tr', {}, h('td', {}, h('code', {}, p.name), p.required ? h('span', { class: 'mx-req', style: { color: 'var(--mx-danger)' } }, ' *') : null), h('td', { style: { textAlign: 'left' } }, p.description || (p.schema && p.schema.type) || ''))))) : null,
      codeBlock([
        { label: 'curl', lang: 'bash', code: 'curl ' + (r.method !== 'get' ? '-u "$WP_USER:$WP_APP_PASSWORD" -X ' + r.method.toUpperCase() + ' ' : '') + '"' + url + '"' + (reqBody ? ' \\\n  -H "Content-Type: application/json" \\\n  -d \'' + reqBody.replace(/\n\s*/g, ' ') + '\'' : '') },
        { label: 'JavaScript', lang: 'js', code: "const res = await fetch('" + url + "'" + (r.method !== 'get' ? ", {\n  method: '" + r.method.toUpperCase() + "',\n  headers: { Authorization: auth, 'Content-Type': 'application/json' },\n" + (reqBody ? '  body: JSON.stringify(' + reqBody.replace(/\n/g, '\n  ') + '),\n' : '') + '}' : '') + ');\nconst json = await res.json();' },
      ]),
      resSchema ? h('div', {}, h('div', { class: 'mx-small mx-muted', style: { marginBottom: '6px' } }, __('Example response')), codeBlock([{ label: '', lang: 'json', code: JSON.stringify(sample(resSchema, d.components.schemas), null, 2) }])) : null,
      h('div', { class: 'mx-row' }, ctx.button(__('Try it'), { small: true, icon: 'terminal', onClick: () => { playgroundState = { method: r.method.toUpperCase(), path: example.replace(/^\//, ''), body: reqBody || '' }; tab = 'playground'; drawTabs(); draw(); } })));
  }

  function types() {
    const code = typescript();
    return h('div', { class: 'mx-stack' },
      h('p', { class: 'mx-muted' }, __('Types generated from your models. Paste them into your frontend, or generate a full client from the OpenAPI address with any generator.')),
      h('div', { class: 'mx-row' }, ctx.button(__('Copy types'), { icon: 'copy', onClick: () => copy(code) }), ctx.button(sprintf(__('Download %s'), 'morphic.d.ts'), { icon: 'download', onClick: () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([code], { type: 'text/plain' })), download: 'morphic.d.ts' });
        a.click();
      } })),
      codeBlock([{ label: 'TypeScript', lang: 'ts', code }]),
      codeBlock([{ label: 'openapi-typescript', lang: 'bash', code: 'npx openapi-typescript "' + state.urls.openapi + '" -o morphic-api.d.ts' }]));
  }

  function fast() {
    const pub = models('node').filter((m) => (m.access && m.access.read || []).includes('public'));
    if (!fastBase) {
      return h('div', { class: 'mx-callout is-pro' }, icon('zap', 18), h('div', {},
        h('div', { style: { fontWeight: 650 } }, __('The fast endpoint is part of Morphic Pro')),
        h('div', { class: 'mx-small mx-muted' }, __('It answers public reads without loading your theme or other plugins, with ETags for CDNs. The REST API above does everything the fast endpoint does, just with WordPress fully loaded.')),
        h('a', { href: '#/pro?feature=fast', class: 'mx-badge is-pro', style: { marginTop: '8px', display: 'inline-flex' } }, __('See Pro'))));
    }
    return h('div', { class: 'mx-stack', style: { gap: '20px' } },
      h('p', { class: 'mx-muted' }, __('The fast endpoint answers read requests for public models without loading your theme or other plugins. Put it behind a CDN; responses carry ETags so unchanged data answers 304.')),
      pub.length ? h('div', { class: 'mx-table-wrap' }, pub.map((m) => h('div', { class: 'mx-endpoint', style: { cursor: 'default' } }, h('span', { class: 'mx-method get' }, 'GET'), h('span', { class: 'mx-endpoint-path mx-truncate' }, fastBase + '/items/' + m.type), h('span', { class: 'mx-spacer' }),
        ctx.button('', { ghost: true, small: true, icon: 'copy', title: __('Copy'), onClick: () => copy(fastBase + '/items/' + m.type) }), ctx.button('', { ghost: true, small: true, icon: 'external', title: __('Open'), onClick: () => window.open(fastBase + '/items/' + m.type, '_blank') }))))
        : h('div', { class: 'mx-callout is-info' }, icon('info', 16), h('div', {}, __('No model is public yet. Give Read to Everyone in a model\'s Access tab.'))),
      h('div', { class: 'mx-callout' + (state.persistentCache ? ' is-info' : ' is-warning') }, icon(state.persistentCache ? 'check' : 'alert', 16),
        h('div', {}, state.persistentCache ? __('A persistent object cache is active: repeated reads come from memory.') : __('No persistent object cache. Install Redis or Memcached with an object-cache drop-in to serve repeated reads from memory.'))));
  }

  let playgroundState = { method: 'GET', path: current ? 'items/' + current + '?limit=5' : 'stats', body: '' };
  function playground() {
    const method = select(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], playgroundState.method, { style: { width: '110px', flexShrink: '0' } });
    const path = input(playgroundState.path, { code: true });
    const bodyIn = h('textarea', { class: 'mx-textarea is-code', rows: 6, placeholder: '{ "data": { } }' });
    bodyIn.value = playgroundState.body;
    const out = h('div');
    const send = async () => {
      playgroundState = { method: method.value, path: path.value, body: bodyIn.value };
      const started = performance.now();
      try {
        const res = await fetch(base + path.value.replace(/^\//, ''), { method: method.value, credentials: 'same-origin', headers: { 'X-WP-Nonce': cfg.nonce, 'Content-Type': 'application/json' }, body: ['GET', 'DELETE'].includes(method.value) || !bodyIn.value.trim() ? undefined : bodyIn.value });
        const text = await res.text();
        let pretty = text;
        try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch (e) { pretty = text; }
        fill(out, h('div', { class: 'mx-row', style: { margin: '14px 0 8px' } }, badge(res.status + ' ' + res.statusText, res.ok ? 'success' : 'danger'), h('span', { class: 'mx-faint mx-small' }, sprintf(__('%d ms'), Math.round(performance.now() - started))), res.headers.get('etag') ? h('span', { class: 'mx-faint mx-small mx-mono' }, sprintf(__('ETag %s'), res.headers.get('etag'))) : null),
          codeBlock([{ label: '', lang: 'json', code: pretty }]));
      } catch (error) { fail(error); }
    };
    path.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    return h('div', { class: 'mx-stack' },
      h('p', { class: 'mx-muted' }, sprintf(__('Requests run as you (%s), with your permissions. Changes are real.'), state.user.name)),
      h('div', { class: 'mx-row wrap' }, method, h('div', { class: 'mx-row', style: { flex: '1 1 220px', gap: 0, minWidth: 0 } }, h('span', { class: 'mx-input mx-mono', style: { width: 'auto', display: 'flex', alignItems: 'center', borderRight: 0, borderRadius: '6px 0 0 6px', background: 'var(--mx-surface)', color: 'var(--mx-text-3)', fontSize: '12px' } }, base.replace(/^https?:\/\/[^/]+/, '')), path), ctx.button(__('Send'), { primary: true, icon: 'arrowRight', onClick: send })),
      bodyIn, out);
  }

  async function draw() {
    fill(body, ctx.skeletonRows(6));
    try {
      const el = tab === 'start' ? start() : tab === 'endpoints' ? await endpoints() : tab === 'types' ? types() : tab === 'fast' ? fast() : playground();
      fill(body, el);
    } catch (error) {
      fill(body, ctx.empty({ art: '⚠️', title: __('Could not load'), text: error.message }));
    }
  }

  drawTabs();
  root.append(
    h('div', { class: 'mx-page-head' }, h('div', {}, h('div', { class: 'mx-page-title' }, __('API & integration')), h('div', { class: 'mx-page-sub' }, __('Every model is a REST API. Copy a request, generate types, or try calls right here.'))),
      h('div', { class: 'mx-page-actions' }, ctx.button(__('OpenAPI'), { icon: 'download', onClick: () => window.open(state.urls.openapi, '_blank') }), ctx.button(__('Docs'), { icon: 'book', onClick: () => navigate('#/help/api-basics') }))),
    tabs, body);
  draw();
  return root;
}
