# DESIGN.md

Binding design and layout rules for **Its me** (first stage: clickable chat prototype as a single-page application at `/`). The interface is available in German and English (section 10). Interface texts are quoted here verbatim in German; the English counterparts are in `src/texts.ts`, `src/demoData.ts`, `src/experience.ts`, `src/profile.ts` and `src/projects.ts`.

## 1. Core principles

- **Dark mode only:** The prototype uses the dark colour scheme exclusively. A theme switch is not planned for the first stage.
- **No login, no element at the top left:** The header contains no logo on the left and no login button.
- **Two languages:** Every visible text exists in German and English. A switch "DE | EN" changes the language within the page; the address stays `/` (section 10).
- **Centred navigation:** The five areas **Chat**, **Profil**, **Projekte**, **Erfahrungen** and **Kontakt** (English: Chat, Profile, Projects, Experience, Contact) sit side by side as equals in a centred capsule navigation (`<nav>`). **Chat** is subtly marked as active at start (`background: var(--muted)`, `aria-current="page"`). On smartphones the same navigation stays compact, without a menu button and without duplicate direct links.
- **One page, one address:** All areas are views of the same page at `/`. The navigation items are buttons (`<button type="button">`), not links. Switching changes neither the path nor the fragment and creates no history entry. Focus stays on the selected navigation item; the focus ring is drawn inside (`outline-offset: -2px`) because the capsule clips overflowing edges.
- **Interactive CV:** The start page introduces the person presenting themselves, for job applications and with their skills. Its title names that person; below it there is only free space down to the input field (section 4, start view). If the person provides a cut-out portrait of their own, it stands in that space and presents the input field with open hands (section 4, portrait).
- **Transparency and privacy:** Above the title of the start view, the note "Antworten nur aus freigegebenen Quellen" appears as a pill. As long as the title shows the fictional name "Max Beispiel" from the CV data template, the identically styled pill "Beispieldaten" stands next to it, and the "Profil" view shows the fictional sample profile and the "Projekte" view the fictional sample projects with the same pill (sections 12 and 13). With a CV file of your own neither appears, and the fictional name never does ([docs/CVData.md](./docs/CVData.md), section 4). In the chat, below the input field, is the sentence "Kein Tracking. Der Chatverlauf wird nicht gespeichert." with a lock icon, and below that, separately, the links to "Impressum" and "Datenschutz" (section 4, start view). The links stay at the bottom of every area; the input field and the sentence about it belong to the chat only (section 4, input only in the chat). The privacy source of the demo answers adds "Die Sprachwahl bleibt auf deinem Gerät." (section 10.5).

## 2. Colour tokens (dark mode)

Based on the Antigravity / Pages colour palette (`[data-theme="dark"]`):

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--background` | `#0e0f13` | Page background |
| `--surface` | `#17181d` | Cards, input field, source panel |
| `--fg` | `#e8eaed` | Primary text |
| `--muted` | `#23252b` | Active navigation item, active language button, user message, badge background |
| `--hover` | `#1d1f25` | Hover surface of the inactive language button (section 10.3) |
| `--mfg` | `#9aa0a6` | Secondary text, placeholders, metadata |
| `--border` | `#2b2d34` | Default border |
| `--bs` | `#3c4048` | Stronger border (secondary buttons, sheet handle) |
| `--primary` | `#4285f4` | Primary accent, active citations and cards |
| `--ph` | `#8ab4f8` | Primary accent text on dark background |
| `--ps` | `#1b2a47` | Highlighted surface background (active source card, avatar) |
| `--ink` | `#e8eaed` | Contrast surface (send button, primary panel button) |
| `--inkfg` | `#0e0f13` | Text/icon on `--ink` |
| `--success` | `#34d399` | Status dot in the pill "Antworten nur aus freigegebenen Quellen" and approval tag |
| `--sample` | `#fbbf24` | Status dot of the pill "Beispieldaten" while the title shows the fictional name |
| `--danger` | `#f28b82` | Status mark and tag text in the "Fehler" state (contrast on `--surface` 7.4 : 1) |
| `--danger-line` | `rgb(242 139 130 / 40%)` | Border of the error card |
| `--code-bg` | `#0b0c0f` | Background of the code block in the project detail panel (section 13.4) |
| `--code-keyword` | `#c58af9` | Keywords in the code block (`7.8 : 1` on `--code-bg`) |
| `--code-comment` | `#7d8590` | Comments in the code block (`5.2 : 1` on `--code-bg`) |
| `--spec` | `linear-gradient(100deg, #4285f4 10%, #9b72cb 55%, #d96570 100%)` | Name in the start page title and input border |
| `--caret` | `linear-gradient(#4285f4, #34a853 35%, #fbbc04 65%, #ea4335)` | Text cursor in the input field (top to bottom blue, green, yellow, red) |
| `--glow-blue` | `rgb(66 133 244 / 14%)` | Blue background glow (`#4285f4` from `--spec`) |
| `--glow-violet` | `rgb(155 114 203 / 10%)` | Violet background glow (`#9b72cb` from `--spec`) |
| `--glow-coral` | `rgb(217 101 112 / 5%)` | Coral background glow (`#d96570` from `--spec`) |

## 3. Typography and fonts

There are exactly two fonts. Both are served from the project's own build; there is no request to Google Fonts or any other CDN:

| Font family | Usage | File (`fonts/`) |
| :--- | :--- | :--- |
| `Outfit` | Titles, subheadings, body text, chat answers, further questions, source titles, navigation, buttons, input, privacy sentence in the footer | `fonts/Outfit.woff2`, variable, weights `400` to `700` |
| `Geist Mono` | Small labels: eyebrow, categories (for example "PROJEKTE", "PROFIL", "KONTAKT", "PROJEKT"), status and progress tags, approval tag, panel header, citation numbers, skill marks, note pills above the title ("Antworten nur aus freigegebenen Quellen", "Beispieldaten"), the links "Impressum" and "Datenschutz", the demo state in the footer, the language buttons "DE" and "EN", and in the profile target role and location, labels of facts, strengths and work samples, numbers, evidence links, subtitles of work samples, the label and labels of the journey, "KI-Bild" and the skills of a station (section 12), and in the projects the label and skills of a project, the kinds of media, the media counter, role and year and the header of the detail panel, field labels, the language label and the text of a code block (section 13) | `fonts/GeistMono.woff2`, variable, weights `400` to `600` |

Both files are subsets with the Latin character set (including umlauts, ß, typographic quotation marks, en dash and middle dot). The licence texts (SIL Open Font License 1.1) are next to them as `fonts/OFL-Outfit.txt` and `fonts/OFL-GeistMono.txt`.

### 3.1 Integration

- **`@font-face`** with `font-display: swap`. `index.html` preloads both files with `<link rel="preload" as="font" type="font/woff2" crossorigin>` before the stylesheet.
- **Font stacks:** `--font-sans: "Outfit", "Outfit Fallback", ui-sans-serif, system-ui, sans-serif` and `--font-mono: "Geist Mono", ui-monospace, monospace`. All rules set fonts only via these two variables.
- **Fallback font while loading (`Outfit Fallback`):** While Outfit loads, the browser draws with a locally installed Arial or a metric-compatible font (`Liberation Sans`, `Arimo`, `Helvetica`), adjusted to Outfit via `size-adjust`, `ascent-override`, `descent-override` and `line-gap-override: 0%`. Without this adjustment, the title wraps onto two lines with the wider system font, and the subtitle jumps by `56px` when Outfit arrives. There are four rules: `400` with Arial (`size-adjust: 99%`), `500` with Arial (`94.6%`), `600` and `700` with Arial Bold (`94.6%` and `98.1%`). Relative to Arial, Outfit `500` runs narrower than Outfit `400`. With a shared rule for `400` and `500`, a question card wrapped onto two lines in the fallback font on the smartphone, and the card below jumped up by `21px` when Outfit arrived. After `size-adjust`, ascent and descent match those of Outfit (`1000` and `260` per `1000`). The fallback font is not downloaded; it comes from the device via `local()`. If none of these fonts is installed, the rest of the stack applies. Geist Mono needs no adjustment; common monospace fonts share the same character width of `0.6em`.

### 3.2 Sizes

| Element | Font | Desktop and tablet | Smartphone (app width below `560px`) |
| :--- | :--- | :--- | :--- |
| Title (`.hero h1`, `.sec h1`) | Outfit `600`, `letter-spacing: -0.025em` | `46px` / `56px` | `32px` / `40px` |
| Body text and subtitle (`body`, `.lead`) | Outfit `400` | `16px` / `26px` | `15px` / `24px` |
| Chat answers and state texts (`.ab`) | Outfit `400` | `16px` / `27px` | `16px` / `27px` |
| Further questions below an answer (`.chip .q`) | Outfit `500` | `14px` / `21px` | `14px` / `21px` |
| Source titles (`.sc b`) | Outfit `600` | `14px` / `20px` | `14px` / `20px` |
| Navigation (`.nav button`) | Outfit `600` | `14px` | `13px` (below `360px`: `12px`) |
| Buttons (`.btn1`, `.btn2`, `.skill`) | Outfit `600` | `14px` | `14px` |
| Labels (`.eyebrow`, `.cat`, `.tag`, `.ok`, `.ph`) | Geist Mono `500`, upper case | `11px` to `12px`, `letter-spacing` `0.06em` to `0.08em` | as desktop |
| Note pills (`.pill`) | Geist Mono `500` | `12px` / `16px` | as desktop |
| Privacy sentence (`.privacy`) | Outfit `400` | `12px` / `18px` | as desktop |
| Footer links and demo state (`.foot a`, `.mode`) | Geist Mono `500` | `11.5px` / `16px` | as desktop |
| Language buttons (`.lang button`) | Geist Mono `600`, upper case, `letter-spacing: 0.04em` | `13px` (header) | `11.5px` (footer, below `700px` app width) |

- **Title line height:** Outfit needs at least `1.18` so that umlauts and descenders do not touch the neighbouring line. `56 / 46` and `40 / 32` give about `1.22` and `1.25`.
- **Upper case:** Categories, status tags, approval tag, eyebrow, panel header and the language buttons are upper case. The note pills, the footer links and the skill marks keep their spelling as in the design.
- **No body text in Geist Mono:** Sentences, answers, questions and the privacy sentence in the footer are always set in Outfit.

### 3.3 Title gradient

- The gradient `--spec` lies only on the name of the person (`<span class="spec">Max Beispiel</span>`), not on the whole sentence; the rest of the title is in `--fg`. The neutral title without an approved name has no gradient (section 4, start view).
- The gradient area has room above and below: `padding-block: 0.1em` enlarges the area, `margin-block: -0.1em` compensates, and the line height stays the same. This way umlaut dots and descenders are not clipped.
- `background-clip: text` with `-webkit-background-clip: text`, `color: transparent` and `-webkit-text-fill-color: transparent` as a fallback for older WebKit versions.
- Reusable acceptance steps: [docs/Acceptance.md](./docs/Acceptance.md), section 6.

## 4. Layout, target sizes and container queries

