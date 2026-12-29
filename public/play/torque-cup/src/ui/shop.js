// 工坊：看對手、換零件、排程式、開打。
import { h, icon, fill, num, pct, tip, popover, toast, hideTip, calm } from './dom.js';
import { STATS, SLOT, statsOf, statDiff, lostSkills, partLines, partKind, partNumbers, rollScore, chipCost, chipFacts, chipStyle, timingText, timingShort, weakList, nameOf, prepText } from './text.js';
import { CHIPS, PARTS, QUALITY, STYLE, PROGRAM_SIZE } from '../rules/data.js';
import { partName } from '../rules/items.js';
import { styleOf } from '../rules/stats.js';
import { templateProgram } from '../rules/plan.js';
import { OPPONENTS } from '../rules/opponents.js';
import { T } from '../rules/tuning.js';
import { loadoutOf, configOf, enemyOf, opponentOf, equipPart, setProgram, signature } from '../rules/season.js';

export const stars = (q) => h('span.stars', { style: { '--q': QUALITY[q].color } }, [1, 2, 3, 4, 5].map((i) => icon('star', i <= QUALITY[q].stars ? '' : 'off')));
export const qtag = (q) => h('span.qtag', { style: { '--q': QUALITY[q].color } }, QUALITY[q].name);
export const chipIcon = (id) => h('span.chip-i', { cls: CHIPS[id].kind }, icon(id));
export const delta = (d) => h('span.dl', { cls: d.good ? '' : 'bad' }, d.name, h('b', (d.to > d.from ? '▲' : '▼') + ' ' + (Math.abs(d.r) > 9.99 ? '很多' : pct(Math.abs(d.r)))));
export const chipTip = (id, d) => [h('h4', CHIPS[id].name), h('p', CHIPS[id].blurb), h('div.facts', chipFacts(id, d).map((x) => h('span', x)))];
// 對手的特性。有針對玩家改裝的話放最上面，這是這一場最該知道的事
export function traitList(s, def, brief) {
  const P = prepText(s.prep, s.stage === OPPONENTS.length - 1);
  return h('ul.traits', P ? h('li.prep', icon('studied'), h('span', h('b', P[0]), brief ? P[3] : P[1])) : null, def.traits.map((t) => h('li', icon(t.id), h('span', t.text))));
}
export function weakBox(enemy) { const w = weakList(enemy.res); if (!w.weak.length && !w.tough.length) return null; const row = (n, l, c) => l.length ? h('div', h('b', n), h('span.tys', l.map((x) => h('span.ty', { cls: c }, nameOf.type[x.k])))) : null; return h('div.weak', row('怕', w.weak, ''), row('耐', w.tough, 'no')); }
export function numbersBox(part) { const sc = rollScore(part); return h('div.nums', { onclick: (e) => e.stopPropagation() }, partNumbers(part).map((x) => h('div', h('span', x.name), h('b', x.v), x.roll === null ? h('span') : h('span.rb', h('i', { style: { width: Math.max(4, x.roll * 100) + '%' } })))), sc === null ? null : h('p', `藍條是擲值在「${QUALITY[part.quality].name}」範圍裡的位置，這件平均 ${pct(sc)}`)); }
export function statBar(cur, next) {
  return h('div.panel.statbar', STATS.map((s) => { const v = cur[s.id], n = next ? next[s.id] : v, r = s.pts ? n - v : v ? (n - v) / Math.abs(v) : 0, show = next && Math.abs(r) >= 0.025, good = n > v === s.up; return h('div.stat', { cls: show ? (good ? 'up' : 'dn') : '', tip: s.tip }, h('div.k', icon(s.id), s.name), h('div.v', s.fmt(n)), show ? h('span.dl.d', { cls: good ? '' : 'bad' }, h('b', `${n > v ? '▲' : '▼'} ${pct(Math.min(9.99, Math.abs(r)))}`)) : null); }));
}

export class Shop {
  constructor(app) { this.app = app; this.el = h('main.shop'); this.slot = null; this.detail = null; this.preview = null; this.foeNums = false; this.scroll = {}; this.hintLine = null; addEventListener('keydown', (this.key = (e) => { if (e.key === 'Escape' && this.slot) this.close(); })); }
  destroy() { removeEventListener('keydown', this.key); hideTip(); }
  layout() { this.stage(); }
  get s() { return this.app.state; }

