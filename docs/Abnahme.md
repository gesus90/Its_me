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

## 7. Hintergrundanimation

Lokale Abnahme der Farbflächen im Hintergrund ([DESIGN.md](../DESIGN.md), Abschnitt 7) vom 2. Dezember 2026.

### 7.1 Vorgehen

- **Prüfgegenstand:** Statischer Build aus `bun run build`, ausgeliefert aus `dist/` unter `127.0.0.1`. Google Chrome 157 ohne Oberfläche, gesteuert über das Chrome DevTools Protocol, Pixeldichte 1. Smartphone und Tablet liefen mit Geräteemulation.
- **Ansichten:** Smartphone `390 × 844`, Tablet Hochformat `820 × 1180`, Tablet Querformat `1180 × 820` und Desktop `1440 × 900`.
- **Kontrast:** Der Inhalt wurde ausgeblendet (`.frame { visibility: hidden; }`), die Animationen angehalten und auf feste Zeitpunkte gestellt. Gemessen wurde auf echten Pixeln des reinen Hintergrunds:
  - Fließtext (`--fg`, `--mfg`, `--ph`): hellste Hintergrundstelle in der Textspalte von der Kopfzeile bis unter die Fußzeile. Dort kann beim Scrollen jeder Text stehen.
  - Titelverlauf: pixelgenau. Zwei Zusatzaufnahmen liefern die Glyphenmaske und die Verlaufsfarbe je Pixel. Jeder Glyphenpixel wird gegen den Hintergrund an derselben Stelle gerechnet.
  - Zeitpunkte: `0s` und `38s` für alle Loops gemeinsam, dazu 125 Kombinationen unabhängiger Phasen der drei Flächen (je `0`, `25`, `50`, `75` und `100 %` des Loops).
- **Bewegung und Zeichnen:** Laufende Animationen über die Web-Animations-Schnittstelle, Compositing-Gründe der Flächen aus dem Layer-Baum, 6 Sekunden Performance-Trace bei laufender Animation.

### 7.2 Abweichung von den Beispielwerten

Mit den Deckkräften aus dem Entwurf (`28 %`, `20 %`, `10 %`) wurde die Vorgabe von mindestens `4,5 : 1` verfehlt:

| Ansicht | Titelverlauf `0s` | Titelverlauf `38s` | `--mfg` ungünstigste Stellung |
| :--- | :--- | :--- | :--- |
| Tablet Hochformat | `4,42 : 1` | `4,40 : 1` | `4,01 : 1` |
| Tablet Querformat | `4,74 : 1` | `4,05 : 1` | `4,63 : 1` |
| Desktop | `4,72 : 1` | `3,94 : 1` | `4,77 : 1` |

Der Titelverlauf hat schon auf dem leeren Seitenhintergrund nur rund `5 : 1`, jede Fläche hinter dem Titel kostet also Kontrast. Getestet wurden die Stufen `22/16/8 %`, `20/14/7 %` und `16/11/6 %`. Sie bestanden nicht: Am Desktop blieb der Titel in der ungünstigsten Stellung bei `4,23`, `4,30` bzw. `4,47 : 1`. Erst mit der halben Deckkraft (`14 %`, `10 %`, `5 %`) besteht jede Stellung. Das Verhältnis der drei Flächen zueinander bleibt dabei erhalten.

### 7.3 Ergebnis mit `14 %`, `10 %`, `5 %`

| Ansicht | Faktor `--k` | Blaue Fläche | Titelverlauf `0s` / `38s` / ungünstigste | `--mfg` `0s` / `38s` / ungünstigste | `--fg` ungünstigste | Spitzengeschwindigkeit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Smartphone | `0.7` | `700 × 490 px` | `5,03` / `5,03` / `5,02` | `6,30` / `6,58` / `6,30` | `13,77` | `5,4 px/s` |
| Tablet Hochformat | `0.85` | `850 × 595 px` | `4,80` / `4,79` / `4,63` | `5,84` / `6,08` / `5,56` | `12,34` | `6,5 px/s` |
| Tablet Querformat | `0.85` | `850 × 595 px` | `4,95` / `4,67` / `4,67` | `6,40` / `5,99` / `5,98` | `13,09` | `6,5 px/s` |
| Desktop | `1` | `1000 × 700 px` | `4,95` / `4,59` / `4,59` | `6,32` / `6,08` / `6,03` | `13,18` | `7,7 px/s` |

Alle Kontrastwerte als Verhältnis zu `1`. Die Spitzengeschwindigkeit ist der größte Weg einer Fläche je Sekunde in der Mitte des Loops.

| Bereich | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Aufbau | `.bg` ist erstes Kind von `.app`, `aria-hidden`, `position: absolute`, `inset: 0`, `overflow: hidden`, `pointer-events: none`, `z-index: 0`. `.frame` mit `z-index: 1` darüber. Flächenmaße entsprechen `--k` je Ansicht | bestanden |
| Layout | Dokument, `body` und `.app` genau so groß wie der Viewport, kein Scrollbalken, kein horizontaler Bildlauf | bestanden |
| Animationen | Genau drei laufende Animationen `drift-blue`, `drift-violet`, `drift-coral` mit `38s`, `46s`, `54s`, `ease-in-out`, `alternate`, unendlich. Die Keyframes enthalten nur `transform`. Deckkraft der Flächen konstant `1`, kein `filter` | bestanden |
| Zeichnen | Die drei Flächen sind eigene Compositor-Ebenen (`ActiveTransformAnimation`, `WillChangeTransform`). Im 6-Sekunden-Trace gab es in keiner Ansicht ein `Paint`-Ereignis. Auf dem Smartphone trat einmalig ein `Layout` mit drei Objekten auf, das sich nicht wiederholte | bestanden |
| Quellenpanel | Angedockt (Desktop, Tablet quer) und als Bottom Sheet (Tablet hoch, Smartphone): Panel deckend in `--surface` (`rgb(23, 24, 29)`), Flächen unverändert und weiter animiert | bestanden |
| Zustände | Mit `?zustand=laden`, `?zustand=keine-quelle` und `?zustand=fehler` bleiben Maße und Verläufe der Flächen gleich, die Animationen laufen, kein Scrollbalken | bestanden |
| Reduzierte Bewegung | Mit `prefers-reduced-motion: reduce` keine Animation an den Flächen (`animation-name: none`), die Lage entspricht dem Anfangsbild bei `0s`, zwei Aufnahmen im Abstand von 2,5 Sekunden sind identisch | bestanden |

### 7.4 Hinweise

- **Verdeckter Tab:** Dass der Browser CSS-Animationen in verdeckten Tabs anhält, ist Browserverhalten und wurde nicht gesondert gemessen. Die Seite enthält dafür kein Skript.
- **Ladepunkte:** Die Ladepunkte im Zustand „Lädt“ animieren weiterhin ihre Deckkraft (DESIGN.md, Abschnitt 6.2). Das betrifft nicht die Hintergrundebene.
- **Grenzen der Prüfung:** Wie in Abschnitt 5 wurden Smartphone und Tablet emuliert. Die Sichtprüfung auf echten Geräten und die Feinabstimmung von Geschwindigkeit und Stärke stehen noch aus.

### 7.5 Abnahme wiederholen

1. `bun ci` und `bun run build` ausführen und `dist/` lokal unter `127.0.0.1` ausliefern.
2. In den Chrome-Entwicklerwerkzeugen unter „Rendering“ „Paint flashing“ einschalten. Die Hintergrundebene darf nicht aufblinken. Im Bereich „Layers“ erscheinen die drei Flächen als eigene Ebenen.
3. Im Bereich „Animations“ die drei Animationen anhalten und auf `0s` und `38s` stellen. An beiden Stellen den Kontrast von Titel, Einleitung und Fußzeile prüfen.
4. Unter „Rendering“ `prefers-reduced-motion: reduce` emulieren und neu laden. Die Flächen stehen still.
5. Je Ansichtsgröße aus Abschnitt 2 ein Zitat öffnen und `/?zustand=laden`, `/?zustand=keine-quelle` und `/?zustand=fehler` aufrufen. Der Hintergrund bleibt gleich, das Panel deckend.

## 8. Single-Page-Anwendung und statisches HTML

Lokale Abnahme der Single-Page-Anwendung unter `/`, des vorgerenderten HTML und des Bereichs „Erfahrungen“ ([DESIGN.md](../DESIGN.md), Abschnitte 1, 8 und 9) vom 2. Dezember 2026.

### 8.1 Vorgehen

