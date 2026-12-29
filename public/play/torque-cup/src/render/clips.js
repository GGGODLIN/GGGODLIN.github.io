// 動作。每個動作以「命中那一刻」為 0 秒：負的是蓄勢，正的是收招。
// 數值都是加在靜止姿勢上的位移與旋轉，所以反應動作可以直接疊上去。
import { clamp } from './math.js';

// [時間, 姿勢, 緩動]；緩動指「前一格到這一格」：i 加速、o 減速、s 平滑、l 等速
const C = (pre, post, keys, o = {}) => ({ pre, post, keys: [[-pre, {}], ...keys, [post, {}, 's']], ...o });
const curve = { i: (t) => t * t * t, o: (t) => 1 - (1 - t) ** 3, s: (t) => t * t * (3 - 2 * t), l: (t) => t, b: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2 };

export function evalClip(clip, t, out, k = 1) {
  const K = clip.keys;
  if (t <= K[0][0] || t >= K[K.length - 1][0]) return;
  let i = 1; while (i < K.length - 1 && t > K[i][0]) i++;
  const [t0, a] = K[i - 1], [t1, b, e] = K[i], u = curve[e || 's'](clamp((t - t0) / (t1 - t0 || 1)));
  for (const f in a) out[f] += a[f] * (1 - u) * k;
  for (const f in b) out[f] += b[f] * u * k;
}

// 左右手鏡像：把右手的動作換到左手
const SW = { rs: 'ls', ro: 'lo', re: 'le', rt: 'lt' };
export function mirror(clip) {
  const f = (o) => { const r = {}; for (const k in o) { if (SW[k]) r[SW[k]] = k === 'rt' ? -o[k] : o[k]; else if (k === 'twist' || k === 'bend' || k === 'z' || k === 'yaw' || k === 'head' || k === 'tilt' || k === 'roll') r[k] = -o[k]; else r[k] = o[k]; } return r; };
  return { ...clip, keys: clip.keys.map(([t, o, e]) => [t, f(o), e]) };
}

export const ARM = {
  drill: C(0.3, 0.34, [[-0.12, { rs: 0.75, re: -0.7, twist: -0.6, x: -0.12, crouch: 0.08 }, 'o'], [0, { rs: -1.15, re: 0.95, twist: 0.62, x: 0.86, lean: 0.22, spin: 1 }, 'i'], [0.1, { rs: -1.2, re: 1.0, twist: 0.66, x: 0.92, lean: 0.24, spin: 1 }, 'o']]),
  hammer: C(0.34, 0.38, [[-0.13, { rs: -2.1, re: -0.35, twist: -0.35, lean: -0.24, x: -0.06, y: 0.05 }, 'o'], [0, { rs: -0.5, re: 0.6, twist: 0.5, x: 0.86, lean: 0.46, crouch: 0.14 }, 'i'], [0.11, { rs: -0.35, re: 0.55, twist: 0.54, x: 0.88, lean: 0.5, crouch: 0.17 }, 'o']]),
  saw: C(0.32, 0.36, [[-0.13, { rs: -0.75, ro: 1.35, re: 0.2, twist: -0.85, x: -0.05 }, 'o'], [0, { rs: -0.95, ro: 0.05, re: 0.72, twist: 0.6, x: 0.84, lean: 0.18, spin: 1 }, 'i'], [0.12, { rs: -0.8, ro: -0.45, re: 0.7, twist: 1.05, x: 0.86, lean: 0.2, spin: 1 }, 'o']]),
  pile: C(0.36, 0.42, [[-0.12, { wz: -0.26, wy: -0.04, twist: -0.34, x: -0.12, crouch: 0.12, lean: -0.04 }, 'o'], [-0.02, { wz: 0.14, twist: 0.1, x: 0.78, lean: 0.2, crouch: 0.1 }, 'i'], [0.02, { wz: 0.18, push: 1, twist: 0.12, x: 0.82, lean: 0.24, crouch: 0.1 }, 'l'], [0.14, { wz: 0.02, push: 0.85, twist: 0.04, x: 0.68, lean: 0.06, crouch: 0.08 }, 'o']]),
  shears: C(0.36, 0.42, [[-0.13, { wy: 0.42, wz: -0.1, wp: -0.85, wa: -0.4, twist: -0.4, x: -0.05, lean: -0.12 }, 'o'], [0, { wy: 0.0, wz: 0.2, wp: 0.3, wa: 0.16, twist: 0.3, x: 0.8, lean: 0.26, spin: 1 }, 'i'], [0.14, { wy: -0.08, wz: 0.18, wp: 0.44, wa: 0.3, twist: 0.42, x: 0.82, lean: 0.3, spin: 1 }, 'o']]),
};
const L = {}; for (const k of ['drill', 'hammer', 'saw']) L[k] = mirror(ARM[k]);
export const OFFARM = L;

