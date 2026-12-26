import Meeting from "./Meeting";
import {
  Video,
  Columns3,
  ChartColumn,
  CreditCard,
  ChevronLeft,
  Sun,
  Moon,
} from "lucide-react";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Scale,
  CalendarDays,
  FolderClosed,
  Radio,
  ClipboardCheck,
  Trophy,
  Mail,
  Settings,
  ChevronsUpDown,
  ChevronRight,
  PanelLeft,
  Search,
  Bell,
  Plus,
  MapPin,
  Calendar,
  Clock,
  Check,
  CircleCheck,
  ArrowRight,
  X,
  GraduationCap,
  Download,
  Upload,
  Link,
  Activity,
  Trash2,
  UserRound,
  Gavel,
  UsersRound,
  Swords,
  Copy,
  SquarePen,
  RefreshCw,
  Megaphone,
  KeyRound,
} from "lucide-react";
import Papa from "papaparse";
import "@fontsource-variable/inter";
import "./style.css";
import Home from "./Dashboard";
import { scoreDraft } from "./drafts";
import { accentShades } from "./accent.js";
const params = new URLSearchParams(location.search);
const isMarket =
  !location.hash &&
  !["meeting", "workspace", "billing", "demo"].some((k) => params.has(k));

let e, go, show, close, dismiss, toast, run, reload, openForm, copyLink;
const nav = {
  Overview: LayoutDashboard,
  Registration: ClipboardList,
  Teams: Users,
  Judges: Gavel,
  "Draw & schedule": CalendarDays,
  Briefs: FolderClosed,
  "Live control": Radio,
  "Invites & notices": Megaphone,
  Scoring: ClipboardCheck,
  Results: Trophy,
  Communications: Mail,
  Board: Columns3,
  Calendar: Calendar,
  Reports: ChartColumn,
  Billing: CreditCard,
  Activity: Activity,
  Settings: Settings,
};
// Each workspace screen has its own address, so reload, Back and shared links
// work. Private staff links keep their token in the fragment.
const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, "-");
const helperPages = Object.keys(nav).filter((_, i) =>
  [0, 1, 2, 3, 4, 6].includes(i),
);
const canOpen = (name) => e?.role !== "Helper" || helperPages.includes(name);
function currentPage() {
  const query = new URLSearchParams(location.search);
  if (query.has("billing")) return "Billing";
  return (
    Object.keys(nav).find((name) => slug(name) === query.get("page")) ||
    "Overview"
  );
}
function pageUrl(name) {
  const query = new URLSearchParams(location.search);
  query.delete("billing");
  if (!location.hash && !query.has("demo")) query.set("workspace", "1");
  query.set("page", slug(name));
  return "/?" + query + location.hash;
}
let address = location.href;
// True while a page form, such as Settings, holds changes that are not saved.
let unsaved = false;
function leaveSafely(next) {
  if (!unsaved) return next();
  show(
    "Leave without saving?",
    <>
      <p>Your changes on this page have not been saved.</p>
      <footer>
        <Btn data-focus onClick={() => close()}>
          Keep editing
        </Btn>
        <Btn
          onClick={() => {
            unsaved = false;
            next();
          }}
        >
          Leave without saving
        </Btn>
      </footer>
    </>,
  );
}
const headers = () => ({
  "X-Accord": "1",
  "X-Base": location.origin,
  "X-Access": location.hash.slice(1),
  "X-Event": e?.id || localStorage.event || "",
  "X-Workspace": params.has("workspace") ? "1" : "",
});
async function request(data, path, blob = false) {
  const r = await fetch(path || "/api/" + (data ? "action" : "state"), {
    headers: { ...headers(), "Content-Type": "application/json" },
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
  }).catch(() => {
    throw Error(
      "Could not reach Negotiate! Check your connection and try again.",
    );
  });
  if (!r.ok)
    throw Object.assign(
      Error((await r.json().catch(() => ({}))).detail || "Request failed"),
      { status: r.status },
    );
  return blob ? r.blob() : r.json();
}
function save(file, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function download(path, name) {
  try {
    save(await request(null, path, true), name);
  } catch (err) {
    toast(err.message);
  }
}
function csv(rows, name = "Export") {
  if (!rows.length) return toast("Nothing to export");
  save(
    new Blob([Papa.unparse(rows, { escapeFormulae: true })], {
      type: "text/csv",
    }),
    name + ".csv",
  );
}
const admin = () => e.role === "Organiser";
const by = (list, id) => list.find((p) => p.id === id);
const slot = (id) => by(e.slots, id);
const groups = () => Object.groupBy(e.people, (p) => p.team);
const team = (id) =>
  groups()
    [id]?.map((p) => p.name)
    .join(" & ") || "Swing team";
const judge = (id) => by(e.judges, id)?.name;
const rounds = () => [...new Set(e.slots.map((s) => s.round))];
const day = (d) => new Date(d.length === 10 ? d + "T12:00" : d);
const date = (d, options = { day: "numeric", month: "short" }) =>
  d ? day(d).toLocaleDateString("en-GB", options) : "—";
const time = (s) => s.time.slice(11, 16);
const end = (s) =>
  new Date(+day(s.time) + s.minutes * 60000).toTimeString().slice(0, 5);
const when = (s) => date(s.time) + " · " + time(s) + " – " + end(s);
const slotNames = () =>
  Object.fromEntries(e.slots.map((s) => [s.id, s.round + " · " + when(s)]));
const link = (token) => location.origin + location.pathname + "#" + token;
const initials = (name) =>
  name
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
function Avatar({ name = "SJ" }) {
  return (
    <span className={"avatar a" + (name.charCodeAt(0) % 5)}>
      {name.length <= 2 ? name : initials(name)}
    </span>
  );
}
function Brand() {
  return (
    <div className="brand">
      <svg width="32" height="32" viewBox="0 0 32 32" fill="#7054eb">
        <path d="M1 25 13 4Q16-1 19 4l3 5-11 19H4Q0 28 1 25" />
        <path d="M14 28 23.6 12 31 25Q32 28 28 28Z" fill="#a28df9" />
      </svg>
      <span>{e?.brand || "Negotiate!"}</span>
    </div>
  );
}
function Btn({ children, icon: I, primary = false, ...props }) {
  return (
    <button
      type="button"
      className={primary ? "btn primary" : "btn"}
      {...props}
    >
      {I && <I size={16} />}
      {children}
    </button>
  );
}
function Icon({ icon: I, title, ...props }) {
  return (
    <button
      type="button"
      className="icon"
      title={title}
      aria-label={title}
      {...props}
    >
      <I size={18} />
    </button>
  );
}
// A fault in one screen or dialog must not blank the whole app.
class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty" role="alert">
        <b>Something went wrong here</b>
        <p>
          Anything you saved is safe. Reload the page to carry on. If it happens
          again, note what you were doing and tell your organiser.
        </p>
        <Btn primary onClick={() => location.reload()}>
          Reload page
        </Btn>
      </div>
    );
  }
}
function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
// What the server refused, and the field it names, for the form being sent.
const Problem = React.createContext(null);
let refused = null;
let submitting = false;
const problemFields = [
  [/partner/i, "partner"],
  [/already registered|already uses|email/i, "email"],
  [/university/i, "uni"],
  [/time zone/i, "zone"],
  [/brand colour/i, "accent"],
  [/unique room/i, "name"],
  [/capacity/i, "capacity"],
  [/duration/i, "minutes"],
  [/unique round/i, "round"],
  [/room occupied|room too small/i, "room"],
  [/start date/i, "start"],
];
// The message for a group of tick boxes, named by the first of them.
function ProblemWith({ name }) {
  const problem = React.useContext(Problem);
  return (
    problem?.name === name && (
      <p className="problem" role="alert">
        {problem.text}
      </p>
    )
  );
}
function Field({
  label,
  name,
  type = "text",
  options,
  value,
  required = true,
  ...props
}) {
  const problem = React.useContext(Problem);
  const wrong = problem?.name === name && problem;
  const attr = {
    name,
    required,
    defaultValue: value ?? "",
    ...props,
    ...(wrong && { "aria-invalid": true }),
  };
  return (
    <label>
      {label}
      {!required && type !== "checkbox" && " (optional)"}
      {wrong && (
        <span className="problem" role="alert">
          {wrong.text}
        </span>
      )}
      {options ? (
        <select {...attr}>
          {(Array.isArray(options)
            ? options.map((o) => [o, o])
            : Object.entries(options)
          ).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...attr} />
      ) : type === "checkbox" ? (
        <span className="check">
          <input
            name={name}
            type="checkbox"
            defaultChecked={!!value}
            {...props}
          />
          {props.title || "Yes"}
        </span>
      ) : (
        <input type={type} {...attr} />
      )}
    </label>
  );
}
// Set `draft` when the caller keeps unsent values itself, so leaving is safe.
function Form({
  children,
  onSave,
  submit = "Save",
  cancel = true,
  draft = false,
  note,
  onInput,
  ...props
}) {
  const [problem, setProblem] = useState(null);
  const form = useRef();
  useEffect(() => {
    if (problem?.name) form.current.elements[problem.name].focus();
  }, [problem]);
  return (
    <form
      ref={form}
      data-draft={draft || undefined}
      {...props}
      onInput={(ev) => {
        if (
          !problem?.name ||
          ev.target.name === problem.name ||
          ev.target.closest("fieldset")?.elements[problem.name]
        )
          setProblem(null);
        onInput?.(ev);
      }}
      onSubmit={async (ev) => {
        ev.preventDefault();
        const f = ev.currentTarget;
        let d = Object.fromEntries(new FormData(f));
        for (const i of f.elements) {
          if (!i.name) continue;
          if (i.type === "checkbox") d[i.name] = i.checked;
          if (i.type === "number") d[i.name] = i.valueAsNumber;
        }
        refused = null;
        let field;
        submitting = true;
        try {
          await onSave(d);
        } catch (err) {
          refused = err.message;
          field = err.field;
        } finally {
          submitting = false;
        }
        if (!refused || !f.isConnected) return;
        const name =
          field ||
          problemFields.find(
            ([words, key]) => words.test(refused) && f.elements[key]?.focus,
          )?.[1];
        setProblem({ text: refused, name });
      }}
    >
      <Problem value={problem}>{children}</Problem>
      {problem && !problem.name && (
        <p className="problem" role="alert">
          {problem.text}
        </p>
      )}
      <footer>
        {note && <small role="status">{note}</small>}
        {cancel && (
          <Btn onClick={() => dismiss()}>
            {cancel === true ? "Cancel" : cancel}
          </Btn>
        )}
        <Btn type="submit" primary>
          {submit}
        </Btn>
      </footer>
    </form>
  );
}
// Keyboard users can reach the area only when there is something to scroll.
function Scroll({ label, children }) {
  const ref = useRef();
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const watch = new ResizeObserver(() =>
      setWide(el.scrollWidth > el.clientWidth),
    );
    watch.observe(el);
    watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className="scroll"
      {...(wide && { tabIndex: 0, role: "region", "aria-label": label })}
    >
      {children}
    </div>
  );
}
// On a phone each row becomes a card (see `.cards` in style.css). `phone` says
// how a column appears there: "wide" takes a full line, "fill" shares a line,
// "plain" needs no label, "end" holds actions. Other columns show their label.
// Explicit roles keep the table meaning when CSS changes the display type.
function table(cols, rows, phone = {}, empty = "No entries yet") {
  const kind = (i) =>
    phone[i] ||
    (i === 0 ? "wide" : ["", "Actions"].includes(cols[i]) ? "end" : "label");
  return rows.length ? (
    <Scroll label={cols.find(Boolean) + " table"}>
      <table className="cards" role="table">
        <thead role="rowgroup">
          <tr role="row">
            {cols.map((x, i) => (
              <th key={i} role="columnheader">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r, i) => (
            <tr key={i} role="row">
              {r.map((v, j) => (
                <td
                  key={j}
                  role="cell"
                  className={"on-phone-" + kind(j)}
                  data-label={cols[j]}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  ) : (
    <Empty>{empty}</Empty>
  );
}
function Page({ title, actions, children }) {
  // A personal page already has the competition's name as its main heading.
  const Title = admin() || e.role === "Helper" ? "h1" : "h2";
  return (
    <>
      <div className="section">
        <Title>{title}</Title>
        <div className="actions">{actions}</div>
      </div>
      {children}
    </>
  );
}
function Card({ title, actions, children, cls = "" }) {
  return (
    <section className={"card " + cls}>
      <div className="cardhead">
        <h2>{title}</h2>
        <div className="actions">{actions}</div>
      </div>
      {children}
    </section>
  );
}
function Modal({ title, wide, status, children }) {
  const ref = useRef();
  // The last field changed, and what to do if the user discards the change.
  const edited = useRef(null);
  const [leaving, setLeaving] = useState(null);
  dismiss = (next = close) =>
    edited.current ? setLeaving(() => next) : next();
  // A layout effect closes the dialog before React removes it, which lets the
  // browser return focus to the control that opened it.
  useLayoutEffect(() => {
    const el = ref.current;
    // `close` changes on every render, so remove the same function we add.
    const closed = close;
    el.showModal();
    (el.querySelector("[data-focus]") || el.querySelector("h2")).focus();
    el.addEventListener("close", closed);
    // Back or reload can leave the site, where the dialog cannot ask first.
    window.onbeforeunload = (ev) => {
      if (edited.current) ev.preventDefault();
    };
    return () => {
      window.onbeforeunload = null;
      el.removeEventListener("close", closed);
      el.close();
    };
  }, []);
  const drawer =
    /Edit team|Edit competitor|Edit judge|Edit task|Edit match|Move or edit/.test(
      title,
    );
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      className={"modal" + (wide ? " wide" : "") + (drawer ? " drawer" : "")}
      onCancel={(ev) => {
        if (ev.target !== ev.currentTarget) return;
        ev.preventDefault();
        dismiss();
      }}
      onInput={(ev) => {
        if (ev.target.form && !ev.target.form.dataset.draft) {
          edited.current = ev.target;
          setLeaving(null);
        }
      }}
      onMouseDown={(ev) => {
        const box = ev.currentTarget.getBoundingClientRect();
        if (
          ev.target === ev.currentTarget &&
          (ev.clientX < box.left ||
            ev.clientX > box.right ||
            ev.clientY < box.top ||
            ev.clientY > box.bottom)
        )
          dismiss();
      }}
    >
      <div className="cardhead">
        <h2 id="modal-title" tabIndex={-1}>
          {title}
        </h2>
        <Icon title="Close" icon={X} onClick={() => dismiss()} />
      </div>
      <div className="content">{children}</div>
      {leaving && (
        <div className="leaving" role="alert">
          <b>Discard your changes?</b>
          <Btn
            autoFocus
            onClick={() => {
              // The field may be gone, so fall back to the window's first one.
              (edited.current.isConnected
                ? edited.current
                : ref.current.querySelector("input, select, textarea")
              )?.focus();
              setLeaving(null);
            }}
          >
            Keep editing
          </Btn>
          <Btn onClick={() => leaving()}>Discard</Btn>
        </div>
      )}
      {status}
    </dialog>
  );
}
function badge(label, color = "purple") {
  return <span className={"tag " + color}>{label}</span>;
}
// The button repeats the action, so nobody has to guess what "Confirm" does.
function confirmAction(title, text, data, submit, done) {
  show(
    title,
    <Form onSave={() => run(data, done)} submit={submit}>
      <p>{text}</p>
    </Form>,
  );
}
function selectEvent(id) {
  window.onbeforeunload = null;
  localStorage.event = id;
  location.assign("/?workspace=1");
}
function switcher() {
  show(
    "Competitions",
    <>
      {e.events.map((x) => (
        <button className="option" key={x.id} onClick={() => selectEvent(x.id)}>
          <GraduationCap />
          {x.name}
          {x.id === e.id && <Check />}
        </button>
      ))}
      <button
        className="option link"
        onClick={() =>
          openForm("New competition", "create", [
            ["name", "Competition name"],
            ["start", "New start date", "date", true],
            ["clone", "Copy rounds, rubric and templates", "checkbox"],
          ])
        }
      >
        <Plus />
        New competition
      </button>
    </>,
  );
}
function SearchBox() {
  const [q, set] = useState("");
  const rows = [
    ...Object.keys(nav).map((x) => [x, () => go(x)]),
    ...e.people.map((p) => [p.name + " · " + p.uni, () => person(p)]),
    ...e.judges.map((p) => [p.name + " · Judge", () => person(p, true)]),
    ...e.briefs.map((b) => [b.name + " · " + b.round, () => go("Briefs")]),
    ...e.matches.map((m) => [
      m.teams.map(team).join(" vs ") + " · " + m.room,
      () => matchInfo(m),
    ]),
    ...Object.keys(groups()).map((id) => [
      team(id) + " · Team",
      () => go("Teams"),
    ]),
    ...e.tasks.map((t) => [t.title, () => task(t)]),
    ...e.slots.map((s) => [
      s.round + " · " + when(s),
      () => go("Draw & schedule"),
    ]),
  ];
  return (
    <>
      <input
        placeholder="Find a page, person, task or round"
        value={q}
        data-focus
        aria-label="Search workspace"
        onChange={(ev) => set(ev.target.value)}
      />
      {rows
        .filter(([x]) => x.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 12)
        .map(([x, fn], i) => (
          <button className="option" key={i} onClick={fn}>
            {x}
            <ChevronRight />
          </button>
        ))}
    </>
  );
}
function createMenu() {
  show(
    "Create",
    <>
      {[
        [CircleCheck, "Task", task],
        [UserRound, "Registration", () => person()],
        [Gavel, "Judge", () => person(null, true)],
        [Calendar, "Round slot", newSlot],
        [Upload, "Brief", brief],
        [Mail, "Message", compose],
      ].map(([I, t, f]) => (
        <button className="option" key={t} onClick={() => f()}>
          <I />
          {t}
          <ChevronRight />
        </button>
      ))}
    </>,
  );
}
// Keep acknowledgement state per staff member on this device. Store only
// numeric fingerprints, so notification text stays out of browser storage.
function alertId(row) {
  let hash = 0;
  for (const char of row.join("\0"))
    hash = (Math.imul(31, hash) + char.charCodeAt(0)) | 0;
  return hash;
}
function Inbox({ rows, initial, save }) {
  const [read, mark] = useState(initial);
  const [onlyNew, filter] = useState(false);
  const visible = rows.filter(
    (row) => !onlyNew || !read.includes(alertId(row)),
  );
  function update(next) {
    const current = rows.map(alertId).filter((id) => next.includes(id));
    mark(current);
    save(current);
  }
  return (
    <>
      <div className="toolbar">
        <Btn onClick={() => filter(!onlyNew)}>
          {onlyNew ? "Show all" : "Unread only"}
        </Btn>
        <Btn onClick={() => update(rows.map(alertId))}>Mark all as read</Btn>
      </div>
      {visible.length ? (
        visible.map(([label, page], i) => {
          const id = alertId([label, page]),
            seen = read.includes(id);
          return (
            <div key={i} className="inbox-row">
              <button
                className="option"
                onClick={() => {
                  update([...read, id]);
                  go(page);
                }}
              >
                <span>
                  {!seen && <i aria-label="Unread" />}
                  {label}
                  <small>{page}</small>
                </span>
                <ChevronRight />
              </button>
              <Icon
                icon={seen ? Mail : Check}
                title={seen ? "Mark unread" : "Mark read"}
                onClick={() =>
                  update(seen ? read.filter((k) => k !== id) : [...read, id])
                }
              />
            </div>
          );
        })
      ) : (
        <Empty>You’re all caught up</Empty>
      )}
    </>
  );
}
function App() {
  const [readAlerts, setReadAlerts] = useState([]);
  const [theme, setTheme] = useState(localStorage.theme || "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  const [data, setData] = useState(),
    [page, setPage] = useState(currentPage),
    [modal, setModal] = useState(),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [fold, setFold] = useState(false),
    [err, setErr] = useState(""),
    [offline, setOffline] = useState("");
  const loaded = useRef(),
    // Why opening failed: "passing" if trying again may work, or "expired".
    fault = useRef("");
  const passes = (err) => !err.status || err.status >= 500;
  e = data;
  close = () => setModal(null);
  show = (title, body, wide = false) => {
    const next = () => setModal({ title, body, wide });
    if (modal) dismiss(next);
    else next();
  };
  go = (x) => {
    if (x !== page && unsaved) {
      if (innerWidth < 900) setFold(false);
      return leaveSafely(() => go(x));
    }
    if (x !== page) history.pushState(null, "", pageUrl(x));
    address = location.href;
    setPage(x);
    close();
    if (innerWidth < 900) setFold(false);
    window.scrollTo(0, 0);
  };
  toast = (x) => {
    setNote(String(x));
    clearTimeout(window.noteTimer);
    window.noteTimer = setTimeout(() => setNote(""), 4500);
  };
  reload = async () => {
    const result = await request();
    for (const [name, value] of Object.entries(accentShades(result.accent)))
      document.documentElement.style.setProperty(name, value);
    const seen = localStorage.getItem(
      "notifications." + result.id + "." + result.who,
    );
    setReadAlerts(seen ? seen.split(",").map(Number) : []);
    setData(result);
    loaded.current = new Date();
    setOffline("");
  };
  // Quietly fetch the latest details, and say so if they stop arriving.
  const refresh = () =>
    reload().catch((err) =>
      setOffline(passes(err) ? "No connection." : err.message),
    );
  const openWorkspace = () => {
    setErr("");
    return reload()
      .then(() => {
        if (location.search === "?billing=success" && !location.hash) {
          history.replaceState(null, "", pageUrl("Billing"));
          address = location.href;
          run({ op: "refreshBilling" });
        }
      })
      .catch((err) => {
        fault.current = passes(err)
          ? "passing"
          : err.status === 403
            ? "expired"
            : "";
        setErr(err.message);
      });
  };
  run = async (d, done) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await request(d);
      if (r.event) return selectEvent(r.event);
      if (d.op === "withdraw" && !admin()) {
        // The private link stops working at once, so there is nothing to reload.
        close();
        setData(null);
        fault.current = "";
        setErr(done);
        return true;
      }
      await reload();
      close();
      toast(done || r.message);
      return true;
    } catch (err) {
      // A form keeps the message beside its fields. Elsewhere it is brief.
      refused = err.message;
      if (!submitting) toast(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  copyLink = async (token) => {
    try {
      await navigator.clipboard.writeText(link(token));
      toast("Link copied");
    } catch {
      show(
        "Copy link",
        <input
          readOnly
          value={link(token)}
          onFocus={(ev) => ev.target.select()}
        />,
      );
    }
  };
  openForm = (title, op, fields, obj = {}, extra = {}, submit = "Save") =>
    show(
      title,
      <Form onSave={(d) => run({ op, ...extra, ...d })} submit={submit}>
        {fields.map(([name, label, type = "text", optional = false]) => (
          <Field
            key={name}
            name={name}
            label={label}
            type={typeof type === "string" ? type : undefined}
            options={typeof type === "object" ? type : null}
            required={!optional}
            value={obj[name]}
          />
        ))}
      </Form>,
    );
  useEffect(() => {
    window.onhashchange = () => location.reload();
    if (isMarket) return;
    const onPage = (ev) => {
      if (ev.persisted) location.reload();
    };
    window.addEventListener("pageshow", onPage);
    openWorkspace();
    function keys(ev) {
      const open = document.querySelector("dialog.modal[open]");
      if (ev.key === "Escape" && open) {
        // Chromium skips the cancel event on a repeated Escape.
        ev.preventDefault();
        dismiss();
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "k" && e && admin()) {
        ev.preventDefault();
        if (open) return;
        show("Search", <SearchBox />);
      }
    }
    function onBack() {
      if (innerWidth < 900) setFold(false);
      if (document.querySelector("dialog.modal[open]")) {
        // Back closes an open dialog first, as people expect on a phone.
        history.pushState(null, "", address);
        dismiss();
        return;
      }
      if (unsaved) {
        // Stay here until the person decides, then go back for real.
        history.pushState(null, "", address);
        return leaveSafely(() => {
          close();
          history.back();
        });
      }
      address = location.href;
      setPage(currentPage());
    }
    function onLeave(ev) {
      if (unsaved) ev.preventDefault();
    }
    window.addEventListener("keydown", keys);
    window.addEventListener("popstate", onBack);
    window.addEventListener("beforeunload", onLeave);
    // Before the workspace has opened, the opening screen says what is wrong.
    const onOffline = () => loaded.current && setOffline("No connection.");
    const onOnline = () => {
      // New details could replace a form that is being filled in, for example
      // when registration has just closed. Sending it will say so instead.
      if (loaded.current && unsaved) setOffline("");
      else if (loaded.current) refresh();
      else if (fault.current === "passing") openWorkspace();
    };
    // Someone coming back to this tab should see today's matches.
    const onReturn = () =>
      document.visibilityState === "visible" &&
      loaded.current &&
      !unsaved &&
      refresh();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pageshow", onPage);
    };
  }, []);
  useEffect(() => {
    if (
      !data ||
      modal ||
      busy ||
      !["Live control", "Scoring", "Activity"].includes(page)
    )
      return;
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [page, modal, busy, data]);
  // Participants keep this page open on the day, so delay notices must arrive
  // without a reload. Meetings manage their own updates.
  useEffect(() => {
    if (
      !data ||
      modal ||
      busy ||
      params.has("meeting") ||
      !["Competitor", "Judge"].includes(data.role)
    )
      return;
    const t = setInterval(() => !unsaved && refresh(), 60000);
    return () => clearInterval(t);
  }, [modal, busy, data]);
  const staff = data && (admin() || e.role === "Helper");
  const screen = canOpen(page) ? page : "Overview";
  const shown = useRef();
  useEffect(() => {
    if (!data) return;
    document.title = [
      new URLSearchParams(location.search).has("meeting")
        ? "Meeting"
        : staff && screen,
      e.name,
      e.brand || "Negotiate!",
    ]
      .filter(Boolean)
      .join(" · ");
    // Tell screen readers about a new screen by moving focus to its heading.
    if (staff && shown.current && shown.current !== screen) {
      const heading = document.querySelector("main h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
    }
    shown.current = screen;
  }, [data, screen]);
  if (isMarket) return <Home request={request} Brand={Brand} />;
  if (!data)
    return (
      <div className="loading">
        <Brand />
        {err ? (
          <p role="alert">
            {err}
            {fault.current === "expired" &&
              location.hash &&
              " Ask the organiser to send you a new one."}
          </p>
        ) : (
          <p role="status">Opening workspace…</p>
        )}
        {err && fault.current === "passing" && (
          <Btn primary onClick={openWorkspace}>
            Try again
          </Btn>
        )}
        {err &&
          fault.current !== "passing" &&
          !location.hash &&
          !params.has("workspace") && (
            <Form
              submit="Sign in"
              cancel={false}
              onSave={async (d) => {
                try {
                  selectEvent((await request(d, "/api/login")).event);
                } catch (error) {
                  setErr(error.message);
                }
              }}
            >
              <Field
                label="Workspace owner key"
                name="password"
                type="password"
              />
            </Form>
          )}
        {err &&
          fault.current !== "passing" &&
          !location.hash &&
          params.has("workspace") && (
            <Btn primary onClick={() => location.assign("/?auth=signin")}>
              Sign in
            </Btn>
          )}
        {err && fault.current !== "passing" && (
          <Btn
            onClick={() => {
              localStorage.removeItem("event");
              location.href = "/";
            }}
          >
            Explore competitions
          </Btn>
        )}
      </div>
    );
  const meetingId = new URLSearchParams(location.search).get("meeting");
  if (meetingId) {
    const match = e.matches?.find((m) => m.id === meetingId);
    const leave = () => {
      // Go back when this tab opened the lobby, so history gains no duplicate.
      const joined = sessionStorage.joined === meetingId;
      sessionStorage.removeItem("joined");
      if (joined && history.length > 1) return history.back();
      const from = new URLSearchParams(location.search).get("page");
      const query = new URLSearchParams({
        ...(!location.hash && { workspace: "1" }),
        ...(from && { page: from }),
      }).toString();
      location.replace("/" + (query && "?" + query) + location.hash);
    };
    if (
      !match ||
      !["Judge", "Competitor", "Organiser"].includes(e.role) ||
      (["Done", "Scored"].includes(match.status) && !match.meetingActive)
    )
      return (
        <div className="loading">
          <Brand />
          <h2>
            {match
              ? "This meeting is unavailable"
              : "Open your private meeting link"}
          </h2>
          <p>
            Use the personal link in your match email or join from your assigned
            match.
          </p>
          <Btn onClick={leave}>Return to competition</Btn>
        </div>
      );
    return (
      <Meeting
        event={e}
        match={match}
        slot={slot(match.slot)}
        request={request}
        leave={leave}
        when={when}
      />
    );
  }
  const screens = {
    Overview: Overview,
    Registration: People,
    Teams: Teams,
    Judges: JudgePeople,
    "Draw & schedule": Draw,
    Briefs: Briefs,
    "Live control": Live,
    "Invites & notices": Notices,
    Scoring: Scoring,
    Results: Results,
    Communications: Communications,
    Board,
    Calendar: CalendarView,
    Reports: Insights,
    Billing,
    Activity: History,
    Settings: Config,
  };
  const Screen = screens[screen];
  const alerts = staff
    ? [
        ...(e.warnings || []).map((w) => [w.text, w.page]),
        ...(e.flags || []).map((f) => [f, "Scoring"]),
        ...e.tasks
          .filter(
            (t) => !t.done && t.date <= new Date().toLocaleDateString("sv-SE"),
          )
          .map((t) => [t.title, "Overview"]),
        ...e.matches
          .filter((m) => m.status === "Done")
          .map((m) => [
            "Missing scores · " +
              when(slot(m.slot)) +
              " · " +
              m.teams.map(team).join(" vs "),
            admin() ? "Scoring" : "Live control",
          ]),
        ...e.people
          .filter((p) => p.mode === "Team" && groups()[p.team].length === 1)
          .map((p) => [p.name + " · partner unconfirmed", "Teams"]),
        ...e.people
          .filter((p) => !p.slots.length)
          .map((p) => [p.name + " · no availability", "Registration"]),
        ...(e.drafts?.length
          ? [[e.drafts.length + " emails awaiting approval", "Communications"]]
          : []),
      ]
    : [];
  // An open dialog makes the rest of the page inert, so show status inside it.
  const status = (
    <>
      {busy && <div className="busy">Saving…</div>}
      {note && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </>
  );
  const connection = (
    <div role="status" className={offline ? "offline" : ""}>
      {offline && (
        <>
          <span>
            {offline} These details are from{" "}
            {loaded.current.toLocaleTimeString("en-GB", {
              timeZone: e.zone,
              hour: "2-digit",
              minute: "2-digit",
            })}
            .
          </span>
          <Btn onClick={refresh}>Try again</Btn>
        </>
      )}
    </div>
  );
  return (
    <>
      {staff ? (
        <div className={"shell " + (fold ? "fold" : "")}>
          <aside>
            <a
              href="/"
              style={{ color: "inherit" }}
              aria-label={(e.brand || "Negotiate!") + " · Explore competitions"}
            >
              <Brand />
            </a>
            <button
              className="switch"
              disabled={!e.events?.length}
              onClick={switcher}
            >
              <span>
                <GraduationCap size={19} />
              </span>
              <b>{e.name}</b>
              <ChevronsUpDown size={16} />
            </button>
            <nav>
              {Object.entries(nav).map(([name, I], i) =>
                !canOpen(name) ? null : (
                  <React.Fragment key={name}>
                    {[0, 6].includes(i) && (
                      <h4>{i ? "Operations" : "Competition"}</h4>
                    )}
                    <a
                      className={screen === name ? "active" : ""}
                      aria-current={screen === name ? "page" : undefined}
                      href={pageUrl(name)}
                      // Leave Ctrl, Cmd, Shift and middle clicks to the
                      // browser, which opens the screen in a new tab.
                      onClick={(ev) => {
                        if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
                        ev.preventDefault();
                        go(name);
                      }}
                    >
                      <I />
                      {name}
                      {name === "Communications" && e.drafts?.length > 0 && (
                        <small>{e.drafts.length}</small>
                      )}
                    </a>
                  </React.Fragment>
                ),
              )}
            </nav>
            <div className="profile">
              <Avatar name={e.sample ? "SJ" : "WO"} />
              <div>
                <b>
                  {e.role === "Helper"
                    ? "Event helper"
                    : e.who
                      ? by(e.links, e.who)?.name
                      : e.sample
                        ? "Sarah James"
                        : "Workspace owner"}
                </b>
                <small>{e.role}</small>
              </div>
              <Icon
                icon={RefreshCw}
                title="Refresh workspace"
                onClick={() => reload().then(() => toast("Up to date"))}
              />
            </div>
          </aside>
          <div className="work">
            <header>
              <Icon
                icon={PanelLeft}
                title="Toggle sidebar"
                onClick={() => setFold(!fold)}
              />
              <span className="divider" />
              <span className="crumb">Workspace</span>
              <ChevronRight size={15} className="crumb" />
              <b>{screen}</b>
              <div className="spacer" />
              {admin() && (
                <button
                  className="search"
                  onClick={() => show("Search", <SearchBox />)}
                >
                  <Search size={16} />
                  Search
                  <kbd>
                    {/Mac|iP/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
                  </kbd>
                </button>
              )}
              {(e.account || e.managed) && !e.who && (
                <Btn
                  onClick={() =>
                    leaveSafely(async () => {
                      await request({}, "/api/logout");
                      localStorage.removeItem("event");
                      sessionStorage.clear();
                      location.replace("/");
                    })
                  }
                >
                  Sign out
                </Btn>
              )}
              <Icon
                title={theme === "dark" ? "Light mode" : "Dark mode"}
                icon={theme === "dark" ? Sun : Moon}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              />
              <button
                className="bell icon"
                aria-label="Notifications"
                onClick={() =>
                  show(
                    "Notifications",
                    <Inbox
                      rows={alerts}
                      initial={readAlerts}
                      save={(values) => {
                        localStorage.setItem(
                          "notifications." + e.id + "." + e.who,
                          values.join(","),
                        );
                        setReadAlerts(values);
                      }}
                    />,
                  )
                }
              >
                <Bell size={19} />
                {alerts.some((row) => !readAlerts.includes(alertId(row))) && (
                  <i />
                )}
              </button>
              <Btn
                primary
                icon={Plus}
                onClick={admin() ? createMenu : () => task()}
              >
                Create
              </Btn>
            </header>
            {connection}
            <main>
              <Boundary key={screen}>
                <Screen />
              </Boundary>
            </main>
          </div>
        </div>
      ) : (
        <div className="portal">
          {connection}
          <div className="section">
            <a
              href="/"
              style={{ color: "inherit" }}
              aria-label={(e.brand || "Negotiate!") + " · Explore competitions"}
            >
              <Brand />
            </a>
            <Icon
              title="Switch theme"
              icon={theme === "dark" ? Sun : Moon}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            />
          </div>
          <div className="portal-head">
            <h1>{e.name}</h1>
            <p>{e.welcome}</p>
            <small>
              {[e.cohosts, e.sponsor && "Sponsored by " + e.sponsor]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <p>
            {e.me && <b>{e.me.name} · </b>}
            {e.org} · {e.role}
          </p>
          {e.role === "Registration" && (
            <p>
              {date(e.start)} – {date(e.end)} · {e.format} · {e.mode} · {e.zone}
            </p>
          )}
          <Boundary>
            <Portal />
          </Boundary>
        </div>
      )}
      {modal ? (
        <Modal key={modal.title} {...modal} status={status}>
          <Boundary>{modal.body}</Boundary>
        </Modal>
      ) : (
        status
      )}
    </>
  );
}

function Spark({ rows, color, id }) {
  const counts = Object.values(
    Object.groupBy(rows, (x) => x.created || x.slot || x[0]?.created || ""),
  ).map((a) => a.length);
  const values = [
    0,
    ...counts.map((_, i) => counts.slice(0, i + 1).reduce((a, b) => a + b, 0)),
  ];
  const points = values.map((v, i) => [
    (i * 92) / (values.length - 1 || 1),
    32 - (27 * v) / (rows.length || 1),
  ]);
  const path = points.reduce(
    (s, [x, y], i) =>
      i
        ? s +
          " C" +
          (points[i - 1][0] + x) / 2 +
          " " +
          points[i - 1][1] +
          " " +
          (points[i - 1][0] + x) / 2 +
          " " +
          y +
          " " +
          x +
          " " +
          y
        : "M0 32",
    "",
  );
  return (
    <svg className="spark" viewBox="0 0 94 40">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " V40 H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
function task(t = {}) {
  show(
    t.id ? "Edit task" : "New task",
    <Form
      onSave={(d) => run({ op: "task", id: t.id, ...d })}
      submit={t.id ? "Save changes" : "Add task"}
    >
      <Field name="title" label="Task name" value={t.title} data-focus />
      <Field name="owner" label="Assignee" value={t.owner || "SJ"} />
      <div className="two">
        <Field
          name="date"
          label="Due date"
          type="date"
          value={t.date || new Date().toLocaleDateString("sv-SE")}
        />
        <Field
          name="priority"
          label="Priority"
          options={["High", "Medium", "Low"]}
          value={t.priority || "Medium"}
        />
      </div>
      {t.id && (
        <Btn
          icon={Trash2}
          onClick={() => run({ op: "task", id: t.id, remove: true })}
        >
          Delete task
        </Btn>
      )}
    </Form>,
  );
}
function listingDialog() {
  show(
    e.listed ? "Manage listing" : "List competition",
    <>
      <p>
        These details will be visible to anyone visiting Negotiate!. Only
        include public information.
      </p>
      <h3>{e.name}</h3>
      <p>
        {e.org} · {date(e.start)} · {e.format} · {e.mode}
      </p>
      <Form
        onSave={(d) => run({ op: "listing", listed: true, ...d })}
        submit={e.listed ? "Update listing" : "Publish listing"}
      >
        <Field
          name="summary"
          label="Description and eligibility"
          type="textarea"
          placeholder="Who can enter? How will rounds run?"
          minLength={10}
          maxLength={650}
          value={e.summary}
        />
        <Field
          name="open"
          label="Open registration"
          type="checkbox"
          value={e.open}
        />
        <small>
          Public details include your society, co-hosts, sponsor, dates, venue,
          format, team size and eligibility. Open registration also shares your
          registration form.
        </small>
        {e.listed && (
          <Btn
            onClick={() =>
              confirmAction(
                "Remove public listing?",
                "This hides the directory entry. Direct registration links follow the registration setting.",
                { op: "listing", listed: false },
                "Remove listing",
              )
            }
          >
            Unlist competition
          </Btn>
        )}
      </Form>
    </>,
  );
}
function Launch() {
  if (!(e.account || e.managed) || e.who) return null;
  const expired = e.end < e.current.slice(0, 10);
  const slots = e.slots.length;
  return (
    <section className="launch">
      <div>
        <b>
          {expired
            ? "Competition ended"
            : e.listed
              ? "Listed on Negotiate!"
              : "Private competition"}
        </b>
        <small>
          {expired
            ? "Create a new competition to reuse this schedule."
            : e.listed
              ? "Visitors can find your event in the competition directory."
              : slots
                ? "Review the round times before opening registration."
                : "Add your first time slot, then list the competition or share a private link."}
        </small>
      </div>
      <div className="actions">
        <Btn
          icon={Calendar}
          onClick={() => (slots ? go("Draw & schedule") : newSlot())}
        >
          {slots ? "Review slots" : "Add slot"}
        </Btn>
        {e.listed && !expired && (
          <a className="btn" href={"/?event=" + e.id}>
            View listing
          </a>
        )}
        {(!expired || e.listed) && (
          <Btn primary disabled={!slots} onClick={listingDialog}>
            {e.listed ? "Manage listing" : "List competition"}
          </Btn>
        )}
      </div>
    </section>
  );
}
function Overview() {
  const [filter, set] = useState("Incomplete");
  const today = new Date().toLocaleDateString("sv-SE"),
    tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE");
  const tasks = e.tasks
    .filter(
      (t) => filter === "All tasks" || (filter === "Completed") === t.done,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <div className="hero">
        <div className="pill">
          <i />
          {e.open &&
          e.current.slice(0, 10) <= e.end &&
          (!e.cutoff || e.cutoff > e.current)
            ? "Registration open"
            : "Registration closed"}
        </div>
        <h1>{e.name}</h1>
        <div className="meta">
          <span>
            <CalendarDays />
            {e.start === e.end
              ? date(e.start)
              : date(
                  e.start,
                  e.start.slice(0, 7) === e.end.slice(0, 7)
                    ? { day: "numeric" }
                    : undefined,
                ) +
                " – " +
                date(e.end)}{" "}
            {e.end.slice(0, 4)}
          </span>
          <span>
            <MapPin />
            {e.location || e.mode}
          </span>
          <span>
            <Scale />
            {e.format}
          </span>
        </div>
      </div>
      <Launch />
      <div className="stats">
        {[
          [UserRound, "Registrations", e.people, "#7957ed", "Registration"],
          [UsersRound, "Teams", Object.values(groups()), "#14ae92", "Teams"],
          [Gavel, "Judges", e.judges, "#ed9236", "Judges"],
          [Swords, "Matches", e.matches, "#5286ef", "Draw & schedule"],
        ].map(([I, label, rows, color, page], i) => (
          <button key={page} className="stat" onClick={() => go(page)}>
            <span style={{ color, background: color + "18" }}>
              <I size={19} />
            </span>
            {label}
            <strong>{rows.length}</strong>
            <Spark rows={rows} color={color} id={"g" + i} />
          </button>
        ))}
      </div>
      <div className="overview">
        <Card
          cls="tasks"
          title="Tasks"
          actions={
            <>
              <select
                aria-label="Filter tasks"
                value={filter}
                onChange={(ev) => set(ev.target.value)}
              >
                {["Incomplete", "Completed", "All tasks"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <Icon title="Add task" icon={Plus} onClick={() => task()} />
            </>
          }
        >
          {tasks.map((t) => (
            <div key={t.id} className={"task " + (t.done ? "done" : "")}>
              <button
                aria-label="Toggle completion"
                className="tick"
                onClick={() => run({ op: "task", id: t.id, done: !t.done })}
              >
                <Check size={13} />
              </button>
              <button className="taskTitle" onClick={() => task(t)}>
                {t.title}
              </button>
              {badge(
                t.priority,
                { High: "red", Medium: "orange", Low: "green" }[t.priority],
              )}
              <time className={t.date <= today ? "due" : ""}>
                {t.date === today
                  ? "Today"
                  : t.date === tomorrow
                    ? "Tomorrow"
                    : date(t.date)}
              </time>
              <Avatar name={t.owner} />
            </div>
          ))}
          {!tasks.length && <Empty>No tasks in this view</Empty>}
          <button className="add" onClick={() => task()}>
            <Plus size={17} />
            Add task
          </button>
        </Card>
        <Card
          cls="upcoming"
          title="Upcoming schedule"
          actions={
            <button className="link" onClick={() => go("Draw & schedule")}>
              View all <ArrowRight size={15} />
            </button>
          }
        >
          {e.slots
            .filter((s) => s.time.slice(0, 10) >= today)
            .slice(0, 4)
            .map((s) => (
              <button
                className="up"
                key={s.id}
                onClick={() =>
                  show(
                    s.round,
                    <>
                      <p>
                        {when(s)} · {e.zone}
                      </p>
                      <MatchList
                        matches={e.matches.filter((m) => m.slot === s.id)}
                      />
                      <Btn onClick={() => go("Draw & schedule")}>
                        Open schedule
                      </Btn>
                    </>,
                    true,
                  )
                }
              >
                <div className="datebox">
                  {date(s.time, { month: "short" })}
                  <b>{day(s.time).getDate()}</b>
                </div>
                <div>
                  <b>{s.round}</b>
                  <small>
                    <Clock size={13} />
                    {time(s)} – {end(s)}
                  </small>
                </div>
                <ChevronRight size={16} />
              </button>
            ))}
          {!e.slots.some((s) => s.time.slice(0, 10) >= today) && (
            <Empty>No upcoming slots</Empty>
          )}
        </Card>
      </div>
    </>
  );
}
function Availability({ value = [] }) {
  return (
    // Enter on a tick box would send the form, so let it tick the box instead.
    <fieldset
      onKeyDown={(ev) => {
        if (ev.key !== "Enter" || ev.target.type !== "checkbox") return;
        ev.preventDefault();
        ev.target.click();
      }}
    >
      <legend>Availability · {e.zone}</legend>
      <ProblemWith name={"s" + e.slots[0]?.id} />
      {e.slots.map((s) => (
        <label key={s.id} className="check">
          <input
            type="checkbox"
            name={"s" + s.id}
            defaultChecked={value.includes(s.id)}
          />
          {s.round} · {when(s)}
        </label>
      ))}
      {!e.slots.length && <p>No slots created yet.</p>}
    </fieldset>
  );
}
const selected = (d) => e.slots.filter((s) => d["s" + s.id]).map((s) => s.id);
function Challenge({ sitekey }) {
  const element = React.useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let id;
    function render() {
      if (element.current)
        id = window.turnstile.render(element.current, {
          sitekey,
          action: "registration",
          "error-callback": () => setFailed(true),
        });
    }
    const script = document.createElement("script");
    if (window.turnstile) render();
    else {
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = render;
      script.onerror = () => setFailed(true);
      document.head.appendChild(script);
    }
    return () => {
      if (id) window.turnstile?.remove(id);
      script.remove();
    };
  }, [sitekey]);
  return (
    <>
      <div ref={element} />
      {failed && (
        <p role="alert">Verification unavailable. Reload to try again.</p>
      )}
    </>
  );
}

// The server matches people by email or student ID and replaces what it finds.
// Stop here if that would overwrite someone else or leave a second entry.
async function checkIdentity(p, d, judges) {
  const same = (a, b) =>
    !!a?.trim() && a.trim().toLowerCase() === (b || "").trim().toLowerCase();
  const refuse = (field, text) => {
    throw Object.assign(new Error(text), { field });
  };
  if (!d.name.trim()) refuse("name", "Enter a name.");
  // Only organisers can see addresses. The server checks the public form.
  if (!admin()) return;
  // Someone may have registered since this page loaded, so ask again.
  const now = await request();
  const others = (judges ? now.judges : now.people).filter(
    (x) => x.id !== p.id,
  );
  const email = others.find((x) => same(d.email, x.email));
  if (email)
    refuse(
      "email",
      `${email.name} already uses this email address. Edit that entry instead, or enter a different address.`,
    );
  const student = !judges && others.find((x) => same(d.student, x.student));
  if (student)
    refuse(
      "student",
      `${student.name} already has this student ID. Edit that entry instead, or enter a different ID.`,
    );
  if (!p.id || same(d.email, p.email)) return;
  if (judges)
    refuse(
      "email",
      `A judge’s email address cannot be changed yet. Keep ${p.email} to save your other changes.`,
    );
  if (now.matches.some((m) => m.teams.includes(p.team)))
    refuse(
      "email",
      `${p.name} already has a match, so this address cannot be changed. Keep ${p.email} to save your other changes.`,
    );
  if (p.student?.trim() && !same(d.student, p.student))
    refuse(
      "email",
      "Change the student ID and the email address one at a time. Save one, then the other.",
    );
  if (!p.student?.trim())
    refuse(
      "email",
      `To change this address, first save a student ID for ${p.name} with the old address, ${p.email}. Then change the address.`,
    );
}
function Registration({ p = {}, judges = false }) {
  const [mode, set] = useState(p.mode || (e.size === 1 ? "Solo" : "Pair me")),
    [done, finish] = useState(null),
    asked = useRef(false);
  const open = e.role === "Registration";
  if (done && open) return <Registered {...done} />;
  return (
    <Form
      submit={p.id ? "Save changes" : judges ? "Add judge" : "Register"}
      cancel={!open}
      // Warn before a reload loses the form. These details can be sensitive,
      // so they are not kept in the browser.
      onInput={() => (unsaved ||= open)}
      onSave={async (d) => {
        await checkIdentity(p, d, judges);
        const slots = selected(d);
        if (open && e.slots.length && !slots.length && !asked.current) {
          asked.current = true;
          throw Object.assign(
            new Error(
              "You have not ticked any times, so you cannot be given a match. Tick the times you can play, or choose Register again to add them later.",
            ),
            { field: "s" + e.slots[0].id },
          );
        }
        const saved = await run(
          { op: judges ? "judge" : "register", ...d, mode, slots },
          open && "Registration received",
        );
        if (!saved) return;
        if (open) unsaved = false;
        finish({ ...d, mode, slots });
      }}
    >
      <div className="two">
        {[
          ["name", "Full name"],
          ["email", "Email address", "email"],
          ["uni", "University or firm"],
          ["college", "College"],
          ...(judges
            ? []
            : [
                ["student", "Student ID"],
                ["year", "Year of study"],
              ]),
        ].map(([k, l, t]) => (
          <Field
            key={k}
            label={l}
            name={k}
            type={t}
            value={p[k]}
            required={["name", "email"].includes(k) || (k === "uni" && !judges)}
          />
        ))}
        <Field
          label="Experience"
          name="experience"
          options={["Novice", "Intermediate", "Experienced"]}
          value={p.experience}
        />
        {judges ? (
          <Field
            name="type"
            label="Judge pool"
            options={["Student", "Practitioner", "Sponsor", "External"]}
            value={p.type}
          />
        ) : (
          <Field
            name="mode"
            label="Participation"
            options={e.size > 1 ? ["Pair me", "Team", "Solo"] : ["Solo"]}
            value={mode}
            onChange={(ev) => set(ev.target.value)}
          />
        )}
      </div>
      {judges ? (
        <>
          <Field
            label="Former teammates’ emails, separated by spaces"
            name="conflicts"
            required={false}
            value={p.conflicts}
          />
          <Field
            name="reserved"
            label="Reserve for knockouts"
            type="checkbox"
            value={p.reserved}
          />
        </>
      ) : (
        mode === "Team" && (
          <Field
            name="partner"
            type="email"
            label="Partner email · both partners must name each other"
            value={p.partner}
          />
        )
      )}
      <Availability value={p.slots} />
      {!judges && (
        <>
          <div className="two">
            <Field
              name="dietary"
              label="Dietary requirements"
              required={false}
              value={p.dietary}
            />
            <Field
              name="accessibility"
              label="Accessibility needs"
              required={false}
              value={p.accessibility}
            />
          </div>
          <Field
            name="consent"
            type="checkbox"
            label="Photo consent"
            value={p.consent}
          />
        </>
      )}
      {e.role === "Helper" && (
        <p>
          Check with an organiser that this person has not registered already. A
          second entry with the same email address or student ID replaces the
          first.
        </p>
      )}
      {e.challenge && <Challenge sitekey={e.challenge} />}
      <small>
        {e.org} uses these details to administer the competition and share match
        information with participants and judges. Optional fields can be left
        blank. Event data is deleted approximately {e.retention} months after
        the event. Contact the organiser for access, corrections or deletion.
      </small>
    </Form>
  );
}
function Registered({ name, email, mode, partner, slots }) {
  const title = useRef();
  useEffect(() => title.current.focus(), []);
  return (
    <section className="registered">
      <h2 ref={title} tabIndex={-1}>
        You are registered, {name.trim().split(" ")[0]}
      </h2>
      <h3>What happens next</h3>
      <ol>
        {mode === "Team" && (
          <li>
            If {partner} has not registered yet, ask them to. They need to enter{" "}
            {email} as their partner’s email address.
          </li>
        )}
        <li>
          {e.org} will send your personal link to {email}. The link shows your
          matches, briefs and results.
        </li>
        <li>
          {slots.length
            ? "Use that link if the times you can play change."
            : e.slots.length
              ? "Use that link to add the times you can play. You cannot be given a match until you do."
              : "The match times are not set yet. Use that link later to say when you can play."}
        </li>
      </ol>
      {!!slots.length && (
        <>
          <h3>Times you can play · {e.zone}</h3>
          <ul>
            {slots.map((id) => (
              <li key={id}>
                {slot(id).round} · {when(slot(id))}
              </li>
            ))}
          </ul>
        </>
      )}
      <p>If the link does not arrive, contact {e.org}.</p>
    </section>
  );
}
function person(p, judges = false) {
  show(
    (p ? "Edit " : "Add ") + (judges ? "judge" : "competitor"),
    <Registration p={p || {}} judges={judges} />,
    true,
  );
}
function Import() {
  const [rows, set] = useState([]);
  const labels = [
    "name",
    "email",
    "uni",
    "college",
    "student",
    "year",
    "experience",
    "partner",
    "mode",
    "slots",
    "dietary",
    "accessibility",
  ];
  return (
    <>
      <input
        type="file"
        accept=".csv"
        onChange={(ev) =>
          ev.target.files[0] &&
          Papa.parse(ev.target.files[0], {
            header: true,
            skipEmptyLines: true,
            complete: (r) => set(r.data),
          })
        }
      />
      {!!rows.length && (
        <Form
          submit={"Import " + rows.length + " entries"}
          onSave={(d) =>
            run({
              op: "import",
              rows: rows.map((r) => {
                let p = Object.fromEntries(
                  labels.filter((k) => d[k]).map((k) => [k, r[d[k]]]),
                );
                p.slots = e.slots
                  .filter((s) =>
                    p.slots
                      ?.split(";")
                      .map((x) => x.trim())
                      .some((x) =>
                        [s.id, s.time, slotNames()[s.id]].includes(x),
                      ),
                  )
                  .map((s) => s.id);
                p.mode = p.mode || "Pair me";
                return p;
              }),
            })
          }
        >
          <p>
            Map your columns. Separate available slot times with semicolons
            (YYYY-MM-DDTHH:mm). Existing email or ID matches will be updated.
          </p>
          <div className="two">
            {labels.map((k) => (
              <Field
                key={k}
                name={k}
                label={k}
                options={["", ...Object.keys(rows[0])]}
                value={Object.keys(rows[0]).find((x) => x.toLowerCase() === k)}
                required={["name", "email", "uni"].includes(k)}
              />
            ))}
          </div>
        </Form>
      )}
    </>
  );
}
function People({ judges = false }) {
  const [q, set] = useState("");
  const rows = (judges ? e.judges : e.people).filter((p) =>
    (p.name + " " + p.uni + " " + p.email)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <Page
      title={judges ? "Judges" : "Registration"}
      actions={
        <>
          {admin() && (
            <>
              {!judges && (
                <>
                  <Btn icon={Link} onClick={() => copyLink(e.public)}>
                    Registration link
                  </Btn>
                  <Btn
                    icon={Upload}
                    onClick={() => show("Import CSV", <Import />)}
                  >
                    Import
                  </Btn>
                </>
              )}
              <Btn
                icon={Download}
                onClick={() =>
                  csv(
                    rows.map(({ token, id, team, slots, ...r }) => ({
                      ...r,
                      slots: slots.map((k) => slot(k)?.time).join(";"),
                    })),
                  )
                }
              >
                CSV
              </Btn>
            </>
          )}
          <Btn primary icon={Plus} onClick={() => person(null, judges)}>
            Add {judges ? "judge" : "competitor"}
          </Btn>
        </>
      }
    >
      <div className="toolbar">
        <input
          type="search"
          aria-label="Search by name, institution or email"
          placeholder="Search by name, institution or email"
          value={q}
          onChange={(ev) => set(ev.target.value)}
        />
        <small role="status">
          {q
            ? rows.length + " of " + (judges ? e.judges : e.people).length
            : rows.length}{" "}
          {judges ? "judges" : "competitors"}
        </small>
      </div>
      {table(
        [
          "Name",
          "Institution",
          judges ? "Pool" : "Participation",
          "Availability",
          "Actions",
        ],
        rows.map((p) => [
          <div className="identity">
            <Avatar name={p.name} />
            <div>
              <b>{p.name}</b>
              <small>{p.email}</small>
            </div>
          </div>,
          p.uni || "—",
          badge(p.type || p.mode),
          <button
            className="link"
            onClick={() =>
              show(
                "Availability",
                <Form
                  onSave={(d) =>
                    run({ op: "availability", id: p.id, slots: selected(d) })
                  }
                >
                  <Availability value={p.slots} />
                </Form>,
              )
            }
            disabled={!admin()}
          >
            {p.slots.length} of {e.slots.length} slots
          </button>,
          admin() && (
            <div className="actions">
              <Icon
                icon={SquarePen}
                title="Edit"
                onClick={() => person(p, judges)}
              />
              <Icon
                icon={Link}
                title="Copy private access link"
                onClick={() => copyLink(p.token)}
              />
              <Icon
                icon={Trash2}
                title="Withdraw"
                onClick={() => withdraw(p)}
              />
            </div>
          ),
        ]),
        { 1: "plain", 2: "plain", 3: "plain" },
        q ? (
          <>
            <p>
              No {judges ? "judge" : "competitor"} matches “{q}”.
            </p>
            <Btn onClick={() => set("")}>Clear search</Btn>
          </>
        ) : judges ? (
          "No judges yet. Add the first one above."
        ) : (
          "No competitors yet. Share the registration link or add someone above."
        ),
      )}
    </Page>
  );
}
// A named component keeps its search text when the app shows a message.
function JudgePeople() {
  return <People judges />;
}
function withdraw(p) {
  if (admin())
    return confirmAction(
      "Withdraw " + p.name + "?",
      "Their private link stops working and their details are removed. Pairings are updated, eligible cover is allocated where possible, and notices are drafted for you to review. This cannot be undone.",
      { op: "withdraw", id: p.id },
      "Withdraw " + p.name,
    );
  confirmAction(
    "Withdraw from " + e.name + "?",
    "You will leave your team and any matches, and this private link will stop working straight away. You cannot undo this yourself. To take part again, contact " +
      e.org +
      ".",
    { op: "withdraw", id: p.id },
    "Withdraw",
    "You have withdrawn from " +
      e.name +
      ". This private link no longer works. To take part again, contact " +
      e.org +
      ".",
  );
}
function Teams() {
  const list = Object.entries(groups());
  return (
    <Page
      title="Teams"
      actions={
        admin() && (
          <Btn
            primary
            icon={Users}
            onClick={() =>
              openForm(
                "Pair available solos",
                "pair",
                [["avoid", "Avoid same-college pairs", "checkbox"]],
                { avoid: true },
                {},
                "Pair teams",
              )
            }
          >
            Auto-pair solos
          </Btn>
        )
      }
    >
      {table(
        ["Team", "University", "Common slots", "Status", ""],
        list.map(([id, g]) => {
          const shared = g[0].slots.filter((k) =>
            g.every((p) => p.slots.includes(k)),
          );
          return [
            team(id),
            g[0].uni,
            shared.length,
            !shared.length
              ? badge("No shared slot", "red")
              : g.length > 1
                ? badge("Confirmed", "green")
                : badge(
                    {
                      Team: "Partner pending",
                      "Pair me": "Unpaired",
                      Solo: "Solo",
                    }[g[0].mode],
                    "orange",
                  ),
            admin() && (
              <Btn
                onClick={() =>
                  show(
                    "Edit team",
                    <Form onSave={(d) => run({ op: "override", ...d })}>
                      <Field
                        label="Move competitor"
                        name="id"
                        options={Object.fromEntries(
                          g.map((p) => [p.id, p.name]),
                        )}
                      />
                      <Field
                        label="Destination"
                        name="team"
                        options={{
                          "": "Separate team",
                          ...Object.fromEntries(
                            list
                              .filter(([k, v]) => k !== id && v.length < e.size)
                              .map(([k]) => [k, team(k)]),
                          ),
                        }}
                        required={false}
                      />
                      <Field
                        name="mode"
                        label="If separate"
                        options={["Solo", "Pair me"]}
                      />
                    </Form>,
                  )
                }
              >
                Edit
              </Btn>
            ),
          ];
        }),
        { 1: "plain", 3: "plain" },
        "No teams yet. Teams appear here as competitors register.",
      )}
    </Page>
  );
}
function newSlot(existing) {
  const edit = existing?.id;
  openForm(
    edit ? "Edit round slot" : "New round slot",
    "slot",
    [
      ["round", "Round name"],
      ["time", "Start · " + e.zone, "datetime-local"],
      ["minutes", "Duration (minutes)", "number"],
      ["knockout", "Seed from cumulative rankings", "checkbox"],
    ],
    edit ? existing : { time: e.start + "T09:00", minutes: 90 },
    edit ? { id: edit } : {},
    edit ? "Update slot" : "Add slot",
  );
}
function Join({ m, primary = true }) {
  if (
    e.role === "Helper" ||
    (["Done", "Scored"].includes(m.status) && !m.meetingActive)
  )
    return null;
  return (
    <a
      className={"btn" + (primary ? " primary" : "")}
      onClick={() => (sessionStorage.joined = m.id)}
      href={
        "/?meeting=" +
        m.id +
        (admin() ? "&page=" + slug(currentPage()) : "") +
        location.hash
      }
    >
      <Video size={16} />
      Join meeting
    </a>
  );
}
function Room({ room }) {
  return room && !/^https?:/.test(room) ? room : "Negotiate! video";
}
function MatchList({ matches, direct = false }) {
  return (
    <>
      {matches.map((m) => (
        <div key={m.id} className={direct ? "direct-match" : ""}>
          <button
            className="match"
            draggable={admin() && !Object.keys(m.sheets || {}).length}
            onDragStart={async (ev) => {
              ev.dataTransfer.setData("text/plain", m.id);
              window.moving = m.id;
              const pools = await request({ op: "options", id: m.id });
              if (window.moving === m.id)
                document
                  .querySelectorAll("[data-slot]")
                  .forEach((x) =>
                    x.classList.add(
                      pools[x.dataset.slot] ? "valid" : "invalid",
                    ),
                  );
            }}
            onDragEnd={() => {
              window.moving = null;
              document
                .querySelectorAll("[data-slot]")
                .forEach((x) => x.classList.remove("valid", "invalid"));
            }}
            onClick={() => matchInfo(m)}
          >
            <b>{m.teams.map(team).join(" vs ")}</b>
            {badge(
              m.status,
              m.status === "Scored"
                ? "green"
                : m.status === "Done"
                  ? "orange"
                  : "purple",
            )}
            <small>
              {m.judges
                .map((j) => judge(j) + (by(e.judges, j)?.checked ? " ✓" : ""))
                .join(", ")}{" "}
              · <Room room={m.room} />
            </small>
          </button>
          {direct && <Join m={m} />}
        </div>
      ))}
      {!matches.length && <Empty>No matches scheduled</Empty>}
    </>
  );
}
// The server lists only times with enough free judges. Keep the current time in
// the form even when it is not one of them, because that is what needs fixing.
async function editMatch(m, to = m.slot) {
  const free = await request({ op: "options", id: m.id });
  const pools = Object.fromEntries(
    e.slots
      .filter((s) => free[s.id] || s.id === m.slot)
      .map((s) => [s.id, free[s.id] || []]),
  );
  show("Edit match", <Move m={m} to={to} pools={pools} />);
}
// Moving a match must not replace its judges unless the organiser agrees.
async function moveMatch(id, to) {
  const m = by(e.matches, id);
  if (!m || m.slot === to) return;
  const pools = await request({ op: "options", id });
  if (!m.judges.every((j) => pools[to]?.includes(j))) return editMatch(m, to);
  run(
    { op: "move", id, slot: to, judges: m.judges },
    "Match moved." +
      (m.room ? " Open it to choose a room for the new time." : ""),
  );
}
function Move({ m, to, pools }) {
  const [sid, set] = useState(to),
    [chosen, choose] = useState(m.judges);
  const judges = chosen.filter((j) => pools[sid].includes(j));
  return (
    <Form
      onSave={(d) => {
        if (pools[sid].length < e.panel)
          throw new Error("Choose a time when enough judges are free.");
        // With none chosen the server would pick judges without saying so.
        if (judges.length !== e.panel)
          throw Object.assign(
            new Error(
              `Choose ${e.panel === 1 ? "one judge" : e.panel + " judges"}. You have chosen ${judges.length || "none"}.`,
            ),
            { field: pools[sid].length ? "j" + pools[sid][0] : undefined },
          );
        return run(
          { op: "move", id: m.id, room: d.room, slot: sid, judges },
          "Match saved. Notices for the people affected are in Communications, ready to check.",
        );
      }}
      submit="Save & draft notices"
    >
      <Field
        label="Available slots"
        name="slot"
        value={sid}
        options={Object.fromEntries(
          Object.keys(pools).map((k) => [k, when(slot(k))]),
        )}
        onChange={(ev) => set(ev.target.value)}
      />
      <fieldset key={sid}>
        <legend>
          {e.panel === 1 ? "Judge" : "Judges"} · {judges.length} of {e.panel}{" "}
          chosen
        </legend>
        <ProblemWith name={"j" + pools[sid][0]} />
        {pools[sid].length < e.panel ? (
          <p>
            Not enough judges are free at this time.{" "}
            {Object.keys(pools).length > 1
              ? "Choose another time above, or change a judge’s availability in Judges."
              : "No other time in this round has enough either. Change a judge’s availability in Judges, or add a judge there."}
          </p>
        ) : (
          m.judges
            .filter((j) => !pools[sid].includes(j))
            .map((j) => <p key={j}>{judge(j)} is not free at this time.</p>)
        )}
        {pools[sid].map((j) => (
          <label className="check" key={j}>
            <input
              type="checkbox"
              name={"j" + j}
              checked={chosen.includes(j)}
              onChange={(ev) =>
                choose(
                  ev.target.checked
                    ? [...judges, j]
                    : judges.filter((x) => x !== j),
                )
              }
            />
            {judge(j)}
          </label>
        ))}
      </fieldset>
      <datalist id="rooms">
        {e.rooms.map((r) => (
          <option key={r.id} value={r.name + " · " + r.venue} />
        ))}
      </datalist>
      <Field
        list="rooms"
        label="Physical room"
        key={"r" + sid}
        name="room"
        value={sid === m.slot ? m.room : ""}
        required={false}
      />
    </Form>
  );
}
function matchInfo(m) {
  show(
    slot(m.slot).round,
    <>
      <h3>{m.teams.map(team).join(" vs ")}</h3>
      <p>
        {when(slot(m.slot))} · <Room room={m.room} />
      </p>
      <p>Judges · {m.judges.map(judge).join(", ")}</p>
      <p>
        Briefs ·{" "}
        {e.briefs
          ?.filter(
            (b) =>
              b.round === slot(m.slot).round && (!b.slot || b.slot === m.slot),
          )
          .map((b) => b.name)
          .join(", ") || "None released"}
      </p>
      <div className="actions">
        <Join m={m} />
        {admin() && !Object.keys(m.sheets).length && (
          <Btn onClick={() => editMatch(m).catch((err) => toast(err.message))}>
            Edit match
          </Btn>
        )}
      </div>
      <h4 id="match-status">Status · {m.status}</h4>
      {Object.keys(m.sheets || {}).length ? (
        <p>Scoring has started, so the status can no longer be changed here.</p>
      ) : (
        <div className="actions" role="group" aria-labelledby="match-status">
          {["Scheduled", "Live", "Done"]
            .filter((s) => s !== m.status)
            .map((s) => (
              <Btn
                key={s}
                onClick={() => run({ op: "status", id: m.id, status: s })}
              >
                Mark {s.toLowerCase()}
              </Btn>
            ))}
        </div>
      )}
      <h4 id="match-more">Tell people</h4>
      <div className="actions" role="group" aria-labelledby="match-more">
        {admin() && (
          <Btn onClick={() => run({ op: "notice", id: m.id })}>
            Draft notice
          </Btn>
        )}
        <Btn onClick={() => incident(m)}>Log incident</Btn>
        <Btn onClick={() => download("/api/calendar/" + m.id, "match.ics")}>
          Calendar file
        </Btn>
      </div>
      {m.incidents.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
    </>,
  );
}
function incident(m) {
  openForm(
    "Log incident",
    "incident",
    [["text", "What happened?", "textarea"]],
    {},
    { id: m.id },
  );
}
function loadCSV(kind) {
  show(
    "Import " + kind,
    <Form
      submit="Import CSV"
      onSave={(d) =>
        Papa.parse(d.file, {
          header: true,
          skipEmptyLines: true,
          complete: (r) =>
            r.errors.length
              ? toast(r.errors[0].message)
              : run({ op: "csv", kind, rows: r.data }),
        })
      }
    >
      <p>
        {kind === "draw"
          ? "Use the exported draw format. Supply existing team_ids and judge_ids separated by semicolons and a slot_id. Clear the destination round before importing."
          : "Use the exported scores format, one row per team and judge. Include all sides of each sheet. Already submitted sheets are protected."}
      </p>
      <Field name="file" label="CSV file" type="file" accept=".csv" />
    </Form>,
  );
}
function Draw() {
  const [filter, set] = useState("");
  return (
    <Page
      title="Draw & schedule"
      actions={
        admin() && (
          <>
            <Btn icon={Upload} onClick={() => loadCSV("draw")}>
              Import
            </Btn>
            <Btn
              icon={Download}
              onClick={() =>
                csv(
                  e.matches.map((m) => ({
                    match_id: m.id,
                    team_ids: m.teams.join(";"),
                    judge_ids: m.judges.join(";"),
                    slot_id: m.slot,
                    round: slot(m.slot).round,
                    time: slot(m.slot).time,
                    teams: m.teams.map(team).join(" vs "),
                    room: m.room,
                    judges: m.judges.map(judge).join(", "),
                    status: m.status,
                  })),
                )
              }
            >
              CSV
            </Btn>
            <Btn
              onClick={() =>
                show(
                  "Rooms",
                  <>
                    {table(
                      ["Room", "Venue", "Capacity"],
                      e.rooms.map((r) => [r.name, r.venue, r.capacity]),
                      { 1: "plain" },
                      "No physical rooms yet. Add the first one below.",
                    )}
                    <Form
                      submit="Add room"
                      onSave={(d) => run({ op: "room", ...d })}
                    >
                      <Field label="Room" name="name" />
                      <Field label="Venue" name="venue" />
                      <Field
                        label="Capacity"
                        name="capacity"
                        type="number"
                        min="1"
                      />
                    </Form>
                  </>,
                )
              }
            >
              Rooms
            </Btn>
            <Btn icon={Plus} onClick={newSlot}>
              Add slot
            </Btn>
            <Btn
              primary
              onClick={() =>
                rounds().length
                  ? openForm(
                      "Generate draw",
                      "generate",
                      [
                        ["round", "Round", rounds()],
                        ["odd", "Odd teams", ["Bye", "Swing", "Three-way"]],
                        [
                          "limit",
                          "Knockout seeds",
                          ["2", "4", "8", "16", "32", "64"],
                        ],
                      ],
                      { round: filter || rounds()[0], limit: "8" },
                      {},
                      "Generate draw",
                    )
                  : newSlot()
              }
            >
              Generate draw
            </Btn>
          </>
        )
      }
    >
      <div className="toolbar">
        <select
          aria-label="Round"
          value={filter}
          onChange={(ev) => set(ev.target.value)}
        >
          <option value="">All rounds</option>
          {rounds().map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <small>
          {e.zone} · Select a match to change it
          <span className="mouse">, or drag it to another time</span>
        </small>
        {admin() && filter && (
          <Btn
            onClick={() =>
              confirmAction(
                "Clear draw?",
                "Every match in this round and its email drafts will be removed. If any score has been submitted, nothing is cleared.",
                { op: "clear", round: filter },
                "Clear " + filter,
              )
            }
          >
            Clear round
          </Btn>
        )}
      </div>
      <div className="board">
        {e.slots
          .filter((s) => !filter || filter === s.round)
          .map((s) => {
            const ms = e.matches.filter((m) => m.slot === s.id),
              n = e.judges.filter((j) => j.slots.includes(s.id)).length;
            return (
              <section
                key={s.id}
                data-slot={s.id}
                onDragOver={(ev) => {
                  if (ev.currentTarget.classList.contains("valid"))
                    ev.preventDefault();
                }}
                onDrop={(ev) => {
                  ev.preventDefault();
                  moveMatch(ev.dataTransfer.getData("text/plain"), s.id).catch(
                    (err) => toast(err.message),
                  );
                }}
              >
                <div className="section">
                  <h3>{s.round}</h3>
                  {admin() && !ms.length && (
                    <Icon
                      icon={SquarePen}
                      title="Edit slot"
                      onClick={() => newSlot(s)}
                    />
                  )}
                  {admin() && !ms.length && (
                    <Icon
                      icon={Trash2}
                      title="Remove slot"
                      onClick={() =>
                        confirmAction(
                          "Remove slot?",
                          when(s) +
                            ". Anyone who chose this time loses it from their availability.",
                          { op: "deleteSlot", id: s.id },
                          "Remove slot",
                        )
                      }
                    />
                  )}
                </div>
                <p>{when(s)}</p>
                {badge(
                  ms.length + " matches · " + n + " judges",
                  n <= ms.length * (e.panel || 1) ? "red" : "green",
                )}
                <MatchList matches={ms} />
              </section>
            );
          })}
      </div>
      {!e.slots.length && <Empty>Add a round slot to start scheduling.</Empty>}
    </Page>
  );
}
function Board() {
  const [kind, set] = useState("Tasks");
  const tasks = kind === "Tasks",
    list = tasks ? e.tasks : e.people;
  const stages = tasks
    ? ["To do", "In progress", "Done"]
    : ["New", "Review", "Confirmed"];
  const stage = (t) =>
    tasks
      ? t.done
        ? "Done"
        : t.stage === "In progress"
          ? t.stage
          : "To do"
      : t.stage || "New";
  const move = (id, value) =>
    run({
      op: tasks ? "task" : "registrationStage",
      id,
      stage: value,
      done: value === "Done",
    });
  return (
    <Page
      title="Board"
      actions={
        <>
          <select
            aria-label="Board type"
            value={kind}
            onChange={(ev) => set(ev.target.value)}
          >
            <option>Tasks</option>
            <option>Registrations</option>
          </select>
          <Btn icon={Plus} primary onClick={() => (tasks ? task() : person())}>
            Add
          </Btn>
        </>
      }
    >
      <div className="lanes">
        {stages.map((s, i) => {
          const rows = list.filter((x) => stage(x) === s);
          return (
            <section
              key={s}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault();
                const id = ev.dataTransfer.getData("text/plain");
                if (by(list, id)) move(id, s);
              }}
            >
              <h3>
                <i
                  style={{ background: ["#9695a7", "#7382ed", "#30b595"][i] }}
                />
                {s}
                <small>{rows.length}</small>
              </h3>
              {rows.map((t) => (
                <article
                  key={t.id}
                  draggable
                  onDragStart={(ev) =>
                    ev.dataTransfer.setData("text/plain", t.id)
                  }
                >
                  <button onClick={() => (tasks ? task(t) : person(t))}>
                    {t.title || t.name}
                  </button>
                  <small>
                    {tasks
                      ? date(t.date) + " · " + t.priority
                      : t.uni + " · " + t.mode}
                  </small>
                  <div className="section">
                    <Avatar name={t.owner || t.name} />
                    <select
                      aria-label="Move card"
                      value={s}
                      onChange={(ev) => move(t.id, ev.target.value)}
                    >
                      {stages.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </Page>
  );
}

function CalendarView() {
  const [month, set] = useState(day(e.start));
  const year = month.getFullYear(),
    m = month.getMonth(),
    first = new Date(year, m, 1);
  const items = [
    ...e.tasks.map((x) => [x.date, x.title, () => task(x), "todo"]),
    ...e.slots.map((s) => [
      s.time,
      time(s) + " " + s.round,
      () =>
        show(
          s.round,
          <>
            <p>{when(s)}</p>
            <MatchList
              direct
              matches={e.matches.filter((x) => x.slot === s.id)}
            />
          </>,
          true,
        ),
      "round",
    ]),
    ...e.briefs.map((b) => [
      b.release,
      "Release · " + b.name,
      () => go("Briefs"),
      "deadline",
    ]),
    [e.cutoff, "Registration closes", () => go("Settings"), "deadline"],
    [e.deadline, "Partner deadline", () => go("Settings"), "deadline"],
  ];
  return (
    <Page
      title="Calendar"
      actions={
        <>
          <Btn onClick={() => set(new Date())}>Today</Btn>
          <Btn onClick={() => set(day(e.start))}>Event</Btn>
          <Icon
            icon={ChevronLeft}
            title="Previous month"
            onClick={() => set(new Date(year, m - 1, 1))}
          />
          <b>
            {month.toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </b>
          <Icon
            icon={ChevronRight}
            title="Next month"
            onClick={() => set(new Date(year, m + 1, 1))}
          />
        </>
      }
    >
      <Scroll label="Month calendar">
        <div className="month">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((k) => (
            <b key={k}>{k}</b>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const d = new Date(year, m, i + 1 - ((first.getDay() + 6) % 7)),
              key = d.toLocaleDateString("sv-SE");
            return (
              <div key={i} className={d.getMonth() !== m ? "dim" : ""}>
                {d.getDate()}
                {items
                  .filter(([t]) => t?.startsWith(key))
                  .map(([t, title, action, style], ix) => (
                    <button key={ix} className={style} onClick={action}>
                      {title}
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </Scroll>
    </Page>
  );
}

const roomCount = (n) => n + (n === 1 ? " connected room" : " connected rooms");
// The announcement being sent. It outlives the dialog and the page, so neither
// closing nor leaving them can send it twice.
let job = { done: [] };
function Announcement({ mine, reach, where, sent }) {
  const [error, fail] = useState(""),
    [, redraw] = useState(0),
    open = useRef(true);
  useEffect(() => {
    open.current = true;
    // Rooms come and go while this is open, so keep the count true.
    const timer = setInterval(
      () => (mine.finished ? close() : redraw((n) => n + 1)),
      1000,
    );
    return () => {
      open.current = false;
      clearInterval(timer);
    };
  }, []);
  const left = reach.current.filter((id) => !mine.done.includes(id));
  async function send() {
    if (mine.sending || mine.finished) return;
    if (!left.length && !mine.done.length)
      return fail("No rooms are connected now, so nothing was sent.");
    mine.sending = true;
    fail("");
    try {
      for (let i = 0; i < left.length; i += 40) {
        const ids = left.slice(i, i + 40);
        await request(
          { ids, action: "broadcast", text: mine.text },
          "/api/operations",
        );
        mine.done.push(...ids);
      }
      mine.finished = true;
      job = { done: [] };
      sent(mine.text);
      if (open.current) close();
      toast("Announcement sent to " + roomCount(mine.done.length));
    } catch (err) {
      const reason =
        err.message +
        (mine.done.length
          ? ` It reached ${roomCount(mine.done.length)}. Send again to reach the rest.`
          : " Nothing was sent.");
      if (open.current) fail(reason);
      else toast("Announcement: " + reason);
    } finally {
      mine.sending = false;
    }
  }
  return (
    <Form submit={mine.sending ? "Sending…" : "Send now"} onSave={send}>
      <blockquote>{mine.text}</blockquote>
      <small>
        {where} · {roomCount(left.length)}
        {mine.done.length ? " still to reach" : " at the moment"}. People who
        join later will not see it.
      </small>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </Form>
  );
}
function Live() {
  const [filter, set] = useState(""),
    [states, update] = useState({}),
    [text, write] = useState(""),
    [checked, check] = useState(false),
    [error, fail] = useState("");
  const matches = e.matches.filter((m) => !filter || m.slot === filter);
  async function control(action, ids = matches.map((m) => m.id)) {
    try {
      for (let i = 0; i < ids.length; i += 40) {
        const snapshot = await request(
          { ids: ids.slice(i, i + 40), action, text },
          "/api/operations",
        );
        update((x) => ({ ...x, ...snapshot }));
      }
      fail("");
      check(true);
    } catch (err) {
      fail(err.message);
    }
  }
  const occupied = (r) => !!r && (r.online || 0) + (r.waiting || 0) > 0;
  // One list of rooms in trouble, so nobody has to scan every row for a badge.
  // It keeps the order rooms arrived in, so buttons stay put as others join.
  const arrived = useRef([]);
  const reasons = Object.fromEntries(
    matches
      .map((m) => {
        const r = states[m.id] || {};
        return [
          m.id,
          r.help?.length
            ? r.help.join(", ") + " asked for help"
            : r.issues
              ? "Connection issue"
              : occupied(r) &&
                  !r.judges &&
                  !["Done", "Scored"].includes(m.status)
                ? "Waiting for a judge"
                : "",
        ];
      })
      .filter((row) => row[1]),
  );
  arrived.current = [
    ...arrived.current.filter((id) => reasons[id]),
    ...Object.keys(reasons).filter((id) => !arrived.current.includes(id)),
  ];
  const trouble = arrived.current.map((id) => by(e.matches, id));
  const roomName = (m) => m.room || "Room " + (e.matches.indexOf(m) + 1);
  const connected = matches.filter((m) => occupied(states[m.id]));
  // The dialog reads this when sending, because rooms can come and go meanwhile.
  const reach = useRef([]);
  reach.current = connected.map((m) => m.id);
  function announce() {
    // Different words are a new announcement, so every room should get them.
    if (job.sending && job.text !== text)
      return toast(
        "The last announcement is still being sent. Try again soon.",
      );
    if (job.text !== text) job = { text, done: [] };
    show(
      "Send this announcement?",
      <Announcement
        mine={job}
        reach={reach}
        where={filter ? slotNames()[filter] : "All slots"}
        sent={(done) => write((now) => (now === done ? "" : now))}
      />,
    );
  }
  useEffect(() => {
    if (!admin()) return;
    control("inspect");
    const t = setInterval(() => control("inspect"), 5000);
    return () => clearInterval(t);
  }, [filter, e]);
  function status(m, r) {
    if (r.help?.length) return badge("Help requested", "red");
    if (r.issues) return badge("Connection issue", "red");
    if (m.status === "Done" || m.status === "Scored")
      return badge(m.status, "green");
    if (!r.judges && (r.online || r.waiting || m.judges.length < e.panel))
      return badge("Waiting for judge", "orange");
    if (r.caucus) return badge("Private caucus");
    return r.online ? badge(r.stage, "green") : badge(m.status);
  }
  return (
    <Page
      title="Live control"
      actions={
        <>
          {admin() && (
            <Btn icon={Megaphone} onClick={() => noticeForm("Delay")}>
              Post delay notice
            </Btn>
          )}
          <Btn icon={RefreshCw} onClick={reload}>
            Refresh
          </Btn>
        </>
      }
    >
      <div className="toolbar">
        <select
          aria-label="Slot"
          value={filter}
          onChange={(ev) => set(ev.target.value)}
        >
          <option value="">All slots</option>
          {e.slots.map((s) => (
            <option key={s.id} value={s.id}>
              {slotNames()[s.id]}
            </option>
          ))}
        </select>
        <small>
          {matches.length} rooms · {e.zone}
        </small>
      </div>
      {!admin() ? (
        <MatchList matches={matches} />
      ) : (
        <>
          <form
            className="actions broadcast"
            onSubmit={(ev) => {
              ev.preventDefault();
              announce();
            }}
          >
            <input
              aria-label="Announcement"
              value={text}
              onChange={(ev) => write(ev.target.value)}
              placeholder="Announcement for connected rooms"
              maxLength="600"
            />
            <Btn
              primary
              type="submit"
              disabled={!text.trim() || !connected.length}
            >
              Broadcast
            </Btn>
            <small>
              {connected.length
                ? "Reaches " + roomCount(connected.length) + " in this view"
                : "No rooms are connected yet"}
            </small>
          </form>
          {error && <p role="alert">{error}</p>}
          <section className="trouble" aria-label="Rooms needing attention">
            <h2>
              {error
                ? "Room status is out of date"
                : trouble.length
                  ? trouble.length +
                    (trouble.length === 1 ? " room needs" : " rooms need") +
                    " attention"
                  : checked
                    ? "No rooms need attention"
                    : "Checking rooms…"}
            </h2>
            <span role="status" className="sr-only">
              {trouble
                .slice(0, 5)
                .map((m) => roomName(m) + ", " + reasons[m.id])
                .join(". ")}
              {trouble.length > 5 && `. And ${trouble.length - 5} more`}
            </span>
            {!!trouble.length && (
              <ul>
                {trouble.map((m) => (
                  <li key={m.id}>
                    <b>{roomName(m)}</b>
                    <small>{when(slot(m.slot))}</small>
                    {states[m.id].help?.length ? (
                      <span className="tag red">{reasons[m.id]}</span>
                    ) : (
                      <span>{reasons[m.id]}</span>
                    )}
                    <div className="actions">
                      <Join m={m} />
                      {states[m.id].help?.length > 0 && (
                        <Btn onClick={() => control("resolve", [m.id])}>
                          Mark resolved
                        </Btn>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {table(
            ["Room", "Teams", "Status", "Connected", "Time left", "Actions"],
            matches.map((m, i) => {
              const r = states[m.id] || {},
                seconds = Math.ceil((r.remaining || 0) / 1000);
              return [
                <button className="link" onClick={() => matchInfo(m)}>
                  {roomName(m)}
                </button>,
                <>
                  {m.teams.map(team).join(" vs ")}
                  <small>
                    {when(slot(m.slot))} · {m.judges.map(judge).join(", ")}
                  </small>
                </>,
                <>
                  {status(m, r)}
                  {r.help?.length > 0 && <small>{r.help.join(", ")}</small>}
                </>,
                <>
                  {r.online || 0} in room<small>{r.waiting || 0} waiting</small>
                </>,
                r.online ? (
                  <>
                    <span className="nowrap">
                      {Math.floor(seconds / 60)}m {Math.abs(seconds % 60)}s
                    </span>
                    <small>{r.running ? "Running" : "Paused"}</small>
                  </>
                ) : (
                  "—"
                ),
                <div className="actions">
                  <Join m={m} />
                  <Icon
                    icon={Plus}
                    disabled={!r.online}
                    title="Add one minute"
                    onClick={() => control("extend", [m.id])}
                  />
                  <Icon
                    icon={SquarePen}
                    title="Edit or replace judge"
                    onClick={() => matchInfo(m)}
                  />
                </div>,
              ];
            }),
            { 1: "wide", 2: "plain", 3: "plain" },
            filter
              ? "No matches at this time."
              : "No matches yet. Generate a draw in Draw & schedule to create their rooms.",
          )}
        </>
      )}
    </Page>
  );
}

function Insights() {
  const rows = e.history || [];
  return (
    <Page
      title="Reports"
      actions={
        <>
          <Btn
            icon={Download}
            onClick={() => download("/api/report", "sponsor-report.pdf")}
          >
            Sponsor report
          </Btn>
          <Btn
            icon={Download}
            disabled={!e.people.length}
            onClick={() => download("/api/certificates", "certificates.pdf")}
          >
            Certificates
          </Btn>
        </>
      }
    >
      <h2>Scoring review</h2>
      <p>
        Flags judge differences above 20% of the rubric total and zero scores
        for review.
      </p>
      {e.flags.length ? (
        e.flags.map((f, i) => (
          <button className="option" key={i} onClick={() => go("Scoring")}>
            {f}
          </button>
        ))
      ) : (
        <p>No scores flagged.</p>
      )}
      <h2>Judge coverage</h2>
      {e.warnings.length ? (
        e.warnings.map((w, i) => (
          <button className="option" key={i} onClick={() => go("Judges")}>
            {w.text}
          </button>
        ))
      ) : (
        <p>No shortages forecast.</p>
      )}
      {!!rows.length && (
        <>
          <h2>Competition history</h2>
          <p>
            Compare participation and average cumulative points across your
            competitions. Rubrics may vary.
          </p>
          {table(
            [
              "Competition",
              "Date",
              "Sign-ups",
              "Institutions",
              "Scored",
              "Mean points",
            ],
            rows.map((x) => [
              x.name,
              x.date,
              x.registrations,
              x.institutions,
              x.scored + " / " + x.matches,
              x.average ?? "—",
            ]),
            { 1: "plain" },
          )}
        </>
      )}
      {e.autoAdvance && (
        <Btn onClick={() => run({ op: "advance" })}>
          Retry knockout progression
        </Btn>
      )}
    </Page>
  );
}

function Billing() {
  async function open(op, plan) {
    try {
      const r = await request({ op, plan });
      location.assign(r.url);
    } catch (err) {
      toast(err.message);
    }
  }
  return (
    <Page title="Billing">
      <Card title={e.org} actions={badge(e.billing?.status || "Pilot")}>
        <div className="content">
          <p>
            Stripe hosts checkout, invoices and subscription management. Review
            the price and currency before confirming payment.
          </p>
          {e.plans?.length ? (
            <div className="actions">
              {e.plans.map((plan) => (
                <Btn key={plan} primary onClick={() => open("checkout", plan)}>
                  {plan === "society"
                    ? "Society subscription"
                    : "Single event licence"}
                </Btn>
              ))}
            </div>
          ) : (
            <p>
              {e.who
                ? "Only the workspace owner can manage billing."
                : "Checkout is disabled. Configure Stripe prices and credentials on the server."}
            </p>
          )}
          <div className="toolbar">
            {e.pendingCheckout && (
              <Btn onClick={() => run({ op: "refreshBilling" })}>
                Check payment
              </Btn>
            )}
            {e.billing?.invoice && (
              <a href={e.billing.invoice} target="_blank" rel="noreferrer">
                Invoice
              </a>
            )}
            {e.billing?.status && (
              <Btn onClick={() => open("portal")}>Manage billing</Btn>
            )}
          </div>
        </div>
      </Card>
    </Page>
  );
}

function brief() {
  if (!rounds().length) return newSlot();
  show(
    "Upload brief",
    <Form
      submit="Upload"
      onSave={async (d) => {
        if (d.file.size > 20 * 1024 * 1024)
          return toast("Maximum file size is 20 MB");
        const reader = new FileReader();
        reader.onload = () =>
          run({
            op: "upload",
            name: d.file.name,
            data: reader.result.split(",")[1],
            side: d.side,
            round: d.round.startsWith("slot:")
              ? slot(d.round.slice(5)).round
              : d.round.slice(6),
            slot: d.round.startsWith("slot:") ? d.round.slice(5) : null,
            release: d.release,
          });
        reader.readAsDataURL(d.file);
      }}
    >
      <Field
        name="round"
        label="Release for"
        options={Object.fromEntries([
          ...rounds().map((r) => ["round:" + r, r + " · All slots"]),
          ...e.slots.map((s) => ["slot:" + s.id, s.round + " · " + when(s)]),
        ])}
      />
      <Field
        name="side"
        label="Audience"
        options={["General", "A", "B", "C", "Judge only"]}
      />
      <Field
        name="release"
        label={"Release · " + e.zone + " (blank for immediate)"}
        type="datetime-local"
        required={false}
      />
      <Field name="file" label="File · up to 20 MB" type="file" />
    </Form>,
  );
}
function files(rows, none = "No briefs to download yet.") {
  return table(
    ["File", "Round", "Audience", "Release", ""],
    rows.map((b) => [
      b.name,
      b.round + (b.slot && slot(b.slot) ? " · " + when(slot(b.slot)) : ""),
      badge(b.side),
      b.release.replace("T", " "),
      <Icon
        icon={Download}
        title="Download"
        onClick={() => download(b.url, b.name)}
      />,
    ]),
    { 1: "wide" },
    none,
  );
}
function Briefs() {
  return (
    <Page
      title="Briefs"
      actions={
        <Btn primary icon={Upload} onClick={brief}>
          Upload brief
        </Btn>
      }
    >
      <p>
        Competitors can access general material and their assigned side only.
        Judges receive all released material for their rounds.
      </p>
      {files(
        e.briefs,
        "No briefs yet. Upload one, then choose who can see it and when.",
      )}
    </Page>
  );
}
function Rubric() {
  const [rows, update] = useState(e.rubric);
  const set = (ev, next) => {
    // Adding or removing a row is an edit, although it fires no input event.
    ev.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
    update(next);
  };
  return (
    <Form
      onSave={(d) =>
        run({
          op: "rubric",
          rows: rows.map((r, i) =>
            Object.fromEntries(
              ["name", "part", "max", "description"].map((k) => [k, d[k + i]]),
            ),
          ),
        })
      }
    >
      {rows.map((r, i) => (
        <fieldset key={r.key || r.name + i}>
          <div className="two">
            <Field name={"part" + i} label="Part" value={r.part} />
            <Field name={"name" + i} label="Criterion" value={r.name} />
            <Field
              name={"max" + i}
              label="Max points"
              type="number"
              value={r.max}
            />
            <Field
              name={"description" + i}
              label="Band descriptors"
              value={r.description}
              required={false}
            />
          </div>
          <Btn
            icon={Trash2}
            onClick={(ev) =>
              set(
                ev,
                rows.filter((x) => x !== r),
              )
            }
          >
            Remove
          </Btn>
        </fieldset>
      ))}
      <Btn
        icon={Plus}
        onClick={(ev) => set(ev, [...rows, { key: Date.now(), max: 10 }])}
      >
        Criterion
      </Btn>
    </Form>
  );
}
function ScoreSheet({ m, j }) {
  const old = m.sheets?.[j];
  const draft = scoreDraft(e, m.id, j, old);
  const [saved, setSaved] = useState(draft.read);
  const [discarded, setDiscarded] = useState(null);
  const submitted = Object.fromEntries(
    m.teams.flatMap((k) => [
      ...e.rubric.map((_, i) => [k + i, old?.scores[k].values[i]]),
      [k + "d", old?.scores[k].deduction || 0],
      [k + "f", old?.scores[k].feedback],
    ]),
  );
  const initial = { ...submitted, notes: old?.notes, ...saved };
  const add = (values) =>
    Object.fromEntries(
      m.teams.map((k) => [
        k,
        e.rubric.reduce((n, _, i) => n + Number(values[k + i] || 0), 0) -
          Number(values[k + "d"] || 0),
      ]),
    );
  const [totals, setTotals] = useState(() => add(initial));
  const max = e.rubric.reduce((n, r) => n + r.max, 0);
  const fill = (values) => {
    if (values) draft.write(values);
    else draft.clear();
    setSaved(values);
    setTotals(add({ ...submitted, ...values }));
  };
  return (
    <>
      <div className="notice">
        <span role="status">
          {saved
            ? "Your unsent scores have been restored."
            : discarded
              ? "Draft discarded."
              : "Unsent scores stay in this browser tab until you submit them."}
        </span>
        {(saved || discarded) && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setDiscarded(saved ? draft.read() : null);
              fill(saved ? null : discarded);
            }}
          >
            {saved ? "Discard draft" : "Undo"}
          </button>
        )}
      </div>
      <Form
        key={saved ? "draft" : "sheet"}
        submit="Submit scores"
        cancel="Finish later"
        draft
        onInput={(ev) => {
          setTotals(add(draft.save(ev.currentTarget)));
          setDiscarded(null);
        }}
        onSave={async (d) => {
          const done = await run({
            op: "score",
            id: m.id,
            judge: j,
            notes: d.notes,
            scores: Object.fromEntries(
              m.teams.map((k) => [
                k,
                {
                  values: e.rubric.map((_, i) => d[k + i]),
                  deduction: d[k + "d"],
                  feedback: d[k + "f"],
                },
              ]),
            ),
          });
          if (done) draft.clear();
        }}
      >
        {m.teams.map((k) => (
          <fieldset key={k}>
            <legend>{m.names?.[k] || team(k)}</legend>
            {e.rubric.map((r, i) => (
              <div key={i} className="score">
                <div>
                  <label htmlFor={k + i}>
                    {r.part} · {r.name}
                  </label>
                  <small id={k + i + "-help"}>{r.description}</small>
                </div>
                <input
                  id={k + i}
                  name={k + i}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={r.max}
                  step=".5"
                  required
                  aria-describedby={k + i + "-help " + k + i + "-max"}
                  defaultValue={initial[k + i]}
                />
                <span id={k + i + "-max"}>out of {r.max}</span>
              </div>
            ))}
            <Field
              name={k + "d"}
              type="number"
              label="Ethics deduction"
              min="0"
              value={initial[k + "d"]}
            />
            <p className="total">
              Total{" "}
              <b>
                {totals[k]} / {max}
              </b>
            </p>
            <Field
              name={k + "f"}
              type="textarea"
              label="Feedback"
              required={e.feedback}
              value={initial[k + "f"]}
            />
          </fieldset>
        ))}
        <Field
          name="notes"
          type="textarea"
          label="Private organiser notes"
          required={false}
          value={initial.notes}
        />
        {!admin() && (
          <small>
            Scores are final once submitted. Contact the organiser to correct
            them.
          </small>
        )}
      </Form>
    </>
  );
}
function sheet(m, j) {
  show("Score sheet · " + slot(m.slot).round, <ScoreSheet m={m} j={j} />, true);
}
function Scoring() {
  const [missing, set] = useState(false);
  const rows = e.matches.filter((m) => !missing || m.status === "Done");
  return (
    <Page
      title="Scoring"
      actions={
        <>
          <Btn icon={Upload} onClick={() => loadCSV("scores")}>
            Import
          </Btn>
          <Btn
            icon={Download}
            onClick={() =>
              csv(
                e.matches.flatMap((m) =>
                  m.judges.flatMap((j) =>
                    m.teams.map((k) => {
                      const sc = m.sheets[j]?.scores[k];
                      return {
                        match_id: m.id,
                        team_id: k,
                        judge_id: j,
                        team: team(k),
                        judge: judge(j),
                        round: slot(m.slot).round,
                        ...Object.fromEntries(
                          e.rubric.map((r, i) => [
                            "criterion_" + (i + 1),
                            sc?.values[i] ?? "",
                          ]),
                        ),
                        feedback: sc?.feedback || "",
                        deduction: sc?.deduction || 0,
                      };
                    }),
                  ),
                ),
              )
            }
          >
            CSV
          </Btn>
          <Btn primary onClick={() => show("Scoring rubric", <Rubric />, true)}>
            Edit rubric
          </Btn>
        </>
      }
    >
      <div className="toolbar">
        <button className="link" onClick={() => set(!missing)}>
          {missing
            ? "Show all matches"
            : "Missing scores (" +
              e.matches.filter((m) => m.status === "Done").length +
              ")"}
        </button>
        <small>
          {e.rubric.reduce((sum, r) => sum + r.max, 0)} points ·{" "}
          {e.rubric.length} criteria
        </small>
      </div>
      {table(
        ["Match", "Status", "Score sheets", ""],
        rows.map((m) => [
          <>
            <b>{m.teams.map(team).join(" vs ")}</b>
            <small>
              {slot(m.slot).round} · {when(slot(m.slot))}
            </small>
            {m.incidents.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </>,
          badge(m.status),
          <div className="actions">
            {m.judges.map((j) => (
              <Btn
                key={j}
                onClick={() => sheet(m, j)}
                icon={m.sheets[j] ? Check : SquarePen}
              >
                {judge(j)}
              </Btn>
            ))}
          </div>,
          m.status === "Done" && (
            <Btn onClick={() => run({ op: "chase", id: m.id })}>Remind</Btn>
          ),
        ]),
        { 1: "plain", 2: "plain" },
        missing
          ? "No scores are missing."
          : "No matches yet. Generate a draw in Draw & schedule first.",
      )}
    </Page>
  );
}
function Results() {
  const [r, set] = useState(""),
    rows = r ? e.roundResults[r] : e.results,
    drawn = e.matches || [],
    unscored = drawn.filter((m) => m.status !== "Scored").length,
    undrawn = rounds().filter(
      (x) => !drawn.some((m) => slot(m.slot).round === x),
    );
  const gaps = [
    unscored &&
      `${unscored} of ${drawn.length} ${drawn.length === 1 ? "match has" : "matches have"} no final score yet, and will count for no points.`,
    undrawn.length && "No matches drawn for " + undrawn.join(", ") + ".",
  ].filter(Boolean);
  return (
    <Page
      title="Results"
      actions={
        <>
          <Btn icon={Download} onClick={() => csv(rows)}>
            CSV
          </Btn>
          <Btn
            icon={Download}
            onClick={() =>
              download(
                "/api/results.pdf?round=" + encodeURIComponent(r),
                "results.pdf",
              )
            }
          >
            PDF
          </Btn>
          {admin() && (
            <Btn
              primary
              disabled={e.published}
              onClick={() =>
                confirmAction(
                  "Publish results?",
                  <>
                    {!!gaps.length && (
                      <b className="warning">{gaps.join(" ")}</b>
                    )}
                    Competitors, judges and sponsors will see the standings
                    straight away, and competitors will see their anonymous
                    feedback. You cannot unpublish them. Emails are drafted but
                    not sent.
                  </>,
                  { op: "publish" },
                  gaps.length
                    ? "Publish incomplete results"
                    : "Publish results",
                  "Results published. Review the email drafts in Communications.",
                )
              }
            >
              {e.published ? "Published" : "Publish results"}
            </Btn>
          )}
        </>
      }
    >
      {e.roundResults && (
        <div className="toolbar">
          <select
            aria-label="Round"
            value={r}
            onChange={(ev) => set(ev.target.value)}
          >
            <option value="">All rounds</option>
            {rounds().map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      )}
      {table(
        ["Rank", "Team", "Played", "Best", "Total points"],
        rows.map((t, i) => [
          i + 1,
          t.name,
          t.played,
          t.best,
          <b>{t.points}</b>,
        ]),
        { 0: "plain", 1: "fill" },
        "No results yet. Teams are ranked here once judges submit scores.",
      )}
    </Page>
  );
}
function compose() {
  show("New message", <Composer />, true);
}
function Composer() {
  const [body, set] = useState(""),
    [naming, name] = useState(null),
    [problem, setProblem] = useState("");
  // Saved here rather than in a second window, so the message is kept.
  async function saveTemplate() {
    if (!naming.trim()) return setProblem("Enter a name for the template.");
    try {
      await request({ op: "template", name: naming.trim(), body });
      await reload();
      name(null);
      setProblem("");
      toast("Template saved. Your message is still here.");
    } catch (err) {
      setProblem(err.message);
    }
  }
  return (
    <Form submit="Prepare drafts" onSave={(d) => run({ op: "compose", ...d })}>
      <Field
        name="audience"
        label="Recipients"
        options={{
          Competitors: "All competitors",
          Judges: "All judges",
          ...slotNames(),
        }}
      />
      <Field
        name="template"
        label="Template"
        options={["", ...Object.keys(e.templates)]}
        required={false}
        onChange={(ev) => set(e.templates[ev.target.value] || "")}
      />
      <Field name="subject" label="Subject" />
      <label>
        Message
        <textarea
          rows={8}
          name="body"
          required
          value={body}
          onChange={(ev) => set(ev.target.value)}
        />
      </label>
      <small>
        {
          "{first_name} {partner_name} {partner_email} {event} {slot} {meeting_link} {judge_names} {brief_release} {link} · {if:solo}Text{end} · conditions include partner, judge and weekday names in lowercase."
        }
      </small>
      {naming === null ? (
        <Btn onClick={() => (body ? name("") : toast("Enter a message first"))}>
          Save as template
        </Btn>
      ) : (
        <div className="naming">
          <label>
            Template name
            {problem && (
              <span className="problem" role="alert">
                {problem}
              </span>
            )}
            <input
              autoFocus
              value={naming}
              onChange={(ev) => name(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key !== "Enter") return;
                ev.preventDefault();
                saveTemplate();
              }}
            />
          </label>
          {Object.hasOwn(e.templates, naming.trim()) && (
            <small>This replaces the template that has this name.</small>
          )}
          <div className="actions">
            <Btn onClick={saveTemplate}>Save template</Btn>
            <Btn
              onClick={() => {
                name(null);
                setProblem("");
              }}
            >
              Do not save
            </Btn>
          </div>
        </div>
      )}
    </Form>
  );
}
function Communications() {
  const [sent, set] = useState(false),
    [ids, pick] = useState([]);
  const rows = sent ? e.sent : e.drafts,
    chosen = rows.filter((x) => ids.includes(x.id));
  const preview = (messages) =>
    show(
      sent ? "Delivery log" : "Review messages",
      <>
        {messages.map((m) => (
          <fieldset key={m.id}>
            <legend>{m.email}</legend>
            <b>{m.subject}</b>
            <p className="message">{m.body}</p>
            {m.match && <small>Calendar invite · {m.slot}</small>}
          </fieldset>
        ))}
        {!sent && (
          <>
            <p>
              {e.delivery
                ? "Approval sends these messages to the recipients above."
                : "Delivery is disabled. Configure a verified email provider before sending."}
            </p>
            <Btn
              primary
              disabled={!e.delivery}
              onClick={() => run({ op: "send", messages })}
            >
              Approve & send {messages.length}
            </Btn>
          </>
        )}
      </>,
      true,
    );
  return (
    <Page
      title="Communications"
      actions={
        <Btn primary icon={Plus} onClick={compose}>
          Compose
        </Btn>
      }
    >
      <div className="toolbar">
        <Btn onClick={() => set(!sent)}>
          {sent ? "Back to drafts" : "Sent (" + e.sent.length + ")"}
        </Btn>
        {!sent && (
          <>
            <Btn
              onClick={() =>
                pick(chosen.length ? [] : rows.slice(0, 25).map((x) => x.id))
              }
            >
              {chosen.length ? "Deselect" : "Select up to 25"}
            </Btn>
            <Btn
              disabled={!chosen.length}
              onClick={() =>
                confirmAction(
                  "Discard selected drafts?",
                  chosen.length + " messages will be removed.",
                  { op: "discard", ids },
                  "Discard " + chosen.length,
                )
              }
            >
              Discard
            </Btn>
            <Btn disabled={!chosen.length} onClick={() => preview(chosen)}>
              Review ({chosen.length})
            </Btn>
          </>
        )}
      </div>
      {table(
        ["", "Recipient", "Subject", "Status", ""],
        rows.map((m) => [
          !sent && (
            <input
              type="checkbox"
              aria-label={"Select message to " + m.email}
              checked={ids.includes(m.id)}
              onChange={(ev) =>
                pick(
                  ev.target.checked
                    ? [...ids, m.id]
                    : ids.filter((k) => k !== m.id),
                )
              }
            />
          ),
          m.email,
          m.subject,
          badge(sent ? "Accepted" : "Draft", sent ? "green" : "orange"),
          <Btn onClick={() => preview([m])}>Preview</Btn>,
        ]),
        { 0: "plain", 1: "fill", 2: "wide", 3: "plain" },
        sent
          ? "Nothing sent yet."
          : "No drafts to check. Registrations, draws and match changes add emails here.",
      )}
    </Page>
  );
}
function History() {
  return (
    <Page title="Activity">
      {table(
        ["Date", "Activity"],
        e.activity.map((a) => [a.time.replace("T", " "), a.text]),
        { 0: "plain", 1: "wide" },
        "No activity yet.",
      )}
    </Page>
  );
}
function Integrations() {
  async function connect(provider) {
    try {
      const r = await request({ op: "connect", provider });
      location.href = r.url;
    } catch (err) {
      toast(err.message);
    }
  }
  return (
    <fieldset>
      <legend>Connected accounts</legend>
      <small>Event ID · {e.id}</small>
      <div className="actions">
        <Video size={18} />
        <b>Negotiate! video</b>
        {badge("Built in", "green")}
      </div>
      <small>
        Every match has a private room. Judges and organisers admit competitors,
        control the timer and open team caucuses. No recording.
      </small>
      {Object.entries(e.providers).map(([name, status]) => (
        <div key={name} className="actions">
          <b>Gmail</b>
          <span className="spacer" />
          {status === "Connected" ? (
            <>
              <Btn
                onClick={() =>
                  confirmAction(
                    "Disconnect " + name + "?",
                    "Revoke this event’s access.",
                    { op: "disconnect", provider: name },
                    "Disconnect " + name,
                  )
                }
              >
                Disconnect
              </Btn>
            </>
          ) : (
            <Btn
              onClick={() =>
                status === "Connect"
                  ? connect(name)
                  : show(
                      "Connect " + name,
                      <p>
                        Configure APP_URL, {name.toUpperCase()}_CLIENT_ID and{" "}
                        {name.toUpperCase()}_CLIENT_SECRET on the server.
                        Register the callback /api/oauth/{name} with the
                        provider.
                      </p>,
                    )
              }
            >
              {status}
            </Btn>
          )}
        </div>
      ))}
    </fieldset>
  );
}
function Config() {
  const [changed, setChanged] = useState(false);
  const edits = useRef(0);
  const mark = (value) => {
    unsaved = value;
    setChanged(value);
  };
  useEffect(() => () => (unsaved = false), []);
  // The Save bar appears on the first edit, so lift the field above it.
  useEffect(() => {
    if (changed) document.activeElement.scrollIntoView({ block: "nearest" });
  }, [changed]);
  return (
    <Page
      title="Settings"
      actions={
        <Btn
          icon={Plus}
          onClick={() =>
            openForm("Create private link", "link", [
              ["name", "Name"],
              ["role", "Access", ["Organiser", "Helper", "Sponsor"]],
            ])
          }
        >
          Invite staff
        </Btn>
      }
    >
      <Launch />
      <Integrations />
      <p>
        Private links grant access to anyone who holds them. Store a personal
        organiser link to reopen this workspace on another device.
      </p>
      {!!e.links.length &&
        table(
          ["Name", "Role", "Access"],
          e.links.map((x) => [
            x.name,
            x.role,
            <div className="actions">
              <Btn icon={Copy} onClick={() => copyLink(x.token)}>
                Copy link
              </Btn>
              <Btn onClick={() => run({ op: "revoke", id: x.id })}>Revoke</Btn>
            </div>,
          ]),
          { 1: "plain", 2: "end" },
        )}
      <Form
        className={changed ? "changed" : ""}
        onInput={() => {
          edits.current++;
          mark(true);
        }}
        onSave={async (d) => {
          const before = edits.current;
          const saved = await run({
            op: "settings",
            ...d,
            size: +d.size,
            panel: +d.panel,
            seeds: +d.seeds,
          });
          if (saved && before === edits.current) mark(false);
        }}
        cancel={false}
        submit="Save settings"
        note={changed && "You have unsaved changes"}
      >
        <div className="two">
          {Object.entries({
            name: "Competition",
            org: "Organisation",
            cohosts: "Co-host universities",
            brand: "Portal brand",
            accent: "Brand colour",
            welcome: "Welcome message",
            autoAdvance: "Auto-advance knockout winners",
            seeds: "First knockout · seeds",
            sponsor: "Sponsor",
            location: "Location",
            format: "Format",
            mode: "Venue type",
            zone: "Time zone",
            size: "Team size",
            start: "Start date",
            end: "End date",
            cutoff: "Registration cut-off",
            deadline: "Partner deadline",
            panel: "Judges per match",
            tie: "Tie-break",
            retention: "Retention (months)",
            signature: "Email signature",
            feedback: "Require written feedback",
            open: "Registration open",
          }).map(([k, label]) => (
            <Field
              key={k}
              name={k}
              label={label}
              value={e[k] ?? { seeds: 8, accent: "#6b4be5" }[k]}
              required={
                ![
                  "cutoff",
                  "deadline",
                  "sponsor",
                  "location",
                  "cohosts",
                  "brand",
                  "welcome",
                ].includes(k)
              }
              options={
                {
                  seeds: [2, 4, 8, 16, 32, 64],
                  format: ["Negotiation", "Moot", "M&A"],
                  mode: ["In person", "Online", "Hybrid"],
                  size: [1, 2, 3],
                  panel: [1, 2],
                  tie: { first: "First criterion", best: "Best match" },
                }[k]
              }
              type={
                {
                  accent: "color",
                  autoAdvance: "checkbox",
                  start: "date",
                  end: "date",
                  cutoff: "datetime-local",
                  deadline: "datetime-local",
                  retention: "number",
                  feedback: "checkbox",
                  open: "checkbox",
                }[k]
              }
            />
          ))}
        </div>
      </Form>
    </Page>
  );
}
const kindColor = { Update: "purple", Delay: "orange", Urgent: "red" };
function noticeList(rows, removable = false) {
  return rows.length ? (
    <div className="notices">
      {rows.map((n) => (
        <article key={n.id} className={"notice " + n.kind.toLowerCase()}>
          <div className="cardhead">
            <b>{n.title}</b>
            <div className="actions">
              {badge(n.kind, kindColor[n.kind])}
              {removable && (
                <Icon
                  icon={Trash2}
                  title="Remove notice"
                  onClick={() =>
                    confirmAction(
                      "Remove notice",
                      "Participants will no longer see “" + n.title + "”.",
                      { op: "unannounce", id: n.id },
                    )
                  }
                />
              )}
            </div>
          </div>
          {n.body && <p className="message">{n.body}</p>}
          <small>
            {date(n.time)} {n.time.slice(11)} · {n.author}
            {removable ? " · " + n.audience : ""}
          </small>
        </article>
      ))}
    </div>
  ) : (
    <Empty>No notices yet</Empty>
  );
}
function noticeForm(kind = "Update") {
  show(
    "Post a notice",
    <Form submit="Post notice" onSave={(d) => run({ op: "announce", ...d })}>
      <Field
        name="title"
        label="Title"
        maxLength={120}
        value={kind === "Delay" ? "Delay: " : ""}
        placeholder="Round 1 starts 15 minutes late"
      />
      <Field
        name="body"
        label="Message"
        type="textarea"
        required={false}
        maxLength={2000}
      />
      <div className="two">
        <Field
          name="kind"
          label="Type"
          options={["Update", "Delay", "Urgent"]}
          value={kind}
        />
        <Field
          name="audience"
          label="Who sees it"
          options={["Everyone", "Competitors", "Judges", "Organisers"]}
        />
      </div>
      <Field
        name="email"
        type="checkbox"
        label="Email"
        title="Also draft emails to competitors and judges for approval"
      />
      <small>
        Notices appear immediately on dashboards and in participants’
        competition pages.
      </small>
    </Form>,
  );
}
function Notices() {
  const inviteUrl = (code) =>
    location.origin + "/?invite=" + encodeURIComponent(code);
  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      toast(what + " copied");
    } catch {
      show(
        "Copy " + what.toLowerCase(),
        <input readOnly value={text} onFocus={(ev) => ev.target.select()} />,
      );
    }
  }
  const upcoming = (e.milestones || []).filter((m) => !m.done);
  return (
    <Page
      title="Invites & notices"
      actions={
        <Btn primary icon={Megaphone} onClick={() => noticeForm()}>
          Post notice
        </Btn>
      }
    >
      <Card title="Invite codes" cls="access">
        <p>
          People sign in on the start page with their email, confirm it with a
          code, then enter one of these invite codes to add this competition to
          their dashboard. Competitors complete registration there; judges and
          co-organisers are added straight away.
        </p>
        {table(
          ["Role", "Code", ""],
          ["Competitor", "Judge", "Organiser"].map((role) => [
            role === "Organiser" ? "Co-organiser" : role,
            <code className="invite">{e.invites?.[role] || "—"}</code>,
            <div className="actions">
              <Btn icon={Copy} onClick={() => copy(e.invites[role], "Code")}>
                Code
              </Btn>
              <Btn
                icon={Link}
                onClick={() => copy(inviteUrl(e.invites[role]), "Invite link")}
              >
                Link
              </Btn>
              {admin() && (
                <Icon
                  icon={KeyRound}
                  title={"Replace " + role.toLowerCase() + " code"}
                  onClick={() =>
                    confirmAction(
                      "Replace invite code",
                      "The current " +
                        role.toLowerCase() +
                        " code stops working. People who already joined keep access.",
                      { op: "rotateInvite", role },
                    )
                  }
                />
              )}
            </div>,
          ]),
        )}
        <small>
          Anyone with the co-organiser code can manage this competition. Share
          it only with your committee.
        </small>
      </Card>
      <Card title={"Stage · " + e.stage} cls="access">
        {upcoming.length ? (
          table(
            ["Next on the timeline", "When"],
            upcoming
              .slice(0, 6)
              .map((m) => [
                m.title,
                date(m.time) + " · " + m.time.slice(11) + " · " + e.zone,
              ]),
          )
        ) : (
          <Empty>No upcoming dates. Add rounds or brief releases.</Empty>
        )}
      </Card>
      <Card title="Posted notices" cls="access">
        {noticeList(e.notices || [], true)}
      </Card>
    </Page>
  );
}
function Portal() {
  if (e.role === "Registration")
    return e.open &&
      e.current.slice(0, 10) <= e.end &&
      (!e.cutoff || e.current < e.cutoff) ? (
      <Registration />
    ) : (
      <Empty>Registration closed</Empty>
    );
  if (e.role === "Sponsor")
    return (
      <>
        <p>
          {e.count} registrations · {e.universities} institutions · {e.hours}{" "}
          judge hours · {rounds().length} rounds
        </p>
        <Btn
          icon={Download}
          onClick={() => download("/api/report", "report.pdf")}
        >
          Download report
        </Btn>
        {e.results && <Results />}
      </>
    );
  const p = e.me,
    judging = e.role === "Judge",
    next = (e.milestones || []).find((m) => !m.done),
    over = (m) => ["Done", "Scored"].includes(m.status);
  return (
    <>
      <div className="portal-status">
        <span className="pill">
          <i />
          {e.stage}
        </span>
        {next && (
          <span>
            Next · {next.title} · {date(next.time)} {next.time.slice(11)} (
            {e.zone})
          </span>
        )}
      </div>
      {e.notices?.length > 0 && (
        <>
          <h2>Updates from the organisers</h2>
          {noticeList(e.notices)}
        </>
      )}
      <div className="section">
        <h2>Your matches</h2>
        {judging && (
          <Btn disabled={p.checked} onClick={() => run({ op: "checkin" })}>
            {p.checked ? "Checked in" : "Check in"}
          </Btn>
        )}
      </div>
      {e.matches.length ? (
        <p>All times are {e.zone} time.</p>
      ) : (
        <p>
          {p.slots.length || !e.slots.length
            ? "You have no matches yet. They appear here once the organiser has made the draw."
            : "You have no matches yet, and you have not said when you are free. Change your availability below so that you can be given one."}
        </p>
      )}
      {e.matches.map((m) => (
        <fieldset key={m.id}>
          <legend>
            {slot(m.slot).round} · {when(slot(m.slot))}
          </legend>
          <h3>
            {m.teams.map((k, i) => "ABC"[i] + ": " + m.names[k]).join(" vs ")}
          </h3>
          <p>
            {!judging && m.teams.includes(p.team) && (
              <>
                <b>You are side {"ABC"[m.teams.indexOf(p.team)]}</b> ·{" "}
              </>
            )}
            {m.panel.length === 1 ? "Judge" : "Judges"}: {m.panel.join(", ")}
            {m.room && (
              <>
                {" "}
                · <Room room={m.room} />
              </>
            )}
          </p>
          <div className="actions">
            <Join m={m} primary={!judging || !over(m)} />
            {m.hasAgreement && (
              <Btn
                onClick={async () => {
                  try {
                    const doc = await request(null, "/api/agreement/" + m.id);
                    show(
                      "Agreement · Version " + doc.revision,
                      <>
                        <p
                          style={{
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {doc.text}
                        </p>
                        {doc.sides.map((side) => (
                          <p key={side}>
                            {side} · {doc.signed[side] || "Pending"}
                          </p>
                        ))}
                      </>,
                    );
                  } catch (err) {
                    toast(err.message);
                  }
                }}
              >
                View terms
              </Btn>
            )}
            {!over(m) && (
              <Btn
                onClick={() => download("/api/calendar/" + m.id, "match.ics")}
              >
                Add to calendar
              </Btn>
            )}
            {judging && (
              <>
                <Btn onClick={() => incident(m)}>Report a problem</Btn>
                <Btn
                  primary={over(m)}
                  disabled={m.submitted}
                  onClick={() => sheet(m, p.id)}
                >
                  {m.submitted
                    ? "Submitted"
                    : scoreDraft(e, m.id, p.id).read()
                      ? "Continue score sheet"
                      : "Score sheet"}
                </Btn>
              </>
            )}
          </div>
          {m.feedback?.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </fieldset>
      ))}
      {e.results && (
        <>
          <Results />
          {!judging && (
            <Btn
              icon={Download}
              onClick={() => download("/api/certificates", "certificate.pdf")}
            >
              Download your certificate
            </Btn>
          )}
        </>
      )}
      <h2>Your briefs</h2>
      {files(
        e.briefs,
        "No briefs yet. Each one appears here when the organiser releases it.",
      )}
      {judging && (
        <>
          <h2>Scoring criteria</h2>
          {table(
            ["Part", "Criterion", "Max", "Description"],
            e.rubric.map((r) => [r.part, r.name, r.max, r.description]),
            { 0: "plain", 1: "fill", 3: "wide" },
          )}
        </>
      )}
      <h2>Your details</h2>
      <p>
        {p.name}
        {p.email && " · " + p.email}
      </p>
      <div className="actions">
        <Btn
          onClick={() =>
            show(
              "Update availability",
              <Form
                onSave={(d) => run({ op: "availability", slots: selected(d) })}
              >
                <Availability value={p.slots} />
              </Form>,
            )
          }
        >
          Change availability
        </Btn>
        {!judging && (
          <>
            <Btn
              onClick={() =>
                openForm("Solo participation", "choice", [
                  ["mode", "Choose if unpaired", ["Pair me", "Solo"]],
                ])
              }
            >
              Solo options
            </Btn>
            <Btn onClick={() => withdraw(p)}>Withdraw</Btn>
          </>
        )}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <App />
  </Boundary>,
);
