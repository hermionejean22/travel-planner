// utils.js — small DOM & formatting helpers.

/**
 * Create a DOM element.
 * @param {string} tag
 * @param {object} [attrs] - attributes; `class`, `dataset`, `on*` event handlers, `style` object supported.
 * @param {(Node|string)[]|Node|string} [children]
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') {
      node.className = value;
    } else if (key === 'dataset') {
      for (const [dk, dv] of Object.entries(value)) node.dataset[dk] = dv;
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(node.style, value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'html') {
      node.innerHTML = value;
    } else {
      node.setAttribute(key, value);
    }
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const kid of kids) {
    if (kid == null || kid === false) continue;
    node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return node;
}

/** Clear all children of a node. */
export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/** Format an ISO date (yyyy-mm-dd) into a friendly, local string. */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Days until a due date; negative means overdue. Null if no date. */
export function daysUntil(iso) {
  if (!iso) return null;
  const due = new Date(iso + 'T00:00:00');
  if (Number.isNaN(due.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

/** A short relative hint like "Today", "Tomorrow", "3 days", "2 days overdue". */
export function dueHint(iso) {
  const d = daysUntil(iso);
  if (d == null) return '';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return '1 day overdue';
  if (d < 0) return `${-d} days overdue`;
  return `in ${d} days`;
}

/**
 * Pick black or white text for readability against a hex background.
 * @param {string} hex - e.g. "#43a047"
 */
export function contrastText(hex) {
  const c = hex.replace('#', '');
  const full =
    c.length === 3
      ? c.split('').map((x) => x + x).join('')
      : c.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  // Relative luminance (sRGB approximation).
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#1a1a1a' : '#ffffff';
}

/** Default palette offered when creating a subject. */
export const PALETTE = [
  '#1e88e5', '#8e24aa', '#43a047', '#fb8c00',
  '#e53935', '#00897b', '#3949ab', '#d81b60',
  '#6d4c41', '#546e7a', '#f4511e', '#00acc1',
];
