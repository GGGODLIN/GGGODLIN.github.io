// 裝備生成與屬性換算。
// 品質先決定骰值區間（0.91，0–200），每個屬性各自擲骰，再線性對應到舊表的 roll_min～roll_max。
// 裝備實際基礎數值只有改版前的表，見 data/ranges.js。
import { RANGES } from './data/ranges.js';
import {
  QUALITIES, TEMPLATES, PREFIXES, SUFFIXES, SUFFIX_POOL, SUFFIX_PAB, ATTRS,
} from './content.js';
import { DROP, FORGE, PROC, RATING, STRIKE, TWO_HAND_GUARD } from './tuning.js';

/** 等級縮放：value × (1 + level / factor)。hv-data/tables/equipment-level-scaling.json。 */
export const LEVEL_FACTOR = {
  adb: 16.60027, acc: 5000, crit: 2000, critDmg: 2000,
  block: 2000, evade: 2000, parry: 2000, resist: 2000,
  pmi: 2000, mmi: 2000, pab: 35.4108,
};
const scale = (stat, level) => (LEVEL_FACTOR[stat] ? 1 + level / LEVEL_FACTOR[stat] : 1);

const SPECIFIC_SUFFIX = { crush: 'dampening', slash: 'stoneskin', pierce: 'deflection' };

/** 依詞綴挑出這個屬性該用哪一列；沒有就回傳 null。 */
function rowFor(tpl, stat, pre, suf) {
  const r = RANGES[tpl][stat] ?? TWO_HAND_GUARD[tpl]?.[stat];
  if (!r) return null;
  switch (stat) {
    case 'crush': case 'slash': case 'pierce': {
      const s = suf === SPECIFIC_SUFFIX[stat];
      const p = pre === 'reinforced';
      return (s && p && r.both) || (s && r.suffix) || (p && r.prefix) || r.base || null;
    }
    case 'adb': return (suf === 'slaughter' && r.slaughter) || r.base || null;
    case 'acc': return (suf === 'balance' && r.balance) || r.base || null;
    case 'crit': return (suf === 'balance' && r.balance) || (suf === 'shadowdancer' && r.shadowdancer) || r.base || null;
    case 'critDmg': return (pre === 'savage' && r.savage) || r.base || null;
    case 'aspd': return (suf === 'swiftness' && r.swiftness) || (pre === 'agile' && r.agile) || null;
    case 'pmi': return (suf === 'protection' && r.protection) || r.base || null;
    case 'mmi': return (suf === 'warding' && r.warding) || r.base || null;
    case 'block': return (suf === 'barrier' && r.barrier) || (pre === 'shielding' && r.shielding) || r.base || null;
    case 'parry': return (suf === 'nimble' && r.nimble) || r.base || null;
    case 'resist': return (suf === 'negation' && r.negation) || r.base || null;
    case 'evade': return ((suf === 'fleet' || suf === 'shadowdancer') && r.fleet) || r.base || null;
    case 'burden': return (pre === 'mithril' && r.mithril) || r.base || null;
    default: return null;
  }
}

const ROLLED = ['adb', 'acc', 'crit', 'critDmg', 'aspd', 'pmi', 'mmi', 'block', 'parry', 'evade', 'resist', 'slash', 'pierce', 'crush'];
const rowValue = (row, roll) => (row[0] + (row[1] - row[0]) * (roll / 200)) * row[2];

export function isWeapon(tpl) { return TEMPLATES[tpl].slot === 'main'; }

function pickPrefix(rng, tpl) {
  const t = TEMPLATES[tpl];
  if (t.slot === 'main') return rng.weighted(PREFIXES.weapon.map((p) => [p.key, p.w]));
  const pool = PREFIXES.armor.filter((p) => {
    if (p.elem) return !!RANGES[tpl].elem?.[p.elem];
    return t.cat === 'shield' ? p.shield?.includes(tpl) : p.only?.includes(t.mat);
  });
  return pool.length ? rng.weighted(pool.map((p) => [p.key, p.w])) : null;
}

function pickSuffix(rng, tpl) {
  const pool = SUFFIX_POOL[tpl] ?? SUFFIX_POOL[TEMPLATES[tpl].mat];
  return Array.isArray(pool[0]) ? rng.weighted(pool) : rng.pick(pool);
}

/** 屬性加成的條數：精良、稀有最多 2 條，傳說以上全有；盾最多 3 條。 */
function pickPabs(rng, tpl, q, suf) {
  const all = Object.keys(RANGES[tpl].pab ?? {}).filter((a) => ATTRS.includes(a));
  const max = TEMPLATES[tpl].cat === 'shield' ? 3 : all.length;
  const count = Math.min(max, [0, 0, rng.int(0, 1), rng.int(1, 2), 2, rng.int(2, 3), max, max][q]);
  const forced = SUFFIX_PAB[suf] && all.includes(SUFFIX_PAB[suf]) ? [SUFFIX_PAB[suf]] : [];
  const rest = all.filter((a) => !forced.includes(a));
  const out = [...forced];
  while (out.length < Math.max(count, forced.length) && rest.length) {
    out.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  }
  return out;
}

let serial = 0;
/**
 * 生成一件裝備。沒指定的部分照規則擲骰。
 * @param {{rng: any, level: number, q: number, tpl: string, pre?: string|null, suf?: string|null}} o
 */
