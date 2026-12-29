// 兩個場景：晴天的露天擂台、採光很好的工坊。都是一次建好的靜態模型。
import { Geo, box, cyl, sphere, capsule, torus, extrude, gearShape, tube, plane, lathe, mixHex } from './geo.js';
import { m4, TAU } from './math.js';
import { decal } from './atlas.js';
import { ARENA_ENV, WORKSHOP_ENV } from './env.js';
import { Rng } from '../rules/rng.js';

const Z = Math.PI / 2, INK = '#1c2b4a', RED = '#e8412f', BLUE = '#1e78d8', YEL = '#ffc226', MINT = '#22b07d', CREAM = '#fff8ea', STEEL = '#c3cbd6', ORANGE = '#f5821f', PINK = '#ff7ba6';
const PALETTE = [RED, BLUE, YEL, MINT, ORANGE, PINK, '#7a5fd0', '#38bdf0', CREAM];

function cloud(R, rng) {
  const g = new Geo(); const n = rng.int(5, 8);
  for (let i = 0; i < n; i++) { const x = (i - n / 2) * 0.9 + rng.range(-0.2, 0.2), r = 1.1 + Math.sin(((i + 0.5) / n) * Math.PI) * rng.range(0.7, 1.2); g.put(sphere(r, 14), { color: '#ffffff', mat: 'cloud', at: [x, r * 0.35, rng.range(-0.5, 0.5)], scale: [1, 0.78, 0.9] }); }
  g.put(box(n * 0.86, 0.5, 1.4, 0.24), { color: '#eef7ff', mat: 'cloud', at: [-0.3, -0.15, 0] });
  return R.mesh(g);
}

