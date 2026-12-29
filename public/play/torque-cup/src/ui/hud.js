// 戰鬥畫面的介面：耐久條、狀態、程式卡、飄字、控制鈕。數字全部來自重播事件。
import { h, icon, num, calm } from './dom.js';
import { chipIcon } from './shop.js';
import { chipCost, timingShort } from './text.js';
import { CHIPS } from '../rules/data.js';
import { T } from '../rules/tuning.js';

const FOE_ST = { stun: '當機', blind: '鏡頭被遮', poison: '漏電', bleed: '漏油', pa: '破甲', imperil: '裝甲變薄', weaken: '火力變弱', glue: '黏住', mute: '斷訊', el_fire: '燒軟', el_cold: '凍住', el_elec: '反應變慢', el_wind: '看不清楚' };
const MY_ST = { barrier: '護盾', regen: '修復中', haste: '超頻', frenzy: '催油門', spark: '備用電池', overwhelm: '壓制', acid: '酸蝕', stun: '當機' };
// 模組的效果還在時，程式會自動跳過它
const ACTIVE = { barrier: ['p', 'barrier'], repair: ['p', 'regen'], overclock: ['p', 'haste'], frenzy: ['p', 'frenzy'], backup: ['p', 'spark'], jam: ['e', 'weaken'], loosen: ['e', 'imperil'], glue: ['e', 'glue'], mute: ['e', 'mute'], spray: ['e', 'blind'] };
const OC_MAX = 250;

export class Hud {
  // o：{ me, def, no, program, derived, quick, onSkip }
  constructor(app, o) {
    this.app = app; this.o = o; this.lanes = {}; this.chips = { p: new Map(), e: new Map() }; this.k = { p: 1, e: 1 }; this.lag = { p: 1, e: 1 }; this.chg = null; this.act = null; this.over = false; this.word = null;
    const bar = (w, name) => { const cur = h('i.cur'), lag = h('i.lag'), n = h('b'), sts = h('div.sts'); return { cur, lag, n, sts, el: h('div.hbar.' + w, h('div.nm', h('span', name), n), h('div.bar', lag, cur), sts) }; };
    this.b = { p: bar('p', o.me), e: bar('e', o.def.name) };
    this.cards = o.program.map((x) => { const c = CHIPS[x.chip], dead = c.kind === 'skill' && c.style !== o.derived.style, small = h('small', dead ? '手臂不對，用不了' : timingShort(x.timing)), f = h('i.f'); return { x, c, dead, small, f, text: small.textContent, cost: chipCost(x.chip, o.derived).n, el: h('div.panel.dc', { cls: c.kind + (dead ? ' dead' : '') }, h('div.top', chipIcon(x.chip), h('b', c.name)), small, f) }; });
    this.basic = h('div.panel.dc.basic', h('div.top', h('span.chip-i', icon('basic')), h('b', '普攻')), h('small', '都不行就揮拳'));
    const gauge = (cls, name) => { const i = h('i'), b = h('b'); return { i, b, el: h('div.gg', { cls }, h('span', name), h('span.m', i), b) }; };
    this.g = { oc: gauge('oc', '壓力'), mp: gauge('mp', '電量') };
    this.clock = h('b', '0'); this.clockEl = h('div.clock', this.clock, h('small', `／${T.maxTicks} 回合`));
    this.pauseB = h('button.round', { onclick: () => this.pause(), title: '暫停（空白鍵）', 'aria-label': '暫停' }, icon('pause'));
    this.speedB = [1, 2, 4].map((v) => h('button.round', { onclick: () => this.setSpeed(v), title: `${v} 倍速（按 ${v}）`, 'aria-label': `${v} 倍速` }, `×${v}`));
    this.ctl = h('div.ctl', this.pauseB, this.speedB, h('button.round', { onclick: () => this.skip(), title: '直接看結果（S）', 'aria-label': '直接看結果' }, icon('skip')), app.soundBtn());
    this.pops = h('div.pops');
    this.el = h('main.hud', this.pops, this.b.p.el, this.b.e.el, this.clockEl, h('div.deck', h('div.cards', this.cards.map((c) => c.el), this.basic), h('div.panel.gauges', this.g.oc.el, this.g.mp.el)), this.ctl);
    addEventListener('keydown', (this.key = (e) => { if (e.metaKey || e.ctrlKey || e.altKey || this.over) return; if (e.key === ' ') { e.preventDefault(); this.pause(); } else if (['1', '2', '4'].includes(e.key)) this.setSpeed(+e.key); else if (e.key === 's' || e.key === 'S') this.skip(); }));
    this.setSpeed(app.settings.speed, true);
  }
  destroy() { removeEventListener('keydown', this.key); }
  get rem() { return parseFloat(getComputedStyle(document.documentElement).fontSize); }

