// Folienansicht: von Hand blättern, im Browser bearbeiten, Referentenansicht steuern.
// Änderungen liegen zuerst als Entwurf in diesem Browser; „Speichern“ stellt sie für alle bereit.
import { STATISCH } from './statisch.js';
import { $, $$, esc } from './ui.js';
import { holeFolien, ladeFolien, Gesperrt } from './folien-laden.js';
import { Zeichnen } from './zeichnen.js';
import { zeichneFolie, skaliere } from './folie.js';
import { uebergang, aufbau } from './folien-effekte.js';
import { LAYOUTS, INHALTE, VERHAELTNISSE, SCHRIFT, UEBERGANG, AUFBAU, neueFolie, pruefeFolien } from './folien-modell.js';
import { ENTWURF, TEXTE } from './variante.js';

export class Folien {
  /** @param ctx { review, onSzenario(id), onVorfuehrung() } */
  constructor(ctx) {
    this.ctx = ctx;
    this.liste = [];
    this.rev = 0;
    this.i = 0;
    this.offen = false; // ungespeicherte Änderungen
    this.bearbeiten = false;
    this.zurueck = []; // Stände für „Rückgängig“
    this.kanal = new BroadcastChannel('gra-folien');
    this.kanal.onmessage = ({ data }) => {
      if (data.typ === 'hallo') this.sende();
      if (data.typ === 'gehe') {
        this.stumm = true; // die Referentenansicht ist schon dort; eine Antwort würde sie beim schnellen Blättern zurückwerfen
        this.gehe(data.i);
        this.stumm = false;
      }
    };
    this.buildForm();
    this.bind();
    if (STATISCH) for (const id of ['#f-edit', '#f-notizen-btn', '#f-referent']) $(id).hidden = true; // nur ansehen
    this.zeichnen = new Zeichnen($('.f-buehne'), $('#folie-host'), { seite: () => this.i, erlaubt: () => !this.bearbeiten });
    new ResizeObserver(() => $$('#folie-host > .f-lage').forEach(skaliere)).observe($('#folie-host'));
    this.bereit = this.lade();
  }

  /** Nach der Anmeldung: Folien (erneut) vom Server holen */
  neuLaden() {
    this.bereit = this.lade();
    return this.bereit;
  }

  get folie() {
    return this.liste[this.i];
  }

  // ---------------------------------------------------------------------------------
  // Laden und Speichern
  async lade({ entwurf = true } = {}) {
    if (!entwurf) localStorage.removeItem(ENTWURF);
    let d;
    try {
      d = await ladeFolien();
    } catch (e) {
      if (!(e instanceof Gesperrt)) throw e;
      this.liste = [];
      return; // erst nach der Anmeldung (neuLaden)
    }
    this.rev = d.rev;
    this.liste = d.liste;
    this.setOffen(d.entwurf);
    this.zurueck = [];
    if (d.entwurf) this.meldung('Ungespeicherter Entwurf aus diesem Browser geladen.');
    this.zeige();
  }

  /** Andere haben gespeichert: ohne eigenen Entwurf übernehmen, sonst nur hinweisen */
  extern(rev) {
    if (rev === this.rev || this.speichert) return;
    if (!this.offen) this.lade();
    else this.konflikt();
  }

