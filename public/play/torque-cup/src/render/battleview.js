// 戰鬥重播。規則已經先算完，這裡只負責把事件表演出來。
// 時間軸：1 回合 = this.tk 秒；大招、模組、變身前後會多插一小段停頓，讓人看清楚。
// 節奏看整場長短：回合少的打慢一點看得清楚，回合多的打快一點不拖，一場大多落在 20～40 秒。
import { PlayerBot } from './playerbot.js';
import { FoeBot } from './foes.js';
import { FX } from './fx.js';
import { blankPose } from './actor.js';
import { ARM, OFFARM, SKILL, CAST, FOE, REACT, evalClip } from './clips.js';
import { m4, v3, clamp, lerp, smooth, damp, ease } from './math.js';
import { Geo, sphere, cyl } from './geo.js';
import { CHIPS, PARTS } from '../rules/data.js';
import { T } from '../rules/tuning.js';

const LUNGE = 1.35, GAP = 1.5;
const ELEM = {
  fire: { col: '#ff6a2a', hi: '#ffc13d', tint: [1.0, 0.42, 0.16, 0.24] }, cold: { col: '#5cc4f2', hi: '#e6f8ff', tint: [0.45, 0.82, 1.0, 0.34] },
  elec: { col: '#ffc51a', hi: '#fff6c2', tint: [1.0, 0.86, 0.3, 0.16] }, wind: { col: '#35c592', hi: '#dcfff0', tint: null },
};
const EL_NAME = { fire: '燒軟了', cold: '凍住了', elec: '反應變慢', wind: '看不清楚' };
const STATUS_TICKS = { stun: 0, blind: T.blindTicks, poison: T.poisonTicks };
const DEBUFF = { jam: ['weaken', T.weakenTicks], loosen: ['imperil', T.imperilTicks], glue: ['glue', T.glueTicks], mute: ['mute', T.silenceTicks] };
const BUFF = { barrier: ['barrier', T.protectionTicks], repair: ['regen', T.regenTicks], overclock: ['haste', T.hasteTicks], frenzy: ['frenzy', T.frenzyTicks], backup: ['spark', 999], overwhelm: ['overwhelm', 4] };

