#!/usr/bin/env node
// 不開遊戲、只看數字的入口。
//   node src/rules/cli.js stats --level 20 --q 4 --weapon Katana
//   node src/rules/cli.js item  --level 20 --q 5 --tpl Katana
//   node src/rules/cli.js hit   --level 20 --cls Giant --defense 20
//   node src/rules/cli.js drops --tier 3 --n 10000
//   node src/rules/cli.js exp
import { pathToFileURL } from 'node:url';
import * as R from './index.js';

const [cmd = 'help', ...rest] = process.argv.slice(2);
const arg = {};
for (let i = 0; i < rest.length; i += 2) arg[rest[i].replace(/^--/, '')] = rest[i + 1];
const num = (k, d) => (arg[k] === undefined ? d : Number(arg[k]));
const rng = R.makeRng(num('seed', 1));
const pct = (v) => `${(v * 100).toFixed(1)}%`;

/** 某等級、整套同品質的樣本角色。 */
export function sampleCharacter(level, q, weapon = 'Shortsword', dice = rng) {
  const c = R.newCharacter();
  if (level > 1) R.gainExp(c, R.totalExpAt(level));
  for (const k of Object.keys(c.prof)) c.prof[k] = level * 0.9;
  const two = R.TEMPLATES[weapon].cat === 'twoHand';
  const set = {
    main: weapon, off: two ? null : 'Buckler', head: 'Leather Helmet', body: 'Plate Cuirass',
    hands: 'Leather Gauntlets', legs: 'Plate Greaves', feet: 'Leather Boots',
  };
  for (const [slot, tpl] of Object.entries(set)) if (tpl) c.equip[slot] = R.makeItem({ rng: dice, level, q, tpl });
  return c;
}

function printItem(it) {
  const s = R.itemStats(it);
  console.log(`${R.QUALITIES[it.q].name} ${R.itemName(it)}  Lv.${it.lvl}  平均骰 ${R.averageRoll(it).toFixed(0)}`);
  for (const l of s.lines) console.log(`  ${l.key.padEnd(8)} ${l.value.toFixed(3).padStart(9)}   骰 ${l.roll}/200`);
}

function printStrike(r) {
  for (const s of r.steps) {
    const f = s.k === 'mit' ? `×${(1 - s.p).toFixed(3)}` : s.f !== undefined ? `×${s.f.toFixed(3)}` : '';
    console.log(`  ${s.label.padEnd(10, '　')} ${f.padStart(8)}  → ${s.v.toFixed(1)}`);
  }
  console.log(`  結果：${r.outcome}  ${r.total}`);
}

const commands = {
  help() {
    console.log('用法：node src/rules/cli.js <stats|item|hit|drops|exp> [--level N] [--q 0-7] [--tpl 模板] [--weapon 模板] [--seed N]');
  },
  stats() {
    const c = sampleCharacter(num('level', 10), num('q', 3), arg.weapon);
    const { s, atk, def } = R.power(c);
    console.log(`Lv.${c.level}`, c.attrs);
    console.log(`攻擊基礎傷害 ${s.adb.toFixed(1)}（屬性 ${s.attrPart.toFixed(1)}、熟練 ${s.profPart.toFixed(1)}、裝備 ${s.gearPart.toFixed(1)}）`);
    console.log(`命中 ${s.acc.toFixed(1)}  爆擊 ${pct(s.crit1)} / 續段 ${pct(s.crit2)}  爆傷 +${pct(s.critDmg)}  出手 ${s.swing.toFixed(2)} 秒`);
    console.log(`生命 ${s.maxHp}  物減 ${pct(s.phys)}  魔減 ${pct(s.mag)}  格擋 ${s.block.toFixed(0)}  招架 ${s.parry.toFixed(0)}  閃避 ${s.evade.toFixed(0)}  抵抗 ${s.resist.toFixed(0)}  負重 ${s.burden.toFixed(0)}`);
    console.log(`期望攻擊 ${atk.toFixed(0)}  期望防禦 ${def.toFixed(0)}`);
  },
  item() { printItem(R.makeItem({ rng, level: num('level', 10), q: num('q', 4), tpl: arg.tpl ?? 'Shortsword' })); },
  hit() {
    const L = num('level', 20);
    const s = R.deriveStats(sampleCharacter(L, num('q', 3), arg.weapon));
    const m = R.deriveMonster({ cls: arg.cls ?? 'Beast', defense: num('defense', 0) }, L);
    console.log(`玩家 → ${arg.cls ?? 'Beast'} Lv.${L}（生命 ${m.maxHp}）`);
    printStrike(R.playerStrike(s, m, { mult: num('mult', 1) }, rng));
    console.log('怪物 → 玩家');
    printStrike(R.monsterStrike(m, s, { power: num('power', 1), type: 'slash' }, rng));
  },
  drops() {
    const n = num('n', 10000), tier = num('tier', 1);
    const q = Array(8).fill(0), slot = {};
    for (let i = 0; i < n; i++) {
      const it = R.rollEquipment({ rng, tier, level: 10 });
      q[it.q]++;
      slot[R.itemSlot(it)] = (slot[R.itemSlot(it)] ?? 0) + 1;
    }
    q.forEach((v, i) => console.log(R.QUALITIES[i].name, pct(v / n)));
    console.log(Object.entries(slot).map(([k, v]) => `${R.SLOT_NAME[k]} ${pct(v / n)}`).join('  '));
  },
  exp() {
    for (const L of [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 100]) console.log(`Lv.${L}  累積 ${R.totalExpAt(L)}  下一級 ${R.expToNext(L)}`);
  },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) (commands[cmd] ?? commands.help)();
