import { runRag } from "./ragImport";

// Entry point of the RAG import (`bun server/rag.ts <command>`, in compose.yaml the service "rag-import"). Addresses,
// key, model and data directory come only from the server configuration; the exit code shows the result.
process.exitCode = await runRag(process.argv.slice(2), process.env, console);
