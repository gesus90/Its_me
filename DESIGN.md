# DESIGN.md

Verbindliche Gestaltungs- und Layoutvorgaben für **Its me** (erste Ausbaustufe: klickbarer Chat-Prototyp als Single-Page-Anwendung unter `/`).

## 1. Grundprinzipien

- **Ausschließlich Dark Mode:** Der Prototyp nutzt ausschließlich das dunkle Farbschema. Ein Theme-Umschalter ist in der ersten Ausbaustufe nicht vorgesehen.
- **Keine Anmeldung, kein Element oben links:** Die Kopfzeile enthält kein Logo links und keinen Anmelde-Button.
- **Zentrierte Navigation:** Die fünf Bereiche **Chat**, **Profil**, **Projekte**, **Erfahrungen** und **Kontakt** stehen gleichberechtigt in einer mittigen Kapsel-Navigation (`<nav>`). **Chat** ist beim Start dezent als aktiv markiert (`background: var(--muted)`, `aria-current="page"`). Auf Smartphones bleibt dieselbe Navigation kompakt ohne Menü-Button und ohne doppelte Direktlinks.
- **Eine Seite, eine Adresse:** Alle Bereiche sind Ansichten derselben Seite unter `/`. Die Navigationspunkte sind Schaltflächen (`<button type="button">`), keine Links. Ein Wechsel ändert weder Pfad noch Fragment und legt keinen Verlaufseintrag an. Der Fokus bleibt auf dem gewählten Navigationspunkt, der Fokusrahmen liegt innen (`outline-offset: -2px`), weil die Kapsel überstehende Ränder abschneidet.
- **Transparenz und Datenschutz:** Über dem Titel der Startansicht steht der Hinweis „Antworten nur aus freigegebenen Quellen“ als Pille, daneben, solange Beispieldaten verwendet werden, die gleich gestaltete Pille „Demo · Beispieldaten“. Die Ansicht „Profil“ nennt dann den Beispielnamen „Alex Beispiel“ aus der Vorlage der Lebenslaufdaten ausdrücklich als fiktiven Beispielnamen ([docs/Lebenslaufdaten.md](./docs/Lebenslaufdaten.md), Abschnitt 4). Unter dem Eingabefeld steht der Satz „Kein Tracking. Der Chatverlauf wird nicht gespeichert.“ mit Schloss-Symbol, darunter getrennt die Links zu Impressum und Datenschutz (Abschnitt 4, Startansicht).

## 2. Farb-Tokens (Dark Mode)

Orientierung an der Antigravity- / Pages-Farbpalette (`[data-theme="dark"]`):

| Token | Wert | Verwendung |
| :--- | :--- | :--- |
| `--background` | `#0e0f13` | Seitenhintergrund |
| `--surface` | `#17181d` | Karten, Eingabefeld, Quellenpanel |
| `--fg` | `#e8eaed` | Primärer Text |
| `--muted` | `#23252b` | Aktiver Navigationspunkt, Nutzer-Nachricht, Badge-Hintergrund |
| `--mfg` | `#9aa0a6` | Sekundärtext, Platzhalter, Metadaten |
| `--border` | `#2b2d34` | Standardrahmen |
| `--bs` | `#3c4048` | Verstärkter Rahmen (sekundäre Schaltflächen, Sheet-Griff) |
| `--primary` | `#4285f4` | Primärer Akzent, aktive Zitate und Karten |
| `--ph` | `#8ab4f8` | Primärer Akzenttext auf dunklem Hintergrund |
| `--ps` | `#1b2a47` | Hervorgehobener Flächenhintergrund (aktive Quellenkarte, Avatar) |
| `--ink` | `#e8eaed` | Kontrastfläche (Senden-Button, primäre Panel-Schaltfläche) |
| `--inkfg` | `#0e0f13` | Text/Icon auf `--ink` |
| `--success` | `#34d399` | Statuspunkt in den Hinweis-Pillen und Freigabe-Tag |
| `--danger` | `#f28b82` | Statusmarke und Tag-Text im Zustand „Fehler“ (Kontrast auf `--surface` 7,4 : 1) |
| `--danger-line` | `rgb(242 139 130 / 40%)` | Rahmen der Fehlerkarte |
| `--spec` | `linear-gradient(100deg, #4285f4 10%, #9b72cb 55%, #d96570 100%)` | Hervorgehobener Titel-Verlauf und Eingaberahmen |
| `--caret` | `linear-gradient(#4285f4, #34a853 35%, #fbbc04 65%, #ea4335)` | Textcursor im Eingabefeld (von oben nach unten Blau, Grün, Gelb, Rot) |
| `--glow-blue` | `rgb(66 133 244 / 14%)` | Blaue Farbfläche im Hintergrund (`#4285f4` aus `--spec`) |
| `--glow-violet` | `rgb(155 114 203 / 10%)` | Violette Farbfläche im Hintergrund (`#9b72cb` aus `--spec`) |
| `--glow-coral` | `rgb(217 101 112 / 5%)` | Korallfarbene Farbfläche im Hintergrund (`#d96570` aus `--spec`) |

## 3. Typografie und Schriften

Es gibt genau zwei Schriften. Beide werden aus dem eigenen Build ausgeliefert, es gibt keine Anfrage an Google Fonts oder ein anderes CDN:

| Schriftfamilie | Einsatzbereich | Datei (`fonts/`) |
| :--- | :--- | :--- |
| `Outfit` | Titel, Zwischenüberschriften, Fließtext, Chat-Antworten, Beispielfragen, Quellentitel, Navigation, Schaltflächen, Eingabe, Datenschutzsatz in der Fußzeile | `fonts/Outfit.woff2`, variabel, Gewichte `400` bis `700` |
| `Geist Mono` | Kleine Etiketten: Eyebrow, Kategorien (zum Beispiel „PROJEKTE“, „PROFIL“, „KONTAKT“, „PROJEKT“), Status- und Stand-Tags, Freigabe-Tag, Panel-Kopf, Zitatnummern, Fähigkeitsmarken, Hinweis-Pillen über dem Titel („Antworten nur aus freigegebenen Quellen“, „Demo · Beispieldaten“), Links „Impressum“ und „Datenschutz“ sowie der Demo-Zustand in der Fußzeile | `fonts/GeistMono.woff2`, variabel, Gewichte `400` bis `600` |

