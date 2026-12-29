// 一趟的流程：出發、翻箱、聲響、沙暴、被趕進船的怪、上車撤離、死掉。
// 撿到的東西都先放在 run.bag，活著開車走才會進營地的倉庫；死了就跟著 run 一起不見。
import * as R from '../rules/index.js';
import { ZONES, makeMap, zoneAt } from './map.js';

const RUN = 5.7;
export const USE = { board: 1.2, crate: 0.8, jeep: 3.1 };

/** 這一段的怪和裝備是幾級。用出發時的等級算，趟中升級會真的覺得變強。 */
export const levelOf = (run, zone) => Math.max(R.SHIP.level[zone], run.level + R.SHIP.offset[zone]) + Math.round(run.heat * R.SHIP.heat[zone]);
/** 這一趟的怪兇幾級：照連續撤離的次數；底線看帶過幾趟東西回來，連著倒下就放軟。 */
export const heatOf = (streak, outs, fails) => Math.max(Math.min(R.SHIP.luckCap, streak), Math.min(R.SHIP.heatFloor, outs) - Math.max(0, fails - 1));

// ───────────────────────── 出發 ─────────────────────────
export function startRun(sim, o = null) {
  const first = o ? o.first : sim.stats.outs === 0, streak = o ? o.luck : Math.min(R.SHIP.luckCap, sim.streak), seed = o?.seed ?? Math.floor(sim.rng() * 1e9), heat = o?.heat ?? heatOf(streak, sim.stats.outs, sim.stats.fails);
  const map = makeMap(seed, { first, streak });
  sim.map = map; sim.clearField(); sim.mode = 'run'; sim.result = null; sim.pf = null; sim.log = [];
  const run = (sim.run = {
    seed, first, luck: streak, heat, level: o?.level ?? sim.char.level, t: 0, bag: [], parts: 0, kills: 0, opened: 0, layers: 0, onShip: 0, safe: false,
    zone: 0, deepest: 0, eta: o?.eta ?? sim.rng.range(...R.STORM.eta), shift: sim.rng.range(-4, 4), front: 99, inStorm: false, stormT: 0, stirred: !!o, wave: 0, packs: 1000,
    at: null, digging: null, board: 0, way: { secs: 0, foes: 0, list: [] }, next: null, lookT: 0, fennec: false, warned: false, hit: false, marks: [],
  });
  sim.boxes = map.boxes.map(([x, z, k], i) => ({ id: `b${i}`, x, z, r: 0.42, k, broken: false, i }));
  for (const c of map.crates) { c.open = 0; c.t = 0; }
  sim.ambush = map.live ? { x: map.live.x, z: map.live.z, prop: map.live, done: false } : null;
  sim.p = sim.makePlayer(...map.spawn);
  if (o) restore(sim, run, o); else { sim.stats.runs++; fill(sim, run); guards(sim); }
  stepStorm(sim, 0); survey(sim); sim.emit('run', { resume: !!o, first });
}

/** 每個箱子在出發時就裝好了：越底下越好，最底下那件的品質就是箱子的等級。 */
function fill(sim, run) {
  const rng = sim.rng;
  for (const c of sim.map.crates) {
    const tier = c.zone + 1; c.loot = [];
    for (let j = 0; j < c.layers; j++) {
      const last = j === c.layers - 1, q = Math.max(0, c.grade - (c.layers - 1 - j)), L = { item: null, parts: rng.int(1, 1 + tier) + (last ? tier : 0), water: j === 0 && rng.chance(0.14) };
      if (last) {
        // 壓箱底：擲三件，多半給目前最用得到的那件，才會真的想要
        const pick = c.gift ? [sim.roll(c.zone, { q, cat: 'oneHand' })] : [0, 1, 2].map(() => sim.roll(c.zone, { q }));
        L.item = pick.length > 1 && rng.chance(0.6) ? pick.map((it) => ({ it, s: sim.compare(it).score })).sort((a, b) => b.s - a.s)[0].it : pick[0];
      } else if (rng.chance(j === 0 ? 0.55 : 0.9)) L.item = sim.roll(c.zone, { q });
      c.loot.push(L);
    }
    c.sign = R.itemSlot(c.loot[c.layers - 1].item);
  }
}

