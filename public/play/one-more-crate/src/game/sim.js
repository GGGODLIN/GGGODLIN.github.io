// 遊戲本體：玩家、戰鬥、掉寶、營地。固定步長、不碰畫面，所以能在 Node 裡直接跑。
// 一趟的流程（箱子、聲響、沙暴、撤離）在 run.js。
import * as R from '../rules/index.js';
import { ZONES, zoneAt } from './map.js';
import { angDiff, freshId, interrupt, makeEnemy, updateEnemy } from './enemies.js';
import { exportRun, levelOf, lose, startRun, stepRun } from './run.js';

export const STEP = 1 / 60;
const TURN = R.TIME.turnSeconds, TICK = R.TIME.tickSeconds;

/** 每種武器揮起來的距離與角度。原版沒有空間，這些是即時制自訂的。 */
export const MOVES = {
  Shortsword: { reach: 2.15, half: 1.0 }, Axe: { reach: 2.1, half: 1.1 }, Club: { reach: 2.1, half: 1.05 }, Rapier: { reach: 2.8, half: 0.5 },
  Longsword: { reach: 2.9, half: 1.35 }, Mace: { reach: 2.7, half: 1.2 }, Katana: { reach: 2.9, half: 1.35 }, Estoc: { reach: 3.5, half: 0.6 },
};
/** 武技的即時制動作：總長、出手點、範圍、突進。 */
export const SKILL_MOVES = {
  bash: { time: 0.46, hit: 0.17, reach: 2.6, half: 1.15, dash: 3.4, splash: 0.5 },
  vital: { time: 0.5, hit: 0.2, reach: 2.7, half: 0.7, dash: 2.8, single: true, wantStun: true },
  mercy: { time: 0.72, hit: 0.42, reach: 2.8, half: 1.0, dash: 3.0, splash: 0.5 },
  cleave: { time: 0.7, hit: 0.38, reach: 3.9, half: 0.55, dash: 1.6, domino: true },
  rend: { time: 0.64, hit: 0.24, reach: 3.6, half: Math.PI, dash: 0.8 },
  shatter: { time: 0.74, hit: 0.42, reach: 4.6, half: Math.PI, dash: 1.2 },
};
const DODGE = { time: 0.32, iframe: 0.28, speed: 13.2, cooldown: 0.62 };
const RUN = 5.7;

export class Sim {
  /**
   * mode：camp 在營地、run 在船上、out 開車離開中、dead 倒下。
   * @param {{seed?:number, save?:any}} o
   */
  constructor({ seed, save } = {}) {
    this.rng = R.makeRng(seed); this.runSpeed = RUN;
    this.events = []; this.time = 0; this.freeze = 0; this.mode = 'camp';
    // 營地裡的東西，死了也不會掉
    this.char = R.newCharacter(); this.stash = []; this.parts = 0; this.streak = 0; this.recent = [];
    this.stats = { runs: 0, outs: 0, deaths: 0, fails: 0, kills: 0, best: 0, streak: 0, deepest: 0, safe: 0 };
    this.log = []; this.run = null; this.map = null; this.result = null;
    if (save) this.load(save);
    else this.char.equip.main = R.makeItem({ rng: this.rng, level: 1, q: 0, tpl: 'Shortsword', pre: null, suf: null });
    this.refresh(); this.clearField(); this.p = this.makePlayer(0, 0);
    if (save?.run) this.go(save.run);
  }

  emit(t, data = {}) { data.t = t; this.events.push(data); }
  drain() { const e = this.events; this.events = []; return e; }

  // ───────────────────────── 存檔 ─────────────────────────
  export() {
    return { v: 1, char: this.char, stash: this.stash, parts: this.parts, streak: this.streak, stats: this.stats, recent: this.recent, run: this.mode === 'run' ? exportRun(this) : null };
  }

  load(s) {
    const fresh = R.newCharacter();
    this.char = { ...fresh, ...s.char, attrs: { ...fresh.attrs, ...s.char.attrs }, prof: { ...fresh.prof, ...s.char.prof }, equip: { ...fresh.equip, ...s.char.equip } };
    this.stash = s.stash ?? []; this.parts = s.parts ?? 0; this.streak = s.streak ?? 0; this.recent = s.recent ?? []; this.stats = { ...this.stats, ...s.stats };
  }

  // ───────────────────────── 出發與回來 ─────────────────────────
  clearField() { this.enemies = []; this.shots = []; this.teles = []; this.drops = []; this.boxes = []; this.tokens = new Set(); this.calm = 0; this.over = false; this.freeze = 0; }

  /** 出發。from 是存到一半的那一趟，沒有就是新的一趟。 */
  go(from = null) { startRun(this, from); }

  /** 回到營地。帶回來的東西在上車的當下就已經放進倉庫了。 */
  toCamp() { this.mode = 'camp'; this.run = null; this.map = null; this.clearField(); this.p = this.makePlayer(0, 0); this.emit('camp'); }

  /** 放棄存到一半的那一趟：等於死在裡面，那趟撿到的不算，連續撤離歸零。 */
  forfeit() { this.streak = 0; this.stats.deaths++; this.stats.fails++; }

