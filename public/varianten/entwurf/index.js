// Variante „entwurf“: erster eigener Anforderungsentwurf (GRA_Gruppenentwurf.md, HL / LL / SYS).
// Welche Werte eine Variante liefern muss, steht in public/varianten/README.md.
import { MODE } from './gra-logic.js';

export * from './gra-logic.js';
export { SCENARIOS } from './scenarios.js';

export const ID = 'entwurf';
export const ENTWURF = 'gra-folien-entwurf-hl-ll-sys';

/** Rolle eines Zustands für Farben, Töne und Darstellung */
export const ROLLE = { [MODE.AUS]: 'off', [MODE.BEREIT]: 'standby', [MODE.AKTIV]: 'active' };

/** Höchste Motorbremse auf Wunsch der GRA (m/s²): a_soll darf negativ sein (GRA-SYS-09) */
export const SCHUB = 1.5;

// --- Aufbau der Seite ---------------------------------------------------------------------------
/** Reiter in dieser Reihenfolge: [Ansicht, Beschriftung]. Der erste ist die Startseite. */
/** Reiter nur für das angemeldete Präsentationsteam (hier keine) */
export const GESCHUETZT = [];
export const PARAMETER_ALIAS = {};
export const REITER = [
  ['praesentation', 'Präsentation'],
  ['folien', 'Folien'],
  ['simulator', 'Simulator'],
  ['anforderungen', 'Anforderungen'],
  ['review', 'Review'],
];
export const DOKUMENT = null; // PDF für die Ansicht „dokument“
export const FOLIEN_STIL = 'buehne';
export const KOMPONENTEN = null; // Rundgang durch die Systemkomponenten zu Beginn der Simulation

// --- Anforderungen ----------------------------------------------------------------------------
export const TYPES = {
  HL: ['High Level', 'Kundensicht: Was erwartet der Fahrer?'],
  LL: ['Low Level', 'Funktionen: Zustände, Tasten, Freigabe, Regelung'],
  SYS: ['System', 'Technische Vorgaben: Signale, Datentypen, Wertebereiche'],
};
export const BREIT = null;
export const ID_MUSTER = /\bGRA-(?:HL|LL|SYS)-\d{2}\b/g;
export const typeOf = (id) => id.split('-')[1];
export const kurz = (id) => id.replace('GRA-', '');

// --- Beschriftungen ------------------------------------------------------------------------------
export const TEXTE = {
  untertitel: 'Anforderungen für ein Fahrzeug mit Schaltgetriebe – vom Kundenwunsch bis zum Signal.',
  anforderungen: 'Anforderungen in drei Ebenen',
  bezug: 'Die Bezüge zwischen den Ebenen stehen im Entwurf.',
  punkte: 'Offene Fragen für das Review',
  punkteHinweis: '',
  notizKarten: true,
  freigabeKurz: 'Freigabe',
  freigabe: 'Freigabe',
  freigabeIds: ['GRA-LL-08'],
  stoerungIds: [],
  einschalten: 'Tempomat mit dem Schalter (Taste 1) einschalten',
  signalHinweis: '',
  beispielIds: 'GRA-HL-06 GRA-LL-07',
  tasten: { switchFn: 'Schalter', plus: 'Plus', minus: 'Minus', resume: 'Resume' },
  sollGeaendert: /Sollwert ⇒/,
};

export const CHECKS = [
  ['pedaleFrei', 'Beide Pedale frei'],
  ['zielGespeichert', 'Ziel gespeichert'],
  ['istImBereich', 'v_ist in 30–200 km/h (ungerundet)'],
  ['sollImBereich', 'Sollwert in 30–200 km/h'],
];

/** Ausgänge in der Signaltabelle: [Name, (outputs) => Wert] */
export const ANZEIGE_SIGNALE = [
  ['Funktionsstatus', (o) => o.funktionsstatus],
  ['v_soll (uint8)', (o) => o.vSollDisplay],
];
export const TYP_V_IST = 'uint16';
export const TYP_A_SOLL = 'int8';

/** Beschriftungen der Steuergeräte in der Systemansicht, soweit sie von der Variante abhängen */
export const anzeigeText = (o) => `Funktionsstatus ${o.funktionsstatus}<br>v_soll ${o.vSollDisplay} km/h`;