Beide Dateien sind Teilmengen mit dem Latin-Zeichensatz (inklusive Umlaute, ß, typografischer Anführungszeichen, Gedankenstrich und Mittelpunkt). Die Lizenztexte (SIL Open Font License 1.1) liegen als `fonts/OFL-Outfit.txt` und `fonts/OFL-GeistMono.txt` daneben.

### 3.1 Einbindung

- **`@font-face`** mit `font-display: swap`. `index.html` lädt beide Dateien mit `<link rel="preload" as="font" type="font/woff2" crossorigin>` vor dem Stylesheet vor.
- **Schriftstapel:** `--font-sans: "Outfit", "Outfit Fallback", ui-sans-serif, system-ui, sans-serif` und `--font-mono: "Geist Mono", ui-monospace, monospace`. Alle Regeln setzen Schriften nur über diese beiden Variablen.
- **Ersatzschrift beim Laden (`Outfit Fallback`):** Solange Outfit lädt, zeichnet der Browser mit einer lokal installierten Arial bzw. einer maßgleichen Schrift (`Liberation Sans`, `Arimo`, `Helvetica`), die über `size-adjust`, `ascent-override`, `descent-override` und `line-gap-override: 0%` an Outfit angeglichen ist. Ohne diese Angleichung bricht der Titel mit der breiteren Systemschrift zweizeilig um, und beim Wechsel zu Outfit springen Einleitung und Beispielfragen um `56px`. Es gibt vier Regeln: `400` mit Arial (`size-adjust: 99%`), `500` mit Arial (`94.6%`), `600` und `700` mit Arial Bold (`94.6%` bzw. `98.1%`). Outfit `500` läuft im Verhältnis zu Arial schmaler als Outfit `400`. Mit einer gemeinsamen Regel für `400` und `500` brach auf dem Smartphone eine Beispielfrage in der Ersatzschrift zweizeilig um, und die Karte darunter sprang beim Wechsel zu Outfit um `21px` nach oben. Ober- und Unterlänge entsprechen nach `size-adjust` denen von Outfit (`1000` und `260` je `1000`). Die Ersatzschrift wird nicht geladen, sie kommt über `local()` vom Gerät. Ist keine dieser Schriften installiert, gilt der übrige Stapel. Für Geist Mono ist keine Angleichung nötig, die üblichen Monospace-Schriften haben dieselbe Zeichenbreite von `0.6em`.

### 3.2 Größen

| Element | Schrift | Desktop und Tablet | Smartphone (App-Breite unter `560px`) |
| :--- | :--- | :--- | :--- |
| Titel (`.hero h1`, `.sec h1`) | Outfit `600`, `letter-spacing: -0.025em` | `46px` / `56px` | `32px` / `40px` |
| Fließtext und Untertitel (`body`, `.lead`) | Outfit `400` | `16px` / `26px` | `15px` / `24px` |
| Chat-Antworten und Zustandstexte (`.ab`) | Outfit `400` | `16px` / `27px` | `16px` / `27px` |
| Beispielfragen (`.chip .q`) | Outfit `500` | `14px` / `21px` | `14px` / `21px` |
| Quellentitel (`.sc b`) | Outfit `600` | `14px` / `20px` | `14px` / `20px` |
| Navigation (`.nav button`) | Outfit `600` | `14px` | `13px` (unter `360px` `12px`) |
| Schaltflächen (`.btn1`, `.btn2`, `.skill`) | Outfit `600` | `14px` | `14px` |
| Etiketten (`.eyebrow`, `.cat`, `.tag`, `.ok`, `.ph`) | Geist Mono `500`, Großbuchstaben | `11px` bis `12px`, `letter-spacing` `0.06em` bis `0.08em` | wie Desktop |
| Hinweis-Pillen (`.pill`) | Geist Mono `500` | `12px` / `16px` | wie Desktop |
| Datenschutzsatz (`.privacy`) | Outfit `400` | `12px` / `18px` | wie Desktop |
| Fußzeilenlinks und Demo-Zustand (`.foot a`, `.mode`) | Geist Mono `500` | `11.5px` / `16px` | wie Desktop |

- **Zeilenhöhe des Titels:** Outfit braucht mindestens `1.18`, damit Umlaute und Unterlängen nicht an die Nachbarzeile stoßen. `56 / 46` und `40 / 32` ergeben rund `1.22` und `1.25`.
- **Großbuchstaben:** Kategorien, Status-Tags, Freigabe-Tag, Eyebrow und Panel-Kopf stehen in Großbuchstaben. Die Hinweis-Pillen, die Fußzeilenlinks und die Fähigkeitsmarken behalten wie im Entwurf ihre Schreibweise.
- **Kein Fließtext in Geist Mono:** Sätze, Antworten, Beispielfragen und der Datenschutzsatz in der Fußzeile stehen immer in Outfit.

### 3.3 Titelverlauf

- Der Verlauf `--spec` liegt nur auf dem Wort „mich“ (`<span class="spec">mich</span>`), nicht auf dem ganzen Satz.
- Die Verlaufsfläche hat oben und unten Luft: `padding-block: 0.1em` vergrößert die Fläche, `margin-block: -0.1em` gleicht das aus, die Zeilenhöhe bleibt gleich. So werden Umlautpunkte und Unterlängen nicht abgeschnitten.
- `background-clip: text` mit `-webkit-background-clip: text`, `color: transparent` und `-webkit-text-fill-color: transparent` als Rückfall für ältere WebKit-Versionen.
- Abnahme mit Messwerten: [docs/Abnahme.md](./docs/Abnahme.md), Abschnitt 9.

## 4. Layout, Zielgrößen und Container Queries

