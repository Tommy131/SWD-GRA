// Prüffälle je Anforderung des Gruppenentwurfs. Ausführen: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGra, step, MODE, kmhToRaw, roundRaw } from '../public/varianten/entwurf/gra-logic.js';

/** Kleiner Treiber: hält Eingänge, drückt Tasten als 0→1→0 */
function rig(kmh = 90) {
  const s = createGra();
  const inp = { switchFn: 0, plus: 0, minus: 0, resume: 0, brake: 0, clutch: 0, vIstRaw: kmhToRaw(kmh) };
  let last = step(s, inp);
  const api = {
    s,
    inp,
    get last() { return last; },
    tick() { last = step(s, inp); return last; },
    press(...btns) {
      for (const b of btns) inp[b] = 1;
      const r = api.tick();
      for (const b of btns) inp[b] = 0;
      api.tick();
      return r;
    },
    set(k, v) { inp[k] = v; return api.tick(); },
    speed(kmh) { inp.vIstRaw = kmhToRaw(kmh); return api.tick(); },
  };
  return api;
}
const ids = (r) => r.events.flatMap((e) => e.ids);

test('GRA-LL-01: Start in AUS mit leerem Speicher', () => {
  const g = rig();
  assert.equal(g.s.mode, MODE.AUS);
  assert.equal(g.s.hasSoll, false);
  assert.ok(ids(g.last).includes('GRA-LL-01'));
});

test('GRA-LL-02: Schalter AUS→BEREIT→AUS, AKTIV→BEREIT; andere Tasten in AUS wirkungslos', () => {
  const g = rig();
  g.press('plus');
  g.press('resume');
  assert.equal(g.s.mode, MODE.AUS);
  assert.equal(g.s.hasSoll, false);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('plus');
  assert.equal(g.s.mode, MODE.AKTIV);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('switchFn');
  assert.equal(g.s.mode, MODE.AUS);
});

test('GRA-LL-03: Pause behält, Ausschalten löscht den Sollwert', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('plus');
  g.press('switchFn');
  assert.equal(g.s.vSoll, 90);
  assert.equal(g.last.outputs.vSollDisplay, 90);
  g.press('switchFn');
  assert.equal(g.s.hasSoll, false);
  assert.equal(g.last.outputs.vSollDisplay, 0);
});

test('GRA-LL-04 / SYS-04: Übernahme des gerundeten Istwerts, ab 0,5 aufwärts', () => {
  assert.equal(roundRaw(kmhToRaw(89.5)), 90);
  assert.equal(roundRaw(kmhToRaw(89.49)), 89);
  const g = rig(89.5);
  g.press('switchFn');
  g.press('minus'); // Minus übernimmt ebenfalls, ohne abzuziehen
  assert.equal(g.s.vSoll, 90);
  assert.equal(g.s.mode, MODE.AKTIV);
});

test('GRA-LL-04: ohne Freigabe gespeichert, aber BEREIT (v_ist 29,75)', () => {
  const g = rig(29.75);
  g.press('switchFn');
  g.press('plus');
  assert.equal(g.s.mode, MODE.BEREIT);
  assert.equal(g.s.vSoll, 30); // gespeichert, gerundet
});

test('GRA-LL-05: ±1 km/h, in BEREIT bleibt pausiert, Grenzen 0/255', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('plus');
  g.press('plus');
  assert.equal(g.s.vSoll, 91);
  g.press('switchFn'); // Pause
  g.press('minus');
  assert.equal(g.s.vSoll, 90);
  assert.equal(g.s.mode, MODE.BEREIT);
  g.s.vSoll = 255;
  g.press('plus');
  assert.equal(g.s.vSoll, 255);
});

test('GRA-LL-06: Resume nur in BEREIT mit Freigabe', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('resume'); // kein Ziel
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('plus');
  g.press('switchFn');
  g.press('resume');
  assert.equal(g.s.mode, MODE.AKTIV);
  const r = g.press('resume'); // in AKTIV wirkungslos
  assert.equal(g.s.mode, MODE.AKTIV);
  assert.ok(ids(r).includes('GRA-LL-06'));
});

