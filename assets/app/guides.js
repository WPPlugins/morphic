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
    id: 'welcome', category: 'start', doc: 'what-morphic-does', title: __('Welcome to Morphic'), summary: __('What Morphic is and the five ideas behind it.'),
    body: () => [
      ['p', __('Morphic stores your content in WordPress and serves it through a REST API. You describe your content as **models** and editors fill in **entries**.')],
      ['h', __('The five ideas')],
      ['list', [
        __('**Models** describe a kind of content: Articles, Products, Events. A model is a list of fields.'),
        __('**Entries** are the content itself. Each entry has a stable id such as `art_018f…` and a revision number. Its changes are kept as a history; the History panel that compares and restores them is Pro.'),
        __('**Components** are reusable groups of fields (an SEO block, an address). **Dynamic zones** let editors stack components like a page builder.'),
        __('**Relations** link entries: an article has one author, a product belongs to many categories.'),
        __('**Indexes** are the questions your frontend asks ("live articles, newest first"). Morphic answers each one from a prepared index.'),
      ]],
      ['callout', 'info', __('Morphic stores content in its own tables, not in posts and post meta. Lists, filters and searches run on those tables.')],
      ['h', __('Where to go next')],
      ['links', ['first-model', 'first-entries', 'api-basics']],
    ],
  },
  {
    id: 'first-model', category: 'start', doc: 'first-model', title: __('Create your first model'), summary: __('Build an Articles model with a title, status, author and body.'),
    body: () => [
      ['steps', [
        __('Open **Models** in the sidebar.'),
        __('Select **New model**.'),
        __('Enter `Articles` as the name. Morphic suggests the API name `article` and an id prefix `art`.'),
        __('Pick an icon. It shows in the sidebar and in search.'),
        __('Select **Add field**, then **Text**.'),
        __('Enter `Title` as the name.'),
        __('Turn on **Required**.'),
        __('Turn on **Use as title**.'),
        __('Select **Add field**, then **Options**.'),
        __('Enter `Status` as the name.'),
        __('Enter `draft` and `published` as the values, with `draft` as the default.'),
        __('Turn on **Filter by this field** so your site can list published articles.'),
        __('Select **Add field**, then **Rich text**.'),
        __('Enter `Body` as the name.'),
        __('Turn on **Searchable**.'),
        __('If you have no People model yet, create it first, with a `Name` field.'),
        __('Select **Add field**, then **Relation**.'),
        __('Enter `Author` as the name.'),
        __('Select **One entry**.'),
        __('Select **Save changes**. Your model is live: Articles appears under Content and in the API.'),
      ]],
      ['callout', 'info', __('Each model tile shows its number of fields and its version.')],
      ['links', ['field-types', 'relations', 'indexes']],
    ],
  },
  {
    id: 'first-entries', category: 'start', doc: 'create-edit-entries', title: __('Add and edit content'), summary: __('The editor, saving, the bin and history.'),
    body: () => [
      ['p', __('Open a model under **Content** to see its entries as a table. Select a row to open it in a side panel. In the side panel, select **Open as page** to open the full page.')],
      ['list', [
        __('Press **Ctrl+S** (Windows, Linux) or **⌘+S** (macOS) to save.'),
        __('If someone else saved the same entry while you were editing, Morphic stops and tells you instead of overwriting their work. Select **Load latest** to see their version.'),
        __('Deleting moves an entry to the **Bin**. Restore it from there with its links intact. Administrators can erase it for good.'),
        __('The **History** panel is a Pro feature. Without Pro, administrators see a **History** box that links to the Pro page.'),
      ]],
      ['p', __('Filters, search and sort above the table come from the model: fields marked filterable or searchable appear there automatically.')],
      ['links', ['first-model', 'indexes', 'api-basics']],
    ],
  },
  {
    id: 'field-types', category: 'model', doc: 'field-types-reference', title: __('Field types'), summary: __('Every field type, what it stores and when to use it.'),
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
        [__('Media'), __('An image or file from the media library'), __('Images, PDFs, video')],
        [__('List'), __('Several values of one type'), __('Tags, keywords')],
        [__('JSON'), __('Any structured value'), __('Settings your app owns')],
        [__('Group'), __('Nested fields'), __('An address with street, city, zip')],
        [__('Component'), __('A reusable group'), __('SEO metadata shared by many models')],
        [__('Dynamic zone'), __('A list of different components'), __('Landing pages built from blocks')],
        [__('Relation'), __('Links to other entries'), __('Author, categories, related products')],
      ]],
      ['h', __('Settings every field has')],
      ['list', [__('**Required**: the entry cannot be saved without it.'), __('**Default value**: used when a new entry leaves it empty.'), __('**Help text**: shown to editors as a help dot beside the field label.'), __('**Hidden**: only administrators see the field in the API. With Pro, people with full access see it too.')]],
      ['links', ['relations', 'components', 'first-model']],
    ],
  },
  {
    id: 'relations', category: 'model', doc: 'relations', title: __('Relations between models'), summary: __('One and many, any-type links, backlinks and ordering.'),
    body: () => [
      ['p', __('A relation links an entry to other entries. Choose how many it links to:')],
      ['list', [__('**One entry**: an article has one author (many-to-one).'), __('**Many entries**: a product belongs to many categories (many-to-many).'), __('**Entries of any model**: a relation can point at entries of any model.')]],
      ['p', __('The other side is always readable without extra fields: ask for the backlinks of an author to get their articles.')],
      ['code', [
        { label: __('Backlinks'), lang: 'bash', code: `curl "${root()}edges/aut_…/author?dir=in&nodes=1"` },
        { label: __('Expand'), lang: 'bash', code: `curl "${root()}items/article/art_…?expand=author,categories"` },
      ]],
      ['list', [__('**Must exist** refuses links to entries that do not exist.'), __('**Keep order** remembers the order editors choose, for example a curated list of featured products.'), __('Deleting an entry hides its links; restoring it brings them back.')]],
      ['links', ['field-types', 'hierarchy', 'indexes']],
    ],
  },
  {
    id: 'components', category: 'model', doc: 'components-and-objects', title: __('Components and dynamic zones'), summary: __('Reusable field groups and page-builder style content.'),
    body: () => [
      ['p', __('A **component** is a named group of fields that you can reuse in several models. Create it under **Models** > **Components**.')],
      ['list', [__('Add a **Component** field to a model to embed one component.'), __('Add a **Dynamic zone** to let editors add, reorder and remove blocks chosen from a list of components.')]],
      ['p', __('In the API, each dynamic zone item carries its component name in `__component`, so your frontend can map it to the right UI block:')],
      ['code', [{ label: 'React', lang: 'js', code: "const blocks = { hero: Hero, quote: Quote, gallery: Gallery };\n\nexport function Zone({ items }) {\n  return items.map((item, i) => {\n    const Block = blocks[item.__component];\n    return Block ? <Block key={i} {...item} /> : null;\n  });\n}" }]],
      ['links', ['field-types', 'relations', 'first-model']],
    ],
  },
  {
    id: 'hierarchy', category: 'model', doc: 'hierarchy', title: __('Parents and trees'), summary: __('Nested content such as chapters in books or pages in sections.'),
    body: () => [
      ['p', __('In a model\'s **Advanced** tab, choose which models can be its parent. A chapter can sit under a book; a page can sit under another page.')],
      ['list', [__('List the children of a parent with `GET items/chapter?parent=boo_…`.'), __('Under **Moving**, select **Entries can move to another parent** to let editors move entries between parents.'), __('Under **Moving**, select **Entries stay under their parent** (faster for huge trees) to keep entries in place.')]],
      ['links', ['relations', 'components', 'indexes']],
    ],
  },
  {
    id: 'indexes', category: 'model', doc: 'indexes-and-unique-rules', title: __('Filtering, sorting and indexes'), summary: __('Why filters are declared and how to design them.'),
    body: () => [
      ['p', __('Morphic only answers questions it has prepared for. Turning on **Filter by this field** creates an index for that field. Each index is updated on every save. A question with no index is refused with `no_access_path`.')],
      ['h', __('Single-field filters')],
      ['code', [{ label: __('Equal'), lang: 'bash', code: `curl "${root()}find/article/status?eq[status]=published"` }, { label: __('Range'), lang: 'bash', code: `curl "${root()}find/event/startsAt?gte=2026-01-01&lt=2026-02-01"` }]],
      ['h', __('Combined filters')],
      ['p', __('In **Filters & search**, under **Combined filters**, select **Add combined filter**. Enter an index such as `status, -published` to ask "published articles, newest first". Fill the fields from the left: equality on the first ones, then optionally a range on the next.')],
      ['code', [{ label: __('Newest published'), lang: 'bash', code: `curl "${root()}find/article/status_published?eq[status]=published&limit=10"` }]],
      ['list', [__('A `-` before a field sorts it descending.'), __('A condition in the field with the placeholder `Only when, e.g. {"status":["published"]}` makes a partial index: only matching entries are indexed.'), __('List fields index each item, so `find/article/tags?eq[tags]=news` works.')]],
      ['callout', 'info', __('Each index adds a little work to every save. The model screen shows the write cost; up to 64 is allowed.')],
    ],
  },
  {
    id: 'unique-search', category: 'model', doc: 'unique-search', title: __('Unique values and full-text search'), summary: __('No duplicates, lookups by slug, and search.'),
    body: () => [
      ['p', __('Turn on **Filter by this field** first. For a text, number, bool, time, enum, id or media field, turn on **Unique** to refuse duplicates (emails, slugs, SKUs). Unique can apply to the whole site or within the same parent. A unique field is also a direct lookup:')],
      ['code', [{ label: __('By slug'), lang: 'bash', code: `curl "${root()}by/article/slug?slug=hello-world"` }]],
      ['p', __('Mark text or rich text fields **Searchable** to add them to the full-text index:')],
      ['code', [{ label: __('Search'), lang: 'bash', code: `curl "${root()}search/article?q=headless+wordpress&limit=10"` }]],
    ],
  },
  {
    id: 'schema-changes', category: 'model', doc: 'change-or-retire-model', title: __('Changing a model safely'), summary: __('Versions, renames and background rebuilds.'),
    body: () => [
      ['list', [
        __('Every save of a model is a new version. Old versions are kept.'),
        __('**Renaming** a field records a rename step. Entries written before keep working: they are upgraded on read, so the API always returns the new name.'),
        __('A new or changed index is filled in the background. Until it is ready, queries that need it answer `index_building` (retry shortly). The model screen shows **Building…** until the index is ready.'),
        __('Unique rules that find existing duplicates stop with an error that names the model and the unique fields. Fix the duplicate entries, then select **Retry**.'),
      ]],
    ],
  },
  {
    id: 'api-basics', category: 'deliver', doc: 'api-quick-start', title: __('Using the REST API'), summary: __('Authentication, reading, writing and errors.'),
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
      ['list', [__('Lists return `{ items, next, limit }` in pages of 20. Pass `cursor=` with the value of `next` to get the following page. With Morphic Pro the site sets its own page size and callers can send `limit` up to the maximum it allows.'), __('Add `expand=author,cover` to embed related entries and media details.'), __('`reverse=1` gives newest first.')]],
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
    id: 'frontend', category: 'deliver', doc: 'connect-frontend', title: __('Connect a frontend'), summary: __('Next.js, Astro and plain JavaScript examples.'),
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
    id: 'fast-endpoint', category: 'pro', doc: 'fast-endpoint', title: __('The fast endpoint'), summary: __('Pro. Serve public content without loading all of WordPress.'),
    body: () => [
      ['p', __('For models whose read access is `public`, Morphic has a second address that skips themes and plugins. It answers the same GET routes. In our 10,000-article HTTP test, the 20 newest published articles took 3.7 ms on the fast endpoint and 11.8 ms on the REST API.')],
      ['code', [{ label: __('Fast'), lang: 'bash', code: `curl "${(window.MORPHIC && window.MORPHIC.assets ? window.MORPHIC.assets.replace(/morphic\/assets\/$/, 'morphic-pro/') : '')}fast.php/items/article?limit=10"` }]],
      ['list', [__('Routes: `items`, `items/{id}`, `find`, `by`, `edges`, `search` and `lens`.'), __('Read only. Writes go through the REST API.'), __('When WordPress uses a persistent object cache, the fast endpoint keeps repeated reads in it.')]],
    ],
  },
  {
    id: 'webhooks', category: 'deliver', doc: 'webhooks-send-changes', title: __('Webhooks'), summary: __('Get notified on every change, in order, signed.'),
    body: () => [
      ['p', __('Under **Webhooks**, add an address. Every change is posted to it in order, at least once, with the entry\'s full new state. Filter by model and by kind (`put`, `delete`, `restore`, `edge_put`, `edge_delete`).')],
      ['p', __('Enter a **Signing secret**, then verify the signature before trusting a call:')],
      ['code', [
        { label: 'Node', lang: 'js', code: "import crypto from 'node:crypto';\n\nconst expected = 'sha256=' + crypto.createHmac('sha256', process.env.MORPHIC_SECRET).update(rawBody).digest('hex');\nconst received = req.headers['x-morphic-signature'] ?? '';\nif (expected.length !== received.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))) {\n  return res.status(401).end();\n}" },
        { label: 'PHP', lang: 'php', code: "$raw = file_get_contents('php://input');\n$expected = 'sha256=' . hash_hmac('sha256', $raw, getenv('MORPHIC_SECRET'));\nif (!hash_equals($expected, $_SERVER['HTTP_X_MORPHIC_SIGNATURE'] ?? '')) {\n    http_response_code(401);\n    exit;\n}" },
      ]],
      ['p', __('Answer with any 2xx status. Anything else stops delivery at that change, and failed changes are retried later. `X-Morphic-Seq` lets you ignore repeats.')],
    ],
  },
  {
    id: 'openapi', category: 'deliver', doc: 'openapi', title: __('OpenAPI and TypeScript types'), summary: __('Generate clients and types from your models.'),
    body: () => [
      ['p', __('Morphic publishes an OpenAPI 3.1 description of your models at:')],
      ['code', [{ label: 'OpenAPI', lang: 'text', code: root() + 'openapi' }]],
      ['p', __('Use it with any generator, or copy ready-made types from **API & integration** > **TypeScript**.')],
    ],
  },
  {
    id: 'website', category: 'deliver', doc: 'publish-entries-as-pages', title: __('Show content on your website'), summary: __('Pages per entry, blocks, shortcodes and theme templates.'),
    body: () => [
      ['h', __('A page for every entry')],
      ['steps', [__('Only administrators can edit models. Open the model and select the **Advanced** tab.'), __('In the **Website pages** card, turn on the switch.'), __('In **Address**, enter the path, for example `articles`.'), __('In **Page address comes from**, select the field, usually a Slug.')]],
      ['p', __('Entries now open at `/articles/your-slug/` and the list at `/articles/`, inside your theme.')],
      ['h', __('Lists and entries on any page')],
      ['p', __('With Pro, the block editor has **Morphic list** and **Morphic entry** blocks: choose the model, sort and layout in the sidebar.')],
      ['p', __('Anywhere else, use shortcodes:')],
      ['code', [{ label: __('Shortcodes'), lang: 'text', code: '[morphic_list model="article" where="status:published" order="-created" limit="6" layout="cards"]\n\n[morphic_entry model="article" slug="hello-world"]\n\n[morphic_entry model="article" slug="hello-world"]\n  <h2>[morphic_field name="title"]</h2>\n  [morphic_field name="body"]\n[/morphic_entry]' }]],
      ['callout', 'info', __('Filters in `where` and `order` use the filters of the model, so lists stay instant. If a list shows a message about filters, open the field and turn on **Filter by this field**.')],
      ['h', __('Your theme does the layout')],
      ['p', __('Entry pages and lists are shown with your theme\'s own templates, header and footer, exactly like posts. The title, featured image, excerpt and date come from the fields chosen in **Website pages**. The fields ticked under **Shown in the page body** appear in the body; if none are ticked, every other field does.')],
      ['list', [__('**Block themes**: open **Appearance** > **Editor** > **Templates**, add a template for **Single item: Articles** and design it in the block editor.'), __('**Classic themes**: add `single-mx_article.php` or `morphic-article.php` to your theme.')]],
      ['h', __('Full control in PHP')],
      ['p', __('Create `morphic-article.php` (one entry) or `morphic-article-archive.php` (the list) in your theme. Inside, `Morphic\\Pages::current()` is the entry and `morphic_field($entry, \'title\')` reads a field.')],
      ['code', [{ label: 'morphic-article.php', lang: 'php', code: "<?php get_header(); $entry = Morphic\\Pages::current(); ?>\n<article>\n  <h1><?php echo esc_html(morphic_field($entry, 'title')); ?></h1>\n  <?php echo wp_kses_post(morphic_field($entry, 'body')); ?>\n</article>\n<?php get_footer();" }]],
    ],
  },
  {
    id: 'plugins', category: 'deliver', doc: 'plugins', title: __('Use Morphic from your plugin or theme'), summary: __('Define models in code and read and write entries in PHP.'),
    body: () => [
      ['p', __('Other plugins on the same site can use Morphic directly in PHP, with no HTTP calls. Register models in code when Morphic is ready; saving the same definition again does nothing, so it is safe on every request.')],
      ['code', [{ label: __('Define a model'), lang: 'php', code: "add_action('morphic/ready', function () {\n    morphic_define([\n        'type' => 'ticket',\n        'prefix' => 'tkt',\n        'label' => 'Tickets',\n        'fields' => [\n            'subject' => ['kind' => 'text', 'max' => 200, 'required' => true],\n            'status' => ['kind' => 'enum', 'values' => ['open', 'closed'], 'default' => 'open', 'index' => true],\n        ],\n    ]);\n});" }]],
      ['code', [{ label: __('Read and write'), lang: 'php', code: "$ticket = morphic_create('ticket', ['subject' => 'Printer is on fire']);\n$open = morphic_query('ticket', ['status' => 'open'], ['limit' => 20]);\n$ticket = morphic_update($ticket['id'], ['status' => 'closed'], $ticket['rev']);\necho esc_html(morphic_field($ticket, 'subject'));" }]],
      ['list', [__('`Morphic\\Morphic` has the full set: `get`, `many`, `list`, `query`, `by`, `search`, `create`, `update`, `delete`, `restore`, `link`, `unlink`, `related`, `transaction`.'), __('The PHP API does not check permissions; your plugin decides who may do what.'), __('Errors are thrown as `Morphic\\Failure` with a `failure` code such as `conflict` or `invalid`.'), __('Listen to changes with the `morphic/written`, `morphic/deleted` actions.')]],
    ],
  },
  {
    id: 'keys', category: 'access', doc: 'api-keys', title: __('API keys'), summary: __('Let apps read content without a WordPress account.'),
    body: () => [
      ['p', __('Only administrators can create keys. In **Settings** > **API keys**, create a key and send it with each request. Keys can be limited to some models.')],
      ['code', [{ label: 'curl', lang: 'bash', code: 'curl -H "X-Morphic-Key: mk_…" "' + root() + 'items/article"' }, { label: 'JavaScript', lang: 'js', code: "await fetch('" + root() + "items/article', { headers: { 'X-Morphic-Key': process.env.MORPHIC_KEY } });" }]],
      ['p', __('Create as many keys as you need, one per app or site. A key with **Can also create, edit and delete** turned on can write; otherwise it can only read. Keys can be limited to chosen models.')],
    ],
  },
  {
    id: 'drafts', category: 'model', doc: 'save-entries-as-drafts', title: __('Drafts and publishing'), summary: __('Keep entries hidden until they are ready.'),
    body: () => [
      ['p', __('Only administrators can edit models. In a model\'s **Advanced** tab, turn on the switch in the **Drafts & publishing** card. Morphic adds a **Status** field (draft or published) if there is none.')],
      ['list', [__('Visitors, API keys and your website see only published entries.'), __('Editors see everything and get a **Publish** button in the editor.'), __('Pro adds scheduled publishing: set a date and the entry goes live by itself.')]],
    ],
  },
  {
    id: 'transfer', category: 'model', doc: 'export-import-json', title: __('Import and export'), summary: __('Move entries between sites or back them up.'),
    body: () => [
      ['p', __('In a model\'s list, select the **More** icon button. Administrators see **Export as JSON** and **Import from JSON** in that menu; choose one of them. Exports include ids, parents and relations, so links survive the move. Secret fields are never exported.')],
      ['p', __('On import, entries are checked like any save; entries that fail are listed and skipped. Choose to update entries with the same id or to create copies.')],
    ],
  },
  {
    id: 'import-wordpress', category: 'start', doc: 'import-from-wordpress', title: __('Import from WordPress and ACF'), summary: __('Turn custom post types and their ACF fields into Morphic models.'),
    body: () => [
      ['p', __('Only administrators can import. Open **Import from WordPress** in the sidebar. Morphic lists each custom post type that has posts or ACF fields, with its post count and ACF fields. Select **Import** on a row. In **Model name**, enter a name, then select **Start import**.')],
      ['list', [__('Text, numbers, dates, true/false, selects, checkboxes, colours, links, images, galleries and files become matching Morphic fields.'), __('Repeaters become lists of objects with the same fields; flexible content becomes a dynamic zone with one component per layout.'), __('Relationships, post objects, users and terms become WordPress links. Links to things that were deleted are left empty instead of failing the post.'), __('Title, slug, excerpt, content, featured image, author and status come along. Drafts stay drafts.'), __('Option, true/false, number and date fields get filters, so they can be filtered and sorted at once.')]],
      ['p', __('The import runs in the background.')],
      ['callout', 'info', __('When the import ends, Morphic times the same question on your own content (for example the 20 newest entries with one genre) in WordPress and in Morphic and shows the difference.')],
    ],
  },
  {
    id: 'settings-pages', category: 'model', doc: 'settings-model', title: __('Settings pages'), summary: __('One-entry models for site settings, contact details or a footer.'),
    body: () => [
      ['p', __('Only administrators can edit models. In a model\'s **Advanced** tab, find the **WordPress** card and turn on the switch for **Settings page**. The model then holds exactly one entry and shows under **Settings pages** in the sidebar instead of as a list.')],
      ['code', [
        { label: 'PHP', lang: 'php', code: `<?php echo esc_html(morphic_setting('site_settings', 'phone')); ?>` },
        { label: 'REST', lang: 'bash', code: `curl "${root()}single/site_settings"` },
      ]],
      ['p', __('With **Settings page** on, select the checkbox **Answer get_field(…, "option") from this page**. Then `get_field(…, "option")` reads the values of this entry.')],
    ],
  },
  {
    id: 'attach', category: 'model', doc: 'attach-fields-to-wordpress', title: __('Fields on posts, pages, users and terms'), summary: __('Add Morphic fields to existing WordPress content.'),
    body: () => [
      ['p', __('In a model\'s **Advanced** tab, in the **WordPress** card, use **Add these fields to WordPress content** to choose posts, pages, a custom post type, users or a taxonomy. The fields appear in a box on the WordPress edit screen and are saved with the post.')],
      ['list', [__('Values are stored in Morphic.'), __('Deleting the post moves its fields to the Bin.'), __('With Morphic Pro licensed and the ACF plugin not active, get_field() reads these values.')]],
    ],
  },
  {
    id: 'bridge', category: 'deliver', doc: 'bridge', title: __('Work with SEO plugins, menus, search and get_field()'), summary: __('Show Morphic entries to the rest of WordPress.'),
    body: () => [
      ['p', __('In a model\'s **Advanced** tab, in the **WordPress** card, turn on **Show in WordPress**. Each published entry then gets a lightweight mirror post, so SEO plugins, sitemaps, menus and the site search see it. Unpublishing or deleting an entry removes its mirror.')],
      ['list', [__('get_post_meta() on a mirror post answers from Morphic.'), __('Links to a mirror post open the entry\'s own page.'), __('With Morphic Pro licensed and the ACF plugin not active, get_field(), the_field(), have_rows() and the_row() read Morphic values, so ACF themes keep working.')]],
      ['code', [
        { label: 'WP_Query', lang: 'php', code: `$q = new WP_Query(['post_type' => 'mx_book', 'morphic' => ['type' => 'book', 'where' => ['genre' => 'science'], 'limit' => 20]]);` },
      ]],
      ['callout', 'info', __('A WP_Query with a morphic argument is answered by Morphic instead of a meta query.')],
    ],
  },
  {
    id: 'translations', category: 'model', doc: 'translate-entries', title: __('Translations'), summary: __('Content in more than one language.'),
    body: () => [
      ['p', __('Add languages in **Settings** > **Languages**; the first one is the default. Then, for a text, richtext, list, json, object, component, dynamic or media field that is not secret, turn on **Translatable** in the field settings. The editor shows a language switcher; empty translations fall back to the default language.')],
      ['p', __('On your website, Morphic follows Polylang or WPML when one is active, or ?lang= in the address.')],
    ],
  },
  {
    id: 'collaboration', category: 'pro', doc: 'collaboration', title: __('Comments and assignments'), summary: __('Discuss entries and hand work to someone.'),
    body: () => [
      ['p', __('With Pro, every entry has a **Discussion** panel under the editor. Write comments, mention people with @username, and resolve threads when they are done.')],
      ['p', __('Assign the entry to an editor with an optional due date. Everyone sees their own work in **Assigned to me** on the home page, ordered by due date, earliest first, with items that have no due date last.')],
    ],
  },
  {
    id: 'history', category: 'trouble', doc: 'settings-general', title: __('History and database size'), summary: __('How many versions are kept, and for how long.'),
    body: () => [
      ['p', __('Changes are kept to feed webhooks and to restore earlier versions. In **Settings** > **History**, choose how many versions of each entry to keep and for how many days, for the whole site, for each model and for each field, or turn history off. A field can also be left out of history. Morphic keeps up to 3 versions for up to 7 days; Pro has no limit.')],
      ['p', __('Changes not yet delivered to a webhook are always kept. **Clear history** next to a model removes its earlier versions at once.')],
    ],
  },
  {
    id: 'approval', category: 'pro', doc: 'approval', title: __('Approval workflow'), summary: __('Pro. Writers ask for a review; publishers approve.'),
    body: () => [
      ['p', __('Open a model, then **Workflow**, and turn on **Approval before publishing**. Choose the roles that may publish; administrators always can. The model needs **Drafts & publishing**.')],
      ['list', [__('Other roles save drafts and select **Request review** under the editor, with an optional note.'), __('Publishers get an email and see the entry in **Waiting for your review** on the home page.'), __('**Approve and publish** makes it live; **Request changes** sends the note back to the writer.'), __('Only publishers can change an entry once it is live.')]],
    ],
  },
  {
    id: 'translation-workflow', category: 'pro', doc: 'translation-workflow', title: __('Translation workflow'), summary: __('Pro. Missing and outdated translations, side by side, XLIFF.'),
    body: () => [
      ['p', __('Every entry with translatable fields gets a **Translations** panel: each language shows as up to date, outdated (the original changed after it was translated) or missing.')],
      ['list', [__('**Translate** opens the original and the translation next to each other.')]],
      ['steps', [__('In **Settings → Translations**, select the **Model** and the **Language**.'), __('Optional: Clear **Only texts that are missing or outdated** to export every text.'), __('Select **Download XLIFF**.'), __('Give the file to a translator or a translation tool.'), __('Upload the translated file under **Import a translated file**.'), __('Select **Import translations**.')]],
    ],
  },
  {
    id: 'key-permissions', category: 'pro', doc: 'key-permissions', title: __('API key permissions and rate limits'), summary: __('Pro. Limit what each key sees and how often it asks.'),
    body: () => [
      ['p', __('In **Settings → Key permissions**, select the fields each key may see per model and set a number of requests a minute. Over the limit, the API answers HTTP 429 with the seconds to wait.')],
    ],
  },
  {
    id: 'webhook-log', category: 'pro', doc: 'webhook-log', title: __('Webhook delivery log'), summary: __('Pro. See every delivery and replay failed ones.'),
    body: () => [
      ['p', __('**Settings → Webhook log** lists the newest 50 deliveries, newest first, with the address, the change and the answer. Select **Failed only** to find problems, and select **Replay** to send the same signed body again; replays are marked with the `X-Morphic-Replay` header.')],
    ],
  },
  {
    id: 'model-sync', category: 'pro', doc: 'model-sync', title: __('Model sync between sites'), summary: __('Pro. Copy models from staging to live.'),
    body: () => [
      ['steps', [__('On the other site, create an application password in **Users → Profile**.'), __('Here, open **Settings → Model sync**.'), __('Enter the address of the other site in **Other site**.'), __('Enter the **Username**.'), __('Enter the **Application password**.'), __('Select **Compare models**.'), __('Select the new and changed models.'), __('Select **Copy chosen models here**. Each becomes a new version; entries are upgraded when read and nothing is deleted.')]],
      ['callout', 'info', __('Only models are copied, not content. Both sites need Morphic Pro.')],
    ],
  },
  {
    id: 'scheduled-exports', category: 'pro', doc: 'scheduled-exports', title: __('Scheduled exports'), summary: __('Pro. A CSV or JSON of any model by email.'),
    body: () => [
      ['p', __('In **Settings → Scheduled exports**, add a model, a format, daily or weekly, and an email address. The export is attached to the email. Select **Send now** to send one straight away. It uses your site\'s mail settings, so make sure WordPress can send email.')],
    ],
  },
  {
    id: 'bulk-templates', category: 'pro', doc: 'bulk-templates', title: __('Bulk edit and templates'), summary: __('Pro. Change many entries at once; start from more models.'),
    body: () => [
      ['list', [__('Select entries in a list and select **Edit field** to set one field on all of them; it runs in batches of 100.'), __('Under **Models**, Pro adds templates for real estate, recipes, jobs, courses, team, FAQ, testimonials, portfolio and documentation.')]],
    ],
  },
  {
    id: 'access', category: 'access', doc: 'roles-and-permissions', title: __('Roles and permissions'), summary: __('Who can read, create, update and delete each model.'),
    body: () => [
      ['p', __('Each model has an **Access** tab with four lists: **See entries**, **Create**, **Edit** and **Delete**. A list holds any of:')],
      ['list', [__('`public`: anyone, no login.'), __('`authenticated`: any logged-in user.'), __('`role:editor`: users with that role.'), __('A capability such as `edit_posts`.')]],
      ['p', __('Administrators can always do everything. A fifth list, **See hidden fields** (Pro), reveals hidden and sealed fields to the people listed; without Pro it is shown locked.')],
      ['callout', 'warning', __('An empty list means nobody except administrators. Morphic never treats "not set" as "everyone".')],
    ],
  },
  {
    id: 'secrets', category: 'access', doc: 'sealed-and-hashed-fields', title: __('Passwords and secrets'), summary: __('Hashed and sealed fields.'),
    body: () => [
      ['list', [__('Fields with **Secret** set to **Hashed** cannot be read back. Your app checks a value with `POST items/{type}/{id}/verify` and gets `{ "match": true }`.'), __('**Sealed** fields (Pro) are encrypted. People with full access read the plain value; everyone else sees `<redacted>`.'), __('Secrets are redacted in history.')]],
    ],
  },
  {
    id: 'pro-overview', category: 'pro', doc: 'pro-overview', title: __('Morphic Pro features and licence'), summary: __('Features for larger sites and complex apps, and how licensing works.'),
    body: () => [
      ['p', __('Pro adds these tools:')],
      ['list', [__('**Views**: pre-joined lists with fields copied from related entries, plus live counts and sums, read in one lookup.'), __('**Field-level access**: hidden fields and sealed (encrypted) values shown only to people with full access.'), __('**Revisions & activity log**: restore any earlier version, see every change across the site in the **Activity log**, export to CSV.'), __('**Key-value store**: sessions, flags and high-traffic counters with expiry.'), __('**Batch writes**: up to 100 changes at a time.'), __('**Facets**: filter sidebars with a count for every value and price ranges.')]],
      ['h', __('Licensing')],
      ['p', __('Pro is licensed per site. After installing the Morphic Pro plugin, open **Settings → Licence**, enter your key or connect your store account, and choose a licence. The site is activated on that licence; deactivate it here to move it to another site. The licence is checked daily; if the store cannot be reached, Pro keeps working through a grace period. After the paid period ends, Pro keeps working for 14 days, then the site drops to the free plugin, and no content or settings are deleted.')],
    ],
  },
  {
    id: 'views', category: 'pro', doc: 'views', title: __('Views: live joins, counts and sums'), summary: __('Pro. Precomputed lists for screens and APIs.'),
    body: () => [
      ['p', __('A view answers a known question in one lookup: "an author\'s live articles, newest first, with the author name and category title, plus how many there are and their total price". Morphic updates the view when an entry is saved. Views that show data from related entries are refreshed in the background.')],
      ['list', [__('**Group by**: up to four fields or relations, such as `author`.'), __('**Sort**: up to four fields, `-` for descending.'), __('**Only include when**: conditions such as status published.'), __('**Columns**: own fields or one hop away: `author.name`, `parent.title`.'), __('**Count and sum**: totals kept per group.')]],
      ['code', [{ label: __('Read'), lang: 'bash', code: `curl "${root()}lens/article/by_author?key[]=aut_…&limit=20"` }, { label: __('Count'), lang: 'bash', code: `curl "${root()}lens/article/by_author/count?key[]=aut_…"` }]],
    ],
  },
  {
    id: 'facets', category: 'pro', doc: 'facets', title: __('Facets: filter sidebars with counts'), summary: __('Pro. Colour, size, brand and price filters with a count next to every value.'),
    body: () => [
      ['p', __('Facets answer the question a shop sidebar asks: "of the entries that match what I picked, how many have each colour, size and brand, and what is their lowest and highest price?" Morphic updates the counts on every entry save, and a remembered answer stops being used after the next save in that model.')],
      ['list', [__('**Filter by**: options, text, numbers, yes/no, lists such as colours or sizes, and relations such as brand.'), __('**Ranges**: number or date fields such as price. Each answer has the lowest and highest value of what matches.'), __('**Keep counts per**: usually the category. Category pages, alone or with one more filter, then read stored counters instead of counting entries.'), __('**Only include when**: conditions such as category is shoes. Models with drafts only count published entries.')]],
      ['h', __('How picks combine')],
      ['list', [__('Several values of one field mean any of them: red or blue.'), __('Different fields must all match: (red or blue) and size M and brand Zara.'), __('Every count, the lowest and highest price and the total come from the entries that match all picks together. Once red is picked, the colour list shows how many products match red.')]],
      ['code', [{ label: 'REST', lang: 'bash', code: `curl "${root()}facets/product?filter[colour]=red,blue&filter[size]=M&min[price]=10&max[price]=50&sort=price&limit=24&offset=0"` }, { label: 'PHP', lang: 'php', code: "$result = morphic_facets('product', ['colour' => ['red', 'blue'], 'size' => ['M']], ['min' => ['price' => 10], 'max' => ['price' => 50], 'sort' => 'price', 'limit' => 24]);" }]],
      ['p', __('The answer has `total` (all matches), `items` (one page, sorted by `created`, `updated` or a range field, `-` for descending), `facets` (each value with its `count`, plus `label` for relations) and `ranges` (`min` and `max` per range field).')],
      ['p', __('Pages that only list entries, such as home page rows, similar products or sitemaps, can skip the counting with `counts=0`, `ranges=0` and `total=0` (in PHP: `\'counts\' => false`, `\'ranges\' => false`, `\'total\' => false`).')],
      ['h', __('Sums, averages and groups')],
      ['p', __('Add `stats` with one or more range fields to get `count`, `sum`, `min`, `max` and `avg` of what matches. Add `group` with a filter field to get the same numbers for each value of that field, for example the average price per brand.')],
      ['code', [{ label: 'REST', lang: 'bash', code: `curl "${root()}facets/product?filter[category]=shoes&stats=price&group=brand&counts=0&limit=1"` }, { label: 'PHP', lang: 'php', code: "$report = morphic_facets('product', ['category' => ['shoes']], ['stats' => ['price'], 'group' => 'brand', 'counts' => false, 'limit' => 1]);\nforeach ($report['groups'] as $brand) {\n    echo $brand['label'] . ': ' . $brand['stats']['price']['avg'];\n}" }]],
      ['h', __('Speed and settings')],
      ['list', [__('Prices and dates are kept in bands, so a price range only checks the entries at its two edges.'), __('Only answers that took at least the milliseconds set in **Only remember answers that took at least** are stored. A stored answer is removed on the next save of that model, and unused answers are deleted after the hours set in **Keep remembered results for**.'), __('Every setting has a safe default. **Settings → Facets** explains each one and what changing it does.')]],
      ['h', __('Export for analysis')],
      ['p', __('With Pro, admins can download any model as Parquet from the **More** menu of its list, with **Export as Parquet**, or have it emailed on a schedule under **Settings → Scheduled exports**.')],
    ],
  },
  {
    id: 'kv', category: 'pro', doc: 'kv', title: __('Key-value store and counters'), summary: __('Pro. Small values by key, with expiry.'),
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
    id: 'audit', category: 'pro', doc: 'audit', title: __('History, compare and the activity log'), summary: __('Pro. Compare and restore earlier versions and review every change.'),
    body: () => [
      ['list', [__('In an entry, the **History** panel lists every change. **Compare** shows an earlier revision next to the current one, field by field; **Restore** makes it the newest revision, and earlier values are kept as a revision.'), __('The **Activity log** lists every change on the site with who, when and which fields. Filter by model or kind, then select **Export CSV**.')]],
    ],
  },
  {
    id: 'errors', category: 'trouble', doc: 'errors-reference', title: __('Error codes'), summary: __('What each error means and what to do.'),
    body: () => [
      ['table', [__('Code'), 'HTTP', __('Meaning'), __('What to do')], [
        ['not_found', '404', __('%s not found'), __('Check the id')],
        ['conflict', '409', __('Someone saved first'), __('Select **Load latest**, then save again')],
        ['invalid', '422', __('A field failed validation; field and reason say which'), __('Fix the value')],
        ['forbidden', '403', __('Your role may not do this'), __('Check the model\'s Access tab or log in')],
        ['index_building', '503', __('An index or view is being built'), __('Retry in a moment')],
        ['unavailable', '503', __('The database or a server could not answer'), __('Retry; check the message')],
      ]],
      ['p', __('Errors always look like `{ "error": { "code", "message", "retry" } }`. The `field` and `reason` keys appear when the code sets them. `retry: true` means trying again can succeed.')],
    ],
  },
  {
    id: 'performance', category: 'trouble', doc: 'performance', title: __('Performance and limits'), summary: __('Caching, the fast endpoint and limits.'),
    body: () => [
      ['list', [__('Install a persistent object cache. When WordPress uses one, Morphic keeps its model registry in it.'), __('With Pro, use the fast endpoint for public content.'), __('Pages hold up to 500 entries; use the `next` cursor to continue.'), __('An entry holds up to 256 KB of data; use media for files.')]],
    ],
  },
  {
    id: 'install-and-activate', category: 'start', doc: 'install-and-activate', title: __('Install and activate Morphic'), summary: __('Requirements, activation and the task that runs every minute.'),
    body: () => [
      ['list', [
        __('Morphic needs PHP 8.0 or newer. On an older version, Morphic stays paused and shows a notice.'),
        __('After activation, open **Morphic** in the admin menu to reach the app.'),
        __('Morphic schedules the `morphic_tick` task every minute. Deactivating Morphic removes it.'),
      ]],
      ['links', ['first-model', 'tour-admin-screen']],
    ],
  },
  {
    id: 'tour-admin-screen', category: 'start', doc: 'tour-admin-screen', title: __('Tour the admin screen'), summary: __('The sidebar, the top bar and the theme.'),
    body: () => [
      ['list', [
        __('The sidebar lists **Home**, **Models**, **API & integration**, **Settings**, **Import from WordPress** and **Help & docs**.'),
        __('**Toggle sidebar** in the top bar hides or shows the sidebar.'),
        __('In **Settings** > **Appearance**, **Theme** switches between **Light**, **Dark** and **Match system**.'),
      ]],
      ['links', ['first-model', 'api-overview']],
    ],
  },
  {
    id: 'create-model', category: 'model', doc: 'create-model', title: __('Create a model'), summary: __('Name, API name and id prefix for a new model.'),
    body: () => [
      ['list', [
        __('Open **Models**, select the plus button next to it, and enter a **Name**, such as `Articles`. Morphic fills in the **API name**, such as `article`.'),
        __('**API name** is used in API addresses. Use lowercase letters, digits and underscores, start with a letter, and use up to 64 characters.'),
        __('**Id prefix** is three lowercase letters, such as `art`.'),
      ]],
      ['links', ['first-model', 'schema-changes']],
    ],
  },
  {
    id: 'add-fields', category: 'model', doc: 'add-fields', title: __('Add fields to a model'), summary: __('Add a field, set its options and save the model as a new version.'),
    body: () => [
      ['list', [
        __('Open **Models**, select the model and select the **Fields** tab.'),
        __('Select **Add field**, choose a type and enter an **API name**. Start it with a lowercase letter and use only letters and digits.'),
        __('Turn on **Required**, **Use as title**, **Filter by this field** or **Searchable** for the options you need.'),
        __('Select **Save changes**. Morphic saves the model as a new version.'),
      ]],
      ['links', ['field-types', 'indexes']],
    ],
  },
  {
    id: 'bin-and-bulk-entries', category: 'start', doc: 'bin-and-bulk-entries', title: __('Move entries to the bin and restore them'), summary: __('Delete safely, restore from the Bin and erase for good.'),
    body: () => [
      ['list', [
        __('Select the checkbox of each entry, then select **Delete** in the bar. The entries move to the **Bin**; nothing is erased.'),
        __('Open the **Bin** tab, open an entry and select **Restore**.'),
        __('Only administrators can select **Erase forever** on an entry in the **Bin**.'),
      ]],
      ['links', ['first-entries', 'relations']],
    ],
  },
  {
    id: 'show-entry-list', category: 'deliver', doc: 'show-entry-list', title: __('Show a list of entries on a page'), summary: __('The list shortcode with its layout, limit, order and where options.'),
    body: () => [
      ['list', [
        __('Add a **Shortcode** block and enter `[morphic_list model="book"]`.'),
        __('`layout="table"` shows a table, `layout="list"` a plain list, and any other value or no value shows cards.'),
        __('`limit` takes 1 to 100 entries. `order` takes a field name, with a minus sign for descending. `where` takes `field:value` conditions.'),
      ]],
      ['links', ['website', 'indexes']],
    ],
  },
  {
    id: 'shortcode-reference', category: 'deliver', doc: 'shortcode-reference', title: __('Shortcodes and block bindings'), summary: __('The list, entry and field shortcodes and what they show.'),
    body: () => [
      ['list', [
        __('`[morphic_list]` shows a list of entries. `[morphic_entry]` wraps content with one entry in context, and `[morphic_field]` shows one of its values.'),
        __('`[morphic_field]` shows nothing when there is no entry, and empty values show nothing.'),
        __('A visitor who is not an administrator sees no output when a list or lookup fails.'),
      ]],
      ['links', ['show-entry-list', 'website']],
    ],
  },
  {
    id: 'api-overview', category: 'deliver', doc: 'api-overview', title: __('REST API overview'), summary: __('Who can read and write, lists, caching and error fields.'),
    body: () => [
      ['list', [
        __('A model with `public` read access can be read without a login. Writes need an administrator or an API key with write access.'),
        __('An anonymous write is refused with `403` and the message `you may not create <model>`.'),
        __('A list returns `items` and `next`. Send `next` back as the cursor to get the next page; `next` is `null` on the last page.'),
      ]],
      ['links', ['api-basics', 'errors']],
    ],
  },
  {
    id: 'hooks-and-filters-reference', category: 'deliver', doc: 'hooks-and-filters-reference', title: __('Hooks and filters for developers'), summary: __('The filters that decide who sees full values and how webhooks are signed.'),
    body: () => [
      ['list', [
        __('The `morphic/can_full` filter decides whether a reader without an administrator role gets full access to an entry.'),
        __('The `morphic/unseal` filter provides the plain value of a sealed field for readers with full access.'),
        __('A webhook with a secret gets an `X-Morphic-Signature` header: `sha256=` and an HMAC of the body.'),
      ]],
      ['links', ['webhooks', 'plugins']],
    ],
  },
  {
    id: 'permissions-by-screen', category: 'access', doc: 'permissions-by-screen', title: __('Who can use each screen'), summary: __('What administrators and other logged-in users can open.'),
    body: () => [
      ['list', [
        __('Only administrators can open **Settings**, change models and import from WordPress. Other users see a message instead.'),
        __('In the **Access** tab of a model, **Public website**, **Members only** and **Private** set who can see and manage entries.'),
      ]],
      ['links', ['access', 'access-rules-by-model']],
    ],
  },
  {
    id: 'access-rules-by-model', category: 'access', doc: 'access-rules-by-model', title: __('Set who can read and change a model'), summary: __('The access rows in the Access tab of a model.'),
    body: () => [
      ['list', [
        __('Each model has an **Access** tab with rows for reading, creating, editing and deleting entries.'),
        __('Each row holds `public`, `authenticated`, `role:editor` or a capability such as `edit_posts`.'),
        __('A row that is empty means **Only administrators.**'),
      ]],
      ['links', ['access', 'permissions-by-screen']],
    ],
  },
  {
    id: 'settings-languages', category: 'model', doc: 'settings-languages', title: __('Set the site languages'), summary: __('Add or change the languages of your content.'),
    body: () => [
      ['list', [
        __('Open **Settings** and select the **Languages** tab.'),
        __('Select **Add language**, enter a code and an optional name, then select **Save languages**.'),
        __('Morphic accepts at most 100 languages.'),
      ]],
      ['links', ['translations', 'translation-workflow']],
    ],
  },
  {
    id: 'settings-api-keys', category: 'access', doc: 'settings-api-keys', title: __('Manage API keys in Settings'), summary: __('The keys list, creating a key and deleting one.'),
    body: () => [
      ['list', [
        __('In **Settings** > **API keys**, select **New API key**, enter a **Name** and tick the models the key may use.'),
        __('Turn on **Can also create, edit and delete** to allow writes. The **Can** column shows **Read & write** or **Read only**.'),
        __('Select **Create key** to save. To revoke a key, select the trash icon in its row and then **Delete key**.'),
      ]],
      ['links', ['keys', 'key-permissions']],
    ],
  },
  {
    id: 'settings-webhooks', category: 'deliver', doc: 'settings-webhooks', title: __('Set up webhooks in Settings'), summary: __('Address, delivery rules and the delivery status.'),
    body: () => [
      ['list', [
        __('In **Settings** > **Webhooks**, enter the **Address** and select **Save webhooks**.'),
        __('A request times out after 5 seconds. A status from 200 to 299 counts as delivered; any other answer shows **Delivery paused**.'),
      ]],
      ['links', ['webhooks', 'webhook-log']],
    ],
  },
  {
    id: 'settings-appearance', category: 'start', doc: 'settings-appearance', title: __('Change the theme and sidebar'), summary: __('Light, dark or match the system, and the sidebar state.'),
    body: () => [
      ['list', [
        __('In **Settings** > **Appearance**, **Theme** offers **Light**, **Dark** and **Match system**.'),
        __('**Sidebar** offers **Expanded** and **Collapsed**. The sidebar choice is saved in this browser only.'),
      ]],
      ['links', ['welcome', 'change-admin-language']],
    ],
  },
  {
    id: 'change-admin-language', category: 'start', doc: 'change-admin-language', title: __('Change the admin language'), summary: __('Choose the interface language for your own user.'),
    body: () => [
      ['list', [
        __('Open **Settings**, find **Interface language** and choose a language in **Language**.'),
        __('Select **Site default** to use the language of the site again.'),
        __('The choice is saved for your user only.'),
      ]],
      ['links', ['translations', 'settings-languages']],
    ],
  },
  {
    id: 'plugin-paused-php', category: 'trouble', doc: 'plugin-paused-php', title: __('Morphic is paused because of PHP'), summary: __('What the notice means and how to fix it.'),
    body: () => [
      ['list', [
        __('Morphic needs PHP 8.0 or newer. The notice shows the PHP version the site runs.'),
        __('Ask your host to switch to PHP 8.0 or newer, then reload the admin screen.'),
      ]],
      ['links', ['install-and-activate', 'errors']],
    ],
  },
  {
    id: 'api-returns-403', category: 'trouble', doc: 'api-returns-403', title: __('Fix 403 errors from the API'), summary: __('What the message means and how to fix the request.'),
    body: () => [
      ['list', [
        __('`you may not read <type>` or `you may not create <type>` means the access rules of the model do not allow the caller. Check the **Access** tab of the model.'),
        __('A key that shows **Read only** cannot create, update or delete. Use a key that shows **Read & write**.'),
        __('Keys start with `mk_`. Send the key in the `X-Morphic-Key` header or as `Bearer mk_` in the `Authorization` header; any other value counts as no key.'),
      ]],
      ['links', ['access', 'keys']],
    ],
  },
  {
    id: 'webhook-delivery-paused', category: 'trouble', doc: 'webhook-delivery-paused', title: __('Webhook changes are not arriving'), summary: __('What Delivery paused means and how to fix the address.'),
    body: () => [
      ['list', [
        __('**Delivery paused** means the address did not answer with a status from 200 to 299, or did not answer at all.'),
        __('Fix the endpoint so it accepts a `POST` with a JSON body and answers with a 2xx status.'),
        __('In **Settings** > **Webhooks**, enter the new **Address** and select **Save webhooks**.'),
      ]],
      ['links', ['webhooks', 'webhook-log']],
    ],
  },
  {
    id: 'list-no-filter-error', category: 'trouble', doc: 'list-no-filter-error', title: __('A list shows a no filter message'), summary: __('Turn on the filter that the message names.'),
    body: () => [
      ['list', [
        __('Administrators see `No filter of <model> matches this list. Turn on "Filter by this field" for: <fields>` in place of the list. Visitors see an empty list.'),
        __('Open the model, open the field named after **for:**, turn on **Filter by this field** and select **Save changes**.'),
      ]],
      ['links', ['show-entry-list', 'index-building-or-failed']],
    ],
  },
  {
    id: 'index-building-or-failed', category: 'trouble', doc: 'index-building-or-failed', title: __('Index building or failed'), summary: __('The Building, Failed and Background work states.'),
    body: () => [
      ['list', [
        __('**Getting this ready** with **Try again** means an index is still being built. Reads that need it answer `index_building` with HTTP 503.'),
        __('In **Filters & search**, **Building…** shows while an index fills in. **Failed** shows the error text with a **Retry** button.'),
        __('**Settings** > **General** lists **Background work**. It shows **Idle** when every build has finished.'),
      ]],
      ['links', ['indexes', 'schema-changes']],
    ],
  },
  {
    id: 'fields-not-saved', category: 'trouble', doc: 'fields-not-saved', title: __('Fields are not saved'), summary: __('What the notice names and how to fix the field.'),
    body: () => [
      ['list', [
        __('A required field that is empty stops the save. The notice names the field, then the reason after a colon, such as `title: required`.'),
        __('Fill in the named field and save again.'),
      ]],
      ['links', ['attach', 'secrets']],
    ],
  },
  {
    id: 'email-field-blank', category: 'trouble', doc: 'email-field-blank', title: __('An email field saves empty'), summary: __('WordPress rejects some addresses, which then save as empty.'),
    body: () => [
      ['list', [
        __('Morphic cleans an email address with `sanitize_email()` when it saves. An address that WordPress rejects is stored as an empty value.'),
        __('Enter the whole address, such as `name@example.com`, and save with the button on the WordPress edit screen.'),
      ]],
      ['links', ['attach', 'fields-not-saved']],
    ],
  },
  {
    id: 'import-posts-failed', category: 'trouble', doc: 'import-posts-failed', title: __('Some posts could not be imported'), summary: __('Where to see the failed posts and the reasons.'),
    body: () => [
      ['list', [
        __('The import line reads **N post could not be imported**, or **N posts could not be imported**. Select it to see each failed post ID and its reason.'),
        __('Use a **Model name** that starts with a letter and uses only a-z, 0-9 and _, and is not used by another model.'),
      ]],
      ['links', ['import-wordpress', 'create-model']],
    ],
  },
  {
    id: 'retire-blocked', category: 'trouble', doc: 'retire-blocked', title: __('Retiring a model is blocked'), summary: __('Delete the relations that still point at the model first.'),
    body: () => [
      ['list', [
        __('Open the model that the error names, select **Fields**, select the relation row and select **Delete relation**.'),
        __('Select **Save changes**. Then open the model you want to retire, select **Advanced** and select **Retire**.'),
      ]],
      ['links', ['schema-changes', 'relations']],
    ],
  },
  {
    id: 'default-language-rejected', category: 'trouble', doc: 'default-language-rejected', title: __('A translation for the default language is rejected'), summary: __('Edit the default language in the normal fields.'),
    body: () => [
      ['list', [
        __('`en is not one of the site languages` means the code is the default language. Its text lives in the normal fields of the entry.'),
        __('Only **Translatable** fields can have text for another language. Other fields fail with `is not translatable`.'),
        __('To add a language, open **Settings** > **Languages**, then pick it in the language switch of the entry.'),
      ]],
      ['links', ['translations', 'settings-languages']],
    ],
  },
  {
    id: 'languages-reset', category: 'trouble', doc: 'languages-reset', title: __('Add the site languages again'), summary: __('Rebuild the list when only one language is left.'),
    body: () => [
      ['list', [
        __('In **Settings** > **Languages**, select **Add language** for each language, and enter a code such as `fr` and an optional name such as `Français`.'),
        __('Select **Save languages**. Morphic shows **Languages saved** when the list is stored.'),
        __('Morphic accepts at most 100 languages.'),
      ]],
      ['links', ['settings-languages', 'translations']],
    ],
  },
  {
    id: 'glossary', category: 'start', doc: 'glossary', title: __('Glossary'), summary: __('Words that Morphic uses in the admin and the docs.'),
    body: () => [
      ['list', [
        __('**Bin**: the tab that lists deleted entries. Each entry in it shows the badge **In the bin**.'),
        __('**API key**: a key that an app or site uses to read your content. Create one for each app or site.'),
        __('**Background work**: the index builds that Morphic runs in the background. **Settings** > **General** shows them.'),
      ]],
      ['links', ['tour-admin-screen', 'api-overview']],
    ],
  },
];

export function guide(id) {
  return GUIDES.find((g) => g.id === id) || null;
}

export { site };
