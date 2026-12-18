// Präsentation / Film: Kapitelfolge aus Titelkarten, erklärenden Einblendungen und
// den Szenarien. Alles hängt nur an der übergebenen Zeit – dadurch lässt sich der Film
// Bild für Bild aufnehmen (tools/record-video.mjs).
import { SCENARIOS } from './scenarios.js';
import { StateMachineView } from './statemachine.js';
import { $, esc, ridHtml, store, Fade } from './ui.js';
import qrcode from '../vendor/qrcode/qrcode.mjs';

const ECU_STEPS = [
  ['fsg', 'Funktions-Steuergerät', 'Es berechnet die GRA-Funktion: Es empfängt Daten von Lenkrad, Bremse und Getriebe und sendet Ergebnisse an Motor und Anzeige.'],
  ['lenkrad', 'Lenkrad', 'Vier Drucktaster: Schalter (Ein/Aus/Pause), Plus, Minus und Resume – jeweils ein boolesches Signal.'],
  ['bremse', 'Bremse', 'Liefert den Zustand des Bremspedals und die aktuelle Geschwindigkeit v_ist (uint16 in 1/256 km/h).'],
  ['getriebe', 'Getriebe', 'Liefert den Zustand des Kupplungspedals – entscheidend für ein Fahrzeug mit Schaltgetriebe.'],
  ['motor', 'Motor', 'Empfängt die Beschleunigungsanforderung a_soll (int8 in 1/16 m/s²) und „Funktion aktiv“.'],
  ['anzeige', 'Anzeige', 'Empfängt Funktionsstatus und Sollgeschwindigkeit v_soll für das Tachoinstrument.'],
];

const SM_STEPS = [
  ['init', 'Start', 'Nach dem Fahrzeugstart ist die GRA in AUS, der Speicher ist leer.'],
  ['AUS>BEREIT', 'Einschalten', 'Der Schalter versetzt die GRA in BEREIT. In AUS bleiben alle anderen Tasten wirkungslos.'],
  ['BEREIT>AKTIV', 'Aktivieren', 'Plus oder Minus übernimmt bei leerem Speicher den Istwert, Resume setzt mit dem gespeicherten Ziel fort – beides nur mit Freigabe.'],
  ['AKTIV>AKTIV', 'Regeln und anpassen', 'In AKTIV regelt die GRA über a_soll. Plus und Minus ändern das Ziel um je 1 km/h.'],
  ['AKTIV>BEREIT', 'Unterbrechen', 'Schalter (Pause), Bremse, Kupplung oder ein Wert außerhalb 30–200 km/h führen zurück nach BEREIT. Der Sollwert bleibt erhalten.'],
  ['BEREIT>BEREIT', 'Pausiert', 'In BEREIT ändern Plus und Minus einen vorhandenen Sollwert, ohne die Regelung zu starten.'],
  ['BEREIT>AUS', 'Ausschalten', 'Der Schalter in BEREIT schaltet aus und löscht den Sollwert.'],
];

export class Film {
  /**
   * @param ctx { sim, player, stage, onCaption(title,text|null), onQuiet(bool) }
   */
  constructor(ctx) {
    this.ctx = ctx;
    this.cardEl = $('#film-card');
    this.panelEl = $('#film-panel');
    this.chapterEl = $('#film-chapter');
    this.card = new Fade(this.cardEl, 0.6);
    this.panel = new Fade(this.panelEl, 0.5);
    this.coverage = new Set();
    this.chapters = this.buildChapters();
    this.index = -1;
    this.playing = false;
    this.done = false;
    this.elapsed = 0;
  }

  get total() {
    return this.chapters.reduce((s, c) => s + c.est, 0);
  }

