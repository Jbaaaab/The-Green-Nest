import { config } from '../config';
import { onLang, tr, type Localized } from '../i18n';
import { Glow } from '../works/glow';
import { lazyVideo } from '../works/lazyVideo';
import { PROJECTS } from '../works/projects';
import { CasePage, Piece, VideoWindow, lazyImg, pageLink, topPieces, type Metrics } from './casePage';
import media from './media.generated.json';

/**
 * Page FORMULA ONE (/projects/formula-one), d'après le draft du DA (F1.png, 1440 × 18 121, comme l'ancien case) :
 * le haut sur le blanc (le case, le récit, les trois affiches), puis un grand panneau sombre aux coins arrondis
 * (logo, couleurs, typo, habillages TV, classements, transitions, mockups, la vidéo entière, les crédits).
 * Marges et espacements uniformisés (demande du DA) : grille de 8 colonnes du grand cadre, écarts de
 * config.cases.f1.space ; chaque bloc est posé sous le précédent (Piece.place), à écart fixe, quelle que soit la
 * longueur des textes (anglais ou français).
 * Notes du draft : « SCROLL QUI TOURNE » sous la vidéo (un SCROLL dont les lettres tournent) ; « marquer un vrai temps
 * pour chaque [affiche] pour qu'on puisse remarquer le texte » (les trois affiches de l'ancien case, une à une, avec un
 * arrêt du scroll sur chacune).
 */

type Img = { src: string; w: number; h: number };
type Vid = { video: string; poster: string; w: number; h: number };
const F = media.formulaOne;
const IMAGES = F.images as Record<string, Img>;
const VIDEOS = F.videos as Record<string, Vid>;
const C = config.cases.f1;
const S = C.space;
const L = (en: string, fr: string): Localized => ({ en, fr });
const same = (s: string): Localized => ({ en: s, fr: s });

// Grille du draft : 8 colonnes de 143,125 px (gouttière 25) dans le grand cadre (x 61 → 1381).
const PITCH = 168.125;
const colX = (i: number) => 61 + i * PITCH;
const span = (n: number) => n * 143.125 + (n - 1) * 25;
const FRAME = { x: 61, w: 1320 };
const COL = { x: colX(1), w: span(6) }; // colonne du récit (colonnes 2 à 7)
const MID = FRAME.x + FRAME.w / 2;
const RIGHT = FRAME.x + FRAME.w;

type Place = NonNullable<Piece['place']>;
type Ref = Piece | Piece[];
const bottomOf = (ref: Ref) => Math.max(...(Array.isArray(ref) ? ref : [ref]).map((q) => q.y + q.h));
/** Sous une pièce (ou la plus basse d'une rangée), à `gap` px de maquette. */
const below = (ref: Ref, gap: number): Place => (m) => bottomOf(ref) + gap * m.u;
/** Centrée en hauteur sur une pièce de sa rangée. */
const centerOn = (ref: Piece): Place => (_, p) => ref.y + (ref.h - p.h) / 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Pièces dans l'ordre de la page (l'ordre sert aussi à la lecture sur mobile). */
class Flow {
  readonly pieces: Piece[] = [];
  private n = 1000; // après le grand cadre et le bouton
  add<T extends Piece>(p: T, place?: Place): T {
    p.order = ++this.n;
    if (place) p.place = place;
    this.pieces.push(p);
    return p;
  }
}

// ---------- Textes (draft du DA ; fautes corrigées d'après l'ancien case quand il les avait déjà corrigées) ----------

