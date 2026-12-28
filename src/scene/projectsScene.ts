import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshMatcapMaterial,
  NearestFilter,
  ObjectSpaceNormalMap,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { config, type Corner } from '../config';
import { projectsState } from '../projects/state';
import { onPage, page } from '../router';
import { buildLacquerMatcap, buildMatcap } from './environment';
import { FLOWER_RINGS, petalGeometry } from './footerPlants';
import { appleGeometry, appleRadius, peelMap, type AppleShape } from './peel';
import { steppedFrame, type Stage, type Updatable, type Viewport } from './stage';
import { chains, colonize, countTips, mainChild, smoothNodes } from './treeSkeleton';
import { meshWood, type WoodMesh, type WoodSegment } from './woodMesh';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // angle d'or : rameaux et feuilles se répartissent autour de leur branche
const UP = new Vector3(0, 1, 0);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOutBack = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2));
const linear = (hex: string): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

// Hasard déterministe : le même arbre à chaque visite.
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deux directions perpendiculaires à t (et entre elles).
function basis(t: Vector3, a: Vector3, b: Vector3): void {
  if (Math.abs(t.y) < 0.9) a.set(0, 1, 0);
  else a.set(1, 0, 0);
  a.addScaledVector(t, -a.dot(t)).normalize();
  b.crossVectors(t, a);
}

// ---------- La silhouette ----------

/**
 * Silhouette du feuillage (retours du DA : « fais partir l'arbre de plus bas, fais-le grandir, je veux qu'il occupe
 * plus de l'écran », « un côté un peu grandiose », puis « un peu trop horizontal, raccourcis les côtés ») : une union
 * de cercles (x, y, rayon ; px de maquette depuis le centre de l'écran, y vers le bas), pour l'écran de référence
 * 1512×949 (REF). Le haut juste sous le header ; les côtés s'arrêtent à ~680 px du centre (un peu de blanc de chaque
 * côté) ; elle descend bas sur les côtés (à droite, elle remonte au-dessus du dock). Les branches s'arrêtent dedans ;
 * leurs feuilles en font le bord.
 */
const CROWN: [number, number, number][] = [
  // pourtour, en haut (de gauche à droite)
  [-448, -262, 90], [-312, -284, 94], [-168, -290, 88], [-32, -300, 92], [112, -296, 86], [256, -292, 92], [400, -276, 92], [490, -232, 90],
  // à gauche, puis en bas à gauche
  [-530, -186, 92], [-575, -30, 95], [-565, 150, 95], [-510, 296, 92], [-440, 366, 86], [-336, 372, 80],
  // à droite ; en bas à droite, elle remonte vers le dock
  [540, -166, 92], [580, -10, 95], [560, 160, 92], [336, 362, 80], [432, 300, 64],
  // intérieur
  [0, 0, 330], [-336, -60, 260], [336, -60, 260], [-352, 200, 220], [352, 180, 210], [-500, 60, 175], [500, 40, 175],
  [0, -210, 200], [-192, 220, 200], [208, 220, 200], [-200, -220, 180], [200, -220, 180],
];
const REF = { hh: 474.5 }; // demi-hauteur de l'écran de référence (1512×949, px de maquette)

// ---------- La charpente ----------

// Repère « maquette » de l'arbre : px de maquette, x à droite, y vers le bas (comme l'écran), z vers l'écran.
// Le gros bois (tronc, branches épaisses) est une seule surface aux raccords fondus (woodMesh.ts) ; les fines
// branches, les rameaux et les pédoncules des fruits sont des tubes qui sortent de lui.

type Branch = {
  curve: CatmullRomCurve3; // repère « maquette »
  len: number;
  r0: number; // rayon au pied
  r1: number; // rayon au bout
  level: number; // 2 : fines branches, pédoncules ; 3 : rameaux
  t0: number; // naissance (s) au pied
  t1: number; // naissance au bout
  seed: number;
};

const radiusAt = (b: Branch, t: number) => b.r1 + (b.r0 - b.r1) * (1 - t);
const birthAt = (b: Branch, t: number) => lerp(b.t0, b.t1, t);

function makeBranch(pts: Vector3[], r0: number, r1: number, level: number, t0: number, speed: number, seed: number): Branch {
  const curve = new CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  return { curve, len, r0, r1, level, t0, t1: t0 + len / speed, seed };
}

// ---------- La pousse : ramure, feuilles, fleurs ----------

type Zone = { x: number; y: number; rx: number; ry: number; z: number }; // ellipse à l'écran : rien devant (au-dessus de z)
type Env = {
  inside: (x: number, y: number) => number; // profondeur dans la silhouette (px ; négatif dehors)
  crown: (x: number, y: number, margin: number) => boolean; // dans la silhouette (à margin px du bord)
  open: (x: number, y: number, pad: number) => boolean; // autour du pied du tronc : rien ne pousse (on voit le tronc)
  textDist: (x: number, y: number) => number; // distance au bloc du texte (px ; négatif dedans)
  zones: Zone[]; // fruits, queues, chiffres : rien devant eux
  center: Vector2; // centre de la couronne : les touffes s'ouvrent vers l'extérieur
  view: { hw: number; hh: number }; // demi-écran (px de maquette) : rien d'invisible
  top: number; // rien au-dessus (le header)
  leaf: readonly [number, number]; // longueur des feuilles (px)
};
type Leaf = { p: Vector3; dir: Vector3; face: Vector3; size: number; birth: number; shade: number };
type Bloom = { p: Vector3; axis: Vector3; size: number; birth: number };

const MIN_Z = -330; // profondeur de l'arbre (px de maquette, derrière / devant l'écran)
const MAX_Z = 60;
const TEXT_Z = -258; // derrière le texte : loin derrière (et dans la brume)

const blocked = (env: Env, p: Vector3, pad: number) =>
  env.zones.some((z) => p.z > z.z && ((p.x - z.x) / (z.rx + pad)) ** 2 + ((p.y - z.y) / (z.ry + pad)) ** 2 < 1);

/**
 * Profondeur maximale à l'écran (x, y) : rien devant le texte, un fruit, sa queue ou son chiffre ; on s'en écarte
 * en douceur (une branche recule avant d'y arriver, sans coude).
 */
function zLimit(env: Env, x: number, y: number): number {
  const dt = env.textDist(x, y);
  let z = dt <= 0 ? TEXT_Z : lerp(TEXT_Z, MAX_Z, clamp01(dt / 110));
  for (const q of env.zones) {
    const e = Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry);
    if (e < 1.8) z = Math.min(z, lerp(q.z - 8, MAX_Z, clamp01((e - 1) / 0.8)));
  }
  return z;
}

/** Les points qui attirent les branches : la silhouette, en épaisseur (un dôme) ; derrière le texte, rares et loin. */
function seedPoints(env: Env, count: number, rand: () => number): Vector3[] {
  const pts: Vector3[] = [];
  const xa = -env.view.hw - 60; // la couronne déborde à gauche et à droite
  const xb = env.view.hw + 60;
  const ya = env.top;
  const yb = env.view.hh + 20;
  for (let tries = 0; pts.length < count && tries < count * 80; tries++) {
    const x = lerp(xa, xb, rand());
    const y = lerp(ya, yb, rand());
    const inside = env.inside(x, y);
    if (inside < 10 || env.open(x, y, 16)) continue;
    let z: number;
    if (env.textDist(x, y) < 30) {
      if (rand() < 0.55) continue;
      z = lerp(MIN_Z + 12, TEXT_Z - 4, rand());
    } else {
      const T = lerp(60, 150, clamp01(inside / 170));
      z = -165 + (rand() * 2 - 1) * T;
    }
    const q = new Vector3(x, y, Math.min(z, zLimit(env, x, y) - 4));
    if (blocked(env, q, 8)) continue;
    pts.push(q);
  }
  return pts;
}

const LIGHT = new Vector3(-0.3, -0.6, 0.75).normalize(); // d'où vient la lumière (repère « maquette » : y vers le bas)

function tryLeaf(base: Vector3, dir: Vector3, size: number, birth: number, env: Env, rand: () => number, out: Leaf[], center: Vector3 | null): void {
  const mid = base.clone().addScaledVector(dir, size * 0.55);
  const tip = base.clone().addScaledVector(dir, size);
  if (env.open(mid.x, mid.y, lerp(4, 24, rand())) || env.open(tip.x, tip.y, 2)) return;
  if (!env.crown(mid.x, mid.y, -10) || mid.z > zLimit(env, mid.x, mid.y) + 12) return;
  if (blocked(env, mid, size * 0.45) || blocked(env, tip, 2)) return;
  if (Math.abs(mid.x) > env.view.hw + 40 || Math.abs(mid.y) > env.view.hh + 40) return;
  // Face : vers le haut et vers l'écran, un peu au hasard (des feuilles qui cherchent la lumière).
  const face = new Vector3((rand() - 0.5) * 0.9, -0.45 + (rand() - 0.5) * 0.8, 0.85);
  face.addScaledVector(dir, -face.dot(dir));
  if (face.lengthSq() < 1e-4) return;
  face.normalize();
  // Ombre : plus sombre au fond et vers le bas, plus claire vers l'écran et vers le haut ; dans une touffe, le cœur et
  // le côté à l'ombre sont plus sombres.
  let shade = 0.64 + 0.22 * face.z - 0.16 * face.y + 0.0012 * (base.z + 120);
  if (center) {
    const o = mid.clone().sub(center);
    const r = o.length();
    const k = r > 1e-3 ? 0.5 + 0.5 * (o.dot(LIGHT) / r) * Math.min(1, r / config.projects.tree.clump.radius) : 0.5;
    shade *= lerp(0.6, 1.1, k);
  }
  shade = Math.min(1.08, Math.max(0.35, shade));
  out.push({ p: base, dir: dir.clone(), face, size, birth, shade });
}

/** Feuilles le long d'une branche (à partir de from), et au bout d'un rameau un bouquet de feuilles ou une fleur rose. */
function leafBranch(b: Branch, env: Env, rand: () => number, leaves: Leaf[], blooms: Bloom[], from: number, tip: boolean, center: Vector3 | null = null): void {
  const c = config.projects.tree.leaves;
  const [s0, s1] = env.leaf;
  const n = Math.round((b.len * (1 - from)) / c.spacing);
  const p = new Vector3();
  const tan = new Vector3();
  const a = new Vector3();
  const bb = new Vector3();
  let roll = rand() * TAU;
  for (let i = 0; i < n; i++) {
    const t = from + ((i + 0.2 + 0.6 * rand()) / n) * (1 - from);
    b.curve.getPointAt(t, p);
    b.curve.getTangentAt(t, tan);
    basis(tan, a, bb);
    roll += GOLDEN;
    const side = a.clone().multiplyScalar(Math.cos(roll)).addScaledVector(bb, Math.sin(roll));
    const ang = lerp(46, 76, rand()) * DEG;
    const dir = tan.clone().multiplyScalar(Math.cos(ang)).addScaledVector(side, Math.sin(ang));
    dir.y += 0.15; // elles retombent un peu
    dir.normalize();
    const base = p.clone().addScaledVector(side, radiusAt(b, t) * 0.7);
    tryLeaf(base, dir, lerp(s0, s1, rand()) * (0.82 + 0.18 * t), birthAt(b, t) + 0.05, env, rand, leaves, center);
  }
  if (!tip) return;
  b.curve.getPointAt(1, p);
  b.curve.getTangentAt(1, tan);
  basis(tan, a, bb);
  const born = b.t1 + 0.04;
  if (rand() < config.projects.tree.flowers) {
    const at = p.clone().addScaledVector(tan, 2);
    const size = lerp(17, 26, rand()) * (s1 / 40);
    const axis = tan.clone().multiplyScalar(0.4).add(new Vector3(0, -0.25, 1)).normalize(); // tournée vers l'écran
    if (!env.open(at.x, at.y, size) && !blocked(env, at, size) && env.crown(at.x, at.y, -10)) blooms.push({ p: at, axis, size, birth: born + 0.15 });
  }
  const k = c.tip + (rand() < 0.5 ? 1 : 0);
  for (let j = 0; j < k; j++) {
    const ang = lerp(14, 50, rand()) * DEG;
    const r = roll + (j / k) * TAU;
    const dir = tan.clone().multiplyScalar(Math.cos(ang)).addScaledVector(a, Math.sin(ang) * Math.cos(r)).addScaledVector(bb, Math.sin(ang) * Math.sin(r)).normalize();
    tryLeaf(p.clone(), dir, lerp(s0, s1, rand()), born, env, rand, leaves, center);
  }
}

