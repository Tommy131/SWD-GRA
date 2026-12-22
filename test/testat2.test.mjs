// Prüffälle je Anforderung aus docs/Testat2_SW-Design.md. Ausführen: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGra, step, MODE, PARAMS, PARAMS_CRC, paramCrc, CYCLE_MS, kmhToRaw } from '../public/varianten/testat2/gra-logic.js';
import { dryRun } from '../public/js/sim.js';
import * as VARIANTE from '../public/varianten/testat2/index.js';

const doc = JSON.parse(readFileSync(new URL('../public/varianten/testat2/requirements.json', import.meta.url), 'utf8'));

/** Kleiner Treiber: hält Eingänge, drückt Tasten als 0→1→0 */
function rig(kmh = 90, opts) {
  const s = createGra(opts);
  const inp = { switchFn: 0, plus: 0, minus: 0, resume: 0, brake: 0, clutch: 0, vIstRaw: kmhToRaw(kmh) };
  let last = step(s, inp);
  const api = {
    s,
    inp,
    get last() { return last; },
    tick(n = 1) { for (let i = 0; i < n; i++) last = step(s, inp); return last; },
    press(...btns) {
      for (const b of btns) inp[b] = 1;
      const r = api.tick();
      for (const b of btns) inp[b] = 0;
      api.tick();
      return r;
    },
    set(k, v) { inp[k] = v; return api.tick(); },
    speed(v) { inp.vIstRaw = kmhToRaw(v); return api.tick(); },
  };
  return api;
}
function active(kmh = 90) {
  const g = rig(kmh);
  g.press('switchFn');
  g.press('plus');
  assert.equal(g.s.mode, MODE.ACTIVE);
  return g;
}
const ids = (r) => r.events.flatMap((e) => e.ids);

test('Appendix A: Parameter der Logik stimmen mit dem Dokument überein', () => {
  const fromDoc = Object.fromEntries(doc.parameters.filter((p) => p.key !== 'ACTIVATE_ALLOWED').map((p) => [p.key, parseInt(p.value, 10)]));
  assert.deepEqual(fromDoc, { ...PARAMS });
});

test('HLFR-001: ON/OFF schaltet OFF→STANDBY, STANDBY→OFF und ACTIVE→OFF', () => {
  const g = rig();
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.STANDBY);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.OFF);
  const a = active();
  const r = a.press('switchFn');
  assert.equal(a.s.mode, MODE.OFF);
  assert.ok(ids(r).includes('HLFR-001'));
});

test('HLFR-001: andere Taster ändern OFF nicht', () => {
  const g = rig();
  for (const b of ['plus', 'minus', 'resume']) g.press(b);
  assert.equal(g.s.mode, MODE.OFF);
});

for (const [b, req] of [['plus', 'HLFR-002'], ['minus', 'HLFR-002']]) {
  test(`${req}: ${b} startet in STANDBY mit der aktuellen Geschwindigkeit`, () => {
    const g = rig(87);
    g.press('switchFn');
    const r = g.press(b);
    assert.equal(g.s.mode, MODE.ACTIVE);
    assert.equal(g.s.vSoll, 87);
    assert.equal(r.outputs.funktionAktiv, 1, 'ACTIVE geht im selben Zyklus an die Motorsteuerung');
    assert.ok(ids(r).includes(req));
  });
  test(`ACTIVATE_ALLOWED: ${b} nur bei 30–200 km/h, Bremse 0, Kupplung 0`, () => {
    const tryIt = (kmh, pedal) => {
      const g = rig(kmh);
      g.press('switchFn');
      if (pedal) g.set(pedal, 1);
      g.press(b);
      return g.s.mode;
    };
    assert.equal(tryIt(29.9), MODE.STANDBY);
    assert.equal(tryIt(30), MODE.ACTIVE);
    assert.equal(tryIt(200), MODE.ACTIVE);
    assert.equal(tryIt(200.1), MODE.STANDBY);
    assert.equal(tryIt(90, 'brake'), MODE.STANDBY);
    assert.equal(tryIt(90, 'clutch'), MODE.STANDBY);
  });
}

test('HLFR-003: PAUSE/RESUME setzt mit der gespeicherten Sollgeschwindigkeit fort', () => {
  const g = active(90);
  g.press('resume');
  g.speed(83);
  const r = g.press('resume');
  assert.deepEqual([g.s.mode, g.s.vSoll], [MODE.ACTIVE, 90]);
  assert.ok(ids(r).includes('HLFR-003'));
});

test('HLFR-003: PAUSE/RESUME ohne gespeicherte Sollgeschwindigkeit bleibt ohne Wirkung (Annahme)', () => {
  const g = rig(90);
  g.press('switchFn');
  const r = g.press('resume');
  assert.equal(g.s.mode, MODE.STANDBY);
  assert.ok(r.events.some((e) => e.kind === 'ignored'));
});