- **Prüfgegenstand:** Statischer Build aus `bun run build`. Ein lokaler Static-Server unter `127.0.0.1` lieferte ausschließlich Dateien aus `dist/` aus und für andere Pfade `404`, zum Beispiel für `/profil`. Es gab keinen Rückfall auf `index.html`.
- **Browser:** Google Chrome 157 ohne Oberfläche, gesteuert über das Chrome DevTools Protocol, je Ansicht ein leerer Browserkontext. Smartphone und Tablet liefen mit mobiler Viewport-Emulation (Pixeldichte 3 bzw. 2), Desktop ohne Emulation. Für die Prüfung ohne JavaScript war die Skriptausführung abgeschaltet (`Emulation.setScriptExecutionDisabled`). Chrome meldete dann `(scripting: none)`.
- **Ansichten:** Smartphone `390 × 844`, Tablet Hochformat `820 × 1180`, Tablet Querformat `1180 × 820`, Desktop `1440 × 900`, zusätzlich Tablet-Splitscreen `320 × 820`.
- **Prüfungen:** Je Ansicht 37 Prüfungen mit echten Tastatur- und Mausereignissen, insgesamt 185. Gemessen wurden Adresse, Verlaufslänge, sichtbare Ansichten, Fokus, Layout, Konsole, Netzwerkanfragen und Browserspeicher.

### 8.2 Ergebnis

Im ersten Durchlauf gab es zwei Abweichungen (Abschnitt 8.3). Nach den Korrekturen sind alle 185 Prüfungen auf dem finalen Build bestanden.

| Bereich | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Startansicht mit JavaScript | Chat als einzige sichtbare Ansicht, „Chat“ mit `aria-current="page"`, Adresse genau `/`, Eingabefeld nach der Übernahme durch React frei, kein horizontaler Bildlauf | bestanden |
| Navigation | Fünf Punkte in einer Zeile mittig über dem Chat. Kapselbreite `347px` auf dem Smartphone (Spalte `358px`), `281px` bei `320px` (Spalte `288px`), sonst `446px`. Kein Wischen nötig | bestanden |
| Tastatur | Tab-Reihenfolge Chat → Profil → Projekte → Erfahrungen → Kontakt, Enter und Leertaste wechseln die Ansicht, Umschalt+Tab zurück, der Fokus bleibt auf dem gewählten Punkt, sichtbarer Fokusrahmen `2px` | bestanden |
| Adresse | Nach jedem Wechsel per Tastatur und Maus und nach „Im Chat fragen“ bleibt die Adresse `/`, die Verlaufslänge bleibt gleich | bestanden |
| Erfahrungen | Zwischenüberschriften Stationen, Fähigkeiten und Arbeitsproben, fünf Abschnitte der ersten Arbeitsprobe (diese Website), Karten innerhalb der Spalte, der Bereich beginnt oben. „Tests und CI“ zeigt nur „Prüfung“ und ist als gedrückt markiert, „Alle“ hebt die Auswahl auf | bestanden |
| Chat-Funktionen | Beispielfrage mit „Lädt“ und Demo-Antwort mit drei Zitaten und drei Quellenkarten. Quellenpanel angedockt (Tablet quer `360px`, Desktop `400px`, volle Höhe) bzw. als Bottom Sheet (Smartphone `523px` hoch, Tablet hoch `448px`, `320px` breit `508px`). Escape schließt mit Fokus zurück auf dem Zitat. Freie Eingabe ohne Quelle, `?zustand=fehler` mit „Erneut versuchen“, Fokus im Eingabefeld und anschließender Antwort | bestanden |
| Datenschutz | Nur Anfragen an den eigenen Server (12 bzw. 13 je Ansicht einschließlich Favicon), keine Einträge in Local Storage, Session Storage oder Cookies | bestanden |
| Konsole | Keine Fehler, Warnungen oder Ausnahmen, insbesondere keine Abweichung beim Übernehmen des HTML. Einzige Meldung ist das fehlende Favicon (Abschnitt 8.4) | bestanden |
| Ohne JavaScript | `(scripting: none)` erkannt. Alle fünf Ansichten untereinander sichtbar, die Texte von Profil, Projekten, Erfahrungen und Kontakt lesbar, Navigation, Eingabefeld, Beispielfragen, „Im Chat fragen“ und Fähigkeitsauswahl ausgeblendet, Hinweis zum Chat sichtbar. Die Seite scrollt als Ganzes (Smartphone `5011px` hoch), Bild-ab scrollt, kein horizontaler Bildlauf. Fokussierbar sind nur Impressum und Datenschutz. Geladen werden nur Dokument und Stylesheet, kein Skript. Die Adresse bleibt `/` | bestanden |

### 8.3 Abweichungen im ersten Durchlauf

#### B1 – Navigation bei `320px` unvollständig

- **Ansicht:** Tablet-Splitscreen quer, 1/3 (`320 × 820`). Die vier Zielgrößen waren nicht betroffen.
- **Beobachtet:** Mit fünf Punkten war die Kapsel `347px` breit, verfügbar waren `288px`. „Kontakt“ lag außerhalb der Kapsel und war nur per Wischen erreichbar.
- **Behebung:** Unter `360px` App-Breite haben die Navigationspunkte `0 5px` Innenabstand, `12px` Schrift und keinen Abstand untereinander. Die Kapsel ist dann `281px` breit.

#### B2 – Leerer Abschnitt „Fähigkeiten“ ohne JavaScript

- **Ansichten:** alle ohne JavaScript.
- **Beobachtet:** Die Fähigkeitsauswahl entfällt ohne JavaScript, unter der Überschrift „Fähigkeiten“ stand deshalb nichts.
- **Behebung:** Ohne JavaScript steht dort die Zeile „Gezeigt an den Arbeitsproben: …“ mit allen Fähigkeiten. Die Abschnitte der Arbeitsprobe nennen ihre Fähigkeiten ohnehin als Marken.

### 8.4 Hinweise

- **Favicon:** Wie in Abschnitt 5 fragt der Browser `/favicon.ico` beim eigenen Server an und erhält `404`. Das ist keine externe Anfrage.
- **Impressum und Datenschutz:** Die beiden Links in der Fußzeile gehören nicht zur Navigation und zeigen weiterhin auf Anker ohne Ziel. Ein Klick fügt der Adresse ein Fragment hinzu. Sie wurden nicht angeklickt. Wie beide Inhalte auf der einzigen Seite `/` erscheinen, ist ein offener Punkt ([DESIGN.md](../DESIGN.md), Abschnitt 10).
- **Indexierung:** `dist/index.html` enthält `noindex, nofollow`, Titel und Beschreibung. Die Schritte zur Freigabe stehen in [docs/Konfiguration.md](./Konfiguration.md), Abschnitt 3.
- **Grenzen der Prüfung:** Smartphone und Tablet wurden emuliert. Eine Stichprobe auf echten Geräten und mit Screenreadern steht noch aus.

### 8.5 Abnahme wiederholen

1. `bun ci` und `bun run build` ausführen. In `dist/index.html` prüfen, dass Profil, Projekte, Erfahrungen und Kontakt als Text im Startpunkt stehen.
2. `dist/` mit einem lokalen Static-Server unter `127.0.0.1` ausliefern, der für unbekannte Pfade `404` liefert.
3. Je Größe aus Abschnitt 8.1: Mit Tab durch die Navigation gehen, jeden Punkt mit Enter oder Leertaste wählen und nach jedem Wechsel Adresse und Verlauf prüfen. Unter „Erfahrungen“ eine Fähigkeit wählen und wieder „Alle“.
4. Im Chat eine Beispielfrage stellen, ein Zitat öffnen und mit Escape schließen, eine freie Frage ohne Quelle senden, `/?zustand=fehler` mit „Erneut versuchen“ prüfen.
5. In den Chrome-Entwicklerwerkzeugen unter „Einstellungen“ → „Debugger“ JavaScript deaktivieren und neu laden. Alle Bereiche stehen untereinander, die Adresse bleibt `/`, im Netzwerk-Tab erscheinen nur Dokument, Stylesheet und die beiden Schriftdateien (seit Abschnitt 9).

### 8.6 Nachprüfung der Arbeitsprobe

Erneute lokale Abnahme vom 2. Dezember 2026, nachdem die erste Arbeitsprobe zu dieser Website ergänzt wurde.

