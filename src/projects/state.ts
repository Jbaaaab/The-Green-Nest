import { onPage, page } from '../router';

/**
 * État partagé entre la page Projects (le texte et les fruits cliquables, ./projectsView.ts) et sa 3D (l'arbre,
 * src/scene/projectsScene.ts).
 */
export const projectsState = {
  /** Fruit survolé (souris, clavier, premier tap), -1 : aucun. */
  hovered: -1,
  /** Dernier clic sur chaque fruit pas encore mûr (performance.now(), ms) : il se secoue sur sa tige. */
  shakes: [0, 0, 0, 0, 0],
  /** Début de l'arrivée (performance.now(), ms ; -1 : pas encore, ou page fermée) : l'arbre pousse à partir de là. */
  openedAt: -1,
  /** L'arbre est construit (la 3D le signale) : l'arrivée l'attend. */
  treeReady: false,
};

const TREE_WAIT = 2500; // ms : sans 3D, le texte arrive quand même

// À chaque ouverture, l'arbre repousse : après l'écran de chargement si on arrive directement, et une fois l'arbre
// construit (à la première ouverture, le module 3D se charge et l'arbre se calcule : l'arrivée était presque finie
// quand il s'affichait).
let frame = 0;
function open(): void {
  projectsState.hovered = -1;
  projectsState.openedAt = -1;
  cancelAnimationFrame(frame);
  let since = -1;
  const tick = () => {
    if (page !== 'projects') return;
    const loaded = document.documentElement.classList.contains('is-loaded');
    if (loaded && since < 0) since = performance.now();
    if (!loaded || (!projectsState.treeReady && performance.now() - since < TREE_WAIT)) {
      frame = requestAnimationFrame(tick);
      return;
    }
    projectsState.openedAt = performance.now();
  };
  tick();
}

onPage((p) => {
  if (p === 'projects') open();
  else {
    projectsState.openedAt = -1;
    projectsState.hovered = -1;
  }
});
if (page === 'projects') open();
