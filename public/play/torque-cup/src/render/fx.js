// 粒子系統。每種效果都是玩具感的實心小物件：煙團、螺帽、火花、油漆、紙片。
import { rgb } from './geo.js';
import { TAU, lerp, clamp } from './math.js';

export const FX = { puff: 0, ball: 1, spark: 2, paper: 3, star: 4, ring: 5, drop: 6, bolt: 7, snow: 8, heat: 9, plus: 10, cross: 11, boom: 12 };
const MAX = 1400;
const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
const sph = (k = 1) => { const a = R() * TAU, y = rr(-1, 1), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r * k, y * k, Math.sin(a) * r * k]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export class Fx {
  constructor() { this.list = []; this.t = 0; this.fade = 1; }
  get count() { return this.list.length; }
  clear() { this.list.length = 0; }
  // type, p 位置, v 速度, g 重力, drag 阻力, s [起,迄] 尺寸, c [起,迄] 色, a [起,迄] 透明, life, rot, spin, floor 會落地, delay
  add(o) {
    if (this.list.length >= MAX) return null;
    const c = Array.isArray(o.c) ? o.c : [o.c, o.c], s = Array.isArray(o.s) ? o.s : [o.s, o.s], a = o.a === undefined ? [1, 1] : Array.isArray(o.a) ? o.a : [o.a, 0];
    const q = { type: o.type, x: o.p[0], y: o.p[1], z: o.p[2], vx: 0, vy: 0, vz: 0, g: o.g || 0, drag: o.drag || 0, s0: s[0], s1: s[1], c0: rgb(c[0]), c1: rgb(c[1]), a0: a[0], a1: a[1], life: o.life || 0.5, age: -(o.delay || 0), rot: o.rot ?? 0, spin: o.spin || 0, flip: R() * 6, flipV: o.flip || 0, floor: o.floor ?? null, st: o.stretch ?? 0.06, ease: o.ease || 0, dir: o.dir || null, follow: o.follow || null };
    if (o.v) { q.vx = o.v[0]; q.vy = o.v[1]; q.vz = o.v[2]; }
    this.list.push(q); return q;
  }
  update(dt) {
    this.t += dt; let n = 0; const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.age += dt;
      if (p.age >= p.life) continue;
      if (p.age > 0) {
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; p.flip += p.flipV * dt;
        if (p.floor !== null && p.y < p.floor && p.vy < 0) { p.y = p.floor; p.vy *= -0.42; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (Math.abs(p.vy) < 0.5) { p.vy = 0; p.g = 0; p.spin = 0; p.flipV *= 0.1; } }
      }
      L[n++] = p;
    }
    L.length = n;
  }
  fill(D, eye) {
    const L = this.list; let n = 0;
    for (const p of L) p.d = (p.x - eye[0]) ** 2 + (p.y - eye[1]) ** 2 + (p.z - eye[2]) ** 2;
    L.sort((a, b) => b.d - a.d);
    for (const p of L) {
      if (p.age < 0) continue;
      const u = p.age / p.life, e = p.ease ? 1 - (1 - u) ** p.ease : u, o = n * 16;
      let s = lerp(p.s0, p.s1, e); if (p.type === FX.puff || p.type === FX.ball) s *= Math.min(1, p.age * 14 + 0.25);
      D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = s;
      if (p.dir) { D[o + 4] = p.dir[0]; D[o + 5] = p.dir[1]; D[o + 6] = p.dir[2]; } else { D[o + 4] = p.vx || 0.001; D[o + 5] = p.vy; D[o + 6] = p.vz; }
      const a = p.type === FX.puff ? p.a0 * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45) : lerp(p.a0, p.a1, u * u);
      for (let k = 0; k < 3; k++) D[o + 8 + k] = lerp(p.c0[k], p.c1[k], u) / 255;
      D[o + 11] = clamp(a) * this.fade;
      D[o + 12] = p.type; D[o + 13] = p.type === FX.ring ? lerp(0.78, 0.96, u) : p.st; D[o + 14] = p.rot; D[o + 15] = p.flip;
      n++;
    }
    return n;
  }

  // ---------- 組合效果 ----------
  hit(p, dir, k = 1, col = '#ffd84a') {
    this.add({ type: FX.boom, p, s: [0.12 * k, 0.5 * k], c: [col, '#ffffff'], a: [1, 0], life: 0.17, rot: R() * TAU, ease: 3 });
    this.add({ type: FX.ring, p, s: [0.1 * k, 0.72 * k], c: '#ffffff', a: [0.9, 0], life: 0.24, ease: 3 });
    for (let i = 0; i < 5 + k * 6; i++) { const v = sph(rr(2, 5) * (0.7 + k * 0.4)); v[0] += dir * 2.4 * k; v[1] += 1.2; this.add({ type: FX.spark, p, v, g: 7, drag: 2.4, s: [0.028, 0.006], c: ['#fff3b0', col], life: rr(0.18, 0.42), stretch: 0.05 }); }
  }
  nuts(p, n, dir = 0) { for (let i = 0; i < n; i++) { const v = sph(rr(1.4, 3.6)); v[0] += dir * 1.5; v[1] = Math.abs(v[1]) + 2; this.add({ type: FX.ball, p, v, g: 11, s: rr(0.035, 0.07), c: pick(['#c3cbd6', '#ffc226', '#8b94a5', '#e8412f']), life: rr(0.9, 1.6), floor: 0.05, a: [1, 0.9] }); } }
  smoke(p, n, col = '#f4f1ea', k = 1, up = 0.8) { for (let i = 0; i < n; i++) { const v = sph(0.7 * k); v[1] = Math.abs(v[1]) * 0.6 + up * rr(0.6, 1.4); this.add({ type: FX.puff, p: add(p, sph(0.16 * k)), v, drag: 1.6, s: [0.1 * k, rr(0.26, 0.44) * k], c: [col, '#ffffff'], life: rr(0.5, 1.1), ease: 2 }); } }
  dust(x, z, k = 1, y = 0.06) { for (let i = 0; i < 9 + 5 * k; i++) { const a = R() * TAU, s = rr(1.2, 2.6) * k; this.add({ type: FX.puff, p: [x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2], v: [Math.cos(a) * s, rr(0.2, 0.8), Math.sin(a) * s], drag: 3.4, s: [0.09, rr(0.2, 0.34) * k], c: ['#fbf4e2', '#ffffff'], life: rr(0.4, 0.75), ease: 2 }); } }
  quake(x, z, k = 1) { this.dust(x, z, 1.5 * k); for (let i = 0; i < 3; i++) this.add({ type: FX.ring, p: [x, 0.25, z], s: [0.3, 2.4 * k + i * 0.5], c: ['#ffffff', '#ffe9a8'], a: [0.85, 0], life: 0.42 + i * 0.1, ease: 3, delay: i * 0.05 }); }
  clank(p) { for (let i = 0; i < 11; i++) { const v = sph(rr(2, 4.5)); v[1] += 1; this.add({ type: FX.spark, p, v, g: 6, drag: 2, s: [0.024, 0.006], c: ['#ffffff', '#ffc226'], life: rr(0.16, 0.34), stretch: 0.05 }); } this.add({ type: FX.star, p, s: [0.08, 0.4], c: '#ffffff', a: [1, 0], life: 0.2, rot: R() * 2, ease: 3 }); }
  oil(p, n = 6) { for (let i = 0; i < n; i++) { const v = sph(rr(0.6, 1.9)); v[1] = Math.abs(v[1]) + 0.6; this.add({ type: FX.drop, p, v, g: 9, s: rr(0.05, 0.095), c: '#2c2f3e', life: rr(0.5, 0.9), floor: 0.03, a: [1, 0.8] }); } }
  acid(p, n = 8, k = 1) { for (let i = 0; i < n; i++) { const v = sph(rr(0.6, 2) * k); v[1] = Math.abs(v[1]) + 0.8; this.add({ type: FX.drop, p, v, g: 9, s: rr(0.05, 0.11), c: ['#b6e22e', '#8fce1e'], life: rr(0.5, 0.95), floor: 0.03, a: [1, 0.8] }); } }
  jet(from, to, type, cols, n, o = {}) {
    for (let i = 0; i < n; i++) { const T = o.t || 0.34, d = [to[0] - from[0] + rr(-0.35, 0.35), to[1] - from[1] + rr(-0.35, 0.35), to[2] - from[2] + rr(-0.3, 0.3)];
      this.add({ type, p: add(from, sph(0.07)), v: [d[0] / T, d[1] / T + (o.g ? 0.5 * o.g * T : 0), d[2] / T], g: o.g || 0, s: o.s || [0.09, 0.26], c: [pick(cols), pick(cols)], a: [1, o.end ?? 0.2], life: T * rr(0.9, 1.25), delay: i * (o.gap ?? 0.016), rot: R() * TAU, spin: rr(-5, 5), ease: 1 }); }
  }
  lightning(a, b, col = '#ffd02e', k = 1, delay = 0) {
    const n = 7; let p = a;
    for (let i = 1; i <= n; i++) { const u = i / n, q = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; if (i < n) for (let j = 0; j < 3; j++) q[j] += rr(-0.2, 0.2) * k; const d = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2, (q[2] - p[2]) / 2]; this.add({ type: FX.bolt, p: add(p, d), dir: d, s: [0.075 * k, 0.03], c: [col, '#ffffff'], a: [1, 0.3], life: rr(0.12, 0.2), delay }); p = q; }
  }
  confetti(c, n, spread = 3) { const cols = ['#e8412f', '#1e78d8', '#ffc226', '#22b07d', '#ff7ba6', '#ffffff', '#f5821f']; for (let i = 0; i < n; i++) this.add({ type: FX.paper, p: [c[0] + rr(-spread, spread), c[1] + rr(0, 1.2), c[2] + rr(-spread * 0.5, spread * 0.5)], v: [rr(-1, 1), rr(-0.6, 1.4), rr(-0.6, 0.6)], g: 1.5, drag: 1.1, s: rr(0.045, 0.085), c: pick(cols), life: rr(2.6, 4.6), rot: R() * TAU, spin: rr(-3, 3), flip: rr(5, 12), floor: 0.02 }); }
  cannon(p, dir, n = 46) { const cols = ['#e8412f', '#1e78d8', '#ffc226', '#22b07d', '#ff7ba6', '#ffffff']; for (let i = 0; i < n; i++) this.add({ type: FX.paper, p, v: [dir * rr(1, 4.4), rr(4, 8.4), rr(-1.8, 1.8)], g: 4.2, drag: 1.0, s: rr(0.05, 0.09), c: pick(cols), life: rr(2, 3.6), rot: R() * TAU, spin: rr(-4, 4), flip: rr(6, 14), floor: 0.02 }); }
  rise(p, type, col, n, r = 0.5) { for (let i = 0; i < n; i++) { const a = R() * TAU; this.add({ type, p: [p[0] + Math.cos(a) * r, p[1] + rr(-0.5, 0.5), p[2] + Math.sin(a) * r], v: [0, rr(0.8, 1.7), 0], s: [rr(0.08, 0.14), 0.05], c: col, a: [1, 0], life: rr(0.5, 0.95), delay: i * 0.03 }); } }
  halo(p, col, k = 1, n = 2) { for (let i = 0; i < n; i++) this.add({ type: FX.ring, p, s: [0.25 * k, 1.3 * k], c: col, a: [0.9, 0], life: 0.42, ease: 2, delay: i * 0.11 }); }
  implode(p, col, n = 10) { for (let i = 0; i < n; i++) { const d = sph(rr(0.8, 1.3)), T = rr(0.25, 0.4); this.add({ type: FX.ball, p: add(p, d), v: [-d[0] / T, -d[1] / T, -d[2] / T], s: [0.05, 0.02], c: col, life: T, a: [0.9, 0.6] }); } }
}
