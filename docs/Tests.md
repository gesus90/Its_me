# Tests and coverage

Test levels, commands, coverage per area, measurement limits, justified exceptions and missing tests for **Its me**. Configuration of the scripts and the CI: [Configuration.md](./Configuration.md), sections 1 and 7.

## 1. Test levels and commands

| Level | Command | Scope | Environment |
| :--- | :--- | :--- | :--- |
| Unit and component tests | `bun run test:frontend` | Chat logic, sample data in both languages, start page title in its three cases (`tests/app.test.tsx`, `tests/document.test.ts`), experience section including the comparison of the "Prüfung" section with scripts, thresholds and CI workflow, components, navigation, demo states, language selection (section 4.1), pre-rendering in both languages, takeover by React, fonts, stylesheet rules, independence from the backend, name and neutrality of the template including the README badges, coverage measurement on sample projects (section 2.3), Qdrant infrastructure and protection of local data (`tests/infrastructure.test.ts`, section 5.1), CV data template and protection of your own files from Git and the build (`tests/cvData.test.ts`, section 5.2), portrait between subtitle and input field: file requirements, address, component, pre-rendering, takeover, stylesheet rules and a real build with and without an image (`tests/portrait.test.ts`, section 4.2), OpenCode project skill and model download of the RAG import (`tests/ragImport.test.ts`, section 5.3), OpenCode project skill of the image tool with a real run, preview and build with fictional stations (`tests/timeline.test.ts`) and its preview page (`tests/timelinePreview.test.tsx`, section 5.4), the release tool with the real build: two deployments, a data change with the same commit, a failing build, a rollback and a restored backup (`tests/site.test.ts`, section 5.5), profile and journey: sample profile in both languages, order of the stations, main profile with missing fields, the public profile of a file of your own with its reader and its stations, details of work samples and chat entries only with a chat approval, images with "KI-Bild", alternative texts and failed images, active station while scrolling, time-lapse, arrow keys, swipe, reduced motion, prepared questions and the stylesheet rules (`tests/profile.test.tsx`, section 4.3) | `bun test` with Happy DOM, files under `tests/` |
| Backend unit tests | `bun test ./server` | Configuration, connection check and start of the backend against a simulated Qdrant on `127.0.0.1`: success, rejected key, server error, invalid responses, timeout, outage. Validation and loading of the CV data (`server/cv.test.ts`, `server/cvFile.test.ts`), name for the start page title in its three cases and, together with the public profile, for the build (`server/startPage.test.ts`), the public profile from the approvals for the profile (`server/profilePage.test.ts`) and start with your own, a missing and an invalid file. RAG import with a simulated Qdrant and a simulated embedding model (section 5.3). Image tool of the journey with fictional files, the local placeholder and a simulated image service (section 5.4). Release tool with fictional data stores, hosting directories and a fake build (section 5.5) | `bun test`, files `*.test.ts` under `server/`, also in `bun run coverage` |
| Coverage | `bun run coverage` | Bun's own line and function coverage and separate measurement of frontend and backend with statements, branches, functions and lines (section 2) | as unit and component tests |
| Build | `bun run build` | Static build with pre-rendered start page, the name for its title and, if present, the portrait from `assets/`; fails on additional HTML documents, missing font files, an invalid CV file in `CV_FILE`, a portrait that does not meet the file requirements or an approved image of the journey that was changed or fails its checks | Bun |
| Browser E2E | `bun run test:e2e` | Most important user journeys, start view according to the design, start page title in its three cases, portrait between subtitle and input field, profile with sample data and with approved content of a file of your own, AI images of the journey and the preview of the image tool, fonts, title gradient and language selection in the built state on four target sizes (section 4) | Playwright with Chromium against eight builds at ports `4174` to `4181` (`e2e/buildCases.ts`): the default state of the template, two with fictional CV files that approve only a name or nothing, two with a fictional placeholder portrait, one with a fictional CV file with approved and unapproved profile content, one with stations and AI images from the image tool and one with its preview page |
| Integration | `docker compose run --rm backend bun test ./server` | Connection of the backend via its configuration to an empty Qdrant instance, wrong key, service outage (section 5.1). CV data import via the real entry point with fictional files (section 5.2). RAG import via its real entry point against the real Qdrant (section 5.3) | Backend container in the internal network of `compose.yaml`, in CI the job `integration` with a simulated embedding model |
| Integration with the local model | `docker compose run --rm --entrypoint bun rag-import test ./server` | The same tests, the RAG import with the real local embedding model, including a test question (section 5.3) | Import container in the networks `qdrant-intern` and `embedding-intern` ([Configuration.md](./Configuration.md), section 11.8) |

Unit, component, coverage and build checks run locally before every commit and in CI on every push and pull request. The browser E2E tests and the integration with Qdrant also run in CI on every push and pull request, and locally with every change to the interface or to backend and infrastructure respectively.

For the browser E2E tests, Playwright needs the matching browser once locally:

```sh
bunx playwright install --only-shell chromium
bun run test:e2e
```

`bun run test:e2e` rebuilds on its own beforehand. Every build runs with the build command from `package.json` into a temporary directory outside the working tree and reads neither `CV_FILE` (also not from a local `.env`) nor the local `assets/`, so your own CV file or portrait never changes the result. Failed tests leave a trace under `test-results/e2e/` (excluded from Git), viewable with `bunx playwright show-trace <path>/trace.zip`.

## 2. Coverage per area

`bun run coverage` runs two measurements:

1. **Bun's own measurement:** `bun test ./tests --coverage` with `coverageThreshold = 1.0` from `bunfig.toml`; afterwards `scripts/check-coverage.mjs` checks that every executable file under `src/` is in the report and has complete line and function coverage. This is the existing check boundary and continues to apply unchanged.
2. **Separate measurement per area:** `scripts/measure-coverage.mjs` measures frontend and backend one after the other in the same run and records the checked commit. For each area it starts `bun test` with `scripts/coverage-preload.mjs`. This file instruments every loaded source file of the area with Istanbul (`istanbul-lib-instrument`), because Bun itself does not count statements and branches. Files that no test loads enter the report with empty counters, so untested files lower the coverage instead of being missing.

| Area | Source code | Tests | Result |
| :--- | :--- | :--- | :--- |
| Frontend | all `.ts`/`.tsx` files under `src/` | `tests/` | `coverage/frontend/` |
| Backend | all code files under `server/` except `*.test.*` | `*.test.*` under `server/` | `coverage/backend/` |

The combined Istanbul report `coverage/lcov.info` contains all measurable files of both areas, including untested files and their branches. It replaces the Bun report after the check. Every area with measurable files gets a text report in the output, `lcov.info` and `coverage-summary.json`. `coverage/summary.json` summarises commit, local changes, thresholds, status, actual values, incomplete files and exceptions of both areas. The status is "gemessen" (measured) or, if an area has no measurable files, "kein Anwendungscode" (no application code). An empty area thus appears neither as missing nor with apparent 100 %. The measurement fails if code lies outside the measured areas and no exception from section 3 applies. This way, for example, a backend in another directory does not silently drop out of the measurement.