Die Oberfläche muss für alle vier Zielgrößen ausgelegt und abgenommen werden:
- **Desktop:** `1440 × 900`
- **Tablet Querformat:** `1180 × 820`
- **Tablet Hochformat:** `820 × 1180`
- **Smartphone:** `390 × 844`

### Responsive Regeln

- **Zentrale Spalte:** `.col` nutzt `max-width: 760px`, zentriert innerhalb `.chat`.
- **Container Queries:**
  - `.app` (`container-name: app`): Ab `@container app (min-width: 560px)` werden die drei Beispiel-Chips nebeneinander (`repeat(3, 1fr)`) dargestellt; darunter (`max-width: 559px`) einspaltig als kompakte horizontale Zeilen, der Assistant-Avatar (`.av`) wird ausgeblendet und Abstände/Radien werden verkleinert (`padding: 0 16px`, `.cm` mit `border-radius: 20px`).
  - `.a .t` (`container-name: ans`): Ab `@container ans (min-width: 560px)` stehen bis zu drei Quellenkarten nebeneinander (`repeat(3, 1fr)`), darunter einspaltig.
  - `.ab` (`container-name: reply`): Antwortspalte für die Chat-Zustände. Unter `560px` gelten kompakte Zustandskarten, ab `560px` ein dreispaltiges Quellen-Skelett (Details in Abschnitt 6).
- **Keine Viewport-Breakpoints:** Breitenabhängige Regeln stehen ausschließlich in Container Queries. `@media` wird nur für Nutzereinstellungen wie `prefers-reduced-motion` und `scripting` verwendet.
- **Geöffnetes Quellenpanel (`.pn`):**
  - **Desktop (`1440 × 900`) und Tablet Querformat (`1180 × 820`):** Ab `@container app (min-width: 1024px)` dockt das Quellenpanel rechts an (`width: 400px`, zwischen `1024px` und `1279px` App-Breite `360px`) und reicht bis nach oben. Die Navigation (`<header>`) sitzt in der Chat-Spalte (`.chat`), sodass sie über dem Chat zentriert bleibt.
  - **Tablet Hochformat (`820 × 1180`) und Smartphone (`390 × 844`):** Bis `@container app (max-width: 1023px)` öffnet sich das Quellenpanel als Bottom Sheet mit abgedunkeltem Hintergrund (`.scrim`), `border-radius: 28px 28px 0 0` und Griffleiste (`height: 38%` auf Tablet hoch, `62%` unter `560px` App-Breite).

### Startansicht

Auf allen Zielgrößen gilt dasselbe Layout. Pillen, Titel, Untertitel und Beispielfragen stehen mittig in der Spalte `.col` (höchstens `760px`), nichts hängt links.

- **Titelblock (`.hero`):** `text-align: center`, Abstand oben `clamp(40px, 13vh, 130px)`, unten `32px`. Abstand Pille zu Titel `20px`, Titel zu Untertitel `16px`, Untertitel zu Beispielfragen `32px`.
- **Hinweis-Pillen (`.pills`, `.pill`):** Über dem Titel, als Gruppe mittig mit `8px` Abstand. Passen beide nicht nebeneinander, stehen sie mittig untereinander, auf dem Smartphone (`390px`) ist das der Fall. Jede Pille ist `28px` hoch (`min-height`), hat den Innenabstand `4px 12px`, Rahmen `1px` `--border`, `border-radius: 999px`, Fläche `--surface` und Text in Geist Mono `500` `12px` / `16px` in `--mfg`. Vor dem Text steht ein Punkt `6 × 6 px` in `--success` mit `8px` Abstand. Einzeilig ergibt sich die Höhe aus `min-height`, das Polster oben und unten greift nur, wenn der Text in sehr schmalen Fenstern umbricht.
- **Demo-Pille:** „Demo · Beispieldaten“ ist die zweite, gleich gestaltete Pille. Sie hängt an `USES_DEMO_DATA` in `src/demoData.ts` und entfällt mit echten Daten. Die Pille zu den freigegebenen Quellen bleibt dann mittig, der Abstand zum Titel bleibt `20px`. Auf Desktop und Tablet steht der Titel danach an derselben Stelle, auf dem Smartphone entfällt die zweite Pillenzeile und der Titel rückt um sie nach oben.
- **Titel:** Größen siehe Abschnitt 3.2, mittig.
- **Untertitel (`.hero .lead`):** mittig, höchstens `34em` breit, `16px` / `26px` (Smartphone `15px` / `24px`), Farbe `--mfg`.
- **Beispielfragen:** Ohne sichtbare Zwischenüberschrift, die Karten tragen ihre eigenen Etiketten. Die Überschrift „Beispielfragen“ bleibt für Screenreader (`.sr-only`). Ab `560px` App-Breite drei Spalten, darunter einspaltig als Zeilen. Abstand `12px`, `border-radius: 20px`, Innenabstand `14px 18px` (einspaltig `12px 14px`). Der Kartentext bleibt linksbündig.
- **Eingabefeld:** Darüber steht keine Zeile. Maße siehe Abschnitt 5.
- **Datenschutzzeile und Fußzeile (`.foot`):** `10px` unter dem Eingabefeld der Satz „Kein Tracking. Der Chatverlauf wird nicht gespeichert.“ (`.privacy`) mit Schloss-Symbol `13 × 13 px` und `6px` Abstand, in Outfit `12px` / `18px`, mittig, Farbe `--mfg`. `6px` darunter getrennt die Links „Impressum“ und „Datenschutz“ (`.legal`) in Geist Mono `500` `11.5px` / `16px` mit `16px` Abstand. Die Links sind nicht unterstrichen, nur bei Hover und Tastaturfokus (`:focus-visible`, zusätzlich zum Fokusrahmen). Ein Polster von `4px` oben und unten macht sie `24px` hoch. Ein erzwungener Demo-Zustand steht in derselben Zeile hinter den Links.
- **Abnahme mit Messwerten:** [docs/Abnahme.md](./docs/Abnahme.md), Abschnitt 10.

