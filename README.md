# HomePage

Mit Bun 1.4.5 lokal starten.

```sh
bun ci
bun run dev
```

Die Vorschau öffnet unter http://127.0.0.1:4173.

```sh
bun run check
bun run build
```

Der statische Build liegt in `dist/`.

## Geschützte Testvorschau

In Vercel ausschließlich das Repository `gesus90/Homepage` freigeben. Vor dem
ersten Preview-Deployment unter Deployment Protection die Vercel-Authentifizierung
mit Standard Protection aktivieren. Dann einen Testbranch als Preview deployen.
Die eingecheckte Konfiguration überspringt Builds im Produktionskontext.
