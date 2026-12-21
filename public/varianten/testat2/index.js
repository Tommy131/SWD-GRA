// Variante „testat2“: Anforderungen der Gruppe nach docs/Testat2_SW-Design.md.
// Welche Werte eine Variante liefern muss, steht in public/varianten/README.md.
import { MODE } from './gra-logic.js';

export * from './gra-logic.js';
export { SCENARIOS } from './scenarios.js';

export const ID = 'testat2';
// Eigener Name, damit Entwürfe des früheren Foliensatzes den neuen nicht überdecken
export const ENTWURF = 'gra-folien-entwurf-testat2';

/** Rolle eines Zustands für Farben, Töne und Darstellung */
export const ROLLE = { [MODE.OFF]: 'off', [MODE.STANDBY]: 'standby', [MODE.ACTIVE]: 'active' };

/** Höchste Motorbremse auf Wunsch der GRA (m/s²). 0: Die GRA fordert nur Beschleunigung an (HLFR-009). */
export const SCHUB = 0;

// --- Aufbau der Seite (docs/anweisungen_struktur_presentation.md) -------------------------------
/** Reiter in dieser Reihenfolge: [Ansicht, Beschriftung]. Der erste ist die Startseite. */
export const REITER = [
  ['folien', 'Präsentation'],
  ['simulator', 'Simulation'],
  ['praesentation', 'Vorführung'],
  ['dokument', 'Anforderungsdokument'],
];
/** Reiter nur für das Präsentationsteam (nach Anmeldung mit ADMIN_TOKEN); der Server gibt die Folien nur dann heraus */
export const GESCHUETZT = ['folien'];
/** Namen im Anforderungstext, die im Appendix anders heißen (HLRR-001 nennt MTBF_H, Appendix A nur MTBF) */
export const PARAMETER_ALIAS = { MTBF_H: 'MTBF' };
/** PDF für die Ansicht „dokument“, von `npm run build` aus docs/ kopiert */
export const DOKUMENT = 'dokumente/Testat2_SW-Design.pdf';
export const FOLIEN_STIL = 'schlicht'; // ruhiges Layout, ein Klick auf die Folie blättert weiter

/** Rundgang zu Beginn der Simulation: [Steuergerät in der 3D-Ansicht, Name, Text, Überschrift der Signale, Signale] */
export const KOMPONENTEN = [
  ['fsg', 'Funktionssteuerung', 'Hier läuft die GRA. Nur dieses Steuergerät liegt innerhalb der Systemgrenze, alle anderen Komponenten gehören zum Systemkontext.', '', []],
  ['lenkrad', 'Lenkrad', 'Über vier Drucktaster bedient der Fahrer die GRA.', 'Sendet an die Funktionssteuerung', ['ON/OFF', 'v_soll+', 'v_soll−', 'PAUSE/RESUME']],
  ['bremse', 'Bremse', 'Betätigt der Fahrer die Bremse, pausiert die Regelung.', 'Sendet an die Funktionssteuerung', ['Bremspedal', 'Ist-Geschwindigkeit']],
  ['getriebe', 'Kupplung (Getriebe)', 'Beim Auskuppeln pausiert die Regelung. Danach muss der Fahrer sie selbst wieder aktivieren.', 'Sendet an die Funktionssteuerung', ['Kupplungspedal']],
  ['motor', 'Motor', 'Beschleunigt auf Anforderung der GRA. Eine Bremsanforderung gibt es nicht.', 'Empfängt von der Funktionssteuerung', ['Beschleunigungsanforderung', 'GRA-Status']],
  ['anzeige', 'Anzeige', 'Zeigt dem Fahrer im Tachoinstrument, was die GRA gerade tut.', 'Empfängt von der Funktionssteuerung', ['GRA-Status', 'Soll-Geschwindigkeit']],
];

// --- Anforderungen ----------------------------------------------------------------------------
export const TYPES = {
  SLR: ['System-Level', 'Was die Funktionssteuerung insgesamt leisten muss'],
  HLFR: ['Funktional', 'Zustände, Taster, Pedale, Regelung, Anzeige'],
  HLPR: ['Leistung', 'Zeiten für Einlesen, Senden, Verarbeiten'],
  HLIR: ['Schnittstellen', 'Signale von und zu den Steuergeräten'],
  HLRR: ['Zuverlässigkeit', 'Fehler, Signalausfall, Neustart, Parameter'],
};
export const BREIT = 'SLR'; // diese Art steht in der Anforderungsansicht über die ganze Breite
export const ID_MUSTER = /\b(?:SLR|HL[FPIR]R)-\d{3}\b/g;
export const typeOf = (id) => id.split('-')[0];
export const kurz = (id) => id;

