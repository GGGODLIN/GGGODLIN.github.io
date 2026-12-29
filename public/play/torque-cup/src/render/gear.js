// 有備而來的對手：針對玩家的打法，在身上多裝一樣看得見的東西。
// 避震圈套脖子（防敲暈）、雨刷裝鏡頭（防噴漆）、輪胎掛身上（防重招）、膠帶纏手臂（防漏油漏電）、護板鎖胸口（防傷害類型）
import { Geo, box, cyl, torus } from './geo.js';
import { TAU } from './math.js';

const Z = Math.PI / 2, O = [0, 0, 0], RUB = '#2b303b', STEEL = '#c3cbd6', CREAM = '#fff8ea', TAPE = '#17b8a0';

function cushion(R, r) { // 紅白相間，像泳圈
  const g = new Geo();
  for (let i = 0; i < 8; i++) g.put(torus(R, r, 6, 14, TAU / 8), { color: i % 2 ? '#ffffff' : '#ff5a36', mat: 'matte', rot: [0, (i / 8) * TAU, 0] });
  return g;
}
function tyre(R, r) {
  const g = new Geo(), n = 16;
  g.put(torus(R, r, 32, 14), { color: RUB, mat: 'rubber' });
  for (const y of [-1, 1]) g.put(torus(R, 0.011, 32, 6), { color: CREAM, mat: 'matte', at: [0, y * r * 0.96, 0] });
  for (let i = 0; i < n; i++) { const k = (i / n) * TAU; g.put(box(0.035, r * 1.35, 0.06, 0.01), { color: '#3d4452', mat: 'rubber', at: [Math.cos(k) * (R + r * 0.93), 0, -Math.sin(k) * (R + r * 0.93)], rot: [0, k, 0] }); }
  return g;
}
const mount = (L) => new Geo().put(cyl(L * 0.2, L * 0.2, 0.07, 18, 0.018), { color: '#ffffff', rot: [Z, 0, 0] }).put(cyl(L * 0.1, L * 0.1, 0.1, 12, 0.008), { color: RUB, rot: [Z, 0, 0] });
const blade = (L) => new Geo().put(box(L * 0.13, L * 0.8, 0.03, 0.01), { color: '#ffffff', at: [0, -L * 0.4, 0.034] }).put(box(L * 0.24, L * 0.86, 0.034, 0.012), { color: '#ff5a36', mat: 'matte', at: [0, -L * 0.62, 0.008] });
const band = (R, h) => new Geo().put(cyl(R, R, h, 20, 0.008), { color: TAPE, mat: 'matte' }).put(cyl(R + 0.007, R + 0.007, h * 0.34, 20, 0.004), { color: '#c9fff3', mat: 'matte', at: [0, h * 0.14, 0], rot: [0.08, 0, 0.07] });
const cross = (L) => { const g = new Geo(); for (const s of [-1, 1]) g.put(box(L, L * 0.27, 0.018, 0.005), { color: s < 0 ? TAPE : '#2fd6bd', mat: 'matte', at: [0, 0, s * 0.007], rot: [0, 0, s * 0.72] }); return g; };
function plate(w, h, color) {
  const g = new Geo(); g.put(box(w, h, 0.06, 0.028), { color: STEEL, mat: 'steel' }); g.put(box(w * 0.96, h * 0.28, 0.066, 0.01), { color });
  for (const x of [-1, 1]) for (const y of [-1, 1]) g.put(cyl(0.028, 0.028, 0.03, 6, 0.008), { color: '#8a94a6', mat: 'steel', at: [x * (w / 2 - 0.05), y * (h / 2 - 0.05), 0.036], rot: [Z, 0, 0] });
  return g;
}
const TYPE = { slash: '#1e78d8', pierce: '#22b07d', crush: '#e8412f', fire: '#ff6a2a', cold: '#5cc4f2', elec: '#ffc51a', wind: '#35c592' };

// 裝在骨架的哪一節、哪個位置、多大
const AT = {
  acid: { neck: ['head', [0, 0, -0.2], [Z, 0, 0], 0.25, 0.08], lens: ['head', [0, 0.17, 0.3], 0.27], tyres: [['tl1', [0, 0.02, 0], O, 0.21, 0.08], ['tl3', [0, 0.02, 0], O, 0.2, 0.075]], bands: [['shR', -0.2, 0.11], ['shL', -0.2, 0.11], ['tl2', 0, 0.176], ['tl4', 0, 0.17]], cross: ['torso', [0, 0.36, 0.14], [-1.2, 0, 0], 0.44], plates: [['torso', [0, 0.35, 0.14], [-1.15, 0, 0], 0.46, 0.32]] },
  tower: { neck: ['head', O, O, 0.22, 0.075], lens: ['head', [0, 0.36, 0.29], 0.28], tyres: [['torso', [0, 0.02, 0], O, 0.3, 0.09]], bands: [['elR', -0.18, 0.066], ['elL', -0.18, 0.066]], cross: ['torso', [0, 0.36, 0.285], [-0.1, 0, 0], 0.4], plates: [['torso', [0, 0.38, 0.29], [-0.1, 0, 0], 0.42, 0.3]] },
  smash: { neck: ['head', [0, 0, -0.02], O, 0.36, 0.1], lens: ['head', [0, 0.32, 0.27], 0.25], tyres: [['padR', [0, 0.02, 0], [0, 0, 0.35], 0.33, 0.1], ['padL', [0, 0.02, 0], [0, 0, -0.35], 0.33, 0.1]], bands: [['uaR', -0.24, 0.175], ['uaL', -0.24, 0.175], ['legR', -0.48, 0.285, 0.15], ['legL', -0.48, 0.285, 0.15]], plates: [['legR', [0, -0.48, 0.3], [-0.12, 0, 0], 0.4, 0.34], ['legL', [0, -0.48, 0.3], [-0.12, 0, 0], 0.4, 0.34]] },
  champ: { neck: ['head', [0, 0.02, 0], O, 0.25, 0.08], lens: ['head', [0, 0.5, 0.41], 0.25], tyres: [['torso', [0, 0.1, 0], O, 0.33, 0.1]], bands: [['elR', -0.16, 0.146], ['elL', -0.16, 0.146]], cross: ['torso', [0, 0.35, 0.31], [0.2, 0, 0], 0.36], plates: [['torso', [0, 0.36, 0.31], [0.2, 0, 0], 0.44, 0.26]] },
};

export function fitGear(a, id, prep) {
  const q = AT[id]; if (!q || !prep) return;
  if (prep === 'stun') { const [on, at, rot, R, r] = q.neck; a.add('gear', on, cushion(R, r), at, rot); }
  else if (prep === 'blind') { const [on, at, L] = q.lens; a.add('gear', on, mount(L), at); a.add('wiper', on, blade(L), at); }
  else if (prep === 'heavy') q.tyres.forEach(([on, at, rot, R, r], i) => a.add('gear' + i, on, tyre(R, r), at, rot));
  else if (prep === 'leak') { q.bands.forEach(([on, y, R, h = 0.11], i) => a.add('gear' + i, on, band(R, h), [0, y, 0])); if (q.cross) { const [on, at, rot, L] = q.cross; a.add('gearX', on, cross(L), at, rot); } }
  else if (TYPE[prep]) q.plates.forEach(([on, at, rot, w, h], i) => a.add('gear' + i, on, plate(w, h, TYPE[prep]), at, rot));
}
// 雨刷平常慢慢刷，鏡頭被噴花就拚命刷
export function wipe(a, t) { const n = a.by.wiper; if (n) n.r[2] = Math.sin(t * (a.wipe ? 13 : 2.6)) * 0.95; }
