import { afterAll, describe, expect, test } from "bun:test";
import type { ExternalProvider } from "./timelineConfig";
import { MAX_RESPONSE_BYTES, requestImage, type ReferencePhoto, type ServiceReason } from "./timelineService";

// The client of the external image service against simulated services on 127.0.0.1. "GEHEIM" stands for the key, the
// prompt and the photos: they may reach the service, but never a message.
const servers: { stop(force?: boolean): void }[] = [];
afterAll(() => servers.forEach((server) => server.stop(true)));

const PHOTOS: ReferencePhoto[] = [
  { bytes: new TextEncoder().encode("GEHEIM-FOTO-1"), type: "image/jpeg" },
  { bytes: new TextEncoder().encode("GEHEIM-FOTO-2"), type: "image/webp" },
  { bytes: new TextEncoder().encode("GEHEIM-FOTO-3"), type: "image/png" },
];
const IMAGE = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

interface Received {
  path: string;
  authorization: string | null;
  fields: Record<string, string>;
  images: { name: string; type: string; text: string }[];
}

function serve(answer: (request: Request) => Response | Promise<Response>): { provider: ExternalProvider; received: Received[] } {
  const received: Received[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const form = await request.formData();
      const images = await Promise.all(form.getAll("image[]").map(async (entry) => ({ name: (entry as File).name, type: (entry as File).type, text: await (entry as File).text() })));
      const fields = Object.fromEntries([...form.entries()].filter(([key]) => key !== "image[]").map(([key, value]) => [key, String(value)]));
      received.push({ path: new URL(request.url).pathname, authorization: request.headers.get("authorization"), fields, images });
      return answer(request);
    },
  });
  servers.push(server);
  return { provider: { kind: "external", url: `http://127.0.0.1:${server.port}/api`, model: "bildmodell-1", apiKey: "GEHEIM-SCHLUESSEL", size: "1800x1200", timeoutMs: 2000 }, received };
}

function json(value: unknown): Response {
  return Response.json(value);
}

