// 用 Node 單獨跑一場，印出過程。
// 用法：node src/rules/cli.js [對手編號 1-7] [種子]
import { Rng } from './rng.js';
import { makePart, partName } from './items.js';
import { derive } from './stats.js';
import { simulate } from './battle.js';
import { OPPONENTS, buildEnemy } from './opponents.js';
import { CHIPS } from './data.js';

const k = Math.max(1, Math.min(7, +(process.argv[2] || 1))) - 1;
const seed = +(process.argv[3] || 1);
const rng = new Rng(seed);
const loadout = {
  right: makePart(rng, 'hammer', 'q2'), left: makePart(rng, 'shield', 'q2'),
  body: makePart(rng, 'light', 'q2'), core: makePart(rng, 'diesel', 'q2'),
};
const program = [
  { chip: 'ram', timing: 'combo' }, { chip: 'vital', timing: 'stunned' },
  { chip: 'barrier', timing: 'always' }, { chip: 'repair', timing: 'hurt70' },
];
const d = derive(loadout, { one: 60, dual: 60, two: 60, module: 60 });
const enemy = buildEnemy(OPPONENTS[k], k === OPPONENTS.length - 1 ? { prep: 'stun' } : {}); // 這套配置靠敲暈，冠軍會針對它改裝
console.log('我方：' + Object.values(loadout).filter(Boolean).map(partName).join('、'));
console.log('對手：' + enemy.name + '　耐久 ' + enemy.hp);
console.log('我方耐久 ' + d.hp + '　電量 ' + d.mp + '　命中 ' + d.hands[0].acc.toFixed(1) + '　物理減傷 ' + (d.pmit * 100).toFixed(1) + '%');
const r = simulate({ d, program, enemy, seed });
for (const e of r.events) {
  const tt = (e.t / 100).toFixed(1).padStart(5) + '  ';
  if (e.k === 'hit') console.log(tt + (e.who === 'p' ? '我 ' : '敵 ') + e.src + ' ' + e.kind + ' ' + e.dmg + (e.crit ? ' 暴擊' + e.crit : ''));
  else if (e.k === 'act' && e.chip) console.log(tt + '我 使用 ' + CHIPS[e.chip].name);
  else if (['dot', 'explode', 'charge', 'interrupt', 'phase', 'ko', 'heal', 'timeout', 'revive', 'status', 'pstatus'].includes(e.k)) console.log(tt + JSON.stringify(e));
}
console.log('結果：' + (r.winner === 'player' ? '贏' : '輸') + '（' + r.time.toFixed(1) + ' 回合）');
