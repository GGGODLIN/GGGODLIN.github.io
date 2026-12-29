// 奪冠：頒獎台、整季回顧、再打一季。
import { h, icon, pct } from './dom.js';
import { partName } from '../rules/items.js';
import { STARTERS, loadoutOf } from '../rules/season.js';
import { OPPONENTS } from '../rules/opponents.js';
import { STYLE, DAMAGE_TYPE } from '../rules/data.js';
import { styleOf } from '../rules/stats.js';

export class Champion {
  // o：{ again(), replay() }
  constructor(app, o) {
    const s = app.state, L = loadoutOf(s), H = s.history, won = H.filter((x) => x.won), lost = H.length - won.length, style = styleOf(L), nm = (id) => OPPONENTS.find((x) => x.id === id).name;
    const worst = s.losses.reduce((b, n, i) => (n > s.losses[b] ? i : b), 0), close = won.slice().sort((a, b) => a.left - b.left)[0];
    const types = Object.entries(s.dmgByType).sort((a, b) => b[1] - a[1]), sum = types.reduce((a, x) => a + x[1], 0);
    const cell = (k, v, x) => h('div', h('small', k), h('b', v), h('small', x));
    this.el = h('main.champ', h('section.panel.cbox',
      h('div', h('h1.hv', '扭力盃冠軍！'), h('p.q', `「${OPPONENTS[OPPONENTS.length - 1].win}」`)),
      h('p', `${STARTERS[s.starter].name}打了 ${H.length} 場，贏 ${won.length} 場${lost ? `、輸 ${lost} 場` : '，一場都沒輸'}${s.titles > 1 ? `。這是第 ${s.titles} 座獎盃` : ''}`),
      h('div.run', { 'aria-label': '整季勝敗' }, H.map((x, i) => h('span', { cls: x.won ? '' : 'l', tip: () => [h('h4', `第 ${i + 1} 場　${nm(x.opp)}`), h('p', x.won ? `贏，還剩 ${x.left}% 耐久` : `輸，它還剩 ${x.left}%`)] }, x.won ? '贏' : '輸'))),
      h('div.cst', cell('最難纏的對手', lost ? OPPONENTS[worst].name : '沒有', lost ? `輸了 ${s.losses[worst]} 次才過` : '全部一次過'), cell('最驚險的一勝', nm(close.opp), `只剩 ${close.left}% 耐久`),
        cell('最後的打法', STYLE[style].name, `熟練度 ${s.prof[style]}`), cell('打出最多', types.length ? DAMAGE_TYPE[types[0][0]] : '—', types.length ? `佔全部傷害 ${pct(types[0][1] / sum)}` : '')),
      h('p.kit', ['right', 'left', 'body', 'core'].filter((k) => L[k] && !(k === 'left' && style === 'two')).map((k) => h('span.ch', partName(L[k])))),
      h('div.row', h('button.btn.main', { onclick: () => o.again() }, icon('again'), '打新的一季'), h('button.btn', { onclick: () => o.replay() }, icon('play'), '重看冠軍戰'))), h('div.corner', app.soundBtn()));
  }
}
