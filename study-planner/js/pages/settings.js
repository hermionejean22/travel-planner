// pages/settings.js — manage custom importance/priority categories.
import {
  getImportanceCategories,
  addImportanceCategory,
  updateImportanceCategory,
  removeImportanceCategory,
} from '../store.js';
import { el } from '../utils.js';

function CategoryRow(cat) {
  const nameInput = el('input', {
    type: 'text',
    class: 'cat-row__name',
    value: cat.name,
    'aria-label': 'Category name',
  });
  nameInput.addEventListener('change', () => {
    const name = nameInput.value.trim();
    if (name) updateImportanceCategory(cat.id, { name });
  });

  const colorInput = el('input', {
    type: 'color',
    class: 'cat-row__color',
    value: cat.color,
    'aria-label': 'Category colour',
  });
  colorInput.addEventListener('change', () =>
    updateImportanceCategory(cat.id, { color: colorInput.value })
  );

  const preview = el(
    'span',
    {
      class: 'cat-row__preview',
      style: { background: cat.color, color: '#fff' },
    },
    cat.name
  );

  return el('div', { class: 'cat-row' }, [
    preview,
    nameInput,
    colorInput,
    el(
      'button',
      {
        class: 'btn btn--danger',
        onClick: () => {
          if (confirm(`Delete category "${cat.name}"?`)) {
            removeImportanceCategory(cat.id);
          }
        },
      },
      'Delete'
    ),
  ]);
}

function AddCategoryForm() {
  const nameInput = el('input', {
    type: 'text',
    class: 'cat-add__name',
    placeholder: 'New category name…',
    'aria-label': 'New category name',
  });
  const colorInput = el('input', {
    type: 'color',
    class: 'cat-add__color',
    value: '#3949ab',
    'aria-label': 'New category colour',
  });

  function submit() {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    addImportanceCategory(name, colorInput.value);
  }
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  return el('div', { class: 'cat-add' }, [
    nameInput,
    colorInput,
    el('button', { class: 'btn btn--primary', onClick: submit }, 'Add category'),
  ]);
}

export function Settings() {
  const cats = getImportanceCategories();

  const rows = cats.length
    ? cats.map((c) => CategoryRow(c))
    : [el('p', { class: 'muted' }, 'No categories. Add one below.')];

  return el('div', { class: 'settings' }, [
    el('div', { class: 'section-head' }, [el('h2', {}, 'Settings')]),
    el('div', { class: 'card' }, [
      el('h3', { class: 'card__title' }, 'Importance categories'),
      el(
        'p',
        { class: 'muted' },
        'These appear as priority flags you can set on each to-do item.'
      ),
      el('div', { class: 'cat-list' }, rows),
      el('hr', { class: 'divider' }),
      AddCategoryForm(),
    ]),
  ]);
}
