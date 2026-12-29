// 場景物件的模型：貨櫃、吉普車、可以翻的箱子、甲板機具、船艙家具、石頭。
import { ball, box, faceted, lathe, mixc, plate, rock, sheet, tube } from './geo.js';
import { isLow } from './materials.js';

const TAU = Math.PI * 2;
/** 貨櫃的七種顏色。 */
export const CAN_COLORS = ['#d63a28', '#f07f1c', '#f2b826', '#12a096', '#2672cc', '#55a63f', '#efe6d2'];
export const HULL = '#b23a24', HULL_D = '#6d2417', CREAM = '#efe4cb', MINT = '#7fb8a4', TEAL = '#12a096', STEEL = '#9aa7ae', IRON = '#4a5157', SAND = '#e8bd7c', ROPE = '#d9b06a', HAZARD = '#f4b61e', RUBBER = '#2b2a2c', WOODY = '#b98a55';
// 金屬度落在 0.05–0.4 的當作「上了漆的鋼板」，著色器會幫它加鏽斑和流痕
const PAINT = [0.6, 0.18, 0], RUST = [0.85, 0.22, 0], CLOTH = [0.92, 0, 0], BARE = [0.42, 0.75, 0], MATT = [0.9, 0, 0];
const lighter = (c, k) => mixc(c, '#ffffff', k), darker = (c, k) => mixc(c, '#1d1a1f', k);
/** 黃黑斜紋。 */
export const stripe = (a = HAZARD, b = '#26242a', k = 7) => (x, y, z) => (Math.sin((x + y + z) * k) > 0 ? a : b);

