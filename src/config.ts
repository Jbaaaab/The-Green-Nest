// Tous les réglages du site au même endroit.

/** Un coin (page Projects : où est le chiffre d'un fruit, vers où s'ouvre son carré). */
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export const config = {
  clock: {
    locale: 'fr-FR',
  },

  music: {
    volume: 0.8, // volume de lecture (0 à 1)
    fadeInMs: 700, // montée du son au lancement d'un morceau
    fadeOutMs: 400, // descente du son à l'arrêt
  },

  stage: {
    maxPixelRatio: 2,
    fov: 25, // degrés ; plus bas = plus "plat", plus haut = plus de perspective
    fadeInMs: 900, // fondu d'apparition de la 3D une fois chargée
  },

  // Rotations des assets 3D (bague, curseurs, chiffres) « on twos », comme en animation :
  // chaque pose est tenue `every` images (2 = moitié du framerate). Les déplacements restent fluides.
  stepped: {
    enabled: true,
    every: 2,
  },

  // Environnements qui se reflètent dans le métal poli (voir src/scene/environment.ts).
  // Couleurs en RGB linéaire 0-1 (au-delà de 1 = lumière très forte).
  // dir : direction de la lumière vue depuis l'objet (x droite, y haut, z vers la caméra) ;
  // size / softness en radians (taille de la source et largeur du fondu de son bord).
  // Au choix pour les curseurs (cursor.ambience), les chiffres (works.digitAmbience) et la pluie (rain.look.ambience).
  ambiences: {
    // Studio photo neutre.
    studio: {
      exposure: 2,
      floor: [0.02, 0.02, 0.02],
      horizon: [0.1, 0.1, 0.1],
      sky: [0.22, 0.22, 0.22],
      lights: [
        { dir: [-0.45, 0.55, 1], size: 0.35, softness: 0.55, color: [1, 1, 1], intensity: 1.3 },
        { dir: [0.7, -0.35, 0.6], size: 0.25, softness: 0.6, color: [1, 1, 1], intensity: 0.45 },
        { dir: [0.9, 0.5, -0.2], size: 0.2, softness: 0.4, color: [1, 1, 1], intensity: 1.2 },
      ],
    },
    // HDRI délirant façon rendu Blender : néons de couleur irréalistes + horizon net.
    neon: {
      exposure: 1.8,
      floor: [0.03, 0.0, 0.06],
      horizon: [0.25, 0.05, 0.35],
      sky: [0.02, 0.05, 0.18],
      horizonLine: { color: [1, 0.85, 0.95], width: 0.16, intensity: 1.4 },
      // Néons placés le long de la bande horizontale : c'est ce que les lettres reflètent en tournant.
      lights: [
        { dir: [-0.7, 0.15, 0.7], size: 0.22, softness: 0.25, color: [0.1, 1, 1], intensity: 2.8 }, // cyan
        { dir: [0.65, 0.2, 0.75], size: 0.2, softness: 0.22, color: [1, 0.1, 0.75], intensity: 3 }, // magenta
        { dir: [0.15, -0.35, 0.95], size: 0.16, softness: 0.2, color: [1, 0.6, 0.05], intensity: 2.6 }, // orange
        { dir: [-0.35, -0.25, 0.9], size: 0.08, softness: 0.1, color: [0.45, 1, 0.15], intensity: 3.2 }, // vert acide
        { dir: [0.05, 0.5, 0.85], size: 0.07, softness: 0.08, color: [1, 1, 1], intensity: 5 }, // point blanc
        { dir: [0.9, -0.1, 0.2], size: 0.25, softness: 0.3, color: [0.2, 0.3, 1], intensity: 2 }, // bleu électrique
        // Juste derrière la caméra : ce que les lettres reflètent quand elles sont de face.
        { dir: [-0.08, 0.14, 1], size: 0.1, softness: 0.24, color: [1, 0.3, 0.55], intensity: 2.4 }, // rose chaud
        { dir: [0.2, 0.0, 1], size: 0.05, softness: 0.12, color: [1, 0.85, 0.2], intensity: 2.6 }, // éclat jaune
      ],
    },
    // Chrome vert, un poil de rose (comme les fleurs du footer) : curseurs, chiffres, reflets des plantes.
    // Ciel vert profond, sol vert presque noir, horizon vert flash très lumineux, grandes sources vertes,
    // et deux petites touches rose poison (#ff1fb4) qui passent sur les tranches en tournant.
    // Vert flash #41F373 en RGB linéaire = [0.053, 0.896, 0.171] ; rose poison #ff1fb4 = [1, 0.014, 0.456].
    chrome: {
      exposure: 2.2,
      floor: [0.0, 0.03, 0.008], // vert presque noir
      horizon: [0.03, 0.55, 0.12], // vert flash lumineux
      sky: [0.0, 0.11, 0.03], // vert profond
      horizonLine: { color: [0.75, 1, 0.8], width: 0.05, intensity: 3 }, // ligne menthe, presque blanche
      lights: [
        { dir: [-0.55, 0.5, 0.65], size: 0.2, softness: 0.12, color: [0.053, 0.896, 0.171], intensity: 3.4 }, // vert flash, haut gauche
        { dir: [0.6, 0.35, 0.7], size: 0.17, softness: 0.1, color: [0.0, 0.62, 0.2], intensity: 3.2 }, // émeraude, haut droite
        { dir: [0.35, -0.4, 0.85], size: 0.13, softness: 0.1, color: [0.35, 1, 0.1], intensity: 3 }, // vert acide, bas droite
        { dir: [-0.45, -0.35, 0.82], size: 0.07, softness: 0.06, color: [1, 0.014, 0.456], intensity: 2.6 }, // rose poison, bas gauche
        { dir: [0.1, 0.55, 0.83], size: 0.05, softness: 0.05, color: [1, 1, 1], intensity: 6 }, // point blanc
        // Juste derrière la caméra : ce que les lettres reflètent quand elles sont de face.
        { dir: [-0.15, 0.12, 1], size: 0.09, softness: 0.1, color: [0.053, 0.896, 0.171], intensity: 2.6 }, // vert flash
        { dir: [0.15, -0.1, 1], size: 0.08, softness: 0.1, color: [0.0, 0.4, 0.12], intensity: 2.4 }, // vert sombre
        // Sur les côtés : ce que reflètent les tranches des lettres quand elles tournent.
        { dir: [0.95, -0.1, 0.15], size: 0.25, softness: 0.2, color: [0.0, 0.35, 0.08], intensity: 2.2 }, // vert profond
        { dir: [-0.95, 0.1, 0.15], size: 0.2, softness: 0.2, color: [1, 0.014, 0.456], intensity: 1.2 }, // rose poison
      ],
    },
    // L'inverse, pour les logos Instagram : chrome rose poison, un poil de vert flash.
    pinkChrome: {
      exposure: 2.2,
      floor: [0.03, 0.0, 0.012], // rose presque noir
      horizon: [0.75, 0.02, 0.32], // rose poison lumineux
      sky: [0.16, 0.0, 0.07], // rose profond
      horizonLine: { color: [1, 0.8, 0.92], width: 0.05, intensity: 3 }, // ligne rose pâle, presque blanche
      lights: [
        { dir: [-0.55, 0.5, 0.65], size: 0.2, softness: 0.12, color: [1, 0.014, 0.456], intensity: 3.4 }, // rose poison, haut gauche
        { dir: [0.6, 0.35, 0.7], size: 0.17, softness: 0.1, color: [0.75, 0.0, 0.5], intensity: 3.2 }, // magenta, haut droite
        { dir: [0.35, -0.4, 0.85], size: 0.13, softness: 0.1, color: [1, 0.12, 0.3], intensity: 3 }, // rose chaud, bas droite
        { dir: [-0.45, -0.35, 0.82], size: 0.07, softness: 0.06, color: [0.053, 0.896, 0.171], intensity: 2.6 }, // vert flash, bas gauche
        { dir: [0.1, 0.55, 0.83], size: 0.05, softness: 0.05, color: [1, 1, 1], intensity: 6 }, // point blanc
        { dir: [-0.15, 0.12, 1], size: 0.09, softness: 0.1, color: [1, 0.014, 0.456], intensity: 2.6 }, // rose, de face
        { dir: [0.15, -0.1, 1], size: 0.08, softness: 0.1, color: [0.4, 0.0, 0.16], intensity: 2.4 }, // rose sombre, de face
        { dir: [0.95, -0.1, 0.15], size: 0.25, softness: 0.2, color: [0.35, 0.0, 0.14], intensity: 2.2 }, // rose profond
        { dir: [-0.95, 0.1, 0.15], size: 0.2, softness: 0.2, color: [0.053, 0.896, 0.171], intensity: 1.2 }, // vert flash
      ],
    },
    // Reflets des fruits de la page Projects (retour du DA : « moins boule de Noël, réduis la réflexion ») : un studio
    // doux, sans ligne d'horizon (l'arc clair en bas du fruit faisait la boule), contrastes faibles (sol rose sombre,
    // pas noir), une grande source douce en haut à gauche, un petit point blanc, un liseré rose à droite, un poil de
    // vert en bas à gauche. Lu par la laque satinée des fruits (projects.fruit.skin).
    fruitSatin: {
      exposure: 1.6,
      floor: [0.16, 0.004, 0.07], // rose sombre
      horizon: [0.5, 0.02, 0.24], // rose
      sky: [0.42, 0.012, 0.2], // rose
      horizonY: -0.3,
      lights: [
        { dir: [-0.45, 0.6, 0.66], size: 0.36, softness: 0.5, color: [1, 0.55, 0.82], intensity: 1.1 }, // grande source douce, haut gauche
        { dir: [-0.34, 0.46, 0.82], size: 0.05, softness: 0.08, color: [1, 1, 1], intensity: 2.2 }, // petit point blanc
        { dir: [0.85, 0.1, 0.5], size: 0.3, softness: 0.4, color: [1, 0.1, 0.5], intensity: 1.2 }, // liseré rose, droite
        { dir: [-0.85, -0.45, 0.3], size: 0.3, softness: 0.4, color: [0.053, 0.896, 0.171], intensity: 0.3 }, // un poil de vert, bas gauche
      ],
    },
    // Chrome à fond, reflets #41F373 (le vert de la marque) : la bague.
    // Recette du chrome : ciel lumineux (#41F373), sol noir, ligne d'horizon blanche et nette entre les deux.
    // Quand la bague vacille, sa face passe du vert éclatant au noir en traversant la ligne blanche.
    // #41F373 en RGB linéaire = [0.053, 0.896, 0.171].
    greenChrome: {
      exposure: 2.4,
      floor: [0.0, 0.006, 0.002], // sol presque noir
      horizon: [0.002, 0.02, 0.006], // juste sous la ligne : sombre (contraste net)
      sky: [0.032, 0.54, 0.1], // ciel #41F373 lumineux
      horizonLine: { color: [1, 1, 1], width: 0.035, intensity: 4 },
      lights: [
        { dir: [-0.45, 0.55, 0.7], size: 0.16, softness: 0.05, color: [0.053, 0.896, 0.171], intensity: 3 }, // softbox verte, haut gauche
        { dir: [0.7, -0.25, 0.65], size: 0.1, softness: 0.05, color: [0.053, 0.896, 0.171], intensity: 3.5 }, // bande verte dans le sol, droite
        { dir: [-0.35, -0.45, 0.8], size: 0.06, softness: 0.04, color: [0.053, 0.896, 0.171], intensity: 3.5 }, // reflet vert dans le sol, gauche
        { dir: [0.95, 0.05, 0.25], size: 0.16, softness: 0.06, color: [0.053, 0.896, 0.171], intensity: 3 }, // flanc droit
        { dir: [-0.95, -0.1, 0.25], size: 0.16, softness: 0.06, color: [0.053, 0.896, 0.171], intensity: 3 }, // flanc gauche
        { dir: [0.2, 0.45, 0.87], size: 0.035, softness: 0.035, color: [1, 1, 1], intensity: 10 }, // éclat blanc
        { dir: [-0.3, 0.25, 0.92], size: 0.025, softness: 0.03, color: [1, 1, 1], intensity: 8 }, // éclat blanc
      ],
    },
    // Chrome froid façon écran de chargement PS3 : dégradé bleu nuit → blanc, horizon lumineux.
    ps3: {
      exposure: 2.2,
      floor: [0.0, 0.01, 0.04],
      horizon: [0.12, 0.2, 0.42],
      sky: [0.5, 0.62, 0.85],
      horizonLine: { color: [0.85, 0.92, 1], width: 0.05, intensity: 2.5 },
      lights: [
        { dir: [-0.3, 0.8, 0.6], size: 0.3, softness: 0.4, color: [1, 1, 1], intensity: 1.6 },
        { dir: [0.8, 0.1, 0.5], size: 0.12, softness: 0.2, color: [0.6, 0.8, 1], intensity: 2.2 },
      ],
    },
  },

  ring: {
    url: '/models/bague.glb',
    // La bague tourne derrière la bio, qui passe au-dessus du canvas en négatif (dégradé blanc → vert → noir,
    // comme les textes des projets) ; sinon elle est devant. Choix du DA : devant sur desktop, derrière sur mobile.
    behindText: { desktop: false, mobile: true },

    // Diamètre à l'écran, en px de maquette (mesuré sur le rendu Figma 1512 et ta capture 1920).
    diameter: { desktop: 264, mobile: 200 },
    // Centre du « creux de la table » (position de repos), en px de maquette depuis le centre de l'écran.
    // Maquette desktop : la bague est 33 px sous le centre (la bio passe dans son tiers haut).
    center: { desktop: [0, 33], mobile: [0, 0] },

    // La bague roule comme une pièce sur une table légèrement creuse, vue de dessus (l'écran est la table).
    // tiltDeg : angle entre le plan de la bague et la verticale. 90 = à plat, 70-80 = légèrement penchée.
    tiltDeg: 75,
    // Demande du DA : « qu'elle chancelle fort en étant un poil plus fixe » (avant : ±11° toutes les 0,9 s).
    breathDeg: 13, // variation aléatoire de l'inclinaison, ± degrés (plus = plus chancelant ; 75 + 13 → 2° de la table)
    breathPeriod: 0.75, // secondes : échelle de temps de cette variation (plus bas = plus nerveux)

    // Un tour de précession (l'axe d'inclinaison fait le tour) à l'inclinaison de référence.
    // Comme un vrai disque d'Euler, ça accélère quand la bague s'aplatit et ralentit quand elle se redresse.
    precessionPeriod: 0.38,

    // Trajectoire : en roulant, la bague décrit des boucles dont le rayon change au hasard.
    // Un poil plus fixe (demande du DA) : boucles plus petites (avant 8-150 px), rappel plus fort (avant 0,25 et 230 px).
    orbit: {
      radiusMin: 5, // px de maquette : petites boucles serrées
      radiusMax: 75, // px de maquette : grandes boucles qui emmènent la bague plus loin
      changeEvery: 0.8, // secondes : vitesse à laquelle le rayon change (plus bas = plus nerveux)
      pull: 0.5, // rappel vers le creux de la table (ring.center) ; 0 = aucun
      maxOffset: 120, // px de maquette : au-delà, le rappel se renforce nettement
      bigLoopSlowdown: 45, // px de maquette : plus bas = les grandes boucles ralentissent davantage
      mobileScale: 0.35, // sur mobile, boucles et écart max réduits (l'écran fait ~400 px de large)
    },

    // Rotation propre due au roulement sans glissement (1 = physique, 0 = aucune).
    rollFactor: 1,

    // prefers-reduced-motion : précession lente, sur place.
    reducedMotion: {
      precessionPeriod: 10,
    },

    // Reflets de la bague : un HDRI de `ambiences` (chrome), ou 'maquette' pour le rendu émeraude
    // calibré sur le rendu Blender de la maquette (réglages `look` ci-dessous).
    ambience: 'greenChrome',

    // Rendu « maquette », calibré sur le rendu Blender (couleurs sRGB relevées sur l'image).
    look: {
      size: 256, // résolution de la matcap (256 suffit pour une bague de ~264 px, et se calcule 4x plus vite)
      light: [-0.3, 0.5, 1], // direction de la lumière principale (haut-gauche, devant)
      faceDark: [6, 97, 64], // #066140 face côté ombre
      face: [8, 110, 72], // #086E48 face (teinte dominante)
      faceLight: [19, 124, 74], // #137C4A face côté lumière
      faceLitRange: [0.72, 0.99], // plage d'éclairage qui va de faceDark à faceLight
      highlight: [80, 168, 107], // #50A86B liseré des arêtes
      highlightPeak: [158, 212, 128], // liseré côté lumière, entre #91CC9E et le vert citron des arêtes
      bevelAngles: [28, 50, 72], // degrés : début, pic et fin du liseré (0° = face, 90° = flanc)
      sideDark: [29, 71, 17], // #1D4711 flanc
      sideLight: [104, 170, 48], // reflets vert-jaune des flancs
      mottleCount: 9, // nombre de marbrures autour de la bague
      // Reflet brillant qui traverse la face quand elle s'incline vers la lumière.
      sheen: { dir: [-0.28, 0.32, 1], size: 0.05, softness: 0.16, strength: 0.55 },
      // Éclats sur les arêtes (angles autour de la bague, en degrés ; 90 = en haut).
      glints: { angles: [128, 32, 230, 300], width: 0.16, strength: 1.1, color: [214, 255, 170] },
      grain: 0, // aspérités : grain sur les arêtes et les flancs (0 = lisse, « shade smooth »)
      asperity: 0, // micro-relief sur les faces (carte de normales ; 0 = miroir parfait, pas de carte)
      asperityRepeat: 9, // taille du grain de la carte de normales (plus haut = plus fin)
    },
  },

  // Curseur 3D (souris uniquement, désactivé sur écran tactile). Chrome : ambiences.chrome.
  cursor: {
    dir: '/cursors', // GLB optimisés par npm run assets
    ambience: 'chrome', // reflets (voir ambiences)
    default: 'wow', // curseur au chargement
    // Au survol d'un lien ou d'un bouton ; en le quittant, le curseur revient sous une autre forme, au hasard
    // (great, iluvyou, iwannahire, super, wow ; demande du DA, l'icône du header qui les faisait défiler est retirée).
    hover: 'click',
    height: 18, // hauteur des lettres, en px de maquette
    offset: { x: 0, y: 0 }, // décalage du mot par rapport à la pointe de la souris, en px de maquette
    follow: 18, // vitesse de suivi (plus haut = colle plus à la souris)
    spinPeriod: 2.4, // secondes pour un tour sur lui-même
    popSpeed: 14, // vitesse du petit rebond quand le mot change
    fadeSpeed: 12, // vitesse d'apparition / disparition quand la souris entre / sort de la fenêtre
  },

  // Pluie Instagram au survol du lien (desktop uniquement). Physique Rapier chargée au premier survol.
  rain: {
    url: '/models/instagram.glb',
    maxInstances: 120, // plafond : au-delà, les plus anciens disparaissent pour laisser tomber les suivants (pluie continue)
    spawnPerSecond: 40,
    minEmitSeconds: 0.6, // émission minimale après un survol, même très bref
    width: { min: 70, max: 100 }, // largeur du logo en px de maquette, tirée au hasard
    lifeSeconds: { min: 4, max: 5.5 }, // durée avant disparition
    fadeOutSeconds: 0.35, // durée du rétrécissement final
    gravity: 2800, // px/s²
    restitution: 0.35, // rebond (0 = aucun, 1 = parfait)
    friction: 0.6,
    depth: 120, // profondeur de la « boîte » où s'empilent les logos, en px
    // Chrome rose, un poil de vert : l'inverse des curseurs (demande du DA). null = laque rose (look ci-dessous).
    chrome: 'pinkChrome' as 'pinkChrome' | null,
    // Laque rose (couleur du GLB) éclairée par le même HDRI que les curseurs (ambiences.chrome), si chrome = null.
    look: {
      ambience: 'chrome', // HDRI des reflets (le même que les curseurs)
      key: [-0.4, 0.6, 1], // direction de la lumière qui éclaire le rose
      ambient: 0.35, // part du rose dans l'ombre (0 = noir, 1 = pas d'ombre)
      f0: 0.3, // reflet de face (vernis) ; monte vers 1 sur les bords (Fresnel)
      reflection: 3, // force des reflets de l'HDRI (au-delà de 1 : les sources se reflètent en couleur franche)
    },
  },

  // Scroll vertical (accueil puis projets empilés) et pages projets.
  works: {
    // Scroll fluide avec inertie (pas d'aimant), arrêt quand le texte d'un projet arrive au milieu.
    spacing: 1.15, // distance entre deux arrêts, en hauteurs d'écran (un peu d'air entre les pages)
    smooth: 5.5, // inertie du scroll : plus bas = plus glissé, plus haut = plus sec (avant 6,5 : plus fluide, demande du DA)
    // Résistance de chaque arrêt (pages, magazines, pile de cartes…), en hauteurs d'écran de scroll : le geste
    // doit la « dépenser » pour passer. Avant : arrêt net, il fallait un nouveau geste (« laborieux », DA).
    resistance: 0.28,
    wheelMultiplier: 1, // sensibilité molette / trackpad
    touchMultiplier: 1.6, // sensibilité au doigt
    touchMomentum: 260, // élan après un glissé au doigt
    gestureQuietMs: 220, // silence qui marque la fin d'un geste (l'inertie du trackpad ne passe pas un arrêt)

    // Parallaxe : vitesse de défilement relative (1 = suit le scroll, plus = plus rapide).
    parallax: {
      text: 0.72, // textes des projets et bio de l'accueil : plus lents, comme le nom sur perappelgren.de
      ring: 0.85, // la bague de l'accueil
      windows: [1, 1.32], // fenêtres : vitesse tirée dans cette plage (déterministe, par position)
    },

    // Twist façon perappelgren.de : pendant le scroll, la page se courbe comme sur un tambour,
    // d'autant plus que le scroll est rapide ; au repos tout est plat.
    twist: {
      perSpeed: 0.00038, // radians de courbure par px/s de vitesse
      max: 0.6, // courbure maximale (radians, en bord d'écran)
      depth: 0.22, // recul en profondeur des fenêtres courbées (fraction de la hauteur d'écran)
      // Pente prise entre le centre de l'élément et son bord qui avance (0 : au centre ; 1 : au bord) : les grands
      // médias, centrés quand on les regarde, se déforment aussi (scrollFx.ts).
      lead: 0.6,
    },

    // Cadre du contenu mobile, en px de maquette depuis les bords (hors maquette).
    box: {
      mobile: { side: 10, top: 66, bottom: 70 },
      mobileTextGap: 18, // grands cadres sur mobile : écart entre le texte (au-dessus) et la vidéo 16:9
    },

    // Halo lumineux autour des fenêtres (façon symbolsofwealth.studio, en plus serré) :
    // la fenêtre « éclaire » un peu autour d'elle, aux couleurs de son image ou de sa vidéo.
    glow: {
      enabled: true,
      margin: 30, // de combien le halo déborde autour de la fenêtre (px de maquette), quelle que soit sa taille
      blur: 22, // flou du halo à l'écran (px de maquette)
      opacity: 0.6,
      saturate: 1.5, // couleurs du halo plus vives que l'image
      videoFps: 8, // rafraîchissements par seconde du halo d'une vidéo
    },

    // Diaporamas (main.kind 'slides', en attendant une vidéo ; plus utilisé depuis le précase de Longtemps).
    slideMs: 375, // durée d'une image

    // Carrés de Take Care : leurs vidéos tournent au ralenti, à vitesse normale sous la souris,
    // et le carré survolé grandit un tout petit peu.
    hover: {
      sideRate: 0.5, // vitesse des vidéos des carrés (1 = normale)
      scale: 1.04, // taille du carré survolé
    },

    // Chiffre entouré de la page courante (chrome : ambiences.chrome) : rotation continue, façon écran de chargement PS3.
    digitAmbience: 'chrome', // reflets du chiffre (voir ambiences)
    digitSpinPeriod: 3.2, // secondes par tour
    digitBob: 0.08, // léger balancement (fraction de la taille)
  },

  // Page MAGAZINES (src/scene/magazines.ts ; textes des maquettes : src/works/magazineTexts.ts) : les 3 magazines en 3D, en cercle.
  // Celui de devant prend la place d'une case (le grand rectangle de Take Care). Au scroll, il s'ouvre,
  // ses doubles pages se tournent, il se referme sur sa 4e de couv, puis le cercle tourne jusqu'au suivant.
  magazines: {
    pageHeight: 547, // hauteur d'une page du magazine de devant, fermé (px de maquette) : celle du grand rectangle de Take Care
    openHeight: 749, // ouvert : la hauteur des grands cadres (Longtemps, F1), il prend la place d'une case normale
    space: 0.5, // espace en plus avant la page (hauteurs d'écran) : les magazines arrivent plus tard
    flip: 0.28, // scroll pour tourner une page (hauteurs d'écran)
    turn: 0.6, // scroll pour faire tourner le cercle jusqu'au magazine suivant (hauteurs d'écran)
    // Cercle (px de maquette) : rayons en largeur et en profondeur, ceux du fond montent un peu (lift)
    // et tournent légèrement avec le cercle (face : 0 = toujours de face, 1 = tournés vers l'extérieur).
    ring: { rx: 900, rz: 520, lift: 0, face: 0.35 }, // à plat (demande du DA : « plus horizontal »)
    arrive: 0.5, // en arrivant, le cercle tourne pour amener le premier magazine (part de la distance entre deux magazines)
    // Les magazines arrivent de la droite et repartent par la gauche (comme Social Media), pendant la fin
    // de l'approche et le début du départ (part de la distance entre deux pages).
    slide: 0.6,
    // Papier : page bombée (bend), qui sort de la reliure (rise, magazine ouvert), pli quand on la tourne
    // (curl), en radians ; épaisseur d'une feuille (px).
    paper: { bend: 0.22, rise: 0.5, curl: 0.9, thickness: 0.8 },
    tilt: 0.16, // magazines un peu couchés vers l'arrière (radians) : la courbure et les reflets se voient mieux
    varnish: 0.75, // vernis : force des reflets (0 = papier mat)
    sway: 0.07, // léger balancement au repos (radians) : les reflets glissent sur le papier
  },

  // Page MUSIC & CULTURE (src/works/stripView.ts) : comme Social Media, sans vidéo au centre (la pochette de
  // 4000 km en grand, puis colonnes de carrés et d'affiches).
  musicCulture: {
    scrollPerPx: 1, // scroll consommé par px de défilement horizontal (plus = défilement plus lent)
    arrive: 0.65, // les colonnes arrivent pendant la fin de l'approche de la page (fraction de la distance entre deux pages)
    stagger: 0.06, // décalage d'arrivée entre deux colonnes (fraction de l'arrivée)
    twist: true, // pendant le défilement horizontal, la bande se courbe comme un tambour vertical (selon la vitesse)
    glowPalette: null as string[] | null, // halo : couleurs d'origine (voir social.glowPalette)
  },

  // Page SOCIAL MEDIA (src/works/stripView.ts) : les posts arrivent du côté droit, colonne par colonne,
  // puis la mosaïque défile vers la droite (la page reste fixe) avant que le scroll vertical reprenne.
  social: {
    scrollPerPx: 1, // scroll consommé par px de défilement horizontal (plus = défilement plus lent)
    arrive: 0.65, // les carrés arrivent pendant la fin de l'approche de la page (fraction de la distance entre deux pages)
    stagger: 0.04, // décalage d'arrivée entre deux colonnes (fraction de l'arrivée)
    twist: true, // pendant le défilement horizontal, la mosaïque se courbe comme un tambour vertical (selon la vitesse)
    mobileGap: 6, // écart entre les carrés sur mobile (hors maquette), px
    // Halo en dégradé : chaque couleur devient celle de la palette selon sa clarté (du plus clair au plus
    // sombre), ex. ['#ffffff', '#41f373', '#000000']. Testé en blanc / vert / noir, écarté par le DA :
    // null = couleurs d'origine.
    glowPalette: null as string[] | null,
  },

  // Footer (maquette « Scroll » 9:22, frame 1440×1024) : à la fin du scroll. Les cartes (photos) empilées
  // s'envolent vers le haut et révèlent le texte ; une montagne de daruma remplace le trait rouge.
  // Positions en px de maquette ; y depuis le centre de l'écran (frame : centre à y = 512).
  footer: {
    reveal: 1.5, // scroll après l'arrêt du footer : les cartes arrivent, puis on les envoie (hauteurs d'écran)
    // Calques inversés par rapport à la maquette (demande du DA) : la photo 1 est au fond, la 4 devant.
    // En arrivant il n'y a rien ; au scroll, les cartes montent d'en bas une à une (1, 2, 3, 4), chacune
    // posée devant la précédente et un peu plus bas (les autres dépassent au-dessus, comme sur la maquette) ;
    // arrêt quand la pile est complète ; le scroll suivant les envoie toutes d'un coup (animation).
    // Timings en fractions de la zone du footer (reveal).
    cards: {
      w: 315,
      h: 442,
      tops: [-298, -309, -318, -327], // haut des cartes, de celle de devant à celle du fond (maquette)
      dx: 0.5,
      arrive: { start: 0.04, stagger: 0.16, duration: 0.2 }, // arrivée de la 1, puis des suivantes
      pause: 0.76 as number | null, // arrêt du scroll quand la pile est complète (null : pas d'arrêt)
      flyMs: 1100, // durée de l'envol de la pile (déclenché par le scroll qui suit l'arrêt)
      flyStagger: 0.06, // décalage entre les cartes qui s'envolent (fraction de l'envol), celle de devant d'abord
      enter: 1.1, // les cartes arrivent d'en bas (hauteurs d'écran)
      lift: 1.3, // hauteur de l'envol (hauteurs d'écran)
      rotateDeg: 8, // petite rotation en arrivant et en partant (alternée)
    },
    text: { top: -43, width: 692 }, // bloc de texte centré
    // Grand logo en bas, plein cadre : 1473×173 dans une frame de 1440, débordant de 46 px en bas.
    logo: { w: 1473, h: 173, bottom: -46, frame: 1440 },
    // Icône en haut à droite (retour en haut) : 38 px à gauche du bord droit du header (87,5 % + 120), 111 px du haut.
    symbol: { right: 38, top: 111, size: 20 },

    // Tas de daruma (demande du DA, à la place du trait rouge de la maquette) : il part du bas de l'écran
    // et monte entre 1/3 et 2/3 des lettres du grand logo, qu'il recouvre en partie.
    daruma: {
      url: '/models/daruma-lite.glb', // version allégée (npm run assets) : ils sont des centaines
      // Rouge du corps : absent du GLB (la texture ne contient que les coulures dorées) → posé dessous. À valider par le DA.
      red: '#d0202a',
      height: 28, // hauteur d'un daruma (px de maquette)
      mobileHeight: 24, // sur mobile (hors maquette) : le logo est petit ; avant 12, trop petits (retour du DA)
      heap: [1 / 3, 2 / 3] as [number, number], // haut du tas : entre 1/3 et 2/3 de la hauteur visible des lettres du logo
      mobileHeap: [0.6, 1] as [number, number], // mobile : les lettres sont minuscules, le tas monte plus haut (jusqu'en haut des lettres)
      waves: [[1.3, 1], [3.1, 0.6], [7.7, 0.3]] as [number, number][], // relief du tas : [ondulations sur la largeur, poids]
      spacing: 0.8, // écart entre deux colonnes de la pile (fraction de la largeur d'un daruma ; < 1 = ils se chevauchent)
      rowStep: 0.6, // écart entre deux daruma empilés (fraction de la hauteur) : celui du dessous cache le bas de l'autre
      depth: 0.3, // chaque daruma passe devant celui du dessus (recul, fraction de la hauteur)
      jitter: 0.2, // désordre de la pile (fraction de la taille)
      tiltDeg: 12, // dans la pile, ils penchent un peu au hasard (±)
      sink: 0.3, // le bas du tas est coupé par le bord de l'écran (fraction de la hauteur)
      scale: [0.85, 1.15], // taille tirée au hasard
      faceDeg: 90, // rotation qui tourne le visage (vers -X dans le GLB) face à l'écran
      yawDeg: 28, // orientation au hasard autour de la verticale (±)
      rock: { deg: 7, period: 1.6, below: 0.3 }, // culbutos ; ceux du dessous, coincés, bougent moins (below)
      // Laque éclairée par le studio : le rouge reste franc, des reflets blancs glissent dessus.
      look: { ambience: 'studio', key: [-0.4, 0.6, 1], ambient: 0.5, f0: 0.25, reflection: 1.6 },
    },

    // Plantes (demande du DA : « pousser tout doucement en mode blossom ») : des tiges vert flash sortent du tas
    // de daruma quand on arrive sur le footer ; leurs feuilles se déplient au passage du bourgeon, et une fleur
    // rose poison éclot au bout (ou la tige finit en vrille). Hautes sur les côtés, basses sous le texte.
    // Tailles en px de maquette, durées en secondes (src/scene/footerPlants.ts).
    plants: {
      count: 18, // tiges sur desktop
      mobileCount: 8,
      // Mobile (avant : tout à 55 %, trop petit, retour du DA) : tiges, feuilles et fleurs à 90 % de la taille
      // desktop, et des tiges plus hautes (toujours sous le texte).
      mobileScale: 0.9,
      mobileHeight: [120, 280] as [number, number],
      green: '#41f373', // tiges, feuilles, cœurs des fleurs
      pink: '#ff1fb4', // pétales (rose poison)
      stem: [3.4, 1.1] as [number, number], // rayon de la tige à la base et au bout
      height: { center: [70, 190], sides: [320, 660] }, // hauteur au-dessus du tas : sous le texte, et sur les côtés
      clear: 400, // demi-largeur de la zone sous le texte, où les plantes restent sous lui
      textGap: 36, // marge entre le haut des plantes du centre et le bas du texte
      top: 150, // les plus hautes s'arrêtent à cette distance du haut de l'écran
      start: 0.5, // elles commencent à pousser quand le footer est à moitié arrivé (fraction de la hauteur d'écran restant à monter)
      grow: [7, 12] as [number, number], // durée de pousse d'une tige (tirée au hasard ; les grandes poussent plus longtemps)
      delay: [0, 2.5] as [number, number], // départs échelonnés
      leaves: [3, 6] as [number, number], // feuilles par tige
      leafSize: [16, 30] as [number, number], // longueur d'une feuille
      flower: 0.7, // part des tiges qui finissent en fleur (les autres en vrille)
      flowerSize: [30, 52] as [number, number], // diamètre d'une fleur ouverte
      sideFlower: 0.3, // part des feuilles qui ont une petite fleur à côté
      bloom: 2.2, // durée d'éclosion d'une fleur
      sway: { deg: 2.2, period: 6 }, // balancement autour du pied (on twos)
      // Laque éclairée par le même HDRI que les curseurs et la pluie (reflets vert-bleu).
      look: { ambience: 'chrome', key: [-0.4, 0.6, 1], ambient: 0.45, f0: 0.25, reflection: 1.4 },
    },
  },

  // Page About (src/about/aboutView.ts, à l'adresse /about ; maquette ABOUT 148:58, frame 1440×1024). À
  // l'ouverture, les 4 photos du footer montent et s'empilent au centre (sans réagir au scroll), puis le trait
  // de la frise se dessine de gauche à droite : points, traits verts et textes apparaissent à son passage.
  // Au survol d'une étape, son minicase remplace la photo de devant ; les étapes du haut (sans description)
  // ouvrent aussi un carré vert qui les explique. Positions en px de maquette depuis le centre de l'écran
  // (frame : x 720, y 512) ; durées en secondes.
  about: {
    cards: {
      w: 315,
      h: 442,
      tops: [-206, -217, -226, -235], // haut des cartes, de celle de devant à celle du fond (maquette : 306, 295, 286, 277)
      dx: 0.5,
      start: 0.15, // arrivée de la première carte
      stagger: 0.22, // écart entre deux cartes
      duration: 0.9, // montée d'une carte
      enter: 1.1, // elles arrivent d'en bas (hauteurs d'écran)
      rotateDeg: 8, // petite rotation en arrivant (alternée), comme au footer
    },
    early: 244, // « YOU’RE HERE EARLY » : haut du texte (maquette : 756), centré sous la pile, en ExtraBold (DA)
    // Le trait part un peu après la dernière carte et traverse l'écran ; chaque étape apparaît à son passage.
    line: { delay: 0.1, duration: 1.8 },
    caseFade: 0.15, // fondu du minicase sur la photo de devant
    // Carré vert des étapes du haut (capture du DA, sans échelle : ramenée à un texte de 12 px, comme leurs
    // titres) : coin bas-droit sur le coin haut-gauche du titre, texte centré en hauteur.
    note: { w: 120, h: 98, padX: 7, size: 12, leading: 0.91 },
    // Mobile (hors maquette) : la pile en haut, réduite pour tenir ; la frise en bande qui défile au doigt, sans
    // le trou de la pile (les étapes de droite se rapprochent de stackGap px).
    mobile: { top: 64, lineFromBottom: 210, stackGap: 359 },

    // Scroll de la page (src/about/aboutScroll.ts) : About 1 en haut, About 2 en bas (les deux arrêts), la frise
    // des logos passe entre les deux. Même inertie que l'accueil (works.smooth), libre entre les deux.
    // Distance de About 1 à About 2 : au plus juste (demande du DA : moins de blanc entre les pages et la frise) ;
    // la frise reste juste hors de l'écran sur l'une et l'autre, à bandGap px du bord, et n'apparaît qu'en passant.
    bandGap: 24,

    // Frise des logos (demande du DA) : toutes les marques du pong, en noir (DA ; d'abord en vert), qui défilent toutes seules vers la
    // gauche et accélèrent quand on scrolle. Même surface d'encre pour tous (comme la balle du pong : un logo fin
    // a un cadre plus grand qu'un aplat plein), dans les limites de taille. Px de maquette.
    band: {
      ink: 2600, // surface d'encre d'un logo (px²)
      inkPow: 0.85,
      max: [230, 58] as [number, number], // largeur et hauteur max d'un logo
      gap: 110, // écart entre deux logos
      speed: 55, // défilement tout seul (px/s)
      boost: 0.8, // en plus, par px/s de scroll vertical (dans un sens comme dans l'autre)
      mobileScale: 0.7, // logos et écarts sur mobile (hors maquette)
    },

    // About 2 (maquette ABOUT 2 149:91) : le texte, centré (haut du titre et du texte depuis le centre de l'écran :
    // maquette 322 et 350), lignes de la maquette.
    text2: { title: -190, body: -162 },

    // Montagne 3D (src/scene/aboutScene.ts ; demande du DA : « le mont Fuji… dans le même style que les fleurs », à
    // la place du croquis rouge) : laque vert flash, sommet enneigé rose poison, comme les tiges et les fleurs ; elle
    // tourne doucement sur elle-même (on twos). Silhouette du croquis : plateau du sommet 68 px sous le texte, de
    // 221 px de large ; pentes creusées jusqu'aux coins du bas de l'écran. Les fleurs du footer y poussent. Le dock
    // s'efface sur About 2, comme au footer (la pente passerait dessus).
    fuji: {
      gap: 68, // du bas du texte au plateau du sommet (maquette : 531 → 599)
      top: 110, // demi-largeur du plateau (maquette : 605 → 826)
      base: 1, // demi-largeur de la base au bas de l'écran (× la demi-largeur de l'écran) : les coins, comme le croquis
      curve: 1.5, // creux des pentes : profil exponentiel relevé sur le croquis (moyenne de ses deux pentes)
      crater: 10, // creux du cratère (px)
      depth: 0.45, // aplatie en profondeur (vue de face, la silhouette reste celle du croquis)
      ridges: 26, // ravines autour du cône
      ridgeDepth: 0.06, // profondeur des ravines (part du rayon)
      snow: 0.7, // la neige (rose) commence à cette hauteur (part de la montagne), plus bas dans les ravines
      snowStreak: 0.16, // de combien elle descend dans les ravines
      spinPeriod: 120, // un tour (s)
      green: '#41f373',
      pink: '#ff1fb4',
      look: { ambience: 'chrome', key: [-0.4, 0.6, 1], ambient: 0.45, f0: 0.25, reflection: 1.4 },
      // Fleurs : pieds cachés sous la crête ; pas sur le plateau (± clear px). Déjà poussées aux trois quarts à la
      // première arrivée (headStart, demande du DA : sur About seulement, pas au footer) : elles finissent de pousser.
      plants: { seed: 47, sink: 14, clear: 60, headStart: 0.75 },
      // Mobile (hors maquette) : mêmes proportions que le croquis (hauteur = 0,59 × demi-largeur de la base), plus
      // large que l'écran ; plateau plus étroit.
      mobile: { top: 66, base: 0.95, aspect: 0.59 },
    },
  },

  // Page Projects (/projects ; src/projects/projectsView.ts pour le texte et les fruits cliquables,
  // src/scene/projectsScene.ts pour la 3D ; croquis Figma CASE 169:68, frame 1440×1024 ; demande du DA, décembre
  // 2026) : un grand arbre 3D vert, cousin du Fuji d'About 2 (même laque, mêmes fleurs), dont les 5 fruits sont les
  // cases. Positions en px de maquette depuis le centre de l'écran (x vers la droite, y vers le bas), à l'échelle
  // --u ; durées en secondes. Tout est calculé, rien à charger (sauf les chiffres 3D, déjà ceux de l'accueil).
  projects: {
    // Arbre (3e version, retour du DA : « l'arbre est archi pas organique », photo d'un vrai arbre à l'appui ; « la
    // séparation entre les branches et les troncs doit se faire de manière organique ») : un tronc presque droit qui
    // sort du bas de l'écran ; au-dessus, la ramure pousse vers le feuillage et se divise d'elle-même, peu à peu
    // (colonisation de l'espace, src/scene/treeSkeleton.ts) ; épaisseurs du modèle des tuyaux. Le gros bois est une
    // seule surface en chrome, chaque branche fondue dans celle qui la porte (src/scene/woodMesh.ts) ; les fines
    // branches sont des tubes. Feuilles en laque verte au bout des fines branches, quelques fleurs roses. Le fond de
    // l'arbre pâlit vers le blanc (profondeur). Silhouette du croquis ; le haut juste sous le header.
    tree: {
      top: 88, // rien au-dessus (px de maquette depuis le haut de l'écran) : juste sous le header
      // La couronne (CROWN dans projectsScene.ts, pour l'écran de référence 1512×949) s'étire sur un écran plus haut, au
      // plus de stretch (pas en largeur : « un peu trop horizontal ») ; dock : sur ordinateur, rien à moins de tant de
      // px de l'horloge et du music player.
      stretch: 1.3,
      dock: 50,
      // Zoom (retour du DA : « beaucoup plus zoomé, je veux voir que la fin du tronc ») : l'arbre est calculé comme avant,
      // puis agrandi zoom fois ; bottom : le point de l'arbre (px sous le centre, avant zoom) qui tombe en bas de l'écran
      // (la fourche est à trunk.fork). Les fruits, leur taille et le texte ne bougent pas. { zoom: 1, bottom: 474.5 } :
      // l'arbre entier, comme avant.
      zoom: { zoom: 1.8, bottom: 360 },
      mobileZoom: { zoom: 1.5, bottom: 320 },
      // Le header (et sur mobile l'horloge et le music player) passe au-dessus de l'arbre zoomé, sur une brume blanche :
      // [blanche (amount) jusqu'à tant de px du bord, plus rien à tant de px].
      edge: { amount: 0.82, top: [62, 150] as [number, number], mobileBottom: [96, 190] as [number, number] },
      // Tronc (retour du DA : « fais partir l'arbre de plus bas, fais-le grandir », « un côté un peu grandiose ») : il
      // monte presque droit du bas de l'écran (x : px à droite du centre) jusqu'à sa première fourche (fork : px sous
      // le centre de l'écran), bas et massif ; r : rayon à la fourche et en bas ; z : profondeur. open : sous la
      // couronne, une voûte où rien ne pousse, autour de la fourche et du tronc (à partir de open[0] px sous la
      // fourche, négatif : au-dessus ; demi-largeur open[1], + open[2] par px vers le bas) : on y voit les grosses
      // branches monter, et le bas de la couronne remonte vers le tronc, comme sur la photo du DA.
      // (retour du DA : « zoome un peu dedans » : tronc, racines, bois, feuilles ~15 % plus gros qu'à la 4e version)
      trunk: { x: 18, fork: 290, z: -190, r: [50, 68] as [number, number], open: [-150, 105, 0.85] as [number, number, number] },
      // Racines : au pied du tronc, des contreforts qui s'évasent vers le bas de l'écran et s'y
      // enfoncent, fondus dans le tronc : [écart au bout (px), profondeur au bout (px), départ au-dessus du bas de
      // l'écran (px), rayon au départ (px)].
      roots: [
        [-178, 16, 122, 34],
        [182, -9, 116, 34],
        [-78, 90, 90, 22],
        [96, -90, 96, 25],
        [38, 96, 72, 18],
      ] as [number, number, number, number][],
      // (sur mobile, plus petites : elles restent entre l'horloge et le music player)
      mobileRoots: [
        [-62, 8, 54, 13],
        [64, -6, 50, 13],
        [24, 40, 36, 9],
      ] as [number, number, number, number][],
      mobileTrunk: { x: 14, fork: 262, z: -150, r: [18, 25] as [number, number], open: [-30, 36, 0.8] as [number, number, number] },
      clear: [226, 58] as [number, number], // demi-largeur et demi-hauteur de la zone du texte : rien devant (desktop)
      mobileClear: [160, 64] as [number, number],
      // Pousse : points semés dans la silhouette, pas (px), distance où un point est atteint, rayon d'attraction,
      // montée des branches, hasard de chaque pas, hauteur sous la fourche où le tronc donne encore des branches,
      // lissage du tracé. Réglages [au haut du tronc, au loin, à tant de px de bois de là] : up, la montée ; split, le
      // bois au moins entre deux divisions (sinon la ramure part en éventail) ; angle, l'écart au plus d'une branche qui
      // part avec le bois qui la porte ; turn, le virage au plus à chaque pas (le gros bois courbe doucement) (degrés) ;
      // minAngle : écart au moins avec la suite du bois.
      grow: {
        points: 1700, step: 9, kill: 32, influence: 150, wander: 0.25, sprout: 120, smooth: 4, minAngle: 28,
        up: [1.0, 0.0, 520] as [number, number, number],
        split: [100, 20, 520] as [number, number, number],
        angle: [26, 50, 340] as [number, number, number],
        turn: [3, 18, 520] as [number, number, number],
      },
      mobileGrow: {
        points: 560, step: 6, kill: 20, influence: 90, wander: 0.25, sprout: 70, smooth: 4, minAngle: 28,
        up: [1.0, 0.0, 260] as [number, number, number],
        split: [54, 14, 260] as [number, number, number],
        angle: [26, 50, 180] as [number, number, number],
        turn: [3, 18, 260] as [number, number, number],
      },
      // Bois : rayon des bouts (px) ; union douce aux raccords (× le rayon de la branche qui part : le col) ; au-dessus
      // de rMesh px de rayon, une seule surface maillée en voxels de voxel px (en dessous : des tubes) ; cannelures du
      // tronc (part du rayon ; 0 : plus fines que les voxels, elles crénelaient) ; taper : le bois s'affine au plus de
      // tant de px par px (pas de marche aux divisions) ; collar : le col au pied d'une branche (part de son rayon en plus).
      wood: { tip: 1.5, blend: 0.7, rMesh: 5, voxel: 2.5, mobileVoxel: 1.5, flute: 0, taper: 0.12, collar: 0.1 },
      seed: 41, // le hasard de l'arbre (un autre nombre, un autre arbre)
      clump: { radius: 39, twigs: 0 }, // au bout des fines branches : rameaux en éventail (longueur, nombre + 0 ou 1)
      // Feuilles : écart le long des fines branches, longueur (px), feuilles du bouquet au bout ; tips : elles
      // poussent sur les branches qui ne portent plus que tips bouts.
      leaves: { spacing: 13, size: [26, 39] as [number, number], mobileSize: [17, 26] as [number, number], tip: 4, tips: 1 },
      flowers: 0.1, // part des rameaux qui finissent aussi par une fleur rose
      flutter: 0.12, // les feuilles frémissent (radians, on twos)
      fog: { near: 150, far: 420, amount: 0.25 }, // le fond pâlit vers le blanc (profondeur derrière l'écran, px)
      // Derrière le texte, le feuillage continue mais recule et pâlit dans une brume blanche (le texte reste lisible) :
      // amount au centre, fondu sur feather px autour de la zone du texte (clear).
      haze: { amount: 0.32, feather: 70, mobileFeather: 48 },
      // Une petite brume aussi derrière chaque chiffre (le chrome vert se perdait dans les feuilles) : rayon (× la
      // taille du chiffre), fondu (px), force.
      digitHaze: { radius: 0.55, feather: 14, amount: 0.62 },
      bark: 'chrome' as const, // reflets du tronc et des branches (voir ambiences : le chrome des curseurs)
      look: { ambience: 'chrome', key: [-0.4, 0.6, 1], ambient: 0.4, f0: 0.35, reflection: 1.8 } as const, // laque des feuilles
      back: { color: '#e4fff0', mix: 0.4 }, // revers des feuilles, plus pâle
      sway: { deg: 0.5, period: 7 }, // balancement de l'arbre autour du pied du tronc (on twos)
      mobileScale: 0.78, // silhouette sur mobile (× celle du desktop) : on en voit le centre
    },
    // Arrivée, à chaque ouverture (2,5 s) : le tronc monte, les branches poussent du tronc vers les bords (tout est
    // poussé à `branches` s), les feuilles et les fleurs s'ouvrent au passage, puis les fruits poussent.
    // ring : durée d'ouverture d'un anneau de branche ; pop : d'une feuille ; fruits : [début, fin].
    intro: { branches: 1.9, ring: 0.2, pop: 0.38, fruits: [1.8, 2.5] as [number, number] },
    green: '#41f373', // feuilles, tiges, coulures des fruits
    pink: '#ff1fb4', // peau des fruits, pétales
    red: '#c4001c', // la trace de bisou (Take Care), en rouge à lèvres brillant
    asphalt: '#141414', // le circuit (F1)
    // Fruits (retour du DA : « des pommes avec des peaux d'orange », « le côté rugueux de l'orange mais en chromé,
    // apporte un peu de profondeur », plus petits ; puis « moins boule de Noël ») : une pomme en laque rose satinée,
    // un peu chromée, la peau couverte de pores (carte de normales calculée une fois, src/scene/peel.ts) avec leur
    // ombre ; queue en chrome, une feuille. Chacun pend d'un petit pédoncule parti de la branche la plus proche.
    fruit: {
      size: 45, // diamètre (px de maquette ; retour du DA : « les oranges en plus petit, genre ×0,7 » : avant 64)
      mobileSize: 32,
      z: -64, // profondeur (px) : devant le feuillage
      stem: 0.36, // longueur de la queue (× le diamètre)
      leaf: 0.5, // la feuille sur la queue (× le diamètre)
      swing: { deg: 3.5, period: 3.6 }, // chacun se balance sous sa queue (on twos)
      spin: 10, // un tour (s) pour le NDA en mosaïque (particularité en attente)
      wobble: 14, // ils oscillent sur eux-mêmes de ± wobble degrés : les reflets glissent sur les pores
      digit: 19, // le chiffre entouré à côté (px) : la taille de ceux des pages projets
      // La peau (retour du DA : « moins boule de Noël ») : une laque rose satinée, avec 35 % de chrome (metal) ; reflets
      // du studio doux fruitSatin (voir ambiences).
      skin: { ambience: 'fruitSatin', key: [-0.45, 0.6, 0.9], ambient: 0.42, f0: 0.3, reflection: 1.2, metal: 0.35 } as const,
      // Forme : hauteur / largeur, plus large en haut qu'en bas, creux de la queue (profondeur, largeur en radians),
      // petit creux en bas, cinq bosses vers le bas.
      apple: { squash: 0.93, shoulder: 0.11, top: 0.3, topWidth: 0.4, bottom: 0.04, bottomWidth: 0.26, lobes: 0.022 },
      // Peau d'orange : écart des pores (× le rayon), profondeur (× le rayon), largeur (× l'écart), pores fins (écart,
      // profondeur), ombre au fond des pores, ombre du creux de la queue, texels ; shadow : force de l'ombre.
      peel: {
        spacing: 0.12,
        depth: 0.009, // (avant 0,012 : « réduis un peu la texture peau d'orange »)
        width: 0.42,
        fine: [0.045, 0.0022] as [number, number],
        ao: 0.38,
        cavity: 0.45,
        size: [512, 256] as [number, number],
        shadow: 1,
      },
      // Laque du bisou (particularité en attente) : éclairage de studio.
      look: { ambience: 'studio', key: [-0.4, 0.6, 1], ambient: 0.5, f0: 0.15, reflection: 1.1 } as const,
    },
    // Particularités des fruits (circuit F1, ver de BTSO, chaînette de Longtemps, bisou de Take Care, NDA en
    // mosaïque) : en attente (DA : « pour l'instant des pommes », « on verra plus tard pour les animations »).
    extras: false,
    // Les 5 fruits, dans l'ordre des numéros. pos : centre ; mobile : centre sur mobile (402 px de large) ;
    // digit : où est le chiffre ; card : vers où s'ouvre le carré au survol (coin contre coin).
    fruits: [
      { id: 'formula-one', pos: [-326, -24], mobile: [-104, -176], digit: 'top-left', card: 'bottom-left' },
      { id: 'btso', pos: [-26, -225], mobile: [20, -206], digit: 'top-right', card: 'bottom-left' },
      { id: 'longtemps', pos: [305, -114], mobile: [118, -158], digit: 'top-left', mobileDigit: 'top-right', card: 'top-right' },
      { id: 'take-care', pos: [-323, 344], mobile: [-108, 192], digit: 'top-left', card: 'top-right' },
      { id: 'nda', pos: [480, 208], mobile: [112, 214], digit: 'top-right', card: 'top-left' },
    ] as { id: string; pos: [number, number]; mobile: [number, number]; digit: Corner; mobileDigit?: Corner; card: Corner }[],
    // Survol : le fruit brille (lueur qui respire, halo rose flou), grandit un peu ; une miniature s'ouvre à côté.
    hover: { scale: 1.08, halo: 2.4, breathe: 2.2, ease: 6 },
    // La miniature (demande du DA : « plus grosses et horizontales ») : 16:9, coin contre coin avec le fruit (px de
    // maquette). Sur mobile, plus petite, centrée sous le texte (son haut à mobileTop px sous le centre de l'écran : le
    // plus long texte finit 60 px sous le centre) : au coin de son fruit, elle couvrait un autre fruit. Vidéos : CARDS
    // dans scripts/optimize-assets.mjs.
    card: { size: [240, 135] as [number, number], mobileSize: [176, 99] as [number, number], mobileTop: 66 },
    // Texte du centre : taille et négatif des textes des projets (--ptext-size), 480 px au plus (il ne touche
    // jamais un fruit) ; fondu flou au changement ; en quittant un fruit, petit délai avant le retour au texte de
    // repos (pas de clignotement).
    text: { width: 480, mobileWidth: 353, fade: 0.2, blur: 6, leave: 0.25, appear: 1.6 },
    nda: { mosaic: 16, area: 1.9 }, // NDA : rendu dans une cible de 16 × 16, agrandie sans lissage (× le diamètre)
    // F1 : un circuit autour du fruit, comme l'anneau de Saturne (le rythme de ses virages vient du tracé de Monaco),
    // asphalte, vibreurs rouges et blancs, ligne de départ en damier ; une petite F1 blanche en fait le tour.
    // radius, width : rayon (milieu de la piste) et largeur (× le rayon du fruit) ; tilt : inclinaison (degrés) ;
    // lap : un tour (s) ; kerbs : couleurs des vibreurs.
    track: { radius: 1.42, width: 0.26, tilt: [24, 9] as [number, number], lap: 4.5, kerbs: ['#e8001c', '#ffffff'] as [string, string] },
    // BTSO : trois trous de ver (rayon en radians) ; un ver vert, en anneaux, en sort toutes les 1,8 à 3,6 s (et au
    // survol), se tortille, puis rentre. length : sa longueur dehors (× le rayon du fruit).
    worm: { hole: 0.2, every: [1.8, 3.6] as [number, number], out: 2.4, length: 0.62 },
    // Longtemps : chaînette en chrome argent (elle ressort sur le vert et le rose), maillons, longueur et petite boule
    // au bout (× le diamètre).
    chain: { links: 10, length: 1.0, pendant: 0.065, ambience: 'studio' as const },
    shake: { deg: 16, duration: 0.9 }, // clic sur un fruit pas mûr : il se secoue sur sa tige
  },

  // Pages case (/projects/formula-one, /projects/longtemps ; src/cases/). Positions en px de maquette : la maquette
  // Longtemps fait 1440 de large, on la centre à l'écran à l'échelle --u (comme l'accueil).
  cases: {
    // Longtemps en avant-première (demande du DA) : toute la page floutée sauf les textes (blur : px de maquette), les
    // images finales ne s'ouvrent plus, et un panneau vert « OUT JANUARY 15/01 » au centre de l'écran, dessiné comme le
    // bouton « PROJET + ». false : la page en clair.
    teaser: { longtemps: true, blur: 22 },
    // FORMULA ONE (draft du DA, F1.png, 1440 × 18 121) : grille de 8 colonnes de 143,125 px (gouttière 25) dans le grand
    // cadre, colonne du récit = colonnes 2 à 7. Écarts réguliers (demande du DA : « uniformise les marges et les
    // espacements »), px de maquette : tight (légende sous un visuel, rangées d'une grille), label (petit titre → son
    // visuel), head (titre de section → contenu, texte → visuel, deux blocs de texte), list (lignes des logos), sub
    // (entre deux parties), section (entre deux sections), panel (haut du panneau sombre → premier texte), end (fin).
    f1: {
      // bar / group : entre deux bandes de couleur, entre deux groupes de bandes ; grid : mosaïque des mockups.
      space: { tight: 16, label: 32, head: 48, list: 80, sub: 160, section: 240, panel: 200, end: 160, bar: 10, group: 30, grid: 25 },
      panel: { color: '#111111', radius: 26 }, // panneau sombre (couleur et coins du draft)
      posters: { step: 420 }, // px de scroll par affiche : la page s'arrête, les trois affiches montent une à une
      vimeo: 'https://player.vimeo.com/video/1173575369', // « THE WHOLE SHOW » : la vidéo de l'ancien case
    },
    // Photos de référence trouvées sur le web (Longtemps, case/refs/) : true les affiche toutes, false les masque toutes.
    // Masquées, aucune ne part dans public/ (relancer npm run assets cases après un changement) ; les autres images
    // gardent leur place, sans case vide.
    refs: false,
    frame: { x: 61, y: 135, w: 1320, h: 749 }, // grand cadre vidéo du haut (maquette Longtemps)
    anchor: 509.5, // au départ, le milieu du grand cadre est au milieu de l'écran (comme les pages de l'accueil)
    button: { y: 946 }, // bouton « PROJET + » sous le cadre (maquette Longtemps : 62 px sous le cadre)
    // Fin de page : le cadre de fin (Longtemps : le précase, lien vers la chaîne YouTube), les crédits, les liens.
    end: { gap: 54, credits: 62, links: 40, bottom: 160 },
    reveal: { from: 0.94, duration: 0.8, rise: 26, stagger: 0.05 }, // apparition des images dispersées (haut à 94 % de l'écran)
    trace: { from: 0.9, to: 0.3 }, // le logo se trace pendant que son milieu passe de 90 % à 30 % de la hauteur de l'écran
    neon: { at: 0.72 }, // le néon s'allume quand son milieu passe à 72 % de l'écran (se rallume à chaque passage)
    swing: { amplitude: 2.2, period: 2.6, kick: 0.0045, spring: 9, damping: 1.4, max: 9 }, // porte-clés (degrés, s)
    tremble: { fps: 12, move: 0.7, turn: 0.45 }, // croquis « on twos » : 12 poses par seconde, px de maquette et degrés
    plans: { from: 0.95, to: 0.5, stagger: 0.09, blink: 1.2 }, // plans tracés (de gauche à droite), caméras qui clignotent (s)
    // Take Care : les traits verts des annotations du feed se tracent (l'un après l'autre) pendant que le milieu du
    // téléphone passe de 90 % à 45 % de la hauteur de l'écran.
    callouts: { from: 0.9, to: 0.45, stagger: 0.12 },
    // Page NDA (src/cases/nda.ts) : bouillie de pixels floue qui bouge. cells : pixels sur la largeur ; scale : taille
    // des plaques (plus petit = plus grandes) ; speed : vitesse du bruit ; fps : cadence des pixels ; spread : étale
    // les couleurs ; blur : flou (px de maquette) ; colors : les couleurs de la mosaïque du NDA (vignette de l'arbre).
    nda: {
      cells: 48,
      mobileCells: 18,
      scale: 0.16,
      speed: 0.35,
      fps: 12,
      spread: 1.9,
      blur: 7,
      colors: ['#c9128a', '#ff1fb4', '#ff6fcf', '#41f373', '#2bd65d'],
    },
    finals: { slide: 80 }, // les 4 rangées de fin glissent en sens opposés (px de maquette, de part et d'autre)
    lightbox: { veil: 0.6, blur: 14, margin: 60 }, // agrandissement au clic (comme le voile du Mail)
    // Mobile (hors maquette) : récit centré, images sur 2 colonnes (Longtemps garde son côté dispersé).
    mobile: { margin: 20, gap: 14, column: 0.5, text: 12, scatter: 0.55 },
  },

  // « MAIL COPIED » (clic sur Mail : l'adresse est copiée) : tout l'écran s'assombrit et se floute, une
  // enveloppe 3D façon PS3 tourne au centre (src/scene/mailEnvelope.ts), avec un halo flou, et « MAIL COPIED »
  // dessous, qui se dissout en se floutant (src/ui/mailToast.ts).
  mail: {
    duration: 2000, // ms, de l'arrivée du voile à son départ (avant : 1 s ; demande du DA : « deux fois plus longtemps »)
    veil: { dark: 0.6, blur: 14 }, // voile : noir à 60 % (le texte en négatif y sort vert flash), flou de 14 px de maquette
    size: 90, // hauteur de l'enveloppe (px de maquette ; elle fait 1,5 fois plus large)
    lift: 0, // au-dessus du centre de l'écran (px de maquette) : 0 = pile au centre (demande du DA) ; le texte est dessous
    spinPeriod: 0.9, // secondes par tour
  },

  // Popup « Brands » (src/ui/brands.ts, demande du DA) : un pong sur un terrain de foot, le case vidéo en fond
  // (avec son halo), lignes en blanc translucide. Le joueur (raquette verte, à droite ; en bas sur mobile) suit
  // la souris ou le doigt, l'adversaire (rose) joue seul. La balle est un logo de marque en blanc négatif, qui
  // change à chaque rebond (raquette ou mur) ; le terrain s'incline un peu vers elle. Raté : « YOU LOST ».
  // Tailles en px de maquette, vitesses en longueurs de terrain par seconde.
  // Négatifs (textes des projets et des magazines, pong, « MAIL COPIED », « YOU LOST ») : au lieu du négatif pur
  // (gris sur du gris quand le fond est gris), un dégradé blanc → vert → noir plus tranché (demande du DA,
  // src/ui/tint.ts) : blanc sur le sombre, vert flash sur le gris foncé, noir sur le clair.
  negative: {
    contrast: 2.5, // pente : 1 = négatif pur ; plus haut = plus tranché (moins de gris entre le blanc et le noir)
    green: 0.4, // clarté du fond (0 noir, 1 blanc) où le texte est vert flash pile
    color: '#41f373', // la teinte du dégradé
  },

  brands: {
    player: '#41f373', // raquette du joueur (vert flash)
    cpu: '#ff1fb4', // raquette de l'adversaire (rose poison)
    lines: 'rgba(255, 255, 255, 0.6)', // lignes du terrain, en transparence sur la vidéo
    // Le terrain s'incline vers la balle (degrés max le long et en travers ; ease : vitesse du suivi ;
    // perspective en px de maquette).
    tilt: { along: 7, cross: 4, ease: 3, perspective: 1800 },
    lostTilt: 14, // perdu : la photo de Chaewon s'incline vers la souris (degrés max)
    // Fond ultra flou : la vidéo réduite à `size` px de large, floutée de `radius` px, puis agrandie au terrain ;
    // plus contrastée et saturée, et à `opacity` sur le blanc (demande du DA : les logos en négatif ressortent mieux).
    blur: { size: 48, radius: 2.5, contrast: 1.25, saturate: 1.3, opacity: 0.5 },
    // Taille du logo-balle : même surface d'encre pour tous (px de maquette²), quel que soit son format et qu'il
    // soit plein (IKEA) ou fin (Moët Hennessy). inkPow < 1 : les logos très fins sont un peu moins agrandis.
    ballInk: 1500,
    inkPow: 0.85,
    ballMax: [190, 80] as [number, number], // largeur et hauteur max du logo-balle
    mobileBall: 0.6, // logo-balle sur mobile (× la taille desktop)
    paddle: { length: 120, thickness: 10, inset: 26 }, // raquettes ; inset : écart avec la ligne de fond
    mobilePaddle: 0.7, // raquettes sur mobile (× la taille desktop)
    line: 2, // épaisseur des lignes du terrain
    speed: 0.6, // vitesse de départ de la balle
    speedUp: 1.06, // accélération à chaque frappe
    maxSpeed: 1.4, // vitesse max (× la vitesse de départ)
    maxAngle: 55, // angle max au renvoi (degrés), selon l'endroit où la balle touche la raquette
    cpuSpeed: 0.95, // vitesse max de la raquette adverse (largeurs de terrain par seconde)
    cpuError: 0.4, // erreur de visée de l'adversaire (× longueur de raquette) : il rate parfois
    serveDelay: 0.8, // pause avant le service, après un point (s)
  },

  // Apparitions de projets en fond (desktop uniquement) : des vignettes surgissent au hasard
  // sur la page, vivent ~1 s en rétrécissant, puis disparaissent.
  trail: {
    manifest: '/work/thumbs/manifest.json', // généré par npm run assets
    interval: { min: 280, max: 640 }, // ms entre deux apparitions, tiré au hasard
    lifeMs: 2000, // durée de vie d'une vignette
    size: { min: 90, max: 120 }, // largeur en px de maquette, tirée au hasard
    endScale: 0.8, // taille relative en fin de vie
    // Zones évitées, en px de maquette depuis les bords (header en haut, dock en bas).
    safe: { top: 100, bottom: 130, side: 61 },

    // Alignement sur la grille Figma (8 colonnes). Valeurs mesurées sur le croquis, à confirmer.
    snapToGrid: false,
    grid: {
      columns: 8,
      margin: 60, // marge gauche / droite
      gutter: 20, // espace entre colonnes
      top: 61, // haut de la première rangée
      rowHeight: 135,
      rowGutter: 20,
    },
  },
} as const;