const T = {
  nowadays: L(
    'NOWADAYS, FORMULA ONE HAS ENCOUNTERED A HUGE POPULARITY GAIN. IF IN THE PAST, F1 WAS A SPORT THAT WAS HISTORICALLY NICHE, IT WENT VIRAL AND DEMOCRATIZED ITSELF A LOT THROUGH THE PAST YEARS, ESPECIALLY THANKS TO THE DIFFERENT PROGRAMS THAT PUT THE LIGHT ON THIS SPORT.',
    'AUJOURD’HUI, LA FORMULE 1 CONNAÎT UN ÉNORME GAIN DE POPULARITÉ. SI LA F1 A LONGTEMPS ÉTÉ UN SPORT DE NICHE, ELLE EST DEVENUE VIRALE ET S’EST BEAUCOUP DÉMOCRATISÉE CES DERNIÈRES ANNÉES, NOTAMMENT GRÂCE AUX DIFFÉRENTS PROGRAMMES QUI ONT MIS CE SPORT EN LUMIÈRE.',
  ),
  which: L('WHICH MEANS :', 'CE QUI VEUT DIRE :'),
  whichText: L(
    'SO AS F1 GREW POPULAR, IT BECAME A REAL POP CULTURE OBJECT. STILL, ITS VISUAL UNIVERSE STAYED REALLY MECHANICAL AND NICHE. TO RETHINK THIS ARTISTIC UNIVERSE AND TO TURN IT INTO A MORE APPROACHABLE AND CONTEMPORARY AND MOSTLY, MORE LIFESTYLE AND APPEALING TO NEWCOMERS; WAS, FOR US, THE KEY ISSUE OF THIS WORK. BY EMBRACING THE TECHNICAL IMAGINARY, AND TRANSFORMING IT TO SOMETHING MORE DESIRABLE, WE WANT THE FORMULA ONE TO TURN TO SOMETHING MORE... DESIRABLE, EMOTIONAL, AND NEARLY “MODE”; WHILE KEEPING ITS MECHANICAL ROOTS.',
    'LA F1 EST DONC DEVENUE UN VRAI OBJET DE POP CULTURE. POURTANT, SON UNIVERS VISUEL EST RESTÉ TRÈS MÉCANIQUE ET DE NICHE. REPENSER CET UNIVERS ARTISTIQUE POUR LE RENDRE PLUS ACCESSIBLE ET CONTEMPORAIN, ET SURTOUT PLUS LIFESTYLE ET ATTIRANT POUR LES NOUVEAUX VENUS : C’ÉTAIT, POUR NOUS, TOUT L’ENJEU DE CE TRAVAIL. EN EMBRASSANT L’IMAGINAIRE TECHNIQUE ET EN LE TRANSFORMANT EN QUELQUE CHOSE DE PLUS DÉSIRABLE, ON VEUT QUE LA FORMULE 1 DEVIENNE QUELQUE CHOSE DE PLUS... DÉSIRABLE, ÉMOTIONNEL, PRESQUE « MODE », TOUT EN GARDANT SES RACINES MÉCANIQUES.',
  ),
  so: L('SOOOO...', 'DOOONC...'),
  soText: L('WE CREATED A NEW VISUAL LANGUAGE FOR THE NEXT SEASON. AND WE MADE IT SICK', 'ON A CRÉÉ UN NOUVEAU LANGAGE VISUEL POUR LA PROCHAINE SAISON. ET ON L’A RENDU DINGUE'),
  tradition: L(
    'BETWEEN TRADITION, AND MODERNITY... I GUESS\nKEEPING A SIMILAR TYPE OF LOGO, WHILE CREATING A MASTERCLASS WITH WHAT WE HAVE',
    'ENTRE TRADITION ET MODERNITÉ... J’IMAGINE\nGARDER UN LOGO DU MÊME GENRE, TOUT EN FAISANT UNE MASTERCLASS AVEC CE QU’ON A',
  ),
  colors: L('COOOLORS', 'COOOULEURS'),
  colorsSub: L('BECAUSE COOL KIDS LOVE A GOOD COLOR PALETTE', 'PARCE QUE LES COOL KIDS ADORENT UNE BONNE PALETTE'),
  why: L('WHYYY ?', 'POURQUOIII ?'),
  whyText: L(
    'WE MOSTLY USE GRADIENTS RATHER THAN COLORS, IN ORDER TO EXPRESS MOVEMENT AND TEXTURE. IT’S ALSO REALLY EFFICIENT IN SPORT IN GENERAL.',
    'ON UTILISE SURTOUT DES DÉGRADÉS PLUTÔT QUE DES APLATS, POUR EXPRIMER LE MOUVEMENT ET LA TEXTURE. C’EST AUSSI TRÈS EFFICACE DANS LE SPORT EN GÉNÉRAL.',
  ),
  but: L('BUUTTTT', 'MAAAIS'),
  butText: L(
    'WE WANT THE WHOLE VISUAL TO BE VERY INSTINCTIVE AND VISUAL, SO WE WANT OUR ASSETS TO TAKE DIFFERENT COLORS TO MATCH THE SITUATION. SO WE DEVELOPED A DESIGN SYSTEM THAT USES MOSTLY THE COLORS RIGHT ABOVE, BUT ALSO, SOME VERY PRECISE COLOR/GRADIENT THAT WILL TAKE COVER FEW ASSETS, BASED ON SITUATION, F1 TEAM....',
    'ON VEUT QUE TOUT LE VISUEL SOIT TRÈS INSTINCTIF, DONC NOS ASSETS CHANGENT DE COULEUR SELON LA SITUATION. ON A DÉVELOPPÉ UN DESIGN SYSTEM QUI UTILISE SURTOUT LES COULEURS JUSTE AU-DESSUS, MAIS AUSSI DES COULEURS ET DES DÉGRADÉS TRÈS PRÉCIS QUI HABILLENT CERTAINS ASSETS, SELON LA SITUATION, L’ÉCURIE....',
  ),
  system: L('COLOR SYSTEM', 'SYSTÈME DE COULEURS'),
  systemSub: L('HOW DO WE USE THESE COLORS WE JUST CREATED BASICALLY', 'COMMENT ON UTILISE LES COULEURS QU’ON VIENT DE CRÉER, EN GROS'),
  type: L('TYPEFACE', 'TYPO'),
  typeSub: L('CAUSE TYPOS ARE SO COOL OK BUT WHAT DO WE DO ABOUT IT', 'PARCE QUE LES TYPOS C’EST TROP COOL OK MAIS ON EN FAIT QUOI'),
  display: same('DISPLAY'),
  displaySub: L('NOW IT’S OFFICIALLY THE FUN PART', 'MAINTENANT, C’EST OFFICIELLEMENT LA PARTIE FUN'),
  lowerThird: same('LOWER THIRD'),
  radio: same('RADIO COMM'),
  pit: same('PIT TIME'),
  fia: same('FIA NOTIFICATION'),
  facts: same('RACE FACTS'),
  leaderboard: same('LEADERBOARD'),
  map: L('MAP', 'CARTE'),
  screen: L('SCREEN', 'ÉCRAN'),
  grid: L('STARTING GRID / HEAD TO HEAD', 'GRILLE DE DÉPART / FACE-À-FACE'),
  standings: same('CLASSEMENT'),
  driver: same('FICHE PILOTE'),
  transition: same('TRANSITION'),
  flat: L('FLAT TRANSITION', 'TRANSITION À PLAT'),
  lap: L('LAP TRANSITION', 'TRANSITION DE TOUR'),
  mockups: same('MOCKUPS'),
  show: L('THE WHOLE SHOW', 'LE SHOW EN ENTIER'),
  credits: L(
    'THIS PROJECT WAS MADE IN COLLABORATION WITH MAXENCE AUBERT AND MATHIS COURVILLIERS\nIN ONLY THREE DAYS. GO SEE THEIR WORK !',
    'CE PROJET A ÉTÉ FAIT AVEC MAXENCE AUBERT ET MATHIS COURVILLIERS\nEN SEULEMENT TROIS JOURS. ALLEZ VOIR LEUR TRAVAIL !',
  ),
};

