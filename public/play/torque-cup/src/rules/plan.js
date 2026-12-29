// 試算：拿玩家手上的東西，換一樣零件或改一行程式，再跑一次同一場戰鬥。
// 用途：1. 輸了之後找出真正的原因　2. 發獎品時確保下一場打得贏　3. 平衡測試的模擬玩家
import { CHIPS, PARTS, PROGRAM_SIZE } from './data.js';
import { derive, styleOf } from './stats.js';
import { simulate } from './battle.js';
import { DETONATES } from './hv.js';

// 分數：贏了看剩多少耐久（1–2），輸了看對手剩多少（-1–0）
export const scoreOf = (r) => (r.winner === 'player'
  ? 1 + r.stats.playerHp / r.stats.playerHpMax
  : -r.stats.enemyHp / r.stats.enemyHpMax);

export function tryFight(cfg, ctx, mods, lite = false) {
  return simulate({ d: derive(cfg.loadout, ctx.prof), program: cfg.program, enemy: ctx.enemy, seed: ctx.seed, mods, lite });
}
export const tryScore = (cfg, ctx) => scoreOf(tryFight(cfg, ctx, undefined, true));

const usable = (chip, style) => CHIPS[chip].kind === 'module' || CHIPS[chip].style === style;

// 對這套手臂合理的起手程式：條件招式放上面，主力招式接著，再放模組
const ORDER = ['dismantle', 'rend', 'spray', 'ram', 'vital', 'snip', 'shock', 'cleave', 'flurry',
  'mute', 'backup', 'frenzy', 'glue', 'barrier', 'repair', 'patch', 'jam', 'loosen', 'overclock', 'cold', 'fire', 'elec', 'wind'];
const SMART = { ram: 'combo', vital: 'stunned', dismantle: 'execute', spray: 'always', snip: 'blind', flurry: 'always', rend: 'always', shock: 'broken', cleave: 'always' };
export function templateProgram(style, chips, size = PROGRAM_SIZE) {
  const own = ORDER.filter((c) => chips.includes(c) && usable(c, style));
  const skills = own.filter((c) => CHIPS[c].kind === 'skill'), mods = own.filter((c) => CHIPS[c].kind === 'module');
  return skills.concat(mods).slice(0, size).map((chip) => ({ chip, timing: SMART[chip] ?? CHIPS[chip].timings[0] }));
}

