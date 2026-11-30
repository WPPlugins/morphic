import { __, sprintf } from './core.js';

const site = () => (window.MORPHIC && window.MORPHIC.root ? window.MORPHIC.root.replace(/\/wp-json\/morphic\/v1\/?$/, '').replace(/\?rest_route=.*$/, '') : 'https://example.com');
const root = () => (window.MORPHIC ? window.MORPHIC.root : 'https://example.com/wp-json/morphic/v1/');

export const CATEGORIES = [
  { id: 'start', title: __('Getting started'), icon: 'rocket', text: __('Concepts and your first model in five minutes.') },
  { id: 'model', title: __('Modeling content'), icon: 'layers', text: __('Fields, relations, components, indexes, safe changes.') },
  { id: 'deliver', title: __('API & integration'), icon: 'code', text: __('REST, frontends, the fast endpoint, webhooks, types.') },
  { id: 'access', title: __('Access & security'), icon: 'shield', text: __('Roles, public content, secrets.') },
  { id: 'pro', title: __('Pro'), icon: 'sparkles', text: __('Workflow, translations, history, views, sync and licensing.') },
  { id: 'trouble', title: __('Troubleshooting'), icon: 'alert', text: __('Error codes, performance and limits.') },
];

export const GUIDES = [
  {
    id: 'welcome', category: 'start', title: __('Welcome to Morphic'), summary: __('What Morphic is and the five ideas behind it.'),
    body: () => [
      ['p', __('Morphic turns WordPress into a headless content platform. You describe your content as **models**, editors fill in **entries**, and every model gets a REST API automatically, ready for any website, app or device.')],
      ['h', __('The five ideas')],
      ['list', [
        __('**Models** describe a kind of content: Articles, Products, Events. A model is a list of fields.'),
        __('**Entries** are the content itself. Each entry has a stable id such as `art_018f…`, a revision number and a history.'),
        __('**Components** are reusable groups of fields (an SEO block, an address). **Dynamic zones** let editors stack components like a page builder.'),
        __('**Relations** link entries: an article has one author, a product belongs to many categories.'),
        __('**Indexes** are the questions your frontend asks ("live articles, newest first"). Morphic answers them in one fast lookup because the answer is kept up to date on every save.'),
      ]],
      ['callout', 'info', __('Morphic stores content in its own tables, not in posts and post meta. That is why lists, filters and searches stay fast when you have hundreds of thousands of entries.')],
      ['h', __('Where to go next')],
      ['links', ['first-model', 'first-entries', 'api-basics']],
    ],
  },
  {
    id: 'first-model', category: 'start', title: __('Create your first model'), summary: __('Build an Articles model with a title, status, author and body.'),
    body: () => [
      ['steps', [
        __('Open **Models** in the sidebar and choose **New model**. Name it `Articles`; Morphic suggests the API name `article` and an id prefix `art`.'),
        __('Pick an icon. It shows in the sidebar and in search.'),
        __('Choose **Add field → Text** and call it `Title`. Turn on **Required** and **Use as title**.'),
        __('Add **Options** named `Status` with the values `draft` and `published`, default `draft`. Turn on **Filter by this field** so your site can list published articles quickly.'),
        __('Add **Rich text** named `Body` and turn on **Searchable**.'),
        __('Add **Relation** named `Author`, linking to one entry of a People model (create People first, with a Name field).'),
        __('Press **Save**. Your model is live: Articles appears under Content and in the API.'),
      ]],
      ['callout', 'info', __('Every change to a model creates a new version. Existing entries are upgraded when they are read, so you never need a migration script.')],
      ['links', ['field-types', 'relations', 'indexes']],
    ],
  },
  {
    id: 'first-entries', category: 'start', title: __('Add and edit content'), summary: __('The editor, saving, the bin and history.'),
    body: () => [
      ['p', __('Open a model under **Content** to see its entries as a table. Click a row to open it in a side panel, or use the expand button for the full page.')],
      ['list', [
        sprintf(__('Press `%s S` to save. Unsaved changes show a dot next to Save.'), navigator.platform.includes('Mac') ? '⌘' : __('Ctrl')),
        __('If someone else saved the same entry while you were editing, Morphic stops and tells you instead of overwriting their work. Reload to see their version.'),
        __('Deleting moves an entry to the **Bin**. Restore it from there with its links intact. Administrators can erase it for good.'),
        __('With Pro, the **History** panel lists every change with who made it, and lets you compare and restore earlier versions.'),
      ]],
      ['p', __('Filters, search and sort above the table come from the model: fields marked filterable, searchable or unique appear there automatically.')],
    ],
  },
  {
    id: 'field-types', category: 'model', title: __('Field types'), summary: __('Every field type, what it stores and when to use it.'),
    body: () => [
      ['table', [__('Type'), __('Stores'), __('Use for')], [
        [__('Text'), __('Plain text up to the length you set'), __('Titles, names, short descriptions')],
        [__('Rich text'), __('HTML from the WordPress editor'), __('Article bodies, product descriptions')],
        [__('Number'), __('Whole or decimal numbers with min and max'), __('Prices, stock, ratings')],
        [__('Boolean'), __('true or false'), __('Featured, in stock')],
        [__('Date & time'), __('Unix time in milliseconds; ISO dates accepted'), __('Publish dates, events')],
        [__('Options'), __('One value from a fixed list'), __('Status, size, category')],
        [__('Email'), __('Text, trimmed and lower-cased, checked'), __('Contact addresses')],
        [__('Slug'), __('URL-safe text, unique'), __('Page addresses')],
        [__('Password'), __('A one-way hash; reads return <redacted>'), __('Access codes you verify')],
        [__('Media'), __('A media library attachment id'), __('Images, PDFs, video')],
        [__('List'), __('Several values of one type'), __('Tags, keywords')],
        [__('JSON'), __('Any structured value'), __('Settings your app owns')],
        [__('Group'), __('Nested fields'), __('An address with street, city, zip')],
        [__('Component'), __('A reusable group'), __('SEO metadata shared by many models')],
        [__('Dynamic zone'), __('A list of different components'), __('Landing pages built from blocks')],
        [__('Relation'), __('Links to other entries'), __('Author, categories, related products')],
      ]],
      ['h', __('Settings every field has')],
      ['list', [__('**Required**: the entry cannot be saved without it.'), __('**Default**: used when a new entry leaves it empty.'), __('**Help text**: shown to editors under the field.'), __('**Hidden** (Pro): only people with full access see it in the API.')]],
    ],
  },
  {
    id: 'relations', category: 'model', title: __('Relations between models'), summary: __('One and many, any-type links, backlinks and ordering.'),
    body: () => [
      ['p', __('A relation links an entry to other entries. Choose how many it links to:')],
      ['list', [__('**One**: an article has one author (many-to-one).'), __('**Many**: a product belongs to many categories (many-to-many).'), __('**Any model**: a "related" field that can point at articles, products or pages.')]],
      ['p', __('The other side is always readable without extra fields: ask for the backlinks of an author to get their articles.')],
      ['code', [
        { label: __('Backlinks'), lang: 'bash', code: `curl "${root()}edges/aut_…/author?dir=in&nodes=1"` },
        { label: __('Expand'), lang: 'bash', code: `curl "${root()}items/article/art_…?expand=author,categories"` },
      ]],
      ['list', [__('**Must exist** refuses links to entries that do not exist.'), __('**Ordered** keeps the order editors choose, for example a curated list of featured products.'), __('Deleting an entry hides its links; restoring it brings them back.')]],
    ],
  },
  {
    id: 'components', category: 'model', title: __('Components and dynamic zones'), summary: __('Reusable field groups and page-builder style content.'),
    body: () => [
      ['p', __('A **component** is a named group of fields, such as `SEO` (meta title, description, image) or `Call to action` (label, link, style). Create it under **Models → Components**.')],
      ['list', [__('Add a **Component** field to a model to embed one component.'), __('Add a **Dynamic zone** to let editors add, reorder and remove blocks chosen from a list of components.')]],
      ['p', __('In the API, each dynamic zone item carries its component name in `__component`, so your frontend can map it to the right UI block:')],
      ['code', [{ label: 'React', lang: 'js', code: "const blocks = { hero: Hero, quote: Quote, gallery: Gallery };\n\nexport function Zone({ items }) {\n  return items.map((item, i) => {\n    const Block = blocks[item.__component];\n    return Block ? <Block key={i} {...item} /> : null;\n  });\n}" }]],
    ],
  },
  {
    id: 'hierarchy', category: 'model', title: __('Parents and trees'), summary: __('Nested content such as chapters in books or pages in sections.'),
    body: () => [
      ['p', __('In a model\'s **Advanced** tab, choose which models can be its parent. A chapter can sit under a book; a page can sit under another page.')],
      ['list', [__('List the children of a parent with `GET items/chapter?parent=boo_…`.'), __('Deleting a parent hides its whole subtree.'), __('**Movable** lets editors move an entry to another parent; **fixed** keeps it in place and is faster for very large trees.')]],
    ],
  },
  {
    id: 'indexes', category: 'model', title: __('Filtering, sorting and indexes'), summary: __('Why filters are declared and how to design them.'),
    body: () => [
      ['p', __('Morphic only answers questions it has prepared for. Turning on **Filter by this field** creates an index that is updated on every save, so a filter or sort is a single lookup no matter how many entries you have. A question with no index is refused with `no_access_path` instead of slowing your site down.')],
      ['h', __('Single-field filters')],
      ['code', [{ label: __('Equal'), lang: 'bash', code: `curl "${root()}find/article/status?eq[status]=published"` }, { label: __('Range'), lang: 'bash', code: `curl "${root()}find/event/startsAt?gte=2026-01-01&lt=2026-02-01"` }]],
      ['h', __('Combined filters')],
      ['p', __('Under **Indexes** add a combined index such as `status, -published` to ask "published articles, newest first". Fill the fields from the left: equality on the first ones, then optionally a range on the next.')],
      ['code', [{ label: __('Newest published'), lang: 'bash', code: `curl "${root()}find/article/status_published?eq[status]=published&limit=10"` }]],
      ['list', [__('A `-` before a field sorts it descending.'), __('A **where** condition makes a partial index: only matching entries are indexed, ideal for small hot subsets.'), __('List fields index each item, so `find/article/tags?eq[tags]=news` works.')]],
      ['callout', 'info', __('Each index adds a little work to every save. The model screen shows the write cost; up to 64 is allowed.')],
    ],
  },
  {
    id: 'unique-search', category: 'model', title: __('Unique values and full-text search'), summary: __('No duplicates, lookups by slug, and search.'),
    body: () => [
      ['p', __('Mark a field **Unique** to refuse duplicates (emails, slugs, SKUs). Unique can apply to the whole site or within the same parent. A unique field is also a direct lookup:')],
      ['code', [{ label: __('By slug'), lang: 'bash', code: `curl "${root()}by/article/slug?slug=hello-world"` }]],
      ['p', __('Mark text or rich text fields **Searchable** to add them to the full-text index:')],
      ['code', [{ label: __('Search'), lang: 'bash', code: `curl "${root()}search/article?q=headless+wordpress&limit=10"` }]],
    ],
  },
  {
    id: 'schema-changes', category: 'model', title: __('Changing a model safely'), summary: __('Versions, renames and background rebuilds.'),
    body: () => [
      ['list', [
        __('Every save of a model is a new version. Old versions are kept.'),
        __('**Renaming** a field records a rename step. Entries written before keep working: they are upgraded on read, so the API always returns the new name.'),
        __('Removing a field never deletes data. Add it back later and the values return.'),
        __('A new or changed index is filled in the background. Until it is ready, queries that need it answer `index_building` (retry shortly). The model screen shows progress.'),
        __('Unique rules that find existing duplicates stop with a clear message naming the entries. Fix them and press Retry.'),
      ]],
    ],
  },
  {
    id: 'api-basics', category: 'deliver', title: __('Using the REST API'), summary: __('Authentication, reading, writing and errors.'),
    body: () => [
      ['p', __('Every model has endpoints under:')],
      ['code', [{ label: __('Base URL'), lang: 'text', code: root() }]],
      ['h', __('Authentication')],
      ['p', __('Public models (read access `public`) need no login. For anything else, create an **application password** in your WordPress profile and send it with Basic auth.')],
      ['code', [
        { label: 'curl', lang: 'bash', code: `curl -u "editor:abcd efgh ijkl mnop" "${root()}items/article?limit=10"` },
        { label: 'JavaScript', lang: 'js', code: `const auth = 'Basic ' + btoa('editor:abcd efgh ijkl mnop');\nconst res = await fetch('${root()}items/article?limit=10', { headers: { Authorization: auth } });\nconst { items, next } = await res.json();` },
        { label: 'PHP', lang: 'php', code: `$response = wp_remote_get('${root()}items/article?limit=10', [\n    'headers' => ['Authorization' => 'Basic ' . base64_encode('editor:abcd efgh ijkl mnop')],\n]);\n$page = json_decode(wp_remote_retrieve_body($response), true);` },
      ]],
      ['h', __('Reading')],
      ['list', [__('Lists return `{ items, next }`. Pass `cursor=next` to get the following page; `limit` goes up to 500.'), __('Add `expand=author,cover` to embed related entries and media details.'), __('`reverse=1` gives newest first.')]],
      ['h', __('Writing')],
      ['code', [
        { label: __('Create'), lang: 'bash', code: `curl -u "$USER:$PASS" -X POST "${root()}items/article" \\\n  -H "Content-Type: application/json" \\\n  -d '{"data":{"title":"Hello"},"relations":{"author":"aut_…"}}'` },
        { label: __('Update'), lang: 'bash', code: `curl -u "$USER:$PASS" -X PATCH "${root()}items/article/art_…" \\\n  -H "Content-Type: application/json" \\\n  -d '{"rev":3,"data":{"status":"published"}}'` },
      ]],
      ['p', __('Updates send the `rev` you read. If someone saved in between you get **409 conflict**: read again, then retry. Send a `request` key (or an `Idempotency-Key` header) to make a retried create safe.')],
      ['links', ['errors', 'frontend', 'openapi']],
    ],
  },
  {
    id: 'frontend', category: 'deliver', title: __('Connect a frontend'), summary: __('Next.js, Astro and plain JavaScript examples.'),
    body: () => [
      ['code', [
        { label: 'Next.js', lang: 'js', code: `export const revalidate = 60;\n\nexport default async function Page() {\n  const res = await fetch('${root()}find/article/status_published?eq[status]=published&limit=10');\n  const { items } = await res.json();\n  return items.map((a) => <article key={a.id}><h2>{a.data.title}</h2></article>);\n}` },
        { label: 'Astro', lang: 'js', code: `---\nconst res = await fetch('${root()}items/article?limit=20&reverse=1');\nconst { items } = await res.json();\n---\n<ul>{items.map((a) => <li>{a.data.title}</li>)}</ul>` },
        { label: __('Vanilla JS'), lang: 'js', code: `async function all(type) {\n  const out = [];\n  let cursor = '';\n  do {\n    const res = await fetch('${root()}items/' + type + '?limit=500' + (cursor ? '&cursor=' + cursor : ''));\n    const page = await res.json();\n    out.push(...page.items);\n    cursor = page.next;\n  } while (cursor);\n  return out;\n}` },
      ]],
      ['p', __('Responses carry an `ETag`. Send it back as `If-None-Match` and unchanged data answers `304` with no body.')],
      ['links', ['fast-endpoint', 'openapi']],
    ],
  },
  {
    id: 'fast-endpoint', category: 'pro', title: __('The fast endpoint'), summary: __('Pro. Serve public content without loading all of WordPress.'),
    body: () => [
      ['p', __('For models whose read access is `public`, Morphic has a second address that skips themes and plugins. It answers the same GET routes in a fraction of the time and is safe to put behind a CDN.')],
      ['code', [{ label: __('Fast'), lang: 'bash', code: `curl "${(window.MORPHIC && window.MORPHIC.assets ? window.MORPHIC.assets.replace(/morphic\/assets\/$/, 'morphic-pro/') : '')}fast.php/items/article?limit=10"` }]],
      ['list', [__('Routes: `items`, `items/{id}`, `find`, `by`, `edges`, `search` and `lens`.'), __('Read only. Writes go through the REST API.'), __('Install a persistent object cache (Redis or Memcached) and repeated reads come from memory.')]],
    ],
  },
  {
    id: 'webhooks', category: 'deliver', title: __('Webhooks'), summary: __('Get notified on every change, in order, signed.'),
    body: () => [
      ['p', __('Under **Webhooks**, add an address. Every change is posted to it in order, at least once, with the entry\'s full new state. Filter by model and by kind (`put`, `delete`, `restore`, `edge_put`, `edge_delete`).')],
      ['p', __('Set a secret and verify the signature before trusting a call:')],
      ['code', [
        { label: 'Node', lang: 'js', code: "import crypto from 'node:crypto';\n\nconst expected = 'sha256=' + crypto.createHmac('sha256', process.env.MORPHIC_SECRET).update(rawBody).digest('hex');\nif (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-morphic-signature']))) {\n  return res.status(401).end();\n}" },
        { label: 'PHP', lang: 'php', code: "$raw = file_get_contents('php://input');\n$expected = 'sha256=' . hash_hmac('sha256', $raw, getenv('MORPHIC_SECRET'));\nif (!hash_equals($expected, $_SERVER['HTTP_X_MORPHIC_SIGNATURE'] ?? '')) {\n    http_response_code(401);\n    exit;\n}" },
      ]],
      ['p', __('Answer with any 2xx status. Anything else stops delivery at that change and retries every minute, so nothing is skipped. `X-Morphic-Seq` lets you ignore repeats.')],
    ],
  },
  {
    id: 'openapi', category: 'deliver', title: __('OpenAPI and TypeScript types'), summary: __('Generate clients and types from your models.'),
    body: () => [
      ['p', __('Morphic publishes an OpenAPI 3.1 description of your models at:')],
      ['code', [{ label: 'OpenAPI', lang: 'text', code: root() + 'openapi' }]],
      ['p', __('Use it with any generator, or copy ready-made TypeScript types from **API & integration → Types**.')],
      ['code', [{ label: 'openapi-typescript', lang: 'bash', code: `npx openapi-typescript "${root()}openapi" -o morphic.d.ts` }]],
    ],
  },
  {
    id: 'website', category: 'deliver', title: __('Show content on your website'), summary: __('Pages per entry, blocks, shortcodes and theme templates.'),
    body: () => [
      ['h', __('A page for every entry')],
      ['steps', [__('Open the model, then **Advanced → Website pages** and switch it on.'), __('Choose the address, for example `articles`, and the field the page address comes from (usually a Slug).'), __('Save. Entries now open at `/articles/your-slug/` and the list at `/articles/`, inside your theme.')]],
      ['h', __('Lists and entries on any page')],
      ['p', __('With Pro, the block editor has **Morphic list** and **Morphic entry** blocks: choose the model, filters, sort and layout in the sidebar, with a live preview.')],
      ['p', __('Anywhere else, use shortcodes:')],
      ['code', [{ label: __('Shortcodes'), lang: 'text', code: '[morphic_list model="article" where="status:published" order="-published" limit="6" layout="cards"]\n\n[morphic_entry model="article" slug="hello-world"]\n\n[morphic_entry model="article" slug="hello-world"]\n  <h2>[morphic_field name="title"]</h2>\n  [morphic_field name="body"]\n[/morphic_entry]' }]],
      ['callout', 'info', __('Filters in `where` and `order` use the filters of the model, so lists stay instant. If a list shows a message about filters, open the field and turn on **Filter by this field**.')],
      ['h', __('Your theme does the layout')],
      ['p', __('Entry pages and lists are shown with your theme\'s own templates, header and footer, exactly like posts. The title, featured image, date, excerpt and body come from the fields chosen in **Website pages**; the other fields are listed under the body unless you choose which ones to show.')],
      ['list', [__('**Block themes** (Twenty Twenty-Five and most new themes): open **Appearance → Editor → Templates**, add a template for **Single item: Articles** and design it with the usual Title, Featured image, Date and Content blocks.'), __('To place one field anywhere in a block template, bind a Paragraph or Heading to it: `{"metadata":{"bindings":{"content":{"source":"morphic/field","args":{"key":"price"}}}}}`.'), __('**Classic themes**: `single-mx_article.php` and `archive-mx_article.php` work like for any post type.')]],
      ['h', __('Full control in PHP')],
      ['p', __('Create `morphic-article.php` (one entry) or `morphic-article-archive.php` (the list) in your theme. Inside, `Morphic\\Pages::current()` is the entry and `morphic_field($entry, \'title\')` reads a field.')],
      ['code', [{ label: 'morphic-article.php', lang: 'php', code: "<?php get_header(); $entry = Morphic\\Pages::current(); ?>\n<article>\n  <h1><?php echo esc_html(morphic_field($entry, 'title')); ?></h1>\n  <?php echo wp_kses_post(morphic_field($entry, 'body')); ?>\n</article>\n<?php get_footer();" }]],
    ],
  },
  {
    id: 'plugins', category: 'deliver', title: __('Use Morphic from your plugin or theme'), summary: __('Define models in code and read and write entries in PHP.'),
    body: () => [
      ['p', __('Other plugins on the same site can use Morphic directly in PHP, with no HTTP calls. Register models in code when Morphic is ready; saving the same definition again does nothing, so it is safe on every request.')],
      ['code', [{ label: __('Define a model'), lang: 'php', code: "add_action('morphic/ready', function () {\n    morphic_define([\n        'type' => 'ticket',\n        'prefix' => 'tkt',\n        'label' => 'Tickets',\n        'fields' => [\n            'subject' => ['kind' => 'text', 'max' => 200, 'required' => true],\n            'status' => ['kind' => 'enum', 'values' => ['open', 'closed'], 'default' => 'open', 'index' => true],\n        ],\n    ]);\n});" }]],
      ['code', [{ label: __('Read and write'), lang: 'php', code: "$ticket = morphic_create('ticket', ['subject' => 'Printer is on fire']);\n$open = morphic_query('ticket', ['status' => 'open'], ['limit' => 20]);\n$ticket = morphic_update($ticket['id'], ['status' => 'closed'], $ticket['rev']);\necho esc_html(morphic_field($ticket, 'subject'));" }]],
      ['list', [__('`Morphic\\Morphic` has the full set: `get`, `many`, `list`, `query`, `by`, `search`, `create`, `update`, `delete`, `restore`, `link`, `unlink`, `related`, `transaction`.'), __('The PHP API does not check permissions; your plugin decides who may do what.'), __('Errors are thrown as `Morphic\\Failure` with a `failure` code such as `conflict` or `invalid`.'), __('Listen to changes with the `morphic/written`, `morphic/deleted` actions.')]],
    ],
  },
  {
    id: 'keys', category: 'access', title: __('API keys'), summary: __('Let apps read content without a WordPress account.'),
    body: () => [
      ['p', __('Create a key under **Settings → API keys** and send it with each request. Keys can be limited to some models.')],
      ['code', [{ label: 'curl', lang: 'bash', code: 'curl -H "X-Morphic-Key: mk_…" "' + root() + 'items/article"' }, { label: 'JavaScript', lang: 'js', code: "await fetch('" + root() + "items/article', { headers: { 'X-Morphic-Key': process.env.MORPHIC_KEY } });" }]],
      ['p', __('Create as many keys as you need, one per app or site. A key can only read, or also create, edit and delete, and can be limited to chosen models.')],
    ],
  },
  {
    id: 'drafts', category: 'model', title: __('Drafts and publishing'), summary: __('Keep entries hidden until they are ready.'),
    body: () => [
      ['p', __('In a model\'s **Advanced** tab, switch on **Drafts & publishing**. Morphic adds a Status field (draft or published) if there is none.')],
      ['list', [__('Visitors, API keys and your website see only published entries.'), __('Editors see everything and get a **Publish** button in the editor.'), __('Pro adds scheduled publishing: set a date and the entry goes live by itself.')]],
    ],
  },
  {
    id: 'transfer', category: 'model', title: __('Import and export'), summary: __('Move entries between sites or back them up.'),
    body: () => [
      ['p', __('In a model\'s list, open the **…** menu and choose **Export as JSON** or **Import from JSON**. Exports include ids, parents and relations, so links survive the move. Secret fields are never exported.')],
      ['p', __('On import, entries are checked like any save; entries that fail are listed and skipped. Choose to update entries with the same id or to create copies.')],
    ],
  },
  {
    id: 'import-wordpress', category: 'start', title: __('Import from WordPress and ACF'), summary: __('Turn custom post types and their ACF fields into Morphic models.'),
    body: () => [
      ['p', __('Open **Import from WordPress** in the sidebar. Morphic lists every custom post type with its post count and ACF fields. Click **Import**, pick a model name and start.')],
      ['list', [__('Text, numbers, dates, true/false, selects, checkboxes, colours, links, images, galleries and files become matching Morphic fields.'), __('Repeaters become lists of components; flexible content becomes a dynamic zone with one component per layout.'), __('Relationships, post objects, users and terms become WordPress links. Links to things that were deleted are left empty instead of failing the post.'), __('Title, slug, excerpt, content, featured image, author and status come along. Drafts stay drafts.'), __('Option, true/false, number and date fields get filters, so they can be filtered and sorted at once.')]],
      ['p', __('The import runs in the background in small batches; leave the page open to speed it up or come back later. Your posts are not touched or deleted.')],
      ['callout', 'info', __('When the import ends, Morphic times the same question on your own content (for example the 20 newest entries with one genre) in WordPress and in Morphic and shows the difference.')],
    ],
  },
  {
    id: 'settings-pages', category: 'model', title: __('Settings pages'), summary: __('One-entry models for site settings, contact details or a footer.'),
    body: () => [
      ['p', __('In a model\'s **WordPress** tab, switch on **Settings page**. The model then holds exactly one entry and shows under **Settings pages** in the sidebar instead of as a list.')],
      ['code', [
        { label: 'PHP', lang: 'php', code: `<?php echo esc_html(morphic_setting('site_settings', 'phone')); ?>` },
        { label: 'REST', lang: 'bash', code: `curl "${root()}single/site_settings"` },
      ]],
      ['p', __('Switch on **Also save as WordPress options** to keep a copy of each value in the options table for plugins that read options.')],
    ],
  },
  {
    id: 'attach', category: 'model', title: __('Fields on posts, pages, users and terms'), summary: __('Add Morphic fields to existing WordPress content.'),
    body: () => [
      ['p', __('In a model\'s **WordPress** tab, choose **Add these fields to** posts, pages, a custom post type, users or a taxonomy. The fields appear in a box on the WordPress edit screen and are saved with the post.')],
      ['list', [__('Values live in Morphic, so filtering posts by these fields uses Morphic filters instead of slow meta queries.'), __('Deleting the post deletes its fields.'), __('Read them with morphic_get(), or with get_field(\'name\', $post_id) when Morphic Pro\'s ACF compatibility is on.')]],
    ],
  },
  {
    id: 'bridge', category: 'deliver', title: __('Work with SEO plugins, menus, search and get_field()'), summary: __('Show Morphic entries to the rest of WordPress.'),
    body: () => [
      ['p', __('In a model\'s **WordPress** tab, switch on **Show in WordPress**. Each published entry then gets a lightweight mirror post, so SEO plugins, sitemaps, menus and the site search see it. Unpublishing or deleting an entry removes its mirror.')],
      ['list', [__('get_post_meta() on a mirror post answers from Morphic.'), __('Links to a mirror post open the entry\'s own page.'), __('With Morphic Pro and ACF switched off, get_field(), the_field(), have_rows() and the_row() read Morphic values, so ACF themes keep working.')]],
      ['code', [
        { label: 'WP_Query', lang: 'php', code: `$q = new WP_Query(['post_type' => 'mx_book', 'morphic' => ['type' => 'book', 'where' => ['genre' => 'science'], 'limit' => 20]]);` },
      ]],
      ['callout', 'info', __('The morphic argument answers WP_Query from a Morphic filter, so archive pages skip the slow meta query.')],
    ],
  },
  {
    id: 'translations', category: 'model', title: __('Translations'), summary: __('Content in more than one language.'),
    body: () => [
      ['p', __('Add languages in **Settings → Languages**; the first one is the default. Then mark fields as **Translatable** in the field settings. The editor shows a language switcher; empty translations fall back to the default language.')],
      ['code', [
        { label: 'REST', lang: 'bash', code: `curl "${root()}items/article/art_…?lang=fr"` },
      ]],
      ['p', __('On your website, Morphic follows Polylang or WPML when one is active, or ?lang= in the address. Add as many languages as you need.')],
    ],
  },
  {
    id: 'collaboration', category: 'pro', title: __('Comments and assignments'), summary: __('Discuss entries and hand work to someone.'),
    body: () => [
      ['p', __('With Pro, every entry has a **Discussion** panel under the editor. Write comments, mention people with @username, and resolve threads when they are done.')],
      ['p', __('Assign the entry to an editor with an optional due date. Everyone sees their own work in **Assigned to me** on the home page, overdue items first.')],
    ],
  },
  {
    id: 'history', category: 'trouble', title: __('History and database size'), summary: __('How long changes are kept.'),
    body: () => [
      ['p', __('Every change is kept to feed webhooks and, with Pro, to compare and restore earlier versions. In **Settings → General → Change history**, choose to keep it forever or trim it after 30 days to a year. Changes not yet delivered to a webhook are always kept.')],
    ],
  },
  {
    id: 'approval', category: 'pro', title: __('Approval workflow'), summary: __('Pro. Writers ask for a review; publishers approve.'),
    body: () => [
      ['p', __('Open a model, then **Workflow**, and switch on **Approval before publishing**. Choose the roles that may publish; administrators always can. The model needs Drafts & publishing.')],
      ['list', [__('Other roles save drafts and press **Request review** under the editor, with an optional note.'), __('Publishers get an email and see the entry in **Waiting for your review** on the home page.'), __('**Approve and publish** makes it live; **Request changes** sends the note back to the writer.'), __('Only publishers can change an entry once it is live.')]],
    ],
  },
  {
    id: 'translation-workflow', category: 'pro', title: __('Translation workflow'), summary: __('Pro. Missing and outdated translations, side by side, XLIFF.'),
    body: () => [
      ['p', __('Every entry with translatable fields gets a **Translations** panel: each language shows as up to date, outdated (the original changed after it was translated) or missing.')],
      ['list', [__('**Translate** opens the original and the translation next to each other.'), __('In **Settings → Translations**, download an XLIFF file for a model and language, give it to a translator or a translation tool, and import the result.'), __('Only missing or outdated texts are exported unless you choose otherwise.')]],
    ],
  },
  {
    id: 'key-permissions', category: 'pro', title: __('API key permissions and rate limits'), summary: __('Pro. Limit what each key sees and how often it asks.'),
    body: () => [
      ['p', __('In **Settings → Key permissions**, tick the fields each key may see per model and set a number of requests a minute. Over the limit, the API answers HTTP 429 with the seconds to wait.')],
    ],
  },
  {
    id: 'webhook-log', category: 'pro', title: __('Webhook delivery log'), summary: __('Pro. See every delivery and replay failed ones.'),
    body: () => [
      ['p', __('**Settings → Webhook log** lists every delivery with the address, the change and the answer. Tick **Failed only** to find problems, and press **Replay** to send the same signed body again; replays are marked with the `X-Morphic-Replay` header.')],
    ],
  },
  {
    id: 'model-sync', category: 'pro', title: __('Model sync between sites'), summary: __('Pro. Copy models from staging to live.'),
    body: () => [
      ['steps', [__('On the other site, create an application password in **Users → Profile**.'), __('Here, open **Settings → Model sync**, enter its address, username and the password, and press **Compare models**.'), __('Tick the new and changed models and press **Copy chosen models here**. Each becomes a new version; entries are upgraded when read and nothing is deleted.')]],
      ['callout', 'info', __('Only models are copied, not content. Both sites need Morphic Pro.')],
    ],
  },
  {
    id: 'scheduled-exports', category: 'pro', title: __('Scheduled exports'), summary: __('Pro. A CSV or JSON of any model by email.'),
    body: () => [
      ['p', __('In **Settings → Scheduled exports**, add a model, a format, daily or weekly, and an email address. The export is attached to the email; **Send now** sends one straight away. It uses your site\'s mail settings, so make sure WordPress can send email.')],
    ],
  },
  {
    id: 'bulk-templates', category: 'pro', title: __('Bulk edit and more templates'), summary: __('Pro. Change many entries at once; start from more models.'),
    body: () => [
      ['list', [__('Tick entries in a list and choose **Edit field** to set one field on all of them; it runs in batches of 100.'), __('Under **Models**, Pro adds templates for real estate, recipes, jobs, courses, team, FAQ, testimonials, portfolio and documentation.')]],
    ],
  },
  {
    id: 'access', category: 'access', title: __('Roles and permissions'), summary: __('Who can read, create, update and delete each model.'),
    body: () => [
      ['p', __('Each model has an **Access** tab with five lists: read, create, update, delete and full. A list holds any of:')],
      ['list', [__('`public`: anyone, no login.'), __('`authenticated`: any logged-in user.'), __('`role:editor`: users with that role.'), __('A capability such as `edit_posts`.')]],
      ['p', __('Administrators can always do everything. **Full** (Pro) reveals hidden and sealed fields to the people listed.')],
      ['callout', 'warning', __('An empty list means nobody except administrators. Morphic never treats "not set" as "everyone".')],
    ],
  },
  {
    id: 'secrets', category: 'access', title: __('Passwords and secrets'), summary: __('Hashed and sealed fields.'),
    body: () => [
      ['list', [__('**Password** fields are hashed. Nobody can read them back; your app checks a value with `POST items/{type}/{id}/verify` and gets `{ "match": true }`.'), __('**Sealed** fields (Pro) are encrypted. People with full access read the plain value; everyone else sees `<redacted>`.'), __('Secrets are redacted in history, webhooks and exports.')]],
    ],
  },
  {
    id: 'pro-overview', category: 'pro', title: __('What Pro adds'), summary: __('Features for larger sites and complex apps, and how licensing works.'),
    body: () => [
      ['p', __('Morphic Lite is complete for most sites. Pro adds the tools larger teams and apps need:')],
      ['list', [__('**Views**: pre-joined lists with fields copied from related entries, plus live counts and sums, read in one lookup.'), __('**Field-level access**: hidden fields and sealed (encrypted) values shown only to people with full access.'), __('**Revisions & audit log**: restore any earlier version, see every change across the site, export to CSV.'), __('**Key-value store**: sessions, flags and high-traffic counters with expiry.'), __('**Batch writes**: up to 100 changes that succeed or fail together.'), __('**Facets**: filter sidebars with a count for every value and price ranges.')]],
      ['h', __('Licensing')],
      ['p', __('Pro is licensed per install. After installing the Morphic Pro plugin, open **Licence**, enter your key or connect your store account, and choose a licence. The site is activated on that licence; deactivate it here to move it to another site. The licence is checked daily; if the store cannot be reached, Pro keeps working through a grace period.')],
    ],
  },
  {
    id: 'views', category: 'pro', title: __('Views: live joins, counts and sums'), summary: __('Pro. Precomputed lists for screens and APIs.'),
    body: () => [
      ['p', __('A view answers a known question in one lookup: "an author\'s live articles, newest first, with the author name and category title, plus how many there are and their total price". Morphic updates the view on every save, including when the author is renamed.')],
      ['list', [__('**Group by**: up to four fields or relations, such as `author`.'), __('**Sort**: up to four fields, `-` for descending.'), __('**Only when**: conditions such as status published.'), __('**Columns**: own fields or one hop away: `author.name`, `parent.title`.'), __('**Count and sum**: totals kept per group.')]],
      ['code', [{ label: __('Read'), lang: 'bash', code: `curl "${root()}lens/article/by_author?key[]=aut_…&limit=20"` }, { label: __('Count'), lang: 'bash', code: `curl "${root()}lens/article/by_author/count?key[]=aut_…"` }]],
    ],
  },
  {
    id: 'facets', category: 'pro', title: __('Facets: filter sidebars with counts'), summary: __('Pro. Colour, size, brand and price filters with a count next to every value.'),
    body: () => [
      ['p', __('Facets answer the question a shop sidebar asks: "of the entries that match what I picked, how many have each colour, size and brand, and what is their lowest and highest price?" Morphic keeps them up to date on every save, including when a linked brand changes.')],
      ['list', [__('**Filter by**: options, text, numbers, yes/no, dates, lists such as colours or sizes, and relations such as brand.'), __('**Ranges**: number or date fields such as price. Each answer has the lowest and highest value of what matches.'), __('**Keep counts per**: usually the category. Category pages, alone or with one more filter, then read stored counters instead of counting entries.'), __('**Only include when**: conditions such as category is shoes. Models with drafts only count published entries.')]],
      ['h', __('How picks combine')],
      ['list', [__('Several values of one field mean any of them: red or blue.'), __('Different fields must all match: (red or blue) and size M and brand Zara.'), __('Every count, the lowest and highest price and the total come from the entries that match all picks together. Once red is picked, the colour list shows how many products match red.')]],
      ['code', [{ label: 'REST', lang: 'bash', code: `curl "${root()}facets/product?filter[colour]=red,blue&filter[size]=M&min[price]=10&max[price]=50&sort=price&limit=24&offset=0"` }, { label: 'PHP', lang: 'php', code: "$result = morphic_facets('product', ['colour' => ['red', 'blue'], 'size' => ['M']], ['min' => ['price' => 10], 'max' => ['price' => 50], 'sort' => 'price', 'limit' => 24]);" }]],
      ['p', __('The answer has `total` (all matches), `items` (one page, sorted by `created`, `updated` or a range field, `-` for descending), `facets` (each value with its `count`, plus `label` for relations) and `ranges` (`min` and `max` per range field).')],
      ['p', __('Pages that only list entries, such as home page rows, similar products or sitemaps, can skip the counting with `counts=0`, `ranges=0` and `total=0` (in PHP: `\'counts\' => false`, `\'ranges\' => false`, `\'total\' => false`).')],
      ['h', __('Sums, averages and groups')],
      ['p', __('Add `stats` with one or more range fields to get `count`, `sum`, `min`, `max` and `avg` of what matches. Add `group` with a filter field to get the same numbers for each value of that field, for example the average price per brand.')],
      ['code', [{ label: 'REST', lang: 'bash', code: `curl "${root()}facets/product?filter[category]=shoes&stats=price&group=brand&counts=0&limit=1"` }, { label: 'PHP', lang: 'php', code: "$report = morphic_facets('product', ['category' => ['shoes']], ['stats' => ['price'], 'group' => 'brand', 'counts' => false, 'limit' => 1]);\nforeach ($report['groups'] as $brand) {\n    echo $brand['label'] . ': ' . $brand['stats']['price']['avg'];\n}" }]],
      ['h', __('Speed and settings')],
      ['list', [__('Each filter value is stored as a bitmap with one bit per entry, so combining filters takes microseconds at any catalogue size. Prices and dates are also kept in bands, so a price range only checks the entries at its two edges.'), __('Slow answers are remembered until the next save of that model, so repeat visits are near instant.'), __('Every setting has a safe default. **Settings → Facets** explains each one and what changing it does.')]],
      ['h', __('Export for analysis')],
      ['p', __('Admins can download any model as Parquet from the model\'s **⋯** menu, or have it emailed on a schedule under **Settings → Scheduled exports**. Parquet opens directly in DuckDB, pandas, Spark, BigQuery and most data tools.')],
    ],
  },
  {
    id: 'kv', category: 'pro', title: __('Key-value store and counters'), summary: __('Pro. Small values by key, with expiry.'),
    body: () => [
      ['p', __('Create a key-value namespace under **Models**. Use it for sessions, feature flags, rate limits and view counters.')],
      ['code', [
        { label: __('Put'), lang: 'bash', code: `curl -u "$USER:$PASS" -X PUT "${root()}kv/sessions/entry" -H "Content-Type: application/json" -d '{"key":"user/42","value":{"cart":3},"ttl":"30m"}'` },
        { label: __('Increment'), lang: 'bash', code: `curl -u "$USER:$PASS" -X POST "${root()}kv/views/incr" -H "Content-Type: application/json" -d '{"key":"art/1","delta":1}'` },
      ]],
      ['p', __('Counters with **shards** spread heavy traffic over several rows and add them up on read.')],
    ],
  },
  {
    id: 'audit', category: 'pro', title: __('History, compare and the audit log'), summary: __('Pro. Compare and restore earlier versions and review every change.'),
    body: () => [
      ['list', [__('In an entry, the **History** panel lists every change. **Compare** shows an earlier revision next to the current one, field by field; **Restore** makes it the newest revision, and nothing is lost.'), __('The **Audit log** lists every change on the site with who, when and which fields. Filter by model, kind or person and export CSV.')]],
    ],
  },
  {
    id: 'errors', category: 'trouble', title: __('Error codes'), summary: __('What each error means and what to do.'),
    body: () => [
      ['table', [__('Code'), 'HTTP', __('Meaning'), __('What to do')], [
        ['not_found', '404', __('No such entry, or it is in the bin'), __('Check the id; restore from the bin')],
        ['conflict', '409', __('Someone saved first'), __('Read again and retry with the new rev')],
        ['invalid', '422', __('A field failed validation; field and reason say which'), __('Fix the value')],
        ['forbidden', '403', __('Your role may not do this'), __('Check the model\'s Access tab or log in')],
        ['index_building', '503', __('An index or view is being built'), __('Retry in a moment')],
        ['unavailable', '503', __('The database or a server could not answer'), __('Retry; check the message')],
      ]],
      ['p', __('Errors always look like `{ "error": { "code", "message", "field", "reason", "retry" } }`. `retry: true` means trying again can succeed.')],
    ],
  },
  {
    id: 'performance', category: 'trouble', title: __('Performance and limits'), summary: __('Keep reads instant and writes cheap.'),
    body: () => [
      ['list', [__('Install a persistent object cache (Redis or Memcached). Morphic caches entries and the model list there.'), __('With Pro, use the fast endpoint for public content.'), __('Add an index for every list your frontend shows; keep the write cost low by not indexing fields you never filter.'), __('Pages hold up to 500 entries; use the `next` cursor to continue.'), __('An entry holds up to 256 KB of data; use media for files.')]],
    ],
  },
];

export function guide(id) {
  return GUIDES.find((g) => g.id === id) || null;
}

export { site };
