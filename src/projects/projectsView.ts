import '../styles/projects.css';
import { config, type Corner } from '../config';
import { onLang, tr } from '../i18n';
import { go, onPage, page } from '../router';
import { tint } from '../ui/tint';
import { readUnit } from '../ui/unit';
import { Glow } from '../works/glow';
import { FRUITS, REST, type Card } from './fruits';
import { projectsState } from './state';

const LABEL = { en: 'Projects', fr: 'Projets' };
const SOON = { en: 'coming soon', fr: 'bientôt' };

/**
 * Page Projects (à /projects ; la 3D de l'arbre : src/scene/projectsScene.ts). Le texte du centre (vrai texte, en
 * négatif comme ceux des projets, au-dessus du canvas) et, sur chaque fruit, un vrai élément transparent : le curseur passe en CLICK!,
 * le clavier et les lecteurs d'écran marchent. Au survol (au doigt : premier tap), le fruit brille, une miniature
 * s'ouvre à côté (16:9, coin contre coin) et le texte change en fondu flou ; au clic (deuxième
 * tap), un fruit qui a sa page l'ouvre (cases, NDA), les autres se secouent sur leur tige. Réglages : config.projects.
 */
export class ProjectsView {
  private root = document.createElement('section');
  private heading = document.createElement('h2');
  private text = document.createElement('div');
  private layers = [document.createElement('p'), document.createElement('p')];
  private front = 0; // calque de texte affiché
  private shown = -2; // texte affiché : -1 repos, i un fruit, -2 rien
  private buttons: HTMLElement[] = [];
  private card = document.createElement('div');
  private media: (HTMLElement | null)[] = FRUITS.map(() => null);
  private glow: Glow;
  private glowTimer = 0;
  private leaveTimer = 0;
  private appearTimer = 0;
  private waitFrame = 0;
  private armed = -1; // au doigt : fruit déjà tapé une fois
  private touch = false;
  private centers: [number, number][] = [];
  private R = 50;
  private mobileQuery = window.matchMedia('(max-width: 767px)');
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(parent: HTMLElement) {
    const r = this.root;
    r.className = 'projects';
    this.heading.className = 'sr-only';
    // Le texte vit hors de .projects (qui isole les mélanges) : en négatif, il doit se mélanger avec le canvas.
    this.text.className = 'projects__text';
    for (const p of this.layers) {
      p.className = 'projects__say';
      this.text.append(p);
    }
    this.card.className = 'projects__card';
    this.card.setAttribute('aria-hidden', 'true');
    this.glow = new Glow(this.card);
    r.append(this.heading, this.card);

    FRUITS.forEach((fruit, i) => {
      const el: HTMLElement = document.createElement(fruit.page ? 'a' : 'button');
      el.className = 'projects__fruit';
      if (el instanceof HTMLAnchorElement) el.href = `/projects/${fruit.page}`;
      else el.setAttribute('type', 'button');
      el.addEventListener('pointerdown', (e) => (this.touch = e.pointerType !== 'mouse'));
      el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.enter(i));
      el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.leave(i));
      el.addEventListener('focus', () => el.matches(':focus-visible') && this.enter(i));
      el.addEventListener('blur', () => this.leave(i));
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        // Au doigt : le premier tap montre (texte et miniature), le deuxième ouvre.
        if (this.touch && this.armed !== i) {
          this.armed = i;
          this.enter(i);
          return;
        }
        this.pick(i);
      });
      this.buttons.push(el);
      r.append(el);
    });
    parent.append(r, this.text);
    for (const p of this.layers) tint(p);

    // Un tap ailleurs referme.
    document.addEventListener('click', () => {
      if (this.armed < 0) return;
      const i = this.armed;
      this.armed = -1;
      this.leave(i, true);
    });
    window.addEventListener('resize', () => this.layout());
    onLang(() => {
      this.render();
      this.layout();
    });
    onPage((p) => (p === 'projects' ? this.open() : this.close()));
    this.render();
    this.layout();
    if (page === 'projects') this.open();
    if (import.meta.env.DEV) Object.assign(window, { __projectsView: this }); // pour les tests
  }

  // Libellés et texte affiché, dans la langue courante.
  private render(): void {
    this.root.setAttribute('aria-label', tr(LABEL));
    this.heading.textContent = tr(LABEL);
    FRUITS.forEach((fruit, i) => {
      const n = String(fruit.number).padStart(2, '0');
      this.buttons[i].setAttribute('aria-label', `${n} — ${fruit.name}${fruit.soon ? ` (${tr(SOON)})` : ''}`);
    });
    if (this.shown > -2) this.layers[this.front].innerHTML = this.linesOf(this.shown);
  }

  // Les lignes du texte ; une ligne trop longue pour le bloc ne se coupe que dans un de ses trous (les morceaux
  // entre deux trous restent d'un bloc).
  private linesOf(i: number): string {
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return tr(i < 0 ? REST : FRUITS[i].lines)
      .map((line) => line.split(/( {3,})/).map((part) => (/^ +$/.test(part) ? part : `<span class="projects__seg">${esc(part)}</span>`)).join(''))
      .join('\n');
  }

  // Positions : celles de config.projects.fruits, depuis le centre de l'écran, à l'échelle --u.
  private layout(): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const u = readUnit();
    const mobile = this.mobileQuery.matches;
    const c = config.projects;
    const s = this.text.style;
    s.setProperty('--say-width', String(mobile ? c.text.mobileWidth : c.text.width));
    s.setProperty('--say-fade', `${c.text.fade}s`);
    s.setProperty('--say-blur', String(c.text.blur));
    const D = (mobile ? c.fruit.mobileSize : c.fruit.size) * u;
    this.R = D / 2;
    this.centers = c.fruits.map((f) => {
      const [x, y] = mobile ? f.mobile : f.pos;
      return [W / 2 + x * u, H / 2 + y * u];
    });
    this.buttons.forEach((el, i) => {
      const [x, y] = this.centers[i];
      const size = D * 1.3;
      Object.assign(el.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
    });
    const [cw, ch] = mobile ? c.card.mobileSize : c.card.size;
    this.card.style.width = `${cw * u}px`;
    this.card.style.height = `${ch * u}px`;
    this.glow.resize(cw * u, ch * u, u);
    if (projectsState.hovered >= 0) this.placeCard(projectsState.hovered);
  }

  // La miniature, coin contre coin avec le fruit (côté config), gardée dans l'écran ; sur mobile, centrée sous le texte.
  private placeCard(i: number): void {
    const u = readUnit();
    const card = config.projects.card;
    if (this.mobileQuery.matches) {
      const [mw] = card.mobileSize;
      const left = window.innerWidth / 2 - (mw * u) / 2;
      const top = window.innerHeight / 2 + card.mobileTop * u;
      Object.assign(this.card.style, { left: `${left}px`, top: `${top}px`, transformOrigin: '50% 0%' });
      return;
    }
    const [cw, ch] = card.size;
    const w = cw * u;
    const h = ch * u;
    const [x, y] = this.centers[i];
    const R = this.R * config.projects.hover.scale;
    const corner: Corner = config.projects.fruits[i].card;
    let left = corner.endsWith('left') ? x - R - w : x + R;
    let top = corner.startsWith('top') ? y - R - h : y + R;
    left = Math.min(window.innerWidth - w - 8 * u, Math.max(8 * u, left));
    top = Math.min(window.innerHeight - h - 8 * u, Math.max(70 * u, top));
    Object.assign(this.card.style, { left: `${left}px`, top: `${top}px`, transformOrigin: `${corner.endsWith('left') ? 100 : 0}% ${corner.startsWith('top') ? 100 : 0}%` });
  }

  private open(): void {
    this.close();
    this.shown = -2;
    for (const p of this.layers) p.classList.remove('is-on');
    // Le texte de repos arrive quand l'arbre a poussé (après l'écran de chargement si on arrive directement).
    const wait = () => {
      if (page !== 'projects') return;
      if (projectsState.openedAt < 0) {
        this.waitFrame = requestAnimationFrame(wait);
        return;
      }
      const at = this.reduced.matches ? 0 : config.projects.text.appear * 1000 - (performance.now() - projectsState.openedAt);
      this.appearTimer = window.setTimeout(() => this.say(-1), Math.max(0, at));
    };
    wait();
  }

  private close(): void {
    cancelAnimationFrame(this.waitFrame);
    clearTimeout(this.appearTimer);
    clearTimeout(this.leaveTimer);
    this.armed = -1;
    this.hideCard();
    projectsState.hovered = -1;
  }

  private enter(i: number): void {
    clearTimeout(this.leaveTimer);
    if (projectsState.hovered === i) return;
    projectsState.hovered = i;
    this.say(i);
    this.showCard(i);
  }

  // En quittant un fruit : petit délai avant le texte de repos (pas de clignotement d'un fruit à l'autre).
  private leave(i: number, now = false): void {
    if (projectsState.hovered !== i) return;
    clearTimeout(this.leaveTimer);
    const done = () => {
      if (projectsState.hovered !== i) return;
      projectsState.hovered = -1;
      this.hideCard();
      this.say(-1);
    };
    if (now) done();
    else this.leaveTimer = window.setTimeout(done, config.projects.text.leave * 1000);
  }

  // Clic : un fruit qui a sa page l'ouvre ; les autres, pas encore mûrs, se secouent sur leur tige.
  private pick(i: number): void {
    const fruit = FRUITS[i];
    if (fruit.page) {
      projectsState.hovered = -1;
      go('case', fruit.page);
    } else projectsState.shakes[i] = performance.now();
  }

  // Texte du centre : fondu flou court entre deux calques.
  private say(i: number): void {
    if (i === this.shown) return;
    this.shown = i;
    const next = 1 - this.front;
    this.layers[next].innerHTML = this.linesOf(i);
    this.layers[next].classList.add('is-on');
    this.layers[this.front].classList.remove('is-on');
    this.front = next;
  }

  private showCard(i: number): void {
    for (const [j, el] of this.media.entries()) {
      if (!el) continue;
      el.hidden = j !== i;
      if (el instanceof HTMLVideoElement && j !== i) el.pause();
    }
    const el = this.media[i] ?? (this.media[i] = this.buildMedia(FRUITS[i].card));
    el.hidden = false;
    clearInterval(this.glowTimer);
    if (el instanceof HTMLVideoElement) {
      el.play().catch(() => undefined);
      const paint = () => this.glow.paint(el);
      paint();
      this.glowTimer = window.setInterval(paint, 1000 / config.works.glow.videoFps);
    } else this.glow.paint(el as HTMLCanvasElement | HTMLImageElement);
    this.placeCard(i);
    this.card.classList.add('is-on');
  }

  private hideCard(): void {
    clearInterval(this.glowTimer);
    this.card.classList.remove('is-on');
    for (const el of this.media) if (el instanceof HTMLVideoElement) el.pause();
  }

  // La miniature : la vidéo du case (muette), une image (BTSO), un aplat vert, ou une mosaïque rose et verte (NDA).
  private buildMedia(card: Card): HTMLElement {
    let el: HTMLElement;
    if (card.kind === 'video') {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', poster: card.poster, src: card.video });
      el = v;
    } else if (card.kind === 'image') {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      // Le halo prend ses couleurs une fois l'image chargée (si la carte est encore ouverte sur elle).
      img.addEventListener('load', () => {
        if (!img.hidden) this.glow.paint(img);
      });
      img.src = card.image;
      el = img;
    } else {
      // Un canvas, pour que le halo (glow.ts) en prenne les couleurs.
      const cv = document.createElement('canvas');
      const g = cv.getContext('2d')!;
      if (card.kind === 'flat') {
        cv.width = cv.height = 4;
        g.fillStyle = card.color;
        g.fillRect(0, 0, 4, 4);
      } else {
        cv.width = 16;
        cv.height = 9;
        let s = 7;
        const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
        const colors = ['#ff1fb4', '#ff1fb4', '#ff6fcf', '#41f373', '#2bd65d', '#c9128a'];
        for (let y = 0; y < 9; y++)
          for (let x = 0; x < 16; x++) {
            g.fillStyle = colors[Math.floor(rand() * colors.length)];
            g.fillRect(x, y, 1, 1);
          }
      }
      el = cv;
    }
    el.className = 'projects__media';
    this.card.append(el);
    return el;
  }
}