The interface must be designed and accepted for all four target sizes:
- **Desktop:** `1440 × 900`
- **Tablet landscape:** `1180 × 820`
- **Tablet portrait:** `820 × 1180`
- **Smartphone:** `390 × 844`

### Responsive rules

- **Central column:** `.col` uses `max-width: 760px`, centred inside `.chat`.
- **Container queries:**
  - `.app` (`container-name: app`): From `@container app (min-width: 560px)` the further questions below an answer are shown side by side (`repeat(3, 1fr)`); below that (`max-width: 559px`) in one column as compact horizontal rows, the assistant avatar (`.av`) is hidden, spacing/radii shrink (`padding: 0 16px`, `.cm` with `border-radius: 20px`) and the start page title breaks before the name.
  - `.a .t` (`container-name: ans`): From `@container ans (min-width: 560px)` up to three source cards sit side by side (`repeat(3, 1fr)`), below that in one column.
  - `.ab` (`container-name: reply`): Answer column for the chat states. Below `560px` compact state cards apply, from `560px` a three-column source skeleton (details in section 6).
- **No viewport breakpoints:** Width-dependent rules live exclusively in container queries. `@media` is used only for user preferences such as `prefers-reduced-motion` and `scripting`.
- **Open source panel (`.pn`):**
  - **Desktop (`1440 × 900`) and tablet landscape (`1180 × 820`):** From `@container app (min-width: 1024px)` the source panel docks on the right (`width: 400px`, `360px` between `1024px` and `1279px` app width) and reaches up to the top. The navigation (`<header>`) sits in the chat column (`.chat`) so that it stays centred above the chat.
  - **Tablet portrait (`820 × 1180`) and smartphone (`390 × 844`):** Up to `@container app (max-width: 1023px)` the source panel opens as a bottom sheet with a darkened background (`.scrim`), `border-radius: 28px 28px 0 0` and a handle (`height: 38%` on tablet portrait, `62%` below `560px` app width).
  - **Detail panel of a project:** The detail panel of the projects (section 13.5) is the same element class (`.pn`) with the same docking and sheet rules; only one of the two panels is open at a time.

### Start view

The start view is deliberately empty: at the top the title block, at the bottom the input field, around them the navigation capsule and the background. The same layout applies on all target sizes. Pills, title and subtitle are centred in the column `.col` (at most `760px`); nothing hangs to the left. There are no sample question cards on the start view, and nothing replaces them elsewhere. Below the subtitle the area stays free down to the input field; only a portrait provided by the person may stand there (see "Portrait" below).

- **Title block (`.hero`):** From the top: pills (`28px` high), `20px` spacing, title, `16px` spacing, subtitle. `text-align: center`, top spacing `clamp(40px, 13vh, 130px)`, bottom `32px`.
- **Note pills (`.pills`, `.pill`):** Above the title, centred as a group with `8px` gap. If both do not fit side by side, they stack centred; on the smartphone (`390px`) this is the case. Each pill is `28px` high (`min-height`), has padding `4px 12px`, border `1px` `--border`, `border-radius: 999px`, surface `--surface` and text in Geist Mono `500` `12px` / `16px` in `--mfg`. Before the text there is a `6 × 6 px` dot with `8px` spacing, `--success` for "Antworten nur aus freigegebenen Quellen". On a single line the height results from `min-height`; the top and bottom padding only takes effect when the text wraps in very narrow windows.
- **Pill "Beispieldaten" ("Sample data"):** The second, identically styled pill with a dot in `--sample` (`#fbbf24`, class `.dot-sample`) instead of the green one. It appears only while the title shows the fictional name from the template (case A below). Without it the pill about approved sources stays centred, and the spacing to the title stays `20px`. On desktop and tablet the title then stays in the same place; on the smartphone the second pill row disappears and the title moves up by its height.
- **Title (`.hero h1`):** Outfit `600`, `46px` / `56px` (smartphone `32px` / `40px`, section 3.2), centred. German "Hallo, ich bin <Name>.", English "Hi, I am <Name>.". Only the name carries the gradient (section 3.3), the rest is `--fg`.
- **Name in one piece (`.name`):** Name and full stop form one unit (`display: inline-block`, `max-width: 100%`). Like `white-space: nowrap`, a title that is too long breaks before the name, never inside it. Unlike `nowrap`, a very long name does not overflow: it takes a line of its own and runs over two lines there, breaking between its words (`overflow-wrap: anywhere` only for a single word longer than the column). There are no ellipses.
- **Smartphone:** Below `560px` app width the name always starts the second line (`display: block`). Whether "Hallo, ich bin Max Beispiel." would fit on one `358px` line is a matter of one or two pixels, and the fallback font is slightly wider than Outfit; without the fixed break the title would jump by a line when Outfit arrives.
- **Three cases** for the name, which the build takes from the CV data ([docs/CVData.md](./docs/CVData.md), section 4):

  | Case | Title | Pill "Beispieldaten" |
  | :--- | :--- | :--- |
  | A, no CV file of your own | "Hallo, ich bin Max Beispiel." with the fictional name from the template in the gradient | yes |
  | B, your own file with an approved display name | "Hallo, ich bin <Name>." with the approved name in the gradient | no |
  | C, your own file without an approved display name | neutral title "Frag mich, was du wissen möchtest." ("Ask me anything.") without gradient and without a gap; never the fictional name | no |

- **Subtitle (`.hero .lead`):** German "Frag mich nach meiner Erfahrung, meinen Projekten und meinen Fähigkeiten.", English "Ask me about my experience, my projects and my skills.". Centred, at most `34em` wide, `16px` / `26px` (smartphone `15px` / `24px`), colour `--mfg`.
- **Further questions:** The question cards ("Weitere Fragen") appear only in the chat below an answer, with a visible subheading. From `560px` app width three columns, below that one column as rows. Gap `12px`, `border-radius: 20px`, padding `14px 18px` (single column `12px 14px`). The card text stays left-aligned.
- **Input field:** No line above it. Dimensions see section 5.
- **Privacy line and footer (`.foot`):** `10px` below the input field the sentence "Kein Tracking. Der Chatverlauf wird nicht gespeichert." (`.privacy`) with a `13 × 13 px` lock icon and `6px` spacing, in Outfit `12px` / `18px`, centred, colour `--mfg`. `6px` below, separately, the links "Impressum" and "Datenschutz" (`.legal`) in Geist Mono `500` `11.5px` / `16px` with `16px` gap. The links are not underlined except on hover and keyboard focus (`:focus-visible`, in addition to the focus ring). A padding of `4px` above and below makes them `24px` high. Below `700px` app width the compact language switch follows the links in the same line (`12px` after "Datenschutz", section 10.2); the line is then `32px` high and the links stay vertically centred in it. A forced demo state appears in the same line after the links. In narrow windows and at `200 %` zoom the line wraps.
- **Chat input:** The chat view renders its input, send button and privacy sentence in the dock (`.dock`). The other views give that space to the scroll area. Their dock holds the footer links and, below `700px` app width, the compact language switch. A forced demo state shares the same line. The dock is `48px` high on desktop and tablet and `44px` on the smartphone. An unsent chat draft and the history stay in the app across view changes. In the profile and projects, "Im Chat fragen" puts an editable question into the focused chat input. In "Erfahrungen" it sends the question. "Kontakt" has its own form in the scroll area (section 14).
- **Reusable acceptance steps:** [docs/Acceptance.md](./docs/Acceptance.md), section 7.

### Portrait between subtitle and input field

The person can provide a cut-out picture of themselves in which they present the input field with open, spread hands, in the pose of a friendly invitation. The image is shown in colour, without a filter. It is optional: without an image the start view stays exactly as described above.

- **Source:** The person places the file locally in `assets/` at the repository root, as `assets/portrait.webp` or `assets/portrait.png` (WebP first if both exist). A file there counts as approved; creating, processing and approving the image happen before and are not part of the site. On a production host the approved portrait lies in `published/` of the production data store instead, and the release tool hands a checked copy of it to the build ([docs/Configuration.md](./docs/Configuration.md), section 13). `assets/` is ignored by Git, because the picture shows a real person. The build copies the file unchanged into `dist/` under a name with a content hash (`portrait-<hash>.webp`) and writes it into the pre-rendered HTML; there is no request to another server. The development server reads no local files and shows no portrait; the build with `bun run preview` does ([docs/Configuration.md](./docs/Configuration.md), section 2).
- **Requirements for the file:** 3:2 landscape (at most `1 %` deviation), at least `1800 × 1200 px`, PNG or WebP with a transparent background. Hands open, spread, palms up, between `80 %` and `91 %` of the image height; the hand span from fingertip to fingertip at most `120 %` of the image height, that is at most `80 %` of the image width. Nothing is cut off; at least `10 %` margin on the left and right. At least `8 %` room above the head, so the distance to the title is right by itself. The lowest `8 %` of the image fade softly into transparency. The build checks type, transparency (alpha channel), format and size from the file header and stops with a German message if one of them is not met; it does not check the pose.
- **Block (`.portrait`):** A block of its own between subtitle and input field, inside the title block, without frame, card, background or shadow: only the cut-out image in front of the page background. It fills the free space below the subtitle and is a size container (`container: portrait / size`). It replaces the `32px` bottom padding of the title block and is at least that tall (`min-height: 32px`). Above the image `24px` (smartphone `20px`); below it `4px` plus the `8px` top padding of the input dock, so `12px` above the input field (smartphone `8px` below the image, the dock has no top padding there).
- **Image (`.portrait img`):** `height: min(380px, 100cqh, 100cqw / 1.5)` with `aspect-ratio: 3 / 2` and `object-fit: contain`: at most `380px` high (then `570px` wide), at most as wide as the column, smaller when there is little height. It sits at the bottom of the block, centred. The size follows from the layout alone, never from the file, so the space is reserved before the image arrives and nothing moves when it loads. `mask-image: linear-gradient(#000 92%, transparent)` lets the lowest `8 %` fade out, so the body does not end with a hard edge. The hands, at `91 %` of the image height at the most, end about `45px` (smartphone `30px`) above the input field and point at it.
- **Only with a portrait:** While the visible start view holds a portrait, the scroll area, the column, the chat view and the title block become a flex column that fills the scroll area (`:has(.portrait)`), so the block can take the free height. The top padding of the title block stays the same, so pills, title and subtitle keep their position. Without a portrait none of these rules applies; the HTML contains neither the block nor its attribute, and the start view is pixel-identical to the page without this feature.
- **Little height:** Below `160px` free height in the block (`@container portrait (height < 160px)`), for example on a smartphone in landscape or at `200 %` zoom, the image is omitted so that title and input field keep their room. The block keeps its `32px`, so the page looks exactly as without a portrait and nothing moves. The same applies in browsers without container units (`@supports not (height: 1cqh)`), which could neither size nor hide the image.
- **Behaviour:** The image takes no clicks or taps (`pointer-events: none`), is not focusable and is no tab stop. It lies above the background and below the input field and never overlaps it. It fades in once over `200ms` via opacity only (`portrait-in`); with `prefers-reduced-motion: reduce` it appears at once. It does not move otherwise. After the first question it disappears together with the title block; the chat view is unchanged.
- **Alternative text:** With an approved display name it reads "Porträt von <Name> mit offenen Händen" (English "Portrait of <Name> with open hands") and follows the language switch. With the fictional sample name or the neutral title the alternative text stays empty and the image is decorative.
- **Measured sizes** (with the German subtitle, which wraps onto two lines on desktop and tablet landscape; with the shorter English subtitle the desktop image reaches `380px`):

  | Target size | Free height | Image | Hands above the input field |
  | :--- | :--- | :--- | :--- |
  | Smartphone `390 × 844` | `280px` or more | `358 × 239 px` (column width) | about `30px` |
  | Tablet portrait `820 × 1180` | `652px` | `570 × 380 px` | about `46px` |
  | Tablet landscape `1180 × 820` | `289px` | `434 × 289 px` | about `38px` |
  | Desktop `1440 × 900` | `359px` | `539 × 359 px` | about `44px` |
  | Smartphone landscape `844 × 390`, `200 %` zoom | below `160px` | omitted | – |

