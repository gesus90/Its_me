import { describe, expect, test } from "bun:test";

// Simulated services for the tests of the import: an embedding model and a Qdrant on 127.0.0.1. The simulated model is
// deterministic and needs no model files: each word lands in one of a few dimensions, so texts with the same words are
// similar. The simulated Qdrant keeps collections in memory and answers like Qdrant 1.20 to the requests of the import.

type Server = { stop(force?: boolean): void; port: number | undefined };
export type RequestLog = { method: string; path: string; apiKey: string | null; body: unknown }[];

export const FAKE_DIMENSION = 32;
export const FAKE_KEY = "fiktiver-test-schluessel";

/** Deterministic vector of a text: word counts in {@link FAKE_DIMENSION} dimensions, normalised. */
export function fakeVector(text: string, dimension: number = FAKE_DIMENSION): number[] {
  const vector = new Array<number>(dimension).fill(0);
  vector[0] = 0.01;
  for (const word of text.toLowerCase().match(/\p{L}{3,}/gu) ?? []) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
    vector[hash % dimension] += 1;
  }
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
}

export interface FakeEmbedding {
  url: string;
  /** Every batch of texts the model received. */
  inputs: string[][];
  stop(): void;
}

/** Simulated embedding model with the OpenAI-compatible endpoint. `respond` replaces the answer for special cases. */
export function fakeEmbedding(options: { dimension?: number; respond?: (input: string[]) => Response | Promise<Response> | null } = {}): FakeEmbedding {
  const inputs: string[][] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as { input: string[]; model: string };
      inputs.push(body.input);
      const special = await options.respond?.(body.input);
      if (special) return special;
      return Response.json({ object: "list", model: body.model, data: body.input.map((text, index) => ({ object: "embedding", index, embedding: fakeVector(text, options.dimension) })) });
    },
  });
  return { url: `http://127.0.0.1:${server.port}`, inputs, stop: () => server.stop(true) };
}

interface StoredPoint {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

export interface FakeQdrant {
  url: string;
  requests: RequestLog;
  collections: Map<string, { size: number; points: Map<string, StoredPoint> }>;
  /** Writing requests (create, upsert, delete) so far. */
  writes(): RequestLog;
  stop(): void;
}

/**
 * Simulated Qdrant. `fail` can replace the answer to individual requests, for example to simulate an outage during
 * writing. Scrolling returns at most `pageSize` points per page, so that the import has to follow `next_page_offset`.
 */
export function fakeQdrant(options: { fail?: (method: string, path: string) => Response | null; pageSize?: number } = {}): FakeQdrant {
  const requests: RequestLog = [];
  const collections = new Map<string, { size: number; points: Map<string, StoredPoint> }>();
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const body: unknown = request.method === "GET" || request.method === "DELETE" ? undefined : await request.json();
      requests.push({ method: request.method, path: url.pathname, apiKey: request.headers.get("api-key"), body });
      if (request.headers.get("api-key") !== FAKE_KEY) return new Response("Invalid API key or JWT", { status: 401 });
      const failed = options.fail?.(request.method, url.pathname);
      if (failed) return failed;
      const match = /^\/collections\/([^/]+)(\/points(?:\/(scroll|delete|query))?)?$/.exec(url.pathname);
      if (match === null) return new Response("Not found", { status: 404 });
      const [, name, points, action] = match;
      const collection = collections.get(name);
      const input = (body ?? {}) as Record<string, unknown>;

      if (points === undefined && request.method === "PUT") {
        collections.set(name, { size: (input.vectors as { size: number }).size, points: new Map() });
        return Response.json({ result: true, status: "ok" });
      }
      if (points === undefined && request.method === "DELETE") return Response.json({ result: collections.delete(name), status: "ok" });
      if (collection === undefined) return Response.json({ status: { error: `Not found: Collection \`${name}\` doesn't exist!` } }, { status: 404 });
      if (points === undefined) return Response.json({ result: { status: "green", points_count: collection.points.size, config: { params: { vectors: { size: collection.size, distance: "Cosine" } } } }, status: "ok" });

      const all = [...collection.points.values()].sort((a, b) => a.id.localeCompare(b.id));
      const fields = (input.with_payload ?? []) as string[];
      const view = (point: StoredPoint) => ({ id: point.id, payload: Object.fromEntries(fields.filter((field) => field in point.payload).map((field) => [field, point.payload[field]])) });
      if (action === "scroll") {
        const start = typeof input.offset === "string" ? all.findIndex((point) => point.id === input.offset) : 0;
        const size = options.pageSize ?? (input.limit as number);
        const page = all.slice(start, start + size);
        return Response.json({ result: { points: page.map(view), next_page_offset: all[start + size]?.id ?? null }, status: "ok" });
      }
      if (action === "delete") {
        for (const id of input.points as string[]) collection.points.delete(id);
        return Response.json({ result: { operation_id: 1, status: "completed" }, status: "ok" });
      }
      if (action === "query") {
        const query = input.query as number[];
        const scored = all.map((point) => ({ ...view(point), score: point.vector.reduce((sum, value, index) => sum + value * query[index], 0) }));
        return Response.json({ result: { points: scored.sort((a, b) => b.score - a.score).slice(0, input.limit as number) }, status: "ok" });
      }
      for (const point of input.points as StoredPoint[]) {
        if (point.vector.length !== collection.size) return Response.json({ status: { error: "Wrong input: Vector dimension error" } }, { status: 400 });
        collection.points.set(point.id, point);
      }
      return Response.json({ result: { operation_id: 1, status: "completed" }, status: "ok" });
    },
  });
  return {
    url: `http://127.0.0.1:${(server as Server).port}`,
    requests,
    collections,
    writes: () => requests.filter((entry) => entry.method === "PUT" || entry.method === "DELETE" || entry.path.endsWith("/points/delete")),
    stop: () => server.stop(true),
  };
}

describe("Simulierte Dienste für die Tests des Imports", () => {
  test("das simulierte Modell liefert gleiche Vektoren für gleiche Texte und ähnliche für gemeinsame Wörter", () => {
    expect(fakeVector("Frage zur Teamgröße")).toEqual(fakeVector("Frage zur Teamgröße"));
    const similarity = (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0);
    const question = fakeVector("Wie groß waren die Teams?");
    expect(similarity(question, fakeVector("Frage: Wie groß waren deine Teams? Antwort: zwölf"))).toBeGreaterThan(similarity(question, fakeVector("Fähigkeit: Projektplanung")));
    expect(fakeVector("")).toHaveLength(FAKE_DIMENSION);
  });
});
