// components/todoList.js — a reusable to-do list bound to the store.
import {
  getState,
  getTodos,
  addTodo,
  updateTodo,
  removeTodo,
  getImportanceCategories,
  getImportance,
  getSubject,
} from '../store.js';
import { el, formatDate, dueHint, daysUntil } from '../utils.js';

/**
 * Render a to-do list.
 * @param {object} opts
 * @param {string|null} opts.subjectId - a subject id, or null for the global dashboard list.
 * @param {boolean} [opts.showSubjectTag] - show which subject each todo belongs to (dashboard view).
 * @param {boolean} [opts.allowSubjectPick] - show a subject picker in the add form (dashboard view).
 */
export function TodoList({
  subjectId = null,
  showSubjectTag = false,
  allowSubjectPick = false,
}) {
  const categories = getImportanceCategories();

  // ---- New-todo form ----
  const textInput = el('input', {
    type: 'text',
    class: 'todo-form__text',
    placeholder: 'Add a task…',
    'aria-label': 'Task description',
  });

  // Optional subject picker (dashboard). Lets a task created on the dashboard
  // belong to a subject, so it appears on that subject's page too.
  let subjectSelect = null;
  if (allowSubjectPick) {
    const subjects = getState().subjects;
    subjectSelect = el(
      'select',
      { class: 'todo-form__subject', 'aria-label': 'Subject' },
      [
        el('option', { value: '' }, 'No subject'),
        ...subjects.map((s) => el('option', { value: s.id }, s.name)),
      ]
    );
  }
  const dateInput = el('input', {
    type: 'date',
    class: 'todo-form__date',
    'aria-label': 'Due date',
  });
  const impSelect = el(
    'select',
    { class: 'todo-form__imp', 'aria-label': 'Importance' },
    [
      el('option', { value: '' }, 'Priority…'),
      ...categories.map((c) => el('option', { value: c.id }, c.name)),
    ]
  );

  function submit() {
    const text = textInput.value.trim();
    if (!text) {
      textInput.focus();
      return;
    }
    addTodo({
      subjectId: allowSubjectPick ? subjectSelect.value || null : subjectId,
      text,
      dueDate: dateInput.value,
      importanceId: impSelect.value,
    });
    // store change triggers a re-render of the page, so no manual reset needed,
    // but clear in case the parent keeps this node.
    textInput.value = '';
    dateInput.value = '';
    impSelect.value = '';
  }

  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  const form = el('div', { class: 'todo-form' }, [
    textInput,
    subjectSelect,
    dateInput,
    categories.length ? impSelect : null,
    el('button', { class: 'btn btn--primary', onClick: submit }, 'Add'),
  ]);

  // ---- Items ----
  const todos = getTodos(subjectId).slice().sort((a, b) => {
    // Incomplete first, then by due date (undated last), then newest first.
    if (a.done !== b.done) return a.done ? 1 : -1;
    const da = a.dueDate || '9999-12-31';
    const db = b.dueDate || '9999-12-31';
    if (da !== db) return da < db ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  const list = el('ul', { class: 'todo-list' });

  if (todos.length === 0) {
    list.appendChild(
      el('li', { class: 'todo-empty' }, 'No tasks yet. Add one above.')
    );
  }

  for (const t of todos) {
    const imp = t.importanceId ? getImportance(t.importanceId) : null;
    const overdue = !t.done && (daysUntil(t.dueDate) ?? 1) < 0;
    const dueSoon = !t.done && (daysUntil(t.dueDate) ?? 99) >= 0 && (daysUntil(t.dueDate) ?? 99) <= 2;

    const checkbox = el('input', {
      type: 'checkbox',
      class: 'todo-item__check',
      'aria-label': 'Mark task done',
    });
    checkbox.checked = t.done;
    checkbox.addEventListener('change', () =>
      updateTodo(t.id, { done: checkbox.checked })
    );

    const meta = [];
    if (showSubjectTag && t.subjectId) {
      const subj = getSubject(t.subjectId);
      if (subj) {
        meta.push(
          el(
            'span',
            {
              class: 'todo-item__tag',
              style: { background: subj.color, color: '#fff' },
            },
            subj.name
          )
        );
      }
    }
    if (imp) {
      meta.push(
        el(
          'span',
          {
            class: 'todo-item__imp',
            style: { background: imp.color, color: '#fff' },
          },
          imp.name
        )
      );
    }
    if (t.dueDate) {
      meta.push(
        el(
          'span',
          {
            class:
              'todo-item__due' +
              (overdue ? ' is-overdue' : dueSoon ? ' is-soon' : ''),
          },
          `${formatDate(t.dueDate)} · ${dueHint(t.dueDate)}`
        )
      );
    }

    const item = el(
      'li',
      { class: 'todo-item' + (t.done ? ' is-done' : '') },
      [
        checkbox,
        el('div', { class: 'todo-item__body' }, [
          el('span', { class: 'todo-item__text' }, t.text),
          meta.length ? el('div', { class: 'todo-item__meta' }, meta) : null,
        ]),
        el(
          'button',
          {
            class: 'todo-item__remove',
            title: 'Remove task',
            'aria-label': 'Remove task',
            onClick: () => removeTodo(t.id),
          },
          '✕'
        ),
      ]
    );
    list.appendChild(item);
  }

  return el('div', { class: 'todo' }, [form, list]);
}
