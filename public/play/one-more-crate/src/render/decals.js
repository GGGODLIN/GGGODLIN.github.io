// 噴漆字樣、標誌與地板的彩繪：全部用畫布現畫，不用任何圖檔。
import * as THREE from './three.js';
import { isLow } from './materials.js';
import { seeded } from './geo.js';

const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",sans-serif';
/** 圖集裡每個圖樣的位置（以 128 為一格）：x, y, 寬, 高。 */
const CELL = {
  0: [0, 0, 1, 1], 1: [1, 0, 1, 1], 2: [2, 0, 1, 1], 3: [3, 0, 1, 1], 4: [4, 0, 1, 1], 5: [5, 0, 1, 1], 6: [6, 0, 1, 1], 7: [7, 0, 1, 1], 8: [0, 1, 1, 1], 9: [1, 1, 1, 1],
  arrow: [2, 1, 1, 1], fragile: [3, 1, 1, 1], umbrella: [4, 1, 1, 1], up: [5, 1, 1, 1], danger: [6, 1, 1, 1], cross: [7, 1, 1, 1],
  name: [0, 2, 4, 1], whale: [4, 2, 2, 2], wind: [0, 3, 2, 1], salt: [2, 3, 2, 1], gull: [6, 2, 2, 1], tide: [6, 3, 2, 1],
  bunks: [0, 4, 2, 1], racks: [2, 4, 2, 1], mess: [4, 4, 2, 1], tank: [6, 4, 2, 1], engine: [0, 5, 2, 1], hold: [2, 5, 2, 1], shut: [4, 5, 2, 1], captain: [6, 5, 2, 1], hazard: [0, 6, 4, 1], band: [4, 6, 4, 1], porthole: [0, 7, 1, 1], stain: [1, 7, 2, 1],
};
let atlas = null;
/** @returns {{tex: import('./three.js').Texture, uv: (name:string|number)=>number[]}} */
export function decalAtlas() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), W = '#fff', rnd = seeded(77);
  const cell = (k, fn) => { const [x, y, w, h] = CELL[k]; g.save(); g.beginPath(); g.rect(x * 128 + 2, y * 128 + 2, w * 128 - 4, h * 128 - 4); g.clip(); g.translate(x * 128 + w * 64, y * 128 + h * 64); g.fillStyle = g.strokeStyle = W; fn(w * 128, h * 128); g.restore(); };
  g.textAlign = 'center'; g.textBaseline = 'middle'; const text = (s, px, x = 0, y = 4, weight = 900) => { g.font = `${weight} ${px}px ${FONT}`; g.fillText(s, x, y); };
  for (let k = 0; k < 10; k++) cell(k, () => { g.font = `900 124px "Arial Black","Helvetica Neue",${FONT}`; g.fillText(String(k), 0, 8); });
  cell('arrow', () => { g.beginPath(); for (const [x, y] of [[0, -52], [46, 0], [20, 0], [20, 52], [-20, 52], [-20, 0], [-46, 0]]) g.lineTo(x, y); g.fill(); });
  cell('up', () => { for (const s of [-24, 24]) { g.beginPath(); for (const [x, y] of [[0, -44], [22, -12], [8, -12], [8, 32], [-8, 32], [-8, -12], [-22, -12]]) g.lineTo(x + s, y); g.fill(); } g.fillRect(-50, 40, 100, 9); });
  cell('fragile', () => { g.beginPath(); g.moveTo(-26, -46); g.lineTo(26, -46); g.bezierCurveTo(26, 0, 12, 10, 5, 14); g.lineTo(5, 36); g.lineTo(24, 46); g.lineTo(-24, 46); g.lineTo(-5, 36); g.lineTo(-5, 14); g.bezierCurveTo(-12, 10, -26, 0, -26, -46); g.fill(); });
  cell('umbrella', () => { g.beginPath(); g.arc(0, -4, 44, Math.PI, 0); g.fill(); g.lineWidth = 8; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 34); g.arc(10, 34, 10, Math.PI, 0, true); g.stroke(); });
  cell('danger', () => { g.beginPath(); g.moveTo(0, -50); g.lineTo(52, 42); g.lineTo(-52, 42); g.closePath(); g.lineWidth = 11; g.lineJoin = 'round'; g.stroke(); g.fillRect(-6, -18, 12, 32); g.fillRect(-6, 20, 12, 12); });
  cell('cross', () => { g.fillRect(-14, -44, 28, 88); g.fillRect(-44, -14, 88, 28); });
  cell('name', () => { g.font = `900 112px ${FONT}`; const s = '赤鯨號'; [...s].forEach((q, i) => g.fillText(q, (i - 1) * 150, 6)); });
  cell('whale', () => { g.beginPath(); g.moveTo(-104, 10); g.bezierCurveTo(-96, -62, 10, -76, 60, -20); g.bezierCurveTo(74, -4, 84, -20, 84, -44); g.bezierCurveTo(100, -56, 116, -50, 118, -40); g.bezierCurveTo(104, -34, 104, 20, 60, 44); g.bezierCurveTo(10, 72, -84, 74, -104, 10); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(-62, 2, 7, 0, 7); g.fill(); g.lineWidth = 6; g.beginPath(); g.moveTo(-98, 24); g.quadraticCurveTo(-60, 40, -30, 22); g.stroke(); g.globalCompositeOperation = 'source-over'; g.lineWidth = 9; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-30, -70); g.quadraticCurveTo(-30 + s * 6, -100, -30 + s * 30, -96); g.stroke(); } });
  const line = (k, s, px = 78) => cell(k, () => text(s, px)); line('wind', '南風海運', 56); line('salt', '大鹽湖', 74);
  cell('gull', () => { g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(-104, 10); g.quadraticCurveTo(-56, -46, -4, 16); g.quadraticCurveTo(50, -46, 104, 4); g.stroke(); });
  cell('tide', () => { g.lineWidth = 12; for (const y of [-28, 4, 36]) { g.beginPath(); for (let x = -108; x <= 108; x += 6) g.lineTo(x, y + Math.sin(x * 0.07) * 11); g.stroke(); } });
  const sign = (k, s, bg, fg = '#fff') => cell(k, (w, h) => { g.fillStyle = bg; g.beginPath(); g.roundRect(-w / 2 + 8, -h / 2 + 16, w - 16, h - 32, 14); g.fill(); g.lineWidth = 5; g.strokeStyle = fg; g.beginPath(); g.roundRect(-w / 2 + 16, -h / 2 + 24, w - 32, h - 48, 9); g.stroke(); g.fillStyle = fg; text(s, s.length > 3 ? 48 : 60, 0, 5); });
  sign('bunks', '船員房', '#2672cc'); sign('racks', '倉庫', '#f07f1c'); sign('mess', '餐廳', '#d63a28'); sign('tank', '淡水櫃', '#1f8f6a'); sign('engine', '輪機艙', '#d63a28'); sign('hold', '船艙入口', '#2672cc'); sign('shut', '塌陷封閉', '#f4b61e', '#26242a'); sign('captain', '船長室', '#26242a', '#f4c94e');
  cell('hazard', (w, h) => { g.fillStyle = '#f4b61e'; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = '#26242a'; for (let x = -w; x < w; x += 72) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 36, h / 2); g.lineTo(x + 36 + h, -h / 2); g.lineTo(x + h, -h / 2); g.fill(); } });
  cell('band', (w, h) => { g.fillRect(-w / 2, -h * 0.28, w, h * 0.56); });
  cell('porthole', () => { g.fillStyle = '#e0b04a'; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill(); g.fillStyle = '#2c7fb0'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); g.fillStyle = '#9fdcf5'; g.beginPath(); g.arc(-8, -10, 26, 0, 7); g.fill(); g.fillStyle = '#8a6426'; for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(Math.sin(k * 0.785) * 48, Math.cos(k * 0.785) * 48, 4.5, 0, 7); g.fill(); } });
  cell('stain', (w, h) => { for (let k = 0; k < 60; k++) { g.globalAlpha = 0.12; g.beginPath(); g.ellipse((rnd() - 0.5) * w * 0.6, (rnd() - 0.5) * h * 0.5, 10 + rnd() * 34, 6 + rnd() * 16, rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; });
  // 噴漆剝落
  g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 5200; k++) { const y = rnd() * 1024; if (y > 512 && y < 768) continue; g.globalAlpha = 0.25 + rnd() * 0.6; const s = 0.6 + rnd() ** 3 * 4.6; g.fillRect(rnd() * 1024, y, s, s * (0.5 + rnd())); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  atlas = { tex, uv: (k) => { const [x, y, w, h] = CELL[k]; return [(x * 128 + 2) / 1024, 1 - ((y + h) * 128 - 2) / 1024, ((x + w) * 128 - 2) / 1024, 1 - (y * 128 + 2) / 1024]; } };
  return atlas;
}
/** 面朝 +z 的一張貼花。 */
export function decal(name, w, h) {
  const [a, b, c, d] = decalAtlas().uv(name);
  return { p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 0, 2, 3], uv: [[a, b], [c, b], [c, d], [a, d]] };
}