// 這個時機對這個對手、這套配置有沒有可能發生。永遠不會發生的時機等於把那行關掉，不能拿來當建議
export function canHappen(chip, timing, cfg, enemy) {
  const L = cfg.loadout, arms = [L.right, styleOf(L) === 'two' ? null : L.left].filter(Boolean).map((p) => PARTS[p.base].proc), has = (...c) => cfg.program.some((x) => c.includes(x.chip) && x.chip !== chip);
  switch (timing) {
    case 'charging': return !!((enemy.special && enemy.special.charge) || (enemy.phase2 && enemy.phase2.special && enemy.phase2.special.charge));
    case 'detonate': return cfg.program.some((x) => CHIPS[x.chip].elem === DETONATES[CHIPS[chip].elem]);
    case 'stunned': return has('ram', 'shock') || arms.includes('stun');
    case 'blind': return has('spray');
    case 'bleeding': case 'execute': return has('vital') || arms.includes('bleed');
    case 'broken': return has('rend') || arms.includes('pa');
    default: return true;
  }
}
// 所有「只改一個地方」的調整。給了 enemy 就濾掉不可能發生的時機
export function singleChanges(cfg, inv, enemy = null) {
  const out = [];
  const { loadout, program } = cfg;
  const style = styleOf(loadout);
  const add = (kind, info, next) => out.push({ kind, ...info, cfg: { loadout: next.loadout ?? loadout, program: next.program ?? program } });
  // 零件
  for (const part of inv.parts) {
    const def = PARTS[part.base];
    const equipped = Object.values(loadout).some((x) => x && x.id === part.id);
    if (equipped) continue;
    if (def.slot === 'arm') {
      add('part', { slot: 'right', part }, { loadout: { ...loadout, right: part } });
      if (def.hands === 1 && style !== 'two') add('part', { slot: 'left', part }, { loadout: { ...loadout, left: part } });
    } else if (def.slot === 'off') { if (style !== 'two') add('part', { slot: 'left', part }, { loadout: { ...loadout, left: part } }); }
    else add('part', { slot: def.slot, part }, { loadout: { ...loadout, [def.slot]: part } });
  }
  if (style === 'dual') add('part', { slot: 'right', part: loadout.left }, { loadout: { ...loadout, right: loadout.left, left: loadout.right } }); // 兩隻手對調
  // 時機
  program.forEach((s, i) => {
    for (const tm of CHIPS[s.chip].timings) if (tm !== s.timing) add('timing', { index: i, chip: s.chip, from: s.timing, to: tm }, { program: program.map((x, j) => (j === i ? { ...x, timing: tm } : x)) });
  });
  // 順序
  for (let i = 0; i < program.length; i++) for (let j = 0; j < program.length; j++) {
    if (i === j || j === i - 1) continue; // 往上移一格等於上一行往下移一格
    const a = program.slice(); const [x] = a.splice(i, 1); a.splice(j, 0, x);
    add('order', { index: i, to: j, chip: x.chip }, { program: a });
  }
  // 拿掉一行
  program.forEach((s, i) => add('drop', { index: i, chip: s.chip }, { program: program.filter((_, j) => j !== i) }));
  // 招式：加一個，或換掉一個
  const used = new Set(program.map((s) => s.chip));
  for (const chip of inv.chips) {
    if (used.has(chip) || !usable(chip, style)) continue;
    for (const timing of CHIPS[chip].timings) {
      const line = { chip, timing };
      if (program.length < PROGRAM_SIZE) {
        add('add', { chip, timing, index: 0 }, { program: [line, ...program] });
        add('add', { chip, timing, index: program.length }, { program: [...program, line] });
      }
      program.forEach((s, i) => add('swap', { index: i, chip, timing, out: s.chip }, { program: program.map((x, j) => (j === i ? line : x)) }));
    }
  }
  return enemy ? out.filter((x) => { const t = x.to && x.kind === 'timing' ? x.to : x.timing; return !t || canHappen(x.chip, t, x.cfg, enemy); }) : out;
}

export function scanSingles(cfg, inv, ctx) {
  const list = singleChanges(cfg, inv, ctx.enemy);
  for (const c of list) c.score = tryScore(c.cfg, ctx);
  return list.sort((a, b) => b.score - a.score);
}

// 從一套配置出發，每次採用最有效的一個調整，直到打贏或沒得改
export function climb(cfg, inv, ctx, { maxSteps = 5, target = 1 } = {}) {
  let cur = cfg, score = tryScore(cfg, ctx), steps = [];
  for (let i = 0; i < maxSteps && score < target; i++) {
    const best = scanSingles(cur, inv, ctx)[0];
    if (!best || best.score <= score + 0.001) break;
    cur = best.cfg; score = best.score; steps.push(best);
  }
  return { cfg: cur, score, steps };
}

// 每一種手臂組合各給一套合理程式當起點
export function starts(inv, cfg) {
  const arms = inv.parts.filter((x) => PARTS[x.base].slot === 'arm'), offs = inv.parts.filter((x) => PARTS[x.base].slot === 'off');
  const out = [cfg];
  const push = (right, left) => {
    const loadout = { ...cfg.loadout, right, left };
    out.push({ loadout, program: templateProgram(styleOf(loadout), inv.chips) });
  };
  for (const a of arms) {
    if (PARTS[a.base].hands === 2) { push(a, cfg.loadout.left); continue; }
    if (offs[0]) push(a, offs[offs.length - 1]);
    for (const b of arms) if (b !== a && PARTS[b.base].hands === 1) push(a, b);
  }
  return out;
}

// 有沒有打得贏的配法（找到就停）
export function solve(cfg, inv, ctx, { maxStarts = 8, maxSteps = 5 } = {}) {
  const list = starts(inv, cfg).map((c) => ({ c, s: tryScore(c, ctx) })).sort((a, b) => b.s - a.s);
  for (const x of list.slice(0, maxStarts)) {
    const r = climb(x.c, inv, ctx, { maxSteps });
    if (r.score >= 1) return r;
  }
  return null;
}
