// 一次攻擊從命中骰算到最後傷害。每一步都記進 steps，介面可以原樣攤開給玩家看。
// 原版沒有公開完整執行順序（combat-033），這裡固定為：
//   命中骰 → 格擋 → 招架 / 抵抗 → 爆擊 → 基礎傷害 → 大類減傷 → 特定減傷 → 80%～120% 浮動 → 迴避倍率
import { TYPE_NAME } from './content.js';

const HALVES = [1, 0.5, 0];
export const RESIST_DAMAGE = [1, 0.5, 0.25, 0.1];
export const RESIST_DURATION = [1, 0.75, 0.5, 0];

/** 單次閃避骰的機率（combat-026），回傳 0–1。 */
export function evadeChance(acc, evade) {
  const pct = acc >= evade
    ? Math.max(1, 20 - (10 * (acc - evade)) / (evade + 100))
    : Math.min(80, 20 + (30 * (evade - acc)) / (acc + 100));
  return pct / 100;
}

/** 單次格擋／招架／抵抗骰的機率（combat-027，邊界依 external-003：1%～75%，零評分不擲骰）。 */
export function interceptChance(acc, rating) {
  if (rating <= 0) return 0;
  const x = acc + 100;
  const pct = rating <= x ? Math.max(1, 25 - (12 * (x - rating)) / rating) : Math.min(75, (25 * rating) / x);
  return pct / 100;
}

const rolls = (rng, n, p) => { let k = 0; for (let i = 0; i < n; i++) if (rng() < p) k++; return k; };
const variance = (rng) => rng.int(80, 120) / 100;

/** 穿甲：每層扣原減傷的 25%，最多 3 層（combat-146）。 */
export const armorBreak = (mit, stacks) => (mit <= 0 ? mit : mit * (1 - 0.25 * Math.min(3, stacks)));

/** 暴擊段數（combat-034）：首段半命中、上限 50%；續段四分之一命中、上限 25%，最多 9 段。 */
export function rollCrit(rng, s, force = false) {
  if (!force && rng() >= s.crit1) return 0;
  let tier = 1;
  while (tier < 9 && rng() < s.crit2) tier++;
  return tier;
}
export const critMultiplier = (tier, critDmg) => 1 + tier * 0.5 * (1 + critDmg);

/**
 * 玩家打怪物。
 * @param {ReturnType<import('./stats.js').deriveStats>} s
 * @param {any} m deriveMonster 的結果
 * @param {{mult?:number, type?:string, skill?:boolean, forceCrit?:boolean, noCrit?:boolean, ignoreParent?:boolean,
 *   ratio?:number, stunned?:boolean, armorStacks?:number, bonus?:number, strikes?:boolean, label?:string}} o
 */
export function playerStrike(s, m, o, rng) {
  const steps = [];
  const type = o.type ?? s.type;
  // 命中：兩次獨立命中骰。武技不會被閃避或招架（combat-069）；暈眩的怪物不能閃避或招架。
  const free = o.skill || o.stunned;
  const pE = free ? 0 : evadeChance(s.acc, m.evade);
  const dodged = free ? 0 : rolls(rng, 2, pE);
  const pP = free ? 0 : interceptChance(s.acc, m.parry);
  const parried = free ? 0 : rolls(rng, 2, pP);
  const avoid = HALVES[dodged] * HALVES[parried];

  const tier = o.noCrit || dodged > 0 ? 0 : rollCrit(rng, s, o.forceCrit);
  let dmg = s.adb;
  steps.push({ k: 'base', label: '攻擊基礎傷害', v: dmg });
  const times = (label, f) => { if (f !== 1) { dmg *= f; steps.push({ k: 'mul', label, f, v: dmg }); } };
  times(o.label ?? '武技倍率', o.mult ?? 1);
  times('掃過的目標', o.ratio ?? 1);
  times('增益', o.bonus ?? 1);
  if (tier) times(`爆擊 ${tier} 段`, critMultiplier(tier, s.critDmg));
  const raw = dmg;

  const parent = o.ignoreParent ? 0 : armorBreak(m.phys, o.armorStacks ?? 0);
  const cut = (label, p) => { if (Math.abs(p) > 1e-6) { dmg *= 1 - p; steps.push({ k: 'mit', label, p, v: dmg }); } };
  cut('物理減傷', parent);
  const spec = m.specific[type] ?? 0;
  cut(spec < 0 ? `${TYPE_NAME[type]}弱點` : `${TYPE_NAME[type]}抗性`, spec);
  const roll = variance(rng);
  dmg *= roll;
  steps.push({ k: 'roll', label: '傷害浮動', f: roll, v: dmg });
  if (avoid !== 1) { dmg *= avoid; steps.push({ k: 'avoid', label: avoid === 0 ? (dodged === 2 ? '落空' : '被招架') : '擦過', f: avoid, v: dmg }); }

  const parts = [];
  if (avoid > 0) parts.push({ type, amount: Math.max(1, Math.round(dmg)), weak: Math.sign(-spec) });
  // 元素打擊（combat-058）：以減傷前的普通物理傷害為基值，吃物理與該元素兩層減傷
  if (avoid > 0 && s.strike && o.strikes !== false) {
    const e = m.specific[s.strike.type] ?? 0;
    const v = raw * s.strike.ratio * (1 - parent) * (1 - e) * variance(rng) * avoid;
    parts.push({ type: s.strike.type, amount: Math.max(1, Math.round(v)), weak: Math.sign(-e), strike: true });
    steps.push({ k: 'strike', label: `附加${TYPE_NAME[s.strike.type]}打擊`, f: s.strike.ratio, v });
  }
  const total = parts.reduce((a, p) => a + p.amount, 0);
  const outcome = avoid === 0 ? (dodged === 2 ? 'miss' : 'parry') : avoid < 1 ? 'glance' : 'hit';
  return { who: 'player', outcome, total, parts, tier, steps, dodged, parried, pHit: 1 - pE, type };
}