- **Änderungen:** Die Zusammenfassung nennt in der Ich-Form der Seite, was umgesetzt ist, wie Single-Page-Anwendung und serverseitige Anbindung aufgebaut sind und wie geprüft wird. Der Abschnitt „Prüfung“ nennt, dass Build, Tests und Seite ohne Backend auskommen. Ein neuer Test belegt, dass Code und Build keine Umgebungsvariablen, kein Qdrant-Paket und kein Skript für Qdrant oder Docker brauchen.
- **Testskript:** `test:frontend` ruft jetzt `bun test ./tests` auf. Mit `bun test tests` liefen lokal auch die Tests eines zweiten Git-Worktrees innerhalb des Repositorys mit, weil Bun `tests` als Namensfilter liest ([docs/Konfiguration.md](./Konfiguration.md), Abschnitt 1).
- **Ergebnis:** `bun ci`, `lint`, `check`, `test:frontend` (47 Tests in 4 Dateien), `coverage` (vollständige Abdeckung unter `src/`) und `build` ohne Fehler. Auf dem Rechner lief dabei kein Qdrant-Dienst.
- **Browser:** Statischer Build in Chrome 157 wie in Abschnitt 8.1, auf den vier Zielgrößen jeweils mit und ohne JavaScript. Alle 153 Prüfungen sind bestanden: Startansicht, Navigation per Tab, Enter und Leertaste, Adresse und Verlaufslänge, Erfahrungen mit Fähigkeitsauswahl, Chat mit Quellenpanel, „Keine passende Quelle“ und „Erneut versuchen“. Ohne JavaScript sind alle fünf Ansichten lesbar, und es werden nur Dokument und Stylesheet geladen. Weitere Pfade wie `/profil` und `/erfahrungen` liefern `404`.

### 8.7 Nachprüfung der Erfahrungen

Erneute lokale Abnahme vom 2. Dezember 2026 für den Menüpunkt „Erfahrungen“ und die erste Arbeitsprobe ([DESIGN.md](../DESIGN.md), Abschnitt 8).

- **Änderungen:** Die erste Zwischenüberschrift heißt „Werdegang“ statt „Stationen“, die Einleitung nennt Werdegang, Fähigkeiten und Arbeitsproben. Die Zusammenfassung der Arbeitsprobe behauptet keine bestehende serverseitige Anbindung mehr. Sie nennt jetzt, wie die Single-Page-Anwendung aufgebaut ist, welche Aufgaben das Backend übernehmen soll und wofür Qdrant gedacht ist. Der Abschnitt „Serverseitige Anbindung“ heißt „Backend und Qdrant“ und hat drei Absätze: Stand, Aufgaben des Backends und Zweck von Qdrant. „RAG-Funktionen“ beschreibt die geplante Antwort aus den gefundenen Abschnitten und sagt weiterhin, dass Suche und Modellantworten nicht verfügbar sind. „Prüfung“ nennt jetzt auch die Abdeckung mit Anweisungen und Verzweigungen, die Browsertests mit Playwright auf den vier Zielgrößen und den CI-Workflow.
- **Tests:** Ein Unit-Test gleicht den Abschnitt „Prüfung“ mit `package.json`, `tests/dom.ts`, `scripts/coverage-config.mjs`, `playwright.config.ts` und `.github/workflows/ci.yml` ab. Ein neuer Browsertest öffnet „Erfahrungen“ auf jeder Zielgröße vom Seitenanfang aus per Tab und Enter. Er prüft Fokus, Fokusrahmen, `aria-current`, Überschriften, Platzhalter, die fünf Abschnitte mit ihrem Stand und die Texte zu Backend und Qdrant. Außerdem wählt er „Tests und CI“ per Leertaste, hebt die Auswahl mit Enter wieder auf und prüft danach Adresse, Verlaufslänge und waagerechten Bildlauf. Der Browsertest ohne JavaScript prüft zusätzlich Werdegang und den Absatz zum Zweck von Qdrant.
- **Ergebnis:** `bun ci`, `lint`, `check`, `test:frontend` (75 Tests in 7 Dateien), `coverage` (Frontend 100 % für Anweisungen, Verzweigungen, Funktionen und Zeilen, Backend ohne Anwendungscode) und `build` ohne Fehler. `test:e2e` mit 88 bestandenen Tests (22 Tests auf vier Zielgrößen). Auf dem Rechner lief dabei kein Qdrant-Dienst, die Ports `6333` und `6334` waren frei.
- **Browser:** Statischer Build aus `bun run preview` in Chromium (Chrome for Testing 159) auf den vier Zielgrößen. Je Größe erreichte viermal Tab den Menüpunkt „Erfahrungen“, Enter öffnete den Bereich. Danach blieb die Adresse `http://127.0.0.1:4174/`, die Verlaufslänge änderte sich nicht, und die Konsole meldete keine Fehler. Weder die Seite noch der Scrollbereich liefen waagerecht über. Die Arbeitsprobe ist so breit wie die Spalte (`358px` auf dem Smartphone, sonst `760px`). Auf den Bildschirmfotos sind der Fokusrahmen am Menüpunkt, die Überschriften und der Stand „Noch nicht umgesetzt“ bzw. „Geplant“ auf allen Größen lesbar.

## 9. Schriften Outfit und Geist Mono

Lokale Abnahme vom 2. Dezember 2026 nach dem Wechsel von Space Grotesk, Manrope und JetBrains Mono zu Outfit und Geist Mono ([DESIGN.md](../DESIGN.md), Abschnitt 3).

### 9.1 Vorgehen

- **Prüfgegenstand:** Statischer Build aus `bun run build`, ausgeliefert aus `dist/` über einen lokalen Static-Server unter `127.0.0.1`, der für andere Pfade `404` liefert. Zum Vergleich lief derselbe Build mit den bisherigen Schriften.
- **Browser:** Google Chrome 157 ohne Oberfläche, gesteuert über das Chrome DevTools Protocol, je Ansicht ein leerer Browserkontext. Smartphone `390 × 844` (Pixeldichte 3), Tablet Hochformat `820 × 1180` (2), Tablet Querformat `1180 × 820` (2) und Desktop `1440 × 900` (1). `200 %` Zoom wurde als halbe CSS-Breite und -Höhe bei doppelter Pixeldichte nachgestellt: `195 × 422`, `410 × 590` und `720 × 450`.
- **Schriften:** Netzwerkanfragen, `document.fonts`, die tatsächlich gezeichneten Schriften je Element (`CSS.getPlatformFontsForNode`) und die berechneten Styles aller Elemente mit eigenem Text in allen fünf Ansichten, dazu eine Antwort mit Quellenkarten und geöffnetem Quellenpanel. Ohne JavaScript wurden die geladenen Dateien erfasst.
- **Abschneiden:** Der Titel lief als Originaltitel und als Testtitel „Frag Jägy Öüß, was du wissen möchtest: Größe, Typ, Übung, Äpfel.“ mit „Jägy Öüß“ als Verlaufswort. Das Verlaufswort wurde einmal einfarbig und einmal mit derselben Verlaufsfläche (`background-clip: text`) in Weiß aufgenommen. Verglichen wurden oberste und unterste Tintenzeile und je Pixelzeile, ob Tinte fehlt. Am ganzen, einfarbigen Titel wurden der Abstand zur Oberkante des Scrollbereichs und die leeren Pixelzeilen zwischen den Titelzeilen gemessen.
- **Umschalten:** Laden mit der Drosselung „Slow 3G“ und „Fast 3G“ sowie mit um `3s` verzögerten Schriftdateien. Gemessen wurden die Layout-Shift-Einträge (`PerformanceObserver`) und die Lage von Kapsel, Eyebrow, Titel, Einleitung, Beispielfragen, Hinweis, Eingabefeld und Fußzeile vor und nach dem Eintreffen der Schriften. Beide Zustände wurden aufgenommen und angesehen.
- **Kontrast:** Wie in Abschnitt 7.1 für das Verlaufswort, bei `0s`, `38s` und 125 unabhängigen Stellungen der drei Farbflächen, Pixeldichte 1.

### 9.2 Ergebnis

