import { config } from '../config';
import { nav } from '../nav';
import { page } from '../router';

type Listener = (scroll: number, velocity: number) => void;

/**
 * Scroll des pages case (le scroll de l'accueil, src/nav.ts, est suspendu pendant ce temps) : libre, avec l'inertie
 * de l'accueil (pas d'aimant). Molette / trackpad, doigt (avec élan), clavier. Bloqué pendant le pong et
 * l'agrandissement d'une image (nav.locked, lightbox). Arrêts éventuels (posés par la page : les affiches de F1) :
 * comme à l'accueil, chaque geste y « dépense » d'abord config.works.resistance hauteurs d'écran, puis il passe.
 */
class CaseScroll {
  /** Position affichée (lissée), en px. */
  scroll = 0;
  /** Vitesse lissée, en px/s. */
  velocity = 0;
  /** Bas de la page (px de scroll), posé par la page affichée. */
  max = 0;
  /** Bloqué (agrandissement ouvert). */
  paused = false;

  private target = 0;
  private listeners: Listener[] = [];
  private frame = 0;
  private last = 0;
  private touch: { y: number; t: number; v: number } | null = null;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private stops: number[] = [];
  private spent = new Map<number, number>(); // résistance déjà dépensée à chaque arrêt pendant le geste en cours
  private gestureFrom = 0;
  private lastInput = 0;

  constructor() {
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('touchend', this.onTouchEnd);
    window.addEventListener('keydown', this.onKey);
  }

  onScroll(fn: Listener): void {
    this.listeners.push(fn);
  }

  /** Va en douceur à une position. */
  goTo(y: number): void {
    this.target = Math.min(this.max, Math.max(0, y));
    this.animate();
  }

  /** Saute à une position, sans animation. */
  jump(y: number): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.scroll = this.target = Math.min(this.max, Math.max(0, y));
    this.velocity = 0;
    this.emit();
  }

  /** Nouvelle hauteur de page : la position reste dans les bornes. */
  setMax(max: number): void {
    this.max = Math.max(0, max);
    if (this.target > this.max || this.scroll > this.max) this.jump(Math.min(this.scroll, this.max));
  }

  /** Arrêts de la page affichée (px de scroll). */
  setStops(stops: number[]): void {
    this.stops = [...stops].sort((a, b) => a - b);
    this.spent.clear();
  }

  private get active(): boolean {
    return page === 'case' && !nav.locked && !this.paused;
  }

  private startGesture(): void {
    this.gestureFrom = this.target;
    this.spent.clear();
  }

  // Avance la cible ; un arrêt franchi (sauf celui d'où part le geste) retient le geste tant qu'il n'a pas dépensé la
  // résistance (même règle que l'accueil, src/nav.ts).
  private push(delta: number): void {
    const from = this.target;
    let to = Math.min(this.max, Math.max(0, from + delta));
    const resistance = window.innerHeight * config.works.resistance;
    for (const stop of delta < 0 ? [...this.stops].reverse() : this.stops) {
      if (Math.abs(stop - this.gestureFrom) < 2) continue;
      const crossing = delta > 0 ? from <= stop && to > stop : from >= stop && to < stop;
      if (!crossing) continue;
      const key = Math.round(stop);
      const spent = this.spent.get(key) ?? 0;
      const beyond = Math.abs(to - stop);
      if (spent + beyond < resistance) {
        this.spent.set(key, spent + beyond);
        to = stop;
        break;
      }
      this.spent.set(key, resistance);
      to = stop + Math.sign(delta) * (spent + beyond - resistance);
    }
    this.goTo(to);
  }

  private onWheel = (e: WheelEvent) => {
    if (!this.active) return;
    e.preventDefault();
    const now = performance.now();
    if (now - this.lastInput > config.works.gestureQuietMs) this.startGesture();
    this.lastInput = now;
    const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
    this.push(d * config.works.wheelMultiplier);
  };

  private onTouchStart = (e: TouchEvent) => {
    if (!this.active) return;
    const t = e.touches[0];
    this.touch = { y: t.clientY, t: performance.now(), v: 0 };
    this.startGesture();
  };

  private onTouchMove = (e: TouchEvent) => {
    const g = this.touch;
    if (!g) return;
    e.preventDefault();
    const t = e.touches[0];
    const now = performance.now();
    const d = (g.y - t.clientY) * config.works.touchMultiplier;
    g.v = 0.8 * g.v + 0.2 * (d / Math.max(1, now - g.t));
    g.y = t.clientY;
    g.t = now;
    this.push(d);
  };

  private onTouchEnd = () => {
    const g = this.touch;
    this.touch = null;
    if (g) this.push(g.v * config.works.touchMomentum); // élan
  };

  private onKey = (e: KeyboardEvent) => {
    if (!this.active) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const H = window.innerHeight;
    const map: Record<string, () => void> = {
      ArrowDown: () => this.push(H * 0.25),
      ArrowUp: () => this.push(-H * 0.25),
      PageDown: () => this.push(H * 0.85),
      PageUp: () => this.push(-H * 0.85),
      ' ': () => this.push(e.shiftKey ? -H * 0.85 : H * 0.85),
      End: () => this.goTo(this.max),
      Home: () => this.goTo(0),
    };
    const action = map[e.key];
    if (!action) return;
    e.preventDefault();
    this.startGesture(); // chaque touche est un geste
    action();
  };

  private animate(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    const prev = this.scroll;
    const k = this.reduced.matches ? 30 : config.works.smooth;
    this.scroll += (this.target - this.scroll) * (1 - Math.exp(-k * dt));
    if (Math.abs(this.target - this.scroll) < 0.3) this.scroll = this.target;
    const v = dt > 0 ? (this.scroll - prev) / dt : 0;
    this.velocity += (v - this.velocity) * (1 - Math.exp(-12 * dt));
    if (this.scroll === this.target && Math.abs(this.velocity) < 5) this.velocity = 0;
    this.emit();
    this.frame = this.scroll !== this.target || this.velocity !== 0 ? requestAnimationFrame(this.tick) : 0;
  };

  private emit(): void {
    for (const fn of this.listeners) fn(this.scroll, this.velocity);
  }
}

export const caseScroll = new CaseScroll();