// Les trois affiches (« Thinking process » de l'ancien case) et leurs légendes.
const POSTERS: { slug: string; caption: Localized }[] = [
  {
    slug: 'frame-gp',
    caption: L(
      'GP EXPLORER - A FRENCH EVENT THAT ORGANIZED RACES BETWEEN STREAMERS, THAT HAS THE RECORD OF THE MOST VIEWED EVENT IN FRANCE ON TWITCH',
      'GP EXPLORER - UN ÉVÉNEMENT FRANÇAIS QUI A ORGANISÉ DES COURSES ENTRE STREAMERS, ET QUI DÉTIENT LE RECORD DE L’ÉVÉNEMENT LE PLUS VU EN FRANCE SUR TWITCH',
    ),
  },
  {
    slug: 'frame-f1-netflix',
    caption: L(
      'THE FORMULA ONE NETFLIX SHOW, THAT WAS LAUNCHED IN 2019, BROUGHT A LOT OF PEOPLE INTO F1',
      'LA SÉRIE NETFLIX SUR LA FORMULE 1, LANCÉE EN 2019, A FAIT ENTRER BEAUCOUP DE MONDE DANS LA F1',
    ),
  },
  {
    slug: 'frame-film-f1',
    caption: L(
      'THE F1 FILM WITH BRAD PITT, THAT GENERATED MORE THAN 600M USD IN THE WORLD, FOR A REAL SERIOUS AMOUNT OF PEOPLE SEEING IT.',
      'LE FILM F1 AVEC BRAD PITT, QUI A RAPPORTÉ PLUS DE 600 MILLIONS DE DOLLARS DANS LE MONDE : UN NOMBRE VRAIMENT SÉRIEUX DE GENS L’ONT VU.',
    ),
  },
];

// Les trois logos (un par jour) et leurs textes.
const DAYS: { slug: string; tag: Localized; text: Localized }[] = [
  {
    slug: 'logo-f1',
    tag: L('RACE DAY', 'JOUR DE COURSE'),
    text: L(
      'WE KEEP THE LOGO ALMOST THE SAME, BUT WE DOUBLE IT WITH A LAYER THAT ADDS SOME PRESENCE TO IT, AND MAKE IT MORE IMPACTFUL.',
      'ON GARDE LE LOGO PRESQUE TEL QUEL, MAIS ON LE DOUBLE D’UN CALQUE QUI LUI DONNE DE LA PRÉSENCE, ET LE REND PLUS PERCUTANT.',
    ),
  },
  {
    slug: 'logo-qualif',
    tag: L('QUALIFICATION DAY', 'JOUR DES QUALIFS'),
    text: L(
      'FOR EACH DAY, WE HAVE DESIGNED A BRAND NEW COLOR, IN ORDER TO MAKE IT LOOK SIMPLE IF YOU’RE WATCHING F1 FOR THE FIRST TIME.',
      'POUR CHAQUE JOUR, ON A CRÉÉ UNE COULEUR TOUTE NEUVE, POUR QUE TOUT RESTE SIMPLE SI TU REGARDES LA F1 POUR LA PREMIÈRE FOIS.',
    ),
  },
  {
    slug: 'logo-tryout',
    tag: L('TRYOUT DAY', 'JOUR DES ESSAIS'),
    text: L(
      'WE’VE KEPT A STRONG RED FOR RACE DAY, WE CHOSE A PURPLE FOR QUALIFYING, AND A LIGHT BLUE FOR TRYOUT, IN ORDER TO CREATE A COMPLEMENTARY PALETTE',
      'ON A GARDÉ UN ROUGE FORT POUR LA COURSE, CHOISI UN VIOLET POUR LES QUALIFS ET UN BLEU CLAIR POUR LES ESSAIS, POUR CRÉER UNE PALETTE COMPLÉMENTAIRE',
    ),
  },
];

// La palette (noms et valeurs du draft) ; dégradés relevés sur le draft, de gauche à droite.
const PALETTE: { name: string; hex: string; bg: string; dark?: boolean }[] = [
  { name: 'NOIR', hex: '131210', bg: '#131210' },
  { name: 'GRIS', hex: 'C7C7C5', bg: '#fff', dark: true },
  { name: 'ROUGE', hex: 'FE3218', bg: 'linear-gradient(90deg, #fe3218 0%, #fa2019 26%, #e71719 41%, #c11319 56%, #ad1018 64%, #b01018 71%, #c51318 79%, #ee1819 94%, #fe1a19 100%)' },
  { name: 'VIOLET', hex: '6557FF', bg: 'linear-gradient(90deg, #6456fe 0%, #5447e2 26%, #4439c8 41%, #2e24a3 56%, #241a91 64%, #261c93 71%, #3227a4 79%, #493ec7 94%, #5347d4 100%)' },
  { name: 'BLEU', hex: '4EBBDB', bg: 'linear-gradient(90deg, #4ebada 0%, #51b3d1 26%, #4397b7 41%, #266388 56%, #184a71 64%, #12446c 71%, #144e78 79%, #1a6591 94%, #1d6e9b 100%)' },
];

