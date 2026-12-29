// 零件、詞綴、招式模組。數值範圍取自 ranges.js（hv-data 產生），這裡只放名稱、對應與說明。

export const QUALITY = {
  q1: { name: '量產', stars: 1, color: '#7d8a99' },
  q2: { name: '改裝', stars: 2, color: '#2f9e6b' },
  q3: { name: '特仕', stars: 3, color: '#2b7fd6' },
  q4: { name: '限量', stars: 4, color: '#e0662a' },
  q5: { name: '夢幻', stars: 5, color: '#d43f7a' },
};
export const QUALITY_ORDER = ['q1', 'q2', 'q3', 'q4', 'q5'];

export const DAMAGE_TYPE = {
  slash: '切割', pierce: '穿刺', crush: '重擊', void: '鏡面',
  fire: '高溫', cold: '低溫', elec: '電擊', wind: '風壓',
};

export const STYLE = {
  one: { name: '單手', desc: '右手武器，左手拿擋板或空著' },
  dual: { name: '雙持', desc: '兩手都裝武器' },
  two: { name: '雙臂', desc: '一把佔掉兩隻手的大傢伙' },
};

// ---------- 零件 ----------
export const PARTS = {
  drill: { slot: 'arm', hands: 1, name: '鑽頭臂', type: 'pierce', proc: 'pa',
    blurb: '打中時可能鑽破裝甲，破得越多打得越痛' },
  hammer: { slot: 'arm', hands: 1, name: '重錘臂', type: 'crush', proc: 'stun', stunTicks: 4,
    blurb: '打中時可能把對手敲到當機' },
  saw: { slot: 'arm', hands: 1, name: '圓鋸臂', type: 'slash', proc: 'bleed',
    blurb: '最痛的單手，切開油管就會一直漏油' },
  pile: { slot: 'arm', hands: 2, name: '雙臂打樁機', type: 'crush', proc: 'stun', stunTicks: 5,
    blurb: '佔兩隻手，打中時可能把對手敲到當機' },
  shears: { slot: 'arm', hands: 2, name: '雙臂鏈鋸', type: 'slash', proc: 'bleed',
    blurb: '佔兩隻手，打得準，切開油管就會一直漏油' },
  shield: { slot: 'off', hands: 1, name: '車門', blurb: '擋下攻擊，擋到時可能順手反擊' },
  heavy: { slot: 'body', name: '重裝外殼', blurb: '最耐打，但很重，幾乎閃不開' },
  light: { slot: 'body', name: '輕裝外殼', blurb: '不輕不重，什麼都有一點' },
  aero: { slot: 'body', name: '流線外殼', blurb: '打得更準、更痛，但防護很薄' },
  diesel: { slot: 'core', name: '柴油引擎', blurb: '力氣大、耐打' },
  servo: { slot: 'core', name: '伺服馬達', blurb: '打得準、閃得快' },
  plasma: { slot: 'core', name: '電漿電池', blurb: '電多，模組特別強' },
};
export const ARMS = ['drill', 'hammer', 'saw', 'pile', 'shears'];
export const BODIES = ['heavy', 'light', 'aero'];
export const CORES = ['diesel', 'servo', 'plasma'];

// 核心的六項屬性。hv 沒有核心這種零件，用它取代玩家自己分配屬性。
export const CORE_ATTR = {
  diesel: { str: 95, dex: 55, agi: 45, end: 95, int: 35, wis: 45, main: ['str', 'end'], mdb: 70 },
  servo: { str: 65, dex: 100, agi: 100, end: 55, int: 35, wis: 40, main: ['dex', 'agi'], mdb: 70 },
  plasma: { str: 45, dex: 60, agi: 55, end: 60, int: 100, wis: 95, main: ['int', 'wis'], mdb: 330, mp: 40 },
};
export const CORE_ROLL = { q1: [2, 4], q2: [4, 6], q3: [6, 8], q4: [8, 10], q5: [10, 10] };

export const ATTR = { str: '出力', dex: '精準', agi: '敏捷', end: '結構', int: '運算', wis: '穩壓' };

