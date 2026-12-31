/** All sound is synthesised here: no files, no services. A heartbeat score that builds with the chain. */
import { levelAt } from '../content/campaign';
import type { SimEvent, State } from '../sim/types';
const rush = (s: State | null) => !!s && levelAt(s.level).sections[s.section].flow === 'rush';
/** Each organ plays the same score in its own key and tempo. */
/** Every place has its own key and tempo. */
export const MOOD: Record<string, { key: number; bpm: number }> = {
  skin: { key: 3, bpm: 114 },
  lung: { key: 0, bpm: 122 },
  brain: { key: -2, bpm: 130 },
  twin: { key: 1, bpm: 134 },
  school: { key: 5, bpm: 104 },
  range: { key: 5, bpm: 112 },
  pancreas: { key: 2, bpm: 126 },
  liver: { key: -4, bpm: 108 },
  bone: { key: -5, bpm: 118 },
  heart: { key: 4, bpm: 136 },
  lymph: { key: 6, bpm: 128 },
  origin: { key: -1, bpm: 140 },
};
const N = (n: number) => 55 * 2 ** (n / 12);
const BARS = [
    [0, 3, 7, 10],
    [-4, 0, 3, 7],
    [3, 7, 10, 14],
    [-2, 2, 5, 10],
  ],
  BOSS = [
    [0, 3, 6, 12],
    [1, 4, 7, 13],
    [0, 3, 6, 11],
    [-2, 1, 6, 10],
  ];
