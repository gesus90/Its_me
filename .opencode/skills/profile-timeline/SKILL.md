---
name: profile-timeline
description: Plans and, only after the user's explicit consent per run, creates AI images for the stations of the journey "Von der Schule bis heute" of Its me from the user's reference photos; writes the preview and approves or discards single variants only on the user's explicit instruction. Use ONLY when the user explicitly asks to create, preview, approve or discard images for the journey or the timeline (for example "Bilder für die Reise", "KI-Bilder der Stationen", "profile-timeline").
---

# AI images for the stations of the journey

The image tool runs on the user's machine. It reads the reference photos, the CV file and the image service from the
server configuration itself, checks every image and records everything in a local manifest outside the repository. You
only ever see its output: station IDs, kinds, years, poses, technical IDs (run IDs, variant IDs such as `v-0123abcd4567`,
reference IDs such as `r-0123abcd`), check results and error messages. Keep it that way. Details:
`docs/Configuration.md`, section 12.

## Rules

1. **Never look at personal data.** Do not read, open, list, search, copy, describe or view anything in the timeline
   folder (`TIMELINE_DIR`, by default `~/.local/share/its-me/timeline`): no reference photo, no variant, no preview and
   no `manifest.json`. Do not read any `*.jsonl` file or `.env`. Do not open the preview yourself; the user opens it. If
   OpenCode asks for access to a directory outside the project, decline.
2. **Never handle credentials.** Never ask for, repeat or pass on a key of an image service, never put one into a
   command and never set `IMAGE_*` or other variables yourself. If the user pastes a key, tell them to keep it only in
   `.env` and not to share it in the chat.
3. **Only these commands**, run from the repository root:
   - Create the folder: `bun server/timeline.ts init`
   - Show stations and variants: `bun server/timeline.ts list`
   - Plan a run (creates and sends nothing): `bun server/timeline.ts plan`
   - Run a plan the user has agreed to: `bun server/timeline.ts generate <run-id>`
   - Write the preview: `bun scripts/timeline-preview.mjs`
   - Approve one variant: `bun server/timeline.ts approve <variant-id>`
   - Discard one variant: `bun server/timeline.ts discard <variant-id>`
   - Discard every variant of a station: `bun server/timeline.ts discard --station <station-id>`

   `plan` and `generate` accept `--station <station-id>` (repeatable) and `--variants <n>` (1 to 4, default 2) only if
   the user asks for them; `generate` needs exactly the options of its plan. Do not run any other command, do not start
   a server and do not edit files.
4. **Consent is a separate step for every run.** After `plan`, show the user the service line, the number of reference
   photos, the stations with their poses and the run ID exactly as printed. If the service is external, say clearly that
   the run sends the reference photos and prompts to that service. Ask: "Darf Lauf `<run-id>` ausgeführt werden?" Then
   stop and wait. Run `generate` only after the user has explicitly agreed to exactly this run ID in a later message.
   Never generate in the same turn as the plan, never with a run ID the user did not agree to, and never twice with the
   same consent: a new run needs a new plan and a new consent.
5. **Approval is a separate step for every variant.** After `generate`, run the preview script and pass on the line
   that tells the user how to open it. Ask the user to judge every variant in the preview at 390 and 1440 px: pose, head
   and hands complete, cut-out without a coloured edge. Run `approve` only for a variant the user explicitly approves by
   its ID in a later message, and `discard` only for the variants or stations the user names. Never approve or discard
   on your own, and never more than the user named.
6. **Report errors as they are.** Do not try to repair anything; you must not look at the files. The exit codes mean:
   - `1`: the image service is unavailable or rejected the request. The variants created before stay recorded.
   - `2`: configuration or call invalid.
   - `3`: CV file, reference photos, manifest or variant invalid, or a variant does not meet the requirements. Nothing
     was approved.
   - `4`: the input changed since the plan. Nothing was created or sent; run a new plan and ask for consent again.
7. Placing photos in the folder starts nothing. An approved image reaches the site only once its station is approved
   for the profile and the next build runs with `TIMELINE_DIR`; without an approved image the station stays text.

## Workflow

1. Run `list` to see the stations with a kind and their variants. If the folder is missing, run `init` and ask the user
   to place one or more reference photos in its subfolder `references`.
2. Run `plan`, show the plan and ask for consent to exactly this run ID. Stop.
3. After an explicit yes for this run ID: run `generate <run-id>` and report the variants with their check results.
4. Run the preview script and ask the user to judge the variants.
5. For every variant the user approves or discards by its ID: run `approve` or `discard` and report the result line.
