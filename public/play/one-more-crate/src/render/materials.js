// 全場共用的材質。一支標準材質加上自己的補丁：頂點材質參數、邊緣光、熱霾、沙暴、船艙屋頂的破洞、受擊閃白、溶解、遮擋淡出。
import * as THREE from './three.js';
import { setDetail } from './geo.js';

const blank = (r, g) => { const t = new THREE.DataTexture(new Uint8Array([r, g, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
/** 所有材質共用的 uniform，改一次全場生效。 */
export const U = {
  uTime: { value: 0 },
  uFocus: { value: new THREE.Vector3() },           // 玩家位置
  uFogCol: { value: new THREE.Color('#e9d3a8') },
  uFog: { value: new THREE.Vector3(18, 60, 0.5) },  // 熱霾：以玩家為中心的起點、終點、濃度
  uRimCol: { value: new THREE.Color('#cfe6ff') },
  uStorm: { value: new THREE.Vector4(99, 0, 0, 0) }, // 沙暴：前緣的 z、濃度、全場天色變黃的程度、玩家是否在裡面
  uStormCol: { value: new THREE.Color('#c98d4c') },
  uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, // 指向太陽
  uRoof: { value: blank(255, 0) },                  // 船艙屋頂：R 是陽光穿過破洞的地方、G 是地面反彈的光
  uRoofOn: { value: 0 },
  uClear: { value: 0 },                             // 看裝備時撥開擋住主角的東西
  uDetail: { value: null },
  uDetailN: { value: null },
  uWind: { value: new THREE.Vector3(1, 0.3, 0.5) },
};
/** 船艙屋頂的高度，和貼圖涵蓋的範圍：x -16…16、z -54…-112。 */
export const ROOF = { y: 4.2, x0: -16, w: 32, z0: -54, d: 58 };

export const GLSL_NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
`;

const COMMON_FRAG = /* glsl */`
uniform float uTime, uRoofOn; uniform vec3 uFocus, uFogCol, uRimCol, uStormCol, uSun, uFog; uniform vec4 uStorm; uniform sampler2D uRoof;
varying vec3 vWPos;
${GLSL_NOISE}
/** 站在這一點，陽光照得進來多少（x）、地面反彈的光有多少（y）、離開日光多深（z）。 */
vec3 roofAt(vec3 w){
  float k = uRoofOn * smoothstep(-53.2, -55.4, w.z) * smoothstep(13.9, 13.5, abs(w.x)) * smoothstep(-111.8, -111.2, w.z); if (k <= 0.) return vec3(1., 0., 0.);
  vec2 sh = uSun.xz/max(uSun.y,.2), a = w.xz + sh*(${ROOF.y.toFixed(1)}-w.y), b = w.xz + sh*${ROOF.y.toFixed(1)};
  float s = texture2D(uRoof, vec2((a.x+16.)/32., (-54.-a.y)/58.)).r, g = texture2D(uRoof, vec2((b.x+16.)/32., (-54.-b.y)/58.)).g;
  return vec3(mix(1., s, k), g*k, k);
}
/** 這一點被沙暴蓋住多少。玩家身邊永遠留一圈看得清楚。 */
float stormAt(vec3 w){
  if (uStorm.y <= 0.) return 0.;
  #ifdef LOWFI
  float n = .5 + .3*sin(w.x*.5 - uTime*1.7 + w.z*.2)*sin(w.z*.42 + uTime*2.1);
  #else
  float n = vn(w.xz*.16 + uTime*vec2(-.35,.9))*.6 + vn(w.xz*.42 + uTime*vec2(-1.1,2.3))*.4;
  #endif
  float d = w.z - uStorm.x + (n-.5)*7., near = smoothstep(2.5, 9.5, distance(w.xz, uFocus.xz));
  return uStorm.y * smoothstep(-8., 6., d) * mix(.26, .95, near) * (.72+.5*n);
}
vec3 atmosphere(vec3 c, vec3 w){
  float fd = distance(w.xz, uFocus.xz);
  c = mix(c, uFogCol, smoothstep(uFog.x, uFog.y, fd)*uFog.z);
  float s = clamp(stormAt(w), 0., 1.); if (s > 0.) c = mix(c, uStormCol*(.55+.75*vn(w.xz*.3 + w.y*.4 + uTime*vec2(-.9,2.6))), s);
  return c;
}
`;

const SUNNY = THREE.ShaderChunk.lights_fragment_begin.replace(/(RE_Direct\( directLight[^;]*;)(?![\s\S]*RE_Direct\( directLight)/, 'directLight.color *= roofK.x;\n$1');

let KIND = 'standard';
export const setMaterialTier = (tier) => { KIND = tier === 'low' ? 'lambert' : 'standard'; setDetail(tier !== 'low'); };
export const isLow = () => KIND === 'lambert';

/**
 * @param {{wind?:boolean, rim?:number, fade?:boolean, dyn?:boolean, ground?:string, double?:boolean, map?:any, alphaTest?:number, transparent?:boolean, plain?:boolean, vertex?:string, color?:string, flat?:boolean}} o
 * dyn：每個角色自己的閃白、溶解、染色；ground：地面著色片段
 */
export function uber(o = {}) {
  const base = KIND === 'lambert' ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const m = new base({
    color: o.color ?? 0xffffff, vertexColors: !o.plain, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    transparent: !!o.transparent, alphaTest: o.alphaTest ?? 0, map: o.map ?? null, flatShading: !!o.flat,
  });
  if (KIND !== 'lambert') { m.roughness = o.rough ?? 0.85; m.metalness = o.metal ?? 0; m.envMapIntensity = o.env ?? 0.55; }
  const own = { uFlash: { value: 0 }, uDissolve: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uRim: { value: o.rim ?? 0 }, uFlashCol: { value: new THREE.Color('#fff3da') }, ...(o.uniforms ?? {}) };
  m.userData.u = own;
  const d = [];
  if (KIND === 'lambert') d.push('#define LOWFI');
  if (!o.plain) d.push('#define A_MAT');
  if (o.wind) d.push('#define WIND');
  if (o.fade) d.push('#define OCCLUDE', `#define OCC ${(typeof o.fade === 'number' ? o.fade : 1).toFixed(2)}`, `#define OCC_MIN ${typeof o.fade === 'number' ? '.3' : '0.'}`); // fade 給數字時是遮擋圈的大小倍率，而且會留下淡淡的輪廓
  if (o.dyn) d.push('#define DYN');
  const defs = d.join('\n');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `${defs}\n#include <common>\n#ifdef A_MAT\nattribute vec3 aMat; varying vec3 vMat;\n#endif\nvarying vec3 vWPos; uniform float uTime; uniform vec3 uFocus, uWind;\n${o.vertexHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef A_MAT\nvMat = aMat;\n#endif\n${o.vertex ?? ''}`)
      .replace('#include <project_vertex>', /* glsl */`
        vec4 mvPosition = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 wp4 = modelMatrix * mvPosition;
        #ifdef WIND
          float bendK = clamp(position.y, 0., 3.) ;
          vec2 root = wp4.xz;
          float gust = sin(uTime*1.3 + root.x*.35 + root.y*.22) + .5*sin(uTime*2.7 + root.x*.9);
          wp4.xz += uWind.xy * (gust*.05 + .03) * uWind.z * bendK * bendK;
          vec2 away = wp4.xz - uFocus.xz; float ad = length(away);
          wp4.xz += (away/max(ad,.05)) * smoothstep(1.15, .1, ad) * .5 * min(bendK, 1.);
          wp4.y -= smoothstep(1.0, .1, ad) * .35 * min(bendK, 1.);
        #endif
        vWPos = wp4.xyz;
        mvPosition = viewMatrix * wp4;
        gl_Position = projectionMatrix * mvPosition;`);
    let f = sh.fragmentShader
      .replace('#include <common>', `${defs}\n#include <common>\n#ifdef A_MAT\nvarying vec3 vMat;\n#endif\nuniform float uFlash, uDissolve, uGlow, uClear, uRim; uniform vec3 uTint, uFlashCol;\n${COMMON_FRAG}\n${o.fragmentHead ?? ''}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        #ifdef OCCLUDE
        { vec3 ab = uFocus + vec3(0.,1.,0.) - cameraPosition; float tt = dot(vWPos-cameraPosition, ab)/dot(ab,ab);
          float dd = length(vWPos-cameraPosition-ab*tt);
          float keep = tt < .97 ? max(OCC_MIN, smoothstep(1.5*OCC, 3.4*OCC, dd)) : 1.; keep = max(keep, 1. - smoothstep(.7, 1.5, vWPos.y - uFocus.y)); // 腳下的地板永遠不算遮擋
          if (keep < ign(gl_FragCoord.xy)) discard; }
        #endif
        #ifdef WIND
        // 看裝備時，把鏡頭和主角之間的草撥開
        if (uClear > 0.) { vec3 ab = uFocus + vec3(0.,1.,0.) - cameraPosition; float tt = dot(vWPos-cameraPosition, ab)/dot(ab,ab); float dd = length(vWPos-cameraPosition-ab*tt); if (tt < 1.02 && smoothstep(1.3, 2.1, dd) < ign(gl_FragCoord.xy)*uClear) discard; }
        #endif
        #ifdef DYN
        diffuseColor.rgb *= uTint;
        float dz = 0.;
        if (uDissolve > 0.) { dz = vn(vWPos.xz*5. + vWPos.y*4.)*.65 + vn(vWPos.xy*13.)*.35; if (dz < uDissolve*1.08) discard; }
        #endif
        ${o.surface ?? ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef A_MAT\nroughnessFactor = vMat.x;\n#endif\n' + (o.roughCode ?? ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifdef A_MAT\nmetalnessFactor = vMat.y;\n#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.normalCode ?? ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef A_MAT\ntotalEmissiveRadiance += diffuseColor.rgb * vMat.z * uGlow;\n#endif\n' + (o.emissiveCode ?? ''))
      // 陽光只從破洞進來；其餘的地方靠環境光，靠近光斑的地方有地面反彈的暖光
      .replace('#include <lights_fragment_begin>', 'vec3 roofK = roofAt(vWPos);\n' + SUNNY)
      .replace('#include <lights_fragment_end>', 'irradiance *= 1.-roofK.z*.58; irradiance += vec3(1.,.86,.64)*roofK.y*1.9*(.55+.45*clamp(1.-vWPos.y*.25,0.,1.));\n#ifdef USE_ENVMAP\nradiance *= 1.-roofK.z*.6; iblIrradiance *= 1.-roofK.z*.58;\n#endif\n#include <lights_fragment_end>')
      .replace('#include <opaque_fragment>', /* glsl */`
        #ifdef A_MAT
        { float rv = 1.-clamp(dot(normalize(vViewPosition), normal), 0., 1.);
          vec3 upv = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
          outgoingLight += uRimCol * pow(rv, 2.6) * uRim * (.35+.65*clamp(dot(normal, upv)*.6+.5, 0., 1.)) * (1.-roofK.z*.55); }
        #endif
        outgoingLight = atmosphere(outgoingLight, vWPos);
        #ifdef DYN
        outgoingLight = mix(outgoingLight, uFlashCol*1.25, uFlash);
        if (uDissolve > 0.) { float ed = smoothstep(.16, 0., dz-uDissolve*1.08); outgoingLight = mix(outgoingLight, vec3(1.9,1.25,.62), ed); }
        #endif
        ${o.final ?? ''}
        #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  const key = `${KIND}|${defs}|${o.key ?? ''}`;
  m.customProgramCacheKey = () => key;
  return m;
}

/** 自己寫的著色器（特效、水、霧牆）也要能吃到同一組環境 uniform。 */
export function fxMaterial({ uniforms = {}, vertex, fragment, blending = THREE.NormalBlending, transparent = true, depthWrite = false, depthTest = true, side = THREE.DoubleSide, polygonOffset = false }) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: vertex, fragmentShader: fragment, transparent, depthWrite, depthTest, side, blending });
  if (blending === THREE.CustomBlending) { m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; }
  if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  return m;
}
export const ATMOS = COMMON_FRAG;

