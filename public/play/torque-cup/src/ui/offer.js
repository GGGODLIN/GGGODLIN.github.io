// 挑獎品：贏了三個套件選一個，輸了兩樣補給選一樣。滑過去就在機器人身上試裝。
import { h, icon, fill, hideTip } from './dom.js';
import { statBar, qtag, chipIcon, delta, stars } from './shop.js';
import { statsOf, statDiff, partLines, partKind, chipStyle, weakList, nameOf, prepText } from './text.js';
import { CHIPS, PARTS, STYLE } from '../rules/data.js';
import { partName } from '../rules/items.js';
import { styleOf } from '../rules/stats.js';
import { loadoutOf, configOf, enemyOf, opponentOf } from '../rules/season.js';
import { OPPONENTS } from '../rules/opponents.js';

const COLOR = { one: 'var(--red)', dual: 'var(--blue)', two: 'var(--org-d)' };

// 這件零件裝在哪一格最好：雙持的時候左右手都試
export function tryPart(L, part, score) {
  const d = PARTS[part.base];
  if (d.slot === 'body' || d.slot === 'core') return { slot: d.slot, loadout: { ...L, [d.slot]: part } };
  if (d.slot === 'off') return { slot: 'left', loadout: { ...L, left: part } };
  const a = { slot: 'right', loadout: { ...L, right: part } };
  if (d.hands === 2 || styleOf(L) !== 'dual') return a;
  const b = { slot: 'left', loadout: { ...L, left: part } };
  return score(b.loadout) > score(a.loadout) ? b : a;
}

export class Offer {
  // o：{ take(index), skip(), then（挑完要去改什麼）}
  constructor(app, o) { this.app = app; this.o = o; this.el = h('main.offer'); this.sel = -1; this.render(); }
  destroy() { hideTip(); }
  layout() { this.stage(); }
  render() {
    const A = this.app, s = A.state, P = s.pending, win = P.kind === 'win', L = loadoutOf(s), enemy = enemyOf(s), def = opponentOf(s), style = styleOf(L), w = weakList(enemy.res);
    const at = (loadout) => statsOf({ loadout, program: s.program }, s.prof, enemy);
    this.cur = statsOf(configOf(s), s.prof, enemy);
    this.tries = P.offers.map((o) => (o.part && !(style === 'two' && PARTS[o.part.base].slot === 'off') ? tryPart(L, o.part, (lo) => at(lo).dps) : null)); // 雙臂武器佔了兩隻手，擋板裝不上，不試裝
    this.nexts = this.tries.map((t) => t && at(t.loadout));
    const trait = def.brief || def.traits[0].text, weak = w.weak.slice(0, 3).map((x) => nameOf.type[x.k]).join('、'), prep = prepText(s.prep, s.stage === OPPONENTS.length - 1);
    fill(this.el,
      h('header.o-top', h('h2', win ? '挑一個帶走' : this.o.then ? `先挑一樣補給，再${this.o.then}` : '輸了也有補給，挑一樣'),
        h('div.panel.nextf', h('img', { src: A.stage.foeThumb(def.id, false, s.prep), alt: '' }), h('p', h('b', win ? `下一場：${def.name}` : `再打一次：${def.name}`), h('br'), trait + (weak ? `。怕${weak}` : ''), prep ? h('b.prep', icon('studied'), prep[2]) : null))),
      h('div.o-cards', P.offers.map((o, i) => this.card(o, i, style))),
      h('div.o-side', (this.sb = statBar(this.cur, null)), win ? null : h('button.btn.sm', { onclick: () => this.o.skip() }, '都不要，直接回工坊')));
  }
  card(o, i, style) {
    const s = this.app.state, t = this.tries[i], next = this.nexts[i], ns = t ? styleOf(t.loadout) : style, diff = next ? statDiff(this.cur, next) : [];
    const c = o.chip && CHIPS[o.chip], need = c && c.kind === 'skill' ? c.style : null, def = o.part && PARTS[o.part.base];
    const col = COLOR[def ? (def.slot === 'arm' ? (def.hands === 2 ? 'two' : ns) : null) : need] || 'var(--teal-d)';
    const take = () => { if (this.done) return; this.done = true; this.o.take(i); };
    const part = !def ? null : [h('div.nm', partName(o.part)), h('div.row1', stars(o.part.quality), qtag(o.part.quality), h('span.kd', partKind(o.part))), h('div.ln', partLines(o.part).map((x) => h('div', x))),
      !t ? h('div.warn', icon('charge'), '要先換成單手武器才裝得上') : h('div.df', diff.length ? diff.map(delta) : h('span.kd', '跟現在的數字差不多')), ns !== style ? h('div.warn', icon('charge'), `裝上去會變成${STYLE[ns].name}`) : null];
    const fit = !need ? '什麼手臂都能用' : need === style ? '現在就能用' : need === ns ? '跟這隻手臂是一套' : `要${chipStyle(o.chip)}才能用`;
    const chip = !c ? null : h('div.ch2', { cls: def ? '' : 'solo' }, def ? chipIcon(o.chip) : null, h('div', h('b', def ? `＋「${c.name}」` : c.name), h('p', c.blurb), h('p.fit', { cls: need && need !== style && need !== ns ? '' : 'ok' }, fit)));
    return h('article.panel.o-card', {
      tabindex: 0, role: 'button', 'aria-label': `拿${o.name || (def ? partName(o.part) : c.name)}`, style: { '--c': col },
      onpointerenter: () => this.hover(i), onpointerleave: () => this.hover(-1), onfocus: () => this.hover(i), onclick: take, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); take(); } },
    },
    h('div.hang', h('h3', o.name || (def ? '零件' : c.kind === 'skill' ? '招式' : '模組')), h('p', o.line || (def ? def.blurb : c.kind === 'skill' ? '打中對手存壓力，存夠了就放' : '用電量放，什麼手臂都行'))),
    h('div.blis', def ? h('img', { src: this.app.stage.partThumb(o.part, s.paint), alt: '' }) : h('span.big-chip', chipIcon(o.chip))),
    h('div.bd', part, chip), h('span.btn.yel.take', '拿這個'));
  }
  hover(i) {
    if (this.sel === i || this.done) return;
    this.sel = i; const t = i >= 0 && this.tries[i], s = this.app.state; if (i >= 0) this.app.sfx('hover');
    const b = statBar(this.cur, t ? this.nexts[i] : null); this.sb.replaceWith(b); this.sb = b;
    this.stage({ loadout: t ? t.loadout : loadoutOf(s), ...(t ? { pop: t.slot, silent: true } : {}) });
  }
  // 機器人放在卡片左邊的空位
  stage(o = {}) {
    const s = this.app.state, box = (q) => this.el.querySelector(q).getBoundingClientRect(), r = box('.o-cards'), t = box('.o-top'), b = box('.o-side');
    this.app.stage.showShop({ loadout: loadoutOf(s), paint: s.paint, starter: s.starter, focus: null, wide: 3.1, insets: { l: 0, r: innerWidth - r.left, t: t.bottom, b: innerHeight - b.top }, ...o });
  }
}
