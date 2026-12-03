# Tests und Abdeckung

Teststufen, Befehle, Abdeckung je Bereich, Messgrenzen, begründete Ausnahmen und noch fehlende Tests für **Its me**. Konfiguration der Skripte und der CI: [Konfiguration.md](./Konfiguration.md), Abschnitte 1 und 7.

## 1. Teststufen und Befehle

| Stufe | Befehl | Umfang | Umgebung |
| :--- | :--- | :--- | :--- |
| Unit- und Komponententests | `bun run test:frontend` | Chat-Logik, Beispieldaten, Erfahrungen samt Abgleich des Abschnitts „Prüfung“ mit Skripten, Schwellen und CI-Workflow, Komponenten, Navigation, Demo-Zustände, Vorrendern, Übernahme durch React, Schriften, Stylesheet-Regeln, Unabhängigkeit vom Backend, Name und Neutralität der Vorlage, Abdeckungsmessung an Messprojekten (Abschnitt 2.3), Qdrant-Infrastruktur und Schutz lokaler Daten (`tests/infrastructure.test.ts`, Abschnitt 5.1), Vorlage der Lebenslaufdaten und Schutz eigener Dateien vor Git und Build (`tests/cvData.test.ts`, Abschnitt 5.2) | `bun test` mit Happy DOM, Dateien unter `tests/` |
| Unit-Tests des Backends | `bun test ./server` | Konfiguration, Verbindungsprüfung und Start des Backends gegen einen nachgespielten Qdrant auf `127.0.0.1`: Erfolg, Ablehnung des Schlüssels, Serverfehler, fehlerhafte Antworten, Zeitüberschreitung, Ausfall. Prüfung und Laden der Lebenslaufdaten (`server/cv.test.ts`, `server/cvFile.test.ts`), Name für den Titel der Startseite (`server/startPage.test.ts`) und Start mit eigener, fehlender und ungültiger Datei | `bun test`, Dateien `*.test.ts` unter `server/`, auch in `bun run coverage` |
| Abdeckung | `bun run coverage` | Bun-eigene Zeilen- und Funktionsabdeckung und getrennte Messung von Frontend und Backend mit Anweisungen, Verzweigungen, Funktionen und Zeilen (Abschnitt 2) | wie Unit- und Komponententests |
| Build | `bun run build` | Statischer Build mit vorgerenderter Startseite, bricht bei weiteren HTML-Dokumenten oder fehlenden Schriftdateien ab | Bun |
| Browser-E2E | `bun run test:e2e` | Wichtigste Nutzerwege, Startansicht nach Entwurf, Schriften und Titelverlauf im gebauten Stand auf vier Zielgrößen (Abschnitt 4) | Playwright mit Chromium gegen `bun run preview` unter `http://127.0.0.1:4174` |
| Integration | `docker compose run --rm backend bun test ./server` | Verbindung des Backends über seine Konfiguration zu einer leeren Qdrant-Instanz, falscher Schlüssel, Ausfall des Dienstes (Abschnitt 5.1). Import der Lebenslaufdaten über den echten Startpunkt mit fiktiven Dateien (Abschnitt 5.2) | Backend-Container im internen Netz von `compose.yaml`, in der CI Job `integration` |

Unit-, Komponenten-, Abdeckungs- und Build-Prüfungen laufen lokal vor jedem Commit und in der CI bei jedem Push und Pull Request. Die Browser-E2E und die Integration mit Qdrant laufen in der CI ebenfalls bei jedem Push und Pull Request, lokal bei jeder Änderung an der Oberfläche bzw. an Backend und Infrastruktur.

Für die Browser-E2E braucht Playwright lokal einmalig den passenden Browser:

```sh
bunx playwright install --only-shell chromium
bun run test:e2e
```

`bun run test:e2e` baut vorher selbst neu. Fehlgeschlagene Tests hinterlegen einen Trace unter `test-results/e2e/` (von Git ausgeschlossen), anzusehen mit `bunx playwright show-trace <Pfad>/trace.zip`.

## 2. Abdeckung je Bereich

`bun run coverage` führt zwei Messungen aus:

1. **Bun-eigene Messung:** `bun test ./tests --coverage` mit `coverageThreshold = 1.0` aus `bunfig.toml`, danach prüft `scripts/check-coverage.mjs`, dass jede ausführbare Datei unter `src/` im Bericht steht und vollständige Zeilen- und Funktionsabdeckung hat. Das ist die bestehende Prüfgrenze und gilt unverändert weiter.
2. **Getrennte Messung je Bereich:** `scripts/measure-coverage.mjs` misst Frontend und Backend nacheinander im selben Lauf und hält den geprüften Commit fest. Für jeden Bereich startet es `bun test` mit `scripts/coverage-preload.mjs`. Diese Datei instrumentiert jede geladene Quelldatei des Bereichs mit Istanbul (`istanbul-lib-instrument`), weil Bun selbst keine Anweisungen und Verzweigungen zählt. Dateien, die kein Test lädt, kommen mit leeren Zählern in den Bericht, sodass ungetestete Dateien die Abdeckung senken statt zu fehlen.

| Bereich | Quellcode | Tests | Ergebnis |
| :--- | :--- | :--- | :--- |
| Frontend | alle `.ts`/`.tsx`-Dateien unter `src/` | `tests/` | `coverage/frontend/` |
| Backend | alle Code-Dateien unter `server/` außer `*.test.*` | `*.test.*` unter `server/` | `coverage/backend/` |

Der gemeinsame Istanbul-Bericht `coverage/lcov.info` enthält alle messbaren Dateien beider Bereiche einschließlich ungetesteter Dateien und ihrer Verzweigungen. Er ersetzt nach der Prüfung den Bun-Bericht. Jeder Bereich mit messbaren Dateien erhält einen Textbericht in der Ausgabe, `lcov.info` und `coverage-summary.json`. `coverage/summary.json` fasst Commit, lokale Änderungen, Schwellen, Status, Istwerte, unvollständige Dateien und Ausnahmen beider Bereiche zusammen. Der Status ist „gemessen“ oder, wenn ein Bereich keine messbaren Dateien hat, „kein Anwendungscode“. Ein leerer Bereich erscheint so weder als fehlend noch mit scheinbaren 100 %. Die Messung bricht ab, wenn Code außerhalb der Messbereiche liegt und keine Ausnahme aus Abschnitt 3 greift. So fällt etwa ein Backend in einem anderen Verzeichnis nicht unbemerkt aus der Messung.

### 2.1 Schwellen

Nach der ersten vollständigen Messung gelten für beide Bereiche je **100 %** für Anweisungen, Verzweigungen, Funktionen und Zeilen (`THRESHOLDS` in `scripts/coverage-config.mjs`). Die CI bricht ab, wenn ein Wert darunter fällt. Seit unter `server/` Code liegt, gilt die Schwelle auch für das Backend. Ohne messbaren Code würde die Messung das Backend als „kein Anwendungscode“ ausweisen. Das Frontend muss messbaren Code haben, sonst bricht die Messung ab.

### 2.2 Istwerte

| Bereich | Dateien | Anweisungen | Verzweigungen | Funktionen | Zeilen |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Frontend | 17, alle von Tests geladen | 100 % (215 / 215) | 100 % (123 / 123) | 100 % (104 / 104) | 100 % (190 / 190) |
| Backend | 7, alle von Tests geladen | 100 % (278 / 278) | 100 % (218 / 218) | 100 % (46 / 46) | 100 % (230 / 230) |

Die erste vollständige Messung ergab im Frontend 99,18 % Verzweigungen (122 / 123): In `src/components/SourcePanel.tsx` fehlte der Fall, dass beim Öffnen des Quellenpanels kein Element den Fokus hat. Ein Komponententest deckt ihn jetzt ab. Die Bun-eigene Messung meldet für alle 17 Dateien 100 % Zeilen und Funktionen. Das Backend (`server/config.ts`, `server/qdrant.ts`, `server/cv.ts`, `server/cvFile.ts`, `server/startPage.ts`, `server/start.ts`, `server/main.ts`) erreicht die Werte mit den Unit-Tests gegen den nachgespielten Qdrant und mit fiktiven Lebenslaufdateien. Die Fälle mit laufendem Dienst entfallen in dieser Messung (Abschnitt 6). Aktuelle Werte stehen nach jedem Lauf in `coverage/summary.json`.

### 2.3 Prüfung der Messung

