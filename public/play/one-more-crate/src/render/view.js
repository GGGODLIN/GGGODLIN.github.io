// 把模擬層的狀態與事件畫出來：鏡頭、日光、沙暴、角色、特效。
import * as THREE from './three.js';
import { U, fxMaterial, uber } from './materials.js';
import { Geo, box, lathe } from './geo.js';
import { Hero } from './hero.js';
import { Beast, warmBeasts } from './beasts.js';
import { BEAM, World, beamMaterial } from './world.js';
import { Camp } from './camp.js';
import { Sky, ss } from './terrain.js';
import { CAN_COLORS } from './props.js';
import { Fx, KIND } from './fx.js';
import { itemGeometry } from './items.js';
import { ELEMENT } from './gear.js';
import { clamp01, damp, lerp, smooth01 } from './rig.js';
import { digNoise } from '../game/run.js';
import { QUALITIES, STORM } from '../rules/index.js';

const V = THREE.Vector3, DEG = Math.PI / 180;
const lerpA = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const SUN = new V(-0.52, 0.8, 0.44).normalize(), SKYC = new THREE.Color('#c9cdff'), GROUND = new THREE.Color('#e8ad74'), SUNC = new THREE.Color('#fff1d6'), DUSTY = new THREE.Color('#ffb25a'), HAZE = new THREE.Color('#ecd2a2'), STORMC = new THREE.Color('#c98d4c');
const DUST = '#e9c48c', TRASH = ['#ffd83d', '#35b4ff', '#ff6a3a', '#fbf3e0', '#3ad06a', '#d9a35e'];
/** 打中不同的東西噴出不同的碎屑。 */
const BITS = { crab: ['#c9d2d6', '#ee6a2c'], vulture: ['#4a2f26', '#fbf0dc'], hyena: ['#b98a62', '#3c2a26'], devil: ['#f0b060', '#8a4620'], loader: ['#f6bd22', '#3a4249'], hermit: ['#e65a28', '#fff0d8'], fennec: ['#ffd83d', '#f08a34'] };
const CHEST = { vulture: 1.15, devil: 0.95, loader: 1.25, hermit: 1.0 };

