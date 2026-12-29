// 船上和沙漠裡的東西：罐蟹、禿鷲、沙鬣、沙捲、裝卸機、櫃蟹、叼寶狐。模型與動作都用程式算。
import * as THREE from './three.js';
import { ball, blade, box, lathe, mixc, plate, rows, seeded, sheet, tube } from './geo.js';
import { Rig, aimHand, clamp01, damp, lerp, reach, smooth01 } from './rig.js';
import { uber } from './materials.js';
import { CAN_COLORS, container } from './props.js';

const V = THREE.Vector3;
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const cache = new Map();
const rigOf = (key, make) => { let r = cache.get(key); if (!r) cache.set(key, (r = make())); return r; };
const SHELL = [0.5, 0.05, 0], FUR = [0.95, 0, 0], PAINT = [0.5, 0.15, 0], STEEL = [0.4, 0.65, 0], DARK = '#1d2026', HALF = Math.PI / 2;
/** 把 props.js 的東西掛到某根骨頭上。 */
const onBone = (r, bone, fn) => { r.geo.push(r.rest[bone]); const g = Object.create(r.geo); g.add = (s, o = {}) => { r.geo.add(s, { ...o, bone: r.index[bone] }); return g; }; fn(g); r.geo.pop(); };
const eye = (r, bone, at, s = 1) => { r.on(bone, ball(0.05 * s, 0.05 * s, 0.05 * s, 9, 7), { at, color: '#15171c', mat: [0.12, 0.1, 0] }); r.on(bone, ball(0.017 * s, 0.017 * s, 0.012 * s, 6, 4), { at: [at[0] + 0.016 * s, at[1] + 0.028 * s, at[2] + 0.036 * s], color: '#ffffff', mat: [0.3, 0, 0.3] }); };
/** 一隻螯：手臂、掌、上下兩指。 */
function claw(r, s, U, C, J, k, c, c2) {
  r.on(U, tube([[0, 0, 0], [0.1 * s * k, 0.05 * k, 0.1 * k], [0.06 * s * k, 0.02 * k, 0.26 * k]], [0.06 * k, 0.07 * k, 0.055 * k], 8), { color: c2, mat: SHELL });
  r.on(C, ball(0.15 * k, 0.115 * k, 0.17 * k, 12, 8), { at: [0, 0, 0.1 * k], color: (x, y) => mixc(c2, c, ss(-0.1 * k, 0.06 * k, y)), mat: SHELL });
  r.on(C, tube([[0.05 * s * k, 0, 0.2 * k], [0.09 * s * k, 0, 0.32 * k], [0.01 * s * k, 0, 0.45 * k]], [0.075 * k, 0.055 * k, 0.012 * k], 7), { color: (x, y, z) => mixc(c, '#fff0d8', ss(0.3 * k, 0.45 * k, z)), mat: SHELL });
  r.on(J, tube([[0, 0, 0], [-0.05 * s * k, 0, 0.13 * k], [0.035 * s * k, 0, 0.27 * k]], [0.06 * k, 0.045 * k, 0.01 * k], 7), { color: (x, y, z) => mixc(c, '#fff0d8', ss(0.13 * k, 0.27 * k, z)), mat: SHELL });
}

// ───────────── 罐蟹：拿空罐頭當殼，菁英背的是油桶 ─────────────
function crabRig(elite, tone = 0) {
  const B = { root: [null, 0, 0, 0], can: ['root', 0, 0.44, -0.12], body: ['root', 0, 0.27, 0.12], armR: ['body', -0.24, 0.02, 0.1], clawR: ['armR', -0.08, 0.02, 0.26], jawR: ['clawR', 0.04, 0, 0.2], armL: ['body', 0.24, 0.02, 0.1], clawL: ['armL', 0.08, 0.02, 0.26], jawL: ['clawL', -0.04, 0, 0.2] };
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = i >> 1; B[`leg${i}`] = ['body', 0.22 * s, -0.04, 0.02 - k * 0.15]; }
  const r = new Rig(B), c = elite ? '#d63a28' : '#ee6a2c', c2 = elite ? '#8a1f1c' : '#b8401c', pale = '#ffd9a8', label = elite ? '#f4b61e' : ['#1f9fb0', '#e0342a', '#3f9a4a'][tone % 3];
  if (elite) { // 油桶
    r.on('can', lathe(rows([[0, -0.44], [0.3, -0.44], [0.32, -0.41], [0.31, -0.38], [0.31, -0.16], [0.335, -0.14], [0.31, -0.12], [0.31, 0.12], [0.335, 0.14], [0.31, 0.16], [0.31, 0.38], [0.32, 0.41], [0.3, 0.44], [0, 0.44]], 0.034), 40, { crease: 0.5 }), { rot: [0, 0, HALF], color: (x, y, z) => (Math.abs(y) < 0.115 ? (Math.sin((y * 1.2 + Math.atan2(x, z) * 0.31) * 26) > 0 ? '#26262a' : '#f4b61e') : '#c8301f'), mat: [0.5, 0.25, 0] });
    for (const s of [-1, 1]) r.on('can', lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0, 0.03]], 10), { at: [0.44 * s, 0.16, 0.08], rot: [0, 0, -HALF * s], color: '#c3ccd2', mat: STEEL });
  } else { // 罐頭：兩端是銀色的邊，中間一圈標籤
    r.on('can', lathe(rows([[0, -0.34], [0.27, -0.34], [0.3, -0.35], [0.3, -0.32], [0.285, -0.3], [0.285, 0.3], [0.3, 0.32], [0.3, 0.35], [0.27, 0.34], [0, 0.34]], 0.034), 28, { crease: 0.5, wobble: (u, y) => 1 - 0.035 * Math.exp(-(((u - 0.62) * 9) ** 2)) * (Math.abs(y) < 0.28 ? 1 : 0) }), { rot: [0, 0, HALF], color: (x, y, z) => (Math.abs(y) < 0.235 ? (Math.abs(y) > 0.2 ? '#fbf3e0' : Math.cos(Math.atan2(x, z) * 2 + 0.8) > 0.72 && Math.abs(y) < 0.13 ? '#fbf3e0' : label) : '#c9d2d6'), mat: (x, y) => (Math.abs(y) < 0.235 ? [0.6, 0, 0] : STEEL) });
    r.on('can', lathe([[0, 0], [0.24, 0], [0.24, 0.015], [0, 0.015]], 16), { at: [-0.46, 0.17, 0.02], rot: [0, 0, 1.0], color: '#dfe6e9', mat: STEEL });
  }
  r.on('body', ball(0.27, 0.17, 0.25, 16, 10), { color: (x, y) => mixc(pale, c, ss(-0.08, 0.04, y)), mat: SHELL }); r.on('body', ball(0.15, 0.09, 0.09, 10, 7), { at: [0, -0.05, 0.2], color: pale, mat: SHELL });
  for (const s of [-1, 1]) { r.on('body', tube([[0.08 * s, 0.1, 0.16], [0.1 * s, 0.26, 0.23]], [0.028, 0.022], 6), { color: c, mat: SHELL }); eye(r, 'body', [0.1 * s, 0.29, 0.24], 1.25); r.on('body', ball(0.024, 0.02, 0.02, 6, 4), { at: [0.17 * s, 0.1, 0.12], color: pale, mat: SHELL }); claw(r, s, s < 0 ? 'armR' : 'armL', s < 0 ? 'clawR' : 'clawL', s < 0 ? 'jawR' : 'jawL', s > 0 ? 1.18 : 0.92, c, c2); }
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = (i >> 1) - 1; r.on(`leg${i}`, tube([[0, 0, 0], [0.18 * s, 0.12, -k * 0.06], [0.32 * s, -0.06, -k * 0.12], [0.37 * s, -0.23, -k * 0.15]], [0.042, 0.04, 0.03, 0.008], 6), { color: (x, y) => mixc(c2, c, ss(-0.2, 0.1, y)), mat: SHELL }); }
  if (elite) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) r.on('body', tube([[0.16 * s, 0.1, 0.05 - k * 0.12], [0.23 * s, 0.24, 0.05 - k * 0.12]], [0.04, 0.004], 6), { color: '#fff0d8', mat: SHELL });
  return r;
}

