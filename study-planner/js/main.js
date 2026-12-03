// main.js — app entry: wire router + store to the DOM, re-render on changes.
import { subscribe } from './store.js';
import { currentRoute, onRouteChange } from './router.js';
import { clear } from './utils.js';
import { Dashboard } from './pages/dashboard.js';
import { SubjectPage } from './pages/subject.js';
import { Settings } from './pages/settings.js';

const root = document.getElementById('app');

function render() {
  const route = currentRoute();
  let view;
  switch (route.name) {
    case 'subject':
      view = SubjectPage(route.params.id);
      break;
    case 'settings':
      view = Settings();
      break;
    case 'dashboard':
    default:
      view = Dashboard();
      break;
  }

  clear(root);
  root.appendChild(view);
  updateActiveNav(route.name);
}

function updateActiveNav(name) {
  const links = document.querySelectorAll('.app-header__navlink');
  links.forEach((a) => {
    const isSettings = a.getAttribute('href') === '#/settings';
    const active =
      (name === 'settings' && isSettings) ||
      (name !== 'settings' && !isSettings);
    a.classList.toggle('is-active', active);
  });
}

// Re-render whenever state changes or the route changes.
subscribe(render);
onRouteChange(render);

// Initial paint.
render();