function guards(sim) {
  sim.map.packs.forEach((P, i) => {
    P.units.forEach((kind, j) => { const a = (j / P.units.length) * Math.PI * 2 + sim.rng() * 0.7, r = P.r * (0.35 + sim.rng() * 0.6); sim.spawn(kind, P.at[0] + Math.sin(a) * r, P.at[1] + Math.cos(a) * r, { pack: i, zone: P.zone }); });
    if (P.elite) sim.spawn(P.elite, P.at[0], P.at[1], { pack: i, zone: P.zone, elite: true });
  });
}

// ───────────────────────── 每一步 ─────────────────────────
export function stepRun(sim, dt, input) {
  const run = sim.run, p = sim.p; run.t += dt;
  run.zone = zoneAt(p.z); if (run.zone > run.deepest) { run.deepest = run.zone; sim.emit('zone', { i: run.zone, zone: ZONES[run.zone] }); }
  use(sim, dt, input); if (sim.mode !== 'run') return;
  stepStorm(sim, dt); if (sim.mode !== 'run') return;
  stepWaves(sim); stepAmbush(sim);
  if ((run.lookT -= dt) <= 0) { run.lookT = 0.25; survey(sim); }
}

/** 按住 E：站在箱子旁邊是翻箱，站在吉普車旁邊是上車。 */
function use(sim, dt, input) {
  const run = sim.run, p = sim.p, map = sim.map, still = p.state === 'move' && Math.hypot(input.mx, input.mz) < 0.1;
  let crate = null, best = 1e9;
  for (const c of map.crates) { if (c.open >= c.layers) continue; const d = Math.hypot(c.x - p.x, c.z - p.z) - c.r - p.r; if (d < USE.crate && d < best) { best = d; crate = c; } }
  const jeep = !crate && Math.hypot(map.jeep.x - p.x, map.jeep.z - p.z) < USE.jeep, got = run.bag.length > 0 || run.parts > 0;
  run.at = crate ? { kind: 'crate', c: crate } : jeep ? { kind: 'jeep', ok: got } : null; p.using = null;
  if (input.use && still && crate) {
    p.using = { kind: 'dig', x: crate.x, z: crate.z, c: crate };
    if (run.digging !== crate) { run.digging = crate; sim.emit('dig', { c: crate }); }
    crate.t += dt; if (crate.t >= digTime(crate)) openLayer(sim, crate);
  } else if (run.digging) { run.digging = null; sim.emit('digStop'); }
  if (input.use && still && jeep && got) {
    if (run.board === 0) sim.emit('board'); run.board += dt; p.using = { kind: 'board', x: map.jeep.x, z: map.jeep.z }; if (run.board >= USE.board) leave(sim);
  } else if (run.board > 0) run.board = Math.max(0, run.board - dt * 1.5);
}
export const digTime = (c) => R.CRATE.time[c.open] * (c.safe ? 1.15 : 1);
export const digNoise = (c, j = c.open) => R.CRATE.noise[j] * (c.safe ? 1.2 : 1);
/** 整箱翻到底還要幾秒。 */
export const digLeft = (c) => { let t = -c.t; for (let j = c.open; j < c.layers; j++) t += R.CRATE.time[j] * (c.safe ? 1.15 : 1) + (j > c.open ? 0.2 : 0); return Math.max(0, t); };
/** 翻這一層會吵醒幾隻。 */
export const wakes = (sim, c) => { const r = digNoise(c); let n = 0; for (const e of sim.enemies) if (!e.dead && !e.alert && e.kind !== 'fennec' && Math.hypot(e.x - c.x, e.z - c.z) < r) n++; return n; };

function openLayer(sim, c) {
  const run = sim.run, j = c.open, L = c.loot[j], last = j === c.layers - 1, noise = digNoise(c);
  c.open++; c.t = -0.2; run.layers++; if (c.zone > 0) run.onShip++;
  sim.emit('layer', { c, j, last, item: L.item });
  if (L.item) sim.drop('item', c.x, c.z, { item: L.item, far: 1.25, bottom: last, quick: true });
  if (L.parts) sim.drop('parts', c.x, c.z, { n: L.parts, quick: true });
  if (L.water) sim.drop('water', c.x, c.z);
  makeNoise(sim, c.x, c.z, noise);
  if (last) {
    run.opened++; run.digging = null; if (c.safe) run.safe = true; sim.emit('crate', { c });
    run.marks.push({ t: run.t, left: run.left, k: run.opened, n: run.bag.length + sim.drops.filter((d) => d.kind === 'item').length, foes: run.way.foes, hp: sim.p.hp / sim.s.maxHp + sim.p.potions * R.POTION.healBase });
    if (!run.fennec && !run.first && c.zone < 3 && sim.rng.chance(R.SHIP.fennec)) fennec(sim, c);
  }
}

