// 勝負分析。
// 做法：把同一場戰鬥「拿掉某個因素」再跑一次（例如對手不會閃），看結果差多少，差最多的就是主因。
// 另外把玩家手上的東西各換一次，知道是不是只調程式就會贏。
// 提示只指方向（哪一格、哪一類招式），而且一定先試算過真的有用；連輸多次才給明確答案。
import { CHIPS, PARTS, TIMING, DAMAGE_TYPE, SUFFIX } from './data.js';
import { styleOf, derive } from './stats.js';
import { partName } from './items.js';
import { scoreOf, scanSingles, tryFight, solve } from './plan.js';
import { prepInfo, wayOf, mainWay } from './opponents.js';
import * as H from './hv.js';
import { T } from './tuning.js';

const pct = (x) => Math.round(x * 100) + '%';
const num = (x) => Math.round(x).toLocaleString('en-US');

// 每個原因：反事實條件、證據、方向、要跳去哪裡改
export function analyze({ cfg, inv, ctx, result, tries = 0, fresh = [] }) {
  const won = result.winner === 'player';
  const S = result.stats, d = derive(cfg.loadout, ctx.prof), E = ctx.enemy;
  const base = scoreOf(result);
  // 要是沒有這件事會怎樣：同一組骰子重打一次，記下分數
  let cf = null;
  const gain = (mods) => { cf = scoreOf(tryFight(cfg, ctx, mods, true)); return cf - base; };
  const what = (cond, score = cf) => ({ cond, win: score >= 1, left: score >= 1 ? score - 1 : -score });
  const sh = (o, ...ks) => ks.reduce((a, k) => a + (o[k] || 0), 0);
  const swings = sh(S.hits, 'hit', 'glance', 'half', 'miss', 'parry');
  const missed = sh(S.hits, 'miss', 'parry'), glanced = sh(S.hits, 'glance', 'half');
  const reasons = [];
  const add = (id, weight, r) => { if (weight > 0.04) reasons.push({ id, weight, ...r }); };

  // 打不中
  if (swings >= 5 && missed + glanced > swings * 0.3) {
    add('miss', gain({ enemyEvadeOff: true }), {
      title: '打不中', icon: 'miss', what: what('它不會閃'),
      fact: `普攻 ${swings} 下，${missed} 下完全落空，${glanced} 下只擦到`,
      hint: '留意「準星」「精密」的零件，或能「定住」它的模組。招式一定打得中', goto: 'right',
    });
  }
  // 打不穿
  const pm = H.monsterParentMit(E.end, E.agi, E.phase2 && result.events.some((e) => e.k === 'phase') ? E.phase2.physRank : E.physRank);
  if (pm > 0.35) {
    const type = d.hands[0].type, sm = E.res[type] || 0;
    add('armor', gain({ enemyArmorOff: true }), {
      title: '打不穿裝甲', icon: 'armor', what: what('它沒有那身裝甲'),
      fact: `它的裝甲擋掉 ${pct(1 - (1 - pm) * (1 - Math.max(0, sm)))} 的物理傷害` + (sm > 0 ? `，而且特別耐${DAMAGE_TYPE[type]}` : ''),
      hint: '留意鑽頭和「破甲」「削甲」，或改用不吃裝甲的漏油、漏電、元素', goto: 'program',
    });
  }
  // 有備而來：跟沒改裝的它再打一次，看這個對策害你差多少
  const P = prepInfo(E.prep);
  if (P) {
    cf = scoreOf(tryFight(cfg, { ...ctx, enemy: E.plain }, undefined, true));
    add('prep', cf - base, { title: `「${P.way}」被它防住了`, icon: 'studied', what: what('它沒有針對你改裝'), fact: prepFact(E.prep, S), hint: `別只靠這一套：${PREP_ALT[E.prep] || '換別種傷害類型的手臂，補上漏油或元素'}，再帶個撐得久的模組`, goto: 'program' });
  }
  // 傷害類型不對：它耐你的手臂，卻怕另一種
  const mine = d.hands[0].type, best = ['slash', 'pierce', 'crush'].sort((x, y) => (E.res[x] || 0) - (E.res[y] || 0))[0];
  if (mine !== 'void' && (E.res[mine] || 0) > 0 && (E.res[best] || 0) < E.res[mine]) {
    add('type', gain({ typeAs: best }) * 0.95, {
      title: '傷害類型不對', icon: 'type', what: what(`你打的是${DAMAGE_TYPE[best]}`),
      fact: `你的主手是${DAMAGE_TYPE[mine]}，它對${DAMAGE_TYPE[mine]}減傷 ${pct(E.res[mine])}` + (E.res[best] < 0 ? `，對${DAMAGE_TYPE[best]}反而更痛 ${pct(-E.res[best])}` : ''),
      hint: `留意${DAMAGE_TYPE[best]}的手臂`, goto: 'right',
    });
  }
  // 元素被抵抗
  const mod = sh(S.modHits, 'hit', 'glance', 'half', 'resist');
  if (mod >= 3 && sh(S.modHits, 'resist', 'half', 'glance') > mod * 0.45) {
    add('resist', gain({ enemyElemOff: true }) + 0.05, {
      title: '元素被抵抗', icon: 'resist', what: what('它不耐元素'),
      fact: `元素模組 ${mod} 發，${sh(S.modHits, 'resist', 'half', 'glance')} 發沒有打滿`,
      hint: '這個對手不怕元素，換別的打法，或換成它怕的元素', goto: 'program',
    });
  }
  // 酸蝕
  if (S.takenBy.acid) {
    add('acid', gain({ acidOff: true }), {
      title: '被酸蝕拖死', icon: 'acid', what: what('沒有酸蝕'),
      fact: `酸蝕總共扣掉 ${num(S.takenBy.acid)} 耐久，佔你受到傷害的 ${pct(S.takenBy.acid / S.takenTotal)}`,
      hint: '留意能洗掉酸蝕的「緊急維修」，或讓它打不到你的零件。打得越快，扣得越少', goto: 'program',
    });
  }
  // 大招
  const topSp = Object.entries(S.specialBy).sort((x, y) => y[1].dmg - x[1].dmg)[0];
  if (topSp && (S.takenBy.special || 0) > S.takenTotal * 0.3) {
    const [name, u] = topSp, magic = E.special && E.special.parent === 'magic';
    // 已經排了打斷卻沒打斷：講清楚是免疫還是壓力不夠，別再叫人做已經做了的事
    const cut = u.charge && cfg.program.find((x) => x.timing === 'charging' && ['ram', 'shock', 'mute'].includes(x.chip)), bl = (cut && S.blocked[cut.chip]) || {}, cn = cut && `「${CHIPS[cut.chip].name}」`;
    const immune = cut && bl.immune > (bl.oc || 0) + (bl.hold || 0), poor = cut && !immune && bl.oc + bl.hold > 0, armor = magic ? '，或換帶「抗魔」「抗性」的裝甲' : '';
    add('special', gain({ specialOff: true }), {
      title: `被「${name}」打垮`, icon: 'special', what: what(`它放不出「${name}」`),
      fact: `「${name}」打中 ${u.hits} 下，共 ${num(u.dmg)} 傷害` + (immune ? `；${cn}想打斷，可是它剛被敲暈過，還在免疫` : poor ? `；${cn}想打斷，可是壓力不夠（要 ${CHIPS[cut.chip].cost}）` : u.charge ? (S.interrupts ? `；你打斷過 ${S.interrupts} 次` : '；它蓄力時你一次都沒打斷') : ''),
      hint: immune ? `免疫的時候只有「封招」攔得住${armor || '，或加「防護」撐過去'}` : poor ? `別的招式排後面或少放一個，替${cn}留壓力${armor}` : u.charge ? `它蓄力時就是機會：留意能「當機」「封招」的東西，時機選「對手蓄力時」${armor}` : '留意「防護」「削弱」來撐過去，或用「封招」讓它放不出來', goto: 'program', immune,
    });
  }
  // 太脆
  const basic = S.takenBy.basic || 0;
  if (basic > S.takenTotal * 0.45 && S.endReason !== 'time') {
    const magic = E.basic.parent === 'magic';
    add('frail', gain({ enemyDmg: 0.6 }) * 0.55, {
      title: '撐不住', icon: 'frail', what: what('它每下都輕四成'),
      fact: `平均每回合被打掉 ${num(S.takenTotal / Math.max(1, S.time))} 耐久，它一下最多打 ${num(S.biggest)}`,
      hint: magic ? '它打的是元素，裝甲擋不住。留意帶「抗魔」的零件，或加「回復」' : '留意耐打的裝甲和擋板，或加「防護」「削弱」「回復」', goto: 'body',
    });
  }
  // 太慢
  if (S.endReason === 'time') {
    add('slow', 0.9, { title: '時間到', icon: 'slow', fact: `${T.maxTicks} 回合打完，它還剩 ${pct(S.enemyHp / S.enemyHpMax)} 耐久`, hint: '守得住，但打不夠痛。留意傷害高的手臂和攻擊招式', goto: 'right' });
  }
  // 沒電
  const mpBlock = Object.entries(S.blocked).reduce((a, [c, n]) => a + (CHIPS[c].kind === 'module' ? n.mp : 0), 0);
  if (mpBlock >= 4) {
    add('mp', gain({ mpFree: true }), {
      title: '電量用光', icon: 'mp', what: what('電量用不完'), fact: `電量 ${d.mp}，有 ${mpBlock} 次想用模組卻沒電`,
      hint: '少放幾個模組，或換電量多、干擾低的零件（重的零件會讓模組更耗電）', goto: 'program',
    });
  }

  // 招式排錯：只動程式，看能好多少
  const singles = won ? [] : scanSingles(cfg, inv, ctx);
  const byProgram = (x) => x.kind === 'timing' || x.kind === 'order' || x.kind === 'drop';
  const prog = singles.filter((x) => x.kind === 'timing' || x.kind === 'order'), cut = singles.find((x) => x.kind === 'drop' && CHIPS[x.chip].speed > 0.5);
  const bestProg = prog[0];
  const wasted = programFacts(cfg, S);
  // 放太多：拿掉一個反而更好
  if (cut && (cut.score >= 1 || cut.score > base + 0.12)) {
    const mod = CHIPS[cut.chip].kind === 'module', n = moduleTurns(S), f = wasted[0], many = n >= 0.25 * (n + S.basics); // 佔掉四分之一以上的出手才叫放太多
    const less = mod && !many ? compareFights(fightSummary(result), fightSummary(tryFight(cut.cfg, ctx))).filter((q) => q.good).slice(0, 2).map((q) => `${q.name} ${q.from} → ${q.to}`) : [];
    add('clutter', (cut.score - base) * (cut.score >= 1 ? 1 : 0.8), {
      title: !mod ? '招式互相搶壓力' : many ? '模組放太多' : '有一個模組幫了倒忙', icon: 'clutter', what: what(`少放一個${mod ? '模組' : '招式'}`, cut.score),
      fact: less.length ? `少放它，${less.join('，')}` : mod ? `${n} 次出手都在放模組，普攻只有 ${S.basics} 下` + (f && f.short ? `，「${f.short}」存不到壓力` : '') : f ? f.text : `招式把壓力花光了，普攻只有 ${S.basics} 下`,
      hint: less.length ? '看「過程」每個模組放在什麼時候，挑一個拿掉或換掉' : `有一個${mod ? '模組佔掉出手' : '招式吃掉壓力'}又沒幫上忙。看「過程」是誰，拿掉或換掉它`, goto: 'program',
    });
    if (f) wasted.shift();
  }
  if (bestProg && (bestProg.score >= 1 || bestProg.score > base + 0.03 || (wasted[0] && wasted[0].rank >= 9))) { // 重排沒有幫助就不列，免得白試
    const w = bestProg.score - base;
    const f = wasted[0], left = S.enemyHp / S.enemyHpMax, near = !f && bestProg.score >= 1 && left <= 0.15; // 招式都有發揮、只差一點：別說成排錯
    add('program', w * (bestProg.score >= 1 ? 1.25 : 0.9) + (f ? 0.05 : 0), {
      title: near ? '就差一點' : '招式排得不對', icon: near ? 'close' : 'program', what: what('只重排程式、零件都不換', bestProg.score),
      fact: f ? f.text : near ? `它只剩 ${pct(left)} 耐久。招式都有用上，換個時機或順序就夠` : '招式都有用上，順序或時機可以更好',
      hint: '試試別的順序或時機', goto: 'program', line: f ? f.index : undefined,
    });
  }
  // 拿掉哪個因素都差不多：沒有單一主因，純粹是先倒下的那個。講還差幾回合
  if (!won && !reasons.length) {
    const left = S.enemyHp / S.enemyHpMax, more = Math.max(1, Math.ceil(S.enemyHp / Math.max(1, S.dealtTotal / Math.max(1, S.time))));
    reasons.push({ id: 'close', weight: 0.01, title: left <= 0.2 ? '就差一點' : '打不夠快，也撐不夠久', icon: 'close', fact: `它還剩 ${pct(left)} 耐久。照你這場的速度，再撐 ${more} 回合就能打倒它`, hint: '留意更痛的手臂，或能多撐幾回合的「防護」「削弱」「回復」', goto: 'program' });
  }
  // 每個原因都找找看：玩家手上有沒有對得上、而且試算過真的有用的改法。有就指過去
  if (singles.length) {
    const useful = singles.filter((x) => x.score >= 1 || x.score > base + 0.08), now = preview(cfg, ctx.prof, E);
    for (const r of reasons) {
      if (r.id === 'clutter') { r.sure = true; r.weight += cut.score >= 1 ? 0.35 : 0.1; continue; }
      const calm = r.immune && stuns(cfg.loadout.right) && useful.find((y) => y.slot === 'right' && !stuns(y.part) && tryFight(y.cfg, ctx, undefined, true).stats.interrupts > S.interrupts); // 手臂自己一直敲暈，害打斷用的招式遇到免疫
      const about = r.id === 'program' && r.line !== undefined ? cfg.program[r.line].chip : null, L = r.id === 'close' ? singles.filter((y) => y.score > base + 0.03) : useful.filter((y) => relevant(r.id, y, now, ctx));
      const x = calm || (about && L.find((y) => y.score >= 1 && linked(about, r.fact, y))) || L[0]; // 原因講的是哪個招式，建議就盡量講同一個
      if (!x) continue;
      r.weight += x.score >= 1 ? 0.35 : 0.1;
      r.own = { hint: r.hint, goto: r.goto, line: r.line, sure: false };
      Object.assign(r, pointer(r.id, x, fresh, now, cfg, ctx));
      if (about && !linked(about, r.fact, x)) r.hint = `「${CHIPS[x.chip].name}」換個${x.kind === 'timing' ? '時機' : '位置'}幫助更大，先試這個`;
      if (calm) r.hint = `你的「${PARTS[cfg.loadout.right.base].name}」一直把它敲到免疫，輪到大招反而打不斷。換一隻不會敲暈的手臂試試`;
    }
    reasons.sort((a, b) => b.weight - a.weight);
    const has = new Set(singles.filter((x) => x.kind === 'part').map((x) => x.slot)); // 那一格沒東西可換，就別叫人去換
    for (const r of reasons) if (!r.sure && r.goto !== 'program' && !has.has(r.goto)) r.goto = 'program';
    const top = reasons[0]; // 主因沒有對得上的改法，但別的地方改了會贏：也講出來
    if (top && !top.sure && useful[0] && useful[0].score >= 1) { Object.assign(top, pointer('any', useful[0], fresh, now, cfg, ctx)); if (top.id === 'prep') top.hint = '不換打法也行：' + top.hint; }
  }
  reasons.sort((a, b) => b.weight - a.weight);
  const said = new Set(); // 兩個原因指向同一個改法：第二個改講它自己的方向
  for (const r of reasons) { if (said.has(r.hint) && r.own) Object.assign(r, r.own); said.add(r.hint); delete r.own; }

  const winners = singles.filter((x) => x.score >= 1);
  let coach = null, coachWhy = null, plan = null;
  if (!won && tries >= 2) {
    if (winners.length) { const x = (reasons[0].id === 'program' && winners.find(byProgram)) || winners[0]; coach = [describeChange(x, cfg)]; plan = x.cfg; } // 建議要跟講出來的原因一致
    else { const s = solve(cfg, inv, ctx, { maxStarts: 6, maxSteps: 5 }); if (s) { coach = describePlan(cfg, s.cfg); plan = s.cfg; } }
    if (plan) coachWhy = compareFights(fightSummary(result), fightSummary(tryFight(plan, ctx))).filter((x) => x.good).slice(0, 2).map((x) => `${x.name} ${x.from} → ${x.to}`).join('，') || null; // 為什麼會贏：拿試算那場的數字比
  }
  return {
    won, reasons: reasons.slice(0, 3), fixable: winners.length > 0,
    fixByProgram: winners.some(byProgram),
    coach, coachWhy, sources: damageSources(S), taken: takenSources(S), highlights: won ? highlights(S, E.prep) : [], uses: usesTable(cfg, S),
    tip: won ? winTip(cfg, ctx, S, base) : null,
  };
}

