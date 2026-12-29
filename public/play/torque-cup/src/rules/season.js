// 一整季的流程與存檔內容。全部是純資料，不碰畫面。
import { CHIPS, PARTS, PROGRAM_SIZE } from './data.js';
import { makePart } from './items.js';
import { Rng, hash2 } from './rng.js';
import { derive, styleOf } from './stats.js';
import { simulate } from './battle.js';
import { OPPONENTS, buildEnemy, mainWay } from './opponents.js';
import { winOffers, loseOffers, ownedBest } from './loot.js';
import { solve, scanSingles } from './plan.js';
import { fightSummary } from './analysis.js';
import { T } from './tuning.js';

export const SAVE_VERSION = 2;

// 三台原廠機器人。附的是「原廠程式」，能動，但不是最好的排法。
export const STARTERS = {
  anvil: { name: '鐵砧號', style: 'one', line: '一手重錘，一手車門。撞到對手當機，再補一記重的。', paint: 'red',
    parts: [['hammer', null, 'heavyhit'], ['shield', null, 'wall'], ['light', null, 'guard'], ['diesel', null, 'torque']],
    chips: ['ram', 'vital', 'barrier'], program: [['ram', 'always'], ['vital', 'stunned'], ['barrier', 'always']] },
  twin: { name: '雙響號', style: 'dual', line: '兩手都是武器。噴花對手的鏡頭，再剪它的線。', paint: 'blue',
    parts: [['drill', null, 'sight'], ['saw', null, 'heavyhit'], ['light', null, 'guard'], ['servo', null, 'precise']],
    chips: ['spray', 'snip', 'jam'], program: [['snip', 'always'], ['spray', 'always'], ['jam', 'always']] },
  crane: { name: '大鉗號', style: 'two', line: '兩隻手扛一把大傢伙。出手不快，但每下都很痛。', paint: 'yellow',
    parts: [['pile', null, 'heavyhit'], ['heavy', null, 'guard'], ['diesel', null, 'sturdy']],
    chips: ['cleave', 'rend', 'repair'], program: [['cleave', 'always'], ['rend', 'always'], ['repair', 'hurt50']] },
};

export function newSeason(seed, starter, carry = {}) {
  const def = STARTERS[starter];
  const rng = new Rng(hash2(seed, 11));
  const parts = def.parts.map(([base, prefix, suffix], i) => makePart(rng, base, 'q1', { prefix, suffix, id: 's' + i }));
  const equip = { right: null, left: null, body: null, core: null };
  for (const p of parts) {
    const slot = PARTS[p.base].slot;
    if (slot === 'arm') { if (!equip.right) equip.right = p.id; else equip.left = p.id; } else if (slot === 'off') equip.left = p.id; else equip[slot] = p.id;
  }
  return {
    v: SAVE_VERSION, seed, starter, paint: def.paint, stage: 0, parts, chips: def.chips.slice(), equip,
    program: def.program.map(([chip, timing]) => ({ chip, timing })),
    prof: { one: T.profStart, dual: T.profStart, two: T.profStart, module: T.profStart },
    losses: OPPONENTS.map(() => 0), fights: 0, dmgByType: {}, dealt: {}, prep: null,
    pending: null, last: null, fresh: [], history: [], champion: false,
    titles: carry.titles || 0,
  };
}

export const partById = (s, id) => s.parts.find((p) => p.id === id) || null;
export function loadoutOf(s, equip = s.equip) {
  return { right: partById(s, equip.right), left: partById(s, equip.left), body: partById(s, equip.body), core: partById(s, equip.core) };
}
export const configOf = (s) => ({ loadout: loadoutOf(s), program: s.program });
export const inventoryOf = (s) => ({ parts: s.parts, chips: s.chips });
export const opponentOf = (s, stage = s.stage) => OPPONENTS[Math.min(stage, OPPONENTS.length - 1)];
export const enemyOf = (s, stage = s.stage) => buildEnemy(opponentOf(s, stage), { prep: s.prep });
// 同一季的同一個對手永遠用同一組骰子：配置沒變，結果就不會變
export const seedOf = (s, stage = s.stage) => hash2(s.seed, 300 + stage);
export const contextOf = (s, stage = s.stage) => ({ prof: s.prof, enemy: enemyOf(s, stage), seed: seedOf(s, stage) });
export const signature = (s) => JSON.stringify([s.equip, s.program]);

export function fight(s) {
  const cfg = configOf(s);
  return simulate({ d: derive(cfg.loadout, s.prof), program: cfg.program, enemy: enemyOf(s), seed: seedOf(s) });
}