/** 翻箱的聲響：圈子裡的怪全部醒來，隔著牆也聽得到。 */
export function makeNoise(sim, x, z, r) {
  let woke = 0;
  for (const e of sim.enemies) if (!e.dead && !e.alert && e.kind !== 'fennec' && Math.hypot(e.x - x, e.z - z) < r) { woke++; e.alert = true; e.goal = null; e.alertIn = 0.15 + Math.hypot(e.x - x, e.z - z) * 0.05; }
  sim.emit('noise', { x, z, r, woke });
  const A = sim.ambush; if (A && !A.done && Math.hypot(A.x - x, A.z - z) < r * 0.8) wake(sim);
}

// ───────────────────────── 沙暴 ─────────────────────────
/** 沙暴前緣在哪裡。吉普車那頭先被蓋住，再往船裡推進。 */
export function frontAt(run, jeepZ, t = run.t) { const left = run.eta - t; return left > 0 ? jeepZ + 4 + R.STORM.from * (left / run.eta) : jeepZ + 4 + left * R.STORM.speed; }
/** 現在在沙暴裡每秒會扣掉最大生命的多少。 */
export const stormRate = (run, s) => Math.min(R.STORM.max, R.STORM.dps + R.STORM.grow * Math.max(0, run.t - run.eta)) * (1 - (s?.specific.wind ?? 0));

function stepStorm(sim, dt) {
  const run = sim.run, p = sim.p, z = sim.map.jeep.z; run.left = run.eta - run.t; run.front = frontAt(run, z);
  if (!run.warned && run.left < 30) { run.warned = true; sim.emit('stormNear', { left: run.left }); }
  if (!run.hit && run.left <= 0) { run.hit = true; sim.emit('stormHit'); }
  // 剛下車先讓人看清楚：走開幾步（或過了一會兒）之前，怪不會先發現人
  if (!run.stirred && (run.t > 12 || Math.hypot(p.x - sim.map.spawn[0], p.z - sim.map.spawn[1]) > 3)) run.stirred = true;
  const inside = p.z > run.front; if (inside !== run.inStorm) { run.inStorm = inside; sim.emit('inStorm', { on: inside }); }
  if (!inside) { run.stormT = 0.5; return; }
  run.stormT -= dt; if (run.stormT > 0) return; run.stormT += 0.5;
  const v = Math.max(1, Math.round(sim.s.maxHp * stormRate(run, sim.s) * 0.5)); p.hp -= v; sim.emit('stormHurt', { v });
  if (p.hp <= 0) { p.lastHit = { name: '沙暴', label: '沙暴', key: 'storm', total: v }; lose(sim); }
}

/** 沙暴把沙漠裡的東西趕進船：從吉普車那頭進來，停在你回程的路上。 */
function stepWaves(sim) {
  const run = sim.run, W = R.STORM.waves, n = run.wave, over = n - W.length + 1;
  const [at, budget, elite] = n < W.length ? W[n] : [W[W.length - 1][0] + over * R.STORM.every, W[W.length - 1][1] + over * 0.7, over % 2 === 0];
  if (run.t < at + run.shift) return; run.wave++;
  const nav = sim.map.nav, p = sim.p, path = nav.path(nav.home, p.x, p.z), L = path.length;
  // 停在回程的中段；離玩家和吉普車都留一點距離，才看得到牠們、來得及想要不要繞
  const k = Math.max(0, Math.min(L - 1, Math.round(L * sim.rng.range(0.38, 0.66)))), [gx, gz] = path[L > 46 ? k : 0], goal = L > 46 ? nav.field(gx, gz) : null;
  const units = []; let left = budget * (1 + R.STORM.perHeat * run.heat); while (left > 0.4 && units.length < 7) { const kind = sim.rng.weighted(R.STORM.kinds.filter(([q]) => (q !== 'devil' || n > 0) && (q !== 'vulture' || gz > -50))); units.push(kind); left -= R.SHIP.cost[kind]; }
  const pack = run.packs++, zone = Math.min(2, Math.max(run.first ? 0 : 1, zoneAt(gz)));
  units.forEach((kind, i) => { const e = sim.spawn(kind, (i - (units.length - 1) / 2) * 1.5 + sim.rng.range(-0.4, 0.4), 15 + sim.rng.range(-0.8, 0.8), { pack, zone, goal, elite: !!elite && i === 0 }); e.dir = e.pdir = Math.PI; if (!goal) { e.alert = true; e.alertIn = 0.3 + i * 0.1; } });
  sim.emit('wave', { n: run.wave, count: units.length, elite: !!elite });
}

