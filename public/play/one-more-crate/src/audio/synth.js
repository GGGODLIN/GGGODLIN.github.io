// 所有聲音都在這裡用算式產生，回傳單聲道波形。純函式，不碰 WebAudio，能在 Node 裡檢查音量。
export const SR = 32000;
const TAU = Math.PI * 2;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const glide = (a, b, t) => a * (b / a) ** Math.min(1, Math.max(0, t));
/** 折線：pts 為 [時間, 值]。 */
const line = (pts, t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; };

class Filter {
  constructor() { this.a = 0; this.b = 0; }
  run(x, f, q = 0.8) { const g = Math.tan(Math.PI * Math.min(0.45, f / SR)), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2, v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1 * k; this.hp = x - k * v1 - v2; return this; }
}

class Mix {
  constructor(sec, seed = 1) { this.d = new Float32Array(Math.ceil(sec * SR)); this.r = rng(seed); }
  add(at, dur, fn) { const s = Math.floor(at * SR), n = Math.min(this.d.length - s, Math.ceil(dur * SR)); for (let i = 0; i < n; i++) this.d[s + i] += fn(i / SR, i); return this; }
  /** 濾過的雜訊：f 可以是數字或 [[t,f]…]，env 同。 */
  noise(at, dur, { f = 1000, q = 0.8, kind = 'bp', env, g = 1 }) { const F = new Filter(), r = this.r; return this.add(at, dur, (t) => { F.run(r() * 2 - 1, typeof f === 'number' ? f : line(f, t), q); return F[kind] * (typeof env === 'number' ? Math.exp(-t / env) : line(env, t)) * g; }); }
  /** 往下掉的低頻，打擊的重量。 */
  thump(at, f0, f1, dur, g = 1, drop = 0.05) { let ph = 0; return this.add(at, dur, (t) => { ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t / drop))) / SR; return Math.sin(ph) * Math.exp((-t * 4.6) / dur) * Math.min(1, t * 900) * g; }); }
  /** 一組不成整數比的共鳴：金屬、石頭、木頭。 */
  modes(at, list, g = 1) {
    const d = this.d, s = Math.floor(at * SR);
    for (const [f, tau, a = 1] of list) {
      // 衰減的正弦用兩項遞推算，比逐點呼叫 sin 和 exp 快十幾倍
      const p = this.r() * 0.6, n = Math.min(d.length - s, Math.ceil(tau * 7 * SR)), w = (TAU * f) / SR, r = Math.exp(-1 / (tau * SR)), k1 = 2 * r * Math.cos(w), k2 = r * r; let y1 = Math.sin(p - w) / r, y2 = Math.sin(p - 2 * w) / (r * r);
      for (let i = 0; i < n; i++) { const y = k1 * y1 - k2 * y2; y2 = y1; y1 = y; d[s + i] += y * a * g * (i < 21 ? i / 21 : 1); }
    }
    return this;
  }
  ping(at, f, tau, g = 1) { return this.modes(at, [[f, tau, 1], [f * 2.01, tau * 0.6, 0.32], [f * 3.02, tau * 0.35, 0.14]], g); }
  /** 撥弦（Karplus–Strong）。 */
  pluck(at, f, dur, g = 1, bright = 0.5) { const n = Math.max(2, Math.round(SR / f)), b = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { lp += (this.r() * 2 - 1 - lp) * (0.25 + bright * 0.7); b[i] = lp; } let k = 0, prev = 0; const damp = 0.996 ** (440 / f + 0.4); return this.add(at, dur, (t) => { const v = b[k]; const nx = (v + prev) * 0.5 * damp; prev = v; b[k] = nx; k = (k + 1) % n; return v * g * Math.min(1, (dur - t) * 18); }); }
  drive(k) { const n = Math.tanh(k); for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k) / n; return this; }
  done(peak = 0.8) { let m = 0; const d = this.d; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); const k = m > 0 ? peak / m : 0, e = Math.min(d.length, 220); for (let i = 0; i < d.length; i++) d[i] *= k * (i < 20 ? i / 20 : 1); for (let i = 0; i < e; i++) d[d.length - 1 - i] *= i / e; return d; }
}
const M = (sec, seed) => new Mix(sec, seed);
/** 敲在大鐵板上的共鳴：貨櫃、甲板、保險箱。 */
const plate = (f, k = 1) => [[f, 0.5 * k, 1], [f * 1.59, 0.42 * k, 0.7], [f * 2.41, 0.3 * k, 0.55], [f * 3.27, 0.22 * k, 0.4], [f * 4.4, 0.15 * k, 0.28], [f * 6.1, 0.09 * k, 0.18]];
const PENTA = [0, 2, 4, 7, 9];
const deg = (root, d) => root * 2 ** ((PENTA[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5)) / 12);