// ───────────── 船的地板 ─────────────
export const FLOOR = { x0: -13.5, w: 27, z0: -19.6, d: 92 };
/** 甲板的漆線、艙房的地磚、危險線：整條船的地板畫在一張長圖上。 */
export function floorTexture(map) {
  const ppm = isLow() ? 14 : 38, c = document.createElement('canvas'); c.width = Math.round(FLOOR.w * ppm); c.height = Math.round(FLOOR.d * ppm);
  const g = c.getContext('2d'), rnd = seeded(map.seed + 5); g.scale(ppm, ppm); g.translate(-FLOOR.x0, FLOOR.z0); // 之後的座標：x 照舊，y = -z（往下是往北）
  const R = (x, z0, z1, w, col) => { g.fillStyle = col; g.fillRect(x, -z0, w, z0 - z1); }; // z0 是南邊、z1 是北邊
  const seams = (x0, x1, z0, z1, sx, sz, dark, lite) => { g.lineWidth = 0.05; for (let x = x0; x <= x1 + 0.01; x += sx) { g.strokeStyle = dark; g.beginPath(); g.moveTo(x, -z0); g.lineTo(x, -z1); g.stroke(); g.strokeStyle = lite; g.beginPath(); g.moveTo(x + 0.05, -z0); g.lineTo(x + 0.05, -z1); g.stroke(); } for (let z = z0; z >= z1 - 0.01; z -= sz) { g.strokeStyle = dark; g.beginPath(); g.moveTo(x0, -z); g.lineTo(x1, -z); g.stroke(); g.strokeStyle = lite; g.beginPath(); g.moveTo(x0, -z + 0.05); g.lineTo(x1, -z + 0.05); g.stroke(); } };
  const patches = (x0, x1, z0, z1, sx, sz, base, vary) => { for (let x = x0; x < x1; x += sx) for (let z = z0; z > z1; z -= sz) { g.globalAlpha = vary * rnd(); g.fillStyle = rnd() < 0.5 ? '#ffffff' : base; g.fillRect(x, -z, Math.min(sx, x1 - x), Math.min(sz, z - z1)); } g.globalAlpha = 1; };
  const hazard = (x, z0, z1, w, along = 'x') => { g.save(); g.beginPath(); g.rect(x, -z0, w, z0 - z1); g.clip(); g.fillStyle = '#f4b61e'; g.fillRect(x, -z0, w, z0 - z1); g.fillStyle = '#2b2a2e'; const h = z0 - z1; for (let q = -3; q < (along === 'x' ? w : h) + 3; q += 0.62) { g.beginPath(); if (along === 'x') { g.moveTo(x + q, -z0); g.lineTo(x + q + 0.31, -z0); g.lineTo(x + q + 0.31 + h, -z0 + h); g.lineTo(x + q + h, -z0 + h); } else { g.moveTo(x, -z0 + q); g.lineTo(x, -z0 + q + 0.31); g.lineTo(x + w, -z0 + q + 0.31 + w); g.lineTo(x + w, -z0 + q + w); } g.fill(); } g.restore(); };
  const word = (s, x, z, size, col, rot = 0, alpha = 0.8) => { g.save(); g.translate(x, -z); g.scale(1, -1); g.rotate(rot); g.globalAlpha = alpha; g.fillStyle = col; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };

  // ── 甲板 ──
  R(-13.5, -19.6, -54.6, 27, '#5fa093'); patches(-13.5, 13.5, -19.6, -54.6, 2.7, 3.5, '#3f7a70', 0.16); R(-3.75, -19.6, -54.6, 7.5, '#83bba9'); patches(-3.75, 3.75, -19.6, -54.6, 1.875, 3.5, '#5f9e8e', 0.2); seams(-13.5, 13.5, -19.6, -54.6, 2.7, 3.5, 'rgba(24,52,48,.5)', 'rgba(220,255,240,.22)');
  for (const s of [-1, 1]) { R(s * 3.75 - 0.09, -21, -54, 0.18, '#f4c22e'); R(s * 12.4 - 0.05, -20, -54, 0.1, '#f2efe2'); }
  [-26.2, -36.4, -46.6].forEach((z, k) => { for (const s of [-1, 1]) { for (const u of [-3, 0, 3]) { const x = s * 8.3 - s * u; g.strokeStyle = 'rgba(250,246,230,.75)'; g.lineWidth = 0.1; for (const a of [-1, 1]) for (const b of [-1, 1]) { g.beginPath(); g.moveTo(x + a * 1.35, -z + b * 2.5); g.lineTo(x + a * 1.35, -z + b * 3.3); g.lineTo(x + a * 0.6, -z + b * 3.3); g.stroke(); } } word(`${s < 0 ? 'A' : 'B'}${k + 1}`, s * 3.0, z + 3.6, 1.15, '#fdf6e0', 0, 0.85); } });
  hazard(-2.6, -52.9, -54.6, 5.2);
  for (const z of [-24.6, -45.2]) { g.save(); g.translate(0, -z); g.fillStyle = 'rgba(253,246,224,.8)'; g.beginPath(); for (const [x, y] of [[0, 1.3], [1, 0.1], [0.38, 0.1], [0.38, -1.2], [-0.38, -1.2], [-0.38, 0.1], [-1, 0.1]]) g.lineTo(x, y); g.fill(); g.restore(); }

  // ── 船艙 ──
  R(-13.5, -54.6, -88.6, 27, '#5d6b73'); R(-2.65, -54.6, -88.6, 5.3, '#7fb8a4'); patches(-2.65, 2.65, -54.6, -88.6, 1.325, 2.4, '#4f8a78', 0.2); seams(-2.65, 2.65, -54.6, -88.6, 2.65, 2.4, 'rgba(20,46,40,.45)', 'rgba(230,255,244,.2)'); for (const s of [-1, 1]) R(s * 2.3 - 0.07, -54.6, -88.6, 0.14, '#f4c22e');
  for (const r of map.rooms) {
    const x0 = r.x - r.hw - 0.3, w = r.hw * 2 + 0.6, z0 = r.z + r.hd + 0.3, z1 = r.z - r.hd - 0.3;
    if (!r.open) { R(x0, z0, z1, w, '#3b3f45'); continue; }
    if (r.look === 'bunks') { R(x0, z0, z1, w, '#c08f58'); for (let z = z0; z > z1; z -= 0.34) { R(x0, z, z - 0.32, w, ['#c99a62', '#b8854e', '#d3a56d', '#bd8c54'][Math.floor(rnd() * 4)]); } g.fillStyle = 'rgba(80,46,20,.5)'; for (let z = z0; z > z1; z -= 0.34) for (let x = x0 + rnd() * 2; x < x0 + w; x += 2.2) g.fillRect(x, -z, 0.03, 0.34); R(r.x - 2, r.z + 3.2, r.z - 0.2, 4, '#c8402e'); R(r.x - 1.8, r.z + 3.0, r.z, 3.6, '#e2574a'); } else if (r.look === 'mess') { for (let i = 0; i * 0.8 < w; i++) for (let j = 0; j * 0.8 < z0 - z1; j++) R(x0 + i * 0.8, z0 - j * 0.8, z0 - j * 0.8 - 0.79, 0.79, (i + j) % 2 ? '#efe6d2' : '#d9604c'); } else if (r.look === 'racks') { R(x0, z0, z1, w, '#7f93a6'); patches(x0, x0 + w, z0, z1, 1.6, 1.6, '#5f7488', 0.25); seams(x0, x0 + w, z0, z1, 1.6, 1.6, 'rgba(30,44,58,.4)', 'rgba(235,245,255,.2)'); for (const v of [-2.2, 1.7]) { g.strokeStyle = '#f4c22e'; g.lineWidth = 0.1; g.strokeRect(r.x - 2.5, -(r.z + v) - 0.75, 5, 1.5); } } else { R(x0, z0, z1, w, '#6fa58f'); patches(x0, x0 + w, z0, z1, 1.6, 1.6, '#4a7c6a', 0.25); seams(x0, x0 + w, z0, z1, 1.6, 1.6, 'rgba(20,50,40,.4)', 'rgba(230,255,240,.2)'); g.strokeStyle = '#f4c22e'; g.lineWidth = 0.16; g.beginPath(); g.arc(r.x + 0.4 * -r.side, -(r.z - 0.6), 2.1, 0, 7); g.stroke(); }
    hazard(r.side * 3 - 0.45, r.door + 1.35, r.door - 1.35, 0.9, 'z');
  }
  word('輪機艙', 0, -80.6, 1.0, '#fdf6e0', 0, 0.85); g.save(); g.translate(0, 83); g.fillStyle = 'rgba(253,246,224,.85)'; g.beginPath(); for (const [x, y] of [[0, 1.2], [0.9, 0.1], [0.34, 0.1], [0.34, -1], [-0.34, -1], [-0.34, 0.1], [-0.9, 0.1]]) g.lineTo(x, y); g.fill(); g.restore(); hazard(-2.6, -86.7, -88.6, 5.2);

  // ── 輪機艙 ──
  R(-13.5, -88.6, -111.6, 27, '#a99c8a'); patches(-13.5, 13.5, -88.6, -111.6, 2.3, 2.3, '#83776a', 0.3); seams(-11.6, 11.6, -88.6, -109.4, 2.32, 2.3, 'rgba(50,40,34,.45)', 'rgba(255,248,232,.25)'); g.strokeStyle = '#f4c22e'; g.lineWidth = 0.16; g.strokeRect(-3.7, 93.4, 7.4, 10);
  for (const s of [-1, 1]) { R(s > 0 ? 7.9 : -11.6, -95.2, -100.8, 3.7, '#4b5157'); g.strokeStyle = 'rgba(190,205,212,.6)'; g.lineWidth = 0.05; for (let q = 0; q < 3.7; q += 0.31) { g.beginPath(); g.moveTo((s > 0 ? 7.9 : -11.6) + q, 95.2); g.lineTo((s > 0 ? 7.9 : -11.6) + q, 100.8); g.stroke(); } for (let q = 0; q < 5.6; q += 0.31) { g.beginPath(); g.moveTo(s > 0 ? 7.9 : -11.6, 95.2 + q); g.lineTo(s > 0 ? 11.6 : -7.9, 95.2 + q); g.stroke(); } }
  R(-2.2, -105.4, -109.4, 4.4, '#b3382a'); R(-2.0, -105.6, -109.2, 4, '#cf4a38'); g.strokeStyle = '#f4c94e'; g.lineWidth = 0.08; g.strokeRect(-1.8, 105.8, 3.6, 3.2);

  // ── 髒汙：鏽水、油漬、拖痕 ──
  for (let k = 0; k < 190; k++) { const x = -13 + rnd() * 26, z = -20 - rnd() * 91, s = 0.2 + rnd() ** 2 * 1.5; g.globalAlpha = 0.05 + rnd() * 0.13; g.fillStyle = rnd() < 0.6 ? '#8a3f1c' : '#2a2320'; g.beginPath(); g.ellipse(x, -z, s, s * (0.35 + rnd() * 0.6), rnd() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 0.1; g.strokeStyle = '#2a2320'; for (let k = 0; k < 46; k++) { g.lineWidth = 0.05 + rnd() * 0.12; const x = -11 + rnd() * 22, y = 20 + rnd() * 88; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 2 - 1, y + 1.5, x + rnd() * 3 - 1.5, y + 2 + rnd() * 3); g.stroke(); } g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
