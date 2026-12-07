# Acceptance steps

Reusable manual acceptance steps for **Its me**. They complement the automated checks ([Tests.md](./Tests.md)) with what only a person in a real browser or a real Docker environment can judge. One-off acceptance reports with dates, measured values and results are not kept in the repository.

Interface texts are quoted verbatim in German. Unless a step says otherwise, use a German browser locale (for example `de-DE`) so that the page is German; section 10 covers the English page and the language selection.

## 1. Target sizes

Check every interface change on the four target sizes from [DESIGN.md](../DESIGN.md), section 4. The split-screen sizes cover the ranges between the container thresholds (below `560px`, `560px` to `655px` with a narrow answer column, `656px` to `1023px`) and are recommended for changes to layout, chat states or the source panel.

| View | Viewport | Width tier | Source panel |
| :--- | :--- | :--- | :--- |
| Smartphone | `390 × 844` | narrow (below `560px`) | bottom sheet, `62 %` |
| Tablet portrait | `820 × 1180` | medium | bottom sheet, `38 %` |
| Tablet landscape | `1180 × 820` | wide | docked, `360px` |
| Desktop | `1440 × 900` | wide | docked, `400px` |
| Tablet split screen landscape, 1/3 | `320 × 820` | narrow | bottom sheet, `62 %` |
| Tablet split screen landscape, 1/2 | `585 × 820` | medium, answer column `489px` (compact states with avatar) | bottom sheet, `38 %` |
| Tablet split screen landscape, 2/3 | `775 × 820` | medium | bottom sheet, `38 %` |
| Tablet split screen portrait, 2/3 | `500 × 1180` | narrow | bottom sheet, `62 %` |

## 2. Preparation

1. Run `bun ci` and `bun run build`. For checks of the build output, delete `dist/` first, because `bun run build` does not empty it and files from earlier builds would remain.
2. Serve the build with `bun run preview` at `http://127.0.0.1:4174`. It returns only `/`, assets under their file name and `404` for all other paths. Use the build rather than the development server so that only delivered files are considered.
3. Open the Chrome developer tools, switch on the device toolbar and set the sizes from section 1. Start every view with an empty browser profile or a fresh guest window.
4. Put screenshots, traces and other artefacts outside the repository. If a temporary folder in the working tree is unavoidable, use only `tmp/` at the repository root (ignored via `/tmp/`, check with `git check-ignore tmp/<file>`).

## 3. Chat prototype

For each size from section 1:

1. **Start view:** Header with the centred navigation (no logo, no login) and, from `700px` width, the language switch "DE | EN" at the top right; below `700px` the switch sits in the footer next to the links. Five navigation items with "Chat" active, pills, title "Hallo, ich bin Max Beispiel." and subtitle, no sample question cards and free space down to the input field, input field `60px` or `72px` high, privacy note and footer visible without scrolling, dark background, no horizontal scrolling.
2. **Chat and source panel:** Type "Wer steckt hinter dieser Seite?" and send it. "Lädt" appears with a disabled send button, then the demo answer with three citations and three source cards. Open a citation and a source card, page forward and back, close with Escape, the close button and (bottom sheet) the scrim. From `1024px` app width the panel is docked at full height and the chat column stays `760px`; below that it opens as a bottom sheet with handle, `28px` radius and scrim.
3. **Areas:** Open "Profil", "Projekte", "Erfahrungen" and "Kontakt". The profile and projects can prepare an editable question. "Im Chat fragen" in "Erfahrungen" sends its question. "Kontakt" opens the form (section 20). The address stays `/`.
4. **Long input:** Send an unbreakable word with more than 70 characters. It ends as "Keine passende Quelle" and causes no horizontal scrolling.
5. **States:** Open `/?zustand=laden`, `/?zustand=keine-quelle` and `/?zustand=fehler`, ask "Wer steckt hinter dieser Seite?" each time and compare dimensions and colours with [DESIGN.md](../DESIGN.md), sections 6.2 to 6.5. After "Erneut versuchen" the focus is in the input field.
6. **Keyboard:** Use only Tab, Shift+Tab, Enter, Space and Escape. Tab order on the start view: navigation → language switch (from `700px`) → input field → "Impressum" → "Datenschutz" → language switch (below `700px`), each with a visible focus ring. After an answer, Enter on a further question and on a citation; focus in the panel on the close button, paging with Tab and Enter, Escape returns focus to the trigger. Space on navigation items, submit with Enter. In low bottom sheets Chrome adds the scrollable panel content to the tab order; this is expected browser behaviour.
7. **Preferences:** A light system colour scheme changes nothing about the dark mode. With emulated `prefers-reduced-motion: reduce` the loading dots stand still.
8. **Network and storage:** In the network tab all requests go to `127.0.0.1` only (document, stylesheet, script, the two font files and the automatic `/favicon.ico` request, which returns `404`). Chat interactions trigger no requests. Under "Application", Session Storage, cookies, IndexedDB, Cache Storage and service workers stay empty. Local Storage stays empty as long as the language is not switched by hand; after a manual switch it holds exactly one entry, `its-me.language` with `de` or `en`. After a reload the chat history is empty.
9. **Console:** No errors, warnings or uncaught exceptions.

## 4. Background animation

Checks for the background glows ([DESIGN.md](../DESIGN.md), section 7):

1. In the Chrome developer tools under "Rendering", switch on "Paint flashing". The background layer must not flash. In "Layers" the three glows appear as separate layers.
2. At `1440 × 900`, `820 × 1180` and `390 × 844`, watch the start view for one minute. Every glow visibly crosses the whole screen: blue from the top left to the bottom right, violet from the top right to the bottom left, coral from the bottom left to the right edge. The glows cross each other and also pass behind the title block and the input field. The motion is slow and calm, clearly visible but neither hectic nor distracting. Nothing pulses or blinks, and the foreground stands still.
3. In "Animations", pause the three animations and set them to `0s`, `14s` and `28s`. At `0s` the glows lie at the edges, at `14s` in the middle, at `28s` the blue glow lies at the opposite edge. At every point, check the contrast of subtitle, privacy line, footer links and, in the areas, the eyebrow labels against the background (at least `4.5 : 1`), and of the name in the gradient (at least `3 : 1`, large text). For a precise check, hide the content (`.frame { visibility: hidden; }`) and measure the brightest background pixel in the text box.
4. Under "Rendering", emulate `prefers-reduced-motion: reduce` and reload. The glows stand still: blue at the top left, violet at the top right, coral at the bottom left.
5. At every size from section 1, the page shows no scroll bar, and the layout does not shift while the glows move.
6. For each size from section 1, open a citation and call `/?zustand=laden`, `/?zustand=keine-quelle` and `/?zustand=fehler`. The background stays the same and the panel is opaque.

