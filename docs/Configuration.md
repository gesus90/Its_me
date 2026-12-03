# Configuration and operation

Documentation of the technical configuration of **Its me** (state: static prototype with prepared Qdrant infrastructure and CV data import in the backend, section 10).

## 1. Package manager and scripts (`package.json`)

The project uses **Bun `1.4.5`** (`packageManager: "bun@1.4.5"`) as package manager, development server, test runner and bundler, as well as **React `19.3.1`** and **TypeScript `6.0.3`**. The tests add **Happy DOM** (`@happy-dom/global-registrator` `21.0.4`), **Istanbul** (`istanbul-lib-instrument` `6.0.3`, `istanbul-lib-coverage` `3.2.2`, `istanbul-lib-report` `3.0.1`, `istanbul-reports` `3.2.0`) for statements and branches, and **Playwright** (`@playwright/test` `1.65.2`) for the browser E2E tests. All versions are pinned exactly. Test levels, actual values and measurement limits are in [Tests.md](./Tests.md).

The local README badges under `docs/badges/` show the versions of Bun, React, TypeScript and Qdrant. `tests/template.test.ts` compares them with `package.json` and `compose.yaml`, so a version update also updates the matching badge.

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `dev` | `bun ./index.html --port=4173 --host=127.0.0.1` | Starts the local development server at `http://127.0.0.1:4173` |
| `lint` | `bun --bun eslint src server tests scripts e2e playwright.config.ts` | Checks application, backend, test, script and E2E code with the recommended TypeScript ESLint configuration |
| `check` | `tsc --noEmit` | Runs the strict TypeScript type check without emitting files |
| `test:frontend` | `bun test ./tests` | Tests the entry point, the pre-rendered HTML in both languages and its takeover by React, the language rule, the stored language choice and the inline script for the first paint (`tests/language.test.ts`), the language switch, chat interface, navigation, experience section, demo states, sample data in both languages, independence from the backend, fonts, preload hints, typography and stylesheet rules in Happy DOM, name and neutrality of the template including the README badges (`tests/template.test.ts`), the CV data template and its protection from Git and the build (`tests/cvData.test.ts`), the portrait with its file requirements, its protection from Git and a real build with and without it (`tests/portrait.test.ts`), and the coverage measurement on sample projects. The path starts with `./` so that Bun reads it as a directory. Without `./`, Bun treats `tests` as a name filter and also runs test files from nested working directories whose path contains `tests`, for example from a second Git worktree inside the repository |
| `coverage` | `bun run test:frontend --coverage && bun scripts/check-coverage.mjs && bun scripts/measure-coverage.mjs` | First creates an LCOV report with Bun and checks that all executable files under `src/` are included and reach full line and function coverage. Then `scripts/measure-coverage.mjs` measures frontend (`src/`) and backend (`server/`) separately on the same commit with statements, branches, functions and lines, including untested files, writes the combined Istanbul report to `coverage/lcov.info` and fails below the thresholds (section 9) |
| `build` | `bun build ./index.html --outdir=dist --minify --define 'process.env.NODE_ENV="production"' && bun scripts/prerender.mjs` | Creates the minified static build in `dist/`, pre-renders the start page with the name for its title from the backend and, if present, the portrait from `assets/` into `dist/index.html` (section 2) and points the stylesheet at the preloaded font files (section 5). `CV_FILE` in the environment names your own CV file for the name ([CVData.md](./CVData.md), section 4); without it the title shows the marked sample name |
| `preview` | `bun scripts/serve-dist.mjs` | Serves the build from `dist/` at `http://127.0.0.1:4174`. Only `/` returns a page, assets are served under their file name, other paths return `404`. Optional arguments name another build directory and port |
| `test:e2e` | `playwright test` | Rebuilds five builds in temporary directories (the default state of the template, two with fictional CV files, two with a fictional placeholder portrait), serves them like `preview` and checks the most important user journeys, the start page title in its three cases, the portrait and the language selection in Chromium on four target sizes (`playwright.config.ts`, tests under `e2e/`, section 9) |

Dependencies are installed reproducibly from `bun.lock`:

```sh
bun ci
```

The backend tests run with `bun run test:backend` (`bun test ./server`) and in the separate backend measurement of `bun run coverage`. There is deliberately no script for Qdrant and Docker in `package.json` so that the build and the site stay independent of them. Starting and checking the service is described in section 10.

## 2. Static HTML and single-page application

The website is a single-page application with the single page URL `/`. Chat, profile, projects, experience and contact are views of the same page.

