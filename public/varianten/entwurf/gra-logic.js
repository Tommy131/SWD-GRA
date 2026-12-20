// GRA-Funktionslogik nach GRA_Gruppenentwurf.md (HL / LL / SYS).
// Reines Modul ohne DOM: läuft im Browser (Simulator, Film) und in Node (Tests).
// Jeder Schritt liefert die ausgelösten Anforderungs-IDs mit, damit die
// Präsentation zeigen kann, welche Anforderung gerade wirkt.

export const MODE = Object.freeze({ AUS: 'AUS', BEREIT: 'BEREIT', AKTIV: 'AKTIV' });

export const LIMITS = Object.freeze({
  REGEL_MIN: 30, // GRA-LL-08 (Festlegung der Gruppe)
  REGEL_MAX: 200,
  SOLL_MIN: 0, // GRA-SYS-05
  SOLL_MAX: 255,
  SCHRITT: 1, // km/h je Tastendruck
  A_MIN: -4, // m/s², Schnittstelle Motor
  A_MAX: 2, // m/s², ANNAHME der Simulation – Obergrenze ist offene Frage
  A_GAIN: 0.45, // 1/s, ANNAHME: Betrag ist nicht spezifiziert, nur die Richtung (GRA-SYS-09)
});

export const CYCLE_MS = 10; // Rechenzyklus des Funktionssteuergeräts
export const SOURCES = Object.freeze({}); // Signalausfälle behandelt dieser Entwurf nicht

export const BUTTONS = Object.freeze(['switchFn', 'plus', 'minus', 'resume']);
export const BUTTON_LABEL = Object.freeze({
  switchFn: 'Schalter',
  plus: 'Plus',
  minus: 'Minus',
  resume: 'Resume',
});
export const SIGNAL = Object.freeze({
  switchFn: 'DT_Switch_Function',
  plus: 'DT_v_soll_plus',
  minus: 'DT_v_soll_neg',
  resume: 'DT_Resume',
});

/** v_ist (uint16, 1/256 km/h) → km/h, ungerundet (GRA-SYS-04) */
export const rawToKmh = (raw) => raw / 256;
/** km/h → uint16-Rohwert */
export const kmhToRaw = (kmh) => Math.max(0, Math.min(65535, Math.round(kmh * 256)));
/** Übernahme als Ziel: ganze km/h, ab 0,5 aufwärts (GRA-SYS-04) – rein ganzzahlig, ohne Float-Fehler */
export const roundRaw = (raw) => (raw + 128) >> 8;

export function createGra() {
  return {
    mode: MODE.AUS,
    hasSoll: false,
    vSoll: 0,
    prev: { switchFn: false, plus: false, minus: false, resume: false },
    prevBrake: false,
    prevClutch: false,
    initialized: false,
  };
}

/** Freigabe nach GRA-LL-08, mit Einzelbedingungen für die Anzeige */
export function freigabe(s, inp) {
  const vIst = rawToKmh(inp.vIstRaw);
  const inRange = (v) => v >= LIMITS.REGEL_MIN && v <= LIMITS.REGEL_MAX;
  const c = {
    pedaleFrei: !inp.brake && !inp.clutch,
    zielGespeichert: s.hasSoll,
    istImBereich: inRange(vIst),
    sollImBereich: s.hasSoll && inRange(s.vSoll),
  };
  return { ok: c.pedaleFrei && c.zielGespeichert && c.istImBereich && c.sollImBereich, ...c };
}

/** a_soll (int8, 1/16 m/s²) nach GRA-LL-11 / GRA-SYS-08 / GRA-SYS-09 */
export function computeASollRaw(s, vIstRaw) {
  if (s.mode !== MODE.AKTIV) return 0;
  const diffRaw = s.vSoll * 256 - vIstRaw; // exakter Vergleich in Rohwerten
  if (diffRaw === 0) return 0;
  const a = (LIMITS.A_GAIN * diffRaw) / 256 / 3.6;
  let raw = Math.round(Math.max(LIMITS.A_MIN, Math.min(LIMITS.A_MAX, a)) * 16);
  // Die Richtung muss stimmen, auch wenn der Betrag unter 1/16 m/s² liegt.
  if (diffRaw > 0 && raw <= 0) raw = 1;
  if (diffRaw < 0 && raw >= 0) raw = -1;
  return raw;
}

/**
 * Ein Rechenschritt des Funktionssteuergeräts.
 * @param s     Zustand aus createGra() – wird verändert
 * @param inp   { switchFn, plus, minus, resume, brake, clutch, vIstRaw }
 * @returns     { outputs, allowed, ready, events: [{ text, ids, kind }], active: [ids] }
 */
