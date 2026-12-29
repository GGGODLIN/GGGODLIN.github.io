// 武器與盾的模型：都是船上撿得到的東西改的。握把在原點，刃沿 +y，刃口朝 +x。
import { Geo, ball, blade, box, lathe, mixc, plate, rgb, rows, tube } from './geo.js';
import { QUALITIES, TEMPLATES } from '../rules/index.js';

/** 大白天底下要夠濃才看得出來。 */
export const ELEMENT = {
  slash: '#ffffff', pierce: '#ffffff', crush: '#ffffff', void: '#ff4fc4', fire: '#ff6a1a', cold: '#35b4ff',
  elec: '#8a7bff', wind: '#24d39a', holy: '#ffc21a', dark: '#6a3fb0',
};
const STEEL = '#c3ccd2', IRON = '#59636a', ORANGE = '#f07f1c', RED = '#d63a28', NAVY = '#1f3f66', YELLOW = '#f4b61e', CREAM = '#f3e8cf', WOOD = '#b07a44', TAPE = '#2b2f36', BRONZE = '#d48a35';
const GRIP = [0.9, 0, 0], PAINT = [0.45, 0.15, 0];

/** 品質越高，鐵越乾淨、配件越有顏色。 */
function palette(item) {
  const q = item?.q ?? 0, col = QUALITIES[q].color, el = item?.pre && ELEMENT[item.pre] ? ELEMENT[item.pre] : null;
  return {
    q, col, steel: q === 0 ? '#9a7355' : mixc(STEEL, '#f4f9ff', q / 10), metal: [q === 0 ? 0.75 : 0.36 - q * 0.025, q === 0 ? 0.4 : 0.72, 0],
    trim: q >= 2 ? mixc('#e8e2d0', col, 0.82) : q ? '#8f989c' : '#7c6450', trimMat: [0.4, 0.25, q >= 6 ? 0.25 : 0], glow: el ?? (q >= 5 ? col : null), size: 1.04 + q * 0.02,
  };
}
/** 刃口的顏色：元素武器從中段開始染色，史詩以上帶品質色。 */
const edge = (P, len, base = null) => (x, y) => { const t = Math.min(1, Math.max(0, y / len)), b = base ?? P.steel; return P.glow ? mixc(b, P.glow, 0.25 + 0.6 * t) : mixc(b, '#ffffff', Math.max(0, x) * 2); };
const edgeMat = (P) => (P.glow ? [0.32, 0.4, 0.18 + (P.q >= 5 ? 0.2 : 0)] : P.metal);
/** 稀有以上在刀身漆幾道品質色的斜槓。 */
const bands = (g, P, x, y, w, z, n = 3, step = 0.11) => { if (P.q < 4) return; for (let k = 0; k < n; k++) for (const s of [-1, 1]) g.add(box(w, 0.032, 0.006, 0.002), { at: [x, y + k * step, z * s], rot: [0, 0, 0.5], color: P.col, mat: [0.45, 0.1, 0.35] }); };
const wrap = (g, y0, y1, r, c = TAPE, c2 = null) => g.add(tube(Array.from({ length: 7 }, (_, k) => [0, y0 + ((y1 - y0) * k) / 6, 0]), r, 8), { color: (x, y) => (Math.sin((y + x * 0.4) * 70) > 0.35 ? c2 ?? mixc(c, '#ffffff', 0.16) : c), mat: GRIP });

