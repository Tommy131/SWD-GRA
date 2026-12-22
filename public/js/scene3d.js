// 3D-Bühne: Fahrzeug mit Cockpit (Lenkradtasten, Pedale, Schalthebel, Kombiinstrument),
// Landstraße/Autobahn und Röntgenansicht der Steuergeräte mit Signalfluss.
// Das Fahrzeug steht im Ursprung, die Umgebung bewegt sich (Fahrtrichtung −z).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createCluster } from './cluster.js';
import { TEXTE, anzeigeText } from './variante.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WHEEL_C = V(-0.37, 0.98, -0.38); // Lenkradmitte
const WHEEL_TILT = -0.36;
const LIFT = -0.325; // Höhe des Fahrzeug-Koordinatensystems: der Fahrerplatz des Modells liegt tief
const CAR_X = 0.37; // der Fahrer sitzt im Modell mittig; so steht das Auto mittig in der Spur
const BEHIND = 240; // so weit hinter dem Fahrzeug bleibt die Umgebung stehen (m)

export const CAMERAS = {
  fahrer: { pos: V(-0.37, 1.31, 0.3), target: V(-0.37, 1.02, -3), fov: 64, label: 'Fahrersicht' },
  lenkrad: { pos: V(-0.31, 1.15, 0.1), target: V(-0.37, 0.98, -0.4), fov: 44, label: 'Lenkradtasten' },
  tacho: { pos: V(-0.37, 1.33, -0.36), target: V(-0.37, 1.05, -0.6), fov: 60, label: 'Kombiinstrument' },
  pedale: { pos: V(-0.02, 0.98, -0.05), target: V(-0.36, 0.52, -0.86), fov: 58, label: 'Pedale und Schalthebel' },
  aussen: { pos: V(-4.3, 2.0, 6.6), target: V(-0.37, 0.9, 0.0), fov: 42, label: 'Außenansicht', sway: 1 },
  system: { pos: V(4.6, 4.3, 3.2), target: V(0, 0.7, -0.75), fov: 44, label: 'Systemarchitektur', xray: 1, sway: 0.35 },
  orbit: { pos: V(-0.37, 2.2, 7), target: V(-0.37, 0.85, 0.3), fov: 40, label: 'Rundumsicht', orbit: 1 },
};

for (const c of Object.values(CAMERAS)) {
  c.pos.x += CAR_X;
  c.target.x += CAR_X;
  c.pos.y += LIFT;
  c.target.y += LIFT;
}

// Steuergeräte (Röntgenansicht) – Positionen im Fahrzeug
const ECUS = {
  fsg: { pos: V(0.05, 0.56, -0.62), label: V(1.25, 1.55, 0.55), color: 0x3ad1ff, title: 'Funktions-Steuergerät', size: 0.2 },
  lenkrad: { pos: V(-0.37, 1.02, -0.36), label: V(-1.35, 2.0, 0.35), color: 0xa78bfa, title: 'Lenkrad', size: 0.1 },
  bremse: { pos: V(0.6, 0.72, -1.55), label: V(1.55, 1.45, -2.2), color: 0xff5a4f, title: 'Bremse', size: 0.14 },
  getriebe: { pos: V(0.0, 0.42, -1.2), label: V(0.95, -0.1, -1.0), color: 0xf5b942, title: 'Getriebe', size: 0.15 },
  motor: { pos: V(-0.35, 0.78, -1.8), label: V(-0.9, 1.65, -3.1), color: 0x35d07f, title: 'Motor', size: 0.18 },
  anzeige: { pos: V(-0.37, 1.05, -0.64), label: V(-1.45, 2.15, -1.25), color: 0x38bdf8, title: 'Anzeige (Tacho)', size: 0.1 },
};
const LINKS = [
  { from: 'lenkrad', dir: 'in' },
  { from: 'bremse', dir: 'in' },
  { from: 'getriebe', dir: 'in' },
  { from: 'motor', dir: 'out' },
  { from: 'anzeige', dir: 'out' },
];

