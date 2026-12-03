// pages/subject.js — a single subject: overall grade, assignments, to-do list.
import {
  getSubject,
  computeOverallGrade,
  updateSubject,
} from '../store.js';
import { el, contrastText, PALETTE } from '../utils.js';
import { TodoList } from '../components/todoList.js';
import { Assignments } from '../components/assignments.js';
import { navigate } from '../router.js';

function GradeBanner(subjectId) {
  const { hasGrades, overall, gradedWeight } = computeOverallGrade(subjectId);

  const value = hasGrades ? `${overall.toFixed(1)}%` : '—';
  const note = hasGrades
    ? `Based on ${gradedWeight}% of the course weighting graded so far`
    : 'No graded assignments yet';

  return el('div', { class: 'grade-banner card' }, [
    el('div', { class: 'grade-banner__label' }, 'Overall grade'),
    el('div', { class: 'grade-banner__value' }, value),
    el('div', { class: 'grade-banner__note' }, note),
  ]);
}

function ColourEditor(subject) {
  const swatches = el(
    'div',
    { class: 'colour-editor__swatches' },
    PALETTE.map((color) =>
      el('button', {
        class: 'swatch' + (color === subject.color ? ' is-selected' : ''),
        style: { background: color },
        title: color,
        type: 'button',
        'aria-label': `Set colour ${color}`,
        onClick: () => updateSubject(subject.id, { color }),
      })
    )
  );
  return el('div', { class: 'colour-editor' }, [
    el('span', { class: 'colour-editor__label' }, 'Tile colour'),
    swatches,
  ]);
}

export function SubjectPage(subjectId) {
  const subject = getSubject(subjectId);

  if (!subject) {
    return el('div', { class: 'card' }, [
      el('p', {}, 'That subject no longer exists.'),
      el(
        'button',
        { class: 'btn', onClick: () => navigate('#/') },
        'Back to dashboard'
      ),
    ]);
  }

  const fg = contrastText(subject.color);

  const header = el(
    'div',
    {
      class: 'subject-header',
      style: { background: subject.color, color: fg },
    },
    [
      el(
        'button',
        {
          class: 'subject-header__back',
          style: { color: fg, borderColor: fg },
          onClick: () => navigate('#/'),
        },
        '← Dashboard'
      ),
      el('h1', { class: 'subject-header__title' }, subject.name),
    ]
  );

  return el('div', { class: 'subject-page' }, [
    header,
    el('div', { class: 'subject-page__top' }, [
      GradeBanner(subject.id),
      el('div', { class: 'card' }, [ColourEditor(subject)]),
    ]),
    el('div', { class: 'subject-page__cols' }, [
      el('section', {}, [
        el('div', { class: 'section-head' }, [
          el('h2', {}, 'Upcoming assignments'),
        ]),
        el('div', { class: 'card' }, [Assignments({ subjectId: subject.id })]),
      ]),
      el('section', {}, [
        el('div', { class: 'section-head' }, [
          el('h2', {}, 'To-do list'),
          el('span', { class: 'section-head__hint' }, subject.name),
        ]),
        el('div', { class: 'card' }, [
          TodoList({ subjectId: subject.id, showSubjectTag: false }),
        ]),
      ]),
    ]),
  ]);
}
