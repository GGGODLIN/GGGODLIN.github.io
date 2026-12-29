// 疊在 3D 畫面上的 2D 畫布：傷害數字、敵人血條、狀態。
import { QUALITIES, TYPE_NAME } from '../rules/index.js';

const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif';
const ELEM = { fire: '#ff9a4a', cold: '#8fe8ff', elec: '#d0b4ff', wind: '#9dffc4', holy: '#fff0a0', dark: '#cf9aff', void: '#ff94dc' };
const HEAD = { crab: 1.15, vulture: 1.95, hyena: 1.35, devil: 1.95, loader: 2.35, hermit: 2.6, fennec: 1.35 };

export class Overlay {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.nums = []; this.pool = []; this.resize(); }
  resize() {
    const d = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
    this.c.width = Math.round(w * d); this.c.height = Math.round(h * d); this.w = w; this.h = h; this.d = d; this.k = Math.max(0.72, Math.min(1.5, h / 900));
  }

  num(x, y, z, text, o = {}) {
    const n = this.pool.pop() ?? {};
    Object.assign(n, { x, y, z, text, t: 0, size: 22, color: '#fff', life: 0.75, vy: 62, vx: (Math.random() - 0.5) * 46, pop: 1.5, dx: 0, dy: 0, weight: 700, tag: null, ...o });
    // 同一個位置剛跳過數字就往上疊，不要糊在一起
    for (const q of this.nums) if (q.t < 0.16 && Math.abs(q.x - x) < 0.9 && Math.abs(q.z - z) < 0.9) n.dy -= 17;
    this.nums.push(n);
    if (this.nums.length > 70) this.pool.push(this.nums.shift());
  }

  handle(e, sim) {
    const p = sim.p;
    if (e.t === 'hit') {
      const E = e.e, r = e.r, y = (HEAD[E.kind] ?? 1.4) * E.scale * (E.elite ? 1 : 0.85) + (E.elite ? 0.75 : 0);
      if (!r.total) { this.num(E.x, y, E.z, r.outcome === 'miss' ? '落空' : '被招架', { size: 16, color: '#aeb6c8', pop: 1.05, vy: 40 }); return; }
      const main = r.parts[0], big = e.o.skill ? 1.32 : 1;
      let size = (r.tier ? 29 + Math.min(4, r.tier) * 4 : 21) * big, color = r.tier ? '#ffd257' : e.o.skill ? '#ffe9c4' : '#ffffff';
      if (r.tier >= 3) color = '#ff9a3a';
      if (r.outcome === 'glance') { size = 17; color = '#c4cad6'; }
      if (!e.o.main && !e.o.skill) size *= 0.82;
      this.num(E.x, y, E.z, String(main.amount), { size, color, pop: r.tier ? 1.9 : 1.45, life: r.tier || e.o.skill ? 0.95 : 0.7, weight: 800, tag: main.weak > 0 && (e.o.main || e.o.skill) ? '弱點' : r.outcome === 'glance' ? '擦過' : null });
      const s = r.parts[1]; if (s) this.num(E.x + 0.45, y - 0.25, E.z, String(s.amount), { size: size * 0.66, color: ELEM[s.type] ?? '#fff', pop: 1.3, vy: 44, tag: s.weak > 0 && e.o.main ? `${TYPE_NAME[s.type]}弱點` : null });
    } else if (e.t === 'bleed') this.num(e.e.x + (Math.random() - 0.5) * 0.7, (HEAD[e.e.kind] ?? 1.8) * e.e.scale * 0.7, e.e.z, String(e.d), { size: 15, color: '#ff6a5a', pop: 1, vy: 34, life: 0.6 });
    else if (e.t === 'hurt') {
      const r = e.r, o = r.outcome, word = { evade: '閃過', block: '格擋', parry: '招架' }[o];
      if (word) { this.num(p.x, 2.2, p.z, word, { size: 18, color: o === 'evade' ? '#bfe8ff' : '#ffe2a0', pop: 1.25, vx: 0 }); return; }
      const tag = { partblock: '擋下一半', partparry: '招架一半', partevade: '閃過一半', partresist: '抵抗' }[o];
      this.num(p.x, 2.1, p.z, `−${r.total}`, { size: r.crit ? 30 : 24, color: tag ? '#ffb08a' : '#ff5a4a', pop: 1.6, vx: 0, life: 0.9, weight: 800, tag });
    } else if (e.t === 'heal' && e.why !== 'leech') this.num(p.x, 2.3, p.z, `+${Math.round(e.v)}`, { size: 25, color: '#7dffb0', vx: 0, life: 1.0, weight: 800 });
    else if (e.t === 'dodge') this.num(p.x, 2.2, p.z, '閃開', { size: 19, color: '#a8e8ff', vx: 0, pop: 1.3 });
    else if (e.t === 'overwhelm') this.num(p.x, 2.5, p.z, '壓制 +15%', { size: 16, color: '#ffb868', vx: 0, pop: 1.1, vy: 30 });
    else if (e.t === 'counter') this.num(p.x, 2.5, p.z, '反擊', { size: 19, color: '#ffe9a8', vx: 0, pop: 1.3 });
    else if (e.t === 'parts') this.num(p.x + 0.5, 1.9, p.z, `+${e.n} 零件`, { size: 15, color: '#ffe05a', pop: 1, vy: 30, vx: 10 });
    else if (e.t === 'stormHurt') this.num(p.x, 2.1, p.z, `−${e.v}`, { size: 19, color: '#ffb35a', pop: 1.2, vx: 0, life: 0.7, tag: '沙暴' });
    else if (e.t === 'layer' && e.item) { const c = e.c; this.num(c.x, 1.7, c.z, QUALITIES[e.item.q].name, { size: 17 + e.item.q * 1.8, color: QUALITIES[e.item.q].color, pop: 1.5, vx: 0, vy: 44, life: 0.9 + e.item.q * 0.08, weight: 800 }); }
    else if (e.t === 'status' && e.kind === 'stun') this.num(e.e.x, (HEAD[e.e.kind] ?? 2.6) * e.e.scale, e.e.z, '暈眩', { size: 17, color: '#ffe07a', pop: 1.2, vy: 26 });
    else if (e.t === 'status' && e.kind === 'resist') this.num(e.e.x, (HEAD[e.e.kind] ?? 2.6) * e.e.scale, e.e.z, '抵抗', { size: 15, color: '#b8bfd0', pop: 1, vy: 26 });
  }

  text(s, x, y, size, color, weight = 700, a = 1, align = 'center') {
    const g = this.g; g.globalAlpha = a; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.lineJoin = 'round';
    g.lineWidth = Math.max(2.5, size * 0.17); g.strokeStyle = 'rgba(40,20,10,.88)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); g.globalAlpha = 1;
  }

  frame(view, sim, dt, alpha, show) {
    const g = this.g, K = this.k; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!show) { return; }
    // 敵人血條
    for (const e of sim.enemies) {
      if (e.dead || e.delay > 0 || (!e.alert && e.hp >= e.maxHp)) continue;
      const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha, [sx, sy, sz] = view.project(x, (HEAD[e.kind] ?? 1.4) * e.scale + (e.y || 0), z);
      if (sz > 1 || sx < -60 || sx > this.w + 60 || sy < -40 || sy > this.h + 40) continue;
      e.shown = (e.shown ?? e.hp) + (e.hp - (e.shown ?? e.hp)) * Math.min(1, dt * 7);
      const w = (e.elite ? 108 : e.k.hp > 1.8 ? 58 : 44) * K, hh = (e.elite ? 7 : 4.5) * K, X = sx - w / 2, top = Math.abs(sx - this.w / 2) < 250 * K ? (e.elite ? 150 : 124) * K : 0, Y = Math.max(top, sy - 10 * K), r = Math.max(0, e.hp / e.maxHp), q = Math.max(0, e.shown / e.maxHp);
      if (e.elite || e.hp < e.maxHp) {
        g.fillStyle = 'rgba(38,24,16,.86)'; g.fillRect(X - 2, Y - 2, w + 4, hh + 4); g.fillStyle = '#fff4d8'; g.fillRect(X, Y, w * q, hh);
        const c = e.elite ? '#ff3b5c' : '#f0432a'; g.fillStyle = c; g.fillRect(X, Y, w * r, hh); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(X, Y, w * r, hh * 0.34);
      }
      if (e.elite) this.text(e.name, sx, Y - 7 * K, 15 * K, '#ffd21a', 800);
      let ix = X; const iy = Y + hh + 11 * K;
      if (e.bleed?.stacks > 0) { this.text(`流血 ${e.bleed.stacks}`, ix, iy, 11 * K, '#ff8a7a', 700, 0.95, 'left'); ix += 50 * K; }
      if (e.pa > 0) this.text(`破甲 ${e.pa}`, ix, iy, 11 * K, '#cfd8e4', 700, 0.95, 'left');
    }
    // 數字
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt; const k = n.t / n.life; if (k >= 1) { this.pool.push(n); this.nums.splice(i, 1); continue; }
      const [sx, sy, sz] = view.project(n.x, n.y, n.z); if (sz > 1) continue;
      const pop = k < 0.16 ? n.pop - (n.pop - 1) * (k / 0.16) : 1, a = k > 0.68 ? 1 - (k - 0.68) / 0.32 : 1, e = 1 - (1 - k) ** 2.2, X = sx + n.vx * e * K, Y = sy + (n.dy - n.vy * e) * K;
      this.text(n.text, X, Y, n.size * pop * K, n.color, n.weight, a); if (n.tag) this.text(n.tag, X, Y - n.size * K * 0.95, 11.5 * K, '#ffcf8a', 700, a);
    }
  }
  clear() { this.nums.length = 0; }
}