export class Stage {
  constructor(container, { record = false } = {}) {
    this.container = container;
    this.record = record;
    this.time = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: record, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(record ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels-layer';
    container.appendChild(this.labels.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.02, 900);
    this.camState = { from: null, to: 'fahrer', t: 1, dur: 2.2 };
    this.camPos = CAMERAS.fahrer.pos.clone();
    this.camTarget = CAMERAS.fahrer.target.clone();
    this.camFov = CAMERAS.fahrer.fov;
    this.xray = 0;
    this.highlight = null;
    this.buttonMeshes = [];

    this.buildSky();
    this.buildWorld();
    this.buildCar();
    this.buildCockpit();
    this.buildSystem();
    this.buildViewLabels();

    this.resize();
    if (!record) {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(container);
    }
  }

  // ---------------------------------------------------------------------------------
  resize() {
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  mat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...opts });
  }

  /** Prozedurale, kachelbare Textur (Canvas). */
  canvasTexture(size, draw, { repeat = [1, 1] } = {}) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
    t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  buildSky() {
    // Physikalischer Himmel mit Wolken; derselbe Himmel beleuchtet als Umgebung Lack und Glas.
    const sunDir = V(-6, 10, 4).normalize();
    const mkSky = (sunDisc) => {
      const sky = new Sky();
      sky.scale.setScalar(800);
      const u = sky.material.uniforms;
      u.turbidity.value = 1.6;
      u.rayleigh.value = 2.4;
      u.mieCoefficient.value = 0.004;
      u.mieDirectionalG.value = 0.82;
      u.sunPosition.value.copy(sunDir);
      u.showSunDisc.value = sunDisc;
      // Der Himmel ist für halbe Belichtung ausgelegt; hier abdunkeln, damit er nicht ausbrennt.
      sky.material.fragmentShader = sky.material.fragmentShader.replace('vec4( texColor, 1.0 )', 'vec4( texColor * 0.42, 1.0 )');
      return sky;
    };
    this.sky = mkSky(1);
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(0xb4cbe2, 100, 460);

    const env = new THREE.Scene();
    env.add(mkSky(0));
    const envGround = new THREE.Mesh(new THREE.CircleGeometry(700, 24), new THREE.MeshBasicMaterial({ color: 0x4d5f3a }));
    envGround.rotation.x = -Math.PI / 2;
    envGround.position.y = -1.5;
    env.add(envGround);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(env, 0, 0.1, 1200).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.5;

    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a5a3a, 0.45));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.copy(sunDir).multiplyScalar(13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -6;
    sc.right = 6;
    sc.top = 6;
    sc.bottom = -6;
    sc.near = 1;
    sc.far = 30;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // Weicher Fleckschatten (Bäume, Fahrzeugunterseite)
    this.blobTex = this.canvasTexture(128, (c, S) => {
      const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.65)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, S, S);
    });
  }

  buildWorld() {
    const world = new THREE.Group();
    this.scene.add(world);
    const LEN = 1400;
    // Texturen, die mit der gefahrenen Strecke mitlaufen (Boden und Straße stehen still)
    this.scrollers = [];
    const scrolling = (tex, tile) => {
      this.scrollers.push({ tex, tile });
      return tex;
    };
    const trng = mulberry32(21);

    // Wiese
    const GRASS_TILE = 24;
    const grassTex = this.canvasTexture(512, (c, S) => {
      c.fillStyle = '#4c6f2f';
      c.fillRect(0, 0, S, S);
      const cols = ['70,108,42', '100,128,54', '58,94,40', '128,138,70', '84,118,48'];
      for (let i = 0; i < 280; i++) {
        const x = trng() * S;
        const y = trng() * S;
        const r = 18 + trng() * 70;
        const col = `rgba(${cols[i % cols.length]},`;
        const a = 0.22 + trng() * 0.3;
        for (const dx of [-S, 0, S]) {
          for (const dy of [-S, 0, S]) {
            if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue;
            const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
            g.addColorStop(0, `${col}${a})`);
            g.addColorStop(1, `${col}0)`);
            c.fillStyle = g;
            c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
          }
        }
      }
      for (let i = 0; i < 12000; i++) {
        c.fillStyle = trng() < 0.5 ? 'rgba(38,66,24,0.35)' : 'rgba(176,194,104,0.3)';
        c.fillRect(trng() * S, trng() * S, 1, 1 + trng() * 2);
      }
    }, { repeat: [LEN / GRASS_TILE, LEN / GRASS_TILE] });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(LEN, LEN), this.mat(0xffffff, { map: scrolling(grassTex, GRASS_TILE), roughness: 1, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    world.add(ground);

    // Zweispurige Richtungsfahrbahn, das Fahrzeug fährt rechts (x = 0)
    const ROAD_W = 9.2;
    const ROAD_X = -1.7;
    const roadTex = this.canvasTexture(512, (c, S) => {
      c.fillStyle = '#44484d';
      c.fillRect(0, 0, S, S);
      for (let i = 0; i < 30000; i++) {
        const v = (38 + trng() * 74) | 0;
        c.fillStyle = `rgba(${v},${v},${v + 4},${0.22 + trng() * 0.4})`;
        c.fillRect(trng() * S, trng() * S, 1 + trng() * 1.5, 1 + trng() * 1.5);
      }
      // dunklere Fahrspuren der Reifen
      for (const x of [0.8, -0.8, -2.7, -4.3]) {
        const u = ((x - ROAD_X + ROAD_W / 2) / ROAD_W) * S;
        const g = c.createLinearGradient(u - 24, 0, u + 24, 0);
        g.addColorStop(0, 'rgba(22,24,27,0)');
        g.addColorStop(0.5, 'rgba(22,24,27,0.3)');
        g.addColorStop(1, 'rgba(22,24,27,0)');
        c.fillStyle = g;
        c.fillRect(u - 24, 0, 48, S);
      }
    }, { repeat: [1, LEN / ROAD_W] });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, LEN), this.mat(0xffffff, { map: scrolling(roadTex, ROAD_W), roughness: 0.88, metalness: 0 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(ROAD_X, 0, 0);
    road.receiveShadow = true;
    world.add(road);

    // Bankett (Schotter) beiderseits der Fahrbahn
    const VERGE_W = 1.5;
    const gravelDraw = (c, S) => {
      c.fillStyle = '#857f6c';
      c.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) {
        const v = (90 + trng() * 90) | 0;
        c.fillStyle = `rgba(${v},${v - 6},${v - 22},${0.3 + trng() * 0.4})`;
        c.fillRect(trng() * S, trng() * S, 1 + trng() * 2, 1 + trng() * 2);
      }
    };
    for (const x of [ROAD_X + ROAD_W / 2 + VERGE_W / 2, ROAD_X - ROAD_W / 2 - VERGE_W / 2]) {
      const tex = scrolling(this.canvasTexture(256, gravelDraw, { repeat: [1, LEN / VERGE_W] }), VERGE_W);
      const verge = new THREE.Mesh(new THREE.PlaneGeometry(VERGE_W, LEN), this.mat(0xffffff, { map: tex, roughness: 1, metalness: 0 }));
      verge.rotation.x = -Math.PI / 2;
      verge.position.set(x, -0.004, 0);
      verge.receiveShadow = true;
      world.add(verge);
    }

    const shoulder = this.mat(0xf2f2f2, { roughness: 0.7 });
    for (const x of [-5.5, 2.05]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, LEN), shoulder);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.005, 0);
      world.add(line);
    }

    // Bewegte Elemente: Leitlinien, Leitpfosten, Leitplanke, Bäume.
    // Jedes Element: { p: Position, s: Größe, r: Drehung um die Hochachse }
    this.movers = [];
    const addMover = (geo, mat, items, period, shadow = false) => {
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      world.add(mesh);
      this.movers.push({ mesh, items, period });
      return mesh;
    };
    const span = 720; // Länge, nach der sich die Umgebung wiederholt
    const row = (x, step, y = 0) => {
      const out = [];
      for (let z = 0; z < span; z += step) out.push({ p: V(x, y, z) });
      return out;
    };

    const dashGeo = new THREE.PlaneGeometry(0.15, 6);
    dashGeo.rotateX(-Math.PI / 2);
    addMover(dashGeo, shoulder, row(-1.75, 18, 0.006), span);

    // Leitpfosten mit schwarzem Band und Reflektor
    const postGeo = new THREE.BoxGeometry(0.1, 0.9, 0.06);
    postGeo.translate(0, 0.45, 0);
    addMover(postGeo, this.mat(0xf4f4f4), row(3.0, 25), span, true);
    const bandGeo = new THREE.BoxGeometry(0.104, 0.16, 0.064);
    bandGeo.translate(0, 0.72, 0);
    addMover(bandGeo, this.mat(0x16181b, { roughness: 0.5 }), row(3.0, 25), span);
    const reflGeo = new THREE.BoxGeometry(0.05, 0.1, 0.07);
    reflGeo.translate(0, 0.72, 0);
    addMover(reflGeo, this.mat(0xf1f1f1, { roughness: 0.2, metalness: 0.6 }), row(3.0, 25), span);

    // Leitplanke: Holm und Pfosten
    const steel = this.mat(0xb8c0c8, { metalness: 0.75, roughness: 0.35 });
    const railGeo = new RoundedBoxGeometry(0.07, 0.3, 4.05, 2, 0.03);
    railGeo.translate(0, 0.62, 0);
    addMover(railGeo, steel, row(-6.4, 4), span, true);
    const railPostGeo = new THREE.BoxGeometry(0.08, 0.7, 0.1);
    railPostGeo.translate(-0.07, 0.35, 0);
    addMover(railPostGeo, steel, row(-6.4, 4), span, true);

    // Bäume und Büsche: mehrere Arten, als Wälder und Lichtungen gruppiert
    const rng = mulberry32(7);
    // Laub und Nadeln als Blattkarten mit Alpha-Ausschnitt, Stämme mit Rindentextur
    const cutout = (draw, seed) => {
      const r = mulberry32(seed);
      const tex = this.canvasTexture(512, (c, S) => draw(c, S, r));
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      return this.mat(0xffffff, { map: tex, vertexColors: true, alphaTest: 0.4, alphaToCoverage: true, roughness: 0.85, metalness: 0 });
    };
    const leafMat = cutout(drawLeaves, 31);
    const needleMat = cutout(drawFir, 47);
    const barkRng = mulberry32(53);
    const barkMat = this.mat(0xffffff, { map: this.canvasTexture(128, (c, S) => drawBark(c, S, barkRng), { repeat: [2, 3] }), roughness: 1, metalness: 0 });
    const kinds = [
      { ...coniferTree(3), mat: needleMat },
      { ...coniferTree(11), mat: needleMat },
      { ...broadleafTree(5), mat: leafMat },
      { ...broadleafTree(17), mat: leafMat },
      { ...bushTree(9), mat: leafMat },
    ].map((k) => ({ ...k, items: [], tints: [] }));
    const shadows = [];
    for (let i = 0; i < 920; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const z = rng() * span;
      const dens = 0.5 + 0.5 * Math.sin((z / span) * Math.PI * 10 + (side < 0 ? 0 : 2.1));
      const u = rng();
      const keep = rng() < 0.2 + 0.8 * dens;
      const bush = rng() < 0.28;
      const pick = rng();
      const variant = rng() < 0.5 ? 0 : 1;
      const s = 0.75 + rng() * 0.6;
      const r = rng() * Math.PI * 2;
      const tint = new THREE.Color(0.82 + rng() * 0.36, 0.86 + rng() * 0.3, 0.8 + rng() * 0.3);
      if (!keep) continue;
      const off = u * u * 62;
      // Abstand zur Fahrbahn so, dass die kreisende Kamera nicht durch Äste fährt
      const x = side < 0 ? (bush ? -9.5 : -12) - off : (bush ? 8.5 : 11) + off;
      const k = bush ? 4 : (pick < (dens > 0.55 ? 0.72 : 0.25) ? 0 : 2) + variant;
      kinds[k].items.push({ p: V(x, 0, z), s, r });
      kinds[k].tints.push(tint);
      const sr = bush ? 0.5 : k < 2 ? 1.15 : 1.5;
      shadows.push({ p: V(x + 0.5 * s * sr, 0.02, z - 0.3 * s * sr), s: s * sr });
    }
    for (const k of kinds) {
      if (k.wood) addMover(k.wood, barkMat, k.items, span);
      const mesh = addMover(k.leaves, k.mat, k.items, span);
      k.tints.forEach((c, i) => mesh.setColorAt(i, c));
    }
    const blobGeo = new THREE.PlaneGeometry(4.4, 4.4);
    blobGeo.rotateX(-Math.PI / 2);
    addMover(blobGeo, new THREE.MeshBasicMaterial({ color: 0x000000, map: this.blobTex, transparent: true, opacity: 0.85, depthWrite: false }), shadows, span);

    // Hügel am Horizont
    const hillMat = this.mat(0xffffff, { vertexColors: true, roughness: 1, metalness: 0 });
    const low = new THREE.Color(0x2f4f2c);
    const high = new THREE.Color(0x6f8f4c);
    const c = new THREE.Color();
    for (let i = 0; i < 18; i++) {
      const R = 45 + rng() * 60;
      const geo = new THREE.SphereGeometry(R, 32, 16);
      const p = geo.attributes.position;
      const col = new Float32Array(p.count * 3);
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j);
        const y = p.getY(j);
        const z = p.getZ(j);
        const d = 1 + 0.07 * (Math.sin(x * 0.07 + i) + Math.sin(z * 0.09 + 2 * i) + Math.sin(y * 0.11 + 3 * i));
        p.setXYZ(j, x * d, y * d, z * d);
        const n = 0.5 + 0.5 * Math.sin(x * 0.16 + i) * Math.sin(z * 0.13 - i);
        c.copy(low).lerp(high, Math.min(1, Math.max(0, (y / R) * 0.5 + n * 0.7)));
        col.set([c.r, c.g, c.b], j * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const hill = new THREE.Mesh(geo, hillMat);
      const side = i % 2 ? 1 : -1;
      hill.position.set(side * (140 + rng() * 120), -25, -150 - rng() * 300);
      hill.scale.y = 0.45;
      world.add(hill);
    }

    // Vorausfahrendes Fahrzeug fehlt bewusst: Die GRA hat keinen Abstandssensor.
    this.updateWorld(0);
  }

  updateWorld(dist) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = V(0, 1, 0);
    for (const mover of this.movers) {
      mover.items.forEach((it, i) => {
        // Elemente verschwinden erst weit hinter dem Fahrzeug und wachsen an den Enden weich ein
        const z = ((((it.p.z + dist) % mover.period) + mover.period) % mover.period) - mover.period + BEHIND;
        const k = (it.s ?? 1) * Math.min(1, (BEHIND - z) / 25, (z + mover.period - BEHIND) / 25);
        s.set(k, k, k);
        q.setFromAxisAngle(up, it.r ?? 0);
        m.compose(p.set(it.p.x, it.p.y, z), q, s);
        mover.mesh.setMatrixAt(i, m);
      });
      mover.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const sc of this.scrollers) sc.tex.offset.y = (((dist / sc.tile) % 1) + 1) % 1;
  }

  buildCar() {
    // Das Fahrzeug ist ein fertiges glTF-Modell (Khronos „Car Concept“, CC BY 4.0). Es wird so
    // eingesetzt, dass sein mittiger Fahrerplatz auf dem Cockpit dieser Datei liegt: Lenkrad,
    // Kombiinstrument, Pedale und Schalthebel bleiben die eigenen, weil die Simulation sie bewegt.
    const car = new THREE.Group();
    this.car = car;
    this.scene.add(car);
    car.position.set(CAR_X, LIFT, 0);
    this.bodyMats = [];
    this.wheels = [];
    this.wheelR = 0.38;
    this.tailMat = new THREE.MeshStandardMaterial(); // Platzhalter, bis das Modell geladen ist

    // Weicher Schatten unter dem Auto
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.6), new THREE.MeshBasicMaterial({ color: 0x000000, map: this.blobTex, transparent: true, opacity: 0.8, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(-CAR_X, 0.012 - LIFT, 0.31);
    car.add(contact);

    this.ready = new GLTFLoader()
      .loadAsync('models/CarConcept.glb')
      .then((gltf) => this.mountCar(gltf.scene))
      .catch((e) => console.error('Fahrzeugmodell konnte nicht geladen werden', e));
  }

  mountCar(model) {
    // Modell: Front nach +z, Lenkradmitte bei (0, 0.655, 0.93). Hier: Front nach −z.
    model.rotation.y = Math.PI;
    model.position.set(WHEEL_C.x, WHEEL_C.y - 0.655, WHEEL_C.z + 0.93);
    this.car.add(model);
    const HIDE = /^(InteriorSteering|InteriorPedal|License Plate)/; // ersetzt durch eigene Teile
    const FADE = /^(Body|InteriorDoor|InteriorRear|InteriorCage|InteriorPillar|InteriorMid|Engine|Axles)/; // in der Röntgenansicht durchsichtig
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2833, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    this.bodyMats.push({ m: glass, base: 0.3 });
    const faded = new Map();
    model.traverse((o) => {
      if (HIDE.test(o.name)) o.visible = false;
      if (!o.isMesh) return;
      o.castShadow = true;
      const fade = FADE.test(o.name);
      const swap = (m) => {
        if (m.name === 'Glass') return glass;
        if (m.name === 'Tireside' && m.map) {
          // Schriftzug mit Khronos-Marke auf der Reifenflanke weglassen (nicht Teil der Lizenz):
          // Farbe und Relief, denn die Normal-Map enthält die Logos ebenfalls
          m.map = null;
          m.normalMap = null;
          m.color.set(0x0c0c0c);
        }
        if (!fade) return m;
        if (!faded.has(m)) {
          const c = m.clone();
          c.transparent = true;
          faded.set(m, c);
          this.bodyMats.push({ m: c, base: c.opacity });
          if (c.name === 'Brakelight') this.tailMat = c;
        }
        return faded.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    let interior = null;
    model.traverse((o) => {
      for (const m of [o.material].flat().filter(Boolean)) {
        if (m.name === 'Interior 1') interior = m;
        // Die Metallic-Flocken des Lacks sind als grobe Normal-Map angelegt und flimmern: dämpfen
        if (m.name.startsWith('Paint') && m.normalScale && !m.userData.calmed) {
          m.normalScale.multiplyScalar(0.3);
          m.userData.calmed = true;
        }
      }
    });
    if (interior) this.tunnel.material = interior;
    this.car.updateMatrixWorld(true);
    for (const name of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']) {
      const node = model.getObjectByName(name);
      if (!node) continue;
      // Die Vorderräder sind im Modell eingeschlagen und verdreht abgelegt: geradeaus stellen.
      if (name.startsWith('WheelFront')) node.quaternion.identity();
      node.updateMatrixWorld(true);
      const axis = new THREE.Vector3(1, 0, 0).transformDirection(node.matrixWorld);
      // Felge, Reifen und Bremsscheibe drehen sich, der Bremssattel bleibt stehen
      this.wheels.push({ parts: node.children.filter((c) => !/BrakePad/.test(c.name)), sign: Math.sign(axis.x) || 1 });
      const felge = node.children.find((c) => /Rim$/.test(c.name));
      if (felge) this.felgenUnschaerfe(node, felge, name.endsWith('L') ? 1 : -1);
    }

    // Kennzeichen (Ingolstadt, erfundene Nummer): Euro-Feld, schwarze Schrift, Plaketten
    const plateTex = this.canvasTexture(512, (c, S) => {
      const H = S * (110 / 520);
      c.fillStyle = '#f4f4f0';
      c.fillRect(0, 0, S, S);
      c.fillStyle = '#0b3fa8';
      c.fillRect(0, 0, S * 0.085, H);
      c.fillStyle = '#ffd500';
      for (let i = 0; i < 12; i++) c.fillRect(S * 0.0425 + Math.cos((i / 12) * Math.PI * 2) * S * 0.022 - 1.5, H * 0.33 + Math.sin((i / 12) * Math.PI * 2) * S * 0.022 - 1.5, 3, 3);
      c.fillStyle = '#ffffff';
      c.font = `700 ${H * 0.3}px "DejaVu Sans", Arial, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('D', S * 0.0425, H * 0.76);
      c.fillStyle = '#111';
      c.font = `700 ${H * 0.68}px "DejaVu Sans Condensed", "Arial Narrow", Arial, sans-serif`;
      c.fillText('IN', S * 0.19, H * 0.54);
      c.fillText('GR 2026', S * 0.67, H * 0.54);
      for (const [y, col] of [[0.3, '#2f8f4e'], [0.7, '#c9ccd2']]) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(S * 0.315, H * y, H * 0.12, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = '#111';
      c.lineWidth = 4;
      c.strokeRect(2, 2, S - 4, H - 4);
    });
    plateTex.wrapS = plateTex.wrapT = THREE.ClampToEdgeWrapping;
    plateTex.repeat.set(1, 110 / 520);
    plateTex.offset.set(0, 1 - 110 / 520);
    const plateFace = this.mat(0xffffff, { map: plateTex, roughness: 0.45, metalness: 0, transparent: true });
    this.bodyMats.push({ m: plateFace, base: 1 });
    const plateGeo = new THREE.PlaneGeometry(0.4, 0.4 * (110 / 520));
    // Position per Strahl auf die Karosserie: vorn und hinten in Kennzeichenhöhe
    const ray = new THREE.Raycaster();
    for (const [dir, y] of [[1, 0.3], [-1, 0.315]]) {
      ray.set(new THREE.Vector3(CAR_X + WHEEL_C.x, y, -dir * 6), new THREE.Vector3(0, 0, dir));
      const hit = ray.intersectObject(model, true).find((h) => h.object.visible);
      if (!hit) continue;
      const p = new THREE.Mesh(plateGeo, plateFace);
      p.position.copy(this.car.worldToLocal(hit.point.clone()));
      p.position.z -= dir * 0.006;
      p.rotation.y = dir > 0 ? Math.PI : 0;
      this.car.add(p);
    }
  }

  /**
   * Bewegungsunschärfe der Felge: Bei höherem Tempo legt sich eine Scheibe darüber, die das Bild der Felge über eine
   * Umdrehung mittelt, und die scharfe Felge tritt zurück.
   */
  felgenUnschaerfe(rad, felge, aussen) {
    const R = 0.31;
    this.felgen ??= { echt: [], scheiben: [], material: null };
    if (!this.felgen.material) {
      // Felge einmal von außen rendern, dann rings um die Achse mitteln
      const N = 256;
      const ziel = new THREE.WebGLRenderTarget(N, N);
      const buehne = new THREE.Scene();
      buehne.environment = this.scene.environment;
      buehne.environmentIntensity = this.scene.environmentIntensity;
      buehne.add(new THREE.HemisphereLight(0xdfeeff, 0x4a5a3a, 0.7));
      const kopie = felge.clone();
      kopie.position.set(0, 0, 0);
      kopie.quaternion.identity();
      buehne.add(kopie);
      const kamera = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, 2);
      kamera.position.set(aussen, 0, 0);
      kamera.lookAt(0, 0, 0);
      const alpha = this.renderer.getClearAlpha();
      this.renderer.setClearAlpha(0);
      this.renderer.setRenderTarget(ziel);
      this.renderer.clear();
      this.renderer.render(buehne, kamera);
      const px = new Uint8Array(N * N * 4);
      this.renderer.readRenderTargetPixels(ziel, 0, 0, N, N, px);
      this.renderer.setRenderTarget(null);
      this.renderer.setClearAlpha(alpha);
      ziel.dispose();

      const ringe = Array.from({ length: N / 2 }, () => [0, 0, 0, 0, 0]);
      const radius = (i) => Math.hypot((i % N) - N / 2 + 0.5, ((i / N) | 0) - N / 2 + 0.5);
      for (let i = 0; i < N * N; i++) {
        const g = ringe[radius(i) | 0];
        if (!g) continue;
        const a = px[i * 4 + 3] / 255;
        for (let k = 0; k < 3; k++) g[k] += px[i * 4 + k] * a;
        g[3] += a;
        g[4]++;
      }
      const out = new Uint8Array(N * N * 4);
      for (let i = 0; i < N * N; i++) {
        const g = ringe[radius(i) | 0];
        if (!g || !g[3]) continue;
        for (let k = 0; k < 3; k++) out[i * 4 + k] = (0.45 * g[k]) / g[3]; // glänzende Stellen dämpfen
        out[i * 4 + 3] = (255 * g[3]) / g[4];
      }
      const tex = new THREE.DataTexture(out, N, N);
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      this.felgen.material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
    }
    const scheibe = new THREE.Mesh(new THREE.CircleGeometry(R, 40), this.felgen.material);
    scheibe.rotation.y = (aussen * Math.PI) / 2;
    scheibe.position.x = aussen * 0.115;
    scheibe.visible = false;
    rad.add(scheibe);
    felge.traverse((o) => {
      if (!o.isMesh) return;
      const eigen = (m) => {
        const c = m.clone();
        c.transparent = true;
        this.felgen.echt.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(eigen) : eigen(o.material);
    });
    this.felgen.scheiben.push(scheibe);
  }

  /** Anteil der Unschärfe nach Tempo: ab 25 km/h zunehmend, ab 60 km/h voll */
  felgenTempo(v) {
    if (!this.felgen) return;
    const k = Math.max(0, Math.min(1, (v * 3.6 - 25) / 35));
    if (k === this.felgen.k) return;
    this.felgen.k = k;
    for (const m of this.felgen.echt) m.opacity = 1 - 0.6 * k;
    this.felgen.material.opacity = 0.9 * k;
    for (const scheibe of this.felgen.scheiben) scheibe.visible = k > 0;
  }

  labelTexture(text, { w = 128, h = 96, bg = '#1b2128', fg = '#e6edf3', font = 52 } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.fillStyle = fg;
    x.font = `700 ${font}px "Segoe UI", system-ui, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  buildCockpit() {
    const car = this.car;
    const soft = this.mat(0x23282e, { roughness: 0.8 });
    const dark = this.mat(0x15191d, { roughness: 0.6 });

    // Armaturenbrett, Stirnwand, Boden, Mittelkonsole
    const hood = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.22, 3, 0.04), soft);
    hood.position.set(-0.37, 1.13, -0.79);
    car.add(hood);
    // Mitteltunnel rechts neben dem Fahrersitz: läuft vom Armaturenbrett bis zur Sitzwange und
    // trägt den Schalthebel. Übernimmt nach dem Laden das Innenraum-Material des Modells.
    const SHIFT_X = -0.06;
    const consoleMat = this.mat(0x121315, { roughness: 0.55, metalness: 0.2 });
    const tunnel = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.24, 1.25, 4, 0.06), consoleMat);
    tunnel.position.set(SHIFT_X, 0.55, -0.5);
    tunnel.rotation.x = 0.06; // fällt zum Fußraum hin leicht ab
    car.add(tunnel);
    this.tunnel = tunnel;
    const surround = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.02, 0.22, 3, 0.009), this.mat(0x0c0c0d, { roughness: 0.35, metalness: 0.5 }));
    surround.position.set(SHIFT_X, 0.698, -0.25);
    car.add(surround);
    const gaiter = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.07, 14), this.mat(0x0b0b0c, { roughness: 0.9 }));
    gaiter.position.set(SHIFT_X, 0.745, -0.25);
    car.add(gaiter);

    // Kombiinstrument
    this.cluster = createCluster();
    this.clusterTex = new THREE.CanvasTexture(this.cluster.canvas);
    this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    this.clusterTex.anisotropy = 8;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.18), new THREE.MeshBasicMaterial({ map: this.clusterTex, toneMapped: false }));
    screen.position.set(-0.37, 1.05, -0.6);
    screen.rotation.x = -0.45;
    car.add(screen);

    // Lenkrad mit vier Tasten
    const wheel = new THREE.Group();
    wheel.position.copy(WHEEL_C);
    wheel.rotation.x = WHEEL_TILT;
    car.add(wheel);
    this.steering = wheel;
    const leather = this.mat(0x1a1d21, { roughness: 0.7 });
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 14, 48), leather);
    wheel.add(rimMesh);
    const hub = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.1, 0.05, 3, 0.02), leather);
    wheel.add(hub);
    for (const [x, w] of [[-0.11, 0.12], [0.11, 0.12]]) {
      const spoke = new THREE.Mesh(new RoundedBoxGeometry(w, 0.085, 0.03, 3, 0.012), leather);
      spoke.position.set(x, 0.0, 0.005);
      wheel.add(spoke);
    }
    const bottomSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.025), leather);
    bottomSpoke.position.set(0, -0.11, 0);
    wheel.add(bottomSpoke);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.014, 24), this.mat(0x5d6670, { metalness: 0.9, roughness: 0.3 }));
    logo.position.z = 0.026;
    wheel.add(logo);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.3, 12), dark);
    column.position.set(-0.37, 0.93, -0.55);
    column.rotation.x = Math.PI / 2 + WHEEL_TILT;
    car.add(column);

    const btnDefs = [
      { key: 'switchFn', label: 'ON/OFF', x: -0.112, y: 0.021, font: 34 },
      { key: 'resume', label: 'RES', x: -0.112, y: -0.023, font: 44 },
      { key: 'plus', label: '+', x: 0.112, y: 0.021, font: 72 },
      { key: 'minus', label: '−', x: 0.112, y: -0.023, font: 72 },
    ];
    this.buttons = {};
    for (const d of btnDefs) {
      const g = new THREE.Group();
      g.position.set(d.x, d.y, 0.024);
      const tex = this.labelTexture(d.label, { font: d.font });
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.4, emissive: 0x3ad1ff, emissiveIntensity: 0, emissiveMap: tex });
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.036, 0.014, 2, 0.005), [
        this.mat(0x1b2128), this.mat(0x1b2128), this.mat(0x1b2128), this.mat(0x1b2128), capMat, this.mat(0x1b2128),
      ]);
      cap.userData.button = d.key;
      g.add(cap);
      wheel.add(g);
      this.buttons[d.key] = { group: g, mat: capMat, press: 0 };
      this.buttonMeshes.push(cap);
    }

    // Pedale: Kupplung, Bremse, Gas
    this.pedals = {};
    const metal = this.mat(0x8a939c, { metalness: 0.8, roughness: 0.35 });
    const rubber = this.mat(0x5b636b, { roughness: 0.7, metalness: 0.3 });
    for (const [key, x, w] of [['clutch', -0.6, 0.09], ['brake', -0.45, 0.11], ['gas', -0.295, 0.07]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.8, -1.1); // hängend im Fußraum des Modells
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.02), metal);
      arm.position.set(0, -0.15, 0);
      const pad = new THREE.Mesh(new RoundedBoxGeometry(w, key === 'gas' ? 0.2 : 0.12, 0.025, 2, 0.01), rubber);
      pad.position.set(0, -0.3, 0.02);
      pivot.add(arm, pad);
      pivot.rotation.x = -0.5;
      car.add(pivot);
      const glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: key === 'brake' ? 0xff5a4f : key === 'clutch' ? 0xf5b942 : 0x35d07f, emissiveIntensity: 0 });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, 0.005), glow);
      strip.position.set(0, -0.35, 0.035);
      pivot.add(strip);
      this.pedals[key] = { pivot, glow };
    }

    // Fußraumbeleuchtung
    const foot = new THREE.PointLight(0xdfe9ff, 1.6, 1.4, 1.5);
    foot.position.set(-0.45, 0.75, -0.6);
    car.add(foot);

    // Schalthebel (H-Schema)
    const gate = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.01, 0.12, 2, 0.004), dark);
    gate.position.set(SHIFT_X, 0.708, -0.25);
    car.add(gate);
    const lever = new THREE.Group();
    lever.position.set(SHIFT_X, 0.705, -0.25);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.16, 8), metal);
    stick.position.y = 0.08;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 12), this.mat(0x111417, { roughness: 0.3 }));
    knob.position.y = 0.17;
    lever.add(stick, knob);
    car.add(lever);
    this.lever = lever;
    this.leverPos = { x: 0, z: 0 };
  }

  buildSystem() {
    this.system = new THREE.Group();
    this.car.add(this.system);
    this.ecuMeshes = {};
    this.ecuLabels = {};
    for (const [key, e] of Object.entries(ECUS)) {
      const mat = new THREE.MeshStandardMaterial({ color: e.color, emissive: e.color, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.2, transparent: true });
      const k = 1.5;
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(e.size * k, e.size * 0.55 * k, e.size * 0.8 * k, 3, e.size * 0.08 * k), mat);
      mesh.position.copy(e.pos);
      this.system.add(mesh);
      this.ecuMeshes[key] = mesh;

      const div = document.createElement('div');
      div.className = `ecu-label ecu-${key}`;
      div.dataset.ecu = key;
      div.innerHTML = `<b>${e.title}</b><span class="sig"></span>`;
      const label = new CSS2DObject(div);
      label.position.copy(e.label);
      this.system.add(label);
      // Führungslinie vom Steuergerät zur Beschriftung
      const lead = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([e.pos, e.label]),
        new THREE.LineDashedMaterial({ color: e.color, dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.8 }),
      );
      lead.computeLineDistances();
      this.system.add(lead);
      this.ecuLabels[key] = { obj: label, div, sig: div.querySelector('.sig') };
    }
    this.links = [];
    for (const l of LINKS) {
      const a = ECUS[l.from].pos;
      const b = ECUS.fsg.pos;
      const mid = a.clone().add(b).multiplyScalar(0.5).add(V(0, 0.35, 0));
      const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
      const color = ECUS[l.from].color;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.013, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }));
      this.system.add(tube);
      const pulses = [];
      for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
        this.system.add(p);
        pulses.push(p);
      }
      this.links.push({ ...l, curve, tube, pulses, phase: Math.random(), activity: 0.2 });
    }
    this.system.visible = false;
  }

  /** Erklärende Beschriftungen je Kameraansicht */
  buildViewLabels() {
    const mk = (text, pos, view, cls = '') => {
      const div = document.createElement('div');
      div.className = `view-label ${cls}`;
      div.innerHTML = text;
      const obj = new CSS2DObject(div);
      obj.position.copy(pos);
      this.car.add(obj);
      return { obj, div, view };
    };
    const wl = (x, y) => this.steering.localToWorld(V(x, y, 0.03));
    this.steering.updateMatrixWorld(true);
    this.viewLabels = [
      mk(`${TEXTE.tasten.switchFn}<small>DT_Switch_Function</small>`, wl(-0.2, 0.07), 'lenkrad', 'left'),
      mk(`${TEXTE.tasten.resume}<small>DT_Resume</small>`, wl(-0.2, -0.065), 'lenkrad', 'left'),
      mk(`${TEXTE.tasten.plus}<small>DT_v_soll_plus</small>`, wl(0.2, 0.07), 'lenkrad', 'right'),
      mk(`${TEXTE.tasten.minus}<small>DT_v_soll_neg</small>`, wl(0.2, -0.065), 'lenkrad', 'right'),
      mk('Kupplung<small>Kupplungspedal</small>', V(-0.62, 0.66, -0.92), 'pedale'),
      mk('Bremse<small>Bremspedal</small>', V(-0.45, 0.69, -0.9), 'pedale'),
      mk('Gas<small>kein GRA-Eingang</small>', V(-0.28, 0.66, -0.92), 'pedale'),
      mk('Schalthebel', V(0.06, 0.8, -0.22), 'pedale'),
    ];
  }

  // ---------------------------------------------------------------------------------
  setCamera(name, { instant = false, dur = 2.2 } = {}) {
    if (!CAMERAS[name]) return;
    if (this.camState.to === name && !instant) return;
    this.camState = { fromPos: this.camPos.clone(), fromTarget: this.camTarget.clone(), fromFov: this.camFov, to: name, t: instant ? 1 : 0, dur };
  }

  get cameraName() {
    return this.camState.to;
  }

  setHighlight(key) {
    this.highlight = key;
  }

  /** Raycast: welche Lenkradtaste liegt unter dem Zeiger? */
  pick(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObjects(this.buttonMeshes, false)[0];
    return hit?.object.userData.button ?? null;
  }

  /**
   * Ein Bild weiterrechnen.
   * @param dt   Sekunden
   * @param sim  Simulation (sim.js)
   */
  update(dt, sim) {
    this.time += dt;
    const veh = sim.veh;
    const inp = sim.input;
    const out = sim.lastResult.outputs;

    // Umgebung und Räder
    this.updateWorld(veh.dist);
    this.sky.material.uniforms.time.value = this.time;
    // Die Felge wiederholt sich alle 72°. Dreht sie sich je Bild um mehr als die Hälfte, scheint sie rückwärts zu
    // laufen (100 km/h bei 60 Bildern: 70°). Gezeigt werden daher höchstens 23° je Bild, den Rest übernimmt die Unschärfe.
    const winkel = Math.min((veh.v * dt) / this.wheelR, 0.4);
    for (const w of this.wheels) for (const p of w.parts) p.rotateX(-w.sign * winkel);
    this.felgenTempo(veh.v);
    this.car.position.y = LIFT + Math.sin(this.time * 9) * 0.002 * Math.min(1, veh.v / 20);
    this.tailMat.emissiveIntensity = veh.brakePos > 0.2 ? 2.5 : 0.6;

    // Tasten
    for (const [key, b] of Object.entries(this.buttons)) {
      const target = inp[key] ? 1 : 0;
      b.press += (target - b.press) * Math.min(1, dt * 25);
      b.group.position.z = 0.024 - 0.006 * b.press;
      b.mat.emissiveIntensity = 0.15 + 1.8 * b.press;
    }
    // Pedale
    const pedalPos = { clutch: veh.clutchPos, brake: veh.brakePos, gas: veh.gasPos };
    for (const [key, p] of Object.entries(this.pedals)) {
      p.pivot.rotation.x = -0.5 + pedalPos[key] * 0.38;
      p.glow.emissiveIntensity = pedalPos[key] * 3;
    }
    // Schalthebel
    const G = [[0, 0], [-0.04, -0.035], [-0.04, 0.035], [0, -0.035], [0, 0.035], [0.04, -0.035], [0.04, 0.035]];
    const [gx, gz] = G[veh.gear];
    this.leverPos.x += (gx - this.leverPos.x) * Math.min(1, dt * 10);
    this.leverPos.z += (gz - this.leverPos.z) * Math.min(1, dt * 10);
    this.lever.rotation.z = -this.leverPos.x * 6;
    this.lever.rotation.x = this.leverPos.z * 6;

    // Kombiinstrument
    if (this.cluster.draw({ kmh: sim.kmh, rpm: veh.rpm, gear: veh.gear, zustand: sim.mode, statusOn: out.statusOn, statusActive: out.statusActive, vSollDisplay: out.vSollDisplay, clutch: inp.clutch, brake: inp.brake })) {
      this.clusterTex.needsUpdate = true;
    }

    // Kamera
    this.updateCamera(dt);

    // Röntgenansicht
    const wantX = CAMERAS[this.camState.to].xray ? 1 : 0;
    this.xray += (wantX - this.xray) * Math.min(1, dt * 3);
    if (Math.abs(this.xray - wantX) < 0.01) this.xray = wantX;
    for (const { m, base } of this.bodyMats) {
      m.opacity = base * (1 - 0.85 * this.xray);
      m.depthWrite = this.xray < 0.5;
    }
    this.system.visible = this.xray > 0.02;
    if (this.system.visible) this.updateSystem(dt, sim);

    // Beschriftungen je Ansicht
    const fade = this.camState.t >= 1 ? 1 : Math.max(0, (this.camState.t - 0.7) / 0.3);
    for (const l of this.viewLabels) {
      const on = l.view === this.camState.to;
      l.obj.visible = on && fade > 0.05;
      l.div.style.opacity = on ? fade : 0;
    }
    for (const l of Object.values(this.ecuLabels)) {
      l.obj.visible = this.xray > 0.5;
      l.div.style.opacity = Math.max(0, (this.xray - 0.5) * 2);
    }
  }

  updateCamera(dt) {
    const cs = this.camState;
    const to = CAMERAS[cs.to];
    let pos = to.pos.clone();
    const target = to.target.clone();
    if (to.orbit) {
      const a = this.time * 0.18;
      pos = V(to.target.x + Math.sin(a) * 6.5, 1.7 + Math.sin(this.time * 0.3) * 0.3, to.target.z + Math.cos(a) * 6.5);
    } else if (to.sway) {
      const a = Math.sin(this.time * 0.25) * 0.18 * to.sway;
      const off = pos.clone().sub(target);
      off.applyAxisAngle(V(0, 1, 0), a);
      pos = target.clone().add(off);
    }
    if (cs.t < 1) {
      cs.t = Math.min(1, cs.t + dt / cs.dur);
      const k = cs.t < 0.5 ? 4 * cs.t ** 3 : 1 - (-2 * cs.t + 2) ** 3 / 2;
      // Übergänge zwischen Innen- und Außenansicht über einen Punkt über dem Dach führen,
      // damit die Kamera nicht durch die Karosserie fährt.
      const inside = (p) => Math.abs(p.x - CAR_X + 0.37) < 1.15 && p.y < 1.5 + LIFT && Math.abs(p.z - 0.3) < 2.3;
      let from = cs.fromPos;
      if (inside(cs.fromPos) !== inside(pos)) {
        const lift = V(-0.6, 2.6, 1.5);
        const curve = new THREE.QuadraticBezierCurve3(cs.fromPos, lift, pos);
        this.camPos.copy(curve.getPoint(k));
      } else {
        this.camPos.lerpVectors(from, pos, k);
      }
      this.camTarget.lerpVectors(cs.fromTarget, target, k);
      this.camFov = cs.fromFov + (to.fov - cs.fromFov) * k;
    } else {
      this.camPos.copy(pos);
      this.camTarget.copy(target);
      this.camFov = to.fov;
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    if (this.camera.fov !== this.camFov) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }
  }

  updateSystem(dt, sim) {
    const inp = sim.input;
    const out = sim.lastResult.outputs;
    const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
    const sig = {
      lenkrad: `DT_Switch_Function ${inp.switchFn ? 1 : 0} · DT_v_soll_plus ${inp.plus ? 1 : 0}<br>DT_v_soll_neg ${inp.minus ? 1 : 0} · DT_Resume ${inp.resume ? 1 : 0}`,
      bremse: `Bremspedal ${inp.brake ? 1 : 0}<br>v_ist ${fmt(sim.kmh)} km/h`,
      getriebe: `Kupplungspedal ${inp.clutch ? 1 : 0}`,
      motor: `a_soll ${out.aSoll >= 0 ? '+' : ''}${fmt(out.aSoll, 2)} m/s²<br>Funktion aktiv ${out.funktionAktiv}`,
      anzeige: anzeigeText(out),
      fsg: `Zustand <b class="mode-${sim.rolle}">${sim.mode}</b> · ${sim.lastResult.ready ? `${TEXTE.freigabe} ${sim.lastResult.allowed.ok ? '✔' : '✘'}` : 'gesperrt'}`,
    };
    // Ausgefallene Eingangssignale: Beschriftung und Leitung rot, kein Signalfluss
    const lost = { lenkrad: inp.lostLenkrad, bremse: inp.lostBremse, getriebe: inp.lostGetriebe };
    for (const k of Object.keys(lost)) if (lost[k]) sig[k] = '<b class="lost">kein Signal</b>';
    for (const [k, l] of Object.entries(this.ecuLabels)) {
      if (l.last !== sig[k]) {
        l.sig.innerHTML = sig[k];
        l.last = sig[k];
      }
      l.div.classList.toggle('hl', this.highlight === k);
    }
    const activity = {
      lenkrad: inp.switchFn || inp.plus || inp.minus || inp.resume ? 1 : 0.25,
      bremse: inp.brake ? 1 : 0.35,
      getriebe: inp.clutch ? 1 : 0.2,
      motor: out.funktionAktiv ? 0.4 + Math.min(0.6, Math.abs(out.aSoll) / 2) : 0.12,
      anzeige: out.statusOn ? 0.6 : 0.3,
    };
    for (const l of this.links) {
      l.activity += (activity[l.from] - l.activity) * Math.min(1, dt * 6);
      const hl = this.highlight === l.from || this.highlight === 'fsg';
      l.phase += dt * (0.25 + l.activity * 0.9);
      l.tube.material.opacity = 0.25 + 0.5 * l.activity + (hl ? 0.25 : 0);
      l.tube.material.color.set(lost[l.from] ? 0xff2a1a : ECUS[l.from].color);
      l.pulses.forEach((p, i) => {
        p.visible = !lost[l.from];
        let u = (l.phase + i / l.pulses.length) % 1;
        if (l.dir === 'out') u = 1 - u;
        p.position.copy(l.curve.getPoint(u));
        p.scale.setScalar(0.6 + l.activity);
        p.material.opacity = 0.3 + 0.7 * l.activity;
      });
    }
    for (const [k, m] of Object.entries(this.ecuMeshes)) {
      const hl = this.highlight === k;
      m.material.emissiveIntensity = hl ? 1.6 + Math.sin(this.time * 6) * 0.4 : 0.6;
      m.scale.setScalar(hl ? 1.25 : 1);
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
}

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------
// Geometrie-Helfer

const UP = new THREE.Vector3(0, 1, 0);

function randUnit(rng) {
  const y = rng() * 2 - 1;
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}

/** Sich verjüngender Ast oder Stamm von a nach b. */
function limb(a, b, r0, r1, sides = 8) {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * Sammelt Blattkarten: texturierte Vierecke, von beiden Seiten sichtbar. Die Normale wird
 * vorgegeben (von der Kronenmitte nach außen), damit die Krone als Ganzes schattiert wird.
 */
class Cards {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
  }

  /** base: Mitte der Unterkante · half: halbe Breite · up: Höhe · s0/s1: Helligkeit unten/oben */
  add(base, half, up, normal, s0, s1) {
    const p = [base.clone().sub(half), base.clone().add(half), base.clone().add(half).add(up), base.clone().sub(half).add(up)];
    const t = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(normal.x, normal.y, normal.z);
      this.uv.push(t[i][0], t[i][1]);
      const s = i < 2 ? s0 : s1;
      this.col.push(s, s, s);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** Blattbüschel rund um einen Punkt verteilen. */
function leafBall(cards, rng, center, radius, count, size, crownCenter, crownRadius, flatten = 1) {
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let k = 0; k < count; k++) {
    const dir = randUnit(rng);
    dir.y = Math.abs(dir.y) * 0.95 - 0.3;
    dir.normalize();
    const pos = center.clone().addScaledVector(dir, radius * (0.55 + 0.45 * rng()));
    pos.y = center.y + (pos.y - center.y) * flatten;
    const plane = dir.clone().addScaledVector(randUnit(rng), 0.8).normalize();
    u.crossVectors(plane, Math.abs(plane.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
    v.crossVectors(u, plane);
    const th = rng() * Math.PI * 2;
    const s = size * (0.8 + rng() * 0.5);
    const uu = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(v, Math.sin(th));
    const vv = v.clone().multiplyScalar(Math.cos(th)).addScaledVector(u, -Math.sin(th));
    const out = pos.clone().sub(crownCenter);
    const depth = Math.min(1, out.length() / crownRadius);
    const shade = (0.42 + 0.58 * depth * depth) * (0.82 + 0.18 * Math.min(1, Math.max(0, (out.y + crownRadius) / (2 * crownRadius))));
    const normal = out.normalize().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.4, 0)).normalize();
    cards.add(pos.addScaledVector(vv, -s / 2), uu.multiplyScalar(s / 2), vv.multiplyScalar(s), normal, shade, shade);
  }
}

/** Laubbaum: Stamm, Hauptäste und eine Krone aus Blattbüscheln. */
function broadleafTree(seed) {
  const rng = mulberry32(seed);
  const fork = new THREE.Vector3((rng() - 0.5) * 0.3, 3.3, (rng() - 0.5) * 0.3);
  const wood = [limb(new THREE.Vector3(), fork, 0.32, 0.18, 10)];
  const crown = new THREE.Vector3(0, 5.6, 0);
  const cards = new Cards();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng();
    const d = i === 0 ? 0 : 1.0 + rng() * 0.9;
    const c = new THREE.Vector3(Math.cos(a) * d, i === 0 ? 6.7 : 4.5 + rng() * 2.0, Math.sin(a) * d);
    const r = i === 0 ? 1.5 : 1.0 + rng() * 0.6;
    wood.push(limb(fork.clone().add(new THREE.Vector3(0, -0.6 * rng(), 0)), c, 0.13, 0.03, 6));
    leafBall(cards, rng, c, r, 26, 1.35, crown, 3.0);
  }
  return { wood: mergeGeometries(wood), leaves: cards.build() };
}

/** Nadelbaum: Stamm und Etagen aus hängenden Zweigen. */
function coniferTree(seed) {
  const rng = mulberry32(seed);
  const H = 9 + rng() * 2.5;
  const wood = [limb(new THREE.Vector3(), new THREE.Vector3(0, H, 0), 0.24, 0.03, 9)];
  const cards = new Cards();
  const levels = 14;
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1);
    const y = 1.6 + t * (H - 2.4);
    const L = 2.7 * Math.pow(1 - t, 0.85) + 0.4;
    const nb = Math.round(7 - 3 * t);
    const a0 = rng() * Math.PI * 2;
    for (let j = 0; j < nb; j++) {
      const a = a0 + (j / nb) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const droop = 0.3 + rng() * 0.3 - t * 0.55; // untere Äste hängen, obere stehen
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const dir = out.clone().multiplyScalar(Math.cos(droop)).add(new THREE.Vector3(0, -Math.sin(droop), 0));
      const len = L * (0.85 + rng() * 0.3);
      const base = new THREE.Vector3(0, y + (rng() - 0.5) * 0.3, 0);
      const normal = out.clone().multiplyScalar(0.65).add(new THREE.Vector3(0, 0.75, 0)).normalize();
      const s1 = 0.85 + rng() * 0.15;
      cards.add(base, side.clone().multiplyScalar(len * 0.38), dir.clone().multiplyScalar(len), normal, 0.45, s1);
      const hang = new THREE.Vector3().crossVectors(dir, side).normalize();
      cards.add(base, hang.multiplyScalar(len * 0.17), dir.clone().multiplyScalar(len), normal, 0.4, s1 * 0.9);
    }
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    cards.add(new THREE.Vector3(0, H - 1.5, 0), new THREE.Vector3(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5), new THREE.Vector3(0, 2.1, 0), UP, 0.75, 1);
  }
  return { wood: mergeGeometries(wood), leaves: cards.build() };
}

