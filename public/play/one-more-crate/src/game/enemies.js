// 一般敵人：種類、招式與行為。數值由 rules/monsters.js 依類別與等級換算。
import { SHIP, deriveMonster, monsterExp } from '../rules/index.js';

const TAU = Math.PI * 2;
export const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  return d;
};
const turn = (from, to, max) => { const d = angDiff(to, from); return from + Math.max(-max, Math.min(max, d)); };

/**
 * 招式。shape：arc 前方扇形、line 直線衝撞、circle 圓形落點、shot 投射。
 * heavy 的招式會在地上畫出範圍，也不會被普通攻擊打斷。
 */
export const ATTACKS = {
  bite: { range: 1.0, windup: 0.52, recover: 0.6, cd: [1.1, 2.0], shape: 'arc', r: 1.35, half: 1.0, power: 1.3, type: 'crush', lunge: 0.6, label: '鉗擊' },
  charge: { min: 3.4, range: 7, windup: 0.85, recover: 0.95, cd: [5, 8], shape: 'line', len: 6.6, w: 1.5, speed: 15, power: 1.7, type: 'crush', heavy: true, label: '滾撞' },
  swoop: { min: 1.5, range: 5, windup: 0.6, recover: 0.75, cd: [2.2, 3.6], shape: 'line', len: 6, w: 1.0, speed: 11.5, power: 1.25, type: 'pierce', label: '俯衝' },
  nip: { range: 1.0, windup: 0.4, recover: 0.55, cd: [1.3, 2.1], shape: 'arc', r: 1.4, half: 0.9, power: 1.15, type: 'pierce', lunge: 0.7, label: '撕咬' },
  leap: { min: 2.6, range: 5.6, windup: 0.5, recover: 0.85, cd: [2.6, 4.2], shape: 'line', len: 5.2, w: 1.3, speed: 13.5, power: 1.5, type: 'slash', heavy: true, label: '撲咬' },
  orb: { min: 0, range: 9.5, windup: 0.75, recover: 0.5, cd: [2.2, 3.4], shape: 'shot', n: 1, speed: 6.4, power: 0.7, kind: 'mag', type: 'fire', label: '熱沙' },
  orbFan: { min: 0, range: 10, windup: 0.85, recover: 0.6, cd: [2.0, 2.8], shape: 'shot', n: 5, spread: 0.26, speed: 6.2, power: 0.7, kind: 'mag', type: 'fire', label: '熱沙' },
  slam: { range: 2.4, windup: 1.0, recover: 1.05, cd: [1.5, 2.4], shape: 'circle', off: 2.0, r: 2.0, power: 2.2, type: 'crush', heavy: true, label: '重砸' },
  sweep: { range: 1.9, windup: 0.85, recover: 0.9, cd: [2.4, 3.6], shape: 'arc', r: 3.0, half: 1.25, power: 1.7, type: 'slash', heavy: true, label: '鐵臂橫掃' },
  pounce: { min: 2.6, range: 9, windup: 1.05, recover: 0.95, cd: [3.0, 4.4], shape: 'circle', at: 'target', r: 2.7, power: 2.3, type: 'crush', heavy: true, leap: 0.42, label: '跳砸' },
  swipe: { range: 2.2, windup: 0.68, recover: 0.7, cd: [1.6, 2.4], shape: 'arc', r: 3.4, half: 1.2, power: 1.6, type: 'slash', heavy: true, label: '大螯橫掃' },
};
for (const [k, a] of Object.entries(ATTACKS)) a.key = k;

