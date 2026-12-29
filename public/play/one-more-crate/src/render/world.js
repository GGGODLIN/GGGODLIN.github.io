// 一趟的場景：照 map.js 的資料把沙灘、甲板、船艙、輪機艙蓋出來。外觀的擺設只看種子，不影響玩法。
import * as THREE from './three.js';
import { Geo, ball, box, lathe, mixc, plate, seeded, tube } from './geo.js';
import { U, ROOF, fxMaterial, isLow, uber } from './materials.js';
import * as P from './props.js';
import { decal, decalAtlas } from './decals.js';
import { Curtain, aoTexture, dune, makeDesert, makeFloor, roofTexture, ss } from './terrain.js';
import { CAN } from '../game/map.js';
import { digTime } from '../game/run.js';
import { QUALITIES } from '../rules/index.js';

const TAU = Math.PI * 2, PAINT = [0.6, 0.18, 0], RUST = [0.85, 0.22, 0], BARE = [0.42, 0.75, 0], MATT = [0.9, 0, 0];
const damp = (a, b, r, dt) => b + (a - b) * Math.exp(-r * dt);

/** 沒有圓角的方塊：牆很多，省頂點。 */
const cube = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); return { p: Array.from(g.attributes.position.array), n: Array.from(g.attributes.normal.array), i: Array.from(g.index.array) }; };

/** 曬舊的表面：漆面長鏽斑、立面有流痕、朝上的地方積沙。 */
const WEAR = /* glsl */`{ vec3 wn = normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz), an = abs(wn); vec2 tp = an.y>.62 ? vWPos.xz : an.x>an.z ? vWPos.zy : vWPos.xy;
  vec4 a = texture2D(uDetail, tp*.11), b = texture2D(uDetail, tp*.47+.3); float paint = step(.05,vMat.y)*step(vMat.y,.4), st = texture2D(uDetail, vec2(tp.x*.83, tp.y*.03+.6)).r;
  float rn = a.r*.58+b.r*.42; gRust = paint*smoothstep(.62,.70, rn)*mix(1.,.55,smoothstep(.6,.9,an.y)); diffuseColor.rgb *= 1.-paint*.30*smoothstep(.56,.62,rn)*(1.-gRust); diffuseColor.rgb *= 1.-paint*(1.-an.y)*smoothstep(.5,.72,st)*.24;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33,.115,.04)*(.7+.7*b.r), gRust*.8); diffuseColor.rgb *= .9+.2*b.r;
  float inside = uRoofOn*smoothstep(-53.,-56.,vWPos.z)*step(abs(vWPos.x),13.6); gDust = (1.-inside*.9)*smoothstep(.5,.95,wn.y)*smoothstep(.30,.80, a.a*.6+b.r*.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.60,.33), gDust*.34); }`;
export const worn = (o = {}) => uber({ rim: 0.1, env: 0.45, key: 'worn', fragmentHead: 'uniform sampler2D uDetail; float gRust, gDust;', surface: WEAR, roughCode: 'roughnessFactor = mix(roughnessFactor, .95, max(gRust, gDust));', ...o });
export const decalMat = () => { const m = uber({ map: decalAtlas().tex, transparent: true, key: 'decal', fade: true }); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; m.depthWrite = false; return m; };

/** 品質顏色的光柱：大白天看得見的那種，實心一點。 */
const beamCache = new Map();
export function beamMaterial(q) {
  if (!beamCache.has(q)) beamCache.set(q, fxMaterial({ uniforms: { uC: { value: new THREE.Color(QUALITIES[q].color) }, uK: { value: [0.16, 0.24, 0.34, 0.5, 0.62, 0.74, 0.86, 0.95][q] } }, blending: THREE.CustomBlending,
    vertex: 'varying vec2 vUv; void main(){ vUv=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-c.xyz)); float sx=length(modelMatrix[0].xyz), sy=length(modelMatrix[1].xyz); c.xyz+=r*position.x*sx+vec3(0.,1.,0.)*(position.y+.5)*sy; gl_Position=projectionMatrix*viewMatrix*c; }',
    fragment: 'varying vec2 vUv; uniform vec3 uC; uniform float uK,uTime; void main(){ float x=clamp(1.-abs(vUv.x-.5)*2.,0.,1.), y=clamp(1.-vUv.y,0.,1.); float a=(smoothstep(.0,.9,x)*.55+pow(x,6.)*.8)*pow(y,1.35)*smoothstep(0.,.04,vUv.y); a*=.88+.12*sin(uTime*4.+vUv.y*9.); a*=uK; gl_FragColor=vec4(mix(uC*1.15,vec3(1.5),pow(x,9.)*.65)*a, a*.8); }' }));
  return beamCache.get(q);
}
export const BEAM = new THREE.PlaneGeometry(1, 1);