test('GRA-LL-07: Tasten bei Pedal ignoriert; nach dem Loslassen kein Selbststart', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('plus');
  g.set('clutch', 1);
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('resume');
  assert.equal(g.s.mode, MODE.BEREIT);
  g.inp.resume = 1; // Taste schon gedrückt, während Pedal noch betätigt
  g.tick();
  g.set('clutch', 0);
  g.tick();
  assert.equal(g.s.mode, MODE.BEREIT, 'Loslassen allein startet nicht');
  g.inp.resume = 0;
  g.tick();
  g.press('resume');
  assert.equal(g.s.mode, MODE.AKTIV);
});

test('GRA-LL-08 / LL-09: Bremse in AKTIV → BEREIT, gleichzeitige Plus-Taste ohne Wirkung', () => {
  const g = rig(100);
  g.press('switchFn');
  g.press('plus');
  g.inp.brake = 1;
  g.inp.plus = 1;
  const r = g.tick();
  assert.equal(g.s.mode, MODE.BEREIT);
  assert.equal(g.s.vSoll, 100);
  assert.equal(r.outputs.funktionAktiv, 0);
  assert.equal(r.outputs.aSollRaw, 0);
  assert.ok(ids(r).includes('GRA-LL-09'));
});

test('GRA-LL-09: v_ist verlässt den Regelbereich → BEREIT', () => {
  const g = rig(35);
  g.press('switchFn');
  g.press('plus');
  g.speed(29.9);
  assert.equal(g.s.mode, MODE.BEREIT);
  assert.equal(g.s.vSoll, 35);
});

test('GRA-LL-10: Sollwert verlässt Regelbereich → pausiert, Wert bleibt', () => {
  const g = rig(30.2);
  g.press('switchFn');
  g.press('plus');
  assert.equal(g.s.vSoll, 30);
  g.press('minus');
  assert.equal(g.s.vSoll, 29);
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('resume');
  assert.equal(g.s.mode, MODE.BEREIT);
  g.press('plus');
  g.press('resume');
  assert.equal(g.s.mode, MODE.AKTIV);
});

test('GRA-LL-11 / SYS-09: Richtung von a_soll', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('plus');
  assert.equal(g.speed(90).outputs.aSollRaw, 0);
  assert.ok(g.speed(85).outputs.aSollRaw > 0);
  assert.ok(g.speed(95).outputs.aSollRaw < 0);
  assert.ok(g.speed(90 - 1 / 256).outputs.aSollRaw > 0, 'auch bei kleinster Abweichung');
  assert.ok(g.speed(150).outputs.aSollRaw >= -64, 'nicht unter −4 m/s²');
});

test('GRA-SYS-02: nur Flanke 0→1, Mehrfachdruck ignoriert', () => {
  const g = rig(90);
  g.press('switchFn');
  g.press('plus');
  g.inp.plus = 1;
  g.tick();
  g.tick();
  assert.equal(g.s.vSoll, 91, 'Halten löst nur einmal aus');
  g.inp.plus = 0;
  g.tick();
  const r = g.press('plus', 'minus');
  assert.equal(g.s.vSoll, 91);
  assert.ok(ids(r).includes('GRA-SYS-02'));
});

test('GRA-SYS-06/07/08: Ausgänge in AUS und BEREIT', () => {
  const g = rig(90);
  let o = g.tick().outputs;
  assert.deepEqual([o.funktionAktiv, o.funktionsstatus, o.vSollDisplay, o.aSollRaw], [0, 0, 0, 0]);
  g.press('switchFn');
  g.press('plus');
  g.speed(80);
  o = g.tick().outputs;
  assert.deepEqual([o.funktionAktiv, o.funktionsstatus, o.vSollDisplay], [1, 1, 90]);
  g.press('switchFn');
  o = g.tick().outputs;
  assert.deepEqual([o.funktionAktiv, o.funktionsstatus, o.vSollDisplay, o.aSollRaw], [0, 0, 90, 0]);
});
