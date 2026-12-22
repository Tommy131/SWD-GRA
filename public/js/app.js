// Einstieg: lädt die Anforderungen, verbindet Simulation, 3D-Bühne, Film, Simulator,
// Anforderungsansicht und Live-Review.
import { Simulation, ScenarioPlayer, dryRun } from './sim.js';
import { Stage, CAMERAS } from './scene3d.js';
import { StateMachineView } from './statemachine.js';
import { Film } from './film.js';
import { Review } from './review.js';
import { RequirementsView } from './reqs.js';
import { Folien } from './folien.js';
import { Sound } from './sound.js';
import { SCENARIOS, BUTTONS, SIGNAL, SOURCES, MODE, TEXTE, CHECKS, ANZEIGE_SIGNALE, TYP_V_IST, TYP_A_SOLL, REITER as ALLE_REITER, DOKUMENT, KOMPONENTEN, GESCHUETZT } from './variante.js';
import { STATISCH } from './statisch.js';
import { $, $$, esc, fmt, ridHtml, store, DATEN, indexRequirements, initTooltips, Fade } from './ui.js';

const RECORD = new URLSearchParams(location.search).has('record');
const STAGE_VIEWS = new Set(['praesentation', 'simulator']);

const sim = new Simulation();
const player = new ScenarioPlayer(sim);
let stage = null;
const sound = RECORD ? null : new Sound(); // die Videoaufnahme bleibt ohne Ton
let film = null;
let folien = null;
let view = null;
let quiet = false;
let review = null;
/** Reiter nur für das angemeldete Präsentationsteam */
const GESCHUETZTE = new Set(STATISCH ? [] : GESCHUETZT ?? []);
// Ohne Server gibt es weder Anmeldung noch Live-Review
const REITER = STATISCH ? ALLE_REITER.filter(([r]) => r !== 'review' && !(GESCHUETZT ?? []).includes(r)) : ALLE_REITER;
const istTeam = () => !!review?.admin;
const erlaubt = (name) => REITER.some(([r]) => r === name) && (!GESCHUETZTE.has(name) || istTeam());
let simAngehalten = false; // Pause-Knopf im Simulator: Fahrzeug, Szenario und Logik stehen
let filmStarted = false;