## 5. Radien und Komponenten-Details

- **Navigation-Kapsel & Buttons:** `border-radius: 999px` (Höhe Navigations-Links `36px`, Icon-Buttons `40px`, Panel-Buttons `44px`, Senden-Button `44px`).
- **Navigation je Breite:** Navigationspunkte mit Innenabstand `0 16px` und `14px` Schrift. Unter `560px` App-Breite `0 9px` und `13px` (Kapsel auf dem Smartphone `347px` von `358px` verfügbarer Breite), unter `360px` `0 5px`, `12px` und ohne Abstand zwischen den Punkten, damit alle fünf Punkte auch bei `320px` ohne Wischen sichtbar bleiben. Reicht die Breite trotzdem nicht, lässt sich die Kapsel seitlich wischen (`overflow-x: auto`), sie bricht nie um. Die beiden Panel-Buttons teilen sich die Breite und haben einen Innenabstand von `0 12px`, damit „Nächste Quelle“ auch bei `320px` Breite einzeilig bleibt.
- **Eingabefeld (`.cm`):** `border-radius: 28px` (`20px` auf Smartphone), `min-height: 72px` (`60px` auf Smartphone), mit Verlauf-Rahmen (`--spec`).
- **Senden-Button (`.send`):** Heller Kreis `44 × 44 px` mit Fläche `--ink` und dunklem Pfeil in `--inkfg`. Er sieht auch bei leerem Feld so aus, obwohl er dann gesperrt ist, weil es nichts zu senden gibt. Blass (Deckkraft `0.5`) ist er nur, während eine Antwort lädt (Abschnitt 6.2, Klasse `busy` am Formular).
- **Textcursor (`.caret`):** `2 × 22 px`, `border-radius: 1px`, Fläche `--caret`, senkrecht mittig im Feld. Einen Verlauf kann der native Cursor nicht tragen. Er ist deshalb unsichtbar (`caret-color: transparent`), und eine Ebene über dem Feld (`.caret-line`) zeichnet den Cursor hinter einer unsichtbaren Kopie des Texts bis zur Einfügemarke. Sie folgt Tippen, Pfeiltasten, Klicks und dem waagerechten Bildlauf. Rechts ragt sie um die Cursorbreite über das Feld hinaus, damit der Cursor am Ende eines langen Texts nicht abgeschnitten wird. Der Cursor erscheint nur bei Fokus und ohne Markierung. Er blinkt im Takt `1.06s`, bei reduzierter Bewegung steht er still. Im Kontrastmodus (`forced-colors: active`) gilt wieder der native Cursor.
- **Hinweis-Pillen:** `border-radius: 999px`, Maße siehe Abschnitt 4, Startansicht.
- **Chips & Quellenkarten:** `border-radius: 20px` (Chips) bzw. `18px` (Quellenkarten).
- **Zitat-Badges (`.cite`):** `20 × 20 px`, `border-radius: 6px`, aktive Quelle in `--primary` mit weißer Schrift.

## 6. Chat-Zustände

Nach dem Absenden einer Frage durchläuft die Antwort den Zustand **Lädt** und endet als Antwort mit Quellen, als **Keine passende Quelle** oder als **Fehler**. Alle drei Zustände lassen sich im Prototyp über den URL-Parameter `zustand` erzwingen (siehe [README.md](./README.md)).

### 6.1 Gemeinsame Regeln

- **Ort:** Der Zustand steht in derselben Antwort (`article.a` mit der Klasse `loading`, `no-source` oder `error`) an der Stelle, an der später die Antwort erscheint. Abstand zur vorherigen Nachricht `24px` (`.log`, `gap`). Der Avatar (`.av`, `32 × 32 px`, Abstand `16px`) bleibt sichtbar, solange er auch bei Antworten sichtbar ist.
- **Status-Tag (`.tag`):** `Geist Mono` `500`, `11px` / `16px`, `letter-spacing: 0.06em`, Großbuchstaben, Abstand nach unten `6px`. Der Tag-Text benennt den Zustand immer ausdrücklich, Farbe ist nie das einzige Merkmal.
- **Statusmarke:** Bei „Keine passende Quelle“ und „Fehler“ steht vor dem Tag-Text eine Marke von `6 × 6 px` mit `8px` Abstand (`.tag` als `display: flex` mit `align-items: center`, Marke als `::before`).
- **Text:** `Outfit` `16px` / `27px` wie Antworten, Absatzabstand `12px`. Zustandstexte brechen auch bei langen Wörtern um (`overflow-wrap: anywhere`), damit eine zitierte Frage auf dem Smartphone keinen horizontalen Bildlauf erzeugt. Dasselbe gilt für die Nutzer-Nachricht (`.u`).
- **Zustandskarte (`.notice`):** Nur „Keine passende Quelle“ und „Fehler“ stehen in einer Karte: Hintergrund `--surface`, Rahmen `1px`, `border-radius: 18px` wie Quellenkarten, Innenabstand `16px 18px 4px` (mit dem Absatzabstand von `12px` ergibt sich unten `16px`).
- **Eingabe und Hinweise:** Eingabefeld, Datenschutzhinweise und Navigation bleiben in allen Zuständen sichtbar.
- **Barrierefreiheit:** Zustandswechsel werden über den Chatverlauf (`role="log"`, höfliche Ansage) vorgelesen. Ladepunkte, Skelette und Statusmarken sind `aria-hidden`.
- **Bewegung:** Im Vordergrund bewegen sich nur die Ladepunkte. Bei `prefers-reduced-motion: reduce` stehen sie still mit Deckkraft `0.8`. Die Farbflächen im Hintergrund folgen Abschnitt 7 und ändern sich mit den Zuständen nicht.

### 6.2 Lädt