export function step(s, inp) {
  const events = [];
  const emit = (text, ids, kind = 'info') => events.push({ text, ids, kind });
  const vIst = rawToKmh(inp.vIstRaw);
  const before = { mode: s.mode, hasSoll: s.hasSoll, vSoll: s.vSoll };

  if (!s.initialized) {
    s.initialized = true;
    emit('Fahrzeugstart: GRA in AUS, Speicher leer', ['GRA-LL-01', 'GRA-SYS-05', 'GRA-HL-01'], 'state');
  }

  // --- Eingänge (GRA-SYS-01, GRA-SYS-03) -------------------------------------------
  const btn = {};
  const edge = {};
  for (const b of BUTTONS) {
    btn[b] = !!inp[b];
    edge[b] = btn[b] && !s.prev[b]; // nur 0 → 1 löst aus (GRA-SYS-02)
  }
  s.prev = btn;
  const pressedCount = BUTTONS.filter((b) => btn[b]).length;
  const edgeButton = BUTTONS.find((b) => edge[b]);

  const brake = !!inp.brake;
  const clutch = !!inp.clutch;
  const pedal = brake || clutch;
  if (brake !== s.prevBrake) {
    emit(brake ? 'Bremspedal betätigt' : 'Bremspedal frei', ['GRA-SYS-03'], 'pedal');
  }
  if (clutch !== s.prevClutch) {
    emit(clutch ? 'Kupplungspedal betätigt' : 'Kupplungspedal frei', ['GRA-SYS-03'], 'pedal');
  }
  const pedalReleased = (s.prevBrake && !brake) || (s.prevClutch && !clutch);
  s.prevBrake = brake;
  s.prevClutch = clutch;

  // --- Freigabe entfällt in AKTIV (GRA-LL-09) ------------------------------------
  let blocked = false;
  const istOk = vIst >= LIMITS.REGEL_MIN && vIst <= LIMITS.REGEL_MAX;
  if (s.mode === MODE.AKTIV && (pedal || !istOk)) {
    s.mode = MODE.BEREIT;
    blocked = true;
    const grund = brake ? 'Bremse' : clutch ? 'Kupplung' : `v_ist ${vIst.toFixed(1)} km/h außerhalb 30–200`;
    const hl = brake ? ['GRA-HL-05'] : clutch ? ['GRA-HL-06'] : ['GRA-HL-04'];
    emit(`Freigabe entfällt (${grund}) → AKTIV ⇒ BEREIT, Sollwert ${s.vSoll} km/h bleibt`,
      ['GRA-LL-09', 'GRA-LL-08', 'GRA-LL-03', ...hl], 'state');
    if (edgeButton) {
      emit(`${BUTTON_LABEL[edgeButton]} gleichzeitig gedrückt – ohne Wirkung`, ['GRA-LL-09'], 'ignored');
    }
  }

  // --- Tastenbefehl -------------------------------------------------------------------
  if (!blocked && edgeButton) {
    if (pressedCount > 1) {
      emit('Mehrere Tasten gleichzeitig gedrückt – neuer Befehl ignoriert', ['GRA-SYS-02'], 'ignored');
    } else {
      command(s, edgeButton, inp, pedal, emit);
    }
  }

  // --- Hinweis beim Loslassen eines Pedals (GRA-LL-07, GRA-HL-08) -----------------------
  if (pedalReleased && !pedal && s.mode === MODE.BEREIT && s.hasSoll) {
    emit('Pedal frei – GRA bleibt in BEREIT und wartet auf einen neuen Tastendruck',
      ['GRA-LL-07', 'GRA-HL-08'], 'info');
  }

  // --- Ausgänge (GRA-SYS-06 … 09) --------------------------------------------------------
  const aSollRaw = computeASollRaw(s, inp.vIstRaw);
  const outputs = {
    funktionAktiv: s.mode === MODE.AKTIV ? 1 : 0, // Motor
    funktionsstatus: s.mode === MODE.AKTIV ? 1 : 0, // Anzeige
    statusOn: s.mode === MODE.AUS ? 0 : 1, // nur Darstellung, kein Signal des Entwurfs
    statusActive: s.mode === MODE.AKTIV ? 1 : 0,
    vSollDisplay: s.hasSoll ? s.vSoll : 0, // uint8
    aSollRaw, // int8, 1/16 m/s²
    aSoll: aSollRaw / 16,
  };

  // Anzeige wird bei jeder Zustands- oder Sollwertänderung aktualisiert (GRA-LL-12)
  if (before.mode !== s.mode || before.hasSoll !== s.hasSoll || before.vSoll !== s.vSoll) {
    const last = events[events.length - 1];
    const ids = ['GRA-LL-12', 'GRA-HL-09', 'GRA-SYS-07'];
    if (before.mode !== s.mode) ids.push('GRA-SYS-06', 'GRA-SYS-08');
    if (last) last.ids = [...new Set([...last.ids, ...ids])];
  }

  const active = [];
  if (s.mode === MODE.AKTIV) active.push('GRA-LL-11', 'GRA-SYS-09', 'GRA-HL-04');
  if (pedal && s.mode !== MODE.AUS) active.push('GRA-LL-07');

  return { outputs, allowed: freigabe(s, inp), ready: true, events, active };
}