- **Reusable acceptance steps:** [docs/Acceptance.md](./docs/Acceptance.md), section 11.

## 5. Radii and component details

- **Navigation capsule & buttons:** `border-radius: 999px` (height of navigation links `36px`, icon buttons `40px`, panel buttons `44px`, send button `44px`).
- **Navigation per width:** Navigation items with padding `0 16px` and `14px` font. Below `560px` app width `0 9px` and `13px` (capsule on the smartphone `347px` of `358px` available width), below `360px` `0 5px`, `12px` and no gap between the items, so that all five items stay visible without swiping even at `320px`. If the width is still not enough, the capsule can be swiped sideways (`overflow-x: auto`); it never wraps. The two panel buttons share the width and have a padding of `0 12px` so that "Nächste Quelle" stays on one line even at `320px` width.
- **Input field (`.cm`):** `border-radius: 28px` (`20px` on smartphone), `min-height: 72px` (`60px` on smartphone), with gradient border (`--spec`).
- **Send button (`.send`):** Light `44 × 44 px` circle with surface `--ink` and a dark arrow in `--inkfg`. It looks like this even with an empty field, although it is disabled then because there is nothing to send. It is faded (opacity `0.5`) only while an answer is loading (section 6.2, class `busy` on the form).
- **Text cursor (`.caret`):** `2 × 22 px`, `border-radius: 1px`, surface `--caret`, vertically centred in the field. The native cursor cannot carry a gradient. It is therefore invisible (`caret-color: transparent`), and a layer above the field (`.caret-line`) draws the cursor behind an invisible copy of the text up to the insertion point. It follows typing, arrow keys, clicks and horizontal scrolling. On the right it extends beyond the field by the cursor width so that the cursor is not clipped at the end of a long text. The cursor appears only with focus and without a selection. It blinks at `1.06s`; with reduced motion it stands still. In forced colours mode (`forced-colors: active`) the native cursor applies again.
- **Note pills:** `border-radius: 999px`, dimensions see section 4, start view.
- **Question cards & source cards:** `border-radius: 20px` (further questions) and `18px` (source cards).
- **Citation badges (`.cite`):** `20 × 20 px`, `border-radius: 6px`, active source in `--primary` with white text.

## 6. Chat states

After a question is sent, the answer passes through the state **"Lädt"** (loading) and ends as an answer with sources, a fixed off-topic reply, as **"Keine passende Quelle"** (no matching source) or as **"Fehler"** (error). In the prototype, all three states can be forced for every question with the URL parameter `zustand`. The forced state is shown in the footer. Without the parameter, the loading view appears briefly before every answer.

| Address | State |
| :--- | :--- |
| `/?zustand=laden` | The loading view stays; further questions are blocked. |
| `/?zustand=keine-quelle` | Every question ends without a matching source. |
| `/?zustand=fehler` | The first attempt of every question ends with an error; "Erneut versuchen" delivers the answer. |

### 6.1 Common rules

- **Position:** The state appears in the same answer (`article.a` with the class `loading`, `no-source` or `error`) where the answer will later appear. Spacing to the previous message `24px` (`.log`, `gap`). The avatar (`.av`, `32 × 32 px`, spacing `16px`) stays visible as long as it is also visible for answers.
- **Status tag (`.tag`):** `Geist Mono` `500`, `11px` / `16px`, `letter-spacing: 0.06em`, upper case, bottom spacing `6px`. The tag text always names the state explicitly; colour is never the only indicator.
- **Status mark:** For "Keine passende Quelle" and "Fehler" a `6 × 6 px` mark with `8px` spacing precedes the tag text (`.tag` as `display: flex` with `align-items: center`, mark as `::before`).
- **Text:** `Outfit` `16px` / `27px` like answers, paragraph spacing `12px`. State texts wrap even with long words (`overflow-wrap: anywhere`) so that a quoted question does not cause horizontal scrolling on the smartphone. The same applies to the user message (`.u`).
- **State card (`.notice`):** Only "Keine passende Quelle" and "Fehler" are shown in a card: background `--surface`, border `1px`, `border-radius: 18px` like source cards, padding `16px 18px 4px` (with the paragraph spacing of `12px` this gives `16px` at the bottom).
- **Input and notes:** Input field, privacy notes and navigation stay visible in all states.
- **Accessibility:** State changes are announced via the chat log (`role="log"`, polite announcement). Loading dots, skeletons and status marks are `aria-hidden`.
- **Motion:** In the foreground only the loading dots move. With `prefers-reduced-motion: reduce` they stand still with opacity `0.8`. The background glows follow section 7 and do not change with the states.

### 6.2 Loading ("Lädt")

- **No card:** The loading state has no border so that the answer can take its place without a change of shape.
- **Tag:** "Lädt" in `--mfg`, without status mark.
- **Status line:** Three `6 × 6 px` dots (`border-radius: 999px`, gap `4px`, colour `--ph`, spacing to the text `10px`). They pulse with `1.2s ease-in-out` from opacity `0.25` to `1`, offset by `0s`, `0.15s` and `0.3s`. Text "Durchsuche die freigegebenen Demo-Quellen …" in `--mfg`.
- **Text skeleton (`.skel`):** Three bars, `12px` high, `border-radius: 6px`, gap `8px`, widths `100 %`, `80 %` and `55 %`, colour `--muted`.
- **Source skeleton:** `16px` below the text skeleton follow placeholder cards with `min-height: 96px`, `border-radius: 18px`, border `1px` `--border` and background `--surface`. The grid follows the source card rule: from `560px` answer width three columns with `12px` gap, below that only one placeholder card.
- **Interaction:** The send button is disabled (opacity `0.5`, `cursor: not-allowed`); the input field stays editable. Only in this state is it faded; after loading it is a light circle again even with an empty field. "Weitere Fragen" are hidden, "Im Chat fragen" in the areas is disabled. The buttons of the profile only prepare a question in the input field and stay usable (section 12). The navigation stays usable.

### 6.3 No matching source ("Keine passende Quelle")

- **Card:** `.notice` with border `--border`.
- **Tag:** "Keine passende Quelle" in `--mfg`, status mark as a ring (`1.5px` border in `--mfg`, transparent fill). The state is a regular outcome and not an error.
- **Text:** First paragraph in `--fg`: "Zu „{Frage}“ gibt es in den freigegebenen Demo-Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort." Second paragraph in `--mfg`: "Probiere eine der Beispielfragen."
- **No button, no citation numbers and no source cards:** Another attempt would give the same result. The way forward is the directly following "Weitere Fragen" or a new input.

### 6.4 Error ("Fehler")

- **Card:** `.notice` with border `--danger-line`.
- **Tag:** "Fehler" in `--danger`, status mark filled in `--danger`.
- **Text:** "Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert." in `--fg`.
- **Button "Erneut versuchen" (`.btn2`):** `min-height: 44px`, padding `0 20px`, `border-radius: 999px`, border `1px` `--bs`, text `14px` / `600`, bottom spacing `12px`. In the narrow tier it takes the full card width.
- **After the click:** The same answer switches back to "Lädt" in place. Focus moves to the input field so that keyboard users do not land at the top of the page.
- "Weitere Fragen" stay available below the card.

### 6.5 Dimensions per target size

The states depend on the width of the answer column (`.ab`), not on the device. On tablet landscape and desktop the column stays `760px` wide even with a docked source panel. In general, the answer column with a docked panel is at least `568px` wide (app width `1024px` minus `360px` panel, `48px` side margin and `48px` avatar with spacing) and therefore stays in the wide tier. The bottom sheet does not change the states; it lies on top of them with a scrim. Between `560px` and `655px` app width the answer column is narrower than `560px` despite the visible avatar and uses the compact tier.

| Target size | Viewport | Column `.col` | Answer column `.ab` | Avatar | Padding `.notice` | Source skeleton | "Erneut versuchen" |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Smartphone | `390 × 844` | `358px` (margin `16px`) | `358px` | hidden | `14px 16px 2px` | 1 card, full width | full width (`324px`) |
| Tablet portrait | `820 × 1180` | `760px` | `712px` | visible | `16px 18px 4px` | 3 columns of about `229px` | content width |
| Tablet landscape | `1180 × 820` | `760px`, also with panel (`360px`) | `712px` | visible | `16px 18px 4px` | 3 columns of about `229px` | content width |
| Desktop | `1440 × 900` | `760px`, also with panel (`400px`) | `712px` | visible | `16px 18px 4px` | 3 columns of about `229px` | content width |

### 6.6 Container queries for the states

| Container | Element | Query | Effect |
| :--- | :--- | :--- | :--- |
| `app` | `.app` | `max-width: 559px` | Avatar hidden, side margin `16px`. The states use the full column width. |
| `app` | `.app` | `min-width: 1024px` / `max-width: 1023px` | Source panel docked or as bottom sheet. No change to the states. |
| `reply` | `.ab` | `max-width: 559px` | `.notice` with padding `14px 16px 2px`, "Erneut versuchen" with `width: 100%`, only the first placeholder card in the source skeleton. |
| `reply` | `.ab` | `min-width: 560px` | Source skeleton with `grid-template-columns: repeat(3, minmax(0, 1fr))` and `gap: 12px`. |
| `ans` | `.a .t` | `min-width: 560px` | Source cards of the finished answer in three columns. Same threshold as the skeleton so that nothing jumps when "Lädt" changes to the answer. |

The answer column becomes a container with `container: reply / inline-size;`. The threshold `560px` applies equally to the answer column, source cards and further questions.

### 6.7 Implementation in the prototype

The prototype implements this section completely:
- `--danger` and `--danger-line` are defined in `:root`.
- `.ab` is the container `reply` with the rules from 6.6.
- The status marks are `::before` elements in front of the tags of `.no-source` (ring) and `.error` (filled). Error tag in `--danger`, border of the error card in `--danger-line`.
- The status line of the loading state (`.status`) is in `--mfg`; the source skeleton (`.skel-src`) follows below the text skeleton.
- State texts (`.state`) and the user message (`.u`) wrap with `overflow-wrap: anywhere`.
- After "Erneut versuchen" focus is in the input field.
- The stylesheet test checks `container: reply / inline-size;` and both `@container reply` queries. Reusable acceptance steps per view size are in [docs/Acceptance.md](./docs/Acceptance.md), section 3.

