// 一趟的地圖。座標 x 向右、z 向下；吉普車在南端（z 為正），越往北（-z）越深。
// 船的骨架固定，隔間樣式、箱子、守衛、破洞由種子決定，所以同一個種子永遠長出同一張圖。
import { makeRng } from '../rules/rng.js';
import { CRATE, SHIP } from '../rules/tuning.js';

const TAU = Math.PI * 2;

/** 四段，由外到內。tier 決定掉寶表，z0 → z1 是南北範圍。 */
export const ZONES = [
  { key: 'sand', name: '貨櫃灘', z0: 17, z1: -20, tier: 1 },
  { key: 'deck', name: '甲板', z0: -20, z1: -54, tier: 2 },
  { key: 'hold', name: '船艙', z0: -54, z1: -88, tier: 4, indoor: true },
  { key: 'engine', name: '輪機艙', z0: -88, z1: -110, tier: 5, indoor: true },
];
export const zoneAt = (z) => (z > ZONES[0].z1 ? 0 : z > ZONES[1].z1 ? 1 : z > ZONES[2].z1 ? 2 : 3);
/** 貨櫃的半寬、半長、高。 */
export const CAN = { hw: 1.3, hd: 3.2, h: 2.5 };
export const BOUNDS = { x0: -15, x1: 15, z0: -112, z1: 18 };

// ───────────────────────── 基本形狀 ─────────────────────────
const obox = (x, z, hw, hd, rot = 0) => ({ x, z, hw, hd, rot, c: Math.cos(rot), s: Math.sin(rot) });
function boxDist(b, x, z) {
  const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.hw, lz = Math.abs(dx * b.s + dz * b.c) - b.hd;
  const ox = lx > 0 ? lx : 0, oz = lz > 0 ? lz : 0;
  return Math.sqrt(ox * ox + oz * oz) + Math.min(0, lx > lz ? lx : lz);
}
function capDist(a, x, z) {
  let t = ((x - a.x) * a.dx + (z - a.z) * a.dz) * a.inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x - a.x - a.dx * t, ez = z - a.z - a.dz * t;
  return Math.sqrt(ex * ex + ez * ez) - (a.r + a.dr * t * t * (3 - 2 * t));
}
const cap = (x, z, r, x2, z2, r2) => ({ cap: true, x, z, r, dx: x2 - x, dz: z2 - z, dr: r2 - r, inv: 1 / ((x2 - x) ** 2 + (z2 - z) ** 2) });

/** 一塊隔間的局部座標：u 朝走道、v 朝南。side 為 -1（左舷）或 1（右舷），右舷是左舷的鏡像。 */
const frame = (cx, cz, side, turn = 0) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return { at: (u, v) => [cx - side * (u * c + v * s), cz - u * s + v * c], rot: (r) => (side < 0 ? r + turn : -(r + turn)) };
};

/** 同一個種子永遠得到同一張圖。萬一有箱子走不到，就用衍生的種子重擺。 */
export function makeMap(seed, o) {
  for (let k = 0; ; k++) { const m = new GameMap(seed + k * 7919, o); m.seed = seed; if (k > 20 || m.crates.every((c) => c.stand)) return m; }
}

export class GameMap {
  constructor(seed, { first = false, streak = 0 } = {}) {
    this.seed = seed; this.first = first; this.streak = streak; this.rng = makeRng(seed);
    this.areas = []; this.solids = []; this.props = []; this.crates = []; this.boxes = []; this.holes = []; this.rooms = []; this.spots = []; this.packs = []; this.hulls = [];
    this.jeep = { x: 0.6, z: 9.5, r: 1.5, rot: Math.PI / 2 - 0.35 }; this.spawn = [-1.9, 6.6]; this.solid(this.jeep.x, this.jeep.z, 0.95, 1.85, this.jeep.rot);
    this.colors = this.shuffle([0, 1, 2, 3, 4, 5, 6]); this.ci = 0;
    this.sand(); this.deck(); this.hold(); this.engine();
    for (const s of this.spots) { const w = this.resolve(s.front[0], s.front[1], 0.75); s.front = [w.x, w.z]; } // 守衛站的地方不能卡在桌子裡
    this.pickCrates(); this.nav = new Nav(this); for (const c of this.crates) c.stand = this.standAt(c); this.pickPacks();
  }

