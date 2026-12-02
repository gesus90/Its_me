# Konfiguration und Betrieb

Dokumentation der technischen Konfiguration für **HomePage** (Stand: statischer Prototyp).

## 1. Paketmanager und Skripte (`package.json`)

Das Projekt nutzt **Bun `1.4.5`** (`packageManager: "bun@1.4.5"`) als Paketmanager, Entwicklungsserver und Bundler sowie **React `19.3.1`** und **TypeScript `6.0.3`**.

| Skript | Befehl | Zweck |
| :--- | :--- | :--- |
| `dev` | `bun ./index.html --port=4173 --host=127.0.0.1` | Startet den lokalen Entwicklungsserver unter `http://127.0.0.1:4173` |
| `lint` | `bun --bun eslint src tests scripts` | Prüft Anwendungs- und Testcode mit der empfohlenen TypeScript-ESLint-Konfiguration |
| `check` | `tsc --noEmit` | Führt die strenge TypeScript-Typprüfung ohne Dateiausgabe aus |
| `test:frontend` | `bun test ./tests` | Testet Einstiegspunkt, vorgerendertes HTML und dessen Übernahme durch React, Chat-Oberfläche, Navigation, Erfahrungen, Demo-Zustände, Beispieldaten, Unabhängigkeit vom Backend, Schriften, Vorladeangaben, Typografie und Stylesheet-Regeln in Happy DOM. Der Pfad beginnt mit `./`, damit Bun ihn als Verzeichnis liest. Ohne `./` behandelt Bun `tests` als Namensfilter und führt auch Testdateien aus verschachtelten Arbeitsverzeichnissen aus, deren Pfad `tests` enthält, etwa aus einem zweiten Git-Worktree im Repository |
| `coverage` | `bun run test:frontend --coverage && bun scripts/check-coverage.mjs` | Erzeugt `coverage/lcov.info` und prüft, dass alle ausführbaren Dateien unter `src/` enthalten sind und vollständige Zeilen-, Funktions- und, sofern ausgewiesen, Zweigabdeckung erreichen |
| `build` | `bun build ./index.html --outdir=dist --minify --define 'process.env.NODE_ENV="production"' && bun scripts/prerender.mjs` | Erzeugt den minifizierten statischen Build im Verzeichnis `dist/`, rendert die Startseite in `dist/index.html` vor (Abschnitt 2) und lässt das Stylesheet auf die vorgeladenen Schriftdateien verweisen (Abschnitt 5) |

Abhängigkeiten werden reproduzierbar anhand von `bun.lock` installiert:

```sh
bun ci
```

## 2. Statisches HTML und Single-Page-Anwendung

Die Website ist eine Single-Page-Anwendung mit der einzigen Seiten-URL `/`. Chat, Profil, Projekte, Erfahrungen und Kontakt sind Ansichten derselben Seite.

- **Bündeln:** `bun build ./index.html` bündelt `src/main.tsx` und `src/styles.css` mit gehashten Dateinamen und schreibt `dist/index.html` mit leerem Startpunkt `<div id="root"></div>`.
- **Vorrendern:** `scripts/prerender.mjs` ruft `renderStaticPage` aus `src/staticPage.tsx` auf. Die Funktion rendert die App mit `renderToString` aus `react-dom/server` und setzt das Markup in den Startpunkt von `dist/index.html` ein. Profil, Projekte, Erfahrungen und Kontakt stehen damit als Text im ausgelieferten HTML. Der Serverteil von React landet nicht im Browser-Bundle.
- **Prüfung im Build:** Das Skript bricht ab, wenn `dist/` außer `index.html` ein weiteres HTML-Dokument enthält, und `renderStaticPage` bricht ab, wenn das Dokument nicht genau einen leeren Startpunkt hat.
- **Schriften im Stylesheet:** Danach ersetzt das Skript die eingebetteten Schriften im Stylesheet durch Verweise auf die Schriftdateien im Build (Abschnitt 5).
- **Übernahme im Browser:** `src/main.tsx` übernimmt vorhandenes Markup mit `hydrateRoot` und macht die Seite interaktiv. Ist der Startpunkt leer, wie beim Entwicklungsserver (`bun run dev`), rendert es mit `createRoot`. Was vom Browser abhängt, folgt erst nach der Übernahme, etwa der erzwungene Demo-Zustand aus `?zustand=` in der Fußzeile. Bis dahin ist das Eingabefeld gesperrt, damit das Formular nicht ohne Skript abgeschickt wird.
- **Navigation:** Die Navigation wechselt nur den React-Zustand. Sie ändert weder Pfad noch Fragment und legt keine Einträge im Browserverlauf an. Nicht gewählte Ansichten blendet das Stylesheet mit `.view.off` aus.
- **Ohne JavaScript:** Die Regel `@media (scripting: none)` in `src/styles.css` zeigt alle Ansichten untereinander auf einer normal scrollenden Seite. Navigation, Beispielfragen, Eingabefeld, „Im Chat fragen“ und die Fähigkeitsauswahl entfallen, weil sie JavaScript brauchen. Gestaltung siehe [DESIGN.md](../DESIGN.md), Abschnitt 9.
- **Unabhängig vom Backend:** Build und Seite brauchen kein Backend und keinen Qdrant-Dienst. Es gibt beides derzeit nicht. Der Chat antwortet aus Demo-Daten im Browser. Ein Test in `tests/chat.test.ts` stellt sicher, dass der Code unter `src/` und `scripts/` keine Umgebungsvariablen liest und `package.json` weder ein Qdrant-Paket noch ein Skript für Qdrant oder Docker enthält. Ein weiterer Test schließt Netzwerkanfragen im Anwendungscode aus.

