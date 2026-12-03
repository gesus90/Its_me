---
name: rag-import
description: Previews and, only after the user's explicit approval, applies the import of approved entries from the server-side data directory into the Qdrant knowledge base of Its me, using the local embedding model. Use ONLY when the user explicitly asks to preview or run the RAG import (for example "RAG-Import", "Wissensbasis aktualisieren", "Quellen nach Qdrant importieren").
---

# RAG import into Qdrant

The import command runs on the server and reads the source files itself. It computes the embeddings with the local
model and writes to Qdrant only when a previewed plan is applied. You only ever see its output: kinds of changes,
counts, technical IDs (point UUIDs, source IDs such as `q-1a2b3c4d5e6f`), record types, line numbers and error messages
without source data. Keep it that way. Details: `docs/Configuration.md`, section 11.

## Rules

1. **Never look at source data.** Do not read, open, list, search, copy or summarise anything in the data directory
   (`RAG_DATA_DIR`, by default `~/.local/share/its-me/data`), any `*.jsonl` file or `.env`. Do not query Qdrant or the
   embedding service yourself. If OpenCode asks for access to a directory outside the project, decline.
2. **Only these two commands**, run from the repository root:
   - Preview (reads, never writes):
     `docker compose run --rm --no-TTY rag-import preview`
   - Apply a plan the user has approved:
     `docker compose run --rm --no-TTY rag-import apply <plan-id>`

   Add `--remove-missing` to both only if the user explicitly asks to remove the entries of source files that no longer
   exist; the apply call needs the same option as the preview. Do not run `init`, `query` or any other command, and do
   not edit files.
3. **Approval is a separate step.** After the preview, show the user the summary and the listed changes as printed,
   name the plan ID and ask whether to apply exactly this plan. Then stop and wait. Run `apply` only after the user has
   explicitly approved this plan ID in a later message. Never apply in the same turn as the preview, never with a plan ID
   the user did not approve, and never if the preview reported no changes.
4. **Report errors as they are.** Do not try to repair source files; you must not read them. The exit codes mean:
   - `1`: Qdrant or the local embedding model is unavailable or rejected the request. Nothing was written, unless the
     message says the index may be partially updated; then a new preview shows the state.
   - `2`: configuration or call invalid.
   - `3`: a source file is invalid or unreadable. The message names source ID, line and field; the person responsible
     for the data fixes the file. Nothing was written and nothing was removed.
   - `4`: the sources, the index or the options changed since the preview. Run a new preview and ask for approval
     again.
5. Placing files in the data directory starts nothing. Only an approved `apply` changes the index.

## Workflow

1. Run the preview.
2. If it ends with `keine Änderungen`, tell the user that there is nothing to apply and stop.
3. Otherwise show the counts (`neu`, `aktualisiert`, `entfernt`, `unverändert`, entries kept from missing sources) and
   the plan ID, and ask: "Soll Plan `<plan-id>` angewendet werden?"
4. After an explicit yes for this plan ID: run `apply <plan-id>` and report the result line.
