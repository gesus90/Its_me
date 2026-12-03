# AGENTS.md

Arbeitsanweisungen für Agents im Repository **Its me**.

## 1. Projektkontext

**Its me** ist eine klonbare, neutrale Vorlage für eine persönliche Website mit interaktivem Lebenslauf, etwa für Bewerbungen und Präsentationen, mit einer eigenständig gestalteten Chat-Oberfläche als Startseite. Der sichtbare Name der Website lautet „Its me!“. In der ersten Ausbaustufe wird die Oberfläche als statischer, klickbarer Prototyp mit ausschließlich fiktiven Beispieldaten (Demo-Fragen, Demo-Antworten und Demo-Quellenkarten) umgesetzt. Sie ist eine Single-Page-Anwendung mit der einzigen Seiten-URL `/`, deren Startseite der Build vorrendert. Ein echtes RAG-Backend (mit echten Nutzerdaten ausschließlich lokal außerhalb von Git), DSGVO-Prüfungen für echte Nutzerdaten und die konkrete CIS-Auswahl für das spätere Produktivhosting folgen in einer späteren Ausbaustufe. Vorbereitet sind bisher nur die Infrastruktur und das Einlesen der Lebenslaufdaten: Qdrant als interner Dienst ohne veröffentlichten Port mit leerer Wissensbasis, eine Verbindungsprüfung des Backends unter `server/` und ein serverseitiger Import der Lebenslaufdaten aus einer eigenen JSONL-Datei außerhalb des Git-Arbeitsbaums oder der fiktiven Vorlage. Öffentlich geht aus den Lebenslaufdaten nur ein ausdrücklich freigegebener Anzeigename für den Titel der Startseite hervor.

Verbindliche Ausgangsdokumente im Repository:
- [README.md](./README.md) – Einstieg, lokale Befehle und Vorschau-Ablauf
- [DESIGN.md](./DESIGN.md) – Verbindliche Gestaltungs-, Farb-, Typografie- und Layoutvorgaben einschließlich der Chat-Zustände, der Erfahrungen und der Darstellung ohne JavaScript
- [GUIDELINES.md](./GUIDELINES.md) – Verbindliche Entwicklungs-, Stil- und Inhaltsregeln
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Details zu Bun, Vorrendern, Indexierung, TypeScript, Vercel und GitHub Actions
- [docs/Tests.md](./docs/Tests.md) – Teststufen, Abdeckung je Bereich mit Schwellen und Istwerten, Browser-E2E, Messgrenzen, Ausnahmen und fehlende Tests
- [docs/Lebenslaufdaten.md](./docs/Lebenslaufdaten.md) – Format der JSONL-Vorlage mit Pflichtfeldern und Typen, Ablage der eigenen Datei, Freigabe des Anzeigenamens, Prüfung und Schutz der Daten

## 2. Tech-Stack und Konfiguration

Belegter Stand laut `package.json`, `tsconfig.json`, `vercel.json` und `.github/workflows/ci.yml`:
- **Laufzeit / Paketmanager / Bundler:** Bun `1.4.5` (`packageManager: "bun@1.4.5"`)
- **UI-Bibliothek:** React `19.3.1` und ReactDOM `19.3.1`
- **Sprache:** TypeScript `6.0.3` mit `"strict": true` und `"noEmit": true`
- **Tests:** `bun test` mit Happy DOM für Unit- und Komponententests, Istanbul für die getrennte Abdeckung von Frontend und Backend, Playwright `1.65.2` mit Chromium für die Browser-E2E
- **Statischer Build:** `bun build` bündelt nach `dist/`, danach rendert `scripts/prerender.mjs` die Startseite mit `react-dom/server` in `dist/index.html` vor und lässt das Stylesheet auf die vorgeladenen Schriftdateien verweisen. Im Browser übernimmt `hydrateRoot` das HTML.
- **Vorschau-Deployment:** Statischer Build nach `dist/` für geschützte Vercel Previews; Produktionsbuilds auf Vercel werden über `ignoreCommand` übersprungen.
- **Backend-Infrastruktur:** `compose.yaml` mit Qdrant `v1.20.3` als internem Dienst ohne veröffentlichten Port und dem Backend im Image `oven/bun:1.4.5-slim`, Docker Engine ab 28 mit Compose-Plugin. Das Backend nutzt nur Bun-eigene Schnittstellen, es gibt kein Qdrant-Paket. Details in [docs/Konfiguration.md](./docs/Konfiguration.md), Abschnitt 10.

