// Präsentation / Film: Kapitelfolge aus Titelkarten, erklärenden Einblendungen und
// den Szenarien. Alles hängt nur an der übergebenen Zeit – dadurch lässt sich der Film
// Bild für Bild aufnehmen (tools/record-video.mjs).
import { SCENARIOS } from './scenarios.js';
import { StateMachineView } from './statemachine.js';
import { $, esc, ridHtml, store, Fade, TYPES } from './ui.js';
import qrcode from '../vendor/qrcode/qrcode.mjs';

const ECU_STEPS = [
  ['fsg', 'Funktions-Steuergerät', 'Es berechnet die GRA-Funktion: Es empfängt Daten von Lenkrad, Bremse und Getriebe und sendet Ergebnisse an Motor und Anzeige.'],
  ['lenkrad', 'Lenkrad', 'Vier Drucktaster: ON/OFF, v_soll+, v_soll− und Pause/Resume.'],
  ['bremse', 'Bremse', 'Liefert den Zustand des Bremspedals und die aktuelle Geschwindigkeit v_ist.'],
  ['getriebe', 'Getriebe', 'Liefert den Zustand des Kupplungspedals – entscheidend für ein Fahrzeug mit Schaltgetriebe.'],
  ['motor', 'Motor', 'Empfängt die Beschleunigungsanforderung a_soll und das Signal „Funktion aktiv“.'],
  ['anzeige', 'Anzeige', 'Empfängt den Funktionsstatus (ON/OFF und ACTIVE/STANDBY) und die Sollgeschwindigkeit v_soll für das Tachoinstrument.'],
];

