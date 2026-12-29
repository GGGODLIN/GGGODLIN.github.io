// 七個對手的模型。骨架名稱與玩家共用（hip/torso/head/shR/elR…），動作才能共用。
import { Actor, blankPose } from './actor.js';
import { m4, TAU, v3, alignDown, elbow, lerp } from './math.js';
import { Geo, box, cyl, sphere, capsule, torus, extrude, tube, plane, lathe, ngon } from './geo.js';
import { decal } from './atlas.js';
import { eyeGeo, deadEyeGeo } from './parts.js';
import { fitGear, wipe } from './gear.js';

const Z = Math.PI / 2, STEEL = '#c3cbd6', DARK = '#4a5366', RUB = '#2c313d', GLASS = '#18233d', CREAM = '#fff8ea';
const G = () => new Geo();
const sticker = (g, name, w, h, at, rot = [0, 0, 0], color = '#ffffff') => g.put(plane(w, h), { color, mat: 'matte', decal: decal(name), at, rot });

// 每個對手：base 靜止姿勢參數、size 高度、gap 站位距離、face 眼睛位置
const FOES = {
  bucket(a) {
    const tin = '#b9c6d2', gr = '#22b07d', T = G(), H = G(), L = G(), hip = G(), U = G(), E = G(), E2 = G();
    hip.put(cyl(0.3, 0.34, 0.16, 22, 0.04), { color: RUB, mat: 'rubber' });
    L.put(cyl(0.09, 0.09, 0.4, 12, 0.02), { color: RUB, mat: 'rubber', at: [0, -0.2, 0] }); L.put(cyl(0.18, 0.15, 0.3, 18, 0.05), { color: gr, at: [0, -0.46, 0] }); L.put(box(0.28, 0.2, 0.46, 0.09), { color: gr, at: [0, -0.62, 0.08] }); L.put(box(0.3, 0.06, 0.5, 0.025), { color: CREAM, at: [0, -0.71, 0.08] });
    T.put(cyl(0.38, 0.46, 0.82, 28, 0.04), { color: tin, mat: 'steel', at: [0, 0.44, 0] }); for (const y of [0.18, 0.66]) T.put(torus(0.4 + y * 0.09, 0.028, 32, 8), { color: STEEL, mat: 'steel', at: [0, y, 0] });
    T.put(cyl(0.425, 0.44, 0.28, 28, 0.01), { color: gr, at: [0, 0.42, 0] }); sticker(T, 'sponsor2', 0.52, 0.2, [0, 0.42, 0.446]);
    T.put(torus(0.46, 0.035, 32, 8), { color: STEEL, mat: 'steel', at: [0, 0.85, 0] });
    H.put(cyl(0.27, 0.28, 0.24, 26, 0.04), { color: GLASS, mat: 'glass', at: [0, 0.09, 0] }); H.put(cyl(0.032, 0.032, 0.17, 12, 0.01), { color: CREAM, at: [0, -0.03, 0.243], rot: [0, 0, Z] });
    // 頂著一桶滿出來的泡泡：桶口朝上，提把垂在前面
    H.put(cyl(0.27, 0.365, 0.34, 28, 0.02), { color: '#2f8fe0', at: [0, 0.37, -0.02] }); H.put(torus(0.366, 0.03, 30, 8), { color: CREAM, at: [0, 0.53, -0.02] }); H.put(torus(0.275, 0.024, 28, 8), { color: '#1f6fb8', at: [0, 0.225, -0.02] });
    H.put(torus(0.39, 0.016, 24, 6, Math.PI), { color: STEEL, mat: 'steel', at: [0, 0.52, -0.02], rot: [0.42, 0, 0] }); H.put(cyl(0.034, 0.034, 0.17, 12, 0.01), { color: '#e8412f', at: [0, 0.361, 0.336], rot: [0, 0, Z] }); H.pair(cyl(0.045, 0.045, 0.05, 12, 0.012), { color: STEEL, mat: 'steel', at: [0.385, 0.52, -0.02], rot: [0, 0, Z] });
    H.put(sphere(0.3, 24), { color: '#ffffff', mat: 'matte', at: [0, 0.54, -0.02], scale: [1, 0.5, 1] });
    for (let i = 0; i < 9; i++) { const k = (i / 9) * TAU + 0.3; H.put(sphere(0.095 + (i % 3) * 0.022, 14), { color: i % 3 === 1 ? '#d9f1ff' : '#ffffff', mat: 'matte', at: [Math.sin(k) * 0.24, 0.57 + (i % 2) * 0.03, Math.cos(k) * 0.24 - 0.02] }); }
    for (const [x, y, z, r, c] of [[0.05, 0.69, 0.02, 0.13, '#ffffff'], [-0.12, 0.67, -0.04, 0.11, '#ffffff'], [0.02, 0.66, 0.17, 0.09, '#d9f1ff'], [0.24, 0.5, 0.29, 0.075, '#ffffff'], [0.27, 0.42, 0.24, 0.05, '#ffffff'], [-0.33, 0.5, 0.15, 0.065, '#ffffff']]) H.put(sphere(r, 14), { color: c, mat: 'matte', at: [x, y, z] });
    U.put(tube([[0, 0, 0], [0, -0.14, 0.02], [0, -0.28, -0.02], [0, -0.42, 0]], 0.075, 10, 5), { color: '#5b6b82', mat: 'rubber' });
    E.put(tube([[0, 0, 0], [0, -0.16, 0.02], [0, -0.3, 0]], 0.075, 10, 5), { color: '#5b6b82', mat: 'rubber' }); E.put(cyl(0.12, 0.12, 0.08, 16, 0.02), { color: CREAM, at: [0, -0.3, 0] }); E.put(sphere(0.21, 20), { color: '#e8412f', at: [0, -0.48, 0], scale: [1, 1.05, 1.1] }); E.put(sphere(0.085, 14), { color: '#e8412f', at: [0.17, -0.42, 0.08] });
    E2.put(tube([[0, 0, 0], [0, -0.16, 0.02], [0, -0.3, 0]], 0.075, 10, 5), { color: '#5b6b82', mat: 'rubber' }); E2.put(cyl(0.04, 0.04, 0.3, 10, 0.01), { color: '#ffc226', at: [0, -0.42, 0] }); E2.put(cyl(0.19, 0.19, 0.3, 22, 0.05), { color: '#5ac8f5', mat: 'matte', at: [0, -0.66, 0] }); for (let i = 0; i < 9; i++) { const k = (i / 9) * TAU; E2.put(box(0.03, 0.27, 0.06, 0.01), { color: '#ffffff', mat: 'matte', at: [Math.sin(k) * 0.2, -0.66, Math.cos(k) * 0.2], rot: [0, k, 0] }); }
    a.add('hip', null, hip, [0, 0.76, 0]); a.add('legR', 'hip', L, [-0.2, 0, 0]); a.add('legL', 'hip', L, [0.2, 0, 0]); a.add('torso', 'hip', T, [0, 0.08, 0]); a.add('head', 'torso', H, [0, 0.9, 0]);
    a.add('shR', 'torso', U, [-0.46, 0.66, 0]); a.add('elR', 'shR', E, [0, -0.42, 0]); a.add('shL', 'torso', U, [0.46, 0.66, 0]); a.add('elL', 'shL', E2, [0, -0.42, 0]);
    return { size: 2.3, eyes: [0.1, 0.12, 0.275], arms: { rs: -0.5, ro: 0.3, re: -0.9, ls: -0.3, lo: 0.35, le: -0.8 }, hy: 0.76 };
  },
  rotor(a) {
    const A = '#19b3a6', B = '#ffffff', C = '#ff8a2a', T = G(), H = G(), R = G(), tail = G(), tr = G(), U = G(), E = G(), sk = G();
    T.put(sphere(0.46, 30), { color: A, scale: [1, 0.92, 1.12] }); T.put(torus(0.44, 0.045, 32, 8), { color: B, rot: [0.12, 0, 0], at: [0, -0.04, 0], scale: [1.02, 1, 1.14] }); T.put(sphere(0.34, 24), { color: GLASS, mat: 'glass', at: [0, 0.1, 0.24], scale: [1.02, 0.72, 0.88] });
    T.put(cyl(0.12, 0.09, 0.22, 16, 0.03), { color: DARK, mat: 'dark', at: [0, 0.5, -0.02] }); sticker(T, 'n2', 0.24, 0.32, [0.452, -0.06, -0.12], [0, Z, 0]); sticker(T, 'n2', 0.24, 0.32, [-0.452, -0.06, -0.12], [0, -Z, 0]);
    tail.put(cyl(0.06, 0.15, 0.9, 16, 0.03), { color: A, rot: [-Z, 0, 0], at: [0, 0.06, -0.46] }); tail.put(extrude([[-0.16, 0], [0.12, 0], [0.02, 0.36], [-0.14, 0.4]], 0.05, 0.015), { color: C, rot: [0, -Z, 0], at: [0, 0.1, -0.86] });
    for (let i = 0; i < 3; i++) tr.put(box(0.05, 0.44, 0.02, 0.008), { color: B, rot: [(i / 3) * Math.PI, 0, 0].map((v, k) => (k === 2 ? v : 0)), scale: 1 }); tr.put(cyl(0.05, 0.05, 0.07, 12, 0.015), { color: C, rot: [Z, 0, 0] });
    R.put(cyl(0.12, 0.12, 0.09, 18, 0.03), { color: C }); for (let i = 0; i < 4; i++) { const k = (i / 4) * TAU; R.put(box(1.02, 0.025, 0.15, 0.01), { color: i % 2 ? B : '#ffd23b', at: [Math.cos(k) * 0.56, 0.02, -Math.sin(k) * 0.56], rot: [0.12, k, 0] }); }
    sk.pair(tube([[0.24, 0, 0.18], [0.36, -0.16, 0.2], [0.38, -0.26, 0.2]], 0.03, 8, 5), { color: STEEL, mat: 'steel' }); sk.pair(tube([[0.24, 0, -0.18], [0.36, -0.16, -0.2], [0.38, -0.26, -0.2]], 0.03, 8, 5), { color: STEEL, mat: 'steel' }); sk.pair(capsule(0.045, 0.7, 12), { color: C, rot: [Z, 0, 0], at: [0.38, -0.28, 0.02] });
    U.put(sphere(0.1, 14), { color: RUB, mat: 'rubber' }); U.put(cyl(0.06, 0.06, 0.28, 12, 0.02), { color: STEEL, mat: 'steel', at: [0, -0.16, 0] });
    E.put(sphere(0.09, 14), { color: C }); E.put(extrude([[-0.03, 0], [0.09, -0.05], [0.13, -0.4], [0.02, -0.74], [-0.05, -0.38]], 0.05, 0.02), { color: B, rot: [0, -Z, 0] }); E.put(extrude([[0.075, -0.09], [0.12, -0.4], [0.035, -0.68], [0.05, -0.38]], 0.056, 0.01), { color: C, rot: [0, -Z, 0] });
    a.add('hip', null, null, [0, 1.18, 0]); a.add('torso', 'hip', T, [0, 0, 0]); a.add('skid', 'torso', sk, [0, -0.3, 0]); a.add('head', 'torso', null, [0, 0, 0]); a.add('rotor', 'torso', R, [0, 0.62, -0.02]); a.add('tailb', 'torso', tail, [0, 0, -0.42]); a.add('trotor', 'tailb', tr, [0.07, 0.3, -0.88], [0, Z, 0]);
    a.add('shR', 'torso', U, [-0.42, -0.06, 0.16]); a.add('elR', 'shR', E, [0, -0.32, 0]); a.add('shL', 'torso', U, [0.42, -0.06, 0.16]); a.add('elL', 'shL', E, [0, -0.32, 0], [0, 0, 0], [-1, 1, 1]);
    return { size: 2.0, eyes: [0.1, 0.12, 0.535], arms: { rs: -0.7, ro: 0.35, re: -0.7, ls: -0.7, lo: 0.35, le: -0.7 }, hy: 1.18, fly: 1,
      post(b, p, t) { const s = 1 - p.dead * 0.96 - p.dizzy * 0.6; b.ph = (b.ph || 0) + 0.38 * s; b.by.rotor.r[1] = b.ph; b.by.trotor.r[2] = b.ph * 1.4; } };
  },
  dozer(a) {
    const A = '#f08019', B = '#fff3da', C = '#39404f', T = G(), H = G(), tr = G(), wheel = G(), U = G(), sh = G(), hip = G(), pipe = G();
    const tw = []; for (let i = 0; i <= 8; i++) { const k = Z + (i / 8) * Math.PI; tw.push([-0.5 + Math.cos(k) * 0.27, 0.27 + Math.sin(k) * 0.27]); } for (let i = 0; i <= 8; i++) { const k = -Z + (i / 8) * Math.PI; tw.push([0.5 + Math.cos(k) * 0.27, 0.27 + Math.sin(k) * 0.27]); }
    tr.put(extrude(tw, 0.34, 0.03), { color: RUB, mat: 'rubber', rot: [0, -Z, 0] }); tr.put(extrude(tw.map(([x, y]) => [x * 0.8, 0.27 + (y - 0.27) * 0.62]), 0.38, 0.03), { color: A, rot: [0, -Z, 0] });
    for (let i = 0; i < 9; i++) { tr.put(box(0.36, 0.05, 0.07, 0.015), { color: DARK, mat: 'dark', at: [0, 0.545, -0.52 + i * 0.13] }); } for (const z of [-0.42, 0, 0.42]) tr.put(cyl(0.11, 0.11, 0.42, 16, 0.02), { color: STEEL, mat: 'steel', rot: [0, 0, Z], at: [0, 0.27, z] });
    hip.put(box(0.86, 0.26, 0.9, 0.07), { color: C });
    T.put(box(1.18, 0.7, 0.92, 0.14, 4), { color: A, at: [0, 0.42, 0] }); T.put(box(0.94, 0.42, 0.14, 0.05), { color: C, at: [0, 0.4, 0.44] }); for (let i = 0; i < 5; i++) T.put(box(0.8, 0.045, 0.06, 0.015), { color: STEEL, mat: 'steel', at: [0, 0.25 + i * 0.075, 0.51] }); T.put(box(1.22, 0.12, 0.96, 0.04), { color: B, at: [0, 0.7, 0] }); sticker(T, 'hazard', 1.0, 0.12, [0, 0.13, 0.468]);
    T.pair(cyl(0.05, 0.05, 0.08, 10, 0.015), { color: STEEL, mat: 'steel', rot: [Z, 0, 0], at: [0.52, 0.7, 0.49] });
    pipe.put(cyl(0.07, 0.07, 0.6, 14, 0.015), { color: STEEL, mat: 'chrome', at: [0, 0.3, 0] }); pipe.put(cyl(0.1, 0.09, 0.09, 14, 0.02), { color: DARK, mat: 'dark', at: [0, 0.62, 0] });
    H.put(box(0.66, 0.44, 0.52, 0.09), { color: A, at: [0, 0.24, 0] }); H.put(box(0.54, 0.2, 0.06, 0.04), { color: GLASS, mat: 'glass', at: [0, 0.28, 0.25] }); H.put(sphere(0.36, 26, 0.5, 1), { color: '#ffd12e', at: [0, 0.42, -0.02], scale: [1.08, 0.72, 0.98] }); H.put(cyl(0.44, 0.44, 0.045, 26, 0.02), { color: '#ffd12e', at: [0, 0.43, 0.03] }); H.put(box(0.1, 0.06, 0.62, 0.025), { color: '#ffe27a', at: [0, 0.66, -0.02] });
    H.pair(extrude([[0, 0.05], [0.16, 0.07], [0.27, 0.0], [0.3, -0.09], [0.17, -0.06], [0, -0.05]], 0.1, 0.025), { color: B, mat: 'matte', at: [0, 0.1, 0.29] });
    U.put(sphere(0.17, 18), { color: RUB, mat: 'rubber' }); U.put(cyl(0.12, 0.11, 0.42, 16, 0.02), { color: STEEL, mat: 'steel', at: [0, -0.24, 0] }); U.put(cyl(0.17, 0.15, 0.2, 16, 0.03), { color: A, at: [0, -0.22, 0] });
    const F = G(); F.put(sphere(0.15, 16), { color: RUB, mat: 'rubber' }); F.put(cyl(0.14, 0.17, 0.4, 16, 0.03), { color: A, at: [0, -0.24, 0] }); F.put(box(0.2, 0.18, 0.2, 0.04), { color: DARK, mat: 'dark', at: [0, -0.48, 0] });
    const cv = []; for (let i = 0; i <= 8; i++) { const k = -1.05 + (i / 8) * 2.1; cv.push([-Math.cos(k) * 0.5 + 0.5, Math.sin(k) * 0.5]); } for (let i = 8; i >= 0; i--) { const k = -1.05 + (i / 8) * 2.1; cv.push([-Math.cos(k) * 0.42 + 0.5, Math.sin(k) * 0.46]); }
    sh.put(extrude(cv, 1.6, 0.02), { color: '#ffc933', rot: [0, -Z, 0] }); sh.put(box(1.62, 0.09, 0.08, 0.02), { color: STEEL, mat: 'steel', at: [0, -0.44, 0.25] }); for (let i = 0; i < 6; i++) sh.put(extrude([[-0.07, 0], [0.07, 0], [0.04, -0.13], [-0.04, -0.13]], 0.05, 0.012), { color: STEEL, mat: 'steel', at: [-0.65 + i * 0.26, -0.45, 0.27] }); sticker(sh, 'hazard', 1.3, 0.16, [0, 0.12, 0.024]);
    a.add('hip', null, hip, [0, 0.46, 0]); a.add('trR', null, tr, [-0.58, 0, 0]); a.add('trL', null, tr, [0.58, 0, 0]); a.add('torso', 'hip', T, [0, 0.12, -0.02]); a.add('head', 'torso', H, [0, 0.8, 0.02]); a.add('pipe', 'torso', pipe, [0.42, 0.74, -0.32]);
    a.add('shovel', 'torso', sh, [0, 0.0, 0.98]); for (const s of ['R', 'L']) { a.add('ua' + s, 'torso', U); a.add('fa' + s, 'torso', F); }
    return { size: 2.25, eyes: [0.12, 0.28, 0.285], hy: 0.46, arms: {}, wide: 1, heavy: 1,
      post(b, p, t) {
        const n = b.by.shovel; n.p[1] += p.wy * 0.8 + Math.sin(t * 2) * 0.012; n.p[2] += p.wz; n.r[0] = p.wp; const M = m4.trs(n.p, n.r);
        for (const [s, x] of [['R', -1], ['L', 1]]) { const S = [0.7 * x, 0.52, 0.06], hd = m4.point(M, [0.5 * x, 0, -0.02]), e = elbow(S, hd, 0.46, 0.5, [x * 0.8, -0.2, -0.5]); b.by['ua' + s].abs = alignDown(S, e); b.by['fa' + s].abs = alignDown(e, hd); }
      } };
  },
  acid(a) {
    const A = '#5b3fa8', B = '#b6e22e', C = '#33265f', T = G(), H = G(), U = G(), E = G(), leg = G(), seg = G(), tip = G();
    T.put(sphere(0.5, 28), { color: A, scale: [1, 0.62, 1.28] }); T.put(sphere(0.46, 26, 0.45, 1), { color: C, at: [0, 0.05, -0.05], scale: [0.98, 0.66, 1.24] }); for (const z of [-0.36, -0.08, 0.2]) T.put(torus(0.44 - Math.abs(z) * 0.3, 0.03, 26, 8, Math.PI), { color: B, rot: [-Z, 0, 0], at: [0, 0.06, z], scale: [1, 1, 0.76] });
    T.put(cyl(0.2, 0.2, 0.42, 20, 0.05), { color: B, mat: 'glass', at: [0, 0.34, -0.36], rot: [Z * 0.8, 0, 0] }); for (const s of [-0.19, 0.19]) T.put(cyl(0.215, 0.215, 0.07, 20, 0.02), { color: STEEL, mat: 'steel', at: [0, 0.34 - s * 0.3, -0.36 + s * 0.95], rot: [Z * 0.8, 0, 0] });
    H.put(sphere(0.3, 24), { color: A, scale: [1.12, 0.78, 0.9] }); H.put(box(0.4, 0.15, 0.12, 0.06), { color: GLASS, mat: 'glass', at: [0, 0.05, 0.22] }); H.pair(extrude([[0, 0], [0.09, 0.02], [0.05, -0.16], [0.01, -0.12]], 0.06, 0.015), { color: B, at: [0.06, -0.12, 0.24] }); H.pair(cyl(0.05, 0.02, 0.18, 10, 0.01), { color: B, at: [0.2, 0.2, 0.05], rot: [0.2, 0, -0.5] });
    U.put(sphere(0.13, 16), { color: RUB, mat: 'rubber' }); U.put(cyl(0.1, 0.1, 0.34, 14, 0.03), { color: A, at: [0, -0.2, 0] });
    E.put(sphere(0.12, 16), { color: C }); E.put(cyl(0.1, 0.14, 0.2, 14, 0.03), { color: A, at: [0, -0.14, 0] }); const claw = [[0, 0], [0.17, -0.08], [0.23, -0.28], [0.12, -0.52], [0.09, -0.3], [0.02, -0.2]]; E.put(extrude(claw, 0.13, 0.03), { color: B, at: [0.03, -0.22, 0] }); E.put(extrude(claw.map(([x, y]) => [-x, y]), 0.13, 0.03), { color: B, at: [-0.03, -0.22, 0] });
    leg.put(cyl(0.05, 0.07, 0.44, 12, 0.02), { color: C, rot: [0, 0, 1.05], at: [0.19, 0.1, 0] }); leg.put(sphere(0.075, 12), { color: B, at: [0.38, 0.21, 0] }); leg.put(lathe([[0, -0.74], [0.02, -0.7], [0.06, -0.2], [0.05, 0], [0, 0.02]], 12, 60), { color: A, at: [0.39, 0.2, 0], rot: [0, 0, 0.22] });
    seg.put(sphere(0.17, 18), { color: A, scale: [1, 1, 1] }); seg.put(torus(0.15, 0.03, 18, 8), { color: B });
    tip.put(sphere(0.2, 20), { color: C, scale: [1, 1.2, 1] }); tip.put(cyl(0.09, 0.13, 0.16, 16, 0.02), { color: STEEL, mat: 'steel', at: [0, 0.24, 0] }); tip.put(lathe([[0.075, 0.3], [0.05, 0.4], [0.012, 0.62], [0, 0.63]], 16, 60), { color: B });
    a.add('hip', null, null, [0, 0.74, 0]); a.add('torso', 'hip', T, [0, 0, 0]); a.add('head', 'torso', H, [0, 0.12, 0.72]);
    for (let i = 0; i < 3; i++) { const z = 0.36 - i * 0.36, r = 0.45 - i * 0.45; a.add('lgR' + i, 'hip', leg, [-0.34, -0.08, z], [0, Math.PI + r, 0]); a.add('lgL' + i, 'hip', leg, [0.34, -0.08, z], [0, -r, 0]); }
    a.add('shR', 'torso', U, [-0.42, 0.06, 0.46]); a.add('elR', 'shR', E, [0, -0.38, 0]); a.add('shL', 'torso', U, [0.42, 0.06, 0.46]); a.add('elL', 'shL', E, [0, -0.38, 0]);
    let prev = 'torso'; for (let i = 0; i < 7; i++) { a.add('tl' + i, prev, i < 6 ? seg : tip, i ? [0, 0.26, 0] : [0, 0.16, -0.62], [0, 0, 0], i ? 0.955 : 1.12); prev = 'tl' + i; }
    return { size: 2.1, eyes: [0.09, 0.05, 0.285], arms: { rs: -1.15, ro: 0.55, re: -0.5, ls: -1.15, lo: 0.55, le: -0.5 }, hy: 0.74, low: 1, tip: 'tl6',
      post(b, p, t) {
        for (let i = 0; i < 7; i++) { const n = b.by['tl' + i], w = Math.sin(t * 1.6 + i * 0.55) * 0.05; n.r[0] = lerp([-0.62, -0.12, 0.2, 0.42, 0.52, 0.6, 0.62][i], [-0.1, 0.24, 0.36, 0.36, 0.34, 0.2, -0.06][i], p.tail) + w - p.dead * 0.3; n.r[2] = Math.sin(t * 1.1 + i * 0.4) * 0.04; }
        for (let i = 0; i < 3; i++) { const s = Math.sin(p.step + i * 2.1) * 0.16; b.by['lgR' + i].r[2] = s; b.by['lgL' + i].r[2] = -s; }
      } };
  },
  tower(a) {
    const A = '#ff6fa3', B = '#fffaf4', C = '#5a3fb0', CU = '#d98b3a', T = G(), H = G(), hip = G(), U = G(), E = G();
    for (let i = 0; i < 6; i++) { const r = 0.62 - i * 0.068, y = 0.12 + i * 0.15; hip.put(lathe([[0, y - 0.05], [r * 0.7, y - 0.05], [r, y - 0.03], [r * 0.98, y + 0.02], [r * 0.6, y + 0.07], [0, y + 0.07]], 34, 50), { color: i % 2 ? A : B }); } hip.put(cyl(0.5, 0.56, 0.08, 32, 0.03), { color: C, at: [0, 0.02, 0] }); for (let i = 0; i < 5; i++) { const k = (i / 5) * TAU; hip.put(sphere(0.07, 12), { color: RUB, mat: 'rubber', at: [Math.cos(k) * 0.4, -0.04, Math.sin(k) * 0.4] }); }
    T.put(cyl(0.2, 0.24, 0.12, 22, 0.03), { color: C, at: [0, 0.04, 0] }); T.put(lathe([[0, 0.08], [0.2, 0.1], [0.32, 0.36], [0.3, 0.52], [0.16, 0.62], [0, 0.63]], 28, 60), { color: B, scale: [1, 1, 0.82] }); for (let i = 0; i < 5; i++) T.put(torus(0.245 + i * 0.016, 0.022, 28, 8), { color: CU, mat: 'steel', at: [0, 0.14 + i * 0.045, 0], scale: [1, 1, 0.84] }); sticker(T, 'bolt', 0.2, 0.2, [0, 0.47, 0.262], [-0.1, 0, 0]);
    H.put(sphere(0.28, 28), { color: B, at: [0, 0.24, 0], scale: [1, 0.94, 0.95] }); H.put(box(0.4, 0.17, 0.12, 0.07), { color: GLASS, mat: 'glass', at: [0, 0.23, 0.205] }); H.put(sphere(0.29, 28, 0.46, 1), { color: C, at: [0, 0.27, -0.03], scale: [1.04, 0.98, 1.02] });
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) H.put(cyl(0.085 - i * 0.012, 0.085 - i * 0.012, 0.035, 18, 0.012), { color: B, at: [s * (0.24 + i * 0.045), 0.44 + i * 0.07, -0.02], rot: [0, 0, -s * 0.55] }); for (const [R, r, d] of [[0.105, 0.036, 0.02], [0.08, 0.032, 0.085], [0.05, 0.028, 0.14]]) H.put(torus(R, r, 24, 8), { color: CU, mat: 'steel', at: [s * (0.362 + d * 0.52), 0.645 + d * 0.85, -0.02], rot: [0, 0, -s * 0.55] }); }
    H.pair(cyl(0.05, 0.05, 0.05, 14, 0.015), { color: A, at: [0.285, 0.2, 0.02], rot: [0, 0, Z] });
    U.put(sphere(0.1, 16), { color: C }); U.put(cyl(0.045, 0.045, 0.32, 12, 0.01), { color: STEEL, mat: 'steel', at: [0, -0.18, 0] }); for (const y of [-0.12, -0.2, -0.28]) U.put(cyl(0.085, 0.085, 0.03, 18, 0.012), { color: B, at: [0, y, 0] });
    E.put(sphere(0.08, 14), { color: C }); E.put(cyl(0.045, 0.06, 0.3, 14, 0.02), { color: A, at: [0, -0.18, 0] }); for (const y of [-0.3, -0.36]) E.put(cyl(0.09, 0.09, 0.03, 18, 0.012), { color: B, at: [0, y, 0] }); E.put(box(0.21, 0.15, 0.15, 0.045), { color: C, at: [0, -0.45, 0] }); for (const x of [-0.052, 0.052]) E.put(box(0.034, 0.15, 0.075, 0.01), { color: CU, mat: 'steel', at: [x, -0.58, 0] });
    a.add('hip', null, hip, [0, 0.08, 0]); a.add('torso', 'hip', T, [0, 0.98, 0]); a.add('head', 'torso', H, [0, 0.64, 0.01]); a.add('shR', 'torso', U, [-0.36, 0.5, 0]); a.add('elR', 'shR', E, [0, -0.36, 0]); a.add('shL', 'torso', U, [0.36, 0.5, 0]); a.add('elL', 'shL', E, [0, -0.36, 0]);
    return { size: 2.55, eyes: [0.09, 0.23, 0.27], arms: { rs: -0.55, ro: 0.5, re: -0.9, ls: -0.55, lo: 0.5, le: -0.9 }, hy: 0.08, caster: 1 };
  },
  smash(a) {
    const A = '#a82a63', B = '#fff0d6', C = '#3a2a55', AU = '#f3b53a', T = G(), H = G(), L = G(), hip = G(), U = G(), F = G(), W = G(), pad = G();
    hip.put(box(0.8, 0.3, 0.6, 0.1), { color: C }); hip.put(cyl(0.2, 0.2, 0.12, 8, 0.03), { color: AU, mat: 'steel', rot: [Z, 0, 0], at: [0, 0, 0.32] });
    L.put(cyl(0.17, 0.18, 0.36, 18, 0.04), { color: RUB, mat: 'rubber', at: [0, -0.18, 0] }); L.put(cyl(0.22, 0.29, 0.46, 20, 0.07), { color: A, at: [0, -0.5, 0] }); L.put(torus(0.27, 0.035, 24, 8), { color: AU, mat: 'steel', at: [0, -0.62, 0] }); L.put(box(0.5, 0.22, 0.72, 0.1), { color: C, at: [0, -0.8, 0.08] });
    T.put(cyl(0.38, 0.36, 0.2, 22, 0.05), { color: RUB, mat: 'rubber', at: [0, 0.06, 0] }); T.put(lathe([[0, 0.1], [0.42, 0.12], [0.68, 0.42], [0.72, 0.68], [0.58, 0.94], [0.3, 1.02], [0, 1.02]], 32, 55), { color: A, scale: [1.06, 1, 0.82] }); T.put(lathe([[0, 0], [0.42, 0.02], [0.46, 0.1], [0, 0.18]], 28, 55), { color: B, at: [0, 0.6, 0.49], rot: [Z * 0.96, 0, 0], scale: [1, 1.1, 0.88] }); T.put(cyl(0.15, 0.15, 0.08, 6, 0.02), { color: AU, mat: 'steel', at: [0, 0.6, 0.7], rot: [Z, 0, 0] });
    pad.put(sphere(0.34, 24, 0.42, 1), { color: A, scale: [1.05, 0.95, 1.1] }); pad.put(torus(0.34, 0.045, 26, 8), { color: AU, mat: 'steel', at: [0, -0.06, 0], scale: [1.04, 1, 1.1] }); pad.put(cyl(0.07, 0.01, 0.2, 12, 0.004), { color: B, at: [0, 0.36, 0] });
    H.put(box(0.52, 0.4, 0.46, 0.11), { color: A, at: [0, 0.18, 0] }); H.put(box(0.42, 0.15, 0.08, 0.05), { color: GLASS, mat: 'glass', at: [0, 0.22, 0.21] }); H.put(box(0.46, 0.13, 0.3, 0.05), { color: B, at: [0, 0.03, 0.14] }); H.put(cyl(0.31, 0.29, 0.1, 24, 0.02), { color: AU, mat: 'steel', at: [0, 0.4, 0] }); for (let i = 0; i < 6; i++) { const k = (i / 6) * TAU + 0.5; H.put(cyl(0.055, 0.035, 0.2, 6, 0.012), { color: AU, mat: 'steel', at: [Math.sin(k) * 0.27, 0.51, Math.cos(k) * 0.27] }); H.put(sphere(0.05, 10), { color: i % 2 ? '#1e9bd8' : '#e8412f', at: [Math.sin(k) * 0.27, 0.63, Math.cos(k) * 0.27] }); }
    U.put(sphere(0.2, 18), { color: RUB, mat: 'rubber' }); U.put(cyl(0.16, 0.15, 0.4, 18, 0.03), { color: A, at: [0, -0.24, 0] }); F.put(sphere(0.18, 16), { color: RUB, mat: 'rubber' }); F.put(cyl(0.17, 0.22, 0.42, 18, 0.05), { color: A, at: [0, -0.26, 0] }); F.put(torus(0.2, 0.03, 22, 8), { color: AU, mat: 'steel', at: [0, -0.4, 0] }); F.put(sphere(0.19, 16), { color: C, at: [0, -0.52, 0] });
    W.put(cyl(0.065, 0.065, 1.7, 16, 0.02), { color: C, at: [0, 0.25, 0] }); W.put(cyl(0.09, 0.09, 0.12, 14, 0.03), { color: AU, mat: 'steel', at: [0, -0.62, 0] }); W.put(cyl(0.42, 0.42, 0.86, 10, 0.08), { color: B, at: [0, 1.22, 0], rot: [Z, 0, 0] }); for (const s of [-1, 1]) { W.put(cyl(0.47, 0.47, 0.14, 10, 0.04), { color: AU, mat: 'steel', at: [0, 1.22, s * 0.4], rot: [Z, 0, 0] }); } W.put(cyl(0.435, 0.435, 0.16, 10, 0.02), { color: A, at: [0, 1.22, 0], rot: [Z, 0, 0] }); sticker(W, 'warn', 0.36, 0.36, [0.44, 1.22, 0], [0, Z, 0]); sticker(W, 'warn', 0.36, 0.36, [-0.44, 1.22, 0], [0, -Z, 0]);
    a.add('hip', null, hip, [0, 0.92, 0]); a.add('legR', 'hip', L, [-0.32, 0, 0]); a.add('legL', 'hip', L, [0.32, 0, 0]); a.add('torso', 'hip', T, [0, 0.12, 0]); a.add('head', 'torso', H, [0, 0.98, 0.08]); a.add('padR', 'torso', pad, [-0.78, 0.76, 0]); a.add('padL', 'torso', pad, [0.78, 0.76, 0]); a.add('mallet', 'torso', W, [0.05, 0.3, 0.72]); for (const s of ['R', 'L']) { a.add('ua' + s, 'torso', U); a.add('fa' + s, 'torso', F); }
    return { size: 2.75, eyes: [0.1, 0.22, 0.26], arms: {}, hy: 0.92, heavy: 1, weapon: 'mallet',
      post(b, p, t) {
        const n = b.by.mallet, w = Math.sin(t * 2) * 0.012; n.p = [0.06 + p.wx, 0.3 + p.wy + w, 0.7 + p.wz]; n.r = [0.1 + p.wp, p.wa, -0.42 + p.wr]; const M = m4.trs(n.p, n.r);
        for (const [s, x, h] of [['R', -1, [0, -0.38, 0]], ['L', 1, [0, 0.16, 0]]]) { const S = [0.74 * x, 0.68, 0.05], hd = m4.point(M, h), d = v3.sub(hd, S), l = v3.len(d), q = l > 0.95 ? v3.add(S, v3.mul(d, 0.95 / l)) : hd, e = elbow(S, q, 0.46, 0.5, [x, -0.7, -0.4]); b.by['ua' + s].abs = alignDown(S, e); b.by['fa' + s].abs = alignDown(e, q); }
      } };
  },
  // 冠軍就是一顆黃金螺栓：頭是六角螺栓、脖子是螺紋；胸口四顆星是四屆冠軍，背上插著發條鑰匙
  champ(a) {
    const A = '#f6b927', B = '#ffffff', C = '#1c2b4a', D = '#1e78d8', RD = '#e8412f', T = G(), H = G(), L = G(), hip = G(), U = G(), E = G(), K = G(), ap = G(), as = G(), al = G();
    const hex = (g, r, h, o, b = 0.03) => g.put(extrude(ngon(6, r), h, b), { mat: 'steel', color: A, ...o }); // 厚度沿 Z；立起來要轉 X
    hip.put(sphere(0.27, 20), { color: C, scale: [1.05, 0.62, 0.84] }); hip.put(cyl(0.3, 0.3, 0.13, 30, 0.035), { color: RD, at: [0, 0.06, 0], scale: [1.04, 1, 0.86] });
    hex(hip, 0.185, 0.08, { at: [0, 0.05, 0.28] }); hex(hip, 0.135, 0.04, { color: RD, mat: 'paint', at: [0, 0.05, 0.315] }, 0.012); sticker(hip, 'star', 0.165, 0.165, [0, 0.055, 0.3365], [0, 0, 0], RD);
    L.put(cyl(0.1, 0.11, 0.42, 16, 0.03), { color: C, mat: 'dark', at: [0, -0.2, 0] }); L.put(lathe([[0, -0.82], [0.1, -0.8], [0.17, -0.56], [0.15, -0.38], [0.07, -0.3], [0, -0.3]], 20, 60), { color: B }); hex(L, 0.1, 0.1, { at: [0, -0.4, 0.12] }, 0.02); L.put(box(0.24, 0.14, 0.54, 0.06), { color: A, mat: 'steel', at: [0, -0.92, 0.1] }); L.put(box(0.25, 0.05, 0.56, 0.02), { color: C, at: [0, -0.98, 0.1] });
    T.put(cyl(0.2, 0.19, 0.2, 18, 0.04), { color: C, mat: 'dark', at: [0, 0.05, 0] }); T.put(lathe([[0, 0.12], [0.22, 0.14], [0.36, 0.32], [0.46, 0.58], [0.38, 0.76], [0.18, 0.84], [0, 0.84]], 28, 60), { color: B, scale: [1.08, 1, 0.76] });
    T.put(lathe([[0.425, 0.46], [0.462, 0.485], [0.486, 0.58], [0.462, 0.645], [0.42, 0.67]], 36, 70), { color: D, scale: [1.08, 1, 0.76] }); for (const [x, z, r] of [[0.066, 0.376, 0.1], [0.196, 0.35, 0.3]]) for (const s of [-1, 1]) sticker(T, 'star', 0.128, 0.128, [x * s, 0.575, z], [-0.04, r * s, 0], D);
    H.put(cyl(0.15, 0.15, 0.24, 20, 0.02), { color: STEEL, mat: 'chrome', at: [0, 0.03, 0] }); for (let i = 0; i < 3; i++) H.put(torus(0.152, 0.02, 24, 8), { color: STEEL, mat: 'steel', at: [0, -0.035 + i * 0.062, 0], rot: [0.09, 0, 0] });
    H.put(cyl(0.405, 0.405, 0.06, 32, 0.025), { color: STEEL, mat: 'steel', at: [0, 0.15, 0] }); hex(H, 0.42, 0.34, { at: [0, 0.35, 0], rot: [Z, 0, 0] }, 0.035); H.put(cyl(0.34, 0.27, 0.07, 32, 0.03), { color: A, mat: 'steel', at: [0, 0.54, 0] }); H.put(cyl(0.21, 0.2, 0.02, 28, 0.006), { color: C, at: [0, 0.58, 0] }); sticker(H, 'star', 0.27, 0.27, [0, 0.592, 0], [-Z, 0, 0], C);
    H.put(box(0.36, 0.155, 0.06, 0.05), { color: GLASS, mat: 'glass', at: [0, 0.39, 0.354] }); H.put(torus(0.066, 0.014, 16, 6, Math.PI), { color: C, at: [0, 0.278, 0.365], rot: [Z, 0, 0] });
    hex(U, 0.18, 0.2, { rot: [0, Z, 0] }); U.put(sphere(0.125, 18), { color: C, mat: 'dark', scale: [1.05, 1, 1] }); U.put(cyl(0.085, 0.085, 0.36, 14, 0.02), { color: C, mat: 'dark', at: [0, -0.22, 0] }); U.put(cyl(0.12, 0.11, 0.16, 16, 0.03), { color: B, at: [0, -0.24, 0] });
    E.put(sphere(0.11, 16), { color: C, mat: 'dark' }); E.put(cyl(0.12, 0.15, 0.32, 18, 0.04), { color: B, at: [0, -0.2, 0] }); E.put(torus(0.145, 0.028, 22, 8), { color: D, at: [0, -0.32, 0] }); E.put(cyl(0.075, 0.075, 0.44, 14, 0.01), { color: STEEL, mat: 'chrome', at: [0, -0.52, 0] }); for (let i = 0; i < 6; i++) E.put(torus(0.078, 0.014, 14, 6), { color: STEEL, mat: 'steel', at: [0, -0.42 - i * 0.055, 0] }); hex(E, 0.18, 0.15, { at: [0, -0.78, 0], rot: [Z, 0, 0] });
    K.put(cyl(0.085, 0.085, 0.07, 18, 0.02), { color: A, mat: 'steel', at: [0, 0, 0], rot: [Z, 0, 0] }); K.put(cyl(0.042, 0.042, 0.34, 14, 0.01), { color: STEEL, mat: 'chrome', at: [0, 0, -0.15], rot: [Z, 0, 0] }); K.put(box(0.14, 0.085, 0.17, 0.03), { color: D, at: [0, 0, -0.35] }); K.pair(torus(0.145, 0.05, 28, 10), { color: D, at: [0.19, 0, -0.4], scale: [1, 0.85, 1] });
    ap.put(box(0.94, 0.62, 0.2, 0.07), { color: A, mat: 'steel', at: [0, 0.52, 0.32] }); ap.put(box(0.66, 0.34, 0.1, 0.04), { color: C, at: [0, 0.52, 0.42] }); sticker(ap, 'hazard', 0.6, 0.1, [0, 0.52, 0.473]); ap.put(box(0.9, 0.6, 0.18, 0.07), { color: A, mat: 'steel', at: [0, 0.52, -0.3] }); for (const x of [-0.38, 0.38]) for (const y of [0.3, 0.74]) ap.put(cyl(0.045, 0.04, 0.05, 6, 0.01), { color: C, at: [x, y, 0.43], rot: [Z, 0, 0] });
    as.put(box(0.44, 0.38, 0.56, 0.1), { color: A, mat: 'steel' }); as.put(box(0.46, 0.08, 0.58, 0.03), { color: C, at: [0, -0.12, 0] }); as.put(cyl(0.1, 0.1, 0.08, 6, 0.02), { color: D, at: [0.22, 0.02, 0], rot: [0, 0, Z] });
    al.put(box(0.34, 0.42, 0.4, 0.08), { color: A, mat: 'steel', at: [0, -0.6, 0.02] }); al.put(box(0.36, 0.07, 0.42, 0.025), { color: C, at: [0, -0.5, 0.02] });
    a.add('hip', null, hip, [0, 1.0, 0]); a.add('legR', 'hip', L, [-0.2, 0, 0]); a.add('legL', 'hip', L, [0.2, 0, 0]); a.add('torso', 'hip', T, [0, 0.1, 0]); a.add('head', 'torso', H, [0, 0.84, 0.02]); a.add('key', 'torso', K, [0, 0.56, -0.36]);
    a.add('shR', 'torso', U, [-0.52, 0.62, 0]); a.add('elR', 'shR', E, [0, -0.42, 0]); a.add('shL', 'torso', U, [0.52, 0.62, 0]); a.add('elL', 'shL', E, [0, -0.42, 0]);
    a.add('aBody', 'torso', ap); a.add('aShR', 'shR', as, [-0.06, 0.02, 0], [0, 0, 0], [-1, 1, 1]); a.add('aShL', 'shL', as, [0.06, 0.02, 0]); a.add('aLgR', 'legR', al); a.add('aLgL', 'legL', al);
    return { size: 2.5, eyes: [0.082, 0.39, 0.391], arms: { rs: -0.62, ro: 0.28, re: -1.05, ls: -0.5, lo: 0.24, le: -1.2 }, hy: 1.0,
      post(b, p, t) { const k = b.armor; b.turn = (b.turn || 0) + Math.min(0.05, Math.max(0, t - (b.turnAt ?? t))) * (1.1 + k * 6) * (1 - p.dead); b.turnAt = t; b.by.key.r[2] = b.turn; // 變重裝後發條轉得飛快
        for (const n of ['aBody', 'aShR', 'aShL', 'aLgR', 'aLgL']) { const q = b.by[n]; q.hidden = k < 0.02; for (let i = 0; i < 3; i++) q.s[i] = q.s0[i] * Math.max(0.01, k); } } };
  },
};