// 招式。hits 是多段時每一下的動作
export const SKILL = {
  ram: C(0.42, 0.5, [[-0.2, { x: -0.5, crouch: 0.26, lean: 0.3, ls: -0.5, twist: -0.5 }, 'o'], [0, { x: 1.22, lean: 0.52, twist: 0.5, ls: -0.85, le: 0.1, crouch: 0.1 }, 'i'], [0.14, { x: 1.16, lean: 0.4, twist: 0.4, ls: -0.8, crouch: 0.1 }, 'o']], { cam: 1 }),
  vital: C(0.46, 0.56, [[-0.2, { rs: -2.4, re: -0.5, twist: -0.7, lean: -0.4, y: 0.42, x: 0.3 }, 'o'], [0, { rs: -0.25, re: 0.72, twist: 0.7, x: 1.02, lean: 0.74, crouch: 0.3 }, 'i'], [0.2, { rs: -0.15, re: 0.68, twist: 0.74, x: 1.02, lean: 0.78, crouch: 0.32 }, 'o']], { cam: 1.4, big: 1 }),
  dismantle: C(0.62, 0.6, [[-0.34, { rs: 0.9, re: -0.8, twist: -1.1, crouch: 0.32, x: -0.16, lean: 0.2 }, 'o'], [-0.1, { rs: 0.9, re: -0.8, twist: -1.2, crouch: 0.34, x: -0.1, lean: 0.24, spin: 1 }, 'l'], [0, { rs: -1.7, re: 0.8, twist: 0.9, x: 1.05, y: 0.32, lean: -0.1, spin: 1 }, 'i'], [0.22, { rs: -2.2, re: 0.7, twist: 1.0, x: 1.0, y: 0.5, lean: -0.24, spin: 1 }, 'o']], { cam: 1.6, big: 1 }),
  spray: C(0.36, 0.42, [[-0.14, { ls: -0.2, lo: 0.7, le: -0.4, twist: 0.5, x: -0.06 }, 'o'], [0, { ls: -1.3, lo: -0.1, le: 0.9, twist: -0.4, x: 0.7, lean: 0.14 }, 'i'], [0.18, { ls: -1.3, lo: -0.5, le: 0.9, twist: -0.8, x: 0.7, lean: 0.14 }, 'o']], { cam: 0.8 }),
  snip: C(0.38, 0.46, [[-0.14, { rs: -0.8, ro: 1.1, ls: -0.8, lo: 1.1, re: 0.3, le: 0.3, lean: -0.16, x: 0.1 }, 'o'], [0, { rs: -1.05, ro: -0.35, ls: -1.05, lo: -0.35, re: 0.7, le: 0.7, x: 0.95, lean: 0.3, spin: 1 }, 'i'], [0.16, { rs: -1.0, ro: -0.5, ls: -1.0, lo: -0.5, re: 0.68, le: 0.68, x: 0.95, lean: 0.34, spin: 1 }, 'o']], { cam: 1.1, big: 1 }),
  flurry: C(0.36, 0.86, [[-0.1, { x: 0.6, lean: 0.14, crouch: 0.06 }, 'o'], [0, { x: 0.8, lean: 0.18, spin: 1 }, 'o'], [0.5, { x: 0.86, lean: 0.2, spin: 1 }, 'l']], { cam: 1.2, multi: 1, gap: 0.105 }),
  rend: C(0.44, 0.5, [[-0.18, { wy: -0.32, wz: -0.16, wp: 0.6, twist: -0.4, crouch: 0.26, x: 0.1 }, 'o'], [0, { wy: 0.34, wz: 0.24, wp: -0.7, twist: 0.4, x: 0.95, y: 0.16, lean: -0.05, push: 1, spin: 1 }, 'i'], [0.18, { wy: 0.52, wz: 0.12, wp: -1.0, twist: 0.5, x: 0.92, y: 0.22, lean: -0.16, push: 0.6, spin: 1 }, 'o']], { cam: 1.2, big: 1 }),
  shock: C(0.44, 0.54, [[-0.18, { wy: 0.6, wz: -0.16, wp: -0.9, lean: -0.24, y: 0.28, x: 0.2 }, 'o'], [0, { wy: -0.26, wz: 0.1, wp: 0.95, x: 0.62, lean: 0.52, crouch: 0.3, push: 1 }, 'i'], [0.2, { wy: -0.28, wz: 0.1, wp: 1.0, x: 0.62, lean: 0.55, crouch: 0.32, push: 0.9 }, 'o']], { cam: 1.1, big: 1 }),
  cleave: C(0.52, 0.58, [[-0.22, { wy: 0.8, wz: -0.34, wp: -1.7, lean: -0.42, y: 0.46, x: 0.3 }, 'o'], [0, { wy: -0.08, wz: 0.3, wp: 0.66, x: 1.02, lean: 0.62, crouch: 0.26, push: 1, spin: 1 }, 'i'], [0.22, { wy: -0.14, wz: 0.3, wp: 0.76, x: 1.02, lean: 0.66, crouch: 0.3, push: 0.8, spin: 1 }, 'o']], { cam: 1.5, big: 1 }),
};
// 模組：放元素時右手（或雙手武器）往前指；輔助模組挺胸
export const CAST = {
  elem: C(0.34, 0.44, [[-0.14, { rs: -0.2, re: -0.4, lean: -0.16, twist: -0.3, wy: 0.1, wz: -0.14, crouch: 0.08 }, 'o'], [0, { rs: -1.25, re: 0.9, ls: -0.5, lean: 0.14, twist: 0.24, wz: 0.2, wp: -0.1, x: 0.14 }, 'i'], [0.24, { rs: -1.25, re: 0.9, ls: -0.5, lean: 0.1, twist: 0.2, wz: 0.14, wp: -0.1, x: 0.1 }, 'o']]),
  buff: C(0.2, 0.42, [[-0.06, { crouch: 0.16, lean: 0.16, rs: 0.2, ls: 0.2, wy: -0.1 }, 'o'], [0.1, { y: 0.14, lean: -0.2, rs: -0.5, ro: 0.8, ls: -0.5, lo: 0.8, wy: 0.24, wp: -0.3, nod: -0.2 }, 'o'], [0.2, { lean: -0.12, rs: -0.4, ro: 0.6, ls: -0.4, lo: 0.6, wy: 0.16, wp: -0.2, nod: -0.14 }, 's']]),
};
const jabR = C(0.26, 0.3, [[-0.1, { rs: 0.5, re: -0.6, twist: -0.6, x: -0.1 }, 'o'], [0, { rs: -1.05, re: 1.1, twist: 0.66, x: 0.95, lean: 0.24 }, 'i'], [0.09, { rs: -1.05, re: 1.1, twist: 0.7, x: 0.98, lean: 0.24 }, 'o']]);
const swipeR = C(0.32, 0.36, [[-0.12, { rs: -0.6, ro: 1.3, re: 0.5, twist: -0.9 }, 'o'], [0, { rs: -0.7, ro: 0.0, re: 0.9, twist: 0.6, x: 0.9, lean: 0.2 }, 'i'], [0.12, { rs: -0.7, ro: -0.4, re: 0.9, twist: 1.0, x: 0.9, lean: 0.2 }, 'o']]);

