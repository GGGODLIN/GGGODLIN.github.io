// 打完一場要算的全部東西：勝負、原因、跟上次比、獎品。
// 畫面端丟給背景執行緒做，Node 也能直接呼叫。
import { settle, configOf, inventoryOf, contextOf, loadoutOf, fight, signature } from './season.js';
import { analyze, compareFights, configDiff, fightSummary } from './analysis.js';
import { tryFight } from './plan.js';

// 輸了又拿了補給：用新的庫存重看一次剛才那場，才知道剛拿的東西用不用得上
export function refreshReasons(before, state) {
  const ctx = contextOf(before), r = analyze({ cfg: configOf(before), inv: inventoryOf(state), ctx, result: fight(before), tries: state.losses[before.stage], fresh: state.fresh });
  return { reasons: r.reasons, coach: r.coach, coachWhy: r.coachWhy };
}

export function resolveFight(s, result = fight(s)) {
  const cfg = configOf(s), prev = s.last;
  const out = settle(s, result);
  const report = analyze({ cfg, inv: inventoryOf(s), ctx: contextOf(s), result, tries: out.state.losses[s.stage] });
  let versus = null;
  if (prev && (prev.won || prev.stage === s.stage)) { // 跟誰比：剛輸過同一個對手，就比上一次
    const old = { loadout: loadoutOf(s, prev.equip), program: prev.program }, sum = fightSummary(result), first = prev.won;
    // 第一次遇到這個對手，就拿上一場的配置試算這一場。調整真的改變了勝負才講：贏是因為調對了，或輸是因為改壞了
    const from = !first ? prev.sum : prev.sig !== signature(s) ? fightSummary(tryFight(old, contextOf(s))) : null;
    if (from && (!first || (from.left > 0) === out.won)) versus = { first, changes: configDiff(old, cfg), rows: compareFights(from, sum), left: [from.left, sum.left], mine: [from.mine, sum.mine], losses: s.losses[s.stage] };
  }
  return { state: out.state, gains: out.gains, won: out.won, report, versus };
}