## 3. Indexierung und öffentliche Seiten-URL

- **Testvorschau:** `index.html` setzt `<meta name="robots" content="noindex, nofollow">`. Das bleibt so, bis der Seitenverantwortliche die Indexierung freigibt. Ein Test prüft die Angabe.
- **Seitentitel und Beschreibung:** `index.html` setzt `<title>` und `<meta name="description">`. Beide gelten auch im gebauten HTML. Der Titel bleibt vorläufig, siehe [DESIGN.md](../DESIGN.md), Abschnitt 10.
- **Eine Seiten-URL:** Der Build enthält genau ein HTML-Dokument, `dist/index.html`, ausgeliefert unter `/`. Alle übrigen Dateien sind gehashte Assets. Es gibt keine weiteren Routen und keine Weiterleitung unbekannter Pfade auf `index.html`. Ein Server soll für andere Pfade `404` liefern, damit keine doppelten Seiten-URLs entstehen. `vercel.json` enthält deshalb keine Rewrites. Der Parameter `?zustand=` dient nur der Prüfung der Demo-Zustände.
- **Bei der Freigabe zur Indexierung:**
  1. In `index.html` die Angabe `noindex, nofollow` entfernen und den Test in `tests/homepage.test.ts` anpassen.
  2. `<link rel="canonical">` mit der absoluten Adresse der Startseite unter der endgültigen Domain ergänzen. Damit zeigen auch Adressen mit `?zustand=` auf die Startseite.
  3. Falls gewünscht, eine `robots.txt` und eine Sitemap ergänzen, die nur die Startseite nennt.
  4. Den endgültigen Seitentitel und die Beschreibung festlegen.

## 4. TypeScript (`tsconfig.json`)

- **Ziel & Modulsystem:** `target: "ES2022"`, `lib: ["ES2022", "DOM"]`, `module: "ESNext"`, `moduleResolution: "Bundler"`
- **JSX:** `react-jsx`
- **Prüfung:** `strict: true`, `noEmit: true` (Typprüfung läuft über `tsc --noEmit`, das Bündeln übernimmt Bun)
- **Geltungsbereich:** `include: ["src", "tests"]` mit Bun-Typen für den Testläufer

## 5. Schriftarten (`fonts/`)

Die Schriften `Outfit` und `Geist Mono` liegen als WOFF2-Dateien unter `fonts/` und werden in `src/styles.css` per `@font-face` mit `font-display: swap` und relativen Pfaden eingebunden. Es gibt keine Verweise auf Google Fonts oder andere externe Font-CDNs. Gestaltung und Größen stehen in [DESIGN.md](../DESIGN.md), Abschnitt 3.

| Datei | Herkunft | Gewichte | Größe |
| :--- | :--- | :--- | :--- |
| `fonts/Outfit.woff2` | `files/outfit-latin-wght-normal.woff2` aus dem npm-Paket `@fontsource-variable/outfit` `5.3.0` | `400` bis `700` | rund 35 KB |
| `fonts/GeistMono.woff2` | `files/geist-mono-latin-wght-normal.woff2` aus dem npm-Paket `@fontsource-variable/geist-mono` `5.3.0` | `400` bis `600` | rund 16 KB |