test('ACTIVATE_ALLOWED bei PAUSE/RESUME prüft die gespeicherte v_soll, nicht v_ist', () => {
  const tryIt = (kmh, pedal) => {
    const g = active(90);
    g.press('resume');
    g.speed(kmh);
    if (pedal) g.set(pedal, 1);
    g.press('resume');
    return g.s.mode;
  };
  assert.equal(tryIt(20), MODE.ACTIVE, 'v_soll = 90 km/h liegt im Bereich');
  assert.equal(tryIt(30), MODE.ACTIVE);
  assert.equal(tryIt(210), MODE.ACTIVE);
  assert.equal(tryIt(90, 'brake'), MODE.STANDBY);
  assert.equal(tryIt(90, 'clutch'), MODE.STANDBY);
});

test('HLFR-004 … 006: Pausieren speichert die Sollgeschwindigkeit', () => {
  for (const pausiere of [(g) => g.press('resume'), (g) => g.set('brake', 1), (g) => g.set('clutch', 1)]) {
    const g = active(90);
    pausiere(g);
    assert.deepEqual([g.s.mode, g.s.hasSoll, g.s.vSoll, g.last.outputs.vSollDisplay], [MODE.STANDBY, true, 90, 90]);
  }
});

test('HLFR-001: Ausschalten verwirft die Sollgeschwindigkeit', () => {
  for (const vorher of [(g) => g, (g) => g.press('resume')]) {
    const g = active(90);
    vorher(g);
    g.press('switchFn');
    assert.deepEqual([g.s.mode, g.s.hasSoll, g.last.outputs.vSollDisplay], [MODE.OFF, false, 0]);
    g.press('switchFn');
    g.press('resume');
    assert.equal(g.s.mode, MODE.STANDBY, 'nach OFF gibt es nichts fortzusetzen');
  }
});

test('HLFR-004: Pause/Resume in ACTIVE → STANDBY', () => {
  const g = active();
  assert.ok(ids(g.press('resume')).includes('HLFR-004'));
  assert.equal(g.s.mode, MODE.STANDBY);
});

for (const [pedal, req] of [['brake', 'HLFR-005'], ['clutch', 'HLFR-006']]) {
  test(`${req}: ${pedal} in ACTIVE → STANDBY, kein Selbststart nach dem Loslassen`, () => {
    const g = active();
    const r = g.set(pedal, 1);
    assert.equal(g.s.mode, MODE.STANDBY);
    assert.deepEqual([r.outputs.funktionAktiv, r.outputs.aSollRaw], [0, 0]);
    assert.ok(ids(r).includes(req));
    g.set(pedal, 0);
    g.tick(50);
    assert.equal(g.s.mode, MODE.STANDBY);
  });
}

test('HLFR-005: Bremse und Taster im selben Zyklus – Regelung bleibt pausiert', () => {
  const g = active();
  g.inp.brake = 1;
  g.press('plus');
  assert.equal(g.s.mode, MODE.STANDBY);
});

test('HLFR-007 / HLFR-008: Schritte von 5 km/h, Halten löst nur einmal aus', () => {
  const g = active(90);
  g.press('plus');
  assert.equal(g.s.vSoll, 95);
  g.press('minus');
  g.press('minus');
  assert.equal(g.s.vSoll, 85);
  g.inp.plus = 1;
  g.tick(20);
  assert.equal(g.s.vSoll, 90);
});

test('HLFR-007 / HLFR-008: Sollgeschwindigkeit bleibt in 30–200 km/h', () => {
  const hi = active(198);
  hi.press('plus');
  hi.press('plus');
  assert.equal(hi.s.vSoll, 200);
  const lo = active(33);
  lo.press('minus');
  lo.press('minus');
  assert.equal(lo.s.vSoll, 30);
  assert.equal(lo.s.mode, MODE.ACTIVE);
});

test('HLFR-009: Anforderung nur in ACTIVE und nur bei v_ist < v_soll', () => {
  const g = active(90);
  assert.ok(g.speed(85).outputs.aSollRaw > 0);
  assert.ok(g.speed(90 - 1 / 256).outputs.aSollRaw > 0);
  assert.equal(g.speed(90).outputs.aSollRaw, 0);
  assert.equal(g.speed(95).outputs.aSollRaw, 0);
  g.speed(80);
  assert.equal(g.press('resume').outputs.aSollRaw, 0);
  assert.equal(g.press('switchFn').outputs.aSollRaw, 0);
});

test('HLFR-010 / HLIR-009 … 012: Ausgaben je Zustand', () => {
  const g = rig(90);
  const out = () => { const o = g.tick().outputs; return [o.statusOn, o.statusActive, o.funktionAktiv, o.vSollDisplay]; };
  assert.deepEqual(out(), [0, 0, 0, 0]);
  g.press('switchFn');
  assert.deepEqual(out(), [1, 0, 0, 0]);
  g.press('plus');
  assert.deepEqual(out(), [1, 1, 1, 90]);
});