  // ---------- 重畫 ----------
  render() {
    const s = this.s, L = loadoutOf(s), enemy = enemyOf(s); this.enemy = enemy; this.cur = statsOf(configOf(s), s.prof, enemy); this.style = styleOf(L);
    for (const k of ['.picker .list', '.prog .sc', '.foe']) { const e = this.el.querySelector(k); if (e) this.scroll[k] = e.scrollTop; }
    this.el.classList.toggle('pick', !!this.slot); hideTip();
    fill(this.el, this.top(s), this.slot ? this.picker(s, L) : this.foe(s, enemy), h('section.dock', (this.sb = statBar(this.cur, null)), this.slots(s, L)), h('div.rcol', this.prog(s, L), this.go(s)));
    for (const k in this.scroll) { const e = this.el.querySelector(k); if (e) e.scrollTop = this.scroll[k]; }
    this.stage();
  }
  // 剛展開的那塊要是在框外，捲進來，不然點了像沒反應
  reveal(box, part) { const b = this.el.querySelector(box), e = b && b.querySelector(part); if (!e) return; const d = e.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom + 12; if (d > 0) b.scrollBy({ top: d, behavior: calm() ? 'auto' : 'smooth' }); }
  insets() { const W = innerWidth, H = innerHeight, r = (q) => { const e = this.el.querySelector(q); return e ? e.getBoundingClientRect() : null; }, l = r(this.slot ? '.picker' : '.foe'), p = r('.prog'), d = r('.statbar'), t = r('.topbar'); return { l: l ? l.right : 0, r: p ? W - p.left : 0, b: d ? H - d.top : 0, t: t ? t.bottom : 0 }; }
  stage(o = {}) { const s = this.s; this.app.stage.showShop({ loadout: this.preview || loadoutOf(s), paint: s.paint, starter: s.starter, focus: this.slot, insets: this.insets(), wide: 2.5, ...o }); }

