# AGENTS.md

Arbeitsanweisungen für Agents im Repository **HomePage**.

## 1. Projektkontext

**HomePage** ist eine persönliche Website mit einer eigenständig gestalteten Chat-Oberfläche als Startseite. In der ersten Ausbaustufe wird die Oberfläche als statischer, klickbarer Prototyp mit Beispieldaten (Demo-Fragen, Demo-Antworten und Demo-Quellenkarten) umgesetzt. Sie ist eine Single-Page-Anwendung mit der einzigen Seiten-URL `/`, deren Startseite der Build vorrendert. Ein echtes RAG-Backend, DSGVO-Prüfungen für echte Nutzerdaten und die konkrete CIS-Auswahl für das spätere Produktivhosting folgen in einer späteren Ausbaustufe.

Verbindliche Ausgangsdokumente im Repository:
- [README.md](./README.md) – Einstieg, lokale Befehle und Vorschau-Ablauf
- [DESIGN.md](./DESIGN.md) – Verbindliche Gestaltungs-, Farb-, Typografie- und Layoutvorgaben einschließlich der Chat-Zustände, der Erfahrungen und der Darstellung ohne JavaScript
- [GUIDELINES.md](./GUIDELINES.md) – Verbindliche Entwicklungs-, Stil- und Inhaltsregeln
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Details zu Bun, Vorrendern, Indexierung, TypeScript, Vercel und GitHub Actions

## 2. Tech-Stack und Konfiguration

Belegter Stand laut `package.json`, `tsconfig.json`, `vercel.json` und `.github/workflows/ci.yml`:
- **Laufzeit / Paketmanager / Bundler:** Bun `1.4.5` (`packageManager: "bun@1.4.5"`)
- **UI-Bibliothek:** React `19.3.1` und ReactDOM `19.3.1`
- **Sprache:** TypeScript `6.0.3` mit `"strict": true` und `"noEmit": true`
- **Statischer Build:** `bun build` bündelt nach `dist/`, danach rendert `scripts/prerender.mjs` die Startseite mit `react-dom/server` in `dist/index.html` vor und lässt das Stylesheet auf die vorgeladenen Schriftdateien verweisen. Im Browser übernimmt `hydrateRoot` das HTML.
- **Vorschau-Deployment:** Statischer Build nach `dist/` für geschützte Vercel Previews; Produktionsbuilds auf Vercel werden über `ignoreCommand` übersprungen.

## 3. Verzeichnisstruktur und Grenzen

Aktuelle Struktur im Repository:
- `index.html` – HTML-Einstiegspunkt (`lang="de"`, `noindex, nofollow`, bindet `src/styles.css` und `src/main.tsx` ein)
- `src/` – TypeScript-/React-Quellcode: Einstieg `src/main.tsx`, Vorrendern `src/staticPage.tsx`, Oberfläche `src/App.tsx` und `src/components/`, Chat-Logik `src/chat.ts`, Beispieldaten `src/demoData.ts`, Inhalte der Erfahrungen `src/experience.ts`, Stylesheet `src/styles.css`
- `fonts/` – Lokal ausgelieferte Schriftdateien (`Outfit.woff2`, `GeistMono.woff2`) mit ihren OFL-Lizenztexten
- `tests/` – Frontend-Tests und gemeinsame Test-Hilfen (`tests/dom.ts`)
- `scripts/` – Build- und Prüfskripte (`scripts/prerender.mjs` für das Vorrendern und die Verweise auf die Schriftdateien, `scripts/check-coverage.mjs` für die Abdeckung)
- `docs/` – Technische Dokumentation und Konfigurationsbeschreibungen
- `.github/workflows/ci.yml` – GitHub-Actions-CI-Workflow
- `dist/`, `coverage/`, `node_modules/`, `.vercel/` – Generierte bzw. lokale Verzeichnisse (in `.gitignore` ausgeschlossen)

Regeln für Änderungen:
- Anwendungslogik und Komponenten gehören unter `src/`.
- Statische Schriftarten zur lokalen Auslieferung gehören unter `fonts/` (bzw. `public/fonts/`, je nach Bundler-Konfiguration) und dürfen nicht von externen Font-CDNs geladen werden.
- Keine Zugangsdaten, API-Schlüssel oder privaten Konfigurationswerte im Repository ablegen.

## 4. Verbindliche Arbeitsregeln

1. **Vor Änderungen lesen:** Vor jeder Code- oder Konfigurationsänderung `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md` und die betroffenen Dateien vollständig prüfen.
2. **Kein unangeforderter Scope:** Nur das umsetzen, was zur jeweiligen Aufgabe gehört. Keine produktive Backend-Anbindung oder echte Datenspeicherung einbauen, solange nur der statische Prototyp beauftragt ist.
3. **Mobile, Tablet und Desktop prüfen:** Änderungen an der Oberfläche müssen für Smartphone (`390 × 844`), Tablet Hochformat (`820 × 1180`), Tablet Querformat (`1180 × 820`) und Desktop (`1440 × 900`) funktionieren.
4. **Reines Dark-Mode-Design:** In der ersten Ausbaustufe gibt es ausschließlich Dark Mode und keine Anmeldung oder Kopfzeilen-Elemente links. Details stehen in [DESIGN.md](./DESIGN.md).
5. **Konfigurationsänderungen dokumentieren:** Änderungen an Skripten, Compiler-Optionen, CI-Workflows oder Vercel-Einstellungen zeitgleich in [docs/Konfiguration.md](./docs/Konfiguration.md) nachziehen.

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

Bei Änderungen an der Oberfläche zusätzlich den lokalen Entwicklungsserver (`bun run dev` unter `http://127.0.0.1:4173`) oder den statischen Build in `dist/` im Browser auf Smartphone-, Tablet- und Desktop-Breite prüfen.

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