  /** 地圖的亂數只給地圖用；戰鬥與掉落另外擲，讀檔重建才會長出同一張圖。 */
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(this.rng() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }
  color() { return this.colors[this.ci++ % this.colors.length]; }

  // ───────────── 擺東西 ─────────────
  solid(x, z, hw, hd, rot = 0) { const b = obox(x, z, hw, hd, rot); this.solids.push(b); return b; }
  round(x, z, r) { this.solids.push({ round: true, x, z, r }); }
  prop(kind, x, z, rot = 0, o = {}) { const p = { kind, x, z, rot, ...o }; this.props.push(p); return p; }
  /** 關著的貨櫃。 */
  can(x, z, rot, o = {}) { const solid = this.solid(x, z, CAN.hw, CAN.hd, rot); return this.prop('can', x, z, rot, { color: this.color(), n: 1, solid, ...o }); }
  /** 沒有頂、南端敞開的貨櫃，走得進去。 */
  openCan(F, u, v, r = 0) {
    const [x, z] = F.at(u, v), rot = F.rot(r), c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const w = CAN.hw + 0.25, put = (lx, lz, hw, hd) => { const [a, b] = at(lx, lz); this.solid(a, b, hw, hd, rot); };
    put(-w, 0, 0.14, CAN.hd); put(w, 0, 0.14, CAN.hd); put(0, -CAN.hd + 0.1, w, 0.16);
    this.prop('open', x, z, rot, { color: this.color(), w });
    return { at: at(0, -CAN.hd + 1.15), dir: rot, front: at(0, CAN.hd + 1.4) };
  }
  /** 路邊可以砸爛的紙箱、塑膠籃、空桶。 */
  box(x, z) { this.boxes.push([x, z, Math.floor(this.rng() * 3)]); }
  /** 可能放箱子的位置。front 是守衛站的地方。 */
  spot(zone, x, z, dir, front, o = {}) { this.spots.push({ zone, x, z, dir, front, ...o }); }

  // ───────────── 貨櫃灘 ─────────────
  sand() {
    const r = this.rng;
    this.areas.push(cap(0, 10, 6.2, 0, -1, 12.6), cap(0, -1, 12.6, 0, -12, 12.2), cap(0, -12, 12.2, 0, -20.5, 4.5));
    // 開場就看得到的第一箱：就在下車的地方旁邊
    const kinds = this.shuffle(['open', 'open', 'corner', 'plate']);
    const pads = [[-7.9, 0.2, -1], [7.9, -1.6, 1], [-7.7, -11.6, -1], [7.7, -12.4, 1]];
    if (this.first) { const i = kinds.indexOf('corner'); [kinds[0], kinds[i]] = [kinds[i], kinds[0]]; }
    const keep = [this.first ? 0 : r.int(0, 1), r.int(2, 3)]; // 近的、遠的各一箱，其他兩塊只有雜物
    pads.forEach(([x, z, side], i) => {
      const F = frame(x + r.range(-0.5, 0.5), z + r.range(-0.6, 0.6), side, r.range(-0.3, 0.3));
      if (!keep.includes(i)) this.junk(F, 0); else this[`pad_${kinds[i]}`](F, 0, side);
    });
    for (const [x, z, s] of [[-12.6, 6.5, 1.3], [12.2, 7.4, 1.1], [13.4, -7, 1.5], [-13.6, -6.4, 1.4]]) this.prop('rock', x + r.range(-0.6, 0.6), z + r.range(-0.6, 0.6), r() * TAU, { s });
    this.prop('gate', 0, -20.4, 0);
  }
  pad_open(F, zone) { const o = this.openCan(F, -0.6, -0.6, 0); this.spot(zone, ...o.at, o.dir, o.front); const [x, z] = F.at(2.6, -2.2); this.barrels(x, z); }
  pad_corner(F, zone) {
    this.can(...F.at(-2.7, 0.7), F.rot(0)); this.can(...F.at(1.95, -3.2), F.rot(Math.PI / 2));
    this.spot(zone, ...F.at(-0.2, -0.7), F.rot(0.5), F.at(1.8, 1.4)); this.box(...F.at(-0.8, 1.6));
  }
  pad_plate(F, zone, side) {
    this.round(...F.at(-2.7, -2.0), 0.95); this.round(...F.at(-2.9, 1.7), 0.85); this.prop('rock', ...F.at(-2.7, -2.0), 1.2, { s: 1.05 }); this.prop('rock', ...F.at(-2.9, 1.7), 4, { s: 0.92 });
    this.prop('plate', ...F.at(-3.3, -0.3), F.rot(Math.PI / 2), { side });
    this.spot(zone, ...F.at(-1.6, -0.2), F.rot(Math.PI / 2 - 0.5), F.at(1.2, 0.6)); this.box(...F.at(-0.4, -2.2));
  }
  junk(F) {
    const r = this.rng; this.can(...F.at(-1.4, -0.8), F.rot(r.range(0.5, 1.3)), { sunk: true }); this.barrels(...F.at(1.9, 1.6));
    for (const [u, v] of [[1.6, -2.4], [2.6, -1.8], [-2.2, 2.6]]) this.box(...F.at(u, v));
  }
  barrels(x, z) { this.round(x, z, 0.62); this.prop('barrels', x, z, this.rng() * TAU, { n: this.rng.int(2, 3), color: this.color() }); }

