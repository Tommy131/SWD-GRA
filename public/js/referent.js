// Referentenansicht: zweites Fenster mit Notizen, nächster Folie und Uhr.
// Ist das Hauptfenster offen (gleicher Browser), kommt der Folienstand von dort und beide blättern gemeinsam.
import { $, indexRequirements, store, DATEN } from './ui.js';
import { zeichneFolie, skaliere } from './folie.js';
import { ladeFolien } from './folien-laden.js';
import { dryRun } from './sim.js';
import { SCENARIOS } from './variante.js';

const json = (u) => fetch(u).then((r) => r.json());
const [req, cfg] = await Promise.all([json(`${DATEN}/requirements.json`), json(`${DATEN}/praesentation.json`)]);
indexRequirements(req);
store.config = cfg;
for (const s of SCENARIOS) store.scenarioIds.set(s.id, dryRun(s).ids);

const kanal = new BroadcastChannel('gra-folien');
let liste = [];
let i = 0;
let start = null;

function zeige(neu) {
  i = Math.max(0, Math.min(liste.length - 1, neu));
  zeichneFolie($('#r-jetzt'), liste[i], i + 1, liste.length);
  if (liste[i + 1]) zeichneFolie($('#r-danach'), liste[i + 1], i + 2, liste.length);
  else $('#r-danach').textContent = 'Ende der Präsentation';
  $('#r-notiz').textContent = liste[i].notizen || 'Keine Notizen zu dieser Folie.';
  $('#r-nr').textContent = `${i + 1} / ${liste.length}`;
  $('#r-prev').disabled = i === 0;
  $('#r-next').disabled = i === liste.length - 1;
  $('#r-ende').href = `./#folien/${i + 1}`;
  history.replaceState(null, '', `#${i + 1}`);
  start ??= Date.now();
}

/** Blättern geht auch ohne Hauptfenster; ist eines offen, blättert es mit */
function gehe(um) {
  if (!liste.length) return;
  zeige(i + um);
  kanal.postMessage({ typ: 'gehe', i });
}

kanal.onmessage = ({ data }) => {
  if (data.typ === 'gehe' && liste.length) zeige(data.i); // weitere Referentenansicht
  if (data.typ !== 'stand' || !data.liste.length) return;
  liste = data.liste;
  zeige(data.i);
};
kanal.postMessage({ typ: 'hallo' });

// Manche Browser öffnen die Ansicht im selben Tab. Dann antwortet kein Hauptfenster, also selbst laden.
const geladen = await ladeFolien().catch(() => null);
if (!liste.length && geladen) {
  liste = geladen.liste;
  zeige((parseInt(location.hash.slice(1), 10) || 1) - 1);
} else if (!liste.length) {
  $('#r-notiz').textContent = 'Die Folien sind nur für das Präsentationsteam. Bitte in der Präsentation mit 🔒 anmelden und die Referentenansicht von dort öffnen.';
}

$('#r-ende').addEventListener('click', (e) => {
  // Eigenes Fenster neben der Präsentation: nur schließen
  if (!window.opener || window.opener.closed) return;
  e.preventDefault();
  window.close();
});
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
