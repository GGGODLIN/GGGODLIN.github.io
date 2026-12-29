// WebGL 輸出：HDR 畫面 → 泛光 → 調色輸出。附自動降畫質。
import * as THREE from './three.js';
import { makeDetail, setMaterialTier } from './materials.js';

const FULL = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const TIERS = {
  high: { pixels: 3.4e6, dpr: 2, msaa: 4, sun: 2048, bloom: 6, detail: 1, lights: 3 },
  mid: { pixels: 1.9e6, dpr: 1.5, msaa: 4, sun: 1024, bloom: 5, detail: 0.6, lights: 2 },
  low: { pixels: 3.2e5, dpr: 1, msaa: 0, sun: 0, bloom: 4, detail: 0.3, lights: 0 },
};

export function detectTier(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (/intel|uhd|iris|mali|adreno [1-5]/i.test(name)) return 'mid';
  return 'high';
}

export class Engine {
  constructor(canvas, wanted = 'auto') {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;
    r.debug.checkShaderErrors = /[?&]dev/.test(location.search); // 檢查錯誤會強迫等編譯完成，正式遊玩時關掉
    this.auto = wanted === 'auto';
    this.tier = this.auto ? detectTier(r.getContext()) : wanted;
    this.software = detectTier(r.getContext()) === 'low';
    this.cfg = TIERS[this.tier];
    setMaterialTier(this.tier);
    r.shadowMap.enabled = this.cfg.sun > 0;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    makeDetail(this.tier === 'low' ? 256 : 512);
    this.scale = 1; this.acc = 0; this.frames = 0; this.slow = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.ortho = new THREE.Camera();
    this.post = new THREE.Scene(); this.post.add(this.quad);
    this.makeMaterials();
    this.grade = this.comp.uniforms;
    this.resize();
  }

