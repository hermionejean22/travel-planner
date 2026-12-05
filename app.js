/* ============================================================
   Travel Planner
   Features: multi-trip storage, currency selector + live FX
   conversion, per-category budget caps, paid vs. outstanding,
   per-city breakdown, group nights quick-fill, export/import,
   and print.
   ============================================================ */

const STORAGE_KEY = "travel-planner-store-v2";
const LEGACY_KEY = "travel-planner-state-v1"; // migrated on first load

const ACCOMMODATION = "Accommodation";
const TRANSPORT = "Transport";

/* Currencies offered in the selectors. code -> { symbol, name } */
const CURRENCIES = {
  USD: { symbol: "$", name: "US Dollar" },
  GBP: { symbol: "£", name: "British Pound" },
  EUR: { symbol: "€", name: "Euro" },
  JPY: { symbol: "¥", name: "Japanese Yen" },
  AUD: { symbol: "A$", name: "Australian Dollar" },
  CAD: { symbol: "C$", name: "Canadian Dollar" },
  CHF: { symbol: "CHF", name: "Swiss Franc" },
  CZK: { symbol: "Kč", name: "Czech Koruna" },
  NZD: { symbol: "NZ$", name: "New Zealand Dollar" },
  SEK: { symbol: "kr", name: "Swedish Krona" },
};

/* Background themes. Each sets the page --bg (and a matching --card where a
   darker theme needs lighter cards). `dark: true` flips text colours. */
const BG_THEMES = {
  default: { name: "Default (light blue)", bg: "#f4f6fb", card: "#ffffff", dark: false },
  paper:   { name: "Warm paper",           bg: "#f7f3ec", card: "#fffdf8", dark: false },
  mint:    { name: "Mint",                 bg: "#eef6f1", card: "#ffffff", dark: false },
  rose:    { name: "Rose",                 bg: "#fbeff2", card: "#ffffff", dark: false },
  lavender:{ name: "Lavender",             bg: "#f1eefb", card: "#ffffff", dark: false },
  sand:    { name: "Sand",                 bg: "#f3efe6", card: "#fffefb", dark: false },
  slate:   { name: "Slate (dark)",         bg: "#1e2430", card: "#2a3240", dark: true },
  midnight:{ name: "Midnight (dark)",      bg: "#14181f", card: "#1f2630", dark: true },
};
const DEFAULT_BG = "default";

/* ---------- Store: many trips, one active ---------- */

function blankTrip(name) {
  return {
    name: name || "My trip",
    startDate: null,
    endDate: null,
    homeCurrency: "USD",
    overallBudget: 0,
    categories: ["Food", "Transport", "Activities"],
    categoryCaps: {}, // { [categoryName]: number }
    days: [],         // see makeDay()
    todos: [],        // trip-level to-do items: { text, done }
    tripExpenses: [], // whole-trip expenses (not tied to a day): { desc, category, amount, currency }
    transports: {},   // { [legKey]: { mode, cost, currency } }
    groupsOpen: {},   // { [groupKey]: bool }
    cityBreakdownOpen: true, // collapse state for the "By city" section
    budgetOpen: true,        // collapse state for the whole Budget section body
    tripExpensesOpen: true,  // collapse state for the whole-trip expenses section
    todoOpen: true,          // collapse state for the to-do section
    activeTab: "dashboard",  // "dashboard" | "itinerary"
  };
}

function makeDay(date) {
  return {
    date,
    city: "",
    place: "",
    accomCost: "",
    payable: "",
    paid: false,       // whether the accommodation balance has been settled
    expenses: [],      // { desc, category, amount, currency, paid }
    open: false,
  };
}

let store = { trips: {}, activeId: null };
let trip = null; // convenience alias to the active trip

/* Live FX rates: base -> { [code]: rate }. Cached in the store. */
let fxRates = null;
let fxBase = null;
let fxFetchedAt = 0;

/* ---------- Persistence ---------- */

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function uid() {
  return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadStore() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.trips) {
        store = parsed;
        Object.values(store.trips).forEach(migrateTrip);
        if (!store.activeId || !store.trips[store.activeId]) {
          store.activeId = Object.keys(store.trips)[0] || null;
        }
        return !!store.activeId;
      }
    } catch (e) {
      console.warn("Could not parse store", e);
    }
  }
  // Try migrating a single legacy (v1) trip.
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) {
    try {
      const old = JSON.parse(legacy);
      if (old && old.startDate && old.endDate) {
        const t = { ...blankTrip("My trip"), ...old };
        migrateTrip(t);
        const id = uid();
        store = { trips: { [id]: t }, activeId: id };
        save();
        return true;
      }
    } catch (e) {
      console.warn("Could not migrate legacy state", e);
    }
  }
  return false;
}

/* Ensure a trip object has every field current code expects. */
function migrateTrip(t) {
  if (!t.homeCurrency) t.homeCurrency = "USD";
  if (!Array.isArray(t.categories)) t.categories = ["Food", "Transport", "Activities"];
  if (!t.categoryCaps || typeof t.categoryCaps !== "object") t.categoryCaps = {};
  if (!Array.isArray(t.todos)) t.todos = [];
  t.todos = t.todos.map((x) => ({ text: "", done: false, ...x }));
  if (!Array.isArray(t.tripExpenses)) t.tripExpenses = [];
  t.tripExpenses = t.tripExpenses.map((e) => ({
    desc: "", category: "", amount: "", currency: t.homeCurrency, ...e,
  }));
  if (!t.transports || typeof t.transports !== "object") t.transports = {};
  if (!t.groupsOpen || typeof t.groupsOpen !== "object") t.groupsOpen = {};
  if (typeof t.cityBreakdownOpen !== "boolean") t.cityBreakdownOpen = true;
  if (typeof t.budgetOpen !== "boolean") t.budgetOpen = true;
  if (typeof t.tripExpensesOpen !== "boolean") t.tripExpensesOpen = true;
  if (typeof t.todoOpen !== "boolean") t.todoOpen = true;
  if (t.activeTab !== "dashboard" && t.activeTab !== "itinerary") t.activeTab = "dashboard";
  t.days = (t.days || []).map((d) => ({
    city: "", place: "", accomCost: "", payable: "", paid: false, expenses: [], open: false,
    ...d,
  }));
  t.days.forEach((d) => {
    d.expenses = (d.expenses || []).map((e) => ({
      desc: "", category: "", amount: "", currency: t.homeCurrency, paid: true, ...e,
    }));
  });
  Object.values(t.transports).forEach((leg) => {
    if (leg && !leg.currency) leg.currency = t.homeCurrency;
  });
}