/** 波浪鐵皮：面朝 +z，寬 w、高 h，n 個起伏。 */
export function ribs(w, h, n, d = 0.05) {
  if (isLow()) n = Math.max(3, Math.round(n * 0.5));
  const xs = [], s = w / n, p = [], i = [];
  for (let k = 0; k < n; k++) { const x = -w / 2 + k * s; xs.push([x, 0], [x + s * 0.32, 0], [x + s * 0.46, -d], [x + s * 0.86, -d]); } xs.push([w / 2, 0]);
  for (const [x, z] of xs) p.push(x, -h / 2, z, x, h / 2, z);
  for (let k = 0; k < xs.length - 1; k++) { const a = k * 2; i.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  return faceted({ p, i });
}

const HW = 1.3, HD = 3.2, H = 2.5;
/** 貨櫃。長邊沿 z，門在南端（+z）。at 是底面中心。 */
export function container(g, x, z, rot, color, { y = 0, tilt = [0, 0], doors = true, h = H } = {}) {
  const c = CAN_COLORS[color] ?? color, f = darker(c, 0.22), side = (px, py) => mixc(darker(c, 0.16), lighter(c, 0.04), (py + h / 2) / h), top = lighter(c, 0.12);
  g.push([x, y, z], [tilt[0], rot, tilt[1]]);
  for (const s of [-1, 1]) {
    g.add(ribs(HD * 2 - 0.2, h - 0.24, 15), { at: [s * (HW - 0.03), h / 2, 0], rot: [0, s * Math.PI / 2, 0], color: side, mat: PAINT });
    for (const e of [-1, 1]) g.add(box(0.15, h, 0.15, 0.02), { at: [s * (HW - 0.055), h / 2, e * (HD - 0.055)], color: f, mat: PAINT });
    g.add(box(0.12, 0.13, HD * 2, 0.02), { at: [s * (HW - 0.045), h - 0.06, 0], color: f, mat: PAINT }); g.add(box(0.12, 0.17, HD * 2, 0.02), { at: [s * (HW - 0.045), 0.085, 0], color: darker(c, 0.4), mat: PAINT });
  }
  g.add(ribs(HD * 2 - 0.16, HW * 2 - 0.16, 13, 0.035), { at: [0, h - 0.015, 0], rot: [-Math.PI / 2, Math.PI / 2, 0], color: top, mat: PAINT });
  for (const e of [-1, 1]) { g.add(box(HW * 2, 0.14, 0.12, 0.02), { at: [0, h - 0.07, e * (HD - 0.05)], color: f, mat: PAINT }); g.add(box(HW * 2, 0.17, 0.12, 0.02), { at: [0, 0.085, e * (HD - 0.05)], color: darker(c, 0.4), mat: PAINT }); }
  g.add(ribs(HW * 2 - 0.2, h - 0.24, 6), { at: [0, h / 2, -HD + 0.04], rot: [0, Math.PI, 0], color: side, mat: PAINT });
  if (doors) {
    for (const s of [-1, 1]) {
      g.add(box(HW - 0.1, h - 0.3, 0.06, 0.015), { at: [s * (HW / 2 - 0.045), h / 2, HD - 0.06], color: side, mat: PAINT });
      for (const q of [0.26, 0.86]) { g.add(tube([[s * q, 0.2, HD + 0.01], [s * q, h - 0.18, HD + 0.01]], 0.026, 6), { color: lighter(c, 0.35), mat: BARE }); g.add(box(0.2, 0.05, 0.05, 0.01), { at: [s * (q - 0.07), 1.05, HD + 0.035], color: lighter(c, 0.4), mat: BARE }); }
      for (const q of [0.4, 1.25, 2.1]) g.add(box(0.12, 0.09, 0.06, 0.015), { at: [s * (HW - 0.14), q * (h / 2.5), HD - 0.02], color: f, mat: PAINT });
    }
  }
  g.pop();
}

/** 南端敞開、沒有頂的貨櫃：走得進去。 */
export function openContainer(g, x, z, rot, color, w) {
  const c = CAN_COLORS[color], f = darker(c, 0.22), h = H * 0.86, side = (px, py) => mixc(darker(c, 0.18), lighter(c, 0.03), (py + h / 2) / h), inner = (px, py) => mixc(darker(c, 0.5), darker(c, 0.22), (py + h / 2) / h);
  g.push([x, 0, z], [0, rot, 0]);
  for (const s of [-1, 1]) {
    g.add(ribs(HD * 2, h, 14), { at: [s * (w + 0.1), h / 2, 0], rot: [0, s * Math.PI / 2, 0], color: side, mat: PAINT }); g.add(ribs(HD * 2, h, 14), { at: [s * (w - 0.1), h / 2, 0], rot: [0, -s * Math.PI / 2, 0], color: inner, mat: PAINT });
    g.add(box(0.26, 0.12, HD * 2 + 0.06, 0.025), { at: [s * w, h, 0], color: lighter(f, 0.12), mat: PAINT });
    for (const e of [-1, 1]) g.add(box(0.27, h + 0.06, 0.18, 0.025), { at: [s * w, h / 2, e * (HD - 0.04)], color: f, mat: PAINT });
    // 敞開的門扇貼在兩側
    g.push([s * (w + 0.1), h / 2, HD], [0, s * 0.5, 0]); g.add(box(0.07, h - 0.12, 1.22, 0.02), { at: [s * 0.05, 0, 0.6], color: c, mat: PAINT }); for (const q of [0.3, 0.95]) g.add(tube([[s * 0.11, -h / 2 + 0.1, q], [s * 0.11, h / 2 - 0.1, q]], 0.025, 6), { color: lighter(c, 0.35), mat: BARE }); g.pop();
  }
  g.add(ribs(w * 2, h, 6), { at: [0, h / 2, -HD + 0.18], color: inner, mat: PAINT }); g.add(ribs(w * 2, h, 6), { at: [0, h / 2, -HD - 0.02], rot: [0, Math.PI, 0], color: side, mat: PAINT }); g.add(box(w * 2 + 0.2, 0.12, 0.26, 0.025), { at: [0, h, -HD + 0.08], color: lighter(f, 0.12), mat: PAINT });
  g.add(box(w * 2, 0.05, HD * 2, 0.01), { at: [0, 0.0, 0], color: (px, py, pz) => mixc('#8f6a45', '#6b4a30', 0.5 + 0.5 * Math.sin(pz * 14)), mat: MATT });
  // 撕破捲起來的鐵皮頂，交代它為什麼沒有頂
  for (const [px, pz, a, l] of [[-w + 0.1, -1.6, 0.5, 1.7], [w - 0.1, 0.5, -0.6, 1.3]]) g.add(sheet((u, v) => [Math.sign(a) * (v * 0.34 - Math.sin(v * 2.4) * 0.05), h + 0.04 + Math.sin(v * 2.6) * 0.3, (u - 0.5) * l * (1 - v * 0.4)], 5, 5, { thick: 0.02 }), { at: [px, 0, pz], color: (q, py) => mixc(c, '#8c4a2a', (py - h) * 1.6), mat: RUST });
  g.pop();
}

export const rockColor = (base) => (x, y, z, nx, ny) => mixc(mixc(base, '#7b431c', 0.55), mixc(base, '#efbe74', 0.4), 0.45 + 0.55 * ny);
export function boulder(g, rnd, x, z, s, { base = '#b8713c', y = 0, flat = 0.8 } = {}) {
  g.add(rock(rnd, s, s * flat, s * rnd.range(0.85, 1.15), { cuts: 9 }), { at: [x, y + s * flat * 0.4, z], rot: [0, rnd() * TAU, 0], color: rockColor(base), mat: MATT });
}

/** 斜倚著的大片船殼。 */
export function hullPlate(g, x, z, rot, rnd) {
  g.push([x, 0, z], [0, rot, 0]); g.push([0, 1.15, 0], [-0.42, 0, 0]);
  g.add(plate([[-2.1, -1.3], [1.7, -1.35], [2.2, -0.3], [1.9, 0.7], [1.1, 1.25], [0.2, 1.05], [-0.7, 1.5], [-1.9, 1.1], [-2.25, 0]], 0.1, 0.02), { color: (px, py) => (Math.abs(py + 0.35) < 0.11 ? CREAM : mixc(HULL, HULL_D, 0.25 + 0.3 * Math.sin(px * 3 + py * 2))), mat: RUST });
  for (const px of [-1.4, -0.4, 0.6, 1.5]) g.add(box(0.07, 2.2, 0.16, 0.01), { at: [px, -0.1, -0.12], color: HULL_D, mat: RUST });
  for (let k = 0; k < 14; k++) g.add(ball(0.035, 0.035, 0.02, 6, 4), { at: [-2 + k * 0.29, -1.12, 0.07], color: HULL_D, mat: RUST });
  g.pop(); g.pop();
}

const DRUMS = ['#2672cc', '#d63a28', '#12a096', '#f2b826'];
export function drum(g, x, z, c, { y = 0, rot = [0, 0, 0], s = 1 } = {}) {
  g.push([x, y, z], rot, s);
  g.add(lathe([[0, 0], [0.29, 0], [0.31, 0.03], [0.295, 0.06], [0.295, 0.28], [0.315, 0.3], [0.295, 0.32], [0.295, 0.58], [0.315, 0.6], [0.295, 0.62], [0.295, 0.86], [0.31, 0.89], [0.29, 0.91], [0.275, 0.88], [0, 0.88]], 16, { crease: 0.5 }), { color: (px, py) => (py > 0.36 && py < 0.54 ? CREAM : c), mat: PAINT });
  g.add(ball(0.045, 0.02, 0.045, 8, 4), { at: [0.14, 0.89, 0.06], color: '#e8dcc0', mat: BARE }); g.pop();
}
export function drums(g, rnd, x, z, rot, n, color) {
  const at = [[-0.3, -0.12], [0.32, -0.2], [0.05, 0.36]];
  for (let k = 0; k < n; k++) { const [a, b] = at[k], c = Math.cos(rot), s = Math.sin(rot); drum(g, x + a * c + b * s, z - a * s + b * c, DRUMS[(color + k) % 4], { rot: [0, rnd() * TAU, 0] }); }
  if (n < 3 || rnd() < 0.4) drum(g, x + Math.sin(rot + 2) * 0.75, z + Math.cos(rot + 2) * 0.75, DRUMS[(color + 2) % 4], { y: 0.3, rot: [Math.PI / 2 - 0.05, rot, 0], s: 0.96 });
}

// ───────────── 可以翻的箱子 ─────────────
/** 工具箱：箱體與箱蓋分開，翻開時蓋子往後掀。寬 1.3、深 0.86、高約 0.9。 */
export function lootCase(g, lid, color) {
  const body = '#3f4a52', edge = '#20262b', c = color, W = 1.3, D = 0.86, h = 0.56, glow = [0.45, 0.1, 0.35];
  g.add(box(W, h, D, 0.05), { at: [0, h / 2 + 0.06, 0], color: (x, y) => mixc(darker(body, 0.3), body, y / h + 0.5), mat: PAINT });
  g.add(box(W - 0.1, 0.05, D - 0.1, 0.01), { at: [0, h + 0.045, 0], color: '#15181b', mat: MATT });
  for (const s of [-1, 1]) for (const q of [-1, 1]) { g.add(box(0.17, h + 0.06, 0.17, 0.035), { at: [s * (W / 2 - 0.06), h / 2 + 0.04, q * (D / 2 - 0.06)], color: edge, mat: PAINT }); }
  g.add(box(W * 0.62, h * 0.52, 0.05, 0.02), { at: [0, h / 2 + 0.05, D / 2 + 0.005], color: c, mat: glow }); g.add(box(W * 0.62, h * 0.52, 0.05, 0.02), { at: [0, h / 2 + 0.05, -D / 2 - 0.005], color: c, mat: glow });
  for (const s of [-1, 1]) { g.add(box(0.05, h * 0.4, D * 0.5, 0.02), { at: [s * (W / 2 + 0.005), h / 2 + 0.05, 0], color: c, mat: glow }); g.add(tube([[s * (W / 2 + 0.03), h * 0.75, -0.17], [s * (W / 2 + 0.12), h * 0.68, -0.13], [s * (W / 2 + 0.12), h * 0.68, 0.13], [s * (W / 2 + 0.03), h * 0.75, 0.17]], 0.024, 6), { color: '#c9d2d6', mat: BARE }); }
  // 蓋子：軸在後緣
  const t = 0.24; lid.push([0, 0, D / 2]);
  lid.add(box(W + 0.03, t, D + 0.03, 0.055), { at: [0, t / 2, 0], color: body, mat: PAINT }); lid.add(box(W * 0.74, 0.05, D * 0.66, 0.03), { at: [0, t + 0.005, 0], color: c, mat: glow });
  for (const s of [-1, 1]) { lid.add(box(0.13, t + 0.05, D + 0.07, 0.03), { at: [s * (W / 2 - 0.13), t / 2, 0], color: edge, mat: PAINT }); lid.add(box(0.13, 0.2, 0.06, 0.02), { at: [s * 0.36, 0.0, D / 2 + 0.03], color: '#dfe6e8', mat: BARE }); }
  lid.pop();
}
/** 船長的保險箱：門朝南，轉輪另外一塊，翻的時候會轉。 */
export function safeBox(g, door, wheel, color) {
  const W = 1.5, D = 1.05, h = 1.5, body = '#2f5f58', dk = '#17332f', brass = '#e0b04a';
  g.add(box(W, h, 0.12, 0.03), { at: [0, h / 2 + 0.06, -D / 2 + 0.06], color: body, mat: PAINT }); for (const s of [-1, 1]) g.add(box(0.14, h, D, 0.03), { at: [s * (W / 2 - 0.07), h / 2 + 0.06, 0], color: body, mat: PAINT });
  g.add(box(W, 0.14, D, 0.04), { at: [0, h + 0.03, 0], color: lighter(body, 0.12), mat: PAINT }); g.add(box(W, 0.12, D, 0.03), { at: [0, 0.1, 0], color: dk, mat: PAINT }); g.add(box(W - 0.24, h - 0.1, 0.04, 0.01), { at: [0, h / 2 + 0.06, -D / 2 + 0.16], color: '#0f1716', mat: MATT });
  for (const y of [0.55, 0.98]) g.add(box(W - 0.26, 0.05, D - 0.28, 0.01), { at: [0, y, 0.02], color: brass, mat: BARE });
  for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(box(0.2, 0.12, 0.2, 0.03), { at: [s * (W / 2 - 0.1), 0.02, q * (D / 2 - 0.1)], color: dk, mat: PAINT });
  g.add(box(W * 0.5, 0.06, 0.2, 0.02), { at: [0, h + 0.12, 0], color: brass, mat: BARE });
  door.add(box(W - 0.2, h - 0.2, 0.17, 0.035), { at: [(W - 0.2) / 2, 0, 0], color: lighter(body, 0.08), mat: PAINT }); door.add(box(W - 0.42, h - 0.42, 0.05, 0.02), { at: [(W - 0.2) / 2, 0, 0.09], color, mat: [0.45, 0.1, 0.35] }); for (const y of [-0.42, 0.42]) door.add(lathe([[0.05, -0.1], [0.06, 0], [0.05, 0.1]], 10), { at: [0, y, 0.09], color: brass, mat: BARE });
  door.add(lathe([[0, 0], [0.2, 0], [0.22, 0.04], [0.16, 0.08], [0, 0.08]], 18), { at: [(W - 0.2) / 2, 0.02, 0.11], rot: [Math.PI / 2, 0, 0], color: brass, mat: BARE });
  wheel.add(tube(Array.from({ length: 21 }, (_, i) => [Math.sin(i / 20 * TAU) * 0.27, Math.cos(i / 20 * TAU) * 0.27, 0]), 0.028, 7, { cap: false }), { color: '#f0e6cc', mat: BARE }); for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; wheel.add(tube([[0, 0, 0], [Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0]], 0.02, 6), { color: '#f0e6cc', mat: BARE }); wheel.add(ball(0.045, 0.045, 0.045, 8, 6), { at: [Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0], color: '#d63a28', mat: [0.4, 0, 0] }); }
}