### 2.1 Thresholds

After the first complete measurement, **100 %** for statements, branches, functions and lines applies to both areas (`THRESHOLDS` in `scripts/coverage-config.mjs`). CI fails if a value drops below. Since there is code under `server/`, the threshold also applies to the backend. Without measurable code, the measurement would report the backend as "kein Anwendungscode". The frontend must have measurable code, otherwise the measurement fails.

### 2.2 Actual values

| Area | Files | Statements | Branches | Functions | Lines |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Frontend | 28, all loaded by tests | 100 % (680 / 680) | 100 % (471 / 471) | 100 % (276 / 276) | 100 % (599 / 599) |
| Backend | 33, all loaded by tests | 100 % (2162 / 2162) | 100 % (1598 / 1598) | 100 % (410 / 410) | 100 % (1756 / 1756) |

The first complete measurement showed 99.18 % branches in the frontend (122 / 123): in `src/components/SourcePanel.tsx` the case was missing where no element has focus when the source panel opens. A component test now covers it. With the language selection the frontend grew to 20 files (`src/language.ts`, `src/texts.ts`, `src/components/LanguageSwitch.tsx`), with the name in the start page title to 22 (`src/startName.ts`, `src/components/HeroTitle.tsx`), with the portrait to 24 (`src/portrait.ts`, `src/components/HeroPortrait.tsx`), with the profile and its journey to 27 (`src/profile.ts`, `src/components/ProfileView.tsx`, `src/components/Journey.tsx`), with the preview of the image tool to 28 (`src/timelinePreview.tsx`). Bun's own measurement reports 100 % lines and functions for all 28 files. The frontend tests load no code from `server/`, so that Bun's measurement of `src/` does not count backend files; the backend constant for the sample name is compared with the template in `server/startPage.test.ts`, and the public profile meets the reader of the browser in the real builds of `tests/cvData.test.ts` and the browser tests. The backend (`server/config.ts`, `server/qdrant.ts`, `server/cv.ts`, `server/cvFile.ts`, `server/startPage.ts`, `server/profilePage.ts`, `server/start.ts`, `server/main.ts` and, with the RAG import, `server/rag.ts`, `server/ragImport.ts`, `server/ragConfig.ts`, `server/ragSources.ts`, `server/ragEntries.ts`, `server/ragIndex.ts`, `server/ragPlan.ts` and `server/embedding.ts`, and with the image tool `server/timeline.ts`, `server/timelineCommands.ts`, `server/timelineConfig.ts`, `server/timelinePrompt.ts`, `server/timelinePlaceholder.ts`, `server/timelineService.ts`, `server/png.ts`, `server/timelineImage.ts`, `server/timelineManifest.ts`, `server/timelinePreview.ts` and `server/timelineBuild.ts`, and with the release tool `server/site.ts`, `server/siteCommands.ts`, `server/siteConfig.ts`, `server/siteData.ts`, `server/siteRelease.ts` and `server/siteBackup.ts`) reaches these values with the unit tests against the simulated Qdrant, the simulated embedding model and the simulated image service, with fictional CV and source files and reference photos, and with fictional data stores, hosting directories and a fake build. The cases with a running service are skipped in this measurement (section 6). Current values are written to `coverage/summary.json` after every run.

### 2.3 Checking the measurement

`tests/coverage.test.ts` runs `scripts/measure-coverage.mjs` unchanged in small sample projects, each a temporary Git repository with its own `src/`, `tests/` and, if needed, `server/`. It checks:
- An area without measurable files appears as "kein Anwendungscode" in the output and in `coverage/summary.json`, and the measurement passes.
- A file that no test loads enters with empty counters, is listed as incomplete in the report and makes the measurement fail below the threshold.
- The combined LCOV report also contains untested files and backend code.
- Backend code under `server/` is measured with its tests separately from the frontend. A missing branch in the backend makes only the backend fail.
- Code outside the measured areas without a justified exception aborts the measurement before a report is written.

## 3. Justified exceptions

These code files deliberately lie outside the measured areas (`EXCEPTIONS` in `scripts/coverage-config.mjs`):

| Path | Justification |
| :--- | :--- |
| `tests/` | Unit and component tests including test helpers (`tests/dom.ts`) |
| `e2e/` | Browser E2E tests |
| `scripts/` | Build and check tools. The pre-rendering logic lives in `src/staticPage.tsx` and is measured. `scripts/prerender.mjs` runs on every build and fails on errors. `tests/coverage.test.ts` checks the coverage measurement on sample projects (section 2.3) |
| `eslint.config.mjs`, `playwright.config.ts` | Tool configuration |

The application code has no exceptions and no `istanbul ignore` comments.

## 4. Browser E2E

`e2e/nutzerwege.spec.ts`, `e2e/language.spec.ts`, `e2e/start-name.spec.ts`, `e2e/portrait.spec.ts`, `e2e/profile.spec.ts` and `e2e/timeline.spec.ts` check the built, pre-rendered state. The first two and most of `e2e/profile.spec.ts` (section 4.3) use the build in the default state of the template, without a CV file of its own (case A, sample name "Max Beispiel") and without a portrait; `e2e/start-name.spec.ts` uses two builds with fictional CV files (cases B and C), `e2e/portrait.spec.ts` two builds with the fictional placeholder portrait (section 4.2) and `e2e/profile.spec.ts` in addition a build with a fictional CV file with approved and unapproved profile content (port `4179`). `e2e/timeline.spec.ts` uses the build with images from the image tool (port `4180`) and its preview page (port `4181`, section 4.4). `e2e/serve-build-case.ts` creates all eight builds (`e2e/buildCases.ts`). Every test runs in four Playwright projects with the target sizes from [DESIGN.md](../DESIGN.md), section 4: `smartphone` (`390 × 844`), `tablet-hoch` (`820 × 1180`), `tablet-quer` (`1180 × 820`) and `desktop` (`1440 × 900`). Smartphone and tablets run with touch and a mobile viewport. The browser locale is `de-DE` unless a test sets another one, so `e2e/nutzerwege.spec.ts` checks the German page.

