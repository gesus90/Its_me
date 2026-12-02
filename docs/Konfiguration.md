# Konfiguration und Betrieb

Dokumentation der technischen Konfiguration für **Its me** (Stand: statischer Prototyp).

## 1. Paketmanager und Skripte (`package.json`)

Das Projekt nutzt **Bun `1.4.5`** (`packageManager: "bun@1.4.5"`) als Paketmanager, Entwicklungsserver, Testläufer und Bundler sowie **React `19.3.1`** und **TypeScript `6.0.3`**. Für die Tests kommen **Happy DOM** (`@happy-dom/global-registrator` `21.0.4`), **Istanbul** (`istanbul-lib-instrument` `6.0.3`, `istanbul-lib-coverage` `3.2.2`, `istanbul-lib-report` `3.0.1`, `istanbul-reports` `3.2.0`) für Anweisungen und Verzweigungen sowie **Playwright** (`@playwright/test` `1.65.2`) für die Browser-E2E hinzu. Alle Versionen sind exakt festgelegt. Teststufen, Istwerte und Messgrenzen stehen in [Tests.md](./Tests.md).

| Skript | Befehl | Zweck |
| :--- | :--- | :--- |
| `dev` | `bun ./index.html --port=4173 --host=127.0.0.1` | Startet den lokalen Entwicklungsserver unter `http://127.0.0.1:4173` |
| `lint` | `bun --bun eslint src tests scripts e2e playwright.config.ts` | Prüft Anwendungs-, Test-, Skript- und E2E-Code mit der empfohlenen TypeScript-ESLint-Konfiguration |
| `check` | `tsc --noEmit` | Führt die strenge TypeScript-Typprüfung ohne Dateiausgabe aus |
| `test:frontend` | `bun test ./tests` | Testet Einstiegspunkt, vorgerendertes HTML und dessen Übernahme durch React, Chat-Oberfläche, Navigation, Erfahrungen, Demo-Zustände, Beispieldaten, Unabhängigkeit vom Backend, Schriften, Vorladeangaben, Typografie und Stylesheet-Regeln in Happy DOM, Name und Neutralität der Vorlage (`tests/template.test.ts`) sowie die Abdeckungsmessung an Messprojekten. Der Pfad beginnt mit `./`, damit Bun ihn als Verzeichnis liest. Ohne `./` behandelt Bun `tests` als Namensfilter und führt auch Testdateien aus verschachtelten Arbeitsverzeichnissen aus, deren Pfad `tests` enthält, etwa aus einem zweiten Git-Worktree im Repository |
| `coverage` | `bun run test:frontend --coverage && bun scripts/check-coverage.mjs && bun scripts/measure-coverage.mjs` | Erzeugt zunächst mit Bun einen LCOV-Bericht und prüft, dass alle ausführbaren Dateien unter `src/` enthalten sind und vollständige Zeilen- und Funktionsabdeckung erreichen. Danach misst `scripts/measure-coverage.mjs` Frontend (`src/`) und Backend (`server/`) getrennt auf demselben Commit mit Anweisungen, Verzweigungen, Funktionen und Zeilen, auch über ungetestete Dateien, schreibt den gemeinsamen Istanbul-Bericht nach `coverage/lcov.info` und bricht unter den Schwellen ab (Abschnitt 9) |
| `build` | `bun build ./index.html --outdir=dist --minify --define 'process.env.NODE_ENV="production"' && bun scripts/prerender.mjs` | Erzeugt den minifizierten statischen Build im Verzeichnis `dist/`, rendert die Startseite in `dist/index.html` vor (Abschnitt 2) und lässt das Stylesheet auf die vorgeladenen Schriftdateien verweisen (Abschnitt 5) |
| `preview` | `bun scripts/serve-dist.mjs` | Liefert den Build aus `dist/` unter `http://127.0.0.1:4174` aus. Nur `/` liefert eine Seite, Assets kommen unter ihrem Dateinamen, andere Pfade ergeben `404` |
| `test:e2e` | `playwright test` | Baut neu, startet `preview` und prüft die wichtigsten Nutzerwege in Chromium auf vier Zielgrößen (`playwright.config.ts`, Tests unter `e2e/`, Abschnitt 9) |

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
  1. In `index.html` die Angabe `noindex, nofollow` entfernen und den Test in `tests/document.test.ts` anpassen.
  2. `<link rel="canonical">` mit der absoluten Adresse der Startseite unter der endgültigen Domain ergänzen. Damit zeigen auch Adressen mit `?zustand=` auf die Startseite.
  3. Falls gewünscht, eine `robots.txt` und eine Sitemap ergänzen, die nur die Startseite nennt.
  4. Den endgültigen Seitentitel und die Beschreibung festlegen.

## 4. TypeScript (`tsconfig.json`)

- **Ziel & Modulsystem:** `target: "ES2022"`, `lib: ["ES2022", "DOM"]`, `module: "ESNext"`, `moduleResolution: "Bundler"`
- **JSX:** `react-jsx`
- **Prüfung:** `strict: true`, `noEmit: true` (Typprüfung läuft über `tsc --noEmit`, das Bündeln übernimmt Bun)
- **Geltungsbereich:** `include: ["src", "tests", "e2e", "playwright.config.ts"]` mit Bun-Typen für den Testläufer. Die Playwright-Typen kommen über die Importe aus `@playwright/test`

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
- `test-results/` (Traces fehlgeschlagener Browser-E2E)
- `.vercel/`

