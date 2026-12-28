import plusIcon from '../assets/icons/plus.svg';
import { config } from '../config';
import { onLang, tr, type Localized } from '../i18n';
import { go } from '../router';
import { tint } from '../ui/tint';
import { readUnit } from '../ui/unit';
import { Glow } from '../works/glow';
import { lazyVideo, loadVideo } from '../works/lazyVideo';
import { local, SINGLE, type Project } from '../works/projects';
import { drum, perspectiveFor } from '../works/scrollFx';
import { caseScroll } from './caseScroll';

/**
 * Moteur commun des pages case (FORMULA ONE, LONGTEMPS, TAKE CARE) : une page est une liste de pièces posées en px de maquette
 * (maquette de 1440 de large, centrée à l'écran à l'échelle --u, comme l'accueil ; au départ, le milieu du grand cadre
 * du haut est au milieu de l'écran : config.cases.anchor). Chaque pièce suit le scroll avec le twist de l'accueil
 * (src/works/scrollFx.ts), n'est rendue que près de l'écran, et peut apparaître en entrant (reveal) ou porter son
 * effet (frame, appelé à chaque image tant qu'elle est à l'écran).
 * Mobile (hors maquette) : les pièces se suivent (ordre de lecture) ; les textes et les grandes images sur toute la
 * largeur, les autres sur 2 colonnes, un peu décalées (côté dispersé).
 */

export type Metrics = { W: number; H: number; u: number; mobile: boolean };
export type Rect = { x: number; y: number; w: number; h: number };
/** Place sur mobile : toute la largeur (full), une colonne (col), seule au milieu (solo, à mobileW de la largeur), texte
 * (text), ou absente (skip). */
export type MobileRule = 'full' | 'col' | 'solo' | 'text' | 'skip';
export type FrameCtx = { t: number; dt: number; s: number; v: number; m: Metrics; top: number; reduced: boolean };

export class Piece {
  readonly el: HTMLElement;
  /** Contenu (effets : glissement, tremblement, balancement…), dans el. */
  readonly inner: HTMLElement;
  rect: Rect;
  kind: 'box' | 'text' = 'box';
  /** Texte : rect.y est le milieu du bloc (sinon le haut). */
  middle = false;
  mobile: MobileRule = 'col';
  /** Ordre de lecture sur mobile (par défaut : rect.y). */
  order: number;
  twist = true;
  reveal = false;
  /** Zone fixe : quand la pièce arrive au milieu de l'écran, toute la page s'arrête pendant `pin` px de scroll
   * (px de maquette) ; progress (0 → 1) dit où on en est. */
  pin = 0;
  progress = 0;
  /** Arrêts dans la zone fixe (fractions de 0 à 1) : le scroll y résiste comme aux arrêts de l'accueil. */
  pauses: number[] = [];
  /** Desktop : haut de la pièce (px de page) calculé d'après les pièces déjà posées (pages en flux, comme F1 : chaque
   * bloc sous le précédent, à écart fixe), au lieu de rect.y. Appelé dans l'ordre d'ajout, sa hauteur déjà connue. */
  place?: (m: Metrics, p: Piece) => number;
  /** Mobile : hauteur fixe (px de maquette mobile) au lieu de celle tirée des proportions (bandes de couleur…). */
  mobileH?: number;
  /** Mobile, pièce « solo » : part de la largeur du texte (0,6 par défaut). */
  mobileW?: number;
  /** Mobile, texte : largeur au plus (px de maquette), centré (texte du projet : la largeur de son bloc, comme sur
   * l'accueil, pour qu'il passe à la ligne aux mêmes endroits). */
  maxW?: number;
  /** Mobile : part de rect.h qui ne suit pas la largeur (une légende sous le visuel, px de maquette). */
  fixedH = 0;
  frame?: (c: FrameCtx, p: Piece) => void;
  /** Après chaque mise en page (tailles en px connues). */
  laidOut?: (p: Piece, m: Metrics) => void;
  // Place calculée, en px de page (le haut de la page est en haut de l'écran au scroll 0).
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  /** Décalage horizontal en plus (px), posé par l'effet. */
  dx = 0;
  shown = false;
  isIn = false;
  /** Dernière transformation posée (pour ne pas la réécrire à l'identique). */
  transform = '';