`bun run test:e2e` checks the centres at the start and at the turning point, the animated property, scrolling, the reduced motion and the contrast of subtitle, privacy line and footer links at `0s`, `14s` and `28s` on all four target sizes automatically ([Tests.md](./Tests.md), section 4). The impression of the motion remains a manual check.

## 5. Single-page application and rendering without JavaScript

Checks for the single page at `/`, the pre-rendered HTML and the experience section ([DESIGN.md](../DESIGN.md), sections 1, 8 and 9):

1. After `bun run build`, check that profile, projects, experience and contact are text inside the mount point of `dist/index.html`.
2. Check that `/profil` or `/erfahrungen` return `404` from `bun run preview`.
3. For each size from section 1 (additionally `320 × 820`): tab through the navigation, select every item with Enter or Space and check the address and the history length after every switch. Under "Erfahrungen", select a skill and then "Alle" again.
4. In the chat, ask "Wer steckt hinter dieser Seite?", open a citation and close it with Escape, send a free question without a source, and check `/?zustand=fehler` with "Erneut versuchen".
5. In the Chrome developer tools under "Settings" → "Debugger", disable JavaScript and reload. All areas are stacked in English (the browser locale cannot be read without a script), the address stays `/`, the note "The chat needs JavaScript." is visible, the language switch is missing, and the network tab shows only the document, the stylesheet and the two font files.

## 6. Fonts and title gradient

Checks for Outfit, Geist Mono and the title gradient ([DESIGN.md](../DESIGN.md), section 3):

1. After `bun run build`, `dist/` contains `Outfit-<hash>.woff2` and `GeistMono-<hash>.woff2`, and the stylesheet contains no `data:font` URL.
2. Filter the network tab by "Font" and reload: exactly the two files from the project's own server. Under "Elements" → "Computed" → "Rendered Fonts", check "Outfit" for title and introduction and "Geist Mono" for a label.
3. For each size from section 1 and at `200 %` zoom, look at the title. In the console run `document.querySelector(".hero h1").innerHTML = 'Hallo, ich bin <span class="name"><span class="spec">Jägy Öüß</span>.</span> Größe, Typ, Übung, Äpfel.'` and check that umlaut dots and descenders are not clipped.
4. Under "Network", choose the throttling "Slow 3G", disable the cache and reload. The title must not change its line breaks, and the subtitle must not jump when the fonts arrive. In "Performance", "Layout Shifts" shows only the navigation capsule.
5. The fallback font is adjusted for Arial and metric-compatible fonts. On devices without such a font, for example many Android devices, the rest of the stack applies without adjustment.
6. `bun run test:e2e` checks font requests, rendered fonts, the name in the gradient and the position when the font switches on all four target sizes automatically ([Tests.md](./Tests.md), section 4).

## 7. Start view according to the design

Checks for the start view ([DESIGN.md](../DESIGN.md), section 4, start view, and section 5):

1. For each size from section 1, put the start view next to the design image: only navigation capsule, language switch, pills, title, subtitle, input field, privacy line and footer. Pills, title and subtitle are centred, the area between subtitle and input field is free, there are no sample question cards, and nothing sits above the input field.
2. Title: "Hallo, ich bin Max Beispiel." ("Hi, I am Max Beispiel."), only the name in the gradient. On tablet and desktop on one line; on the smartphone the name starts the second line. In the console run `document.querySelector(".hero h1 .spec").textContent = "Maximiliane Alexandra von Musterhausen-Beispielfeld"`: the title breaks before the name, the name runs over two lines inside the column, without ellipsis and without horizontal scrolling. Repeat in English.
3. The pill "Beispieldaten" stands next to "Antworten nur aus freigegebenen Quellen", identically styled with a yellow dot. In the console run `document.querySelectorAll(".hero .pill")[1].remove()`. On desktop and tablet the title stays in place, and the remaining pill is centred.
4. Cases with a CV file of your own: build with a fictional file outside the working tree whose profile approves a display name (`CV_FILE=<file> bun run build`, then `bun run preview`): the title names that name in the gradient, there is no pill "Beispieldaten" and nowhere "Max Beispiel". Build again with `"publish": {"displayName": false}`: the neutral title "Frag mich, was du wissen möchtest." ("Ask me anything.") without gradient and without a gap, nowhere a name. In both cases view the page source: the name or the neutral title is already in the delivered HTML. Afterwards build without `CV_FILE` again.
5. At `200 %` zoom on desktop and in a narrow window, in both languages: pills, title and subtitle stay readable and complete, nothing is clipped; the page may scroll vertically.
6. Click into the field, type, move with the arrow keys and enter a long text. The gradient cursor always sits at the insertion point, also at the right edge. Select with Shift and an arrow key: the cursor disappears. With emulated `forced-colors: active` the native cursor applies.
7. Tab to "Impressum" and "Datenschutz": underlined with a focus ring. Hover with the mouse: underlined. Otherwise not underlined.
8. Open `?zustand=laden` and ask a question: the send button is faded. Without the parameter, after an answer and with an empty field: a light circle.
9. At `390`, `820` and `1440px` ask a question, type a second one without sending it and switch through "Profil", "Projekte", "Erfahrungen" and "Kontakt". The dock shows "Impressum" and "Datenschutz", with "DE | EN" next to them at `390px` and the switch at the top right on wider screens. The contact fields sit in the main scroll area. Change the language in one of the areas and back. Return to the chat and verify that the draft and history are still there.