const SM_STEPS = [
  ['init', 'Start', 'Nach dem Fahrzeugstart ist die GRA deaktiviert (OFF).'],
  ['OFF>STANDBY', 'Einschalten', 'ON/OFF schaltet von OFF nach STANDBY. In OFF bleiben alle anderen Taster wirkungslos.'],
  ['STANDBY>ACTIVE', 'Aktivieren', 'v_soll+, v_soll− oder Pause/Resume starten die Regelung mit der aktuellen Geschwindigkeit, wenn ACTIVATE_ALLOWED erfüllt ist.'],
  ['ACTIVE>ACTIVE', 'Regeln und anpassen', 'In ACTIVE fordert die GRA Beschleunigung an, solange v_ist unter v_soll liegt. v_soll+ und v_soll− ändern das Ziel um je 5 km/h.'],
  ['ACTIVE>STANDBY', 'Pausieren', 'Pause/Resume, Bremse oder Auskuppeln führen zurück nach STANDBY.'],
  ['STANDBY>OFF', 'Ausschalten', 'ON/OFF schaltet aus STANDBY nach OFF …'],
  ['ACTIVE>OFF', 'Direkt nach OFF', '… und ebenso direkt aus ACTIVE. Auch ein Signalausfall oder ein interner Fehler deaktiviert die GRA.'],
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
    const count = (type) => req.requirements.filter((r) => r.type === type).length;
    const ch = [];

    ch.push({
      title: 'Titel',
      est: 7,
      enter: () => {
        this.ambient('orbit');
        this.showCard(`<div class="inner"><div class="kicker">Praktikum Softwaredesign · Anforderungs-Review</div>
          <h1>Geschwindigkeitsregelanlage</h1>
          <p>Bedienung und Funktionssteuerung für ein Fahrzeug mit Schaltgetriebe</p>
          <div class="meta">${esc(store.config.gruppe || 'WiSe 2026/27')}</div></div>`);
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
      title: 'Aufbau der Anforderungen',
      est: 20,
      enter: () => {
        this.ambient('aussen');
        this.caption(null);
        const box = (id) => `${ridHtml(id)}<br>${esc(store.byId.get(id).text)}`;
        this.showPanel(`<h2>${req.requirements.length} Anforderungen: System-Level und High-Level</h2>
          <div class="lv5">${Object.entries(TYPES).map(([type, [name, desc]]) =>
            `<div class="lv ${type} reveal"><div class="n">${count(type)}</div><div class="t">${name}</div><div class="d">${type} · ${desc}</div></div>`).join('')}</div>
          <div class="chain">
            <div class="box reveal">${box('SLR-003')}</div><div class="arrow reveal">→</div>
            <div class="box reveal">${box('HLFR-006')}</div><div class="arrow reveal">→</div>
            <div class="box reveal">${box('HLIR-007')}</div>
          </div>
          <p class="muted chain-note">Beispiel Kupplung: vom Schaltgetriebe bis zum Signal. Die Verknüpfung ist eine Zuordnung dieser Präsentation.</p>`);
      },
      beats: [[0.6, () => this.reveal(0)], [1.6, () => this.reveal(1)], [2.6, () => this.reveal(2)], [3.6, () => this.reveal(3)], [4.6, () => this.reveal(4)],
        [7, () => this.reveal(5)],
        [9, () => { this.reveal(6); this.reveal(7); }], [11.5, () => { this.reveal(8); this.reveal(9); }],
        [18.6, () => this.panel.hide()]],
      dur: 20,
    });

    ch.push({
      title: 'Zustandsautomat',
      est: 3 + SM_STEPS.length * 4 + 1.5,
      enter: () => {
        this.ambient('fahrer');
        this.showPanel('<h2>Drei Zustände: OFF · STANDBY · ACTIVE</h2><div id="film-sm"></div>');
        this.sm = new StateMachineView($('#film-sm'));
        this.sm.set('OFF');
        this.caption('Zustandsautomat', 'Die funktionalen Anforderungen beschreiben die Übergänge zwischen drei Zuständen.');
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
        this.showPanel(`<h2>Abdeckung durch die Szenarien</h2><div class="covgrid">${ids.map((id) => ridHtml(id)).join('')}</div>`);
        this.covIds = ids;
        // Abdeckung aus der echten Logik (alle Szenarien durchgerechnet), unabhängig davon,
        // ob live Kapitel übersprungen wurden.
        for (const set of store.scenarioIds.values()) set.forEach((id) => this.coverage.add(id));
        const n = ids.filter((id) => this.coverage.has(id)).length;
        this.caption('Abdeckung', `${n} von ${ids.length} Anforderungen werden in den ${SCENARIOS.length} Szenarien ausgelöst. Die Zeiten (HLPR) und die MTBF (HLRR-001) lassen sich so nicht nachweisen, dafür braucht es Messung und Analyse.`);
      },
      beats: Array.from({ length: req.requirements.length }, (_, i) => [1 + i * 0.18, () => {
        const id = this.covIds?.[i];
        if (id && this.coverage.has(id)) this.panelEl.querySelector(`.rid[data-id="${id}"]`)?.classList.add('in');
      }]).concat([[11, () => { this.panel.hide(); this.caption(null); }]]),
      dur: 12,
    });

    const punkte = store.config.offenePunkte ?? [];
    const diskDur = 5 + punkte.length * 2.4;
    ch.push({
      title: 'Parameter und offene Punkte',
      est: diskDur,
      enter: () => {
        this.ambient('aussen');
        this.showPanel(`<h2>Zur Diskussion</h2>
          <div class="param-row">${req.parameters.filter((p) => p.key !== 'ACTIVATE_ALLOWED').map((p) => `<span><code>${esc(p.key)}</code> ${esc(p.value)}</span>`).join('')}</div>
          <div class="questions"><h3>Beim Umsetzen aufgefallen</h3><ul>${punkte.map((p) => `<li class="reveal">${esc(p)}</li>`).join('')}</ul></div>`);
      },
      beats: punkte.map((_, i) => [0.8 + i * 2.2, () => this.reveal(i)]).concat([[diskDur - 1, () => this.panel.hide()]]),
      dur: diskDur,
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
