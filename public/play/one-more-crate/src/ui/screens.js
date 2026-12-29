// 營地（也就是標題）、暫停、撤離成功、倒下這幾個整頁畫面，以及開車來回時的過場牌子。
import * as R from '../rules/index.js';
import { ZONES } from '../game/map.js';
import { glyph } from './glyphs.js';
import { clock, h, int, kbd } from './dom.js';
import { mmss } from './hud.js';

const Q = R.QUALITIES;
/** 死在哪一招，就說那一招怎麼躲。 */
const TIPS = {
  鉗擊: '罐蟹出鉗前會停一下，那時候閃開，再回來打。', 滾撞: '地上的紅色長條填滿之前往旁邊閃，牠撞完會停住讓你打。', 俯衝: '禿鷲俯衝走直線，往旁邊一步就好。', 撕咬: '被沙鬣圍住時先退一步，別站在中間換血。', 撲咬: '沙鬣撲過來走直線，往旁邊閃就好。',
  熱沙: '熱沙飛得慢，橫著走就能避開；先打掉遠處的沙捲。', 重砸: '紅圈填滿的瞬間才落下，按空白鍵穿出去，牠會停一下讓你打。', 鐵臂橫掃: '扇形範圍在牠正面，閃到背後最安全。', 跳砸: '櫃蟹跳起來之後才落地，看紅圈的位置走開。', 大螯橫掃: '扇形範圍在牠正面，繞到側面打。',
  沙暴: '沙暴先蓋住吉普車，再往船裡推。上面的倒數變紅之前就該往回走。',
};

export class Screens {
  /** @param {{icons:any, sound:(k:string,o?:any)=>void, settings:any, onSettings:()=>void}} o */
  constructor(root, o) {
    this.o = o; this.el = h('div.screens'); this.cur = null; this.go = null; this.jobs = [];
    this.plateT = h('b'); this.plateS = h('small'); this.plate = h('div.plate', h('div.road', h('i.car', { html: glyph('jeep') })), this.plateT, this.plateS); root.append(this.el, this.plate);
  }
  put(n, kind) { this.stop(); this.el.replaceChildren(n); this.cur = kind; requestAnimationFrame(() => n.classList.add('on')); }
  hide() { this.stop(); this.cur = null; this.go = null; const n = this.el.firstChild; if (!n) return; n.classList.remove('on'); setTimeout(() => { if (n.parentNode === this.el) n.remove(); }, 260); }
  /** 結算一件一件跳出來用的排程；換畫面就全部取消。 */
  later(ms, fn) { this.jobs.push(setTimeout(fn, ms)); }
  stop() { for (const j of this.jobs) clearTimeout(j); this.jobs = []; this.skip = null; }
  showPlate(on, big = '', small = '') { if (on) { this.plateT.textContent = big; this.plateS.textContent = small; } this.plate.classList.toggle('on', on); }

  /** 要按兩次才算數的連結。 */
  twice(text, sure, fn) {
    let armed = false, t = 0; const b = h('button.link', { onclick: () => {
      if (armed) { clearTimeout(t); fn(); return; }
      armed = true; b.textContent = sure; b.classList.add('warn'); this.o.sound('tick'); t = setTimeout(() => { armed = false; b.textContent = text; b.classList.remove('warn'); }, 3600);
    } }, text); return b;
  }
  big(cls, text, sub, fn, key) { return h(`button.big${cls}`, { onclick: () => { this.o.sound('start'); fn(); } }, h('b', text), sub ? h('small', sub) : '', key ? kbd(key) : ''); }