/** Busch: niedriger Blattballen ohne sichtbaren Stamm. */
function bushTree(seed) {
  const rng = mulberry32(seed);
  const cards = new Cards();
  const crown = new THREE.Vector3(0, 0.5, 0);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Vector3((rng() - 0.5) * 1.0, 0.55 + rng() * 0.2, (rng() - 0.5) * 1.0);
    leafBall(cards, rng, c, 0.6, 16, 0.85, crown, 1.2, 0.8);
  }
  return { wood: null, leaves: cards.build() };
}

/** Textur: Büschel aus Laubblättern auf durchsichtigem Grund. */
function drawLeaves(c, S, rng) {
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const dark = [30, 62, 24];
  const light = [112, 152, 58];
  const n = 230;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const r = Math.sqrt(rng()) * S * (0.3 + 0.17 * t);
    const a = rng() * Math.PI * 2;
    const len = S * (0.075 + rng() * 0.045);
    const wid = len * (0.4 + rng() * 0.15);
    const col = mix(dark, light, Math.min(1, Math.max(0, t * 0.9 + (rng() - 0.5) * 0.35)));
    if (rng() < 0.06) col[0] += 40;
    c.save();
    c.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
    c.rotate(rng() * Math.PI * 2);
    c.fillStyle = `rgb(${col})`;
    c.beginPath();
    c.moveTo(-len / 2, 0);
    c.quadraticCurveTo(0, -wid, len / 2, 0);
    c.quadraticCurveTo(0, wid, -len / 2, 0);
    c.fill();
    c.strokeStyle = `rgba(${mix(col, [200, 220, 140], 0.35)},0.7)`;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-len / 2, 0);
    c.lineTo(len / 2, 0);
    c.stroke();
    c.restore();
  }
}