// --- Beschriftungen ------------------------------------------------------------------------------
export const TEXTE = {
  untertitel: 'Anforderungen für ein Fahrzeug mit Schaltgetriebe – von der Systemebene bis zur Schnittstelle.',
  anforderungen: 'Anforderungen: System-Level und High-Level',
  bezug: 'Die Verknüpfungen sind eine Zuordnung dieser Präsentation, das Dokument selbst enthält keine.',
  punkte: 'Offene Punkte aus der Umsetzung',
  punkteHinweis: 'Beim Umsetzen in der Simulation aufgefallen, nicht Teil des Dokuments.',
  notizKarten: false,
  freigabeKurz: 'aktivierbar',
  freigabe: 'ACTIVATE_ALLOWED',
  freigabeIds: ['HLFR-002', 'HLFR-003'],
  stoerungIds: ['HLRR-002', 'HLRR-005'],
  einschalten: 'GRA mit ON/OFF (Taste 1) einschalten',
  signalHinweis: '* Datentyp ist eine Annahme der Simulation, das Dokument legt keinen fest.',
  beispielIds: 'HLFR-001 HLFR-006',
  tasten: { switchFn: 'ON/OFF', plus: 'v_soll+', minus: 'v_soll−', resume: 'PAUSE/RESUME' },
  sollGeaendert: /Sollgeschwindigkeit ⇒/,
};

export const CHECKS = [
  ['sollImBereich', '30 km/h ≤ v_soll ≤ 200 km/h'],
  ['bremseFrei', 'Bremse = 0'],
  ['kupplungFrei', 'Kupplung = 0'],
];

/** Ausgänge in der Signaltabelle: [Name, (outputs) => Wert] */
export const ANZEIGE_SIGNALE = [
  ['Status ON/OFF', (o) => o.statusOn],
  ['Status ACTIVE/STANDBY', (o) => o.statusActive],
  ['v_soll (uint8*)', (o) => o.vSollDisplay],
];
export const TYP_V_IST = 'uint16*';
export const TYP_A_SOLL = 'int8*';

/** Beschriftungen der Steuergeräte in der Systemansicht, soweit sie von der Variante abhängen */
export const anzeigeText = (o) => `ON/OFF ${o.statusOn} · ACTIVE/STANDBY ${o.statusActive}<br>v_soll ${o.vSollDisplay} km/h`;

// --- Zustandsautomat ----------------------------------------------------------------------------------
export const SM_NODES = {
  OFF: { x: 110, y: 150, label: 'OFF', sub: 'deaktiviert' },
  STANDBY: { x: 400, y: 150, label: 'STANDBY', sub: 'eingeschaltet' },
  ACTIVE: { x: 690, y: 150, label: 'ACTIVE', sub: 'regelt auf v_soll' },
};
export const SM_EDGES = [
  { key: 'init', d: 'M 26 66 L 66 104', label: 'Start', lx: 34, ly: 40, ids: ['HLRR-006'] },
  { key: 'OFF>STANDBY', d: 'M 172 128 C 230 92, 280 92, 338 128', label: 'ON/OFF', lx: 255, ly: 76, ids: ['HLFR-001'] },
  { key: 'STANDBY>OFF', d: 'M 338 172 C 280 208, 230 208, 172 172', label: 'ON/OFF', lx: 255, ly: 222, ids: ['HLFR-001'] },
  { key: 'STANDBY>ACTIVE', d: 'M 462 128 C 520 92, 570 92, 628 128', label: 'v_soll± · PAUSE/RESUME', lx: 545, ly: 76, ids: ['HLFR-002', 'HLFR-003'] },
  { key: 'ACTIVE>STANDBY', d: 'M 628 172 C 570 208, 520 208, 462 172', label: 'PAUSE/RESUME · Bremse · Kupplung', lx: 530, ly: 222, ids: ['HLFR-004', 'HLFR-005', 'HLFR-006'] },
  { key: 'ACTIVE>OFF', d: 'M 690 104 C 690 6, 110 6, 110 104', label: 'ON/OFF · Signalausfall · interner Fehler', lx: 400, ly: -4, ids: ['HLFR-001', 'HLRR-002', 'HLRR-005'] },
  { key: 'ACTIVE>ACTIVE', d: 'M 662 196 C 630 280, 750 280, 718 196', label: 'v_soll± um 5 km/h · a_soll', lx: 690, ly: 282, ids: ['HLFR-007', 'HLFR-008', 'HLFR-009'] },
];