// --- Zustandsautomat ----------------------------------------------------------------------------------
export const SM_NODES = {
  AUS: { x: 110, y: 130, label: 'AUS', sub: 'Speicher leer' },
  BEREIT: { x: 400, y: 130, label: 'BEREIT', sub: 'ein / Pause' },
  AKTIV: { x: 690, y: 130, label: 'AKTIV', sub: 'regelt auf Sollwert' },
};
export const SM_EDGES = [
  { key: 'init', d: 'M 110 14 L 110 84', label: 'Start', lx: 152, ly: 28, ids: ['GRA-LL-01'] },
  { key: 'AUS>BEREIT', d: 'M 172 108 C 230 72, 280 72, 338 108', label: 'Schalter', lx: 255, ly: 56, ids: ['GRA-LL-02'] },
  { key: 'BEREIT>AUS', d: 'M 338 152 C 280 188, 230 188, 172 152', label: 'Schalter · Sollwert löschen', lx: 245, ly: 202, ids: ['GRA-LL-02', 'GRA-LL-03'] },
  { key: 'BEREIT>AKTIV', d: 'M 462 108 C 520 72, 570 72, 628 108', label: 'Plus/Minus (Speicher leer) · Resume', lx: 545, ly: 56, ids: ['GRA-LL-04', 'GRA-LL-06', 'GRA-LL-08'] },
  { key: 'AKTIV>BEREIT', d: 'M 628 152 C 570 188, 520 188, 462 152', label: 'Schalter · Pedal · Bereich', lx: 545, ly: 202, ids: ['GRA-LL-02', 'GRA-LL-09', 'GRA-LL-10'] },
  { key: 'BEREIT>BEREIT', d: 'M 372 176 C 340 272, 460 272, 428 176', label: 'Plus/Minus ±1 km/h', lx: 400, ly: 272, ids: ['GRA-LL-05'] },
  { key: 'AKTIV>AKTIV', d: 'M 662 176 C 630 272, 750 272, 718 176', label: 'Plus/Minus ±1 km/h · a_soll', lx: 690, ly: 272, ids: ['GRA-LL-05', 'GRA-LL-11'] },
];

// --- Film ------------------------------------------------------------------------------------------------
export const FILM = {
  steuergeraete: {
    lenkrad: 'Vier Drucktaster: Schalter (Ein/Aus/Pause), Plus, Minus und Resume – jeweils ein boolesches Signal.',
    bremse: 'Liefert den Zustand des Bremspedals und die aktuelle Geschwindigkeit v_ist (uint16 in 1/256 km/h).',
    motor: 'Empfängt die Beschleunigungsanforderung a_soll (int8 in 1/16 m/s²) und „Funktion aktiv“.',
    anzeige: 'Empfängt Funktionsstatus und Sollgeschwindigkeit v_soll für das Tachoinstrument.',
  },
  aufbau: 'drei Ebenen',
  kette: ['GRA-HL-06', 'GRA-LL-09', 'GRA-SYS-03'],
  ketteText: 'Beispiel Kupplung: Jede Anforderung verweist auf die Ebene darüber, vom Kundenwunsch bis zum Signal.',
  zustaende: 'Die Low-Level-Anforderungen beschreiben die Übergänge zwischen drei Zuständen.',
  schritte: [
    ['init', 'Start', 'Nach dem Fahrzeugstart ist die GRA in AUS, der Speicher ist leer.'],
    ['AUS>BEREIT', 'Einschalten', 'Der Schalter versetzt die GRA in BEREIT. In AUS bleiben alle anderen Tasten wirkungslos.'],
    ['BEREIT>AKTIV', 'Aktivieren', 'Plus oder Minus übernimmt bei leerem Speicher den Istwert, Resume setzt mit dem gespeicherten Ziel fort – beides nur mit Freigabe.'],
    ['AKTIV>AKTIV', 'Regeln und anpassen', 'In AKTIV regelt die GRA über a_soll. Plus und Minus ändern das Ziel um je 1 km/h.'],
    ['AKTIV>BEREIT', 'Unterbrechen', 'Schalter (Pause), Bremse, Kupplung oder ein Wert außerhalb 30–200 km/h führen zurück nach BEREIT. Der Sollwert bleibt erhalten.'],
    ['BEREIT>BEREIT', 'Pausiert', 'In BEREIT ändern Plus und Minus einen vorhandenen Sollwert, ohne die Regelung zu starten.'],
    ['BEREIT>AUS', 'Ausschalten', 'Der Schalter in BEREIT schaltet aus und löscht den Sollwert.'],
  ],
  abdeckung: '',
  diskussion: 'Festlegungen und offene Fragen',
  festlegungen: 'Festlegungen für diesen Entwurf', // Überschrift im Dokument
  punkte: 'Offene Fragen',
};

// --- Use-Case-Diagramm: Beschriftung der acht Fälle in fester Anordnung (siehe public/js/usecase.js) -----------
export const USECASES = [
  ['Tempomat ein- und ausschalten', 'LL-02 · LL-03'],
  ['Geschwindigkeit übernehmen', 'HL-03 · LL-04'],
  ['Sollwert ändern', 'HL-03 · LL-05'],
  ['Pausieren und fortsetzen', 'HL-07 · LL-06'],
  ['Zustand und Sollwert ablesen', 'HL-09 · LL-12'],
  ['Freigabe prüfen', 'LL-08'],
  ['Geschwindigkeit halten', 'HL-04 · LL-11'],
  ['Bei Pedaldruck unterbrechen', 'HL-05 · HL-06 · LL-09'],
];
