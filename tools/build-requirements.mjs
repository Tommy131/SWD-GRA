// Liest den Gruppenentwurf (Markdown) und erzeugt public/data/requirements.json.
// Einzige Quelle der Anforderungen: nach jeder Änderung am Entwurf `npm run build` ausführen.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, process.argv[2] ?? '../GRA_Gruppenentwurf.md');
const md = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

const ID = /GRA-(HL|LL|SYS)-\d{2}/g;

/** "GRA-LL-04–GRA-LL-06" → [LL-04, LL-05, LL-06] */
function expandRefs(cell) {
  const out = [];
  for (const part of cell.split(',').map((s) => s.trim()).filter(Boolean)) {
    const range = part.match(/^(GRA-(?:HL|LL|SYS)-)(\d{2})\s*[–-]\s*\1(\d{2})$/);
    if (range) {
      for (let n = +range[2]; n <= +range[3]; n++) out.push(range[1] + String(n).padStart(2, '0'));
    } else {
      out.push(...(part.match(ID) ?? []));
    }
  }
  return [...new Set(out)];
}

const levels = [];
const requirements = [];
const notes = {};
let level = null;
let group = null;
let section = null;

for (const line of md.split('\n')) {
  const h1 = line.match(/^#\s+\d+\s+(.+)$/);
  const h2 = line.match(/^##\s+(.+)$/);
  if (h1) {
    const key = /High Level/i.test(h1[1]) ? 'HL' : /Low Level/i.test(h1[1]) ? 'LL' : 'SYS';
    level = { key, title: h1[1].trim(), intro: [] };
    levels.push(level);
    group = null;
    section = 'intro';
    continue;
  }
  if (h2) {
    group = h2[1].trim();
    section = group;
    continue;
  }
  if (!line.trim() || /^---/.test(line)) continue;

  const cells = line.split('|').map((c) => c.trim());
  if (cells.length >= 2 && /^GRA-(HL|LL|SYS)-\d{2}$/.test(cells[0])) {
    requirements.push({
      id: cells[0],
      level: cells[0].split('-')[1],
      group,
      text: cells[1],
      refs: cells[2] ? expandRefs(cells[2]) : [],
    });
    continue;
  }
  if (cells.length >= 2) continue; // Tabellenkopf / Trenner

  if (section === 'intro' && level) {
    level.intro.push(line.trim());
  } else if (group && !/^(ID|Taste)\b/.test(line)) {
    (notes[group] ??= []).push(line.trim());
  }
}

// Plausibilität: jede referenzierte ID muss existieren.
const ids = new Set(requirements.map((r) => r.id));
for (const r of requirements) {
  for (const ref of r.refs) if (!ids.has(ref)) throw new Error(`${r.id} verweist auf unbekannte ID ${ref}`);
}

const out = {
  source: source.split(/[\\/]/).pop(),
  generatedAt: new Date().toISOString(),
  title: md.match(/^#.*\n\n(.+)$/m)?.[1]?.trim() ?? '',
  levels,
  requirements,
  notes,
};
mkdirSync(join(root, 'public/data'), { recursive: true });
writeFileSync(join(root, 'public/data/requirements.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`requirements.json: ${requirements.length} Anforderungen (${levels.map((l) => l.key).join('/')}) aus ${out.source}`);