// 套用戰果。回傳新狀態與熟練變化。
export function settle(s, r) {
  const n = structuredClone(s);
  const style = styleOf(loadoutOf(s));
  const won = r.winner === 'player';
  const gains = {};
  const gain = (k, v) => { gains[k] = [n.prof[k], n.prof[k] + v]; n.prof[k] += v; };
  gain(style, T.profGain);
  if (Object.keys(r.stats.uses).some((c) => CHIPS[c].kind === 'module')) gain('module', T.profGain);
  const now = {}; for (const e of r.events) if (e.k === 'hit' && e.who === 'p' && e.dmg) { now[e.type] = (now[e.type] || 0) + e.dmg; n.dmgByType[e.type] = (n.dmgByType[e.type] || 0) + e.dmg; }
  n.dealt ??= {}; for (const [k, v] of Object.entries(r.stats.dealt)) n.dealt[k] = (n.dealt[k] || 0) + v;
  n.fights++;
  n.last = { opp: opponentOf(s).id, stage: s.stage, sig: signature(s), won, equip: { ...s.equip }, program: s.program.map((x) => ({ ...x })), sum: fightSummary(r) };
  n.history.push({ opp: opponentOf(s).id, won, time: Math.round(r.time * 10) / 10, left: Math.round((won ? r.stats.playerHp / r.stats.playerHpMax : r.stats.enemyHp / r.stats.enemyHpMax) * 100) });
  n.fresh = [];
  if (won) {
    if (n.stage === OPPONENTS.length - 1) { n.champion = true; n.titles++; n.pending = null; } else {
      // 一次就打贏，下一個對手會看過那場、針對你的打法改裝；輸過才贏的不會被針對。冠軍一定研究過你整季。到了就定下來，重打不會變
      n.prep = n.stage === OPPONENTS.length - 2 ? mainWay(n.dealt, n.dmgByType) : n.stage + 1 >= T.prepFrom && !n.losses[n.stage] ? mainWay(r.stats.dealt, now) : null;
      n.pending = { kind: 'win', offers: goodWinOffers(n) };
      n.stage++;
    }
  } else {
    n.losses[n.stage]++;
    const offers = goodLoseOffers(n, n.losses[n.stage] - 1, style);
    n.pending = offers.length ? { kind: 'lose', offers } : null;
  }
  return { state: n, gains, won };
}

// 抽三個套件，並確認至少一個拿了之後有打得贏下一場的配法；都不行就重抽
function goodWinOffers(n) {
  const next = n.stage + 1;
  const style = styleOf(loadoutOf(n));
  let first = null;
  for (let i = 0; i < 6; i++) {
    const offers = winOffers({ seed: hash2(n.seed, i * 97), stage: n.stage, nextId: OPPONENTS[next].id, style, chips: n.chips, owned: ownedBest(n.parts) });
    first = first || offers;
    const ctx = contextOf(n, next);
    const ok = offers.some((o) => solve(configOf(n), { parts: [...n.parts, o.part], chips: [...n.chips, o.chip] }, ctx, { maxStarts: 4, maxSteps: 4 }));
    if (ok) return offers;
  }
  return first;
}

// 輸了的補給。第一次：重抽到「拿其中一樣、只改一處就能贏」，輸了馬上能靠一個調整翻盤，才有動力改。
// 之後：手上的東西夠贏，就只給 T.loseGifts 次；還排不出贏的配法，就一直給、而且越輸越好，不會卡死。
function goodLoseOffers(n, tries, style) {
  const ctx = contextOf(n), cfg = configOf(n), quick = { maxStarts: 4, maxSteps: 4 };
  const plus = (o) => ({ parts: o.part ? [...n.parts, o.part] : n.parts, chips: o.chip ? [...n.chips, o.chip] : n.chips });
  const make = (i) => loseOffers({ seed: hash2(n.seed, i * 97), stage: n.stage, oppId: opponentOf(n).id, tries, style, chips: n.chips, owned: ownedBest(n.parts), lift: tries >> 1 });
  const enough = tries > 0 && !!solve(cfg, inventoryOf(n), ctx, quick);
  if (enough) return tries < T.loseGifts ? make(0) : [];
  const single = (o) => scanSingles(cfg, plus(o), ctx)[0].score, value = tries === 0 ? single : (o) => (solve(cfg, plus(o), ctx, quick) ? 1 : single(o));
  let best = [], top = -Infinity;
  for (let i = 0; i < (tries === 0 ? 12 : 8); i++) {
    const offers = make(i), v = Math.max(...offers.map(value));
    if (v >= 1) return offers;
    if (v > top) { top = v; best = offers; }
  }
  return best;
}

export function takeOffer(s, index) {
  const n = structuredClone(s);
  const o = n.pending && n.pending.offers[index];
  if (!o) return n;
  n.fresh = [];
  if (o.part) { n.parts.push(o.part); n.fresh.push(o.part.id); }
  if (o.chip && !n.chips.includes(o.chip)) { n.chips.push(o.chip); n.fresh.push(o.chip); }
  n.pending = null;
  return n;
}

// ---------- 工坊的操作 ----------
export function equipPart(s, id, slot) {
  const n = structuredClone(s);
  const p = partById(n, id);
  if (!p) return n;
  const def = PARTS[p.base];
  const to = slot || (def.slot === 'arm' ? 'right' : def.slot === 'off' ? 'left' : def.slot);
  if (def.slot === 'arm' || def.slot === 'off') {
    if (to === 'left' && def.hands === 2) return n;
    if (to === 'right' && def.slot === 'off') return n;
    const other = to === 'right' ? 'left' : 'right';
    if (n.equip[other] === id) { // 兩手互換
      const back = partById(n, n.equip[to]);
      n.equip[other] = back && (other === 'left' ? PARTS[back.base].hands === 1 : PARTS[back.base].slot === 'arm') ? back.id : null;
      if (!n.equip.right) { n.equip = { ...s.equip }; return n; }
    }
  }
  n.equip[to] = id;
  n.fresh = n.fresh.filter((x) => x !== id);
  return n;
}
export function setProgram(s, program) {
  const n = structuredClone(s);
  n.program = program.slice(0, PROGRAM_SIZE).map((x) => ({ chip: x.chip, timing: x.timing }));
  const used = new Set(n.program.map((x) => x.chip));
  n.fresh = n.fresh.filter((x) => !used.has(x));
  return n;
}
