import { config } from '../config';
import { onLang, tr, type Localized } from '../i18n';
import worksMedia from '../works/media.generated.json';
import { PROJECTS } from '../works/projects';
import { CasePage, Lightbox, Piece, VideoWindow, lazyImg, pageLink, storyPiece, topPieces, type FrameCtx } from './casePage';
import media from './media.generated.json';

/**
 * Page LONGTEMPS (/projects/longtemps) : la maquette Figma (page entière, 1440×12374) au pixel, plus le mouvement.
 * Images et positions : src/cases/media.generated.json (npm run assets cases, mesures dans longtemps.layout.json).
 * Textes de la maquette (fautes corrigées : « AND THEN », « AN OWNER »), traductions du brief.
 */

type Item = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  section: string;
  fx?: string;
  multiply?: boolean;
  bbox?: number[];
  src?: string;
  sw: number;
  sh: number;
  atlas?: { src: string; w: number; h: number; scale: number };
  sprites?: number[][];
  parts?: { src: string; y: number; h: number; drawing: boolean }[];
  large?: { src: string; w: number; h: number };
};

const ITEMS = media.longtemps.items as unknown as Item[];
const gap = (n: number) => ' '.repeat(n);
const L = (en: string[], fr: string[]): Localized<string[]> => ({ en, fr });

// Textes (haut des capitales mesuré sur la maquette, centrés sur x 720).
const TEXTS = {
  song: L([`AT FIRST,${gap(10)}THERE WAS A SONG.`, `SO WE HANDMADE A${gap(10)}LOGO FOR IT`], [`AU DÉBUT,${gap(10)}IL Y AVAIT UNE CHANSON.`, `ALORS ON LUI A FAIT${gap(10)}UN LOGO À LA MAIN`]),
  cool: L(['AND MADE IT COOL'], ['ET ON L’A RENDU COOL']),
  keychain: L(['THEN A GOOFY KEYCHAIN APPEARED'], ['PUIS UN PORTE-CLÉS DÉBILE EST APPARU']),
  billie: L(['BUT, BILLIE WAS NOT ALWAYS LIKE THIS'], ['MAIS BILLIE N’A PAS TOUJOURS ÉTÉ COMME ÇA']),
  friends: L(['AFTERWARD, HE MADE A FRIEND, AND AN OWNER'], ['ENSUITE, IL S’EST FAIT UN POTE, ET UNE PROPRIO']),
  home: L(['AND THEN, IT WAS TIME TO BUILD THEM A HOME'], ['ET LÀ, IL FALLAIT LEUR CONSTRUIRE UNE MAISON']),
  andSo: L(['AND SO'], ['ET DONC']),
  credits: L(
    ['WRITTEN AND DIRECTED BY AGATHE LARTIGUE', 'IN COLLABORATION WITH LEO MOURRAY, COLINE REVERBEL AND MARTINA DOLL', 'PRODUCED BY 3 JOURS DE MARCHE'],
    ['ÉCRIT ET RÉALISÉ PAR AGATHE LARTIGUE', 'EN COLLABORATION AVEC LEO MOURRAY, COLINE REVERBEL ET MARTINA DOLL', 'PRODUIT PAR 3 JOURS DE MARCHE'],
  ),
};
// Légendes roses (Epilogue Light), avec leur place dans l'ordre de lecture sur mobile.
const CAPTIONS: [Localized<string[]>, number, number][] = [
  [L(['AT FIRST IT WAS SUPER CURSED'], ['AU DÉBUT C’ÉTAIT SUPER CURSED']), 3699, 3699],
  [L(['AND THEN, WITH A CLEAN DRAFT'], ['PUIS, AVEC UN DESSIN PROPRE']), 3989, 3770],
  [L(['A LITTLE POLISH'], ['UN PEU DE POLISH']), 4460, 4340],
  [L(['HE ENDS UP COOL, BUT KINDA DUMB'], ['IL FINIT COOL, MAIS UN PEU CON']), 5128, 5128],
];
const YOUTUBE = PROJECTS.find((p) => p.id === 'longtemps')!.link!;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Pièce image d'un élément de la maquette. */
function imagePiece(it: Item, src = it.src!, rect = { x: it.x, y: it.y, w: it.w, h: it.h }): Piece {
  const p = new Piece(`lt__${it.fx ?? 'img'}`, rect);
  const img = lazyImg(src);
  img.className = 'case__img';
  p.inner.append(img);
  if (it.multiply) p.el.classList.add('is-multiply');
  return p;
}

