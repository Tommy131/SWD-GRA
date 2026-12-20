// Zustandsautomat der Variante als SVG – hebt den aktuellen Zustand
// und den zuletzt genommenen Übergang hervor.

import { SM_NODES as NODES, SM_EDGES as EDGES, ROLLE, kurz } from './variante.js';

let nr = 0;
const NS = 'http://www.w3.org/2000/svg';

export class StateMachineView {
  constructor(host, { onIdClick } = {}) {
    this.svg = document.createElementNS(NS, 'svg');
    const pfeil = `sm-arrow-${++nr}`; // je Instanz eindeutig, sonst fehlen Pfeile, wenn die erste ausgeblendet ist
    this.svg.setAttribute('viewBox', '0 -24 800 330');
    this.svg.setAttribute('class', 'sm');
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'Zustandsautomat der GRA');
    this.svg.innerHTML = `<defs>
      <marker id="${pfeil}" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>`;
    this.edges = {};
    for (const e of EDGES) {
      const g = el('g', { class: 'sm-edge', 'data-key': e.key });
      g.append(el('path', { d: e.d, 'marker-end': `url(#${pfeil})` }));
      const t = el('text', { x: e.lx, y: e.ly, 'text-anchor': 'middle' });
      t.textContent = e.label;
      g.append(t);
      const ids = el('text', { x: e.lx, y: e.ly + 15, 'text-anchor': 'middle', class: 'sm-ids' });
      ids.textContent = e.ids.map(kurz).join(' · ');
      g.append(ids);
      if (onIdClick) {
        g.style.cursor = 'pointer';
        g.addEventListener('click', () => onIdClick(e.ids));
      }
      this.svg.append(g);
      this.edges[e.key] = g;
    }
    this.nodes = {};
    for (const [k, n] of Object.entries(NODES)) {
      const g = el('g', { class: `sm-node sm-${ROLLE[k]}` });
      g.append(el('rect', { x: n.x - 62, y: n.y - 44, width: 124, height: 88, rx: 44 }));
      const t = el('text', { x: n.x, y: n.y + 2, 'text-anchor': 'middle', class: 'sm-label' });
      t.textContent = n.label;
      const s = el('text', { x: n.x, y: n.y + 24, 'text-anchor': 'middle', class: 'sm-sub' });
      s.textContent = n.sub;
      g.append(t, s);
      this.svg.append(g);
      this.nodes[k] = g;
    }
    host.append(this.svg);
    this.mode = null;
  }

  /** Aktuellen Zustand setzen; ein Wechsel lässt den Übergang aufleuchten. */
  set(mode) {
    if (mode === this.mode) return;
    if (this.mode) this.flash(`${this.mode}>${mode}`);
    else this.flash('init');
    this.mode = mode;
    for (const [k, g] of Object.entries(this.nodes)) g.classList.toggle('on', k === mode);
  }

  flash(key) {
    const g = this.edges[key];
    if (!g) return;
    g.classList.remove('flash');
    void g.getBoundingClientRect();
    g.classList.add('flash');
    clearTimeout(g._t);
    g._t = setTimeout(() => g.classList.remove('flash'), 2200);
  }

  /** Selbstschleife bei Sollwertänderung ohne Zustandswechsel */
  pulseSelf(mode) {
    this.flash(`${mode}>${mode}`);
  }

  /** Für den Film: einzelne Übergänge nacheinander hervorheben */
  focus(key) {
    for (const [k, g] of Object.entries(this.edges)) g.classList.toggle('focus', k === key);
    this.svg.classList.toggle('focusing', !!key);
  }
}

function el(name, attrs) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
