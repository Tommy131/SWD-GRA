// GRA-Präsentation: statischer Webserver + Live-Review-API (ohne Abhängigkeiten, Node ≥ 20).
//
//   PORT=8080 ADMIN_TOKEN=geheim PUBLIC_URL=https://gra.example.org node server.js
//
// Die Simulation läuft ausschließlich im Browser. Der Server speichert nur Review-Rückmeldungen
// und die im Browser bearbeiteten Folien.
// Alle Schreibzugriffe laufen nacheinander durch eine Warteschlange – gleichzeitige
// Rückmeldungen vieler Teilnehmender können sich daher nicht gegenseitig überschreiben.
import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir, stat, copyFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruefeFolien, MAX_BYTES } from './public/js/folien-modell.js';
import * as VARIANTE from './public/js/variante.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = +(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR ?? join(ROOT, 'data');
// Je Variante eigene Dateien: Rückmeldungen und Folien beziehen sich auf deren Anforderungen
const VORLAGEN = join(PUBLIC, 'varianten', VARIANTE.ID);
const DATA_FILE = join(DATA_DIR, `feedback-${VARIANTE.ID}.json`);
const FOLIEN_FILE = join(DATA_DIR, `folien-${VARIANTE.ID}.json`);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? '';
const PUBLIC_URL = process.env.PUBLIC_URL ?? '';
// Folien nur für das Präsentationsteam, wenn die Variante den Reiter schützt
const FOLIEN_GESCHUETZT = (VARIANTE.GESCHUETZT ?? []).includes('folien');

