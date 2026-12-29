// 物品模型與圖示：掉在地上、背包格子、掉落卡片都用同一份模型。
import * as THREE from './three.js';
import { uber } from './materials.js';
import { weaponGeometry } from './gear.js';
import { heroRig, matOf, ss } from './hero.js';
import { Geo, ball, box, lathe, mixc, plate, rows, tube } from './geo.js';
import { QUALITIES, itemSlot } from '../rules/index.js';

const CLOTH = [0.9, 0, 0], HALF = Math.PI / 2;
/** 上半身的東西掛起來的樣子。 */
function jacket(it) {
  const g = new Geo(), B = matOf(it), sz = 0.62;
  if (B.kind === 'shade') { // 斗蓬
    g.add(lathe(rows([[0.36, -0.3], [0.35, -0.26], [0.29, 0.02], [0.245, 0.17], [0.16, 0.29], [0.085, 0.34]], 0.016), 34, { sz: 0.6, wobble: (u, y) => 1 + 0.07 * Math.sin(u * 6.283 * 7) * ss(0.2, -0.3, y) }), { color: (x, y, z) => (y < -0.25 || Math.abs(y + 0.13) < 0.03 || Math.abs(y + 0.045) < 0.014 || (z > 0 && Math.abs(x) < 0.012 && y > 0.02) ? B.trim : mixc(B.dark, B.base, ss(-0.3, 0.1, y))), mat: CLOTH });
    g.add(lathe([[0.08, 0.3], [0.15, 0.31], [0.165, 0.36], [0.13, 0.42], [0.07, 0.4]], 18, { sz: 0.8, wobble: (u, y) => 1 + 0.06 * Math.sin(u * 31 + y * 30) }), { color: B.trim, mat: CLOTH }); return g.build();
  }
  if (B.kind === 'leather') { // 皮夾克
    g.add(lathe(rows([[0.18, -0.2], [0.19, -0.15], [0.186, 0.0], [0.214, 0.16], [0.21, 0.26], [0.17, 0.33], [0.09, 0.37]], 0.03), 36, { sz }), { color: (x, y, z) => (y < -0.145 ? B.trim : z > 0 && Math.abs(x) < 0.03 + ss(-0.1, 0.3, y) * 0.05 ? '#2456a0' : mixc(B.dark, B.base, ss(-0.2, 0.25, y))), mat: B.mat });
    g.add(lathe([[0.09, 0.3], [0.19, 0.28], [0.225, 0.33], [0.19, 0.4], [0.1, 0.41]], 20, { sz: 0.78, wobble: (u, y) => 1 + 0.05 * Math.sin(u * 6.283 * 12 + y * 60) }), { color: B.trim, mat: CLOTH });
    for (const s of [-1, 1]) { g.add(tube([[0.19 * s, 0.27, 0], [0.28 * s, 0.12, 0.02], [0.3 * s, -0.12, 0.05]], [0.085, 0.078, 0.07], 11), { color: B.base, mat: B.mat }); g.add(lathe([[0.068, -0.03], [0.084, -0.02], [0.084, 0.03], [0.068, 0.035]], 12), { at: [0.301 * s, -0.12, 0.05], color: B.trim, mat: CLOTH }); g.add(box(0.085, 0.09, 0.02, 0.01), { at: [s * 0.115, 0.08, 0.118], rot: [0, s * 0.5, 0], color: B.dark, mat: B.mat }); } return g.build();
  }
  if (B.kind === 'plate') { // 鋼板背心
    for (const z of [0.12, -0.12]) g.add(plate([[-0.17, 0.32], [-0.08, 0.34], [-0.06, 0.26], [0.06, 0.26], [0.08, 0.34], [0.17, 0.32], [0.21, 0.18], [0.2, -0.2], [-0.2, -0.2], [-0.21, 0.18]], 0.05, 0.016), { at: [0, 0, z], color: B.base, mat: B.mat }), g.add(box(0.4, 0.1, 0.062, 0.012), { at: [0, 0.05, z], color: B.trim, mat: B.trimMat });
    for (const [x, y] of [[-0.15, 0.25], [0.15, 0.25], [-0.16, -0.15], [0.16, -0.15]]) g.add(ball(0.02, 0.02, 0.014, 7, 5), { at: [x, y, 0.152], color: B.dark, mat: B.mat }); for (const s of [-1, 1]) { for (const y of [0.0, -0.13]) g.add(box(0.03, 0.05, 0.24, 0.01), { at: [s * 0.2, y, 0], color: '#7a4a2a', mat: CLOTH }); g.add(box(0.07, 0.04, 0.26, 0.012), { at: [s * 0.125, 0.33, 0], color: '#7a4a2a', mat: CLOTH }); g.add(lathe([[0.07, -0.08], [0.125, -0.075], [0.14, -0.01], [0.125, 0.05], [0.06, 0.07]], 16, { wobble: (u) => 1 + (Math.sin(u * 6.283 * 9) > 0 ? 0.045 : 0) }), { at: [0.24 * s, 0.25, 0], rot: [0, 0, -0.5 * s], color: '#33363a', mat: [0.95, 0, 0] }); g.add(lathe([[0, 0.05], [0.08, 0.055], [0.07, 0.075], [0, 0.085]], 12), { at: [0.24 * s, 0.25, 0], rot: [0, 0, -0.5 * s], color: B.trim, mat: B.trimMat }); } return g.build();
  }
  g.add(box(0.38, 0.34, 0.2, 0.05), { at: [0, 0.12, 0], color: B.base, mat: B.mat }); g.add(box(0.22, 0.14, 0.03, 0.012), { at: [0, 0.17, 0.105], color: B.dark, mat: B.mat }); for (let k = 0; k < 3; k++) g.add(box(0.044, 0.1, 0.02, 0.006), { at: [-0.062 + k * 0.062, 0.17, 0.122], color: k === 1 ? '#ffffff' : B.trim, mat: B.trimMat }); // 動力骨架
  g.add(lathe([[0.17, -0.2], [0.2, -0.18], [0.2, -0.08], [0.17, -0.06]], 18, { sz: 0.72 }), { color: B.dark, mat: B.mat }); g.add(box(0.1, 0.22, 0.06, 0.02), { at: [0, -0.06, -0.09], color: B.dark, mat: B.mat }); for (const s of [-1, 1]) { g.add(box(0.15, 0.13, 0.19, 0.04), { at: [s * 0.25, 0.26, 0], rot: [0, 0, -0.25 * s], color: B.base, mat: B.mat }); g.add(box(0.05, 0.05, 0.2, 0.01), { at: [s * 0.27, 0.27, 0], rot: [0, 0, -0.25 * s], color: B.trim, mat: B.trimMat }); g.add(tube([[0.29 * s, 0.22, 0], [0.31 * s, 0.02, 0], [0.3 * s, -0.16, 0.05]], 0.03, 8), { color: (x, y) => (y < 0.1 && y > -0.02 ? '#e6ecee' : B.dark), mat: [0.35, 0.6, 0] }); g.add(lathe([[0, -0.05], [0.055, -0.05], [0.055, 0.05], [0, 0.05]], 12), { at: [0.31 * s, 0.02, 0], rot: [0, 0, HALF], color: B.base, mat: B.mat }); } return g.build();
}
/** 褲子和護腿：左右一雙，上面有腰帶。 */
function trousers(it) {
  const g = new Geo(), L = matOf(it), w = L.kind === 'shade' ? 1.24 : 1; g.add(lathe([[0.2, 0.26], [0.215, 0.28], [0.213, 0.35], [0.195, 0.365]], 20, { sz: 0.62 }), { color: L.kind === 'leather' ? L.dark : L.trim, mat: L.trimMat }); g.add(lathe([[0.215, 0.1], [0.214, 0.2], [0.202, 0.3]], 20, { sz: 0.62 }), { color: L.hard ? L.dark : L.base, mat: L.hard ? CLOTH : L.mat }); g.add(box(0.07, 0.07, 0.03, 0.01), { at: [0, 0.315, 0.135], color: '#e8c25a', mat: [0.35, 0.6, 0] });
  for (const s of [-1, 1]) {
    const x = 0.112 * s; g.add(lathe([[0.074 * w, -0.46], [0.086 * w, -0.44], [0.09 * w, -0.2], [0.1 * w, 0.05], [0.108, 0.2]], 14), { at: [x, 0, 0], color: (a, y) => (L.kind === 'shade' && (Math.abs(y + 0.38) < 0.03 || Math.abs(y + 0.28) < 0.014) ? L.trim : mixc(L.dark, L.base, L.hard ? 0.12 : ss(-0.5, 0.1, y))), mat: L.hard ? CLOTH : L.mat });
    if (L.kind === 'leather') { g.add(plate([[-0.085, 0.14], [0.085, 0.14], [0.09, -0.34], [0, -0.4], [-0.09, -0.34]], 0.026, 0.012), { at: [x, 0, 0.09], rot: [0, 0.24 * s, 0], color: L.base, mat: L.mat }); for (const y of [0.05, -0.24]) g.add(box(0.2, 0.034, 0.05, 0.01), { at: [x, y, 0.09], rot: [0, 0.24 * s, 0], color: L.trim, mat: L.trimMat }); }
    if (L.hard) { g.add(plate([[-0.08, 0.14], [0.08, 0.14], [0.09, -0.08], [-0.09, -0.08]], 0.04, 0.014), { at: [x, 0, 0.1], rot: [0, 0.24 * s, 0], color: (a, y) => (y > 0.07 ? L.trim : L.base), mat: L.mat }); g.add(box(0.14, 0.1, 0.09, 0.025), { at: [x, -0.15, 0.075], color: L.trim, mat: L.trimMat }); g.add(plate([[-0.07, 0.1], [0.07, 0.1], [0.058, -0.2], [-0.058, -0.2]], 0.036, 0.014), { at: [x, -0.24, 0.085], color: L.base, mat: L.mat }); if (L.kind === 'power') g.add(tube([[x + 0.12 * s, 0.14, 0], [x + 0.125 * s, -0.4, 0]], 0.034, 8), { color: (a, y) => (y < -0.05 && y > -0.2 ? '#e6ecee' : L.dark), mat: [0.35, 0.6, 0] }); }
  }
  return g.build();
}