// 對手的改裝擋掉了什麼
const PREP_ALT = { stun: '補上漏油、元素或更痛的手臂', blind: '補上「連環快打」、漏油或元素', heavy: '換出手快的手臂多打幾下，補上漏油或元素', leak: '補上直接打得痛的招式或元素' };
function prepFact(prep, S) {
  const u = (c) => S.uses[c], late = (c, w) => (u(c) && u(c).good < u(c).n ? `，「${CHIPS[c].name}」${u(c).n} 次只有 ${u(c).good} 次${w}` : '');
  if (prep === 'stun') return `它套了避震圈，整場只當機 ${S.stuns} 次` + late('vital', '打在當機的時候');
  if (prep === 'blind') return `它裝了雨刷，鏡頭 ${T.prepBlind} 回合就刷乾淨` + late('snip', '趕上');
  if (prep === 'heavy') return S.capped ? `它掛了輪胎，你有 ${S.capped} 下打到上限，少了 ${num(S.cappedLost)} 傷害` : '它掛了輪胎，一下最多只能打這麼痛';
  if (prep === 'leak') return `它纏滿膠帶，漏油和漏電整場只扣掉 ${num((S.dealt.bleed || 0) + (S.dealt.poison || 0))}`;
  return `它多鎖了一片護板，${DAMAGE_TYPE[prep]}傷害又被多擋 ${pct(T.prepRes)}`;
}