export const KINDS = {
  crab: {
    name: '罐蟹', cls: 'Arthropod', r: 0.55, speed: 3.2, hp: 1, exp: 1, move: 'walk', attacks: ['bite', 'charge'], kb: 0.8,
    elite: { name: '油桶蟹王', hp: 7, scale: 1.75 },
  },
  vulture: {
    name: '禿鷲', cls: 'Avion', r: 0.45, speed: 5, hp: 0.72, exp: 0.8, move: 'fly', attacks: ['swoop'], kb: 1.2, evade: 6,
    elite: { name: '獨眼老鷲', hp: 7, scale: 1.8 },
  },
  hyena: {
    name: '沙鬣', cls: 'Beast', r: 0.55, speed: 6.3, hp: 1, exp: 1.15, move: 'pack', attacks: ['nip', 'leap'], kb: 1,
    elite: { name: '沙鬣頭目', hp: 7.5, scale: 1.6 },
  },
  devil: {
    name: '沙捲', cls: 'Elemental', r: 0.5, speed: 2.7, hp: 1, exp: 1.2, move: 'range', attacks: ['orb'], kb: 1,
    elite: { name: '大沙捲', hp: 7, scale: 1.7, attacks: ['orbFan'] },
  },
  loader: {
    name: '裝卸機', cls: 'Mechanoid', r: 0.7, speed: 2.3, hp: 2.3, exp: 2.2, move: 'walk', attacks: ['slam', 'sweep'], kb: 0.12, defense: 15, solid: true,
    elite: { name: '重型裝卸機', hp: 9, scale: 1.45 },
  },
  hermit: {
    name: '櫃蟹', cls: 'Giant', r: 1.0, speed: 3.0, hp: 6, exp: 5, move: 'walk', attacks: ['pounce', 'swipe'], kb: 0, defense: 18, solid: true,
    elite: { name: '貨櫃蟹王', hp: 9, scale: 1.35 },
  },
  // 不打人，只會叼著一袋東西往船的深處跑
  fennec: {
    name: '叼寶狐', cls: 'Beast', r: 0.55, speed: 6.6, hp: 4, exp: 0.7, move: 'flee', attacks: [], kb: 0,
    elite: { name: '叼寶狐', hp: 4, scale: 1.12 },
  },
};
const THIEF = { stay: 17, run: 1.5, rest: 0.95 };

let nextId = 1;
export const freshId = () => nextId++;

/** pack 相同的怪會互相叫醒；zone 決定傷害與掉落；goal 是一張距離場，讓牠從外面跑到指定的地方再停下來。 */
export function makeEnemy(sim, kind, x, z, { elite = false, pack = -1, zone = 0, level = 1, spawn = 0, goal = null, tough = 1 } = {}) {
  const k = KINDS[kind];
  const m = deriveMonster({ cls: k.cls, hpMod: (elite ? k.elite.hp : k.hp) * SHIP.real.hp * tough, defense: k.defense, evade: k.evade }, level, SHIP.rank[zone]);
  const scale = elite ? k.elite.scale : 0.94 + sim.rng() * 0.14;
  const dir = sim.rng() * TAU;
  return {
    id: freshId(), kind, k, elite, pack, zone, name: elite ? k.elite.name : k.name,
    m, hp: m.maxHp, maxHp: m.maxHp, level, scale, r: k.r * (elite ? k.elite.scale : 1),
    x, z, px: x, pz: z, y: 0, dir, pdir: dir, vx: 0, vz: 0, kx: 0, kz: 0,
    state: spawn > 0 ? 'spawn' : 'idle', t: 0, dur: spawn, delay: 0,
    atk: null, cds: {}, wait: 0.3 + sim.rng() * 0.8, side: sim.rng() < 0.5 ? 1 : -1, orbit: 0.8 + sim.rng() * 0.5,
    alert: spawn > 0, alertIn: 0, stun: 0, bleed: null, bleedT: 0, pa: 0, paT: 0, flash: 0, hurtDir: 0, dead: false, deadT: 0,
    solid: !!k.solid || elite, phase: sim.rng() * TAU, move: 0, exp: monsterExp(level) * k.exp * (elite ? 5 : 1),
    attacks: (elite && k.elite.attacks) || k.attacks,
    home: [x, z], goal, los: false, lookT: sim.rng() * 0.2, head: undefined, lost: 0, mill: 1 + sim.rng() * 4,
  };
}

const set = (e, state, dur) => { e.state = state; e.t = 0; e.dur = dur; };

/** 打斷目前動作。 */
export function interrupt(e, sim, state, dur) {
  if (e.atk) { sim.clearTelegraph(e.id); sim.releaseToken(e); e.atk = null; }
  set(e, state, dur);
}

function pickAttack(e, sim, dist) {
  if (!e.los || (KING(e) && sim.p.z < OUTDOOR)) return null;
  for (const key of e.attacks) {
    const a = ATTACKS[key];
    if ((e.cds[key] ?? 0) > 0) continue;
    const gap = dist - e.r - 0.4;
    if (gap > a.range || dist < (a.min ?? 0)) continue;
    return a;
  }
  return null;
}

