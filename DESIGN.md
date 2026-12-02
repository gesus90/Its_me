# DESIGN.md

Verbindliche Gestaltungs- und Layoutvorgaben für **HomePage** (erste Ausbaustufe: klickbarer Chat-Prototyp).

## 1. Grundprinzipien

- **Ausschließlich Dark Mode:** Der Prototyp nutzt ausschließlich das dunkle Farbschema. Ein Theme-Umschalter ist in der ersten Ausbaustufe nicht vorgesehen.
- **Keine Anmeldung, kein Element oben links:** Die Kopfzeile enthält kein Logo links und keinen Anmelde-Button.
- **Zentrierte Navigation:** Die vier Bereiche **Chat**, **Profil**, **Projekte** und **Kontakt** stehen gleichberechtigt in einer mittigen Kapsel-Navigation (`<nav>`). **Chat** ist beim Start dezent als aktiv markiert (`background: var(--muted)`). Auf Smartphones bleibt dieselbe Navigation kompakt ohne Menü-Button und ohne doppelte Direktlinks.
- **Transparenz und Datenschutz:** Vor der Eingabe steht der Hinweis „Antworten nur aus freigegebenen Quellen“, unter dem Eingabefeld der Hinweis „Kein Tracking. Der Chatverlauf wird nicht gespeichert.“ sowie Links zu Impressum und Datenschutz.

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
| `--success` | `#34d399` | Statuspunkt „freigegebene Quellen“ und Freigabe-Tag |
| `--danger` | `#f28b82` | Statusmarke und Tag-Text im Zustand „Fehler“ (Kontrast auf `--surface` 7,4 : 1) |
| `--danger-line` | `rgb(242 139 130 / 40%)` | Rahmen der Fehlerkarte |
| `--spec` | `linear-gradient(100deg, #4285f4 10%, #9b72cb 55%, #d96570 100%)` | Hervorgehobener Titel-Verlauf und Eingaberahmen |
| `--glow-blue` | `rgb(66 133 244 / 14%)` | Blaue Farbfläche im Hintergrund (`#4285f4` aus `--spec`) |
| `--glow-violet` | `rgb(155 114 203 / 10%)` | Violette Farbfläche im Hintergrund (`#9b72cb` aus `--spec`) |
| `--glow-coral` | `rgb(217 101 112 / 5%)` | Korallfarbene Farbfläche im Hintergrund (`#d96570` aus `--spec`) |

## 3. Typografie und Schriften

Alle drei Schriftarten werden lokal ausgeliefert (kein externes CDN):

| Schriftfamilie | Einsatzbereich | Datei (`fonts/`) |
| :--- | :--- | :--- |
| `Space Grotesk` | Überschriften (`h1`, `h2`), Kartentitel (`.sc b`) | `fonts/SpaceGrotesk.woff2` (`400 700`) |
| `Manrope` | Fließtext (`15px` / `24px`), Chat-Antworten (`16px` / `27px`), Eingabe, Chips | `fonts/Manrope.woff2` (`400 700`) |
| `JetBrains Mono` | Eyebrow, Kategorien, Quellen-Tags, Panel-Kopf, Fußzeile | `fonts/JetBrainsMono.woff2` (`500 700`) |

Die Dateien sind variable Schriften im Latin-Zeichensatz (inklusive Umlaute, ß und typografischer Anführungszeichen). Die Lizenztexte liegen als `fonts/OFL-*.txt` daneben.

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
- **Keine Viewport-Breakpoints:** Breitenabhängige Regeln stehen ausschließlich in Container Queries. `@media` wird nur für Nutzereinstellungen wie `prefers-reduced-motion` verwendet.
- **Geöffnetes Quellenpanel (`.pn`):**
  - **Desktop (`1440 × 900`) und Tablet Querformat (`1180 × 820`):** Ab `@container app (min-width: 1024px)` dockt das Quellenpanel rechts an (`width: 400px`, zwischen `1024px` und `1279px` App-Breite `360px`) und reicht bis nach oben. Die Navigation (`<header>`) sitzt in der Chat-Spalte (`.chat`), sodass sie über dem Chat zentriert bleibt.
  - **Tablet Hochformat (`820 × 1180`) und Smartphone (`390 × 844`):** Bis `@container app (max-width: 1023px)` öffnet sich das Quellenpanel als Bottom Sheet mit abgedunkeltem Hintergrund (`.scrim`), `border-radius: 28px 28px 0 0` und Griffleiste (`height: 38%` auf Tablet hoch, `62%` unter `560px` App-Breite).

## 5. Radien und Komponenten-Details

