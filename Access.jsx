import React, { useState } from "react";
import { ArrowRight, Mail, TicketCheck } from "lucide-react";

// Passwordless sign-in: every sign-in and registration is confirmed with an
// eight-digit code sent to the email address.
export const invited = () =>
  new URLSearchParams(location.search).get("invite") || "";

export default function EmailAuth({ request, intent = "", compact = false }) {
  const [step, setStep] = useState("email"),
    [address, setAddress] = useState(""),
    [invite, setInvite] = useState(invited()),
    [hint, setHint] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function attempt(action) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function finish(account) {
    if (!account.name) return setStep("name");
    if (invite.trim()) {
      try {
        await request({ code: invite }, "/api/me/join");
      } catch (err) {
        // Still signed in; the dashboard shows the code box to try again.
        sessionStorage.joinError = err.message;
      }
    }
    location.assign(intent === "host" ? "/?host=1" : "/");
  }
  const submit = (ev, action) => {
    ev.preventDefault();
    const values = Object.fromEntries(new FormData(ev.currentTarget));
    attempt(() => action(values));
  };
  return (
    <div className={"mk-auth" + (compact ? " compact" : "")} id="sign-in">
      <span className="mk-stamp">{invite ? <TicketCheck /> : <Mail />}</span>
      <h2>
        {step === "email"
          ? invite
            ? "You’re invited"
            : intent === "host"
              ? "Sign in to host"
              : "Sign in or register"
          : step === "code"
            ? hint
              ? "Enter your code"
              : "Check your email"
            : "What’s your name?"}
      </h2>
      <p>
        {step === "email"
          ? "Enter your email. We’ll send you a code — no password needed."
          : step === "code"
            ? hint
              ? "Enter the eight-digit code shown below for " +
                address +
                ". It expires in ten minutes."
              : "Enter the eight-digit code sent to " +
                address +
                ". It expires in ten minutes."
            : "Organisers and judges will see this name in the competition."}
      </p>
      {step === "email" && (
        <form
          onSubmit={(ev) =>
            submit(ev, async (v) => {
              const r = await request({ email: v.email }, "/api/auth");
              setAddress(v.email.trim().toLowerCase());
              setInvite(v.invite || "");
              setHint(r.devCode || "");
              setStep("code");
            })
          }
        >
          <label>
            Email address
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@university.ac.uk"
              autoFocus={!compact}
            />
          </label>
          <label>
            <span>
              Invite code <small>(optional)</small>
            </span>
            <input
              name="invite"
              defaultValue={invite}
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={20}
              placeholder="ABCD-2345"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="mk-primary">
            {busy ? "Sending…" : "Email me a code"} <ArrowRight size={17} />
          </button>
        </form>
      )}
      {step === "code" && (
        <form
          key="code"
          onSubmit={(ev) =>
            submit(ev, async (v) => {
              const r = await request(
                { email: address, code: v.code.trim() },
                "/api/auth",
              );
              await finish(r.account);
            })
          }
        >
          <label>
            Email code
            <input
              name="code"
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{8}"
              required
            />
          </label>
          {hint && (
            <small className="mk-hint">
              Test mode · no email is sent. Your code is <b>{hint}</b>
            </small>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="mk-primary">
            {busy ? "Checking…" : "Verify and continue"}{" "}
            <ArrowRight size={17} />
          </button>
          <button
            type="button"
            className="mk-text"
            onClick={() => {
              setStep("email");
              setError("");
            }}
          >
            Use another email or request a new code
          </button>
        </form>
      )}
      {step === "name" && (
        <form
          key="name"
          onSubmit={(ev) =>
            submit(ev, async (v) => {
              const r = await request({ name: v.name }, "/api/me/profile");
              await finish(r.account);
            })
          }
        >
          <label>
            Full name
            <input
              name="name"
              autoFocus
              required
              maxLength={120}
              autoComplete="name"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="mk-primary">
            Continue <ArrowRight size={17} />
          </button>
        </form>
      )}
    </div>
  );
}