  constructor(className: string, rect: Rect, tag = 'div') {
    this.el = document.createElement(tag);
    this.el.className = `case__piece ${className}`;
    this.el.style.visibility = 'hidden'; // rendue seulement près de l'écran (CasePage.render)
    this.inner = document.createElement('div');
    this.inner.className = 'case__inner';
    this.el.append(this.inner);
    this.rect = rect;
    this.order = rect.y;
  }
}

/** Image (chargée à l'approche : data-src). */
export function lazyImg(src: string, alt = ''): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = alt;
  img.decoding = 'async';
  img.draggable = false;
  img.dataset.src = src;
  return img;
}

/** Texte du récit (gras noir) ou légende (rose fin), centré sur la maquette. Les trous sont des espaces. */
export function storyPiece(text: Localized<string[]>, y: number, kind: 'story' | 'caption' = 'story', x = 720): Piece {
  const p = new Piece(`case__text case__text--${kind}`, { x: x - 720, y, w: 1440, h: 14 }, 'p');
  p.kind = 'text';
  p.mobile = 'text';
  const render = () => {
    p.inner.replaceChildren(
      ...tr(text).map((line) => {
        const span = document.createElement('span');
        span.className = 'case__line';
        // Un trou (5 espaces ou plus) peut devenir un retour à la ligne quand la place manque (mobile).
        for (const [i, part] of line.split(/( {5,})/).entries()) {
          const seg = document.createElement('span');
          seg.className = i % 2 ? 'case__gap' : 'case__seg';
          seg.textContent = part;
          span.append(seg);
        }
        return span;
      }),
    );
  };
  render();
  onLang(render);
  return p;
}

/** Bouton vert « PROJET + » (même dessin que sur l'accueil) : le « + » déplie les rôles du DA sur le projet. */
class RolesButton {
  readonly el = document.createElement('button');
  private label = document.createElement('span');
  private roles = document.createElement('span');
  private open = false;
  private pinned = false;

  constructor(private project: Project) {
    const b = this.el;
    b.type = 'button';
    b.className = 'project-btn case-btn';
    this.label.className = 'project-btn__label';
    this.roles.className = 'project-btn__roles';
    b.append(this.label, this.roles);
    b.insertAdjacentHTML('beforeend', `<img class="project-btn__plus" src="${plusIcon}" alt="" width="12" height="12" />`);
    b.setAttribute('aria-expanded', 'false');
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    b.addEventListener('pointerenter', () => canHover.matches && this.toggle(true, this.pinned));
    b.addEventListener('pointerleave', () => canHover.matches && this.toggle(this.pinned, this.pinned));
    b.addEventListener('click', () => this.toggle(!this.pinned || !this.open, !this.pinned));
    this.render();
    onLang(() => this.render());
  }

  private render(): void {
    const p = local(this.project);
    this.label.textContent = p.title;
    const star = '<svg class="project-btn__star" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0C5.4 3.3 6.7 4.6 10 5 6.7 5.4 5.4 6.7 5 10 4.6 6.7 3.3 5.4 0 5 3.3 4.6 4.6 3.3 5 0Z"/></svg>';
    this.roles.replaceChildren(
      ...(p.roles ?? []).map((r) => {
        const span = document.createElement('span');
        span.className = 'project-btn__role';
        span.innerHTML = star;
        span.append(r);
        return span;
      }),
    );
    this.el.classList.toggle('has-roles', (p.roles ?? []).length > 0);
    this.fit();
  }

  // Comme l'accueil (worksView.ts) : largeur de maquette, élargie si le titre ne tient pas ; ouvert, les rôles après le titre.
  fit(): void {
    const b = this.el;
    const width = b.style.width;
    b.style.transition = 'none';
    b.style.width = '';
    const base = b.offsetWidth;
    if (!base) return;
    const k = base / 148;
    const label = this.label.offsetWidth;
    b.style.setProperty('--roles-x', `${10 * k + label + 12 * k}px`);
    let need = label + 44 * k;
    if (this.open && !window.matchMedia('(max-width: 767px)').matches) need = 10 * k + label + 12 * k + this.roles.offsetWidth + 34 * k;
    b.style.width = width;
    void b.offsetWidth;
    b.style.transition = '';
    b.style.width = need > base ? `${need}px` : '';
  }

  private toggle(open: boolean, pinned: boolean): void {
    if (!this.roles.childElementCount) open = pinned = false;
    this.pinned = pinned && open;
    if (open === this.open) return;
    this.open = open;
    this.el.classList.toggle('is-open', open);
    this.el.setAttribute('aria-expanded', String(open));
    this.fit();
  }

