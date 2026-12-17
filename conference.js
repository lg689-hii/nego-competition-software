import { SFU } from "./sfu";
import { Sender, Receiver, sound } from "./relay";
// Fixed transceivers allow mute, device changes and presenting without renegotiating.
class Link {
  constructor(session, peer) {
    this.session = session;
    this.peer = peer;
    this.stream = new MediaStream();
    this.pending = [];
    this.chain = Promise.resolve();
    this.epoch = session.room.epoch;
    if (session.sfu) {
      this.pc = session.sfu.pc;
      this.timeout = setTimeout(() => this.fallback(), 12000);
      return;
    }
    const pc = (this.pc = new RTCPeerConnection({
      iceServers: session.iceServers,
      iceTransportPolicy: session.iceServers.length ? "relay" : "all",
    }));
    pc.ontrack = ({ track }) => {
      this.stream.addTrack(track);
      session.update();
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.signal({ candidate });
    };
    this.timeout = setTimeout(() => this.fallback(), 4500);
    pc.onconnectionstatechange = () => {
      if (this.closed) return;
      if (pc.connectionState === "connected") {
        clearTimeout(this.timeout);
        if (this.receiver) {
          this.receiver.close();
          this.receiver = null;
          session.send("fallback", { to: peer.id, enable: false });
          session.send("issue", { active: false });
        }
      } else if (["disconnected", "failed"].includes(pc.connectionState))
        this.fallback();
      session.update();
    };
    this.initiator = session.me.id < peer.id;
    if (this.initiator) {
      for (const kind of ["audio", "video"])
        pc.addTransceiver(kind, { direction: "sendrecv" });
      this.enqueue(async () => {
        await this.sync();
        await pc.setLocalDescription(await pc.createOffer());
        this.signal({ description: pc.localDescription });
      });
    }
  }
  fallback() {
    if (
      this.closed ||
      this.receiver ||
      (!this.session.sfu && this.pc.connectionState === "connected")
    )
      return;
    this.receiver = new Receiver(this.session.context);
    this.session.send("fallback", { to: this.peer.id, enable: true });
    this.session.send("issue", { active: true });
    this.session.update();
  }
  enqueue(fn) {
    this.chain = this.chain
      .then(() => {
        if (!this.closed) return fn();
      })
      .catch(() => {
        if (!this.closed)
          this.session.warn(
            "Could not connect to " + this.peer.name + ". Try reconnecting.",
          );
      });
  }
  signal(signal) {
    if (!this.closed)
      this.session.send("signal", {
        signal,
        to: this.peer.id,
        sid: this.peer.sid,
        epoch: this.epoch,
      });
  }
  receive({ candidate, description }) {
    this.enqueue(async () => {
      const pc = this.pc;
      if (candidate) {
        if (!pc.remoteDescription) this.pending.push(candidate);
        else await pc.addIceCandidate(candidate);
      } else if (description?.type === (this.initiator ? "answer" : "offer")) {
        await pc.setRemoteDescription(description);
        if (!this.initiator) {
          await this.sync();
          await pc.setLocalDescription(await pc.createAnswer());
          this.signal({ description: pc.localDescription });
        }
        for (const c of this.pending.splice(0)) await pc.addIceCandidate(c);
      }
    });
  }
  async sync() {
    const s = this.session;
    for (const transceiver of this.pc.getTransceivers()) {
      const video = transceiver.receiver.track.kind === "video";
      transceiver.direction = "sendrecv";
      await transceiver.sender.replaceTrack(
        (video ? s.screen || s.video : s.audio) || null,
      );
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.timeout);
    this.receiver?.close();
    if (!this.session.sfu) this.pc.close();
    for (const t of this.stream.getTracks()) t.stop();
  }
}