- **Keine Karte:** Der Ladezustand hat keinen Rahmen, damit die Antwort ohne Formwechsel an seine Stelle treten kann.
- **Tag:** „Lädt“ in `--mfg`, ohne Statusmarke.
- **Statuszeile:** Drei Punkte `6 × 6 px` (`border-radius: 999px`, Abstand `4px`, Farbe `--ph`, Abstand zum Text `10px`). Sie pulsieren mit `1.2s ease-in-out` von Deckkraft `0.25` auf `1`, versetzt um `0s`, `0.15s` und `0.3s`. Text „Durchsuche die freigegebenen Demo-Quellen …“ in `--mfg`.
- **Text-Skelett (`.skel`):** Drei Balken, `12px` hoch, `border-radius: 6px`, Abstand `8px`, Breiten `100 %`, `80 %` und `55 %`, Farbe `--muted`.
- **Quellen-Skelett:** `16px` unter dem Text-Skelett folgen Platzhalterkarten mit `min-height: 96px`, `border-radius: 18px`, Rahmen `1px` `--border` und Hintergrund `--surface`. Das Raster folgt der Quellenkarten-Regel: ab `560px` Antwortbreite drei Spalten mit `12px` Abstand, darunter nur eine Platzhalterkarte.
- **Bedienung:** Der Senden-Button ist gesperrt (Deckkraft `0.5`, `cursor: not-allowed`), das Eingabefeld bleibt beschreibbar. Nur in diesem Zustand ist er blass; nach dem Laden ist er auch bei leerem Feld wieder ein heller Kreis. „Weitere Fragen“ sind ausgeblendet, „Im Chat fragen“ in den Bereichen ist gesperrt. Die Navigation bleibt bedienbar.

### 6.3 Keine passende Quelle

- **Karte:** `.notice` mit Rahmen `--border`.
- **Tag:** „Keine passende Quelle“ in `--mfg`, Statusmarke als Ring (`1.5px` Rand in `--mfg`, transparente Füllung). Der Zustand ist ein regulärer Ausgang und kein Fehler.
- **Text:** Erster Absatz in `--fg`: „Zu „{Frage}“ gibt es in den freigegebenen Demo-Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort.“ Zweiter Absatz in `--mfg`: „Probiere eine der Beispielfragen.“
- **Keine Schaltfläche, keine Zitatnummern und keine Quellenkarten:** Ein erneuter Versuch würde dasselbe Ergebnis liefern. Der Weg weiter führt über die direkt folgenden „Weitere Fragen“ oder eine neue Eingabe.

### 6.4 Fehler

- **Karte:** `.notice` mit Rahmen `--danger-line`.
- **Tag:** „Fehler“ in `--danger`, Statusmarke gefüllt in `--danger`.
- **Text:** „Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert.“ in `--fg`.
- **Schaltfläche „Erneut versuchen“ (`.btn2`):** `min-height: 44px`, Innenabstand `0 20px`, `border-radius: 999px`, Rahmen `1px` `--bs`, Text `14px` / `600`, Abstand nach unten `12px`. In der schmalen Stufe nimmt sie die volle Kartenbreite ein.
- **Nach dem Klick:** Dieselbe Antwort wechselt an Ort und Stelle zurück in „Lädt“. Der Fokus springt auf das Eingabefeld, damit Tastaturnutzer nicht auf dem Seitenanfang landen.
- „Weitere Fragen“ bleiben unter der Karte verfügbar.

### 6.5 Maße je Zielgröße

Die Zustände richten sich nach der Breite der Antwortspalte (`.ab`), nicht nach dem Gerät. Bei Tablet quer und Desktop bleibt die Spalte auch mit angedocktem Quellenpanel `760px` breit. Allgemein ist die Antwortspalte mit angedocktem Panel mindestens `568px` breit (App-Breite `1024px` abzüglich `360px` Panel, `48px` Seitenrand und `48px` Avatar mit Abstand) und bleibt damit in der breiten Stufe. Das Bottom Sheet ändert die Zustände nicht, es legt sich mit Scrim darüber. Zwischen `560px` und `655px` App-Breite ist die Antwortspalte trotz sichtbarem Avatar schmaler als `560px` und nutzt die kompakte Stufe.

| Zielgröße | Viewport | Spalte `.col` | Antwortspalte `.ab` | Avatar | Innenabstand `.notice` | Quellen-Skelett | „Erneut versuchen“ |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Smartphone | `390 × 844` | `358px` (Rand `16px`) | `358px` | ausgeblendet | `14px 16px 2px` | 1 Karte, volle Breite | volle Breite (`324px`) |
| Tablet Hochformat | `820 × 1180` | `760px` | `712px` | sichtbar | `16px 18px 4px` | 3 Spalten à rund `229px` | Inhaltsbreite |
| Tablet Querformat | `1180 × 820` | `760px`, auch mit Panel (`360px`) | `712px` | sichtbar | `16px 18px 4px` | 3 Spalten à rund `229px` | Inhaltsbreite |
| Desktop | `1440 × 900` | `760px`, auch mit Panel (`400px`) | `712px` | sichtbar | `16px 18px 4px` | 3 Spalten à rund `229px` | Inhaltsbreite |

### 6.6 Container Queries für die Zustände

| Container | Element | Abfrage | Wirkung |
| :--- | :--- | :--- | :--- |
| `app` | `.app` | `max-width: 559px` | Avatar aus, Seitenrand `16px`. Die Zustände nutzen die volle Spaltenbreite. |
| `app` | `.app` | `min-width: 1024px` / `max-width: 1023px` | Quellenpanel angedockt bzw. als Bottom Sheet. Keine Änderung an den Zuständen. |
| `reply` | `.ab` | `max-width: 559px` | `.notice` mit Innenabstand `14px 16px 2px`, „Erneut versuchen“ mit `width: 100%`, im Quellen-Skelett nur die erste Platzhalterkarte. |
| `reply` | `.ab` | `min-width: 560px` | Quellen-Skelett mit `grid-template-columns: repeat(3, minmax(0, 1fr))` und `gap: 12px`. |
| `ans` | `.a .t` | `min-width: 560px` | Quellenkarten der fertigen Antwort dreispaltig. Gleiche Schwelle wie das Skelett, damit beim Wechsel von „Lädt“ zur Antwort nichts springt. |