export const KATEGORIEN = {
  vollstaendigkeit: 'Vollständigkeit',
  ueberschneidung: 'Überschneidung',
  konflikt: 'Konflikt',
  sonstiges: 'Sonstiges',
};
export const STATUS = {
  offen: 'offen',
  angenommen: 'angenommen',
  abgelehnt: 'abgelehnt',
  umgesetzt: 'umgesetzt',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// ---------------------------------------------------------------------------------------
// Speicher
let items = [];
let nextNr = 1;
let queue = Promise.resolve();

async function load() {
  await mkdir(DATA_DIR, { recursive: true });
  await uebernimmAlteDateien();
  try {
    const data = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    items = data.items ?? [];
    nextNr = data.nextNr ?? items.reduce((m, x) => Math.max(m, x.nr), 0) + 1;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

/** Dateien aus der Zeit vor den Varianten umbenennen, wenn sie zu dieser Variante gehören */
async function uebernimmAlteDateien() {
  const da = (f) => stat(f).then(() => true, () => false);
  const alt = join(DATA_DIR, 'feedback.json');
  if (!(await da(DATA_FILE)) && (await da(alt))) {
    const ids = new Set(requirements().requirements.map((r) => r.id));
    const bezug = (JSON.parse(await readFile(alt, 'utf8')).items ?? []).map((x) => x.reqId).filter(Boolean);
    if (bezug.length && bezug.every((id) => ids.has(id))) await rename(alt, DATA_FILE);
    else console.log('Hinweis: data/feedback.json gehört nicht eindeutig zu dieser Variante und bleibt liegen.');
  }
  const altF = VARIANTE.ALT_FOLIEN && join(DATA_DIR, VARIANTE.ALT_FOLIEN);
  if (altF && !(await da(FOLIEN_FILE)) && (await da(altF))) await rename(altF, FOLIEN_FILE);
}

/** Führt eine Änderung exklusiv aus und schreibt danach atomar auf die Platte. */
function mutate(fn) {
  const run = queue.then(async () => {
    const result = fn();
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify({ nextNr, items }, null, 2));
    await rename(tmp, DATA_FILE);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

/** Änderung an den Folien: läuft durch dieselbe Warteschlange. Die vorige Fassung bleibt als .bak liegen. */
function mutateFolien(rev, folien) {
  const run = queue.then(async () => {
    const alt = await ladeFolien();
    if (alt.rev !== rev) throw Object.assign(httpError(409, 'Die Folien wurden inzwischen von jemand anderem gespeichert.'), { rev: alt.rev });
    if (alt.rev > 0) await copyFile(FOLIEN_FILE, `${FOLIEN_FILE}.bak`);
    if (!folien) {
      await rm(FOLIEN_FILE, { force: true });
      return { rev: 0 };
    }
    // Zeitstempel statt Zähler: bleibt auch nach einem Zurücksetzen eindeutig
    const neu = { rev: Math.max(Date.now(), alt.rev + 1), gespeichertAm: new Date().toISOString(), folien };
    const tmp = `${FOLIEN_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(neu, null, 2));
    await rename(tmp, FOLIEN_FILE);
    return neu;
  });
  queue = run.catch(() => {});
  return run;
}

/** Gespeicherte Folien, sonst die mitgelieferte Fassung (rev 0) */
async function ladeFolien() {
  try {
    return JSON.parse(await readFile(FOLIEN_FILE, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { rev: 0, ...JSON.parse(await readFile(join(VORLAGEN, 'folien.json'), 'utf8')) };
  }
}

const requirements = () => JSON.parse(readFileSync(join(VORLAGEN, 'requirements.json'), 'utf8'));

// ---------------------------------------------------------------------------------------
// Live-Kanal (Server-Sent Events)
const clients = new Set();
function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => {
  for (const res of clients) res.write(': ping\n\n');
}, 25000).unref();

const publicItem = (x) => ({ ...x, votes: x.votes.length });

// ---------------------------------------------------------------------------------------
// Hilfsfunktionen
const hits = new Map();
function rateLimited(ip, limit = 30) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  return list.length > limit;
}

function isAdmin(req) {
  if (!ADMIN_TOKEN) return false;
  const given = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readJson(req, max = 16 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > max) throw httpError(413, 'Anfrage zu groß');
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw httpError(400, 'Ungültiges JSON');
  }
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body) || typeof body === 'string';
  res.writeHead(status, {
    'Content-Type': isBuf ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(isBuf ? body : JSON.stringify(body));
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

// ---------------------------------------------------------------------------------------
// Export
function exportMarkdown() {
  const req = requirements();
  const byId = new Map(req.requirements.map((r) => [r.id, r]));
  const count = (pred) => items.filter(pred).length;
  const date = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' });
  const line = (x) => {
    const head = `**#${x.nr} · ${KATEGORIEN[x.kategorie]} · ${x.status}** · ${x.votes.length} Zustimmung(en) · ${x.autor || 'anonym'}, ${new Date(x.createdAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}`;
    const text = x.text.split('\n').map((l) => `> ${l}`).join('\n');
    const antwort = x.antwort ? `\n\n*Entscheidung des Teams:* ${x.antwort}` : '';
    return `${head}\n\n${text}${antwort}\n`;
  };

  let md = `# Review-Protokoll – Geschwindigkeitsregelanlage (GRA)\n\n`;
  md += `Praktikum Softwaredesign · Stand ${date} · Quelle: ${req.source}\n\n`;
  md += `## Zusammenfassung\n\n| Kategorie | Anzahl |\n| --- | ---: |\n`;
  for (const [k, v] of Object.entries(KATEGORIEN)) md += `| ${v} | ${count((x) => x.kategorie === k)} |\n`;
  md += `| **Summe** | **${items.length}** |\n\n| Status | Anzahl |\n| --- | ---: |\n`;
  for (const s of Object.keys(STATUS)) md += `| ${s} | ${count((x) => x.status === s)} |\n`;

  md += `\n## Übersicht\n\n| Nr. | Anforderung | Kategorie | Status | Zustimmung | Kurzfassung |\n| ---: | --- | --- | --- | ---: | --- |\n`;
  for (const x of items) {
    const kurz = x.text.replace(/\s+/g, ' ').replace(/\|/g, '/').slice(0, 80);
    md += `| ${x.nr} | ${x.reqId ?? 'allgemein'} | ${KATEGORIEN[x.kategorie]} | ${x.status} | ${x.votes.length} | ${kurz}${x.text.length > 80 ? ' …' : ''} |\n`;
  }

  md += `\n## Rückmeldungen je Anforderung\n`;
  for (const r of req.requirements) {
    const list = items.filter((x) => x.reqId === r.id);
    if (!list.length) continue;
    md += `\n### ${r.id}\n\n*${r.text}*\n\n${list.map(line).join('\n')}`;
  }
  const allgemein = items.filter((x) => !x.reqId || !byId.has(x.reqId));
  if (allgemein.length) md += `\n## Allgemeine Rückmeldungen\n\n${allgemein.map(line).join('\n')}`;
  const ohne = req.requirements.filter((r) => !items.some((x) => x.reqId === r.id)).map((r) => r.id);
  md += `\n## Anforderungen ohne Rückmeldung\n\n${ohne.length ? ohne.join(', ') : '–'}\n`;
  return md;
}

function exportCsv() {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Nr', 'Zeit', 'Anforderung', 'Kategorie', 'Autor', 'Text', 'Zustimmung', 'Status', 'Entscheidung'];
  const rows = items.map((x) => [x.nr, x.createdAt, x.reqId ?? 'allgemein', KATEGORIEN[x.kategorie], x.autor, x.text, x.votes.length, x.status, x.antwort]);
  return '﻿' + [head, ...rows].map((r) => r.map(esc).join(';')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------------------
// API
async function api(req, res, url) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;

  if (parts[1] === 'config' && method === 'GET') {
    const video = await stat(join(PUBLIC, 'media/gra-praesentation.mp4')).then((s) => s.isFile(), () => false);
    return send(res, 200, { publicUrl: PUBLIC_URL, adminEnabled: !!ADMIN_TOKEN, video, kategorien: KATEGORIEN, status: STATUS });
  }

  if (parts[1] === 'admin' && method === 'GET') {
    return send(res, isAdmin(req) ? 200 : 401, { ok: isAdmin(req) });
  }

  if (parts[1] === 'events' && method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // nginx: nicht puffern
    });
    res.write(`retry: 3000\nevent: snapshot\ndata: ${JSON.stringify(items.map(publicItem))}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (parts[1] === 'export' && method === 'GET') {
    const format = url.searchParams.get('format') ?? 'md';
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      return send(res, 200, exportCsv(), {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="GRA-Review-${stamp}.csv"`,
      });
    }
    if (format === 'json') {
      return send(res, 200, JSON.stringify({ exportedAt: new Date().toISOString(), items: items.map(publicItem) }, null, 2), {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="GRA-Review-${stamp}.json"`,
      });
    }
    return send(res, 200, exportMarkdown(), {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="GRA-Review-Protokoll-${stamp}.md"`,
    });
  }

  // /api/folien – lesen dürfen alle (bei geschütztem Reiter nur das Präsentationsteam), speichern und zurücksetzen nur das Team
  if (parts[1] === 'folien' && parts.length === 2) {
    if (method === 'GET') {
      if (FOLIEN_GESCHUETZT && !isAdmin(req)) throw httpError(401, 'Nur für das Präsentationsteam');
      return send(res, 200, await ladeFolien());
    }
    if (method !== 'PUT' && method !== 'DELETE') throw httpError(405, 'Methode nicht erlaubt');
    if (!isAdmin(req)) throw httpError(401, 'Nur für das Präsentationsteam');
    const b = await readJson(req, MAX_BYTES);
    let folien = null;
    if (method === 'PUT') {
      try {
        folien = pruefeFolien(b.folien);
      } catch (e) {
        throw httpError(400, e.message);
      }
    }
    const neu = await mutateFolien(b.rev, folien);
    broadcast('folien', { rev: neu.rev });
    return send(res, 200, { rev: neu.rev });
  }

  if (parts[1] !== 'feedback') throw httpError(404, 'Nicht gefunden');

  // /api/feedback
  if (parts.length === 2) {
    if (method === 'GET') return send(res, 200, items.map(publicItem));
    if (method === 'POST') {
      if (rateLimited(ip)) throw httpError(429, 'Zu viele Rückmeldungen – bitte kurz warten.');
      const b = await readJson(req);
      const reqIds = new Set(requirements().requirements.map((r) => r.id));
      const reqId = b.reqId && reqIds.has(b.reqId) ? b.reqId : null;
      const kategorie = KATEGORIEN[b.kategorie] ? b.kategorie : 'sonstiges';
      const text = clean(b.text, 2000);
      if (text.length < 3) throw httpError(400, 'Bitte einen Kommentar eingeben.');
      const item = await mutate(() => {
        const x = {
          id: randomUUID(),
          nr: nextNr++,
          reqId,
          kategorie,
          autor: clean(b.autor, 60),
          text,
          status: 'offen',
          antwort: '',
          votes: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        items.push(x);
        return x;
      });
      broadcast('upsert', publicItem(item));
      return send(res, 201, publicItem(item));
    }
    throw httpError(405, 'Methode nicht erlaubt');
  }

  const id = parts[2];
  const find = () => {
    const x = items.find((i) => i.id === id);
    if (!x) throw httpError(404, 'Rückmeldung nicht gefunden');
    return x;
  };

  // /api/feedback/:id/vote  – Zustimmung umschalten (je Browser einmal)
  if (parts[3] === 'vote' && method === 'POST') {
    if (rateLimited(ip, 120)) throw httpError(429, 'Zu viele Anfragen');
    const b = await readJson(req);
    const voter = createHash('sha256').update(clean(b.clientId, 80)).digest('hex').slice(0, 24);
    if (!b.clientId) throw httpError(400, 'clientId fehlt');
    const item = await mutate(() => {
      const x = find();
      x.votes = x.votes.includes(voter) ? x.votes.filter((v) => v !== voter) : [...x.votes, voter];
      return x;
    });
    broadcast('upsert', publicItem(item));
    return send(res, 200, { ...publicItem(item), voted: item.votes.includes(voter) });
  }

  if (parts.length === 3 && method === 'PATCH') {
    if (!isAdmin(req)) throw httpError(401, 'Nur für das Präsentationsteam');
    const b = await readJson(req);
    const item = await mutate(() => {
      const x = find();
      if (b.status && STATUS[b.status]) x.status = b.status;
      if (b.antwort !== undefined) x.antwort = clean(b.antwort, 2000);
      if (b.kategorie && KATEGORIEN[b.kategorie]) x.kategorie = b.kategorie;
      x.updatedAt = new Date().toISOString();
      return x;
    });
    broadcast('upsert', publicItem(item));
    return send(res, 200, publicItem(item));
  }

  if (parts.length === 3 && method === 'DELETE') {
    if (!isAdmin(req)) throw httpError(401, 'Nur für das Präsentationsteam');
    await mutate(() => {
      find();
      items = items.filter((x) => x.id !== id);
    });
    broadcast('remove', { id });
    return send(res, 200, { ok: true });
  }

  throw httpError(405, 'Methode nicht erlaubt');
}

// ---------------------------------------------------------------------------------------
// Statische Dateien
let cspScriptHash = '';
async function computeCsp() {
  // Die Import-Map steht inline in index.html – nur genau dieses Skript wird erlaubt.
  const html = await readFile(join(PUBLIC, 'index.html'), 'utf8');
  const hashes = [...html.matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
  );
  cspScriptHash = hashes.join(' ');
}

async function serveStatic(req, res, url) {
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  // Geschützte Folien nicht als Datei ausliefern (nur über /api/folien mit Token)
  if (FOLIEN_GESCHUETZT && path === `/varianten/${VARIANTE.ID}/folien.json`) throw httpError(404, 'Nicht gefunden');
  const file = normalize(join(PUBLIC, path));
  if (!file.startsWith(PUBLIC)) throw httpError(403, 'Verboten');
  let info;
  try {
    info = await stat(file);
  } catch {
    throw httpError(404, 'Nicht gefunden');
  }
  if (!info.isFile()) throw httpError(404, 'Nicht gefunden');
  const ext = extname(file).toLowerCase();
  const immutable = path.startsWith('/vendor/');
  const headers = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=604800' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
  if (ext === '.html') {
    headers['Content-Security-Policy'] = [
      "default-src 'self'",
      `script-src 'self' ${cspScriptHash}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "connect-src 'self' blob:", // blob: für die im glTF-Modell eingebetteten Texturen
      "frame-ancestors 'self'",
    ].join('; ');
  }
  // Videos mit Range-Anfragen (Spulen im Player)
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range && (ext === '.mp4' || ext === '.webm')) {
    const start = range[1] ? +range[1] : 0;
    const end = range[2] ? +range[2] : info.size - 1;
    const { createReadStream } = await import('node:fs');
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  const body = await readFile(file);
  res.writeHead(200, { ...headers, 'Content-Length': body.length, 'Accept-Ranges': 'bytes' });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ---------------------------------------------------------------------------------------
await load();
await computeCsp();

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') await serveStatic(req, res, url);
    else throw httpError(405, 'Methode nicht erlaubt');
  } catch (e) {
    const status = e.status ?? 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: status === 500 ? 'Interner Fehler' : e.message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`GRA-Präsentation läuft auf http://localhost:${server.address().port}`);
  console.log(ADMIN_TOKEN ? 'Moderation: aktiv (ADMIN_TOKEN gesetzt)' : 'Moderation: aus – ADMIN_TOKEN setzen, um Status/Entscheidungen zu pflegen');
  console.log(`Anforderungen: Variante ${VARIANTE.ID}`);
  console.log(`Daten: ${DATA_FILE}`);
});