  makePlayer(x, z) {
    return {
      x, z, px: x, pz: z, y: 0, dir: Math.PI, pdir: Math.PI, vx: 0, vz: 0, kx: 0, kz: 0, r: 0.4,
      hp: this.s.maxHp, sp: 0, oc: 0, potions: R.POTION.charges, potionCd: 0,
      state: 'move', t: 0, dur: 0, combo: 0, comboT: 0, iframe: 0, dodgeCd: 0, buf: null, cds: {}, target: null,
      overwhelm: 0, dead: false, hitDone: false, skill: null, dashV: 0, dashDir: 0, flash: 0, using: null, mercy: 0,
    };
  }

  spawn(kind, x, z, o = {}) {
    const w = this.resolve(x, z, 0.8, kind === 'vulture');
    const e = makeEnemy(this, kind, w.x, w.z, { level: levelOf(this.run, o.zone ?? 0), tough: 1 + this.run.heat * R.SHIP.heatHp, ...o });
    this.enemies.push(e);
    if (o.spawn) this.emit('spawn', { e });
    return e;
  }

  /** 一隻發現了，同一群都會跟上。 */
  alertPack(first) {
    for (const e of this.enemies) {
      if (e.alert || e.dead || (e !== first && (e.pack !== first.pack || e.pack < 0))) continue;
      e.alert = true; e.goal = null;
      e.alertIn = e === first ? 0 : 0.08 + Math.hypot(e.x - first.x, e.z - first.z) * 0.07;
    }
    this.emit('engage', { e: first });
  }

  /** 全圖每一格到玩家要走多遠。玩家換格子才重算。 */
  toPlayer() {
    const p = this.p, nav = this.map.nav, k = nav.snap(p.x, p.z);
    if (!this.pf || this.pn !== nav.stamp || (k !== this.pk && this.time - this.pt > 0.14)) { this.pf = nav.field(p.x, p.z, this.pf ?? undefined); this.pk = k; this.pt = this.time; this.pn = nav.stamp; }
    return this.pf;
  }

  // ───────────────────────── 每一步 ─────────────────────────
  /** @param {any} input 見 blankInput() */
  step(input) {
    const dt = STEP;
    this.time += dt;
    if (!this.run || this.mode === 'camp') return;
    if (this.freeze > 0) { this.freeze -= dt; this.buffer(input); for (const o of [this.p, ...this.enemies]) { o.px = o.x; o.pz = o.z; o.pdir = o.dir; } return; }
    if (this.mode === 'out') { for (const o of [this.p, ...this.enemies]) { o.px = o.x; o.pz = o.z; o.pdir = o.dir; } return; }
    this.stepPlayer(dt, input);
    for (const e of this.enemies) {
      if (e.dead) { e.deadT += dt; e.px = e.x; e.pz = e.z; if (e.kx || e.kz) { e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= 0.9; e.kz *= 0.9; } continue; }
      updateEnemy(e, this, dt);
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.deadT < 2.5);
    this.stepShots(dt);
    this.stepTelegraphs(dt);
    this.stepDrops(dt);
    this.calm = this.enemies.some((e) => !e.dead && e.alert && e.kind !== 'fennec') ? 0 : this.calm + dt;
    if (!this.p.dead) stepRun(this, dt, input);
  }

  // ───────────────────────── 玩家 ─────────────────────────
  buffer(input) {
    const p = this.p;
    if (input.dodge) p.buf = { k: 'dodge', t: 0.24 };
    else if (input.skill) p.buf = { k: 'skill', i: input.skill - 1, t: 0.28 };
    else if (input.attackPressed) p.buf = { k: 'attack', t: 0.2 };
    if (input.potion) p.wantPotion = true;
  }