- **Navigation-Kapsel & Buttons:** `border-radius: 999px` (Höhe Navigations-Links `36px`, Icon-Buttons `40px`, Panel-Buttons `44px`, Senden-Button `44px`). Die beiden Panel-Buttons teilen sich die Breite und haben einen Innenabstand von `0 12px`, damit „Nächste Quelle“ auch bei `320px` Breite einzeilig bleibt.
- **Eingabefeld (`.cm`):** `border-radius: 28px` (`20px` auf Smartphone), `min-height: 72px` (`60px` auf Smartphone), mit Verlauf-Rahmen (`--spec`).
- **Chips & Quellenkarten:** `border-radius: 20px` (Chips) bzw. `18px` (Quellenkarten).
- **Zitat-Badges (`.cite`):** `20 × 20 px`, `border-radius: 6px`, aktive Quelle in `--primary` mit weißer Schrift.

## 6. Chat-Zustände

Nach dem Absenden einer Frage durchläuft die Antwort den Zustand **Lädt** und endet als Antwort mit Quellen, als **Keine passende Quelle** oder als **Fehler**. Alle drei Zustände lassen sich im Prototyp über den URL-Parameter `zustand` erzwingen (siehe [README.md](./README.md)).

### 6.1 Gemeinsame Regeln

- **Ort:** Der Zustand steht in derselben Antwort (`article.a` mit der Klasse `loading`, `no-source` oder `error`) an der Stelle, an der später die Antwort erscheint. Abstand zur vorherigen Nachricht `24px` (`.log`, `gap`). Der Avatar (`.av`, `32 × 32 px`, Abstand `16px`) bleibt sichtbar, solange er auch bei Antworten sichtbar ist.
- **Status-Tag (`.tag`):** `JetBrains Mono` `500`, `11px` / `16px`, `letter-spacing: 0.06em`, Großbuchstaben, Abstand nach unten `6px`. Der Tag-Text benennt den Zustand immer ausdrücklich, Farbe ist nie das einzige Merkmal.
- **Statusmarke:** Bei „Keine passende Quelle“ und „Fehler“ steht vor dem Tag-Text eine Marke von `6 × 6 px` mit `8px` Abstand (`.tag` als `display: flex` mit `align-items: center`, Marke als `::before`).
- **Text:** `Manrope` `16px` / `27px` wie Antworten, Absatzabstand `12px`. Zustandstexte brechen auch bei langen Wörtern um (`overflow-wrap: anywhere`), damit eine zitierte Frage auf dem Smartphone keinen horizontalen Bildlauf erzeugt. Dasselbe gilt für die Nutzer-Nachricht (`.u`).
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
- **Bedienung:** Der Senden-Button ist gesperrt (Deckkraft `0.5`, `cursor: not-allowed`), das Eingabefeld bleibt beschreibbar. „Weitere Fragen“ sind ausgeblendet, „Im Chat fragen“ in den Bereichen ist gesperrt. Die Navigation bleibt bedienbar.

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
- **Kontrast:** Die Deckkräfte sind so gewählt, dass jeder Text über jeder Stellung der Flächen mindestens `4,5 : 1` Kontrast behält. Das gilt auch für die dunkelste Stelle des Titelverlaufs. Die Beispielwerte aus dem Entwurf (`28 %`, `20 %`, `10 %`) erreichten das nicht. Bei ihnen fiel der Titelverlauf am Desktop bei `38s` auf `3,94 : 1` und `--mfg` auf dem Tablet im Hochformat auf `4,01 : 1`. Deshalb gilt die halbe Deckkraft bei gleichem Verhältnis der Flächen. Messwerte stehen in [docs/Abnahme.md](./docs/Abnahme.md), Abschnitt 7.
- **Datenschutz:** Die Ebene setzt keine Cookies, stellt keine Anfragen und lädt nichts nach.

### 7.5 Umsetzung im Prototyp

- Die Ebene rendert `src/components/Backdrop.tsx`, Maße, Farben und Bewegung stehen in `src/styles.css`.
- `tests/background.test.ts` prüft die Ebene, die Farb-Tokens gegen `--spec`, die Kreisverläufe, die Keyframes (nur `transform`), Laufzeiten und Richtung, die Regel für reduzierte Bewegung und die Faktoren je Zielgröße. `tests/app.test.tsx` prüft, dass die Ebene bei Quellenpanel, Zuständen und Bereichen dieselbe bleibt.

## 8. Offene Design-Punkte

Noch auszuarbeiten bzw. final abzustimmen:
- Entwurf für eine eigenständige **Datenschutzseite**
- Endgültige Formulierung des Seitentitels: Die Überschrift „Frag mich, was du wissen möchtest.“ und der Dokumenttitel „HomePage – Testvorschau“ sind vorläufig und bleiben es bis zur Entscheidung des Seitenverantwortlichen.
- Optionale dezente Hervorhebung des Navigationspunkts **Kontakt**