// ---------- 詞綴 ----------
// 權重：hv 有列的照列，沒列的給相等
export const PREFIX = {
  fire: { name: '高溫', elem: 'fire', kind: 'weapon' },
  cold: { name: '急凍', elem: 'cold', kind: 'weapon' },
  elec: { name: '高壓', elem: 'elec', kind: 'weapon' },
  wind: { name: '旋風', elem: 'wind', kind: 'weapon' },
  mirror: { name: '鏡面', kind: 'weapon' },
  thick: { name: '加厚', kind: 'armor' },
  brisk: { name: '輕快', kind: 'armor' },
  alloy: { name: '鋁鎂', kind: 'armor' },
  savage: { name: '兇暴', kind: 'armor' },
  plated: { name: '附盾', kind: 'armor' },
  resFire: { name: '隔熱', elem: 'fire', kind: 'armor' },
  resCold: { name: '防凍', elem: 'cold', kind: 'armor' },
  resElec: { name: '絕緣', elem: 'elec', kind: 'armor' },
  resWind: { name: '防風', elem: 'wind', kind: 'armor' },
};
export const SUFFIX = {
  heavyhit: { name: '重擊' }, sight: { name: '準星' }, swift: { name: '高速' }, parry: { name: '架招' },
  recycle: { name: '回收' }, conduct: { name: '導能' },
  wall: { name: '堅壁' }, guard: { name: '防護' }, ward: { name: '抗魔' }, brace: { name: '加固' },
  noSlash: { name: '防切' }, noPierce: { name: '防刺' }, noCrush: { name: '防撞' },
  fleet: { name: '閃避' }, dance: { name: '靈巧' }, negate: { name: '抗性' }, arcane: { name: '運算' },
  torque: { name: '高扭力', attr: 'str' }, precise: { name: '精密', attr: 'dex' }, rev: { name: '高轉速', attr: 'agi' },
  sturdy: { name: '強化結構', attr: 'end' }, compute: { name: '高運算', attr: 'int' }, stable: { name: '穩壓', attr: 'wis' },
};
const ELEM_ARMOR = [['resFire', 15], ['resCold', 15], ['resElec', 15], ['resWind', 15]];
export const AFFIX_TABLE = {
  drill: { prefix: [['mirror', 20], ['fire', 15], ['cold', 15], ['elec', 15], ['wind', 15]], suffix: ['heavyhit', 'sight', 'parry', 'swift', 'recycle', 'conduct'] },
  hammer: { prefix: [['mirror', 20], ['fire', 15], ['cold', 15], ['elec', 15], ['wind', 15]], suffix: ['heavyhit', 'sight', 'parry', 'swift', 'recycle', 'conduct'] },
  saw: { prefix: [['mirror', 20], ['fire', 15], ['cold', 15], ['elec', 15], ['wind', 15]], suffix: ['heavyhit', 'sight', 'recycle'] },
  pile: { prefix: [['mirror', 20], ['fire', 15], ['cold', 15], ['elec', 15], ['wind', 15]], suffix: ['heavyhit', 'sight', 'recycle', 'conduct'] },
  shears: { prefix: [['mirror', 20], ['fire', 15], ['cold', 15], ['elec', 15], ['wind', 15]], suffix: ['heavyhit', 'sight'] },
  shield: { prefix: [['thick', 25], ['brisk', 25], ['alloy', 50]], suffix: ['wall', 'guard', 'ward', 'brace'] },
  heavy: { prefix: [['alloy', 10], ['plated', 10], ...ELEM_ARMOR], suffix: ['guard', 'ward', 'noSlash', 'noPierce', 'noCrush'] },
  light: { prefix: [['thick', 10], ['brisk', 10], ...ELEM_ARMOR], suffix: ['guard', 'ward', 'noSlash', 'noPierce', 'noCrush'] },
  aero: { prefix: [['savage', 10], ['brisk', 10], ...ELEM_ARMOR], suffixWeighted: [['dance', 10], ['arcane', 10], ['fleet', 40], ['negate', 40]] },
  diesel: { prefix: null, suffix: ['torque', 'sturdy', 'precise', 'rev'] },
  servo: { prefix: null, suffix: ['precise', 'rev', 'torque', 'sturdy'] },
  plasma: { prefix: null, suffix: ['compute', 'stable', 'sturdy', 'rev'] },
};

// ---------- 招式與模組 ----------
// kind: skill 用壓力，要對應的手臂；module 用電量，什麼手臂都能用
// speed：出手耗時倍率（hv 的動作速度表）
export const TIMING = {
  always: '隨時',
  combo: '壓力夠接下一招時',
  charging: '對手蓄力時',
  stunned: '對手當機時',
  blind: '對手鏡頭被遮時',
  bleeding: '對手漏油時',
  broken: '對手破甲時',
  execute: '對手漏油且剩 25% 以下時',
  detonate: '能引爆時',
  hurt70: '自己剩 70% 以下時',
  hurt50: '自己剩 50% 以下時',
  hurt30: '自己剩 30% 以下時',
};