export class BattleView {
  constructor(stage, o) {
    this.stage = stage; this.R = stage.R; this.fx = stage.fx; this.o = o; this.hud = o.hud; this.audio = stage.audio;
    this.me = stage.playerBot(o.loadout, o.paint, o.starter); this.foe = stage.foeBot(o.foe, o.prep);
    this.foe.armor = 0; this.foe.flash = this.me.flash = 0; this.me.tintCol = this.foe.tintCol = null;
    const S = o.result.stats;
    this.hpMax = { p: S.playerHpMax, e: S.enemyHpMax }; this.hp = { p: S.playerHpMax, e: S.enemyHpMax };
    this.speed = o.speed || 1; this.paused = false; this.pt = 0; this.i = 0; this.done = false; this.t = 0;
    this.freeze = 0; this.shake = 0; this.slow = 1; this.slowT = 0; this.cheer = 0.25; this.white = 0;
    this.st = { p: {}, e: {} }; this.turns = 0; this.cds = {}; this.oc = T.startPressure; this.mp = o.derived.mp;
    this.dizzy = { p: 0, e: 0 }; this.dead = { p: 0, e: 0 }; this.win = { p: 0, e: 0 }; this.punch = 0; this.koT = -1; this.koWho = null; this.tip = {};
    this.cam = { eye: [0, 2.6, 9.6], at: [0, 1.25, 0], fov: 0.6, range: 3.4, dof: 1, shadowAt: [0, 0.8, 0], shadowR: 5.2, shift: [0, 0] };
    this.camW = { skill: 0, charge: 0, ko: 0 };
    this.extras(); this.pace(o.result, o.quick ? 0.95 : 2.5);
    this.hud.start(this);
  }
  extras() {
    const S = this.stage;
    this.shell = S.cached('shell', () => new Geo().put(sphere(1, 30), { color: '#ffffff' }));
    this.goo = S.cached('goo', () => { const g = new Geo(); g.put(cyl(0.9, 1.05, 0.07, 30, 0.03), { color: '#ffd84a', at: [0, 0.03, 0] }); for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.7 + (i % 3) * 0.18; g.put(sphere(0.2 + (i % 2) * 0.07, 14), { color: i % 3 ? '#ffd84a' : '#ffe58a', at: [Math.cos(a) * r, 0.05, Math.sin(a) * r], scale: [1, 0.5, 1] }); } return g; });
    this.splat = S.cached('splat', () => { const g = new Geo(); const c = ['#ff5fa2', '#ff5fa2', '#ffffff', '#ff5fa2']; for (const [x, y, r, k] of [[0, 0, 0.15, 0], [0.13, 0.05, 0.085, 1], [-0.13, -0.03, 0.09, 1], [0.05, -0.12, 0.07, 1], [-0.06, 0.11, 0.075, 3], [0.17, -0.07, 0.04, 1], [0.02, -0.2, 0.035, 1]]) g.put(sphere(r, 14), { color: c[k], at: [x, y, 0], scale: [1, 1, 0.35] }); return g; });
    this.gooIt = { mesh: this.goo, m: m4.ident(), hidden: true, noShadow: true }; this.splatIt = { mesh: this.splat, m: m4.ident(), hidden: true, noShadow: true };
    this.shellIt = { mesh: this.shell, m: m4.ident(), color: [0.36, 0.72, 1, 0], kind: 0, hit: 0 };
  }

  // ---------- 事件 → 時間軸 ----------
  // 一場大約 20 到 40 秒：回合越多，每回合越快。招式停頓加起來還是太久的話，超過 36 秒的部分只留三成，整場一起收緊
  pace(r, intro) {
    const n = Math.max(1, r.time), out = 2.5; this.tk = clamp((10 + 0.42 * n) / n, 0.58, 1.2); this.zip = 1; this.build(r.events, intro);
    const over = this.endAt + out - 36; if (over <= 0) return;
    this.zip = (36 + over * 0.3 - out - intro) / (this.endAt - intro); this.tk *= this.zip; this.build(r.events, intro);
  }
  build(events, intro) {
    let ins = intro, off = 0, lastT = 0, act = null; const Z = this.zip, M = this.marks = [], moves = { p: [], e: [] }, reacts = { p: [], e: [] }, map = [[0, intro]];
    let foeN = 0, dodge = 0, swing = 0, charge = null; this.holds = []; this.stuns = { p: [], e: [] }; this.phaseAt = null;
    const foeClips = FOE[this.o.foe];
    events.forEach((e, idx) => {
      if (e.t !== lastT) { ins += off; off = 0; lastT = e.t; }
      const chip = e.k === 'act' && e.who === 'p' && e.chip ? CHIPS[e.chip] : null; let post = 0;
      if (e.k === 'act' || e.k === 'charge' || e.k === 'phase' || e.k === 'revive') { ins += off; off = 0; }
      if (chip) ins += Z * (chip.kind === 'skill' ? 0.34 : chip.elem ? 0.26 : 0.2);
      if (e.k === 'act' && e.who === 'e' && e.special) ins += Z * (charge ? 0.12 : 0.3);
      if (e.k === 'phase') ins += Z * 0.35; if (e.k === 'revive') ins += Z * 0.7;
      let pt = (e.t / 100) * this.tk + ins + off;
      if (e.k === 'act' || e.k === 'charge' || e.k === 'phase' || e.k === 'ko') map.push([e.t, pt]);
      if (e.k === 'act') {
        act = { who: e.who, chip: e.chip, special: e.special, at: pt, n: 0 };
        let clip;
        if (e.who === 'p') {
          if (!chip) { const r = this.o.loadout.right, l = this.o.loadout.left; clip = ARM[r.base]; act.basic = true; if (l && this.me.style === 'dual') act.off = OFFARM[l.base]; }
          else if (chip.kind === 'skill') { clip = SKILL[e.chip]; if (clip.multi) act.gap = clip.gap; if (e.chip === 'spray' && this.o.loadout.left) clip = SKILL.spray; }
          else clip = chip.elem ? CAST.elem : CAST.buff;
          if (chip && !chip.elem && chip.kind === 'module') post = 0.2;
          swing++;
        } else {
          const sp = e.special; clip = sp ? foeClips[sp] : foeClips.basic[foeN++ % foeClips.basic.length]; act.gap = clip.gap || 0.16; act.sub = clip.hits;
          if (sp && charge) { charge.end = pt; this.holds.push(charge); charge = null; }
        }
        act.clip = clip; moves[e.who].push({ clip, at: pt, big: !!(chip && chip.kind === 'skill') || !!e.special, cam: clip.cam || (e.special ? 1 : 0), tool: true, arm: e.who === 'p' ? 'R' : null });
      }
      if (e.k === 'charge') { charge = { from: pt, end: null, name: e.name, pose: foeClips.hold }; post = 0.1; }
      if (e.k === 'interrupt' && charge) { charge.end = pt; charge.cut = true; this.holds.push(charge); charge = null; }
      if (e.k === 'phase') { this.phaseAt = pt; if (charge) { charge.end = pt; charge.cut = true; this.holds.push(charge); charge = null; } post = 1.15; }
      if (e.k === 'revive') post = 0.6;
      if (e.k === 'hit') {
        if (e.multi && act && act.gap) { off = Z * act.gap * e.multi; pt = (e.t / 100) * this.tk + ins + off; }
        if (e.off) { off = Z * 0.17; pt = (e.t / 100) * this.tk + ins + off; if (act && act.off) moves.p.push({ clip: act.off, at: pt, tool: true, arm: 'L', add: true }); }
        if (act && act.chip === 'flurry') moves.p.push({ clip: (e.multi % 2 ? OFFARM : ARM)[(e.multi % 2 && this.o.loadout.left ? this.o.loadout.left : this.o.loadout.right).base], at: pt, k: 0.8, fast: 0.5, add: true, tool: true, arm: e.multi % 2 ? 'L' : 'R' });
        if (act && act.sub && e.who === 'e') moves.e.push({ clip: act.sub[(e.multi || 0) % act.sub.length], at: pt, add: true, fast: 0.6 });
        const tgt = e.who === 'p' ? 'e' : 'p', frac = e.dmg / this.hpMax[tgt], add = (clip, k = 1) => reacts[tgt].push({ clip, at: pt, k });
        if (e.src === '反擊' && e.who === 'p') moves.p.push({ clip: REACT.counter, at: pt + 0.12, add: true });
        if (e.kind === 'miss') add(dodge++ % 2 ? REACT.dodgeL : REACT.dodgeR);
        else if (e.kind === 'parry') add(REACT.parry);
        else if (e.kind === 'block') add(REACT.block);
        else if (e.kind === 'halfblock') { add(REACT.block); add(REACT.flinch, 0.5); }
        else if (e.kind === 'halfparry') { add(REACT.parry); add(REACT.flinch, 0.5); }
        else if (frac > 0.13 || (e.special && frac > 0.09)) add(REACT.heavy, clamp(0.6 + frac * 2, 0.7, 1.15));
        else add(REACT.flinch, clamp(0.35 + frac * 9, 0.35, 1.15) * (e.kind === 'glance' || e.kind === 'half' || e.kind === 'resist' ? 0.6 : 1));
      }
      if (e.k === 'status' && e.id === 'stun') this.stuns.e.push({ t: e.t, pt, ticks: e.ticks });
      if (e.k === 'pstatus' && e.id === 'stun') this.stuns.p.push({ t: e.t, pt, ticks: e.ticks });
      M.push({ pt, e, idx }); if (post) { ins += Z * post; map.push([e.t, pt + Z * post]); }
    });
    M.forEach((m, i) => { m.i = i; }); M.sort((a, b) => a.pt - b.pt || a.i - b.i);
    this.map = map; this.endAt = M[M.length - 1].pt;
    for (const w of ['p', 'e']) {
      const mv = moves[w].sort((a, b) => a.at - b.at), main = mv.filter((x) => !x.add);
      main.forEach((m, i) => { const pv = main[i - 1], nx = main[i + 1]; m.pk = Math.min(1, pv ? ((m.at - pv.at) * 0.56) / m.clip.pre : 1); m.qk = Math.min(1, nx ? ((nx.at - m.at) * 0.56) / m.clip.post : 1); });
      for (const m of mv) if (m.add) { m.pk = m.fast || 0.62; m.qk = m.fast || 0.7; }
      for (const m of mv) { m.from = m.at - m.clip.pre * m.pk; m.to = m.at + m.clip.post * m.qk; m.k = m.k || 1; }
      reacts[w].sort((a, b) => a.at - b.at);
    }
    this.moves = moves; this.reacts = reacts;
    for (const w of ['p', 'e']) for (const s of this.stuns[w]) s.end = this.ptOf(s.t + s.ticks * 100);
  }
  ptOf(t) { const M = this.map; for (let i = M.length - 1; i >= 0; i--) if (M[i][0] <= t) return M[i][1] + ((t - M[i][0]) / 100) * this.tk; return M[0][1]; }
  // 播放時間 → 回合數（給計時器）
  ticks() { const M = this.map; for (let i = M.length - 1; i >= 0; i--) if (M[i][1] <= this.pt) { const nx = M[i + 1]; const t = M[i][0] / 100 + (this.pt - M[i][1]) / this.tk; return nx ? Math.min(t, nx[0] / 100) : t; } return 0; }

  // ---------- 每一格 ----------
  update(rdt) {
    this.t += rdt;
    let dt = this.paused ? 0 : rdt;
    if (this.freeze > 0) { this.freeze -= rdt * Math.max(1, this.speed * 0.8); dt *= 0.04; }
    if (this.slowT > 0) { this.slowT -= rdt; dt *= this.slow; }
    const adv = dt * (this.koT >= 0 ? 1 : this.speed); this.pt += adv; this.adv = adv;
    while (this.i < this.marks.length && this.marks[this.i].pt <= this.pt) { this.apply(this.marks[this.i].e, false); this.i++; if (this.freeze > 0 && this.speed < 4) break; }
    this.animate(adv, rdt); this.ambient(adv); this.fx.update(this.paused ? 0 : Math.min(0.05, adv * (this.speed > 1 ? 0.8 : 1)));
    this.camera(rdt); this.hud.frame(this, rdt);
    if (this.koT >= 0) { this.koT += this.paused ? 0 : rdt; if (this.koT > 2.5 && !this.done) this.finish(); }
    this.cheer = damp(this.cheer, this.koT >= 0 ? 1 : 0.22, 1.6, rdt); this.shake = damp(this.shake, 0, 9, rdt); this.punch = damp(this.punch, 0, 7, rdt);
  }
  finish() { this.done = true; this.o.onEnd && this.o.onEnd(); }
  skip() { while (this.i < this.marks.length) { this.apply(this.marks[this.i].e, true); this.i++; } this.pt = Math.max(this.pt, this.endAt); this.koT = Math.max(this.koT, 2.4); /* 鏡頭直接就位：結果頁馬上會蓋住右邊，不能還停在倒地的那台 */ this.slowT = 0; this.freeze = 0; this.hud.sync(this); if (this.koWho) { this.dead[this.koWho] = 1; this.win[this.koWho === 'p' ? 'e' : 'p'] = 1; } if (!this.done) this.finish(); }

  poseOf(w, dt) {
    const bot = w === 'p' ? this.me : this.foe, P = bot.pose, z = blankPose(); Object.assign(P, z);
    const pt = this.pt, MV = this.moves[w], RE = this.reacts[w]; let near = 0, big = 0;
    for (const m of MV) { if (m.from > pt) { if (m.from > pt + 2) break; continue; } if (m.to < pt) continue; const d = pt - m.at; evalClip(m.clip, d < 0 ? d / m.pk : d / m.qk, P, m.k); if (m.cam) big = Math.max(big, m.cam * smooth(m.from - 0.1, m.at - 0.08, pt) * (1 - smooth(m.at + 0.1, m.to + 0.1, pt))); near = Math.max(near, 1 - Math.abs(d) / 0.5); }
    P.x *= LUNGE;
    for (const r of RE) { if (r.at - 0.2 > pt) break; if (r.at + 0.7 < pt) continue; evalClip(r.clip, pt - r.at, P, r.k); }
    if (w === 'e') for (const h of this.holds) if (pt > h.from - 0.05 && pt < h.end + 0.3) { const k = smooth(h.from, h.from + 0.4, pt) * (h.cut ? 1 - smooth(h.end, h.end + 0.18, pt) : 1 - smooth(h.end - 0.24, h.end - 0.1, pt)); const j = Math.sin(this.t * 46) * 0.018 * smooth(h.from, h.end, pt); for (const f in h.pose) P[f] += h.pose[f] * k; P.z += j * k; P.twist += j * 2 * k; }
    let dz = 0; for (const s of this.stuns[w]) if (pt >= s.pt && pt < s.end && this.koT < 0) dz = 1;
    this.dizzy[w] = damp(this.dizzy[w], dz, 12, dt); P.dizzy = this.dizzy[w]; if (dz) { P.crouch += 0.08; P.rs += 0.35 * this.dizzy[w]; P.ls += 0.35 * this.dizzy[w]; }
    // 倒地與勝利
    const dd = this.dead[w]; if (this.koWho === w) this.dead[w] = Math.min(1, dd + dt / 0.8);
    if (dd > 0) { const u = clamp(dd), b = u < 0.62 ? ease.in(u / 0.62) : 1 - Math.sin(((u - 0.62) / 0.38) * Math.PI) * 0.05; const wide = bot.cfg && (bot.cfg.wide || bot.cfg.caster || bot.cfg.low); P.dead = u; if (bot.cfg && bot.cfg.fly) { P.y -= b * 0.82; P.roll += b * 0.5; P.pitch -= b * 0.3; P.x -= b * 0.4; } else if (wide) { P.pitch -= b * 0.42; P.x -= b * 0.3; P.lean += b * 0.3; P.nod += b * 0.5; P.y -= bot.cfg.low ? b * 0.34 : 0; P.y += Math.sin(u * Math.PI) * 0.2; } else { P.pitch -= b * 1.42; P.x -= b * 0.9; P.y += b * 0.24 + Math.sin(u * Math.PI) * 0.3; P.rs -= b * 1.2; P.ls -= b * 1.2; P.ro += b * 0.7; P.lo += b * 0.7; } }
    if (this.win[w] > 0 || (this.koWho && this.koWho !== w && this.koT > 0.5)) {
      this.win[w] = Math.min(1, this.win[w] + dt * 2.2); const k = ease.out(this.win[w]), hop = Math.max(0, Math.sin(this.t * 6.2)) * 0.16 * k * (this.t % 5 < 2.4 ? 1 : 0.15); P.y += hop; P.sq += hop ? -0.02 : 0;
      if (bot.cheer) bot.cheer(k); else { P.rs -= 2.1 * k; P.ro += 0.25 * k; P.re += 0.7 * k; P.ls -= 1.9 * k; P.lo += 0.25 * k; P.le += 0.6 * k; } if (bot.cfg && bot.cfg.weapon) { P.wy += 0.5 * k; P.wp -= 0.3 * k; } if (bot.by.shovel) P.wy += 0.5 * k; P.lean -= 0.12 * k; P.nod -= 0.12 * k;
    }
    if (pt < 1.4 && !this.o.quick) { const u = Math.max(0, Math.sin(pt * 5 + (w === 'p' ? 0 : 1.6))) * 0.12 * (1 - smooth(1.0, 1.4, pt)); P.y += u; }
    return { near, big };
  }
  animate(dt, rdt) {
    const a = this.poseOf('p', dt), b = this.poseOf('e', dt); this.camW.skill = Math.max(a.big, b.big * 0.8);
    const faceP = Math.PI / 2 - 0.3 * (1 - clamp(a.near) * 0.6) - (this.koWho === 'e' ? this.win.p * 0.85 : 0), faceE = -Math.PI / 2 + 0.34 * (1 - clamp(b.near) * 0.6) + (this.koWho === 'p' ? this.win.e * 0.85 : 0);
    const inX = this.o.quick ? 0 : ease.out(clamp(this.pt / 0.8)), off = this.o.quick ? 0 : (1 - inX) * 2.6;
    this.me.update(m4.trs([-GAP - off, 0.01, 0], [0, faceP, 0]), this.t, dt); this.foe.update(m4.trs([GAP + off, 0.01, 0], [0, faceE, 0]), this.t + 3, dt);
    for (const w of [this.me, this.foe]) w.flash = damp(w.flash, 0, 22, rdt);
    this.trail(); this.attach(dt);
  }
  tipOf(w, arm) { const b = this.me; if (w === 'p') return b.two ? b.pos('big', [0, 0, b.loadout.right.base === 'shears' ? 1.25 : 0.86]) : b.pos('el' + arm, [0, b.by['el' + arm] && arm === 'L' && b.shield ? -0.3 : -0.86, 0]); return this.foe.muzzle(); }
  trail() {
    const coat = this.o.loadout.right.prefix, cc = { fire: '#ff8a3c', cold: '#9fe2ff', elec: '#ffd84a', wind: '#7ff0c0', mirror: '#ffffff' }[coat] || '#ffffff';
    for (const w of ['p', 'e']) for (const arm of w === 'p' ? ['R', 'L'] : ['R']) {
      const key = w + arm; let on = null; for (const m of this.moves[w]) { if (m.from > this.pt) break; if (m.tool && (w === 'e' || m.arm === arm || this.me.two) && this.pt > m.at - 0.12 * m.pk && this.pt < m.at + 0.12 * m.qk) on = m; }
      const p = on ? this.tipOf(w, arm) : null, q = this.tip[key];
      if (p && q) { const d = v3.mul(v3.sub(p, q), 0.5), L = v3.len(d); if (L > 0.03 && L < 1.2) this.fx.add({ type: FX.bolt, p: v3.lerp(p, q, 0.5), dir: v3.mul(d, 1.12), s: [on.big ? 0.2 : 0.12, 0.02], c: [w === 'p' ? cc : '#ffffff', '#ffffff'], a: [on.big ? 0.62 : 0.4, 0], life: 0.15 }); }
      this.tip[key] = p;
    }
  }
  attach(dt) {
    const c = this.me.center(), s = this.st, sh = this.shellIt, on = s.p.barrier && this.koT < 0 ? 1 : 0;
    sh.color[3] = damp(sh.color[3], on, 9, dt); sh.hit = damp(sh.hit, 0, 7, dt); sh.m = m4.trs([c[0], 1.12, c[2]], [0, this.t * 0.3, 0], [1.08, 1.32, 1.08].map((x) => x * (0.6 + 0.4 * ease.out(clamp(sh.color[3])))));
    const f = this.foe, e = f.cfg.eyes; f.wipe = !!s.e.blind; this.splatIt.hidden = !s.e.blind || this.dead.e > 0.6; if (!this.splatIt.hidden) this.splatIt.m = m4.mul(f.by.head.w, m4.trs([e[0] * 0.3, e[1] - 0.01, e[2] + 0.03], [0, 0, 0.2], 1.25));
    this.gooIt.hidden = !s.e.glue; if (s.e.glue) { this.gooIt.m = m4.trs([GAP, 0.02, 0], [0, 0.4, 0], 0.98); }
    let tint = null; for (const k of ['cold', 'fire', 'elec']) if (s.e['el_' + k] && ELEM[k].tint) tint = ELEM[k].tint; f.tintCol = tint; this.me.tintCol = s.p.acid ? [0.62, 0.85, 0.12, Math.min(0.34, 0.07 * s.p.acid.n)] : null;
    if (this.phaseAt && this.pt > this.phaseAt) f.armor = Math.max(f.armor, ease.back(clamp((this.pt - this.phaseAt - 0.25) / 0.4)));
  }
  ambient(dt) {
    if (dt <= 0) return; this.acc = (this.acc || 0) + dt; if (this.acc < 0.09) return; this.acc = 0; const fx = this.fx, R = Math.random, s = this.st;
    const e = this.foe.center(), p = this.me.center(), hd = this.foe.pos('head', [0, 0.62, 0]), ph = this.me.pos('head', [0, 0.62, 0]);
    if (this.dizzy.e > 0.5) this.stars(hd); if (this.dizzy.p > 0.5) this.stars(ph);
    if (s.e.bleed && R() < 0.6) fx.oil([e[0] + (R() - 0.5) * 0.4, e[1] - 0.1, e[2] + 0.35], 1);
    if (s.e.poison && R() < 0.5) { const a = [e[0] + (R() - 0.5) * 0.8, e[1] + (R() - 0.5) * 0.9, e[2] + 0.4]; fx.lightning(a, v3.add(a, [(R() - 0.5) * 0.7, (R() - 0.5) * 0.7, 0.1]), '#b06bff', 0.55); }
    if (s.e.el_cold && R() < 0.5) fx.rise(e, FX.snow, '#ffffff', 1, 0.6); if (s.e.el_fire && R() < 0.6) fx.smoke([e[0] + (R() - 0.5) * 0.6, e[1] + 0.3, e[2] + 0.3], 1, '#ffd9b8', 0.6);
    if (s.e.el_wind && R() < 0.8) { const a = this.t * 9 + R(); fx.add({ type: FX.bolt, p: [e[0] + Math.cos(a) * 0.9, 0.5 + R() * 1.4, e[2] + Math.sin(a) * 0.9], dir: [-Math.sin(a) * 0.24, 0.04, Math.cos(a) * 0.24], s: [0.05, 0.01], c: '#bff5dc', a: [0.8, 0], life: 0.3 }); }
    if (s.p.acid && R() < 0.3 + s.p.acid.n * 0.1) fx.acid([p[0] + (R() - 0.5) * 0.7, p[1] + (R() - 0.3) * 0.7, p[2] + 0.3], 1, 0.5);
    if (s.p.haste && R() < 0.8) fx.add({ type: FX.bolt, p: [p[0] - 0.7 - R() * 0.4, 0.3 + R() * 1.7, p[2] + (R() - 0.5) * 0.9], dir: [0.24, 0, 0], s: [0.028, 0.01], c: '#ffffff', a: [0.8, 0], life: 0.2, v: [-2.4, 0, 0] });
    if (s.p.frenzy && R() < 0.8) fx.smoke(this.me.pos('core', [R() < 0.5 ? -0.3 : 0.3, 0.75, -0.1]), 1, '#ffffff', 0.75, 2.2);
    if (this.dead.e > 0.7 && R() < 0.5) fx.smoke([e[0], 0.6, e[2]], 1, '#dcdfe6', 0.9, 1.3); if (this.dead.p > 0.7 && R() < 0.5) fx.smoke([p[0], 0.6, p[2]], 1, '#dcdfe6', 0.9, 1.3);
    if (this.koT > 0.2 && this.koT < 14 && R() < 0.5) fx.confetti([(R() - 0.5) * 5, 4.6, 0.5], 1, 1.6);
  }
  stars(c) { const n = 3; for (let i = 0; i < n; i++) { const a = this.t * 5 + (i / n) * 6.283; this.fx.add({ type: FX.star, p: [c[0] + Math.cos(a) * 0.42, c[1] + Math.sin(a * 1.3) * 0.05, c[2] + Math.sin(a) * 0.42], s: 0.115, c: '#ffd23b', a: [1, 0.5], life: 0.1, rot: this.t * 4 + i }); } }

  camera(dt) {
    const C = this.cam, w = this.camW, mid = (this.me.pose.x - this.foe.pose.x) * 0.25, t = this.t;
    let hold = 0; for (const h of this.holds) if (this.pt > h.from && this.pt < h.end) hold = 1; w.charge = damp(w.charge, hold, 3, dt); w.sk = damp(w.sk || 0, w.skill, 7, dt);
    const s = w.sk, c = w.charge, asp = this.R.canvas.clientWidth / Math.max(1, this.R.canvas.clientHeight), far = asp < 1.5 ? 1.5 / asp : 1;
    let eye = [Math.sin(t * 0.23) * 0.5 + mid - c * 0.9 + s * 0.35, 2.35 - c * 0.85 - s * 0.35 + Math.sin(t * 0.31) * 0.1, (7.9 - s * 1.3 - c * 0.5) * far], at = [mid * 0.8 + c * 0.35, 1.2 + c * 0.24, 0], fov = 0.62;
    if (this.pt < 1.6 && !this.o.quick) { const k = 1 - ease.out(clamp(this.pt / 1.6)); eye[2] += k * 3.4; eye[1] += k * 1.7; }
    if (this.koT >= 0) { const lose = this.koWho === 'e' ? 1 : -1, u = smooth(0.0, 0.35, this.koT) * (1 - smooth(1.3, 2.3, this.koT)), v = smooth(1.3, 2.4, this.koT); eye = v3.lerp(eye, [lose * 0.9, 1.35, 5.4 * far], u); at = v3.lerp(at, [lose * 1.6, 0.95, 0], u); const a = Math.sin(this.koT * 0.17) * 0.5, wx = -lose * GAP; eye = v3.lerp(eye, [wx + Math.sin(a) * 5.4 * far, 1.7, Math.cos(a) * 5.4 * far], v); at = v3.lerp(at, [wx, 1.28, 0], v); C.shift = [(this.o.endShift || 0) * v, 0]; }
    const k = this.shake * 0.09; eye[0] += Math.sin(t * 71) * k; eye[1] += Math.cos(t * 83) * k; at[0] += Math.sin(t * 67) * k * 0.6; at[1] += Math.cos(t * 59) * k * 0.6;
    C.eye = eye; C.at = at; C.fov = fov * (1 - this.punch * 0.05); C.focus = v3.len(v3.sub(eye, [at[0], 1.1, 0])); C.range = 3.3; C.shadowAt = [0, 0.8, 0];
  }
  scene(arena) { return { env: arena.env, items: [...arena.items, ...this.me.items, ...this.foe.items, this.gooIt, this.splatIt], insts: arena.insts, shells: this.shellIt.color[3] > 0.02 ? [this.shellIt] : [], fx: this.fx, time: this.t, cheer: this.cheer, white: this.white, farDirty: arena.farDirty }; }

  // ---------- 事件演出 ----------
  at(w, dy = 0) { const b = w === 'p' ? this.me : this.foe, c = b.center(); return [c[0], c[1] + dy, c[2] + 0.35]; }
  head(w) { const b = w === 'p' ? this.me : this.foe; return [b.center()[0], Math.max(1.5, b.height * 0.94), 0.3]; }
  pop(w, text, cls, o = {}) { if (!this.quiet) this.hud.pop(this.head(w), text, cls, { side: w, ...o }); }
  play(n, v, r) { if (!this.quiet && this.audio) this.audio.play(n, v, r); }
  bump(sh, fr = 0) { this.shake = Math.max(this.shake, sh); this.punch = Math.max(this.punch, sh); this.freeze = Math.max(this.freeze, fr); }
  damage(w, n) { this.hp[w] = Math.max(0, this.hp[w] - n); this.hud.hp(w, this.hp[w], this.hpMax[w], this.quiet); }
  set(w, id, ticks, n) { this.st[w][id] = { until: this.pt + ticks * this.tk, ticks, n: n || 0 }; this.hud.status(w, this.st[w]); }
  unset(w, id) { delete this.st[w][id]; this.hud.status(w, this.st[w]); }

  apply(e, quiet) {
    this.quiet = quiet; const fx = this.fx, S = this.st;
    if (!quiet) for (const w of ['p', 'e']) for (const id in S[w]) if (id.startsWith('el_') && S[w][id].until < this.pt) this.unset(w, id);
    switch (e.k) {
      case 'start': this.oc = e.oc; this.mp = e.mp; this.hud.gauges(this.oc, this.mp); if (!quiet) { this.hud.fight(); this.play('horn'); this.cheer = 0.8; } break;
      case 'act': {
        if (e.who === 'p') {
          this.turns++; if (e.chip) { this.oc = e.oc; this.mp = e.mp; this.cds[e.chip] = this.turns + CHIPS[e.chip].cd; } this.hud.program(e.chip ? e.slot : -1, this); this.hud.gauges(this.oc, this.mp);
          if (e.chip && !quiet) { const c = CHIPS[e.chip]; this.hud.shout('p', c.name, c.kind); if (c.kind === 'skill') this.play('skill'); if (c.elem) this.element(c.elem); }
        } else if (e.special && !quiet) { this.hud.shout('e', e.name, 'foe'); this.hud.charge(null); this.foeSpecial(e.special); } else if (!quiet) this.foeBasic();
        break;
      }
      case 'hit': this.onHit(e); break;
      case 'strike': { this.damage('e', e.dmg); if (!quiet) { const q = this.at('e'); this.pop('e', e.dmg, 'num ' + e.elem, { small: 1 }); if (e.elem === 'void') this.fx.hit(q, 1, 0.8, '#dff1ff'); else this.elemPuff(q, e.elem, 5); } break; }
      case 'explode': { this.damage('e', e.dmg); if (!quiet) { const q = this.at('e'); fx.hit(q, 1, 2, ELEM[e.elem].col); fx.smoke(q, 10, ELEM[e.elem].hi, 1.3); fx.halo(q, ELEM[e.elem].col, 1.4); this.pop('e', e.dmg, 'num crit', { tag: '引爆' }); this.play('boom'); this.bump(1.1, 0.07); this.foe.flash = 0.7; } break; }
      case 'execute': { if (!quiet) { this.pop('e', '拆解！', 'word big'); } this.damage('e', this.hp.e); if (!quiet) { fx.nuts(this.at('e'), 16, 1); fx.hit(this.at('e'), 1, 2.4); this.play('crush'); this.bump(1.6, 0.14); } break; }
      case 'status': this.onStatus(e); break;
      case 'pstatus': if (e.id === 'acid') { if (e.n) this.set('p', 'acid', T.acidTicks, e.n); else this.unset('p', 'acid'); } else { this.set('p', 'stun', e.ticks); this.pop('p', '當機！', 'word bad'); this.play('stun'); } break;
      case 'debuff': { const d = DEBUFF[e.id]; this.set('e', d[0], d[1]); if (!quiet) this.debuffFx(e.id); break; }
      case 'buff': { const b = BUFF[e.id]; this.set('p', b[0], b[1], e.n); if (!quiet) this.buffFx(e.id); break; }
      case 'expire': this.unset(e.who, e.id); if (e.id === 'blind' && this.o.prep === 'blind' && !quiet) this.pop('e', '鏡頭刷乾淨了', 'word mute'); break;
      case 'heal': this.hp.p = e.hp; this.hud.hp('p', e.hp, this.hpMax.p, quiet); if (e.washed) this.unset('p', 'acid'); if (!quiet) { this.pop('p', '+' + e.amt, 'num heal', { small: e.src !== 'patch', tag: e.washed ? '酸蝕洗掉了' : '' }); fx.rise(this.at('p', -0.2), FX.plus, '#27c07f', e.src === 'patch' ? 9 : 2, 0.55); if (e.src === 'patch') this.play('repair'); } break;
      case 'dot': this.damage(e.who, e.dmg); if (e.id === 'bleed') { const n = e.n * 0.8; if (n < 5) this.unset('e', 'bleed'); else { S.e.bleed = { until: 1e9, ticks: 0, n }; this.hud.status('e', S.e); } } if (!quiet) { this.pop(e.who, e.dmg, 'num dot-' + e.id, { small: 1, tag: { bleed: '漏油', poison: '漏電', acid: '酸蝕' }[e.id] }); if (e.id === 'bleed') fx.oil(this.at('e', -0.1), 4); if (e.id === 'acid') { fx.acid(this.at('p', 0.1), 5); this.play('sizzle', 0.5); } } break;
      case 'charge': if (!quiet) { this.hud.charge(e.name, e.ticks * this.tk); this.play('charge'); fx.implode(this.head('e'), '#ffb020', 14); } break;
      case 'interrupt': this.hud.charge(null); if (!quiet) { this.pop('e', '打斷！', 'word good big'); this.play('interrupt'); fx.halo(this.at('e', 0.3), '#ffffff', 1.4); this.bump(0.8, 0.09); this.cheer = 1; } break;
      case 'phase': S.e = this.st.e; this.hud.phase(e.name, quiet); this.hud.charge(null); this.foe.armor = quiet ? 1 : 0; if (!quiet) { fx.smoke(this.at('e'), 16, '#ffe9a8', 1.6); fx.halo(this.at('e'), '#ffc226', 1.8, 3); this.play('phase'); this.bump(1.2, 0.08); this.cheer = 1; } break;
      case 'revive': this.hp.p = e.hp; this.hud.hp('p', e.hp, this.hpMax.p, quiet); this.unset('p', 'spark'); if (!quiet) { this.pop('p', '備用電池，重新開機！', 'word good big'); this.play('revive'); fx.halo(this.at('p'), '#27c07f', 1.6, 3); fx.rise(this.at('p', -0.3), FX.plus, '#27c07f', 16, 0.7); this.cheer = 1; } break;
      case 'oc': this.oc = e.oc; this.hud.gauges(this.oc, this.mp); break;
      case 'immune': if (!quiet) { this.pop('e', this.o.prep === 'stun' ? '避震圈撐住了，敲不暈' : '站穩了，敲不暈', 'word mute'); } break;
      case 'timeout': this.koWho = 'p'; this.koT = 0; if (!quiet) { this.pop('p', '時間到！', 'word bad big'); this.play('horn'); } this.hud.charge(null); break;
      case 'ko': this.koWho = e.who; this.koT = 0; this.hud.charge(null); if (!quiet) { const q = this.at(e.who); fx.hit(q, e.who === 'e' ? 1 : -1, 2.8); fx.nuts(q, 18, e.who === 'e' ? 1 : -1); fx.smoke([q[0], q[1], -0.5], 9, '#ffffff', 1.0); this.bump(2.2, 0.2); this.slow = 0.35; this.slowT = 0.9; this.play('ko'); this.hud.ko(e.who); setTimeout(() => { if (this.stage.mode === this || this.stage.battle === this) { const c = e.who === 'e'; fx.cannon([-3.6, 0.2, -1.6], 1); fx.cannon([3.6, 0.2, -1.6], -1); this.play(c ? 'cheer' : 'aww'); } }, 700); } break;
      default:
    }
    this.quiet = false;
  }
  onHit(e) {
    const w = e.who === 'p' ? 'e' : 'p', dir = e.who === 'p' ? 1 : -1, frac = e.dmg / this.hpMax[w], q = this.quiet, fx = this.fx;
    if (e.dmg) this.damage(w, e.dmg); if (q) return;
    const p = this.at(w, 0.1); p[0] -= dir * 0.35; const bot = w === 'p' ? this.me : this.foe;
    if (e.kind === 'miss') { this.pop(w, w === 'e' ? '揮空' : '閃過', 'word ' + (w === 'e' ? 'mute' : 'good')); this.play('whoosh'); return; }
    if (e.kind === 'parry') { this.pop(w, '架開', 'word ' + (w === 'e' ? 'mute' : 'good')); fx.clank(p); this.play('clang'); return; }
    if (e.kind === 'block') { this.pop(w, '擋下', 'word good'); fx.clank(p); this.play('clang', 1, 0.8); return; }
    const el = ELEM[e.type], heavy = frac > 0.13 || e.crit > 0 || e.special, k = clamp(0.55 + frac * 5 + (e.crit ? 0.35 : 0), 0.55, 2.2), pm = e.calc ? e.calc.pm : 0;
    const armored = w === 'e' && pm >= 0.45 && !el, weak = e.kind !== 'hit';
    let tag = '';
    if (e.full) tag = '輪胎擋掉一截'; else if (e.crit) tag = e.crit > 1 ? `暴擊 ×${e.crit}` : '暴擊'; else if (armored) tag = `裝甲擋掉 ${Math.round(pm * 100)}%`; else if (w === 'e') tag = { glance: '擦到', half: el ? '被抵抗' : '被架住', resist: '被抵抗' }[e.kind] || ''; else tag = { glance: '擦過', halfblock: '擋掉一半', halfparry: '架掉一半', resist: '抗掉一些' }[e.kind] || '';
    this.pop(w, e.dmg, `num ${w === 'p' ? 'hurt' : ''} ${e.crit ? 'crit' : ''} ${weak ? 'weak' : ''} ${armored ? 'armored' : ''} ${el ? e.type : ''}`, { tag, scale: clamp(0.84 + frac * 2.4, 0.84, 1.75), jitter: e.multi || 0 });
    if (el) this.elemPuff(p, e.type, 9); else fx.hit(p, dir, k * (weak ? 0.6 : 1), e.type === 'void' ? '#dff1ff' : '#ffd84a');
    if (armored) { fx.clank(p); this.play('clang', 0.8, 1.2); } else this.play(el ? 'el_' + e.type : heavy ? 'hitBig' : 'hit', clamp(0.55 + frac * 4, 0.55, 1.2), clamp(1 - frac * 0.8, 0.55, 1));
    if (heavy && frac > 0.05) { fx.nuts(p, 3 + Math.round(frac * 26), dir); this.bump(clamp(0.35 + frac * 5, 0.35, 1.8), clamp(0.03 + frac * 0.35, 0.03, 0.13)); fx.dust(p[0] + dir * 0.4, p[2], 0.7); } else this.bump(0.16 + frac * 2);
    bot.flash = Math.max(bot.flash, clamp(0.2 + frac * 2.4, 0.2, 0.55)); if (w === 'p' && this.st.p.barrier) { this.shellIt.hit = 1; this.play('shield', 0.6); }
    if (e.special && (e.special === 'slam' || e.special === 'press')) { fx.quake(p[0] + dir * 0.2, 0.2, 1.3); this.bump(2.2, 0.14); this.play('quake'); }
    if (e.skill === 'shock' || e.skill === 'cleave' || e.skill === 'vital') { fx.quake(p[0] + 0.3, 0.2, 0.9); this.play('quake', 0.6); }
    if (e.skill === 'spray') { for (let i = 0; i < 16; i++) fx.add({ type: FX.ball, p: v3.add(p, [-0.9, 0.5, 0]), v: [3 + Math.random() * 3, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 2], g: 6, s: [0.05, 0.09], c: ['#ff5fa2', '#ff5fa2'], life: 0.4 }); }
  }
  onStatus(e) {
    const q = this.quiet, fx = this.fx;
    if (e.id === 'stun') { this.set('e', 'stun', e.ticks); if (!q) { this.pop('e', '當機！', 'word good'); this.play('stun'); this.cheer = Math.max(this.cheer, 0.7); } return; }
    if (e.id === 'pa') { const had = this.st.e.pa ? this.st.e.pa.n : 0; this.set('e', 'pa', 9999, e.n); if (!q && e.n > had) { this.pop('e', `破甲 ${e.n} 層`, 'word good', { small: 1 }); for (let i = 0; i < 5; i++) fx.nuts(this.at('e'), 1, 1); this.play('crack'); } return; }
    if (e.id === 'bleed') { const had = !!this.st.e.bleed; this.st.e.bleed = { until: 1e9, ticks: 0, n: e.n }; this.hud.status('e', this.st.e); if (!q) { if (!had) this.pop('e', '漏油了', 'word good', { small: 1 }); fx.oil(this.at('e'), 10); this.play('squirt', 0.6); } return; }
    if (e.id.startsWith('el_')) { this.set('e', e.id, 3); if (!q) this.pop('e', EL_NAME[e.id.slice(3)], 'word good', { small: 1 }); return; }
    this.set('e', e.id, e.ticks || STATUS_TICKS[e.id] || 10); if (!q) this.pop('e', { blind: '鏡頭被噴花了', poison: '漏電了' }[e.id], 'word good');
  }
  elemPuff(p, el, n) {
    const fx = this.fx, E = ELEM[el], k = n < 6 ? 0.5 : 1; // 塗層附打每下都有，做小一點，不要蓋住對手
    if (el === 'fire') { fx.smoke(p, n, '#ff9a4a', 0.9 * k, 0.8 * k); fx.hit(p, 1, k < 1 ? 0.65 : 0.9, '#ff7a2a'); } else if (el === 'cold') { for (let i = 0; i < n; i++) fx.add({ type: FX.snow, p, v: [(Math.random() - 0.3) * 4, Math.random() * 3, (Math.random() - 0.5) * 3], g: 4, s: [0.1, 0.05], c: '#e6f8ff', a: [1, 0], life: 0.6, spin: 4 }); fx.halo(p, '#9fe2ff', k < 1 ? 0.55 : 0.8, 1); } else if (el === 'elec') { for (let i = 0; i < 4 * k; i++) fx.lightning(p, v3.add(p, [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, 0.2]), E.col, 0.8); } else { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; fx.add({ type: FX.bolt, p: [p[0] + Math.cos(a) * 0.4, p[1] + Math.sin(a) * 0.4, p[2]], dir: [-Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0], v: [3 - Math.sin(a) * 2, Math.cos(a) * 2, 0], s: [0.06, 0.01], c: ['#ffffff', E.col], a: [0.9, 0], life: 0.35 }); } }
  }
  element(el) {
    const fx = this.fx, a = this.me.two ? this.me.pos('big', [0, 0, 0.7]) : this.me.pos('elR', [0, -0.7, 0]), b = this.at('e');
    if (el === 'fire') fx.jet(a, b, FX.puff, ['#ff7a2a', '#ffb03a', '#ff5426'], 20, { t: 0.3, s: [0.12, 0.34] }); else if (el === 'cold') fx.jet(a, b, FX.snow, ['#ffffff', '#c9efff', '#8fd8ff'], 26, { t: 0.32, s: [0.08, 0.17], end: 0.6 });
    else if (el === 'elec') for (let i = 0; i < 7; i++) fx.lightning(a, v3.add(b, [0, (Math.random() - 0.5) * 0.8, 0]), i % 2 ? '#ffd02e' : '#fff0a0', 1.1, i * 0.03);
    else for (let i = 0; i < 24; i++) { const u = Math.random(), w = i * 0.6; fx.add({ type: FX.bolt, p: [a[0], a[1] + Math.sin(w) * 0.45, a[2] + Math.cos(w) * 0.4], dir: [0.36, Math.cos(w) * 0.05, 0], v: [(b[0] - a[0]) / 0.3, 0, 0], s: [0.06, 0.02], c: ['#ffffff', '#6fe0b4'], a: [0.9, 0.2], life: 0.3 + u * 0.1, delay: i * 0.012 }); }
    this.play('cast_' + el);
  }
  foeBasic() {
    const id = this.o.foe, fx = this.fx, a = this.foe.muzzle(), b = this.at('p');
    if (id === 'tower') { for (let i = 0; i < 4; i++) fx.lightning(a, v3.add(b, [0, (Math.random() - 0.5) * 0.6, 0]), '#ffd02e', 1, i * 0.03); this.play('cast_elec', 0.6); } else this.play('whoosh', 0.35);
  }
  foeSpecial(id) {
    const fx = this.fx, a = this.foe.muzzle(), b = this.at('p');
    if (id === 'spit') { fx.jet(a, b, FX.drop, ['#b6e22e', '#8fce1e', '#d6f56a'], 34, { t: 0.36, g: 5, s: [0.08, 0.14], end: 1 }); this.play('squirt'); }
    if (id === 'storm') {
      const nx = this.marks.slice(this.i, this.i + 4).find((m) => m.e.k === 'hit'), el = nx ? nx.e.type : 'elec', c = this.foe.pos('head', [0, 0.75, 0]);
      if (el === 'elec') for (let i = 0; i < 12; i++) fx.lightning(c, v3.add(b, [(Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1, 0]), i % 2 ? '#ffd02e' : '#ffffff', 1.7, i * 0.03); else fx.jet(c, b, { fire: FX.puff, cold: FX.snow, wind: FX.puff }[el], { fire: ['#ff6a2a', '#ffb03a', '#ff4a20'], cold: ['#ffffff', '#a8e4ff'], wind: ['#dcfff0', '#7ff0c0'] }[el], 60, { t: 0.34, s: [0.14, 0.4], gap: 0.008 });
      this.play('cast_' + el, 1.2); this.bump(0.8);
    }
  }
  buffFx(id) {
    const fx = this.fx, p = this.at('p');
    if (id === 'overwhelm') { this.pop('p', '壓制', 'word good', { small: 1 }); return; }
    const col = { barrier: '#5cc0ff', repair: '#27c07f', overclock: '#ffc226', frenzy: '#ff6a2a', backup: '#27c07f' }[id];
    fx.halo([p[0], 1, p[2]], col, 1.2, 2); this.play({ barrier: 'shield', repair: 'repair', overclock: 'rev', frenzy: 'rev', backup: 'click' }[id]);
    if (id === 'repair') fx.rise(p, FX.plus, col, 7, 0.6); if (id === 'frenzy' || id === 'overclock') fx.smoke(this.me.pos('core', [0, 0.7, -0.2]), 8, '#ffffff', 1, 2.4);
  }
  debuffFx(id) {
    const fx = this.fx, a = this.at('p', 0.2), b = this.at('e');
    if (id === 'jam') { for (let i = 0; i < 4; i++) fx.add({ type: FX.ring, p: v3.lerp(a, b, 0.25 + i * 0.22), s: [0.15, 0.55], c: '#8f7bff', a: [0.95, 0], life: 0.4, delay: i * 0.06 }); this.pop('e', '火力變弱', 'word good', { small: 1 }); this.play('jam'); }
    if (id === 'loosen') { fx.nuts(b, 12, 0); this.pop('e', '螺絲鬆了，裝甲變薄', 'word good', { small: 1 }); this.play('crack'); }
    if (id === 'glue') { fx.jet(a, [b[0], 0.3, b[2]], FX.ball, ['#ffd84a', '#ffe58a'], 18, { t: 0.34, g: 7, s: [0.12, 0.2], end: 1 }); this.pop('e', '黏住了，不能閃', 'word good', { small: 1 }); this.play('squirt'); }
    if (id === 'mute') { fx.add({ type: FX.cross, p: this.head('e'), s: [0.1, 0.42], c: '#e8412f', a: [1, 0], life: 0.7, ease: 3 }); this.pop('e', '斷訊，放不出特殊招式', 'word good', { small: 1 }); this.play('jam'); }
  }
}
export const isTwoHand = (p) => !!p && PARTS[p.base].hands === 2;
