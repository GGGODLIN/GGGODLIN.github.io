// 邊玩邊教：需要用到的那一刻才提示，做過一次就不再出現。沒有教學關卡，也沒有說明頁。
import * as R from '../rules/index.js';

/** 玩家現在站的位置是不是在某個紅色範圍裡。 */
function threat(sim) {
  const p = sim.p; let best = null;
  for (const t of sim.teles) {
    const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz); let hit = false;
    if (t.shape === 'circle') hit = d < t.r + 0.2;
    else if (t.shape === 'arc') { const a = Math.atan2(dx, dz) - t.dir; hit = d < t.r + 0.2 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < t.half + 0.1; } else if (t.shape === 'line') { const f = dx * Math.sin(t.dir) + dz * Math.cos(t.dir), s = dx * Math.cos(t.dir) - dz * Math.sin(t.dir); hit = f > -0.4 && f < t.len + 0.4 && Math.abs(s) < t.w / 2 + 0.4; }
    if (hit && t.dur - t.t < 0.5 && (!best || t.dur - t.t < best.dur - best.t)) best = t;
  }
  return best;
}

export class Guide {
  constructor(taught = {}) { this.done = { ...taught }; this.moved = 0; this.hits = 0; this.slowT = 0; this.miss = 0; }
  mark(k) { this.done[k] = true; }

  handle(e, sim) {
    if (e.t === 'hit' && e.r.total && ++this.hits >= 3) this.mark('attack');
    else if (e.t === 'roll') { this.mark('dodge'); this.slowT = 0; } else if (e.t === 'layer') this.mark('dig'); else if (e.t === 'extract') this.mark('leave');
    else if (e.t === 'skill') { const i = R.SKILLS[sim.s.style].findIndex((k) => k.key === e.key); this.mark(`skill${i}`); } else if (e.t === 'potion') this.mark('potion');
  }

  /** 回傳 { hint, slow }；slow 小於 1 時整個世界放慢，讓人來得及看懂。 */
  update(sim, dt) {
    const p = sim.p, D = this.done, run = sim.run, slow = 1;
    this.moved += Math.hypot(p.x - p.px, p.z - p.pz); if (this.moved > 2.6) this.mark('move');
    if (p.dead || sim.mode !== 'run') return { hint: null, slow };
    const near = sim.enemies.reduce((a, e) => (e.dead || e.delay > 0 ? a : Math.min(a, Math.hypot(e.x - p.x, e.z - p.z))), 99);
    // 第一次站在紅色範圍裡：時間幾乎停住，等玩家按下空白鍵
    if (!D.dodge && p.state !== 'dodge' && threat(sim)) { this.slowT += dt; if (this.slowT < 3.2) return { hint: { id: 'dodge', keys: ['空白'], text: '閃開紅色範圍', strong: true }, slow: 0.05 }; if (++this.miss >= 2) this.mark('dodge'); } else if (this.slowT > 0) { this.slowT = this.slowT > 3 ? 0 : this.slowT; }
    if (!D.potion && p.hp < sim.s.maxHp * 0.45 && p.potions > 0) return { hint: { id: 'potion', keys: ['Q'], text: '用急救包補血。生命不會自己回來', strong: true }, slow };
    if (!D.move && run.at?.kind !== 'crate') return { hint: { id: 'move', keys: ['W', 'A', 'S', 'D'], text: '走到前面那個箱子旁邊', strong: true }, slow };
    if (!D.dig) return { hint: run.at?.kind === 'crate' ? { id: 'dig', keys: ['E'], text: '按住不放，把箱子翻開', strong: true } : { id: 'go', keys: ['W', 'A', 'S', 'D'], text: '走到前面那個箱子旁邊', strong: true }, slow };
    if (!D.attack && near < 9) return { hint: { id: 'attack', keys: ['@mouse'], text: '按住左鍵攻擊，滑鼠指哪打哪', pad: '按住不放就攻擊，會自己瞄最近的怪', strong: true }, slow };
    if (!D.leave && run.at?.kind === 'jeep' && run.at.ok && near > 7) return { hint: { id: 'leave', keys: ['E'], text: '按住不放就開車離開，這趟的東西全部帶走' }, slow };
    const list = [0, 1, 2].map((i) => sim.skillInfo(i));
    for (const i of [2, 1, 0]) { const k = list[i]; if (D[`skill${i}`] || !k?.ready || near > 4.5) continue; if (k.key === 'vital' && !sim.enemies.some((e) => e.stun > 0 && !e.dead)) continue; return { hint: { id: `s${i}`, keys: i === 0 ? ['1', '@mouseR'] : [String(i + 1)], text: `${k.name}：${k.text}` }, slow }; }
    return { hint: null, slow };
  }
}
