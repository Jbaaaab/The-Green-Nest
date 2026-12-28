import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three';

/**
 * Les fruits de la page Projects (demande du DA : « des pommes avec des peaux d'orange », « le côté rugueux de
 * l'orange mais en chromé, un peu de profondeur ») : une forme de pomme (creux de la queue, épaules, petit creux en
 * bas, cinq bosses à peine marquées), et une carte de normales calculée une fois : les pores d'une peau d'orange
 * (des creux serrés, plus quelques plus fins), et leur ombre (canal alpha) pour la profondeur.
 *
 * La carte est en coordonnées du fruit (« object space ») : chaque texel porte la vraie normale de la pomme à cet
 * endroit, pores compris. Le maillage peut rester simple : l'éclairage est celui de la surface exacte.
 */

const TAU = Math.PI * 2;

export type AppleShape = {
  squash: number; // hauteur / largeur
  shoulder: number; // plus large en haut qu'en bas
  top: number; // creux de la queue : profondeur
  topWidth: number; // et largeur (radians)
  bottom: number; // petit creux en bas
  bottomWidth: number;
  lobes: number; // cinq bosses vers le bas
};

export type Peel = {
  spacing: number; // écart des pores (× le rayon)
  depth: number; // profondeur des pores (× le rayon)
  width: number; // largeur d'un pore (× l'écart)
  fine: readonly [number, number]; // pores fins : écart, profondeur
  ao: number; // ombre au fond des pores
  cavity: number; // ombre au fond du creux de la queue
  size: readonly [number, number]; // texels (autour, de haut en bas)
};

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Rayon (× R) dans la direction θ (depuis le haut), φ (autour), avant l'écrasement vertical. */
export function appleRadius(th: number, ph: number, o: AppleShape): number {
  return (
    1 +
    o.shoulder * Math.cos(th) -
    o.top * Math.exp(-((th / o.topWidth) ** 2)) -
    o.bottom * Math.exp(-(((Math.PI - th) / o.bottomWidth) ** 2)) +
    0.03 * Math.sin(th) ** 2 +
    o.lobes * Math.cos(5 * ph) * smoothstep(0.45 * Math.PI, 0.85 * Math.PI, th) * (1 - smoothstep(0.88 * Math.PI, Math.PI, th))
  );
}

/** Point de la pomme (rayon 1), dans out. */
export function applePoint(th: number, ph: number, o: AppleShape, out: number[]): number[] {
  const r = appleRadius(th, ph, o);
  out[0] = r * Math.sin(th) * Math.sin(ph);
  out[1] = r * Math.cos(th) * o.squash;
  out[2] = r * Math.sin(th) * Math.cos(ph);
  return out;
}

