import { startBackend } from "./start";

// Entry point of the backend (`bun server/main.ts`). URL, key and maximum duration come only from the server
// configuration; the exit code shows whether Qdrant is reachable.
process.exitCode = await startBackend(process.env, console);
