import { config } from '../config';
import { onLang, tr } from '../i18n';

/**
 * Page NDA (/projects/nda ; demande du DA) : une bouillie de pixels floue qui bouge, le texte du DA au centre,
 * en différence pure (blanc en mode différence, sans les jumeaux de tint : vert sur le rose, rose sur le vert ;
 * le dégradé des négatifs le mettait en vert sur le vert). Rien sur les projets eux-mêmes : aucun nom, aucune image, aucun
 * indice (le dépôt est public). Les pixels : une petite grille aux couleurs du site, tirées dans un bruit qui
 * glisse, agrandie sans lissage puis floutée (CSS). Réglages : config.cases.nda.
 */
const TEXT = {
  en: 'I ALSO WORK IN A LOT OF NDA PROJECT, NOT COOL BUT I UNDERSTAND',
  fr: 'JE BOSSE AUSSI SUR PLEIN DE PROJETS SOUS NDA, PAS COOL MAIS JE COMPRENDS',
};
const LABEL = { en: 'NDA projects', fr: 'Projets sous NDA' };

// Bruit de valeur lissé (déterministe), en 3D : x, y et le temps.
const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = smooth(x - xi), fy = smooth(y - yi), fz = smooth(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (k: number) =>
    lerp(lerp(hash(xi, yi, k), hash(xi + 1, yi, k), fx), lerp(hash(xi, yi + 1, k), hash(xi + 1, yi + 1, k), fx), fy);
  return lerp(plane(zi), plane(zi + 1), fz);
}

export class NdaPage {
  readonly root = document.createElement('div');
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private text = document.createElement('p');
  private frame = 0;
  private last = 0;
  private t0 = performance.now();
  private colors: [number, number, number][];
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private mobileQuery = window.matchMedia('(max-width: 767px)');

  constructor() {
    const c = config.cases.nda;
    this.colors = c.colors.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]);
    this.root.className = 'case__page nda';
    this.root.hidden = true;
    this.root.setAttribute('role', 'region');
    this.canvas.className = 'nda__pixels';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.text.className = 'nda__text';
    this.root.style.setProperty('--nda-blur', String(c.blur));
    this.root.append(this.canvas, this.text);
    const render = () => {
      this.text.textContent = tr(TEXT);
      this.root.setAttribute('aria-label', tr(LABEL));
    };
    render();
    onLang(render);
    window.addEventListener('resize', () => !this.root.hidden && this.resize());
  }

  open(): void {
    this.root.hidden = false;
    this.resize();
    cancelAnimationFrame(this.frame);
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      if (now - this.last < 1000 / config.cases.nda.fps) return; // les pixels sautent à petite cadence
      this.last = now;
      this.draw(now);
    };
    if (this.reduced.matches) this.draw(this.t0);
    else this.frame = requestAnimationFrame(loop);
  }

  close(): void {
    cancelAnimationFrame(this.frame);
    this.root.hidden = true;
  }

  // La grille garde des pixels carrés : config.cases.nda.cells sur la largeur (mobileCells sur mobile).
  private resize(): void {
    const c = config.cases.nda;
    const w = this.mobileQuery.matches ? c.mobileCells : c.cells;
    const h = Math.max(1, Math.round((w * window.innerHeight) / window.innerWidth));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.draw(performance.now());
  }

  private draw(now: number): void {
    const { width: w, height: h } = this.canvas;
    const c = config.cases.nda;
    const t = ((now - this.t0) / 1000) * c.speed;
    const img = this.g.createImageData(w, h);
    const n = this.colors.length;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Deux octaves qui glissent dans des sens différents : des plaques qui se mélangent et se déforment.
        const v = 0.65 * noise(x * c.scale + t * 0.7, y * c.scale - t * 0.4, t) + 0.35 * noise(x * c.scale * 2.3 - t, y * c.scale * 2.3 + t * 0.5, t * 1.7 + 9);
        const k = Math.min(1, Math.max(0, (v - 0.5) * c.spread + 0.5)); // le bruit reste vers le milieu : on l'étale
        const [r, g, b] = this.colors[Math.min(n - 1, Math.floor(k * n))];
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    this.g.putImageData(img, 0, 0);
  }
}
