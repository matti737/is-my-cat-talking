// Microphone with a rolling buffer: always holds the last `seconds` of audio while on.
export class Recorder {
  constructor(seconds = 4) {
    this.seconds = seconds;
    this.ctx = null;
    this.stream = null;
    this.node = null;
    this.onlevel = null;      // (peak 0..1, secondsBuffered) => void
    this.pending = new Map();
    this.nextId = 1;
  }

  get on() { return !!this.ctx; }

  async start() {
    if (this.ctx) return;
    // Raw sound: no echo cancelling, noise suppression or auto gain, so the clips are her real meows.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
    try {
      const ctx = new AudioContext();
      await ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
      const src = ctx.createMediaStreamSource(this.stream);
      const node = new AudioWorkletNode(ctx, 'ring-recorder', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: { seconds: this.seconds },
      });
      node.port.onmessage = (e) => this.onMessage(e.data);
      src.connect(node);
      node.connect(ctx.destination); // outputs silence; keeps the node running
      if (ctx.state === 'suspended') await ctx.resume();
      this.ctx = ctx;
      this.node = node;
    } catch (err) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
      throw err;
    }
  }

  onMessage(msg) {
    if (msg.type === 'level') {
      if (this.onlevel) this.onlevel(msg.peak, msg.filled);
    } else if (msg.type === 'snapshot') {
      const resolve = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (resolve) resolve({ samples: msg.samples, sampleRate: msg.sampleRate });
    }
  }

  /** Copy of the last few seconds: { samples: Float32Array, sampleRate } */
  snapshot() {
    if (!this.node) return Promise.reject(new Error('Mic is off'));
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.node.port.postMessage({ type: 'snapshot', id });
    });
  }

  async stop() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.ctx) await this.ctx.close().catch(() => {});
    this.ctx = null;
    this.node = null;
    this.stream = null;
    this.pending.clear();
  }
}