// ───────────── 禿鷲 ─────────────
function vultureRig(elite) {
  const B = { root: [null, 0, 0, 0], body: ['root', 0, 1.15, 0], neck: ['body', 0, 0.05, 0.22], head: ['neck', 0, 0.1, 0.15], tail: ['body', 0, 0.02, -0.26], wL: ['body', 0.1, 0.08, 0.06], wR: ['body', -0.1, 0.08, 0.06], wL2: ['wL', 0.42, 0, 0], wR2: ['wR', -0.42, 0, 0] };
  const r = new Rig(B), D = elite ? '#2a2f3c' : '#4a2f26', M = elite ? '#56607a' : '#855a3c', P = '#fbf0dc', H = elite ? '#d8402f' : '#f0897a';
  r.on('body', ball(0.17, 0.15, 0.32, 14, 9), { color: (x, y, z) => mixc(D, M, ss(-0.1, 0.16, y) * 0.8), mat: FUR }); r.on('body', lathe([[0.06, -0.05], [0.17, -0.04], [0.19, 0.03], [0.12, 0.1], [0.05, 0.1]], 14, { wobble: (u) => 1 + 0.1 * Math.sin(u * 6.283 * 9) }), { at: [0, 0.06, 0.22], rot: [1.0, 0, 0], color: P, mat: FUR });
  r.on('neck', tube([[0, 0, -0.02], [0, 0.07, 0.05], [0, 0.1, 0.15]], [0.062, 0.05, 0.05], 9), { color: H, mat: [0.7, 0, 0] }); r.on('head', ball(0.085, 0.08, 0.1, 12, 8), { at: [0, 0, 0.02], color: H, mat: [0.7, 0, 0] });
  r.on('head', tube([[0, 0.0, 0.08], [0, 0.0, 0.19], [0, -0.05, 0.25], [0, -0.1, 0.24]], [0.052, 0.042, 0.026, 0.006], 8), { color: (x, y, z) => (z > 0.19 ? '#3a2f2a' : '#f4c040'), mat: SHELL }); for (const s of [-1, 1]) { eye(r, 'head', [0.068 * s, 0.03, 0.055], 0.62); r.on('head', box(0.05, 0.016, 0.06, 0.005), { at: [0.066 * s, 0.062, 0.055], rot: [0.25, 0, -0.3 * s], color: mixc(H, '#5a1f1c', 0.5), mat: FUR }); }
  if (elite) { r.on('head', plate([[-0.045, 0.04], [0.045, 0.045], [0.03, -0.045], [-0.03, -0.045]], 0.02, 0.006), { at: [0.078, 0.028, 0.062], rot: [0, 1.0, 0], color: '#15171c', mat: FUR }); r.on('head', lathe([[0.09, -0.008], [0.1, 0], [0.09, 0.008]], 14), { at: [0, 0.03, 0.02], rot: [0.5, 0, 0.35], color: '#15171c', mat: FUR }); }
  for (const s of [-1, 1]) {
    const col = (x, y, z) => { const q = z - 0.12; return q > -0.06 ? M : q > -0.15 ? mixc(M, P, 0.55) : D; };
    r.on(s > 0 ? 'wL' : 'wR', sheet((u, v) => [u * 0.46, 0.012 * Math.sin(v * 3), 0.13 + u * 0.05 - v * (0.36 + 0.06 * u) - (v > 0.9 ? 0.03 * Math.abs(Math.sin(u * 11)) : 0)], 12, 6, { thick: 0.024 }), { scale: [s, 1, 1], color: col, mat: FUR });
    r.on(s > 0 ? 'wL2' : 'wR2', sheet((u, v) => [u * 0.42, 0.012 * Math.sin(v * 3), 0.18 + u * 0.02 - u * u * 0.1 - v * 0.4 * (1 - u * 0.62)], 10, 5, { thick: 0.02 }), { scale: [s, 1, 1], color: col, mat: FUR });
    for (let k = 0; k < 6; k++) { const a = 0.05 + k * 0.33, x = 0.42 - k * 0.055, z = 0.06 - k * 0.055; r.on(s > 0 ? 'wL2' : 'wR2', plate([[-0.034, 0], [0.034, 0], [0.042, 0.24], [0.012, 0.36 - k * 0.022], [-0.026, 0.27]], 0.012, 0.003), { at: [x * s, 0, z], rot: [-HALF, s * -(HALF + a * 0.75) + (s > 0 ? 0 : 0), 0], color: elite && k < 2 ? '#e0342a' : D, mat: FUR }); }
    r.on('body', tube([[0.07 * s, -0.1, -0.08], [0.08 * s, -0.22, -0.04]], [0.045, 0.02], 7), { color: M, mat: FUR }); for (let k = -1; k <= 1; k++) r.on('body', tube([[0.08 * s, -0.22, -0.04], [0.08 * s + k * 0.035, -0.28, 0.02]], [0.016, 0.005], 5), { color: '#f4c040', mat: SHELL });
  }
  for (let k = -2; k <= 2; k++) r.on('tail', plate([[-0.03, 0], [0.03, 0], [0.045, -0.26], [-0.045, -0.26]], 0.012, 0.003), { rot: [-HALF, k * 0.2 + Math.PI, 0], scale: [1, -1, 1], color: k % 2 ? M : D, mat: FUR });
  return r;
}