// 對手：basic 輪著用；special 以招式 id 對應；hold 是蓄力時維持的姿勢
export const FOE = {
  bucket: { basic: [jabR, mirror(swipeR)] },
  rotor: { basic: [
    C(0.26, 0.3, [[-0.1, { y: 0.34, x: -0.16, pitch: -0.3, rs: -0.9, ls: -0.9 }, 'o'], [0, { y: -0.3, x: 1.25, pitch: 0.55, rs: -0.4, re: 0.5, ls: -0.4, le: 0.5, roll: 0.3 }, 'i'], [0.1, { y: -0.24, x: 1.1, pitch: 0.3, rs: 0.2, ls: 0.2, roll: 0.5 }, 'o']]),
    C(0.26, 0.3, [[-0.1, { y: 0.2, z: 0.36, yaw: -0.8 }, 'o'], [0, { y: -0.2, x: 1.2, z: -0.1, yaw: 0.9, rs: -0.9, ro: 0.8, re: 0.8, pitch: 0.2 }, 'i'], [0.12, { y: -0.1, x: 1.0, z: -0.4, yaw: 2.0, rs: -0.8, ro: 1.0, re: 0.8 }, 'o']])] },
  dozer: { basic: [
    C(0.42, 0.46, [[-0.16, { wy: 0.86, wz: -0.06, wp: -0.5, lean: -0.2, x: -0.18 }, 'o'], [0, { wy: 0.02, wz: 0.26, wp: 0.3, lean: 0.22, x: 0.8 }, 'i'], [0.14, { wy: -0.02, wz: 0.24, wp: 0.36, lean: 0.24, x: 0.82 }, 'o']]),
    C(0.4, 0.44, [[-0.16, { wz: -0.22, wy: 0.12, x: -0.42, lean: -0.08 }, 'o'], [0, { wz: 0.2, wy: 0.2, x: 1.0, lean: 0.16 }, 'i'], [0.14, { wz: 0.1, wy: 0.3, x: 0.96, lean: 0.1 }, 'o']])] },
  acid: { basic: [
    C(0.32, 0.36, [[-0.13, { tail: -0.42, lean: -0.14, x: -0.16 }, 'o'], [0, { tail: 1.0, x: 0.5, lean: 0.14, crouch: 0.06 }, 'i'], [0.1, { tail: 1.02, x: 0.5, lean: 0.14, crouch: 0.06 }, 'o']])],
    spit: C(0.42, 0.5, [[-0.18, { tail: -0.5, lean: -0.24, y: 0.06, rs: -0.4, ls: -0.4, ro: 0.5, lo: 0.5 }, 'o'], [0, { tail: 0.42, lean: 0.1, x: 0.1, rs: -0.4, ls: -0.4, ro: 0.6, lo: 0.6 }, 'i'], [0.28, { tail: 0.36, lean: 0.08, x: 0.1, rs: -0.4, ls: -0.4, ro: 0.6, lo: 0.6 }, 'l']]) },
  tower: { basic: [
    C(0.28, 0.34, [[-0.1, { rs: -0.9, ro: 0.5, re: -0.4, lean: -0.1, twist: -0.3 }, 'o'], [0, { rs: -0.95, re: 0.8, twist: 0.4, lean: 0.16, x: 0.1 }, 'i'], [0.14, { rs: -0.95, re: 0.8, twist: 0.4, lean: 0.14, x: 0.1 }, 'o']]),
    mirror(C(0.28, 0.34, [[-0.1, { rs: -0.9, ro: 0.5, re: -0.4, lean: -0.1, twist: -0.3 }, 'o'], [0, { rs: -0.95, re: 0.8, twist: 0.4, lean: 0.16, x: 0.1 }, 'i'], [0.14, { rs: -0.95, re: 0.8, twist: 0.4, lean: 0.14, x: 0.1 }, 'o']]))],
    storm: C(0.2, 0.6, [[-0.08, { rs: -2.2, ls: -2.2, ro: 0.5, lo: 0.5, re: 0.9, le: 0.9, lean: -0.3, y: 0.3 }, 'o'], [0, { rs: -0.95, ls: -0.95, re: 0.9, le: 0.9, lean: 0.36, x: 0.24 }, 'i'], [0.3, { rs: -0.95, ls: -0.95, re: 0.9, le: 0.9, lean: 0.3, x: 0.2 }, 'o']]),
    hold: { rs: -2.1, ls: -2.1, ro: 0.42, lo: 0.42, re: 0.8, le: 0.8, lean: -0.1, y: 0.22, nod: -0.1 } },
  smash: { basic: [
    C(0.38, 0.44, [[-0.15, { wy: 0.3, wp: -0.4, wr: -0.6, twist: -0.6, x: -0.08 }, 'o'], [0, { wy: 0.0, wz: 0.16, wp: 1.15, wr: 0.3, twist: 0.4, x: 0.72, lean: 0.24 }, 'i'], [0.14, { wy: -0.08, wz: 0.16, wp: 1.3, wr: 0.36, twist: 0.5, x: 0.74, lean: 0.28 }, 'o']]),
    C(0.38, 0.44, [[-0.15, { wx: -0.3, wy: 0.1, wr: 1.4, wp: 0.3, twist: -1.0 }, 'o'], [0, { wx: 0.1, wz: 0.2, wr: 0.5, wp: 1.2, wa: 0.4, twist: 0.5, x: 0.7, lean: 0.14 }, 'i'], [0.16, { wx: 0.3, wz: 0.14, wr: 0.1, wp: 1.1, wa: 0.9, twist: 1.1, x: 0.7, lean: 0.14 }, 'o']])],
    slam: C(0.24, 0.7, [[-0.1, { wy: 0.9, wz: -0.3, wp: -0.75, wr: 0.42, lean: -0.36, y: 0.62, x: 0.2 }, 'o'], [0, { wy: -0.1, wz: 0.3, wp: 1.62, wr: 0.42, lean: 0.56, x: 0.92, crouch: 0.24 }, 'i'], [0.34, { wy: -0.12, wz: 0.3, wp: 1.66, wr: 0.42, lean: 0.58, x: 0.92, crouch: 0.26 }, 'o']]),
    hold: { wy: 0.62, wz: -0.3, wp: -0.55, wr: 0.42, lean: -0.24, crouch: 0.14 } },
  champ: { basic: [jabR, mirror(jabR)],
    combo: C(0.36, 0.4, [[-0.12, { x: 0.1, crouch: 0.16, lean: 0.2 }, 'o'], [0, { x: 0.3, lean: 0.1 }, 'o']], { hits: [jabR, mirror(jabR), swipeR], gap: 0.17 }),
    press: C(0.24, 0.62, [[-0.1, { rs: -2.5, ls: -2.5, re: 0.4, le: 0.4, ro: -0.1, lo: -0.1, lean: -0.36, y: 0.7, x: 0.3 }, 'o'], [0, { rs: -0.45, ls: -0.45, re: 0.9, le: 0.9, lean: 0.66, x: 1.02, crouch: 0.28 }, 'i'], [0.26, { rs: -0.4, ls: -0.4, re: 0.9, le: 0.9, lean: 0.7, x: 1.02, crouch: 0.3 }, 'o']]),
    hold: { rs: -2.3, ls: -2.3, re: 0.3, le: 0.3, ro: -0.08, lo: -0.08, lean: -0.2, crouch: 0.16 } },
};

