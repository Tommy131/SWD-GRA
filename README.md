# GRA-Präsentation – 3D-Simulator und Live-Review

Praktikum Softwaredesign · Geschwindigkeitsregelanlage (GRA) für ein Fahrzeug mit Schaltgetriebe.

Welche Bereiche als Reiter erscheinen, legt die Variante fest. `entwurf` zeigt alle fünf:

| Bereich | Inhalt |
| --- | --- |
| **Präsentation** | Geführter 3D-Film (≈ 6 min, 15 Kapitel): Aufgabe → Systemarchitektur → Aufbau der Anforderungen → Zustandsautomat → Szenarien → Abdeckung → offene Punkte → QR-Code zum Review |
| **Folien** | Foliensatz zum Selbstvortragen: von Hand blättern, Texte, Layout, Bilder und Notizen im Browser bearbeiten, Referentenansicht |
| **Simulator** | Selbst fahren: Lenkradtasten, Kupplung, Bremse, Gas und Gang. Zeigt live Zustand, Aktivierungsbedingung, alle Schnittstellensignale und welche Anforderung gerade wirkt |
| **Anforderungen** | Alle Anforderungen der Variante mit Verknüpfungen per Klick, Szenario-Abdeckung je Anforderung |
| **Review** | Rückmeldungen (Vollständigkeit / Überschneidung / Konflikt / Sonstiges) in Echtzeit, Zustimmung, Moderation, Export als Markdown-Protokoll, CSV oder JSON |

`testat2` hat nach [docs/anweisungen_struktur_presentation.md](docs/anweisungen_struktur_presentation.md) drei Reiter:

| Reiter | Inhalt |
| --- | --- |
| **Präsentation** | Schlichte Folien mit den Inhalten aus `docs/testat2_sw-design_presentation.md`. Ein Klick auf die Folie blättert weiter, mit animiertem Übergang; der Inhalt erscheint dabei auf einmal |
| **Simulation** | Rundgang durch die Systemkomponenten, drei Fahrszenarien, freies Fahren |
| **Anforderungsdokument** | `docs/Testat2_SW-Design.pdf` im PDF-Betrachter des Browsers |

### Einblicke

Online: <https://study.owoserver.com/gra/> (Reiter **Präsentation** nur nach Anmeldung)

| Präsentation | Simulation |
| --- | --- |
| ![Titelfolie der Präsentation](docs/bilder/praesentation-titel.webp) | ![Simulation: Szenario 3, PAUSE/RESUME setzt mit 120 km/h fort](docs/bilder/simulation.webp) |
| ![Folie mit der Zustandstabelle OFF / STANDBY / ACTIVE](docs/bilder/praesentation-zustaende.webp) | ![Vorführung: animierter Zustandsautomat](docs/bilder/vorfuehrung.webp) |

**Lokal vs. geteilt:** Die Simulation läuft nur im Browser jeder Person, Eingaben anderer wirken sich nicht auf die eigene Fahrt aus. Nur die Review-Rückmeldungen und die bearbeiteten Folien liegen auf dem Server. Dort werden alle Schreibzugriffe nacheinander abgearbeitet und atomar gespeichert. Deshalb können gleichzeitige Rückmeldungen sich nicht gegenseitig überschreiben.

## Zwei Varianten, eine Codebasis

| Zweig | Variante | Anforderungen |
| --- | --- | --- |
| `main` | `entwurf` | eigener Entwurf mit den Ebenen HL, LL und SYS (31 Anforderungen) |
| `anforderungen-testat2` | `testat2` | Dokument der Gruppe, `docs/Testat2_SW-Design.md` (36 Anforderungen) |

Alles, was von den Anforderungen abhängt (Logik, Szenarien, Texte, Folien), liegt in `public/varianten/<name>/`. Der
übrige Code ist für beide gleich. Die Zweige unterscheiden sich **nur in `public/js/variante.js`**. Wie man mit beiden
Zweigen arbeitet, steht in [public/varianten/README.md](public/varianten/README.md).

```bash
npm run build   # liest docs/Testat2_SW-Design.md neu ein, kopiert das PDF und three.js / qrcode nach public/
npm test        # prüft immer beide Varianten
```

Ändert sich eine Anforderung inhaltlich, muss `gra-logic.js` der Variante angepasst werden. Nach einer Parameteränderung
in `testat2` außerdem `PARAMS_CRC` (HLRR-007). Das Dokument der Gruppe enthält keine Verweise zwischen den Anforderungen;
die Verknüpfungen in `testat2/zuordnung.json` sind eine Ergänzung dieser Präsentation.

Nach einer Änderung an `docs/testat2_sw-design_presentation.md` die Folien in `testat2/folien.json` von Hand anpassen.
`npm test` meldet, wenn die Überschriften nicht mehr übereinstimmen. Das PDF muss zum Markdown passen, es wird nicht daraus erzeugt.

## Ton