// 贏了也有得進步：講哪個招式沒發揮；只動時機或順序、試算過真的更好，才多給一個方向
const PAIR = { vital: ['ram', 'shock'], snip: ['spray'], shock: ['rend'], dismantle: ['vital'] }; // 要靠誰先鋪路
const linked = (chip, text, y) => y.chip === chip || (PAIR[chip] || []).includes(y.chip) || text.includes(CHIPS[y.chip].name); // 這個改法跟講到的招式有沒有關係
function winTip(cfg, ctx, S, base) {
  const f = programFacts(cfg, S)[0]; if (!f) return null;
  const L = scanSingles(cfg, { parts: [], chips: [] }, ctx).filter((y) => (y.kind === 'timing' || y.kind === 'order') && y.score > base + 0.03);
  const near = (y) => linked(cfg.program[f.index].chip, f.text, y), x = L.find(near) || L[0];
  if (!x) return f.partly ? null : f; // 有接上、也沒有更好的排法：就別說還可以更好
  return { ...f, more: `${near(x) ? '' : '另外，'}「${CHIPS[x.chip].name}」換個${x.kind === 'timing' ? '時機' : '位置'}會更好（試算過）` };
}

const stuns = (p) => !!p && PARTS[p.base].proc === 'stun';
// 這個改法跟這個原因有沒有關係
const FOR = {
  miss: ['glue', 'elec', 'ram', 'spray', 'snip', 'flurry', 'cleave', 'rend', 'vital', 'fire', 'cold', 'wind'],
  armor: ['loosen', 'rend', 'fire', 'cold', 'wind', 'elec', 'vital', 'cleave', 'dismantle'],
  prep: ['flurry', 'cleave', 'rend', 'vital', 'snip', 'dismantle', 'fire', 'cold', 'wind', 'elec', 'frenzy', 'overclock', 'loosen'],
  acid: ['patch', 'repair'], special: ['mute', 'ram', 'shock', 'barrier', 'jam', 'backup', 'patch'],
  frail: ['barrier', 'repair', 'patch', 'jam', 'cold', 'fire', 'wind', 'spray', 'backup', 'ram', 'shock'],
  slow: ['frenzy', 'overclock', 'cleave', 'vital', 'snip', 'flurry', 'dismantle', 'fire', 'cold', 'wind', 'elec'], resist: ['vital', 'snip', 'flurry', 'cleave', 'dismantle', 'frenzy', 'overclock'], mp: [], type: [],
};
function relevant(id, x, now, ctx) {
  if (id === 'program') return x.kind === 'timing' || x.kind === 'order';
  if (id === 'clutter') return false; // 它自己就是試算出來的
  if (id === 'prep') { // 換一套打法，或把被防住的那套改掉。裝甲、護盾那些交給別的原因講
    const same = wayOf(x.chip) === ctx.enemy.prep;
    return x.kind === 'part' ? PARTS[x.part.base].slot === 'arm' : x.kind === 'add' || x.kind === 'swap' ? !same && FOR.prep.includes(x.chip) : same;
  }
  if (x.kind === 'add' || x.kind === 'swap') return (FOR[id] || []).includes(x.chip) || (id === 'special' && x.timing === 'charging');
  if (x.kind === 'timing') return id === 'special' && x.to === 'charging';
  if (x.kind === 'drop') return id === 'mp';
  if (x.kind !== 'part') return false;
  const v = preview(x.cfg, ctx.prof, ctx.enemy), live = (p) => p.hp / Math.max(1, p.foe), arm = x.slot === 'right' && v.d.hands[0];
  switch (id) {
    case 'miss': return v.hit > now.hit + 0.03;
    case 'type': return !!arm && (arm.type === 'void' ? 0 : ctx.enemy.res[arm.type] || 0) < (ctx.enemy.res[now.d.hands[0].type] || 0);
    case 'armor': return (!!arm && arm.proc === 'pa') || v.dps > now.dps * 1.1;
    case 'acid': return live(v) > live(now) * 1.08 || v.dps > now.dps * 1.1;
    case 'special': return live(v) > live(now) * 1.08 || (!!arm && arm.proc === 'stun');
    case 'frail': return live(v) > live(now) * 1.08;
    case 'mp': return v.mp > now.mp * 1.1;
    case 'slow': case 'resist': return v.dps > now.dps * 1.08;
    default: return false;
  }
}
// 這件零件好在哪。工坊的數字看不出來的（例如會敲暈），一定要講，不然玩家會覺得它比較差
function virtue(x, now, cfg, ctx) {
  const v = preview(x.cfg, ctx.prof, ctx.enemy), live = (p) => p.hp / Math.max(1, p.foe), arm = x.slot === 'right' || x.slot === 'left', L = cfg.loadout;
  if (v.dps > now.dps * 1.06) return arm ? '更痛的' : '能讓你打得更痛的';
  if (arm && v.hit > now.hit + 0.04) return '更準的';
  if (live(v) > live(now) * 1.06) return arm ? '更能擋的' : '更耐打的';
  const proc = PARTS[x.part.base].proc, had = [L.right, L.left].some((p) => p && PARTS[p.base].proc === proc);
  if (proc && !had) return { stun: '能把它敲到當機的', pa: '會鑽破裝甲的', bleed: '會讓它漏油的' }[proc];
  return v.speed > now.speed * 1.04 ? '出手更快的' : v.mp > now.mp * 1.08 ? '電量更多的' : v.mod > now.mod * 1.08 ? '模組更強的' : '更適合打它的';
}
// 指方向：說出在哪一格、哪一類，留給玩家自己挑
function pointer(id, x, fresh, now, cfg, ctx) {
  const c = x.chip && CHIPS[x.chip];
  if (x.part && fresh.includes(x.part.id)) return { goto: x.slot, line: undefined, hint: `剛拿到的「${partName(x.part)}」正好用得上`, sure: true };
  if ((x.kind === 'add' || x.kind === 'swap') && fresh.includes(x.chip)) return { goto: 'program', line: undefined, hint: `剛拿到的「${c.name}」正好用得上` + (x.kind === 'swap' ? '，換掉一行放進去' : ''), sure: true };
  if (x.kind === 'part') {
    const n = { right: '右手武器', left: '左手裝備', body: '裝甲', core: '核心' }[x.slot], arm = x.slot === 'right' || x.slot === 'left', harm = `你手上有${arm ? '更痛的' : '能讓你打得更痛的'}${n}`;
    const say = { miss: `你手上有${arm ? '更準的' : '能讓你打得更準的'}${n}`, type: '你手上就有它比較怕的手臂', armor: arm ? `你手上有更會對付裝甲的${n}` : harm, acid: `你手上有別的${n}，能少挨幾下或更快打倒它`, special: stuns(x.part) && !stuns(cfg.loadout[x.slot]) ? `你手上有能把它敲到當機的${n}，可以打斷這一招` : `你手上有別的${n}，更應付得了這一招`, frail: `你手上有${arm ? '更能擋的' : '更耐打的'}${n}`, slow: harm, resist: harm, mp: `你手上有電量更多的${n}`, prep: `你手上有${virtue(x, now, cfg, ctx)}${n}，換上去就不必只靠那一套` };
    return { goto: x.slot, line: undefined, hint: say[id] || `你手上有${virtue(x, now, cfg, ctx)}${n}，這場更合適`, sure: true };
  }
  const kind = c.kind === 'skill' ? '招式' : '模組';
  const hint = x.kind === 'timing' ? `「${c.name}」換個時機試試` : x.kind === 'order' ? `「${c.name}」換個位置試試` : x.kind === 'drop' ? (id === 'prep' ? `「${c.name}」已經被它防住了，拿掉或換掉試試` : `有一個${kind}沒幫上忙，拿掉或換掉試試`) : `還沒用的${kind}裡，有一個「${c.tag}」派得上用場` + (x.kind === 'swap' ? '，換掉一行放進去' : '');
  return { goto: 'program', line: x.kind === 'timing' || x.kind === 'order' ? x.index : undefined, hint, sure: true };
}

