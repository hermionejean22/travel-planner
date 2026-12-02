/* ============================================================
   Travel Planner — state, persistence, and rendering
   ============================================================ */

const STORAGE_KEY = "travel-planner-state-v1";
const CURRENCY = "$"; // change this to use a different currency symbol

/* Default categories. "Accommodation" is special: it is filled
   automatically from each day's accommodation cost and cannot be
   removed. Everything else is user-customisable. */
const ACCOMMODATION = "Accommodation";
const TRANSPORT = "Transport"; // category inter-city transport costs are counted under

let state = {
  startDate: null,     // "YYYY-MM-DD"
  endDate: null,       // "YYYY-MM-DD"
  overallBudget: 0,
  categories: ["Food", "Transport", "Activities"], // custom categories (excludes Accommodation)
  days: [],            // [{ date, city, place, accomCost, payable, expenses: [{desc, category, amount}], open }]
  transports: {},      // { [legKey]: { mode, cost } } — legKey is the start-date of the arriving city group
  groupsOpen: {},      // { [groupKey]: bool } — collapse state for city groups, keyed by first day's date
};

/* ---------- Persistence ---------- */

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.startDate && parsed.endDate) {
      state = { ...state, ...parsed };
      // Migration: ensure new fields exist on older saved trips
      state.days = (state.days || []).map((d) => ({ city: "", payable: "", ...d }));
      if (!state.transports || typeof state.transports !== "object") state.transports = {};
      if (!state.groupsOpen || typeof state.groupsOpen !== "object") state.groupsOpen = {};
      return true;
    }
  } catch (e) {
    console.warn("Could not parse saved state", e);
  }
  return false;
}

/* ---------- Helpers ---------- */

