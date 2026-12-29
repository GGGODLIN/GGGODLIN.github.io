// 每一下的紀錄。點開一下攻擊，就看得到從基礎傷害一層層乘到最後的算式。
import { h, num } from './dom.js';
import { CHIPS, DAMAGE_TYPE } from '../rules/data.js';

const ME = { hit: '打中', glance: '擦到', half: '被架住一半', resist: '被抵抗', miss: '揮空', parry: '被架開' };
const IT = { hit: '打中你', glance: '擦過你', halfblock: '被你擋掉一半', halfparry: '被你架掉一半', resist: '被你抵抗', miss: '沒打到你', block: '被你擋下', parry: '被你架開' };
const FOE = { stun: '當機了', blind: '鏡頭被遮住', poison: '開始漏電', el_fire: '被燒軟，打人變輕', el_cold: '被凍住，出手變慢', el_elec: '反應變慢，比較好打中', el_wind: '看不清楚，更常打歪' };
const x = (v, n = 2) => '×' + (Math.round(v * 10 ** n) / 10 ** n);
const off = (v) => `擋掉 ${Math.round(v * 100)}%`;

// 把算式拆成一格一格；乘起來就是最後的傷害
export function steps(e) {
  const c = e.calc; if (!c) return null; const o = [[e.who === 'p' ? '基礎傷害' : '它的攻擊力', num(c.base)]]; let p = c.base; const mul = (name, v, text) => { p *= v; if (Math.abs(v - 1) > 0.004) o.push([name, text || x(v)]); };
  if (c.mult !== undefined) mul(e.skill ? '招式威力' : '倍率', c.mult); if (c.crit !== undefined) mul('暴擊', c.crit); if (c.buff !== undefined) mul('增傷', c.buff);
  mul(e.who === 'p' ? (e.elem ? '命中、抵抗' : '命中、架招') : '閃避、格擋、架招', c.avoid); mul(e.who === 'e' ? '你的減傷' : e.elem ? '元素減傷' : '裝甲', 1 - c.pm, `${x(1 - c.pm)}`); mul(DAMAGE_TYPE[e.type] + (c.sm < 0 ? '弱點' : '耐性'), 1 - c.sm);
  const v = p > 0 ? (e.full || e.dmg) / p : 1; if (e.dmg > 1) mul(e.who === 'e' ? '浮動、護盾' : '浮動', v); if (e.full) o.push(['輪胎擋住', `最多 ${num(e.dmg)}`]); return { list: o, total: e.dmg, note: c.pm > 0.3 ? off(c.pm) : '' };
}

export function fightLog(result, def) {
  const rows = [], it = def.name, say = (t, text) => rows.push(h('li.s', h('span.t', (t / 100).toFixed(1)), h('span', text)));
  for (const e of result.events) {
    if (e.k === 'hit') {
      const mine = e.who === 'p', st = steps(e), box = h('li'), src = e.skill && !e.multi ? `「${CHIPS[e.skill].name}」` : e.src;
      const btn = h('button', { cls: mine ? 'p' : 'e', disabled: !st || !e.dmg, 'aria-expanded': 'false', onclick: () => { const c = box.querySelector('.calc'); if (c) { c.remove(); btn.setAttribute('aria-expanded', 'false'); return; } btn.setAttribute('aria-expanded', 'true'); box.append(h('div.calc', st.list.map(([n, v]) => h('span', h('small', n), h('b', v))), h('span.eq', h('small', '傷害'), h('b', num(st.total))))); } }, h('span.t', (e.t / 100).toFixed(1)), h('span', h('b', mine ? '你' : it), mine ? ` ${src}，${ME[e.kind] || ''}` : ` ${src}，${IT[e.kind] || ''}`, e.crit ? (mine && e.crit > 1 ? `，暴擊 ×${e.crit}` : '，暴擊') : '', e.dmg && e.calc && mine && e.calc.pm > 0.3 ? `（裝甲${off(e.calc.pm)}）` : ''), h('span.d', e.dmg ? num(e.dmg) : '—'));
      box.append(btn); rows.push(box);
    } else if (e.k === 'act' && e.who === 'p' && e.chip && CHIPS[e.chip].kind === 'module' && !CHIPS[e.chip].elem) say(e.t, `你啟動「${CHIPS[e.chip].name}」`);
    else if (e.k === 'strike') say(e.t, `塗層再補 ${num(e.dmg)} ${DAMAGE_TYPE[e.elem]}傷害`); else if (e.k === 'explode') say(e.t, `兩種元素引爆，多打 ${num(e.dmg)}`); else if (e.k === 'execute') say(e.t, '它又漏油又快倒了，直接拆掉');
    else if (e.k === 'status') say(e.t, e.id === 'pa' ? `${it}破甲 ${e.n} 層` : e.id === 'bleed' ? `${it}漏油` : `${it}${FOE[e.id]}`); else if (e.k === 'pstatus') { if (e.id === 'stun') say(e.t, `你被敲到當機 ${e.ticks} 回合`); else if (e.n) say(e.t, `你的酸蝕疊到 ${e.n} 層`); }
    else if (e.k === 'dot') say(e.t, `${{ bleed: `漏油讓${it}掉`, poison: `漏電讓${it}掉`, acid: '酸蝕讓你掉' }[e.id]} ${num(e.dmg)}`); else if (e.k === 'heal') say(e.t, `你修回 ${num(e.amt)}${e.washed ? '，酸蝕洗掉了' : ''}`);
    else if (e.k === 'charge') say(e.t, `${it}開始蓄力「${e.name}」`); else if (e.k === 'interrupt') say(e.t, `你打斷了${it}`); else if (e.k === 'immune') say(e.t, `${it}還站得很穩，這次敲不暈`); else if (e.k === 'phase') say(e.t, `${it}變成${e.name}`); else if (e.k === 'revive') say(e.t, `備用電池啟動，你用 ${num(e.hp)} 耐久重新開機`);
    else if (e.k === 'timeout') say(e.t, '時間到'); else if (e.k === 'ko') say(e.t, e.who === 'e' ? `${it}停機` : '你停機了');
  }
  return [h('div.sec-h', '每一下', h('small', '點一下攻擊，看它怎麼算出來')), h('ul.log', rows)];
}