// ───────────── 四條腿的：沙鬣、叼寶狐 ─────────────
function hyenaRig(elite) {
  const B = {
    root: [null, 0, 0, 0], body: ['root', 0, 0.66, 0], chest: ['body', 0, 0.04, 0.26], hip: ['body', 0, -0.05, -0.3], neck: ['chest', 0, 0.1, 0.12], head: ['neck', 0, 0.16, 0.22], jaw: ['head', 0, -0.06, 0.05],
    tail1: ['hip', 0, 0.06, -0.12], tail2: ['tail1', 0, 0, -0.18], fr: ['chest', -0.14, -0.06, 0.02], fr2: ['fr', 0, -0.3, 0], fl: ['chest', 0.14, -0.06, 0.02], fl2: ['fl', 0, -0.3, 0], br: ['hip', -0.13, 0.03, 0], br2: ['br', 0, -0.3, -0.05], bl: ['hip', 0.13, 0.03, 0], bl2: ['bl', 0, -0.3, -0.05],
  };
  const r = new Rig(B), rnd = seeded(elite ? 9 : 5), C = elite ? '#8a4a38' : '#b98a62', D = elite ? '#2a1a1c' : '#3c2a26', L = '#f0d6ac';
  const fur = (x, y, z) => (Math.sin(z * 31 + Math.sin(x * 9 + y * 14) * 1.6) > 0.62 && y > -0.12 ? D : mixc(L, C, ss(-0.16, 0.0, y)));
  r.on('body', tube([[0, -0.05, -0.42], [0, -0.03, -0.3], [0, 0.0, -0.05], [0, 0.05, 0.2], [0, 0.08, 0.38]], [0.11, 0.165, 0.18, 0.235, 0.15], 12), { color: fur, mat: FUR, bone: (x, y, z) => { const t = ss(-0.2, 0.18, z); return [[r.index.hip, 1 - t], [r.index.chest, t]]; } });
  r.on('neck', tube([[0, -0.08, -0.06], [0, 0.07, 0.1], [0, 0.15, 0.22]], [0.2, 0.16, 0.13], 10), { color: (x, y) => mixc(L, C, ss(-0.12, 0.05, y)), mat: FUR }); r.on('head', ball(0.145, 0.13, 0.15, 12, 9), { at: [0, 0.01, 0.02], color: (x, y) => mixc(L, C, ss(-0.1, 0.02, y)), mat: FUR });
  r.on('head', tube([[0, -0.01, 0.1], [0, -0.03, 0.22], [0, -0.035, 0.29]], [0.095, 0.075, 0.06], 9), { color: (x, y, z) => (z > 0.24 ? '#17120f' : mixc(D, C, 0.35)), mat: FUR }); r.on('jaw', tube([[0, 0, 0.0], [0, -0.02, 0.13], [0, -0.01, 0.22]], [0.075, 0.056, 0.03], 8), { color: D, mat: FUR });
  for (const s of [-1, 1]) { r.on('head', ball(0.07, 0.085, 0.03, 10, 7), { at: [0.12 * s, 0.13, -0.02], rot: [-0.2, 0.3 * s, -0.35 * s], color: (x, y, z) => (z > 0.012 ? '#e8a88a' : D), mat: FUR }); eye(r, 'head', [0.085 * s, 0.05, 0.115], 0.72); r.on('head', box(0.075, 0.02, 0.05, 0.006), { at: [0.08 * s, 0.092, 0.115], rot: [0.2, 0, -0.42 * s], color: D, mat: FUR }); for (let k = 0; k < 3; k++) r.on('jaw', blade(0.055, (t) => 0.014 * (1 - t), 0.012, { seg: 2 }), { at: [0.042 * s, 0.014, 0.08 + k * 0.05], color: '#fffaf0', mat: SHELL }); }
  for (let k = 0; k < (elite ? 26 : 18); k++) { const z = 0.3 - (k / 18) * 0.62, l = (0.14 + rnd() * 0.08) * (elite ? 1.4 : 1), x = (rnd() - 0.5) * 0.07, nk = z > 0.02; r.on(nk ? 'neck' : 'chest', tube([[x, nk ? 0.1 + (z - 0.02) * 0.5 : 0.17, nk ? z - 0.14 : z - 0.02], [x * 1.4, (nk ? 0.1 + (z - 0.02) * 0.5 : 0.17) + l, (nk ? z - 0.14 : z - 0.02) - 0.08]], [0.04, 0.003], 5, { flat: 0.5 }), { color: k % 4 === 0 ? C : D, mat: FUR }); }
  r.on('tail1', tube([[0, 0, 0.06], [0, -0.02, -0.1], [0, -0.06, -0.18]], [0.05, 0.05, 0.05], 7), { color: C, mat: FUR }); r.on('tail2', tube([[0, 0, 0.02], [0, -0.06, -0.1], [0, -0.12, -0.18]], [0.05, 0.075, 0.004], 7), { color: D, mat: FUR });
  for (const [a, b, back] of [['fr', 'fr2', 0], ['fl', 'fl2', 0], ['br', 'br2', 1], ['bl', 'bl2', 1]]) { r.on(a, tube([[0, 0.05, back ? 0.02 : 0], [0, -0.14, back ? 0.03 : 0.01], [0, -0.3, back ? -0.05 : 0]], [0.1, back ? 0.09 : 0.075, 0.05], 8), { color: (x, y) => (Math.sin(y * 42) > 0.55 ? D : C), mat: FUR }); r.on(b, tube([[0, 0.01, 0], [0, -0.16, back ? 0.05 : 0.0], [0, -0.29, back ? 0.05 : 0.02]], [0.05, 0.038, 0.042], 7), { color: D, mat: FUR }); r.on(b, ball(0.055, 0.035, 0.075, 8, 5), { at: [0, -0.3, back ? 0.075 : 0.045], color: DARK, mat: FUR }); }
  if (elite) { r.on('neck', lathe([[0.17, -0.05], [0.205, -0.03], [0.205, 0.03], [0.17, 0.05]], 16), { at: [0, 0.03, 0.05], rot: [0.95, 0, 0], color: '#c3ccd2', mat: STEEL }); for (let k = 0; k < 7; k++) { const a = k * 0.9; r.on('neck', tube([[Math.sin(a) * 0.19, 0.03 + Math.cos(a) * 0.12, 0.05 + Math.cos(a) * -0.14], [Math.sin(a) * 0.28, 0.03 + Math.cos(a) * 0.19, 0.05 + Math.cos(a) * -0.2]], [0.03, 0.003], 5), { color: '#f4b61e', mat: PAINT }); } }
  return r;
}
/** 叼寶狐：耳朵比臉大，嘴裡叼著一大包。 */
function fennecRig() {
  const B = {
    root: [null, 0, 0, 0], body: ['root', 0, 0.5, 0], chest: ['body', 0, 0.02, 0.2], hip: ['body', 0, 0, -0.22], neck: ['chest', 0, 0.09, 0.1], head: ['neck', 0, 0.14, 0.12], jaw: ['head', 0, -0.05, 0.12], tail1: ['hip', 0, 0.05, -0.1], tail2: ['tail1', 0, 0.02, -0.26],
    fr: ['chest', -0.09, -0.04, 0.02], fr2: ['fr', 0, -0.22, 0], fl: ['chest', 0.09, -0.04, 0.02], fl2: ['fl', 0, -0.22, 0], br: ['hip', -0.09, -0.01, 0], br2: ['br', 0, -0.22, -0.04], bl: ['hip', 0.09, -0.01, 0], bl2: ['bl', 0, -0.22, -0.04],
  };
  const r = new Rig(B), C = '#f08a34', L = '#fff4e0', D = '#5a2f1c', fur = (x, y) => mixc(L, C, ss(-0.1, -0.01, y));
  r.on('body', tube([[0, 0, -0.3], [0, 0.01, -0.2], [0, 0.0, 0], [0, 0.03, 0.16], [0, 0.05, 0.28]], [0.08, 0.13, 0.12, 0.145, 0.1], 11), { color: fur, mat: FUR, bone: (x, y, z) => { const t = ss(-0.14, 0.12, z); return [[r.index.hip, 1 - t], [r.index.chest, t]]; } }); r.on('neck', tube([[0, -0.06, -0.04], [0, 0.06, 0.06], [0, 0.12, 0.12]], [0.13, 0.1, 0.09], 9), { color: fur, mat: FUR });
  r.on('head', ball(0.14, 0.12, 0.13, 12, 9), { at: [0, 0.01, 0.02], color: (x, y, z) => (Math.abs(x) > 0.075 && y < 0.03 && z > 0 ? L : mixc(L, C, ss(-0.07, 0.0, y))), mat: FUR }); r.on('head', tube([[0, -0.02, 0.1], [0, -0.035, 0.2], [0, -0.035, 0.25]], [0.065, 0.038, 0.022], 8), { color: (x, y, z) => (z > 0.23 ? '#17120f' : L), mat: FUR });
  for (const s of [-1, 1]) { r.on('head', plate([[-0.075, 0], [0.075, 0], [0.085, 0.16], [0.02, 0.4], [-0.06, 0.2]], 0.03, 0.01), { at: [0.1 * s, 0.09, -0.02], rot: [-0.2, 0.25 * s, -0.42 * s], scale: [s, 1, 1], color: C, mat: FUR }); r.on('head', plate([[-0.045, 0.02], [0.045, 0.02], [0.05, 0.15], [0.012, 0.32], [-0.035, 0.18]], 0.012, 0.004), { at: [0.103 * s, 0.092, 0.0], rot: [-0.2, 0.25 * s, -0.42 * s], scale: [s, 1, 1], color: '#ffd9c8', mat: FUR }); eye(r, 'head', [0.075 * s, 0.03, 0.115], 0.85); }
  // 叼著的包袱：紅布白點，露出一角零件
  r.on('jaw', ball(0.2, 0.17, 0.19, 12, 9, (d) => 1 + 0.05 * Math.sin(d[0] * 9)), { at: [0, -0.18, 0.13], color: (x, y, z) => (Math.sin(x * 34) * Math.sin(y * 34 + 1) * Math.sin(z * 34) > 0.32 ? '#fff4e0' : '#e0342a'), mat: [0.9, 0, 0] }); for (const s of [-1, 1]) r.on('jaw', plate([[0, 0], [0.13, 0.08], [0.1, -0.05]], 0.03, 0.01), { at: [0, 0.0, 0.12], scale: [s, 1, 1], color: '#e0342a', mat: [0.9, 0, 0] }); r.on('jaw', lathe([[0.03, -0.02], [0.07, -0.02], [0.07, 0.02], [0.03, 0.02]], 10, { wobble: (u) => 1 + 0.16 * (Math.sin(u * 6.283 * 7) > 0 ? 1 : 0) }), { at: [0.1, -0.05, 0.16], rot: [1.1, 0, 0.5], color: '#ffd83d', mat: STEEL });
  r.on('tail1', tube([[0, 0, 0.04], [0, 0.03, -0.12], [0, 0.03, -0.26]], [0.05, 0.1, 0.12], 8), { color: C, mat: FUR }); r.on('tail2', tube([[0, 0, 0.02], [0, 0.02, -0.14], [0, 0.07, -0.3]], [0.12, 0.1, 0.004], 8), { color: (x, y, z) => (z < -0.13 ? D : C), mat: FUR });
  for (const [a, b, back] of [['fr', 'fr2', 0], ['fl', 'fl2', 0], ['br', 'br2', 1], ['bl', 'bl2', 1]]) { r.on(a, tube([[0, 0.04, 0], [0, -0.1, 0.01], [0, -0.22, back ? -0.04 : 0]], [0.066, back ? 0.062 : 0.046, 0.032], 7), { color: C, mat: FUR }); r.on(b, tube([[0, 0.01, 0], [0, -0.12, back ? 0.03 : 0], [0, -0.21, back ? 0.04 : 0.01]], [0.032, 0.024, 0.026], 6), { color: L, mat: FUR }); r.on(b, ball(0.034, 0.022, 0.05, 7, 5), { at: [0, -0.215, back ? 0.055 : 0.03], color: D, mat: FUR }); }
  return r;
}