export class Conference {
  links = new Map();
  messages = [];
  chatDrafts = {};
  devices = [];
  choices = {};
  phase = "preview";
  generation = 0;
  capture = { audio: 0, video: 0, screen: 0 };
  constructor(match, request, update, warn) {
    this.match = match;
    this.request = request;
    this.update = update;
    this.warn = warn;
    this.preview = new MediaStream();
  }
  send(type, extra = {}) {
    if (this.socket?.readyState === 1)
      this.socket.send(
        JSON.stringify({ type, epoch: this.room?.epoch, ...extra }),
      );
  }
  get self() {
    return this.room?.peers.find((x) => x.id === this.me.id);
  }
  async listDevices() {
    if (!navigator.mediaDevices) return;
    try {
      this.devices = await navigator.mediaDevices.enumerateDevices();
      this.update();
    } catch {}
  }
  stop(kind) {
    this.capture[kind]++;
    this[kind]?.stop();
    this[kind] = null;
  }
  stopMedia() {
    for (const k of ["screen", "audio", "video"]) this.stop(k);
    this.sync();
  }
  async toggle(kind, device) {
    if (device) this.choices[kind] = device;
    if (this[kind] && !device) {
      this.stop(kind);
      this.sync();
      return;
    }
    const token = ++this.capture[kind];
    const id = this.choices[kind];
    try {
      if (!navigator.mediaDevices)
        throw Error("Use HTTPS or localhost to access your devices.");
      const opts =
        kind === "audio"
          ? { echoCancellation: true, noiseSuppression: true }
          : {
              width: { ideal: 640 },
              height: { ideal: 360 },
              frameRate: { ideal: 20, max: 25 },
            };
      if (id) opts.deviceId = { exact: id };
      const stream =
        kind === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
            })
          : await navigator.mediaDevices.getUserMedia({ [kind]: opts });
      const [track] = stream.getTracks();
      if (this.capture[kind] !== token) {
        track.stop();
        return;
      }
      this[kind]?.stop();
      this[kind] = track;
      track.onended = () => {
        if (this[kind] === track) {
          this.stop(kind);
          this.sync();
        }
      };
      this.sync();
      await this.listDevices();
    } catch (error) {
      this.warn(
        error.name === "NotAllowedError"
          ? "Access declined. Allow the device in your browser and retry."
          : error.message,
      );
    }
  }
  sync() {
    this.sender?.sync().catch((err) => this.warn(err.message));
    this.preview = new MediaStream([this.screen || this.video].filter(Boolean));
    if (this.sfu) this.sfu.enqueue(() => this.sfu.sync());
    else for (const pc of this.links.values()) pc.enqueue(() => pc.sync());
    if (this.self?.inRoom)
      this.send("media", {
        audio: !!this.audio,
        video: !!this.video,
        screen: !!this.screen,
      });
    this.update();
  }
  async connect(retry = false) {
    this.reset();
    this.context ??= sound();
    this.context.resume().catch(() => {});
    const generation = this.generation;
    this.phase = retry ? "reconnecting" : "connecting";
    this.update();
    try {
      const data = await this.request({}, "/api/video/" + this.match.id);
      if (generation !== this.generation) return;
      if (!data.ticket)
        throw Error("Open the app through its Cloudflare Worker.");
      this.me = data.identity;
      this.iceServers = data.iceServers;
      const url = new URL("/call/" + this.me.room, location.origin);
      url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      const socket = (this.socket = new WebSocket(url, data.ticket));
      socket.binaryType = "arraybuffer";
      this.last = Date.now();
      this.watch = setInterval(() => {
        if (Date.now() - this.last > 30000) this.reconnect();
      }, 5000);
      this.renew = setInterval(async () => {
        try {
          const { ticket } = await this.request(
            {},
            "/api/video/" + this.match.id + "?renew=1",
          );
          if (generation === this.generation) this.send("renew", { ticket });
        } catch (err) {
          if (generation === this.generation) {
            if ([401, 403, 409].includes(err.status)) this.finish(err.message);
            else this.reconnect();
          }
        }
      }, 30000);
      socket.onmessage = (ev) => {
        if (generation === this.generation) {
          this.last = Date.now();
          if (typeof ev.data === "string") this.receive(JSON.parse(ev.data));
          else if (
            ev.data.byteLength > 41 &&
            this.room?.epoch === new DataView(ev.data).getUint32(0)
          ) {
            const sid = new TextDecoder().decode(
              new Uint8Array(ev.data, 5, 36),
            );
            const link = [...this.links.values()].find(
              (x) => x.peer.sid === sid,
            );
            link?.receiver?.read(ev.data).catch(() => {});
          }
        }
      };
      socket.onclose = (ev) => {
        if (generation !== this.generation) return;
        if ([4000, 4002, 4003, 4004].includes(ev.code))
          this.finish(ev.reason || "Meeting ended");
        else this.reconnect();
      };
    } catch (error) {
      if (generation !== this.generation) return;
      if (retry && ![401, 403, 409].includes(error.status))
        return this.reconnect();
      this.phase = "preview";
      this.update();
      this.warn(error.message);
    }
  }
  reconnect() {
    this.reset();
    this.stopMedia();
    this.phase = "reconnecting";
    this.update();
    this.retries = (this.retries || 0) + 1;
    if (this.retries > 3)
      return this.finish("Connection lost. Please join again.");
    this.retry = setTimeout(() => this.connect(true), 1000 * this.retries);
  }
  receive(msg) {
    if (msg.type === "notice") {
      this.warn(msg.text);
      return;
    }
    if (msg.type === "agreement") {
      this.onAgreement?.();
      return;
    }
    if (msg.type === "ping") return;
    if (msg.type === "sfu") {
      this.sfu?.reply(msg);
      return;
    }
    if (msg.type === "signal") {
      const pc = this.links.get(msg.from);
      if (pc && pc.peer.sid === msg.sid && msg.epoch === this.room.epoch)
        pc.receive(msg.signal);
      return;
    }
    if (msg.type === "mute") {
      this.stop("audio");
      this.sync();
      this.warn("A host muted your microphone.");
      return;
    }
    if (msg.type === "chat") {
      this.messages = [...this.messages.slice(-99), msg];
      this.onChat?.(msg);
      this.update();
      return;
    }
    if (msg.type !== "state") return;
    this.retries = 0;
    const previous = this.room;
    const transition = previous && previous.epoch !== msg.epoch;
    if (transition) {
      this.clearLinks();
      this.stopMedia();
      this.messages = [];
      this.chatDrafts = {};
    }
    if (!previous || transition) this.onTransition?.(msg.caucus);
    this.room = msg;
    if (msg.relay && !this.sender) {
      this.sender = new Sender(this);
      this.sender.sync().catch((err) => this.warn(err.message));
    } else if (!msg.relay && this.sender) {
      this.sender.close();
      this.sender = null;
    }

    this.receivedAt = Date.now();
    const joined = this.self.inRoom;
    const wasJoined = this.phase === "live";
    this.phase = joined ? "live" : "waiting";
    const peers = msg.peers.filter(
      (x) =>
        joined &&
        x.inRoom &&
        x.id !== this.me.id &&
        (!msg.caucus || x.side === this.me.side),
    );
    for (const [id, pc] of this.links) {
      if (!peers.some((x) => x.sid === pc.peer.sid)) {
        pc.close();
        this.links.delete(id);
      }
    }
    if (joined && this.me.useSFU && !this.sfu) this.sfu = new SFU(this);
    for (const x of peers) {
      if (!this.links.has(x.id)) this.links.set(x.id, new Link(this, x));
      if (this.sfu && x.published) this.sfu.subscribe(this.links.get(x.id));
    }
    if (joined && !wasJoined) {
      this.sync();
      if (this.me.host)
        this.request({
          op: "videoStatus",
          id: this.match.id,
          status: "Live",
        }).catch((error) => this.warn(error.message));
    }
    if (transition)
      this.warn("Room changed. Your camera and microphone are off.");
    this.update();
  }
  clearLinks() {
    this.sender?.close();
    this.sender = null;
    for (const pc of this.links.values()) pc.close();
    this.links.clear();
    this.sfu?.close();
    this.sfu = null;
  }
  reset() {
    this.generation++;
    clearInterval(this.renew);
    clearInterval(this.watch);
    clearTimeout(this.retry);
    this.clearLinks();
    this.socket?.close();
    this.socket = null;
    this.room = null;
    this.messages = [];
    this.chatDrafts = {};
  }
  finish(reason) {
    this.reset();
    this.stopMedia();
    this.context?.close();
    this.context = null;
    this.worklet = null;
    this.phase = "ended";
    this.reason = reason;
    this.update();
  }
  async end() {
    try {
      await this.request({
        op: "videoStatus",
        status: "Done",
        id: this.match.id,
      });
      this.send("end");
    } catch (error) {
      this.warn(error.message);
    }
  }
}
