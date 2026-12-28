import type { Vector3 } from 'three';

/**
 * Le gros bois de l'arbre (tronc et branches épaisses) en une seule surface : chaque branche est un tube qui
 * s'affine (des segments au rayon interpolé), et chaque branche se fond dans ce qui la porte par une union douce
 * (« smooth min », rayon k) : la jonction s'arrondit comme un vrai col de branche, sans couture. La surface est
 * maillée en voxels (« surface nets »), parcourus de proche en proche depuis la surface (pas tout le volume ; ni le
 * dos des branches, jamais vu), chaque sommet ramené exactement sur la surface, sa normale tirée du champ lui-même
 * (gradient exact) : un chrome sans facettes.
 *
 * Repère « maquette » : px de maquette, x à droite, y vers le bas, z vers l'écran.
 */

export type WoodSegment = {
  a: Vector3;
  b: Vector3;
  ra: number; // rayon en a
  rb: number; // rayon en b
  branch: number; // branche (dans l'ordre : les parents d'abord)
  k: number; // rayon de l'union douce avec ce qui la porte (0 : aucune)
  ba: number; // naissance en a (s)
  bb: number; // naissance en b
  ha: number; // brume derrière le texte en a (0 : le tronc reste net ; elle vient peu à peu après la fourche)
  hb: number; // en b
  flute: number; // cannelures (part du rayon ; le tronc)
  twist: number; // phase des cannelures
};

export type WoodMesh = {
  position: Float32Array; // repère « maquette »
  normal: Float32Array;
  axis: Float32Array; // le point de l'axe le plus proche (la pousse ouvre la branche depuis son axe)
  birth: Float32Array;
  haze: Float32Array;
  index: Uint32Array;
};

const OFF = 512; // (clés < 2^30 : des entiers « courts », rapides dans Map et Set)
const DIM = 1024;
const pack = (i: number, j: number, k: number) => ((i + OFF) * DIM + (j + OFF)) * DIM + (k + OFF);
const FLUTES = 9;
const G = 10; // cases de la grille des segments (px)
const SMOOTH = 4; // passes de lissage des normales

// Les 12 arêtes d'un cube (coins numérotés x + 2y + 4z).
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

/**
 * h : taille des voxels (px) ; yMax : rien en dessous (le bas de l'écran) ; back : le dos (normale vers le fond
 * au-delà de ce cosinus) n'est pas maillé. Les triangles sont orientés pour la scène (y vers le haut : l'image du
 * repère « maquette » dans un miroir).
 */
/** Moyenne de chaque normale avec celles de ses voisins (arêtes des triangles), passes fois. */
function smoothNormals(normal: Float32Array, index: number[], n: number, passes: number): void {
  const deg = new Int32Array(n + 1);
  for (let t = 0; t < index.length; t += 3) {
    deg[index[t]] += 2;
    deg[index[t + 1]] += 2;
    deg[index[t + 2]] += 2;
  }
  for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
  const nb = new Int32Array(deg[n]);
  const fill = new Int32Array(n); // où écrire le prochain voisin de chaque sommet (début de sa liste)
  for (let i = 1; i < n; i++) fill[i] = deg[i - 1];
  const link = (a: number, b: number) => {
    nb[fill[a]++] = b;
    nb[fill[b]++] = a;
  };
  for (let t = 0; t < index.length; t += 3) {
    link(index[t], index[t + 1]);
    link(index[t + 1], index[t + 2]);
    link(index[t + 2], index[t]);
  }
  let src: Float32Array = normal;
  let dst: Float32Array = new Float32Array(normal.length);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < n; i++) {
      let x = src[i * 3];
      let y = src[i * 3 + 1];
      let z = src[i * 3 + 2];
      for (let e = i ? deg[i - 1] : 0; e < deg[i]; e++) {
        const j = nb[e];
        x += src[j * 3];
        y += src[j * 3 + 1];
        z += src[j * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      dst[i * 3] = x / l;
      dst[i * 3 + 1] = y / l;
      dst[i * 3 + 2] = z / l;
    }
    [src, dst] = [dst, src];
  }
  if (src !== normal) normal.set(src);
}

