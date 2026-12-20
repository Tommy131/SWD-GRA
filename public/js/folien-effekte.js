// Übergänge zwischen Folien und automatischer Aufbau des Inhalts (Web Animations API).
import { $$ } from './ui.js';

const DAUER = 750;
const WEICH = 'cubic-bezier(0.22, 1, 0.36, 1)';
const reduziert = matchMedia('(prefers-reduced-motion: reduce)');
const FOLGE = ['tempo', 'wuerfel', 'zoom', 'schieben', 'wenden'];

/** Bewegung alt → neu. r = 1 vorwärts, −1 rückwärts; b = Breite in px */
const UEBERGAENGE = {
  blende: () => [[{ opacity: 1 }, { opacity: 0 }], [{ opacity: 0 }, { opacity: 1 }]],
  schieben: (r) => [
    [{ transform: 'none', filter: 'brightness(1)' }, { transform: `translateX(${-35 * r}%) scale(0.9)`, filter: 'brightness(0.25)' }],
    [{ transform: `translateX(${100 * r}%)` }, { transform: 'none' }],
  ],
  zoom: (r) => [
    [{ transform: 'scale(1)', opacity: 1, filter: 'blur(0)' }, { transform: `scale(${r > 0 ? 1.7 : 0.6})`, opacity: 0, filter: 'blur(10px)' }],
    [{ transform: `scale(${r > 0 ? 0.55 : 1.6})`, opacity: 0, filter: 'blur(10px)' }, { transform: 'scale(1)', opacity: 1, filter: 'blur(0)' }],
  ],
  wuerfel: (r, b) => {
    const seite = (g) => `translateZ(${-b / 2}px) rotateY(${g}deg) translateZ(${b / 2}px)`;
    return [
      [{ transform: seite(0), filter: 'brightness(1)' }, { transform: seite(-90 * r), filter: 'brightness(0.3)' }],
      [{ transform: seite(90 * r), filter: 'brightness(0.3)' }, { transform: seite(0), filter: 'brightness(1)' }],
    ];
  },
  wenden: (r) => [
    // Sichtbarkeit wechselt genau in der Hochkant-Stellung, sonst scheint die Rückseite durch
    [{ transform: 'rotateY(0)', opacity: 1 }, { transform: `rotateY(${-90 * r}deg)`, opacity: 1, offset: 0.5 }, { transform: `rotateY(${-90 * r}deg)`, opacity: 0, offset: 0.5 }, { transform: `rotateY(${-180 * r}deg)`, opacity: 0 }],
    [{ transform: `rotateY(${180 * r}deg)`, opacity: 0 }, { transform: `rotateY(${90 * r}deg)`, opacity: 0, offset: 0.5 }, { transform: `rotateY(${90 * r}deg)`, opacity: 1, offset: 0.5 }, { transform: 'rotateY(0)', opacity: 1 }],
  ],
  tempo: (r) => [
    [{ transform: 'none', opacity: 1, filter: 'blur(0)' }, { transform: `translateX(${-45 * r}%) skewX(${9 * r}deg)`, opacity: 0, filter: 'blur(14px)' }],
    [{ transform: `translateX(${60 * r}%) skewX(${-12 * r}deg)`, opacity: 0, filter: 'blur(14px)' }, { transform: 'none', opacity: 1, filter: 'blur(0)' }],
  ],
};

