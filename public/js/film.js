// Präsentation / Film: Kapitelfolge aus Titelkarten, erklärenden Einblendungen und
// den Szenarien. Alles hängt nur an der übergebenen Zeit – dadurch lässt sich der Film
// Bild für Bild aufnehmen (tools/record-video.mjs).
import { SCENARIOS, FILM, MODE, SM_NODES } from './variante.js';
import { StateMachineView } from './statemachine.js';
import { $, esc, ridHtml, store, Fade, TYPES, REPO_URL, GITHUB_SVG } from './ui.js';
import { Feuerwerk } from './feuerwerk.js';
import qrcode from '../vendor/qrcode/qrcode.mjs';

const ECU_STEPS = [
  ['fsg', 'Funktions-Steuergerät', 'Es berechnet die GRA-Funktion: Es empfängt Daten von Lenkrad, Bremse und Getriebe und sendet Ergebnisse an Motor und Anzeige.'],
  ['lenkrad', 'Lenkrad', FILM.steuergeraete.lenkrad],
  ['bremse', 'Bremse', FILM.steuergeraete.bremse],
  ['getriebe', 'Getriebe', 'Liefert den Zustand des Kupplungspedals – entscheidend für ein Fahrzeug mit Schaltgetriebe.'],
  ['motor', 'Motor', FILM.steuergeraete.motor],
  ['anzeige', 'Anzeige', FILM.steuergeraete.anzeige],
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
    const fw = $('#feuerwerk');
    this.feuerwerk = fw ? new Feuerwerk(fw) : { start() {}, stop() {} };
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
    const arten = Object.keys(TYPES);
    const count = (type) => req.requirements.filter((r) => r.type === type).length;
    const ch = [];

    ch.push({
      title: 'Titel',
      est: 7,
      enter: () => {
        this.ambient('orbit');
        // Variante darf Titelkarte, Aufgabe und Schluss selbst festlegen (FILM.titelKarte, FILM.aufgabe, FILM.schluss)
        const t = FILM.titelKarte ?? { kicker: 'Praktikum Softwaredesign · Anforderungs-Review', titel: 'Geschwindigkeitsregelanlage', text: 'Bedienung und Funktionssteuerung für ein Fahrzeug mit Schaltgetriebe' };
        this.showCard(`<div class="inner"><div class="kicker">${esc(t.kicker)}</div>
          <h1>${esc(t.titel)}</h1>
          <p>${esc(t.text)}</p>
          <div class="meta">${esc(store.config.gruppe || 'WiSe 2026/27')}</div></div>`);
      },
      beats: [[5.6, () => this.card.hide()]],
      dur: 7,
    });

    const aufgabe = FILM.aufgabe ?? {
      links: ['Bedienung über <b>vier Drucktaster</b> am Lenkrad', 'Aktivierungszustand und <b>Sollgeschwindigkeit</b> im Tacho',
        'Die GRA muss <b>betriebssicher</b> sein', 'Ausgelegt für ein <b>Schaltfahrzeug</b> – Kupplung!'],
      rechtsTitel: 'Anforderungen sollen …',
      rechts: ['vollständig', 'überschneidungsfrei', 'konfliktfrei', 'eindeutig identifiziert sein'],
    };
    const nAufgabe = aufgabe.links.length + (aufgabe.rechts.length ? aufgabe.rechts.length + 1 : 0);
    ch.push({
      title: aufgabe.titel ?? 'Aufgabe',
      est: 15,
      enter: () => {
        this.ambient('aussen');
        // Texte stammen aus der Variante (feste Zeichenketten mit <b>), nicht aus Eingaben
        this.showPanel(`<h2>${esc(aufgabe.titel ?? 'Die Aufgabe')}</h2><div class="task">
          <ul>${aufgabe.links.map((x) => `<li class="reveal">${x}</li>`).join('')}</ul>
          ${aufgabe.rechts.length ? `<div><p class="reveal" style="margin:0 0 10px"><b>${esc(aufgabe.rechtsTitel)}</b></p>
          <ul>${aufgabe.rechts.map((x) => `<li class="reveal">${x}</li>`).join('')}</ul></div>` : ''}</div>`);
      },
      beats: (FILM.aufgabe ? Array.from({ length: nAufgabe }, (_, i) => 0.6 + i * (12 / nAufgabe)) : [0.6, 2, 3.4, 4.8, 6.6, 7.6, 8.6, 9.6, 10.6])
        .map((t, i) => [t, () => this.reveal(i)]).concat([[13.8, () => this.panel.hide()]]),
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
        this.showPanel(`<h2>${req.requirements.length} Anforderungen: ${FILM.aufbau}</h2>
          <div class="lv-reihe">${Object.entries(TYPES).map(([type, [name, desc]]) =>
            `<div class="lv ${type} reveal"><div class="n">${count(type)}</div><div class="t">${name}</div><div class="d">${type} · ${desc}</div></div>`).join('')}</div>
          <div class="chain">
            ${FILM.kette.map((id) => `<div class="box reveal">${box(id)}</div>`).join('<div class="arrow reveal">→</div>')}
          </div>
          <p class="muted chain-note">${FILM.ketteText}</p>`);
      },
      beats: [
        ...arten.map((_, i) => [0.6 + i, () => this.reveal(i)]),
        // Kette: Kasten, dann jeweils Pfeil und Kasten
        ...FILM.kette.map((_, i) => [7 + i * 2.3, () => { if (i) this.reveal(arten.length + 2 * i - 1); this.reveal(arten.length + 2 * i); }]),
        [18.6, () => this.panel.hide()],
      ],
      dur: 20,
    });

    ch.push({
      title: 'Zustandsautomat',
      est: 3 + FILM.schritte.length * 4 + 1.5,
      enter: () => {
        this.ambient('fahrer');
        this.showPanel(`<h2>Drei Zustände: ${Object.keys(SM_NODES).join(' · ')}</h2><div id="film-sm"></div>`);
        this.sm = new StateMachineView($('#film-sm'));
        this.sm.set(Object.values(MODE)[0]);
        this.caption('Zustandsautomat', FILM.zustaende);
      },
      beats: FILM.schritte.map(([k, t, x], i) => [2.5 + i * 4, () => {
        this.sm.focus(k);
        const to = k.split('>')[1];
        if (to) this.sm.set(to);
        this.caption(t, x);
      }]).concat([[2.5 + FILM.schritte.length * 4, () => { this.panel.hide(); this.caption(null); }]]),
      dur: 3 + FILM.schritte.length * 4 + 1.5,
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
        this.caption('Abdeckung', `${n} von ${ids.length} Anforderungen werden in den ${SCENARIOS.length} Szenarien ausgelöst. ${FILM.abdeckung}`);
      },
      beats: Array.from({ length: req.requirements.length }, (_, i) => [1 + i * 0.18, () => {
        const id = this.covIds?.[i];
        if (id && this.coverage.has(id)) this.panelEl.querySelector(`.rid[data-id="${id}"]`)?.classList.add('in');
      }]).concat([[11, () => { this.panel.hide(); this.caption(null); }]]),
      dur: 12,
    });

    const punkte = store.config.offenePunkte ?? [];
    const fest = store.req.notes[FILM.festlegungen] ?? [];
    const param = req.parameters.filter((p) => p.key !== 'ACTIVATE_ALLOWED');
    const liste = (xs) => `<ul>${xs.map((p) => `<li class="reveal">${esc(p)}</li>`).join('')}</ul>`;
    const diskDur = 5 + (punkte.length + fest.length) * 2.4;
    ch.push({
      title: FILM.diskussion,
      est: diskDur,
      enter: () => {
        this.ambient('aussen');
        this.showPanel(`<h2>Zur Diskussion</h2>
          ${param.length ? `<div class="param-row">${param.map((p) => `<span><code>${esc(p.key)}</code> ${esc(p.value)}</span>`).join('')}</div>` : ''}
          <div class="questions">${fest.length ? `<h3>Festlegungen</h3>${liste(fest)}` : ''}<h3>${FILM.punkte}</h3>${liste(punkte)}</div>`);
      },
      beats: [...fest, ...punkte].map((_, i) => [0.8 + i * 2.2, () => this.reveal(i)]).concat([[diskDur - 1, () => this.panel.hide()]]),
      dur: diskDur,
    });

    const schluss = FILM.schluss ?? {
      kapitel: 'Jetzt Sie: Review',
      titel: 'Ihr Review ist gefragt',
      text: 'Probieren Sie die GRA im Simulator selbst aus und kommentieren Sie jede Anforderung: <b>vollständig? überschneidungsfrei? konfliktfrei?</b>',
    };
    const qrSvg = (text, stufe = 'M') => {
      const qr = qrcode(0, stufe);
      qr.addData(text);
      qr.make();
      return qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
    };
    // Zeitplan des Schlusses (Sekunden ab Kapitelbeginn)
    const NACHT = 9; // Übergang zum Sternenhimmel beginnt, Motorgeräusch blendet aus
    const STILL = NACHT + 6; // Szene ganz verdeckt: Fahrt anhalten, Feuerwerk beginnt
    ch.push({
      title: schluss.kapitel,
      est: STILL + 4,
      ausklang: true,
      enter: () => {
        this.ambient('orbit');
      },
      beats: [
        [2.4, () => {
          const url = (store.config.publicUrl || location.origin + location.pathname).replace(/#.*$/, '');
          const kurz = (u) => esc(u.replace(/^https?:\/\//, '').replace(/\/$/, ''));
          // Fehlerkorrektur H beim Repository-Code: Das GitHub-Zeichen in der Mitte verdeckt einen Teil
          this.showPanel(`<div class="invite ausklang-karte"><div><h2>${esc(schluss.titel)}</h2><p>${schluss.text}</p></div>
            <div class="qr-reihe">
              <figure class="qr-karte"><div class="qr">${qrSvg(url)}</div><figcaption>Zur Website<br><span>${kurz(url)}</span></figcaption></figure>
              <figure class="qr-karte"><div class="qr">${qrSvg(REPO_URL, 'H')}<span class="qr-logo">${GITHUB_SVG}</span></div><figcaption>Quellcode auf GitHub<br><span>${kurz(REPO_URL)}</span></figcaption></figure>
            </div></div>`);
        }],
        [NACHT, () => $('#stage-view')?.classList.add('nacht-an')],
        [STILL, () => {
          this.szeneAus = true;
          this.feuerwerk.start();
        }],
      ],
      dur: STILL + 4,
      tonAus: [NACHT, STILL],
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
  /** Läuft die Szene (Fahrzeug, Kamera, Ton)? Im Schlusskapitel auch nach dem Ende, bis der Sternenhimmel sie verdeckt. */
  get szeneLaeuft() {
    return !this.szeneAus && (this.playing || (this.done && this.ausklang));
  }

  /** Lautstärkefaktor 0…1: Im Schlusskapitel blendet das Motorgeräusch langsam aus */
  get tonPegel() {
    const c = this.chapters[this.index];
    if (!this.ausklang || !c?.tonAus) return 1;
    const [von, bis] = c.tonAus;
    return Math.max(0, Math.min(1, 1 - (this.t - von) / (bis - von)));
  }

  setAusklang(an) {
    this.ausklang = an;
    this.szeneAus = false;
    const v = $('#stage-view');
    v?.classList.toggle('ausklang', an);
    if (!an) {
      v?.classList.remove('nacht-an');
      this.feuerwerk?.stop();
    }
  }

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
    // Nach dem Ende ein Kapitel gewählt: wieder abspielen, sonst bleiben Szene und Einblendungen stehen
    if (this.done) {
      this.done = false;
      this.playing = true;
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
    this.setAusklang(!!c.ausklang);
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
