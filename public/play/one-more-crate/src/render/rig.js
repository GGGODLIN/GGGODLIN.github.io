// 骨架與姿勢：所有角色都是「一塊網格 + 幾根骨頭」，動作全部用算的。
import * as THREE from './three.js';
import { Geo } from './geo.js';

const V = THREE.Vector3, Quat = THREE.Quaternion;
const DOWN = new V(0, -1, 0);

export class Rig {
  /** @param {Record<string, [string|null, number, number, number]>} def 骨名 → [父骨, x, y, z] */
  constructor(def) {
    this.def = def; this.names = Object.keys(def); this.index = {}; this.rest = {};
    this.names.forEach((n, i) => {
      this.index[n] = i;
      const [p, x, y, z] = def[n], q = p ? this.rest[p] : [0, 0, 0];
      this.rest[n] = [q[0] + x, q[1] + y, q[2] + z];
    });
    this.geo = new Geo();
  }

  /** 把形狀掛在某根骨頭上，座標以那根骨頭為原點。 */
  on(bone, shape, o = {}) {
    this.geo.push(this.rest[bone], [0, 0, 0], 1);
    this.geo.add(shape, { ...o, bone: o.bone ?? this.index[bone] });
    this.geo.pop();
    return this;
  }

  /** 同一副骨架可以重複生成很多隻，幾何只做一次。 */
  build(material, { shadow = true } = {}) {
    this.baked ??= this.geo.build({ skin: true });
    const mesh = new THREE.SkinnedMesh(this.baked, material);
    const bones = this.names.map((n) => { const b = new THREE.Bone(); const d = this.def[n]; b.position.set(d[1], d[2], d[3]); b.name = n; return b; });
    this.names.forEach((n, i) => { const p = this.def[n][0]; if (p) bones[this.index[p]].add(bones[i]); else mesh.add(bones[i]); });
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.b = Object.fromEntries(this.names.map((n, i) => [n, bones[i]]));
    return mesh;
  }
}

const a1 = new V(), a2 = new V(), a3 = new V(), a4 = new V(), q1 = new Quat(), q2 = new Quat(), m1 = new THREE.Matrix4();

/**
 * 兩段手臂 IK。target、pole 都在肩膀父骨的座標系（相對肩膀）。
 * upper、fore 的靜止方向是 -y。
 */
export function reach(upper, fore, la, lb, target, pole) {
  const d = a1.copy(target); let l = d.length();
  const max = la + lb - 0.004;
  if (l > max) { d.multiplyScalar(max / l); l = max; }
  if (l < 0.06) { d.set(0, -0.06, 0); l = 0.06; }
  const dir = a2.copy(d).divideScalar(l);
  const c = Math.max(-1, Math.min(1, (la * la + l * l - lb * lb) / (2 * la * l)));
  const h = la * Math.sqrt(Math.max(0, 1 - c * c));
  const side = a3.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (side.lengthSq() < 1e-6) side.set(0, 0, -1);
  side.normalize();
  const elbow = a4.copy(dir).multiplyScalar(la * c).addScaledVector(side, h);
  q1.setFromUnitVectors(DOWN, dir.copy(elbow).normalize());
  upper.quaternion.copy(q1);
  dir.copy(d).sub(elbow).normalize();
  q2.setFromUnitVectors(DOWN, dir);
  fore.quaternion.copy(q1).invert().multiply(q2);
  return q2; // 前臂在父座標系的朝向
}

const bx = new V(), by = new V(), bz = new V();
/** 讓手上的武器（+y 為刃的方向、+x 為刃口）朝向指定方向。foreQ 是前臂在同一座標系的朝向。 */
export function aimHand(hand, foreQ, dir, edge) {
  by.copy(dir).normalize();
  bx.copy(edge).addScaledVector(by, -edge.dot(by));
  if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0);
  bx.normalize(); bz.crossVectors(bx, by);
  m1.makeBasis(bx, by, bz);
  hand.quaternion.setFromRotationMatrix(m1).premultiply(q1.copy(foreQ).invert());
}

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;
export const easeIn = (t) => clamp01(t) ** 3;
export const smooth01 = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
/** 指數趨近，與影格率無關。 */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
/** 多段關鍵值：[[t, v], ...]，中間平滑內插。 */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, ease] = keys[i];
    let k = (t - a) / (b - a);
    k = ease === 'out' ? easeOut(k) : ease === 'in' ? easeIn(k) : smooth01(k);
    return x + (y - x) * k;
  }
  return keys[keys.length - 1][1];
}
