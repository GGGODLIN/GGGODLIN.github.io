// 拾荒者：模型隨裝備改變，動作用 IK 算出來，武器真的掃過它打到的角度。
import * as THREE from './three.js';
import { ball, box, lathe, mixc, plate, rows, sheet, tube } from './geo.js';
import { Rig, aimHand, clamp01, damp, lerp, reach, smooth01, track } from './rig.js';
import { uber } from './materials.js';
import { trailColor, weaponGeometry } from './gear.js';
import { QUALITIES } from '../rules/index.js';

const V = THREE.Vector3;
const BONES = {
  root: [null, 0, 0, 0],
  hips: ['root', 0, 0.80, 0], spine: ['hips', 0, 0.12, 0], chest: ['spine', 0, 0.20, 0], head: ['chest', 0, 0.31, 0.02],
  armR: ['chest', -0.21, 0.18, 0], foreR: ['armR', 0, -0.25, 0], handR: ['foreR', 0, -0.24, 0],
  armL: ['chest', 0.21, 0.18, 0], foreL: ['armL', 0, -0.25, 0], handL: ['foreL', 0, -0.24, 0],
  thighR: ['hips', -0.1, -0.03, 0], shinR: ['thighR', 0, -0.37, 0], thighL: ['hips', 0.1, -0.03, 0], shinL: ['thighL', 0, -0.37, 0],
  tail1: ['chest', 0.12, 0.27, -0.09], tail2: ['tail1', 0.02, -0.2, -0.05], tail3: ['tail2', 0.01, -0.22, -0.03],
  pack: ['chest', 0, 0.02, -0.15], loot: ['pack', 0, 0.16, -0.1],
};
const NAVY = '#2456a0', NAVY_D = '#16315e', CREAM = '#fbf3e0', RED = '#e0342a', RED_D = '#9c1f1c', SKIN = '#e3ab7f', TEAL = '#2f8f86', TEAL_D = '#1d5f5b', BOOT = '#7a4a2a', PACK = '#5f7d3a', PACK_D = '#3b5026', ORANGE = '#f07f1c', BAND = '#1f2a38', GLASS = '#36c3d8';
const CLOTH = [0.9, 0, 0], PAINT = [0.45, 0.15, 0];
/** 四種防具的底色。皮是棕、布是白藍條、鋼板是漆過的貨櫃鐵皮、動力是黃黑的工程機具。 */
const MATS = {
  leather: { base: '#a5622f', dark: '#6b3b1c', trim: '#f0d9ab', mat: [0.7, 0.03, 0] },
  shade: { base: '#f6efdd', dark: '#c9bfa6', trim: '#1f9fb0', mat: [0.92, 0, 0] },
  plate: { base: '#cf4b33', dark: '#474e55', trim: '#f3e8cf', mat: [0.5, 0.1, 0] },
  power: { base: '#f6b81c', dark: '#30363d', trim: '#ff7d33', mat: [0.4, 0.2, 0] },
};
export const matOf = (it) => {
  if (!it) return null;
  const k = it.tpl.split(' ')[0].toLowerCase(), m = MATS[k], old = it.q === 0 ? 0.45 : 0;
  return { ...m, kind: k, q: it.q, hard: k === 'plate' || k === 'power', base: mixc(m.base, '#8a5a3a', old), dark: mixc(m.dark, '#4e2f1c', old), trim: it.q >= 2 ? mixc(m.trim, QUALITIES[it.q].color, 0.8) : mixc(m.trim, '#8a5a3a', old), trimMat: [0.42, 0.15, it.q >= 6 ? 0.2 : 0] };
};
export const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const HALF = Math.PI / 2;