const geos = new Map();
/** 置中、縮放到差不多大小的物品幾何。 */
export function itemGeometry(item) {
  const key = `${item.tpl}|${item.q}|${item.pre ?? ''}`; let g = geos.get(key); if (g) return g;
  const slot = itemSlot(item);
  if (slot === 'main' || slot === 'off') { g = weaponGeometry(item).geo; if (slot === 'main') g.rotateZ(-0.72); else g.rotateY(-0.45); } else if (slot === 'body' || slot === 'legs') { g = slot === 'body' ? jacket(item) : trousers(item); g.rotateY(-0.32); } else { g = heroRig({ [slot]: item }, slot).geo.build(); if (slot === 'feet') g.rotateY(-0.7); if (slot === 'hands') { g.rotateX(Math.PI); g.rotateZ(-0.35); } if (slot === 'head') g.rotateY(-0.42); }
  g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); const k = 1 / Math.max(s.x, s.y, s.z * 0.8); g.scale(k, k, k);
  if (geos.size > 90) { const first = geos.keys().next().value; geos.get(first).dispose(); geos.delete(first); }
  geos.set(key, g); return g;
}

/** 把物品畫成小圖。和遊戲共用同一個 WebGL，不另外開。 */
export class Icons {
  constructor(engine) {
    this.engine = engine; this.cache = new Map(); this.size = 144;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(22, 1, 0.1, 20); this.cam.position.set(0, 0.42, 3.1); this.cam.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight('#e4f0ff', '#caa27a', 2.0)); const a = new THREE.DirectionalLight('#fff3dc', 3.6); a.position.set(-2, 3.4, 3); const b = new THREE.DirectionalLight('#9fd2ff', 1.6); b.position.set(3, 1.0, -2); this.scene.add(a, b);
    this.mat = uber({ rim: 0.2, key: 'icon', final: 'outgoingLight = totalEmissiveRadiance*.4 + outgoingLight;' }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.scene.add(this.mesh);
    this.rt = new THREE.WebGLRenderTarget(this.size, this.size, { samples: 4, depthBuffer: true }); this.buf = new Uint8Array(this.size * this.size * 4); this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = this.size; this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }
  get(item) {
    const key = `${item.tpl}|${item.q}|${item.pre ?? ''}`; let url = this.cache.get(key); if (url) return url;
    const r = this.engine.renderer, n = this.size, old = this.shield(true); this.mesh.geometry = itemGeometry(item);
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.readRenderTargetPixels(this.rt, 0, 0, n, n, this.buf); r.setRenderTarget(null); r.setClearColor(cc, ca); this.shield(false, old);
    const im = this.ctx.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = ((n - 1 - y) * n + x) * 4, d = (y * n + x) * 4, a = this.buf[s + 3] / 255; for (let k = 0; k < 3; k++) { const v = a > 0 ? this.buf[s + k] / 255 / a : 0; im.data[d + k] = 255 * Math.min(1, v) ** (1 / 2.2); } im.data[d + 3] = this.buf[s + 3]; }
    this.ctx.putImageData(im, 0, 0); url = this.canvas.toDataURL('image/png'); this.cache.set(key, url); return url;
  }
  /** 畫圖示時暫時關掉熱霾、沙暴和屋頂，免得物品跟著場景變色。 */
  shield(on, old) {
    const u = this.engine.U, sm = this.engine.renderer.shadowMap;
    if (on) { const o = { fog: u.uFog.value.clone(), storm: u.uStorm.value.y, roof: u.uRoofOn.value, sh: sm.autoUpdate }; u.uFog.value.set(900, 1000, 0); u.uStorm.value.y = 0; u.uRoofOn.value = 0; sm.autoUpdate = false; return o; }
    u.uFog.value.copy(old.fog); u.uStorm.value.y = old.storm; u.uRoofOn.value = old.roof; sm.autoUpdate = old.sh; return null;
  }
}
export const qualityColor = (item) => QUALITIES[item.q].color;