## 3. Verzeichnisstruktur und Grenzen

Aktuelle Struktur im Repository:
- `index.html` – HTML-Einstiegspunkt (`lang="de"`, `noindex, nofollow`, bindet `src/styles.css` und `src/main.tsx` ein)
- `src/` – TypeScript-/React-Quellcode: Einstieg `src/main.tsx`, Vorrendern `src/staticPage.tsx`, Oberfläche `src/App.tsx` und `src/components/`, Chat-Logik `src/chat.ts`, Beispieldaten `src/demoData.ts`, Inhalte der Erfahrungen `src/experience.ts`, Stylesheet `src/styles.css`
- `fonts/` – Lokal ausgelieferte Schriftdateien (`Outfit.woff2`, `GeistMono.woff2`) mit ihren OFL-Lizenztexten
- `tests/` – Unit- und Komponententests und gemeinsame Test-Hilfen (`tests/dom.ts`)
- `e2e/` – Browser-E2E mit Playwright (`e2e/nutzerwege.spec.ts`, Isolation und Hilfen in `e2e/fixtures.ts`), Konfiguration in `playwright.config.ts`
- `server/` – Backend-Code und seine Tests (`*.test.*`): Konfiguration `server/config.ts`, Verbindungsprüfung zu Qdrant `server/qdrant.ts`, Format und Prüfung der Lebenslaufdaten `server/cv.ts`, Laden `server/cvFile.ts`, Name für den Titel der Startseite `server/startPage.ts`, fiktive Vorlage `server/examples/cv.example.jsonl` (einzige versionierte JSONL-Datei), Start `server/start.ts` und `server/main.ts`, Integrationstests `server/qdrant.integration.test.ts` und `server/cv.integration.test.ts`. Gemessen in der getrennten Backend-Abdeckung
- `compose.yaml`, `.env.example` – Qdrant und Backend im internen Netz, Vorlage der lokalen Serverkonfiguration mit fiktiven Werten
- `.vercelignore` – Schließt lokale Serverkonfiguration und lokale Daten vom Hochladen aus
- `scripts/` – Build- und Prüfskripte (`scripts/prerender.mjs` für das Vorrendern und die Verweise auf die Schriftdateien, `scripts/check-coverage.mjs` für die Bun-eigene Abdeckung, `scripts/measure-coverage.mjs` mit `scripts/coverage-config.mjs` und `scripts/coverage-preload.mjs` für die getrennte Abdeckung je Bereich, `scripts/serve-dist.mjs` für die lokale Auslieferung des Builds)
- `docs/` – Technische Dokumentation und Konfigurationsbeschreibungen
- `.github/workflows/ci.yml` – GitHub-Actions-CI-Workflow
- `dist/`, `coverage/`, `test-results/`, `node_modules/`, `.vercel/` – Generierte bzw. lokale Verzeichnisse (in `.gitignore` ausgeschlossen)
- `.env`, `data/` – Lokale Serverkonfiguration und lokale Daten wie reale Quelldateien, Exporte und Snapshots (in `.gitignore` und `.vercelignore` ausgeschlossen). Die eigene Lebenslaufdatei liegt außerhalb des Arbeitsbaums (`CV_FILE` bzw. `CV_DIR`), für die Entwicklung optional unter `data/cv.jsonl`. Der Qdrant-Datenspeicher liegt in Docker-Volumes außerhalb des Arbeitsbaums

Regeln für Änderungen:
- Anwendungslogik und Komponenten gehören unter `src/`.
- Statische Schriftarten zur lokalen Auslieferung gehören unter `fonts/` (bzw. `public/fonts/`, je nach Bundler-Konfiguration) und dürfen nicht von externen Font-CDNs geladen werden.
- Keine Zugangsdaten, API-Schlüssel oder privaten Konfigurationswerte im Repository ablegen. Lokale Werte gehören in `.env`, reale Daten nach `data/` oder außerhalb des Arbeitsbaums.
- Die Vorlage bleibt neutral: keine persönlichen Namen, echten Lebenslaufinhalte, privaten Kontaktdaten oder maschinenspezifischen Pfade in Dokumentation, Standardkonfiguration, sichtbaren Texten, Beispieldaten und Tests. Beispiele sind fiktiv, Repository-Adressen stehen als Platzhalter (zum Beispiel `<owner>/Its_me`).

