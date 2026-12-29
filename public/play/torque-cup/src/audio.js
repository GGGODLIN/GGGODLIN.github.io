// 聲音全部用 WebAudio 合成：金屬敲擊、馬達、觀眾、配樂。
const N = (m) => 440 * 2 ** ((m - 69) / 12); // MIDI 音高 → 頻率

// 配樂：每首 4 小節一段，chords 是和弦根音與型態，lead 是主旋律（16 分音符一格，null 休止）
const maj = [0, 4, 7], min = [0, 3, 7];
const SONGS = {
  shop: { bpm: 104, swing: 0.14, chords: [[60, maj], [57, min], [65, maj], [67, maj]], bass: [0, null, null, 0, null, null, 7, null, 0, null, null, 12, null, 7, null, null],
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', pluck: [0, null, 2, null, 1, null, 2, 1, null, 0, null, 2, null, 1, 2, null],
    lead: [[76, null, null, 79, null, null, 76, null, 74, null, 72, null, null, null, null, null], [72, null, null, 76, null, null, 72, null, 69, null, 72, null, null, null, 74, null], [77, null, null, 76, null, null, 74, null, 72, null, 69, null, null, null, 72, null], [74, null, null, 79, null, null, 78, null, 79, null, null, null, 74, null, null, null]], vol: 0.5 },
  battle: { bpm: 148, swing: 0, chords: [[57, min], [53, maj], [60, maj], [55, maj]], bass: [0, null, 0, 0, null, 0, null, 0, 0, null, 0, 0, null, 7, 10, 12],
    kick: 'x...x...x...x.x.', snare: '....x.......x..x', hat: '..x...x...x...x.', pluck: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1],
    lead: [[69, null, 72, null, 76, null, null, 74, null, 72, null, 74, 76, null, null, null], [77, null, 76, null, 72, null, null, 69, null, 72, null, 69, 65, null, null, null], [67, null, 72, null, 76, null, null, 79, null, 76, null, 74, 72, null, null, null], [74, null, null, 71, null, 74, null, 79, null, null, 78, null, 79, null, null, null]], vol: 0.55 },
  champ: { bpm: 160, swing: 0, chords: [[52, min], [60, maj], [55, maj], [59, maj]], bass: [0, 0, null, 0, 0, null, 0, 12, 0, 0, null, 0, 7, null, 10, 12],
    kick: 'x..xx...x..xx.x.', snare: '....x.......x.xx', hat: 'x.x.x.x.x.x.x.x.', pluck: [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1],
    lead: [[76, null, null, 79, null, null, 83, null, null, 81, 79, null, 78, null, 76, null], [79, null, null, 76, null, null, 72, null, null, 74, 76, null, 79, null, null, null], [78, null, null, 74, null, null, 79, null, null, 78, 74, null, 71, null, 74, null], [75, null, null, 78, null, null, 83, null, null, null, 81, null, 78, null, 75, null]], vol: 0.55 },
};