/** La pomme, de rayon R : une grille (θ, φ) avec ses UV (u : φ / 2π, v : θ / π), comme la carte de normales. */
export function appleGeometry(R: number, o: AppleShape, rows = 40, cols = 64): BufferGeometry {
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
  const uv = new Float32Array((rows + 1) * (cols + 1) * 2);
  const p = [0, 0, 0];
  for (let k = 0; k <= rows; k++) {
    for (let j = 0; j <= cols; j++) {
      applePoint((Math.PI * k) / rows, (TAU * j) / cols, o, p);
      const i = k * (cols + 1) + j;
      pos.set([p[0] * R, p[1] * R, p[2] * R], i * 3);
      uv.set([j / cols, k / rows], i * 2);
    }
  }
  const index: number[] = [];
  for (let k = 0; k < rows; k++) {
    for (let j = 0; j < cols; j++) {
      const a = k * (cols + 1) + j;
      const c = a + cols + 1;
      if (k > 0) index.push(a, c, a + 1);
      if (k < rows - 1) index.push(a + 1, c, c + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Hasard déterministe : la même peau à chaque visite.
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Les pores : un point semé par case (un pore chacun), un creux en cloche autour. Somme des creux voisins (pas
 * seulement le plus proche : sinon la normale saute d'un pore à l'autre et la peau fait de la mousse). out : creux
 * cumulé (0 : rien, 1 : au fond d'un pore), et sa pente (x, y, z).
 */
function cells(spacing: number, width: number, seed: number): (x: number, y: number, z: number, out: number[]) => void {
  const half = 1.4;
  const n = Math.ceil((2 * half) / spacing) + 1;
  const f = new Float32Array(n * n * n * 3);
  const rand = random(seed);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        const o = ((i * n + j) * n + k) * 3;
        f[o] = -half + (i + 0.5 + (rand() - 0.5) * 0.8) * spacing;
        f[o + 1] = -half + (j + 0.5 + (rand() - 0.5) * 0.8) * spacing;
        f[o + 2] = -half + (k + 0.5 + (rand() - 0.5) * 0.8) * spacing;
      }
    }
  }
  const iw2 = 1 / (width * width);
  return (x, y, z, out) => {
    const ci = Math.floor((x + half) / spacing);
    const cj = Math.floor((y + half) / spacing);
    const ck = Math.floor((z + half) / spacing);
    let h = 0;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let i = Math.max(0, ci - 1); i <= Math.min(n - 1, ci + 1); i++) {
      for (let j = Math.max(0, cj - 1); j <= Math.min(n - 1, cj + 1); j++) {
        for (let k = Math.max(0, ck - 1); k <= Math.min(n - 1, ck + 1); k++) {
          const o = ((i * n + j) * n + k) * 3;
          const dx = x - f[o];
          const dy = y - f[o + 1];
          const dz = z - f[o + 2];
          const q = (dx * dx + dy * dy + dz * dz) * iw2;
          if (q > 9) continue;
          const b = Math.exp(-q);
          h += b;
          // Pente de la cloche : vers son fond.
          gx -= 2 * iw2 * b * dx;
          gy -= 2 * iw2 * b * dy;
          gz -= 2 * iw2 * b * dz;
        }
      }
    }
    out[0] = h;
    out[1] = gx;
    out[2] = gy;
    out[3] = gz;
  };
}

let cache: { key: string; tex: DataTexture } | null = null;

/** La carte : normales de la pomme avec ses pores (RGB), ombre des pores et du creux (A). */
export function peelMap(o: AppleShape, peel: Peel, anisotropy = 8): DataTexture {
  const key = JSON.stringify([o, peel]);
  if (cache?.key === key) return cache.tex;
  const [W, H] = peel.size;
  const data = new Uint8Array(W * H * 4);
  const layers = [
    { at: cells(peel.spacing, peel.width * peel.spacing, 11), depth: peel.depth },
    { at: cells(peel.fine[0], peel.width * peel.fine[0], 29), depth: peel.fine[1] },
  ];
  const P = [0, 0, 0];
  const A = [0, 0, 0];
  const B = [0, 0, 0];
  const C = [0, 0, 0];
  const D = [0, 0, 0];
  const hit = [0, 0, 0, 0];
  const e = 1e-3;
  for (let v = 0; v < H; v++) {
    const th = (Math.PI * (v + 0.5)) / H;
    for (let u = 0; u < W; u++) {
      const ph = (TAU * (u + 0.5)) / W;
      applePoint(th, ph, o, P);
      // Normale de la forme : dérivées de la surface (le long de θ, puis autour).
      applePoint(th + e, ph, o, A);
      applePoint(th - e, ph, o, B);
      applePoint(th, ph + e, o, C);
      applePoint(th, ph - e, o, D);
      const tx = A[0] - B[0];
      const ty = A[1] - B[1];
      const tz = A[2] - B[2];
      const sx = C[0] - D[0];
      const sy = C[1] - D[1];
      const sz = C[2] - D[2];
      let nx = ty * sz - tz * sy;
      let ny = tz * sx - tx * sz;
      let nz = tx * sy - ty * sx;
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-12) {
        nx = 0;
        ny = th < Math.PI / 2 ? 1 : -1;
        nz = 0;
        nl = 1;
      }
      nx /= nl;
      ny /= nl;
      nz /= nl;
      // Pores : la surface descend de depth × le creux cumulé ; sa pente penche la normale vers le fond des pores.
      let gx = 0;
      let gy = 0;
      let gz = 0;
      let pit = 0;
      for (const l of layers) {
        l.at(P[0], P[1], P[2], hit);
        gx -= l.depth * hit[1];
        gy -= l.depth * hit[2];
        gz -= l.depth * hit[3];
        pit = l === layers[0] ? Math.min(1, hit[0]) : Math.max(pit, 0.5 * Math.min(1, hit[0]));
      }
      const gn = gx * nx + gy * ny + gz * nz;
      let mx = nx - (gx - gn * nx);
      let my = ny - (gy - gn * ny);
      let mz = nz - (gz - gn * nz);
      const ml = Math.hypot(mx, my, mz) || 1;
      mx /= ml;
      my /= ml;
      mz /= ml;
      // Ombre : au fond des pores, et au fond du creux de la queue (un peu au creux du bas).
      const cav = 1 - peel.cavity * Math.exp(-((th / (0.75 * o.topWidth)) ** 2)) - 0.5 * peel.cavity * Math.exp(-(((Math.PI - th) / o.bottomWidth) ** 2));
      const ao = Math.max(0, (1 - peel.ao * pit) * cav);
      const i = (v * W + u) * 4;
      data[i] = Math.round((mx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((my * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((mz * 0.5 + 0.5) * 255);
      data[i + 3] = Math.round(ao * 255);
    }
  }
  const tex = new DataTexture(data, W, H, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  cache = { key, tex };
  return tex;
}