function setActiveTrip(id) {
  store.activeId = id;
  trip = store.trips[id];
  save();
}

/* ============================================================
   Currency + FX conversion
   ============================================================ */

function symbolFor(code) {
  return (CURRENCIES[code] && CURRENCIES[code].symbol) || code + " ";
}

/* ---------- Background theme ---------- */

function applyBackground() {
  const key = (store.bgTheme && BG_THEMES[store.bgTheme]) ? store.bgTheme : DEFAULT_BG;
  const theme = BG_THEMES[key];
  const root = document.documentElement;
  root.style.setProperty("--bg", theme.bg);
  root.style.setProperty("--card", theme.card);
  // Dark themes need lighter text and borders for contrast.
  if (theme.dark) {
    root.style.setProperty("--ink", "#eef2f8");
    root.style.setProperty("--muted", "#9aa6b6");
    root.style.setProperty("--line", "#3a4454");
  } else {
    root.style.setProperty("--ink", "#1f2733");
    root.style.setProperty("--muted", "#6b7686");
    root.style.setProperty("--line", "#e3e8f0");
  }
  document.body.classList.toggle("theme-dark", !!theme.dark);
}

/* Format an amount that is ALREADY in the home currency. */
function money(n) {
  const value = Number.isFinite(n) ? n : 0;
  const code = trip ? trip.homeCurrency : "USD";
  const decimals = code === "JPY" ? 0 : 2;
  return symbolFor(code) + value.toLocaleString(undefined, { maximumFractionDigits: decimals });
}

/* Convert an amount in `fromCode` into the active trip's home currency.
   Falls back to the raw amount if rates for the pair aren't available. */
function toHome(amount, fromCode) {
  const value = Number(amount) || 0;
  const home = trip ? trip.homeCurrency : "USD";
  if (!fromCode || fromCode === home) return value;
  if (!fxRates || !fxBase) return value; // rates not loaded yet
  // rates are expressed per fxBase. Convert: from -> base -> home.
  const rFrom = fxBase === fromCode ? 1 : fxRates[fromCode];
  const rHome = fxBase === home ? 1 : fxRates[home];
  if (!rFrom || !rHome) return value;
  const inBase = value / rFrom;
  return inBase * rHome;
}

