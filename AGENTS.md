# AGENTS.md

Working instructions for agents in the **Its me** repository.

## 1. Project context

**Its me** is a neutral, cloneable template for a personal website with an interactive CV, for example for job applications and presentations, with an independently designed chat interface as the start page. The start page is deliberately empty: a title that names the person presenting themselves, a subtitle and the input field, without sample question cards. The visible name of the website is "Its me!". In the first stage, the interface is built as a static, clickable prototype with fictional sample data only (demo questions, demo answers and demo source cards). It is a single-page application with the single page URL `/`, whose start page is pre-rendered by the build. The website is available in German and English: the language follows the region of the preferred browser locale on the first visit (DE, AT and CH German, everything else English), and a switch "DE | EN" changes it within the page and remembers the choice in the browser. Answers of the public chat from a real RAG backend, GDPR checks for real user data and the concrete CIS selection for later production hosting follow in a later stage. So far the infrastructure, the reading of the CV data and a manual RAG import are prepared: Qdrant as an internal service without a published port, a connection check in the backend under `server/`, a server-side import of the CV data from your own JSONL file outside the Git working tree or from the fictional template, and a RAG import that an OpenCode project skill (`.opencode/skills/rag-import/SKILL.md`) starts by hand. The import reads JSONL files from a data directory outside the working tree (`RAG_DATA_DIR`, created empty by `bun server/rag.ts init`), embeds only records approved with `"publish": {"chat": true}` with a local embedding model in its own internal network and writes them with text and source reference into Qdrant, but only after a preview without writing and the explicit approval of its plan. OpenCode sees only kinds of changes, counts, technical IDs and error messages, never source data or embeddings. On a fresh installation the knowledge base stays empty; the chat still answers from demo data. The only public values derived from the CV data are an explicitly approved display name for the start page title and the content explicitly approved for the profile (`"publish"` per profile field and `"publish": {"profile": true}` per station, skill and project, separate from the chat approval); the build writes them into the delivered HTML. The "Profil" view is the entry for job applications: it shows the main profile with target role, facts, up to three strengths with evidence and up to two work samples whose details name the own role, contribution, result and a source, and, below it, the journey "Von der Schule bis heute" with a sticky block, time-lapse and buttons that prepare an editable chat question. Evidence and work samples of your own file offer such a question only if their record is also approved for the chat. Without your own CV file it shows a marked fictional sample profile, with your own file only the approved content, including the journey from the stations that name a `kind` (school, studies, apprenticeship, work) and are approved for the profile. AI images of these stations come only from the OpenCode project skill `profile-timeline` (`.opencode/skills/profile-timeline/SKILL.md`) with the image tool `bun server/timeline.ts`: it reads reference photos from a folder outside the Git working tree (`TIMELINE_DIR`), plans a run and creates variants only after the explicit consent of the person to exactly that run (an external image service receives photos only then; the local placeholder sends nothing), checks every image (3:2, at least `1800 × 1200 px`, transparent PNG, head and hands uncut with room above the head, colour without filter, no colour fringe), records model, prompt, settings, origin of the reference photos and checksum in a local manifest and shows a preview with the real styles of the journey at 390 and 1440 px. Only a variant the person approves one by one reaches the build, at its station ID, marked "KI-Bild"; without an approved image the station stays text. Without your own CV file the title shows the fictional name "Max Beispiel" marked as sample data, with your own file but without an approved name a neutral title. For a production host, a release tool (`bun server/site.ts`) keeps the approved content in a production data store outside every repository (`SITE_DATA_DIR`, with `published/` for the CV file, the approved main portrait and the approved images of the journey with their approvals, and `private/` for private originals), builds a release from a checked copy of `published/` with explicit data paths, binds it to its Git commit and data revision (`SITE_DIR/releases/<commit>-<revision>`), stops on missing, invalid or inconsistent data, switches the web root `SITE_DIR/current` atomically only after a checked build, never writes into the data store, and offers a private preview, rollback, backup and restore into a separate folder. Optionally the person provides a cut-out portrait of their own in the local, Git-ignored folder `assets/` (`assets/portrait.webp` or `assets/portrait.png`); the build checks it, copies it into the build and shows it between subtitle and input field, where the person presents the input field with open hands. Without such a file the start page has no image block at all.

