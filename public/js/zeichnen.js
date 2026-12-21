// Zeigen und Zeichnen auf der großen Folie: Laserpointer, Textmarker, Stift, Radierer, Rückgängig, Alles löschen.
// Die Striche liegen in Folienkoordinaten (1280 × 720) und bleiben je Folie erhalten, solange die Seite offen ist.
// Bedienung: Klick links/rechts blättert (siehe Folien), langer Druck in der Mitte oder Rechtsklick öffnet das Menü.
const B = 1280;
const H = 720;
const NS = 'http://www.w3.org/2000/svg';

export const WERKZEUGE = {
  laser: { name: 'Laserpointer', zeichen: '🔴' },
  marker: { name: 'Textmarker', zeichen: '🖍️', breite: 26, deckkraft: 0.38 },
  stift: { name: 'Stift', zeichen: '✏️', breite: 4, deckkraft: 1 },
  radierer: { name: 'Radierer', zeichen: '🧽' },
};
const FARBEN = {
  marker: ['#ffe14d', '#7dff8a', '#ff9de2'],
  stift: ['#e5383b', '#1f6fe5', '#111111'],
};

export class Zeichnen {
  /**
   * @param buehne  Behälter der großen Folie (.f-buehne)
   * @param host    #folie-host, dessen Fläche die Folie einnimmt
   * @param ctx     { seite(): Index der gezeigten Folie, erlaubt(): Werkzeuge erlaubt (nicht beim Bearbeiten) }
   */
  constructor(buehne, host, ctx) {
    this.buehne = buehne;
    this.host = host;
    this.ctx = ctx;
    this.werkzeug = null;
    this.farbe = { marker: FARBEN.marker[0], stift: FARBEN.stift[0] };
    this.striche = new Map(); // Folie → [{ werkzeug, farbe, punkte }]
    this.verlauf = new Map(); // Folie → Schritte zum Rückgängigmachen
    this.spur = []; // Laser: [{ x, y, t }]

    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('class', 'z-ebene');
    this.svg.setAttribute('viewBox', `0 0 ${B} ${H}`);
    this.svg.innerHTML = '<g class="z-striche"></g><g class="z-laser"><path class="z-spur"/><circle class="z-punkt" r="9"/></g>';
    this.gruppe = this.svg.querySelector('.z-striche');
    this.laserSpur = this.svg.querySelector('.z-spur');
    this.laserPunkt = this.svg.querySelector('.z-punkt');
    buehne.append(this.svg);

    this.menue = document.createElement('div');
    this.menue.className = 'z-menue';
    this.menue.hidden = true;
    this.menue.setAttribute('role', 'menu');
    buehne.append(this.menue);

    this.leiste = document.createElement('div');
    this.leiste.className = 'z-leiste';
    this.leiste.hidden = true;
    buehne.append(this.leiste);

    new ResizeObserver(() => this.lage()).observe(host);
    this.lage();
    this.bindZeichnen();
    this.bindMenue();
  }

