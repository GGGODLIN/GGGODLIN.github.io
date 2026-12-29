// 舞台：主迴圈、場景切換、鏡頭、縮圖。介面只跟這一個物件打交道。
import { Renderer } from './renderer.js';
import { Fx } from './fx.js';
import { buildArena, buildWorkshop } from './scenes.js';
import { PlayerBot } from './playerbot.js';
import { FoeBot, FOE_IDS } from './foes.js';
import { BattleView } from './battleview.js';
import { blankPose } from './actor.js';
import { m4, v3, clamp, damp, ease, smooth, lerp } from './math.js';
import { Geo, box, cyl, torus, lathe, sphere, extrude, gearShape, plane } from './geo.js';
import { decal } from './atlas.js';
import { PAINTS, armGeos, shieldGeo, bigGeos, bodyGeos, coreGeos } from './parts.js';
import { PARTS } from '../rules/data.js';

const THUMB_ENV = { sun: v3.norm([0.45, 0.75, 0.75]), sunCol: [1.26, 1.18, 1.04], skyTop: [0.72, 0.84, 0.98], skyHor: [0.95, 0.96, 0.98], ground: [0.7, 0.66, 0.6], exposure: 0.9, sat: 1.12, studio: 1 };

export class Stage {
  constructor(canvas, audio) {
    this.canvas = canvas; this.audio = audio; this.R = new Renderer(canvas); this.fx = new Fx();
    this.meshes = new Map(); this.foes = new Map(); this.thumbs = new Map(); this.bots = new Map();
    this.time = 0; this.mode = null; this.last = 0; this.slowFrames = 0; this.frames = 0; this.white = 0; this.whiteTo = 0; this.running = true;
    this.pointer = [0, 0]; this.speedScale = 1;
    const loop = (ms) => { requestAnimationFrame(loop); this.frame(ms); };
    requestAnimationFrame(loop);
    window.addEventListener('pointermove', (e) => { this.pointer = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]; }, { passive: true });
  }
  cached(k, make) { if (!this.meshes.has(k)) this.meshes.set(k, this.R.mesh(make())); return this.meshes.get(k); }
  get arena() { return (this._arena ||= buildArena(this.R)); }
  get shop() { return (this._shop ||= buildWorkshop(this.R)); }
  // 玩家機器人：依用途各留一台，配置沒變就不重建
  playerBot(lo, paint, starter, slot = 'main') {
    const key = JSON.stringify([lo.right, lo.left, lo.body, lo.core, paint, starter]); let b = this.bots.get(slot);
    if (!b) { b = new PlayerBot(this.R, lo, paint, starter); b.key = key; this.bots.set(slot, b); } else if (b.key !== key) { b.build(lo, paint, starter); b.key = key; }
    return b;
  }
  foeBot(id, prep = null) { const k = id + '|' + (prep || ''); if (!this.foes.has(k)) this.foes.set(k, new FoeBot(this.R, id, prep)); return this.foes.get(k); }

  frame(ms) {
    const raw = (ms - this.last) / 1000; this.last = ms; if (document.hidden || !this.mode || !this.running) return;
    const dt = clamp(raw, 0.001, 0.05); this.time += dt; this.white = damp(this.white, this.whiteTo, 12, dt);
    this.mode.update(dt); const sc = this.mode.scene(); if (sc) { sc.world.tick(this.time); if (this.mode.white) this.white = Math.max(this.white, this.mode.white); this.R.render({ ...sc, white: this.white }, this.mode.cam); sc.world.farDirty = false; }
    this.adapt(raw);
  }
  // 跟不上 60fps 就降解析度，再不行就關掉接觸陰影與景深
  adapt(raw) {
    if (raw > 0.25) return; this.frames++; this.slowFrames += raw > 0.0225 ? 1 : 0;
    if (this.frames < 80) return; const bad = this.slowFrames / this.frames; this.frames = this.slowFrames = 0;
    if (bad > 0.6) { if (this.R.scale > 1.3) this.R.scale = Math.max(1, this.R.scale * 0.75); else if (this.R.scale > 1) this.R.scale = 1; else if (this.R.quality) this.R.quality = 0; else if (this.R.scale > 0.7) this.R.scale = 0.7; }
  }
  flash() { this.white = 1; }

  showTitle(defs, onHover) { this.fx.clear(); this.mode = new TitleMode(this, defs, onHover); }
  showShop(o) { if (!(this.mode instanceof ShopMode)) { this.fx.clear(); this.mode = new ShopMode(this); } this.mode.set(o); return this.mode; }
  showBattle(o) { this.fx.clear(); this.battle = new BattleView(this, o); const arena = this.arena, b = this.battle; b.sceneOf = () => { const s = BattleView.prototype.scene.call(b, arena); s.world = arena; return s; }; this.mode = { update: (dt) => b.update(dt), scene: () => b.sceneOf(), get cam() { return b.cam; }, battle: b }; return b; }
  showChampion(o) { this.fx.clear(); this.mode = new ChampionMode(this, o); }

  // ---------- 縮圖 ----------
  snapshot(key, items, view = {}, size = 256) {
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const it of items) { if (it.hidden) continue; for (let i = 0; i < 8; i++) { const p = m4.point(it.m, [i & 1 ? it.mesh.hi[0] : it.mesh.lo[0], i & 2 ? it.mesh.hi[1] : it.mesh.lo[1], i & 4 ? it.mesh.hi[2] : it.mesh.lo[2]]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } } }
    if (view.box) { lo = view.box[0]; hi = view.box[1]; }
    const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), r = v3.len(v3.sub(hi, lo)) / 2, d = v3.norm(view.dir || [0.55, 0.42, 1]), fov = 0.42, dist = (r * (view.fit || 0.86)) / Math.tan(fov / 2);
    const cam = { eye: v3.add(c, v3.mul(d, dist)), at: c, fov }, url = this.R.thumb(items, cam, THUMB_ENV, size).toDataURL('image/png');
    this.thumbs.set(key, url); return url;
  }
  partThumb(part, paint) {
    const key = 'part|' + [part.base, part.quality, part.prefix, part.suffix === 'heavyhit', paint].join('|'); if (this.thumbs.has(key)) return this.thumbs.get(key);
    const P = PAINTS[paint] || PAINTS.red, def = PARTS[part.base], own = [], items = []; let view = {};
    const put = (geo, m = m4.ident()) => { const mesh = this.R.mesh(geo); own.push(mesh); items.push({ mesh, m }); };
    if (def.slot === 'arm' && def.hands === 1) { const w = armGeos(part, P, true), M = m4.trs([0, 0, 0], part.base === 'saw' ? [0.2, 0.65, 2.35] : [0, 0.5, 2.35]); put(w.arm, M); if (w.tool) put(w.tool.geo, m4.mul(M, m4.trs(w.tool.at))); view = { dir: [0.1, 0.25, 1], fit: 0.74 }; } else if (def.slot === 'arm') { const w = bigGeos(part, P), M = m4.trs([0, 0, 0], [0.12, 0.95, 0]); put(w.arm, M); put(w.tool.geo, m4.mul(M, m4.trs(w.tool.at))); view = { dir: [0, 0.3, 1], fit: 0.76 }; } else if (def.slot === 'off') { put(shieldGeo(part, P), m4.trs([0, 0, 0], [-1.42, 0, 0])); view = { dir: [-0.5, 0.12, 1], fit: 0.8 }; } else if (def.slot === 'body') { const w = bodyGeos(part, P); put(w.torso); put(w.pad, m4.trs([{ heavy: 0.74, light: 0.62, aero: 0.56 }[part.base], 0.58, 0])); put(w.pad, m4.trs([-{ heavy: 0.74, light: 0.62, aero: 0.56 }[part.base], 0.58, 0], [0, 0, 0], [-1, 1, 1])); view = { dir: [0.4, 0.3, 1], fit: 0.94 }; } else { const w = coreGeos(part, P), M = m4.trs([0, 0, 0], [0, Math.PI - 0.5, 0]); put(w.core, M); if (w.spin) put(w.spin.geo, m4.mul(M, m4.trs(w.spin.at))); view = { dir: [0, 0.35, 1], fit: 0.82 }; }
    const url = this.snapshot(key, items, view, 224); for (const m of own) this.R.free(m); return url;
  }
  foeThumb(id, full = false, prep = null) {
    const key = 'foe|' + id + full + (prep || ''); if (this.thumbs.has(key)) return this.thumbs.get(key);
    const f = this.foeBot(id, prep), arm = f.armor; f.armor = 0; Object.assign(f.pose, blankPose()); if (id === 'smash') { f.pose.wr = 1.2; f.pose.wx = -0.1; } f.tintCol = null; f.flash = 0; f.update(m4.trs([0, 0, 0], [0, -0.42, 0]), 0.4, 0.001); f.armor = arm; for (const s of [-1, 1]) f.by['eye' + s].s[1] = 1;
    const h = f.by.head.w, hy = h[13], hx = h[12], hz = h[14], k = { bucket: 0.46, rotor: 0.62, dozer: 0.52, acid: 0.5, tower: 0.46, smash: 0.56, champ: 0.44 }[id], dy = { rotor: 0.08, acid: 0.02, dozer: 0.22, smash: 0.26, tower: 0.3 }[id] ?? 0.2;
    return this.snapshot(key, f.items.filter((x) => !x.hidden), full ? { dir: [0, 0.2, 1], fit: { rotor: 0.56, acid: 0.6, dozer: 0.72 }[id] || 0.78 } : { dir: [0, 0.16, 1], fit: 0.86, box: [[hx - k, hy + dy - k, hz - k], [hx + k, hy + dy + k, hz + k]] }, full ? 420 : 192);
  }
  botThumb(lo, paint, starter) {
    const key = 'bot|' + JSON.stringify([lo.right && [lo.right.base, lo.right.prefix, lo.right.quality], lo.left && [lo.left.base, lo.left.prefix, lo.left.quality], lo.body && lo.body.base, lo.core && lo.core.base, paint, starter]); if (this.thumbs.has(key)) return this.thumbs.get(key);
    const b = this.playerBot(lo, paint, starter, 'thumb'); Object.assign(b.pose, blankPose()); b.update(m4.trs([0, 0, 0], [0, 0.45, 0]), 0.4, 0.001); return this.snapshot(key, b.items.filter((x) => !x.hidden), { dir: [0, 0.2, 1], fit: 0.8 }, 420);
  }
}

