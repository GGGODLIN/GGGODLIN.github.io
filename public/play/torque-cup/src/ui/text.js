// 零件、招式、差異的說明文字。句子講效果，數字放進詳細。
import { PARTS, PREFIX, SUFFIX, CHIPS, TIMING, DAMAGE_TYPE, STYLE, QUALITY, ATTR, CORE_ATTR, CORE_ROLL } from '../rules/data.js';
import { partStats } from '../rules/items.js';
import { RANGES } from '../rules/ranges.js';
import { styleOf } from '../rules/stats.js';
import { preview } from '../rules/analysis.js';
import { T } from '../rules/tuning.js';
import { num, pct } from './dom.js';
import * as H from '../rules/hv.js';
import { prepInfo } from '../rules/opponents.js';

export const SLOT = { right: '右手', left: '左手', body: '裝甲', core: '核心' };
const PROC = { pa: (p) => `打中時 ${p} 鑽破一層裝甲（最多三層）`, stun: (p, t) => `打中時 ${p} 把它敲到當機 ${t} 回合`, bleed: (p) => `打中時 ${p} 切開油管，讓它漏油` };
const PRE = {
  fire: '高溫塗層：普攻再加一份高溫傷害', cold: '急凍塗層：普攻再加一份低溫傷害', elec: '高壓塗層：普攻再加一份電擊傷害', wind: '旋風塗層：普攻再加一份風壓傷害', mirror: '鏡面：普攻再補一份傷害，沒有對手特別耐它，而且沒重量',
  thick: '加厚：切割、穿刺、重擊都更耐', brisk: '輕快：出手更快', alloy: '鋁鎂：比較輕', savage: '兇暴：暴擊更痛', plated: '附盾：身上也能擋下攻擊',
  resFire: '隔熱：高溫傷害變少', resCold: '防凍：低溫傷害變少', resElec: '絕緣：電擊傷害變少', resWind: '防風：風壓傷害變少',
};
const SUF = {
  heavyhit: '重擊：每下更痛', sight: '準星：打得準很多，暴擊也更痛', swift: '高速：出手更快', parry: '架招：更會架開攻擊', recycle: '回收：打中就修回一點耐久', conduct: '導能：模組更準、更省電',
  wall: '堅壁：更常擋下攻擊', guard: '防護：物理傷害更少', ward: '抗魔：元素傷害更少', brace: '加固：耐久更多', noSlash: '防切：切割傷害更少', noPierce: '防刺：穿刺傷害更少', noCrush: '防撞：重擊傷害更少',
  fleet: '閃避：更會閃', dance: '靈巧：更會閃，暴擊更痛', negate: '抗性：更會抵抗元素', arcane: '運算：模組更強、更準',
  torque: '高扭力：出力更高', precise: '精密：更準', rev: '高轉速：更會閃、更快', sturdy: '強化結構：更耐打', compute: '高運算：模組更強', stable: '穩壓：電量更多、更會抵抗',
};
// 一件零件的重點（1–3 句）
export function partLines(part) {
  const d = PARTS[part.base], s = partStats(part), out = [];
  if (d.slot === 'arm') out.push(PROC[d.proc](pct(s.procChance), s.stunTicks)); else out.push(d.blurb);
  if (part.prefix && PRE[part.prefix]) out.push(PRE[part.prefix]); if (part.suffix && SUF[part.suffix]) out.push(SUF[part.suffix]);
  return out;
}
export const partKind = (part) => { const d = PARTS[part.base]; if (d.slot === 'arm') return `${d.hands === 2 ? '雙臂' : '單手'}・${DAMAGE_TYPE[part.prefix === 'mirror' ? 'void' : d.type]}`; return { off: '擋板', body: '裝甲', core: '核心' }[d.slot]; };

