import { isIP } from "node:net";
import type { Environment } from "./config";
import { isContactEmail, isContactMessage } from "./contactFields";

export interface ContactMessage {
  email: string;
  message: string;
}

export type ContactTransport = (message: ContactMessage) => Promise<boolean>;

const SUBJECT = Buffer.from("Neue Nachricht über Its me!").toString("base64");

export function readMessage(value: unknown): ContactMessage | null {
  if (typeof value !== "object" || value === null || !("email" in value) || !("message" in value) || Object.keys(value).length !== 2) return null;
  if (!isContactEmail(value.email) || !isContactMessage(value.message)) return null;
  return { email: value.email, message: value.message.trim() };
}

/** Hands mail to a server-configured sendmail-compatible process. Authentication remains with that process. */
export function createSendmailTransport(env: Environment): ContactTransport | null {
  const { CONTACT_SENDMAIL_PATH: path, CONTACT_FROM: from, CONTACT_TO: to } = env;
  if (path === undefined || !path.startsWith("/") || !isContactEmail(from) || !isContactEmail(to)) return null;
  return async ({ email, message }) => {
    const body = Buffer.from(message.replace(/\r\n?|\n/g, "\r\n")).toString("base64").replace(/.{76}(?=.)/g, "$&\r\n");
    const mail = [
      `Date: ${new Date().toUTCString()}`,
      `From: ${from}`, `To: ${to}`, `Reply-To: ${email}`, `Subject: =?UTF-8?B?${SUBJECT}?=`,
      "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64",
      "", body, "",
    ].join("\r\n");
    const child = Bun.spawn([path, "-i", "-f", from, "--", to], {
      stdin: new Blob([mail]), stdout: "ignore", stderr: "ignore",
      timeout: 10000, killSignal: "SIGKILL",
    });
    return await child.exited === 0;
  };
}

export function clientAddress(peer: string, forwarded: string | null, trustLoopback: boolean): string {
  return trustLoopback && peer === "127.0.0.1" && forwarded !== null && isIP(forwarded) !== 0 ? forwarded : peer;
}
