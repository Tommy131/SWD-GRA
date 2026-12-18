# GRA-Präsentation – 3D-Simulator und Live-Review

Praktikum Softwaredesign · Geschwindigkeitsregelanlage (GRA) für ein Fahrzeug mit Schaltgetriebe.

Die Webanwendung hat vier Bereiche:

| Bereich | Inhalt |
| --- | --- |
| **Präsentation** | Geführter 3D-Film (≈ 5 min, 14 Kapitel): Aufgabe → Systemarchitektur → drei Ebenen → Zustandsautomat → sechs Szenarien → Abdeckung → offene Fragen → QR-Code zum Review |
| **Simulator** | Selbst fahren: Lenkradtasten, Kupplung, Bremse, Gas und Gang. Zeigt live Zustand, Freigabe, alle Schnittstellensignale und welche Anforderung gerade wirkt |
| **Anforderungen** | HL / LL / SYS mit Rückverfolgbarkeit per Klick, Szenario-Abdeckung je Anforderung |
| **Review** | Rückmeldungen (Vollständigkeit / Überschneidung / Konflikt / Sonstiges) in Echtzeit, Zustimmung, Moderation, Export als Markdown-Protokoll, CSV oder JSON |

**Lokal vs. geteilt:** Die Simulation läuft nur im Browser jeder Person, Eingaben anderer wirken sich nicht auf die eigene Fahrt aus. Nur die Review-Rückmeldungen liegen auf dem Server. Dort werden alle Schreibzugriffe nacheinander abgearbeitet und atomar gespeichert. Deshalb können gleichzeitige Rückmeldungen sich nicht gegenseitig überschreiben.

## Einzige Quelle der Anforderungen

Alle Texte stammen aus `../GRA_Gruppenentwurf.md`. Nach jeder Änderung am Entwurf:

```bash
npm run build   # erzeugt public/data/requirements.json und kopiert three.js / qrcode nach public/vendor
npm test        # 14 Prüffälle, je Anforderung benannt
```

Die GRA-Logik steht in `public/js/gra-logic.js` und ist für Browser und Tests derselbe Code. Wenn sich eine Anforderung inhaltlich ändert, muss die Logik dort angepasst werden. Die Tests zeigen dann, was nicht mehr passt.

## Lokal starten

```bash
npm install
npm run build
ADMIN_TOKEN=geheim npm start          # http://localhost:8080
```

Unter Windows (PowerShell): `$env:ADMIN_TOKEN='geheim'; npm start`

## Auf dem Server

Voraussetzung: Node.js ≥ 20. Laufzeit-Abhängigkeiten gibt es keine: `server.js` und `public/` genügen, sobald `npm run build` gelaufen ist.

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `PORT` | Port | `8080` |
| `HOST` | Bind-Adresse | `0.0.0.0` |
| `ADMIN_TOKEN` | Token für die Moderation (Status, Entscheidung, Löschen). Leer = Moderation aus | – |
| `PUBLIC_URL` | Öffentliche Adresse für den QR-Code im Film, z. B. `https://gra.example.org` | Adresse im Browser |
| `DATA_DIR` | Ablage von `feedback.json` | `./data` |

**Mit Docker:**

```bash
docker build -t gra-praesentation .
docker run -d --name gra -p 8080:8080 -v gra-data:/app/data \
  -e ADMIN_TOKEN=geheim -e PUBLIC_URL=https://gra.example.org gra-praesentation
```

**Hinter nginx** (wichtig: Server-Sent Events nicht puffern):

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Connection '';
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_buffering off;
    proxy_read_timeout 1h;
}
```

## Im Review

1. Präsentation im Vollbild (`F`) abspielen oder das MP4 zeigen. Steuerung: Leertaste = Pause, ← / → = Kapitel.
2. Am Ende zeigt der Film einen QR-Code. Er führt direkt in den Simulator.
3. Unter **Review → Moderation** mit dem `ADMIN_TOKEN` anmelden, Rückmeldungen live mit Status und Entscheidung versehen.
4. **⬇ Protokoll (Markdown)** liefert das fertige Review-Protokoll für die Abgabe.

Die Rückmeldungen liegen in `data/feedback.json`. Zum Zurücksetzen vor dem echten Review den Server stoppen und die Datei löschen.

## Video neu aufnehmen

```bash
npm run video                    # → public/media/gra-praesentation.mp4 (1920×1080, 30 fps, ≈ 15 min Rechenzeit)
npm run video -- --url https://gra.example.org   # Adresse für den QR-Code im Schlusskapitel
npm run video -- --seconds 20    # kurze Probe
```

Die Aufnahme rechnet Bild für Bild (deterministisch) mit Microsoft Edge im Hintergrund (`--browser chrome` für Chrome) und kodiert mit ffmpeg.
Liegt das Video unter `public/media/`, bietet die Startseite der Präsentation es zum Download an.

## Fahrzeugmodell

Das Auto ist das glTF-Beispielmodell **„Car Concept“** der Khronos Group (`public/models/CarConcept.glb`, ≈ 12 MB),
lizenziert unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Es basiert auf einem gemeinfreien Modell von
Unity Fan. Quelle: <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept>.
Die Lizenz schließt Logos und Marken aus. Deshalb sind Kennzeichen, Lenkrad-Emblem und der Schriftzug auf den Reifenflanken
des Modells ausgeblendet. Lenkrad, Kombiinstrument, Pedale und Schalthebel sind eigene Teile, weil die Simulation sie bewegt.

## Annahmen der Simulation

Diese Annahmen stehen nicht in den Anforderungen und sind nur für die Darstellung nötig:

- Betrag von `a_soll`: proportional zur Abweichung (0,45 1/s), begrenzt auf −4 … +2 m/s². Die Anforderungen legen nur die Richtung fest (GRA-SYS-09). Die Obergrenze ist eine offene Frage.
- Bei kleinster Abweichung sendet die GRA mindestens ±1/16 m/s², damit die Richtung trotz Quantisierung stimmt.
- Fahrzeugmodell, Motor, Gänge und Fahrermodell sind vereinfacht.
- Die Anzeige stellt `v_soll = 0` als „– – –“ dar. Ob „leer“ und „0 km/h“ unterscheidbar sein müssen, ist eine offene Frage.

## Aufbau

```
server.js                 statischer Server + Review-API (SSE), ohne Abhängigkeiten
public/js/gra-logic.js    Funktionslogik (HL/LL/SYS) – liefert je Schritt die ausgelösten IDs
public/js/sim.js          Fahrzeugmodell, 10-ms-Zyklus, Szenario-Abspieler
public/js/scenarios.js    sechs Szenarien (Aktionen, Untertitel, Kamera)
public/js/scene3d.js      three.js-Bühne: Fahrzeug, Cockpit, Straße, Röntgenansicht
public/js/film.js         Kapitelfolge der Präsentation
public/js/review.js       Live-Review
tools/                    build-requirements, copy-vendor, record-video
test/                     Prüffälle je Anforderung
```
"# SWD-GRA" 