/** Pièces vertes (poignées du logo, caméras des plans) : une planche, une div par pièce (positions en %). */
function sprites(it: Item, parent: HTMLElement): HTMLElement[] {
  const a = it.atlas!;
  const aw = a.w / a.scale;
  const ah = a.h / a.scale;
  return it.sprites!.map(([x, y, w, h, ax, ay]) => {
    const s = document.createElement('i');
    s.className = 'lt__sprite';
    const axd = ax / a.scale;
    const ayd = ay / a.scale;
    Object.assign(s.style, {
      left: `${(x / it.w) * 100}%`,
      top: `${(y / it.h) * 100}%`,
      width: `${(w / it.w) * 100}%`,
      height: `${(h / it.h) * 100}%`,
      backgroundImage: `url(${a.src})`,
      backgroundSize: `${(aw / w) * 100}% ${(ah / h) * 100}%`,
      backgroundPosition: `${aw === w ? 0 : (axd / (aw - w)) * 100}% ${ah === h ? 0 : (ayd / (ah - h)) * 100}%`,
    });
    s.dataset.cx = String((x + w / 2) / it.w);
    parent.append(s);
    return s;
  });
}

/** Tremblement « on twos » (croquis) : une nouvelle pose 12 fois par seconde. */
function tremble(target: HTMLElement): (c: FrameCtx) => void {
  const { fps, move, turn } = config.cases.tremble;
  const seed = Math.random() * 100;
  let step = -1;
  return (c) => {
    if (c.reduced) {
      target.style.transform = '';
      return;
    }
    const n = Math.floor(c.t * fps);
    if (n === step) return;
    step = n;
    const r = (k: number) => (Math.abs(Math.sin(n * 91.7 + k * 17.3 + seed) * 9301.7) % 1) * 2 - 1;
    target.style.transform = `translate(${(r(1) * move * c.m.u).toFixed(2)}px, ${(r(2) * move * c.m.u).toFixed(2)}px) rotate(${(r(3) * turn).toFixed(3)}deg)`;
  };
}

