# Lernapp

Lernkarten für Schule und Studium als Web-App für Handy und PC. Funktioniert offline und lässt sich wie eine App installieren.

- **Fächer** mit eigener Farbe
- **Klassenarbeiten** pro Fach mit Datum und Thema, Karten lassen sich ihnen zuordnen
- **Drei Kartenarten:** Frage → Antwort aufdecken, Frage → Tipp, reine Text-/Wortkarte
- **Bilder und Formeln** (LaTeX über KaTeX, z. B. `$x^2$`)
- **Lernmodus** mit „Gewusst / Nicht gewusst“ nach jeder Karte; nicht gewusste Karten kommen zuerst und am Ende der Runde nochmal
- Tastatur am PC: Leertaste = aufdecken, ← = nicht gewusst, → = gewusst, T = Tipp

## Installieren
1. Settings → Pages → Branch `main` / `(root)` → Save.
2. iPhone: Pages-Link in Safari öffnen → Teilen → „Zum Home-Bildschirm“.
   PC: in Chrome/Edge auf das Installieren-Symbol in der Adressleiste klicken.

## Updates
Nach jeder Änderung an App-Dateien (`index.html`, `app.js`, `app.css`, `icons/`, `vendor/`) `VERSION` in `sw.js` hochzählen (z. B. `lernapp-v2`).
Änderungen an Karten in `data/` brauchen **kein** Hochzählen: die App lädt sie bei jedem Start frisch.

## Wo die Daten liegen
| Was | Wo | Wird überschrieben? |
|---|---|---|
| Karten von Claude | `data/*.json` im Repo | ja, bei jedem Commit |
| Eigene Karten aus der App | im Browser (IndexedDB) | nein |
| Lernstand (gewusst/nicht gewusst) | im Browser (IndexedDB) | nein |

Der Lernstand hängt an `Fach-id` + `Karten-id`. Deshalb **ids nie ändern oder wiederverwenden**, sonst geht der Stand dieser Karte verloren.

## Datenformat (für Claude)

`data/faecher.json` listet die Fach-Dateien. Für ein neues Fach Datei anlegen und hier eintragen:

```json
{ "files": ["mathe.json", "englisch.json"] }
```

Eine Fach-Datei, z. B. `data/mathe.json`:

```json
{
  "id": "mathe",
  "name": "Mathe",
  "color": "#3b82f6",
  "exams": [
    { "id": "ka2", "title": "2. Klassenarbeit", "date": "2027-02-14", "topic": "Quadratische Funktionen" }
  ],
  "cards": [
    { "id": "m001", "type": "qa",   "front": "Scheitelpunktform?", "back": "$f(x) = a(x-d)^2 + e$", "exams": ["ka2"] },
    { "id": "m002", "type": "hint", "front": "Löse $x^2 - 5x + 6 = 0$", "hint": "Satz von Vieta: Zahlen mit Summe 5 und Produkt 6." },
    { "id": "m003", "type": "text", "front": "Diskriminante" },
    { "id": "m004", "type": "qa",   "front": "Was zeigt das Bild?", "image": "img/mathe/parabel.png", "back": "Eine nach unten geöffnete Parabel", "hint": "Achte auf das Vorzeichen von a." }
  ]
}
```

Felder:
- Fach: `id` (fest, klein, ohne Leerzeichen), `name`, `color` (Hex, optional)
- Klassenarbeit: `id` (eindeutig im Fach), `title`, `date` (`JJJJ-MM-TT`), `topic`
- Karte: `id` (eindeutig im Fach, nie ändern), `type`:
  - `qa`: `front` (Frage) + `back` (Antwort), optional `hint`, `image`, `backImage`
  - `explain` (optional bei `qa` und `hint`): ausführliche Erklärung mit allgemeiner Formel und Rechenweg, erscheint unter der Antwort bzw. dem Tipp
  - `hint`: `front` (Frage) + `hint` (Tipp), optional `image`
  - `text`: nur `front` (Text oder Wort), optional `image`
- `exams`: Liste von Klassenarbeits-ids aus demselben Fach (optional)
- Text: Zeilenumbrüche mit `\n`, fett mit `**…**`, Formeln mit `$…$` oder abgesetzt `$$…$$` (in JSON Backslashes verdoppeln: `\\frac`)
- Bilder: Pfad relativ zu `data/`, z. B. `img/mathe/parabel.png`, oder eine volle URL

Eigene Karten aus der App lassen sich unter **Mehr → Eigene Karten exportieren** im selben Format ausgeben und können so ins Repo übernommen werden.
