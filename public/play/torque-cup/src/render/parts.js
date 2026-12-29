// 玩家機器人的零件模型。每一種零件都有自己的輪廓；詞綴改塗層顏色，品質改飾條顏色。
import { Geo, box, cyl, sphere, capsule, torus, extrude, ngon, gearShape, sawShape, tube, drillBit, plane, lathe, shade } from './geo.js';
import { decal } from './atlas.js';
import { TAU } from './math.js';

export const PAINTS = {
  red: { a: '#e63f2c', b: '#fff1da', c: '#27375c', d: '#ffc226' },
  blue: { a: '#1f78dd', b: '#fbfdff', c: '#22304f', d: '#ff8f1f' },
  yellow: { a: '#ffb519', b: '#fff7e3', c: '#39404f', d: '#e8482f' },
};
const STEEL = '#c3cbd6', DARK = '#4a5366', RUB = '#2c313d', GLASS = '#18233d', CREAM = '#fff8ea';
export const COAT = { fire: '#ff5b26', cold: '#74cdf6', elec: '#ffd02e', wind: '#3fcf9c', mirror: '#f4f8ff' };
const TRIM = { q1: '#98a3b3', q2: '#2fae74', q3: '#2f86e8', q4: '#f0782c', q5: '#e6488a' };
const coat = (part, fallback) => (part.prefix && COAT[part.prefix]) || fallback;
const coatMat = (part, m) => (part.prefix === 'mirror' ? 'chrome' : part.prefix && COAT[part.prefix] ? 'paint' : m);
const Z = Math.PI / 2;

const bolts = (g, list, r = 0.028, color = STEEL) => { for (const [x, y, z, rx = 0] of list) g.put(cyl(r, r * 0.8, 0.03, 8, 0.008), { color, mat: 'steel', at: [x, y, z], rot: [Z + rx, 0, 0] }); };
const sticker = (g, name, w, h, at, rot = [0, 0, 0], color = '#ffffff') => g.put(plane(w, h), { color, mat: 'matte', decal: decal(name), at, rot });

// ---------- 單手武器：原點在手肘，沿 -Y 伸出 ----------
export function armGeos(part, P, icon = false) {
  const t = TRIM[part.quality], heavy = part.suffix === 'heavyhit', out = {};
  const g = new Geo();
  if (!icon) g.put(cyl(0.125, 0.125, 0.16, 18, 0.03), { color: RUB, mat: 'rubber', rot: [0, 0, Z] }); // 手肘軸。小圖不畫：黑色圓頭接在錐座後面，看起來像燈座
  if (part.base === 'drill') {
    g.put(cyl(0.15, 0.185, 0.34, 20, 0.04), { color: P.a, at: [0, -0.23, 0] });
    g.put(torus(0.175, 0.03, 24, 8), { color: t, at: [0, -0.2, 0] });
    g.put(box(0.13, 0.2, 0.12, 0.03), { color: P.b, at: [0, -0.22, -0.17] });
    g.put(cyl(0.2, 0.2, 0.1, 22, 0.03), { color: DARK, mat: 'dark', at: [0, -0.44, 0] });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.put(box(0.07, 0.16, 0.05, 0.015), { color: STEEL, mat: 'steel', at: [Math.sin(a) * 0.17, -0.52, Math.cos(a) * 0.17], rot: [0, a, 0] }); }
    if (part.suffix === 'sight') g.put(cyl(0.04, 0.04, 0.2, 12, 0.01), { color: GLASS, mat: 'glass', at: [0, -0.3, 0.2] });
    const b = new Geo(), c = coat(part, STEEL), L = heavy ? 0.74 : 0.62, r = heavy ? 0.225 : 0.19;
    b.put(cyl(0.12, r * 0.92, 0.1, 22, 0.02), { color: DARK, mat: 'dark', at: [0, 0.02, 0] });
    b.put(drillBit(r, L), { color: c, mat: coatMat(part, 'steel') });
    out.tool = { geo: b, at: [0, -0.56, 0], spin: 'y', speed: 9 };
  } else if (part.base === 'hammer') {
    g.put(cyl(0.12, 0.15, 0.24, 18, 0.03), { color: P.a, at: [0, -0.18, 0] });
    g.put(torus(0.13, 0.028, 24, 8), { color: t, at: [0, -0.28, 0] });
    g.put(cyl(0.075, 0.075, 0.34, 14, 0.01), { color: STEEL, mat: 'steel', at: [0, -0.42, 0] });
    // 一頭方塊紋槌面、一頭收成楔形的實心鐵鎚。不要亮銀色的身體配上下黑框：垂著的時候像提燈
    const s = heavy ? 1.14 : 1, own = part.prefix && COAT[part.prefix], y = -0.66, z = 0.03;
    g.put(box(0.34 * s, 0.34 * s, 0.38 * s, 0.045), { color: own || '#717d90', mat: own ? coatMat(part, 'paint') : 'matte', at: [0, y, z] });
    g.put(box(0.47 * s, 0.47 * s, 0.12 * s, 0.035), { color: DARK, mat: 'dark', at: [0, y, z + 0.24 * s] });
    for (const u of [-0.11, 0.11]) for (const v of [-0.11, 0.11]) g.put(box(0.15 * s, 0.15 * s, 0.07, 0.025), { color: STEEL, mat: 'steel', at: [u * s, y + v * s, z + 0.315 * s] });
    g.put(extrude([[0, -0.15], [0.3, -0.035], [0.3, 0.035], [0, 0.15]].map((q) => [q[0] * s, q[1] * s]), 0.27 * s, 0.018), { color: P.d, at: [0, y, z - 0.17 * s], rot: [0, Z, 0] });
    for (const k of [-1, 1]) sticker(g, 'hazard', 0.3 * s, 0.085 * s, [k * 0.1725 * s, y, z - 0.02 * s], [0, k * Z, 0]);
  } else if (part.base === 'saw') {
    // 方盒前臂，外側掛一片大圓鋸。不要細脖子、錐形座或外張的護罩：配上圓盤，輪廓會變成燈泡或手電筒
    const R = heavy ? 0.45 : 0.41, y = -0.56, c = coat(part, STEEL);
    g.put(box(0.25, 0.62, 0.27, 0.05), { color: P.a, at: [-0.03, -0.41, 0] });
    g.put(box(0.29, 0.07, 0.31, 0.025), { color: t, at: [-0.03, -0.18, 0] });
    g.put(box(0.21, 0.13, 0.23, 0.035), { color: P.b, at: [-0.03, -0.74, 0] });
    for (const z of [-0.07, 0, 0.07]) g.put(box(0.02, 0.24, 0.028, 0.008), { color: DARK, mat: 'dark', at: [-0.16, -0.5, z] });
    g.put(box(0.12, 0.2, 0.2, 0.03), { color: DARK, mat: 'dark', at: [0.12, y, 0] });
    const b = new Geo();
    b.put(extrude(sawShape(R, 20, 0.05), 0.04, 0.01), { color: c, mat: coatMat(part, 'steel'), rot: [0, Z, 0] });
    b.put(cyl(R * 0.42, R * 0.42, 0.06, 28, 0.014), { color: P.d, rot: [0, 0, Z] }); b.put(cyl(R * 0.24, R * 0.24, 0.11, 6, 0.014), { color: DARK, mat: 'dark', rot: [0, 0, Z] });
    b.put(cyl(0.05, 0.05, 0.15, 6, 0.012), { color: STEEL, mat: 'steel', rot: [0, 0, Z] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; b.put(box(0.05, 0.13, 0.03, 0.008), { color: DARK, mat: 'dark', at: [0, Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66], rot: [a, 0, 0] }); }
    out.tool = { geo: b, at: [0.21, y, 0], spin: 'x', speed: 14 };
  }
  out.arm = g;
  return out;
}