| User journey | Check |
| :--- | :--- |
| Template name | Document title "Its me! – Max Beispiel: Chat, Profil, Projekte und Erfahrungen (Testvorschau)", first project card and title of the first work sample "Its me!", source 1 of the demo answers is called "Its me!". The profile carries the pill "Beispieldaten", the heading "Max Beispiel" and a short profile that starts with "Fiktives Profil:" |
| Navigation | All five items fully visible, every area reachable, `aria-current` on the selected item, address stays `/`, no history entries, "Im Chat fragen" leads to the chat |
| Start view | Pills and every line of title and subtitle sit on the column centre, the column is at most `760px` wide (smartphone `16px` side spacing). Top spacing `clamp(40px, 13vh, 130px)`, pill to title `20px`, title to subtitle `16px`, title `46px` / `56px` (smartphone `32px` / `40px`), subtitle at most `34em`. No sample question cards: no visible element begins below the subtitle down to the input field, there is no `.chip`, no `.sug` and no heading "Beispielfragen". Title "Hallo, ich bin Max Beispiel." with the name in the gradient, on one line on tablet and desktop, on the smartphone with the name at the start of the second line. Name and full stop never break apart; with injected names of increasing length the title breaks before the name, and a name wider than the column runs over several lines inside the column, without ellipsis or horizontal scrolling. The note about approved sources is a pill above the title, nothing sits above the input field. Both pills styled identically (`28px` high, border, surface, Geist Mono `12px`, `6 × 6 px` dot with `8px` spacing), the dot of "Beispieldaten" yellow (`#fbbf24`) instead of green, side by side or stacked with `8px` gap. Without the pill "Beispieldaten" the title block stays in place or, on the smartphone, moves up by the removed pill row, and the remaining pill is centred. Send button as a light `44 × 44 px` circle with a dark arrow, also when disabled with an empty field. Text cursor `2 × 22 px` with gradient, vertically centred and at the insertion point, also after arrow keys. Privacy sentence `10px` below the input field in Outfit `12px` / `18px` with a `13 × 13 px` lock, below it the links in Geist Mono `11.5px`, each `24px` high with `16px` gap, underlined only on hover and keyboard focus. Below `700px` the language switch follows `12px` after the links in the same, then `32px` high line, which stays centred |
| Experience | Menu item fully visible and reachable by Tab from the top of the page, visible focus ring, Enter opens the area, `aria-current` and focus stay on the menu item. Subheadings "Werdegang", "Fähigkeiten" and "Arbeitsproben", placeholder in the career path, first work sample "Its me!" with five sections and their progress ("Backend und Qdrant" as "Noch nicht umgesetzt" with status, tasks of the backend and purpose of Qdrant, "RAG-Funktionen" as "Geplant" without available search or model answers). Select "Tests und CI" with Space and deselect it with Enter; the live region names the number of sections. Address stays `/`, no history entries |
| Chat | A question typed into the input field passes through "Lädt" and ends as a demo answer with three source cards and further questions, free input via button and Enter, an unknown question ends as "Keine passende Quelle" |
| Source view | Citation and card open the panel, docked on the right from `1024px` (`360px` or `400px` wide, full height, chat column stays `760px`), below that as a bottom sheet above the scrim (`38 %` or `62 %` height). Paging, closing via button, Escape and scrim, focus back to the trigger, switching areas closes the panel |
| Keyboard | Tab order from the navigation (from `700px` followed by the language switch), visible focus ring, Enter and Space on navigation items, input and submit by keyboard, citation via Shift+Tab and Enter, focus in the panel, Escape with focus return |
| Error states | `?zustand=fehler` with "Erneut versuchen" and focus in the input field, `?zustand=keine-quelle` with further questions, `?zustand=laden` with a disabled, faded send button (opacity `0.5`) and a disabled "Im Chat fragen" in "Projekte" |
| Reduced motion | With `prefers-reduced-motion: reduce`, glows, loading dots and text cursor stand still, the glows on their start frame; without the preference their animations run |
| Background | The centres of the three glows lie at the start and at the turning point of their loops at the same share of the window on every target size (blue `5 / 5` to `90 / 80`, violet `95 / 5` to `15 / 80`, coral `10 / 95` to `100 / 40` percent). Only `transform` is animated, with `28s`, `34s` and `40s`, `will-change: transform`, and the page does not scroll. Subtitle, privacy line and footer links keep at least `4.5 : 1` to the brightest background pixel behind them at `0s`, `14s` and `28s` |
| Without JavaScript | Page in English (`lang="en"`), because the locale cannot be read without a script. All five views visible one below the other, navigation, input field and language switch omitted, note about the chat visible, career path and the section about backend and Qdrant readable under experience |
| Fonts | Only the two font files `Outfit-<hash>.woff2` and `GeistMono-<hash>.woff2` from the project's own build; `document.fonts` reports only Outfit and Geist Mono as loaded. Title, name in the gradient, subtitle, navigation and privacy sentence are drawn in Outfit; note pills and footer links in Geist Mono, and after an answer the further questions in Outfit with categories in Geist Mono (`CSS.getPlatformFontsForNode`). A test title with "Jägy Öüß" as the name in the gradient has the same topmost and bottommost ink row with gradient as in a single colour. With held-back font files, capsule, pills, title, name, subtitle, input field and footer keep their position and height when switching from the fallback font to Outfit. Without a local fallback font on the device, this last test is skipped |

`e2e/start-name.spec.ts` checks the builds with a fictional CV file of their own on all four target sizes:

| Case | Check |
| :--- | :--- |
| B, approved name | The delivered HTML names "Anna Muster" in the root element, in the title and in the document title, but neither the internal full name of the file nor "Max Beispiel". In the browser the title reads "Hallo, ich bin Anna Muster." with the name in the gradient and the rest in `--fg`, only the pill about approved sources, no question cards, spacing `20px` and `16px`. On the smartphone the name starts the second line; nowhere does it break. After switching to English "Hi, I am Anna Muster." and the English document title. With the script bundle held back, the title already names the person and keeps its text and box when React takes over |
| C, no approved name | The delivered HTML marks the neutral title and contains neither name. The title reads exactly "Frag mich, was du wissen möchtest." without `.spec` and `.name`, only one pill, document title without a name, nowhere "Max Beispiel"; in English "Ask me anything." |

### 4.1 Language selection

`tests/language.test.ts` checks the language rule as a unit, with the same cases for the application code (`initialLanguage`) and for the inline script in the built HTML, which runs in Happy DOM on the output of `renderStaticPage`: regions DE, AT and CH (also with another language subtag, in lower case and after a script), other regions (US, FR, GB, `419`), a locale without a region, an empty list with `navigator.language`, a missing and an empty locale, unknown and invalid values. A stored manual choice takes precedence; an invalid stored value, a missing choice and a blocked storage fall back to the locale. Storing writes only the key `its-me.language`. The script swaps in the German markup, sets `lang`, title and description, removes the template and contains no request and no closing script tag. `tests/app.test.tsx` and `tests/document.test.ts` check the switch in the component and after the takeover of the pre-rendered HTML: `aria-pressed`, language names with `lang`, live announcement, focus, texts of all views, chat states, demo answers and the open source in the new language, document language, title and description, no request and no cookie, only the one storage key, and a blocked storage.

`e2e/language.spec.ts` checks on all four target sizes:

| Journey | Check |
| :--- | :--- |
| First visit | Locale `de-DE`, `de-AT` and `de-CH` show German; `en-US`, `fr-FR`, `de` without a region, a missing locale (empty `navigator.languages`) and an unknown locale show English. Checked are `lang`, title, description, heading with the name, navigation, pills, subtitle, the absence of question cards, footer, the input label and the pressed button. Nothing is stored, no cookie |
| Switch and reload | The switch replaces all texts, `lang`, title and description without a reload (a marker in `window` survives) and without a request. Focus stays on the chosen button, the live region announces the language, `localStorage` holds only `its-me.language`, there are no cookies. After a reload the choice wins over the browser locale, in both directions and also from an English locale |
| Keyboard | Tab reaches the switch, the focus ring is `2px` in `--primary` with `2px` offset, Enter and Space switch, focus stays |
| Chat, areas, CV | A demo answer, its citation, further questions, the CV and the areas follow the switch; the asked question stays; address `/` and history length unchanged |
| Position | In the desktop project at `560`, `699`, `700`, `820`, `1024` and `1440px` in both languages: from `700px` in the header `24px` from the right edge, top edge `17px`, vertically centred on the capsule, which stays centred; below in the footer `12px` after the links. Never overlapping the navigation |
| Dimensions and states | `44px` (footer `32px`) high, border, radius, `72 %` surface with backdrop blur, buttons `36px` (footer `26px`) high and at least `44px` (`34px`) wide, Geist Mono `600` `13px` (`11.5px`) with `0.04em` tracking, active, inactive and hover colours |
| Open source panel | From `1024px` the switch stays above the chat to the left of the docked panel and switches its content |
| Text lengths | In both languages navigation items, pills, the name in the title, privacy sentence, footer links and language buttons on one line each, title and subtitle not clipped, the title breaking only before the name, footer in one row, all navigation items in view |
| `200 %` zoom | Half the CSS viewport of each target size: pills, title and subtitle stay inside the column, unclipped and reachable by scrolling in both languages, the name does not break apart; the switch is fully in view, overlaps neither the navigation nor the footer links and switches the language |
| First paint | With the script bundle held back, the static HTML and its inline script already show German for `de-AT` and English for `en-US`, with matching `lang` and title and without the template; React then takes over without a console error |

In every test, the following also applies:
- **Isolation:** Every request to an address other than the local build is aborted and makes the test fail.
- **No console errors:** Errors in the browser console, for example a mismatch when taking over the pre-rendered HTML, make the test fail.
- **No horizontal scrolling:** Neither the page nor the scroll area extends beyond the viewport width.

`bun run preview` (`scripts/serve-dist.mjs`) serves `dist/` at `127.0.0.1:4174`: `/` returns the start page, assets are served under their file name, all other paths return `404`. `e2e/serve-build-case.ts` serves its builds the same way with `scripts/serve-dist.mjs` at ports `4174` to `4179`; `bun run preview` and `bun run test:e2e` therefore cannot run at the same time.

### 4.2 Portrait between subtitle and input field

`tests/portrait.test.ts` checks the file requirements on file headers (PNG with alpha channel, grey with alpha or a transparent colour before the image data, WebP `VP8X` and `VP8L` with alpha flag, lossy WebP without transparency, 3:2 with at most `1 %` deviation, at least `1800 × 1200 px`, wrong type for the file name, truncated files), the address of the copy (`./portrait-<hash>.<type>`) and that the browser reads back only such an address, never one of another server. A real build in a copy of the repository shows that Git does not pick up `assets/`, that `bun run build` copies the PNG unchanged under a name with a hash and writes it into the HTML, that WebP comes first and replaces the earlier copy, that an image without transparency stops the build with its message, and that without a portrait neither a copy nor a trace remains in the HTML. `tests/app.test.tsx` and `tests/document.test.ts` check the block between subtitle and input field, the alternative text in both languages and its empty form for the sample name and the neutral title, the language switch, the disappearance after the first question with an otherwise identical chat view, the pre-rendering in both languages, the identical HTML without a portrait and the takeover by React without a mismatch. Stylesheet tests check block, image, mask, fade-in, reduced motion, the container query below `160px`, the rules without JavaScript and without container units, and that the start view becomes a flex column only with a portrait.

`e2e/portrait.spec.ts` checks on all four target sizes with the placeholder portrait from `e2e/portraitImage.ts` (coloured silhouette, 3:2, `1800 × 1200 px`, transparent, hands between `80 %` and `91 %` of the height, span `76 %` of the width with `12 %` margin):

| Journey | Check |
| :--- | :--- |
| Position and size | Between subtitle and input field, at least `24px` (smartphone `20px`) below the subtitle, `12px` (smartphone `8px`) above the field, centred in the column, 3:2, at most `380px` high and as high as the free height, column width and `380px` allow; on the smartphone `358 × 239 px`. Completely inside the scroll area, no scrolling caused by it. No border, background, shadow, radius or filter, `object-fit: contain`, the mask with `92 %` and the image loaded with `1800 × 1200 px` |
| Hands | In a screenshot of the image, the hand pixels end about `45px` above the field on desktop and about `30px` on the smartphone (`9 %` of the image height plus the gap on every size), start at `80 %` of the image height, span at most `80 %` of the image width (smartphone at most `286px`) and keep at least `10 %` margin on both sides |
| Loading | With the image held back until React has taken over, the image box and pills, title, subtitle, input field and dock stay exactly in place when it arrives. Without the image block the same positions apply |
| Interaction | `pointer-events: none` on block and image, a click on the image reaches the title block behind it and focuses nothing, the address stays, the field is on top at its centre. The tab order from the top of the page to the input field is the same with and without the image block, and the image is no tab stop. Typing works |
| First question | Title block and image disappear, the scroll area and the chat view are normal blocks again |
| Alternative text | "Porträt von Anna Muster mit offenen Händen" as an accessible image, "Portrait of Anna Muster with open hands" after switching to English. With the sample name (port `4178`) `alt=""` and no accessible image, with the same size |
| Motion | With reduced motion no animation and opacity `1`; otherwise `portrait-in` with `0.2s`, without `transform` |
| Little height | From the full height down to half of it in steps of `10px`: the image is shown exactly when the free height is at least `160px`, with the size from the free height. At `200 %` zoom and on the smartphone in landscape the image is omitted, the positions equal those without the image block, and the screenshot is pixel-identical to the same page without the block and to the build without a portrait |
| Without JavaScript | The image is hidden together with the input field; the note about the chat stays visible |
| Without a portrait | On the build with the approved name and no portrait (port `4175`): no attribute, block or image in the HTML, no request for a portrait, scroll area, column, view and title block are normal blocks, and the title block keeps its `32px` below the subtitle |

### 4.3 Profile and journey

