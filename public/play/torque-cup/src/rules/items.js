// 零件生成（依 hv 的品質 → 逐項擲值 → 詞綴流程）與數值換算
import { RANGES } from './ranges.js';
import { PARTS, PREFIX, SUFFIX, AFFIX_TABLE, CORE_ATTR, CORE_ROLL, QUALITY } from './data.js';
import { T } from './tuning.js';
import * as H from './hv.js';

const LEGENDARY_MAX = (r) => [r[1], r[1]]; // 夢幻＝每項擲值都頂到限量的最高值

function rangeOf(table, stat, q) {
  const r = table?.[stat];
  if (!r) return null;
  return q === 'q5' ? LEGENDARY_MAX(r.q4) : r[q];
}

// 平均擲值落在區間的哪裡（0–1）。沒有獨立擲值的屬性（負荷、干擾、觸發率）用這個算
const pos = (r, v) => (r[1] === r[0] ? 1 : Math.abs((v - r[0]) / (r[1] - r[0])));

let uid = 0;
export function makePart(rng, base, quality, opts = {}) {
  const def = PARTS[base];
  const part = { id: opts.id ?? `p${Date.now().toString(36)}${(uid++).toString(36)}`, base, quality, prefix: null, suffix: null, roll: {} };
  // equipment-034：q1 起必有後綴；q4 必有前綴；其他品質有機率帶前綴（機率 hv 未公開，本作自訂）
  const table = AFFIX_TABLE[base];
  if (def.slot !== 'core') {
    const pChance = quality === 'q1' ? 0.35 : quality === 'q2' ? 0.55 : quality === 'q3' ? 0.75 : 1;
    if (opts.prefix !== undefined) part.prefix = opts.prefix;
    else if (table.prefix && rng.chance(pChance)) part.prefix = rng.weighted(table.prefix);
  }
  if (opts.suffix !== undefined) part.suffix = opts.suffix;
  else if (table.suffixWeighted) part.suffix = rng.weighted(table.suffixWeighted);
  else part.suffix = rng.pick(table.suffix);

  if (def.slot === 'core') {
    const [a, b] = CORE_ROLL[quality];
    for (const k of CORE_ATTR[base].main) part.roll[k] = Math.round(rng.range(a, b) * 10) / 10;
    if (part.suffix) part.roll.suffix = Math.round(rng.range(a, b) * 10) / 10;
    return part;
  }
  const src = def.slot === 'arm' ? RANGES.weapons[base] : def.slot === 'off' ? RANGES.shield : RANGES.bodies[base];
  const stats = Object.keys(src).filter((k) => !['str', 'dex', 'agi', 'end', 'burden', 'burdenLight', 'intf'].includes(k));
  const rolls = [];
  for (const k of stats) {
    const r = rangeOf(src, k, quality);
    const x = rng.next();
    part.roll[k] = Math.round((r[0] + (r[1] - r[0]) * x) * 100) / 100;
    rolls.push(x);
  }
  // 主屬性加成（equipment-m002、m003）：q1、q2 最多兩項；q4 起全部適用的都有，擋板四取三。q3 原版沒寫，取三項
  const pabs = ['str', 'dex', 'agi', 'end'].filter((k) => src[k]);
  const n = quality === 'q1' || quality === 'q2' ? 2 : quality === 'q3' || def.slot === 'off' ? Math.min(3, pabs.length) : pabs.length;
  for (const k of rng.shuffle(pabs).slice(0, n)) {
    const r = rangeOf(src, k, quality);
    part.roll[k] = Math.round(rng.range(r[0], r[1]) * 100) / 100;
  }
  // 負荷與干擾依平均擲值線性下降（equipment-025）
  const mean = rolls.reduce((a, b) => a + b, 0) / Math.max(1, rolls.length);
  for (const k of ['burden', 'burdenLight', 'intf']) {
    const r = rangeOf(src, k, quality);
    if (r) part.roll[k] = Math.round((Math.max(r[0], r[1]) - Math.abs(r[1] - r[0]) * mean) * 100) / 100;
  }
  return part;
}

