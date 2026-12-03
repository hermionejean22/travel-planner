// components/assignments.js — upcoming assignments for a subject, with
// due date, weighting, status flow (incomplete → submitted → graded) and grade.
import {
  getAssignments,
  addAssignment,
  updateAssignment,
  removeAssignment,
} from '../store.js';
import { el, formatDate, dueHint, daysUntil } from '../utils.js';

const STATUSES = [
  { value: 'incomplete', label: 'Incomplete' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'graded', label: 'Graded' },
];

export function Assignments({ subjectId }) {
  // ---- New-assignment form ----
  const titleInput = el('input', {
    type: 'text',
    class: 'asg-form__title',
    placeholder: 'Assignment title…',
    'aria-label': 'Assignment title',
  });
  const dateInput = el('input', {
    type: 'date',
    class: 'asg-form__date',
    'aria-label': 'Due date',
  });
  const weightInput = el('input', {
    type: 'number',
    class: 'asg-form__weight',
    placeholder: 'Weight %',
    min: '0',
    max: '100',
    step: '0.1',
    'aria-label': 'Weighting percent',
  });

  function submit() {
    const title = titleInput.value.trim();
    if (!title) {
      titleInput.focus();
      return;
    }
    addAssignment({
      subjectId,
      title,
      dueDate: dateInput.value,
      weight: weightInput.value,
    });
  }
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  const form = el('div', { class: 'asg-form' }, [
    titleInput,
    dateInput,
    weightInput,
    el('button', { class: 'btn btn--primary', onClick: submit }, 'Add'),
  ]);

  // ---- List ----
  const assignments = getAssignments(subjectId).slice().sort((a, b) => {
    const da = a.dueDate || '9999-12-31';
    const db = b.dueDate || '9999-12-31';
    return da < db ? -1 : da > db ? 1 : 0;
  });

  const list = el('div', { class: 'asg-list' });

  if (assignments.length === 0) {
    list.appendChild(
      el('div', { class: 'asg-empty' }, 'No assignments yet. Add one above.')
    );
  }

  for (const a of assignments) {
    const overdue =
      a.status !== 'graded' && (daysUntil(a.dueDate) ?? 1) < 0;

    // Status dropdown
    const statusSelect = el(
      'select',
      { class: 'asg-card__status', 'aria-label': 'Status' },
      STATUSES.map((s) =>
        el('option', { value: s.value }, s.label)
      )
    );
    statusSelect.value = a.status;
    statusSelect.addEventListener('change', () => {
      const patch = { status: statusSelect.value };
      // Clear grade if moving away from graded.
      if (statusSelect.value !== 'graded') patch.grade = null;
      updateAssignment(a.id, patch);
    });

    // Grade input (only when graded)
    let gradeField = null;
    if (a.status === 'graded') {
      const gradeInput = el('input', {
        type: 'number',
        class: 'asg-card__grade',
        min: '0',
        max: '100',
        step: '0.1',
        placeholder: 'Grade %',
        'aria-label': 'Grade received percent',
      });
      if (a.grade != null) gradeInput.value = a.grade;
      gradeInput.addEventListener('change', () => {
        const v = gradeInput.value === '' ? null : Number(gradeInput.value);
        updateAssignment(a.id, { grade: v });
      });
      gradeField = el('label', { class: 'asg-card__gradewrap' }, [
        el('span', {}, 'Grade'),
        gradeInput,
        el('span', {}, '%'),
      ]);
    }

    const metaBits = [
      el(
        'span',
        {
          class: 'asg-card__due' + (overdue ? ' is-overdue' : ''),
        },
        a.dueDate ? `Due ${formatDate(a.dueDate)} · ${dueHint(a.dueDate)}` : 'No due date'
      ),
      el('span', { class: 'asg-card__weight' }, `Weight ${a.weight}%`),
    ];

    const card = el(
      'div',
      { class: `asg-card is-${a.status}` },
      [
        el('div', { class: 'asg-card__main' }, [
          el('div', { class: 'asg-card__title' }, a.title),
          el('div', { class: 'asg-card__meta' }, metaBits),
        ]),
        el('div', { class: 'asg-card__controls' }, [
          statusSelect,
          gradeField,
          el(
            'button',
            {
              class: 'asg-card__remove',
              title: 'Remove assignment',
              'aria-label': 'Remove assignment',
              onClick: () => removeAssignment(a.id),
            },
            '✕'
          ),
        ]),
      ]
    );
    list.appendChild(card);
  }

  return el('div', { class: 'asg' }, [form, list]);
}