/** @param {Record<string, any>} equip @param {string|null} only 只做某個欄位（物品圖示用） */
export function heroRig(equip, only = null) {
  const r = new Rig(BONES), I = r.index, want = (slot) => !only || only === slot, body = !only;
  const H = matOf(equip.head), B = matOf(equip.body), G = matOf(equip.hands), L = matOf(equip.legs), F = matOf(equip.feet);
  const torso = (x, y) => { const t = ss(1.0, 1.16, y); return [[I.spine, 1 - t], [I.chest, t]]; };
  const skirt = (x, y) => { const t = ss(0.84, 0.5, y) * 0.9, w = ss(0.09, -0.09, x); return [[I.hips, 1 - t], [I.thighR, t * w], [I.thighL, t * (1 - w)]]; };
  /** 護目鏡：兩片圓鏡片加一條帶子。 */
  const goggles = (y, z, band, rim, glass = GLASS, R = 0.186) => {
    r.on('head', lathe([[R, -0.026], [R + 0.011, -0.02], [R + 0.011, 0.02], [R, 0.026]], 22), { at: [0, y, -0.012], color: band, mat: CLOTH });
    for (const s of [-1, 1]) r.on('head', lathe([[0.03, -0.01], [0.062, 0], [0.066, 0.03], [0.054, 0.046], [0.047, 0.034], [0, 0.036]], 16), { at: [s * 0.066, y, z], rot: [HALF, s * 0.3, 0], color: (x, yy, zz) => (Math.hypot(x, zz) < 0.049 && yy > 0.02 ? glass : rim), mat: (x, yy, zz) => (Math.hypot(x, zz) < 0.049 && yy > 0.02 ? [0.1, 0.2, 0] : [0.4, 0.4, 0]) });
  };
  /** 包住頭的布：頂上一球，後面垂到肩膀。 */
  const wrapHead = (c, c2, drape = 0.36, wide = 3.5) => {
    r.on('head', ball(0.182, 0.176, 0.19, 18, 11), { at: [0, 0.137, -0.014], color: (x, y, z) => (z > 0.08 && y < 0.17 ? SKIN : Math.sin(y * 44 + x * 9) > 0.5 && c2 ? c2 : c), mat: CLOTH });
    r.on('head', sheet((u, v) => { const a = Math.PI + (u - 0.5) * wide, R = 0.186 + v * 0.055 + 0.012 * Math.sin(u * 27) * v; return [Math.sin(a) * R, 0.2 - v * drape, Math.cos(a) * R - 0.012 - v * 0.02]; }, 18, 7, { thick: 0.014 }), { color: (x, y) => (c2 && (y < 0.2 - drape + 0.05 || Math.sin(y * 44) > 0.62) ? c2 : c), mat: CLOTH });
  };

  if (body) {
    // 外套、腰帶、褲子
    r.on('spine', lathe([[0.135, -0.17], [0.155, -0.05], [0.178, 0.08], [0.2, 0.22], [0.172, 0.33], [0.075, 0.4]], 16, { sz: 0.78 }), { color: (x, y, z) => (z > 0 && Math.abs(x) < 0.035 ? CREAM : mixc(NAVY_D, NAVY, ss(-0.15, 0.3, y))), mat: CLOTH, bone: torso });
    r.on('hips', lathe([[0.235, -0.24], [0.225, -0.2], [0.188, -0.06], [0.15, 0.07]], 18, { sz: 0.86 }), { color: (x, y) => (y < -0.205 ? CREAM : mixc(NAVY_D, NAVY, ss(-0.3, 0.05, y))), mat: CLOTH, bone: skirt });
    r.on('spine', lathe([[0.158, -0.14], [0.176, -0.12], [0.176, -0.06], [0.156, -0.04]], 16, { sz: 0.84 }), { color: BOOT, mat: [0.7, 0, 0] }); r.on('spine', box(0.07, 0.07, 0.03, 0.01), { at: [0, -0.09, 0.15], color: '#e8c25a', mat: [0.35, 0.6, 0] });
    for (const s of [-1, 1]) r.on('hips', box(0.1, 0.12, 0.07, 0.02), { at: [0.17 * s, 0.0, 0.06], rot: [0, 0.6 * s, 0], color: s < 0 ? '#8a5a33' : PACK, mat: CLOTH });
    // 臉、圍巾
    r.on('head', lathe([[0.065, -0.12], [0.06, 0.02]], 8), { color: SKIN, mat: [0.7, 0, 0] });
    if (!H) { wrapHead(CREAM, '#36a3b5'); r.on('head', lathe([[0.184, -0.018], [0.2, -0.012], [0.2, 0.012], [0.182, 0.018]], 22), { at: [0, 0.215, -0.014], rot: [-0.12, 0, 0], color: RED, mat: CLOTH }); goggles(0.13, 0.15, BAND, '#d9a23a'); }
    r.on('chest', lathe([[0.1, 0.17], [0.172, 0.19], [0.196, 0.25], [0.18, 0.315], [0.12, 0.345], [0.09, 0.3]], 18, { sz: 0.94, wobble: (u, y) => 1 + 0.05 * Math.sin(u * 6.283 * 5 + y * 30) }), { color: (x, y) => mixc(RED_D, RED, ss(0.16, 0.28, y)), mat: CLOTH });
    r.on('head', lathe([[0.12, -0.075], [0.162, -0.05], [0.172, 0.02], [0.16, 0.06]], 16, { from: -1.25, to: 1.25 }), { at: [0, 0.03, 0.004], color: RED, mat: CLOTH });
    // 圍巾尾巴：跑起來會飛
    const tail = (dx, w, len) => r.on('chest', sheet((u, v) => [0.12 + dx + (u - 0.5) * w * (0.8 + v * 0.5) + v * 0.03, 0.29 - v * len, -0.1 - v * 0.09 + Math.sin(u * 7 + v * 3) * 0.014], 4, 12, { thick: 0.014 }), { color: (x, y) => (y < 0.29 - len * 0.93 ? CREAM : mixc(RED, RED_D, ss(0.2, -0.4, y) * 0.5)), mat: CLOTH, bone: (x, y) => { const k = 1.41 - y, a = ss(0.02, 0.14, k), b = ss(0.16, 0.34, k), c = ss(0.36, 0.56, k); return [[I.chest, 1 - a], [I.tail1, a * (1 - b)], [I.tail2, a * b * (1 - c)], [I.tail3, a * b * c]]; } });
    tail(0, 0.13, 0.66); tail(-0.09, 0.1, 0.5);
    // 手腳
    for (const [U, D, H2] of [['armR', 'foreR', 'handR'], ['armL', 'foreL', 'handL']]) {
      r.on(U, tube([[0, 0.04, 0], [0, -0.1, 0], [0, -0.26, 0]], [0.08, 0.07, 0.064], 9), { color: NAVY, mat: CLOTH }); r.on(D, tube([[0, 0.02, 0], [0, -0.09, 0], [0, -0.13, 0]], [0.065, 0.064, 0.074], 9), { color: (x, y) => (y < -0.09 ? CREAM : NAVY), mat: CLOTH }); r.on(D, tube([[0, -0.1, 0], [0, -0.22, 0]], [0.046, 0.042], 8), { color: SKIN, mat: [0.7, 0, 0] });
      r.on(H2, ball(0.052, 0.062, 0.05, 8, 6), { at: [0, -0.01, 0], color: G ? G.dark : SKIN, mat: [0.7, 0, 0] });
    }
    for (const [T, S] of [['thighR', 'shinR'], ['thighL', 'shinL']]) {
      r.on(T, tube([[0, 0.03, 0], [0, -0.2, 0], [0, -0.38, 0]], [0.1, 0.092, 0.076], 9), { color: (x, y) => mixc(TEAL_D, TEAL, ss(-0.4, 0, y)), mat: CLOTH }); r.on(S, tube([[0, 0.01, 0], [0, -0.14, -0.01], [0, -0.26, 0]], [0.076, 0.076, 0.07], 9), { color: TEAL, mat: CLOTH });
      if (!F) { r.on(S, lathe([[0.06, -0.39], [0.066, -0.3], [0.078, -0.2], [0.084, -0.18], [0.07, -0.17]], 10), { color: (x, y) => (y > -0.2 ? CREAM : BOOT), mat: [0.75, 0, 0] }); r.on(S, ball(0.066, 0.056, 0.125, 10, 6), { at: [0, -0.37, 0.05], color: BOOT, mat: [0.75, 0, 0] }); r.on(S, box(0.12, 0.03, 0.23, 0.012), { at: [0, -0.405, 0.045], color: '#2b221c', mat: CLOTH }); }
    }
    // 背包：空的時候就這麼大，裝了東西上面會越堆越高
    r.on('pack', box(0.35, 0.4, 0.19, 0.06), { at: [0, 0.03, -0.09], color: (x, y) => mixc(PACK_D, PACK, ss(-0.2, 0.2, y)), mat: CLOTH }); r.on('pack', box(0.37, 0.15, 0.21, 0.05), { at: [0, 0.18, -0.1], color: mixc(PACK, '#ffffff', 0.1), mat: CLOTH }); r.on('pack', box(0.22, 0.16, 0.08, 0.03), { at: [0, -0.06, -0.21], color: mixc(PACK, '#ffffff', 0.06), mat: CLOTH });
    for (const s of [-1, 1]) { r.on('pack', box(0.035, 0.3, 0.02, 0.008), { at: [s * 0.1, 0.06, -0.205], color: BOOT, mat: CLOTH }); r.on('pack', box(0.05, 0.05, 0.02, 0.008), { at: [s * 0.1, 0.09, -0.215], color: '#e8c25a', mat: [0.35, 0.6, 0] }); r.on('chest', tube([[0.12 * s, 0.22, -0.13], [0.135 * s, 0.27, 0.0], [0.12 * s, 0.15, 0.155], [0.13 * s, -0.04, 0.14], [0.17 * s, -0.12, -0.05]], 0.022, 6, { flat: 0.5 }), { color: BOOT, mat: CLOTH }); }
    r.on('pack', tube([[-0.21, 0, 0], [0.21, 0, 0]], 0.066, 10), { at: [0, -0.22, -0.1], color: (x) => (Math.abs(Math.abs(x) - 0.12) < 0.018 ? BOOT : ORANGE), mat: CLOTH });
    r.on('loot', ball(0.22, 0.2, 0.17, 12, 8, (d) => 1 + 0.07 * Math.sin(d[0] * 9 + d[1] * 5)), { at: [0, 0.14, 0], color: '#cfa468', mat: CLOTH }); r.on('loot', tube([[-0.15, 0.05, 0.02], [-0.2, 0.5, 0.0]], 0.03, 7), { color: '#c3ccd2', mat: [0.35, 0.7, 0] }); r.on('loot', box(0.2, 0.16, 0.16, 0.02), { at: [0.1, 0.32, 0.0], rot: [0.2, 0.4, -0.2], color: '#2f9fd0', mat: PAINT }); r.on('loot', lathe([[0, 0], [0.07, 0], [0.07, 0.22], [0.03, 0.26], [0.03, 0.3], [0, 0.3]], 10), { at: [-0.04, 0.24, -0.02], rot: [-0.3, 0, 0.3], color: RED, mat: PAINT });
  }

  // ── 頭 ──
  if (want('head') && H) {
    if (H.kind === 'leather') { // 飛行帽：皮帽加護耳，護目鏡推在額頭上
      r.on('head', ball(0.184, 0.182, 0.194, 18, 11), { at: [0, 0.135, -0.01], color: (x, y, z) => (body && z > 0.09 && y < 0.15 ? SKIN : Math.abs(x) < 0.03 ? H.dark : H.base), mat: H.mat }); for (const s of [-1, 1]) { r.on('head', plate([[-0.07, 0.1], [0.07, 0.1], [0.05, -0.12], [-0.03, -0.13]], 0.05, 0.016), { at: [s * 0.172, 0.06, -0.01], rot: [0, s * HALF, 0], color: H.base, mat: H.mat }); r.on('head', ball(0.03, 0.03, 0.02, 8, 5), { at: [s * 0.198, 0.12, -0.01], color: H.trim, mat: H.trimMat }); }
      r.on('head', lathe([[0.18, -0.02], [0.205, -0.01], [0.205, 0.03], [0.178, 0.04]], 20, { from: 0.8, to: 5.48 }), { at: [0, 0.02, -0.01], color: H.trim, mat: CLOTH }); goggles(0.2, 0.13, H.dark, H.trim, GLASS, 0.18);
    } else if (H.kind === 'shade') { // 防砂頭巾：一圈一圈纏起來，前面垂一片
      if (body) wrapHead(H.base, H.trim, 0.42, 3.9); else r.on('head', ball(0.17, 0.16, 0.18, 14, 9), { at: [0, 0.13, -0.01], color: H.dark, mat: CLOTH });
      for (let k = 0; k < 4; k++) r.on('head', lathe([[0.15, -0.035], [0.215 - k * 0.018, -0.02], [0.22 - k * 0.018, 0.012], [0.15, 0.036]], 20), { at: [0, 0.175 + k * 0.042, -0.014], rot: [(k % 2 ? 1 : -1) * 0.12 - 0.1, 0, (k % 2 ? 1 : -1) * 0.14], color: k % 2 ? H.trim : H.base, mat: CLOTH });
      if (only) r.on('head', sheet((u, v) => { const a = Math.PI + (u - 0.5) * 3.9, R = 0.19 + v * 0.06 + 0.012 * Math.sin(u * 27) * v; return [Math.sin(a) * R, 0.2 - v * 0.42, Math.cos(a) * R]; }, 18, 7, { thick: 0.014 }), { color: (x, y) => (y < -0.17 || Math.sin(y * 44) > 0.62 ? H.trim : H.base), mat: CLOTH }); goggles(0.13, 0.15, BAND, H.trim);
    } else if (H.kind === 'plate') { // 焊工面罩：一整片掀不起來的鋼板，中間一條黑玻璃
      r.on('head', ball(0.186, 0.182, 0.194, 16, 10), { at: [0, 0.137, -0.016], color: H.dark, mat: CLOTH }); r.on('head', plate([[-0.15, 0.19], [0.15, 0.19], [0.185, 0.05], [0.15, -0.13], [0.06, -0.19], [-0.06, -0.19], [-0.15, -0.13], [-0.185, 0.05]], 0.05, 0.022), { at: [0, 0.125, 0.165], rot: [-0.08, 0, 0], color: (x, y) => (y < -0.1 && Math.abs((x + y * 0.8) % 0.09) < 0.03 ? CREAM : H.base), mat: H.mat });
      for (const s of [-1, 1]) { r.on('head', plate([[-0.1, 0.17], [0.1, 0.13], [0.09, -0.1], [-0.08, -0.13]], 0.03, 0.012), { at: [s * 0.18, 0.13, 0.06], rot: [0, s * 1.25, 0], color: mixc(H.base, H.dark, 0.3), mat: H.mat }); r.on('head', lathe([[0, -0.02], [0.04, -0.02], [0.04, 0.02], [0, 0.02]], 10), { at: [s * 0.198, 0.17, -0.02], rot: [0, 0, HALF], color: H.trim, mat: H.trimMat }); }
      r.on('head', box(0.24, 0.1, 0.03, 0.012), { at: [0, 0.16, 0.195], rot: [-0.08, 0, 0], color: H.trim, mat: H.trimMat }); r.on('head', box(0.2, 0.062, 0.03, 0.008), { at: [0, 0.16, 0.203], rot: [-0.08, 0, 0], color: '#101820', mat: [0.08, 0.3, 0] }); r.on('head', box(0.05, 0.02, 0.36, 0.008), { at: [0, 0.32, -0.01], rot: [0.05, 0, 0], color: H.dark, mat: CLOTH });
    } else { // 動力頭盔：工程安全帽加耳罩、天線
      r.on('head', ball(0.2, 0.2, 0.215, 18, 11), { at: [0, 0.14, -0.014], color: (x, y) => (Math.abs(x) < 0.045 && y > 0.03 ? H.trim : H.base), mat: H.mat }); r.on('head', sheet((u, v) => { const a = (u - 0.5) * 1.9, y = 0.11 - v * 0.2, R = 0.219 - Math.abs(y - 0.03) * 0.16; return [Math.sin(a) * R * 0.95, y, Math.cos(a) * R]; }, 12, 5, { thick: 0.02 }), { at: [0, 0.1, -0.004], color: '#17202a', mat: [0.08, 0.3, 0] }); r.on('head', lathe([[0.2, -0.012], [0.255, -0.02], [0.258, -0.006], [0.2, 0.02]], 22, { sz: 1.12, from: -1.2, to: 1.2 }), { at: [0, 0.225, 0], rot: [0.12, 0, 0], color: H.base, mat: H.mat });
      for (const s of [-1, 1]) { r.on('head', lathe([[0, -0.03], [0.07, -0.03], [0.078, 0], [0.066, 0.036], [0, 0.04]], 14), { at: [s * 0.2, 0.12, -0.01], rot: [0, 0, -s * HALF], color: H.dark, mat: H.mat }); r.on('head', lathe([[0, 0.036], [0.04, 0.04], [0.036, 0.052], [0, 0.054]], 12), { at: [s * 0.2, 0.12, -0.01], rot: [0, 0, -s * HALF], color: H.trim, mat: H.trimMat }); } r.on('head', tube([[0.21, 0.16, -0.03], [0.235, 0.36, -0.07], [0.25, 0.5, -0.13]], [0.011, 0.008, 0.005], 5), { color: H.dark, mat: H.mat }); r.on('head', ball(0.02, 0.02, 0.02, 7, 5), { at: [0.25, 0.5, -0.13], color: H.trim, mat: H.trimMat });
    }
  }
  // ── 身 ──
  if (want('body') && B) {
    if (B.kind === 'leather') { // 皮夾克：毛領、拉鍊敞著
      r.on('spine', lathe([[0.17, -0.12], [0.182, -0.04], [0.204, 0.12], [0.216, 0.22], [0.186, 0.33]], 16, { sz: 0.8, from: 0.32, to: 5.96 }), { color: (x, y) => (y < -0.09 ? B.trim : mixc(B.dark, B.base, ss(-0.1, 0.24, y))), mat: B.mat, bone: torso }); r.on('chest', lathe([[0.1, 0.11], [0.205, 0.1], [0.236, 0.155], [0.2, 0.22], [0.12, 0.225]], 18, { sz: 0.92, wobble: (u, y) => 1 + 0.045 * Math.sin(u * 6.283 * 11 + y * 60) }), { color: B.trim, mat: CLOTH });
      for (const U of ['armR', 'armL']) r.on(U, tube([[0, 0.05, 0], [0, -0.1, 0], [0, -0.25, 0]], [0.094, 0.084, 0.078], 10), { color: B.base, mat: B.mat }); for (const s of [-1, 1]) r.on('spine', box(0.085, 0.09, 0.02, 0.01), { at: [s * 0.115, 0.09, 0.142], rot: [0, s * 0.5, 0], color: B.dark, mat: B.mat, bone: torso });
    } else if (B.kind === 'shade') { // 防砂衣：披到大腿的斗蓬
      r.on('chest', lathe(rows([[0.33, -0.36], [0.325, -0.32], [0.27, -0.06], [0.235, 0.1], [0.17, 0.22], [0.1, 0.27]], 0.02), 24, { sz: 0.86, wobble: (u, y) => 1 + 0.05 * Math.sin(u * 6.283 * 6) * ss(0.1, -0.35, y) }), { color: (x, y) => (y < -0.31 || Math.abs(y + 0.21) < 0.022 || Math.abs(y + 0.13) < 0.01 ? B.trim : mixc(B.dark, B.base, ss(-0.4, 0, y))), mat: CLOTH, bone: torso });
    } else if (B.kind === 'plate') { // 鋼板背心：前後兩塊切下來的船殼，皮帶綁著，肩上是半截輪胎
      for (const [z, rx] of [[0.17, -0.06], [-0.13, 0.05]]) r.on('spine', plate([[-0.15, 0.3], [-0.07, 0.3], [-0.05, 0.25], [0.05, 0.25], [0.07, 0.3], [0.15, 0.3], [0.185, 0.18], [0.175, -0.08], [-0.175, -0.08], [-0.185, 0.18]], 0.045, 0.014), { at: [0, 0.02, z], rot: [rx, 0, 0], color: (x, y) => (Math.abs(y - 0.2) < 0.014 && Math.abs(x) < 0.12 ? CREAM : y < -0.045 ? mixc(B.base, '#7a4a2e', 0.6) : B.base), mat: B.mat, bone: torso }).on('spine', box(0.35, 0.09, 0.056, 0.012), { at: [0, 0.08, z], rot: [rx, 0, 0], color: B.trim, mat: B.trimMat, bone: torso }); for (const [x, y] of [[-0.14, 0.24], [0.14, 0.24], [-0.14, -0.03], [0.14, -0.03]]) r.on('spine', ball(0.017, 0.017, 0.012, 6, 4), { at: [x, y, 0.2], color: B.dark, mat: B.mat, bone: torso });
      for (const [s, U] of [[-1, 'armR'], [1, 'armL']]) { r.on('spine', box(0.03, 0.05, 0.28, 0.01), { at: [s * 0.18, 0.05, 0.02], color: BOOT, mat: CLOTH, bone: torso }); r.on(U, lathe([[0.07, -0.09], [0.128, -0.085], [0.142, -0.02], [0.128, 0.045], [0.06, 0.07]], 12, { wobble: (u) => 1 + (Math.sin(u * 6.283 * 9) > 0 ? 0.04 : 0) }), { at: [0.02 * s, 0.03, 0], rot: [0, 0, -0.3 * s], color: '#33363a', mat: [0.95, 0, 0] }); r.on(U, lathe([[0, 0.05], [0.08, 0.055], [0.07, 0.075], [0, 0.085]], 10), { at: [0.02 * s, 0.03, 0], rot: [0, 0, -0.3 * s], color: B.trim, mat: B.trimMat }); }
    } else { // 動力骨架：背著的機具，沿手臂有油壓桿
      r.on('spine', box(0.32, 0.3, 0.1, 0.03), { at: [0, 0.13, 0.13], color: B.base, mat: B.mat, bone: torso }); r.on('spine', box(0.18, 0.11, 0.03, 0.01), { at: [0, 0.17, 0.185], color: B.dark, mat: B.mat, bone: torso }); for (let k = 0; k < 3; k++) r.on('spine', box(0.036, 0.075, 0.02, 0.005), { at: [-0.05 + k * 0.05, 0.17, 0.2], color: k === 1 ? '#ffffff' : B.trim, mat: B.trimMat, bone: torso }); r.on('spine', lathe([[0.18, -0.13], [0.205, -0.11], [0.205, -0.03], [0.18, -0.01]], 16, { sz: 0.86 }), { color: B.dark, mat: B.mat, bone: torso });
      for (const [s, U, D] of [[-1, 'armR', 'foreR'], [1, 'armL', 'foreL']]) { r.on(U, box(0.17, 0.12, 0.2, 0.04), { at: [0.03 * s, 0.05, 0], rot: [0, 0, -0.2 * s], color: B.base, mat: B.mat }); r.on(U, box(0.05, 0.05, 0.21, 0.01), { at: [0.05 * s, 0.05, 0], rot: [0, 0, -0.2 * s], color: B.trim, mat: B.trimMat }); r.on(U, tube([[0.1 * s, 0.02, 0], [0.1 * s, -0.24, 0]], 0.028, 7), { color: (x, y) => (y < -0.1 ? '#e6ecee' : B.dark), mat: [0.35, 0.6, 0] }); r.on(U, lathe([[0, -0.05], [0.05, -0.05], [0.05, 0.05], [0, 0.05]], 10), { at: [0.085 * s, -0.25, 0], rot: [0, 0, HALF], color: B.base, mat: B.mat }); r.on(D, tube([[0.088 * s, 0, 0], [0.08 * s, -0.19, 0]], 0.024, 7), { color: B.dark, mat: B.mat }); }
    }
  }
  // ── 手 ──
  if (want('hands') && G) for (const [s, D, H2] of only ? [[1, 'foreL', 'handL']] : [[-1, 'foreR', 'handR'], [1, 'foreL', 'handL']]) {
    const w = G.kind === 'power' ? 1.42 : G.hard ? 1.16 : 1.04;
    r.on(D, lathe([[0.054 * w, -0.23], [0.062 * w, -0.2], [0.08 * w, -0.07], [0.088 * w, -0.045], [0.07 * w, -0.03]], 12), { color: (x, y) => (y > -0.068 || (G.kind === 'shade' && Math.sin(y * 90) > 0.2) ? G.trim : mixc(G.dark, G.base, ss(-0.24, -0.06, y))), mat: G.mat });
    if (G.hard) r.on(D, plate([[-0.05, -0.2], [0.05, -0.2], [0.062, -0.05], [-0.062, -0.05]], 0.03, 0.01), { at: [0.074 * w * s, 0, 0], rot: [0, HALF * s, 0], color: (x, y) => (y > -0.09 ? G.trim : G.base), mat: G.mat }); if (G.kind === 'power') r.on(D, tube([[0.03, -0.05, 0.1], [0.03, -0.2, 0.09]], 0.022, 7), { color: '#e6ecee', mat: [0.35, 0.6, 0] });
    r.on(H2, box(0.096 * w, 0.08, 0.092 * w, 0.026), { at: [0, -0.005, 0], color: G.base, mat: G.mat });
    if (only) { r.on(H2, box(0.1 * w, 0.075, 0.062 * w, 0.02), { at: [0, -0.07, 0.005], color: G.base, mat: G.mat }); for (let k = 0; k < 4; k++) r.on(H2, tube([[(-0.037 + k * 0.0247) * w, -0.09, 0.005], [(-0.039 + k * 0.026) * w, -0.17 + Math.abs(k - 1.5) * 0.012, 0.02]], 0.0135 * w, 7), { color: k % 2 ? G.dark : G.base, mat: G.mat }); r.on(H2, tube([[0.045 * w, -0.03, 0.02], [0.085 * w, -0.08, 0.05]], 0.015 * w, 7), { color: G.base, mat: G.mat }); r.on(H2, box(0.105 * w, 0.02, 0.1 * w, 0.006), { at: [0, -0.045, 0], color: G.trim, mat: G.trimMat }); }
  }
  // ── 腿 ──
  if (want('legs') && L) for (const [s, T, S] of [[-1, 'thighR', 'shinR'], [1, 'thighL', 'shinL']]) {
    const w = L.kind === 'shade' ? 1.24 : 1.08; r.on(T, lathe([[0.082 * w, -0.36], [0.094 * w, -0.3], [0.106 * w, -0.1], [0.106 * w, 0.01]], 12), { color: (x, y) => (L.kind === 'shade' && Math.abs(y + 0.3) < 0.022 ? L.trim : mixc(L.dark, L.base, L.hard ? 0.15 : ss(-0.4, 0, y))), mat: L.hard ? CLOTH : L.mat });
    if (L.kind === 'leather') { r.on(T, plate([[-0.08, 0.02], [0.08, 0.02], [0.08, -0.26], [0, -0.31], [-0.08, -0.26]], 0.024, 0.01), { at: [0.03 * s, -0.02, 0.092], rot: [-0.05, 0.3 * s, 0], color: L.base, mat: L.mat }); r.on(T, box(0.17, 0.026, 0.03, 0.008), { at: [0.03 * s, -0.08, 0.1], rot: [-0.05, 0.3 * s, 0], color: L.trim, mat: L.trimMat }); r.on(T, box(0.05, 0.13, 0.07, 0.015), { at: [0.105 * s, -0.16, 0], color: L.dark, mat: L.mat }); }
    if (L.hard) { r.on(T, plate([[-0.075, 0.02], [0.075, 0.02], [0.085, -0.22], [-0.085, -0.22]], 0.035, 0.012), { at: [0.03 * s, -0.04, 0.1], rot: [-0.06, 0.3 * s, 0], color: (x, y) => (y > -0.05 ? L.trim : L.base), mat: L.mat }); r.on(T, box(0.13, 0.1, 0.07, 0.02), { at: [0, -0.36, 0.07], color: L.trim, mat: L.trimMat }); if (L.kind === 'power') { r.on(T, tube([[0.115 * s, 0, 0], [0.12 * s, -0.34, 0]], 0.03, 7), { color: (x, y) => (y < -0.16 ? '#e6ecee' : L.dark), mat: [0.35, 0.6, 0] }); r.on(S, tube([[0.11 * s, 0, 0], [0.1 * s, -0.28, 0]], 0.026, 7), { color: L.dark, mat: L.mat }); } else r.on(S, plate([[-0.06, -0.03], [0.06, -0.03], [0.05, -0.24], [-0.05, -0.24]], 0.03, 0.01), { at: [0, 0, 0.076], color: L.base, mat: L.mat }); }
  }
  // ── 腳 ──
  if (want('feet') && F) for (const S of ['shinR', 'shinL']) {
    const w = F.kind === 'power' ? 1.34 : F.hard ? 1.16 : 1.04;
    r.on(S, lathe([[0.064 * w, -0.39], [0.066 * w, -0.3], [0.08 * w, -0.15], [0.088 * w, -0.125], [0.07 * w, -0.11]], 12), { color: (x, y) => (y > -0.152 || (F.kind === 'shade' && Math.sin(y * 85) > 0.25) ? F.trim : mixc(F.dark, F.base, ss(-0.4, -0.15, y))), mat: F.mat }); r.on(S, ball(0.07 * w, 0.06, 0.135 * w, 12, 7), { at: [0, -0.368, 0.05], color: (x, y, z) => (F.hard && z > 0.05 ? F.trim : F.base), mat: F.mat }); r.on(S, box(0.135 * w, 0.036, 0.26 * w, 0.012), { at: [0, -0.4, 0.045], color: '#2b2a2c', mat: CLOTH });
    if (F.kind === 'leather') for (let k = 0; k < 3; k++) r.on(S, box(0.07, 0.012, 0.014, 0.004), { at: [0, -0.2 - k * 0.05, 0.072], color: F.trim, mat: CLOTH }); if (F.kind === 'power') r.on(S, box(0.12, 0.14, 0.05, 0.015), { at: [0, -0.23, 0.095], color: F.base, mat: F.mat });
  }
  return r;
}

