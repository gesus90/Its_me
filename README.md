# Its me

![Bun 1.4.5](./docs/badges/bun.svg) ![React 19.3.1](./docs/badges/react.svg) ![TypeScript 6.0.3](./docs/badges/typescript.svg) ![Qdrant 1.20.3 · RAG chat](./docs/badges/qdrant.svg)

A neutral, cloneable template for your own personal website with an interactive CV, for job applications and presentations. The site is called "Its me!" and opens with a chat interface. The current stage is a static, clickable prototype that uses fictional sample data only: a single-page application whose one page URL is `/`, pre-rendered at build time. The site is available in German and English; the first visit follows the region of the browser locale (DE, AT and CH German, everything else English), and the switch "DE | EN" changes the language and remembers the choice in the browser only. A backend with Qdrant is prepared as an internal service with an empty knowledge base and a CV import. The start page title names the person presenting themselves: the build takes the display name your own CV file approves for publication and writes only that name into the delivered HTML. An optional portrait of your own from `assets/` presents the input field with open hands. The "Projekte" view lists projects with a title picture, short text, skills and links, and opens a detail panel with images, GIFs, video, code and embeds that load only on a click; the template shows marked fictional sample projects. A RAG import, started by hand through an OpenCode project skill, embeds entries approved for the public chat with a local model and stores them in Qdrant after a preview and an explicit approval. A second project skill, `profile-timeline`, creates AI images for the stations of the journey "Von der Schule bis heute" from your reference photos, only for runs you agree to, and the site shows only the images you approve one by one, marked "KI-Bild". On your own host, a release tool builds the site from a separate production data store with your approved content, binds every release to its commit and its data revision, switches only after a checked build and keeps your data through every deployment and rollback. There, the chat answers questions about your CV through a chat API of the same site: it searches only the entries approved for the chat with the local embedding model, answers unambiguous FAQ entries directly and other questions through a local answer model of your choice (Ollama, llama-server or vLLM), shows source cards from the evidence and gives no answer without evidence.

The template contains no personal data. Every profile, project and contact entry is fictional, including the sample name "Max Beispiel", which the start page shows marked as sample data as long as there is no CV file of your own. Real data stays outside Git.

## Quick start

Requires **Bun 1.4.5**.

```sh
git clone <repository-url> its-me
cd its-me
bun ci
bun run dev
```

The development server runs at `http://127.0.0.1:4173`. Demo states can be forced with `?zustand=laden`, `?zustand=keine-quelle` or `?zustand=fehler` ([DESIGN.md](./DESIGN.md), section 6).

## Checks and build

Run before every commit:

```sh
bun ci
bun run lint
bun run check
bun run test:frontend
bun run coverage
bun run build
```

`bun run build` writes the static build with the pre-rendered start page to `dist/`, and `bun run preview` serves it at `http://127.0.0.1:4174`. For changes to the UI, also run the browser E2E tests on all four target sizes. Playwright needs its browser once:

```sh
bunx playwright install --only-shell chromium
bun run test:e2e
```

For changes to the backend or infrastructure, also run the integration tests against an empty Qdrant instance (Docker Engine 28 or later with the Compose plugin, a local `.env` copied from `.env.example`):

```sh
docker compose up -d --wait qdrant
docker compose run --rm backend bun test ./server
```

For changes to the RAG import or the chat API, also run them with the local embedding model after the installation in [docs/Configuration.md](./docs/Configuration.md), section 11.3:

```sh
docker compose --profile rag up -d --wait qdrant embedding
docker compose run --rm --entrypoint bun rag-import test ./server
```

## Set up your own clone

