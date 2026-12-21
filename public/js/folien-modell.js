// Datenmodell der Folien. Ohne DOM – wird im Browser und in server.js (Prüfung beim Speichern) benutzt.
import { TYPES } from './variante.js';

export const LAYOUTS = {
  titel: 'Titelfolie',
  text: 'Titel und Text',
  zwei: 'Text links, Inhalt rechts',
  zweiR: 'Inhalt links, Text rechts',
  gross: 'Titel und großer Inhalt',
};

/** Was im Inhaltsbereich steht. Alles außer Text und Bild kommt live aus dem Projekt. */
export const INHALTE = {
  text: 'Zweiter Textblock',
  bild: 'Bild',
  zustandsautomat: 'Zustandsautomat',
  usecase: 'Use-Case-Diagramm',
  arten: 'Übersicht der Anforderungsarten',
  ids: 'Ausgewählte Anforderungen (per ID)',
  ...Object.fromEntries(Object.entries(TYPES).map(([t, [name]]) => [`req-${t}`, `Anforderungen: ${name} (${t})`])),
  parameter: 'Parameter (Appendix A)',
  punkte: 'Offene Punkte',
  abdeckung: 'Abdeckung durch die Szenarien',
  szenarien: 'Alle Szenarien (Start im Simulator)',
  vorfuehrung: 'Knopf: automatische Vorführung starten',
};

export const VERHAELTNISSE = { '1-1': 'gleich breit', '3-2': 'Text breiter', '2-3': 'Inhalt breiter' };
export const SCHRIFT = { s: 'klein', m: 'normal', l: 'groß' };
export const UEBERGANG = {
  auto: 'Abwechselnd (automatisch)',
  tempo: 'Tempo mit Lichtstreifen',
  wuerfel: 'Würfel',
  zoom: 'Zoom',
  schieben: 'Schieben',
  wenden: 'Wenden',
  blende: 'Überblenden',
  keiner: 'Ohne',
};
export const AUFBAU = { auto: 'Nacheinander (automatisch)', gemeinsam: 'Alles auf einmal (animiert)', aus: 'Ohne Animation' };
export const MAX_BYTES = 12 * 1024 * 1024;

const BILD = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const eins = (wert, erlaubt, ersatz) => (Object.hasOwn(erlaubt, wert) ? wert : ersatz);
const text = (v, max) => String(v ?? '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max);

export function neueFolie(werte = {}) {
  return pruefeFolie({ id: globalThis.crypto.randomUUID(), layout: 'text', titel: 'Neue Folie', text: '- Erster Punkt', ...werte });
}

/** Eine Folie auf bekannte Felder und erlaubte Werte bringen */
export function pruefeFolie(f) {
  const bild = String(f?.bild ?? '');
  if (bild && !BILD.test(bild)) throw new Error('Bild: nur PNG, JPEG oder WebP');
  return {
    id: /^[\w-]{1,60}$/.test(f?.id ?? '') ? f.id : globalThis.crypto.randomUUID(),
    layout: eins(f?.layout, LAYOUTS, 'text'),
    kopf: text(f?.kopf, 200),
    titel: text(f?.titel, 300),
    text: text(f?.text, 6000),
    autoren: text(f?.autoren, 600), // nur Titelfolie: eine Zeile je Name
    inhalt: eins(f?.inhalt, INHALTE, 'text'),
    text2: text(f?.text2, 6000),
    bild,
    verhaeltnis: eins(f?.verhaeltnis, VERHAELTNISSE, '1-1'),
    schrift: eins(f?.schrift, SCHRIFT, 'm'),
    uebergang: eins(f?.uebergang, UEBERGANG, 'auto'),
    aufbau: eins(f?.aufbau, AUFBAU, 'auto'),
    notizen: text(f?.notizen, 10000),
  };
}

export function pruefeFolien(liste) {
  if (!Array.isArray(liste) || !liste.length) throw new Error('Keine Folien enthalten');
  if (liste.length > 200) throw new Error('Höchstens 200 Folien');
  const ids = new Set();
  return liste.map((x) => {
    const f = pruefeFolie(x);
    if (ids.has(f.id)) f.id = globalThis.crypto.randomUUID();
    ids.add(f.id);
    return f;
  });
}