  close(): void {
    this.toggle(false, false);
  }
}

/**
 * Fond d'une vidéo montrée entière dans un cadre d'un autre format (case vertical de Take Care dans le grand cadre) :
 * la bande du milieu de la vidéo, réduite à 48 px, floutée et agrandie au cadre (cases.css) ; redessinée 12 fois par
 * seconde (rien de lourd : le flou porte sur une image minuscule).
 */
class Backdrop {
  private el = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private last = -1;

  constructor(box: HTMLElement) {
    box.classList.add('case__media--fit');
    this.el.className = 'case__backdrop';
    this.el.width = 48;
    this.el.height = 27;
    this.el.setAttribute('aria-hidden', 'true');
    box.prepend(this.el);
    this.ctx = this.el.getContext('2d')!;
  }

  paint(v: HTMLVideoElement, t: number): void {
    if (t - this.last < 1 / 12 || v.readyState < 2 || !v.videoWidth) return;
    this.last = t;
    const { width: w, height: h } = this.el;
    const sh = Math.min(v.videoHeight, (v.videoWidth * h) / w);
    try {
      this.ctx.drawImage(v, 0, (v.videoHeight - sh) / 2, v.videoWidth, sh, 0, 0, w, h);
    } catch {
      // Image pas encore décodable : on réessaiera.
    }
  }
}

/** Fenêtre vidéo (cadre noir, halo de glow.ts) ; la vidéo se charge à l'approche et ne tourne qu'à l'écran. fit : la
 * vidéo entière au milieu du cadre, sur un fond flou d'elle-même (sinon elle le remplit, recadrée). */
export class VideoWindow {
  readonly video: HTMLVideoElement;
  readonly glow: Glow;
  constructor(readonly piece: Piece, media: { video: string; poster: string }, rate = 1, fit = false) {
    piece.el.classList.add('case__win');
    const box = document.createElement('div');
    box.className = 'case__media';
    this.video = lazyVideo(media.video, media.poster, rate);
    this.video.setAttribute('aria-hidden', 'true');
    box.append(this.video);
    piece.inner.append(box);
    this.glow = new Glow(piece.inner);
    const backdrop = fit ? new Backdrop(box) : null;
    let last = 0;
    piece.laidOut = (p, m) => this.glow.resize(p.w, p.h, m.u);
    const prev = piece.frame;
    piece.frame = (c, p) => {
      prev?.(c, p);
      if (c.t - last > 0.25) {
        last = c.t;
        this.glow.paint(this.video);
      }
      backdrop?.paint(this.video, c.t);
    };
  }
}

/** Le grand cadre du haut (vidéo du case, texte du projet en négatif dessus) et le bouton vert dessous. fit : une vidéo
 * d'un autre format (verticale) y est montrée entière, sur un fond flou d'elle-même. */
export function topPieces(project: Project, media: { video: string; poster: string }, link?: { href: string; label: Localized }, fit = false): Piece[] {
  const f = config.cases.frame;
  const frame = new Piece('case__frame', { x: f.x, y: f.y, w: f.w, h: f.h });
  frame.mobile = 'full';
  frame.order = f.y;
  const win = new VideoWindow(frame, media, 1, fit);
  win.video.dataset.top = '1';
  if (link) {
    const a = document.createElement('a');
    a.className = 'case__link';
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    const label = () => a.setAttribute('aria-label', tr(link.label));
    label();
    onLang(label);
    frame.inner.append(a);
  }
  // Texte : centré sur le cadre, milieu du bloc à SINGLE.textCenter du haut du cadre (comme l'accueil).
  const textWidth = () => local(project).textWidth;
  const text = new Piece('case__ptext', { x: 720 - textWidth() / 2 + SINGLE.textDx, y: f.y + SINGLE.textCenter, w: textWidth(), h: 14 }, 'div');
  text.kind = 'text';
  text.middle = true;
  text.mobile = 'text';
  text.order = f.y - 1; // sur mobile, au-dessus de la vidéo
  const lines = document.createElement('p');
  lines.className = 'project__lines';
  const render = () => {
    const p = local(project);
    lines.replaceChildren(...p.lines.map((l) => Object.assign(document.createElement('span'), { textContent: l })));
    text.rect.w = p.textWidth;
    text.rect.x = 720 - p.textWidth / 2 + SINGLE.textDx;
    text.maxW = p.textWidth;
  };
  render();
  onLang(render);
  text.inner.append(lines);
  const roles = new RolesButton(project);
  const button = new Piece('case__btn', { x: f.x, y: config.cases.button.y, w: 148, h: 18 });
  button.mobile = 'text';
  button.twist = true;
  button.inner.append(roles.el);
  button.laidOut = () => roles.fit();
  return [frame, text, button];
}