// 完整數字：每一項的數值，以及擲值落在這個品質範圍的哪裡
export function partNumbers(part) {
  const d = PARTS[part.base], s = partStats(part), r = part.roll, q = part.quality, rows = [], src = d.slot === 'arm' ? RANGES.weapons[part.base] : d.slot === 'off' ? RANGES.shield : d.slot === 'body' ? RANGES.bodies[part.base] : null;
  const roll = (...ks) => { for (const k of ks) { const t = src && src[k] && (q === 'q5' ? src[k].q4 : src[k][q]); if (t && r[k] !== undefined && t[1] !== t[0]) return Math.max(0, Math.min(1, (r[k] - t[0]) / (t[1] - t[0]))); } return null; };
  const add = (name, v, k = null) => { if (v) rows.push({ name, v, roll: k }); }, plus = (x, n = 0) => (x > 0 ? '+' : '') + (n ? x.toFixed(n) : Math.round(x));
  if (d.slot === 'core') { const [a, b] = CORE_ROLL[q]; for (const k of ['str', 'dex', 'agi', 'end', 'int', 'wis']) { const main = CORE_ATTR[part.base].main.includes(k); rows.push({ name: ATTR[k], v: Math.round(s[k]), roll: main && b > a ? (r[k] - a) / (b - a) : null }); } if (s.mdb) add('模組傷害', plus(s.mdb)); if (s.mp) add('電量', plus(s.mp)); return rows; }
  if (d.slot === 'arm') { add('武器傷害', num(s.dmg), roll(part.suffix === 'heavyhit' ? 'dmgPlus' : 'dmg')); add('命中', plus(s.acc, 1), roll(part.suffix === 'sight' ? 'accPlus' : 'acc', 'acc')); add('暴擊傷害', '+' + pct(s.critDmg), roll(part.suffix === 'sight' ? 'critPlus' : 'crit', 'crit')); if (s.parry) add('架招', plus(s.parry, 1), roll(part.suffix === 'parry' ? 'parryPlus' : 'parry')); add('觸發率', pct(s.procChance)); if (s.aspd) add('攻速', '+' + pct(s.aspd)); if (s.strike) { add(`${DAMAGE_TYPE[s.strike.elem]}附打`, pct(s.strike.frac)); add(`${DAMAGE_TYPE[s.strike.elem]}模組`, '+' + Math.round(s.elemDmg[s.strike.elem]) + '%', roll('edb')); } if (s.macc) add('模組命中', plus(s.macc, 1), roll('macc')); if (s.mcon) add('模組省電', pct(s.mcon), roll('mcon')); }
  else { add('物理減傷', pct(s.pmit), roll(part.suffix === 'guard' ? 'pmitPlus' : 'pmit', 'pmit')); add('元素減傷', pct(s.mmit), roll(part.suffix === 'ward' ? 'mmitPlus' : 'mmit', 'mmit')); for (const k of ['slash', 'pierce', 'crush', 'fire', 'cold', 'elec', 'wind']) if (s.res[k]) add(`${DAMAGE_TYPE[k]}減傷`, pct(s.res[k])); if (s.block) add('格擋', plus(s.block, 1), roll('block')); if (s.evade) add('閃避', plus(s.evade, 1), roll('evadePlus', 'evade')); if (s.resist) add('抵抗', plus(s.resist, 1), roll('resistPlus', 'resist')); if (s.acc) add('命中', plus(s.acc, 1), roll('acc')); if (s.dmg) add('物理傷害', plus(s.dmg), roll('dmg')); if (s.critDmg) add('暴擊傷害', '+' + pct(s.critDmg)); if (s.aspd) add('攻速', '+' + pct(s.aspd)); if (s.macc) add('模組命中', plus(s.macc)); }
  for (const k of ['str', 'dex', 'agi', 'end', 'int', 'wis']) if (s[k]) add(ATTR[k], plus(s[k]), roll(k));
  if (s.burden) add('負荷', s.burden.toFixed(1)); if (s.intf) add('干擾', s.intf.toFixed(1)); return rows;
}
// 平均擲值：這個品質裡算好還是算壞
export function rollScore(part) { const v = partNumbers(part).map((x) => x.roll).filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

// ---------- 能力值條 ----------
export const STATS = [
  { id: 'hit', name: '打中', tip: '普攻一下打中這個對手的機會。招式一定打得中', fmt: (v) => pct(v), up: true, pts: true },
  { id: 'dmg', name: '每下', tip: '普攻打中一下的傷害，已經扣掉它的裝甲，也算進塗層', fmt: num, up: true },
  { id: 'speed', name: '出手', tip: '每 10 回合可以出手幾次', fmt: (v) => (v * 10).toFixed(1), up: true },
  { id: 'mod', name: '模組', tip: '元素模組打這個對手的威力', fmt: num, up: true },
  { id: 'foe', name: '挨打', tip: '它一次普攻，平均讓你掉多少耐久（已經算進閃避、擋下和減傷）', fmt: num, up: false },
  { id: 'hp', name: '耐久', tip: '歸零就停機', fmt: num, up: true },
  { id: 'mp', name: '電量', tip: '模組會用掉電量，整場不會自己回', fmt: num, up: true },
];
export const statsOf = (cfg, prof, enemy) => preview(cfg, prof, enemy);
// 換了之後哪些變好、哪些變差（只列看得出差別的）。打中率本來就是百分比，直接講差幾個百分點
export function statDiff(a, b) {
  return STATS.map((s) => { const x = a[s.id], y = b[s.id], r = s.pts ? y - x : x ? (y - x) / Math.abs(x) : 0; return { id: s.id, name: s.name, from: x, to: y, r, good: y > x === s.up, text: s.fmt(y) }; }).filter((d) => Math.abs(d.r) >= 0.025).sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
}
export function lostSkills(program, loadout) { const st = styleOf(loadout); return program.filter((x) => CHIPS[x.chip].kind === 'skill' && CHIPS[x.chip].style !== st).map((x) => x.chip); }

// ---------- 招式 ----------
export const chipCost = (id, d) => { const c = CHIPS[id]; return c.kind === 'skill' ? { k: '壓力', n: c.cost } : { k: '電量', n: d ? H.moduleCost(T.level, c.cost, d.intf, d.mcon) : Math.ceil((T.level * c.cost) / 100) }; };
export function chipFacts(id, d) {
  const c = CHIPS[id], o = [], k = chipCost(id, d); o.push(`${k.k} ${k.n}`); if (c.cd > 100) o.push('一場一次'); else if (c.cd) o.push(`用完隔 ${c.cd} 次出手`); if (c.mult) o.push(`威力 ×${id === 'flurry' ? `${T.flurryMult}（${T.flurryHits} 下）` : c.multStunned ? `${c.mult}，當機時 ×${c.multStunned}` : c.mult}`); if (c.speed < 0.5) o.push('幾乎不佔出手時間'); else if (c.speed > 1.2) o.push('比普攻慢'); return o;
}
export const chipStyle = (id) => (CHIPS[id].kind === 'skill' ? STYLE[CHIPS[id].style].name : '都能用');
export const timingText = (t) => TIMING[t];
const SHORT = { combo: '夠接下一招時', execute: '漏油又快倒時', hurt70: '剩 70% 以下', hurt50: '剩 50% 以下', hurt30: '剩 30% 以下', blind: '鏡頭被遮時' };
export const timingShort = (t) => SHORT[t] || TIMING[t]; // 程式行裡用的短版
export const qualityOf = (p) => QUALITY[p.quality];
export const weakList = (res) => { const o = { weak: [], tough: [] }; for (const k in res) { if (res[k] < 0) o.weak.push({ k, v: res[k] }); else if (res[k] > 0) o.tough.push({ k, v: res[k] }); } o.weak.sort((a, b) => a.v - b.v); return o; };
// 對手針對玩家的改裝：[標題, 說明, 一句短的]
export function prepText(prep, champ) { const P = prepInfo(prep); return P ? [champ ? '看過你整季' : '有備而來', `${P.put}，${P.effect}。只防這一套，其他照舊`, `${champ ? '看過你整季的比賽' : '看過你上一場'}，專程來防「${P.way}」`, `${P.put}，${P.effect}`] : null; }
export const nameOf = { type: DAMAGE_TYPE, prefix: (k) => PREFIX[k].name, suffix: (k) => SUFFIX[k].name };
