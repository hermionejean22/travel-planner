# ✈️ Travel Planner

A simple, single-page travel planner. Enter your trip dates, plan each day's
accommodation and expenses, and track it all against an overall budget.

**Live site:** https://hermionejean22.github.io/travel-planner/

## Features

- **Trip dates** — pick a start and end date to generate one card per day.
- **Per-day accommodation** — record where you're staying and the cost per night.
- **Per-day expenses** — expand any day to add individual costs, each tagged
  with a category.
- **Budget overview** — set an overall budget and see total spent, remaining,
  and the percentage used (the progress bar warns as you approach and exceed
  the limit).
- **Category breakdown** — Accommodation is tracked automatically; add or
  remove your own categories (Food, Transport, Activities by default).
- **Auto-save** — your plan is stored in the browser via `localStorage`, so it
  survives a page refresh.

## Running locally

No build step or server required — it's plain HTML, CSS, and JavaScript.

```bash
git clone https://github.com/hermionejean22/travel-planner.git
cd travel-planner
# open index.html in your browser
```

## Files

| File         | Purpose                        |
| ------------ | ------------------------------ |
| `index.html` | Page structure                 |
| `styles.css` | Styling                        |
| `app.js`     | State, persistence, and UI     |

## Configuration

- **Currency:** change the `CURRENCY` constant at the top of `app.js`.
