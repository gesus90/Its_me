import { readQdrantConfig, type Environment } from "./config";
import { checkQdrant, type QdrantStatus } from "./qdrant";

/** Ausgabe des Backends, im Betrieb `console`. */
export interface Log {
  log(message: string): void;
  error(message: string): void;
}

/** Exit-Codes des Starts: Qdrant erreichbar, Qdrant ausgefallen oder abgewiesen, Konfiguration unvollständig. */
export const EXIT = { ok: 0, qdrant: 1, config: 2 } as const;

/**
 * Start des Backends: liest die Serverkonfiguration, prüft die Verbindung zu Qdrant und meldet das Ergebnis. Die
 * Wissensbasis bleibt unberührt. Einen HTTP-Server für den Chat gibt es noch nicht.
 */
export async function startBackend(env: Environment, log: Log): Promise<number> {
  const config = readQdrantConfig(env);
  if (!config.ok) {
    log.error(`Backend: Konfiguration unvollständig. ${config.message}`);
    return EXIT.config;
  }

  const status = await checkQdrant(config.config);
  if (!status.ok) {
    log.error(`Backend: Qdrant-Prüfung fehlgeschlagen (${status.reason}). ${status.message}`);
    return EXIT.qdrant;
  }
  log.log(`Backend: ${describeReachable(status)}`);
  return EXIT.ok;
}

function describeReachable(status: Extract<QdrantStatus, { ok: true }>): string {
  const collections = status.collections === 1 ? "1 Collection" : `${status.collections} Collections`;
  return `Qdrant ${status.version} unter ${status.url} ist erreichbar, ${collections}.`;
}