function begin(e, sim, a) {
  const p = sim.p;
  e.atk = a;
  const speed = e.elite ? 0.92 : 1;
  set(e, 'windup', a.windup * speed);
  e.dir = Math.atan2(p.x - e.x, p.z - e.z);
  e.aimX = p.x; e.aimZ = p.z; e.hitDone = false;
  const big = e.elite ? 1.25 : 1;
  if (a.heavy) {
    const base = { owner: e.id, dur: e.dur, dir: e.dir };
    if (a.shape === 'line') sim.telegraph({ ...base, shape: 'line', x: e.x, z: e.z, len: a.len * (e.elite ? 1.15 : 1) + e.r, w: a.w * (e.elite ? 1.4 : 1) });
    else if (a.shape === 'arc') sim.telegraph({ ...base, shape: 'arc', x: e.x, z: e.z, r: a.r * big, half: a.half });
    else if (a.at === 'target') sim.telegraph({ ...base, shape: 'circle', x: p.x, z: p.z, r: a.r * (e.elite ? 1.1 : 1) });
    else sim.telegraph({ ...base, shape: 'circle', x: e.x + Math.sin(e.dir) * a.off * big, z: e.z + Math.cos(e.dir) * a.off * big, r: a.r * big });
  }
  sim.emit('windup', { e, atk: a });
}

function strike(e, sim) {
  const a = e.atk, p = sim.p;
  const big = e.elite ? 1.25 : 1;
  const hit = (extra) => sim.hurtPlayer(e, a, extra);
  if (a.shape === 'arc') {
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
    if (d - 0.4 <= (a.heavy ? a.r * big : a.r + e.r) && Math.abs(angDiff(Math.atan2(dx, dz), e.dir)) <= a.half + 0.25) hit();
    sim.emit('enemyStrike', { e, atk: a });
  } else if (a.shape === 'circle') {
    let cx, cz, r;
    if (a.at === 'target') { cx = e.aimX; cz = e.aimZ; r = a.r * (e.elite ? 1.1 : 1); e.x = cx; e.z = cz; }
    else { cx = e.x + Math.sin(e.dir) * a.off * big; cz = e.z + Math.cos(e.dir) * a.off * big; r = a.r * big; }
    if (Math.hypot(p.x - cx, p.z - cz) <= r + 0.25) hit();
    sim.emit('slam', { e, x: cx, z: cz, r });
  } else if (a.shape === 'shot') {
    const base = Math.atan2(p.x - e.x, p.z - e.z), volley = { hit: false }; // 同一輪最多打中一次
    for (let i = 0; i < a.n; i++) {
      const th = base + (i - (a.n - 1) / 2) * (a.spread ?? 0);
      sim.shoot({ e, atk: a, x: e.x + Math.sin(th) * (e.r + 0.3), z: e.z + Math.cos(th) * (e.r + 0.3), dir: th, speed: a.speed, r: 0.34, volley });
    }
    sim.emit('shoot', { e, atk: a });
  }
}

const FLY = (e) => e.k.move === 'fly';
/** 隔著牆或貨櫃看不到人。飛的看得到整片甲板。 */
function look(e, sim, dt) {
  if ((e.lookT -= dt) > 0) return;
  e.lookT = 0.12 + sim.rng() * 0.05;
  e.los = FLY(e) ? sim.p.z > OUTDOOR : sim.map.clear(e.x, e.z, sim.p.x, sim.p.z);
  if (!e.los && !FLY(e)) e.head = sim.map.nav.steer(sim.toPlayer(), e.x, e.z);
}
/** 禿鷲和貨櫃蟹王不進船艙。蟹王塞不進門，會守在甲板上，等你回來再追。 */
const OUTDOOR = -54;
const KING = (e) => e.kind === 'hermit';

