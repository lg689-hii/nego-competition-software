import React, { useEffect, useRef, useState } from "react";
import { Lock, Send, Download, FileText, Check, Users } from "lucide-react";
import { scoreDraft } from "./drafts";

export function Chat({ c, channel, select, unread }) {
  const ref = useRef();
  const list = c.messages.filter((m) => m.channel === channel);
  const personal = channel === "team";
  const team = c.me.host ? "Panel" : "My team";
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [c.messages, channel]);
  return (
    <div className="conversation">
      <div className="audience">
        {[
          ["all", "Everyone", Users],
          ["team", team, Lock],
        ].map(([key, title, I]) => (
          <button
            key={key}
            aria-label={title}
            aria-pressed={channel === key}
            onClick={() => select(key)}
          >
            <I size={14} />
            {title}
            {unread[key] > 0 && <em>{unread[key]}</em>}
          </button>
        ))}
      </div>
      <small
        className={
          personal ? "private-note" : c.room.caucus ? "public-note" : ""
        }
      >
        {personal
          ? c.me.host
            ? "Only judges and organisers in this meeting."
            : "Only " + c.me.side + " members can see these messages."
          : "Everyone admitted to this meeting, including during private caucuses."}
      </small>
      <div ref={ref} className="vc-scroll" role="log">
        {!list.length && (
          <div className="vc-nochat">
            {personal ? <Lock /> : <Users />}
            <b>{personal ? "Private conversation" : "Meeting chat"}</b>
            <small>Messages are cleared when you switch rooms or leave.</small>
          </div>
        )}
        {list.map((m, i) => (
          <div
            className={"bubble " + (m.from === c.me.id ? "mine" : "")}
            key={i}
          >
            <small>
              {m.from === c.me.id ? "You" : m.name} ·{" "}
              {new Date(m.at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <form
        key={channel + c.room.epoch}
        onSubmit={(ev) => {
          ev.preventDefault();
          const field = ev.currentTarget.elements.text;
          if (!field.value.trim()) return;
          if (
            !personal &&
            c.room.caucus &&
            !confirm("Send this to everyone, including other teams and judges?")
          )
            return;
          if (c.socket?.readyState !== 1) {
            c.warn("Disconnected. Try sending again after reconnecting.");
            return;
          }
          c.send("chat", { text: field.value, channel });
          delete c.chatDrafts[channel];
          field.value = "";
        }}
      >
        <input
          name="text"
          aria-label={personal ? "Message " + team : "Message everyone"}
          defaultValue={c.chatDrafts[channel] || ""}
          onChange={(ev) => {
            c.chatDrafts[channel] = ev.target.value;
          }}
          maxLength="1600"
          placeholder={
            personal
              ? "Message " + (c.me.host ? "the panel" : "teammates")
              : "Message everyone"
          }
          autoComplete="off"
        />
        <button title="Send message">
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}

export function Agreement({ c }) {
  const [doc, setDoc] = useState(null),
    [draft, setDraft] = useState(null),
    [busy, setBusy] = useState(false);
  const path = "/api/agreement/" + c.match.id;
  const load = () =>
    c
      .request(null, path)
      .then(setDoc)
      .catch((e) => c.warn(e.message));
  useEffect(() => {
    load();
    c.onAgreement = load;
    return () => {
      c.onAgreement = null;
    };
  }, []);
  if (!doc) return <p>Loading draft…</p>;
  const stale = draft && draft.revision !== doc.revision;
  async function submit(action) {
    setBusy(true);
    try {
      const data = await c.request(
        { action, revision: doc.revision, text: draft?.text },
        path,
      );
      setDoc(data);
      setDraft(null);
      c.send("agreement");
    } catch (err) {
      c.warn(err.message);
      load();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="vc-tools">
      <small>Shared by all sides · Version {doc.revision}</small>
      <textarea
        rows={9}
        placeholder="Draft the agreed terms here…"
        readOnly={c.me.host || doc.complete || c.room.caucus}
        value={draft?.text ?? doc.text}
        onChange={(ev) =>
          setDraft({
            revision: draft?.revision ?? doc.revision,
            text: ev.target.value,
          })
        }
      />
      {stale && (
        <>
          <p>
            Another team updated the terms. Compare before replacing the draft.
          </p>
          <blockquote>{doc.text}</blockquote>
          <button
            className="vc-text"
            onClick={() => setDraft({ ...draft, revision: doc.revision })}
          >
            Keep my edit
          </button>
        </>
      )}
      {draft && (
        <button className="vc-text" onClick={() => setDraft(null)}>
          Discard my edit
        </button>
      )}
      {doc.sides.map((side) => (
        <div key={side}>
          {side} · {doc.signed[side] || "Pending"}
        </div>
      ))}
      {doc.complete ? (
        <b>All sides signed</b>
      ) : c.room.caucus ? (
        <small>Editing pauses during private caucuses.</small>
      ) : (
        !c.me.host && (
          <button
            className="vc-main"
            disabled={
              busy || stale || (!draft && (!doc.text || doc.signed[c.me.side]))
            }
            onClick={() => submit(draft ? "edit" : "sign")}
          >
            {draft ? "Share revision" : "Sign for " + c.me.side}
          </button>
        )
      )}
      <small>
        Revisions reset signatures. One representative per team confirms the
        terms for competition scoring.
      </small>
      {doc.text && (
        <button
          className="vc-text"
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob(
                [
                  doc.text +
                    "\n\n" +
                    Object.entries(doc.signed)
                      .map(([k, v]) => k + " · " + v)
                      .join("\n"),
                ],
                { type: "text/plain" },
              ),
            );
            const a = document.createElement("a");
            a.href = url;
            a.download = "agreement.txt";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download size={16} />
          Download terms
        </button>
      )}
    </div>
  );
}

export function JudgeSheet({ c, event, match }) {
  const [submitted, set] = useState(match.submitted);
  const draft = scoreDraft(event, match.id, c.me.id);
  const [saved] = useState(draft.read);
  if (submitted) return <p>Score sheet submitted.</p>;
  return (
    <form
      className="vc-tools"
      onInput={(ev) => draft.save(ev.currentTarget)}
      onSubmit={async (ev) => {
        ev.preventDefault();
        const d = new FormData(ev.target);
        const scores = Object.fromEntries(
          match.teams.map((t) => [
            t,
            {
              values: event.rubric.map((_, i) => Number(d.get(t + i))),
              feedback: d.get(t + "f"),
              deduction: +d.get(t + "d"),
            },
          ]),
        );
        try {
          await c.request({
            op: "score",
            id: match.id,
            judge: c.me.id,
            scores,
            notes: d.get("notes"),
          });
          draft.clear();
          set(true);
        } catch (err) {
          c.warn(err.message);
        }
      }}
    >
      <small>
        {saved
          ? "Your unsent scores have been restored. "
          : "Unsent scores stay in this browser tab until you submit them. "}
        Only organisers can see your private notes.
      </small>
      {match.teams.map((t) => (
        <React.Fragment key={t}>
          <b>{match.names[t]}</b>
          {event.rubric.map((r, i) => (
            <label key={i}>
              {r.name} · {r.max} points<small>{r.description}</small>
              <input
                type="number"
                inputMode="decimal"
                step=".5"
                min="0"
                max={r.max}
                name={t + i}
                defaultValue={saved?.[t + i]}
                required
              />
            </label>
          ))}
          <label>
            Deduction
            <input
              name={t + "d"}
              type="number"
              min="0"
              defaultValue={saved?.[t + "d"] ?? 0}
            />
          </label>
          <label>
            Feedback
            <textarea
              name={t + "f"}
              required={event.feedback}
              defaultValue={saved?.[t + "f"]}
            />
          </label>
        </React.Fragment>
      ))}
      <label>
        Private notes
        <textarea name="notes" defaultValue={saved?.notes} />
      </label>
      <button className="vc-main">Submit scores</button>
    </form>
  );
}

export function BriefPanel({ c, slot }) {
  const [items, set] = useState(null);
  async function refresh() {
    try {
      const data = await c.request();
      set(
        data.briefs.filter(
          (b) => b.round === slot.round && (!b.slot || b.slot === slot.id),
        ),
      );
    } catch (err) {
      c.warn(err.message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  return (
    <div className="vc-tools">
      <small>
        Confidential · Only material released to you is shown. Stop sharing your
        screen before opening a file.
      </small>
      {items?.map((b) => (
        <button
          key={b.id}
          className="vc-text"
          disabled={!!c.screen}
          onClick={async () => {
            try {
              const blob = await c.request(null, b.url, true);
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = b.name;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            } catch (e) {
              c.warn(e.message);
              refresh();
            }
          }}
        >
          <FileText size={16} />
          {b.name} · {b.side}
        </button>
      ))}
      {items?.length === 0 && <p>No briefs released yet.</p>}
      <button className="vc-main" onClick={refresh}>
        Refresh briefs
      </button>
    </div>
  );
}