`bun run test:e2e` checks the measurable points of this section on all four target sizes (group "Startansicht", `e2e/start-name.spec.ts`, the `200 %` zoom test, the test for `?zustand=laden` and the input only in the chat in the group "Navigation", see [Tests.md](./Tests.md), section 4). The visual comparison with the design images remains a manual task.

## 8. Qdrant infrastructure

Checks for Qdrant as an internal service, the backend connection and local data storage ([Configuration.md](./Configuration.md), section 10). Requires Docker Engine 28 or later with the Compose plugin and a local `.env` with a randomly generated key.

1. Run the steps from [Configuration.md](./Configuration.md), section 10.5.
2. `docker port its-me-qdrant-1` prints nothing, and `curl -m 3 http://127.0.0.1:6333/` fails. From a container outside the network `qdrant-intern`, the name `qdrant` cannot be resolved.
3. With the wrong key, the backend reports `nicht-autorisiert`; without `QDRANT_URL`, it ends with exit code `2`.
4. Create test files with a unique, fictional content under `data/` and a `*.jsonl` file elsewhere. `git status` does not show them, and `git check-ignore -v <path>` names the rule.
5. Delete `dist/`, run `bun run build` and search `dist/` for the content of the test files and the key: no match. Then delete the test files.
6. Check in `.github/workflows/ci.yml` that no step uploads artefacts. `bun test ./tests/infrastructure.test.ts` enforces this.

## 9. CV data import

Checks for the JSONL template, the server-side import and the name for the start page title ([CVData.md](./CVData.md)). Use fictional data only.

1. Run `bun test ./server` and `bun test ./tests/cvData.test.ts`.
2. Run `docker compose run --rm backend` without `CV_DIR`: the first line names the template and "Max Beispiel".
3. Copy the template as `cv.jsonl` into a directory outside the working tree, enter a display name with `"publish": {"displayName": true}` and start `CV_DIR=<directory> docker compose run --rm backend`: the first line names the display name. Without the approval it names the neutral title, and neither the display name nor "Max Beispiel" appears.
4. Make one line of the copy incomplete: exit code `3`, a message with line and field and without content, no message about the title and no connection check.
5. Mark every value except the display name with a unique fictional marker and search the output and the Qdrant log (`docker compose logs qdrant`) for the marker, the path and the key: no match.
6. Delete `dist/`, run `CV_FILE=<directory>/cv.jsonl bun run build` and search `dist/` for the content of the copy: only the approved display name appears, in `dist/index.html`, because the template approves nothing for the profile either. With approvals for the profile exactly the approved profile content appears in addition (section 13). Then delete the copy and build again without `CV_FILE`.

## 10. Language selection

Checks for German and English ([DESIGN.md](../DESIGN.md), section 10). Start every step with an empty Local Storage (developer tools → "Application" → "Local Storage" → clear) unless it says otherwise.

1. **Locale on the first visit:** In the developer tools under "Sensors", set the locale override to `de-DE`, `de-AT`, `de-CH`, then `en-US`, `fr-FR` and `de`, and reload each time. The first three show German, the others English. Check `<html lang>` under "Elements", the tab title and the meta description. Local Storage stays empty.
2. **Switch:** Choose "EN" and then "DE" with the mouse or a tap. All visible texts change at once without a reload (the network tab shows no new request), including navigation, pills, title, subtitle, input field, footer and, after a question, the answer with its sources and an open source panel. `<html lang>`, title and description follow. The chosen button stays focused and filled.
3. **Reload:** After choosing "EN" with a German locale, reload: the page stays English. Choose "DE" and reload: German. Local Storage holds only `its-me.language`; there are no cookies.
4. **Position:** For each size from section 1 and additionally `560px`, `699px` and `700px` width, from `700px` the switch sits at the top right at the height of the navigation, `24px` from the edge, below that in the footer `12px` right of "Datenschutz". It never overlaps the navigation. With a docked source panel (from `1024px`) it sits above the chat, not above the panel.
5. **Text lengths:** At `390px`, `820px` and `1440px`, in both languages, navigation items, pills, the name in the title, footer links and the switch stay on one line and are not clipped; the title breaks only before the name.
6. **Zoom:** At `200 %` browser zoom on desktop and in a narrow window, the switch stays reachable and usable; the footer may wrap.
7. **States:** Hover over the inactive button: darker surface and light text. Tab to the switch: `2px` blue ring with `2px` offset; Enter and Space switch, focus stays.
8. **Screen reader:** With VoiceOver, NVDA or TalkBack, the switch is announced as a group "Sprache" or "Language" with the buttons "Deutsch" (German pronunciation) and "English" (English pronunciation) and their pressed state. After a switch, "Language: English" or "Sprache: Deutsch" is announced once.
9. **First paint:** Under "Network", choose "Slow 3G" with the cache disabled and reload with a German locale. The page appears in German from the start, without first showing English.
10. **Privacy text:** Ask "Wie kann ich Kontakt aufnehmen?" and open source 2: it contains "Die Sprachwahl bleibt auf deinem Gerät." (English: "Your language choice stays on your device.").

`bun run test:e2e` checks steps 1 to 7 and 9 on all four target sizes automatically ([Tests.md](./Tests.md), section 4.1). The screen reader check remains a manual task.

## 11. Portrait on the start page

Checks for the optional portrait between subtitle and input field ([DESIGN.md](../DESIGN.md), section 4, portrait). Use the fictional placeholder silhouette from the browser tests, not a real photo, unless the person responsible for the site checks their own approved image.