### 6.8 Chat with the chat API

With a build for the chat API (`CHAT_MODE=api`, [docs/Configuration.md](./docs/Configuration.md), section 14) the chat keeps every dimension, state and component of this section; only the texts and the source of the answers change:
- **Answers:** The status tag names the origin: "Antwort aus freigegebenen Quellen" (formulated by the local model from the evidence), "Antwort aus den FAQ" (the approved answer text of an FAQ entry) or "Passende Quellen" (cards only, with the paragraph "Eine geprüfte Antwort in Worten gibt es dazu nicht. Diese freigegebenen Quellen kommen deiner Frage am nächsten:"). Citations and cards look like those of demo answers; a marker without a card stays plain text.
- **Direct replies:** Greetings, thanks, farewells and corrections appear as a short paragraph in the selected language. “Hallo! Was möchtest du wissen?” opens the conversation. Corrections receive an acknowledgment. Explicit contact questions get a fixed reply that points to the form.
- **General questions and small talk:** A model answer appears as plain text in the language selected when the question was sent. It has no sources heading, citations or cards. A concrete forecast gets a brief explanation that live data is unavailable. Requests for the person's birthplace or private address show the no-source state, including in context. A current residence requires an approved source explicitly about residence.
- **Follow-ups:** A question takes the last up to three exchanges of the same tab along, so "Welchen Abschluss hat er gemacht?" after a question about the school is answered about the school. Nothing shows this in the interface; the answer looks like any other and carries its source cards. A second tab and a reload start without a history.
- **Source cards:** Category from the type of the record ("Station", "Projekt", "Fähigkeit", "FAQ", "Profil"), the title, for a station its months ("2004-08 – 2013-06" or "seit 2019-04") before the excerpt, and "Freigegeben" instead of "Freigegeben · Demo". The source panel shows "Freigegebene Quelle" and the evidence text line by line. Every value comes from the approved record, none from model text.
- **States:** "Lädt" with "Antwort wird vorbereitet …"; "Keine passende Quelle" with "Dazu habe ich keine freigegebene Angabe."; "Fehler" with "Die Antwort konnte gerade nicht erstellt werden. Der Chatverlauf wird nicht gespeichert." and "Erneut versuchen", which asks the chat API again.
- **Input and notes:** Placeholder "Stell eine Frage …", privacy note "Kein Tracking. Fragen gehen nur an diese Website und werden nicht gespeichert."
- **No demo elements:** No "Weitere Fragen" with demo questions after an answer, and no forced states via `?zustand=`.
- **Language:** The question goes with the visible language; the answer stays in that language after a switch and carries it as `lang`, so screen readers read it correctly. A direct reply is a fixed text and follows the switch like the states. All fixed texts exist in English as well (`api` in `src/texts.ts`).

## 7. Background

Behind all content lie three soft colour glows that drift slowly across the whole screen. The motion is visible, but calm enough that it does not distract from the chat. It is pure CSS with `@keyframes`, without script, images, canvas, WebGL or a library.

### 7.1 Structure

- **Layer (`.bg`):** First child of `.app`, `aria-hidden="true"`, with `position: absolute`, `inset: 0`, `overflow: hidden`, `pointer-events: none` and `z-index: 0`. The grid `.frame` with header, chat and source panel lies above it with `position: relative` and `z-index: 1`. The layer creates no scroll bar and shifts no layout.
- **Glows (`.glow`):** Three `span` elements with `border-radius: 50%` and `background: radial-gradient(closest-side, colour, transparent 70%)`. There is no `filter: blur` and no hard edge.
- **Colours:** Only the three gradient colours from `--spec`, as translucent tokens `--glow-blue`, `--glow-violet` and `--glow-coral`. The opacity stays constant; nothing pulses or blinks.

### 7.2 Glows

Desktop dimensions. Sizes are scaled with the factor `--k`. The centre of each glow rests at a point relative to the window; the glow is pulled back from it by half its own size.

| Glow | Token | Size | Centre at rest (from the left / top) | Position | Loop |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Blue | `--glow-blue` (`14 %`) | `1000 × 700 px` | `35 %` / `40 %` | `left: calc(35% - 500px * var(--k))`, `top: calc(40% - 350px * var(--k))` | `28s` |
| Violet | `--glow-violet` (`10 %`) | `900 × 620 px` | `70 %` / `35 %` | `right: calc(30% - 450px * var(--k))`, `top: calc(35% - 310px * var(--k))` | `34s` |
| Coral | `--glow-coral` (`5 %`) | `900 × 520 px` | `30 %` / `70 %` | `left: calc(30% - 450px * var(--k))`, `bottom: calc(30% - 260px * var(--k))` | `40s` |

| Target size | App width | `--k` |
| :--- | :--- | :--- |
| Desktop | from `1280px` | `1` |
| Tablet portrait and landscape | `560px` to `1279px` | `0.85` |
| Smartphone | below `560px` | `0.7` |

Like all width rules, the thresholds are container queries on `app`. The source panel does not change the app width, so the glows stay the same with an open panel.

The glows are wider than the smartphone screen. Anchored only at a corner (for example `left: 0`, `top: 0`), the centre of the blue glow would lie at `350px`, right of the middle of a `390px` screen, and on the smartphone the glows would only cross one side. Because the centre rests at a point relative to the window, start frame and paths cover the same share of the screen on every target size. On desktop the positions differ from corner anchors by at most `18px` in each direction.

### 7.3 Motion

- Only `transform` is animated (`translate3d` and `scale`), with `will-change: transform`. The browser moves the glows on the compositor without repainting the layer.
- All three loops run with `ease-in-out`, `infinite` and `alternate`. The durations differ (`28s`, `34s`, `40s` per direction), so the overall picture does not visibly repeat.

| Glow | Start frame (base rule) | Turning point (`to`) | Centre in % of the window (from the left / top) |
| :--- | :--- | :--- | :--- |
| Blue | `translate3d(-30vw, -35vh, 0) scale(1)` | `translate3d(55vw, 40vh, 0) scale(1.15)` | `5 / 5` (top left) to `90 / 80` (bottom right) |
| Violet | `translate3d(25vw, -30vh, 0) scale(1.1)` | `translate3d(-55vw, 45vh, 0) scale(0.95)` | `95 / 5` (top right) to `15 / 80` (bottom left) |
| Coral | `translate3d(-20vw, 25vh, 0) scale(1)` | `translate3d(70vw, -30vh, 0) scale(1.12)` | `10 / 95` (bottom left) to `100 / 40` (right edge) |

- The paths are in `vw` and `vh` and therefore refer to the window, not to the glow itself. The glows cross the whole screen equally far on desktop, tablet and smartphone, cross each other on the way and also pass behind the title block and the input field. At `0s` they lie at the edges, at about `14s` in the middle and at `28s` the blue glow reaches the opposite edge.
- Speed: on desktop the blue glow travels about `1400px` in `28s`, about `50px` per second on average; violet about `40px` and coral about `35px` per second. On the smartphone the blue glow travels about `25px` per second.
- If the motion looks too fast or too slow in the visual check, only the three durations change (for example `24s`, `30s` and `36s` for slightly faster). Paths, sizes and opacities stay.

### 7.4 Calm and accessibility

- **Reduced motion:** With `prefers-reduced-motion: reduce`, `animation: none` applies. The glows then stand still on the start frame of the base rule.
- **Hidden tab:** The browser pauses CSS animations in hidden tabs on its own. There is no script for this.
- **Foreground:** Text, question cards, input field including its gradient border, navigation and source cards do not move. There is no switch for the animation, no particles and no parallax.
- **Opacity:** The sample values from the design draft (`28 %`, `20 %`, `10 %`) did not keep the contrast: already with the earlier short paths, the title gradient on desktop dropped to `3.94 : 1`, and `--mfg` on tablet portrait to `4.01 : 1`. Therefore half the opacity applies with the same ratio between the glows. It stays at that value now that the glows cross the whole screen.
- **Contrast of text:** Every text in `--fg`, `--mfg` and `--ph` on the background, including the small grey texts in `--mfg` (subtitle, privacy line, labels, footer links), keeps at least `4.5 : 1` over every position of the glows, also where the centres of all three glows lie on top of each other. There, `--mfg` reaches `5.19 : 1` (`7.25 : 1` on the bare background), `--ph` `6.50 : 1` and `--fg` `11.37 : 1`. With the draft values, `--mfg` would drop to `3.57 : 1` there. Texts on cards, pills and the input field lie on the opaque `--surface` and are not affected by the glows.
- **Contrast of the name in the gradient:** The name in the gradient belongs to the large title (`46px` or `32px`, weight `600`), for which WCAG 2.2 requires `3 : 1`. The darkest point of `--spec`, between blue and violet, reaches `5.09 : 1` on the bare background, `4.35 : 1` when the centre of the blue glow lies exactly behind it, and `3.64 : 1` when the centres of all three glows meet behind it. These values apply to every name because gradient, size and weight are the same for every name. Because the glows also cross the title, a stricter rule of `4.5 : 1` for the gradient over every position cannot be kept with any visible opacity: even at half the current opacity the worst case would be `4.38 : 1`. See section 11.
- The repeatable contrast check is described in [docs/Acceptance.md](./docs/Acceptance.md), section 4, and for the gradient on the name in section 6.
- **Privacy:** The layer sets no cookies, makes no requests and loads nothing.

### 7.5 Implementation in the prototype

- The layer is rendered by `src/components/Backdrop.tsx`; dimensions, colours and motion are in `src/styles.css`.
- `tests/background.test.ts` checks the layer, the colour tokens against `--spec`, the radial gradients, the centres relative to the window, the paths in `vw` and `vh`, the keyframes (only `transform`), the different durations and the direction, the rule for reduced motion, the factors per target size and the contrast where the centres of all three glows lie on top of each other. `tests/app.test.tsx` checks that the layer stays the same with the source panel, the states and the areas.
- `e2e/nutzerwege.spec.ts` checks on all four target sizes the centre of every glow at the start and at the turning point, that only `transform` is animated, that the page does not scroll, the start frame with reduced motion and the contrast of subtitle, privacy line and footer links to the brightest background pixel at `0s`, `14s` and `28s`.

## 8. Experience

The area **Erfahrungen** (experience) is an interactive CV with room for the approved career path, skills and work samples. It is reachable on all target sizes via the navigation item of the same name, with mouse, touch and keyboard (Tab, Enter or Space); the address stays `/`. Skills are not shown as a bare list but at the sections of the work samples that demonstrate them. Content is in `src/experience.ts`, the view in `src/components/ExperienceView.tsx`.

### 8.1 Structure

