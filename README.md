# Its me

Klonbare Vorlage für eine persönliche Website mit interaktivem Lebenslauf, etwa für Bewerbungen und Präsentationen. Die Website heißt „Its me!“ und hat eine Chat-Oberfläche als Startseite. In der ersten Ausbaustufe wird ein statischer, klickbarer Prototyp mit ausschließlich fiktiven Beispieldaten gebaut. Die Website ist eine Single-Page-Anwendung mit der einzigen Seiten-URL `/`.

## Dokumentation

- [AGENTS.md](./AGENTS.md) – Projektkontext, Verzeichnisgrenzen und Arbeitsregeln für Agents
- [GUIDELINES.md](./GUIDELINES.md) – Einheitliche Entwicklungs-, Stil- und Inhaltsrichtlinien
- [DESIGN.md](./DESIGN.md) – Farb-Tokens, Typografie, Container Queries, Layout-Vorgaben, Chat-Zustände, Erfahrungen und Darstellung ohne JavaScript
- [docs/Konfiguration.md](./docs/Konfiguration.md) – Konfiguration für Bun, Vorrendern und Single-Page-Anwendung, Indexierung, TypeScript, CI, geschützte Vercel-Vorschau sowie Backend und Qdrant mit lokaler Datenablage
- [docs/Tests.md](./docs/Tests.md) – Teststufen, Befehle, Abdeckung je Bereich mit Schwellen und Istwerten, Browser-E2E, Messgrenzen, Ausnahmen und noch fehlende Tests
- [docs/Lebenslaufdaten.md](./docs/Lebenslaufdaten.md) – JSONL-Vorlage für Profil, Stationen, Fähigkeiten, Projekte und FAQ: Pflichtfelder, Typen, Beispiel, Freigabe des Anzeigenamens und Fehlermeldungen
- [docs/Abnahme.md](./docs/Abnahme.md) – Abnahmeprotokolle des klickbaren Prototyps, der Hintergrundanimation, der Single-Page-Anwendung, der Qdrant-Infrastruktur und des Imports der Lebenslaufdaten mit Ansichtsgrößen, Abweichungen und Reproduktionsschritten

## Lokal starten und prüfen

Voraussetzung ist **Bun 1.4.5**.

```sh
bun ci
bun run dev
```

Die lokale Vorschau öffnet unter `http://127.0.0.1:4173`. Alle enthaltenen Profil-, Projekt- und Kontaktangaben sind fiktive Beispiele, auch der Beispielname „Alex Beispiel“ im Profil.

Vor jedem Commit die Projektprüfungen ausführen. Bei Änderungen an der Oberfläche zusätzlich die Browser-E2E.

```sh
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
bun run test:e2e
```

`bun run coverage` misst Frontend und Backend getrennt mit Anweisungen, Verzweigungen, Funktionen und Zeilen und verlangt je Bereich 100 %. `bun run test:e2e` prüft Navigation, Erfahrungen, Chat, Quellenansicht, Tastaturbedienung, Fehlerzustände und reduzierte Bewegung auf Smartphone, Tablet und Desktop. Playwright braucht dafür einmalig den Browser (`bunx playwright install --only-shell chromium`). Details stehen in [docs/Tests.md](./docs/Tests.md).

Der statische Build liegt anschließend in `dist/`. `dist/index.html` enthält die vorgerenderte Startseite mit Profil, Projekten, Erfahrungen und Kontakt, im Browser übernimmt React das HTML und macht den Chat interaktiv. Für die Prüfung mit und ohne JavaScript liefert `bun run preview` den Build unter `http://127.0.0.1:4174` aus, andere Pfade ergeben `404`. Der Entwicklungsserver rendert die Seite dagegen erst im Browser.

## Backend und Qdrant (vorbereitet)

Für spätere Antworten aus freigegebenen Quellen ist Qdrant als interner Dienst ohne veröffentlichten Port vorbereitet. Nur das Backend unter `server/` erreicht ihn, die Wissensbasis bleibt leer. Beim Start lädt und prüft das Backend die Lebenslaufdaten aus einer eigenen JSONL-Datei außerhalb des Arbeitsbaums oder, solange keine eingerichtet ist, aus der fiktiven Vorlage `server/examples/cv.example.jsonl`. Öffentlich gibt es daraus nur einen ausdrücklich freigegebenen Anzeigenamen für den Titel der Startseite aus, sonst den Beispielnamen. Die Seite nutzt das Backend noch nicht. Voraussetzung ist Docker Engine ab 28 mit dem Compose-Plugin.

```sh
cp .env.example .env                         # eigenen Schlüssel eintragen, optional CV_DIR für die eigene Lebenslaufdatei
docker compose up -d --wait qdrant
docker compose run --rm backend               # Lebenslaufdaten laden und Verbindung prüfen
docker compose run --rm backend bun test ./server   # Unit- und Integrationstests im internen Netz
```