export function updateEnemy(e, sim, dt) {
  const p = sim.p;
  e.px = e.x; e.pz = e.z; e.pdir = e.dir;
  e.flash = Math.max(0, e.flash - dt);
  for (const k in e.cds) if (e.cds[k] > 0) e.cds[k] -= dt;
  if (e.paT > 0) { e.paT -= dt; if (e.paT <= 0) e.pa = 0; }
  if (e.bleed && e.bleed.stacks > 0) {
    e.bleedT -= dt;
    if (e.bleedT <= 0) { e.bleedT = 0.5; sim.bleedTick(e); if (e.dead) return; }
  }
  // 擊退
  if (e.kx || e.kz) {
    e.x += e.kx * dt; e.z += e.kz * dt;
    const f = Math.exp(-11 * dt); e.kx *= f; e.kz *= f;
    if (Math.abs(e.kx) + Math.abs(e.kz) < 0.05) e.kx = e.kz = 0;
  }
  const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz) || 1e-3;
  const toP = Math.atan2(dx, dz);

  if (e.stun > 0) {
    e.stun -= dt; e.vx = e.vz = 0; e.move = 0;
    if (e.stun <= 0) set(e, 'chase', 0);
    settle(e, sim, dt);
    return;
  }
  if (e.delay > 0) { e.delay -= dt; return; }
  e.t += dt;

  switch (e.state) {
    case 'spawn':
      e.dir = toP;
      if (e.t >= e.dur) { set(e, 'chase', 0); }
      return;
    case 'idle': {
      if (!e.alert) {
        const see = p.dead || !sim.run.stirred ? 0 : e.k.solid || e.zone === 0 ? 6.4 : e.goal ? 7 : 8.2; // 剛下車、還沒走開之前不會被盯上
        if (dist < see) { look(e, sim, dt); if (e.los) sim.alertPack(e); }
        if (!e.alert && (e.goal || dist < 26)) idle(e, sim, dt); // 遠在畫面外又沒事做的不用算
      } else {
        e.alertIn -= dt;
        if (e.alertIn <= 0) { set(e, 'notice', e.k.solid ? 0.75 : 0.35); sim.emit('notice', { e }); }
      }
      return;
    }
    case 'notice':
      e.dir = turn(e.dir, toP, 6 * dt);
      if (e.t >= e.dur) set(e, 'chase', 0);
      return;
    case 'stagger':
      e.vx = e.vz = 0;
      if (e.t >= e.dur) set(e, 'chase', 0);
      break;
    case 'windup': {
      const a = e.atk;
      e.vx = e.vz = 0;
      const left = e.dur - e.t;
      // 蓄力前段還會微調方向，後段鎖死，讓玩家看得懂往哪邊閃
      if (!a.heavy && left > 0.18) e.dir = turn(e.dir, toP, 5 * dt);
      if (a.leap && left < a.leap) {
        const k = 1 - left / a.leap;
        if (e.fromX === undefined) { e.fromX = e.x; e.fromZ = e.z; }
        e.x = e.fromX + (e.aimX - e.fromX) * k; e.z = e.fromZ + (e.aimZ - e.fromZ) * k;
        e.y = Math.sin(k * Math.PI) * 3.2;
      }
      if (a.lunge && left < 0.16 && dist > e.r + 0.7) { e.x += Math.sin(e.dir) * a.lunge * dt / 0.16; e.z += Math.cos(e.dir) * a.lunge * dt / 0.16; }
      if (e.t >= e.dur) {
        e.y = 0; e.fromX = undefined;
        if (a.shape === 'line') {
          e.dashLen = a.len * (e.elite ? 1.15 : 1);
          set(e, 'dash', e.dashLen / a.speed);
          sim.emit('dash', { e, atk: a });
        } else { strike(e, sim); if (e.atk && !e.dead) finish(e, sim); } // 出手時可能反被反擊打斷
      }
      break;
    }
    case 'dash': {
      const a = e.atk;
      e.x += Math.sin(e.dir) * a.speed * dt; e.z += Math.cos(e.dir) * a.speed * dt;
      if (!e.hitDone && Math.hypot(p.x - e.x, p.z - e.z) < e.r + 0.4 + a.w * 0.25) { e.hitDone = true; sim.hurtPlayer(e, a); }
      if (e.t >= e.dur && e.atk) finish(e, sim);
      break;
    }
    case 'recover':
      e.vx = e.vz = 0;
      if (e.t >= e.dur) set(e, 'chase', 0);
      break;
    case 'escape':
      e.vx = e.vz = 0; e.move = 0;
      if (e.t >= e.dur) { e.dead = true; e.gone = true; e.deadT = 0; sim.emit('thiefGone', { e }); return; }
      break;
    default: {
      if (p.dead) { e.vx *= 0.9; e.vz *= 0.9; e.move = 0; break; }
      if (e.k.move === 'flee') { flee(e, sim, dt, dist, toP); break; }
      look(e, sim, dt);
      if (giveUp(e, sim, dt, dist)) break;
      e.wait -= dt;
      if (e.wait <= 0) {
        const a = pickAttack(e, sim, dist);
        if (a && sim.takeToken(e, a)) { begin(e, sim, a); break; }
      }
      steer(e, sim, dt, dist, toP);
    }
  }
  settle(e, sim, dt);
}

