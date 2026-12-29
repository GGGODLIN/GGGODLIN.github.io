// 程式生成幾何的小工具。每個基本形狀回傳 {p, n, i}（位置、法線、索引），
// Geo 把很多形狀合併成一個 BufferGeometry，並帶上頂點顏色與材質參數。
import * as THREE from './three.js';

const V = THREE.Vector3;
const TAU = Math.PI * 2;

/** 可重現的小亂數，給場景擺設用。 */
export function seeded(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

/** 精細度。低畫質時圓的東西少切幾面、方塊不做圓角；八邊以下的形狀是刻意的造型，不動。 */
let fine = true;
export const setDetail = (v) => { fine = v; };

/** 把輪廓切細，顏色才能畫出清楚的條紋。 */
export const rows = (profile, step = 0.03) => profile.flatMap((q, k) => { if (!k) return [q]; const a = profile[k - 1], n = fine ? Math.max(1, Math.round(Math.hypot(q[0] - a[0], q[1] - a[1]) / step)) : 1; return Array.from({ length: n }, (_, j) => [a[0] + ((q[0] - a[0]) * (j + 1)) / n, a[1] + ((q[1] - a[1]) * (j + 1)) / n]); });

/** 旋轉體。profile 為 [半徑, 高] 由下往上；轉角大於 crease 時保留硬邊。 */
export function lathe(profile, seg = 12, { crease = 0.7, sx = 1, sz = 1, from = 0, to = TAU, wobble = null } = {}) {
  if (!fine && seg > 10) seg = Math.max(8, Math.round(seg * 0.6));
  const p = [], n = [], i = [];
  const N = profile.length, normals = [];
  for (let k = 0; k < N - 1; k++) {
    const dx = profile[k + 1][0] - profile[k][0], dy = profile[k + 1][1] - profile[k][1], l = Math.hypot(dx, dy) || 1;
    normals.push([dy / l, -dx / l]);
  }
  const rows = [];
  for (let k = 0; k < N; k++) {
    const a = normals[Math.max(0, k - 1)], b = normals[Math.min(N - 2, k)];
    const dot = a[0] * b[0] + a[1] * b[1];
    if (k > 0 && k < N - 1 && dot < Math.cos(crease)) rows.push([profile[k], a, false], [profile[k], b, true]);
    else { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; rows.push([profile[k], [x / l, y / l], k > 0]); }
  }
  // rows[2] 為 true 代表這一列與上一列之間有面；硬邊的第一列與下一列之間沒有面
  const full = Math.abs(to - from - TAU) < 1e-6;
  rows.forEach(([[r, y], [nr, ny]]) => {
    for (let s = 0; s <= seg; s++) {
      const a = from + ((to - from) * s) / seg, c = Math.sin(a), d = Math.cos(a);
      const w = wobble ? wobble(full && s === seg ? 0 : s / seg, y) : 1;
      p.push(c * r * sx * w, y, d * r * sz * w);
      const nx = (c * nr) / sx, nz = (d * nr) / sz, l = Math.hypot(nx, ny, nz) || 1;
      n.push(nx / l, ny / l, nz / l);
    }
  });
  const w = seg + 1;
  for (let k = 0; k < rows.length - 1; k++) {
    if (rows[k][0] === rows[k + 1][0]) continue;
    for (let s = 0; s < seg; s++) {
      const a = k * w + s, b = a + 1, c = a + w, d = c + 1;
      i.push(a, b, d, a, d, c);
    }
  }
  return { p, n, i };
}

/** 沿路徑掃出的管子。radii 可為數字或陣列；flat 可壓扁截面。 */
export function tube(points, radii, seg = 8, { flat = 1, cap = true, twist = 0 } = {}) {
  const pts = points.map((q) => (q.isVector3 ? q : new V(...q)));
  const p = [], n = [], i = [];
  const N = pts.length;
  const T = pts.map((_, k) => new V().subVectors(pts[Math.min(N - 1, k + 1)], pts[Math.max(0, k - 1)]).normalize());
  let u = new V(0, 1, 0);
  if (Math.abs(T[0].y) > 0.9) u.set(0, 0, 1);
  u.addScaledVector(T[0], -u.dot(T[0])).normalize();
  const w = new V();
  for (let k = 0; k < N; k++) {
    u.addScaledVector(T[k], -u.dot(T[k])).normalize();
    w.crossVectors(T[k], u);
    const r = Array.isArray(radii) ? radii[k] : radii;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU + twist * k, c = Math.cos(a), d = Math.sin(a) * flat;
      p.push(pts[k].x + (u.x * c + w.x * d) * r, pts[k].y + (u.y * c + w.y * d) * r, pts[k].z + (u.z * c + w.z * d) * r);
      const nn = new V().addScaledVector(u, c * flat).addScaledVector(w, d / Math.max(flat, 0.2)).normalize();
      n.push(nn.x, nn.y, nn.z);
    }
  }
  const W = seg + 1;
  for (let k = 0; k < N - 1; k++) for (let s = 0; s < seg; s++) { const a = k * W + s; i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  if (cap) {
    for (const [k, sign] of [[0, -1], [N - 1, 1]]) {
      const base = p.length / 3;
      p.push(pts[k].x, pts[k].y, pts[k].z); n.push(T[k].x * sign, T[k].y * sign, T[k].z * sign);
      for (let s = 0; s <= seg; s++) { const q = (k * W + s) * 3; p.push(p[q], p[q + 1], p[q + 2]); n.push(T[k].x * sign, T[k].y * sign, T[k].z * sign); }
      for (let s = 0; s < seg; s++) sign > 0 ? i.push(base, base + 1 + s, base + 2 + s) : i.push(base, base + 2 + s, base + 1 + s);
    }
  }
  return { p, n, i };
}

/** 圓角方塊。 */
export function box(w, h, d, r = 0.03) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  if (!fine) { const g = new THREE.BoxGeometry(w, h, d); return { p: Array.from(g.attributes.position.array), n: Array.from(g.attributes.normal.array), i: Array.from(g.index.array) }; }
  r = Math.min(r, hx, hy, hz);
  const p = [], n = [], i = [];
  const axis = [[0, 1, 2], [1, 2, 0], [2, 0, 1]], H = [hx, hy, hz];
  const g = (k) => [-H[k], -H[k] + r, H[k] - r, H[k]];
  for (const [a, b, c] of axis) for (const s of [-1, 1]) {
    const base = p.length / 3, A = g(a), B = g(b);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = [0, 0, 0]; v[a] = A[x]; v[b] = B[y]; v[c] = H[c] * s;
      const inner = v.map((q, k) => Math.max(-H[k] + r, Math.min(H[k] - r, q)));
      const dir = v.map((q, k) => q - inner[k]), l = Math.hypot(...dir) || 1;
      p.push(inner[0] + (dir[0] / l) * r, inner[1] + (dir[1] / l) * r, inner[2] + (dir[2] / l) * r);
      n.push(dir[0] / l, dir[1] / l, dir[2] / l);
    }
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      const q = base + y * 4 + x;
      if (s > 0) i.push(q, q + 1, q + 5, q, q + 5, q + 4); else i.push(q, q + 5, q + 1, q, q + 4, q + 5);
    }
  }
  return { p, n, i };
}

