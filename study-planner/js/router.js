// router.js — tiny hash-based router.
// Routes:
//   #/                   -> dashboard
//   #/subject/:id        -> subject page
//   #/settings           -> settings

const handlers = new Set();

/** Parse the current hash into { name, params }. */
export function currentRoute() {
  const hash = location.hash || '#/';
  const path = hash.replace(/^#/, '');
  const parts = path.split('/').filter(Boolean); // e.g. ['subject', 'abc']

  if (parts.length === 0) return { name: 'dashboard', params: {} };
  if (parts[0] === 'settings') return { name: 'settings', params: {} };
  if (parts[0] === 'subject' && parts[1]) {
    return { name: 'subject', params: { id: parts[1] } };
  }
  return { name: 'dashboard', params: {} };
}

/** Programmatic navigation. */
export function navigate(hash) {
  if (location.hash === hash) {
    // Force a re-render even if the hash is unchanged.
    for (const fn of handlers) fn();
  } else {
    location.hash = hash;
  }
}

/** Register a callback fired on every route change. Returns unsubscribe. */
export function onRouteChange(fn) {
  handlers.add(fn);
  return () => handlers.delete(fn);
}

window.addEventListener('hashchange', () => {
  // Scroll to top on navigation.
  window.scrollTo(0, 0);
  for (const fn of handlers) fn();
});