export function shieldGeo(part, P) {
  const g = new Geo(), t = TRIM[part.quality], wall = part.suffix === 'wall', thick = part.prefix === 'thick', alloy = part.prefix === 'alloy', s = wall ? 1.13 : 1, d = thick ? 0.15 : 0.09;
  g.put(cyl(0.125, 0.125, 0.16, 18, 0.03), { color: RUB, mat: 'rubber', rot: [0, 0, Z] });
  g.put(cyl(0.12, 0.13, 0.36, 18, 0.03), { color: P.a, at: [0, -0.22, 0] });
  g.put(box(0.2, 0.2, 0.2, 0.05), { color: DARK, mat: 'dark', at: [0, -0.42, 0.02] });
  // 一片拆下來的車門。平面座標：x 向右、y 向上，out 是離門板中心多遠
  const on = (q, x, y, out, o) => g.put(q, { ...o, at: [x * s, -0.5 - out, y * s + 0.05], rot: [Z, 0, 0], scale: [s, s, 1] });
  const door = [[-0.36, -0.46], [0.38, -0.46], [0.44, -0.4], [0.44, 0.12], [0.37, 0.46], [0.3, 0.52], [-0.08, 0.52], [-0.17, 0.48], [-0.42, 0.12], [-0.42, -0.4]], sill = [[-0.36, -0.46], [0.38, -0.46], [0.44, -0.4], [0.44, -0.2], [-0.42, -0.2], [-0.42, -0.4]];
  on(extrude(door.map(([x, y]) => [x * 1.06, y * 1.06]), 0.045, 0.014), 0, 0, -0.045, { color: t });
  on(extrude(door, d, 0.028), 0, 0, 0, alloy ? { color: '#dfe5ec', mat: 'steel' } : { color: P.a });
  on(extrude(sill.map(([x, y]) => [x * 1.018, y * 1.018]), d + 0.018, 0.02), 0, 0, 0, { color: P.b }); // 比門大一點點，邊緣才不會跟門疊在同一面上閃
  on(extrude([[-0.29, 0.13], [0.35, 0.13], [0.3, 0.4], [0.25, 0.44], [-0.05, 0.44], [-0.11, 0.41]], 0.03, 0.01), 0, 0, d / 2, { color: '#9fdcf7', mat: 'glass' });
  for (const x of [0, 0.13]) on(extrude([[-0.04, 0.15], [0.03 - x * 0.25, 0.15], [0.13 - x * 0.25, 0.42], [0.06, 0.42]], 0.006, 0.002), x, 0, d / 2 + 0.018, { color: '#ffffff', mat: 'matte' });
  on(extrude([[-0.41, -0.035], [0.43, -0.035], [0.43, 0.035], [-0.41, 0.035]], 0.05, 0.016), 0, -0.2, d / 2, { color: RUB, mat: 'rubber' });
  on(extrude([[-0.12, -0.035], [0.12, -0.035], [0.12, 0.035], [-0.12, 0.035]], 0.02, 0.006), 0.27, 0.03, d / 2, { color: DARK, mat: 'dark' });
  on(extrude([[-0.1, -0.022], [0.1, -0.022], [0.1, 0.022], [-0.1, 0.022]], 0.04, 0.014), 0.27, 0.035, d / 2 + 0.026, { color: STEEL, mat: 'chrome' });
  for (const [r, c, o] of [[0.142, P.b, 0.004], [0.118, P.a, 0.008]]) g.put(cyl(r * s, r * s, 0.02, 28, 0.006), { color: c, at: [-0.14 * s, -0.5 - d / 2 - o, -0.02 * s + 0.05] });
  on(plane(0.16, 0.16), -0.14, -0.02, d / 2 + 0.0195, { color: P.a, decal: decal('gear') });
  // 內側：戰鬥時常從背後看到，所以有內裝板、車窗、扶手、搖把和置物袋
  const bk = -Math.max(0.068, d / 2), slab = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]], peg = (r, h, x, y, out, o) => g.put(cyl(r, r, h, 18, 0.008), { ...o, at: [x * s, -0.5 - out, y * s + 0.05] });
  on(extrude([[-0.33, -0.41], [0.35, -0.41], [0.385, -0.375], [0.385, 0.075], [-0.345, 0.075], [-0.375, 0.04], [-0.375, -0.375]], 0.022, 0.008), 0, 0, bk - 0.004, { color: P.b });
  on(extrude([[-0.29, 0.14], [0.35, 0.14], [0.3, 0.4], [0.25, 0.44], [-0.05, 0.44], [-0.11, 0.41]], 0.02, 0.008), 0, 0, bk - 0.002, { color: '#9fdcf7', mat: 'glass' });
  on(extrude(slab(0.3, 0.075), 0.045, 0.016), 0.01, -0.315, bk - 0.022, { color: P.a });
  on(extrude(slab(0.115, 0.03), 0.075, 0.02), 0.24, -0.09, bk - 0.045, { color: DARK, mat: 'dark' });
  peg(0.045, 0.03, -0.25, -0.05, bk - 0.02, { color: STEEL, mat: 'steel' });
  on(extrude(slab(0.018, 0.075), 0.018, 0.006), -0.25, -0.115, bk - 0.035, { color: STEEL, mat: 'chrome' });
  peg(0.026, 0.06, -0.25, -0.18, bk - 0.06, { color: DARK, mat: 'dark' });
  if (thick) { on(plane(0.78, 0.13), 0.01, -0.33, d / 2 + 0.012, { mat: 'matte', decal: decal('hazard') }); }
  if (wall) for (const [x, y] of [[-0.37, -0.12], [0.39, -0.12], [-0.33, -0.4], [0.35, -0.4]]) g.put(cyl(0.045, 0.035, 0.05, 8, 0.01), { color: STEEL, mat: 'steel', at: [x * s, -0.5 - d / 2 - 0.02, y * s + 0.05] });
  return g;
}