// ---------- 開場：三台原廠機器人 ----------
class TitleMode {
  constructor(st, defs, onHover) {
    this.st = st; this.defs = defs; this.hover = -1; this.pick = -1; this.t = 0; this.onHover = onHover; this.k = defs.map(() => 0); this.xs = defs.length === 1 ? [0] : [-2.75, 0, 2.75]; this.pickT = 0; this.single = null;
    this.bots = defs.map((d, i) => st.playerBot(d.loadout, d.paint, d.id, 't' + i));
    this.pads = defs.map((d, i) => { const P = PAINTS[d.paint]; return { mesh: st.cached('pad' + d.paint, () => new Geo().put(cyl(1.12, 1.2, 0.12, 40, 0.04), { color: '#1c2b4a', at: [0, -0.02, 0] }).put(cyl(1.02, 1.02, 0.06, 40, 0.02), { color: P.a, at: [0, 0.03, 0] }).put(cyl(0.86, 0.86, 0.06, 40, 0.02), { color: '#ffffff', at: [0, 0.036, 0] })), m: m4.trs([this.xs[i], 0.06, 0.2]) }; });
    this.cam = { eye: [0, 2.1, 9], at: [0, 1.5, 0], fov: 0.6, range: 4.6, dof: 1, shadowAt: [0, 0.8, 0], shadowR: 6, shift: [0, 0] };
  }
  update(dt) {
    this.t += dt; const st = this.st;
    this.bots.forEach((b, i) => { const on = this.pick === i || (this.pick < 0 && this.hover === i); this.k[i] = damp(this.k[i], on ? 1 : 0, 9, dt); const k = this.k[i], P = b.pose; Object.assign(P, blankPose()); const hop = on ? Math.max(0, Math.sin(this.t * 7)) * 0.1 : 0; P.y = hop; if (b.two) b.cheer(k * 0.9); else { P.rs = -1.7 * k; P.re = 0.5 * k; P.ro = 0.2 * k; if (b.shield) P.ls = -0.25 * k; else { P.ls = -1.2 * k; P.lo = 0.2 * k; } } P.lean = -0.08 * k; P.spin = k; P.yaw = 0;
      b.update(m4.trs([this.xs[i], 0.09, 0.2 + k * 0.35], [0, -this.xs[i] * 0.09 + 0.2 * (1 - k) + Math.sin(this.t * 0.5 + i) * 0.06, 0], 1 + k * 0.05), st.time + i * 1.7, dt); });
    st.fx.update(dt); const p = st.pointer, C = this.cam, asp = innerWidth / innerHeight, d = asp < 1.45 ? 9.2 * (1.45 / asp) : 9.2;
    C.eye = [damp(C.eye[0], p[0] * 0.7, 3, dt), 2.0 - p[1] * 0.3, d]; C.at = [0, 1.62, 0]; C.shift = [0, this.shiftY ?? 0]; C.focus = d;
  }
  scene() { const w = this.st.shop; const plain = w.items; return { world: w, env: w.env, items: [...plain, ...this.pads, ...this.bots.flatMap((b) => b.items)], insts: [], shells: [], fx: this.st.fx, time: this.st.time, cheer: 0, farDirty: w.farDirty }; }
  // 滑鼠在哪一台上面
  hit(x, y) { let best = -1, bd = 1e9; this.bots.forEach((b, i) => { const c = this.st.R.toScreen([this.xs[i], 1.2, 0.2]), h = Math.abs(this.st.R.toScreen([this.xs[i], 2.4, 0.2])[1] - c[1]); const dx = Math.abs(x - c[0]), dy = Math.abs(y - c[1]); if (dx < h * 1.05 && dy < h * 1.25 && dx < bd) { bd = dx; best = i; } }); return best; }
}