// ---------------------------------------------------------------------------------------
async function main() {
  const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [req, apiCfg, localCfg] = await Promise.all([getJson(`${DATEN}/requirements.json`), STATISCH ? {} : getJson('api/config'), getJson(`${DATEN}/praesentation.json`)]);
  store.config = { ...localCfg, ...apiCfg, publicUrl: apiCfg.publicUrl || localCfg.publicUrl || '' };
  indexRequirements(req);
  beschrifte();

  // Welche Anforderungen löst welches Szenario aus? (aus der echten Logik berechnet)
  for (const sc of SCENARIOS) {
    const r = dryRun(sc);
    sc.est = r.duration;
    store.scenarioIds.set(sc.id, r.ids);
    for (const id of r.ids) {
      if (!store.scenariosFor.has(id)) store.scenariosFor.set(id, []);
      store.scenariosFor.get(id).push(sc.id);
    }
  }

  initTooltips();
  if (RECORD) document.body.classList.add('record');

  stage = new Stage($('#stage'), { record: RECORD });
  film = new Film({
    sim,
    player,
    stage,
    onCaption: setCaption,
    onQuiet: (q) => {
      quiet = q;
      if (q) clearTicker();
    },
    onChapter: (i) => ($('#film-chapters').value = i),
  });
  bindSim();
  buildFilmControls();
  buildSimulator();
  if (sound) buildSound();

  if (!RECORD) {
    let reqView = null;
    review = new Review({ onChange: () => reqView?.updateCounts(), onFolien: (rev) => folien?.extern(rev) });
    reqView = new RequirementsView({
      countFor: (id) => review.countFor(id),
      onPlayScenario: (id) => {
        location.hash = '#simulator';
        playScenario(SCENARIOS.find((s) => s.id === id));
      },
      onComment: (id) => {
        location.hash = '#review';
        review.prefill(id);
      },
    });
    reqView.updateCounts();
    if (!STATISCH) folien = new Folien({
      review,
      onSzenario: (id) => {
        location.hash = '#simulator';
        playScenario(SCENARIOS.find((s) => s.id === id));
      },
      // Letzte Folie: direkt in die automatische Vorführung, von Anfang an
      onVorfuehrung: () => {
        filmStarted = true;
        $('#film-start').hidden = true;
        film.start(0);
        $('#film-play').textContent = '⏸';
        location.hash = '#praesentation';
      },
    });
    $('#video-link').hidden = !store.config.video;
  }

  // Gespeichertes Token erst prüfen, dann entscheiden, welche Reiter sichtbar sind
  await review?.bereit;
  aktualisiereReiter();
  if (review) {
    review.onAdmin = async (an) => {
      aktualisiereReiter();
      if (an) await folien?.neuLaden();
      route();
    };
  }
  $('#btn-team')?.addEventListener('click', () => {
    if (istTeam()) {
      review.abmelden();
      if (GESCHUETZTE.has(view)) location.hash = `#${ersterReiter()}`;
    } else {
      review.login(() => (location.hash = `#${[...GESCHUETZTE][0]}`));
    }
  });

  window.addEventListener('hashchange', route);
  route();

  if (RECORD) {
    await stage.ready; // Aufnahme erst, wenn das Fahrzeugmodell geladen ist
    film.ambient('orbit');
    filmStarted = true;
    $('#film-start').hidden = true;
    film.start(0);
    window.__film = {
      step: (dt) => tick(dt),
      get done() { return film.done; },
      get elapsed() { return film.elapsed; },
      get chapter() { return film.chapters[film.index]?.title; },
      go: (i) => film.go(i),
      stage,
      sim,
      total: film.total,
    };
    tick(0);
  } else {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (STAGE_VIEWS.has(view) && !document.hidden) tick(dt);
      sound.update(!document.hidden && ((view === 'simulator' && !simAngehalten) || (view === 'praesentation' && film.szeneLaeuft)), sim, stage.cameraName, quiet && view === 'praesentation', view === 'praesentation' ? film.tonPegel : 1);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

/** Erster Reiter, den der Besucher sehen darf */
function ersterReiter() {
  return (REITER.find(([r]) => erlaubt(r)) ?? REITER[0])[0];
}

/** Geschützte Reiter nur für das Team zeigen, Anmeldeknopf beschriften */
function aktualisiereReiter() {
  for (const [name] of REITER) $(`.tabs [data-view="${name}"]`).hidden = !erlaubt(name);
  $('#brand').href = `#${ersterReiter()}`;
  const b = $('#btn-team');
  if (!b) return;
  b.hidden = !GESCHUETZTE.size;
  b.textContent = istTeam() ? '🔓' : '🔒';
  b.title = istTeam() ? 'Abmelden (Präsentationsteam)' : 'Anmelden (Präsentationsteam)';
  b.setAttribute('aria-label', b.title);
}

/** Feste Texte der Seite, die von der Variante abhängen */
function beschrifte() {
  const setze = (id, text) => ($(id).textContent = text);
  for (const [name, titel] of REITER) {
    const a = $(`.tabs [data-view="${name}"]`);
    a.firstChild.textContent = `${titel} `;
    a.hidden = false;
    a.parentElement.append(a); // Reihenfolge der Variante
  }
  $('#brand').href = `#${REITER[0][0]}`;
  $('#live').hidden = !REITER.some(([name]) => name === 'review');
  $('#komp-start').hidden = !KOMPONENTEN;
  setze('#start-untertitel', TEXTE.untertitel);
  setze('#req-titel', TEXTE.anforderungen);
  setze('#hud-mode', Object.values(MODE)[0]);
  setze('#hud-frei-name', TEXTE.freigabeKurz);
  setze('#signal-hinweis', TEXTE.signalHinweis);
  const ids = (xs) => xs.map((id) => ridHtml(id)).join(' ');
  $('#freigabe-titel').innerHTML = `${esc(TEXTE.freigabe)} ${ids(TEXTE.freigabeIds)}`;
  $('#stoerung-ids').innerHTML = ids(TEXTE.stoerungIds);
  $('#stoerungen').hidden = !Object.keys(SOURCES).length;
  for (const [k, name] of Object.entries(TEXTE.tasten)) $(`[data-btn="${k}"] small`).textContent = `${name} · ${BUTTONS.indexOf(k) + 1}`;
}

// ---------------------------------------------------------------------------------------
function route() {
  const [name, nr] = location.hash.slice(1).split('/');
  view = RECORD ? 'praesentation' : erlaubt(name) ? name : ersterReiter();
  // Nicht erlaubter oder unbekannter Reiter: Adresse an das Gezeigte anpassen, ohne neuen Verlaufseintrag
  if (!RECORD && name && name !== view) history.replaceState(null, '', `#${view}`);
  for (const a of $$('.tabs a')) a.classList.toggle('on', a.dataset.view === view);
  $('#stage-view').hidden = !STAGE_VIEWS.has(view);
  $('#stage-view').className = `stage-view ${view}${rundgang == null ? '' : ' rundgang'}`;
  document.body.dataset.view = view;
  $('#view-folien').hidden = view !== 'folien';
  if (view === 'folien') {
    if (film.playing) togglePlay(false);
    folien?.oeffnen(+nr);
  }
  $('#view-anforderungen').hidden = view !== 'anforderungen';
  $('#view-review').hidden = view !== 'review';
  $('#view-dokument').hidden = view !== 'dokument';
  if (view === 'dokument') zeigeDokument();

  if (view === 'simulator') {
    if (film.playing) togglePlay(false);
    if (!simStarted) KOMPONENTEN ? startRundgang() : startFree(80);
    setCaption(player.scenario && !player.done ? player.caption?.title : null, player.caption?.text);
  }
  if (view === 'praesentation') {
    if (!filmStarted) {
      film.ambientOn = false;
      film.ambient('orbit');
      setCaption(null);
    } else {
      // Zurück in die Präsentation: Kapitel neu aufsetzen
      simStarted = false;
      film.go(film.index);
    }
  }
  if (stage) stage.resize();
}

/** PDF im Betrachter des Browsers; kann er keine PDFs einbetten, erscheint der Link */
function zeigeDokument() {
  const host = $('#view-dokument');
  if (!host.firstChild) host.innerHTML = `<object data="${DOKUMENT}" type="application/pdf" aria-label="Anforderungsdokument"><p>Dieser Browser zeigt PDFs nicht direkt an. <a href="${DOKUMENT}" target="_blank">Anforderungsdokument öffnen</a></p></object>`;
}

/** Ein Zeitschritt für Bühne, Simulation, Film und Anzeigen */
function tick(dt) {
  if (view === 'praesentation') {
    if (!filmStarted || film.szeneLaeuft) {
      sim.update(dt);
      player.update();
    }
    film.update(film.playing ? dt : 0);
    if (filmStarted) updateFilmProgress();
  } else if (!simAngehalten) {
    if (!player.scenario || player.done) applyFreeInputs();
    sim.update(dt);
    player.update();
  }
  captionFade.update(dt);
  const laeuft = view === 'praesentation' ? film.szeneLaeuft || !filmStarted : !simAngehalten;
  stage.update(laeuft ? dt : 0, sim);
  stage.render();
  updateTicker();
  hudTimer -= dt;
  if (hudTimer <= 0 || RECORD) {
    hudTimer = 0.1;
    updateHud();
    if (view === 'simulator') updatePanel();
  }
}
let hudTimer = 0;

// ---------------------------------------------------------------------------------------
// Untertitel, Ticker, HUD
const captionFade = new Fade($('#caption'), 0.35);
function setCaption(title, text) {
  if (!title && !text) {
    captionFade.hide();
    return;
  }
  $('#caption-title').textContent = title ?? '';
  $('#caption-text').textContent = text ?? '';
  captionFade.show();
}

const ticker = [];
function clearTicker() {
  ticker.length = 0;
  $('#ticker').innerHTML = '';
}
function addTicker(ev) {
  if (quiet) return;
  const li = document.createElement('li');
  li.className = ev.kind;
  li.innerHTML = `${esc(ev.text)}<div class="ids">${ev.ids.map((i) => ridHtml(i)).join('')}</div>`;
  $('#ticker').prepend(li);
  ticker.unshift({ t: sim.t, li });
  while (ticker.length > 3) ticker.pop().li.remove();
}
function updateTicker() {
  for (let i = ticker.length - 1; i >= 0; i--) {
    const age = sim.t - ticker[i].t;
    if (age > 7 || age < 0) {
      ticker[i].li.remove();
      ticker.splice(i, 1);
    } else {
      ticker[i].li.style.opacity = age > 6 ? 7 - age : Math.min(1, age * 4 + 0.2);
    }
  }
}

function updateHud() {
  const out = sim.lastResult.outputs;
  const mode = $('#hud-mode');
  mode.textContent = sim.mode;
  mode.className = `mode-chip ${sim.rolle}`;
  $('#hud-vist').textContent = fmt(sim.kmh);
  $('#hud-vsoll').textContent = out.vSollDisplay > 0 ? out.vSollDisplay : '–';
  $('#hud-asoll').textContent = `${out.aSoll > 0 ? '+' : ''}${fmt(out.aSoll, 2)}`;
  const frei = sim.lastResult.allowed.ok && sim.lastResult.ready;
  $('#hud-frei').textContent = frei ? '✔' : '✘';
  $('#hud-frei').style.color = frei ? 'var(--active)' : 'var(--muted)';
}

// ---------------------------------------------------------------------------------------
// Simulationsereignisse
let smView = null;
function bindSim() {
  sim.on((type, data) => {
    switch (type) {
      case 'event':
        addTicker(data);
        if (sim.t > 0 && (!quiet || view === 'simulator')) sound?.ereignis(data, sim.rolle);
        if (view === 'simulator') addLog(data);
        if (data.kind === 'ignored') showNotice(data.text, 5000); // Rückmeldung, warum nichts passiert
        if (smView && TEXTE.sollGeaendert.test(data.text)) smView.pulseSelf(sim.mode);
        break;
      case 'caption':
        setCaption(data.title, data.text);
        break;
      case 'camera':
        stage.setCamera(data);
        markCam(data);
        break;
      case 'reset':
        clearTicker();
        sound?.reset(sim);
        if (view === 'simulator') $('#log').innerHTML = '';
        break;
      case 'notice':
        showNotice(data.text);
        break;
      case 'scenario-end':
        if (view === 'simulator') {
          setCaption('Szenario beendet', 'Sie können jetzt selbst weiterfahren – Tasten, Pedale und Gang bedienen.');
          markScenario(null);
        }
        break;
    }
  });
}

// ---------------------------------------------------------------------------------------
// Präsentation
function buildFilmControls() {
  $('#film-chapters').innerHTML = film.chapters.map((c, i) => `<option value="${i}">${i + 1}. ${esc(c.title)}</option>`).join('');
  $('#film-begin').addEventListener('click', () => {
    filmStarted = true;
    $('#film-start').hidden = true;
    film.start(0);
    $('#film-play').textContent = '⏸';
  });
  $('#film-play').addEventListener('click', () => togglePlay());
  $('#film-next').addEventListener('click', () => filmStarted && film.next());
  $('#film-prev').addEventListener('click', () => filmStarted && film.prev());
  $('#film-chapters').addEventListener('change', (e) => {
    if (!filmStarted) {
      filmStarted = true;
      $('#film-start').hidden = true;
      film.playing = true;
    }
    film.go(+e.target.value);
    $('#film-play').textContent = film.playing ? '⏸' : '▶';
  });
}

function togglePlay(force) {
  if (!filmStarted) return;
  film.playing = force ?? !film.playing;
  if (film.done && film.playing) film.start(0);
  $('#film-play').textContent = film.playing ? '⏸' : '▶';
}

function updateFilmProgress() {
  const total = film.total;
  $('#film-progress-bar').style.width = `${Math.min(100, (film.elapsed / total) * 100)}%`;
  const s = Math.floor(film.elapsed);
  $('#film-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------------------
// Simulator
let simStarted = false;
const held = { key: new Set() };
const pressedAt = {};

/** Eingang setzen; ein kurzer Tipp bleibt mindestens 60 ms (Simulationszeit) anliegen,
 *  damit das Steuergerät die Flanke sicher in einem Zyklus sieht. */
function press(key) {
  sim.input[key] = 1;
  pressedAt[key] = sim.t;
}
function release(key) {
  const rest = 0.06 - (sim.t - (pressedAt[key] ?? -1));
  if (rest > 0) sim.after(rest, () => (sim.input[key] = 0));
  else sim.input[key] = 0;
}
let gasSlider = 0;

function buildSimulator() {
  $('#cams').innerHTML = Object.entries(CAMERAS).filter(([k]) => k !== 'orbit')
    .map(([k, c]) => `<button data-cam="${k}">${esc(c.label)}</button>`).join('');
  $('#cams').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    stage.setCamera(b.dataset.cam);
    markCam(b.dataset.cam);
  });

  $('#scenario-list').innerHTML = SCENARIOS.map((sc, i) =>
    `<button class="scn" data-scn="${sc.id}"><b>${i + 1}. ${esc(sc.title)}</b><span>${esc(sc.kurz)}</span>
      <span>${store.scenarioIds.get(sc.id).size} Anforderungen · ca. ${Math.round(sc.est)} s</span><div class="bar"><i></i></div></button>`).join('');
  $('#scenario-list').addEventListener('click', (e) => {
    const b = e.target.closest('.scn');
    if (b) playScenario(SCENARIOS.find((s) => s.id === b.dataset.scn));
  });
  for (const b of $$('[data-free]')) b.addEventListener('click', () => startFree(+b.dataset.free));

  smView = new StateMachineView($('#sm-host'));
  buildSignals();
  $('#cov').innerHTML = store.req.requirements.map((r) => ridHtml(r.id)).join('');

  // Tasten und Pedale auf dem Bildschirm (Halten = gedrückt)
  const bindHold = (el, key) => {
    const down = (e) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      takeOver();
      press(key);
      el.classList.add('down');
    };
    const up = () => {
      if (!el.classList.contains('down')) return;
      release(key);
      el.classList.remove('down');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  };
  for (const el of $$('[data-btn]')) bindHold(el, el.dataset.btn);
  for (const el of $$('[data-pedal]')) bindHold(el, el.dataset.pedal);
  $('#gas').addEventListener('input', (e) => {
    takeOver();
    gasSlider = +e.target.value / 100;
  });
  $('#faults').innerHTML = Object.entries(SOURCES).map(([k, s]) =>
    `<button class="btn" data-lost="${k}" title="${esc(s.signals)}">Ausfall ${esc(s.name)}</button>`).join('') +
    '<button class="btn" id="fault-int">Interner Fehler</button>';
  $('#faults').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    takeOver();
    if (b.dataset.lost) sim.input[b.dataset.lost] = sim.input[b.dataset.lost] ? 0 : 1;
    else sim.press('fault');
  });
  $('#gear-up').addEventListener('click', () => { takeOver(); sim.shift(sim.veh.gear + 1); });
  $('#gear-down').addEventListener('click', () => { takeOver(); sim.shift(sim.veh.gear - 1); });

  if (KOMPONENTEN) buildRundgang();

  // Lenkradtasten direkt im 3D-Modell anklicken
  const canvas = stage.renderer.domElement;
  let picked = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (view !== 'simulator') return;
    picked = stage.pick(e.clientX, e.clientY);
    if (picked) {
      takeOver();
      press(picked);
    }
  });
  window.addEventListener('pointerup', () => {
    if (picked) release(picked);
    picked = null;
  });

  // Tastatur
  const KEYS = {
    Digit1: ['btn', 'switchFn'], Digit2: ['btn', 'plus'], Digit3: ['btn', 'minus'], Digit4: ['btn', 'resume'],
    Numpad1: ['btn', 'switchFn'], Numpad2: ['btn', 'plus'], Numpad3: ['btn', 'minus'], Numpad4: ['btn', 'resume'],
    KeyC: ['pedal', 'clutch'], KeyB: ['pedal', 'brake'], Space: ['pedal', 'brake'],
    ArrowUp: ['gas'], KeyW: ['gas'],
  };
  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyF') return toggleFullscreen();
    if (e.code === 'KeyM' && STAGE_VIEWS.has(view)) return $('#btn-ton')?.click();
    if (view === 'praesentation' && filmStarted) {
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      if (e.code === 'ArrowRight') film.next();
      if (e.code === 'ArrowLeft') film.prev();
      return;
    }
    if (view === 'folien') return $('dialog[open]') ? undefined : folien.taste(e);
    if (view !== 'simulator') return;
    if (rundgang != null && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
      e.preventDefault();
      return zeigeKomponente(rundgang + (e.code === 'ArrowRight' ? 1 : -1));
    }
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      takeOver();
      sim.shift(sim.veh.gear + (e.code === 'ArrowRight' ? 1 : -1));
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyP') { e.preventDefault(); return simPause(); }
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    takeOver();
    held.key.add(e.code);
    if (k[0] === 'gas') return;
    press(k[1]);
    $(`[data-${k[0]}="${k[1]}"]`)?.classList.add('down');
  });
  window.addEventListener('keyup', (e) => {
    const k = KEYS[e.code];
    if (!k) return;
    held.key.delete(e.code);
    if (k[0] === 'gas') return;
    // Bremse liegt auf zwei Tasten – erst loslassen, wenn keine mehr gehalten wird
    const still = Object.entries(KEYS).some(([code, v]) => held.key.has(code) && v[1] === k[1]);
    if (still) return;
    release(k[1]);
    $(`[data-${k[0]}="${k[1]}"]`)?.classList.remove('down');
  });
  window.addEventListener('blur', () => {
    held.key.clear();
    for (const b of [...BUTTONS, 'brake', 'clutch']) sim.input[b] = 0;
    $$('.key.down').forEach((x) => x.classList.remove('down'));
  });
  $('#btn-fullscreen').addEventListener('click', toggleFullscreen);
  $('#sim-pause').addEventListener('click', () => simPause());
}

