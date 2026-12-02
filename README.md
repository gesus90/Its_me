# HomePage

Persönliche Website mit einer Chat-Oberfläche als Startseite. In der ersten Ausbaustufe wird ein statischer, klickbarer Prototyp mit Beispieldaten gebaut.

## Dokumentation

- [AGENTS.md](./AGENTS.md) – Projektkontext, Verzeichnisgrenzen und Arbeitsregeln für Agents
- [GUIDELINES.md](./GUIDELINES.md) – Einheitliche Entwicklungs-, Stil- und Inhaltsrichtlinien
- [DESIGN.md](./DESIGN.md) – Farb-Tokens, Typografie, Container Queries, Layout-Vorgaben und Chat-Zustände
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Konfiguration für Bun, TypeScript, CI und geschützte Vercel-Vorschau
- [docs/Abnahme.md](./docs/Abnahme.md) – Abnahmeprotokoll des klickbaren Prototyps mit Ansichtsgrößen, Abweichungen und Reproduktionsschritten

## Lokal starten und prüfen

Voraussetzung ist **Bun 1.4.5**.

```sh
bun ci
bun run dev
```

Die lokale Vorschau öffnet unter `http://127.0.0.1:4173`.

Vor jedem Commit die Projektprüfungen ausführen.

```sh
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
```

Der statische Build liegt anschließend in `dist/`.

## Klickbarer Prototyp

Die Startseite öffnet als Chat im Dark Mode. Die Navigation führt zu Chat, Profil, Projekten und Kontakt. Beispielfragen und freie Eingaben liefern Demo-Antworten aus `src/demoData.ts`. Zitatnummern und Quellenkarten öffnen das Quellenpanel. Im Hintergrund bewegen sich drei weiche Farbflächen langsam per CSS, bei reduzierter Bewegung stehen sie still ([DESIGN.md](./DESIGN.md), Abschnitt 7). Es gibt kein Tracking, keine Speicherung des Chatverlaufs und keine Anfragen an ein Sprachmodell.

Freie Eingaben ohne passendes Stichwort zeigen den Zustand „Keine passende Quelle“. Über den URL-Parameter `zustand` lassen sich die Zustände für jede Frage erzwingen.

| Adresse | Zustand |
| :--- | :--- |
| `http://127.0.0.1:4173/?zustand=laden` | Die Ladeansicht bleibt stehen, weitere Fragen sind gesperrt. |
| `http://127.0.0.1:4173/?zustand=keine-quelle` | Jede Frage endet ohne passende Quelle. |
| `http://127.0.0.1:4173/?zustand=fehler` | Der erste Versuch jeder Frage endet mit einem Fehler, „Erneut versuchen“ liefert die Antwort. |

Der erzwungene Zustand wird in der Fußzeile angezeigt. Ohne Parameter erscheint die Ladeansicht kurz vor jeder Antwort. Die verbindliche Gestaltung der drei Zustände mit Maßen je Zielgröße steht in [DESIGN.md](./DESIGN.md), Abschnitt 6.

## Geschützte Testvorschau

Die Vorschau auf Vercel ist derzeit zurückgestellt, es gibt kein aktives Deployment. Die folgenden Schritte gelten, sobald sie wieder aufgenommen wird.

In Vercel ausschließlich das Repository `gesus90/Homepage` freigeben. Vor dem ersten Preview-Deployment unter Deployment Protection die Vercel-Authentifizierung mit Standard Protection aktivieren. Dann einen Testbranch als Preview deployen. Die eingecheckte Konfiguration in `vercel.json` überspringt Builds im Produktionskontext.
