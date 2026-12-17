import { stagePlan, fits } from "../stages.js";
import { broker, dispose } from "./sfu.js";
// One transient signalling hub per event + match. No media or chat is stored.
export class NegotiationRoom {
  constructor(ctx, env) {
    this.env = env;
    this.ctx = ctx;
    this.stage = "Negotiation";
    this.automatic = false;
    this.help = new Set();
    this.clients = new Map();
    this.tickets = new Map();
    this.blocked = new Set();
    this.caucus = false;
    this.locked = false;
    this.epoch = 0;
    this.remaining = null;
    this.deadline = null;
  }
  async fetch(request) {
    if (
      request.method === "POST" &&
      new URL(request.url).pathname === "/ticket"
    ) {
      const identity = await request.json();
      const ticket = crypto.randomUUID();
      this.tickets.set(ticket, { identity, expiry: Date.now() + 20000 });
      setTimeout(() => this.tickets.delete(ticket), 20000);
      return new Response(ticket);
    }
    if (
      request.method === "POST" &&
      new URL(request.url).pathname === "/admission"
    ) {
      const { id, side } = await request.json();
      const member = this.clients.get(id);
      return new Response(null, {
        status:
          !this.caucus && member?.inRoom && member.side === side ? 204 : 403,
      });
    }
    if (
      request.method === "POST" &&
      new URL(request.url).pathname === "/control"
    ) {
      const { action, text } = await request.json();
      if (action === "broadcast" && text)
        for (const x of this.clients.values())
          this.send(x, { type: "notice", text: text.slice(0, 600) });
      if (action === "extend" && this.clients.size) this.clock("extend");
      if (action === "resolve") this.help.clear();
      if (action && action !== "inspect") this.broadcast();
      const members = [...this.clients.values()];
      return Response.json({
        stage: this.stage,
        caucus: this.caucus,
        waiting: members.filter((p) => !p.inRoom).length,
        online: members.filter((p) => p.inRoom).length,
        judges: members.filter((p) => p.role === "Judge").length,
        remaining: this.left(),
        running: this.deadline !== null,
        help: [...this.help],
        issues: members.filter((p) => p.issue).length,
      });
    }
    const ticket = request.headers.get("Sec-WebSocket-Protocol");
    const who = this.consume(ticket);
    if (!who) return new Response(null, { status: 403 });
    const [client, socket] = Object.values(new WebSocketPair());
    socket.accept();
    const response = new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": ticket },
    });
    const existing = this.clients.get(who.id);
    if (
      this.blocked.has(who.id) ||
      (!who.host && this.locked && !existing) ||
      (!existing && this.clients.size >= 14)
    ) {
      socket.close(4003, "Room locked or unavailable");
      return response;
    }
    if (existing) this.drop(existing, 4004, "Opened on another device");
    const peer = {
      ...who,
      socket,
      sid: crypto.randomUUID(),
      inRoom: who.host,
      hand: false,
      audio: false,
      video: false,
      screen: false,
      expires: Date.now() + 75000,
      rate: 0,
      window: Date.now(),
    };
    this.minutes = who.minutes;
    this.remaining ??= who.minutes * 60000;
    this.clients.set(peer.id, peer);
    if (!this.timer) this.timer = setInterval(() => this.tick(), 1000);
    socket.addEventListener("message", (evt) => {
      if (this.clients.get(peer.id) !== peer) return;
      try {
        if (typeof evt.data !== "string") {
          this.forward(peer, evt.data);
          return;
        }
        if (Date.now() - peer.window >= 10000) {
          peer.rate = 0;
          peer.window = Date.now();
        }
        if (
          typeof evt.data !== "string" ||
          evt.data.length > 64000 ||
          ++peer.rate > 450
        )
          throw Error();
        this.handle(peer, JSON.parse(evt.data));
      } catch {
        this.drop(peer, 4002, "Invalid message");
      }
    });
    for (const ev of ["close", "error"])
      socket.addEventListener(ev, () => this.drop(peer));
    this.broadcast();
    return response;
  }
  consume(ticket) {
    const row = this.tickets.get(ticket);
    this.tickets.delete(ticket);
    return row?.expiry > Date.now() ? row.identity : null;
  }
  // Restricted-network fallback. Header: epoch, media kind, source session UUID.
  forward(p, buffer) {
    if (
      !p.inRoom ||
      !(buffer instanceof ArrayBuffer) ||
      buffer.byteLength < 42 ||
      buffer.byteLength > 150000
    )
      return;
    const view = new DataView(buffer),
      kind = view.getUint8(4);
    if (
      view.getUint32(0) !== this.epoch ||
      (kind === 1 ? !p.audio : kind !== 2 || (!p.video && !p.screen))
    )
      return;
    if (!p.start || Date.now() - p.start > 1000) {
      p.start = Date.now();
      p.bytes = 0;
      p.frames = 0;
    }
    p.bytes += buffer.byteLength;
    if (p.bytes > 900000 || ++p.frames > 60) return;
    new Uint8Array(buffer, 5, 36).set(new TextEncoder().encode(p.sid));
    for (const x of this.clients.values())
      if (x !== p && this.together(p, x) && x.fallback?.has(p.sid)) {
        try {
          x.socket.send(buffer);
        } catch {}
      }
  }
  left() {
    return this.deadline === null ? this.remaining : this.deadline - Date.now();
  }
  split() {
    this.caucus = !this.caucus;
    this.rotate();
  }
  rotate() {
    this.epoch++;
    for (const x of this.clients.values()) {
      this.retire(x);
      x.audio = x.video = x.screen = x.hand = false;
      x.fallback?.clear();
    }
  }
  clock(action) {
    if (action === "start" && this.deadline === null)
      this.deadline = Date.now() + this.remaining;
    if (action === "pause") {
      this.remaining = this.left();
      this.deadline = null;
    }
    if (action === "extend") {
      if (this.deadline === null) this.remaining += 60000;
      else this.deadline += 60000;
    }
    if (action === "reset") {
      this.deadline = null;
      this.remaining = this.duration(this.stage);
    }
  }
  duration(stage) {
    if (this.automatic && this.plan) return this.plan[stage] * 60000;
    return (
      {
        Preparation: 5,
        Negotiation: this.minutes,
        Reflection: 5,
        Feedback: 10,
      }[stage] * 60000
    );
  }
  setStage(stage, auto) {
    if (
      !["Preparation", "Negotiation", "Reflection", "Feedback"].includes(stage)
    )
      return;
    this.stage = stage;
    this.automatic = auto;
    if (this.caucus !== ["Preparation", "Reflection"].includes(stage))
      this.split();
    this.remaining = this.duration(stage);
    this.deadline = auto ? Date.now() + this.remaining : null;
  }
  tick() {
    if (this.automatic && this.deadline !== null && this.left() <= 0) {
      const next = {
        Preparation: "Negotiation",
        Negotiation: "Reflection",
        Reflection: "Feedback",
      }[this.stage];
      if (next) this.setStage(next, true);
      else {
        this.automatic = false;
        this.deadline = null;
        this.remaining = 0;
      }
      this.broadcast();
    }
    for (const p of this.clients.values()) {
      if (p.expires < Date.now()) this.drop(p, 4001, "Please reconnect");
      else if (!p.ping || Date.now() - p.ping >= 10000) {
        p.ping = Date.now();
        this.send(p, { type: "ping" });
      }
    }
    if (!this.clients.size) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
  drop(p, code = 1000, reason = "Left") {
    if (this.clients.get(p.id) !== p) return;
    this.clients.delete(p.id);
    this.retire(p);
    if (p.useSFU && p.inRoom && code === 4003) this.rotate();
    try {
      p.socket.close(code, reason);
    } catch {}
    this.broadcast();
  }
  retire(p) {
    const done = dispose(this.env, p);
    if (done) this.ctx.waitUntil(done);
  }
  send(p, data) {
    try {
      p.socket.send(JSON.stringify(data));
    } catch {}
  }
  together(a, b) {
    return a.inRoom && b.inRoom && (!this.caucus || a.side === b.side);
  }
  broadcast() {
    const roster = Array.from(
      this.clients.values(),
      ({
        id,
        sid,
        name,
        side,
        role,
        host,
        hand,
        audio,
        video,
        screen,
        inRoom,
      }) => ({
        id,
        sid,
        name,
        side,
        role,
        host,
        hand,
        audio,
        video,
        screen,
        inRoom,
      }),
    );
    for (const p of this.clients.values()) {
      const peers = roster.filter(
        (x) => x.id === p.id || p.host || this.together(p, x),
      );
      this.send(p, {
        type: "state",
        peers: peers.map((x) => ({
          ...x,
          published: !!this.clients.get(x.id).sfu,
        })),
        caucus: this.caucus,
        locked: this.locked,
        stage: this.stage,
        automatic: this.automatic,
        plan: this.plan,
        help: p.host ? [...this.help] : [],
        relay: [...this.clients.values()].some(
          (x) => this.together(p, x) && x.fallback?.has(p.sid),
        ),
        epoch: this.epoch,
        running: this.deadline !== null,
        remaining:
          this.deadline === null ? this.remaining : this.deadline - Date.now(),
      });
    }
  }
  handle(p, msg) {
    const { type, to } = msg,
      target = this.clients.get(to);
    if (type === "renew") {
      const auth = this.consume(msg.ticket);
      if (
        !auth ||
        auth.id !== p.id ||
        auth.side !== p.side ||
        auth.role !== p.role
      )
        return this.drop(p, 4003, "Access changed");
      p.expires = Date.now() + 75000;
      return;
    }
    if (!p.inRoom) return;
    if (type === "sfu") {
      this.ctx.waitUntil(broker(this, p, msg));
      return;
    }
    if (type === "signal" && !p.useSFU) {
      if (
        target &&
        this.together(p, target) &&
        msg.epoch === this.epoch &&
        target.sid === msg.sid
      ) {
        this.send(target, {
          type,
          from: p.id,
          sid: p.sid,
          signal: msg.signal,
          epoch: this.epoch,
        });
      }
      return;
    }
    if (type === "chat") {
      const text = msg.text.trim().slice(0, 1600);
      if (
        !text ||
        msg.epoch !== this.epoch ||
        !["team", "all"].includes(msg.channel)
      )
        return;
      // Only the server determines the sender and team. All means all admitted users.
      for (const x of this.clients.values())
        if (x.inRoom && (msg.channel === "all" || x.side === p.side)) {
          this.send(x, {
            type,
            name: p.name,
            from: p.id,
            channel: msg.channel,
            text,
            at: Date.now(),
          });
        }
      return;
    }
    if (type === "fallback") {
      if (target && this.together(p, target) && msg.epoch === this.epoch) {
        p.fallback ??= new Set();
        if (msg.enable) p.fallback.add(target.sid);
        else p.fallback.delete(target.sid);
        this.broadcast();
      }
      return;
    }
    if (type === "issue") {
      p.issue = !!msg.active;
      return;
    }
    if (type === "help") {
      this.help.add(p.name);
      this.broadcast();
      return;
    }
    if (type === "agreement") {
      for (const x of this.clients.values())
        if (x.inRoom) this.send(x, { type });
      return;
    }
    if (type === "media") {
      p.audio = !!msg.audio;
      p.video = !!msg.video;
      p.screen = !!msg.screen;
    } else if (type === "hand") p.hand = !p.hand;
    else if (!p.host) return;
    else if (type === "admit" && target) target.inRoom = true;
    else if (type === "admitAll")
      for (const x of this.clients.values()) x.inRoom = true;
    else if (type === "remove" && target && !target.host) {
      this.blocked.add(to);
      return this.drop(target, 4003, "Removed by host");
    } else if (type === "muteAll") {
      for (const x of this.clients.values())
        if (x.inRoom && !x.host && x.audio) this.send(x, { type: "mute" });
    } else if (type === "mute" && target) this.send(target, { type: "mute" });
    else if (type === "lock") this.locked = !this.locked;
    else if (type === "split") {
      this.automatic = false;
      this.split();
    } else if (type === "stopStages") {
      this.clock("pause");
      this.automatic = false;
    } else if (type === "stage") {
      if (msg.auto) {
        if (this.automatic || msg.stage !== "Preparation") return;
        const plan = msg.plan || stagePlan(this.minutes);
        if (!fits(plan, this.minutes))
          return this.send(p, {
            type: "notice",
            text: "Stage times must fill the scheduled slot.",
          });
        this.plan = Object.fromEntries(
          Object.keys(stagePlan(this.minutes)).map((k) => [k, plan[k]]),
        );
      }
      this.setStage(msg.stage, !!msg.auto);
    } else if (type === "resolve") this.help.clear();
    else if (type === "clock") {
      this.clock(msg.action);
    } else if (type === "end") {
      const all = [...this.clients.values()];
      this.clients.clear();
      this.tickets.clear();
      this.help.clear();
      this.stage = "Negotiation";
      this.plan = null;
      this.automatic = false;
      this.blocked.clear();
      this.caucus = this.locked = false;
      this.deadline = this.remaining = null;
      this.epoch++;
      for (const x of all) {
        this.retire(x);
        x.socket.close(4000, "Meeting ended");
      }
      return;
    } else return;
    this.broadcast();
  }
}