  // ───────────── 甲板：三排貨櫃，中間是走道 ─────────────
  deck() {
    const r = this.rng;
    this.areas.push(obox(0, -36.8, 12.6, 17));
    const rows = [-26.2, -36.4, -46.6], U = [-3, 0, 3]; // u 越大越靠走道
    // 六個隔間裡挑四個放箱子：每一排至少一個
    const bays = this.shuffle([0, 1, 2, 3, 4, 5]), chosen = [bays[0]];
    for (const b of bays) if (chosen.length < 3 && !chosen.some((q) => q >> 1 === b >> 1)) chosen.push(b);
    chosen.push(bays.find((b) => !chosen.includes(b)));
    rows.forEach((z, k) => [-1, 1].forEach((side) => {
      const id = k * 2 + (side > 0 ? 1 : 0), F = frame(side * 8.3, z + r.range(-0.3, 0.3), side), has = chosen.includes(id), at = has ? r.int(0, 2) : -1, gap = has ? (at + r.int(1, 2)) % 3 : r.int(0, 2);
      if (has && r.chance(0.34)) { // 圍出來的小空地
        this.can(...F.at(3, -0.6), F.rot(0)); this.can(...F.at(-1.6, -3.2), F.rot(Math.PI / 2)); this.spot(1, ...F.at(-2.6, -0.9), F.rot(0.45), F.at(-0.8, 1.8)); this.box(...F.at(-3.7, 2.2)); this.box(...F.at(0.9, -1.2)); return;
      }
      U.forEach((u, i) => {
        if (i === at) { const o = this.openCan(F, u, r.range(-0.2, 0.2), r.range(-0.05, 0.05)); this.spot(1, ...o.at, o.dir, o.front); return; }
        if (i === gap) { if (r.chance(0.6)) this.barrels(...F.at(u, r.range(-1.5, 0.6))); this.box(...F.at(u + r.range(-0.6, 0.6), r.range(1, 2.4))); if (r.chance(0.5)) this.box(...F.at(u + r.range(-0.6, 0.6), r.range(-2.8, -1.8))); return; }
        // 最外側偶爾疊兩層，看得出是貨輪；疊高的不放在箱子開口的正南邊
        const p = this.can(...F.at(u, r.range(-0.25, 0.25)), F.rot(r.range(-0.03, 0.03)), { n: i === 0 && k === 2 ? 2 : 1 });
        if (p.n === 1) this.hulls.push(p);
      });
    }));
    // 走道上斜倒的東西，逼人繞一下，但一定留得下兩個人寬
    const s = r.chance(0.5) ? 1 : -1; this.solid(s * 2.1, -31.4, 1.5, 0.45, 0.2 * s); this.prop('boom', s * 2.1, -31.4, 0.2 * s, { w: 1.5 });
    const q = -s; this.round(q * 2.2, -41.6, 0.8); this.prop('winch', q * 2.2, -41.6, r() * TAU);
    this.prop('rails', 0, -36.8);
  }

