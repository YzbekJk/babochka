import godClip from "../assets/old-god.mp3";

export type Mood = "room" | "meadow" | "cosmos" | "flight" | "mirror";

export class Sound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private verb!: ConvolverNode;
  private layer?: { gain: GainNode; nodes: AudioScheduledSourceNode[] };
  private timer = 0;
  muted = false;
  private clip?: Promise<AudioBuffer | null>;
  private clipNode?: AudioBufferSourceNode;
  voice = false;

  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.verb.buffer = buf;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    this.verb.connect(wet).connect(this.master);
    this.clip = fetch(godClip)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => null);
  }

  suspend(on: boolean) {
    if (on) {
      void this.ctx?.suspend();
      window.speechSynthesis?.pause();
    } else {
      void this.ctx?.resume();
      window.speechSynthesis?.resume();
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) window.speechSynthesis?.cancel();
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.1);
  }

  speak(text: string) {
    const synth = window.speechSynthesis;
    if (!synth || !this.voice || this.muted || !text) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[«»—]/g, " "));
    u.lang = "ru-RU";
    const ru = synth.getVoices().find((v) => v.lang.startsWith("ru"));
    if (ru) u.voice = ru;
    const god = text.startsWith("«");
    u.pitch = god ? 0.3 : 0.9;
    u.rate = god ? 0.8 : 0.95;
    synth.speak(u);
  }

  setMood(mood: Mood) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    window.clearInterval(this.timer);
    this.stopClip();
    if (this.layer) {
      this.layer.gain.gain.setTargetAtTime(0, now, 0.6);
      this.layer.nodes.forEach((n) => n.stop(now + 3));
      this.layer = undefined;
    }
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, now, 1.2);
    out.connect(this.master);
    out.connect(this.verb);
    const nodes: AudioScheduledSourceNode[] = [];
    const chords: Record<Mood, number[]> = {
      room: [55, 82.4, 110.5],
      meadow: [130.8, 196, 329.6, 392],
      cosmos: [36.7, 55, 73.4, 110, 164.8],
      flight: [98, 146.8, 220, 293.7, 370],
      mirror: [65.4, 98, 155.6, 196, 293.7],
    };
    chords[mood].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? "triangle" : "sine";
      osc.frequency.value = f;
      osc.detune.value = (i - 2) * 3;
      const g = ctx.createGain();
      g.gain.value = 0.07 / (1 + i * 0.5);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.037;
      const depth = ctx.createGain();
      depth.gain.value = g.gain.value * 0.8;
      lfo.connect(depth).connect(g.gain);
      osc.connect(g).connect(out);
      osc.start();
      lfo.start();
      nodes.push(osc, lfo);
    });
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3;
    }
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = mood === "flight" ? 900 : mood === "meadow" ? 600 : mood === "mirror" ? 420 : 260;
    const ng = ctx.createGain();
    ng.gain.value = mood === "flight" ? 0.3 : 0.14;
    src.connect(lp).connect(ng).connect(out);
    src.start();
    nodes.push(src);
    this.layer = { gain: out, nodes };

    this.timer = window.setInterval(() => {
      if (ctx.state !== "running") return;
      if (mood === "room") this.tone(1400, 0.03, 0.04, "square");
      else if (Math.random() < 0.55) {
        const scale = [523, 587, 659, 784, 880, 1047, 1175];
        const f = scale[(Math.random() * scale.length) | 0] * (mood === "cosmos" ? 0.5 : mood === "meadow" ? 2 : 1);
        this.tone(f, 0.035, mood === "meadow" ? 0.3 : 2.2);
      }
    }, mood === "room" ? 1000 : 700);
  }

  tone(freq: number, vol: number, dur: number, type: OscillatorType = "sine", delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    g.connect(this.verb);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** голос Старого Бога: звучит, когда он впервые появляется */
  godArrives() {
    void this.clip?.then((buffer) => {
      if (!buffer || !this.ctx) return;
      this.stopClip();
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.master);
      src.start();
      this.clipNode = src;
    });
  }

  stopClip() {
    this.clipNode?.stop();
    this.clipNode = undefined;
  }

  chime() {
    [659, 988, 1319, 1976].forEach((f, i) => this.tone(f, 0.12, 1.4, "sine", i * 0.08));
  }
  boom() {
    this.tone(41, 0.6, 3.5);
    this.tone(43.5, 0.4, 3.5, "sawtooth");
    this.tone(61, 0.2, 2.5, "triangle", 0.3);
  }
  heartbeat() {
    this.tone(55, 0.5, 0.25);
    this.tone(48, 0.4, 0.3, "sine", 0.22);
  }

  dispose() {
    window.clearInterval(this.timer);
    window.speechSynthesis?.cancel();
    void this.ctx?.close();
    this.ctx = undefined;
    this.layer = undefined;
  }
}
