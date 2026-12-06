# Configuration and operation

Documentation of the technical configuration of **Its me** (state: static prototype with prepared Qdrant infrastructure and CV data import in the backend, section 10, a manually started RAG import of approved entries with a local embedding model, section 11, an image tool that creates AI images for the stations of the journey, which the person approves one by one, section 12, a release tool that builds production releases from a separate data store and binds them to code and data, section 13, and a chat API that lets a local answer model decide whether a message needs evidence, replies directly to greetings and answers questions and follow-ups from the approved entries with source cards, section 14).

## 1. Package manager and scripts (`package.json`)

The project uses **Bun `1.4.5`** (`packageManager: "bun@1.4.5"`) as package manager, development server, test runner and bundler, as well as **React `19.3.1`** and **TypeScript `6.0.3`**. The tests add **Happy DOM** (`@happy-dom/global-registrator` `21.0.4`), **Istanbul** (`istanbul-lib-instrument` `6.0.3`, `istanbul-lib-coverage` `3.2.2`, `istanbul-lib-report` `3.0.1`, `istanbul-reports` `3.2.0`) for statements and branches, and **Playwright** (`@playwright/test` `1.65.2`) for the browser E2E tests. All versions are pinned exactly. Test levels, actual values and measurement limits are in [Tests.md](./Tests.md).

The README shows the banner `docs/banner.png` and the local badges under `docs/badges/` for Bun, React, TypeScript and Qdrant. The badges name the technology without a version and draw their text at its natural width, without `textLength`. The quick start of the README names the Bun version, which `tests/template.test.ts` compares with `packageManager`, so a Bun update also updates the README.

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `dev` | `bun ./index.html --port=4173 --host=127.0.0.1` | Starts the local development server at `http://127.0.0.1:4173` |
| `lint` | `bun --bun eslint src server tests scripts e2e playwright.config.ts` | Checks application, backend, test, script and E2E code with the recommended TypeScript ESLint configuration |
| `check` | `tsc --noEmit` | Runs the strict TypeScript type check without emitting files |
| `test:frontend` | `bun test ./tests` | Tests the entry point, the pre-rendered HTML in both languages and its takeover by React, the language rule, the stored language choice and the inline script for the first paint (`tests/language.test.ts`), the language switch, chat interface, navigation, experience section, demo states, sample data in both languages, independence from the backend, fonts, preload hints, typography and stylesheet rules in Happy DOM, name and neutrality of the template including the README with its banner, badges and links (`tests/template.test.ts`), the CV data template and its protection from Git and the build (`tests/cvData.test.ts`), the portrait with its file requirements, its protection from Git and a real build with and without it (`tests/portrait.test.ts`), the OpenCode project skill and the model download of the RAG import (`tests/ragImport.test.ts`), the OpenCode project skill of the image tool with a real run of the tool, its preview and the build with fictional stations (`tests/timeline.test.ts`), the preview page of the image tool (`tests/timelinePreview.test.tsx`), the release tool with the real build, two deployments, a data change with the same commit, a failing build, a rollback and a restored backup (`tests/site.test.ts`), and the coverage measurement on sample projects. The path starts with `./` so that Bun reads it as a directory. Without `./`, Bun treats `tests` as a name filter and also runs test files from nested working directories whose path contains `tests`, for example from a second Git worktree inside the repository |
| `coverage` | `bun run test:frontend --coverage && bun scripts/check-coverage.mjs && bun scripts/measure-coverage.mjs` | First creates an LCOV report with Bun and checks that all executable files under `src/` are included and reach full line and function coverage. Then `scripts/measure-coverage.mjs` measures frontend (`src/`) and backend (`server/`) separately on the same commit with statements, branches, functions and lines, including untested files, writes the combined Istanbul report to `coverage/lcov.info` and fails below the thresholds (section 9) |
| `build` | `bun build ./index.html --outdir=dist --minify --define 'process.env.NODE_ENV="production"' && bun scripts/prerender.mjs` | Creates the minified static build in `dist/`, pre-renders the start page with the name for its title from the backend, if present the portrait from `assets/` and, with `TIMELINE_DIR`, the approved AI images of the journey into `dist/index.html` (section 2) and points the stylesheet at the preloaded font files (section 5). `CV_FILE` in the environment names your own CV file for the name ([CVData.md](./CVData.md), section 4); without it the title shows the marked sample name |
| `preview` | `bun scripts/serve-dist.mjs` | Serves the build from `dist/` at `http://127.0.0.1:4174`. Only `/` returns a page, assets are served under their file name, other paths return `404`. Optional arguments name another build directory and port |
| `test:e2e` | `playwright test` | Rebuilds nine builds in temporary directories (the default state of the template, three with fictional CV files, two with a fictional placeholder portrait, one with AI images of the image tool and its preview page, one for the chat API), serves them like `preview` (the chat build through the real chat API with simulated services) and checks the most important user journeys, the start page title in its three cases, the portrait, the profile with its journey and images, the chat with the chat API and the language selection in Chromium on four target sizes (`playwright.config.ts`, tests under `e2e/`, section 9) |

Dependencies are installed reproducibly from `bun.lock`:

```sh
bun ci
```

The backend tests run with `bun run test:backend` (`bun test ./server`) and in the separate backend measurement of `bun run coverage`. There is deliberately no script for Qdrant, Docker, the RAG import, the image tool, the release tool or the chat API in `package.json` so that the build and the site stay independent of them. Starting and checking the service is described in section 10, the RAG import in section 11, the image tool (`bun server/timeline.ts`, `bun scripts/timeline-preview.mjs`) in section 12, the release tool (`bun server/site.ts`) in section 13, the chat API (`bun server/chat.ts`) in section 14.

## 2. Static HTML and single-page application

The website is a single-page application with the single page URL `/`. Chat, profile, projects, experience and contact are views of the same page.

- **Bundling:** `bun build ./index.html` bundles `src/main.tsx` and `src/styles.css` with hashed file names and writes `dist/index.html` with an empty mount point `<div id="root"></div>`.
- **Name in the title and profile:** Before rendering, `scripts/prerender.mjs` asks the backend module `server/startPage.ts` for the name of the person and the public profile (`loadStartPage`). It reads `CV_FILE` from the server configuration of the build process and returns the approved display name, the fictional sample name without a file of your own, or the neutral title ([CVData.md](./CVData.md), section 4), and from a file of your own only the content approved for the "Profil" view (`publicProfile` in `server/profilePage.ts`, [CVData.md](./CVData.md), section 9); without a file of your own there is no profile and the site shows its sample profile. Only these values reach the HTML; the CV file stays on the build machine and the browser bundle contains no server code. An invalid file of your own stops the build with the error list of the backend. The script prints the case as `Vorrendern: Titel der Startseite: …` and the approved profile fields with the number of strengths and work samples, without values, as `Vorrendern: Profil: …`. An optional argument names another build directory than `dist/`.
- **Portrait:** Next, the script looks for `portrait.webp` and then `portrait.png` in `assets/` (`PORTRAIT_FILES` in `src/portrait.ts`; an optional second argument names another directory, which the browser E2E tests use). `checkPortrait` reads only the file header and checks type, transparency (alpha channel), the format 3:2 with at most `1 %` deviation and at least `1800 × 1200 px` ([DESIGN.md](../DESIGN.md), section 4, portrait). The script copies the file unchanged to `dist/portrait-<hash>.<type>` with the first eight hex digits of its SHA-256 hash, so a new image gets a new address. Copies from earlier builds are removed first, so an image taken out of `assets/` also disappears from `dist/`. It prints `Vorrendern: Bild der Startseite: …` with file, size and copy, or that there is none; it names the folder only when it is the default `assets/`, so a temporary copy such as that of the release tool never appears with its path. A file that does not meet the requirements stops the build with a German message. Without a file, the HTML stays exactly as without this feature. `assets/` is ignored by Git (section 6) but not by `.vercelignore`, because the portrait is part of the delivered page. The production build of the release tool passes the checked copy of its data store as this directory instead, so a host builds the portrait approved in `published/` (section 13.4).
- **Images of the journey:** With a CV file of your own and `TIMELINE_DIR` in the build environment, `loadStartPage` also returns the AI images of the image tool approved for the stations of the journey (`approvedJourneyImages` in `server/timelineBuild.ts`, section 12). Each approved file must still match its checksum in the manifest and pass the image checks; otherwise the build stops with a German message. The script copies each image unchanged to `dist/journey-<hash>.png` with the first eight hex digits of its SHA-256 hash and sets its address at the station it was approved for (`journeyImageAddress` in `src/profile.ts`); copies from earlier builds are removed first. It prints `Vorrendern: Bilder der Reise: …` with the number and the file names of the copies, or `keine`. Drafts, discarded variants, reference photos, the preview and the manifest never reach `dist/`. Without `TIMELINE_DIR`, and always without a CV file of your own, the build reads no image folder.
- **Pre-rendering:** `scripts/prerender.mjs` calls `renderStaticPage` from `src/staticPage.tsx` with the name, the address of the portrait copy (or `null`) and the public profile (or `null`). The function renders the app with `renderToString` from `react-dom/server` once per language. The English markup goes into the mount point of `dist/index.html`, the German markup into an inert `<template data-language="de">` directly after it, followed by the inline script from `languageBootScript` (`src/language.ts`). The document head gets `lang="en"`, title and description of the default language from `src/texts.ts`, both with the name. The root element carries the name in `data-start-name` and `data-display-name`, with a portrait its address in `data-portrait`, with `CHAT_MODE=api` the chat mode in `data-chat`, and with a file of your own the public profile as JSON in `data-profile`, after it has passed the same reader as in the browser (`parsePublicProfile` in `src/profile.ts`); the image block and the approved profile are then part of the markup in both languages. Profile, projects, experience and contact are therefore text in the delivered HTML, in both languages, and the title already names the person before any script runs. The server part of React does not end up in the browser bundle. `dist/index.html` is about 41 KB instead of 14 KB.
- **Language for the first paint:** The inline script runs while the page is parsed, before the first paint and before the script bundle. It reads the stored manual choice from `localStorage` (key `its-me.language`) and otherwise the region of the most preferred browser locale (DE, AT and CH German, everything else English, [DESIGN.md](../DESIGN.md), section 10.1). For German it replaces the content of the mount point with the German template. It then sets `lang`, title and description and removes the template. It sends nothing and sets no cookie. If a Content Security Policy is introduced later, it needs to allow this inline script, for example by its hash.
- **Checks in the build:** The script fails if `dist/` contains another HTML document besides `index.html`, and `renderStaticPage` fails if the document does not have exactly one empty mount point.
- **Fonts in the stylesheet:** Afterwards the script replaces the embedded fonts in the stylesheet with references to the font files in the build (section 5).
- **Takeover in the browser:** `src/main.tsx` takes over existing markup with `hydrateRoot` and makes the page interactive. It takes the language from `<html lang>`, which the inline script has set together with the markup, and the name and the portrait from the attributes of the root element (`readStartName` in `src/startName.ts`, `readPortrait` in `src/portrait.ts`, which accepts only an address of the form `./portrait-<hash>.<type>`), so React hydrates exactly the markup of that language, name and portrait without a mismatch. If the mount point is empty, as with the development server (`bun run dev`), it applies the same language rule itself (`initialLanguage`), shows the marked sample name and no portrait, because the development server reads neither server configuration nor local files, and renders with `createRoot`. Anything that depends on the browser follows only after the takeover, for example the forced demo state from `?zustand=` in the footer. Until then the input field is disabled so that the form is not submitted without a script.
- **Navigation:** The navigation only switches React state. It changes neither the path nor the fragment and creates no entries in the browser history. The stylesheet hides views that are not selected with `.view.off`.
- **Language switch:** Switching the language also only changes React state; `App` then sets `lang`, title and description of the document. The manual choice is written to `localStorage` under `its-me.language`, the only value the site stores in the browser. A test in `tests/chat.test.ts` allows `localStorage` only in `src/language.ts` and rules out cookies, session storage and other browser storage in the application code.
- **Without JavaScript:** The rule `@media (scripting: none)` in `src/styles.css` shows all views stacked on a normally scrolling page, in English. Navigation, further questions, input field, "Im Chat fragen", the skill selection and the language switch are omitted because they need JavaScript. Design see [DESIGN.md](../DESIGN.md), section 9.
- **Chat mode:** `CHAT_MODE` in the build environment decides where the chat gets its answers (`readChatMode` in `server/startPage.ts`). Without a value (`demo`) it answers from the fictional demo answers in the browser and sends nothing, as in the template, on the development server and in the protected preview. With `api` the root element carries `data-chat="api"`, the chat sends every question with the last exchanges of the same tab to the chat API of the same site (`POST /api/chat`, section 14) and shows its answers with their source cards or a short general answer without cards. Greetings, corrections and requests that require unavailable tools can get a fixed reply; the demo states from `?zustand=` and the demo questions are then omitted, and the input field, the privacy note and the states speak of approved sources instead of the demo. Another value stops the build. The script prints the mode as `Vorrendern: Chat: …`. The release tool always builds with `api` (section 13.4).
- **Independent of the backend service:** The build and the site need neither a running backend nor a Qdrant service nor the embedding model. Qdrant as an internal service, a connection check, the CV data import, the manually started RAG import and the chat API in the backend under `server/` run separately (sections 10, 11 and 14). Of these, the build uses only the import, to read the name for the start page title and the content approved for the profile; in the demo mode the chat answers from demo data in the browser. `bun build` bundles only what `index.html` includes; code under `server/`, the CV data template, the file from `CV_FILE` and local data do not reach `dist/`, except the approved display name and the approved profile content in `dist/index.html`. `tests/cvData.test.ts` builds a copy of the repository with fictional files of your own and searches `dist/`. A test in `tests/chat.test.ts` ensures that the code under `src/` and `scripts/` reads no environment variables, so the only server configuration the build reads is `CV_FILE` and `TIMELINE_DIR`, through `server/startPage.ts`. The same test ensures that `package.json` contains neither a Qdrant package nor a script for Qdrant or Docker. Another test allows exactly one network request in the application code: the question to the relative address `/api/chat` in `src/chatApi.ts`.

## 3. Indexing and public page URL