/** 沒被驚動的時候：被趕進船的先跑到定點，其他的在附近晃。 */
function idle(e, sim, dt) {
  let ax = 0, az = 0, v = e.k.speed * 0.3;
  if (e.goal) {
    const nav = sim.map.nav;
    if (nav.at(e.goal, e.x, e.z) < 1.6 + e.orbit) { e.goal = null; e.home = [e.x, e.z]; } else {
      if ((e.lookT -= dt) <= 0 || e.head === undefined) { e.lookT = 0.18; e.head = nav.steer(e.goal, e.x, e.z); }
      ax = Math.sin(e.head); az = Math.cos(e.head); v = Math.max(4.6, e.k.speed);
    }
  } else if (!e.k.solid && (e.mill -= dt) < 0) {
    if (e.mill < -1.1) { e.mill = 1.5 + sim.rng() * 4; e.head = undefined; } else {
      if (e.head === undefined) { const a = sim.rng() * TAU, hx = e.home[0] + Math.sin(a) * 1.3, hz = e.home[1] + Math.cos(a) * 1.3; e.head = Math.atan2(hx - e.x, hz - e.z); }
      ax = Math.sin(e.head); az = Math.cos(e.head);
    }
  }
  apart(e, sim, (x, z) => { ax += x; az += z; });
  const acc = Math.min(1, dt * 7); e.vx += (ax * v - e.vx) * acc; e.vz += (az * v - e.vz) * acc;
  e.move = Math.hypot(e.vx, e.vz); if (e.move < 0.05) { e.move = 0; return; }
  e.x += e.vx * dt; e.z += e.vz * dt; if (e.move > 0.4) e.dir = turn(e.dir, Math.atan2(e.vx, e.vz), 7 * dt);
  settle(e, sim, dt);
}

/** 追丟了：路太遠又看不到人，過幾秒就算了，留在原地。 */
function giveUp(e, sim, dt, dist) {
  const far = (FLY(e) || KING(e)) && sim.p.z < OUTDOOR - 3 ? true : !FLY(e) && !e.los && dist > 15;
  e.lost = far ? e.lost + dt : 0;
  if (e.lost < 2.6) return false;
  e.lost = 0; e.alert = false; e.home = [e.x, e.z]; e.vx = e.vz = 0; e.move = 0; set(e, 'idle', 0); sim.releaseToken(e); return true;
}

/** 叼寶狐：往船的深處跑一段、停下來回頭看一眼再跑。時間到或跑到底就鑽洞溜走。 */
function flee(e, sim, dt, dist, toP) {
  const nav = sim.map.nav, deep = (nav.deep ??= nav.field(0, -104)); e.left = (e.left ?? THIEF.stay) - dt; e.beat = (e.beat ?? THIEF.run) - dt;
  if (e.left <= 0 || nav.at(deep, e.x, e.z) < 2.5) { set(e, 'escape', 0.7); sim.emit('thiefEscape', { e }); return; }
  if (e.beat <= 0 && (dist < 2 ? e.beat < -0.4 : dist < 6.5 ? e.beat < -THIEF.rest : e.beat < -2.4)) e.beat = THIEF.run * (0.8 + sim.rng() * 0.5);
  let ax = 0, az = 0;
  if (e.beat > 0) { if ((e.lookT -= dt) <= 0 || e.head === undefined) { e.lookT = 0.14; e.head = nav.steer(deep, e.x, e.z); } ax = Math.sin(e.head); az = Math.cos(e.head); }
  const acc = Math.min(1, dt * 9), v = e.k.speed;
  e.vx += (ax * v - e.vx) * acc; e.vz += (az * v - e.vz) * acc; e.x += e.vx * dt; e.z += e.vz * dt; e.move = Math.hypot(e.vx, e.vz);
  e.dir = turn(e.dir, e.beat > 0 ? Math.atan2(e.vx, e.vz) : toP, 11 * dt);
}

function finish(e, sim) {
  const a = e.atk;
  const quick = e.elite ? 0.75 : 1;
  e.cds[a.key] = (a.cd[0] + sim.rng() * (a.cd[1] - a.cd[0])) * quick;
  e.wait = 0.25 + sim.rng() * 0.35;
  sim.releaseToken(e);
  sim.clearTelegraph(e.id);
  e.atk = null;
  // 櫃蟹半血後會連砸兩次
  if (e.kind === 'hermit' && a.key === 'pounce' && e.hp < e.maxHp * 0.5 && !e.again) { e.again = true; e.cds.pounce = 0; e.wait = 0; set(e, 'recover', 0.25); return; }
  e.again = false;
  set(e, 'recover', a.recover * quick);
}