// ───────────── 可以砸爛的雜物 ─────────────
export const JUNK_COLORS = [['#c99a62', '#9a6c3e'], ['#2f9fd0', '#1b6f9c'], ['#e0762a', '#8a3f1c']];
export function junkBox(g, k, rnd) {
  if (k === 0) { // 紙箱
    g.add(box(0.72, 0.52, 0.6, 0.015), { at: [0, 0.26, 0], color: (x, y) => mixc('#a87843', '#d3a56b', y * 1.2 + 0.6), mat: MATT }); g.add(box(0.735, 0.53, 0.09, 0.01), { at: [0, 0.262, 0], color: '#e9d7a9', mat: [0.6, 0, 0] });
    for (const s of [-1, 1]) g.add(box(0.7, 0.015, 0.28, 0.004), { at: [0, 0.55, s * 0.33], rot: [s * 0.7, 0, 0], color: '#d3a56b', mat: MATT });
    if (rnd() < 0.6) g.add(box(0.46, 0.34, 0.42, 0.012), { at: [0.05, 0.7, 0.02], rot: [0, 0.4, 0], color: '#bd8c54', mat: MATT });
  } else if (k === 1) { // 塑膠籃
    const c = ['#2f9fd0', '#e8483a', '#f2b826'][Math.floor(rnd() * 3)];
    for (let j = 0; j < 2; j++) { g.push([0, 0.02 + j * 0.34, 0], [0, j * 0.24, 0]); g.add(box(0.66, 0.05, 0.5, 0.01), { at: [0, 0.03, 0], color: darker(c, 0.25), mat: [0.55, 0, 0] }); for (const s of [-1, 1]) for (const y of [0.1, 0.2, 0.3]) { g.add(box(0.68, 0.055, 0.03, 0.01), { at: [0, y, s * 0.25], color: c, mat: [0.5, 0, 0] }); g.add(box(0.03, 0.055, 0.5, 0.01), { at: [s * 0.33, y, 0], color: c, mat: [0.5, 0, 0] }); } for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(box(0.06, 0.33, 0.06, 0.01), { at: [s * 0.32, 0.17, q * 0.24], color: c, mat: [0.5, 0, 0] }); g.pop(); }
  } else drum(g, 0, 0, '#e0762a', { s: 0.86 });
}

