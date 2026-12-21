// Feuerwerk für den Schluss der Vorführung: Raketen steigen vom unteren Rand auf und zerplatzen.
// Eigene Zeichenschleife auf einem Canvas, unabhängig von Simulation und 3D-Bühne.
const SCHWERKRAFT = 70; // px/s²
const FARBEN = [200, 265, 330, 45, 160, 15]; // Farbtöne (HSL)

export class Feuerwerk {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.raketen = [];
    this.funken = [];
    this.laeuft = false;
    this.bisNaechste = 0;
    this.ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  start() {
    if (this.laeuft) return;
    this.laeuft = true;
    this.bisNaechste = 0.2;
    this.zuletzt = performance.now();
    const bild = (jetzt) => {
      if (!this.laeuft) return;
      const dt = Math.min(0.05, (jetzt - this.zuletzt) / 1000);
      this.zuletzt = jetzt;
      if (this.canvas.offsetParent !== null) this.schritt(dt); // unsichtbar: nichts zeichnen
      requestAnimationFrame(bild);
    };
    requestAnimationFrame(bild);
  }

  stop() {
    this.laeuft = false;
    this.raketen = [];
    this.funken = [];
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  groesse() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return { w: r.width, h: r.height, dpr };
  }

  abschuss(w, h) {
    const x = w * (0.12 + Math.random() * 0.76);
    const hoehe = h * (0.08 + Math.random() * 0.24); // Zerplatzen im oberen Teil, über der Karte mit den QR-Codes
    const vy = -Math.sqrt(2 * SCHWERKRAFT * (h - hoehe)) * 1.02;
    this.raketen.push({ x, y: h + 4, vx: (Math.random() - 0.5) * 30, vy, ton: FARBEN[Math.floor(Math.random() * FARBEN.length)], spur: [] });
  }

  zerplatzen(r) {
    const n = this.ruhig ? 24 : 70;
    const tempo = 90 + Math.random() * 70;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const v = tempo * (0.55 + Math.random() * 0.45);
      this.funken.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, leben: 1, dauer: 1.4 + Math.random() * 0.9, ton: r.ton + (Math.random() - 0.5) * 30 });
    }
  }

  schritt(dt) {
    const { w, h, dpr } = this.groesse();
    const g = this.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Spuren langsam verblassen lassen statt hart zu löschen
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0, 0, 0, 0.22)';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';

    this.bisNaechste -= dt;
    if (this.bisNaechste <= 0) {
      this.abschuss(w, h);
      this.bisNaechste = this.ruhig ? 2.6 : 0.7 + Math.random() * 1.1;
    }

    for (const r of this.raketen) {
      r.vy += SCHWERKRAFT * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      g.fillStyle = `hsla(${r.ton}, 90%, 80%, 0.9)`;
      g.beginPath();
      g.arc(r.x, r.y, 1.8, 0, Math.PI * 2);
      g.fill();
      if (r.vy >= -12) { this.zerplatzen(r); r.weg = true; }
    }
    this.raketen = this.raketen.filter((r) => !r.weg);

    for (const f of this.funken) {
      f.vx *= 1 - 0.9 * dt;
      f.vy = f.vy * (1 - 0.9 * dt) + SCHWERKRAFT * 0.6 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.leben -= dt / f.dauer;
      g.fillStyle = `hsla(${f.ton}, 95%, ${55 + 25 * f.leben}%, ${Math.max(0, f.leben)})`;
      g.beginPath();
      g.arc(f.x, f.y, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    this.funken = this.funken.filter((f) => f.leben > 0);
    g.globalCompositeOperation = 'source-over';
  }
}
