// 七個對手。屬性用 hv 的怪物類別基礎值與等級公式算出，
// 血量倍率、出手間隔、命中與閃避評分、特殊招式是本作自訂（hv 沒公開 Boss 的這些數字）。
import * as H from './hv.js';
import { T } from './tuning.js';
import { CHIPS, DAMAGE_TYPE } from './data.js';

const pts = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));

export const OPPONENTS = [
  {
    id: 'bucket', name: '鐵桶阿嘉', title: '街口洗車場派來的',
    cls: 'humanoid', attr: { str: 50, dex: 100, agi: 80, end: 50, int: 80, wis: 70 },
    hpMult: 56, dmg: 1.2, interval: 140, acc: 45, evade: 30, parry: 0, resist: 40, physRank: 0, magRank: 0, res: {},
    basic: { name: '鐵桶揮拳', type: 'crush', parent: 'phys' },
    traits: [{ id: 'plain', text: '沒什麼特別，先讓機器人動起來' }],
    intro: '第一場！讓大家看看你的機器人。',
    win: '哎呀，我的桶子凹了！', lose: '下次換個零件再來吧！',
  },
  {
    id: 'rotor', name: '旋翼小子', title: '連續三年「最難打中」獎',
    cls: 'avion', attr: { str: 50, dex: 80, agi: 140, end: 40, int: 60, wis: 50 },
    hpMult: 64, dmg: 1.2, interval: 90, acc: 70, evade: 340, parry: 0, resist: 50, physRank: 0, magRank: 0,
    res: { elec: 25, pierce: 25, fire: -25, wind: -50 },
    basic: { name: '旋翼劃擊', type: 'slash', parent: 'phys', hits: 1 },
    traits: [
      { id: 'evade', text: '飛來飛去，打不準的手臂會一直揮空' },
      { id: 'fast', text: '出手很快，但每下不重' },
    ],
    intro: '打得到我再說！', win: '不可能……我明明有閃！', lose: '哈哈，全都揮空啦！',
  },
  {
    id: 'dozer', name: '推土老爹', title: '挖土機改裝，全身厚鋼板',
    cls: 'giant', attr: { str: 100, dex: 80, agi: 30, end: 120, int: 20, wis: 10 },
    hpMult: 42, dmg: 2.5, interval: 150, acc: 50, evade: 15, parry: 0, resist: 20, physRank: 62, magRank: 5, stunMul: 0.5,
    res: { fire: 25, cold: 25, crush: 25, elec: -25, wind: -25, pierce: -25 },
    basic: { name: '鏟斗重拍', type: 'crush', parent: 'phys' },
    traits: [
      { id: 'armor', text: '裝甲超厚，普通攻擊大半會被彈掉' },
      { id: 'slow', text: '又重又慢，被敲暈也只有一半時間' },
    ],
    intro: '小子，你那點力氣是在幫我抓癢嗎？', win: '這麼厚的鋼板，還是擋不住你。', lose: '回去練練臂力吧。',
  },
  {
    id: 'acid', name: '酸尾蠍', title: '尾巴裝滿除鏽劑',
    cls: 'arthropod', attr: { str: 80, dex: 50, agi: 70, end: 100, int: 40, wis: 40 },
    hpMult: 65, dmg: 1.15, interval: 120, acc: 65, evade: 40, parry: 15, resist: 30, physRank: 12, magRank: 10,
    res: { fire: 25, wind: 25, elec: 25, slash: 25, cold: -25, crush: -25 },
    basic: { name: '尾針突刺', type: 'pierce', parent: 'phys', acid: 1 },
    special: { id: 'spit', name: '除鏽劑噴灑', every: 5, first: 3, charge: 0, mult: 0.6, type: 'wind', parent: 'phys', acid: 3 },
    traits: [
      { id: 'acid', text: '打中會讓你酸蝕，每回合一直掉耐久，拖越久越慘' },
    ],
    intro: '慢慢生鏽吧～', win: '我的除鏽劑……用完了？', lose: '生鏽的感覺如何？',
  },
  {
    id: 'tower', name: '變電塔小姐', title: '四種元素輪著打',
    cls: 'elemental', attr: { str: 30, dex: 60, agi: 60, end: 40, int: 80, wis: 120 },
    hpMult: 125, dmg: 2.6, interval: 130, acc: 80, evade: 50, parry: 0, resist: 120, physRank: 0, magRank: 25,
    res: { fire: 25, cold: 25, elec: 25, wind: 25, crush: -25, pierce: -25 },
    basic: { name: '電弧', type: 'elec', parent: 'magic', mult: 0.6 },
    special: { id: 'storm', name: '元素風暴', every: 3, first: 2, charge: 2, mult: 4.2, type: 'cycle', parent: 'magic' },
    traits: [
      { id: 'magic', text: '元素攻擊，擋板和裝甲擋不太住，要靠抗魔或讓她放不出招' },
      { id: 'antiMagic', text: '元素模組打她大多會被抵抗' },
    ],
    intro: '四種元素，你喜歡哪一種？', win: '跳電了……真丟臉。', lose: '下次記得做好絕緣喔。',
  },
  {
    id: 'smash', name: '大槌王', title: '一槌定勝負',
    cls: 'dragonkin', attr: { str: 100, dex: 50, agi: 30, end: 90, int: 50, wis: 60 },
    hpMult: 95, dmg: 2.6, stunMul: 0.7, interval: 150, acc: 60, evade: 15, parry: 25, resist: 35, physRank: 20, magRank: 10, crit: 0.25, critBonus: 0.5,
    res: { fire: 25, elec: 25, crush: 25, slash: 25, wind: -25, cold: -50 },
    basic: { name: '揮槌', type: 'crush', parent: 'phys' },
    special: { id: 'slam', name: '蓄力巨槌', every: 4, first: 2, charge: 3, mult: 9, type: 'crush', parent: 'phys', stun: 3 },
    traits: [
      { id: 'charge', text: '每隔幾下會舉起大槌蓄力 3 回合，砸下來一下就能要命，還會把你敲到當機' },
      { id: 'crit', text: '普攻也常暴擊' },
    ],
    intro: '數到三，你就飛出去了。', win: '我的大槌……居然輸了！', lose: '三、二、一，砰！',
  },
  {
    id: 'champ', name: '黃金螺栓', title: '四屆冠軍，研究過你每一場比賽',
    cls: 'humanoid', attr: { str: 90, dex: 110, agi: 100, end: 80, int: 80, wis: 80 },
    hpMult: 102, dmg: 2.6, interval: 115, acc: 80, evade: 200, parry: 40, resist: 60, physRank: 5, magRank: 10, crit: 0.2, critBonus: 0.4, stunImmune: 8,
    res: {},
    basic: { name: '螺栓連擊', type: 'pierce', parent: 'phys', hits: 1 },
    special: { id: 'combo', name: '冠軍連段', every: 5, first: 3, charge: 0, hits: 3, mult: 0.75, type: 'slash', parent: 'phys' },
    phase2: {
      at: 0.5, name: '黃金重裝型態', evade: 20, parry: 0, physRank: 45, interval: 140, dmg: 1.15,
      special: { id: 'press', name: '冠軍重砸', every: 4, first: 2, charge: 2, mult: 3.6, type: 'crush', parent: 'phys', stun: 2 },
    },
    brief: '上半場很會閃，剩一半耐久就變重裝，還會蓄力重砸',
    traits: [
      { id: 'evade', text: '上半場很會閃' },
      { id: 'armor', text: '剩一半耐久時變成重裝型態，裝甲變厚，還會蓄力重砸' },
    ],
    intro: '你每一場我都看了。你的招，我都想好對策了。', win: '……好，這座獎盃是你的了。', lose: '還差一點。再改改，我等你。',
  },
];

