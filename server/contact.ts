import { startContact } from "./contactServer";

const started = startContact(process.env, console);
process.exitCode = started.exitCode;

export const server = started.server;