`tests/coverage.test.ts` führt `scripts/measure-coverage.mjs` unverändert in kleinen Messprojekten aus, je einem temporären Git-Repository mit eigenem `src/`, `tests/` und bei Bedarf `server/`. Geprüft wird:
- Ein Bereich ohne messbare Dateien steht in Ausgabe und `coverage/summary.json` als „kein Anwendungscode“, die Messung besteht.
- Eine Datei, die kein Test lädt, geht mit leeren Zählern ein, steht als unvollständig im Bericht und lässt die Messung unter der Schwelle scheitern.
- Der gemeinsame LCOV-Bericht enthält auch ungetestete Dateien und Backend-Code.
- Backend-Code unter `server/` wird mit seinen Tests getrennt vom Frontend gemessen. Eine fehlende Verzweigung im Backend lässt nur das Backend scheitern.
- Code außerhalb der Messbereiche ohne begründete Ausnahme bricht die Messung ab, bevor ein Bericht entsteht.

## 3. Begründete Ausnahmen

Diese Code-Dateien liegen bewusst außerhalb der Messbereiche (`EXCEPTIONS` in `scripts/coverage-config.mjs`):

| Pfad | Begründung |
| :--- | :--- |
| `tests/` | Unit- und Komponententests samt Test-Hilfen (`tests/dom.ts`) |
| `e2e/` | Browser-E2E-Tests |
| `scripts/` | Build- und Prüfwerkzeuge. Die Logik des Vorrenderns liegt in `src/staticPage.tsx` und wird gemessen. `scripts/prerender.mjs` läuft bei jedem Build und bricht bei Fehlern ab. Die Abdeckungsmessung prüft `tests/coverage.test.ts` an Messprojekten (Abschnitt 2.3) |
| `eslint.config.mjs`, `playwright.config.ts` | Werkzeugkonfiguration |

Im Anwendungscode gibt es keine Ausnahmen und keine `istanbul ignore`-Kommentare.

## 4. Browser-E2E

`e2e/nutzerwege.spec.ts` prüft den gebauten, vorgerenderten Stand. Jeder Test läuft in vier Playwright-Projekten mit den Zielgrößen aus [DESIGN.md](../DESIGN.md), Abschnitt 4: `smartphone` (`390 × 844`), `tablet-hoch` (`820 × 1180`), `tablet-quer` (`1180 × 820`) und `desktop` (`1440 × 900`). Smartphone und Tablets laufen mit Touch und mobilem Viewport.