// ───────────── 沙捲：會走路的小龍捲風，裡面捲著撿來的東西 ─────────────
function devilRig(elite) {
  const B = { root: [null, 0, 0, 0], t0: ['root', 0, 0.06, 0], t1: ['t0', 0, 0.3, 0], t2: ['t1', 0, 0.34, 0], t3: ['t2', 0, 0.34, 0], face: ['t1', 0, 0.36, 0], junk: ['root', 0, 0.75, 0] };
  const r = new Rig(B), A = elite ? '#a8432a' : '#cf7a34', D = elite ? '#5e1f1a' : '#8a4620', L = elite ? '#e08a4a' : '#f0b060';
  const swirl = (k) => (x, y, z) => { const s = Math.sin(Math.atan2(x, z) * 2 + y * 15 + k * 1.7); return s > 0.35 ? L : s > -0.45 ? A : D; };
  const tier = (bone, a, b, h, k) => r.on(bone, lathe(rows([[a * 0.8, -0.03], [a, 0.02], [b, h], [b * 0.82, h + 0.05]], 0.05), 26, { wobble: (u, y) => 1 + 0.07 * Math.sin(u * 6.283 * 3 + y * 9 + k) }), { color: swirl(k), mat: FUR });
  tier('t0', 0.1, 0.2, 0.32, 0); tier('t1', 0.19, 0.34, 0.36, 1); tier('t2', 0.33, 0.47, 0.36, 2); tier('t3', 0.45, 0.6, 0.26, 3);
  r.on('t3', lathe(rows([[0.6, 0.27], [0.52, 0.29], [0.38, 0.2], [0.2, 0.1], [0.01, 0.0]], 0.045), 30, { wobble: (u, y) => 1 + 0.06 * Math.sin(u * 6.283 * 3 + y * 14) }), { color: (x, y, z) => { const q = Math.hypot(x, z), s = Math.sin(Math.atan2(x, z) * 3 - q * 15); return q < 0.14 ? '#43201a' : s > 0.2 ? L : s > -0.5 ? A : D; }, mat: FUR });
  r.on('t0', lathe([[0, 0], [0.34, 0.0], [0.4, 0.03], [0.24, 0.1], [0.1, 0.14]], 16, { wobble: (u) => 1 + 0.14 * Math.sin(u * 6.283 * 5) }), { at: [0, -0.05, 0], color: L, mat: FUR });
  for (const s of [-1, 1]) { r.on('face', ball(0.085, 0.115, 0.05, 10, 8), { at: [0.17 * s, 0.1, 0.37], rot: [0.2, 0.42 * s, 0.35 * s], color: '#2a1210', mat: FUR }); r.on('face', ball(0.028, 0.028, 0.02, 7, 5), { at: [0.155 * s, 0.13, 0.42], color: '#fff4e0', mat: [0.5, 0, 0.3] }); } r.on('face', ball(0.12, 0.05, 0.05, 10, 7), { at: [0, -0.08, 0.33], color: '#2a1210', mat: FUR });
  const bits = [['#e0342a', 0], ['#2f9fd0', 1.5], ['#f4b61e', 3.1], ['#fbf3e0', 4.6]]; bits.forEach(([c, a], k) => { const at = [Math.sin(a) * 0.72, (k % 2) * 0.34, Math.cos(a) * 0.72]; if (k % 2) r.on('junk', box(0.26, 0.05, 0.1, 0.01), { at, rot: [0.5, a, 0.4], color: c, mat: PAINT }); else r.on('junk', lathe([[0, -0.08], [0.06, -0.08], [0.06, 0.08], [0, 0.08]], 10), { at, rot: [0.8, a, 0.3], color: c, mat: PAINT }); });
  if (elite) r.on('junk', lathe([[0.16, -0.02], [0.19, 0], [0.16, 0.02]], 16), { at: [-0.5, 0.55, 0.5], rot: [0.7, 0.4, 0], color: '#26262a', mat: PAINT });
  return r;
}