// Le système de couleurs, par groupes (bandes et dégradés relevés sur le draft : hauts reflets métalliques, ou
// dégradés de gauche à droite). Hauteur : 43 pour les couleurs du système, 34 pour les situations et les écuries.
type Bar = { name: string; bg: string; dark?: boolean };
const v = (...stops: string[]) => `linear-gradient(180deg, ${stops.join(', ')})`;
const hz = (...stops: string[]) => `linear-gradient(90deg, ${stops.join(', ')})`;
const SYSTEM: { h: number; bars: Bar[] }[] = [
  {
    h: 43,
    bars: [
      { name: 'PRINCIPAL', bg: v('#ff3417 0%', '#f21424 25%', '#a90e19 50%', '#d91418 75%', '#fe1918 93%', '#a51616 100%') },
      { name: 'CORPS', bg: v('#6b6b6b 0%', '#fcfcfc 5%', '#ededec 25%', '#dbdbd9 50%', '#cacac8 75%', '#c7c7c5 94%', '#555 100%') },
    ],
  },
  {
    h: 43,
    bars: [
      { name: 'TRY OUT', bg: hz('#4dbbdb 0%', '#54bedc 18%', '#5cc3df 33%', '#49a2c1 41%', '#0d3c66 71%', '#114a76 79%', '#2075a4 100%') },
      { name: 'QUALIF', bg: hz('#6456fe 0%', '#594ceb 18%', '#4e42da 33%', '#4439c8 41%', '#261c93 71%', '#3228a5 79%', '#5247d4 100%') },
    ],
  },
  {
    h: 34,
    bars: [
      { name: 'YELLOW FLAG', bg: v('#fde953 0%', '#f2db33 15%', '#ebd21e 25%', '#ac9b1d 50%', '#a4962c 75%', '#c2b12e 85%', '#dfcb30 94%', '#645c1d 100%') },
      { name: 'SAFETY CAR', bg: v('#4a4a4a 0%', '#6c6c6c 6%', '#646464 25%', '#6b6b6b 50%', '#6f6f6f 75%', '#5f5f5f 85%', '#4f4f4f 94%', '#454545 100%') },
    ],
  },
  {
    h: 34,
    bars: [
      { name: 'ALPINE', bg: hz('#01a4ee 0%', '#1db2f5 41%', '#33bcfa 71%', '#48c6fe 100%') },
      { name: 'REDBULL', bg: v('#3c9ffe 0%', '#3394f1 25%', '#2a89e5 50%', '#1f7ed8 75%', '#1976cf 94%', '#154e86 100%') },
      { name: 'RACING BULLS', bg: hz('#5794ff 0%', '#629bff 41%', '#6aa0ff 71%', '#72a5ff 100%') },
      { name: 'WILLIAMS', bg: v('#1f7ae1 0%', '#1d86fc 6%', '#1880f7 25%', '#1079f0 50%', '#0771e8 75%', '#026ce4 94%', '#0454ae 100%') },
      { name: 'MERCEDES', bg: v('#334c48 0%', '#90feed 6%', '#74fde7 25%', '#4afbdf 50%', '#25fad9 75%', '#08f8d2 94%', '#0b6759 100%') },
      { name: 'ASTON MARTIN', bg: hz('#009c6e 0%', '#01b882 41%', '#02ce92 71%', '#03e19f 100%') },
    ],
  },
  {
    h: 34,
    bars: [
      { name: 'HAAS', bg: hz('#dfe1e2 0%', '#e9eaeb 41%', '#f1f2f2 71%', '#f8f8f8 100%'), dark: true },
      { name: 'CADILLAC', bg: hz('#aaaaad 0%', '#c0c0c1 41%', '#d0d0d1 71%', '#e0e0e0 100%') },
      { name: 'MCLAREN', bg: v('#e19350 0%', '#fea353 6%', '#ff9a42 25%', '#ff8e2c 50%', '#ff8317 75%', '#ff7b06 94%', '#c35e05 100%') },
      { name: 'FERRARI', bg: v('#4c191f 0%', '#ff3048 6%', '#ff2640 25%', '#ff1934 50%', '#fe0c28 75%', '#fe0220 94%', '#6a0b16 100%') },
      { name: 'AUDI', bg: hz('#fe0101 0%', '#ff1919 41%', '#ff2c2c 71%', '#fe3d3d 100%') },
    ],
  },
];

// ---------- Pièces ----------

/** Texte (retours à la ligne naturels, centré ou au fer à gauche) ; « \n » force un retour. */
function text(content: Localized, x: number, w: number, cls = '', tag = 'p'): Piece {
  const p = new Piece(`f1__text ${cls}`, { x, y: 0, w, h: 14 }, tag);
  p.kind = 'text';
  p.mobile = 'text';
  const render = () => {
    p.inner.replaceChildren(...tr(content).split('\n').map((line) => Object.assign(document.createElement('span'), { className: 'f1__line', textContent: line })));
  };
  render();
  onLang(render);
  p.reveal = true;
  return p;
}

/** Petit titre blanc centré (au-dessus d'un visuel), ou légende (Epilogue fin) sous un visuel. */
const label = (t: Localized) => text(t, FRAME.x, FRAME.w, 'f1__label', 'h3');
const caption = (t: Localized, x: number, w: number, cls = '') => text(t, x, w, `f1__cap ${cls}`);

/** Étiquette verte ou rose, dessinée comme le bouton « PROJET + ». */
function chip(t: Localized, tone: 'green' | 'pink' = 'green'): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = `f1__chip f1__chip--${tone}`;
  const render = () => (s.textContent = tr(t));
  render();
  onLang(render);
  return s;
}

/** Titre de section : étiquette verte centrée et sa phrase dessous (blanc, sur le panneau). */
function heading(tag: Localized, sub?: Localized): Piece {
  const p = new Piece('f1__head', { x: FRAME.x, y: 0, w: FRAME.w, h: 36 }, 'h2');
  p.kind = 'text';
  p.mobile = 'text';
  p.inner.append(chip(tag));
  if (sub) {
    const s = document.createElement('span');
    s.className = 'f1__sub';
    const render = () => (s.textContent = tr(sub));
    render();
    onLang(render);
    p.inner.append(s);
  }
  p.reveal = true;
  return p;
}

/** Étiquette seule, posée à gauche d'un texte ou d'un logo. */
function sideChip(t: Localized, tone: 'green' | 'pink', x: number): Piece {
  const p = new Piece('f1__side', { x, y: 0, w: span(2), h: 18 }, 'div');
  p.kind = 'text';
  p.mobile = 'text';
  p.inner.append(chip(t, tone));
  p.reveal = true;
  return p;
}

/** Ligne « étiquette + texte » (WHICH MEANS, SOOOO, WHYYY, BUUTTTT) : étiquette colonne 2, texte colonnes 3 à 7. */
function sideRow(flow: Flow, after: Place, tag: Localized, tone: 'green' | 'pink', body: Localized, light: boolean): Piece[] {
  const x = colX(2);
  const b = flow.add(text(body, x, colX(6) + span(1) - x, `f1__text--left${light ? ' f1--light' : ''}`), after);
  // Les capitales de l'étiquette (3 px sous son haut) sur celles de la 1re ligne du texte.
  const t = flow.add(sideChip(tag, tone, colX(1)), (m) => b.y - 3 * m.u);
  t.order = b.order - 0.5;
  return [t, b];
}

/** Image (largeur en px de maquette, hauteur selon l'image). */
function pic(slug: string, x: number, w: number, cls = ''): Piece {
  const im = IMAGES[slug];
  const p = new Piece(`f1__pic ${cls}`, { x, y: 0, w, h: (w * im.h) / im.w });
  const img = lazyImg(im.src);
  img.className = 'case__img';
  p.inner.append(img);
  p.reveal = true;
  return p;
}

/** Animation : écran (fond noir et halo, comme les vidéos du site) ou élément flottant (son fond noir se fond dans
 * le panneau, sans cadre : bandeaux, radios). */