- **Test preview:** `index.html` sets `<meta name="robots" content="noindex, nofollow">`. This stays until the person responsible for the site approves indexing. A test checks the tag.
- **Page title and description:** Both exist per language in `src/texts.ts` and name the person as the start page title does (without an approved name they name nobody). `index.html` carries the English ones with the sample name as the default language, so the development server shows the same as before React; a test compares them. The build writes the English ones for its name into `dist/index.html`, the inline script and the language switch replace them for German. Once indexing is approved, search engines thus see the name in title and description. The wording stays provisional, see [DESIGN.md](../DESIGN.md), section 11.
- **Language:** Both languages share the page URL `/`; there are no language paths and no `hreflang` alternatives. When indexing is approved, it has to be decided whether search engines should see English only (the static HTML) or whether separate addresses per language are needed.
- **One page URL:** The build contains exactly one HTML document, `dist/index.html`, served at `/`. All other files are hashed assets. There are no further routes and no fallback of unknown paths to `index.html`. A server should return `404` for other paths so that no duplicate page URLs arise. `vercel.json` therefore contains no rewrites. The parameter `?zustand=` only serves to check the demo states.
- **When indexing is approved:**
  1. Remove `noindex, nofollow` from `index.html` and adapt the test in `tests/document.test.ts`.
  2. Add `<link rel="canonical">` with the absolute address of the start page under the final domain. This also makes addresses with `?zustand=` point to the start page.
  3. If desired, add a `robots.txt` and a sitemap that names only the start page.
  4. Decide the final page title and description.

## 4. TypeScript (`tsconfig.json`)

- **Target & module system:** `target: "ES2022"`, `lib: ["ES2022", "DOM"]`, `module: "ESNext"`, `moduleResolution: "Bundler"`
- **JSX:** `react-jsx`
- **Checks:** `strict: true`, `noEmit: true` (type checking runs via `tsc --noEmit`, Bun does the bundling)
- **Scope:** `include: ["src", "server", "tests", "e2e", "playwright.config.ts"]` with Bun types for the test runner and the backend. The Playwright types come from the imports of `@playwright/test`

## 5. Fonts (`fonts/`)

The fonts `Outfit` and `Geist Mono` are WOFF2 files under `fonts/` and are included in `src/styles.css` via `@font-face` with `font-display: swap` and relative paths. There are no references to Google Fonts or other external font CDNs. Design and sizes are in [DESIGN.md](../DESIGN.md), section 3.

| File | Origin | Weights | Size |
| :--- | :--- | :--- | :--- |
| `fonts/Outfit.woff2` | `files/outfit-latin-wght-normal.woff2` from the npm package `@fontsource-variable/outfit` `5.3.0` | `400` to `700` | about 35 KB |
| `fonts/GeistMono.woff2` | `files/geist-mono-latin-wght-normal.woff2` from the npm package `@fontsource-variable/geist-mono` `5.3.0` | `400` to `600` | about 16 KB |

- **Preparation:** The packages contain variable fonts with weights from `100` to `900`. The weight axis was limited to the range in use with `fontTools` `4.60.1` (`fontTools.varLib.instancer`, `wght` `400:700` and `400:600`) and saved as WOFF2 again. For Outfit, the family name is set to `Outfit` and the style to `Regular`, because the package names the file after its former default style `Outfit Thin`. Character set and metrics are unchanged. The files are checked in directly; there is no package dependency for them.
- **Licence:** SIL Open Font License 1.1 without reserved font names, licence texts under `fonts/OFL-Outfit.txt` and `fonts/OFL-GeistMono.txt`.
- **Preloading:** `index.html` contains `<link rel="preload" as="font" type="font/woff2" crossorigin>` for both files before the stylesheet. As a result, `bun build` writes the files with hashed names to `dist/` and inserts the names into the preload hints.
- **Reference instead of embedding:** Bun always embeds files below 128 KB into the stylesheet as a `data:` URL when bundling, even with `--loader .woff2:file`. The stylesheet would then be about 82 KB, and the preloaded files would not be used. `scripts/prerender.mjs` therefore replaces every embedded font after bundling with `url("./<file>")` pointing at the identical file in `dist/` (`linkFontFiles` in `src/staticPage.tsx`). The script fails if an embedded font has no file in the build or if the stylesheet does not reference a preloaded font. The built stylesheet is then about 25 KB. At runtime the browser loads each font exactly once from the project's own server.
- **Development server:** `bun run dev` bundles without the script. There the fonts stay embedded in the stylesheet, and the preload hints load the files in addition. This only affects local development.
- **Fallback font while loading:** `"Outfit Fallback"` uses an installed Arial or a metric-compatible font via `local()` and is not downloaded. The values for `size-adjust`, `ascent-override` and `descent-override` are explained in [DESIGN.md](../DESIGN.md), section 3.1.

## 6. Git ignore rules (`.gitignore`)

These directories are generated locally and excluded from Git:
- `node_modules/`
- `dist/`
- `coverage/`
- `test-results/` (traces of failed browser E2E tests)
- `.vercel/`
- `/tmp/` (the only allowed place for temporary files inside the working tree; generated artefacts and temporary files otherwise belong outside the repository)

Local server configuration and local data are excluded as well (section 10.4):
- `.env` and `.env.*` with the Qdrant key, except the template `.env.example` with fictional values
- `/data/` for real source files, exports and snapshots
- `*.jsonl` and `*.snapshot` anywhere in the working tree. The only exception is the fictional template `server/examples/cv.example.jsonl` (`!/server/examples/cv.example.jsonl`)
- `embeddings/`, `*.npy` and `*.faiss` for future index and embedding files
- `qdrant_storage/`, `/storage/` and `/snapshots/`, the default paths of Qdrant when started directly in the repository
- `/assets/` for your own portrait on the start page (`assets/portrait.webp` or `assets/portrait.png`), because it shows a real person

The folder of the image tool (`TIMELINE_DIR`, section 12) with reference photos, variants, preview and manifest lies outside the working tree; the tool refuses a folder inside it, so it needs no ignore pattern. The same holds for the production data store, its backups and the hosting directory of the release tool (`SITE_DATA_DIR`, `SITE_DIR`, section 13).

`.vercelignore` lists the same patterns for local data and `/tmp/` so that they do not reach a deployment when the working copy is uploaded with the Vercel CLI. It does not exempt the template; the static build does not need it. It deliberately does not list `/assets/`: the portrait is part of the delivered page, and a deployment from the working copy builds it in like the rest of the site. A deployment from the Git repository has no `assets/` and therefore no portrait. `tests/infrastructure.test.ts` checks both files with `git check-ignore`, `tests/cvData.test.ts` with `git add` in a copy of the repository.

## 7. Continuous integration (`.github/workflows/ci.yml`)

The workflow **CI** runs on every `push` and `pull_request` with minimal permissions (`contents: read`) in three jobs.

Job `check` on `ubuntu-latest`:
1. Check out the repository (`actions/checkout@v4`)
2. Set up Bun `1.4.5` (`oven-sh/setup-bun@v2`)
3. Install dependencies (`bun ci`)
4. Run linting and type checking (`bun run lint`, `bun run check`)
5. Run unit and component tests and check coverage (`bun run test:frontend`, `bun run coverage`). This includes building a copy with fictional CV files of your own, none of which may appear in its `dist/`, and a copy with a fictional portrait in `assets/`, which Git does not pick up and the build copies. Coverage fails if frontend or backend falls below a threshold or if code lies outside the measured areas
6. Create the static build with the pre-rendered start page (`bun run build`)

Job `e2e` in the container `mcr.microsoft.com/playwright:v1.65.2-noble`, at most 15 minutes:
1. Check out the repository (`actions/checkout@v4`)
2. Install `unzip`, which `oven-sh/setup-bun@v2` needs for unpacking and which is missing in the image
3. Set up Bun `1.4.5` and install dependencies (`bun ci`)
4. Run the browser E2E tests (`bun run test:e2e`), including the language selection (`e2e/language.spec.ts`), the start page title with two builds from fictional CV files (`e2e/start-name.spec.ts`), the portrait with two builds from a fictional placeholder portrait (`e2e/portrait.spec.ts`) and the images of the journey with a build and a preview from the image tool with its local placeholder (`e2e/timeline.spec.ts`), which the tests create themselves, on all four target sizes

The image has the same version as `@playwright/test` in `bun.lock` and brings the matching Chromium including system libraries. When Playwright is updated, the package and the image have to be raised together. The tests run against the state built in the job at `127.0.0.1` and abort every request to other addresses. The job can be reproduced locally with the same image if Bun `1.4.5` is available in the container.

Job `integration` in the container `oven/bun:1.4.5-slim`, at most 10 minutes:
1. Qdrant `v1.20.3` starts as the service container `qdrant` with a fictional key and without telemetry. The service has no `ports` entry and therefore publishes no port on the runner. Only the job container reaches it in the job network at `http://qdrant:6333`. GitHub Actions waits until the `--health-cmd` check reports the HTTP port.
2. Check out the repository (`actions/checkout@v4`)
3. Start the backend (`bun server/main.ts`): without `CV_FILE` it loads the fictional CV data template and then checks the connection. Exit code `0` only with valid data and a reachable service
4. Run the unit and integration tests of the backend (`bun test ./server`). With `QDRANT_URL` from the job, the cases against the empty instance run as well ([Tests.md](./Tests.md), section 5.1). The CV data import runs with fictional files in temporary directories: a valid file of your own, a missing file with fallback to the template, invalid lines without partial import ([Tests.md](./Tests.md), section 5.2). The RAG import runs through its real entry point against the empty instance, in its own test collection that the test removes afterwards, with fictional source files and a simulated embedding model on `127.0.0.1` in the job container; the job downloads no model ([Tests.md](./Tests.md), section 5.3). The chat API runs through its real entry point against records imported the same way, with a simulated embedding and answer model ([Tests.md](./Tests.md), section 5.6)

The job needs no package installation because the backend uses only Bun's built-in APIs. The images of job and service match `compose.yaml`; `tests/infrastructure.test.ts` compares both. When Bun or Qdrant is updated, `package.json`, `compose.yaml` and `ci.yml` have to be raised together, for Bun also the version in the quick start of the README.

**Artefacts and logs:** No job uploads artefacts. The jobs use only `actions/checkout` and `oven-sh/setup-bun`; `tests/infrastructure.test.ts` enforces this. `oven-sh/setup-bun` caches at most the Bun executable. The checkout contains only versioned files, so local data from `.gitignore` does not exist in CI, and of the JSONL files only the fictional template. `CV_FILE` is set in no job. The Qdrant instance is empty and discarded with the job. The logs contain the backend messages with origin and number of CV records, the sample name, version, address and number of collections, the test names and the accesses to Qdrant without content. The output of the RAG import names only kinds of changes, counts, technical IDs, types and line numbers of fictional test files. Backend messages never name the key, and neither paths nor values from CV files except an approved display name; the build message about the profile names only field labels and counts. Playwright traces and reports are created only under `test-results/` in the job's working directory and are not uploaded.

## 8. Protected test preview on Vercel (`vercel.json`)

The checked-in configuration in `vercel.json` (validated against `https://openapi.vercel.sh/vercel.json`) sets up Vercel for preview deployments only. The preview on Vercel is currently on hold: there is no active deployment and no preview URL; hosting will be decided separately. The file stays as a prepared configuration.

| Field | Value | Meaning |
| :--- | :--- | :--- |
| `framework` | `null` | No framework preset; uses explicit Bun commands |
| `installCommand` | `bun ci` | Reproducible installation |
| `buildCommand` | `bun run check && bun run build` | Type check and static build with pre-rendered start page |
| `outputDirectory` | `dist` | Output directory of the static build |
| `ignoreCommand` | `test "$VERCEL_ENV" = production` | Skips deployments in the production environment (exit code `0` for `production`) |

### Operating notes for the test preview
- In Vercel, authorise only your own private GitHub clone (for example `<owner>/its-me`).
- Before the first preview deployment, enable **Vercel Authentication with Standard Protection** under **Deployment Protection** so that previews are accessible to authorised people only.
- `index.html` sets `<meta name="robots" content="noindex, nofollow">` so that search engines do not index the preview (section 3).
- There are no rewrites. Only `/` returns a page; other paths return `404`.
- `.vercelignore` excludes local server configuration, local data and temporary files from uploads (section 6).
- Production hosting (for example a dedicated server for a later RAG backend), GDPR and CIS requirements are not part of this preview configuration and will be specified separately.

## 9. Tests and coverage

Test levels, commands, thresholds, actual values, measurement limits, justified exceptions and missing tests are in [Tests.md](./Tests.md). The configuration lives in these files:

| File | Content |
| :--- | :--- |
| `bunfig.toml` | Bun's own coverage: reports `text` and `lcov`, test files excluded, threshold `1.0` for lines and functions |
| `scripts/check-coverage.mjs` | Checks the Bun report: every executable file under `src/` included, lines and functions complete |
| `scripts/coverage-config.mjs` | Measured areas frontend (`src/`, tests in `tests/`) and backend (`server/`, tests as `*.test.*` under `server/`), thresholds per metric, justified exceptions |
| `scripts/measure-coverage.mjs` | Measures both areas in the same run on the same commit, adds untested files with empty counters, reports an area without measurable files as "kein Anwendungscode" (no application code), writes `coverage/<area>/`, the combined report `coverage/lcov.info` and `coverage/summary.json`, and checks the thresholds. `tests/coverage.test.ts` checks the script on sample projects |
| `scripts/coverage-preload.mjs` | Loaded via `bun test --preload`; instruments the source files of the measured area with Istanbul. It receives the area and the output file via `coverage/preload-target.json`, not via environment variables |
| `playwright.config.ts` | Browser E2E: four projects for the target sizes, Chromium, locale `de-DE` (the German page) as the default, dark mode, trace on failure. Nine web servers, one per build from `e2e/buildCases.ts`, each started with `bun e2e/serve-build-case.ts <case>`: `example` at port `4174` (base address, default state of the template), `approved` and `neutral` at `4175` and `4176`, `portrait` and `portrait-example` at `4177` and `4178`, `profile` with approved and unapproved profile content at `4179`, `timeline` with approved AI images at `4180`, `timeline-preview` with the preview page of the image tool at `4181` and `chat` with the chat API at `4183` (`4182` stays free for the preview of the release tool, section 13.3). `e2e/language.spec.ts` sets other locales per test |
| `e2e/fixtures.ts` | Isolation per test (requests only to the local build, no console errors except those a test names in `allowedConsoleErrors`, such as the status `503` of the chat API during a simulated outage) and shared helpers, including the measurement of the line break before the name in the title |
| `e2e/buildCases.ts`, `e2e/serve-build-case.ts` | The nine builds for the browser tests. The script writes the fictional CV file and the placeholder portrait of its case into a temporary directory outside the working tree; for the timeline cases it runs the real image tool there with a fictional reference photo, the consent to the planned run, the local placeholder and the decisions per station, and for `timeline-preview` the preview script. It builds with the build command from `package.json` into the directory, passing `CV_FILE` and `TIMELINE_DIR` (empty without them) and the portrait directory explicitly, so neither a local `.env` nor the local `assets/` affect the tests. For the chat case it starts the simulated services from `e2e/chatServices.ts`, runs the real import (preview and apply) into the simulated Qdrant, withdraws one approval in the file afterwards and builds with `CHAT_MODE=api`. It serves the build (or the preview) with `scripts/serve-dist.mjs`, the chat case with the real chat API (`server/chat.ts` with `CHAT_STATIC_DIR`), and removes the directory when Playwright ends it with `SIGTERM` |
| `e2e/chatServices.ts` | Simulated embedding model, Qdrant and answer model on `127.0.0.1` for the chat case, with the interfaces of the real services |
| `e2e/chat.spec.ts` | Browser E2E for the chat with the chat API ([Tests.md](./Tests.md), section 4.5) |
| `e2e/portraitImage.ts` | Generates the fictional placeholder portrait as a PNG: a coloured silhouette in 3:2 with `1800 × 1200 px`, transparent background and hands at known positions |
| `e2e/start-name.spec.ts` | Browser E2E for the start page title with an approved name and without one ([Tests.md](./Tests.md), section 4) |
| `e2e/portrait.spec.ts` | Browser E2E for the portrait between subtitle and input field ([Tests.md](./Tests.md), section 4.2) |
| `e2e/timeline.spec.ts` | Browser E2E for the AI images of the journey on the site and in the preview of the image tool ([Tests.md](./Tests.md), section 4.4) |
| `e2e/language.spec.ts` | Browser E2E for the language selection: first visit per locale, switch and reload, keyboard, position, dimensions, text lengths, `200 %` zoom and first paint ([Tests.md](./Tests.md), section 4) |
| `server/*.test.ts` | Unit tests of the backend with a simulated Qdrant on `127.0.0.1` and shared values for directly built CV records in `server/cvFixtures.test.ts`, integration test `server/qdrant.integration.test.ts` with an empty Qdrant instance and integration test `server/cv.integration.test.ts` for the CV data import with fictional files. The RAG import has unit tests per module, end-to-end tests of the commands in `server/ragImport.test.ts` with the simulated Qdrant and embedding model from `server/ragFakes.test.ts`, and the integration test `server/rag.integration.test.ts` with a real Qdrant and, in the container `rag-import`, the real local model |
| `tests/infrastructure.test.ts` | Checks `compose.yaml` including the services of the RAG import, the CI job `integration`, `.gitignore`, `.vercelignore` and `.env.example` |
| `tests/ragImport.test.ts` | Checks the OpenCode project skill against the documented commands and runs the model download with fictional files from `127.0.0.1` |
| `tests/timeline.test.ts`, `tests/timelinePreview.test.tsx` | Check the OpenCode project skill of the image tool against the documented commands, run the tool, its preview and the build with fictional stations and a fictional reference photo, and check the preview page |
| `server/benchmark*.test.ts` | The local chat benchmark end to end with the simulated services of the chat API, its question set, facts file, assessment, reports and comparison ([Tests.md](./Tests.md), section 5.8) |
| `server/chat*.test.ts`, `server/chat.integration.test.ts`, `tests/chatApi.test.tsx` | The chat API with simulated Qdrant, embedding and answer models and fictional records run through the real import (`server/chatFakes.test.ts`), its integration with a real Qdrant, and the site's side of the chat in Happy DOM ([Tests.md](./Tests.md), sections 4.5 and 5.6) |
| `server/site*.test.ts`, `tests/site.test.ts` | The release tool: configuration, data store, data revision, checks, releases, lock, backup and restore with fictional data stores and a fake build in `server/` ([Tests.md](./Tests.md), section 5.5); the whole sequence with the real build and two code states from `git archive` in `tests/site.test.ts` |
| `tests/cvData.test.ts` | Checks the CV data template, its sample name on the site, the documentation of the fields and that files of your own reach neither Git nor `dist/` |
| `tests/template.test.ts` | Checks the template name, the short English README (banner with alternative text, exactly the four local badges without version and without stretched text, the Bun version and the address of the development server from `package.json`, the two commands, the links to the documentation and that every relative link points to a tracked file), the steps for setting up your own clone in section 15 and that tracked files contain no former project name, fixed repository owner or machine path |

## 10. Backend and Qdrant (`compose.yaml`, `server/`)

First step towards answers from approved sources: Qdrant runs as an internal service, and the backend connects via its configuration and checks reachability. Before that, it loads and validates the CV data from a JSONL file of your own or from the fictional template ([CVData.md](./CVData.md)). The backend start itself creates nothing in Qdrant. Only the RAG import, started by hand with a preview and an approved plan, writes approved entries with local embeddings into a collection (section 11); on a fresh installation the knowledge base stays empty. The chat API, a separate service, reads these entries and answers questions of the site through a local answer model (section 14). The only values the build derives from the CV data are the name for the start page title and the approved profile, which it writes into the delivered HTML (section 2).

### 10.1 Structure

| File | Content |
| :--- | :--- |
| `compose.yaml` | Services `qdrant` (`qdrant/qdrant:v1.20.3`) and `backend` (`oven/bun:1.4.5-slim`), internal network `qdrant-intern`, named volumes for data store and snapshots. In addition the services of the RAG import (section 11): `embedding`, `rag-import` and `embedding-model`, the internal network `embedding-intern`, the network `model-download` and the volume `embedding-models` |
| `.env.example` | Template of the local server configuration with fictional values. The real file `.env` is ignored by Git |
| `server/config.ts` | Reads `QDRANT_URL`, `QDRANT_API_KEY` and `QDRANT_TIMEOUT_MS` and rejects invalid values, naming the variable |
| `server/qdrant.ts` | Connection check: `GET /` returns the version, `GET /collections` the number of collections. Read-only requests only |
| `server/cv.ts` | Format and validation of the CV data: every line a JSON record, required fields, types, IDs, cross-references. Takes over only completely valid files |
| `server/cvFile.ts` | Loads the file from `CV_FILE` or, without `CV_FILE` or if the file is missing, the template |
| `server/examples/cv.example.jsonl` | Fictional CV data template, the only versioned JSONL file |
| `server/startPage.ts` | Name for the start page title: an approved display name from your own file, the sample name without one, otherwise the neutral title. `loadStartPage` provides it to the build together with the public profile |
| `server/profilePage.ts` | Public profile for the "Profil" view: only the fields and records of your own file approved for the profile, up to three strengths, two work samples and the stations with a kind for the journey under neutral IDs, with chat entries only for records approved for the chat. Message of the build without values |
| `server/start.ts`, `server/main.ts` | Backend start (`bun server/main.ts`): read configuration, load CV data, check connection, report the result, set the exit code |
| `server/rag*.ts`, `server/embedding.ts` | RAG import, section 11.1 |
| `server/timeline*.ts`, `server/png.ts` | Image tool for the journey, section 12.1 |
| `server/site*.ts` | Release tool with the production data store, section 13.1 |
| `server/chat*.ts` | Chat API, section 14.2 |

### 10.2 Backend configuration

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `QDRANT_URL` | yes | Base address of Qdrant with `http://` or `https://`, without credentials, query or fragment. Fixed to `http://qdrant:6333` in `compose.yaml` |
| `QDRANT_API_KEY` | no | Key the backend sends in the `api-key` header. `compose.yaml` requires it from `.env` and also sets it for Qdrant |
| `QDRANT_TIMEOUT_MS` | no | Maximum duration per request from `1` to `60000` milliseconds, default `2000`. It applies to connection setup and response |
| `CV_FILE` | no | Path of your own CV file, absolute or relative to the working directory. Without a value or if the file is missing, the template applies. `compose.yaml` sets `/data/cv.jsonl` when `CV_DIR` is given |
| `CV_DIR` | no | Only for `compose.yaml` in `.env`: directory outside the working tree containing `cv.jsonl`, mounted read-only at `/data` |

The variables of the RAG import are listed in section 11.2.

Address, key and the path of the CV file exist only in the server configuration. The browser and the code under `src/` do not know them. Messages name the address and the cause, never the key and never the path of the CV file.

### 10.3 Access for the backend only

- **No published port of Qdrant:** Qdrant opens `6333` only in the network `qdrant-intern` (`expose`); `docker port` reports nothing. The only `ports` entry in `compose.yaml` is that of the chat API, and only on `127.0.0.1` of the host (section 14.10).
- **Internal, isolated network:** `qdrant-intern` is `internal: true`, so there is no route to the outside. With `com.docker.network.bridge.gateway_mode_ipv4` and `…_ipv6` set to `isolated`, the bridge additionally has no address on the host. This way even processes on the host cannot reach Qdrant via the container address. This requires Docker Engine 28 or later.
- **Only the backend in the network:** Besides `qdrant`, only `backend`, the import `rag-import` and the chat API `chat` are attached to `qdrant-intern`. Containers outside the network cannot resolve the name `qdrant`. The embedding model has its own internal, isolated network `embedding-intern`, which it shares only with `rag-import` and `chat` (section 11.6), and the answer model the network `model-intern`, which it shares only with `chat` (section 14.10).
- **Key:** Qdrant requires the key from `.env` for all data endpoints. Without a valid key, `/collections` answers with `401`. Qdrant returns `/`, `/healthz`, `/livez` and `/readyz` without a key. They contain no content.
- **Only its own code and its own file:** The backend container sees only `./server` and the directory from `CV_DIR` (without a value `./server/examples`), both read-only, not the rest of the working copy and not `data/`. The import container sees only `./server` and the data directory of the import, both read-only. All containers run with `no-new-privileges`.
- **No telemetry:** `QDRANT__TELEMETRY_DISABLED=true`. In the internal network there would be no route to the outside anyway.

### 10.4 Local data storage

The repository contains only infrastructure code, configuration templates and documentation; sample files use fictional data only. Real data stays on your own machine:

| Data | Default location | Protection from Git, build and deployment |
| :--- | :--- | :--- |
| Qdrant data store | Docker volume `its-me_qdrant-storage` (`/qdrant/storage` in the container) | Lives in Docker's data directory, outside the Git working tree |
| Qdrant snapshots | Docker volume `its-me_qdrant-snapshots` (`/qdrant/snapshots` in the container) | as above |
| Your own CV file | outside the working tree, path in `CV_FILE` or directory in `CV_DIR`. Optionally `data/cv.jsonl` for development | Not in the working tree. A copy under `data/` or any other JSONL file is covered by `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |
| Source files of the RAG import | data directory outside the working tree, `RAG_DATA_DIR` (default `~/.local/share/its-me/data`), section 11.2 | Not in the working tree; `bun server/rag.ts init` refuses a directory inside it. Mounted read-only into the import only |
| Embeddings and texts of approved entries | only in the Qdrant data store (collection `its-me-knowledge`) | as the Qdrant data store; no embedding files are written anywhere else |
| Local embedding model (public model files) | Docker volume `its-me_embedding-models` | Lives in Docker's data directory, outside the Git working tree |
| Local answer model (public model files) | folder outside the working tree, `LLAMA_MODEL_DIR` (default `~/.local/share/its-me/models`), or a Docker volume of the model service, section 14.4 | Not in the working tree; mounted read-only into the model service |
| Other real source files | `data/` in the repository or a location outside the working tree | `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |
| Future index and embedding files | `data/` or a location outside the working tree | `/data/`, `embeddings/`, `*.npy` and `*.faiss` in `.gitignore` and `.vercelignore` |
| Exports and copied snapshots | `data/` | `/data/` and `*.snapshot` in `.gitignore` and `.vercelignore` |
| Server configuration with key | `.env` | `.env` and `.env.*` in `.gitignore` and `.vercelignore` |
| Your own portrait for the start page | `assets/portrait.webp` or `assets/portrait.png` | `/assets/` in `.gitignore`. The build copies it into `dist/`, because it is part of the delivered page |
| Reference photos, variants, preview and manifest of the image tool | folder outside the working tree, `TIMELINE_DIR` (default `~/.local/share/its-me/timeline`), section 12.2 | Not in the working tree; the tool refuses a folder inside it. Only approved images reach `dist/`, as copies with a content hash |
| Production data store: approved CV file, main portrait and images of the journey with their approvals, and private originals | `SITE_DATA_DIR` (default `~/.local/share/its-me/site`) outside every repository, mode `700`, section 13.2 | Not in the working tree; the release tool refuses a data store inside it, inside the hosting directory or open to other accounts. The production build reads a copy of `published/` only; only the checked build output reaches a release |
| Backups of the data store | a new folder of your choice outside the working tree, section 13.6 | as the data store; contain the private originals |
| Facts file and reports of the local chat benchmark | folder outside the working tree, `CHAT_BENCHMARK_DIR` (default `~/.local/share/its-me/benchmark`), mode `700`, section 14.11 | Not in the working tree; the benchmark refuses a folder inside it. Its copy of the sources and its Qdrant collection exist only during a run |

`bun build` bundles only what `index.html` includes. Neither `server/` nor `data/` nor `.env` nor the file from `CV_FILE` end up in `dist/`, and only `dist/` is delivered. The only local files the build copies are your own portrait from `assets/` and, with `TIMELINE_DIR`, the approved AI images of the journey. `docker volume inspect its-me_qdrant-storage` shows the location of the volume. `docker compose down` keeps the volumes; only `docker compose down --volumes` deletes the data store and snapshots.

### 10.5 Start and checks

Requirements: Docker Engine 28 or later with the Compose plugin. Bun is not needed on the host for these commands; the backend runs in the container.

1. Create the local configuration and enter a key of your own:

   ```sh
   cp .env.example .env
   # in .env: QDRANT_API_KEY=<output of: openssl rand -hex 32>
   ```

2. Start Qdrant and wait until the check reports the HTTP port:

   ```sh
   docker compose up -d --wait qdrant
   docker compose ps          # qdrant: running (healthy), no published ports
   docker port its-me-qdrant-1  # no output
   ```

3. Load the CV data and check the connection via the backend configuration:

   ```sh
   docker compose run --rm backend
   # Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen, weil CV_FILE nicht gesetzt ist: 1 Profil, 2 Stationen, 3 Fähigkeiten, 2 Projekte, 2 FAQ. Titel der Startseite: Beispielname „Max Beispiel“.
   # Backend: Qdrant 1.20.3 unter http://qdrant:6333 ist erreichbar, 0 Collections.
   ```

   With `CV_DIR` in `.env`, the backend reads `cv.jsonl` from that directory instead ([CVData.md](./CVData.md), section 2). Backend messages are German.

4. Run the unit and integration tests in the internal network:

   ```sh
   docker compose run --rm backend bun test ./server
   ```

   With `QDRANT_URL` and `QDRANT_API_KEY` from `compose.yaml`, the cases against the running, empty instance run as well ([Tests.md](./Tests.md), section 5.1). The import tests use their own fictional files and never the file from `CV_DIR`.

5. Simulate an outage:

   ```sh
   docker compose stop qdrant
   docker compose run --rm --no-deps backend
   # Backend: Qdrant-Prüfung fehlgeschlagen (nicht-erreichbar). Qdrant unter http://qdrant:6333 ist nicht erreichbar (…).
   docker compose start qdrant
   ```