function steer(e, sim, dt, dist, toP) {
  const p = sim.p;
  const near = e.r + 0.4;
  let speed = e.k.speed * (e.elite ? 1.08 : 1), ax = Math.sin(toP), az = Math.cos(toP);
  const move = e.k.move;
  if (move === 'walk') {
    if (dist < near + 0.7) speed = 0;
  } else if (move === 'fly') {
    // 繞著玩家打轉，等下一次俯衝
    const want = 3.3 * e.orbit;
    const radial = (dist - want) * 0.9;
    ax = Math.sin(toP) * radial + Math.cos(toP) * e.side * 1.1; az = Math.cos(toP) * radial - Math.sin(toP) * e.side * 1.1;
  } else if (move === 'pack') {
    const token = sim.hasRoom(e);
    const want = token ? near + 0.6 : 4.3 * e.orbit;
    if (!token || (e.cds.nip > 0 && e.cds.leap > 0)) {
      const radial = (dist - 4.3 * e.orbit) * 0.8;
      ax = Math.sin(toP) * radial + Math.cos(toP) * e.side; az = Math.cos(toP) * radial - Math.sin(toP) * e.side;
      speed *= dist > 7 ? 1 : 0.52;
    } else if (dist < want) speed = 0;
    else if (dist < 5) speed *= 0.8;
  } else if (move === 'range') {
    const want = e.elite ? 5.6 : 6.6;
    const radial = dist > want + 1 ? 1 : dist < want - 1.4 ? -1 : 0;
    ax = Math.sin(toP) * radial + Math.cos(toP) * e.side * 0.45; az = Math.cos(toP) * radial - Math.sin(toP) * e.side * 0.45;
    if (dist < 3) speed *= 1.25;
  }
  // 隔著牆：照路線繞過去
  if (!e.los && e.head !== undefined && !FLY(e)) { ax = Math.sin(e.head); az = Math.cos(e.head); speed = e.k.speed * (e.elite ? 1.08 : 1); }
  const l = Math.hypot(ax, az);
  if (l > 1) { ax /= l; az /= l; }
  apart(e, sim, (x, z) => { ax += x; az += z; });
  const acc = Math.min(1, dt * (e.k.solid ? 5 : 8));
  e.vx += (ax * speed - e.vx) * acc; e.vz += (az * speed - e.vz) * acc;
  e.x += e.vx * dt; e.z += e.vz * dt;
  const v = Math.hypot(e.vx, e.vz);
  e.move = v;
  const face = e.los && (move === 'range' || move === 'fly' || dist < 5) ? toP : Math.atan2(e.vx, e.vz);
  e.dir = turn(e.dir, face, (e.k.solid ? 3.2 : 8) * dt);
  if (sim.rng() < dt * 0.25) e.side = -e.side;
}

/** 同伴之間保持距離。 */
function apart(e, sim, push) {
  for (const o of sim.enemies) {
    if (o === e || o.dead) continue;
    const ox = e.x - o.x, oz = e.z - o.z; if (ox > 4 || ox < -4 || oz > 4 || oz < -4) continue;
    const d = Math.hypot(ox, oz), want = (e.r + o.r) * 1.25;
    if (d < want && d > 1e-3) { const k = (want - d) / want; push((ox / d) * k * 1.6, (oz / d) * k * 1.6); }
  }
}

/** 碰牆時的身體不能比找路用的縫寬（0.42），不然會一直頂著門框過不去。貨櫃蟹王例外，牠只在甲板上。 */
const SQUEEZE = 0.41;
/** 把位置推回能走的範圍，並避開障礙與玩家。 */
function settle(e, sim, dt) {
  if (e.atk?.leap && e.state === 'windup') return;
  const fly = FLY(e);
  if (KING(e) && e.z < OUTDOOR + 3) e.z = Math.min(OUTDOOR + 3, e.z + 0.08);
  const w = sim.resolve(e.x, e.z, KING(e) ? e.r * 0.8 : Math.min(e.r * 0.8, SQUEEZE), fly);
  if (w.hit && e.state === 'dash' && !fly) { e.t = e.dur; }
  e.x = w.x; e.z = w.z;
  if (!fly || e.state !== 'dash') {
    const p = sim.p;
    if (p.state !== 'dodge' && e.state !== 'dash') {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz), min = e.r + 0.36;
      if (d < min && d > 1e-3) { const k = min - d; e.x += (dx / d) * k * (e.solid ? 0.3 : 0.8); e.z += (dz / d) * k * (e.solid ? 0.3 : 0.8); }
    }
  }
}
