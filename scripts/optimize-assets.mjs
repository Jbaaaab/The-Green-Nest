// Génère les versions optimisées de assets-src/ dans public/.
// Les originaux ne sont jamais modifiés. Lancer avec : npm run assets

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplify, unweld, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const src = (p) => path.join(root, 'assets-src', p);
const out = (p) => path.join(root, 'public', p);

// [source, destination, options]. simplify : part de sommets gardés (version allégée, pour les modèles affichés en masse).
const MODELS = [
  ['models/bague.glb', 'models/bague.glb'],
  ['models/daruma.glb', 'models/daruma-lite.glb', { simplify: 0.3 }], // montagne de daruma du footer (des centaines, petits)
  ['models/instagram.glb', 'models/instagram.glb'],
  ...['click', 'great', 'iluvyou', 'iwannahire', 'super', 'wow'].map((n) => [
    `cursors/glb/${n}.glb`,
    `cursors/${n}.glb`,
  ]),
  // Chiffres entourés de la rangée des projets (le numéro courant tourne en 3D).
  ...['1', '2', '3', '4', '5', '6', '7', '8'].map((n) => [`digit/${n}.glb`, `digits/${n}.glb`]),
];

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} Ko`;

// Au-delà de cet angle entre deux faces voisines, l'arête reste vive ; en dessous, elle est lissée.
const CREASE_DEG = 35;

/**
 * Recalcule des normales propres (équivalent Blender : Weighted Normal + Auto Smooth).
 *
 * Pourquoi : les GLB issus de SVG extrudés sont exportés en Shade Smooth partout. Les grandes faces
 * plates, découpées en longs triangles, héritent des normales penchées des bords, et le métal poli
 * montre des stries en diagonale. Ici :
 * - deux faces ne partagent leur normale que si leur angle est < CREASE_DEG (arêtes vives conservées) ;
 * - les normales sont pondérées par l'aire des faces : les grandes faces plates restent parfaitement plates.
 * À appliquer sur une géométrie non indexée (unweld) ; weld() refusionne ensuite les sommets identiques.
 */
function creasedNormals(creaseDeg) {
  const cosCrease = Math.cos((creaseDeg * Math.PI) / 180);
  return (doc) => {
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        const count = pos.getCount();
        const p = new Float32Array(count * 3);
        const tmp = [];
        for (let i = 0; i < count; i++) p.set(pos.getElement(i, tmp), i * 3);

        // Normale et aire de chaque face.
        const faces = count / 3;
        const fn = new Float32Array(faces * 3);
        const fa = new Float32Array(faces);
        for (let f = 0; f < faces; f++) {
          const o = f * 9;
          const ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2];
          const vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const len = Math.hypot(nx, ny, nz);
          fa[f] = len / 2;
          fn.set(len ? [nx / len, ny / len, nz / len] : [0, 0, 1], f * 3);
        }

        // Coins regroupés par position (tolérance relative à la taille de l'objet).
        const min = pos.getMin([]);
        const max = pos.getMax([]);
        const eps = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * 1e-5 || 1e-9;
        const key = (i) => `${Math.round(p[i * 3] / eps)},${Math.round(p[i * 3 + 1] / eps)},${Math.round(p[i * 3 + 2] / eps)}`;
        const keys = new Array(count);
        const byPos = new Map();
        for (let i = 0; i < count; i++) {
          const k = (keys[i] = key(i));
          if (!byPos.has(k)) byPos.set(k, []);
          byPos.get(k).push((i / 3) | 0);
        }

        // Normale de chaque coin : somme pondérée par l'aire des faces voisines « assez parallèles ».
        const n = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const f = (i / 3) | 0;
          let x = 0, y = 0, z = 0;
          for (const g of byPos.get(keys[i])) {
            const dot = fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2];
            if (dot < cosCrease) continue;
            x += fn[g * 3] * fa[g];
            y += fn[g * 3 + 1] * fa[g];
            z += fn[g * 3 + 2] * fa[g];
          }
          const len = Math.hypot(x, y, z);
          n.set(len ? [x / len, y / len, z / len] : fn.subarray(f * 3, f * 3 + 3), i * 3);
        }

        const normal = doc.createAccessor().setType('VEC3').setArray(n).setBuffer(pos.getBuffer());
        prim.setAttribute('NORMAL', normal);
      }
    }
  };
}

async function optimizeModels() {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

  for (const [from, to, options = {}] of MODELS) {
    const doc = await io.read(src(from));
    if (options.simplify) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: options.simplify, error: 0.01 }));
    await doc.transform(
      dedup(),
      prune(),
      unweld(),
      creasedNormals(CREASE_DEG),
      weld(),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );
    await mkdir(path.dirname(out(to)), { recursive: true });
    await io.write(out(to), doc);
    const [a, b] = await Promise.all([stat(src(from)), stat(out(to))]);
    const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0);
    console.log(`${to.padEnd(28)} ${kb(a.size).padStart(7)} → ${kb(b.size).padStart(7)}, ${Math.round(tris)} triangles`);
  }
}

// Vignettes des projets pour les apparitions de la landing : 240 px de large (2x pour ~120 px affichés), WebP.
// Un manifeste (fichiers + ratio) est écrit à côté, lu par src/ui/workTrail.ts.
const THUMBS = {
  from: 'work/music-culture',
  to: 'work/thumbs',
  width: 240,
  // Doublons à ne pas afficher deux fois (même fichier que halsey.jpg).
  skip: ['v1-low.jpg'],
};

async function optimizeThumbs() {
  const files = (await readdir(src(THUMBS.from)))
    .filter((f) => /\.(png|jpe?g)$/i.test(f) && !THUMBS.skip.includes(f))
    .sort();
  await mkdir(out(THUMBS.to), { recursive: true });

  const manifest = [];
  let before = 0;
  let after = 0;
  for (const f of files) {
    const name = f.replace(/\.[^.]+$/, '.webp');
    const input = src(`${THUMBS.from}/${f}`);
    const output = out(`${THUMBS.to}/${name}`);
    const info = await sharp(input).resize({ width: THUMBS.width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(output);
    manifest.push({ src: `/${THUMBS.to}/${name}`, ratio: +(info.width / info.height).toFixed(4) });
    before += (await stat(input)).size;
    after += info.size;
  }
  await writeFile(out(`${THUMBS.to}/manifest.json`), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`${files.length} vignettes ${THUMBS.from}`.padEnd(28), `${kb(before).padStart(7)} → ${kb(after).padStart(7)}`);
}

// Versions web de toutes les images sources lourdes (originaux jusqu'à 50 Mo) : WebP qualité 82,
// 2000 px max sur le grand côté (1080 pour les posts Instagram, leur taille d'origine). Pas de perte
// visible en plein écran. Mêmes noms et sous-dossiers que les sources, dans public/.
const GALLERIES = [
  { from: 'work/music-culture', to: 'work/music-culture', max: 2000 },
  { from: 'work/magazine', to: 'work/magazine', max: 2000 },
  { from: 'work/social-media', to: 'work/social-media', max: 1080 },
];

async function optimizeGalleries() {
  for (const g of GALLERIES) {
    const files = (await readdir(src(g.from), { recursive: true })).filter((f) => /\.(png|jpe?g|jfif|webp)$/i.test(f)).sort();
    let before = 0;
    let after = 0;
    for (const f of files) {
      const input = src(path.join(g.from, f));
      const output = out(path.join(g.to, f.replace(/\.[^.]+$/, '.webp')));
      await mkdir(path.dirname(output), { recursive: true });
      if (!(await newer(output, input))) {
        await sharp(input).resize({ width: g.max, height: g.max, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toFile(output);
      }
      before += (await stat(input)).size;
      after += (await stat(output)).size;
    }
    console.log(`${g.to}`.padEnd(28), `${files.length} images, ${kb(before).padStart(9)} → ${kb(after).padStart(8)}`);
  }
}

// Médias des pages projets. Vidéos en MP4 H.264 sans son (lecture auto, muette), image d'attente WebP.
// Nécessite ffmpeg dans le PATH. Écrit src/works/media.generated.json, importé par src/works/projects.ts.
const PROJECTS = {
  takeCare: {
    from: 'work/take-care-beauty',
    to: 'work/take-care',
    main: 'case-take-care.mov', // grand rectangle central
    mainWidth: 720, // ~2x les 371 px affichés
    sideWidth: 480, // ~2x les 237 px affichés
    // Les 14 carrés autour, dans l'ordre de lecture de la maquette (ligne par ligne).
    side: [
      'airdrop.png', '02.mp4', '05-1.png', 'tickets-v2.mp4', 'mess.png',
      'kuromi.mp4', '3-1-1.png', 'take-care-saint-valentin-v2.mp4', 'dsc3276-1.png',
      'stop-mo-trousse.mp4', 'kuromi-1.png', 'whatsinmybag.mp4', 'take-care-de-paques.mp4', 'corporate-guuuurl-v2.mp4',
    ],
  },
  formulaOne: {
    from: 'work/formula one/anims',
    to: 'work/formula-one',
    main: 'CASE F1.mov', // le case, dans le grand cadre (1320 px affichés)
    mainWidth: 1600,
    mainCrf: 27, // 18 s en 1600 px : un poil plus compressé pour rester léger
    side: [],
  },
  longtemps: {
    from: 'work/longtemps',
    to: 'work/longtemps',
    main: 'precase-longtemps.mov', // le précase (6 s, en boucle), dans le grand cadre ; remplace le diaporama
    mainWidth: 1600,
    side: [],
  },
  videotape: {
    from: 'work/videos', // source locale seulement (.gitignore)
    to: 'work/videotape',
    main: 'VIDEO CASE.mov', // le case des vidéos (31 s), dans le grand cadre
    mainWidth: 1600,
    mainCrf: 30, // montage très découpé : plus compressé (8 Mo au lieu de 12 en CRF 27)
    side: [],
  },
};

// Diaporamas : toutes les images d'un dossier, dans l'ordre alphabétique, en WebP. Ajoutés à
// media.generated.json sous { slides: [...] }. (Longtemps en a eu un en attendant sa vidéo.)
const SLIDES = {
  // Cartes du footer (315 px affichées) : 1xp, 2chaewon, 3duo, 4windows (la 1 est devant).
  footer: { from: 'footer-photos', to: 'footer', width: 640 },
};

// Page Social Media : mosaïque de petits carrés (122,5×116,5 px, 1/4 des carrés de Take Care), mélangés,
// et une grande vidéo au centre (le case). Carrés en WebP 2x recadrés, vidéos en MP4 muet.
const SOCIAL = {
  from: 'work/social-media',
  to: 'work/social-media/tiles',
  tile: [246, 234],
  main: 'case social media', // début du nom de la vidéo du grand rectangle central (le case, 1080×1920, 15 s)
  mainName: 'case', // fichiers générés : case.mp4, case.webp
  mainWidth: 720,
  order: 'shuffle', // 'shuffle' : mélangés (demande du DA) ; 'color' : triés par couleur (trop ordonné)
  seed: 7, // graine du mélange : changer ce nombre pour un autre ordre
  rows: 6, // rangées de la mosaïque (tri par couleur : se lit colonne par colonne)
  neutral: 0.13, // tri par couleur : en dessous de cette saturation moyenne, une image est rangée avec les neutres
};

// Page Music & Culture : bande horizontale comme Social Media (src/works/stripView.ts), sans vidéo. La pochette
// de 4000 km (Hakil) en grand d'abord, puis des colonnes de carrés (les assets carrés) et des colonnes
// d'affiches (format A ; les 4:5 y vont aussi, un peu recadrés), selon un rythme. Colonnes toujours pleines :
// 2 carrés par colonne (3 dans la dernière si leur nombre est impair) ; 3 affiches par colonne, et une ou deux
// colonnes de 2 (plus grandes, en tête) pour absorber le reste. Doublons exacts retirés.
const MUSIC_CULTURE = {
  from: 'work/music-culture',
  to: 'work/music-culture/grid',
  hero: 'cover-4000-kilometres-2750.png', // la pochette, en grand, en premier
  first: ['back-cover-4000km.png'], // en tête de leur colonne (le dos de la pochette, juste après elle)
  skip: ['whatsapp-image-2026-07-30-at-08-22-34.jpeg'], // paysage 16:9 (carte titre de Longtemps) : ni carré ni affiche
  pattern: ['square', 'poster', 'poster'], // rythme des colonnes après la pochette (on boucle)
  widths: { hero: 1500, square: 740, poster: 520 }, // WebP 2x des tailles affichées (749, 362, 165-256 px)
};

async function optimizeMusicCulture() {
  const p = MUSIC_CULTURE;
  await mkdir(out(p.to), { recursive: true });
  const seen = new Set();
  const tile = async (f, width) => {
    const name = `${slug(f)}.webp`;
    await imageStill(src(`${p.from}/${f}`), out(`${p.to}/${name}`), width);
    return { image: `/${p.to}/${name}`, color: (await colorOf(out(`${p.to}/${name}`))).color };
  };

  // Tri par format : carrés, affiches (et 4:5) ; les autres sont ignorés.
  const squares = [];
  const posters = [];
  const files = (await readdir(src(p.from))).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
  for (const f of files) {
    const sum = createHash('sha1').update(await readFile(src(`${p.from}/${f}`))).digest('hex');
    if (seen.has(sum) || f === p.hero || p.skip.includes(f)) continue;
    seen.add(sum);
    const { width, height } = await sharp(src(`${p.from}/${f}`)).metadata();
    const r = width / height;
    if (Math.abs(r - 1) < 0.03) squares.push(f);
    else if (r < 0.9) posters.push(f);
    else console.warn(`music-culture : ${f} ignoré (ni carré ni affiche, ${r.toFixed(2)})`);
  }
  const front = (list) => [...p.first.filter((f) => list.includes(f)), ...list.filter((f) => !p.first.includes(f))];

  // Découpe en colonnes pleines.
  const cut = (list, sizes) => {
    const cols = [];
    let i = 0;
    for (const n of sizes) cols.push(list.slice(i, (i += n)));
    return cols;
  };
  const sq = front(squares);
  const sqSizes = new Array(Math.floor(sq.length / 2)).fill(2);
  if (sq.length % 2 && sqSizes.length) sqSizes[sqSizes.length - 1] = 3;
  const po = front(posters);
  const small = (3 - (po.length % 3)) % 3; // colonnes de 2 affiches pour que tout tombe juste
  const poSizes = po.length >= 2 * small ? [...new Array(small).fill(2), ...new Array((po.length - 2 * small) / 3).fill(3)] : [];
  const queues = { square: cut(sq, sqSizes), poster: cut(po, poSizes) };

  // Pochette, puis les colonnes selon le rythme (quand un format est épuisé, l'autre continue).
  const columns = [{ ratio: 1, tiles: [await tile(p.hero, p.widths.hero)] }];
  for (let k = 0; queues.square.length || queues.poster.length; k++) {
    let kind = p.pattern[k % p.pattern.length];
    if (!queues[kind].length) kind = kind === 'square' ? 'poster' : 'square';
    const col = queues[kind].shift();
    const tiles = [];
    for (const f of col) tiles.push(await tile(f, p.widths[kind]));
    columns.push({ ratio: kind === 'square' ? 1 : +Math.SQRT1_2.toFixed(4), tiles });
  }

  let total = 0;
  for (const f of await readdir(out(p.to))) total += (await stat(out(`${p.to}/${f}`))).size;
  const count = columns.reduce((n, c) => n + c.tiles.length, 0);
  console.log(`${p.to}`.padEnd(28), `${count} images en ${columns.length} colonnes, ${kb(total)}`);
  return { columns };
}

// Popup « Brands » (src/ui/brands.ts, un pong) : les logos deviennent des masques (blanc + transparence),
// recadrés au plus juste, 256 px max, teintés en vert ou en rose dans le jeu. « knockout » : les parties
// claires des emblèmes multicolores sont évidées (en aplat, ils feraient une tache). Écrit src/ui/brands.generated.json.
const BRANDS = {
  from: "work/brands i've worked with",
  to: 'brands',
  size: 256,
  lost: 'chae-won-chaewon.png', // pas un logo : l'image de l'écran « YOU LOST » (Chaewon, pistolet en main) → you-lost.webp
  list: [
    { file: '0x0.png', name: 'Showroomprivé' },
    { file: '21MARS_logo_horizontal_noir.svg', name: '21 Mars' },
    { file: '242984.png', name: 'Moët Hennessy' },
    { file: '58f373bca4fa116215a92406.png', name: 'IKEA' }, // le mot noir (la version couleur, 58f373b3…, ferait doublon)
    { file: '5a37f0d5c488ac6062ac2aa4.png', name: 'Lipton', mode: 'knockout' },
    { file: 'HFG.DE_BIG-ad728cf7.png', name: 'HelloFresh' },
    { file: 'Logo_mistigriff_rose.png', name: 'Mistigriff' },
    { file: 'Logoprintemps2022.png', name: 'Printemps' },
    { file: 'Logos20281729.webp', name: 'Feliway' },
    { file: 'Paris_Games_Week_(2025)_Logo.png', name: 'Paris Games Week', mode: 'knockout' },
    { file: 'Playstation_logo_colour_and_wordmark.png', name: 'PlayStation' },
    { file: 'Quick_2023_logo.webp', name: 'Quick', mode: 'knockout' },
    { file: 'TAKE-CARE-LOGO-couleurs-17-2 (1).png', name: 'Take Care' },
    { file: 'bereal-logo-png_seeklogo-484337.png', name: 'BeReal' },
    { file: 'docariv.png', name: 'Docariv' },
    { file: 'home.png', name: 'Home' },
  ],
};

async function optimizeBrands() {
  const p = BRANDS;
  await mkdir(out(p.to), { recursive: true });
  const list = [];
  let total = 0;
  for (const b of p.list) {
    const input = src(`${p.from}/${b.file}`);
    const { data, info } = await sharp(input, { density: 300 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // Masque : blanc, la transparence du logo ; en « knockout », le clair devient transparent aussi.
    for (let i = 0; i < data.length; i += 4) {
      let a = data[i + 3] / 255;
      if (b.mode === 'knockout') {
        const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        a *= Math.min(1, Math.max(0, (0.72 - lum) / 0.3));
      }
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
    const name = `${slug(b.name.normalize('NFD').replace(/[̀-ͯ]/g, ''))}.webp`; // sans accents
    const trimmed = await sharp(data, { raw: info }).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
    const res = await sharp(trimmed.data, { raw: { width: trimmed.info.width, height: trimmed.info.height, channels: 4 } })
      .resize(p.size, p.size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90, alphaQuality: 100 })
      .toFile(out(`${p.to}/${name}`));
    total += res.size;
    // Part encrée du logo (0 → 1) : le jeu s'en sert pour que tous aient le même poids visuel (un mot fin
    // comme Moët Hennessy est agrandi, un aplat plein comme IKEA réduit).
    const { data: px } = await sharp(out(`${p.to}/${name}`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let ink = 0;
    for (let i = 3; i < px.length; i += 4) ink += px[i];
    const coverage = +(ink / 255 / (res.width * res.height)).toFixed(4);
    list.push({ name: b.name, src: `/${p.to}/${name}`, ratio: +(res.width / res.height).toFixed(4), coverage });
  }
  await imageStill(src(`${p.from}/${p.lost}`), out(`${p.to}/you-lost.webp`), 800);
  await writeFile(path.join(root, 'src/ui/brands.generated.json'), JSON.stringify(list, null, 2) + '\n');
  console.log(`${p.to}`.padEnd(28), `${list.length} logos, ${kb(total)}`);
}

// Page Magazines : les magazines en 3D (src/scene/magazines.ts). Pour chacun : couverture, 4e de
// couverture (une page) et doubles pages, dans l'ordre de lecture. Textures WebP (une page ≈ 700 px de large).
// Ordre de lecture : Typeshit d'abord (demande du DA).
const MAGAZINES = [
  {
    id: 'typeshit',
    title: 'TYPESHIT',
    from: 'work/magazine/typeshit',
    cover: 'cover-typeshit.png',
    back: '4couv-typeshit.png',
    // Typeshit, puis ses hors-séries Music et Fashion (sections de ses doubles pages, avec leur propre texte :
    // MAGAZINE_TEXTS dans src/works/projects.ts, qui repère les doubles pages par leur numéro).
    spreads: ['tpeshit-1.png', 'tpeshit-2.png', 'tpeshit-3.png', 'music.png', 'music-2.png', 'music-3.png', 'fashion.png', 'fashion-2.png', 'fashion-3.png'],
  },
  {
    id: 'cpgcqd',
    title: "C'EST PAS GRAS C'EST QUE DU BEURRE",
    from: 'work/magazine/cpgcqd',
    cover: 'couv.png',
    back: '4couv.png',
    spreads: ['4.png', '6.png', '7.png'],
  },
  {
    id: 'dpp',
    title: 'DA PUNK PROPAGANDA',
    from: 'work/magazine/dpp',
    cover: 'f5dcf4d2-b426-4638-ae15-3dadb9e65e35-rw-1920.png',
    back: '9c73d0ae-f674-4664-94e7-618d3534fb78-rw-1920.png',
    spreads: [
      '08af0b14-487c-4a23-8d9f-fcb3a53bd9d5-rw-1920.png',
      '58e5f32c-d836-4c11-b8b1-69b9ea619969-rw-1920.png',
      'c9875d87-8a82-47da-85f5-b825bc047271-rw-1920.png',
    ],
  },
];

async function optimizeMagazines() {
  const list = [];
  let total = 0;
  for (const m of MAGAZINES) {
    const to = `work/magazine/3d/${m.id}`;
    await mkdir(out(to), { recursive: true });
    const image = async (file, name, width) => {
      await imageStill(src(`${m.from}/${file}`), out(`${to}/${name}.webp`), width);
      total += (await stat(out(`${to}/${name}.webp`))).size;
      return `/${to}/${name}.webp`;
    };
    const spreads = [];
    for (const [i, f] of m.spreads.entries()) spreads.push(await image(f, `spread-${i + 1}`, 1400));
    list.push({ id: m.id, title: m.title, cover: await image(m.cover, 'cover', 800), back: await image(m.back, 'back', 800), spreads });
  }
  console.log('work/magazine/3d'.padEnd(28), `${list.length} magazines, ${kb(total)}`);
  return list;
}

// Page About (src/about/aboutView.ts) : au survol d'une étape de la frise, son minicase remplace la photo de
// devant de la pile (carte de 315×442 px). Recadrés au centre au format de la carte, 2x (630 px de large, sans
// agrandir : les minicases font 600×1000), MP4 muet + image d'attente WebP (la 1re image). Ajouté à
// media.generated.json sous { about: { <étape>: { video, poster } | { image } } }.
const ABOUT = {
  to: 'about',
  card: [315, 442],
  width: 630,
  crf: 28,
  cases: {
    rouen: 'about/DIOCESE.png',
    cambodia: 'about/mini case cambodia.mov',
    freelanceStudying: 'about/MINICASE FREELANCE WHILE STUDYING.mov',
    blackDuck: 'about/minicase black duck.mov',
    gust: 'about/MINICASE GUST.mov',
    jenesis: 'about/minicase jenesis.mov',
    idk: 'about/minicase after.mov',
    hours: 'work/longtemps/precase-longtemps.mov', // le projet 1092 heures : Longtemps (le précase)
    freelanceEra: { from: 'work/videos/VIDEO CASE.mov', crf: 30 }, // le showreel recadré (source locale seulement)
  },
};

// Page Projects (src/projects/projectsView.ts) : au survol d'un fruit, une miniature horizontale (16:9, 240×135 px ;
// demande du DA : « plus grosses et horizontales ») montre la vidéo de son case, muette. Versions réduites (2x :
// 480 px), recadrées en 16:9 (Take Care, vertical : sa bande du milieu). Ajouté à media.generated.json sous
// { projects: { <case>: { video, poster } } }.
const CARDS = {
  to: 'projects',
  card: [16, 9],
  width: 480,
  crf: 30,
  cases: {
    formulaOne: 'work/formula one/anims/CASE F1.mov',
    longtemps: 'work/longtemps/precase-longtemps.mov',
    takeCare: 'work/take-care-beauty/case-take-care.mov',
    btso: 'work/btso/thumbnail.png', // l'image que le DA a déposée dans cases/BTSO (copiée ici)
  },
};

// Pages case (FORMULA ONE, LONGTEMPS ; brief des cases) : tout ce qui part en ligne passe par ici, rien n'est servi tel
// quel ; les originaux restent dans assets-src/. Genre de chaque visuel (CASE_KINDS) :
// - photo : photos et rendus, WebP qualité 82 ;
// - screen : grands écrans d'habillage TV (photos et petit texte), WebP qualité 90 : texte net, sans différence à l'œil
//   avec l'original, 4 à 5 fois plus léger que le quasi sans perte ;
// - graphic : croquis, plans, habillages et captures avec du texte, WebP quasi sans perte (traits nets), transparence gardée.
// Toujours à 2x leur largeur d'affichage maximale (display, px de maquette), jamais agrandis ; sans display, à la taille
// de l'export (les habillages F1 sont exportés pour un écran 1920 : environ 2x leur affichage).
// Vidéos (.webm compris) : MP4 H.264 muet, 1600 px de large au plus, à leur cadence (16 images/s pour les animations F1),
// recadrées sur l'élément utile (crop : x, y, largeur, hauteur en px de la source, mesurés sur toutes les images de
// l'animation, plus 24 px de marge ; un élément qui entre par un bord de l'écran entre par le bord de sa fenêtre), et une
// image d'attente WebP prise à l'instant poster (s) où l'élément est en place (la toute 1re image est noire).
// Écrit src/cases/media.generated.json, avec la taille de chaque visuel (la page réserve sa place avant le chargement).
const CASE_KINDS = {
  photo: { quality: 82, effort: 5 },
  screen: { quality: 90, smartSubsample: true, effort: 5 },
  graphic: { nearLossless: true, quality: 60, effort: 6 },
};
const CASES = {
  formulaOne: {
    from: 'work/formula one',
    to: 'work/formula-one/case',
    // genre par défaut des images de chaque dossier (typeface/ : le spécimen typo, rendu par scripts/f1-typeface.html)
    folders: { assets: 'graphic', mockup: 'photo', typeface: 'graphic' },
    // Tailles d'affichage du draft du DA (F1.png), sur la grille de la page : 8 colonnes de 143,125 px (gouttière 25)
    // dans le grand cadre (1320) ; colonne du récit = colonnes 2 à 7 (983,75).
    kinds: {
      'assets/CLASSEMENT 02.png': ['screen', 648], // classements des qualifs et des essais : 4 colonnes chacun
      'assets/CLASSEMENT 03.png': ['screen', 648],
      'assets/STARTING 02.png': ['screen', 480], // grille de départ : 3 colonnes, à côté de son animation
      'assets/FRAME F1 NETFLIX.png': ['photo', 383], // les trois affiches (GP Explorer, la série Netflix, le film)
      'assets/FRAME FILM F1.png': ['photo', 383],
      'assets/FRAME GP.png': ['photo', 383],
      'mockup/MOCKUP 1.png': ['photo', 984], // le grand mockup : colonne du récit
      'mockup/MOCKUP 2.jpeg': ['photo', 405], // colonne de gauche de la mosaïque (4 petits)
      'mockup/MOCKUP 4.jpeg': ['photo', 405],
      'mockup/MOCKUP 6.jpeg': ['photo', 405],
      'mockup/MOCKUP 8.jpeg': ['photo', 405],
      'mockup/MOCKUP 3.jpeg': ['photo', 555], // colonne de droite (3 grands)
      'mockup/MOCKUP 5.jpeg': ['photo', 555],
      'mockup/MOCKUP 7.jpeg': ['photo', 555],
      'typeface/TYPEFACE.png': ['graphic', 984],
    },
    // Écartés, pas mis en ligne : absents du draft du DA. Les fichiers où il reste STARDING GRID (grille de départ,
    // fiche pilote) sont dans le draft : gardés en attendant leur version corrigée.
    skip: {
      'assets/FICHE PILOT.png': 'pas dans le draft',
      'assets/CLASSEMENT 01.png': 'pas dans le draft (le classement de la course est l’animation)',
      'assets/F1 REBRANDING.png': 'pas dans le draft',
      'anims/FIA.webm': 'pas dans le draft',
    },
    // Le case, dans le grand cadre en haut de la page : gardé en attendant sa version corrigée (STARDING GRID au début).
    // CRF 31 (2,3 Mo) pour tenir sous 3 Mo au premier affichage ; l'accueil garde sa version CRF 27 (3,3 Mo).
    // Image d'attente à 1,5 s : la 1re image montre STARDING GRID.
    top: { file: 'anims/CASE F1.mov', crf: 31, poster: 1.5 },
    crf: 25, // animations : sans différence à l'œil avec la source
    tune: 'animation', // aplats et texte : 5 à 10 % plus léger à qualité égale
    videos: {
      'anims/CLASSEMENT.webm': { poster: 3.5 },
      'anims/FICHE PILOTE.webm': { poster: 3.5 },
      'anims/HEAD TO HEAD - GRILLE.webm': { poster: 3.5 },
      'anims/LOWERTHRD.webm': { crop: [950, 288, 742, 274], poster: 1.8 }, // les bandeaux au repos (ils entrent et sortent en fondu par les bords, masque CSS)
      'anims/MAPS.webm': { crop: [44, 54, 666, 666], poster: 3 }, // carré (la case du draft), la carte au milieu
      'anims/RADIO.webm': { crop: [444, 294, 1118, 390], poster: 4 }, // les deux radios au repos (même principe)
      'anims/TRANSITION.webm': { poster: 2.8 },
      'anims/TRANSITION 2.webm': { poster: 3.1 },
    },
  },
  // TAKE CARE (maquette TAKE CARE.png, 1440 × 8636) : les visuels du dossier du projet (ceux des carrés de l'accueil),
  // plus le téléphone (feed.png) et Miffy (miffy.png), copiés depuis cases/Take Care/. Tailles d'affichage de la
  // maquette (px) ; images et vidéos à 2x, jamais agrandies. dsc3276-1.png n'existe qu'en 264 px (affiché 430) : flou.
  takeCare: {
    from: 'work/take-care-beauty',
    to: 'work/take-care/case',
    folders: { '': 'photo' }, // les images à la racine du dossier
    kinds: {
      'feed.png': ['photo', 482], // le feed Instagram dans son téléphone (1:1 sur la maquette)
      '05-1.png': ['photo', 669],
      '3-1-1.png': ['photo', 696],
      'airdrop.png': ['photo', 354],
      'dsc3276-1.png': ['photo', 430],
      'kuromi-1.png': ['photo', 219],
      'miffy.png': ['photo', 219],
    },
    skip: { 'mess.png': 'pas dans la maquette' },
    crf: 27,
    // width : 2x l'affichage (une vidéo 9:16 recadrée dans un cadre plus large que haut garde sa largeur).
    videos: {
      'tickets-v2.mp4': { width: 994, poster: 1 },
      '03-cut.mp4': { width: 1042, poster: 1 },
      '02.mp4': { width: 992, poster: 1 },
      'corporate-guuuurl-v2.mp4': { width: 742, poster: 1 },
      'kuromi.mp4': { width: 742, poster: 1 },
      'take-care-saint-valentin-v2.mp4': { width: 1080, poster: 1 },
      'stop-mo-trousse.mp4': { width: 1080, poster: 1 },
      'take-care-de-paques.mp4': { width: 1080, poster: 1 },
      'whatsinmybag.mp4': { width: 630, poster: 1 },
    },
  },
};

const run = promisify(execFile);
const isVideo = (f) => /\.(mp4|mov|webm)$/i.test(f);
const base = (f) => f.replace(/\.[^.]+$/, '');
const slug = (f) => base(f).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function newer(output, input) {
  try {
    return (await stat(output)).mtimeMs >= (await stat(input)).mtimeMs;
  } catch {
    return false;
  }
}

async function encodeVideo(input, output, width, crf) {
  if (await newer(output, input)) return;
  await run('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', input, '-an',
    '-vf', `scale=${width}:-2:flags=lanczos,fps=30`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    output,
  ]);
}

async function videoStill(input, output, width) {
  if (await newer(output, input)) return;
  const tmp = output.replace(/\.webp$/, '.tmp.png');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.8', '-i', input, '-frames:v', '1', '-vf', `scale=${width}:-2`, tmp]);
  await sharp(tmp).webp({ quality: 80 }).toFile(output);
  await rm(tmp);
}

async function imageStill(input, output, width) {
  if (await newer(output, input)) return;
  await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(output);
}

// Couleur perçue d'une image : teinte moyenne pondérée par la saturation (un fond blanc ou noir ne
// compte presque pas), saturation moyenne, clarté moyenne et couleur moyenne (fond du carré au chargement).
async function colorOf(input) {
  const { data } = await sharp(input).resize(48, 48, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = data.length / 3;
  let x = 0, y = 0, sat = 0, light = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < data.length; i += 3) {
    const R = data[i] / 255, G = data[i + 1] / 255, B = data[i + 2] / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B), c = max - min;
    light += (max + min) / 2;
    r += R; g += G; b += B;
    sat += c * c;
    if (c < 1e-3) continue;
    const h = max === R ? (G - B) / c : max === G ? (B - R) / c + 2 : (R - G) / c + 4; // sixièmes de tour
    x += Math.cos((h * Math.PI) / 3) * c * c;
    y += Math.sin((h * Math.PI) / 3) * c * c;
  }
  const hex = [r, g, b].map((v) => Math.round((v / n) * 255).toString(16).padStart(2, '0')).join('');
  return { hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, saturation: Math.sqrt(sat / n), light: light / n, color: `#${hex}` };
}

