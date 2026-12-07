/** Limits for contact submissions. The browser uses the same path and limits. */
export const CONTACT_PATH = "/api/contact";
export const CONTACT_EMAIL_LIMIT = 254;
export const CONTACT_MESSAGE_LIMIT = 2000;

const MAILBOX = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const MESSAGE_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;

/** Accepts an address without display names or whitespace so it can also be used as a mail header value. */
export function isContactEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= CONTACT_EMAIL_LIMIT && !/\s/.test(value) && MAILBOX.test(value);
}

export function isContactMessage(value: unknown): value is string {
  return typeof value === "string" && value.length <= CONTACT_MESSAGE_LIMIT && value.trim() !== "" && !MESSAGE_CONTROL.test(value);
}
