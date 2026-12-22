// Herkunftsnachweis: docs/QUELLEN.md muss alle fremden Dateien und Pakete vollständig und richtig nennen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const lies = (p) => readFileSync(new URL(p, root));
const quellen = lies('docs/QUELLEN.md').toString();
const MEDIEN = /\.(glb|gltf|bin|hdr|exr|ktx2|png|jpe?g|webp|avif|gif|svg|ico|mp3|ogg|wav|m4a|woff2?|ttf|otf|pdf)$/i;

test('Quellen: jede Mediendatei ist aufgeführt', () => {
  const dateien = ['public', 'docs'].flatMap((d) => readdirSync(new URL(d, root), { recursive: true })
    .map((f) => `${d}/${String(f).replaceAll('\\', '/')}`))
    .filter((f) => MEDIEN.test(f) && !/^public\/(vendor|dokumente|media)\//.test(f)); // erzeugte Kopien
  assert.ok(dateien.includes('public/models/CarConcept.glb'));
  assert.deepEqual(dateien.filter((f) => !quellen.includes(`\`${f}\``)), []);
});

test('Quellen: das Fahrzeugmodell ist die nachgewiesene Originaldatei', () => {
  const summe = createHash('sha256').update(lies('public/models/CarConcept.glb')).digest('hex');
  assert.ok(quellen.includes(summe));
});

test('Quellen: alle npm-Pakete mit Version und Lizenz aus package-lock.json', () => {
  for (const [pfad, p] of Object.entries(JSON.parse(lies('package-lock.json')).packages)) {
    if (!pfad || p.optional) continue;
    const zeile = quellen.split('\n').find((z) => z.startsWith(`| \`${pfad.replace(/^.*node_modules\//, '')}\` |`));
    assert.ok(zeile, `${pfad} fehlt in docs/QUELLEN.md`);
    assert.ok(zeile.includes(`| ${p.version} |`) && zeile.includes(`| ${p.license} |`), `${pfad}: Version oder Lizenz veraltet`);
  }
});