  top(s) {
    const A = this.app, st = this.style;
    return h('header.topbar', h('button.brand', { onclick: () => A.menu(), title: '選單' }, '扭力盃'),
      h('ol.ladder', OPPONENTS.map((o, i) => h('li', { cls: (i < s.stage || s.champion ? 'done' : i === s.stage ? 'now' : 'later') + (i === OPPONENTS.length - 1 ? ' last' : ''), tip: () => [h('h4', `第 ${i + 1} 戰　${o.name}`), h('p', o.title)] }, h('span.b', h('img', { src: A.stage.foeThumb(o.id, false, i === s.stage ? s.prep : null), alt: o.name })), i < s.stage ? h('span.st', icon('check')) : i === OPPONENTS.length - 1 ? h('span.st', icon('trophy')) : null))),
      h('span.sp'), h('div.r', h('div.panel.prof', { tip: () => [h('h4', '熟練度'), h('p', '每打一場，不管輸贏，用過的打法都會變熟：打得更準、更痛。'), h('p', '單手越熟越常反擊，雙持越熟左手越準，雙臂越熟揮得越重。'), h('div.facts', Object.entries({ one: '單手', dual: '雙持', two: '雙臂', module: '模組' }).map(([k, n]) => h('span', `${n} ${s.prof[k]}`)))] }, icon('prof'), `${STYLE[st].name}熟練`, h('b', s.prof[st])), A.soundBtn(), h('button.round', { onclick: () => A.menu(), 'aria-label': '選單' }, icon('menu'))));
  }
  foe(s, enemy) {
    const def = opponentOf(s), w = s.why, lost = w && !w.won && w.stage === s.stage, r = lost && w.reasons[0], final = s.stage === OPPONENTS.length - 1;
    return h('section.panel.foe', { cls: lost ? 'lost' : '' }, h('div.por', h('img', { src: this.app.stage.foeThumb(def.id, true, s.prep), alt: '' }), h('span.no', final ? '冠軍戰' : `第 ${s.stage + 1} 戰`)), h('div.in', h('h2.hv', def.name), lost ? null : h('p.sub', def.title), // 輸了之後要看的東西多，讓出位置給「怕什麼」
      lost ? h('div.why', h('header', h('span', '上一場為什麼輸'), h('span', `它剩 ${pct(w.left)}`)), h('div.c', h('h3.hv', r.title), h('p', r.fact), h('p.hint', r.hint), h('div.act', h('button.btn.sm.yel', { onclick: () => this.goto(r) }, r.goto === 'program' ? '看程式' : `換${SLOT[r.goto]}`, icon('arrow')), w.coach ? h('button.more', { onclick: () => this.app.coach(w.coach, w.coachWhy) }, '沒頭緒？看建議') : null))) : null,
      traitList(s, def, lost), weakBox(enemy),
      h('button.more', { onclick: () => { this.foeNums = !this.foeNums; this.render(); if (this.foeNums) this.reveal('.foe', '.fnum'); }, 'aria-expanded': String(this.foeNums) }, this.foeNums ? '收起數字' : '詳細數字'), this.foeNums ? h('div.fnum', [['耐久', num(enemy.hp)], ['命中評分', enemy.acc], ['閃避評分', enemy.evade], ['架招評分', enemy.parry], ['抵抗評分', enemy.resist], ['裝甲擋掉', pct(this.cur.pmit)], ['元素減傷', pct(enemy.mm)], ['每幾回合出手', (enemy.interval / 100).toFixed(1)], ['暴擊率', pct(enemy.crit ?? 0.2)], ['被敲暈的時間', (enemy.stunMul ?? 1) < 1 ? `剩 ${pct(enemy.stunMul)}` : '正常'], ['敲暈後免疫', `${enemy.stunImmune ?? T.stunImmune} 回合`], ['鏡頭被遮多久', `${enemy.blindTicks ?? T.blindTicks} 回合`], enemy.hitCap ? ['一下最多受到', `${pct(enemy.hitCap)} 耐久`] : null, enemy.dotMul ? ['漏油漏電傷害', `剩 ${pct(enemy.dotMul)}`] : null].filter(Boolean).map(([k, v]) => [h('span', k), h('b', String(v))])) : null));
  }
  slots(s, L) {
    let guide = s.stage === 1 && !s.losses[1] && !this.slot; // 第一次拿到獎品：指給玩家看新零件在哪
    return h('div.slots', ['right', 'left', 'body', 'core'].map((k) => {
      const p = L[k], blocked = k === 'left' && this.style === 'two', alts = this.options(k).length - (p && !blocked ? 1 : 0), fresh = !blocked && this.options(k).some((x) => s.fresh.includes(x.id)), here = guide && fresh, [base, affix] = p ? partName(p).split('・') : []; if (here) guide = false;
      return h('button.panel.slot', { cls: (this.slot === k ? 'on ' : '') + (here ? 'here ' : '') + (blocked || !p ? 'no' : ''), onclick: () => (blocked ? (toast('雙臂武器佔了兩隻手。先把右手換成單手武器'), this.open('right')) : this.open(k)), 'aria-label': `${SLOT[k]}：${p ? partName(p) : '空的'}` },
        fresh ? h('span.new', '新') : null, h('span.l', SLOT[k], !blocked && alts > 0 ? h('small', here ? '新零件，點開看' : [`${alts} 件`, h('i', '可換')]) : null), p && !blocked ? h('img', { src: this.app.stage.partThumb(p, s.paint), alt: '' }) : h('span.noimg'), h('span.nm', blocked ? '被雙臂佔用' : p ? base : alts > 0 ? '裝一個' : '空的'), p && !blocked ? h('span.af', affix ? h('b', affix) : null, stars(p.quality)) : null);
    }));
  }
  options(slot) { const s = this.s, ok = { right: (d) => d.slot === 'arm', left: (d) => d.slot === 'off' || (d.slot === 'arm' && d.hands === 1), body: (d) => d.slot === 'body', core: (d) => d.slot === 'core' }[slot]; return s.parts.filter((p) => ok(PARTS[p.base]) && (s.equip[slot] === p.id || JSON.stringify(equipPart(s, p.id, slot).equip) !== JSON.stringify(s.equip))); }

