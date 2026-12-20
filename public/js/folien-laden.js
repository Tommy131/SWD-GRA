// Folien laden: gespeicherte Fassung vom Server und, falls vorhanden, der Entwurf aus diesem Browser.
// Gemeinsam genutzt von der Folienansicht und der Referentenansicht.
import { DATEN } from './ui.js';
import { pruefeFolien } from './folien-modell.js';
import { ENTWURF } from './variante.js';

export async function holeFolien() {
  const r = await fetch('api/folien').catch(() => null);
  if (r?.ok) return r.json();
  return { rev: 0, ...(await (await fetch(`${DATEN}/folien.json`)).json()) };
}

/** @returns { rev, liste, entwurf } – entwurf = true, wenn die Folien aus dem Entwurf stammen */
export async function ladeFolien() {
  const d = await holeFolien();
  try {
    const e = JSON.parse(localStorage.getItem(ENTWURF));
    if (e) return { rev: e.rev, liste: pruefeFolien(e.folien), entwurf: true };
  } catch {
    localStorage.removeItem(ENTWURF);
  }
  return { rev: d.rev, liste: pruefeFolien(d.folien), entwurf: false };
}
