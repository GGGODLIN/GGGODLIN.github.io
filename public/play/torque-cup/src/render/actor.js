// 角色骨架：節點樹＋每一格重設的姿勢。動作都是疊加在靜止姿勢上的位移與旋轉。
import { m4 } from './math.js';

export class Node {
  constructor(name, parent, mesh, pos, rot, scale) {
    this.name = name; this.parent = parent; this.mesh = mesh;
    this.p0 = pos; this.r0 = rot; this.s0 = scale;
    this.p = pos.slice(); this.r = rot.slice(); this.s = scale.slice();
    this.w = m4.ident(); this.m = this.w; this.abs = null; this.hidden = false; this.tint = null; this.noShadow = false;
  }
}

export class Actor {
  constructor(renderer) { this.R = renderer; this.nodes = []; this.by = {}; this.items = []; this.owned = []; this.root = m4.ident(); this.flash = 0; this.tintCol = null; }
  add(name, parent, geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    let mesh = null;
    if (geo) { mesh = this.R.mesh(geo); this.owned.push(mesh); }
    const n = new Node(name, parent ? this.by[parent] : null, mesh, pos, rot, typeof scale === 'number' ? [scale, scale, scale] : scale);
    this.nodes.push(n); this.by[name] = n; if (mesh) this.items.push(n);
    return n;
  }
  rest() { for (const n of this.nodes) { for (let i = 0; i < 3; i++) { n.p[i] = n.p0[i]; n.r[i] = n.r0[i]; n.s[i] = n.s0[i]; } n.abs = null; } }
  finish() {
    const f = this.flash, tc = this.tintCol;
    for (const n of this.nodes) {
      const base = n.parent ? n.parent.w : this.root;
      n.w = n.abs ? m4.mul(base, n.abs) : m4.mul(base, m4.trs(n.p, n.r, n.s));
      n.m = n.w; n.tint = f > 0.01 ? [1, 1, 1, f * 0.85] : tc;
    }
  }
  pos(name, local = [0, 0, 0]) { const n = this.by[name]; return n ? m4.point(n.w, local) : m4.point(this.root, local); }
  dispose() { for (const m of this.owned) this.R.free(m); this.owned = []; this.items = []; this.nodes = []; }
}

export const blankPose = () => ({
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sq: 0, // 整體
  lean: 0, twist: 0, bend: 0, head: 0, nod: 0, tilt: 0, // 上身與頭
  rs: 0, ro: 0, re: 0, rt: 0, ls: 0, lo: 0, le: 0, lt: 0, // 右臂、左臂：前後、外張、手肘、扭轉
  wx: 0, wy: 0, wz: 0, wp: 0, wr: 0, wa: 0, push: 0, free: 0, // 雙手武器的位移、俯仰、滾轉、偏擺、撞針；free 是左手放開武器
  spin: 0, step: 0, crouch: 0, tail: 0, open: 0, hide: 0, dead: 0, dizzy: 0,
});