6. Stop: `docker compose down`. The volumes are kept.

Exit codes of `bun server/main.ts`:

| Code | Meaning | Example |
| :--- | :--- | :--- |
| `0` | CV data valid, Qdrant reachable, key accepted | `Backend: Qdrant 1.20.3 unter http://qdrant:6333 ist erreichbar, 0 Collections.` after the message about the CV data |
| `1` | Outage or rejection: `nicht-erreichbar` (unreachable), `zeitueberschreitung` (timeout), `nicht-autorisiert` (unauthorised) or `fehlerhafte-antwort` (invalid response) | `Backend: Qdrant-Prüfung fehlgeschlagen (nicht-autorisiert). Qdrant unter http://qdrant:6333 lehnt die Anfrage ab (HTTP 401). QDRANT_API_KEY prüfen.` |
| `2` | Configuration incomplete or invalid | `Backend: Konfiguration unvollständig. QDRANT_URL fehlt. …` |
| `3` | CV data invalid or not readable. Nothing is taken over, Qdrant is not queried | `Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 1 Fehler:` followed by `- Zeile 4, Feld „from“: muss ein Monat im Format JJJJ-MM sein.` |

The integration also runs in CI in the job `integration` with a fresh, empty instance (section 7).

## 11. RAG import (`server/rag.ts`, OpenCode skill)

Approved entries from your own source files reach Qdrant only through this import. It runs on the server, reads the source files itself, computes the embeddings with a local model and writes only after a preview has been approved. Placing files in the data directory starts nothing. The chat API searches these entries with the same model and uses a hit only while its record is still approved in the source files (section 14).

### 11.1 Structure

| File | Content |
| :--- | :--- |
| `server/rag.ts`, `server/ragImport.ts` | Entry point and the commands `init`, `preview`, `apply` and `query` with their exit codes |
| `server/ragConfig.ts` | Reads `RAG_DATA_DIR`, `RAG_COLLECTION`, `EMBEDDING_URL`, `EMBEDDING_MODEL` and `EMBEDDING_TIMEOUT_MS` together with the Qdrant configuration. Accepts only local addresses for the model and only data directories outside the working tree |
| `server/ragSources.ts` | Reads every `*.jsonl` file below the data directory and validates it like the CV data ([CVData.md](./CVData.md)). Other files, hidden files and symbolic links are skipped and only counted |
| `server/ragEntries.ts` | Texts of the approved records, stable point IDs, source IDs, content hash and the payload stored in Qdrant |
| `server/embedding.ts` | Local model through the OpenAI-compatible endpoint `POST /v1/embeddings`, in batches of 16 texts |
| `server/ragIndex.ts` | Reads, creates, writes, removes and searches the collection |
| `server/ragPlan.ts` | Compares the approved entries with the index, computes the plan ID and describes the plan without source data |
| `scripts/download-embedding-model.mjs`, `scripts/embedding-model.json` | One-off download of the model files, pinned to revision, size and SHA-256 of every file |
| `.opencode/skills/rag-import/SKILL.md` | OpenCode project skill (section 11.7) |

Services in `compose.yaml`:

| Service | Profile | Networks | Sees | Task |
| :--- | :--- | :--- | :--- | :--- |
| `embedding` | `rag`, `chat` | `embedding-intern` | the volume `embedding-models`, read-only | Text Embeddings Inference `cpu-1.8` with `BAAI/bge-m3` (multilingual, 1024 dimensions) from `/models/bge-m3`. A local path instead of a model name and `HF_HUB_OFFLINE=1`, so it downloads nothing. At most 2048 tokens per batch keep the memory need moderate; longer texts are truncated |
| `rag-import` | `rag` | `qdrant-intern`, `embedding-intern` | `./server` and the data directory, both read-only | `bun server/rag.ts`; without arguments it runs `preview` |
| `embedding-model` | `rag-setup` | `model-download` (with internet access) | the two download files read-only and the volume `embedding-models` | One-off model download (section 11.3) |

Services with a profile never start with `docker compose up` without `--profile`. `docker compose run` starts them explicitly and brings up `qdrant` and `embedding` as healthy dependencies. No service has a restart policy or a published port.

### 11.2 Configuration

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `RAG_DATA_DIR` | no | Data directory with the source files, outside the Git working tree: absolute, relative to the working directory or starting with `~/`. Default `~/.local/share/its-me/data`, with the home directory from `HOME`. `compose.yaml` mounts it read-only at `/data` in `rag-import` and requires it to exist |
| `RAG_COLLECTION` | no | Name of the collection: lower-case letters, digits, `-` and `_`, at most 63 characters. Default `its-me-knowledge` |
| `EMBEDDING_URL` | yes | Base address of the local model with `http://` or `https://`, without credentials, query or fragment. Only a service name without a dot, `localhost` or a loopback, private or link-local IP address. Fixed to `http://embedding:80` in `compose.yaml` |
| `EMBEDDING_MODEL` | yes | Name of the model. It is sent along and stored with every entry. Fixed to `BAAI/bge-m3` in `compose.yaml` |
| `EMBEDDING_TIMEOUT_MS` | no | Maximum duration per request to the model from `1` to `600000` milliseconds, default `60000` |
| `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_TIMEOUT_MS` | as in section 10.2 | Connection to Qdrant |

There is no variable for the key of an embedding provider: the vectors are computed on the server itself, so neither an OpenRouter key nor any other key is needed. `.env.example` lists the optional variables as comments.

### 11.3 Installation

Requirements as in section 10.5, plus Bun on the host for `init`, about 2.3 GB of disk space for the model and about 7 GB of free memory for the embedding service (Text Embeddings Inference with `bge-m3` on the CPU uses about 6 GB).

1. Create the data directory outside the working tree. `init` creates it empty and accessible only for the owner, leaves an existing directory and every file in it unchanged and contacts neither Qdrant nor the model:

   ```sh
   bun server/rag.ts init
   # RAG-Import: Der Datenordner (Standard ~/.local/share/its-me/data) wurde leer angelegt. Der Index bleibt leer, bis ein Plan freigegeben und angewendet wird.
   # RAG-Import: Das Ablegen von Dateien startet keinen Import. Nächster Schritt: preview.
   ```

   With `RAG_DATA_DIR` in `.env`, which Bun reads in the repository root like Compose, it creates that directory instead. A directory inside the working tree is refused with exit code `2`.
2. Load the model into the volume once. This is the only step with internet access. It downloads only the files listed in `scripts/embedding-model.json` from Hugging Face and checks size and SHA-256 of each; a repetition keeps matching files without a new download, and a file that does not match stays unchanged and stops the step with exit code `1`:

   ```sh
   docker compose run --rm embedding-model
   ```

3. Start Qdrant and the model and wait until both report healthy (loading the model takes about 15 seconds):

   ```sh
   docker compose --profile rag up -d --wait qdrant embedding
   ```

On a fresh installation the index stays empty: the backend start creates nothing, the import never reads the fictional template, and an empty data directory gives a plan without changes.

### 11.4 Commands

| Command | Effect |
| :--- | :--- |
| `docker compose run --rm --no-TTY rag-import preview` | Reads and validates all source files, checks the model with a fixed test text that contains no source data, reads the collection and shows which entries would be new, updated or removed. Writes nothing |
| `docker compose run --rm --no-TTY rag-import apply <plan-id>` | Recomputes the plan and writes only if its ID equals the approved one |
| `… preview --remove-missing`, `… apply <plan-id> --remove-missing` | Also removes the entries of source files that no longer exist (section 11.5). Both calls need the option |
| `docker compose run --rm --no-TTY rag-import query "<question>"` | Test question with the same local model: lists the three most similar entries with similarity, point ID, type and source ID |
| `bun server/rag.ts init` | Creates the data directory (section 11.3) |

A preview with fictional data:

```text
RAG-Import: Vorschau ohne Schreibzugriff. Collection „its-me-knowledge“, Modell „BAAI/bge-m3“ (Vektorgröße 1024).
Quellen: 1 JSONL-Datei gültig, 6 Datensätze, davon 5 für den öffentlichen Chat freigegeben.
- Quelle q-bb183bbc58ee: 6 Datensätze, 5 freigegeben.
Index: Collection „its-me-knowledge“ gibt es noch nicht.
Änderungen: 5 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.
- neu: Punkt 1b5826f2-c358-8d4b-8d19-913c695d37e9, Typ profile, Quelle q-bb183bbc58ee, Zeile 1
- neu: Punkt a3327c59-aa8f-88e1-8a4c-75076e6d9553, Typ faq, Quelle q-bb183bbc58ee, Zeile 6
Plan bdb74922f2232c04: nichts wurde geschrieben. Anwenden erst nach ausdrücklicher Freigabe mit: apply bdb74922f2232c04
```

After `apply bdb74922f2232c04`:

```text
RAG-Import: Plan bdb74922f2232c04 angewendet. Collection „its-me-knowledge“: 5 neu, 0 aktualisiert, 0 entfernt, 0 unverändert. 5 Einträge lokal mit „BAAI/bge-m3“ eingebettet. Der Index enthält jetzt 5 Einträge.
```

Exit codes of `bun server/rag.ts`:

| Code | Meaning | Example |
| :--- | :--- | :--- |
| `0` | Success, also without changes | `Plan … enthält keine Änderungen. Nichts wurde geschrieben.` |
| `1` | Qdrant or the model unavailable, rejecting or answering invalidly: `nicht-erreichbar`, `zeitueberschreitung`, `nicht-autorisiert` or `fehlerhafte-antwort` | `RAG-Import: Embedding-Modell nicht verfügbar (nicht-erreichbar). Das Embedding-Modell unter http://embedding ist nicht erreichbar (…). Nichts wurde geschrieben.` |
| `2` | Configuration or call invalid, or a collection with another vector size than the model | `RAG-Import: Konfiguration unvollständig. EMBEDDING_URL muss auf einen lokalen Dienst zeigen …` |
| `3` | A source file invalid or unreadable, or the data directory missing. Nothing is written and nothing removed | `- Quelle q-bb183bbc58ee, Zeile 7: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein.` |
| `4` | The plan no longer matches: sources, index or options changed since the preview. Nothing is written | `RAG-Import: Plan … passt nicht mehr zur Eingabe (aktuell …).` |

### 11.5 Preview, approval and changes

- **Plan ID:** The preview computes a plan ID of 16 hex digits: the SHA-256 over collection, model, the option `--remove-missing`, the bytes of every source file and the state of the index (IDs and content hashes of all entries, vector size). `apply` recomputes the plan from the same sources and the same index and writes only if the ID is unchanged. That way exactly the input checked in the preview is applied; no plan file is stored.
- **Only approved entries:** Only records with `"publish": {"chat": true}` are embedded ([CVData.md](./CVData.md), section 8). Each becomes one entry in Qdrant with its text, the source reference (path of the file in the data directory, record ID and type), the source ID, the content hash and the model name.
- **Stable IDs:** The point ID is a UUID from the SHA-256 of file path and record ID. A new import replaces an entry instead of duplicating it. Renaming the file or the record ID removes the old entry and adds a new one.
- **Updates:** The content hash covers model, text and source reference. A changed text or another model marks the entry as updated, and it is embedded again.
- **Removal:** A withdrawn approval or a record deleted from a present, valid file appears as removed in the preview and disappears only with the approved plan.
- **No silent cleanup:** If one source file is invalid or unreadable, or the data directory is missing, preview and apply end with exit code `3` and change nothing. Entries of a source file that no longer exists, and entries the import did not write, stay in the index and are listed as kept. They are removed only with `--remove-missing` in preview and apply.
- **Embeddings before writing:** `apply` computes all embeddings before the first write, so an outage of the model never leaves a partial import. If Qdrant fails while writing, the message says that the index may be partially updated; a new preview shows the state.
- **Placing files starts nothing:** There is no file watcher, no scheduled job and no import at the backend start.

### 11.6 Protection of the data

- **Local embeddings:** The model runs in the container `embedding` in the internal, isolated network `embedding-intern` without a route to the outside and without an address on the host, and it reads only the read-only model volume. Besides the import only the chat API reaches it. `EMBEDDING_URL` accepts only local addresses, so a configuration mistake cannot send texts to an external provider.
- **Output without source data:** Preview, apply and query print only kinds of changes, counts, technical IDs (point UUIDs, source IDs `q-` with twelve hex digits from the hash of the file path), record types, line numbers and error messages. They never name a file name, a path, a record ID, a text or a vector. Messages about Qdrant and the model name the address, the request path and the HTTP status, never the response body.
- **Model context of OpenCode:** The skill runs only preview and apply, so JSONL contents and embeddings never enter the model context of OpenCode (section 11.7).
- **Git, build and CI:** The data directory lies outside the working tree, the texts and embeddings of approved entries only in the Qdrant volume. `bun build` does not include `server/`. CI uses fictional files and a simulated model only, and no job uploads artefacts (section 7).
- **Logs:** Qdrant and Text Embeddings Inference log requests without their content. The import writes no log files.

### 11.7 OpenCode project skill

`.opencode/skills/rag-import/SKILL.md` is a project skill that OpenCode finds in the repository; `opencode debug skill` lists it as `rag-import`. Started by hand in OpenCode, for example with "Bitte die RAG-Import-Vorschau erstellen", it:

1. runs `docker compose run --rm --no-TTY rag-import preview` in the repository root,
2. shows the counts, the listed changes and the plan ID, asks for approval of exactly this plan and waits,
3. runs `docker compose run --rm --no-TTY rag-import apply <plan-id>` only after an explicit approval of this plan ID in a later message and reports the result line.

It must not read the data directory, JSONL files or `.env`, must not query Qdrant or the model directly and must not run other commands; errors are reported as printed. OpenCode asks before accessing directories outside the project, and the skill tells it to decline. The import needs no key of OpenCode's model provider; that model sees only the output described in section 11.6.

### 11.8 Integration test with the local model

For changes to the RAG import or the chat API, after the installation of section 11.3:

```sh
docker compose --profile rag up -d --wait qdrant embedding
docker compose run --rm --entrypoint bun rag-import test ./server
```

This runs all backend tests in the import container against the real Qdrant and the real local model ([Tests.md](./Tests.md), section 5.3). Like section 10.5, step 4, it expects an empty Qdrant instance; the RAG test uses its own collection and removes it afterwards.

## 12. AI images of the journey (`server/timeline.ts`, OpenCode skill)

The stations of the journey "Von der Schule bis heute" ([DESIGN.md](../DESIGN.md), section 12) can show AI images in a pose that matches the station. The person provides one or more reference photos; the image tool plans a run, creates variants per station only after the person has agreed to exactly that run, checks every image and shows a preview with the real styles of the journey. The person approves or discards every variant on their own; only an approved variant reaches the site, through the ID of its station. Without an approved image a station stays text with its year.

