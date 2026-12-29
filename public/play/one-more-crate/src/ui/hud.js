// 趟中的介面。上方一直掛著同一個問題：現在走，還是再搜一箱？其他東西都是用來回答它的。
import * as R from '../rules/index.js';
import { ZONES } from '../game/map.js';
import { USE, digTime, wakes } from '../game/run.js';
import { glyph } from './glyphs.js';
import { MiniMap } from './minimap.js';
import { delta, h, int, isPad, kbd, setCls, setText, setVar } from './dom.js';

const Q = R.QUALITIES;
export const VERDICT = { better: '比身上的強', trade: '各有長短', worse: '不如身上的', same: '一樣強', blocked: '雙手武器不能拿盾' };
/** 秒數：一分鐘以上寫成 1:12。 */
export const mmss = (t) => (t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${Math.max(0, Math.floor(t))} 秒`);
/** 邊緣指標大約多寬（以 900 高的畫面算）：圖示和秒數，加上紅點。 */
const markW = (n) => (n > 5 ? 108 : 76 + 11.5 * n);
const again = (n, k) => { n.classList.remove(k); void n.offsetWidth; n.classList.add(k); };

export class Hud {
  constructor(root, o) {
    this.o = o; this.card = null; this.bannerQ = []; this.callQ = []; this.callT = 0; this.hpShown = 1; this.seen = new Map(); const key = kbd, ic = (g) => h('div.ic', { html: glyph(g) });
    // 下方：生命、衝勁、招式
    this.skills = [0, 1, 2].map((i) => {
      const s = { i, box: h('div.slot.skill'), ic: h('div.ic'), cd: h('div.cd'), num: h('div.num'), cost: h('div.cost'), name: h('div.name'), key: key(String(i + 1)) };
      s.box.append(s.ic, s.cd, s.num, s.cost, s.name, i === 0 ? h('div.keys', s.key, h('span.alt.mo', { html: glyph('mouseR') })) : h('div.keys', s.key)); return s;
    });
    this.potion = { box: h('div.slot.potion'), n: h('div.count'), cd: h('div.cd'), num: h('div.num') }; this.potion.box.append(ic('kit'), this.potion.cd, this.potion.num, this.potion.n, h('div.name', '急救包'), h('div.keys', key('Q')));
    this.dodge = h('div.slot.dodge', ic('dodge'), h('div.name', '閃身'), h('div.keys', key('空白')));
    this.hp = { bar: h('div.hp'), txt: h('span') }; this.hp.bar.append(h('i.back'), h('i.trail'), h('i.fill'), this.hp.txt); this.oc = h('div.oc', h('i.fill'), h('b.t1'), h('b.t2'), h('span.lbl', '衝勁'));
    this.bottom = h('div.bottom', h('div.side', this.dodge, this.potion.box), h('div.bars', this.hp.bar, this.oc), h('div.side', this.skills.map((s) => s.box)));
    // 上方：沙暴倒數，和兩個選項各剩多少時間
    this.stormT = h('b'); this.stormS = h('span'); this.storm = h('div.storm', h('i', { html: glyph('storm') }), this.stormT, this.stormS);
    const opt = (cls, g, name) => { const q = { el: h(`div.opt.${cls}`), ic: h('i.ic', { html: glyph(g) }), t: h('b'), name: h('small', name), foes: h('div.foes') }; q.el.append(q.ic, h('div', q.name, q.t), q.foes); return q; };
    this.go = opt('go', 'jeep', '現在走'); this.more = opt('more', 'gem', '再搜一箱'); this.ask = h('div.ask', '走？還是再搜一箱？'); this.tc = h('div.tc', this.storm, h('div.opts', this.go.el, this.more.el), this.ask);
    // 左上：等級；右上：按鈕與直條地圖；左下：這趟撿到的
    this.seal = h('div.seal', h('b', '1'), h('small', '級')); this.xp = h('div.xp', h('i')); this.zone = h('div.zone'); this.tl = h('div.tl', this.seal, h('div', this.zone, this.xp)); this.mini = new MiniMap();
    this.tr = h('div.tr', h('div.btns', h('button.ibtn', { onclick: () => o.onBag(), title: '看看這趟撿到的' }, h('span', { html: glyph('bag') }), key('B')), h('button.ibtn', { onclick: () => o.onPause(), title: '暫停' }, h('span', { html: glyph('gear') }), key('Esc'))), h('div.mapbox', h('small', '深處'), this.mini.el, h('small', '吉普車')));
    this.stakeN = h('b', '0'); this.stakeP = h('b', '0'); this.stakeS = h('small'); this.tiles = h('div.tiles'); this.stake = h('div.stake', h('div.hd', h('i', { html: glyph('bag') }), h('span', '這趟撿到'), this.stakeN, h('span', '件'), h('i.pt', { html: glyph('part') }), this.stakeP), this.tiles, this.stakeS); this.feed = h('div.feed');
    this.left = h('div.leftcol', this.feed, this.stake);
    // 貼在東西旁邊的
    this.prompt = { el: h('div.prompt'), ring: h('div.ring', key('E')), nm: h('b'), ly: h('div.ly'), sub: h('small'), wake: h('em') }; this.prompt.el.append(this.prompt.ring, h('div.tx', this.prompt.nm, this.prompt.ly, this.prompt.sub), this.prompt.wake);
    const mk = (cls, g) => { const q = { el: h(`div.mk.${cls}`), ic: h('i.ic', { html: glyph(g) }), t: h('b'), foes: h('div.foes'), arrow: h('i.arw'), x: 0, y: 0 }; q.el.append(q.arrow, q.ic, q.t, q.foes); return q; };
    this.mJeep = mk('jeep', 'jeep'); this.mNext = mk('next', 'gem'); this.banner = h('div.banner'); this.call = h('div.call'); this.hint = h('div.hint');
    this.el = h('div.hud', h('div.marks', this.mJeep.el, this.mNext.el, this.prompt.el), this.tl, this.tc, this.tr, this.bottom, this.left, this.banner, this.call, this.hint); root.append(this.el);
  }

  show(on) { setCls(this.el, 'on', on); }
  cmp(sim, it) { let c = this.seen.get(it.id); if (!c) { c = sim.compare(it); this.seen.set(it.id, c); } return c; }

  // ───────────── 每影格 ─────────────
  update(sim, dt, view) {
    const run = sim.run; if (!run) return; const p = sim.p, s = sim.s, r = Math.max(0, p.hp / s.maxHp);
    this.hpShown = r > this.hpShown ? r : this.hpShown + (r - this.hpShown) * Math.min(1, dt * 3.4);
    setVar(this.hp.bar, '--v', r.toFixed(4)); setVar(this.hp.bar, '--t', this.hpShown.toFixed(4)); setText(this.hp.txt, `${int(Math.max(0, p.hp))} / ${int(s.maxHp)}`); setCls(this.hp.bar, 'low', r < 0.32 && !p.dead);
    setVar(this.oc, '--v', (p.oc / R.OVERCHARGE_MAX).toFixed(3));
    const list = R.SKILLS[s.style]; setVar(this.oc, '--a', (list[0].cost / R.OVERCHARGE_MAX).toFixed(3)); setVar(this.oc, '--b', (list[2].cost / R.OVERCHARGE_MAX).toFixed(3)); setCls(this.oc, 'hot', p.oc >= list[2].cost);
    for (const k of this.skills) {
      const q = sim.skillInfo(k.i); if (k.key0 !== q.key) { k.key0 = q.key; k.ic.innerHTML = glyph(q.key); }
      setText(k.name, q.name); setCls(k.box, 'locked', !q.open); setCls(k.box, 'cool', q.open && q.left > 0.05); setCls(k.box, 'ready', q.ready); setCls(k.box, 'cold', q.open && q.left <= 0 && p.oc < q.cost);
      setVar(k.cd, '--c', q.open ? Math.max(0, q.left / q.total).toFixed(3) : (1 - Math.min(1, sim.char.prof[s.style] / q.gate)).toFixed(3)); setText(k.num, q.open && q.left > 0.05 ? (q.left < 1 ? q.left.toFixed(1) : String(Math.ceil(q.left))) : '');
      const tag = q.open ? `${q.key}${q.cost}` : `${s.style}${Math.floor(sim.char.prof[s.style])}/${q.gate}`; if (k.c0 !== tag) { k.c0 = tag; k.cost.innerHTML = q.open ? `${glyph('rush')}${q.cost}` : `${glyph('lock')}${Math.floor(sim.char.prof[s.style])}/${q.gate}`; k.box.title = q.open ? `${q.name}：${q.text}` : `${R.PROF_NAME[s.style]}熟練到 ${q.gate} 就學會。用這類武器打中敵人，熟練就會增加。`; }
      if (k.was === false && q.ready) again(k.box, 'ping'); k.was = q.ready;
    }
    setText(this.potion.n, String(p.potions)); setCls(this.potion.box, 'empty', p.potions <= 0); setCls(this.potion.box, 'urge', r < 0.4 && p.potions > 0 && p.potionCd <= 0 && !p.dead);
    const cd = R.POTION.cooldownTurns * R.TIME.turnSeconds; setVar(this.potion.cd, '--c', Math.max(0, p.potionCd / cd).toFixed(3)); setCls(this.potion.box, 'cool', p.potionCd > 0.05 && p.potions > 0); setText(this.potion.num, p.potionCd > 0.05 && p.potions > 0 ? String(Math.ceil(p.potionCd)) : '');
    const L = sim.char.level, a = R.totalExpAt(L), b = R.totalExpAt(L + 1); setText(this.seal.firstChild, String(L)); setVar(this.xp, '--v', Math.min(1, Math.max(0, (sim.char.exp - a) / (b - a))).toFixed(3)); setText(this.zone, ZONES[run.zone].name);
    this.decide(sim, dt); this.bag(sim, r); this.mini.draw(sim, dt); if (view) { this.near(sim, view); this.point(sim, view, dt); }
    this.cardTick(dt); this.bannerTick(dt); this.callTick(sim, dt);
  }

  /** 沙暴還有多久、現在走和再搜一箱各剩多少時間。 */
  decide(sim, dt) {
    const run = sim.run, p = sim.p, L = run.left, got = run.bag.length > 0 || run.parts > 0, nx = run.next;
    setText(this.stormT, L > 0 ? mmss(L) : run.inStorm ? '沙暴裡' : `${Math.max(0, Math.round(run.front - p.z))} 公尺`); setText(this.stormS, L > 0 ? '後，沙暴蓋住吉普車' : run.inStorm ? '一直掉血，越晚越痛' : '沙暴離你這麼近'); this.storm.dataset.k = L > 60 ? 'far' : L > 30 ? 'mid' : L > 0 ? 'near' : run.inStorm ? 'in' : 'hit';
    const put = (o, t, foes) => { const bad = t < 0; setText(o.t, bad ? `沙暴裡走 ${Math.ceil(-t)} 秒` : `剩 ${mmss(t)}`); o.el.dataset.k = bad ? 'bad' : t < 20 ? 'near' : 'ok'; dots(o.foes, foes); };
    setCls(this.go.el, 'none', !got); if (got) { setText(this.go.name, '現在走，到車上'); put(this.go, L - run.way.secs, run.way.foes); } else { setText(this.go.name, '現在走'); setText(this.go.t, '什麼都沒帶到'); this.go.el.dataset.k = 'ok'; dots(this.go.foes, 0); }
    setCls(this.more.el, 'none', !nx); if (nx) { setText(this.more.name, '再搜一箱才走'); put(this.more, L - nx.secs - nx.dig - nx.back, nx.foes); setVar(this.more.el, '--q', Q[nx.c.grade].color); } else { setText(this.more.name, '再搜一箱'); setText(this.more.t, '全部翻完了'); this.more.el.dataset.k = 'ok'; dots(this.more.foes, 0); }
    if (this.askT > 0) { this.askT -= dt; if (this.askT <= 0 || run.digging || run.board > 0) { this.askT = 0; setCls(this.tc, 'asking', false); setCls(this.el, 'asking', false); } }
  }

  /** 左下角：死了就沒了的那些東西。 */
  bag(sim, r) {
    const B = sim.run.bag; setText(this.stakeN, String(B.length)); setText(this.stakeP, String(sim.run.parts)); setCls(this.stake, 'on', B.length > 0 || sim.run.parts > 0); setCls(this.stake, 'risk', r < 0.35 && !sim.p.dead && B.length > 0);
    if (this.bagN === B.length) return; this.bagN = B.length; const l = B.map((it) => ({ it, c: this.cmp(sim, it) })).sort((x, y) => (y.c.verdict === 'better') - (x.c.verdict === 'better') || y.it.q - x.it.q || y.c.score - x.c.score), good = l.filter((q) => q.c.verdict === 'better').length;
    const show = l.length > 8 ? 7 : 8; this.tiles.replaceChildren(...l.slice(0, show).map(({ it, c }) => h('div.tile', { style: { '--q': Q[it.q].color }, title: R.itemName(it) }, h('img', { src: this.o.icons.get(it), alt: '' }), c.verdict === 'better' ? h('i', { html: glyph('up') }) : '')), l.length > show ? h('div.tile.rest', `+${l.length - show}`) : ''); setText(this.stakeS, good ? `${good} 件比身上的強，帶回營地就能換上` : '帶回營地才是你的');
  }

  /** 靠近箱子或吉普車時，貼在旁邊的按鍵提示。 */
  near(sim, view) {
    const at = sim.run.at, P = this.prompt, p = sim.p, ok = at && !p.dead && p.state !== 'attack' && p.state !== 'skill'; setCls(P.el, 'on', !!ok); if (!ok) return;
    if (at.kind === 'crate') {
      const c = at.c, dig = p.using?.kind === 'dig', q = Q[c.grade], n = wakes(sim, c), left = c.layers - c.open, [x, y] = view.project(c.x, 2.0, c.z); this.stick(P.el, x, y); setVar(P.el, '--q', q.color); setVar(P.ring, '--p', Math.max(0, Math.min(1, c.t / digTime(c))).toFixed(3)); setCls(P.el, 'off', false); setCls(P.el, 'mute', false); setCls(P.el, 'busy', dig);
      const id = `${c.id}/${c.open}`; if (P.id !== id) { P.id = id; setText(P.nm, c.safe ? '船長的保險箱' : `${q.name}箱`); P.ly.replaceChildren(...Array.from({ length: c.layers }, (_, j) => h(`i${j < c.open ? '.done' : ''}${j === c.layers - 1 ? '.last' : ''}`, { style: { '--l': Q[Math.max(0, c.grade - (c.layers - 1 - j))].color } }))); }
      if (left > 0) setText(P.sub, left === 1 ? `壓箱底：${R.SLOT_NAME[c.sign]}的裝備` : `再翻 ${left} 層，壓箱底是${R.SLOT_NAME[c.sign]}的裝備`); setText(P.wake, n ? `這一下會吵醒 ${n} 隻` : ''); setCls(P.wake, 'on', n > 0);
    } else { const J = sim.map.jeep, [x, y] = view.project(J.x, 2.7, J.z); this.stick(P.el, x, y); P.id = 'jeep'; setVar(P.el, '--q', '#17b8a8'); setVar(P.ring, '--p', Math.min(1, sim.run.board / USE.board).toFixed(3)); setCls(P.el, 'off', !at.ok); setCls(P.el, 'busy', sim.run.board > 0); setCls(P.el, 'mute', !at.ok && sim.run.t < 14); setText(P.nm, at.ok ? '開車離開' : '還不能走'); if (P.ly.firstChild) P.ly.replaceChildren(); setText(P.sub, at.ok ? `帶走 ${sim.run.bag.length} 件裝備、${sim.run.parts} 個零件` : '先去搜點東西再走'); setText(P.wake, ''); setCls(P.wake, 'on', false); }
  }
  stick(el, x, y) { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; }

  /** 畫面邊緣的兩個指標：吉普車、下一箱。照走得過去的路指，不是直線。 */
  point(sim, view, dt) {
    const run = sim.run, p = sim.p, nav = sim.map.nav, nx = run.next, busy = sim.calm < 0.3 && sim.enemies.some((e) => !e.dead && e.alert); setCls(this.el, 'fight', busy);
    if ((this.navT = (this.navT ?? 0) - dt) <= 0) { this.navT = 0.2; this.aJ = nav.steer(nav.home, p.x, p.z); if (nx) { if (this.nid !== nx.c.id || this.nmap !== sim.map) { this.nid = nx.c.id; this.nmap = sim.map; this.nf = nav.field(...nx.c.stand); } this.aN = nav.steer(this.nf, p.x, p.z); } }
    const J = sim.map.jeep, far = run.way.secs > 1.4, got = run.bag.length > 0 || run.parts > 0; this.mark(this.mJeep, view, J.x, 2.5, J.z, this.aJ, far && got && !p.dead, dt, sim); setText(this.mJeep.t, `${Math.round(run.way.secs)} 秒`); dots(this.mJeep.foes, run.way.foes);
    const on = nx && !(run.at?.kind === 'crate') && !p.dead; if (nx) { setVar(this.mNext.el, '--q', Q[nx.c.grade].color); setText(this.mNext.t, `${Math.round(nx.secs)} 秒`); dots(this.mNext.foes, nx.foes); if (this.nsig !== nx.c.sign) { this.nsig = nx.c.sign; this.mNext.ic.innerHTML = glyph(nx.c.sign); } this.mark(this.mNext, view, nx.c.x, 2.2, nx.c.z, this.aN, on, dt, sim); } else setCls(this.mNext.el, 'on', false);
  }
  /** 左下角是撿到的東西（cx0、cy0 圍出來的那一塊），指標不躲到它後面。 */
  mark(m, view, x, y, z, dir, on, dt, sim) {
    setCls(m.el, 'on', !!on); if (!on) return; const W = view.engine.width, H = view.engine.height, k = H / 900, [sx, sy, sz] = view.project(x, y, z), L = 90 * k, Rr = 190 * k, T = 190 * k, B = 190 * k, cx0 = 420 * k, cy0 = H - 330 * k, inside = sz < 1 && sx > L && sx < W - Rr && sy > T && sy < H - B && !(sx < cx0 && sy > cy0); let tx = sx, ty = sy;
    if (!inside) { const p = sim.p, a = dir ?? 0, [ax, ay] = view.project(p.x + Math.sin(a) * 3, 0, p.z + Math.cos(a) * 3), [cx, cy] = view.project(p.x, 0, p.z), dx = ax - cx, dy = ay - cy, l = Math.hypot(dx, dy) || 1, ox = W / 2, oy = H * 0.5; let q = Math.min((dx > 0 ? W - Rr - ox : ox - L) / Math.max(1e-3, Math.abs(dx / l)), (dy > 0 ? H - B - oy : oy - T) / Math.max(1e-3, Math.abs(dy / l)));
      if (dx < 0 && dy > 0) { const u = (ox - cx0) / (-dx / l), v = (cy0 - oy) / (dy / l); q = Math.min(q, Math.max(u, v)); }
      tx = ox + (dx / l) * q; ty = oy + (dy / l) * q; setVar(m.arrow, '--a', `${(Math.atan2(dy, dx) * 57.3).toFixed(0)}deg`); setVar(m.arrow, '--x', (dx / l).toFixed(2)); setVar(m.arrow, '--y', (dy / l).toFixed(2)); }
    // 兩個指標擠在同一邊時，下一箱讓到吉普車旁邊；旁邊沒位置就錯開上下
    if (m === this.mNext && this.mJeep.el._c?.on) { const j = this.mJeep, w = markW(sim.run.next.foes) * k, gap = (markW(sim.run.way.foes) * k + w) / 2 + 20 * k; if (Math.abs(tx - j.x) < gap && Math.abs(ty - j.y) < 40 * k) { if (j.x + gap + w / 2 < W - 145 * k) { tx = j.x + gap; ty = j.y; } else if (j.x - gap - w / 2 > 20 * k) { tx = j.x - gap; ty = j.y; } else ty = j.y + (j.y > H / 2 ? -46 : 46) * k; } }
    const f = m.live ? Math.min(1, dt * 14) : 1; m.live = true; m.x += (tx - m.x) * f; m.y += (ty - m.y) * f; setCls(m.el, 'edge', !inside); this.stick(m.el, m.x, m.y);
  }

  // ───────────── 撿到東西 ─────────────
  pushItem(sim, item) { const c = this.cmp(sim, item); if (c.verdict === 'better' || c.verdict === 'trade') this.makeCard(item, c); else this.toast(item, VERDICT[c.verdict]); }
  makeCard(it, c) {
    this.dropCard(); const row = (n, v) => { const d = delta(v); return d.cls === 'eq' ? '' : h(`span.${d.cls}`, `${n} ${d.text}`); }, el = h(`div.card.${c.verdict}`, { style: { '--q': Q[it.q].color } }, h('div.ic', h('img', { src: this.o.icons.get(it), alt: '' }), h('i', { html: glyph(c.verdict === 'better' ? 'up' : 'swap') })), h('div.tx', h('b.vd', VERDICT[c.verdict]), h('div.nm', h('u', Q[it.q].name), R.itemName(it)), h('div.dl', row('攻擊', c.atk), row('防禦', c.def))));
    this.card = { el, t: 0, dur: 3.6 + it.q * 0.25 }; this.feed.append(el); requestAnimationFrame(() => el.classList.add('on'));
  }
  dropCard() { const k = this.card; if (!k) return; this.card = null; k.el.classList.remove('on'); k.el.classList.add('done'); setTimeout(() => k.el.remove(), 320); }
  cardTick(dt) { if (this.card && (this.card.t += dt) > this.card.dur) this.dropCard(); }
  toast(item, text) {
    const k = this.poor; if (k && k.el.isConnected) { k.n++; k.el.replaceChildren(h('img', { src: this.o.icons.get(item), alt: '' }), h('b', `${k.n} 件`), h('span', k.text === text ? text : '現在用不到')); clearTimeout(k.timer); k.timer = this.fadeOut(k.el, 2200); return; }
    const el = h('div.toast', { style: { '--q': Q[item.q].color } }, h('img', { src: this.o.icons.get(item), alt: '' }), h('b', R.itemName(item)), h('span', text)); this.poor = { el, n: 1, timer: this.line(el, 2600), text };
  }
  note(text, cls = '') { this.line(h(`div.toast.note${cls ? `.${cls}` : ''}`, h('span', text)), 3200); }
  line(el, ms) { this.feed.prepend(el); requestAnimationFrame(() => el.classList.add('on')); const old = this.feed.querySelectorAll('.toast'); if (old.length > 4) old[old.length - 1].remove(); return this.fadeOut(el, ms); }
  fadeOut(el, ms) { return setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); }, ms); }

  // ───────────── 橫幅與提示 ─────────────
  say(big, small = '', o = {}) { this.bannerQ.push({ big, small, dur: o.dur ?? 2.4, cls: o.cls ?? '' }); if (o.now) { this.bannerQ = [this.bannerQ.pop()]; this.bn = null; } }
  bannerTick(dt) {
    if (this.bn) { this.bn.t += dt; if (this.bn.t > this.bn.dur) { setCls(this.banner, 'on', false); if (this.bn.t > this.bn.dur + 0.35) this.bn = null; } return; }
    const b = this.bannerQ.shift(); if (!b) return; b.t = 0; this.bn = b; this.banner.className = `banner ${b.cls}`; this.banner._c = {}; this.banner.replaceChildren(h('b', b.big), b.small ? h('span', b.small) : ''); void this.banner.offsetWidth; setCls(this.banner, 'on', true);
  }
  /** 教一件事的小卡。打架的時候先排著，等附近安靜了再出來。 */
  callout(icon, title, text, dur = 6) { this.callQ.push({ icon, title, text, dur }); }
  callTick(sim, dt) {
    if (this.callT > 0) { if ((this.callT -= dt) <= 0) setCls(this.call, 'on', false); return; } if (!this.callQ.length || sim.calm < 0.7 || (this.callWait = (this.callWait ?? 0) - dt) > 0) return;
    const c = this.callQ.shift(); this.call.replaceChildren(h('div.ic', { html: glyph(c.icon) }), h('div', h('b', c.title), h('span', c.text))); setCls(this.call, 'on', true); this.callT = c.dur; this.callWait = 0.4;
  }
  /** 底部中央的操作提示。keys 可以是字串（鍵帽）或圖示名稱。 */
  setHint(o) {
    const id = o ? o.id : null; if (this.hintId === id) return; this.hintId = id; if (!o) { setCls(this.hint, 'on', false); return; }
    this.hint.replaceChildren(h('div.ks', o.keys.map((k) => (k.startsWith('@') ? [h('span.kg.mo', { html: glyph(k.slice(1)) }), h('kbd.po', k === '@mouse' ? 'X' : 'Y')] : kbd(k)))), h('span', o.pad && isPad() ? o.pad : o.text)); setCls(this.hint, 'strong', o.strong); setCls(this.hint, 'on', true);
  }
  reset() { this.dropCard(); this.seen.clear(); this.bagN = -1; this.askT = 0; this.nid = null; this.mJeep.live = this.mNext.live = false; this.prompt.id = null; setCls(this.tc, 'asking', false); setCls(this.el, 'asking', false); this.bannerQ = []; this.bn = null; setCls(this.banner, 'on', false); this.callQ = []; this.callT = 0; setCls(this.call, 'on', false); this.setHint(null); this.feed.replaceChildren(); this.hpShown = 1; }

  handle(e, sim) {
    if (e.t === 'pickup') { this.pushItem(sim, e.item); again(this.stake, 'pop'); } else if (e.t === 'parts') again(this.stakeP, 'pop');
    else if (e.t === 'crate') { if (sim.run?.next) { this.askT = 6.5; setCls(this.tc, 'asking', true); setCls(this.el, 'asking', true); } } else if (e.t === 'ambush') this.nid = null;
    else if (e.t === 'denied') { const b = e.i >= 0 ? this.skills[e.i].box : this.potion.box; again(b, 'no'); if (e.why === 'charge') again(this.oc, 'no'); } else if (e.t === 'level') again(this.seal, 'pop');
  }
}
/** 一隻一個紅點，太多就寫數字。 */
function dots(n, k) { if (n._k === k) return; n._k = k; n.replaceChildren(...(k > 5 ? [h('i'), h('span', `×${k}`)] : Array.from({ length: k }, () => h('i')))); }