/** Lien de fin de page (vers l'arbre, vers l'autre case) : vrai lien, ouvert sans recharger. */
export function pageLink(label: Localized, href: string, page: 'projects' | 'case', id: string | null = null): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = 'case__endlink';
  a.href = href;
  const render = () => (a.textContent = tr(label));
  render();
  onLang(render);
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    go(page, id);
  });
  return a;
}

/** Agrandissement d'une image au clic (voile sombre et flou, comme le Mail) ; flèches pour passer, Échap ou clic pour fermer. */
export class Lightbox {
  private el = document.createElement('div');
  private img = document.createElement('img');
  private list: { src: string; alt: string }[] = [];
  private index = 0;
  private opener: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.el.className = 'case-lightbox';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.tabIndex = -1;
    this.img.className = 'case-lightbox__img';
    this.img.decoding = 'async';
    this.el.append(this.img);
    parent.append(this.el);
    this.el.addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => {
      if (!this.el.classList.contains('is-open')) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'ArrowRight') this.show(this.index + 1);
      else if (e.key === 'ArrowLeft') this.show(this.index - 1);
      else return;
      e.preventDefault();
    });
  }

  open(list: { src: string; alt: string }[], index: number, opener: HTMLElement): void {
    this.list = list;
    this.opener = opener;
    this.show(index);
    caseScroll.paused = true;
    this.el.classList.add('is-open');
    this.el.focus({ preventScroll: true });
  }

  private show(i: number): void {
    const n = this.list.length;
    this.index = ((i % n) + n) % n;
    const item = this.list[this.index];
    this.img.src = item.src;
    this.img.alt = item.alt;
    this.el.setAttribute('aria-label', item.alt);
  }

  close(): void {
    if (!this.el.classList.contains('is-open')) return;
    this.el.classList.remove('is-open');
    caseScroll.paused = false;
    this.opener?.focus({ preventScroll: true });
  }
}

/**
 * Une page case : ses pièces, leur mise en page (desktop : au pixel de la maquette ; mobile : à la suite), le scroll.
 */
export class CasePage {
  readonly root = document.createElement('div');
  private pieces: Piece[] = [];
  private m: Metrics = { W: 0, H: 0, u: 1, mobile: false };
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private mobileQuery = window.matchMedia('(max-width: 767px)');
  private frameId = 0;
  private last = 0;
  private t0 = performance.now();
  /** Bas de la page (px de maquette, desktop), posé par le contenu. */
  end = 0;
  /** Marge sous la dernière pièce (px de maquette), pour les pages en flux. */
  bottomGap = 0;
  /** Mobile : petites images un peu décalées dans leur colonne (côté dispersé de Longtemps), ou rangées. */
  scatter = true;
  /** Arrêts de la page (zones fixes) : début (px de scroll réel) et longueur (px). */
  private holds: { start: number; len: number; piece: Piece }[] = [];
  active = false;
  /** À chaque image, après les pièces (effets d'ensemble : sommaire de F1…). */
  tick?: (c: FrameCtx) => void;
  onClose?: () => void;

  constructor(readonly id: string, label: Localized) {
    this.root.className = `case__page case__page--${id}`;
    this.root.hidden = true;
    const setLabel = () => this.root.setAttribute('aria-label', tr(label));
    setLabel();
    onLang(() => {
      setLabel();
      if (this.active) requestAnimationFrame(() => this.layout());
    });
    window.addEventListener('resize', () => this.active && this.layout());
  }

  add(...pieces: Piece[]): void {
    for (const p of pieces) {
      this.pieces.push(p);
      if (p.reveal) p.el.classList.add('will-reveal');
      this.root.append(p.el);
    }
  }

  /** Ajoute un texte en négatif (blanc en différence, avec ses jumeaux en dégradé). */
  addNegative(p: Piece): void {
    this.pieces.push(p);
    p.el.classList.add('is-negative');
    this.root.append(p.el);
    tint(p.el);
  }

