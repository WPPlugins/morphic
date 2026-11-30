import { h, fill } from './app/core.js';
import { groupEditor } from './app/fields.js';

const theme = window.matchMedia('(prefers-color-scheme: dark)').matches && document.body.classList.contains('admin-color-modern') ? 'dark' : 'light';
document.documentElement.dataset.mxTheme = document.documentElement.dataset.mxTheme || theme;

document.querySelectorAll('.morphic-attach').forEach((box) => {
  const model = JSON.parse(box.dataset.model || '{}');
  const entry = JSON.parse(box.dataset.entry || 'null');
  const hidden = box.parentElement.querySelector('input[name="morphic_attach[' + box.dataset.type + ']"]');
  const fields = Object.assign({}, model.fields || {});
  delete fields.wpId;
  const editor = groupEditor(fields, entry ? entry.data : {}, !entry);
  const sync = () => {
    try { hidden.value = JSON.stringify(editor.get()); } catch (e) { hidden.value = hidden.value; }
  };
  box.classList.add('mx-root', 'mx-embed');
  fill(box, editor.el);
  box.addEventListener('input', sync);
  box.addEventListener('change', sync);
  box.addEventListener('click', () => setTimeout(sync, 0));
  const form = box.closest('form');
  if (form) form.addEventListener('submit', sync);
  if (window.wp && wp.data && wp.data.subscribe) {
    let saving = false;
    wp.data.subscribe(() => {
      const editorStore = wp.data.select('core/editor');
      if (!editorStore) return;
      const now = editorStore.isSavingPost && editorStore.isSavingPost();
      if (now && !saving) sync();
      saving = now;
    });
  }
  sync();
});