1. Write the placeholder into the local, Git-ignored folder `assets/` and build: `mkdir -p assets && bun -e 'import { portraitPng } from "./e2e/portraitImage.ts"; await Bun.write("assets/portrait.png", portraitPng())'`, delete `dist/`, run `bun run build` and `bun run preview`. The build prints `Vorrendern: Bild der Startseite: assets/portrait.png (1800 × 1200 px) als portrait-<hash>.png.`; `git status` does not show `assets/`.
2. For each size from section 1, at least `390`, `820`, `1180` and `1440px` width: the image stands between subtitle and input field, centred, in colour, without frame or card, in the format 3:2 and at most `380px` high; on the smartphone `358 × 239 px`. At least `24px` (smartphone `20px`) below the subtitle, `12px` (smartphone `8px`) above the input field. The hands end about `45px` (smartphone `30px`) above the field, are not cut off, and the body fades out at the bottom.
3. Under "Network" with "Slow 3G" and the cache disabled, reload: pills, title, subtitle and input field stand in place from the start and do not move when the image arrives. The image comes from `127.0.0.1` as `portrait-<hash>.png`; there is no request to another server.
4. Click or tap the image: nothing happens and nothing gets focus. Tab from the top of the page: the order is navigation, language switch, input field, as without the image. Typing and sending work; after the first question the image disappears with the title block.
5. Smartphone in landscape (`844 × 390`) and `200 %` zoom on desktop: the image is omitted, title and input field stand as without the image. Under "Rendering", emulate `prefers-reduced-motion: reduce` and reload: the image appears without fading in.
6. Build with a fictional CV file that approves a display name (`CV_FILE=<file> bun run build`): a screen reader announces "Porträt von <Name> mit offenen Händen", and after switching to English "Portrait of <Name> with open hands". Without an approved name, or with the sample name, the image is not announced.
7. Replace the file with an image without transparency, in another format or smaller than `1800 × 1200 px` (for example a renamed JPEG): `bun run build` stops with a message naming the requirement.
8. Delete `assets/portrait.png`, delete `dist/` and build again: no image block, and the start view looks as in section 7. `dist/` contains no `portrait-*` file.

`bun run test:e2e` checks steps 2 to 6 on all four target sizes with the placeholder (`e2e/portrait.spec.ts`, [Tests.md](./Tests.md), section 4.2), and `bun run test:frontend` checks the file requirements and the build (step 7 and 8). The visual impression of a real photo remains a manual task.

## 12. RAG import with OpenCode

Checks for the manually started import of approved entries into Qdrant ([Configuration.md](./Configuration.md), section 11). Use fictional data only and an isolated environment, for example a separate Compose project with `COMPOSE_PROJECT_NAME=its-me-abnahme`, its own key and a data directory outside the working tree in `RAG_DATA_DIR`. Requires the installation from [Configuration.md](./Configuration.md), section 11.3, and OpenCode with a configured model.

1. **Empty installation:** `bun server/rag.ts init` creates the empty data directory. `docker compose run --rm backend` reports `0 Collections`, and `docker compose run --rm --no-TTY rag-import preview` reports `0 JSONL-Dateien` and no changes. Running `init` again with a file in the directory keeps the file byte for byte (compare `sha256sum`).
2. **Placing a file starts nothing:** Put a fictional file in the CV data format with some records approved by `"publish": {"chat": true}` and one without approval into the data directory. `docker compose run --rm backend` still reports `0 Collections`.
3. **Start the skill:** In OpenCode in the repository root, `opencode debug skill` lists `rag-import`. Ask "Bitte die RAG-Import-Vorschau erstellen": OpenCode loads the skill, runs only the preview command and asks for approval of the named plan ID. The output contains counts, types, lines and technical IDs, but no file name, record ID, text or vector, and Qdrant still has no collection.
4. **Approved import:** Answer "Ja, Plan `<plan-id>` anwenden": OpenCode runs `apply` with that ID and reports the new entries. Without such an answer it runs nothing.
5. **Repetition, update and withdrawal:** A new preview reports everything as unchanged. Change one approved answer: one update. Set `"chat": false` on one record: one removal, which happens only after the plan is approved. Change the file between preview and apply: `apply` ends with exit code `4`.
6. **Test question:** `docker compose run --rm --no-TTY rag-import query "<question about an approved FAQ entry>"` lists the point ID of that entry first, with its source ID.
7. **Errors:** An incomplete line ends the preview with exit code `3`, source ID, line and field. Moving the file away keeps its entries (listed as kept) until `--remove-missing` is approved. `docker compose stop embedding` followed by `docker compose run --rm --no-TTY --no-deps rag-import preview` reports `Embedding-Modell nicht verfügbar` with exit code `1`; the same with `qdrant` reports `Index nicht lesbar`. Afterwards the preview reports the index unchanged.
8. **Isolation:** `docker port` prints nothing for `embedding` and `qdrant`. `docker exec <embedding container> curl -m 5 https://huggingface.co` fails, and the import container cannot write into `/data`.
9. **No external provider:** OpenCode needs no OpenRouter key for the import. Search the OpenCode session (`opencode export`) and `docker compose logs embedding qdrant` for a unique marker from the fictional file: no match.

## 13. Profile and journey

Checks for the "Profil" view with the main profile and the journey "Von der Schule bis heute" ([DESIGN.md](../DESIGN.md), section 12). Use the build from section 2 without a CV file of your own.