test('HLRR-002 / HLRR-003: interner Fehler → OFF, Neustart, nach 500 ms betriebsbereit', () => {
  const g = active();
  const r = g.set('fault', 1);
  assert.equal(g.s.mode, MODE.OFF); // im selben Zyklus, also innerhalb T_FAULT
  assert.equal(r.ready, false);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.OFF, 'während des Neustarts ohne Wirkung');
  g.tick(PARAMS.T_BOOT / CYCLE_MS - 2);
  assert.equal(g.last.ready, true);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.STANDBY);
});

for (const src of ['lostLenkrad', 'lostBremse', 'lostGetriebe']) {
  test(`HLRR-004 / HLRR-005: ${src} → deaktiviert, Daten verworfen`, () => {
    const g = active();
    const r = g.set(src, 1);
    assert.equal(g.s.mode, MODE.OFF);
    assert.equal(g.s.hasSoll, false);
    assert.equal(r.outputs.vSollDisplay, 0);
    g.press('switchFn');
    assert.equal(g.s.mode, MODE.OFF, 'bleibt gesperrt');
    g.set(src, 0);
    assert.equal(g.s.mode, MODE.OFF, 'kein Selbststart');
    g.press('switchFn');
    assert.equal(g.s.mode, MODE.STANDBY);
  });
}

test('HLRR-006: nach dem Fahrzeugstart deaktiviert', () => {
  const g = rig();
  assert.equal(g.s.mode, MODE.OFF);
  assert.ok(ids(g.last).includes('HLRR-006'));
});

test('HLRR-007: veränderter Parametersatz wird erkannt und sperrt die GRA', () => {
  assert.equal(paramCrc(PARAMS), PARAMS_CRC, `PARAMS_CRC muss 0x${paramCrc(PARAMS).toString(16)} sein`);
  const g = rig(90, { params: { ...PARAMS, V_SOLL_MAX: 250 } });
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.OFF);
});

test('Szenarien: laufen durch und lösen nur Anforderungen des Dokuments aus', () => {
  const known = new Set(doc.requirements.map((r) => r.id));
  for (const sc of VARIANTE.SCENARIOS) {
    const r = dryRun(sc, VARIANTE);
    assert.ok(r.duration < 60, `${sc.id} endet nicht`);
    for (const id of r.ids) assert.ok(known.has(id), `${sc.id}: unbekannte ID ${id}`);
  }
});

test('Die drei Szenarien zeigen, was die Anweisungen verlangen', () => {
  assert.equal(VARIANTE.SCENARIOS.length, 3);
  const [s1, s2, s3] = VARIANTE.SCENARIOS.map((sc) => dryRun(sc, VARIANTE).log.map((e) => e.text));
  const folge = (log, ...muster) => {
    let i = -1;
    for (const m of muster) {
      i = log.findIndex((t, k) => k > i && m.test(t));
      assert.ok(i >= 0, `${m} fehlt in:\n${log.join('\n')}`);
    }
  };
  folge(s1, /OFF ⇒ STANDBY/, /STANDBY ⇒ ACTIVE.* 80 km/, /⇒ 85 km/, /⇒ 90 km/, /v_soll−.*⇒ 85 km/);
  folge(s2, /OFF ⇒ STANDBY/, /ACTIVATE_ALLOWED nicht erfüllt \(v_soll außerhalb/);
  assert.ok(!s2.some((t) => /⇒ ACTIVE/.test(t)));
  folge(s3, /v_soll\+: STANDBY ⇒ ACTIVE.* 120 km/, /Bremse: ACTIVE ⇒ STANDBY.*120 km\/h gespeichert/, /PAUSE\/RESUME: STANDBY ⇒ ACTIVE.* 120 km/);
  folge(s1, /v_soll\+: STANDBY ⇒ ACTIVE/);
});

test('Folien: jede Überschrift der Vorlage ist eine Folie, alles erscheint auf einmal', () => {
  const md = readFileSync(new URL('../docs/testat2_sw-design_presentation.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const { folien } = JSON.parse(readFileSync(new URL('../public/varianten/testat2/folien.json', import.meta.url), 'utf8'));
  // Die Nummern „(1)“ … „(4)“ geteilter Überschriften entfallen auf den Folien
  const titel = [md.match(/^title: "(.+)"$/m)[1], ...[...md.matchAll(/^# (.+)$/gm)].map((m) => m[1].trim().replace(/ \(\d+\)$/, ''))];
  // Zusätzlich am Ende: Folie, die die automatische Vorführung startet, dann Quellen und Lizenzen
  assert.deepEqual(folien.slice(-2).map((f) => f.id), ['vorfuehrung', 'quellen']);
  assert.deepEqual(folien.filter((f) => !['quellen', 'vorfuehrung'].includes(f.id)).map((f) => f.titel), titel);
  assert.equal(folien.at(-2).inhalt, 'vorfuehrung');
  assert.ok(folien.every((f) => f.aufbau === 'gemeinsam'));
});
