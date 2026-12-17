// Last-resort, low-resolution media transport over the authenticated room socket.
// Session IDs are written by the Durable Object. Epochs reject late caucus frames.
const HEADER = 41;
export const sound = () => new AudioContext({ sampleRate: 24000 });
export class Sender {
  constructor(c) {
    this.c = c;
    this.epoch = c.room.epoch;
    this.interval = setInterval(() => this.frame(), 120);
  }
  write(kind, bytes) {
    const ws = this.c.socket;
    if (this.closed || ws?.readyState !== 1 || ws.bufferedAmount > 240000)
      return;
    const packet = new Uint8Array(HEADER + bytes.length);
    new DataView(packet.buffer).setUint32(0, this.epoch);
    packet[4] = kind;
    packet.set(bytes, HEADER);
    ws.send(packet);
  }
  async sync() {
    const { audio, video, screen, context } = this.c;
    const source = screen || video;
    if (this.source !== source) {
      this.source = source;
      if (this.player) this.player.srcObject = null;
      this.player = null;
      if (source) {
        const player = (this.player = document.createElement("video"));
        player.muted = true;
        player.playsInline = true;
        player.srcObject = new MediaStream([source]);
        player.play().catch(() => {});
      }
    }
    if (this.audio !== audio) {
      this.audio = audio;
      this.node?.disconnect();
      this.mic?.disconnect();
      if (audio) {
        this.c.worklet ??= context.audioWorklet.addModule("/pcm-worklet.js");
        await this.c.worklet;
        if (this.closed || audio !== this.audio) return;
        this.mic = context.createMediaStreamSource(new MediaStream([audio]));
        const node = (this.node = new AudioWorkletNode(context, "accord-mic"));
        node.port.onmessage = ({ data }) => {
          if (this.audio === audio) this.write(1, new Uint8Array(data.buffer));
        };
        this.mic.connect(node).connect(context.destination);
      }
    }
  }
  frame() {
    const v = this.player;
    if (!v?.videoWidth || this.encoding) return;
    const canvas = (this.canvas ??= document.createElement("canvas"));
    canvas.width = this.c.screen ? 960 : 480;
    canvas.height = Math.min(
      720,
      Math.round((canvas.width * v.videoHeight) / v.videoWidth),
    );
    canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
    this.encoding = true;
    canvas.toBlob(
      async (blob) => {
        try {
          if (blob && blob.size < 149000 && this.player === v)
            this.write(2, new Uint8Array(await blob.arrayBuffer()));
        } finally {
          this.encoding = false;
        }
      },
      "image/jpeg",
      0.65,
    );
  }
  close() {
    this.closed = true;
    clearInterval(this.interval);
    this.node?.disconnect();
    this.mic?.disconnect();
    if (this.player) this.player.srcObject = null;
  }
}

export class Receiver {
  constructor(context) {
    this.context = context;
    this.canvas = document.createElement("canvas");
    this.dest = context.createMediaStreamDestination();
    this.stream = new MediaStream([
      ...this.canvas.captureStream(12).getTracks(),
      ...this.dest.stream.getAudioTracks(),
    ]);
    this.next = 0;
  }
  async read(buffer) {
    const data = new Uint8Array(buffer);
    if (data[4] === 1) {
      const samples = new Int16Array(buffer.slice(HEADER));
      if (samples.length !== 1024) return;
      const audio = this.context.createBuffer(1, samples.length, 24000);
      const output = audio.getChannelData(0);
      for (let i = 0; i < samples.length; i++) output[i] = samples[i] / 32768;
      const now = this.context.currentTime;
      if (this.next > now + 0.4) return;
      const node = this.context.createBufferSource();
      node.buffer = audio;
      node.connect(this.dest);
      this.next = this.next < now ? now + 0.055 : this.next;
      node.start(this.next);
      this.next += audio.duration;
    } else if (!this.decoding) {
      this.decoding = true;
      try {
        const frame = await createImageBitmap(
          new Blob([data.subarray(HEADER)], { type: "image/jpeg" }),
        );
        if (!this.closed) {
          this.canvas.width = frame.width;
          this.canvas.height = frame.height;
          this.canvas.getContext("2d").drawImage(frame, 0, 0);
        }
        frame.close();
      } finally {
        this.decoding = false;
      }
    }
  }
  close() {
    this.closed = true;
    this.stream.getTracks().forEach((x) => x.stop());
  }
}