  // ───────────── 船艙：一條走廊，兩側是房間 ─────────────
  hold() {
    const r = this.rng;
    this.areas.push(obox(0, -71.4, 2.6, 18.4));
    const rows = [-60.2, -71, -81.8], order = this.shuffle([0, 1, 2, 3, 4, 5]), shut = order.slice(0, 2), empty = order[2];
    // 兩側各至少開一間，不然走廊會空一整邊
    if (shut[0] % 2 === shut[1] % 2 && empty % 2 === shut[0] % 2) [shut[1], order[3]] = [order[3], shut[1]];
    const kinds = this.shuffle(['bunks', 'racks', 'mess', 'tank']); let n = 0;
    rows.forEach((z, k) => [-1, 1].forEach((side) => {
      const id = k * 2 + (side > 0 ? 1 : 0), open = !shut.includes(id), door = z + r.range(-2.6, 2.6), room = { id, side, x: side * 8, z, hw: 4.6, hd: 4.8, door, open, zone: 2 };
      this.rooms.push(room); if (!open) return;
      this.areas.push(obox(room.x, z, room.hw, room.hd), obox(side * 3, door, 1.4, 1.35));
      const F = frame(room.x, z, side); room.look = kinds[n++ % 4]; this[`room_${room.look}`](F, side);
      const v = r.range(-3, 2.2); this.spot(2, ...F.at(-3.5, v), F.rot(Math.PI / 2 - 0.25), F.at(-0.6, v * 0.5), { empty: id === empty });
      this.box(...F.at(3.4, door - z > 0 ? -3.6 : 3.6)); if (r.chance(0.6)) this.box(...F.at(2.6, door - z > 0 ? -3.9 : 3.9));
      this.hole(room.x + r.range(-2.4, 2.4), z + r.range(-2.4, 2.4), r.range(1.5, 2.5)); if (r.chance(0.55)) this.hole(room.x + r.range(-3.4, 3.4), z + r.range(-3.6, 3.6), r.range(0.7, 1.2));
    }));
    for (const z of [-57.6, -66.4, -74.6, -84.6]) this.hole(r.range(-1.6, 1.6), z + r.range(-1.4, 1.4), r.range(1.1, 2));
    for (const z of [-63.4, -78]) if (r.chance(0.8)) { const s = r.chance(0.5) ? 1 : -1; this.solid(s * 1.75, z, 0.8, 0.6, r.range(-0.4, 0.4)); this.prop('trolley', s * 1.75, z, r.range(-0.4, 0.4), { color: this.color() }); }
  }
  room_bunks(F) { for (const u of [-0.6, 2.4]) { const [x, z] = F.at(u, -3.9); this.solid(x, z, 1.25, 0.6); this.prop('bunk', x, z, 0); } const [x, z] = F.at(0.4, 1.6); this.round(x, z, 0.75); this.prop('table', x, z, this.rng() * TAU); }
  room_racks(F) { for (const v of [-2.2, 1.7]) { const [x, z] = F.at(0.4, v); this.solid(x, z, 1.9, 0.42); this.prop('rack', x, z, 0, { w: 1.9 }); } }
  room_mess(F) { for (const [u, v] of [[0.2, -2.1], [0.6, 1.9]]) { const [x, z] = F.at(u, v), a = this.rng.range(-0.3, 0.3); this.solid(x, z, 1.3, 0.55, a); this.prop('mess', x, z, a); } }
  room_tank(F) { const [x, z] = F.at(0.4, -0.6); this.round(x, z, 1.35); this.prop('tank', x, z, this.rng() * TAU); }

  // ───────────── 輪機艙 ─────────────
  engine() {
    const r = this.rng;
    this.areas.push(obox(0, -99, 11.6, 10.4));
    this.solid(0, -98.4, 2.8, 4); this.prop('engine', 0, -98.4);
    for (const s of [-1, 1]) { this.round(s * 6.4, -92.6, 1.05); this.prop('pump', s * 6.4, -92.6, 0); const z = -98 + r.range(-1, 1); this.solid(s * 10.2, z, 1, 1.9); this.prop('genset', s * 10.2, z, 0, { side: s }); }
    const s = r.chance(0.5) ? 1 : -1;
    this.spot(3, 0, -107.8, 0, [0, -104.4], { safe: true });
    this.spot(3, s * 9.6, -106.4, -s * 0.6, [s * 7.6, -103.6]);
    this.spot(3, -s * 9.6, -91.2, -s * -1.2, [-s * 7.6, -95.6], { spare: true });
    for (const [x, z] of [[-s * 8.6, -107.4], [-s * 9.6, -106.6], [s * 4.6, -90.4]]) this.box(x, z);
    this.hole(-3.6, -92.4, 2.1); this.hole(5.4, -101.6, 2.6); this.hole(-6.8, -104.6, 1.6); this.hole(0.4, -106.4, 1.7);
  }
  hole(x, z, r) { this.holes.push({ x, z, r, seed: this.rng() * 50 }); }