  // ---------- 換零件 ----------
  open(slot) { this.app.sfx('click'); if (this.slot === slot) return this.close(); this.slot = slot; this.detail = null; this.preview = null; this.order = null; this.scroll['.picker .list'] = 0; this.render(); }
  close() { this.slot = null; this.preview = null; this.app.sfx('ui'); this.render(); }
  goto(r) { if (r.goto === 'program') { this.slot = null; this.hintLine = r.line ?? -1; this.render(); const e = this.el.querySelector('.line.hint') || this.el.querySelector('.prog'); e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 320 }); } else this.open(this.slot === r.goto ? this.slot : r.goto); }
  tryOn(p, slot) { const n = equipPart(this.s, p.id, slot); return { state: n, loadout: loadoutOf(n) }; }
  show(p, slot) { if (!p) { if (this.preview) { this.preview = null; this.stage(); this.swapStat(null); } return; } const t = this.tryOn(p, slot); this.preview = t.loadout; this.stage(); this.swapStat(statsOf({ loadout: t.loadout, program: this.s.program }, this.s.prof, this.enemy)); }
  swapStat(n) { const b = statBar(this.cur, n); this.sb.replaceWith(b); this.sb = b; }
  picker(s, L) {
    const k = this.slot, now = L[k], blocked = k === 'left' && this.style === 'two', opts = this.options(k); if (!this.order) this.order = opts.slice().sort((a, b) => (b === now) - (a === now) || s.fresh.includes(b.id) - s.fresh.includes(a.id) || QUALITY[b.quality].stars - QUALITY[a.quality].stars).map((p) => p.id); const at = (p) => { const i = this.order.indexOf(p.id); return i < 0 ? 99 : i; }, list = opts.sort((a, b) => at(a) - at(b));
    return h('section.panel.picker', { onpointerleave: () => this.show(null) }, h('header', h('h2', `換${SLOT[k]}`), h('p', `數字是對上${this.enemy.name}`), h('button.round', { onclick: () => this.close(), 'aria-label': '關閉' }, icon('x'))),
      h('div.list', list.map((p) => {
        const on = now === p && !blocked, t = on ? null : this.tryOn(p, k), next = t && statsOf({ loadout: t.loadout, program: s.program }, s.prof, this.enemy), diff = next ? statDiff(this.cur, next) : [], ns = t && styleOf(t.loadout), lost = t && ns !== this.style ? lostSkills(s.program, t.loadout) : [], swap = t && (k === 'right' ? s.equip.left : s.equip.right) === p.id && k !== 'body' && k !== 'core';
        return h('div.item', { cls: on ? 'on' : '', role: 'button', tabindex: 0, onpointerenter: (e) => { if (e.pointerType !== 'touch') { this.show(on ? null : p, k); if (!on) this.app.sfx('hover'); } }, onfocus: () => this.show(on ? null : p, k), onclick: () => (on ? null : this.equip(p, k)), onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && !on) { e.preventDefault(); this.equip(p, k); } } },
          s.fresh.includes(p.id) ? h('span.new', '新') : null, h('img', { src: this.app.stage.partThumb(p, s.paint), alt: '' }),
          h('div', h('div.hd', h('span.nm', partName(p)), on ? h('span.use', '使用中') : null), h('div.hd', stars(p.quality), h('span.kd', partKind(p)))), h('div.ln', partLines(p).map((x) => h('div', x))),
          diff.length ? h('div.df', diff.slice(0, 6).map(delta)) : !on ? h('div.df', h('span.kd', '數字差不多')) : null,
          swap ? h('div.warn', icon('again'), '兩隻手對調') : null, t && ns !== this.style ? h('div.warn', icon('charge'), `打法變成${STYLE[ns].name}` + (lost.length ? `，${lost.map((c) => `「${CHIPS[c].name}」`).join('')}不能用` : '')) : null,
          h('button.det', { onclick: (e) => { e.stopPropagation(); this.detail = this.detail === p.id ? null : p.id; this.render(); if (this.detail) this.reveal('.picker .list', '.nums'); }, 'aria-expanded': String(this.detail === p.id) }, this.detail === p.id ? '收起數字' : '詳細數字'), this.detail === p.id ? numbersBox(p) : null);
      })));
  }
  equip(p, slot) { this.preview = null; const n = equipPart(this.s, p.id, slot); this.app.sfx('equip'); this.app.commit(n); this.render(); this.stage({ pop: slot }); }

  // ---------- 程式 ----------
  prog(s, L) {
    const P = s.program, bad = lostSkills(P, L), full = P.length >= PROGRAM_SIZE, lib = s.chips.filter((c) => !P.some((x) => x.chip === c)), ok = (c) => CHIPS[c].kind === 'module' || CHIPS[c].style === this.style; lib.sort((a, b) => ok(b) - ok(a) || s.fresh.includes(b) - s.fresh.includes(a)); const d = this.cur.d;
    this.linesEl = h('ol.lines', { cls: full ? 'full' : '' }, P.map((x, i) => this.line(x, i, bad.includes(x.chip), d)), Array.from({ length: PROGRAM_SIZE - P.length }, (_, i) => h('li.empty', { 'data-i': P.length + i }, h('span.i', P.length + i + 1), i === 0 && lib.some(ok) ? '點下面的招式放進來' : '')));
    return h('section.panel.prog', h('header', h('h2', '程式', h('span', { tip: () => [h('h4', '機器人怎麼選招'), h('p', '每次輪到它出手，就從第 1 行往下找，第一個「時機對、付得起」的就用。都不行就普攻。'), h('p', '招式用壓力，打中對手會累積。上面的招式壓力不夠時會先存著，下面的招式不能搶。'), h('p', '模組用電量，整場就那麼多。')] }, icon('help'))), h('p', '從第 1 行往下找，第一個能用的就用，沒有就普攻')),
      h('div.sc', bad.length ? h('div.fixer', h('span', `現在是${STYLE[this.style].name}，${bad.map((c) => `「${CHIPS[c].name}」`).join('')}用不了`), h('button.btn.sm.blue', { onclick: () => this.refit(d) }, icon('wrench'), s.chips.some((c) => CHIPS[c].style === this.style) ? `換成${STYLE[this.style].name}的招式` : '改用模組排一套')) : null,
        this.linesEl, h('div.lib-h', '還沒用的', h('small', lib.length ? '點一下放進程式' : '都用上了')), h('div.lib', lib.map((c) => this.lchip(c, ok(c), d)))));
  }
  line(x, i, dead, d) {
    const c = CHIPS[x.chip], k = chipCost(x.chip, d), one = c.timings.length === 1;
    return h('li.line', { cls: (dead ? 'dead ' : '') + (this.hintLine === i ? 'hint' : ''), 'data-i': i, onpointerdown: (e) => this.dragLine(e, i) }, h('span.i', i + 1), h('span', { tip: () => chipTip(x.chip, d) }, chipIcon(x.chip)), h('div', { tip: () => chipTip(x.chip, d) }, h('div.nm', c.name), h('div.ct', dead ? `要${chipStyle(x.chip)}才能用` : [k.k + ' ', h('b', k.n)])),
      h('button.tm', { cls: one ? 'fix' : '', disabled: one, onpointerdown: (e) => e.stopPropagation(), onclick: (e) => this.timing(e.currentTarget, i), 'aria-label': `時機：${timingText(x.timing)}`, 'aria-haspopup': 'true' }, timingShort(x.timing), one ? null : icon('down')), h('button.rm', { onpointerdown: (e) => e.stopPropagation(), onclick: () => { this.app.sfx('ui'); this.setP(this.s.program.filter((_, j) => j !== i)); }, 'aria-label': `拿掉${c.name}` }, icon('x')));
  }
  lchip(c, ok, d) { const s = this.s, C = CHIPS[c]; return h('button.lchip', { cls: ok ? '' : 'no', tip: () => [...chipTip(c, d), ok ? null : h('p', `要裝${chipStyle(c)}的手臂才能用`)], onclick: () => this.addChip(c, ok), onpointerdown: (e) => { if (ok) this.dragChip(e, c); } }, s.fresh.includes(c) ? h('span.new', '新') : null, chipIcon(c), h('span', h('b', C.name), h('small', ok ? C.tag : `要${chipStyle(c)}`))); }
  // 換了打法：用手上的招式排一套能動的。電量不多時不放催油門，免得一次用光
  refit(d) { const s = this.s; this.setP(templateProgram(this.style, d.mp < 160 ? s.chips.filter((c) => c !== 'frenzy') : s.chips), 'drop'); }
  setP(p, sfx) { if (sfx) this.app.sfx(sfx); this.hintLine = null; this.app.commit(setProgram(this.s, p)); this.render(); }
  addChip(c, ok, at) {
    if (this.dragged) { this.dragged = false; return; } const P = this.s.program;
    if (!ok) { this.app.sfx('nope'); toast(`「${CHIPS[c].name}」要裝${chipStyle(c)}的手臂才能用`); return; }
    if (P.length >= PROGRAM_SIZE && at === undefined) { this.app.sfx('nope'); toast('五行都滿了，先拿掉一個，或直接拖過去替換'); this.linesEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'translateX(0)' }], { duration: 200 }); return; }
    const line = { chip: c, timing: templateProgram(CHIPS[c].style || this.style, [c])[0].timing }, n = P.slice(); if (at === undefined) n.push(line); else if (P.length < PROGRAM_SIZE) n.splice(Math.min(at, P.length), 0, line); else n[at] = line; this.setP(n, 'drop');
  }
  timing(btn, i) { const x = this.s.program[i], c = CHIPS[x.chip]; this.app.sfx('ui'); const m = popover(btn, [h('small', `「${c.name}」什麼時候用？`), c.timings.map((t) => h('button', { cls: t === x.timing ? 'on' : '', onclick: () => { m.close(); if (t !== x.timing) this.setP(this.s.program.map((y, j) => (j === i ? { ...y, timing: t } : y)), 'click'); } }, icon('check'), timingText(t)))]); }
  // 拖曳排序：拖的那行跟著手，其他行讓位
  dragLine(e, i) {
    if (e.button) return; const li = e.currentTarget, rows = [...this.linesEl.querySelectorAll('.line')], y0 = e.clientY, tops = rows.map((r) => r.offsetTop), step = rows.length > 1 ? tops[1] - tops[0] : 0; let to = i, on = false; hideTip();
    const move = (v) => { const dy = v.clientY - y0; if (!on && Math.abs(dy) < 5) return; if (!on) { on = true; li.classList.add('drag'); this.app.sfx('grab'); } hideTip(); li.style.transform = `translateY(${dy}px) scale(1.02)`; const n = Math.max(0, Math.min(rows.length - 1, Math.round(i + dy / (step || 60)))); if (n !== to) { to = n; this.app.sfx('hover'); rows.forEach((r, j) => { if (j === i) return; r.style.transform = j > i && j <= to ? `translateY(${-step}px)` : j < i && j >= to ? `translateY(${step}px)` : ''; }); } };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!on) return; if (to === i) { li.classList.remove('drag'); li.style.transform = ''; return; } const p = this.s.program.slice(), [x] = p.splice(i, 1); p.splice(to, 0, x); this.setP(p, 'drop'); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  dragChip(e, c) {
    if (e.button) return; const src = e.currentTarget, r = src.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let g = null, over = null;
    const move = (v) => { const dx = v.clientX - x0, dy = v.clientY - y0; if (!g && Math.hypot(dx, dy) < 7) return; if (!g) { g = src.cloneNode(true); g.className = 'lchip ghost'; g.style.width = r.width + 'px'; document.body.append(g); this.app.sfx('grab'); src.style.opacity = '.35'; } hideTip(); g.style.left = r.left + dx + 'px'; g.style.top = r.top + dy + 'px'; const t = document.elementFromPoint(v.clientX, v.clientY), q = t && t.closest && t.closest('.line, .empty'); if (q !== over) { if (over) over.classList.remove('over'); over = q && this.linesEl.contains(q) ? q : null; if (over) over.classList.add('over'); } };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); src.style.opacity = ''; if (!g) return; g.remove(); this.dragged = true; setTimeout(() => { this.dragged = false; }, 30); if (over) { const i = +over.dataset.i; this.dragged = false; this.addChip(c, true, i); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  go(s) {
    const def = opponentOf(s), same = s.last && !s.last.won && s.last.stage === s.stage && s.last.sig === signature(s), retry = s.losses[s.stage] > 0, first = s.fights === 0, fresh = s.fresh.length > 0;
    return h('div.gowrap', first && !this.slot ? h('div.bubble', '直接開打，看看它怎麼動') : null, h('button.go', { cls: (same ? 'same ' : '') + (first || (retry && !same) ? 'nudge' : ''), onclick: () => this.app.fight() }, same ? '原樣再打' : retry ? '調好了，再打！' : '開打！', h('small', same ? '配置沒變，結果也幾乎不會變' : fresh && !first ? `對上${def.name}（新東西還沒裝）` : `對上${def.name}`)));
  }
}