export function makeItem({ rng, level, q, tpl, pre, suf }) {
  const [lo, hi] = QUALITIES[q].rolls;
  if (suf === undefined) suf = rng.chance(DROP.suffix[q]) ? pickSuffix(rng, tpl) : null;
  if (pre === undefined) pre = rng.chance(DROP.prefix[q]) ? pickPrefix(rng, tpl) : null;
  const rolls = {};
  for (const stat of ROLLED) if (rowFor(tpl, stat, pre, suf)) rolls[stat] = rng.int(lo, hi);
  const pabs = {};
  for (const a of pickPabs(rng, tpl, q, suf)) pabs[a] = SUFFIX_PAB[suf] === a ? hi : rng.int(lo, hi);
  const armorElem = !isWeapon(tpl) && PREFIXES.armor.find((p) => p.key === pre)?.elem;
  if (armorElem) rolls.elem = rng.int(lo, hi);
  return {
    id: `${Date.now().toString(36)}${(serial++).toString(36)}${Math.floor(rng() * 1296).toString(36)}`,
    tpl, q, lvl: Math.max(1, Math.round(level)), pre: pre ?? null, suf: suf ?? null, rolls, pabs, forge: 0,
  };
}

export function averageRoll(item) {
  const v = [...Object.values(item.rolls), ...Object.values(item.pabs)];
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

/** 一件裝備換算後的所有數值。百分比以小數表示，評分維持原單位。 */
export function itemStats(item) {
  const { tpl, pre, suf, lvl } = item;
  const forge = item.forge ?? 0;
  const s = { attrs: {}, elem: {}, lines: [] };
  const push = (key, value, roll) => {
    const same = s.lines.find((l) => l.key === key);
    if (same) { same.value += value; same.roll = Math.round((same.roll + roll) / 2); } else s.lines.push({ key, value, roll });
  };
  for (const [stat, roll] of Object.entries(item.rolls)) {
    if (stat === 'elem') continue;
    const row = rowFor(tpl, stat, pre, suf);
    if (!row) continue;
    const up = stat === 'adb' ? 1 + 0.02 * forge : 1 + 0.01 * forge;
    let v = rowValue(row, roll) * scale(stat, lvl) * up;
    if (stat === 'crit' || stat === 'critDmg') {
      v *= RATING.critDmg / 100;
      s.critDmg = (s.critDmg ?? 0) + v;
      push('critDmg', v, roll);
      continue;
    }
    if (['pmi', 'mmi', 'slash', 'pierce', 'crush', 'aspd'].includes(stat)) v /= 100;
    if (RATING[stat]) v *= RATING[stat];
    s[stat] = v;
    push(stat, v, roll);
  }
  for (const [a, roll] of Object.entries(item.pabs)) {
    const v = rowValue(RANGES[tpl].pab[a], roll) * scale('pab', lvl) * (1 + 0.01 * forge);
    s.attrs[a] = v;
    push(a, v, roll);
  }
  const avg = averageRoll(item);
  const burden = rowFor(tpl, 'burden', pre, suf);
  s.burden = burden ? rowValue(burden, Math.min(200, avg)) : 0;
  if (item.rolls.elem !== undefined) {
    const p = PREFIXES.armor.find((x) => x.key === pre);
    s.elem[p.elem] = (rowValue(RANGES[tpl].elem[p.elem], item.rolls.elem) * (1 + 0.01 * forge)) / 100;
    push(p.elem, s.elem[p.elem], item.rolls.elem);
  }
  if (isWeapon(tpl)) {
    const t = TEMPLATES[tpl];
    s.style = t.cat;
    s.proc = { kind: t.proc, chance: Math.min(PROC.cap, PROC.base + (PROC.perRoll * avg) / 200), stunTicks: t.stunTicks };
    s.type = pre === 'void' ? 'void' : t.type;
    if (pre) {
      s.strike = { type: PREFIXES.weapon.find((p) => p.key === pre).type, ratio: STRIKE.base + (STRIKE.perRoll * avg) / 200 };
    }
    if (suf === 'vampire') s.leech = 0.1 * s.adb; // 0.91：每次命中吸取武器基礎傷害的 10%
  }
  return s;
}

export function itemName(item) {
  const t = TEMPLATES[item.tpl];
  const list = t.slot === 'main' ? PREFIXES.weapon : PREFIXES.armor;
  const pre = item.pre ? list.find((p) => p.key === item.pre)?.name ?? '' : '';
  const suf = item.suf ? `・${SUFFIXES[item.suf].name}` : '';
  return `${pre}${t.name}${suf}`;
}

export const itemSlot = (item) => TEMPLATES[item.tpl].slot;
export const itemCat = (item) => TEMPLATES[item.tpl].cat;
export const forgeCap = (item) => FORGE.cap[item.q];
export const forgeCost = (item) => FORGE.cost(item.forge ?? 0, item.q);
/** 手上的零件最多能把它強化到幾級。 */
export function forgeReach(item, parts) {
  let lv = item.forge ?? 0;
  while (lv < forgeCap(item)) { const c = FORGE.cost(lv, item.q); if (c > parts) break; parts -= c; lv++; }
  return lv;
}
/** 拆解返還：基本量，加上已投入強化材料的 90%（原版規則）。 */
export function salvageValue(item) {
  let spent = 0;
  for (let l = 0; l < (item.forge ?? 0); l++) spent += FORGE.cost(l, item.q);
  return FORGE.salvage[item.q] + Math.floor(spent * 0.9);
}
