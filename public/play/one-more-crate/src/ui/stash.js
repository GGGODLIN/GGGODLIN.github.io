// 營地的裝備面板。先看箭頭決定換不換，想研究再點開詳細數字。
// 趟中按 B 也是這一塊，但只能看：還沒帶回營地的東西不能換上。
import * as R from '../rules/index.js';
import { glyph } from './glyphs.js';
import { VERDICT } from './hud.js';
import { delta, h, int, kbd, pct } from './dom.js';

const Q = R.QUALITIES, COLS = 8;
const MARK = { better: 'up', trade: 'swap', worse: 'down', same: '', blocked: 'lock' };
const p1 = (v) => pct(v, 1), n1 = (v) => v.toFixed(1), plus = (v) => `+${v.toFixed(1)}`;
const LINE = {
  adb: ['攻擊基礎傷害', (v) => int(v)], acc: ['命中評分', n1], critDmg: ['爆擊傷害', (v) => `+${p1(v)}`], aspd: ['攻擊速度', (v) => `+${p1(v)}`], pmi: ['物理減傷', p1], mmi: ['魔法減傷', p1],
  block: ['格擋評分', n1], parry: ['招架評分', n1], evade: ['閃避評分', n1], resist: ['抵抗評分', n1],
  ...Object.fromEntries(Object.entries(R.TYPE_NAME).map(([k, n]) => [k, [`${n}減傷`, p1]])), ...Object.fromEntries(R.ATTRS.map((a) => [a, [R.ATTR_NAME[a], plus]])),
};
const PROC = { bleed: ['流血', '持續掉血'], stun: ['暈眩', '敵人停下，且不能閃避'], armor: ['破甲', '每層降低 25% 物理減傷，最多三層'] };
const RANK = { better: 0, trade: 1, same: 2, worse: 3, blocked: 4 };

export class Stash {
  /** @param {{icons:any, sound:(k:string,o?:any)=>void, onClose:()=>void, onChange:()=>void}} o */
  constructor(root, o) {
    this.o = o; this.tab = 'gear'; this.sel = null; this.more = false; this.logSel = 0; this.title = h('b'); this.sum = h('div.sum'); this.body = h('div.body');
    this.tabs = [['gear', '裝備'], ['self', '能力'], ['log', '傷害怎麼算']].map(([k, n]) => h('button', { onclick: () => { this.tab = k; o.sound('tick'); this.render(); this.body.scrollTop = 0; } }, n));
    this.close0 = h('button.close', { onclick: () => o.onClose() }, '回到遊戲 ', kbd('B'));
    this.el = h('div.stash', h('div.shade'), h('div.panel', h('div.hd', this.title, h('div.tabs', this.tabs), this.lv = h('span.lv'), this.close0), this.sum, this.body)); root.append(this.el);
  }
  /** mode：camp 可以動，run 只能看。 */
  open(sim, { mode = 'camp', item = null } = {}) {
    this.sim = sim; this.mode = mode; this.isOpen = true; this.tab = 'gear'; this.more = false; this.last = null; this.el.className = `stash ${mode}`; this.title.textContent = mode === 'camp' ? '營地' : '這趟撿到的';
    this.sel = item ?? this.sorted()[0]?.it ?? sim.char.equip.main; this.render(); requestAnimationFrame(() => this.el.classList.add('on'));
  }
  close() { if (!this.isOpen) return; this.isOpen = false; this.el.classList.remove('on'); if (this.mode === 'camp') for (const it of this.sim.stash) delete it.fresh; }

  get list() { return this.mode === 'camp' ? this.sim.stash : this.sim.run?.bag ?? []; }
  get edit() { return this.mode === 'camp'; }
  sorted() { return this.list.map((it) => ({ it, c: this.sim.compare(it) })).sort((a, b) => RANK[a.c.verdict] - RANK[b.c.verdict] || b.c.score - a.c.score || b.it.q - a.it.q); }
  worn(it) { return Object.values(this.sim.char.equip).includes(it); }
  /** 有幾個部位能換上更強的。 */
  get gains() { return new Set(this.sorted().filter((q) => q.c.verdict === 'better').map((q) => R.itemSlot(q.it))); }