/** Simulation anhalten oder weiterlaufen lassen (Knopf „Pause“ oder Taste P) */
function simPause(an = !simAngehalten) {
  simAngehalten = an;
  const b = $('#sim-pause');
  b.setAttribute('aria-pressed', String(an));
  b.classList.toggle('down', an);
  b.querySelector('b').textContent = an ? '▶ Weiter' : '⏸ Pause';
  showNotice(an ? 'Simulation angehalten – Weiter mit ▶ oder P' : 'Simulation läuft weiter', an ? 600000 : 1500);
}

function buildSound() {
  const knopf = $('#btn-ton');
  const regler = $('#ton-laut');
  const zeige = () => {
    const an = sound.an && sound.laut > 0;
    knopf.textContent = an ? '🔊' : '🔇';
    knopf.title = an ? 'Ton aus (M)' : 'Ton an (M)';
    knopf.setAttribute('aria-pressed', an);
    regler.value = sound.an ? Math.round(sound.laut * 100) : 0;
  };
  knopf.addEventListener('click', () => {
    const an = sound.an && sound.laut > 0;
    sound.setze({ an: !an, laut: an ? sound.laut : sound.laut || 0.6 });
    zeige();
  });
  regler.addEventListener('input', () => {
    sound.setze({ an: true, laut: regler.value / 100 });
    zeige();
  });
  regler.addEventListener('change', () => regler.blur()); // sonst fängt der Regler die Pfeiltasten ab
  zeige();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

/** Eingriff während eines Szenarios: Szenario stoppen, frei weiterfahren */
function takeOver() {
  if (player.scenario && !player.done) {
    player.scenario = null;
    sim.setDriver(null);
    gasSlider = sim.holdGas();
    $('#gas').value = Math.round(gasSlider * 100);
    markScenario(null);
    setCaption(null);
    showNotice('Szenario angehalten – freie Fahrt');
  }
}

function applyFreeInputs() {
  const keyGas = held.key.has('ArrowUp') || held.key.has('KeyW');
  if (!sim.driver) sim.input.gas = keyGas ? 1 : gasSlider;
}

// Rundgang: Systemkomponenten in der Röntgenansicht anklicken, die Signale laufen dabei live mit
let rundgang = null; // Nummer der gezeigten Komponente, null = kein Rundgang
function buildRundgang() {
  $('#komp-wahl').innerHTML = KOMPONENTEN.map(([, name], i) => `<button data-komp="${i}">${esc(name)}</button>`).join('');
  $('#komp-wahl').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) zeigeKomponente(+b.dataset.komp);
  });
  $('#stage').addEventListener('click', (e) => {
    const l = e.target.closest('.ecu-label');
    if (l && rundgang != null) zeigeKomponente(KOMPONENTEN.findIndex(([k]) => k === l.dataset.ecu));
  });
  $('#komp-prev').addEventListener('click', () => zeigeKomponente(rundgang - 1));
  $('#komp-next').addEventListener('click', () => zeigeKomponente(rundgang + 1));
  $('#komp-ende').addEventListener('click', () => startFree(80));
  $('#komp-start').addEventListener('click', startRundgang);
}