// 會佔掉一次出手的模組，一共放了幾次
const moduleTurns = (S) => Object.entries(S.uses).reduce((a, [c, u]) => a + (CHIPS[c].kind === 'module' && CHIPS[c].speed > 0.5 ? u.n : 0), 0);

// 從統計裡找出浪費掉的招式
export function programFacts(cfg, S) {
  const out = [], style = styleOf(cfg.loadout);
  const mods = moduleTurns(S);
  const good = (u, where, tail) => (u.good ? `用了 ${u.n} 次，只有 ${u.good} 次${where}` : `用了 ${u.n} 次，沒有一次${where}`) + tail;
  cfg.program.forEach((s, index) => {
    const c = CHIPS[s.chip], u = S.uses[s.chip], b = S.blocked[s.chip] || { oc: 0, cd: 0, hold: 0, mp: 0, immune: 0 };
    const n = u ? u.n : 0, say = (rank, text, short) => out.push({ index, rank, text: `「${c.name}」${text}`, short, partly: !!(u && (s.chip === 'vital' ? n : u.good)) });
    if (s.chip === 'vital' && s.timing === 'stunned' && S.stuns > n && b.oc) return say(8, n ? `只接上 ${n} 次：它當機了 ${S.stuns} 次，可是常常壓力不夠（要 ${c.cost}）` : `一次都沒接上：它當機了 ${S.stuns} 次，每次都壓力不夠（要 ${c.cost}）`);
    if (c.kind === 'skill' && c.style !== style) return say(9, `要${{ one: '單手', dual: '雙持', two: '雙臂' }[c.style]}才能用，這場一次都沒動`);
    if (u) {
      if (s.chip === 'vital' && u.good < u.n) say(8, good(u, '打在當機的對手身上', '（威力差五倍）'));
      else if (s.chip === 'snip' && u.good < u.n) say(8, good(u, '打在鏡頭被遮的對手身上', '（威力差一倍）'));
      else if (s.chip === 'shock' && u.good < u.n) say(7, good(u, '趕上對手破甲', '，沒破甲就震不到當機'));
      else if (s.chip === 'dismantle' && u.good < u.n) say(6, good(u, '是在對手漏油又快倒的時候', '，沒辦法直接拆掉'));
      return;
    }
    if (c.kind === 'module') { if (b.mp) say(5, `一次都沒用到：電量不夠`); return; }
    if (b.immune > b.oc + b.hold) say(7, '一次都沒用到：輪到它的時候，對手剛被敲暈過，還在免疫');
    else if (b.hold > b.oc) say(7, '一次都沒用到：上面的招式先把壓力用掉了');
    else if (b.oc) {
      const eater = cfg.program.slice(0, index).find((x) => CHIPS[x.chip].kind === 'skill' && S.uses[x.chip] && S.uses[x.chip].n >= 2);
      if (mods >= S.basics * 0.8) say(7, `一次都沒用到：${mods} 次出手都在放模組，普攻只有 ${S.basics} 下，壓力存不到 ${c.cost}`, c.name);
      else if (eater) say(7, `一次都沒用到：壓力都先被上面的「${CHIPS[eater.chip].name}」用掉了`);
      else say(7, `一次都沒用到：輪到它的時候壓力不夠（要 ${c.cost}）`);
    }
    else if (s.timing !== 'always') say(6, `一次都沒用到：「${TIMING[s.timing]}」這個時機一直沒出現`);
  });
  return out.sort((a, b) => b.rank - a.rank);
}