| Nutzerweg | Prüfung |
| :--- | :--- |
| Name der Vorlage | Dokumenttitel „Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)“, erste Projektkarte und Titel der ersten Arbeitsprobe „Its me!“, Quelle 1 der Demo-Antworten heißt „Its me!“. Das Profil trägt „Profil · Beispieldaten“ und nennt „Alex Beispiel“ als fiktiven Beispielnamen |
| Navigation | Alle fünf Punkte vollständig sichtbar, jeder Bereich erreichbar, `aria-current` am gewählten Punkt, Adresse bleibt `/`, keine Verlaufseinträge, „Im Chat fragen“ führt in den Chat |
| Startansicht | Pillen, jede Zeile von Titel und Untertitel sowie die Beispielfragen stehen auf der Spaltenmitte, die Spalte ist höchstens `760px` breit (Smartphone `16px` Seitenabstand). Abstand oben `clamp(40px, 13vh, 130px)`, Pille zu Titel `20px`, Titel zu Untertitel `16px`, Untertitel zu Beispielfragen `32px`, Titel `46px` / `56px` (Smartphone `32px` / `40px`), Untertitel höchstens `34em`. Der Hinweis zu den freigegebenen Quellen steht als Pille über dem Titel, über dem Eingabefeld steht nichts, „Beispielfragen“ ist nur für Screenreader da. Beide Pillen gleich gestaltet (`28px` hoch, Rahmen, Fläche, Geist Mono `12px`, Punkt `6 × 6 px` mit `8px` Abstand), nebeneinander oder untereinander mit `8px` Abstand. Ohne Demo-Pille bleibt der Titelblock stehen bzw. rückt auf dem Smartphone um die entfallene Pillenzeile nach oben, die übrige Pille steht mittig. Senden-Knopf als heller Kreis `44 × 44 px` mit dunklem Pfeil, auch gesperrt bei leerem Feld. Textcursor `2 × 22 px` mit Verlauf, senkrecht mittig und an der Einfügemarke, auch nach Pfeiltasten. Datenschutzsatz `10px` unter dem Eingabefeld in Outfit `12px` / `18px` mit Schloss `13 × 13 px`, darunter die Links in Geist Mono `11.5px`, je `24px` hoch mit `16px` Abstand, unterstrichen nur bei Hover und Tastaturfokus |
| Erfahrungen | Menüpunkt vollständig sichtbar und vom Seitenanfang per Tab erreichbar, sichtbarer Fokusrahmen, Enter öffnet den Bereich, `aria-current` und Fokus bleiben am Menüpunkt. Zwischenüberschriften Werdegang, Fähigkeiten und Arbeitsproben, Platzhalter im Werdegang, erste Arbeitsprobe „Its me!“ mit fünf Abschnitten und ihrem Stand („Backend und Qdrant“ als „Noch nicht umgesetzt“ mit Stand, Aufgaben des Backends und Zweck von Qdrant, „RAG-Funktionen“ als „Geplant“ ohne verfügbare Suche oder Modellantworten). „Tests und CI“ per Leertaste wählen und per Enter abwählen, Live-Region nennt die Zahl der Abschnitte. Adresse bleibt `/`, keine Verlaufseinträge |
| Chat | Beispielfrage durchläuft „Lädt“ und endet als Demo-Antwort mit drei Quellenkarten, freie Eingabe per Schaltfläche und Enter, unbekannte Frage endet als „Keine passende Quelle“ |
| Quellenansicht | Zitat und Karte öffnen das Panel, ab `1024px` rechts angedockt (`360px` bzw. `400px` breit, volle Höhe, Chat-Spalte bleibt `760px`), darunter als Bottom Sheet über dem Scrim (`38 %` bzw. `62 %` Höhe). Blättern, Schließen per Schaltfläche, Escape und Scrim, Fokus zurück zum Auslöser, Bereichswechsel schließt das Panel |
| Tastaturbedienung | Tab-Reihenfolge ab der Navigation, sichtbarer Fokusrahmen, Enter und Leertaste auf Navigationspunkten, Eingabe und Absenden per Tastatur, Zitat per Umschalt+Tab und Enter, Fokus im Panel, Escape mit Fokusrückgabe |
| Fehlerzustände | `?zustand=fehler` mit „Erneut versuchen“ und Fokus im Eingabefeld, `?zustand=keine-quelle` mit weiteren Fragen, `?zustand=laden` mit gesperrtem, blassem Senden-Knopf (Deckkraft `0.5`) und gesperrtem „Im Chat fragen“ |
| Reduzierte Bewegung | Mit `prefers-reduced-motion: reduce` stehen Farbflächen, Ladepunkte und Textcursor still, ohne Einschränkung laufen ihre Animationen |
| Ohne JavaScript | Alle fünf Ansichten untereinander sichtbar, Navigation und Eingabefeld entfallen, Hinweis zum Chat sichtbar, unter Erfahrungen sind Werdegang und der Abschnitt zu Backend und Qdrant lesbar |
| Schriften | Nur die beiden Schriftdateien `Outfit-<Hash>.woff2` und `GeistMono-<Hash>.woff2` vom eigenen Build, `document.fonts` meldet nur Outfit und Geist Mono als geladen. Titel, Verlaufswort, Untertitel, Beispielfragen, Navigation und Datenschutzsatz werden in Outfit gezeichnet, Hinweis-Pillen, Kategorien und Fußzeilenlinks in Geist Mono (`CSS.getPlatformFontsForNode`). Ein Testtitel mit „Jägy Öüß“ als Verlaufswort hat mit Verlauf dieselbe oberste und unterste Tintenzeile wie einfarbig. Bei zurückgehaltenen Schriftdateien behalten Kapsel, Pillen, Titel, Untertitel, Beispielfragen, Eingabefeld und Fußzeile beim Wechsel von der Ersatzschrift zu Outfit Lage und Höhe. Ohne lokale Ersatzschrift auf dem Gerät entfällt dieser letzte Test |

In jedem Test gelten außerdem:
- **Isolation:** Jede Anfrage an eine andere Adresse als den lokalen Build wird abgebrochen und lässt den Test scheitern.
- **Keine Konsolenfehler:** Fehler in der Browser-Konsole, etwa eine Abweichung beim Übernehmen des vorgerenderten HTML, lassen den Test scheitern.
- **Kein waagerechter Bildlauf:** Weder die Seite noch der Scrollbereich ragen über die Ansichtsbreite hinaus.

`bun run preview` (`scripts/serve-dist.mjs`) liefert `dist/` unter `127.0.0.1:4174` aus: `/` liefert die Startseite, Assets kommen unter ihrem Dateinamen, alle anderen Pfade ergeben `404`.

## 5. Integration und fehlende Tests

### 5.1 Integration mit Qdrant