/** 可平鋪的細節貼圖：R 雲狀雜訊、G 裂紋、B 顆粒、A 大塊起伏。 */
export function makeDetail(size = 512) {
  const data = new Uint8Array(size * size * 4);
  const perm = new Float32Array(4096);
  let s = 1234567;
  for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; perm[i] = (s >>> 8) / 16777216; }
  const at = (x, y, p, o) => perm[((((y % p) + p) % p) * 73 + (((x % p) + p) % p) * 19 + o * 331 + p * 7) & 4095];
  const noise = (u, v, p, o) => {
    const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy, p, o), b = at(ix + 1, iy, p, o), c = at(ix, iy + 1, p, o), d = at(ix + 1, iy + 1, p, o);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const P = 14, cell = [];
  for (let k = 0; k < P * P; k++) cell.push([at(k % P, (k / P) | 0, P, 11), at(k % P, (k / P) | 0, P, 12)]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, q = (y * size + x) * 4;
    const f = noise(u, v, 8, 1) * 0.5 + noise(u, v, 16, 2) * 0.26 + noise(u, v, 32, 3) * 0.15 + noise(u, v, 64, 4) * 0.09;
    let d1 = 9, d2 = 9;
    const wx = u * P + (noise(u, v, 24, 7) - 0.5) * 0.7, wy = v * P + (noise(u, v, 24, 8) - 0.5) * 0.7, cx = Math.floor(wx), cy = Math.floor(wy);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = cell[((((cy + j) % P) + P) % P) * P + ((((cx + i) % P) + P) % P)];
      const dx = cx + i + c[0] - wx, dy = cy + j + c[1] - wy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    data[q] = f * 255; data[q + 1] = Math.min(1, (d2 - d1) * 2.6) * 255;
    data[q + 2] = (noise(u, v, 128, 5) * 0.6 + noise(u, v, 256, 6) * 0.4) * 255;
    data[q + 3] = (noise(u, v, 3, 9) * 0.6 + noise(u, v, 6, 10) * 0.4) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  U.uDetail.value = t;
  // 第二張存坡度：RG 是裂縫邊緣、BA 是雜訊起伏。比在著色器裡用螢幕微分乾淨，不會有鋸齒。
  const N = new Uint8Array(size * size * 4), sm = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const H1 = new Float32Array(size * size), H2 = new Float32Array(size * size);
  for (let k = 0; k < size * size; k++) { H1[k] = sm(0.03, 0.3, data[k * 4 + 1] / 255); H2[k] = (data[k * 4] / 255) * 0.75 + (data[k * 4 + 2] / 255) * 0.25; }
  const w = (v) => (v + size) % size, enc = (g) => Math.min(255, Math.max(0, 127.5 + g * 127.5)), K = size / 512;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const g = (H, ax, ay) => H[w(y + ay) * size + w(x + ax)] - H[w(y - ay) * size + w(x - ax)], q = (y * size + x) * 4;
    N[q] = enc(g(H1, 1, 0) * 2 * K); N[q + 1] = enc(g(H1, 0, 1) * 2 * K); N[q + 2] = enc(g(H2, 1, 0) * 7 * K); N[q + 3] = enc(g(H2, 0, 1) * 7 * K);
  }
  const tn = new THREE.DataTexture(N, size, size, THREE.RGBAFormat);
  tn.wrapS = tn.wrapT = THREE.RepeatWrapping; tn.magFilter = THREE.LinearFilter; tn.minFilter = THREE.LinearMipmapLinearFilter; tn.generateMipmaps = true; tn.anisotropy = 4; tn.needsUpdate = true;
  U.uDetailN.value = tn;
  return t;
}
