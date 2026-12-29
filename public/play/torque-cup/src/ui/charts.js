// 結果畫面的兩種圖：耐久變化（兩條線、同一個百分比軸）與傷害來源（橫條）。
import { h, num, pct } from './dom.js';

const BLUE = '#1E78D8', RED = '#E8412F', PAPER = '#FFFCF3', NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); for (const c of kids) e.append(c); return e; };

export function bars(list, cls) {
  const max = Math.max(...list.map((x) => x.dmg), 1);
  return h('ul.bars', { cls }, list.map((x) => h('li', { tabindex: 0, tip: () => [h('h4', num(x.dmg)), h('p', `${x.name}，佔 ${pct(x.share)}`)] }, h('span', x.name), h('span.tr', h('i', { style: { width: `calc((100% - 4.4rem) * ${x.dmg / max})` } }), h('b', num(x.dmg))))));
}

// 每回合一個點。重要的事（大招、打斷、變身、重開）記在那一回合的說明裡
export function chart(result, def, tall = 10.5) {
  const S = result.stats, T1 = Math.max(1, result.time), pts = [[0, 1, 1], ...S.curve.filter((p) => p[0] < T1).map(([t, a, b]) => [t, a / S.playerHpMax, b / S.enemyHpMax]), [T1, S.playerHp / S.playerHpMax, S.enemyHp / S.enemyHpMax]];
  const notes = new Map(), note = (t, x) => { const k = Math.max(1, Math.ceil(t / 100)); if (!notes.has(k)) notes.set(k, []); if (notes.get(k).length < 3) notes.get(k).push(x); }; let sp = null;
  for (const e of result.events) { if (e.k === 'act' && e.who === 'e' && e.special) sp = { name: e.name, dmg: 0, t: e.t }; else if (e.k === 'hit' && e.special && sp) { sp.dmg += e.dmg; if (!sp.on) { sp.on = 1; const q = sp; note(q.t, () => `${q.name} −${num(q.dmg)}`); } } else if (e.k === 'interrupt') note(e.t, () => '你打斷了它'); else if (e.k === 'phase') note(e.t, () => e.name); else if (e.k === 'revive') note(e.t, () => '備用電池重開機'); else if (e.k === 'heal' && e.src === 'patch') note(e.t, () => `緊急維修 +${num(e.amt)}`); }
  const box = h('div.tl', { style: { '--tall': `${tall}rem` }, tabindex: 0, role: 'img', 'aria-label': `耐久變化：你最後剩 ${pct(pts[pts.length - 1][1])}，${def.name}最後剩 ${pct(pts[pts.length - 1][2])}` }), tipEl = h('div.tltip', { style: { display: 'none' } }); let at = -1;
  const draw = () => {
    const W = box.clientWidth || 600, rem = parseFloat(getComputedStyle(document.documentElement).fontSize), H = tall * rem, L = 2.9 * rem, R = W - 3.4 * rem, top = 0.8 * rem, bot = H - 1.5 * rem, X = (t) => L + ((R - L) * t) / T1, Y = (v) => bot - (bot - top) * v;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }); for (const v of [0, 0.5, 1]) { g.append(s('line', { x1: L, x2: R, y1: Y(v), y2: Y(v), class: 'ax' }), s('text', { x: L - 0.45 * rem, y: Y(v) + 0.3 * rem, 'text-anchor': 'end' }, pct(v))); }
    const step = T1 > 36 ? 10 : 5; for (let t = step; t <= T1 - step * 0.45; t += step) g.append(s('text', { x: X(t), y: H - 0.25 * rem, 'text-anchor': 'middle' }, String(t))); g.append(s('text', { x: L, y: H - 0.25 * rem, 'text-anchor': 'middle' }, '0'), s('text', { x: R, y: H - 0.25 * rem, 'text-anchor': 'middle' }, `${Math.ceil(T1)} 回合`));
    const line = (i, c) => g.append(s('path', { d: pts.map((p, j) => `${j ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[i]).toFixed(1)}`).join(''), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); line(2, RED); line(1, BLUE);
    const hair = s('line', { y1: top, y2: bot, class: 'cr', visibility: 'hidden' }); g.append(hair); const dot = (c) => { const d = s('circle', { r: 5, fill: c, stroke: PAPER, 'stroke-width': 2, visibility: 'hidden' }); g.append(d); return d; }, d2 = dot(RED), d1 = dot(BLUE);
    const E = pts[pts.length - 1], ly = [E[2], E[1]].map((v) => Math.min(bot, Y(v)) + 0.3 * rem), up = ly[0] <= ly[1] ? 0 : 1; if (ly[1 - up] - ly[up] < rem) ly[up] = ly[1 - up] - rem; // 兩個數字太近就把上面那個往上推，差一點點輸掉時才看得清楚
    [[E[2], RED], [E[1], BLUE]].forEach(([v, c], i) => g.append(s('circle', { cx: X(T1), cy: Y(v), r: 5, fill: c, stroke: PAPER, 'stroke-width': 2 }), s('text', { x: X(T1) + 0.65 * rem, y: ly[i] }, pct(v))));
    const old = box.querySelector('svg'); if (old) old.replaceWith(g); else box.prepend(g);
    const show = (i) => { at = i; if (i < 0) { tipEl.style.display = 'none'; for (const e of [hair, d1, d2]) e.setAttribute('visibility', 'hidden'); return; } const p = pts[i], x = X(p[0]); hair.setAttribute('x1', x); hair.setAttribute('x2', x); for (const [d, v] of [[d1, p[1]], [d2, p[2]]]) { d.setAttribute('cx', x); d.setAttribute('cy', Y(v)); d.setAttribute('visibility', 'visible'); } hair.setAttribute('visibility', 'visible'); const N = notes.get(Math.max(1, Math.ceil(p[0]))) || []; tipEl.replaceChildren(h('div', `第 ${Math.ceil(p[0])} 回合`), h('div', h('i', { style: { background: BLUE } }), h('b', pct(p[1])), ' 你'), h('div', h('i', { style: { background: RED } }), h('b', pct(p[2])), ` ${def.name}`), ...N.map((f) => h('div', f()))); tipEl.style.display = ''; tipEl.style.left = Math.min(W - tipEl.offsetWidth / 2, Math.max(tipEl.offsetWidth / 2, x + (x < W / 2 ? 1 : -1) * (tipEl.offsetWidth / 2 + 14))) + 'px'; };
    box.onpointermove = (e) => { const r = box.getBoundingClientRect(), t = ((e.clientX - r.left - L) / (R - L)) * T1; let b = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - t) < Math.abs(pts[b][0] - t)) b = i; }); show(b); }; box.onpointerleave = () => show(-1); box.onblur = () => show(-1);
    box.onkeydown = (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, (at < 0 ? (d > 0 ? -1 : pts.length) : at) + d))); } };
  };
  box.append(tipEl); const ro = new ResizeObserver(draw); ro.observe(box);
  return h('div', h('div.lg', h('span', h('i', { style: { background: BLUE } }), '你'), h('span', h('i', { style: { background: RED } }), def.name)), box);
}
