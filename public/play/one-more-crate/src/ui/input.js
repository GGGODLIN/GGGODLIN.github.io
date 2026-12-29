// 鍵盤、滑鼠、手把 → 模擬層要的輸入。
import { blankInput } from '../game/sim.js';
import { USE } from '../game/run.js';

const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const SKILL = { Digit1: 1, Digit2: 2, Digit3: 3, Numpad1: 1, Numpad2: 2, Numpad3: 3 };

export class Input {
  /** @param {{canvas:HTMLElement, onKey:(code:string, e:KeyboardEvent)=>boolean|void, onBlur:()=>void}} o */
  constructor({ canvas, onKey, onBlur }) {
    this.keys = new Set(); this.mx = window.innerWidth / 2; this.my = window.innerHeight * 0.4; this.left = false; this.right = false;
    this.once = blankInput(); this.usedKeys = false; this.keyT = -99; this.time = 0; this.pad = { x: 0, y: 0, prev: [] }; this.padOn = false;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { if (e.code === 'KeyF') onKey(e.code, e); if (MOVE[e.code] || e.code === 'Space' || e.code === 'Tab') e.preventDefault(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.padOn = false;
      if (MOVE[e.code] || ['Space', 'Tab', 'Slash', 'Quote'].includes(e.code)) e.preventDefault();
      if (onKey(e.code, e)) return;
      this.keys.add(e.code);
      if (MOVE[e.code]) { this.usedKeys = true; this.keyT = this.time; }
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.once.dodge = true;
      if (SKILL[e.code]) this.once.skill = SKILL[e.code];
      if (e.code === 'KeyQ') this.once.potion = true;
      if (e.code === 'KeyJ') this.once.attackPressed = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.release(); onBlur?.(); });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', (e) => { this.mx = e.clientX; this.my = e.clientY; });
    canvas.addEventListener('pointerdown', (e) => { this.padOn = false; this.mx = e.clientX; this.my = e.clientY; if (e.button === 0) { this.left = true; this.once.attackPressed = true; this.leftT = this.time; } else if (e.button === 2) { this.right = true; this.once.skill = 1; } });
    window.addEventListener('pointerup', (e) => { if (e.button === 0) this.left = false; if (e.button === 2) this.right = false; });
  }
  release() { this.keys.clear(); this.left = this.right = false; this.once = blankInput(); this.goal = null; }

  /** @param {any} view @param {any} sim */
  read(view, sim, dt) {
    this.time += dt; const i = blankInput(), p = sim.p; Object.assign(i, { attackPressed: this.once.attackPressed, skill: this.once.skill, dodge: this.once.dodge, potion: this.once.potion }); this.once = blankInput();
    for (const c of this.keys) { const m = MOVE[c]; if (m) { i.mx += m[0]; i.mz += m[1]; this.keyT = this.time; } }
    i.attack = this.left || this.keys.has('KeyJ'); i.use = this.keys.has('KeyE');
    const hit = view.pick(this.mx, this.my); if (hit) { i.aimX = hit.x; i.aimZ = hit.z; } else { i.aimX = p.x + Math.sin(p.dir) * 3; i.aimZ = p.z + Math.cos(p.dir) * 3; }
    this.gamepad(i, sim);
    // 滑鼠按在箱子或吉普車上，附近又沒有敵人：當作按住 E
    const on = this.left && !i.mx && !i.mz ? this.pointed(sim, i) : null, danger = on && sim.enemies.some((e) => !e.dead && e.alert && Math.hypot(e.x - p.x, e.z - p.z) < 5);
    if (on && !danger) { i.attack = i.attackPressed = false; if (sim.run?.at && (sim.run.at.c ?? sim.run.at.kind) === on.key) { i.use = true; return i; } }
    // 沒在用鍵盤走路的人：按住左鍵就走過去，點到敵人就打
    if (this.left && !i.mx && !i.mz && this.time - this.keyT > 6) {
      if (on && !danger) { const to = on.stand ?? [on.x, on.z]; i.mx = to[0] - p.x; i.mz = to[1] - p.z; return i; }
      let foe = null, best = 1e9; for (const e of sim.enemies) { if (!sim.hittable(e)) continue; const d = Math.hypot(e.x - i.aimX, e.z - i.aimZ) - e.r, q = Math.hypot(e.x - p.x, e.z - p.z) - e.r; const s = Math.min(d, q - 0.9); if (s < 1.3 && s < best) { best = s; foe = e; } }
      const box = !foe && sim.boxes.find((j) => !j.broken && Math.hypot(j.x - i.aimX, j.z - i.aimZ) < 0.8), to = foe ?? box;
      const dx = (to ? to.x : i.aimX) - p.x, dz = (to ? to.z : i.aimZ) - p.z, d = Math.hypot(dx, dz);
      if (to) { i.aimX = to.x; i.aimZ = to.z; if (d - (to.r ?? 0.4) > sim.move.reach + 0.35) { i.mx = dx; i.mz = dz; i.attack = i.attackPressed = false; } } else { i.attack = i.attackPressed = false; if (d > 0.5) { i.mx = dx; i.mz = dz; } }
    }
    if (this.left || this.right) { this.aimed = true; }
    return i;
  }