/** 球或橢球，可加形變函式 warp(dir) → 半徑倍率。 */
export function ball(rx, ry = rx, rz = rx, seg = 12, rings = 8, warp = null) {
  if (!fine && seg > 8) { seg = Math.max(7, Math.round(seg * 0.6)); rings = Math.max(4, Math.round(rings * 0.6)); }
  const p = [], n = [], i = [];
  for (let y = 0; y <= rings; y++) {
    const v = (y / rings) * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = ((x % seg) / seg) * TAU, d = [Math.sin(v) * Math.sin(u), -Math.cos(v), Math.sin(v) * Math.cos(u)];
      const k = warp ? warp(d) : 1;
      p.push(d[0] * rx * k, d[1] * ry * k, d[2] * rz * k);
      const nx = d[0] / rx, ny = d[1] / ry, nz = d[2] / rz, l = Math.hypot(nx, ny, nz);
      n.push(nx / l, ny / l, nz / l);
    }
  }
  const W = seg + 1;
  for (let y = 0; y < rings; y++) for (let x = 0; x < seg; x++) { const a = y * W + x; i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  const g = { p, n, i };
  return warp ? smooth(g) : g;
}

/** 有稜角的石頭：二十面體細分後用幾個平面削過。 */
export function rock(rnd, rx, ry, rz, { detail = 2, cuts = 7, rough = 0.12 } = {}) {
  const ico = new THREE.IcosahedronGeometry(1, fine ? detail : Math.min(1, detail));
  const pos = ico.attributes.position, cutsN = [];
  for (let k = 0; k < cuts; k++) cutsN.push([new V(rnd() * 2 - 1, rnd() * 1.6 - 0.5, rnd() * 2 - 1).normalize(), 0.62 + rnd() * 0.28]);
  const seen = new Map(), v = new V(), p = [];
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let q = seen.get(key);
    if (!q) {
      const o = v.clone().multiplyScalar(1 + (rnd() - 0.5) * rough);
      for (const [cn, cd] of cutsN) { const over = o.dot(cn) - cd; if (over > 0) o.addScaledVector(cn, -over * 0.92); }
      q = [o.x * rx, o.y * ry, o.z * rz]; seen.set(key, q);
    }
    p.push(...q);
  }
  return faceted({ p, i: [...Array(p.length / 3).keys()] });
}