export function describeChange(x, cfg) {
  if (x.kind === 'part') return `把${{ right: '右手', left: '左手', body: '裝甲', core: '核心' }[x.slot]}換成「${partName(x.part)}」`;
  if (x.kind === 'timing') return `「${CHIPS[x.chip].name}」的時機改成「${TIMING[x.to]}」`;
  if (x.kind === 'order') return `把「${CHIPS[x.chip].name}」移到第 ${x.to + 1} 行`;
  if (x.kind === 'drop') return `拿掉「${CHIPS[x.chip].name}」`;
  if (x.kind === 'add') return `加上「${CHIPS[x.chip].name}」，時機選「${TIMING[x.timing]}」，放在${x.index === 0 ? '最上面' : '最下面'}`;
  if (x.kind === 'swap') return `把「${CHIPS[x.out].name}」換成「${CHIPS[x.chip].name}」，時機選「${TIMING[x.timing]}」`;
  return '';
}
function describePlan(from, to) {
  const out = [];
  for (const [k, n] of [['right', '右手'], ['left', '左手'], ['body', '裝甲'], ['core', '核心']]) {
    const a = from.loadout[k], b = to.loadout[k];
    if (b && (!a || a.id !== b.id)) out.push(`${n}換成「${partName(b)}」`);
  }
  const same = JSON.stringify(from.program) === JSON.stringify(to.program);
  if (!same) out.push('程式由上往下排成：' + to.program.map((s) => `${CHIPS[s.chip].name}（${TIMING[s.timing]}）`).join(' → '));
  return out;
}

