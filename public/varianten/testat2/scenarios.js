// Die drei Fahrszenarien aus docs/anweisungen_struktur_presentation.md.
// Schritt: { do: Aktion(en), say: [Titel, Text], cam: Kamera, wait: Sekunden | (sim) => bool, timeout }
// Aktionen: press:plus | press:plus+minus | hold:clutch | release:clutch | gas:0.5 | gear:4 | driver:90 | driver:off
//           hold:lostBremse (Signalausfall) | press:fault (interner Fehler)
// Die Anforderungs-IDs werden NICHT hier eingetragen – sie stammen aus der laufenden Logik.

const kmh = (sim) => sim.kmh;

export const SCENARIOS = [
  {
    id: 'S1',
    title: 'Einschalten, aktivieren, Geschwindigkeit ändern',
    kurz: 'GRA über das Lenkrad auf STANDBY und ACTIVE schalten, dann v_soll erhöhen und verringern',
    start: { kmh: 80, gear: 5, driver: 80 },
    cam: 'fahrer',
    steps: [
      { say: ['Ausgangslage', 'Fahrt mit 80 km/h. Die GRA ist ausgeschaltet (OFF), der Fahrer gibt selbst Gas.'], cam: 'fahrer', wait: 4 },
      { do: 'press:switchFn', say: ['Einschalten', 'ON/OFF am Lenkrad schaltet die GRA ein. Sie ist in STANDBY und regelt noch nicht.'], cam: 'lenkrad', wait: 4.5 },
      { do: ['press:resume', 'driver:off'], say: ['Aktivieren', 'Pause/Resume startet die Regelung (ACTIVE). Die aktuelle Geschwindigkeit wird zur Sollgeschwindigkeit: 80 km/h.'], cam: 'tacho', wait: 5 },
      { do: 'press:plus', say: ['Sollgeschwindigkeit erhöhen', 'Jeder Druck auf v_soll+ erhöht um 5 km/h. Nach zwei Drücken sind es 90 km/h.'], cam: 'lenkrad', wait: 1.4 },
      { do: 'press:plus', wait: 2.6 },
      { say: ['Beschleunigen', 'v_ist liegt unter v_soll. Die GRA sendet eine Beschleunigungsanforderung an den Motor.'], cam: 'system', wait: (s) => kmh(s) >= 89.5, timeout: 18, min: 4 },
      { do: 'press:minus', say: ['Sollgeschwindigkeit verringern', 'v_soll− verringert um 5 km/h auf 85 km/h.'], cam: 'lenkrad', wait: 3 },
      { say: ['Ausrollen', 'v_ist liegt über v_soll. Die GRA kann nicht bremsen, sie fordert nur keine Beschleunigung mehr an. Das Fahrzeug rollt aus.'], cam: 'system', wait: (s) => kmh(s) <= 85.1, timeout: 16, min: 4.5 },
      { say: ['Geschwindigkeit halten', 'Ab 85 km/h fordert die GRA wieder Beschleunigung an und hält die Geschwindigkeit.'], cam: 'tacho', wait: 4 },
    ],
  },
  {
    id: 'S2',
    title: 'Aktivierung unter 30 km/h',
    kurz: 'Die Aktivierungsbedingung ist nicht erfüllt: Die GRA meldet das und bleibt in STANDBY',
    start: { kmh: 25, gear: 2, driver: 25 },
    cam: 'tacho',
    steps: [
      { say: ['Ausgangslage', 'Langsame Fahrt mit 25 km/h im 2. Gang.'], cam: 'tacho', wait: 3 },
      { do: 'press:switchFn', say: ['Einschalten', 'Einschalten geht bei jeder Geschwindigkeit. Die GRA ist in STANDBY.'], cam: 'lenkrad', wait: 4 },
      { do: 'press:resume', say: ['Aktivierung nicht möglich', 'Aktivierungsbedingung nicht erfüllt: 25 km/h liegt unter der Grenze von 30 km/h. Die GRA bleibt in STANDBY.'], cam: 'lenkrad', wait: 6 },
      { do: 'press:plus', say: ['Auch nicht mit v_soll+', 'Die Bedingung gilt für jeden Taster: 30 bis 200 km/h, Bremse und Kupplung nicht betätigt.'], cam: 'lenkrad', wait: 5.5 },
      { say: ['Weiter in STANDBY', 'Die GRA regelt nicht, der Fahrer bestimmt die Geschwindigkeit weiter selbst.'], cam: 'tacho', wait: 4 },
    ],
  },
  {
    id: 'S3',
    title: 'Auskuppeln und neu aktivieren',
    kurz: 'Auskuppeln führt nach STANDBY, bei 40 km/h aktiviert der Fahrer die GRA von Hand',
    start: { kmh: 33, gear: 2, driver: 33 },
    cam: 'fahrer',
    steps: [
      { do: 'press:switchFn', say: ['Ausgangslage', 'Fahrt mit 33 km/h im 2. Gang. Die GRA wird eingeschaltet …'], cam: 'fahrer', wait: 1.8 },
      { do: ['press:resume', 'driver:off'], say: ['Ausgangslage', '… und regelt auf 33 km/h (ACTIVE).'], cam: 'tacho', wait: 4 },
      { do: 'hold:clutch', say: ['Auskuppeln', 'Zum Hochschalten tritt der Fahrer die Kupplung. Die GRA pausiert die Regelung und geht in STANDBY.'], cam: 'pedale', wait: 3 },
      { do: 'gear:3', say: ['Gangwechsel', 'Der Fahrer legt den 3. Gang ein.'], cam: 'pedale', wait: 1.5 },
      { do: ['release:clutch', 'driver:40'], say: ['Einkuppeln und beschleunigen', 'Einkuppeln startet die Regelung nicht. Die GRA bleibt in STANDBY, der Fahrer beschleunigt selbst auf 40 km/h.'], cam: 'tacho', wait: (s) => Math.abs(kmh(s) - 40) < 0.4 && Math.abs(s.veh.a) < 0.1, timeout: 20, min: 5 },
      { do: ['press:resume', 'driver:off'], say: ['Von Hand aktivieren', 'Bei 40 km/h drückt der Fahrer Pause/Resume. Die GRA ist wieder ACTIVE.'], cam: 'lenkrad', wait: 3.5 },
      { say: ['Neue Sollgeschwindigkeit', 'v_soll ist jetzt 40 km/h. Die früheren 33 km/h wurden nicht gespeichert.'], cam: 'tacho', wait: 4.5 },
    ],
  },
];
