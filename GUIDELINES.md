# GUIDELINES.md

Einheitliche Entwicklungs-, Stil- und Dokumentationsrichtlinien für **Its me**.

## 1. Allgemeine Grundsätze

- **Klarheit vor Kürze:** Code und Dokumentation müssen für Menschen leicht lesbar und für Werkzeuge eindeutig prüfbar sein.
- **Kleine, fokussierte Einheiten:** Funktionen, Komponenten und Dateien bleiben überschaubar und erfüllen genau eine Aufgabe.
- **Keine versteckten Seiteneffekte:** Im Prototyp werden ausschließlich lokale Beispieldaten verwendet; es finden keine unerwarteten Netzwerkaufrufe, kein Tracking und keine persistente Speicherung von Chat-Eingaben statt.
- **Neutrale Vorlage, fiktive Beispiele:** Das Repository ist eine klonbare Vorlage. Texte, Beispieldaten, Tests und Dokumentation bleiben allgemein und fiktiv, damit jede Person die Vorlage klonen und mit eigenen Inhalten füllen kann. Persönliche Namen, echte Lebenslaufinhalte, private Kontaktdaten und maschinenspezifische Pfade gehören nicht ins Repository, Repository-Adressen stehen als Platzhalter (zum Beispiel `<owner>/Its_me`).
- **Eine Seiten-URL:** Neue Bereiche entstehen als Ansichten derselben Seite unter `/`, nicht als eigene Routen, Hash-Adressen oder weitere HTML-Dokumente. Inhalte, die ohne JavaScript lesbar sein sollen, gehören in das vorgerenderte HTML.
- **Deutsch in UI und Doku:** Sichtbare Oberflächentexte sowie die Projekt- und Konfigurationsdokumentation werden auf Deutsch verfasst. Technische Bezeichner (Symbole, Dateinamen im Code, CSS-Variablen) folgen den üblichen englischen TypeScript-/Web-Konventionen.

## 2. TypeScript

Die TypeScript-Konfiguration (`tsconfig.json`) erzwingt `"strict": true` und `"noEmit": true` auf Basis von `ES2022` und `react-jsx`.

- **Keine impliziten `any`-Typen:** Alle Funktionsparameter, Rückgabewerte komplexerer Funktionen und Datenstrukturen explizit typisieren. `any` vermeiden; wenn Typen unbekannt sind, `unknown` verwenden und sauber eingrenzen.
- **Null-Sicherheit:** Explizit auf `null` und `undefined` prüfen (wie in `src/main.tsx` beim Prüfen des Root-Elements). Keine ungeprüften `!`-Non-Null-Assertions einsetzen.
- **Benennung:**
  - `PascalCase` für React-Komponenten, Interfaces und Type-Aliases
  - `camelCase` für Variablen, Funktionen und Props
  - `UPPER_SNAKE_CASE` für feste modulweite Konstanten
- **Imports:** Externe Pakete zuerst, danach interne Module und Stylesheets. Keine ungenutzten Imports belassen.

## 3. React-Komponenten

- **Funktionale Komponenten:** Ausschließlich Funktionskomponenten mit klaren, typisierten Props (`interface` oder `type`).
- **Zustand lokal und nachvollziehbar halten:** Zustand so nah wie möglich an der nutzenden Komponente halten; abgeleitete Werte direkt berechnen statt redundant im State zu speichern.
- **Semantisches HTML und Barrierefreiheit:**
  - Korrekte Elemente nutzen (`<header>`, `<nav>`, `<main>`, `<aside>`, `<button>` statt klickbarer `<div>`s).
  - Sichtbare Fokus-Zustände für Tastaturnavigation erhalten.
  - Aussagekräftige `aria-label`-Attribute für reine Icon-Schaltflächen (z. B. Senden-Knopf, Schließen-Knopf im Quellenpanel) setzen.

## 4. CSS und Responsivität