function money(n) {
  const value = Number.isFinite(n) ? n : 0;
  return CURRENCY + value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function parseDate(str) {
  // Treat the date string as local, not UTC, to avoid off-by-one days.
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDayLabel(dateStr, index, city) {
  const d = parseDate(dateStr);
  const weekday = d.toLocaleDateString(undefined, { weekday: "short" });
  const dayNum = d.toLocaleDateString(undefined, { day: "numeric" });
  const month = d.toLocaleDateString(undefined, { month: "short" });
  // e.g. "Day 1 Wed - 30 Dec" and, with a city, "Day 1 Wed - 30 Dec - Prague"
  const base = `Day ${index + 1} ${weekday} - ${dayNum} ${month}`;
  return city && city.trim() ? `${base} - ${city.trim()}` : base;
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

/* ---------- Totals ---------- */

function dayTotal(day) {
  const accom = Number(day.accomCost) || 0;
  const expenses = day.expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  return accom + expenses;
}

function transportTotal() {
  return Object.values(state.transports || {}).reduce(
    (sum, t) => sum + (Number(t && t.cost) || 0),
    0
  );
}

function totalPayable() {
  return state.days.reduce((sum, d) => sum + (Number(d.payable) || 0), 0);
}

function categoryTotals() {
  const totals = {};
  totals[ACCOMMODATION] = 0;
  state.categories.forEach((c) => (totals[c] = 0));

  state.days.forEach((day) => {
    totals[ACCOMMODATION] += Number(day.accomCost) || 0;
    day.expenses.forEach((e) => {
      const cat = e.category || "Uncategorised";
      totals[cat] = (totals[cat] || 0) + (Number(e.amount) || 0);
    });
  });

  // Inter-city transport rolls into the Transport category (created if absent).
  const trans = transportTotal();
  if (trans > 0) totals[TRANSPORT] = (totals[TRANSPORT] || 0) + trans;

  return totals;
}

function grandTotal() {
  return state.days.reduce((sum, d) => sum + dayTotal(d), 0) + transportTotal();
}

/* ============================================================
   Rendering
   ============================================================ */

const el = (id) => document.getElementById(id);

function renderAll() {
  renderBudget();
  renderDays();
}

function renderBudget() {
  const spent = grandTotal();
  const budget = Number(state.overallBudget) || 0;
  const remaining = budget - spent;
  const percent = budget > 0 ? (spent / budget) * 100 : 0;

  el("total-spent").textContent = money(spent);
  el("budget-remaining").textContent = money(remaining);
  el("budget-remaining").style.color = remaining < 0 ? "var(--bad)" : "var(--ink)";
  el("budget-percent").textContent = (budget > 0 ? Math.round(percent) : 0) + "%";
  el("still-to-pay").textContent = money(totalPayable());

  const fill = el("progress-fill");
  fill.style.width = Math.min(percent, 100) + "%";
  if (percent > 100) fill.style.background = "var(--bad)";
  else if (percent > 80) fill.style.background = "var(--warn)";
  else fill.style.background = "var(--good)";

  // Category breakdown
  const totals = categoryTotals();
  const breakdown = el("category-breakdown");
  breakdown.innerHTML = "";
  const maxCat = Math.max(1, ...Object.values(totals));

  Object.entries(totals).forEach(([name, amount]) => {
    const row = document.createElement("div");
    row.className = "cat-row";

    const isRemovable = name !== ACCOMMODATION;
    row.innerHTML = `
      <span class="cat-name">${escapeHtml(name)}</span>
      <span class="cat-amount">${money(amount)}</span>
      ${isRemovable
        ? `<button class="btn icon small" data-remove-cat="${escapeHtml(name)}" title="Remove category">✕</button>`
        : `<span></span>`}
      <div class="cat-bar"><div class="cat-bar-fill" style="width:${(amount / maxCat) * 100}%"></div></div>
    `;
    breakdown.appendChild(row);
  });

  breakdown.querySelectorAll("[data-remove-cat]").forEach((btn) => {
    btn.addEventListener("click", () => removeCategory(btn.dataset.removeCat));
  });
}

/* Build ordered segments: consecutive days sharing the same non-empty
   city are one group; days with no city (or a different city from the
   previous day) start a new segment. Order is preserved. */
function buildSegments() {
  const segments = [];
  state.days.forEach((day, index) => {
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

function dayCardHtml(day, index) {
  const placeText = day.place ? `Staying: ${escapeHtml(day.place)}` : "No accommodation set";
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
              <span class="currency">${CURRENCY}</span>
              <input type="number" min="0" step="1" placeholder="Cost / night" data-field="accomCost" data-day="${index}" value="${day.accomCost ?? ""}" />
            </span>
          </div>
          <div class="accom-row payable-row">
            <label class="inline-label">Of that, still payable to hostel
              <span class="input-wrap">
                <span class="currency">${CURRENCY}</span>
                <input type="number" min="0" step="1" placeholder="0" data-field="payable" data-day="${index}" value="${day.payable ?? ""}" />
              </span>
            </label>
          </div>
        </div>

        <div class="field-block">
          <label>Other expenses this day</label>
          <div class="expense-list" data-expense-list="${index}"></div>
          <div class="expense-add-row">
            <button class="btn small" data-add-expense="${index}">+ Add expense</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function transportLegHtml(legKey, fromCity, toCity) {
  const leg = state.transports[legKey] || { mode: "", cost: "" };
  return `
    <div class="transport-leg">
      <span class="transport-arrow">🚆</span>
      <div class="transport-fields">
        <span class="transport-route">${escapeHtml(fromCity)} → ${escapeHtml(toCity)}</span>
        <div class="transport-inputs">
          <input type="text" placeholder="Train, bus, flight…" data-transport="${escapeAttr(legKey)}" data-tfield="mode" value="${escapeAttr(leg.mode || "")}" />
          <span class="input-wrap">
            <span class="currency">${CURRENCY}</span>
            <input type="number" min="0" step="1" placeholder="Cost" data-transport="${escapeAttr(legKey)}" data-tfield="cost" value="${leg.cost ?? ""}" />
          </span>
        </div>
      </div>
    </div>
  `;
}

function renderDays() {
  const list = el("days-list");
  list.innerHTML = "";

  const segments = buildSegments();

  segments.forEach((seg, segIndex) => {
    // Transport leg at a segment boundary. Consecutive same-city days are one
    // segment, so this never appears within a city. Show it whenever at least
    // one side has a city (skip only blank → blank, which isn't a real journey).
    const prev = segments[segIndex - 1];
    if (prev && (prev.city || seg.city)) {
      const legKey = state.days[seg.indices[0]].date; // keyed by arrival day's date
      const fromLabel = prev.city || "(unplanned)";
      const toLabel = seg.city || "(unplanned)";
      list.insertAdjacentHTML("beforeend", transportLegHtml(legKey, fromLabel, toLabel));
    }

    const daysHtml = seg.indices.map((i) => dayCardHtml(state.days[i], i)).join("");

    // A multi-day city group gets a collapsible wrapper; a lone day renders bare.
    if (seg.city && seg.indices.length > 1) {
      const groupTotal = seg.indices.reduce((sum, i) => sum + dayTotal(state.days[i]), 0);
      const first = state.days[seg.indices[0]];
      const last = state.days[seg.indices[seg.indices.length - 1]];
      const range = `${shortDate(first.date)} – ${shortDate(last.date)}`;
      const groupKey = first.date;
      const isOpen = state.groupsOpen[groupKey] !== false; // default open
      const openClass = isOpen ? " open" : "";
      list.insertAdjacentHTML(
        "beforeend",
        `
        <div class="city-group${openClass}">
          <div class="city-head" data-group="${escapeAttr(groupKey)}">
            <span class="chevron">▶</span>
            <div class="city-title">
              <span class="city-name">${escapeHtml(seg.city)}</span>
              <span class="city-sub">${seg.indices.length} nights · ${range}</span>
            </div>
            <span class="city-total">${money(groupTotal)}</span>
          </div>
          <div class="city-body">${daysHtml}</div>
        </div>
      `
      );
    } else {
      list.insertAdjacentHTML("beforeend", daysHtml);
    }
  });

  // Attach expense sub-lists for every day card now in the DOM.
  state.days.forEach((day, index) => {
    const container = list.querySelector(`[data-expense-list="${index}"]`);
    if (container) renderExpenses(container, index, day);
  });

  wireDayEvents();
}

function shortDate(dateStr) {
  const d = parseDate(dateStr);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function renderExpenses(container, dayIndex, day) {
  container.innerHTML = "";
  if (day.expenses.length === 0) {
    const note = document.createElement("p");
    note.className = "muted-note";
    note.textContent = "No expenses yet.";
    container.appendChild(note);
    return;
  }

  day.expenses.forEach((exp, expIndex) => {
    const options = state.categories
      .map((c) => `<option value="${escapeAttr(c)}" ${c === exp.category ? "selected" : ""}>${escapeHtml(c)}</option>`)
      .join("");

    const item = document.createElement("div");
    item.className = "expense-item";
    item.innerHTML = `
      <input type="text" placeholder="Description" value="${escapeAttr(exp.desc || "")}"
             data-exp-field="desc" data-day="${dayIndex}" data-exp="${expIndex}" />
      <select data-exp-field="category" data-day="${dayIndex}" data-exp="${expIndex}">
        ${options}
      </select>
      <span class="input-wrap">
        <span class="currency">${CURRENCY}</span>
        <input type="number" min="0" step="1" placeholder="0" value="${exp.amount ?? ""}"
               data-exp-field="amount" data-day="${dayIndex}" data-exp="${expIndex}" style="width:90px" />
      </span>
      <button class="btn icon small" data-del-exp="${expIndex}" data-day="${dayIndex}" title="Remove">✕</button>
    `;
    container.appendChild(item);
  });
}

/* ---------- small HTML-escaping helpers ---------- */
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str);
}

/* ============================================================
   Event wiring
   ============================================================ */

function wireDayEvents() {
  // Toggle a day card open/closed
  document.querySelectorAll("[data-toggle]").forEach((head) => {
    head.addEventListener("click", () => {
      const i = Number(head.dataset.toggle);
      state.days[i].open = !state.days[i].open;
      save();
      renderDays();
    });
  });

  // Toggle a city group open/closed
  document.querySelectorAll("[data-group]").forEach((head) => {
    head.addEventListener("click", () => {
      const key = head.dataset.group;
      state.groupsOpen[key] = state.groupsOpen[key] === false ? true : false;
      save();
      renderDays();
    });
  });

  // Day fields (city, place, accomCost, payable)
  const numericDayFields = new Set(["accomCost", "payable"]);
  document.querySelectorAll("[data-field]").forEach((input) => {
    input.addEventListener("input", () => {
      const i = Number(input.dataset.day);
      const field = input.dataset.field;
      state.days[i][field] = numericDayFields.has(field) ? toNum(input.value) : input.value;
      save();
      renderBudget(); // keeps total spent + "still to pay" live
      updateDayHeader(i); // live heading (incl. city text) without losing focus
    });
    // City changes affect grouping/transport legs — re-group when the user commits.
    if (input.dataset.field === "city") {
      input.addEventListener("change", () => renderDays());
    }
  });

  // Inter-city transport legs
  const numericTransportFields = new Set(["cost"]);
  document.querySelectorAll("[data-transport]").forEach((input) => {
    input.addEventListener("input", () => {
      const key = input.dataset.transport;
      const field = input.dataset.tfield;
      if (!state.transports[key]) state.transports[key] = { mode: "", cost: "" };
      state.transports[key][field] = numericTransportFields.has(field)
        ? toNum(input.value)
        : input.value;
      save();
      renderBudget(); // transport cost feeds the overall budget + Transport category
    });
  });

  // Add expense
  document.querySelectorAll("[data-add-expense]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.addExpense);
      const firstCat = state.categories[0] || "Uncategorised";
      state.days[i].expenses.push({ desc: "", category: firstCat, amount: "" });
      state.days[i].open = true;
      save();
      renderDays();
    });
  });

  // Edit expense fields
  document.querySelectorAll("[data-exp-field]").forEach((input) => {
    const handler = () => {
      const i = Number(input.dataset.day);
      const j = Number(input.dataset.exp);
      const field = input.dataset.expField;
      state.days[i].expenses[j][field] = field === "amount" ? toNum(input.value) : input.value;
      save();
      renderBudget();
      updateDayHeader(i);
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  // Delete expense
  document.querySelectorAll("[data-del-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.day);
      const j = Number(btn.dataset.delExp);
      state.days[i].expenses.splice(j, 1);
      save();
      renderDays();
      renderBudget();
    });
  });
}

function updateDayHeader(i) {
  // Refresh the date heading (incl. city), the total, and the "staying" subtitle
  const head = document.querySelector(`[data-toggle="${i}"]`);
  if (!head) return;
  const day = state.days[i];
  head.querySelector(".day-date").textContent = formatDayLabel(day.date, i, day.city);
  head.querySelector(".day-total").textContent = money(dayTotal(day));
  const sub = head.querySelector(".day-sub");
  sub.textContent = day.place ? `Staying: ${day.place}` : "No accommodation set";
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
  const exists = state.categories.some((c) => c.toLowerCase() === clean.toLowerCase());
  if (exists) return;
  state.categories.push(clean);
  save();
  renderAll();
}

function removeCategory(name) {
  state.categories = state.categories.filter((c) => c !== name);
  // Reassign any expenses that used this category to the first remaining one
  const fallback = state.categories[0] || "Uncategorised";
  state.days.forEach((day) => {
    day.expenses.forEach((e) => {
      if (e.category === name) e.category = fallback;
    });
  });
  save();
  renderAll();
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

  const dates = eachDateBetween(start, end);
  state.startDate = start;
  state.endDate = end;
  state.days = dates.map((date) => ({
    date,
    city: "",
    place: "",
    accomCost: "",
    payable: "",
    expenses: [],
    open: false,
  }));
  state.transports = {};
  state.groupsOpen = {};

  save();
  showPlanner();
  renderAll();
}

function showPlanner() {
  el("budget-section").hidden = false;
  el("itinerary-section").hidden = false;
  // Prefill the setup inputs so the user sees current trip
  el("start-date").value = state.startDate || "";
  el("end-date").value = state.endDate || "";
  el("overall-budget").value = state.overallBudget || "";
}

function resetTrip() {
  if (!confirm("Start over? This clears your current trip and all expenses.")) return;
  localStorage.removeItem(STORAGE_KEY);
  state = {
    startDate: null,
    endDate: null,
    overallBudget: 0,
    categories: ["Food", "Transport", "Activities"],
    days: [],
    transports: {},
    groupsOpen: {},
  };
  el("budget-section").hidden = true;
  el("itinerary-section").hidden = true;
  el("start-date").value = "";
  el("end-date").value = "";
  el("overall-budget").value = "";
  el("setup-error").hidden = true;
}

/* ============================================================
   Init
   ============================================================ */

function init() {
  el("generate-btn").addEventListener("click", generateTrip);
  el("reset-btn").addEventListener("click", resetTrip);

  el("overall-budget").addEventListener("input", (e) => {
    state.overallBudget = toNum(e.target.value) || 0;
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

  if (load()) {
    showPlanner();
    renderAll();
  }
}

document.addEventListener("DOMContentLoaded", init);