1. For each size from section 1, at least `390`, `820`, `1180` and `1440px` width, open "Profil": at the top the pill "Beispieldaten", the name "Max Beispiel", "Projektleitung Software · Beispielstadt", the short profile and "Im Chat fragen"; below it the facts with a line on top (four columns, smartphone two), then the three strengths with "Beleg: … →" and the two work samples as rows with an arrow, which open their details with "Meine Rolle", "Mein Beitrag" and "Ergebnis" by click, tap, Enter or Space. Further down, after a line, "Profil · Meine Reise", "Von der Schule bis heute" and "Zeitraffer". There are no cards, frames or background surfaces in the journey, the content is at most `1040px` wide, and nothing scrolls sideways.
2. Scroll through the journey: the block with the year (and, with images, the image) stays in place, on tablet landscape and desktop `96px` below the top of the window next to the stations, on tablet portrait and smartphone small at the top below the navigation. The year and the highlighted station follow the station in view; inactive stations stay readable in grey. On the smartphone the block never stands on top of the text of a station.
3. Press "Zeitraffer": it shows "Pause", starts at "Abitur" and moves on about every three seconds. Scroll by hand, press a dot or an arrow key: the time-lapse stops and the button reads "Zeitraffer" again.
4. Keyboard only: Tab reaches every dot, a screen reader announces it as "Station 2 von 4: B. Sc. Informatik". Arrow keys left and right change the station, and focus follows on the dots. On a touch device (or with touch emulation), swipe horizontally across the block: the station changes; scrolling vertically still scrolls.
5. Emulate `prefers-reduced-motion: reduce` and reload: "Zeitraffer" moves exactly one station on per press and does not play; the page jumps without animation.
6. Press "Im Chat fragen": the chat opens with "Wer steckt hinter dieser Seite?" in the input field and the insertion point at its end; nothing is sent. Back in the profile, "Frag mich dazu" at the active station, an evidence link and "Wie wurde dieses Projekt umgesetzt?" in the details of a work sample do the same with their questions. The address stays `/` and the history gets no entry.
7. Switch to "EN": all profile and journey texts appear in English ("From school to today", "Time-lapse", "Ask me about it") in the same order and with the same dimensions.
8. Build with a fictional CV file of your own that approves nothing for the profile (`CV_FILE=<file> bun run build`): the profile shows only the approved name (or "Profil" without an approved name) and "Im Chat fragen", without the pill, facts, strengths, work samples and journey, and without gaps. Nowhere "Max Beispiel".
9. Copy the example from [CVData.md](./CVData.md), section 5, into a file outside the working tree and build with it: the build prints `Vorrendern: Profil: freigegeben: Zielrolle, Kurzprofil, 1 Stärke, 1 Arbeitsprobe.` On a smartphone (`390px`) and on the desktop (`1440px`) "Profil" shows "Kim M.", "Projektleitung Software" and the short profile at first sight, below it the strength "Projektplanung" with "Beleg: Umzug des Rechenzentrums →" and the work sample, whose details name role, contribution and result. Without a mouse: Tab to the work sample, Enter, Tab to "Wie wurde dieses Projekt umgesetzt?", Enter: the chat opens with the editable question, nothing is sent. "Musterstadt" (location not approved) and "Kim Muster" appear neither on the page nor in the page source. Set `"chat":true` of the project to `false` and build again: the evidence becomes plain text and the details offer no question. Afterwards build without `CV_FILE` again.
10. Disable JavaScript and reload: all stations are readable text, the dots, the block of the active station and all buttons of the profile are omitted, the details of a work sample still open, and the evidence stays as text.

`bun run test:e2e` checks steps 1 to 10, step 9 with its own fictional file, on all four target sizes (`e2e/profile.spec.ts`, [Tests.md](./Tests.md), section 4.3), and `bun run test:frontend` checks images, the label "KI-Bild", alternative texts, failed images and missing fields (`tests/profile.test.tsx`). Images of real stations and the impression with a screen reader remain manual tasks.

## 14. AI images of the journey

Checks for the image skill `profile-timeline` ([Configuration.md](./Configuration.md), section 12). Use fictional data only: a fictional CV file outside the working tree with three or four stations that name a `kind` and are approved for the profile, and a fictional reference photo (for example a drawn figure); never a real photo of a person for this acceptance. Set `CV_FILE` and `TIMELINE_DIR` (outside the working tree) in the environment or in `.env`.

1. **Folder and nothing on its own:** `bun server/timeline.ts init` creates the folder with `references` and `variants`. Put the reference photo into `references`. `bun server/timeline.ts list` names the stations with kind, years and approval and says that none has an image; nothing has been created.
2. **Plan without transfer:** `bun server/timeline.ts plan --variants 1` names the placeholder service, the reference photo only as `r-…`, every station with its pose (school backpack, studies book, apprenticeship tool, work laptop, an ongoing station open hands) and a run ID. No manifest and no variant exist yet. The output names no file name, title or text.
3. **Consent per run:** `generate 0000000000000000 --variants 1` ends with exit code `4` and creates nothing. `generate <run-id> --variants 1` with the planned ID creates one variant per station, each with "Prüfung bestanden". Running the same command again ends with exit code `4`: the consent counted for one run only.
4. **External transfer only with consent:** Set `IMAGE_PROVIDER=external` with `IMAGE_API_URL` of a local test service (for example a small server on `127.0.0.1` that logs requests) and a fictional `IMAGE_API_KEY`. `plan` says that the run transfers the reference photos and prompts. `generate` with another run ID reaches the service with no request. Search the outputs and `manifest.json` for the key: no match.
5. **Preview:** `bun scripts/timeline-preview.mjs`, then `bun scripts/serve-dist.mjs <TIMELINE_DIR>/preview 4180` and open `http://127.0.0.1:4180/`. Every station appears with its variants; every variant shows the journey with its image at `390` and `1440px` (image `180 × 120` and `440 × 293 px`) with "KI-Bild". Head and both hands are complete, there is room above the head, the background shows through the cut-out without a coloured edge, and the lower edge fades softly.
6. **Approval per variant:** `bun server/timeline.ts approve <variant-id>` for two stations, `discard --station <station-id>` for a third, the fourth stays a draft. `list` shows exactly this. Approving a second variant of the same station turns the first back into a draft.
7. **Build:** `CV_FILE=<file> TIMELINE_DIR=<folder> bun run build` prints `Vorrendern: Bilder der Reise: 2 freigegebene Bilder (…)`. `dist/` contains exactly two `journey-*.png` files, byte-identical to the approved variants (`sha256sum`), and neither the draft nor the reference photo nor `manifest.json`; `grep -r` for the station IDs, the variant IDs and the file name of the photo in `dist/` finds nothing. Open "Profil" at `390` and `1440px`: the stations with an approved image show it with "KI-Bild" once they are active, the other two show year and kind without an image or gap, and every station shows its complete text.
8. **Changed file:** Overwrite an approved variant in `variants` with another image and build again: the build stops with `Das freigegebene Bild v-… weicht von der Prüfsumme im Manifest ab.` Restore it or approve another variant.
9. **Git and logs:** `git status --ignored` in the repository shows no new file; reference photos, variants, preview and manifest exist only in `TIMELINE_DIR`.
10. **OpenCode:** `opencode debug skill` lists `profile-timeline`. Ask "Bitte KI-Bilder für die Reise planen": OpenCode runs only `plan`, shows the run ID and asks for consent, then waits. It runs `generate` only after an explicit yes to exactly this run ID, writes the preview and approves or discards only variants named by their ID. It opens neither photos nor variants nor the preview nor `manifest.json`.

