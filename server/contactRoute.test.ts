import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONTACT_PATH } from "./contactFields";
import { createContactRoute, MAX_CONTACT_BYTES } from "./contactRoute";
import { startContact } from "./contactServer";
import { clientAddress, createSendmailTransport } from "./contactService";

const ORIGIN = "https://example.org";
const CONTACT_URL = ORIGIN + CONTACT_PATH;
const VALID = { email: "visitor@example.org", message: " Grüße\nHello " };
const MAILBOXES = { CONTACT_FROM: "sender@example.org", CONTACT_TO: "recipient@example.net" };
const temporary: string[] = [];

afterEach(async () => {
  await Promise.all(temporary.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function options(value: unknown): RequestInit {
  return { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify(value) };
}

function post(value: unknown = VALID): Request {
  return new Request(CONTACT_URL, options(value));
}

async function localTransport(exit = 0): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "its-me-contact-"));
  temporary.push(dir);
  const path = join(dir, "sendmail");
  await writeFile(path, `#!/bin/sh\nprintf '%s\\n' "$@" > "$0.args"\ncat > "$0.eml"\nexit ${exit}\n`, { mode: 0o700 });
  return path;
}

function config(path: string) {
  return { ...MAILBOXES, CONTACT_ORIGIN: ORIGIN, CONTACT_PORT: "0", CONTACT_SENDMAIL_PATH: path };
}

test("Kontakt nimmt nur kleinen, gültigen JSON-Text derselben Website an", async () => {
  const route = createContactRoute(ORIGIN, async () => { throw Error("Unexpected delivery"); });
  const init = options(VALID);
  for (const [request, status] of [
    [new Request(ORIGIN), 404],
    [new Request(CONTACT_URL), 405],
    [new Request(CONTACT_URL, { ...init, headers: { "content-type": "application/json" } }), 403],
    [new Request(CONTACT_URL, { ...init, headers: { origin: "https://example.net", "content-type": "application/json" } }), 403],
    [new Request(CONTACT_URL, { ...init, body: null, headers: { origin: ORIGIN } }), 415],
    [new Request(CONTACT_URL, { ...init, headers: { origin: ORIGIN, "content-type": "text/plain" } }), 415],
    [new Request(CONTACT_URL, { ...init, body: "{invalid" }), 400],
    [post({ ...VALID, message: "ä".repeat(MAX_CONTACT_BYTES / 2) }), 413],
  ] as const) {
    const response = await route(request, "client");
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
  }
  expect((await route(new Request(CONTACT_URL), "client")).headers.get("allow")).toBe("POST");

  for (const value of [
    7, null, { message: "Hello" }, { email: VALID.email }, { ...VALID, to: "other@example.org" },
    { ...VALID, email: 123 },
    { ...VALID, email: `${"a".repeat(250)}@example.org` },
    { ...VALID, email: "a@example" },
    { ...VALID, email: "a@example.org\r\nBcc: extra@example.org" },
    { ...VALID, message: false }, { ...VALID, message: "   " },
    { ...VALID, message: "a".repeat(2001) }, { ...VALID, message: "Hello\0World" },
  ]) {
    expect((await route(post(value), "client")).status).toBe(400);
  }
});

test("der Versand zählt Versuche pro Client und insgesamt, mit Wartezeit und neuem Fenster", async () => {
  let now = 100;
  const route = createContactRoute(ORIGIN, async () => true, () => now);
  for (let i = 0; i < 3; i++) expect((await route(post(), "client")).status).toBe(202);
  const limited = await route(post(), "client");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("600");
  for (let i = 0; i < 17; i++) expect((await route(post(), String(i))).status).toBe(202);
  expect((await route(post(), "another")).status).toBe(429);
  now += 600000;
  expect((await route(post(), "client")).status).toBe(202);
});

test("zwei parallele Zustellungen belegen die Sendeslots und geben sie auch nach einem Fehler frei", async () => {
  const delivery = Promise.withResolvers<boolean>();
  const started = Promise.withResolvers<void>();
  let calls = 0;
  const route = createContactRoute(ORIGIN, () => {
    calls += 1;
    if (calls === 2) started.resolve();
    return delivery.promise;
  });
  const first = route(post(), "client");
  const second = route(post(), "client");
  await started.promise;
  expect((await route(post(), "client")).status).toBe(503);
  expect(calls).toBe(2);
  delivery.reject(new Error("Fiktiver Fehler"));
  expect((await first).status).toBe(503);
  expect((await second).status).toBe(503);
  expect((await route(post(), "client")).status).toBe(503);
  expect(calls).toBe(3);
  expect((await route(post(), "client")).status).toBe(429);
});

test("die Client-Adresse kommt nur vom ausdrücklich vertrauten Loopback-Proxy", () => {
  expect(clientAddress("127.0.0.1", "192.0.2.1", true)).toBe("192.0.2.1");
  expect(clientAddress("127.0.0.1", "2001:db8::1", true)).toBe("2001:db8::1");
  expect(clientAddress("192.0.2.2", "192.0.2.1", true)).toBe("192.0.2.2");
  expect(clientAddress("127.0.0.1", null, true)).toBe("127.0.0.1");
  expect(clientAddress("127.0.0.1", "invalid", true)).toBe("127.0.0.1");
  expect(clientAddress("127.0.0.1", "192.0.2.1", false)).toBe("127.0.0.1");
});