function command(s, b, inp, pedal, emit) {
  const name = BUTTON_LABEL[b];
  const sig = ['GRA-SYS-01', 'GRA-HL-02'];

  if (b === 'switchFn') {
    if (s.mode === MODE.AUS) {
      s.mode = MODE.BEREIT;
      emit('Schalter: AUS ⇒ BEREIT', ['GRA-LL-02', ...sig], 'state');
    } else if (s.mode === MODE.BEREIT) {
      s.mode = MODE.AUS;
      s.hasSoll = false;
      s.vSoll = 0;
      emit('Schalter: BEREIT ⇒ AUS, Sollwert gelöscht', ['GRA-LL-02', 'GRA-LL-03', 'GRA-HL-10', 'GRA-SYS-05', ...sig], 'state');
    } else {
      s.mode = MODE.BEREIT;
      emit(`Schalter: AKTIV ⇒ BEREIT (Pause), Sollwert ${s.vSoll} km/h bleibt`, ['GRA-LL-02', 'GRA-LL-03', 'GRA-HL-07', ...sig], 'state');
    }
    return;
  }

  if (s.mode === MODE.AUS) {
    emit(`${name} in AUS – ohne Wirkung`, ['GRA-LL-02', ...sig], 'ignored');
    return;
  }
  if (pedal) {
    emit(`${name} bei betätigtem Pedal – ignoriert`, ['GRA-LL-07', 'GRA-SYS-03', ...sig], 'ignored');
    return;
  }

  if (b === 'plus' || b === 'minus') {
    if (!s.hasSoll) {
      // Übernahme des gerundeten Istwerts (GRA-LL-04, GRA-SYS-04)
      let v = roundRaw(inp.vIstRaw);
      const ids = ['GRA-LL-04', 'GRA-SYS-04', 'GRA-HL-03', ...sig];
      if (v > LIMITS.SOLL_MAX) {
        v = LIMITS.SOLL_MAX; // nicht spezifiziert – siehe Vorab-Review
        emit('Gerundeter Istwert > 255 km/h – Simulation begrenzt auf 255 (nicht spezifiziert)', ['GRA-SYS-04', 'GRA-SYS-05'], 'warn');
      }
      s.hasSoll = true;
      s.vSoll = v;
      const f = freigabe(s, inp);
      if (f.ok) {
        s.mode = MODE.AKTIV;
        emit(`${name}: Istwert ${v} km/h übernommen, Freigabe ⇒ AKTIV`, [...ids, 'GRA-LL-08'], 'state');
      } else {
        emit(`${name}: Istwert ${v} km/h übernommen, keine Freigabe ⇒ bleibt BEREIT`, [...ids, 'GRA-LL-08'], 'state');
      }
      return;
    }
    const delta = b === 'plus' ? LIMITS.SCHRITT : -LIMITS.SCHRITT;
    const next = Math.max(LIMITS.SOLL_MIN, Math.min(LIMITS.SOLL_MAX, s.vSoll + delta));
    if (next === s.vSoll) {
      emit(`${name}: Grenze ${s.vSoll} km/h erreicht – Sollwert bleibt`, ['GRA-LL-05', 'GRA-SYS-05', ...sig], 'ignored');
      return;
    }
    s.vSoll = next;
    const ids = ['GRA-LL-05', 'GRA-LL-10', 'GRA-HL-03', ...sig];
    if (s.mode === MODE.AKTIV) {
      if (!freigabe(s, inp).ok) {
        s.mode = MODE.BEREIT;
        emit(`${name}: Sollwert ${next} km/h außerhalb 30–200 ⇒ BEREIT, Wert bleibt gespeichert`, [...ids, 'GRA-HL-04'], 'state');
      } else {
        emit(`${name}: Sollwert ⇒ ${next} km/h`, ids, 'info');
      }
    } else {
      emit(`${name}: Sollwert ⇒ ${next} km/h, Regelung bleibt pausiert`, [...ids, 'GRA-HL-08'], 'info');
    }
    return;
  }

  if (b === 'resume') {
    if (s.mode === MODE.AKTIV) {
      emit('Resume in AKTIV – ohne Wirkung', ['GRA-LL-06', ...sig], 'ignored');
      return;
    }
    const f = freigabe(s, inp);
    if (f.ok) {
      s.mode = MODE.AKTIV;
      emit(`Resume: Regelung auf ${s.vSoll} km/h fortgesetzt ⇒ AKTIV`, ['GRA-LL-06', 'GRA-LL-08', 'GRA-HL-07', ...sig], 'state');
    } else {
      const fehlt = !f.zielGespeichert ? 'kein Ziel gespeichert'
        : !f.istImBereich ? 'v_ist außerhalb 30–200 km/h'
        : 'Sollwert außerhalb 30–200 km/h';
      emit(`Resume ohne Freigabe (${fehlt}) – ohne Wirkung`, ['GRA-LL-06', 'GRA-LL-08', ...sig], 'ignored');
    }
  }
}
