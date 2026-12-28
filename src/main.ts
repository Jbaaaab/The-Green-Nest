import '@fontsource/epilogue/latin-700.css';
import '@fontsource/epilogue/latin-800.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/works.css';
import './styles/footer.css';

import { config } from './config';
import { FooterView } from './footer/footerView';
import { nav } from './nav';
import { initRouter, onPage, page } from './router';
import { initHeader } from './ui/header';
import { initClock } from './ui/clock';
import { startLoader } from './ui/loader';
import { initMusicPlayer } from './ui/musicPlayer';
import { tint } from './ui/tint';
import { WorksView } from './works/worksView';

// Écran de chargement : il suit les étapes (événements stage:module et stage:ready, plus bas et dans landing.ts).
startLoader();
initHeader();
initClock();
initMusicPlayer(document.querySelector<HTMLElement>('.music'));

// Pages projets : on y accède en scrollant depuis l'accueil. Construites tout de suite si on arrive
// par un lien direct (#take-care…), sinon dès que le navigateur a fini d'afficher l'accueil.
nav.init();
if (import.meta.env.DEV) Object.assign(window, { __nav: nav }); // pour les tests
const main = document.querySelector('main')!;

// Page About (/about, src/router.ts) : construite à sa première ouverture (module chargé à ce moment-là).
initRouter();
let about: Promise<unknown> | null = null;
const openAbout = () => {
  about ??= import('./about/aboutView')
    .then(({ AboutView }) => new AboutView(document.querySelector('.page')!))
    .catch((err) => console.error('About indisponible :', err));
};
if (page === 'about') openAbout();
onPage((p) => p === 'about' && openAbout());

// Page Projects (/projects) : l'arbre et ses fruits, construite à sa première ouverture.
let projects: Promise<unknown> | null = null;
const openProjects = () => {
  projects ??= import('./projects/projectsView')
    .then(({ ProjectsView }) => new ProjectsView(document.querySelector('.page')!))
    .catch((err) => console.error('Projects indisponible :', err));
};
if (page === 'projects') openProjects();
onPage((p) => p === 'projects' && openProjects());

// Pages case (/projects/formula-one, /projects/longtemps) : construites à leur première ouverture.
let cases: Promise<unknown> | null = null;
const openCases = () => {
  cases ??= import('./cases/caseView')
    .then(({ CaseView }) => new CaseView(document.querySelector('.page')!))
    .catch((err) => console.error('Case indisponible :', err));
};
if (page === 'case') openCases();
onPage((p) => p === 'case' && openCases());

// La bague derrière la bio, en négatif au-dessus du canvas : sur mobile seulement (choix du DA,
// config.ring.behindText). Les jumeaux en négatif existent partout, mais ne s'affichent qu'avec la classe.
const behind = config.ring.behindText;
if (behind.desktop || behind.mobile) {
  tint(main, 'div');
  const mobile = window.matchMedia('(max-width: 767px)');
  const apply = () => document.documentElement.classList.toggle('ring-behind', mobile.matches ? behind.mobile : behind.desktop);
  apply();
  mobile.addEventListener('change', apply);
}

const buildWorks = () => {
  new WorksView(main, () => document.querySelector('.trail'));
  new FooterView(main); // le footer, tout en bas du scroll
};
if (nav.section > 0) buildWorks();
else if ('requestIdleCallback' in window) requestIdleCallback(buildWorks, { timeout: 1500 });
else setTimeout(buildWorks, 800);

// La 3D (Three.js) est chargée après le premier affichage du texte.
const canvas = document.querySelector<HTMLCanvasElement>('.stage');
if (canvas) {
  window.addEventListener(
    'load',
    () => {
      import('./scene/landing')
        .then(({ initLanding3D }) => {
          window.dispatchEvent(new Event('stage:module'));
          return initLanding3D(canvas);
        })
        .catch((err) => {
          console.error('3D indisponible :', err);
          window.dispatchEvent(new Event('stage:ready')); // l'écran de chargement n'attend pas une 3D qui ne viendra pas
        });
    },
    { once: true },
  );
}