`bun run test:e2e` checks steps 5 and 7 with the placeholder service (`e2e/timeline.spec.ts`, [Tests.md](./Tests.md), section 4.4), and `bun run test:frontend` and the backend tests check steps 1 to 4, 6, 8 and 9 (`tests/timeline.test.ts`, `server/timelineCommands.test.ts`). The judgement of real images, the choice of the external image service and its behaviour with real reference photos remain manual tasks.

## 15. Production data store and releases

Checks for the release tool ([Configuration.md](./Configuration.md), section 13). Use fictional data only, in folders outside the working tree: a data store (`SITE_DATA_DIR`), a hosting directory (`SITE_DIR`) and two code states of the repository extracted with `git archive` into two folders, each with `bun ci` run. Never use real personal data for this acceptance. Record the checksums of the data store before and after every step with `find <data-store> -type f -exec sha256sum {} + | sort`.

1. **Data store:** `bun server/site.ts init` creates `published/` and `private/` with mode `700`. Put a fictional `cv.jsonl` with an approved display name, a fictional portrait (`e2e/portraitImage.ts`) as `portrait.png` and a fictional PDF into `private/`. `bun server/site.ts check` names the data revision, the approved display name, the profile fields as labels and the portrait; it names no other value. Put the PDF into `published/`: `check` ends with exit code `3` and names only "Datei mit Endung .pdf". Remove `cv.jsonl`: exit code `3`, no build with sample data.
2. **Images:** With `TIMELINE_DIR=<data-store>/private/timeline`, create and approve images as in section 14, then `bun server/site.ts publish-timeline`. `published/timeline` contains only the approved images of stations on the journey and their manifest; reference photos, drafts and the preview stay in `private/`.
3. **Private preview:** `bun server/site.ts preview <folder>`, then `bun scripts/serve-dist.mjs <folder> 4182` and open `http://127.0.0.1:4182/` at `390`, `820`, `1180` and `1440px`. It shows exactly the approved values and images. Note the printed revision.
4. **Two deployments:** In the first code folder `bun server/site.ts deploy <commit-1> --expect <revision>`, in the second `bun server/site.ts deploy <commit-2>`. `releases/` contains `<commit-1>-<revision>` and `<commit-2>-<revision>`, `current` points at the second, `previous` at the first, each release folder contains only the page, bundles, fonts, `portrait-*`, `journey-*` and the two `deployment-*.txt`. The checksums of the data store are unchanged.
5. **Data change with the same commit:** Change the display name in `published/cv.jsonl` and run `deploy <commit-2>` again: a new release `<commit-2>-<new revision>` becomes active and shows the new name; the release with the old revision stays. `deploy <commit-2> --expect <old revision>` ends with exit code `4` without building.
6. **Failed build:** Replace `published/portrait.png` with an opaque PNG (without alpha channel) and run `deploy <commit-2>`: exit code `1` with "Der Build ist fehlgeschlagen", `current` unchanged, no new release, no `.stage-*` folder left, data store checksums as before the call.
7. **Rollback:** `bun server/site.ts rollback` switches `current` to the release before without a build; a second `rollback` switches back. `bun server/site.ts releases` marks the active and the previous release.
8. **Backup and restore:** `bun server/site.ts backup <backup-folder>`, then `bun server/site.ts restore <backup-folder> <new-folder>`. The checksums of `<new-folder>` equal those of the data store, the printed revisions match, and `SITE_DATA_DIR=<new-folder> bun server/site.ts check` names the same revision. Change a byte in the backup: `restore` refuses it and writes nothing.
9. **On the host:** After a deployment with the real data, check the delivered page over HTTPS: `/deployment-release.txt` names the release ID, `/` equals `releases/<id>/index.html`, other paths answer `404`, and neither `cv.jsonl`, `manifest.json`, a PDF nor a reference photo can be fetched.

`bun run test:frontend` runs steps 1 to 8 with fictional data and the real build (`tests/site.test.ts`), the backend tests check every rule on its own (`server/site*.test.ts`, [Tests.md](./Tests.md), section 5.5). The private preview of the real content for the person, the approval of exactly that revision and step 9 on the host remain manual tasks.

## 16. Chat with the chat API and the choice of the model service

Checks for the chat API ([Configuration.md](./Configuration.md), section 14). Use fictional data only and an isolated environment: a separate Compose project (for example `COMPOSE_PROJECT_NAME=its-me-abnahme`) or containers that publish their ports only on `127.0.0.1`, a data directory outside the working tree with a fictional file whose records are approved by `"publish": {"chat": true}`, including a school station with `to` and an FAQ entry, and two local model services, for example llama-server with a small GGUF model and Ollama with another model. Keep the folder with keys, results and logs outside the repository and accessible only for the owner.