`server/qdrant.integration.test.ts` prüft das Backend mit einer leeren Qdrant-Instanz. Das Backend verbindet sich dabei über seine eigene Konfiguration (`QDRANT_URL`, `QDRANT_API_KEY`). Weil Qdrant keinen veröffentlichten Port hat, läuft der Test im Backend-Container im internen Netz ([Konfiguration.md](./Konfiguration.md), Abschnitt 10.5) und in der CI im Job `integration` mit einer frischen Instanz als Service-Container.

| Fall | Erwartung | Braucht laufenden Dienst |
| :--- | :--- | :--- |
| Erreichbarkeit | `checkQdrant` meldet `ok`, die Version und `0` Collections | ja |
| Nichts anlegen | Drei Prüfungen nacheinander, die Zahl der Collections bleibt `0` | ja |
| Start des Backends | `startBackend` endet mit `0` und meldet „ist erreichbar, 0 Collections“ | ja |
| Falscher Schlüssel | Qdrant antwortet mit `401`, das Backend meldet `nicht-autorisiert` mit dem Hinweis auf `QDRANT_API_KEY` | ja |
| Ausfall | An einer Adresse ohne Dienst endet der Start mit `1` und der Meldung `nicht-erreichbar` mit Adresse und Ursache, ohne den Schlüssel | nein |

Ohne `QDRANT_URL`, etwa in `bun run coverage` auf dem Rechner, überspringt `bun test` die vier Fälle mit laufendem Dienst sichtbar („4 skip“). Der Ausfall läuft immer. Den Ausfall eines laufenden Dienstes zeigt zusätzlich `docker compose stop qdrant` mit anschließendem `docker compose run --rm --no-deps backend` (Exit-Code `1`). `tests/infrastructure.test.ts` prüft ohne Docker, dass `compose.yaml` und der CI-Job keinen Port veröffentlichen, dass nur das Backend im Netz von Qdrant hängt, dass Git und `.vercelignore` lokale Daten ausschließen und dass kein CI-Job Artefakte hochlädt. Außerdem gleicht er die Jobs des Workflows mit [Konfiguration.md](./Konfiguration.md), Abschnitt 7 ab.

### 5.2 Import der Lebenslaufdaten

Der Import liest die Datei aus `CV_FILE` oder die Vorlage `server/examples/cv.example.jsonl` ([Lebenslaufdaten.md](./Lebenslaufdaten.md)). Alle Tests nutzen fiktive Dateien in temporären Verzeichnissen außerhalb des Arbeitsbaums und setzen die Umgebung selbst, eine eigene Datei des Rechners oder aus `CV_DIR` fließt nie ein. Werte mit der Markierung „GEHEIM“ stehen für Inhalte, die in keiner Meldung und keiner Ausgabe vorkommen dürfen.

`server/cv.integration.test.ts` startet den echten Startpunkt `bun server/main.ts` als eigenen Prozess gegen einen nachgespielten Qdrant auf `127.0.0.1` und läuft deshalb lokal und im CI-Job `integration` gleich, ohne laufenden Dienst:

| Fall | Erwartung |
| :--- | :--- |
| Keine eigene Datei | Exit-Code `0`, Vorlage „weil CV_FILE nicht gesetzt ist“, Beispielname „Alex Beispiel“ |
| Datei fehlt | Exit-Code `0`, Rückfall auf die Vorlage „weil die Datei aus CV_FILE fehlt“, kein Pfad in der Ausgabe |
| Gültige eigene Datei | Exit-Code `0`, Zahl der Datensätze je Typ, freigegebener Anzeigename. Kein anderer Wert und kein Pfad in der Ausgabe |
| Lokal geänderter freigegebener Name | Nach dem nächsten Start erscheint der geänderte Name, der alte nicht mehr |
| Fehlender Freigabevermerk oder fehlender Anzeigename | Beispielname mit Begründung, der lokale Name erscheint nicht |
| Ungültiges JSONL | Exit-Code `3`, Fehler mit Zeile und Feld ohne Inhalt, keine Meldung zum Titel, also weder Teilbestand noch Rückfall, keine Anfrage an Qdrant |

Die Unit-Tests prüfen dazu jede Regel des Formats einzeln (`server/cv.test.ts`: Typen, Pflichtfelder, IDs, Monate, Jahre, einzeiliger Anzeigename mit höchstens 80 Zeichen, Freigaben, unbekannte Felder, UTF-8, doppelte IDs, Querbezüge, höchstens 20 Fehler), das Laden mit nicht lesbaren Pfaden, Größengrenze und fehlender Vorlage (`server/cvFile.test.ts`), die öffentliche Angabe (`server/startPage.test.ts`) und die Meldungen beim Start (`server/start.test.ts`).

