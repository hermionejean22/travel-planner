# ✈️ Travel Planner

A simple, single-page travel planner. Enter your trip dates, plan each day's
accommodation and expenses, and track it all against an overall budget.

**Live site:** https://hermionejean22.github.io/travel-planner/

## Features

- **Dashboard / Itinerary tabs** — the planner is split into a **Dashboard**
  tab (to-do list, budget, whole-trip expenses) and an **Itinerary** tab (the
  days), so you don't scroll through everything at once. A **Collapse/Expand
  all** button quickly folds the day list.
- **To-do list** — a trip-level checklist (packing, bookings, confirmations)
  with a done/total count.
- **Trip dates** — pick a start and end date to generate one card per day.
- **City grouping** — consecutive days in the same city collapse into a
  drop-down group; the day heading shows the city (e.g. `Day 1 Wed - 30 Dec - Prague`).
- **Per-day accommodation** — record the hostel/place and cost per night, plus
  how much is still **payable** (a balance due on arrival).
- **Group quick-fill** — set a nightly cost once and apply it across all nights
  of a city stay; individual days can still be overridden.
- **Per-day expenses** — expand any day to add individual costs, each tagged
  with a category **and its own currency**.
- **Inter-city transport** — between city groups, record the mode (train, bus,
  flight…) and cost; it feeds the overall budget under Transport.
- **Whole-trip expenses** — a separate box for costs that cover the whole trip
  (eSIM, insurance, flights). They count toward the budget and category
  breakdown but are excluded from the per-city breakdown.
- **Budget overview** — set an overall budget and see total spent, remaining,
  percentage used, **already paid**, and **still to pay**. The progress bar
  warns as you approach and exceed the limit.
- **Category breakdown with caps** — Accommodation and Transport tracked
  automatically; add/remove your own categories and set an optional **budget
  cap** per category (the bar turns red when exceeded).
- **Per-city breakdown** — a bar chart of spend by city.
- **Multiple trips** — create, rename, switch between, and delete named trips.
- **Currency selector + live conversion** — choose a home currency; expenses in
  other currencies are converted using live rates from
  [open.er-api.com](https://open.er-api.com) (cached for 12h, graceful fallback
  when offline).
- **Share to another device (link + QR)** — generate a QR code / link that
  encodes the current trip. Scan or open it on your phone to add that trip
  there. Uses gzip compression (with a plain fallback) to keep links short;
  it's a snapshot, not live sync.
- **Export / import** — back up all trips to a JSON file and restore them.
- **Print / PDF** — a print-friendly view of the current trip.
- **Background themes** — pick from several light and dark background colours
  (applies across all trips).
- **Auto-save** — everything is stored in the browser via `localStorage`.

## Running locally

No build step or server required — it's plain HTML, CSS, and JavaScript.

```bash
git clone https://github.com/hermionejean22/travel-planner.git
cd travel-planner
# open index.html in your browser
```

## Files

| File         | Purpose                                            |
| ------------ | -------------------------------------------------- |
| `index.html` | Page structure                                     |
| `styles.css` | Styling (incl. print stylesheet)                   |
| `app.js`     | Trips, currency/FX, budget, itinerary, and the UI  |
| `share.js`   | Encode/decode a trip into a shareable URL fragment |

## Notes

- **Currency conversion** uses the free, no-key [open.er-api.com](https://open.er-api.com)
  endpoint. It requires an internet connection; when unavailable, amounts in
  other currencies are shown un-converted and everything else still works.
- **Data** lives in your browser's `localStorage`. Use **Export** regularly to
  back it up, since clearing browser data will remove it.
