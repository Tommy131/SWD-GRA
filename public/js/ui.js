// Kleine DOM-Hilfen und gemeinsamer Datenbestand.
import { TYPES, typeOf, kurz, ID } from './variante.js';

/** Ordner mit den Daten der gezeigten Variante */
export const DATEN = `varianten/${ID}`;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–');

export { TYPES, typeOf };

/** Öffentliches Repository des Projekts (Kopfzeile, QR-Code am Ende der Vorführung) */
export const REPO_URL = 'https://github.com/Tommy131/SWD-GRA';
/** GitHub-Zeichen (Octicon „mark-github“) */
export const GITHUB_SVG = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

export function ridHtml(id) {
  return `<span class="rid ${esc(typeOf(id))}" data-id="${esc(id)}">${esc(kurz(id))}</span>`;
}

/** Anforderungen + abgeleitete Verknüpfungen */
export const store = {
  req: null,
  byId: new Map(),
  children: new Map(), // id → IDs, die auf id verweisen
  scenarioIds: new Map(), // Szenario-ID → Set der abgedeckten IDs
  scenariosFor: new Map(), // Anforderungs-ID → [Szenario-IDs]
  feedback: [],
  config: { publicUrl: '' },
};

export function indexRequirements(req) {
  store.req = req;
  for (const r of req.requirements) {
    store.byId.set(r.id, r);
    store.children.set(r.id, []);
  }
  for (const r of req.requirements) for (const ref of r.refs) store.children.get(ref)?.push(r.id);
}

/** Alle verwandten IDs (aufwärts und abwärts über Bezüge) */
export function related(id) {
  const out = new Set([id]);
  const up = (i) => {
    for (const r of store.byId.get(i)?.refs ?? []) if (!out.has(r)) { out.add(r); up(r); }
  };
  const down = (i) => {
    for (const c of store.children.get(i) ?? []) if (!out.has(c)) { out.add(c); down(c); }
  };
  up(id);
  down(id);
  return out;
}

/** Tooltips für alle .rid-Chips (Hover und Fokus) */
export function initTooltips() {
  const tip = $('#tip');
  let current = null;
  const show = (el) => {
    const r = store.byId.get(el.dataset.id);
    if (!r) return;
    current = el;
    tip.innerHTML = `<b>${esc(r.id)}</b> ${esc(r.text)}<span class="grp">${esc(r.group ?? '')}${r.refs.length ? ` · Bezug: ${r.refs.map(kurz).join(', ')}` : ''}</span>`;
    tip.hidden = false;
    const b = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let x = Math.min(window.innerWidth - w - 8, Math.max(8, b.left + b.width / 2 - w / 2));
    let y = b.top - h - 8;
    if (y < 8) y = b.bottom + 8;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  };
  const hide = () => {
    current = null;
    tip.hidden = true;
  };
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest?.('.rid');
    if (el && el !== current) show(el);
    else if (!el && current) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('.rid');
    if (el) show(el);
  });
  document.addEventListener('scroll', hide, true);
}

/** Einfache zeitgesteuerte Einblendung (deterministisch für die Videoaufnahme) */
export class Fade {
  constructor(el, dur = 0.45) {
    this.el = el;
    this.dur = dur;
    this.v = 0;
    this.target = 0;
  }
  show() {
    this.target = 1;
    this.el.hidden = false;
  }
  hide() {
    this.target = 0;
    if (this.v === 0) this.apply(); // show() und hide() im selben Bild
  }
  set(v) {
    this.v = this.target = v;
    this.apply();
  }
  update(dt) {
    if (this.v === this.target) return;
    const step = dt / this.dur;
    this.v = this.target > this.v ? Math.min(this.target, this.v + step) : Math.max(this.target, this.v - step);
    this.apply();
  }
  apply() {
    this.el.style.opacity = this.v;
    this.el.hidden = this.v <= 0;
  }
}