function startRundgang() {
  simStarted = true;
  player.scenario = null;
  markScenario(null);
  setCaption(null);
  gasSlider = 0;
  $('#gas').value = 0;
  // Fahrt mit aktiver GRA, damit auf allen Leitungen etwas zu sehen ist
  sim.reset({ kmh: 100, gear: 5 });
  sim.setDriver(100);
  sim.primeDriver();
  sim.after(0.3, () => sim.press('switchFn'));
  sim.after(0.9, () => {
    sim.press('plus');
    sim.setDriver(null);
  });
  stage.setCamera('system');
  markCam('system');
  $('#stage-view').classList.add('rundgang');
  $('#komp').hidden = false;
  zeigeKomponente(0);
}

function zeigeKomponente(i) {
  if (!KOMPONENTEN[i]) return;
  rundgang = i;
  const [key, name, text, richtung, signale] = KOMPONENTEN[i];
  stage.setHighlight(key);
  $('#komp-text').innerHTML = `<h2>${esc(name)}</h2><p>${esc(text)}</p>` +
    (signale.length ? `<p class="komp-signale">${esc(richtung)}: ${signale.map((s) => `<code>${esc(s)}</code>`).join(' ')}</p>` : '');
  for (const b of $$('#komp-wahl button')) b.setAttribute('aria-pressed', +b.dataset.komp === i);
  $('#komp-prev').disabled = i === 0;
  $('#komp-next').disabled = i === KOMPONENTEN.length - 1;
}

