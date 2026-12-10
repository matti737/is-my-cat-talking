// Runs on the audio thread. Keeps the last N seconds of microphone audio in a ring buffer,
// reports the input level a few times a second, and hands over a copy when asked.
class RingRecorder extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const seconds = (options.processorOptions && options.processorOptions.seconds) || 4;
    this.size = Math.ceil(sampleRate * seconds);
    this.buf = new Float32Array(this.size);
    this.pos = 0;
    this.filled = 0;
    this.peak = 0;
    this.blocks = 0;
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === 'snapshot') this.snapshot(e.data.id);
    };
  }

  snapshot(id) {
    const n = this.filled;
    const out = new Float32Array(n);
    const start = (this.pos - n + this.size) % this.size;
    const firstPart = Math.min(n, this.size - start);
    out.set(this.buf.subarray(start, start + firstPart), 0);
    if (firstPart < n) out.set(this.buf.subarray(0, n - firstPart), firstPart);
    this.port.postMessage({ type: 'snapshot', id, samples: out, sampleRate }, [out.buffer]);
  }

  process(inputs) {
    const input = inputs[0];
    const ch = input && input[0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        const v = ch[i];
        this.buf[this.pos] = v;
        this.pos = this.pos + 1 === this.size ? 0 : this.pos + 1;
        const a = v < 0 ? -v : v;
        if (a > this.peak) this.peak = a;
      }
      this.filled = Math.min(this.size, this.filled + ch.length);
      // ~every 40 ms at 48 kHz (128-sample blocks)
      if (++this.blocks >= 15) {
        this.port.postMessage({ type: 'level', peak: this.peak, filled: this.filled / sampleRate });
        this.peak = 0;
        this.blocks = 0;
      }
    }
    return true;
  }
}

registerProcessor('ring-recorder', RingRecorder);