async function optimizeSocial() {
  const p = SOCIAL;
  await mkdir(out(p.to), { recursive: true });
  const url = (f) => `/${p.to}/${f}`;
  const files = (await readdir(src(p.from))).sort();
  const mainFile = files.find((f) => f.startsWith(p.main));

  // Grande vidéo centrale.
  const mainIn = src(`${p.from}/${mainFile}`);
  await encodeVideo(mainIn, out(`${p.to}/${p.mainName}.mp4`), p.mainWidth, 26);
  await videoStill(mainIn, out(`${p.to}/${p.mainName}.webp`), p.mainWidth);

  // Carrés : images recadrées au format du carré, vidéos réduites (sans les doublons exacts).
  const seen = new Set();
  const tiles = [];
  for (const f of files) {
    if (f === mainFile || !/\.(png|jpe?g|jfif|webp|mp4|mov)$/i.test(f)) continue;
    const input = src(`${p.from}/${f}`);
    const sum = createHash('sha1').update(await readFile(input)).digest('hex');
    if (seen.has(sum)) continue;
    seen.add(sum);
    const name = base(f).slice(0, 48); // les noms Instagram sont interminables
    const image = `${name}.webp`;
    let still = input;
    const tile = {};
    if (isVideo(f)) {
      await encodeVideo(input, out(`${p.to}/${name}.mp4`), 300, 28);
      await videoStill(input, out(`${p.to}/${image}`), p.tile[0]);
      tile.video = url(`${name}.mp4`);
      still = out(`${p.to}/${image}`);
    } else if (!(await newer(out(`${p.to}/${image}`), input))) {
      await sharp(input).resize(p.tile[0], p.tile[1], { fit: 'cover' }).webp({ quality: 78 }).toFile(out(`${p.to}/${image}`));
    }
    tiles.push({ image: url(image), ...tile, ...(await colorOf(still)) });
  }

  let ordered;
  if (p.order === 'color') {
    // Tri par couleur : les couleurs dans l'ordre de l'arc-en-ciel (du rouge au rose), puis les neutres du
    // plus sombre au plus clair. Dans chaque colonne, du plus clair en haut au plus sombre en bas.
    const colored = tiles.filter((t) => t.saturation >= p.neutral).sort((a, b) => ((a.hue + 20) % 360) - ((b.hue + 20) % 360));
    const neutral = tiles.filter((t) => t.saturation < p.neutral).sort((a, b) => a.light - b.light);
    const sorted = [...colored, ...neutral];
    ordered = [];
    for (let i = 0; i < sorted.length; i += p.rows) ordered.push(...sorted.slice(i, i + p.rows).sort((a, b) => b.light - a.light));
  } else {
    // Mélangé (toujours dans le même ordre d'une génération à l'autre).
    let seed = p.seed;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    ordered = [...tiles];
    for (let i = ordered.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    }
  }

  let total = 0;
  for (const f of await readdir(out(p.to))) total += (await stat(out(`${p.to}/${f}`))).size;
  console.log(`${p.to}`.padEnd(28), `${tiles.length} carrés (${p.order === 'color' ? 'triés par couleur' : 'mélangés'}), ${kb(total)}`);
  return {
    main: { video: url(`${p.mainName}.mp4`), poster: url(`${p.mainName}.webp`) },
    tiles: ordered.map(({ image, video, color }) => (video ? { image, video, color } : { image, color })),
  };
}