- **Container Queries und CSS Custom Properties:** Layout-Anpassungen am Chat- und Kartenraster folgen dem Entwurf mittels Container Queries (`container-type: inline-size`) und zentralen CSS-Variablen (siehe [DESIGN.md](./DESIGN.md)).
- **Kein externes Nachladen zur Laufzeit:** Schriftarten (`Outfit`, `Geist Mono`) werden aus dem eigenen Build ausgeliefert, nicht über externe CDN-Links. Schriften werden nur über `--font-sans` und `--font-mono` gesetzt (siehe [DESIGN.md](./DESIGN.md), Abschnitt 3).
- **Nur Dark Mode (erste Ausbaustufe):** Alle Farben über die definierten Dark-Mode-Tokens referenzieren statt feste Hex-Werte über Komponenten zu verstreuen.

## 5. Kommentare und Dokumentation

- **Warum statt Was:** Inline-Kommentare erklären nicht, *was* der Code tut, sondern *warum* eine bestimmte Entscheidung getroffen wurde (z. B. ein Workaround oder eine bewusste Einschränkung).
- **TypeDoc für exportierte Schnittstellen:** Exportierte Hilfsfunktionen, Datenmodelle und Komponenten-Props erhalten einen knappen TypeDoc-Kommentar (`/** … */`), wenn ihr Zweck nicht bereits aus dem Namen eindeutig hervorgeht.
- **Dokumentation aktuell halten:** Jede Änderung an Build-Skripten, Abhängigkeiten, CI-Prüfungen oder Deployment-Regeln muss in [docs/Konfiguration.md](./docs/Konfiguration.md) dokumentiert werden.

## 6. Qualitätssicherung

Vor jedem Commit die Installation und die Projektprüfungen ausführen.
1. `bun ci` installiert sauber anhand von `bun.lock`.
2. `bun run lint` prüft Anwendungs- und Testcode.
3. `bun run check` führt die TypeScript-Typprüfung aus.
4. `bun run test:frontend` führt die Unit- und Komponententests aus. `bun run coverage` misst Frontend und Backend getrennt und verlangt je Bereich 100 % für Anweisungen, Verzweigungen, Funktionen und Zeilen.
5. `bun run build` erzeugt das statische Bundle in `dist/` und rendert die Startseite in `dist/index.html` vor.
6. Bei Änderungen an der Oberfläche prüft `bun run test:e2e` die wichtigsten Nutzerwege im Browser auf allen vier Zielgrößen. Bei Änderungen an Backend oder Infrastruktur prüft `docker compose run --rm backend bun test ./server` die Integration mit einer leeren Qdrant-Instanz.
7. Keine generierten Artefakte (`dist/`, `coverage/`, `test-results/`, `node_modules/`, `.vercel/`) und keine lokalen Daten (`.env`, `data/`, JSONL-Dateien, Snapshots, Qdrant-Datenspeicher) werden eingecheckt.

### Tests mitpflegen

Bei jeder Funktionsänderung und jeder Fehlerkorrektur gilt dauerhaft:
- Tests im selben Commit mitpflegen. Neue oder geänderte Wege bekommen Tests, eine Fehlerkorrektur bekommt einen Test, der ohne sie scheitert.
- Die Fehlerursache beheben. Tests, Schwellen und Ausnahmen werden nicht aufgeweicht, um eine Prüfung zu bestehen. Neue Ausnahmen von der Abdeckung brauchen eine Begründung in [docs/Tests.md](./docs/Tests.md).
- Auf dem finalen Stand die vollständigen relevanten Prüfungen erneut ausführen, auch wenn vorher nur ein Teil geändert wurde.

## 7. Verbot von Ticket- und Planungsreferenzen

Ticketnamen, Ticketnummern, Epic-Bezeichnungen, Meilenstein-IDs und sonstige interne Planungsnummern dürfen **niemals** in der Dokumentation, im Quellcode, in Kommentaren, in Tests, in UI-Texten oder in Commit-Nachrichten auftauchen.

Beispiele für unzulässige Bezüge:
- Projekt-Schlüssel mit laufender Nummer (in jeder Schreibweise, mit Bindestrich, Unterstrich oder Leerzeichen)
- Formulierungen wie „siehe Ticket …“, „gemäß Epic …“ oder „umgesetzt in Arbeitspaket …“

Alle Regeln, Konfigurationen und Architekturentscheidungen werden direkt und eigenständig so beschrieben, dass sie ohne Zugang zu einem Planungssystem vollständig verständlich sind.