export class Audio {
  constructor() { this.ctx = null; this.on = true; this.vol = 0.8; this.song = null; this.step = 0; this.bar = 0; this.nextT = 0; this.last = {}; this.ducked = 1; }
  // 瀏覽器規定要先有使用者操作才能出聲
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC()); this.master = c.createGain(); this.master.gain.value = this.on ? this.vol : 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18; this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master); this.mus = c.createGain(); this.mus.gain.value = 0.34; this.mus.connect(this.master);
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
    // 小房間殘響
    const ir = c.createBuffer(2, c.sampleRate * 0.9, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3.4; } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.2; this.rev.connect(rg); rg.connect(this.master);
    this.crowd(); this.timer = setInterval(() => this.tick(), 60);
  }
  setOn(v) { this.on = v; if (this.ctx) this.master.gain.setTargetAtTime(v ? this.vol : 0, this.ctx.currentTime, 0.03); }
  hush(v) { if (this.ctx) { if (v) this.ctx.suspend(); else this.ctx.resume(); } } // 切到別的分頁就安靜
  // ---------- 發聲元件 ----------
  tone(f0, f1, dur, o = {}) {
    const c = this.ctx, t = (o.at || c.currentTime) + (o.delay || 0), g = c.createGain(), s = c.createOscillator(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + (o.slide || dur));
    const v = o.vol ?? 0.3; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.att || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let out = g;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; } s.connect(g); out.connect(o.bus || this.sfx); if (o.rev) out.connect(this.rev); s.start(t); s.stop(t + dur + 0.03); return s;
  }
  noise(dur, o = {}) {
    const c = this.ctx, t = (o.at || c.currentTime) + (o.delay || 0), s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1; f.frequency.setValueAtTime(o.f || 1200, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    const g = c.createGain(), v = o.vol ?? 0.3; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.att || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(o.bus || this.sfx); if (o.rev) g.connect(this.rev); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  metal(base, dur, vol, o = {}) { for (const [r, v] of [[1, 1], [1.47, 0.7], [2.09, 0.55], [2.56, 0.4], [3.71, 0.28]]) this.tone(base * r, base * r * 0.985, dur * (1.1 - r * 0.13), { type: 'square', vol: vol * v * 0.22, lp: 7000, rev: 1, ...o }); }
  crowd() { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 760; f.Q.value = 0.6; this.cg = c.createGain(); this.cg.gain.value = 0; s.connect(f); f.connect(this.cg); this.cg.connect(this.master); s.start(); }
  crowdLevel(v) { if (this.ctx) this.cg.gain.setTargetAtTime(v * 0.075, this.ctx.currentTime, 0.4); }

  // ---------- 音效 ----------
  play(name, vol = 1, rate = 1) {
    if (!this.ctx || !this.on) return; const now = this.ctx.currentTime; if (now - (this.last[name] || 0) < 0.035) return; this.last[name] = now; const f = SFX[name]; if (f) f(this, vol, rate);
  }

  // ---------- 配樂 ----------
  music(id) { if (this.song === id) return; this.song = id; this.step = 0; this.bar = 0; if (this.ctx) this.nextT = this.ctx.currentTime + 0.12; }
  duck(k) { if (this.ctx) this.mus.gain.setTargetAtTime(0.34 * k, this.ctx.currentTime, 0.12); }
  tick() {
    if (!this.song || !this.on || this.ctx.state !== 'running') { if (this.ctx) this.nextT = this.ctx.currentTime + 0.1; return; }
    const S = SONGS[this.song]; if (!S) return; const d = 60 / S.bpm / 4; if (this.nextT < this.ctx.currentTime - 0.3) this.nextT = this.ctx.currentTime + 0.05;
    while (this.nextT < this.ctx.currentTime + 0.22) { this.note(S, this.step, this.bar, this.nextT + (this.step % 2 ? d * S.swing : 0), d); this.nextT += d; if (++this.step === 16) { this.step = 0; this.bar++; } }
  }
  note(S, i, bar, t, d) {
    const [root, q] = S.chords[bar % 4], b = this.mus, v = S.vol, sec = Math.floor(bar / 4) % 4; // 四段循環：有的段落拿掉主旋律或鼓，才不會膩
    const drums = !(sec === 0 && bar < 4 && this.song === 'shop');
    if (drums && S.kick[i] === 'x') { this.tone(150, 46, 0.2, { at: t, vol: 0.9 * v, bus: b }); this.noise(0.02, { at: t, f: 2600, vol: 0.18 * v, bus: b }); }
    if (drums && S.snare[i] === 'x') { this.noise(0.15, { at: t, f: 1900, q: 0.7, vol: 0.52 * v, bus: b }); this.tone(230, 150, 0.09, { at: t, type: 'triangle', vol: 0.34 * v, bus: b }); }
    if (S.hat[i] === 'x') this.noise(i % 4 === 2 ? 0.07 : 0.03, { at: t, type: 'highpass', f: 7600, vol: 0.13 * v, bus: b });
    const bn = S.bass[i]; if (bn !== null) this.tone(N(root - 24 + bn), N(root - 24 + bn), d * 1.9, { at: t, type: 'triangle', vol: 0.72 * v, bus: b, lp: 900 }), this.tone(N(root - 12 + bn), N(root - 12 + bn), d * 1.1, { at: t, type: 'square', vol: 0.1 * v, bus: b, lp: 700 });
    const p = S.pluck[i]; if (p !== null) { const f = N(root + q[p] + (i % 8 > 4 ? 12 : 0)); this.tone(f, f, 0.2, { at: t, type: 'triangle', vol: 0.24 * v, bus: b, rev: 1 }); this.tone(f * 4, f * 4, 0.05, { at: t, vol: 0.06 * v, bus: b }); }
    const l = sec === 2 ? null : S.lead[bar % 4][i]; if (l !== null && l !== undefined) { const f = N(l + (sec === 3 ? 0 : 0)); let len = 1; while (len < 6 && S.lead[bar % 4][i + len] === null) len++; this.tone(f, f, d * Math.min(4, len) * 1.05, { at: t, type: 'square', vol: 0.15 * v, bus: b, lp: 3200, att: 0.01, rev: 1 }); this.tone(f * 1.004, f * 1.004, d * Math.min(4, len), { at: t, type: 'sawtooth', vol: 0.05 * v, bus: b, lp: 2400, att: 0.012 }); }
  }
}

const SFX = {
  ui: (a, v) => { a.tone(620, 760, 0.05, { type: 'triangle', vol: 0.16 * v }); },
  click: (a, v) => { a.noise(0.025, { f: 3000, q: 2, vol: 0.28 * v }); a.tone(420, 300, 0.05, { type: 'square', vol: 0.09 * v, lp: 2400 }); },
  hover: (a, v) => { a.tone(880, 920, 0.03, { type: 'triangle', vol: 0.05 * v }); },
  grab: (a, v) => { a.tone(300, 420, 0.06, { type: 'triangle', vol: 0.2 * v }); },
  drop: (a, v) => { a.tone(440, 240, 0.08, { type: 'triangle', vol: 0.26 * v }); a.noise(0.03, { f: 1800, vol: 0.2 * v }); },
  equip: (a, v) => { for (let i = 0; i < 3; i++) a.noise(0.03, { f: 2400 + i * 500, q: 3, vol: 0.3 * v, delay: i * 0.055 }); a.metal(520, 0.24, 0.6 * v, { delay: 0.17 }); a.tone(180, 90, 0.12, { vol: 0.5 * v, delay: 0.17 }); },
  nope: (a, v) => { a.tone(210, 170, 0.12, { type: 'square', vol: 0.12 * v, lp: 1200 }); a.tone(170, 130, 0.14, { type: 'square', vol: 0.12 * v, lp: 1200, delay: 0.1 }); },
  start: (a, v) => { a.tone(120, 60, 0.25, { vol: 0.7 * v }); a.metal(330, 0.5, 0.8 * v); a.tone(392, 784, 0.25, { type: 'square', vol: 0.12 * v, lp: 3000 }); },
  horn: (a, v) => { for (const f of [349, 440, 523]) a.tone(f, f, 0.55, { type: 'sawtooth', vol: 0.11 * v, lp: 2600, att: 0.02, rev: 1 }); },
  whoosh: (a, v) => { a.noise(0.2, { f: 500, f1: 2200, q: 1.4, vol: 0.3 * v, att: 0.05 }); },
  hit: (a, v, r) => { a.noise(0.07, { f: 1500 * r, q: 0.8, vol: 0.5 * v }); a.tone(210 * r, 90, 0.1, { type: 'triangle', vol: 0.5 * v }); a.metal(680 * r, 0.1, 0.35 * v); },
  hitBig: (a, v, r) => { a.noise(0.17, { f: 900 * r, q: 0.6, vol: 0.75 * v }); a.tone(170 * r, 44, 0.28, { vol: 0.95 * v }); a.metal(390 * r, 0.32, 0.8 * v); },
  clang: (a, v, r) => { a.metal(960 * r, 0.32, 0.72 * v); a.noise(0.04, { f: 4200, q: 1.5, vol: 0.3 * v }); },
  crack: (a, v) => { for (let i = 0; i < 4; i++) a.noise(0.05, { f: 1400 + i * 700, q: 2.5, vol: 0.34 * v, delay: i * 0.032 }); },
  crush: (a, v) => { a.noise(0.5, { f: 700, f1: 160, q: 0.5, vol: 0.9 * v }); a.tone(120, 34, 0.5, { vol: 1 * v }); a.metal(240, 0.6, 1 * v); },
  quake: (a, v) => { a.tone(96, 30, 0.55, { vol: 1.0 * v }); a.noise(0.4, { type: 'lowpass', f: 420, f1: 90, q: 0.4, vol: 0.9 * v }); },
  boom: (a, v) => { a.noise(0.5, { type: 'lowpass', f: 1600, f1: 140, q: 0.5, vol: 0.9 * v, rev: 1 }); a.tone(140, 36, 0.4, { vol: 0.9 * v }); },
  skill: (a, v) => { a.tone(300, 900, 0.2, { type: 'sawtooth', vol: 0.13 * v, lp: 2600 }); a.noise(0.22, { f: 900, f1: 3200, q: 2, vol: 0.2 * v, att: 0.08 }); },
  stun: (a, v) => { for (let i = 0; i < 4; i++) a.tone(1250 - i * 150, 1100 - i * 150, 0.12, { type: 'triangle', vol: 0.22 * v, delay: i * 0.075 }); },
  interrupt: (a, v) => { a.tone(1500, 180, 0.3, { type: 'square', vol: 0.18 * v, lp: 3600 }); a.metal(520, 0.4, 0.9 * v); },
  charge: (a, v) => { a.tone(90, 420, 1.1, { type: 'sawtooth', vol: 0.16 * v, lp: 1500, att: 0.3 }); for (let i = 0; i < 3; i++) a.tone(880, 880, 0.07, { type: 'square', vol: 0.09 * v, lp: 3000, delay: i * 0.16 }); },
  phase: (a, v) => { a.metal(200, 0.8, 1.1 * v); for (const [i, f] of [392, 494, 587, 784].entries()) a.tone(f, f, 0.42, { type: 'sawtooth', vol: 0.11 * v, lp: 2600, delay: i * 0.09, rev: 1 }); },
  shield: (a, v) => { a.tone(520, 1040, 0.28, { vol: 0.24 * v, rev: 1 }); a.tone(780, 1560, 0.24, { type: 'triangle', vol: 0.1 * v, delay: 0.05 }); },
  repair: (a, v) => { for (const [i, f] of [523, 659, 784, 1047].entries()) a.tone(f, f, 0.16, { type: 'triangle', vol: 0.2 * v, delay: i * 0.055, rev: 1 }); },
  revive: (a, v) => { a.tone(80, 640, 0.6, { type: 'sawtooth', vol: 0.18 * v, lp: 2200 }); for (const [i, f] of [523, 784, 1047].entries()) a.tone(f, f, 0.3, { type: 'square', vol: 0.12 * v, delay: 0.45 + i * 0.08, lp: 3400, rev: 1 }); },
  rev: (a, v) => { a.tone(70, 260, 0.5, { type: 'sawtooth', vol: 0.3 * v, lp: 900, att: 0.05 }); a.tone(74, 268, 0.5, { type: 'square', vol: 0.14 * v, lp: 700, att: 0.05 }); },
  jam: (a, v) => { for (let i = 0; i < 6; i++) a.tone(700 + (i % 2) * 460, 500, 0.05, { type: 'square', vol: 0.12 * v, lp: 4000, delay: i * 0.045 }); },
  squirt: (a, v) => { a.noise(0.28, { f: 2400, f1: 700, q: 2.4, vol: 0.4 * v, att: 0.02 }); a.tone(420, 160, 0.22, { vol: 0.2 * v }); },
  sizzle: (a, v) => { a.noise(0.3, { type: 'highpass', f: 4200, vol: 0.2 * v, att: 0.02 }); },
  cast_fire: (a, v) => { a.noise(0.5, { f: 500, f1: 1300, q: 0.6, vol: 0.6 * v, att: 0.06 }); a.tone(110, 70, 0.4, { type: 'sawtooth', vol: 0.2 * v, lp: 500 }); },
  cast_cold: (a, v) => { for (let i = 0; i < 6; i++) a.tone(1700 + Math.random() * 1500, 1500, 0.13, { vol: 0.09 * v, delay: i * 0.045, rev: 1 }); a.noise(0.4, { type: 'highpass', f: 3600, vol: 0.24 * v, att: 0.05 }); },
  cast_elec: (a, v) => { for (let i = 0; i < 6; i++) a.noise(0.04, { f: 2200 + Math.random() * 3000, q: 3, vol: 0.5 * v, delay: i * 0.034 }); a.tone(1300, 90, 0.24, { type: 'sawtooth', vol: 0.16 * v, lp: 5000 }); },
  cast_wind: (a, v) => { a.noise(0.55, { f: 380, f1: 1500, q: 2.2, vol: 0.55 * v, att: 0.16 }); },
  el_fire: (a, v) => { a.noise(0.22, { f: 900, q: 0.7, vol: 0.5 * v }); a.tone(160, 60, 0.16, { vol: 0.4 * v }); },
  el_cold: (a, v) => { a.metal(1500, 0.18, 0.45 * v); a.noise(0.1, { type: 'highpass', f: 5000, vol: 0.24 * v }); },
  el_elec: (a, v) => { a.noise(0.09, { f: 3400, q: 1.5, vol: 0.55 * v }); a.tone(900, 120, 0.12, { type: 'square', vol: 0.14 * v, lp: 4000 }); },
  el_wind: (a, v) => { a.noise(0.24, { f: 1800, f1: 600, q: 1.6, vol: 0.45 * v }); },
  ko: (a, v) => { a.metal(300, 1.1, 1.2 * v); a.tone(130, 28, 0.9, { vol: 1.1 * v }); a.noise(0.6, { type: 'lowpass', f: 2400, f1: 120, q: 0.4, vol: 0.9 * v, rev: 1 }); },
  cheer: (a, v) => { a.noise(2.4, { f: 1000, q: 0.5, vol: 0.4 * v, att: 0.35 }); a.noise(2.0, { f: 2200, q: 0.8, vol: 0.18 * v, att: 0.5 }); },
  aww: (a, v) => { a.noise(1.4, { f: 620, f1: 320, q: 0.8, vol: 0.34 * v, att: 0.2 }); },
  win: (a, v) => { [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.34], [784, 0.5], [1047, 0.6]].forEach(([f, d]) => { a.tone(f, f, d > 0.55 ? 0.7 : 0.18, { type: 'square', vol: 0.14 * v, lp: 3400, delay: d, rev: 1 }); a.tone(f / 2, f / 2, d > 0.55 ? 0.7 : 0.2, { type: 'triangle', vol: 0.22 * v, delay: d }); }); },
  lose: (a, v) => { [[392, 0], [349, 0.2], [311, 0.4], [262, 0.62]].forEach(([f, d]) => { a.tone(f, f * (d > 0.6 ? 0.92 : 1), d > 0.6 ? 0.8 : 0.22, { type: 'triangle', vol: 0.26 * v, delay: d, rev: 1 }); a.tone(f, f * (d > 0.6 ? 0.92 : 1), d > 0.6 ? 0.8 : 0.22, { type: 'square', vol: 0.05 * v, lp: 1500, delay: d }); }); },
  prize: (a, v) => { [[784, 0], [988, 0.08], [1175, 0.16], [1568, 0.24]].forEach(([f, d]) => a.tone(f, f, 0.32, { type: 'triangle', vol: 0.22 * v, delay: d, rev: 1 })); a.noise(0.12, { type: 'highpass', f: 6000, vol: 0.14 * v, delay: 0.24 }); },
  stamp: (a, v) => { a.tone(150, 52, 0.18, { vol: 0.9 * v }); a.noise(0.06, { f: 900, q: 0.7, vol: 0.55 * v }); },
};