// ---------- 雙手武器：原點在握把中心，槍口朝 +Z ----------
export function bigGeos(part, P) {
  const t = TRIM[part.quality], g = new Geo(), out = { arm: g }, c = coat(part, STEEL), heavy = part.suffix === 'heavyhit';
  if (part.base === 'pile') {
    g.put(cyl(0.24, 0.24, 0.72, 22, 0.05), { color: P.a, rot: [Z, 0, 0], at: [0, 0.04, 0.16] });
    g.put(box(0.52, 0.48, 0.13, 0.05), { color: DARK, mat: 'dark', at: [0, 0.04, 0.5] });
    g.put(torus(0.262, 0.03, 28, 8), { color: t, rot: [Z, 0, 0], at: [0, 0.04, 0.02] });
    g.put(cyl(0.2, 0.26, 0.16, 22, 0.05), { color: P.b, rot: [Z, 0, 0], at: [0, 0.04, -0.26] });
    g.pair(cyl(0.05, 0.05, 0.62, 12, 0.01), { color: STEEL, mat: 'steel', rot: [Z, 0, 0], at: [0.27, 0.16, 0.18] });
    g.pair(cyl(0.075, 0.075, 0.3, 14, 0.02), { color: P.d, rot: [Z, 0, 0], at: [0.27, 0.16, 0.02] });
    g.put(tube([[0, 0.28, -0.2], [0, 0.44, -0.05], [0, 0.42, 0.2], [0, 0.27, 0.36]], 0.035, 8, 5), { color: RUB, mat: 'rubber' });
    g.put(box(0.05, 0.2, 0.05, 0.02), { color: RUB, mat: 'rubber', at: [0, -0.26, 0.34] }); g.put(box(0.05, 0.2, 0.05, 0.02), { color: RUB, mat: 'rubber', at: [0, -0.2, -0.2] });
    sticker(g, 'hazard', 0.4, 0.09, [0.2, 0.2, 0.2], [0, Z, 0.0]);
    const b = new Geo(), s = heavy ? 1.16 : 1;
    b.pair(cyl(0.055, 0.055, 0.44, 14, 0.01), { color: STEEL, mat: 'steel', rot: [Z, 0, 0], at: [0.13, 0, 0.02] }); // 兩根活塞桿推一塊方方正正的槌頭
    b.put(box(0.48 * s, 0.4 * s, 0.3, 0.06), { color: part.prefix ? c : P === PAINTS.red ? STEEL : P.d, mat: coatMat(part, 'paint'), at: [0, 0, 0.32] });
    b.put(box(0.55 * s, 0.47 * s, 0.1, 0.035), { color: DARK, mat: 'dark', at: [0, 0, 0.5] });
    for (const x of [-0.14, 0.14]) for (const y of [-0.115, 0.115]) b.put(box(0.15 * s, 0.13 * s, 0.07, 0.025), { color: STEEL, mat: 'steel', at: [x * s, y * s, 0.56] });
    for (const m of [1, -1]) sticker(b, 'hazard', 0.24, 0.12, [0.241 * s * m, 0, 0.32], [0, Z * m, 0]);
    out.tool = { geo: b, at: [0, 0.04, 0.56], push: 0.42 };
  } else {
    g.put(box(0.38, 0.4, 0.56, 0.09), { color: P.a, at: [0, 0.02, -0.02] });
    g.put(box(0.42, 0.14, 0.3, 0.05), { color: P.b, at: [0, 0.2, -0.04] });
    g.put(box(0.41, 0.06, 0.5, 0.02), { color: t, at: [0, 0.07, -0.02] });
    g.put(cyl(0.11, 0.11, 0.1, 16, 0.02), { color: DARK, mat: 'dark', rot: [0, 0, Z], at: [0.2, 0, -0.08] });
    g.put(tube([[-0.24, 0.02, 0.2], [-0.26, 0.34, 0.24], [0.26, 0.34, 0.24], [0.24, 0.02, 0.2]], 0.036, 8, 5), { color: RUB, mat: 'rubber' });
    g.put(tube([[0, 0.12, -0.26], [0, 0.16, -0.46], [0, -0.1, -0.46], [0, -0.12, -0.26]], 0.04, 8, 5), { color: RUB, mat: 'rubber' });
    g.put(cyl(0.05, 0.05, 0.2, 10, 0.01), { color: STEEL, mat: 'steel', at: [-0.1, 0.34, -0.14] }); g.put(cyl(0.065, 0.065, 0.05, 10, 0.01), { color: DARK, mat: 'dark', at: [-0.1, 0.45, -0.14] });
    const L = heavy ? 1.2 : 1.06, w = heavy ? 0.2 : 0.17;
    const bar = []; for (let i = 0; i <= 10; i++) { const a = -Z + (i / 10) * Math.PI; bar.push([L + Math.cos(a) * w, Math.sin(a) * w]); } bar.push([0, w], [0, -w]);
    g.put(extrude(bar, 0.06, 0.012), { color: coat(part, CREAM), mat: coatMat(part, 'paint'), rot: [0, -Z, 0], at: [0, 0, 0.24] });
    sticker(g, 'hazard', 0.62, 0.12, [0.034, 0, 0.82], [0, Z, 0]); sticker(g, 'hazard', 0.62, 0.12, [-0.034, 0, 0.82], [0, -Z, 0]);
    const b = new Geo(), n = 30, per = L * 2 + Math.PI * w;
    for (let i = 0; i < n; i++) { let d = (i / n) * per, y, z, r; if (d < L) { z = d; y = w; r = 0; } else if (d < L + Math.PI * w) { const a = (d - L) / w; z = L + Math.sin(a) * w; y = Math.cos(a) * w; r = a; } else { z = L - (d - L - Math.PI * w); y = -w; r = Math.PI; }
      b.put(extrude([[-0.035, -0.012], [0.035, -0.012], [0.03, 0.05], [-0.005, 0.02]], i % 2 ? 0.1 : 0.05, 0.006), { color: i % 2 ? STEEL : DARK, mat: 'steel', at: [0, y, z + 0.24], rot: [r, 0, 0].map((v, k) => (k === 0 ? v : 0)), scale: 1 }); }
    // 鏈齒的多邊形畫在 XY 平面，轉成沿 Z 前進
    out.tool = { geo: b, at: [0, 0, 0], buzz: true };
  }
  return out;
}

