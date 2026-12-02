# Abnahme des klickbaren Prototyps

Protokoll der lokalen Abnahme vom 2. Dezember 2026. Es hält fest, was auf welchen Ansichtsgrößen geprüft wurde, welche Abweichungen es gab, wie sie sich nachstellen lassen und wie sie behoben wurden.

## 1. Vorgehen

- **Prüfgegenstand:** Statischer Build aus `bun run build`, ausgeliefert aus `dist/` über einen lokalen Server unter `127.0.0.1`. Der Ausgangsstand war der Prototyp nach dem Festlegen der Chat-Zustände in [DESIGN.md](../DESIGN.md), Abschnitt 6 (Commit `315f1bf`).
- **Browser:** Google Chrome 157 ohne Oberfläche, gesteuert über das Chrome DevTools Protocol. Smartphone und Tablet wurden mit Geräteemulation (Pixeldichte 2 bzw. 3, Touch-Emulation) geprüft, Desktop ohne Emulation. Jede Ansicht startete mit leerem Browserprofil.
- **Prüfungen:** Für jede Ansicht dieselbe Folge aus echten Maus- und Tastaturereignissen. Gemessen wurden Layout, berechnete Styles, Fokus, Netzwerkanfragen und Browserspeicher. Insgesamt sind es 550 Einzelprüfungen.
- **Gegenprobe:** Nach den Korrekturen lief dieselbe Prüffolge erneut auf dem neuen Build.

## 2. Ansichtsgrößen

| Ansicht | Viewport | Breitenstufe | Quellenpanel |
| :--- | :--- | :--- | :--- |
| Smartphone | `390 × 844` | schmal (unter `560px`) | Bottom Sheet, `62 %` |
| Tablet Hochformat | `820 × 1180` | mittel | Bottom Sheet, `38 %` |
| Tablet Querformat | `1180 × 820` | breit | angedockt, `360px` |
| Desktop | `1440 × 900` | breit | angedockt, `400px` |
| Tablet-Splitscreen quer, 1/3 | `320 × 820` | schmal | Bottom Sheet, `62 %` |
| Tablet-Splitscreen quer, 1/2 | `585 × 820` | mittel, Antwortspalte `489px` (kompakte Zustände mit Avatar) | Bottom Sheet, `38 %` |
| Tablet-Splitscreen quer, 2/3 | `775 × 820` | mittel | Bottom Sheet, `38 %` |
| Tablet-Splitscreen hoch, 2/3 | `500 × 1180` | schmal | Bottom Sheet, `62 %` |

Die Splitscreen-Größen decken die Bereiche zwischen den Container-Schwellen ab (unter `560px`, `560px` bis `655px` mit schmaler Antwortspalte, `656px` bis `1023px`).

## 3. Prüfbereiche und Ergebnis

Ergebnis im Ausgangsstand: 475 von 550 Prüfungen bestanden. 73 Fehlschläge gehen auf die sieben Abweichungen in Abschnitt 4 zurück. Die übrigen 2 waren ein Messfehler des Prüfablaufs (siehe Abschnitt 5). Nach den Korrekturen sind alle 550 Prüfungen bestanden.

| Bereich | Geprüft | Ergebnis nach Korrektur |
| :--- | :--- | :--- |
| Startansicht | Kopfzeile nur mit mittiger Navigation (kein Logo, keine Anmeldung), vier Navigationspunkte mit aktivem Chat, Beispielfragen ein- bzw. dreispaltig, Eingabefeld `60px`/`72px` hoch, Hinweise und Fußzeile ohne Scrollen sichtbar, Dark-Mode-Hintergrund, kein horizontaler Bildlauf | bestanden |
| Beispielfragen | Klick zeigt „Lädt“ mit gesperrtem Senden-Button, danach Demo-Antwort mit drei Zitaten und drei Quellenkarten, Kartenraster nach Antwortbreite, Avatar nach Breitenstufe, weitere Fragen, Frage oben im sichtbaren Bereich | bestanden |
| Quellenpanel | Zitat und Quellenkarte öffnen die richtige Quelle, angedockt mit voller Höhe ab `1024px` App-Breite (Chatspalte bleibt `760px`, Navigation über dem Chat zentriert), darunter Bottom Sheet mit Griff, Radius `28px` und Scrim. Blättern vor und zurück, Schließen über Escape, Schaltfläche und Scrim | bestanden |
| Navigation | Profil, Projekte und Kontakt mit je drei Karten und markiertem Navigationspunkt, „Im Chat fragen“ wechselt in den Chat und stellt die Frage | bestanden |
| Lange freie Eingabe | Ein Wort mit 77 Zeichen ohne passende Quelle erzeugt keinen horizontalen Bildlauf | bestanden |
| Zustand Lädt | Tag und Statuszeile in `--mfg`, drei Ladepunkte, Text-Skelett `100/80/55 %`, Quellen-Skelett nach Antwortbreite, Senden gesperrt, Eingabe beschreibbar, Navigation bedienbar, „Im Chat fragen“ gesperrt | bestanden |
| Zustand Keine passende Quelle | Ring-Statusmarke, Texte und Farben, Kartenmaße je Breitenstufe, keine Schaltfläche, keine Zitate oder Quellenkarten, weitere Fragen folgen | bestanden |
| Zustand Fehler | Tag und gefüllte Marke in `--danger`, Kartenrand `--danger-line`, Innenabstand je Breitenstufe, „Erneut versuchen“ mit Maßen nach DESIGN.md, Wechsel zurück zu „Lädt“ an derselben Stelle, Fokus im Eingabefeld, danach Antwort | bestanden |
| Tastatur | Tab-Reihenfolge Navigation → Beispielfragen → Eingabefeld → Impressum → Datenschutz mit sichtbarem Fokus, Enter auf Beispielfrage und Zitat, Fokus im Panel auf „Quellenpanel schließen“, Blättern per Tab und Enter, Escape mit Fokusrückgabe, Leertaste auf Navigationspunkten, Absenden mit Enter | bestanden |
| Nutzereinstellungen | Helles Systemschema ändert nichts am Dark Mode, bei reduzierter Bewegung stehen die Ladepunkte still (Deckkraft `0.8`) | bestanden |
| Netzwerk | Alle 337 Anfragen gingen an den eigenen Server: Dokument, gehashtes Stylesheet, gehashtes Skript und die automatische Browseranfrage nach `/favicon.ico`. Die Schriften sind als `data:`-URL im Stylesheet enthalten. Es gab keine Anfragen an Dritte, keine Tracker, keine Modellanfragen und keine WebSockets. Die Zahl der Anfragen entspricht genau den Seitenaufrufen, Chat-Interaktionen lösen also keine Anfragen aus | bestanden |
| Browserspeicher | `localStorage`, `sessionStorage`, Cookies, IndexedDB, Cache Storage und Service Worker sind nach dem vollständigen Durchlauf leer. Nach dem Neuladen ist der Chatverlauf leer | bestanden |
| Konsole | Keine Fehler, Warnungen oder Ausnahmen | bestanden |

