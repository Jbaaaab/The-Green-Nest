import type { Localized } from '../i18n';
import media from '../works/media.generated.json';

const gap = (n: number) => ' '.repeat(n);

/** Ce que montre la miniature qui s'ouvre au survol d'un fruit. */
export type Card =
  | { kind: 'video'; video: string; poster: string }
  | { kind: 'image'; image: string }
  | { kind: 'flat'; color: string }
  | { kind: 'mosaic' };

/**
 * Les 5 fruits de l'arbre (page Projects), dans l'ordre des numéros ; positions et coins : config.projects.fruits.
 * Textes du DA, ligne par ligne : la première est le titre. Les grands trous sont voulus, en français comme en
 * anglais ; COMING SOON reste en anglais. Une ligne trop longue pour le bloc (480 px au plus) passe à la ligne
 * dans son trou.
 * Le cinquième est sous NDA : aucun nom, aucune image, aucun indice (le dépôt est public).
 */
export type Fruit = {
  number: number;
  name: string; // pour les lecteurs d'écran
  lines: Localized<string[]>;
  page?: string; // a sa page (/projects/<page>) ; sinon il n'est pas mûr : il se secoue au clic
  soon?: boolean; // COMING SOON (pour les lecteurs d'écran)
  card: Card;
};

const soon = (title: string): Localized<string[]> => ({ en: [title, 'COMING SOON'], fr: [title, 'COMING SOON'] });

export const REST: Localized<string[]> = {
  en: [`MONEY DOESN’T GROW${gap(10)}ON TREES`, 'BUT MY PROJECTS DO', 'SO PICK ONE'],
  fr: [`L’ARGENT NE POUSSE PAS${gap(10)}SUR LES ARBRES`, 'MES PROJETS SI', 'ALORS SERS-TOI'],
};

export const FRUITS: Fruit[] = [
  {
    number: 1,
    name: 'Formula One',
    lines: {
      en: ['FORMULA ONE', `A FULL REBRAND${gap(10)}FOR DIGITAL`, 'AND LIVE TV PRODUCTION', `MADE BY FANS WITH LOVE${gap(10)}AND SICKNESS`],
      fr: ['FORMULA ONE', `UN REBRANDING COMPLET${gap(10)}POUR LE DIGITAL`, 'ET LA TV EN DIRECT', `FAIT PAR DES FANS AVEC AMOUR${gap(10)}ET MALADIE`],
    },
    page: 'formula-one',
    card: { kind: 'video', ...media.projects.formulaOne },
  },
  { number: 2, name: 'Born To Standout', lines: soon('BORN TO STANDOUT'), soon: true, card: { kind: 'image', image: media.projects.btso.image } },
  {
    number: 3,
    name: 'Longtemps',
    lines: {
      en: ['LONGTEMPS', 'AN EXPERIMENTAL MUSIC VIDEO', `FOR THE BAND “LUCA”${gap(10)}ALL MADE IN 3D`],
      fr: ['LONGTEMPS', 'UN CLIP EXPÉRIMENTAL', `POUR LE GROUPE «\u00a0LUCA\u00a0»${gap(10)}TOUT EN 3D`],
    },
    page: 'longtemps',
    card: { kind: 'video', ...media.projects.longtemps },
  },
  {
    number: 4,
    name: 'Take Care Beauty',
    // Le texte du projet sur l'accueil (une ligne trop longue passe à la ligne dans un de ses trous).
    lines: {
      en: ['TAKE CARE BEAUTY', 'A SANRIO-LICENSED BEAUTY BRAND', `I’VE BEEN${gap(10)}ART DIRECTING AND CRAFTING FOR THEM${gap(8)}FOR A YEAR`],
      fr: ['TAKE CARE BEAUTY', 'UNE MARQUE BEAUTÉ SOUS LICENCE SANRIO', `J’Y FAIS${gap(10)}LA DIRECTION ARTISTIQUE ET LES CRÉAS${gap(8)}DEPUIS UN AN`],
    },
    page: 'take-care',
    card: { kind: 'video', ...media.projects.takeCare },
  },
  {
    number: 5,
    name: 'NDA',
    lines: {
      en: ['NDA', `I’D LOVE TO TELL YOU${gap(10)}BUT I SIGNED A PAPER`],
      fr: ['NDA', `J’AIMERAIS BIEN T’EN PARLER${gap(10)}MAIS J’AI SIGNÉ UN PAPIER`],
    },
    card: { kind: 'mosaic' },
  },
];