| Abnahmepunkt | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Nur Outfit und Geist Mono | In allen sieben Ansichten genau zwei Schriftanfragen, `Outfit-<Hash>.woff2` und `GeistMono-<Hash>.woff2`, beide vom eigenen Server. `document.fonts` meldet Outfit `400 700` und Geist Mono `400 600` als geladen, die drei Regeln „Outfit Fallback“ bleiben ungeladen. Gezeichnet werden ausschließlich „Outfit“ und „Geist Mono“ als Webfont. Die bisherigen Schriften kommen weder im Quellcode noch im Build vor | bestanden |
| Titel vollständig | Siehe Tabelle unten. In jeder Ansicht stimmen oberste und unterste Tintenzeile des Verlaufsworts mit dem einfarbigen Wort überein. Zwischen den Titelzeilen liegen mindestens `4,8px` ohne Tinte (Testtitel mit „g“, „y“, „Ü“ und „Ä“), beim Originaltitel mindestens `9,3px`. Die oberste Tinte liegt mindestens `70px` unter der Oberkante des Scrollbereichs | bestanden |
| Kein sichtbarer Sprung | Mit der angepassten Ersatzschrift beträgt die Summe der Layout-Shifts höchstens `0,0003`. Titel, Einleitung, Beispielfragen, Hinweis, Eingabefeld und Fußzeile bleiben beim Wechsel an ihrer Stelle. Nur die Kapsel wird `6px` bis `7px` breiter und rückt `3px` zur Seite. Siehe C1 | bestanden |
| Etiketten in Geist Mono | In Geist Mono stehen Eyebrow, Kategorien, Status- und Stand-Tags, Freigabe-Tags, Panel-Kopf, Zitatnummern, Fähigkeitsmarken, der Hinweis vor der Eingabe und die Fußzeilenlinks. Etiketten stehen in Großbuchstaben (`500`, `11px` bzw. `12px`, `0.06em` bzw. `0.08em`). Hinweis, Fußzeilenlinks und Fähigkeitsmarken behalten wie im Entwurf ihre Schreibweise. Antworttext, Nutzer-Nachricht, Beispielfragen, Kartentexte, Paneltext und der Datenschutzsatz stehen in Outfit | bestanden |
| Kontrast und Maße | Kontrast siehe Tabelle unten. Eingabefeld, Senden-Knopf, Hinweis und Fußzeile haben in allen vier Ansichten dieselbe Lage und Größe wie vorher. Kapsel, Navigationspunkte, Karten und Panel behalten Höhe, Innenabstand, Rahmen und Radius. Geändert haben sich nur Maße, die aus den vorgegebenen Schriftgrößen folgen: Titel `50px` → `56px` hoch (Smartphone `76px` → `80px`), Einleitung `48px` → `52px`, Beispielfragen `106px` → `100px` (Smartphone je Karte `50px` → `47px`) und die Breite der Kapsel `445,7px` → `436px` (Smartphone `347,2px` → `338,2px`) durch die schmaleren Wortbreiten von Outfit | bestanden |
| Schriften im eigenen Build | `dist/` enthält beide Dateien mit gehashtem Namen. `dist/index.html` lädt sie vor, das Stylesheet verweist mit `url("./…")` auf dieselben Dateien und enthält keine `data:`-URL mehr. Ohne JavaScript lädt die Seite Dokument, Stylesheet und die beiden Schriftdateien und zeichnet Titel, Etiketten und Text in Outfit bzw. Geist Mono | bestanden |

| Ansicht | Zeilen Originaltitel / Testtitel | Verlaufswort einfarbig = mit Verlauf | Leere Pixelzeilen zwischen den Zeilen (Testtitel) |
| :--- | :--- | :--- | :--- |
| Smartphone `390` | 2 / 3 | ja | `9,0` / `5,7` |
| Tablet Hochformat `820` | 1 / 2 | ja | `5,0` |
| Tablet Querformat `1180` | 1 / 2 | ja | `5,0` |
| Desktop `1440` | 1 / 2 | ja | `5,0` |
| Smartphone bei `200 %` | 4 / 7 | ja | mindestens `4,8` |
| Tablet Hochformat bei `200 %` | 2 / 3 | ja | `9,5` / `6,5` |
| Desktop bei `200 %` | 2 / 3 | ja | `5,0` / `5,0` |

| Ansicht | Titelverlauf vorher ungünstigste Stellung | Verlaufswort „mich“ `0s` / `38s` / ungünstigste |
| :--- | :--- | :--- |
| Smartphone | `5,02 : 1` | `4,93` / `5,03` / `4,93 : 1` |
| Tablet Hochformat | `4,63 : 1` | `5,04` / `5,04` / `5,04 : 1` |
| Tablet Querformat | `4,63 : 1` | `4,94` / `4,98` / `4,94 : 1` |
| Desktop | `4,59 : 1` | `4,81` / `4,81` / `4,81 : 1` |

Der Verlauf liegt jetzt nur auf „mich“ und damit an einer anderen Stelle über den Farbflächen. Er bleibt in jeder Stellung über `4,5 : 1`. Farben und Deckkräfte sind unverändert.

### 9.3 Abweichungen im ersten Durchlauf

#### C1 – Layoutsprung beim Wechsel von der Systemschrift zu Outfit

- **Ansichten:** alle, sobald die Schriften erst nach dem ersten Zeichnen eintreffen. Das war bei „Slow 3G“ und „Fast 3G“ in allen Ansichten der Fall.
- **Beobachtet:** Mit dem Stapel `Outfit, ui-sans-serif, system-ui, sans-serif` zeichnete Chrome zuerst in der breiteren Systemschrift. Der Titel brach am Desktop und auf dem Tablet zweizeilig um (`112px` statt `56px`). Beim Wechsel zu Outfit rückten Einleitung und Beispielfragen um `56px` nach oben, auf dem Smartphone wurde eine Beispielfrage einzeilig. Summe der Layout-Shifts: Desktop `0,008`, Tablet Hochformat `0,013`, Smartphone `0,051`.
- **Ursache:** `font-display: swap` zeichnet sofort mit der Ersatzschrift. Das Vorladen allein reicht nicht, wenn das Stylesheet vor den größeren Schriftdateien eintrifft.
- **Behebung:** Die Ersatzschrift „Outfit Fallback“ steht im Stapel direkt hinter Outfit. Sie nutzt eine installierte Arial oder eine maßgleiche Schrift und ist über `size-adjust`, `ascent-override` und `descent-override` an Outfit angepasst ([DESIGN.md](../DESIGN.md), Abschnitt 3.1). Über den ganzen Seitentext weichen die gezeichneten Breiten danach je Gewicht um weniger als `1 %` von Outfit ab, einzelne Wörter um bis zu `6 %` (Navigationspunkte). Der Titel ist in der Ersatzschrift rund `3 %` breiter und bleibt trotzdem auf allen Zielgrößen bei derselben Zeilenzahl. Ergebnis siehe 9.2.

#### C2 – Schriften im Stylesheet eingebettet

- **Beobachtet:** `bun build` bettete beide Schriften als `data:`-URL in das Stylesheet ein und legte sie wegen der Vorladeangaben zusätzlich als Dateien ab. Der Browser hätte jede Schrift zweimal geladen, das Stylesheet war rund 82 KB groß.
- **Behebung:** `scripts/prerender.mjs` ersetzt die eingebetteten Schriften durch Verweise auf die Dateien im Build ([docs/Konfiguration.md](./Konfiguration.md), Abschnitt 5). Das Stylesheet ist jetzt rund 13 KB groß.

### 9.4 Hinweise

- **Pixelvergleich:** Bei Pixeldichte 1 und beim Smartphone mit `200 %` zeigt der Vergleich je eine Pixelzeile, in der das Verlaufswort keinen Pixel über halber Helligkeit hat. Es ist jeweils die unterste Zeile der Unterlängen. Sie ist vorhanden, nur heller geglättet (Helligkeit `117` statt `151`). Oberste und unterste Tintenzeile stimmen überein. Mit `0.5em` Polster statt `0.1em` ergibt sich bei Pixeldichte 1 dasselbe Bild. Es wird also nichts abgeschnitten.
- **Umlaute über Unterlängen:** In Outfit `600` reichen „Ä“, „Ö“ und „Ü“ `43px` über die Grundlinie, „g“ und „j“ `10px` darunter (bei `46px` Schrift). Bei `56px` Zeilenhöhe bleiben `3px`, bei `32px` / `40px` ebenfalls `3px`. Sie berühren sich auch dann nicht, wenn sie genau übereinanderstehen.
- **Bedienelemente bei `200 %` auf dem Smartphone:** Bei `195px` CSS-Breite bricht der Hinweis vor der Eingabe dreizeilig um, die Kapsel lässt sich wie vorgesehen seitlich wischen ([DESIGN.md](../DESIGN.md), Abschnitt 5).
- **Ersatzschrift auf anderen Geräten:** Geprüft wurde unter Linux mit `Liberation Sans`, die dieselben Maße wie Arial hat. Windows, macOS und iOS haben Arial. Wo keine der genannten Schriften installiert ist, etwa auf vielen Android-Geräten, gilt der übrige Stapel ohne Angleichung.
- **Frühere Netzwerkangaben:** Die Abschnitte 3 und 8 nennen die Schriften als `data:`-URL im Stylesheet. Seit diesem Wechsel lädt die Seite zusätzlich die beiden Schriftdateien vom eigenen Server.
- **Grenzen der Prüfung:** Smartphone und Tablet wurden emuliert. Safari und echte Geräte stehen noch aus.

### 9.5 Abnahme wiederholen

