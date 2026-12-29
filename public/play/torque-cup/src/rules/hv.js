// hv-data 的公式。每一條都註明出處編號，數字不改。
// 本作自己定的數字不在這裡，放在 tuning.js。

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// combat-044：物理基礎傷害的屬性項
export const physFromAttr = (str, dex) => Math.log(3330 + 2 * str + dex) / Math.log(1.0003) - 27029.81;
// combat-045：魔法基礎傷害的屬性項
export const magicFromAttr = (int, wis) => Math.log(3330 + 2 * int + wis) / Math.log(1.0003) - 27039.81;
// combat-053：怪物普攻基礎傷害
export const monsterPhys = (str, dex, brutality = 0) =>
  (Math.log(3330 + 2 * str + dex) / Math.log(1.0003) - 27039.81) * (1 + 0.025 * brutality);

// combat-026：命中對閃避，單次擲骰的閃避率（%）
export function evadeChance(acc, eva) {
  if (eva <= 0) return 0;
  if (acc >= eva) return Math.max(1, 20 - 10 * (acc - eva) / (eva + 100));
  return Math.min(80, 20 + 30 * (eva - acc) / (acc + 100));
}

// combat-027 與 external-003：格擋、招架、抵抗的單次擲骰（%）
// wiki 式的「+100」對不上開發者公布的三個錨點（相等 25%、命中三倍 1%、攔截三倍 75%），去掉後三點全中。
export function interceptChance(acc, rating) {
  if (rating <= 0) return 0;
  if (acc >= rating) return Math.max(1, 25 - 12 * (acc - rating) / rating);
  return Math.min(75, 25 * rating / Math.max(1, acc));
}

// combat-022：閃避、格擋、招架各擲兩次，成功 0/1/2 次的傷害倍率
export const AVOID_MULT = [1, 0.5, 0];
// combat-024：抵抗擲三次，成功 0–3 次的減傷與狀態時間倍率
export const RESIST_MULT = [1, 0.5, 0.25, 0.1];
export const RESIST_DURATION = [1, 0.75, 0.5, 0];

// combat-034：暴擊。首段用半命中、上限 50%；之後每段用四分之一命中、上限 25%；最多 9 段，每段 +50%
export const CRIT = { firstMult: 0.5, firstCap: 50, nextMult: 0.25, nextCap: 25, maxTiers: 9, perTier: 0.5 };
export const critFirst = (acc) => clamp(acc * CRIT.firstMult, 0, CRIT.firstCap);
export const critNext = (acc) => clamp(acc * CRIT.nextMult, 0, CRIT.nextCap);

// combat-042 / combat-043：減傷分兩層，先大類、再特定類型；屬性那一層上限 80%
export function playerParentMit(equip, end, second) {
  const attr = Math.min(0.8, 1 - 900 / (900 + end + second / 2));
  return 1 - (1 - equip) * (1 - attr);
}
export function monsterParentMit(end, second, rank) {
  const attr = Math.min(0.8, 1 - 1000 / (1000 + end + second / 2));
  return 1 - (1 - attr) * (1 - 0.01 * rank);
}
// combat-040：一般減免用乘法削弱，特定減免用加減點數，原本就是負的不再往下壓
export const weakenParent = (m, ...factors) => (m <= 0 ? m : factors.reduce((a, f) => a * (1 - f), m));
export const weakenSpecific = (m, pts) => (m <= 0 ? m : Math.max(0, m - pts));

// combat-046：最後擲 80%–120%，每 1% 一格
export const variance = (roll) => 0.8 + 0.01 * Math.floor(roll * 41);
// combat-134：引爆的浮動範圍
export const explosionVariance = (roll) => 0.5 + 0.01 * Math.floor(roll * 101);