test("der echte Kontakt-HTTP-Server reicht Klartext mit festem Umschlag und Reply-To an einen lokalen Testprozess", async () => {
  const path = await localTransport();
  const lines: string[] = [];
  const { server, exitCode } = startContact({ ...config(path), CONTACT_TRUST_LOOPBACK_PROXY: "1" }, {
    log: (line) => lines.push(line), error: (line) => lines.push(line),
  });
  if (server === null) throw new Error("Lokale Kontakt-API fehlt.");
  try {
    expect(exitCode).toBe(0);
    expect(server.hostname).toBe("127.0.0.1");
    const url = new URL(CONTACT_PATH, server.url);
    const message = `Grüße\n${"a".repeat(2000 - "Grüße\n".length)}`;
    const init = options({ ...VALID, message });
    const response = await fetch(url, { ...init, headers: { ...init.headers, "x-real-ip": "192.0.2.1" } });
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
    expect(lines).toEqual([`Kontakt: API auf Port ${server.port} bereit.`]);
    expect(await readFile(path + ".args", "utf8")).toBe("-i\n-f\nsender@example.org\n--\nrecipient@example.net\n");
    const [headers, body] = (await readFile(path + ".eml", "utf8")).split("\r\n\r\n");
    expect(headers).toContain("From: sender@example.org\r\nTo: recipient@example.net\r\nReply-To: visitor@example.org");
    const subject = headers.match(/Subject: =\?UTF-8\?B\?([^?]+)\?=/)?.[1];
    expect(Buffer.from(subject ?? "", "base64").toString()).toBe("Neue Nachricht über Its me!");
    expect(headers).toContain("Content-Type: text/plain; charset=UTF-8");
    expect(Math.max(...body.split("\r\n").map((line) => line.length))).toBe(76);
    expect(Buffer.from(body, "base64").toString()).toBe(message.replace("\n", "\r\n"));
    // An in-process request has no peer socket and shares the fallback rate-limit bucket.
    expect((await server.fetch(new Request(server.url))).status).toBe(404);
  } finally {
    await server.stop(true);
  }
});

test("ein fehlgeschlagener Testprozess oder Startfehler liefert keine privaten Daten im HTTP-Fehler", async () => {
  for (const path of [await localTransport(1), "/dev/null"]) {
    const transport = createSendmailTransport(config(path));
    if (transport === null) throw new Error("Testtransport fehlt.");
    const route = createContactRoute(ORIGIN, transport);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await route(post(), "client");
      expect(response.status).toBe(503);
      expect(await response.text()).toBe("");
    }
    expect((await route(post(), "client")).status).toBe(429);
  }
});

test("unvollständige oder ungültige Mail- und HTTP-Konfiguration starten keinen Versanddienst", () => {
  const base = config("/unused/sendmail");
  const lines: string[] = [];
  const log = { log: (line: string) => lines.push(line), error: (line: string) => lines.push(line) };
  for (const env of [
    {}, { ...base, CONTACT_ORIGIN: "http://" }, { ...base, CONTACT_ORIGIN: ORIGIN + "/" },
    { ...base, CONTACT_PORT: "abc" }, { ...base, CONTACT_PORT: "65536" },
    { ...base, CONTACT_SENDMAIL_PATH: "sendmail" },
    { ...base, CONTACT_FROM: "invalid" }, { ...base, CONTACT_TO: "invalid" },
  ]) {
    expect(startContact(env, log)).toEqual({ exitCode: 2, server: null });
  }
  expect(new Set(lines)).toEqual(new Set(["Kontakt: CONTACT_ORIGIN, CONTACT_PORT, CONTACT_SENDMAIL_PATH, CONTACT_FROM und CONTACT_TO prüfen."]));
});

test("der Startpunkt lädt die Serverkonfiguration und meldet einen belegten Port", async () => {
  const env = config(await localTransport());
  const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const output = spyOn(console, "log").mockImplementation(() => {});
  const exitCode = process.exitCode;
  try {
    Object.assign(process.env, env);
    const { server } = await import("./contact");
    if (server === null) throw new Error("Lokale Kontakt-API fehlt.");
    try {
      expect(process.exitCode).toBe(0);
      expect(output).toHaveBeenCalledWith(`Kontakt: API auf Port ${server.port} bereit.`);
      const errors: string[] = [];
      expect(startContact({ ...env, CONTACT_PORT: String(server.port) }, { log: console.log, error: (line) => errors.push(line) }))
        .toEqual({ exitCode: 1, server: null });
      expect(errors).toEqual(["Kontakt: API konnte nicht starten. CONTACT_PORT prüfen."]);
    } finally {
      await server.stop(true);
    }
  } finally {
    output.mockRestore();
    process.exitCode = exitCode;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