describe("Externer Bilddienst", () => {
  test("mit Zustimmung gehen Prompt und Referenzfotos an den Dienst, zurück kommt das Bild", async () => {
    const { provider, received } = serve(() => json({ data: [{ b64_json: Buffer.from(IMAGE).toString("base64") }] }));
    expect(await requestImage(provider, { runId: "0123456789abcdef" }, "GEHEIM-PROMPT", PHOTOS)).toEqual({ ok: true, bytes: IMAGE });
    expect(received).toEqual([
      {
        path: "/api/v1/images/edits",
        authorization: "Bearer GEHEIM-SCHLUESSEL",
        fields: { model: "bildmodell-1", prompt: "GEHEIM-PROMPT", n: "1", size: "1800x1200", background: "transparent", output_format: "png" },
        images: [
          { name: "referenz-1.jpg", type: "image/jpeg", text: "GEHEIM-FOTO-1" },
          { name: "referenz-2.webp", type: "image/webp", text: "GEHEIM-FOTO-2" },
          { name: "referenz-3.png", type: "image/png", text: "GEHEIM-FOTO-3" },
        ],
      },
    ]);
  });

  test("ohne Zustimmung erreicht keine Anfrage den Dienst", async () => {
    const { provider, received } = serve(() => json({}));
    const result = await requestImage(provider, null, "GEHEIM-PROMPT", PHOTOS);
    expect(result).toEqual({ ok: false, reason: "nicht-autorisiert", message: "Ohne Zustimmung zu diesem Lauf wird nichts an den Bilddienst übertragen." });
    expect(received).toEqual([]);
  });

  test("Ablehnung, Fehler und ungültige Antworten nennen Adresse und Status, nie Schlüssel, Prompt oder Antwort", async () => {
    const answers: [() => Response, ServiceReason, string][] = [
      [() => new Response("GEHEIM", { status: 401 }), "nicht-autorisiert", "lehnt die Anfrage ab (HTTP 401). IMAGE_API_KEY prüfen."],
      [() => new Response("GEHEIM", { status: 403 }), "nicht-autorisiert", "lehnt die Anfrage ab (HTTP 403). IMAGE_API_KEY prüfen."],
      [() => new Response("GEHEIM", { status: 500 }), "fehlerhafte-antwort", "antwortet mit HTTP 500."],
      [() => new Response("kein JSON GEHEIM"), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      [() => json(null), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      [() => json({ data: [] }), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      [() => json({ data: [{ b64_json: "" }] }), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      [() => json({ data: [{ b64_json: "kein base64 GEHEIM!" }] }), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      [() => json({ data: [{ url: "https://example.org/GEHEIM.png" }] }), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
      // A streamed answer has no length in advance; it is read like any other.
      [() => new Response(new ReadableStream({ start: (controller) => (controller.enqueue(new TextEncoder().encode('{"data":[]}')), controller.close()) })), "fehlerhafte-antwort", "hat kein Bild als Base64 geliefert."],
    ];
    for (const [answer, reason, ending] of answers) {
      const { provider } = serve(answer);
      const result = await requestImage(provider, { runId: "0123456789abcdef" }, "GEHEIM-PROMPT", PHOTOS);
      expect(result).toEqual({ ok: false, reason, message: `Der Bilddienst unter ${provider.url}/v1/images/edits ${ending}` });
      expect(JSON.stringify(result)).not.toContain("GEHEIM");
    }
  });

  test("eine zu große Antwort wird nicht gelesen", async () => {
    // A raw socket announces more than the limit and then stops; the client gives up after the header.
    const socket = Bun.listen({
      hostname: "127.0.0.1",
      port: 0,
      socket: {
        data(connection) {
          connection.write(`HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: ${MAX_RESPONSE_BYTES + 1}\r\n\r\n{"data":`);
        },
      },
    });
    servers.push(socket);
    const provider: ExternalProvider = { kind: "external", url: `http://127.0.0.1:${socket.port}`, model: "m", apiKey: "GEHEIM", size: "1800x1200", timeoutMs: 2000 };
    expect(await requestImage(provider, { runId: "0123456789abcdef" }, "p", PHOTOS)).toEqual({ ok: false, reason: "fehlerhafte-antwort", message: `Der Bilddienst unter ${provider.url}/v1/images/edits hat kein Bild als Base64 geliefert.` });
  });

  test("eine Antwort ohne angekündigte Länge wird bis zum Ende gelesen", async () => {
    const encoded = Buffer.from(IMAGE).toString("base64");
    const socket = Bun.listen({
      hostname: "127.0.0.1",
      port: 0,
      socket: {
        data(connection) {
          connection.end(`HTTP/1.1 200 OK\r\ncontent-type: application/json\r\nconnection: close\r\n\r\n{"data":[{"b64_json":"${encoded}"}]}`);
        },
      },
    });
    servers.push(socket);
    const provider: ExternalProvider = { kind: "external", url: `http://127.0.0.1:${socket.port}`, model: "m", apiKey: "GEHEIM", size: "1800x1200", timeoutMs: 2000 };
    expect(await requestImage(provider, { runId: "0123456789abcdef" }, "p", PHOTOS)).toEqual({ ok: true, bytes: IMAGE });
  });

  test("nicht erreichbar und zu langsam werden unterschieden", async () => {
    const closed = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
    const port = closed.port;
    closed.stop(true);
    const base: ExternalProvider = { kind: "external", url: `http://127.0.0.1:${port}`, model: "m", apiKey: "GEHEIM", size: "1800x1200", timeoutMs: 2000 };
    expect(await requestImage(base, { runId: "0123456789abcdef" }, "p", PHOTOS)).toEqual({ ok: false, reason: "nicht-erreichbar", message: `Der Bilddienst unter ${base.url}/v1/images/edits ist nicht erreichbar.` });

    const { provider } = serve(async () => {
      await Bun.sleep(300);
      return json({});
    });
    const slow = { ...provider, timeoutMs: 50 };
    expect(await requestImage(slow, { runId: "0123456789abcdef" }, "p", PHOTOS)).toEqual({
      ok: false,
      reason: "zeitueberschreitung",
      message: `Der Bilddienst unter ${slow.url}/v1/images/edits hat nicht innerhalb von 50 ms geantwortet.`,
    });
  });
});
