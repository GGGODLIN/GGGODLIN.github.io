// 特效：粒子、揮擊弧線、地面預警與印記。大白天底下光加不上去，所以大多是蓋得住背景的實色。全部預先建好池子，戰鬥中不再配置物件。
import * as THREE from './three.js';
import { ATMOS, fxMaterial } from './materials.js';

const MAX = 1700;
const col = new THREE.Color();
const cc = new Map();
export const rgbOf = (c) => { if (Array.isArray(c)) return c; let v = cc.get(c); if (!v) { col.set(c); cc.set(c, (v = [col.r, col.g, col.b])); } return v; };

const SOFT = 0, SPARK = 1, SMOKE = 2, LEAF = 3, RING = 4, STAR = 5;
export const KIND = { SOFT, SPARK, SMOKE, LEAF, RING, STAR };

class Particles {
  constructor() {
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 4); this.v = new Float32Array(MAX * 3);
    for (const [n, arr, s] of [['iA', this.a, 4], ['iB', this.b, 4], ['iC', this.c, 4], ['iV', this.v, 3]]) { const t = new THREE.InstancedBufferAttribute(arr, s); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); }
    const m = fxMaterial({
      vertex: /* glsl */`attribute vec4 iA,iB,iC; attribute vec3 iV; varying vec2 vP; varying vec4 vC; varying vec2 vT; varying float vS;
        void main(){ vP=position.xy; vC=iB; vT=iC.zw; vS=iA.x*3.1+iA.z*1.7; vec4 mv=viewMatrix*vec4(iA.xyz,1.); vec2 ax=vec2(1.,0.), ay=vec2(0.,1.);
          if(iC.y>0.){ vec2 d=(viewMatrix*vec4(iV,0.)).xy; float l=length(d); ay=l>.001?d/l:vec2(0.,1.); ax=vec2(ay.y,-ay.x); mv.xy+=(ax*position.x+ay*position.y*(1.+iC.y))*iA.w; }
          else { float s=sin(iC.x), c=cos(iC.x); mv.xy+=vec2(c*position.x-s*position.y, s*position.x+c*position.y)*iA.w; }
          gl_Position=projectionMatrix*mv; }`,
      fragment: /* glsl */`varying vec2 vP; varying vec4 vC; varying vec2 vT; varying float vS; uniform float uTime;
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        void main(){ float r=length(vP), a=0.; vec3 c=vC.rgb; int k=int(vT.x+.5);
          if(k==0){ a=pow(max(0.,1.-r),1.8); } else if(k==1){ a=smoothstep(1.,.0,abs(vP.x))*smoothstep(1.,.2,abs(vP.y)); a*=a; c=mix(c,vec3(max(c.r,max(c.g,c.b))),a*.6); }
          else if(k==2){ float n=vn(vP*2.3+vS)*.6+vn(vP*5.+vS)*.4; a=smoothstep(1.,.15,r+(n-.5)*.7)*(.5+.5*n); }
          else if(k==3){ float w=1.-vP.y*vP.y; a=smoothstep(.08,-.04,abs(vP.x)-w*.42); c*=.75+.4*vP.x; }
          else if(k==4){ a=smoothstep(.16,.0,abs(r-.84)); }
          else { a=max(0.,1.-r*1.1); float s=max(0.,1.-abs(vP.x*vP.y)*26.)*max(0.,1.-r); a=a*a*.6+s; }
          a*=vC.a; if(a<.003) discard; gl_FragColor=vec4(c*a, a*(1.-vT.y)); }`,
      blending: THREE.CustomBlending,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
    this.live = [];
    this.pool = [];
  }
  add(o) {
    if (this.live.length >= MAX - 260) return null;
    const p = this.pool.pop() ?? {};
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0; p.s0 = o.s0 ?? 0.1; p.s1 = o.s1 ?? 0; p.c = rgbOf(o.c ?? '#fff'); p.c2 = o.c2 ? rgbOf(o.c2) : null;
    p.a = o.a ?? 1; p.life = p.max = o.life ?? 0.5; p.g = o.g ?? 0; p.drag = o.drag ?? 0; p.rot = o.rot ?? 0; p.vr = o.vr ?? 0; p.st = o.st ?? 0; p.k = o.k ?? SOFT; p.add = o.add ?? 1; p.floor = o.floor ?? 0; p.wob = o.wob ?? 0; p.gain = o.gain ?? 1; p.in = o.in ?? 0; p.to = o.to ?? null; p.dl = o.delay ?? 0;
    this.live.push(p); return p;
  }
  /** 只活一格的光點，給投射物與掉落物用。 */
  dot(x, y, z, s, c, a = 1, k = SOFT, add = 1, rot = 0) { const i = this.n; if (i >= MAX) return; this.n++; this.write(i, x, y, z, s, rgbOf(c), a, rot, 0, k, add, 0, 0, 0); }
  write(i, x, y, z, s, c, a, rot, st, k, add, vx, vy, vz) { const q = i * 4, w = i * 3; this.a[q] = x; this.a[q + 1] = y; this.a[q + 2] = z; this.a[q + 3] = s; this.b[q] = c[0]; this.b[q + 1] = c[1]; this.b[q + 2] = c[2]; this.b[q + 3] = a; this.c[q] = rot; this.c[q + 1] = st; this.c[q + 2] = k; this.c[q + 3] = add; this.v[w] = vx; this.v[w + 1] = vy; this.v[w + 2] = vz; }
  update(dt) {
    const L = this.live; this.n = 0; const tmp = [0, 0, 0];
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; if (p.dl > 0) { p.dl -= dt; continue; }
      p.life -= dt; if (p.life <= 0) { this.pool.push(p); L[i] = L[L.length - 1]; L.pop(); continue; }
      const t = 1 - p.life / p.max, d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt;
      if (p.to) { const k = Math.min(1, dt * (2 + t * 26)), T = p.to(); p.vx += ((T.x - p.x) * 9 - p.vx) * k; p.vy += ((T.y - p.y) * 9 - p.vy) * k; p.vz += ((T.z - p.z) * 9 - p.vz) * k; }
      p.x += p.vx * dt + (p.wob ? Math.sin(p.max * 91 + t * 7) * p.wob * dt : 0); p.y += p.vy * dt; p.z += p.vz * dt + (p.wob ? Math.cos(p.max * 57 + t * 6) * p.wob * dt : 0); p.rot += p.vr * dt;
      if (p.y < p.floor + 0.02 && p.g > 0) { p.y = p.floor + 0.02; p.vy *= -0.32; p.vx *= 0.6; p.vz *= 0.6; p.vr *= 0.3; }
      let c = p.c; if (p.c2) { for (let j = 0; j < 3; j++) tmp[j] = p.c[j] + (p.c2[j] - p.c[j]) * t; c = tmp; }
      const a = p.a * (t < p.in ? t / p.in : 1) * (1 - Math.max(0, (t - 0.5) * 2) ** 2);
      if (p.gain !== 1) c = [c[0] * p.gain, c[1] * p.gain, c[2] * p.gain];
      this.write(this.n++, p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * t, c, a, p.rot, p.st, p.k, p.add, p.vx, p.vy, p.vz);
    }
  }
  flush() { this.geo.instanceCount = this.n; for (const n of ['iA', 'iB', 'iC', 'iV']) { const a = this.geo.attributes[n]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}

const ARC_GEO = (() => { const g = new THREE.PlaneGeometry(2, 1, 44, 5); return g; })();
class Arcs {
  constructor(parent) {
    this.list = Array.from({ length: 14 }, () => {
      const m = fxMaterial({
        uniforms: { uHalf: { value: 1 }, uR: { value: new THREE.Vector2(0.6, 2) }, uP: { value: 0 }, uFade: { value: 1 }, uC: { value: new THREE.Color() }, uSign: { value: 1 }, uKind: { value: 0 }, uSeed: { value: 0 } },
        vertex: /* glsl */`varying vec2 vQ; uniform float uHalf,uKind; uniform vec2 uR; void main(){ vQ=vec2(position.x*.5+.5, position.y+.5); vec3 p;
          if(uKind<.5){ float a=position.x*uHalf, r=mix(uR.x,uR.y,vQ.y); p=vec3(sin(a)*r, vQ.y*.0, cos(a)*r); } else if(uKind<1.5){ float t=vQ.x; p=vec3((vQ.y-.5)*uHalf*sin(t*3.14159)*(1.4-t), 0., mix(uR.x,uR.y,t)); } else { float a=position.x*uHalf, r=mix(uR.x,uR.y,vQ.y); p=vec3(0., sin(a)*r, cos(a)*r); }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragment: /* glsl */`varying vec2 vQ; uniform float uP,uFade,uSign,uKind,uSeed; uniform vec3 uC;
          float h1(float n){ return fract(sin(n)*43758.5453); } float n1(float x){ float i=floor(x),f=fract(x); return mix(h1(i),h1(i+1.),f*f*(3.-2.*f)); }
          void main(){ float s=uSign>0.?vQ.x:1.-vQ.x, v=vQ.y; float a;
            if(uKind>.5&&uKind<1.5){ float w=max(0.,1.-abs(v-.5)*2.); a=pow(w,1.6)*smoothstep(0.,.35,vQ.x)*smoothstep(uP+.02,uP-.12,vQ.x); a*=.4+.6*vQ.x; }
            else { float tail=smoothstep(uP-1.0,uP,s)*step(s,uP); float st=.55+.5*n1(v*17.+uSeed)*(.6+.4*n1(v*41.+uSeed)); a=tail*tail*(pow(max(v,0.),1.35)*st*1.25*smoothstep(1.,.97,v) + smoothstep(.8,.93,v)*smoothstep(1.,.965,v)*1.6*tail); a*=smoothstep(0.,.1,s); }
            a=clamp(a*uFade*1.35,0.,1.); vec3 c=mix(uC*.95,vec3(1.3),smoothstep(.35,.9,a)); gl_FragColor=vec4(c*a,a*.92); }`,
        blending: THREE.CustomBlending,
      });
      const q = new THREE.Mesh(ARC_GEO, m); q.visible = false; q.frustumCulled = false; q.renderOrder = 9; parent.add(q); return { q, u: m.uniforms, t: 1, dur: 1 };
    });
    this.i = 0;
  }
  fire({ x, y, z, dir, tilt = 0, half, r0, r1, sign = 1, color, dur = 0.2, kind = 0, delay = 0, follow = null }) {
    const a = this.list[this.i++ % this.list.length]; a.t = -delay; a.dur = dur; a.follow = follow; a.q.visible = true; a.q.position.set(x, y, z); a.q.rotation.set(0, dir, tilt, 'YXZ');
    a.u.uHalf.value = half; a.u.uR.value.set(r0, r1); a.u.uSign.value = sign; a.u.uC.value.setRGB(...rgbOf(color)); a.u.uKind.value = kind; a.u.uSeed.value = Math.random() * 90; a.u.uP.value = 0; a.u.uFade.value = 0; return a;
  }
  update(dt) { for (const a of this.list) { if (!a.q.visible) continue; a.t += dt; if (a.t < 0) { a.u.uFade.value = 0; continue; } const k = a.t / a.dur; if (k > 2.1) { a.q.visible = false; continue; } if (a.follow) { a.q.position.x = a.follow.x; a.q.position.z = a.follow.z; } a.u.uP.value = Math.min(1.02, 1 - (1 - Math.min(1, k)) ** 2.2); a.u.uFade.value = k < 1 ? 1 : 1 - (k - 1) / 1.1; } }
}

const DECAL_GEO = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const DECAL_FRAG = /* glsl */`varying vec2 vL; uniform float uT,uShape,uHalf,uAge,uFade; uniform vec2 uS; uniform vec3 uC; ${ATMOS}
  void main(){ vec2 p=vL; float d, fill=0., a=0.; vec3 c=uC; float n=vn(p*2.2+uTime*.6)*.5+vn(p*5.-uTime)*.5;
    if(uShape<.5){ float r=length(p); d=r-uS.x; float g=smoothstep(uT*uS.x+.02,uT*uS.x-.18,r); fill=step(d,0.)*(.16+.30*g+.10*n); fill+=smoothstep(.16,.0,abs(r-uT*uS.x))*.5*step(d,0.); a=fill+smoothstep(.09,.02,abs(d+.05))*1.25; }
    else if(uShape<1.5){ vec2 q=vec2(abs(p.x)-uS.y*.5, abs(p.y-uS.x*.5)-uS.x*.5); d=max(q.x,q.y); float g=smoothstep(uT*uS.x+.05,uT*uS.x-.6,p.y); float ch=smoothstep(.55,.45,fract(p.y*.55+abs(p.x)*.55-uTime*1.6)); fill=step(d,0.)*(.14+.30*g+.10*ch); a=fill+smoothstep(.09,.02,abs(d+.05))*1.2; }
    else if(uShape<2.5){ float r=length(p), an=abs(atan(p.x,p.y)); float da=(an-uHalf)*max(r,.4); d=max(r-uS.x,da); float g=smoothstep(uT*uS.x+.05,uT*uS.x-.5,r); fill=step(d,0.)*(.15+.30*g+.08*n); a=fill+smoothstep(.1,.02,abs(d+.06))*1.2; a*=smoothstep(.2,.8,r); }
    else if(uShape<3.5){ float r=length(p)/uS.x; float w=mix(uHalf<0.?.05:.22,.05,uAge); a=smoothstep(uAge-w,uAge,r)*smoothstep(uAge+.035,uAge,r)*(uHalf<0.?1.2*(1.-uAge*uAge):(1.-uAge)*1.5); a*=.65+.5*n; }
    else if(uShape<4.5){ float r=length(p)/uS.x, an=atan(p.x,p.y); float cr=0.; for(int i=0;i<3;i++){ float k=float(i); float w=vn(vec2(an*(3.+k*2.)+k*7.+uHalf, r*3.+k)); cr=max(cr,smoothstep(.055,.0,abs(w-.5)*r*.9)*smoothstep(1.,.25,r)); } float hot=exp(-uAge*6.); a=cr*(1.-uAge)*.8; c=mix(vec3(.16,.09,.05),uC*1.3,hot); a+=smoothstep(1.,.0,r)*.35*(1.-uAge)*hot; float add=hot; a*=uFade; gl_FragColor=vec4(c*a,a*(1.-add*.7)); return; }
    else { float r=length(p); float ring=smoothstep(.13,.05,abs(r-uS.x+.1)); float n1=floor(uS.x*3.2), dash=smoothstep(.40,.46,abs(fract(atan(p.x,p.y)*n1/6.28318+uTime*.12)-.5)*2.); float wv=smoothstep(.55,.0,abs(r-uS.x*fract(uTime*.9)))*(1.-fract(uTime*.9)); a=ring*dash*.95+step(r,uS.x)*(.07+.10*smoothstep(uS.x*.55,uS.x,r))+step(r,uS.x)*wv*uT*.35; }
    a*=uFade; if(uShape>2.5){ a=min(a,1.); gl_FragColor=vec4(mix(c,vec3(1.15),.25*a)*a, a*.85); return; }
    float line=smoothstep(.10,.03,abs(d+.05)), halo=smoothstep(.22,.05,abs(d-.02))*(1.-line)*.55*uFade; a=min(a*1.5,1.); vec3 k=mix(c, vec3(1.3,1.1,.95), line*(.35+.65*uT*uT)); gl_FragColor=vec4(k*a*(1.+.35*uT*uT)+vec3(.25,.02,.01)*halo, max(a*.88,halo)); }`;
const mkDecal = () => fxMaterial({ uniforms: { uT: { value: 0 }, uShape: { value: 0 }, uHalf: { value: 1 }, uAge: { value: 0 }, uFade: { value: 1 }, uS: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Color('#ff1f1a') } }, vertex: 'varying vec2 vL; varying vec3 vWPos; uniform vec2 uS; uniform float uShape; void main(){ float e=max(uS.x,uS.y)+.3; vec3 p=position; if(uShape>.5&&uShape<1.5){ p.x*=uS.y*.5+.2; p.z=(p.z*.5+.5)*(uS.x+.2)-.1; } else { p.x*=e; p.z*=e; } vL=p.xz; vec4 w=modelMatrix*vec4(p,1.); vWPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragment: DECAL_FRAG, blending: THREE.CustomBlending, polygonOffset: true });
class Decals {
  constructor(parent) { this.tele = new Map(); this.free = []; this.parent = parent; this.marks = Array.from({ length: 26 }, () => { const q = new THREE.Mesh(DECAL_GEO, mkDecal()); q.visible = false; q.frustumCulled = false; q.renderOrder = 3; parent.add(q); return { q, u: q.material.uniforms, t: 0, dur: 1 }; }); this.mi = 0; }
  sync(teles, dt) {
    for (const t of teles) {
      let q = this.tele.get(t.id); if (!q) { q = this.free.pop(); if (!q) { q = new THREE.Mesh(DECAL_GEO, mkDecal()); q.frustumCulled = false; q.renderOrder = 4; this.parent.add(q); } this.tele.set(t.id, q); q.visible = true; q.material.uniforms.uFade.value = 0; }
      const u = q.material.uniforms, noise = t.shape === 'noise'; u.uShape.value = { circle: 0, line: 1, arc: 2, noise: 5 }[t.shape]; u.uC.value.set(t.color ?? '#ff1f1a'); u.uS.value.set(t.shape === 'line' ? t.len : t.r, t.shape === 'line' ? t.w : t.r); u.uHalf.value = t.half ?? 1; u.uT.value = noise ? t.on : Math.min(1, t.t / t.dur); u.uFade.value = Math.min(t.fade ?? 1, u.uFade.value + dt * 9); q.position.set(t.x, 0.045, t.z); q.rotation.y = t.dir ?? 0; q.userData.seen = true;
    }
    for (const [id, q] of this.tele) { if (q.userData.seen) { q.userData.seen = false; continue; } const u = q.material.uniforms; u.uFade.value -= dt * 7; if (u.uFade.value <= 0) { q.visible = false; this.tele.delete(id); this.free.push(q); } }
    for (const m of this.marks) if (m.q.visible) { m.t += dt; const k = m.t / m.dur; if (k >= 1) m.q.visible = false; else { m.u.uAge.value = m.ease ? 1 - (1 - k) ** 2.4 : k; } }
  }
  mark(shape, x, z, r, color, dur, ease = false) { const m = this.marks[this.mi++ % this.marks.length]; m.q.visible = true; m.q.position.set(x, 0.05 + (this.mi % 5) * 0.004, z); m.q.rotation.y = Math.random() * 6.28; m.t = 0; m.dur = dur; m.ease = ease; m.u.uShape.value = shape; m.u.uS.value.set(r, r); m.u.uC.value.setRGB(...rgbOf(color)); m.u.uAge.value = 0; m.u.uFade.value = 1; m.u.uHalf.value = Math.random() * 40; m.u.uT.value = 0; return m; }
}

export class Fx {
  constructor(scene, cfg) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.p = new Particles(); this.group.add(this.p.mesh); this.arcs = new Arcs(this.group); this.decals = new Decals(this.group);
    this.density = cfg.detail < 0.4 ? 0.45 : 1;
  }
  n(k) { return Math.max(1, Math.round(k * this.density)); }

  sparks(x, y, z, n, { c = '#fff2cf', c2 = '#ff7a1a', speed = 6, size = 0.055, life = 0.4, dir = null, spread = 3.14, up = 0.5, g = 12, st = 3, gain = 1.3 } = {}) {
    for (let i = 0; i < this.n(n); i++) { const a = dir === null ? Math.random() * 6.283 : dir + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.8), e = up + Math.random() * 0.7; this.p.add({ x, y, z, vx: Math.sin(a) * v, vy: e * v * 0.55, vz: Math.cos(a) * v, s0: size * (0.6 + Math.random() * 0.8), s1: 0, c, c2, life: life * (0.5 + Math.random() * 0.8), g, drag: 2.4, st, k: SPARK, gain, add: 0.15 }); }
  }
  /** 揚起來的沙塵。 */
  dust(x, y, z, n, { c = '#e9c48c', size = 0.5, grow = 1.5, life = 0.9, speed = 1.2, a = 0.5, up = 0.6, add = 0 } = {}) { for (let i = 0; i < this.n(n); i++) { const t = Math.random() * 6.283, v = speed * (0.3 + Math.random()); this.p.add({ x: x + Math.sin(t) * 0.2, y: y + Math.random() * 0.2, z: z + Math.cos(t) * 0.2, vx: Math.sin(t) * v, vy: up * (0.4 + Math.random()), vz: Math.cos(t) * v, s0: size * (0.6 + Math.random() * 0.5), s1: size * grow, c, a, life: life * (0.7 + Math.random() * 0.6), drag: 2.2, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 1.2, k: SMOKE, add, in: 0.08 }); } }
/** 往上飄的亮點：撿到好東西、升級、換裝。 */
  glints(x, y, z, n, { c = '#ffd83d', r = 0.5, up = 1.6, life = 1.1, size = 0.075 } = {}) { for (let i = 0; i < this.n(n); i++) { const t = Math.random() * 6.283, q = Math.random() * r; this.p.add({ x: x + Math.sin(t) * q, y: y + Math.random() * 0.7, z: z + Math.cos(t) * q, vx: Math.sin(t) * 0.7, vy: up * (0.5 + Math.random()), vz: Math.cos(t) * 0.7, s0: size * (0.7 + Math.random()), s1: 0, c, life: life * (0.5 + Math.random() * 0.8), g: -0.4, drag: 0.8, k: STAR, add: 0.1, gain: 1.15, rot: Math.random() * 3 }); } }
  shards(x, y, z, n, c, { speed = 4.5, size = 0.09 } = {}) { for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.283, v = speed * (0.3 + Math.random()); this.p.add({ x, y: y + Math.random() * 0.4, z, vx: Math.sin(a) * v, vy: 2 + Math.random() * 3.4, vz: Math.cos(a) * v, s0: size * (0.5 + Math.random()), s1: size * 0.4, c, life: 0.75 + Math.random() * 0.4, g: 15, drag: 0.6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 18, k: LEAF, add: 0 }); } }
  flash(x, y, z, size, c, life = 0.12, a = 1) { this.p.add({ x, y, z, s0: size * 0.9, s1: size * 1.5, c, a: a * 0.75, life: life * 1.4, add: 0.2 }); this.p.add({ x, y, z, s0: size, s1: size * 1.35, c: '#ffffff', a, life, k: STAR, rot: Math.random() * 3, gain: 1.4, add: 0.1 }); }
  ring(x, z, r, c, dur = 0.45) { this.decals.mark(3, x, z, r, c, dur, true); }
  /** 聲響：很細的一圈，一路跑到聽得見的最遠處。 */
  wave(x, z, r, c, dur = 0.6) { this.decals.mark(3, x, z, r, c, dur, true).u.uHalf.value = -1; }
  crack(x, z, r, c, dur = 2.2) { this.decals.mark(4, x, z, r, c, dur); }
  /** 粒子被吸向某個會動的點：打倒怪之後，經驗飛回身上。 */
  homing(x, y, z, n, c, to, life = 0.7) { for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.283, v = 2.4 + Math.random() * 3.4; this.p.add({ x, y, z, vx: Math.sin(a) * v, vy: 1.8 + Math.random() * 3.2, vz: Math.cos(a) * v, s0: 0.085, s1: 0.05, c, life: life * (0.75 + Math.random() * 0.5), to, k: STAR, add: 0.1 }); } }

  update(dt, teles) { this.p.update(dt); this.arcs.update(dt); this.decals.sync(teles, dt); }
  clear() { this.p.live.length = 0; for (const a of this.arcs.list) a.q.visible = false; for (const m of this.decals.marks) m.q.visible = false; }
}
