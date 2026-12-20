// Beide Varianten müssen auf jedem Zweig funktionieren, unabhängig davon, welche gerade gezeigt wird.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dryRun } from '../public/js/sim.js';

const lies = (id, f) => JSON.parse(readFileSync(new URL(`../public/varianten/${id}/${f}`, import.meta.url), 'utf8'));

for (const id of ['entwurf', 'testat2']) {
  const V = await import(`../public/varianten/${id}/index.js`);
  const req = lies(id, 'requirements.json').requirements;
  const ids = new Set(req.map((r) => r.id));

  test(`${id}: Anforderungen, Arten und Bezüge passen zusammen`, () => {
    assert.equal(V.ID, id);
    for (const r of req) {
      assert.ok(V.TYPES[r.type], r.id);
      assert.equal(V.typeOf(r.id), r.type);
      assert.deepEqual(r.id.match(V.ID_MUSTER), [r.id]);
      for (const x of r.refs) assert.ok(ids.has(x), `${r.id} → ${x}`);
    }
  });

  test(`${id}: Zustandsautomat, Film und Beschriftungen nennen nur vorhandene IDs und Zustände`, () => {
    const genannt = [...V.SM_EDGES.flatMap((e) => e.ids), ...V.FILM.kette, ...V.TEXTE.freigabeIds, ...V.TEXTE.stoerungIds];
    for (const x of genannt) assert.ok(ids.has(x), x);
    assert.deepEqual(Object.keys(V.SM_NODES), Object.values(V.MODE));
    assert.deepEqual(Object.values(V.MODE).map((m) => V.ROLLE[m]), ['off', 'standby', 'active']);
    const kanten = new Set(V.SM_EDGES.map((e) => e.key));
    for (const [k] of V.FILM.schritte) assert.ok(kanten.has(k), k);
    assert.equal(V.USECASES.length, 8);
  });

  test(`${id}: Reiter und Aufbau der Seite`, () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    for (const [ansicht] of V.REITER) assert.ok(html.includes(`data-view="${ansicht}"`), ansicht);
    assert.equal(V.REITER.some(([a]) => a === 'dokument'), !!V.DOKUMENT);
    assert.ok(['buehne', 'schlicht'].includes(V.FOLIEN_STIL));
  });

  test(`${id}: Folien verweisen nur auf Vorhandenes`, () => {
    for (const f of lies(id, 'folien.json').folien) {
      for (const x of `${f.titel} ${f.text} ${f.text2}`.match(V.ID_MUSTER) ?? []) assert.ok(ids.has(x), `${f.id}: ${x}`);
      if (f.inhalt.startsWith('req-')) assert.ok(V.TYPES[f.inhalt.slice(4)], `${f.id}: ${f.inhalt}`);
    }
  });

  test(`${id}: Szenarien laufen durch und lösen nur vorhandene Anforderungen aus`, () => {
    for (const sc of V.SCENARIOS) {
      const r = dryRun(sc, V);
      assert.ok(r.duration < 60, `${sc.id} endet nicht`);
      for (const x of r.ids) assert.ok(ids.has(x), `${sc.id}: ${x}`);
    }
  });
}