/** 武器固有特效有沒有觸發：暴擊必發（combat-035）。 */
export function rollProc(s, tier, rng) {
  if (!s.proc) return null;
  return tier > 0 || rng() < s.proc.chance ? s.proc.kind : null;
}

/**
 * 怪物打玩家。
 * @param {any} m
 * @param {any} s
 * @param {{power?:number, kind?:'phys'|'mag', type?:string, label?:string}} o
 */
export function monsterStrike(m, s, o, rng) {
  const steps = [];
  const kind = o.kind ?? 'phys';
  const type = o.type ?? 'crush';
  const pE = evadeChance(m.acc, s.evade);
  const evaded = rolls(rng, 2, pE);
  const pB = interceptChance(m.acc, s.block);
  const blocked = rolls(rng, 2, pB);
  const pP = kind === 'phys' ? interceptChance(m.acc, s.parry) : 0;
  const parried = kind === 'phys' ? rolls(rng, 2, pP) : 0;
  const pR = kind === 'mag' ? interceptChance(m.acc, s.resist) : 0;
  const resisted = kind === 'mag' ? rolls(rng, 3, pR) : 0;

  let dmg = kind === 'mag' ? m.magBase : m.physBase;
  steps.push({ k: 'base', label: kind === 'mag' ? '魔法基礎傷害' : '物理基礎傷害', v: dmg });
  const power = o.power ?? 1;
  if (power !== 1) { dmg *= power; steps.push({ k: 'mul', label: o.label ?? '招式倍率', f: power, v: dmg }); }
  // 怪物暴擊兩說並存（combat-036），採 Battles 的固定 20% 機率、+20% 傷害
  const crit = evaded === 0 && rng() < 0.2;
  if (crit) { dmg *= 1.2; steps.push({ k: 'mul', label: '爆擊', f: 1.2, v: dmg }); }
  const parent = kind === 'mag' ? s.mag : s.phys;
  dmg *= 1 - parent;
  steps.push({ k: 'mit', label: kind === 'mag' ? '魔法減傷' : '物理減傷', p: parent, v: dmg });
  const spec = s.specific[type] ?? 0;
  if (spec) { dmg *= 1 - spec; steps.push({ k: 'mit', label: `${TYPE_NAME[type]}減傷`, p: spec, v: dmg }); }
  const roll = variance(rng);
  dmg *= roll;
  steps.push({ k: 'roll', label: '傷害浮動', f: roll, v: dmg });
  const avoid = [
    [evaded, HALVES[evaded], '閃避'], [blocked, HALVES[blocked], '格擋'],
    [parried, HALVES[parried], '招架'], [resisted, RESIST_DAMAGE[resisted], '抵抗'],
  ];
  let k = 1;
  for (const [n, f, label] of avoid) {
    if (!n) continue;
    k *= f; dmg *= f;
    steps.push({ k: 'avoid', label: `${label} ${n} 次`, f, v: dmg });
  }
  if (o.cap && dmg > o.cap) { dmg = o.cap; steps.push({ k: 'cap', label: '單獨一下的上限', v: dmg }); }
  const total = k === 0 ? 0 : Math.max(1, Math.round(dmg));
  const outcome = k === 0 ? (evaded === 2 ? 'evade' : blocked === 2 ? 'block' : 'parry')
    : blocked ? 'partblock' : parried ? 'partparry' : evaded ? 'partevade' : resisted ? 'partresist' : 'hit';
  return { who: 'monster', outcome, total, crit, steps, evaded, blocked, parried, resisted, type, kind };
}

