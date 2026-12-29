// 幾何產生器。所有模型都用這裡的基本形狀拼出來，顏色與材質直接寫進頂點。
import { TAU, clamp, v3 } from './math.js';

const HEX = new Map();
export function rgb(hex) {
  let c = HEX.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; HEX.set(hex, c); }
  return c;
}
const hx = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
export function shade(hex, k) { // k>0 變亮，k<0 變暗
  const c = rgb(hex), t = k > 0 ? 255 : 0, a = Math.abs(k);
  return '#' + c.map((v) => hx(v + (t - v) * a)).join('');
}
export function mixHex(a, b, t) { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => hx(v + (y[i] - v) * t)).join(''); }

// 材質：gloss 光澤、metal 金屬、wave 會被風吹動的程度、flat 不受光照
export const MAT = {
  paint: { gloss: 0.72, metal: 0 }, matte: { gloss: 0.18, metal: 0 }, steel: { gloss: 0.7, metal: 1 }, dark: { gloss: 0.45, metal: 0.35 },
  rubber: { gloss: 0.12, metal: 0 }, glass: { gloss: 1, metal: 0.15 }, chrome: { gloss: 0.95, metal: 1 }, cloth: { gloss: 0.05, metal: 0 }, flat: { gloss: 0, metal: 0, flat: 1 }, cloud: { gloss: 0, metal: 0, flat: 0.62 },
};

// ---------- 基本形狀：回傳 { p, n, uv, i } ----------
const prim = () => ({ p: [], n: [], uv: [], i: [] });
function quad(o, a, b, c, d) { o.i.push(a, b, c, a, c, d); }

export function box(w, h, d, r = 0.04, seg = 3) {
  const o = prim(), H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0], H[1], H[2]);
  const line = (half) => {
    if (r <= 0.0001) return [-half, half];
    const a = [];
    for (let i = 0; i <= seg; i++) a.push(-half + r - r * Math.tan((Math.PI / 4) * (1 - i / seg)));
    return a.concat(a.map((x) => -x).reverse());
  };
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1], [0, 2, 1, 1], [0, 2, 1, -1]];
  for (const [u, v, k, s] of faces) {
    const U = line(H[u]), V = line(H[v]), base = o.p.length / 3;
    for (const y of V) for (const x of U) {
      const q = [0, 0, 0]; q[u] = x; q[v] = y; q[k] = s * H[k];
      const inn = q.map((c, j) => clamp(c, -(H[j] - r), H[j] - r));
      let n = [0, 0, 0]; n[k] = s;
      if (r > 0.0001) { n = v3.norm(v3.sub(q, inn)); for (let j = 0; j < 3; j++) q[j] = inn[j] + n[j] * r; }
      o.p.push(...q); o.n.push(...n); o.uv.push(x / w + 0.5, y / h + 0.5);
    }
    const flip = (k === 2 ? s : k === 0 ? -s : -s) > 0, W = U.length;
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i, b = a + 1, c = b + W, e = a + W;
      if (flip) quad(o, a, b, c, e); else quad(o, a, e, c, b);
    }
  }
  return o;
}

// 旋轉體。profile：[半徑, 高度] 由下到上；相鄰兩段夾角小於 smoothDeg 就做平滑
export function lathe(profile, seg = 24, smoothDeg = 38, arc = TAU) {
  const o = prim(), N = profile.length - 1, nrm = [];
  for (let k = 0; k < N; k++) { const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1; nrm.push([(y1 - y0) / l, -(r1 - r0) / l]); }
  const cosT = Math.cos((smoothDeg * Math.PI) / 180);
  const blend = (a, b) => { if (!b || a[0] * b[0] + a[1] * b[1] < cosT) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let k = 0; k < N; k++) {
    if (profile[k][0] === profile[k + 1][0] && profile[k][1] === profile[k + 1][1]) continue;
    const lo = blend(nrm[k], nrm[k - 1]), hi = blend(nrm[k], nrm[k + 1]), base = o.p.length / 3;
    for (const [pt, n, v] of [[profile[k], lo, 0], [profile[k + 1], hi, 1]]) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * arc, c = Math.cos(a), s = Math.sin(a);
      o.p.push(pt[0] * c, pt[1], pt[0] * s); o.n.push(n[0] * c, n[1], n[0] * s); o.uv.push(i / seg, v);
    }
    for (let i = 0; i < seg; i++) quad(o, base + i, base + i + seg + 1, base + i + seg + 2, base + i + 1);
  }
  return o;
}
// 圓柱（中心在原點，沿 Y 軸），b 是倒角
export const cyl = (r0, r1, h, seg = 24, b = 0.02) => {
  const y = h / 2, b0 = Math.min(b, r0, y), b1 = Math.min(b, r1, y);
  return lathe([[0, -y], [Math.max(0, r0 - b0), -y], [r0, -y + b0], [r1, y - b1], [Math.max(0, r1 - b1), y], [0, y]], seg, 50);
};
export function sphere(r, seg = 20, from = 0, to = 1) {
  const n = Math.max(4, Math.round((seg / 2) * (to - from))), pf = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI * (from + ((to - from) * i) / n); pf.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  return lathe(pf, seg, 80);
}
export function capsule(r, h, seg = 16) {
  const pf = [], n = Math.round(seg / 3);
  for (let i = 0; i <= n; i++) { const a = (Math.PI / 2) * (i / n); pf.push([Math.sin(a) * r, -h / 2 - Math.cos(a) * r]); }
  for (let i = n; i >= 0; i--) { const a = (Math.PI / 2) * (i / n); pf.push([Math.sin(a) * r, h / 2 + Math.cos(a) * r]); }
  return lathe(pf, seg, 80);
}
export function torus(R, r, seg = 28, tube = 10, arc = TAU) {
  const o = prim();
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * arc, c = Math.cos(a), s = Math.sin(a);
    for (let j = 0; j <= tube; j++) { const b = (j / tube) * TAU, cb = Math.cos(b), sb = Math.sin(b); o.p.push((R + r * cb) * c, r * sb, (R + r * cb) * s); o.n.push(cb * c, sb, cb * s); o.uv.push(i / seg, j / tube); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) { const a = i * (tube + 1) + j; quad(o, a, a + 1, a + tube + 2, a + tube + 1); }
  return o;
}

