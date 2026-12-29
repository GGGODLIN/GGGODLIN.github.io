// 沙漠、船的地板、天空、遠方的沙暴牆。
import * as THREE from './three.js';
import { U, ROOF, fxMaterial, isLow, uber } from './materials.js';
import { FLOOR, floorTexture } from './decals.js';
import { BOUNDS } from '../game/map.js';

export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

/** 疏密不等的座標：中間 a…b 每格 step，往外越來越寬，直到 far。 */
function spread(a, b, step, far) { const out = []; for (let v = a; v <= b + 1e-6; v += step) out.push(v); let s = step; const lo = []; for (let v = a; v > a - far;) { s *= 1.34; v -= s; lo.unshift(v); } s = step; for (let v = b; v < b + far;) { s *= 1.34; v += s; out.push(v); } return [...lo, ...out]; }
function grid(xs, zs, h) {
  const W = xs.length, p = new Float32Array(W * zs.length * 3), i = []; let q = 0;
  for (const z of zs) for (const x of xs) { p[q++] = x; p[q++] = h(x, z); p[q++] = z; }
  for (let b = 0; b < zs.length - 1; b++) for (let a = 0; a < W - 1; a++) { const k = b * W + a; i.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(W * zs.length > 65535 ? new THREE.Uint32BufferAttribute(i, 1) : new THREE.Uint16BufferAttribute(i, 1)); g.computeVertexNormals();
  // 照著三角形內插的高度：遠處的格子很粗，直接用公式算的話車子會浮起來或陷下去
  const cell = (l, v) => { let a = 0, b = l.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (l[m] <= v) a = m; else b = m - 1; } return a; };
  g.userData.at = (x, z) => { const a = cell(xs, x), b = cell(zs, z), u = (x - xs[a]) / (xs[a + 1] - xs[a]), v = (z - zs[b]) / (zs[b + 1] - zs[b]), Y = (i, j) => p[(j * W + i) * 3 + 1]; return u + v <= 1 ? Y(a, b) + (Y(a + 1, b) - Y(a, b)) * u + (Y(a, b + 1) - Y(a, b)) * v : Y(a + 1, b + 1) + (Y(a, b + 1) - Y(a + 1, b + 1)) * (1 - u) + (Y(a + 1, b) - Y(a + 1, b + 1)) * (1 - v); };
  return g;
}
/** 沙丘的起伏：幾道斜斜的長波，加上尖一點的脊。 */
export const dune = (x, z) => { const a = Math.sin(x * 0.052 + z * 0.021 + 1.3) + Math.sin(x * 0.023 - z * 0.047 + 0.4), b = 1 - Math.abs(Math.sin(x * 0.034 + z * 0.061 + Math.sin(x * 0.02) * 1.4)); return a * 0.55 + b * b * 1.5; };