Konfiguration, Zugriffsschutz, Ausfall und die lokale Ablage von Datenspeicher, Snapshots und Quelldateien stehen in [docs/Konfiguration.md](./docs/Konfiguration.md), Abschnitt 10. Aufbau, Pflichtfelder und Prüfung der Lebenslaufdaten stehen in [docs/Lebenslaufdaten.md](./docs/Lebenslaufdaten.md).

## Eigenen Klon einrichten

Die Vorlage enthält keine persönlichen Angaben. So entsteht daraus die eigene Website:

1. Aus der Vorlage ein eigenes, privates Repository anlegen und klonen. Der Name des Arbeitsverzeichnisses ist frei wählbar.

   ```sh
   git clone <Repository-URL> its-me
   cd its-me
   bun ci
   bun run dev
   ```

2. Den Paketnamen in `package.json` (Vorgabe `its-me`) sowie Dokumenttitel und Beschreibung in `index.html` (Vorgabe „Its me! – …“) anpassen.
3. Beispielfragen, Demo-Antworten, Quellen und die Bereiche Profil, Projekte und Kontakt in `src/demoData.ts`, Werdegang (Stationen), Fähigkeiten und Arbeitsproben in `src/experience.ts` durch eigene, freigegebene Inhalte ersetzen. Mit echten Inhalten `USES_DEMO_DATA` in `src/demoData.ts` auf `false` setzen, dann entfällt die Pille „Demo · Beispieldaten“.
4. Die Tests unter `tests/` und `e2e/` an die eigenen Inhalte anpassen, vor allem `tests/document.test.ts` (Titel und Beschreibung), `tests/template.test.ts` (Name der Vorlage), `tests/app.test.tsx`, `tests/chat.test.ts` und `e2e/nutzerwege.spec.ts`. Danach alle Prüfungen aus dem Abschnitt oben ausführen.
5. Zugangsdaten, private Rohdaten (etwa für eine spätere Wissensbasis) und maschinenspezifische Pfade nicht einchecken. Der Qdrant-Schlüssel gehört in `.env`, reale Quelldateien, Exporte und Snapshots nach `data/`. Beides ist von Git ignoriert. Die eigene Lebenslaufdatei entsteht als Kopie von `server/examples/cv.example.jsonl` außerhalb des Arbeitsbaums, ihr Verzeichnis steht in `.env` unter `CV_DIR` ([docs/Lebenslaufdaten.md](./docs/Lebenslaufdaten.md)). Die Vorlage selbst bleibt fiktiv.
6. Für eine geschützte Vorschau in Vercel nur den eigenen Klon freigeben (Abschnitt „Geschützte Testvorschau“).

## Klickbarer Prototyp

Die Startseite öffnet als Chat im Dark Mode. Die Navigation führt innerhalb derselben Seite zu Chat, Profil, Projekten, Erfahrungen und Kontakt, die Adresse bleibt dabei `/`. Die Navigationspunkte sind Schaltflächen und lassen sich mit Tab, Enter und Leertaste bedienen. Unter „Erfahrungen“ steht ein interaktiver Lebenslauf: Eine gewählte Fähigkeit zeigt die Abschnitte der Arbeitsproben, die sie belegen. Erste Arbeitsprobe ist diese Website: Sie erklärt den Aufbau der Single-Page-Anwendung, die vorgesehenen Aufgaben des Backends und den Zweck von Qdrant und weist den Stand für umgesetzte, offene und geplante Teile getrennt aus. Für Backend und Qdrant sind nur die Infrastruktur mit leerer Wissensbasis und das Einlesen der Lebenslaufdaten vorbereitet, Suche und Modellantworten sind nicht verfügbar ([DESIGN.md](./DESIGN.md), Abschnitt 8). Beispielfragen und freie Eingaben liefern Demo-Antworten aus `src/demoData.ts`. Zitatnummern und Quellenkarten öffnen das Quellenpanel. Im Hintergrund bewegen sich drei weiche Farbflächen langsam per CSS, bei reduzierter Bewegung stehen sie still ([DESIGN.md](./DESIGN.md), Abschnitt 7). Es gibt kein Tracking, keine Speicherung des Chatverlaufs und keine Anfragen an ein Sprachmodell.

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

In Vercel ausschließlich den eigenen privaten GitHub-Klon (zum Beispiel `<owner>/Its_me`) freigeben. Vor dem ersten Preview-Deployment unter Deployment Protection die Vercel-Authentifizierung mit Standard Protection aktivieren. Dann einen Testbranch als Preview deployen. Die eingecheckte Konfiguration in `vercel.json` überspringt Builds im Produktionskontext.