  key(code) {
    if (this.tab !== 'gear') { if (code === 'KeyE') { this.tab = 'gear'; this.render(); } return; }
    if (this.edit) {
      if (code === 'KeyE') { this.equip(this.sel); return; } if (code === 'KeyX') { this.scrap(this.sel); return; }
      if (code === 'KeyF') { this.forge(this.sel ?? this.sim.char.equip.main); return; }
    }
    const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -COLS, KeyW: -COLS, ArrowDown: COLS, KeyS: COLS }[code]; if (!d) return;
    const l = this.sorted().map((q) => q.it), i = l.indexOf(this.sel), n = l[Math.max(0, Math.min(l.length - 1, i < 0 ? 0 : i + d))]; if (n) this.pick(n);
  }
  pick(it) { this.sel = it; this.tab = 'gear'; this.last = null; this.o.sound('tick'); this.render(); }

  // ───────────── 動作 ─────────────
  /** 做一件事，前後各量一次強度，把變化跳出來給人看。 */
  act(fn) {
    const a = R.power(this.sim.char); if (!fn()) { this.o.sound('deny'); return; } const b = R.power(this.sim.char);
    if (Math.abs(b.atk / a.atk - 1) > 0.004 || Math.abs(b.def / a.def - 1) > 0.004) { this.last = { atk: a.atk, def: a.def, hp: a.s.maxHp }; clearTimeout(this.lastT); this.lastT = setTimeout(() => { this.last = null; if (this.isOpen) this.summary(); }, 2800); }
    this.o.onChange(); this.render();
  }
  equip(it) {
    if (!it || !this.list.includes(it)) return; if (this.sim.compare(it).verdict === 'blocked') { this.o.sound('deny'); return; }
    this.act(() => { if (!this.sim.equip(it)) return false; this.flash = [R.itemSlot(it)]; const top = this.sorted()[0]; this.sel = top?.c.verdict === 'better' ? top.it : it; return true; });
  }
  best() { this.act(() => { const l = this.sim.equipBest(); if (!l.length) return false; this.flash = l.map((it) => R.itemSlot(it)); this.sel = this.sim.char.equip.main; return true; }); }
  scrap(it) { if (!it || !this.list.includes(it)) return; const l = this.sorted().map((q) => q.it), i = l.indexOf(it); this.act(() => { const n = this.sim.salvage(it); this.sel = l[i + 1] ?? l[i - 1] ?? this.sim.char.equip.main; return n; }); }
  junk() { this.act(() => { let n = 0; for (const it of this.sim.junk()) n += this.sim.salvage(it); if (!this.list.includes(this.sel) && !this.worn(this.sel)) this.sel = this.sorted()[0]?.it ?? this.sim.char.equip.main; return n; }); }
  forge(it) { if (!it) return; this.act(() => { if (!this.sim.forge(it)) return false; this.flash = this.worn(it) ? [R.itemSlot(it)] : null; return true; }); }

  render() {
    this.tabs.forEach((b, i) => b.classList.toggle('on', ['gear', 'self', 'log'][i] === this.tab)); this.summary(); const top = this.body.querySelector('.grid')?.scrollTop;
    this.body.replaceChildren(...(this.tab === 'gear' ? this.gear() : this.tab === 'self' ? this.self() : this.log())); const g = this.body.querySelector('.grid'); if (g && top) g.scrollTop = top; this.flash = null;
  }

  /** 攻擊、防禦、生命：選到一件就預告換上之後會變多少；剛換完就顯示剛剛變了多少。 */
  summary() {
    const sim = this.sim; this.lv.replaceChildren(h('i', { html: glyph('part') }), h('b', int(this.edit ? sim.parts : sim.run.parts)), h('span', '零件'), h('em', `等級 ${sim.char.level}`)); const it = this.tab === 'gear' ? this.sel : null, now = R.power(sim.char), old = this.last; let nx = null;
    if (!old && it && this.list.includes(it)) { const c = sim.compare(it); if (c.verdict !== 'blocked') nx = c.after; }
    const row = (n, a, b, was) => { const from = was ?? a, to = was !== undefined ? a : b, d = to !== undefined ? delta(to / from - 1) : null; return h('div', h('span', n), h('b', int(from)), d && d.cls !== 'eq' ? h(`em.${d.cls}${was !== undefined ? '.pop' : ''}`, `→ ${int(to)}`, h('small', d.text)) : ''); };
    this.sum.replaceChildren(row('攻擊', now.atk, nx?.atk, old?.atk), row('防禦', now.def, nx?.def, old?.def), row('生命', now.s.maxHp, nx?.s.maxHp, old?.hp));
  }

  // ───────────── 裝備 ─────────────
  gear() {
    const sim = this.sim, e = sim.char.equip, two = sim.s.style === 'twoHand', list = this.sorted(), good = this.gains, img = (it) => h('img', { src: this.o.icons.get(it), alt: R.itemName(it) });
    const slot = (k) => {
      const it = e[k], cls = `${it ? '' : '.empty'}${it && it === this.sel ? '.sel' : ''}${this.flash?.includes(k) ? '.flash' : ''}`, go = () => { const b = list.find((q) => R.itemSlot(q.it) === k && q.c.verdict === 'better'); if (it && this.sel !== it) this.pick(it); else if (b) this.pick(b.it); };
      return h(`button.wslot${cls}`, { style: it ? { '--q': Q[it.q].color } : {}, title: it ? R.itemName(it) : '', onclick: go }, h('div.ic', it ? img(it) : h('span', { html: glyph(k) }), it?.forge ? h('em', `+${it.forge}`) : '', good.has(k) ? h('i.upm', { html: glyph('up') }) : ''), h('small', it ? R.SLOT_NAME[k] : k === 'off' && two ? '雙手占用' : `${R.SLOT_NAME[k]}・空`));
    };
    const cell = ({ it, c }) => h(`button.cell.${c.verdict}${it === this.sel ? '.sel' : ''}`, { style: { '--q': Q[it.q].color }, title: `${R.itemName(it)}：${VERDICT[c.verdict]}`, onclick: () => this.pick(it), ondblclick: () => { if (this.edit) this.equip(it); } }, img(it), MARK[c.verdict] ? h('i', { html: glyph(MARK[c.verdict]) }) : '', it.fresh && this.edit ? h('u', '新') : '');
    const blanks = Array.from({ length: Math.max(COLS * 2, Math.ceil(list.length / COLS) * COLS) - list.length }, () => h('div.cell.blank')), tip = this.edit ? (list.length ? `${list.length} 件・綠色箭頭就是比身上的強` : '開車離開時帶走的東西會放在這裡') : '活著開車離開才是你的，回營地才能換上';
    return [h('h4', '身上'), h('div.worn', R.SLOTS.map(slot)), h('h4', this.edit ? '倉庫' : '背包', h('small', tip)), h('div.grid', list.map(cell), blanks), this.edit ? this.quick(good.size) : '', this.detail()];
  }
  /** 三個大按鈕把回營地要做的事做完：換上、拆掉、強化。 */
  quick(good) {
    const sim = this.sim, junk = good ? [] : sim.junk(), gain = junk.reduce((a, it) => a + R.salvageValue(it), 0), w = sim.char.equip.main, cap = (w.forge ?? 0) >= R.forgeCap(w), cost = R.forgeCost(w), can = !cap && sim.parts >= cost;
    const b = (cls, on, fn, a, s) => h(`button.btn${cls}`, { disabled: !on, onclick: fn }, h('b', a), h('small', s));
    return h('div.quick', b(good ? '.go' : '', good > 0, () => this.best(), good ? `換上更強的 ${good} 件` : '已經是最好的一套', good ? '自動挑每個部位最強的' : '再去搜點更好的'),
      b(junk.length ? '.hot' : '', junk.length > 0, () => this.junk(), junk.length ? `拆掉 ${junk.length} 件用不到的` : '沒有多餘的', junk.length ? `得到 ${gain} 個零件` : good ? '先換上更強的再說' : '倉庫很乾淨'),
      b(can ? '.hot' : '', can, () => this.forge(w), cap ? '武器強化到頂了' : `武器強化到 +${(w.forge ?? 0) + 1}`, cap ? '換一把品質更好的' : `要 ${cost} 個零件`));
  }

  detail() {
    const sim = this.sim, it = this.sel; if (!it) return h('div.detail.none', this.edit ? '開車去搜點東西回來。' : '還沒撿到裝備。');
    const inBag = this.list.includes(it), c = inBag ? sim.compare(it) : null, slot = R.itemSlot(it), cur = sim.char.equip[slot], cap = R.forgeCap(it), cost = R.forgeCost(it), s = R.itemStats(it), full = (it.forge ?? 0) >= cap;
    const bar = (n, v) => { const d = delta(v); return h('div.cmp', h('span', n), h('div.bar', h(`i.${d.cls}`, { style: { '--w': `${Math.min(50, Math.abs(v) * 100)}%` } })), h(`b.${d.cls}`, d.text)); }, act = h('div.acts');
    if (this.edit) {
      if (inBag) act.append(h(`button.btn${c.verdict === 'better' ? '.go' : ''}`, { disabled: c.verdict === 'blocked', onclick: () => this.equip(it) }, kbd('E'), '換上'), h('button.btn', { onclick: () => this.scrap(it) }, kbd('X'), `拆成 ${R.salvageValue(it)} 個零件`));
      act.append(h('button.btn', { disabled: full || sim.parts < cost, onclick: () => this.forge(it) }, kbd('F'), full ? '強化到頂了' : `強化 +${(it.forge ?? 0) + 1}（${cost} 零件）`));
    }
    const other = inBag && slot === 'main' && cur && R.itemCat(cur) !== R.itemCat(it), note = other ? (R.itemCat(it) === 'twoHand' ? '雙手武器：掃得更遠、招式不同，但不能拿盾。比較已經算進去。' : '單手武器：能搭配盾，擋下後會反擊。比較已經算進去。') : null;
    const name = h('div.dn', h('div.say', { 'data-v': inBag ? c.verdict : 'worn' }, inBag ? VERDICT[c.verdict] : '穿在身上'), h('b.nm', R.itemName(it), it.forge ? ` +${it.forge}` : ''), h('div.meta', h('u', { style: { '--q': Q[it.q].color } }, Q[it.q].name), `${R.CAT_NAME[R.itemCat(it)]}・${R.SLOT_NAME[slot]}・等級 ${it.lvl}`));
    const fold = () => { this.more = !this.more; this.o.sound('tick'); this.render(); if (this.more) this.el.querySelector('.nums')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    return h('div.detail', h('div.dtop', h('div.ic', { style: { '--q': Q[it.q].color } }, h('img', { src: this.o.icons.get(it), alt: '' })), name, inBag && c.verdict !== 'blocked' ? h('div.cmps', bar('攻擊', c.atk), bar('防禦', c.def)) : h('div.cmps')), note ? h('p.note', note) : '', h('div.drow', act, h(`button.fold${this.more ? '.on' : ''}`, { onclick: fold }, this.more ? '收起詳細數字' : '看詳細數字')), this.more ? this.numbers(it, s, inBag ? cur : null) : '');
  }

  numbers(it, s, cur) {
    const o = cur ? R.itemStats(cur) : null, keys = [...s.lines.map((l) => l.key), ...(o ? o.lines.map((l) => l.key).filter((k) => !s.lines.some((x) => x.key === k)) : [])];
    const rows = keys.map((k) => { const a = s.lines.find((l) => l.key === k), b = o?.lines.find((l) => l.key === k), [n, f] = LINE[k] ?? [k, (v) => v.toFixed(2)], d = o ? (a?.value ?? 0) - (b?.value ?? 0) : 0; return h('tr', h('td', n), h('td.v', a ? f(a.value) : '—'), h('td.r', a ? h('div.roll', { style: { '--r': `${a.roll / 2}%` } }) : ''), h('td.rn', a ? `${a.roll} / 200` : ''), o ? h(`td.d.${Math.abs(d) < 1e-6 ? 'eq' : d > 0 ? 'up' : 'dn'}`, Math.abs(d) < 1e-6 ? '相同' : `${d > 0 ? '+' : '−'}${f(Math.abs(d)).replace(/^\+/, '')}`) : ''); });
    const ex = [];
    if (s.burden) ex.push(['負重', s.burden.toFixed(1)]); if (s.proc) ex.push([PROC[s.proc.kind][0], `命中時 ${p1(s.proc.chance)}，爆擊必定觸發。${PROC[s.proc.kind][1]}`]); if (s.strike) ex.push([`${R.TYPE_NAME[s.strike.type]}打擊`, `每次命中追加 ${p1(s.strike.ratio)} 的${R.TYPE_NAME[s.strike.type]}傷害`]); if (s.leech) ex.push(['續命', `每次命中回復 ${s.leech.toFixed(1)} 生命`]);
    const suf = it.suf ? R.SUFFIXES[it.suf] : null; if (suf) ex.push([`詞綴「${suf.name}」`, `加強${suf.hint}`]); const [lo, hi] = Q[it.q].rolls; ex.push(['平均擲骰', `${R.averageRoll(it).toFixed(0)}（${Q[it.q].name}的範圍是 ${lo}–${hi}）`]);
    return h('div.nums', h('table', h('thead', h('tr', h('th', '屬性'), h('th.v', '數值'), h('th', { colspan: 2 }, '擲骰'), o ? h('th.d', '和身上比') : '')), h('tbody', rows)), h('dl', ex.flatMap(([a, b]) => [h('dt', a), h('dd', b)])));
  }

  // ───────────── 能力 ─────────────
  self() {
    const c = this.sim.char, s = this.sim.s, ref = R.reference(s.level), free = Math.floor(R.freeExp(c)), hit = 1 - R.evadeChance(s.acc, ref.evade), ev = R.evadeChance(ref.acc, s.evade), edit = this.edit;
    const USE = { STR: '攻擊、壓制機率', DEX: '命中、招架、反擊', AGI: '閃避、攻速', END: '生命、兩種減傷', WIS: '抵抗、魔法減傷' };
    const attr = R.ATTRS.map((a) => h('div.attr', h('b', R.ATTR_NAME[a]), h('span.val', String(c.attrs[a])), h('span.plus', s.attrs[a] - c.attrs[a] > 0.05 ? `+${(s.attrs[a] - c.attrs[a]).toFixed(1)}` : ''), h('small', USE[a]), c.auto || !edit ? '' : h('div.pm', h('button', { onclick: () => { if (R.lower(c, a)) this.touch(); } }, '−'), h('button', { disabled: !R.canRaise(c, a), onclick: () => { if (R.raise(c, a)) this.touch(); } }, '+'), h('small', `${int(R.attrStepCost(c.attrs[a]))} 經驗`))));
    const kv = (n, v, t) => h('div', h('span', n), h('b', v), h('small', t));
    const prof = ['oneHand', 'twoHand', 'light', 'heavy'].map((k) => { const v = c.prof[k], cap = R.profCap(c.level), style = k === 'oneHand' || k === 'twoHand'; return h('div.prof', h('span', R.PROF_NAME[k]), h('div.pb', h('i', { style: { width: `${Math.min(100, (v / cap) * 100)}%` } })), h('b', v.toFixed(1)), h('small', style ? R.SKILLS[k].map((q, i) => `${q.name}${v >= R.SKILL_GATES[i] ? ' ✓' : `（${R.SKILL_GATES[i]}）`}`).join('　') : k === 'light' ? '三件以上輕裝：命中、爆擊傷害、生命' : '三件以上重裝：物理減傷、生命')); });
    const auto = edit ? h('label.auto', h('input', { type: 'checkbox', checked: c.auto, onchange: (e) => { c.auto = e.target.checked; if (c.auto) R.autoAllocate(c); this.touch(); } }), '自動配點', c.auto ? '' : h('em', `可用經驗 ${int(free)}`)) : '';
    return [h('div.sec', h('h4', '屬性'), auto, h('div.attrs', attr)),
      h('div.sec', h('h4', '戰鬥數值', h('small', '對上同等級的敵人')), h('div.kvs', kv('攻擊基礎傷害', s.adb.toFixed(1), `配點 ${s.attrPart.toFixed(0)}＋熟練 ${s.profPart.toFixed(0)}＋武器 ${s.gearPart.toFixed(0)}`), kv('命中率', p1(hit), `命中評分 ${s.acc.toFixed(1)}`), kv('爆擊率', p1(s.crit1), `每段 +${pct(0.5 * (1 + s.critDmg), 0)}，續段 ${p1(s.crit2)}`), kv('出手時間', `${s.swing.toFixed(2)} 秒`, `攻速加成 ${p1(s.aspdBonus)}`), kv('閃避率', p1(ev), `評分 ${s.evade.toFixed(1)}，負重 ${s.burden.toFixed(0)}`), kv('格擋率', p1(R.interceptChance(ref.acc, s.block)), `評分 ${s.block.toFixed(1)}`), kv('招架率', p1(R.interceptChance(ref.acc, s.parry)), `評分 ${s.parry.toFixed(1)}`), kv('抵抗率', p1(R.interceptChance(ref.acc, s.resist)), `評分 ${s.resist.toFixed(1)}`), kv('物理減傷', p1(s.phys), `裝備 ${p1(s.gearPhys)}、屬性 ${p1(s.attrPhys)}`), kv('魔法減傷', p1(s.mag), `裝備 ${p1(s.gearMag)}、屬性 ${p1(s.attrMag)}`))),
      h('div.sec', h('h4', '熟練度', h('small', `上限 ${R.profCap(c.level).toFixed(1)}，用什麼就練什麼`)), prof)];
  }
  touch() { this.sim.refresh(); this.o.sound('tick'); this.o.onChange(); this.render(); }

  // ───────────── 每一下傷害怎麼來的 ─────────────
  log() {
    const l = this.sim.log ?? []; if (!l.length) return [h('div.detail.none', '出去打過一次之後，這裡會列出每一下傷害怎麼算出來。')];
    const i = Math.min(this.logSel, l.length - 1), e = l[i], r = e.r, mine = r.who === 'player', top = Math.max(1, ...r.steps.map((q) => q.v));
    const word = { hit: '命中', glance: '擦過', miss: '落空', parry: mine ? '被招架' : '招架', evade: '閃過', block: '格擋', partblock: '擋下一半', partparry: '招架一半', partevade: '閃過一半', partresist: '部分抵抗' };
    const list = h('div.lg', l.map((q, k) => h(`button.${q.r.who}${k === i ? '.on' : ''}`, { onclick: () => { this.logSel = k; this.o.sound('tick'); this.render(); } }, h('span', q.r.who === 'player' ? `${q.skill ?? '普攻'} → ${q.name}` : `${q.name} ${q.skill}`), h('b', q.r.total ? int(q.r.total) : word[q.r.outcome]))));
    const how = (q) => (q.k === 'base' || q.k === 'exec' || q.k === 'cap' ? '' : q.k === 'mit' ? `× (1 − ${p1(q.p)})` : q.k === 'strike' ? `＋ ${p1(q.f)}` : `× ${q.f.toFixed(2)}`);
    const steps = r.steps.map((q) => h(`div.st.k-${q.k}`, h('span', q.label), h('em', how(q)), h('div.sb', h('i', { style: { width: `${Math.max(1, (q.v / top) * 100)}%` } })), h('b', q.v < 10 ? q.v.toFixed(1) : int(q.v))));
    const dice = mine ? `命中骰兩顆，每顆命中率 ${p1(r.pHit)}` : '你的閃避、格擋、招架各擲兩次';
    return [h('div.logs', list, h('div.calc', h('h4', mine ? `你的${e.skill ?? '普攻'}打在${e.name}身上` : `${e.name}的${e.skill}打在你身上`), h('p', `${dice}，結果：${word[r.outcome] ?? r.outcome}`), steps, h('div.sumup', h('span', '最後傷害'), h('b', int(r.total)))))];
  }
}