// 每場的重點數字，存起來跟下一次比
export function fightSummary(r) {
  const S = r.stats, h = S.hits, all = Object.values(h).reduce((a, b) => a + b, 0), land = all - (h.miss || 0) - (h.parry || 0), t = Math.max(1, S.time);
  const f = S.taken, foeAll = Object.values(f).reduce((a, b) => a + b, 0), foeLand = foeAll - (f.miss || 0) - (f.block || 0) - (f.parry || 0);
  return {
    won: r.winner === 'player', time: S.time, left: S.enemyHp / S.enemyHpMax, mine: S.playerHp / S.playerHpMax,
    hit: all ? land / all : null, out: S.dealtTotal / t, taken: S.takenTotal / t, foeHit: foeAll ? foeLand / foeAll : null,
    acid: (S.takenBy.acid || 0) / t, special: (S.takenBy.special || 0) / t, stops: S.interrupts, stuns: S.stuns,
  };
}
// 跟上一次打同一個對手比：挑變化最大的幾項
export function compareFights(a, b) {
  const rows = [], add = (id, name, x, y, fmt, up) => { if (x === null || y === null || x === undefined) return; const d = Math.abs(y - x) / Math.max(1e-6, Math.max(Math.abs(x), Math.abs(y))); if (d > 0.06) rows.push({ id, name, from: fmt(x), to: fmt(y), good: y > x === up, d }); };
  add('hit', '打中率', a.hit, b.hit, pct, true); add('out', '每回合輸出', a.out, b.out, num, true); add('taken', '每回合受傷', a.taken, b.taken, num, false);
  add('foeHit', '被打中率', a.foeHit, b.foeHit, pct, false);
  // 次數會跟著場次長短變：每回合的比例也往同一邊變，才算真的變好或變差
  for (const [id, name] of [['stops', '打斷次數'], ['stuns', '敲到當機']]) if ((b[id] - a[id]) * (b[id] / Math.max(1, b.time) - a[id] / Math.max(1, a.time)) > 0) add(id, name, a[id], b[id], String, true);
  if (a.acid || b.acid) add('acid', '每回合酸蝕', a.acid, b.acid, num, false);
  return rows.sort((x, y) => y.d - x.d).slice(0, 4);
}
// 兩套配置差在哪，用玩家看得懂的話列出來
export function configDiff(from, to) {
  const out = [], P = (l, k) => l[k] && l[k].id;
  for (const [k, n] of [['right', '右手'], ['left', '左手'], ['body', '裝甲'], ['core', '核心']]) if (P(from.loadout, k) !== P(to.loadout, k) && to.loadout[k] && !(k === 'left' && PARTS[to.loadout.right.base].hands === 2)) out.push({ slot: k, text: `${n}換成「${partName(to.loadout[k])}」` });
  const a = from.program, b = to.program, has = (p, c) => p.find((x) => x.chip === c), nm = (c) => `「${CHIPS[c].name}」`;
  for (const x of b) { const y = has(a, x.chip); if (!y) out.push({ slot: 'program', text: `加了${nm(x.chip)}` }); else if (y.timing !== x.timing) out.push({ slot: 'program', text: `${nm(x.chip)}改成「${TIMING[x.timing]}」` }); }
  for (const x of a) if (!has(b, x.chip)) out.push({ slot: 'program', text: `拿掉${nm(x.chip)}` });
  const ka = a.map((x) => x.chip).filter((c) => has(b, c)), kb = b.map((x) => x.chip).filter((c) => has(a, c));
  if (ka.join() !== kb.join()) { // 找出玩家搬的是哪一個：拿掉它之後兩邊順序就一樣
    const moved = ka.filter((c) => ka.filter((x) => x !== c).join() === kb.filter((x) => x !== c).join()), up = moved.find((c) => kb.indexOf(c) < ka.indexOf(c)), c = up || moved[0];
    out.push({ slot: 'program', text: c ? `${nm(c)}往${up ? '上' : '下'}移了` : '重排了招式順序' });
  }
  return out;
}

