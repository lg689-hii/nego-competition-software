// Publish a single camera and microphone uplink. Serialise SDP exchanges to
// avoid simultaneous offers when several entrants are admitted together.
export class SFU {
  constructor(session) {
    this.session = session;
    this.epoch = session.room.epoch;
    this.pc = new RTCPeerConnection({ iceServers: session.iceServers });
    this.receivers = new Map();
    this.pc.ontrack = ({ track, transceiver }) => {
      const link = this.receivers.get(transceiver.mid);
      if (link && !link.closed) {
        link.stream.addTrack(track);
        session.update();
      }
    };
    this.pc.onconnectionstatechange = () => {
      if (this.pc.connectionState === "failed") this.failed();
      if (this.pc.connectionState === "connected" && !this.broken) {
        for (const link of session.links.values())
          if (link.ready) this.connected(link);
      }
      if (this.pc.connectionState === "disconnected") {
        for (const link of session.links.values()) link.fallback();
      }
      session.update();
    };
    this.enqueue(async () => {
      this.senders = ["audio", "video"].map((kind) =>
        this.pc.addTransceiver(kind, { direction: "sendonly" }),
      );
      await this.sync();
      await this.pc.setLocalDescription(await this.pc.createOffer());
      await this.ice();
      const r = await this.rpc({
        op: "publish",
        description: this.pc.localDescription,
        mids: this.senders.map((t) => t.mid),
      });
      await this.pc.setRemoteDescription(r.description);
    });
  }
  enqueue(fn) {
    this.queue = (this.queue || Promise.resolve())
      .then(() => {
        if (!this.closed && !this.broken) return fn();
      })
      .catch(() => this.failed());
  }
  async ice() {
    for (
      let i = 0;
      i < 30 && this.pc.iceGatheringState !== "complete" && !this.closed;
      i++
    )
      await new Promise((r) => setTimeout(r, 100));
  }
  rpc(data) {
    return new Promise((resolve, reject) => {
      if (this.closed) return reject();
      const request = crypto.randomUUID();
      const timer = setTimeout(() => reject(), 10000);
      this.pending = {
        request,
        finish: (r) => {
          clearTimeout(timer);
          if (r?.error || !r) reject();
          else resolve(r);
        },
      };
      this.session.send("sfu", { ...data, request });
    });
  }
  reply(msg) {
    if (msg.request === this.pending?.request && msg.epoch === this.epoch)
      this.pending.finish(msg);
  }
  async sync() {
    const c = this.session;
    await this.senders[0].sender.replaceTrack(c.audio || null);
    await this.senders[1].sender.replaceTrack(c.screen || c.video || null);
  }
  subscribe(link) {
    if (link.requested) return;
    link.requested = true;
    this.enqueue(async () => {
      if (link.closed) return;
      const r = await this.rpc({
        op: "pull",
        to: link.peer.id,
        sid: link.peer.sid,
      });
      for (const mid of r.mids) this.receivers.set(String(mid), link);
      await this.pc.setRemoteDescription(r.description);
      await this.pc.setLocalDescription(await this.pc.createAnswer());
      await this.rpc({ op: "answer", description: this.pc.localDescription });
      if (this.closed || link.closed) return;
      link.ready = true;
      if (this.pc.connectionState === "connected") this.connected(link);
    });
  }
  connected(link) {
    clearTimeout(link.timeout);
    if (link.receiver) {
      link.receiver.close();
      link.receiver = null;
      this.session.send("fallback", { to: link.peer.id, enable: false });
    }
    this.session.send("issue", {
      active: [...this.session.links.values()].some((x) => x.receiver),
    });
    this.session.update();
  }
  failed() {
    if (this.closed || this.broken) return;
    this.broken = true;
    this.session.warn(
      "Realtime connection interrupted. Switching to the meeting relay.",
    );
    this.session.send("issue", { active: true });
    for (const link of this.session.links.values()) link.fallback();
  }
  close() {
    this.closed = true;
    this.pending?.finish();
    this.pc.close();
  }
}