export function buildLongtemps(lightbox: Lightbox): CasePage {
  const project = PROJECTS.find((p) => p.id === 'longtemps')!;
  const page = new CasePage('longtemps', { en: 'Longtemps — case', fr: 'Longtemps — case' });
  const precase = worksMedia.longtemps.main;

  // Le haut : le précase dans le grand cadre (lien vers la chaîne YouTube), le texte de l'accueil, le bouton vert.
  const [frame, ptext, button] = topPieces(project, precase, { href: YOUTUBE, label: { en: 'Longtemps on YouTube (new tab)', fr: 'Longtemps sur YouTube (nouvel onglet)' } });
  page.add(frame);
  page.addNegative(ptext);
  page.add(button);

  const pieces: Piece[] = [];
  const finals: { piece: Piece; it: Item }[] = [];
  const planOrder = ITEMS.filter((it) => it.fx === 'plan').sort((a, b) => a.x - b.x);

  for (const it of [...ITEMS].sort((a, b) => a.z - b.z || a.y - b.y)) {
    if (it.fx === 'rows') {
      // Les deux colonnes croquis → rendu gris → rendu couleur : un morceau par étape (le croquis tremble).
      for (const [i, part] of it.parts!.entries()) {
        const p = imagePiece(it, part.src, { x: it.x, y: it.y + part.y, w: it.w, h: part.h });
        p.el.classList.add(i === 0 ? 'lt__sketch' : 'lt__render');
        if (i === 0) {
          p.el.classList.add('is-multiply');
          p.frame = tremble(p.inner.firstElementChild as HTMLElement);
        } else p.reveal = true;
        pieces.push(p);
      }
      continue;
    }
    const p = imagePiece(it);
    switch (it.fx) {
      case 'trace': {
        // Le logo se trace de gauche à droite avec le scroll ; les poignées vertes apparaissent une à une à son passage.
        p.mobile = 'full';
        const base = p.inner.firstElementChild as HTMLElement;
        const layer = document.createElement('div');
        layer.className = 'lt__sprites';
        p.inner.append(layer);
        const handles = sprites(it, layer);
        const { from, to } = config.cases.trace;
        p.frame = (c) => {
          const prog = c.reduced ? 1 : clamp01((from * c.m.H - (c.top + p.h / 2)) / ((from - to) * c.m.H));
          base.style.clipPath = prog >= 1 ? '' : `inset(-2% ${((1 - prog) * 100).toFixed(2)}% -2% -2%)`;
          for (const s of handles) s.classList.toggle('is-on', prog >= Number(s.dataset.cx) * 0.96 + 0.02);
        };
        break;
      }
      case 'neon': {
        // Le logo rose s'allume comme un néon (grésillements), à chaque passage.
        p.mobile = 'full';
        let lit = false;
        p.frame = (c) => {
          const mid = c.top + p.h / 2;
          if (!lit && (c.reduced || mid < config.cases.neon.at * c.m.H)) {
            lit = true;
            p.el.classList.add('is-lit');
          } else if (lit && c.top > c.m.H) {
            lit = false;
            p.el.classList.remove('is-lit');
          }
        };
        break;
      }
      case 'swing': {
        // Le porte-clés se balance (accroché au-dessus de sa tête) ; le scroll le relance.
        p.mobile = 'full';
        const img = p.inner.firstElementChild as HTMLElement;
        const [x0, y0, x1] = it.bbox ?? [0, 0, it.w];
        img.style.transformOrigin = `${(((x0 + x1) / 2 / it.w) * 100).toFixed(2)}% ${((y0 / it.h) * 100).toFixed(2)}%`;
        const { amplitude, period, kick, spring, damping, max } = config.cases.swing;
        let angle = 0;
        let speed = 0;
        p.frame = (c) => {
          if (c.reduced) {
            img.style.transform = '';
            return;
          }
          const want = Math.max(-max, Math.min(max, -c.v * kick)) + amplitude * Math.sin((2 * Math.PI * c.t) / period);
          speed += (spring * (want - angle) - damping * speed) * c.dt;
          angle += speed * c.dt;
          img.style.transform = `rotate(${angle.toFixed(3)}deg)`;
        };
        break;
      }
      case 'tremble':
        p.frame = tremble(p.inner.firstElementChild as HTMLElement);
        p.reveal = true;
        break;
      case 'plan': {
        // Les plans se tracent (de gauche à droite, l'un après l'autre), puis leurs caméras vertes clignotent.
        const index = planOrder.indexOf(it);
        const base = p.inner.firstElementChild as HTMLElement;
        const layer = document.createElement('div');
        layer.className = 'lt__sprites';
        p.inner.append(layer);
        const cams = sprites(it, layer);
        cams.forEach((s, i) => {
          // Grand contour (pointillés du café) : fixe, tracé avec le plan ; les autres clignotent, chacune à son rythme.
          const big = Number(s.style.width.replace('%', '')) > 45;
          s.classList.add(big ? 'is-still' : 'is-cam');
          s.style.setProperty('--blink', `${config.cases.plans.blink}s`);
          s.style.setProperty('--blink-delay', `${(-((i * 0.37 + index * 0.21) % 1) * config.cases.plans.blink).toFixed(2)}s`);
        });
        const { from, to, stagger } = config.cases.plans;
        p.frame = (c) => {
          const raw = (from * c.m.H - (c.top + p.h / 2)) / ((from - to) * c.m.H);
          const prog = c.reduced ? 1 : clamp01(raw * (1 + stagger * (planOrder.length - 1)) - index * stagger);
          const clip = prog >= 1 ? '' : `inset(-1% ${((1 - prog) * 100).toFixed(2)}% -1% -1%)`;
          base.style.clipPath = clip;
          layer.style.clipPath = clip;
          p.el.classList.toggle('is-live', prog >= 1);
        };
        break;
      }
      case 'final':
        finals.push({ piece: p, it });
        break;
      default:
        p.reveal = true;
    }
    pieces.push(p);
  }

  // Les 14 images de fin : 4 rangées décalées qui glissent en sens opposés ; un clic les ouvre en grand.
  const rows = [...new Set(finals.map((f) => Math.round(f.it.y / 50)))].sort((a, b) => a - b);
  const list = finals.map(({ it }) => ({ src: it.large?.src ?? it.src!, alt: tr({ en: 'Longtemps — still', fr: 'Longtemps — image' }) }));
  const teaser = config.cases.teaser.longtemps;
  finals.forEach(({ piece, it }, i) => {
    const row = rows.indexOf(Math.round(it.y / 50));
    const dir = row % 2 ? 1 : -1;
    if (!teaser) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lt__open';
      btn.setAttribute('aria-label', tr({ en: 'Open the image', fr: 'Ouvrir l’image' }));
      btn.addEventListener('click', () => lightbox.open(list, i, btn));
      piece.inner.append(btn);
    }
    piece.reveal = true;
    piece.frame = (c, p) => {
      p.dx = c.reduced || c.m.mobile ? 0 : dir * config.cases.finals.slide * c.m.u * ((c.top + p.h / 2) / c.m.H - 0.5) * 2;
    };
  });

  // Textes du récit et légendes.
  const texts = [
    storyPiece(TEXTS.song, 1211),
    storyPiece(TEXTS.cool, 1765),
    storyPiece(TEXTS.keychain, 2403),
    storyPiece(TEXTS.billie, 3327),
    storyPiece(TEXTS.friends, 5360),
    storyPiece(TEXTS.home, 7605),
    storyPiece(TEXTS.andSo, 9563),
    ...CAPTIONS.map(([text, y, order]) => {
      const p = storyPiece(text, y, 'caption');
      p.order = order;
      return p;
    }),
  ];
  for (const t of texts) t.reveal = true;

  // Fin : le précase dans un grand cadre (lien vers la chaîne YouTube), les crédits, les liens.
  const { end } = config.cases;
  const endY = 9563 + 10 + end.gap;
  const f = config.cases.frame;
  const endFrame = new Piece('case__frame lt__end', { x: f.x, y: endY, w: f.w, h: f.h });
  endFrame.mobile = 'full';
  new VideoWindow(endFrame, precase);
  const a = document.createElement('a');
  a.className = 'case__link';
  a.href = YOUTUBE;
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label', tr({ en: 'Longtemps on YouTube (new tab)', fr: 'Longtemps sur YouTube (nouvel onglet)' }));
  endFrame.inner.append(a);
  const creditsY = endY + f.h + end.credits;
  const credits = storyPiece(TEXTS.credits, creditsY);
  const linksY = creditsY + 3 * 14.4 + end.links;
  const links = new Piece('case__links', { x: 0, y: linksY, w: 1440, h: 18 });
  links.kind = 'text';
  links.mobile = 'text';
  links.inner.append(
    pageLink({ en: 'BACK TO THE TREE', fr: 'RETOUR À L’ARBRE' }, '/projects', 'projects'),
    pageLink({ en: 'NEXT CASE: TAKE CARE', fr: 'CASE SUIVANT : TAKE CARE' }, '/projects/take-care', 'case', 'take-care'),
  );
  page.end = linksY + 18 + end.bottom;

  page.add(...pieces, endFrame, ...texts, credits, links);

  // Avant-première : un voile flou passe sur toute la page, sous les textes (cases.css) ; le panneau par-dessus.
  if (teaser) {
    page.root.classList.add('is-teaser');
    page.root.style.setProperty('--teaser-blur', String(config.cases.teaser.blur));
    const veil = document.createElement('div');
    veil.className = 'case__veil';
    const sign = document.createElement('p');
    sign.className = 'case__sign';
    let size: { w: number; h: number } | null = null; // mesurée à la première image et à chaque changement
    const say = () => {
      sign.textContent = tr({ en: 'OUT JANUARY 15/01', fr: 'SORTIE LE 15/01' });
      size = null;
    };
    say();
    onLang(say);
    page.root.append(veil, sign);
    // Au centre de l'écran ; sur le premier écran, il se pose sous le titre (et sous le bouton sur mobile) au lieu de
    // les recouvrir, puis rejoint le centre dès qu'on descend.
    let lastW = 0;
    let lastDy = NaN;
    page.tick = (c) => {
      const { W, H, u } = c.m;
      if (!size || W !== lastW) {
        size = { w: sign.offsetWidth, h: sign.offsetHeight };
        lastW = W;
      }
      const half = size.h / 2;
      const left = (W - size.w) / 2;
      const gap = 16 * u;
      let y = H / 2;
      for (const p of [ptext, button]) {
        const top = p.y - c.s;
        if (p.x + p.w + gap <= left || p.x - gap >= left + size.w) continue; // pas dans sa colonne
        if (top - gap < y + half && top + p.h + gap > y - half) y = top + p.h + gap + half;
      }
      const dy = Math.round((y - H / 2) * 10) / 10;
      if (dy !== lastDy) {
        lastDy = dy;
        sign.style.setProperty('--sign-dy', `${dy}px`);
      }
    };
  }
  return page;
}
