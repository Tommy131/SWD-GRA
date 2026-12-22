// Folien laden: gespeicherte Fassung vom Server und, falls vorhanden, der Entwurf aus diesem Browser.
// Gemeinsam genutzt von der Folienansicht und der Referentenansicht.
import { DATEN } from './ui.js';
import { pruefeFolien } from './folien-modell.js';
import { ENTWURF, GESCHUETZT } from './variante.js';
import { STATISCH } from './statisch.js';

/** Token des Präsentationsteams aus diesem Tab (siehe Review.checkAdmin) */
const kopf = () => {
  const t = sessionStorage.getItem('gra-admin');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/** Fehler, wenn die Folien nur nach Anmeldung zu sehen sind */
export class Gesperrt extends Error {}

export async function holeFolien() {
  if (STATISCH) return { rev: 0, ...(await (await fetch(`${DATEN}/folien.json`)).json()) };
  // Ohne Anmeldung gar nicht erst fragen, wenn der Reiter geschützt ist
  if ((GESCHUETZT ?? []).includes('folien') && !sessionStorage.getItem('gra-admin')) throw new Gesperrt('Folien nur nach Anmeldung');
  const r = await fetch('api/folien', { headers: kopf() }).catch(() => null);
  if (r?.ok) return r.json();
  if (r?.status === 401) throw new Gesperrt('Folien nur nach Anmeldung');
  const v = await fetch(`${DATEN}/folien.json`);
  if (!v.ok) throw new Gesperrt('Folien nicht verfügbar');
  return { rev: 0, ...(await v.json()) };
}

/** @returns { rev, liste, entwurf } – entwurf = true, wenn die Folien aus dem Entwurf stammen */
export async function ladeFolien() {
  const d = await holeFolien();
  if (!STATISCH) try {
    const e = JSON.parse(localStorage.getItem(ENTWURF));
    if (e) return { rev: e.rev, liste: pruefeFolien(e.folien), entwurf: true };
  } catch {
    localStorage.removeItem(ENTWURF);
  }
  return { rev: d.rev, liste: pruefeFolien(d.folien), entwurf: false };
}