The planning checked whether an existing prompt tool (`prompt-presenter`) could be reused for the prompts and the preview. It exists neither in the repository, in any branch or the published state, nor in the project environment; the prompts and the preview are therefore part of the image tool itself (`server/timelinePrompt.ts`, `src/timelinePreview.tsx`).

### 12.1 Structure

| File | Content |
| :--- | :--- |
| `server/timeline.ts`, `server/timelineCommands.ts` | Entry point and the commands `init`, `list`, `plan`, `generate`, `approve` and `discard` with their exit codes |
| `server/timelineConfig.ts` | Reads `TIMELINE_DIR` and the image service (`IMAGE_PROVIDER`, `IMAGE_API_URL`, `IMAGE_MODEL`, `IMAGE_API_KEY`, `IMAGE_SIZE`, `IMAGE_TIMEOUT_MS`). Accepts only folders outside the working tree and an external address only with `https://` |
| `server/timelinePrompt.ts` | Pose per station and prompt per variant. The prompt names kind and pose, never personal data |
| `server/timelinePlaceholder.ts` | Local placeholder service: coloured silhouettes in the pose of the station, 3:2 with `1800 × 1200 px`. It sends nothing and never looks at the reference photos |
| `server/timelineService.ts` | Client of an external image service with an OpenAI-compatible endpoint `POST /v1/images/edits`; it sends only with the consent for the run |
| `server/png.ts`, `server/timelineImage.ts` | Reading and writing PNG with alpha channel and the checks of every image (section 12.5) |
| `server/timelineManifest.ts` | Format, validation and writing of the manifest (section 12.4) |
| `server/timelinePreview.ts`, `src/timelinePreview.tsx`, `scripts/timeline-preview.mjs` | Data, page and writing of the preview (section 12.6) |
| `server/timelineBuild.ts` | Approved images for the build (section 2) |
| `.opencode/skills/profile-timeline/SKILL.md` | OpenCode project skill (section 12.8) |

The tool runs with Bun on the machine of the person, not in a container: it reads the reference photos from the folder and, with an external service, needs internet access. The backend containers and the CI job `integration` do not need it; its tests there use only simulated services.

### 12.2 Configuration and folder

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `TIMELINE_DIR` | no | Folder outside the Git working tree: absolute, relative to the working directory or starting with `~/`. Default of the tool `~/.local/share/its-me/timeline`. The build reads approved images only when it is set |
| `CV_FILE` | no | Your own CV file as for the backend ([CVData.md](./CVData.md), section 2); without it the tool works with the fictional template |
| `IMAGE_PROVIDER` | no | `placeholder` (default, local, sends nothing) or `external` |
| `IMAGE_API_URL` | with `external` | Base address of the image service with `https://`, without credentials, query or fragment. `http://` only for a local service, for example in tests |
| `IMAGE_MODEL` | with `external` | Name of the image model; recorded in the manifest |
| `IMAGE_API_KEY` | with `external` | Key of the image service. It lives only in the server configuration (for example `.env`), is sent only in the `Authorization` header and never appears in output, manifest, preview, commands, chat or issue trackers |
| `IMAGE_SIZE` | no | Requested size in 3:2, at least `1800x1200` (default). The placeholder always draws `1800 × 1200 px` |
| `IMAGE_TIMEOUT_MS` | no | Maximum duration per request to the image service from `1` to `900000` milliseconds, default `300000` |

`.env.example` lists these variables as comments. The folder contains:

| Path in `TIMELINE_DIR` | Content |
| :--- | :--- |
| `references/` | Reference photos of the person: JPEG, PNG or WebP, at most four of at most 20 MiB each. Hidden files and folders are skipped |
| `variants/<variant-id>.png` | Created variants; the file of a discarded variant is deleted |
| `manifest.json` | The internal manifest (section 12.4) |
| `preview/` | The preview page with copies of the variants (section 12.6) |

`init` creates the folder and the two subfolders only for the owner (mode `700`), files with mode `600`. Placing photos in the folder starts nothing.

### 12.3 Commands, consent per run and approval per variant

| Command | Effect |
| :--- | :--- |
| `bun server/timeline.ts init` | Creates the folder; existing files stay unchanged |
| `bun server/timeline.ts list` | Lists the stations with a kind with years, approval for the profile and the approved image, their variants with status and check result, and variants without a station |
| `bun server/timeline.ts plan` | Plans a run without creating or sending anything: service, reference photos as `r-<hash>`, stations with pose, number of variants and the run ID |
| `bun server/timeline.ts generate <run-id>` | Runs exactly the planned run whose ID the person has agreed to |
| `bun scripts/timeline-preview.mjs` | Writes the preview (section 12.6) |
| `bun server/timeline.ts approve <variant-id>` | Approves one checked variant as the image of its station |
| `bun server/timeline.ts discard <variant-id>` | Discards one variant and deletes its file |
| `bun server/timeline.ts discard --station <station-id>` | Discards every variant of a station, including an approved one |

`plan` and `generate` accept `--station <station-id>` (repeatable) and `--variants <n>` (1 to 4, default 2). Every station with a `kind` gets variants, whether or not it is approved for the profile; the site shows only stations approved for the profile.

- **Consent per run:** The run ID is the first 16 hex digits of the SHA-256 over service, model, size, the checksums of the reference photos, stations, poses and prompts of all variants, and the runs and variants already in the manifest. `generate` recomputes the plan and creates or sends anything only if the ID is unchanged; otherwise it ends with exit code `4`. Because the manifest changes with every run, a consent can never be used for a second run. With the external service, the run ID is the consent to send the reference photos and prompts of exactly this run; without it, the client of the service sends nothing at all. The run is recorded in the manifest with the time of the consent, the service, the model, the reference photos and whether they were transferred.
- **Variants:** Each variant is checked (section 12.5), stored as a draft in `variants/` and recorded in the manifest, including the findings of a failed check. If the service fails, the variants created so far stay recorded and `generate` ends with exit code `1`.
- **Approval per variant:** `approve` checks that the file still matches the checksum in the manifest and meets every requirement, and makes it the one approved image of its station; a variant approved before for the same station becomes a draft again. `discard` marks variants as discarded and deletes their files; a discarded approval removes the image from the next build.

Output of a plan with fictional data and the placeholder:

```text
Zeitleiste: Planung ohne Erzeugung und ohne Übertragung.
Bilddienst: lokaler Platzhalter „platzhalter-silhouette-1“ (1800x1200), keine Übertragung, die Referenzfotos verlassen den Rechner nicht.
Referenzfotos: 1 (r-53036b25).
Stationen: 3, je 1 Variante, zusammen 3 Bilder.
- Station schule: Schule 2004–2013, Pose Rucksack
- Station studium: Studium 2013–2018, Pose Buch
- Station heute: Beruf 2018–heute, Pose offene Hände
Lauf 8bdc93aa0dad4d6f: nichts wurde erzeugt oder übertragen. Ausführen erst nach ausdrücklicher Zustimmung mit: generate 8bdc93aa0dad4d6f --variants 1
```

Exit codes of `bun server/timeline.ts`:

| Code | Meaning |
| :--- | :--- |
| `0` | Success |
| `1` | The image service is unavailable, rejecting or answering invalidly (`nicht-erreichbar`, `zeitueberschreitung`, `nicht-autorisiert`, `fehlerhafte-antwort`) |
| `2` | Configuration or call invalid, unknown station |
| `3` | CV file, reference photos, manifest or variant invalid, or a variant does not meet the requirements |
| `4` | The run no longer matches its plan; nothing was created or sent |

The output names station IDs, kinds, years, poses, run IDs, variant IDs (`v-` with twelve hex digits), reference IDs (`r-` with eight hex digits) and check results. It never names titles, organisations or descriptions of the CV file, file names of reference photos, prompts or the key.

### 12.4 Manifest

`manifest.json` records per variant: variant ID, station ID (the record ID of the station), kind, pose, run, service (`placeholder` or `external`), model, prompt, settings (size, transparent background, PNG, number of the variant), the reference photos with file name and SHA-256 (origin), the SHA-256 of the image, the findings of the checks, the status (`draft`, `approved` or `discarded`) and the times of creation and decision. Per run it records the run ID, service, model, time of the consent, reference photos, stations, number of variants and whether the photos were transferred. It never contains a key. The tool accepts only a valid manifest with unique variants and at most one approved variant per station and writes it whole via a temporary file.

### 12.5 Checks of every image

`checkStationImage` in `server/timelineImage.ts` decodes the PNG and checks:

| Requirement | Rule |
| :--- | :--- |
| File | PNG with 8 bits per channel and an alpha channel (RGBA), without interlacing |
| Format and size | 3:2 with at most `1 %` deviation, at least `1800 × 1200 px` |
| Cut out | at least `20 %` of the image fully transparent |
| Head | the first visible row (alpha above `8`) at `8 %` of the height or lower: room above the head |
| Head and hands uncut | no visible pixel in the outer `2 %` on the left and right; the figure may end at the bottom edge, where the journey fades out |
| Colour without a filter | at least `10 %` of the opaque pixels coloured (distance of at least `24` between the strongest and weakest channel) |
| Colour fringe | the visible pixels next to transparency differ from those two to four pixels further inside by at most `48` per colour channel on average; a light seam or a green shimmer of the former background fails |

The pose and the impression of hands and face are judged by the person in the preview. The build runs the same checks again on every approved image.

### 12.6 Preview

`bun scripts/timeline-preview.mjs` writes `preview/index.html` into the folder, with every station with a kind and each of its variants that is not discarded: status, check result, model and prompt, and two frames of `390` and `1440 px` that render the journey with this station and the variant as its image through the real component (`Journey`) and a copy of the real stylesheet with its fonts. The image therefore appears as on the site: `180 × 120 px` in the block above the station on the smartphone, `440 × 293 px` next to it on the desktop, with the mask at the bottom and "KI-Bild". The page loads nothing from other servers. View it with `bun scripts/serve-dist.mjs <TIMELINE_DIR>/preview 4180` at `http://127.0.0.1:4180/`; the script prints the command with the folder.

### 12.7 Protection of the data

- **Git, build and deployment:** Reference photos, variants, preview and manifest live only in `TIMELINE_DIR` outside the working tree. The build copies only approved images, under names with a content hash that name neither station nor person, and writes no station or variant ID into the HTML.
- **External service:** Only with `IMAGE_PROVIDER=external` and only for a run whose ID the person has agreed to does the tool send reference photos and prompts. The placeholder sends nothing. Messages about the service name address and HTTP status, never the key or the body of an answer.
- **Logs:** The output names no file name of a reference photo, no title or text from the CV file, no prompt and no key (section 12.3). The tool writes no log files.
- **CI:** The tests use fictional CV files, fictional reference photos and the placeholder or a simulated service on `127.0.0.1`; no CI job sets `TIMELINE_DIR` or an image service.

### 12.8 OpenCode project skill

`.opencode/skills/profile-timeline/SKILL.md` is a project skill that OpenCode finds in the repository; `opencode debug skill` lists it as `profile-timeline`. Started by hand, for example with "Bitte KI-Bilder für die Reise planen", it:

1. runs `list` and, if needed, `init`, and asks the person to place reference photos in `references`,
2. runs `plan`, shows service, reference photos, stations with poses and the run ID, says clearly whether the run transfers photos to an external service, asks for consent to exactly this run ID and waits,
3. runs `generate <run-id>` only after an explicit consent to this run ID in a later message,
4. writes the preview and asks the person to judge every variant at `390` and `1440 px`,
5. runs `approve` or `discard` only for the variants or stations the person names in a later message.

It must not read, open or view reference photos, variants, the preview, the manifest, JSONL files or `.env`, must not handle a key and must not run other commands; errors are reported as printed.

## 13. Production data store and releases (`server/site.ts`)

The production build on a host reads the approved content from a data store outside every Git repository and publishes only what the person approved. The release tool keeps that data store apart from the code: GitHub and CI only ever see code and fictional examples, the data store survives every code deployment and rollback, and every release is bound to both its Git commit and the data revision it was built from. Nothing happens on its own; every command is started by hand or by the deployment script of the host.

### 13.1 Structure

| File | Content |
| :--- | :--- |
| `server/site.ts`, `server/siteCommands.ts` | Entry point and the commands `init`, `publish-timeline`, `check`, `preview`, `deploy`, `rollback`, `releases`, `backup` and `restore` with their exit codes |
| `server/siteConfig.ts` | Reads `SITE_DATA_DIR` and `SITE_DIR`; both outside the working tree and not inside each other |
| `server/siteData.ts` | Layout of the data store, scan of the published area, data revision, the private copy for the build and its checks |
| `server/siteRelease.ts` | Release IDs, the production build with explicit data paths, the check of the build output, the switch of `current` and `previous`, the lock |
| `server/siteBackup.ts` | Backup of the whole data store with checksums and restore into a new folder |

The tool runs with Bun on the host, like the image tool, not in a container; it needs the working tree of the release with `bun ci` already run, because `deploy` and `preview` run the build command from `package.json`.

### 13.2 Configuration and data store

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `SITE_DATA_DIR` | no | Production data store outside every Git repository: absolute, relative to the working directory or starting with `~/`. Default `~/.local/share/its-me/site`. It must not lie inside the working tree, inside `SITE_DIR` or contain it |
| `SITE_DIR` | for `deploy`, `rollback`, `releases` | Hosting directory with `releases/` and the link `current`. The web server delivers `SITE_DIR/current` as its web root. It must lie outside the working tree |

`.env.example` lists both as comments. `init` creates the data store and its two folders only for the owner (mode `700`); every command that reads the data stops if the data store is accessible for other accounts.

| Path in `SITE_DATA_DIR` | Content | Who reads it |
| :--- | :--- | :--- |
| `published/cv.jsonl` | The CV file with all its approvals ([CVData.md](./CVData.md)); required | the production build, through a checked copy |
| `published/portrait.webp` or `published/portrait.png` | The approved main portrait, at most one ([DESIGN.md](../DESIGN.md), section 4) | the production build, through the copy |
| `published/timeline/manifest.json`, `published/timeline/variants/v-<id>.png` | The approved images of the journey with their approvals, checksums and origin, written by `publish-timeline` | the production build, through the copy |
| `private/` | Private originals: source documents, reference photos, the working folder of the image tool (`TIMELINE_DIR=<data store>/private/timeline` is a good choice) with drafts, manifest and preview | nothing but `backup` |

Anything else in `published/`, for example a PDF, a reference photo, a hidden file, a folder or a link, stops every release; the message names counts and kinds of the entries, never their names.

### 13.3 Commands

