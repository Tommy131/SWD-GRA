// Simulation: Funktionssteuergerät (gra-logic) + einfaches Fahrzeugmodell mit Schaltgetriebe.
// Läuft vollständig lokal im Browser – jede Besucherin, jeder Besucher hat eine eigene Instanz.
import * as AKTUELL from './variante.js';

const ECU_DT = AKTUELL.CYCLE_MS / 1000; // Zykluszeit des Funktionssteuergeräts
const RPM_PER_KMH = [0, 115, 66, 46, 36, 29, 24]; // Gang 0 = Leerlauf
const GEAR_FORCE = [0, 1.0, 0.8, 0.62, 0.5, 0.42, 0.36];
const A_ENGINE = 4.2; // m/s² im 1. Gang bei voller Last
const A_BRAKE = 2.8; // Betriebsbremsung, komfortabel
const drag = (v) => 0.15 + 0.00045 * v * v; // Roll- und Luftwiderstand, m/s²

export class Simulation {
  /** @param variante  Anforderungsvariante mit createGra, step … (siehe public/varianten) */
  constructor(variante = AKTUELL) {
    this.variante = variante;
    this.listeners = new Set();
    this.reset();
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  reset({ kmh = 0, gear = 0 } = {}) {
    this.t = 0;
    this.acc = 0;
    this.gra = this.variante.createGra();
    this.input = { switchFn: 0, plus: 0, minus: 0, resume: 0, brake: 0, clutch: 0, gas: 0, lostLenkrad: 0, lostBremse: 0, lostGetriebe: 0, fault: 0 };
    this.veh = { v: kmh / 3.6, gear, gasPos: 0, brakePos: 0, clutchPos: 0, aEngine: 0, a: 0, dist: 0, rpm: 800 };
    this.timers = [];
    this.driver = null; // Fahrermodell für Szenarien
    this.log = [];
    this.coverage = new Map(); // id → Anzahl
    this.lastResult = null;
    this.lastEvents = [];
    this.notice = null;
    this.ecu();
    this.emit('reset');
  }

  emit(type, data) {
    for (const fn of this.listeners) fn(type, data, this);
  }

  get kmh() {
    return this.veh.v * 3.6;
  }
  get mode() {
    return this.gra.mode;
  }
  /** off | standby | active – unabhängig davon, wie die Variante ihre Zustände nennt */
  get rolle() {
    return this.variante.ROLLE[this.gra.mode];
  }

  /** Taste kurz drücken (0 → 1 → 0) */
  press(...buttons) {
    for (const b of buttons) this.input[b] = 1;
    this.timers.push({ at: this.t + 0.25, fn: () => buttons.forEach((b) => (this.input[b] = 0)) });
  }

  /** Gangwechsel – nur bei getretener Kupplung möglich (Schaltgetriebe) */
  shift(gear) {
    if (!this.input.clutch) {
      this.notice = { t: this.t, text: 'Zum Schalten zuerst die Kupplung treten.' };
      this.emit('notice', this.notice);
      return false;
    }
    this.veh.gear = Math.max(0, Math.min(6, gear));
    this.emit('gear', this.veh.gear);
    return true;
  }

  after(seconds, fn) {
    this.timers.push({ at: this.t + seconds, fn });
  }

  /** Fahrermodell: hält eine Zielgeschwindigkeit mit Gas und schaltet selbst (inkl. Kupplung) */
  setDriver(targetKmh) {
    this.driver = targetKmh == null ? null : { target: targetKmh, shiftUntil: 0, i: 0 };
    if (!this.driver) this.input.gas = 0;
  }

  /** Startzustand „Fahrer hält die Geschwindigkeit bereits“ – ohne Einschwingen */
  primeDriver() {
    const veh = this.veh;
    if (!this.driver || veh.gear === 0) return;
    const hold = drag(veh.v) / (A_ENGINE * GEAR_FORCE[veh.gear]);
    veh.gasPos = this.input.gas = hold;
    veh.aEngine = drag(veh.v);
  }

  update(dt) {
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= ECU_DT) {
      this.acc -= ECU_DT;
      this.t += ECU_DT;
      this.runTimers();
      this.runDriver();
      this.ecu();
      this.vehicle(ECU_DT);
    }
  }