// ---------- 工坊：轉盤上的機器人 ----------
class ShopMode {
  constructor(st) {
    this.st = st; this.yaw = 0.42; this.yawTo = 0.42; this.t = 0; this.hop = 0; this.focus = null; this.spinV = 0; this.pads = { l: 0, r: 0, b: 0, t: 0 };
    this.cam = { eye: [0, 2, 6.8], at: [0, 1.25, 0], fov: 0.56, range: 3.4, dof: 1, shadowAt: [0, 0.9, 0], shadowR: 4.4, shift: [0, 0] }; this.dist = 6.9; this.aty = 1.2; this.atx = 0;
    const c = st.canvas; this.drag = null;
    c.onpointerdown = (e) => { if (st.mode !== this) return; this.drag = { x: e.clientX, yaw: this.yawTo, v: 0 }; c.setPointerCapture(e.pointerId); c.classList.add('grab'); };
    c.onpointermove = (e) => { if (this.drag && st.mode === this) { this.yawTo = this.drag.yaw + (e.clientX - this.drag.x) * 0.011; } };
    c.onpointerup = c.onpointercancel = () => { this.drag = null; c.classList.remove('grab'); };
  }
  // o：loadout, paint, starter, focus, insets（四邊被面板蓋住的像素）, pop（剛換上的欄位）
  set(o) {
    Object.assign(this, { o: { ...this.o, ...o } }); const q = this.o; if (o.loadout) { this.bot = this.st.playerBot(q.loadout, q.paint, q.starter); this.bot.tintCol = null; this.bot.flash = 0; } // 洗掉戰鬥留下的酸蝕顏色
    if (o.focus !== undefined && o.focus !== this.focus) { this.focus = o.focus; this.yawTo = { right: 0.95, left: -0.75, body: 0.3, core: 2.75 }[o.focus] ?? 0.42; const c = Math.round((this.yaw - this.yawTo) / (Math.PI * 2)); this.yawTo += c * Math.PI * 2; }
    if (o.insets) this.pads = o.insets; if (o.wide !== undefined) this.wide = o.wide;
    if (o.pop) { this.bot.popIn(o.pop); this.hop = 1; if (!o.silent) { const p = { right: [-0.75, 1.1, 0.4], left: [0.75, 1.1, 0.4], body: [0, 1.3, 0.5], core: [0, 1.5, -0.3] }[o.pop], a = this.yaw, w = [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)]; this.st.fx.hit(w, 0, 0.9, '#ffd84a'); this.st.fx.nuts(w, 7, 0); this.st.fx.smoke(w, 4, '#ffffff', 0.7); } }
  }
  update(dt) {
    this.t += dt; const st = this.st; if (!this.bot) return; const f = this.focus;
    this.yaw = damp(this.yaw, this.yawTo + (f || this.drag ? 0 : Math.sin(this.t * 0.35) * 0.16), this.drag ? 22 : 6, dt); this.hop = Math.max(0, this.hop - dt * 2.4);
    const P = this.bot.pose; Object.assign(P, blankPose()); const u = 1 - this.hop, h = this.hop > 0 ? Math.sin(u * Math.PI) * 0.16 : 0; P.y = h; P.sq = this.hop > 0 ? (u > 0.85 ? 0.05 : -h * 0.2) : 0; P.spin = this.hop > 0 ? 1 : 0;
    if (f === 'right') { if (this.bot.two) { P.wz = 0.08; P.wy = 0.1; } else { P.rs = -0.55; P.re = 0.3; } } else if (f === 'left') { P.ls = -0.5; P.le = 0.25; }
    this.bot.update(m4.trs([0, 0.04, 0], [0, this.yaw, 0]), st.time, dt); st.fx.update(dt);
    const W = innerWidth, H = innerHeight, I = this.pads, vw = Math.max(200, W - I.l - I.r), vh = Math.max(160, H - I.t - I.b), C = this.cam;
    const need = Math.max(2.75 / (vh / H), ((this.wide || 2.5) / (vw / W)) / (W / H)), base = need / (2 * Math.tan(C.fov / 2)); // 讓機器人剛好放進沒被面板蓋住的區域
    const zoom = { right: 0.74, left: 0.74, body: 0.8, core: 0.74 }[f] || 1, D = clamp(base * zoom, 3.2, 24);
    this.dist = damp(this.dist, D, 5, dt); this.aty = damp(this.aty, { right: 1.12, left: 1.12, body: 1.36, core: 1.42 }[f] || 1.16, 5, dt);
    const sx = (I.l - I.r) / W, sy = (I.b - I.t) / H; C.shift = [damp(C.shift[0], sx, 7, dt), damp(C.shift[1], sy, 7, dt)];
    const p = st.pointer; C.eye = [p[0] * 0.5, this.aty + 0.62 - p[1] * 0.2, this.dist]; C.at = [0, this.aty, 0]; C.focus = this.dist; C.range = 2.6;
  }
  scene() { const w = this.st.shop; return { world: w, env: w.env, items: this.bot ? [...w.items, ...this.bot.items] : w.items, insts: [], shells: [], fx: this.st.fx, time: this.st.time, cheer: 0, farDirty: w.farDirty }; }
  anchor(slot) { const b = this.bot; if (!b) return null; const p = slot === 'right' ? (b.two ? b.pos('big', [0, 0, 0.3]) : b.pos('elR', [0, -0.5, 0])) : slot === 'left' ? b.pos(b.two ? 'faL' : 'elL', [0, -0.3, 0]) : slot === 'body' ? b.pos('torso', [0, 0.4, 0.3]) : b.pos('core', [0, 0.1, 0]); return this.st.R.toScreen(p); }
}