// --- Film ------------------------------------------------------------------------------------------------
export const FILM = {
  titelKarte: {
    kicker: 'Software-Design und Datenbank-Systeme · WiSe 26/27',
    titel: 'Geschwindigkeitsregelanlage',
    text: 'Anforderungen an eine mögliche Funktionssteuerung – für ein Fahrzeug mit Schaltgetriebe',
  },
  aufgabe: {
    titel: 'Was soll entwickelt werden?',
    links: [
      'Eine <b>GRA</b> für ein Personenkraftfahrzeug',
      'Hält die vom Fahrer <b>gewünschte Geschwindigkeit</b> automatisch',
      'Ausgelegt für ein Fahrzeug mit <b>manueller Schaltung</b> – Kupplung!',
      'Innerhalb der <b>Systemgrenze</b>: nur das Funktionssteuergerät',
    ],
    rechtsTitel: 'Systemkontext',
    rechts: ['Lenkradtaster', 'Bremse und Ist-Geschwindigkeit', 'Kupplung (Getriebe)', 'Motor und Anzeige'],
  },
  schluss: {
    kapitel: 'Selbst ausprobieren',
    titel: 'Jetzt selbst fahren',
    text: 'Im Reiter <b>Simulation</b> können Sie die GRA selbst bedienen: einschalten, mit <b>v_soll±</b> aktivieren, bremsen und mit <b>PAUSE/RESUME</b> fortsetzen.',
  },
  steuergeraete: {
    lenkrad: 'Vier Drucktaster: ON/OFF, v_soll+, v_soll− und PAUSE/RESUME.',
    bremse: 'Liefert den Zustand des Bremspedals und die aktuelle Geschwindigkeit v_ist.',
    motor: 'Empfängt die Beschleunigungsanforderung a_soll und das Signal „Funktion aktiv“.',
    anzeige: 'Empfängt den Funktionsstatus (ON/OFF und ACTIVE/STANDBY) und die Sollgeschwindigkeit v_soll für das Tachoinstrument.',
  },
  aufbau: 'System-Level und High-Level',
  kette: ['SLR-003', 'HLFR-006', 'HLIR-007'],
  ketteText: 'Beispiel Kupplung: vom Schaltgetriebe bis zum Signal. Die Verknüpfung ist eine Zuordnung dieser Präsentation.',
  zustaende: 'Die funktionalen Anforderungen beschreiben die Übergänge zwischen drei Zuständen.',
  schritte: [
    ['init', 'Start', 'Nach dem Fahrzeugstart ist die GRA deaktiviert (OFF).'],
    ['OFF>STANDBY', 'Einschalten', 'ON/OFF schaltet von OFF nach STANDBY. In OFF bleiben alle anderen Taster wirkungslos.'],
    ['STANDBY>ACTIVE', 'Aktivieren', 'v_soll+ oder v_soll− starten die Regelung mit der aktuellen Geschwindigkeit, PAUSE/RESUME mit der gespeicherten Sollgeschwindigkeit – jeweils nur, wenn ACTIVATE_ALLOWED erfüllt ist.'],
    ['ACTIVE>ACTIVE', 'Regeln und anpassen', 'In ACTIVE fordert die GRA Beschleunigung an, solange v_ist unter v_soll liegt. v_soll+ und v_soll− ändern das Ziel um je 5 km/h.'],
    ['ACTIVE>STANDBY', 'Pausieren', 'PAUSE/RESUME, Bremse oder Auskuppeln führen zurück nach STANDBY. Die Sollgeschwindigkeit bleibt gespeichert.'],
    ['STANDBY>OFF', 'Ausschalten', 'ON/OFF schaltet aus STANDBY nach OFF und verwirft die Sollgeschwindigkeit …'],
    ['ACTIVE>OFF', 'Direkt nach OFF', '… und ebenso direkt aus ACTIVE. Auch ein Signalausfall oder ein interner Fehler deaktiviert die GRA.'],
  ],
  abdeckung: 'Die Zeiten (HLPR) und die MTBF (HLRR-001) lassen sich so nicht nachweisen, dafür braucht es Messung und Analyse.',
  diskussion: 'Parameter und offene Punkte',
  punkte: 'Beim Umsetzen aufgefallen',
};

// --- Use-Case-Diagramm: Beschriftung der acht Fälle in fester Anordnung (siehe public/js/usecase.js) -----------
export const USECASES = [
  ['GRA ein- und ausschalten', 'HLFR-001'],
  ['Regelung aktivieren', 'HLFR-002 · HLFR-003'],
  ['Sollgeschwindigkeit ändern', 'HLFR-007 · HLFR-008'],
  ['Regelung pausieren', 'HLFR-004 · 005 · 006'],
  ['Zustand und v_soll ablesen', 'HLFR-010'],
  ['ACTIVATE_ALLOWED prüfen', 'Appendix A'],
  ['Geschwindigkeit halten', 'HLFR-009'],
  ['Signalausfall behandeln', 'HLRR-004 · HLRR-005'],
];
