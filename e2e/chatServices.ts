// Simulated services for the browser test of the chat with the chat API: an embedding model, a Qdrant and an answer
// model on 127.0.0.1, each with the interface the real service offers. The real import and the real chat API
// (`server/rag.ts`, `server/chat.ts`) work against them; nothing leaves the machine and no model files are needed.

type Server = { stop(force?: boolean): void; port: number | undefined };

/** Key of the simulated Qdrant; fictional. */
export const FAKE_QDRANT_KEY = "fiktiver-e2e-schluessel";

/** Dimension of the simulated embeddings: many dimensions, so that similarity follows the words two texts share. */
const DIMENSION = 512;

/** Deterministic vector of a text: counts of its words with at least three letters, normalised. */
function vector(text: string): number[] {
  const values = new Array<number>(DIMENSION).fill(0);
  values[0] = 0.01;
  for (const word of text.toLowerCase().match(/\p{L}{3,}/gu) ?? []) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
    values[hash % DIMENSION] += 1;
  }
  const length = Math.hypot(...values);
  return values.map((value) => value / length);
}

function serve(fetch: (request: Request) => Response | Promise<Response>): { url: string; stop(): void } {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch });
  return { url: `http://127.0.0.1:${(server as Server).port}`, stop: () => server.stop(true) };
}

/** Embedding model with the OpenAI-compatible endpoint `POST /v1/embeddings`. */
export function embeddingService() {
  return serve(async (request) => {
    const body = (await request.json()) as { input: string[]; model: string };
    return Response.json({ object: "list", model: body.model, data: body.input.map((text, index) => ({ object: "embedding", index, embedding: vector(text) })) });
  });
}

interface Point {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

/** Qdrant with the requests of the import and the search of the chat API, collections in memory. */
export function qdrantService() {
  const collections = new Map<string, { size: number; points: Map<string, Point> }>();
  return serve(async (request) => {
    if (request.headers.get("api-key") !== FAKE_QDRANT_KEY) return new Response("Invalid API key", { status: 401 });
    const { pathname } = new URL(request.url);
    const input = (request.method === "GET" ? {} : await request.json()) as Record<string, unknown>;
    const match = /^\/collections\/([^/]+)(\/points(?:\/(scroll|delete|query))?)?$/.exec(pathname);
    if (match === null) return new Response("Not found", { status: 404 });
    const [, name, points, action] = match;
    if (points === undefined && request.method === "PUT") {
      collections.set(name, { size: (input.vectors as { size: number }).size, points: new Map() });
      return Response.json({ result: true, status: "ok" });
    }
    const collection = collections.get(name);
    if (collection === undefined) return Response.json({ status: { error: "Not found" } }, { status: 404 });
    if (points === undefined) return Response.json({ result: { config: { params: { vectors: { size: collection.size, distance: "Cosine" } } } }, status: "ok" });
    const fields = (input.with_payload ?? []) as string[];
    const view = (point: Point) => ({ id: point.id, payload: Object.fromEntries(fields.map((field) => [field, point.payload[field]])) });
    const all = [...collection.points.values()];
    if (action === "scroll") return Response.json({ result: { points: all.map(view), next_page_offset: null }, status: "ok" });
    if (action === "delete") {
      for (const id of input.points as string[]) collection.points.delete(id);
      return Response.json({ result: { status: "completed" }, status: "ok" });
    }
    if (action === "query") {
      const query = input.query as number[];
      const scored = all.map((point) => ({ ...view(point), score: point.vector.reduce((sum, value, index) => sum + value * query[index], 0) }));
      return Response.json({ result: { points: scored.sort((a, b) => b.score - a.score).slice(0, input.limit as number) }, status: "ok" });
    }
    for (const point of input.points as Point[]) collection.points.set(point.id, point);
    return Response.json({ result: { status: "completed" }, status: "ok" });
  });
}

/** Question that the simulated model answers with an outage, to show the error state. */
export const MODEL_OUTAGE = "Modellausfall";

/**
 * Answer model with the OpenAI-compatible endpoint `POST /v1/chat/completions`. Like a careful model it answers only
 * questions about the school station, in the requested language and with the number of that evidence; everything else
 * gets the fixed refusal. A question that names {@link MODEL_OUTAGE} gets HTTP 500.
 */
export function modelService() {
  return serve(async (request) => {
    const body = (await request.json()) as { messages: { role: string; content: string }[] };
    const user = body.messages.find((message) => message.role === "user")?.content ?? "";
    const question = /\nQuestion: (.*)\n/.exec(user)?.[1] ?? "";
    if (question.includes(MODEL_OUTAGE)) return new Response("Fehler", { status: 500 });
    const evidence = Array.from(user.matchAll(/^\[(\d+)\] \(\w+\)\n([^\n]*)/gm), (match) => match[2]);
    const school = evidence.findIndex((line) => line.startsWith("Station: Abitur")) + 1;
    const english = user.endsWith("Answer language: English");
    const text = school === 0 || !/abitur|schul|school/i.test(question) ? "NO_EVIDENCE" : english ? `I got my Abitur at the Musterschule in 2013 [${school}].` : `Mein Abitur habe ich 2013 an der Musterschule gemacht [${school}].`;
    return Response.json({ object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] });
  });
}
