// Bundle 1024 samples per message to bound the number of WebSocket writes.
class Microphone extends AudioWorkletProcessor {
  samples = new Int16Array(1024);
  offset = 0;
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel)
      for (const sample of channel) {
        this.samples[this.offset++] = Math.min(1, Math.max(-1, sample)) * 32767;
        if (this.offset === this.samples.length) {
          this.port.postMessage(this.samples);
          this.offset = 0;
        }
      }
    return true;
  }
}
registerProcessor("accord-mic", Microphone);
