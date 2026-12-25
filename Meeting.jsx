import { stagePlan, fits } from "./stages";
import "./meeting.css";
import React, { useState, useEffect, useRef, useReducer } from "react";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Hand,
  Users,
  MessageSquare,
  ArrowLeft,
  Send,
  Lock,
  Unlock,
  ShieldCheck,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Plus,
  ChevronRight,
  Settings2,
  X,
  Pin,
  PinOff,
  Expand,
  RefreshCw,
  LogOut,
  UserRoundCheck,
  Split,
} from "lucide-react";
import { Conference } from "./conference";
import { Chat, Agreement, JudgeSheet, BriefPanel } from "./MeetingPanels";
import {
  FileText,
  ClipboardCheck,
  Handshake,
  LifeBuoy,
  LayoutGrid,
  Eye,
  EyeOff,
} from "lucide-react";

function Control({ icon: I, title, active, off, children, ...rest }) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      className={"vc-control " + (active ? "active " : "") + (off ? "off" : "")}
      {...rest}
    >
      <I size={19} />
      {children}
    </button>
  );
}
function Tile({ peer, stream, local = false, state, pinned, toggle }) {
  const ref = useRef();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const video = ref.current;
    video.srcObject = stream || null;
    if (stream)
      video.play().catch((err) => {
        if (err.name === "NotAllowedError") setBlocked(true);
      });
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  const visible =
    (peer.video || peer.screen) && (local || state === "connected");
  const name = peer.name || "You";
  return (
    <div
      className={
        "vc-tile " +
        (pinned ? "featured " : "") +
        (peer.screen ? "presenting" : "")
      }
    >
      <video
        autoPlay
        playsInline
        muted={local}
        ref={ref}
        style={{
          opacity: visible ? 1 : 0,
          transform: local && !peer.screen ? "scaleX(-1)" : "",
        }}
      />
      {!visible && (
        <div className="vc-avatar">
          {name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((s) => s[0])
            .join("")
            .toUpperCase()}
        </div>
      )}
      {toggle && (
        <div className="vc-pin">
          <Control
            icon={pinned ? PinOff : Pin}
            title={pinned ? "Unpin" : "Pin video"}
            onClick={toggle}
          />
          <Control
            icon={Expand}
            title="Full screen"
            onClick={() => ref.current.parentElement.requestFullscreen?.()}
          />
        </div>
      )}
      {peer.hand && (
        <div className="vc-hand">
          <Hand size={17} /> Hand raised
        </div>
      )}
      <div className="vc-label">
        {peer.audio ? <Mic size={14} /> : <MicOff size={14} />} {name}
        {local && " (you)"}
        {peer.screen ? " · Presenting" : ""}
        {!local && state !== "connected"
          ? " · " + (state === "new" ? "connecting" : state || "connecting")
          : ""}
      </div>
      {blocked && (
        <button
          className="vc-main unblock"
          onClick={() => ref.current.play().then(() => setBlocked(false))}
        >
          Play audio
        </button>
      )}
    </div>
  );
}
function DevicePicker({ c }) {
  return (
    <div className="vc-devices">
      {["audio", "video"].map((k) => (
        <label key={k}>
          {k === "audio" ? "Microphone" : "Camera"}
          <select
            value={c.choices[k] || ""}
            onChange={(ev) => {
              const value = ev.target.value;
              c.choices[k] = value;
              if (c[k]) {
                c.stop(k);
                c.sync();
                c.toggle(k);
              } else c.update();
            }}
          >
            <option value="">System default</option>
            {c.devices
              .filter((d) => d.kind === k + "input" && d.deviceId)
              .map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Device " + (i + 1)}
                </option>
              ))}
          </select>
        </label>
      ))}
    </div>
  );
}
function MediaButtons({ c }) {
  return (
    <>
      <Control
        icon={c.audio ? Mic : MicOff}
        off={!c.audio}
        title={c.audio ? "Mute" : "Unmute"}
        onClick={() => c.toggle("audio")}
      />
      <Control
        icon={c.video ? Video : VideoOff}
        off={!c.video}
        title={c.video ? "Stop camera" : "Start camera"}
        onClick={() => c.toggle("video")}
      />
    </>
  );
}
function Clock({ c }) {
  const [, tick] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, []);
  const { running, remaining } = c.room;
  const seconds = Math.ceil(
    (remaining - (running ? Date.now() - c.receivedAt : 0)) / 1000,
  );
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return (
    <div className="vc-clock">
      <Timer size={17} />
      <b className={seconds < 60 ? "urgent" : ""}>
        {seconds < 0 ? "+" : ""}
        {pad(seconds / 60)}:{pad(seconds % 60)}
      </b>
      {c.me.host &&
        [
          [running ? Pause : Play, running ? "pause" : "start"],
          [Plus, "extend"],
          [RotateCcw, "reset"],
        ].map(([I, a]) => (
          <Control
            key={a}
            icon={I}
            title={a === "extend" ? "Add one minute" : a + " timer"}
            onClick={() => c.send("clock", { action: a })}
          />
        ))}
    </div>
  );
}
function StageControls({ c }) {
  const { minutes } = c.me;
  const { automatic } = c.room;
  const [plan, setPlan] = useState(c.room.plan || stagePlan(minutes));
  const active = automatic ? c.room.plan : plan;
  if (minutes < 4)
    return <small>Use the manual timer for slots under four minutes.</small>;
  const valid = fits(active, minutes);
  return (
    <>
      <details className="stage-budget">
        <summary>Stage timing · {minutes} min</summary>
        {Object.entries(active).map(([k, v]) => (
          <label key={k}>
            {k}
            <input
              aria-label={k + " minutes"}
              type="number"
              value={v || ""}
              min={1}
              max={minutes}
              disabled={automatic}
              onChange={(ev) =>
                setPlan({ ...plan, [k]: Number(ev.target.value) })
              }
            />
          </label>
        ))}
        {!automatic && (
          <button
            className="vc-text"
            onClick={() => setPlan(stagePlan(minutes))}
          >
            Restore defaults
          </button>
        )}
      </details>
      {!valid && (
        <small role="alert">
          Use whole minutes totalling {minutes}. Current total is{" "}
          {Object.values(active).reduce((a, b) => a + b, 0)}.
        </small>
      )}
      <button
        className="vc-text"
        disabled={!valid}
        onClick={() =>
          automatic
            ? c.send("stopStages")
            : c.send("stage", { stage: "Preparation", auto: true, plan })
        }
      >
        {automatic ? "Stop automatic stages" : "Start automatic stages"}
      </button>
      <small>
        {active.Preparation} min prep · {active.Negotiation} min negotiation ·{" "}
        {active.Reflection} min reflection · {active.Feedback} min feedback
      </small>
    </>
  );
}
function People({ c }) {
  const host = c.me.host,
    room = c.room;
  const waiting = room.peers.filter((x) => !x.inRoom);
  return (
    <div className="vc-people">
      {host && (
        <>
          <div className="vc-row">
            <b>Waiting room · {waiting.length}</b>
            {!!waiting.length && (
              <button className="vc-text" onClick={() => c.send("admitAll")}>
                Admit all
              </button>
            )}
          </div>
          {waiting.map((p) => (
            <div className="vc-person" key={p.id}>
              <div>
                {p.name}
                <small>{p.side}</small>
              </div>
              <button
                className="vc-main"
                onClick={() => c.send("admit", { to: p.id })}
              >
                Admit
              </button>
              <Control
                icon={X}
                title="Decline"
                onClick={() => c.send("remove", { to: p.id })}
              />
            </div>
          ))}
          <div className="vc-row">
            <b>In the meeting</b>
            <button className="vc-text" onClick={() => c.send("muteAll")}>
              Mute teams
            </button>
            <Control
              icon={room.locked ? Lock : Unlock}
              title={room.locked ? "Unlock meeting" : "Lock meeting"}
              active={room.locked}
              onClick={() => c.send("lock")}
            />
          </div>
        </>
      )}
      {room.peers
        .filter((x) => x.inRoom)
        .map((p) => (
          <div key={p.id} className="vc-person">
            <div>
              {p.name}
              {p.id === c.me.id ? " (you)" : ""}
              <small>{p.host ? p.role + " · Host" : p.side}</small>
            </div>
            {p.hand && <Hand size={16} />}
            {host && p.id !== c.me.id ? (
              <>
                <Control
                  icon={p.audio ? Mic : MicOff}
                  title={"Mute " + p.name}
                  onClick={() => c.send("mute", { to: p.id })}
                />
                {!p.host && (
                  <Control
                    icon={LogOut}
                    title={"Remove " + p.name}
                    onClick={() => {
                      if (confirm("Remove " + p.name + " for this session?"))
                        c.send("remove", { to: p.id });
                    }}
                  />
                )}
              </>
            ) : p.audio ? (
              <Mic size={15} />
            ) : (
              <MicOff size={15} />
            )}
          </div>
        ))}
      {host && (
        <>
          <div className="vc-tools stages">
            <label>
              Stage
              <select
                value={room.stage}
                onChange={(ev) => c.send("stage", { stage: ev.target.value })}
              >
                {["Preparation", "Negotiation", "Reflection", "Feedback"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
            <StageControls c={c} />
          </div>
          <button className="vc-main split" onClick={() => c.send("split")}>
            <Split size={16} />
            {room.caucus
              ? "Return everyone to main room"
              : "Start private caucuses"}
          </button>
          <small>
            Separate teams and judges into private rooms. Audio, video and
            screen sharing stop on every switch.
          </small>
        </>
      )}
    </div>
  );
}
function Tool({
  icon: I,
  label,
  title = label,
  active,
  click,
  extra,
  cls = "",
}) {
  return (
    <button
      aria-label={title === label ? undefined : title}
      title={title}
      className={"tool " + cls + (active ? " selected" : "")}
      onClick={click}
    >
      <I size={22} />
      <span>{label}</span> {!!extra && <em>{extra}</em>}
    </button>
  );
}
// Sample remote audio levels locally. Keep a short hold to avoid switching
// tiles on every syllable. No device permissions or recording are needed.
function useSpeaker(c, enabled) {
  const [active, setActive] = useState(null);
  useEffect(() => {
    setActive(null);
    if (!enabled) return;
    const meters = new Map();
    const data = new Float32Array(1024);
    let hold = 0;
    function remove(id) {
      meters.get(id).source.disconnect();
      meters.delete(id);
    }
    const tick = setInterval(() => {
      const now = performance.now();
      let best = 0.00012,
        speaker;
      for (const id of meters.keys()) if (!c.links.has(id)) remove(id);
      for (const [id, link] of c.links) {
        const stream = link.receiver?.stream || link.stream;
        if (!stream.getAudioTracks().length) continue;
        if (meters.get(id)?.stream !== stream) {
          if (meters.has(id)) remove(id);
          const source = c.context.createMediaStreamSource(stream),
            meter = c.context.createAnalyser();
          meter.fftSize = data.length;
          source.connect(meter);
          meters.set(id, { source, meter, stream });
        }
        meters.get(id).meter.getFloatTimeDomainData(data);
        const energy = data.reduce((sum, n) => sum + n * n, 0) / data.length;
        if (energy > best) {
          best = energy;
          speaker = id;
        }
      }
      if (speaker && now > hold) {
        setActive(speaker);
        hold = now + 1000;
      }
    }, 180);
    return () => {
      clearInterval(tick);
      for (const id of meters.keys()) remove(id);
    };
  }, [c, enabled]);
  return active;
}
export default function Meeting({ event, match, slot, request, leave, when }) {
  const [, update] = useReducer((x) => x + 1, 0);
  const [notice, warn] = useState(""),
    [panel, setPanel] = useState(innerWidth > 850 ? "People" : ""),
    [pin, setPin] = useState(""),
    [channel, setChannel] = useState("all"),
    [unread, mark] = useState({}),
    [speaker, setSpeaker] = useState(false);
  const [c] = useState(() => new Conference(match, request, update, warn));
  c.onTransition = (caucus) => {
    setPin("");
    mark({});
    setChannel(caucus ? "team" : "all");
  };
  c.onChat = (msg) => {
    if (msg.from !== c.me.id && (panel !== "Chat" || channel !== msg.channel))
      mark((x) => ({ ...x, [msg.channel]: (x[msg.channel] || 0) + 1 }));
  };
  const select = (key) => {
    setChannel(key);
    mark((x) => ({ ...x, [key]: 0 }));
  };
  useEffect(() => {
    c.listDevices();
    const stop = () => c.finish("You left the meeting.");
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      c.reset();
      c.stopMedia();
    };
  }, [c]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => warn(""), 6000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const host = ["Judge", "Organiser"].includes(event.role);
  const myName =
    event.me?.name ||
    (event.who
      ? event.links?.find((x) => x.id === event.who)?.name
      : "Organiser");
  const exit = () => {
    c.reset();
    c.stopMedia();
    leave();
  };
  const live = c.phase === "live";
  const waiting = c.phase === "waiting";
  const room = c.room;
  const peers = live
    ? room.peers.filter(
        (x) => x.inRoom && (!room.caucus || x.side === c.me.side),
      )
    : [];
  const pending = room?.peers.filter((x) => !x.inRoom).length || 0;
  const active = useSpeaker(c, live && speaker);
  const pinned =
    peers.find((x) => x.id === pin) ||
    peers.find((x) => x.screen) ||
    (speaker &&
      peers.length > 1 &&
      (peers.find((x) => x.id === active && x.audio) ||
        peers.find((x) => x.id !== c.me.id && x.audio) ||
        peers.find((x) => x.id !== c.me.id)));
  const open = (name) => {
    setPanel(name === panel ? "" : name);
    if (name === "Chat") select(channel);
  };
  const local = {
    name: myName,
    audio: !!c.audio,
    video: !!c.video,
    screen: !!c.screen,
  };
  return (
    <div className={"vc " + (live ? "is-live" : "")}>
      <div className="vc-head">
        <span className="vc-logo">
          <Video size={21} />
        </span>
        <div className="vc-title">
          <b>{event.name}</b>
          <small>
            {slot.round} · {when(slot)} {event.zone}
          </small>
        </div>
        {live ? (
          <>
            <span className="vc-phase">{room.stage}</span>
            <Clock c={c} />
            <button
              className="view-choice"
              onClick={() => {
                setSpeaker(!speaker);
                setPin("");
              }}
            >
              <LayoutGrid size={15} />
              {speaker ? "Gallery" : "Speaker"}
            </button>
            <span className="vc-badge">
              <ShieldCheck size={15} />
              {room.caucus ? "Private · " + c.me.side : "Main room"}
            </span>
          </>
        ) : (
          <button className="vc-text" onClick={exit}>
            <ArrowLeft size={16} /> Back
          </button>
        )}
      </div>
      {notice && (
        <div className="vc-notice" role="alert">
          {notice}
        </div>
      )}
      {!live ? (
        <div className="vc-pre">
          {c.phase === "ended" ? (
            <div>
              <h1>{c.reason}</h1>
              <p>Your devices have been disconnected.</p>
              <button className="vc-main" onClick={exit}>
                Back to competition
              </button>
            </div>
          ) : (
            <>
              <div>
                <Tile peer={local} stream={c.preview} local />
                <div className="vc-check">
                  {!c.observe && <MediaButtons c={c} />}
                </div>
              </div>
              <div>
                <div className="vc-kicker">
                  <ShieldCheck size={17} /> Private match · {event.role}
                </div>
                <h1>
                  {waiting
                    ? "Waiting for a host"
                    : c.phase === "preview"
                      ? "Ready to join?"
                      : "Connecting…"}
                </h1>
                <p>
                  {waiting
                    ? "Your microphone and camera are only in preview until a judge or organiser admits you."
                    : host
                      ? "You’re a host. Open the room to check in, admit competitors and manage the round."
                      : "Check your devices before requesting entry. A judge or organiser will admit you."}
                </p>
                <DevicePicker c={c} />
                {event.role === "Judge" && (
                  <button
                    className="vc-text"
                    onClick={() => {
                      c.observe = !c.observe;
                      c.stopMedia();
                      update();
                    }}
                  >
                    {c.observe ? <Eye /> : <EyeOff />}
                    {c.observe
                      ? "Observer mode on · switch off"
                      : "Join as silent observer"}
                  </button>
                )}
                {c.phase === "preview" ? (
                  <button className="vc-main join" onClick={() => c.connect()}>
                    {host ? "Open meeting" : "Request to join"}{" "}
                    <ChevronRight size={17} />
                  </button>
                ) : (
                  <button className="vc-main join" onClick={exit}>
                    Cancel
                  </button>
                )}
                <small>
                  Browser audio and video are encrypted in transit. Negotiate!
                  does not record meetings.
                </small>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="vc-body">
            <div className="vc-stage">
              {host && room.help.length > 0 && (
                <button className="vc-banner" onClick={() => c.send("resolve")}>
                  Assistance requested · {room.help.join(", ")} · Resolve
                </button>
              )}
              {room.caucus && (
                <div className="vc-banner">
                  <Lock size={15} /> Private caucus · {c.me.side} only
                </div>
              )}
              {host && pending > 0 && panel !== "People" && (
                <button className="vc-banner" onClick={() => open("People")}>
                  <UserRoundCheck size={16} />
                  {pending} waiting · Review
                </button>
              )}
              <div
                className={"vc-grid " + (pinned ? "spotlight" : "")}
                style={{
                  "--cols":
                    peers.length === 1
                      ? 1
                      : peers.length <= 4
                        ? 2
                        : peers.length <= 9
                          ? 3
                          : 4,
                  "--count": peers.length,
                }}
              >
                {peers.map((p) => {
                  const own = p.id === c.me.id,
                    pc = c.links.get(p.id);
                  return (
                    <Tile
                      key={p.sid}
                      peer={own ? { ...p, ...local } : p}
                      stream={
                        own ? c.preview : pc?.receiver?.stream || pc?.stream
                      }
                      local={own}
                      state={
                        pc?.receiver ? "connected" : pc?.pc.connectionState
                      }
                      pinned={pinned === p}
                      toggle={() => setPin(pin === p.id ? "" : p.id)}
                    />
                  );
                })}
              </div>
              {peers.length === 1 && (
                <small>You're the only person here.</small>
              )}
            </div>
            {live && (
              <div className="vc-panel" hidden={!panel}>
                <div className="vc-row">
                  <h2>{panel}</h2>
                  <Control
                    icon={X}
                    title="Close panel"
                    onClick={() => setPanel("")}
                  />
                </div>
                {event.role === "Judge" && (
                  <div hidden={panel !== "Scores"}>
                    <JudgeSheet c={c} event={event} match={match} />
                  </div>
                )}
                <div hidden={panel !== "Agreement"}>
                  <Agreement c={c} />
                </div>
                {panel === "Scores" || panel === "Agreement" ? null : panel ===
                  "Briefs" ? (
                  <BriefPanel c={c} slot={slot} />
                ) : panel === "People" ? (
                  <People c={c} />
                ) : panel === "Chat" ? (
                  <Chat
                    c={c}
                    channel={channel}
                    unread={unread}
                    select={select}
                  />
                ) : (
                  <>
                    <DevicePicker c={c} />
                    <p>
                      {c.sender || [...c.links.values()].some((x) => x.receiver)
                        ? "Using the meeting relay"
                        : c.sfu
                          ? "Cloudflare Realtime SFU"
                          : c.iceServers.length
                            ? "Cloudflare TURN relay enabled"
                            : "Direct connections · no TURN relay"}
                    </p>
                    <button className="vc-text" onClick={() => c.reconnect()}>
                      <RefreshCw size={16} />
                      Reconnect
                    </button>
                    <a
                      className="vc-text"
                      href={"/" + (location.hash || "?workspace=1&page=briefs")}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open competition pack
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="vc-dock">
            {c.observe ? (
              <button
                className="vc-text"
                onClick={() => {
                  c.observe = false;
                  update();
                }}
              >
                Exit observer mode
              </button>
            ) : (
              <div className="tools devices">
                <Tool
                  icon={c.audio ? Mic : MicOff}
                  cls={!c.audio ? "muted" : ""}
                  title={c.audio ? "Mute" : "Unmute"}
                  label={c.audio ? "Mute" : "Unmute"}
                  click={() => c.toggle("audio")}
                />
                <Tool
                  icon={c.video ? Video : VideoOff}
                  cls={!c.video ? "muted" : ""}
                  title={c.video ? "Stop camera" : "Start camera"}
                  label={c.video ? "Stop camera" : "Start camera"}
                  click={() => c.toggle("video")}
                />
              </div>
            )}
            <div className="tools center">
              <Tool
                icon={Users}
                label="Participants"
                active={panel === "People"}
                click={() => open("People")}
                extra={pending || room.peers.length}
              />
              <Tool
                icon={MessageSquare}
                label="Chat"
                active={panel === "Chat"}
                click={() => open("Chat")}
                extra={(unread.all || 0) + (unread.team || 0)}
              />
              {!c.observe && navigator.mediaDevices?.getDisplayMedia && (
                <Tool
                  icon={MonitorUp}
                  cls="present"
                  label={c.screen ? "Stop share" : "Share"}
                  title={c.screen ? "Stop share" : "Share screen"}
                  click={() => c.toggle("screen")}
                />
              )}
              <Tool
                icon={Hand}
                label={c.self.hand ? "Lower hand" : "Raise hand"}
                active={c.self.hand}
                click={() => c.send("hand")}
              />
              <Tool
                icon={FileText}
                label="Briefs"
                active={panel === "Briefs"}
                click={() => open("Briefs")}
              />
              <Tool
                icon={Handshake}
                label="Agreement"
                active={panel === "Agreement"}
                click={() => open("Agreement")}
              />
              {event.role === "Judge" && (
                <Tool
                  icon={ClipboardCheck}
                  label="Scores"
                  active={panel === "Scores"}
                  click={() => open("Scores")}
                />
              )}
              {event.role !== "Organiser" && (
                <Tool
                  icon={LifeBuoy}
                  label="Help"
                  click={() => {
                    c.send("help");
                    warn("Assistance requested privately.");
                  }}
                />
              )}
              <Tool
                icon={Settings2}
                label="Settings"
                title="Device settings"
                active={panel === "Settings"}
                click={() => open("Settings")}
              />
            </div>
            <button
              className="vc-leave"
              onClick={exit}
              aria-label="Leave meeting"
            >
              <PhoneOff size={18} />
              <span>Leave</span>
            </button>
            {host && (
              <button
                className="vc-end"
                onClick={() => {
                  if (
                    confirm(
                      "End this meeting for everyone and mark the match done?",
                    )
                  )
                    c.end();
                }}
              >
                End for all
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