  // ───────────── 箱子 ─────────────
  /** 每一段的箱子等級照權重抽，再挑一個升一級：每趟都有一箱特別想拿的。連續撤離幾次，就再多幾個箱子各升一級。 */
  pickCrates() {
    const r = this.rng;
    for (const s of this.spots) {
      if (s.empty || s.spare) continue;
      const grade = s.safe ? r.weighted(CRATE.safe) : r.weighted(CRATE.grades[s.zone]);
      this.crates.push({ id: this.crates.length, x: s.x, z: s.z, dir: s.dir, zone: s.zone, safe: !!s.safe, front: s.front, grade, r: 0.72 });
    }
    this.crates.sort((a, b) => b.z - a.z).forEach((c, i) => { c.id = i; });
    if (this.first) { const [a, b] = this.crates; a.grade = 3; a.gift = true; if (b) b.grade = 2; }
    const pool = this.crates.filter((c) => !c.safe && !c.gift && c.grade < 5); const star = r.pick(pool); star.grade++; star.star = true;
    const rest = this.crates.filter((c) => !c.safe && !c.gift && !c.star && c.grade < 6); for (let i = Math.round(this.streak * SHIP.boxPerStreak); i > 0 && rest.length; i--) { const c = rest.splice(Math.floor(r() * rest.length), 1)[0]; c.grade++; c.lucky = true; }
    for (const c of this.crates) c.layers = c.safe ? CRATE.safeLayers : CRATE.layers[c.grade];
  }

  /** 翻這個箱子時人會站的地方：摸得到箱子、中間沒隔著鐵皮、從吉普車走得到。 */
  standAt(c) {
    const n = this.nav; let best = null, bd = 1e9;
    for (let z = c.z - 1.9; z <= c.z + 1.9; z += 0.5) for (let x = c.x - 1.9; x <= c.x + 1.9; x += 0.5) {
      const k = n.index(x, z), [a, b] = n.center(k), d = Math.hypot(a - c.x, b - c.z); if (!n.free[k] || d > 1.8 || d >= bd || !(n.at(n.home, a, b) < 400) || !this.clear(a, b, c.x, c.z, 0.05)) continue; bd = d; best = [a, b];
    }
    return best;
  }

  // ───────────── 守衛 ─────────────
  pickPacks() {
    const r = this.rng;
    for (const c of this.crates) {
      if (c.gift) continue;
      const P = SHIP.packs[c.zone]; let left = P.budget + Math.max(0, c.grade - P.base) * SHIP.packPerGrade + Math.max(0, this.streak - SHIP.heatFloor) * SHIP.hotPack + r.range(-0.4, 0.4); if (this.first) left = c.zone ? left - 0.9 : 1.6;
      const units = [], lead = r.weighted(P.lead); let kind = lead; const elite = c.safe ? r.pick(['loader', 'devil']) : c.star && c.zone > 0 && r.chance(0.5) ? r.weighted(P.lead) : null;
      if (elite) left = c.safe ? SHIP.safeHelp : left - SHIP.eliteCost;
      while (left > 0.35 && units.length < 6) { units.push(kind); left -= SHIP.cost[kind]; if (SHIP.cost[kind] > 2 || r.chance(0.35)) kind = r.weighted(P.fill); if (SHIP.cost[kind] > left + 0.8) kind = P.fill[0][0]; }
      this.packs.push({ at: c.front, r: 2.3, units, elite, crate: c.id, zone: c.zone });
    }
    // 走道和走廊上遊蕩的一群
    if (!this.first) for (const [zone, x, z] of [[1, 0, r.range(-44, -28)], [2, 0, r.range(-80, -62)]]) if (r.chance(0.75)) { const P = SHIP.packs[zone]; this.packs.push({ at: [x, z], r: 1.8, units: Array(r.int(2, 3)).fill(P.fill[0][0]), elite: null, crate: -1, zone }); }
    // 甲板上某一個貨櫃其實是活的
    const near = this.hulls.filter((p) => this.crates.some((c) => c.zone === 1 && Math.hypot(c.x - p.x, c.z - p.z) < 9));
    if (!this.first && near.length && r.chance(SHIP.hermit)) { const p = r.pick(near); this.live = p; p.live = true; }
  }

