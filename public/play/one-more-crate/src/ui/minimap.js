// 右邊的直條地圖：上面是船的深處，下面是吉普車。沙暴像水位一樣從下面漲上來。
import * as R from '../rules/index.js';
import { ZONES } from '../game/map.js';

const Q = R.QUALITIES, Z0 = 18.5, Z1 = -111.5, X = 14.6;
const TINT = { sand: [240, 190, 120], deck: [126, 206, 190], hold: [104, 150, 168], engine: [158, 132, 190] };

export class MiniMap {
  constructor() { this.el = document.createElement('canvas'); this.el.className = 'mini'; this.g = this.el.getContext('2d'); this.t = 0; this.pulse = 0; }

  /** 走得到的地方先畫成一張小圖，之後每次只疊會變的東西。 */
  build(map) {
    const n = map.nav, c = document.createElement('canvas'), W = 60, H = 262; c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = -X + ((i + 0.5) / W) * 2 * X, z = Z1 + ((j + 0.5) / H) * (Z0 - Z1), k = n.index(x, z), free = n.free[k] && n.at(n.home, x, z) < 999, o = (j * W + i) * 4, zone = ZONES.find((q) => z > q.z1) ?? ZONES[3], t = TINT[zone.key];
      im.data[o] = t[0]; im.data[o + 1] = t[1]; im.data[o + 2] = t[2]; im.data[o + 3] = free ? 235 : 0;
    }
    g.putImageData(im, 0, 0); this.base = c; this.map = map;
  }
  size() { const r = this.el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); this.w = r.width; this.h = r.height; if (!this.w) return false; const a = Math.round(r.width * d), b = Math.round(r.height * d); if (this.el.width !== a || this.el.height !== b) { this.el.width = a; this.el.height = b; } this.d = d; return true; }
  px(x) { return ((x + X) / (2 * X)) * (this.w - 8) + 4; }
  py(z) { return ((z - Z1) / (Z0 - Z1)) * (this.h - 8) + 4; }

  draw(sim, dt) {
    if (sim.map !== this.map) this.build(sim.map); this.t += dt; if ((this.wait = (this.wait ?? 0) - dt) > 0) return; this.wait = 0.06; if (!this.size()) return;
    const g = this.g, run = sim.run, p = sim.p, t = this.t, u = this.w / 100; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(this.base, 4, 4, this.w - 8, this.h - 8);
    // 沙暴
    const f = this.py(run.front); if (f < this.h) { g.save(); g.beginPath(); g.moveTo(0, this.h); g.lineTo(0, f); for (let x = 0; x <= this.w; x += 5) g.lineTo(x, f + Math.sin(x * 0.17 + t * 3) * 2.2 + Math.sin(x * 0.41 - t * 4.3) * 1.4); g.lineTo(this.w, this.h); g.closePath(); g.fillStyle = 'rgba(196,112,34,.78)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffd98a'; g.stroke(); g.restore(); }
    // 回程上的怪
    for (const e of run.way.list) if (!e.dead) { g.beginPath(); g.arc(this.px(e.x), this.py(e.z), (e.elite ? 4.4 : 2.9) * u, 0, 7); g.fillStyle = '#ff2f2a'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#3a120c'; g.stroke(); }
    // 箱子
    for (const c of sim.map.crates) {
      const x = this.px(c.x), y = this.py(c.z), done = c.open >= c.layers, next = run.next?.c === c, s = (c.safe ? 9 : 6.4 + c.grade * 0.35) * u * (next ? 1.12 + 0.12 * Math.sin(t * 6) : 1); g.beginPath();
      if (c.safe) for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? s * 0.48 : s * 1.08; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } else { g.moveTo(x, y - s * 1.12); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.12); g.lineTo(x - s, y); }
      g.closePath(); g.lineWidth = 2; g.lineJoin = 'round'; if (done) { g.strokeStyle = 'rgba(60,40,28,.75)'; g.stroke(); } else { g.fillStyle = Q[c.grade].color; g.strokeStyle = '#2b1c14'; g.stroke(); g.fill(); if (c.lucky) { const a = 3.4 * u, X = x + s * 0.86, Y = y - s * 0.8; g.beginPath(); g.moveTo(X, Y - a); g.lineTo(X + a, Y + a * 0.75); g.lineTo(X - a, Y + a * 0.75); g.closePath(); g.lineWidth = 1.6 * u; g.stroke(); g.fillStyle = '#fff6df'; g.fill(); } }
    }
    // 吉普車和我
    const jx = this.px(sim.map.jeep.x), jy = this.py(sim.map.jeep.z), k = 5.6 * u; g.fillStyle = '#12a096'; g.strokeStyle = '#fff8e6'; g.lineWidth = 2; g.beginPath(); g.roundRect(jx - k * 1.5, jy - k * 0.9, k * 3, k * 1.8, 3); g.fill(); g.stroke();
    const mx = this.px(p.x), my = this.py(p.z), a = p.dir, s = 7.6 * u; g.save(); g.translate(mx, my); g.rotate(-a + Math.PI); g.beginPath(); g.moveTo(0, -s * 1.15); g.lineTo(s * 0.82, s * 0.8); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.82, s * 0.8); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#1d3f8f'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore();
  }
}