function endeRundgang() {
  if (rundgang == null) return;
  rundgang = null;
  stage.setHighlight(null);
  $('#stage-view').classList.remove('rundgang');
  $('#komp').hidden = true;
}

function startFree(kmh) {
  if (simAngehalten) simPause(false);
  endeRundgang();
  simStarted = true;
  player.scenario = null;
  sim.reset({ kmh, gear: kmh >= 90 ? 5 : kmh >= 45 ? 3 : 0 });
  gasSlider = kmh > 0 ? sim.holdGas() : 0;
  $('#gas').value = Math.round(gasSlider * 100);
  markScenario(null);
  setCaption(null);
  stage.setCamera('fahrer');
  markCam('fahrer');
  showNotice(kmh ? `Freie Fahrt mit ${kmh} km/h – ${TEXTE.einschalten}` : 'Freie Fahrt: Kupplung (C) treten, Gang einlegen (→), Gas geben (↑)');
}

function playScenario(sc) {
  if (!sc) return;
  endeRundgang();
  if (simAngehalten) simPause(false);
  simStarted = true;
  player.load(sc);
  gasSlider = 0;
  $('#gas').value = 0;
  stage.setCamera(sc.cam ?? 'fahrer');
  markScenario(sc.id);
}

function markScenario(id) {
  for (const b of $$('.scn')) b.classList.toggle('on', b.dataset.scn === id);
}
function markCam(name) {
  for (const b of $$('#cams button')) b.classList.toggle('on', b.dataset.cam === name);
}