export class FoeBot extends Actor {
  constructor(renderer, id, prep = null) { // prep：針對玩家打法的改裝
    super(renderer);
    this.kind = id; this.pose = blankPose(); this.armor = 0; this.blink = 2;
    const c = FOES[id](this); this.cfg = c; this.height = c.size;
    const e = c.eyes, r = id === 'smash' || id === 'dozer' ? 0.05 : 0.043;
    for (const s of [-1, 1]) { this.add('eye' + s, 'head', eyeGeo(r), [e[0] * s, e[1], e[2]], [0, 0, s * (id === 'bucket' ? 0 : -0.22)]); this.add('x' + s, 'head', deadEyeGeo(), [e[0] * s, e[1], e[2] + 0.005]).hidden = true; }
    fitGear(this, id, prep);
  }
  update(world, t, dt) {
    const p = this.pose, c = this.cfg, by = this.by;
    this.rest();
    const alive = 1 - p.dead, fly = c.fly ? (Math.sin(t * 2.6) * 0.09 - p.dizzy * 0.35) * alive : 0;
    this.root = m4.mul(world, m4.trs([p.z, p.y + fly, p.x], [p.pitch, p.yaw, p.roll], [1 + p.sq * 0.6, 1 - p.sq, 1 + p.sq * 0.6]));
    const br = Math.sin(t * (c.heavy ? 1.7 : 2.3) + 1) * 0.013 * alive, sway = Math.sin(t * 1.2 + 2) * 0.035 * alive, cr = p.crouch + 0.02 + br;
    by.hip.p[1] = c.hy - (c.caster ? 0 : cr) - (c.fly ? 0 : 0);
    if (by.legR) { const k = (c.hy - cr) / c.hy, st = Math.sin(p.step) * 0.45; by.legR.s[1] *= k; by.legL.s[1] *= k; by.legR.r[0] = st - p.pitch * 0.2; by.legL.r[0] = -st - p.pitch * 0.2; by.legR.r[2] = -0.06 - p.crouch * 0.4; by.legL.r[2] = 0.06 + p.crouch * 0.4; }
    const wob = p.dizzy * 0.14;
    by.torso.r = [p.lean + 0.04 + p.dizzy * 0.16, p.twist + sway * 0.6, p.bend + Math.sin(t * 6) * wob]; by.head.r = [p.nod - p.lean * 0.45 + p.dizzy * 0.22, p.head - p.twist * 0.5 + sway, p.tilt + Math.sin(t * 6 + 1) * wob * 1.5];
    if (by.shR) { const q = c.arms, i = Math.sin(t * 2.1) * 0.04 * alive; by.shR.r = [q.rs + p.rs + i, p.rt, -(q.ro + p.ro)]; by.elR.r[0] = q.re + p.re; by.shL.r = [q.ls + p.ls - i, p.lt, q.lo + p.lo]; by.elL.r[0] = q.le + p.le; }
    if (by.padR) { by.padR.r[2] = -Math.max(0, p.wy) * 0.4; by.padL.r[2] = Math.max(0, p.wy) * 0.4; }
    this.blink -= dt; const closed = this.blink < 0.1; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3; const bad = p.dead > 0.5 || p.dizzy > 0.5;
    for (const s of [-1, 1]) { by['eye' + s].hidden = bad; by['x' + s].hidden = !bad; by['eye' + s].s[1] = closed ? 0.12 : 1; }
    wipe(this, t); if (c.post) c.post(this, p, t);
    this.finish();
  }
  muzzle() { const c = this.cfg; return c.tip ? this.pos(c.tip, [0, 0.6, 0]) : c.weapon ? this.pos(c.weapon, [0, 1.2, 0]) : this.by.shovel ? this.pos('shovel', [0, 0, 0.2]) : this.pos('elR', [0, -0.5, 0]); }
  center() { return this.pos('torso', [0, 0.4, 0]); }
}
export const FOE_IDS = Object.keys(FOES);