`tests/profile.test.tsx` checks the sample profile (same entries, kinds and dates in both languages, no images, no external address), the profile for a file of your own (only its public profile, never the sample profile, no journey), the reader of the public profile (only known fields with valid values, at most three strengths and two work samples, source addresses only with `https`, unreadable JSON ignored), the view of approved content (target role, strengths with and without text and evidence, evidence as a question only with a chat approval and otherwise as text, work samples with details of role, contribution, result and source link with a new tab, a plain row without details, the question directly below the row without details, "Wie wurde dieses Projekt umgesetzt?" in the app filling the input field without sending), the order of the stations by start month with school, education and work for equal months, years and labels, the number words of the labels, all questions and alternative texts in both languages, the main profile with all fields and with missing ones (facts close up, no row and no line without facts, no block without strengths and work samples, at most three strengths and two work samples, heading "Profil" without a name), the portrait next to the name, the journey with images (cross-fade layers, "KI-Bild", alternative text only with an approved name, a failed image omitted silently, the block without an image showing only year and kind), the progress gradient up to the active dot, arrow keys with focus on the dots, swipes, the time-lapse with a shortened step time, its stop by every operation by hand and when leaving the view, reduced motion, a single station, the active station while scrolling side by side and stacked (reading line at `35 %`, below the block, last station at the end), the scrolling of a dot that is ignored for `1s` unless a wheel or a finger intervenes, the prepared questions in the app (input filled and focused, nothing sent, editable) and the stylesheet rules of section 12 in [DESIGN.md](../DESIGN.md).

`e2e/profile.spec.ts` checks on all four target sizes:

| Journey | Check |
| :--- | :--- |
| Layout | Main profile first (head, facts, strengths and work samples), the journey below it with line `1px`, `72px` above and `48px` padding; content at most `1040px` wide, text at least `24px` from the edge; no frames, surfaces, shadows or corners in the journey except the line and its segments; name `56px` / `62px` (smartphone `36px` / `42px`) with `-0.035em`; from `900px` profile width the block `440px` wide and `56px` from the stations, below that above them |
| Facts | Four facts with line, `36px` above and `18px` padding, in one row, on the smartphone in two |
| Sticky block | At the end of the scroll area the last station is active with its year, and the block stands `26px` below the top of the scroll area (narrow screens right at it) while the start of the journey lies above it. A dot scrolls its station below the block, which never covers the text of the active station |
| Keyboard | Tab reaches the dots with "Station 1 von 4: Abitur" and so on, arrow keys change the station, focus and `aria-current` follow, Tab then reaches "Frag mich dazu"; the address stays `/` |
| Time-lapse | "Zeitraffer" shows "Pause", starts at the first station and moves on after more than two and less than five seconds; scrolling by hand stops it and nothing moves on afterwards |
| Swipe | `touch-action: pan-y`; a horizontal swipe to the left and to the right changes the station |
| Reduced motion | "Zeitraffer" moves exactly one station on and does not play; the stylesheet switches off the cross-fade of images |
| Contrast | Every visible text of the inactive stations is drawn in `--mfg` with opacity `1` along its whole ancestry and reaches at least `4.5 : 1` against the brightest background pixel behind it |
| Chat | "Im Chat fragen" and "Frag mich dazu" open the chat with the question in the focused input field; after `1.5s` nothing is sent, the question can be edited and sent with Enter; address and history length unchanged |
| First HTML and language | The delivered HTML contains name, target role and journey in both languages; after switching to English heading, "Time-lapse" and the first station are English |
| File of your own | On the builds with an approved name and without one (ports `4175` and `4176`), whose files approve nothing for the profile: heading "Anna Muster" or "Profil", "Im Chat fragen", no pill, facts, strengths, work samples or journey, nowhere "Max Beispiel" |
| Approved profile | On the build with profile content (port `4179`): "Anna Muster", target role and location in the first view, the three approved facts, "Drei Stärken, belegt" and "Zwei Arbeitsproben" with the approved entries in the order of the file, no pill and no journey, closed details, no horizontal scrolling. Neither the view nor the delivered HTML with its public data contains the unapproved values, the internal full name, "Max Beispiel" or a record ID |
| Details and chat by keyboard | Tab reaches the row of the first work sample, Enter opens its details with "Meine Rolle", "Mein Beitrag", "Ergebnis" and the source link (new tab); Tab reaches the link and "Wie wurde dieses Projekt umgesetzt?", Enter opens the chat with "Wie wurde das Projekt „Umzug des Rechenzentrums“ umgesetzt?" in the focused input field; after `1.5s` nothing is sent, the question can be edited; address and history length unchanged |
| Chat approval | Evidence approved for the chat is a link, evidence without that approval plain text; a work sample without chat approval opens its details by tap or click without a question; tapping (touch) or clicking (desktop) the evidence opens the chat with its question without sending it |
| Without JavaScript | All four stations readable, block, dots and buttons hidden, the evidence as text, inactive stations in `--fg`. On the build with profile content the details of a work sample still open, only the question is hidden |

The sample profile has no images; the images of the journey are checked on the build of section 4.4.

### 4.4 AI images of the journey

`e2e/serve-build-case.ts` runs the real image tool for the build cases `timeline` and `timeline-preview`: a fictional CV file with four stations approved for the profile (school, studies, apprenticeship, work), the fictional placeholder portrait from `e2e/portraitImage.ts` as reference photo, a plan, the consent to exactly that run with the local placeholder service, and the decisions of `TIMELINE_DECISIONS`: approved for school and work, discarded for the apprenticeship, a draft for studies. It builds with `TIMELINE_DIR` and serves the site, or for `timeline-preview` the preview page.

| Journey | Check |
| :--- | :--- |
| Only approved images | The delivered HTML names exactly two `journey-<hash>.png` and none of the record IDs of the stations; only these two images are requested |
| Image at its station | At the first station (school) the image is loaded in 3:2 with `1800 × 1200 px`, with "KI-Bild" and the alternative text "Porträt von Anna Muster in der Station Abitur"; after moving on with the arrow key on a dot, studies and the apprenticeship show year and kind without frame, image or label, and work shows the second image with "KI-Bild" and its alternative text |
| Text without image | Every station shows its title, place and complete short text, with and without image; no horizontal scrolling |
| Preview | Only in the desktop project, because the frames have fixed widths: four stations, the apprenticeship "Noch keine Variante", three variants with status and check result. For every variant in the frames of `390` and `1440 px`: image loaded with `1800 × 1200 px`, "KI-Bild", `180 × 120 px` or `440 × 293.3 px` inside the frame; in a screenshot of the image the figure starts at `8 %` of the height or lower, touches neither side, both hands (skin colour below `60 %` of the height) are visible in the left and right half above the fade at `90 %`, and the corners show the page background through the transparent image |


## 5. Integration and missing tests

### 5.1 Integration with Qdrant

`server/qdrant.integration.test.ts` checks the backend with an empty Qdrant instance. The backend connects via its own configuration (`QDRANT_URL`, `QDRANT_API_KEY`). Because Qdrant has no published port, the test runs in the backend container in the internal network ([Configuration.md](./Configuration.md), section 10.5) and in CI in the job `integration` with a fresh instance as a service container.