const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), dirV = new V(), edgeV = new V(), inv = new THREE.Matrix4(), rel = new THREE.Matrix4();
const poleR = new V(-0.7, -0.6, -0.5), poleL = new V(0.7, -0.6, -0.5);

/** 背包展示姿勢：手的位置、武器指向、刃口方向。 */
const SHOW = { spear: [new THREE.Vector3(-0.17, 0.9, 0.32), new THREE.Vector3(0.45, 0.88, 0.05), new THREE.Vector3(-0.88, 0.45, 0)], hand: [new THREE.Vector3(-0.42, 0.98, 0.2), new THREE.Vector3(-0.26, 0.93, 0.24), new THREE.Vector3(-0.95, -0.25, 0)] };

export class Hero {
  constructor(equip) {
    this.group = new THREE.Group();
    this.mat = uber({ rim: 0.3, dyn: true });
    this.wmat = uber({ rim: 0.35, dyn: true });
    this.weapon = new THREE.Mesh(new THREE.BufferGeometry(), this.wmat); this.weapon.castShadow = true;
    this.shield = new THREE.Mesh(new THREE.BufferGeometry(), this.wmat); this.shield.castShadow = true;
    this.phase = 0; this.run = 0; this.lean = 0; this.sideLean = 0; this.tailA = [0.1, 0.05, 0.05]; this.tailS = 0; this.kick = 0; this.lastDir = 0; this.show = 0; this.dig = 0; this.board = 0; this.load = 0; this.bounce = 0;
    this.pose = { hand: new V(-0.3, 0.9, 0.14), dir: new V(-0.2, -0.3, 0.9), edge: new V(-1, 0, 0), left: new V(0.3, 0.95, 0.12) };
    this.dress(equip);
  }