/** Textur: Nadelzweig, Ansatz unten (v = 0), Spitze oben. */
function drawFir(c, S, rng) {
  const needles = (x0, y0, x1, y1, n, len) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = x0 + dx * t;
      const y = y0 + dy * t;
      const g = (58 + rng() * 60) | 0;
      c.strokeStyle = `rgb(${(g * 0.42) | 0},${g},${(g * 0.5) | 0})`;
      c.lineWidth = 1.2 + rng() * 1.2;
      for (const sgn of [-1, 1]) {
        const a = ang + sgn * (0.75 + rng() * 0.5);
        const ll = len * (0.7 + rng() * 0.5) * (1 - 0.4 * t * (l > S * 0.2 ? 0 : 1));
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * ll, y + Math.sin(a) * ll);
        c.stroke();
      }
    }
  };
  // Canvas-y läuft nach unten: v = 0 (Ansatz) liegt am unteren Rand
  const cx = S / 2;
  c.lineCap = 'round';
  for (let y = S * 0.95; y > S * 0.1; y -= S * 0.042) {
    const v = 1 - y / S;
    const reach = S * 0.46 * Math.sin(Math.PI * Math.min(1, 0.18 + v * 0.95)) * (0.85 + rng() * 0.2);
    for (const sgn of [-1, 1]) {
      const x1 = cx + sgn * reach;
      const y1 = y - reach * (0.55 + rng() * 0.2);
      if (y1 < 4) continue;
      c.strokeStyle = '#3a2c1c';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(cx, y);
      c.lineTo(x1, y1);
      c.stroke();
      needles(cx, y, x1, y1, Math.max(6, (reach / 3.2) | 0), S * 0.05);
    }
  }
  c.strokeStyle = '#3a2c1c';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx, S);
  c.lineTo(cx, S * 0.06);
  c.stroke();
  needles(cx, S, cx, S * 0.04, 70, S * 0.05);
}

/** Textur: Rinde mit Längsrissen (kachelbar). */
function drawBark(c, S, rng) {
  c.fillStyle = '#4a3b2c';
  c.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const h = S * (0.06 + rng() * 0.25);
    const v = (30 + rng() * 80) | 0;
    c.fillStyle = `rgba(${v + 14},${v + 4},${v - 8},${0.3 + rng() * 0.4})`;
    for (const dy of [-S, 0, S]) c.fillRect(x, y + dy, 1 + rng() * 3, h);
  }
}
