- es soll in der Web UI drei Reiter geben:
  - Präsentation
  - Simulation
  - Anforderungsdokuemnt

- im Bereich Präsentation soll eine Präsentation mit statischen Folien aufgerufen werden können, die die Inhalte aus testat2_sw-design_presentation.md enthält
- Jede Überschrift stellt eine Folie dar; sollten es zu viele Punkte für eine Folie sein, können diese gerne unter derselben Überschrift auf zwei Folien aufgeteilt werden
- der Stil der Präsentation soll sich an schlichten reveal.js Layouts orientieren
- die Präsentation soll nicht automatisch durchlaufen sondern durch Klicken des Nutzers navigiert werden
- ein Klicken führt zur nächsten Folie; die Stichpunkte sollen nicht nach und nach durch Klicken erscheinen sondern alle auf einmal beim Folien-Wechsel erscheinen

- im Bereich Simulation soll die bisherige Fahrzeugsimulation weitgehend erhalten bleiben
- zu Beginn sollen die verschiedenen Systemkomponenten interaktiv gezeigt werden
- es soll zudem 3 Fahrszenarien geben, die interessante Anwendungsfälle der GRA zeigt
  - die 3 Szenarien sollen sein:
    - Anschalten der GRA auf ON über das Lenkrad, Aktivierung der GRA auf ACTIVE über den v_soll+-Taster am Lenkrad mit Einstellung der aktuellen Geschwindigkeit, Erhöhung und Minderung der Sollgeschwindigkeit
    - Versuch der Aktivierung der angeschaltenen GRA auf ACTIVE in einem Geschwindigkeitsbereich unter 30 km/h und Rückmeldung, dass die Aktivierungsbedingungen nicht erfüllt sind
    - Fahrt mit aktivierter GRA mit 120 km/h; anschließend kurzer Bremsprozess, um das Fahrzeug auf 100 km/h zu verzögern und Reaktivierung der GRA mit dem PAUSE/RESUME-Taster bei 100km/h um das Fahrzeug mit der GRA wieder auf die zuletzt gespeicherte Sollgeschwindigkeit von 120 km/h zu beschleunigen
- die Nutzer der Web UI sollen nach wie vor die Möglichkeit haben, die Simulation der GRA selbst zu benutzen
- die Simulation sollte jederzeit pausiert werden können vom User; hierfür reicht ein einfacher Pause und Play-Button in der Web UI

- im Bereich Anforderungsdokument soll lediglich das compilte PDF-Dokument Testat2_SW-Design.pdf in einem PDF-Reader angezeigt werden