/** 單手武器：格擋或招架後的反擊機率（combat-082）。 */
export const counterChance = (s) => Math.min(75, 25 + (s.attrs.STR + s.attrs.DEX) * 0.02 + s.oneHandProf / 10) / 100;
/** 單手武器：壓制機率（combat-081）。 */
export const overwhelmChance = (s) => Math.min(30, 5 + (s.attrs.STR + s.attrs.END) * 0.01 + s.oneHandProf / 20) / 100;
export const OVERWHELM = { ticks: 4, dmg: 1.15, acc: 1.5 };

/** 雙手武器：連鎖打擊各距離的傷害比例（combat-083），每 10 熟練 +1 個百分點，最多算到 250。 */
export function dominoRatio(s, index) {
  const base = [0.75, 0.6, 0.3][Math.min(2, index)];
  return Math.min(1, base + Math.min(250, s.twoHandProf) * 0.001);
}

/** 流血（combat-147）：武器新上 50 層、已流血 +40；武技 100 / +90；每 tick 衰減 20%。 */
export function applyBleed(prev, adb, fromSkill) {
  const has = prev && prev.stacks > 0;
  const add = fromSkill ? (has ? 90 : 100) : has ? 40 : 50;
  const stacks = Math.min(200, (has ? prev.stacks : 0) + add);
  return { stacks, adb: Math.max(adb, has ? prev.adb : 0) };
}
/** 流血跳一次：回傳傷害並就地衰減。傷害讀衰減前的層數（external-024）。 */
export function tickBleed(b) {
  const dmg = Math.max(1, Math.round((b.adb * b.stacks) / 100));
  b.stacks = Math.floor(b.stacks * 0.8);
  if (b.stacks < 5) b.stacks = 0;
  return dmg;
}

/** 暈眩持續時間：對手用抵抗擲三次骰決定剩幾成（combat-024）。 */
export function stunDuration(ticks, acc, resist, rng) {
  return ticks * RESIST_DURATION[rolls(rng, 3, interceptChance(acc, resist))];
}

/** 普通命中與反擊給 5–10 點怒氣（combat-099），本作稱為衝勁。 */
export const overchargeGain = (rng) => rng.int(5, 10);
export const OVERCHARGE_MAX = 250;

/** 武技。倍率、花費、冷卻照 hv-data 的武技表；名稱與出手範圍是這款遊戲自己的。 */
export const SKILLS = {
  oneHand: [
    { key: 'bash', name: '猛撞', cost: 25, cd: 10, mult: 4, type: 'crush', stun: 5, text: '衝上去撞暈敵人' },
    { key: 'vital', name: '破點', cost: 50, cd: 10, mult: 4, multStunned: 20, bleedStunned: true, text: '對暈眩的敵人造成五倍傷害，並讓牠持續掉血' },
    { key: 'mercy', name: '收工', cost: 100, cd: 10, mult: 10, execute: 0.25, text: '重擊；正在掉血且生命低於 25% 的敵人直接倒下' },
  ],
  twoHand: [
    { key: 'cleave', name: '劈開', cost: 50, cd: 5, mult: 10, forceCrit: true, text: '必定爆擊的一記重劈' },
    { key: 'rend', name: '掃平', cost: 50, cd: 5, mult: 4, targets: 5, armor: 3, ignoreParent: true, text: '橫掃最多五個敵人，無視護甲並剝掉護甲' },
    { key: 'shatter', name: '砸穿', cost: 50, cd: 5, mult: 3, targets: 5, stunIfArmor: 5, text: '震擊周圍；護甲已被剝掉的敵人會暈眩' },
  ],
};