1. `bun ci` und `bun run build` ausführen. In `dist/` liegen `Outfit-<Hash>.woff2` und `GeistMono-<Hash>.woff2`, das Stylesheet enthält keine `data:font`-URL.
2. `dist/` mit einem lokalen Static-Server unter `127.0.0.1` ausliefern.
3. Im Netzwerk-Tab nach „Font“ filtern und neu laden: genau die beiden Dateien vom eigenen Server. Unter „Elements“ → „Computed“ → „Rendered Fonts“ für Titel, Einleitung und ein Etikett „Outfit“ bzw. „Geist Mono“ prüfen.
4. Je Größe aus Abschnitt 2 und bei `200 %` Zoom den Titel ansehen. In der Konsole testweise `document.querySelector(".hero h1").innerHTML = 'Frag <span class="spec">Jägy Öüß</span>, was du wissen möchtest: Größe, Typ, Übung, Äpfel.'` ausführen und Umlautpunkte und Unterlängen prüfen.
5. Unter „Netzwerk“ die Drosselung „Slow 3G“ wählen, den Cache abschalten und neu laden. Der Titel darf nicht umbrechen, Einleitung und Beispielfragen dürfen beim Eintreffen der Schriften nicht springen. Im Bereich „Performance“ zeigt „Layout Shifts“ nur die Kapsel.
6. `bun run test:e2e` prüft Schriftanfragen, gezeichnete Schriften, das Verlaufswort und die Lage beim Wechsel der Schrift auf allen vier Zielgrößen automatisch (Abschnitt „Schriften“ in `e2e/nutzerwege.spec.ts`, [Tests.md](./Tests.md), Abschnitt 4).

### 9.6 Nachprüfung

Erneute lokale Prüfung vom 2. Dezember 2026 auf dem Stand nach dem Angleichen der Startansicht an den Entwurf (Abschnitt 10) und dem Ergänzen der Browser-E2E.

- **Prüfgegenstand:** Frischer Build aus `bun run build` (`dist/` vorher geleert), ausgeliefert mit `bun run preview` unter `127.0.0.1:4174`.
- **Browser:** Chrome Headless Shell 159 aus Playwright `1.65.2`, je Ansicht ein leerer Browserkontext, Ansichten und `200 %` Zoom wie in 9.1 (Smartphone bei `200 %` mit Pixeldichte 6). Lokale Ersatzschrift war `Liberation Sans`.
- **Messung:** Wie in 9.1. Als Tinte gilt jedes Pixel, das in einem Farbkanal um mindestens 16 Stufen vom Hintergrund abweicht. Das ist strenger als in 9.2, die Abstände zwischen den Titelzeilen fallen deshalb kleiner aus. Für die Lage beim Wechsel wurde die Startansicht im ersten Bild mit der Ersatzschrift vermessen und aufgenommen (Aufnahme über das DevTools-Protokoll, die nicht auf die Schriften wartet) und nach dem Eintreffen der Schriften erneut.

| Abnahmepunkt | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Nur Outfit und Geist Mono | In allen sieben Ansichten je Seitenaufruf genau zwei Schriftanfragen an den eigenen Server, keine Anfrage an fremde Server. `document.fonts` meldet Outfit `400 700` und Geist Mono `400 600` als geladen. In Startansicht, Antwort mit Quellenpanel und den vier Bereichen zeichnet Chrome jeden Text ausschließlich in „Outfit“ oder „Geist Mono“ als Webfont. Alle Zeichen der Oberfläche (Umlaute, ß, „“, –, ·, …) liegen in beiden Teilmengen | bestanden |
| Titel vollständig | Originaltitel und Testtitel mit „Jägy Öüß“ als Verlaufswort: In allen sieben Ansichten stimmen oberste und unterste Tintenzeile des Verlaufsworts mit dem einfarbigen Wort überein, keine Pixelzeile hat nur einfarbig Tinte. Zwischen den Titelzeilen bleiben beim Testtitel mindestens `3px`, beim Originaltitel mindestens `9,7px` ohne Tinte | bestanden |
| Kein sichtbarer Sprung | Bei „Slow 3G“, „Fast 3G“ und um `3s` verzögerten Schriften behalten Pillen, Titel, Untertitel, Beispielfragen, Eingabefeld und Fußzeile in allen vier Zielgrößen Lage und Größe, der Titel bleibt bei derselben Zeilenzahl. Summe der Layout-Shifts höchstens `0,003`. Nur die Kapsel wird beim Wechsel `13px` (Smartphone) bzw. `15px` breiter und bleibt mittig | bestanden nach Korrektur (C3) |
| Etiketten in Geist Mono | Kategorien, Status- und Freigabe-Tags, Eyebrow und Panel-Kopf in Geist Mono `500`, `11px` bzw. `12px`, Großbuchstaben, `0.06em` bzw. `0.08em`. Hinweis-Pillen, Fußzeilenlinks und Fähigkeitsmarken in Geist Mono in ihrer Schreibweise. Kein Satz und keine Frage in Geist Mono | bestanden |
| Kontrast und Maße | Farben, Deckkräfte, Schriftgrößen und Maße von Karten, Panels, Pillen und Eingabefeld sind seit 9.2 unverändert, die Stylesheet-Tests bestehen. Die Korrektur betrifft nur die Ersatzschrift während des Ladens. Kontrastwerte siehe 9.2 | bestanden |
| Schriften im eigenen Build | `dist/` enthält genau `Outfit-<Hash>.woff2` und `GeistMono-<Hash>.woff2`, byte-gleich mit `fonts/`. `dist/index.html` lädt beide vor, das Stylesheet verweist auf dieselben Dateien und enthält keine `data:`-URL | bestanden |

#### C3 – Beispielfrage bricht in der Ersatzschrift um

- **Ansicht:** Smartphone `390 × 844`, sobald die Schriften erst nach dem ersten Zeichnen eintreffen. Das war bei „Slow 3G“, „Fast 3G“ und verzögerten Schriften der Fall.
- **Beobachtet:** In der Ersatzschrift stand „Welche Projekte kann ich mir ansehen?“ zweizeilig. Beim Wechsel zu Outfit wurde die Karte einzeilig (`68px` → `47px` hoch), und die Karte darunter rückte `21px` nach oben. Summe der Layout-Shifts bis `0,0078`.
- **Ursache:** Die Regel „Outfit Fallback“ für `400 500` war auf Outfit `400` abgestimmt. Outfit `500` ist im Verhältnis zu Arial schmaler, die Beispielfragen liefen in der Ersatzschrift `2,4 %` bis `4,6 %` breiter als in Outfit. Seit die Karten auf dem Smartphone das Etikett links neben der Frage zeigen (Abschnitt 10), reicht das für den Umbruch. Die Messung in 9.2 lag vor dieser Änderung.
- **Behebung:** Eine eigene Regel für `500` mit `size-adjust: 94.6%` ([DESIGN.md](../DESIGN.md), Abschnitt 3.1). Chrome rundet unter Linux die angepasste Größe auf ganze Pixel: Bei `14px` ergeben `94.6 %` bis `96 %` `13px`, ab `97 %` wieder `14px`. Die drei Beispielfragen der Startansicht sind in der Ersatzschrift jetzt `3,8 %` bis `6,1 %` schmaler als in Outfit und brechen nicht mehr um. Der Browsertest „beim Eintreffen der Schriften springt die Startansicht nicht“ hält die Schriftdateien zurück und vergleicht Lage und Höhe vor und nach dem Wechsel. Vor der Korrektur schlug er auf dem Smartphone fehl, danach besteht er auf allen vier Zielgrößen.

#### Hinweise

- **Kapsel:** In der Ersatzschrift ist die Kapsel `13px` bis `15px` schmaler als mit Outfit, in 9.2 mit Google Chrome 157 waren es `6px` bis `7px`. Ursache ist dieselbe Rundung (Navigation `14px` mit `94.6 %` ergibt `13px`). Die Regel für `600` gilt auch für Titel, Quellentitel und Schaltflächen und bleibt deshalb unverändert. Beim Wechsel bewegt sich nichts außer der Kapsel selbst.
- **Gegenprobe der Browsertests:** Mit vorübergehend auf `60 %` der Höhe begrenzter Verlaufsfläche und einer Monospace-Schrift im Untertitel schlugen beide neuen Schrifttests auf allen vier Zielgrößen fehl.
- **Grenzen der Prüfung:** Smartphone und Tablet wurden emuliert. Safari, Firefox und echte Geräte stehen weiter aus.

## 10. Startansicht nach Entwurf

Lokale Abnahme vom 2. Dezember 2026 nach dem Angleichen der Startansicht an den freigegebenen Entwurf ([DESIGN.md](../DESIGN.md), Abschnitt 4, Startansicht, und Abschnitt 5). Schriften, Titelverlauf, Hintergrund, Animation und Titeltext waren nicht Teil der Änderung.

### 10.1 Vorgehen