- **Header:** Eyebrow "Erfahrungen · Lebenslauf", heading `h1` and introduction as in the other areas (`.sec`).
- **Subheadings (`.sub`):** `h2` "Werdegang", "Fähigkeiten", "Arbeitsproben" in `Outfit` `700` `22px` / `28px`, spacing `40px` above and `14px` below.
- **Career path ("Werdegang"):** List of stations in the style of the area cards (`.sc`, list `.stations`). As long as no stations are approved, it contains one entry marked as "Platzhalter" (placeholder). Personal details appear only after approval by the person responsible for the site.
- **Skills (`.skills`):** Group of buttons (`role="group"`) with "Alle" and one button per skill. Height at least `36px`, padding `0 14px`, `border-radius: 999px`, border `--border`, text `--mfg` `14px` / `600`. The selected button (`aria-pressed="true"`) has border `--primary`, background `--ps` and text `--fg`. Below it, a polite live region (`.skill-hint`, `--mfg`, `14px` / `20px`) explains the selection.
- **Work samples (`.sample`):** Card with background `--surface`, border `1px` `--border`, `border-radius: 18px`, padding `18px 20px 6px` (below `560px` app width `14px 16px 4px`). Category in `Geist Mono`, title `h3` in `Outfit` `700` `22px` / `28px`, summary in `--mfg`.
- **Sections (`.blk`):** Separated by a line `--border`, title `h4` in `Outfit` `700` `16px` / `22px`, below it the progress as a tag and the paragraphs. At the end the demonstrated skills appear as marks (`.use`, `Geist Mono` `500` `11px` / `18px`, background `--muted`, text `--mfg`).

### 8.2 Progress of the sections

Every section states its progress explicitly as text; the colour only highlights it additionally.

| Progress | Tag text | Colour |
| :--- | :--- | :--- |
| `umgesetzt` (done) | "Umgesetzt und geprüft" | `--success` |
| `offen` (open) | "Noch nicht umgesetzt" | `--mfg` |
| `geplant` (planned) | "Geplant" | `--ph` |

The first work sample is the website "Its me!" itself. Its summary, written in the site's first person, names what is implemented, how the single-page application is built, which tasks the backend is meant to take on, what Qdrant is intended for and how it is checked. It contains no name or other personal details as long as they are not approved.

| Section | Progress | Content |
| :--- | :--- | :--- |
| Chat-Oberfläche (chat interface) | "Umgesetzt und geprüft" | Clickable chat with demo answers, sources, states, background and CV |
| Aufbau der Single-Page-Anwendung (structure of the single-page application) | "Umgesetzt und geprüft" | One page at `/` without history entries, Bun build with pre-rendered HTML, takeover by React, no requests to third parties |
| Backend und Qdrant | "Noch nicht umgesetzt" | Three paragraphs in a fixed order: first "Stand:" (prepared are the infrastructure and the reading of the CV data: Qdrant as an internal service without a public port, connection check of the backend at start, integration test with an empty instance and an outage, import of your own JSONL file outside the repository or of a fictional template with validation of every line, faulty files are not taken over; empty knowledge base, the backend does not accept questions yet, demo data in the browser), then "Aufgaben des Backends:" (accept questions, search for matching sections in Qdrant, return the answer with sources, address and credentials only on the server, no direct access from the browser), then "Zweck von Qdrant:" (vector database for the approved sources, finds sections that match in content, reachable only internally, knowledge base empty at first, site can be built and used without a running service) |
| RAG-Funktionen (RAG features) | "Geplant" | Answers of a language model only from the sections found, with sources. The text explicitly says that search and model answers are not available yet and that there is no knowledge base yet |
| Prüfung (checks) | "Umgesetzt und geprüft" | ESLint, TypeScript, unit and component tests with 100 % coverage, browser tests with Playwright on the four target sizes (including the language selection), CI workflow for GitHub Actions, build and site without backend |

- What counts as implemented mentions neither Qdrant nor vectors, RAG or model answers. For backend, Qdrant and RAG, search and model answers are not presented as available, not even for an empty Qdrant instance.
- The section "Prüfung" names only checks that scripts, thresholds and the CI workflow actually set up. `tests/chat.test.ts` compares the text with `package.json`, `scripts/coverage-config.mjs`, `playwright.config.ts` and `.github/workflows/ci.yml`.
- If the progress changes, for example when the backend under `server/` accepts questions or searches in Qdrant, the section is updated in the same commit and set to "Umgesetzt und geprüft" only after the checks pass. The prepared infrastructure and the import of the CV data alone leave the section at "Noch nicht umgesetzt" because the tasks of the backend are still missing.

### 8.3 Interaction

- Selecting a skill shows only the sections that demonstrate it. Work samples without a matching section disappear. A second click on the same skill or on "Alle" clears the selection.
- The live region names the number of matching sections, for example "„Tests und CI“ zeigt sich in 1 Abschnitt der Arbeitsproben."
- "Im Chat fragen: Woran arbeitest du gerade?" switches to the chat as in the other areas.

## 9. Rendering without JavaScript

The build delivers the start page pre-rendered (see [docs/Configuration.md](./docs/Configuration.md), section 2). Without JavaScript the address stays `/`, and all approved content is readable.

- **Detection:** `@media (scripting: none)` in `src/styles.css`. Like `prefers-reduced-motion`, this is a user preference and not a width rule.
- **All views stacked:** The otherwise hidden views (`.view.off`) become visible, separated by a line `--border`. `.app` and `.frame` lose their fixed height, and the page scrolls as a whole (`.scroll` with `overflow: visible`). The footer with the privacy note is at the end.
- **Omitted controls:** Navigation (`.top`), further questions (`.sug`), the chat input field (`.cm`), "Im Chat fragen" (`.ask`), the skill selection and live region (`.skills`, `.skill-hint`), the language switch (`.lang`) and in the profile the buttons that prepare a question (`.profile-ask`, `.evidence`, `.work-ask`, `.station-ask`), "Zeitraffer" (`.lapse`) and the block of the active station (`.journey-visual`); the dots keep their place on the line invisibly, the evidence stays as text, the details of a work sample still open natively, a work sample of a shown project stays a text row (`.work-open` gives way to its `.nojs` copy), and every station reads like the active one (section 12). In the projects the filter (`.project-filter`), "Details" (`.project-details`), the play button (`.project-play`) and "Im Chat fragen" of the empty state (`.projects-ask`) are omitted; the fields of the detail panel stand in every row instead (`.project-facts`, section 13). They need JavaScript and would otherwise sit in the tab order as non-functional buttons. The note pills above the title and the privacy line are plain text and stay visible. A portrait (section 4) presents the input field and is omitted with it; its block keeps the `32px` of the title block's bottom padding.
- **Replacement content (`.nojs`):** Below the start heading there is a card (`.note`) with "Der Chat braucht JavaScript. Profil, Projekte, Erfahrungen und Kontakt stehen weiter unten auf dieser Seite." Below "Fähigkeiten" there is a text line with all skills. The contact form gives way to "The form needs JavaScript." during scriptless rendering. The interface hides these notes once scripting is available.
- **Language:** Without JavaScript the browser locale cannot be read. The page therefore shows the default language English (`lang="en"`); the German markup stays inert in its `<template>` (section 10.6). The language switch is omitted like the other controls.
- **No address change:** Without JavaScript there are no controls that change the path or fragment. Besides the links to "Impressum" and "Datenschutz" in the footer, only the https links of projects and work samples stay focusable; they open in a new tab and never change the address of this page.
- **Before the takeover by React:** The prerendered chat input and contact fieldset stay disabled until React takes over the page.

## 10. Language selection

The website is available in German and English. Both languages are views of the same page at `/`; there are no language paths, no query parameters and no separate documents. Texts live in `src/texts.ts` (interface), `src/demoData.ts` (demo answers, sources, areas), `src/experience.ts` (CV), `src/profile.ts` (sample profile and journey) and `src/projects.ts` (sample projects), each with the same IDs and structure in both languages.

### 10.1 Language on the first visit

- **Rule:** The language is decided locally from the most preferred browser locale (the first entry of `navigator.languages`, otherwise `navigator.language`). If its region is **DE**, **AT** or **CH**, the page is German, regardless of the language subtag (for example `de-AT`, `de-Latn-CH`, `fr-CH`, `en-DE`). Every other region, a locale without a region (for example `de`), a missing locale and an unknown or invalid value select English. The locale approximates the country standard the visitor wants.
- **No geolocation:** There is no IP geolocation and no external service; nothing is sent to decide the language.
- **Manual choice first:** A language chosen with the switch is stored in the browser and takes precedence on every later visit (section 10.5).
- **Without JavaScript:** English (section 9).

### 10.2 Form and position

- **Pill "DE | EN":** A segmented pill in the style of the navigation capsule with two buttons. The active language is filled (surface `--muted`, text `--fg`), the other one is muted (`--mfg`). No menu and no flags.
- **From `700px` app width:** At the top right of the header, vertically centred on the navigation capsule (top edge `17px` next to the `46px` capsule at `16px`), `24px` from the right edge. The header becomes a three-column grid (`1fr auto 1fr`): the capsule stays centred, and the right column is at least as wide as the switch, so the switch never overlaps the navigation. At exactly `700px` at least `7px` remain between the two.
- **Below `700px` app width:** In the footer, `12px` to the right of "Impressum" and "Datenschutz" (section 4, start view), in every area, including those without an input field. In narrow windows and at `200 %` zoom the footer line wraps so that the switch stays reachable.
- **Open source panel:** The header stays in the chat column, so the switch sits above the chat, not above the docked panel. The bottom sheet below `1024px` lies above it with its scrim like above the rest of the page.
- **Implementation:** The switch is rendered twice (`.lang-top` in the header, `.lang-foot` in the footer); the container query `@container app (min-width: 700px)` shows exactly one of them. The hidden one is not in the tab order or the accessibility tree.

### 10.3 Dimensions and states

| Property | Header (from `700px`) | Footer (below `700px`) |
| :--- | :--- | :--- |
| Height of the pill | `44px` | `32px` |
| Inset of the buttons from the outer edge | `4px` (border `1px` + padding `3px`) | `3px` (border `1px` + padding `2px`) |
| Buttons | `36px` high, at least `44px` wide, padding `0 10px`, gap `4px` | `26px` high, at least `34px` wide, padding `0 8px`, gap `2px` |
| Label | Geist Mono `600` `13px`, `letter-spacing: 0.04em`, "DE" and "EN" | Geist Mono `600` `11.5px`, otherwise as header |

- **Pill:** Border `1px` `--border`, `border-radius: 999px`, surface `--surface` at `72 %` (`color-mix(in srgb, var(--surface) 72%, transparent)`) with `backdrop-filter: blur(12px)`. The design specifies "44 px high with 4 px padding, 1 px border and 36 px buttons"; since border and padding together would add up to `46px`, the `4px` are measured from the outer edge including the border.
- **Hit area:** Every button is at least `24 × 24 px` and separated from its neighbour (WCAG 2.2, target size).
- **States:** Rest muted (`--mfg`, transparent). Active filled (`--muted`, `--fg`). Hover on the inactive button: surface `--hover` (`#1d1f25`), text `--fg`. Keyboard focus: `2px` ring in `--primary` with `2px` offset (instead of the global `--ph` ring). Focus stays on the chosen button after the switch.