// ───────────── 吉普車 ─────────────
const JEEP = '#0fa3a0', JEEP_D = '#0a6b70';
/** 車頭朝 +z。車輪另外做，開走時才會轉。 */
export function jeepBody(g) {
  const c = JEEP, d = JEEP_D, paint = [0.42, 0.12, 0];
  g.add(box(1.5, 0.2, 3.5, 0.05), { at: [0, 0.52, 0], color: '#2c3136', mat: PAINT }); // 底盤
  g.add(box(1.52, 0.46, 1.22, 0.09), { at: [0, 0.92, 1.12], color: (x, y) => mixc(d, c, y * 1.6 + 0.6), mat: paint }); g.add(box(1.34, 0.08, 1.12, 0.04), { at: [0, 1.17, 1.1], color: lighter(c, 0.1), mat: paint }); // 引擎蓋
  g.add(box(0.42, 0.05, 1.1, 0.02), { at: [0, 1.215, 1.1], color: CREAM, mat: paint });
  g.add(box(1.5, 0.5, 2.0, 0.07), { at: [0, 0.86, -0.62], color: (x, y) => mixc(d, c, y * 1.6 + 0.6), mat: paint }); g.add(box(1.3, 0.1, 1.86, 0.03), { at: [0, 1.09, -0.62], color: '#23282c', mat: MATT }); // 車斗
  for (const s of [-1, 1]) {
    g.add(box(0.1, 0.34, 1.1, 0.03), { at: [s * 0.72, 1.24, -1.1], color: c, mat: paint }); g.add(box(0.06, 0.1, 0.7, 0.02), { at: [s * 0.79, 0.98, -0.25], color: CREAM, mat: paint });
    for (const z of [1.12, -1.18]) { g.add(lathe([[0.47, -0.16], [0.5, -0.17], [0.54, -0.12], [0.54, 0.12], [0.5, 0.17], [0.47, 0.16], [0.47, -0.16]], 14, { from: -1.5, to: 1.5, crease: 0.6 }), { at: [s * 0.87, 0.56, z], rot: [-Math.PI / 2, 0, Math.PI / 2], color: d, mat: paint }); }
    g.add(box(0.2, 0.3, 0.05, 0.03), { at: [s * 0.56, 0.95, 1.735], color: CREAM, mat: paint }); // 車頭只有鐵皮
    g.add(tube([[s * 0.66, 1.12, 0.46], [s * 0.64, 1.86, 0.16], [s * 0.64, 1.92, -0.3], [s * 0.66, 1.9, -1.3], [s * 0.68, 1.1, -1.55]], 0.045, 8), { color: '#e7ecea', mat: [0.35, 0.5, 0] }); // 防滾籠
    g.add(box(0.36, 0.14, 0.42, 0.05), { at: [s * 0.34, 1.2, -0.12], color: '#c8763a', mat: CLOTH }); g.add(box(0.36, 0.5, 0.12, 0.05), { at: [s * 0.34, 1.46, -0.36], rot: [-0.16, 0, 0], color: '#c8763a', mat: CLOTH });
    g.add(box(0.2, 0.62, 0.05, 0.02), { at: [s * 0.62, 0.9, -1.64], color: d, mat: paint });
  }
  for (const z of [0.16, -0.62, -1.3]) g.add(tube([[-0.64, 1.9, z], [0.64, 1.9, z]], 0.04, 7), { color: '#e7ecea', mat: [0.35, 0.5, 0] });
  g.add(box(1.24, 0.5, 0.05, 0.02), { at: [0, 1.47, 0.42], rot: [-0.34, 0, 0], color: '#bfe6ee', mat: [0.08, 0.3, 0.06] }); for (const y of [1.22, 1.73]) g.add(box(1.34, 0.06, 0.08, 0.02), { at: [0, y, 0.5 - (y - 1.22) * 0.34], color: d, mat: paint }); // 擋風玻璃
  for (let k = 0; k < 8; k++) g.add(box(0.06, 0.26, 0.05, 0.015), { at: [-0.35 + k * 0.1, 0.94, 1.745], color: '#1c2226', mat: MATT }); g.add(lathe([[0, -0.2], [0.09, -0.2], [0.09, 0.2], [0, 0.2]], 10), { at: [0, 0.74, 1.86], rot: [0, 0, Math.PI / 2], color: ROPE, mat: MATT });
  g.add(box(1.7, 0.16, 0.14, 0.04), { at: [0, 0.6, 1.84], color: '#d9e0e0', mat: BARE }); g.add(box(1.6, 0.14, 0.12, 0.04), { at: [0, 0.6, -1.76], color: '#d9e0e0', mat: BARE });
  g.add(tube([[-0.34, 0.6, 1.86], [-0.34, 0.92, 1.92], [0.34, 0.92, 1.92], [0.34, 0.6, 1.86]], 0.035, 7), { color: '#e7ecea', mat: BARE });
  g.add(lathe([[0.16, -0.1], [0.4, -0.1], [0.43, -0.05], [0.43, 0.05], [0.4, 0.1], [0.16, 0.1]], 18, { crease: 0.5 }), { at: [0.24, 1.08, -1.82], rot: [Math.PI / 2, 0, 0], color: RUBBER, mat: [0.95, 0, 0] }); g.add(lathe([[0, 0], [0.18, 0], [0.18, 0.1], [0, 0.12]], 12), { at: [0.24, 1.08, -1.84], rot: [-Math.PI / 2, 0, 0], color: CREAM, mat: BARE });
  g.add(tube([[-0.3, 1.32, 0.2], [-0.34, 1.42, 0.12]], 0.02, 6), { color: '#23282c', mat: MATT }); g.add(tube(Array.from({ length: 13 }, (_, i) => [-0.34 + Math.sin(i / 12 * TAU) * 0.15, 1.42 + Math.cos(i / 12 * TAU) * 0.12, 0.08 + Math.cos(i / 12 * TAU) * 0.08]), 0.018, 6, { cap: false }), { color: '#23282c', mat: MATT });
  g.add(tube([[0.7, 1.4, 0.2], [0.78, 2.7, 0.0]], [0.012, 0.005], 4), { color: '#23282c', mat: MATT }); g.add(plate([[0, 0], [0.42, -0.1], [0, -0.24]], 0.01, 0), { at: [0.78, 2.68, 0], rot: [0, 0.5, 0], color: '#f07f1c', mat: CLOTH }); // 天線上的小旗，遠遠就看得到車在哪
}
export function jeepWheel(g) {
  g.add(lathe([[0.2, -0.13], [0.38, -0.14], [0.44, -0.08], [0.45, 0], [0.44, 0.08], [0.38, 0.14], [0.2, 0.13]], 20, { crease: 0.6, wobble: (u, y) => 1 + (Math.sin(u * TAU * 14) > 0 ? 0.018 : 0) }), { rot: [0, 0, Math.PI / 2], color: RUBBER, mat: [0.95, 0, 0] });
  g.add(lathe([[0, -0.1], [0.21, -0.12], [0.22, 0], [0.21, 0.12], [0, 0.1]], 14), { rot: [0, 0, Math.PI / 2], color: CREAM, mat: [0.5, 0.2, 0] }); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; for (const s of [-1, 1]) g.add(ball(0.03, 0.03, 0.03, 6, 4), { at: [s * 0.12, Math.sin(a) * 0.11, Math.cos(a) * 0.11], color: '#8a9196', mat: BARE }); }
}
export const JEEP_WHEELS = [[-0.86, 0.45, 1.12], [0.86, 0.45, 1.12], [-0.86, 0.45, -1.18], [0.86, 0.45, -1.18]];
/** 車斗裡的戰利品，帶走越多堆越高。 */
export function cargo(g, n, rnd) {
  for (let k = 0; k < n; k++) { const lv = Math.floor(k / 4), a = k % 4; g.push([(a % 2 ? 0.32 : -0.32) + rnd.range(-0.06, 0.06), 1.16 + lv * 0.36, (a > 1 ? -1.3 : -0.82) + rnd.range(-0.06, 0.06)], [0, rnd.range(-0.4, 0.4), 0]); const c = ['#c99a62', '#2f9fd0', '#e8483a', '#f2b826', '#55a63f'][Math.floor(rnd() * 5)]; if (rnd() < 0.7) g.add(box(0.5, 0.34, 0.42, 0.03), { at: [0, 0.17, 0], color: c, mat: MATT }); else g.add(ball(0.27, 0.2, 0.24, 10, 7), { at: [0, 0.19, 0], color: '#a8814c', mat: CLOTH }); g.pop(); }
  if (n > 2) g.add(tube([[-0.68, 1.2, -1.1], [-0.3, 1.55 + n * 0.05, -1.08], [0.3, 1.55 + n * 0.05, -1.08], [0.68, 1.2, -1.1]], 0.022, 5), { color: ROPE, mat: MATT });
}