const BUILD = {
  Shortsword(g, P) { // 開山刀：前寬後窄，刀尖斜切
    const L = 0.9; g.add(plate([[-0.035, 0], [0.04, 0], [0.055, 0.3], [0.1, 0.62], [0.108, 0.78], [0.02, L], [-0.045, 0.84], [-0.05, 0.3]], 0.026, 0.011), { at: [0, 0.12, 0], color: edge(P, L), mat: edgeMat(P) });
    g.add(plate([[-0.05, 0.02], [-0.02, 0.02], [-0.018, 0.8], [-0.044, 0.82]], 0.032, 0.004), { at: [0, 0.12, 0], color: P.trim, mat: P.trimMat }); bands(g, P, 0.03, 0.32, 0.09, 0.016);
    g.add(box(0.15, 0.035, 0.06, 0.012), { at: [0.01, 0.11, 0], color: IRON, mat: P.metal }); wrap(g, -0.13, 0.1, 0.027, ORANGE, '#ffa551'); g.add(lathe([[0, -0.03], [0.036, -0.03], [0.036, 0.02], [0, 0.02]], 8), { at: [0, -0.14, 0], color: IRON, mat: P.metal });
    g.add(tube([[0, -0.15, 0], [0.03, -0.23, 0], [0.015, -0.33, 0.01]], [0.009, 0.013, 0.008], 5), { color: CREAM, mat: GRIP }); return L + 0.12;
  },
  Axe(g, P) { // 消防斧
    g.add(tube([[0, -0.22, 0], [0.014, 0.18, 0], [0, 0.7, 0]], [0.029, 0.024, 0.029], 8), { color: (x, y) => (y > 0.28 && y < 0.4 ? RED : YELLOW), mat: PAINT }); wrap(g, -0.2, 0.02, 0.032);
    g.add(plate([[-0.06, 0.07], [0.1, 0.08], [0.2, 0.18], [0.21, -0.17], [0.1, -0.07], [-0.06, -0.06]], 0.062, 0.016), { at: [0, 0.58, 0], color: P.q === 0 ? '#a8503c' : RED, mat: PAINT }); g.add(plate([[0.185, 0.18], [0.3, 0.24], [0.335, 0.02], [0.29, -0.23], [0.195, -0.17]], 0.036, 0.014), { at: [0, 0.58, 0], color: P.glow ? mixc(P.steel, P.glow, 0.7) : P.steel, mat: edgeMat(P) });
    g.add(plate([[-0.05, 0.05], [-0.05, -0.045], [-0.22, -0.03]], 0.04, 0.012), { at: [0, 0.58, 0], color: P.steel, mat: P.metal }); g.add(box(0.1, 0.17, 0.076, 0.015), { at: [0.01, 0.58, 0], color: P.trim, mat: P.trimMat }); return 0.86;
  },
  Club(g, P) { // 管鉗
    g.add(box(0.06, 0.62, 0.05, 0.018), { at: [0, 0.14, 0], color: P.q === 0 ? '#a8503c' : RED, mat: PAINT }); g.add(box(0.026, 0.46, 0.058, 0.008), { at: [0, 0.14, 0], color: mixc(RED, '#000000', 0.35), mat: PAINT }); wrap(g, -0.2, 0.0, 0.036, TAPE);
    g.add(box(0.13, 0.15, 0.085, 0.02), { at: [0.02, 0.47, 0], color: P.trim, mat: P.trimMat }); g.add(lathe([[0.05, -0.035], [0.066, -0.03], [0.066, 0.03], [0.05, 0.035]], 12), { at: [0.05, 0.44, 0], color: IRON, mat: P.metal });
    const c = (x, y) => (P.glow && x > 0.06 ? mixc(P.steel, P.glow, 0.7) : P.steel); g.add(plate([[-0.05, -0.08], [0.16, -0.08], [0.17, -0.01], [-0.04, 0.02]], 0.085, 0.012), { at: [0.03, 0.58, 0], color: c, mat: edgeMat(P) }); g.add(plate([[-0.08, -0.2], [-0.02, -0.2], [-0.02, 0.07], [0.17, 0.05], [0.2, 0.13], [0.1, 0.2], [-0.05, 0.18], [-0.09, 0.08]], 0.085, 0.016), { at: [0.0, 0.66, 0], color: c, mat: edgeMat(P) });
    for (let k = 0; k < 4; k++) g.add(box(0.02, 0.022, 0.08, 0.003), { at: [0.05 + k * 0.035, 0.595, 0], color: IRON, mat: P.metal }); return 0.88;
  },
  Rapier(g, P) { // 魚叉
    const L = 1.2; g.add(tube([[0, -0.3, 0], [0, 0.9, 0]], [0.02, 0.018], 7), { color: (x, y) => (y > 0.3 && y < 0.42 ? P.trim : P.steel), mat: P.metal }); wrap(g, -0.14, 0.12, 0.03, NAVY, '#3b6aa3');
    g.add(plate([[0, 0.36], [0.052, 0.12], [0.022, 0.1], [0.022, 0], [-0.022, 0], [-0.022, 0.1], [-0.052, 0.12]], 0.03, 0.012), { at: [0, 0.86, 0], color: edge(P, 0.3), mat: edgeMat(P) }); for (const s of [-1, 1]) g.add(plate([[0, 0], [s * 0.075, -0.11], [s * 0.03, 0.05]], 0.022, 0.006), { at: [0, 0.9, 0], color: P.steel, mat: P.metal });
    g.add(tube(Array.from({ length: 26 }, (_, k) => [Math.sin(k * 0.98) * 0.034, 0.5 + k * 0.007, Math.cos(k * 0.98) * 0.034]), 0.011, 5), { color: '#e6bf74', mat: GRIP }); g.add(tube([[0.03, 0.5, 0], [0.1, 0.3, 0.02], [0.05, 0.02, 0.03]], 0.01, 5), { color: '#e6bf74', mat: GRIP }); return L;
  },
  Longsword(g, P) { // 槳刃：螺旋槳的一片葉子
    const L = 1.14, W = (t) => 0.07 + 0.15 * Math.sin(Math.min(1, t * 1.02) * Math.PI * 0.82 + 0.12) ** 1.2; g.add(blade(L, (t) => W(t) * (t > 0.9 ? 1 - ((t - 0.9) / 0.1) ** 2 * 0.5 : 1), 0.036, { back: (t) => W(t) * 0.55 * (t > 0.88 ? 1 - ((t - 0.88) / 0.12) ** 2 * 0.7 : 1), bend: (t) => 0.02 - 0.07 * t * t }), { at: [0, 0.24, 0], color: edge(P, L, P.q === 0 ? '#9a7355' : mixc(BRONZE, '#ffd88a', P.q / 9)), mat: P.glow ? edgeMat(P) : [0.34, 0.65, 0] });
    g.add(lathe([[0.03, -0.06], [0.075, -0.05], [0.085, 0], [0.075, 0.05], [0.03, 0.09]], 8, { crease: 0.4 }), { at: [0, 0.18, 0], color: P.trim, mat: P.trimMat }); g.add(tube([[0, -0.42, 0], [0, 0.18, 0]], 0.028, 8), { color: IRON, mat: P.metal }); wrap(g, -0.38, -0.02, 0.036, NAVY, '#3b6aa3'); g.add(lathe([[0, -0.03], [0.05, -0.03], [0.05, 0.03], [0, 0.03]], 6, { crease: 0.3 }), { at: [0, -0.43, 0], color: P.steel, mat: P.metal }); bands(g, P, 0.02, 0.6, 0.14, 0.03, 3, 0.13); return L + 0.24;
  },
  Mace(g, P) { // 錨錘
    g.add(tube([[0, -0.46, 0], [0, 1.02, 0]], [0.032, 0.036], 8), { color: P.q === 0 ? '#7d5a44' : NAVY, mat: PAINT }); wrap(g, -0.42, 0.0, 0.041, ORANGE, '#ffa551'); g.add(box(0.44, 0.07, 0.07, 0.025), { at: [0, 0.62, 0], color: P.trim, mat: P.trimMat }); for (const s of [-1, 1]) g.add(ball(0.05, 0.05, 0.05, 8, 6), { at: [0.23 * s, 0.62, 0], color: P.trim, mat: P.trimMat });
    const pts = Array.from({ length: 11 }, (_, k) => { const a = -1.25 + (k / 10) * 2.5; return [Math.sin(a) * 0.36, 0.76 + Math.cos(a) * 0.3, 0]; }), c = P.glow ? mixc(P.steel, P.glow, 0.55) : P.steel; g.add(tube(pts, pts.map((_, k) => 0.05 + 0.035 * (1 - Math.abs(k - 5) / 5)), 8), { color: c, mat: edgeMat(P) });
    for (const s of [-1, 1]) g.add(plate([[0, 0.12], [0.11, 0.0], [0, -0.17], [-0.11, 0.0]], 0.08, 0.02), { at: [0.36 * s, 0.8, 0], rot: [0, 0, -0.45 * s], color: c, mat: edgeMat(P) }); g.add(ball(0.095, 0.085, 0.095, 10, 7), { at: [0, 1.05, 0], color: c, mat: edgeMat(P) }); g.add(tube(Array.from({ length: 13 }, (_, k) => [Math.sin((k / 12) * 6.283) * 0.07, -0.53 + Math.cos((k / 12) * 6.283) * 0.07, 0]), 0.017, 6, { cap: false }), { color: P.steel, mat: P.metal }); return 1.16;
  },
  Katana(g, P) { // 鋸條刀
    const L = 1.26, n = 17, s = [[-0.05, 0], [0.03, 0]]; for (let k = 0; k < n; k++) { const y = 0.05 + (k / n) * (L - 0.2); s.push([0.045, y], [0.092, y + 0.035], [0.05, y + 0.05]); } s.push([0.04, L - 0.1], [-0.035, L], [-0.055, L - 0.12]);
    g.add(plate(s, 0.02, 0.004), { at: [0, 0.2, 0], color: edge(P, L), mat: edgeMat(P) }); g.add(plate([[-0.075, -0.02], [-0.03, -0.02], [-0.03, L - 0.25], [-0.07, L - 0.32]], 0.036, 0.008), { at: [0, 0.2, 0], color: P.q === 0 ? '#8a6a52' : YELLOW, mat: PAINT }); for (let k = 0; k < 5; k++) g.add(ball(0.016, 0.016, 0.024, 6, 4), { at: [-0.05, 0.3 + k * 0.19, 0], color: P.trim, mat: P.trimMat });
    g.add(box(0.17, 0.05, 0.075, 0.018), { at: [0, 0.18, 0], color: P.trim, mat: P.trimMat }); wrap(g, -0.36, 0.15, 0.031, TAPE, '#5a6470'); g.add(lathe([[0, -0.03], [0.045, -0.03], [0.045, 0.03], [0, 0.03]], 8), { at: [0, -0.37, 0], color: RED, mat: PAINT }); return L + 0.18;
  },
  Estoc(g, P) { // 鉤篙：靠岸用的長竿，一頭尖、一頭勾
    g.add(tube([[0, -0.9, 0], [0, 1.04, 0]], 0.027, 8), { color: (x, y) => (Math.sin(y * 13) > 0 ? CREAM : P.q === 0 ? '#a8503c' : RED), mat: PAINT }); g.add(lathe([[0.032, -0.09], [0.045, -0.06], [0.045, 0.05], [0.03, 0.1]], 8), { at: [0, 1.04, 0], color: P.trim, mat: P.trimMat });
    g.add(lathe([[0.034, 0], [0.036, 0.1], [0.02, 0.32], [0, 0.44]], 8), { at: [0, 1.08, 0], color: P.glow ? mixc(P.steel, P.glow, 0.7) : P.steel, mat: edgeMat(P) }); g.add(tube([[0, 1.1, 0], [0.1, 1.16, 0], [0.17, 1.1, 0], [0.18, 0.99, 0], [0.13, 0.93, 0]], [0.03, 0.03, 0.028, 0.022, 0.006], 7), { color: P.steel, mat: P.metal }); wrap(g, -0.25, 0.1, 0.032, TAPE); wrap(g, 0.35, 0.55, 0.032, TAPE); return 1.5;
  },
  Buckler(g, P) { // 輪蓋盾
    const c = P.q === 0 ? '#9a7355' : P.steel, R = Math.PI / 2; g.add(lathe(rows([[0.24, 0], [0.33, -0.03], [0.33, 0], [0.3, 0.012], [0.25, 0.03], [0.12, 0.035], [0.1, 0.055], [0, 0.06]], 0.03), 48), { rot: [R, 0, 0], color: (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(x, z); return r < 0.24 && r > 0.13 && Math.cos(a * 6) > 0.2 ? '#2a3036' : c; }, mat: [P.metal[0], P.metal[1], 0] });
    g.add(lathe([[0.27, -0.016], [0.295, 0], [0.27, 0.016]], 24), { at: [0, 0, 0.024], rot: [R, 0, 0], color: P.trim, mat: P.trimMat }); g.add(lathe([[0.07, -0.01], [0.085, 0], [0.07, 0.045], [0, 0.05]], 14), { at: [0, 0, 0.045], rot: [R, 0, 0], color: P.trim, mat: P.trimMat }); return 0.34;
  },
  'Kite Shield'(g, P) { // 艙門盾
    const s = [[-0.17, 0.44], [0.17, 0.44], [0.25, 0.36], [0.25, -0.36], [0.17, -0.44], [-0.17, -0.44], [-0.25, -0.36], [-0.25, 0.36]], R = Math.PI / 2; g.add(plate(s, 0.045, 0.02), { color: (x, y) => (y < -0.02 ? '#7fc4b2' : CREAM), mat: PAINT }); g.add(plate(s.map(([x, y]) => [x * 1.09, y * 1.05]), 0.028, 0.012), { at: [0, 0, -0.016], color: P.trim, mat: P.trimMat });
    g.add(lathe([[0.08, 0.0], [0.13, 0.0], [0.135, 0.03], [0.11, 0.045], [0.085, 0.03]], 18), { at: [0, 0.19, 0.02], rot: [R, 0, 0], color: BRONZE, mat: [0.34, 0.65, 0] }); g.add(lathe([[0.09, 0.012], [0, 0.02]], 16), { at: [0, 0.19, 0.02], rot: [R, 0, 0], color: '#58b7d8', mat: [0.12, 0.2, 0] }); g.add(box(0.3, 0.05, 0.03, 0.012), { at: [0, -0.16, 0.035], color: RED, mat: PAINT }); g.add(ball(0.05, 0.05, 0.035, 10, 6), { at: [0, -0.16, 0.045], color: P.steel, mat: P.metal });
    for (const [x, y] of s) g.add(ball(0.018, 0.018, 0.014, 6, 4), { at: [x * 0.84, y * 0.9, 0.028], color: P.steel, mat: P.metal }); return 0.46;
  },
  Force(g, P) { // 太陽能板
    g.add(box(0.56, 0.76, 0.03, 0.01), { color: '#e6ecee', mat: [0.35, 0.6, 0] }); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) g.add(box(0.158, 0.162, 0.014, 0.004), { at: [-0.17 + i * 0.17, -0.265 + j * 0.177, 0.016], color: (x, y) => mixc('#143a8c', '#2f7fe0', 0.5 + 0.5 * Math.sin((x + y) * 26)), mat: [0.12, 0.45, 0.08] });
    g.add(box(0.6, 0.07, 0.045, 0.015), { at: [0, 0.38, 0], color: P.trim, mat: P.trimMat }); g.add(box(0.6, 0.07, 0.045, 0.015), { at: [0, -0.38, 0], color: P.trim, mat: P.trimMat }); for (const s of [-1, 1]) g.add(tube([[s * 0.2, 0.36, -0.02], [s * 0.2, 0, -0.06], [s * 0.2, -0.36, -0.02]], 0.02, 6, { flat: 0.5 }), { color: ORANGE, mat: GRIP }); return 0.44;
  },
};

/** @returns {{geo: import('./three.js').BufferGeometry, tip: number}} */
export function weaponGeometry(item) {
  const g = new Geo(), P = palette(item); g.push([0, 0, 0], [0, 0, 0], P.size); const tip = BUILD[item.tpl](g, P) * P.size; g.pop(); return { geo: g.build(), tip };
}
export const elementOf = (item) => (item?.pre && TEMPLATES[item.tpl].slot === 'main' ? item.pre : null);
/** 揮擊光弧的顏色：元素優先，其次品質，不然就是白的。 */
export const trailColor = (item) => rgb(elementOf(item) ? ELEMENT[item.pre] : item && item.q >= 5 ? QUALITIES[item.q].color : '#8fe0ff');