// 反應：挨打、閃開、擋下
export const REACT = {
  flinch: C(0.02, 0.34, [[0.05, { x: -0.16, lean: -0.24, nod: -0.24, sq: 0.03 }, 'o'], [0.14, { x: -0.14, lean: -0.12, nod: -0.05 }, 's']]),
  heavy: C(0.02, 0.62, [[0.07, { x: -0.62, lean: -0.5, nod: -0.4, y: 0.12, sq: 0.06, rs: -0.3, ls: -0.3, ro: 0.5, lo: 0.5, wy: 0.12 }, 'o'], [0.3, { x: -0.5, lean: -0.1, crouch: 0.16 }, 's']]),
  dodgeL: C(0.16, 0.34, [[0, { z: 0.62, x: -0.24, roll: -0.26, lean: 0.1, y: 0.12 }, 'o'], [0.12, { z: 0.6, x: -0.2, roll: -0.14, crouch: 0.1 }, 's']]),
  dodgeR: C(0.16, 0.34, [[0, { z: -0.62, x: -0.24, roll: 0.26, lean: 0.1, y: 0.12 }, 'o'], [0.12, { z: -0.6, x: -0.2, roll: 0.14, crouch: 0.1 }, 's']]),
  block: C(0.14, 0.32, [[0, { ls: -0.42, lt: -0.5, lo: -0.3, lean: 0.12, crouch: 0.12, twist: 0.3, wy: 0.16 }, 'o'], [0.06, { ls: -0.4, lt: -0.5, lo: -0.3, x: -0.18, lean: -0.02, crouch: 0.14, twist: 0.26, wy: 0.14 }, 'o']]),
  parry: C(0.12, 0.3, [[0, { rs: -0.9, ro: 0.5, re: 0.2, twist: 0.24, wy: 0.3, wp: -0.6, lean: 0.05 }, 'o'], [0.07, { rs: -1.2, ro: 0.9, re: 0.2, twist: -0.1, wy: 0.4, wp: -0.8, x: -0.08 }, 'o']]),
  counter: C(0.05, 0.3, [[0, { x: 0.5, twist: 0.6, rs: -0.9, re: 0.8, lean: 0.2 }, 'o'], [0.1, { x: 0.52, twist: 0.6, rs: -0.9, re: 0.8, lean: 0.2 }, 'o']]),
};