export class View {
  constructor(engine) {
    this.engine = engine; engine.U = U; this.cfg = engine.cfg; U.uSun.value.copy(SUN);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(34, 1, 0.4, 900);
    this.sun = new THREE.DirectionalLight('#fff1d6', 4.6); this.scene.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight('#c9cdff', '#e8ad74', 1.75); this.scene.add(this.hemi);
    if (this.cfg.sun) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(this.cfg.sun, this.cfg.sun); Object.assign(this.sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 }); this.sun.shadow.normalBias = 0.045; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 2.4; }
    this.sky = new Sky(); this.scene.add(this.sky.mesh); this.fx = new Fx(this.scene, this.cfg); this.camp = new Camp(this.cfg); this.camp.group.visible = false; this.scene.add(this.camp.group);
    this.beasts = new Map(); this.drops = new Map(); this.tones = new Map(); this.time = 0; this.trauma = 0; this.kick = new V(); this.focus = new V(); this.look = new V(); this.ahead = new THREE.Vector2();
    this.rig = { yaw: 0, pitch: 50, dist: 18.5, fov: 34, ox: 0, oy: 0.9 }; this.mode = 'camp'; this.modeT = 0; this.hurt = 0; this.dusk = 0; this.inside = 0; this.indoor = 0; this.snap = true; this.shakeScale = 1; this.dropMat = uber({ rim: 0.5 }); this.side = 0;
    this.buildEnv(); this.buildSmall();
  }

  /** 金屬要有東西可以反射：上面藍天、下面沙地，太陽那邊一塊白。 */
  buildEnv() {
    if (this.engine.tier === 'low') return;
    const s = new THREE.Scene(), add = (c, k, at, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); s.add(m); };
    const g = new THREE.SphereGeometry(20, 24, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color('#2f86dc'), b = new THREE.Color('#d9ecff'), d = new THREE.Color('#e2a862'), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 20; t.copy(h > 0 ? b : d).lerp(a, h > 0 ? Math.min(1, h * 1.6) : 0); if (h < 0) t.multiplyScalar(0.9); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); add('#fff4dc', 9, SUN.clone().multiplyScalar(14).toArray(), 5, 5); const pm = new THREE.PMREMGenerator(this.engine.renderer); this.scene.environment = pm.fromScene(s, 0.03).texture; this.scene.environmentIntensity = 0.62; pm.dispose();
  }
  /** 掉在地上的零件和水瓶，還有低畫質時腳下的影子。 */
  buildSmall() {
    const nut = new Geo(); nut.add(lathe([[0.07, -0.05], [0.17, -0.05], [0.17, 0.05], [0.07, 0.05], [0.07, -0.05]], 8, { crease: 0.3 }), { rot: [Math.PI / 2, 0, 0], color: '#ffd83d', mat: [0.35, 0.45, 0.1] }); const bot = new Geo(); bot.add(lathe([[0, -0.2], [0.11, -0.2], [0.12, -0.16], [0.12, 0.06], [0.05, 0.15], [0.05, 0.19], [0, 0.19]], 14), { color: '#35b4ff', mat: [0.12, 0.1, 0.12] }); bot.add(lathe([[0.122, -0.1], [0.126, -0.08], [0.126, 0.0], [0.122, 0.02]], 14), { color: '#fbf3e0', mat: [0.6, 0, 0] }); bot.add(lathe([[0, 0.18], [0.06, 0.18], [0.06, 0.25], [0, 0.25]], 10), { color: '#fbf3e0', mat: [0.6, 0, 0] }); bot.add(box(0.01, 0.01, 0.01, 0.001), { color: '#fff' });
    this.small = [[nut, 60], [bot, 12]].map(([g, n]) => { const m = new THREE.InstancedMesh(g.build(), uber({ rim: 0.4 }), n); m.frustumCulled = false; m.castShadow = true; m.count = 0; this.scene.add(m); return m; });
    if (!this.cfg.sun) { const m = fxMaterial({ vertex: 'varying vec2 vQ; void main(){ vQ=position.xz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragment: 'varying vec2 vQ; void main(){ float a=smoothstep(1.,.35,length(vQ))*.42; gl_FragColor=vec4(.12,.07,.04,a); }', polygonOffset: true }); this.blob = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), m, 60); this.blob.frustumCulled = false; this.blob.renderOrder = 2; this.scene.add(this.blob); }
  }

  // ───────────── 換場景 ─────────────
  clear() {
    if (this.hero && this.hero.group.parent !== this.scene) this.scene.add(this.hero.group); if (this.world) { this.scene.remove(this.world.group); (this.trash ??= []).push(this.world); this.world = null; } // 舊場景等新場景畫過一次才丟，兩邊共用的著色器就不必重編
    for (const b of this.beasts.values()) { b.group.removeFromParent(); b.dispose(); } this.beasts.clear(); for (const d of this.drops.values()) d.g.removeFromParent(); this.drops.clear(); this.tones.clear(); this.fx.clear();
    this.trauma = 0; this.hurt = 0; this.dusk = 0; this.inside = 0; this.indoor = 0; this.ahead.set(0, 0); this.snap = true; this.outV = 0; this.outS = 0; this.dead = 0; const g = this.engine.grade; g.uSat.value = 1.1; g.uSand.value = 0; g.uGust.value = 0; this.gust = 0; g.uHurt.value = 0;
  }
  hero0(sim) { if (!this.hero) { this.hero = new Hero(sim.char.equip); this.scene.add(this.hero.group); } else this.hero.dress(sim.char.equip); }
  loadCamp(sim) { this.clear(); this.sim = sim; this.mode = 'camp'; this.modeT = 0; this.hero0(sim); this.camp.group.visible = true; this.camp.enter(); this.camp.setStock(sim.stash.length); this.camp.jeep.setLoad(0); this.focus.set(0, 0, 0); }
  loadRun(sim, { arrive = true } = {}) {
    this.clear(); this.sim = sim; this.mode = arrive ? 'arrive' : 'play'; this.modeT = 0; this.hero0(sim); this.camp.group.visible = false; this.world = new World(sim.map, this.cfg); this.scene.add(this.world.group); this.focus.set(sim.p.x, 0, sim.p.z); this.look.copy(this.focus);
    const seen = new Set(sim.enemies.map((e) => `${e.kind}${e.elite ? '*' : ''}`)); for (const [k] of STORM.kinds) seen.add(k); seen.add('crab*'); seen.add('hyena*'); seen.add('fennec*');
    warmBeasts([...seen].flatMap((k) => { const el = k.endsWith('*'), n = el ? k.slice(0, -1) : k; return n === 'crab' ? [0, 1, 2].map((t) => [n, el, t]) : [[n, el, 0]]; })); if (sim.ambush) warmBeasts([['hermit', true, sim.ambush.prop.color]]);
  }
  /** 換場景後先編好著色器，之後第一格才不會頓。 */
  async warm() {
    if (this.world && !this.spare) { this.spare = ['crab', 'fennec', 'hermit'].map((k) => { const b = new Beast(k, true, this.sim.ambush?.prop.color ?? 0); this.scene.add(b.group); return b; }); }
    if (this.spare) for (const b of this.spare) { b.group.position.set(this.focus.x, -20, this.focus.z); b.group.visible = true; }
    await this.engine.prepare(this.scene, this.cam); this.render(); if (this.spare) for (const b of this.spare) b.group.visible = false;
  }
  shake(k, dir = null) { this.trauma = Math.min(1, this.trauma + k); if (dir !== null) this.kick.set(Math.sin(dir), 0, Math.cos(dir)).multiplyScalar(k * 0.9); }

  // ───────────── 事件 → 特效 ─────────────
  handle(e) {
    const fx = this.fx, sim = this.sim, p = sim.p, h = this.hero;
    switch (e.t) {
      case 'swing': {
        const two = e.style === 'twoHand', c = h.trail, thrust = h.tpl === 'Rapier' || h.tpl === 'Estoc', d = e.dur * 0.27;
        if (thrust && e.combo !== 2) fx.arcs.fire({ x: p.x, y: 1.05, z: p.z, dir: e.dir, half: 0.55, r0: 0.5, r1: e.reach + 0.9, color: c, dur: 0.12, kind: 1, delay: d, follow: p });
        else if (e.combo === 2) fx.arcs.fire({ x: p.x, y: 0.95, z: p.z, dir: e.dir, half: 1.5, r0: 0.7, r1: e.reach + 0.35, sign: -1, color: c, dur: 0.13, kind: 2, delay: d, follow: p });
        if (!thrust || e.combo === 2) fx.arcs.fire({ x: p.x, y: 1.0, z: p.z, dir: e.dir, tilt: (e.combo === 0 ? 0.16 : -0.14), half: e.combo === 2 ? e.half * 0.7 : Math.max(1.25, e.half + 0.35), r0: two ? 0.95 : 0.75, r1: e.reach + 0.45, sign: e.combo === 1 ? -1 : 1, color: c, dur: two ? 0.15 : 0.12, delay: d, follow: p });
        break;
      }
      case 'skill': {
        const c = h.trail, F = '#ff8a1a';
        if (e.key === 'bash') fx.arcs.fire({ x: p.x, y: 1, z: p.z, dir: e.dir, half: 1.0, r0: 0.9, r1: 2.7, color: F, dur: 0.12, delay: e.hit * 0.7, follow: p });
        if (e.key === 'vital') fx.arcs.fire({ x: p.x, y: 1.05, z: p.z, dir: e.dir, half: 0.9, r0: 0.2, r1: 4.4, color: '#ff4a2a', dur: 0.14, kind: 1, delay: e.hit * 0.75, follow: p });
        if (e.key === 'mercy' || e.key === 'cleave') { fx.arcs.fire({ x: p.x, y: 0.9, z: p.z, dir: e.dir, half: 1.7, r0: 0.6, r1: e.reach + 0.4, sign: -1, color: F, dur: 0.13, kind: 2, delay: e.hit * 0.72, follow: p }); fx.arcs.fire({ x: p.x, y: 0.9, z: p.z, dir: e.dir, tilt: 0.05, half: 1.7, r0: 1.2, r1: e.reach + 0.8, sign: -1, color: c, dur: 0.16, kind: 2, delay: e.hit * 0.76, follow: p }); }
        if (e.key === 'rend') for (let i = 0; i < 3; i++) fx.arcs.fire({ x: p.x, y: 0.75 + i * 0.22, z: p.z, dir: e.dir + 2.6, half: 3.1, r0: 1.0 + i * 0.2, r1: e.reach + 0.3 - i * 0.25, color: i ? c : F, dur: 0.24, delay: 0.09 + i * 0.035, follow: p, tilt: 0.05 * (i - 1) });
        break;
      }
      case 'skillHit': {
        const s = Math.sin(e.dir), c = Math.cos(e.dir);
        if (e.key === 'bash') { fx.ring(e.x + s * 1.4, e.z + c * 1.4, 2.6, '#ff9a2a', 0.3); fx.sparks(e.x + s * 1.5, 1, e.z + c * 1.5, 22, { dir: e.dir, spread: 2, speed: 9 }); this.shake(0.3, e.dir); }
        if (e.key === 'mercy' || e.key === 'cleave') { const x = e.x + s * 2.1, z = e.z + c * 2.1; fx.crack(x, z, 2.3, '#ff7a1a', 2.4); fx.ring(x, z, 3.2, '#ff9a2a', 0.35); fx.sparks(x, 0.3, z, 40, { speed: 9, up: 1.1 }); fx.dust(x, 0.2, z, 12, { size: 0.8, speed: 2.8 }); this.shake(0.55, e.dir); }
        if (e.key === 'rend') { fx.ring(e.x, e.z, 3.9, '#ff9a2a', 0.32); fx.sparks(e.x, 0.9, e.z, 34, { speed: 10 }); fx.dust(e.x, 0.15, e.z, 12, { size: 0.6, speed: 5 }); this.shake(0.35); }
        if (e.key === 'shatter') { fx.crack(e.x, e.z, 4.6, '#ff7a1a', 2.8); fx.ring(e.x, e.z, 5.2, '#ffb52a', 0.45); fx.ring(e.x, e.z, 3.2, '#ff6a1a', 0.3); fx.dust(e.x, 0.2, e.z, 26, { size: 1.0, speed: 5 }); fx.sparks(e.x, 0.3, e.z, 46, { speed: 10, up: 1.2 }); this.shake(0.7); }
        break;
      }
      case 'hit': {
        const E = e.e, y = (CHEST[E.kind] ?? 0.7) * E.scale, x = E.x - Math.sin(e.dir ?? 0) * E.r * 0.6, z = E.z - Math.cos(e.dir ?? 0) * E.r * 0.6; if (!e.r.total) break;
        const big = e.o.skill ? 1.5 : e.r.tier ? 1.35 : 1, el = e.r.parts[1]?.type ?? (e.r.type === 'void' ? 'void' : null), c = el ? ELEMENT[el] : '#ffd98a', B = BITS[E.kind];
        fx.flash(x, y, z, 0.6 * big, c, 0.1); fx.sparks(x, y, z, e.o.skill ? 14 : 7, { dir: e.dir, spread: 1.7, speed: 7 * big, c: el ? c : '#fff2cf', c2: el ? c : '#ff7a1a' }); if (el) this.element(el, E.x, y, E.z, big); fx.shards(x, y, z, e.r.tier ? 6 : 3, B[Math.random() < 0.5 ? 0 : 1], { size: 0.1, speed: 4 });
        if (e.r.tier) this.shake(0.16 + e.r.tier * 0.05, e.dir); else if (e.o.main) this.shake(0.07, e.dir);
        break;
      }
      case 'counter': fx.arcs.fire({ x: p.x, y: 1.05, z: p.z, dir: e.dir, half: 1.2, r0: 0.7, r1: 2.6, sign: -1, color: '#35b4ff', dur: 0.1, follow: p }); fx.flash(p.x + Math.sin(e.dir) * 0.7, 1.1, p.z + Math.cos(e.dir) * 0.7, 0.8, '#8fdcff', 0.12); break;
      case 'kill': this.death(e.e); break;
      case 'bleed': fx.sparks(e.e.x, 0.9 * e.e.scale, e.e.z, 3, { c: '#ff3a2a', c2: '#a0140c', speed: 2.4, size: 0.055, up: 0.8 }); break;
      case 'status': if (e.kind === 'stun') fx.ring(e.e.x, e.e.z, e.e.r + 0.9, '#ffd21a', 0.4); if (e.kind === 'armor') fx.shards(e.e.x, 1, e.e.z, 7, '#c9d2d6'); break;
      case 'roll': fx.dust(p.x, 0.15, p.z, 9, { size: 0.5, speed: 1.9 }); break;
      case 'dodge': fx.ring(p.x, p.z, 1.5, '#35c4ff', 0.3); break;
      case 'hurt': {
        const y = 1.05, a = e.dir + Math.PI, x = p.x + Math.sin(a) * 0.35, z = p.z + Math.cos(a) * 0.35, o = e.r.outcome;
        if (o === 'block' || o === 'partblock') { fx.flash(x, y, z, 0.7, '#ffd24a', 0.12); fx.sparks(x, y, z, 14, { dir: a, spread: 2.2, speed: 7 }); } else if (o === 'parry' || o === 'partparry') { fx.flash(x, y, z, 0.6, '#ffffff', 0.1); fx.sparks(x, y, z, 10, { dir: a, spread: 2.2, c: '#ffffff', c2: '#9fd2ff' }); }
        if (e.r.total > 0) { const k = e.r.total / sim.s.maxHp; this.hurt = Math.min(1, this.hurt + 0.25 + k * 3); this.shake(0.14 + k * 1.8, e.dir); h.kick = Math.min(1, 0.4 + k * 4); fx.sparks(p.x, 1, p.z, 7, { c: '#ff4a3a', c2: '#a0140c', dir: e.dir, spread: 2, speed: 5 }); }
        break;
      }
      case 'slam': fx.ring(e.x, e.z, e.r * 1.25, '#ff6a3a', 0.35); fx.crack(e.x, e.z, e.r * 0.95, '#ff4a1a', 1.8); fx.dust(e.x, 0.15, e.z, 18, { size: 0.9, speed: 4 }); this.shake(e.e.elite || e.e.kind === 'hermit' ? 0.5 : 0.28); break;
      case 'boom': fx.ring(e.x, e.z, e.r * 1.1, '#ff6a1a', 0.3); fx.sparks(e.x, 0.4, e.z, 16, { c: '#ffb04a', speed: 6, up: 1.4 }); fx.dust(e.x, 0.3, e.z, 8, { size: 0.8 }); this.shake(0.12); break;
      case 'dash': fx.dust(e.e.x, 0.2, e.e.z, 7, { size: 0.6, speed: 2 }); break;
      case 'shoot': fx.flash(e.e.x + Math.sin(e.e.dir) * 0.5, 1.1, e.e.z + Math.cos(e.e.dir) * 0.5, 0.6, '#ff7a1a', 0.12); break;
      case 'burst': fx.flash(e.x, 1, e.z, 0.6, '#ff8a2a', 0.12); fx.dust(e.x, 0.9, e.z, 7, { c: '#d98a4a', size: 0.4, speed: 2.4 }); break;
      case 'spawn': fx.dust(e.e.x, 0.1, e.e.z, 14 * (e.e.elite ? 1.8 : 1), { size: 0.8, speed: 2.4, up: 1.4 }); fx.ring(e.e.x, e.e.z, e.e.r + 0.7, '#b5763a', 0.6); break;
      case 'ambush': this.tones.set(e.e.id, e.prop.color); fx.dust(e.e.x, 0.4, e.e.z, 60, { size: 1.6, speed: 6, up: 2, life: 1.4 }); fx.ring(e.e.x, e.e.z, 7, '#ffffff', 0.6); fx.shards(e.e.x, 1.4, e.e.z, 26, CAN_COLORS[e.prop.color], { size: 0.2, speed: 8 }); this.shake(0.85); break;
      case 'thief': fx.ring(e.e.x, e.e.z, 1.8, '#ffd21a', 0.9); fx.glints(e.e.x, 0.6, e.e.z, 26, { r: 0.7, up: 3 }); break;
      case 'thiefEscape': case 'thiefGone': fx.dust(e.e?.x ?? p.x, 0.1, e.e?.z ?? p.z, 18, { size: 0.9, up: 1.4 }); break;
      case 'smash': fx.shards(e.j.x, 0.35, e.j.z, 14, ['#d9a35e', '#e8483a', '#e8482c'][e.j.k] ?? DUST, { size: 0.13 }); fx.dust(e.j.x, 0.2, e.j.z, 6, { size: 0.45 }); break;
      case 'layer': { const c = e.c, col = e.item ? QUALITIES[e.item.q].color : '#ffd83d'; fx.dust(c.x, 0.7, c.z, 8, { size: 0.6, up: 1.4 }); for (let k = 0; k < 7; k++) fx.shards(c.x, 0.7, c.z, 1, TRASH[k % TRASH.length], { speed: 4.6, size: 0.12 }); if (e.item) { fx.flash(c.x, 1.0, c.z, 0.8 + e.item.q * 0.16, col, 0.16 + e.item.q * 0.02); if (e.item.q >= 3) { fx.glints(c.x, 0.8, c.z, 6 + e.item.q * 5, { c: col, r: 0.5, up: 2 + e.item.q * 0.2 }); fx.ring(c.x, c.z, 1.6 + e.item.q * 0.3, col, 0.5); } } this.shake(0.08 + (e.item?.q ?? 0) * 0.02); break; }
      case 'crate': if (e.c.safe) { fx.flash(e.c.x, 1, e.c.z, 3, '#ffd83d', 0.4); fx.glints(e.c.x, 0.6, e.c.z, 80, { r: 1.2, up: 4, life: 2 }); for (let i = 0; i < 3; i++) fx.ring(e.c.x, e.c.z, 3 + i * 2, '#ffd83d', 0.6 + i * 0.2); this.shake(0.5); } break;
      case 'noise': fx.wave(e.x, e.z, e.r, e.woke ? '#ff5a1a' : '#ffffff', 0.6); if (e.woke) fx.wave(e.x, e.z, e.r * 0.8, '#ff8a1a', 0.8); break;
      case 'board': if (this.world) { this.world.jeep.on = 1; fx.dust(sim.map.jeep.x - 1.6, 0.3, sim.map.jeep.z - 0.6, 6, { c: '#8c7a68', size: 0.4 }); } break;
      case 'extract': this.mode = 'out'; this.modeT = 0; if (this.world) { this.world.jeep.on = 1; this.world.jeep.setLoad(e.result.items.length); fx.dust(p.x, 0.4, p.z, 10, { size: 0.7 }); } break;
      case 'stormHit': this.shake(0.5); break;
      case 'inStorm': if (e.on) this.shake(0.25); break;
      case 'stormHurt': this.hurt = Math.min(1, this.hurt + 0.14); fx.sparks(p.x, 1, p.z, 4, { c: '#ffd9a0', c2: '#c98d4c', speed: 4 }); break;
      case 'potion': fx.ring(p.x, p.z, 1.8, '#3ad06a', 0.5); for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283; fx.p.add({ x: p.x + Math.sin(a) * 0.6, y: 0.1 + Math.random() * 0.5, z: p.z + Math.cos(a) * 0.6, vy: 1.6 + Math.random() * 1.8, s0: 0.11, s1: 0, c: '#35d86a', life: 0.9, drag: 0.6, k: KIND.STAR, add: 0.1 }); } break;
      case 'water': fx.ring(p.x, p.z, 1.6, '#35b4ff', 0.45); fx.shards(p.x, 1.2, p.z, 14, '#8fdcff', { size: 0.08, speed: 3 }); break;
      case 'parts': fx.glints(p.x, 1, p.z, 3, { c: '#ffd83d', r: 0.3, up: 1.2, life: 0.6 }); break;
      case 'pickup': fx.ring(p.x, p.z, 1.2 + e.item.q * 0.1, QUALITIES[e.item.q].color, 0.35); break;
      case 'equip': h.dress(sim.char.equip); { const c = QUALITIES[e.item.q].color; fx.ring(p.x, p.z, 1.8, c, 0.5); if (!e.off) fx.glints(p.x, 0.3, p.z, 16, { c, r: 0.6, up: 2.2 }); } break;
      case 'forge': h.dress(sim.char.equip); fx.sparks(p.x, 1.1, p.z, 30, { speed: 6 }); fx.ring(p.x, p.z, 1.6, '#ff9a2a', 0.4); break;
      case 'salvage': fx.sparks(p.x + 0.8, 0.8, p.z, 18, { speed: 5 }); fx.shards(p.x + 0.8, 0.8, p.z, 10, '#c9d2d6'); break;
      case 'level': fx.ring(p.x, p.z, 3.4, '#ffd21a', 0.7); fx.ring(p.x, p.z, 2.0, '#ffffff', 0.5); fx.glints(p.x, 0.2, p.z, 46, { r: 0.9, up: 3.4 }); break;
      case 'overwhelm': fx.ring(p.x, p.z, 1.6, '#ff9a2a', 0.3); break;
      case 'death': fx.dust(p.x, 0.6, p.z, 16, { size: 0.9 }); this.mode = 'dead'; this.modeT = 0; break;
      default:
    }
  }

  element(el, x, y, z, k) {
    const fx = this.fx, c = ELEMENT[el];
    if (el === 'fire') fx.glints(x, y - 0.3, z, 7 * k, { c, r: 0.4, up: 2.2 }); else if (el === 'cold') { fx.shards(x, y, z, 6 * k, '#8fdcff', { size: 0.09 }); fx.dust(x, y - 0.2, z, 2, { c: '#d9f4ff', size: 0.4, a: 0.5 }); } else if (el === 'elec') { for (let i = 0; i < 3 * k; i++) { const a = Math.random() * 6.283; fx.p.add({ x, y, z, vx: Math.sin(a) * 9, vy: (Math.random() - 0.3) * 8, vz: Math.cos(a) * 9, s0: 0.065, s1: 0.02, c, life: 0.14, st: 11, k: KIND.SPARK, add: 0.1, gain: 1.4 }); } } else if (el === 'wind') fx.sparks(x, y, z, 9 * k, { c, c2: '#ffffff', st: 7, speed: 9, g: 0, life: 0.25 }); else if (el === 'holy') fx.flash(x, y + 0.2, z, 1.1, c, 0.18, 0.8); else if (el === 'dark') fx.dust(x, y, z, 4 * k, { c: '#33204f', size: 0.4, a: 0.7, up: 1.2 }); else if (el === 'void') { fx.ring(x, z, 1.1, c, 0.25); fx.sparks(x, y, z, 6, { c, c2: c, g: -4 }); }
  }

  death(E) {
    const fx = this.fx, y = (CHEST[E.kind] ?? 0.6) * E.scale, big = E.elite ? 2.2 : 1, B = BITS[E.kind];
    fx.dust(E.x, y * 0.6, E.z, 9 * big, { size: 0.7 * big, up: 1.2, speed: 2 }); fx.shards(E.x, y, E.z, 10 * big, B[0], { size: 0.15, speed: 5 }); fx.shards(E.x, y, E.z, 8 * big, B[1], { size: 0.13, speed: 5 });
    fx.homing(E.x, y + 0.3, E.z, E.elite ? 16 : 4, '#ffd21a', () => ({ x: this.hx ?? this.sim.p.x, y: 1.2, z: this.hz ?? this.sim.p.z }), 0.75); // 經驗飛回身上
    if (E.elite) { fx.ring(E.x, E.z, 4.5, '#ffffff', 0.6); fx.flash(E.x, 1.2, E.z, 2.4, B[0], 0.25); this.shake(0.5); }
  }

  // ───────────── 每影格 ─────────────
  /** @param {{dt:number, alpha:number, frozen:boolean, input?:any, panel?:number}} o panel：畫面右邊被面板佔掉多少（0…1） */
  frame(o) {
    const { dt, alpha: a } = o, sim = this.sim, p = sim.p, fx = this.fx; this.time += dt; this.modeT += dt; const time = this.time; U.uTime.value = time; this.side = damp(this.side, o.panel ?? 0, 7, dt);
    const camp = this.mode === 'camp', hx = p.px + (p.x - p.px) * a, hz = p.pz + (p.z - p.pz) * a; let dir = lerpA(p.pdir, p.dir, a); if (camp) dir = 0.42 + Math.sin(time * 0.4) * 0.05; if (p.using) dir = this.faceA = lerpA(this.faceA ?? dir, Math.atan2(p.using.x - hx, p.using.z - hz), 1 - Math.exp(-14 * dt)); else this.faceA = dir; this.hx = hx; this.hz = hz;
    const adt = o.frozen ? 0 : dt, hero = this.hero, bag = sim.run ? clamp01(sim.run.bag.length / 14) : 0, dig = p.using?.kind === 'dig', gone = this.mode === 'out';
    if (gone && this.world) { if (hero.group.parent !== this.world.jeep.body) { this.world.jeep.body.add(hero.group); hero.group.position.set(-0.34, 0.7, -0.16); hero.group.rotation.y = 0; } } else { if (hero.group.parent !== this.scene) this.scene.add(hero.group); hero.group.position.set(hx, 0, hz); hero.group.rotation.y = dir; }
    hero.update({ dt: Math.max(1e-4, camp ? dt : adt), time, vx: camp ? 0 : p.vx, vz: camp ? 0 : p.vz, dir, state: camp ? 'move' : p.state, t: p.t, dur: p.dur || 1, combo: p.combo, style: sim.s.style, skill: p.skill?.key, dead: p.dead && !camp, power: p.oc / 250, load: bag, dig, board: p.using?.kind === 'board', sit: gone, show: camp, wind: 0.4 + this.inside * 1.6 });
    for (const e of sim.enemies) {
      let b = this.beasts.get(e.id); if (!b) { b = new Beast(e.kind, e.elite, this.tones.get(e.id) ?? e.id % 3); this.beasts.set(e.id, b); this.scene.add(b.group); }
      b.seen = true; b.update(e, { dt: Math.max(1e-4, adt), time, x: e.px + (e.x - e.px) * a, z: e.pz + (e.z - e.pz) * a, dir: lerpA(e.pdir, e.dir, a) }); if (!o.frozen) this.ambient(e, dt);
    }
    for (const [id, b] of this.beasts) { if (!b.seen) { b.group.removeFromParent(); b.dispose(); this.beasts.delete(id); } b.seen = false; }
    const teles = sim.teles, at = sim.run?.at; let list = teles;
    if (at?.kind === 'crate' && this.mode === 'play' && !p.dead) { const r = digNoise(at.c), woke = sim.enemies.some((e) => !e.dead && !e.alert && e.kind !== 'fennec' && Math.hypot(e.x - at.c.x, e.z - at.c.z) < r); list = [...teles, { id: 'noise', shape: 'noise', x: at.c.x, z: at.c.z, r, on: dig ? 1 : 0, fade: dig ? 1 : 0.55, color: woke ? '#ff5a1a' : '#ffffff' }]; if (dig && !o.frozen) this.digging(at.c, dt); }
    fx.update(adt || dt * 0.15, list); this.sprites(sim, a, time, dt); this.dropsFrame(sim, time, dt); if (!o.frozen) this.air(sim, dt); fx.p.flush();
    const low = this.mode === 'arrive' ? 1 - smooth01((this.modeT - 0.35) / 1.25) : gone ? 1 : 0; if (this.world) this.world.update(dt, time, sim, low); else this.camp.update(dt, time); if (gone) this.drive(dt);
    this.light(sim, dt, low, camp); this.camera(o, hx, hz, dir, dt, time, low); if (this.blob) this.blobs(sim, hx, hz, a);
    if (this.mode === 'arrive' && this.modeT > 1.7) this.mode = 'play';
  }

  /** 開車離開：吉普車沿著車頭的方向衝進沙丘。 */
  drive(dt) {
    const J = this.sim.map.jeep, w = this.world, j = w.jeep, t = this.modeT; this.outV = damp(this.outV, t < 0.5 ? 0 : 15, 0.9, dt); this.outS += this.outV * dt; const s = Math.sin(J.rot), c = Math.cos(J.rot), wob = Math.sin(this.outS * 0.12) * 0.5, x = J.x + s * this.outS + c * wob, z = J.z + c * this.outS - s * wob, H = (d, q = 0) => w.desert.geometry.userData.at(x + s * d + c * q, z + c * d - s * q), y = (H(1.2) + H(-1.2)) / 2, roll = Math.atan2(H(0, 0.8) - H(0, -0.8), 1.6);
    j.group.position.set(x, y, z); j.group.rotation.set(-Math.atan2(H(1.2) - H(-1.2), 2.4), J.rot + Math.cos(this.outS * 0.12) * 0.05, roll, 'YXZ'); j.speed = this.outV; j.accel = clamp01(1 - this.outV / 15) * (t > 0.5 ? 1 : 0); this.jx = x; this.jz = z; this.jy = y;
    if (this.outV > 1 && Math.random() < dt * 90) for (const q of [-0.8, 0.8]) this.fx.dust(x - s * 1.6 + c * q, y + 0.2, z - c * 1.6 - s * q, 1, { size: 0.9, grow: 2.4, speed: 1.2, up: 1, life: 1.6, a: 0.55 });
  }
  digging(c, dt) { if (Math.random() < dt * 16) { this.fx.shards(c.x, 0.75, c.z, 1, TRASH[Math.floor(Math.random() * TRASH.length)], { speed: 3, size: 0.09 }); if (Math.random() < 0.4) this.fx.dust(c.x, 0.7, c.z, 1, { size: 0.35, a: 0.4 }); } }

  ambient(e, dt) {
    const fx = this.fx, r = Math.random; if (e.dead) return;
    if (e.state === 'dash' && r() < dt * 60) fx.dust(e.x, 0.2, e.z, 1, { size: 0.6 }); if (e.kind === 'devil' && r() < dt * 14) fx.dust(e.x, 0.1, e.z, 1, { size: 0.5, up: 0.4, speed: 1.6, a: 0.4 });
    if (e.kind === 'loader' && e.alert && r() < dt * (e.elite ? 9 : 5)) { const s = Math.sin(e.dir), c = Math.cos(e.dir), k = e.scale; fx.p.add({ x: e.x - s * 0.42 * k + c * 0.22 * k, y: 2.1 * k, z: e.z - c * 0.42 * k - s * 0.22 * k, vy: 1.3 + r(), vx: r() - 0.5, s0: 0.16, s1: 0.5, c: '#5b5552', a: 0.5, life: 1.0, k: KIND.SMOKE, add: 0, rot: r() * 6 }); }
    if (e.stun > 0) for (let i = 0; i < 3; i++) { const t = this.time * 5 + i * 2.09, h = ({ loader: 2.3, hermit: 2.4, vulture: 1.7, devil: 1.9 }[e.kind] ?? 1.3) * e.scale; fx.p.dot(e.x + Math.sin(t) * 0.45, h + 0.1, e.z + Math.cos(t) * 0.45, 0.17, '#ffd21a', 1, KIND.STAR, 0.1, t); }
    if (e.pa > 0 && r() < dt * 8) fx.shards(e.x, 1 * e.scale, e.z, 1, '#c9d2d6', { speed: 1, size: 0.07 });
  }

  sprites(sim, a, time) {
    const P = this.fx.p, r = Math.random; // 沙捲吐出來的熱沙：深色的邊、亮的心，亮沙地上也看得見
    for (const b of sim.shots) { const x = b.px + (b.x - b.px) * a, z = b.pz + (b.z - b.pz) * a, k = 1 + 0.12 * Math.sin(time * 22 + b.id); P.dot(x, 0.95, z, 0.52 * k, '#7a2412', 0.95, KIND.SMOKE, 0, time * 5 + b.id); P.dot(x, 0.95, z, 0.42, '#ff5a14', 1, KIND.SOFT, 0); P.dot(x, 0.95, z, 0.2, '#fff0c0', 1, KIND.SOFT, 0); P.dot(x, 0.05, z, 0.5, '#5a2a14', 0.35, KIND.SOFT, 0); if (r() < 0.45) P.add({ x, y: 0.95, z, vx: r() - 0.5, vy: r() - 0.5, vz: r() - 0.5, s0: 0.24, s1: 0.4, c: '#d9782e', life: 0.45, a: 0.6, k: KIND.SMOKE, add: 0, rot: r() * 6 }); }
    if (sim.p.oc > 60 && !sim.p.dead && sim.mode === 'run' && r() < 0.06 + sim.p.oc / 700) P.add({ x: this.hx + (r() - 0.5) * 0.7, y: 0.3 + r() * 1.1, z: this.hz + (r() - 0.5) * 0.7, vy: 1.3 + r(), s0: 0.08, s1: 0, c: '#ff8a1a', life: 0.6, k: KIND.STAR, add: 0.1 });
  }

  dropsFrame(sim, time, dt) {
    const M = (this.mm ??= new THREE.Matrix4()), Q = (this.mq ??= new THREE.Quaternion()), E = (this.me ??= new THREE.Euler()), T = (this.mt ??= new V()), S = (this.ms ??= new V()), n = [0, 0];
    for (const d of sim.drops) {
      if (d.delay > 0) continue; const k = clamp01(d.t / d.fly), x = d.x0 + (d.x - d.x0) * k, z = d.z0 + (d.z - d.z0) * k, y = Math.sin(k * Math.PI) * 1.7 + (1 - k) * 0.6;
      if (d.kind !== 'item') { const i = d.kind === 'parts' ? 0 : 1, m = this.small[i]; for (let q = 0; q < (i ? 1 : Math.min(3, 1 + Math.floor(d.n / 4))); q++) { if (n[i] >= m.instanceMatrix.count) break; const s = i ? 1.25 : 1; M.compose(T.set(x + (q ? Math.sin(q * 2.4 + d.id) * 0.26 : 0), y + 0.36 + Math.sin(time * 4 + d.id + q) * 0.05, z + (q ? Math.cos(q * 2.4 + d.id) * 0.26 : 0)), Q.setFromEuler(E.set(i ? 0.15 : 0, time * 2.4 + d.id + q, 0)), S.set(s, s, s)); m.setMatrixAt(n[i]++, M); } if (i) this.fx.p.dot(x, 0.06, z, 0.7, '#35b4ff', 0.35, KIND.SOFT, 0.2); continue; }
      let o = this.drops.get(d.id); const q = d.item.q; if (!o) { const g = new THREE.Group(), m = new THREE.Mesh(itemGeometry(d.item), this.dropMat); m.castShadow = true; const b = new THREE.Mesh(BEAM, beamMaterial(q)); b.renderOrder = 7; g.add(m, b); this.scene.add(g); o = { g, m, b }; this.drops.set(d.id, o); }
      o.seen = true; o.g.position.set(x, 0, z); o.m.position.y = y + 0.62 + Math.sin(time * 2.4 + d.id) * 0.07; o.m.rotation.y = time * 1.5 + d.id; o.m.scale.setScalar(d.pull !== undefined ? 0.75 : 1.02); o.b.visible = k >= 1; o.b.scale.set(0.55 + q * 0.1, (2 + q * 0.85) * smooth01((d.t - d.fly) * 5), 1); if (q >= 3 && Math.random() < dt * (3 + q * 3)) this.fx.glints(x, 0.1, z, 1, { c: QUALITIES[q].color, r: 0.4, up: 1.5 });
    }
    this.small.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; }); for (const [id, o] of this.drops) { if (!o.seen) { o.g.removeFromParent(); this.drops.delete(id); } o.seen = false; }
  }
  blobs(sim, hx, hz, a) { const m = this.blob, M = new THREE.Matrix4(); let n = 0; const put = (x, z, r) => { if (n < 60) { M.makeScale(r, 1, r); M.setPosition(x + 0.12, 0.035, z - 0.1); m.setMatrixAt(n++, M); } }; if (this.mode !== 'out') put(hx, hz, 0.62); for (const e of sim.enemies) if (!e.dead) put(e.px + (e.x - e.px) * a, e.pz + (e.z - e.pz) * a, e.r * 1.35); m.count = n; m.instanceMatrix.needsUpdate = true; }

  /** 空氣裡的東西：貼地跑的沙、漂在光柱裡的灰、沙暴裡打橫的沙。 */
  air(sim, dt) {
    const r = Math.random, fx = this.fx, inS = this.inside, G = this.gust ?? 0; this.airT = (this.airT ?? 0) + dt * (fx.density < 1 ? 5 : 12) * (1 + inS * 5 + G * 3); while (this.airT > 1) {
      this.airT--; const X = this.look.x + (r() - 0.5) * 28, Z = this.look.z + (r() - 0.6) * 24;
      if (inS > 0.3) fx.p.add({ x: X - 8, y: 0.2 + r() * 2.4, z: Z + 4, vx: 13 + r() * 8, vy: 0.4, vz: -5 - r() * 4, s0: 0.05, s1: 0.03, c: '#ffe2b0', life: 1.1, st: 7, k: KIND.SPARK, add: 0.2, a: 0.8 });
      else if (r() < G) fx.p.add({ x: X, y: 0.15 + r() * 1.6, z: Z + 7, vx: 1.5 + r() * 2.5, vy: 0.3, vz: -9 - r() * 8, s0: 0.05, s1: 0.03, c: '#ffe2b0', life: 1.2, st: 6, k: KIND.SPARK, add: 0.2, a: 0.75 });
      else if (this.indoor > 0.5) fx.p.add({ x: X, y: 0.5 + r() * 2.4, z: Z, vx: (r() - 0.5) * 0.3, vy: 0.06, vz: (r() - 0.5) * 0.3, s0: 0.035, s1: 0.03, c: '#ffe9bf', life: 4, wob: 0.5, in: 0.3, a: 0.7 });
      else if (r() < 0.6) fx.p.add({ x: X, y: 0.12 + r() * 0.25, z: Z, vx: 2.4 + r() * 2.4, vy: 0.05, vz: -0.8, s0: 0.35, s1: 0.8, c: '#ffe0ac', life: 1.7, a: 0.13, k: KIND.SMOKE, add: 0, in: 0.3, rot: r() * 6 });
    }
  }

  /** 日光、熱霾和沙暴的顏色。沙暴越近天色越黃，越靠近船艙破洞越亮。 */
  light(sim, dt, low, camp) {
    const run = sim.run, p = sim.p, g = this.engine.grade, st = U.uStorm.value, live = run && !camp; this.inside = damp(this.inside, live && run.inStorm ? 1 : 0, 2.6, dt); this.indoor = damp(this.indoor, live && this.mode !== 'out' ? ss(-52.5, -57, p.z) : 0, 3, dt);
    const near = live ? ss(48, 0, run.left) * 0.42 + this.inside * 0.4 : 0; this.dusk = damp(this.dusk, near, 1.4, dt); const k = this.dusk, C = (this.tc ??= new THREE.Color());
    if (live) st.set(run.front, this.mode === 'out' ? 0 : ss(46, 24, run.front - p.z), 0, this.inside); this.sky.u.uDust.value = k * 0.55;
    this.sun.intensity = 4.6 * (1 - k * 0.5); this.sun.color.copy(C.copy(SUNC).lerp(DUSTY, k)); this.hemi.intensity = 1.75 * (1 - k * 0.12); this.hemi.color.copy(C.copy(SKYC).lerp(DUSTY, k * 0.8)); this.hemi.groundColor.copy(GROUND); U.uFogCol.value.copy(C.copy(HAZE).lerp(STORMC, clamp01(k * 1.2)));
    if (camp) U.uFog.value.set(60, 420, 0.62); else U.uFog.value.set(lerp(18, 45, low), lerp(60, 230, low), lerp(0.5 - this.indoor * 0.25, 0.6, low));
    const c = this.mode === 'out' ? this.jx ?? this.look.x : this.look.x, d = this.mode === 'out' ? this.jz ?? this.look.z : this.look.z; this.sun.target.position.set(c, 0, d); this.sun.position.set(c, 0, d).addScaledVector(SUN, 40);
    // 天邊的沙暴牆：營地裡遠遠一道，離開的時候看剩下多少時間
    const B = this.sky.bank; if (camp) B.set(-0.95, 0.95, 0.19, 1); else { const q = live ? clamp01(1 - run.left / run.eta) : 0; if (this.mode === 'out') B.set(-2.15, 1.25, 0.14 + q * 0.4, 1); else B.set(Math.PI, 1.2, 0.12 + q * 0.3, 1); }
    this.expo = damp(this.expo ?? 1, 1 + this.indoor * 0.34 - k * 0.04, 2.2, dt); g.uExposure.value = this.expo; g.uSand.value = this.inside * 0.75;
    this.gust = damp(this.gust ?? 0, live && this.mode === 'play' ? Math.max(ss(26, 4, run.front - p.z), 0.5 * ss(34, 6, run.left) * (1 - this.indoor)) * (1 - this.inside * 0.6) : 0, 2.2, dt); g.uGust.value = this.gust;
    this.hurt = Math.max(0, this.hurt - dt * 2.2); const lowHp = p.dead || camp || !sim.run ? 0 : clamp01(1 - (p.hp / sim.s.maxHp) / 0.32); g.uHurt.value = Math.min(0.9, this.hurt * 0.55 + lowHp * (0.42 + 0.16 * Math.sin(this.time * 5.5))); g.uSat.value = damp(g.uSat.value, this.mode === 'dead' ? 0.3 : 1.1, this.mode === 'dead' ? 2 : 5, dt); this.flashK = Math.max(0, (this.flashK ?? 0) - dt * 1.4); g.uFlash.value = this.flashK * 0.75;
  }

  camera(o, hx, hz, dir, dt, time, low) {
    const p = this.sim.p, R = this.rig, m = this.mode, asp = this.engine.width / this.engine.height, wide = Math.min(1.25, asp / 1.6), k = clamp01(this.side); let T = { yaw: 0, pitch: 50, dist: asp < 1.2 ? 22 : 18.5, fov: 34, ox: 0, oy: 0.9, x: hx, y: 0, z: hz, rate: 7 };
    const aimx = o.input && m === 'play' ? THREE.MathUtils.clamp((o.input.aimX - hx) * 0.14, -1.9, 1.9) : 0, aimz = o.input && m === 'play' ? THREE.MathUtils.clamp((o.input.aimZ - hz) * 0.14, -1.6, 1.6) : 0;
    this.ahead.x = damp(this.ahead.x, aimx + p.vx * 0.12, 3, dt); this.ahead.y = damp(this.ahead.y, aimz + p.vz * 0.12, 3, dt); T.x += this.ahead.x; T.z += this.ahead.y;
    if (m === 'camp') T = { yaw: -9 + Math.sin(time * 0.13) * 3, pitch: 8.5, dist: 7.4, fov: 38, ox: 0.5 + 1.05 * k * wide, oy: 1.62, x: hx, y: 0, z: hz, rate: 2.4 };
    else if (m === 'arrive') { const q = smooth01((this.modeT - 0.35) / 1.25); T = { ...T, yaw: lerp(9, 0, q), pitch: lerp(12, 50, q), dist: lerp(9.5, T.dist, q), fov: lerp(44, 34, q), ox: lerp(0.9, 0, q), oy: lerp(1.7, 0.9, q), rate: 60 }; } else if (m === 'out') T = { yaw: 118 + Math.min(16, this.modeT * 2.2), pitch: 8, dist: 9 + Math.min(4, this.modeT * 0.7), fov: 40, ox: 0.6 * k * wide, oy: 1.6, x: this.jx ?? hx, y: this.jy ?? 0, z: this.jz ?? hz, rate: 5 }; else if (m === 'dead') { const q = smooth01(this.modeT / 2.6); T = { ...T, pitch: lerp(50, 38, q), dist: lerp(T.dist, 11.5, q), x: hx, z: hz + 2.7 * q, rate: 4 }; }
    if (this.snap || this.lx === undefined || (m === 'out' && this.modeT < dt * 1.5)) { Object.assign(R, { yaw: T.yaw, pitch: T.pitch, dist: T.dist, fov: T.fov, ox: T.ox, oy: T.oy }); this.lx = T.x; this.lz = T.z; this.ly = T.y; this.snap = false; }
    const q = T.rate; R.yaw += (((T.yaw - R.yaw + 540) % 360) - 180) * (1 - Math.exp(-q * dt)); for (const n of ['pitch', 'dist', 'fov', 'ox', 'oy']) R[n] = damp(R[n], T[n], q, dt); this.lx = damp(this.lx, T.x, q, dt); this.lz = damp(this.lz, T.z, q, dt); this.ly = damp(this.ly ?? 0, T.y, q, dt);
    this.look.set(this.lx, 0, this.lz); this.focus.set(hx, 0, hz); U.uFocus.value.copy(m === 'out' ? this.look : this.focus);
    const y = R.yaw * DEG, ph = R.pitch * DEG, c = this.cam, fx = Math.sin(y), fz = Math.cos(y); this.trauma = Math.max(0, this.trauma - dt * 1.9); const s = this.trauma ** 2 * 0.42 * this.shakeScale + (m === 'out' ? clamp01(this.outV / 15) * 0.02 : 0) + this.inside * 0.012 * this.shakeScale, n = (i) => Math.sin(time * 41 + i * 17.3) * Math.sin(time * 27.7 + i * 5.1); this.kick.multiplyScalar(Math.exp(-13 * dt));
    const tx = this.lx + fz * R.ox + n(1) * s + this.kick.x * this.shakeScale, tz = this.lz - fx * R.ox + n(2) * s + this.kick.z * this.shakeScale, ty = this.ly + R.oy + n(3) * s * 0.6; let cy = ty + Math.sin(ph) * R.dist; const cx = tx + fx * Math.cos(ph) * R.dist, cz = tz + fz * Math.cos(ph) * R.dist;
    if (low > 0 && this.world) cy = Math.max(cy, this.world.height(cx, cz) + 0.9);
    // 開車離開時鏡頭很低：中間有沙丘就抬高一點，別讓車被擋住
    if (m === 'out' && this.world && this.jx !== undefined) {
      const at = this.world.desert.geometry.userData.at; let need = -9;
      for (const t of [0, 0.2, 0.4, 0.6, 0.8]) need = Math.max(need, (at(cx + (this.jx - cx) * t, cz + (this.jz - cz) * t) + 0.7 - (this.jy + 0.9) * t) / (1 - t));
      this.lift = damp(this.lift ?? need, need, need > (this.lift ?? need) ? 9 : 2, dt); cy = Math.max(cy, this.lift);
    } else this.lift = undefined;
    c.position.set(cx, cy, cz); c.lookAt(tx, ty, tz); c.fov = R.fov; c.aspect = asp; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.sky.mesh.position.copy(c.position);
  }

  /** 世界座標 → 畫面像素。 */
  project(x, y, z) { const v = (this.pv ??= new V()).set(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * this.engine.width, (0.5 - v.y * 0.5) * this.engine.height, v.z]; }
  /** 游標 → 地面座標。 */
  pick(sx, sy) { const r = (this.ray ??= new THREE.Raycaster()), pl = (this.plane ??= new THREE.Plane(new V(0, 1, 0), -0.6)), out = (this.hitP ??= new V()); r.setFromCamera((this.nd ??= new THREE.Vector2()).set((sx / this.engine.width) * 2 - 1, 1 - (sy / this.engine.height) * 2), this.cam); return r.ray.intersectPlane(pl, out) ? out : null; }
  render() { this.engine.render(this.scene, this.cam, this.time); if (this.trash) { for (const w of this.trash) w.dispose(); this.trash = null; } }
}