## 7. Continuous Integration (`.github/workflows/ci.yml`)

Der Workflow **CI** läuft bei jedem `push` und `pull_request` mit minimalen Rechten (`contents: read`) in zwei Jobs.

Job `check` auf `ubuntu-latest`:
1. Repository auschecken (`actions/checkout@v4`)
2. Bun `1.4.5` einrichten (`oven-sh/setup-bun@v2`)
3. Abhängigkeiten installieren (`bun ci`)
4. Linting und Typprüfung ausführen (`bun run lint`, `bun run check`)
5. Unit- und Komponententests und Abdeckung prüfen (`bun run test:frontend`, `bun run coverage`). Die Abdeckung bricht ab, wenn Frontend oder Backend eine Schwelle unterschreitet oder Code außerhalb der Messbereiche liegt
6. Statischen Build mit vorgerenderter Startseite erzeugen (`bun run build`)

Job `e2e` im Container `mcr.microsoft.com/playwright:v1.65.2-noble`, höchstens 15 Minuten:
1. Repository auschecken (`actions/checkout@v4`)
2. `unzip` installieren, das `oven-sh/setup-bun@v2` zum Entpacken braucht und im Image fehlt
3. Bun `1.4.5` einrichten und Abhängigkeiten installieren (`bun ci`)
4. Browser-E2E ausführen (`bun run test:e2e`)

Das Image hat dieselbe Version wie `@playwright/test` in `bun.lock` und bringt den passenden Chromium samt Systembibliotheken mit. Bei einem Update von Playwright sind Paket und Image gemeinsam anzuheben. Die Tests laufen gegen den im Job gebauten Stand unter `127.0.0.1` und brechen jede Anfrage an andere Adressen ab. Lokal lässt sich der Job mit demselben Image nachstellen, wenn Bun `1.4.5` im Container bereitsteht.

Integrationstests gibt es noch nicht, weil es keinen Backend-Code gibt ([Tests.md](./Tests.md), Abschnitt 5).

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
- In Vercel ausschließlich den eigenen privaten GitHub-Klon (zum Beispiel `<owner>/Its_me`) freigeben.
- Vor dem ersten Preview-Deployment unter **Deployment Protection** die **Vercel-Authentifizierung mit Standard Protection** aktivieren, damit Vorschauen nur für berechtigte Personen zugänglich sind.
- `index.html` setzt `<meta name="robots" content="noindex, nofollow">`, damit Suchmaschinen die Vorschau nicht indexieren (Abschnitt 3).
- Es gibt keine Rewrites. Nur `/` liefert eine Seite, andere Pfade ergeben `404`.
- Produktivhosting (z. B. eigener Server für ein späteres RAG-Backend), DSGVO- und CIS-Vorgaben sind nicht Teil dieser Vorschau-Konfiguration und werden separat festgelegt.

## 9. Tests und Abdeckung

Teststufen, Befehle, Schwellen, Istwerte, Messgrenzen, begründete Ausnahmen und noch fehlende Tests stehen in [Tests.md](./Tests.md). Die Konfiguration liegt in diesen Dateien:

| Datei | Inhalt |
| :--- | :--- |
| `bunfig.toml` | Bun-eigene Abdeckung: Berichte `text` und `lcov`, Testdateien ausgenommen, Schwelle `1.0` für Zeilen und Funktionen |
| `scripts/check-coverage.mjs` | Prüft den Bun-Bericht: jede ausführbare Datei unter `src/` enthalten, Zeilen und Funktionen vollständig |
| `scripts/coverage-config.mjs` | Messbereiche Frontend (`src/`, Tests in `tests/`) und Backend (`server/`, Tests als `*.test.*` unter `server/`), Schwellen je Metrik, begründete Ausnahmen |
| `scripts/measure-coverage.mjs` | Misst beide Bereiche im selben Lauf auf demselben Commit, ergänzt ungetestete Dateien mit leeren Zählern, weist einen Bereich ohne messbare Dateien als „kein Anwendungscode“ aus, schreibt `coverage/<bereich>/`, den gemeinsamen Bericht `coverage/lcov.info` und `coverage/summary.json` und prüft die Schwellen. `tests/coverage.test.ts` prüft das Skript an Messprojekten |
| `scripts/coverage-preload.mjs` | Wird per `bun test --preload` geladen und instrumentiert die Quelldateien des gemessenen Bereichs mit Istanbul. Bereich und Ausgabedatei erhält es über `coverage/preload-target.json`, nicht über Umgebungsvariablen |
| `playwright.config.ts` | Browser-E2E: vier Projekte für die Zielgrößen, Chromium, Sprache `de-DE`, Dark Mode, Trace bei Fehlern, Webserver `bun run build && bun run preview` |
| `e2e/fixtures.ts` | Isolation je Test (Anfragen nur an den lokalen Build, keine Konsolenfehler) und gemeinsame Hilfen |