- **Bundling:** `bun build ./index.html` bundles `src/main.tsx` and `src/styles.css` with hashed file names and writes `dist/index.html` with an empty mount point `<div id="root"></div>`.
- **Name in the title:** Before rendering, `scripts/prerender.mjs` asks the backend module `server/startPage.ts` for the name of the person (`loadStartPageName`). It reads `CV_FILE` from the server configuration of the build process and returns the approved display name, the fictional sample name without a file of your own, or the neutral title ([CVData.md](./CVData.md), section 4). Only this value reaches the HTML; the CV file stays on the build machine and the browser bundle contains no server code. An invalid file of your own stops the build with the error list of the backend. The script prints the case as `Vorrendern: Titel der Startseite: …`. An optional argument names another build directory than `dist/`.
- **Portrait:** Next, the script looks for `portrait.webp` and then `portrait.png` in `assets/` (`PORTRAIT_FILES` in `src/portrait.ts`; an optional second argument names another directory, which the browser E2E tests use). `checkPortrait` reads only the file header and checks type, transparency (alpha channel), the format 3:2 with at most `1 %` deviation and at least `1800 × 1200 px` ([DESIGN.md](../DESIGN.md), section 4, portrait). The script copies the file unchanged to `dist/portrait-<hash>.<type>` with the first eight hex digits of its SHA-256 hash, so a new image gets a new address. Copies from earlier builds are removed first, so an image taken out of `assets/` also disappears from `dist/`. It prints `Vorrendern: Bild der Startseite: …` with file, size and copy, or that there is none. A file that does not meet the requirements stops the build with a German message. Without a file, the HTML stays exactly as without this feature. `assets/` is ignored by Git (section 6) but not by `.vercelignore`, because the portrait is part of the delivered page.
- **Pre-rendering:** `scripts/prerender.mjs` calls `renderStaticPage` from `src/staticPage.tsx` with the name and the address of the portrait copy (or `null`). The function renders the app with `renderToString` from `react-dom/server` once per language. The English markup goes into the mount point of `dist/index.html`, the German markup into an inert `<template data-language="de">` directly after it, followed by the inline script from `languageBootScript` (`src/language.ts`). The document head gets `lang="en"`, title and description of the default language from `src/texts.ts`, both with the name. The root element carries the name in `data-start-name` and `data-display-name`, and with a portrait its address in `data-portrait`; the image block is then part of the markup in both languages. Profile, projects, experience and contact are therefore text in the delivered HTML, in both languages, and the title already names the person before any script runs. The server part of React does not end up in the browser bundle. `dist/index.html` is about 28 KB instead of 14 KB.
- **Language for the first paint:** The inline script runs while the page is parsed, before the first paint and before the script bundle. It reads the stored manual choice from `localStorage` (key `its-me.language`) and otherwise the region of the most preferred browser locale (DE, AT and CH German, everything else English, [DESIGN.md](../DESIGN.md), section 10.1). For German it replaces the content of the mount point with the German template. It then sets `lang`, title and description and removes the template. It sends nothing and sets no cookie. If a Content Security Policy is introduced later, it needs to allow this inline script, for example by its hash.
- **Checks in the build:** The script fails if `dist/` contains another HTML document besides `index.html`, and `renderStaticPage` fails if the document does not have exactly one empty mount point.
- **Fonts in the stylesheet:** Afterwards the script replaces the embedded fonts in the stylesheet with references to the font files in the build (section 5).
- **Takeover in the browser:** `src/main.tsx` takes over existing markup with `hydrateRoot` and makes the page interactive. It takes the language from `<html lang>`, which the inline script has set together with the markup, and the name and the portrait from the attributes of the root element (`readStartName` in `src/startName.ts`, `readPortrait` in `src/portrait.ts`, which accepts only an address of the form `./portrait-<hash>.<type>`), so React hydrates exactly the markup of that language, name and portrait without a mismatch. If the mount point is empty, as with the development server (`bun run dev`), it applies the same language rule itself (`initialLanguage`), shows the marked sample name and no portrait, because the development server reads neither server configuration nor local files, and renders with `createRoot`. Anything that depends on the browser follows only after the takeover, for example the forced demo state from `?zustand=` in the footer. Until then the input field is disabled so that the form is not submitted without a script.
- **Navigation:** The navigation only switches React state. It changes neither the path nor the fragment and creates no entries in the browser history. The stylesheet hides views that are not selected with `.view.off`.
- **Language switch:** Switching the language also only changes React state; `App` then sets `lang`, title and description of the document. The manual choice is written to `localStorage` under `its-me.language`, the only value the site stores in the browser. A test in `tests/chat.test.ts` allows `localStorage` only in `src/language.ts` and rules out cookies, session storage and other browser storage in the application code.
- **Without JavaScript:** The rule `@media (scripting: none)` in `src/styles.css` shows all views stacked on a normally scrolling page, in English. Navigation, further questions, input field, "Im Chat fragen", the skill selection and the language switch are omitted because they need JavaScript. Design see [DESIGN.md](../DESIGN.md), section 9.
- **Independent of the backend service:** The build and the site need neither a running backend nor a Qdrant service. Only Qdrant as an internal service, a connection check and the CV data import in the backend under `server/` are prepared (section 10). Of these, the build uses only the import, to read the name for the start page title; the chat answers from demo data in the browser. `bun build` bundles only what `index.html` includes; code under `server/`, the CV data template, the file from `CV_FILE` and local data do not reach `dist/`, except the approved display name in `dist/index.html`. `tests/cvData.test.ts` builds a copy of the repository with fictional files of your own and searches `dist/`. A test in `tests/chat.test.ts` ensures that the code under `src/` and `scripts/` reads no environment variables, so the only server configuration the build reads is `CV_FILE`, through `server/startPage.ts`. The same test ensures that `package.json` contains neither a Qdrant package nor a script for Qdrant or Docker. Another test rules out network requests in the application code.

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
- **Reference instead of embedding:** Bun always embeds files below 128 KB into the stylesheet as a `data:` URL when bundling, even with `--loader .woff2:file`. The stylesheet would then be about 82 KB, and the preloaded files would not be used. `scripts/prerender.mjs` therefore replaces every embedded font after bundling with `url("./<file>")` pointing at the identical file in `dist/` (`linkFontFiles` in `src/staticPage.tsx`). The script fails if an embedded font has no file in the build or if the stylesheet does not reference a preloaded font. The built stylesheet is then about 13 KB. At runtime the browser loads each font exactly once from the project's own server.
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
4. Run the browser E2E tests (`bun run test:e2e`), including the language selection (`e2e/language.spec.ts`), the start page title with two builds from fictional CV files (`e2e/start-name.spec.ts`) and the portrait with two builds from a fictional placeholder portrait (`e2e/portrait.spec.ts`), which the tests create themselves, on all four target sizes

