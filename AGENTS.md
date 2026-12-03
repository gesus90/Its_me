# AGENTS.md

Working instructions for agents in the **Its me** repository.

## 1. Project context

**Its me** is a neutral, cloneable template for a personal website with an interactive CV, for example for job applications and presentations, with an independently designed chat interface as the start page. The start page is deliberately empty: a title that names the person presenting themselves, a subtitle and the input field, without sample question cards. The visible name of the website is "Its me!". In the first stage, the interface is built as a static, clickable prototype with fictional sample data only (demo questions, demo answers and demo source cards). It is a single-page application with the single page URL `/`, whose start page is pre-rendered by the build. The website is available in German and English: the language follows the region of the preferred browser locale on the first visit (DE, AT and CH German, everything else English), and a switch "DE | EN" changes it within the page and remembers the choice in the browser. A real RAG backend (with real user data kept locally outside Git only), GDPR checks for real user data and the concrete CIS selection for later production hosting follow in a later stage. So far only the infrastructure and the reading of the CV data are prepared: Qdrant as an internal service without a published port and with an empty knowledge base, a connection check in the backend under `server/`, and a server-side import of the CV data from your own JSONL file outside the Git working tree or from the fictional template. The only public value derived from the CV data is an explicitly approved display name for the start page title; the build writes it into the delivered HTML. Without your own CV file the title shows the fictional name "Max Beispiel" marked as sample data, with your own file but without an approved name a neutral title. Optionally the person provides a cut-out portrait of their own in the local, Git-ignored folder `assets/` (`assets/portrait.webp` or `assets/portrait.png`); the build checks it, copies it into the build and shows it between subtitle and input field, where the person presents the input field with open hands. Without such a file the start page has no image block at all.

Binding source documents in the repository:
- [README.md](./README.md) – Overview, quick start, checks and build, setting up your own clone
- [DESIGN.md](./DESIGN.md) – Binding design, colour, typography and layout rules, including the chat states, the experience section and rendering without JavaScript
- [GUIDELINES.md](./GUIDELINES.md) – Binding development, style and content rules
- [docs/Configuration.md](./docs/Configuration.md) – Details on Bun, pre-rendering, indexing, TypeScript, Vercel, GitHub Actions, backend and Qdrant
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

## 3. Directory structure and boundaries

Current structure of the repository:
- `index.html` – HTML entry point (`lang="en"` with the English title and description as the default language, `noindex, nofollow`, includes `src/styles.css` and `src/main.tsx`)
- `src/` – TypeScript/React source code: entry `src/main.tsx`, pre-rendering in both languages `src/staticPage.tsx`, interface `src/App.tsx` and `src/components/` (language switch `src/components/LanguageSwitch.tsx`, title block `src/components/HeroTitle.tsx` and `src/components/HeroPills.tsx`, portrait `src/components/HeroPortrait.tsx`), name for the start page title and its reading from the pre-rendered HTML `src/startName.ts`, file requirements, address and reading of the portrait `src/portrait.ts`, chat logic `src/chat.ts`, language rule, storage of the choice and inline script for the first paint `src/language.ts`, interface texts in both languages `src/texts.ts`, sample data `src/demoData.ts`, experience content `src/experience.ts`, stylesheet `src/styles.css`
- `fonts/` – Locally served font files (`Outfit.woff2`, `GeistMono.woff2`) with their OFL licence texts
- `tests/` – Unit and component tests and shared test helpers (`tests/dom.ts`)
- `e2e/` – Browser E2E tests with Playwright (`e2e/nutzerwege.spec.ts`, language selection `e2e/language.spec.ts`, start page title with a CV file of your own `e2e/start-name.spec.ts`, portrait `e2e/portrait.spec.ts` with the fictional placeholder from `e2e/portraitImage.ts`, all builds from `e2e/serve-build-case.ts` and `e2e/buildCases.ts`, isolation and helpers in `e2e/fixtures.ts`), configuration in `playwright.config.ts`
- `server/` – Backend code and its tests (`*.test.*`): configuration `server/config.ts`, Qdrant connection check `server/qdrant.ts`, format and validation of the CV data `server/cv.ts`, loading `server/cvFile.ts`, name for the start page title and its loading for the build `server/startPage.ts`, fictional template `server/examples/cv.example.jsonl` (the only versioned JSONL file), start `server/start.ts` and `server/main.ts`, integration tests `server/qdrant.integration.test.ts` and `server/cv.integration.test.ts`. Measured in the separate backend coverage
- `compose.yaml`, `.env.example` – Qdrant and backend in the internal network, template of the local server configuration with fictional values
- `.vercelignore` – Excludes local server configuration and local data from uploads
- `scripts/` – Build and check scripts (`scripts/prerender.mjs` for pre-rendering with the name for the start page title and the font file references, `scripts/check-coverage.mjs` for Bun's own coverage, `scripts/measure-coverage.mjs` with `scripts/coverage-config.mjs` and `scripts/coverage-preload.mjs` for the separate coverage per area, `scripts/serve-dist.mjs` for serving the build locally)
- `docs/` – Technical documentation and configuration descriptions, local README badges under `docs/badges/`
- `.github/workflows/ci.yml` – GitHub Actions CI workflow
- `dist/`, `coverage/`, `test-results/`, `node_modules/`, `.vercel/` – Generated or local directories (excluded in `.gitignore`)
- `assets/` – Your own portrait for the start page (`portrait.webp` or `portrait.png`), local only (excluded in `.gitignore`, not in `.vercelignore`, because the build copies it into the delivered page). Never commit a real photo
- `.env`, `data/` – Local server configuration and local data such as real source files, exports and snapshots (excluded in `.gitignore` and `.vercelignore`). Your own CV file lives outside the working tree (`CV_FILE` or `CV_DIR`), optionally under `data/cv.jsonl` for development. The Qdrant data store lives in Docker volumes outside the working tree
- `tmp/` – Only allowed location for temporary files inside the working tree (`/tmp/` in `.gitignore` and `.vercelignore`); never committed

Rules for changes:
- Application logic and components belong under `src/`.
- Static fonts for local delivery belong under `fonts/` (or `public/fonts/`, depending on the bundler configuration) and must not be loaded from external font CDNs.
- Never store credentials, API keys or private configuration values in the repository. Local values belong in `.env`, real data in `data/` or outside the working tree.
- Put generated artefacts and temporary files outside the repository. If a temporary folder inside the working tree is unavoidable, use only `tmp/` at the repository root and confirm with `git check-ignore tmp/<file>` that it is ignored.
- The template stays neutral: no personal names, account names, real CV content, private contact details or machine-specific paths in documentation, default configuration, visible texts, sample data and tests. Examples are fictional; repository addresses are placeholders (for example `<owner>/its-me`).
- Language: repository documentation, code comments, test comments, CSS comments and TypeDoc are written in English. Visible website texts exist in German and English (`src/texts.ts`, `src/demoData.ts`, `src/experience.ts`); every new or changed visible text is maintained in both languages. Backend messages stay German.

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