// ───────────── 甲板 ─────────────
export function boom(g, x, z, rot, w) { // 倒下來的吊臂
  g.push([x, 0, z], [0, rot, 0]);
  for (const s of [-1, 1]) g.add(tube([[-w * 1.35, 0.32, s * 0.3], [w * 1.2, 0.42, s * 0.3]], 0.075, 7), { color: HAZARD, mat: PAINT }); g.add(tube([[-w * 1.35, 0.86, 0], [w * 1.2, 0.98, 0]], 0.075, 7), { color: HAZARD, mat: PAINT });
  for (let k = 0; k < 7; k++) { const q = -w * 1.3 + k * w * 0.42, e = q + w * 0.21; for (const s of [-1, 1]) { g.add(tube([[q, 0.34, s * 0.3], [e, 0.9, 0]], 0.035, 5), { color: k % 2 ? HAZARD : '#2b2a2c', mat: PAINT }); g.add(tube([[e, 0.9, 0], [q + w * 0.42, 0.36, s * 0.3]], 0.035, 5), { color: HAZARD, mat: PAINT }); } }
  g.add(lathe([[0.1, -0.14], [0.3, -0.14], [0.3, -0.09], [0.22, -0.06], [0.22, 0.06], [0.3, 0.09], [0.3, 0.14], [0.1, 0.14]], 16), { at: [w * 1.25, 0.62, 0], rot: [Math.PI / 2, 0, 0], color: '#d63a28', mat: PAINT }); g.add(tube([[w * 1.25, 0.34, 0.1], [w * 1.7, 0.06, 0.5], [w * 1.5, 0.05, 1.3], [w * 0.9, 0.05, 1.6]], 0.04, 5), { color: '#3a3d40', mat: BARE });
  g.pop();
}
export function winch(g, x, z, rot) {
  g.push([x, 0, z], [0, rot, 0]); g.add(box(1.5, 0.16, 1.0, 0.03), { at: [0, 0.08, 0], color: '#3b7d74', mat: PAINT }); for (const s of [-1, 1]) g.add(plate([[-0.4, 0], [0.4, 0], [0.26, 0.86], [-0.26, 0.86]], 0.1, 0.02), { at: [s * 0.56, 0.12, 0], rot: [0, Math.PI / 2, 0], color: '#4fa195', mat: PAINT });
  g.add(lathe([[0.4, -0.5], [0.4, -0.44], [0.24, -0.42], [0.24, 0.42], [0.4, 0.44], [0.4, 0.5]], 16), { at: [0, 0.6, 0], rot: [0, 0, Math.PI / 2], color: (px, y) => (Math.abs(y) < 0.41 ? mixc(ROPE, '#8a6a3a', 0.5 + 0.5 * Math.sin(y * 70)) : '#d63a28'), mat: MATT }); g.add(box(0.4, 0.44, 0.5, 0.05), { at: [0.86, 0.5, 0], color: HAZARD, mat: PAINT });
  g.add(tube([[0.1, 0.84, 0.1], [0.3, 0.4, 0.7], [0.9, 0.04, 1.3], [1.7, 0.03, 1.2], [2.0, 0.03, 0.5]], 0.045, 6), { color: ROPE, mat: MATT }); g.pop();
}
/** 橘色救生艇，掛在船舷外面。 */
export function lifeboat(g, x, y, z, rot) {
  g.push([x, y, z], [0, rot, 0]); const hull = (px, py) => (Math.abs(py + 0.02) < 0.06 ? CREAM : py > 0.05 ? '#ff8a1f' : '#ef6a12');
  g.add(ball(1.0, 0.78, 2.7, 18, 12, (d) => 1 - 0.12 * Math.abs(d[2]) ** 3), { color: hull, mat: [0.45, 0.05, 0] }); g.add(box(1.1, 0.5, 1.5, 0.16), { at: [0, 0.82, 0.5], color: '#ff9a35', mat: [0.45, 0.05, 0] });
  for (const s of [-1, 1]) { for (const q of [0.1, 0.55, 1.0]) g.add(box(0.04, 0.2, 0.28, 0.03), { at: [s * 0.55, 0.86, q], color: '#25404a', mat: [0.15, 0.2, 0] }); g.add(tube([[s * 0.98, 0.0, -1.7], [s * 1.0, -0.12, -0.6], [s * 1.0, -0.12, 0.6], [s * 0.96, 0.0, 1.8]], 0.03, 5), { color: CREAM, mat: MATT }); }
  g.pop();
}
export function davit(g, x, z, side) { for (const q of [-1.7, 1.7]) { g.add(tube([[x, 0, z + q], [x, 2.0, z + q], [x + side * 0.4, 2.7, z + q], [x + side * 1.6, 2.9, z + q]], [0.12, 0.11, 0.09, 0.07], 7), { color: CREAM, mat: PAINT }); g.add(tube([[x + side * 1.55, 2.86, z + q], [x + side * 1.55, 1.5, z + q]], 0.025, 4), { color: '#3a3d40', mat: MATT }); } }

