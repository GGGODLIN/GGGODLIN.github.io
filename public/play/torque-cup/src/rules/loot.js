// 獎品：每打完一場就有新零件和招式可挑。
// 贏：三個套件挑一個，每個套件是「一件零件＋一個搭得起來的招式」。
// 輸（同一個對手前兩次）：兩樣單品挑一樣。
import { CHIPS, PARTS, QUALITY_ORDER } from './data.js';
// owned：{ 種類: 手上最好的品質序號 }。同款零件一定比手上的高一級，不然拿了等於沒拿
import { Rng, hash2 } from './rng.js';
import { makePart } from './items.js';
import { T } from './tuning.js';

// parts：[種類, 前綴, 後綴]，undefined 代表隨機；chips：由前往後找第一個還沒有的
export const KITS = {
  stun: { name: '敲暈套件', line: '先敲到當機，再補一記最重的', style: 'one', parts: [['hammer'], ['hammer', undefined, 'swift']], chips: ['ram', 'vital'] },
  drip: { name: '漏油套件', line: '切到漏油，剩一點就直接拆掉', style: 'one', parts: [['saw'], ['saw', undefined, 'heavyhit']], chips: ['dismantle', 'vital', 'ram'] },
  counter: { name: '反擊套件', line: '擋得越多，還手越多', style: 'one', parts: [['shield', undefined, 'wall'], ['shield', 'thick', 'wall'], ['drill', undefined, 'parry']], chips: ['jam', 'ram', 'repair'] },
  drill: { name: '鑽甲套件', line: '一層一層鑽，裝甲再厚也沒用', parts: [['drill', undefined, 'swift'], ['drill', undefined, 'heavyhit']], chips: ['loosen', 'vital', 'spray'] },
  blind: { name: '遮鏡套件', line: '噴花鏡頭，再趁它看不見剪線', style: 'dual', parts: [['saw'], ['drill'], ['hammer']], chips: ['spray', 'snip'] },
  flurry: { name: '連打套件', line: '出手越多下，觸發越多次', style: 'dual', parts: [['hammer', undefined, 'swift'], ['saw', undefined, 'recycle'], ['drill', undefined, 'swift']], chips: ['flurry', 'overclock'] },
  breaker: { name: '破甲套件', line: '先掀開裝甲，再全力劈下去', style: 'two', parts: [['pile'], ['pile', undefined, 'heavyhit']], chips: ['rend', 'cleave', 'shock'] },
  chain: { name: '鏈鋸套件', line: '每一劈都是暴擊，催滿油門更痛', style: 'two', parts: [['shears'], ['shears', undefined, 'heavyhit']], chips: ['cleave', 'frenzy', 'rend'] },
  plasma: { name: '電漿套件', line: '電量多很多，元素模組變主力', parts: [['plasma']], chips: ['fire', 'elec', 'cold', 'wind'] },
  element: { name: '導能套件', line: '換著元素打，接得上就會引爆', parts: [['aero', undefined, 'arcane'], ['drill', undefined, 'conduct'], ['hammer', undefined, 'conduct']], chips: ['cold', 'wind', 'elec', 'fire'] },
  precise: { name: '精準套件', line: '打得到，才有得談', parts: [['servo'], ['servo', undefined, 'precise'], ['drill', undefined, 'sight'], ['shears', undefined, 'sight'], ['aero', undefined, 'dance']], chips: ['glue', 'overclock', 'loosen'] },
  tank: { name: '耐打套件', line: '站得住，就磨得贏', parts: [['heavy', undefined, 'guard'], ['heavy', undefined, 'noCrush'], ['heavy', 'plated', 'guard']], chips: ['barrier', 'repair', 'patch'] },
  ward: { name: '絕緣套件', line: '不怕元素，還能把大招關掉', parts: [['light', 'resElec', 'ward'], ['light', undefined, 'ward'], ['heavy', 'resElec', 'ward']], chips: ['mute', 'patch', 'barrier'] },
  evade: { name: '閃避套件', line: '打不到你，就不會痛', parts: [['aero', undefined, 'fleet'], ['aero', undefined, 'negate']], chips: ['jam', 'overclock', 'patch'] },
  rescue: { name: '保險套件', line: '倒下去，還能再站起來一次', parts: [['diesel', undefined, 'sturdy'], ['diesel']], chips: ['backup', 'patch', 'repair'] },
  wash: { name: '清洗套件', line: '髒了就洗，壞了就修', parts: [['light', undefined, 'noPierce'], ['light', 'brisk'], ['shield', undefined, 'brace']], chips: ['patch', 'repair', 'barrier'] },
};

// 每個對手怕什麼。只用來保證獎品裡有路可走，介面不會標示。
export const ANSWERS = {
  rotor: ['precise', 'counter', 'stun', 'element'],
  dozer: ['drill', 'breaker', 'drip', 'element'],
  acid: ['wash', 'rescue', 'flurry', 'stun', 'evade'],
  tower: ['ward', 'stun', 'evade', 'chain'],
  smash: ['ward', 'stun', 'tank', 'rescue', 'breaker'],
  champ: ['drill', 'breaker', 'blind', 'precise', 'tank'],
};