// 把一件零件換算成戰鬥數值（已套等級）
export function partStats(part, L = T.level) {
  const def = PARTS[part.base], r = part.roll, q = part.quality;
  const s = { str: 0, dex: 0, agi: 0, end: 0, int: 0, wis: 0, burden: 0, intf: 0, aspd: 0, acc: 0, critDmg: 0,
    evade: 0, parry: 0, block: 0, resist: 0, pmit: 0, mmit: 0, macc: 0, mcon: 0, res: {}, elemDmg: {} };
  const attr = (k) => { if (r[k]) s[k] += H.scaleAttr(r[k], L); };
  ['str', 'dex', 'agi', 'end'].forEach(attr);
  const px = part.prefix, sx = part.suffix;

  if (def.slot === 'core') {
    const c = CORE_ATTR[part.base];
    for (const k of ['str', 'dex', 'agi', 'end', 'int', 'wis']) s[k] = c[k];
    for (const k of c.main) s[k] += H.scaleAttr(r[k] ?? 0, L);
    if (sx) s[SUFFIX[sx].attr] += H.scaleAttr(r.suffix ?? 0, L);
    s.mdb = c.mdb ? H.scaleMagicDmg(c.mdb * 0.3 * (1 + 0.08 * (QUALITY[q].stars - 1)), L) : 0;
    s.mp = c.mp ?? 0;
    return s;
  }

  s.burden = r.burden ?? 0;
  s.intf = r.intf ?? 0;
  if (def.slot === 'arm') {
    s.type = px === 'mirror' ? 'void' : def.type;
    s.dmg = H.scaleWeapon(sx === 'heavyhit' ? r.dmgPlus : r.dmg, L);
    const accPlus = r.accPlus ?? r.acc * 2.42, critPlus = r.critPlus ?? r.crit * 2; // 圓鋸沒有準星的實測值，借用重錘的倍率
    s.acc = H.scaleAccuracy(sx === 'sight' ? accPlus : r.acc, L);
    s.critDmg = (sx === 'sight' ? critPlus : r.crit) * T.critDmgScale / 100;
    s.parry = H.scaleAvoid(sx === 'parry' ? (r.parryPlus ?? 0) : (r.parry ?? 0), L);
    if (sx === 'swift') s.aspd = lerpRange(RANGES.borrow.aspd, q, avgPos(part)) / 100;
    if (sx === 'recycle') s.siphon = 0.1;
    if (sx === 'conduct') { s.macc = H.scaleAccuracy(r.macc, L); s.mcon = r.mcon / 100; s.intf = 0; }
    if (px === 'mirror') { s.burden = 0; s.intf = 0; s.strike = { elem: 'void', frac: T.strikeFraction }; } // equipment-028：主傷害與附打都變成無屬性
    else if (px) { s.strike = { elem: PREFIX[px].elem, frac: T.strikeFraction }; s.elemDmg[PREFIX[px].elem] = H.scaleElemDmg(r.edb, L); }
    s.proc = def.proc; s.procChance = T.procByQuality[q]; s.stunTicks = def.stunTicks;
    return s;
  }
  // 擋板與裝甲
  s.pmit = (sx === 'guard' ? (r.pmitPlus ?? r.pmit) : r.pmit) / 100;
  s.mmit = (sx === 'ward' ? (r.mmitPlus ?? r.mmit) : r.mmit) / 100;
  s.pmit = Math.min(0.9, H.scaleMit(s.pmit, L)); s.mmit = Math.min(0.9, H.scaleMit(s.mmit, L));
  for (const t of ['slash', 'pierce', 'crush']) {
    const plus = (sx === 'no' + t[0].toUpperCase() + t.slice(1)) || px === 'thick';
    const v = plus ? (r[t + 'Plus'] ?? r[t]) : r[t];
    if (v) s.res[t] = v / 100;
  }
  if (px && PREFIX[px].elem) s.res[PREFIX[px].elem] = (r.elem / 100) * T.elemPrefixScale;
  if (px === 'alloy') s.burden = r.burdenLight ?? s.burden * 0.75;
  if (px === 'brisk') s.aspd = (r.aspd ?? 0) / 100;
  if (px === 'savage') s.critDmg += (r.critDmg ?? 0) * T.critDmgScale / 100;
  if (px === 'plated') s.block += H.scaleAvoid(r.block ?? 0, L);
  if (def.slot === 'off') {
    s.block += H.scaleAvoid(sx === 'wall' ? r.block * 1.2 : r.block, L);
    if (sx === 'brace') s.end += H.scaleAttr(r.end ?? 5, L);
  }
  s.evade = H.scaleAvoid(sx === 'fleet' || sx === 'dance' ? (r.evadePlus ?? 0) : (r.evade ?? 0), L);
  if (sx === 'dance') s.critDmg += (r.critDance ?? 0) * T.critDmgScale / 100;
  s.resist = H.scaleAvoid(sx === 'negate' ? (r.resistPlus ?? 0) : (r.resist ?? 0), L);
  if (r.acc) s.acc += H.scaleAccuracy(r.acc, L);
  if (r.dmg) s.dmg = H.scaleWeapon(r.dmg, L);
  if (sx === 'arcane') { s.int += H.scaleAttr(5, L); s.wis += H.scaleAttr(5, L); s.macc += 28; s.intf *= 0.25; }
  return s;
}

function lerpRange(tbl, q, x) {
  const r = q === 'q5' ? [tbl.q4[1], tbl.q4[1]] : tbl[q];
  return r[0] + (r[1] - r[0]) * x;
}
// 用這把武器傷害的擲值位置，代表整體手感
function avgPos(part) {
  const src = RANGES.weapons[part.base];
  const r = rangeOf(src, 'dmg', part.quality);
  return pos(r, part.roll.dmg);
}

export function partName(part) {
  const b = PARTS[part.base].name;
  const pre = part.prefix ? PREFIX[part.prefix].name : '';
  const suf = part.suffix ? `・${SUFFIX[part.suffix].name}` : '';
  return `${pre}${b}${suf}`;
}