const SRC = { basic: '普攻', off: '副手', counter: '反擊', strike: '塗層附打', bleed: '漏油', poison: '漏電', explode: '引爆' };
const srcName = (k) => SRC[k] || (CHIPS[k] ? CHIPS[k].name : k);
export function damageSources(S) {
  return Object.entries(S.dealt).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ id: k, name: srcName(k), dmg: v, share: v / Math.max(1, S.dealtTotal) }));
}
function takenSources(S) {
  const names = { basic: '普通攻擊', special: '特殊招式', acid: '酸蝕' };
  return Object.entries(S.takenBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ id: k, name: names[k] || k, dmg: v, share: v / Math.max(1, S.takenTotal) }));
}
function usesTable(cfg, S) {
  return cfg.program.map((s) => ({ chip: s.chip, timing: s.timing, n: S.uses[s.chip] ? S.uses[s.chip].n : 0, good: S.uses[s.chip] ? S.uses[s.chip].good : 0, dmg: S.uses[s.chip] ? S.uses[s.chip].dmg : 0, blocked: S.blocked[s.chip] || null }));
}

// 贏的時候說清楚是什麼立了功
function highlights(S, prep) {
  const out = [], P = prepInfo(prep);
  if (P) out.push({ id: 'prep', title: `它專程來防你的「${P.way}」，你${mainWay(S.dealt, {}) === prep ? '照樣' : '換個打法'}打贏了`, w: 1 });
  const top = damageSources(S)[0];
  if (top) out.push({ id: 'top', title: `${top.name}打出 ${pct(top.share)} 的傷害`, w: top.share });
  const u = S.uses;
  if (u.vital && u.vital.good) out.push({ id: 'combo', title: `敲暈後的弱點重擊命中 ${u.vital.good} 次`, w: 0.6 });
  if (u.snip && u.snip.good) out.push({ id: 'combo', title: `遮住鏡頭後剪線 ${u.snip.good} 次`, w: 0.6 });
  if (S.interrupts) out.push({ id: 'interrupt', title: `打斷對手的大招 ${S.interrupts} 次`, w: 0.8 });
  if (S.counters >= 3) out.push({ id: 'counter', title: `擋下攻擊後反擊 ${S.counters} 次`, w: 0.45 });
  if (S.explosions >= 2) out.push({ id: 'explode', title: `元素引爆 ${S.explosions} 次`, w: 0.55 });
  if (S.healed > S.playerHpMax * 0.4) out.push({ id: 'heal', title: `一共修回 ${num(S.healed)} 耐久`, w: 0.5 });
  if (S.revived) out.push({ id: 'revive', title: '備用電池救回一命', w: 0.9 });
  const taken = S.taken, all = Object.values(taken).reduce((a, b) => a + b, 0), dodged = (taken.miss || 0) + (taken.block || 0) + (taken.parry || 0);
  if (all >= 6 && dodged / all > 0.3) out.push({ id: 'dodge', title: `對手 ${all} 下攻擊，${dodged} 下完全沒打到`, w: 0.5 });
  return out.sort((a, b) => b.w - a.w).slice(0, 3);
}