Die Antwortspalte wird mit `container: reply / inline-size;` zum Container. Die Schwelle `560px` gilt für Antwortspalte, Quellenkarten und Beispielfragen gleichermaßen.

### 6.7 Umsetzung im Prototyp

Der Prototyp setzt diesen Abschnitt vollständig um:
- `--danger` und `--danger-line` stehen in `:root`.
- `.ab` ist der Container `reply` mit den Regeln aus 6.6.
- Die Statusmarken stehen als `::before` vor den Tags von `.no-source` (Ring) und `.error` (gefüllt). Fehler-Tag in `--danger`, Rahmen der Fehlerkarte in `--danger-line`.
- Die Statuszeile des Ladezustands (`.status`) steht in `--mfg`, das Quellen-Skelett (`.skel-src`) folgt unter dem Text-Skelett.
- Zustandstexte (`.state`) und die Nutzer-Nachricht (`.u`) brechen mit `overflow-wrap: anywhere` um.
- Nach „Erneut versuchen“ liegt der Fokus im Eingabefeld.
- Der Stylesheet-Test prüft `container: reply / inline-size;` und beide `@container reply`-Abfragen. Das Abnahmeprotokoll mit Messwerten je Ansichtsgröße steht in [docs/Abnahme.md](./docs/Abnahme.md).

## 7. Hintergrund

Hinter allem Inhalt liegen drei weiche Farbflächen, die sich langsam bewegen. Die Bewegung soll kaum als Bewegung wahrnehmbar sein und nicht vom Chat ablenken. Sie ist reines CSS mit `@keyframes`, ohne Skript, Bilder, Canvas, WebGL oder Bibliothek.

### 7.1 Aufbau

- **Ebene (`.bg`):** Erstes Kind von `.app`, `aria-hidden="true"`, mit `position: absolute`, `inset: 0`, `overflow: hidden`, `pointer-events: none` und `z-index: 0`. Das Raster `.frame` mit Kopfzeile, Chat und Quellenpanel liegt mit `position: relative` und `z-index: 1` darüber. Die Ebene erzeugt keinen Scrollbalken und verschiebt kein Layout.
- **Flächen (`.glow`):** Drei `span`-Elemente mit `border-radius: 50%` und `background: radial-gradient(closest-side, Farbe, transparent 70%)`. Es gibt kein `filter: blur`.
- **Farben:** Nur die drei Verlaufsfarben aus `--spec`, als durchscheinende Tokens `--glow-blue`, `--glow-violet` und `--glow-coral`. Die Deckkraft bleibt konstant.

### 7.2 Flächen

Desktopmaße. Die Größen und Abstände nach oben bzw. unten werden mit dem Faktor `--k` skaliert.

| Fläche | Token | Größe | Position | Loop |
| :--- | :--- | :--- | :--- | :--- |
| Blau | `--glow-blue` (`14 %`) | `1000 × 700 px` | `left: 8%`, `top: -300px` | `38s` |
| Violett | `--glow-violet` (`10 %`) | `900 × 620 px` | `right: -4%`, `top: -240px` | `46s` |
| Koralle | `--glow-coral` (`5 %`) | `900 × 520 px` | `left: 30%`, `bottom: -340px` | `54s` |

| Zielgröße | App-Breite | `--k` |
| :--- | :--- | :--- |
| Desktop | ab `1280px` | `1` |
| Tablet hoch und quer | `560px` bis `1279px` | `0.85` |
| Smartphone | unter `560px` | `0.7` |

Die Schwellen stehen wie alle Breitenregeln in Container Queries auf `app`. Das Quellenpanel ändert die App-Breite nicht, die Flächen bleiben deshalb auch bei geöffnetem Panel gleich.

### 7.3 Bewegung

- Animiert wird ausschließlich `transform` (`translate3d` und `scale`), mit `will-change: transform`. Der Browser bewegt die Flächen so auf dem Compositor, ohne die Ebene neu zu zeichnen.
- Alle drei Loops laufen mit `ease-in-out`, `infinite` und `alternate`. Durch die unterschiedlichen Laufzeiten wiederholt sich das Gesamtbild nicht sichtbar.

| Fläche | Anfangsbild (Grundregel) | Wendepunkt (`to`) |
| :--- | :--- | :--- |
| Blau | `translate3d(-6%, 0, 0) scale(1)` | `translate3d(10%, 8%, 0) scale(1.14)` |
| Violett | `translate3d(6%, 4%, 0) scale(1.08)` | `translate3d(-12%, -2%, 0) scale(0.96)` |
| Koralle | `translate3d(-8%, 0, 0) scale(1)` | `translate3d(12%, -6%, 0) scale(1.12)` |

- Die Prozentwerte beziehen sich auf die Fläche selbst. Auf Tablet und Smartphone verkürzen sich die Wege deshalb im selben Verhältnis wie die Flächen.
- Am Desktop legt eine Fläche in der schnellsten Phase rund `8px` pro Sekunde zurück.

### 7.4 Ruhe und Zugänglichkeit

- **Reduzierte Bewegung:** Bei `prefers-reduced-motion: reduce` gilt `animation: none`. Die Flächen stehen dann auf dem Anfangsbild aus der Grundregel still.
- **Verdeckter Tab:** Der Browser hält CSS-Animationen in verdeckten Tabs von sich aus an. Dafür gibt es kein Skript.
- **Vordergrund:** Text, Beispielfragen, Eingabefeld samt Verlaufsrand, Navigation und Quellenkarten bewegen sich nicht. Es gibt keinen Schalter für die Animation.
- **Kontrast:** Die Deckkräfte sind so gewählt, dass jeder Text über jeder Stellung der Flächen mindestens `4,5 : 1` Kontrast behält. Das gilt auch für die dunkelste Stelle des Titelverlaufs. Die Beispielwerte aus dem Entwurf (`28 %`, `20 %`, `10 %`) erreichten das nicht. Bei ihnen fiel der Titelverlauf am Desktop bei `38s` auf `3,94 : 1` und `--mfg` auf dem Tablet im Hochformat auf `4,01 : 1`. Deshalb gilt die halbe Deckkraft bei gleichem Verhältnis der Flächen. Messwerte stehen in [docs/Abnahme.md](./docs/Abnahme.md), Abschnitt 7, für den Verlauf auf dem Wort „mich“ in Abschnitt 9.
- **Datenschutz:** Die Ebene setzt keine Cookies, stellt keine Anfragen und lädt nichts nach.