The image has the same version as `@playwright/test` in `bun.lock` and brings the matching Chromium including system libraries. When Playwright is updated, the package and the image have to be raised together. The tests run against the state built in the job at `127.0.0.1` and abort every request to other addresses. The job can be reproduced locally with the same image if Bun `1.4.5` is available in the container.

Job `integration` in the container `oven/bun:1.4.5-slim`, at most 10 minutes:
1. Qdrant `v1.20.3` starts as the service container `qdrant` with a fictional key and without telemetry. The service has no `ports` entry and therefore publishes no port on the runner. Only the job container reaches it in the job network at `http://qdrant:6333`. GitHub Actions waits until the `--health-cmd` check reports the HTTP port.
2. Check out the repository (`actions/checkout@v4`)
3. Start the backend (`bun server/main.ts`): without `CV_FILE` it loads the fictional CV data template and then checks the connection. Exit code `0` only with valid data and a reachable service
4. Run the unit and integration tests of the backend (`bun test ./server`). With `QDRANT_URL` from the job, the cases against the empty instance run as well ([Tests.md](./Tests.md), section 5.1). The CV data import runs with fictional files in temporary directories: a valid file of your own, a missing file with fallback to the template, invalid lines without partial import ([Tests.md](./Tests.md), section 5.2)

The job needs no package installation because the backend uses only Bun's built-in APIs. The images of job and service match `compose.yaml`; `tests/infrastructure.test.ts` compares both. When Bun or Qdrant is updated, `package.json`, `compose.yaml`, `ci.yml` and the matching README badge have to be raised together.