const SAND_HEAD = /* glsl */`uniform sampler2D uDetail, uDetailN, uAo; uniform vec4 uJeep; uniform vec3 uSandA, uSandB, uSandC; float gRip; vec2 gG;
float aoAt(vec2 w){ vec2 q = vec2((w.x-(${BOUNDS.x0.toFixed(1)}))/${(BOUNDS.x1 - BOUNDS.x0).toFixed(1)}, (w.y-(${BOUNDS.z0.toFixed(1)}))/${(BOUNDS.z1 - BOUNDS.z0).toFixed(1)}); return (q.x<0.||q.x>1.||q.y<0.||q.y>1.) ? 1. : texture2D(uAo, q).r; }`;
const SAND = /* glsl */`{
  vec2 w = vWPos.xz; vec4 a = texture2D(uDetail, w*.041), b = texture2D(uDetail, w*.19+.3), e = texture2D(uDetail, w*.009+.7);
  vec3 c = mix(uSandB, uSandA, smoothstep(.3,.66,e.r)); c = mix(c, uSandC, smoothstep(.42,.7,a.a)*.55); c *= .93+.14*b.r;
  float ph = dot(w, vec2(.42,.91))*5.2 + e.r*26. + a.r*7.; gRip = smoothstep(.35,.6,e.a*.5+a.a*.6); float r = sin(ph); c *= 1. - (.5-.5*r)*.085*gRip; gG = vec2(.42,.91)*cos(ph)*.42*gRip;
  c = mix(c, uSandB*.55, smoothstep(.83,.9,b.b)*.5);
  // 輪胎印：從西邊一路開到停車的地方
  vec2 q = w-uJeep.xy, f = uJeep.zw; float u = dot(q,f), v = dot(q,vec2(f.y,-f.x)) + max(0.,-u-1.)*max(0.,-u-1.)*.012; float tr = smoothstep(.22,.12,abs(abs(v)-.86)) * smoothstep(1.6,.4,u) * smoothstep(-34.,-8.,u); c *= 1.-tr*(.17+.10*step(.5,fract(u*2.6)));
  c *= mix(.52, 1., smoothstep(0.,.34,aoAt(w)));
  // 沙子從破口漫上甲板，邊緣不整齊
  if (w.y < -19.4 && abs(w.x) < 13.55) { if (a.r*.45 + b.r*.35 + e.r*.2 < .20 + (-19.4-w.y)*.13) discard; }
  diffuseColor.rgb = c; }`;

/** 沙地。height 決定起伏；能走的地方一律是平的。 */
export function makeDesert({ height, ao, jeep = [0, 900, 0, 1], x = [-30, 30], z = [-118, 26], far = 230 }) {
  const step = isLow() ? 2.2 : 1.1, geo = grid(spread(x[0], x[1], step, far), spread(z[0], z[1], step, far), height);
  const mat = uber({ plain: true, key: 'sand', rough: 0.97, env: 0.2, uniforms: { uAo: { value: ao }, uJeep: { value: new THREE.Vector4(...jeep) }, uSandA: { value: new THREE.Color('#f0bd74') }, uSandB: { value: new THREE.Color('#dd9a50') }, uSandC: { value: new THREE.Color('#fbdca2') } }, fragmentHead: SAND_HEAD, surface: SAND, normalCode: '{ vec2 dn=texture2D(uDetailN, vWPos.xz*.19).ba*2.-1.; normal = normalize(normal + (viewMatrix*vec4(gG.x+dn.x*.5,0.,gG.y+dn.y*.5,0.)).xyz); }' });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.frustumCulled = false; return m;
}