## 4. Abweichungen im Ausgangsstand

### A1 – Horizontaler Bildlauf bei langen Wörtern

- **Ansichten:** Smartphone `390 × 844`, Splitscreen `320 × 820`, `585 × 820` und `500 × 1180`. Auf Tablet und Desktop tritt der Fehler erst bei noch längeren Wörtern auf.
- **Reproduktion:** Startseite öffnen. Ins Eingabefeld `Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenherstellungsbetrieb` eingeben und mit Enter absenden. Danach im Chatverlauf seitlich wischen.
- **Beobachtet:** Nutzer-Nachricht und zitierte Frage laufen aus Blase und Karte heraus, der Chatverlauf scrollt horizontal (Smartphone: Inhaltsbreite `687px` bei `390px` Viewport).
- **Vorgabe:** DESIGN.md 6.1, `overflow-wrap: anywhere` für Zustandstexte und `.u`.
- **Behebung:** `overflow-wrap: anywhere` für `.u` und `.state`.

### A2 – Fokus geht nach „Erneut versuchen“ verloren

- **Ansichten:** alle.
- **Reproduktion:** `/?zustand=fehler` öffnen und eine Beispielfrage wählen. Mit Tab auf „Erneut versuchen“ gehen und Enter drücken.
- **Beobachtet:** Die Schaltfläche verschwindet, der Fokus liegt auf `body`, Tastaturnutzer verlieren ihre Position.
- **Vorgabe:** DESIGN.md 6.4, der Fokus springt auf das Eingabefeld.
- **Behebung:** Die App legt den Fokus nach dem erneuten Versuch über eine Referenz auf das Eingabefeld.

### A3 – Fehlerzustand ohne Fehlerfarbe und Statusmarke

- **Ansichten:** alle.
- **Reproduktion:** `/?zustand=fehler` öffnen und eine Beispielfrage wählen.
- **Beobachtet:** Tag „Fehler“ in `--mfg` ohne Statusmarke, Kartenrand in `--bs`.
- **Vorgabe:** DESIGN.md 6.4, Tag und gefüllte Marke in `--danger`, Kartenrand `--danger-line`.
- **Behebung:** Tokens `--danger` und `--danger-line` sowie die zugehörigen Regeln ergänzt.

### A4 – „Keine passende Quelle“ ohne Ring-Statusmarke

- **Ansichten:** alle.
- **Reproduktion:** `/?zustand=keine-quelle` öffnen und eine Beispielfrage wählen.
- **Beobachtet:** Tag ohne Statusmarke.
- **Vorgabe:** DESIGN.md 6.3, Ring `6 × 6 px` mit `1.5px` Rand in `--mfg` und `8px` Abstand zum Tag-Text.
- **Behebung:** Statusmarke als `::before` des Tags ergänzt.

### A5 – Ladezustand unvollständig

- **Ansichten:** alle.
- **Reproduktion:** `/?zustand=laden` öffnen und eine Beispielfrage wählen.
- **Beobachtet:** Statuszeile in `--fg` statt `--mfg`, kein Quellen-Skelett unter dem Text-Skelett, die Antwortspalte ist kein Container `reply`.
- **Vorgabe:** DESIGN.md 6.2 und 6.6.
- **Behebung:** Statuszeile `.status` in `--mfg`, Quellen-Skelett `.skel-src` (ab `560px` Antwortbreite drei Platzhalterkarten, darunter eine), `.ab` mit `container: reply / inline-size;`.