/** 每個三角形獨立法線。 */
export function faceted(g) {
  const p = [], n = [], i = [], a = new V(), b = new V(), c = new V(), e = new V(), f = new V();
  for (let k = 0; k < g.i.length; k += 3) {
    a.fromArray(g.p, g.i[k] * 3); b.fromArray(g.p, g.i[k + 1] * 3); c.fromArray(g.p, g.i[k + 2] * 3);
    e.subVectors(b, a).cross(f.subVectors(c, a)).normalize();
    for (const q of [a, b, c]) { p.push(q.x, q.y, q.z); n.push(e.x, e.y, e.z); }
    i.push(k, k + 1, k + 2);
  }
  return { p, n, i };
}

/** 依位置合併後重算平滑法線。 */
export function smooth(g) {
  const acc = new Map(), a = new V(), b = new V(), c = new V(), e = new V(), f = new V();
  const key = (k) => `${Math.round(g.p[k * 3] * 2e3)},${Math.round(g.p[k * 3 + 1] * 2e3)},${Math.round(g.p[k * 3 + 2] * 2e3)}`;
  for (let k = 0; k < g.i.length; k += 3) {
    a.fromArray(g.p, g.i[k] * 3); b.fromArray(g.p, g.i[k + 1] * 3); c.fromArray(g.p, g.i[k + 2] * 3);
    e.subVectors(b, a).cross(f.subVectors(c, a));
    for (let q = 0; q < 3; q++) { const w = key(g.i[k + q]); const s = acc.get(w); if (s) s.add(e); else acc.set(w, e.clone()); }
  }
  g.n = [];
  for (let k = 0; k < g.p.length / 3; k++) { const s = (acc.get(key(k)) ?? new V(0, 1, 0)).clone().normalize(); g.n.push(s.x, s.y, s.z); }
  return g;
}

/** 曲面片：fn(u, v) 回傳座標；double 會補上背面。 */
export function sheet(fn, nu = 8, nv = 8, { double = true, thick = 0.004 } = {}) {
  const p = [], i = [];
  for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) p.push(...fn(x / nu, y / nv));
  const W = nu + 1;
  for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const a = y * W + x; i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  const g = smooth({ p, n: [], i });
  g.uv = [];
  for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) g.uv.push([x / nu, y / nv]);
  if (!double) return g;
  const m = p.length / 3, P = [...g.p], N = [...g.n], I = [...i];
  for (let k = 0; k < m; k++) { P.push(g.p[k * 3] - g.n[k * 3] * thick, g.p[k * 3 + 1] - g.n[k * 3 + 1] * thick, g.p[k * 3 + 2] - g.n[k * 3 + 2] * thick); N.push(-g.n[k * 3], -g.n[k * 3 + 1], -g.n[k * 3 + 2]); }
  for (let k = 0; k < i.length; k += 3) I.push(i[k] + m, i[k + 2] + m, i[k + 1] + m);
  return { p: P, n: N, i: I, uv: [...g.uv, ...g.uv] };
}

/** 單片葉子或花瓣：雙面平板，用最少的三角形。輪廓逆時針，bend 是尖端往 +z 彎的量。 */
export function card(pts, bend = 0) {
  const h = Math.max(...pts.map((q) => q[1])) || 1, m = pts.length, p = [], n = [], i = [], fan = m > 4;
  const at = ([x, y]) => [x, y, bend * Math.max(0, y / h) ** 2];
  for (const s of [1, -1]) {
    const b = p.length / 3; for (const q of pts) { p.push(...at(q)); n.push(0, -0.3 * bend * s, s); } if (fan) { p.push(0, h * 0.2, 0); n.push(0, 0, s); }
    const tri = fan ? pts.map((_, k) => [m, k, (k + 1) % m]) : pts.slice(2).map((_, k) => [0, k + 1, k + 2]);
    for (const [u, v, w] of tri) s > 0 ? i.push(b + u, b + v, b + w) : i.push(b + u, b + w, b + v);
  }
  return { p, n, i };
}
export const leafCard = (l, w, bend = 0) => card([[0, 0], [w, l * 0.42], [0, l], [-w, l * 0.42]], bend);

