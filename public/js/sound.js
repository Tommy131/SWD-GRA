// Fahrgeräusche, live mit Web Audio erzeugt (keine Audiodateien). Alles folgt der Simulation:
// Motor aus Drehzahl und Last (Zylindermodell in motor-worklet.js), Roll- und Windgeräusch aus v, dazu Bremse, Gangwechsel, Taster, GRA-Töne.
// Browser erlauben Ton erst nach einer Eingabe – der AudioContext entsteht deshalb beim ersten Klick.

const SPEICHER = 'gra-ton';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const INNEN = new Set(['fahrer', 'lenkrad', 'tacho', 'pedale']);
const TASTER = ['switchFn', 'plus', 'minus', 'resume'];

export class Sound {
  constructor() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SPEICHER)) ?? {}; } catch { /* Standard */ }
    this.an = s.an ?? true;
    this.laut = clamp(s.laut ?? 0.6);
    this.ctx = null;
    this.aktiv = false;
    this.vorher = {};
    const wecken = () => {
      if (!this.ctx) this.baue();
      if (this.gewollt) this.ctx.resume();
    };
    for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, wecken, true);
    document.addEventListener('visibilitychange', () => document.hidden && this.stumm());
  }

  setze({ an = this.an, laut = this.laut }) {
    this.an = an;
    this.laut = clamp(laut);
    localStorage.setItem(SPEICHER, JSON.stringify({ an: this.an, laut: this.laut }));
  }

  // ---------------------------------------------------------------------------------
  baue() {
    const c = (this.ctx = new AudioContext());
    const gain = (v, ziel) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(ziel);
      return g;
    };
    const filter = (type, f, q, ziel) => {
      const x = c.createBiquadFilter();
      x.type = type;
      x.frequency.value = f;
      x.Q.value = q;
      x.connect(ziel);
      return x;
    };
    const grenze = c.createDynamicsCompressor(); // schützt vor Übersteuern
    grenze.threshold.value = -14;
    grenze.ratio.value = 8;
    grenze.connect(c.destination);
    this.haupt = gain(0, grenze);
    this.karosserie = filter('lowpass', 1500, 0.5, this.haupt); // innen gedämpft, außen offen
    this.fx = gain(1, this.haupt);

    // Innenraum: leichte Resonanz der Kabine und kurzer Nachhall
    this.kabine = c.createBiquadFilter();
    this.kabine.type = 'peaking';
    this.kabine.frequency.value = 125;
    this.kabine.Q.value = 0.9;
    this.kabine.connect(this.karosserie);
    const raum = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 0.16, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const x = ir.getChannelData(k);
      for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.03));
    }
    raum.buffer = ir;
    raum.connect(this.karosserie);
    this.hall = gain(0.2, raum);
    this.motorPegel = gain(0, this.kabine);
    this.motorPegel.connect(this.hall);
    this.motor = null;
    // AudioWorklet gibt es nur über HTTPS oder localhost; sonst bleiben die übrigen Geräusche
    c.audioWorklet?.addModule('js/motor-worklet.js').then(() => {
      const m = new AudioWorkletNode(c, 'motor', { numberOfInputs: 0, outputChannelCount: [2] });
      m.connect(this.motorPegel);
      this.motor = { rpm: m.parameters.get('rpm'), last: m.parameters.get('last'), an: m.parameters.get('an') };
    }).catch((e) => console.error('Motorklang nicht verfügbar', e));

    // Rauschen als gemeinsame Quelle für Reifen, Wind, Bremse
    const puffer = (this.rauschen = c.createBuffer(1, c.sampleRate * 3, c.sampleRate));
    const d = puffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const quelle = c.createBufferSource();
    quelle.buffer = puffer;
    quelle.loop = true;
    quelle.start();
    const band = (type, f, q, ziel) => {
      const pegel = gain(0, ziel);
      const flt = filter(type, f, q, pegel);
      quelle.connect(flt);
      return { pegel: pegel.gain, f: flt.frequency };
    };
    this.reifen = band('bandpass', 170, 0.7, this.karosserie);
    this.wind = band('bandpass', 500, 0.4, this.haupt);
    this.bremse = band('bandpass', 1500, 1.2, this.karosserie);
    this.boe = 0; // langsam schwankender Wind statt gleichmäßigem Rauschen
  }

  // ---------------------------------------------------------------------------------
  /** Einzelton mit Ausklang */
  ton(f, { nach = 0, dauer = 0.18, pegel = 0.12, art = 'sine' } = {}) {
    const c = this.ctx;
    const t = c.currentTime + nach;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = art;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pegel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dauer);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + dauer + 0.02);
  }

  /** Kurzes Geräusch: Klick eines Tasters, Einrasten eines Gangs */
  klick(f, { nach = 0, dauer = 0.03, pegel = 0.3 } = {}) {
    const c = this.ctx;
    const t = c.currentTime + nach;
    const q = c.createBufferSource();
    const b = c.createBiquadFilter();
    const g = c.createGain();
    q.buffer = this.rauschen;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = 1.5;
    g.gain.setValueAtTime(pegel, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dauer);
    q.connect(b).connect(g).connect(this.fx);
    q.start(t, Math.random() * 2);
    q.stop(t + dauer + 0.02);
  }

  /** Anlasser: Surren, das bei jeder Verdichtung schwerer wird; danach springt der Motor an */
  anlasser() {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 0.7;
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < 6; i++) {
      const s = t + i * 0.125;
      o.frequency.setValueAtTime(205 + i * 5, s);
      o.frequency.linearRampToValueAtTime(158 + i * 6, s + 0.07);
      g.gain.linearRampToValueAtTime(0.2, s + 0.02);
      g.gain.linearRampToValueAtTime(0.09, s + 0.11);
      this.klick(240, { nach: i * 0.125, dauer: 0.08, pegel: 0.35 });
    }
    g.gain.linearRampToValueAtTime(0, t + 0.82);
    o.connect(f).connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + 0.85);
    this.zuendung = t + 0.74;
  }

  /** Hinweistöne der GRA; mode = off | standby | active */
  ereignis(ev, mode) {
    if (!this.hoerbar) return;
    if (ev.kind === 'warn') for (let i = 0; i < 3; i++) this.ton(880, { nach: i * 0.2, dauer: 0.13, pegel: 0.16, art: 'triangle' });
    else if (ev.kind === 'ignored') this.ton(210, { dauer: 0.14, pegel: 0.1, art: 'triangle' });
    else if (mode !== this.mode) {
      const folge = { active: [660, 990], standby: this.mode === 'off' ? [520, 660] : [780, 520], off: [520, 350] }[mode];
      folge.forEach((f, i) => this.ton(f, { nach: i * 0.11 }));
    }
    this.mode = mode;
  }

  /** Neustart der Simulation: Vergleichswerte verwerfen, damit kein Sprung hörbar wird */
  reset(sim) {
    this.vorher = {};
    this.mode = sim.rolle;
    this.steht = sim.veh.v === 0;
  }

  get hoerbar() {
    return this.aktiv && this.an && this.ctx?.state === 'running';
  }

  stumm() {
    this.gewollt = false;
    if (!this.ctx || !this.aktiv) return;
    this.aktiv = false;
    this.haupt.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    clearTimeout(this.pause);
    this.pause = setTimeout(() => !this.gewollt && this.ctx.suspend(), 500);
  }

  /**
   * Je Bild aufrufen.
   * @param spielt  Ansicht sichtbar und nicht pausiert
   * @param leise   erklärendes Kapitel: Fahrgeräusch zurücknehmen
   * @param pegel   0…1, langsames Ausblenden am Schluss der Vorführung
   */
  update(spielt, sim, kamera, leise, pegel = 1) {
    if (!spielt || !this.an) return this.stumm();
    this.gewollt = true;
    const c = this.ctx;
    if (!c) return;
    if (c.state !== 'running') {
      c.resume();
      return;
    }
    if (!this.aktiv) {
      this.aktiv = true;
      this.vorher = {};
      this.mode = sim.rolle;
    }
    const t = c.currentTime;
    const zu = (param, wert, tau = 0.06) => param.setTargetAtTime(wert, t, tau);
    const { veh, input } = sim;
    const kmh = veh.v * 3.6;

    // Schaltvorgänge, Taster, Pedale
    const p = this.vorher;
    if (this.steht) {
      this.steht = false;
      this.anlasser();
    }
    if (p.gear !== undefined) {
      if (p.gear !== veh.gear) {
        this.klick(300, { dauer: 0.07, pegel: 0.5 });
        this.klick(1100, { nach: 0.05, dauer: 0.03, pegel: 0.25 });
      }
      for (const b of TASTER) if (!!input[b] !== p[b]) this.klick(input[b] ? 2600 : 1900, { dauer: 0.018, pegel: input[b] ? 0.35 : 0.2 });
      if (!!input.clutch !== p.clutch) this.klick(180, { dauer: 0.06, pegel: 0.3 });
    }
    p.gear = veh.gear;
    p.clutch = !!input.clutch;
    for (const b of TASTER) p[b] = !!input[b];

    // Motor: Last aus Antriebskraft, im Leerlauf aus dem Gaspedal
    const innen = INNEN.has(kamera);
    const last = clamp(Math.max((veh.aEngine - 0.1) / 3, veh.clutchPos > 0.5 || veh.gear === 0 ? veh.gasPos * 0.6 : 0));
    const seitStart = t - (this.zuendung ?? -9);
    const laeuft = seitStart > 0;
    const hochlauf = laeuft && seitStart < 0.45; // beim Anspringen kurz hochdrehen
    if (this.motor) {
      zu(this.motor.rpm, hochlauf ? 1750 : veh.rpm, 0.02);
      zu(this.motor.last, hochlauf ? 0.45 : last, 0.03);
      zu(this.motor.an, laeuft ? 1 : 0, 0.02);
    }
    // Bei gleichmäßiger Fahrt tritt der Motor zurück, beim Beschleunigen nach vorn
    zu(this.motorPegel.gain, (innen ? 0.95 : 1.15) * (0.62 + 0.38 * Math.sqrt(last) + (veh.rpm < 1200 ? 0.5 : 0)), 0.1);

    // Fahrbahn, Wind, Bremse
    this.boe += (Math.random() - 0.5 - this.boe * 0.5) * 0.05;
    zu(this.reifen.pegel, 0.3 * clamp(kmh / 130) * (1 + this.boe), 0.2);
    zu(this.reifen.f, 120 + kmh * 0.9, 0.2);
    zu(this.wind.pegel, (innen ? 0.025 : 0.06) * clamp(kmh / 130) ** 2 * (1 + 3 * this.boe), 0.3);
    zu(this.wind.f, 350 + kmh * 3, 0.3);
    zu(this.bremse.pegel, 0.05 * veh.brakePos * clamp(kmh / 40), 0.06);

    zu(this.karosserie.frequency, innen ? 1500 : 7000, 0.25);
    zu(this.kabine.gain, innen ? 4 : 0, 0.25);
    zu(this.hall.gain, innen ? 0.22 : 0.05, 0.25);
    zu(this.haupt.gain, this.laut * (leise ? 0.45 : 1) * pegel, pegel < 1 ? 0.5 : 0.15);
  }
}