// ---------- 有備而來 ----------
// 對手也會改裝：看過你怎麼贏，就針對那套打法在身上加一樣東西。只防一套，其他傷害照舊。
const WAY = { ram: 'stun', vital: 'stun', shock: 'stun', spray: 'blind', snip: 'blind', cleave: 'heavy', rend: 'heavy', bleed: 'leak', poison: 'leak', dismantle: 'leak' };
export const wayOf = (id) => WAY[id] || null;

// 你主要靠什麼贏：同一套打法的傷害加在一起，夠多才算；都不夠，就看打最多的傷害類型
export function mainWay(dealt, byType) {
  const sum = {}; let all = 0;
  for (const [id, v] of Object.entries(dealt || {})) { all += v; if (WAY[id]) sum[WAY[id]] = (sum[WAY[id]] || 0) + v; }
  const top = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0], w = top(sum);
  if (w && w[1] >= all * T.prepShare) return w[0];
  const t = top(Object.fromEntries(Object.entries(byType || {}).filter(([k]) => k !== 'void')));
  return t ? t[0] : null;
}

const COUNTER = {
  stun: { gear: '避震圈', put: '脖子套了避震圈', way: '敲暈', chips: ['ram', 'vital', 'shock'], effect: `當機一次後，${T.prepStun} 回合內不會再當機`, stat: { stunImmune: T.prepStun }, line: '避震圈都套好了，你敲不暈我的。' },
  blind: { gear: '雨刷', put: '鏡頭裝了雨刷', way: '遮鏡頭', chips: ['spray', 'snip'], effect: `鏡頭被噴花，${T.prepBlind} 回合就刷乾淨`, stat: { blindTicks: T.prepBlind }, line: '雨刷裝好了，儘管噴吧！' },
  heavy: { gear: '輪胎', put: '身上掛了輪胎', way: '重招', chips: ['cleave', 'rend'], effect: `一下最多打掉它 ${Math.round(T.prepCap * 100)}% 耐久`, stat: { hitCap: T.prepCap }, line: '輪胎都掛上了，再重我也不怕！' },
  leak: { gear: '膠帶', put: '管線纏滿膠帶', way: '漏油漏電', chips: ['dismantle'], effect: `漏油、漏電只剩 ${Math.round(T.prepLeak * 100)}% 傷害`, stat: { dotMul: T.prepLeak }, line: '全身纏好膠帶，一滴都不會漏！' },
};
// 這個對策叫什麼、裝在哪、有什麼用。prep 不是打法就是傷害類型
export function prepInfo(prep) {
  if (COUNTER[prep]) return COUNTER[prep];
  const n = DAMAGE_TYPE[prep];
  return n ? { gear: '護板', put: '多鎖了一片護板', way: n, chips: Object.keys(CHIPS).filter((c) => CHIPS[c].elem === prep), effect: `${n}耐性多 ${Math.round(T.prepRes * 100)}%`, line: `多鎖一片護板，不怕你的${n}了！` } : null;
}