  // ───────────── 營地 ─────────────
  /**
   * 第一次打開只有名字、一句話和一個按鈕；玩過之後右邊會多出裝備面板。
   * @param {{sim:any, first:boolean, pending:any, onGo:()=>void, onResume:()=>void, onForfeit:()=>void, onSettings:()=>void}} c
   */
  camp(c) {
    const { sim, pending } = c, brief = h('div.brief'), row = h('div.row'), col = h('div.tcol', h('h1.logo', h('span', '再搜'), h('span', '一箱')), h('div.menu', brief, row)), n = c.gains ?? 0; this.go = pending ? c.onResume : c.onGo; this.badge = null;
    if (pending) {
      const k = pending.bag.length; brief.append(h('b', '上次停在船上，還沒開車走'), h('span', `人在${ZONES[zoneOf(pending.p.z)].name}，身上${k || pending.parts ? `有 ${[k ? `${k} 件裝備` : '', pending.parts ? `${pending.parts} 個零件` : ''].filter(Boolean).join('、')}` : '還沒有東西'}`));
      row.append(this.big('.go', '接著上一趟', '', c.onResume, '空白'), this.twice('放棄那一趟，回營地', `${k ? `撿到的 ${k} 件會全部丟掉，` : ''}再按一次確定`, c.onForfeit));
    } else if (c.first) {
      brief.append(h('b', '沙漠裡擱著一艘貨輪，滿船都是沒人要的箱子'), h('span', '搜箱子、打怪，想走就開車走。'), h('em', '死在裡面，這一趟撿的就全沒了。')); row.append(this.big('.go', '出發', '', c.onGo, '空白'));
    } else {
      this.badge = brief; this.streak(sim, n); row.append(this.big('.go', '出發', '', c.onGo, '空白'));
    }
    row.append(h('button.link', { onclick: () => { this.o.sound('tick'); c.onSettings(); } }, '設定')); this.put(h(`div.camp${c.first || pending ? '' : '.side'}`, col), 'camp');
  }
  /** 左下角那塊：連續撤離幾次，還有沒有忘了換上的。 */
  streak(sim, gains = 0) {
    if (!this.badge) return; const n = sim.streak, st = sim.stats, m = Math.min(R.SHIP.luckCap, n), k = Math.round(m * R.SHIP.boxPerStreak);
    this.badge.replaceChildren(...(n > 0 ? [h('b', `連續撤離 ${n} 次`), h('span', `這趟有 ${k} 個箱子${k > 1 ? '各' : ''}升一級，怪也更兇。死一次就歸零`)] : [h('b', `去了 ${st.runs} 趟，帶著東西回來 ${st.outs} 趟`), h('span', '連續活著回來幾次，就有幾個箱子各升一級，怪也更兇')]), gains ? h('em', `倉庫裡有 ${gains} 件更強的還沒換上`) : '');
  }