  stepPlayer(dt, input) {
    const p = this.p;
    p.px = p.x; p.pz = p.z; p.pdir = p.dir;
    if (p.dead) { p.t += dt; return; }
    this.buffer(input);
    p.t += dt;
    for (const k of ['iframe', 'mercy', 'dodgeCd', 'potionCd', 'comboT', 'overwhelm', 'flash']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] -= dt;
    if (p.buf && (p.buf.t -= dt) <= 0) p.buf = null;
    if (p.wantPotion) { p.wantPotion = false; this.drink(); }

    const busy = p.state === 'attack' || p.state === 'skill' || p.state === 'dodge' || p.state === 'stagger';
    const aim = Math.atan2(input.aimX - p.x, input.aimZ - p.z);
    const want = p.buf;
    if (want?.k === 'dodge' && p.dodgeCd <= 0 && p.state !== 'dodge' && !(p.state === 'stagger' && p.t < 0.12)) this.startDodge(input, aim);
    else if (!busy || (p.state === 'attack' && p.t >= p.dur * 0.42 && p.hitDone && want?.k === 'skill')) {
      if (want?.k === 'skill') { if (!this.startSkill(want.i, aim)) p.buf = null; }
      else if (!busy && (want?.k === 'attack' || input.attack)) this.startAttack(aim);
    }

    let mx = input.mx, mz = input.mz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    let speed = RUN;
    if (p.state === 'attack') speed *= p.t < p.dur * 0.62 ? 0.22 : 0.6;
    else if (p.state === 'skill' || p.state === 'stagger') speed = 0;
    if (p.state === 'dodge') {
      const k = p.t / DODGE.time;
      const v = DODGE.speed * (k < 0.7 ? 1 : 1 - (k - 0.7) * 2.2);
      p.vx = Math.sin(p.dashDir) * v; p.vz = Math.cos(p.dashDir) * v;
      if (p.t >= DODGE.time) { p.state = 'move'; p.t = 0; }
    } else {
      const acc = Math.min(1, dt * 16);
      p.vx += (mx * speed - p.vx) * acc; p.vz += (mz * speed - p.vz) * acc;
    }
    if (p.dashV > 0) {
      const left = (p.dashEnd ?? 0) - p.t;
      if (left > 0) { p.x += Math.sin(p.dashDir) * p.dashV * dt; p.z += Math.cos(p.dashDir) * p.dashV * dt; } else p.dashV = 0;
    }
    p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt;
    if (p.kx || p.kz) { const f = Math.exp(-9 * dt); p.kx *= f; p.kz *= f; if (Math.hypot(p.kx, p.kz) < 0.1) p.kx = p.kz = 0; }

    if (p.using && p.state === 'move') p.dir += angDiff(Math.atan2(p.using.x - p.x, p.using.z - p.z), p.dir) * Math.min(1, dt * 14);
    else if (p.state === 'move' && ml > 0.1) p.dir += angDiff(Math.atan2(mx, mz), p.dir) * Math.min(1, dt * 14);
    else if (p.state === 'attack' || p.state === 'skill') p.dir += angDiff(p.face, p.dir) * Math.min(1, dt * 26);

    if (p.state === 'attack') {
      if (!p.hitDone && p.t >= p.dur * 0.36) { p.hitDone = true; this.swingHit(); }
      if (p.t >= p.dur) { p.state = 'move'; p.t = 0; p.comboT = 0.5; if (input.attack || p.buf?.k === 'attack') this.startAttack(aim); }
    } else if (p.state === 'skill') {
      const mv = SKILL_MOVES[p.skill.key];
      if (!p.hitDone && p.t >= mv.hit) { p.hitDone = true; this.skillHit(p.skill, mv); }
      if (p.t >= p.dur) { p.state = 'move'; p.t = 0; }
    } else if (p.state === 'stagger' && p.t >= p.dur) { p.state = 'move'; p.t = 0; }

    const w = this.resolve(p.x, p.z, p.r, false, true);
    p.x = w.x; p.z = w.z;
    for (const e of this.enemies) {
      if (e.dead || !e.solid || e.k.move === 'flee' || p.state === 'dodge' || e.y > 1.4 || e.delay > 0) continue;
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz), min = e.r * 0.85 + p.r;
      if (d < min && d > 1e-3) { p.x += (dx / d) * (min - d); p.z += (dz / d) * (min - d); }
    }
  }

  startDodge(input, aim) {
    const p = this.p;
    const ml = Math.hypot(input.mx, input.mz);
    const dir = ml > 0.1 ? Math.atan2(input.mx, input.mz) : aim + Math.PI;
    p.state = 'dodge'; p.t = 0; p.dur = DODGE.time; p.buf = null; p.iframe = DODGE.iframe; p.dodgeCd = DODGE.cooldown;
    p.dashDir = dir; p.dashV = 0; p.skill = null; p.using = null; p.dodged = false;
    if (ml > 0.1) p.dir = dir;
    this.emit('roll', { dir });
  }

  /** 幫玩家把攻擊方向吸附到游標附近的敵人。 */
  pickTarget(aim, reach, half, prefer) {
    const p = this.p;
    let best = null, score = Infinity;
    for (const e of this.enemies) {
      if (!this.hittable(e)) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) - e.r;
      if (d > reach) continue;
      const off = Math.abs(angDiff(Math.atan2(dx, dz), aim));
      if (off > half && d > 0.8) continue;
      let v = off * 1.5 + Math.max(0, d) * 0.35;
      if (prefer && prefer(e)) v -= 4;
      if (v < score) { score = v; best = e; }
    }
    if (!best) {
      for (const j of this.boxes) {
        if (j.broken) continue;
        const d = Math.hypot(j.x - p.x, j.z - p.z);
        if (d < reach && Math.abs(angDiff(Math.atan2(j.x - p.x, j.z - p.z), aim)) < half) return j;
      }
    }
    return best;
  }

  hittable(e) { return !e.dead && !(e.delay > 0) && !(e.state === 'spawn' && e.t < 0.25); }

  lunge(target, reach, max, time) {
    const p = this.p;
    if (!target) { p.dashV = 0.35 / time; p.dashDir = p.face; p.dashEnd = time; return; }
    const d = Math.hypot(target.x - p.x, target.z - p.z) - target.r - p.r;
    const go = Math.max(0, Math.min(max, d - Math.min(reach * 0.45, 0.9)));
    p.dashDir = p.face; p.dashV = go / time; p.dashEnd = time;
  }

  startAttack(aim) {
    const p = this.p, s = this.s, mv = this.move;
    p.buf = null; p.state = 'attack'; p.t = 0; p.dur = s.swing; p.hitDone = false; p.skill = null;
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    const t = this.pickTarget(aim, mv.reach + 1.3, 1.05);
    p.target = t?.id ?? null;
    p.face = t ? Math.atan2(t.x - p.x, t.z - p.z) : aim;
    this.lunge(t, mv.reach, 1.7, p.dur * 0.36);
    this.emit('swing', { style: s.style, combo: p.combo, dir: p.face, dur: p.dur, reach: mv.reach, half: mv.half });
  }

  skillInfo(i) {
    const list = R.SKILLS[this.s.style];
    const k = list[i];
    if (!k) return null;
    const open = R.skillsUnlocked(this.char.prof[this.s.style]) > i;
    const cd = this.p.cds[k.key] > 0 ? this.p.cds[k.key] : 0;
    return { ...k, open, left: cd, total: k.cd * TURN, ready: open && cd <= 0 && this.p.oc >= k.cost, gate: R.SKILL_GATES[i] };
  }

  startSkill(i, aim) {
    const p = this.p, k = this.skillInfo(i);
    if (!k || !k.ready) { if (k) this.emit('denied', { why: !k.open ? 'locked' : k.left > 0 ? 'cooldown' : 'charge', i }); return false; }
    const mv = SKILL_MOVES[k.key];
    p.buf = null; p.oc -= k.cost; p.cds[k.key] = k.total;
    p.state = 'skill'; p.skill = k; p.t = 0; p.dur = mv.time; p.hitDone = false;
    const t = this.pickTarget(aim, mv.reach + mv.dash, 1.2, mv.wantStun ? (e) => e.stun > 0 : null);
    p.target = t?.id ?? null;
    p.face = t ? Math.atan2(t.x - p.x, t.z - p.z) : aim;
    this.lunge(t, mv.reach, mv.dash, mv.hit);
    this.emit('skill', { key: k.key, dir: p.face, dur: mv.time, hit: mv.hit, reach: mv.reach });
    return true;
  }

  targetsIn(reach, half) {
    const p = this.p, out = [];
    for (const e of this.enemies) {
      if (!this.hittable(e)) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      if (d - e.r > reach) continue;
      const slack = Math.atan2(e.r, Math.max(0.4, d));
      if (Math.abs(angDiff(Math.atan2(dx, dz), p.face)) > half + slack && d > e.r + 0.7) continue;
      out.push({ e, d, lead: e.id === p.target ? -10 : 0 });
    }
    return out.sort((a, b) => a.lead + a.d - b.lead - b.d).map((o) => o.e);
  }

  smashBoxes(reach, half) {
    const p = this.p;
    for (const j of this.boxes) {
      if (j.broken) continue;
      const dx = j.x - p.x, dz = j.z - p.z, d = Math.hypot(dx, dz);
      if (d - j.r > reach || (Math.abs(angDiff(Math.atan2(dx, dz), p.face)) > half + 0.4 && d > 1)) continue;
      j.broken = true;
      this.emit('smash', { j });
      if (this.rng.chance(R.DROP.boxParts)) this.dropParts(j.x, j.z, this.rng.int(1, 2 + zoneAt(j.z)));
      if (this.rng.chance(R.DROP.boxWater)) this.drop('water', j.x, j.z);
    }
  }

  swingHit() {
    const s = this.s, mv = this.move;
    const list = this.targetsIn(mv.reach, mv.half);
    this.smashBoxes(mv.reach, mv.half);
    const two = s.style === 'twoHand';
    list.slice(0, two ? 5 : 4).forEach((e, i) => {
      const ratio = i === 0 ? 1 : two ? R.dominoRatio(s, i - 1) : R.SWING.oneHandSplash;
      this.hitEnemy(e, { ratio, main: i === 0 });
    });
    this.emit('swingHit', { n: list.length });
  }

  skillHit(k, mv) {
    let list = this.targetsIn(mv.reach, mv.half);
    this.smashBoxes(mv.reach, mv.half);
    if (mv.single) list = list.slice(0, 1);
    else list = list.slice(0, k.targets ?? 5);
    const p = this.p;
    this.emit('skillHit', { key: k.key, x: p.x, z: p.z, dir: p.face, reach: mv.reach, n: list.length });
    list.forEach((e, i) => {
      const ratio = i === 0 || k.targets ? 1 : mv.domino ? R.dominoRatio(this.s, i - 1) : mv.splash ?? 1;
      const stunned = e.stun > 0;
      const low = k.execute && e.bleed?.stacks > 0 && e.hp <= e.maxHp * k.execute;
      this.hitEnemy(e, {
        skill: k.key, label: k.name, mult: stunned && k.multStunned ? k.multStunned : k.mult, ratio, main: i === 0,
        type: k.type, forceCrit: k.forceCrit, ignoreParent: k.ignoreParent, execute: low,
      });
      if (e.dead) return;
      if (k.stun) this.stunEnemy(e, k.stun);
      if (k.stunIfArmor && e.pa > 0) this.stunEnemy(e, k.stunIfArmor);
      if (k.armor) { e.pa = Math.min(3, e.pa + k.armor); e.paT = 5; this.emit('status', { e, kind: 'armor' }); }
      if (k.bleedStunned && stunned) { e.bleed = R.applyBleed(e.bleed, this.s.adb, true); this.emit('status', { e, kind: 'bleed' }); }
    });
  }

  stunEnemy(e, ticks) {
    const t = R.stunDuration(ticks, this.s.acc, e.m.resist, this.rng) * TICK * (e.elite ? 0.7 : 1);
    if (t <= 0) { this.emit('status', { e, kind: 'resist' }); return; }
    if (e.stun > 0) return; // 原版：同等或較低強度不刷新
    interrupt(e, this, 'chase', 0); e.y = 0; e.fromX = undefined; e.stun = t;
    this.emit('status', { e, kind: 'stun', dur: t });
  }

  /** 對一隻敵人結算一次傷害。所有玩家傷害都經過這裡。 */
  hitEnemy(e, o) {
    const p = this.p, s = p.overwhelm > 0 ? this.sBoost : this.s;
    if (!e.alert) this.alertPack(e);
    const r = R.playerStrike(s, e.m, {
      mult: o.mult, ratio: o.ratio, type: o.type, skill: !!o.skill, label: o.label, forceCrit: o.forceCrit, ignoreParent: o.ignoreParent,
      stunned: e.stun > 0, armorStacks: e.pa, bonus: p.overwhelm > 0 ? R.OVERWHELM.dmg : 1,
    }, this.rng);
    if (o.execute && r.total > 0) { r.total = Math.max(r.total, Math.ceil(e.hp)); r.steps.push({ k: 'exec', label: '處決', f: 1, v: r.total }); }
    e.hp -= r.total;
    if (e.kind === 'fennec') { const q = Math.floor((1 - Math.max(0, e.hp) / e.maxHp) * 6); while ((e.spilt ?? 0) < q) { e.spilt = (e.spilt ?? 0) + 1; this.dropParts(e.x, e.z, 2 + e.zone); } e.beat = Math.max(e.beat ?? 0, 0.5); }
    this.stats.best = Math.max(this.stats.best, r.total);
    const dir = Math.atan2(e.x - p.x, e.z - p.z);
    const landed = r.total > 0;
    if (landed) {
      e.flash = 0.12; e.hurtDir = dir;
      if (!o.skill && !o.counter) p.oc = Math.min(R.OVERCHARGE_MAX, p.oc + (o.main ? R.overchargeGain(this.rng) : 1));
      this.gainProf(s.style, o.main ? 1 : 0.35);
      if (s.leech && o.main) this.heal(s.leech, 'leech'); // 資料：吸血只在主目標觸發，順帶掃到的不算
      if (s.style === 'oneHand' && !o.skill && p.overwhelm <= 0 && this.rng.chance(R.overwhelmChance(s))) { p.overwhelm = R.OVERWHELM.ticks * TICK; this.emit('overwhelm'); }
      const kb = (o.skill ? 9 : s.style === 'twoHand' ? 6.5 : 4.5) * e.k.kb * (e.elite ? 0.25 : 1);
      e.kx += Math.sin(dir) * kb; e.kz += Math.cos(dir) * kb;
      if (!e.elite && !(e.atk?.heavy && !o.skill) && !(e.solid && !o.skill) && e.stun <= 0 && e.state !== 'spawn') { interrupt(e, this, 'stagger', o.skill ? 0.5 : 0.3); e.y = 0; e.fromX = undefined; }
    }
    this.record(r, e, o);
    this.emit('hit', { e, r, o, dir });
    this.hitstop(!landed ? 0 : o.skill ? 0.075 : r.tier ? 0.05 : 0.022);
    if (e.hp <= 0) { this.kill(e, o); return; }
    if (landed && !o.skill) {
      const proc = R.rollProc(s, r.tier, this.rng);
      if (proc === 'bleed') { e.bleed = R.applyBleed(e.bleed, s.adb, false); this.emit('status', { e, kind: 'bleed' }); }
      else if (proc === 'armor') { e.pa = Math.min(3, e.pa + 1); e.paT = 5; this.emit('status', { e, kind: 'armor' }); }
      else if (proc === 'stun') this.stunEnemy(e, s.proc.stunTicks);
    }
  }

  bleedTick(e) {
    const d = R.tickBleed(e.bleed);
    e.hp -= d;
    this.emit('bleed', { e, d });
    if (e.hp <= 0) this.kill(e, { bleed: true });
  }

  hitstop(v) { if (v > this.freeze) this.freeze = v; }

  /** 記錄最近的攻擊，介面拿來攤開每一層計算。 */
  record(r, e, o) {
    this.log.unshift({ r, name: e.name, skill: o?.label ?? null, at: this.time });
    if (this.log.length > 24) this.log.length = 24;
  }

  kill(e, o = {}) {
    if (e.dead) return;
    e.dead = true; e.deadT = 0; e.hp = 0; e.stun = 0;
    this.clearTelegraph(e.id); this.releaseToken(e);
    const run = this.run, z = e.zone;
    this.stats.kills++; run.kills++;
    const gain = e.exp * R.EXP_RATE * R.SHIP.rank[z].exp;
    this.gainExp(gain);
    this.emit('kill', { e, o, exp: gain });
    this.hitstop(e.elite ? 0.12 : 0.035);
    if (e.kind === 'fennec') {
      this.drop('item', e.x, e.z, { item: this.roll(run.zone, { q: Math.min(6, run.zone + 3) }) }); this.drop('item', e.x, e.z, { item: this.roll(run.zone, { min: 2 }), delay: 0.1 });
      this.dropParts(e.x, e.z, 8 + run.zone * 5);
    } else if (e.elite) {
      this.drop('item', e.x, e.z, { item: this.roll(z, { min: Math.min(5, 2 + z) }) }); this.dropParts(e.x, e.z, 6 + z * 4); this.drop('water', e.x, e.z);
    } else {
      if (this.rng.chance(R.DROP.equipNormal * (e.k.exp > 1.5 ? 2 : 1))) this.drop('item', e.x, e.z, { item: this.roll(z) });
      if (this.rng.chance(R.DROP.water)) this.drop('water', e.x, e.z);
      if (this.rng.chance(R.DROP.parts)) this.dropParts(e.x, e.z, this.rng.int(1, 2 + z));
    }
  }

  gainExp(v) {
    const before = this.s.maxHp;
    const up = R.gainExp(this.char, v);
    if (up > 0) {
      this.refresh();
      if (!this.p.dead) this.p.hp += Math.max(0, this.s.maxHp - before);
      this.emit('level', { level: this.char.level, up });
    }
  }

  gainProf(key, scale) {
    const before = R.skillsUnlocked(this.char.prof[key] ?? 0);
    const g = R.gainProf(this.char, key, scale);
    if (!g) return;
    this.profDirty = (this.profDirty ?? 0) + g;
    if (this.profDirty > 0.25) { this.profDirty = 0; this.refresh(); }
    if (key === 'oneHand' || key === 'twoHand') {
      const now = R.skillsUnlocked(this.char.prof[key]);
      if (now > before) this.emit('unlock', { style: key, index: now - 1, skill: R.SKILLS[key][now - 1] });
    }
  }

  refresh() {
    this.s = R.deriveStats(this.char);
    const acc = this.s.acc * R.OVERWHELM.acc;
    this.sBoost = { ...this.s, acc, crit1: Math.min(0.5, acc * 0.005), crit2: Math.min(0.25, acc * 0.0025) };
    this.move = MOVES[this.char.equip.main?.tpl ?? 'Shortsword'];
    if (this.p) this.p.hp = Math.min(this.p.hp, this.s.maxHp);
  }

  heal(v, why) {
    const p = this.p;
    if (p.dead || p.hp >= this.s.maxHp) return;
    const g = Math.min(v, this.s.maxHp - p.hp);
    p.hp += g;
    this.emit('heal', { v: g, why });
  }

  drink() {
    const p = this.p; if (p.dead) return;
    if (p.potions <= 0 || p.potionCd > 0 || p.hp >= this.s.maxHp * 0.98) { this.emit('denied', { why: p.potions <= 0 ? 'potion' : p.potionCd > 0 ? 'cooldown' : 'full', i: -1 }); return; }
    p.potions--; p.potionCd = R.POTION.cooldownTurns * TURN;
    this.heal(this.s.baseHp * R.POTION.healBase, 'potion');
    this.emit('potion');
  }

  // ───────────────────────── 敵人打玩家 ─────────────────────────
  hurtPlayer(e, atk, extra = {}) {
    const p = this.p;
    if (p.dead || this.over) return false;
    if (p.iframe > 0 && !extra.noDodge) {
      if (!p.dodged) { p.dodged = true; this.emit('dodge'); }
      return false;
    }
    if (p.mercy > 0 && !extra.noDodge) return false; // 剛挨過一下，還在喘息
    const r = R.monsterStrike(e.m, this.s, {
      power: atk.power * R.hurtScale(this.run.level) * (1 + R.SHIP.hotDmg * Math.max(0, this.run.heat - R.SHIP.heatFloor)) * (e.elite ? 1.15 : 1), kind: atk.kind ?? 'phys', type: atk.type, label: atk.label,
      cap: this.s.maxHp * R.SHIP.real.cap, // 血過半就不會被一下打死
    }, this.rng);
    p.hp -= r.total;
    const dir = Math.atan2(p.x - e.x, p.z - e.z);
    this.calm = 0;
    if (this.s.set) this.gainProf(this.s.set, R.PROF_GAIN.armor);
    this.record(r, e, { label: atk.label });
    this.emit('hurt', { e, r, atk, dir });
    if (r.total > 0) {
      p.flash = 0.15; p.lastHit = { name: e.name, label: atk.label, key: atk.key, total: r.total };
      if (atk.heavy && (r.outcome === 'hit' || r.outcome === 'partevade' || r.outcome === 'partresist') && p.state !== 'skill' && p.state !== 'dodge') {
        p.state = 'stagger'; p.t = 0; p.dur = 0.34; p.skill = null; p.dashV = 0;
      }
      p.mercy = atk.heavy ? R.MERCY.heavy : R.MERCY.light;
      const push = extra.push ?? (atk.heavy ? 7 : 2);
      p.kx += Math.sin(dir) * push; p.kz += Math.cos(dir) * push;
      this.hitstop(atk.heavy ? 0.07 : 0.03);
    }
    if ((r.blocked || r.parried) && this.s.style === 'oneHand' && !e.dead && e.id !== undefined && this.rng.chance(R.counterChance(this.s))) {
      if (Math.hypot(e.x - p.x, e.z - p.z) - e.r < 3.4) { p.oc = Math.min(R.OVERCHARGE_MAX, p.oc + R.overchargeGain(this.rng)); this.emit('counter', { e, dir: dir + Math.PI }); this.hitEnemy(e, { main: true, counter: true, label: '反擊' }); }
    }
    if (p.hp <= 0) lose(this);
    return true;
  }

  push(dir, v) { this.p.kx += Math.sin(dir) * v; this.p.kz += Math.cos(dir) * v; }

  // ───────────────────────── 投射物、範圍、掉落 ─────────────────────────
  shoot(o) { this.shots.push({ id: freshId(), px: o.x, pz: o.z, t: 0, life: 3.2, ...o }); }

  stepShots(dt) {
    const p = this.p;
    for (const b of this.shots) {
      b.px = b.x; b.pz = b.z; b.t += dt;
      b.x += Math.sin(b.dir) * b.speed * dt; b.z += Math.cos(b.dir) * b.speed * dt;
      if (b.t > b.life || this.map.dist(b.x, b.z) > -0.05) { b.gone = true; this.emit('burst', { x: b.x, z: b.z }); continue; }
      if (!p.dead && Math.hypot(b.x - p.x, b.z - p.z) < b.r + 0.36) {
        if (p.iframe > 0) { if (!p.dodged) { p.dodged = true; this.emit('dodge'); } } else { b.gone = true; if (!b.volley?.hit) this.hurtPlayer(b.e, b.atk); if (b.volley) b.volley.hit = true; this.emit('burst', { x: b.x, z: b.z }); }
      }
    }
    this.shots = this.shots.filter((b) => !b.gone);
  }

  telegraph(o) { o.id = freshId(); o.t = 0; this.teles.push(o); return o; }
  clearTelegraph(owner) { this.teles = this.teles.filter((t) => t.owner !== owner || t.boom); }
  stepTelegraphs(dt) {
    const p = this.p;
    for (const t of this.teles) {
      t.t += dt;
      if (t.boom && t.t >= t.dur) {
        t.gone = true;
        if (Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.2) this.hurtPlayer({ ...t.boom.e, x: t.x, z: t.z, id: undefined }, t.boom.atk);
        this.emit('boom', { x: t.x, z: t.z, r: t.r });
      } else if (t.t > t.dur + 1.5) t.gone = true;
    }
    this.teles = this.teles.filter((t) => !t.gone);
  }

  /** 同時出手的敵人有上限，被包圍時才有喘息空間。 */
  takeToken(e, a) {
    if (a.shape === 'shot') return e.elite || this.enemies.filter((q) => q !== e && !q.dead && q.atk?.shape === 'shot').length < (this.run.zone >= 3 ? 2 : 1);
    if (!this.hasRoom(e)) return false;
    this.tokens.add(e.id);
    return true;
  }
  hasRoom(e) { return this.tokens.has(e.id) || this.tokens.size < (this.run.zone >= 2 ? 3 : 2) || e.elite; }
  releaseToken(e) { this.tokens.delete(e.id); }

  drop(kind, x, z, extra = {}) {
    const a = this.rng() * Math.PI * 2, r = extra.far ?? 0.7 + this.rng() * 1.2;
    const w = this.resolve(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.7, false), nav = this.map.nav;
    if (!nav.free[nav.index(w.x, w.z)]) [w.x, w.z] = nav.center(nav.snap(w.x, w.z)); // 飛的死在貨櫃上面，東西也要掉在走得到的地方
    const d = { id: freshId(), kind, x0: x, z0: z, x: w.x, z: w.z, t: 0, delay: extra.delay ?? 0, fly: 0.5, ...extra };
    this.drops.push(d);
    this.emit('drop', { d });
    return d;
  }

  /** 擲一件裝備。還空著的欄位優先，頭幾趟才會件件有用。 */
  roll(zone, { q, min = 0, cat, rng = this.rng } = {}) {
    const empty = R.SLOTS.filter((k) => !this.char.equip[k] && !(k === 'off' && this.s.style === 'twoHand')), level = levelOf(this.run, zone);
    let item;
    for (let i = 0; i < (empty.length && !cat && rng.chance(0.6) ? 6 : 1); i++) {
      item = R.rollEquipment({ rng, tier: ZONES[zone].tier, level: level + rng.int(0, 2), min, q, cat, bonus: R.SHIP.rank[zone].quality, recent: this.recent });
      if (empty.includes(R.itemSlot(item))) break;
    }
    this.recent = [R.itemSlot(item), ...this.recent].slice(0, 2);
    return item;
  }

  dropParts(x, z, n) { this.drop('parts', x, z, { n }); }

  stepDrops(dt) {
    const p = this.p; let turn = 0;
    for (const d of this.drops) {
      if (d.delay > 0) { d.delay -= dt; continue; }
      d.t += dt;
      if (d.t < d.fly + 0.15 || p.dead) continue;
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      // 水壺不急著用就留在地上，回程還撿得到
      if (d.kind === 'water') {
        if (dist < 1.3 && p.hp < this.s.maxHp * 0.92) { d.gone = true; this.heal(this.s.baseHp * R.WATER.healBase, 'water'); this.emit('water', { d }); }
        continue;
      }
      if (d.pull !== undefined) {
        d.pull += dt * 26;
        const k = Math.min(1, (d.pull * dt) / Math.max(0.01, dist));
        d.x += (p.x - d.x) * k; d.z += (p.z - d.z) * k;
        if (dist < 0.6) { d.gone = true; this.collect(d); }
      } else if (dist < 2.3 || d.quick) d.pull = 3;
      // 打完之後，附近的東西一件一件自己飛過來，不用滿地撿
      else if (this.calm > 0.5 && dist < 16 && d.t > d.fly + 0.8 + 0.22 * turn++) d.pull = 3;
    }
    this.drops = this.drops.filter((d) => !d.gone);
  }

  /** 還在地上的也算撿到：上車前最後一刻掉的東西不會憑空消失。 */
  sweep() { for (const d of this.drops) if (d.kind !== 'water' && !d.gone) this.collect(d, true); this.drops = this.drops.filter((d) => d.kind === 'water'); }

  collect(d, quiet) {
    if (d.kind === 'parts') { this.run.parts += d.n; if (!quiet) this.emit('parts', { n: d.n }); return; }
    this.run.bag.push(d.item);
    if (!quiet) this.emit('pickup', { item: d.item, cmp: this.compare(d.item) });
  }

  // ───────────────────────── 裝備（只能在營地動） ─────────────────────────
  compare(item) { return R.compareItem(this.char, item, this.stash); }

  equip(item) {
    if (this.mode !== 'camp' || !this.stash.some((x) => x.id === item.id)) return false;
    if (R.itemSlot(item) === 'off' && this.s.style === 'twoHand') return false;
    const before = this.char.equip, next = R.equipResult(this.char, item, this.stash);
    for (const slot of R.SLOTS) {
      if (before[slot] === next[slot]) continue;
      if (next[slot]) this.stash = this.stash.filter((x) => x.id !== next[slot].id);
      if (before[slot]) this.stash.push(before[slot]);
    }
    delete item.fresh; this.char.equip = next;
    this.refresh(); this.p.hp = this.s.maxHp;
    this.emit('equip', { item });
    return true;
  }

  unequip(slot) {
    const it = this.char.equip[slot];
    if (this.mode !== 'camp' || !it || slot === 'main') return false;
    this.char.equip = { ...this.char.equip, [slot]: null };
    this.stash.push(it); this.refresh(); this.emit('equip', { item: it, off: true });
    return true;
  }

  /** 倉庫裡比身上強的，分數高的在前。 */
  better() { return this.stash.map((it) => ({ it, c: this.compare(it) })).filter((q) => q.c.verdict === 'better').sort((a, b) => b.c.score - a.c.score); }
  /** 一鍵換上最好的一套，回傳換了哪幾件。 */
  equipBest() { const out = []; for (let n = 0; n < 24; n++) { const [q] = this.better(); if (!q || !this.equip(q.it)) break; out.push(q.it); } return out.filter((it) => Object.values(this.char.equip).includes(it)); }
  /** 換上最好的之後用不到的：明顯比較差、品質也不高。 */
  junk() { return this.stash.filter((it) => it.q <= 5 && !it.keep && ['worse', 'same'].includes(this.compare(it).verdict)); }

  salvage(item) {
    if (this.mode !== 'camp' || !this.stash.includes(item)) return 0;
    const n = R.salvageValue(item);
    this.stash = this.stash.filter((x) => x !== item);
    this.parts += n;
    this.emit('salvage', { n });
    return n;
  }

  forge(item) {
    const cost = R.forgeCost(item);
    if (this.mode !== 'camp' || (item.forge ?? 0) >= R.forgeCap(item) || this.parts < cost) return false;
    this.parts -= cost;
    item.forge = (item.forge ?? 0) + 1;
    this.refresh(); this.p.hp = this.s.maxHp;
    this.emit('forge', { item });
    return true;
  }

  // ───────────────────────── 碰撞 ─────────────────────────
  alive() { return this.enemies.filter((e) => !e.dead); }

  /** 把一個圓推回能走的範圍。飛的不理會貨櫃，只被船身擋住。 */
  resolve(x, z, r, fly) {
    const map = this.map;
    if (fly) {
      let hit = false;
      for (let k = 0; k < 3; k++) {
        const d = map.areaDist(x, z) + r; if (d <= 1e-4) break; const h = 0.05;
        const gx = map.areaDist(x + h, z) - map.areaDist(x - h, z), gz = map.areaDist(x, z + h) - map.areaDist(x, z - h), l = Math.hypot(gx, gz) || 1;
        x -= (gx / l) * d; z -= (gz / l) * d; hit = true;
      }
      return { x, z, hit };
    }
    const w = map.resolve(x, z, r);
    for (const c of map.crates) {
      const dx = w.x - c.x, dz = w.z - c.z; if (dx > 2 || dx < -2 || dz > 2 || dz < -2) continue;
      const d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 1e-4) { w.x = c.x + (dx / d) * min; w.z = c.z + (dz / d) * min; w.hit = true; }
    }
    return w;
  }
}

export const blankInput = () => ({ mx: 0, mz: 0, aimX: 0, aimZ: -5, attack: false, attackPressed: false, skill: 0, dodge: false, potion: false, use: false });
