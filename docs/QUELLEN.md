# Quellen und Lizenzen

Alle fremden Bestandteile der Präsentation mit Herkunft, Urheber, Lizenz und Prüfsumme bzw. Version. Stand: 22.12.2026.
`test/quellen.test.mjs` prüft, dass jede Mediendatei und jede npm-Abhängigkeit hier steht und die Angaben noch stimmen.

## Fremde Assets

### 3D-Fahrzeugmodell „Car Concept“

| | |
| --- | --- |
| Datei | `public/models/CarConcept.glb` (11 778 688 Bytes, enthält 14 PNG-Texturen) |
| Urheber | Eric Chadwick (Modell und Texturen), © 2024 Darmstadt Graphics Group GmbH |
| Lizenz | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (`CC-BY-4.0`), Logos und Marken ausgenommen |
| Quelle | [KhronosGroup/glTF-Sample-Assets, Models/CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/44b6f9bdb08a5b16e92b91857ec3c87de9401dfa/Models/CarConcept), Commit `44b6f9bdb08a5b16e92b91857ec3c87de9401dfa` |
| SHA-256 | `c272098089d78c5cd9fd9f24ff50ee8acf8d932c55f2d55fc10adb6c8998966b` |
| Git-Blob | `c0f38c989a78cc4ba63253b5338705e0afb0142f` (identisch mit der Datei im Khronos-Repository) |
| Änderungen | Die Datei ist unverändert. Zur Laufzeit blendet `public/js/scene3d.js` Kennzeichen, Lenkrad, Pedale und die Khronos-Marke auf den Reifenflanken aus und ergänzt eigene Teile. |

**Ausgangsmodell:** Laut Khronos-README beruht das Modell auf dem gemeinfreien
[FREE Concept Car 004 – public domain (CC0)](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e)
von Unity Fan (Sketchfab, 02.07.2023).
Hinweis: Der Titel dort nennt CC0, das Lizenzfeld von Sketchfab dagegen „Free Standard“ (abgerufen am 22.12.2026).
Wir verwenden nur die Khronos-Fassung unter CC BY 4.0, nicht die Originaldatei.

### GitHub-Symbol

| | |
| --- | --- |
| Verwendung | `GITHUB_SVG` in `public/js/ui.js` (QR-Code am Schluss) und Kopfzeile in `public/index.html` |
| Urheber | GitHub Inc. |
| Lizenz | MIT (Zeichnung), siehe unten. Das Logo bleibt eine Marke von GitHub; wir kennzeichnen damit nur den Link zum Repository. |
| Quelle | [primer/octicons, `icons/mark-github-16.svg`, v17.0.0](https://github.com/primer/octicons/blob/v17.0.0/icons/mark-github-16.svg) (Pfad identisch) |

## Bibliotheken

Genaue Fassungen mit Prüfsummen (`integrity`) stehen in `package-lock.json`. `npm run build` kopiert die Dateien unverändert nach `public/vendor/`.

| Paket | Version | Urheber | Lizenz | Quelle | Verwendung |
| --- | --- | --- | --- | --- | --- |
| `three` | 0.187.0 | three.js authors | MIT | [mrdoob/three.js](https://github.com/mrdoob/three.js) | 3D-Darstellung, Himmel (`Sky.js`), glTF-Lader |
| `qrcode-generator` | 2.0.4 | Kazuhiko Arase | MIT | [kazuhikoarase/qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | QR-Codes |
| `playwright-core` | 1.66.1 | Microsoft Corporation | Apache-2.0 | [microsoft/playwright](https://github.com/microsoft/playwright) | nur Werkzeug für die Videoaufnahme, wird nicht ausgeliefert |

„QR Code“ ist eine eingetragene Marke der DENSO WAVE INCORPORATED.

## Im Projekt selbst erzeugt (keine fremden Dateien)

| Bestandteil | Herkunft |
| --- | --- |
| Lenkrad, Kombiinstrument, Pedale, Schalthebel | Code in `public/js/scene3d.js`, `public/js/cluster.js` |
| Straße, Bäume, Landschaft und ihre Texturen | Code in `public/js/scene3d.js` (Canvas) |
| Motor-, Fahr- und Signalgeräusche | Code in `public/js/sound.js`, `public/js/motor-worklet.js` (Web Audio, keine Audiodateien) |
| Feuerwerk, Sternenhimmel, Diagramme | Code in `public/js/` und `public/css/` |
| `public/favicon.svg` | eigenes Symbol |
| `docs/bilder/praesentation-titel.webp`, `docs/bilder/praesentation-zustaende.webp`, `docs/bilder/simulation.webp`, `docs/bilder/vorfuehrung.webp` | Bildschirmfotos dieses Projekts; zwei davon zeigen das Modell „Car Concept“ (CC BY 4.0, siehe oben) |
| `docs/Testat2_SW-Design.pdf` | eigenes Anforderungsdokument der Gruppe |

Bei Animationen und Gestaltung haben LLMs unterstützt (siehe Folie „Methodik und KI-Nutzung“).

Schriften werden nicht mitgeliefert: Die Seite nutzt die auf dem Gerät installierten Systemschriften.

## MIT-Lizenztext

Gilt für three.js (Copyright © 2010-2026 three.js authors), QR Code Generator for JavaScript (Copyright (c) 2009 Kazuhiko Arase)
und Octicons (Copyright (c) GitHub Inc.):

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