Binding source documents in the repository:
- [README.md](./README.md) – Overview, quick start, checks and build, setting up your own clone
- [DESIGN.md](./DESIGN.md) – Binding design, colour, typography and layout rules, including the chat states, the experience section, the profile with its journey and rendering without JavaScript
- [GUIDELINES.md](./GUIDELINES.md) – Binding development, style and content rules
- [docs/Configuration.md](./docs/Configuration.md) – Details on Bun, pre-rendering, indexing, TypeScript, Vercel, GitHub Actions, backend, Qdrant, the RAG import, the image tool of the journey and the production data store with its releases
- [docs/Tests.md](./docs/Tests.md) – Test levels, coverage per area with thresholds and actual values, browser E2E, measurement limits, exceptions and missing tests
- [docs/CVData.md](./docs/CVData.md) – Format of the JSONL template with required fields and types, storage of your own file, display name approval, validation and protection of the data
- [docs/Acceptance.md](./docs/Acceptance.md) – Reusable manual acceptance steps

## 2. Tech stack and configuration

Verified state according to `package.json`, `tsconfig.json`, `vercel.json`, `compose.yaml` and `.github/workflows/ci.yml`:
- **Runtime / package manager / bundler:** Bun `1.4.5` (`packageManager: "bun@1.4.5"`)
- **UI library:** React `19.3.1` and ReactDOM `19.3.1`
- **Language:** TypeScript `6.0.3` with `"strict": true` and `"noEmit": true`
- **Tests:** `bun test` with Happy DOM for unit and component tests, Istanbul for separate frontend and backend coverage, Playwright `1.65.2` with Chromium for the browser E2E tests
- **Static build:** `bun build` bundles into `dist/`, then `scripts/prerender.mjs` takes the name for the start page title from the backend module `server/startPage.ts` (with `CV_FILE` from the build environment), checks and copies an optional portrait from `assets/` (`src/portrait.ts`), pre-renders the start page with `react-dom/server` into `dist/index.html` and points the stylesheet at the preloaded font files. In the browser, `hydrateRoot` takes over the HTML.
- **Preview deployment:** Static build into `dist/` for protected Vercel previews; production builds on Vercel are skipped via `ignoreCommand`.
- **Backend infrastructure:** `compose.yaml` with Qdrant `v1.20.3` as an internal service without a published port and the backend in the image `oven/bun:1.4.5-slim`, Docker Engine 28 or later with the Compose plugin. The backend uses Bun's built-in APIs only; there is no Qdrant package. Details in [docs/Configuration.md](./docs/Configuration.md), section 10.
- **Image tool of the journey:** `bun server/timeline.ts` and `bun scripts/timeline-preview.mjs` on the host with Bun's built-in APIs only (PNG via the built-in zlib), local placeholder by default, optional external image service with an OpenAI-compatible endpoint `/v1/images/edits` (`IMAGE_*` in `.env`). Details in [docs/Configuration.md](./docs/Configuration.md), section 12.
- **Release tool:** `bun server/site.ts` on the host with Bun's built-in APIs only; it runs the build command from `package.json` with the paths of a checked copy of the production data store and switches releases with symbolic links. Details in [docs/Configuration.md](./docs/Configuration.md), section 13.
- **RAG import:** Profile `rag` in `compose.yaml` with the local embedding model (Text Embeddings Inference `cpu-1.8` with `BAAI/bge-m3`, model files pinned in `scripts/embedding-model.json`) in the internal network `embedding-intern` and the import `rag-import` (`bun server/rag.ts`); profile `rag-setup` with the one-off model download. No external embedding provider and no provider key. Details in [docs/Configuration.md](./docs/Configuration.md), section 11.

## 3. Directory structure and boundaries