**Artefacts and logs:** No job uploads artefacts. The jobs use only `actions/checkout` and `oven-sh/setup-bun`; `tests/infrastructure.test.ts` enforces this. `oven-sh/setup-bun` caches at most the Bun executable. The checkout contains only versioned files, so local data from `.gitignore` does not exist in CI, and of the JSONL files only the fictional template. `CV_FILE` is set in no job. The Qdrant instance is empty and discarded with the job. The logs contain the backend messages with origin and number of CV records, the sample name, version, address and number of collections, the test names and the accesses to Qdrant without content. Backend messages never name the key, and neither paths nor values from CV files except an approved display name. Playwright traces and reports are created only under `test-results/` in the job's working directory and are not uploaded.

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
| `playwright.config.ts` | Browser E2E: four projects for the target sizes, Chromium, locale `de-DE` (the German page) as the default, dark mode, trace on failure. Five web servers, one per build from `e2e/buildCases.ts`, each started with `bun e2e/serve-build-case.ts <case>`: `example` at port `4174` (base address, default state of the template), `approved` and `neutral` at `4175` and `4176`, `portrait` and `portrait-example` at `4177` and `4178`. `e2e/language.spec.ts` sets other locales per test |
| `e2e/fixtures.ts` | Isolation per test (requests only to the local build, no console errors) and shared helpers, including the measurement of the line break before the name in the title |
| `e2e/buildCases.ts`, `e2e/serve-build-case.ts` | The five builds for the browser tests. The script writes the fictional CV file and the placeholder portrait of its case into a temporary directory outside the working tree, builds with the build command from `package.json` into it, passing `CV_FILE` (empty without a file) and the portrait directory explicitly, so neither a local `.env` nor the local `assets/` affect the tests. It serves the build with `scripts/serve-dist.mjs` and removes the directory when Playwright ends it with `SIGTERM` |
| `e2e/portraitImage.ts` | Generates the fictional placeholder portrait as a PNG: a coloured silhouette in 3:2 with `1800 × 1200 px`, transparent background and hands at known positions |
| `e2e/start-name.spec.ts` | Browser E2E for the start page title with an approved name and without one ([Tests.md](./Tests.md), section 4) |
| `e2e/portrait.spec.ts` | Browser E2E for the portrait between subtitle and input field ([Tests.md](./Tests.md), section 4.2) |
| `e2e/language.spec.ts` | Browser E2E for the language selection: first visit per locale, switch and reload, keyboard, position, dimensions, text lengths, `200 %` zoom and first paint ([Tests.md](./Tests.md), section 4) |
| `server/*.test.ts` | Unit tests of the backend with a simulated Qdrant on `127.0.0.1`, integration test `server/qdrant.integration.test.ts` with an empty Qdrant instance and integration test `server/cv.integration.test.ts` for the CV data import with fictional files |
| `tests/infrastructure.test.ts` | Checks `compose.yaml`, the CI job `integration`, `.gitignore`, `.vercelignore` and `.env.example` |
| `tests/cvData.test.ts` | Checks the CV data template, its sample name on the site, the documentation of the fields and that files of your own reach neither Git nor `dist/` |
| `tests/template.test.ts` | Checks the template name, the README for setting up your own clone, the local README badges against the configured versions and that tracked files contain no former project name, fixed repository owner or machine path |

## 10. Backend and Qdrant (`compose.yaml`, `server/`)

First step towards answers from approved sources: Qdrant runs as an internal service, and the backend connects via its configuration and checks reachability. Before that, it loads and validates the CV data from a JSONL file of your own or from the fictional template ([CVData.md](./CVData.md)). The knowledge base stays empty. No collections, embeddings or content are created in Qdrant, there is no model connection and no HTTP server for the chat. The only public value the backend derives from the CV data is the name for the start page title, which the build writes into the delivered HTML (section 2). The chat is unaffected.

### 10.1 Structure

| File | Content |
| :--- | :--- |
| `compose.yaml` | Services `qdrant` (`qdrant/qdrant:v1.20.3`) and `backend` (`oven/bun:1.4.5-slim`), internal network `qdrant-intern`, named volumes for data store and snapshots |
| `.env.example` | Template of the local server configuration with fictional values. The real file `.env` is ignored by Git |
| `server/config.ts` | Reads `QDRANT_URL`, `QDRANT_API_KEY` and `QDRANT_TIMEOUT_MS` and rejects invalid values, naming the variable |
| `server/qdrant.ts` | Connection check: `GET /` returns the version, `GET /collections` the number of collections. Read-only requests only |
| `server/cv.ts` | Format and validation of the CV data: every line a JSON record, required fields, types, IDs, cross-references. Takes over only completely valid files |
| `server/cvFile.ts` | Loads the file from `CV_FILE` or, without `CV_FILE` or if the file is missing, the template |
| `server/examples/cv.example.jsonl` | Fictional CV data template, the only versioned JSONL file |
| `server/startPage.ts` | Name for the start page title: an approved display name from your own file, the sample name without one, otherwise the neutral title. `loadStartPageName` provides it to the build |
| `server/start.ts`, `server/main.ts` | Backend start (`bun server/main.ts`): read configuration, load CV data, check connection, report the result, set the exit code |

