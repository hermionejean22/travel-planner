# Study Planner

A Google Classroom–style study planner. The home dashboard shows a tile for
each subject (with a customisable colour) alongside a to-do list, and each
subject has its own page with a synced to-do list, upcoming assignments, and an
automatically calculated overall grade.

No build step, no dependencies, no backend — it's plain HTML, CSS, and
ES-module JavaScript. All data is stored in your browser's `localStorage`.

## Features

- **Dashboard** with a tile per subject (Google Classroom style)
  - Add and remove subjects
  - Each tile has a customisable colour
  - Each tile shows the subject's current overall grade and number of open assignments
- **Global to-do list** on the dashboard aggregating every subject's tasks
  - Create a task against a specific subject (or no subject) from the dashboard
- **Subject page** (click a tile)
  - A to-do list that stays in sync with the dashboard list (same underlying data)
  - Each task has a due date and a customisable importance/priority flag
  - **Upcoming assignments**, each with a due date and percentage weighting
  - Assignment status flow: **Incomplete → Submitted → Graded**
  - On "Graded", enter the grade received (as a percentage)
  - **Overall grade** computed as the weighted average of graded assignments,
    with a note showing how much of the course weighting has been graded so far
  - Change the subject's tile colour from its page
- **Settings**
  - Create, rename, recolour, and delete your own importance categories

## Running it

Because the app uses ES modules, open it through a web server rather than the
`file://` protocol.

```bash
# from this folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Or any static server (e.g. `npx serve`). To deploy, push the folder to any
static host (GitHub Pages, Netlify, etc.) — there is nothing to build.

## Project structure

```
index.html            App shell + header nav
styles.css            All styling
js/
  main.js             Entry point: wires router + store to the DOM
  store.js            State, localStorage persistence, grade calculation
  router.js           Tiny hash-based router (#/, #/subject/:id, #/settings)
  utils.js            DOM helpers, date formatting, colour contrast
  components/
    todoList.js       Reusable to-do list (dashboard + subject pages)
    assignments.js    Assignments list with status + grade entry
  pages/
    dashboard.js      Subject tiles + global to-do list
    subject.js        Single subject: grade, assignments, to-dos
    settings.js       Manage importance categories
```

## How grades are calculated

The overall grade uses **only graded assignments**, weighted by their
percentage weighting:

```
overall = Σ(grade × weight) / Σ(weight)   over graded assignments
```

The subject page also notes the total weighting graded so far (e.g. "Based on
50% of the course weighting graded"), so you can see how provisional the figure
is. If graded assignments have no weights entered, it falls back to a plain
average.

## Data & privacy

Everything lives in your browser via `localStorage` under the key
`study-planner:v1`. There is no account and nothing leaves your machine, so data
is per-browser and not synced across devices. Clearing site data removes it.