export function buildEnemy(def, opts = {}) {
  const L = T.level;
  const a = {};
  for (const k of ['str', 'dex', 'agi', 'end', 'int', 'wis']) a[k] = H.monsterAttr(def.attr[k], L);
  const res = pts(def.res);
  const e = {
    id: def.id, name: def.name, ...a,
    hp: Math.round(H.monsterHp(L, a.end, def.hpMult) * (opts.hpScale ?? 1)),
    phys: H.monsterPhys(a.str, a.dex) * def.dmg,
    magic: H.magicFromAttr(a.int, a.wis) / H.monsterPhys(a.str, a.dex) || 1,
    mm: H.monsterParentMit(a.end, a.wis, def.magRank),
    interval: def.interval, acc: def.acc, evade: def.evade, parry: def.parry, resist: def.resist, physRank: def.physRank,
    crit: def.crit, critBonus: def.critBonus, res,
    stunMul: def.stunMul, stunImmune: def.stunImmune,
    basic: def.basic, special: def.special, phase2: def.phase2 && { ...def.phase2, res: def.phase2.res && pts(def.phase2.res) },
  };
  const c = prepInfo(opts.prep);
  if (!c) return e;
  // plain 留著沒改裝的樣子，輸了可以比較「要是它沒防著你」
  return { ...e, ...(c.stat || { res: { ...res, [opts.prep]: (res[opts.prep] || 0) + T.prepRes } }), prep: opts.prep, plain: e };
}