// character-028 / world-046：生命、電量
export const playerHp = (level, end) => 500 + 10 * level + 6 * end;
export const playerMp = (level, wis) => 10 + level + wis;
export const monsterHp = (level, end, classMod, rank = 0) =>
  (100 + 10 * level + 5 * end) * Math.max(1, (level - 100) * 0.01) * classMod * (1 + 0.05 * rank);
// world-038：怪物屬性
export const monsterAttr = (base, level) => Math.floor(0.01 * base * level + Math.pow(level, 1.076675) * 0.3325);

// equipment-021 與等級縮放表
const scale = (simp) => (base, level) => base * (1 + level / simp);
export const scaleWeapon = scale(16.60027);
export const scaleMagicDmg = scale(22.72727);
export const scaleAccuracy = scale(5000);
export const scaleAvoid = scale(2000);
export const scaleMit = scale(2000);
export const scaleAttr = scale(35.4108);
export const scaleElemDmg = scale(199.20319);

// combat-010：行動耗時，限制 20–500 單位；100 單位為 1 回合
export const actionUnits = (speed) => clamp(100 / speed, 20, 500);
export const TICK = 100;

// combat-157：負荷對閃避的兩個錨點（50 減 25%、100 歸零），中間直線
export function burdenEvade(b) {
  if (b <= 0) return 1;
  if (b <= 50) return 1 - 0.25 * (b / 50);
  return Math.max(0, 0.75 - 0.75 * ((b - 50) / 50));
}
// 超過 40 開始削攻速加成，100 削 49.4%，130 全削，中間直線
export function burdenSpeed(b) {
  if (b <= 40) return 1;
  if (b <= 100) return 1 - 0.494 * ((b - 40) / 60);
  return Math.max(0, 0.506 - 0.506 * ((b - 100) / 30));
}

// combat-102：模組耗電
export const moduleCost = (level, pct, intf, mcon) =>
  Math.max(1, Math.ceil((level * pct / 100) * (1 + 0.005 * intf) * (1 - mcon)));

// combat-081：單手的壓制（連打）觸發率
export const overwhelmChance = (str, end, prof) => Math.min(30, 5 + (str + end) * 0.01 + prof / 20);
// combat-082：單手格擋或招架後的反擊率
export const counterChance = (str, dex, prof) => Math.min(75, 25 + (str + dex) * 0.02 + prof / 10);
// 同一條：對手一次出手（可能連打好幾下），最多反擊幾次
export const counterLimit = (prof) => (prof < 100 ? 1 : prof <= 200 ? 2 : 3);
// combat-060 / combat-085：副手的傷害與命中懲罰，熟練度越高越輕，600 完全消失
export const OFFHAND = { dmg: 0.2, acc: 0.5 };
export const offhandFactor = (x, prof) => 1 - x * Math.max(0, 600 - prof) / 600;

// 武器熟練係數（combat-044 滿階值）與傷害類型
export const PROF_DMG = { one: 4, dual: 5, two: 3 };

// combat-133：元素狀態與引爆循環
export const ELEMENT_STATUS = {
  fire: { weakens: 'cold', dmgDown: 0.1 },
  cold: { weakens: 'wind', slow: 0.1 },
  wind: { weakens: 'elec', accDown: 0.1 },
  elec: { weakens: 'fire', evadeDown: 0.1, resistDown: 0.1 },
};
export const DETONATES = { cold: 'fire', wind: 'cold', elec: 'wind', fire: 'elec' }; // 用 cold 打 fire 狀態會引爆
export const EXPLOSION_MOD = 0.73;
export const ELEMENT_WEAKEN = 25;
export const STATUS_CHANCE_T2 = 0.5; // combat-136
export const PA_PER_STACK = 0.25;
export const BLEED = { newWeapon: 50, addWeapon: 40, newSkill: 100, addSkill: 90, max: 200, decay: 0.2 };
export const MONSTER_CRIT = { rate: 0.2, bonus: 0.2 };
export const OC = { cap: 250, hitMin: 5, hitMax: 10, offhand: 5 }; // 原版數值；本作在 tuning.js 打折