  runTimers() {
    if (!this.timers.length) return;
    const due = this.timers.filter((x) => x.at <= this.t + 1e-9);
    if (!due.length) return;
    this.timers = this.timers.filter((x) => x.at > this.t + 1e-9);
    due.forEach((x) => x.fn());
  }

  runDriver() {
    const d = this.driver;
    if (!d) return;
    const veh = this.veh;
    const kmh = this.kmh;
    if (this.t < d.shiftUntil) return;
    const rpm = kmh * RPM_PER_KMH[veh.gear];
    const wantUp = veh.gear === 0 ? d.target > kmh + 1 : rpm > 3300 && veh.gear < 6;
    const wantDown = veh.gear > 1 && rpm < 1250;
    if (wantUp || wantDown) {
      const next = veh.gear + (wantUp ? 1 : -1);
      this.input.gas = 0;
      this.input.clutch = 1;
      d.shiftUntil = this.t + 0.9;
      this.after(0.35, () => this.shift(next));
      this.after(0.7, () => (this.input.clutch = 0));
      return;
    }
    const hold = drag(veh.v) / (A_ENGINE * GEAR_FORCE[veh.gear] || 1);
    const err = d.target - kmh;
    d.i = Math.max(-2, Math.min(2, d.i + err * ECU_DT));
    this.input.gas = Math.max(0, Math.min(1, hold + 0.09 * err + 0.05 * d.i));
  }

  ecu() {
    const inp = { ...this.input, vIstRaw: this.variante.kmhToRaw(this.kmh) };
    const r = this.variante.step(this.gra, inp);
    this.lastResult = r;
    for (const ev of r.events) {
      const entry = { t: this.t, ...ev };
      this.log.push(entry);
      if (this.log.length > 400) this.log.shift();
      for (const id of ev.ids) this.coverage.set(id, (this.coverage.get(id) ?? 0) + 1);
      this.emit('event', entry);
    }
    for (const id of r.active) if (!this.coverage.has(id)) this.coverage.set(id, 1);
  }

  vehicle(dt) {
    const veh = this.veh;
    const inp = this.input;
    const out = this.lastResult.outputs;
    // Pedalstellungen glätten (für die Animation und die Kraft)
    const follow = (cur, target, rate) => cur + Math.max(-rate * dt, Math.min(rate * dt, target - cur));
    veh.gasPos = follow(veh.gasPos, inp.gas, 3);
    veh.brakePos = follow(veh.brakePos, inp.brake ? 1 : 0, 8);
    veh.clutchPos = follow(veh.clutchPos, inp.clutch ? 1 : 0, 8);

    const kmh = veh.v * 3.6;
    const rpmRaw = kmh * RPM_PER_KMH[veh.gear];
    const engaged = veh.gear > 0 && veh.clutchPos < 0.5;
    veh.rpm = engaged ? Math.max(800, rpmRaw) : 800 + veh.gasPos * 2500;
    const rpmFactor = veh.rpm > 6500 ? 0 : veh.rpm < 1000 ? 0.45 : 1;
    const aMax = A_ENGINE * GEAR_FORCE[veh.gear] * rpmFactor;

    // Motor: Fahrerwunsch oder a_soll der GRA (das Größere gewinnt), nur bei eingekuppeltem Gang
    let aCmd = -Infinity;
    if (engaged) {
      const fahrer = veh.gasPos * aMax - drag(veh.v);
      if (out.funktionAktiv) {
        // Der Motor setzt a_soll um. Ohne Anforderung (a_soll = 0) rollt das Fahrzeug aus.
        // Übertreten mit dem Gaspedal bleibt möglich.
        // Bei negativer Anforderung hilft die Motorbremse, soweit die Variante das vorsieht.
        const gra = this.variante.SCHUB ? Math.max(out.aSoll, -drag(veh.v) - this.variante.SCHUB) : out.aSollRaw > 0 ? out.aSoll : -drag(veh.v);
        aCmd = veh.gasPos > 0.05 ? Math.max(fahrer, gra) : gra;
      } else {
        aCmd = fahrer;
      }
      aCmd = Math.min(aCmd, aMax - drag(veh.v));
    }
    const target = engaged ? aCmd + drag(veh.v) : 0; // Antriebsanteil
    veh.aEngine += (target - veh.aEngine) * Math.min(1, dt / 0.3); // Motorträgheit
    let a = veh.aEngine - drag(veh.v) - veh.brakePos * A_BRAKE;
    if (veh.v <= 0 && a < 0) a = 0;
    veh.a = a;
    veh.v = Math.max(0, veh.v + a * dt);
    veh.dist += veh.v * dt;
  }