| Case | Expectation | Needs a running service |
| :--- | :--- | :--- |
| Reachability | `checkQdrant` reports `ok`, the version and `0` collections | yes |
| Create nothing | Three checks in a row; the number of collections stays `0` | yes |
| Backend start | `startBackend` ends with `0` and reports "ist erreichbar, 0 Collections" | yes |
| Wrong key | Qdrant answers with `401`; the backend reports `nicht-autorisiert` with the hint to `QDRANT_API_KEY` | yes |
| Outage | At an address without a service, the start ends with `1` and the message `nicht-erreichbar` with address and cause, without the key | no |

Without `QDRANT_URL`, for example in `bun run coverage` on the host, `bun test` visibly skips the four cases with a running service ("4 skip"). The outage case always runs. The outage of a running service is additionally shown by `docker compose stop qdrant` followed by `docker compose run --rm --no-deps backend` (exit code `1`). Without Docker, `tests/infrastructure.test.ts` checks that `compose.yaml` and the CI job publish no port, that only the backend is attached to the Qdrant network, that Git and `.vercelignore` exclude local data and that no CI job uploads artefacts. It also compares the jobs of the workflow with [Configuration.md](./Configuration.md), section 7.

### 5.2 CV data import

The import reads the file from `CV_FILE` or the template `server/examples/cv.example.jsonl` ([CVData.md](./CVData.md)). All tests use fictional files in temporary directories outside the working tree and set the environment themselves; a file of your own on the machine or from `CV_DIR` is never used. Values marked "GEHEIM" (secret) stand for content that must not appear in any message or output.

`server/cv.integration.test.ts` starts the real entry point `bun server/main.ts` as a separate process against a simulated Qdrant on `127.0.0.1` and therefore runs the same locally and in the CI job `integration`, without a running service:

| Case | Expectation |
| :--- | :--- |
| No file of your own | Exit code `0`, template "weil CV_FILE nicht gesetzt ist", sample name "Max Beispiel" |
| File missing | Exit code `0`, fallback to the template "weil die Datei aus CV_FILE fehlt", no path in the output |
| Valid file of your own | Exit code `0`, number of records per type, approved display name. No other value and no path in the output |
| Approved name changed locally | After the next start the changed name appears, the old one no longer |
| Missing approval or missing display name | Neutral title with reason; neither the local name nor the sample name appears |
| Invalid JSONL | Exit code `3`, errors with line and field without content, no message about the title, so neither partial data nor fallback, no request to Qdrant |

In addition, the unit tests check every rule of the format individually (`server/cv.test.ts`: types, required fields, IDs, months, years, single-line display name with at most 80 characters, the fields for the profile with their approvals per field and per record independent of the chat, source addresses with `https` only and without access data, approvals, unknown fields, UTF-8, duplicate IDs, cross-references of skills, strengths, work samples and evidence with duplicates in the new lists, files without the new fields, at most 20 errors), the public profile (`server/profilePage.test.ts`: full profile, no approval, every field on its own, unapproved entries moving up, order of the lists, the template with and without approvals, the build message without values), loading with unreadable paths, size limit and a missing template (`server/cvFile.test.ts`), the public value in its three cases and its loading for the build, including an invalid file without values in the message and the default reading of `CV_FILE` from the process (`server/startPage.test.ts`), and the messages at start (`server/start.test.ts`).

`tests/cvData.test.ts` checks the protection from Git and the build: in a copy of all files Git would add, there is a fictional file of your own under `data/cv.jsonl` and a second one outside, which `CV_FILE` points to. `git add --all` adds the template as the only JSONL file. `bun run build` with `CV_FILE` creates a `dist/` without JSONL files, without the longer texts of the template and without any value of the fictional files except the approved display name: with an approved name `dist/index.html` names it in the title and document title without the pill "Beispieldaten" and without "Max Beispiel"; with a file without approval the title is neutral and names neither name, and the public profile is empty. A third file approves target role, short profile, one strength and one work sample and leaves others approved only for the chat: exactly the approved values reach `dist/index.html`, no unapproved value, source address or record ID reaches any file of `dist/`. The test also checks that the template is fictional, does not approve the sample name, that the site names it only as an example and that [CVData.md](./CVData.md) names every field. `tests/infrastructure.test.ts` enforces that no CI job uploads artefacts and that `CV_FILE` is not set in CI.

### 5.3 RAG import

The import reads only fictional files in temporary directories outside the working tree. Values marked "GEHEIM" (secret), the file names and the record IDs stand for source data: they may reach Qdrant and the requests to the local model, but never the output of a command.

`server/ragImport.test.ts` runs the commands end to end against the simulated Qdrant and the simulated embedding model from `server/ragFakes.test.ts` (in-memory collections, deterministic word vectors):

| Case | Expectation |
| :--- | :--- |
| Call and configuration | Unknown commands and missing arguments show the help with exit code `2`; an incomplete configuration names the variable before a source is read |
| Initialisation | `init` creates a missing directory empty with mode `700`, keeps an existing directory and its files unchanged (same modification time), uses `~/.local/share/its-me/data` without `RAG_DATA_DIR`, refuses a directory inside the working tree and a file at its place, and reports unreadable and non-creatable directories with the error code (not as root) |
| Fresh installation | Empty data directory: empty plan, no collection, no write request, the model receives only the fixed check text |
| Preview | New entries with point ID, type, source ID and line; other, hidden files counted as skipped; only `GET` and scroll requests; output without file name, record ID or text |
| Approved apply | Exactly the previewed entries with text and source reference; neither the unapproved skill nor the full name reach the model or Qdrant |
| Repetition and update | Repetition: everything unchanged, apply writes nothing; a changed answer: one update, no duplicate |
| Withdrawn approval | Removed only after the plan is applied |
| Changed input | A changed source or option after the preview: exit code `4`, nothing written |
| Missing source | Entries kept and listed by source; removed only with `--remove-missing` in preview and apply; the option is part of the plan ID |
| Foreign entries and long lists | Entries without a known source are kept, more than 50 changes per kind are shortened, another model marks every entry as updated |
| Invalid JSONL | Exit code `3`, source ID, line and field without content, no request to Qdrant or the model, also with `--remove-missing`; more than 20 errors shortened |
| Outages | Model down at preview or apply, or failing during embedding, or returning another vector size: exit code `1`, nothing written. Qdrant down or rejecting the key: exit code `1`, without the key. A collection with another vector size: exit code `2`. Creating, writing or removing failing: exit code `1`, with the note about a possible partial state |
| Test question | The expected FAQ entry first, only similarity, point ID, type and source ID; empty index, overlong question, model down and failing search reported |
| Entry point | `server/rag.ts` reads command and configuration from the process and sets the exit code |

