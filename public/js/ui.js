// Kleine DOM-Hilfen und gemeinsamer Datenbestand.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–');

/** Anforderungsarten des Dokuments; der Schlüssel ist das ID-Präfix */
export const TYPES = {
  SLR: ['System-Level', 'Was die Funktionssteuerung insgesamt leisten muss'],
  HLFR: ['Funktional', 'Zustände, Taster, Pedale, Regelung, Anzeige'],
  HLPR: ['Leistung', 'Zeiten für Einlesen, Senden, Verarbeiten'],
  HLIR: ['Schnittstellen', 'Signale von und zu den Steuergeräten'],
  HLRR: ['Zuverlässigkeit', 'Fehler, Signalausfall, Neustart, Parameter'],
};
export const typeOf = (id) => id.split('-')[0];

export function ridHtml(id) {
  return `<span class="rid ${esc(typeOf(id))}" data-id="${esc(id)}">${esc(id)}</span>`;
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
    tip.innerHTML = `<b>${esc(r.id)}</b> ${esc(r.text)}<span class="grp">${esc(r.group ?? '')}${r.refs.length ? ` · Bezug: ${r.refs.join(', ')}` : ''}</span>`;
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