export function meshWood(segs: WoodSegment[], h: number, yMax: number, back = -0.5): WoodMesh {
  const T0 = performance.now();
  const S = segs.length;
  const AX = new Float64Array(S);
  const AY = new Float64Array(S);
  const AZ = new Float64Array(S);
  const DX = new Float64Array(S);
  const DY = new Float64Array(S);
  const DZ = new Float64Array(S);
  const INV = new Float64Array(S);
  const RA = new Float64Array(S);
  const DR = new Float64Array(S);
  const K = new Float64Array(S);
  const FL = new Float64Array(S);
  const TW = new Float64Array(S);
  const BR = new Int32Array(S);
  segs.forEach((s, i) => {
    AX[i] = s.a.x;
    AY[i] = s.a.y;
    AZ[i] = s.a.z;
    DX[i] = s.b.x - s.a.x;
    DY[i] = s.b.y - s.a.y;
    DZ[i] = s.b.z - s.a.z;
    INV[i] = 1 / Math.max(1e-9, DX[i] * DX[i] + DY[i] * DY[i] + DZ[i] * DZ[i]);
    RA[i] = s.ra;
    DR[i] = s.rb - s.ra;
    K[i] = s.k;
    FL[i] = s.flute;
    TW[i] = s.twist;
    BR[i] = s.branch;
  });

  // Grille des segments : chaque case connaît ceux qui peuvent toucher la surface chez elle (dans l'ordre).
  const cells = new Map<number, Int32Array>();
  {
    const tmp = new Map<number, number[]>();
    segs.forEach((s, i) => {
      const m = Math.max(s.ra, s.rb) * (1 + s.flute) + s.k + 2 * h;
      const x0 = Math.floor((Math.min(s.a.x, s.b.x) - m) / G);
      const x1 = Math.floor((Math.max(s.a.x, s.b.x) + m) / G);
      const y0 = Math.floor((Math.min(s.a.y, s.b.y) - m) / G);
      const y1 = Math.floor((Math.max(s.a.y, s.b.y) + m) / G);
      const z0 = Math.floor((Math.min(s.a.z, s.b.z) - m) / G);
      const z1 = Math.floor((Math.max(s.a.z, s.b.z) + m) / G);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            // (le segment ne touche que les cases proches de lui, pas toute sa boîte)
            const cx = (x + 0.5) * G - s.a.x;
            const cy = (y + 0.5) * G - s.a.y;
            const cz = (z + 0.5) * G - s.a.z;
            const t = Math.min(1, Math.max(0, (cx * DX[i] + cy * DY[i] + cz * DZ[i]) * INV[i]));
            const d = Math.hypot(cx - DX[i] * t, cy - DY[i] * t, cz - DZ[i] * t);
            if (d > m + G * 0.87) continue;
            const key = pack(x, y, z);
            let l = tmp.get(key);
            if (!l) tmp.set(key, (l = []));
            l.push(i);
          }
        }
      }
    });
    for (const [key, l] of tmp) cells.set(key, Int32Array.from(l));
  }

  // Le champ et son gradient exact : chaque branche (son plus proche segment), fondue dans ce qui précède par une
  // union douce. f[0] : la distance ; f[1..3] : le gradient ; f[4] : le segment le plus proche ; f[5] : où sur lui.
  const f = new Float64Array(6);
  const field = (x: number, y: number, z: number, grad = true): number => {
    const list = cells.get(pack(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)));
    f[1] = f[2] = 0;
    f[3] = 1;
    f[4] = -1;
    if (!list) return (f[0] = G);
    let d = 1e9;
    let gx = 0;
    let gy = 0;
    let gz = 1;
    let cur = -1;
    let cm = 1e9;
    let cx = 0;
    let cy = 0;
    let cz = 1;
    let ck = 0;
    let best = 1e9;
    // Union douce : la valeur, et le gradient mélangé dans la même proportion.
    const fold = () => {
      const diff = Math.abs(d - cm);
      const k = ck;
      if (k <= 0 || diff >= k) {
        if (cm < d) {
          d = cm;
          gx = cx;
          gy = cy;
          gz = cz;
        }
        return;
      }
      const hh = (k - diff) / k;
      const wa = d < cm ? 1 - hh / 2 : hh / 2; // poids du gradient de ce qui précède
      d = Math.min(d, cm) - hh * hh * k * 0.25;
      gx = wa * gx + (1 - wa) * cx;
      gy = wa * gy + (1 - wa) * cy;
      gz = wa * gz + (1 - wa) * cz;
    };
    for (let n = 0; n < list.length; n++) {
      const s = list[n];
      if (BR[s] !== cur) {
        if (cur >= 0) fold();
        cur = BR[s];
        cm = 1e9;
        ck = K[s];
      }
      const px = x - AX[s];
      const py = y - AY[s];
      const pz = z - AZ[s];
      let t = (px * DX[s] + py * DY[s] + pz * DZ[s]) * INV[s];
      const inner = t > 0 && t < 1;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - DX[s] * t;
      const qy = py - DY[s] * t;
      const qz = pz - DZ[s] * t;
      const ql = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-9;
      let r = RA[s] + DR[s] * t;
      // Gradient : la direction depuis l'axe, moins la pente du rayon (et des cannelures).
      let rg = inner ? DR[s] * INV[s] : 0;
      let fx = 0;
      let fz = 0;
      if (FL[s] > 0) {
        const ang = FLUTES * Math.atan2(qz, qx) + TW[s];
        const w = 0.5 + 0.5 * Math.sin(ang);
        const m = 1 + FL[s] * w * w * w;
        const dm = FL[s] * 3 * w * w * 0.5 * Math.cos(ang) * FLUTES; // d(m)/d(angle)
        const rr = qx * qx + qz * qz || 1e-9;
        fx = (r * dm * -qz) / rr;
        fz = (r * dm * qx) / rr;
        rg *= m;
        r *= m;
      }
      const e = ql - r;
      if (e < cm) {
        cm = e;
        if (grad) {
          cx = qx / ql - rg * DX[s] - fx;
          cy = qy / ql - rg * DY[s];
          cz = qz / ql - rg * DZ[s] - fz;
        }
      }
      if (grad && e < best) {
        best = e;
        f[4] = s;
        f[5] = t;
      }
    }
    if (cur >= 0) fold();
    f[1] = gx;
    f[2] = gy;
    f[3] = gz;
    return (f[0] = d);
  };

  // Coins de la grille (valeurs gardées : chaque coin sert à 8 cases).
  const corners = new Map<number, number>();
  const val = (i: number, j: number, k: number): number => {
    const key = pack(i, j, k);
    let v = corners.get(key);
    if (v === undefined) {
      v = field(i * h, j * h, k * h, false);
      if (v === 0) v = 1e-9;
      corners.set(key, v);
    }
    return v;
  };

  // Parcours des cases traversées par la surface, de proche en proche, depuis des points posés sur chaque branche.
  const visited = new Set<number>();
  const queue: number[] = [];
  const visit = (i: number, j: number, k: number) => {
    const key = pack(i, j, k);
    if (!visited.has(key)) {
      visited.add(key);
      queue.push(key);
    }
  };
  for (let s = 0; s < S; s += 2) {
    const r = RA[s] + DR[s] * 0.5;
    const mx = AX[s] + DX[s] * 0.5;
    const my = AY[s] + DY[s] * 0.5;
    const mz = AZ[s] + DZ[s] * 0.5;
    for (const [ox, oy, oz] of [[0, 0, 1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0, -0.7, 0.7], [0, 0.7, 0.7]]) {
      visit(Math.floor((mx + ox * r) / h), Math.floor((my + oy * r) / h), Math.floor((mz + oz * r) / h));
    }
  }
  const cellIJK: number[] = [];
  const cellV: number[] = [];
  const vid = new Map<number, number>();
  const v = new Float64Array(8);
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head];
    const k = (key % DIM) - OFF;
    const rest = Math.floor(key / DIM);
    const j = (rest % DIM) - OFF;
    const i = Math.floor(rest / DIM) - OFF;
    if (j * h > yMax) continue;
    let neg = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = val(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1));
      if (v[c] < 0) neg++;
    }
    if (neg === 0 || neg === 8) continue;
    // Le dos (la surface tournée vers le fond) : ni maillé, ni parcouru.
    const gx = v[1] + v[3] + v[5] + v[7] - v[0] - v[2] - v[4] - v[6];
    const gy = v[2] + v[3] + v[6] + v[7] - v[0] - v[1] - v[4] - v[5];
    const gz = v[4] + v[5] + v[6] + v[7] - v[0] - v[1] - v[2] - v[3];
    if (gz < back * Math.hypot(gx, gy, gz)) continue;
    vid.set(key, cellIJK.length / 3);
    cellIJK.push(i, j, k);
    for (let c = 0; c < 8; c++) cellV.push(v[c]);
    visit(i - 1, j, k);
    visit(i + 1, j, k);
    visit(i, j - 1, k);
    visit(i, j + 1, k);
    visit(i, j, k - 1);
    visit(i, j, k + 1);
  }

  const T1 = performance.now();
  // Un sommet par case : moyenne des croisements sur ses arêtes, puis ramené sur la surface (Newton) ; normale : le
  // gradient du champ.
  const n = cellIJK.length / 3;
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const axis = new Float32Array(n * 3);
  const birth = new Float32Array(n);
  const haze = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const i = cellIJK[c * 3];
    const j = cellIJK[c * 3 + 1];
    const k = cellIJK[c * 3 + 2];
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let cnt = 0;
    for (let q = 0; q < 24; q += 2) {
      const e0 = EDGES[q];
      const e1 = EDGES[q + 1];
      const v0 = cellV[c * 8 + e0];
      const v1 = cellV[c * 8 + e1];
      if (v0 < 0 === v1 < 0) continue;
      const t = v0 / (v0 - v1);
      sx += (e0 & 1) + ((e1 & 1) - (e0 & 1)) * t;
      sy += ((e0 >> 1) & 1) + (((e1 >> 1) & 1) - ((e0 >> 1) & 1)) * t;
      sz += ((e0 >> 2) & 1) + (((e1 >> 2) & 1) - ((e0 >> 2) & 1)) * t;
      cnt++;
    }
    let x = (i + sx / cnt) * h;
    let y = (j + sy / cnt) * h;
    let z = (k + sz / cnt) * h;
    for (let it = 0; it < 2; it++) {
      const d = field(x, y, z);
      if (Math.abs(d) < 0.005 * h) break;
      const g2 = f[1] * f[1] + f[2] * f[2] + f[3] * f[3];
      if (g2 < 1e-6) break;
      x -= (d * f[1]) / g2;
      y -= (d * f[2]) / g2;
      z -= (d * f[3]) / g2;
    }
    // (reste près de sa case : pas de triangles retournés)
    x = Math.min((i + 1.5) * h, Math.max((i - 0.5) * h, x));
    y = Math.min((j + 1.5) * h, Math.max((j - 0.5) * h, y));
    z = Math.min((k + 1.5) * h, Math.max((k - 0.5) * h, z));
    field(x, y, z);
    const gl = Math.hypot(f[1], f[2], f[3]) || 1;
    position[c * 3] = x;
    position[c * 3 + 1] = y;
    position[c * 3 + 2] = z;
    normal[c * 3] = f[1] / gl;
    normal[c * 3 + 1] = f[2] / gl;
    normal[c * 3 + 2] = f[3] / gl;
    const s = f[4];
    if (s >= 0) {
      const t = f[5];
      axis[c * 3] = AX[s] + DX[s] * t;
      axis[c * 3 + 1] = AY[s] + DY[s] * t;
      axis[c * 3 + 2] = AZ[s] + DZ[s] * t;
      birth[c] = segs[s].ba + (segs[s].bb - segs[s].ba) * t;
      haze[c] = segs[s].ha + (segs[s].hb - segs[s].ha) * t;
    } else {
      axis[c * 3] = x;
      axis[c * 3 + 1] = y;
      axis[c * 3 + 2] = z;
    }
  }

  // Une face (deux triangles) par arête de la grille que la surface traverse, entre les 4 cases qui la partagent.
  const index: number[] = [];
  const tri = (a: number, b: number, c: number) => {
    if (normal[a * 3 + 2] < back + 0.1 && normal[b * 3 + 2] < back + 0.1 && normal[c * 3 + 2] < back + 0.1) return;
    index.push(a, c, b); // (miroir : y vers le haut dans la scène)
  };
  const quad = (a: number, b: number | undefined, c: number | undefined, d: number | undefined, out: boolean) => {
    if (b === undefined || c === undefined || d === undefined) return;
    if (out) {
      tri(a, b, c);
      tri(a, c, d);
    } else {
      tri(a, c, b);
      tri(a, d, c);
    }
  };
  for (let c = 0; c < n; c++) {
    const i = cellIJK[c * 3];
    const j = cellIJK[c * 3 + 1];
    const k = cellIJK[c * 3 + 2];
    const inside = cellV[c * 8] < 0;
    if (inside !== cellV[c * 8 + 1] < 0) quad(c, vid.get(pack(i, j - 1, k)), vid.get(pack(i, j - 1, k - 1)), vid.get(pack(i, j, k - 1)), inside);
    if (inside !== cellV[c * 8 + 2] < 0) quad(c, vid.get(pack(i, j, k - 1)), vid.get(pack(i - 1, j, k - 1)), vid.get(pack(i - 1, j, k)), inside);
    if (inside !== cellV[c * 8 + 4] < 0) quad(c, vid.get(pack(i - 1, j, k)), vid.get(pack(i - 1, j - 1, k)), vid.get(pack(i, j - 1, k)), inside);
  }
  // Normales lissées (moyenne des voisins, quelques passes) : le bois est fait de cônes bout à bout, et à chaque
  // jointure la normale tourne d'un ou deux degrés ; le chrome (sa ligne d'horizon nette) en faisait des marches et
  // des bulles.
  smoothNormals(normal, index, n, SMOOTH);
  if (import.meta.env.DEV) {
    console.debug(`[bois] parcours ${Math.round(T1 - T0)} ms (${visited.size} cases, ${corners.size} coins), sommets et faces ${Math.round(performance.now() - T1)} ms`);
  }
  return { position, normal, axis, birth, haze, index: new Uint32Array(index) };
}