type Ramp = readonly [number, number, number]; // [au haut du tronc, au loin, à tant de px de bois de là]
const ramp = (r: Ramp, w: number) => lerp(r[0], r[1], smooth(clamp01(w / r[2])));

type Plan = {
  trunk: { x: number; fork: number; bottom: number; z: number; r: readonly [number, number] }; // r : à la fourche, en bas
  grow: {
    points: number;
    step: number;
    kill: number;
    influence: number;
    wander: number;
    sprout: number;
    smooth: number;
    minAngle: number;
    up: Ramp;
    split: Ramp;
    angle: Ramp;
    turn: Ramp;
  };
  wood: { tip: number; blend: number; rMesh: number; flute: number; taper: number; collar: number };
  roots: readonly (readonly [number, number, number, number])[]; // contreforts au pied du tronc (voir config)
  fruits: { pivot: Vector2; z: number }[]; // où pend chaque fruit (haut de sa queue), à quelle profondeur
};
type Grown = { segs: WoodSegment[]; tubes: Branch[]; leaves: Leaf[]; blooms: Bloom[]; base: Vector3 };

/**
 * L'arbre entier. Le tronc monte presque droit du bas de l'écran ; au-dessus, la ramure pousse vers des points semés
 * dans la silhouette (colonisation de l'espace, treeSkeleton.ts) et se divise d'elle-même, peu à peu. Les épaisseurs
 * suivent le modèle des tuyaux (une branche est aussi épaisse que tout ce qu'elle porte), des bouts jusqu'au tronc.
 * Le gros bois devient une seule surface (raccords fondus) ; le reste, des tubes. Au bout des fines branches, des
 * feuilles et quelques rameaux (des touffes), parfois une fleur ; chaque fruit pend d'un petit pédoncule parti de la
 * branche la plus proche. Les naissances suivent la longueur de bois depuis le pied (tout a poussé à
 * intro.branches).
 */
