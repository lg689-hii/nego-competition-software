import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Compass,
  Bookmark,
  MapPin,
  Plus,
  Search,
  X,
  Users,
  Building2,
  Check,
  Link as LinkIcon,
} from "lucide-react";
import { Campus, Crest } from "./MarketArt";
import "./market.css";
import EmailAuth from "./Access";
const formats = ["Negotiation", "Moot", "M&A"];
const date = (day) =>
  new Date(day + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const examples = formats.map((format, i) => ({
  id: "sample" + i,
  name: [
    "Cambridge Negotiation Open",
    "Intervarsity Moot Cup",
    "M&A Deal Challenge",
  ][i],
  org: [
    "Cambridge Law Society",
    "University Mooting Society",
    "Commercial Law Society",
  ][i],
  mode: ["Online", "In person", "Hybrid"][i],
  start: new Date(Date.now() + (20 + i * 14) * 86400000)
    .toISOString()
    .slice(0, 10),
  format,
  size: 2,
  example: true,
  summary: [
    "Negotiate a settlement with another team and receive feedback from a judging panel.",
    "Present oral submissions on a fictional appeal and answer questions from the bench.",
    "Represent a buyer or seller and agree the terms of a business acquisition.",
  ][i],
}));
function enter(id) {
  if (id) localStorage.event = id;
  else localStorage.removeItem("event");
  location.assign(id ? "/?workspace=1" : "/?demo=1");
}
function Dialog({ close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="market-dialog"
      ref={ref}
      onCancel={close}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) close();
      }}
    >
      <div className="market-sheet">
        <button className="md-close" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function Legacy({ request }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(ev) {
    ev.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(ev.currentTarget));
    setError("");
    setBusy(true);
    try {
      enter((await request(values, "/api/login")).event);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <span className="mk-stamp">
        <Building2 />
      </span>
      <h2>Workspace key</h2>
      <p>Sign in to a managed workspace with its owner key.</p>
      <form onSubmit={submit}>
        <label>
          Workspace owner key
          <input
            name="password"
            autoComplete="current-password"
            type="password"
            minLength={12}
            maxLength={256}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="mk-primary">
          {busy ? "Please wait…" : "Sign in"} <ArrowRight size={17} />
        </button>
      </form>
    </>
  );
}
export default function Marketplace({ Brand, request }) {
  const params = new URLSearchParams(location.search);
  const [market, setMarket] = useState(null),
    [error, fail] = useState(""),
    [page, move] = useState(params.get("auth") === "legacy" ? "legacy" : null),
    [intent, setIntent] = useState(
      ["host", "signup"].includes(params.get("auth")) ? "host" : "",
    );
  const [query, search] = useState(""),
    [mode, filter] = useState(""),
    [kind, setKind] = useState("All"),
    [onlySaved, toggle] = useState(false),
    [copied, copy] = useState(false);
  const [saved, save] = useState(
    () => new Set((localStorage.savedEvents || "").split(",").filter(Boolean)),
  );
  useEffect(() => {
    request(null, "/api/market")
      .then((data) => {
        setMarket(data);
        if (params.has("event"))
          move(
            data.events.find((row) => row.id === params.get("event")) ||
              "unavailable",
          );
      })
      .catch((err) => fail(err.message));
  }, []);
  const mine = market?.workspace;
  const samples = market?.demo && !market.events.length;
  const events = samples ? examples : market?.events || [];
  const rows = events.filter(
    (r) =>
      (kind === "All" || kind === r.format) &&
      (!mode || mode === r.mode) &&
      (!onlySaved || saved.has(r.id)) &&
      [r.name, r.org, r.format, r.location, r.cohosts]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const signedIn = market?.signedIn;
  function focusSignIn(next) {
    setIntent(next);
    requestAnimationFrame(() => {
      const el = document.getElementById("sign-in");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector("input")?.focus({ preventScroll: true });
    });
  }
  const host = () =>
    mine && !mine.sample
      ? enter(mine.id)
      : signedIn
        ? location.assign("/?host=1")
        : focusSignIn("host");
  function close() {
    move(null);
    copy(false);
    history.replaceState(null, "", "/");
  }
  function bookmark(id) {
    const next = new Set(saved);
    if (saved.has(id)) next.delete(id);
    else next.add(id);
    save(next);
    localStorage.savedEvents = [...next].join(",");
  }
  function choose(row) {
    move(row);
    if (!row.example) history.replaceState(null, "", "/?event=" + row.id);
  }
  function clear() {
    search("");
    setKind("All");
    filter("");
    toggle(false);
  }
  const real = mine && !mine.sample;
  return (
    <div className="market">
      <div className="market-top">
        <div className="market-width mk-bar">
          <a href="/" className="mk-brand">
            <Brand />
          </a>
          <button
            className={"mk-nav " + (!onlySaved ? "active" : "")}
            onClick={clear}
          >
            <Compass size={17} />
            Explore
          </button>
          <button
            className={"mk-nav " + (onlySaved ? "active" : "")}
            onClick={() => toggle(!onlySaved)}
          >
            <Bookmark size={17} />
            Saved{saved.size > 0 ? " (" + saved.size + ")" : ""}
          </button>
          <span style={{ flex: 1 }} />
          {signedIn ? (
            <a className="mk-sign" href="/">
              My dashboard
            </a>
          ) : (
            !real && (
              <button className="mk-sign" onClick={() => focusSignIn("")}>
                Sign in
              </button>
            )
          )}
          <button className="mk-primary" onClick={host}>
            {real ? <Building2 size={17} /> : <Plus size={17} />}{" "}
            {real ? "My workspace" : "Host a competition"}
          </button>
        </div>
      </div>
      <div className="market-width">
        <div className={"mk-hero" + (market && !signedIn ? " with-auth" : "")}>
          <Campus />
          <div className="mk-lead">
            {market && !signedIn ? (
              <>
                <h1>
                  Every round,
                  <br />
                  <em>one dashboard.</em>
                </h1>
                <p>
                  Sign in with your email, enter your invite code and follow
                  each competition’s stage, brief releases, match times and
                  organiser updates in one place.
                </p>
              </>
            ) : (
              <>
                <h1>
                  Find your next
                  <br />
                  <em>competition.</em>
                </h1>
                <p>
                  Explore university negotiations, moots and M&amp;A challenges.
                </p>
              </>
            )}
            <div className="mk-search">
              <Search size={20} />
              <input
                aria-label="Search competitions"
                placeholder="Search competitions or universities"
                value={query}
                onChange={(ev) => search(ev.target.value)}
              />
              {query && (
                <button aria-label="Clear search" onClick={() => search("")}>
                  <X size={18} />
                </button>
              )}
            </div>
          </div>
          {market && !signedIn && (
            <EmailAuth key={intent} request={request} intent={intent} compact />
          )}
        </div>
        <div className="mk-title">
          <h2>
            {onlySaved
              ? "Saved competitions"
              : samples
                ? "Sample competitions"
                : "Upcoming competitions"}
          </h2>
          {market?.demo && !real && (
            <button className="mk-demo" onClick={() => enter(mine?.id)}>
              Open demo workspace <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="mk-filter">
          <div>
            {["All", ...formats].map((f) => (
              <button
                key={f}
                aria-pressed={kind === f}
                onClick={() => setKind(f)}
              >
                {f === "All" ? "All formats" : f}
              </button>
            ))}
          </div>
          <label>
            <MapPin size={16} />
            <select
              aria-label="Attendance"
              value={mode}
              onChange={(ev) => filter(ev.target.value)}
            >
              <option value="">All locations</option>
              <option>Online</option>
              <option>In person</option>
              <option>Hybrid</option>
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
        {error ? (
          <div className="mk-blank" role="alert">
            <p>Unable to load competitions.</p>
            <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : !market ? (
          <div className="mk-blank">Loading competitions…</div>
        ) : rows.length ? (
          <div className="mk-grid">
            {rows.map((r) => (
              <article key={r.id}>
                <button onClick={() => choose(r)} className="mk-card">
                  <Crest format={r.format} />
                  <div className="mk-details">
                    <div className="mk-type">
                      {r.format}
                      <span>
                        {r.example
                          ? "Preview"
                          : r.registration
                            ? "Registration open"
                            : "Registration closed"}
                      </span>
                    </div>
                    <h3>{r.name}</h3>
                    <p>{r.org}</p>
                    <div className="mk-info">
                      <CalendarDays size={16} />
                      {date(r.start)}
                      <MapPin size={16} />
                      {r.mode}
                    </div>
                  </div>
                </button>
                <button
                  className="mk-save"
                  aria-label={(saved.has(r.id) ? "Unsave " : "Save ") + r.name}
                  aria-pressed={saved.has(r.id)}
                  onClick={() => bookmark(r.id)}
                >
                  <Bookmark
                    size={18}
                    fill={saved.has(r.id) ? "currentColor" : "none"}
                  />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="mk-blank">
            <Compass size={29} />
            <h3>
              {onlySaved
                ? "No saved competitions here"
                : events.length
                  ? "No matching competitions"
                  : "No upcoming listings yet"}
            </h3>
            <p>
              {onlySaved
                ? "Use the bookmark on an event to save it on this device."
                : events.length
                  ? "Try another name, format or location."
                  : "Organising a competition? Sign in and host your event."}
            </p>
            <button
              className="mk-primary"
              onClick={onlySaved || events.length ? clear : host}
            >
              {onlySaved || events.length
                ? "Show all competitions"
                : "Host a competition"}
            </button>
          </div>
        )}
        <div className="mk-foot">
          <b>Negotiate!</b>
          <span>University competition platform</span>
          <button onClick={() => move("privacy")}>Privacy &amp; access</button>
          {market?.legacy && (
            <button onClick={() => move("legacy")}>Use owner key</button>
          )}
        </div>
      </div>
      {page && market && (
        <Dialog close={close}>
          {typeof page === "object" ? (
            <>
              <Crest format={page.format} />
              <h2>{page.name}</h2>
              <p>
                {page.org}
                {page.cohosts ? " · " + page.cohosts : ""}
              </p>
              <div className="mk-facts">
                <span>
                  <CalendarDays />
                  {date(page.start)}
                  {page.end && page.end !== page.start
                    ? " – " + date(page.end)
                    : ""}
                </span>
                <span>
                  <MapPin />
                  {[page.mode, page.location].filter(Boolean).join(" · ")}
                </span>
                <span>
                  <Users />
                  {page.size === 1
                    ? "Individual entry"
                    : "Up to " + page.size + " per team"}
                </span>
              </div>
              <p style={{ whiteSpace: "pre-wrap" }}>{page.summary}</p>
              {page.cutoff && (
                <p>
                  Registration deadline · {page.cutoff.replace("T", " ")}{" "}
                  {page.zone}
                </p>
              )}
              {page.sponsor && <p>Sponsored by {page.sponsor}</p>}
              {page.example ? (
                <p>This is a sample listing. Registration is disabled.</p>
              ) : (
                <div className="mk-links">
                  {page.registration ? (
                    <a className="mk-primary" href={"/#" + page.registration}>
                      Register for competition <ArrowRight size={17} />
                    </a>
                  ) : (
                    <strong>Registration closed</strong>
                  )}
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(location.href);
                        copy(true);
                      } catch {
                        copy("manual");
                      }
                    }}
                  >
                    {copied === true ? (
                      <Check size={16} />
                    ) : (
                      <LinkIcon size={16} />
                    )}
                    {copied === true ? "Copied" : "Copy event link"}
                  </button>
                  {copied === "manual" && (
                    <input
                      readOnly
                      value={location.href}
                      onFocus={(ev) => ev.target.select()}
                    />
                  )}
                </div>
              )}
            </>
          ) : page === "privacy" ? (
            <>
              <h2>Privacy &amp; access</h2>
              <p>
                Organisers choose what to list publicly. Registration details go
                to the host society. Check its event notice before submitting a
                form. Contact the organiser for access, corrections and
                deletion.
              </p>
              <p>
                Negotiate! stores saved event IDs, workspace preferences and
                notification read status on this device. Sign-in uses a code
                sent to your email and a session cookie. Sessions for accounts
                that host a workspace last one day; other sessions last 30 days.
                Keep private participant and staff links confidential.
              </p>
              <p>
                Society names are supplied by organisers. Confirm eligibility
                and affiliation directly with the host.
              </p>
            </>
          ) : page === "unavailable" ? (
            <>
              <h2>Listing unavailable</h2>
              <p>
                The event has ended or the organiser has removed it from the
                directory.
              </p>
            </>
          ) : (
            <Legacy request={request} />
          )}
        </Dialog>
      )}
    </div>
  );
}
