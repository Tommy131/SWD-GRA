// Zustandsautomat OFF / STANDBY / ACTIVE als SVG – hebt den aktuellen Zustand
// und den zuletzt genommenen Übergang hervor.

let nr = 0;
const NS = 'http://www.w3.org/2000/svg';

const NODES = {
  OFF: { x: 110, y: 150, label: 'OFF', sub: 'deaktiviert' },
  STANDBY: { x: 400, y: 150, label: 'STANDBY', sub: 'eingeschaltet' },
  ACTIVE: { x: 690, y: 150, label: 'ACTIVE', sub: 'regelt auf v_soll' },
};

// Übergänge: Pfad, Beschriftung, Anforderungen
const EDGES = [
  { key: 'init', d: 'M 26 66 L 66 104', label: 'Start', lx: 34, ly: 40, ids: ['HLRR-006'] },
  { key: 'OFF>STANDBY', d: 'M 172 128 C 230 92, 280 92, 338 128', label: 'ON/OFF', lx: 255, ly: 76, ids: ['HLFR-001'] },
  { key: 'STANDBY>OFF', d: 'M 338 172 C 280 208, 230 208, 172 172', label: 'ON/OFF', lx: 255, ly: 222, ids: ['HLFR-001'] },
  { key: 'STANDBY>ACTIVE', d: 'M 462 128 C 520 92, 570 92, 628 128', label: 'v_soll± · Pause/Resume', lx: 545, ly: 76, ids: ['HLFR-002', 'HLFR-003'] },
  { key: 'ACTIVE>STANDBY', d: 'M 628 172 C 570 208, 520 208, 462 172', label: 'Pause/Resume · Bremse · Kupplung', lx: 530, ly: 222, ids: ['HLFR-004', 'HLFR-005', 'HLFR-006'] },
  { key: 'ACTIVE>OFF', d: 'M 690 104 C 690 6, 110 6, 110 104', label: 'ON/OFF · Signalausfall · interner Fehler', lx: 400, ly: -4, ids: ['HLFR-001', 'HLRR-002', 'HLRR-005'] },
  { key: 'ACTIVE>ACTIVE', d: 'M 662 196 C 630 280, 750 280, 718 196', label: 'v_soll± um 5 km/h · a_soll', lx: 690, ly: 282, ids: ['HLFR-007', 'HLFR-008', 'HLFR-009'] },
];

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
      ids.textContent = e.ids.join(' · ');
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