export function buildArena(R) {
  const rng = new Rng(77), g = new Geo(), items = [], insts = [], movers = [];
  // 草地與步道
  g.put(cyl(46, 46, 0.4, 64, 0.1), { color: '#79c86a', mat: 'cloth', at: [0, -0.62, -6] });
  for (let i = 0; i < 9; i++) g.put(torus(12 + i * 3.6, 0.9, 64, 4), { color: i % 2 ? '#84d073' : '#6fbf62', mat: 'cloth', at: [0, -0.6, -6], scale: [1, 0.24, 1] });
  g.put(cyl(7.4, 7.6, 0.2, 48, 0.05), { color: '#f0d9ae', mat: 'cloth', at: [0, -0.42, 0] });
  // 擂台：八角形
  const oct = (r, h, c, y, mat, b = 0.05) => g.put(cyl(r, r, h, 8, b), { color: c, mat, at: [0, y, 0], rot: [0, Math.PI / 8, 0] });
  oct(4.75, 0.34, INK, -0.21, 'paint'); oct(4.55, 0.1, '#ffffff', -0.05, 'paint'); oct(4.3, 0.1, '#8fd0ee', -0.045, 'matte', 0.01); oct(3.35, 0.1, '#a9dcf3', -0.04, 'matte', 0.01);
  g.put(plane(4.24, 4.24), { color: '#a9dcf3', mat: 'matte', decal: decal('floor'), at: [0, 0.014, 0], rot: [-Z, 0, 0] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, a2 = (i / 8) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    g.put(plane(3.4, 0.26), { color: YEL, mat: 'matte', decal: decal('hazard'), at: [Math.sin(a2) * 4.4, -0.2, Math.cos(a2) * 4.4], rot: [0, a2, 0] });
    if (sa > 0.5) continue; // 靠鏡頭的兩根柱子拿掉，不擋視線
    const c = [RED, BLUE, YEL, MINT][i % 4]; g.put(cyl(0.16, 0.18, 1.15, 18, 0.05), { color: c, at: [ca * 4.42, 0.55, sa * 4.42] }); g.put(cyl(0.2, 0.2, 0.12, 18, 0.04), { color: CREAM, at: [ca * 4.42, 1.16, sa * 4.42] }); g.put(cyl(0.085, 0.085, 0.2, 14, 0.02), { color: '#8d98a8', mat: 'steel', at: [ca * 4.42, 1.33, sa * 4.42] }); g.put(cyl(0.21, 0.21, 0.14, 6, 0.03), { color: STEEL, mat: 'steel', at: [ca * 4.42, 1.3, sa * 4.42], rot: [0, i, 0] }); } // 柱頂鎖一顆大螺帽，螺桿只露一小截鋼色：做成有顏色的圓柱會像警示燈
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, b = a + TAU / 8; if (Math.sin(a) > 0.5 || Math.sin(b) > 0.5) continue; for (const [y, c] of [[0.42, RED], [0.72, CREAM], [1.0, BLUE]]) { const p = [Math.cos(a) * 4.42, y, Math.sin(a) * 4.42], q = [Math.cos(b) * 4.42, y, Math.sin(b) * 4.42]; g.put(tube([p, [(p[0] + q[0]) / 2, y - 0.05, (p[2] + q[2]) / 2], q], 0.035, 8, 6), { color: c }); } }
  // 輪胎牆
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + 0.1; if (Math.sin(a) > 0.2) continue; const n = 1 + (i % 3 === 0 ? 1 : 0) + (i % 5 === 0 ? 1 : 0); for (let k = 0; k < n; k++) g.put(torus(0.3, 0.13, 18, 8), { color: k % 2 ? CREAM : [RED, BLUE, '#3a4254', YEL][i % 4], mat: 'matte', at: [Math.cos(a) * 6.5, -0.2 + k * 0.25, Math.sin(a) * 6.5] }); }
  // 看台
  const seat = { x: 0, z: 1.2 }, crowd = [], A0 = Math.PI * 1.04, A1 = Math.PI * 1.96, rows = 7;
  for (let r = 0; r < rows; r++) {
    const R0 = 9.4 + r * 1.25, y = 0.15 + r * 0.62, seg = 30;
    for (let i = 0; i < seg; i++) { const a = A0 + ((i + 0.5) / seg) * (A1 - A0), w = ((A1 - A0) / seg) * R0 * 1.03; const aisle = i % 10 === 5;
      g.put(box(w, 0.62 + 0.01, 1.3, 0.03, 1), { color: aisle ? '#f3e7cf' : r % 2 ? '#e9f3fb' : '#ffffff', mat: 'matte', at: [Math.cos(a) * R0 + seat.x, y - 0.4, Math.sin(a) * R0 + seat.z], rot: [0, -a + Z, 0] });
      if (aisle) continue; g.put(box(w * 0.98, 0.09, 0.42, 0.03, 1), { color: [BLUE, RED, YEL][Math.floor(i / 10) % 3], at: [Math.cos(a) * (R0 + 0.1) + seat.x, y - 0.03, Math.sin(a) * (R0 + 0.1) + seat.z], rot: [0, -a + Z, 0] }); }
    const n = 34 + r * 4; for (let i = 0; i < n; i++) { const a = A0 + 0.02 + ((i + rng.range(0.25, 0.75)) / n) * (A1 - A0 - 0.04), k = ((a - A0) / (A1 - A0)) * 30; if (Math.floor(k) % 10 === 5 || rng.chance(0.06)) continue; const c = mixHex(rng.pick(PALETTE), '#dfeefa', 0.26), rgb = [1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16) / 255); // 觀眾偏淡，主角才跳得出來
      crowd.push([Math.cos(a) * (R0 + 0.05) + seat.x, y, Math.sin(a) * (R0 + 0.05) + seat.z, -a - Z, ...rgb, rng.range(0.85, 1.1), rng.next(), rng.range(0.5, 1), 0, 0]); }
  }
  for (let i = 0; i < 16; i++) { const a = A0 + ((i + 0.5) / 16) * (A1 - A0), r = 8.62; g.put(box(1.62, 0.7, 0.1, 0.03, 1), { color: CREAM, at: [Math.cos(a) * r, -0.05, Math.sin(a) * r + seat.z], rot: [0, -a - Z, 0] }); g.put(plane(1.54, 0.58), { color: CREAM, mat: 'matte', decal: decal('sponsor' + (i % 4)), at: [Math.cos(a) * (r - 0.057), -0.05, Math.sin(a) * (r - 0.057) + seat.z], rot: [0, -a - Z, 0] }); }
  // 大門與橫幅
  for (const s of [-1, 1]) { g.put(cyl(0.62, 0.7, 8.2, 24, 0.1), { color: s < 0 ? RED : BLUE, at: [s * 6.1, 3.6, -18.4] }); g.put(cyl(0.44, 0.44, 1.5, 20, 0.08), { color: CREAM, at: [s * 6.1, 8.1, -18.4] }); g.put(cyl(1.12, 1.12, 0.62, 6, 0.1), { color: YEL, at: [s * 6.1, 7.95, -18.4], rot: [0, 0.3, 0] }); // 兩根大螺栓撐起橫幅
    for (const y of [1.6, 3.4, 5.2]) g.put(torus(0.68, 0.09, 26, 8), { color: CREAM, at: [s * 6.1, y + 0.9, -18.4] }); }
  g.put(box(11.4, 2.3, 0.3, 0.1), { color: INK, at: [0, 6.7, -18.4] }); g.put(plane(11.0, 2.06), { color: CREAM, mat: 'matte', decal: decal('banner'), at: [0, 6.7, -18.24] });
  // 遠山、樹、小鎮
  for (const [x, z, r, h, c] of [[-34, -44, 17, 9, '#8ad08a'], [-14, -52, 20, 12, '#7cc6a0'], [12, -54, 22, 10, '#8fd694'], [36, -46, 18, 11, '#79c39b'], [56, -36, 16, 8, '#8ad08a'], [-56, -34, 16, 9, '#80cb98']]) g.put(sphere(1, 24, 0.5, 1), { color: c, mat: 'cloth', at: [x, -0.8, z], scale: [r, h, r * 0.7] });
  for (let i = 0; i < 46; i++) { const a = rng.range(Math.PI * 0.9, Math.PI * 2.1), r = rng.range(21, 34), x = Math.cos(a) * r, z = Math.sin(a) * r - 4, s = rng.range(0.8, 1.5); g.put(cyl(0.16 * s, 0.2 * s, 1.1 * s, 8, 0.02), { color: '#a9744a', mat: 'cloth', at: [x, 0, z] }); if (i % 3) g.put(sphere(0.95 * s, 12), { color: mixHex('#4fae57', '#8bd166', rng.next()), mat: 'cloth', at: [x, 1.25 * s, z], scale: [1, 1.1, 1] }); else g.put(lathe([[0, 2.6], [0.05, 2.55], [0.95, 0], [0, 0]], 10, 40), { color: '#3f9d63', mat: 'cloth', at: [x, 0.4 * s, z], scale: s }); }
  for (let i = 0; i < 13; i++) { const x = -30 + i * 5 + rng.range(-1, 1), z = -36 + rng.range(-3, 3), w = rng.range(1.8, 2.8), h = rng.range(1.6, 3.4), c = rng.pick(['#fff1da', '#ffd9c2', '#dff1ff', '#fff8ea']); g.put(box(w, h, 2, 0.06, 1), { color: c, mat: 'matte', at: [x, h / 2 - 0.4, z] }); g.put(extrude([[-w * 0.62, 0], [w * 0.62, 0], [0, w * 0.5]], 2.3, 0.05), { color: rng.pick([RED, BLUE, MINT, ORANGE]), mat: 'matte', at: [x, h - 0.4, z] }); }
  // 氣球束
  for (const [x, z] of [[-8.6, -5], [8.6, -5], [-10.8, 0.4], [10.8, 0.4]]) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, h = 3.1 + (i % 3) * 0.45, q = [x + Math.cos(a) * 0.45, h, z + Math.sin(a) * 0.45]; g.put(sphere(0.36, 16), { color: PALETTE[(i * 3 + 1) % 8], at: q, scale: [1, 1.16, 1], wave: 0.35 }); g.put(tube([q, [x + Math.cos(a) * 0.2, h - 1.4, z + Math.sin(a) * 0.2], [x, -0.3, z]], 0.012, 5, 4), { color: '#ffffff', mat: 'cloth' }); }
  items.push({ mesh: R.mesh(g), static: true });
  // 旗桿與三角旗
  const fl = new Geo();
  for (let i = 0; i < 11; i++) { const a = A0 + 0.04 + (i / 10) * (A1 - A0 - 0.08), x = Math.cos(a) * 18, z = Math.sin(a) * 18 + seat.z; if (Math.abs(x) < 6.6) continue; fl.put(cyl(0.06, 0.08, 7.4, 10, 0.02), { color: '#ffffff', at: [x, 3.4, z] }); fl.put(cyl(0.13, 0.13, 0.1, 6, 0.02), { color: STEEL, mat: 'steel', at: [x, 7.1, z] });
    const f = { p: [], n: [], uv: [], i: [] }; for (let u = 0; u <= 8; u++) for (let v = 0; v <= 1; v++) { const k = u / 8; f.p.push(k * 2.1, (v ? 1 : -1) * 0.62 * (1 - k * 0.55), 0); f.n.push(0, 0, 1); f.uv.push(k, v); } for (let u = 0; u < 8; u++) { const q = u * 2; f.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    fl.put(f, { color: PALETTE[i % 5], mat: 'cloth', at: [x + 0.06, 6.4, z], wave: (px) => px / 2.1 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const k = i / 15, x = s * (6.1 + k * 7.5), y = 7.4 - k * 1.2 - Math.sin(k * Math.PI) * 1.1, z = -18.3 + k * 6.3; fl.put(extrude([[-0.26, 0], [0.26, 0], [0, -0.56]], 0.02, 0.004), { color: PALETTE[i % 6], mat: 'cloth', at: [x, y, z], rot: [0, -s * 0.7, 0], wave: 0.5 }); }
  items.push({ mesh: R.mesh(fl), noShadow: true });
  // 觀眾
  const peg = new Geo(); peg.put(lathe([[0, 0], [0.2, 0.01], [0.22, 0.08], [0.15, 0.5], [0.1, 0.56], [0, 0.57]], 12, 50), { color: '#ff00ff', mat: 'paint' }); peg.put(sphere(0.155, 12), { color: '#ffdcb8', mat: 'matte', at: [0, 0.69, 0] }); peg.put(sphere(0.165, 12, 0.55, 1), { color: '#5a4236', mat: 'matte', at: [0, 0.7, -0.012] }); peg.pair(capsule(0.045, 0.24, 6), { color: '#ff00ff', at: [0.21, 0.56, 0.03], rot: [0, 0, -0.5] }); peg.pair(sphere(0.05, 6), { color: '#ffdcb8', mat: 'matte', at: [0.29, 0.72, 0.03] });
  const cap = new Geo(); cap.put(lathe([[0, 0], [0.2, 0.01], [0.22, 0.08], [0.15, 0.5], [0.1, 0.56], [0, 0.57]], 12, 50), { color: '#ff00ff', mat: 'paint' }); cap.put(sphere(0.155, 12), { color: '#d9a578', mat: 'matte', at: [0, 0.69, 0] }); cap.put(sphere(0.17, 12, 0.5, 1), { color: '#ffffff', at: [0, 0.71, 0] }); cap.put(box(0.2, 0.03, 0.16, 0.012, 1), { color: '#ffffff', at: [0, 0.73, 0.18] }); cap.put(cyl(0.012, 0.012, 0.5, 5, 0.002), { color: '#ffffff', at: [0.24, 0.74, 0.05] }); cap.put(extrude([[0, 0], [0.34, -0.1], [0, -0.22]], 0.014, 0.003), { color: '#ff00ff', mat: 'cloth', at: [0.245, 0.99, 0.05], wave: 0.5 });
  const pick = (k) => crowd.filter((_, i) => (i % 5 === 0) === k).flat();
  insts.push(R.instances(R.mesh(peg), pick(false)), R.instances(R.mesh(cap), pick(true)));
  // 雲與飛船
  for (let i = 0; i < 9; i++) { const it = { mesh: cloud(R, rng), noShadow: true, m: m4.ident() }, x = rng.range(-46, 46), y = rng.range(13, 24), z = rng.range(-62, -40), s = rng.range(1.1, 2.2); items.push(it); movers.push((t) => { it.m = m4.trs([((x + t * 0.35 + 52) % 104) - 52, y, z], [0, 0, 0], s); }); }
  const bl = new Geo(); bl.put(sphere(1, 34), { color: '#ffffff', scale: [3.6, 1.35, 1.35] }); bl.put(torus(1.32, 0.09, 34, 8), { color: RED, rot: [0, 0, Z], at: [0.0, 0, 0] }); bl.put(sphere(1, 28, 0, 0.32), { color: BLUE, rot: [0, 0, -Z], scale: [1.38, 3.64, 1.38] }); for (const a of [0, 1, 2, 3]) bl.put(extrude([[0, 0], [1.1, 0.5], [1.2, 1.2], [0.4, 0.9]], 0.09, 0.02), { color: RED, at: [-3.5, 0, 0], rot: [a * Z, 0, 0], scale: [0.9, 0.9, 0.9] }); bl.put(box(1.5, 0.42, 0.6, 0.14), { color: INK, at: [0.2, -1.5, 0] }); bl.put(plane(4.2, 1.05), { color: '#ffffff', mat: 'matte', decal: decal('blimp'), at: [0.1, 0.05, 1.37] });
  const blimp = { mesh: R.mesh(bl), noShadow: true, m: m4.ident() }; items.push(blimp); movers.push((t) => { blimp.m = m4.trs([Math.sin(t * 0.03 + 0.6) * 17, 13.4 + Math.sin(t * 0.4) * 0.3, -30], [0, Math.sin(t * 0.03 + 0.6 + Z) * 0.16, 0], 1.25); });
  return { env: ARENA_ENV, items, insts, tick: (t) => movers.forEach((f) => f(t)) };
}

export function buildWorkshop(R) {
  const rng = new Rng(31), g = new Geo(), items = [], w = '#fff6e6', trim = '#ffffff';
  // 地板：大塊拼貼，底下墊一層填縫色，磚縫才不會透出外面的天空
  g.put(box(20, 0.06, 14, 0.01, 1), { color: '#c9ad7e', mat: 'matte', at: [0, -0.22, -0.5] });
  for (let x = -5; x < 5; x++) for (let z = -3; z < 4; z++) g.put(box(1.98, 0.1, 1.98, 0.02, 1), { color: (x + z) & 1 ? '#f3e2c4' : '#ead3ac', mat: 'matte', at: [x * 2 + 1, -0.15, z * 2 - 0.5] });
  // 轉盤
  g.put(cyl(1.72, 1.82, 0.12, 48, 0.04), { color: INK, at: [0, -0.04, 0] }); g.put(cyl(1.6, 1.6, 0.06, 48, 0.02), { color: YEL, at: [0, 0.0, 0] }); g.put(cyl(1.46, 1.46, 0.06, 48, 0.015), { color: '#ffffff', at: [0, 0.008, 0] });
  // 後牆與大開口：外面是晴天的草地
  const zW = -4.6; g.put(box(5.4, 6.4, 0.3, 0.04), { color: w, mat: 'matte', at: [-6.2, 3, zW] }); g.put(box(5.4, 6.4, 0.3, 0.04), { color: w, mat: 'matte', at: [6.2, 3, zW] }); g.put(box(7.4, 1.5, 0.3, 0.04), { color: w, mat: 'matte', at: [0, 5.45, zW] });
  for (const s of [-1, 1]) g.put(box(0.26, 4.9, 0.5, 0.06), { color: RED, at: [s * 3.55, 2.25, zW] }); g.put(box(7.4, 0.28, 0.5, 0.06), { color: RED, at: [0, 4.72, zW] }); g.put(plane(3.9, 0.73), { color: CREAM, mat: 'matte', decal: decal('banner'), at: [0, 5.42, zW + 0.17] }); g.put(box(4.1, 0.9, 0.08, 0.03), { color: INK, at: [0, 5.42, zW + 0.12] });
  g.put(cyl(30, 30, 0.2, 48, 0.02), { color: '#84cf73', mat: 'cloth', at: [0, -0.3, -30] }); g.put(box(3.4, 0.06, 26, 0.02), { color: '#f2dcb2', mat: 'cloth', at: [0, -0.18, -18] });
  for (const [x, z, r, h, c] of [[-15, -46, 13, 6, '#8ad08a'], [2, -52, 17, 8.4, '#7cc6a0'], [18, -46, 13, 6.5, '#8fd694']]) g.put(sphere(1, 24, 0.5, 1), { color: c, mat: 'cloth', at: [x, -0.6, z], scale: [r, h, r * 0.7] });
  for (let i = 0; i < 16; i++) { const s = rng.range(0.8, 1.3), x = (i % 2 ? 1 : -1) * rng.range(3.4, 11), z = -12 - rng.range(0, 16); g.put(cyl(0.16, 0.2, 1.1, 8, 0.02), { color: '#a9744a', mat: 'cloth', at: [x, 0.2, z] }); g.put(sphere(0.95 * s, 12), { color: mixHex('#4fae57', '#8bd166', rng.next()), mat: 'cloth', at: [x, 1.45 * s, z] }); }
  // 遠處的擂台
  g.put(cyl(3.4, 3.8, 1.5, 28, 0.1), { color: '#ffffff', mat: 'matte', at: [0.4, 0.5, -33] }); g.put(cyl(3.5, 3.5, 0.3, 28, 0.05), { color: RED, at: [0.4, 1.3, -33] }); for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + i * 0.13); g.put(cyl(0.05, 0.05, 2, 6, 0.01), { color: '#fff8ea', at: [0.4 + Math.cos(a) * 3.3, 2.2, -33 + Math.sin(a) * 1.5] }); g.put(extrude([[0, 0], [0.7, -0.2], [0, -0.45]], 0.03, 0.01), { color: PALETTE[i % 6], at: [0.4 + Math.cos(a) * 3.3, 3.2, -33 + Math.sin(a) * 1.5] }); }
  // 工具牆
  for (const s of [-1, 1]) { const X = s * 5.6; g.put(box(3.3, 2.2, 0.08, 0.03), { color: s < 0 ? '#8edcc0' : '#9fd4f5', mat: 'matte', at: [X, 3.1, zW + 0.2] }); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) g.put(cyl(0.022, 0.022, 0.02, 6, 0.002), { color: '#5fb79a', mat: 'matte', at: [X - 1.4 + i * 0.35, 2.3 + j * 0.4, zW + 0.245], rot: [Z, 0, 0] }); }
  const wrench = (x, y, r, c, k = 1) => { const p = [[-0.07, -0.62], [0.07, -0.62], [0.06, 0.4], [0.2, 0.52], [0.18, 0.78], [0.08, 0.84], [0.08, 0.6], [-0.08, 0.6], [-0.08, 0.84], [-0.18, 0.78], [-0.2, 0.52], [-0.06, 0.4]].map(([a, b]) => [a * k, b * k]); g.put(extrude(p, 0.07, 0.015), { color: c, mat: 'steel', at: [x, y, zW + 0.3], rot: [0, 0, r] }); };
  wrench(-6.7, 3.1, 0.15, STEEL); wrench(-6.2, 3.05, -0.1, RED, 0.85); wrench(-5.75, 3.0, 0.1, STEEL, 0.7); g.put(extrude(gearShape(0.42, 12, 0.09), 0.12, 0.02), { color: YEL, at: [-4.85, 3.5, zW + 0.32] }); g.put(extrude(gearShape(0.3, 9, 0.08), 0.12, 0.02), { color: ORANGE, at: [-4.72, 2.78, zW + 0.32], rot: [0, 0, 0.2] });
  g.put(plane(1.1, 1.1), { color: CREAM, mat: 'matte', decal: decal('chart'), at: [4.7, 3.3, zW + 0.26], rot: [0, 0, 0.04] }); g.put(plane(1.7, 0.85), { color: CREAM, mat: 'matte', decal: decal('plan'), at: [6.2, 3.5, zW + 0.26], rot: [0, 0, -0.03] }); g.put(plane(0.8, 0.8), { color: CREAM, mat: 'matte', decal: decal('map'), at: [5.6, 2.5, zW + 0.26], rot: [0, 0, 0.05] });
  // 工作桌與零件箱
  for (const s of [-1, 1]) { const X = s * 5.3; g.put(box(3.8, 0.16, 1.2, 0.05), { color: '#d99a5b', mat: 'matte', at: [X, 1.22, zW + 1.0] }); for (const [dx, dz] of [[-1.7, 0.45], [1.7, 0.45], [-1.7, -0.45], [1.7, -0.45]]) g.put(box(0.16, 1.3, 0.16, 0.03), { color: '#b97a42', mat: 'matte', at: [X + dx, 0.5, zW + 1.0 + dz] }); g.put(box(3.5, 0.1, 1.0, 0.03), { color: '#c98a4e', mat: 'matte', at: [X, 0.35, zW + 1.0] });
    for (let i = 0; i < 4; i++) g.put(box(0.72, 0.5, 0.8, 0.07), { color: [RED, BLUE, YEL, MINT][(i + (s > 0 ? 2 : 0)) % 4], at: [X - 1.2 + i * 0.82, 0.66, zW + 1.0] }); }
  // 漆罐：整罐不透明的漆色、一圈紙標籤、鐵蓋、提把和一滴流下來的漆。罐身做成亮銀色會像玻璃罐蠟燭
  const can = (x, z, c, y = 1.3) => { g.put(cyl(0.2, 0.2, 0.4, 24, 0.015), { color: c, at: [x, y + 0.2, z] }); g.put(cyl(0.204, 0.204, 0.15, 24, 0.004), { color: CREAM, mat: 'matte', at: [x, y + 0.17, z] }); g.put(box(0.1, 0.07, 0.02, 0.008), { color: c, at: [x, y + 0.17, z + 0.2] });
    g.put(cyl(0.212, 0.212, 0.035, 24, 0.01), { color: '#7f8b9c', mat: 'matte', at: [x, y + 0.385, z] }); g.put(cyl(0.165, 0.165, 0.03, 24, 0.008), { color: '#9aa5b4', mat: 'matte', at: [x, y + 0.405, z] }); g.put(capsule(0.024, 0.1, 6), { color: c, at: [x + 0.11, y + 0.32, z + 0.185] });
    g.put(tube([[x - 0.205, y + 0.33, z], [x - 0.15, y + 0.45, z + 0.1], [x, y + 0.52, z + 0.14], [x + 0.15, y + 0.45, z + 0.1], [x + 0.205, y + 0.33, z]], 0.012, 6, 5), { color: '#4a5366' }); };
  can(-6.6, -3.5, RED); can(-6.1, -3.7, BLUE); can(-5.6, -3.45, YEL); can(-6.35, -3.6, MINT, 1.72); can(4.3, -3.6, PINK); can(4.8, -3.4, ORANGE);
  g.put(cyl(0.26, 0.3, 0.3, 20, 0.05), { color: '#5b6b82', at: [-4.2, 1.45, -3.5] }); g.put(box(0.5, 0.18, 0.24, 0.04), { color: '#5b6b82', at: [-4.2, 1.68, -3.5] }); g.put(extrude(sawLike(0.34), 0.05, 0.012), { color: STEEL, mat: 'steel', at: [6.0, 1.64, -3.5], rot: [0.2, 0.3, 0] }); g.put(box(0.7, 0.36, 0.42, 0.08), { color: RED, at: [6.9, 1.48, -3.5] }); g.put(tube([[6.65, 1.64, -3.5], [6.7, 1.86, -3.5], [7.1, 1.86, -3.5], [7.15, 1.64, -3.5]], 0.035, 8, 5), { color: INK });
  // 盆栽、梯子、輪胎
  g.put(cyl(0.34, 0.26, 0.5, 20, 0.05), { color: ORANGE, mat: 'matte', at: [3.0, 0.15, -3.7] }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.put(sphere(0.2, 10), { color: i % 2 ? '#4fae57' : '#74c766', mat: 'cloth', at: [3.0 + Math.cos(a) * 0.24, 0.72 + (i % 3) * 0.2, -3.7 + Math.sin(a) * 0.24], scale: [0.8, 1.6, 0.8] }); }
  for (let k = 0; k < 3; k++) g.put(torus(0.42, 0.17, 24, 10), { color: k === 1 ? CREAM : '#3a4254', mat: 'matte', at: [-3.0, 0.1 + k * 0.33, -3.6] });
  g.put(box(0.5, 0.1, 9, 0.03), { color: trim, at: [-8.6, 5.8, 0] });
  items.push({ mesh: R.mesh(g), static: true });
  const movers = []; for (let i = 0; i < 4; i++) { const it = { mesh: cloud(R, rng), noShadow: true, m: m4.ident() }, x = rng.range(-20, 20), y = rng.range(10, 15), z = -58; items.push(it); movers.push((t) => { it.m = m4.trs([((x + t * 0.3 + 26) % 52) - 26, y, z], [0, 0, 0], 1.25); }); }
  return { env: WORKSHOP_ENV, items, insts: [], tick: (t) => movers.forEach((f) => f(t)) };
}
function sawLike(R) { const a = []; for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU, w = TAU / 16; a.push([Math.cos(t) * R * 0.85, Math.sin(t) * R * 0.85], [Math.cos(t + w * 0.75) * R, Math.sin(t + w * 0.75) * R]); } return a; }
