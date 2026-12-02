# HomePage

Persönliche Website mit einer Chat-Oberfläche als Startseite. In der ersten Ausbaustufe wird ein statischer, klickbarer Prototyp mit Beispieldaten gebaut. Die Website ist eine Single-Page-Anwendung mit der einzigen Seiten-URL `/`.

## Dokumentation

- [AGENTS.md](./AGENTS.md) – Projektkontext, Verzeichnisgrenzen und Arbeitsregeln für Agents
- [GUIDELINES.md](./GUIDELINES.md) – Einheitliche Entwicklungs-, Stil- und Inhaltsrichtlinien
- [DESIGN.md](./DESIGN.md) – Farb-Tokens, Typografie, Container Queries, Layout-Vorgaben, Chat-Zustände, Erfahrungen und Darstellung ohne JavaScript
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Konfiguration für Bun, Vorrendern und Single-Page-Anwendung, Indexierung, TypeScript, CI und geschützte Vercel-Vorschau
- [docs/Tests.md](./docs/Tests.md) – Teststufen, Befehle, Abdeckung je Bereich mit Schwellen und Istwerten, Browser-E2E, Messgrenzen, Ausnahmen und noch fehlende Tests
- [docs/Abnahme.md](./docs/Abnahme.md) – Abnahmeprotokolle des klickbaren Prototyps, der Hintergrundanimation und der Single-Page-Anwendung mit Ansichtsgrößen, Abweichungen und Reproduktionsschritten

## Lokal starten und prüfen

Voraussetzung ist **Bun 1.4.5**.

```sh
bun ci
bun run dev
```

Die lokale Vorschau öffnet unter `http://127.0.0.1:4173`.

Vor jedem Commit die Projektprüfungen ausführen. Bei Änderungen an der Oberfläche zusätzlich die Browser-E2E.

```sh
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
bun run test:e2e
```

`bun run coverage` misst Frontend und Backend getrennt mit Anweisungen, Verzweigungen, Funktionen und Zeilen und verlangt je Bereich 100 %. `bun run test:e2e` prüft Navigation, Chat, Quellenansicht, Tastaturbedienung, Fehlerzustände und reduzierte Bewegung auf Smartphone, Tablet und Desktop. Playwright braucht dafür einmalig den Browser (`bunx playwright install --only-shell chromium`). Details stehen in [docs/Tests.md](./docs/Tests.md).

Der statische Build liegt anschließend in `dist/`. `dist/index.html` enthält die vorgerenderte Startseite mit Profil, Projekten, Erfahrungen und Kontakt, im Browser übernimmt React das HTML und macht den Chat interaktiv. Für die Prüfung mit und ohne JavaScript liefert `bun run preview` den Build unter `http://127.0.0.1:4174` aus, andere Pfade ergeben `404`. Der Entwicklungsserver rendert die Seite dagegen erst im Browser.

## Klickbarer Prototyp

Die Startseite öffnet als Chat im Dark Mode. Die Navigation führt innerhalb derselben Seite zu Chat, Profil, Projekten, Erfahrungen und Kontakt, die Adresse bleibt dabei `/`. Die Navigationspunkte sind Schaltflächen und lassen sich mit Tab, Enter und Leertaste bedienen. Unter „Erfahrungen“ steht ein interaktiver Lebenslauf: Eine gewählte Fähigkeit zeigt die Abschnitte der Arbeitsproben, die sie belegen. Erste Arbeitsprobe ist diese Website, mit getrennt ausgewiesenem Stand für umgesetzte, offene und geplante Teile ([DESIGN.md](./DESIGN.md), Abschnitt 8). Beispielfragen und freie Eingaben liefern Demo-Antworten aus `src/demoData.ts`. Zitatnummern und Quellenkarten öffnen das Quellenpanel. Im Hintergrund bewegen sich drei weiche Farbflächen langsam per CSS, bei reduzierter Bewegung stehen sie still ([DESIGN.md](./DESIGN.md), Abschnitt 7). Es gibt kein Tracking, keine Speicherung des Chatverlaufs und keine Anfragen an ein Sprachmodell.

Freie Eingaben ohne passendes Stichwort zeigen den Zustand „Keine passende Quelle“. Über den URL-Parameter `zustand` lassen sich die Zustände für jede Frage erzwingen.

| Adresse | Zustand |
| :--- | :--- |
| `http://127.0.0.1:4173/?zustand=laden` | Die Ladeansicht bleibt stehen, weitere Fragen sind gesperrt. |
| `http://127.0.0.1:4173/?zustand=keine-quelle` | Jede Frage endet ohne passende Quelle. |
| `http://127.0.0.1:4173/?zustand=fehler` | Der erste Versuch jeder Frage endet mit einem Fehler, „Erneut versuchen“ liefert die Antwort. |

Ohne JavaScript stehen alle Bereiche untereinander auf derselben Seite, der Chat entfällt mit einem Hinweis ([DESIGN.md](./DESIGN.md), Abschnitt 9).

Der erzwungene Zustand wird in der Fußzeile angezeigt. Ohne Parameter erscheint die Ladeansicht kurz vor jeder Antwort. Die verbindliche Gestaltung der drei Zustände mit Maßen je Zielgröße steht in [DESIGN.md](./DESIGN.md), Abschnitt 6.

## Geschützte Testvorschau

Die Vorschau bleibt mit `noindex, nofollow` von Suchmaschinen ausgeschlossen, bis der Seitenverantwortliche die Indexierung freigibt. Für die Freigabe ist die Startseite als einzige öffentliche Seiten-URL vorgesehen. Die Schritte stehen in [docs/Konfiguration.md](./docs/Konfiguration.md), Abschnitt 3.

Die Vorschau auf Vercel ist derzeit zurückgestellt, es gibt kein aktives Deployment. Die folgenden Schritte gelten, sobald sie wieder aufgenommen wird.

In Vercel ausschließlich das Repository `gesus90/Homepage` freigeben. Vor dem ersten Preview-Deployment unter Deployment Protection die Vercel-Authentifizierung mit Standard Protection aktivieren. Dann einen Testbranch als Preview deployen. Die eingecheckte Konfiguration in `vercel.json` überspringt Builds im Produktionskontext.
