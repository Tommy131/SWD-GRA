# Varianten

Eine Codebasis, mehrere Anforderungsdokumente. Alles, was von den Anforderungen abhängt, liegt hier in einem Ordner je
Variante. Der übrige Code (3D-Szene, Ton, Folien, Film, Review, Server) ist für alle gleich.

| Ordner | Anforderungen | Zweig |
| --- | --- | --- |
| `entwurf` | eigener Entwurf mit den Ebenen HL, LL und SYS | `main` |
| `testat2` | Dokument der Gruppe, `docs/Testat2_SW-Design.md` | `anforderungen-testat2` |

Welche Variante läuft, steht in einer Zeile in `public/js/variante.js`. **Nur diese Datei unterscheidet die Zweige.**

## Arbeiten mit zwei Zweigen

Änderungen immer auf `main` machen und danach übernehmen, auch wenn sie nur `varianten/testat2` betreffen:

```bash
git switch anforderungen-testat2 && git merge main
```

`variante.js` bleibt dabei unverändert, solange sie auf `main` nicht angefasst wird. `npm test` prüft auf jedem Zweig beide
Varianten.

## Inhalt eines Ordners

| Datei | Inhalt |
| --- | --- |
| `gra-logic.js` | Zustandslogik: `createGra`, `step`, `MODE`, `BUTTONS`, `SIGNAL`, `SOURCES`, `CYCLE_MS`, `kmhToRaw` |
| `scenarios.js` | Szenarien für Film und Simulator |
| `index.js` | Reiter (`REITER`), PDF (`DOKUMENT`), Folienstil (`FOLIEN_STIL`), Rundgang (`KOMPONENTEN`), Beschriftungen, Anforderungsarten, Zustandsautomat, Filmtexte, Use-Cases |
| `requirements.json` | Anforderungen |
| `praesentation.json` | Gruppe, Adresse, offene Punkte |
| `folien.json` | mitgelieferter Foliensatz |

`step()` liefert `{ outputs, allowed, ready, events, active }`. `outputs` enthält mindestens `aSollRaw`, `aSoll`,
`funktionAktiv`, `statusOn`, `statusActive` und `vSollDisplay`.