- **Prüfgegenstand:** Statischer Build aus `bun run build`, ausgeliefert aus `dist/` über einen lokalen Static-Server unter `127.0.0.1`. Zum Vergleich lief derselbe Build des vorherigen Stands (Commit `0f919db`).
- **Browser:** Google Chrome 157 ohne Oberfläche, gesteuert über das Chrome DevTools Protocol, Pixeldichte 1, je Lauf ein leeres Profil. Reduzierte Bewegung war emuliert, damit Cursor und Farbflächen für die Aufnahmen stillstehen. Ansichten: Desktop `1440 × 900`, Tablet Querformat `1180 × 820`, Tablet Hochformat `820 × 1180` und Smartphone `390 × 844`.
- **Messung:** Lage und Maße über `getBoundingClientRect` und berechnete Styles. Tastatur mit echten Tab-Ereignissen, Hover mit echter Mausbewegung. Für den Cursor: Klick ins Feld, Tippen, Pfeiltasten, Umschalt mit Pfeil und eine lange Eingabe. Die Sollposition ergibt sich aus der Textbreite bis zur Einfügemarke (Canvas `measureText` mit der Schrift des Felds) abzüglich des waagerechten Bildlaufs. Die Demo-Pille wurde im Dokument entfernt, wie es mit echten Daten der Fall ist. Die Zustände liefen über `?zustand=`, dazu eine Antwort mit geöffnetem Quellenpanel. Zusätzlich liefen die Ansicht ohne JavaScript (Skriptausführung abgeschaltet) und der Kontrastmodus (`forced-colors: active` emuliert).
- **Sichtvergleich:** Die Aufnahmen aller vier Ansichten wurden neben die Entwurfsbilder für Desktop, Tablet und Smartphone gelegt.

### 10.2 Ergebnis

| Abnahmepunkt | Gemessen | Ergebnis |
| :--- | :--- | :--- |
| Alles mittig | In allen vier Ansichten liegt die Mitte von Pillengruppe, Titel, Untertitel und Beispielfragen auf der Spaltenmitte (`720` / `590` / `410` / `195px`). Titel und Untertitel stehen mit `text-align: center`, der Untertitel ist `544px` breit (`34em`), auf dem Smartphone `358px`. Die Beispielfragen sind `760px` breit und dreispaltig, auf dem Smartphone `358px` und einspaltig. Kein horizontaler Bildlauf | bestanden |
| Abstände | Abstand oben `117` / `106,6` / `130` / `109,7px`, also `clamp(40px, 13vh, 130px)`. Pille zu Titel `20px`, Titel zu Untertitel `16px`, Untertitel zu Beispielfragen `32px` in allen Ansichten. Keine sichtbare Zwischenüberschrift, „Beispielfragen“ steht nur für Screenreader im Dokument | bestanden |
| Pillen | Beide `28px` hoch, Innenabstand links `12px`, Radius `999px`, Geist Mono `12px`, Punkt `6 × 6 px` mit `8px` bis zum Text. Breiten `320,8px` und `184px`, Abstand `8px`. Auf Desktop und Tablet nebeneinander, auf dem Smartphone untereinander. Über dem Eingabefeld steht keine Zeile mehr | bestanden |
| Demo-Pille entfernen | Desktop und Tablet: Der Titel bleibt an derselben Stelle (`235` / `224,6` / `248px` von oben), die Pille zu den freigegebenen Quellen rückt auf die Mitte. Smartphone: Die zweite Pillenzeile entfällt, der Titel rückt `36px` nach oben, die verbleibende Pille steht mittig mit `20px` Abstand zum Titel. Ein Test rendert die Pillen mit und ohne Demo-Pille | bestanden |
| Senden-Knopf | `44 × 44 px`, Fläche `rgb(232 234 237)` (`--ink`), Pfeil `rgb(14 15 19)` (`--inkfg`). Deckkraft `1` bei leerem Feld (gesperrt) und mit Eingabe (frei), `0.5` nur im Zustand „Lädt“ | bestanden |
| Textcursor | `2 × 22 px`, Verlauf `#4285f4`, `#34a853 35 %`, `#fbbc04 65 %`, `#ea4335`, senkrecht mittig im Feld (Abweichung `0px`), nativer Cursor transparent. Abweichung zur Sollposition höchstens `0,02px`: leer, nach 26 getippten Zeichen, nach siebenmal Pfeil links und nach einer langen Eingabe mit Bildlauf (115 Zeichen). Bei markiertem Text erscheint kein Cursor. Im Kontrastmodus gilt der native Cursor, die Verlaufsebene ist ausgeblendet | bestanden nach Korrektur (D1) |
| Datenschutzzeile und Fußzeile | Satz in Outfit `12px` / `18px`, mittig, Schloss `13 × 13 px`. Links in Geist Mono `11,5px`, nicht unterstrichen, je `24px` hoch, `16px` Abstand, `6px` unter dem Satz. Tab erreicht „Impressum“ nach 10 und „Datenschutz“ nach 11 Schritten, beide sind dann unterstrichen und haben den `2px`-Fokusrahmen. Hover unterstreicht nur den Link unter dem Mauszeiger | bestanden |
| Unverändert | Navigationskapsel (`436 × 46 px`, Smartphone `338,2 × 44 px`, gleiche Lage), Breite und Höhe der Antworten in „Lädt“, „Keine passende Quelle“, „Fehler“ und der Antwort mit Quellen sowie das Quellenpanel (`400 × 900`, `360 × 820`, `820 × 448,4`, `390 × 523,3px`) stimmen in allen vier Ansichten mit dem vorherigen Stand überein. Einziger Unterschied: Nach „Keine passende Quelle“ und „Fehler“ ist der Senden-Knopf bei leerem Feld nicht mehr blass (Deckkraft `1` statt `0.5`), wie für den Senden-Knopf vorgesehen | bestanden |
| Ohne JavaScript | `(scripting: none)` erkannt. Beide Pillen sichtbar, Titelblock mittig, Beispielfragen und Eingabefeld entfallen, Datenschutzsatz und beide Links sichtbar, kein horizontaler Bildlauf | bestanden |

### 10.3 Abweichung im ersten Durchlauf

#### D1 – Textcursor am rechten Feldrand abgeschnitten

- **Ansichten:** alle, sobald der Text länger als das Feld ist.
- **Beobachtet:** Steht die Einfügemarke am Ende eines langen Texts, scrollt der Browser sie an den rechten Rand des Felds. Der Cursor begann dort `0,7px` vor dem Rand. Die Ebene `.caret-line` schnitt ihn mit `overflow: hidden` bis auf diesen Rest ab. Die Position stimmte (Abweichung `0,01px`), nur war der Cursor nicht zu sehen.
- **Behebung:** Die Ebene ragt rechts um die Cursorbreite über das Feld hinaus (`inset: 0 -2px 0 0`). Ein Stylesheet-Test prüft das. In der Gegenprobe ist der Cursor am Ende des Texts vollständig sichtbar.

### 10.4 Hinweise

- **Oberer Abstand auf dem Smartphone:** Umgesetzt ist die Vorgabe `clamp(40px, 13vh, 130px)`, bei `390 × 844` sind das `109,7px`. Im Entwurfsbild für das Smartphone steht die Pille nur rund `38px` unter der Navigation, also nahe am Minimum von `40px`. Desktop (`117px`) und Tablet (`130px`) stimmen mit ihren Entwurfsbildern überein.
- **Farben:** Pillentext und Kategorie-Etiketten bleiben in `--mfg`, die Fußzeilenlinks ändern beim Hover ihre Farbe nicht. Die Entwurfsbilder zeigen hellere Pillen und blaue Etiketten, Farben gehörten aber nicht zu dieser Änderung.
- **Hinweis zu den freigegebenen Quellen:** Er steht nur noch in der Startansicht und entfällt mit dem Titelblock, sobald der Chatverlauf beginnt. Datenschutzsatz und Links bleiben in allen Zuständen sichtbar.
- **Grenzen der Prüfung:** Smartphone und Tablet wurden emuliert. Safari und echte Geräte stehen noch aus.

### 10.5 Abnahme wiederholen

1. `bun ci` und `bun run build` ausführen und `dist/` mit einem lokalen Static-Server unter `127.0.0.1` ausliefern.
2. Je Größe aus Abschnitt 2 die Startansicht neben das Entwurfsbild legen: Pillen, Titel, Untertitel und Beispielfragen stehen mittig, über dem Eingabefeld steht nichts.
3. In der Konsole `document.querySelectorAll(".hero .pill")[1].remove()` ausführen. Auf Desktop und Tablet bleibt der Titel stehen, die verbleibende Pille steht mittig.
4. Ins Feld klicken, tippen, mit den Pfeiltasten bewegen und einen langen Text eingeben. Der Verlaufscursor steht immer an der Einfügemarke, auch am rechten Rand. Mit Umschalt und Pfeil markieren: Der Cursor verschwindet.
5. Mit Tab zu „Impressum“ und „Datenschutz“: unterstrichen mit Fokusrahmen. Mit der Maus darüberfahren: unterstrichen. Sonst nicht unterstrichen.
6. `?zustand=laden` öffnen und eine Beispielfrage wählen: Der Senden-Knopf ist blass. Ohne Parameter nach einer Antwort bei leerem Feld: heller Kreis.