  dress(equip) {
    const old = this.mesh;
    this.mesh = heroRig(equip).build(this.mat);
    const b = (this.b = this.mesh.b);
    const w = equip.main ? weaponGeometry(equip.main) : null;
    this.weapon.geometry.dispose(); this.shield.geometry.dispose();
    this.weapon.geometry = w ? w.geo : new THREE.BufferGeometry(); this.tipLen = w ? w.tip : 0.8;
    b.handR.add(this.weapon);
    const s = equip.off ? weaponGeometry(equip.off) : null;
    this.shield.geometry = s ? s.geo : new THREE.BufferGeometry(); this.hasOff = !!s; this.hasMain = !!w;
    b.foreL.add(this.shield); this.shield.position.set(0.075, -0.15, 0.02); this.shield.rotation.set(0, Math.PI / 2, 0);
    this.trail = trailColor(equip.main); this.tpl = equip.main?.tpl ?? 'Shortsword';
    if (old) { this.group.remove(old); old.geometry.dispose(); old.skeleton.dispose(); }
    this.group.add(this.mesh);
  }

  /**
   * @param {{dt:number, time:number, vx:number, vz:number, dir:number, state:string, t:number, dur:number, combo:number, style:string, skill?:string, dead:boolean, power:number, load?:number, dig?:boolean, board?:boolean, show?:boolean}} o
   */
  update(o) {
    const { dt, time } = o, b = this.b;
    const v = Math.hypot(o.vx, o.vz), fx = Math.sin(o.dir), fz = Math.cos(o.dir);
    const fwd = v > 0.1 ? (o.vx * fx + o.vz * fz) / v : 0, side = v > 0.1 ? (o.vx * fz - o.vz * fx) / v : 0;
    const dash = o.state === 'dodge';
    this.run = damp(this.run, dash ? 0 : Math.min(1, v / 5.4), 14, dt);
    this.phase += dt * (5 + v * 1.75) * (fwd < -0.3 ? -1 : 1) * (v > 0.3 ? 1 : 0);
    const R = this.run, ph = this.phase, s = Math.sin(ph), c = Math.cos(ph);
    const act = (o.state === 'attack' || o.state === 'skill') && !o.dead ? 1 : 0;
    this.act = damp(this.act ?? 0, act, act ? 40 : 9, dt);
    const two = o.style === 'twoHand', thrust = this.tpl === 'Rapier' || this.tpl === 'Estoc';
    const br = Math.sin(time * 1.9);

    // ── 下半身 ──
    let hipY = 0.8 + br * 0.006 * (1 - R) - Math.abs(c) * 0.0 + (Math.abs(s) * 0.05 - 0.035) * R, hipYaw = 0, spin = 0, lift = 0, pitch = 0;
    const stride = 0.85 * R;
    let tr = s * stride, tl = -s * stride, kr = Math.max(0, -c) * 1.25 * R + 0.06, kl = Math.max(0, c) * 1.25 * R + 0.06;
    let ab = 0.05;
    const moveYaw = R > 0.05 ? Math.atan2(side * Math.sign(fwd || 1), Math.abs(fwd) + 0.0001) * 0.75 * R : 0;
    this.hipYaw = damp(this.hipYaw ?? 0, moveYaw, 12, dt);
    hipYaw = this.hipYaw;

    // ── 上半身預設姿勢（模型座標）──
    const hand = t1, left = t3, dir = dirV, edge = edgeV;
    let twist = 0, bow = 0.05 + 0.2 * R * Math.max(0, fwd);
    if (two) {
      hand.set(-0.17, 1.06 + br * 0.008, 0.2); dir.set(-0.28, 0.62, -0.72); edge.set(0, 0.7, 0.7);
      if (thrust) { hand.set(-0.24, 0.98, 0.1); dir.set(0.12, 0.16, 1); edge.set(-1, 0, 0); }
    } else { hand.set(-0.34, 0.92 + br * 0.01, 0.1 - 0.12 * R); dir.set(-0.3, -0.2 - 0.1 * R, 0.85 - 1.3 * R); edge.set(-0.2, -1, 0); }
    left.set(0.25, 1.08 + br * 0.008, 0.24 - 0.1 * R);
    hand.x += -s * 0.0 * R; hand.z += -s * 0.1 * R * (two ? 0.3 : 1); left.z += s * 0.1 * R;
    twist += s * 0.12 * R;

    // ── 背包展示：把武器立起來，不要正對鏡頭縮成一個點 ──
    this.show = damp(this.show ?? 0, o.show ? 1 : 0, 10, dt);
    if (this.show > 0.01 && (thrust || !two)) { const S = two ? SHOW.spear : SHOW.hand; hand.lerp(S[0], this.show); dir.lerp(S[1], this.show); edge.lerp(S[2], this.show); }

    // ── 出手 ──
    if (act) {
      const u = clamp01(o.t / o.dur);
      const A = this.choreo(o, u, two, thrust);
      const k = smooth01(u / 0.12) * (1 - smooth01((u - 0.78) / 0.22) * 0.8);
      hand.lerp(A.hand, k); dir.lerp(A.dir, k); edge.lerp(A.edge, k); if (A.left) left.lerp(A.left, k);
      twist = lerp(twist, A.twist, k); bow = lerp(bow, A.bow, k); spin = A.spin ?? 0; lift = (A.lift ?? 0) * k; hipY -= (A.crouch ?? 0) * k;
      const st = (A.stance ?? 0.4) * k; tr = lerp(tr, -st * (A.lead ?? 1), k); tl = lerp(tl, st * (A.lead ?? 1), k); kr = lerp(kr, 0.25 + st * 0.5, k); kl = lerp(kl, 0.25 + st * 0.5, k);
    }
    // ── 閃身 ──
    this.dash = damp(this.dash ?? 0, dash ? 1 : 0, dash ? 30 : 12, dt);
    if (this.dash > 0.01) {
      const k = this.dash;
      hipY -= 0.26 * k; bow += 0.55 * k; tr = lerp(tr, -1.15, k); tl = lerp(tl, 0.75, k); kr = lerp(kr, 1.2, k); kl = lerp(kl, 0.35, k);
      hand.lerp(t4.set(-0.38, 0.95, -0.28), k); dir.lerp(t4.set(-0.35, 0.1, -1), k); left.lerp(t4.set(0.34, 1.0, -0.2), k);
    }
    // ── 受擊後仰、倒下 ──
    this.kick = damp(this.kick, 0, 9, dt);
    bow -= this.kick * 0.5; hipY -= this.kick * 0.06;
    if (o.state === 'stagger') { bow -= 0.25; ab = 0.18; }
    this.fall = o.dead ? Math.min(1, (this.fall ?? 0) + dt * 1.7) : 0;
    if (this.fall > 0) {
      const k = smooth01(this.fall);
      hipY = lerp(hipY, 0.2, k); pitch = 1.3 * smooth01((this.fall - 0.35) / 0.65); kr = lerp(kr, 1.7, k * (1 - pitch * 0.6)); kl = lerp(kl, 1.5, k * (1 - pitch * 0.6)); tr = lerp(tr, 0.4, k); tl = lerp(tl, 0.2, k); bow += 0.4 * k;
      hand.lerp(t4.set(-0.45, 0.35, 0.3), k); dir.lerp(t4.set(-0.8, 0, 0.6), k); left.lerp(t4.set(0.4, 0.4, 0.4), k);
    }
    // ── 翻箱子：蹲下來，兩手輪流往外扒 ──
    this.dig = damp(this.dig, o.dig ? 1 : 0, o.dig ? 14 : 10, dt);
    if (this.dig > 0.01) { const k = this.dig, w = Math.sin(time * 13), w2 = Math.sin(time * 13 + 2.4); hipY -= 0.25 * k; bow = lerp(bow, 0.62 + w * 0.05, k); tr = lerp(tr, 1.0, k); tl = lerp(tl, 0.8, k); kr = lerp(kr, 1.7, k); kl = lerp(kl, 1.6, k); twist += w * 0.22 * k; hand.lerp(t4.set(-0.2, 0.72 + Math.max(0, w) * 0.24, 0.46 - Math.max(0, w) * 0.14), k); dir.lerp(t4.set(-0.75, 0.25, -0.55), k); left.lerp(t4.set(0.17, 0.72 + Math.max(0, w2) * 0.26, 0.5 - Math.max(0, w2) * 0.16), k); }
    // ── 上車：一手搭著車門 ──
    this.board = damp(this.board, o.board ? 1 : 0, 9, dt);
    if (this.board > 0.01) { const k = this.board; left.lerp(t4.set(0.22, 1.2, 0.5), k); bow = lerp(bow, 0.24 + Math.sin(time * 6) * 0.03, k); tl = lerp(tl, 0.95, k); kl = lerp(kl, 1.0, k); }
    // ── 坐在駕駛座：兩手扶著方向盤 ──
    if (o.sit) { hipY = 0.3; bow = 0.06; twist = 0; hipYaw = 0; tr = tl = 1.42; kr = kl = 1.3; ab = 0.08; hand.set(-0.13, 0.5, 0.36); left.set(0.13, 0.5, 0.36); dir.set(0, 1, 0.2); edge.set(-1, 0, 0); }
    b.pack.scale.setScalar(o.sit ? 0.001 : 1); this.weapon.visible = !!this.hasMain && !o.sit; this.shield.visible = !!this.hasOff && !o.sit;

    this.lean = damp(this.lean, bow, 16, dt); this.sideLean = damp(this.sideLean, -side * 0.12 * R, 10, dt);
    b.root.rotation.set(pitch, spin, 0); b.root.position.y = lift;
    b.hips.position.y = hipY; b.hips.rotation.set(this.lean * 0.35, hipYaw + twist * 0.25, this.sideLean);
    b.spine.rotation.set(this.lean * 0.35, twist * 0.35 - hipYaw * 0.5, 0);
    b.chest.rotation.set(this.lean * 0.3, twist * 0.4 - hipYaw * 0.5, br * 0.008);
    b.head.rotation.set(-this.lean * 0.55, -twist * 0.55, 0);
    b.thighR.rotation.set(-tr, 0, -ab); b.thighL.rotation.set(-tl, 0, ab); b.shinR.rotation.x = kr; b.shinL.rotation.x = kl;

    // 手臂 IK：目標在模型座標，換算到胸口座標
    b.root.updateMatrixWorld(true);
    inv.copy(b.chest.matrixWorld).invert().multiply(b.root.matrixWorld);
    rel.makeRotationY(0);
    const P = this.pose, snap = act ? 60 : 16;
    P.hand.lerp(hand, 1 - Math.exp(-snap * dt)); P.dir.lerp(dir, 1 - Math.exp(-snap * dt)); P.edge.lerp(edge, 1 - Math.exp(-snap * dt)); P.left.lerp(left, 1 - Math.exp(-snap * dt));
    t2.copy(P.hand).applyMatrix4(inv).sub(b.armR.position);
    const fr = reach(b.armR, b.foreR, 0.25, 0.24, t2, poleR);
    const wd = t2.copy(P.dir).normalize().transformDirection(inv), ed = t4.copy(P.edge).normalize().transformDirection(inv);
    aimHand(b.handR, fr, wd, ed);
    if (two) {
      // 左手握在柄的另一處
      const grip = o.skill === 'x' ? 0 : thrust ? 0.42 : -0.2;
      t3.copy(P.hand).addScaledVector(t1.copy(P.dir).normalize(), grip).applyMatrix4(inv).sub(b.armL.position);
    } else t3.copy(P.left).applyMatrix4(inv).sub(b.armL.position);
    reach(b.armL, b.foreL, 0.25, 0.24, t3, poleL); b.handL.quaternion.identity();

    // ── 圍巾尾巴與背包的慣性 ──
    const turn = dt > 0 ? Math.atan2(Math.sin(o.dir - this.lastDir), Math.cos(o.dir - this.lastDir)) / dt : 0; this.lastDir = o.dir;
    const push = Math.max(-0.15, fwd * v * 0.16) + (dash ? 0.9 : 0) + (act ? 0.3 : 0) + 0.28 * (o.wind ?? 0.4);
    this.tailS = damp(this.tailS, Math.max(-0.8, Math.min(0.8, -turn * 0.05 - side * v * 0.08 + Math.sin(time * 1.7) * 0.12)), 7, dt);
    [0.7, 0.45, 0.4].forEach((q, n) => { this.tailA[n] = damp(this.tailA[n], push * q + 0.04 + Math.sin(time * (3.2 + v * 1.1) - n * 1.1) * (0.07 + v * 0.028), 10 - n * 2, dt); });
    b.tail1.rotation.set(this.tailA[0] - this.lean * 0.5 - pitch, 0, this.tailS * 0.6); b.tail2.rotation.set(this.tailA[1], 0, this.tailS * 0.55); b.tail3.rotation.set(this.tailA[2], 0, this.tailS * 0.5);
    const load = clamp01(o.load ?? 0); this.load = damp(this.load, load, 5, dt); const step = Math.abs(s) * R * 0.05, lk = 0.001 + 1.15 * Math.sqrt(this.load);
    b.pack.rotation.set(-0.03 + step + this.kick * 0.2, 0, s * 0.035 * R); b.pack.position.y = 0.02 - step * 0.35; b.loot.scale.setScalar(lk); b.loot.rotation.set(-0.1 - step * 1.6, 0, s * 0.07 * R);

    const u = this.mat.userData.u, w = this.wmat.userData.u; u.uRim.value = 0.3 + o.power * 0.9; w.uRim.value = 0.3 + o.power * 1.2;
  }