// 耳切法三角化（簡單多邊形）
function triangulate(pts) {
  const n = pts.length, idx = [...Array(n).keys()], out = [];
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) idx.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
      if (cr(a, b, c) <= 1e-9) continue;
      if (idx.some((k) => k !== ia && k !== ib && k !== ic && cr(a, b, pts[k]) >= 0 && cr(b, c, pts[k]) >= 0 && cr(c, a, pts[k]) >= 0)) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(...idx);
  return { tri: out, ccw: area > 0 };
}
// 把 XY 平面的多邊形沿 Z 軸拉出厚度，邊緣倒角
export function extrude(points, depth, bevel = 0.02) {
  const o = prim(), n = points.length, { tri, ccw } = triangulate(points), pts = ccw ? points : points.slice().reverse();
  const map = ccw ? (k) => k : (k) => n - 1 - k, z = depth / 2;
  const nr = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const inset = pts.map((p, i) => { const a = nr[(i + n - 1) % n], b = nr[i], x = a[0] + b[0], y = a[1] + b[1], d = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] - (x / d) * bevel, p[1] - (y / d) * bevel]; });
  let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9; for (const p of pts) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
  for (const s of [1, -1]) {
    const base = o.p.length / 3;
    for (const p of inset) { o.p.push(p[0], p[1], s * z); o.n.push(0, 0, s); o.uv.push((p[0] - mnx) / (mxx - mnx), (p[1] - mny) / (mxy - mny)); }
    for (let k = 0; k < tri.length; k += 3) { const [a, b, c] = [map(tri[k]), map(tri[k + 1]), map(tri[k + 2])]; const t = ccw ? [a, b, c] : [c, b, a]; const f = s > 0 ? t : [t[2], t[1], t[0]]; o.i.push(base + f[0], base + f[1], base + f[2]); }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, N = nr[i];
    const rows = [[inset[i], inset[j], z], [pts[i], pts[j], z - bevel], [pts[i], pts[j], -z + bevel], [inset[i], inset[j], -z]];
    const ns = [[N[0] * 0.7, N[1] * 0.7, 0.7], [N[0], N[1], 0], [N[0] * 0.7, N[1] * 0.7, -0.7]];
    for (let k = 0; k < 3; k++) { const base = o.p.length / 3; for (const r of [rows[k], rows[k + 1]]) for (const p of [r[0], r[1]]) { o.p.push(p[0], p[1], r[2]); o.n.push(...ns[k]); o.uv.push(0, 0); } o.i.push(base, base + 2, base + 3, base, base + 3, base + 1); }
  }
  return o;
}
export const ngon = (n, r, rot = 0) => [...Array(n)].map((_, i) => [Math.cos(rot + (i / n) * TAU) * r, Math.sin(rot + (i / n) * TAU) * r]);
export function gearShape(R, teeth, depth, slope = 0.25) {
  const a = [];
  for (let i = 0; i < teeth; i++) { const t = (i / teeth) * TAU, w = TAU / teeth;
    for (const [k, r] of [[0, R - depth], [slope, R], [0.5, R], [0.5 + slope, R - depth]]) a.push([Math.cos(t + k * w) * r, Math.sin(t + k * w) * r]); }
  return a;
}
export function sawShape(R, teeth, depth) {
  const a = [];
  for (let i = 0; i < teeth; i++) { const t = (i / teeth) * TAU, w = TAU / teeth; a.push([Math.cos(t) * (R - depth), Math.sin(t) * (R - depth)], [Math.cos(t + w * 0.75) * R, Math.sin(t + w * 0.75) * R]); }
  return a;
}
// 沿路徑的管子
export function tube(path, r, seg = 10, steps = 6) {
  const o = prim(), pts = [], P = (i) => path[clamp(i, 0, path.length - 1)];
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < steps; k++) {
    const t = k / steps, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    pts.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  pts.push(path[path.length - 1]);
  let ref = [0.13, 0.98, 0.21];
  pts.forEach((p, i) => {
    const t = v3.norm(v3.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
    const x = v3.norm(v3.cross(ref, t)), y = v3.cross(t, x); ref = y;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, n = v3.add(v3.mul(x, Math.cos(a)), v3.mul(y, Math.sin(a))); o.p.push(...v3.add(p, v3.mul(n, r))); o.n.push(...n); o.uv.push(j / seg, i / pts.length); }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j; quad(o, a, a + 1, a + seg + 2, a + seg + 1); }
  return o;
}
export function plane(w, h) {
  return { p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uv: [0, 0, 1, 0, 1, 1, 0, 1], i: [0, 1, 2, 0, 2, 3] };
}
// 螺旋鑽頭：沿 Y 軸，尖端朝 -Y
export function drillBit(r, h, turns = 2.6, seg = 28, rows = 40) {
  const o = prim(), at = (u, a) => { const y = -u * h, rr = r * (1 - u) ** 0.86, groove = 0.80 + 0.20 * Math.sin(2 * a + u * turns * TAU * 2) ; return [Math.cos(a) * rr * groove, y, Math.sin(a) * rr * groove]; };
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const u = i / rows, a = (j / seg) * TAU, p = at(u, a), e = 0.01, du = v3.sub(at(Math.min(1, u + e), a), at(Math.max(0, u - e), a)), da = v3.sub(at(u, a + e), at(u, a - e));
    let n = v3.cross(da, du); n = v3.len(n) < 1e-9 ? [0, -1, 0] : v3.norm(n); if (n[0] * p[0] + n[2] * p[2] < 0) n = v3.mul(n, -1);
    o.p.push(...p); o.n.push(...n); o.uv.push(j / seg, u);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j; quad(o, a, a + 1, a + seg + 2, a + seg + 1); }
  return o;
}

