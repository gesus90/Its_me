import { CONTACT_PATH } from "./contactFields";
import { readMessage, type ContactTransport } from "./contactService";

export const MAX_CONTACT_BYTES = 16384;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_CLIENT = 3;
const MAX_TOTAL = 20;
const MAX_PENDING = 2;

function reply(status: number, headers: HeadersInit = {}): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store", ...headers } });
}

/** Limits valid delivery attempts by client and in aggregate for this process. */
export function createContactRoute(origin: string, transport: ContactTransport, now: () => number = Date.now) {
  const clients = new Map<string, number>();
  let endsAt = 0;
  let attempts = 0;
  let pending = 0;
  let expire: ReturnType<typeof setTimeout> | undefined;

  function resetWindow() {
    clients.clear();
    attempts = 0;
  }

  return async (request: Request, client: string): Promise<Response> => {
    if (new URL(request.url).pathname !== CONTACT_PATH) return reply(404);
    if (request.method !== "POST") return reply(405, { allow: "POST" });
    if (request.headers.get("origin") !== origin) return reply(403);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") return reply(415);
    let value: unknown;
    try {
      const raw = await request.text();
      if (Buffer.byteLength(raw) > MAX_CONTACT_BYTES) return reply(413);
      value = JSON.parse(raw);
    } catch {
      return reply(400);
    }
    const message = readMessage(value);
    if (message === null) return reply(400);

    const time = now();
    if (time >= endsAt) {
      resetWindow();
      endsAt = time + WINDOW_MS;
      clearTimeout(expire);
      expire = setTimeout(resetWindow, WINDOW_MS);
      expire.unref();
    }
    const count = clients.get(client) ?? 0;
    if (count >= MAX_PER_CLIENT || attempts >= MAX_TOTAL) {
      return reply(429, { "retry-after": String(Math.ceil((endsAt - time) / 1000)) });
    }
    if (pending >= MAX_PENDING) return reply(503);
    clients.set(client, count + 1);
    attempts += 1;
    pending += 1;
    try {
      return reply(await transport(message) ? 202 : 503);
    } catch {
      return reply(503);
    } finally {
      pending -= 1;
    }
  };
}
