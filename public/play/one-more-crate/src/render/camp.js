// 營地：吉普車、遮陽篷、工作檯，遠方是擱淺的赤鯨號，天邊是正在靠近的沙暴。標題與整備都在這裡。
import * as THREE from './three.js';
import { Geo, box, lathe, mixc, plate, seeded, sheet, tube } from './geo.js';
import { U, uber } from './materials.js';
import * as P from './props.js';
import { decal } from './decals.js';
import { dune, makeDesert, ss } from './terrain.js';
import { decalMat, makeJeep, worn } from './world.js';

const PAINT = [0.6, 0.18, 0], RUST = [0.85, 0.22, 0], BARE = [0.42, 0.75, 0], MATT = [0.9, 0, 0], CLOTH = [0.95, 0, 0];
const slab = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); return { p: Array.from(g.attributes.position.array), n: Array.from(g.attributes.normal.array), i: Array.from(g.index.array) }; };

/** 整艘貨輪的遠景。船身沿 x，船頭在左邊；中段裂開一個大口。 */
export function farShip(g) {
  const r = seeded(21), side = (x, y) => (y > 5.2 && y < 6.3 ? P.CREAM : mixc(P.HULL_D, P.HULL, ss(-2, 5, y) * (0.82 + 0.18 * Math.sin(x * 0.7 + y))));
  const hull = (u, v) => { const x = -66 + u * 126, bow = ss(0.2, 0, u), y = -5 + v * 17, w = 11 * (1 - bow ** 1.6 * 0.96) * (0.72 + 0.28 * ss(0, 0.5, v)); return [x - bow * v * 7, y + bow * v * 3.4, w]; };
  const face = (s) => { const N = 42, M = 7, p = [], i = [], n = []; for (let a = 0; a <= N; a++) for (let b = 0; b <= M; b++) { const [x, y, z] = hull(a / N, b / M); p.push(x, y, z * s); n.push(0, 0.1, s); } for (let a = 0; a < N; a++) { if (a > 20 && a < 25) continue; for (let b = 0; b < M; b++) { const k = a * (M + 1) + b; s > 0 ? i.push(k, k + M + 1, k + M + 2, k, k + M + 2, k + 1) : i.push(k, k + M + 2, k + M + 1, k, k + 1, k + M + 2); } } return { p, n, i }; };
  for (const s of [-1, 1]) g.add(face(s), { color: side, mat: RUST });
  g.add(slab(104, 0.8, 21), { at: [8, 11.6, 0], color: '#5fa093', mat: PAINT }); for (const [x, w] of [[-4.4, 1.6], [9.6, 1.6]]) { for (let k = 0; k < 6; k++) g.add(plate([[-w, -2.6], [w, -2], [w * 0.6, 0.4], [w * 1.3, 2.4], [-w * 0.8, 2]], 0.2, 0), { at: [x + r.range(-0.6, 0.6), -2 + k * 2.6, 10.6], rot: [r.range(-0.3, 0.3), r.range(-0.7, 0.7), r.range(-0.5, 0.5)], color: r.pick([P.HULL, P.HULL_D]), mat: RUST }); }
  g.add(slab(13, 17, 0.5), { at: [2.6, 2.4, 3.5], color: '#2c1a16', mat: MATT });
  for (let k = 0; k < 12; k++) for (let j = 0; j < 3; j++) { const x = -44 + k * 6.6; if (x > -5 && x < 11 && r() < 0.6) continue; const n = 1 + Math.floor(r() * 4); for (let q = 0; q < n; q++) g.add(slab(6.1, 2.5, 5.6), { at: [x + r.range(-0.2, 0.2), 13.3 + q * 2.55, -6.6 + j * 6.6], rot: [0, r.range(-0.02, 0.02), 0], color: P.CAN_COLORS[Math.floor(r() * 7)], mat: PAINT }); }
  g.add(slab(15, 17, 20), { at: [47, 20, 0], color: '#f4ecd8', mat: PAINT }); g.add(slab(15.6, 0.8, 20.6), { at: [47, 24.6, 0], color: '#2672cc', mat: PAINT }); g.add(slab(12, 5, 23), { at: [46, 30.4, 0], color: '#fbf5e6', mat: PAINT }); g.add(slab(12.4, 1.7, 23.4), { at: [46, 31.4, 0], color: '#25404a', mat: [0.2, 0.3, 0] }); g.add(slab(8, 0.7, 30), { at: [44, 33.4, 0], color: '#2672cc', mat: PAINT });
  for (let y = 0; y < 4; y++) for (let k = 0; k < 6; k++) g.add(slab(1.3, 1.3, 0.3), { at: [41.4 + k * 2.3, 14.6 + y * 3.1, 10.1], color: '#25404a', mat: [0.2, 0.3, 0] });
  g.add(lathe([[2.8, 0], [2.6, 9], [2.4, 9.4]], 16, { sx: 1.5 }), { at: [57, 24, 0], color: (x, y) => (y > 4 && y < 7 ? P.CREAM : P.HULL), mat: PAINT });
  for (const x of [-26, 20]) { g.add(tube([[x, 11, 0], [x, 33, 0]], 1.0, 8), { color: P.HAZARD, mat: PAINT }); g.add(tube([[x, 32, 0], [x - 17, 37, 5]], 0.5, 6), { color: P.HAZARD, mat: PAINT }); g.add(tube([[x - 17, 37, 5], [x - 17, 26, 5]], 0.1, 4), { color: '#3a3d40', mat: MATT }); } g.add(tube([[46, 33, 0], [46, 44, 0]], 0.3, 6), { color: P.CREAM, mat: PAINT }); g.add(tube([[-62, 13, 0], [-62, 23, 0]], 0.3, 6), { color: P.CREAM, mat: PAINT });
  for (let k = 0; k < 40; k++) { const x = -60 + k * 2.9; if (x > -5 && x < 10) continue; g.add(slab(0.16, 1.3, 0.16), { at: [x, 12.6, 10.6], color: P.CREAM, mat: PAINT }); } g.add(slab(54, 0.16, 0.16), { at: [-32, 13.2, 10.6], color: P.CREAM, mat: PAINT });
}