### 10.4 Behaviour and accessibility

- **Without reload:** A switch replaces all visible texts at once, including the navigation, the chat states, demo answers already given, an open source in the panel, the areas and the CV. Questions the visitor typed stay as typed. The document language (`<html lang>`), the document title and the description follow.
- **Buttons:** `<button type="button">` with `aria-pressed`, the visible label "DE" or "EN" and an accessible name written out in the button's own language ("Deutsch", "English") with a matching `lang` attribute. The pill is a `role="group"` named "Sprache" or "Language".
- **Confirmation:** An invisible live region (`role="status"`, `aria-live="polite"`) announces "Sprache: Deutsch" or "Language: English" after a switch. It is empty on load.
- **Order:** In the header the switch follows the navigation in the tab order; in the footer it follows "Datenschutz".

### 10.5 Storage and privacy

- **Only localStorage:** The manual choice is stored under the key `its-me.language` with the value `de` or `en`, only in the browser. There is no cookie and no network request. Without a manual choice nothing is stored. If the browser blocks the storage, the switch still works for the current visit.
- **Privacy text:** The privacy source "Datenschutz im Prototyp" says "Die Sprachwahl bleibt auf deinem Gerät." (English: "Your language choice stays on your device.").

### 10.6 Static HTML and first paint

- The build prerenders the page in both languages: the root element holds the English markup (also shown without JavaScript), the German markup lies inert in `<template data-language="de">`. The document head carries `lang`, title and description of English. The name in the title is part of the markup in both languages, of title and description, and of the attributes `data-start-name` and `data-display-name` on the root element; the title therefore does not change while the page loads.
- A small inline script directly after it runs while the page is parsed, before the first paint and before React. It applies the rule from section 10.1 (stored choice first), swaps in the German markup if needed, sets `lang`, title and description and removes the template. The first paint therefore already shows the right language, without a flash of the other one.
- React then hydrates exactly the markup that matches `<html lang>`, so there is no mismatch. The development server has no prerendered markup; there the application applies the same rule before rendering.

### 10.7 Text lengths

- English texts are on average slightly longer. At `390px`, `820px` and `1440px` navigation items, pills, the language buttons and the footer stay on one line in both languages and are not clipped; the footer links and the switch share one line. The title may wrap, but only before the name (section 4, start view); the subtitle may wrap.
- "Impressum" is "Legal notice" in English, "Datenschutz" is "Privacy".

## 11. Open design points

Still to be worked out or finally agreed:
- Design of a separate **privacy page**
- Final wording of the page title: the heading "Hallo, ich bin <Name>." ("Hi, I am <Name>."), the neutral heading "Frag mich, was du wissen möchtest." ("Ask me anything."), the subtitle, the document title "Its me! – <Name>: Chat, Profil, Projekte und Erfahrungen (Testvorschau)" (without a name "Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)") and the descriptions in `src/texts.ts` and `index.html` are provisional in both languages and stay so until the person responsible for the site decides. Document title and description already name the person as the start page title does, so that the name is in place once indexing is approved; `noindex, nofollow` stays set until then.
- "Impressum" and "Datenschutz": the links in the footer still point to anchors without a target (`#impressum`, `#datenschutz`). With the elaboration of the privacy page, it has to be decided how both contents become reachable within the single page `/`.
- Optional subtle highlighting of the navigation item **Kontakt**
- Images of the journey (section 12): the image skill `profile-timeline` creates them from reference photos with an external image service; the person agrees to every run and approves every image one by one ([docs/Configuration.md](./docs/Configuration.md), section 12). Which image service is used and whether its results meet the requirements with real photos is still to be decided; until an image is approved, its station stays text with its year.
- Profile from a CV file of your own (section 12): a link from the short evidence of the profile to the details under "Erfahrungen" follows once "Erfahrungen" shows approved CV data instead of sample data; until then the details of a work sample open in place. Further target roles, job matching and a PDF are open product decisions.
- Projects (section 13): the data model of the projects with the approval of every project and every medium, the build that takes over approved projects and local image files, and the connection of projects to the chat API (source cards of the chat API with the project ID) follow separately. Hosting of videos, a light variant and uploading in the browser are not planned.
- Contrast of the name in the gradient over the moving glows: since the glows cross the whole screen, it keeps the `3 : 1` that WCAG 2.2 requires for large text, but not `4.5 : 1` at every position (section 7.4). The person responsible for the site decides whether this applies or whether paths or opacity change instead.

## 12. Profile

The area **Profil** (profile) is the entry for job applications: at the top the main profile with name, target role, short profile, facts, strengths and work samples, below it on the same page the journey **"Von der Schule bis heute"** ("From school to today") from school with its degree through apprenticeship or studies to every further station. At first sight it shows for which role the person applies and which strengths and work samples demonstrate it; the details of a work sample name the person's own role, contribution and result. There are no cards, frames or background surfaces, only lines in `--border`. The sample content is in `src/profile.ts`, the content of a CV file of your own comes from its approved fields and stations ([docs/CVData.md](./docs/CVData.md), section 9), the images from the approved variants of the image skill, texts are in `src/texts.ts` (`profile`, `journey`), the view in `src/components/ProfileView.tsx` and `src/components/Journey.tsx`. The first version has one target role. Job matching and a PDF button are not part of the first version.

### 12.1 Content and states

| Case | Profile |
| :--- | :--- |
| A, no CV file of your own | The fictional sample profile from `src/profile.ts` under the sample name "Max Beispiel", with the pill "Beispieldaten" and a short profile that starts with "Fiktives Profil:" |
| B, your own file with an approved display name | The approved name as heading, "Im Chat fragen" and only what the file approves for the profile: target role, location, short profile, facts, up to three strengths with evidence, up to two work samples and the stations with a kind on the journey, each with its approved AI image if there is one, without the pill |
| C, your own file without an approved display name | As B with the heading "Profil" ("Profile"); never the sample name |

- **Missing fields:** Target role and location, short profile, every single fact, the text and the evidence of a strength, year, role, contribution, result and source of a work sample, the end and the skills of a station and every image are optional. What is missing or not approved is omitted without a gap or placeholder; remaining facts close up from the left. Without facts the row disappears together with its line, without strengths and work samples their block, without stations the whole journey. A work sample without role, contribution, result and source has no details and stays a plain row.
- **Loading:** Name, target role, strengths, work samples with their details and stations are part of the pre-rendered HTML in both languages. The space of every image follows from its aspect ratio, so nothing moves when it arrives.
- **Width rules:** Like all width rules they are container queries, here on the profile itself (`container: profile / inline-size`). The view is up to `1040px` wide instead of `760px`; the side margin is `24px`, on the smartphone `16px` of the scroll area plus `8px`.

| Profile width | Head | Facts | Strengths and work samples | Journey |
| :--- | :--- | :--- | :--- | :--- |
| from `900px` (tablet landscape, desktop) | two columns `1.25 : 1` | four columns, gap `24px` | side by side `1.6 : 1`, gap `56px`; three strengths in three columns | block `440px` next to the stations, gap `56px` |
| `560px` to `899px` (tablet portrait) | two columns `1.25 : 1` | four columns | one below the other; three strengths in three columns | block small above the stations |
| below `560px` (smartphone) | one column, figure first | two columns, gap `16px` | one below the other; strengths in one column | block small above the stations |

### 12.2 Main profile

- **Head:** `40px` below the top of the scroll area. Pill "Beispieldaten" (only case A, style of the note pills in section 4, left-aligned), `20px` below it the name as `h1` in Outfit `600` `56px` / `62px` (smartphone `36px` / `42px`), `letter-spacing: -0.035em`, left-aligned. Below it target role and location in Geist Mono `400` `14px` / `22px` in `--ph` ("Projektleitung Software · Beispielstadt"), then the short profile `17px` / `28px` (smartphone `15px` / `24px`) in `--mfg`, at most `32em` wide.
- **"Im Chat fragen" ("Ask in the chat"):** `.btn1` with a chat icon, `44px` high, padding `0 20px`, surface `--ink`, `24px` below the short profile. It opens the chat with the editable question "Wer steckt hinter dieser Seite?" in the input field (section 12.5).
- **Figure:** The portrait from `assets/` (section 4), right in the head (on the smartphone above the name), `300px` high (smartphone column width at `3 : 2`), `mask-image: linear-gradient(#000 90%, transparent)`. Alternative text as on the start page; without a portrait the head has one column and no reserved space.
- **Facts (`.facts`, `<dl>`):** `36px` below the head, line `1px` `--border` on top, `18px` padding. Label (`dt`) in Geist Mono `500` `11px` / `16px`, upper case, `letter-spacing: 0.06em`, `--mfg`; value (`dd`) in Outfit `600` `16px` / `24px`. Fields in this order: "Zielrolle", "Verfügbar", "Arbeitsweise", "Sprachen" ("Target role", "Available", "Way of working", "Languages").
- **Strengths and work samples (`.proof`):** One block with a line on top, `36px` below the facts, `24px` padding. Labels "Drei Stärken, belegt" and "Zwei Arbeitsproben" name the number (one to three strengths, one or two work samples; more are not shown). A strength has its number in Geist Mono `12px` in `--ph` ("01"), the title in Outfit `600` `17px` / `24px`, the text in `14px` / `21px` `--mfg` and the evidence in Geist Mono `12px` in `--ph`: as a link ("Beleg: Atlas →") if the evidence is approved for the chat, otherwise as plain text without arrow ("Beleg: Atlas").
- **Work sample (`.work`):** A row with a line below it, `12px` padding above and below, title in Outfit `600` `16px`, below it short description and year in Geist Mono `12px` in `--mfg` ("Kartenwerkzeug · 2024") and an arrow on the right. With details the row is the `<summary>` of a `<details>` element: the whole row is the hit area, gets the focus ring (`2px` `--ph`, offset `2px`), opens with a click, a tap, Enter or Space and works without JavaScript; the arrow turns down while it is open (`160ms`, none with reduced motion). The details (`.work-details`) list "Meine Rolle", "Mein Beitrag" and "Ergebnis" ("My role", "My contribution", "Result") with labels in Geist Mono `500` `11px` upper case `--mfg` and texts in `14px` / `21px`, `10px` apart, then the source as a link in Geist Mono `12px` `--ph` ("Quelle: example.org ↗", opens in a new tab, which a hidden text announces) and, only with a chat approval, "Wie wurde dieses Projekt umgesetzt?" ("How was this project built?") in the same style. Without details there is neither a `<details>` element nor an arrow; a work sample approved for the chat then offers its question directly below the row. The details start closed. A work sample that belongs to a project shown under "Projekte" opens the detail panel of that project instead (section 13.6).

### 12.3 Journey "Von der Schule bis heute"

