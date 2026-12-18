// 3D-Bühne: Fahrzeug mit Cockpit (Lenkradtasten, Pedale, Schalthebel, Kombiinstrument),
// Landstraße/Autobahn und Röntgenansicht der Steuergeräte mit Signalfluss.
// Das Fahrzeug steht im Ursprung, die Umgebung bewegt sich (Fahrtrichtung −z).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createCluster } from './cluster.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WHEEL_C = V(-0.37, 0.98, -0.38); // Lenkradmitte
const WHEEL_TILT = -0.36;

export const CAMERAS = {
  fahrer: { pos: V(-0.37, 1.24, 0.32), target: V(-0.37, 1.0, -3), fov: 64, label: 'Fahrersicht' },
  lenkrad: { pos: V(-0.31, 1.15, 0.1), target: V(-0.37, 0.98, -0.4), fov: 44, label: 'Lenkradtasten' },
  tacho: { pos: V(-0.37, 1.35, -0.3), target: V(-0.37, 1.12, -0.6), fov: 40, label: 'Kombiinstrument' },
  pedale: { pos: V(0.1, 0.92, 0.12), target: V(-0.33, 0.4, -0.66), fov: 54, label: 'Pedale und Schalthebel' },
  aussen: { pos: V(-3.9, 2.0, 6.8), target: V(0, 0.75, -1.2), fov: 42, label: 'Außenansicht', sway: 1 },
  system: { pos: V(4.6, 4.3, 3.2), target: V(0, 0.7, -0.75), fov: 44, label: 'Systemarchitektur', xray: 1, sway: 0.35 },
  orbit: { pos: V(0, 2.3, 7), target: V(0, 0.7, 0), fov: 40, label: 'Rundumsicht', orbit: 1 },
};