  buildChapters() {
    const req = store.req;
    const count = (lv) => req.requirements.filter((r) => r.level === lv).length;
    const ch = [];

    ch.push({
      title: 'Titel',
      est: 7,
      enter: () => {
        this.ambient('orbit');
        this.showCard(`<div class="inner"><div class="kicker">Praktikum Softwaredesign · Anforderungs-Review</div>
          <h1>Geschwindigkeitsregelanlage</h1>
          <p>Bedienung und Funktionssteuerung für ein Fahrzeug mit Schaltgetriebe</p>
          <div class="meta">${esc(store.config.gruppe || 'WS 2025/26')}</div></div>`);
      },
      beats: [[5.6, () => this.card.hide()]],
      dur: 7,
    });

    ch.push({
      title: 'Aufgabe',
      est: 15,
      enter: () => {
        this.ambient('aussen');
        this.showPanel(`<h2>Die Aufgabe</h2><div class="task">
          <ul>
            <li class="reveal">Bedienung über <b>vier Drucktaster</b> am Lenkrad</li>
            <li class="reveal">Aktivierungszustand und <b>Sollgeschwindigkeit</b> im Tacho</li>
            <li class="reveal">Die GRA muss <b>betriebssicher</b> sein</li>
            <li class="reveal">Ausgelegt für ein <b>Schaltfahrzeug</b> – Kupplung!</li>
          </ul>
          <div><p class="reveal" style="margin:0 0 10px"><b>Anforderungen sollen …</b></p>
          <ul><li class="reveal">vollständig</li><li class="reveal">überschneidungsfrei</li><li class="reveal">konfliktfrei</li><li class="reveal">eindeutig identifiziert sein</li></ul></div></div>`);
      },
      beats: [0.6, 2, 3.4, 4.8, 6.6, 7.6, 8.6, 9.6, 10.6].map((t, i) => [t, () => this.reveal(i)]).concat([[13.8, () => this.panel.hide()]]),
      dur: 15,
    });

    ch.push({
      title: 'Systemarchitektur',
      est: 4 + ECU_STEPS.length * 4.2 + 1,
      enter: () => {
        this.ambient('system');
        this.caption('Systemarchitektur', 'Sechs Steuergeräte – die Linien zeigen, welche Signale fließen.');
      },
      beats: ECU_STEPS.map(([k, t, x], i) => [3.2 + i * 4.2, () => {
        this.ctx.stage.setHighlight(k);
        this.caption(t, x);
      }]).concat([[3.2 + ECU_STEPS.length * 4.2, () => this.ctx.stage.setHighlight(null)]]),
      dur: 4 + ECU_STEPS.length * 4.2 + 1,
    });

    ch.push({
      title: 'Drei Ebenen',
      est: 18,
      enter: () => {
        this.ambient('aussen');
        this.caption(null);
        const hl = store.byId.get('GRA-HL-06');
        const ll = ['GRA-LL-07', 'GRA-LL-09'].map((i) => store.byId.get(i));
        const sys = store.byId.get('GRA-SYS-03');
        this.showPanel(`<h2>Anforderungen in drei Ebenen</h2>
          <div class="lv3">
            <div class="lv HL reveal"><div class="n">${count('HL')}</div><div class="t">High Level</div><div class="d">Kundensicht: Was erwartet der Fahrer?</div></div>
            <div class="lv LL reveal"><div class="n">${count('LL')}</div><div class="t">Low Level</div><div class="d">Funktionen: Zustände, Tasten, Freigabe, Regelung</div></div>
            <div class="lv SYS reveal"><div class="n">${count('SYS')}</div><div class="t">System</div><div class="d">Technische Vorgaben: Signale, Datentypen, Wertebereiche</div></div>
          </div>
          <div class="chain">
            <div class="box reveal">${ridHtml(hl.id, { full: true })}<br>${esc(hl.text)}</div><div class="arrow reveal">→</div>
            <div class="box reveal">${ll.map((r) => ridHtml(r.id, { full: true })).join(' ')}<br>Pedal ⇒ Tasten ignorieren, Regelung unterbrechen</div><div class="arrow reveal">→</div>
            <div class="box reveal">${ridHtml(sys.id, { full: true })}<br>Brems- und Kupplungspedal unabhängig auswerten</div>
          </div>`);
      },
      beats: [[0.6, () => this.reveal(0)], [1.6, () => this.reveal(1)], [2.6, () => this.reveal(2)],
        [5, () => { this.reveal(3); this.caption('Rückverfolgbarkeit', 'Jede Anforderung verweist auf die Ebene darüber – vom Kundenwunsch bis zum Signal.'); }],
        [7, () => { this.reveal(4); this.reveal(5); }], [9.5, () => { this.reveal(6); this.reveal(7); }],
        [16.6, () => { this.panel.hide(); this.caption(null); }]],
      dur: 18,
    });

    ch.push({
      title: 'Zustandsautomat',
      est: 3 + SM_STEPS.length * 4 + 1.5,
      enter: () => {
        this.ambient('fahrer');
        this.showPanel('<h2>Drei Zustände: AUS · BEREIT · AKTIV</h2><div id="film-sm"></div>');
        this.sm = new StateMachineView($('#film-sm'));
        this.sm.set('AUS');
        this.caption('Zustandsautomat', 'Die Low-Level-Anforderungen beschreiben die Übergänge zwischen drei Zuständen.');
      },
      beats: SM_STEPS.map(([k, t, x], i) => [2.5 + i * 4, () => {
        this.sm.focus(k);
        const to = k.split('>')[1];
        if (to) this.sm.set(to);
        this.caption(t, x);
      }]).concat([[2.5 + SM_STEPS.length * 4, () => { this.panel.hide(); this.caption(null); }]]),
      dur: 3 + SM_STEPS.length * 4 + 1.5,
    });

    SCENARIOS.forEach((sc, i) => {
      ch.push({
        title: `Szenario ${i + 1}: ${sc.title}`,
        est: 3.2 + (sc.est ?? 26),
        scenario: sc,
        enter: () => {
          this.ctx.onQuiet(true);
          this.ctx.player.load(sc);
          this.ctx.player.paused = true;
          this.ctx.stage.setCamera(sc.cam ?? 'fahrer', { instant: true });
          this.caption(null);
          this.showCard(`<div class="inner"><div class="kicker">Szenario ${i + 1} von ${SCENARIOS.length}</div><h1>${esc(sc.title)}</h1><p>${esc(sc.kurz)}</p></div>`);
        },
        beats: [[2.6, () => this.card.hide()], [3.2, () => {
          this.ctx.onQuiet(false);
          this.ctx.player.paused = false;
        }]],
        until: () => this.ctx.player.done,
        leave: () => this.ctx.sim.coverageIds().forEach((id) => this.coverage.add(id)),
      });
    });

    ch.push({
      title: 'Abdeckung',
      est: 12,
      enter: () => {
        this.ambient('orbit');
        const ids = req.requirements.map((r) => r.id);
        this.showPanel(`<h2>Abdeckung durch die Szenarien</h2><div class="covgrid">${ids.map((id) => ridHtml(id, { full: true })).join('')}</div>`);
        this.covIds = ids;
        // Abdeckung aus der echten Logik (alle Szenarien durchgerechnet), unabhängig davon,
        // ob live Kapitel übersprungen wurden.
        for (const set of store.scenarioIds.values()) set.forEach((id) => this.coverage.add(id));
        const n = ids.filter((id) => this.coverage.has(id)).length;
        this.caption('Abdeckung', `${n} von ${ids.length} Anforderungen wurden in den sechs Szenarien sichtbar ausgelöst – direkt aus der laufenden Logik ermittelt.`);
      },
      beats: Array.from({ length: req.requirements.length }, (_, i) => [1 + i * 0.18, () => {
        const id = this.covIds?.[i];
        if (id && this.coverage.has(id)) this.panelEl.querySelector(`.rid[data-id="${id}"]`)?.classList.add('in');
      }]).concat([[11, () => { this.panel.hide(); this.caption(null); }]]),
      dur: 12,
    });

    ch.push({
      title: 'Festlegungen und offene Fragen',
      est: 16,
      enter: () => {
        this.ambient('aussen');
        const fest = store.req.notes['Festlegungen für diesen Entwurf'] ?? [];
        const fragen = store.req.notes['Offene Fragen für das Review'] ?? [];
        this.showPanel(`<h2>Zur Diskussion</h2><div class="questions">
          <h3>Festlegungen der Gruppe</h3>${fest.map((p) => `<p class="reveal">${esc(p)}</p>`).join('')}
          <h3>Offene Fragen</h3>${fragen.map((p) => `<p class="reveal">${esc(p)}</p>`).join('')}</div>`);
      },
      beats: Array.from({ length: 8 }, (_, i) => [0.5 + i * 1.6, () => this.reveal(i)]).concat([[15, () => this.panel.hide()]]),
      dur: 16,
    });

    ch.push({
      title: 'Jetzt Sie: Review',
      est: 14,
      enter: () => {
        this.ambient('orbit');
        const url = store.config.publicUrl || location.origin + location.pathname;
        const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(url);
        let qrHtml = '';
        if (!local) {
          const qr = qrcode(0, 'M');
          qr.addData(url.replace(/#.*$/, '') + '#simulator');
          qr.make();
          qrHtml = `<div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}</div>`;
        }
        this.showPanel(`<div class="invite" style="${local ? 'grid-template-columns:1fr' : ''}">${qrHtml}
          <div><h2>Ihr Review ist gefragt</h2>
          <p>Probieren Sie die GRA im Simulator selbst aus und kommentieren Sie jede Anforderung: <b>vollständig? überschneidungsfrei? konfliktfrei?</b></p>
          ${local ? '' : `<p class="url">${esc(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</p>`}</div></div>`);
      },
      beats: [],
      dur: 14,
    });
    return ch;
  }

  // ---------------------------------------------------------------------------------
  /** Hintergrundfahrt für erklärende Kapitel: 100 km/h, GRA aktiv */
  ambient(cam) {
    const { sim, player, stage } = this.ctx;
    this.ctx.onQuiet(true);
    player.scenario = null;
    if (!this.ambientOn) {
      sim.reset({ kmh: 100, gear: 5 });
      sim.setDriver(100);
      sim.primeDriver();
      sim.after(0.3, () => sim.press('switchFn'));
      sim.after(0.9, () => {
        sim.press('plus');
        sim.setDriver(null);
      });
      this.ambientOn = true;
    }
    stage.setHighlight(null);
    stage.setCamera(cam);
  }

  showCard(html) {
    this.cardEl.innerHTML = html;
    this.card.show();
  }

  showPanel(html) {
    this.panelEl.innerHTML = html;
    this.panel.show();
  }

  reveal(i) {
    this.panelEl.querySelectorAll('.reveal')[i]?.classList.add('in');
  }

  caption(title, text) {
    this.ctx.onCaption(title, text);
  }

  // ---------------------------------------------------------------------------------
  start(i = 0) {
    this.done = false;
    this.playing = true;
    this.go(i);
  }

  go(i) {
    const prev = this.chapters[this.index];
    if (prev?.leave && this.index !== i) prev.leave();
    if (i >= this.chapters.length) {
      this.done = true;
      this.playing = false;
      return;
    }
    this.index = Math.max(0, i);
    const c = this.chapters[this.index];
    this.t = 0;
    this.beatIndex = 0;
    this.card.hide();
    this.panel.hide();
    this.caption(null);
    this.ctx.stage.setHighlight(null);
    if (c.scenario) this.ambientOn = false;
    c.enter();
    this.chapterEl.innerHTML = `Kapitel ${this.index + 1} / ${this.chapters.length}<b>${esc(c.title)}</b>`;
    this.ctx.onChapter?.(this.index);
  }

  next() {
    this.go(this.index + 1);
  }
  prev() {
    this.go(Math.max(0, this.t < 2 ? this.index - 1 : this.index));
  }

  /** Einen Zeitschritt weiterrechnen (Simulation, Szenario, Einblendungen) */
  update(dt) {
    this.card.update(dt);
    this.panel.update(dt);
    if (!this.playing || this.done) return;
    const c = this.chapters[this.index];
    this.t += dt;
    this.elapsed += dt;
    while (this.beatIndex < c.beats.length && this.t >= c.beats[this.beatIndex][0]) {
      c.beats[this.beatIndex][1]();
      this.beatIndex++;
    }
    const finished = c.until ? c.until() && this.t > 4 : this.t >= c.dur;
    if (finished) this.next();
  }
}
