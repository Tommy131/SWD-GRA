// Referentenansicht: zweites Fenster mit Notizen, nächster Folie und Uhr.
// Der Folienstand kommt aus dem Hauptfenster (gleicher Browser), geblättert wird in beiden gemeinsam.
import { $, indexRequirements, store, DATEN } from './ui.js';
import { zeichneFolie, skaliere } from './folie.js';
import { dryRun } from './sim.js';
import { SCENARIOS } from './variante.js';

const json = (u) => fetch(u).then((r) => r.json());
const [req, cfg] = await Promise.all([json(`${DATEN}/requirements.json`), json(`${DATEN}/praesentation.json`)]);
indexRequirements(req);
store.config = cfg;
for (const s of SCENARIOS) store.scenarioIds.set(s.id, dryRun(s).ids);

const kanal = new BroadcastChannel('gra-folien');
const gehe = (um) => kanal.postMessage({ typ: 'gehe', um });
let start = null;

kanal.onmessage = ({ data }) => {
  if (data.typ !== 'stand' || !data.liste.length) return;
  const { i, liste } = data;
  zeichneFolie($('#r-jetzt'), liste[i], i + 1, liste.length);
  if (liste[i + 1]) zeichneFolie($('#r-danach'), liste[i + 1], i + 2, liste.length);
  else $('#r-danach').textContent = 'Ende der Präsentation';
  $('#r-notiz').textContent = liste[i].notizen || 'Keine Notizen zu dieser Folie.';
  $('#r-nr').textContent = `${i + 1} / ${liste.length}`;
  start ??= Date.now();
};
kanal.postMessage({ typ: 'hallo' });

$('#r-prev').addEventListener('click', () => gehe(-1));
$('#r-next').addEventListener('click', () => gehe(1));
$('#r-reset').addEventListener('click', () => (start = Date.now()));
window.addEventListener('keydown', (e) => {
  const um = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, Space: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.code];
  if (!um || (e.code === 'Space' && e.target.closest?.('button'))) return;
  e.preventDefault();
  gehe(um);
});
window.addEventListener('resize', () => ['#r-jetzt', '#r-danach'].forEach((s) => skaliere($(s))));
setInterval(() => {
  const s = start ? Math.floor((Date.now() - start) / 1000) : 0;
  $('#r-zeit').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}, 500);