/** Lichtstreifen wie vorbeiziehende Scheinwerfer */
function streifen(host, r) {
  const box = document.createElement('div');
  box.className = 'f-streifen';
  for (let i = 0; i < 16; i++) {
    const s = document.createElement('i');
    s.style.cssText = `top:${Math.random() * 100}%;width:${18 + Math.random() * 40}%;height:${1 + Math.random() * 4}px;--f:${['var(--accent)', '#fff', 'var(--err)'][i % 3]}`;
    box.append(s);
    s.animate([{ transform: `translateX(${r > 0 ? 600 : -300}%)` }, { transform: `translateX(${r > 0 ? -300 : 600}%)` }],
      { duration: 420 + Math.random() * 330, delay: Math.random() * 130, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' });
  }
  host.append(box);
  return box;
}

/**
 * Von der alten zur neuen Ebene wechseln; beide liegen übereinander in host.
 * @returns Funktion, die den Übergang sofort beendet (schnelles Weiterblättern)
 */
export function uebergang(host, alt, neu, art, richtung, nr) {
  const name = art === 'auto' ? FOLGE[nr % FOLGE.length] : art;
  const bild = UEBERGAENGE[reduziert.matches ? 'keiner' : name];
  if (!bild) {
    alt.remove();
    return () => {};
  }
  const [weg, rein] = bild(richtung, host.clientWidth);
  neu.style.zIndex = name === 'schieben' ? 2 : '';
  const opt = { duration: DAUER, easing: name === 'wuerfel' || name === 'wenden' ? 'cubic-bezier(0.65, 0, 0.35, 1)' : WEICH, fill: 'both' };
  const a = [alt.animate(weg, opt), neu.animate(rein, opt)];
  const extra = name === 'tempo' ? streifen(host, richtung) : null;
  let fertig = false;
  const ende = () => {
    if (fertig) return;
    fertig = true;
    a.forEach((x) => x.cancel());
    alt.remove();
    neu.style.zIndex = '';
    extra?.remove();
  };
  a[1].finished.then(ende, () => {});
  return ende;
}

/** Inhalt ohne weiteren Klick erscheinen lassen, nacheinander oder gemeinsam; Zahlen zählen hoch, der Zustandsautomat zeichnet sich */
export function aufbau(el, gemeinsam = false, start = 350) {
  if (reduziert.matches) return;
  const rein = (x, delay, von = { opacity: 0, transform: 'translateY(22px)', filter: 'blur(6px)' }, duration = 520) =>
    x.animate([von, {}], { duration, delay, easing: WEICH, fill: 'backwards' });
  for (const x of $$('.f-kopf, h2', el)) rein(x, start - 150, { opacity: 0, transform: 'translateX(-40px)', filter: 'blur(8px)' });

  const teile = $$('.f-rumpf :is(p, h3, li, tr, .f-reqs > div, .f-arten > .lv, .f-szen > button, .covgrid > .rid, .f-bild)', el);
  const schritt = gemeinsam ? 0 : Math.min(130, 1300 / Math.max(1, teile.length));
  teile.forEach((x, i) => {
    const t = start + 100 + i * schritt;
    if (x.matches('.f-bild')) rein(x, t, { opacity: 0, transform: 'scale(0.85)', filter: 'blur(10px)' }, 800);
    else if (x.matches('.lv, .covgrid > .rid')) rein(x, t, { opacity: 0, transform: 'scale(0.6)' });
    else rein(x, t);
    const n = x.matches('.lv') && x.querySelector('.n');
    if (n) zaehle(n, t);
  });

  $$('.uc-akteur, .uc-fall', el).forEach((g, i) => rein(g, start + i * 70, { opacity: 0 }, 400));
  $$('.uc-linie, .uc-bez, .uc-art', el).forEach((g, i) => rein(g, start + 850 + i * 45, { opacity: 0 }, 300));
  $$('.sm-node', el).forEach((g, i) => rein(g, start + i * 220, { opacity: 0 }, 400));
  $$('.sm-edge', el).forEach((g, i) => {
    const t = start + 350 + i * 190;
    const p = g.querySelector('path');
    const l = p.getTotalLength();
    // Pfeilspitze erst zeigen, wenn die Linie angekommen ist
    const marke = p.getAttribute('marker-end');
    p.removeAttribute('marker-end');
    const a = p.animate([{ strokeDasharray: l, strokeDashoffset: l, stroke: 'var(--accent)' }, { strokeDasharray: l, strokeDashoffset: 0 }], { duration: 480, delay: t, easing: 'ease-in-out', fill: 'backwards' });
    a.finished.then(() => p.setAttribute('marker-end', marke), () => p.setAttribute('marker-end', marke));
    for (const x of g.querySelectorAll('text')) rein(x, t + 250, { opacity: 0 }, 350);
  });
}

function zaehle(el, delay) {
  const ziel = +el.textContent;
  const t0 = performance.now() + delay;
  const schritt = (t) => {
    if (!el.isConnected) return;
    const k = Math.max(0, Math.min(1, (t - t0) / 700));
    el.textContent = Math.round(ziel * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(schritt);
  };
  requestAnimationFrame(schritt);
}
