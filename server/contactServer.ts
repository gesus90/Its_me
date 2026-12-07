import type { Environment } from "./config";
import { createContactRoute, MAX_CONTACT_BYTES } from "./contactRoute";
import { clientAddress, createSendmailTransport } from "./contactService";
import type { Log } from "./start";

/** Listens only on loopback. A same-origin reverse proxy forwards the public form requests. */
export function startContact(env: Environment, log: Log): { exitCode: number; server: Bun.Server<undefined> | null } {
  const origin = env.CONTACT_ORIGIN ?? "";
  const rawPort = env.CONTACT_PORT ?? "8788";
  const port = Number(rawPort);
  const transport = createSendmailTransport(env);
  if (!/^https?:\/\//.test(origin) || URL.parse(origin)?.origin !== origin ||
    !/^\d+$/.test(rawPort) || port > 65535 || transport === null) {
    log.error("Kontakt: CONTACT_ORIGIN, CONTACT_PORT, CONTACT_SENDMAIL_PATH, CONTACT_FROM und CONTACT_TO prüfen.");
    return { exitCode: 2, server: null };
  }

  const trustLoopback = env.CONTACT_TRUST_LOOPBACK_PROXY === "1";
  const route = createContactRoute(origin, transport);
  let server: Bun.Server<undefined>;
  try {
    server = Bun.serve({
      hostname: "127.0.0.1",
      port,
      maxRequestBodySize: MAX_CONTACT_BYTES,
      idleTimeout: 20,
      fetch(request) {
        const peer = server.requestIP(request)?.address ?? "unknown";
        return route(request, clientAddress(peer, request.headers.get("x-real-ip"), trustLoopback));
      },
    });
  } catch {
    log.error("Kontakt: API konnte nicht starten. CONTACT_PORT prüfen.");
    return { exitCode: 1, server: null };
  }
  log.log(`Kontakt: API auf Port ${server.port} bereit.`);
  return { exitCode: 0, server };
}