// ───────────── 裝卸機：沒人關掉的碼頭機具 ─────────────
function loaderRig(elite) {
  const B = {
    root: [null, 0, 0, 0], hips: ['root', 0, 0.95, 0], chest: ['hips', 0, 0.3, 0], head: ['chest', 0, 0.5, 0.06], armR: ['chest', -0.46, 0.3, 0], foreR: ['armR', 0, -0.36, 0], handR: ['foreR', 0, -0.33, 0], armL: ['chest', 0.46, 0.3, 0], foreL: ['armL', 0, -0.36, 0], handL: ['foreL', 0, -0.33, 0],
    thighR: ['hips', -0.2, -0.05, 0], shinR: ['thighR', 0, -0.44, 0], thighL: ['hips', 0.2, -0.05, 0], shinL: ['thighL', 0, -0.44, 0],
  };
  const r = new Rig(B), C = elite ? '#e2502a' : '#f6bd22', C2 = elite ? '#8f2616' : '#c98a10', I = '#3a4249', S = '#c3ccd2', haz = (x, y) => (Math.sin((x + y) * 34) > 0 ? '#26262a' : elite ? '#fbf3e0' : '#f6bd22');
  r.on('chest', box(0.72, 0.56, 0.5, 0.07), { at: [0, 0.14, 0], color: (x, y) => mixc(C2, C, ss(-0.2, 0.2, y)), mat: PAINT }); r.on('chest', box(0.76, 0.12, 0.52, 0.02), { at: [0, -0.1, 0.01], color: haz, mat: PAINT }); r.on('chest', box(0.44, 0.24, 0.04, 0.02), { at: [0, 0.2, 0.25], color: I, mat: PAINT }); for (let k = 0; k < 4; k++) r.on('chest', box(0.38, 0.025, 0.02, 0.006), { at: [0, 0.12 + k * 0.05, 0.275], color: '#5d6a72', mat: STEEL });
  r.on('chest', box(0.62, 0.42, 0.26, 0.05), { at: [0, 0.12, -0.34], color: I, mat: PAINT }); for (const s of elite ? [-1, 1] : [1]) { r.on('chest', tube([[0.22 * s, 0.3, -0.36], [0.22 * s, 0.78, -0.38], [0.22 * s, 0.86, -0.46]], 0.055, 9), { color: '#7d8b92', mat: STEEL }); r.on('chest', lathe([[0.055, -0.03], [0.075, 0], [0.055, 0.03]], 10), { at: [0.22 * s, 0.6, -0.375], color: I, mat: STEEL }); }
  r.on('hips', box(0.46, 0.22, 0.36, 0.05), { color: I, mat: PAINT }); r.on('hips', lathe([[0.16, 0.08], [0.19, 0.12], [0.16, 0.2]], 12), { color: '#5d6a72', mat: STEEL });
  // 駕駛室：裡面沒有人
  r.on('head', box(0.44, 0.36, 0.38, 0.05), { at: [0, 0.12, 0], color: C, mat: PAINT }); r.on('head', box(0.36, 0.19, 0.04, 0.015), { at: [0, 0.14, 0.185], color: '#16323e', mat: [0.1, 0.35, 0] }); r.on('head', box(0.05, 0.16, 0.03, 0.005), { at: [0.09, 0.15, 0.202], rot: [0, 0, -0.5], color: '#8fd0e0', mat: [0.1, 0.35, 0] }); r.on('head', box(0.52, 0.06, 0.48, 0.025), { at: [0, 0.32, 0.03], color: haz, mat: PAINT }); for (const s of [-1, 1]) r.on('head', box(0.03, 0.15, 0.2, 0.01), { at: [0.222 * s, 0.14, 0.02], color: '#16323e', mat: [0.1, 0.35, 0] });
  for (const s of [-1, 1]) {
    const [U, F, H, T, L] = s < 0 ? ['armR', 'foreR', 'handR', 'thighR', 'shinR'] : ['armL', 'foreL', 'handL', 'thighL', 'shinL'];
    r.on(U, lathe([[0, -0.1], [0.15, -0.1], [0.17, -0.06], [0.17, 0.06], [0.15, 0.1], [0, 0.1]], 14, { crease: 0.4 }), { at: [0.02 * s, 0, 0], rot: [0, 0, HALF], color: I, mat: PAINT }); r.on(U, box(0.2, 0.34, 0.2, 0.04), { at: [0, -0.18, 0], color: C, mat: PAINT }); r.on(U, tube([[0, -0.02, 0.13], [0, -0.34, 0.12]], 0.032, 7), { color: S, mat: STEEL });
    r.on(F, lathe([[0, -0.11], [0.1, -0.11], [0.1, 0.11], [0, 0.11]], 12), { rot: [0, 0, HALF], color: I, mat: PAINT }); r.on(F, box(0.19, 0.26, 0.21, 0.04), { at: [0, -0.18, 0], color: C2, mat: PAINT }); r.on(F, box(0.2, 0.05, 0.22, 0.01), { at: [0, -0.26, 0], color: haz, mat: PAINT }); r.on(H, box(0.16, 0.12, 0.16, 0.03), { color: I, mat: PAINT });
    r.on(T, box(0.2, 0.42, 0.24, 0.05), { at: [0, -0.2, 0], color: C, mat: PAINT }); r.on(T, lathe([[0, -0.12], [0.12, -0.12], [0.12, 0.12], [0, 0.12]], 12), { at: [0, -0.44, 0], rot: [0, 0, HALF], color: I, mat: PAINT }); r.on(L, box(0.18, 0.34, 0.2, 0.04), { at: [0, -0.18, 0], color: C2, mat: PAINT }); r.on(L, tube([[0, -0.02, -0.12], [0, -0.32, -0.11]], 0.032, 7), { color: S, mat: STEEL }); r.on(L, box(0.28, 0.13, 0.44, 0.04), { at: [0, -0.4, 0.06], color: '#26262a', mat: FUR }); r.on(L, box(0.29, 0.05, 0.14, 0.01), { at: [0, -0.37, 0.22], color: C, mat: PAINT });
  }
  for (const s of [-1, 1]) r.on('handL', tube([[0.05 * s, -0.04, 0], [0.13 * s, -0.16, 0.02], [0.04 * s, -0.3, 0.04]], [0.045, 0.04, 0.015], 7), { color: S, mat: STEEL });
  // 右手是堆高機的貨叉
  const g = elite ? 1.15 : 1; r.on('handR', box(0.12, 1.3 * g, 0.12, 0.02), { at: [0, 0.3, 0], color: C2, mat: PAINT }); r.on('handR', box(0.62 * g, 0.14, 0.13, 0.02), { at: [0, 0.94 * g, 0], color: haz, mat: PAINT }); for (const s of [-1, 1]) r.on('handR', plate([[-0.06, 0], [0.06, 0], [0.05, 0.62], [-0.03, 0.72]], 0.07, 0.012), { at: [0.22 * s * g, 0.94 * g, 0], scale: g, color: S, mat: STEEL });
  return r;
}

// ───────────── 櫃蟹：把整個貨櫃背在身上 ─────────────
function hermitRig(elite, tone = 0) {
  const B = { root: [null, 0, 0, 0], body: ['root', 0, 0.78, 0.3], can: ['root', 0, 1.0, -0.95], armR: ['body', -0.6, -0.02, 0.35], clawR: ['armR', -0.2, 0.05, 0.62], jawR: ['clawR', 0.1, 0, 0.5], armL: ['body', 0.6, -0.02, 0.35], clawL: ['armL', 0.2, 0.05, 0.62], jawL: ['clawL', -0.1, 0, 0.5], eyeR: ['body', -0.2, 0.28, 0.5], eyeL: ['body', 0.2, 0.28, 0.5] };
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = i >> 1; B[`leg${i}`] = ['body', 0.62 * s, -0.05, 0.05 - k * 0.42]; B[`shin${i}`] = [`leg${i}`, 0.62 * s, 0.3, (1 - k) * 0.16]; }
  const r = new Rig(B), c = elite ? '#c22f45' : '#e65a28', c2 = elite ? '#6a1830' : '#9c3216', pale = '#ffd9a8';
  onBone(r, 'can', (g) => { g.push([0, 0, 0], [-0.05, 0, 0], 0.53); container(g, 0, 0, 0, tone % 7); g.pop(); }); r.on('can', lathe([[0.3, -0.05], [0.62, -0.04], [0.74, 0.06], [0.7, 0.14]], 14, { sz: 0.8 }), { at: [0, 0.05, 1.62], rot: [HALF, 0, 0], color: '#33211c', mat: FUR });
  r.on('body', ball(0.7, 0.42, 0.62, 20, 12), { color: (x, y, z) => mixc(pale, Math.sin(x * 9) * Math.sin(z * 9) > 0.45 ? c2 : c, ss(-0.2, 0.05, y)), mat: SHELL }); r.on('body', ball(0.36, 0.22, 0.2, 12, 8), { at: [0, -0.14, 0.5], color: pale, mat: SHELL }); for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.36; r.on('body', tube([[Math.sin(a) * 0.6, 0.22, Math.cos(a) * 0.42], [Math.sin(a) * 0.7, 0.42, Math.cos(a) * 0.52]], [0.07, 0.006], 6), { color: '#fff0d8', mat: SHELL }); }
  for (const s of [-1, 1]) { const E = s < 0 ? 'eyeR' : 'eyeL'; r.on(E, tube([[0, -0.08, -0.06], [0.03 * s, 0.32, 0.06]], [0.075, 0.055], 8), { color: c, mat: SHELL }); eye(r, E, [0.03 * s, 0.4, 0.08], 2.6); claw(r, s, s < 0 ? 'armR' : 'armL', s < 0 ? 'clawR' : 'clawL', s < 0 ? 'jawR' : 'jawL', s > 0 ? 2.75 : 2.25, c, c2); r.on('body', tube([[0.1 * s, -0.12, 0.62], [0.05 * s, -0.24, 0.72]], [0.05, 0.012], 6), { color: c2, mat: SHELL }); }
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = (i >> 1) - 1; r.on(`leg${i}`, tube([[0, 0, 0], [0.34 * s, 0.24, -k * 0.08], [0.62 * s, 0.3, -k * 0.16]], [0.15, 0.13, 0.11], 9), { color: c, mat: SHELL }); r.on(`shin${i}`, tube([[0, 0.02, 0], [0.2 * s, -0.4, -k * 0.08], [0.24 * s, -1.02, -k * 0.12]], [0.12, 0.1, 0.02], 8), { color: (x, y) => mixc('#fff0d8', c2, ss(-1.0, -0.6, y)), mat: SHELL }); }
  if (elite) for (const s of [-1, 1]) r.on('clawL', tube([[0.1 * s, 0.24, 0.2], [0.14 * s, 0.5, 0.2]], [0.08, 0.008], 6), { color: '#fff0d8', mat: SHELL });
  return r;
}