export class World {
  constructor(map, cfg) {
    this.map = map; this.cfg = cfg; this.group = new THREE.Group(); this.rnd = seeded(map.seed + 11); this.trash = []; this.chunks = new Map(); this.dec = new Map(); this.time = 0;
    this.ao = aoTexture(map); this.roof = roofTexture(map); this.trash.push(this.ao, this.roof); U.uRoof.value = this.roof; U.uRoofOn.value = 1;
    this.mat = worn({ fade: true, key: 'worn-f' }); this.dmat = decalMat(); this.trash.push(this.mat, this.dmat);
    const J = map.jeep, f = [Math.sin(J.rot), Math.cos(J.rot)];
    this.height = (x, z) => {
      const road = Math.exp(-((((x - J.x) * f[1] - (z - J.z) * f[0]) / 3.4) ** 2)), d = z > -21 ? map.areaDist(x, z) : 9, e = Math.abs(x) - 13.7, k = ss(-17.4, -21, z);
      let h = d <= 0 ? 0 : (ss(0, 6, d) * 1.35 + ss(3, 16, d) * (1.3 + dune(x, z) * 1.25)) * (1 - 0.86 * road) * (0.42 + 0.58 * ss(-20, -10, z));
      if (z < -19 && e < 0) return z > -23.6 ? 0.016 : -1.4;
      if (k > 0) h = h * (1 - k) + (-2.1 + ss(1, 15, e) * 2.6 + ss(4, 22, e) * dune(x, z) * 0.9) * k;
      return h;
    };
    this.desert = makeDesert({ height: this.height, ao: this.ao, jeep: [J.x, J.z, ...f] }); this.floor = makeFloor(map, this.ao); this.group.add(this.desert, this.floor); this.trash.push(this.desert.geometry, this.desert.material, this.floor.geometry, this.floor.material, this.floor.userData.tex);
    this.props(); this.hull(); this.walls(); this.outside(); this.seal(); this.shafts();
    this.buildCrates(); this.buildBoxes(); this.buildJeep(); this.buildSkyline(); this.curtain = new Curtain(); this.group.add(this.curtain.group);
  }
  geo(z) { const k = Math.floor(-z / 14); let g = this.chunks.get(k); if (!g) this.chunks.set(k, (g = new Geo())); return g; }
  /** 貼花另外一張網格，跟著同一段一起剔除。 */
  mark(name, w, h, at, rot, color = '#fbf4e2', mat = [0.7, 0, 0]) { const k = Math.floor(-at[2] / 28); let g = this.dec.get(k); if (!g) this.dec.set(k, (g = new Geo())); const q = decal(name, w, h); g.add(q, { at, rot, color, mat, uv: q.uv }); }
  seal() {
    for (const g of this.chunks.values()) { const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m); this.trash.push(m.geometry); } this.chunks.clear();
    for (const g of this.dec.values()) { const m = new THREE.Mesh(g.build(), this.dmat); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m); this.trash.push(m.geometry); } this.dec.clear();
  }

  // ───────────── 照地圖擺的東西 ─────────────
  props() {
    const r = this.rnd; for (const p of this.map.props) {
      const g = this.geo(p.z), { x, z, rot } = p;
      switch (p.kind) {
        case 'can': this.can(p); break;
        case 'open': P.openContainer(g, x, z, rot, p.color, p.w); this.sideMark(x, z, rot, p.color, p.w + 0.12, 2.0, 1.1); break;
        case 'rock': P.boulder(g, r, x, z, p.s, { base: r.pick(['#b8713c', '#a85f30', '#c5834a']) }); if (r() < 0.7) P.boulder(g, r, x + Math.cos(rot) * p.s * 1.1, z + Math.sin(rot) * p.s * 1.0, p.s * 0.42, { base: '#c5834a' }); break;
        case 'plate': P.hullPlate(g, x, z, rot, r); break;
        case 'barrels': P.drums(g, r, x, z, rot, p.n, p.color); break;
        case 'boom': P.boom(g, x, z, rot, p.w); break;
        case 'winch': P.winch(g, x, z, rot); break;
        case 'trolley': P.trolley(g, x, z, rot, p.color); break;
        case 'bunk': P.bunk(g, x, z, rot, Math.floor(r() * 4)); break;
        case 'table': P.roundTable(g, x, z, rot, r); break;
        case 'rack': P.shelf(g, x, z, rot, p.w, r); break;
        case 'mess': P.messTable(g, x, z, rot, r); break;
        case 'tank': P.tankBig(g, x, z, rot); break;
        case 'engine': P.mainEngine(g, x, z); break;
        case 'pump': P.pump(g, x, z); break;
        case 'genset': P.genset(g, x, z, p.side); break;
        default:
      }
    }
  }
  can(p) {
    const r = this.rnd, { x, z, rot } = p;
    if (p.live) { const g = new Geo(); P.container(g, 0, 0, 0, p.color); const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; m.position.set(x, 0, z); m.rotation.y = rot; this.group.add(m); this.trash.push(m.geometry); this.live = { m, p, x, z, rot }; return; }
    const y = p.sunk ? -0.75 : 0, tilt = p.sunk ? [0.1, 0.17] : [0, 0]; P.container(this.geo(z), x, z, rot, p.color, { y, tilt });
    if (p.n > 1) { P.container(this.geo(z), x + 0.08, z + 0.1, rot + 0.03, (p.color + 3) % 7, { y: 2.52 }); this.roofMark(x + 0.08, z + 0.1, rot + 0.03, (p.color + 3) % 7, 5.05); this.sideMark(x + 0.08, z + 0.1, rot + 0.03, (p.color + 3) % 7, CAN.hw + 0.02, 2.4, 1.2, 2.52); } else if (!p.sunk) this.roofMark(x, z, rot, p.color, 2.53);
    if (!p.sunk) this.sideMark(x, z, rot, p.color, CAN.hw + 0.02, 2.4, 1.25);
    if (!p.sunk && r() < 0.8) { const c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [x + lx * c + lz * s, 1.55, z - lx * s + lz * c]; this.mark(r.pick(['fragile', 'umbrella', 'up', 'danger']), 0.46, 0.46, at(-0.56, CAN.hd + 0.02), [0, rot, 0], p.color === 6 ? '#3a4a55' : '#fbf4e2'); }
  }
  /** 貨櫃頂上的大號碼：從上面看最清楚。 */
  roofMark(x, z, rot, color, y) { const r = this.rnd, ink = color === 6 ? '#2672cc' : color === 2 ? '#7a3a1a' : '#fdf7e8', c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c], a = Math.floor(r() * 10), b = Math.floor(r() * 10); if (r() < 0.72) { this.mark(a, 1.15, 1.15, at(-0.52, -1.1), [-Math.PI / 2, rot, 0], ink); this.mark(b, 1.15, 1.15, at(0.52, -1.1), [-Math.PI / 2, rot, 0], ink); } else this.mark('whale', 1.9, 1.9, at(0, -0.9), [-Math.PI / 2, rot, 0], ink); }
  sideMark(x, z, rot, color, hw, w, h, y0 = 0) { const r = this.rnd, ink = color === 6 ? '#d63a28' : color === 2 ? '#7a3a1a' : '#fdf7e8', c = Math.cos(rot), s = Math.sin(rot), k = r.pick(['wind', 'salt', 'gull', 'tide', 'wind', 'tide']); for (const q of [-1, 1]) this.mark(k, w, h, [x + q * hw * c, y0 + 1.36, z - q * hw * s], [0, rot + q * Math.PI / 2, 0], ink); }

  // ───────────── 船殼 ─────────────
  hull() {
    const r = this.rnd, tone = (x, y) => mixc(P.HULL, P.HULL_D, y < 0 ? 0.5 : 0.08);
    // 斷口：船殼從中間裂開，兩邊的鋼板參差不齊
    for (const s of [-1, 1]) {
      const g = this.geo(-19), shape = [[13.9, -2.4], [4.9, -1], [5.3, 0.6], [4.75, 1.3], [5.35, 2.05], [5.0, 2.32], [6.1, 3.0], [5.8, 3.6], [7.3, 3.75], [8.4, 4.45], [10.6, 4.3], [13.9, 4.6]].map(([x, y]) => [x * s, y]);
      g.add(plate(shape, 0.3, 0.03), { at: [0, 0, -19.55], color: tone, mat: RUST });
      g.add(plate([[13.9, 1.72], [5.05, 1.72], [5.28, 2.06], [13.9, 2.06]].map(([x, y]) => [x * s, y]), 0.32, 0.01), { at: [0, 0, -19.55], color: P.CREAM, mat: PAINT });
      for (const x of [6.6, 8.6, 10.6, 12.6]) g.add(cube(0.16, 4.1, 0.4), { at: [s * x, 1.7, -19.95], color: P.HULL_D, mat: RUST });
      g.add(tube([[s * 8.4, 4.75, -19.55], [s * 13.9, 4.95, -19.55]], 0.05, 6), { color: P.CREAM, mat: PAINT }); for (const x of [8.8, 10.5, 12.2, 13.7]) g.add(tube([[s * x, 4.3, -19.55], [s * x, 4.9, -19.55]], 0.04, 5), { color: P.CREAM, mat: PAINT });
      // 往外捲的鐵皮和散落的碎片
      for (const [x, y, a, l] of [[5.2, 0.9, 0.9, 1.0], [5.6, 2.9, 0.7, 1.2]]) g.add(plate([[0, -0.4], [l, -0.25], [l * 1.15, 0.1], [l * 0.7, 0.45], [0, 0.35]], 0.06, 0.01), { at: [s * x, y, -19.4], rot: [0, s > 0 ? Math.PI - a : a, 0.1], color: tone, mat: RUST });
      for (let k = 0; k < 4; k++) g.add(plate([[-0.5, -0.3], [0.4, -0.35], [0.55, 0.2], [-0.2, 0.45]], 0.06, 0.01), { at: [s * r.range(5.4, 8.4), this.height(s * 6.4, -17.6) + 0.12, r.range(-18.8, -16.8)], rot: [-1.3 + r() * 0.4, r() * 6, r() * 0.4], scale: r.range(0.7, 1.4), color: r.pick([P.HULL, P.HULL_D, P.CREAM]), mat: RUST });
      this.mark(s < 0 ? 'name' : 'whale', s < 0 ? 6.4 : 2.0, s < 0 ? 1.6 : 2.0, [s * (s < 0 ? 9.9 : 10.2), 3.28, -19.37], [0, 0, 0]);
      // 甲板兩側的舷牆：外紅內白，上緣一條黃欄杆
      for (let z = -19.7; z > -53.6; z -= 5.66) { const m = this.geo(z - 2.8); m.add(cube(0.34, 3.5, 5.66), { at: [s * 13.62, -0.65, z - 2.83], color: (x, y) => mixc(P.HULL_D, P.HULL, ss(-1.75, 1, y)), mat: RUST }); m.add(cube(0.05, 1.02, 5.6), { at: [s * 13.42, 0.55, z - 2.83], color: P.CREAM, mat: PAINT }); m.add(box(0.46, 0.09, 5.66, 0.03), { at: [s * 13.58, 1.13, z - 2.83], color: P.HAZARD, mat: PAINT }); m.add(cube(0.42, 1.06, 0.1), { at: [s * 13.28, 0.53, z - 0.1], color: '#d9ccb0', mat: PAINT }); }
      for (const z of [-32.4, -43.2]) { P.davit(this.geo(z), s * 13.35, z, s); P.lifeboat(this.geo(z), s * 15.6, 0.6, z, 0.05 * s); }
    }
    P.anchor(this.geo(-16), 7.6, -16.6, 0.7, 0.86);
  }

  /** 一段隔艙壁：踢腳、下半截綠、腰線、上半截奶油色，頂上是切開的鋼板。 */
  wall(x0, x1, z0, z1, { h = 2.25, low = P.MINT, high = P.CREAM, line = '#2f6f62', cap = '#7a2c1d' } = {}) {
    if (x1 - x0 < 0.05 || z0 - z1 < 0.05) return; const w = x1 - x0, d = z0 - z1, x = (x0 + x1) / 2, z = (z0 + z1) / 2, g = this.geo(z);
    for (const [y0, y1, c, k] of [[0, 0.16, '#33424a', 0.02], [0.16, 1.0, low, 0], [1.0, 1.09, line, 0.012], [1.09, h - 0.1, high, 0], [h - 0.1, h, cap, 0.03]]) g.add(cube(w + k * 2, y1 - y0, d + k * 2), { at: [x, (y0 + y1) / 2, z], color: c, mat: PAINT });
  }
  // ───────────── 船艙的牆 ─────────────
  walls() {
    const M = this.map, r = this.rnd, HZ = P.stripe(P.HAZARD, '#2b2a2e', 9);
    for (const s of [-1, 1]) {
      const X = (a, b) => (s < 0 ? [-b, -a] : [a, b]);
      // 船樓的正面：白牆、舷窗、藍色腰帶
      this.wall(...X(2.6, 13.7), -53.8, -55.4, { h: 3.0, low: '#f4ecd8', high: '#fbf5e6', line: '#2672cc', cap: '#2672cc' });
      for (const x of [5.2, 7.6, 10, 12.2]) this.mark('porthole', 0.86, 0.86, [s * x, 1.95, -53.77], [0, 0, 0], '#ffffff', [0.3, 0.1, 0]); this.mark('hold', 1.9, 0.95, [s * 3.65, 2.35, -53.76], [0, 0, 0], '#ffffff');
      for (const z of [-54.0, -55.2]) this.geo(z).add(cube(0.22, 3.05, 0.3), { at: [s * 2.68, 1.52, z], color: HZ, mat: PAINT });
      // 走廊兩側：碰到開著的門就斷開
      const doors = M.rooms.filter((q) => q.side === s && q.open).map((q) => q.door).sort((a, b) => b - a); let z = -55.4; for (const d of doors) { this.wall(...X(2.6, 3.4), z, d + 1.35); z = d - 1.35; } this.wall(...X(2.6, 3.4), z, -86.6);
      this.wall(...X(2.6, 13.7), -86.6, -88.6, { low: '#c9a25c', line: '#7a2c1d' });
      for (const q of M.rooms.filter((o) => o.side === s)) {
        const n = q.z - q.hd; if (n - 1.2 > -86.5) this.wall(...X(3.4, 12.6), n, n - 1.2, q.open ? {} : { low: '#8a8f92', high: '#b9b3a4' });
        if (q.open) { for (const e of [-1, 1]) this.geo(q.door).add(cube(0.96, 2.3, 0.16), { at: [s * 3, 1.15, q.door + e * 1.35], color: HZ, mat: PAINT }); this.mark(q.look, 1.5, 0.75, [s * 7.6, 1.72, n + 0.03], [0, 0, 0], '#ffffff'); this.dress(q, s, n); } else this.shut(q, s, n);
      }
      for (let k = 0; k < 6; k++) this.wall(...X(12.6, 13.7), -55.4 - k * 5.2, -60.6 - k * 5.2); this.wall(...X(11.6, 13.7), -88.6, -98.8, { low: '#c9a25c', line: '#7a2c1d' }); this.wall(...X(11.6, 13.7), -98.8, -109.4, { low: '#c9a25c', line: '#7a2c1d' });
      this.geo(-90).add(tube([[s * 11.3, 1.7, -89], [s * 11.3, 1.7, -109]], 0.13, 8), { color: '#d63a28', mat: PAINT }); this.geo(-90).add(tube([[s * 11.35, 1.35, -89], [s * 11.35, 1.35, -109]], 0.09, 8), { color: '#2672cc', mat: PAINT });
    }
    this.wall(-13.7, 13.7, -109.4, -111.2, { h: 2.6, low: '#c9a25c', line: '#7a2c1d' }); this.mark('captain', 2.0, 1.0, [0, 1.95, -109.37], [0, 0, 0], '#ffffff'); for (const s of [-1, 1]) { this.mark('engine', 1.7, 0.85, [s * 3.7, 1.8, -86.57], [0, 0, 0], '#ffffff'); this.mark('danger', 0.8, 0.8, [s * 3.2, 1.75, -109.37], [0, 0, 0], '#d63a28'); }
    const g = this.geo(-109); for (let k = 0; k < 7; k++) { const x = -10.4 + k * 1.05; g.add(lathe([[0, 0], [0.3, 0], [0.32, 0.05], [0.28, 0.09], [0, 0.09]], 16), { at: [x, 1.6 + (k % 2) * 0.12, -109.34], rot: [Math.PI / 2, 0, 0], color: (a, y, b) => (y > 0.08 ? '#fbf5e6' : '#2b2a2e'), mat: [0.35, 0.1, 0] }); g.add(box(0.03, 0.2, 0.02, 0.004), { at: [x, 1.68 + (k % 2) * 0.12, -109.23], rot: [0, 0, r.range(-1, 1)], color: '#d63a28', mat: MATT }); }
    for (let k = 0; k < 4; k++) g.add(box(0.8, 1.7, 0.5, 0.05), { at: [6 + k * 1.1, 0.85, -109.1], color: ['#2672cc', '#2672cc', '#e08b2c', '#2672cc'][k], mat: PAINT });
  }
  /** 房間北牆上的管線和小東西，讓每一間看起來不一樣。 */
  dress(q, s, n) {
    const r = this.rnd, g = this.geo(n), z = n + 0.16, c = r.pick(['#d63a28', '#2672cc', '#f2b826']); g.add(tube([[s * 3.6, 1.98, z], [s * 12.4, 1.98, z]], 0.075, 7), { color: c, mat: PAINT }); g.add(tube([[s * 5.2, 1.98, z], [s * 5.2, 1.2, z], [s * 5.5, 0.9, z], [s * 5.5, 0.05, z]], 0.06, 7), { color: c, mat: PAINT });
    if (q.look === 'bunks') { for (const [x, col] of [[9.6, '#e8483a'], [10.4, '#2f9fd0'], [11.2, '#f2b826']]) { g.add(tube([[s * x, 1.62, z], [s * x, 1.56, z + 0.1]], 0.02, 5), { color: '#8c979d', mat: BARE }); g.add(plate([[-0.24, 0], [0.24, 0], [0.32, -0.85], [-0.32, -0.85]], 0.08, 0.03), { at: [s * x, 1.55, z + 0.08], color: col, mat: MATT }); } } else if (q.look === 'mess') { g.add(box(3.0, 0.9, 0.6, 0.04), { at: [s * 10.2, 0.45, z + 0.2], color: '#d9e0e0', mat: PAINT }); for (const x of [9.4, 10.3, 11.1]) g.add(lathe([[0, 0], [0.24, 0], [0.26, 0.24], [0.23, 0.24], [0.22, 0.03], [0, 0.03]], 14), { at: [s * x, 0.92, z + 0.2], color: r.pick(['#e8483a', '#8c979d', '#f2b826']), mat: [0.3, 0.3, 0] }); } else if (q.look === 'tank') { for (const x of [9.4, 10.6, 11.8]) { g.add(lathe([[0, 0], [0.36, 0], [0.36, 1.35], [0.3, 1.5], [0, 1.56]], 16), { at: [s * x, 0, z + 0.36], color: '#4fb0d8', mat: PAINT }); } } else g.add(box(2.6, 1.3, 0.4, 0.03), { at: [s * 10.6, 0.65, z + 0.12], color: '#55a63f', mat: PAINT });
  }
  /** 塌掉封住的房間：蓋著壓扁的天花板，走廊這側看得到釘死的門。 */
  shut(q, s, n) {
    const g = this.geo(q.z), r = this.rnd; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.add(P.ribs(3.2, 3.4, 8, 0.05), { at: [q.x + (i - 1) * 3.05, 1.75 + r() * 0.35, q.z + (j - 1) * 3.2], rot: [-Math.PI / 2 + r.range(-0.12, 0.12), r.range(-0.1, 0.1), 0], color: mixc('#8f5a3e', '#5f6a6e', r()), mat: RUST });
    for (let k = 0; k < 5; k++) g.add(box(r.range(1.4, 3), 0.14, 0.2, 0.02), { at: [q.x + r.range(-3, 3), 2.2, q.z + r.range(-3.4, 3.4)], rot: [0, r() * 3, r.range(-0.1, 0.1)], color: P.HULL_D, mat: RUST }); this.mark('shut', 2.2, 1.1, [q.x, 2.42, q.z + 0.6], [-Math.PI / 2, 0, 0], '#ffffff');
    this.geo(q.door).add(cube(0.12, 1.9, 1.5), { at: [s * 2.58, 0.95, q.door], color: '#7d8b92', mat: RUST }); for (const a of [-0.7, 0.7]) this.geo(q.door).add(box(0.06, 0.18, 2.0, 0.015), { at: [s * 2.48, 0.95, q.door], rot: [a, 0, 0], color: P.WOODY, mat: MATT });
  }

  // ───────────── 船外的沙漠 ─────────────
  outside() {
    const r = this.rnd, H = this.height, put = (x, z) => [x, H(x, z), z];
    for (let k = 0; k < 26; k++) { const s = r() < 0.5 ? -1 : 1, z = r.range(-104, 16), x = s * (z > -18 ? r.range(14, 25) : r.range(17, 26)); P.boulder(this.geo(z), r, x, z, r.range(0.4, 1.7), { y: H(x, z) - 0.15, base: r.pick(['#b8713c', '#a85f30', '#c5834a', '#98522b']) }); }
    for (const [x, z, rot, c, tilt] of [[-18.5, 1.5, 0.9, 1, 0.24], [19.5, -8.5, -0.6, 3, -0.2], [-20, -33, 0.3, 2, 0.2], [20.5, -57, 1.2, 0, -0.25], [-19.5, -76, 1.0, 4, 0.22], [21, -92, 0.5, 5, 0.15]]) P.container(this.geo(z), x, z, rot, c, { y: H(x, z) - 0.9, tilt: [0.08, tilt] });
    P.tires(this.geo(3), ...((q) => [q[0], q[2]])(put(15.6, 3.5)), r); P.tires(this.geo(-24), 17.6, -25, r, '#f2b826'); P.tires(this.geo(-65), -17.4, -66, r);
    // 擱淺太久，船邊還留著魚骨
    const g = this.geo(-4), [bx, by, bz] = put(-16.2, -5.4); for (let k = 0; k < 8; k++) { const q = 1 - Math.abs(k - 3) * 0.13, z = bz + 2.4 - k * 0.72; for (const s of [-1, 1]) g.add(tube([[bx, by + 0.5, z], [bx + s * 0.75 * q, by + 1.0 * q, z - 0.05], [bx + s * 0.95 * q, by + 0.2, z - 0.1]], [0.075, 0.06, 0.025], 6), { color: '#f5ead0', mat: MATT }); } g.add(tube([[bx, by + 0.4, bz + 3.4], [bx, by + 0.62, bz], [bx, by + 0.2, bz - 3.6]], [0.09, 0.13, 0.05], 7), { color: '#f5ead0', mat: MATT }); g.add(ball(0.52, 0.42, 0.8, 12, 8), { at: [bx, by + 0.45, bz + 4.0], color: '#f5ead0', mat: MATT });
    // 乾草
    const list = [], n = Math.round(150 * this.cfg.detail); for (let k = 0; k < n; k++) { const z = r.range(-108, 17), x = (r() < 0.5 ? -1 : 1) * (z > -19 ? r.range(9, 26) : r.range(15, 27)); if (z > -20 && this.map.areaDist(x, z) < 0.4) continue; list.push([x, H(x, z), z, r.range(0.7, 1.5), r() * 6]); }
    const s = P.scrub(seeded(5), 12), b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); b.setAttribute('aMat', new THREE.Float32BufferAttribute(s.p.map((_, i) => (i % 3 ? 0 : 0.95)), 3)); b.setIndex(s.i);
    const mat = uber({ wind: true, double: true, key: 'scrub' }), m = new THREE.InstancedMesh(b, mat, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); list.forEach(([x, y, z, k, a], i) => { M4.compose(new THREE.Vector3(x, y - 0.02, z), Q.setFromEuler(E.set(0, a, 0)), new THREE.Vector3(k, k, k)); m.setMatrixAt(i, M4); }); m.frustumCulled = false; this.group.add(m); this.trash.push(b, mat);
  }

  /** 從破洞斜射進來的光柱。 */
  shafts() {
    const S = U.uSun.value, sx = (S.x / S.y) * ROOF.y, sz = (S.z / S.y) * ROOF.y, N = isLow() ? 12 : 26, p = [], n = [], uv = [], ix = [];
    for (const h of this.map.holes) { const b = p.length / 3; for (let k = 0; k <= N; k++) { const a = (k / N) * TAU, R = (q) => h.r * (0.8 + 0.1 * Math.sin(q * 3 + h.seed) + 0.05 * Math.sin(q * 5 + h.seed * 2.3)), r = R(a), dr = (R(a + 0.01) - r) / 0.01, nx = r * Math.sin(a) - dr * Math.cos(a), nz = r * Math.cos(a) + dr * Math.sin(a), l = Math.hypot(nx, nz); for (const t of [0, 1]) { p.push(h.x + Math.sin(a) * r + sx * t, ROOF.y * t, h.z + Math.cos(a) * r + sz * t); n.push(nx / l, 0, nz / l); uv.push(h.seed, t); } } for (let k = 0; k < N; k++) { const q = b + k * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = fxMaterial({ uniforms: { uK: (this.shaftK = { value: 1 }) }, blending: THREE.CustomBlending, vertex: 'varying vec2 vQ; varying vec3 vN,vV,vW; void main(){ vQ=uv; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragment: 'varying vec2 vQ; varying vec3 vN,vV,vW; uniform float uTime,uK; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); } void main(){ float e=abs(dot(normalize(vN),normalize(vec3(vV.x,0.,vV.z)))); float a=pow(smoothstep(.12,1.,e),1.5)*pow(max(1.-vQ.y,0.),1.3)*smoothstep(-.02,.16,vQ.y); a*=.6+.6*vn(vW.xy*vec2(1.6,.7)+vec2(uTime*.12,-uTime*.08)); gl_FragColor=vec4(vec3(1.,.88,.62)*a*.34*uK,0.); }' });
    const q = new THREE.Mesh(g, m); q.renderOrder = 5; q.frustumCulled = false; this.group.add(q); this.trash.push(g, m);
  }

  // ───────────── 會動的東西 ─────────────
  buildCrates() {
    const mat = (this.cmat = []); this.crates = this.map.crates.map((c) => {
      const q = QUALITIES[c.grade].color, g = new THREE.Group(), m = uber({ rim: 0.35, dyn: true, env: 0.7 }), o = { c, g, m, open: 0, pop: 0, dim: 0 }; mat.push(m); this.trash.push(m); g.position.set(c.x, 0, c.z); g.rotation.y = c.dir;
      const mk = (geo) => { const me = new THREE.Mesh(geo.build(), m); me.castShadow = me.receiveShadow = true; this.trash.push(me.geometry); return me; };
      if (c.safe) { const a = new Geo(), d = new Geo(), w = new Geo(); P.safeBox(a, d, w, q); o.door = new THREE.Group(); o.door.position.set(-0.65, 0.81, 0.5); o.door.add(mk(d)); o.wheel = mk(w); o.wheel.position.set(0.65, 0.02, 0.22); o.door.add(o.wheel); g.add(mk(a), o.door); } else { const a = new Geo(), l = new Geo(); P.lootCase(a, l, q); o.lid = new THREE.Group(); o.lid.position.set(0, 0.63, -0.43); o.lid.add(mk(l)); g.add(mk(a), o.lid); }
      o.beam = new THREE.Mesh(BEAM, beamMaterial(c.grade)); o.beam.scale.set(0.75 + c.grade * 0.12, 2.6 + c.grade * 0.55, 1); o.beam.position.set(c.x, 0.4, c.z); o.beam.renderOrder = 7; this.group.add(g, o.beam); return o;
    });
  }
  buildBoxes() {
    this.boxes = [0, 1, 2].map((k) => { const g = new Geo(); P.junkBox(g, k, seeded(this.map.seed + k)); const list = this.map.boxes.map((b, i) => ({ b, i })).filter((q) => q.b[2] === k), geo = g.build(), m = new THREE.InstancedMesh(geo, this.jmat ??= worn({ key: 'worn-i' }), Math.max(1, list.length)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = list.length; this.group.add(m); this.trash.push(geo, this.jmat); return { m, list }; }); this.placeBoxes(null);
  }
  placeBoxes(sim) { const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(); for (const { m, list } of this.boxes) { list.forEach(({ b, i }, k) => { const s = sim?.boxes[i]?.broken ? 0 : 1; M.compose(V.set(b[0], 0, b[1]), Q.setFromEuler(E.set(0, i * 2.4, 0)), S.set(s, s, s)); m.setMatrixAt(k, M); }); m.instanceMatrix.needsUpdate = true; } }
  buildJeep() { this.jeep = makeJeep(); const J = this.map.jeep; this.jeep.group.position.set(J.x, 0, J.z); this.jeep.group.rotation.y = J.rot; this.group.add(this.jeep.group); this.trash.push(...this.jeep.trash); }

  /** 遠景：只有鏡頭放低的時候才看得到的船樓、煙囪和吊桿。 */
  buildSkyline() {
    const g = new Geo(), r = seeded(9), add = (s, at, c, m = PAINT) => g.add(s, { at, color: c, mat: m });
    for (const p of this.map.props) if (p.kind === 'can' && !p.sunk && !p.live && p.z < -21) { const n = p.n + 1 + Math.floor(r() * 3); for (let q = p.n; q < n; q++) P.container(g, p.x + r.range(-0.08, 0.08), p.z + r.range(-0.1, 0.1), p.rot + r.range(-0.02, 0.02), Math.floor(r() * 7), { y: q * 2.52 }); }
    add(cube(25, 13.2, 14), [0, 9.5, -61.4], '#f4ecd8'); add(cube(25, 0.5, 15), [0, 16, -64], '#2672cc'); add(cube(20, 4, 10), [0, 18, -64], '#fbf5e6'); add(cube(20.6, 1.5, 10.4), [0, 18.8, -64], '#25404a', [0.2, 0.3, 0]); add(cube(29, 0.7, 5), [0, 20.4, -62], '#2672cc'); for (let y = 0; y < 3; y++) for (let k = 0; k < 9; k++) add(cube(1.1, 1.1, 0.3), [-10 + k * 2.5, 6 + y * 3.2, -54.4], '#25404a', [0.2, 0.3, 0]);
    g.add(lathe([[2.6, 0], [2.4, 7], [2.5, 7.2], [2.2, 7.4]], 16), { at: [4, 19, -76], color: (x, y) => (y > 3 && y < 5 ? P.CREAM : P.HULL), mat: PAINT }); for (const [x, z] of [[-9, -44], [9, -36]]) { g.add(tube([[x, 3, z], [x, 21, z]], 0.8, 8), { color: P.HAZARD, mat: PAINT }); g.add(tube([[x, 20, z], [x * 0.2, 25, z + 12]], 0.45, 6), { color: P.HAZARD, mat: PAINT }); } g.add(tube([[0, 20, -64], [0, 31, -64]], 0.25, 6), { color: P.CREAM, mat: PAINT }); for (const y of [24, 27]) g.add(tube([[-3, y, -64], [3, y, -64]], 0.12, 5), { color: P.CREAM, mat: PAINT });
    for (const s of [-1, 1]) g.add(plate([[-19.8, -3], [-111, -3], [-111, 7], [-54, 6.4], [-19.8, 4.6]], 0.3, 0), { at: [s * 13.95, 0, 0], rot: [0, -Math.PI / 2, 0], color: (x, y) => (y > 2 && y < 3.2 ? P.CREAM : mixc(P.HULL_D, P.HULL, ss(-3, 4, y))), mat: RUST });
    this.skyMat = worn({ dyn: true, key: 'worn-d' }); this.skyline = new THREE.Mesh(g.build(), this.skyMat); this.skyline.frustumCulled = false; this.group.add(this.skyline); this.trash.push(this.skyline.geometry, this.skyMat); this.skyline.visible = false;
  }

  /** low：鏡頭多低（1 = 貼地看遠景，0 = 平常玩的俯角）。 */
  update(dt, time, sim, low = 0) {
    this.time = time; const p = sim.p, run = sim.run; this.skyline.visible = low > 0.02; this.skyMat.userData.u.uDissolve.value = 1 - low;
    for (const o of this.crates) {
      const c = o.c, dig = p.using?.kind === 'dig' && p.using.c === c, done = c.open >= c.layers, k = dig && c.t > 0 ? c.t / digTime(c) : 0;
      if (c.open !== o.was) { if (o.was !== undefined) o.pop = 1; o.was = c.open; } o.pop = Math.max(0, o.pop - dt * 3.4); const want = c.open > 0 ? 1 : k > 0 ? 0.1 + k * 0.16 : 0; o.open = damp(o.open, want, c.open > 0 ? 13 : 9, dt);
      const j = dig ? 1 : 0; o.g.position.set(c.x + Math.sin(time * 47) * 0.012 * j, Math.abs(Math.sin(time * 19)) * 0.022 * j, c.z + Math.cos(time * 39) * 0.012 * j); o.g.rotation.z = Math.sin(time * 23) * 0.012 * j; const s = 1 + Math.sin(o.pop * Math.PI) * 0.13; o.g.scale.set(1 + (s - 1) * 0.5, s, 1 + (s - 1) * 0.5);
      if (o.lid) o.lid.rotation.x = -o.open * 1.95 + (dig && c.open > 0 ? Math.sin(time * 21) * 0.03 : 0); else { o.door.rotation.y = -o.open * 2.0; o.wheel.rotation.z -= dt * (dig ? 5.5 : 0); }
      o.dim = damp(o.dim, done ? 1 : 0, 3, dt); o.m.userData.u.uTint.value.setScalar(1 - o.dim * 0.45); o.beam.visible = o.dim < 0.95; o.beam.scale.y = (2.6 + c.grade * 0.55) * (1 - o.dim); o.beam.scale.x = (0.75 + c.grade * 0.12) * (1 + 0.05 * Math.sin(time * 3 + c.id));
    }
    const n = sim.boxes.reduce((a, b) => a + (b.broken ? 1 : 0), 0); if (n !== this.bn) { this.bn = n; this.placeBoxes(sim); }
    if (this.live) { const L = this.live; L.m.visible = !L.p.gone; if (!L.p.gone) { const d = Math.hypot(p.x - L.x, p.z - L.z), t = ss(9.5, 5, d) * (Math.sin(time * 1.3) > 0.2 ? 1 : 0.15); L.m.position.set(L.x, Math.max(0, Math.sin(time * 31)) * 0.045 * t, L.z); L.m.rotation.set(Math.sin(time * 43) * 0.006 * t, L.rot + Math.sin(time * 27) * 0.009 * t, 0); } }
    if (run) this.curtain.set(run.front, U.uStorm.value.y); this.jeep.update(dt, time);
  }
  dispose() { for (const t of this.trash) t.dispose?.(); this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); for (const m of this.curtain.layers) { m.geometry.dispose(); m.material.dispose(); } if (U.uRoof.value === this.roof) U.uRoofOn.value = 0; }
}

/** 吉普車：營地和船邊用同一台。speed 給輪子轉速，turn 給前輪角度。 */
export function makeJeep() {
  const g = new THREE.Group(), body = new THREE.Group(), mat = worn({ rim: 0.2, dyn: true, key: 'worn-d', env: 0.8 }), trash = [mat], mk = (b, m = mat) => { const x = new THREE.Mesh(b.build(), m); x.castShadow = x.receiveShadow = true; trash.push(x.geometry); return x; };
  const a = new Geo(); P.jeepBody(a); body.add(mk(a)); const w = new Geo(); P.jeepWheel(w); const wg = w.build(); trash.push(wg);
  const wheels = P.JEEP_WHEELS.map(([x, y, z]) => { const s = new THREE.Group(), m = new THREE.Mesh(wg, mat); m.castShadow = true; s.position.set(x, y, z); s.add(m); g.add(s); return { s, m, front: z > 0 }; }); g.add(body);
  const o = { group: g, body, wheels, trash, speed: 0, turn: 0, on: 0, load: null,
    setLoad(n) { if (o.load) { o.load.removeFromParent(); o.load = null; } if (n > 0) { const c = new Geo(); P.cargo(c, Math.min(12, n), seeded(n + 3)); o.load = mk(c); body.add(o.load); } },
    update(dt, time) { const v = o.speed; for (const q of wheels) { q.m.rotation.x += (v / 0.45) * dt; if (q.front) q.s.rotation.y = o.turn; } const e = o.on; body.position.y = Math.sin(time * 38) * 0.008 * e + Math.abs(Math.sin(time * 9.3)) * 0.05 * Math.min(1, v / 8); body.rotation.set(Math.sin(time * 7.1) * 0.02 * Math.min(1, v / 8) - (o.accel ?? 0) * 0.05, 0, Math.sin(time * 5.7) * 0.025 * Math.min(1, v / 8) + Math.sin(time * 41) * 0.003 * e); } };
  return o;
}