### A6 – Keine kompakte Zustandsstufe bei schmaler Antwortspalte

- **Ansichten:** alle mit Antwortspalte unter `560px`: Smartphone `390 × 844` (`358px`), Splitscreen `320 × 820` (`288px`), `585 × 820` (`489px`) und `500 × 1180` (`468px`).
- **Reproduktion:** `/?zustand=fehler` bzw. `/?zustand=keine-quelle` öffnen, eine Beispielfrage wählen und Innenabstand der Karte sowie Breite von „Erneut versuchen“ messen.
- **Beobachtet:** Innenabstand `16px 18px 4px`, „Erneut versuchen“ nur so breit wie der Text.
- **Vorgabe:** DESIGN.md 6.5 und 6.6, Innenabstand `14px 16px 2px`, Schaltfläche in voller Kartenbreite (Smartphone `324px`), im Quellen-Skelett nur eine Platzhalterkarte.
- **Behebung:** Regeln unter `@container reply (max-width: 559px)` und `@container reply (min-width: 560px)`.

### A7 – Panel-Schaltflächen bei `320px` Breite zweizeilig

- **Ansicht:** Tablet-Splitscreen quer, 1/3 (`320 × 820`).
- **Reproduktion:** Eine Beispielfrage wählen und das erste Zitat öffnen.
- **Beobachtet:** „Nächste Quelle“ bricht auf zwei Zeilen um, beide Schaltflächen sind `48px` statt `44px` hoch.
- **Vorgabe:** DESIGN.md 5, Panel-Schaltflächen `44px`.
- **Behebung:** Innenabstand der Panel-Schaltflächen `0 12px`. Die Schaltflächen teilen sich die Breite ohnehin gleichmäßig, auf den übrigen Größen ändert sich das Erscheinungsbild nicht.

## 5. Hinweise ohne Handlungsbedarf

- **Ring-Statusmarke:** Chrome rundet Randbreiten auf ganze Pixel und meldet für den `1.5px`-Ring `1px` als berechneten Wert. Die CSS-Regel entspricht der Vorgabe.
- **Scrollbarer Panel-Inhalt:** In niedrigen Bottom Sheets (Splitscreen `585 × 820` und `775 × 820`) ist der Panel-Inhalt scrollbar. Chrome nimmt den Scrollbereich dann in die Tab-Reihenfolge auf (Schließen → Inhalt → Vorherige → Nächste Quelle), damit er sich per Tastatur scrollen lässt. Das ist erwartetes Browserverhalten. Im ersten Durchlauf hatte die Prüffolge diesen Schritt nicht berücksichtigt (die 2 Messfehler aus Abschnitt 3).
- **Fokus nach einer Beispielfrage:** Der gewählte Chip verschwindet mit der Startansicht. In Chrome führt der nächste Tab-Schritt direkt zum ersten Zitat der neuen Antwort.
- **Favicon:** Der Browser fragt `/favicon.ico` beim eigenen Server an und erhält `404`. Das ist keine externe Anfrage, ein Favicon gehört nicht zu den Vorgaben.
- **Grenzen der Prüfung:** Smartphone und Tablet wurden in Chrome emuliert. Eine Stichprobe auf echten Geräten (Safari auf iOS und iPadOS, Chrome auf Android) sowie mit echten iPadOS-Splitscreen-Größen steht noch aus.

## 6. Abnahme wiederholen

1. `bun ci` und `bun run build` ausführen.
2. Den statischen Build aus `dist/` mit einem lokalen Static-Server unter `127.0.0.1` ausliefern. Für die Netzwerkprüfung den Build statt des Entwicklungsservers verwenden, damit nur ausgelieferte Dateien betrachtet werden.
3. In Chrome die Geräteansicht der Entwicklerwerkzeuge öffnen und die Größen aus Abschnitt 2 einstellen.
4. Je Größe: Startansicht prüfen, eine Beispielfrage stellen, Zitat und Quellenkarte öffnen, blättern, mit Escape bzw. Scrim schließen, Profil, Projekte und Kontakt öffnen, „Im Chat fragen“ wählen und die lange Eingabe aus A1 absenden.
5. Je Größe `/?zustand=laden`, `/?zustand=keine-quelle` und `/?zustand=fehler` öffnen, eine Beispielfrage stellen und die Maße mit [DESIGN.md](../DESIGN.md), Abschnitt 6.5, vergleichen.
6. Die Tastaturfolge aus Abschnitt 3 nur mit Tab, Umschalt+Tab, Enter, Leertaste und Escape durchgehen.
7. Im Netzwerk-Tab prüfen, dass nur der eigene Server angefragt wird. Unter „Anwendung“ prüfen, dass Local Storage, Session Storage, Cookies, IndexedDB, Cache Storage und Service Worker leer bleiben. Danach neu laden und prüfen, dass der Chatverlauf leer ist.