  /** Gasstellung, mit der die aktuelle Geschwindigkeit gehalten wird */
  holdGas() {
    const gf = A_ENGINE * GEAR_FORCE[this.veh.gear];
    return gf ? Math.min(1, drag(this.veh.v) / gf) : 0;
  }

  coverageIds() {
    return new Set(this.coverage.keys());
  }
}

// ---------------------------------------------------------------------------------------
// Szenario-Abspieler: Schritte nacheinander, jeweils mit Aktion, Untertitel, Kamera und Wartebedingung.
export class ScenarioPlayer {
  constructor(sim) {
    this.sim = sim;
    this.scenario = null;
  }

  load(scenario) {
    this.scenario = scenario;
    this.paused = false;
    this.i = -1;
    this.waitUntil = 0;
    this.waitFn = null;
    this.waitTimeout = 0;
    this.done = false;
    this.caption = null;
    this.cam = scenario.cam ?? 'fahrer';
    const st = scenario.start ?? {};
    this.sim.reset({ kmh: st.kmh ?? 0, gear: st.gear ?? 0 });
    if (st.driver) {
      this.sim.setDriver(st.driver);
      this.sim.primeDriver();
    }
    this.next();
  }

  next() {
    this.i++;
    const s = this.scenario.steps[this.i];
    if (!s) {
      this.done = true;
      this.sim.emit('scenario-end', this.scenario);
      return;
    }
    for (const a of [].concat(s.do ?? [])) this.action(a);
    if (s.say) {
      this.caption = { title: s.say[0], text: s.say[1], step: this.i };
      this.sim.emit('caption', this.caption);
    }
    if (s.cam) {
      this.cam = s.cam;
      this.sim.emit('camera', s.cam);
    }
    const t = this.sim.t;
    if (typeof s.wait === 'function') {
      this.waitFn = s.wait;
      this.waitUntil = t + (s.min ?? 0.5);
      this.waitTimeout = t + (s.timeout ?? 20);
    } else {
      this.waitFn = null;
      this.waitUntil = t + (s.wait ?? 2);
    }
  }

  action(a) {
    const sim = this.sim;
    const [cmd, arg] = a.split(':');
    switch (cmd) {
      case 'press': sim.press(...arg.split('+')); break;
      case 'hold': sim.input[arg] = 1; break;
      case 'release': sim.input[arg] = 0; break;
      case 'gas': sim.input.gas = +arg; break;
      case 'gear': sim.shift(+arg); break;
      case 'driver': sim.setDriver(arg === 'off' ? null : +arg); break;
      default: throw new Error(`Unbekannte Aktion ${a}`);
    }
  }

  update() {
    if (!this.scenario || this.done || this.paused) return;
    const t = this.sim.t;
    if (t < this.waitUntil) return;
    if (this.waitFn && !this.waitFn(this.sim) && t < this.waitTimeout) return;
    this.next();
  }

  /** Fortschritt 0…1 (für Fortschrittsbalken) */
  get progress() {
    if (!this.scenario) return 0;
    return Math.min(1, Math.max(0, this.i) / this.scenario.steps.length);
  }
}

/** Szenario ohne Darstellung durchrechnen – liefert die abgedeckten Anforderungs-IDs und die Dauer. */
export function dryRun(scenario, variante = AKTUELL) {
  const sim = new Simulation(variante);
  const player = new ScenarioPlayer(sim);
  player.load(scenario);
  let guard = 0;
  while (!player.done && guard++ < 30000) {
    sim.update(ECU_DT);
    player.update();
  }
  return { ids: sim.coverageIds(), duration: sim.t, log: sim.log };
}
