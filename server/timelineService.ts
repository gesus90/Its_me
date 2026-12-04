import type { ExternalProvider } from "./timelineConfig";

/**
 * Client of the external image service. It sends the reference photos of a run together with the prompt to the
 * OpenAI-compatible endpoint `POST /v1/images/edits` and expects one PNG with a transparent background as Base64. It
 * only ever runs with a `Consent` for the run, which the command `generate` creates once the person has approved exactly
 * this run ID (`server/timelineCommands.ts`). Messages name the address and the HTTP status, never the key, the prompt,
 * the photos or the body of an answer.
 */

/** Consent of the person to send the reference photos of this run, and only of this run, to the image service. */
export interface Consent {
  readonly runId: string;
}

/** A reference photo as it is sent: content and media type. */
export interface ReferencePhoto {
  bytes: Uint8Array;
  type: "image/jpeg" | "image/png" | "image/webp";
}

export type ServiceReason = "nicht-erreichbar" | "zeitueberschreitung" | "nicht-autorisiert" | "fehlerhafte-antwort";
export type ServiceResult = { ok: true; bytes: Uint8Array } | { ok: false; reason: ServiceReason; message: string };

const EXTENSIONS: Record<ReferencePhoto["type"], string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Largest answer that is read; a PNG of the requested size is far smaller. */
export const MAX_RESPONSE_BYTES = 64 * 1024 * 1024;

/** Requests one image. Without a consent for the run nothing is sent. */
export async function requestImage(provider: ExternalProvider, consent: Consent | null, prompt: string, references: readonly ReferencePhoto[]): Promise<ServiceResult> {
  const endpoint = `${provider.url}/v1/images/edits`;
  if (consent === null) return { ok: false, reason: "nicht-autorisiert", message: "Ohne Zustimmung zu diesem Lauf wird nichts an den Bilddienst übertragen." };
  const form = new FormData();
  form.set("model", provider.model);
  form.set("prompt", prompt);
  form.set("n", "1");
  form.set("size", provider.size);
  form.set("background", "transparent");
  form.set("output_format", "png");
  // Services read the media type from the file name as well, so the name carries the matching extension.
  references.forEach((reference, index) => form.append("image[]", new File([new Uint8Array(reference.bytes)], `referenz-${index + 1}.${EXTENSIONS[reference.type]}`, { type: reference.type })));

  let response: Response;
  try {
    response = await fetch(endpoint, { method: "POST", headers: { authorization: `Bearer ${provider.apiKey}` }, body: form, signal: AbortSignal.timeout(provider.timeoutMs) });
  } catch (error) {
    const name = (error as { name?: unknown }).name;
    if (name === "TimeoutError") return { ok: false, reason: "zeitueberschreitung", message: `Der Bilddienst unter ${endpoint} hat nicht innerhalb von ${provider.timeoutMs} ms geantwortet.` };
    return { ok: false, reason: "nicht-erreichbar", message: `Der Bilddienst unter ${endpoint} ist nicht erreichbar.` };
  }
  if (response.status === 401 || response.status === 403) {
    await response.body?.cancel();
    return { ok: false, reason: "nicht-autorisiert", message: `Der Bilddienst unter ${endpoint} lehnt die Anfrage ab (HTTP ${response.status}). IMAGE_API_KEY prüfen.` };
  }
  if (!response.ok) {
    await response.body?.cancel();
    return { ok: false, reason: "fehlerhafte-antwort", message: `Der Bilddienst unter ${endpoint} antwortet mit HTTP ${response.status}.` };
  }
  const invalid: ServiceResult = { ok: false, reason: "fehlerhafte-antwort", message: `Der Bilddienst unter ${endpoint} hat kein Bild als Base64 geliefert.` };
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    return invalid;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return invalid;
  }
  const encoded = (body as { data?: { b64_json?: unknown }[] } | null)?.data?.[0]?.b64_json;
  if (typeof encoded !== "string" || encoded === "" || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return invalid;
  return { ok: true, bytes: new Uint8Array(Buffer.from(encoded, "base64")) };
}
