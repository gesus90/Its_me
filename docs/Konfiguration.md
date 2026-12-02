# Konfiguration und Betrieb

Dokumentation der technischen Konfiguration für **HomePage** (Stand: statischer Prototyp).

## 1. Paketmanager und Skripte (`package.json`)

Das Projekt nutzt **Bun `1.4.5`** (`packageManager: "bun@1.4.5"`) als Paketmanager, Entwicklungsserver und Bundler sowie **React `19.3.1`** und **TypeScript `6.0.3`**.

| Skript | Befehl | Zweck |
| :--- | :--- | :--- |
| `dev` | `bun ./index.html --port=4173 --host=127.0.0.1` | Startet den lokalen Entwicklungsserver unter `http://127.0.0.1:4173` |
| `lint` | `bun --bun eslint src tests scripts` | Prüft Anwendungs- und Testcode mit der empfohlenen TypeScript-ESLint-Konfiguration |
| `check` | `tsc --noEmit` | Führt die strenge TypeScript-Typprüfung ohne Dateiausgabe aus |
| `test:frontend` | `bun test tests` | Testet Einstiegspunkt, Chat-Oberfläche, Demo-Zustände, Beispieldaten und Stylesheet-Regeln in Happy DOM |
| `coverage` | `bun run test:frontend --coverage && bun scripts/check-coverage.mjs` | Erzeugt `coverage/lcov.info` und prüft, dass alle ausführbaren Dateien unter `src/` enthalten sind und vollständige Zeilen-, Funktions- und, sofern ausgewiesen, Zweigabdeckung erreichen |
| `build` | `bun build ./index.html --outdir=dist --minify --define 'process.env.NODE_ENV="production"'` | Erzeugt den minifizierten statischen Build im Verzeichnis `dist/` |

Abhängigkeiten werden reproduzierbar anhand von `bun.lock` installiert:

```sh
bun ci
```

## 2. TypeScript (`tsconfig.json`)

- **Ziel & Modulsystem:** `target: "ES2022"`, `lib: ["ES2022", "DOM"]`, `module: "ESNext"`, `moduleResolution: "Bundler"`
- **JSX:** `react-jsx`
- **Prüfung:** `strict: true`, `noEmit: true` (Typprüfung läuft über `tsc --noEmit`, das Bündeln übernimmt Bun)
- **Geltungsbereich:** `include: ["src", "tests"]` mit Bun-Typen für den Testläufer

## 3. Schriftarten (`fonts/`)

Die Schriften `Space Grotesk`, `Manrope` und `JetBrains Mono` liegen als WOFF2-Dateien unter `fonts/` und werden in `src/styles.css` per `@font-face` mit relativen Pfaden eingebunden. Es gibt keine Verweise auf externe Font-CDNs.

- **Herkunft:** Variable Latin-Schnitte der npm-Pakete `@fontsource-variable/space-grotesk`, `@fontsource-variable/manrope` und `@fontsource-variable/jetbrains-mono` in Version `5.3.0`. Die Dateien sind direkt eingecheckt, es gibt dafür keine Paketabhängigkeit.
- **Lizenz:** SIL Open Font License 1.1, Lizenztexte unter `fonts/OFL-*.txt`.
- **Build:** Bun bettet Dateien unterhalb seiner Größengrenze beim Bündeln als `data:`-URL in das CSS ein. Die drei Schriften (22 bis 40 KB) landen deshalb im gehashten Stylesheet in `dist/` und werden mit ihm vom eigenen Server ausgeliefert. Zur Laufzeit gibt es keine weiteren Schriftanfragen.

## 4. Git-Ignorierung (`.gitignore`)

Folgende Verzeichnisse werden lokal erzeugt und sind von Git ausgeschlossen:
- `node_modules/`
- `dist/`
- `coverage/`
- `.vercel/`

## 5. Continuous Integration (`.github/workflows/ci.yml`)

Der Workflow **CI** läuft bei jedem `push` und `pull_request` auf `ubuntu-latest` mit minimalen Rechten (`contents: read`):
1. Repository auschecken (`actions/checkout@v4`)
2. Bun `1.4.5` einrichten (`oven-sh/setup-bun@v2`)
3. Abhängigkeiten installieren (`bun ci`)
4. Linting und Typprüfung ausführen (`bun run lint`, `bun run check`)
5. Frontend-Tests und Abdeckung prüfen (`bun run test:frontend`, `bun run coverage`)
6. Statischen Build erzeugen (`bun run build`)

## 6. Geschützte Testvorschau auf Vercel (`vercel.json`)

Die eingecheckte Konfiguration in `vercel.json` (validiert gegen `https://openapi.vercel.sh/vercel.json`) richtet Vercel für reine Preview-Deployments ein. Die Vorschau auf Vercel ist derzeit zurückgestellt: Es gibt kein aktives Deployment und keine Vorschau-URL, Hosting wird separat entschieden. Die Datei bleibt als vorbereitete Konfiguration erhalten.

| Feld | Wert | Bedeutung |
| :--- | :--- | :--- |
| `framework` | `null` | Kein Framework-Preset; nutzt explizite Bun-Befehle |
| `installCommand` | `bun ci` | Reproduzierbare Installation |
| `buildCommand` | `bun run check && bun run build` | Typprüfung und statischer Build |
| `outputDirectory` | `dist` | Ausgabeverzeichnis für den statischen Build |
| `ignoreCommand` | `test "$VERCEL_ENV" = production` | Überspringt Deployments im Produktionskontext (Exit-Code `0` bei `production`) |

### Betriebshinweise für die Testvorschau
- In Vercel ausschließlich das private GitHub-Repository `gesus90/Homepage` freigeben.
- Vor dem ersten Preview-Deployment unter **Deployment Protection** die **Vercel-Authentifizierung mit Standard Protection** aktivieren, damit Vorschauen nur für berechtigte Personen zugänglich sind.
- `index.html` setzt `<meta name="robots" content="noindex, nofollow">`, damit Suchmaschinen die Vorschau nicht indexieren.
- Produktivhosting (z. B. eigener Server für ein späteres RAG-Backend), DSGVO- und CIS-Vorgaben sind nicht Teil dieser Vorschau-Konfiguration und werden separat festgelegt.
