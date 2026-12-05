import { startChat } from "./chatServer";

// Entry point of the chat API (`bun server/chat.ts`, in compose.yaml the service "chat"). Addresses, keys, model and data
// directory come only from the server configuration. The process keeps running while the API serves; the exit code
// shows why it did not start.
const started = await startChat(process.env, console);
process.exitCode = started.exitCode;

/** The running server, so that tests can stop it; `null` if it did not start. */
export const server = started.server;
