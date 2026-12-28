import { config } from '../config';
import { onLang, tr, type Localized } from '../i18n';
import { Glow } from '../works/glow';
import worksMedia from '../works/media.generated.json';
import { PROJECTS } from '../works/projects';
import { CasePage, Piece, VideoWindow, lazyImg, pageLink, storyPiece, topPieces, type Metrics } from './casePage';
import media from './media.generated.json';

/**
 * Page TAKE CARE (/projects/take-care) : la maquette Figma (TAKE CARE.png, 1440 × 8636) au pixel, sur le gabarit de
 * Longtemps. En haut, le case (vidéo verticale : entière au milieu du grand cadre, floue derrière), le texte du projet
 * et le bouton vert ; puis le feed Instagram dans son téléphone, ses quatre annotations et leurs traits verts (tracés
 * au scroll), et les visuels de la marque (photos, vidéos en boucle), éparpillés comme sur la maquette, avec le halo
 * des fenêtres du site.
 * Positions mesurées sur l'export de la maquette (px de maquette, coin haut-gauche ; textes : haut des capitales).
 * Les visuels posés à 60 px sont ramenés sur la marge du grand cadre (61), le tapis roulant sur son bord droit (1381).
 * Textes : fautes corrigées (WITH, ALTERNATING, CAROUSEL, THERE’S, HAS, MY MELODY, CINNAMOROLL…), retours à la ligne
 * de la maquette ; traductions à relire par le DA.
 */

type Shot = { key: string; x: number; y: number; w: number; h: number; video?: boolean; halo?: boolean };
type Image = { src: string; w: number; h: number };
type Video = { video: string; poster: string; w: number; h: number };

const IMAGES = media.takeCare.images as Record<string, Image>;
const VIDEOS = media.takeCare.videos as Record<string, Video>;
const L = (en: string[], fr: string[]): Localized<string[]> => ({ en, fr });
const INSTAGRAM = PROJECTS.find((p) => p.id === 'take-care')!.link!;

// Les visuels, dans l'ordre de la maquette (le téléphone est l'image du feed, à l'échelle 1 ; sans halo : il est
// détouré).
const SHOTS: Shot[] = [
  { key: 'feed', x: 479, y: 1128, w: 482, h: 857, halo: false },
  { key: '05-1', x: 625, y: 2342, w: 669, h: 836 },
  { key: 'tickets-v2', x: 61, y: 2522, w: 497, h: 892, video: true },
  { key: '03-cut', x: 692, y: 3235, w: 521, h: 759, video: true },
  { key: '02', x: 61, y: 3471, w: 496, h: 619, video: true },
  { key: 'airdrop', x: 1027, y: 4042, w: 354, h: 628 },
  { key: '3-1-1', x: 86, y: 4356, w: 696, h: 869 },
  { key: 'corporate-guuuurl-v2', x: 834, y: 4718, w: 371, h: 669, video: true },
  { key: 'kuromi', x: 208, y: 5324, w: 371, h: 669, video: true },
  { key: 'take-care-saint-valentin-v2', x: 720, y: 5435, w: 588, h: 1048, video: true },
  { key: 'dsc3276-1', x: 61, y: 6062, w: 430, h: 651 },
  { key: 'stop-mo-trousse', x: 799, y: 6536, w: 582, h: 1037, video: true },
  { key: 'kuromi-1', x: 539, y: 6636, w: 219, h: 328 },
  { key: 'miffy', x: 276, y: 6751, w: 219, h: 331 },
  { key: 'take-care-de-paques', x: 61, y: 7186, w: 669, h: 1194, video: true },
  { key: 'whatsinmybag', x: 898, y: 7626, w: 315, h: 561, video: true },
];
const FEED = SHOTS[0];