- **Head:** `72px` above it, line `1px` `--border`, `48px` padding. Label "Profil · Meine Reise" in Geist Mono `12px` in `--ph`, heading `h2` in Outfit `600` `40px` / `46px` (smartphone `32px` / `38px`), a short line in `15px` / `24px` `--mfg`. On the right the button "Zeitraffer" ("Time-lapse", `.btn2`, `44px`, border `1px` `--bs`, play icon), on the smartphone below the text. With only one station there is no such button.
- **Block of the active station (`.journey-visual`):** From `900px` on the left, `440px` wide, with `position: sticky` at `26px` from the top of the scroll area. The scroll area starts below the `70px` tall navigation, so these are the `96px` from the top of the window in the design. Image `3 : 2` (`440 × 293 px`) with `mask-image: linear-gradient(#000 90%, transparent)`, below it the year of the active station (its start) in Outfit `600` `72px` / `76px` with `--spec` only on the number, below that "KI-Bild" (Geist Mono `12px`, surface `--muted`, only with an image) and the kind of the station. Below `900px` the block stands small above the stations, image `180 × 120 px` with the year (`48px` / `52px`) next to it, and stays at the top of the scroll area right below the navigation (`64px` from the top of the window on the smartphone). Its band reaches the edges of the scroll area and covers stations scrolling beneath it at `96 %` of `--background`, so image and year never stand on top of text; a station chosen by dot, key or time-lapse is scrolled to `24px` below the band.
- **Line and dots (`.stations-line`):** Line `2px` in `--border`, `7px` from the left edge, one dot per station (`16px`, border `2px` `--bs`, filled with `--background`; the hit area is enlarged to `28px`). Up to the active station the line carries a gradient from `#4285f4` to `#9b72cb`, piecewise per segment. The active dot is filled with `--primary` and has a ring of `6px` in `rgba(66, 133, 244, 0.22)`. Text starts `36px` from the left edge.
- **Station (`.station`):** Only text, no card. Label in Geist Mono `12px`, upper case, `--ph` ("Schule · Abschluss", "Studium", "Ausbildung", "Beruf", for an ongoing station with "· Heute"), title `h3` in Outfit `600` `28px` / `34px` (smartphone `24px` / `30px`), place and years in `15px` / `24px` `--mfg` ("Beispiel-Hochschule · 2013 – 2018", "seit 2022"), short text `16px` / `27px` at most `34em` wide, skills in Geist Mono `13px` ("Fähigkeiten: Python · Teamarbeit"). `56px` between stations. The active station additionally shows "Frag mich dazu" ("Ask me about it"); every station keeps the space of this link, so the list never changes its height while the active station changes.
- **Dimmed:** Inactive stations show title, text and skills in `--mfg` (`7.25 : 1` on the background, at least `5.19 : 1` over the glows, section 7.4); active ones title and text in `--fg` and the skills in `--ph`. Opacity always stays `1`.
- **Order:** By start month: school with its degree, then apprenticeship or studies, then all further stations (`orderStations`). Stations with the same start month follow school, education and work. The number is dynamic, from one to many. From a file of your own the journey shows every station with a kind that is approved for the profile; a station approved for the chat as well offers "Frag mich dazu", the others never show the link.

### 12.4 Active station, time-lapse and operation

- **In view:** Active is the last station whose top edge has passed the reading line at `35 %` of the visible height of the scroll area (below `900px` measured below the band). At the end of the scroll area the last station is active.
- **Time-lapse:** "Zeitraffer" starts at the first station and moves on about every `3s` (`LAPSE_MS`) up to the last one, scrolling the active station into view; meanwhile the button reads "Pause". Every operation by hand stops it: "Pause", a dot, an arrow key, a swipe, scrolling with wheel, finger or keyboard, and leaving the view. Its own scrolling counts as no operation for `1s`.
- **Keyboard:** Arrow keys left and right change the station while focus is in the journey. The dots are buttons in the tab order, named "Station 2 von 4: B. Sc. Informatik"; on a dot, focus follows the active station. The active dot carries `aria-current="step"`.
- **Swipe:** A horizontal swipe of at least `40px` across the block changes the station (to the left: next one); vertical scrolling stays with the browser (`touch-action: pan-y`).
- **Reduced motion:** With `prefers-reduced-motion: reduce` images change without a cross-fade, there is no automatic playback and the journey scrolls without animation. "Zeitraffer" then moves one station on per press, after the last back to the first.
- **One address:** The page stays at `/`; stations have no address of their own and create no history entry.

### 12.5 Images, labelling and the chat

- **Images:** Only AI images that the image skill `profile-timeline` creates from reference photos the person provides; the reference photos themselves never appear. Format as the portrait: `3 : 2`, cut out, at least `1800 × 1200 px`, transparent PNG, in colour without a filter, head and hands uncut with at least `8 %` room above the head. Pose, age, clothing and scene match the kind of the station (school with a backpack, studies with a book, apprenticeship with a tool, work at a laptop, today, for an ongoing station, with open hands). Only the variant the person approves for a station reaches the site, through the ID of that station; the build copies it as `journey-<hash>.png` ([docs/Configuration.md](./docs/Configuration.md), section 12). The sample profile has no images. All images of the journey lie on top of each other and cross-fade via opacity in `400ms`.
- **Labelling:** Every image carries the label "KI-Bild" ("AI image"). Its alternative text reads "Porträt von <Name> in der Station <Titel>" ("Portrait of <Name> at the station <title>") only with an approved display name; otherwise it stays empty and the image is decorative. Without an image the station stays text with its year, without a gap or placeholder; if the active station has no image, the block shows only year and kind. An image that cannot be loaded is omitted silently; the text stays.
- **Questions for the chat:** "Im Chat fragen", "Frag mich dazu", evidence ("Wie zeigt sich „Teams führen“ bei Beispiel GmbH?") and "Wie wurde dieses Projekt umgesetzt?" in the details of a work sample ("Wie wurde das Projekt „Atlas“ umgesetzt?") switch to the chat and put an editable question into the input field, with focus at its end. Nothing is sent automatically; the visitor edits or sends it. These buttons stay usable while an answer is loading. From a file of your own, evidence and work samples offer a question only if their record is approved for the public chat ([docs/CVData.md](./docs/CVData.md), section 9); the sample profile offers all of them.
- **Preview:** Before the approval, the image skill shows every variant with the real component and stylesheet of the journey at `390` and `1440 px` (image `180 × 120 px` and `440 × 293 px`), so head, hands and cut-out can be judged as they will appear.
- **Reusable acceptance steps:** [docs/Acceptance.md](./docs/Acceptance.md), sections 13 and 14.

## 13. Projects

The area **Projekte** (projects) shows screenshots, short explanations and links of the person's projects. It stands in the navigation between **Profil** and **Erfahrungen** and, like every area, is a view of the same page at `/`. There are no cards and no frames around the text, only lines in `--border` between the rows. The sample content is in `src/projects.ts` with its placeholder media in `src/sampleMedia.ts`, texts are in `src/texts.ts` (`projects`), the view in `src/components/ProjectsView.tsx`, the detail panel in `src/components/ProjectPanel.tsx` and the media in `src/components/ProjectMedia.tsx`. The data model with the approvals of a CV file of your own, the build that takes over its projects and local image files, and the connection of projects to the chat API follow separately; until then a file of your own shows the neutral state below.

### 13.1 Rules for content and approval

- **Approval:** A project appears on the site only with an approval of the project. Every medium needs an approval of its own; a medium that is not approved appears neither in the view nor in the public data the build writes. Caption and alternative text need an approval of their own for the chat. An image, a GIF and a video are approved only with an alternative text.
- **Stable ID:** Every project has a stable ID. The project list, the work samples of the profile and the source cards of the chat open the same detail panel through it (section 13.5).
- **Order and year:** The order of the projects follows the data, not the year. A year is never required.
- **Media:** The number and the kinds of media are free: image or screenshot, GIF, video, code and embed (for example another website). The title place in the list is taken by the first image, GIF or video (as its poster); code and embeds appear only in the detail panel.
- **Links:** Every link has a label and an https address and opens in a new tab with `rel="noopener noreferrer"`; a hidden text announces the new tab. Addresses with another scheme never become a link or an embed (`embedHost`, `projectLinks`, `projectMedia`).

### 13.2 Content and states

| Case | Projects |
| :--- | :--- |
| A, no CV file of your own | The fictional sample projects from `src/projects.ts` with the pill "Beispieldaten" |
| B, your own file with approved projects | Only the approved projects with their approved media, without the pill |
| C, your own file without approved projects | Title and the neutral sentence "Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit." with the button "Im Chat fragen" ("Woran hast du gearbeitet?" as an editable question); no filter, no list and no empty surface |

- **Sample projects:** "Atlas – Kartenwerkzeug" (role and year, image, GIF, code and embed, two links), "Notizfluss" (role without year, only code and an embed, two links) and "Auswertung in Echtzeit" (no role and no year, one video, no links). All content, names and media are fictional; every placeholder picture carries the label "Platzhalter" ("Placeholder").
- **Missing fields:** Role, year, contribution, result, links, skills, caption and every medium are optional. Whatever is missing is omitted without a gap or placeholder.
- **Media that cannot be loaded:** An image, a GIF or a video that cannot be loaded is omitted silently; the text stays. In the list the row then stays text in the full width. An embed keeps its surface with the link.
- **Loading:** Title, introduction, filter and every row with its title picture are part of the pre-rendered HTML in both languages. The space of every picture follows from its aspect ratio, so nothing moves when it arrives.

### 13.3 Page and list