  async anServer(method, body) {
    const r = await fetch('api/folien', { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.ctx.review.token}` }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error ?? `Fehler ${r.status}`), { status: r.status });
    return d;
  }

  async speichern() {
    this.speichert = true;
    const stand = JSON.stringify(this.liste);
    try {
      this.rev = (await this.anServer('PUT', { rev: this.rev, folien: this.liste })).rev;
      if (stand === JSON.stringify(this.liste)) {
        this.setOffen(false);
        localStorage.removeItem(ENTWURF);
      } else this.merke();
      this.meldung('Gespeichert. Alle sehen jetzt diese Fassung.', 'ok');
    } catch (e) {
      if (e.status === 409) this.konflikt();
      else this.meldung(e.status ? e.message : 'Server nicht erreichbar. Der Entwurf bleibt in diesem Browser erhalten.', 'err');
    } finally {
      this.speichert = false;
    }
  }

  konflikt() {
    this.meldung('Jemand anderes hat inzwischen gespeichert.', 'err', [
      ['Meine Fassung exportieren', () => this.exportieren()],
      ['Neue Fassung laden', () => confirm('Eigene Änderungen verwerfen und die gespeicherte Fassung laden?') && this.lade({ entwurf: false })],
      ['Mit meiner überschreiben', async () => {
        if (!confirm('Die Fassung der anderen Person wird durch Ihre ersetzt. Fortfahren?')) return;
        this.rev = (await holeFolien()).rev;
        this.speichern();
      }],
    ]);
  }

  setOffen(v) {
    this.offen = v;
    $('#f-speichern').disabled = !v;
    $('#f-verwerfen').disabled = !v;
    $('#f-stand').textContent = v ? 'Nicht gespeichert' : '';
  }

  merke() {
    this.setOffen(true);
    try {
      localStorage.setItem(ENTWURF, JSON.stringify({ rev: this.rev, folien: this.liste }));
    } catch {
      $('#f-stand').textContent = 'Nicht gespeichert – zu groß für den Entwurfsspeicher, bitte bald speichern';
    }
  }

  meldung(text, art = '', knoepfe = []) {
    const m = $('#f-meldung');
    m.className = `f-meldung ${art}`;
    m.innerHTML = `<span>${esc(text)}</span>`;
    for (const [name, fn] of knoepfe) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = name;
      b.onclick = fn;
      m.append(b);
    }
    m.hidden = false;
    clearTimeout(this.mt);
    if (!knoepfe.length) this.mt = setTimeout(() => (m.hidden = true), 6000);
  }

  // ---------------------------------------------------------------------------------
  // Anzeigen und Blättern
  /** Ansicht wird sichtbar */
  async oeffnen(nr) {
    await this.bereit;
    if (nr) this.i = Math.max(0, Math.min(this.liste.length - 1, nr - 1));
    this.zeige(1);
  }

  gehe(i) {
    const n = Math.max(0, Math.min(this.liste.length - 1, i));
    if (n === this.i) return;
    const richtung = Math.sign(n - this.i);
    this.i = n;
    this.zeige(richtung);
  }

  /** @param richtung  ±1 beim Blättern (mit Effekten), 0 nach Änderungen (ohne) */
  zeige(richtung = 0) {
    this.i = Math.max(0, Math.min(this.i, this.liste.length - 1));
    this.sende();
    if ($('#view-folien').hidden) return;
    history.replaceState(null, '', `#folien/${this.i + 1}`);
    this.zeichne(richtung);
    if (this.bearbeiten) {
      this.miniaturen();
      this.fuelleForm();
    }
  }

  /** Nur die große Folie und die Notizen neu zeichnen */
  zeichne(richtung = 0) {
    const host = $('#folie-host');
    this.beende?.(); // laufenden Übergang abschließen
    this.beende = null;
    const alt = host.lastElementChild;
    let lage = alt;
    if (!alt || richtung) {
      lage = document.createElement('div');
      lage.className = 'f-lage';
      host.append(lage);
    }
    const { el, passt } = zeichneFolie(lage, this.folie, this.i + 1, this.liste.length);
    if (richtung) {
      if (alt) this.beende = uebergang(host, alt, lage, this.folie.uebergang, richtung, this.i);
      if (this.folie.aufbau !== 'aus') aufbau(el, this.folie.aufbau === 'gemeinsam');
    }
    $('#f-fortschritt').style.transform = `scaleX(${(this.i + 1) / this.liste.length})`;
    $('#f-voll').hidden = passt;
    $('#f-nr').textContent = `${this.i + 1} / ${this.liste.length}`;
    $('#f-prev').disabled = this.i === 0;
    $('#f-next').disabled = this.i === this.liste.length - 1;
    $('#f-notiz').textContent = this.folie.notizen || 'Keine Notizen zu dieser Folie.';
    this.zeichnen?.lage();
    this.zeichnen?.zeichneAlle();
  }

  miniaturen() {
    const box = $('#f-mini');
    box.innerHTML = this.liste.map((f, i) => `<li class="${i === this.i ? 'on' : ''}" draggable="true" data-i="${i}" title="${esc(f.titel)}"><span>${i + 1}</span><div class="mini" inert></div></li>`).join('');
    $$('.mini', box).forEach((host, i) => zeichneFolie(host, this.liste[i], i + 1, this.liste.length));
    box.children[this.i]?.scrollIntoView({ block: 'nearest' });
  }

  sende() {
    if (this.stumm) return;
    this.kanal.postMessage({ typ: 'stand', i: this.i, liste: this.liste });
  }

  taste(e) {
    if (!this.bearbeiten && this.zeichnen?.taste(e)) return;
    if (STATISCH && ['KeyE', 'KeyN', 'KeyP'].includes(e.code)) return;
    if (e.code === 'KeyE') return this.setBearbeiten(!this.bearbeiten);
    if (e.code === 'KeyN') return this.notizen();
    if (e.code === 'KeyP') return this.referent();
    const knopf = e.target.closest?.('button, a');
    const ziel = {
      ArrowRight: this.i + 1, ArrowDown: this.i + 1, PageDown: this.i + 1, Space: knopf ? null : this.i + 1,
      ArrowLeft: this.i - 1, ArrowUp: this.i - 1, PageUp: this.i - 1, Home: 0, End: this.liste.length - 1,
    }[e.code];
    if (ziel == null) return;
    e.preventDefault();
    this.gehe(ziel);
  }

  notizen() {
    const n = $('#f-notiz');
    n.hidden = !n.hidden;
  }

  referent() {
    window.open(`referent.html#${this.i + 1}`, 'gra-referent', 'width=1100,height=760');
  }

  // ---------------------------------------------------------------------------------
  // Bearbeiten
  setBearbeiten(an) {
    if (an && !this.ctx.review.admin) return this.ctx.review.login(() => this.setBearbeiten(true));
    this.bearbeiten = an;
    if (an) this.zeichnen?.setWerkzeug(null);
    $('#view-folien').classList.toggle('edit', an);
    $('#f-edit').textContent = an ? 'Fertig' : '✎ Bearbeiten';
    this.zeige();
  }

  buildForm() {
    $('#f-beispiel').textContent = TEXTE.beispielIds.split(' ')[0];
    const opt = (o) => Object.entries(o).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    $('#f-layout').innerHTML = opt(LAYOUTS);
    $('#f-inhalt').innerHTML = opt(INHALTE);
    $('#f-verhaeltnis').innerHTML = opt(VERHAELTNISSE);
    $('#f-schrift').innerHTML = opt(SCHRIFT);
    $('#f-uebergang').innerHTML = opt(UEBERGANG);
    $('#f-aufbau').innerHTML = opt(AUFBAU);
  }

  fuelleForm() {
    for (const el of $$('#f-form [name]')) if (el !== document.activeElement || el.dataset.id !== this.folie.id) {
      el.value = this.folie[el.name];
      el.dataset.id = this.folie.id;
    }
    this.felder();
  }

  /** Nur die Felder zeigen, die das gewählte Layout benutzt */
  felder() {
    const { layout, inhalt, bild } = this.folie;
    const mitInhalt = ['zwei', 'zweiR', 'gross'].includes(layout);
    $('#f-feld-inhalt').hidden = !mitInhalt;
    $('#f-feld-autoren').hidden = layout !== 'titel';
    $('#f-feld-verhaeltnis').hidden = !['zwei', 'zweiR'].includes(layout);
    $('#f-feld-text2').hidden = !mitInhalt || !['text', 'ids'].includes(inhalt);
    $('#f-text2-name').textContent = inhalt === 'ids' ? `IDs der Anforderungen, z. B. ${TEXTE.beispielIds}` : 'Zweiter Textblock';
    $('#f-feld-bild').hidden = !mitInhalt || inhalt !== 'bild';
    $('#f-bild-weg').hidden = !bild;
  }

  /** Stand für „Rückgängig“ sichern, dann ändern */
  aendere(fn) {
    this.zurueck.push({ liste: structuredClone(this.liste), i: this.i });
    if (this.zurueck.length > 30) this.zurueck.shift();
    $('#f-undo').disabled = false;
    fn();
    this.merke();
    this.zeige();
  }

  verschiebe(von, nach) {
    if (nach < 0 || nach >= this.liste.length || von === nach) return;
    this.aendere(() => {
      this.liste.splice(nach, 0, ...this.liste.splice(von, 1));
      this.i = nach;
    });
  }

  async bildWaehlen(datei) {
    try {
      const bmp = await createImageBitmap(datei);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/webp', 0.9);
      this.aendere(() => (this.folie.bild = url));
    } catch {
      this.meldung('Dieses Bild kann der Browser nicht lesen. Bitte PNG, JPEG oder WebP verwenden.', 'err');
    }
  }

  exportieren() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`${JSON.stringify({ folien: this.liste }, null, 2)}\n`], { type: 'application/json' }));
    a.download = 'folien.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async importieren(datei) {
    try {
      const neu = pruefeFolien(JSON.parse(await datei.text()).folien);
      this.aendere(() => {
        this.liste = neu;
        this.i = 0;
      });
      this.meldung(`${neu.length} Folien importiert, noch nicht gespeichert.`);
    } catch (e) {
      this.meldung(`Import nicht möglich: ${e.message}`, 'err');
    }
  }

  bind() {
    const klick = (id, fn) => $(id).addEventListener('click', fn);
    klick('#f-prev', () => this.gehe(this.i - 1));
    klick('#f-next', () => this.gehe(this.i + 1));
    klick('#f-edit', () => this.setBearbeiten(!this.bearbeiten));
    klick('#f-notizen-btn', () => this.notizen());
    klick('#f-referent', () => this.referent());
    klick('#f-speichern', () => this.speichern());
    klick('#f-verwerfen', () => confirm('Alle nicht gespeicherten Änderungen verwerfen?') && this.lade({ entwurf: false }));
    klick('#f-export', () => this.exportieren());
    klick('#f-import', () => $('#f-import-datei').click());
    klick('#f-standard', async () => {
      if (!confirm('Die gespeicherten Folien für alle durch die mitgelieferte Fassung ersetzen?')) return;
      try {
        await this.anServer('DELETE', { rev: this.rev });
        await this.lade({ entwurf: false });
        this.meldung('Mitgelieferte Fassung wiederhergestellt.', 'ok');
      } catch (e) {
        if (e.status === 409) this.konflikt();
        else this.meldung(e.message, 'err');
      }
    });
    klick('#f-undo', () => {
      const alt = this.zurueck.pop();
      if (!alt) return;
      this.liste = alt.liste;
      this.i = alt.i;
      $('#f-undo').disabled = !this.zurueck.length;
      this.merke();
      this.zeige();
    });
    klick('#f-neu', () => this.aendere(() => this.liste.splice(++this.i, 0, neueFolie())));
    klick('#f-kopie', () => this.aendere(() => this.liste.splice(this.i + 1, 0, { ...this.folie, id: crypto.randomUUID() }) && this.i++));
    klick('#f-weg', () => (this.liste.length > 1 ? this.aendere(() => this.liste.splice(this.i, 1)) : this.meldung('Die letzte Folie kann nicht gelöscht werden.')));
    klick('#f-hoch', () => this.verschiebe(this.i, this.i - 1));
    klick('#f-runter', () => this.verschiebe(this.i, this.i + 1));
    klick('#f-vorschau', () => this.zeichne(1));
    klick('#f-alle', () => {
      const { uebergang: u, aufbau: a } = this.folie;
      this.aendere(() => this.liste.forEach((f) => Object.assign(f, { uebergang: u, aufbau: a })));
      this.meldung('Übergang und Aufbau gelten jetzt für alle Folien.');
    });
    klick('#f-bild-btn', () => $('#f-bild-datei').click());
    klick('#f-bild-weg', () => this.aendere(() => (this.folie.bild = '')));
    for (const [id, fn] of [['#f-bild-datei', (d) => this.bildWaehlen(d)], ['#f-import-datei', (d) => this.importieren(d)]]) {
      $(id).addEventListener('change', (e) => {
        if (e.target.files[0]) fn(e.target.files[0]);
        e.target.value = '';
      });
    }

    // Formular: Vorschau bei jeder Eingabe; je Feld ein Schritt für „Rückgängig“
    $('#f-form').addEventListener('submit', (e) => e.preventDefault());
    $('#f-form').addEventListener('focusin', () => (this.neuerSchritt = true));
    $('#f-form').addEventListener('input', (e) => {
      const { name, value } = e.target;
      if (!name) return;
      if (this.neuerSchritt || e.target.tagName === 'SELECT') {
        this.zurueck.push({ liste: structuredClone(this.liste), i: this.i });
        $('#f-undo').disabled = false;
        this.neuerSchritt = false;
      }
      this.folie[name] = value;
      this.merke();
      this.felder();
      this.zeichne(['uebergang', 'aufbau'].includes(name) ? 1 : 0); // neue Effekte gleich vorführen
      const mini = $('#f-mini').children[this.i]?.querySelector('.mini');
      if (mini) zeichneFolie(mini, this.folie, this.i + 1, this.liste.length);
      this.sende();
    });

    const box = $('#f-mini');
    box.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) this.gehe(+li.dataset.i);
    });
    let gezogen = null;
    box.addEventListener('dragstart', (e) => (gezogen = +e.target.closest('li').dataset.i));
    box.addEventListener('dragover', (e) => gezogen != null && e.preventDefault());
    box.addEventListener('drop', (e) => {
      e.preventDefault();
      const li = e.target.closest('li');
      if (li && gezogen != null) this.verschiebe(gezogen, +li.dataset.i);
      gezogen = null;
    });

    // Klick: linkes Drittel zurück, rechtes Drittel weiter; langer Druck in der Mitte oder Rechtsklick öffnet die Zeichenwerkzeuge
    const host = $('#folie-host');
    const zone = (e) => {
      const r = host.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      return x < 1 / 3 ? 'links' : x > 2 / 3 ? 'rechts' : 'mitte';
    };
    let druck = null;
    let langGedrueckt = false;
    const loesen = () => {
      clearTimeout(druck?.t);
      druck = null;
    };
    host.addEventListener('pointerdown', (e) => {
      langGedrueckt = false;
      if (this.bearbeiten || e.button !== 0 || e.target.closest('a, button') || zone(e) !== 'mitte') return;
      druck = { x: e.clientX, y: e.clientY, t: setTimeout(() => {
        langGedrueckt = true;
        this.zeichnen.oeffneMenue(druck.x, druck.y);
        druck = null;
      }, 550) };
    });
    host.addEventListener('pointermove', (e) => {
      if (druck && Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 10) loesen();
      if (!this.bearbeiten) host.dataset.zone = zone(e);
    });
    host.addEventListener('pointerup', loesen);
    host.addEventListener('pointercancel', loesen);
    host.addEventListener('pointerleave', () => { loesen(); delete host.dataset.zone; });
    host.addEventListener('contextmenu', (e) => {
      if (this.bearbeiten) return;
      e.preventDefault();
      loesen();
      langGedrueckt = true;
      this.zeichnen.oeffneMenue(e.clientX, e.clientY);
    });
    host.addEventListener('click', (e) => {
      const s = e.target.closest('[data-szenario]');
      if (s) return this.ctx.onSzenario(s.dataset.szenario);
      if (e.target.closest('[data-vorfuehrung]')) return this.ctx.onVorfuehrung?.();
      if (langGedrueckt) return (langGedrueckt = false);
      if (this.bearbeiten || this.zeichnen.menueOffen || e.target.closest('a, button') || String(getSelection())) return;
      const z = zone(e);
      if (z === 'links') this.gehe(this.i - 1);
      if (z === 'rechts') this.gehe(this.i + 1);
    });
    // Strg+Z erreicht die allgemeine Tastensteuerung nicht (dort werden Tastenkombinationen ausgelassen)
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !$('#view-folien').hidden && !this.bearbeiten && !e.target.closest?.('input, textarea')) this.zeichnen.taste(e);
    });
    window.addEventListener('beforeunload', (e) => {
      if (this.offen && !localStorage.getItem(ENTWURF)) e.preventDefault();
    });
  }
}
