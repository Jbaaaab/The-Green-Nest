import { Vector3 } from 'three';

/**
 * Charpente de l'arbre de la page Projects, par « colonisation de l'espace » (Runions, Lane, Prusinkiewicz, 2007) :
 * des points semés dans le feuillage attirent le bout de branche le plus proche, qui avance vers eux pas à pas ; un
 * point atteint disparaît. Une branche se divise d'elle-même quand ses points partent dans deux directions : la
 * ramure se sépare peu à peu, comme un vrai arbre (pas de fourche dessinée). Entre deux divisions, une longueur de
 * bois minimale (plus grande près du tronc) : sinon chaque bout se redivise au pas suivant (2, 4, 8 branches en
 * quelques px) et la ramure part en éventail, comme un balai.
 *
 * Repère « maquette » : px de maquette, x à droite, y vers le bas, z vers l'écran.
 */

export type SkelNode = {
  p: Vector3;
  parent: number; // -1 : le pied du tronc
  children: number[];
  trunk: boolean;
  tips: number; // bouts de branches portés (modèle des tuyaux : l'épaisseur en découle)
  r: number; // rayon (px)
  dist: number; // longueur de bois depuis le pied (la pousse avance à vitesse constante)
};

export type Colonize = {
  trunk: Vector3[]; // le tronc, du pied vers le haut (déjà placé)
  sprout: (p: Vector3) => boolean; // ce nœud du tronc peut-il donner une branche ?
  points: Vector3[]; // points d'attraction
  step: number; // pas de pousse (px)
  kill: number; // un point est atteint à cette distance
  influence: number; // un point n'attire que les bouts plus proches que ça
  seek?: (node: SkelNode, i: number) => boolean; // ce bout voit les points de plus loin (là où rien ne pousse : la voûte)
  up: (wood: number) => number; // les branches montent (y vers le bas : on retire up à la direction), surtout près du tronc
  constrain: (p: Vector3) => boolean; // ajuste un nouveau nœud (le recule derrière le texte, les fruits) ; false : refusé
  spacing: (wood: number) => number; // bois au moins entre deux divisions (wood : bois depuis le haut du tronc)
  angle: (wood: number) => number; // écart au plus entre une branche qui part et le bois qui la porte (rad)
  minAngle: number; // écart au moins entre une branche qui part et la suite du bois (rad)
  turn: (wood: number) => number; // virage au plus à chaque pas (rad) : le gros bois courbe doucement
  wander: number; // un peu de hasard dans chaque pas (le bois n'est jamais tout droit)
  rand: () => number;
  maxIter: number;
  maxNodes: number;
};

/**
 * Directions de pousse d'un bout, d'après les directions (unitaires, à plat : x, y, z…) de ses points : leur moyenne,
 * et deux directions s'ils forment deux groupes bien séparés (la branche peut se diviser).
 */
function directions(list: number[]): { mean: Vector3 | null; pair: [Vector3, Vector3] | null } {
  const n = list.length / 3;
  const m = new Vector3();
  for (let i = 0; i < n; i++) m.add(new Vector3(list[i * 3], list[i * 3 + 1], list[i * 3 + 2]));
  m.divideScalar(n);
  const spread = m.length();
  if (n >= 6 && spread < 0.6) {
    // Deux groupes (2-moyennes) : départ sur la direction la plus éloignée de la moyenne, et sur son opposée.
    let far = 0;
    let fd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = list[i * 3] * m.x + list[i * 3 + 1] * m.y + list[i * 3 + 2] * m.z;
      if (d < fd) {
        fd = d;
        far = i;
      }
    }
    const a = new Vector3(list[far * 3], list[far * 3 + 1], list[far * 3 + 2]);
    const b = a.clone().negate();
    let na = 0;
    let nb = 0;
    for (let it = 0; it < 5; it++) {
      const sa = new Vector3();
      const sb = new Vector3();
      na = nb = 0;
      for (let i = 0; i < n; i++) {
        const x = list[i * 3];
        const y = list[i * 3 + 1];
        const z = list[i * 3 + 2];
        if (x * a.x + y * a.y + z * a.z >= x * b.x + y * b.y + z * b.z) {
          sa.x += x;
          sa.y += y;
          sa.z += z;
          na++;
        } else {
          sb.x += x;
          sb.y += y;
          sb.z += z;
          nb++;
        }
      }
      if (!na || !nb) break;
      a.copy(sa.normalize());
      b.copy(sb.normalize());
    }
    if (na >= 3 && nb >= 3 && a.dot(b) < Math.cos((50 * Math.PI) / 180)) return { mean: spread > 1e-3 ? m.clone().normalize() : null, pair: [a, b] };
  }
  return { mean: spread > 1e-3 ? m.normalize() : null, pair: null };
}

