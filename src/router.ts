import { onLang, t } from './i18n';
import { nav, SECTION_IDS } from './nav';

/**
 * Pages du site : l'accueil (le scroll des projets, src/nav.ts), About (src/about/aboutView.ts, à /about),
 * Projects (l'arbre, src/projects/projectsView.ts, à /projects) et les pages case (src/cases/caseView.ts,
 * à /projects/formula-one, /projects/longtemps et /projects/take-care ; la page NDA à /projects/nda).
 * On change de page sans recharger (history.pushState) : le header, le dock, la musique et la 3D restent.
 * Les classes is-about, is-projects et is-case sur <html> masquent les pages de l'accueil (base.css) et leur 3D
 * (stage.site). En ligne, vercel.json renvoie ces adresses sur index.html (lien direct, rechargement).
 */
export type Page = 'home' | 'about' | 'projects' | 'case';

/** Cases qui ont leur page (/projects/<id>). */
const CASES = ['formula-one', 'longtemps', 'take-care', 'nda'];
const CASE_TITLES: Record<string, string> = { 'formula-one': 'Formula One', longtemps: 'Longtemps', 'take-care': 'Take Care', nda: 'NDA' };

function fromPath(): { page: Page; id: string | null } {
  const path = location.pathname.replace(/\/+$/, '');
  if (path === '/about') return { page: 'about', id: null };
  if (path === '/projects') return { page: 'projects', id: null };
  const m = /^\/projects\/([a-z0-9-]+)$/.exec(path);
  if (m && CASES.includes(m[1])) return { page: 'case', id: m[1] };
  return { page: 'home', id: null };
}

const start = fromPath();
export let page: Page = start.page;
/** Le case affiché (page 'case'). */
export let caseId: string | null = start.id;

const listeners: ((p: Page) => void)[] = [];

/** Appelé à chaque changement de page (pas tout de suite : lire `page` pour la page de départ). */
export function onPage(fn: (p: Page) => void): void {
  listeners.push(fn);
}

const NAME = 'Designer With A Monstera';
const TITLES: Record<Page, () => string> = {
  home: () => NAME,
  about: () => `${t('nav.about')} — ${NAME}`,
  projects: () => `${t('nav.projects')} — ${NAME}`,
  case: () => `${CASE_TITLES[caseId ?? ''] ?? 'Case'} — ${NAME}`,
};
const setTitle = () => (document.title = TITLES[page]());

function apply(): void {
  setTitle();
  const root = document.documentElement.classList;
  root.toggle('is-about', page === 'about');
  root.toggle('is-projects', page === 'projects');
  root.toggle('is-case', page === 'case');
  nav.suspended = page !== 'home'; // le scroll de l'accueil ne bouge plus derrière les autres pages
  const current = page === 'about' ? '.nav-about' : page === 'projects' || page === 'case' ? '.nav-projects' : null;
  for (const link of document.querySelectorAll('.nav-about, .nav-projects')) {
    if (current && link.matches(current)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const fn of listeners) fn(page);
}

function pathOf(next: Page, id: string | null): string {
  if (next === 'about') return `/about${location.search}`;
  if (next === 'projects') return `/projects${location.search}`;
  if (next === 'case') return `/projects/${id}${location.search}`;
  const section = SECTION_IDS[nav.section];
  return `/${location.search}${section ? `#${section}` : ''}`;
}

/** Va sur une page (ajoute une entrée dans l'historique : le bouton retour du navigateur y revient). */
export function go(next: Page, id: string | null = null): void {
  if (next === page && id === caseId) return;
  page = next;
  caseId = next === 'case' ? id : null;
  history.pushState(null, '', pathOf(next, caseId));
  apply();
}

export function initRouter(): void {
  onLang(setTitle);
  window.addEventListener('popstate', () => {
    const p = fromPath();
    if (p.page === page && p.id === caseId) return;
    page = p.page;
    caseId = p.id;
    apply();
  });
  if (page !== 'home') apply();
}
