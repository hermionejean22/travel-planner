// pages/dashboard.js — subject tiles + a global to-do list.
import {
  getState,
  addSubject,
  removeSubject,
  computeOverallGrade,
  getAssignments,
} from '../store.js';
import { el, contrastText, PALETTE, daysUntil } from '../utils.js';
import { TodoList } from '../components/todoList.js';
import { navigate } from '../router.js';

function SubjectTile(subject) {
  const { overall, hasGrades } = computeOverallGrade(subject.id);
  const openCount = getAssignments(subject.id).filter(
    (a) => a.status !== 'graded'
  ).length;
  const fg = contrastText(subject.color);

  const remove = el(
    'button',
    {
      class: 'tile__remove',
      title: 'Remove subject',
      'aria-label': `Remove ${subject.name}`,
      style: { color: fg },
      onClick: (e) => {
        e.stopPropagation();
        if (
          confirm(
            `Remove "${subject.name}"? This also deletes its tasks and assignments.`
          )
        ) {
          removeSubject(subject.id);
        }
      },
    },
    '✕'
  );

  const footerBits = [
    el(
      'span',
      { class: 'tile__stat' },
      hasGrades ? `${overall.toFixed(1)}%` : '—'
    ),
    el(
      'span',
      { class: 'tile__stat tile__stat--muted' },
      `${openCount} open`
    ),
  ];

  return el(
    'button',
    {
      class: 'tile',
      style: { background: subject.color, color: fg },
      onClick: () => navigate(`#/subject/${subject.id}`),
    },
    [
      remove,
      el('div', { class: 'tile__name' }, subject.name),
      el('div', { class: 'tile__footer' }, [
        el('span', { class: 'tile__footer-label' }, 'Grade'),
        el('div', { class: 'tile__stats' }, footerBits),
      ]),
    ]
  );
}

function AddSubjectForm() {
  let selectedColor = PALETTE[0];

  const nameInput = el('input', {
    type: 'text',
    class: 'add-subject__name',
    placeholder: 'New subject name…',
    'aria-label': 'Subject name',
  });

  const swatches = el(
    'div',
    { class: 'add-subject__swatches' },
    PALETTE.map((color) => {
      const sw = el('button', {
        class: 'swatch' + (color === selectedColor ? ' is-selected' : ''),
        style: { background: color },
        title: color,
        'aria-label': `Choose colour ${color}`,
        type: 'button',
      });
      sw.addEventListener('click', () => {
        selectedColor = color;
        for (const node of swatches.children) node.classList.remove('is-selected');
        sw.classList.add('is-selected');
      });
      return sw;
    })
  );

  function submit() {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    addSubject(name, selectedColor);
  }
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  return el('div', { class: 'add-subject card' }, [
    el('h3', { class: 'card__title' }, 'Add a subject'),
    el('div', { class: 'add-subject__row' }, [
      nameInput,
      el('button', { class: 'btn btn--primary', onClick: submit }, 'Add subject'),
    ]),
    el('div', { class: 'add-subject__colorlabel' }, 'Tile colour'),
    swatches,
  ]);
}

export function Dashboard() {
  const { subjects } = getState();

  const tiles = subjects.length
    ? el(
        'div',
        { class: 'tiles' },
        subjects.map((s) => SubjectTile(s))
      )
    : el(
        'div',
        { class: 'empty-state' },
        'No subjects yet — add your first one below.'
      );

  return el('div', { class: 'dashboard' }, [
    el('section', { class: 'dashboard__subjects' }, [
      el('div', { class: 'section-head' }, [
        el('h2', {}, 'Your subjects'),
      ]),
      tiles,
      AddSubjectForm(),
    ]),
    el('aside', { class: 'dashboard__todos' }, [
      el('div', { class: 'section-head' }, [
        el('h2', {}, 'To-do list'),
        el('span', { class: 'section-head__hint' }, 'All subjects'),
      ]),
      el('div', { class: 'card' }, [
        TodoList({ subjectId: null, showSubjectTag: true, allowSubjectPick: true }),
      ]),
    ]),
  ]);
}