`tests/cvData.test.ts` prüft den Schutz vor Git und Build: In einem Abbild aller Dateien, die Git aufnehmen würde, liegen eine fiktive eigene Datei unter `data/cv.jsonl` und eine zweite außerhalb, auf die `CV_FILE` zeigt. `git add --all` nimmt als einzige JSONL-Datei die Vorlage auf. `bun run build` erzeugt ein `dist/` ohne JSONL-Dateien, ohne die Inhalte beider fiktiver Dateien und ohne die längeren Texte der Vorlage. Außerdem prüft der Test, dass die Vorlage fiktiv ist, den Beispielnamen nicht freigibt, die Seite ihn gekennzeichnet zeigt und [Lebenslaufdaten.md](./Lebenslaufdaten.md) jedes Feld nennt. Dass kein CI-Job Artefakte hochlädt und `CV_FILE` in der CI nicht gesetzt ist, hält `tests/infrastructure.test.ts` fest.

### 5.3 Fehlende Tests

Diese Tests verlangt die Abnahme, sie lassen sich aber erst mit der zugehörigen Funktion schreiben:

| Fehlender Test | Grund |
| :--- | :--- |
| Integrationstests für Suche und Antworten aus Qdrant | Es gibt keine Collections, keine Embeddings und keine Modellanbindung |
| Browser-E2E für die Sprachwahl | Die Oberfläche hat keine Sprachwahl, sie ist nur auf Deutsch |

Weitere Integrationstests gehören mit dem Backend unter `server/`, laufen in der getrennten Backend-Messung (Abschnitt 2) und im CI-Job `integration` mit ausschließlich fiktiven Daten.

## 6. Messgrenzen

- **Zwei Messverfahren:** Bun misst Zeilen und Funktionen über JavaScriptCore. Istanbul zählt Anweisungen, Verzweigungen, Funktionen und Zeilen an der Quelldatei. Die Werte für Zeilen und Funktionen können sich deshalb in der Zahl unterscheiden, beide Verfahren verlangen 100 %.
- **Was als Verzweigung zählt:** Istanbul zählt `if`/`else`, ternäre Ausdrücke, `&&`, `||`, `??`, `switch` und Standardwerte von Parametern. Optionale Verkettung (`?.`) zählt nicht als Verzweigung. Reine Typangaben (`interface`, `type`) zählen nicht als Anweisungen.
- **Nur Unit- und Komponententests zählen:** Die Browser-E2E fließen nicht in die Abdeckung ein. Sie prüfen Wege, nicht Zeilen.
- **Happy DOM berechnet kein Layout:** Maße, Container Queries, Bottom Sheet, Bewegung und Fokusrahmen prüfen nur die Browser-E2E.
- **Ein Browser:** Die Browser-E2E laufen in Chromium, nicht in Firefox oder WebKit.
- **Stylesheet:** `src/styles.css` hat keine Abdeckung im engeren Sinn. Stylesheet-Tests in `tests/` prüfen Regeln und Tokens, die Browser-E2E berechnete Werte.
- **Backend:** Die Backend-Messung läuft auf dem Rechner ohne Qdrant. Die Fälle des Integrationstests mit laufendem Dienst entfallen dort und zählen nicht zur Abdeckung. Die 100 % erreichen die Unit-Tests gegen einen nachgespielten Qdrant. Ob das Backend mit echtem Qdrant zusammenarbeitet, zeigt nur die Integration (Abschnitt 5.1).

## 7. Tests mitpflegen

Bei jeder Funktionsänderung und jeder Fehlerkorrektur gilt:
1. Tests im selben Commit mitpflegen. Neue oder geänderte Wege bekommen Unit-, Komponenten- und, wenn sichtbar, Browser-E2E-Tests. Eine Fehlerkorrektur bekommt einen Test, der ohne die Korrektur scheitert.
2. Die Fehlerursache beheben. Tests, Schwellen und Ausnahmen werden nicht aufgeweicht, um eine Prüfung zu bestehen.
3. Auf dem finalen Stand die vollständigen relevanten Prüfungen erneut ausführen: `bun ci`, `bun run lint`, `bun run check`, `bun run test:frontend`, `bun run coverage`, `bun run build`, bei Änderungen an der Oberfläche `bun run test:e2e` und bei Änderungen an Backend oder Infrastruktur die Integration (`docker compose run --rm backend bun test ./server`).
