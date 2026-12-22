// Statische Fassung für GitHub Pages: vollständig, aber ohne Vortragsnotizen und Namen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gebaut = existsSync(join(root, 'public/vendor/three/three.module.js'));

test('Namen stehen nicht im Repository, sondern nur in der Fassung auf dem Server', () => {
  for (const v of ['entwurf', 'testat2']) {
    const lies = (f) => readFileSync(join(root, 'public/varianten', v, f), 'utf8');
    for (const f of JSON.parse(lies('folien.json')).folien) assert.equal(f.autoren ?? '', '', `${v}: ${f.id}`);
    assert.doesNotMatch(lies('folien.json') + lies('praesentation.json'), /Prof\.|Dr\./, v);
  }
});

test('GitHub Pages: Folien ohne Notizen und Namen, alle Module vorhanden', { skip: !gebaut && 'npm run build fehlt' }, () => {
  const ziel = mkdtempSync(join(tmpdir(), 'gra-pages-'));
  try {
    execFileSync(process.execPath, [join(root, 'tools/build-pages.mjs'), ziel]);
    const dateien = readdirSync(ziel, { recursive: true }).map((f) => f.replaceAll('\\', '/'));
    assert.ok(!dateien.some((f) => /referent\.html$|varianten\/entwurf/.test(f)), 'Referentenansicht oder andere Variante enthalten');
    const folien = JSON.parse(readFileSync(join(ziel, 'varianten/testat2/folien.json'), 'utf8')).folien;
    assert.equal(folien.length, 13);
    assert.ok(folien.every((f) => !f.autoren && !f.notizen));
    for (const f of ['index.html', '.nojekyll', 'models/CarConcept.glb', 'dokumente/Testat2_SW-Design.pdf', 'varianten/testat2/requirements.json']) assert.ok(dateien.includes(f), f);
    assert.match(readFileSync(join(ziel, 'js/statisch.js'), 'utf8'), /STATISCH = true/);
    assert.match(readFileSync(join(root, 'public/js/statisch.js'), 'utf8'), /STATISCH = false/);
    for (const f of dateien.filter((x) => /\.(m?js|json|html)$/.test(x) && !x.startsWith('vendor/'))) {
      const text = readFileSync(join(ziel, f), 'utf8');
      assert.doesNotMatch(text, /Prof\. Dr\./, f);
      for (const [, m] of text.matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(join(ziel, dirname(f), m)), `${f} → ${m}`);
    }
  } finally {
    rmSync(ziel, { recursive: true, force: true });
  }
});
