// 玩家的機器人：照目前的配置組裝，換零件就重建。
import { Actor, blankPose } from './actor.js';
import { m4, v3, alignDown, elbow, lerp, clamp, ease } from './math.js';
import { PAINTS, BODY, armGeos, shieldGeo, bigGeos, bodyGeos, coreGeos, chestGeos, headGeo, eyeGeo, deadEyeGeo, EYES, upperArmGeo, foreArmGeo } from './parts.js';
import { PARTS } from '../rules/data.js';

const GRIP = {
  pile: { rest: [0.04, 0.16, 0.62], rot: [0.06, 0, 0], r: [0, -0.3, -0.2], l: [0, -0.36, 0.34] },
  shears: { rest: [-0.04, 0.2, 0.56], rot: [-0.32, 0.12, 0], r: [0, -0.02, -0.47], l: [0.2, 0.33, 0.24] },
};

export class PlayerBot extends Actor {
  constructor(renderer, loadout, paint, starter) {
    super(renderer);
    this.kind = 'player'; this.pose = blankPose(); this.spinPhase = 0; this.blink = 2; this.height = 2.2;
    this.build(loadout, paint, starter);
  }
  build(lo, paint, starter) {
    this.dispose(); this.by = {};
    const P = PAINTS[paint] || PAINTS.red, bodyId = lo.body ? lo.body.base : 'light', B = BODY[bodyId];
    this.B = B; this.P = P; this.starter = starter; this.loadout = lo;
    const body = bodyGeos(lo.body || { base: 'light', quality: 'q1' }, P);
    this.add('hip', null, body.hip, [0, B.hy, 0]);
    this.add('legR', 'hip', body.leg, [-B.hip, 0.02, 0]); this.add('legL', 'hip', body.leg, [B.hip, 0.02, 0], [0, 0, 0], [-1, 1, 1]);
    this.add('torso', 'hip', body.torso, [0, B.waist - B.hy, 0]);
    this.add('padR', 'torso', body.pad, [-B.sw, B.sy, 0], [0, 0, 0], [-1, 1, 1]); this.add('padL', 'torso', body.pad, [B.sw, B.sy, 0]);
    if (lo.core) {
      const c = coreGeos(lo.core, P); this.add('core', 'torso', c.core, [0, 0.52, B.back - 0.13], [0, 0, 0], 0.92);
      if (c.spin) { this.add('coreSpin', 'core', c.spin.geo, c.spin.at); this.coreSpeed = c.spin.speed; }
      this.add('chest', 'torso', chestGeos(lo.core, P), [0, bodyId === 'heavy' ? 0.55 : 0.52, bodyId === 'heavy' ? 0.48 : bodyId === 'light' ? 0.37 : 0.44], bodyId === 'aero' ? [-0.12, 0, 0] : [0, 0, 0]);
    }
    this.add('head', 'torso', headGeo(starter, P), [0, B.headY, B.headZ], [0, 0, 0], bodyId === 'heavy' ? 0.94 : 1);
    const e = EYES[starter] || EYES.anvil;
    for (const s of [-1, 1]) { this.add('eye' + s, 'head', eyeGeo(), [e.x * s, e.y, e.z]); this.add('x' + s, 'head', deadEyeGeo(), [e.x * s, e.y, e.z + 0.005]).hidden = true; }

    const right = lo.right || { base: 'hammer', quality: 'q1' };
    this.two = PARTS[right.base].hands === 2;
    this.tools = [];
    if (this.two) {
      const w = bigGeos(right, P), G = GRIP[right.base]; this.grip = G;
      this.add('big', 'torso', w.arm, G.rest, G.rot);
      const t = this.add('bigTool', 'big', w.tool.geo, w.tool.at); this.tools.push({ n: t, ...w.tool });
      for (const s of ['R', 'L']) { this.add('ua' + s, 'torso', upperArmGeo(P, B.arm)); this.add('fa' + s, 'torso', foreArmGeo(P)); }
    } else {
      for (const [side, part] of [['R', right], ['L', lo.left]]) {
        const sx = side === 'R' ? -1 : 1;
        this.add('sh' + side, 'torso', upperArmGeo(P, B.arm), [B.sw * sx, B.sy, 0]);
        if (!part) { this.add('el' + side, 'sh' + side, foreArmGeo(P), [0, -0.4, 0]); continue; }
        if (PARTS[part.base].slot === 'off') { this.add('el' + side, 'sh' + side, shieldGeo(part, P), [0, -0.4, 0]); this.shield = true; continue; }
        const w = armGeos(part, P);
        this.add('el' + side, 'sh' + side, w.arm, [0, -0.4, 0], [0, 0, 0], [sx === -1 ? 1 : -1, 1, 1]);
        const t = this.add('tool' + side, 'el' + side, w.tool ? w.tool.geo : null, w.tool ? w.tool.at : [0, -0.66, 0]);
        if (w.tool) this.tools.push({ n: t, ...w.tool });
      }
    }
    if (!(lo.left && PARTS[lo.left.base].slot === 'off') || this.two) this.shield = false;
    this.style = this.two ? 'two' : lo.left && PARTS[lo.left.base].slot === 'arm' ? 'dual' : 'one';
    this.pads = [B.sw, B.sy];
  }

