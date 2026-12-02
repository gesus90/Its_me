# HomePage

Persönliche Website mit einer Chat-Oberfläche als Startseite. In der ersten Ausbaustufe wird ein statischer, klickbarer Prototyp mit Beispieldaten gebaut.

## Dokumentation

- [AGENTS.md](./AGENTS.md) – Projektkontext, Verzeichnisgrenzen und Arbeitsregeln für Agents
- [GUIDELINES.md](./GUIDELINES.md) – Einheitliche Entwicklungs-, Stil- und Inhaltsrichtlinien
- [DESIGN.md](./DESIGN.md) – Farb-Tokens, Typografie, Breakpoints und Layout-Vorgaben
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Konfiguration für Bun, TypeScript, CI und geschützte Vercel-Vorschau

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

## Geschützte Testvorschau

Die Vorschau auf Vercel ist derzeit zurückgestellt, es gibt kein aktives Deployment. Die folgenden Schritte gelten, sobald sie wieder aufgenommen wird.

In Vercel ausschließlich das Repository `gesus90/Homepage` freigeben. Vor dem ersten Preview-Deployment unter Deployment Protection die Vercel-Authentifizierung mit Standard Protection aktivieren. Dann einen Testbranch als Preview deployen. Die eingecheckte Konfiguration in `vercel.json` überspringt Builds im Produktionskontext.