async function ensureRates() {
  const home = trip ? trip.homeCurrency : "USD";
  // Use cached rates if fresh (< 12h) and on the same base.
  const cached = store.fxCache;
  const fresh = cached && cached.base === home && Date.now() - cached.at < 12 * 3600 * 1000;
  if (fresh) {
    fxRates = cached.rates;
    fxBase = cached.base;
    fxFetchedAt = cached.at;
    setRatesNote(`Live rates from ${new Date(cached.at).toLocaleString()} (cached).`);
    return;
  }
  try {
    setRatesNote("Fetching live exchange rates…");
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(home)}`);
    const data = await res.json();
    if (data && data.result === "success" && data.rates) {
      fxRates = data.rates;
      fxBase = home;
      fxFetchedAt = Date.now();
      store.fxCache = { base: home, rates: data.rates, at: fxFetchedAt };
      save();
      setRatesNote(`Live rates loaded ${new Date(fxFetchedAt).toLocaleString()} (source: open.er-api.com).`);
    } else {
      setRatesNote("Couldn't load live rates; amounts in other currencies show un-converted.");
    }
  } catch (e) {
    console.warn("FX fetch failed", e);
    setRatesNote("Offline or rate service unavailable; amounts in other currencies show un-converted.");
  }
  renderBudget();
  renderTripExpenses();
  renderDays();
}

function setRatesNote(text) {
  const note = el("rates-note");
  if (!note) return;
  note.textContent = text;
  note.hidden = false;
}

/* ---------- Date helpers ---------- */

function parseDate(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDayLabel(dateStr, index, city) {
  const d = parseDate(dateStr);
  const weekday = d.toLocaleDateString(undefined, { weekday: "short" });
  const dayNum = d.toLocaleDateString(undefined, { day: "numeric" });
  const month = d.toLocaleDateString(undefined, { month: "short" });
  const base = `Day ${index + 1} ${weekday} - ${dayNum} ${month}`;
  return city && city.trim() ? `${base} - ${city.trim()}` : base;
}

function shortDate(dateStr) {
  return parseDate(dateStr).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function eachDateBetween(start, end) {
  const dates = [];
  const cur = parseDate(start);
  const last = parseDate(end);
  while (cur <= last) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

/* ============================================================
   Totals (all returned in home currency)
   ============================================================ */

function expenseHome(e) {
  return toHome(e.amount, e.currency || trip.homeCurrency);
}

function dayExpensesTotal(day) {
  return day.expenses.reduce((sum, e) => sum + expenseHome(e), 0);
}

function dayTotal(day) {
  return (Number(day.accomCost) || 0) + dayExpensesTotal(day);
}

function transportTotal() {
  return Object.values(trip.transports || {}).reduce(
    (sum, t) => sum + toHome(t && t.cost, (t && t.currency) || trip.homeCurrency),
    0
  );
}

function tripExpensesTotal() {
  return (trip.tripExpenses || []).reduce((sum, e) => sum + expenseHome(e), 0);
}

function totalPayable() {
  return trip.days.reduce((sum, d) => sum + (Number(d.payable) || 0), 0);
}

/* Already paid = everything spent minus balances still outstanding. */
function alreadyPaid() {
  return grandTotal() - totalPayable();
}

function categoryTotals() {
  const totals = {};
  totals[ACCOMMODATION] = 0;
  trip.categories.forEach((c) => (totals[c] = 0));

  trip.days.forEach((day) => {
    totals[ACCOMMODATION] += Number(day.accomCost) || 0;
    day.expenses.forEach((e) => {
      const cat = e.category || "Uncategorised";
      totals[cat] = (totals[cat] || 0) + expenseHome(e);
    });
  });

  // Whole-trip expenses count toward their categories (but not toward any city).
  (trip.tripExpenses || []).forEach((e) => {
    const cat = e.category || "Uncategorised";
    totals[cat] = (totals[cat] || 0) + expenseHome(e);
  });

  const trans = transportTotal();
  if (trans > 0) totals[TRANSPORT] = (totals[TRANSPORT] || 0) + trans;
  return totals;
}

function cityTotals() {
  // Returns [{ city, amount }] in itinerary order, transport attributed to arrival city.
  const segments = buildSegments();
  const rows = [];
  segments.forEach((seg) => {
    const label = seg.city || "Unassigned";
    const amount = seg.indices.reduce((sum, i) => sum + dayTotal(trip.days[i]), 0);
    rows.push({ city: label, amount });
  });
  // Add transport legs to the arrival segment's city.
  segments.forEach((seg, si) => {
    const prev = segments[si - 1];
    if (prev && (prev.city || seg.city)) {
      const legKey = trip.days[seg.indices[0]].date;
      const leg = trip.transports[legKey];
      if (leg) rows[si].amount += toHome(leg.cost, leg.currency || trip.homeCurrency);
    }
  });
  // Merge rows with the same label (non-consecutive revisits).
  const merged = {};
  rows.forEach((r) => (merged[r.city] = (merged[r.city] || 0) + r.amount));
  return Object.entries(merged).map(([city, amount]) => ({ city, amount }));
}

function grandTotal() {
  return (
    trip.days.reduce((sum, d) => sum + dayTotal(d), 0) +
    transportTotal() +
    tripExpensesTotal()
  );
}

/* ============================================================
   Rendering
   ============================================================ */

const el = (id) => document.getElementById(id);

function renderAll() {
  renderToolbar();
  renderTabs();
  renderTodos();
  renderBudget();
  renderTripExpenses();
  renderDays();
}

/* ---------- Tabs ---------- */

function renderTabs() {
  if (!trip) return;
  el("tab-bar").hidden = false;
  const active = trip.activeTab === "itinerary" ? "itinerary" : "dashboard";
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === active);
  });
  el("tab-dashboard").hidden = active !== "dashboard";
  el("tab-itinerary").hidden = active !== "itinerary";
}

function setTab(tab) {
  trip.activeTab = tab === "itinerary" ? "itinerary" : "dashboard";
  save();
  renderTabs();
}

function renderToolbar() {
  el("toolbar").hidden = false;

  // Trip selector
  const sel = el("trip-select");
  sel.innerHTML = Object.entries(store.trips)
    .map(([id, t]) => `<option value="${escapeAttr(id)}" ${id === store.activeId ? "selected" : ""}>${escapeHtml(t.name)}</option>`)
    .join("");

  // Home-currency selector
  const cur = el("home-currency");
  cur.innerHTML = Object.entries(CURRENCIES)
    .map(([code, c]) => `<option value="${code}" ${code === trip.homeCurrency ? "selected" : ""}>${code} — ${escapeHtml(c.name)}</option>`)
    .join("");

  // Background theme selector
  const bg = el("bg-theme");
  const activeBg = (store.bgTheme && BG_THEMES[store.bgTheme]) ? store.bgTheme : DEFAULT_BG;
  bg.innerHTML = Object.entries(BG_THEMES)
    .map(([key, t]) => `<option value="${key}" ${key === activeBg ? "selected" : ""}>${escapeHtml(t.name)}</option>`)
    .join("");

  // Reflect the home symbol next to the overall-budget field.
  document.querySelectorAll(".home-currency-symbol").forEach((s) => (s.textContent = symbolFor(trip.homeCurrency)));
}

function renderBudget() {
  if (!trip) return;

  // Collapse/expand the whole budget body.
  const budgetOpen = trip.budgetOpen !== false;
  el("budget-toggle").classList.toggle("open", budgetOpen);
  el("budget-body").hidden = !budgetOpen;
  if (!budgetOpen) return; // skip refreshing hidden contents

  const spent = grandTotal();
  const budget = Number(trip.overallBudget) || 0;
  const remaining = budget - spent;
  const percent = budget > 0 ? (spent / budget) * 100 : 0;

  el("total-spent").textContent = money(spent);
  el("budget-remaining").textContent = money(remaining);
  el("budget-remaining").style.color = remaining < 0 ? "var(--bad)" : "var(--ink)";
  el("budget-percent").textContent = (budget > 0 ? Math.round(percent) : 0) + "%";
  el("already-paid").textContent = money(alreadyPaid());
  el("still-to-pay").textContent = money(totalPayable());

  const fill = el("progress-fill");
  fill.style.width = Math.min(percent, 100) + "%";
  if (percent > 100) fill.style.background = "var(--bad)";
  else if (percent > 80) fill.style.background = "var(--warn)";
  else fill.style.background = "var(--good)";

  renderCategoryBreakdown();
  renderCityBreakdown();
}

function renderCategoryBreakdown() {
  const totals = categoryTotals();
  const breakdown = el("category-breakdown");
  breakdown.innerHTML = "";
  const maxCat = Math.max(1, ...Object.values(totals));

  Object.entries(totals).forEach(([name, amount]) => {
    const cap = Number(trip.categoryCaps[name]) || 0;
    const overCap = cap > 0 && amount > cap;
    const capPct = cap > 0 ? Math.min((amount / cap) * 100, 100) : (amount / maxCat) * 100;
    const isRemovable = name !== ACCOMMODATION;

    const row = document.createElement("div");
    row.className = "cat-row" + (overCap ? " over-cap" : "");
    row.dataset.catRow = name;
    row.innerHTML = `
      <span class="cat-name">${escapeHtml(name)}</span>
      <span class="cat-amount">${money(amount)}${cap > 0 ? ` / ${money(cap)}` : ""}</span>
      <span class="cat-controls">
        <label class="cap-label" title="Budget cap for this category">
          cap
          <span class="input-wrap">
            <span class="currency">${symbolFor(trip.homeCurrency)}</span>
            <input type="number" min="0" step="1" class="cap-input" data-cap="${escapeAttr(name)}" value="${trip.categoryCaps[name] ?? ""}" placeholder="—" />
          </span>
        </label>
        ${isRemovable ? `<button class="btn icon small" data-remove-cat="${escapeAttr(name)}" title="Remove category">✕</button>` : ""}
      </span>
      <div class="cat-bar"><div class="cat-bar-fill${overCap ? " over" : ""}" style="width:${capPct}%"></div></div>
    `;
    breakdown.appendChild(row);
  });

  breakdown.querySelectorAll("[data-remove-cat]").forEach((btn) => {
    btn.addEventListener("click", () => removeCategory(btn.dataset.removeCat));
  });
  breakdown.querySelectorAll("[data-cap]").forEach((input) => {
    // Update state live WITHOUT rebuilding the breakdown (which would steal
    // focus and reset the field after each keystroke). Only the amount text
    // and the bar for this row are refreshed in place.
    input.addEventListener("input", () => {
      const name = input.dataset.cap;
      const v = toNum(input.value);
      if (v === "" || v === 0) delete trip.categoryCaps[name];
      else trip.categoryCaps[name] = v;
      save();
      updateCatRow(name);
    });
  });
}

/* Refresh a single category row's amount + bar in place (no re-render). */
function updateCatRow(name) {
  const row = document.querySelector(`[data-cat-row="${CSS.escape(name)}"]`);
  if (!row) return;
  const totals = categoryTotals();
  const amount = totals[name] || 0;
  const cap = Number(trip.categoryCaps[name]) || 0;
  const overCap = cap > 0 && amount > cap;
  const maxCat = Math.max(1, ...Object.values(totals));
  const capPct = cap > 0 ? Math.min((amount / cap) * 100, 100) : (amount / maxCat) * 100;

  row.classList.toggle("over-cap", overCap);
  row.querySelector(".cat-amount").textContent = money(amount) + (cap > 0 ? ` / ${money(cap)}` : "");
  const barFill = row.querySelector(".cat-bar-fill");
  barFill.classList.toggle("over", overCap);
  barFill.style.width = capPct + "%";
}

function renderCityBreakdown() {
  // Reflect collapse state on the heading + container.
  const open = trip.cityBreakdownOpen !== false;
  el("city-breakdown-toggle").classList.toggle("open", open);
  const container = el("city-breakdown");
  container.hidden = !open;
  if (!open) return;

  const rows = cityTotals();
  container.innerHTML = "";
  if (rows.length === 0) {
    container.innerHTML = `<p class="muted-note">Add cities to your days to see a per-city breakdown.</p>`;
    return;
  }
  const max = Math.max(1, ...rows.map((r) => r.amount));
  rows.forEach((r) => {
    const row = document.createElement("div");
    row.className = "cat-row";
    row.innerHTML = `
      <span class="cat-name">${escapeHtml(r.city)}</span>
      <span class="cat-amount">${money(r.amount)}</span>
      <span></span>
      <div class="cat-bar"><div class="cat-bar-fill city" style="width:${(r.amount / max) * 100}%"></div></div>
    `;
    container.appendChild(row);
  });
}

/* ---------- Whole-trip expenses ---------- */

function tripExpenseRowHtml(exp, index) {
  const catOptions = trip.categories
    .map((c) => `<option value="${escapeAttr(c)}" ${c === exp.category ? "selected" : ""}>${escapeHtml(c)}</option>`)
    .join("");
  const curOptions = Object.keys(CURRENCIES)
    .map((code) => `<option value="${code}" ${code === (exp.currency || trip.homeCurrency) ? "selected" : ""}>${code}</option>`)
    .join("");
  const converted =
    exp.currency && exp.currency !== trip.homeCurrency && exp.amount
      ? `<span class="converted">= ${money(expenseHome(exp))}</span>`
      : "";
  return `
    <div class="expense-item">
      <input type="text" placeholder="e.g. eSIM, insurance" value="${escapeAttr(exp.desc || "")}"
             data-tripexp-field="desc" data-tripexp="${index}" />
      <select data-tripexp-field="category" data-tripexp="${index}">${catOptions}</select>
      <span class="input-wrap">
        <input type="number" min="0" step="1" placeholder="0" value="${exp.amount ?? ""}"
               data-tripexp-field="amount" data-tripexp="${index}" style="width:80px" />
        <select class="cur-select" data-tripexp-field="currency" data-tripexp="${index}">${curOptions}</select>
      </span>
      ${converted}
      <button class="btn icon small" data-del-tripexp="${index}" title="Remove">✕</button>
    </div>
  `;
}

function renderTripExpenses() {
  if (!trip) return;
  el("trip-expenses-section").hidden = false;

  const open = trip.tripExpensesOpen !== false;
  el("trip-expenses-toggle").classList.toggle("open", open);
  el("trip-expenses-body").hidden = !open;
  if (!open) return;

  const list = el("trip-expense-list");
  const items = trip.tripExpenses || [];
  list.innerHTML =
    items.length === 0
      ? `<p class="muted-note">No whole-trip expenses yet.</p>`
      : items.map((e, i) => tripExpenseRowHtml(e, i)).join("");

  wireTripExpenseEvents();
}

function wireTripExpenseEvents() {
  document.querySelectorAll("[data-tripexp-field]").forEach((input) => {
    const handler = () => {
      const i = Number(input.dataset.tripexp);
      const field = input.dataset.tripexpField;
      trip.tripExpenses[i][field] = field === "amount" ? toNum(input.value) : input.value;
      save();
      renderBudget();
      if (field === "currency") renderTripExpenses(); // show/hide converted hint
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  document.querySelectorAll("[data-del-tripexp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.delTripexp);
      trip.tripExpenses.splice(i, 1);
      save();
      renderTripExpenses();
      renderBudget();
    });
  });
}

/* ---------- To-do list (trip-level) ---------- */

function renderTodos() {
  if (!trip) return;
  el("todo-section").hidden = false;

  const items = trip.todos || [];
  const done = items.filter((t) => t.done).length;
  el("todo-count").textContent = items.length ? `${done} of ${items.length} done` : "";

  const open = trip.todoOpen !== false;
  el("todo-toggle").classList.toggle("open", open);
  el("todo-body").hidden = !open;
  if (!open) return;

  const list = el("todo-list");
  list.innerHTML =
    items.length === 0
      ? `<p class="muted-note">No tasks yet. Add packing items, bookings, things to confirm…</p>`
      : items
          .map(
            (t, i) => `
      <div class="todo-item${t.done ? " done" : ""}">
        <label class="todo-check">
          <input type="checkbox" data-todo-done="${i}" ${t.done ? "checked" : ""} />
          <span class="todo-text">${escapeHtml(t.text)}</span>
        </label>
        <button class="btn icon small" data-del-todo="${i}" title="Remove">✕</button>
      </div>`
          )
          .join("");

  wireTodoEvents();
}

function wireTodoEvents() {
  document.querySelectorAll("[data-todo-done]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const i = Number(cb.dataset.todoDone);
      trip.todos[i].done = cb.checked;
      save();
      renderTodos();
    });
  });
  document.querySelectorAll("[data-del-todo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.delTodo);
      trip.todos.splice(i, 1);
      save();
      renderTodos();
    });
  });
}

function addTodo(text) {
  const clean = (text || "").trim();
  if (!clean) return;
  trip.todos.push({ text: clean, done: false });
  trip.todoOpen = true;
  save();
  renderTodos();
}

/* Build ordered segments of consecutive same-city days. */
function buildSegments() {
  const segments = [];
  trip.days.forEach((day, index) => {
    const city = (day.city || "").trim();
    const prev = segments[segments.length - 1];
    if (prev && city && prev.city.toLowerCase() === city.toLowerCase()) {
      prev.indices.push(index);
    } else {
      segments.push({ city, indices: [index] });
    }
  });
  return segments;
}

function expenseRowHtml(exp, dayIndex, expIndex) {
  const catOptions = trip.categories
    .map((c) => `<option value="${escapeAttr(c)}" ${c === exp.category ? "selected" : ""}>${escapeHtml(c)}</option>`)
    .join("");
  const curOptions = Object.keys(CURRENCIES)
    .map((code) => `<option value="${code}" ${code === (exp.currency || trip.homeCurrency) ? "selected" : ""}>${code}</option>`)
    .join("");
  const converted =
    exp.currency && exp.currency !== trip.homeCurrency && exp.amount
      ? `<span class="converted">= ${money(expenseHome(exp))}</span>`
      : "";
  return `
    <div class="expense-item">
      <input type="text" placeholder="Description" value="${escapeAttr(exp.desc || "")}"
             data-exp-field="desc" data-day="${dayIndex}" data-exp="${expIndex}" />
      <select data-exp-field="category" data-day="${dayIndex}" data-exp="${expIndex}">${catOptions}</select>
      <span class="input-wrap">
        <input type="number" min="0" step="1" placeholder="0" value="${exp.amount ?? ""}"
               data-exp-field="amount" data-day="${dayIndex}" data-exp="${expIndex}" style="width:80px" />
        <select class="cur-select" data-exp-field="currency" data-day="${dayIndex}" data-exp="${expIndex}">${curOptions}</select>
      </span>
      ${converted}
      <button class="btn icon small" data-del-exp="${expIndex}" data-day="${dayIndex}" title="Remove">✕</button>
    </div>
  `;
}

function dayCardHtml(day, index) {
  const placeText = day.place ? `Staying: ${escapeHtml(day.place)}` : "No accommodation set";
  const expensesHtml =
    day.expenses.length === 0
      ? `<p class="muted-note">No expenses yet.</p>`
      : day.expenses.map((e, j) => expenseRowHtml(e, index, j)).join("");
  return `
    <div class="day-card${day.open ? " open" : ""}">
      <div class="day-head" data-toggle="${index}">
        <span class="chevron">▶</span>
        <div class="day-title">
          <span class="day-date">${escapeHtml(formatDayLabel(day.date, index, day.city))}</span>
          <span class="day-sub">${placeText}</span>
        </div>
        <span class="day-total">${money(dayTotal(day))}</span>
      </div>
      <div class="day-body">
        <div class="field-block">
          <label>City</label>
          <input type="text" placeholder="e.g. Prague" data-field="city" data-day="${index}" value="${escapeAttr(day.city || "")}" />
        </div>
        <div class="field-block">
          <label>Accommodation (hostel / where you're staying)</label>
          <div class="accom-row">
            <input type="text" placeholder="Hostel / place name" data-field="place" data-day="${index}" value="${escapeAttr(day.place || "")}" />
            <span class="input-wrap">
              <span class="currency">${symbolFor(trip.homeCurrency)}</span>
              <input type="number" min="0" step="1" placeholder="Cost / night" data-field="accomCost" data-day="${index}" value="${day.accomCost ?? ""}" />
            </span>
          </div>
          <div class="accom-row payable-row">
            <label class="inline-label">Of that, still payable to hostel
              <span class="input-wrap">
                <span class="currency">${symbolFor(trip.homeCurrency)}</span>
                <input type="number" min="0" step="1" placeholder="0" data-field="payable" data-day="${index}" value="${day.payable ?? ""}" />
              </span>
            </label>
          </div>
        </div>
        <div class="field-block">
          <label>Other expenses this day</label>
          <div class="expense-list" data-expense-list="${index}">${expensesHtml}</div>
          <div class="expense-add-row">
            <button class="btn small" data-add-expense="${index}">+ Add expense</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function transportLegHtml(legKey, fromCity, toCity) {
  const leg = trip.transports[legKey] || { mode: "", cost: "", currency: trip.homeCurrency };
  const curOptions = Object.keys(CURRENCIES)
    .map((code) => `<option value="${code}" ${code === (leg.currency || trip.homeCurrency) ? "selected" : ""}>${code}</option>`)
    .join("");
  const converted =
    leg.currency && leg.currency !== trip.homeCurrency && leg.cost
      ? `<span class="converted">= ${money(toHome(leg.cost, leg.currency))}</span>`
      : "";
  return `
    <div class="transport-leg">
      <span class="transport-arrow">🚆</span>
      <div class="transport-fields">
        <span class="transport-route">${escapeHtml(fromCity)} → ${escapeHtml(toCity)}</span>
        <div class="transport-inputs">
          <input type="text" placeholder="Train, bus, flight…" data-transport="${escapeAttr(legKey)}" data-tfield="mode" value="${escapeAttr(leg.mode || "")}" />
          <span class="input-wrap">
            <input type="number" min="0" step="1" placeholder="Cost" data-transport="${escapeAttr(legKey)}" data-tfield="cost" value="${leg.cost ?? ""}" style="width:90px" />
            <select class="cur-select" data-transport="${escapeAttr(legKey)}" data-tfield="currency">${curOptions}</select>
          </span>
          ${converted}
        </div>
      </div>
    </div>
  `;
}

function cityGroupHtml(seg) {
  const first = trip.days[seg.indices[0]];
  const last = trip.days[seg.indices[seg.indices.length - 1]];
  const nights = seg.indices.length;
  const range = `${shortDate(first.date)} – ${shortDate(last.date)}`;
  const groupKey = first.date;
  const isOpen = trip.groupsOpen[groupKey] !== false;
  const groupTotal = seg.indices.reduce((sum, i) => sum + dayTotal(trip.days[i]), 0);
  const daysHtml = seg.indices.map((i) => dayCardHtml(trip.days[i], i)).join("");

  // Quick-fill: cost/night × nights, applied across the group's days.
  const quickFill = `
    <div class="group-quickfill">
      <span class="muted-note">Quick-fill accommodation for all ${nights} nights:</span>
      <span class="input-wrap">
        <span class="currency">${symbolFor(trip.homeCurrency)}</span>
        <input type="number" min="0" step="1" placeholder="Cost / night" data-quickfill-night="${escapeAttr(groupKey)}" />
      </span>
      <span class="muted-note">× ${nights}</span>
      <button class="btn small" data-quickfill-apply="${escapeAttr(groupKey)}">Apply</button>
    </div>
  `;

  return `
    <div class="city-group${isOpen ? " open" : ""}">
      <div class="city-head" data-group="${escapeAttr(groupKey)}">
        <span class="chevron">▶</span>
        <div class="city-title">
          <span class="city-name">${escapeHtml(seg.city)}</span>
          <span class="city-sub">${nights} nights · ${range}</span>
        </div>
        <span class="city-total">${money(groupTotal)}</span>
      </div>
      <div class="city-body">
        ${quickFill}
        ${daysHtml}
      </div>
    </div>
  `;
}

function renderDays() {
  if (!trip) return;
  const list = el("days-list");
  list.innerHTML = "";

  const segments = buildSegments();
  segments.forEach((seg, si) => {
    const prev = segments[si - 1];
    if (prev && (prev.city || seg.city)) {
      const legKey = trip.days[seg.indices[0]].date;
      list.insertAdjacentHTML(
        "beforeend",
        transportLegHtml(legKey, prev.city || "(unplanned)", seg.city || "(unplanned)")
      );
    }
    if (seg.city && seg.indices.length > 1) {
      list.insertAdjacentHTML("beforeend", cityGroupHtml(seg));
    } else {
      list.insertAdjacentHTML("beforeend", seg.indices.map((i) => dayCardHtml(trip.days[i], i)).join(""));
    }
  });

  // Keep the collapse/expand-all label in sync with current state.
  const btn = el("collapse-all-btn");
  if (btn) btn.textContent = trip.days.some((d) => d.open) ? "Collapse all" : "Expand all";

  wireDayEvents();
}

/* ---------- HTML escaping ---------- */
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str);
}