The unit tests check the configuration including the rule for local model addresses and the data directory (`server/ragConfig.test.ts`), the model client with batches, order, invalid answers and timeouts (`server/embedding.test.ts`), the collection access with paging, batches and broken answers (`server/ragIndex.test.ts`), texts, IDs and content hash of the entries (`server/ragEntries.test.ts`), reading the data directory (`server/ragSources.test.ts`) and the plan with its ID and description (`server/ragPlan.test.ts`). `server/cv.test.ts` checks `publish.chat` in every type and that the template approves nothing for the chat and nothing for the profile.

`server/rag.integration.test.ts` starts the real entry point `bun server/rag.ts` as a separate process against a real Qdrant with its own test collection, which it removes afterwards. It runs the whole sequence: `init` on a fresh directory, empty preview, a placed file starts nothing, preview without writing and without source data, approved apply with text and source reference in Qdrant, repetition, update, withdrawn approval and a test question that finds the expected FAQ entry first. A second case checks invalid JSONL and an outage of the model and of Qdrant without changes to the index. With `EMBEDDING_URL` (container `rag-import`) the real local model computes the vectors; without it, as in CI, the simulated model does. Without `QDRANT_URL` both cases are skipped.

`tests/ragImport.test.ts` checks that the OpenCode skill lies in `.opencode/skills/rag-import/SKILL.md` with name and description, names exactly the two documented commands, forbids reading source data and requires a separate approval, and that Git versions it. It runs `scripts/download-embedding-model.mjs` with fictional files from `127.0.0.1`: download with size and hash check, no new download for matching files, a deviating download discarded, a deviating present file kept unchanged, missing files and a missing target reported. `tests/infrastructure.test.ts` checks the services, networks, volumes and profiles of the import in `compose.yaml`.

### 5.4 Image tool of the journey

All tests use fictional CV files and fictional reference photos in temporary folders outside the working tree. Values marked "GEHEIM" (secret), the file names of the reference photos and the titles of the stations must never appear in an output.

`server/timelineCommands.test.ts` runs the commands end to end, with the local placeholder and with a simulated image service on `127.0.0.1`:

| Case | Expectation |
| :--- | :--- |
| Call | Unknown commands and invalid arguments show the help with exit code `2` |
| Folder | `init` creates the folder with `references` and `variants` with mode `700`, keeps existing files, uses the default below the home directory without `TIMELINE_DIR`, refuses a folder inside the working tree and reports a folder that cannot be created |
| Plan | Service, reference photos as `r-<hash>`, stations with pose and the run ID; nothing created, no manifest; the same input gives the same ID, options change it and appear in the command to run it; an external service is named with the note on the transfer and without the key |
| Reference photos | Missing folder, no photo, more than four, larger than 20 MiB, not an image and an unreadable folder are reported without file names. The size rule is checked at its boundary with a limit of the size of a small photo (`readReferences`), because a file above 20 MiB cannot be written where the file size or the disk quota of the test environment is limited; a separate check pins the limit of the commands at 20 MiB |
| Errors of the input | Unknown station, data without a kind, an invalid service, invalid CV data and a broken manifest |
| Consent | Another run ID or other options than in the plan: exit code `4`, nothing created, no request to the external service. With the placeholder one checked variant per station with pose, model, prompt, settings, origin and checksum in the manifest and the consent of the run; the same ID a second time: exit code `4` |
| External service | With the consent, reference photo, key and prompt reach the service; an unfit image is recorded with its findings; an outage keeps the variants created so far and the run in the manifest (exit code `1`) |
| List, approval, discard | `list` without titles or texts, with approvals, findings and variants without a station; `approve` makes one variant the image of its station and turns an earlier one back into a draft, and refuses unknown, discarded, missing, changed and unfit variants; `discard` deletes one variant or all of a station including an approval |
| Entry point | `server/timeline.ts` reads command and configuration from the process and sets the exit code |

The unit tests check PNG reading and writing with every row filter and damaged files (`server/png.test.ts`), every rule of the image checks on small fictional images and format and size on full-size images (`server/timelineImage.test.ts`), poses, prompts and every pose and variant of the placeholder against the checks (`server/timelinePrompt.test.ts`), the configuration (`server/timelineConfig.test.ts`), the manifest (`server/timelineManifest.test.ts`), the client of the external service with consent, without consent (no request), rejection, errors, invalid, streamed and oversized answers, outage and timeout (`server/timelineService.test.ts`), and the approved images for the build and the data of the preview (`server/timelineBuild.test.ts`). `server/startPage.test.ts` checks that the build gets the approved images under the neutral station IDs and stops on a changed one, and `server/profilePage.test.ts` the stations of the journey.

`tests/timeline.test.ts` checks the OpenCode skill (name, description, exactly the documented commands, no look at personal data or keys, consent per run and approval per variant, versioned by Git) and runs the real entry points as separate processes: plan, consent and run for four fictional stations with a fictional reference photo, approvals and a discard, the preview script and the build into a temporary directory. The build contains exactly the approved images, byte-identical and each at its station in the public data; neither the photo, nor drafts, prompts, IDs or checksums from the manifest, nor record IDs reach it; outputs name no title or file name; `git status` of the working tree is unchanged; and without consent no request reaches an external service. `tests/timelinePreview.test.tsx` checks the preview page: stations, variants, status, findings, model and prompt, the two frames per variant with the real structure of containers, image and "KI-Bild", no frame without a file, and no address of another server.

### 5.5 Release tool

All tests use fictional data stores and hosting directories in temporary folders outside the working tree. Values marked "INTERN" (unapproved CV fields, private originals, names of reference photos) must never appear in an output or a release.

`server/siteCommands.test.ts` runs the commands end to end with a fake build that records what it saw of the data copy:

| Case | Expectation |
| :--- | :--- |
| Call and configuration | Unknown commands and invalid arguments show the help with exit code `2`; a data store inside the working tree and a missing `SITE_DIR` for `deploy`, `rollback` and `releases` are reported; an unexpected error is reported with its error code only, the lock is released and nothing is switched |
| `init` | Creates `published/` and `private/` with mode `700`, protects an existing data store and keeps its files, uses the default below the home directory without `SITE_DATA_DIR` |
| `check` | Data revision, title case, profile, portrait and images without unapproved values; `--expect` with the right revision passes, another one ends with exit code `4`; a missing CV file ends with exit code `3` |
| `publish-timeline` | Only approved images of stations on the journey, with a manifest of only these variants and their runs, mode `600`; drafts and images of hidden or unknown stations stay out and are counted; the working folder stays unchanged; the published folder is replaced as a whole and removed when nothing is approved; a working folder inside the repository or the published area, a missing or invalid CV file, an invalid manifest and a changed image are refused |
| `preview` | Builds into a new folder with exactly the data copy (CV file, images, portrait folder) and prints the revision for `deploy --expect`; targets inside the repository, the data store, around it or inside the hosting directory, an existing target, a failing build and a build with a CV file leave no preview |
| `deploy` | Two deployments with different commits and the same data, a repetition without a new build, a data change with the same commit as a release of its own, `previous` after every switch, `deployment-commit.txt` and `deployment-release.txt`, modes `755` and `644`; the data store keeps its checksums and modes throughout. A failing build, a build with a manifest, missing or invalid data, a PDF in `published/`, another revision than `--expect`, an incomplete existing release, a `current` that is no link and a lock of a running process keep the active release and create none |
| `rollback`, `releases` | Back to `previous` and forth again without a build, to a named release from before the binding, nothing without `previous`, with an unknown target or with broken links; the list marks the active, the previous and incomplete releases and reports broken links with exit code `1` |
| `backup`, `restore` | The whole data store with counts and revision, restored into a new folder with the same contents and revision, usable as data store; existing targets, targets inside the data store or the backup and a damaged backup are refused |
| Entry point | `server/site.ts` reads command and configuration from the process and sets the exit code |