export class Audio {
  private c: AudioContext | null = null;
  private out!: GainNode;
  private mus!: GainNode;
  private fxg!: GainNode;
  private noise!: AudioBuffer;
  private echo!: DelayNode;
  private vol = 0.6;
  private musVol = 0.7;
  private next = 0;
  private beat = 0;
  private level = 0;
  private boss = 0;
  private last: Record<string, number> = {};
  private charge: { o: OscillatorNode; g: GainNode } | null = null;
  unlock() {
    if (this.c) {
      if (this.c.state === 'suspended') void this.c.resume();
      return;
    }
    try {
      const c = (this.c = new AudioContext()),
        comp = c.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      this.out = c.createGain();
      this.out.gain.value = this.vol;
      this.out.connect(comp).connect(c.destination);
      this.mus = c.createGain();
      this.mus.gain.value = this.musVol * 0.55;
      this.mus.connect(this.out);
      this.fxg = c.createGain();
      this.fxg.connect(this.out);
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.27;
      const fb = c.createGain();
      fb.gain.value = 0.34;
      const lp = c.createBiquadFilter();
      lp.frequency.value = 2200;
      this.echo.connect(lp).connect(fb).connect(this.echo);
      fb.connect(this.out);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.next = c.currentTime + 0.1;
    } catch {
      this.c = null;
    }
  }
  volume(v: number, m: number) {
    this.vol = v;
    this.musVol = m;
    if (this.c) {
      this.out.gain.value = v;
      this.mus.gain.value = m * 0.55;
    }
  }
  hush(on: boolean) {
    if (this.c) this.mus.gain.setTargetAtTime(on ? this.musVol * 0.15 : this.musVol * 0.55, this.c.currentTime, 0.2);
  }
  private tone(
    f0: number,
    f1: number,
    t: number,
    g: number,
    type: OscillatorType = 'sine',
    at = 0,
    to: AudioNode = this.fxg,
    wet = 0,
    cut = 0,
  ) {
    const c = this.c;
    if (!c) return;
    const s = at > 10 ? at : c.currentTime + at,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, s);
    o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), s + t);
    a.gain.setValueAtTime(0.0001, s);
    a.gain.linearRampToValueAtTime(g, s + 0.005);
    a.gain.exponentialRampToValueAtTime(0.0006, s + t);
    let n: AudioNode = o;
    if (cut) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cut * 3, s);
      f.frequency.exponentialRampToValueAtTime(cut, s + t);
      f.Q.value = 6;
      o.connect(f);
      n = f;
    }
    n.connect(a).connect(to);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      a.connect(w).connect(this.echo);
    }
    o.start(s);
    o.stop(s + t + 0.03);
  }
  private hiss(t: number, g: number, f0: number, f1 = f0, q = 0.8, at = 0, to: AudioNode = this.fxg) {
    const c = this.c;
    if (!c) return;
    const s0 = at > 10 ? at : c.currentTime + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      a = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, s0);
    f.frequency.exponentialRampToValueAtTime(f1, s0 + t);
    a.gain.setValueAtTime(g, s0);
    a.gain.exponentialRampToValueAtTime(0.0006, s0 + t);
    s.connect(f).connect(a).connect(to);
    s.start(s0, Math.random() * 0.5);
    s.stop(s0 + t + 0.02);
  }
  private gate(k: string, ms: number) {
    const n = performance.now();
    if (n - (this.last[k] ?? 0) < ms) return false;
    this.last[k] = n;
    return true;
  }
  /** Schedules music a little ahead. Layers: heartbeat, bass, pulse, bells. */
  tick(s: State | null, playing: boolean) {
    const c = this.c;
    if (!c || c.state !== 'running') return;
    const want = !playing || !s ? 0.15 : s.boss ? 1 : 0.4 + Math.min(0.5, s.mult / 20) + (rush(s) ? 0.25 : 0);
    this.level += (want - this.level) * 0.02;
    this.boss += ((s?.boss ? 1 : 0) - this.boss) * 0.05;
    const mood = MOOD[s ? levelAt(s.level).id : 'lung'],
      N = (n: number) => 55 * 2 ** ((n + mood.key) / 12);
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    const spb = 60 / (mood.bpm + (rush(s) && playing ? 20 : s?.boss ? 10 : 0)) / 4;
    while (this.next < c.currentTime + 0.14) {
      const n = this.beat++,
        q = n % 16,
        bar = Math.floor(n / 16) % 4,
        ch = (this.boss > 0.5 ? BOSS : BARS)[bar],
        t = this.next,
        L = this.level;
      if (q === 0 || q === 3 || (L > 0.6 && q === 8) || (L > 0.6 && q === 11))
        this.tone(q % 8 ? 92 : 120, 38, 0.22, q % 8 ? 0.4 : 0.62, 'sine', t, this.mus); // heartbeat
      if (L > 0.3 && q % 2 === 0) this.tone(N(ch[0]), N(ch[0]), 0.17, 0.2 * L, 'sawtooth', t, this.mus, 0, 180 + 500 * L);
      if (L > 0.45)
        this.tone(N(ch[(n * 3) % 4] + 24), N(ch[(n * 3) % 4] + 24), 0.12, 0.07 * L, 'square', t, this.mus, 0.12, 900 + 1400 * L);
      if (L > 0.55 && (q === 4 || q === 12)) this.hiss(0.13, 0.3 * L, 1800, 900, 0.7, t, this.mus);
      if (L > 0.5 && q % 2 === 1) this.hiss(0.035, 0.1 * L, 8200, 8200, 1, t, this.mus);
      if (q === 0) for (const k of [0, 2, 3]) this.tone(N(ch[k] + 24), N(ch[k] + 24), spb * 15, 0.045, 'triangle', t, this.mus, 0.2);
      if (q === 6 && bar % 2) this.tone(N(ch[2] + 36), N(ch[2] + 36), 0.9, 0.05, 'sine', t, this.mus, 0.4);
      this.next += spb;
    }
  }
  /** Victory: a rising fanfare, then a note for each star. */
  victory(stars: number) {
    [0, 7, 12, 16, 19, 24].forEach((n, i) => {
      this.tone(N(24 + n), N(24 + n), 0.9, 0.17, 'sawtooth', i * 0.13, this.fxg, 0.35, 2400);
      this.tone(N(12 + n), N(12 + n), 0.9, 0.14, 'triangle', i * 0.13);
    });
    this.hiss(1.4, 0.3, 400, 7000, 0.6, 0.2);
    for (let i = 0; i < stars; i++)
      [0, 12, 19].forEach(n => this.tone(N(43 + i * 4 + n), N(43 + i * 4 + n), 0.8, 0.13, 'triangle', 1.05 + i * 0.35, this.fxg, 0.4));
  }
  defeat() {
    [12, 8, 5, 0].forEach((n, i) => this.tone(N(n + 12), N(n + 11), 1.5, 0.2, 'sawtooth', i * 0.32, this.fxg, 0.35, 420));
    this.tone(60, 24, 2.6, 0.6, 'sine', 0.9);
  }
  /** Buying or upgrading: power building up, then a bright chord. */
  upgrade() {
    this.tone(70, 420, 0.7, 0.22, 'sawtooth', 0, this.fxg, 0.2, 1400);
    this.hiss(0.6, 0.16, 300, 5000, 0.5);
    [0, 7, 12, 19].forEach((n, i) => this.tone(N(36 + n), N(36 + n), 0.9, 0.12, 'triangle', 0.55 + i * 0.05, this.fxg, 0.4));
  }
  ui(up = true) {
    this.tone(up ? 520 : 390, up ? 780 : 300, 0.09, 0.12, 'triangle', 0, this.fxg, 0.1);
  }
  stopCharge() {
    if (this.charge && this.c) {
      this.charge.g.gain.setTargetAtTime(0, this.c.currentTime, 0.03);
      this.charge.o.stop(this.c.currentTime + 0.2);
      this.charge = null;
    }
  }
  event(e: SimEvent, s: State) {
    if (!this.c) return;
    switch (e.t) {
      case 'shot':
        if (e.weapon === 0) {
          this.tone(1400, 520, 0.09, 0.1, 'sawtooth', 0, this.fxg, 0.05, 2600);
          this.tone(230, 110, 0.07, 0.14, 'square');
        }
        if (e.weapon === 1) {
          this.hiss(0.12, 0.34, 3800, 1700, 1.4);
          this.tone(90 + Math.random() * 70, 60, 0.1, 0.16, 'sawtooth');
        }
        if (e.weapon === 2) {
          this.tone(760, 900, 0.05, 0.1, 'sine');
          this.tone(210, 42, 0.32, 0.5, 'sine', 0.04);
          this.hiss(0.16, 0.18, 700, 240, 0.7, 0.04);
        }
        if (e.weapon === 3) {
          this.stopCharge();
          this.tone(150, 24, 1.1, 0.95, 'sine');
          this.tone(480, 60, 0.5, 0.25, 'sawtooth', 0, this.fxg, 0.3, 900);
          this.hiss(0.8, 0.5, 1400, 90, 0.5);
        }
        break;
      case 'charge': {
        this.stopCharge();
        const o = this.c.createOscillator(),
          g = this.c.createGain(),
          t = this.c.currentTime;
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(70, t);
        o.frequency.exponentialRampToValueAtTime(700, t + 0.75);
        g.gain.setValueAtTime(0.02, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.7);
        const f = this.c.createBiquadFilter();
        f.frequency.value = 1500;
        o.connect(f).connect(g).connect(this.fxg);
        o.start();
        this.charge = { o, g };
        break;
      }
      case 'hit':
        if (this.gate('hit', 40)) e.shielded ? this.tone(1900, 1500, 0.07, 0.1, 'square') : this.hiss(0.06, 0.2, 900, 400, 1.5);
        if (e.crit && this.gate('crit', 70)) this.tone(1760, 2640, 0.14, 0.12, 'triangle', 0, this.fxg, 0.25);
        break;
      case 'kill': {
        if (!this.gate('kill', 28)) break;
        const sc = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24],
          f = N(24 + sc[s.chain % sc.length]);
        this.hiss(0.26, 0.42, 520, 130, 0.6);
        this.tone(170, 40, 0.2, 0.32);
        this.tone(f, f, 0.3, 0.13, 'triangle', 0, this.fxg, 0.3);
        if (e.r > 2) {
          this.tone(90, 22, 0.7, 0.6);
          this.hiss(0.6, 0.4, 300, 60, 0.5);
        }
        break;
      }
      case 'pickup':
        if (e.kind === 'energy') {
          const f = N(36 + [0, 2, 4, 7, 9, 12, 14][Math.floor(s.energy / 14) % 7]);
          this.tone(f, f, 0.16, 0.13, 'sine', 0, this.fxg, 0.3);
        } else [0, 4, 7, 12].forEach((n, i) => this.tone(N(36 + n), N(36 + n), 0.2, 0.12, 'triangle', i * 0.05));
        break;
      case 'surge':
        [0, 7, 12, 19, 24].forEach((n, i) => this.tone(N(24 + n), N(24 + n), 0.6, 0.16, 'sawtooth', i * 0.05, this.fxg, 0.3, 1800));
        this.hiss(0.9, 0.35, 300, 6000, 0.6);
        break;
      case 'surgeEnd':
        this.tone(600, 140, 0.5, 0.12, 'triangle');
        break;
      case 'chainUp':
        [0, 5, 12].forEach((n, i) =>
          this.tone(N(36 + n + e.mult / 2), N(36 + n + e.mult / 2), 0.25, 0.13, 'square', i * 0.06, this.fxg, 0.25, 2400),
        );
        break;
      case 'chainBreak':
        this.tone(420, 90, 0.5, 0.25, 'sawtooth', 0, this.fxg, 0, 700);
        break;
      case 'zap':
        this.hiss(0.3, 0.7, 5200, 900, 0.6);
        this.tone(90, 40, 0.3, 0.5, 'sawtooth');
        break;
      case 'vision':
        if (e.on) {
          [24, 31, 38, 43].forEach((n, i) => this.tone(N(n + 12), N(n + 12), 0.5, 0.09, 'sine', i * 0.045, this.fxg, 0.4));
          this.hiss(0.45, 0.14, 500, 5200, 2.5);
        } else this.tone(900, 260, 0.28, 0.1, 'sine', 0, this.fxg, 0.3);
        break;
      case 'blink':
        this.tone(300, 1500, 0.13, 0.12, 'sine', 0, this.fxg, 0.3);
        break;
      case 'linkDown':
        this.tone(520, 180, 0.2, 0.16, 'square', 0, this.fxg, 0, 1500);
        break;
      case 'relink':
        this.tone(140, 620, 0.35, 0.2, 'sawtooth', 0, this.fxg, 0.2, 1400);
        break;
      case 'escape':
      case 'missed':
        this.tone(330, 160, 0.5, 0.22, 'square', 0, this.fxg, 0.2, 1100);
        break;
      case 'dose':
        for (let i = 0; i < 3; i++) this.tone(880, 860, 0.1, 0.14, 'square', i * 0.18, this.fxg, 0, 2400);
        break;
      case 'cellHurt':
        this.tone(520, 380, 0.2, 0.16, 'sine');
        break;
      case 'cellLost':
        this.tone(440, 200, 0.7, 0.24, 'triangle', 0, this.fxg, 0.3);
        this.tone(466, 210, 0.7, 0.16, 'triangle');
        break;
      case 'rescue':
        [0, 4, 7, 11, 14, 19].forEach((n, i) => this.tone(N(36 + n), N(36 + n), 0.5, 0.12, 'triangle', i * 0.06, this.fxg, 0.35));
        break;
      case 'shipHit':
        this.hiss(0.35, 0.7, 800, 120, 0.5);
        this.tone(130, 34, 0.35, 0.6, 'square');
        break;
      case 'dash':
        this.hiss(0.35, 0.4, 500, 4200, 0.8);
        break;
      case 'orb':
        if (this.gate('orb', 120)) this.tone(260, 520, 0.16, 0.08, 'square', 0, this.fxg, 0, 900);
        break;
      case 'gate':
        this.hiss(0.4, 0.3, 3000, 400, 0.7);
        this.tone(N(43), N(43), 0.3, 0.12, 'triangle');
        break;
      case 'bandWarn':
        for (let i = 0; i < 3; i++) this.tone(330, 320, 0.09, 0.16, 'square', i * 0.16, this.fxg, 0, 1400);
        break;
      case 'bandHit':
        this.tone(90, 25, 0.5, 0.7);
        this.hiss(0.4, 0.5, 1600, 200, 0.5);
        break;
      case 'inhale':
        this.hiss(3, 0.32, 200, 1400, 1.2);
        this.tone(48, 86, 3, 0.25, 'sawtooth', 0, this.fxg, 0, 160);
        break;
      case 'exhale':
        this.hiss(1.6, 0.4, 1500, 180, 0.8);
        this.tone(110, 40, 1.4, 0.35, 'sawtooth', 0, this.fxg, 0.2, 260);
        break;
      case 'bossIn':
      case 'phase':
        this.tone(74, 28, 2.4, 0.8, 'sawtooth', 0, this.fxg, 0.4, 300);
        this.tone(110, 41, 2.1, 0.4, 'sawtooth', 0.1, this.fxg, 0.4, 420);
        this.hiss(2, 0.4, 700, 90, 0.5);
        break;
      case 'bossDying':
        for (let i = 0; i < 12; i++) {
          this.hiss(0.5, 0.5, 900, 80, 0.5, i * 0.28);
          this.tone(160 - i * 8, 26, 0.5, 0.5, 'sine', i * 0.28);
        }
        this.tone(60, 900, 4, 0.12, 'sawtooth', 0, this.fxg, 0.3, 700);
        break;
      case 'unlock':
        [0, 7, 12, 16].forEach((n, i) => this.tone(N(31 + n), N(31 + n), 0.5, 0.15, 'sawtooth', i * 0.08, this.fxg, 0.3, 2000));
        break;
      case 'section':
        this.tone(N(12), N(12), 1.8, 0.3, 'sawtooth', 0, this.fxg, 0.3, 380);
        break;
      case 'end':
        this.stopCharge();
        (e.won ? [0, 4, 7, 12, 16, 19, 24] : [7, 3, 0, -5]).forEach((n, i) =>
          this.tone(N(24 + n), N(24 + n), 1.2, 0.16, 'triangle', i * (e.won ? 0.11 : 0.24), this.fxg, 0.35),
        );
        break;
    }
  }
}