function anim(slug: string, x: number, w: number, float = false): Piece {
  const vid = VIDEOS[slug];
  const p = new Piece(float ? 'f1__anim f1__anim--float' : 'f1__anim', { x, y: 0, w, h: (w * vid.h) / vid.w });
  p.mobile = 'full';
  if (float) {
    const box = document.createElement('div');
    box.className = 'case__media';
    const video = lazyVideo(vid.video, vid.poster, 1);
    video.setAttribute('aria-hidden', 'true');
    box.append(video);
    p.inner.append(box);
  } else new VideoWindow(p, vid);
  p.reveal = true;
  return p;
}

/** Les trois affiches : la page s'arrête, elles montent une à une (arrêt du scroll sur chacune, le temps de lire). */
function postersPiece(): Piece {
  const pw = 383;
  const ph = 521; // affiche du draft
  const capH = 42; // trois lignes
  const total = ph + S.tight + capH;
  const p = new Piece('f1__posters', { x: MID - pw / 2, y: 0, w: pw, h: total });
  p.mobile = 'full';
  p.pin = (POSTERS.length - 1) * C.posters.step;
  p.pauses = POSTERS.map((_, i) => i / (POSTERS.length - 1));
  const stack = document.createElement('div');
  stack.className = 'f1__stack';
  stack.style.height = `${(ph / total) * 100}%`;
  const imgs = POSTERS.map((item, i) => {
    const img = lazyImg(IMAGES[item.slug].src);
    img.className = 'f1__poster';
    if (i) img.style.transform = 'translate3d(0, 100%, 0)';
    stack.append(img);
    return img;
  });
  const caps = document.createElement('div');
  caps.className = 'f1__pcaps';
  caps.style.top = `${((ph + S.tight) / total) * 100}%`;
  const lines = POSTERS.map((item, i) => {
    const c = document.createElement('p');
    c.className = 'f1__pcap';
    const render = () => (c.textContent = tr(item.caption));
    render();
    onLang(render);
    if (i) c.style.opacity = '0';
    caps.append(c);
    return c;
  });
  p.inner.append(stack, caps);
  let last = -1;
  p.frame = (c, q) => {
    const f = q.progress * (POSTERS.length - 1);
    if (f === last) return;
    last = f;
    imgs.forEach((img, k) => {
      // L'affiche suivante monte et recouvre la précédente, qui s'assombrit un peu.
      if (k > 0) img.style.transform = `translate3d(0, ${((1 - smooth(clamp01(f - (k - 1)))) * 100).toFixed(2)}%, 0)`;
      if (k < imgs.length - 1) {
        const t = smooth(clamp01(f - k));
        img.style.filter = t > 0 ? `brightness(${(1 - 0.45 * t).toFixed(3)})` : '';
      }
    });
    lines.forEach((line, k) => {
      const o = clamp01(1 - Math.abs(f - k) * 2);
      line.style.opacity = o.toFixed(3);
      line.style.filter = o < 1 ? `blur(${((1 - o) * 6 * c.m.u).toFixed(2)}px)` : '';
      line.style.visibility = o > 0 ? '' : 'hidden';
    });
  };
  return p;
}

/** Logo d'un jour : le survol allume son halo. */
function logoPiece(slug: string): Piece {
  const p = pic(slug, colX(1), 260, 'f1__logo');
  const halo = document.createElement('div');
  halo.className = 'f1__halo';
  p.inner.prepend(halo);
  const glow = new Glow(halo);
  const img = p.inner.querySelector('img')!;
  img.addEventListener('load', () => glow.paint(img));
  p.laidOut = (q, m) => glow.resize(q.w, q.h, m.u);
  return p;
}

/** Ligne de la palette : nom, numéro, valeur (sur la grille : colonnes 2, 7 et fin de la 7). */
function swatch(s: (typeof PALETTE)[number], i: number): Piece {
  const p = new Piece('f1__bar f1__swatch', { x: FRAME.x, y: 0, w: FRAME.w, h: 43 });
  p.mobile = 'full';
  p.mobileH = 30;
  p.inner.style.background = s.bg;
  if (s.dark) p.el.classList.add('is-dark');
  const name = Object.assign(document.createElement('span'), { className: 'f1__sw-name', textContent: s.name });
  const num = Object.assign(document.createElement('span'), { className: 'f1__sw-num', textContent: String(i + 1).padStart(2, '0') });
  const hex = Object.assign(document.createElement('span'), { className: 'f1__sw-hex' });
  hex.append(Object.assign(document.createElement('span'), { textContent: 'HEX' }), Object.assign(document.createElement('span'), { textContent: s.hex }));
  p.inner.append(name, num, hex);
  p.reveal = true;
  return p;
}

/** Bande du système de couleurs, son nom au milieu. */
function bar(b: Bar, h: number): Piece {
  const p = new Piece('f1__bar', { x: FRAME.x, y: 0, w: FRAME.w, h });
  p.mobile = 'full';
  p.mobileH = h > 40 ? 30 : 24;
  p.inner.style.background = b.bg;
  if (b.dark) p.el.classList.add('is-dark');
  p.inner.append(Object.assign(document.createElement('span'), { textContent: b.name }));
  p.reveal = true;
  return p;
}

/** Paire de leaderboards (le petit et le grand), à la largeur donnée, 10 px entre les deux. */
function pairPiece(a: string, b: string, x: number, w: number): Piece {
  const A = IMAGES[a];
  const B = IMAGES[b];
  const h = (w - 10) / (A.w / A.h + B.w / B.h);
  const p = new Piece('f1__pair', { x, y: 0, w, h });
  p.mobile = 'col';
  const ia = lazyImg(A.src);
  ia.className = 'f1__pairimg';
  ia.style.left = '0';
  ia.style.width = `${(((A.w / A.h) * h) / w) * 100}%`;
  const ib = lazyImg(B.src);
  ib.className = 'f1__pairimg';
  ib.style.right = '0';
  ib.style.width = `${(((B.w / B.h) * h) / w) * 100}%`;
  p.inner.append(ia, ib);
  p.reveal = true;
  return p;
}

