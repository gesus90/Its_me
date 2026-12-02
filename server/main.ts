import { startBackend } from "./start";

// Startpunkt des Backends (`bun server/main.ts`). Adresse, Schlüssel und Höchstdauer kommen nur aus der
// Serverkonfiguration; der Exit-Code zeigt, ob Qdrant erreichbar ist.
process.exitCode = await startBackend(process.env, console);