Präsentation und Simulator erzeugen Fahrgeräusche live im Browser (Web Audio, keine Audiodateien): Motor aus Drehzahl und Last (jeder Zylinder zündet einzeln, mit Auspuff- und Schalldämpfermodell), Anlasser, Roll- und Windgeräusch, Bremse, Gangwechsel, Taster sowie Töne bei Zustandswechsel, wirkungslosem Taster und Störung. Ein/Aus mit `M` oder dem Lautsprecher oben rechts, daneben die Lautstärke. In erklärenden Kapiteln ist der Ton leiser. Browser erlauben Ton erst nach dem ersten Klick oder Tastendruck. Der Motorklang braucht HTTPS oder `localhost` (AudioWorklet), die übrigen Geräusche nicht. Das mit `npm run video` aufgenommene Video hat keinen Ton.

## Folien vortragen und bearbeiten

| Taste | Wirkung |
| --- | --- |
| → / ↓ / Bild ab / Leertaste | nächste Folie (auch Presenter-Fernbedienung) |
| ← / ↑ / Bild auf | vorige Folie |
| `F` | Vollbild |
| `N` / `P` | Notizen einblenden / Referentenansicht in eigenem Fenster |
| `E` | Bearbeiten |

Beim Blättern laufen automatisch ein Übergang (Lichtstreifen, Würfel, Zoom, Schieben, Wenden, Überblenden) und der Aufbau des Inhalts. Beides ist je Folie wählbar oder abschaltbar. Ist im Betriebssystem „Bewegung reduzieren“ aktiv, entfallen die Effekte.

Zum Bearbeiten mit dem `ADMIN_TOKEN` anmelden. Änderungen bleiben als Entwurf im eigenen Browser, bis **Speichern** sie für alle bereitstellt. Hat inzwischen jemand anderes gespeichert, wird nichts überschrieben, sondern nachgefragt. Notizen sind nicht geheim: Wer die Seite öffnen kann, kann sie einblenden.

Gespeichert wird in `data/folien-<variante>.json` auf dem jeweiligen Server (die vorige Fassung als `.bak`), **nicht** im Git-Repository. Um eine Fassung mit der Gruppe zu teilen: **Exportieren** und die Datei als `public/varianten/<variante>/folien.json` einchecken. Eine bereits gespeicherte Fassung hat auf dem Server Vorrang, bis dort **Standardfassung** gewählt wird.

## Lokal starten

```bash
npm install
npm run build
ADMIN_TOKEN=geheim npm start          # http://localhost:8080
```

Unter Windows (PowerShell): `$env:ADMIN_TOKEN='geheim'; npm start`

## Mit einem Befehl öffentlich (Cloudflare Tunnel)

Für den Vortrag oder zum Teilen mit der Gruppe, ohne eigenen Server und ohne Cloudflare-Konto:

```bash
./tools/tunnel.sh                  # Linux, macOS
```

Unter Windows: Doppelklick auf `tools\tunnel.cmd` (oder `powershell -ExecutionPolicy Bypass -File tools\tunnel.ps1`).

Das Skript installiert bei Bedarf die Abhängigkeiten, führt `npm run build` aus, lädt beim ersten Mal `cloudflared` aus den offiziellen Cloudflare-Releases nach `.tools/`, startet den Server nur lokal (`127.0.0.1`) und gibt eine zufällige Adresse `https://….trycloudflare.com` aus. Sie gilt, bis das Fenster mit Strg+C geschlossen wird; beim nächsten Start gibt es eine neue. Der Rechner muss so lange laufen.

- Ohne `ADMIN_TOKEN` kann man öffentlich nur ansehen (empfohlen). Zum Speichern von Folien: `ADMIN_TOKEN=… ./tools/tunnel.sh` bzw. vorher `$env:ADMIN_TOKEN='…'` in PowerShell, mit einem nicht erratbaren Wert.
- Anderer Port: `PORT=8090 ./tools/tunnel.sh` bzw. `tools\tunnel.ps1 -Port 8090`.
- Es gelten die Folien aus `data/` dieses Rechners, falls dort welche gespeichert wurden.

## GitHub Pages (nur ansehen)

<https://tommy131.github.io/SWD-GRA/> zeigt Präsentation, Simulation, Vorführung und Anforderungsdokument der Gruppe als rein statische Seite, ohne Anmeldung. Die Folien lassen sich dort nur ansehen: Bearbeiten, Referentenansicht und Live-Review brauchen den Server. Vortragsnotizen und Namen werden nicht mit veröffentlicht.

`.github/workflows/pages.yml` testet, baut und veröffentlicht bei jedem Push auf `anforderungen-testat2`. Lokal bauen: `npm run build && npm run build:pages` → `dist-pages/`.

## Auf dem Server

Voraussetzung: Node.js ≥ 20. Laufzeit-Abhängigkeiten gibt es keine: `server.js` und `public/` genügen, sobald `npm run build` gelaufen ist.

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `PORT` | Port | `8080` |
| `HOST` | Bind-Adresse | `0.0.0.0` |
| `ADMIN_TOKEN` | Token für die Moderation (Status, Entscheidung, Löschen). Leer = Moderation aus | – |
| `PUBLIC_URL` | Öffentliche Adresse für den QR-Code im Film, z. B. `https://gra.example.org` | Adresse im Browser |
| `DATA_DIR` | Ablage von Rückmeldungen und Folien | `./data` |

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