/** 名稱 → 波形。第二個值是播放音量，已照聽感排過大小。 */
export const SOUNDS = {
  swing: [() => M(0.24, 3).noise(0, 0.24, { f: [[0, 420], [0.1, 1700], [0.24, 520]], q: 1.2, env: [[0, 0], [0.09, 1], [0.24, 0]] }).done(0.6), 0.26],
  swingBig: [() => M(0.34, 4).noise(0, 0.34, { f: [[0, 240], [0.15, 1000], [0.34, 260]], q: 1.1, env: [[0, 0], [0.14, 1], [0.34, 0]] }).done(0.7), 0.36],
  thrust: [() => M(0.2, 5).noise(0, 0.2, { f: [[0, 900], [0.08, 3200], [0.2, 1200]], q: 1.6, env: [[0, 0], [0.06, 1], [0.2, 0]] }).done(0.6), 0.24],
  hit: [() => M(0.26, 6).thump(0, 210, 72, 0.17, 1).noise(0, 0.07, { f: 1900, q: 0.7, env: 0.016, g: 1.5 }).noise(0, 0.16, { f: 480, kind: 'lp', env: 0.04, g: 0.9 }).drive(1.6).done(0.85), 0.42],
  hitShell: [() => M(0.26, 7).thump(0, 190, 80, 0.14, 0.9).modes(0, [[1180, 0.022, 0.6], [2140, 0.015, 0.5], [3350, 0.01, 0.4]]).noise(0, 0.06, { f: 3000, q: 1.4, env: 0.012, g: 1.3 }).noise(0.018, 0.05, { f: 2300, q: 2, env: 0.01, g: 0.8 }).drive(1.4).done(0.85), 0.42],
  crit: [() => M(0.6, 9).thump(0, 240, 52, 0.34, 1.2, 0.07).noise(0, 0.1, { f: 1500, q: 0.6, env: 0.024, g: 1.7 }).modes(0.004, [[2110, 0.13, 0.2], [3170, 0.1, 0.16], [4480, 0.07, 0.12], [6230, 0.05, 0.08]]).drive(1.9).done(0.95), 0.52],
  bash: [() => M(0.7, 10).thump(0, 170, 46, 0.4, 1.2, 0.08).modes(0, [[410, 0.16, 0.5], [1090, 0.12, 0.35], [1730, 0.1, 0.25], [2590, 0.07, 0.18]]).noise(0, 0.12, { f: 1200, q: 0.5, env: 0.03, g: 1.6 }).drive(1.8).done(0.95), 0.6],
  heavy: [() => M(1.1, 11).thump(0, 130, 34, 0.8, 1.4, 0.12).noise(0, 0.5, { f: [[0, 1600], [0.5, 180]], kind: 'lp', env: 0.12, g: 1.7 }).noise(0.06, 0.7, { f: 900, q: 0.7, env: 0.17, g: 0.4 }).drive(2.2).done(0.98), 0.7],
  block: [() => M(0.5, 12).modes(0, [[415, 0.09, 0.5], [1090, 0.14, 0.5], [1730, 0.12, 0.4], [2590, 0.09, 0.3], [3340, 0.06, 0.2]]).noise(0, 0.04, { f: 2600, q: 0.7, env: 0.008, g: 1 }).thump(0, 180, 90, 0.1, 0.5).done(0.8), 0.4],
  parry: [() => M(0.42, 13).modes(0, [[1560, 0.09, 0.5], [2390, 0.1, 0.45], [3760, 0.07, 0.3], [5210, 0.05, 0.2]]).noise(0, 0.03, { f: 5000, q: 0.7, env: 0.006, g: 0.9 }).done(0.75), 0.34],
  hurt: [() => M(0.42, 14).thump(0, 150, 44, 0.32, 1.3, 0.06).noise(0, 0.12, { f: 700, kind: 'lp', env: 0.035, g: 1.8 }).modes(0, [[196, 0.07, 0.3], [277, 0.06, 0.25]]).drive(2.4).done(0.95), 0.62],
  roll: [() => M(0.32, 15).noise(0, 0.32, { f: [[0, 260], [0.12, 900], [0.32, 240]], q: 0.7, env: [[0, 0], [0.08, 1], [0.32, 0]] }).done(0.6), 0.34],
  dodge: [() => M(0.6, 16).modes(0, [[1318, 0.16, 0.6], [1976, 0.14, 0.45], [2637, 0.1, 0.3]]).noise(0, 0.25, { f: 5200, q: 0.8, env: 0.07, g: 0.3 }).done(0.6), 0.2],
  kill: [() => M(0.42, 17).noise(0, 0.36, { f: [[0, 1300], [0.36, 180]], kind: 'lp', env: 0.1, g: 1.6 }).thump(0, 130, 42, 0.26, 0.9).noise(0.02, 0.2, { f: 3400, q: 1.5, env: 0.04, g: 0.35 }).drive(1.3).done(0.85), 0.42],
  // 打到鐵殼、重機具
  hitSteel: [() => M(0.42, 8).thump(0, 150, 58, 0.2, 1).modes(0, [[392, 0.07, 0.6], [943, 0.06, 0.5], [1720, 0.045, 0.35], [2890, 0.03, 0.22]]).noise(0, 0.07, { f: 1700, q: 0.6, env: 0.014, g: 1.5 }).drive(1.5).done(0.85), 0.46],
  // 連續打倒的那一聲，一隻比一隻高
  chain: [() => M(0.5, 18).ping(0, 1046.5, 0.12, 0.8).modes(0, [[2793, 0.05, 0.3], [4186, 0.03, 0.16]]).done(0.6), 0.15],
  // 掉寶：品質越高，鐵琴的音越多越亮
  drop1: [() => M(0.8, 20).ping(0, deg(784, 0), 0.14, 0.8).ping(0.09, deg(784, 2), 0.18, 0.8).done(0.6), 0.27],
  drop2: [() => { const m = M(1.2, 21); [0, 2, 3].forEach((d, i) => m.ping(i * 0.08, deg(784, d), 0.2, 0.8)); return m.done(0.65); }, 0.32],
  drop3: [() => { const m = M(1.8, 22).modes(0, plate(196, 0.8), 0.4); [0, 2, 3, 5].forEach((d, i) => m.ping(0.04 + i * 0.08, deg(784, d), 0.28, 0.75)); return m.noise(0.1, 1.4, { f: 6800, q: 0.9, env: [[0, 0], [0.12, 0.14], [1.4, 0]] }).done(0.75); }, 0.42],
  drop4: [() => { const m = M(2.8, 23).modes(0, plate(131, 1.4), 0.6).thump(0, 120, 40, 0.5, 0.8); [0, 2, 3, 5, 7, 8, 10].forEach((d, i) => m.ping(0.05 + i * 0.08, deg(784, d), 0.36, 0.7)); return m.noise(0.1, 2.2, { f: 7000, q: 0.8, env: [[0, 0], [0.3, 0.2], [2.2, 0]] }).done(0.85); }, 0.55],
  drop0: [() => M(0.2, 19).modes(0, [[620, 0.028, 0.8], [980, 0.02, 0.5]]).noise(0, 0.03, { f: 1500, q: 0.8, env: 0.007, g: 0.6 }).done(0.6), 0.24],
  pickup: [() => M(0.3, 24).pluck(0, 392, 0.26, 0.9, 0.3).noise(0, 0.08, { f: 2600, q: 0.7, env: 0.02, g: 0.3 }).done(0.6), 0.26],
  equip: [() => M(0.9, 25).noise(0, 0.16, { f: [[0, 2200], [0.14, 5200]], q: 3.4, env: [[0, 0], [0.1, 1], [0.16, 0]], g: 0.8 }).modes(0.13, [[880, 0.2, 0.5], [1320, 0.18, 0.4], [2217, 0.12, 0.25], [3322, 0.08, 0.16]]).thump(0.13, 200, 80, 0.14, 0.7).done(0.8), 0.42],
  salvage: [() => { const m = M(0.6, 26); for (let i = 0; i < 7; i++) m.noise(i * 0.032 + m.r() * 0.02, 0.05, { f: 700 + m.r() * 2200, q: 1.6, env: 0.01, g: 1 }); for (let i = 0; i < 4; i++) m.ping(0.16 + i * 0.05, 1568 * 2 ** (i / 6), 0.07, 0.3); return m.done(0.7); }, 0.32],
  forge: [() => { const m = M(1.1, 27); for (const at of [0, 0.2]) m.modes(at, [[1890, 0.16, 0.5], [2870, 0.13, 0.4], [4210, 0.08, 0.26], [5930, 0.05, 0.16]]).noise(at, 0.04, { f: 3400, q: 0.6, env: 0.008, g: 1.2 }).thump(at, 260, 110, 0.1, 0.8); return m.done(0.8); }, 0.38],
  part: [() => M(0.3, 28).modes(0, [[2093, 0.05, 0.8], [3310, 0.035, 0.5], [5230, 0.02, 0.25]]).done(0.5), 0.13],
  water: [() => { const m = M(0.8, 30); [0, 0.13, 0.27].forEach((at, i) => { let ph = 0; m.add(at, 0.1, (t) => { ph += (TAU * glide(210 + i * 30, 470 + i * 60, t / 0.09)) / SR; return Math.sin(ph) * Math.sin(Math.min(1, t / 0.1) * Math.PI); }); }); return m.noise(0, 0.5, { f: 1500, q: 1.4, env: [[0, 0], [0.05, 0.16], [0.5, 0]] }).done(0.7); }, 0.34],
  // 翻箱：手在裡面撥、一層鐵扣彈開、整箱見底
  rummage: [() => { const m = M(0.3, 70); for (let i = 0; i < 5; i++) m.noise(m.r() * 0.18, 0.07, { f: 500 + m.r() * 2400, q: 1.5, env: 0.018, g: 0.5 + m.r() * 0.6 }); return m.modes(m.r() * 0.1, [[620 + m.r() * 500, 0.02, 0.5], [1500, 0.012, 0.3]]).done(0.6); }, 0.2],
  latch: [() => M(0.8, 71).noise(0, 0.03, { f: 3000, q: 0.8, env: 0.006, g: 1.2 }).modes(0.0, [[1240, 0.03, 0.6], [2380, 0.02, 0.4]]).modes(0.07, plate(233, 0.45), 0.9).thump(0.07, 170, 62, 0.2, 1).noise(0.07, 0.28, { f: [[0, 1800], [0.28, 500]], q: 0.8, env: 0.07, g: 0.6 }).drive(1.3).done(0.85), 0.5],
  vault: [() => { const m = M(3, 72); for (let i = 0; i < 4; i++) m.modes(i * 0.11, [[1500 - i * 140, 0.03, 0.6], [2900, 0.02, 0.3]]); m.thump(0.5, 110, 34, 0.7, 1.4).modes(0.5, plate(98, 1.6), 0.8); [0, 2, 3, 5, 7, 8, 10, 12].forEach((d, i) => m.ping(0.62 + i * 0.07, deg(784, d), 0.4, 0.5)); return m.done(0.9); }, 0.6],
  smash: [() => { const m = M(0.6, 53).thump(0, 170, 70, 0.14, 0.8).noise(0, 0.12, { f: 1300, q: 0.6, env: 0.03, g: 1.6 }); for (let i = 0; i < 9; i++) m.modes(0.03 + m.r() * 0.26, [[380 + m.r() * 900, 0.018, 0.4]]); return m.done(0.8); }, 0.36],
  bag: [() => M(0.34, 73).noise(0, 0.26, { f: [[0, 1200], [0.24, 4200]], q: 2.6, env: [[0, 0], [0.04, 0.8], [0.24, 0.9], [0.26, 0]] }).modes(0.25, [[1900, 0.02, 0.4]]).done(0.5), 0.22],
  // 吉普車：發動、催油門開走
  crank: [() => { const m = M(1.3, 74), F = new Filter(); let ph = 0; m.add(0, 1.25, (t) => { const f = t < 0.7 ? 11 : 11 + (t - 0.7) * 60; ph += f / SR; const k = Math.exp(-((ph % 1) * 7)); F.run((m.r() * 2 - 1) * k, 420 + (t > 0.7 ? 500 : 0), 1.2); return F.lp * 2 * Math.min(1, (1.25 - t) * 8); }); return m.modes(0, [[196, 0.05, 0.4]]).drive(1.6).done(0.8); }, 0.4],
  engine: [() => { const m = M(4.6, 75), F = new Filter(); let ph = 0; m.add(0, 4.5, (t) => { const f = line([[0, 26], [0.45, 60], [0.9, 40], [1.9, 76], [2.2, 54], [4.5, 88]], t); ph += f / SR; const x = ph % 1, s = Math.exp(-x * 5) * Math.sin(x * 30) + ((ph * 0.5) % 1 < 0.5 ? 0.25 : -0.25) + (m.r() * 2 - 1) * 0.28; F.run(s, 260 + f * 9, 0.9); return F.lp * line([[0, 0.3], [0.3, 1], [2.4, 0.85], [4.5, 0]], t); }); return m.drive(1.9).done(0.9); }, 0.36],
  // 船笛：沙暴的警告
  horn: [() => { const m = M(3.2, 76), F = new Filter(); const p = [0, 0, 0]; m.add(0, 3, (t) => { let v = 0; [98, 147.4, 196.6].forEach((f, i) => { p[i] += f / SR; v += ((p[i] % 1) * 2 - 1) * [1, 0.6, 0.35][i]; }); F.run(v, line([[0, 200], [0.3, 760], [2.2, 620], [3, 180]], t), 0.8); return F.lp * line([[0, 0], [0.18, 1], [2.2, 0.9], [3, 0]], t); }); return m.drive(1.4).done(0.9); }, 0.32],
  // 動物叫
  howl: [() => { const m = M(1.7, 77); let p = 0; m.add(0, 1.6, (t) => { p += (TAU * line([[0, 330], [0.3, 640], [1.0, 600], [1.6, 360]], t) * (1 + 0.012 * Math.sin(t * 34))) / SR; return (Math.sin(p) + 0.35 * Math.sin(p * 2) + 0.15 * Math.sin(p * 3)) * line([[0, 0], [0.2, 1], [1.1, 0.8], [1.6, 0]], t); }); return m.noise(0, 1.4, { f: 1200, q: 0.9, env: [[0, 0], [0.2, 0.1], [1.4, 0]] }).drive(1.3).done(0.7); }, 0.26],
  yap: [() => { const m = M(0.24, 78); let p = 0; m.add(0, 0.17, (t) => { p += (TAU * line([[0, 520], [0.04, 980], [0.17, 420]], t)) / SR; return (Math.sin(p) + 0.5 * Math.sin(p * 2.02)) * Math.sin(Math.min(1, t / 0.17) * Math.PI); }); return m.noise(0, 0.14, { f: 1700, q: 1, env: 0.04, g: 0.5 }).drive(1.5).done(0.7); }, 0.2],
  groan: [() => { const m = M(1.6, 79), F = new Filter(); let p = 0; m.add(0, 1.5, (t) => { p += (62 + 34 * Math.sin(t * 5.2) + t * 26) / SR; F.run((p % 1) * 2 - 1, 520 + 260 * Math.sin(t * 7), 5); return F.bp * line([[0, 0], [0.2, 1], [1.1, 0.7], [1.5, 0]], t); }); return m.modes(0.05, plate(82, 1.3), 0.5).drive(1.6).done(0.85); }, 0.5],
  potion: [() => { const m = M(1.1, 29); [0, 0.1, 0.2].forEach((at, i) => { let ph = 0; m.add(at, 0.075, (t) => { ph += (TAU * glide(260 + i * 60, 560 + i * 90, t / 0.07)) / SR; return Math.sin(ph) * Math.sin(Math.min(1, t / 0.075) * Math.PI) * 0.9; }); }); [0, 2, 3, 5].forEach((d, i) => m.ping(0.26 + i * 0.06, deg(659, d), 0.22, 0.4)); return m.done(0.7); }, 0.36],
  windup: [() => { const m = M(0.6, 31), F = new Filter(); let ph = 0; m.add(0, 0.6, (t) => { ph += glide(58, 128, t / 0.6) / SR; F.run((ph % 1) * 2 - 1, 240 + t * 700, 1.1); return F.lp * Math.min(1, t * 3) * Math.min(1, (0.6 - t) * 14); }); return m.noise(0, 0.6, { f: [[0, 200], [0.6, 900]], q: 1.4, env: [[0, 0], [0.5, 0.5], [0.6, 0]] }).done(0.7); }, 0.22],
  shoot: [() => { const m = M(0.4, 32); let ph = 0; m.add(0, 0.3, (t) => { ph += (TAU * glide(880, 290, t / 0.25)) / SR; return (Math.sin(ph) + 0.4 * Math.sin(ph * 2.7)) * Math.exp(-t / 0.07) * Math.min(1, t * 200); }); return m.noise(0, 0.2, { f: 2100, q: 1.2, env: 0.05, g: 0.5 }).done(0.6); }, 0.2],
  burst: [() => M(0.45, 33).noise(0, 0.4, { f: [[0, 2400], [0.4, 220]], kind: 'lp', env: 0.08, g: 1.6 }).thump(0, 140, 50, 0.24, 0.9).drive(1.5).done(0.85), 0.36],
  slam: [() => { const m = M(1.2, 34).thump(0, 105, 31, 0.9, 1.5, 0.1).noise(0, 0.6, { f: [[0, 1100], [0.6, 110]], kind: 'lp', env: 0.14, g: 1.8 }); for (let i = 0; i < 9; i++) m.noise(0.08 + m.r() * 0.45, 0.05, { f: 900 + m.r() * 1800, q: 2, env: 0.012, g: 0.4 }); return m.drive(2.2).done(0.96); }, 0.6],
  whoosh: [() => M(0.8, 35).noise(0, 0.8, { f: [[0, 160], [0.25, 1100], [0.8, 180]], q: 0.8, env: [[0, 0], [0.22, 1], [0.8, 0]] }).done(0.85), 0.55],
  level: [() => { const m = M(2, 39); [0, 2, 3, 5, 7].forEach((d, i) => m.pluck(i * 0.07, deg(523.3, d), 1.0, 0.7, 0.7).ping(i * 0.075, deg(1046.5, d), 0.2, 0.18)); return m.done(0.75); }, 0.42],
  unlock: [() => { const m = M(2.2, 40); [0, 2, 3, 5].forEach((d, i) => m.pluck(i * 0.09, deg(440, d), 1.4, 0.8, 0.7).ping(i * 0.09, deg(880, d), 0.2, 0.2)); return m.done(0.8); }, 0.42],
  death: [() => M(2.8, 46).noise(0, 0.8, { f: [[0, 1900], [0.8, 120]], kind: 'lp', env: 0.2, g: 1.3 }).thump(0.05, 100, 30, 0.8, 1.1).modes(0.3, plate(73, 2), 0.7).done(0.85), 0.55],
  start: [() => { const m = M(1.4, 48).thump(0, 160, 60, 0.2, 0.9).modes(0, plate(294, 0.6), 0.4); [0, 2, 5].forEach((d, i) => m.pluck(0.02 + i * 0.05, deg(392, d), 0.9, 0.7, 0.7)); return m.done(0.8); }, 0.4],
  tick: [() => M(0.08, 47).modes(0, [[1500, 0.012, 0.8], [2600, 0.007, 0.4]]).done(0.5), 0.16],
  deny: [() => M(0.2, 49).modes(0, [[196, 0.03, 0.8], [277, 0.02, 0.5]]).modes(0.075, [[165, 0.03, 0.8], [233, 0.02, 0.5]]).done(0.6), 0.24],
  stepSand: [() => M(0.15, 50).noise(0, 0.14, { f: [[0, 900], [0.14, 380]], q: 0.6, env: [[0, 0], [0.02, 1], [0.14, 0]] }).done(0.5), 0.1],
  stepMetal: [() => M(0.2, 51).modes(0, [[212, 0.035, 0.8], [471, 0.03, 0.5], [890, 0.018, 0.3]]).noise(0, 0.03, { f: 1500, q: 0.8, env: 0.007, g: 0.5 }).done(0.5), 0.12],
  stun: [() => { const m = M(0.8, 54); [0, 0.1, 0.2].forEach((at, i) => m.ping(at, [1760, 1480, 1976][i], 0.12, 0.5)); return m.done(0.5); }, 0.18],
  // 樂器：吉他、低音、油桶、鐵管、沙鈴，都是營地裡撿得到的東西
  mGtr: [() => M(2.0, 60).pluck(0, 196, 2.0, 1, 0.8).noise(0, 0.02, { f: 3200, q: 0.8, env: 0.004, g: 0.25 }).done(0.7), 1],
  mGtrHi: [() => M(1.4, 61).pluck(0, 392, 1.4, 1, 0.75).done(0.6), 1],
  mBass: [() => M(1.2, 62).pluck(0, 98, 1.2, 1, 0.12).thump(0, 98, 98, 0.5, 0.7).done(0.85), 1],
  mDrum: [() => M(0.8, 63).thump(0, 150, 58, 0.5, 1.4, 0.05).modes(0, [[186, 0.12, 0.3], [327, 0.08, 0.22], [540, 0.05, 0.12]]).noise(0, 0.04, { f: 1200, kind: 'lp', env: 0.01, g: 0.8 }).drive(1.4).done(0.9), 1],
  mTin: [() => M(0.3, 64).modes(0, [[830, 0.03, 0.7], [1390, 0.026, 0.55], [2470, 0.018, 0.35]]).noise(0, 0.12, { f: 3400, q: 0.7, env: 0.03, g: 0.9 }).done(0.7), 1],
  mPipe: [() => M(1.1, 65).modes(0, [[784, 0.22, 0.8], [2160, 0.12, 0.35], [4230, 0.06, 0.15]]).done(0.5), 1],
  mShake: [() => M(0.12, 67).noise(0, 0.12, { f: 6400, q: 0.8, env: [[0, 0], [0.03, 1], [0.12, 0]] }).done(0.4), 1],
};

/** 殘響用的脈衝。 */
export function impulse(sec = 2.6, seed = 9, sr = SR) { const n = Math.ceil(sec * sr), r = rng(seed), d = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (r() * 2 - 1 - lp) * (0.55 - 0.42 * t); d[i] = lp * (1 - t) ** 2.6 * Math.min(1, i / 260); } return d; }
