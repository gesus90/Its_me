import { afterEach, describe, expect, test } from "bun:test";
import type { QdrantConfig } from "./config";
import { FAKE_KEY, fakeQdrant, type FakeQdrant } from "./ragFakes.test";
import { createCollection, deletePoints, readIndex, searchIndex, upsertPoints } from "./ragIndex";

// Access of the import to its collection, against the simulated Qdrant and against a server with deliberately broken
// answers. The import reads only the compared payload fields back, never the text and never the vectors.
const services: { stop(): void }[] = [];

function config(url: string): QdrantConfig {
  return { url, apiKey: FAKE_KEY, timeoutMs: 1000 };
}

function simulated(options?: Parameters<typeof fakeQdrant>[0]): FakeQdrant {
  const qdrant = fakeQdrant(options);
  services.push(qdrant);
  return qdrant;
}

/** Server that answers every request with the next of the given bodies. */
function broken(...answers: unknown[]): string {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json(answers.length > 1 ? answers.shift() : answers[0]) });
  services.push({ stop: () => server.stop(true) });
  return `http://127.0.0.1:${server.port}`;
}

const COLLECTION_INFO = { result: { config: { params: { vectors: { size: 4, distance: "Cosine" } } } } };

afterEach(() => {
  for (const service of services.splice(0)) service.stop();
});

describe("Collection des Imports", () => {
  test("eine fehlende Collection ist ein leerer Index, ohne dass etwas angelegt wird", async () => {
    const qdrant = simulated();
    expect(await readIndex(config(qdrant.url), "wissen")).toEqual({ ok: true, value: { exists: false } });
    expect(qdrant.writes()).toEqual([]);
  });

  test("legt an, schreibt und entfernt in Stapeln und liest alle Seiten ohne Text und Vektoren zurück", async () => {
    const qdrant = simulated({ pageSize: 50 });
    const target = config(qdrant.url);
    expect(await createCollection(target, "wissen", 2)).toEqual({ ok: true, value: null });
    const points = Array.from({ length: 130 }, (_, index) => ({ id: `p-${String(index).padStart(3, "0")}`, vector: [1, index], payload: { text: "GEHEIM", sourceId: "q-1", type: "faq", contentHash: `h${index}` } }));
    expect(await upsertPoints(target, "wissen", points)).toEqual({ ok: true, value: null });
    expect(qdrant.requests.filter((request) => request.path === "/collections/wissen/points").map((request) => (request.body as { points: unknown[] }).points.length)).toEqual([64, 64, 2]);

    const index = await readIndex(target, "wissen");
    expect(index.ok && index.value.exists && index.value.size).toBe(2);
    expect(index.ok && index.value.exists && index.value.points).toHaveLength(130);
    expect(index.ok && index.value.exists && index.value.points[0]).toEqual({ id: "p-000", sourceId: "q-1", type: "faq", contentHash: "h0" });
    expect(JSON.stringify(index)).not.toContain("GEHEIM");
    const scrolls = qdrant.requests.filter((request) => request.path.endsWith("/scroll"));
    expect(scrolls.map((request) => (request.body as { offset?: string }).offset ?? null)).toEqual([null, "p-050", "p-100"]);
    expect(scrolls.every((request) => (request.body as { with_vector: boolean }).with_vector === false)).toBe(true);

    expect(await deletePoints(target, "wissen", points.slice(0, 70).map((point) => point.id))).toEqual({ ok: true, value: null });
    expect(qdrant.collections.get("wissen")?.points.size).toBe(60);
    expect(await upsertPoints(target, "wissen", [])).toEqual({ ok: true, value: null });
    expect(await deletePoints(target, "wissen", [])).toEqual({ ok: true, value: null });
  });

  test("gibt Fehler beim Lesen, Anlegen, Schreiben und Entfernen mit Grund weiter", async () => {
    const qdrant = simulated({ fail: (method, path) => (path.endsWith("/scroll") || method === "PUT" || path.endsWith("/delete") ? new Response("Fehler", { status: 500 }) : null) });
    const target = config(qdrant.url);
    qdrant.collections.set("wissen", { size: 2, points: new Map() });
    for (const result of [await readIndex(target, "wissen"), await createCollection(target, "neu", 2), await upsertPoints(target, "wissen", [{ id: "p", vector: [1, 2], payload: {} }]), await deletePoints(target, "wissen", ["p"])]) {
      expect(result).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", status: 500 });
    }
    expect(await readIndex({ ...target, apiKey: "falsch" }, "wissen")).toMatchObject({ ok: false, reason: "nicht-autorisiert", status: 401 });
  });

  test("unlesbare Antworten zur Collection und ihren Einträgen werden als fehlerhafte Antwort gemeldet", async () => {
    const answers: unknown[][] = [
      [{ result: { config: { params: { vectors: { size: 0 } } } } }],
      [{ result: { config: { params: {} } } }],
      [{ result: {} }],
      [COLLECTION_INFO, { result: { points: "GEHEIM" } }],
      [COLLECTION_INFO, {}],
      [COLLECTION_INFO, { result: {} }],
      [COLLECTION_INFO, { result: { points: [{ id: null }] } }],
      [COLLECTION_INFO, { result: { points: [7] } }],
    ];
    const messages = [];
    for (const bodies of answers) {
      const url = broken(...bodies);
      const result = await readIndex(config(url), "wissen");
      expect(result).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", status: null });
      messages.push(result.ok ? "" : result.message);
    }
    expect(messages[0]).toMatch(/^Qdrant unter .* liefert für die Collection „wissen“ keine Vektorgröße\.$/);
    expect(messages[3]).toMatch(/liefert keine lesbare Liste der Einträge\.$/);
    expect(messages.join("\n")).not.toContain("GEHEIM");
  });

  test("Punkte mit Zahl als ID und ohne Nutzdaten werden als fremde Einträge gelesen", async () => {
    const url = broken(COLLECTION_INFO, { result: { points: [{ id: 12 }, { id: "a", payload: { sourceId: 3, type: "faq", contentHash: "h" } }], next_page_offset: null } });
    expect(await readIndex(config(url), "wissen")).toEqual({
      ok: true,
      value: {
        exists: true,
        size: 4,
        points: [
          { id: "12", sourceId: null, type: null, contentHash: null },
          { id: "a", sourceId: null, type: "faq", contentHash: "h" },
        ],
      },
    });
  });
});