  // 勝利姿勢：單手高舉武器；雙臂把大傢伙豎在肩旁，另一手握拳舉高，才不會擋住臉
  cheer(k) {
    const P = this.pose;
    if (this.two) { const G = this.grip; P.wx += (-0.86 - G.rest[0]) * k; P.wy += (0.42 - G.rest[1]) * k; P.wz += (0.3 - G.rest[2]) * k; P.wp += (-1.42 - G.rot[0]) * k; P.wa -= G.rot[1] * k; P.wr += (0.12 - G.rot[2]) * k; P.free = k; } else { P.rs -= 2.1 * k; P.ro += 0.25 * k; P.re += 0.7 * k; P.ls -= (this.shield ? 0.7 : 1.9) * k; P.lo += 0.25 * k; P.le += 0.6 * k; }
  }
  // 換上零件時的彈出動畫
  popIn(slot) { this.popped = { t: 0, names: { right: ['elR', 'big'], left: ['elL'], body: ['torso', 'legR', 'legL'], core: ['core', 'chest'] }[slot] || [] }; }

  // world：站位矩陣；t：秒
  update(world, t, dt) {
    const p = this.pose, B = this.B, by = this.by;
    this.rest();
    this.root = m4.mul(world, m4.trs([p.z, p.y, p.x], [p.pitch, p.yaw, p.roll], [1 + p.sq * 0.6, 1 - p.sq, 1 + p.sq * 0.6]));
    const alive = 1 - p.dead, br = Math.sin(t * 2.1) * 0.012 * alive, sway = Math.sin(t * 1.3) * 0.03 * alive;
    const cr = p.crouch + 0.02 + br; by.hip.p[1] = B.hy - cr;
    const k = (B.hy - cr) / B.hy, st = Math.sin(p.step) * 0.5;
    by.legR.s[1] *= k; by.legL.s[1] *= k; by.legR.r[0] = st - p.pitch * 0.2; by.legL.r[0] = -st - p.pitch * 0.2; by.legR.r[2] = -0.06 - p.crouch * 0.4; by.legL.r[2] = 0.06 + p.crouch * 0.4;
    const wob = p.dizzy * 0.14;
    by.torso.r = [p.lean + 0.04 + p.dizzy * 0.18, p.twist + sway * 0.5, p.bend + Math.sin(t * 6) * wob];
    by.head.r = [p.nod - p.lean * 0.5 + br * 2 + p.dizzy * 0.25, p.head - p.twist * 0.6 + sway, p.tilt + Math.sin(t * 6 + 1) * wob * 1.6];
    if (by.coreSpin) by.coreSpin.r[2] = t * this.coreSpeed * (0.35 + alive * 0.65);
    // 眼睛
    this.blink -= dt; const closed = this.blink < 0.1; if (this.blink < 0) this.blink = 2 + Math.random() * 3;
    for (const s of [-1, 1]) { by['eye' + s].hidden = p.dead > 0.5 || p.dizzy > 0.5; by['x' + s].hidden = !(p.dead > 0.5 || p.dizzy > 0.5); by['eye' + s].s[1] = closed ? 0.12 : 1; }
    this.spinPhase += dt * (1 + p.spin * 2.2) * alive;
    if (this.two) this.bigArms(p, t); else this.fkArms(p, t, alive);
    for (const w of this.tools) {
      if (w.spin === 'y') w.n.r[1] = this.spinPhase * w.speed; else if (w.spin === 'x') w.n.r[0] = this.spinPhase * w.speed; else if (w.push) w.n.p[2] += w.push * p.push; else if (w.buzz) { const j = (this.spinPhase * 40) % 2 > 1 ? 0.018 : -0.004; w.n.p[2] += j * (0.4 + p.spin); w.n.p[1] += j * 0.3; }
    }
    if (this.popped) { const q = this.popped; q.t += dt; const u = clamp(q.t / 0.38), k = Math.max(0.02, ease.back(u)); for (const n of q.names) if (by[n]) for (let i = 0; i < 3; i++) by[n].s[i] *= k; if (u >= 1) this.popped = null; }
    this.finish();
  }
  fkArms(p, t, alive) {
    const by = this.by, idle = Math.sin(t * 2.1 + 0.6) * 0.03 * alive, sh = this.shield;
    by.shR.r = [-0.38 + p.rs + idle, p.rt, -(0.2 + p.ro)]; by.elR.r[0] = -1.0 + p.re;
    by.shL.r = sh ? [-0.55 + p.ls - idle, 0.35 + p.lt, 0.16 + p.lo] : [-0.38 + p.ls - idle, p.lt, 0.2 + p.lo]; by.elL.r[0] = (sh ? -0.72 : -1.0) + p.le;
    by.padR.r = [(-0.38 + p.rs) * 0.35, 0, -(p.ro) * 0.5]; by.padL.r = [(-0.38 + p.ls) * 0.35, 0, p.lo * 0.5];
  }
  bigArms(p, t) {
    const by = this.by, G = this.grip, B = this.B, b = by.big, i = Math.sin(t * 2.1 + 0.6) * 0.012;
    b.p = [G.rest[0] + p.wx, G.rest[1] + p.wy + i, G.rest[2] + p.wz]; b.r = [G.rot[0] + p.wp, G.rot[1] + p.wa, G.rot[2] + p.wr];
    const M = m4.trs(b.p, b.r), l1 = 0.42 * B.arm, l2 = 0.52;
    for (const [s, sx, h] of [['R', -1, G.r], ['L', 1, G.l]]) {
      const sh = [B.sw * sx, B.sy, 0], hand = sx > 0 && p.free ? v3.lerp(m4.point(M, h), [B.sw + 0.3, B.sy + 0.86, 0.16], p.free) : m4.point(M, h), d = v3.sub(hand, sh), L = v3.len(d), max = l1 + l2;
      const reach = L > max ? v3.add(sh, v3.mul(d, max / L)) : hand, el = elbow(sh, reach, l1, l2, [sx * 0.7, -1, -0.25]);
      by['ua' + s].abs = alignDown(sh, el); by['fa' + s].abs = alignDown(el, reach);
    }
    const lift = lerp(0, 0.4, Math.min(1, Math.max(0, p.wy))); by.padR.r[2] = -lift; by.padL.r[2] = lift;
  }
  // 招式落點與特效發射點
  muzzle() { return this.two ? this.pos('big', [0, 0, 0.9]) : this.pos('elR', [0, -0.75, 0]); }
  center() { return this.pos('torso', [0, 0.45, 0]); }
}