  makeMaterials() {
    const mk = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 s(vec2 o){ vec3 c = texture2D(t, vUv+o*px).rgb; return (c.r>=0.&&c.g>=0.&&c.b>=0.) ? min(c, vec3(40.)) : vec3(0.); } // 無效值不能進泛光，否則會擴散成黑塊
      float k(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))*first); }
      void main(){
        vec3 a=s(vec2(-1,-1)), b=s(vec2(1,-1)), c=s(vec2(-1,1)), d=s(vec2(1,1)), e=s(vec2(0));
        vec3 f=s(vec2(-2,0)), g=s(vec2(2,0)), h=s(vec2(0,-2)), i=s(vec2(0,2));
        float wa=k(a),wb=k(b),wc=k(c),wd=k(d),we=k(e)*1.4,wf=k(f)*.5,wg=k(g)*.5,wh=k(h)*.5,wi=k(i)*.5;
        vec3 o=(a*wa+b*wb+c*wc+d*wd+e*we+f*wf+g*wg+h*wh+i*wi)/(wa+wb+wc+wd+we+wf+wg+wh+wi);
        gl_FragColor=vec4(o,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mk(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float amount; varying vec2 vUv;
      void main(){ vec3 c=texture2D(t,vUv).rgb*4.;
        c+=(texture2D(t,vUv+px*vec2(1,0)).rgb+texture2D(t,vUv+px*vec2(-1,0)).rgb+texture2D(t,vUv+px*vec2(0,1)).rgb+texture2D(t,vUv+px*vec2(0,-1)).rgb)*2.;
        c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb;
        gl_FragColor=vec4(c/16.*amount,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, amount: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.comp = mk(/* glsl */`#define MIPS ${this.cfg.bloom}.
      uniform sampler2D tHdr, tBloom; uniform float uBloom, uExposure, uVignette, uHurt, uFade, uFlash, uTime, uSat, uContrast, uIris, uSand, uGust; uniform vec2 uRes, uIrisAt;
      uniform vec3 uLift, uGain, uFadeCol, uFlashCol, uSandCol; varying vec2 vUv;
      // 壓住高光但不改變中間調的顏色，貨櫃和天空才會是原本的鮮豔
      vec3 tone(vec3 c){ const float S=.72; float x=min(c.r,min(c.g,c.b)), o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<S) return c;
        float d=1.-S, np=1.-d*d/(p+d-S); c*=np/p; return mix(c,vec3(np),1.-1./(.17*(p-np)+1.)); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 uv=vUv, as=vec2(uRes.x/uRes.y,1.);
        vec3 c=texture2D(tHdr,uv).rgb;
        c=mix(c, texture2D(tBloom,uv).rgb/MIPS, uBloom);
        c*=uExposure;
        float d=length((uv-.5)*as*vec2(.72,1.));
        if(uSand>0.){ // 人在沙暴裡：整片畫面吹過一道一道的沙，中間留得比較清楚
          vec2 q=(uv-.5)*as; q=vec2(q.x*.96+q.y*.28, q.y*.96-q.x*.28);
          float n=vn(vec2(q.x*2.2-uTime*3.1, q.y*9.+uTime*.4))*.55+vn(vec2(q.x*6.-uTime*7.5, q.y*26.))*.45;
          c=mix(c, uSandCol*(.55+.6*n), uSand*clamp(smoothstep(.12,.85,d)*.75+(n-.45)*.55+.06,0.,.92)); }
        if(uGust>0.){ // 沙暴在畫面外快到了：沙從畫面下緣（吉普車那一頭）一陣一陣滾上來
          vec2 q=(uv-.5)*as; q+=.3*vec2(vn(q*3.1+vec2(uTime*.3,-uTime*.9)), vn(q*2.7+vec2(7.-uTime*.4,-uTime*1.1)))-.15; float n=vn(vec2(q.x*2.6+uTime*.35, q.y*3.2-uTime*1.5))*.5+vn(vec2(q.x*7.-uTime*.5, q.y*8.-uTime*3.4))*.32+vn(vec2(q.x*17., q.y*19.-uTime*6.))*.18;
          c=mix(c, uSandCol*(.62+.62*n), clamp(uGust*1.25*smoothstep(.2+.42*uGust, -.04, uv.y-(n-.5)*.42)*(.6+.75*n),0.,.94)); }
        c*=1.-uVignette*smoothstep(.34,1.05,d);
        c=tone(c);
        c=pow(max(c,vec3(0.)),vec3(1./2.2));
        c=(c-.5)*uContrast+.5;
        float lum=dot(c,vec3(.299,.587,.114));
        c=mix(vec3(lum),c,uSat);
        c=c*uGain+uLift*(1.-c);
        c=mix(c, vec3(.72,.04,.05)*(.35+lum*.8), uHurt*smoothstep(.25,.85,d));
        c=mix(c,uFlashCol,uFlash);
        if(uIris<1.5){ float r=length((uv-uIrisAt)*as); c=mix(c,uFadeCol,smoothstep(uIris,uIris+.12,r)); }
        c=mix(c,uFadeCol,uFade);
        c+=(ign(gl_FragCoord.xy+fract(uTime)*61.)-.5)/200.;
        gl_FragColor=vec4(c,1.); }`, {
      tHdr: { value: null }, tBloom: { value: null }, uBloom: { value: 0.1 }, uExposure: { value: 1 }, uVignette: { value: 0.22 }, uHurt: { value: 0 },
      uFade: { value: 0 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 0.96, 0.86) }, uTime: { value: 0 }, uSat: { value: 1.1 }, uContrast: { value: 1.05 }, uIris: { value: 2 }, uIrisAt: { value: new THREE.Vector2(0.5, 0.5) },
      uRes: { value: new THREE.Vector2(1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uFadeCol: { value: new THREE.Color('#f3e2bf') },
      uSand: { value: 0 }, uGust: { value: 0 }, uSandCol: { value: new THREE.Color('#c98d4c') },
    });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.width = w; this.height = h;
    const cap = Math.sqrt(this.cfg.pixels / (w * h));
    const dpr = Math.max(0.3, Math.min(window.devicePixelRatio || 1, this.cfg.dpr, cap) * this.scale);
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr));
    this.hdr?.dispose(); this.mips?.forEach((m) => m.dispose());
    this.hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.cfg.msaa, depthBuffer: true });
    this.mips = [];
    for (let i = 0, a = W, b = H; i < this.cfg.bloom; i++) {
      a = Math.max(2, a >> 1); b = Math.max(2, b >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false }));
    }
    this.comp.uniforms.uRes.value.set(W, H);
  }

  /** 先把著色器編好。瀏覽器支援時會在背景平行編譯，畫面不會卡住。 */
  async prepare(scene, camera) {
    const r = this.renderer, jobs = [r.compileAsync(scene, camera)];
    for (const m of [this.down, this.up, this.comp]) { this.quad.material = m; jobs.push(r.compileAsync(this.post, this.ortho)); }
    await Promise.all(jobs);
  }

  pass(mat, target, clear = true) {
    this.quad.material = mat;
    this.renderer.autoClear = clear;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.post, this.ortho);
    this.renderer.autoClear = true;
  }

  render(scene, camera, time) {
    const r = this.renderer;
    r.info.reset();
    r.setRenderTarget(this.hdr);
    r.render(scene, camera);
    const n = this.mips.length;
    let src = this.hdr;
    this.mips.forEach((m, i) => {
      this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i === 0 ? 1 : 0;
      this.pass(this.down, m); src = m;
    });
    for (let i = n - 1; i > 0; i--) {
      const a = this.mips[i], b = this.mips[i - 1];
      this.up.uniforms.t.value = a.texture; this.up.uniforms.px.value.set(1 / a.width, 1 / a.height); this.up.uniforms.amount.value = 1;
      this.pass(this.up, b, false);
    }
    const u = this.comp.uniforms;
    u.tHdr.value = this.hdr.texture; u.tBloom.value = this.mips[0].texture; u.uTime.value = time;
    this.pass(this.comp, null);
  }

  /** 連續太慢就先降解析度。固定畫質時不動。 */
  watch(dt) {
    if (!this.auto || dt > 0.5) return;
    this.acc += dt; this.frames++;
    if (this.acc < 1.6) return;
    const avg = this.acc / this.frames;
    this.fps = 1 / avg; this.acc = 0; this.frames = 0;
    const min = this.tier === 'low' ? 0.82 : 0.6;
    if (avg > 1 / 44 && this.scale > min) { if (++this.slow >= 2) { this.slow = 0; this.scale = Math.max(min, this.scale * 0.84); this.resize(); } } else this.slow = 0;
  }
}
