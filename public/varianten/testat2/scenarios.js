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
      { do: ['press:plus', 'driver:off'], say: ['Aktivieren', 'v_soll+ startet die Regelung (ACTIVE). Die aktuelle Geschwindigkeit wird zur Sollgeschwindigkeit: 80 km/h.'], cam: 'tacho', wait: 5 },
      { do: 'press:plus', say: ['Sollgeschwindigkeit erhöhen', 'Erst in ACTIVE ändert v_soll+ den Sollwert: jeder Druck um 5 km/h. Nach zwei Drücken sind es 90 km/h.'], cam: 'lenkrad', wait: 1.4 },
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
    title: 'Bremsen und mit PAUSE/RESUME fortsetzen',
    kurz: 'Bei 120 km/h kurz auf 100 km/h bremsen, PAUSE/RESUME beschleunigt wieder auf die gespeicherten 120 km/h',
    start: { kmh: 120, gear: 6, driver: 120 },
    cam: 'fahrer',
    steps: [
      { do: 'press:switchFn', say: ['Ausgangslage', 'Fahrt mit 120 km/h. Die GRA wird eingeschaltet …'], cam: 'fahrer', wait: 1.8 },
      { do: ['press:plus', 'driver:off'], say: ['Ausgangslage', '… und mit v_soll+ aktiviert: Sie regelt auf 120 km/h (ACTIVE).'], cam: 'tacho', wait: 4 },
      { do: 'hold:brake', say: ['Bremsen', 'Der Fahrer bremst kurz. Die GRA pausiert (STANDBY) und speichert die Sollgeschwindigkeit von 120 km/h.'], cam: 'pedale', wait: (s) => kmh(s) <= 100.5, timeout: 12, min: 1 },
      { do: ['release:brake', 'driver:100'], say: ['Bremse lösen', 'Das Fahrzeug fährt jetzt 100 km/h. Die GRA bleibt in STANDBY, im Tacho steht weiter die gespeicherte Sollgeschwindigkeit.'], cam: 'tacho', wait: 4 },
      { do: ['press:resume', 'driver:off'], say: ['Fortsetzen', 'Bei 100 km/h drückt der Fahrer PAUSE/RESUME. Die GRA ist wieder ACTIVE – mit der gespeicherten Sollgeschwindigkeit 120 km/h.'], cam: 'lenkrad', wait: 3.5 },
      { say: ['Zurück auf 120 km/h', 'v_ist liegt unter v_soll: Die GRA fordert Beschleunigung an, bis wieder 120 km/h erreicht sind.'], cam: 'system', wait: (s) => kmh(s) >= 119.5, timeout: 30, min: 4 },
      { say: ['Geschwindigkeit halten', 'Die GRA hält wieder 120 km/h.'], cam: 'tacho', wait: 3.5 },
    ],
  },
];