/** 牆角與貨櫃腳邊的陰影：直接用找路的格網距離，不必另外算。 */
export function aoTexture(map) {
  const n = map.nav, d = new Uint8Array(n.w * n.h * 4);
  for (let j = 0; j < n.h; j++) for (let i = 0; i < n.w; i++) {
    const k = j * n.w + i, x = BOUNDS.x0 + (i + 0.5) * 0.5, z = BOUNDS.z0 + (j + 0.5) * 0.5; let v = -n.cell[k];
    if (z > -20.6 && v < 2.4 && Math.abs(-map.areaDist(x, z) - v) < 1e-4) v = 2.4; // 沙地的邊界不是牆，不要壓暗
    for (const c of map.crates) v = Math.min(v, Math.hypot(c.x - x, c.z - z) - 0.5); d[k * 4] = Math.max(0, Math.min(1, v / 2.4)) * 255; d[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n.w, n.h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** 船艙屋頂的破洞。陽光斜斜照進來，所以洞的位置要沿著太陽的方向推回去，光斑才會落在該在的地方。 */
export function roofTexture(map) {
  const W = 256, H = 464, d = new Uint8Array(W * H * 4), S = U.uSun.value, sx = (S.x / S.y) * ROOF.y, sz = (S.z / S.y) * ROOF.y;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ROOF.x0 + ((i + 0.5) / W) * ROOF.w, z = ROOF.z0 - ((j + 0.5) / H) * ROOF.d; let s = 0, b = 0;
    for (const h of map.holes) {
      const dx = x - h.x - sx, dz = z - h.z - sz, l = Math.hypot(dx, dz); if (l > h.r * 4 + 1) continue; const a = Math.atan2(dx, dz), r = h.r * (0.82 + 0.13 * Math.sin(a * 3 + h.seed) + 0.09 * Math.sin(a * 5 + h.seed * 2.3) + 0.06 * Math.sin(a * 11 + h.seed * 3.1));
      s = Math.max(s, ss(r + 0.1, r - 0.1, l)); b += Math.exp(-((l / (h.r * 1.9 + 0.5)) ** 2)) * Math.min(1.1, 0.35 + h.r * 0.32);
    }
    const k = (j * W + i) * 4; d[k] = s * 255; d[k + 1] = Math.min(1, b) * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const DECK = /* glsl */`{
  vec2 w = vWPos.xz; vec4 a = texture2D(uDetail, w*.052), b = texture2D(uDetail, w*.31+.2), e = texture2D(uDetail, w*.013+.1); float ao = aoAt(w), deck = smoothstep(-55.,-54.,w.y);
  vec3 c = texture2D(uFloor, vec2((w.x-(${FLOOR.x0.toFixed(1)}))/${FLOOR.w.toFixed(1)}, 1.-(${FLOOR.z0.toFixed(1)}-w.y)/${FLOOR.d.toFixed(1)})).rgb;
  float rust = smoothstep(.60,.72, a.r*.62+b.r*.34+e.a*.16); gRust = rust; c = mix(c, vec3(.33,.12,.05)*(.7+.7*b.r), rust*.72); c *= .88+.24*b.r;
  // 風把沙子帶上甲板：破口附近最多，牆角也會堆
  float s = deck*(smoothstep(-21.,-38.,w.y)*-.34 + .30) + deck*smoothstep(.4,.0,ao)*.20 + smoothstep(-21.5,-19.8,w.y)*.7 + .10*deck; gSand = smoothstep(.62,.78, s + a.a*.38 + b.r*.22); c = mix(c, mix(uSandB, uSandA, .62+.38*b.r), gSand);
  c *= mix(.34, 1., smoothstep(0.,.36,ao)); diffuseColor.rgb = c; }`;
export function makeFloor(map, ao) {
  const geo = grid([-13.4, 13.4], [-111.4, -19.72].flatMap((z, i) => (i ? [z] : Array.from({ length: 12 }, (_, k) => z + k * 7.6))), () => 0), tex = floorTexture(map);
  const mat = uber({ plain: true, key: 'deck', rough: 0.7, env: 0.5, uniforms: { uAo: { value: ao }, uFloor: { value: tex }, uJeep: { value: new THREE.Vector4() }, uSandA: { value: new THREE.Color('#f0bd74') }, uSandB: { value: new THREE.Color('#dd9a50') }, uSandC: { value: new THREE.Color('#fbdca2') } }, fragmentHead: `${SAND_HEAD}\nuniform sampler2D uFloor; float gSand, gRust;`, surface: DECK, roughCode: 'roughnessFactor = mix(mix(.62,.92,gRust), .97, gSand);', normalCode: '{ vec2 dn=texture2D(uDetailN, vWPos.xz*.31).ba*2.-1.; normal = normalize(normal + (viewMatrix*vec4(dn.x,0.,dn.y,0.)).xyz*(.22+.5*gSand+.3*gRust)); }' });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.userData.tex = tex; return m;
}

// ───────────── 天空 ─────────────
export class Sky {
  constructor() {
    this.bank = new THREE.Vector4(-1.9, 1.15, 0.2, 1); // 沙暴牆：方位（0 是北、往東為正）、半寬、高度、濃度
    this.u = { uBank: { value: this.bank }, uTop: { value: new THREE.Color('#0a55b4') }, uMid: { value: new THREE.Color('#3aa0ec') }, uLow: { value: new THREE.Color('#f7e3b9') }, uDust: { value: 0 } };
    const m = fxMaterial({ uniforms: this.u, transparent: false, depthWrite: false, side: THREE.BackSide,
      vertex: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }',
      fragment: `varying vec3 vD; uniform float uTime,uDust; uniform vec3 uTop,uMid,uLow,uSun,uStormCol; uniform vec4 uBank;
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.7); a*=.5; } return s; }
        void main(){ vec3 d=normalize(vD), S=normalize(uSun); float h=d.y; vec3 c=mix(uLow,uMid,pow(clamp((h+.005)/.17,0.,1.),.62)); c=mix(c,uTop,smoothstep(.10,.70,h));
          float sd=max(dot(d,S),0.); c+=vec3(1.,.93,.75)*(pow(sd,900.)*22.+pow(sd,60.)*.35+pow(sd,8.)*.12);
          vec2 q=d.xz/(max(h,0.)+.16); float n=fbm(q*1.15+vec2(uTime*.006,3.)), n2=fbm(q*1.15+vec2(uTime*.006,3.)+S.xz*.16), cl=smoothstep(.54,.70,n)*smoothstep(.03,.17,h); c=mix(c, mix(vec3(.62,.74,.90),vec3(1.12,1.10,1.06),smoothstep(-.02,.13,n-n2+.055)), cl*.95);
          float az=atan(d.x,-d.z), da=abs(atan(sin(az-uBank.x),cos(az-uBank.x))); vec2 bp=vec2(az*5.,h*9.); float w1=fbm(bp*.7+vec2(uTime*.03,-uTime*.05)), top=uBank.z*pow(max(0.,1.-pow(da/uBank.y,2.4)),.7)*(.62+.72*w1);
          float b=smoothstep(top+.014,top-.02,h)*step(.001,uBank.z)*uBank.w, bn=fbm(bp*1.7+w1*2.6+vec2(uTime*.05,-uTime*.09)), bs=fbm(bp*1.7+w1*2.6+vec2(uTime*.05,-uTime*.09)+vec2(.22,.30)); float k=clamp((h+.02)/max(top,.02),0.,1.);
          vec3 sc=uStormCol*(.42+.62*k+1.5*(bn-bs)+.35*bn); c=mix(c,sc,b*mix(.98,.90,k)); c=mix(c,uStormCol*(.8+.3*n),uDust); gl_FragColor=vec4(c,1.); }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
}

/** 沙暴的前緣：貼著地面滾過來的幾層沙幕。 */
export class Curtain {
  constructor() {
    this.group = new THREE.Group(); this.u = { uK: { value: 0 } };
    const mat = (seed) => fxMaterial({ uniforms: { ...this.u, uSeed: { value: seed } }, vertex: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragment: `varying vec2 vQ; varying vec3 vW; uniform float uTime,uK,uSeed; uniform vec3 uStormCol,uFocus; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vec2(vW.x*.26+uSeed*7., vW.y*.36-uTime*.55); float n=vn(p+vec2(uTime*.25,0.))*.55+vn(p*2.3+vec2(-uTime*.5,uSeed))*.3+vn(p*5.1)*.15; float top=.34+.62*vn(vec2(vW.x*.17+uSeed*3.+uTime*.12,uSeed)); float a=smoothstep(top,top-.42,vQ.y+(n-.5)*.4)*smoothstep(.02,.42,vQ.y); a*=.35+.75*n; a*=uK*mix(.25,1.,smoothstep(2.,8.,distance(vW.xz,uFocus.xz))); vec3 c=uStormCol*(.66+.75*n*vQ.y+.2*vQ.y); gl_FragColor=vec4(c*a,a); }`, blending: THREE.CustomBlending });
    this.layers = [[-5, 1.9], [-2.4, 3.2], [0, 4.6], [2.1, 6.2], [4.6, 8.2], [7.6, 10.4]].map(([dz, h], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(96, h), mat(i + 1)); m.position.set(0, h / 2 - 0.3, dz); m.renderOrder = 6 - i; m.frustumCulled = false; this.group.add(m); return m; }); this.group.visible = false;
  }
  set(z, k) { this.group.visible = k > 0.01; this.group.position.z = z; this.u.uK.value = k; }
}