  /** 每一招的手部軌跡：φ 是繞身體的角度（0 朝前、正值在左手邊）。 */
  choreo(o, u, two, thrust) {
    const A = { hand: this.ah ??= new V(), dir: this.ad ??= new V(), edge: this.ae ??= new V(), left: null, twist: 0, bow: 0.12, stance: 0.4, lead: 1 };
    const arc = (phi, h, rad, sign, tilt = 0, lag = 0.35) => {
      A.hand.set(Math.sin(phi) * rad - 0.04, h, Math.cos(phi) * rad * 0.92 + 0.02);
      A.dir.set(Math.sin(phi - sign * lag), tilt, Math.cos(phi - sign * lag)); A.edge.set(Math.cos(phi) * sign, 0, -Math.sin(phi) * sign);
      A.twist = phi * 0.62;
    };
    const over = (a, rad, x = 0) => { // 由上往下的劈砍：a 從腦後 (2.6) 到地面 (-0.5)
      A.hand.set(x, 1.22 + Math.sin(a) * rad, 0.1 + Math.cos(a) * rad); A.dir.set(x * -0.4, Math.sin(a + 0.25), Math.cos(a + 0.25)); A.edge.set(0, -Math.cos(a), Math.sin(a));
    };
    const poke = (z, h = 1.12) => { A.hand.set(-0.16, h, z); A.dir.set(0.16, 0.02, 1); A.edge.set(-1, 0, 0); A.twist = z > 0.3 ? 0.5 : -0.55; };
    const rad = two ? 0.46 : 0.5;
    if (o.state === 'attack') {
      if (thrust && o.combo !== 2) { const z = track([[0, 0.15], [0.26, -0.16, 'out'], [0.4, 0.62, 'out'], [0.6, 0.58], [1, 0.2]], u); poke(z, o.combo ? 1.2 : 1.06); A.bow = 0.24; A.stance = 0.62; return A; }
      if (o.combo === 2) {
        const a = track([[0, 1.2], [0.26, 2.35, 'out'], [0.44, -0.45, 'out'], [0.68, -0.55], [1, 0]], u);
        over(a, 0.44, two ? -0.05 : -0.14); A.twist = track([[0, 0], [0.26, -0.45], [0.44, 0.35], [1, 0]], u); A.bow = track([[0, 0], [0.26, -0.18], [0.44, 0.42, 'out'], [1, 0.1]], u); A.stance = 0.55; A.crouch = track([[0.26, 0], [0.44, 0.12], [1, 0]], u);
        return A;
      }
      const sg = o.combo === 0 ? 1 : -1;
      const phi = sg * track([[0, -0.6], [0.27, two ? -2.1 : -1.95, 'out'], [0.46, two ? 1.75 : 1.5, 'out'], [0.7, two ? 1.95 : 1.65], [1, 0.4]], u);
      arc(phi, track([[0, 1.0], [0.27, 1.2], [0.46, 0.98], [1, 0.95]], u), rad, sg, track([[0.2, 0.25], [0.46, -0.06]], u)); A.bow = 0.2; A.stance = two ? 0.6 : 0.45; A.lead = sg; A.crouch = two ? 0.07 : 0.03;
      return A;
    }
    switch (o.skill) {
      case 'bash': {
        const z = track([[0, 0.2], [0.18, 0.02, 'out'], [0.4, 0.56, 'out'], [0.72, 0.5], [1, 0.25]], u);
        A.hand.set(-0.4, 0.95, -0.2); A.dir.set(-0.4, 0.2, -0.9); A.edge.set(-1, 0, 0); A.left = (this.al ??= new V()).set(0.1, 1.16, z); A.twist = track([[0, 0], [0.18, 0.5], [0.4, -0.65, 'out'], [1, 0]], u); A.bow = 0.36; A.stance = 0.7; A.lead = -1; A.crouch = 0.1;
        return A;
      }
      case 'vital': { const z = track([[0, 0], [0.28, -0.24, 'out'], [0.42, 0.66, 'out'], [0.7, 0.62], [1, 0.2]], u); poke(z, 1.08); A.bow = 0.32; A.stance = 0.8; A.crouch = 0.1; return A; }
      case 'mercy': case 'cleave': case 'shatter': {
        const end = o.skill === 'mercy' ? 0.6 : 0.57;
        const a = track([[0, 1.0], [end * 0.62, 2.55, 'out'], [end, -0.6, 'out'], [0.82, -0.62], [1, 0]], u);
        over(a, 0.47, two ? -0.02 : -0.12); A.bow = track([[0, 0], [end * 0.6, -0.32], [end, 0.62, 'out'], [0.85, 0.5], [1, 0.1]], u); A.stance = 0.7; A.crouch = track([[end * 0.6, 0], [end, 0.24, 'out'], [1, 0]], u);
        A.lift = o.skill === 'cleave' ? 0.18 * Math.sin(clamp01(u / end) * Math.PI) : 0.62 * Math.sin(clamp01(u / end) * Math.PI); A.twist = track([[0, 0], [end * 0.6, -0.3], [end, 0.25], [1, 0]], u);
        return A;
      }
      default: { // rend：整圈橫掃
        A.spin = track([[0, -0.7], [0.16, -1.0, 'out'], [0.62, 6.283, 'out'], [1, 6.283]], u);
        arc(track([[0, -1.4], [0.6, 0.5], [1, 0.3]], u), 0.98, 0.5, 1, -0.05, 0.25); A.twist = 0; A.bow = 0.22; A.stance = 0.62; A.crouch = 0.16;
        return A;
      }
    }
  }
}