// ───────────── 動作 ─────────────
const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), inv = new THREE.Matrix4();
const poleR = new V(-0.8, -0.4, -0.6), poleL = new V(0.8, -0.4, -0.6);
const wind = (e) => (e.state === 'windup' ? clamp01(e.t / e.dur) : 0);
const after = (e, k) => (e.state === 'recover' ? clamp01(1 - e.t / k) : 0);

const MOVE = {
  crab(m, b, e, o) {
    const { time, dt } = o, v = Math.min(1, e.move / 3.2), ph = (m.ph += dt * (4 + e.move * 3.4) * (v > 0.05 ? 1 : 0)), w = wind(e), roll = e.atk?.key === 'charge', dash = e.state === 'dash', dead = m.dead;
    // 滾撞：縮進罐子裡，罐子往前滾
    const tuck = (m.tuck = damp(m.tuck ?? 0, roll && (w > 0.25 || dash) ? 1 : 0, dash ? 40 : 13, dt)), out = Math.max(0.06, 1 - tuck), snap = after(e, 0.18), lunge = e.atk?.key === 'bite' ? w : 0;
    m.spin = dash && roll ? (m.spin ?? 0) + dt * 24 : damp((m.spin ?? 0) % 6.283, 0, 9, dt);
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, g = ph + ((i % 2) + (i >> 1)) * Math.PI, L = b[`leg${i}`]; L.rotation.set(0, Math.sin(g) * 0.42 * v * s, (Math.max(0, Math.cos(g)) * 0.35 * v + 1.0 * dead + (w ? 0.12 : 0)) * s); L.scale.setScalar(out); }
    m.tilt = damp(m.tilt ?? 0, lunge > 0 ? -0.3 * smooth01(lunge * 1.6) : snap * 0.3, 20, dt); const bob = Math.abs(Math.sin(ph)) * 0.03 * v;
    b.body.scale.setScalar(Math.max(0.3, out)); b.body.position.set(0, 0.27 + bob + tuck * 0.12, 0.12 - tuck * 0.16 + snap * 0.12); b.body.rotation.set(m.tilt, 0, Math.sin(ph) * 0.05 * v);
    b.can.position.set(0, 0.44 + bob * 0.7 - tuck * 0.12 + (roll ? w : 0) * 0.02 * Math.sin(time * 60), -0.12 + tuck * 0.1); b.can.rotation.set(m.spin + (tuck < 0.5 ? -0.25 : 0) * (1 - tuck) + m.tilt * 0.4, 0, Math.sin(ph) * 0.07 * v + dead * 0.6);
    const op = 0.18 + 0.1 * Math.sin(time * 3 + e.phase) + lunge * 0.75 - snap * 0.3, up = lunge * 0.8 + v * 0.05;
    for (const [A, J, s] of [['armR', 'jawR', -1], ['armL', 'jawL', 1]]) { b[A].scale.setScalar(out); b[A].rotation.set(-up + snap * 0.35 + Math.sin(time * 2.2 + e.phase + s) * 0.08 + dead * 0.5, (0.35 * lunge - snap * 0.45) * s, 0); b[J].rotation.y = -op * s; }
  },
  vulture(m, b, e, o) {
    const { time, dt } = o, w = wind(e), dash = e.state === 'dash', dead = m.dead, f = dash ? 5 : w ? 17 : 6.2 + e.move * 0.5; m.ph += dt * f;
    const s = Math.sin(m.ph + e.phase), glide = dash || (!w && Math.sin(time * 0.7 + e.phase) > 0.45) ? 1 : 0; m.gl = damp(m.gl ?? 0, glide, 5, dt);
    const amp = w ? 0.4 : 0.72 * (1 - m.gl * 0.8), base = dash ? 0.1 : w ? 0.5 * smooth01(w * 2) : 0.12, fold = (m.fold = damp(m.fold ?? 0, dash ? 1 : 0, 16, dt)), a = (base + s * amp) * (1 - dead) - dead * 0.7, a2 = (-0.1 + Math.sin(m.ph + e.phase - 0.9) * amp * 0.9) * (1 - dead) - dead * 0.5;
    b.wL.rotation.set(0, fold * 0.55, a); b.wR.rotation.set(0, -fold * 0.55, -a); b.wL2.rotation.set(0, fold * 0.95, a2); b.wR2.rotation.set(0, -fold * 0.95, -a2);
    b.body.position.y = lerp(1.2 + Math.sin(time * 2.3 + e.phase) * 0.1 - s * 0.07 * (1 - m.gl) + w * 0.55 - (dash ? 0.42 : 0), 0.15, dead); b.body.rotation.set((dash ? 0.45 : w ? -0.55 * w : 0.06) + (e.stun > 0 ? 0.35 : 0), 0, Math.sin(time * 1.7 + e.phase) * 0.14); b.neck.rotation.x = 0.35 - fold * 0.3 + w * 0.3; b.head.rotation.set(-0.2 + (dash ? -0.2 : 0), Math.sin(time * 1.9 + e.phase) * 0.25 * (1 - fold), 0); b.tail.rotation.x = 0.12 + s * 0.1 - w * 0.4;
  },
  hyena(m, b, e, o) {
    const { time, dt } = o, fox = e.kind === 'fennec', H = fox ? 0.5 : 0.66, v = Math.min(1, e.move / (fox ? 5 : 5.5)), w = wind(e), dash = e.state === 'dash', land = after(e, 0.3), dead = m.dead; m.ph += dt * (3 + e.move * (fox ? 2.6 : 2.05)) * (v > 0.04 ? 1 : 0);
    const gal = ss(0.45, 0.95, v), p = m.ph, S = (k) => Math.sin(p + k), leap = e.atk?.key === 'leap', crouch = (m.crouch = damp(m.crouch ?? 0, w * (leap ? 1 : 0.55), 20, dt)), air = (m.air = damp(m.air ?? 0, dash ? 1 : 0, 26, dt));
    for (const [a, c, k, front] of [['fr', 'fr2', 0, 1], ['fl', 'fl2', lerp(Math.PI, 0.5, gal), 1], ['br', 'br2', lerp(Math.PI, 2.6, gal), -1], ['bl', 'bl2', lerp(0, 3.1, gal), -1]]) {
      let up = -S(k) * 0.75 * v, lo = Math.max(0, Math.cos(p + k)) * 0.9 * v * front; up += crouch * (front > 0 ? -0.75 : 0.55); lo += crouch * (front > 0 ? 1.15 : -1.05); up = lerp(up, front > 0 ? -1.25 : 1.15, air); lo = lerp(lo, front > 0 ? 0.25 : -0.3, air); up += land * (front > 0 ? -0.4 : 0.3); up = lerp(up, front > 0 ? 0.6 : -0.4, dead); b[a].rotation.x = up; b[c].rotation.x = lo;
    }
    b.body.position.y = H - crouch * 0.2 + air * 0.32 - land * 0.12 + Math.abs(S(0)) * (fox ? 0.1 : 0.05) * v - dead * (H - 0.22); b.body.rotation.set(crouch * -0.12 + air * -0.1 + S(0.6) * 0.12 * gal, 0, dead * 1.35); b.chest.rotation.x = crouch * 0.2 + S(1) * 0.1 * gal; b.hip.rotation.x = -crouch * 0.15 - S(1) * 0.14 * gal;
    b.neck.rotation.x = crouch * 0.45 - air * 0.15 + v * 0.35 * (1 - gal * 0.3) * (fox ? 0.2 : 1) + (e.stun > 0 ? 0.6 : 0); b.head.rotation.set(-crouch * 0.4 - v * 0.2 + Math.sin(time * 2.2 + e.phase) * 0.05, fox ? 0 : Math.sin(time * 1.4 + e.phase) * 0.15 * (1 - v), 0); b.jaw.rotation.x = fox ? 0.1 + Math.abs(S(0)) * 0.25 * v : 0.12 + w * 0.45 + air * 0.7 + (v < 0.1 ? 0.1 + 0.1 * Math.sin(time * 9 + e.phase) : 0); b.tail1.rotation.set((fox ? 0.5 : -0.2) + crouch * 0.8 + air * 0.3 - v * 0.2, Math.sin(time * 3 + e.phase) * 0.3 * (1 - v), 0); b.tail2.rotation.set(-0.15, Math.sin(time * 3 + e.phase - 0.8) * 0.35 * (1 - v), 0);
  },
  fennec(m, b, e, o) { MOVE.hyena(m, b, e, o); const out = e.state === 'escape' ? clamp01(e.t / e.dur) : e.gone ? 1 : 0; b.root.position.y = -out * 1.2; b.root.rotation.x = out * 0.8; if (e.move < 0.4 && !out && !m.dead) { b.body.position.y += Math.abs(Math.sin(o.time * 9)) * 0.08; b.head.rotation.y = Math.sin(o.time * 3) * 0.5; } },
  devil(m, b, e, o) {
    const { time, dt } = o, w = wind(e), rec = after(e, 0.25), dead = m.dead, k = 1 + w * 1.2; m.ph += dt * (5.5 * k); const t = time + e.phase, q = 1 + w * 0.2 - rec * 0.14, lean = Math.min(0.3, e.move * 0.09);
    [['t0', 1.4, 0.0], ['t1', 0.35, 0.07], ['t2', -0.2, 0.09], ['t3', 0.3, 0.1]].forEach(([n, sp, a], i) => { b[n].rotation.set(lean * 0.45 * Math.cos(-m[n + 'y'] || 0), 0, 0); m[n] = (m[n] ?? i) + dt * sp * 4 * k; b[n].position.x = Math.sin(t * 2.6 + i * 1.3) * a * (1 + w); b[n].position.z = Math.cos(t * 2.1 + i * 1.1) * a * 0.8 + lean * 0.35; });
    // 每一層自己轉；臉不跟著轉
    b.t0.rotation.y = m.ph; b.t1.rotation.y = -m.ph * 0.0 + m.ph * 0.7 - m.ph; b.t2.rotation.y = m.ph * 0.5; b.t3.rotation.y = m.ph * 0.6; b.face.rotation.y = -(b.t0.rotation.y + b.t1.rotation.y); b.junk.rotation.y = -m.ph * 0.55; b.junk.position.y = 0.75 + Math.sin(t * 2) * 0.1;
    const sy = lerp(1 / Math.sqrt(q), 0.12, dead), sx = q * lerp(1, 1.7, dead); b.root.scale.set(sx, sy + (e.stun > 0 ? -0.2 : 0), sx);
  },
  loader(m, b, e, o) {
    const { time, dt } = o, v = Math.min(1, e.move / 2.2), w = wind(e), dead = m.dead; m.ph += dt * (1.2 + e.move * 1.9) * (v > 0.05 ? 1 : 0);
    const s = Math.sin(m.ph), c = Math.cos(m.ph), sweep = e.atk?.key === 'sweep' || (e.state !== 'windup' && m.lastAtk === 'sweep'), rec = e.state === 'recover' ? clamp01(e.t / Math.max(0.01, e.dur)) : -1; if (e.atk) m.lastAtk = e.atk.key;
    const hand = t1.set(-0.58, 0.95, 0.28), dir = t2.set(0.05, 0.96, 0.25), edge = t3.set(0, 0, 1); let twist = s * 0.08 * v, bow = 0.03, left = t4.set(0.56, 0.85, 0.2);
    if (w > 0) {
      const k = smooth01(w * 1.5); if (sweep) { hand.lerp(t5.set(-0.7, 1.3, -0.3), k); dir.lerp(t5.set(-0.75, 0.2, -0.65), k); twist = -0.85 * k; } else { hand.lerp(t5.set(-0.18, 1.98, 0.02), k); dir.lerp(t5.set(0, 0.6, -0.8), k); bow = -0.22 * k; left.lerp(t5.set(0.16, 1.75, 0.1), k); }
      if (w > 0.86) { const j = (w - 0.86) / 0.14; if (sweep) { twist = lerp(twist, 0.2, j); dir.lerp(t5.set(-0.3, 0, 1), j); hand.lerp(t5.set(-0.3, 1.15, 0.55), j); } else { hand.lerp(t5.set(-0.08, 1.1, 0.66), j); dir.lerp(t5.set(0, -0.1, 1), j); bow = lerp(bow, 0.5, j); } }
    } else if (rec >= 0) { const k = 1 - smooth01((rec - 0.35) / 0.65); if (sweep) { hand.lerp(t5.set(0.35, 1.0, 0.55), k); dir.lerp(t5.set(0.95, 0, 0.2), k); twist = 0.85 * k; } else { hand.lerp(t5.set(-0.08, 0.82, 0.66), k); dir.lerp(t5.set(0, -0.38, 1), k); bow = 0.6 * k; left.lerp(t5.set(0.16, 0.85, 0.55), k); } }
    if (e.stun > 0) { bow = 0.4 + Math.sin(time * 5) * 0.05; dir.set(-0.5, -0.4, 0.7); hand.set(-0.65, 0.7, 0.25); }
    const still = !e.alert && !dead ? 1 : 0; m.wake = damp(m.wake ?? (still ? 0 : 1), still ? 0 : 1, 3, dt); m.bow = damp(m.bow ?? 0, bow + (1 - m.wake) * 0.25, 18, dt); m.twist = damp(m.twist ?? 0, twist, 20, dt); const hum = Math.sin(time * 40) * 0.006 * m.wake * (1 - dead); // 沒醒的時候垂著頭，醒了引擎會抖
    b.hips.position.y = 0.95 - Math.abs(c) * 0.05 * v - m.bow * 0.12 - dead * 0.55 + hum; b.hips.rotation.set(m.bow * 0.3 + dead * 0.5, m.twist * 0.35, s * 0.05 * v); b.chest.rotation.set(m.bow * 0.6 + dead * 0.6, m.twist * 0.65, hum); b.head.rotation.set(-m.bow * 0.4 + (1 - m.wake) * 0.3, -m.twist * 0.5 + Math.sin(time * 1.3 + e.phase) * 0.2 * m.wake * (1 - w), 0);
    b.thighR.rotation.set(-s * 0.5 * v - (w || rec >= 0 ? -0.25 : 0) - dead, 0, -0.06); b.thighL.rotation.set(s * 0.5 * v - (w || rec >= 0 ? 0.35 : 0) - dead * 0.7, 0, 0.06); b.shinR.rotation.x = Math.max(0, -c) * 0.7 * v + 0.08 + dead * 1.4; b.shinL.rotation.x = Math.max(0, c) * 0.7 * v + 0.08 + dead * 1.2;
    b.root.updateMatrixWorld(true); inv.copy(b.chest.matrixWorld).invert().multiply(b.root.matrixWorld); const P = (m.pose ??= { h: new V(-0.58, 0.95, 0.28), d: new V(0, 1, 0.2), l: new V(0.56, 0.85, 0.2) }), k = 1 - Math.exp(-(w > 0.86 || (rec >= 0 && rec < 0.2) ? 45 : 14) * dt); P.h.lerp(hand, k); P.d.lerp(dir, k); P.l.lerp(left, k);
    const f = reach(b.armR, b.foreR, 0.36, 0.33, t5.copy(P.h).applyMatrix4(inv).sub(b.armR.position), poleR); aimHand(b.handR, f, t1.copy(P.d).normalize().transformDirection(inv), edge.transformDirection(inv)); reach(b.armL, b.foreL, 0.36, 0.33, t5.copy(P.l).applyMatrix4(inv).sub(b.armL.position), poleL);
  },
  hermit(m, b, e, o) {
    const { time, dt } = o, v = Math.min(1, e.move / 2.8), w = wind(e), pounce = e.atk?.key === 'pounce', left = e.state === 'windup' ? e.dur - e.t : 9, fly = pounce && left < 0.42 ? 1 : 0, rec = after(e, 0.4), dead = m.dead; m.ph += dt * (1 + e.move * 2.4) * (v > 0.05 ? 1 : 0);
    const cr = (m.cr = damp(m.cr ?? 0, pounce && !fly ? smooth01(w * 1.6) : 0, 14, dt)), air = (m.air = damp(m.air ?? 0, fly, 24, dt)), sw = e.atk?.key === 'swipe' ? w : 0, hit = !pounce && m.last === 'swipe' ? rec : 0; if (e.atk) m.last = e.atk.key; const shake = left > 0.42 && pounce ? Math.sin(time * 50) * 0.014 * w : 0;
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, g = m.ph + ((i % 2) + (i >> 1)) * Math.PI, lift = Math.max(0, Math.cos(g)) * v; b[`leg${i}`].rotation.set(0, Math.sin(g) * 0.32 * v * s, (lift * 0.32 - cr * 0.3 + air * 0.55 + rec * 0.18 - dead * 0.5) * s); b[`shin${i}`].rotation.z = (-lift * 0.1 + cr * 0.55 - air * 0.8 - rec * 0.3 + dead * 1.0) * s; }
    const y = -cr * 0.26 - rec * 0.2 + Math.abs(Math.sin(m.ph)) * 0.05 * v - dead * 0.42; b.body.position.set(shake, 0.78 + y, 0.3); b.body.rotation.set(-cr * 0.12 - air * 0.15 - sw * 0.12 + hit * 0.18 + (e.stun > 0 ? 0.2 : 0), sw * 0.3 - hit * 0.4, 0); b.can.position.set(shake, 1.0 + y * 1.05, -0.95); b.can.rotation.set(cr * 0.1 - air * 0.12 + rec * 0.08, 0, Math.sin(m.ph) * 0.035 * v + dead * 0.12);
    for (const [A, J, s] of [['armR', 'jawR', -1], ['armL', 'jawL', 1]]) { const big = s > 0 ? 1 : 0.3; b[A].rotation.set(-0.15 - cr * 0.2 - air * 0.5 - sw * 0.55 * big + hit * 0.3 + Math.sin(time * 1.6 + s) * 0.06 + dead * 0.4, (0.9 * sw * big - 1.1 * hit * big + 0.12) * s, 0); b[J].rotation.y = -(0.2 + 0.1 * Math.sin(time * 2.4 + s) + sw * 0.5 + air * 0.4 - hit * 0.2) * s; }
    for (const [E, s] of [['eyeR', -1], ['eyeL', 1]]) b[E].rotation.set(Math.sin(time * 1.8 + s) * 0.1 + cr * 0.4 + dead * 0.9, 0, -0.12 * s + Math.sin(time * 2.3 + s * 2) * 0.08);
  },
};