/* ============================================================
   Event wiring (itinerary)
   ============================================================ */

function wireDayEvents() {
  document.querySelectorAll("[data-toggle]").forEach((head) => {
    head.addEventListener("click", () => {
      const i = Number(head.dataset.toggle);
      trip.days[i].open = !trip.days[i].open;
      save();
      renderDays();
    });
  });

  document.querySelectorAll("[data-group]").forEach((head) => {
    head.addEventListener("click", (ev) => {
      if (ev.target.closest(".group-quickfill")) return;
      const key = head.dataset.group;
      trip.groupsOpen[key] = trip.groupsOpen[key] === false ? true : false;
      save();
      renderDays();
    });
  });

  const numericDayFields = new Set(["accomCost", "payable"]);
  document.querySelectorAll("[data-field]").forEach((input) => {
    input.addEventListener("input", () => {
      const i = Number(input.dataset.day);
      const field = input.dataset.field;
      trip.days[i][field] = numericDayFields.has(field) ? toNum(input.value) : input.value;
      save();
      renderBudget();
      updateDayHeader(i);
    });
    if (input.dataset.field === "city") {
      input.addEventListener("change", () => renderDays());
    }
  });

  // Quick-fill accommodation across a group's nights
  document.querySelectorAll("[data-quickfill-apply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.quickfillApply;
      const input = document.querySelector(`[data-quickfill-night="${CSS.escape(key)}"]`);
      const perNight = toNum(input && input.value);
      if (perNight === "" ) return;
      const seg = buildSegments().find((s) => trip.days[s.indices[0]].date === key);
      if (!seg) return;
      seg.indices.forEach((i) => (trip.days[i].accomCost = perNight));
      save();
      renderBudget();
      renderDays();
    });
  });

  const numericTransportFields = new Set(["cost"]);
  document.querySelectorAll("[data-transport]").forEach((input) => {
    const handler = () => {
      const key = input.dataset.transport;
      const field = input.dataset.tfield;
      if (!trip.transports[key]) trip.transports[key] = { mode: "", cost: "", currency: trip.homeCurrency };
      trip.transports[key][field] = numericTransportFields.has(field) ? toNum(input.value) : input.value;
      save();
      renderBudget();
      if (field === "currency") renderDays(); // refresh the converted hint
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  document.querySelectorAll("[data-add-expense]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.addExpense);
      const firstCat = trip.categories[0] || "Uncategorised";
      trip.days[i].expenses.push({ desc: "", category: firstCat, amount: "", currency: trip.homeCurrency, paid: true });
      trip.days[i].open = true;
      save();
      renderDays();
    });
  });

  document.querySelectorAll("[data-exp-field]").forEach((input) => {
    const handler = () => {
      const i = Number(input.dataset.day);
      const j = Number(input.dataset.exp);
      const field = input.dataset.expField;
      trip.days[i].expenses[j][field] = field === "amount" ? toNum(input.value) : input.value;
      save();
      renderBudget();
      updateDayHeader(i);
      if (field === "currency") renderDays(); // show/hide the converted hint
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  document.querySelectorAll("[data-del-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.day);
      const j = Number(btn.dataset.delExp);
      trip.days[i].expenses.splice(j, 1);
      save();
      renderDays();
      renderBudget();
    });
  });
}