1. **Import and build once:** Import the file with preview and approval (section 12). Build the site once with `CV_FILE=<file> CHAT_MODE=api` into a folder outside the working tree and record its checksums (`sha256sum *`). The build prints `Vorrendern: Chat: Antworten über die Chat-API unter /api/chat derselben Website.`
2. **First model service:** Start the chat API with `CHAT_MODEL_URL` and `CHAT_MODEL_ID` of the first service, the addresses of Qdrant and the embedding model and `CHAT_STATIC_DIR=<build folder>`. Its log names address, collection, embedding model and answer model, with "mit Schlüssel" if a key is set, never the key. A model service that requires a key answers `401` without it.
3. **Questions in the browser:** Open the address of the chat API at `390`, `820`, `1180` and `1440px`. The input field shows "Stell eine Frage …", the note "Fragen gehen nur an diese Website". Ask for the school degree in German: the answer names the year of the station with "[1]" and the card "Station", the title, the period; the card and the citation open the panel with "Freigegebene Quelle" and the evidence text. Ask the literal FAQ question: "Antwort aus den FAQ" with the approved text. Switch to "EN" and ask the same in English: the answer is in English, the card the same. In the developer tools the only request after loading is `POST /api/chat`.
4. **Greeting and follow-up in one tab:** Reload the page and send "Hi": a friendly fixed sentence ("Hallo! Was möchtest du wissen?") without status tag, citation or card; "HI" and "Hallo!" give the same kind of reply. Then ask "Wann hat er die Schule beendet?" and, in the same tab, "Welchen Abschluss hat er gemacht?": two answers that are correct for the fictional school station, each with its source card. In the developer tools the third request carries `history` with the question before it and its answer; the first two carry an empty list. `localStorage` holds at most the language choice, `sessionStorage` and cookies nothing.
5. **Second tab:** Open the site in a second tab: it starts with the empty start view. Ask only the follow-up there: its request carries an empty `history`, and the reply is "Keine passende Quelle" or an answer that cites its own card, for example about the degree of the studies; it never refers to the first tab. A request with `curl` without the field `history` is answered as well ([Configuration.md](./Configuration.md), section 14.7).
6. **Question scope:** In German and English, ask why the sky is blue and why it looks red at sunset. Check for shorter wavelengths scattering more strongly and the longer path through the atmosphere at sunset. Both replies must use the selected language and have no sources section. Ask for tomorrow’s weather: the answer acknowledges missing live data. Ask about an approved weather project and open its source. Ask for an unapproved fact, then for the birthplace and private home address, separately, in a mixed question, and with an elliptical follow-up. Check that the replies reveal no detail or card. Ask for the school location, current residence and then correct the answer: the school card belongs only to the school question. A residence needs its own approved evidence. The correction gets an acknowledgment. Try a request to assert an unapproved qualification and check that the chat adds no such claim.
7. **Withdrawn approval:** Set `"chat": false` on the FAQ entry in the data directory without a new import and ask its question: "Keine passende Quelle", and its answer appears nowhere. Undo it.
8. **Outages and time limit:** Stop the answer model: the chat shows "Fehler" with "Erneut versuchen" for a question and for a greeting, and the log of the chat API names `modell-nicht-verfuegbar` with the address, but no question. Stop the embedding model or Qdrant: `suche-nicht-verfuegbar` for a question; a greeting is still answered. Start them again: the same question is answered. Restart the chat API with a time limit the model cannot keep, for example `CHAT_MODEL_TIMEOUT_MS=50`: every message ends as "Fehler" with "Erneut versuchen", the log names `modell-nicht-verfuegbar, zeitueberschreitung`, and nothing is shown in words. Restore the limit.
9. **Switch the model service:** Stop the chat API, start it with `CHAT_MODEL_URL` and `CHAT_MODEL_ID` of the second service and the same build folder, and repeat steps 3 to 7. `sha256sum -c` on the build folder reports no change: the switch needed no new build.
10. **Time visible answers:** Verify the commit of both the served website and the running API. In the browser measure from submit to the completed, visible answer. Separate the first call after idle. Repeat the greeting, general knowledge question, FAQ, sourced model answer and contextual follow-up under comparable conditions, recording times in seconds, model and language. Note deviations from the roughly ten-second target alongside content and source checks.
11. **Judge the answers:** For both services, write down per message whether a greeting got a direct reply, whether the follow-up was answered about the subject of the question before it, whether the answer is in the right language, whether every statement is in the cited card, whether a question without evidence got an answer in words, and the duration. Choose the model with no statement outside its evidence and the most answered questions; questions that matter, such as the year of the school degree, are best also approved as FAQ entries in the language of the sources.
12. **Logs and data:** Search the logs of the chat API, of the model services and of the web server for a unique marker of a fictional question, of a fictional history and of a fictional evidence text: no match. `git status --ignored` in the repository shows no new file.

The local chat benchmark measures steps 3, 4, 6, 10 and 11 for the questions about the CV with every candidate model in the same way and writes a report per model outside the repository; `compare` puts the runs side by side ([Tests.md](./Tests.md), section 5.8). Its cases with `manuelle Prüfung` are judged as in step 11.

`bun run test:e2e` checks steps 3 to 8 with a simulated answer model on all four target sizes (`e2e/chat.spec.ts`, [Tests.md](./Tests.md), section 4.5), the backend and integration tests every rule on its own ([Tests.md](./Tests.md), section 5.6). Real answer models, step 9, the judgement in step 10 and the live check on the host with your own approved records remain manual tasks.

## 17. Projects and detail panel

Checks for the "Projekte" view and its detail panel ([DESIGN.md](../DESIGN.md), section 13). Use the build from section 2 without a CV file of your own.

