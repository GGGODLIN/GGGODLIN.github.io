// 怪物數值。基礎屬性與抗性取自 hv-data 的怪物類別表，名稱與外觀是這款遊戲自己的。
import { logBase } from './stats.js';
import { MONSTER_ACC } from './tuning.js';

const res = (fire, cold, elec, wind, holy, dark, crush, slash, pierce) =>
  ({ fire, cold, elec, wind, holy, dark, crush, slash, pierce, void: 0 });

/** 類別：STR DEX AGI END INT WIS 與抗性（百分點 / 100）。tables/world-monster-lab.json classes、resistances。 */
export const CLASSES = {
  Arthropod: { base: [80, 50, 70, 100, 40, 40], res: res(.25, -.25, .25, .25, 0, 0, -.25, .25, 0) },
  Avion: { base: [50, 80, 140, 40, 60, 50], res: res(-.25, 0, .25, -.5, 0, 0, 0, 0, .25) },
  Beast: { base: [80, 90, 90, 70, 30, 20], res: res(-.25, .25, 0, .25, 0, 0, .25, 0, 0) },
  Elemental: { base: [30, 60, 60, 40, 80, 120], res: res(.25, .25, .25, .25, .25, .25, -.25, 0, -.25) },
  Giant: { base: [100, 80, 30, 120, 20, 10], res: res(.25, .25, -.25, -.25, 0, 0, .25, 0, -.25) },
  Mechanoid: { base: [100, 70, 40, 70, 40, 30], res: res(.25, .25, -.5, .25, .25, 0, 0, .25, .25) },
};

/** 怪物屬性縮放（combat-170）。 */
export const scaledAttr = (base, L) => Math.trunc(0.01 * base * L + L ** 1.076675 * 0.3325);

/**
 * @param {{cls:string, hpMod?:number, defense?:number, warding?:number, brutality?:number, evade?:number, parry?:number, resist?:number}} spec
 * @param {number} L 怪物等級
 * @param {{hp:number, dmg:number}} rank 難度倍率
 */
export function deriveMonster(spec, L, rank = { hp: 1, dmg: 1 }) {
  const c = CLASSES[spec.cls];
  const [STR, DEX, AGI, END, INT, WIS] = c.base.map((b) => scaledAttr(b, L));
  const levelMod = Math.max(1, (L - 100) * 0.01);
  // combat-043、world-046、world-040
  const maxHp = Math.round((100 + 10 * L + 5 * END) * levelMod * rank.hp * (spec.hpMod ?? 1));
  const physAttr = Math.min(0.8, 1 - 1000 / (1000 + END + AGI / 2));
  const magAttr = Math.min(0.8, 1 - 1000 / (1000 + END + WIS / 2));
  return {
    level: L, maxHp, attrs: { STR, DEX, AGI, END, INT, WIS },
    physBase: (logBase(3330 + 2 * STR + DEX) - 27039.81) * (1 + (spec.brutality ?? 0) * 0.025) * rank.dmg,
    // 怪物魔法基礎傷害沒有公開，沿用物理式的形狀
    magBase: (logBase(3330 + 2 * INT + WIS) - 27039.81) * (1 + (spec.brutality ?? 0) * 0.025) * rank.dmg,
    acc: MONSTER_ACC.base + MONSTER_ACC.perLevel * L,
    evade: 0.4 * AGI + (spec.evade ?? 0),
    parry: 0.4 * DEX + (spec.parry ?? 0),
    resist: 0.4 * WIS + (spec.resist ?? 0),
    phys: 1 - (1 - physAttr) * (1 - (spec.defense ?? 0) * 0.01),
    mag: 1 - (1 - magAttr) * (1 - (spec.warding ?? 0) * 0.01),
    specific: { ...c.res },
  };
}

/** 單隻怪物的基礎經驗（character-037）。 */
export const monsterExp = (L, powerLevel = 0) => (3 + Math.min(300, Math.max(1, L)) ** 1.193 / 6) * (1 + powerLevel / 500);