// ---------- 奪冠 ----------
export function trophyGeo() {
  const g = new Geo(), AU = '#ffc22e';
  g.put(cyl(0.42, 0.46, 0.2, 28, 0.04), { color: '#1c2b4a', at: [0, 0.1, 0] }); g.put(cyl(0.34, 0.36, 0.14, 28, 0.03), { color: '#e8412f', at: [0, 0.26, 0] }); g.put(cyl(0.09, 0.14, 0.34, 18, 0.02), { color: AU, mat: 'steel', at: [0, 0.48, 0] }); g.put(sphere(0.12, 18), { color: AU, mat: 'steel', at: [0, 0.6, 0] });
  g.put(lathe([[0, 0.66], [0.16, 0.68], [0.36, 0.86], [0.44, 1.14], [0.46, 1.4], [0.5, 1.44], [0.44, 1.46], [0.4, 1.4], [0.36, 1.12], [0, 0.9]], 36, 50), { color: AU, mat: 'steel' });
  g.pair(torus(0.2, 0.045, 20, 10, Math.PI * 1.35), { color: AU, mat: 'steel', at: [0.5, 1.12, 0], rot: [0, 0, -Math.PI * 0.68] });
  g.put(extrude(gearShape(0.2, 10, 0.05), 0.06, 0.012), { color: '#ffffff', at: [0, 1.14, 0.43], rot: [-0.18, 0, 0] }); g.put(plane(0.2, 0.2), { color: '#ffffff', decal: decal('bolt'), at: [0, 1.14, 0.466], rot: [-0.18, 0, 0] });
  return g;
}
class ChampionMode {
  constructor(st, o) {
    this.st = st; this.t = 0; this.bot = st.playerBot(o.loadout, o.paint, o.starter); this.foes = FOE_IDS.map((id) => st.foeBot(id)); this.foes.forEach((f) => { f.armor = 0; f.tintCol = null; f.flash = 0; }); this.bot.tintCol = null; this.shift = o.shift || 0;
    const pod = st.cached('podium', () => { const g = new Geo(); g.put(box(2.3, 0.7, 1.9, 0.08), { color: '#ffffff', at: [0, 0.35, 0] }); g.put(box(2.34, 0.14, 1.94, 0.05), { color: '#ffc226', at: [0, 0.68, 0] }); g.put(plane(0.36, 0.48), { color: '#e8412f', at: [0, 0.33, 0.972], decal: decal('n1') }); g.put(box(0.62, 0.52, 0.02, 0.01), { color: '#e8412f', at: [0, 0.32, 0.95] }); return g; });
    this.pod = { mesh: pod, m: m4.trs([0, 0, 0]) }; this.cup = { mesh: st.cached('trophy', trophyGeo), m: m4.ident() };
    this.cam = { eye: [0, 2, 9], at: [0, 1.5, 0], fov: 0.62, range: 5, dof: 1, shadowAt: [0, 1, 0], shadowR: 6.4, shift: [0, 0] };
  }
  update(dt) {
    this.t += dt; const t = this.t, st = this.st, P = this.bot.pose, k = smooth(0.4, 1.1, t); Object.assign(P, blankPose()); const hop = Math.max(0, Math.sin(t * 5.4)) * 0.12; P.y = hop; P.nod = -0.1;
    this.bot.cheer(k);
    this.bot.update(m4.trs([-0.36, 0.75, 0], [0, 0.18, 0]), st.time, dt);
    this.cup.m = m4.trs([0.86, 0.75 + (1 - ease.back(clamp((t - 0.5) / 0.6))) * 2.6, 0.35], [0, t * 0.9, 0], 0.92);
    const pos = [[-2.6, -1.3], [2.7, -1.5], [-3.5, 0.5], [3.4, 0.6], [-1.5, -2.6], [1.6, -2.9], [-0.1, -3.4]];
    this.foes.forEach((f, i) => { const Q = f.pose; Object.assign(Q, blankPose()); const j = Math.max(0, Math.sin(t * (5 + (i % 3) * 0.6) + i * 1.3)); Q.y = j * 0.15; Q.rs = -0.7 - 0.5 * j; Q.ls = -0.7 - 0.5 * j; Q.ro = 0.3 * j; Q.lo = 0.3 * j; Q.wy = 0.3 + j * 0.2; Q.tail = -0.2 + j * 0.3; f.update(m4.trs([pos[i][0], 0.01, pos[i][1]], [0, -pos[i][0] * 0.16, 0], 0.9), st.time + i, dt); });
    if (Math.random() < dt * 26) st.fx.confetti([(Math.random() - 0.5) * 6, 5, 0.4], 1, 2); if (t > 0.6 && !this.shot) { this.shot = 1; st.fx.cannon([-3.6, 0.2, 1], 1, 70); st.fx.cannon([3.6, 0.2, 1], -1, 70); } if (t % 4 < dt && t > 3) { st.fx.cannon([-3.8, 0.2, 0.6], 1, 34); st.fx.cannon([3.8, 0.2, 0.6], -1, 34); }
    st.fx.update(dt); const C = this.cam, asp = innerWidth / innerHeight, far = asp < 1.5 ? 1.5 / asp : 1, a = Math.sin(t * 0.14) * 0.3, r = (7.4 + (1 - ease.out(clamp(t / 1.8))) * 4) * far; C.eye = [Math.sin(a) * r, 2.1, Math.cos(a) * r]; C.at = [0, 1.62, 0]; C.shift = [lerp(0, this.shift, smooth(0.8, 2, t)), 0]; C.focus = r;
  }
  scene() { const w = this.st.arena; return { world: w, env: w.env, items: [...w.items, this.pod, this.cup, ...this.bot.items, ...this.foes.flatMap((f) => f.items)], insts: w.insts, shells: [], fx: this.st.fx, time: this.st.time, cheer: 0.9, farDirty: w.farDirty }; }
}
