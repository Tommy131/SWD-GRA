// GRA-Funktionslogik nach docs/Testat2_SW-Design.md (SLR / HLFR / HLPR / HLIR / HLRR).
// Reines Modul ohne DOM: läuft im Browser (Simulator, Film) und in Node (Tests).
// Jeder Schritt liefert die ausgelösten Anforderungs-IDs mit, damit die
// Präsentation zeigen kann, welche Anforderung gerade wirkt.
// Was das Dokument offen lässt, ist mit ANNAHME gekennzeichnet (Liste im README).

export const MODE = Object.freeze({ OFF: 'OFF', STANDBY: 'STANDBY', ACTIVE: 'ACTIVE' });

/** Parametersatz nach Appendix A */
export const PARAMS = Object.freeze({
  T_R: 10, // ms
  T_S: 10, // ms
  T_CAL: 100, // ms
  MTBF: 10000, // h
  T_FAULT: 100, // ms
  T_BOOT: 500, // ms
  V_SOLL_MIN: 30, // km/h
  V_SOLL_MAX: 200, // km/h
  V_STEP: 5, // km/h
});

/** CRC-32 über den Parametersatz (HLRR-007) */
export function paramCrc(params) {
  let crc = ~0;
  for (const ch of JSON.stringify(params)) {
    crc ^= ch.charCodeAt(0);
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
/** Hinterlegte Prüfsumme – bei einer gewollten Parameteränderung mit anpassen (npm test nennt den Wert) */
export const PARAMS_CRC = 0xdfc5b003;

export const CYCLE_MS = 10; // Rechenzyklus des Funktionssteuergeräts
const A_MAX = 2; // m/s², ANNAHME: Obergrenze von a_soll
const A_GAIN = 0.45; // 1/s, ANNAHME: Betrag von a_soll proportional zur Abweichung

export const BUTTONS = Object.freeze(['switchFn', 'plus', 'minus', 'resume']);
export const BUTTON_LABEL = Object.freeze({
  switchFn: 'ON/OFF',
  plus: 'v_soll+',
  minus: 'v_soll−',
  resume: 'PAUSE/RESUME',
});
export const SIGNAL = Object.freeze({
  switchFn: 'DT_Switch_Function',
  plus: 'DT_v_soll_plus',
  minus: 'DT_v_soll_neg',
  resume: 'DT_Resume',
});
const BUTTON_REQ = { switchFn: 'HLIR-001', plus: 'HLIR-002', minus: 'HLIR-003', resume: 'HLIR-004' };

/** Eingangsquellen, deren Ausfall erkannt wird (HLRR-004) */
export const SOURCES = Object.freeze({
  lostLenkrad: { name: 'Lenkrad', signals: 'Tastersignale' },
  lostBremse: { name: 'Bremse', signals: 'Bremspedal, v_ist' },
  lostGetriebe: { name: 'Getriebe', signals: 'Kupplungspedal' },
});

/** v_ist-Rohwert (ANNAHME: uint16, 1/256 km/h – das Dokument legt keine Typen fest) */
export const rawToKmh = (raw) => raw / 256;
export const kmhToRaw = (kmh) => Math.max(0, Math.min(65535, Math.round(kmh * 256)));
/** ANNAHME: Übernahme als v_soll gerundet auf ganze km/h */
export const roundRaw = (raw) => (raw + 128) >> 8;

export function createGra({ params = PARAMS, crc = PARAMS_CRC } = {}) {
  return {
    mode: MODE.OFF,
    hasSoll: false,
    vSoll: 0,
    params,
    paramsOk: paramCrc(params) === crc,
    prev: { switchFn: false, plus: false, minus: false, resume: false },
    prevBrake: false,
    prevClutch: false,
    prevFault: false,
    lost: {},
    bootLeft: 0, // verbleibende Zyklen bis zur Betriebsbereitschaft
    initialized: false,
  };
}

/**
 * ACTIVATE_ALLOWED nach Appendix A, mit Einzelbedingungen für die Anzeige.
 * Geprüft wird die Sollgeschwindigkeit, mit der die Regelung starten würde:
 * bei v_soll+/v_soll− die aktuelle Geschwindigkeit, bei PAUSE/RESUME die gespeicherte.
 */
export function activateAllowed(s, inp, taste = 'plus') {
  const vSoll = taste === 'resume' && s.hasSoll ? s.vSoll : rawToKmh(inp.vIstRaw);
  const c = {
    sollImBereich: vSoll >= s.params.V_SOLL_MIN && vSoll <= s.params.V_SOLL_MAX,
    bremseFrei: !inp.brake,
    kupplungFrei: !inp.clutch,
  };
  return { ok: c.sollImBereich && c.bremseFrei && c.kupplungFrei, ...c };
}

/** a_soll (int8, 1/16 m/s²): nur in ACTIVE und nur bei v_ist < v_soll (HLFR-009) */
export function computeASollRaw(s, vIstRaw) {
  const diffRaw = s.vSoll * 256 - vIstRaw;
  if (s.mode !== MODE.ACTIVE || diffRaw <= 0) return 0;
  const a = Math.min(A_MAX, (A_GAIN * diffRaw) / 256 / 3.6);
  return Math.max(1, Math.round(a * 16)); // auch bei kleinster Abweichung eine Anforderung
}

/** GRA deaktivieren und gespeicherte Daten verwerfen */
function switchOff(s) {
  s.mode = MODE.OFF;
  s.hasSoll = false;
  s.vSoll = 0;
}

/** Regelung pausieren. Die Sollgeschwindigkeit bleibt gespeichert (HLFR-004 … 006),
 *  PAUSE/RESUME setzt sie später fort (HLFR-003). Erst OFF verwirft sie (HLFR-001). */
function pause(s) {
  s.mode = MODE.STANDBY;
}

/**
 * Ein Rechenschritt des Funktionssteuergeräts (CYCLE_MS).
 * @param s     Zustand aus createGra() – wird verändert
 * @param inp   { switchFn, plus, minus, resume, brake, clutch, vIstRaw,
 *                lostLenkrad, lostBremse, lostGetriebe, fault }
 * @returns     { outputs, allowed, ready, events: [{ text, ids, kind }], active: [ids] }
 */
export function step(s, inp) {
  const events = [];
  const emit = (text, ids, kind = 'info') => events.push({ text, ids, kind });
  const before = { mode: s.mode, vSoll: s.vSoll };

  if (!s.initialized) {
    s.initialized = true;
    emit('Fahrzeugstart: GRA ist deaktiviert (OFF)', ['HLRR-006', 'SLR-004'], 'state');
    if (s.paramsOk) emit('Parametersatz geprüft: Prüfsumme stimmt', ['HLRR-007'], 'info');
    else emit('Prüfsumme des Parametersatzes falsch – GRA bleibt gesperrt', ['HLRR-007', 'SLR-004'], 'warn');
  }

  // --- Interner Fehler und Neustart (HLRR-002, HLRR-003) --------------------------------
  const fault = !!inp.fault;
  if (fault && !s.prevFault) {
    switchOff(s);
    s.bootLeft = s.params.T_BOOT / CYCLE_MS;
    emit('Interner Fehler: sicherer Zustand (OFF), Neustart', ['HLRR-002', 'SLR-004'], 'warn');
  } else if (s.bootLeft > 0 && --s.bootLeft === 0) {
    emit(`Neustart nach ${s.params.T_BOOT} ms abgeschlossen: betriebsbereit, GRA in OFF`, ['HLRR-003'], 'state');
  }
  s.prevFault = fault;

  // --- Ausfall von Eingangssignalen (HLRR-004, HLRR-005) -----------------------------------
  for (const [key, src] of Object.entries(SOURCES)) {
    const lost = !!inp[key];
    if (lost && !s.lost[key]) {
      switchOff(s);
      emit(`Signalausfall ${src.name} (${src.signals}): GRA deaktiviert, gespeicherte Daten verworfen`, ['HLRR-004', 'HLRR-005', 'SLR-004'], 'warn');
    } else if (!lost && s.lost[key]) {
      emit(`Signale ${src.name} wieder da – GRA bleibt in OFF`, ['HLRR-004'], 'info');
    }
    s.lost[key] = lost;
  }
  const anyLost = Object.values(s.lost).some(Boolean);

  // --- Tasten: nur die Flanke 0 → 1 gilt als Betätigung --------------------------------------
  const edge = {};
  for (const b of BUTTONS) {
    const on = !!inp[b] && !s.lost.lostLenkrad;
    edge[b] = on && !s.prev[b];
    s.prev[b] = on;
  }

  // --- Pedale (HLFR-005, HLFR-006) ---------------------------------------------------------------
  const brake = !!inp.brake;
  const clutch = !!inp.clutch;
  if (brake !== s.prevBrake) emit(brake ? 'Bremspedal betätigt' : 'Bremspedal frei', ['HLIR-005'], 'pedal');
  if (clutch !== s.prevClutch) emit(clutch ? 'Kupplungspedal betätigt' : 'Kupplungspedal frei', ['HLIR-007', 'SLR-003'], 'pedal');
  s.prevBrake = brake;
  s.prevClutch = clutch;
  if (s.mode === MODE.ACTIVE && (brake || clutch)) {
    pause(s);
    if (brake) emit(`Bremse: ACTIVE ⇒ STANDBY, Regelung pausiert, v_soll ${s.vSoll} km/h gespeichert`, ['HLFR-005', 'SLR-004'], 'state');
    else emit(`Auskuppeln: ACTIVE ⇒ STANDBY, Regelung pausiert, v_soll ${s.vSoll} km/h gespeichert`, ['HLFR-006', 'SLR-003'], 'state');
  }

  // --- Tastenbefehle --------------------------------------------------------------------------------
  if (BUTTONS.some((b) => edge[b])) {
    const name = BUTTONS.filter((b) => edge[b]).map((b) => BUTTON_LABEL[b]).join(' und ');
    if (!s.paramsOk) emit(`${name}: Parametersatz ungültig – ohne Wirkung`, ['HLRR-007'], 'ignored');
    else if (s.bootLeft > 0) emit(`${name} während des Neustarts – ohne Wirkung`, ['HLRR-002', 'HLRR-003'], 'ignored');
    else if (anyLost) emit(`${name} bei Signalausfall – GRA bleibt deaktiviert`, ['HLRR-005'], 'ignored');
    else command(s, edge, inp, emit);
  }

  // --- Ausgänge (HLIR-008 … 012) -------------------------------------------------------------------------
  const aSollRaw = computeASollRaw(s, inp.vIstRaw);
  const isActive = s.mode === MODE.ACTIVE ? 1 : 0;
  const outputs = {
    aSollRaw, // int8, 1/16 m/s²
    aSoll: aSollRaw / 16,
    funktionAktiv: isActive, // an Motor
    statusOn: s.mode === MODE.OFF ? 0 : 1, // Funktionsstatus ON/OFF
    statusActive: isActive, // Funktionsstatus ACTIVE/STANDBY
    vSollDisplay: s.hasSoll ? s.vSoll : 0,
  };

  // Geänderte Ausgaben dem auslösenden Ereignis zuordnen
  const changed = [];
  if (before.mode !== s.mode) {
    if (before.mode === MODE.OFF || s.mode === MODE.OFF) changed.push('HLIR-010');
    if (before.mode !== MODE.OFF && s.mode !== MODE.OFF) changed.push('HLIR-011');
    if (before.mode === MODE.ACTIVE || isActive) changed.push('HLIR-009');
  }
  if (before.vSoll !== s.vSoll) changed.push('HLIR-012');
  if (changed.length && events.length) {
    const last = events[events.length - 1];
    last.ids = [...new Set([...last.ids, 'HLFR-010', ...changed, 'SLR-002'])];
  }

  const active = aSollRaw > 0 ? ['HLFR-009', 'HLIR-006', 'HLIR-008', 'SLR-001'] : [];
  const ready = s.paramsOk && s.bootLeft === 0 && !anyLost;
  return { outputs, allowed: activateAllowed(s, inp), ready, events, active };
}

/** Tastenbefehl ausführen. ANNAHME bei Gleichzeitigkeit: ON/OFF vor Pause/Resume vor v_soll±. */
function command(s, edge, inp, emit) {
  const P = s.params;

  if (edge.switchFn) {
    const from = s.mode;
    if (from === MODE.OFF) s.mode = MODE.STANDBY;
    else switchOff(s);
    emit(`ON/OFF: ${from} ⇒ ${s.mode}${from === MODE.OFF ? '' : ', Sollgeschwindigkeit verworfen'}`, ['HLFR-001', BUTTON_REQ.switchFn], 'state');
    return;
  }

  const b = edge.resume ? 'resume' : edge.plus ? 'plus' : 'minus';
  const name = BUTTON_LABEL[b];
  const sig = BUTTON_REQ[b];

  if (s.mode === MODE.OFF) {
    emit(`${name} in OFF – ohne Wirkung`, ['HLFR-001', sig], 'ignored');
    return;
  }

  if (s.mode === MODE.STANDBY) {
    const req = b === 'resume' ? 'HLFR-003' : 'HLFR-002';
    if (b === 'resume' && !s.hasSoll) {
      // ANNAHME: Ohne gespeicherte Sollgeschwindigkeit (erstes Aktivieren nach ON) hat PAUSE/RESUME keine Wirkung
      emit(`${name}: keine gespeicherte Sollgeschwindigkeit – zum ersten Aktivieren v_soll+ oder v_soll− drücken`, [req, sig], 'ignored');
      return;
    }
    const f = activateAllowed(s, inp, b);
    if (!f.ok) {
      const grund = !f.bremseFrei ? 'Bremse betätigt' : !f.kupplungFrei ? 'Kupplung betätigt'
        : `v_soll außerhalb ${P.V_SOLL_MIN}–${P.V_SOLL_MAX} km/h`;
      emit(`${name}: ACTIVATE_ALLOWED nicht erfüllt (${grund}) – bleibt STANDBY`, [req, sig], 'ignored');
      return;
    }
    if (b === 'resume') {
      s.mode = MODE.ACTIVE;
      emit(`${name}: STANDBY ⇒ ACTIVE, Regelung auf gespeicherte Sollgeschwindigkeit ${s.vSoll} km/h`, [req, sig], 'state');
      return;
    }
    s.mode = MODE.ACTIVE;
    s.hasSoll = true;
    s.vSoll = roundRaw(inp.vIstRaw);
    emit(`${name}: STANDBY ⇒ ACTIVE, Sollgeschwindigkeit = aktuelle Geschwindigkeit ${s.vSoll} km/h`, [req, sig, 'HLIR-006'], 'state');
    return;
  }

  // ACTIVE
  if (b === 'resume') {
    pause(s);
    emit(`PAUSE/RESUME: ACTIVE ⇒ STANDBY, Regelung pausiert, v_soll ${s.vSoll} km/h gespeichert`, ['HLFR-004', sig], 'state');
    return;
  }
  if (edge.plus && edge.minus) {
    emit('v_soll+ und v_soll− gleichzeitig – heben sich auf', ['HLFR-007', 'HLFR-008', BUTTON_REQ.plus, BUTTON_REQ.minus], 'ignored');
    return;
  }
  const req = b === 'plus' ? 'HLFR-007' : 'HLFR-008';
  // ANNAHME: Ein Schritt über die Grenze hinaus endet auf der Grenze
  const next = Math.max(P.V_SOLL_MIN, Math.min(P.V_SOLL_MAX, s.vSoll + (b === 'plus' ? P.V_STEP : -P.V_STEP)));
  if (next === s.vSoll) {
    emit(`${name}: Grenze ${next} km/h erreicht – Sollgeschwindigkeit bleibt`, [req, sig], 'ignored');
    return;
  }
  s.vSoll = next;
  emit(`${name}: Sollgeschwindigkeit ⇒ ${next} km/h`, [req, sig], 'info');
}