Die Rückmeldungen liegen in `data/feedback-<variante>.json`. Zum Zurücksetzen vor dem echten Review den Server stoppen und die Datei löschen.

## Video neu aufnehmen

```bash
npm run video                    # → public/media/gra-praesentation.mp4 (1920×1080, 30 fps, ≈ 15 min Rechenzeit)
npm run video -- --url https://gra.example.org   # Adresse für den QR-Code im Schlusskapitel
npm run video -- --seconds 20    # kurze Probe
```

Die Aufnahme rechnet Bild für Bild (deterministisch) mit Microsoft Edge im Hintergrund (`--browser chrome` für Chrome) und kodiert mit ffmpeg.
Liegt das Video unter `public/media/`, bietet die Startseite der Präsentation es zum Download an.

## Fahrzeugmodell

Das Auto ist das glTF-Beispielmodell **„Car Concept“** von Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH
(`public/models/CarConcept.glb`, ≈ 12 MB), veröffentlicht von der Khronos Group und
lizenziert unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Es basiert auf einem gemeinfreien Modell von
Unity Fan. Quelle: <https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept>.
Die Lizenz schließt Logos und Marken aus. Deshalb sind Kennzeichen, Lenkrad-Emblem und der Schriftzug auf den Reifenflanken
des Modells ausgeblendet. Lenkrad, Kombiinstrument, Pedale und Schalthebel sind eigene Teile, weil die Simulation sie bewegt.

Alle fremden Bestandteile mit Quelle, Lizenz und Prüfsumme: [docs/QUELLEN.md](docs/QUELLEN.md).

## Annahmen der Simulation

Diese Annahmen stehen nicht in den Anforderungen und sind nur für die Darstellung nötig.

Beide Varianten:

- Betrag von `a_soll`: proportional zur Abweichung (0,45 1/s), höchstens +2 m/s², mindestens 1/16 m/s².
- Fahrzeugmodell, Motor, Gänge und Fahrermodell sind vereinfacht.

Variante `entwurf`:

- `a_soll` reicht bis −4 m/s². Die Motorbremse setzt davon höchstens 1,5 m/s² um.
- Die Anzeige stellt `v_soll = 0` als „– – –“ dar.

Variante `testat2`:

- Ist `v_ist` ≥ `v_soll`, sendet die GRA 0 und das Fahrzeug rollt aus (HLFR-009 fordert nur Beschleunigung).
- Beim Aktivieren wird `v_soll` auf ganze km/h gerundet. Datentypen (uint16, int8, uint8) sind angenommen, das Dokument legt keine fest.
- Ein Schritt über 30 oder 200 km/h hinaus endet auf der Grenze.
- Verlässt `v_ist` in *ACTIVE* den Bereich 30–200 km/h, bleibt die GRA aktiv.
- Beim Pausieren bleibt die Sollgeschwindigkeit gespeichert und wird in *STANDBY* angezeigt; beim Ausschalten wird sie verworfen (Tacho „– – –“).
- `PAUSE/RESUME` in *STANDBY* ohne gespeicherte Sollgeschwindigkeit (erstes Aktivieren nach dem Einschalten) bleibt ohne Wirkung; dafür `v_soll+` oder `v_soll−`.
- Taster wirken nur beim Drücken (0 → 1). Bei mehreren gleichzeitig gilt ON/OFF vor PAUSE/RESUME vor `v_soll±`; `v_soll+` und `v_soll−` zusammen heben sich auf.
- Ein Signalausfall wird im nächsten 10-ms-Zyklus erkannt. Solange er besteht, bleibt die GRA gesperrt.
- Die Zeiten (HLPR) und die MTBF (HLRR-001) weist die Simulation nicht nach.

## Aufbau

```
server.js                 statischer Server + Review-API (SSE), ohne Abhängigkeiten
public/js/folien.js       Folien: Blättern, Bearbeiten, Speichern
public/js/folie.js        Darstellung einer Folie und Textauszeichnung
public/js/folien-modell.js  Datenmodell, auch vom Server zur Prüfung benutzt
public/js/folien-effekte.js  Übergänge und Aufbau der Folien
public/js/sound.js        Fahrgeräusche und GRA-Töne
public/js/motor-worklet.js  Motormodell (Audio-Thread)
public/js/statisch.js     Schalter für die statische Fassung (GitHub Pages)
public/js/variante.js     wählt die Variante (einziger Unterschied der Zweige)
public/varianten/         Logik, Szenarien, Texte und Daten je Variante
public/js/sim.js          Fahrzeugmodell, 10-ms-Zyklus, Szenario-Abspieler
public/js/scene3d.js      three.js-Bühne: Fahrzeug, Cockpit, Straße, Röntgenansicht
public/js/film.js         Kapitelfolge der Präsentation
public/js/review.js       Live-Review
tools/                    build-requirements, copy-vendor, build-pages, record-video
test/                     Prüffälle je Anforderung
```
"# SWD-GRA" 