  // ───────────── 幾何查詢 ─────────────
  /** 能走範圍的有號距離：負的在裡面。 */
  dist(x, z) {
    let d = 1e9;
    for (const a of this.areas) { const v = a.cap ? capDist(a, x, z) : boxDist(a, x, z); if (v < d) d = v; }
    for (const b of this.solids) {
      if (b.gone) continue;
      if (b.round) { const v = b.r - Math.hypot(x - b.x, z - b.z); if (v > d) d = v; continue; }
      const dx = x - b.x, dz = z - b.z, R = b.hw + b.hd; if (dx > R + 3 || dx < -R - 3 || dz > R + 3 || dz < -R - 3) continue;
      const v = -boxDist(b, x, z); if (v > d) d = v;
    }
    return d;
  }
  /** 牆和貨櫃以外的部分（畫地面用）。 */
  areaDist(x, z) { let d = 1e9; for (const a of this.areas) { const v = a.cap ? capDist(a, x, z) : boxDist(a, x, z); if (v < d) d = v; } return d; }

  /** 把一個圓推回能走的範圍。 */
  resolve(x, z, r) {
    let hit = false; if (this.nav && this.nav.rough(x, z) < -r) return { x, z, hit };
    for (let k = 0; k < 4; k++) {
      const d = this.dist(x, z) + r; if (d <= 1e-4) break;
      const h = 0.04; let gx = this.dist(x + h, z) - this.dist(x - h, z), gz = this.dist(x, z + h) - this.dist(x, z - h); const l = Math.hypot(gx, gz);
      if (l < 1e-6) { gx = -x; gz = 0; } else { gx /= l; gz /= l; }
      x -= gx * d; z -= gz * d; hit = true;
    }
    return { x, z, hit };
  }

  /** 兩點之間有沒有牆或貨櫃擋著。 */
  clear(ax, az, bx, bz, r = 0.05) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), nav = this.nav; if (l < 0.2) return true;
    for (let t = 0.15; t < l - 0.1;) { const x = ax + (dx / l) * t, z = az + (dz / l) * t; let d = nav.rough(x, z); if (d > -0.5 - r) { d = this.dist(x, z); if (d > -r) return false; } t += Math.max(0.22, -d * 0.9); }
    return true;
  }
}

