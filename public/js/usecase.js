// Use-Case-Diagramm der GRA als SVG. Die Anwendungsfälle sind aus den Anforderungen abgeleitet.
const AKTEURE = [
  { x: 70, y: 270, name: ['Fahrer'] },
  { x: 1110, y: 90, name: ['Bremsen-', 'Steuergerät'] },
  { x: 1110, y: 225, name: ['Getriebe-', 'Steuergerät'] },
  { x: 1110, y: 360, name: ['Motor-', 'Steuergerät'] },
  { x: 1110, y: 495, name: ['Tacho-', 'instrument'] },
];
const FAELLE = [
  { x: 385, y: 80, t: 'GRA ein- und ausschalten', id: 'HLFR-001' },
  { x: 385, y: 185, t: 'Regelung aktivieren', id: 'HLFR-002 · HLFR-003' },
  { x: 385, y: 290, t: 'Sollgeschwindigkeit ändern', id: 'HLFR-007 · HLFR-008' },
  { x: 385, y: 395, t: 'Regelung pausieren', id: 'HLFR-004 · 005 · 006' },
  { x: 385, y: 505, t: 'Zustand und v_soll ablesen', id: 'HLFR-010' },
  { x: 800, y: 130, t: 'ACTIVATE_ALLOWED prüfen', id: 'Appendix A' },
  { x: 800, y: 270, t: 'Geschwindigkeit halten', id: 'HLFR-009' },
  { x: 800, y: 405, t: 'Signalausfall behandeln', id: 'HLRR-004 · HLRR-005' },
];
const RX = 138;
const RY = 36;
// [Akteur, Fall] · Linien enden seitlich an der Ellipse, so kreuzen sie keine andere
const LINIEN = [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 5], [1, 6], [3, 6], [1, 7], [2, 7], [4, 4]];
const BEZIEHUNGEN = [[1, 5, '«include»'], [1, 6, '«include»'], [7, 6, '«extend»']];

function rand(f, zu) {
  const dx = zu.x - f.x;
  const dy = zu.y - f.y;
  const k = 1 / Math.hypot(dx / RX, dy / RY);
  return [f.x + dx * k, f.y + dy * k];
}

let nr = 0;
export function useCaseSvg() {
  const pfeil = `uc-pfeil-${++nr}`;
  const n = (v) => v.toFixed(1);
  const linien = LINIEN.map(([a, f]) => {
    const A = { x: AKTEURE[a].x + (a ? -42 : 34), y: AKTEURE[a].y };
    return `<path class="uc-linie" d="M${A.x} ${A.y} L${FAELLE[f].x + (a ? RX : -RX)} ${FAELLE[f].y}"/>`;
  });
  const bez = BEZIEHUNGEN.map(([v, b, t]) => {
    const [x1, y1] = rand(FAELLE[v], FAELLE[b]);
    const [x2, y2] = rand(FAELLE[b], FAELLE[v]);
    const senkrecht = x1 === x2;
    return `<path class="uc-bez" d="M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)}" marker-end="url(#${pfeil})"/>
      <text class="uc-art" x="${n((x1 + x2) / 2 + (senkrecht ? 46 : 0))}" y="${n((y1 + y2) / 2 + (senkrecht ? 5 : -10))}">${t}</text>`;
  });
  const akteure = AKTEURE.map(({ x, y, name }) => `<g class="uc-akteur"><circle cx="${x}" cy="${y - 34}" r="11"/>
    <path d="M${x} ${y - 23}v30m-19 -20h38m-19 20l-15 22m15 -22l15 22"/>
    ${name.map((z, i) => `<text x="${x}" y="${y + 47 + i * 17}">${z}</text>`).join('')}</g>`);
  const faelle = FAELLE.map(({ x, y, t, id }) => `<g class="uc-fall"><ellipse cx="${x}" cy="${y}" rx="${RX}" ry="${RY}"/>
    <text x="${x}" y="${y}">${t}</text><text class="uc-id" x="${x}" y="${y + 18}">${id}</text></g>`);
  return `<svg class="uc" viewBox="0 0 1180 585" role="img" aria-label="Use-Case-Diagramm der GRA">
    <defs><marker id="${pfeil}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="#8a98a8" stroke-width="1.6"/></marker></defs>
    <rect class="uc-system" x="205" y="8" width="775" height="565" rx="14"/><text class="uc-titel" x="960" y="36">Funktionssteuerung GRA</text>
    ${[...linien, ...bez, ...akteure, ...faelle].join('')}</svg>`;
}