// ---------- 機身 ----------
export const BODY = {
  heavy: { sw: 0.74, sy: 0.6, hip: 0.3, hy: 0.84, waist: 1.0, headY: 0.98, headZ: 0.06, arm: 1.12, back: -0.42 },
  light: { sw: 0.62, sy: 0.56, hip: 0.25, hy: 0.84, waist: 0.98, headY: 0.86, headZ: 0.02, arm: 1, back: -0.32 },
  aero: { sw: 0.56, sy: 0.56, hip: 0.21, hy: 0.9, waist: 1.04, headY: 0.84, headZ: 0.0, arm: 0.94, back: -0.3 },
};
export function bodyGeos(part, P) {
  const t = TRIM[part.quality], g = new Geo(), leg = new Geo(), hip = new Geo(), pad = new Geo();
  const stripe = part.prefix && { resFire: COAT.fire, resCold: COAT.cold, resElec: COAT.elec, resWind: COAT.wind }[part.prefix];
  const alloy = part.prefix === 'alloy';
  if (part.base === 'heavy') {
    const A = alloy ? '#e4e9ef' : P.a, am = alloy ? 'steel' : 'paint';
    g.put(cyl(0.34, 0.3, 0.2, 20, 0.04), { color: RUB, mat: 'rubber', at: [0, 0.06, 0] });
    g.put(box(1.16, 0.74, 0.8, 0.13, 4), { color: A, mat: am, at: [0, 0.5, 0] });
    g.put(box(0.9, 0.5, 0.12, 0.05), { color: P.b, at: [0, 0.54, 0.4] });
    g.put(box(0.94, 0.09, 0.14, 0.03), { color: t, at: [0, 0.27, 0.4] });
    bolts(g, [[-0.38, 0.72, 0.465], [0.38, 0.72, 0.465], [-0.38, 0.37, 0.465], [0.38, 0.37, 0.465]], 0.034);
    g.put(box(0.7, 0.16, 0.62, 0.05), { color: P.c, at: [0, 0.9, -0.02] });
    for (const x of [-0.2, 0, 0.2]) g.put(box(0.1, 0.05, 0.08, 0.02), { color: DARK, mat: 'dark', at: [x, 0.17, 0.4] });
    hip.put(box(0.68, 0.26, 0.52, 0.08), { color: P.c }); hip.put(box(0.3, 0.3, 0.12, 0.04), { color: P.b, at: [0, -0.04, 0.28] }); hip.pair(box(0.2, 0.32, 0.5, 0.05), { color: A, mat: am, at: [0.4, -0.05, 0], rot: [0, 0, 0.16] });
    leg.put(cyl(0.14, 0.15, 0.34, 16, 0.04), { color: RUB, mat: 'rubber', at: [0, -0.16, 0] });
    leg.put(box(0.36, 0.44, 0.42, 0.09), { color: A, mat: am, at: [0, -0.5, 0.02] }); leg.put(box(0.26, 0.2, 0.1, 0.04), { color: P.b, at: [0, -0.42, 0.24] });
    leg.put(box(0.42, 0.18, 0.64, 0.06), { color: P.c, at: [0, -0.75, 0.08] }); leg.put(box(0.38, 0.1, 0.16, 0.04), { color: t, at: [0, -0.72, 0.36] });
    pad.put(box(0.48, 0.36, 0.6, 0.12), { color: A, mat: am, at: [0.06, 0.02, 0] }); pad.put(box(0.1, 0.28, 0.48, 0.04), { color: stripe || P.b, at: [0.31, 0.02, 0] }); pad.put(box(0.5, 0.07, 0.62, 0.03), { color: t, at: [0.06, -0.13, 0] });
    if (stripe) g.put(box(1.18, 0.1, 0.82, 0.03), { color: stripe, at: [0, 0.8, 0] });
    if (part.prefix === 'plated') pad.put(extrude(ngon(6, 0.3), 0.07, 0.02), { color: STEEL, mat: 'steel', at: [0.4, 0.04, 0], rot: [0, Z, 0] });
  } else if (part.base === 'light') {
    g.put(cyl(0.25, 0.22, 0.2, 18, 0.04), { color: RUB, mat: 'rubber', at: [0, 0.06, 0] });
    g.put(box(0.92, 0.6, 0.6, 0.17, 4), { color: P.a, at: [0, 0.48, 0] });
    g.put(extrude([[-0.34, 0.24], [0.34, 0.24], [0.2, -0.16], [-0.2, -0.16]], 0.1, 0.03), { color: P.b, at: [0, 0.5, 0.3] });
    g.put(box(0.66, 0.08, 0.5, 0.03), { color: t, at: [0, 0.2, 0.02] });
    g.pair(box(0.08, 0.24, 0.3, 0.03), { color: P.c, at: [0.45, 0.4, 0] });
    g.put(cyl(0.22, 0.26, 0.08, 18, 0.02), { color: P.c, at: [0, 0.79, 0] });
    hip.put(box(0.52, 0.22, 0.4, 0.08), { color: P.c }); hip.put(box(0.2, 0.22, 0.1, 0.04), { color: P.b, at: [0, -0.02, 0.21] });
    leg.put(cyl(0.11, 0.12, 0.36, 16, 0.04), { color: RUB, mat: 'rubber', at: [0, -0.16, 0] });
    leg.put(cyl(0.16, 0.14, 0.42, 18, 0.06), { color: P.a, at: [0, -0.48, 0] }); leg.put(sphere(0.12, 16), { color: P.b, at: [0, -0.3, 0.07] });
    leg.put(box(0.3, 0.16, 0.5, 0.07), { color: P.b, at: [0, -0.76, 0.08] }); leg.put(box(0.31, 0.06, 0.52, 0.025), { color: P.c, at: [0, -0.82, 0.08] });
    pad.put(sphere(0.25, 20, 0.42, 1), { color: P.a, at: [0, -0.06, 0] }); pad.put(torus(0.235, 0.028, 24, 8), { color: t, at: [0, -0.1, 0] });
    if (part.prefix === 'thick') { g.put(box(0.6, 0.36, 0.1, 0.04), { color: STEEL, mat: 'steel', at: [0, 0.48, 0.37] }); bolts(g, [[-0.24, 0.6, 0.43], [0.24, 0.6, 0.43], [-0.24, 0.36, 0.43], [0.24, 0.36, 0.43]]); }
  } else {
    g.put(cyl(0.2, 0.18, 0.2, 18, 0.04), { color: RUB, mat: 'rubber', at: [0, 0.05, 0] });
    g.put(lathe([[0, 0.12], [0.2, 0.14], [0.36, 0.3], [0.42, 0.5], [0.36, 0.7], [0.2, 0.8], [0, 0.82]], 28, 60), { color: P.a, scale: [1.04, 1, 0.8] });
    g.put(lathe([[0, 0.0], [0.13, 0.03], [0.2, 0.16], [0.12, 0.36], [0, 0.44]], 20, 60), { color: P.b, at: [0, 0.52, 0.18], rot: [Z * 0.82, 0, 0], scale: [1.15, 0.62, 0.9] });
    g.pair(extrude([[0, 0], [0.36, 0.3], [0.4, 0.44], [0.1, 0.24]], 0.05, 0.015), { color: P.b, at: [0.12, 0.5, -0.24], rot: [0, 0.5, 0] });
    g.pair(extrude([[0.02, 0], [0.28, -0.05], [0.34, -0.14], [0.04, -0.12]], 0.05, 0.015), { color: t, at: [0.12, 0.42, -0.24], rot: [0, 0.5, 0] });
    g.put(torus(0.3, 0.03, 28, 8), { color: P.c, at: [0, 0.27, 0], scale: [1.04, 1, 0.84] });
    hip.put(sphere(0.25, 18), { color: P.c, scale: [1, 0.6, 0.8] }); hip.put(box(0.14, 0.2, 0.08, 0.03), { color: P.b, at: [0, -0.02, 0.19] });
    leg.put(cyl(0.085, 0.09, 0.4, 14, 0.03), { color: RUB, mat: 'rubber', at: [0, -0.18, 0] });
    leg.put(lathe([[0, -0.74], [0.08, -0.72], [0.14, -0.5], [0.12, -0.32], [0.05, -0.26], [0, -0.26]], 18, 60), { color: P.a });
    leg.put(extrude([[0, 0], [0.18, 0.16], [0.18, 0.26], [0, 0.2]], 0.04, 0.012), { color: P.b, at: [0, -0.62, -0.08], rot: [0, Z, 0] });
    leg.put(box(0.2, 0.12, 0.5, 0.055), { color: P.b, at: [0, -0.83, 0.1] }); leg.put(box(0.21, 0.045, 0.52, 0.02), { color: P.c, at: [0, -0.88, 0.1] });
    pad.put(sphere(0.2, 20), { color: P.a, scale: [1, 0.86, 1.2] }); pad.put(extrude([[-0.12, 0], [0.12, 0], [0.02, 0.24], [-0.1, 0.26]], 0.05, 0.014), { color: t, at: [0.02, 0.1, -0.04], rot: [0, Z, 0] });
    if (part.prefix === 'savage') for (const s of [-0.1, 0.1]) pad.put(cyl(0.045, 0.002, 0.2, 10, 0.001), { color: STEEL, mat: 'steel', at: [0.16, 0.06, s], rot: [0, 0, -1.1] });
  }
  if (stripe && part.base !== 'heavy') { pad.put(torus(part.base === 'light' ? 0.2 : 0.16, 0.035, 22, 8), { color: stripe, at: [0, 0.06, 0] }); g.put(box(part.base === 'light' ? 0.94 : 0.5, 0.06, part.base === 'light' ? 0.62 : 0.5, 0.025), { color: stripe, at: [0, part.base === 'light' ? 0.69 : 0.72, 0] }); }
  if (part.prefix === 'brisk') g.pair(extrude([[0, 0], [0.2, 0.08], [0.26, 0.26], [0.02, 0.14]], 0.04, 0.012), { color: P.d, at: [0.3, 0.62, -0.28], rot: [0, 0.9, 0] });
  return { torso: g, leg, hip, pad };
}