// Textes : [lignes, x du bloc, haut des capitales] ; x 720 : centré sur la page.
const TEXTS: [Localized<string[]>, number, number][] = [
  [
    L(
      ['PRODUCT-CENTRIC BEAUTY SHOT, WITH LOTS OF', 'TEXTURE, AND A SERIOUS ISSUE OF BLENDING'],
      ['BEAUTY SHOT CENTRÉ SUR LE PRODUIT, AVEC', 'PLEIN DE TEXTURE, ET UN SÉRIEUX DÉFI D’INTÉGRATION'],
    ),
    61,
    1228,
  ],
  [
    L(
      ['LOTS OF UGC CONTENT, SO THERE’S AN ISSUE', 'WITH KEEPING ART DIRECTION STRAIGHT WITH', 'EXTERNAL HUMAN-BASED CONTENT'],
      ['BEAUCOUP DE CONTENU UGC, DONC UN', 'VRAI DÉFI : GARDER UNE DIRECTION', 'ARTISTIQUE NETTE AVEC DES CONTENUS', 'HUMAINS EXTERNES'],
    ),
    1065,
    1469,
  ],
  [
    L(
      ['PACKSHOT OF A WHOLE PRODUCT RANGE,', 'INCLUDING MIXING DIFFERENT LICENSES AND', 'STUFF'],
      ['PACKSHOT DE TOUTE UNE GAMME,', 'EN MÉLANGEANT PLUSIEURS LICENCES', 'ET TOUT ÇA'],
    ),
    61,
    1655,
  ],
  [L(['PLAYFUL CAROUSEL BASED ON CHILDHOOD', 'GAMES'], ['CARROUSEL LUDIQUE INSPIRÉ DES JEUX', 'D’ENFANCE']), 1065, 1678],
  [
    L(
      [
        'TAKE CARE HAS A VERY BRIGHT AND COLORFUL ART DIRECTION, WITH VERY FEW TEXTURES. THAT',
        'MEANS WE’VE BEEN ALTERNATING BETWEEN CLEAR “HERO” VISUALS, SUCH AS BEAUTY SHOTS OR',
        'PACKSHOTS, AND UGC REELS OR STATICS TO BRING HUMANS UPFRONT',
      ],
      [
        'TAKE CARE A UNE DIRECTION ARTISTIQUE TRÈS LUMINEUSE ET COLORÉE, AVEC TRÈS PEU DE TEXTURES.',
        'DU COUP, ON A ALTERNÉ ENTRE DES VISUELS «\u00a0HÉROS\u00a0» BIEN NETS, COMME DES BEAUTY SHOTS OU DES',
        'PACKSHOTS, ET DES REELS OU DES POSTS UGC POUR METTRE L’HUMAIN EN AVANT',
      ],
    ),
    720,
    2027,
  ],
  [
    L(
      ['A VERY FUN AND BIZARRE PROJECT AT FIRST, BECAUSE I WASN’T THE MOST UP TO DATE ON BEAUTY', 'BRANDS, BUT IT ENDED UP BEING REALLY COOL.'],
      ['UN PROJET TRÈS FUN ET UN PEU BIZARRE AU DÉBUT, PARCE QUE JE N’ÉTAIS PAS LE PLUS CALÉ EN MARQUES', 'DE BEAUTÉ, MAIS ÇA A FINI PAR ÊTRE VRAIMENT COOL.'],
    ),
    86,
    4317,
  ],
  [
    L(
      ['I ALSO GOT TO LEARN', 'PLENTY OF HELLO KITTY’S', 'FRIENDS’ NAMES, LIKE KUROMI,', 'MY MELODY, CINNAMOROLL, AND', 'STUFF LIKE THAT. I NOW HAVE', 'MORE KNOWLEDGE. COOL.'],
      ['J’AI AUSSI APPRIS', 'LES NOMS DE PLEIN D’AMIS', 'DE HELLO KITTY, COMME KUROMI,', 'MY MELODY, CINNAMOROLL, ET', 'TOUT ÇA. MAINTENANT, J’AI', 'PLUS DE CULTURE. COOL.'],
    ),
    543,
    6536,
  ],
  [
    L(
      ['EACH “SERIES” HAS ITS', 'OWN TONE, WHICH WE’VE', 'BEEN FITTING INTO TAKE', 'CARE’S BRAND GUIDELINES'],
      ['CHAQUE «\u00a0SÉRIE\u00a0» A SON', 'PROPRE TON, QU’ON A FAIT', 'RENTRER DANS LA CHARTE', 'DE TAKE CARE'],
    ),
    543,
    7026,
  ],
  [
    L(
      ['I WAS FOCUSED ON ART DIRECTION FOR THIS PROJECT, BUT THE', 'WHOLE MANAGEMENT STUFF WAS HANDLED BY GUST AGENCY.'],
      ['SUR CE PROJET, JE M’OCCUPAIS DE LA DIRECTION ARTISTIQUE, MAIS TOUTE', 'LA PARTIE GESTION ÉTAIT ASSURÉE PAR L’AGENCE GUST.'],
    ),
    758,
    8207,
  ],
];