// 品質：越後面的場次底線越高（hv 的獎勵也是越高階保底越高）
const floorOf = (stage) => (stage >= 5 ? 2 : stage >= 3 ? 1 : 0);
export function rollQuality(rng, stage, min = 0) {
  let q = floorOf(stage);
  if (rng.chance(T.qualityUp1)) q++;
  if (rng.chance(T.qualityUp2)) q++;
  return QUALITY_ORDER[Math.min(Math.max(q, min), topOf(stage))];
}
// 「同款一定比手上的高一級」也不能超過這一階段抽得到的最高級，不然早期運氣好會越滾越大，一把武器打到底
const topOf = (stage) => floorOf(stage) + 2;
const minOf = (owned, base) => (owned[base] === undefined ? 0 : owned[base] + 1);
export const ownedBest = (parts) => { const o = {}; for (const p of parts) o[p.base] = Math.max(o[p.base] ?? 0, QUALITY_ORDER.indexOf(p.quality)); return o; };

// 套件的招式都有了，就改附一個通用模組。不然打法成形之後，反而拿不到同一路的好零件
const COMMON = ['overclock', 'barrier', 'repair', 'jam', 'patch', 'loosen', 'mute', 'glue', 'backup'];

// 雙臂機手上沒有單手武器時，擋板裝不上去，給了等於白給
const partsFor = (kit, style, owned) => { const off = style !== 'two' || Object.keys(owned).some((b) => PARTS[b].slot === 'arm' && PARTS[b].hands === 1); return kit.parts.filter((p) => off || PARTS[p[0]].slot !== 'off'); };

function buildKit(id, rng, stage, chipsOwned, taken, owned, style) {
  const kit = KITS[id];
  const left = (c) => !chipsOwned.includes(c) && !taken.has(c);
  const chip = kit.chips.find(left) || rng.shuffle(COMMON).find(left);
  if (!chip) return null;
  const list = partsFor(kit, style, owned); if (!list.length) return null;
  const spec = rng.pick(list), min = minOf(owned, spec[0]);
  if (min > topOf(stage)) return null;
  return { type: 'kit', id, name: kit.name, line: kit.line, part: makePart(rng, spec[0], rollQuality(rng, stage, min), { prefix: spec[1], suffix: spec[2], id: 'w' + stage + id + rng.int(1000, 9999) }), chip };
}

// 贏了之後的三個套件：一個對下一個對手有用、一個接著現在的打法、一個換條路走
export function winOffers({ seed, stage, nextId, style, chips, owned = {} }) {
  const rng = new Rng(hash2(seed, 7000 + stage));
  const taken = new Set(), out = [], usedIds = new Set();
  const tryAdd = (ids) => {
    for (const id of rng.shuffle(ids)) {
      if (usedIds.has(id)) continue;
      const k = buildKit(id, rng, stage, chips, taken, owned, style);
      if (!k || out.some((o) => o.part.base === k.part.base)) continue;
      usedIds.add(id); taken.add(k.chip); out.push(k);
      return true;
    }
    return false;
  };
  const all = Object.keys(KITS);
  tryAdd(ANSWERS[nextId] || all);
  tryAdd(all.filter((id) => KITS[id].style === style)) || tryAdd(all.filter((id) => !KITS[id].style));
  tryAdd(all.filter((id) => KITS[id].style !== style));
  while (out.length < 3 && tryAdd(all));
  return rng.shuffle(out);
}

// 輸了之後的兩樣單品：一樣對這個對手有用，一樣隨機
export function loseOffers({ seed, stage, oppId, tries, style, chips, owned = {}, lift = 0 }) {
  const rng = new Rng(hash2(seed, 9000 + stage * 10 + tries));
  const single = (ids, wantChip) => {
    for (const id of rng.shuffle(ids)) {
      const kit = KITS[id];
      if (kit.style && kit.style !== style && wantChip) continue;
      const chip = kit.chips.find((c) => !chips.includes(c));
      if (wantChip) { if (chip) return { type: 'chip', id, chip }; continue; }
      const list = partsFor(kit, style, owned); if (!list.length) continue;
      const spec = rng.pick(list), min = minOf(owned, spec[0]);
      if (min > topOf(stage)) continue;
      return { type: 'part', id, part: makePart(rng, spec[0], rollQuality(rng, stage, Math.max(min, lift)), { prefix: spec[1], suffix: spec[2], id: 'l' + stage + tries + id + rng.int(1000, 9999) }) };
    }
    return null;
  };
  const answers = ANSWERS[oppId] || Object.keys(KITS);
  const a = single(answers, tries % 2 === 0) || single(answers, tries % 2 === 1);
  const rest = Object.keys(KITS).filter((id) => !a || id !== a.id);
  let b = single(rest, a && a.type === 'part') || single(rest, false);
  if (a && b && a.type === 'chip' && b.type === 'chip' && a.chip === b.chip) b = single(rest, false);
  return rng.shuffle([a, b].filter(Boolean));
}

export const chipKindName = (c) => (CHIPS[c].kind === 'skill' ? '招式' : '模組');
export const isArm = (p) => PARTS[p.base].slot === 'arm';