- **Aufbereitung:** Die Pakete enthalten variable Schriften mit Gewichten von `100` bis `900`. Die Gewichtsachse wurde mit `fontTools` `4.60.1` auf den genutzten Bereich begrenzt (`fontTools.varLib.instancer`, `wght` `400:700` bzw. `400:600`) und wieder als WOFF2 gespeichert. Bei Outfit ist der Familienname auf `Outfit` und der Schnitt auf `Regular` gesetzt, weil das Paket die Datei nach dem bisherigen Grundschnitt `Outfit Thin` benennt. Zeichensatz und Metriken sind unverändert. Die Dateien sind direkt eingecheckt, es gibt dafür keine Paketabhängigkeit.
- **Lizenz:** SIL Open Font License 1.1 ohne reservierte Schriftnamen, Lizenztexte unter `fonts/OFL-Outfit.txt` und `fonts/OFL-GeistMono.txt`.
- **Vorladen:** `index.html` enthält für beide Dateien `<link rel="preload" as="font" type="font/woff2" crossorigin>` vor dem Stylesheet. `bun build` schreibt die Dateien dadurch mit gehashtem Namen nach `dist/` und setzt die Namen in die Vorladeangaben ein.
- **Verweis statt Einbettung:** Bun bettet Dateien unter 128 KB beim Bündeln immer als `data:`-URL in das Stylesheet ein, auch mit `--loader .woff2:file`. Das Stylesheet wäre dann rund 82 KB groß, und die vorgeladenen Dateien würden nicht genutzt. `scripts/prerender.mjs` ersetzt deshalb nach dem Bündeln jede eingebettete Schrift durch `url("./<Datei>")` auf die inhaltsgleiche Datei in `dist/` (`linkFontFiles` in `src/staticPage.tsx`). Das Skript bricht ab, wenn eine eingebettete Schrift keine Datei im Build hat oder das Stylesheet eine vorgeladene Schrift nicht nennt. Das gebaute Stylesheet ist danach rund 13 KB groß. Zur Laufzeit lädt der Browser jede Schrift genau einmal vom eigenen Server.
- **Entwicklungsserver:** `bun run dev` bündelt ohne das Skript. Dort bleiben die Schriften im Stylesheet eingebettet, und die Vorladeangaben laden die Dateien zusätzlich. Das betrifft nur die lokale Entwicklung.
- **Ersatzschrift beim Laden:** `"Outfit Fallback"` nutzt über `local()` eine installierte Arial oder eine maßgleiche Schrift und wird nicht geladen. Die Werte für `size-adjust`, `ascent-override` und `descent-override` sind in [DESIGN.md](../DESIGN.md), Abschnitt 3.1 begründet.

## 6. Git-Ignorierung (`.gitignore`)

Folgende Verzeichnisse werden lokal erzeugt und sind von Git ausgeschlossen:
- `node_modules/`
- `dist/`
- `coverage/`
- `.vercel/`

## 7. Continuous Integration (`.github/workflows/ci.yml`)

Der Workflow **CI** läuft bei jedem `push` und `pull_request` auf `ubuntu-latest` mit minimalen Rechten (`contents: read`):
1. Repository auschecken (`actions/checkout@v4`)
2. Bun `1.4.5` einrichten (`oven-sh/setup-bun@v2`)
3. Abhängigkeiten installieren (`bun ci`)
4. Linting und Typprüfung ausführen (`bun run lint`, `bun run check`)
5. Frontend-Tests und Abdeckung prüfen (`bun run test:frontend`, `bun run coverage`)
6. Statischen Build mit vorgerenderter Startseite erzeugen (`bun run build`)

## 8. Geschützte Testvorschau auf Vercel (`vercel.json`)

Die eingecheckte Konfiguration in `vercel.json` (validiert gegen `https://openapi.vercel.sh/vercel.json`) richtet Vercel für reine Preview-Deployments ein. Die Vorschau auf Vercel ist derzeit zurückgestellt: Es gibt kein aktives Deployment und keine Vorschau-URL, Hosting wird separat entschieden. Die Datei bleibt als vorbereitete Konfiguration erhalten.

| Feld | Wert | Bedeutung |
| :--- | :--- | :--- |
| `framework` | `null` | Kein Framework-Preset; nutzt explizite Bun-Befehle |
| `installCommand` | `bun ci` | Reproduzierbare Installation |
| `buildCommand` | `bun run check && bun run build` | Typprüfung und statischer Build mit vorgerenderter Startseite |
| `outputDirectory` | `dist` | Ausgabeverzeichnis für den statischen Build |
| `ignoreCommand` | `test "$VERCEL_ENV" = production` | Überspringt Deployments im Produktionskontext (Exit-Code `0` bei `production`) |

### Betriebshinweise für die Testvorschau
- In Vercel ausschließlich das private GitHub-Repository `gesus90/Homepage` freigeben.
- Vor dem ersten Preview-Deployment unter **Deployment Protection** die **Vercel-Authentifizierung mit Standard Protection** aktivieren, damit Vorschauen nur für berechtigte Personen zugänglich sind.
- `index.html` setzt `<meta name="robots" content="noindex, nofollow">`, damit Suchmaschinen die Vorschau nicht indexieren (Abschnitt 3).
- Es gibt keine Rewrites. Nur `/` liefert eine Seite, andere Pfade ergeben `404`.
- Produktivhosting (z. B. eigener Server für ein späteres RAG-Backend), DSGVO- und CIS-Vorgaben sind nicht Teil dieser Vorschau-Konfiguration und werden separat festgelegt.