// Le texte du ton, dans la colonne étroite à droite de la vidéo Hello Kitty : son bas reste sur celui de la vidéo
// (maquette : dernière ligne finie à 3997), quel que soit son nombre de lignes.
const TONE = L(
  ['TAKE CARE HAS A', 'SUPER PLAYFUL', 'TONE, SO WE’VE', 'BEEN USING THE', 'CODES OF CUTENESS', 'AND KID GAMES TO', 'LIGHT IT ALL UP,', 'ESPECIALLY WITH', 'ANIMATION AND', 'STOP MOTION'],
  ['TAKE CARE A', 'UN TON SUPER', 'LUDIQUE, ALORS', 'ON A REPRIS LES', 'CODES DU MIGNON', 'ET DES JEUX', 'D’ENFANTS POUR', 'ÉGAYER TOUT ÇA,', 'SURTOUT AVEC', 'L’ANIMATION ET LE', 'STOP MOTION'],
);
const TONE_X = 1233;
const TONE_BOTTOM = 3997;

// Traits verts : du texte au visuel du feed qu'il décrit ; points de 4 px. À gauche, le point du texte suit la fin
// d'une de ses lignes (follow : texte, ligne, écart ; maquette : sous la fin de la 2e ligne du premier, 38 px après
// celle du troisième), pour rester à sa place quelle que soit la langue. À droite, 10 px avant le bloc.
type Callout = { a: [number, number]; b: [number, number]; follow?: [number, number, number] };
const CALLOUTS: Callout[] = [
  { a: [366, 1261.5], b: [549.3, 1325.7], follow: [0, 1, 0] },
  { a: [1056.2, 1470.8], b: [872.8, 1534.8] },
  { a: [392, 1673.9], b: [575.3, 1697.4], follow: [2, 1, 38] },
  { a: [1056.2, 1697.5], b: [872.7, 1674] },
];
const SVG = 'http://www.w3.org/2000/svg';
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Visuel : vidéo (fenêtre noire et halo, comme les vidéos du site) ou image (halo aux couleurs de l'image). */
function shotPiece(s: Shot): Piece {
  const p = new Piece('tc__shot', { x: s.x, y: s.y, w: s.w, h: s.h });
  p.reveal = true;
  if (s.video) {
    new VideoWindow(p, VIDEOS[s.key]);
    return p;
  }
  const img = lazyImg(IMAGES[s.key].src);
  img.className = 'case__img';
  p.inner.append(img);
  if (s.halo !== false) {
    p.el.classList.add('case__win');
    const glow = new Glow(p.inner);
    p.laidOut = (q, m) => glow.resize(q.w, q.h, m.u);
    img.addEventListener('load', () => glow.paint(img));
  }
  return p;
}

/** Texte au fer à gauche (x : bord gauche du bloc), centré sur mobile comme le récit. */
function notePiece(text: Localized<string[]>, x: number, y: number): Piece {
  const p = storyPiece(text, y);
  if (x !== 720) {
    p.el.classList.add('case__text--left');
    p.rect.x = x;
    p.rect.w = 1440 - 61 - x;
  }
  p.reveal = true;
  return p;
}

/**
 * Les traits des annotations : une pièce de la hauteur du téléphone (même twist au scroll : les points restent sur
 * leurs visuels). Ils se tracent du texte vers le feed pendant que le téléphone monte (config.cases.callouts).
 */
function calloutsPiece(): Piece {
  const x0 = 355;
  const p = new Piece('tc__callouts', { x: x0, y: FEED.y, w: 1070 - x0, h: FEED.h });
  p.mobile = 'skip';
  p.twist = true;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${p.rect.w} ${p.rect.h}`);
  svg.setAttribute('aria-hidden', 'true');
  const dot = (cx: number, cy: number) => {
    const c = document.createElementNS(SVG, 'circle');
    c.setAttribute('r', '2');
    place(c, cx, cy);
    return c;
  };
  const place = (c: SVGCircleElement, cx: number, cy: number) => {
    c.setAttribute('cx', String(cx));
    c.setAttribute('cy', String(cy));
    c.style.transformOrigin = `${cx}px ${cy}px`;
  };
  const parts = CALLOUTS.map(({ a, b }) => {
    const [x1, y1, x2, y2] = [a[0] - x0, a[1] - FEED.y, b[0] - x0, b[1] - FEED.y];
    const line = document.createElementNS(SVG, 'line');
    Object.entries({ x1, y1, x2, y2, pathLength: 1 }).forEach(([k, v]) => line.setAttribute(k, String(v)));
    const from = dot(x1, y1);
    const to = dot(x2, y2);
    svg.append(line, from, to);
    return { line, from, to };
  });
  p.inner.append(svg);
  // Points qui suivent la fin d'une ligne : largeur de la ligne mesurée dans la police du récit (Epilogue Bold 14 px :
  // px de maquette), à chaque changement de langue.
  const measure = document.createElement('canvas').getContext('2d')!;
  const follow = () => {
    measure.font = '700 14px Epilogue';
    CALLOUTS.forEach(({ a, follow: f }, i) => {
      if (!f) return;
      const [text, x] = TEXTS[f[0]];
      const ax = x + measure.measureText(tr(text)[f[1]]).width + f[2] - x0;
      parts[i].line.setAttribute('x1', String(ax));
      place(parts[i].from, ax, a[1] - FEED.y);
    });
  };
  void document.fonts.ready.then(follow);
  onLang(follow);
  const { from, to, stagger } = config.cases.callouts;
  let lastKey = '';
  p.frame = (c) => {
    const raw = c.reduced ? 1 : (from * c.m.H - (c.top + p.h / 2)) / ((from - to) * c.m.H);
    const progs = parts.map((_, i) => (c.reduced ? 1 : clamp01(raw * (1 + stagger * (parts.length - 1)) - i * stagger)));
    const key = progs.map((v) => v.toFixed(3)).join();
    if (key === lastKey) return;
    lastKey = key;
    parts.forEach(({ line, from: a, to: b }, i) => {
      line.style.strokeDashoffset = String(1 - progs[i]);
      a.classList.toggle('is-on', progs[i] > 0);
      b.classList.toggle('is-on', progs[i] >= 1);
    });
  };
  return p;
}

export function buildTakeCare(): CasePage {
  const project = PROJECTS.find((p) => p.id === 'take-care')!;
  const page = new CasePage('take-care', { en: 'Take Care — case', fr: 'Take Care — case' });

  // Le haut : le case dans le grand cadre (vertical : entier au milieu, flou derrière ; lien vers l'Instagram de la
  // marque), le texte de l'accueil, le bouton vert.
  const [frame, ptext, button] = topPieces(
    project,
    worksMedia.takeCare.main,
    { href: INSTAGRAM, label: { en: 'Take Care on Instagram (new tab)', fr: 'Take Care sur Instagram (nouvel onglet)' } },
    true,
  );
  page.add(frame);
  page.addNegative(ptext);
  page.add(button);

  const shots = SHOTS.map(shotPiece);
  shots[0].mobile = 'solo'; // le téléphone, seul au milieu (assez grand pour voir le feed)
  shots[0].mobileW = 0.72;

  const texts = TEXTS.map(([text, x, y]) => notePiece(text, x, y));
  const tone = notePiece(TONE, TONE_X, TONE_BOTTOM - 140);
  tone.place = (m: Metrics, q: Piece) => m.H / 2 + (TONE_BOTTOM - config.cases.anchor) * m.u - q.h;

  // Fin : les liens (vers l'arbre, le case suivant), sous le dernier visuel ; bas de page de la maquette.
  const { end } = config.cases;
  const pageEnd = 8636;
  const linksY = pageEnd - end.bottom - 18;
  const links = new Piece('case__links', { x: 0, y: linksY, w: 1440, h: 18 });
  links.kind = 'text';
  links.mobile = 'text';
  links.inner.append(
    pageLink({ en: 'BACK TO THE TREE', fr: 'RETOUR À L’ARBRE' }, '/projects', 'projects'),
    pageLink({ en: 'NEXT CASE: FORMULA ONE', fr: 'CASE SUIVANT : FORMULA ONE' }, '/projects/formula-one', 'case', 'formula-one'),
  );
  page.end = pageEnd;

  page.add(...shots, calloutsPiece(), ...texts, tone, links);
  return page;
}