// ───────────── 船艙 ─────────────
export function trolley(g, x, z, rot, color) {
  const c = CAN_COLORS[color % 6]; g.push([x, 0, z], [0, rot, 0]); g.add(box(1.5, 0.1, 1.0, 0.03), { at: [0, 0.3, 0], color: c, mat: PAINT }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(lathe([[0, -0.05], [0.13, -0.05], [0.13, 0.05], [0, 0.05]], 10), { at: [s * 0.55, 0.13, q * 0.36], rot: [0, 0, Math.PI / 2], color: RUBBER, mat: MATT });
  g.add(tube([[-0.72, 0.32, -0.42], [-0.86, 1.12, -0.42], [-0.86, 1.12, 0.42], [-0.72, 0.32, 0.42]], 0.035, 7), { color: '#e7ecea', mat: BARE }); g.add(box(0.72, 0.5, 0.6, 0.02), { at: [0.2, 0.6, 0.08], rot: [0, 0.2, 0], color: '#c99a62', mat: MATT }); g.add(box(0.44, 0.34, 0.4, 0.02), { at: [0.1, 1.02, 0.02], rot: [0, -0.3, 0], color: '#a87843', mat: MATT }); g.pop();
}
const BLANKET = ['#d63a28', '#2672cc', '#f2b826', '#12a096'];
export function bunk(g, x, z, rot, k) { // 上下鋪
  g.push([x, 0, z], [0, rot, 0]); for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(box(0.08, 1.75, 0.08, 0.015), { at: [s * 1.16, 0.87, q * 0.5], color: '#dfe6e2', mat: PAINT });
  for (const [y, j] of [[0.42, 0], [1.32, 1]]) { g.add(box(2.36, 0.08, 1.04, 0.02), { at: [0, y, 0], color: '#c9d2cd', mat: PAINT }); g.add(box(2.22, 0.16, 0.94, 0.05), { at: [0, y + 0.12, 0], color: '#efe9dc', mat: CLOTH }); g.add(box(1.5, 0.08, 1.0, 0.035), { at: [0.34, y + 0.21, 0.02], rot: [0, 0.03, 0.01], color: BLANKET[(k + j) % 4], mat: CLOTH }); g.add(box(0.42, 0.13, 0.66, 0.05), { at: [-0.82, y + 0.24, 0], color: '#ffffff', mat: CLOTH }); }
  for (const y of [0.7, 0.95, 1.2]) g.add(tube([[1.2, y, 0.24], [1.2, y, 0.5]], 0.02, 5), { color: '#dfe6e2', mat: BARE }); g.pop();
}
export function roundTable(g, x, z, rot, rnd) {
  g.push([x, 0, z], [0, rot, 0]); g.add(lathe([[0, 0.7], [0.72, 0.7], [0.74, 0.73], [0.72, 0.77], [0, 0.77]], 20), { color: '#e2b478', mat: MATT }); g.add(lathe([[0.3, 0], [0.26, 0.04], [0.06, 0.08], [0.06, 0.7]], 12), { color: '#7d8b92', mat: PAINT });
  for (const [a, b, c] of [[0.2, 0.2, '#e8483a'], [-0.3, 0.05, '#2f9fd0'], [0.05, -0.3, '#efe6d2']]) g.add(lathe([[0, 0], [0.05, 0], [0.055, 0.11], [0.045, 0.11], [0.04, 0.02]], 10), { at: [a, 0.77, b], color: c, mat: [0.4, 0, 0] }); for (let k = 0; k < 6; k++) g.add(box(0.12, 0.006, 0.17, 0.001), { at: [rnd.range(-0.4, 0.4), 0.776 + k * 0.001, rnd.range(-0.4, 0.4)], rot: [0, rnd() * 6, 0], color: '#fbf6ea', mat: MATT });
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; g.add(lathe([[0, 0.42], [0.2, 0.42], [0.21, 0.46], [0, 0.48]], 12), { at: [Math.sin(a) * 1.02, 0, Math.cos(a) * 1.02], color: BLANKET[k], mat: CLOTH }); g.add(lathe([[0.16, 0], [0.03, 0.03], [0.03, 0.42]], 10), { at: [Math.sin(a) * 1.02, 0, Math.cos(a) * 1.02], color: '#7d8b92', mat: PAINT }); } g.pop();
}
export function shelf(g, x, z, rot, w, rnd) {
  g.push([x, 0, z], [0, rot, 0]); const c = '#3f7fc0'; for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(box(0.08, 1.9, 0.08, 0.012), { at: [s * (w - 0.05), 0.95, q * 0.36], color: c, mat: PAINT });
  for (const y of [0.3, 0.95, 1.6]) { g.add(box(w * 2, 0.05, 0.8, 0.012), { at: [0, y, 0], color: '#e08b2c', mat: PAINT }); for (let q = -w + 0.36; q < w - 0.2;) { const s = rnd.range(0.3, 0.56), hh = rnd.range(0.24, 0.5); if (rnd() < 0.8) { const col = rnd.pick(['#c99a62', '#a87843', '#2f9fd0', '#e8483a', '#f2b826', '#efe6d2', '#55a63f']); if (rnd() < 0.75) g.add(box(s, hh, rnd.range(0.4, 0.6), 0.015), { at: [q, y + 0.03 + hh / 2, rnd.range(-0.05, 0.05)], rot: [0, rnd.range(-0.15, 0.15), 0], color: col, mat: MATT }); else g.add(lathe([[0, 0], [0.13, 0], [0.14, 0.05], [0.13, 0.3], [0, 0.32]], 12), { at: [q, y + 0.03, 0], color: col, mat: PAINT }); } q += s + 0.1; } } g.pop();
}
export function messTable(g, x, z, rot, rnd) {
  g.push([x, 0, z], [0, rot, 0]); g.add(box(2.5, 0.08, 0.86, 0.03), { at: [0, 0.76, 0], color: '#efe6d2', mat: [0.45, 0, 0] }); g.add(box(2.52, 0.05, 0.88, 0.02), { at: [0, 0.71, 0], color: '#d63a28', mat: PAINT }); for (const s of [-1, 1]) { g.add(box(0.1, 0.7, 0.6, 0.02), { at: [s * 0.95, 0.35, 0], color: '#7d8b92', mat: PAINT }); g.add(box(2.4, 0.07, 0.34, 0.03), { at: [0, 0.44, s * 0.78], color: '#d63a28', mat: [0.5, 0, 0] }); for (const q of [-0.9, 0.9]) g.add(box(0.07, 0.42, 0.26, 0.01), { at: [q, 0.21, s * 0.78], color: '#7d8b92', mat: PAINT }); }
  for (let k = 0; k < 5; k++) { const px = rnd.range(-1.1, 1.1), pz = rnd.range(-0.28, 0.28); if (k % 2) g.add(lathe([[0, 0], [0.12, 0.005], [0.17, 0.035], [0.165, 0.035], [0, 0.012]], 14), { at: [px, 0.8, pz], color: '#ffffff', mat: [0.3, 0, 0] }); else g.add(lathe([[0, 0], [0.05, 0], [0.05, 0.16], [0.02, 0.2], [0.02, 0.24], [0, 0.24]], 10), { at: [px, 0.8, pz], color: ['#e8483a', '#f2b826', '#55a63f'][k % 3], mat: [0.4, 0, 0] }); } g.pop();
}
export function tankBig(g, x, z, rot) {
  g.push([x, 0, z], [0, rot, 0]); g.add(lathe([[0, 0], [1.3, 0], [1.34, 0.08], [1.28, 0.14], [1.28, 1.5], [1.34, 1.55], [1.28, 1.62], [1.0, 1.9], [0.4, 2.02], [0, 2.02]], 26, { crease: 0.6 }), { color: (px, y) => (y > 0.7 && y < 1.02 ? CREAM : '#3f9d62'), mat: PAINT }); g.add(lathe([[0.26, 0], [0.26, 0.1], [0.3, 0.12], [0.3, 0.18], [0, 0.2]], 12), { at: [0, 1.98, 0], color: '#d63a28', mat: PAINT });
  g.add(tube([[1.25, 0.5, 0.2], [1.7, 0.5, 0.3], [1.75, 0.2, 0.32], [1.75, 0.02, 0.32]], 0.09, 8), { color: '#d63a28', mat: PAINT }); g.add(tube(Array.from({ length: 13 }, (_, i) => [1.62, 0.62 + Math.sin(i / 12 * TAU) * 0.18, 0.3 + Math.cos(i / 12 * TAU) * 0.18]), 0.025, 6, { cap: false }), { color: HAZARD, mat: PAINT }); g.pop();
}
export function mainEngine(g, x, z) { // 輪機艙正中央的主機
  g.push([x, 0, z]); const c = '#2f8f6e', d = '#1c5a47';
  g.add(box(5.4, 0.5, 7.8, 0.08), { at: [0, 0.25, 0], color: '#3a4146', mat: PAINT }); g.add(box(4.3, 1.1, 7.1, 0.16), { at: [0, 1.0, 0], color: (px, y) => mixc(d, c, y + 0.6), mat: PAINT }); g.add(box(3.2, 0.5, 6.7, 0.12), { at: [0, 1.76, 0], color: lighter(c, 0.08), mat: PAINT });
  for (let k = 0; k < 6; k++) { const q = -2.75 + k * 1.1; g.add(lathe([[0.5, 0], [0.52, 0.06], [0.44, 0.1], [0.44, 0.42], [0.5, 0.46], [0.36, 0.56], [0, 0.58]], 16, { crease: 0.5 }), { at: [0, 1.98, q], color: (px, y) => (y > 0.43 ? '#f2b826' : '#d9e0e0'), mat: PAINT }); for (const s of [-1, 1]) { g.add(tube([[s * 0.42, 2.2, q], [s * 1.0, 2.3, q], [s * 1.5, 1.9, q], [s * 1.66, 1.5, q]], 0.1, 8), { color: '#d63a28', mat: PAINT }); g.add(box(0.12, 0.5, 0.7, 0.04), { at: [s * 2.18, 1.0, q], color: HAZARD, mat: PAINT }); } }
  for (const s of [-1, 1]) { g.add(tube([[s * 1.72, 1.5, -3.5], [s * 1.72, 1.5, 3.5]], 0.17, 10), { color: '#d63a28', mat: PAINT }); g.add(tube([[s * 2.55, 1.05, -3.8], [s * 2.55, 1.05, 3.8]], 0.035, 6), { color: HAZARD, mat: PAINT }); for (const q of [-3.8, -1.3, 1.3, 3.8]) g.add(tube([[s * 2.55, 0.1, q], [s * 2.55, 1.05, q]], 0.035, 6), { color: HAZARD, mat: PAINT }); }
  g.add(lathe([[0, 0], [0.95, 0], [1.0, 0.1], [1.0, 0.34], [0.95, 0.42], [0.3, 0.44], [0.26, 0.7], [0, 0.72]], 22), { at: [0, 1.3, 3.5], rot: [Math.PI / 2, 0, 0], color: (px, y, pz) => (Math.hypot(px, pz) > 0.8 ? HAZARD : '#8c979d'), mat: PAINT }); g.pop();
}
export function pump(g, x, z) {
  g.push([x, 0, z]); g.add(lathe([[0, 0], [1.0, 0], [1.0, 0.16], [0.6, 0.2], [0.56, 0.9], [0.7, 0.96], [0.7, 1.1], [0.4, 1.3], [0.34, 1.6], [0, 1.66]], 18, { crease: 0.6 }), { color: (px, y) => (y < 0.18 ? '#3a4146' : y > 1.05 ? '#f2b826' : '#2672cc'), mat: PAINT }); g.add(tube([[0.5, 0.6, 0], [1.05, 0.62, 0.1], [1.1, 0.3, 0.12], [1.1, 0.02, 0.12]], 0.13, 9), { color: '#d9e0e0', mat: PAINT }); g.add(tube([[-0.5, 0.7, 0], [-0.95, 0.8, -0.1], [-1.0, 1.6, -0.12], [-1.0, 2.2, -0.12]], 0.11, 9), { color: '#d9e0e0', mat: PAINT }); g.pop();
}
export function genset(g, x, z, side) {
  g.push([x, 0, z]); g.add(box(2.0, 0.2, 3.8, 0.04), { at: [0, 0.1, 0], color: '#3a4146', mat: PAINT }); g.add(box(1.6, 1.1, 2.1, 0.1), { at: [0, 0.75, -0.7], color: '#e08b2c', mat: PAINT }); g.add(lathe([[0, -0.75], [0.52, -0.75], [0.56, -0.7], [0.56, 0.7], [0.52, 0.75], [0, 0.75]], 18, { crease: 0.5 }), { at: [0, 0.84, 1.05], rot: [Math.PI / 2, 0, 0], color: (px, y) => (Math.sin(y * 26) > 0.3 ? '#c56f1c' : '#e08b2c'), mat: PAINT });
  g.add(box(0.1, 0.6, 0.9, 0.03), { at: [-side * 0.83, 0.85, -0.7], color: '#25292d', mat: MATT }); for (let k = 0; k < 3; k++) g.add(lathe([[0, 0], [0.1, 0], [0.1, 0.03], [0, 0.04]], 12), { at: [-side * 0.89, 0.95, -1.0 + k * 0.3], rot: [0, 0, side * Math.PI / 2], color: ['#efe6d2', '#e8483a', '#efe6d2'][k], mat: [0.3, 0, 0] }); g.add(tube([[0.4, 1.3, -1.3], [0.4, 1.9, -1.3], [0.7, 2.2, -1.3]], 0.1, 8), { color: '#8c979d', mat: BARE }); g.pop();
}