/** 刀劍：沿 +y 延伸，width(t)、back(t) 決定刃與背的位置，thick 為中脊厚度。 */
export function blade(length, width, thick, { back = null, bend = null, seg = 10, edge = 1 } = {}) {
  const p = [], i = [];
  const ring = (t) => {
    const y = t * length, f = width(t), b = back ? back(t) : f, k = bend ? bend(t) : 0, h = thick * (1 - t * 0.55);
    return [[k + f, y, 0], [k + (f - b) * 0.25, y, h * edge], [k - b, y, 0], [k + (f - b) * 0.25, y, -h * edge]];
  };
  for (let s = 0; s <= seg; s++) for (const q of ring(s / seg)) p.push(...q);
  for (let s = 0; s < seg; s++) for (let k = 0; k < 4; k++) { const a = s * 4 + k, b = s * 4 + ((k + 1) % 4); i.push(a, a + 4, b + 4, a, b + 4, b); }
  const e = seg * 4; i.push(e, e + 2, e + 1, e, e + 3, e + 2);
  return faceted({ p, i });
}

/** 平面輪廓擠出，邊緣帶斜角。輪廓為 [x, y] 逆時針。 */
export function plate(shape, depth, bevel = 0.02) {
  const pts = shape.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  const p = Array.from(g.attributes.position.array), n = Array.from(g.attributes.normal.array);
  return { p, n, i: g.index ? Array.from(g.index.array) : [...Array(p.length / 3).keys()] };
}

const hexCache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = hexCache.get(c);
  if (!v) { const k = new THREE.Color(c); v = [k.r, k.g, k.b]; hexCache.set(c, v); }
  return v;
}
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new V(), T = new V(), N3 = new THREE.Matrix3();

/** 合併器。mat 為 [粗糙度, 金屬度, 自發光強度]。 */
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.b = []; this.w = []; this.i = []; this.uv = null; this.stack = [new THREE.Matrix4()]; this.bones = false; }

  push(at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    M.compose(T.fromArray(at), Q.setFromEuler(E.set(rot[0], rot[1], rot[2], 'YXZ')), S.fromArray(s));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(M));
    return this;
  }
  pop() { this.stack.pop(); return this; }

  /**
   * @param {{p:number[], n:number[], i:number[]}} g
   * color 可為色碼、[r,g,b] 或函式 (x, y, z, nx, ny, nz) → [r,g,b]（在局部座標取樣）
   * bone 可為數字或函式 (x, y, z) → [[骨, 權重], ...]
   */
  add(g, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color = '#888', mat = [0.8, 0, 0], bone = 0, uv = null } = {}) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    M.compose(T.fromArray(at), Q.setFromEuler(E.set(rot[0], rot[1], rot[2], 'YXZ')), S.fromArray(s)).premultiply(this.stack[this.stack.length - 1]);
    N3.getNormalMatrix(M);
    const flip = M.determinant() < 0;
    const base = this.p.length / 3, v = new V(), k = new V();
    const fixed = typeof color === 'function' ? null : rgb(color);
    for (let q = 0; q < g.p.length; q += 3) {
      const x = g.p[q], y = g.p[q + 1], z = g.p[q + 2];
      v.set(x, y, z).applyMatrix4(M); k.set(g.n[q], g.n[q + 1], g.n[q + 2]).applyMatrix3(N3).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(k.x, k.y, k.z);
      const c = fixed ?? rgb(color(x, y, z, g.n[q], g.n[q + 1], g.n[q + 2]));
      this.c.push(c[0], c[1], c[2]);
      const mm = typeof mat === 'function' ? mat(x, y, z) : mat;
      this.m.push(mm[0], mm[1], mm[2]);
      const bw = typeof bone === 'function' ? bone(v.x, v.y, v.z) : [[bone, 1]];
      if (uv) { this.uv ??= []; this.uv.push(...uv[q / 3]); }
      for (let j = 0; j < 4; j++) { this.b.push(bw[j]?.[0] ?? 0); this.w.push(bw[j]?.[1] ?? 0); }
    }
    for (let q = 0; q < g.i.length; q += 3) flip ? this.i.push(base + g.i[q], base + g.i[q + 2], base + g.i[q + 1]) : this.i.push(base + g.i[q], base + g.i[q + 1], base + g.i[q + 2]);
    return this;
  }

  build({ skin = false } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.b, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.w, 4)); }
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
  get size() { return this.p.length / 3; }
}
