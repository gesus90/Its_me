import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { CONTACT_EMAIL_LIMIT, CONTACT_MESSAGE_LIMIT, sendContact, type ContactOutcome } from "../contact";
import { useTexts } from "../texts";

type SendState = "idle" | "sending" | ContactOutcome;
type InvalidField = "email" | "message";

function revealField(event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
  event.currentTarget.scrollIntoView({ block: "nearest" });
}

export function ContactView({ ready, visible }: { ready: boolean; visible: boolean }) {
  const { contact: texts, privacyLink } = useTexts();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<SendState>("idle");
  const [invalid, setInvalid] = useState<InvalidField | null>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  // The ref blocks another submit even before React has rendered the disabled button.
  const inFlight = useRef(false);
  const sending = state === "sending";
  const failed = state === "error" || state === "limited";

  useEffect(() => {
    if (state === "sent") successTitle.current?.focus();
  }, [state]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!visible || !viewport) return;
    const style = document.documentElement.style;
    // On mobile the keyboard can shrink the visible viewport without resizing the page layout.
    const fit = () => {
      style.setProperty("--contact-viewport-height", `${viewport.height}px`);
      const field = document.activeElement;
      if (field === emailField.current) emailField.current?.scrollIntoView({ block: "nearest" });
      if (field === messageField.current) messageField.current?.scrollIntoView({ block: "nearest" });
    };
    viewport.addEventListener("resize", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      style.removeProperty("--contact-viewport-height");
    };
  }, [visible]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || inFlight.current) return;
    if (!emailField.current?.validity.valid) {
      setState("idle");
      setInvalid("email");
      emailField.current?.focus();
      return;
    }
    if (message.trim() === "") {
      setState("idle");
      setInvalid("message");
      messageField.current?.focus();
      return;
    }
    setInvalid(null);
    inFlight.current = true;
    setState("sending");
    const outcome = await sendContact(email, message);
    inFlight.current = false;
    if (outcome === "sent") setMessage("");
    setState(outcome);
  }

  return (
    <section className="sec contact" aria-labelledby="contact-title">
      <p className="eyebrow">{texts.eyebrow}</p>
      <h1 id="contact-title">{texts.title}</h1>
      <p className="lead contact-intro">{texts.intro}</p>
      <p className="nojs">{texts.noScript}</p>
      {state === "sent" ? (
        <div className="contact-form contact-result">
          <h2 tabIndex={-1} ref={successTitle}>{texts.sent}</h2>
          <p>{texts.sentDetail}</p>
          <p>{texts.confirmation(email)}</p>
          <button type="button" className="btn1" onClick={() => { setEmail(""); setState("idle"); }}>
            {texts.another}
          </button>
        </div>
      ) : (
        <form className="contact-form" method="post" noValidate onSubmit={send} aria-label={texts.eyebrow} aria-describedby="contact-privacy" aria-busy={sending}>
          <fieldset disabled={!ready}>
            <div className="contact-field">
              <label htmlFor="contact-email">{texts.email}</label>
              <input
                ref={emailField}
                id="contact-email"
                type="email"
                autoComplete="email"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="next"
                required
                pattern="[^@]+@[^@]+[.][^@]+"
                maxLength={CONTACT_EMAIL_LIMIT}
                placeholder={texts.emailPlaceholder}
                value={email}
                readOnly={sending}
                aria-invalid={invalid === "email"}
                aria-describedby={invalid === "email" ? "contact-email-error" : undefined}
                onFocus={revealField}
                onChange={(event) => {
                  setEmail(event.currentTarget.value);
                  if (invalid === "email") setInvalid(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    messageField.current?.focus();
                  }
                }}
              />
              {invalid === "email" && <p id="contact-email-error" className="contact-error" role="alert">{texts.invalidEmail}</p>}
            </div>
            <div className="contact-field">
              <label htmlFor="contact-message">{texts.message}</label>
              <textarea
                ref={messageField}
                id="contact-message"
                required
                maxLength={CONTACT_MESSAGE_LIMIT}
                placeholder={texts.messagePlaceholder}
                value={message}
                readOnly={sending}
                aria-invalid={invalid === "message"}
                aria-describedby={invalid === "message" ? "contact-message-error" : "contact-count"}
                onFocus={revealField}
                onChange={(event) => {
                  setMessage(event.currentTarget.value);
                  if (invalid === "message") setInvalid(null);
                }}
              />
              {invalid === "message"
                ? <p id="contact-message-error" className="contact-error" role="alert">{texts.invalidMessage}</p>
                : <p id="contact-count" className="contact-count">{message.length} / {CONTACT_MESSAGE_LIMIT}</p>}
            </div>
            <div className="contact-privacy">
              <p id="contact-privacy">{texts.privacy}{" "}</p>
              <details>
                <summary>{privacyLink}</summary>
                <p>{texts.privacyDetails}</p>
              </details>
            </div>
            {failed && <div className="contact-failure" role="alert"><strong>{texts.failed}</strong><p>{texts[state]}</p></div>}
            <button type="submit" className="btn1" disabled={sending}>
              {sending ? texts.sending : failed ? texts.again : texts.send}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