  // ---------- 控制 ----------
  setSpeed(v, quiet) { this.app.settings.speed = v; this.speedB.forEach((b, i) => b.classList.toggle('on', [1, 2, 4][i] === v)); if (this.view) { this.view.speed = v; if (this.view.paused) this.pause(); } if (!quiet) { this.app.sfx('ui'); this.app.save(); } }
  pause() { const v = this.view; if (!v || v.done) return; v.paused = !v.paused; this.app.sfx('ui'); this.app.sound.duck(v.paused ? 0.35 : 1); this.pauseB.replaceChildren(icon(v.paused ? 'play' : 'pause')); this.pauseB.classList.toggle('on', v.paused); this.pauseB.title = v.paused ? '繼續（空白鍵）' : '暫停（空白鍵）'; }
  skip() { if (!this.view || this.view.done) return; this.app.sfx('click'); if (this.view.paused) this.pause(); this.view.skip(); }

  // ---------- BattleView 會呼叫的介面 ----------
  start(view) {
    this.view = view; view.speed = this.app.settings.speed; const o = this.o; this.px = this.rem;
    for (const w of ['p', 'e']) this.b[w].n.textContent = num(view.hpMax[w]); this.gauges(view.oc, view.mp);
    if (!o.quick) this.el.classList.add('intro'); if (!o.quick) this.el.append(h('div.vs', h('div.ribbon', h('small', o.no), h('h2.hv', o.def.name), h('p', `「${o.intro}」`))));
  }
  frame(v, dt) {
    const t = Math.ceil(Math.min(v.o.result.time, v.ticks())); // 跟結果頁的「打了幾回合」同一種算法
    if (t !== this.t) { this.t = t; this.clock.textContent = t; this.clockEl.classList.toggle('late', t >= T.maxTicks - 10); }
    for (const w of ['p', 'e']) {
      if (this.lag[w] > this.k[w]) { this.lag[w] = Math.max(this.k[w], this.lag[w] - dt * (0.12 + (this.lag[w] - this.k[w]) * 2.2)); this.b[w].lag.style.transform = `scaleX(${this.lag[w]})`; } else if (this.lag[w] < this.k[w]) { this.lag[w] = this.k[w]; this.b[w].lag.style.transform = `scaleX(${this.k[w]})`; }
      for (const [id, c] of this.chips[w]) { const s = v.st[w][id]; if (s && s.ticks > 0 && s.ticks < 900) c.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, (s.until - v.pt) / (s.ticks * v.tk)))})`; }
    }
    if (this.chg) this.chg.i.style.transform = `scaleX(${Math.min(1, (v.pt - this.chg.from) / this.chg.dur)})`;
    if (this.act && v.pt > this.act.until) { this.act.el.classList.remove('act'); this.act = null; }
    this.app.sound.crowdLevel(v.paused ? 0.1 : v.cheer);
  }
  sync(v) { this.el.classList.remove('intro'); this.pops.replaceChildren(); this.charge(null); for (const w of ['p', 'e']) { this.hp(w, v.hp[w], v.hpMax[w], true); this.status(w, v.st[w]); } this.gauges(v.oc, v.mp); this.el.querySelectorAll('.vs, .shout, .bigword').forEach((e) => e.remove()); }
  hp(w, hp, max, quiet) {
    const b = this.b[w], k = hp / max; this.k[w] = k; b.cur.style.transform = `scaleX(${k})`; b.n.textContent = num(hp); b.el.classList.toggle('low', k > 0 && k < 0.25); if (quiet) { this.lag[w] = k; b.lag.style.transform = `scaleX(${k})`; }
  }
  status(w, map) {
    const C = this.chips[w], N = w === 'p' ? MY_ST : FOE_ST;
    for (const [id, c] of C) if (!map[id]) { c.el.remove(); C.delete(id); }
    for (const id in map) {
      if (!N[id]) continue; const n = map[id].n, text = N[id] + (id === 'pa' || id === 'overwhelm' || id === 'acid' ? ` ${n}` : ''); let c = C.get(id);
      if (!c) { const bar = h('i.t'), t = h('span'); c = { bar, t, el: h('span.stc', { cls: w === 'p' && (id === 'acid' || id === 'stun') ? 'bad' : 'good' }, icon(id), t, bar) }; if (!(map[id].ticks > 0 && map[id].ticks < 900)) bar.style.display = 'none'; C.set(id, c); this.b[w].sts.append(c.el); }
      if (c.t.textContent !== text) c.t.textContent = text;
    }
    this.sync2();
  }
  gauges(oc, mp) { const G = this.g, m = this.o.derived.mp; G.oc.i.style.transform = `scaleX(${Math.min(1, oc / OC_MAX)})`; G.oc.b.textContent = oc; G.mp.i.style.transform = `scaleX(${m ? Math.max(0, mp / m) : 0})`; G.mp.b.textContent = mp; this.sync2(); }
  // 每張程式卡現在能不能用
  sync2() {
    const v = this.view; if (!v) return;
    for (const c of this.cards) {
      if (c.dead) continue; const id = c.x.chip, wait = (v.cds[id] || 0) - v.turns, A = ACTIVE[id], on = A && v.st[A[0]][A[1]], poor = c.c.kind === 'module' && v.mp < c.cost;
      const text = on ? '作用中' : wait > 99 ? '用過了' : wait > 0 ? `再 ${wait} 下才能用` : poor ? '電量不夠' : c.text, k = wait > 0 ? 0 : c.c.kind === 'skill' ? Math.min(1, v.oc / c.cost) : poor ? 0 : 1;
      if (c.small.textContent !== text) c.small.textContent = text; c.f.style.transform = `scaleX(${k})`; c.el.classList.toggle('cd', wait > 0 || poor); c.el.classList.toggle('rdy', k >= 1 && !on);
    }
  }
  program(slot, v) { const el = slot < 0 ? this.basic : this.cards[slot] && this.cards[slot].el; if (!el) return; if (this.act) this.act.el.classList.remove('act'); el.classList.add('act'); this.act = { el, until: v.pt + 0.62 }; }

  // 飄字分三欄：大數字在正中，小數字靠場中央，文字在外側。照實際寬高排，同一欄出現新的，舊的就往上讓
  pop(pos, text, cls, o = {}) {
    const v = this.view; if (!v || this.pops.childElementCount > 26) return;
    const [hx, hy] = v.R.toScreen(pos), r = this.px, side = o.side || 'e', out = side === 'p' ? -1 : 1, word = cls.startsWith('word'), col = word ? 'w' : o.small ? 's' : 'n';
    const life = (word ? 1.15 : 0.95) / Math.min(2.2, v.speed), k = o.scale || 1, top = 9.5 * r, lim = side === 'e' && this.chg ? 13.2 * r : top - r, L = (this.lanes[side] = (this.lanes[side] || []).filter((a) => a.el.isConnected));
    const el = h('div.pp', { cls: cls + (o.small ? ' small' : ''), style: { '--d': life + 's' } }, h('span', word ? text : h('b', typeof text === 'number' ? num(text) : text), o.tag ? h('small', o.tag) : null));
    this.pops.append(el); setTimeout(() => el.remove(), life * 1000 + 40);
    const q = { el, k, col, w: el.offsetWidth * k, h: el.offsetHeight * k, dx: col === 'n' ? (((o.jitter || 0) % 3) - (o.jitter ? 1 : 0)) * 1.4 * r : 0, y: Math.max(hy, top + 5.4 * r) + (col === 's' && side === 'p' ? 2 * r : 0) };
    L.push(q);
    const half = L.reduce((m, a) => (a.col === 'n' ? Math.max(m, a.w * 0.58 + Math.abs(a.dx)) : m), 1.7 * r); // 中間那欄現在有多寬（剛跳出來會放大一成六），兩邊就讓開多少
    let roof = q.y - q.h / 2;
    for (let i = L.length - 1; i >= 0; i--) {
      const a = L[i]; if (a.col === col && a !== q) { a.y = Math.min(a.y, roof - a.h / 2); roof = a.y - a.h / 2; if (a.y < lim) a.el.classList.add('gone'); }
      const dx = a.col === 'n' ? a.dx : (half + a.w / 2 + 0.6 * r) * (a.col === 'w' ? out : -out), x = Math.max(a.w / 2 + r, Math.min(innerWidth - a.w / 2 - r, hx + dx)); // 都跟著機器人現在的位置，欄與欄才不會錯開
      if (a !== q) a.el.style.transition = 'transform .07s ease-out, opacity .12s';
      a.el.style.transform = `translate(${x}px, ${Math.max(top, a.y)}px) translate(-50%, -50%) scale(${a.k})`;
    }
  }
  shout(side, text, kind) { const old = this.el.querySelector('.shout.' + side); if (old) old.remove(); const s = h('div.shout.' + side, { cls: kind }, text); this.el.append(s); setTimeout(() => s.remove(), 1060); }
  charge(name, sec) {
    if (this.chg) { this.chg.el.remove(); this.chg = null; } if (!name) return; const i = h('i'), el = h('div.chg', h('div.r', icon('charge'), `${name}　蓄力中`), h('div.m', i)); for (const a of this.lanes.e || []) if (a.y < 13.2 * this.px) a.el.classList.add('gone'); this.b.e.el.append(el); this.chg = { el, i, from: this.view.pt, dur: sec };
  }
  big(text, cls = '', ms = 860) { if (this.word) this.word.remove(); const w = (this.word = h('div.bigword', { cls }, text)); this.el.append(w); setTimeout(() => w.remove(), ms); }
  fight() { this.el.classList.remove('intro'); this.el.querySelectorAll('.vs').forEach((e) => e.remove()); this.big('開打！'); }
  phase(name, quiet) { this.b.e.el.querySelector('.nm span').textContent = `${this.o.def.name}・${name.replace('黃金', '').replace('型態', '')}`; if (!quiet) this.big(`${name}！`, 'p2', 1700); }
  ko(who) { this.over = true; this.el.classList.add('over'); this.big(who === 'e' ? 'K.O.！' : '停機……', 'k', 1900); }
}
export const reduced = calm;