// Médias recadrés au format d'une carte (minicases d'About, vignettes de Projects) : vidéos MP4 muettes + 1re image.
async function optimizeCrops(spec, what) {
  const [cw, ch] = spec.card;
  await mkdir(out(spec.to), { recursive: true });
  // Recadrage centré au format de la carte, puis largeur max spec.width.
  const crop = `crop=w='min(iw,ih*${cw}/${ch})':h='min(ih,iw*${ch}/${cw})',scale=w='min(${spec.width},iw)':h=-2:flags=lanczos`;
  const cases = {};
  let total = 0;
  for (const [key, entry] of Object.entries(spec.cases)) {
    const { from, crf = spec.crf } = typeof entry === 'string' ? { from: entry } : entry;
    const input = src(from);
    const name = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`); // blackDuck → black-duck
    const url = (ext) => `/${spec.to}/${name}.${ext}`;
    const file = (ext) => out(`${spec.to}/${name}.${ext}`);
    if (isVideo(from)) {
      if (!(await newer(file('mp4'), input))) {
        await run('ffmpeg', [
          '-y', '-loglevel', 'error', '-i', input, '-an', '-vf', crop,
          '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
          file('mp4'),
        ]);
      }
      if (!(await newer(file('webp'), input))) {
        const tmp = file('tmp.png');
        await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-frames:v', '1', '-vf', crop, tmp]);
        await sharp(tmp).webp({ quality: 80 }).toFile(file('webp'));
        await rm(tmp);
      }
      cases[key] = { video: url('mp4'), poster: url('webp') };
      total += (await stat(file('mp4'))).size + (await stat(file('webp'))).size;
    } else {
      if (!(await newer(file('webp'), input))) {
        const w = Math.min(spec.width, (await sharp(input).metadata()).width);
        await sharp(input).resize(w, Math.round((w * ch) / cw), { fit: 'cover' }).webp({ quality: 82 }).toFile(file('webp'));
      }
      cases[key] = { image: url('webp') };
      total += (await stat(file('webp'))).size;
    }
  }
  console.log(`${spec.to}`.padEnd(28), `${Object.keys(cases).length} ${what}, ${kb(total)}`);
  return cases;
}

async function optimizeProjects() {
  try {
    await run('ffmpeg', ['-version']);
  } catch {
    console.warn('ffmpeg introuvable : médias projets ignorés (installe ffmpeg puis relance npm run assets).');
    return;
  }

  const media = {};
  for (const [key, p] of Object.entries(PROJECTS)) {
    await mkdir(out(p.to), { recursive: true });
    const url = (f) => `/${p.to}/${f}`;

    const mainIn = src(`${p.from}/${p.main}`);
    const mainName = slug(p.main);
    await encodeVideo(mainIn, out(`${p.to}/${mainName}.mp4`), p.mainWidth, p.mainCrf ?? 26);
    await videoStill(mainIn, out(`${p.to}/${mainName}.webp`), p.mainWidth);

    const side = [];
    for (const f of p.side) {
      const input = src(`${p.from}/${f}`);
      const still = `${base(f)}.webp`;
      if (isVideo(f)) {
        await encodeVideo(input, out(`${p.to}/${base(f)}.mp4`), p.sideWidth, 28);
        await videoStill(input, out(`${p.to}/${still}`), p.sideWidth);
        side.push({ image: url(still), video: url(`${base(f)}.mp4`) });
      } else {
        await imageStill(input, out(`${p.to}/${still}`), p.sideWidth);
        side.push({ image: url(still) });
      }
    }

    media[key] = { main: { video: url(`${mainName}.mp4`), poster: url(`${mainName}.webp`) }, side };
    const files = await readdir(out(p.to));
    let total = 0;
    for (const f of files) total += (await stat(out(`${p.to}/${f}`))).size;
    console.log(`${p.to}`.padEnd(28), `${files.length} fichiers, ${kb(total)}`);
  }

  for (const [key, s] of Object.entries(SLIDES)) {
    await mkdir(out(s.to), { recursive: true });
    const files = (await readdir(src(s.from))).filter((f) => /\.(png|jpe?g|jfif|webp)$/i.test(f)).sort();
    const slides = [];
    let total = 0;
    for (const f of files) {
      const name = `${f.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.webp`;
      await imageStill(src(`${s.from}/${f}`), out(`${s.to}/${name}`), s.width);
      slides.push(`/${s.to}/${name}`);
      total += (await stat(out(`${s.to}/${name}`))).size;
    }
    media[key] = { slides };
    console.log(`${s.to}`.padEnd(28), `${slides.length} images, ${kb(total)}`);
  }

  media.socialMedia = await optimizeSocial();
  media.musicCulture = await optimizeMusicCulture();
  media.magazines = await optimizeMagazines();
  media.about = await optimizeCrops(ABOUT, 'minicases');
  media.projects = await optimizeCrops(CARDS, 'vignettes');

  await writeFile(path.join(root, 'src/works/media.generated.json'), JSON.stringify(media, null, 2) + '\n');
}

// Nom de fichier web : sans accents, en kebab-case (« Capture d'écran 1.png » → capture-d-ecran-1).
const caseSlug = (f) =>
  path.basename(f).replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mo = (bytes) => `${(bytes / 1048576).toFixed(1).replace('.', ',')} Mo`;

async function videoSize(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file]);
  const [w, h] = stdout.trim().split(',').map(Number);
  return { w, h };
}

// LONGTEMPS : la maquette (Figma, page entière exportée en 1x, 1440×12374) reproduite au pixel. Positions mesurées sur
// cet export par scripts/measure-layout.py → src/cases/longtemps.layout.json (px de maquette). Images : l'original HD
// quand il existe (case/hd/, gardé en local : trop lourd pour GitHub), sinon l'export 1x de la maquette ; à 2x
// l'affichage, jamais agrandies. Les photos trouvées sur le web (case/refs/) ne partent en ligne que si
// config.cases.refs est vrai (src/config.ts) : sinon, rien d'elles dans public/ ni dans le JSON.
// Effets préparés ici :
// - trace (le logo tracé) et plan (les plans des décors) : le vert (poignées, caméras) est séparé du trait, en petites
//   pièces (une par poignée ou par caméra) rangées dans une planche, pour les faire apparaître ou clignoter une à une ;
// - rows (les deux colonnes croquis → rendu gris → rendu couleur) : coupées en morceaux aux bandes vides ;
// - final (les 14 images de fin) : en plus, une grande version pour l'agrandissement au clic.
const LONGTEMPS = { from: 'work/longtemps/case', to: 'work/longtemps/case', layout: 'src/cases/longtemps.layout.json', large: 1600 };

async function caseRefsOn() {
  const text = await readFile(path.join(root, 'src/config.ts'), 'utf8');
  return /cases:\s*\{[\s\S]*?\brefs:\s*true/.exec(text) !== null;
}

// Vert des poignées et des caméras (#41F373 et ses traits clairs) : part de vert d'un pixel (0 → 1).
const GREEN_SAT = 128; // saturation de #41F373 (g - max(r, b))
const greenOf = (r, g, b) => Math.max(0, Math.min(1, (g - Math.max(r, b) - 10) / (GREEN_SAT - 10)));

/**
 * Sépare le vert d'une image (données RGBA brutes) : renvoie la base (le vert remplacé par le blanc si l'image est
 * opaque, par du transparent sinon) et une planche de pièces vertes (composantes connexes, un peu dilatées pour
 * qu'une poignée et ses points restent ensemble), avec la place de chaque pièce dans l'image.
 */
function splitGreen(data, W, H, opaque) {
  const n = W * H;
  const k = new Float32Array(n);
  const base = Buffer.from(data);
  const green = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const o = 4 * i;
    if (data[o + 3] < 10) continue;
    const c = greenOf(data[o], data[o + 1], data[o + 2]);
    if (!c) continue;
    k[i] = c;
    if (opaque) {
      // P = c·G + (1 - c)·blanc  →  G = (P - (1 - c)·255) / c
      for (let j = 0; j < 3; j++) green[o + j] = Math.max(0, Math.min(255, Math.round((data[o + j] - (1 - c) * 255) / c)));
      green[o + 3] = Math.round(255 * c);
      base[o] = base[o + 1] = base[o + 2] = 255;
    } else {
      for (let j = 0; j < 3; j++) green[o + j] = data[o + j];
      green[o + 3] = Math.round(data[o + 3] * Math.min(1, c * 1.6));
      base[o + 3] = Math.round(data[o + 3] * Math.max(0, 1 - c * 1.6));
    }
  }
  // Composantes : masque dilaté (3 px), 8-connexité.
  const R = 3;
  const on = new Uint8Array(n);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (k[y * W + x] < 0.2) continue;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H) on[yy * W + xx] = 1;
        }
    }
  const label = new Int32Array(n).fill(-1);
  const boxes = [];
  const stack = [];
  for (let i = 0; i < n; i++) {
    if (!on[i] || label[i] >= 0) continue;
    const id = boxes.length;
    const box = { x0: W, y0: H, x1: -1, y1: -1, px: 0 };
    label[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop();
      const x = p % W;
      const y = (p - x) / W;
      if (k[p] > 0) {
        box.x0 = Math.min(box.x0, x);
        box.y0 = Math.min(box.y0, y);
        box.x1 = Math.max(box.x1, x);
        box.y1 = Math.max(box.y1, y);
        box.px++;
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx;
          if (on[q] && label[q] < 0) {
            label[q] = id;
            stack.push(q);
          }
        }
    }
    boxes.push(box);
  }
  // Planche : rangées (les plus hautes d'abord), 1 px d'écart.
  const pieces = boxes.map((b, id) => ({ id, ...b, w: b.x1 - b.x0 + 3, h: b.y1 - b.y0 + 3 })).filter((b) => b.px >= 4);
  const order = [...pieces].sort((a, b) => b.h - a.h);
  const AW = Math.min(2048, Math.max(256, Math.ceil(Math.sqrt(pieces.reduce((s, p) => s + p.w * p.h, 0)) * 1.3)));
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  for (const p of order) {
    if (cx + p.w > AW) {
      cx = 0;
      cy += rowH + 1;
      rowH = 0;
    }
    p.ax = cx;
    p.ay = cy;
    cx += p.w + 1;
    rowH = Math.max(rowH, p.h);
  }
  const AH = Math.max(1, cy + rowH);
  const atlas = Buffer.alloc(AW * AH * 4);
  for (const p of pieces)
    for (let y = 0; y < p.h; y++)
      for (let x = 0; x < p.w; x++) {
        const sx = p.x0 - 1 + x;
        const sy = p.y0 - 1 + y;
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const s = sy * W + sx;
        if (label[s] !== p.id) continue;
        green.copy(atlas, 4 * ((p.ay + y) * AW + p.ax + x), 4 * s, 4 * s + 4);
      }
  return { base, atlas, AW, AH, pieces };
}

// Bandes vides (transparentes ou blanches) d'au moins minGap px : coupe l'image en morceaux [haut, hauteur].
function rowParts(data, W, H, minGap) {
  const empty = (y) => {
    for (let x = 0; x < W; x++) {
      const o = 4 * (y * W + x);
      if (data[o + 3] > 8 && (data[o] < 245 || data[o + 1] < 245 || data[o + 2] < 245)) return false;
    }
    return true;
  };
  const parts = [];
  let start = -1;
  let gap = 0;
  for (let y = 0; y <= H; y++) {
    const e = y === H || empty(y);
    if (!e) {
      if (start < 0) start = y;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap >= minGap || y === H) {
        parts.push([start, y - gap + 1 - start]);
        start = -1;
        gap = 0;
      }
    }
  }
  return parts;
}

async function optimizeLongtemps() {
  const c = LONGTEMPS;
  const layout = JSON.parse(await readFile(path.join(root, c.layout), 'utf8'));
  const refs = await caseRefsOn();
  await mkdir(out(c.to), { recursive: true });
  const url = (f) => `/${c.to}/${f}`;
  const r1 = (v) => Math.round(v * 10) / 10;
  const items = [];
  let before = 0;
  let after = 0;
  const weigh = async (...files) => {
    for (const f of files) after += (await stat(out(`${c.to}/${f}`))).size;
  };
  for (const it of layout.items) {
    if (it.ref && !refs) continue;
    const dir = it.ref ? `${c.from}/refs` : c.from;
    const export1x = src(`${dir}/${it.id}.png`);
    const hdFile = it.hd ? src(`${dir}/hd/${it.id}.${it.hd}`) : null;
    const hasHd = hdFile !== null && existsSync(hdFile);
    const input = hasHd && !it.hdLightboxOnly ? hdFile : export1x;
    before += (await stat(input)).size;
    let img = sharp(await sharp(input).rotate().toBuffer());
    const meta = await img.metadata();
    let sw = meta.width;
    let sh = meta.height;
    let h = it.h;
    if (it.crop?.bottom) {
      // Barre des tâches coupée : l'image garde sa largeur, elle est moins haute.
      const keep = Math.round(sh * (1 - it.crop.bottom));
      img = sharp(await img.extract({ left: 0, top: 0, width: sw, height: keep }).toBuffer());
      sh = keep;
      h = Math.round(it.h * (1 - it.crop.bottom));
    }
    const scale = Math.min(2, sw / it.w, sh / h); // px de l'image par px d'affichage (jamais agrandie)
    const tw = Math.round(it.w * scale);
    const th = Math.round(h * scale);
    const { data, info } = await img
      .resize(tw, th, { fit: 'cover', kernel: 'lanczos3' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const W = info.width;
    const H = info.height;
    // Transparence, part de blanc (dessin ou plan sur fond blanc : multiply), boîte de ce qui est visible.
    let clear = 0;
    let white = 0;
    let x0 = W;
    let y0 = H;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const a = data[i + 3];
      if (a < 250) clear++;
      if (a > 250 && data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) white++;
      if (a > 20) {
        const x = p % W;
        const y = (p - x) / W;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    const alpha = clear / (W * H) > 0.03;
    const whiteBg = !alpha && white / (W * H) > 0.3;
    const raw = (buf, w = W, hh = H) => sharp(buf, { raw: { width: w, height: hh, channels: 4 } });
    const opts = whiteBg || it.fx === 'trace' ? CASE_KINDS.graphic : alpha ? { quality: 88, alphaQuality: 90, effort: 5 } : CASE_KINDS.photo;
    const entry = { id: it.id, x: it.x, y: it.y, w: it.w, h, z: it.z, section: it.section };
    if (it.fx) entry.fx = it.fx;
    if (it.ref) entry.ref = true;
    if (whiteBg && it.id !== 'cafe-2') entry.multiply = true; // le café reste opaque : il cache le titre « Bureau », comme sur la maquette
    if (alpha) entry.bbox = [x0 / scale, y0 / scale, (x1 + 1) / scale, (y1 + 1) / scale].map(r1);

    if (it.fx === 'trace' || it.fx === 'plan') {
      const g = splitGreen(data, W, H, !alpha);
      const name = `${it.id}.webp`;
      const atlasName = `${it.id}-green.webp`;
      await raw(g.base).webp(CASE_KINDS.graphic).toFile(out(`${c.to}/${name}`));
      await raw(g.atlas, g.AW, g.AH).webp({ lossless: true, effort: 6 }).toFile(out(`${c.to}/${atlasName}`));
      await weigh(name, atlasName);
      entry.src = url(name);
      entry.atlas = { src: url(atlasName), w: g.AW, h: g.AH, scale: Math.round(scale * 1000) / 1000 };
      // Pièce : [x, y, largeur, hauteur] dans l'image (px d'affichage, 1 px de marge compris), [x, y] dans la planche (px).
      entry.sprites = g.pieces
        .sort((a, b) => a.x0 - b.x0)
        .map((p) => [r1((p.x0 - 1) / scale), r1((p.y0 - 1) / scale), r1(p.w / scale), r1(p.h / scale), p.ax, p.ay]);
    } else if (it.fx === 'rows') {
      entry.parts = [];
      for (const [i, [top, height]] of rowParts(data, W, H, Math.round(24 * scale)).entries()) {
        const part = Buffer.alloc(W * height * 4);
        data.copy(part, 0, 4 * top * W, 4 * (top + height) * W);
        let pclear = 0;
        for (let j = 3; j < part.length; j += 4) if (part[j] < 250) pclear++;
        const drawing = pclear / (W * height) > 0.03;
        const name = `${it.id}-${i + 1}.webp`;
        await raw(part, W, height).webp(drawing ? CASE_KINDS.graphic : CASE_KINDS.photo).toFile(out(`${c.to}/${name}`));
        await weigh(name);
        entry.parts.push({ src: url(name), y: r1(top / scale), h: r1(height / scale), drawing });
      }
    } else {
      const name = `${it.id}.webp`;
      await raw(data).webp(opts).toFile(out(`${c.to}/${name}`));
      await weigh(name);
      entry.src = url(name);
    }
    if (it.fx === 'final' && hasHd) {
      // Agrandissement au clic : la capture entière, 1600 px de large au plus.
      const name = `${it.id}-large.webp`;
      await sharp(hdFile)
        .resize({ width: c.large, height: Math.round((c.large * 9) / 16), fit: 'inside', withoutEnlargement: true })
        .webp(CASE_KINDS.photo)
        .toFile(out(`${c.to}/${name}`));
      await weigh(name);
      const m = await sharp(out(`${c.to}/${name}`)).metadata();
      entry.large = { src: url(name), w: m.width, h: m.height };
    }
    entry.sw = W;
    entry.sh = H;
    items.push(entry);
  }
  console.log(`\n${c.to} : ${items.length} images${refs ? ' (photos de référence comprises)' : ' (sans les photos de référence)'}, ${mo(before)} → ${mo(after)}`);
  return { page: layout.page, items };
}

async function optimizeCases() {
  try {
    await run('ffmpeg', ['-version']);
  } catch {
    console.warn('ffmpeg introuvable : pages case ignorées (installe ffmpeg puis relance npm run assets cases).');
    return;
  }
  const media = {};
  for (const [key, c] of Object.entries(CASES)) {
    await mkdir(out(c.to), { recursive: true });
    const url = (f) => `/${c.to}/${f}`;
    const rows = []; // [source, genre, poids avant, poids après, taille]
    const entry = { top: null, images: {}, videos: {} };

    // Images : tous les fichiers des dossiers listés (sauf les écartés), genre selon le dossier ou l'exception.
    for (const [dir, kind0] of Object.entries(c.folders)) {
      const files = (await readdir(src(dir ? `${c.from}/${dir}` : c.from))).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
      for (const f of files) {
        const rel = dir ? `${dir}/${f}` : f; // '' : les images à la racine du dossier
        if (c.skip[rel]) {
          rows.push([rel, `écarté : ${c.skip[rel]}`]);
          continue;
        }
        const [kind, display] = c.kinds[rel] ?? [kind0];
        const input = src(`${c.from}/${rel}`);
        const name = caseSlug(f);
        const output = out(`${c.to}/${name}.webp`);
        if (!(await newer(output, input))) {
          let img = sharp(input);
          if (display) img = img.resize({ width: display * 2, withoutEnlargement: true });
          await img.webp(CASE_KINDS[kind]).toFile(output);
        }
        const m = await sharp(output).metadata();
        entry.images[name] = { src: url(`${name}.webp`), w: m.width, h: m.height };
        rows.push([rel, kind, (await stat(input)).size, (await stat(output)).size, `${m.width}×${m.height}`]);
      }
    }

    // Vidéos : MP4 muet recadré + image d'attente.
    const encode = async (rel, { crop, poster = 0, crf = c.crf, tune, width = 1600 }, name) => {
      const input = src(`${c.from}/${rel}`);
      const vf = [crop && `crop=${crop[2]}:${crop[3]}:${crop[0]}:${crop[1]}`, `scale=w='min(${width},iw)':h=-2:flags=lanczos`]
        .filter(Boolean)
        .join(',');
      const mp4 = out(`${c.to}/${name}.mp4`);
      const webp = out(`${c.to}/${name}.webp`);
      if (!(await newer(mp4, input))) {
        await run('ffmpeg', [
          '-y', '-loglevel', 'error', '-i', input, '-an', '-vf', vf,
          '-c:v', 'libx264', '-preset', 'slow', ...(tune ? ['-tune', tune] : []), '-crf', String(crf),
          '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
          '-map_metadata', '-1', '-write_tmcd', '0', // sans le timecode ni les métadonnées de l'export (inutiles en ligne)
          mp4,
        ]);
      }
      if (!(await newer(webp, input))) {
        const tmp = out(`${c.to}/${name}.tmp.png`);
        await run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(poster), '-i', input, '-frames:v', '1', '-vf', vf, tmp]);
        await sharp(tmp).webp({ quality: 82 }).toFile(webp);
        await rm(tmp);
      }
      const { w, h } = await videoSize(mp4);
      rows.push([rel, 'vidéo', (await stat(input)).size, (await stat(mp4)).size + (await stat(webp)).size, `${w}×${h}`]);
      return { video: url(`${name}.mp4`), poster: url(`${name}.webp`), w, h };
    };
    if (c.top) entry.top = await encode(c.top.file, c.top, 'top');
    for (const [rel, v] of Object.entries(c.videos)) {
      if (c.skip[rel]) continue;
      entry.videos[caseSlug(rel)] = await encode(rel, { tune: c.tune, ...v }, caseSlug(rel));
    }
    for (const rel of Object.keys(c.skip)) if (isVideo(rel)) rows.push([rel, `écarté : ${c.skip[rel]}`]);

    // Tableau des poids.
    let before = 0;
    let after = 0;
    console.log(`\n${c.to}`);
    for (const [rel, kind, a, b, size] of rows) {
      if (a === undefined) {
        console.log(`  ${rel.padEnd(42)} ${kind}`);
        continue;
      }
      before += a;
      after += b;
      console.log(`  ${rel.padEnd(42)} ${kind.padEnd(8)} ${kb(a).padStart(9)} → ${kb(b).padStart(8)}  ${size}`);
    }
    const first = entry.top ? (await stat(out(`${c.to}/top.mp4`))).size + (await stat(out(`${c.to}/top.webp`))).size : 0;
    console.log(`  total ${mo(before)} → ${mo(after)} ; premier affichage (vidéo du haut) : ${mo(first)}`);
    media[key] = entry;
  }
  media.longtemps = await optimizeLongtemps();
  await mkdir(path.join(root, 'src/cases'), { recursive: true });
  await writeFile(path.join(root, 'src/cases/media.generated.json'), JSON.stringify(media, null, 2) + '\n');
}

// Music player : AAC 128 kbit/s (lu partout, Safari compris), volume harmonisé (-16 LUFS).
// Écrit src/ui/tracks.generated.json, lu par src/ui/musicPlayer.ts.
const MUSIC = {
  from: 'music',
  to: 'music',
  intro: { file: 'chaewon-lock-in.mp3' }, // petite phrase jouée une fois, au tout premier clic
  tracks: [
    { file: 'childish-gambino-redbone.mp3', title: 'Redbone', artist: 'Childish Gambino' },
    { file: 'aespa-supernova.mp3', title: 'Supernova', artist: 'aespa' },
    { file: 'laylow-megatron.mp3', title: 'MEGATRON', artist: 'Laylow' },
    { file: 'mf-doom-doomsday.mp3', title: 'Doomsday', artist: 'MF DOOM' },
    { file: 'cortis-redred.mp3', title: 'REDRED', artist: 'CORTIS' },
  ],
};

async function encodeAudio(input, output) {
  if (await newer(output, input)) return;
  await run('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', input, '-vn',
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
    output,
  ]);
}

async function optimizeMusic() {
  try {
    await run('ffmpeg', ['-version']);
  } catch {
    console.warn('ffmpeg introuvable : musique ignorée.');
    return;
  }
  await mkdir(out(MUSIC.to), { recursive: true });
  const url = (f) => `/${MUSIC.to}/${base(f)}.m4a`;
  const encode = (f) => encodeAudio(src(`${MUSIC.from}/${f}`), out(`${MUSIC.to}/${base(f)}.m4a`));

  await encode(MUSIC.intro.file);
  for (const t of MUSIC.tracks) await encode(t.file);

  const manifest = {
    intro: url(MUSIC.intro.file),
    tracks: MUSIC.tracks.map((t) => ({ src: url(t.file), title: t.title, artist: t.artist })),
  };
  await writeFile(path.join(root, 'src/ui/tracks.generated.json'), JSON.stringify(manifest, null, 2) + '\n');
  let total = 0;
  for (const f of await readdir(out(MUSIC.to))) total += (await stat(out(`${MUSIC.to}/${f}`))).size;
  console.log(`${MUSIC.to}`.padEnd(28), `${MUSIC.tracks.length + 1} fichiers, ${kb(total)}`);
}

// Miniature du lien partagé (og:image, index.html ; demande du DA) : « COOL », aplati sur le blanc (une
// transparence sort en noir sur certaines messageries), en JPEG léger (WhatsApp ignore les images trop lourdes).
const OG = { from: 'cool.png', to: 'og.jpg', size: 1080, background: '#ffffff', quality: 88 };

async function optimizeOg() {
  const output = out(OG.to);
  if (await newer(output, src(OG.from))) return;
  await sharp(src(OG.from))
    .resize(OG.size, OG.size, { fit: 'contain', background: OG.background })
    .flatten({ background: OG.background })
    .jpeg({ quality: OG.quality, mozjpeg: true })
    .toFile(output);
  console.log(OG.to.padEnd(28), kb((await stat(output)).size));
}

const only = process.argv[2];
if (!only || only === 'og') await optimizeOg();
if (!only || only === 'models') await optimizeModels();
if (!only || only === 'thumbs') await optimizeThumbs();
if (!only || only === 'galleries') await optimizeGalleries();
if (!only || only === 'projects') await optimizeProjects();
if (!only || only === 'cases') await optimizeCases();
if (!only || only === 'music') await optimizeMusic();
if (!only || only === 'brands') await optimizeBrands();