1. Create your own private repository from the template (for example `<owner>/its-me`) and clone it as shown in the quick start.
2. Change the package name in `package.json` (default `its-me`) and the document title and description for both languages in `src/texts.ts` (default "Its me! – …"). `index.html` carries the English ones as the default language; the build takes them from `src/texts.ts`.
3. Replace the demo questions, demo answers, sources and contact in `src/demoData.ts`, the sample projects in `src/projects.ts`, the sample profile with facts, strengths, work samples and the journey "Von der Schule bis heute" in `src/profile.ts` and the career stations, skills and work samples in `src/experience.ts` with your own approved content, in German and English with the same IDs.
4. Adapt the tests in `tests/` and `e2e/` to your content, especially `tests/document.test.ts`, `tests/template.test.ts`, `tests/app.test.tsx`, `tests/chat.test.ts`, `e2e/nutzerwege.spec.ts`, `e2e/language.spec.ts`, `e2e/start-name.spec.ts`, `e2e/portrait.spec.ts`, `e2e/timeline.spec.ts` and `e2e/chat.spec.ts`, then run all checks.
5. Never commit credentials, private raw data or machine-specific paths. The Qdrant key belongs in `.env`; real source files, exports and snapshots belong in `data/`. Create your own CV file as a copy of `server/examples/cv.example.jsonl` outside the working tree and set its directory as `CV_DIR` in `.env` ([docs/CVData.md](./docs/CVData.md)).
6. For your name in the start page title, set `displayName` and `"publish": {"displayName": true}` in the profile of your file and build with `CV_FILE=<data-directory>/cv.jsonl bun run build`. Without approval the title stays neutral; without `CV_FILE` it shows the marked sample name ([docs/CVData.md](./docs/CVData.md), section 4). For the "Profil" view, fill in target role, strengths and work samples and approve each field and record for the profile; only approved content appears, and only records also approved for the chat offer a prepared question. Stations with a `kind` (`school`, `study`, `apprenticeship`, `job`) that are approved for the profile form the journey "Von der Schule bis heute" ([docs/CVData.md](./docs/CVData.md), section 9).
7. To answer from your own data later, create the data directory outside the working tree with `bun server/rag.ts init`, place your JSONL files there and approve records for the public chat with `"publish": {"chat": true}`. Load the local model once with `docker compose run --rm embedding-model`, then start the import in OpenCode with the project skill `rag-import`: it shows a preview and writes only after your explicit approval ([docs/Configuration.md](./docs/Configuration.md), section 11; [docs/CVData.md](./docs/CVData.md), section 8).
8. Optionally, create AI images for the stations of your journey: `bun server/timeline.ts init` creates a folder outside the working tree (`TIMELINE_DIR`), where you place one or more reference photos. Start the OpenCode project skill `profile-timeline`: it plans a run and asks for your consent to exactly that run before anything is created or sent to an image service, writes a preview of every variant with the styles of the journey at `390` and `1440 px`, and approves or discards only the variants you name. Build with `CV_FILE` and `TIMELINE_DIR`: only approved images appear, each at its station with "KI-Bild" ([docs/Configuration.md](./docs/Configuration.md), section 12).
9. Optionally, place a cut-out portrait of yourself presenting the input field with open hands as `assets/portrait.webp` or `assets/portrait.png`: 3:2, at least `1800 × 1200 px`, transparent background. `assets/` stays out of Git; `bun run build` checks the file, copies it into `dist/` and shows it between subtitle and input field. Without a file the start page has no image ([DESIGN.md](./DESIGN.md), section 4, portrait).
10. To let the chat answer from your approved entries, choose a local answer model and start the chat API ([docs/Configuration.md](./docs/Configuration.md), section 14): name the model service in `.env` with `CHAT_MODEL_URL` and `CHAT_MODEL_ID` (examples for Ollama, llama-server and vLLM are in `.env.example`), start it with `docker compose --profile chat --profile chat-llama-server up -d --wait` for the included llama-server example, and let your web server forward `/api/` on the address of the site to `127.0.0.1:8787`. A build with `CHAT_MODE=api` sends questions there, each with the last exchanges of the same tab, so that a follow-up can be understood; the model first decides whether a message needs evidence, a greeting gets a fixed friendly sentence, and every statement about you still comes from your approved entries. The release tool always builds that way. Another model service needs only a restart of the chat API, no new build.
11. To publish on your own host, keep your approved content in a production data store outside every repository: `bun server/site.ts init` creates it (`SITE_DATA_DIR`, default `~/.local/share/its-me/site`) with `published/` for `cv.jsonl`, the approved portrait and, through `bun server/site.ts publish-timeline`, the approved images of the journey, and `private/` for private originals. `bun server/site.ts preview <folder>` builds exactly the release you approve, and `bun server/site.ts deploy <commit> --expect <revision>` in the working tree of that commit builds it into `SITE_DIR/releases/<commit>-<revision>` and switches the web root `SITE_DIR/current` only after every check; `rollback`, `backup` and `restore` complete it ([docs/Configuration.md](./docs/Configuration.md), section 13).

## Documentation

- [AGENTS.md](./AGENTS.md) – Project context, directory boundaries and working rules for agents
- [GUIDELINES.md](./GUIDELINES.md) – Development, style and content guidelines
- [DESIGN.md](./DESIGN.md) – Colour tokens, typography, layout, chat states, experience section, rendering without JavaScript, language selection, the profile with its journey and the projects with their detail panel
- [docs/Configuration.md](./docs/Configuration.md) – Bun scripts, pre-rendering, indexing, TypeScript, CI, protected Vercel preview, backend, Qdrant, the RAG import and the image tool of the journey with their OpenCode skills, the production data store with releases bound to code and data, and the chat API with its HTTP contract and the local model services
- [docs/Tests.md](./docs/Tests.md) – Test levels, coverage per area, browser E2E, integration, measurement limits and missing tests
- [docs/CVData.md](./docs/CVData.md) – JSONL format of the CV data, storage of your own file, display name and chat approval and error messages
- [docs/Acceptance.md](./docs/Acceptance.md) – Reusable manual acceptance steps for the target sizes, the browser, the backend, the RAG import, the AI images of the journey, production releases and the chat API with the choice of the model service
