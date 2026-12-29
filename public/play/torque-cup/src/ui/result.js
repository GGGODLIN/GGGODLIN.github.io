// 打完的結果：為什麼輸贏、跟上次比有沒有效、過程、每一下怎麼算出來的。
import { h, icon, fill, num, pct, hideTip } from './dom.js';
import { chipIcon } from './shop.js';
import { SLOT, timingText } from './text.js';
import { chart, bars } from './charts.js';
import { fightLog } from './log.js';
import { CHIPS } from '../rules/data.js';
import { T } from '../rules/tuning.js';

const TABS = [['why', '重點'], ['flow', '過程'], ['log', '每一下']];
export const gotoText = (r) => (r.goto === 'program' ? '去改程式' : `去換${SLOT[r.goto]}`);

export class Result {
  // o：{ out, result, def, final, next(goto), replay() }
  constructor(app, o) { this.app = app; this.o = o; this.tab = 'why'; this.showCoach = false; this.el = h('main.result'); this.render(); }
  destroy() { hideTip(); }
  render() {
    const { out, result, def } = this.o, S = result.stats, won = out.won;
    this.body = h('div.sc', { role: 'tabpanel' });
    this.tabsEl = h('div.tabs', { role: 'tablist' }, TABS.map(([id, name]) => h('button', { role: 'tab', 'aria-selected': String(id === this.tab), onclick: () => { this.tab = id; this.app.sfx('ui'); this.tabsEl.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(TABS[i][0] === id))); this.show(); } }, name)));
    const small = won ? `打了 ${Math.ceil(S.time)} 回合，你還剩 ${pct(S.playerHp / S.playerHpMax)}` : S.endReason === 'time' ? `${T.maxTicks} 回合時間到，它還剩 ${pct(S.enemyHp / S.enemyHpMax)}` : `撐了 ${Math.ceil(S.time)} 回合，它還剩 ${pct(S.enemyHp / S.enemyHpMax)}`;
    fill(this.el, h('section.panel.res', { cls: won ? 'won' : '' }, h('header', h('div.stampw.hv', won ? '打贏了！' : '輸了'), h('p', h('span.q', `「${won ? def.win : def.lose}」`), h('br'), h('small', small)), this.tabsEl), this.body, this.footer()));
    this.show();
  }
  footer() {
    const { out, final } = this.o, won = out.won, p = out.state.pending, g = Object.entries(out.gains), name = { one: '單手', dual: '雙持', two: '雙臂', module: '模組' };
    return h('footer', h('span.gain', '熟練度　', g.map(([k, [, b]], i) => [i ? '、' : '', name[k], ' ', h('b', `+${T.profGain}`), `（${b}）`])), h('button.btn', { onclick: () => this.o.replay() }, icon('again'), '再看一次'), h('button.btn.main', { onclick: () => this.o.next(null) }, won ? (final ? '領獎盃' : '挑獎品') : p ? '挑一個補給' : '回工坊調整', icon('arrow')));
  }
  show() { hideTip(); this.body.scrollTop = 0; this.body.classList.toggle('tight', this.tab === 'why' && this.o.out.won && !!(this.o.out.report.tip || this.o.out.versus)); // 有比較欄或「還可以更好」時排緊一點，讓它們不用捲就看得到
     fill(this.body, this.tab === 'why' ? this.why() : this.tab === 'flow' ? this.flow() : fightLog(this.o.result, this.o.def)); }

  // ---------- 重點 ----------
  versus() {
    const { versus: V, won } = this.o.out; if (!V) return null; const [a, b] = V.left, closer = b < a - 0.005, same = Math.abs(a - b) <= 0.005, up = won || closer; // 先列跟結論同一邊的數字
    const head = won ? '你調對了！' : V.first ? '這次的調整幫了倒忙' : !V.changes.length ? '配置沒變，結果也差不多' : closer ? '比上次更接近了' : same ? '跟上次差不多' : '這次的改法沒有比較好';
    if (!won && !V.changes.length) return h('div.vsbox', h('div.sec-h', head, h('small', `它剩下的耐久 ${pct(a)} → ${pct(b)}。換個零件或改一行程式，才會真的不一樣`)));
    const cell = (r) => (r.from === r.to ? h('div', h('small', r.name), h('span.to', r.to), ' ', h('i', '沒變')) : h('div', { cls: r.good ? 'g' : 'b' }, h('small', r.name), h('span.fr', r.from, ' → '), h('span.to', r.to), ' ', h('i', r.good ? '變好' : '變差')));
    return h('div.vsbox', h('div.sec-h', head, h('small', V.first ? `照上一場的配置打，這場會${won ? '輸' : '贏'}` : '跟上一次比')), V.changes.length ? h('div.chs', V.changes.map((c) => h('span.ch', c.text))) : null, h('div.cmp', cell({ name: '它剩下的耐久', from: pct(a), to: pct(b), good: b < a }), won && V.rows.length < 3 ? cell({ name: '你剩下的耐久', from: pct(V.mine[0]), to: pct(V.mine[1]), good: true }) : null, [...V.rows].sort((x, y) => (y.good === up) - (x.good === up)).slice(0, 3).map(cell)));
  }
  why() {
    const { out, next } = this.o, R = out.report, box = this.versus();
    // 比較欄和「還可以更好」都在時最擠：收掉跟長條圖重複的那一條，讓「該怎麼改」不用捲就看得到
    const full = box && R.tip, good = full ? [...R.highlights].sort((x, y) => (x.id === 'top') - (y.id === 'top')).slice(0, 2) : R.highlights;
    if (out.won) return [box, h('div.sec-h', box ? '這一場的功臣' : '為什麼會贏'), h('ul.hl', { cls: box ? 'row' : '' }, good.map((x) => h('li', icon('check'), x.title))), h('div.sec-h', '耐久變化'), chart(this.o.result, this.o.def, box ? (R.tip ? 6.6 : 8) : R.tip ? 10 : 10.5), h('div.two', this.dealt(R, full ? 2 : 3), this.took(R, full ? 2 : 3)), R.tip ? h('div.r2', h('h3', icon('info'), '還可以更好'), h('p', R.tip.text), R.tip.more ? h('p', h('b', R.tip.more)) : null) : null];
    const [a, ...rest] = R.reasons, W = a.what, whatEl = (w, cls = '') => h('div.what', { cls: (w.win ? 'win ' : '') + cls }, icon(w.win ? 'check' : 'info'), w.win ? `要是${w.cond}，這場會贏` : `就算${w.cond}，它也還剩 ${pct(w.left)}`);
    return [box, h('div.rs', h('div.r1', icon(a.icon), h('h3.hv', a.title), h('p', a.fact), W ? whatEl(W) : null, h('p.hint', a.hint), h('button.btn.sm.yel', { onclick: () => next(a) }, gotoText(a), icon('arrow'))),
      rest.length ? h('div.r2s', rest.map((r) => h('div.r2', h('h3', icon(r.icon), r.title), h('p', r.fact), r.what && r.what.win ? h('p', h('b', `要是${r.what.cond}，也會贏`)) : null, h('p', r.hint), r.sure ? h('button.more', { onclick: () => next(r) }, gotoText(r) + ' →') : null))) : null),
      R.coach ? h('div.coach', this.showCoach ? [h('b', '這樣改就打得贏：'), h('ol', R.coach.map((x) => h('li', x))), R.coachWhy ? h('p', `試算的差別：${R.coachWhy}`) : null] : [h('span', `同一個對手輸 ${out.state.losses[out.state.stage]} 次了，要看一組打得贏的改法嗎？`), h('button.btn.sm', { onclick: () => { this.showCoach = true; this.app.sfx('click'); this.show(); this.body.scrollTop = 1e6; } }, icon('help'), '看建議')]) : null, h('div.sec-h', '耐久變化'), chart(this.o.result, this.o.def, box && !rest.length ? 8 : 10.5), rest.length ? null : h('div.two', this.dealt(R, 3), this.took(R, 3))]; // 只有一個原因時，下面有位置講傷害從哪來
  }
  dealt(R, n = 9) { return h('div', h('div.sec-h', '你打出的傷害'), bars(R.sources.slice(0, n), '')); }
  took(R, n = 9) { return h('div', h('div.sec-h', '你受到的傷害'), R.taken.length ? bars(R.taken.slice(0, n), 'foe-b') : h('p', '一下都沒被打到')); }

  // ---------- 過程 ----------
  flow() {
    const { out, result, def } = this.o, R = out.report;
    return [h('div.sec-h', '耐久變化', h('small', '滑鼠移上去看每一回合')), chart(result, def), h('div.two', this.dealt(R), this.took(R)), h('div.sec-h', '程式用得怎麼樣'),
      R.uses.length ? h('table.ptab', h('thead', h('tr', h('th', '招式'), h('th', '時機'), h('th.r', '用了'), h('th.r', '傷害'), h('th', '沒用出來的時候'))), h('tbody', R.uses.map((u) => h('tr', h('td', chipIcon(u.chip), CHIPS[u.chip].name), h('td', timingText(u.timing)), h('td.r', { cls: u.n ? '' : 'bad' }, `${u.n} 次`), h('td.r', u.dmg && (CHIPS[u.chip].kind === 'skill' || CHIPS[u.chip].elem) ? num(u.dmg) : '—'), h('td', whyNot(u)))))) : h('p', '程式是空的，整場只有普攻')];
  }
}
function whyNot(u) {
  const b = u.blocked; if (!b) return u.n ? '' : '時機一直沒出現'; const l = [['oc', '壓力不夠'], ['hold', '壓力被上面的招式留著'], ['mp', '電量不夠'], ['cd', '還沒冷卻好'], ['immune', '對手剛被敲暈過，還在免疫']].filter(([k]) => b[k]).sort((x, y) => b[y[0]] - b[x[0]]); return l.length ? `${l[0][1]} ${b[l[0][0]]} 次` : '';
}