### 7.5 Umsetzung im Prototyp

- Die Ebene rendert `src/components/Backdrop.tsx`, Maße, Farben und Bewegung stehen in `src/styles.css`.
- `tests/background.test.ts` prüft die Ebene, die Farb-Tokens gegen `--spec`, die Kreisverläufe, die Keyframes (nur `transform`), Laufzeiten und Richtung, die Regel für reduzierte Bewegung und die Faktoren je Zielgröße. `tests/app.test.tsx` prüft, dass die Ebene bei Quellenpanel, Zuständen und Bereichen dieselbe bleibt.

## 8. Erfahrungen

Der Bereich **Erfahrungen** ist ein interaktiver Lebenslauf mit Platz für den freigegebenen Werdegang, Fähigkeiten und Arbeitsproben. Er ist auf allen Zielgrößen über den gleichnamigen Punkt der Hauptnavigation erreichbar, mit Maus, Touch und Tastatur (Tab, Enter oder Leertaste); die Adresse bleibt `/`. Fähigkeiten stehen nicht als bloße Liste, sondern an den Abschnitten der Arbeitsproben, die sie belegen. Inhalte stehen in `src/experience.ts`, die Ansicht in `src/components/ExperienceView.tsx`.

### 8.1 Aufbau

- **Kopf:** Eyebrow „Erfahrungen · Lebenslauf“, Überschrift `h1` und Einleitung wie bei den übrigen Bereichen (`.sec`).
- **Zwischenüberschriften (`.sub`):** `h2` „Werdegang“, „Fähigkeiten“, „Arbeitsproben“ in `Outfit` `700` `22px` / `28px`, Abstand `40px` nach oben und `14px` nach unten.
- **Werdegang:** Liste der Stationen im Stil der Bereichskarten (`.sc`, Liste `.stations`). Solange keine Stationen freigegeben sind, steht dort ein Eintrag, der als „Platzhalter“ gekennzeichnet ist. Persönliche Angaben erscheinen erst nach Freigabe durch den Seitenverantwortlichen.
- **Fähigkeiten (`.skills`):** Gruppe von Schaltflächen (`role="group"`) mit „Alle“ und je einer Schaltfläche pro Fähigkeit. Höhe mindestens `36px`, Innenabstand `0 14px`, `border-radius: 999px`, Rahmen `--border`, Text `--mfg` `14px` / `600`. Die gewählte Schaltfläche (`aria-pressed="true"`) hat Rahmen `--primary`, Hintergrund `--ps` und Text `--fg`. Darunter erklärt eine höfliche Live-Region (`.skill-hint`, `--mfg`, `14px` / `20px`) die Auswahl.
- **Arbeitsproben (`.sample`):** Karte mit Hintergrund `--surface`, Rahmen `1px` `--border`, `border-radius: 18px`, Innenabstand `18px 20px 6px` (unter `560px` App-Breite `14px 16px 4px`). Kategorie in `Geist Mono`, Titel `h3` in `Outfit` `700` `22px` / `28px`, Zusammenfassung in `--mfg`.
- **Abschnitte (`.blk`):** Durch eine Linie `--border` getrennt, Titel `h4` in `Outfit` `700` `16px` / `22px`, darunter der Stand als Tag und die Absätze. Am Ende stehen die belegten Fähigkeiten als Marken (`.use`, `Geist Mono` `500` `11px` / `18px`, Hintergrund `--muted`, Text `--mfg`).

### 8.2 Stand der Abschnitte

Jeder Abschnitt nennt seinen Stand ausdrücklich als Text, die Farbe hebt ihn nur zusätzlich hervor.

| Stand | Tag-Text | Farbe |
| :--- | :--- | :--- |
| `umgesetzt` | „Umgesetzt und geprüft“ | `--success` |
| `offen` | „Noch nicht umgesetzt“ | `--mfg` |
| `geplant` | „Geplant“ | `--ph` |

Die erste Arbeitsprobe ist die Website „Its me!“ selbst. Ihre Zusammenfassung nennt in der Ich-Form der Seite, was umgesetzt ist, wie die Single-Page-Anwendung aufgebaut ist, welche Aufgaben das Backend übernehmen soll, wofür Qdrant gedacht ist und wie geprüft wird. Einen Namen oder andere persönliche Angaben enthält sie nicht, solange sie nicht freigegeben sind.

| Abschnitt | Stand | Inhalt |
| :--- | :--- | :--- |
| Chat-Oberfläche | „Umgesetzt und geprüft“ | Klickbarer Chat mit Demo-Antworten, Quellen, Zuständen, Hintergrund und Lebenslauf |
| Aufbau der Single-Page-Anwendung | „Umgesetzt und geprüft“ | Eine Seite unter `/` ohne Verlaufseinträge, Bun-Build mit vorgerendertem HTML, Übernahme durch React, keine Anfragen an Dritte |
| Backend und Qdrant | „Noch nicht umgesetzt“ | Drei Absätze in fester Reihenfolge: zuerst „Stand:“ (vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten: Qdrant als interner Dienst ohne öffentlichen Port, Verbindungsprüfung des Backends beim Start, Integrationstest mit leerer Instanz und Ausfall, Import einer eigenen JSONL-Datei außerhalb des Repositorys oder einer fiktiven Vorlage mit Prüfung jeder Zeile, fehlerhafte Dateien werden nicht übernommen; leere Wissensbasis, das Backend nimmt noch keine Fragen entgegen, Demo-Daten im Browser), dann „Aufgaben des Backends:“ (Fragen entgegennehmen, passende Abschnitte in Qdrant suchen, Antwort mit Quellen zurückgeben, Adresse und Zugangsdaten nur serverseitig, kein direkter Zugriff des Browsers), dann „Zweck von Qdrant:“ (Vektordatenbank für die freigegebenen Quellen, findet inhaltlich passende Abschnitte, nur intern erreichbar, Wissensbasis zu Beginn leer, Seite ohne laufenden Dienst baubar und nutzbar) |
| RAG-Funktionen | „Geplant“ | Antworten eines Sprachmodells nur aus den gefundenen Abschnitten mit Quellen. Der Text sagt ausdrücklich, dass Suche und Modellantworten noch nicht verfügbar sind und es noch keine Wissensbasis gibt |
| Prüfung | „Umgesetzt und geprüft“ | ESLint, TypeScript, Unit- und Komponententests mit 100 % Abdeckung, Browsertests mit Playwright auf den vier Zielgrößen, CI-Workflow für GitHub Actions, Build und Seite ohne Backend |