// ---------- 累積器 ----------
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.i = []; }
  // o：{ color, mat, at, rot, scale, wave, decal:[u0,v0,u1,v1], uvAll }
  put(q, o = {}) {
    const base = this.p.length / 3, c = rgb(o.color || '#ffffff'), mt = { ...(MAT[o.mat || 'paint']) };
    const at = o.at || [0, 0, 0], r = o.rot || [0, 0, 0], s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
    const cx = Math.cos(r[0]), nx = Math.sin(r[0]), cy = Math.cos(r[1]), ny = Math.sin(r[1]), cz = Math.cos(r[2]), nz = Math.sin(r[2]);
    const R = [cy * cz + ny * nx * nz, cx * nz, -ny * cz + cy * nx * nz, -cy * nz + ny * nx * cz, cx * cz, ny * nz + cy * nx * cz, ny * cx, -nx, cy * cx];
    const flip = s[0] * s[1] * s[2] < 0, d = o.decal;
    for (let k = 0; k < q.p.length; k += 3) {
      const x = q.p[k] * s[0], y = q.p[k + 1] * s[1], z = q.p[k + 2] * s[2];
      this.p.push(R[0] * x + R[3] * y + R[6] * z + at[0], R[1] * x + R[4] * y + R[7] * z + at[1], R[2] * x + R[5] * y + R[8] * z + at[2]);
      let a = q.n[k] / s[0], b = q.n[k + 1] / s[1], e = q.n[k + 2] / s[2]; const l = Math.hypot(a, b, e) || 1; a /= l; b /= l; e /= l;
      this.n.push(R[0] * a + R[3] * b + R[6] * e, R[1] * a + R[4] * b + R[7] * e, R[2] * a + R[5] * b + R[8] * e);
      const u = q.uv[(k / 3) * 2], v = q.uv[(k / 3) * 2 + 1];
      const w = o.wave ? (typeof o.wave === 'function' ? o.wave(q.p[k], q.p[k + 1], q.p[k + 2]) : o.wave) : 0;
      this.c.push(c[0], c[1], c[2], mt.metal * 255);
      this.m.push(mt.gloss * 255, clamp(w) * 255, d ? 255 : 0, (mt.flat || 0) * 255);
      if (d) this.uv.push(d[0] + (d[2] - d[0]) * u, d[1] + (d[3] - d[1]) * (1 - v)); else this.uv.push(0, 0);
    }
    for (let k = 0; k < q.i.length; k += 3) { const [a, b, e] = [q.i[k] + base, q.i[k + 1] + base, q.i[k + 2] + base]; if (flip) this.i.push(a, e, b); else this.i.push(a, b, e); }
    return this;
  }
  // 左右對稱各放一個
  pair(q, o) { this.put(q, o); const at = o.at || [0, 0, 0], r = o.rot || [0, 0, 0]; const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale; return this.put(q, { ...o, at: [-at[0], at[1], at[2]], rot: [r[0], -r[1], -r[2]], scale: [-s[0], s[1], s[2]] }); }
}