Die messbaren Punkte dieser Abnahme prüft seitdem auch die Browser-E2E auf allen vier Zielgrößen (`bun run test:e2e`, Gruppe „Startansicht“ und der Test zu `?zustand=laden`, siehe [Tests.md](./Tests.md), Abschnitt 4). Der Sichtvergleich mit den Entwurfsbildern bleibt eine Aufgabe von Hand.

## 11. Qdrant-Infrastruktur für das Backend

Lokale Abnahme vom 3. Dezember 2026 für Qdrant als internen Dienst, die Verbindung des Backends und die lokale Datenablage ([Konfiguration.md](./Konfiguration.md), Abschnitt 10). Die Wissensbasis blieb leer, es wurden keine Collections, Embeddings oder Inhalte angelegt.

### 11.1 Vorgehen

- **Umgebung:** Docker Engine 29.1 mit Compose-Plugin, Images `qdrant/qdrant:v1.20.3` und `oven/bun:1.4.5-slim`. Die lokale `.env` enthielt einen zufällig erzeugten Schlüssel.
- **Start:** `docker compose up -d --wait qdrant`, danach `docker compose run --rm backend` und `docker compose run --rm backend bun test ./server`.
- **Zugriff von außen:** Vom Rechner aus Anfragen an `127.0.0.1:6333` und an die Container-Adresse im Netz `qdrant-intern`, aus einem Container außerhalb des Netzes eine Anfrage an `http://qdrant:6333`.
- **Ausfall:** `docker compose stop qdrant`, dann `docker compose run --rm --no-deps backend`. Außerdem ein falscher Schlüssel bei laufendem Dienst und ein Start ohne `QDRANT_URL`.
- **CI-Job:** Der Job `integration` wurde mit denselben Images nachgestellt: Qdrant mit fiktivem Schlüssel und der Prüfung aus `--health-cmd` in einem eigenen Netz ohne Portfreigabe, das Backend in `oven/bun:1.4.5-slim` mit einem Abbild der versionierten Dateien (`git archive HEAD`), während die fiktiven Testdateien aus „Lokale Daten“ im Arbeitsbaum lagen. Danach wurden die Ausgabe des Jobs und das Protokoll von Qdrant nach dem Schlüssel und dem Testinhalt durchsucht und die verwendeten Actions in `ci.yml` geprüft.
- **Lokale Daten:** Testdateien mit einem eindeutigen, fiktiven Inhalt unter `data/quellen/`, `data/exporte/`, `data/snapshots/`, `notizen/*.jsonl`, `qdrant_storage/`, `storage/`, `snapshots/` und in `.env.local`. Danach `git status`, `git check-ignore -v`, `git add -A --dry-run`, `git ls-files --others --ignored --exclude-from=.vercelignore` und `bun run build` in ein zuvor gelöschtes `dist/` mit Suche nach dem Inhalt und dem Schlüssel. Die Testdateien wurden danach gelöscht.

### 11.2 Ergebnis

| Bereich | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Kein öffentlicher Port | `docker compose ps` zeigt `PublishedPort` `0` für `6333` und `6334`, `docker port its-me-qdrant-1` gibt nichts aus, `HostConfig.PortBindings` ist leer. `127.0.0.1:6333` lehnt die Verbindung ab | bestanden |
| Nur das Backend | Das Netz `its-me_qdrant-intern` ist intern und isoliert, die Bridge hat kein Gateway. Die Container-Adresse ist vom Rechner aus nicht erreichbar (Zeitüberschreitung nach 3 s). Ein Container außerhalb des Netzes kann `qdrant` nicht auflösen. Ohne Schlüssel antwortet `/collections` mit `401` | bestanden |
| Verbindung über die Konfiguration | `Backend: Qdrant 1.20.3 unter http://qdrant:6333 ist erreichbar, 0 Collections.`, Exit-Code `0` | bestanden |
| Integrationstest | `docker compose run --rm backend bun test ./server`: 45 Tests bestanden, keiner übersprungen, darunter die fünf Fälle aus [Tests.md](./Tests.md), Abschnitt 5.1 | bestanden |
| Ausfall | Gestopptes Qdrant: `Backend: Qdrant-Prüfung fehlgeschlagen (nicht-erreichbar). Qdrant unter http://qdrant:6333 ist nicht erreichbar (TypeError: getaddrinfo EAI_AGAIN qdrant).`, Exit-Code `1`. Falscher Schlüssel: `nicht-autorisiert` mit `HTTP 401`, Exit-Code `1`. Ohne `QDRANT_URL`: `Konfiguration unvollständig`, Exit-Code `2`. Keine Meldung enthält den Schlüssel | bestanden |
| CI-Job nachgestellt | Qdrant meldet `healthy`, keine Portfreigabe. `bun server/main.ts` endet mit `0`, `bun test ./server` mit 45 bestandenen Tests ohne übersprungene | bestanden |
| CI-Artefakte und Protokolle | Kein Job lädt Artefakte hoch, `ci.yml` nutzt nur `actions/checkout` und `oven-sh/setup-bun`. Das Abbild der versionierten Dateien enthält weder `data/` noch eine der Testdateien. Ausgabe des Jobs und Protokoll von Qdrant enthalten weder den Schlüssel noch den Testinhalt. Qdrant protokollierte nur lesende Zugriffe auf `/collections` (`200`, mit falschem Schlüssel `401`) | bestanden |
| Git | `git status` zeigt keine der Testdateien, `git check-ignore -v` nennt für jede die greifende Regel aus `.gitignore`, `git add -A --dry-run` nimmt keine auf. `.env.example` bleibt versioniert | bestanden |
| Build und Deployment | `dist/` enthält weder den Testinhalt noch den Schlüssel aus `.env` noch JSONL-, Snapshot- oder `.env`-Dateien. `.vercelignore` erfasst alle Testdateien und `.env`, nicht aber `.env.example` | bestanden |
| Datenspeicher | Die Volumes `its-me_qdrant-storage` und `its-me_qdrant-snapshots` liegen im Datenverzeichnis von Docker, außerhalb des Git-Arbeitsbaums | bestanden |
| Seite | Der Abschnitt „Backend und Qdrant“ der Arbeitsprobe nennt den neuen Stand und bleibt „Noch nicht umgesetzt“. Im statischen Build auf den vier Zielgrößen ohne waagerechten Bildlauf, ohne Konsolenfehler und ohne fremde Anfragen. Chat und Demo-Antworten sind unverändert | bestanden |

### 11.3 Hinweise

- **Isoliertes Netz:** Ohne die Option `isolated` hätte die Bridge eine Adresse auf dem Rechner, und Prozesse auf dem Rechner erreichten Qdrant über die Container-Adresse. Im ersten Durchlauf war das so, `/collections` antwortete dann mit `401`. Seit der Option ist auch das ausgeschlossen. Der Schlüssel bleibt als zweite Sicherung.
- **CI auf GitHub:** Der Job `integration` wurde lokal nachgestellt. Sein erster Lauf auf GitHub Actions folgt mit dem nächsten Push.
- **Alte Dateien in `dist/`:** `bun run build` leert `dist/` nicht. Dateien früherer Builds bleiben dort liegen, bis `dist/` gelöscht wird. Sie enthalten nur gebaute Seiten, aber die Suche nach Testinhalten ist nur in einem frisch erzeugten `dist/` aussagekräftig. Die CI baut immer in einen frischen Checkout.
- **Antworten ohne Schlüssel:** Qdrant gibt `/`, `/healthz`, `/livez` und `/readyz` ohne Schlüssel heraus. Sie enthalten Name, Version und Zustand, keine Inhalte.

### 11.4 Abnahme wiederholen

1. Die Schritte aus [Konfiguration.md](./Konfiguration.md), Abschnitt 10.5 ausführen.
2. `docker port its-me-qdrant-1` gibt nichts aus, `curl -m 3 http://127.0.0.1:6333/` scheitert.
3. Testdateien unter `data/` und eine Datei `*.jsonl` an anderer Stelle anlegen. `git status` zeigt sie nicht, `git check-ignore -v <Pfad>` nennt die Regel.
4. `dist/` löschen, `bun run build` ausführen und `dist/` nach dem Inhalt der Testdateien durchsuchen: kein Treffer. Danach die Testdateien löschen.
5. In `.github/workflows/ci.yml` prüfen, dass kein Schritt Artefakte hochlädt. `bun test ./tests/infrastructure.test.ts` hält das fest.