function growTree(env: Env, plan: Plan, rand: () => number): Grown {
  const c = config.projects.tree;
  const { trunk: T, grow: G, wood: Wd } = plan;
  // Le tronc : presque droit (un léger S), du bas de l'écran à la première fourche, où il arrive bien vertical (un
  // coude, même d'un degré, marquait le chrome d'une ligne).
  const trunk: Vector3[] = [];
  const n = Math.max(2, Math.ceil((T.bottom - T.fork) / G.step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    trunk.push(new Vector3(T.x + (1 - t) ** 2 * (10 - 14 * Math.sin(Math.PI * t)), lerp(T.bottom, T.fork, t), T.z));
  }
  // Les points d'attraction ; quelques-uns au-dessus de chaque fruit (une branche passe près de lui).
  const points = seedPoints(env, G.points, rand);
  for (const f of plan.fruits) {
    for (let k = 0; k < 8; k++) {
      const q = new Vector3(f.pivot.x + (rand() - 0.5) * 80, f.pivot.y - 12 - rand() * 50, lerp(f.z - 110, f.z - 40, rand()));
      q.z = Math.min(q.z, zLimit(env, q.x, q.y) - 4);
      if (!blocked(env, q, 4)) points.push(q);
    }
  }
  const fix = (q: Vector3) => {
    q.z = Math.max(MIN_Z, Math.min(q.z, zLimit(env, q.x, q.y)));
  };
  const nodes = colonize({
    trunk,
    sprout: (p) => p.y < T.fork + G.sprout,
    points,
    step: G.step,
    kill: G.kill,
    influence: G.influence,
    // Dans la voûte (rien n'y pousse), le haut du tronc et les grosses branches voient la couronne de loin : elles la
    // rejoignent (le tronc lui-même ne cherche pas : il ferait des branches basses, en chandelier).
    seek: (nd, i) => (i === trunk.length - 1 || !nd.trunk) && env.open(nd.p.x, nd.p.y, 30),
    up: (w) => ramp(G.up, w),
    spacing: (w) => ramp(G.split, w),
    angle: (w) => ramp(G.angle, w) * DEG,
    minAngle: G.minAngle * DEG,
    turn: (w) => ramp(G.turn, w) * DEG,
    wander: G.wander,
    rand,
    constrain: (q) => {
      if (q.y < env.top - 4 || q.y > T.bottom || Math.abs(q.x) > env.view.hw + 70) return false;
      fix(q);
      return true;
    },
    maxIter: 400,
    maxNodes: 12000,
  });
  countTips(nodes);
  smoothNodes(nodes, G.smooth, (i) => nodes[i].trunk);
  for (const nd of nodes) if (!nd.trunk) fix(nd.p);
  // Épaisseurs : modèle des tuyaux (r^a = somme des r^a des enfants), des bouts (tip) jusqu'à la fourche ; le tronc
  // s'évase un peu vers le bas.
  const top = trunk.length - 1;
  const a = Math.log(Math.max(2, nodes[top].tips)) / Math.log(T.r[0] / Wd.tip);
  nodes.forEach((nd, i) => {
    nd.r = nd.trunk ? lerp(T.r[1], T.r[0], Math.pow(i / top, 0.8)) : Wd.tip * Math.pow(nd.tips, 1 / a);
    nd.dist = nd.parent < 0 ? 0 : nodes[nd.parent].dist + nd.p.distanceTo(nodes[nd.parent].p);
  });
  // Les épaisseurs s'enchaînent en douceur (les parents d'abord) : le bois ne s'affine pas plus vite que taper px par
  // px (sinon une marche à chaque division : un rebord en haut du tronc), et une branche qui part a un col (jusqu'à
  // collar de plus à son pied, sans dépasser 85 % de ce qui la porte).
  nodes.forEach((nd, i) => {
    if (nd.trunk || nd.parent < 0) return;
    const P = nodes[nd.parent];
    const start = mainChild(nodes, nd.parent) === i ? P.r : Math.max(nd.r, Math.min(P.r * 0.85, nd.r * (1 + Wd.collar)));
    nd.r = Math.max(nd.r, start - Wd.taper * nd.p.distanceTo(P.p));
  });
  if (import.meta.env.DEV) {
    // Pour régler la pousse : la charpente en 2D (window.__tree).
    (globalThis as { __tree?: unknown }).__tree = {
      nodes: nodes.map((nd) => [Math.round(nd.p.x), Math.round(nd.p.y), Math.round(nd.p.z), +nd.r.toFixed(2), nd.parent, nd.trunk ? 1 : 0]),
      points: points.map((p) => [Math.round(p.x), Math.round(p.y)]),
    };
  }
  const speed = Math.max(...nodes.map((nd) => nd.dist)) / config.projects.intro.branches;
  const born = (i: number) => nodes[i].dist / speed;
  // La brume derrière le texte : pas sur le tronc, puis peu à peu (sinon une bande nette à la fourche).
  const forkDist = nodes[top].dist;
  const hazeOf = (i: number) => (nodes[i].trunk ? 0 : smooth(clamp01((nodes[i].dist - forkDist) / 160)));

  // Le gros bois : une surface, chaque branche fondue dans celle qui la porte ; la suite, plus fine, en tube.
  const chs = chains(nodes);
  const segs: WoodSegment[] = [];
  const tubes: Branch[] = [];
  chs.forEach((ch, ci) => {
    const ids = ch.nodes;
    const rad = (j: number) => nodes[ids[j === 0 && ch.parent >= 0 ? 1 : j]].r; // elle part du cœur du parent, à son rayon
    let J = 0;
    while (J < ids.length - 1 && rad(J) >= Wd.rMesh) J++;
    const k = ch.parent >= 0 ? Wd.blend * rad(0) : 0;
    for (let j = 0; j < J; j++) {
      const A = nodes[ids[j]];
      // Une branche qui part : son pied n'est pas sur l'axe de ce qui la porte mais un peu sur sa route (presque aussi
      // épaisse que le tronc, partie de son axe, son bout arrondi épousait le tour du tronc : l'union douce y faisait
      // un anneau gonflé).
      let from = A.p;
      if (j === 0 && ch.parent >= 0) {
        const B = nodes[ids[1]].p;
        const L = A.p.distanceTo(B);
        const off = Math.min(L * 0.8, Math.max(0, A.r - 0.6 * rad(0)));
        if (off > 0) from = A.p.clone().lerp(B, off / L);
      }
      segs.push({
        a: from,
        b: nodes[ids[j + 1]].p,
        ra: rad(j),
        rb: rad(j + 1),
        branch: ci,
        k,
        ba: born(ids[j]),
        bb: born(ids[j + 1]),
        ha: hazeOf(ids[j]),
        hb: hazeOf(ids[j + 1]),
        flute: A.trunk ? Wd.flute * smooth(clamp01((A.p.y - T.fork) / 150)) : 0,
        twist: 0.8 + A.p.y * 0.004,
      });
    }
    if (J < ids.length - 1) {
      const from = Math.max(0, J - 1);
      const r0 = rad(from) * (J > 0 ? 0.9 : 1);
      tubes.push(makeBranch(ids.slice(from).map((i) => nodes[i].p.clone()), r0, nodes[ids[ids.length - 1]].r, r0 > 2.4 ? 2 : 3, born(ids[from]), speed, rand()));
    }
  });

  // Les racines : au pied du tronc, des contreforts qui s'évasent vers le bas de l'écran (le sol) et s'y enfoncent,
  // fondus dans le tronc (union douce) : un vieil arbre, massif. Chacun part de l'axe du tronc, h px au-dessus du bas
  // de l'écran, et finit dx px à côté (dz en profondeur) ; r : son rayon au départ.
  const ground = env.view.hh;
  const axisX = (y: number) => {
    const j = Math.min(trunk.length - 1, Math.max(0, Math.round(((T.bottom - y) / (T.bottom - T.fork)) * (trunk.length - 1))));
    return trunk[j].x;
  };
  plan.roots.forEach(([dx, dz, h, r], k) => {
    const y0 = ground - h;
    const x0 = axisX(y0);
    // Collé au tronc en haut, il s'en écarte de plus en plus vite vers le sol (un congé, pas une jambe de trépied). Il
    // naît fin au cœur du tronc (épais dès l'axe, l'union douce gonflait un anneau autour du tronc à son départ).
    const pts = [
      new Vector3(x0, y0, T.z),
      new Vector3(x0 + dx * 0.16, ground - h * 0.38, T.z + dz * 0.16),
      new Vector3(x0 + dx * 0.5, ground - 4, T.z + dz * 0.5),
      new Vector3(x0 + dx, ground + 28, T.z + dz),
    ];
    const rr = [r * 0.5, r, r * 0.6, r * 0.38];
    for (let j = 0; j < 3; j++) {
      segs.push({ a: pts[j], b: pts[j + 1], ra: rr[j], rb: rr[j + 1], branch: chs.length + k, k: Wd.blend * r * 1.3, ba: 0, bb: 0, ha: 0, hb: 0, flute: 0, twist: 0 });
    }
  });

  // Les touffes : des feuilles le long des fines branches, un bouquet au bout, et un ou deux rameaux en éventail.
  const leaves: Leaf[] = [];
  const blooms: Bloom[] = [];
  const tan = new Vector3();
  const ax = new Vector3();
  const bx = new Vector3();
  for (const ch of chs) {
    const ids = ch.nodes;
    const first = ids.findIndex((i, j) => j > 0 && nodes[i].tips <= c.leaves.tips);
    if (first < 0) continue;
    const from = Math.max(0, first - 1);
    if (ids.length - from < 2) continue;
    const end = nodes[ids[ids.length - 1]];
    const tw = makeBranch(ids.slice(from).map((i) => nodes[i].p.clone()), nodes[ids[from]].r, end.r, 3, born(ids[from]), speed, rand());
    leafBranch(tw, env, rand, leaves, blooms, 0.1, true, end.p);
    tw.curve.getTangentAt(1, tan);
    const out = new Vector3(end.p.x - env.center.x, end.p.y - env.center.y, 0).normalize();
    const axis = out.multiplyScalar(0.5).add(new Vector3(0, -0.5, 0.3)).addScaledVector(tan, 0.7).normalize();
    basis(axis, ax, bx);
    const count = c.clump.twigs + (rand() < 0.5 ? 1 : 0);
    let roll = rand() * TAU;
    for (let j = 0; j < count; j++) {
      roll += GOLDEN;
      const ang = lerp(25, 70, rand()) * DEG;
      const d = axis.clone().multiplyScalar(Math.cos(ang)).addScaledVector(ax, Math.sin(ang) * Math.cos(roll)).addScaledVector(bx, Math.sin(ang) * Math.sin(roll));
      const L = c.clump.radius * lerp(0.6, 1, rand());
      const bend = new Vector3((rand() - 0.5) * 0.3, -0.2, (rand() - 0.5) * 0.3).multiplyScalar(L);
      const pts = [end.p.clone(), end.p.clone().addScaledVector(d, L * 0.5).addScaledVector(bend, 0.3), end.p.clone().addScaledVector(d, L).add(bend)];
      pts.forEach(fix);
      if (!env.crown(pts[2].x, pts[2].y, 4) || env.open(pts[2].x, pts[2].y, 4) || blocked(env, pts[2], 4)) continue;
      const twig = makeBranch(pts, Math.min(1.4, end.r), 0.75, 3, born(ids[ids.length - 1]), speed, rand());
      tubes.push(twig);
      leafBranch(twig, env, rand, leaves, blooms, 0.2, true, end.p);
    }
  }

  // Les fruits : chacun pend d'un petit pédoncule, parti de la branche la plus proche, derrière lui et plutôt au-dessus.
  for (const f of plan.fruits) {
    let bi = -1;
    let bc = Infinity;
    nodes.forEach((nd, i) => {
      if (nd.r < 1.7) return;
      const dx = nd.p.x - f.pivot.x;
      const dy = nd.p.y - f.pivot.y;
      const d = Math.hypot(dx, dy);
      if (d < 14 || d > 170 || nd.p.z > f.z - 10 || dy > 26) return;
      const cost = d + 0.35 * Math.abs(nd.p.z - (f.z - 45)) + 1.6 * Math.max(0, dy + 6) - 3 * Math.min(nd.r, 6);
      if (cost < bc) {
        bc = cost;
        bi = i;
      }
    });
    if (bi < 0) {
      const target = new Vector3(f.pivot.x, f.pivot.y, f.z);
      nodes.forEach((nd, i) => {
        const d = nd.p.distanceTo(target);
        if (d < bc) {
          bc = d;
          bi = i;
        }
      });
    }
    const A = nodes[bi].p.clone();
    const E = new Vector3(f.pivot.x, f.pivot.y, f.z - 2);
    const M = A.clone().lerp(E, 0.5);
    M.y -= 0.14 * A.distanceTo(E); // une petite arche : le fruit pend sous son bout
    tubes.push(makeBranch([A, M, E], Math.min(nodes[bi].r * 0.85, 3.2), 1.8, 2, born(bi), speed, rand()));
  }

  // Tout a poussé à intro.branches.
  const last = Math.max(1e-3, ...segs.map((s) => s.bb), ...tubes.map((b) => b.t1));
  const kk = config.projects.intro.branches / last;
  for (const s of segs) {
    s.ba *= kk;
    s.bb *= kk;
  }
  for (const b of tubes) {
    b.t0 *= kk;
    b.t1 *= kk;
  }
  for (const l of leaves) l.birth *= kk;
  for (const f of blooms) f.birth *= kk;
  return { segs, tubes, leaves, blooms, base: trunk[0].clone() };
}

// ---------- Géométries de l'arbre ----------

/**
 * Les fines branches en une géométrie : des tubes lisses qui s'affinent, un bout arrondi. Par sommet : le centre de
 * son anneau (aAxis) et l'instant où l'anneau s'ouvre (aBirth) : la pousse avance du pied vers le bout. Normales
 * calculées exactement (pas de facettes).
 */
function branchGeometry(branches: Branch[], toWorld: (p: Vector3) => Vector3, scaleAt: (z: number) => number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const axis: number[] = [];
  const birth: number[] = [];
  const haze: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  const N = new Vector3();
  const B = new Vector3();
  const o = new Vector3();
  const n = new Vector3();
  for (const b of branches) {
    const radial = b.level === 2 ? 10 : 7;
    const rings = Math.max(3, Math.min(60, Math.round(b.len / 8)));
    const C: Vector3[] = [];
    const R: number[] = [];
    for (let i = 0; i <= rings; i++) {
      b.curve.getPointAt(i / rings, p);
      C.push(toWorld(p));
      R.push(radiusAt(b, i / rings) * scaleAt(p.z));
    }
    const T = C.map((_, i) => C[Math.min(rings, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize());
    // Repère qui suit la branche sans vriller ; la couture (angle 0) part vers l'arrière, où on ne la voit pas.
    N.set(0, 0, -1).addScaledVector(T[0], -T[0].z);
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T[0], -T[0].x);
    N.normalize();
    const shade = b.level === 2 ? 0.95 : 0.85;
    const start = pos.length / 3;
    const ring = (center: Vector3, radius: number, Ti: Vector3, drds: number, born: number, capCos: number, capSin: number) => {
      B.crossVectors(Ti, N);
      for (let j = 0; j <= radial; j++) {
        const th = (j / radial) * TAU;
        o.copy(N).multiplyScalar(Math.cos(th)).addScaledVector(B, Math.sin(th));
        p.copy(center).addScaledVector(o, radius * capCos).addScaledVector(Ti, radius * capSin);
        n.copy(o).addScaledVector(Ti, -drds).normalize();
        if (capSin > 0) n.copy(o).multiplyScalar(capCos).addScaledVector(Ti, capSin).normalize();
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        col.push(shade, shade, shade);
        axis.push(center.x, center.y, center.z);
        birth.push(born);
        haze.push(1);
      }
    };
    for (let i = 0; i <= rings; i++) {
      if (i > 0) N.addScaledVector(T[i], -N.dot(T[i])).normalize();
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(rings, i + 1);
      const drds = (R[i1] - R[i0]) / Math.max(1e-6, C[i1].distanceTo(C[i0]));
      ring(C[i], R[i], T[i], drds, birthAt(b, i / rings), 1, 0);
    }
    // Bout arrondi (une demi-sphère).
    const caps = 3;
    for (let k = 1; k <= caps; k++) {
      const phi = (k / caps) * (Math.PI / 2);
      ring(C[rings], R[rings], T[rings], 0, b.t1, Math.cos(phi), Math.sin(phi));
    }
    const count = rings + 1 + caps;
    for (let i = 0; i < count - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = start + i * (radial + 1) + j;
        const c = a + radial + 1;
        index.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('aAxis', new BufferAttribute(new Float32Array(axis), 3));
  g.setAttribute('aBirth', new BufferAttribute(new Float32Array(birth), 1));
  g.setAttribute('aHaze', new BufferAttribute(new Float32Array(haze), 1));
  g.setIndex(index);
  return g;
}

type Zoom = { Z: number; ox: number; oy: number }; // repère de l'arbre → écran : x · Z + ox, y · Z + oy (px de maquette)

function zoomWood(m: WoodMesh, { Z, ox, oy }: Zoom): WoodMesh {
  if (Z === 1 && ox === 0 && oy === 0) return m;
  const map = (a: Float32Array) => {
    const o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) {
      o[i] = a[i] * Z + ox;
      o[i + 1] = a[i + 1] * Z + oy;
      o[i + 2] = a[i + 2] * Z;
    }
    return o;
  };
  return { ...m, position: map(m.position), axis: map(m.axis) };
}

/**
 * Le gros bois (calculé dans le repère « maquette ») posé dans la scène : chaque point à sa place à l'écran malgré la
 * perspective (comme toWorld), sa normale transformée avec lui (la vraie normale de la surface déformée).
 */
function woodGeometry(m: WoodMesh, u: number, D: number): BufferGeometry {
  const n = m.position.length / 3;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const axis = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = m.position[i * 3];
    const y = m.position[i * 3 + 1];
    const z = m.position[i * 3 + 2];
    const k = (D - z * u) / D;
    pos[i * 3] = x * u * k;
    pos[i * 3 + 1] = -y * u * k;
    pos[i * 3 + 2] = z * u;
    const nx = m.normal[i * 3];
    const ny = m.normal[i * 3 + 1];
    const nz = m.normal[i * 3 + 2];
    const wz = (u * (x * nx + y * ny)) / D + nz * k;
    const l = Math.hypot(nx, ny, wz) || 1;
    nor[i * 3] = nx / l;
    nor[i * 3 + 1] = -ny / l;
    nor[i * 3 + 2] = wz / l;
    const ka = (D - m.axis[i * 3 + 2] * u) / D;
    axis[i * 3] = m.axis[i * 3] * u * ka;
    axis[i * 3 + 1] = -m.axis[i * 3 + 1] * u * ka;
    axis[i * 3 + 2] = m.axis[i * 3 + 2] * u;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aAxis', new BufferAttribute(axis, 3));
  g.setAttribute('aBirth', new BufferAttribute(m.birth, 1));
  g.setAttribute('aHaze', new BufferAttribute(m.haze, 1));
  g.setIndex(new BufferAttribute(m.index, 1));
  return g;
}

/**
 * Une feuille de longueur 1, du pied du pétiole (0, 0, 0) à la pointe (0, 1, 0), face vers +Z : ovale pointue
 * (la plus large au tiers), pliée en V le long de la nervure, la pointe qui retombe, un peu vrillée.
 */
function leafBlade(): BufferGeometry {
  const STEM = 0.14;
  const rows = [0, STEM * 0.6, STEM, ...Array.from({ length: 8 }, (_, i) => STEM + ((i + 1) / 8) * (1 - STEM))];
  const C = 4;
  const pos: number[] = [];
  for (const t of rows) {
    const b = clamp01((t - STEM) / (1 - STEM));
    const w = t <= STEM ? 0.02 : 0.31 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.8)), 0.7) + 0.02 * (1 - b);
    const tw = 0.22 * b;
    const cs = Math.cos(tw);
    const sn = Math.sin(tw);
    for (let j = 0; j <= C; j++) {
      const v = (j / C) * 2 - 1;
      const x = v * w;
      const z = Math.abs(v) * w * 0.45 - 0.14 * b * b;
      pos.push(x * cs - z * sn, t, x * sn + z * cs);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < C; j++) {
      const a = i * (C + 1) + j;
      index.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// ---------- Matériaux de l'arbre ----------

type TreeUniforms = {
  uAge: { value: number }; // temps depuis l'ouverture de la page (s)
  uRing: { value: number };
  uPop: { value: number };
  uWind: { value: number }; // temps, tenu 2 images (on twos)
  uFlutter: { value: number };
  uFogNear: { value: number };
  uFogFar: { value: number };
  uFog: { value: number };
  uFogColor: { value: Color };
  uBack: { value: Color };
  uBackMix: { value: number };
  uHaze: { value: number };
  uHazeCenter: { value: Vector2 }; // centre de la zone du texte (px du canvas)
  uHazeHalf: { value: Vector2 }; // sa demi-taille
  uHazeRadius: { value: number }; // ses coins arrondis
  uHazeFeather: { value: number }; // fondu autour
  uSpots: { value: Vector4[] }; // derrière les chiffres : x, y (px du canvas), rayon, force
  uSpotFeather: { value: number };
  uViewH: { value: number }; // hauteur du canvas (px réels)
  uEdge: { value: Vector4 }; // brume des bords (px du canvas) : blanche jusqu'à x du haut, rien à y ; pareil en bas (z, w)
  uEdgeAmount: { value: number };
};

const TREE_HEAD = /* glsl */ `
uniform float uFogNear;
uniform float uFogFar;
uniform float uFog;
uniform vec3 uFogColor;
uniform vec3 uBack;
uniform float uBackMix;
uniform float uHaze;
uniform vec2 uHazeCenter;
uniform vec2 uHazeHalf;
uniform float uHazeRadius;
uniform float uHazeFeather;
uniform vec4 uSpots[ 5 ];
uniform float uSpotFeather;
uniform float uViewH;
uniform vec4 uEdge;
uniform float uEdgeAmount;`;

// Brume de profondeur : le fond de l'arbre pâlit vers le blanc (vViewPosition.z : distance à la caméra).
function treeFragment(shader: { fragmentShader: string }, back: boolean, wood = false): void {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${TREE_HEAD}${wood ? '\nvarying float vHaze;\nvarying float vGrown;' : ''}`)
    // Bois pas encore poussé : caché (replié sur son axe, il dessinait des triangles aux raccords, entre deux axes).
    .replace('#include <clipping_planes_fragment>', wood ? '#include <clipping_planes_fragment>\n\tif ( vGrown < 0.03 ) discard;' : '#include <clipping_planes_fragment>')
    .replace(
      'vec4 matcapColor = texture2D( matcap, uv );',
      back
        ? 'vec4 matcapColor = texture2D( matcap, uv );\n\t\tif ( ! gl_FrontFacing ) matcapColor.rgb = mix( matcapColor.rgb, uBack, uBackMix );'
        : 'vec4 matcapColor = texture2D( matcap, uv );',
    )
    .replace(
      'vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;',
      `vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	outgoingLight = mix( outgoingLight, uFogColor, uFog * smoothstep( uFogNear, uFogFar, vViewPosition.z ) );
	vec2 hazeQ = abs( gl_FragCoord.xy - uHazeCenter ) - ( uHazeHalf - uHazeRadius );
	float hazeD = length( max( hazeQ, 0.0 ) ) + min( max( hazeQ.x, hazeQ.y ), 0.0 ) - uHazeRadius;
	outgoingLight = mix( outgoingLight, uFogColor, ${wood ? 'vHaze * ' : ''}uHaze * ( 1.0 - smoothstep( 0.0, uHazeFeather, hazeD ) ) );
	float spot = 0.0;
	for ( int k = 0; k < 5; k ++ ) {
		float sd = length( gl_FragCoord.xy - uSpots[ k ].xy ) - uSpots[ k ].z;
		spot = max( spot, uSpots[ k ].w * ( 1.0 - smoothstep( 0.0, uSpotFeather, sd ) ) );
	}
	outgoingLight = mix( outgoingLight, uFogColor, spot );
	float edge = max( 1.0 - smoothstep( uEdge.x, uEdge.y, uViewH - gl_FragCoord.y ), 1.0 - smoothstep( uEdge.z, uEdge.w, gl_FragCoord.y ) );
	outgoingLight = mix( outgoingLight, uFogColor, uEdgeAmount * edge );`,
    );
}

/** Tronc et branches : chrome ; chaque anneau s'ouvre depuis son axe quand la pousse passe. */
function branchMaterial(matcap: Texture, u: TreeUniforms): MeshMatcapMaterial {
  const m = new MeshMatcapMaterial({ matcap, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aAxis;\nattribute float aBirth;\nattribute float aHaze;\nvarying float vHaze;\nvarying float vGrown;\nuniform float uAge;\nuniform float uRing;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	vHaze = aHaze;
	float grown = clamp( ( uAge - aBirth ) / uRing, 0.0, 1.0 );
	vGrown = grown;
	transformed = aAxis + ( transformed - aAxis ) * grown * grown * ( 3.0 - 2.0 * grown );`,
      );
    treeFragment(shader, false, true);
  };
  m.customProgramCacheKey = () => 'projects-branch';
  return m;
}

/** Feuilles, pétales, cœurs des fleurs (instanciés) : ils s'ouvrent à leur naissance (aPop.x) ; les feuilles frémissent. */
function popMaterial(matcap: Texture, u: TreeUniforms, kind: 'leaf' | 'petal' | 'heart'): MeshMatcapMaterial {
  const m = new MeshMatcapMaterial({ matcap });
  if (kind !== 'heart') m.side = DoubleSide;
  const flutter = kind === 'leaf' ? 'uFlutter * sin( uWind * ( 1.4 + fract( aPop.y * 7.31 ) ) + aPop.y * 6.2832 )' : '0.0';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aPop;\nuniform float uAge;\nuniform float uPop;\nuniform float uWind;\nuniform float uFlutter;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
	float popK = clamp( ( uAge - aPop.x ) / uPop, 0.0, 1.0 );
	float popQ = popK - 1.0;
	float popS = popK <= 0.0 ? 0.0 : 1.0 + 2.2 * popQ * popQ * popQ + 1.2 * popQ * popQ;
	float flA = ${flutter};
	mat2 flR = mat2( cos( flA ), sin( flA ), - sin( flA ), cos( flA ) );
	objectNormal.yz = flR * objectNormal.yz;`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed.yz = flR * transformed.yz;\n\ttransformed *= popS;');
    treeFragment(shader, kind === 'leaf');
  };
  m.customProgramCacheKey = () => `projects-${kind}`;
  return m;
}

// ---------- Les fruits ----------

// Point de la peau dans la direction d (repère du fruit), pour sa vraie forme (pomme, aplatie en hauteur).
function skinPoint(d: Vector3, R: number, o: AppleShape): Vector3 {
  const phi = Math.atan2(d.x, d.z);
  const target = Math.acos(Math.min(1, Math.max(-1, d.y)));
  let th = target;
  for (let i = 0; i < 5; i++) {
    const r = appleRadius(th, phi, o);
    th += target - Math.atan2(r * Math.sin(th), r * Math.cos(th) * o.squash);
  }
  const r = appleRadius(th, phi, o) * R;
  return new Vector3(r * Math.sin(th) * Math.sin(phi), r * Math.cos(th) * o.squash, r * Math.sin(th) * Math.cos(phi));
}

type FruitUniforms = {
  uGlow: { value: number };
  uTime: { value: number };
  uBreathe: { value: number };
  uR: { value: number };
  uAO: { value: number };
  uKiss: { value: number };
  uHoleCount: { value: number };
  uHoles: { value: Vector3[] };
  uHoleR: { value: number };
  uMatRed: { value: Texture };
};

const FRUIT_HEAD = /* glsl */ `
uniform float uGlow;
uniform float uTime;
uniform float uBreathe;
uniform float uR;
uniform float uAO;
uniform float uKiss;
uniform float uHoleCount;
uniform float uHoleR;
uniform sampler2D uMatRed;
varying vec3 vObj;
varying vec3 vHoleA;
varying vec3 vHoleB;
varying vec3 vHoleC;
// La trace de bisou : lèvre du haut en M (les deux bosses de l'arc de Cupidon, un creux au milieu), lèvre du bas
// pleine, bouche entrouverte au milieu et fermée aux coins, des plis presque verticaux où la peau réapparaît.
float fruitLips( vec2 p ) {
	float x = p.x;
	float ax = abs( x );
	if ( ax >= 1.0 ) return 0.0;
	float w = 1.0 - ax * ax;
	float mid = - 0.02 + 0.06 * ax * ax;
	float gap = 0.055 * w * w + 0.008;
	float bow = ( ax - 0.27 ) / 0.17;
	float dip = x / 0.075;
	float top = mid + 0.3 * pow( w, 0.8 ) + 0.1 * exp( - bow * bow ) - 0.1 * exp( - dip * dip );
	float bot = mid - 0.44 * pow( w, 0.6 );
	float e = max( fwidth( p.y ), 1e-4 ) * 1.2;
	float upper = smoothstep( mid + gap - e, mid + gap + e, p.y ) * ( 1.0 - smoothstep( top - e, top + e, p.y ) );
	float lower = smoothstep( bot - e, bot + e, p.y ) * ( 1.0 - smoothstep( mid - gap - e, mid - gap + e, p.y ) );
	// Plis : ils s'écartent en s'éloignant de la bouche ; assez larges pour ne pas scintiller.
	float cr = x * ( 1.0 + 1.3 * abs( p.y - mid ) ) * 6.5;
	float sd = abs( fract( cr ) - 0.5 ) * 2.0;
	float cw = max( fwidth( cr ), 1e-4 ) * 2.0;
	float lines = mix( 0.62, 1.0, smoothstep( 0.0, 0.22 + cw, sd ) );
	return max( upper, lower ) * lines;
}
`;

// Trous de ver (BTSO, particularité en attente) : un disque sombre au bord net, entouré d'un bourrelet en relief. Le
// relief penche la normale, calculé exactement (pas de dérivées d'écran : elles faisaient des blocs de pixels).
const FRUIT_NORMAL = /* glsl */ `
	float holeMask = 0.0;
	float holeDepth = 0.0;
	if ( uHoleCount > 0.5 ) {
		vec3 nGeo = normal;
		vec3 tilt = vec3( 0.0 );
		for ( int k = 0; k < 3; k ++ ) {
			if ( float( k ) >= uHoleCount ) break;
			vec3 axis = k == 0 ? vHoleA : ( k == 1 ? vHoleB : vHoleC );
			float cosA = clamp( dot( nGeo, axis ), - 1.0, 1.0 );
			float a = acos( cosA );
			float ea = max( fwidth( a ), 1e-4 ) * 1.25;
			float inside = 1.0 - smoothstep( uHoleR - ea, uHoleR + ea, a );
			if ( inside > holeMask ) {
				holeMask = inside;
				holeDepth = clamp( a / uHoleR, 0.0, 1.0 );
			}
			float rimT = ( a - uHoleR * 1.22 ) / ( uHoleR * 0.32 );
			vec3 away = nGeo * cosA - axis;
			float len = length( away );
			if ( len > 1e-4 ) tilt += ( - 2.0 * rimT * exp( - rimT * rimT ) * 0.55 ) * away / len;
		}
		normal = normalize( nGeo - tilt * ( 1.0 - holeMask ) );
	}
`;

const FRUIT_COLOR = /* glsl */ `
		vec4 matcapColor = texture2D( matcap, uv );
		// Profondeur : l'ombre au fond des pores et du creux de la queue (canal alpha de la carte de la peau).
		matcapColor.rgb *= mix( 1.0, texture2D( normalMap, vNormalMapUv ).a, uAO );
		if ( uKiss > 0.5 ) {
			// Le bisou, en rouge à lèvres brillant, en grand sur le devant.
			vec2 q = mat2( 0.98, 0.18, - 0.18, 0.98 ) * ( vObj.xy / uR - vec2( 0.0, 0.02 ) );
			q /= vec2( 0.66, 0.56 );
			float kiss = fruitLips( q ) * smoothstep( 0.15, 0.4, vObj.z / uR );
			matcapColor.rgb = mix( matcapColor.rgb, texture2D( uMatRed, uv ).rgb, kiss );
		}
		// Trous de ver : un fond noir, la paroi un peu moins sombre vers le bord.
		matcapColor.rgb = mix( matcapColor.rgb, mix( vec3( 0.004 ), vec3( 0.09, 0.01, 0.045 ), holeDepth * holeDepth ), holeMask );
`;

const FRUIT_GLOW = /* glsl */ `
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	float glowPulse = 0.65 + 0.35 * sin( uTime * uBreathe );
	float glowRim = pow( 1.0 - clamp( normal.z, 0.0, 1.0 ), 2.0 );
	outgoingLight += uGlow * glowPulse * ( 0.16 * vec3( 1.0, 0.6, 0.9 ) + 0.5 * glowRim * vec3( 1.0, 0.4, 0.8 ) );
`;

/**
 * La peau : chrome rose, avec la peau d'orange (normales en coordonnées du fruit : pores compris) et son ombre ; la
 * lueur au survol ; (particularités en attente : trous de ver, bisou).
 */
function fruitMaterial(chrome: Texture, peel: Texture, uniforms: FruitUniforms): MeshMatcapMaterial {
  const m = new MeshMatcapMaterial({ matcap: chrome, normalMap: peel, normalMapType: ObjectSpaceNormalMap });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHoles[ 3 ];\nvarying vec3 vObj;\nvarying vec3 vHoleA;\nvarying vec3 vHoleB;\nvarying vec3 vHoleC;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n\tvObj = position;\n\tvHoleA = normalize( normalMatrix * uHoles[ 0 ] );\n\tvHoleB = normalize( normalMatrix * uHoles[ 1 ] );\n\tvHoleC = normalize( normalMatrix * uHoles[ 2 ] );',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRUIT_HEAD}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRUIT_NORMAL}`)
      .replace('vec4 matcapColor = texture2D( matcap, uv );', FRUIT_COLOR)
      .replace('vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;', FRUIT_GLOW);
  };
  m.customProgramCacheKey = () => 'projects-fruit-peel';
  return m;
}

