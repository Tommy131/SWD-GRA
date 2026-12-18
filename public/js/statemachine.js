// Zustandsautomat AUS / BEREIT / AKTIV als SVG – hebt den aktuellen Zustand
// und den zuletzt genommenen Übergang hervor.

const NS = 'http://www.w3.org/2000/svg';

const NODES = {
  AUS: { x: 110, y: 150, label: 'AUS', sub: 'Speicher leer' },
  BEREIT: { x: 400, y: 150, label: 'BEREIT', sub: 'eingeschaltet / Pause' },
  AKTIV: { x: 690, y: 150, label: 'AKTIV', sub: 'regelt auf Sollwert' },
};

// Übergänge: Pfad, Beschriftung, Anforderungen
const EDGES = [
  { key: 'init', d: 'M 110 34 L 110 88', label: 'Start', lx: 150, ly: 52, ids: ['GRA-LL-01'] },
  { key: 'AUS>BEREIT', d: 'M 172 128 C 230 92, 280 92, 338 128', label: 'Schalter', lx: 255, ly: 86, ids: ['GRA-LL-02'] },
  { key: 'BEREIT>AUS', d: 'M 338 172 C 280 208, 230 208, 172 172', label: 'Schalter · Sollwert löschen', lx: 255, ly: 226, ids: ['GRA-LL-02', 'GRA-LL-03'] },
  { key: 'BEREIT>AKTIV', d: 'M 462 128 C 520 92, 570 92, 628 128', label: 'Plus/Minus (Speicher leer) · Resume — mit Freigabe', lx: 545, ly: 72, ids: ['GRA-LL-04', 'GRA-LL-06', 'GRA-LL-08'] },
  { key: 'AKTIV>BEREIT', d: 'M 628 172 C 570 208, 520 208, 462 172', label: 'Schalter (Pause) · Bremse/Kupplung · Bereich verlassen', lx: 545, ly: 232, ids: ['GRA-LL-02', 'GRA-LL-09', 'GRA-LL-10'] },
  { key: 'BEREIT>BEREIT', d: 'M 372 210 C 340 290, 460 290, 428 210', label: 'Plus/Minus ±1 km/h · Resume ohne Freigabe', lx: 400, ly: 300, ids: ['GRA-LL-05', 'GRA-LL-06'] },
  { key: 'AKTIV>AKTIV', d: 'M 662 210 C 630 290, 750 290, 718 210', label: 'Plus/Minus ±1 km/h · a_soll regeln', lx: 690, ly: 300, ids: ['GRA-LL-05', 'GRA-LL-11'] },
];

export class StateMachineView {
  constructor(host, { onIdClick } = {}) {
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('viewBox', '0 0 800 320');
    this.svg.setAttribute('class', 'sm');
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'Zustandsautomat der GRA');
    this.svg.innerHTML = `<defs>
      <marker id="sm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>`;
    this.edges = {};
    for (const e of EDGES) {
      const g = el('g', { class: 'sm-edge', 'data-key': e.key });
      g.append(el('path', { d: e.d, 'marker-end': 'url(#sm-arrow)' }));
      const t = el('text', { x: e.lx, y: e.ly, 'text-anchor': 'middle' });
      t.textContent = e.label;
      g.append(t);
      const ids = el('text', { x: e.lx, y: e.ly + 15, 'text-anchor': 'middle', class: 'sm-ids' });
      ids.textContent = e.ids.map((i) => i.replace('GRA-', '')).join(' · ');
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
      const g = el('g', { class: `sm-node sm-${k}` });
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

  /** Selbstschleifen bei Sollwertänderung ohne Zustandswechsel */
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

export const SM_EDGES = EDGES;