## 12. Import der Lebenslaufdaten

Lokale Abnahme vom 3. Dezember 2026 für die JSONL-Vorlage, den serverseitigen Import und die Ausgabe des Namens für den Titel der Startseite ([Lebenslaufdaten.md](./Lebenslaufdaten.md)). Alle Daten waren fiktiv. Es wurden keine Embeddings erzeugt, nichts in Qdrant angelegt und kein Modell angebunden.

### 12.1 Vorgehen

- **Umgebung:** Bun `1.4.5`, Docker Engine 29.1 mit Compose `v5.8.1`, Images `qdrant/qdrant:v1.20.3` und `oven/bun:1.4.5-slim`. Die lokale `.env` enthielt einen zufällig erzeugten Schlüssel und kein `CV_DIR`.
- **Prüfungen:** `bun ci`, `bun run lint`, `bun run check`, `bun run test:frontend`, `bun run coverage`, `bun run build` in ein zuvor gelöschtes `dist/` und `bun run test:e2e`.
- **Compose:** `docker compose config` mit und ohne `CV_DIR`, danach `docker compose up -d --wait qdrant`, `docker compose run --rm backend` und `docker compose run --rm backend bun test ./server`.
- **Eigene Datei über Compose:** Ein temporäres Verzeichnis außerhalb des Arbeitsbaums als `CV_DIR`, nacheinander ohne `cv.jsonl`, mit einer gültigen Datei und freigegebenem Namen, mit lokal geändertem Namen, ohne Freigabevermerk und mit ungültigen Zeilen. Jeder Wert außer dem Anzeigenamen trug die Markierung `FIKTIV`, danach wurden Ausgabe und Qdrant-Protokoll nach der Markierung, dem Pfad und dem Schlüssel durchsucht.
- **CI-Job nachgestellt:** Der Job `integration` mit denselben Images in einem internen Netz ohne Portfreigabe. Das Backend lief auf einem Abbild der Dateien, die Git aufnehmen würde, während eine fiktive eigene Datei unter `data/cv.jsonl` im Arbeitsbaum lag.
- **Seite:** Ansicht „Profil“ und Abschnitt „Backend und Qdrant“ im statischen Build auf `390 × 844`, `820 × 1180`, `1180 × 820` und `1440 × 900`.

### 12.2 Ergebnis

| Bereich | Geprüft | Ergebnis |
| :--- | :--- | :--- |
| Vorlage | `server/examples/cv.example.jsonl`: zehn Zeilen in UTF-8, je ein JSON-Datensatz, alle fünf Typen, Beispielname „Alex Beispiel“ ohne Freigabe. Der Anzeigename ist auf eine Zeile mit höchstens 80 Zeichen ohne Steuerzeichen begrenzt, damit er als einziger öffentlicher Wert weder den Titel umbricht noch Zeilen im Protokoll vortäuscht. Pflichtfelder, Typen und ein Beispiel zum Anpassen stehen in [Lebenslaufdaten.md](./Lebenslaufdaten.md), ein Test gleicht jedes Feld der Vorlage mit der Dokumentation ab | bestanden |
| Keine eigene Datei | `Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen, weil CV_FILE nicht gesetzt ist: 1 Profil, 2 Stationen, 3 Fähigkeiten, 2 Projekte, 2 FAQ. Titel der Startseite: Beispielname „Alex Beispiel“.`, Exit-Code `0` | bestanden |
| Datei fehlt | `CV_DIR` ohne `cv.jsonl`: Vorlage „weil die Datei aus CV_FILE fehlt“, Beispielname, Exit-Code `0` | bestanden |
| Gültige eigene Datei | `Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 1 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim Muster“.`, Exit-Code `0`, kein Wert mit `FIKTIV` und kein Pfad in der Ausgabe | bestanden |
| Lokal geänderter Name | Nach Änderung in der Datei und neuem Start: `freigegebener Anzeigename „Robin Probe“` | bestanden |
| Fehlender Freigabevermerk | `Titel der Startseite: Beispielname „Alex Beispiel“, weil kein Anzeigename zur Veröffentlichung freigegeben ist.`, der lokale Name erscheint nicht | bestanden |
| Ungültiges JSONL | `Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 2 Fehler:` mit `Zeile 2, Feld „answer“: fehlt.` und `Zeile 3: ist kein gültiges JSON. …`, Exit-Code `3`, keine Meldung zum Titel und keine Verbindungsprüfung, kein Inhalt in der Ausgabe | bestanden |
| Integrationstest | `docker compose run --rm backend bun test ./server`: 113 Tests bestanden, keiner übersprungen, darunter die sechs Fälle aus [Tests.md](./Tests.md), Abschnitt 5.2 | bestanden |
| CI-Job nachgestellt | Abbild mit 77 Dateien, kein `data/`, einzige JSONL-Datei die Vorlage. `bun server/main.ts` endet mit `0` und meldet die Vorlage, `bun test ./server` mit 113 bestandenen Tests ohne übersprungene. Qdrant ohne Portfreigabe | bestanden |
| CI-Artefakte und Protokolle | Kein Job lädt Artefakte hoch, `CV_FILE` ist in keinem Job gesetzt. Ausgabe des Jobs und Protokoll von Qdrant enthalten weder Testinhalte noch den Schlüssel, Qdrant protokollierte nur `GET /collections` | bestanden |
| Git | `.gitignore` nimmt nur die Vorlage aus `*.jsonl` aus. `git check-ignore` erfasst `data/cv.jsonl`, `server/examples/cv.jsonl`, `embeddings/`, `*.npy` und `*.faiss`. In einem Abbild nimmt `git add --all` als einzige JSONL-Datei die Vorlage auf | bestanden |
| Statischer Build | Frisches `dist/` mit `index.html`, einem Skript, einem Stylesheet und zwei Schriften. Keine JSONL-Datei, keine Texte der Vorlage. Im Abbild mit fiktiven eigenen Dateien unter `data/` und außerhalb (`CV_FILE` gesetzt) fehlen deren Inhalte in `dist/` | bestanden |
| Prüfkette | `bun run lint` und `bun run check` ohne Befund, `bun run test:frontend` 94 Tests, `bun run coverage` Frontend und Backend je 100 % für Anweisungen, Verzweigungen, Funktionen und Zeilen, `bun run test:e2e` 88 Tests auf vier Zielgrößen | bestanden |
| Seite | „Profil · Beispieldaten“ und „Alex Beispiel ist ein fiktiver Beispielname.“ in der Ansicht „Profil“, neuer Stand im Abschnitt „Backend und Qdrant“, der „Noch nicht umgesetzt“ bleibt. Kein waagerechter Bildlauf auf den vier Zielgrößen | bestanden |

### 12.3 Hinweise

- **Titel der Startseite:** Das Backend gibt den Namen beim Start aus. Die statische Seite fragt das Backend noch nicht an und zeigt die gekennzeichneten Beispieldaten. Überschrift und Dokumenttitel sind unverändert, weil ihre Formulierung offen ist ([DESIGN.md](../DESIGN.md), Abschnitt 10).
- **Kein Rückfall bei Fehlern:** Eine ungültige eigene Datei führt nicht zur Vorlage, sondern zu Exit-Code `3`. So wird eine fehlerhafte Datei nicht durch Beispieldaten verdeckt.
- **CI auf GitHub:** Der Job `integration` wurde lokal nachgestellt. Sein Lauf auf GitHub Actions folgt mit dem nächsten Push.

### 12.4 Abnahme wiederholen

1. `bun test ./server` und `bun test ./tests/cvData.test.ts` ausführen.
2. `docker compose run --rm backend` ohne `CV_DIR`: Die erste Zeile nennt die Vorlage und „Alex Beispiel“.
3. Die Vorlage in ein Verzeichnis außerhalb des Arbeitsbaums als `cv.jsonl` kopieren, einen Anzeigenamen mit `"publish": {"displayName": true}` eintragen und `CV_DIR=<Verzeichnis> docker compose run --rm backend` starten: Die erste Zeile nennt den Anzeigenamen. Ohne Freigabe erscheint wieder „Alex Beispiel“.
4. Eine Zeile der Kopie unvollständig machen: Exit-Code `3`, Meldung mit Zeile und Feld ohne Inhalt.
5. `dist/` löschen, `bun run build` ausführen und `dist/` nach den Inhalten der Kopie durchsuchen: kein Treffer. Danach die Kopie löschen.