// Le circuit de Monaco, relevé sur assets-src/work/formula one/assets/MAP.png (px de l'image, dans l'ordre du tour).
const MONACO: [number, number][] = [
  [75, 1180], [80, 1125], [150, 1085], [210, 1050], [265, 990], [298, 900], [290, 830], [250, 795], [190, 748],
  [250, 770], [330, 762], [420, 750], [470, 735], [478, 650], [440, 600], [385, 545], [355, 470], [362, 410],
  [400, 375], [450, 368], [500, 390], [540, 360], [565, 300], [605, 255], [680, 210], [760, 160], [805, 110],
  [770, 52], [720, 60], [640, 110], [550, 165], [460, 225], [370, 285], [310, 340], [280, 395], [300, 450],
  [305, 495], [330, 545], [380, 610], [410, 680], [405, 750], [380, 810], [345, 870], [300, 960], [240, 1080],
  [180, 1160], [130, 1200],
];

/**
 * Le circuit en anneau autour du fruit (plan horizontal de l'anneau, avant inclinaison) : son rayon suit le rythme
 * des virages de Monaco (la distance au centre du tracé, le long du tour), avec un léger relief.
 */
function ringTrack(R: number, samples: number): Vector3[] {
  const c = new Vector2();
  for (const [x, y] of MONACO) c.add(new Vector2(x, y));
  c.divideScalar(MONACO.length);
  const curve = new CatmullRomCurve3(MONACO.map(([x, y]) => new Vector3(x, y, 0)), true, 'centripetal');
  const d = curve.getSpacedPoints(samples).slice(0, samples).map((p) => Math.hypot(p.x - c.x, p.y - c.y));
  const lo = Math.min(...d);
  const hi = Math.max(...d);
  const radius = config.projects.track.radius * R;
  return d.map((v, i) => {
    const a = (i / samples) * TAU;
    const r = radius * (1 + 0.09 * (((v - lo) / (hi - lo)) * 2 - 1));
    return new Vector3(Math.sin(a) * r, 0.03 * R * Math.sin(a * 3 + 1), Math.cos(a) * r);
  });
}