let noticeTimer;
function showNotice(text, ms = 3500) {
  const n = $('#sim-notice');
  if (view !== 'simulator') return;
  n.textContent = text;
  n.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (n.hidden = true), ms);
}

function addLog(ev) {
  const li = document.createElement('li');
  li.className = ev.kind;
  li.innerHTML = `<time>${fmt(ev.t, 1)} s</time>${esc(ev.text)}<div class="ids">${ev.ids.map((i) => ridHtml(i)).join('')}</div>`;
  const log = $('#log');
  log.prepend(li);
  while (log.children.length > 120) log.lastChild.remove();
}

const SIGNAL_ROWS = [
  ['Lenkrad → FSG', null],
  [SIGNAL.switchFn, (s) => s.input.switchFn ? 1 : 0],
  [SIGNAL.plus, (s) => s.input.plus ? 1 : 0],
  [SIGNAL.minus, (s) => s.input.minus ? 1 : 0],
  [SIGNAL.resume, (s) => s.input.resume ? 1 : 0],
  ['Bremse → FSG', null],
  ['Bremspedal', (s) => s.input.brake ? 1 : 0],
  [`v_ist (${TYP_V_IST})`, (s) => `${Math.round(s.kmh * 256)} ≙ ${fmt(s.kmh, 2)} km/h`],
  ['Getriebe → FSG', null],
  ['Kupplungspedal', (s) => s.input.clutch ? 1 : 0],
  ['FSG → Motor', null],
  [`a_soll (${TYP_A_SOLL})`, (s) => `${s.lastResult.outputs.aSollRaw} ≙ ${fmt(s.lastResult.outputs.aSoll, 3)} m/s²`],
  ['Funktion aktiv', (s) => s.lastResult.outputs.funktionAktiv],
  ['FSG → Anzeige', null],
  ...ANZEIGE_SIGNALE.map(([name, f]) => [name, (s) => f(s.lastResult.outputs)]),
];
function buildSignals() {
  $('#signals').innerHTML = SIGNAL_ROWS.map(([name, f], i) =>
    f ? `<tr data-i="${i}"><td>${esc(name)}</td><td></td></tr>` : `<tr><th colspan="2">${esc(name)}</th></tr>`).join('');
}

