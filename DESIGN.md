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
| `--spec` | `linear-gradient(100deg, #4285f4 10%, #9b72cb 55%, #d96570 100%)` | Hervorgehobener Titel-Verlauf und Eingaberahmen |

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
- **Geöffnetes Quellenpanel (`.pn`):**
  - **Desktop (`1440 × 900`) und Tablet Querformat (`1180 × 820`):** Das Quellenpanel dockt rechts an (`width: 400px` bzw. `360px` bei Tablet quer) und reicht bis nach oben. Die Navigation (`<header>`) wandert in die Chat-Spalte (`.chat`), sodass sie über dem Chat zentriert bleibt.
  - **Tablet Hochformat (`820 × 1180`) und Smartphone (`390 × 844`):** Das Quellenpanel öffnet sich als Bottom Sheet (`.app.sheet .pn`) mit abgedunkeltem Hintergrund (`.scrim`), `border-radius: 28px 28px 0 0` und Griffleiste (`height: 38%` auf Tablet hoch, `62%` auf Smartphone).

## 5. Radien und Komponenten-Details

- **Navigation-Kapsel & Buttons:** `border-radius: 999px` (Höhe Navigations-Links `36px`, Icon-Buttons `40px`, Panel-Buttons `44px`, Senden-Button `44px`).
- **Eingabefeld (`.cm`):** `border-radius: 28px` (`20px` auf Smartphone), `min-height: 72px` (`60px` auf Smartphone), mit Verlauf-Rahmen (`--spec`).
- **Chips & Quellenkarten:** `border-radius: 20px` (Chips) bzw. `18px` (Quellenkarten).
- **Zitat-Badges (`.cite`):** `20 × 20 px`, `border-radius: 6px`, aktive Quelle in `--primary` mit weißer Schrift.

## 6. Offene Design-Punkte

Noch auszuarbeiten bzw. final abzustimmen:
- Zustände **Lädt**, **Keine passende Quelle** und **Fehler** für alle Größen. Der Prototyp zeigt dafür eine vorläufige Darstellung mit den vorhandenen Tokens, die sich über den URL-Parameter `zustand` prüfen lässt (siehe [README.md](./README.md)).
- Entwurf für eine eigenständige **Datenschutzseite**
- Endgültige Formulierung des Seitentitels
- Optionale dezente Hervorhebung des Navigationspunkts **Kontakt**
