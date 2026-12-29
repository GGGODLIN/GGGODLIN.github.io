// 建 DOM 用的小工具，以及介面共用的格式。
/** h('div.card.big', {onclick}, 子節點…)；字串子節點當純文字。 */
export function h(sel, ...rest) {
  const [tag, ...cls] = sel.split('.');
  const n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  let kids = rest;
  if (rest[0] && typeof rest[0] === 'object' && !(rest[0] instanceof Node) && !Array.isArray(rest[0])) {
    kids = rest.slice(1);
    for (const [k, v] of Object.entries(rest[0])) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'html') n.innerHTML = v;
      else if (k === 'style') { for (const [p, q] of Object.entries(v)) if (p.startsWith('--')) n.style.setProperty(p, q); else n.style[p] = q; } else if (k.startsWith('on')) n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) n.append(c);
  return n;
}
/** 按鍵名稱。用手把的時候，畫面上的按鍵名稱一起換成手把的；左邊是鍵盤上的名字。 */
const PAD = { E: 'X', X: '', Q: 'LT', 空白: 'A', 1: 'Y', 2: 'RB', 3: 'LB', F: 'Y', B: '檢視', Esc: '選單', W: '左搖桿', A: '', S: '', D: '' };
let padOn = false;
export const keyName = (k) => (padOn ? PAD[k] ?? k : k);
export const kbd = (k) => h('kbd', { 'data-k': k }, keyName(k));
export const isPad = () => padOn;
export function usePad(on) { if (padOn === !!on) return; padOn = !!on; document.body.classList.toggle('pad', padOn); for (const e of document.querySelectorAll('kbd[data-k]')) e.textContent = keyName(e.dataset.k); }
/** 只在值真的變了才寫進 DOM，每影格呼叫也不會重排。 */
export function setText(n, v) { if (n._t !== v) { n._t = v; n.textContent = v; } }
export function setVar(n, k, v) { const c = (n._v ??= {}); if (c[k] !== v) { c[k] = v; n.style.setProperty(k, v); } }
export function setCls(n, k, on) { const c = (n._c ??= {}); on = !!on; if (c[k] !== on) { c[k] = on; n.classList.toggle(k, on); } }

export const int = (v) => Math.round(v).toLocaleString('en-US');
export const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
/** 相對變化：▲ 12%；差太多就改說幾倍。0.5% 以下當作沒變。 */
export function delta(v) {
  const p = Math.round(v * 100);
  if (p === 0) return { text: '不變', cls: 'eq' };
  if (p >= 150) return { text: `▲ ${(1 + v).toFixed(1)} 倍`, cls: 'up' };
  return { text: `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%`, cls: p > 0 ? 'up' : 'dn' };
}
export const clock = (sec) => `${Math.floor(sec / 60)} 分 ${String(Math.floor(sec % 60)).padStart(2, '0')} 秒`;