// ───────────────────────── 活貨櫃、叼寶狐 ─────────────────────────
function stepAmbush(sim) { const A = sim.ambush, p = sim.p; if (A && !A.done && Math.hypot(A.x - p.x, A.z - p.z) < 4.4 && Math.abs(A.z - p.z) < 4.6) wake(sim); }
function wake(sim) {
  const A = sim.ambush; A.done = true; A.prop.gone = true; A.prop.solid.gone = true; sim.map.nav.build();
  const e = sim.spawn('hermit', A.x, A.z, { pack: 900, zone: 1, elite: true, spawn: 0.95 }); sim.emit('ambush', { e, prop: A.prop });
}
function fennec(sim, c) {
  const run = sim.run, nav = sim.map.nav, deep = (nav.deep ??= nav.field(0, -104)); run.fennec = true;
  const path = nav.path(deep, ...c.front), [x, z] = path[Math.min(path.length - 1, 7)], e = sim.spawn('fennec', x, z, { elite: true, zone: c.zone, spawn: 0.5 }); e.solid = false; sim.thief = e; sim.emit('thief', { e });
}

// ───────────────────────── 給介面看的判斷材料 ─────────────────────────
/** 這一箱有多讓人想貪：壓箱底那件的部位和品質，跟身上、包裡同部位最好的比。這兩樣地圖和箱子上都看得到，不算偷看。 */
const lure = (sim, c) => {
  const eq = sim.char.equip, worn = c.sign === 'off' && sim.s.style !== 'oneHand' && eq.main ? eq.main.q + 1 : eq[c.sign]?.q ?? -1;
  const have = sim.run.bag.reduce((q, it) => (R.itemSlot(it) === c.sign ? Math.max(q, it.q) : q), worn), gain = c.grade - have;
  return (Math.max(0, Math.min(4, gain + 1.5)) + c.grade * 0.35) * (c.safe ? 0.9 : 2.2) - (gain <= -2 ? 8 : 0);
};
/** 回車上要幾秒、路上有幾隻；下一箱在哪。這兩行就是「現在走還是再搜一間」的全部線索。 */
export function survey(sim) {
  const run = sim.run, p = sim.p, nav = sim.map.nav, path = nav.path(nav.home, p.x, p.z), foes = sim.enemies.filter((e) => !e.dead && e.kind !== 'fennec');
  const list = foes.filter((e) => { for (let i = 0; i < path.length; i += 3) if (Math.hypot(path[i][0] - e.x, path[i][1] - e.z) < 5) return true; return false; });
  run.way = { secs: nav.at(nav.home, p.x, p.z) / RUN, foes: list.length, list };
  // 推薦的下一箱：近的優先，用得上的值得多走幾秒，明顯用不到的不推薦；保險箱不搶著推薦
  const f = sim.toPlayer(); let best = null, bs = 1e9;
  for (const c of sim.map.crates) { if (c.open >= c.layers) continue; const secs = nav.at(f, ...c.stand) / RUN, v = secs - lure(sim, c) - (c.open ? 1 : 0) - (run.next?.c === c ? 1 : 0); if (v < bs) { bs = v; best = { c, secs, foes: foes.filter((e) => Math.hypot(e.x - c.front[0], e.z - c.front[1]) < 6.5).length, dig: digLeft(c), back: nav.at(nav.home, ...c.stand) / RUN }; } }
  run.next = best;
}

// ───────────────────────── 結束 ─────────────────────────
const tally = (sim) => ({ items: sim.run.bag, parts: sim.run.parts, secs: sim.run.t, left: sim.run.left, kills: sim.run.kills, deepest: sim.run.deepest, opened: sim.run.opened, safe: sim.run.safe, crates: sim.map.crates.map((c) => ({ grade: c.grade, zone: c.zone, safe: c.safe, open: c.open, layers: c.layers })) });

