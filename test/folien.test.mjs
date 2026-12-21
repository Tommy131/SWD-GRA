// Folien: Datenmodell und Speichern über die API (Rechte, Konflikte, Prüfung).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruefeFolien } from '../public/js/folien-modell.js';
import { ID, GESCHUETZT } from '../public/js/variante.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const standard = JSON.parse(readFileSync(join(root, 'public/varianten', ID, 'folien.json'), 'utf8')).folien;
const dir = mkdtempSync(join(tmpdir(), 'gra-folien-'));
let server;
let base;

before(async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_TOKEN: 'test-token' } });
  base = await new Promise((ok, err) => {
    server.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(d); if (m) ok(`http://127.0.0.1:${m[1]}/api/folien`); });
    server.on('exit', (c) => err(new Error(`Server beendet (${c})`)));
  });
});
after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });

const call = (method, body, token = 'test-token') => fetch(base, {
  method, body: body && JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {},
}).then(async (r) => ({ status: r.status, ...(await r.json()) }));

test('mitgelieferte Folien entsprechen dem Datenmodell', () => {
  assert.deepEqual(pruefeFolien(standard), standard);
});

test('Prüfung: unbekannte Werte werden ersetzt, fremde Bildquellen abgelehnt', () => {
  const [f] = pruefeFolien([{ layout: 'x', inhalt: 'constructor', titel: 'A', boese: 1 }]);
  assert.deepEqual([f.layout, f.inhalt, f.boese], ['text', 'text', undefined]);
  assert.throws(() => pruefeFolien([{ bild: 'https://example.org/a.png' }]));
  assert.throws(() => pruefeFolien([{ bild: 'data:image/svg+xml;base64,AAAA' }]));
  assert.throws(() => pruefeFolien([]));
});

// Lesen ohne Token: bei geschütztem Reiter gesperrt, sonst offen
const lesend = (GESCHUETZT ?? []).includes('folien') ? 'test-token' : null;

test('lesen: geschützte Folien nur mit Token, auch nicht als Datei', async () => {
  if (!lesend) return;
  assert.equal((await call('GET', null, null)).status, 401);
  assert.equal((await call('GET', null, 'falsch')).status, 401);
  assert.equal((await call('GET')).status, 200);
  const datei = await fetch(base.replace('/api/folien', `/varianten/${ID}/folien.json`));
  assert.equal(datei.status, 404);
});

test('speichern: nur mit Token, mit Konflikterkennung, zurücksetzbar', async () => {
  const start = await call('GET', null, lesend);
  assert.equal(start.rev, 0);
  const folien = [{ ...standard[0], titel: 'Geändert' }];
  assert.equal((await call('PUT', { rev: 0, folien }, null)).status, 401);
  assert.equal((await call('PUT', { rev: 0, folien }, 'falsch')).status, 401);
  assert.equal((await call('PUT', { rev: 0, folien: [] })).status, 400);

  const r = await call('PUT', { rev: 0, folien });
  assert.equal(r.status, 200);
  assert.equal((await call('GET', null, lesend)).folien[0].titel, 'Geändert');
  assert.equal((await call('PUT', { rev: 0, folien })).status, 409, 'veralteter Stand überschreibt nichts');

  assert.equal((await call('DELETE', { rev: r.rev })).status, 200);
  assert.equal((await call('GET', null, lesend)).folien.length, standard.length);
  assert.ok(existsSync(join(dir, `folien-${ID}.json.bak`)));
});

test('gleichzeitiges Speichern: genau eine Fassung gewinnt', async () => {
  const rs = await Promise.all([1, 2, 3].map((i) => call('PUT', { rev: 0, folien: [{ titel: `V${i}` }] })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
});
