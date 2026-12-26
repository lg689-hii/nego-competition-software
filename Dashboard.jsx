import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Compass,
  LogOut,
  Megaphone,
  Plus,
  TicketCheck,
  Timer,
  X,
} from "lucide-react";
import Marketplace from "./Marketplace";
import { invited } from "./Access";
import "./market.css";
import "./dash.css";

const params = new URLSearchParams(location.search);
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const formats = ["Negotiation", "Moot", "M&A"];

// Times arrive as local wall-clock strings in the competition's zone, plus an
// absolute instant ("at") for countdowns.
function when(local, zone) {
  const d = new Date(local.length === 10 ? local + "T12:00" : local);
  const text =
    d.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }) + (local.length > 10 ? " · " + local.slice(11, 16) : "");
  return zone && zone !== browserZone ? text + " (" + zone + ")" : text;
}
const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
function until(at) {
  const minutes = (new Date(at) - Date.now()) / 60000;
  const abs = Math.abs(minutes);
  if (abs < 1) return "now";
  if (abs < 60) return relative.format(Math.round(minutes), "minute");
  if (abs < 48 * 60) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 1440), "day");
}
const seen = () => new Set(JSON.parse(localStorage.seenNotices || "[]"));
function markSeen(ids) {
  const all = [...seen(), ...ids];
  localStorage.seenNotices = JSON.stringify(all.slice(-500));
}