## 4. Verbindliche Arbeitsregeln

1. **Vor Änderungen lesen:** Vor jeder Code- oder Konfigurationsänderung `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md` und die betroffenen Dateien vollständig prüfen.
2. **Kein unangeforderter Scope:** Nur das umsetzen, was zur jeweiligen Aufgabe gehört. Keine produktive Backend-Anbindung oder echte Datenspeicherung einbauen, solange nur der statische Prototyp beauftragt ist.
3. **Mobile, Tablet und Desktop prüfen:** Änderungen an der Oberfläche müssen für Smartphone (`390 × 844`), Tablet Hochformat (`820 × 1180`), Tablet Querformat (`1180 × 820`) und Desktop (`1440 × 900`) funktionieren.
4. **Reines Dark-Mode-Design:** In der ersten Ausbaustufe gibt es ausschließlich Dark Mode und keine Anmeldung oder Kopfzeilen-Elemente links. Details stehen in [DESIGN.md](./DESIGN.md).
5. **Konfigurationsänderungen dokumentieren:** Änderungen an Skripten, Compiler-Optionen, CI-Workflows oder Vercel-Einstellungen zeitgleich in [docs/Konfiguration.md](./docs/Konfiguration.md) nachziehen.
6. **Tests mitpflegen (dauerhaft):** Bei jeder Funktionsänderung und jeder Fehlerkorrektur die Tests im selben Commit mitpflegen. Eine Fehlerkorrektur bekommt einen Test, der ohne sie scheitert. Die Fehlerursache beheben, statt Tests, Schwellen oder Ausnahmen aufzuweichen. Auf dem finalen Stand die vollständigen relevanten Prüfungen aus Abschnitt 5 erneut ausführen. Details in [docs/Tests.md](./docs/Tests.md), Abschnitt 7.

## 5. Verifikation vor Abschluss

Vor dem Abschluss einer Aufgabe diese Befehle im Repository ausführen.

```sh
bun ci
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
```

Bei Änderungen an der Oberfläche zusätzlich `bun run test:e2e` ausführen (Browser-E2E auf allen vier Zielgrößen) und den lokalen Entwicklungsserver (`bun run dev` unter `http://127.0.0.1:4173`) oder den statischen Build (`bun run preview` unter `http://127.0.0.1:4174`) im Browser auf Smartphone-, Tablet- und Desktop-Breite prüfen.

Bei Änderungen an Backend oder Infrastruktur zusätzlich die Integration mit einer leeren Qdrant-Instanz im internen Netz ausführen ([docs/Konfiguration.md](./docs/Konfiguration.md), Abschnitt 10.5):

```sh
docker compose up -d --wait qdrant
docker compose run --rm backend bun test ./server
```

## 6. Verbot von Planungsreferenzen in Projektinhalten

In **allen** Inhalten dieses Repositories sind Verweise auf Tickets, Epics, Initiativen, Meilensteine oder sonstige interne Planungsnummern untersagt. Das gilt für:
- Markdown-Dokumente (`README.md`, `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md`, `docs/`)
- Quellcode, Kommentare und Typdokumentation
- Tests, Testbeschreibungen und Fehlermeldungen
- UI-Texte und Beispieldaten
- Commit-Nachrichten, Branch-Namen und Pull-Request-Texte

Beschreibe Verhalten, Regeln und Begründungen immer direkt und aus sich heraus verständlich, ohne auf interne Planungssysteme zu verweisen.

## 7. Offene Punkte (Stand: Prototyp-Phase)

Folgende Themen sind noch nicht abschließend festgelegt und dürfen nicht eigenmächtig als gelöst angenommen werden:
- Endgültige Formulierung des Seitentitels (die aktuelle Überschrift, der Dokumenttitel und die Beschreibung sind vorläufig)
- Freigabe zur Indexierung: Bis zur Freigabe durch den Seitenverantwortlichen bleibt `noindex, nofollow` gesetzt
- Freigegebene persönliche Angaben für Profil, Stationen, Arbeitsproben und Kontakt
- Ausarbeitung der Datenschutzseite
- Konkrete Auswahl der freigegebenen RAG-Datenquellen, DSGVO-Prüfung (inkl. Datenflüsse und Speicherdauer) und CIS-Vorgaben für das spätere Produktivhosting