  open(): void {
    this.active = true;
    this.root.hidden = false;
    this.layout();
    caseScroll.jump(0);
    this.t0 = performance.now();
    cancelAnimationFrame(this.frameId);
    this.last = performance.now();
    this.frameId = requestAnimationFrame(this.loop);
  }

  close(): void {
    this.active = false;
    this.root.hidden = true;
    cancelAnimationFrame(this.frameId);
    for (const v of this.root.querySelectorAll('video')) v.pause();
    for (const p of this.pieces) {
      p.isIn = false;
      p.el.classList.remove('is-in');
    }
    this.onClose?.();
  }

  layout(): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const u = readUnit();
    const mobile = this.mobileQuery.matches;
    this.m = { W, H, u, mobile };
    this.root.style.setProperty('--persp', `${perspectiveFor(H)}px`);
    let bottom = 0;
    if (!mobile) {
      const { anchor } = config.cases;
      for (const p of this.pieces) {
        p.el.hidden = false;
        p.w = p.rect.w * u;
        p.el.style.width = `${p.w}px`;
        if (p.kind === 'text') {
          p.el.style.height = '';
          p.h = p.el.offsetHeight;
        } else {
          p.h = p.rect.h * u;
          p.el.style.height = `${p.h}px`;
        }
        p.x = W / 2 + (p.rect.x - 720) * u;
        // Textes : rect.y est le haut des capitales (mesuré sur la maquette : le haut de la ligne y tombe, à 0,5 px
        // près, Epilogue ayant ses capitales 0,05 em sous le haut de sa ligne), ou le milieu.
        p.y = p.place ? p.place(this.m, p) : H / 2 + (p.rect.y - anchor) * u - (p.kind === 'text' && p.middle ? p.h / 2 : 0);
        bottom = Math.max(bottom, p.y + p.h);
      }
      bottom = Math.max(bottom, H / 2 + (this.end - anchor) * u) + this.bottomGap * u;
    } else {
      bottom = this.flow(W, u);
    }
    // Arrêts : la page s'arrête quand la pièce est au milieu de l'écran (dans l'ordre de la page) ; ses pauses
    // deviennent des arrêts du scroll (avec la résistance de l'accueil).
    this.holds = [];
    const stops: number[] = [];
    let extra = 0;
    for (const p of this.pieces.filter((q) => q.pin > 0 && !q.el.hidden).sort((a, b) => a.y - b.y)) {
      const len = p.pin * u * (mobile ? 0.6 : 1);
      const start = p.y + p.h / 2 - H / 2 + extra;
      this.holds.push({ start, len, piece: p });
      for (const f of p.pauses) stops.push(start + f * len);
      extra += len;
    }
    bottom += extra;
    for (const p of this.pieces) p.laidOut?.(p, this.m);
    caseScroll.setMax(bottom - H);
    caseScroll.setStops(stops);
    this.render(caseScroll.scroll, caseScroll.velocity, 0, performance.now());
  }

  // Mobile : à la suite, dans l'ordre de lecture.
  private flow(W: number, u: number): number {
    const { margin, gap, scatter } = config.cases.mobile;
    const mg = margin * u;
    const gp = gap * u;
    const inner = W - 2 * mg;
    const cw = (inner - gp) / 2;
    let y = 104 * u; // sous le header
    const cols = [y, y];
    let n = 0;
    const flush = () => {
      y = Math.max(y, cols[0], cols[1]);
      cols[0] = cols[1] = y;
    };
    for (const p of [...this.pieces].sort((a, b) => a.order - b.order || a.rect.x - b.rect.x)) {
      p.el.hidden = p.mobile === 'skip';
      if (p.mobile === 'skip') continue;
      if (p.mobile === 'text') {
        flush();
        p.w = p.maxW ? Math.min(p.maxW * u, inner) : inner;
        p.el.style.width = `${p.w}px`;
        p.el.style.height = '';
        p.h = p.kind === 'text' ? p.el.offsetHeight : (p.mobileH ?? p.rect.h * 0.78) * u;
        if (p.kind !== 'text') p.el.style.height = `${p.h}px`;
        p.x = (W - p.w) / 2;
        y += n ? gp * 2 : 0;
        p.y = y;
        y += p.h + gp * 2;
        cols[0] = cols[1] = y;
      } else if (p.mobile === 'full' || p.mobile === 'solo') {
        flush();
        const full = p.mobile === 'full' && p.rect.w >= 1400;
        p.w = full ? W : p.mobile === 'solo' ? inner * (p.mobileW ?? 0.6) : inner;
        p.h = p.mobileH !== undefined ? p.mobileH * u : ((p.rect.h - p.fixedH) / p.rect.w) * p.w + p.fixedH * u;
        p.x = full ? 0 : (W - p.w) / 2;
        p.y = y;
        p.el.style.width = `${p.w}px`;
        p.el.style.height = `${p.h}px`;
        y += p.h + gp;
        cols[0] = cols[1] = y;
      } else {
        const c = cols[0] <= cols[1] ? 0 : 1;
        p.w = this.scatter ? Math.min(cw, p.rect.w * scatter * (W / 402)) : cw;
        p.h = ((p.rect.h - p.fixedH) / p.rect.w) * p.w + p.fixedH * u;
        // Côté dispersé : un décalage tiré au hasard (stable) dans la colonne (rangé si scatter est faux).
        const r = this.scatter ? Math.abs(Math.sin(p.rect.x * 12.9898 + p.rect.y * 78.233) * 43758.5453) % 1 : 0;
        p.x = mg + c * (cw + gp) + r * (cw - p.w);
        p.y = cols[c] + (r < 0.5 ? r * 18 * u : 0);
        p.el.style.width = `${p.w}px`;
        p.el.style.height = `${p.h}px`;
        cols[c] = p.y + p.h + gp;
      }
      n++;
    }
    flush();
    return y + 140 * u;
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.render(caseScroll.scroll, caseScroll.velocity, dt, now);
    this.frameId = requestAnimationFrame(this.loop);
  };

  /** Scroll de la page (les arrêts déduits) et pièce arrêtée en ce moment, s'il y en a une. */
  pageScroll(s: number): { se: number; held: boolean } {
    let se = s;
    let held = false;
    for (const h of this.holds) {
      const k = Math.min(h.len, Math.max(0, s - h.start));
      h.piece.progress = h.len ? k / h.len : 0;
      if (k > 0 && k < h.len) held = true;
      se -= k;
    }
    return { se, held };
  }

  /** Scroll réel pour amener une pièce au milieu de l'écran (avant son arrêt éventuel). */
  scrollTo(p: Piece): number {
    const { H } = this.m;
    let target = p.y + p.h / 2 - H / 2;
    for (const h of this.holds) if (h.piece.y < p.y || h.piece === p) target += h.piece === p ? 0 : h.len;
    return target;
  }

  private render(s: number, vReal: number, dt: number, now: number): void {
    const { H } = this.m;
    const reduced = this.reduced.matches;
    const { se, held } = this.pageScroll(s);
    const v = held ? 0 : vReal;
    const moving = v !== 0 && !reduced;
    const ctx: FrameCtx = { t: (now - this.t0) / 1000, dt, s: se, v, m: this.m, top: 0, reduced };
    const { from, stagger } = config.cases.reveal;
    let entering = 0;
    for (const p of this.pieces) {
      if (p.el.hidden) continue;
      const top = p.y - se;
      const near = top + p.h > -H * 0.3 && top < H * 1.3;
      if (near !== p.shown) {
        p.shown = near;
        p.el.style.visibility = near ? '' : 'hidden';
        if (near) for (const img of p.el.querySelectorAll<HTMLImageElement>('img[data-src]')) {
          img.src = img.dataset.src!;
          img.removeAttribute('data-src');
        }
        for (const vid of p.el.querySelectorAll('video')) {
          if (near) {
            loadVideo(vid);
            if (!reduced || vid.dataset.top) void vid.play().catch(() => {});
          } else vid.pause();
        }
      }
      if (!near) continue;
      if (p.reveal && !p.isIn && (reduced || top < H * from)) {
        p.isIn = true;
        p.el.style.setProperty('--delay', `${reduced ? 0 : entering++ * stagger}s`);
        p.el.classList.add('is-in');
      }
      const fx = moving && p.twist ? drum(top + p.h / 2 - H / 2, H, v, p.h) : { rotX: 0, z: 0 };
      const transform = `translate3d(${(p.x + p.dx).toFixed(2)}px, ${top.toFixed(2)}px, ${fx.z.toFixed(2)}px)${fx.rotX ? ` rotateX(${fx.rotX.toFixed(5)}rad)` : ''}`;
      if (transform !== p.transform) {
        p.transform = transform;
        p.el.style.transform = transform;
      }
      if (p.frame) {
        ctx.top = top;
        p.frame(ctx, p);
      }
    }
    this.tick?.(ctx);
  }
}