/** 上車離開：這一刻起，撿到的都是你的。 */
function leave(sim) {
  sim.sweep(); const run = sim.run, S = sim.stats; sim.mode = 'out'; sim.over = true; sim.p.using = null;
  S.outs++; S.fails = 0; S.deepest = Math.max(S.deepest, run.deepest); if (run.safe) S.safe++;
  const was = sim.streak; if (run.onShip > 0) sim.streak++; S.streak = Math.max(S.streak, sim.streak);
  for (const it of run.bag) { it.fresh = true; sim.stash.push(it); } sim.parts += run.parts;
  sim.result = { ok: true, ...tally(sim), streak: sim.streak, up: sim.streak > was }; sim.emit('extract', { result: sim.result });
}

/** 倒下時回頭看，最後一個「那時候走還來得及」的時刻：剛翻完一箱、手上有東西、本錢夠、回程不擠。 */
const turnPoint = (run) => run.marks.filter((m) => m.n >= 3 && m.foes <= 5 && m.hp > 0.75 && m.left > 25 && run.t - m.t > 9).pop() ?? null;

/** 倒下：這一趟撿到的全沒了，營地裡的都還在。 */
export function lose(sim) {
  const p = sim.p, S = sim.stats; if (p.dead) return; sim.sweep();
  p.hp = 0; p.dead = true; p.state = 'dead'; p.t = 0; p.using = null; sim.over = true; sim.mode = 'dead'; S.deaths++; S.fails++; S.deepest = Math.max(S.deepest, sim.run.deepest);
  const had = sim.streak; sim.streak = 0;
  sim.result = { ok: false, ...tally(sim), by: p.lastHit, turn: turnPoint(sim.run), zone: zoneAt(p.z), far: sim.map.nav.at(sim.map.nav.home, p.x, p.z) / RUN, hadStreak: had }; sim.emit('death', { by: p.lastHit, result: sim.result });
}

// ───────────────────────── 存到一半的一趟 ─────────────────────────
const r2 = (v) => Math.round(v * 100) / 100;
export function exportRun(sim) {
  const { run, map, p } = sim;
  return {
    seed: run.seed, first: run.first, luck: run.luck, heat: run.heat, level: run.level, eta: run.eta, shift: run.shift, t: r2(run.t), wave: run.wave, packs: run.packs, kills: run.kills, opened: run.opened, layers: run.layers, onShip: run.onShip, safe: run.safe, deepest: run.deepest, fennec: run.fennec, warned: run.warned, marks: run.marks,
    parts: run.parts + sim.drops.reduce((a, d) => a + (d.kind === 'parts' ? d.n : 0), 0), bag: [...run.bag, ...sim.drops.filter((d) => d.kind === 'item').map((d) => d.item)],
    p: { x: r2(p.x), z: r2(p.z), hp: Math.round(p.hp), oc: p.oc, potions: p.potions, potionCd: r2(p.potionCd) },
    crates: map.crates.map((c) => ({ open: c.open, sign: c.sign, loot: c.loot.map((L, j) => (j < c.open ? null : L)) })),
    boxes: sim.boxes.filter((b) => b.broken).map((b) => b.i), water: sim.drops.filter((d) => d.kind === 'water').map((d) => [r2(d.x), r2(d.z)]), ambush: sim.ambush ? sim.ambush.done : null,
    foes: sim.enemies.filter((e) => !e.dead && e.kind !== 'fennec').map((e) => [e.kind, r2(e.x), r2(e.z), Math.max(0.05, r2(e.hp / e.maxHp)), e.elite ? 1 : 0, e.pack, e.zone]),
  };
}
function restore(sim, run, o) {
  for (const k of ['shift', 't', 'wave', 'packs', 'kills', 'opened', 'layers', 'onShip', 'safe', 'deepest', 'fennec', 'warned', 'marks', 'parts', 'bag']) if (o[k] !== undefined) run[k] = o[k];
  sim.map.crates.forEach((c, i) => { const q = o.crates[i]; c.open = q.open; c.sign = q.sign; c.loot = q.loot; });
  for (const i of o.boxes) sim.boxes[i].broken = true;
  if (sim.ambush && o.ambush) { sim.ambush.done = true; sim.ambush.prop.gone = true; sim.ambush.prop.solid.gone = true; sim.map.nav.build(); }
  const p = sim.p; Object.assign(p, o.p, { px: o.p.x, pz: o.p.z }); run.zone = zoneAt(p.z); run.hit = run.t >= run.eta;
  for (const [kind, x, z, hp, elite, pack, zone] of o.foes) { const e = sim.spawn(kind, x, z, { elite: !!elite, pack, zone }); e.hp = Math.max(1, Math.round(e.maxHp * hp)); }
  for (const [x, z] of o.water) sim.drop('water', x, z);
}
