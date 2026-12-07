export const CONTACT_PATH = "/api/contact";
export const CONTACT_EMAIL_LIMIT = 254;
export const CONTACT_MESSAGE_LIMIT = 2000;

export type ContactOutcome = "sent" | "limited" | "error";

/** Sends the form to the same site, independently of the selected chat mode. */
export async function sendContact(email: string, message: string, request: typeof fetch = fetch): Promise<ContactOutcome> {
  try {
    const response = await request(CONTACT_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, message }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 202) return "sent";
    return response.status === 429 ? "limited" : "error";
  } catch {
    return "error";
  }
}