// Direction latérale du circuit au point i (dans le plan de l'anneau).
function lateral(p: Vector3[], i: number, out: Vector3): Vector3 {
  const M = p.length;
  out.subVectors(p[(i + 1) % M], p[(i - 1 + M) % M]).normalize();
  return out.crossVectors(UP, out).normalize();
}

/** La piste : un ruban d'asphalte (dessus et flancs arrondis). */
function roadGeometry(p: Vector3[], width: number, height: number): BufferGeometry {
  const M = p.length;
  const pos: number[] = [];
  const idx: number[] = [];
  const b = new Vector3();
  for (let i = 0; i < M; i++) {
    lateral(p, i, b).multiplyScalar(width / 2);
    const top = p[i].clone().addScaledVector(UP, height);
    for (const v of [p[i].clone().sub(b), top.clone().sub(b), top.clone().add(b), p[i].clone().add(b)]) pos.push(v.x, v.y, v.z);
  }
  for (let i = 0; i < M; i++) {
    const a = i * 4;
    const c = ((i + 1) % M) * 4;
    for (let s = 0; s < 3; s++) idx.push(a + s, c + s, a + s + 1, a + s + 1, c + s, c + s + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vibreurs rouges et blancs sur les deux bords de la piste, et la ligne de départ en damier (couleurs par sommet). */
function kerbGeometry(p: Vector3[], width: number, kerb: number, height: number, every: number, colors: readonly [string, string]): BufferGeometry {
  const M = p.length;
  const pos: number[] = [];
  const col: number[] = [];
  const [c0, c1] = colors.map((h) => new Color(h));
  const b = new Vector3();
  const quad = (q: Vector3[], c: Color) => {
    for (const v of [q[0], q[1], q[2], q[1], q[3], q[2]]) {
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  };
  for (let s = 0, k = 0; s < M; s += every, k++) {
    for (const side of [-1, 1]) {
      const q: Vector3[] = [];
      for (const i of [s, Math.min(s + every, M)]) {
        lateral(p, i % M, b);
        const base = p[i % M].clone().addScaledVector(UP, height);
        q.push(base.clone().addScaledVector(b, side * (width / 2 - kerb)), base.clone().addScaledVector(b, (side * width) / 2));
      }
      quad(q, k % 2 ? c1 : c0);
    }
  }
  // Damier : 6 cases en travers, 2 dans le sens de la course.
  const t = p[1].clone().sub(p[M - 1]).normalize();
  lateral(p, 0, b);
  const sq = width / 6;
  const black = new Color('#111111');
  const white = new Color('#ffffff');
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 6; c++) {
      const o = p[0].clone().addScaledVector(UP, height + 0.001 * width).addScaledVector(t, (r - 1) * sq).addScaledVector(b, -width / 2 + c * sq);
      quad([o, o.clone().addScaledVector(b, sq), o.clone().addScaledVector(t, sq), o.clone().addScaledVector(b, sq).addScaledVector(t, sq)], (r + c) % 2 ? white : black);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** Une petite F1 (vers +x) : coque blanche, ailerons roses, quatre roues noires. */
function carGeometry(size: number, pink: string): BufferGeometry {
  const R = size * 1.35; // (dessinée pour un fruit de rayon R, un peu agrandie pour qu'on la voie)
  const paint = (g: BufferGeometry, hex: string) => {
    const c = new Color(hex);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const parts: BufferGeometry[] = [];
  const body = new CapsuleGeometry(0.045 * R, 0.25 * R, 4, 10);
  body.rotateZ(Math.PI / 2);
  body.scale(1, 0.62, 1);
  body.translate(0, 0.05 * R, 0);
  parts.push(paint(body, '#ffffff'));
  const front = new BoxGeometry(0.04 * R, 0.014 * R, 0.21 * R);
  front.translate(0.17 * R, 0.022 * R, 0);
  parts.push(paint(front, pink));
  const rear = new BoxGeometry(0.045 * R, 0.014 * R, 0.18 * R);
  rear.translate(-0.15 * R, 0.11 * R, 0);
  parts.push(paint(rear, pink));
  const pylon = new BoxGeometry(0.02 * R, 0.07 * R, 0.02 * R);
  pylon.translate(-0.15 * R, 0.075 * R, 0);
  parts.push(paint(pylon, '#ffffff'));
  for (const [x, z] of [[0.1, 0.09], [0.1, -0.09], [-0.1, 0.095], [-0.1, -0.095]]) {
    const w = new CylinderGeometry(0.042 * R, 0.042 * R, 0.04 * R, 14);
    w.rotateX(Math.PI / 2);
    w.translate(x * R, 0.042 * R, z * R);
    parts.push(paint(w, '#111111'));
  }
  const g = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return g;
}

type Materials = {
  white: Texture;
  green: Texture;
  pink: Texture;
  skin: Texture; // peau des fruits : chrome rose
  peel: Texture; // la peau d'orange (normales, ombre des pores)
  red: Texture; // le bisou (laque)
  asphalt: Texture;
  chrome: Texture;
  stem: MeshMatcapMaterial; // queue des fruits : le chrome du bois
  leaf: MeshMatcapMaterial; // la feuille sur la queue
  worm: MeshMatcapMaterial; // le ver (laque verte)
  halo: Texture;
};

// Trous de ver (BTSO) : sur le devant, en directions depuis le centre du fruit.
const HOLES = [new Vector3(0.42, 0.44, 0.8), new Vector3(-0.66, 0.0, 0.75), new Vector3(0.22, -0.5, 0.84)].map((v) => v.normalize());
const WORM = 8; // anneaux du ver

/**
 * Un fruit : une pomme à peau d'orange en chrome rose, qui pend sous sa queue (une feuille à son départ, au bout de
 * son pédoncule), se balance (on twos), oscille un peu sur elle-même (les reflets glissent sur les pores), et brille
 * au survol. Hiérarchie : pivot (en haut de la queue) → hang (il pousse depuis là) → grow (au survol) → spin → peau.
 * Particularités (circuit, trous de ver, chaînette, bisou, mosaïque) : en attente (config.projects.extras).
 */
class Fruit {
  readonly pivot = new Group();
  readonly hang = new Group();
  readonly grow = new Group();
  readonly spin = new Group();
  readonly uniforms: FruitUniforms;
  readonly halo: Mesh;
  readonly R: number;
  readonly drop: number; // du haut de la queue au centre du fruit
  glow = 0;
  private shared: Set<Material>;
  private car?: Mesh;
  private track?: Vector3[];
  private worm?: { beads: InstancedMesh; hole: number; start: number; next: number; e: number; bases: Vector3[] };
  private m = new Matrix4();
  private q = new Quaternion();
  private v = new Vector3();
  private a = new Vector3();
  private b = new Vector3();
  private c = new Vector3();

  constructor(readonly index: number, D: number, mats: Materials, readonly kind: string) {
    const f = config.projects.fruit;
    const extras = config.projects.extras;
    const R = (this.R = D / 2);
    const top = appleRadius(0, 0, f.apple) * f.apple.squash * R; // fond du creux, en haut
    const stem = f.stem * D;
    this.drop = top + stem;
    this.shared = new Set<Material>([mats.stem, mats.leaf, mats.worm]);
    this.uniforms = {
      uGlow: { value: 0 },
      uTime: { value: 0 },
      uBreathe: { value: config.projects.hover.breathe },
      uR: { value: R },
      uAO: { value: f.peel.shadow },
      uKiss: { value: extras && kind === 'take-care' ? 1 : 0 },
      uHoleCount: { value: extras && kind === 'btso' ? HOLES.length : 0 },
      uHoles: { value: HOLES },
      uHoleR: { value: config.projects.worm.hole },
      uMatRed: { value: mats.red },
    };
    const body = new Mesh(appleGeometry(R, f.apple), fruitMaterial(mats.skin, mats.peel, this.uniforms));
    this.spin.add(body);
    this.grow.position.y = -this.drop;
    this.grow.add(this.spin);

    // La queue (un peu courbée), qui sort du creux ; une feuille à son départ.
    const curve = new CatmullRomCurve3([
      new Vector3(0, -stem - 0.06 * R, 0),
      new Vector3(0.07 * R, -stem * 0.6, 0.02 * R),
      new Vector3(-0.03 * R, -stem * 0.25, 0),
      new Vector3(0.02 * R, 0, 0),
    ]);
    const stemMesh = new Mesh(new TubeGeometry(curve, 12, 0.06 * R, 8, false), mats.stem);
    const leaf = new Mesh(leafBlade(), mats.leaf);
    const side = index % 2 ? 1 : -1;
    leaf.scale.setScalar(f.leaf * D);
    leaf.rotation.set(-0.45, side * 0.4, side * 2.05);
    leaf.position.set(0.02 * R, -0.04 * stem, 0.03 * R);
    this.hang.add(stemMesh, leaf, this.grow);

    // Halo rose flou derrière le fruit, au survol.
    this.halo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: mats.halo, transparent: true, depthWrite: false, opacity: 0 }));
    this.halo.scale.setScalar(config.projects.hover.halo * D);
    this.halo.position.z = -0.85 * R;
    this.grow.add(this.halo);
    this.pivot.add(this.hang);

    if (extras && kind === 'formula-one') this.addTrack(mats);
    if (extras && kind === 'btso') this.addWorm(mats);
  }

  // F1 : le circuit en anneau autour du fruit (comme Saturne), et une petite F1 qui en fait le tour.
  private addTrack(mats: Materials): void {
    const R = this.R;
    const c = config.projects.track;
    this.track = ringTrack(R, 240);
    const ring = new Group();
    ring.rotation.set(c.tilt[0] * DEG, 0, c.tilt[1] * DEG, 'ZXY'); // l'avant penche vers le bas : on voit le dessus
    const h = 0.05 * R;
    const road = new Mesh(roadGeometry(this.track, c.width * R, h), new MeshMatcapMaterial({ matcap: mats.asphalt, side: DoubleSide }));
    const kerbs = new Mesh(
      kerbGeometry(this.track, c.width * R, 0.055 * R, h + 0.004 * R, 5, c.kerbs),
      new MeshMatcapMaterial({ matcap: mats.white, vertexColors: true, side: DoubleSide }),
    );
    this.car = new Mesh(carGeometry(R, config.projects.pink), new MeshMatcapMaterial({ matcap: mats.white, vertexColors: true }));
    ring.add(road, kerbs, this.car);
    this.grow.add(ring);
  }

  // BTSO : un ver vert en anneaux, qui sort d'un des trous.
  private addWorm(mats: Materials): void {
    const beads = new InstancedMesh(new SphereGeometry(1, 16, 12), mats.worm, WORM);
    beads.frustumCulled = false;
    beads.count = 0;
    this.spin.add(beads);
    this.worm = { beads, hole: 0, start: -1, next: 0.8, e: 0, bases: HOLES.map((d) => skinPoint(d, this.R, config.projects.fruit.apple)) };
  }

  /** Libère ses géométries et ses matériaux propres (les matcaps et les matériaux partagés restent). */
  dispose(): void {
    this.halo.removeFromParent();
    this.pivot.removeFromParent();
    const done = new Set<unknown>();
    const free = (o: { geometry: BufferGeometry; material: Material | Material[] }) => {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!this.shared.has(m) && !done.has(m)) {
          done.add(m);
          m.dispose();
        }
      }
    };
    this.pivot.traverse((o) => {
      if (o instanceof Mesh) free(o);
    });
    free(this.halo);
  }

  /** Point bas du fruit (accroche de la chaînette), dans le repère de la scène. */
  bottom(target: Vector3): Vector3 {
    const ap = config.projects.fruit.apple;
    target.set(0, -appleRadius(Math.PI, 0, ap) * ap.squash * this.R * 0.98, 0);
    return this.spin.localToWorld(target);
  }

  update(time: number, delta: number, age: number, stepped: boolean, reduced: boolean): void {
    const f = config.projects.fruit;
    const u = this.uniforms;
    u.uTime.value = time;
    u.uGlow.value = this.glow;
    (this.halo.material as MeshBasicMaterial).opacity = this.glow * (0.5 + 0.2 * Math.sin(time * config.projects.hover.breathe));
    this.halo.visible = this.glow > 0.01;
    this.grow.scale.setScalar(1 + (config.projects.hover.scale - 1) * this.glow);

    // Balancement sous la queue (on twos) ; secousse si on clique sur un fruit pas mûr.
    if (stepped || reduced) {
      const shakeT = (performance.now() - projectsState.shakes[this.index]) / 1000;
      const sh = config.projects.shake;
      const shake = shakeT >= 0 && shakeT < sh.duration ? sh.deg * DEG * Math.exp(-shakeT * 5) * Math.sin(shakeT * 30) : 0;
      const swing = reduced ? 0 : f.swing.deg * DEG * Math.sin((time / f.swing.period) * TAU + this.index * 1.7);
      this.pivot.rotation.z = swing + shake;
      // Sur elle-même : elle oscille un peu (les reflets glissent sur les pores) ; le NDA en mosaïque tourne.
      const nda = config.projects.extras && this.kind === 'nda';
      this.spin.rotation.y = reduced ? 0 : nda ? (time / f.spin) * TAU : f.wobble * DEG * Math.sin(time * 0.55 + this.index);
    }

    // La F1 fait le tour du circuit (mouvement fluide, pas on twos).
    if (this.car && this.track) {
      const p = this.track;
      const lap = reduced ? 0.1 : (((time / config.projects.track.lap) % 1) + 1) % 1; // (l'horloge peut être un poil négative)
      const s = lap * p.length;
      const i = Math.floor(s) % p.length;
      const a = p[i];
      const b = p[(i + 1) % p.length];
      this.v.copy(a).lerp(b, s - Math.floor(s));
      this.a.subVectors(b, a).normalize(); // vers l'avant
      this.c.crossVectors(this.a, UP).normalize(); // sur le côté
      this.b.crossVectors(this.c, this.a); // vers le haut
      this.m.makeBasis(this.a, this.b, this.c);
      this.car.quaternion.setFromRotationMatrix(this.m);
      this.car.position.copy(this.v).addScaledVector(this.b, 0.054 * this.R);
    }

    // Le ver : il sort d'un trou toutes les quelques secondes (et au survol), se tortille, puis rentre.
    if (this.worm) {
      const w = this.worm;
      const cfg = config.projects.worm;
      if (reduced || age < 0) {
        w.beads.count = 0;
        w.e = 0;
        w.start = -1;
      } else {
        const hover = this.glow > 0.5;
        if (w.start < 0 && w.e <= 0 && (hover || time > w.next)) {
          w.start = time;
          w.hole = (w.hole + 1 + Math.floor(Math.random() * 2)) % HOLES.length;
        }
        const active = w.start >= 0 && (hover || time - w.start < cfg.out);
        w.e = clamp01(w.e + (active ? 1 : -1) * delta * 2.8);
        if (!active && w.start >= 0 && w.e <= 0) {
          w.start = -1;
          w.next = time + lerp(cfg.every[0], cfg.every[1], Math.random());
        }
        this.poseWorm(time);
      }
    }
  }

  // Les anneaux du ver, de la tête (la plus grosse) à la queue ; ceux encore dans le trou sont cachés.
  private poseWorm(time: number): void {
    const w = this.worm!;
    const R = this.R;
    const d = HOLES[w.hole];
    basis(d, this.a, this.b);
    const L = config.projects.worm.length * R;
    const out = smooth(w.e) * L;
    const spacing = L / (WORM - 1.5);
    for (let k = 0; k < WORM; k++) {
      const s = out - k * spacing;
      const r = s <= 0 ? 0 : k === 0 ? 0.105 * R : lerp(0.09, 0.07, k / (WORM - 1)) * R;
      const bend = 0.4 * (s / L) * s;
      this.v.copy(w.bases[w.hole]).addScaledVector(d, Math.max(0, s) * 0.95);
      this.v.addScaledVector(this.a, Math.sin(time * 3.1 - k * 0.5) * bend).addScaledVector(this.b, Math.cos(time * 2.3 - k * 0.4) * bend * 0.6);
      this.m.compose(this.v, this.q.identity(), this.c.setScalar(Math.max(1e-4, r)));
      w.beads.setMatrixAt(k, this.m);
    }
    w.beads.count = w.e > 0 ? WORM : 0;
    w.beads.instanceMatrix.needsUpdate = true;
  }
}

/** La chaînette de Longtemps : de gros maillons chromés qui pendent sous le fruit, avec du retard (verlet), une boule au bout. */
class Chain {
  readonly mesh: InstancedMesh;
  readonly pendant: Mesh;
  private p: Vector3[] = [];
  private prev: Vector3[] = [];
  private m = new Matrix4();
  private x = new Vector3();
  private y = new Vector3();
  private z = new Vector3();
  private s = new Vector3();
  private mid = new Vector3();
  private view = new Vector3(0, 0, 1);

  constructor(readonly links: number, public seg: number, chrome: Texture) {
    const mat = new MeshMatcapMaterial({ matcap: chrome });
    this.mesh = new InstancedMesh(new TorusGeometry(1, 0.38, 12, 22), mat, links);
    this.mesh.frustumCulled = false;
    this.pendant = new Mesh(new SphereGeometry(1, 24, 16), mat);
  }

  reset(anchor: Vector3): void {
    this.p = Array.from({ length: this.links + 1 }, (_, i) => anchor.clone().add(new Vector3(0, -i * this.seg, 0)));
    this.prev = this.p.map((v) => v.clone());
  }

  update(anchor: Vector3, dt: number, gravity: number, pendant: number): void {
    if (!this.p.length) this.reset(anchor);
    const h = Math.min(dt, 1 / 30);
    for (let i = 1; i < this.p.length; i++) {
      const p = this.p[i];
      const q = this.prev[i];
      const vx = (p.x - q.x) * 0.985;
      const vy = (p.y - q.y) * 0.985;
      const vz = (p.z - q.z) * 0.985;
      q.copy(p);
      p.set(p.x + vx, p.y + vy - gravity * h * h, p.z + vz);
    }
    this.p[0].copy(anchor);
    for (let it = 0; it < 10; it++) {
      for (let i = 0; i < this.links; i++) {
        const a = this.p[i];
        const b = this.p[i + 1];
        this.x.subVectors(b, a);
        const d = this.x.length() || 1e-6;
        const diff = (d - this.seg) / d;
        if (i === 0) b.addScaledVector(this.x, -diff);
        else {
          a.addScaledVector(this.x, diff * 0.5);
          b.addScaledVector(this.x, -diff * 0.5);
        }
      }
    }
    // Maillons : un sur deux de face (on voit l'anneau), l'autre de profil.
    for (let i = 0; i < this.links; i++) {
      const a = this.p[i];
      const b = this.p[i + 1];
      this.x.subVectors(b, a).normalize();
      this.y.crossVectors(this.x, this.view).normalize();
      if (i % 2) this.y.crossVectors(this.x, this.y).normalize();
      this.z.crossVectors(this.x, this.y);
      this.mid.addVectors(a, b).multiplyScalar(0.5);
      this.s.set(this.seg * 0.78, this.seg * 0.52, this.seg * 0.52);
      this.m.makeBasis(this.x, this.y, this.z).scale(this.s).setPosition(this.mid);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    const last = this.p[this.links];
    this.pendant.position.copy(last).addScaledVector(this.x, pendant * 0.9);
    this.pendant.scale.setScalar(pendant);
  }
}

// Chiffre entouré (GLB digit/n) redressé face caméra, centré, cercle ramené à 1 de diamètre, en chrome.
function normalizeDigit(scene: Group, chrome: Texture): Group {
  scene.traverse((o) => {
    if (o instanceof Mesh) o.material = new MeshMatcapMaterial({ matcap: chrome });
  });
  const holder = new Group();
  holder.add(scene);
  holder.rotation.x = Math.PI / 2;
  holder.updateMatrixWorld(true);
  const box = new Box3().setFromObject(holder);
  const size = box.getSize(new Vector3());
  holder.position.sub(box.getCenter(new Vector3()));
  const digit = new Group();
  digit.add(holder);
  digit.scale.setScalar(1 / Math.max(size.x, size.y));
  return digit;
}

// Halo rose flou (dégradé radial).
function haloTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 31, 180, 0.85)');
  grad.addColorStop(0.35, 'rgba(255, 31, 180, 0.45)');
  grad.addColorStop(1, 'rgba(255, 31, 180, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/**
 * La page Projects en 3D (demande du DA, décembre 2026) : un grand arbre en chrome (le tronc, une ramure qui se
 * divise peu à peu, raccords fondus ; de vraies feuilles en laque verte, quelques fleurs roses), dont les fruits
 * (des pommes à peau d'orange en chrome rose) sont les cases. Tout est calculé (sauf les chiffres, ceux de
 * l'accueil). À l'ouverture, le tronc monte, les branches poussent du tronc vers les bords, les feuilles et les
 * fleurs s'ouvrent à leur passage, puis les fruits poussent ; ensuite l'arbre se balance et les feuilles frémissent
 * (on twos). Réglages : config.projects ; état partagé avec la page (survol, secousses) : src/projects/state.ts.
 */
type Built = { key: string; wood: WoodMesh; tubes: Branch[]; leaves: Leaf[]; blooms: Bloom[]; base: Vector3 };

export class ProjectsScene implements Updatable {
  private tree = new Group(); // tout l'arbre : il se balance autour du pied du tronc
  private wood: Mesh; // tronc et branches
  private leafMesh: InstancedMesh | null = null;
  private petals: InstancedMesh | null = null;
  private hearts: InstancedMesh | null = null;
  private u: TreeUniforms;
  private leafMat: MeshMatcapMaterial;
  private petalMat: MeshMatcapMaterial;
  private heartMat: MeshMatcapMaterial;
  private mats: Materials;
  private fruits: Fruit[] = [];
  private chain: Chain | null = null;
  private digits: (Group | null)[] = [null, null, null, null, null];
  private digitSlots: Group[] = Array.from({ length: 5 }, () => new Group());
  private viewport: Viewport;
  private dirty = true;
  private built: Built | null = null; // l'arbre calculé (repère « maquette »), gardé tant que le format d'écran ne change pas
  private base = new Vector3(); // pied du tronc (pivot du balancement)
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  // NDA (particularité en attente) : sa scène à part, rendue dans une cible minuscule, affichée en grand sans lissage.
  private nda = { scene: new Scene(), camera: new OrthographicCamera(-1, 1, 1, -1, 0.1, 10000), target: null as WebGLRenderTarget | null, quad: null as Mesh | null };
  private v = new Vector3();
  private m = new Matrix4();

  /** Construite à la première ouverture de la page Projects. */
  static watch(stage: Stage): void {
    let built = false;
    const build = () => {
      if (built) return;
      built = true;
      const scene = new ProjectsScene(stage);
      stage.add(scene);
      if (import.meta.env.DEV) Object.assign(window, { __projects: scene }); // pour les tests
    };
    if (page === 'projects') build();
    onPage((p) => p === 'projects' && build());
  }

  private constructor(private stage: Stage) {
    this.viewport = stage.viewport;
    const c = config.projects;
    const look = config.about.fuji.look;
    const green = buildLacquerMatcap(linear(c.green), look);
    const pink = buildLacquerMatcap(linear(c.pink), look);
    const leafMatcap = buildLacquerMatcap(linear(c.green), c.tree.look);
    this.mats = {
      white: buildLacquerMatcap(linear('#ffffff'), look),
      green,
      pink,
      skin: buildLacquerMatcap(linear(c.pink), c.fruit.skin),
      peel: peelMap(c.fruit.apple, c.fruit.peel, stage.renderer.capabilities.getMaxAnisotropy()),
      red: buildLacquerMatcap(linear(c.red), c.fruit.look),
      asphalt: buildLacquerMatcap(linear(c.asphalt), look),
      chrome: buildMatcap(config.works.digitAmbience),
      stem: new MeshMatcapMaterial({ matcap: buildMatcap(c.tree.bark) }),
      leaf: new MeshMatcapMaterial({ matcap: leafMatcap, side: DoubleSide }),
      worm: new MeshMatcapMaterial({ matcap: green }),
      halo: haloTexture(),
    };
    this.u = {
      uAge: { value: 1e6 },
      uRing: { value: c.intro.ring },
      uPop: { value: c.intro.pop },
      uWind: { value: 0 },
      uFlutter: { value: c.tree.flutter },
      uFogNear: { value: 1e6 },
      uFogFar: { value: 2e6 },
      uFog: { value: 0 },
      uFogColor: { value: new Color(1, 1, 1) },
      uBack: { value: new Color(c.tree.back.color) },
      uBackMix: { value: c.tree.back.mix },
      uHaze: { value: 0 },
      uHazeCenter: { value: new Vector2() },
      uHazeHalf: { value: new Vector2() },
      uHazeRadius: { value: 0 },
      uHazeFeather: { value: 1 },
      uSpots: { value: Array.from({ length: 5 }, () => new Vector4()) },
      uSpotFeather: { value: 1 },
      uViewH: { value: 1 },
      uEdge: { value: new Vector4(-2, -1, -2, -1) },
      uEdgeAmount: { value: 0 },
    };
    this.wood = new Mesh(new BufferGeometry(), branchMaterial(buildMatcap(c.tree.bark), this.u));
    this.wood.frustumCulled = false;
    this.leafMat = popMaterial(leafMatcap, this.u, 'leaf');
    this.petalMat = popMaterial(pink, this.u, 'petal');
    this.heartMat = popMaterial(green, this.u, 'heart');
    this.tree.add(this.wood);
    if (c.extras) {
      this.chain = new Chain(c.chain.links, 1, buildMatcap(c.chain.ambience));
      this.tree.add(this.chain.mesh, this.chain.pendant);
    }
    this.digitSlots.forEach((slot, i) => (c.extras && i === 4 ? this.nda.scene : this.tree).add(slot)); // (le 5 en mosaïque, avec le NDA)
    stage.projects.add(this.tree);
    this.loadDigits();
  }

  private async loadDigits(): Promise<void> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(
      [1, 2, 3, 4, 5].map(async (n, i) => {
        try {
          const gltf = await loader.loadAsync(`/digits/${n}.glb`);
          // pop : il apparaît avec son fruit et tourne ; le chiffre dedans garde sa mise à l'échelle.
          const pop = new Group();
          pop.add(normalizeDigit(gltf.scene, this.mats.chrome));
          this.digits[i] = pop;
          this.digitSlots[i].add(pop);
        } catch (err) {
          console.error(`Chiffre ${n} indisponible :`, err);
        }
      }),
    );
  }

  resize(vp: Viewport): void {
    this.viewport = vp;
    this.dirty = true;
  }

  // Écran → scène : un point de l'écran (px depuis le centre, y vers le bas), à la profondeur z.
  private at(sx: number, sy: number, z: number): Vector3 {
    const D = this.stage.camera.position.z;
    const k = (D - z) / D;
    return new Vector3(sx * k, -sy * k, z);
  }

  private corner(c: Corner): [number, number] {
    return [c.endsWith('left') ? -1 : 1, c.startsWith('top') ? -1 : 1];
  }

  /**
   * L'arbre dans le repère « maquette » : la ramure, le gros bois maillé, les tubes, les feuilles. Le calcul le plus
   * lourd de la page (une fois par format d'écran) ; layout() ne fait ensuite que le poser à l'échelle.
   */
  private build(key: string, mobile: boolean, hw: number, hh: number, sx: number, sy: number, bottom: number, screenCenters: Vector2[], screenPivots: Vector2[], screenR: number, zoom: Zoom): Built {
    const c = config.projects;
    const t = c.tree;
    const t0 = performance.now();
    // Zoom (tree.zoom) : l'arbre est calculé tel quel dans son repère, puis agrandi à l'écran. Les fruits, le texte et le
    // dock, eux, sont à leur place à l'écran (et à leur taille) : on les ramène dans le repère de l'arbre.
    const { Z, ox, oy } = zoom;
    const toTree = (v: Vector2) => new Vector2((v.x - ox) / Z, (v.y - oy) / Z);
    const centers = screenCenters.map(toTree);
    const pivots = screenPivots.map(toTree);
    const R = screenR / Z;
    const fz = c.fruit.z / Z;
    const ds = c.fruit.digit / Z;

    // Rien devant un fruit, sa queue, son chiffre (ni sa particularité, si elle est là).
    const zones: Zone[] = [];
    c.fruits.forEach((f, i) => {
      const { x, y } = centers[i];
      zones.push({ x, y, rx: R + 12, ry: R * c.fruit.apple.squash + 12, z: fz - R * 1.6 });
      const stemTop = pivots[i].y;
      const fruitTop = y - R * 0.6;
      zones.push({ x, y: (stemTop + fruitTop) / 2, rx: 12, ry: (fruitTop - stemTop) / 2 + 8, z: fz - 24 });
      if (c.extras && f.id === 'formula-one') zones.push({ x, y: y + 4, rx: (c.track.radius * 1.09 + c.track.width / 2) * R + 10, ry: R * 0.95, z: fz - R * 1.8 });
      if (c.extras && f.id === 'longtemps') {
        const len = c.chain.length * R * 2;
        zones.push({ x, y: y + R * 0.9 + len / 2, rx: 18, ry: len / 2 + 14, z: fz - 40 });
      }
      const dc = this.corner((mobile && f.mobileDigit) || f.digit);
      zones.push({ x: x + dc[0] * (R + ds * 0.55), y: y + dc[1] * R * 0.78, rx: ds * 0.8, ry: ds * 0.8, z: fz - 24 });
    });

    // Le texte et le pied du tronc restent dégagés ; la silhouette du croquis (resserrée sur mobile).
    const [cw, ch] = mobile ? t.mobileClear : t.clear;
    const rc = 36;
    const textDist = (x: number, y: number) => {
      const qx = Math.abs(x * Z + ox) - (cw - rc);
      const qy = Math.abs(y * Z + oy) - (ch - rc);
      return (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc) / Z;
    };
    const tr = mobile ? t.mobileTrunk : t.trunk;
    const open = (x: number, y: number, pad: number) =>
      y > tr.fork + tr.open[0] - pad && Math.abs(x - tr.x) < tr.open[1] + pad + Math.max(0, y - tr.fork - tr.open[0]) * tr.open[2];
    const sr = Math.sqrt(sx * sy);
    const top = -hh + t.top;
    // Sur ordinateur, le dock (horloge + music player, en bas à droite : de 87,5 % de l'écran sur 120 px, jusqu'à
    // 43 px du bas) reste dégagé.
    const dock = mobile ? null : [0.75 * hw, hh - 111.5, 0.75 * hw + 120, hh - 43];
    const inside = (x: number, y: number) => {
      if (y < top + 8) return -1;
      let d = -Infinity;
      for (const [cx, cy, r] of CROWN) d = Math.max(d, r * sr - Math.hypot(x - cx * sx, y - cy * sy));
      if (dock) {
        const xs = x * Z + ox;
        const ys = y * Z + oy;
        d = Math.min(d, (Math.hypot(Math.max(dock[0] - xs, 0, xs - dock[2]), Math.max(dock[1] - ys, 0, ys - dock[3])) - t.dock) / Z);
      }
      return d;
    };
    const env: Env = {
      inside,
      crown: (x, y, margin) => inside(x, y) > margin,
      open,
      textDist,
      zones,
      center: new Vector2(0, mobile ? -20 : -40),
      view: { hw, hh },
      top,
      leaf: mobile ? t.leaves.mobileSize : t.leaves.size,
    };
    const plan: Plan = {
      trunk: { x: tr.x, fork: tr.fork, bottom, z: tr.z, r: tr.r },
      grow: mobile ? t.mobileGrow : { ...t.grow, points: Math.round(t.grow.points * sx * sy) }, // (autant de points au px²)
      wood: t.wood,
      roots: mobile ? t.mobileRoots : t.roots,
      fruits: pivots.map((pivot) => ({ pivot, z: fz })),
    };
    const grown = growTree(env, plan, random(t.seed));
    const t1 = performance.now();
    // (bois maillé jusqu'au bas de l'écran seulement ; voxels plus fins quand on zoome)
    const wood = meshWood(grown.segs, (mobile ? t.wood.mobileVoxel : t.wood.voxel) / Math.pow(Z, 0.25), (hh - oy) / Z + 12);
    if (import.meta.env.DEV) {
      console.debug(
        `[projects] ramure ${Math.round(t1 - t0)} ms, bois ${Math.round(performance.now() - t1)} ms : ${grown.segs.length} segments, ` +
          `${wood.index.length / 3} triangles ; ${grown.tubes.length} tubes, ${grown.leaves.length} feuilles, ${grown.blooms.length} fleurs`,
      );
    }
    return { key, wood, tubes: grown.tubes, leaves: grown.leaves, blooms: grown.blooms, base: grown.base };
  }

  private layout(): void {
    const { width: W, height: H, unit: u, mobile } = this.viewport;
    const c = config.projects;
    const t = c.tree;
    const D = this.stage.camera.position.z;
    const k = (z: number) => (D - z) / D;
    const hw = W / 2 / u;
    const hh = H / 2 / u;
    // Zoom : le point fy de l'arbre (px sous le centre) tombe en bas de l'écran ; l'arbre agrandi Z fois.
    const Z = mobile ? t.mobileZoom.zoom : t.zoom.zoom;
    const zoom: Zoom = { Z, ox: 0, oy: hh - (mobile ? t.mobileZoom.bottom : t.zoom.bottom) * Z };
    // Repère « maquette » de l'arbre → scène : à sa place à l'écran malgré la perspective, et à la bonne taille.
    const toWorld = (p: Vector3) => this.at((p.x * Z + zoom.ox) * u, (p.y * Z + zoom.oy) * u, p.z * Z * u);
    const scaleAt = (z: number) => u * Z * k(z * Z * u);

    // Où pend chaque fruit (haut de sa queue).
    const sizeRef = mobile ? c.fruit.mobileSize : c.fruit.size;
    const R = sizeRef / 2;
    const ap = c.fruit.apple;
    const dropRef = (appleRadius(0, 0, ap) * ap.squash * 0.5 + c.fruit.stem) * sizeRef;
    const centers = c.fruits.map((f) => new Vector2(...(mobile ? f.mobile : f.pos)));
    const pivots = centers.map((p) => new Vector2(p.x, p.y - dropRef));

    // L'arbre, calculé une fois par format : sur ordinateur, la silhouette s'étire sur un écran plus haut que celui de
    // référence (au plus tree.stretch, par pas de 2,5 %) ; sur mobile, elle est réduite.
    const step = (v: number) => Math.round(Math.min(t.stretch, Math.max(1, v)) * 40) / 40;
    const sx = mobile ? t.mobileScale : 1; // (pas d'étirement en largeur : « un peu trop horizontal »)
    const sy = mobile ? t.mobileScale * 1.15 : step(hh / REF.hh);
    const bottom = mobile ? Math.round(hh + 60) : Math.max(560, Math.ceil((hh + 70) / 40) * 40);
    const key = `${mobile ? 'm' : 'd'}:${bottom}:${mobile ? Math.round(hh) : 0}:${sx}:${sy}:${sizeRef}:${Z}:${Math.round(zoom.oy)}`;
    if (this.built?.key !== key) this.built = this.build(key, mobile, hw, hh, sx, sy, bottom, centers, pivots, R, zoom);
    const b = this.built;

    this.wood.geometry.dispose();
    const woodGeo = woodGeometry(zoomWood(b.wood, zoom), u, D);
    const tubeGeo = branchGeometry(b.tubes, toWorld, scaleAt);
    this.wood.geometry = mergeGeometries([woodGeo, tubeGeo]) ?? woodGeo;
    if (this.wood.geometry !== woodGeo) woodGeo.dispose();
    tubeGeo.dispose();
    this.buildLeaves(b.leaves, toWorld, scaleAt, random(7));
    this.buildBlooms(b.blooms, toWorld, scaleAt);
    this.u.uFogNear.value = D + t.fog.near * Z * u;
    this.u.uFogFar.value = D + t.fog.far * Z * u;
    this.u.uFog.value = t.fog.amount;
    // Brume derrière le texte, en px du canvas (gl_FragCoord : pixels réels, depuis le bas à gauche).
    const [cw, ch] = mobile ? t.mobileClear : t.clear;
    const dpr = this.stage.renderer.getPixelRatio();
    this.u.uHaze.value = t.haze.amount;
    this.u.uHazeCenter.value.set((W / 2) * dpr, (H / 2) * dpr);
    this.u.uHazeHalf.value.set(cw * u * dpr, ch * u * dpr);
    this.u.uHazeRadius.value = 36 * u * dpr;
    this.u.uHazeFeather.value = (mobile ? t.haze.mobileFeather : t.haze.feather) * u * dpr;
    this.u.uSpotFeather.value = t.digitHaze.feather * u * dpr;
    // Brume des bords : l'arbre zoomé passe sous le header (et sous l'horloge et le music player sur mobile), qui
    // restent lisibles au-dessus (projects.css).
    const e = t.edge;
    const bottomMist = mobile ? e.mobileBottom : null;
    this.u.uViewH.value = H * dpr;
    this.u.uEdgeAmount.value = e.amount;
    this.u.uEdge.value.set(
      e.top[0] * u * dpr,
      e.top[1] * u * dpr,
      bottomMist ? bottomMist[0] * u * dpr : -2,
      bottomMist ? bottomMist[1] * u * dpr : -1,
    );
    this.base.copy(toWorld(b.base)).setZ(0);

    // Fruits : à leurs places, au bout de leur pédoncule, à la bonne taille malgré la perspective.
    for (const f of this.fruits) f.dispose();
    this.fruits = [];
    c.fruits.forEach((spec, i) => {
      const fx = centers[i].x * u;
      const fy = centers[i].y * u;
      const z = c.fruit.z * u;
      const fruit = new Fruit(i, sizeRef * u * k(z), this.mats, spec.id);
      fruit.pivot.position.copy(this.at(fx, fy, z)).add(new Vector3(0, fruit.drop, 0));
      (c.extras && i === 4 ? this.nda.scene : this.tree).add(fruit.pivot);
      this.fruits.push(fruit);

      // Le chiffre, à côté (au coin indiqué), un peu en avant.
      const dc = this.corner((mobile && spec.mobileDigit) || spec.digit);
      const ds = c.fruit.digit * u;
      const slot = this.digitSlots[i];
      slot.position.copy(this.at(fx + dc[0] * (R * u + ds * 0.55), fy + dc[1] * (R * u * 0.78), z + 4 * u));
      const spot = this.u.uSpots.value[i];
      spot.x = (W / 2 + fx + dc[0] * (R * u + ds * 0.55)) * dpr;
      spot.y = (H / 2 - fy - dc[1] * (R * u * 0.78)) * dpr;
      spot.z = t.digitHaze.radius * ds * dpr;
      slot.scale.setScalar(ds * k(z));
      if (c.extras && i === 4) this.layoutNda(fruit, fx, fy, z, R * u, dc, ds);
    });

    // Chaînette de Longtemps (particularité en attente) : longueur réglable.
    const lt = this.fruits[2];
    if (this.chain && lt) {
      this.chain.seg = (c.chain.length * sizeRef * u) / c.chain.links;
      this.tree.updateMatrixWorld(true);
      this.chain.reset(this.tree.worldToLocal(lt.bottom(this.v.set(0, 0, 0))));
    }
  }

  // Feuilles : une géométrie, instanciée ; chacune à sa place, sa taille, sa teinte (un peu plus chaude ou froide).
  private buildLeaves(leaves: Leaf[], toWorld: (p: Vector3) => Vector3, scaleAt: (z: number) => number, rand: () => number): void {
    if (this.leafMesh) {
      this.leafMesh.removeFromParent();
      this.leafMesh.geometry.dispose();
    }
    const geo = leafBlade();
    const n = leaves.length;
    const pop = new Float32Array(Math.max(1, n) * 2);
    const mesh = new InstancedMesh(geo, this.leafMat, Math.max(1, n));
    const d = new Vector3();
    const f = new Vector3();
    const x = new Vector3();
    const s = new Vector3();
    const col = new Color();
    const tones = [new Color(1.06, 1, 0.8), new Color(1, 1, 1), new Color(0.84, 0.96, 1.04)];
    leaves.forEach((l, i) => {
      d.set(l.dir.x, -l.dir.y, l.dir.z).normalize();
      f.set(l.face.x, -l.face.y, l.face.z);
      x.crossVectors(d, f).normalize();
      f.crossVectors(x, d).normalize();
      this.m.makeBasis(x, d, f).scale(s.setScalar(l.size * scaleAt(l.p.z))).setPosition(toWorld(l.p));
      mesh.setMatrixAt(i, this.m);
      const tone = tones[Math.floor(rand() * 3)];
      const v = l.shade * lerp(0.92, 1.06, rand());
      mesh.setColorAt(i, col.setRGB(tone.r * v, tone.g * v, tone.b * v));
      pop[i * 2] = l.birth;
      pop[i * 2 + 1] = rand();
    });
    geo.setAttribute('aPop', new InstancedBufferAttribute(pop, 2));
    mesh.count = n;
    mesh.frustumCulled = false;
    this.tree.add(mesh);
    this.leafMesh = mesh;
  }

  // Fleurs roses au bout de certains rameaux : les pétales des plantes du footer et un cœur vert, instanciés.
  private buildBlooms(blooms: Bloom[], toWorld: (p: Vector3) => Vector3, scaleAt: (z: number) => number): void {
    for (const mesh of [this.petals, this.hearts]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    const per = FLOWER_RINGS.reduce((s, r) => s + r[0], 0);
    const nb = Math.max(1, blooms.length);
    const petals = new InstancedMesh(petalGeometry(), this.petalMat, nb * per);
    const hearts = new InstancedMesh(new IcosahedronGeometry(1, 2), this.heartMat, nb);
    const pPop = new Float32Array(nb * per * 2);
    const hPop = new Float32Array(nb * 2);
    const u1 = new Vector3();
    const u2 = new Vector3();
    const spoke = new Vector3();
    const pd = new Vector3();
    const z = new Vector3();
    const x = new Vector3();
    const s = new Vector3();
    const q = new Quaternion();
    blooms.forEach((f, n) => {
      const center = toWorld(f.p);
      const axis = new Vector3(f.axis.x, -f.axis.y, f.axis.z).normalize();
      const size = f.size * scaleAt(f.p.z);
      basis(axis, u1, u2);
      let j = 0;
      for (const [count, deg, length, offset] of FLOWER_RINGS) {
        const open = deg[1] * DEG;
        for (let i = 0; i < count; i++) {
          const ang = ((i + offset) / count) * TAU + n * 1.3;
          spoke.copy(u1).multiplyScalar(Math.cos(ang)).addScaledVector(u2, Math.sin(ang));
          pd.copy(axis).multiplyScalar(Math.cos(open)).addScaledVector(spoke, Math.sin(open));
          z.copy(axis).addScaledVector(pd, -axis.dot(pd));
          if (z.lengthSq() < 1e-8) z.copy(spoke).negate();
          z.normalize();
          x.crossVectors(pd, z).normalize();
          this.m.makeBasis(x, pd, z).scale(s.setScalar(size * length)).setPosition(center);
          petals.setMatrixAt(n * per + j, this.m);
          pPop[(n * per + j) * 2] = f.birth + 0.03 * j;
          j++;
        }
      }
      this.m.compose(center, q.identity(), s.setScalar(size * 0.13));
      hearts.setMatrixAt(n, this.m);
      hPop[n * 2] = f.birth;
    });
    petals.geometry.setAttribute('aPop', new InstancedBufferAttribute(pPop, 2));
    hearts.geometry.setAttribute('aPop', new InstancedBufferAttribute(hPop, 2));
    petals.count = blooms.length * per;
    hearts.count = blooms.length;
    for (const mesh of [petals, hearts]) {
      mesh.frustumCulled = false;
      this.tree.add(mesh);
    }
    this.petals = petals;
    this.hearts = hearts;
  }

  // NDA : la caméra de sa scène cadre le fruit (et son chiffre) ; le carré de l'arbre montre la cible, en mosaïque.
  private layoutNda(fruit: Fruit, sx: number, sy: number, z: number, R: number, dc: [number, number], ds: number): void {
    const c = config.projects.nda;
    const area = c.area * R * 2; // côté du carré à l'écran (px)
    // Le cadre se décale un peu vers le chiffre.
    const cx = sx + dc[0] * ds * 0.35;
    const cy = sy - R * 0.15 + dc[1] * ds * 0.25;
    const center = this.at(cx, cy, z);
    const D = this.stage.camera.position.z;
    const half = (area / 2) * ((D - z) / D);
    const cam = this.nda.camera;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 4000 });
    cam.position.set(center.x, center.y, z + 1500);
    cam.updateProjectionMatrix();
    if (!this.nda.target) {
      const t = new WebGLRenderTarget(c.mosaic, c.mosaic, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true });
      this.nda.target = t;
      this.nda.quad = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: t.texture, transparent: true, depthWrite: false }));
      this.tree.add(this.nda.quad);
    }
    this.nda.quad!.position.copy(center);
    this.nda.quad!.scale.set(half * 2, half * 2, 1);
    // Le halo du NDA reste dans l'arbre (flou, pas en mosaïque).
    fruit.halo.removeFromParent();
    fruit.halo.position.copy(this.at(sx, sy, z - fruit.R * 0.85));
    this.tree.add(fruit.halo);
  }

  update(time: number, delta: number): void {
    if (page !== 'projects') return;
    if (this.dirty) {
      this.dirty = false;
      this.layout();
      projectsState.treeReady = true; // l'arrivée peut partir (src/projects/state.ts)
    }
    const c = config.projects;
    const reduced = this.reduced.matches;
    const opened = projectsState.openedAt;
    const age = reduced ? 1e6 : opened < 0 ? 0 : (performance.now() - opened) / 1000;
    const stepped = steppedFrame();

    // Arrivée (dans les shaders : branches, feuilles, fleurs) ; frémissement des feuilles (on twos).
    this.u.uAge.value = age;
    this.u.uFlutter.value = reduced ? 0 : c.tree.flutter;
    if (stepped) this.u.uWind.value = time;

    // Balancement de l'arbre autour du pied du tronc (on twos).
    if (stepped || reduced) {
      const a = reduced ? 0 : c.tree.sway.deg * DEG * Math.sin((time / c.tree.sway.period) * TAU);
      this.tree.rotation.z = a;
      this.v.copy(this.base).applyAxisAngle(new Vector3(0, 0, 1), a);
      this.tree.position.copy(this.base).sub(this.v);
    }

    // Fruits : ils poussent (en décalé), brillent au survol, se balancent.
    const [f0, f1] = c.intro.fruits;
    this.fruits.forEach((fruit, i) => {
      const g = easeOutBack(clamp01((age - (f0 + i * 0.1)) / Math.max(0.1, f1 - f0 - 0.4)));
      fruit.hang.scale.setScalar(Math.max(0.001, g));
      const target = projectsState.hovered === i ? 1 : 0;
      fruit.glow += (target - fruit.glow) * (1 - Math.exp(-c.hover.ease * delta));
      fruit.update(time, delta, g > 0.9 ? age : -1, stepped, reduced);
      // Chiffre : il apparaît avec son fruit et tourne façon PS3 (on twos) ; sa brume apparaît avec lui.
      this.u.uSpots.value[i].w = c.tree.digitHaze.amount * clamp01(g);
      const slot = this.digitSlots[i];
      const digit = this.digits[i];
      if (digit) {
        digit.visible = g > 0.01;
        const ds = c.fruit.digit * this.viewport.unit;
        digit.scale.setScalar(Math.max(0.001, g));
        if (!reduced && stepped) {
          digit.rotation.y = (time / config.works.digitSpinPeriod) * TAU;
          digit.rotation.x = Math.sin(time * 0.9) * 0.18;
          digit.position.y = (Math.sin(time * 1.7 + i) * config.works.digitBob * ds) / Math.max(1e-3, slot.scale.y);
        }
      }
    });

    // Chaînette de Longtemps : elle pend sous le fruit et suit avec un peu de retard.
    const lt = this.fruits[2];
    if (this.chain && lt) {
      this.tree.updateMatrixWorld(true);
      const anchor = this.tree.worldToLocal(lt.bottom(this.v.set(0, 0, 0)));
      const visible = lt.hang.scale.x > 0.9;
      this.chain.mesh.visible = visible;
      this.chain.pendant.visible = visible;
      if (reduced) this.chain.reset(anchor);
      const size = (this.viewport.mobile ? c.fruit.mobileSize : c.fruit.size) * this.viewport.unit;
      this.chain.update(anchor, delta, 2600 * this.viewport.unit, c.chain.pendant * size);
    }

    // NDA : sa scène rendue dans la cible minuscule (la mosaïque), juste avant l'image.
    if (this.nda.target) {
      const r = this.stage.renderer;
      const prev = r.getRenderTarget();
      r.setRenderTarget(this.nda.target);
      r.clear();
      r.render(this.nda.scene, this.nda.camera);
      r.setRenderTarget(prev);
    }
  }
}
