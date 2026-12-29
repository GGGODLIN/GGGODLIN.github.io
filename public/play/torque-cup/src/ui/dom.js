// 介面小工具：建立元素、圖示、數字格式、浮動說明、過場。
import { iconSvg } from './icons.js';

// h('div.card.big', { onclick, style: {...}, title, text }, 子元素...)
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'style') for (const s in v) { if (s.startsWith('--')) e.style.setProperty(s, v[s]); else e.style[s] = v[s]; } else if (k === 'text') e.textContent = v; else if (k === 'tip') tip(e, v); else if (k === 'cls') e.classList.add(...String(v).split(' ').filter(Boolean)); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  put(e, kids); return e;
}
export function put(e, kids) { for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(k)); return e; }
export function icon(id, cls = '') { const s = document.createElement('i'); s.className = 'ic ' + cls; s.innerHTML = iconSvg(id); return s; }
export const fill = (e, ...kids) => { e.replaceChildren(); return put(e, kids); };

export const num = (x) => Math.round(x).toLocaleString('en-US');
export const pct = (x) => (x > 0 && x < 0.005 ? '不到 1%' : x < 1 && x > 0.995 ? '99%' : Math.round(x * 100) + '%');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 浮動說明：滑鼠停留或鍵盤聚焦時出現；觸控時按一下 ----------
let tipEl = null, tipFor = null, downAt = null;
// 點完之後畫面重排，別的東西移到滑鼠底下不算「指到」：真的移開幾個像素才再彈說明；拖曳中也不彈
const pointed = (v) => v.pointerType !== 'touch' && !v.buttons && !(downAt && Math.hypot(v.clientX - downAt[0], v.clientY - downAt[1]) < 6);
export function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; tipFor = null; } }
export function tip(e, make) {
  const show = () => {
    if (tipFor === e) return; hideTip(); const c = typeof make === 'function' ? make() : make; if (!c) return;
    tipEl = h('div.tip', { role: 'tooltip' }, c); document.body.append(tipEl); tipFor = e; placeNear(tipEl, e.getBoundingClientRect());
  };
  e.addEventListener('pointerenter', (v) => { if (pointed(v)) show(); }); e.addEventListener('pointermove', (v) => { if (tipFor !== e && pointed(v)) show(); }); e.addEventListener('pointerleave', () => { if (tipFor === e) hideTip(); });
  e.addEventListener('focus', () => { if (e.matches(':focus-visible')) show(); }); e.addEventListener('blur', () => { if (tipFor === e) hideTip(); });
}
// 放在目標旁邊，超出畫面就換邊
export function placeNear(el, r, prefer = 'top') {
  const w = el.offsetWidth, k = el.offsetHeight, m = 8, W = innerWidth, H = innerHeight; let y = prefer === 'top' ? r.top - k - m : r.bottom + m; if (y < 6) y = r.bottom + m; if (y + k > H - 6) y = Math.max(6, r.top - k - m);
  const x = Math.min(W - w - 6, Math.max(6, r.left + r.width / 2 - w / 2)); el.style.left = x + 'px'; el.style.top = y + 'px';
}
addEventListener('scroll', hideTip, true); addEventListener('pointerdown', (v) => { hideTip(); downAt = [v.clientX, v.clientY]; }, true); addEventListener('pointermove', (v) => { if (downAt && pointed(v)) downAt = null; }, true);

// ---------- 小選單 ----------
export function popover(anchor, content, cls = '') {
  document.querySelectorAll('.pop-menu').forEach((x) => x.remove()); hideTip();
  const el = h('div.pop-menu', { cls }, content); document.body.append(el); placeNear(el, anchor.getBoundingClientRect(), 'bottom');
  const close = () => { el.remove(); removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); anchor.setAttribute('aria-expanded', 'false'); };
  const out = (e) => { if (!el.contains(e.target)) close(); }, key = (e) => { if (e.key === 'Escape') { close(); anchor.focus(); e.stopPropagation(); } };
  setTimeout(() => { addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); }); anchor.setAttribute('aria-expanded', 'true'); el.close = close; const f = el.querySelector('button'); if (f) f.focus({ preventScroll: true }); return el;
}

// ---------- 對話框 ----------
export function dialog({ title, body, actions }) {
  return new Promise((res) => {
    const prev = document.activeElement, done = (v) => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 160); removeEventListener('keydown', key, true); if (prev && prev.focus) prev.focus(); res(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    const box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', title), h('div.d-body', body), h('div.d-act', actions.map((a) => h('button.btn', { cls: a.cls || '', onclick: () => done(a.id) }, a.text))));
    const wrap = h('div.dim', { onpointerdown: (e) => { if (e.target === wrap) done(null); } }, box); document.body.append(wrap); addEventListener('keydown', key, true); const b = box.querySelector('.btn.main') || box.querySelector('.btn'); if (b) b.focus();
  });
}
export function toast(text, cls = '') { document.querySelectorAll('.toast').forEach((x) => x.remove()); const t = h('div.toast', { cls, role: 'status' }, text); document.body.append(t); setTimeout(() => t.classList.add('out'), 2300); setTimeout(() => t.remove(), 2600); }

// ---------- 過場：四條色帶掃過 ----------
export async function wipe(change) {
  if (calm()) { await change(); return; }
  const w = h('div.wipe', h('i'), h('i'), h('i'), h('i')); document.body.append(w); await sleep(330); await change(); await sleep(60); w.classList.add('go'); setTimeout(() => w.remove(), 520);
}