  /** 游標指著的箱子或吉普車。 */
  pointed(sim, i) {
    const M = sim.map; if (!M) return null; for (const c of M.crates) if (c.open < c.layers && Math.hypot(c.x - i.aimX, c.z - i.aimZ) < 1.1) return { key: c, x: c.x, z: c.z, stand: c.stand };
    return Math.hypot(M.jeep.x - i.aimX, M.jeep.z - i.aimZ) < 1.9 && (sim.run.bag.length || sim.run.parts) ? { key: 'jeep', x: M.jeep.x, z: M.jeep.z - USE.jeep * 0.8 } : null;
  }

  /** 手把：左搖桿走、右搖桿瞄準，沒推右搖桿就自動瞄最近的敵人。X 出手，站在箱子旁邊又沒有敵人的時候是翻箱。 */
  gamepad(i, sim) {
    const g = navigator.getGamepads?.()[0]; if (!g) return; const p = sim.p, dz = (v) => (Math.abs(v) < 0.22 ? 0 : v), b = g.buttons.map((q) => q.pressed), was = this.pad.prev, press = (k) => b[k] && !was[k];
    const x = dz(g.axes[0] ?? 0), y = dz(g.axes[1] ?? 0), ax = dz(g.axes[2] ?? 0), ay = dz(g.axes[3] ?? 0);
    if (x || y) { i.mx = x; i.mz = y; this.keyT = this.time; this.padOn = true; }
    if (this.padOn) {
      if (ax || ay) { i.aimX = p.x + ax * 5; i.aimZ = p.z + ay * 5; } else { let best = null, bd = 9; for (const e of sim.enemies) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (sim.hittable(e) && d < bd) { bd = d; best = e; } } if (best) { i.aimX = best.x; i.aimZ = best.z; } else { i.aimX = p.x + Math.sin(p.dir) * 3; i.aimZ = p.z + Math.cos(p.dir) * 3; } }
      const safe = b[2] && sim.run?.at && !sim.enemies.some((e) => !e.dead && e.alert && Math.hypot(e.x - p.x, e.z - p.z) < 5);
      if (safe) i.use = true; else { if (b[2] || b[7]) i.attack = true; if (press(2) || press(7)) i.attackPressed = true; } if (press(0)) i.dodge = true; if (b[1]) i.use = true; if (press(3)) i.skill = 1; if (press(5)) i.skill = 2; if (press(4)) i.skill = 3; if (press(6)) i.potion = true;
      if (press(8)) this.padKey?.('KeyB'); if (press(9)) this.padKey?.('Escape');
    }
    this.pad.prev = b;
  }
  /** 選單裡也能用手把：A 確定、B 返回、方向鍵移動。 */
  menuPad() {
    const g = navigator.getGamepads?.()[0]; if (!g) return; const b = g.buttons.map((q) => q.pressed), was = this.pad.prev, map = { 0: 'Space', 1: 'Escape', 2: 'KeyE', 3: 'KeyF', 8: 'KeyB', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }; this.pad.prev = b;
    for (const k of Object.keys(map)) if (b[k] && !was[k]) { this.padOn = true; this.padKey?.(map[k]); }
  }
}