/** d ramené à un écart au plus max (rad) avec axis (unitaires tous les deux). */
function clampAngle(d: Vector3, axis: Vector3, max: number): Vector3 {
  const c = d.dot(axis);
  if (c >= Math.cos(max)) return d;
  const side = d.clone().addScaledVector(axis, -c);
  if (side.lengthSq() < 1e-8) side.set(axis.y, -axis.x, 0); // demi-tour : on part de côté
  side.normalize();
  return d.copy(axis).multiplyScalar(Math.cos(max)).addScaledVector(side, Math.sin(max));
}

/** d écarté d'au moins min (rad) de axis (unitaires tous les deux). */
function awayFrom(d: Vector3, axis: Vector3, min: number): Vector3 {
  const c = d.dot(axis);
  if (c <= Math.cos(min)) return d;
  const side = d.clone().addScaledVector(axis, -c);
  if (side.lengthSq() < 1e-8) side.set(axis.y, -axis.x, 0);
  side.normalize();
  return d.copy(axis).multiplyScalar(Math.cos(min)).addScaledVector(side, Math.sin(min));
}

export function colonize(o: Colonize): SkelNode[] {
  const nodes: SkelNode[] = o.trunk.map((p, i) => ({
    p: p.clone(),
    parent: i - 1,
    children: i < o.trunk.length - 1 ? [i + 1] : [],
    trunk: true,
    tips: 0,
    r: 0,
    dist: 0,
  }));
  const n = o.points.length;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const pz = new Float64Array(n);
  o.points.forEach((p, i) => {
    px[i] = p.x;
    py[i] = p.y;
    pz[i] = p.z;
  });
  const best = new Int32Array(n).fill(-1);
  const bestD = new Float64Array(n).fill(Infinity);
  const alive = new Uint8Array(n).fill(1);
  const kill2 = o.kill * o.kill;
  const infl2 = o.influence * o.influence;
  const full = new Uint8Array(o.maxNodes + o.trunk.length + 4);
  const seeks = new Uint8Array(full.length); // bouts qui voient les points de loin (sans limite d'influence)
  const seeking = (i: number) => {
    if (o.seek?.(nodes[i], i)) seeks[i] = 1;
  };
  nodes.forEach((_, i) => seeking(i));
  const active = (i: number) => !full[i] && (!nodes[i].trunk || o.sprout(nodes[i].p));
  // Les nouveaux nœuds : ils prennent les points dont ils sont désormais les plus proches, et atteignent les autres.
  const check = (from: number) => {
    for (let i = from; i < nodes.length; i++) {
      if (!active(i)) continue;
      const q = nodes[i].p;
      for (let a = 0; a < n; a++) {
        if (!alive[a]) continue;
        const dx = px[a] - q.x;
        const dy = py[a] - q.y;
        const dz = pz[a] - q.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < kill2) {
          alive[a] = 0;
          continue;
        }
        if (d < bestD[a]) {
          bestD[a] = d;
          best[a] = i;
        }
      }
    }
  };
  check(0);
  // Un nœud qui a toutes ses branches ne pousse plus : ses points vont au plus proche des autres.
  const retire = (i: number) => {
    full[i] = 1;
    const lost: number[] = [];
    for (let a = 0; a < n; a++) {
      if (alive[a] && best[a] === i) {
        lost.push(a);
        best[a] = -1;
        bestD[a] = Infinity;
      }
    }
    if (!lost.length) return;
    for (let j = 0; j < nodes.length; j++) {
      if (!active(j)) continue;
      const q = nodes[j].p;
      for (const a of lost) {
        const dx = px[a] - q.x;
        const dy = py[a] - q.y;
        const dz = pz[a] - q.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bestD[a]) {
          bestD[a] = d;
          best[a] = j;
        }
      }
    }
  };
  // Bois depuis le haut du tronc (négatif le long du tronc).
  const wood: number[] = nodes.map((_, i) => -(nodes.length - 1 - i) * o.step);
  const isSplit = (i: number) => nodes[i].children.length > 1;
  // Bois jusqu'à la division la plus proche, en remontant (Infinity : aucune) puis en descendant la suite du bois.
  const upTo = (i: number, max: number) => {
    let d = 0;
    for (let j = i; d < max; ) {
      const p = nodes[j].parent;
      if (p < 0) return Infinity;
      d += nodes[j].p.distanceTo(nodes[p].p);
      if (isSplit(p)) return d;
      j = p;
    }
    return d;
  };
  const downTo = (i: number, max: number) => {
    let d = 0;
    for (let j = i; d < max; ) {
      if (nodes[j].children.length !== 1) return nodes[j].children.length ? d : Infinity;
      const c = nodes[j].children[0];
      d += nodes[c].p.distanceTo(nodes[j].p);
      j = c;
    }
    return d;
  };
  const canSplit = (i: number) => {
    const S = o.spacing(Math.max(0, wood[i]));
    return upTo(i, S) >= S && downTo(i, S) >= S;
  };
  const axisOf = (i: number) => {
    const nd = nodes[i];
    return nd.parent >= 0 ? nd.p.clone().sub(nodes[nd.parent].p).normalize() : new Vector3(0, -1, 0);
  };
  for (let i = 0; i < nodes.length; i++) if (nodes[i].children.length >= 2) full[i] = 1;
  const fails = new Map<number, number>();
  const dirs = new Map<number, number[]>();
  const minGap = (o.step * 0.45) ** 2;
  const jitter = (d: Vector3, w: number) => {
    d.y -= o.up(Math.max(0, w));
    d.x += (o.rand() - 0.5) * o.wander;
    d.y += (o.rand() - 0.5) * o.wander;
    d.z += (o.rand() - 0.5) * o.wander * 0.5;
    return d.normalize();
  };
  for (let it = 0; it < o.maxIter && nodes.length < o.maxNodes; it++) {
    dirs.clear();
    for (let a = 0; a < n; a++) {
      if (!alive[a] || best[a] < 0 || (bestD[a] > infl2 && !seeks[best[a]])) continue;
      const q = nodes[best[a]].p;
      const len = Math.sqrt(bestD[a]);
      let list = dirs.get(best[a]);
      if (!list) dirs.set(best[a], (list = []));
      list.push((px[a] - q.x) / len, (py[a] - q.y) / len, (pz[a] - q.z) / len);
    }
    const start = nodes.length;
    for (const [i, list] of dirs) {
      if (full[i]) continue;
      const { mean, pair } = directions(list);
      if (!mean && !pair) continue;
      const axis = axisOf(i);
      const kids = nodes[i].children.length;
      const w = Math.max(0, wood[i]);
      let want: Vector3[];
      if (kids === 0) {
        // Un bout : il se divise si ses points partent en deux groupes et que la division précédente est assez loin,
        // sinon il continue (sans virer trop sec).
        want = pair && canSplit(i) ? pair.map((d) => clampAngle(jitter(d, w), axis, o.angle(w))) : mean ? [clampAngle(jitter(mean, w), axis, o.turn(w))] : [];
      } else {
        // Une branche qui part du bois (une suite existe déjà) : seulement loin des autres divisions, et bien écartée
        // de la suite ; sinon ses points iront à d'autres.
        if (!mean || (nodes[i].trunk && !o.sprout(nodes[i].p)) || !canSplit(i)) {
          retire(i);
          continue;
        }
        const next = nodes[nodes[i].children[0]].p.clone().sub(nodes[i].p).normalize();
        want = [awayFrom(clampAngle(jitter(mean, w), axis, o.angle(w)), next, o.minAngle)];
      }
      for (const d of want) {
        if (full[i]) break;
        const q = nodes[i].p.clone().addScaledVector(d, o.step);
        const ok = o.constrain(q) && !nodes[i].children.some((c) => nodes[c].p.distanceToSquared(q) < minGap);
        if (!ok) {
          // Un bout qui n'arrive pas à pousser oublie ses points (sinon il bloquerait la croissance).
          const f = (fails.get(i) ?? 0) + 1;
          fails.set(i, f);
          if (f > 3) for (let a = 0; a < n; a++) if (best[a] === i) alive[a] = 0;
          continue;
        }
        nodes.push({ p: q, parent: i, children: [], trunk: false, tips: 0, r: 0, dist: 0 });
        seeking(nodes.length - 1);
        wood.push(wood[i] + o.step);
        nodes[i].children.push(nodes.length - 1);
        if (nodes[i].children.length >= 2) retire(i);
      }
    }
    if (nodes.length === start) break;
    check(start);
  }
  return nodes;
}