// ---------- 核心：裝在背上，也單獨拿來做縮圖。中心在原點，正面朝 -Z（背向） ----------
export function coreGeos(part, P) {
  const t = TRIM[part.quality], g = new Geo(), out = { core: g };
  if (part.base === 'diesel') {
    g.put(box(0.52, 0.42, 0.3, 0.05), { color: '#d9552f' }); g.put(box(0.56, 0.08, 0.32, 0.02), { color: t, at: [0, -0.1, 0] });
    for (const x of [-0.16, 0, 0.16]) { g.put(cyl(0.075, 0.075, 0.16, 14, 0.015), { color: STEEL, mat: 'steel', at: [x, 0.27, 0.02] }); for (const y of [0.23, 0.28, 0.33]) g.put(cyl(0.092, 0.092, 0.018, 14, 0.004), { color: DARK, mat: 'dark', at: [x, y, 0.02] }); }
    // 排氣管：中段包隔熱套，管口往外後方彎。不要兩根直直朝上、頂端還有杯口，那是燭台的輪廓
    for (const s of [-1, 1]) {
      g.put(tube([[s * 0.2, 0.0, -0.08], [s * 0.33, 0.01, -0.14], [s * 0.37, 0.14, -0.17], [s * 0.37, 0.4, -0.18], [s * 0.4, 0.5, -0.19], [s * 0.49, 0.6, -0.23]], 0.052, 12, 6), { color: STEEL, mat: 'chrome' });
      g.put(cyl(0.085, 0.085, 0.27, 16, 0.02), { color: CREAM, at: [s * 0.37, 0.26, -0.175] });
      for (const y of [0.18, 0.26, 0.34]) g.put(box(0.176, 0.03, 0.085, 0.01), { color: DARK, mat: 'dark', at: [s * 0.37, y, -0.175] });
      g.put(cyl(0.056, 0.092, 0.12, 18, 0.008), { color: STEEL, mat: 'chrome', at: [s * 0.515, 0.625, -0.24], rot: [-0.3, 0, -s * 0.75] });
      g.put(cyl(0.074, 0.074, 0.01, 18, 0.002), { color: '#1b2233', mat: 'dark', at: [s * 0.556, 0.668, -0.259], rot: [-0.3, 0, -s * 0.75] });
    }
    g.put(cyl(0.13, 0.13, 0.08, 20, 0.02), { color: DARK, mat: 'dark', at: [0, -0.02, -0.18], rot: [Z, 0, 0] });
    const f = new Geo(); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; f.put(box(0.055, 0.14, 0.02, 0.008), { color: P.d, at: [Math.sin(a) * 0.07, Math.cos(a) * 0.07, 0], rot: [0, 0.5, -a] }); } f.put(cyl(0.035, 0.035, 0.05, 12, 0.01), { color: STEEL, mat: 'steel', rot: [Z, 0, 0] });
    out.spin = { geo: f, at: [0, -0.02, -0.24], speed: 11 };
  } else if (part.base === 'servo') {
    g.put(cyl(0.27, 0.27, 0.22, 28, 0.04), { color: P.b, rot: [Z, 0, 0] }); g.put(torus(0.27, 0.035, 32, 8), { color: t, rot: [Z, 0, 0], at: [0, 0, -0.07] });
    g.pair(cyl(0.09, 0.09, 0.34, 16, 0.03), { color: '#2fae9a', at: [0.33, 0, 0.02] }); g.pair(cyl(0.05, 0.05, 0.42, 12, 0.01), { color: STEEL, mat: 'steel', at: [0.33, 0, 0.02] });
    const f = new Geo(); f.put(extrude(gearShape(0.25, 14, 0.05), 0.07, 0.014), { color: '#ffc226' }); f.put(cyl(0.15, 0.15, 0.09, 24, 0.012), { color: '#2fae9a', rot: [Z, 0, 0] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; f.put(cyl(0.022, 0.022, 0.1, 8, 0.004), { color: CREAM, at: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0], rot: [Z, 0, 0] }); } f.put(cyl(0.045, 0.045, 0.13, 6, 0.012), { color: STEEL, mat: 'steel', rot: [Z, 0, 0] });
    out.spin = { geo: f, at: [0, 0, -0.15], speed: 3.4 };
  } else {
    g.put(box(0.62, 0.2, 0.3, 0.05), { color: P.c, at: [0, -0.22, 0] }); g.put(box(0.64, 0.05, 0.32, 0.015), { color: t, at: [0, -0.13, 0] });
    for (const x of [-0.17, 0.17]) { g.put(cyl(0.145, 0.145, 0.44, 22, 0.03), { color: '#7a4fd0', at: [x, 0.1, 0] }); g.put(cyl(0.148, 0.148, 0.16, 22, 0.01), { color: '#f7f2ff', at: [x, 0.08, 0] }); g.put(cyl(0.148, 0.148, 0.1, 22, 0.01), { color: '#d98b3a', mat: 'steel', at: [x, 0.3, 0] }); g.put(cyl(0.05, 0.05, 0.08, 14, 0.015), { color: '#d98b3a', mat: 'steel', at: [x, 0.38, 0] }); g.put(plane(0.13, 0.13), { decal: decal('bolt'), color: '#f7f2ff', at: [x, 0.08, -0.152], rot: [0, Math.PI, 0] }); }
    g.put(box(0.46, 0.05, 0.1, 0.015), { color: '#e8412f', at: [0, 0.4, 0] }); for (const x of [-0.17, 0.17]) g.put(cyl(0.04, 0.04, 0.05, 6, 0.01), { color: STEEL, mat: 'steel', at: [x, 0.445, 0] }); // 兩顆電池用一片銅排接起來
  }
  return out;
}
// 胸口的核心標誌：從正面也看得出裝了哪顆核心
export function chestGeos(part, P) {
  const g = new Geo();
  g.put(cyl(0.135, 0.135, 0.05, 24, 0.012), { color: P.c, rot: [Z, 0, 0] });
  if (part.base === 'diesel') { g.put(cyl(0.11, 0.11, 0.03, 24, 0.006), { color: CREAM, rot: [Z, 0, 0], at: [0, 0, 0.022] }); for (let i = -3; i <= 3; i++) g.put(box(0.01, 0.025, 0.006, 0.001), { color: i > 1 ? '#e8412f' : P.c, at: [Math.sin(i * 0.6) * 0.088, Math.cos(i * 0.6) * 0.088, 0.04], rot: [0, 0, -i * 0.6] }); g.put(box(0.014, 0.09, 0.008, 0.002), { color: '#e8412f', at: [0.024, 0.03, 0.044], rot: [0, 0, -0.7] }); } else if (part.base === 'servo') g.put(extrude(gearShape(0.105, 10, 0.024), 0.04, 0.008), { color: '#ffc226', at: [0, 0, 0.026] });
  else { g.put(cyl(0.11, 0.11, 0.03, 24, 0.006), { color: '#7a4fd0', rot: [Z, 0, 0], at: [0, 0, 0.022] }); g.put(plane(0.17, 0.17), { decal: decal('bolt'), color: '#7a4fd0', at: [0, 0, 0.0385] }); }
  return g;
}

