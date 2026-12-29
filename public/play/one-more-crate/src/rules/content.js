// 名稱、模板與分類。數字都在 data/ranges.js 或 tuning.js。

export const ATTRS = ['STR', 'DEX', 'AGI', 'END', 'WIS'];
export const ATTR_NAME = { STR: '力量', DEX: '靈巧', AGI: '敏捷', END: '耐力', INT: '智力', WIS: '意志' };
export const TYPE_NAME = {
  slash: '斬擊', pierce: '穿刺', crush: '鈍擊', void: '磁力',
  fire: '灼熱', cold: '低溫', elec: '電擊', wind: '風沙', holy: '烈日', dark: '油汙',
};

/** 品質：rolls 為原版 0.91 的 Base Stat Roll 區間。 */
export const QUALITIES = [
  { key: 'crude', name: '破爛', rolls: [0, 40], color: '#a39d92' },
  { key: 'fair', name: '堪用', rolls: [30, 70], color: '#dfe3e6' },
  { key: 'average', name: '普通', rolls: [60, 100], color: '#6fdc8c' },
  { key: 'superior', name: '精良', rolls: [90, 130], color: '#4db4ff' },
  { key: 'exquisite', name: '稀有', rolls: [120, 160], color: '#c08bff' },
  { key: 'magnificent', name: '史詩', rolls: [150, 180], color: '#ff9a3d' },
  { key: 'legendary', name: '傳說', rolls: [170, 200], color: '#ffd83d' },
  { key: 'peerless', name: '無雙', rolls: [200, 200], color: '#ff6f91' },
];

export const SLOTS = ['main', 'off', 'head', 'body', 'hands', 'legs', 'feet'];
export const SLOT_NAME = { main: '主手', off: '副手', head: '頭', body: '身', hands: '手', legs: '腿', feet: '腳' };

/** 武器模板。style 決定出手方式與武技。 */
export const TEMPLATES = {
  Shortsword: { name: '開山刀', slot: 'main', cat: 'oneHand', type: 'slash', proc: 'bleed' },
  Axe: { name: '消防斧', slot: 'main', cat: 'oneHand', type: 'slash', proc: 'bleed' },
  Club: { name: '管鉗', slot: 'main', cat: 'oneHand', type: 'crush', proc: 'stun', stunTicks: 4 },
  Rapier: { name: '魚叉', slot: 'main', cat: 'oneHand', type: 'pierce', proc: 'armor' },
  Longsword: { name: '槳刃', slot: 'main', cat: 'twoHand', type: 'slash', proc: 'bleed' },
  Mace: { name: '錨錘', slot: 'main', cat: 'twoHand', type: 'crush', proc: 'stun', stunTicks: 5 },
  Katana: { name: '鋸條刀', slot: 'main', cat: 'twoHand', type: 'slash', proc: 'bleed' },
  Estoc: { name: '鉤篙', slot: 'main', cat: 'twoHand', type: 'pierce', proc: 'armor' },
  Buckler: { name: '輪蓋盾', slot: 'off', cat: 'shield' },
  'Kite Shield': { name: '艙門盾', slot: 'off', cat: 'shield' },
  Force: { name: '太陽能板', slot: 'off', cat: 'shield', rare: true },
};
const armor = (mat, cat, parts, names, rare) => parts.forEach((p, i) => {
  TEMPLATES[`${mat} ${p}`] = { name: names[i], slot: ['head', 'body', 'hands', 'legs', 'feet'][i], cat, mat: mat.toLowerCase(), rare };
});
armor('Leather', 'light', ['Helmet', 'Breastplate', 'Gauntlets', 'Leggings', 'Boots'], ['飛行帽', '皮夾克', '皮手套', '皮護腿', '皮靴']);
armor('Shade', 'light', ['Helmet', 'Breastplate', 'Gauntlets', 'Leggings', 'Boots'], ['防砂頭巾', '防砂衣', '防砂手套', '防砂褲', '防砂靴'], true);
armor('Plate', 'heavy', ['Helmet', 'Cuirass', 'Gauntlets', 'Greaves', 'Sabatons'], ['焊工面罩', '鋼板背心', '鋼板護手', '鋼板護腿', '鋼頭靴']);
armor('Power', 'heavy', ['Helmet', 'Armor', 'Gauntlets', 'Leggings', 'Boots'], ['動力頭盔', '動力骨架', '動力手套', '動力護腿', '動力靴'], true);

export const CAT_NAME = { oneHand: '單手', twoHand: '雙手', shield: '盾', light: '輕裝', heavy: '重裝' };
export const PROF_NAME = { oneHand: '單手武器', twoHand: '雙手武器', light: '輕裝', heavy: '重裝' };