/** Légende sous le visuel, dans la pièce (sur mobile, elle suit son visuel dans sa colonne). */
function captioned(p: Piece, cap: Localized): Piece {
  p.fixedH = S.tight + 14; // l’écart, puis une ligne de légende (14 px, interligne 1)
  p.rect.h += p.fixedH;
  p.el.style.setProperty('--cap', String(p.fixedH));
  const box = document.createElement('div');
  box.className = 'f1__capbox';
  box.append(...p.inner.childNodes);
  const c = document.createElement('p');
  c.className = 'f1__piececap';
  const render = () => (c.textContent = tr(cap));
  render();
  onLang(render);
  p.inner.append(box, c);
  return p;
}

/** « THE WHOLE SHOW » : la vidéo Vimeo de l'ancien case, chargée à l'approche. Un voile transparent garde la molette
 * pour la page tant qu'on n'a pas cliqué (le clic lance la vidéo). */
function showPiece(): Piece {
  const p = new Piece('f1__show', { x: COL.x, y: 0, w: COL.w, h: (COL.w * 9) / 16 });
  p.mobile = 'full';
  const frame = document.createElement('iframe');
  frame.className = 'f1__iframe';
  frame.allow = 'autoplay; fullscreen; picture-in-picture';
  frame.allowFullscreen = true;
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'f1__play';
  const say = () => {
    frame.title = tr({ en: 'Formula One — the whole show', fr: 'Formula One — le show en entier' });
    play.setAttribute('aria-label', tr({ en: 'Play the video', fr: 'Lancer la vidéo' }));
  };
  say();
  onLang(say);
  const base = `${C.vimeo}?dnt=1&title=0&byline=0&portrait=0`;
  p.frame = () => {
    if (!frame.src) frame.src = base;
  };
  play.addEventListener('click', () => {
    frame.src = `${base}&autoplay=1`;
    play.hidden = true;
  });
  p.inner.append(frame, play);
  return p;
}

// ---------- La page ----------