// ---------- 頭：三台原廠機器人各有一張臉 ----------
export function headGeo(starter, P) {
  const g = new Geo();
  if (starter === 'anvil') {
    g.put(box(0.6, 0.36, 0.5, 0.1), { color: P.a, at: [0, 0.22, 0] }); g.put(box(0.72, 0.1, 0.56, 0.045), { color: P.b, at: [0, 0.4, 0] }); g.put(box(0.42, 0.12, 0.42, 0.04), { color: P.c, at: [0, 0.05, 0.03] });
    g.put(box(0.5, 0.17, 0.08, 0.06), { color: GLASS, mat: 'glass', at: [0, 0.24, 0.235] }); g.pair(cyl(0.1, 0.1, 0.07, 6, 0.015), { color: STEEL, mat: 'steel', rot: [0, 0, Z], at: [0.325, 0.22, 0] }); g.pair(cyl(0.045, 0.045, 0.09, 12, 0.01), { color: DARK, mat: 'dark', rot: [0, 0, Z], at: [0.33, 0.22, 0] });
  } else if (starter === 'twin') {
    g.put(sphere(0.3, 26), { color: P.a, at: [0, 0.24, 0], scale: [1.02, 0.9, 0.96] }); g.put(cyl(0.16, 0.2, 0.1, 18, 0.03), { color: P.c, at: [0, 0.0, 0] });
    g.put(box(0.46, 0.17, 0.14, 0.075), { color: GLASS, mat: 'glass', at: [0, 0.25, 0.215] }); g.put(box(0.07, 0.1, 0.52, 0.03), { color: P.b, at: [0, 0.48, -0.02], rot: [0.05, 0, 0] });
    g.pair(cyl(0.018, 0.018, 0.3, 8, 0.004), { color: STEEL, mat: 'steel', at: [0.25, 0.5, -0.06], rot: [0, 0, -0.35] }); g.pair(cyl(0.05, 0.05, 0.045, 6, 0.01), { color: P.a, at: [0.302, 0.64, -0.06], rot: [0, 0, -0.35] });
  } else {
    g.put(cyl(0.26, 0.22, 0.34, 6, 0.05), { color: P.a, at: [0, 0.22, 0], rot: [0, Math.PI / 6, 0] }); g.put(cyl(0.18, 0.18, 0.08, 18, 0.02), { color: P.c, at: [0, 0.02, 0] }); g.put(cyl(0.2, 0.12, 0.1, 6, 0.03), { color: P.b, at: [0, 0.43, 0], rot: [0, Math.PI / 6, 0] });
    g.put(box(0.36, 0.16, 0.1, 0.06), { color: GLASS, mat: 'glass', at: [0, 0.24, 0.2] }); g.put(tube([[0, 0.46, 0], [0, 0.62, 0], [0.1, 0.68, 0], [0.14, 0.58, 0]], 0.026, 8, 6), { color: STEEL, mat: 'chrome' });
  }
  return g;
}
export const eyeGeo = (r = 0.045) => new Geo().put(capsule(r * 0.72, r * 0.9, 12), { color: '#ffffff', mat: 'flat', scale: [1, 1, 0.35] });
export const deadEyeGeo = (r = 0.05) => { const g = new Geo(); for (const a of [0.78, -0.78]) g.put(box(r * 0.5, r * 2.1, 0.02, 0.006), { color: '#ffffff', mat: 'flat', rot: [0, 0, a] }); return g; };
export const EYES = { anvil: { x: 0.12, y: 0.24, z: 0.285 }, twin: { x: 0.105, y: 0.25, z: 0.295 }, crane: { x: 0.085, y: 0.24, z: 0.26 } };

export function upperArmGeo(P, k = 1) {
  const g = new Geo();
  g.put(sphere(0.135 * k, 18), { color: RUB, mat: 'rubber' }); g.put(cyl(0.1 * k, 0.09 * k, 0.32, 16, 0.02), { color: STEEL, mat: 'steel', at: [0, -0.2, 0] }); g.put(cyl(0.125 * k, 0.115 * k, 0.16, 16, 0.03), { color: P.b, at: [0, -0.22, 0] });
  return g;
}
export function foreArmGeo(P) {
  const g = new Geo();
  g.put(sphere(0.12, 16), { color: RUB, mat: 'rubber' }); g.put(cyl(0.12, 0.14, 0.32, 18, 0.04), { color: P.a, at: [0, -0.2, 0] }); g.put(cyl(0.1, 0.1, 0.08, 14, 0.02), { color: DARK, mat: 'dark', at: [0, -0.39, 0] });
  g.pair(box(0.05, 0.16, 0.11, 0.02), { color: P.c, at: [0.07, -0.48, 0], rot: [0, 0, -0.12] });
  return g;
}