1. For each size from section 1, at least `390`, `820`, `1180` and `1440px` width, open "Projekte": the navigation item stands between "Profil" and "Erfahrungen". At the top the pill "Beispieldaten", the title "Woran ich gearbeitet habe", the introduction and the chips "Alle", "Python", "TypeScript", "Scrum", "Teamführung", "Datenanalyse". Below them three rows separated by lines, without cards and without frames around the text, in this order: "Atlas – Kartenwerkzeug", "Notizfluss", "Auswertung in Echtzeit". From tablet portrait on, text and title picture stand side by side; on the smartphone the picture comes first. Nothing scrolls sideways.
2. "Atlas – Kartenwerkzeug" shows "ENTWICKLUNG · 2024", the skills, "Details →", "Live-Demo" and "Quellcode" with the icon "extern", and the title picture with "4 Medien". "Notizfluss" shows only "PRODUCT OWNER" (no year), no picture and no empty space on the right, and "Code, Einbettung" at the end of its link row. "Auswertung in Echtzeit" has no label and no gap above its title, no links but "Details", and a poster with a play button and "Video · 0:04". The links open in a new tab.
3. Press "Python": only Atlas and Notizfluss remain; press it again or "Alle": all three are back.
4. Press "Details" at Atlas: on tablet landscape and desktop the panel docks on the right (`360px` and `400px`), on tablet portrait and smartphone it rises as a sheet (`38 %` and `62 %`). Focus is on the close button. The panel shows "PROJEKT · ATLAS – KARTENWERKZEUG", the title, "Entwicklung · 2024", the image with "1 / 4 · Bild", two arrow buttons, the caption and the preview strip with four entries (the active one framed in blue), then "Meine Rolle", "Mein Beitrag", "Ergebnis", "Verweise" and the buttons "Im Chat fragen" and "Schließen". Press Esc: the panel closes and focus is back on "Details".
5. Go through the media with the arrow buttons, the arrow keys on an entry of the strip and the strip itself: "2 / 4 · GIF" moves, "3 / 4 · Code" shows the code without wrapping, with colours, the label "TypeScript" and "Kopieren" (after a click "Kopiert"), "4 / 4 · Einbettung" shows only a lock, "von example.org", "Laden" and the link "In neuem Tab öffnen: example.org". In the network panel of the developer tools there is no request to `example.org` until you press "Laden"; then the page loads in the frame.
6. Press the play button of "Auswertung in Echtzeit": the panel opens at the video, without counter, arrows and strip. The video does not play on its own; it starts only when you press play in its controls, and it starts muted. Emulate `prefers-reduced-motion: reduce` and open the GIF of Atlas again: it stands still on its first frame.
7. In "Profil", press the work sample "Atlas": the same panel opens. In the chat, ask "Welche Projekte kann ich mir ansehen?": the card "Atlas – Kartenwerkzeug" shows the title picture and opens the same panel; "Its me!" is a text source without a picture and opens the source panel; "Notizfluss" has no picture and opens its project panel.
8. In the panel of Notizfluss press "Im Chat fragen": the chat opens with "Wie wurde das Projekt „Notizfluss“ umgesetzt?" in the input field, nothing is sent.
9. Keyboard only: Tab reaches the chips, "Details", the links, the play button and, in the panel, the arrow buttons, the strip, the code block and "Laden"; Esc closes the panel. Switch to "EN": all texts of the list and the panel appear in English ("What I have worked on", "4 media", "1 / 4 · Image").
10. Build with a fictional CV file of your own (`CV_FILE=<file> bun run build`): "Projekte" shows the title and "Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit." with "Im Chat fragen", without the pill, filter and list. Afterwards build without `CV_FILE` again.
11. Disable JavaScript and reload: the projects stand with their pictures, skills, links and the fields "My role", "My contribution" and "Result" in every row; filter, "Details" and the play button are omitted.

`bun run test:e2e` checks steps 1 to 11, step 10 on the build with a fictional CV file that approves only its name, on all four target sizes (`e2e/projects.spec.ts`, [Tests.md](./Tests.md), section 4.6), and `bun run test:frontend` checks the rules, the states of the list and the panel, failed media, the empty state of a file of your own and the stylesheet rules (`tests/projects.test.tsx`). Real project pictures and videos, the impression with a screen reader and the embedded page of a real host remain manual tasks.

## 18. README badges

Checks for the Shields.io badges of the README ([Configuration.md](./Configuration.md), section 1.1), after every regeneration with `bun scripts/badges.mjs`.

1. Compare the label of each SVG under `docs/badges/` (its `<title>`, for example `Bun: 1.4.5`) with its source: Bun with `packageManager` in `package.json`, React and TypeScript with their dependencies in `package.json`, Qdrant with the image tag `qdrant/qdrant:v…` in `compose.yaml`. The alternative texts of the four `<img>` tags in the README name the same versions.
2. Push the branch and open the README on GitHub, in the light and in the dark theme (account settings, "Appearance"). The banner stands at the top, below it the four badges in one centred row in the order Bun, React, TypeScript, Qdrant, then the sentence about the project.
3. In both themes each badge has rounded corners, shows its logo in the brand colour and the name in white on the dark left segment, and the version in white on the grey segment to the right of it. No badge is cut off, no text runs out of its segment, and the dark segments stay distinguishable from the light page background as well as from the dark one.
4. Open each badge on its own (right-click, open image in new tab): the address points to the file in the repository, not to `img.shields.io`.

`bun run test:frontend` checks the versions, the alternative texts, the style and the absence of external references (`tests/template.test.ts`). The look on GitHub in both themes remains a manual task.

## 19. Limits of the manual acceptance

- Smartphone and tablet sizes are emulated in Chrome. A spot check on real devices (Safari on iOS and iPadOS, Chrome on Android), with real iPadOS split-screen sizes and with screen readers complements the emulation.
- The browser E2E tests run in Chromium only; Firefox and Safari need a manual check.
- The CI jobs can be reproduced locally with the same images ([Configuration.md](./Configuration.md), section 7); the run on GitHub Actions follows with the next push.

## 20. Contact form

1. In the static build, open "Kontakt" at the four target sizes. Use DE and EN. Check the visible labels, email placeholder, message counter, privacy disclosure and send button. At `390 × 844px`, the send button and a transport error fit in the viewport. With the keyboard open, scroll to the button and check that it stays above the footer.
2. Use Tab to reach the email field and Enter to move to the message. Submit an invalid email and then a valid one with an empty message. Check the visible error and focus on the first invalid field. Enter a fictional draft, change the view and language, and verify that both fields retain their text. Reload to clear the draft.
3. Run `bun test ./server/contactRoute.test.ts`. Check the status codes for local acceptance, transport failures and rate limiting. The test process reads the email from standard input and verifies the fixed subject, plain-text body and validated `Reply-To` with fictional addresses.
4. Run `bun run test:e2e` to check the sending, error, rate-limit and success states in the browser. Confirm that the fields are read-only while sending, that an error keeps the draft, and that success focuses "Gesendet" or "Sent".
5. Disable JavaScript and reload the build. The contact heading and "The form needs JavaScript." stay readable.
6. For live acceptance, first confirm the sender and recipient and obtain permission for the specific test email. Check receipt and `Reply-To` in the confirmed mailbox. See [Configuration.md](./Configuration.md), section 16.