// 命中、傷害、承受：對著指定對手算出來的期望值，給工坊比較用
export function preview(cfg, prof, enemy) {
  const d = derive(cfg.loadout, prof), h = d.hands[0];
  const hit = 1 - H.evadeChance(h.acc, enemy.evade) / 100;
  const par = 1 - (enemy.parry > 0 ? H.interceptChance(h.acc, enemy.parry) / 100 : 0);
  const pmit = H.monsterParentMit(enemy.end, enemy.agi, enemy.physRank);
  const sm = h.type === 'void' ? 0 : enemy.res[h.type] || 0;
  const c1 = H.critFirst(h.acc) / 100;
  const crit = 1 + c1 * (0.5 + d.critDmg);
  // 一下的傷害＝武器本身＋塗層附打，兩邊各吃各的抗性
  const one = (x) => x.phys * (1 - pmit) * (1 - (x.type === 'void' ? 0 : enemy.res[x.type] || 0) + (x.strike ? x.strike.frac * (1 - (enemy.res[x.strike.elem] || 0)) : 0));
  let per = one(h);
  if (d.hands[1]) per += one(d.hands[1]);
  const b = enemy.basic, magic = b.parent === 'magic';
  const foeHit = 1 - H.evadeChance(enemy.acc, d.evade) / 100;
  const foeBlock = 1 - (d.block > 0 ? H.interceptChance(enemy.acc, d.block) / 100 : 0);
  const foeParry = magic ? 1 : 1 - H.interceptChance(enemy.acc, d.parry) / 100;
  let raw = enemy.phys * (magic ? enemy.magic : 1) * (b.mult || 1) * foeHit * foeBlock * foeParry * (1 - (magic ? d.mmit : d.pmit)) * (1 - (d.res[b.type] || 0));
  if (magic) { const pr = H.interceptChance(enemy.acc, d.resist) / 100; raw *= Math.pow(1 - pr, 3) + 1.5 * pr * (1 - pr) ** 2 + 0.75 * pr * pr * (1 - pr) + 0.1 * pr ** 3; }
  return {
    d, hit: hit * par, dmg: per, dps: (per * hit * par * crit * 100) / d.units, foe: raw, hp: d.hp, mp: d.mp, speed: 100 / d.units, sm, pmit,
    mod: d.magBase * (1 - H.evadeChance(d.magAcc, enemy.evade) / 200) * (1 - enemy.mm),
  };
}
export const suffixName = (id) => (id ? SUFFIX[id].name : '');
export const slotOfPart = (p) => PARTS[p.base].slot;
