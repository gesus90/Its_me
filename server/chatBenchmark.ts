import { runBenchmarkCommand } from "./benchmarkCommands";

// Entry point of the local chat benchmark (`bun server/chatBenchmark.ts`, in compose.yaml the service
// "chat-benchmark"). Endpoint and model of the answer model come only from the call; addresses of Qdrant and the
// embedding model, the thresholds and an optional key of the model service come from the server configuration.
process.exitCode = await runBenchmarkCommand(process.argv.slice(2), process.env, console);