export const CHIPS = {
  ram: { kind: 'skill', style: 'one', name: '衝撞', cost: 25, cd: 10, speed: 1, mult: 4, type: 'crush',
    timings: ['always', 'combo', 'charging'], tag: '當機',
    blurb: '撞到當機 5 回合：不能出手、不能閃' },
  vital: { kind: 'skill', style: 'one', name: '弱點重擊', cost: 50, cd: 10, speed: 1, mult: 4, multStunned: 20,
    timings: ['stunned', 'always'], tag: '大傷害',
    blurb: '打當機的對手，威力變五倍，還會漏油' },
  dismantle: { kind: 'skill', style: 'one', name: '拆解', cost: 100, cd: 10, speed: 1, mult: 10,
    timings: ['execute', 'bleeding', 'always'], tag: '終結',
    blurb: '對手正在漏油又剩 25% 以下，直接拆掉' },
  spray: { kind: 'skill', style: 'dual', name: '噴漆遮鏡', cost: 50, cd: 5, speed: 1, mult: 6,
    timings: ['always', 'combo'], tag: '遮鏡頭',
    blurb: '噴花對手的鏡頭 20 回合，它更常打歪' },
  snip: { kind: 'skill', style: 'dual', name: '剪線', cost: 50, cd: 5, speed: 1, mult: 8,
    timings: ['blind', 'always'], tag: '漏電',
    blurb: '鏡頭被遮時威力兩倍，還可能讓它漏電' },
  flurry: { kind: 'skill', style: 'dual', name: '連環快打', cost: 75, cd: 10, speed: 1, mult: 3, multi: true,
    timings: ['always', 'blind'], tag: '多段',
    blurb: '一口氣打五下，每一下都能觸發手臂效果' },
  rend: { kind: 'skill', style: 'two', name: '撕甲', cost: 50, cd: 5, speed: 1, mult: 4, pierceArmor: true,
    timings: ['always', 'combo'], tag: '破甲',
    blurb: '無視裝甲打下去，直接破甲三層' },
  shock: { kind: 'skill', style: 'two', name: '震盪', cost: 50, cd: 5, speed: 1, mult: 3,
    timings: ['broken', 'charging', 'always'], tag: '當機',
    blurb: '對手已經破甲的話，震到當機 5 回合' },
  cleave: { kind: 'skill', style: 'two', name: '全力劈', cost: 50, cd: 5, speed: 1, mult: 10, alwaysCrit: true,
    timings: ['always', 'broken', 'stunned'], tag: '大傷害',
    blurb: '一定暴擊的大招' },

  fire: { kind: 'module', name: '噴火', cost: 14, cd: 4, speed: 1.4, elem: 'fire', mult: 5.5,
    timings: ['always', 'detonate'], tag: '高溫', blurb: '高溫傷害，可能燒軟對手：它打你會變輕' },
  cold: { kind: 'module', name: '急凍', cost: 14, cd: 4, speed: 1.4, elem: 'cold', mult: 5.5,
    timings: ['always', 'detonate'], tag: '低溫', blurb: '低溫傷害，可能凍住關節：它出手變慢' },
  wind: { kind: 'module', name: '強風', cost: 14, cd: 4, speed: 1.4, elem: 'wind', mult: 5.5,
    timings: ['always', 'detonate'], tag: '風壓', blurb: '風壓傷害，可能吹沙：它更常打歪' },
  elec: { kind: 'module', name: '電擊', cost: 14, cd: 4, speed: 1.4, elem: 'elec', mult: 5.5,
    timings: ['always', 'detonate'], tag: '電擊', blurb: '電擊傷害，可能讓它反應變慢：更好打中' },
  barrier: { kind: 'module', name: '護盾', cost: 25, cd: 0, speed: 0.2, buff: true,
    timings: ['always', 'hurt50', 'charging'], tag: '防護', blurb: '15 回合內受到的傷害 −25%' },
  repair: { kind: 'module', name: '自動修復', cost: 22.5, cd: 0, speed: 0.2, buff: true,
    timings: ['always', 'hurt70', 'hurt50'], tag: '回復', blurb: '14 回合內一直慢慢修' },
  patch: { kind: 'module', name: '緊急維修', cost: 20, cd: 5, speed: 0.2,
    timings: ['hurt50', 'hurt70', 'hurt30'], tag: '回復', blurb: '馬上修一大段，順便洗掉酸蝕' },
  overclock: { kind: 'module', name: '超頻', cost: 30, cd: 0, speed: 0.1, buff: true,
    timings: ['always', 'hurt50'], tag: '加速', blurb: '10 回合內出手快四分之一' },
  jam: { kind: 'module', name: '干擾', cost: 10, cd: 3, speed: 0.8,
    timings: ['always', 'charging'], tag: '削弱', blurb: '10 回合內它打你 −25%，而且不會暴擊' },
  loosen: { kind: 'module', name: '鬆螺絲', cost: 10, cd: 3, speed: 0.8,
    timings: ['always', 'stunned'], tag: '削甲', blurb: '10 回合內它的裝甲薄四成' },
  glue: { kind: 'module', name: '黏膠', cost: 22, cd: 10, speed: 1.5,
    timings: ['always', 'hurt50'], tag: '定住', blurb: '黏住 10 回合：完全不能閃，出手也變慢' },
  backup: { kind: 'module', name: '備用電池', cost: 44, cd: 999, speed: 0.1, buff: true,
    timings: ['always'], tag: '保命', blurb: '被打到停機時自動重開一次，留 25% 耐久' },
  frenzy: { kind: 'module', name: '催油門', cost: 100, cd: 0, speed: 0.1, buff: true,
    timings: ['always', 'stunned'], tag: '增傷', blurb: '整場打得更痛 25%，暴擊更重，很耗電' },
  mute: { kind: 'module', name: '斷訊', cost: 18, cd: 10, speed: 0.8,
    timings: ['charging', 'always'], tag: '封招', blurb: '10 回合內它放不出特殊招式' },
};

export const PROGRAM_SIZE = 5;
