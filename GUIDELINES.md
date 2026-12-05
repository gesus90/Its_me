# GUIDELINES.md

Uniform development, style and documentation guidelines for **Its me**.

## 1. General principles

- **Clarity over brevity:** Code and documentation must be easy to read for people and unambiguous to check for tools.
- **Small, focused units:** Functions, components and files stay manageable and do exactly one job.
- **No hidden side effects:** Without `CHAT_MODE=api` the site uses local sample data only. Its only network request is a question to the chat API of the same site (`POST /api/chat` in `src/chatApi.ts`), with at most the last three exchanges of the same tab, and only in a build with `CHAT_MODE=api`; an embedded page of a project loads from its server only after the visitor presses "Laden" and runs in a sandbox, and links open other sites only on a click, in a new tab; there is no tracking and no persistent storage of chat input, neither in the browser, where the conversation lives only in the memory of the tab, nor in the chat API, which keeps no conversation and whose log names no question, no history and no evidence. Source data and embeddings of the RAG import stay on the server: the embedding model and the answer model run locally, the import writes only after an approved preview, and its output names no source data. The only value stored in the browser is the manual language choice in `localStorage` (`src/language.ts`); there are no cookies.
- **Neutral template, fictional examples:** The repository is a cloneable template. Texts, sample data, tests and documentation stay generic and fictional so that anyone can clone the template and fill it with their own content. Personal names, account names, real CV content, private contact details and machine-specific paths do not belong in the repository; repository addresses are placeholders (for example `<owner>/its-me`).
- **One page URL:** New areas are added as views of the same page at `/`, not as separate routes, hash addresses or additional HTML documents. Content that should be readable without JavaScript belongs in the pre-rendered HTML.
- **German and English UI, English repository:** Every visible interface text exists in German and English: fixed interface texts in `src/texts.ts`, demo answers, sources and areas in `src/demoData.ts`, the CV in `src/experience.ts`, the sample profile with its journey in `src/profile.ts`, the sample projects in `src/projects.ts`, with the same IDs and structure in both languages. A new visible text is added in both languages in the same commit; components read their texts for the visible language and contain no literal interface texts. Repository documentation (`README.md`, `AGENTS.md`, `GUIDELINES.md`, `DESIGN.md`, `docs/`), code comments, test comments, CSS comments and TypeDoc are written in English. Technical identifiers (symbols, file names in code, CSS variables) follow the usual English TypeScript/web conventions. Quoted interface texts keep their German wording.

## 2. TypeScript

The TypeScript configuration (`tsconfig.json`) enforces `"strict": true` and `"noEmit": true` based on `ES2022` and `react-jsx`.

- **No implicit `any` types:** Type all function parameters, the return values of more complex functions and data structures explicitly. Avoid `any`; if types are unknown, use `unknown` and narrow it properly.
- **Null safety:** Check for `null` and `undefined` explicitly (as `src/main.tsx` does when checking the root element). Do not use unchecked `!` non-null assertions.
- **Naming:**
  - `PascalCase` for React components, interfaces and type aliases
  - `camelCase` for variables, functions and props
  - `UPPER_SNAKE_CASE` for fixed module-level constants
- **Imports:** External packages first, then internal modules and stylesheets. Do not leave unused imports.

## 3. React components

- **Function components:** Use function components only, with clear, typed props (`interface` or `type`).
- **Keep state local and traceable:** Keep state as close as possible to the component that uses it; compute derived values directly instead of storing them redundantly in state.
- **Semantic HTML and accessibility:**
  - Use the correct elements (`<header>`, `<nav>`, `<main>`, `<aside>`, `<button>` instead of clickable `<div>`s).
  - Keep visible focus states for keyboard navigation.
  - Set meaningful `aria-label` attributes on icon-only buttons (for example the send button and the close button in the source panel).

## 4. CSS and responsiveness

- **Container queries and CSS custom properties:** Layout adjustments of the chat and card grid follow the design using container queries (`container-type: inline-size`) and central CSS variables (see [DESIGN.md](./DESIGN.md)).
- **No external loading at runtime:** Fonts (`Outfit`, `Geist Mono`) are served from the project's own build, not via external CDN links. Fonts are set only via `--font-sans` and `--font-mono` (see [DESIGN.md](./DESIGN.md), section 3).
- **Dark mode only (first stage):** Reference all colours via the defined dark mode tokens instead of scattering fixed hex values across components.

## 5. Comments and documentation

- **Why, not what:** Inline comments do not explain *what* the code does but *why* a particular decision was made (for example a workaround or a deliberate limitation).
- **TypeDoc for exported interfaces:** Exported helper functions, data models and component props get a short TypeDoc comment (`/** … */`) if their purpose is not already clear from the name.
- **Keep documentation current:** Every change to build scripts, dependencies, CI checks or deployment rules must be documented in [docs/Configuration.md](./docs/Configuration.md).
- **Durable documentation only:** The repository contains reusable documentation such as rules, configuration and repeatable test steps ([docs/Acceptance.md](./docs/Acceptance.md)). One-off acceptance reports, measurement logs and other run-specific results are kept outside the repository.
- **Temporary files:** Generated artefacts and temporary files are created outside the repository. If a temporary folder inside the working tree is unavoidable, use only `tmp/` at the repository root (ignored via `/tmp/`), check it with `git check-ignore`, and never commit its content.

## 6. Quality assurance

Run the installation and the project checks before every commit.
1. `bun ci` installs cleanly from `bun.lock`.
2. `bun run lint` checks application and test code.
3. `bun run check` runs the TypeScript type check.
4. `bun run test:frontend` runs the unit and component tests. `bun run coverage` measures frontend and backend separately and requires 100 % for statements, branches, functions and lines in each area.
5. `bun run build` creates the static bundle in `dist/` and pre-renders the start page into `dist/index.html`.
6. For interface changes, `bun run test:e2e` checks the most important user journeys in the browser on all four target sizes. For backend or infrastructure changes, `docker compose run --rm backend bun test ./server` checks the integration with an empty Qdrant instance, and for changes to the RAG import `docker compose run --rm --entrypoint bun rag-import test ./server` with the local embedding model.
7. No generated artefacts (`dist/`, `coverage/`, `test-results/`, `node_modules/`, `.vercel/`), no temporary files (`tmp/`) and no local data (`.env`, `data/`, JSONL files, snapshots, Qdrant data store) are committed.

### Maintaining tests

With every functional change and every bug fix, the following applies permanently:
- Update the tests in the same commit. New or changed paths get tests; a bug fix gets a test that fails without it.
- Fix the root cause. Tests, thresholds and exceptions are not weakened to pass a check. New coverage exceptions need a justification in [docs/Tests.md](./docs/Tests.md).
- Run the complete relevant checks again on the final state, even if only part of the code was changed before.

## 7. No ticket or planning references

Ticket names, ticket numbers, epic names, milestone IDs and other internal planning numbers must **never** appear in documentation, source code, comments, tests, UI texts or commit messages.

Examples of forbidden references:
- Project keys with a running number (in any spelling, with hyphen, underscore or space)
- Phrases such as "see ticket …", "according to epic …" or "implemented in work package …"

All rules, configurations and architecture decisions are described directly and self-contained so that they are fully understandable without access to a planning system.