- **Width:** Like the profile, the view is up to `1040px` wide instead of `760px`; the side margin is `24px`, on the smartphone `16px` of the scroll area plus `8px`. `44px` above the content. Width rules are container queries on the view itself (`container: projects / inline-size`).
- **Head:** Pill "Beispieldaten" (only case A, style of the note pills in section 4, left-aligned, `20px` below it the title). Title `h1` "Woran ich gearbeitet habe" ("What I have worked on") in Outfit `600` `48px` / `54px` (below `560px` view width `34px` / `40px`), `letter-spacing: -0.035em`, left-aligned. Introduction "Eine Auswahl mit Bildern, kurzen Erklärungen und Verweisen. Mehr dazu erzählt dir der Chat." in `17px` / `28px`, `--mfg`, at most `34em` wide, `12px` below the title.
- **Filter:** `24px` below the introduction a group of skill chips (`role="group"`, "Projekte nach Fähigkeit filtern") in the style of "Erfahrungen" (section 8.1): `36px` high, `8px` gap, "Alle" first, then the skills of the shown projects in the order of their first appearance. The selected chip (`aria-pressed="true"`) is filled with `--muted`, border `--bs`, text `--fg`. A second click on the same chip or "Alle" clears the selection. An invisible live region names the result ("„Python“: 2 Projekte"). The filter is omitted when it separates nothing: with only one project, or when every skill belongs to every project. A selection that does not exist in the other language shows all projects again.
- **List (`.project-list`):** `36px` below the filter, no cards: one row per project with a line `1px` `--border` on top and one below the last row, `48px` padding above and below (below `560px` view width `32px`).
- **Row with a title picture:** From `640px` view width two columns `1 : 1.2` with `56px` gap, vertically centred: the text on the left, the title picture on the right. Below `640px` one column with the picture first and `24px` to the text.
- **Row without a title picture:** If a project has no image, GIF or video (for example only code or an embed), the right column is omitted. The text takes the full width (short text at most `40em`), and the link row ends with a note in Geist Mono `12px` in `--mfg` with a picture icon and the kinds of media ("Code, Einbettung"). There is no gap. Without any medium there is no note either.
- **Text:** Label in Geist Mono `500` `12px` / `16px`, upper case, `letter-spacing: 0.06em`, `--ph`, only with role and, if present, year ("Entwicklung · 2024", "Product Owner"); without both the label and its `8px` spacing are omitted. Title `h2` in Outfit `600` `32px` / `38px` (below `560px` view width `26px` / `32px`). Short text `16px` / `27px`, `--mfg`, at most `30em`, `12px` below the title. Skills in Geist Mono `13px` / `20px` ("Fähigkeiten: Python · TypeScript", names in `--ph`), `12px` below.
- **Link row:** `18px` below, one line that may wrap (`8px 20px` gap): "Details →" (Outfit `600` `14px`, `--fg`, accessible name "Details zu <Titel>") and the links (Outfit `600` `14px`, `--ph`, icon "extern" `14px`). Every entry is at least `24px` high. Without links only "Details" remains.
- **Title picture (`.project-cover`):** Aspect ratio `16 : 10`, `object-fit: cover`, `border-radius: 16px`, border `1px` `--bs`, shadow `0 18px 50px rgb(0 0 0 / 45%)`. An image shows itself, a GIF its first frame, a video its poster; nothing moves or plays in the list. With more than one medium a counter sits at the bottom right: a pill `30px` high, Geist Mono `500` `12px`, with a picture icon ("4 Medien"). A video adds a play button in the middle (`64px` circle, border `--bs`, accessible name "Video ansehen: <Titel>") and its length on the counter ("Video · 0:24", with several media "Video · 0:24 · 3 Medien"). The play button opens the detail panel at the video; the picture itself is not a button.

### 13.4 Kinds of media

| Kind | List | Detail panel |
| :--- | :--- | :--- |
| Image and screenshot | The image as title picture | The image, `object-fit: cover`, with its alternative text |
| GIF | Its first frame | The animation; with `prefers-reduced-motion: reduce` the first frame, chosen by the browser through `<picture>` and `<source media>`, without script |
| Video | The poster with play button and length | `<video>` with poster, controls, `muted`, `playsinline` and `preload="none"`: it starts only on a click, muted, never on its own, and loads nothing before; a caption track (`<track kind="captions">`) if there is one |
| Code | Never | Text in a block on `--code-bg` (`#0b0c0f`) with a head (language label in Geist Mono `11px` upper case, button "Kopieren"), code in Geist Mono `12.5px` / `20px` without wrapping, scrollable and focusable; keywords in `--code-keyword` (`#c58af9`), function names in `--ph`, comments in `--code-comment` (`#7d8590`) |
| Embed | Never | First only a surface with a lock, the host ("von example.org"), the note "Fremder Inhalt. Er lädt erst nach einem Klick." and the button "Laden". Only after the click the page loads in an `<iframe>` with `sandbox="allow-scripts"` and `referrerpolicy="no-referrer"`; before it there is no request to the other server. Below it the link "In neuem Tab öffnen: example.org ↗" stays as a fallback |

- **Host of an embed:** It is derived from the https address the frame loads, so display and target always match.
- **Copy:** "Kopieren" writes the code to the clipboard and then reads "Kopiert"; without a clipboard or on an error it reads "Kopieren nicht möglich" and the code stays selectable. A live region announces both.
- **Sample media:** The placeholder pictures are SVGs built in the code (`data:` addresses), the GIF of the sample is an animated SVG with its first frame as a separate picture, and the sample video is a four-second WebM without sound of about `4.6 KB`, also as a `data:` address. They make no request and add no file to the build.

### 13.5 Detail panel

- **Place:** The panel uses the source panel (section 4): docked on the right from `1024px` app width (`400px`, tablet landscape `360px`), below that a sheet from below with scrim (smartphone `62 %`, tablet portrait `38 %` of the height). Only one panel is open at a time; opening the project panel closes the source panel and vice versa.
- **Opening:** "Details" in the list, the play button of a video, a work sample of the profile that belongs to a shown project (section 12.2) and a source card or citation of such a project in the chat open the same panel through the project ID. Focus moves to the close button. Esc, the close button, "Schließen", the scrim and a change of area close it; focus then returns to the element that opened it ("Details", the play button, the work sample or the source card). Opening the panel of another project replaces the open one.
- **Head (`56px`):** Label "Projekt · <Titel>" in Geist Mono `12px` upper case in `--mfg`, close button (`40px`, "Projektdetails schließen") on the right. A long title wraps; it is never shortened.
- **Content:** Title `h2` in Outfit `600` `24px` / `30px`, below it role and year in Geist Mono `12px` in `--ph`. Then the medium in a `16 : 10` stage (`border-radius: 14px`, border `--border`). With more than one medium: the counter in Geist Mono `12px` in `--mfg` ("1 / 4 · Bild", with the kind of every medium: "Bild", "GIF", "Video", "Code", "Einbettung") and two arrow buttons (`36px` circles, border `--bs`, "Vorheriges Medium", "Nächstes Medium") that go round. Below it the caption (`13px` / `19px`, `--mfg`) and, for an embed, its link. With more than one medium the preview strip follows: entries `74px` high, four side by side and more scrolling sideways, border `1px` `--border`, `border-radius: 10px`; the active medium has a border in `--primary` (`aria-current="true"`). An image shows its picture, a GIF its first frame, a video its poster with a play mark, code the start of its text and an embed a lock with "Einbettung". With one medium there is no counter, no arrows and no strip; without media the block is omitted.
- **Fields:** "Meine Rolle", "Mein Beitrag" and "Ergebnis" ("My role", "My contribution", "Result") with labels in Geist Mono `500` `11px` upper case in `--mfg` and texts in `14.5px` / `23px`, `14px` apart, then "Verweise" ("Links") with the links. Missing fields are omitted without a gap; without links there is no "Verweise".
- **Footer:** "Im Chat fragen" (`.btn1` with chat icon, `44px`) puts the editable question "Wie wurde das Projekt „<Titel>“ umgesetzt?" into the input field, switches to the chat and sends nothing; it appears only for a project approved for the chat. "Schließen" (`.btn2`) closes the panel.
- **Language:** After a switch the open panel shows the same project and medium in the new language.

### 13.6 Profile and chat

- **Work samples of the profile:** A work sample that names the ID of a project shown under "Projekte" (`project` in `WorkSample`) is a row that opens the detail panel of that project; it has no details of its own and no question of its own, the panel offers "Im Chat fragen". Without JavaScript the row stays text. Without such a project the work sample keeps its details as in section 12.2. In the sample profile "Atlas" and "Notizfluss" belong to sample projects.
- **Source cards:** A source of a project shown on the site (`project` in `DemoSource`) opens its detail panel from its card and from its citation and shows the title picture of the project at the top of the card (`16 : 10`, `border-radius: 10px`, decorative). The title picture appears only if project and medium are approved for the site; a project approved only for the chat is not among the shown projects and appears as a text source without a picture that opens the source panel. In the demo, "Its me!" is such a text source, "Atlas – Kartenwerkzeug" shows its title picture and "Notizfluss" has none because it has no image. Sources of the chat API do not link to projects yet.

### 13.7 Operation and accessibility

- **Keyboard:** Everything is reachable by keyboard: chips, "Details", links, the play button, the arrow buttons, the entries of the preview strip, the code block and the buttons of the panel. Arrow keys left and right change the medium while focus is in the media of the panel; on an entry of the strip focus follows the active medium. In the code block, the video and an embedded page the arrow keys keep their own meaning. Esc closes the panel.
- **Alternative texts:** Every image, GIF and video carries its alternative text; pictures in the strip and on source cards are decorative next to their visible names. Videos have a caption track if there is one.
- **Contrast:** Every text keeps at least `4.5 : 1`: `--fg`, `--ph` and `--mfg` on the background and on `--surface`, and in the code block `--fg` (`16.2 : 1`), `--code-keyword` (`7.8 : 1`), `--ph` (`9.3 : 1`), `--mfg` (`7.4 : 1`) and `--code-comment` (`5.2 : 1`) on `--code-bg`.
- **Reduced motion:** Nothing plays on its own; GIFs show their first frame.
- **One address:** Filter, panel and media change neither the path nor the fragment and create no history entry.
- **Without JavaScript:** The rows with their title pictures, skills and links stay readable; the fields of the panel ("Meine Rolle", "Mein Beitrag", "Ergebnis") stand in every row instead (section 9).
- **Reusable acceptance steps:** [docs/Acceptance.md](./docs/Acceptance.md), section 17.

## 14. Contact

The "Kontakt" view has the label "Kontakt", the heading "Schreib mir", an introduction and a form for an email address and a message. The English labels are "Contact" and "Write to me". The texts live in `src/texts.ts`. The chat's contact replies point visitors to this view.

- **Layout:** The introduction and form are left-aligned and at most `560px` wide. The German “E‑Mail” in the introduction stays on one line. The top spacing is `40px` and the form starts `28px` below the introduction. Below `560px` app width both gaps are `24px`. The form blocks are `20px` apart, or `16px` on the smartphone. The scroll area keeps the fields and send button reachable when a software keyboard reduces the available height.
- **Fields:** Visible labels are Outfit `600` at `14px` / `20px`, `8px` above the fields. Both fields are required. The email input is `52px` high and uses the email keyboard and autocomplete. Enter moves focus to the message. The textarea starts at `168px` and resizes vertically. Fields use `--surface`, a `1px` `--bs` border, `14px` radius and `13px 16px` padding. Text is Outfit `16px` / `24px`. Focus gives the field a `--primary` border and a `3px` blue glow. A right-aligned Geist Mono `12px` counter shows the message length out of `2000`.
- **Privacy and submit:** The `13px` / `20px` note explains delivery by email and the purpose of replying. The "Datenschutz" disclosure explains the temporary per-IP limit and draft handling. The `.btn1` send button is at least `48px` high and spans the form at widths below `560px`.
- **Validation:** On submit, the first invalid field receives focus, a `--danger` border and an error linked with `aria-describedby` and `aria-invalid`. The message error replaces its counter. A request puts both fields in read-only mode and disables the button with "Wird gesendet …".
- **Transport outcome:** On a failure, an alert above the button uses `--danger-line` and keeps the draft available for "Erneut senden". A rate limit uses the same alert with its own message. On success, the focused heading "Gesendet" introduces the confirmation with the visitor's address. "Weitere Nachricht schreiben" starts a fresh draft.
- **Navigation:** The draft stays in the tab's memory across view and language changes. The address stays `/`. Without JavaScript the view keeps the introduction and "Das Formular braucht JavaScript." The English document is the scriptless default.

See [docs/Configuration.md](./docs/Configuration.md), section 16, and [docs/Acceptance.md](./docs/Acceptance.md), section 20.