- Was als umgesetzt gilt, erwähnt weder Qdrant noch Vektoren, RAG oder Modellantworten. Für Backend, Qdrant und RAG werden Suche und Modellantworten nicht als verfügbar dargestellt, auch nicht für eine leere Qdrant-Instanz.
- Der Abschnitt „Prüfung“ nennt nur Prüfungen, die Skripte, Schwellen und CI-Workflow tatsächlich einrichten. `tests/chat.test.ts` gleicht den Text mit `package.json`, `scripts/coverage-config.mjs`, `playwright.config.ts` und `.github/workflows/ci.yml` ab.
- Ändert sich der Stand, etwa wenn das Backend unter `server/` Fragen entgegennimmt oder in Qdrant sucht, wird der Abschnitt im selben Commit angepasst und erst nach bestandener Prüfung auf „Umgesetzt und geprüft“ gesetzt. Die vorbereitete Infrastruktur und der Import der Lebenslaufdaten allein lassen den Abschnitt bei „Noch nicht umgesetzt“, weil die Aufgaben des Backends noch fehlen.

### 8.3 Bedienung

- Eine Fähigkeit wählen zeigt nur die Abschnitte, die sie belegen. Arbeitsproben ohne passenden Abschnitt entfallen. Ein zweiter Klick auf dieselbe Fähigkeit oder „Alle“ hebt die Auswahl auf.
- Die Live-Region nennt die Zahl der passenden Abschnitte, zum Beispiel „„Tests und CI“ zeigt sich in 1 Abschnitt der Arbeitsproben.“
- „Im Chat fragen: Woran arbeitest du gerade?“ wechselt wie in den übrigen Bereichen in den Chat.

## 9. Darstellung ohne JavaScript

Der Build liefert die Startseite vorgerendert aus (siehe [docs/Konfiguration.md](./docs/Konfiguration.md), Abschnitt 2). Ohne JavaScript bleibt die Adresse `/`, und alle freigegebenen Inhalte sind lesbar.

- **Erkennung:** `@media (scripting: none)` in `src/styles.css`. Wie `prefers-reduced-motion` ist das eine Nutzereinstellung und keine Breitenregel.
- **Alle Ansichten untereinander:** Die sonst ausgeblendeten Ansichten (`.view.off`) werden sichtbar, getrennt durch eine Linie `--border`. `.app` und `.frame` verlieren ihre feste Höhe, die Seite scrollt als Ganzes (`.scroll` mit `overflow: visible`). Die Fußzeile mit Datenschutzhinweis steht am Ende.
- **Entfallende Bedienelemente:** Navigation (`.top`), Beispielfragen (`.sug`), Eingabefeld des Chats (`.cm`), „Im Chat fragen“ (`.ask`) sowie Fähigkeitsauswahl und Live-Region (`.skills`, `.skill-hint`). Sie brauchen JavaScript und würden sonst als funktionslose Schaltflächen in der Tab-Reihenfolge stehen. Die Hinweis-Pillen über dem Titel und die Datenschutzzeile sind reiner Text und bleiben sichtbar.
- **Ersatzinhalte (`.nojs`):** Unter der Startüberschrift steht eine Karte (`.note`) mit „Der Chat braucht JavaScript. Profil, Projekte, Erfahrungen und Kontakt stehen weiter unten auf dieser Seite.“ Unter „Fähigkeiten“ steht eine Textzeile mit allen Fähigkeiten. Mit JavaScript sind beide ausgeblendet.
- **Keine Adressänderung:** Ohne JavaScript gibt es keine Bedienelemente, die Pfad oder Fragment ändern. Fokussierbar bleiben nur die Links zu Impressum und Datenschutz in der Fußzeile.
- **Vor der Übernahme durch React:** Das vorgerenderte Eingabefeld ist gesperrt, bis React die Seite übernommen hat. So wird das Formular nicht ohne Skript abgeschickt.

## 10. Offene Design-Punkte

Noch auszuarbeiten bzw. final abzustimmen:
- Entwurf für eine eigenständige **Datenschutzseite**
- Endgültige Formulierung des Seitentitels: Die Überschrift „Frag mich, was du wissen möchtest.“, der Dokumenttitel „Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)“ und die Beschreibung in `index.html` sind vorläufig und bleiben es bis zur Entscheidung des Seitenverantwortlichen. Das Backend liefert dafür schon den Namen für den Titel der Startseite (einen freigegebenen Anzeigenamen oder den Beispielnamen). Wo und wie die Seite ihn zeigt, wird mit ihrer Anbindung an das Backend festgelegt. Bis dahin bleiben Überschrift und Dokumenttitel unverändert.
- Impressum und Datenschutz: Die Links in der Fußzeile zeigen noch auf Anker ohne Ziel (`#impressum`, `#datenschutz`). Mit der Ausarbeitung der Datenschutzseite ist festzulegen, wie beide Inhalte innerhalb der einzigen Seite `/` erreichbar werden.
- Optionale dezente Hervorhebung des Navigationspunkts **Kontakt**