  /** Zeichenfläche genau über die skalierte Folie legen (wie skaliere() in folie.js) */
  lage() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const s = Math.min(w / B, h / H);
    Object.assign(this.svg.style, {
      left: `${this.host.offsetLeft + (w - B * s) / 2}px`,
      top: `${this.host.offsetTop + (h - H * s) / 2}px`,
      width: `${B * s}px`,
      height: `${H * s}px`,
    });
  }

  /** Bildschirmpunkt → Folienkoordinaten */
  punkt(e) {
    const r = this.svg.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * B, ((e.clientY - r.top) / r.height) * H];
  }

  get liste() {
    const i = this.ctx.seite();
    if (!this.striche.has(i)) this.striche.set(i, []);
    return this.striche.get(i);
  }

  get schritte() {
    const i = this.ctx.seite();
    if (!this.verlauf.has(i)) this.verlauf.set(i, []);
    return this.verlauf.get(i);
  }

  // ---------------------------------------------------------------------------------
  // Werkzeug wählen
  setWerkzeug(w) {
    this.werkzeug = w;
    this.svg.classList.toggle('an', !!w);
    this.svg.dataset.werkzeug = w ?? '';
    this.laserPunkt.style.display = 'none';
    this.spur = [];
    this.laserSpur.setAttribute('d', '');
    this.schliesseMenue();
    this.zeigeLeiste();
  }

  zeigeLeiste() {
    if (!this.werkzeug) {
      this.leiste.hidden = true;
      return;
    }
    const knopf = (w) => `<button type="button" data-w="${w}" class="${this.werkzeug === w ? 'on' : ''}" title="${WERKZEUGE[w].name}">${WERKZEUGE[w].zeichen}</button>`;
    const farben = FARBEN[this.werkzeug]
      ? FARBEN[this.werkzeug].map((f) => `<button type="button" class="z-farbe ${this.farbe[this.werkzeug] === f ? 'on' : ''}" data-farbe="${f}" style="--f:${f}" title="Farbe"></button>`).join('')
      : '';
    this.leiste.innerHTML = `${Object.keys(WERKZEUGE).map(knopf).join('')}<span class="z-trenner"></span>${farben}${farben ? '<span class="z-trenner"></span>' : ''}
      <button type="button" data-a="undo" title="Rückgängig (Strg+Z)">↶</button>
      <button type="button" data-a="leeren" title="Alles löschen">🗑</button>
      <button type="button" data-a="aus" title="Werkzeug beenden (Esc)">✕</button>`;
    this.leiste.hidden = false;
  }

  oeffneMenue(x, y) {
    if (!this.ctx.erlaubt()) return;
    const r = this.buehne.getBoundingClientRect();
    const farbe = (w) => FARBEN[w].map((f) => `<button type="button" class="z-farbe ${this.farbe[w] === f ? 'on' : ''}" data-w="${w}" data-farbe="${f}" style="--f:${f}" title="Farbe"></button>`).join('');
    this.menue.innerHTML = `
      <button type="button" role="menuitem" data-w="laser" class="${this.werkzeug === 'laser' ? 'on' : ''}"><span>${WERKZEUGE.laser.zeichen}</span>Laserpointer</button>
      <div class="z-zeile"><button type="button" role="menuitem" data-w="marker" class="${this.werkzeug === 'marker' ? 'on' : ''}"><span>${WERKZEUGE.marker.zeichen}</span>Textmarker</button>${farbe('marker')}</div>
      <div class="z-zeile"><button type="button" role="menuitem" data-w="stift" class="${this.werkzeug === 'stift' ? 'on' : ''}"><span>${WERKZEUGE.stift.zeichen}</span>Stift</button>${farbe('stift')}</div>
      <button type="button" role="menuitem" data-w="radierer" class="${this.werkzeug === 'radierer' ? 'on' : ''}"><span>${WERKZEUGE.radierer.zeichen}</span>Radierer</button>
      <hr>
      <button type="button" role="menuitem" data-a="undo" ${this.schritte.length ? '' : 'disabled'}><span>↶</span>Rückgängig</button>
      <button type="button" role="menuitem" data-a="leeren" ${this.liste.length ? '' : 'disabled'}><span>🗑</span>Alles löschen</button>
      ${this.werkzeug ? '<button type="button" role="menuitem" data-a="aus"><span>✋</span>Werkzeug beenden</button>' : ''}`;
    this.menue.hidden = false;
    // Im sichtbaren Bereich halten
    const mw = this.menue.offsetWidth;
    const mh = this.menue.offsetHeight;
    this.menue.style.left = `${Math.max(8, Math.min(x - r.left, r.width - mw - 8))}px`;
    this.menue.style.top = `${Math.max(8, Math.min(y - r.top, r.height - mh - 8))}px`;
    this.menue.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  }

  schliesseMenue() {
    this.menue.hidden = true;
  }

  get menueOffen() {
    return !this.menue.hidden;
  }

  /** Klick in Menü oder Leiste auswerten */
  aktion(btn) {
    if (btn.dataset.farbe) {
      const w = btn.dataset.w ?? this.werkzeug;
      this.farbe[w] = btn.dataset.farbe;
      return this.setWerkzeug(w);
    }
    if (btn.dataset.w) return this.setWerkzeug(btn.dataset.w);
    if (btn.dataset.a === 'undo') this.rueckgaengig();
    if (btn.dataset.a === 'leeren') this.leeren();
    if (btn.dataset.a === 'aus') this.setWerkzeug(null);
    this.schliesseMenue();
  }

  bindMenue() {
    for (const box of [this.menue, this.leiste]) {
      box.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn && !btn.disabled) this.aktion(btn);
        e.stopPropagation();
      });
      box.addEventListener('pointerdown', (e) => e.stopPropagation());
      box.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    document.addEventListener('pointerdown', (e) => {
      if (this.menueOffen && !this.menue.contains(e.target)) this.schliesseMenue();
    }, true);
  }

  // ---------------------------------------------------------------------------------
  // Zeichnen
  bindZeichnen() {
    let strich = null;
    let pfad = null;
    this.svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.oeffneMenue(e.clientX, e.clientY);
    });
    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.werkzeug || e.button === 2) return;
      e.preventDefault();
      this.svg.setPointerCapture(e.pointerId);
      const p = this.punkt(e);
      if (this.werkzeug === 'radierer') {
        this.radiere(p);
        strich = { radierer: true };
        return;
      }
      if (this.werkzeug === 'laser') return;
      strich = { werkzeug: this.werkzeug, farbe: this.farbe[this.werkzeug], punkte: [p] };
      pfad = this.pfad(strich);
      this.gruppe.append(pfad);
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (!this.werkzeug) return;
      const p = this.punkt(e);
      if (this.werkzeug === 'laser') return this.laser(p);
      if (!strich) return;
      if (strich.radierer) return this.radiere(p);
      const [lx, ly] = strich.punkte.at(-1);
      if (Math.hypot(p[0] - lx, p[1] - ly) < 1.5) return;
      strich.punkte.push(p);
      pfad.setAttribute('d', this.d(strich.punkte));
    });
    const ende = () => {
      if (strich && !strich.radierer && strich.punkte.length) {
        if (strich.punkte.length === 1) strich.punkte.push([strich.punkte[0][0] + 0.1, strich.punkte[0][1]]); // Punkt
        pfad.setAttribute('d', this.d(strich.punkte));
        this.liste.push(strich);
        this.schritte.push({ art: 'neu', strich });
      }
      strich = null;
      pfad = null;
    };
    this.svg.addEventListener('pointerup', ende);
    this.svg.addEventListener('pointercancel', ende);
    this.svg.addEventListener('pointerleave', () => {
      if (this.werkzeug === 'laser') this.laserPunkt.style.display = 'none';
    });
  }

  d(punkte) {
    return punkte.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  }

  pfad(s) {
    const w = WERKZEUGE[s.werkzeug];
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', `z-strich z-${s.werkzeug}`);
    p.setAttribute('d', this.d(s.punkte));
    p.setAttribute('stroke', s.farbe);
    p.setAttribute('stroke-width', w.breite);
    p.setAttribute('stroke-opacity', w.deckkraft);
    s.el = p;
    return p;
  }

  /** Ganze Striche entfernen, die der Radierer berührt */
  radiere([x, y]) {
    const liste = this.liste;
    for (let i = liste.length - 1; i >= 0; i--) {
      const s = liste[i];
      const r = WERKZEUGE[s.werkzeug].breite / 2 + 14;
      if (s.punkte.some(([px, py]) => Math.hypot(px - x, py - y) < r)) {
        liste.splice(i, 1);
        s.el?.remove();
        this.schritte.push({ art: 'weg', strich: s, i });
      }
    }
  }

  rueckgaengig() {
    const schritt = this.schritte.pop();
    if (!schritt) return;
    const liste = this.liste;
    if (schritt.art === 'neu') {
      liste.splice(liste.indexOf(schritt.strich), 1);
      schritt.strich.el?.remove();
    } else if (schritt.art === 'weg') {
      liste.splice(schritt.i, 0, schritt.strich);
    } else if (schritt.art === 'leer') {
      liste.push(...schritt.striche);
    }
    this.zeichneAlle();
  }

  leeren() {
    const liste = this.liste;
    if (!liste.length) return;
    this.schritte.push({ art: 'leer', striche: liste.splice(0) });
    this.zeichneAlle();
  }

  /** Striche der aktuellen Folie zeigen (nach dem Blättern) */
  zeichneAlle() {
    this.gruppe.replaceChildren(...this.liste.map((s) => this.pfad(s)));
  }

  /** Laserpunkt mit kurz nachleuchtender Spur */
  laser(p) {
    const jetzt = performance.now();
    this.spur.push({ x: p[0], y: p[1], t: jetzt });
    this.laserPunkt.style.display = 'inline';
    this.laserPunkt.setAttribute('cx', p[0]);
    this.laserPunkt.setAttribute('cy', p[1]);
    if (!this.laserLaeuft) {
      this.laserLaeuft = true;
      const bild = () => {
        const t = performance.now();
        this.spur = this.spur.filter((q) => t - q.t < 350);
        this.laserSpur.setAttribute('d', this.spur.length > 1 ? this.d(this.spur.map((q) => [q.x, q.y])) : '');
        if (this.spur.length && this.werkzeug === 'laser') requestAnimationFrame(bild);
        else {
          this.laserLaeuft = false;
          this.laserSpur.setAttribute('d', '');
        }
      };
      requestAnimationFrame(bild);
    }
  }

  /** Tasten: Esc beendet Werkzeug/Menü, Strg+Z macht rückgängig. @returns true, wenn verarbeitet */
  taste(e) {
    if (e.code === 'Escape' && (this.menueOffen || this.werkzeug)) {
      if (this.menueOffen) this.schliesseMenue();
      else this.setWerkzeug(null);
      return true;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && this.schritte.length) {
      e.preventDefault();
      this.rueckgaengig();
      return true;
    }
    return false;
  }
}
