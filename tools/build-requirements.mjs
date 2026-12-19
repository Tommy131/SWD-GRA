// Liest das Anforderungsdokument (Markdown) und erzeugt public/data/requirements.json.
// Einzige Quelle der Anforderungen: nach jeder Änderung am Dokument `npm run build` ausführen.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, process.argv[2] ?? 'docs/Testat2_SW-Design.md');
const md = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

const ID = /^(SLR|HL[FPIR]R)-\d{3}$/;
/** Markdown-Auszeichnung (`code`, *kursiv*) entfernen – die Oberfläche zeigt reinen Text */
const plain = (s) => s.replace(/`([^`]*)`/g, '$1').replace(/\*([^*]+)\*/g, '$1').trim();

const levels = [];
const requirements = [];
const parameters = [];
const notes = {};
let level = null;
let group = null;

for (const line of md.split('\n')) {
  const h1 = line.match(/^#\s+(.+)$/);
  const h2 = line.match(/^##\s+(.+)$/);
  if (h1) {
    level = h1[1].trim();
    levels.push(level);
    group = level;
    continue;
  }
  if (h2) {
    group = h2[1].trim();
    continue;
  }
  if (!line.trim()) continue;

  if (line.startsWith('|')) {
    const cells = line.split('|').slice(1).map((c) => c.trim());
    if (!ID.test(cells[0])) continue; // Tabellenkopf / Trenner
    requirements.push({ id: cells[0], type: cells[0].split('-')[0], level, group, text: plain(cells[1]), remark: plain(cells[2] ?? ''), refs: [] });
    continue;
  }
  const p = line.match(/^-\s+(.+?)\s*\*(\w+)\*\s*=\s*`([^`]+)`/);
  if (p) parameters.push({ name: p[1], key: p[2], value: p[3] });
  else (notes[group] ??= []).push(plain(line));
}

// Eine Zeile, die wie eine Anforderung aussieht, aber nicht gelesen wurde, darf nicht still verschwinden.
const ids = new Set(requirements.map((r) => r.id));
for (const [id] of md.matchAll(/\b(?:SLR|HL[A-Z]R)-\d+\b/g)) if (!ids.has(id)) throw new Error(`${id} steht im Dokument, wurde aber nicht gelesen`);
if (ids.size !== requirements.length) throw new Error('Doppelte Anforderungs-ID im Dokument');

// Das Dokument enthält keine Verweise zwischen den Anforderungen. Die Zuordnung der
// Präsentation steht deshalb getrennt davon in public/data/zuordnung.json.
const trace = JSON.parse(readFileSync(join(root, 'public/data/zuordnung.json'), 'utf8')).bezug;
for (const [id, refs] of Object.entries(trace)) {
  for (const x of [id, ...refs]) if (!ids.has(x)) throw new Error(`zuordnung.json: unbekannte ID ${x}`);
  requirements.find((r) => r.id === id).refs = refs;
}

const out = { source: relative(root, source).replace(/\\/g, '/'), levels, requirements, parameters, notes };
mkdirSync(join(root, 'public/data'), { recursive: true });
writeFileSync(join(root, 'public/data/requirements.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`requirements.json: ${requirements.length} Anforderungen, ${parameters.length} Parameter aus ${out.source}`);