describe("Suche für die Testfrage", () => {
  test("liefert die ähnlichsten Einträge mit technischen IDs und Ähnlichkeit", async () => {
    const qdrant = simulated();
    const target = config(qdrant.url);
    await createCollection(target, "wissen", 2);
    await upsertPoints(target, "wissen", [
      { id: "a", vector: [1, 0], payload: { text: "GEHEIM", sourceId: "q-1", type: "faq", contentHash: "h-a" } },
      { id: "b", vector: [0, 1], payload: { text: "GEHEIM", sourceId: "q-1", type: "station" } },
    ]);
    const hits = await searchIndex(target, "wissen", [0.9, 0.1], 1);
    expect(hits).toEqual({ ok: true, value: [{ id: "a", score: 0.9, sourceId: "q-1", type: "faq", contentHash: "h-a" }] });
    expect(JSON.stringify(hits)).not.toContain("GEHEIM");
  });

  test("meldet eine fehlende Collection mit Status 404 und unlesbare Treffer als fehlerhafte Antwort", async () => {
    const qdrant = simulated();
    expect(await searchIndex(config(qdrant.url), "fehlt", [1], 3)).toMatchObject({ ok: false, status: 404 });
    for (const body of [{}, { result: {} }, { result: { points: [{ id: "a" }] } }, { result: { points: [null] } }]) {
      expect(await searchIndex(config(broken(body)), "wissen", [1], 3)).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", message: expect.stringMatching(/liefert keine Trefferliste\.$/) });
    }
  });
});