Current structure of the repository:
- `index.html` – HTML entry point (`lang="en"` with the English title and description as the default language, `noindex, nofollow`, includes `src/styles.css` and `src/main.tsx`)
- `src/` – TypeScript/React source code: entry `src/main.tsx`, pre-rendering in both languages `src/staticPage.tsx`, interface `src/App.tsx` and `src/components/` (language switch `src/components/LanguageSwitch.tsx`, title block `src/components/HeroTitle.tsx` and `src/components/HeroPills.tsx`, portrait `src/components/HeroPortrait.tsx`, profile `src/components/ProfileView.tsx` with the journey "Von der Schule bis heute" `src/components/Journey.tsx`), name for the start page title and its reading from the pre-rendered HTML `src/startName.ts`, file requirements, address and reading of the portrait `src/portrait.ts`, chat logic `src/chat.ts`, language rule, storage of the choice and inline script for the first paint `src/language.ts`, interface texts in both languages `src/texts.ts`, sample data `src/demoData.ts`, experience content `src/experience.ts`, sample profile, public profile with its stations and its reading from the pre-rendered HTML, station order and years, address of approved images of the journey `src/profile.ts`, preview page of the image tool `src/timelinePreview.tsx`, stylesheet `src/styles.css`
- `fonts/` – Locally served font files (`Outfit.woff2`, `GeistMono.woff2`) with their OFL licence texts
- `tests/` – Unit and component tests and shared test helpers (`tests/dom.ts`)
- `e2e/` – Browser E2E tests with Playwright (`e2e/nutzerwege.spec.ts`, language selection `e2e/language.spec.ts`, start page title with a CV file of your own `e2e/start-name.spec.ts`, portrait `e2e/portrait.spec.ts` with the fictional placeholder from `e2e/portraitImage.ts`, profile and journey with sample data and with approved content of a fictional CV file `e2e/profile.spec.ts`, AI images of the journey and the preview of the image tool `e2e/timeline.spec.ts`, all builds from `e2e/serve-build-case.ts` and `e2e/buildCases.ts`, isolation and helpers in `e2e/fixtures.ts`), configuration in `playwright.config.ts`
- `server/` – Backend code and its tests (`*.test.*`): configuration `server/config.ts`, Qdrant connection check and requests `server/qdrant.ts`, format and validation of the CV data `server/cv.ts`, loading `server/cvFile.ts`, name for the start page title and its loading for the build together with the profile `server/startPage.ts`, public profile from the approvals for the profile `server/profilePage.ts`, fictional template `server/examples/cv.example.jsonl` (the only versioned JSONL file), start `server/start.ts` and `server/main.ts`, RAG import with entry point `server/rag.ts`, commands `server/ragImport.ts`, configuration `server/ragConfig.ts`, sources `server/ragSources.ts`, entries `server/ragEntries.ts`, collection access `server/ragIndex.ts`, plan `server/ragPlan.ts` and local model client `server/embedding.ts`, simulated services for its tests `server/ragFakes.test.ts`, image tool of the journey with entry point `server/timeline.ts`, commands `server/timelineCommands.ts`, configuration `server/timelineConfig.ts`, poses and prompts `server/timelinePrompt.ts`, local placeholder `server/timelinePlaceholder.ts`, client of an external image service `server/timelineService.ts`, PNG reading and writing `server/png.ts`, image checks `server/timelineImage.ts`, manifest `server/timelineManifest.ts`, data of the preview `server/timelinePreview.ts` and approved images for the build `server/timelineBuild.ts`, release tool with entry point `server/site.ts`, commands `server/siteCommands.ts`, configuration `server/siteConfig.ts`, data store, data revision and checks `server/siteData.ts`, production build, output check, releases and lock `server/siteRelease.ts`, backup and restore `server/siteBackup.ts` and shared fictional data for its tests `server/siteFixtures.test.ts`, shared values for directly built CV records `server/cvFixtures.test.ts`, integration tests `server/qdrant.integration.test.ts`, `server/cv.integration.test.ts` and `server/rag.integration.test.ts`. Measured in the separate backend coverage
- `.opencode/skills/rag-import/SKILL.md` – OpenCode project skill that runs the preview and, after explicit approval, the apply of the RAG import; it never reads source data
- `.opencode/skills/profile-timeline/SKILL.md` – OpenCode project skill that plans AI images for the stations of the journey, runs a plan only after the explicit consent to that run, writes the preview and approves or discards single variants only on explicit instruction; it never looks at reference photos, variants, the manifest or keys
- `compose.yaml`, `.env.example` – Qdrant and backend in the internal network, embedding model, import and model download of the RAG import, template of the local server configuration with fictional values
- `.vercelignore` – Excludes local server configuration and local data from uploads
- `scripts/` – Build, check and setup scripts (`scripts/prerender.mjs` for pre-rendering with the name for the start page title, the approved images of the journey and the font file references, `scripts/timeline-preview.mjs` for the preview of the image tool, `scripts/check-coverage.mjs` for Bun's own coverage, `scripts/measure-coverage.mjs` with `scripts/coverage-config.mjs` and `scripts/coverage-preload.mjs` for the separate coverage per area, `scripts/serve-dist.mjs` for serving the build locally, `scripts/download-embedding-model.mjs` with `scripts/embedding-model.json` for the one-off download of the pinned embedding model)
- `docs/` – Technical documentation and configuration descriptions, local README badges under `docs/badges/`
- `.github/workflows/ci.yml` – GitHub Actions CI workflow
- `dist/`, `coverage/`, `test-results/`, `node_modules/`, `.vercel/` – Generated or local directories (excluded in `.gitignore`)
- `assets/` – Your own portrait for the start page (`portrait.webp` or `portrait.png`), local only (excluded in `.gitignore`, not in `.vercelignore`, because the build copies it into the delivered page). Never commit a real photo
- `.env`, `data/` – Local server configuration and local data such as real source files, exports and snapshots (excluded in `.gitignore` and `.vercelignore`). Your own CV file lives outside the working tree (`CV_FILE` or `CV_DIR`), optionally under `data/cv.jsonl` for development. The source files of the RAG import live in the data directory outside the working tree (`RAG_DATA_DIR`, default `~/.local/share/its-me/data`); the import refuses a directory inside it. Reference photos, variants, preview and manifest of the image tool live in `TIMELINE_DIR` outside the working tree (default `~/.local/share/its-me/timeline`); the tool refuses a folder inside it. The production data store of the release tool lives in `SITE_DATA_DIR` outside every repository (default `~/.local/share/its-me/site`, mode `700`), its backups in new folders outside the working tree and the releases in `SITE_DIR`; the tool refuses paths inside the working tree. The Qdrant data store with the embeddings and the model files live in Docker volumes outside the working tree
- `tmp/` – Only allowed location for temporary files inside the working tree (`/tmp/` in `.gitignore` and `.vercelignore`); never committed

Rules for changes:
- Application logic and components belong under `src/`.
- Static fonts for local delivery belong under `fonts/` (or `public/fonts/`, depending on the bundler configuration) and must not be loaded from external font CDNs.
- Never store credentials, API keys or private configuration values in the repository. Local values belong in `.env`, real data in `data/` or outside the working tree.
- Put generated artefacts and temporary files outside the repository. If a temporary folder inside the working tree is unavoidable, use only `tmp/` at the repository root and confirm with `git check-ignore tmp/<file>` that it is ignored.
- The template stays neutral: no personal names, account names, real CV content, private contact details or machine-specific paths in documentation, default configuration, visible texts, sample data and tests. Examples are fictional; repository addresses are placeholders (for example `<owner>/its-me`).
- Language: repository documentation, code comments, test comments, CSS comments and TypeDoc are written in English. Visible website texts exist in German and English (`src/texts.ts`, `src/demoData.ts`, `src/experience.ts`, `src/profile.ts`); every new or changed visible text is maintained in both languages. Backend messages stay German.

## 4. Binding working rules

1. **Read before changing:** Before every code or configuration change, read `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md` and the affected files completely.
2. **No unrequested scope:** Implement only what belongs to the task at hand. Do not build a productive backend connection or real data storage while only the static prototype is requested.
3. **Check mobile, tablet and desktop:** Interface changes must work on smartphone (`390 × 844`), tablet portrait (`820 × 1180`), tablet landscape (`1180 × 820`) and desktop (`1440 × 900`).
4. **Dark mode only:** In the first stage there is only dark mode and no login or header elements on the left. Details are in [DESIGN.md](./DESIGN.md).
5. **Document configuration changes:** Update [docs/Configuration.md](./docs/Configuration.md) at the same time as any change to scripts, compiler options, CI workflows or Vercel settings.
6. **Maintain tests (permanently):** With every functional change and every bug fix, update the tests in the same commit. A bug fix gets a test that fails without it. Fix the root cause instead of weakening tests, thresholds or exceptions. Run the complete relevant checks from section 5 again on the final state. Details in [docs/Tests.md](./docs/Tests.md), section 7.

## 5. Verification before completion

Run these commands in the repository before completing a task.

```sh
bun ci
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
```

For interface changes, also run `bun run test:e2e` (browser E2E on all four target sizes) and check the local development server (`bun run dev` at `http://127.0.0.1:4173`) or the static build (`bun run preview` at `http://127.0.0.1:4174`) in the browser at smartphone, tablet and desktop widths.

For backend or infrastructure changes, also run the integration tests against an empty Qdrant instance in the internal network ([docs/Configuration.md](./docs/Configuration.md), section 10.5):

```sh
docker compose up -d --wait qdrant
docker compose run --rm backend bun test ./server
```

For changes to the RAG import, also run the backend tests with the local embedding model in the import container ([docs/Configuration.md](./docs/Configuration.md), section 11.8):

```sh
docker compose --profile rag up -d --wait qdrant embedding
docker compose run --rm --entrypoint bun rag-import test ./server
```

## 6. No planning references in project content

References to tickets, epics, initiatives, milestones or other internal planning numbers are forbidden in **all** content of this repository. This applies to:
- Markdown documents (`README.md`, `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md`, `docs/`)
- Source code, comments and type documentation
- Tests, test descriptions and error messages
- UI texts and sample data
- Commit messages, branch names and pull request texts

Always describe behaviour, rules and reasons directly and self-explanatorily, without referring to internal planning systems.

## 7. Open points (prototype phase)

The following topics are not finally decided yet and must not be assumed as resolved on your own:
- Final wording of the page title (the current heading, document title and description are provisional in both languages)
- Approval for indexing: `noindex, nofollow` stays set until the person responsible for the site approves indexing
- Approved personal details for profile, career stations, work samples and contact
- Elaboration of the privacy page
- Concrete selection of the approved RAG data sources, GDPR review (including data flows and retention) and CIS requirements for later production hosting
- Choice of the external image service for the AI images of the journey and its review for real reference photos (data flow, retention, terms of use)