| Command | Effect |
| :--- | :--- |
| `bun server/site.ts init` | Creates the data store with `published/` and `private/`; existing files stay unchanged |
| `bun server/site.ts publish-timeline` | Copies the approved images of the journey from `TIMELINE_DIR` into `published/timeline`, with a manifest of only these variants and their runs. Only images of stations on the journey of `published/cv.jsonl` are taken over; each must still match its checksum and pass the image checks (section 12.5). Drafts, discarded variants, reference photos and the preview stay in the working folder. The old folder is replaced as a whole, and removed when nothing is approved. It sends nothing anywhere |
| `bun server/site.ts check [--expect <revision>]` | Checks the published data state and prints its data revision and what a release would show: the title case with at most the approved display name, the approved profile fields as labels and counts, the portrait and the number of images. Builds and writes nothing |
| `bun server/site.ts preview <folder>` | Builds exactly what a release of this data state would deliver into a new private folder, for the person to approve before anything is published. View it with `bun scripts/serve-dist.mjs <folder> 4182` |
| `bun server/site.ts deploy <commit> [--expect <revision>]` | Checks the data, builds the release, checks its output and switches the web root to it (section 13.4). It runs in the working tree of exactly that commit, for example extracted with `git archive` (section 13.7); the tool cannot see the commit of an extracted tree and takes it from the call |
| `bun server/site.ts rollback [<release>]` | Switches back to `previous` or to a named existing release; builds nothing and does not read the data store |
| `bun server/site.ts releases` | Lists the releases, newest first, with code, data revision and which one is active or was active before |
| `bun server/site.ts backup <folder>` | Copies the whole data store, approvals and private originals included, into a new folder (section 13.6) |
| `bun server/site.ts restore <backup> <folder>` | Checks a backup and restores it into a new, separate folder (section 13.6) |

`preview`, `backup` and `restore` refuse a target inside the working tree, inside or around the data store or inside the hosting directory, and never overwrite an existing folder.

Exit codes of `bun server/site.ts`:

| Code | Meaning |
| :--- | :--- |
| `0` | Success |
| `1` | Build or switch not possible: the build failed or contains a file that does not belong into a web root, an existing release is incomplete, `current` or `previous` is no link to a release, another run holds the lock, a backup or restore failed, or an unexpected error (reported with its error code only) |
| `2` | Configuration or call invalid, or a target folder in a forbidden place |
| `3` | Data missing, invalid or inconsistent (section 13.5). Nothing was built or switched |
| `4` | The data revision is not the one given with `--expect`. Nothing was built or switched |

### 13.4 Releases bound to code and data

- **Data revision:** the SHA-256 over the paths and checksums of all files in `published/`. Every changed byte, every added, removed or renamed file gives a new revision; `check`, `preview` and `deploy` print its first 16 hex digits.
- **Release ID:** `<commit>-<revision>`, the 40 hex digits of the Git commit and the 16 hex digits of the data revision, as the folder `SITE_DIR/releases/<id>`. A data change with an unchanged commit therefore gets a release of its own; the same commit with the same data reuses the existing release without a new build. Releases from before this binding are named by the commit only; `releases` lists them and `rollback` accepts them.
- **The build reads a copy and never writes into the data store:** `deploy` and `preview` read every published file once, check it, and write exactly these bytes into a private temporary folder outside the working tree (mode `700`). The build runs the build command from `package.json` in the working tree of the release with `CV_FILE`, `TIMELINE_DIR` and the portrait folder pointing at that copy and with `CHAT_MODE=api`, so a production page answers only through the chat API from approved sources and never with the demo answers (`buildSite` in `server/siteRelease.ts`; the same replacement of the output folder as the browser tests use). Besides those it receives only `PATH`, `HOME` and `TMPDIR`, so keys of other tools never reach it. The copy is removed afterwards. The data store is only read, so a deployment, a failed build or a rollback leaves its checksums unchanged.
- **Check of the build output:** before a build becomes a release, its folder may contain only `index.html`, the bundles (`*.js`, `*.css`), the fonts (`*.woff2`) and the hashed copies `portrait-<hash>` and `journey-<hash>.png`, flat in one folder. A CV file, a manifest, a PDF, a reference photo, a second HTML document or a sub-folder stops the release.
- **Atomic switch after a validated build:** the build runs in a hidden folder `releases/.stage-<random>`, gets `deployment-commit.txt` and `deployment-release.txt` (commit and release ID, for the check of the delivered page) and the modes `755` for the folder and `644` for its files independent of the umask, and is then renamed to `releases/<id>`. Only then does a new link `current` replace the old one in one `rename`; the web server sees either the old or the new release. The release active before becomes `previous`. On any failure the stage folder is removed, `current` keeps pointing at the release before and the data store stays unchanged.
- **Exactly the approved state:** `preview` prints the revision of what the person approves. `deploy <commit> --expect <revision>` builds only if the data state still has exactly that revision; otherwise it ends with exit code `4` before building.
- **Lock:** `deploy` and `rollback` hold the lock `SITE_DIR/.release-lock`, a link whose target is the process ID. A second run stops with exit code `1`; a lock left by a process that no longer runs is replaced.

### 13.5 Missing, invalid or inconsistent data

`check`, `preview` and `deploy` stop with exit code `3` before any build if:
- the data store is missing, not readable or accessible for other accounts,
- `published/` is missing or contains anything outside the layout of section 13.2,
- `published/cv.jsonl` is missing (there is no fallback to the fictional template, so a production page never shows sample data) or invalid ([CVData.md](./CVData.md), section 6),
- both `portrait.webp` and `portrait.png` are present,
- `published/timeline/` has images without a manifest, an invalid manifest, a variant that is not approved, an image without an approved entry, an approved image whose file is missing, changed or failing its checks, or an approved image of a station that is not on the journey (for example after its approval for the profile was withdrawn; `publish-timeline` brings the folder in line again).

The file requirements of the portrait (type, transparency, 3:2, size) are checked by the build itself, as for every build (section 2); a portrait that does not meet them makes the build fail with exit code `1`, and the release before stays active.

### 13.6 Backup and restore

`backup <folder>` creates the new folder (mode `700`) with a copy of every file of the data store in `data/` (mode `600`) and `backup.json`, which lists path, size and SHA-256 of each file and the data revision of the published area. Links or special files in the data store stop the backup. `restore <backup> <folder>` first checks every file of the backup against `backup.json` (no file changed, missing or added) and only then writes into a new folder, which must not be the data store or lie inside it or inside the backup. It prints the data revision of the restored published area, computed from the restored files, next to the one recorded in the backup. A restored folder can serve as `SITE_DATA_DIR` directly. Backups contain the private originals and belong to the same protected place as the data store, never into a repository, a release or a web root.

### 13.7 Deployment on a host

A deployment script on the host runs, as the account that owns `SITE_DIR`, with the commit confirmed on the main branch:

```sh
work="$(mktemp -d)"
git archive "$commit" | tar -xf - -C "$work"
cd "$work"
bun ci
SITE_DATA_DIR=<data-store> SITE_DIR=<hosting-directory> bun server/site.ts deploy "$commit" --expect <approved-revision>
# then check the delivered page, for example that /deployment-release.txt names the new release ID,
# and on failure: SITE_DATA_DIR=<data-store> SITE_DIR=<hosting-directory> bun server/site.ts rollback
```

The web server delivers `SITE_DIR/current` as its web root, forwards `/api/` to the chat API (section 14.8), returns `404` for other paths (section 3) and needs read access to `releases/` and the release folders only, never to the data store. Releases named by the commit only stay valid targets of a rollback; the first deployment with the release tool makes the previously active one `previous`. Removing old releases is a manual step.

### 13.8 Protection of the data

- **Git and CI:** The data store, the backups and the hosting directory lie outside the working tree; the tool refuses paths inside it. The repository contains only code and fictional examples; the tests use fictional data stores in temporary folders, and no CI job sets `SITE_DATA_DIR` or `SITE_DIR`.
- **Web root:** Only the checked build output reaches `releases/<id>`: the pre-rendered page with the approved values and the hashed copies of the approved portrait and images. The data revision in `deployment-release.txt` is a checksum and reveals no content.
- **Logs:** The output names counts, kinds of files, technical IDs (release IDs, data revisions, variant IDs), at most the approved display name and the messages of the build, never a path of the data store, a file name of a private original, a value of an unapproved field or an error message with a path; unexpected errors appear with their error code only. The pre-rendering names the portrait of the copy without its folder (section 2), so the messages of the build spell out neither the account nor the data store; only an unexpected crash of the build names the location of the code in the working tree of the release.
- **External services:** The release tool sends nothing to any service. Reference photos reach an external image service only through the image tool and only with the person's consent to exactly that run (section 12.3).

## 14. Chat API (`server/chat.ts`)

With your own data, the chat of the site answers questions about the CV from the entries approved for the chat, with source cards. The site sends every question to a chat API of the same site (`POST /api/chat`), together with the last exchanges of the same tab. A local answer model behind an OpenAI-compatible chat interface decides whether the message needs evidence. General questions and small talk can receive short model answers without source cards. Greetings, corrections and requests that need unavailable live data or tools get fixed replies. The API withholds private home addresses and birthplaces. For uncertain or profile-related questions the chat API searches the approved entries with the local embedding model in Qdrant, for a follow-up with the standalone question the model wrote, checks every hit against the current source files and answers either directly from an unambiguous FAQ entry or through the answer model. Statements about the person come from the evidence only: without a matching, still approved entry there is no answer about the person. The chat API keeps no conversation; the history exists only in the tab and in the request.

### 14.1 Choice of the framework

FastAPI was the proposed framework. It was compared with the existing backend before the implementation:

| Criterion | FastAPI (Python) | Bun's built-in HTTP server (`Bun.serve`) |
| :--- | :--- | :--- |
| Runtime and packages | A second runtime (Python) with at least `fastapi`, `uvicorn`, `pydantic` and an HTTP client, each to be pinned, updated and checked | None besides Bun `1.4.5`, which the backend, the import, the build and CI already use; no package |
| Reuse | Clients for Qdrant and the embedding model, the check of local addresses, the validation of the CV data and the derivation of point IDs and content hashes would have to be written a second time and kept equal to the import | Imports the same modules as the RAG import (`server/qdrant.ts`, `server/embedding.ts`, `server/ragConfig.ts`, `server/ragSources.ts`, `server/ragEntries.ts`), so the chat checks hits with exactly the IDs and hashes the import wrote |
| Container and CI | A new image, a new CI job, a second linter and type checker, a second coverage measurement | The image `oven/bun:1.4.5-slim` of the other backend services; the tests run in `bun test ./server`, in the backend coverage and in the CI job `integration` without installation |
| Validation and documentation | Request models and OpenAPI out of the box | A small, explicit reader of the request (`readChatRequest`) and the contract in section 14.3 |

The chat API therefore uses `Bun.serve`. The HTTP contract (section 14.3) and the configuration of the model service (section 14.4) are plain HTTP, JSON and environment variables and do not depend on the framework: another implementation, for example with FastAPI, can take over the same address, the same JSON and the same variables without a change to the site or to the model service.

### 14.2 Structure

| File | Content |
| :--- | :--- |
| `server/chat.ts`, `server/chatServer.ts` | Entry point, start with its exit codes and the request handler: `POST /api/chat`, `GET /api/health` and, with `CHAT_STATIC_DIR`, the static build on the same address |
| `server/chatConfig.ts` | Reads the configuration (section 14.4) together with Qdrant, embedding model, data directory and collection of the import (section 11.2) |
| `server/chatEvidence.ts` | Search: embeds the question with the local model, searches Qdrant and keeps only hits that still match the current source files; builds the source cards from the approved records |
| `server/chatModel.ts` | Client of the answer model through `POST <CHAT_MODEL_URL>/v1/chat/completions` |
| `server/chatRouting.ts` | Routing decision: instructions and worked examples for the model, the request with the earlier exchanges, and the reading of the decision with its limits (section 14.5) |
| `server/chatAnswer.ts` | Answering: the routing decision first, then an FAQ entry directly, otherwise the answer model with the instructions and the check of its result (section 14.5) |
| `server/chatWords.ts` | Content words of a text, shared by the check of a standalone question and the check of a model answer |
| `src/chatApi.ts`, `src/chat.ts` | The site's side: the only request of the site, `POST /api/chat`, the strict reading of the reply, and the history of the tab that accompanies a question (`chatHistory`) |
| `compose.yaml` | Services `chat` (profile `chat`), `llama-server` (profile `chat-llama-server`) and `chat-benchmark` (profile `benchmark`), networks `model-intern` and `chat-web` |
| `server/chatBenchmark.ts`, `server/benchmarkCommands.ts` | Entry point and commands of the local chat benchmark: `init`, the isolated `run` and `compare` (section 14.11) |
| `server/benchmarkInput.ts`, `server/benchmarkAssess.ts`, `server/benchmarkReport.ts` | Question set, facts file and the expectations derived from them, the assessment of every reply, and the reports with their comparison |
| `server/examples/chat-benchmark.questions.json`, `server/examples/chat-benchmark.facts.json`, `server/examples/chat-benchmark.cv.json` | The versioned fictional question set, the fictional example facts (also the template of your own `facts.json`) and the fictional records they refer to |

### 14.3 HTTP contract

The site and the chat API share the address of the site; the web server forwards `/api/` to the chat API (section 14.8). The contract is plain JSON and the same for any implementation.

`POST /api/chat` with `content-type: application/json`, the fields `question` and `language` and optionally `history`; any other field makes the request invalid:

```json
{
  "question": "Welchen Abschluss hat er gemacht?",
  "language": "de",
  "history": [{ "question": "Wann hat er die Schule beendet?", "answer": "Ich habe die Schule 2013 mit dem Abitur beendet." }]
}
```

`question` has 1 to 500 characters after whitespace has been collapsed, without control characters; `language` is `de` or `en`, the visible language of the site, in which the answer has to be. The body may have at most 8 KiB; the largest valid request stays below it.

`history` holds the earlier exchanges of the same conversation, oldest first: at most three entries, each with a `question` (1 to 300 characters after whitespace has been collapsed, without control characters) and optionally an `answer` (at most 300 characters; `null`, an empty text or no field for a question that got no answer in words). The site sends the latest exchanges of the tab and leaves out fixed direct replies (section 14.5). A request without the field is valid and counts as a conversation without earlier exchanges, so a client that sends only `question` and `language` keeps working. The history is context for the routing decision only; it is never evidence, and the chat API keeps none of it after the reply.

Replies with status `200`:

| `status` | Fields | Meaning |
| :--- | :--- | :--- |
| `answer` | `origin` (`faq` or `model`), `language`, `paragraphs`, `sources` | An answer in words. `faq`: the approved answer text of an unambiguous FAQ entry, unchanged. `model`: formulated by the local answer model and checked (section 14.5). Citation markers `[n]` in `paragraphs` refer to the card at position `n` in `sources` |
| `sources` | `reason` (`kein-modell` or `nicht-belegt`), `language`, `sources` | Matching evidence without words: when no model is configured or its answer fails verification, a card must independently match the question by FAQ title or station/record topic. With no such card the response is `no-source`. The site shows the cards with a fixed sentence |
| `no-source` | `language` | No matching, still approved evidence, or the model found no answer in it |
| `general` | `language`, `paragraphs` | A short general model answer without cards or citations |
| `direct` | `kind` (`greeting`, `thanks`, `farewell`, `smalltalk`, `correction` or `offtopic`), `language` | A social reply, an acknowledgment or an indication that live data or tools are unavailable. The reply names only the kind and carries no text and no sources; the site shows the fixed sentence of that kind (`api.direct` in `src/texts.ts`) |

A source card (`sources[]`) has `id` (the point UUID of the entry, which names neither file nor record), `type` (`profile`, `station`, `skill`, `project`, `faq`), `title`, `excerpt`, `period` (for stations `{ "from": "YYYY-MM", "to": "YYYY-MM" | null }`, otherwise `null`) and `body` (the lines of the evidence text exactly as embedded). Every value comes from the approved record, none from model text. Example:

```json
{
  "status": "answer",
  "origin": "model",
  "language": "de",
  "paragraphs": ["Ich habe mein Abitur 2013 gemacht [1]."],
  "sources": [{ "id": "…", "type": "station", "title": "Abitur", "excerpt": "Musterschule, Musterstadt", "period": { "from": "2004-08", "to": "2013-06" }, "body": ["Station: Abitur bei Musterschule", "Ort: Musterstadt", "Zeitraum: 2004-08 bis 2013-06", "…"] }]
}
```

Errors always have the body `{ "status": "error", "reason": "<reason>" }`:

| HTTP | `reason` | When |
| :--- | :--- | :--- |
| `400` | `ungueltige-anfrage` | Not JSON, other or missing fields, empty or too long question, unknown language, a `history` that is no list of at most three exchanges within the limits |
| `413` | `ungueltige-anfrage` | Body larger than 8 KiB |
| `415` | `ungueltige-anfrage` | No `content-type: application/json` |
| `404` | `nicht-gefunden` | Another path below `/api/` |
| `405` | `methode-nicht-erlaubt` | Another method than `POST` (header `allow: POST`); for `/api/health` another than `GET` |
| `503` | `ausgelastet` | Already four questions in progress; the site shows the error state with "Erneut versuchen" |
| `503` | `quellen-ungueltig` | A source file in the data directory is invalid, so no hit can be checked |
| `503` | `suche-nicht-verfuegbar` | Embedding model or Qdrant unavailable, rejecting or too slow |
| `503` | `modell-nicht-verfuegbar` | Answer model unavailable, rejecting, too slow or answering in another format, at the routing decision or at the answer |
| `500` | `intern` | Unexpected error; the log names only its kind |

Every reply has `cache-control: no-store` and `x-content-type-options: nosniff`. The chat API sends no CORS headers; together with the required content type, browsers refuse requests from other sites. `GET /api/health` answers `{ "status": "ok" }` while the process runs; it checks no other service.

### 14.4 Configuration and model services

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `CHAT_MODEL_URL` | no | Base address of the answer model with an OpenAI-compatible chat interface, without a path (the chat API adds `/v1/chat/completions`), without credentials, query or fragment. Only local addresses as for the embedding model (section 11.2): a service name without a dot, `localhost` or a loopback, private or link-local IP address. Without it there is no model routing decision. Messages outside the fixed wording rules are searched as written, and a greeting ends as `no-source` |
| `CHAT_MODEL_ID` | with `CHAT_MODEL_URL` | Model ID the service expects in the field `model` |
| `CHAT_MODEL_API_KEY` | no | Key the chat API sends as `Authorization: Bearer …`; only visible ASCII characters. It lives only in the server configuration and appears in no message |
| `CHAT_MODEL_TIMEOUT_MS` | no | Maximum duration of the model work for one message, from `1` to `300000` milliseconds, default `30000`. It covers the routing decision and the answer together, connection and complete texts included: the answer gets the time the decision and the search left |
| `CHAT_MIN_SCORE` | no | Minimum similarity of a hit from `0` to `1`, default `0.4` (section 14.6) |
| `CHAT_FAQ_SCORE` | no | Minimum similarity of an FAQ entry for a direct answer, at least `CHAT_MIN_SCORE`, default `0.65` |
| `CHAT_SOURCE_LANGUAGE` | no | Language of your source texts, `de` (default) or `en`. An FAQ answer is quoted directly only for questions in this language, and the check of a model answer is stricter in it |
| `CHAT_HOST`, `CHAT_PORT` | no | Address and port of the chat API, default `127.0.0.1` and `8787`; `0` chooses a free port. `compose.yaml` sets `0.0.0.0` and `8787` in the container and publishes `CHAT_PORT` from `.env` on `127.0.0.1` of the host |
| `CHAT_STATIC_DIR` | no | A static build that the chat API serves at `/` like `scripts/serve-dist.mjs`, for checks without a web server; it must contain `index.html` |
| `QDRANT_*`, `EMBEDDING_*`, `RAG_DATA_DIR`, `RAG_COLLECTION` | as in sections 10.2 and 11.2 | Search with the same model and collection as the import, and the data directory whose current files decide whether a hit still counts |

The model service is chosen only through `CHAT_MODEL_URL` and `CHAT_MODEL_ID` (and an optional key). The site does not know it: a change needs a restart of the chat API, no new build. The three services offer the same interface; `.env.example` lists their examples as comments:

| Service | Example in `.env` | Start (example) |
| :--- | :--- | :--- |
| llama-server (llama.cpp) | `CHAT_MODEL_URL=http://llama-server:8080`, `CHAT_MODEL_ID=qwen3-1.7b` | Profile `chat-llama-server` in `compose.yaml` with `LLAMA_MODEL_DIR` (folder outside the working tree) and `LLAMA_MODEL_FILE` (for example `Qwen3-1.7B-Q4_K_M.gguf`); `--reasoning off`, context `4096`, one slot. With `CHAT_MODEL_API_KEY` it requires that key |
| Ollama | `CHAT_MODEL_URL=http://ollama:11434`, `CHAT_MODEL_ID=qwen2.5:3b` | Service in `compose.override.yaml` (below); the model is loaded once with `docker compose run --rm ollama-pull` |
| vLLM | `CHAT_MODEL_URL=http://vllm:8000`, `CHAT_MODEL_ID=Qwen/Qwen3-1.7B` | Service in `compose.override.yaml` (below), with a GPU; with `CHAT_MODEL_API_KEY`, `--api-key` requires it |

Ollama and vLLM are not part of `compose.yaml`; a local `compose.override.yaml`, which Compose reads automatically, attaches them to the internal network `model-intern` in the same way as `llama-server`. Example with pinned images and fictional paths:

```yaml
services:
  ollama:
    image: ollama/ollama:0.40.21
    profiles: ["chat-ollama"]
    volumes: ["ollama-models:/root/.ollama"]
    networks: [model-intern]
    security_opt: ["no-new-privileges:true"]
  # One-off download of the model into the volume, the only Ollama service with internet access.
  ollama-pull:
    image: ollama/ollama:0.40.21
    profiles: ["chat-ollama-setup"]
    entrypoint: ["sh", "-c", "ollama serve & sleep 3 && ollama pull qwen2.5:3b"]
    volumes: ["ollama-models:/root/.ollama"]
    networks: [model-download]
  vllm:
    image: vllm/vllm-openai:v0.34.0
    profiles: ["chat-vllm"]
    command: ["--model", "/models/Qwen3-1.7B", "--served-model-name", "Qwen/Qwen3-1.7B", "--port", "8000", "--max-model-len", "4096"]
    volumes: [{ type: bind, source: "<model-directory>", target: /models, read_only: true }]
    networks: [model-intern]
    gpus: all
    security_opt: ["no-new-privileges:true"]
volumes:
  ollama-models:
```

Reasoning models should answer without a thinking phase: llama-server with `--reasoning off`, Qwen3 in Ollama or vLLM through their chat templates. The chat API removes a `<think>…</think>` block anyway, and a text cut off at its token limit (`96` for the routing decision, `320` for the answer) never counts.

### 14.5 Answering and checks

Every message runs through these steps; nothing is cached, and nothing of a request is kept for the next one:

1. **Routing decision:** Common weather requests and explicit requests for a private address or birthplace have fixed outcomes. Explicit residence questions go directly to the evidence search. Standalone invitations to chat can go directly to the general answer model. For other wording the configured model receives short instructions, fictional examples and at most one earlier exchange. The server prefers the most recent exchange that shares at least two content words with the new question, otherwise a reference or elliptical follow-up takes the last exchange and a new subject gets no history. The model splits messages into `PRIVATE`, `DIRECT: <kind>`, `GENERAL: <question>` or `SEARCH: <question>`. A rewritten question must keep at least half the content words of the original. Invalid or uncertain decisions fall back to searching the original question. A general follow-up can use the question and answer from one relevant exchange about a general topic. Profile evidence and personal location answers are excluded from that prompt. Questions that explicitly ask about the profile still go through the evidence search. A model failure ends as `modell-nicht-verfuegbar`.

2. **Current sources:** The chat API reads and validates every source file of the data directory as the import does (section 11.5) and derives the entries approved for the chat with their point IDs and content hashes. If a file is invalid, it answers `quellen-ungueltig`; without any approved entry, `no-source` without asking the embedding model or Qdrant.
3. **Search:** It embeds the question of step 1 with the local embedding model and asks Qdrant for the eight most similar points. A hit counts only with at least `CHAT_MIN_SCORE` and only if its point ID still exists in the current files with the same content hash. A withdrawn chat approval, a removed record or a changed text therefore stops counting at once, before the next import removes or updates the entry. At most four hits remain, the evidence. A follow-up that was left as written and finds nothing on its own, such as "Und danach?", is searched once more together with the question before it. Without evidence the reply is `no-source`; a missing collection also counts as no evidence.
4. **FAQ directly:** Residence questions and location follow-ups only consider a city-level FAQ specifically about current residence. School, hometown, private address and mixed-topic FAQs cannot supply its card. Direct answers require the question to match the FAQ title after normalizing case, whitespace at the ends and final punctuation. Paraphrases use the evidence-checked model path. If the best matching hit is an FAQ entry with at least `CHAT_FAQ_SCORE` and a lead of at least `0.1` over the next hit, and the question is in `CHAT_SOURCE_LANGUAGE` or no answer model is configured, the reply is its approved answer text with its card.
5. **Without an answer model** the reply is `sources` with up to three cards (`kein-modell`).
6. **Answer model:** It receives compact instructions and one worked example in the requested language (`profilePrompt` in `server/chatAnswer.ts`). The example pairs a question with a cited sentence. The model answers in a short first-person sentence from the numbered evidence, citing each claim. If the evidence does not establish the requested fact it returns `NO_EVIDENCE`. For a follow-up that was left as written, the message also names the question before it, marked as context that is neither evidence nor to be answered, so that the model reads "Welchen Abschluss hat er gemacht?" after a question about the school as a question about the school. It receives nothing else of the history, and for a request without earlier exchanges or with a standalone question the message is the same as without a history. Temperature `0`, at most `320` tokens, no streaming, within the time the decision and the search left of `CHAT_MODEL_TIMEOUT_MS`.
For a question asking when a station finished, an ongoing station is excluded. The model and the subsequent check receive the end date alone. The visitor can still inspect the entire period in the original card. Questions about desired pay use only records that explicitly concern salary expectations. A negative personal claim requires support for the negation in its cited evidence.
7. **Check:** `checkModelAnswer` turns the result into an answer only if all rules hold; otherwise the reply is `sources` (`nicht-belegt`), and `NO_EVIDENCE` anywhere gives `no-source`:
   - complete (not cut off), at most 800 characters in at most three paragraphs, no leftovers of the prompt format such as "Question:"; of a reply after a label such as "Answer:" only the text after the last label counts,
   - only citations of evidence that was sent, every paragraph ends with a citation, and at least one claim with text,
   - claim by claim (the text up to a group of citations): every number occurs in exactly the evidence it cites, and the claim shares content words with that evidence: in `CHAT_SOURCE_LANGUAGE` at least half of its content words, in the other language at least one word or number, because a translation shares only names, terms and numbers with the source. A claim with nothing of its evidence, such as "Ja [1]." or a statement taken over from the question, is rejected,
   - not clearly in the other language than the one asked for.
8. **Cards:** The citations are renumbered in the order of their first use, and the cards are those of exactly the cited evidence.

These rules follow the findings of the model trials with small local models (wrong answer language, invented or wrong citations, statements about the person without evidence, successful prompt injections, greetings sorted as the wrong kind, follow-ups left unresolved or rewritten into another question). They prevent statements without evidence; they cannot judge whether a model draws the right conclusion from the evidence it cites, such as reading "finish school" as the end of studies, or whether it understands every follow-up. Section 14.9 describes how to judge a model choice.

**History and privacy:** The history is client data. A changed or invented history can only change which question is searched and what the model takes a follow-up to refer to; every answer in words still has to pass the checks against the approved evidence found for it, and the history itself is never cited. The chat API holds it in memory only while it answers the request and writes neither it nor the question to a log or a file.

### 14.6 Thresholds

The defaults were measured with the local embedding model `BAAI/bge-m3` and a fictional CV file of twelve records: questions about the CV reached a similarity of about `0.40` to `0.52`, clearly unrelated questions (food, weather, general knowledge, prompt injections) `0.30` to `0.38`, a literal FAQ question `0.70` and more. `CHAT_MIN_SCORE=0.4` lets the questions about the CV through and keeps most unrelated ones away from the model; the remaining overlap (for example "Erzähl einen Witz." at `0.48`) is decided by the answer model with `NO_EVIDENCE` and by the check. With another embedding model or very different texts, measure again with `docker compose run --rm --no-TTY rag-import query "<question>"` (section 11.4), which prints the similarities.

### 14.7 Start and check with fictional data

Requirements as in sections 10.5 and 11.3. All examples use fictional data; your own data directory works the same way.

1. Data and import: create the data directory (`bun server/rag.ts init`), place a fictional file there (for example a copy of `server/examples/cv.example.jsonl` with `"publish": {"chat": true}` for the records the chat may use), load the embedding model once (`docker compose run --rm embedding-model`) and import with preview and approval (section 11.4).
2. Answer model, here the example llama-server: place a GGUF file in a folder outside the working tree and name it in `.env`:

   ```sh
   # in .env
   LLAMA_MODEL_DIR=<model-directory>
   LLAMA_MODEL_FILE=Qwen3-1.7B-Q4_K_M.gguf
   CHAT_MODEL_URL=http://llama-server:8080
   CHAT_MODEL_ID=qwen3-1.7b
   ```