function updatePanel() {
  smView.set(sim.mode);
  const f = sim.lastResult.allowed;
  $('#checks').innerHTML = CHECKS.map(([k, t]) => `<li class="${f[k] ? 'ok' : ''}">${t}</li>`).join('');
  for (const tr of $$('#signals tr[data-i]')) {
    const v = String(SIGNAL_ROWS[tr.dataset.i][1](sim));
    const td = tr.lastChild;
    if (td.textContent !== v) td.textContent = v;
    tr.classList.toggle('hot', v === '1');
  }
  const cov = sim.coverageIds();
  for (const el of $$('#cov .rid')) el.classList.toggle('in', cov.has(el.dataset.id));
  const n = store.req.requirements.filter((r) => cov.has(r.id)).length;
  $('#cov-count').textContent = `${n}/${store.req.requirements.length}`;
  for (const b of $$('[data-lost]')) b.classList.toggle('on', !!sim.input[b.dataset.lost]);
  $('#gear').textContent = sim.veh.gear === 0 ? 'N' : sim.veh.gear;
  if (player.scenario) {
    const b = $(`.scn[data-scn="${player.scenario.id}"] .bar i`);
    if (b) b.style.width = `${player.done ? 100 : player.progress * 100}%`;
  }
}

main().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;bottom:10px;left:10px;color:#ff5a4f">Fehler beim Laden: ${esc(e.message)}</p>`);
});