// Steuergeräte (Röntgenansicht) – Positionen im Fahrzeug
const ECUS = {
  fsg: { pos: V(0.05, 0.56, -0.62), label: V(1.25, 1.55, 0.55), color: 0x3ad1ff, title: 'Funktions-Steuergerät', size: 0.2 },
  lenkrad: { pos: V(-0.37, 1.02, -0.36), label: V(-1.35, 2.0, 0.35), color: 0xa78bfa, title: 'Lenkrad', size: 0.1 },
  bremse: { pos: V(0.6, 0.72, -1.55), label: V(1.55, 1.45, -2.2), color: 0xff5a4f, title: 'Bremse', size: 0.14 },
  getriebe: { pos: V(0.0, 0.42, -1.2), label: V(0.95, -0.1, -1.0), color: 0xf5b942, title: 'Getriebe', size: 0.15 },
  motor: { pos: V(-0.35, 0.78, -1.8), label: V(-0.9, 1.65, -3.1), color: 0x35d07f, title: 'Motor', size: 0.18 },
  anzeige: { pos: V(-0.37, 1.13, -0.64), label: V(-1.45, 2.15, -1.25), color: 0x38bdf8, title: 'Anzeige (Tacho)', size: 0.1 },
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

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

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

  buildSky() {
    const geo = new THREE.SphereGeometry(600, 32, 16);
    const top = new THREE.Color(0x4f86c6);
    const mid = new THREE.Color(0xbcd6ec);
    const bottom = new THREE.Color(0xdfe9f1);
    const colors = [];
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 600;
      const c = y > 0.05 ? mid.clone().lerp(top, Math.min(1, (y - 0.05) / 0.5)) : bottom.clone().lerp(mid, Math.max(0, (y + 0.1) / 0.15));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.scene.add(sky);
    this.scene.fog = new THREE.Fog(0xcfdde9, 60, 420);

    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a5a3a, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
    sun.position.set(-6, 10, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -5;
    sc.right = 5;
    sc.top = 5;
    sc.bottom = -5;
    sc.near = 1;
    sc.far = 30;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
  }

  buildWorld() {
    const world = new THREE.Group();
    this.scene.add(world);
    // Boden und Straße
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), this.mat(0x6e8f4e, { roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    world.add(ground);
    // Zweispurige Richtungsfahrbahn, das Fahrzeug fährt rechts (x = 0)
    const road = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1400), this.mat(0x3a3f45, { roughness: 0.92 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(-1.7, 0, 0);
    road.receiveShadow = true;
    world.add(road);
    const shoulder = this.mat(0xf2f2f2, { roughness: 0.7 });
    for (const x of [-5.5, 2.05]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 1400), shoulder);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.005, 0);
      world.add(line);
    }

    // Bewegte Elemente: Leitlinien, Leitpfosten, Leitplanke, Bäume
    this.movers = [];
    const addMover = (mesh, positions, period) => {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      world.add(mesh);
      this.movers.push({ mesh, positions, period });
    };
    const span = 420;

    const dashGeo = new THREE.PlaneGeometry(0.15, 6);
    dashGeo.rotateX(-Math.PI / 2);
    const dashes = [];
    for (let z = 0; z < span; z += 18) {
      dashes.push(V(-1.75, 0.006, z));
    }
    addMover(new THREE.InstancedMesh(dashGeo, shoulder, dashes.length), dashes, span);

    const postGeo = new THREE.BoxGeometry(0.1, 0.9, 0.1);
    postGeo.translate(0, 0.45, 0);
    const posts = [];
    for (let z = 0; z < span; z += 25) posts.push(V(3.0, 0, z));
    const postMesh = new THREE.InstancedMesh(postGeo, this.mat(0xf4f4f4), posts.length);
    postMesh.castShadow = true;
    addMover(postMesh, posts, span);

    const railGeo = new THREE.BoxGeometry(0.06, 0.3, 4.05);
    railGeo.translate(0, 0.62, 0);
    const rails = [];
    for (let z = 0; z < span; z += 4) rails.push(V(-6.4, 0, z));
    addMover(new THREE.InstancedMesh(railGeo, this.mat(0xb8c0c8, { metalness: 0.7, roughness: 0.35 }), rails.length), rails, span);

    // Bäume: Stamm + Krone als getrennte Instanzen
    const rng = mulberry32(7);
    const trees = [];
    for (let i = 0; i < 160; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side < 0 ? -10 - rng() * 45 : 6 + rng() * 45;
      trees.push(V(x, 0, rng() * span));
    }
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 2, 6);
    trunkGeo.translate(0, 1, 0);
    const crownGeo = new THREE.ConeGeometry(1.6, 4.5, 7);
    crownGeo.translate(0, 4, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, this.mat(0x6b4a2f), trees.length);
    const crowns = new THREE.InstancedMesh(crownGeo, this.mat(0x2f6b3a, { roughness: 0.9, flatShading: true }), trees.length);
    crowns.castShadow = true;
    addMover(trunks, trees, span);
    addMover(crowns, trees, span);
    this.treeScale = trees.map(() => 0.7 + rng() * 0.8);

    // Hügel am Horizont
    const hillMat = this.mat(0x7f9a6a, { roughness: 1, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(40 + rng() * 50, 9, 6), hillMat);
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
    for (const mover of this.movers) {
      const isTree = mover.positions.length === this.treeScale?.length;
      mover.positions.forEach((p, i) => {
        const z = ((((p.z + dist) % mover.period) + mover.period) % mover.period) - mover.period + 40;
        const k = isTree ? this.treeScale[i] : 1;
        s.set(k, k, k);
        m.compose(V(p.x, p.y, z), q, s);
        mover.mesh.setMatrixAt(i, m);
      });
      mover.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  buildCar() {
    const car = new THREE.Group();
    this.car = car;
    this.scene.add(car);
    this.bodyMats = [];
    const paint = new THREE.MeshPhysicalMaterial({ color: 0x1f5fa8, metalness: 0.6, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2833, metalness: 0.2, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.62 });
    const trim = this.mat(0x15191e, { roughness: 0.5, transparent: true });
    this.bodyMats.push({ m: paint, base: 1 }, { m: glass, base: 0.62 }, { m: trim, base: 1 });

    // Karosserie aus Vorderwagen, Heck und zwei Türen – der Innenraum bleibt von oben offen,
    // damit Kameras im Fahrzeug Pedale und Mittelkonsole sehen.
    const part = (w, h, d, x, y, z, r = 0.12) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), paint);
      m.position.set(x, y, z);
      m.castShadow = true;
      car.add(m);
      return m;
    };
    part(1.84, 0.62, 1.36, 0, 0.56, -1.545); // Vorderwagen bis zur Stirnwand
    part(1.84, 0.62, 0.98, 0, 0.56, 1.735); // Heck
    part(0.12, 0.62, 2.4, -0.86, 0.56, 0.1, 0.05); // Tür links
    part(0.12, 0.62, 2.4, 0.86, 0.56, 0.1, 0.05); // Tür rechts
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 2.4), trim);
    sill.position.set(0, 0.29, 0.1);
    car.add(sill);
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.54, 2.15, 4, 0.16), glass);
    cabin.position.set(0, 1.12, 0.32);
    car.add(cabin);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.07, 1.6, 3, 0.03), paint);
    roof.position.set(0, 1.4, 0.5);
    roof.castShadow = true;
    car.add(roof);
    for (const x of [-0.76, 0.76]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.06), trim);
      pillar.position.set(x, 1.12, -0.66);
      pillar.rotation.x = -0.6;
      car.add(pillar);
      for (const z of [0.62, 1.28]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, z > 1 ? 0.16 : 0.09), paint);
        p.position.set(x, 1.12, z);
        car.add(p);
      }
    }
    // Lichter
    const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 });
    const tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2a1a, emissiveIntensity: 0.6 });
    this.tailMat = tail;
    for (const x of [-0.62, 0.62]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.05), head);
      h.position.set(x, 0.72, -2.23);
      car.add(h);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.05), tail);
      t.position.set(x, 0.76, 2.23);
      car.add(t);
    }
    // Räder
    this.wheels = [];
    const tire = this.mat(0x111111, { roughness: 0.85 });
    const rim = this.mat(0xc9ced4, { metalness: 0.9, roughness: 0.25 });
    for (const [x, z] of [[-0.83, -1.4], [0.83, -1.4], [-0.83, 1.4], [0.83, 1.4]]) {
      const w = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28), tire);
      t.rotation.z = Math.PI / 2;
      t.castShadow = true;
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.25, 10), rim);
      r.rotation.z = Math.PI / 2;
      w.add(t, r);
      w.position.set(x, 0.34, z);
      car.add(w);
      this.wheels.push(w);
    }
    // Schatten-Fänger unter dem Auto
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 5), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.012;
    car.add(contact);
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
    const dash = new THREE.Mesh(new RoundedBoxGeometry(1.66, 0.2, 0.5, 3, 0.06), soft);
    dash.position.set(0, 0.94, -0.78);
    car.add(dash);
    const hood = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.22, 3, 0.04), soft);
    hood.position.set(-0.37, 1.2, -0.72);
    car.add(hood);
    const fire = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.62, 0.02), dark);
    fire.position.set(0, 0.58, -0.86);
    car.add(fire);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 1.8), this.mat(0x2a2f35, { roughness: 1 }));
    floor.position.set(0, 0.27, -0.2);
    car.add(floor);
    const console = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.4, 0.9, 3, 0.04), soft);
    console.position.set(0, 0.5, -0.4);
    car.add(console);
    const seatMat = this.mat(0x30353c, { roughness: 0.95 });
    for (const x of [-0.37, 0.37]) {
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.14, 0.5, 3, 0.05), seatMat);
      seat.position.set(x, 0.5, 0.45);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.65, 0.12, 3, 0.05), seatMat);
      back.position.set(x, 0.85, 0.74);
      back.rotation.x = 0.15;
      car.add(seat, back);
    }

    // Kombiinstrument
    this.cluster = createCluster();
    this.clusterTex = new THREE.CanvasTexture(this.cluster.canvas);
    this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    this.clusterTex.anisotropy = 8;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.18), new THREE.MeshBasicMaterial({ map: this.clusterTex, toneMapped: false }));
    screen.position.set(-0.37, 1.13, -0.6);
    screen.rotation.x = -0.22;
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
    for (const [key, x, w] of [['clutch', -0.57, 0.1], ['brake', -0.39, 0.13], ['gas', -0.2, 0.08]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.66, -0.8);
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
    foot.position.set(-0.4, 0.75, -0.35);
    car.add(foot);

    // Schalthebel (H-Schema)
    const gate = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.01, 0.14, 2, 0.004), dark);
    gate.position.set(0, 0.705, -0.25);
    car.add(gate);
    const lever = new THREE.Group();
    lever.position.set(0, 0.705, -0.25);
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
      mk('Schalter<small>DT_Switch_Function</small>', wl(-0.2, 0.07), 'lenkrad', 'left'),
      mk('Resume<small>DT_Resume</small>', wl(-0.2, -0.065), 'lenkrad', 'left'),
      mk('Plus<small>DT_v_soll_plus</small>', wl(0.2, 0.07), 'lenkrad', 'right'),
      mk('Minus<small>DT_v_soll_neg</small>', wl(0.2, -0.065), 'lenkrad', 'right'),
      mk('Kupplung<small>Kupplungspedal</small>', V(-0.62, 0.52, -0.62), 'pedale'),
      mk('Bremse<small>Bremspedal</small>', V(-0.4, 0.55, -0.6), 'pedale'),
      mk('Gas<small>kein GRA-Eingang</small>', V(-0.18, 0.52, -0.62), 'pedale'),
      mk('Schalthebel', V(0.1, 0.78, -0.22), 'pedale'),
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
    for (const w of this.wheels) w.rotation.x -= (veh.v * dt) / 0.34;
    this.car.position.y = Math.sin(this.time * 9) * 0.002 * Math.min(1, veh.v / 20);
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
    if (this.cluster.draw({ kmh: sim.kmh, rpm: veh.rpm, gear: veh.gear, mode: sim.mode, funktionsstatus: out.funktionsstatus, vSollDisplay: out.vSollDisplay, clutch: inp.clutch, brake: inp.brake })) {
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
      pos = V(Math.sin(a) * 7, 2.3 + Math.sin(this.time * 0.3) * 0.3, Math.cos(a) * 7);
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
      const inside = (p) => Math.abs(p.x) < 0.95 && p.y < 1.45 && Math.abs(p.z) < 2.3;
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
    const raw = Math.round(sim.kmh * 256);
    const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
    const sig = {
      lenkrad: `DT_Switch_Function ${inp.switchFn ? 1 : 0} · DT_v_soll_plus ${inp.plus ? 1 : 0}<br>DT_v_soll_neg ${inp.minus ? 1 : 0} · DT_Resume ${inp.resume ? 1 : 0}`,
      bremse: `Bremspedal ${inp.brake ? 1 : 0}<br>v_ist ${fmt(sim.kmh)} km/h (uint16 ${raw})`,
      getriebe: `Kupplungspedal ${inp.clutch ? 1 : 0}`,
      motor: `a_soll ${out.aSoll >= 0 ? '+' : ''}${fmt(out.aSoll, 2)} m/s² (int8 ${out.aSollRaw})<br>Funktion aktiv ${out.funktionAktiv}`,
      anzeige: `Funktionsstatus ${out.funktionsstatus}<br>v_soll ${out.vSollDisplay} km/h (uint8)`,
      fsg: `Zustand <b class="mode-${sim.mode}">${sim.mode}</b> · Freigabe ${sim.lastResult.freigabe.ok ? '✔' : '✘'}`,
    };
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
      anzeige: out.funktionsstatus ? 0.6 : 0.3,
    };
    for (const l of this.links) {
      l.activity += (activity[l.from] - l.activity) * Math.min(1, dt * 6);
      const hl = this.highlight === l.from || this.highlight === 'fsg';
      l.phase += dt * (0.25 + l.activity * 0.9);
      l.tube.material.opacity = 0.25 + 0.5 * l.activity + (hl ? 0.25 : 0);
      l.pulses.forEach((p, i) => {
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