export function buildFormulaOne(): CasePage {
  const project = PROJECTS.find((p) => p.id === 'formula-one')!;
  const page = new CasePage('formula-one', { en: 'Formula One — case', fr: 'Formula One — case' });
  page.scatter = false;
  page.bottomGap = S.end;
  page.root.style.setProperty('--f1-panel', C.panel.color);
  const [frame, ptext, button] = topPieces(project, F.top);
  page.add(frame);
  page.addNegative(ptext);
  page.add(button);

  // « SCROLL QUI TOURNE » (note du draft, sous la vidéo) : chaque lettre fait un tour, l'une après l'autre.
  const hint = new Piece('f1__scroll', { x: MID - 100, y: 905, w: 200, h: 14 }, 'div');
  hint.kind = 'text';
  hint.mobile = 'text';
  hint.order = 950;
  hint.el.setAttribute('aria-hidden', 'true');
  [...'SCROLL'].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch;
    s.style.setProperty('--i', String(i));
    hint.inner.append(s);
  });
  page.add(hint);

  const flow = new Flow();
  const add = <P extends Piece>(p: P, place?: Place) => flow.add(p, place);

  // 1. Sur le blanc : le récit, les trois affiches, ce que ça veut dire.
  const nowadays = add(text(T.nowadays, COL.x, COL.w), below(button, S.section));
  const posters = add(postersPiece(), below(nowadays, S.head));
  const which = sideRow(flow, below(posters, S.section), T.which, 'green', T.whichText, false);
  const so = sideRow(flow, below(which, S.head), T.so, 'pink', T.soText, false);

  // 2. Le panneau sombre (calque fixe sous les pièces, qui monte avec ce repère).
  const mark = add(new Piece('f1__mark', { x: FRAME.x, y: 0, w: FRAME.w, h: 0 }), below(so, S.section));
  mark.mobile = 'text';

  // Logo : la phrase, puis les trois logos (étiquette colonne 4, texte colonnes 5 à 7).
  const tradition = add(text(T.tradition, COL.x, COL.w, 'f1--light'), below(mark, S.panel));
  let prev: Ref = tradition;
  let gap: number = S.head;
  for (const day of DAYS) {
    const logo: Piece = add(logoPiece(day.slug), below(prev, gap));
    logo.mobile = 'col';
    const tag = add(sideChip(day.tag, 'green', colX(3)), centerOn(logo));
    const body = add(text(day.text, colX(4), colX(6) + span(1) - colX(4), 'f1__text--left f1--light'), centerOn(logo));
    prev = [logo, tag, body];
    gap = S.list;
  }

  // Couleurs : la palette, puis pourquoi des dégradés.
  const colors = add(heading(T.colors, T.colorsSub), below(prev, S.section));
  prev = colors;
  gap = S.head;
  PALETTE.forEach((s, i) => {
    prev = add(swatch(s, i), below(prev, i ? S.bar : gap));
  });
  const why = sideRow(flow, below(prev, S.head), T.why, 'green', T.whyText, true);
  const but = sideRow(flow, below(why, S.head), T.but, 'pink', T.butText, true);

  // Système de couleurs : les bandes, par groupes.
  const system = add(heading(T.system, T.systemSub), below(but, S.section));
  prev = system;
  gap = S.head;
  for (const group of SYSTEM) {
    group.bars.forEach((b, i) => {
      prev = add(bar(b, group.h), below(prev, i ? S.bar : gap));
    });
    gap = S.group;
  }

  // Typo : le spécimen (rendu avec les polices du DA, scripts/f1-typeface.html).
  const type = add(heading(T.type, T.typeSub), below(prev, S.section));
  const specimen = add(pic('typeface', COL.x, COL.w), below(type, S.head));
  specimen.mobile = 'full';

  // Display : les habillages TV.
  const display = add(heading(T.display, T.displaySub), below(specimen, S.section));

  // Lower third : trois colonnes (à gauche, au milieu, à droite du grand cadre), même échelle pour tous, puis l'animation.
  const ltLabel = add(label(T.lowerThird), below(display, S.head));
  const ltScale = 380 / IMAGES['lowerthrd-sainz'].w;
  const thirdsRow = (slugs: string[], place: Place) =>
    slugs.map((slug, i) => {
      const w = IMAGES[slug].w * ltScale;
      const x = i === 0 ? FRAME.x : i === 1 ? MID - w / 2 : RIGHT - w;
      const p = add(pic(slug, x, w), place);
      p.mobile = 'col';
      p.el.classList.add('from-left');
      return p;
    });
  const row1 = thirdsRow(['lowerthrd-sainz', 'lowerthrd-leclerc', 'lowerthrd-lewis'], below(ltLabel, S.label));
  const row2 = thirdsRow(['lowerthrd-piastri', 'lowerthrd-max', 'lowerthrd-alex'], below(row1, S.tight));
  // L'animation, centrée, ses bandeaux à la taille de ceux du dessus (un bandeau occupe 694 px des 742 de la vidéo).
  const ltW = IMAGES['lowerthrd-leclerc'].w * ltScale * (742 / 694);
  const ltAnim = add(anim('lowerthrd', MID - ltW / 2, ltW, true), below(row2, S.head));

  // Radio comm : trois cartes de 2 colonnes, puis l'animation.
  const radioLabel = add(label(T.radio), below(ltAnim, S.sub));
  const radios = ['radio-sainz', 'radio-russel', 'radio-charles-leclerc'].map((slug, i) => {
    const p = add(pic(slug, colX(1 + 2 * i), span(2)), below(radioLabel, S.label));
    p.mobile = 'col';
    return p;
  });
  // L'animation, centrée, ses radios à la taille de celles du dessus (une radio occupe 468 px des 1 118 de la vidéo).
  const radioW = span(2) * (1118 / 468);
  const radioAnim = add(anim('radio', MID - radioW / 2, radioW, true), below(radios, S.head));

  // Pit time : quatre cartes sur la colonne du récit.
  const pitLabel = add(label(T.pit), below(radioAnim, S.sub));
  const pitW = (COL.w - 3 * S.grid) / 4;
  const pits = ['pit-stop-leclerc', 'pit-stop-sainz', 'pit-stop-norris', 'pit-stop-alonso'].map((slug, i) => {
    const p = add(pic(slug, COL.x + i * (pitW + S.grid), pitW), below(pitLabel, S.label));
    p.mobile = 'col';
    return p;
  });

  // FIA notification : trois bandeaux sur le grand cadre.
  const fiaLabel = add(label(T.fia), below(pits, S.sub));
  const fiaW = (FRAME.w - 2 * S.grid) / 3;
  const fias = ['fia-1', 'fia-2', 'fia-3'].map((slug, i) => {
    const p = add(pic(slug, FRAME.x + i * (fiaW + S.grid), fiaW), below(fiaLabel, S.label));
    p.mobile = 'full';
    return p;
  });

  // Race facts : deux colonnes calées sur les bords du grand cadre, même échelle pour tous.
  const factsLabel = add(label(T.facts), below(fias, S.sub));
  const k = 0.4;
  const column = (slugs: string[], x: (w: number) => number) => {
    let above: Piece | null = null;
    return slugs.map((slug) => {
      const w = IMAGES[slug].w * k;
      const p: Piece = add(pic(slug, x(w), w), above ? below(above, S.tight) : below(factsLabel, S.label));
      p.mobile = 'full';
      above = p;
      return p;
    });
  };
  const leftW = IMAGES.versus.w * k;
  const left = column(['versus', 'fastest-lap', 'versus-2', 'race-story', 'race-leader'], () => FRAME.x);
  const counter = add(pic('compteur', FRAME.x + leftW - IMAGES.compteur.w * k, IMAGES.compteur.w * k), centerOn(left[3]));
  counter.mobile = 'col';
  const rightX = RIGHT - IMAGES['last-lap'].w * k;
  const right = column(['last-lap', 'last-lap-qualif', 'last-lap-tryout', 'points'], () => rightX);

  // Leaderboard : les trois paires (course, qualifs, essais), puis les cinq situations, à la même échelle.
  const lbLabel = add(label(T.leaderboard), below([...left, ...right, counter], S.sub));
  const PAIRS: [string, string, Localized][] = [
    ['leaderboard-race-1', 'leaderboard-race-2', L('RACE DAY', 'COURSE')],
    ['leaderboard-qualif-1', 'leaderboard-qualif-2', L('QUALIFICATIONS', 'QUALIFS')],
    ['leaderboard-tryout-1', 'leaderboard-tryout-2', L('TRYOUTS', 'ESSAIS')],
  ];
  const pairs = PAIRS.map(([a, b, name], i) => add(captioned(pairPiece(a, b, colX(1 + 2 * i), span(2)), name), below(lbLabel, S.label)));
  const pairH = pairs[0].rect.h - pairs[0].fixedH;
  const FLAGS: [string, Localized][] = [
    ['leaderboard-yellow', L('YELLOW FLAG', 'DRAPEAU JAUNE')],
    ['leaderboard-red', L('RED FLAG', 'DRAPEAU ROUGE')],
    ['leaderboard-safety', same('SAFETY CAR')],
    ['leaderboard-overtake', L('OVERTAKE', 'DÉPASSEMENT')],
    ['leaderboard-hors-champs', L('OUT OF CAM OVERTAKE', 'DÉPASSEMENT HORS CAMÉRA')],
  ];
  const fk = pairH / IMAGES['leaderboard-yellow'].h; // même hauteur de leaderboard que les paires
  const flagW = FLAGS.map(([slug]) => IMAGES[slug].w * fk);
  const flagGap = (FRAME.w - flagW.reduce((a, b) => a + b, 0)) / (FLAGS.length - 1);
  const flagMax = Math.max(...FLAGS.map(([slug]) => IMAGES[slug].h * fk));
  let fx = FRAME.x;
  const flags = FLAGS.map(([slug, name], i) => {
    // Calés par le bas (le dépassement hors caméra dépasse en haut, comme sur le draft).
    const p = add(captioned(pic(slug, fx, flagW[i]), name), (m, q) => bottomOf(pairs) + (S.head + flagMax + q.fixedH) * m.u - q.h);
    p.mobile = 'col';
    fx += flagW[i] + flagGap;
    return p;
  });

  // Map : l'animation (carré de 4 colonnes) et la carte, à la même hauteur, au milieu des 4 colonnes de droite.
  const mapLabel = add(label(T.map), below(flags, S.sub));
  const maps = add(anim('maps', FRAME.x, span(4)), below(mapLabel, S.label));
  const mapW = (span(4) * IMAGES.map.w) / IMAGES.map.h;
  const mapImg = add(pic('map', colX(4) + (span(4) - mapW) / 2, mapW), centerOn(maps));
  mapImg.mobile = 'solo';

  // Screen : la grille de départ animée (5 colonnes) ; l'image (3 colonnes) calée en bas, sa légende au-dessus.
  const screenLabel = add(label(T.screen), below([maps, mapImg], S.sub));
  const h2h = add(anim('head-to-head-grille', FRAME.x, span(5)), below(screenLabel, S.label));
  const start = add(pic('starting-02', colX(5), span(3)), (_, q) => h2h.y + h2h.h - q.h);
  start.mobile = 'full';
  const startCap = add(caption(T.grid, colX(5), span(3), 'f1__cap--left'), (m, q) => start.y - S.tight * m.u - q.h);
  startCap.order = start.order - 0.5;

  // Classement : l'animation (colonne du récit), puis les classements des essais et des qualifs (4 colonnes chacun).
  const standLabel = add(label(T.standings), below([h2h, start], S.sub));
  const stand = add(anim('classement', COL.x, COL.w), below(standLabel, S.label));
  const boards: [string, Localized, number][] = [
    ['classement-03', L('TRYOUT LEADERBOARD', 'CLASSEMENT DES ESSAIS'), FRAME.x],
    ['classement-02', L('QUALIFYING LEADERBOARD', 'CLASSEMENT DES QUALIFS'), colX(4)],
  ];
  const standCaps: Piece[] = [];
  for (const [slug, name, x] of boards) {
    const p = add(pic(slug, x, span(4)), below(stand, S.head));
    p.mobile = 'full';
    standCaps.push(add(caption(name, x, span(4)), below(p, S.tight)));
  }

  // Fiche pilote.
  const driverLabel = add(label(T.driver), below(standCaps, S.sub));
  const driver = add(anim('fiche-pilote', COL.x, COL.w), below(driverLabel, S.label));

  // Transition : à plat, puis de tour.
  const trHead = add(heading(T.transition), below(driver, S.section));
  const flatLabel = add(label(T.flat), below(trHead, S.head));
  const flat = add(anim('transition', COL.x, COL.w), below(flatLabel, S.label));
  const lapLabel = add(label(T.lap), below(flat, S.sub));
  const lap = add(anim('transition-2', COL.x, COL.w), below(lapLabel, S.label));

  // Mockups : le grand, puis la mosaïque (4 petits à gauche, 3 grands à droite, colonnes de même hauteur).
  const mkHead = add(heading(T.mockups), below(lap, S.section));
  const mk1 = add(pic('mockup-1', COL.x, COL.w), below(mkHead, S.head));
  mk1.mobile = 'full';
  const g = S.grid;
  // 4 × (9/16) wl + 3g = 3 × (9/16) wr + 2g, avec wl + wr + g = COL.w.
  const wl = (1.6875 * (COL.w - g) - g) / (2.25 + 1.6875);
  const wr = COL.w - g - wl;
  const mosaic: Piece[] = [];
  const stack = (slugs: string[], x: number, w: number) => {
    let above: Piece = mk1;
    for (const slug of slugs) {
      above = add(pic(slug, x, w), below(above, g));
      above.mobile = 'col';
      above.order = 5000 + Number(slug.split('-')[1]); // sur mobile, dans l'ordre des fichiers
      mosaic.push(above);
    }
  };
  stack(['mockup-2', 'mockup-4', 'mockup-6', 'mockup-8'], COL.x, wl);
  stack(['mockup-3', 'mockup-5', 'mockup-7'], COL.x + wl + g, wr);

  // The whole show, les crédits, les liens.
  const showLabel = add(label(T.show), below(mosaic, S.section));
  showLabel.order = 6000;
  const show = add(showPiece(), below(showLabel, S.label));
  show.order = 6001;
  const credits = add(text(T.credits, COL.x, COL.w, 'f1--light'), below(show, S.sub));
  credits.order = 6002;
  const links = new Piece('case__links f1__links', { x: 0, y: 0, w: 1440, h: 18 });
  links.kind = 'text';
  links.mobile = 'text';
  links.inner.append(
    pageLink({ en: 'BACK TO THE TREE', fr: 'RETOUR À L’ARBRE' }, '/projects', 'projects'),
    pageLink({ en: 'NEXT CASE: LONGTEMPS', fr: 'CASE SUIVANT : LONGTEMPS' }, '/projects/longtemps', 'case', 'longtemps'),
  );
  add(links, below(credits, S.head)).order = 6003;
  page.add(...flow.pieces);

  // Panneau sombre : calque sous les pièces, son haut sur le repère ; au-dessus de lui, le header et l'horloge passent
  // en blanc.
  const panel = document.createElement('div');
  panel.className = 'f1__panel';
  page.root.prepend(panel);
  const html = document.documentElement;
  const brand = document.querySelector<HTMLElement>('.header .brand');
  const clock = document.querySelector<HTMLElement>('.clock');
  let headerMid = 0;
  let clockMid = 0;
  mark.laidOut = (_, m: Metrics) => {
    page.root.style.setProperty('--f1-radius', `${C.panel.radius * m.u}px`);
    const b = brand?.getBoundingClientRect();
    const c = clock?.getBoundingClientRect();
    headerMid = b ? (b.top + b.bottom) / 2 : 60 * m.u;
    clockMid = c ? (c.top + c.bottom) / 2 : m.H - 80 * m.u;
  };
  let lastY = NaN;
  page.tick = (c) => {
    const top = mark.y - c.s;
    const y = Math.min(c.m.H, Math.max(-C.panel.radius * c.m.u, top));
    if (y !== lastY) {
      lastY = y;
      panel.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    }
    html.classList.toggle('case-dark-top', top < headerMid);
    html.classList.toggle('case-dark-bottom', top < clockMid);
  };
  page.onClose = () => html.classList.remove('case-dark-top', 'case-dark-bottom');
  return page;
}