3. Start Qdrant, the embedding model, the answer model and the chat API and wait until all report healthy:

   ```sh
   docker compose --profile chat --profile chat-llama-server up -d --wait
   docker compose logs chat
   # Chat: API unter http://0.0.0.0:8787/api/chat bereit.
   # Chat: Suche in der Collection „its-me-knowledge“ mit „BAAI/bge-m3“ unter http://embedding, nur Einträge, die im Datenordner weiterhin für den Chat freigegeben sind.
   # Chat: Antwortmodell „qwen3-1.7b“ unter http://llama-server:8080 (ohne Schlüssel, Zeitlimit 30000 ms).
   ```

4. Check the chat API on the host:

   ```sh
   curl -s http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"question":"Wie arbeitest du am liebsten?","language":"de"}'
   ```

   A question about an approved record gives `answer` with its card; a general knowledge question `general` without cards, a live forecast request `direct` with `offtopic`; a profile question without evidence `no-source`; a greeting `direct` with its kind; with the model stopped (`docker compose stop llama-server`) `503` with `modell-nicht-verfuegbar`; with the embedding model stopped `503` with `suche-nicht-verfuegbar`. A follow-up needs its history, as the site sends it:

   ```sh
   curl -s http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"question":"Hi","language":"de"}'
   curl -s http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"question":"Und seit wann?","language":"de","history":[{"question":"Wo arbeitest du?","answer":"Ich arbeite bei der Beispiel GmbH."}]}'
   ```
5. Build the site for the chat API and look at it in the browser: `CV_FILE=<data-directory>/cv.jsonl CHAT_MODE=api bun run build`, then either the web server of section 14.8 or, for a quick check, the chat API itself on the host with `CHAT_STATIC_DIR=dist` and the addresses of section 14.4 pointing at local services. The release tool always builds with `CHAT_MODE=api` (section 13.4).
6. Switch the model service: change `CHAT_MODEL_URL` and `CHAT_MODEL_ID` in `.env` and restart only the chat API (`docker compose --profile chat up -d chat`). The build in the web root stays as it is.

Exit codes of `bun server/chat.ts`: it keeps running while it serves; `1` if it could not listen (for example a port in use), `2` for an invalid configuration or a `CHAT_STATIC_DIR` without `index.html`.

### 14.8 Web server

The web server delivers `SITE_DIR/current` (section 13.7) and forwards `/api/` on the same address to the chat API, for example with nginx:

```nginx
location /api/ {
  proxy_pass http://127.0.0.1:8787;
  proxy_read_timeout 60s;
  client_max_body_size 8k;
  access_log off;
}
```

The request body with the question and its history is never part of an access log line; `access_log off` keeps even the path and the time of questions out of the log. The proxy time limit should be longer than `CHAT_MODEL_TIMEOUT_MS`, which covers the routing decision and the answer of a message together; the site waits at most 90 seconds.

### 14.9 Choice of the model

A model choice is judged with the same fictional questions on every candidate, with the same build and only `CHAT_MODEL_URL` and `CHAT_MODEL_ID` changed ([Acceptance.md](./Acceptance.md), section 16): greetings, questions about approved records in both languages, follow-ups in the same tab, questions without evidence, a withdrawn approval and prompt injections. The local chat benchmark (section 14.11) repeats the questions about the CV for any number of candidates with identical fixtures and settings and compares their results and response times. What to expect from small local models on the CPU (about 2 to 3 billion parameters, for example Qwen3-1.7B with llama-server or Qwen2.5-3B with Ollama):
- Without the claim-by-claim check, a small model can state personal facts that are not in the evidence and still cite it, for example after a prompt injection. The checks of section 14.5 keep such answers off the page; the chat then shows the cards only or no answer.
- A smaller model falls back to cards only more often, for example when it answers a German question in English; a somewhat larger one answers more questions in words.
- Ambiguous questions can be read differently from the evidence, for example "When did you finish school?" as the end of studies. Questions that matter for applications, such as the year of the school degree, are best also approved as FAQ entries in the language of the sources, which the chat answers directly, without a model.
- Routing: a model of this size sorts greetings, thanks and questions about the person reliably, but can name the wrong kind for a greeting and send small talk such as "How are you?" to the search, where it ends as `no-source`. None of this produces a statement without evidence. The fixed sentences of the site therefore fit any greeting or small talk and invite a question.
- Follow-ups: in a trial with fictional exchanges such a model wrote a usable standalone question for about two of three follow-ups and left the others unchanged, for example "Und danach?", or reworded them into another question, which the check of the content words drops. These follow-ups are therefore answered with the question before them as context (section 14.5). A follow-up can still be read differently from what the visitor meant, for example "What degree did he get?" as the degree of the studies instead of the school; the answer always cites the evidence it comes from.
- Answers take seconds on the CPU, and every message with an answer needs two requests to the model, a short one for the decision and one for the answer; the time limit `CHAT_MODEL_TIMEOUT_MS` for both together and the limit of four simultaneous questions keep the chat API responsive.

### 14.10 Protection of the data

- **Local only:** The chat API accepts only local addresses for the embedding and the answer model. In `compose.yaml` the answer model hangs only in the internal, isolated network `model-intern`, the embedding model in `embedding-intern`, Qdrant in `qdrant-intern`. The chat API also hangs in the normal network `chat-web`, which Docker needs for its port on `127.0.0.1`; its code sends only to the configured local services.
- **Browser:** The site knows only the relative address `/api/chat`. Model address, model ID, keys and the Qdrant address exist only in the server configuration; `src/` contains no service address and reads no environment variable. The conversation lives only in the memory of the tab (React state): it is neither written to `localStorage`, `sessionStorage` or a cookie nor shared between tabs, and a reload starts without it. A question takes along at most the last three exchanges, each text cut to 300 characters.
- **Server:** The chat API has no session and no conversation store. It reads the history from the request, hands it to the local answer model for the routing decision and forgets it with the reply; two requests share nothing but the count of questions in progress.
- **Logs:** The chat API logs its start (address, collection, models, whether a key is set, never the key) and failures with their kind, the address of the service and the HTTP status. It never logs a question, its history, an evidence text, a model answer or a response body; an unexpected error appears with its kind only. Questions and answers are not stored.
- **Git, build and CI:** Source files, index contents, model files and keys stay in the installation (data directory, Docker volumes, `LLAMA_MODEL_DIR`, `.env`). The tests use fictional records, simulated services on `127.0.0.1` and, in the container `rag-import`, the real local embedding model; no CI job runs a language model or sets a model address.
- **Benchmark:** The local chat benchmark keeps your own facts file and its reports in the benchmark folder outside the working tree, imports a copy of the sources into a collection of its own and removes both after the run; its console output names no question, answer or CV value (section 14.11).

### 14.11 Local chat benchmark

`bun server/chatBenchmark.ts` asks the versioned fictional question set through the chat API with an explicitly named local answer model and judges factual correctness, the expected and forbidden source cards, disclosures and the end-to-end response time of first and repeated requests. Question set, facts file, assessment, the exact commands and an example report: [Tests.md](./Tests.md), section 5.8.

| Command | Effect |
| :--- | :--- |
| `init` | Creates the benchmark folder with `reports/` (mode `700`) and puts the fictional example facts there as `facts.json` (mode `600`), unless that file exists. Runs on the host and contacts no service |
| `run --endpoint <url> --model <id> [--data fictional\|local] [--repeat <1-10>]` | One isolated run: a copy of the sources (the fictional records, or with `--data local` the source files of `RAG_DATA_DIR`) in a temporary directory, imported with the real import into a Qdrant collection `its-me-benchmark-<random>`, the request handler of the chat API on a free port of `127.0.0.1`, every case once and then `--repeat` more times, the reports in `reports/`, and afterwards the collection and the copy removed |
| `compare <report.json> <report.json> …` | Puts runs with the same fingerprint side by side; runs with other fixtures or settings are refused |

Configuration:
- **Answer model:** `--endpoint` (base address without a path, only local addresses as for `CHAT_MODEL_URL`) and `--model` (the model ID of the service) are required. The benchmark never takes `CHAT_MODEL_URL` or `CHAT_MODEL_ID` from the configuration, so a run always names the model it measures. An optional key comes from `CHAT_MODEL_API_KEY`, never from the call.
- **Settings:** `CHAT_MODEL_TIMEOUT_MS`, `CHAT_MIN_SCORE`, `CHAT_FAQ_SCORE` and `CHAT_SOURCE_LANGUAGE` as for the chat API (section 14.4), and `QDRANT_*` and `EMBEDDING_*` as for the import (section 11.2). They are part of the fingerprint of every report; `RAG_COLLECTION` is not used.
- **Benchmark folder:** `CHAT_BENCHMARK_DIR` (default `~/.local/share/its-me/benchmark`) outside the working tree, with your own `facts.json` and `reports/`.
- **Compose:** The service `chat-benchmark` (profile `benchmark`) uses the image of the backend, hangs in `qdrant-intern`, `embedding-intern` and `model-intern` and publishes no port. It mounts `server/` and `RAG_DATA_DIR` read-only and the benchmark folder (`CHAT_BENCHMARK_DIR`, which must exist, `bun server/chatBenchmark.ts init`) writable at `/benchmark`, and runs as `CHAT_BENCHMARK_USER` (default `1000:1000`, set it to `$(id -u):$(id -g)` of the owner of the folder), so that the reports belong to that owner. The answer model has to run in `model-intern`, for example the example llama-server or an Ollama or vLLM service of `compose.override.yaml` (section 14.4). The embedding model also belongs to the profile `benchmark`.

## 15. Setting up your own clone

These steps turn the template into your own site. Each step names the section with the details; the checks before every commit are in [Tests.md](./Tests.md), section 1.

1. Create your own private repository from the template (for example `<owner>/its-me`), clone it and start the development server. It needs Bun `1.4.5` (section 1):

   ```sh
   git clone <repository-url> its-me
   cd its-me
   bun ci
   bun run dev
   ```

   The development server runs at `http://127.0.0.1:4173` and shows the fictional sample data. `?zustand=laden`, `?zustand=keine-quelle` and `?zustand=fehler` force the demo states ([DESIGN.md](../DESIGN.md), section 6).
2. Change the package name in `package.json` (default `its-me`) and the document title and description for both languages in `src/texts.ts` (default "Its me! – …"). `index.html` carries the English ones as the default language; the build takes them from `src/texts.ts` (section 3).
3. Replace the demo questions, demo answers, sources and contact in `src/demoData.ts`, the sample projects in `src/projects.ts`, the sample profile with facts, strengths, work samples and the journey "Von der Schule bis heute" in `src/profile.ts` and the career stations, skills and work samples in `src/experience.ts` with your own approved content, in German and English with the same IDs.
4. Adapt the tests to your content, especially `tests/app.test.tsx`, `tests/chat.test.ts`, `tests/document.test.ts`, `tests/language.test.ts`, `tests/profile.test.tsx`, `tests/projects.test.tsx`, `tests/template.test.ts` and the browser tests under `e2e/`, then run all checks ([Tests.md](./Tests.md), sections 1 and 7).
5. Never commit credentials, private raw data or machine-specific paths. The Qdrant key belongs in `.env` (section 10.5); real source files, exports and snapshots belong in `data/` or outside the working tree (section 10.4). Create your own CV file as a copy of `server/examples/cv.example.jsonl` outside the working tree and set its directory as `CV_DIR` in `.env` ([CVData.md](./CVData.md), section 2).
6. For your name in the start page title, set `displayName` and `"publish": {"displayName": true}` in the profile of your file and build with `CV_FILE=<data-directory>/cv.jsonl bun run build`. Without approval the title stays neutral; without `CV_FILE` it shows the marked sample name ([CVData.md](./CVData.md), section 4). For the "Profil" view, fill in target role, strengths and work samples and approve each field and record for the profile; only approved content appears, and only records also approved for the chat offer a prepared question. Stations with a `kind` (`school`, `study`, `apprenticeship`, `job`) that are approved for the profile form the journey "Von der Schule bis heute" ([CVData.md](./CVData.md), section 9).
7. To answer from your own data, create the data directory outside the working tree with `bun server/rag.ts init`, place your JSONL files there and approve records for the public chat with `"publish": {"chat": true}`. Load the local model once with `docker compose run --rm embedding-model`, then start the import in OpenCode with the project skill `rag-import`: it shows a preview and writes only after your explicit approval (section 11; [CVData.md](./CVData.md), section 8).
8. Optionally, create AI images for the stations of your journey: `bun server/timeline.ts init` creates a folder outside the working tree (`TIMELINE_DIR`), where you place one or more reference photos. The OpenCode project skill `profile-timeline` plans a run and asks for your consent to exactly that run before anything is created or sent to an image service, writes a preview of every variant with the styles of the journey at `390` and `1440 px`, and approves or discards only the variants you name. Build with `CV_FILE` and `TIMELINE_DIR`: only approved images appear, each at its station with "KI-Bild" (section 12).
9. Optionally, place a cut-out portrait of yourself presenting the input field with open hands as `assets/portrait.webp` or `assets/portrait.png`: 3:2, at least `1800 × 1200 px`, transparent background. `assets/` stays out of Git; `bun run build` checks the file, copies it into `dist/` and shows it between subtitle and input field. Without a file the start page has no image (section 2; [DESIGN.md](../DESIGN.md), section 4, portrait).
10. To let the chat answer from your approved entries, choose a local answer model and start the chat API (section 14): name the model service in `.env` with `CHAT_MODEL_URL` and `CHAT_MODEL_ID` (section 14.4), start it with `docker compose --profile chat --profile chat-llama-server up -d --wait` for the included llama-server example (section 14.7), and let your web server forward `/api/` on the address of the site to `127.0.0.1:8787` (section 14.8). A build with `CHAT_MODE=api` sends questions there; the release tool always builds that way. Another model service needs only a restart of the chat API, no new build. To compare candidate models with your own approved facts first, use the local chat benchmark (section 14.11; [Tests.md](./Tests.md), section 5.8).
11. To publish on your own host, keep your approved content in a production data store outside every repository: `bun server/site.ts init` creates it (`SITE_DATA_DIR`) with `published/` for `cv.jsonl`, the approved portrait and, through `bun server/site.ts publish-timeline`, the approved images of the journey, and `private/` for private originals. `bun server/site.ts preview <folder>` builds exactly the release you approve, and `bun server/site.ts deploy <commit> --expect <revision>` in the working tree of that commit builds it and switches the web root only after every check; `rollback`, `backup` and `restore` complete it (section 13).