### 10.2 Backend configuration

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `QDRANT_URL` | yes | Base address of Qdrant with `http://` or `https://`, without credentials, query or fragment. Fixed to `http://qdrant:6333` in `compose.yaml` |
| `QDRANT_API_KEY` | no | Key the backend sends in the `api-key` header. `compose.yaml` requires it from `.env` and also sets it for Qdrant |
| `QDRANT_TIMEOUT_MS` | no | Maximum duration per request from `1` to `60000` milliseconds, default `2000`. It applies to connection setup and response |
| `CV_FILE` | no | Path of your own CV file, absolute or relative to the working directory. Without a value or if the file is missing, the template applies. `compose.yaml` sets `/data/cv.jsonl` when `CV_DIR` is given |
| `CV_DIR` | no | Only for `compose.yaml` in `.env`: directory outside the working tree containing `cv.jsonl`, mounted read-only at `/data` |

Address, key and the path of the CV file exist only in the server configuration. The browser and the code under `src/` do not know them. Messages name the address and the cause, never the key and never the path of the CV file.

### 10.3 Access for the backend only

- **No published port:** No service in `compose.yaml` has a `ports` entry. Qdrant opens `6333` only in the network `qdrant-intern` (`expose`); `docker port` reports nothing.
- **Internal, isolated network:** `qdrant-intern` is `internal: true`, so there is no route to the outside. With `com.docker.network.bridge.gateway_mode_ipv4` and `…_ipv6` set to `isolated`, the bridge additionally has no address on the host. This way even processes on the host cannot reach Qdrant via the container address. This requires Docker Engine 28 or later.
- **Only the backend in the network:** Besides `qdrant`, only `backend` is attached to `qdrant-intern`. Containers outside the network cannot resolve the name `qdrant`.
- **Key:** Qdrant requires the key from `.env` for all data endpoints. Without a valid key, `/collections` answers with `401`. Qdrant returns `/`, `/healthz`, `/livez` and `/readyz` without a key. They contain no content.
- **Only its own code and its own file:** The backend container sees only `./server` and the directory from `CV_DIR` (without a value `./server/examples`), both read-only, not the rest of the working copy and not `data/`. Both containers run with `no-new-privileges`.
- **No telemetry:** `QDRANT__TELEMETRY_DISABLED=true`. In the internal network there would be no route to the outside anyway.

### 10.4 Local data storage

The repository contains only infrastructure code, configuration templates and documentation; sample files use fictional data only. Real data stays on your own machine:

| Data | Default location | Protection from Git, build and deployment |
| :--- | :--- | :--- |
| Qdrant data store | Docker volume `its-me_qdrant-storage` (`/qdrant/storage` in the container) | Lives in Docker's data directory, outside the Git working tree |
| Qdrant snapshots | Docker volume `its-me_qdrant-snapshots` (`/qdrant/snapshots` in the container) | as above |
| Your own CV file | outside the working tree, path in `CV_FILE` or directory in `CV_DIR`. Optionally `data/cv.jsonl` for development | Not in the working tree. A copy under `data/` or any other JSONL file is covered by `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |
| Other real source files | `data/` in the repository or a location outside the working tree | `/data/` and `*.jsonl` in `.gitignore` and `.vercelignore` |
| Future index and embedding files | `data/` or a location outside the working tree | `/data/`, `embeddings/`, `*.npy` and `*.faiss` in `.gitignore` and `.vercelignore` |
| Exports and copied snapshots | `data/` | `/data/` and `*.snapshot` in `.gitignore` and `.vercelignore` |
| Server configuration with key | `.env` | `.env` and `.env.*` in `.gitignore` and `.vercelignore` |
| Your own portrait for the start page | `assets/portrait.webp` or `assets/portrait.png` | `/assets/` in `.gitignore`. The build copies it into `dist/`, because it is part of the delivered page |

`bun build` bundles only what `index.html` includes. Neither `server/` nor `data/` nor `.env` nor the file from `CV_FILE` end up in `dist/`, and only `dist/` is delivered. The only local file the build copies is your own portrait from `assets/`. `docker volume inspect its-me_qdrant-storage` shows the location of the volume. `docker compose down` keeps the volumes; only `docker compose down --volumes` deletes the data store and snapshots.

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