export class Camp {
  constructor(cfg) {
    this.group = new THREE.Group(); this.cfg = cfg; this.trash = []; const r = seeded(4), S = (this.ship = [30, -5.2, -132]);
    this.height = (x, z) => { const d = Math.hypot(x + 0.6, (z + 1.2) * 0.9), ship = Math.exp(-(((x - S[0]) / 74) ** 2) - ((z - S[2] - 8) / 26) ** 2); return ss(7.5, 26, d) * (dune(x * 0.9 + 40, z * 0.9 + 12) * 1.5 + 0.5) * (1 - ship * 0.85) + ss(150, 230, d) * 5 * (1 + dune(x * 0.4, z * 0.4)); };
    const flat = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); flat.needsUpdate = true; const J = (this.jeepAt = { x: -3.1, z: -2.5, rot: 1.02 });
    this.desert = makeDesert({ height: this.height, ao: flat, jeep: [J.x, J.z, Math.sin(J.rot), Math.cos(J.rot)], x: [-28, 28], z: [-40, 14], far: 300 }); this.group.add(this.desert);
    this.mat = worn({ rim: 0.18 }); const g = new Geo(), far = new Geo(); farShip(far); this.furnish(g, r);
    const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m);
    this.farMat = worn({ env: 0.15, key: 'worn' }); const f = new THREE.Mesh(far.build(), this.farMat); f.position.set(...S); f.rotation.set(0.055, 0.34, 0.045); f.frustumCulled = false; this.group.add(f);
    const d = new Geo(), q = decal('name', 25, 6.2), w = decal('whale', 7, 7); d.add(q, { at: [-36, 8.6, 11.15], rot: [0, -0.02, 0], color: '#fbf4e2', mat: [0.7, 0, 0], uv: q.uv }); d.add(w, { at: [-18, 8.6, 11.15], color: '#fbf4e2', mat: [0.7, 0, 0], uv: w.uv }); const dm = uber({ map: decalMat().map, transparent: true, key: 'decal-far' }); dm.depthWrite = false; dm.polygonOffset = true; dm.polygonOffsetFactor = dm.polygonOffsetUnits = -4; const dq = new THREE.Mesh(d.build(), dm); f.add(dq);
    this.cloth(); this.jeep = makeJeep(); this.jeep.group.position.set(J.x, 0, J.z); this.jeep.group.rotation.y = J.rot; this.group.add(this.jeep.group);
    this.stock = null; this.setStock(0);
  }
  furnish(g, r) {
    // 工作檯：零件盒、老虎鉗、攤開的地圖
    g.push([2.5, 0, -1.9], [0, -0.42, 0]); g.add(box(2.2, 0.09, 0.9, 0.02), { at: [0, 0.92, 0], color: '#c08f58', mat: MATT }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.add(box(0.1, 0.9, 0.1, 0.02), { at: [s * 1.0, 0.45, q * 0.36], color: '#8a6238', mat: MATT }); g.add(box(2.0, 0.06, 0.7, 0.02), { at: [0, 0.3, 0], color: '#a87843', mat: MATT });
    g.add(box(0.26, 0.2, 0.18, 0.03), { at: [-0.82, 1.06, 0.18], color: '#2672cc', mat: PAINT }); g.add(box(0.3, 0.1, 0.1, 0.02), { at: [-0.82, 1.2, 0.18], color: '#c9d2d6', mat: BARE }); g.add(box(0.62, 0.012, 0.46, 0.002), { at: [0.1, 0.975, 0.08], rot: [0, 0.2, 0], color: '#f5e6bf', mat: MATT }); for (const [x, c] of [[0.62, '#e8483a'], [0.86, '#f2b826']]) g.add(box(0.2, 0.22, 0.3, 0.02), { at: [x, 1.08, -0.1], color: c, mat: PAINT });
    g.add(tube([[-0.36, 0.99, 0.2], [-0.02, 0.99, 0.3]], 0.022, 6), { color: '#c9d2d6', mat: BARE }); g.add(tube([[0.3, 0.99, 0.3], [0.52, 1.0, 0.16]], 0.02, 6), { color: '#d63a28', mat: MATT }); g.pop();
    // 太陽能板、水桶、冰桶、折疊椅
    g.push([4.5, 0, 0.1], [0, -0.75, 0]); g.add(box(1.5, 0.06, 1.0, 0.01), { at: [0, 0.72, 0], rot: [0.62, 0, 0], color: '#17386b', mat: [0.15, 0.5, 0] }); for (let k = 0; k < 5; k++) g.add(box(0.02, 0.07, 1.0, 0.002), { at: [-0.6 + k * 0.3, 0.725, 0], rot: [0.62, 0, 0], color: '#bcd4ea', mat: BARE }); g.add(box(1.56, 0.05, 0.05, 0.01), { at: [0, 1.0, -0.42], color: '#e7ecea', mat: BARE }); g.add(box(1.56, 0.05, 0.05, 0.01), { at: [0, 0.43, 0.41], color: '#e7ecea', mat: BARE }); for (const s of [-1, 1]) g.add(tube([[s * 0.6, 0, -0.5], [s * 0.6, 0.98, -0.4]], 0.03, 6), { color: '#8c979d', mat: BARE }); g.pop();
    P.drum(g, 3.9, -2.9, '#2672cc'); P.drum(g, 4.6, -2.5, '#12a096', { rot: [0, 1, 0] }); P.drum(g, 4.1, -2.2, '#f2b826', { s: 0.8 });
    g.push([-0.2, 0, -3.9], [0, 0.3, 0]); g.add(box(0.9, 0.5, 0.56, 0.05), { at: [0, 0.25, 0], color: '#e8483a', mat: [0.4, 0, 0] }); g.add(box(0.94, 0.14, 0.6, 0.04), { at: [0, 0.56, 0], color: '#fbf5e6', mat: [0.4, 0, 0] }); g.pop();
    g.push([1.25, 0, -3.0], [0, 0.5, 0]); for (const s of [-1, 1]) { g.add(tube([[s * 0.3, 0, 0.28], [s * 0.3, 0.46, -0.2], [s * 0.3, 1.0, -0.36]], 0.025, 6), { color: '#e7ecea', mat: BARE }); g.add(tube([[s * 0.3, 0, -0.28], [s * 0.3, 0.46, 0.24]], 0.025, 6), { color: '#e7ecea', mat: BARE }); } g.add(sheet((u, v) => [(u - 0.5) * 0.6, 0.46 + (v > 0.5 ? (v - 0.5) * 1.05 : 0) - Math.sin(Math.min(1, v * 2) * Math.PI) * 0.05, 0.24 - Math.min(v, 0.5) * 0.88 - Math.max(0, v - 0.5) * 0.3], 4, 10), { color: (x, y, z) => (Math.sin(x * 34) > 0 ? '#f07f1c' : '#fbf5e6'), mat: CLOTH }); g.pop();
    P.boulder(g, r, -8.4, -6.5, 1.5, { base: '#b8713c' }); P.boulder(g, r, -7.0, -7.4, 0.7, { base: '#c5834a' }); P.boulder(g, r, 9.6, -7.4, 1.9, { base: '#a85f30' }); P.boulder(g, r, 7.9, -6.2, 0.6, { base: '#c5834a' }); P.anchor(g, -9.5, -13, 0.5, 1.1); P.container(g, 13.5, -17, 0.7, 3, { y: -0.7, tilt: [0.05, 0.12] }); P.container(g, -14, -21, -0.5, 1, { y: -0.9, tilt: [0.06, -0.16] });
    // 地毯
    g.add(sheet((u, v) => [(u - 0.5) * 3.4 + 0.5, 0.012 + Math.sin(u * 9) * Math.sin(v * 7) * 0.008, (v - 0.5) * 2.3 - 0.35], 14, 9, { double: false }), { rot: [0, 0.16, 0], color: (x, y, z) => { const e = Math.max(Math.abs(x - 0.5) / 1.7, Math.abs(z + 0.35) / 1.15); return e > 0.9 ? '#fbf0d4' : e > 0.78 ? '#12857f' : e > 0.7 ? '#fbf0d4' : Math.sin(x * 9) * Math.sin(z * 9) > 0.25 ? '#e2a13a' : '#c5402c'; }, mat: CLOTH });
  }
  /** 遮陽篷和晾著的布：會被風吹動。 */
  cloth() {
    const g = new Geo(), A = [[0.5, 2.3, -3.7], [5.1, 2.5, -4.0], [4.8, 2.12, -1.0], [0.9, 2.0, -1.2]], N = 9;
    for (let k = 0; k < N; k++) g.add(sheet((q, v) => { const u = (k + q) / N, a = A[0].map((q, i) => q + (A[1][i] - q) * u), b = A[3].map((q, i) => q + (A[2][i] - q) * u), p = a.map((q, i) => q + (b[i] - q) * v); p[1] -= Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.3; return p; }, 4, 10, { thick: 0.02 }), { color: k % 2 ? '#fff4dc' : '#f6742a', mat: CLOTH });
    this.awnMat = uber({ rim: 0.1, key: 'awning', double: false, vertex: 'transformed.y += sin(uTime*1.7+position.x*1.3)*.035*smoothstep(-4.,-1.,position.z) + sin(uTime*3.1+position.x*2.9+position.z)*.012;' }); const m = new THREE.Mesh(g.build(), this.awnMat); m.castShadow = m.receiveShadow = true; this.group.add(m);
    const p = new Geo(); for (const [x, y, z] of A.slice(0, 3)) { p.add(tube([[x, 0, z], [x, y + 0.12, z]], 0.045, 7), { color: '#e7ecea', mat: BARE }); p.add(tube([[x, y, z], [x + (x < 2 ? -0.9 : 0.9), 0.02, z + (z > -2 ? 0.7 : -0.7)]], 0.012, 4), { color: P.ROPE, mat: MATT }); } const pm = new THREE.Mesh(p.build(), this.mat); pm.castShadow = true; this.group.add(pm);
    const f = new Geo(); f.add(tube([[5.6, 0, -4.6], [5.6, 4.9, -4.6]], 0.05, 7), { color: '#e7ecea', mat: BARE }); const fm = new THREE.Mesh(f.build(), this.mat); fm.castShadow = true; this.group.add(fm);
    const crate = (x, y) => { const X = Math.abs(x - 6.45), Y = Math.abs(y + (x - 5.6) * 0.0706 - 4.325); return X < 0.36 && Y < 0.31 && (X > 0.28 || Y > 0.23 || Math.abs(X - Y * 1.2) < 0.05) ? '#fff4dc' : '#12a096'; }, fl = new Geo(); fl.add(sheet((u, v) => [5.6 + u * 1.7, 4.8 - v * 0.95 - u * 0.12, -4.6], 68, 38, { thick: 0.01 }), { color: crate, mat: CLOTH }); this.flagMat = uber({ key: 'flag', vertex: 'float fk=clamp((position.x-5.6)/1.7,0.,1.); transformed.z += sin(uTime*6.-position.x*4.5)*.2*fk; transformed.y += sin(uTime*4.3-position.x*3.)*.07*fk;' }); const flm = new THREE.Mesh(fl.build(), this.flagMat); flm.castShadow = true; this.group.add(flm);
  }
  /** 帶回來的東西越多，旁邊的箱子堆得越高。 */
  setStock(n) {
    const k = Math.min(9, Math.ceil(n / 3)); if (k === this.stockN) return; this.stockN = k; if (this.stock) { this.stock.removeFromParent(); this.stock.geometry.dispose(); this.stock = null; } if (!k) return;
    const g = new Geo(), r = seeded(12), at = [[-0.9, 0, -2.6], [-1.5, 0, -3.1], [-0.7, 0, -3.3], [-1.1, 0.5, -2.85], [-1.7, 0, -2.5], [-0.8, 0.5, -3.2], [-1.5, 0.5, -2.8], [-2.0, 0, -3.3], [-1.2, 1.0, -3.0]]; for (let i = 0; i < k; i++) { g.push([at[i][0] + 1.2, at[i][1], at[i][2] - 0.6], [0, r.range(-0.5, 0.5), 0]); if (i % 3 === 1) { g.add(box(0.7, 0.42, 0.5, 0.04), { at: [0, 0.22, 0], color: '#3f4a52', mat: PAINT }); g.add(box(0.72, 0.1, 0.52, 0.03), { at: [0, 0.45, 0], color: r.pick(['#4aa3f0', '#5fce5a', '#b06cf5']), mat: PAINT }); } else P.junkBox(g, i % 3 === 0 ? 0 : 1, r); g.pop(); }
    const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; this.stock = m; this.group.add(m);
  }
  update(dt, time) { this.jeep.update(dt, time); }
  enter() { U.uRoofOn.value = 0; U.uStorm.value.set(9999, 0, 0, 0); }
}