/** 前綴。w 為原版分配；key 對應 data/ranges.js 的 condition。 */
export const PREFIXES = {
  weapon: [
    { key: 'void', name: '磁化', type: 'void', w: 20 },
    { key: 'fire', name: '灼熱', type: 'fire', w: 15 },
    { key: 'cold', name: '冷媒', type: 'cold', w: 15 },
    { key: 'elec', name: '帶電', type: 'elec', w: 15 },
    { key: 'wind', name: '疾風', type: 'wind', w: 15 },
    { key: 'holy', name: '烈日', type: 'holy', w: 10 },
    { key: 'dark', name: '油汙', type: 'dark', w: 10 },
  ],
  // 防具前綴只放這次用得到的：船上只有沙捲和沙暴（風沙、灼熱）打的是魔法傷害。
  armor: [
    { key: 'wind', name: '防風', elem: 'wind', w: 15 },
    { key: 'fire', name: '隔熱', elem: 'fire', w: 15 },
    { key: 'reinforced', name: '加厚', w: 10, only: ['leather'], shield: ['Buckler', 'Kite Shield'] },
    { key: 'agile', name: '輕便', w: 10, only: ['leather', 'shade'], shield: ['Buckler', 'Kite Shield'] },
    { key: 'mithril', name: '鋁製', w: 10, only: ['plate', 'power'], shield: ['Buckler', 'Kite Shield'] },
    { key: 'shielding', name: '外掛', w: 10, only: ['plate'] },
    { key: 'savage', name: '凶悍', w: 10, only: ['shade', 'power'] },
  ],
};

/** 後綴。stat 是它改變的欄位，key 對應 ranges.js 的 condition。 */
export const SUFFIXES = {
  slaughter: { name: '凶猛', stat: 'adb', hint: '攻擊力' },
  balance: { name: '順手', stat: 'acc', hint: '命中與爆擊傷害' },
  swiftness: { name: '俐落', stat: 'aspd', hint: '攻擊速度' },
  vampire: { name: '續命', stat: 'leech', hint: '命中回血' },
  nimble: { name: '撥擋', stat: 'parry', hint: '招架' },
  ox: { name: '大力', stat: 'STR', hint: '力量' },
  raccoon: { name: '巧手', stat: 'DEX', hint: '靈巧' },
  cheetah: { name: '飛腿', stat: 'AGI', hint: '敏捷' },
  barrier: { name: '擋門', stat: 'block', hint: '格擋' },
  turtle: { name: '耐操', stat: 'END', hint: '耐力' },
  protection: { name: '厚實', stat: 'pmi', hint: '物理減傷' },
  warding: { name: '隔離', stat: 'mmi', hint: '魔法減傷' },
  dampening: { name: '避震', stat: 'crush', hint: '鈍擊減傷' },
  deflection: { name: '防刺', stat: 'pierce', hint: '穿刺減傷' },
  stoneskin: { name: '耐割', stat: 'slash', hint: '斬擊減傷' },
  negation: { name: '防塵', stat: 'resist', hint: '抵抗' },
  fleet: { name: '輕快', stat: 'evade', hint: '閃避' },
  shadowdancer: { name: '滑溜', stat: 'evade', hint: '閃避與爆擊傷害' },
};
export const SUFFIX_POOL = {
  Shortsword: ['slaughter', 'balance', 'swiftness', 'vampire', 'ox', 'raccoon'],
  Axe: ['slaughter', 'vampire', 'ox', 'raccoon'],
  Club: ['slaughter', 'balance', 'nimble', 'vampire', 'raccoon', 'cheetah'],
  Rapier: ['slaughter', 'balance', 'nimble', 'vampire', 'raccoon', 'cheetah'],
  Longsword: ['slaughter', 'balance', 'vampire', 'ox'],
  Mace: ['slaughter', 'balance', 'vampire', 'ox'],
  Katana: ['slaughter', 'balance', 'ox'],
  Estoc: ['slaughter', 'balance', 'vampire', 'ox'],
  Buckler: ['barrier', 'nimble', 'protection', 'warding', 'turtle'],
  'Kite Shield': ['protection', 'warding', 'dampening', 'deflection', 'stoneskin', 'turtle'],
  Force: ['protection', 'warding', 'dampening', 'deflection', 'stoneskin'],
  leather: ['protection', 'warding', 'dampening', 'deflection', 'stoneskin'],
  shade: [['shadowdancer', 10], ['fleet', 40], ['negation', 40]],
  plate: ['protection', 'warding', 'dampening', 'deflection', 'stoneskin'],
  power: ['slaughter', 'balance', 'protection', 'warding'],
};
/** PAB 類後綴：原版是「提高該屬性加成」。這裡讓該屬性必出，並以上限骰計。 */
export const SUFFIX_PAB = { ox: 'STR', raccoon: 'DEX', cheetah: 'AGI', turtle: 'END' };
