// 角色面板：把等級、屬性、熟練度與裝備換成戰鬥用的數字。
// 公式來源寫在每段旁邊，編號是 hv-data/character.json 或 combat.json 的條目。
import { ATTRS } from './content.js';
import { itemStats } from './equipment.js';
import { PROF_PACE, SWING, TIME } from './tuning.js';

const LN = Math.log(1.0003);
export const logBase = (x) => Math.log(x) / LN;
const layer = (list) => 1 - list.reduce((a, b) => a * (1 - b), 1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** 負重對閃避的保留率。錨點 50→0.75、100→0（character-024）；中間曲線自訂為二次。 */
export const burdenEvade = (b) => 1 - clamp(b / 100, 0, 1) ** 2;
/** 負重對攻速加成的保留率。錨點 40→1、100→0.506、130→0；中間曲線自訂。 */
export const burdenSpeed = (b) => 1 - clamp((b - 40) / 90, 0, 1) ** 1.739;

/**
 * @param {{level:number, attrs:Record<string,number>, prof:Record<string,number>, equip:Record<string,any>}} c
 */
export function deriveStats(c) {
  const L = c.level;
  const gear = Object.entries(c.equip).filter(([, it]) => it).map(([slot, it]) => ({ slot, it, s: itemStats(it) }));
  const main = gear.find((g) => g.slot === 'main')?.s ?? null;
  const style = main?.style ?? 'oneHand';
  const rest = gear.filter((g) => g.slot !== 'main').map((g) => g.s);
  const all = main ? [main, ...rest] : rest;
  const sum = (k, from = all) => from.reduce((a, s) => a + (s[k] ?? 0), 0);

  // 六維 = 配點 + 裝備（character-002）
  const attrs = {};
  for (const a of ['STR', 'DEX', 'AGI', 'END', 'INT', 'WIS']) {
    attrs[a] = (c.attrs[a] ?? 0) + all.reduce((x, s) => x + (s.attrs[a] ?? 0), 0);
  }
  const { STR, DEX, AGI, END, INT, WIS } = attrs;

  const lightCount = gear.filter((g) => ['Leather', 'Shade'].some((m) => g.it.tpl.startsWith(m))).length;
  const heavyCount = gear.filter((g) => ['Plate', 'Power'].some((m) => g.it.tpl.startsWith(m))).length;
  const set = heavyCount >= 3 ? 'heavy' : lightCount >= 3 ? 'light' : null;
  const prof = c.prof;

  // Attack Base Damage（character-018）。熟練加成取該能力第一階：每點 +2。
  const attrPart = logBase(3330 + 2 * STR + DEX) - 27029.81;
  const profPart = (style === 'twoHand' ? prof.twoHand : prof.oneHand) * 2;
  const gearPart = sum('adb');
  const adb = attrPart + profPart + gearPart;

  // 命中（character-021）。DEX 係數兩說並存，採屬性表的 0.5。
  const acc = 0.5 * DEX + sum('acc') + (set === 'light' ? prof.light * 0.05 : 0);
  const critDmg = sum('critDmg') + (set === 'light' ? prof.light * 0.0001 : 0);

  // 攻速：各層相乘再套負重（character-023）
  const burden = sum('burden');
  const aspdBonus = layer([
    Math.min(0.1, Math.max((AGI - L) / L, 0) * 0.1),
    ...all.map((s) => s.aspd ?? 0),
  ]) * burdenSpeed(burden);
  const swing = SWING[style] / (1 + aspdBonus);

  // 迴避評分（character-026）
  const evade = (0.4 * AGI + sum('evade')) * burdenEvade(burden);
  // 雙手流派的「雙手格擋」能力第一階（Abilities 表）：每 10 熟練 +2 招架、+2 格擋
  const guard = style === 'twoHand' ? prof.twoHand * 0.2 * PROF_PACE : 0;
  const parry = 0.4 * DEX + sum('parry') + guard;
  const resist = 0.4 * WIS + sum('resist');
  const block = sum('block') + guard;

  // 減傷（character-027）：裝備層 × 屬性層，屬性層最高 80%
  const attrPhys = Math.min(0.8, 1 - 900 / (900 + END + AGI / 2));
  const attrMag = Math.min(0.8, 1 - 900 / (900 + END + WIS / 2));
  const gearPhys = layer(all.map((s) => s.pmi ?? 0));
  const gearMag = layer(all.map((s) => s.mmi ?? 0));
  const phys = 1 - (1 - gearPhys) * (1 - attrPhys);
  const mag = 1 - (1 - gearMag) * (1 - attrMag);
  const heavySpec = set === 'heavy' ? prof.heavy * 0.0002 : 0;
  const specific = {};
  for (const t of ['slash', 'pierce', 'crush']) specific[t] = layer([...all.map((s) => s[t] ?? 0), heavySpec]);
  for (const t of ['fire', 'cold', 'elec', 'wind', 'holy', 'dark']) specific[t] = layer(all.map((s) => s.elem[t] ?? 0));
  specific.void = 0;

  // 生命與衝勁上限（character-028）
  const hpSet = set === 'heavy' ? prof.heavy * 0.0005 : set === 'light' ? prof.light * 0.00025 : 0;
  const baseHp = 500 + 10 * L + 6 * END;
  const maxHp = Math.round(baseHp * (1 + hpSet));
  const maxSp = 1 + ATTRS.reduce((a, k) => a + attrs[k], INT) / 5;

  return {
    level: L, style, attrs, set, adb, attrPart, profPart, gearPart,
    type: main?.type ?? 'crush', strike: main?.strike ?? null, proc: main?.proc ?? null, leech: main?.leech ?? 0,
    acc, critDmg,
    crit1: Math.min(0.5, acc * 0.005), crit2: Math.min(0.25, acc * 0.0025),
    burden, aspdBonus, swing, tickSeconds: TIME.tickSeconds,
    evade, parry, block, resist,
    phys, mag, gearPhys, gearMag, attrPhys, attrMag, specific,
    baseHp, maxHp, maxSp,
    hasShield: gear.some((g) => g.slot === 'off'),
    oneHandProf: prof.oneHand, twoHandProf: prof.twoHand,
  };
}