The unit tests check the configuration (`server/siteConfig.test.ts`), the published area with every kind of foreign entry, the data revision and every case of missing, invalid and inconsistent data (`server/siteData.test.ts`), release IDs, the build command with quoting, a real build process in a fictional working tree that receives only the paths of the copy and no keys, the check of the build output, the modes, completeness, the links and the lock with running, finished and unknown holders (`server/siteRelease.test.ts`), and backup, verification and restore with changed, shortened, added and missing files (`server/siteBackup.test.ts`). Shared fictional data and helpers are in `server/siteFixtures.test.ts`.

`tests/site.test.ts` runs the real entry points as separate processes, the way a host does: two code states committed in a copy of the repository and extracted with `git archive`, a fictional data store with a CV file, a main portrait, a private PDF and images of the journey from the real image tool with its local placeholder, published with `publish-timeline`. It checks `check` and `preview`, the first deployment with `--expect`, a second deployment with new code, a data change with the same commit as a new release with the changed name, a failing build (a portrait without transparency, which only the build checks) without a switch, a rollback, the list, and a backup restored into a separate folder with equal checksums and the same data revision. Every release contains only the allowed files, no unapproved value and not the reference photo, and the data store keeps its checksums through every deployment, the failed build and the rollback.

### 5.6 Missing tests

Acceptance requires these tests, but they can only be written together with the corresponding feature:

| Missing test | Reason |
| :--- | :--- |
| Integration tests for search and answers in the public chat | The chat is not connected to Qdrant yet and there is no answer model. The import and its test question are tested (section 5.3) |
| Run against a real external image service | The image service is not chosen yet, and every run with real reference photos needs the explicit consent of the person; there is neither consent nor a key for tests. The client is tested against a simulated service with the same endpoint (section 5.4) |

Further integration tests belong with the backend under `server/`, run in the separate backend measurement (section 2) and in the CI job `integration` with fictional data only.

## 6. Measurement limits

- **Two measurement methods:** Bun measures lines and functions via JavaScriptCore. Istanbul counts statements, branches, functions and lines on the source file. The values for lines and functions can therefore differ in number; both methods require 100 %.
- **What counts as a branch:** Istanbul counts `if`/`else`, ternary expressions, `&&`, `||`, `??`, `switch` and default parameter values. Optional chaining (`?.`) does not count as a branch. Pure type declarations (`interface`, `type`) do not count as statements.
- **Only unit and component tests count:** The browser E2E tests do not contribute to coverage. They check journeys, not lines.
- **Happy DOM computes no layout:** Dimensions, container queries, bottom sheet, motion and focus rings are checked only by the browser E2E tests.
- **One browser:** The browser E2E tests run in Chromium, not in Firefox or WebKit.
- **AI images of the journey:** The tests use the local placeholder service and a simulated external service. Whether a real image service keeps identity, pose and the requirements with real reference photos is judged by the person in the preview ([Acceptance.md](./Acceptance.md), section 14); the tool checks what can be measured on the pixels. The browser test of the preview runs only in the desktop project, because its frames have fixed widths of `390` and `1440 px` in every window.
- **Portrait:** The browser tests use a fictional placeholder silhouette with known geometry. Whether a real photo meets the requirements for pose, hands and head room is checked only manually ([Acceptance.md](./Acceptance.md), section 11); the build checks type, transparency, format and size.
- **Zoom:** `200 %` zoom is emulated by halving the CSS viewport, which is what zoom does to the layout. Browser zoom of text only and real screen readers are not automated; [Acceptance.md](./Acceptance.md), section 10, covers them manually.
- **Stylesheet:** `src/styles.css` has no coverage in the strict sense. Stylesheet tests in `tests/` check rules and tokens, the browser E2E tests check computed values.
- **Backend:** The backend measurement runs on the host without Qdrant. The integration test cases with a running service are skipped there and do not count towards coverage. The unit tests against a simulated Qdrant, a simulated embedding model and a simulated image service reach the 100 %. Whether the backend works with a real Qdrant is shown only by the integration (sections 5.1 and 5.3).
- **Embedding model:** CI uses a simulated model with word vectors; the real model `BAAI/bge-m3` runs only in the integration in the container `rag-import` ([Configuration.md](./Configuration.md), section 11.8). Whether a test question finds the expected entry depends on the model; the integration checks it with fictional data.
- **Release tool:** The tests use temporary hosting directories and check the delivered release as files. The web server configuration of a host, the HTTPS check of the delivered page after a switch and the private preview for the person are part of the deployment and the manual acceptance ([Acceptance.md](./Acceptance.md), section 15). The tests that need an unreadable folder or file are skipped when they run as `root`, because `root` reads everything.
- **OpenCode:** The tests check the skill file and the commands it names. Whether OpenCode loads the skill is shown by `opencode debug skill`; the dialogue with a real model belongs to the manual acceptance ([Acceptance.md](./Acceptance.md), section 12).

## 7. Maintaining tests

With every functional change and every bug fix:
1. Update the tests in the same commit. New or changed journeys get unit, component and, if visible, browser E2E tests. A bug fix gets a test that fails without the fix.
2. Fix the root cause. Tests, thresholds and exceptions are not weakened to pass a check.
3. Run the complete relevant checks again on the final state: `bun ci`, `bun run lint`, `bun run check`, `bun run test:frontend`, `bun run coverage`, `bun run build`, for interface changes `bun run test:e2e`, for backend or infrastructure changes the integration (`docker compose run --rm backend bun test ./server`), and for changes to the RAG import the integration with the local model (`docker compose run --rm --entrypoint bun rag-import test ./server`).
4. Keep tests independent of the limits of the machine. No test writes a file much larger than the `1 MiB` of a CV file; a size rule above that is checked at its boundary with a smaller limit passed in, so the suites also pass where the file size or the disk quota is limited (`ulimit -f`).