  // ───────────── 暫停與設定 ─────────────
  /** @param {{title?:boolean, loot?:number, parts?:number, onBack:()=>void, onQuit?:()=>void, onReset?:()=>void}} c */
  pause(c) {
    const S = this.o.settings, ch = () => this.o.onSettings(); this.go = c.onBack;
    const range = (n, k) => h('label.set', h('span', n), h('input', { type: 'range', min: 0, max: 100, value: Math.round(S[k] * 100), oninput: (e) => { S[k] = e.target.value / 100; ch(); }, onchange: () => this.o.sound('tick') }));
    const note = h('small.qn', { hidden: true }, '畫質在重新整理網頁後套用');
    const pick = (n, k, list) => { const row = h('div.pick'), draw = () => row.replaceChildren(...list.map(([v, t]) => h(`button${S[k] === v ? '.on' : ''}`, { onclick: () => { S[k] = v; ch(); this.o.sound('tick'); if (k === 'quality') note.hidden = false; draw(); } }, t))); draw(); return h('div.set', h('span', n), row); };
    const keys = [[['W', 'A', 'S', 'D'], '走路'], [['E'], '按住：翻箱、上車'], [['@mouse'], '按住：攻擊'], [['空白'], '閃身'], [['1', '@mouseR'], '第一招'], [['2'], '第二招'], [['3'], '第三招'], [['Q'], '急救包'], [['B'], '看這趟撿到的']];
    const n = c.loot ?? 0, quit = c.onQuit ? this.twice('放棄這趟，回營地', n || c.parts ? `這趟撿到的 ${n} 件會全部丟掉，再按一次確定` : '再按一次就回營地', c.onQuit) : c.onReset ? this.twice('清掉全部進度，從頭開始', '營地裡的東西會全部不見，再按一次確定', c.onReset) : '';
    this.put(h('div.pause', h('div.sheet', h('h2', c.title ? '設定' : '暫停'), h('div.cols', h('div.sets', range('音樂', 'music'), range('音效', 'sfx'), pick('畫質', 'quality', [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']]), pick('畫面震動', 'shake', [[1, '開'], [0, '關']]), note), h('div.keys', keys.map(([k, t]) => h('div', h('span', k.map((x) => (x.startsWith('@') ? [h('i.kg.mo', { html: glyph(x.slice(1)) }), h('kbd.po', x === '@mouse' ? 'X' : '')] : kbd(x)))), h('em', t))))), h('div.row', this.big('.go', c.title ? '好了' : '繼續', '', c.onBack), quit))), 'pause');
  }

  // ───────────── 撤離成功 ─────────────
  /** 東西一件一件跳出來；按一下空白就全部攤開，再按一下回營地。 */
  result({ sim, res, onCamp }) {
    const list = res.items.map((it) => ({ it, c: sim.compare(it) })).sort((a, b) => a.it.q - b.it.q || a.c.score - b.c.score), good = new Set(list.filter((q) => q.c.verdict === 'better').map((q) => R.itemSlot(q.it))).size, best = list[list.length - 1], left = res.crates.filter((c) => c.open < c.layers).sort((a, b) => b.grade - a.grade);
    const tile = ({ it, c }) => h(`div.tile.lg${it.q >= 4 ? '.hi' : ''}`, { style: { '--q': Q[it.q].color }, title: R.itemName(it) }, h('img', { src: this.o.icons.get(it), alt: R.itemName(it) }), c.verdict === 'better' ? h('i', { html: glyph('up') }) : ''), grid = h('div.haul'), parts = h('b', '0'), foot = h('div.foot'), row = h('div.row');
    const card = h('div.sheet.result', h('h2', res.safe ? '搬空了船長的保險箱' : '帶回來了'), h('p.sub', `在船上待了 ${clock(res.secs)}，最深到${ZONES[res.deepest].name}，`, h(`b${res.left < 20 ? '.near' : ''}`, res.left > 45 ? `開車時沙暴還要 ${mmss(res.left)} 才到` : res.left > 0 ? `開車時沙暴只差 ${Math.ceil(res.left)} 秒` : '從沙暴裡把車開了出來')), grid, h('div.partline', h('i', { html: glyph('part') }), parts, h('span', '個零件')), foot, row); if (res.safe) card.classList.add('jackpot');
    const end = () => {
      this.stop(); grid.replaceChildren(...list.map((q) => { const t = tile(q); t.classList.add('on'); return t; })); parts.textContent = int(res.parts);
      const bits = []; if (good) bits.push(h('p.good', h('i', { html: glyph('up') }), `有 ${good} 個部位能換更強的`)); else if (best) bits.push(h('p', `最好的是${Q[best.it.q].name}的${R.itemName(best.it)}`)); if (res.up) bits.push(h('p', `連續撤離 ${res.streak} 次：下一趟有 ${Math.min(R.SHIP.luckCap, res.streak) * R.SHIP.boxPerStreak} 個箱子${res.streak > 1 ? '各' : ''}升一級，怪也更兇`)); else if (list.length && !res.crates.some((c) => c.zone > 0 && c.open > 0)) bits.push(h('p', '到甲板上翻過箱子，才算進連續撤離'));
      if (left.length) bits.push(h('p.left', h('span', '沒翻的箱子'), left.slice(0, 9).map((c) => h('i.dia', { style: { '--q': Q[c.grade].color } })), left.length > 9 ? h('span', `…共 ${left.length} 個`) : ''));
      foot.replaceChildren(...bits); foot.classList.add('on'); row.replaceChildren(this.big('.go', good ? '回營地換上' : '回營地', '', onCamp, '空白')); this.go = onCamp;
    };
    this.put(h('div.after', card), 'result'); this.go = end; const step = Math.min(210, 1700 / Math.max(1, list.length));
    list.forEach((q, i) => this.later(380 + i * step, () => { const t = tile(q); grid.append(t); requestAnimationFrame(() => t.classList.add('on')); this.o.sound(q.it.q >= 6 ? 'drop4' : q.it.q === 5 ? 'drop3' : q.it.q === 4 ? 'drop2' : q.it.q === 3 ? 'drop1' : 'pickup', { r: 1 + i * 0.03 }); }));
    const t0 = 420 + list.length * step; for (let i = 1; i <= 12; i++) this.later(t0 + i * 34, () => { parts.textContent = int((res.parts * i) / 12); if (res.parts && i % 3 === 0) this.o.sound('part'); }); this.later(t0 + 560, end);
  }

  // ───────────── 倒下 ─────────────
  death({ res, better, forge, onAgain, onCamp }) {
    // 貪過頭才倒下的，說哪一刻該走；其他的說那一招怎麼躲
    const by = res.by, T = by?.key === 'storm' ? null : res.turn, tip = T ? [h('b', `沙暴還剩 ${mmss(T.left)} 的時候就該走了`), `：剛翻完第 ${T.k} 箱，手上 ${T.n} 件，${T.foes ? `回程只有 ${T.foes} 隻` : '回程一隻都沒有'}。`] : by ? TIPS[by.label] : null, n = res.items.length, list = [...res.items].sort((a, b) => b.q - a.q), show = list.length > 15 ? 14 : 15, lost = [n ? `${n} 件裝備` : '', res.parts ? `${res.parts} 個零件` : ''].filter(Boolean).join('、'); this.go = onAgain;
    const who = by ? (by.key === 'storm' ? `被沙暴吞沒在${ZONES[Math.min(3, res.zone ?? res.deepest)].name}` : `在${ZONES[Math.min(3, res.zone ?? res.deepest)].name}被${by.name}的「${by.label}」打倒`) : '';
    this.put(h('div.after.dead', h('div.sheet.loss', h('h2', '沒能回來'), h('p.sub', who, n && res.far < 8.5 ? h('b', res.far < 1.5 ? '，人就倒在吉普車旁邊' : `，離吉普車只差 ${Math.round(res.far)} 秒`) : ''), h('div.gone', h('b', lost ? `丟了 ${lost}` : '好在還沒撿到什麼'), list.length ? h('div.haul', list.slice(0, show).map((it) => h('div.tile', { style: { '--q': Q[it.q].color }, title: R.itemName(it) }, h('img', { src: this.o.icons.get(it), alt: R.itemName(it) }))), list.length > show ? h('div.tile.rest', `+${list.length - show}`) : '') : '', h('small', res.hadStreak > 1 ? `連續 ${res.hadStreak} 次的好手氣也沒了。等級和營地裡的東西都還在。` : '等級和營地裡的東西都還在。')), tip ? h('p.tip', ...[tip].flat()) : '', h('div.row', this.big('.go', '再來一趟', '', onAgain, '空白'), h(`button.link${better || forge ? '.hot' : ''}`, { onclick: () => { this.o.sound('tick'); onCamp(); } }, better ? `回營地：倉庫裡有 ${better} 件更強的` : forge ? `回營地：零件夠把武器強化到 +${forge}` : '回營地')))), 'death');
  }
}
/** 存檔裡只有座標，要自己換成區。 */
const zoneOf = (z) => { const i = ZONES.findIndex((q) => z > q.z1); return i < 0 ? 3 : i; };