function updateDayHeader(i) {
  const head = document.querySelector(`[data-toggle="${i}"]`);
  if (!head) return;
  const day = trip.days[i];
  head.querySelector(".day-date").textContent = formatDayLabel(day.date, i, day.city);
  head.querySelector(".day-total").textContent = money(dayTotal(day));
  head.querySelector(".day-sub").textContent = day.place ? `Staying: ${day.place}` : "No accommodation set";
}

function toNum(v) {
  if (v === "" || v === null || v === undefined) return "";
  const n = Number(v);
  return Number.isFinite(n) ? n : "";
}

/* ---------- Category management ---------- */

function addCategory(name) {
  const clean = name.trim();
  if (!clean) return;
  if (clean.toLowerCase() === ACCOMMODATION.toLowerCase()) return;
  if (trip.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
  trip.categories.push(clean);
  save();
  renderBudget();
  renderTripExpenses();
  renderDays();
}

function removeCategory(name) {
  trip.categories = trip.categories.filter((c) => c !== name);
  delete trip.categoryCaps[name];
  const fallback = trip.categories[0] || "Uncategorised";
  trip.days.forEach((day) => {
    day.expenses.forEach((e) => {
      if (e.category === name) e.category = fallback;
    });
  });
  (trip.tripExpenses || []).forEach((e) => {
    if (e.category === name) e.category = fallback;
  });
  save();
  renderBudget();
  renderTripExpenses();
  renderDays();
}

/* ---------- Trip setup ---------- */

function generateTrip() {
  const start = el("start-date").value;
  const end = el("end-date").value;
  const errEl = el("setup-error");
  errEl.hidden = true;

  if (!start || !end) {
    errEl.textContent = "Please choose both a start and end date.";
    errEl.hidden = false;
    return;
  }
  if (parseDate(end) < parseDate(start)) {
    errEl.textContent = "The end date can't be before the start date.";
    errEl.hidden = false;
    return;
  }

  trip.startDate = start;
  trip.endDate = end;
  trip.days = eachDateBetween(start, end).map(makeDay);
  trip.transports = {};
  trip.groupsOpen = {};

  save();
  showPlanner();
  renderAll();
}

function showPlanner() {
  el("tab-bar").hidden = false;
  el("todo-section").hidden = false;
  el("budget-section").hidden = false;
  el("trip-expenses-section").hidden = false;
  el("itinerary-section").hidden = false;
  el("start-date").value = trip.startDate || "";
  el("end-date").value = trip.endDate || "";
  el("overall-budget").value = trip.overallBudget || "";
}

function hidePlanner() {
  el("tab-bar").hidden = true;
  el("tab-dashboard").hidden = true;
  el("tab-itinerary").hidden = true;
  el("todo-section").hidden = true;
  el("budget-section").hidden = true;
  el("trip-expenses-section").hidden = true;
  el("itinerary-section").hidden = true;
  el("start-date").value = "";
  el("end-date").value = "";
  el("overall-budget").value = "";
  el("setup-error").hidden = true;
}

function resetTrip() {
  if (!confirm("Clear this trip's dates and all expenses? (Other trips are kept.)")) return;
  const name = trip.name;
  const fresh = blankTrip(name);
  store.trips[store.activeId] = fresh;
  trip = fresh;
  save();
  hidePlanner();
  renderToolbar();
}

/* ---------- Multi-trip management ---------- */

function newTrip() {
  const name = prompt("Name this trip:", "New trip");
  if (name === null) return;
  const id = uid();
  store.trips[id] = blankTrip(name.trim() || "New trip");
  setActiveTrip(id);
  hidePlanner();
  renderToolbar();
}

function renameTrip() {
  const name = prompt("Rename trip:", trip.name);
  if (name === null) return;
  trip.name = name.trim() || trip.name;
  save();
  renderToolbar();
}

function deleteTrip() {
  const ids = Object.keys(store.trips);
  if (ids.length <= 1) {
    alert("You need at least one trip. Create another before deleting this one.");
    return;
  }
  if (!confirm(`Delete "${trip.name}"? This can't be undone.`)) return;
  delete store.trips[store.activeId];
  setActiveTrip(Object.keys(store.trips)[0]);
  switchToActive();
}

function switchToActive() {
  if (trip.startDate && trip.endDate && trip.days.length) {
    showPlanner();
  } else {
    hidePlanner();
  }
  applyBackground();
  renderAll();
  ensureRates();
}

/* ---------- Share (link + QR) ---------- */

// Rough cap on how much a QR code / URL can comfortably hold. Above this we
// still show the link, but warn that the QR may be unscannable and suggest
// Export/Import instead.
const SHARE_QR_LIMIT = 1800;

async function openShareModal() {
  const overlay = el("share-overlay");
  const status = el("share-status");
  const holder = el("qr-holder");
  holder.innerHTML = "";
  status.textContent = "Building link…";
  overlay.hidden = false;

  let url;
  try {
    // Share a copy of the active trip, tagged with its name.
    url = await TripShare.buildShareUrl({ ...trip });
  } catch (e) {
    status.textContent = "Couldn't build a share link: " + e.message;
    return;
  }

  el("share-url").value = url;

  if (url.length > SHARE_QR_LIMIT) {
    status.textContent =
      `This trip is large (${url.length} characters), so the QR code may be hard to scan. ` +
      `You can still copy the link, or use Export/Import for big trips.`;
  } else {
    status.textContent = `Link ready (${url.length} characters).`;
  }

  renderQr(holder, url);
}

function renderQr(holder, url) {
  // Preferred: the vendored qrcode-generator library (global `qrcode`).
  if (typeof qrcode === "function") {
    try {
      // typeNumber 0 = auto-size; "M" = medium error correction.
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      holder.innerHTML = qr.createImgTag(5, 8); // cell size, margin
      const img = holder.querySelector("img");
      if (img) {
        img.alt = "QR code for this trip";
        img.style.width = "220px";
        img.style.height = "220px";
      }
      return;
    } catch (e) {
      console.warn("QR lib failed, falling back", e);
    }
  }
  // Fallback: a server-rendered QR image (needs internet). If the trip is too
  // large for the image API too, the user still has the copyable link.
  const api = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" + encodeURIComponent(url);
  holder.innerHTML = `<img src="${api}" alt="QR code for this trip" width="220" height="220" />`;
}

function closeShareModal() {
  el("share-overlay").hidden = true;
}

async function copyShareLink() {
  const input = el("share-url");
  const status = el("share-status");
  try {
    await navigator.clipboard.writeText(input.value);
    status.textContent = "Link copied to clipboard.";
  } catch (e) {
    // Fallback for browsers without clipboard permission.
    input.select();
    document.execCommand("copy");
    status.textContent = "Link copied.";
  }
}

/* Handle an incoming shared trip in the URL (#trip=...). Called at startup. */
async function handleIncomingShare() {
  const incoming = await TripShare.readIncomingTrip();
  if (!incoming) return false;
  TripShare.clearShareHash();

  if (incoming.__error) {
    alert("This share link couldn't be opened: " + incoming.__error);
    return false;
  }

  const name = incoming.name || "Shared trip";
  if (!confirm(`Add the shared trip "${name}" to this device?`)) return false;

  migrateTrip(incoming); // ensure all fields exist
  const id = uid();
  store.trips[id] = incoming;
  setActiveTrip(id);
  return true;
}

/* ---------- Export / Import / Print ---------- */

function exportData() {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `travel-planner-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || !parsed.trips) throw new Error("Not a Travel Planner backup.");
      if (!confirm("Importing will replace all current trips. Continue?")) return;
      store = parsed;
      Object.values(store.trips).forEach(migrateTrip);
      if (!store.activeId || !store.trips[store.activeId]) {
        store.activeId = Object.keys(store.trips)[0] || null;
      }
      trip = store.trips[store.activeId];
      save();
      switchToActive();
      alert("Import complete.");
    } catch (e) {
      alert("Couldn't import that file: " + e.message);
    }
  };
  reader.readAsText(file);
}

/* ============================================================
   Init
   ============================================================ */

function init() {
  // Setup
  el("generate-btn").addEventListener("click", generateTrip);
  el("reset-btn").addEventListener("click", resetTrip);

  el("overall-budget").addEventListener("input", (e) => {
    trip.overallBudget = toNum(e.target.value) || 0;
    save();
    renderBudget();
  });

  el("add-category-btn").addEventListener("click", () => {
    addCategory(el("new-category").value);
    el("new-category").value = "";
  });
  el("new-category").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      addCategory(el("new-category").value);
      el("new-category").value = "";
    }
  });

  // Collapse / expand the whole Budget section
  el("budget-toggle").addEventListener("click", () => {
    trip.budgetOpen = !(trip.budgetOpen !== false);
    save();
    renderBudget();
  });

  // Collapse / expand the "By city" section
  el("city-breakdown-toggle").addEventListener("click", () => {
    trip.cityBreakdownOpen = !(trip.cityBreakdownOpen !== false);
    save();
    renderCityBreakdown();
  });

  // Whole-trip expenses: collapse/expand + add
  el("trip-expenses-toggle").addEventListener("click", () => {
    trip.tripExpensesOpen = !(trip.tripExpensesOpen !== false);
    save();
    renderTripExpenses();
  });
  el("add-trip-expense-btn").addEventListener("click", () => {
    const firstCat = trip.categories[0] || "Uncategorised";
    trip.tripExpenses.push({ desc: "", category: firstCat, amount: "", currency: trip.homeCurrency });
    trip.tripExpensesOpen = true;
    save();
    renderTripExpenses();
  });

  // To-do: collapse/expand + add
  el("todo-toggle").addEventListener("click", () => {
    trip.todoOpen = !(trip.todoOpen !== false);
    save();
    renderTodos();
  });
  el("add-todo-btn").addEventListener("click", () => {
    addTodo(el("new-todo").value);
    el("new-todo").value = "";
  });
  el("new-todo").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      addTodo(el("new-todo").value);
      el("new-todo").value = "";
    }
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.addEventListener("click", () => setTab(b.dataset.tab));
  });

  // Collapse / expand all days + city groups
  el("collapse-all-btn").addEventListener("click", () => {
    // If any day is open, collapse everything; otherwise expand everything.
    const anyOpen = trip.days.some((d) => d.open);
    trip.days.forEach((d) => (d.open = !anyOpen));
    buildSegments().forEach((seg) => {
      if (seg.city && seg.indices.length > 1) {
        trip.groupsOpen[trip.days[seg.indices[0]].date] = !anyOpen;
      }
    });
    el("collapse-all-btn").textContent = anyOpen ? "Expand all" : "Collapse all";
    save();
    renderDays();
  });

  // Toolbar: trips
  el("trip-select").addEventListener("change", (e) => {
    setActiveTrip(e.target.value);
    switchToActive();
  });
  el("new-trip-btn").addEventListener("click", newTrip);
  el("rename-trip-btn").addEventListener("click", renameTrip);
  el("delete-trip-btn").addEventListener("click", deleteTrip);

  // Toolbar: currency
  el("home-currency").addEventListener("change", (e) => {
    trip.homeCurrency = e.target.value;
    save();
    renderToolbar();
    renderBudget();
    renderTripExpenses();
    renderDays();
    ensureRates();
  });

  // Toolbar: background theme
  el("bg-theme").addEventListener("change", (e) => {
    store.bgTheme = e.target.value;
    save();
    applyBackground();
  });

  // Toolbar: share
  el("share-btn").addEventListener("click", openShareModal);
  el("share-close").addEventListener("click", closeShareModal);
  el("copy-link-btn").addEventListener("click", copyShareLink);
  el("share-overlay").addEventListener("click", (e) => {
    if (e.target === el("share-overlay")) closeShareModal(); // click backdrop to close
  });

  // Toolbar: data
  el("export-btn").addEventListener("click", exportData);
  el("import-btn").addEventListener("click", () => el("import-file").click());
  el("import-file").addEventListener("change", (e) => {
    if (e.target.files[0]) importData(e.target.files[0]);
    e.target.value = "";
  });
  el("print-btn").addEventListener("click", () => {
    // Temporarily expand collapsed sections and reveal BOTH tab panels so the
    // whole trip prints, regardless of which tab is active. Then restore.
    const prev = {
      b: trip.budgetOpen, c: trip.cityBreakdownOpen,
      t: trip.tripExpensesOpen, td: trip.todoOpen,
    };
    trip.budgetOpen = true;
    trip.cityBreakdownOpen = true;
    trip.tripExpensesOpen = true;
    trip.todoOpen = true;
    renderTodos();
    renderBudget();
    renderTripExpenses();
    // Force both panels visible for the print.
    el("tab-dashboard").hidden = false;
    el("tab-itinerary").hidden = false;
    window.print();
    // Restore collapse states and tab visibility.
    trip.budgetOpen = prev.b;
    trip.cityBreakdownOpen = prev.c;
    trip.tripExpensesOpen = prev.t;
    trip.todoOpen = prev.td;
    renderTodos();
    renderBudget();
    renderTripExpenses();
    renderTabs();
  });

  // Load store (or create a first empty trip)
  if (!loadStore()) {
    const id = uid();
    store = { trips: { [id]: blankTrip("My trip") }, activeId: id };
    save();
  }
  trip = store.trips[store.activeId];

  // If the page was opened from a share link, offer to import that trip.
  // This runs async; it may switch the active trip before first render.
  handleIncomingShare()
    .catch((e) => console.warn("share import failed", e))
    .finally(() => {
      trip = store.trips[store.activeId];
      applyBackground();
      renderToolbar();
      if (trip.startDate && trip.endDate && trip.days.length) {
        showPlanner();
        renderAll();
      } else {
        hidePlanner();
      }
      ensureRates();
    });
}

document.addEventListener("DOMContentLoaded", init);
