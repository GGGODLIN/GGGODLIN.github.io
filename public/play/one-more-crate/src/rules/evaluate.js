// 「這件該不該換」：把整套裝備算成攻擊、防禦兩個期望值，再比較換上前後。
import { evadeChance, interceptChance, RESIST_DAMAGE } from './combat.js';
import { deriveStats } from './stats.js';
import { itemCat, itemSlot } from './equipment.js';
import { MONSTER_ACC } from './tuning.js';

/** 用來比較的標準對手：同等級、無特殊抗性。固定住，評價才不會走深一點就翻盤。 */
export const reference = (level) => ({ acc: MONSTER_ACC.base + MONSTER_ACC.perLevel * level, evade: 0.35 * level, parry: 0, phys: 0.05 });

/** 每秒期望傷害（普攻）。 */
export function attackPower(s, ref = reference(s.level)) {
  const h = 1 - evadeChance(s.acc, ref.evade);
  let tiers = 0;
  for (let i = 0, p = s.crit1; i < 9; i++, p *= s.crit2) tiers += p;
  const crit = 1 + tiers * 0.5 * (1 + s.critDmg);
  const swing = s.adb * (h * h * crit + 2 * h * (1 - h) * 0.5) * (1 - ref.phys) * (1 + (s.strike?.ratio ?? 0));
  // 平均會掃到半個額外目標：單手 50%，雙手第一個連鎖目標 75%
  const splash = 1 + 0.5 * (s.style === 'twoHand' ? 0.75 : 0.5);
  return (swing * splash) / s.swing;
}

/** 等效生命：生命除以平均每點傷害實際吃到的比例。 */
export function defensePower(s, ref = reference(s.level)) {
  const e = 1 - evadeChance(ref.acc, s.evade);
  const b = 1 - interceptChance(ref.acc, s.block);
  const p = 1 - interceptChance(ref.acc, s.parry);
  const r = interceptChance(ref.acc, s.resist);
  const resist = [(1 - r) ** 3, 3 * r * (1 - r) ** 2, 3 * r * r * (1 - r), r ** 3]
    .reduce((a, q, i) => a + q * RESIST_DAMAGE[i], 0);
  const sp = s.specific;
  const phys = e * b * p * (1 - s.phys) * (1 - (sp.slash + sp.pierce + sp.crush) / 3);
  // 船上會遇到的魔法傷害只有風沙與灼熱
  const mag = e * b * resist * (1 - s.mag) * (1 - (sp.wind + sp.fire) / 2);
  return s.maxHp / (0.8 * phys + 0.2 * mag);
}

const quick = (c) => { const s = deriveStats(c); return { atk: attackPower(s), def: defensePower(s), s }; };
export const power = quick;

/** 背包裡防禦最好的盾；從雙手換回單手時一起算進去。 */
export function bestShield(c, bag) {
  let best = null, top = -1;
  for (const it of bag) {
    if (itemSlot(it) !== 'off') continue;
    const d = quick({ ...c, equip: { ...c.equip, off: it } }).def;
    if (d > top) { top = d; best = it; }
  }
  return best;
}

/** 換上之後的整套裝備。雙手武器會讓副手空出來；換回單手會自動帶上最好的盾。 */
export function equipResult(c, item, bag = []) {
  const slot = itemSlot(item);
  const equip = { ...c.equip, [slot]: item };
  if (slot === 'main') {
    if (itemCat(item) === 'twoHand') equip.off = null;
    else if (!equip.off) equip.off = bestShield({ ...c, equip }, bag.filter((x) => x.id !== item.id));
  }
  return equip;
}

/**
 * @returns {{atk:number, def:number, verdict:'better'|'trade'|'worse'|'same'|'blocked', score:number, before:any, after:any}}
 * atk、def 是相對變化（0.12 = +12%）
 */
export function compareItem(c, item, bag = []) {
  const slot = itemSlot(item);
  const before = quick(c);
  if (slot === 'off' && c.equip.main && itemCat(c.equip.main) === 'twoHand') {
    return { atk: 0, def: 0, verdict: 'blocked', score: 0, before, after: before };
  }
  const after = quick({ ...c, equip: equipResult(c, item, bag) });
  const atk = after.atk / before.atk - 1;
  const def = after.def / before.def - 1;
  const score = Math.log(1 + atk) + 0.75 * Math.log(1 + def);
  let verdict = 'worse';
  if (Math.abs(atk) < 0.004 && Math.abs(def) < 0.004) verdict = 'same';
  // 一增一減時，只有真的差不多才說「各有長短」；差得多就直接給建議
  else if (Math.min(atk, def) < -0.05 && Math.max(atk, def) > 0.05 && Math.abs(score) < 0.08) verdict = 'trade';
  else if (score > 0.004) verdict = 'better';
  return { atk, def, verdict, score, before, after };
}