/** Bouts portés par chaque nœud (les enfants viennent toujours après leur parent). */
export function countTips(nodes: SkelNode[]): void {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const nd = nodes[i];
    nd.tips = nd.children.length ? nd.children.reduce((s, c) => s + nodes[c].tips, 0) : 1;
  }
}

/** L'enfant qui continue la branche : le plus gros (à égalité, le plus dans l'axe). */
export function mainChild(nodes: SkelNode[], i: number): number {
  const nd = nodes[i];
  if (!nd.children.length) return -1;
  const dir = nd.parent >= 0 ? nd.p.clone().sub(nodes[nd.parent].p).normalize() : new Vector3(0, -1, 0);
  let best = -1;
  let score = -Infinity;
  for (const c of nd.children) {
    const s = nodes[c].tips + 0.5 * dir.dot(nodes[c].p.clone().sub(nd.p).normalize());
    if (s > score) {
      score = s;
      best = c;
    }
  }
  return best;
}

/** Lisse le tracé (chaque nœud vers le milieu de son parent et de l'enfant qui le continue) ; keep : nœuds fixes. */
export function smoothNodes(nodes: SkelNode[], iterations: number, keep: (i: number) => boolean): void {
  const main = nodes.map((_, i) => mainChild(nodes, i));
  const next = nodes.map((nd) => nd.p.clone());
  const mid = new Vector3();
  for (let it = 0; it < iterations; it++) {
    nodes.forEach((nd, i) => {
      next[i].copy(nd.p);
      if (keep(i) || nd.parent < 0 || main[i] < 0) return;
      mid.addVectors(nodes[nd.parent].p, nodes[main[i]].p).multiplyScalar(0.5);
      next[i].lerp(mid, 0.5);
    });
    nodes.forEach((nd, i) => nd.p.copy(next[i]));
  }
}

export type Chain = { nodes: number[]; parent: number }; // nodes[0] : le nœud du parent d'où elle part (sauf le tronc)

/** Découpe la ramure en branches : chacune suit son plus gros enfant ; les parents viennent avant leurs enfants. */
export function chains(nodes: SkelNode[]): Chain[] {
  const out: Chain[] = [];
  const queue: [number, number][] = [[0, -1]];
  for (let head = 0; head < queue.length; head++) {
    const [s, parent] = queue[head];
    const list = parent >= 0 ? [nodes[s].parent, s] : [s];
    const idx = out.length;
    let i = s;
    for (;;) {
      const m = mainChild(nodes, i);
      for (const c of nodes[i].children) if (c !== m) queue.push([c, idx]);
      if (m < 0) break;
      list.push(m);
      i = m;
    }
    out.push({ nodes: list, parent });
  }
  return out;
}