// ───────────── 沙漠裡的零碎 ─────────────
export function anchor(g, x, z, rot, s = 1) { g.push([x, 0, z], [0.0, rot, 0.62], s); g.add(tube([[0, 0.1, 0], [0, 2.3, 0]], 0.12, 8), { color: '#7a4a34', mat: RUST }); g.add(tube([[-1.05, 1.0, 0], [-0.86, 0.45, 0], [0, 0.1, 0], [0.86, 0.45, 0], [1.05, 1.0, 0]], [0.05, 0.13, 0.17, 0.13, 0.05], 8), { color: '#7a4a34', mat: RUST }); g.add(tube([[-0.55, 1.95, 0], [0.55, 1.95, 0]], 0.08, 7), { color: '#7a4a34', mat: RUST }); g.add(tube(Array.from({ length: 13 }, (_, i) => [Math.sin(i / 12 * TAU) * 0.2, 2.5 + Math.cos(i / 12 * TAU) * 0.2, 0]), 0.05, 6, { cap: false }), { color: '#7a4a34', mat: RUST }); g.pop(); }
/** 船舷上掉下來的防撞舊輪胎：疊三個，再靠一個。 */
export function tires(g, x, z, rnd, c = '#e8483a') {
  const ring = [[0.24, -0.15], [0.5, -0.15], [0.6, -0.08], [0.6, 0.08], [0.5, 0.15], [0.24, 0.15], [0.24, -0.15]], mat = [0.95, 0, 0], col = (x1, y, z1) => (Math.hypot(x1, z1) > 0.56 ? mixc(RUBBER, '#6b6158', 0.25) : RUBBER);
  g.push([x, 0, z], [0, rnd() * 6, 0]); for (let k = 0; k < 3; k++) g.add(lathe(ring, 18, { crease: 0.5 }), { at: [rnd.range(-0.07, 0.07), 0.13 + k * 0.29, rnd.range(-0.07, 0.07)], color: k === 1 ? (x1, y, z1) => (Math.hypot(x1, z1) > 0.52 ? c : RUBBER) : col, mat });
  g.add(lathe(ring, 18, { crease: 0.5 }), { at: [0.86, 0.5, 0.1], rot: [0, 0, 1.18], color: col, mat }); g.pop();
}
export function scrub(rnd, n = 9, h = 0.55) { // 乾枯的灌木
  const p = [], i = [], N = [], C = []; for (let k = 0; k < n; k++) { const a = rnd() * TAU, l = h * rnd.range(0.6, 1.1), s = rnd.range(0.25, 0.7), w = 0.012, dx = Math.sin(a), dz = Math.cos(a), b = p.length / 3; const pts = [[0, 0], [s * 0.35, l * 0.55], [s, l]]; for (const [q, y] of pts) p.push(dx * q - dz * w, y, dz * q + dx * w, dx * q + dz * w, y, dz * q - dx * w); for (let j = 0; j < 2; j++) i.push(b + j * 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2, b + j * 2 + 3, b + j * 2 + 2); for (let j = 0; j < 6; j++) { N.push(dx * 0.4, 0.9, dz * 0.4); C.push(...mixc('#8d6a35', '#d8b25e', j / 6)); } }
  return { p, n: N, c: C, i };
}
