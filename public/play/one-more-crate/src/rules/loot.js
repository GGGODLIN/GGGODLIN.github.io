// 掉寶。流程沿用原版：掉不掉 → 是不是裝備 → 品質 → 類別 → 稀有材質 → 詞綴。
// 機率多半沒有公開，數字在 tuning.js。
import { TEMPLATES } from './content.js';
import { makeItem } from './equipment.js';
import { DROP, QUALITY_WEIGHTS } from './tuning.js';

const BY = (f) => Object.keys(TEMPLATES).filter((k) => f(TEMPLATES[k]));
const POOL = {
  oneHand: BY((t) => t.cat === 'oneHand'),
  twoHand: BY((t) => t.cat === 'twoHand'),
  shield: ['Buckler', 'Kite Shield'],
};
const armorPool = (cat, rare) => BY((t) => t.cat === cat && !!t.rare === rare);

/** 品質倍率（難度）乘在精良以上的權重。 */
export function rollQuality(rng, tier, { min = 0, bonus = 1 } = {}) {
  const w = QUALITY_WEIGHTS[tier].map((v, i) => [i, i < min ? 0 : v * (i >= 3 ? bonus : 1)]);
  return w.some(([, x]) => x > 0) ? rng.weighted(w) : min;
}

/**
 * @param {{rng:any, tier:number, level:number, min?:number, bonus?:number, q?:number, cat?:string, recent?:string[]}} o
 * recent：最近掉過的欄位，避免連續給同一格
 */
export function rollEquipment({ rng, tier, level, min = 0, bonus = 1, q, cat, recent = [] }) {
  const quality = q ?? rollQuality(rng, tier, { min, bonus });
  for (let attempt = 0; ; attempt++) {
    const c = cat ?? rng.weighted(Object.entries(DROP.category));
    let tpl;
    if (POOL[c]) {
      tpl = c === 'shield' && rng.chance(DROP.forceShield[quality]) ? 'Force' : rng.pick(POOL[c]);
    } else {
      tpl = rng.pick(armorPool(c, rng.chance(DROP.rareTier[quality])));
    }
    if (attempt < 4 && recent.includes(TEMPLATES[tpl].slot)) continue;
    return makeItem({ rng, level, q: quality, tpl });
  }
}