// ───────────────────────── 找路 ─────────────────────────
const CELL = 0.5, FAR = 65535;
/** 格網距離場。一次算出全圖每一格到目標要走多遠，怪物找路和介面上的秒數都從這裡讀。 */
export class Nav {
  constructor(map) {
    this.map = map; const B = BOUNDS; this.w = Math.round((B.x1 - B.x0) / CELL); this.h = Math.round((B.z1 - B.z0) / CELL); this.free = new Uint8Array(this.w * this.h); this.cell = new Float32Array(this.w * this.h); this.stamp = 0; this.build(); }
  /** 重算哪裡能走。活貨櫃站起來之後，牠原本佔的地方就空了。 */
  build() {
    const map = this.map, B = BOUNDS; this.stamp++; this.deep = undefined;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const d = map.dist(B.x0 + (i + 0.5) * CELL, B.z0 + (j + 0.5) * CELL); this.cell[j * this.w + i] = d; this.free[j * this.w + i] = d < -0.42 ? 1 : 0; }
    for (const c of map.crates) this.block(c.x, c.z, c.r + 0.3); this.block(map.jeep.x, map.jeep.z, map.jeep.r + 0.25);
    this.home = this.field(map.jeep.x, map.jeep.z - 2.6);
    // 箱子和牆之間會剩下走不出去的小格子，不能算路：玩家一站進去，全圖的怪都會找不到人。
    for (let k = 0; k < this.free.length; k++) if (this.home[k] === FAR) this.free[k] = 0;
  }
  block(x, z, r) { for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) if (Math.hypot(BOUNDS.x0 + (i + 0.5) * CELL - x, BOUNDS.z0 + (j + 0.5) * CELL - z) < r) this.free[j * this.w + i] = 0; }
  /** 離牆多遠的保守估計（一定不比實際值小）。夠遠的時候就不必算精確值，省下大半的時間。 */
  rough(x, z) { return x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1 ? 9 : this.cell[this.index(x, z)] + 0.36; }
  index(x, z) { const i = Math.min(this.w - 1, Math.max(0, Math.floor((x - BOUNDS.x0) / CELL))), j = Math.min(this.h - 1, Math.max(0, Math.floor((z - BOUNDS.z0) / CELL))); return j * this.w + i; }
  center(k) { return [BOUNDS.x0 + ((k % this.w) + 0.5) * CELL, BOUNDS.z0 + (Math.floor(k / this.w) + 0.5) * CELL]; }
  /** 最近的可走格。貼著薄牆時只認同一側的，不然路會算到牆的另一邊去。 */
  snap(x, z) {
    const k = this.index(x, z); if (this.free[k]) return k; const ci = k % this.w, cj = Math.floor(k / this.w); let any = -1, ad = 1e9;
    for (let R = 1; R < 9; R++) {
      let best = -1, bd = 1e9;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== R) continue; const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= this.w || b >= this.h || !this.free[b * this.w + a]) continue;
        const [px, pz] = this.center(b * this.w + a), d = Math.hypot(px - x, pz - z); if (d < ad) { ad = d; any = b * this.w + a; } if (d < bd && this.map.clear(x, z, px, pz, 0.02)) { bd = d; best = b * this.w + a; }
      }
      if (best >= 0) return best;
    }
    return any < 0 ? k : any;
  }
  /** 從 (x,z) 往外擴散的距離場；直走 5、斜走 7，用環狀桶排序。 */
  field(x, z, out = new Uint16Array(this.w * this.h)) {
    out.fill(FAR); const W = this.w, H = this.h, free = this.free, B = (this.buckets ??= Array.from({ length: 8 }, () => [])); for (const b of B) b.length = 0;
    const s = this.snap(x, z); out[s] = 0; B[0].push(s); let left = 1;
    for (let d = 0; left > 0; d++) {
      const b = B[d & 7];
      for (let q = 0; q < b.length; q++) {
        const k = b[q]; left--; if (out[k] !== d) continue; const i = k % W, j = (k - i) / W;
        const go = (n, c) => { if (free[n] && out[n] > d + c) { out[n] = d + c; B[(d + c) & 7].push(n); left++; } };
        const l = i > 0, r = i < W - 1, u = j > 0, v = j < H - 1; if (l) go(k - 1, 5); if (r) go(k + 1, 5); if (u) go(k - W, 5); if (v) go(k + W, 5);
        if (l && u && free[k - 1] && free[k - W]) go(k - W - 1, 7); if (r && u && free[k + 1] && free[k - W]) go(k - W + 1, 7); if (l && v && free[k - 1] && free[k + W]) go(k + W - 1, 7); if (r && v && free[k + 1] && free[k + W]) go(k + W + 1, 7);
      }
      b.length = 0;
    }
    return out;
  }
  /** 這一點到目標要走幾單位；走不到回傳 Infinity。 */
  at(f, x, z) { const v = f[this.snap(x, z)]; return v === FAR ? Infinity : (v / 5) * CELL; }
  /** 沿距離場往目標走，回傳一串中心點（含起點）。 */
  path(f, x, z, max = 999) {
    const W = this.w, out = []; let k = this.snap(x, z);
    for (let n = 0; n < max; n++) { out.push(this.center(k)); let best = k, bv = f[k]; if (bv === 0 || bv === FAR) break; for (const o of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) { const v = f[k + o]; if (v < bv) { bv = v; best = k + o; } } if (best === k) break; k = best; }
    return out;
  }
  /** 下一步該往哪走：沿路徑往前看，直到被擋住為止，走起來才不會一格一格的。 */
  steer(f, x, z) { const p = this.path(f, x, z, 9); let to = p[1] ?? p[0]; for (let i = 2; i < p.length; i += 2) { if (!this.map.clear(x, z, p[i][0], p[i][1], 0.35)) break; to = p[i]; } return Math.atan2(to[0] - x, to[1] - z); }
}