function Dialog({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="market-dialog dash-dialog"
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
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function open(card) {
  if (card.open.workspace) {
    localStorage.event = card.open.workspace;
    location.assign("/?workspace=1");
  } else location.assign("/#" + card.open.token);
}

function stageTone(stage) {
  if (/in progress/.test(stage)) return "live";
  if (/Completed|published/.test(stage)) return "done";
  return "";
}

function Notice({ n, fresh, event }) {
  return (
    <article className={"dash-notice " + n.kind.toLowerCase()}>
      <div>
        <b>
          {fresh && <i className="dot" aria-label="New" />}
          {n.title}
        </b>
        <span className={"dash-kind " + n.kind.toLowerCase()}>{n.kind}</span>
      </div>
      {n.body && <p>{n.body}</p>}
      <small>
        {[event, n.author, until(n.at)].filter(Boolean).join(" · ")}
      </small>
    </article>
  );
}

function CompetitionCard({ card, unread, read, leave, register }) {
  const [expanded, expand] = useState(false);
  const upcoming = card.milestones.filter((m) => !m.done);
  const next = upcoming[0];
  const done = card.milestones.length - upcoming.length;
  const match = card.matches?.find(
    (m) => !["Done", "Scored"].includes(m.status),
  );
  const latest = card.notices[0];
  return (
    <article className="dash-card">
      <header>
        <div>
          <h3>{card.name}</h3>
          <p>
            {card.org} · {card.format} · {card.mode}
          </p>
        </div>
        <span className={"dash-role " + card.role.toLowerCase()}>
          {card.owner ? "Host" : card.role}
        </span>
      </header>
      <div className={"dash-stage " + stageTone(card.stage)}>
        <span className="pulse" />
        {card.stage}
      </div>
      {card.milestones.length > 0 && (
        <div
          className="dash-progress"
          role="progressbar"
          aria-label="Competition progress"
          aria-valuemin={0}
          aria-valuemax={card.milestones.length}
          aria-valuenow={done}
        >
          <span
            style={{ width: (100 * done) / card.milestones.length + "%" }}
          />
        </div>
      )}
      <dl className="dash-facts">
        {next && (
          <>
            <dt>
              <Timer size={15} /> Next
            </dt>
            <dd>
              <b>{next.title}</b>
              <span>
                {when(next.time, card.zone)} · {until(next.at)}
              </span>
            </dd>
          </>
        )}
        {match && (
          <>
            <dt>
              <Clock size={15} /> Your match
            </dt>
            <dd>
              <b>{match.round}</b>
              <span>
                {when(match.time, card.zone)}
                {match.room ? " · " + match.room : ""} · {until(match.at)}
              </span>
              <span>{match.teams.join(" vs ")}</span>
            </dd>
          </>
        )}
        {!next && !match && (
          <>
            <dt>
              <CalendarDays size={15} /> Dates
            </dt>
            <dd>
              <span>
                {when(card.start)}
                {card.end !== card.start ? " – " + when(card.end) : ""}
              </span>
            </dd>
          </>
        )}
      </dl>
      {latest && !expanded && (
        <Notice n={latest} fresh={unread.has(latest.id)} />
      )}
      {card.needsAvailability && (
        <p className="dash-alert">
          Open the competition and set your availability so organisers can
          schedule you.
        </p>
      )}
      {card.status === "register" && (
        <p className="dash-alert">
          Complete your registration to receive your team, match times and
          briefs.
        </p>
      )}
      {card.status === "removed" && (
        <p className="dash-alert">
          Your place is no longer listed. Contact {card.org} if this is a
          mistake.
        </p>
      )}
      <footer>
        {card.status === "ready" && (
          <button className="mk-primary" onClick={() => open(card)}>
            {card.role === "Organiser" ? "Open workspace" : "Open competition"}
            <ArrowRight size={16} />
          </button>
        )}
        {card.status === "register" && (
          <button className="mk-primary" onClick={() => register(card)}>
            Complete registration <ArrowRight size={16} />
          </button>
        )}
        {card.status === "removed" && (
          <button className="dash-ghost" onClick={() => leave(card)}>
            Remove from dashboard
          </button>
        )}
        <button
          className="dash-ghost"
          aria-expanded={expanded}
          onClick={() => {
            expand(!expanded);
            if (!expanded) read(card.notices.map((n) => n.id));
          }}
        >
          Timeline & updates
          <ChevronDown size={16} className={expanded ? "flip" : ""} />
        </button>
      </footer>
      {expanded && (
        <div className="dash-more">
          <ol className="dash-timeline">
            {card.milestones.map((m, i) => (
              <li
                key={i}
                className={m.done ? "done" : i === done ? "next" : ""}
              >
                <span>{m.done ? <Check size={12} /> : null}</span>
                <b>{m.title}</b>
                <small>
                  {when(m.time, card.zone)}
                  {!m.done && " · " + until(m.at)}
                </small>
              </li>
            ))}
            {!card.milestones.length && <li>No dates scheduled yet.</li>}
          </ol>
          {card.notices.length > 0 && (
            <div className="dash-notices">
              {card.notices.map((n) => (
                <Notice key={n.id} n={n} fresh={unread.has(n.id)} />
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function Registration({ card, name, request, close, done }) {
  const [mode, setMode] = useState(
    card.registration.size === 1 ? "Solo" : "Pair me",
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        const form = ev.currentTarget;
        const v = Object.fromEntries(new FormData(form));
        const slots = [...form.querySelectorAll("[data-slot]:checked")].map(
          (x) => x.value,
        );
        setBusy(true);
        setError("");
        try {
          await request(
            {
              event: card.id,
              ...v,
              mode,
              slots,
              consent: Boolean(v.consent),
            },
            "/api/me/register",
          );
          done();
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {card.name} · {card.org}. Your verified email is used for the
        registration.
      </p>
      <label>
        Full name
        <input
          name="name"
          required
          maxLength={120}
          autoComplete="name"
          defaultValue={name}
        />
      </label>
      <div className="mk-pair">
        <label>
          University
          <input
            name="uni"
            required
            maxLength={180}
            autoComplete="organization"
          />
        </label>
        <label>
          <span>
            College <small>(optional)</small>
          </span>
          <input name="college" maxLength={180} />
        </label>
        <label>
          <span>
            Student ID <small>(optional)</small>
          </span>
          <input name="student" maxLength={60} />
        </label>
        <label>
          <span>
            Year of study <small>(optional)</small>
          </span>
          <input name="year" maxLength={30} />
        </label>
        <label>
          Experience
          <select name="experience">
            <option>Novice</option>
            <option>Intermediate</option>
            <option>Experienced</option>
          </select>
        </label>
        <label>
          Participation
          <select value={mode} onChange={(ev) => setMode(ev.target.value)}>
            {(card.registration.size > 1
              ? ["Pair me", "Team", "Solo"]
              : ["Solo"]
            ).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {mode === "Team" && (
        <label>
          Partner email · both partners must name each other
          <input name="partner" type="email" required />
        </label>
      )}
      {card.registration.slots.length > 0 && (
        <fieldset className="dash-slots">
          <legend>Availability</legend>
          {card.registration.slots.map((s) => (
            <label key={s.id}>
              <input type="checkbox" data-slot value={s.id} defaultChecked />
              {s.round} · {when(s.time, card.zone)}
            </label>
          ))}
        </fieldset>
      )}
      <div className="mk-pair">
        <label>
          <span>
            Dietary requirements <small>(optional)</small>
          </span>
          <input name="dietary" maxLength={300} />
        </label>
        <label>
          <span>
            Accessibility needs <small>(optional)</small>
          </span>
          <input name="accessibility" maxLength={300} />
        </label>
      </div>
      <label className="dash-check">
        <input type="checkbox" name="consent" /> Photo consent
      </label>
      <small>
        {card.org} uses these details to administer the competition and share
        match information with participants and judges. Event data is deleted
        approximately {card.registration.retention} months after the event.
      </small>
      {error && <p role="alert">{error}</p>}
      <button className="mk-primary" disabled={busy}>
        {busy ? "Saving…" : "Register"} <ArrowRight size={17} />
      </button>
      <button type="button" className="mk-text" onClick={close}>
        Cancel
      </button>
    </form>
  );
}

function Host({ request, hasWorkspace }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        const v = Object.fromEntries(new FormData(ev.currentTarget));
        setBusy(true);
        setError("");
        try {
          const r = await request({ ...v, zone: browserZone }, "/api/me/host");
          localStorage.event = r.event;
          location.assign("/?workspace=1");
        } catch (err) {
          setError(err.message);
          setBusy(false);
        }
      }}
    >
      <p>
        Create a private workspace. You choose when to open registration, share
        invite codes and publish a listing.
      </p>
      {!hasWorkspace && (
        <label>
          University or society
          <input
            name="org"
            required
            maxLength={120}
            autoComplete="organization"
            placeholder="University Law Society"
          />
        </label>
      )}
      <label>
        Competition name
        <input
          name="name"
          required
          maxLength={140}
          placeholder="Spring Negotiation Open"
        />
      </label>
      <div className="mk-pair">
        <label>
          Format
          <select name="format">
            {formats.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Start date
          <input
            type="date"
            name="start"
            min={new Date().toLocaleDateString("sv-SE")}
            required
          />
        </label>
      </div>
      <small>
        We’ll add an editable 90-minute round at 10:00 in {browserZone}.
      </small>
      {error && <p role="alert">{error}</p>}
      <button className="mk-primary" disabled={busy}>
        {busy ? "Creating…" : "Create workspace"} <ArrowRight size={17} />
      </button>
    </form>
  );
}

export function Dashboard({ me: initial, request, Brand }) {
  const [me, setMe] = useState(initial),
    [dialog, setDialog] = useState(params.has("host") ? "host" : null),
    [joinError, setJoinError] = useState(sessionStorage.joinError || ""),
    [joined, setJoined] = useState(""),
    [busy, setBusy] = useState(false),
    [unread, setUnread] = useState(() => new Set());
  const inviteBox = useRef();
  const refresh = () =>
    request(null, "/api/me")
      .then(setMe)
      .catch((err) => {
        if (err.status === 401) location.reload();
      });
  useEffect(() => {
    sessionStorage.removeItem("joinError");
    if (params.has("host")) history.replaceState(null, "", "/");
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const read = seen();
    setUnread(
      new Set(
        me.competitions
          .flatMap((c) => c.notices)
          .map((n) => n.id)
          .filter((id) => !read.has(id)),
      ),
    );
  }, [me]);
  function read(ids) {
    markSeen(ids);
    setUnread(new Set([...unread].filter((id) => !ids.includes(id))));
  }
  async function join(code) {
    setBusy(true);
    setJoinError("");
    try {
      const r = await request({ code }, "/api/me/join");
      setJoined("Joined " + r.name + " as " + r.role.toLowerCase() + ".");
      history.replaceState(null, "", "/");
      if (inviteBox.current) inviteBox.current.value = "";
      await refresh();
    } catch (err) {
      setJoinError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const updates = me.competitions
    .flatMap((c) => c.notices.map((n) => ({ ...n, event: c.name })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
  const first = (me.account.name || me.account.email).split(/[\s@]/)[0];
  const cards = [...me.competitions].sort((a, b) =>
    a.start.localeCompare(b.start),
  );
  const hosting = me.competitions.some((c) => c.owner);
  return (
    <div className="market dash">
      <div className="market-top">
        <div className="market-width mk-bar">
          <a href="/" className="mk-brand">
            <Brand />
          </a>
          <a className="mk-nav" href="/?explore=1">
            <Compass size={17} />
            Explore
          </a>
          <span style={{ flex: 1 }} />
          <span className="dash-who">
            <b>{me.account.name}</b>
            <small>{me.account.email}</small>
          </span>
          <button
            className="mk-sign"
            onClick={async () => {
              await request({}, "/api/logout");
              localStorage.removeItem("event");
              location.assign("/");
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </div>
      <div className="market-width">
        <section className="dash-head">
          <div>
            <h1>Hi {first}</h1>
            <p>
              {invited() && !joined
                ? "You have an invite. Select Join to add the competition to your dashboard."
                : cards.length
                  ? "Here’s where each of your competitions stands."
                  : "Enter the invite code from your organiser to join your first competition."}
            </p>
          </div>
          <form
            className="dash-join"
            onSubmit={async (ev) => {
              ev.preventDefault();
              join(inviteBox.current.value);
            }}
          >
            <label htmlFor="invite-code">
              <TicketCheck size={17} /> Have an invite code?
            </label>
            <div>
              <input
                id="invite-code"
                ref={inviteBox}
                name="code"
                required
                autoComplete="off"
                autoCapitalize="characters"
                placeholder="ABCD-2345"
                maxLength={20}
                // Filled from an invite link, but joining shares your name and
                // email with the organiser, so it always takes a click.
                defaultValue={invited()}
              />
              <button className="mk-primary" disabled={busy}>
                Join
              </button>
            </div>
            {joinError && <p role="alert">{joinError}</p>}
            {joined && <p role="status">{joined}</p>}
          </form>
        </section>
        {updates.length > 0 && (
          <section className="dash-updates">
            <div className="dash-title">
              <h2>
                <BellRing size={19} /> Latest updates
                {unread.size > 0 && <small>{unread.size} new</small>}
              </h2>
              {unread.size > 0 && (
                <button
                  className="dash-ghost"
                  onClick={() => read([...unread])}
                >
                  Mark all as read
                </button>
              )}
            </div>
            <div className="dash-feed">
              {updates.map((n) => (
                <Notice
                  key={n.id}
                  n={n}
                  event={n.event}
                  fresh={unread.has(n.id)}
                />
              ))}
            </div>
          </section>
        )}
        <div className="dash-title">
          <h2>My competitions</h2>
          <button className="dash-ghost" onClick={() => setDialog("host")}>
            <Plus size={16} /> Host a competition
          </button>
        </div>
        {cards.length ? (
          <div className="dash-grid">
            {cards.map((c) => (
              <CompetitionCard
                key={c.id + c.role}
                card={c}
                unread={unread}
                read={read}
                leave={async (card) => {
                  await request(
                    { event: card.id, role: card.role },
                    "/api/me/leave",
                  );
                  refresh();
                }}
                register={(card) => setDialog(card)}
              />
            ))}
          </div>
        ) : (
          <div className="mk-blank">
            <Megaphone size={29} />
            <h3>No competitions yet</h3>
            <p>
              Your organiser shares an invite code for competitors, judges and
              co-organisers. Organising one yourself? Host a competition.
            </p>
            <a className="mk-primary" href="/?explore=1">
              Explore open competitions
            </a>
          </div>
        )}
        <div className="mk-foot">
          <b>Negotiate!</b>
          <span>University competition platform</span>
        </div>
      </div>
      {dialog === "host" && (
        <Dialog title="Host a competition" close={() => setDialog(null)}>
          <Host request={request} hasWorkspace={hosting} />
        </Dialog>
      )}
      {dialog && typeof dialog === "object" && (
        <Dialog title="Complete registration" close={() => setDialog(null)}>
          <Registration
            card={dialog}
            name={me.account.name}
            request={request}
            close={() => setDialog(null)}
            done={() => {
              setDialog(null);
              setJoined("Registration received.");
              refresh();
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

// The start page: the dashboard when signed in, otherwise sign-in and listings.
export default function Home({ request, Brand }) {
  const explore = params.has("explore") || params.has("event");
  const [me, setMe] = useState(undefined);
  useEffect(() => {
    if (explore) return;
    request(null, "/api/me")
      .then(setMe)
      .catch(() => setMe(null));
  }, []);
  if (explore || me === null)
    return <Marketplace request={request} Brand={Brand} />;
  if (me === undefined)
    return (
      <div className="market dash-loading">
        <Brand />
      </div>
    );
  return <Dashboard me={me} request={request} Brand={Brand} />;
}