const RIGS = { crab: crabRig, vulture: vultureRig, hyena: hyenaRig, devil: devilRig, loader: loaderRig, hermit: hermitRig, fennec: fennecRig };
const TONES = { crab: 3, hermit: CAN_COLORS.length };
const keyOf = (kind, elite, tone) => `${kind}${elite ? '*' : ''}${TONES[kind] ? tone % TONES[kind] : ''}`;
const get = (kind, elite, tone) => rigOf(keyOf(kind, elite, tone), () => RIGS[kind](elite, tone));
/** 先把會遇到的種類做好幾何，第一次遇到時才不會卡。 */
export function warmBeasts(kinds) { for (const [k, el, tone = 0] of kinds) { const r = get(k, el, tone); r.baked ??= r.geo.build({ skin: true }); } }

export class Beast {
  constructor(kind, elite = false, tone = 0) {
    this.kind = kind; this.elite = elite; this.mat = uber({ rim: elite ? 0.55 : 0.28, dyn: true, env: 0.5, fade: kind === 'hermit' ? 0.42 : 0 }); // 櫃蟹大到會擋住主角，擋到的部分變透
    this.mesh = get(kind, elite, tone).build(this.mat); this.group = new THREE.Group(); this.group.add(this.mesh); this.m = { ph: Math.random() * 6, dead: 0 }; this.fly = kind === 'vulture';
  }
  /** @param {any} e 模擬層的敵人；x、z、dir 已經內插過 */
  update(e, o) {
    const m = this.m, u = this.mat.userData.u; m.dead = e.dead ? Math.min(1, m.dead + o.dt * 3.2) : 0; MOVE[this.kind](m, this.mesh.b, e, o);
    const sp = e.state === 'spawn' ? clamp01(e.t / e.dur) : e.delay > 0 ? 0 : 1; this.group.visible = !(e.delay > 0); this.group.position.set(o.x, (e.y || 0) - (this.fly ? 0 : (1 - sp) * 0.9), o.z); this.group.rotation.y = o.dir;
    this.group.scale.setScalar(e.scale * (0.5 + 0.5 * smooth01(sp)) * (1 + (e.stun > 0 ? Math.sin(o.time * 28) * 0.02 : 0)));
    u.uFlash.value = Math.min(1, e.flash * 8.3) * (this.kind === 'hermit' ? 0.28 : e.elite ? 0.4 : 0.7); // 體型越大閃得越淡，不刺眼
    u.uDissolve.value = e.dead ? clamp01((e.deadT - 0.2) / 0.75) : this.fly ? 1 - smooth01(sp * 1.15) : 0;
  }
  dispose() { this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
