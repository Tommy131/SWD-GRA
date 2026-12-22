// Baut die rein statische Fassung für GitHub Pages: Simulation, Vorführung und Anforderungsdokument.
//   node tools/build-pages.mjs [Zielordner]      (Standard: dist-pages, vorher `npm run build`)
// Folien samt Notizen, Referentenansicht und Namen gelangen nicht in den Zielordner.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const quelle = join(root, 'public');
const ziel = resolve(process.argv[2] ?? join(root, 'dist-pages'));
const VARIANTE = 'testat2'; // die Fassung der Gruppe, unabhängig vom Zweig

for (const f of ['vendor/three/three.module.js', 'dokumente/Testat2_SW-Design.pdf']) {
  if (!existsSync(join(quelle, f))) throw new Error(`public/${f} fehlt – zuerst „npm run build“ ausführen`);
}
if (existsSync(ziel) && readdirSync(ziel).length) throw new Error(`${ziel} ist nicht leer – bitte vorher löschen`);

const WEG = [/^referent\.html$/, /^media(\/|$)/, /^varianten\/[^/]+\/folien\.json$/, new RegExp(`^varianten/(?!${VARIANTE}(/|$))[^/]+(/|$)`)];
mkdirSync(ziel, { recursive: true });
cpSync(quelle, ziel, { recursive: true, filter: (von) => !WEG.some((m) => m.test(relative(quelle, von).replaceAll('\\', '/'))) });

const ersetze = (datei, alt, neu) => {
  const p = join(ziel, datei);
  const text = readFileSync(p, 'utf8');
  if (!text.includes(alt)) throw new Error(`${datei}: „${alt}“ nicht gefunden`);
  writeFileSync(p, text.replace(alt, neu));
};
ersetze('js/statisch.js', 'STATISCH = false', 'STATISCH = true');
writeFileSync(join(ziel, 'js/variante.js'), `export * from '../varianten/${VARIANTE}/index.js';\n`);

// Keine Namen: die Titelkarte zeigt dann nur das Semester
const p = join(ziel, `varianten/${VARIANTE}/praesentation.json`);
const { gruppe, ...rest } = JSON.parse(readFileSync(p, 'utf8'));
writeFileSync(p, JSON.stringify(rest, null, 2));

writeFileSync(join(ziel, '.nojekyll'), '');
console.log(`Statische Fassung (${VARIANTE}): ${ziel}`);
