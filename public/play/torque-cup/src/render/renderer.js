// WebGL2 繪圖器：影子 → 主畫面（MSAA、浮點）→ 接觸陰影 → 景深 → 輸出
import * as S from './shaders.js';
import { m4, v3 } from './math.js';
import { drawAtlas } from './atlas.js';

const STRIDE = 32;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('這個瀏覽器不支援 WebGL2');
    this.gl = gl;
    this.float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    this.scale = Math.min(window.devicePixelRatio || 1, 2);
    this.quality = 1; // 0 省電：不算接觸陰影與景深
    this.P = {
      mesh: this.prog(S.MESH_VS, S.MESH_FS), inst: this.prog(S.MESH_VS.replace('/*DEF*/', '#define INST\n'), S.MESH_FS),
      depth: this.prog(S.DEPTH_VS, S.DEPTH_FS), depthInst: this.prog(S.DEPTH_VS.replace('/*DEF*/', '#define INST\n'), S.DEPTH_FS),
      sky: this.prog(S.FULL_VS, S.SKY_FS), fx: this.prog(S.FX_VS, S.FX_FS), shell: this.prog(S.SHELL_VS, S.SHELL_FS),
      ao: this.prog(S.FULL_VS, S.AO_FS), aob: this.prog(S.FULL_VS, S.AOBLUR_FS), blur: this.prog(S.FULL_VS, S.BLUR_FS), post: this.prog(S.FULL_VS, S.POST_FS),
    };
    this.empty = gl.createVertexArray();
    this.shNear = this.shadowTarget(2048); this.shFar = this.shadowTarget(2048);
    this.atlas = this.atlasTexture();
    this.white = this.solid(255);
    this.targets = null; this.thumbT = null;
    this.initFx();
    this.identity = m4.ident();
  }

  // ---------- 基礎 ----------
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('著色器錯誤：' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('著色器連結錯誤：' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  }
  use(P, vals) {
    const gl = this.gl; gl.useProgram(P.p); this.cur = P;
    if (vals) this.set(vals);
  }
  set(vals) {
    const gl = this.gl, u = this.cur.u;
    for (const k in vals) {
      const e = u[k]; if (!e) continue; const v = vals[k], l = e[0];
      switch (e[1]) {
        case gl.FLOAT: gl.uniform1f(l, v); break; case gl.FLOAT_VEC2: gl.uniform2f(l, v[0], v[1]); break;
        case gl.FLOAT_VEC3: gl.uniform3f(l, v[0], v[1], v[2]); break; case gl.FLOAT_VEC4: gl.uniform4f(l, v[0], v[1], v[2], v[3]); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(l, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break;
        default: gl.uniform1i(l, v);
      }
    }
  }
  tex(unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); return unit; }

  mesh(g) {
    const gl = this.gl, n = g.p.length / 3, buf = new ArrayBuffer(n * STRIDE), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      for (let j = 0; j < 3; j++) { const v = g.p[i * 3 + j]; f[o / 4 + j] = v; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; b[o + 12 + j] = Math.round(g.n[i * 3 + j] * 127); }
      for (let j = 0; j < 4; j++) { u[o + 16 + j] = g.c[i * 4 + j]; u[o + 20 + j] = g.m[i * 4 + j]; }
      f[o / 4 + 6] = g.uv[i * 2]; f[o / 4 + 7] = g.uv[i * 2 + 1];
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    const at = (l, s, t, nz, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, t, nz, STRIDE, o); };
    at(0, 3, gl.FLOAT, false, 0); at(1, 4, gl.BYTE, true, 12); at(2, 4, gl.UNSIGNED_BYTE, true, 16); at(3, 4, gl.UNSIGNED_BYTE, true, 20); at(4, 2, gl.FLOAT, false, 24);
    const ib = gl.createBuffer(), idx = n > 65535 ? new Uint32Array(g.i) : new Uint16Array(g.i);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, n: g.i.length, type: n > 65535 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, lo, hi };
  }
  free(m) { const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }

  // list：[x,y,z,rotY, r,g,b,scale, phase,energy,0,0] × n
  instances(mesh, list) {
    const gl = this.gl, n = list.length / 12, vb = gl.createBuffer();
    gl.bindVertexArray(mesh.vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(5 + k); gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(5 + k, 1); }
    gl.bindVertexArray(null);
    return { mesh, count: n };
  }

  texture(w, h, fmt) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  fbo(t) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  solid(v) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([v, v, v, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t; }
  shadowTarget(size) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    return { t, f, size, m: m4.ident() };
  }
  atlasTexture() {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }

  makeTargets(w, h, samples) {
    const gl = this.gl, fmt = this.float ? gl.RGBA16F : gl.RGBA8, T = { w, h };
    T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    T.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.rc);
    T.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.rd);
    T.col = this.texture(w, h, fmt); T.fcol = this.fbo(T.col);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    T.hw = hw; T.hh = hh; T.qw = qw; T.qh = qh;
    T.ao = this.texture(hw, hh, gl.R8); T.fao = this.fbo(T.ao); T.ao2 = this.texture(hw, hh, gl.R8); T.fao2 = this.fbo(T.ao2);
    T.b1 = this.texture(qw, qh, fmt); T.fb1 = this.fbo(T.b1); T.b2 = this.texture(qw, qh, fmt); T.fb2 = this.fbo(T.b2);
    return T;
  }
  dropTargets(T) { const gl = this.gl; for (const f of [T.ms, T.fcol, T.fao, T.fao2, T.fb1, T.fb2]) gl.deleteFramebuffer(f); for (const r of [T.rc, T.rd]) gl.deleteRenderbuffer(r); for (const t of [T.col, T.ao, T.ao2, T.b1, T.b2]) gl.deleteTexture(t); }

  resize() {
    const c = this.canvas, w = Math.max(2, Math.round(c.clientWidth * this.scale)), h = Math.max(2, Math.round(c.clientHeight * this.scale));
    if (c.width !== w || c.height !== h || !this.targets) { c.width = w; c.height = h; if (this.targets) this.dropTargets(this.targets); this.targets = this.makeTargets(w, h, this.samples); }
  }

  // ---------- 一個畫面 ----------
  drawItems(items, onlyShadow, onlyStatic) {
    const gl = this.gl, P = this.cur, lm = P.u.uM[0], lt = P.u.uTint && P.u.uTint[0];
    for (const it of items) {
      if (it.hidden || (onlyShadow && it.noShadow) || (onlyStatic && !it.static)) continue;
      gl.uniformMatrix4fv(lm, false, it.m || this.identity);
      if (lt) { const t = it.tint; if (t) gl.uniform4f(lt, t[0], t[1], t[2], t[3]); else gl.uniform4f(lt, 0, 0, 0, 0); }
      gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.n, it.mesh.type, 0);
    }
  }
  drawInst(list) { const gl = this.gl; for (const s of list) { gl.uniformMatrix4fv(this.cur.u.uM[0], false, this.identity); if (this.cur.u.uTint) gl.uniform4f(this.cur.u.uTint[0], 0, 0, 0, 0); gl.bindVertexArray(s.mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, s.mesh.n, s.mesh.type, 0, s.count); } }

  shadowPass(sh, scene, center, radius, onlyStatic) {
    const gl = this.gl, sun = scene.env.sun, texel = (radius * 2) / sh.size;
    const view = m4.look(v3.add([0, 0, 0], v3.mul(sun, 60)), [0, 0, 0]);
    const c = m4.point(view, center); c[0] = Math.round(c[0] / texel) * texel; c[1] = Math.round(c[1] / texel) * texel;
    sh.m = m4.mul(m4.ortho(c[0] - radius, c[0] + radius, c[1] - radius, c[1] + radius, 1, 130), view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sh.f); gl.viewport(0, 0, sh.size, sh.size); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    this.use(this.P.depth, { uVP: sh.m, uTime: scene.time, uCheer: 0 }); this.drawItems(scene.items, true, onlyStatic);
    if (onlyStatic && scene.insts.length) { this.use(this.P.depthInst, { uVP: sh.m, uTime: scene.time, uCheer: 0 }); this.drawInst(scene.insts); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  world(scene, cam, T, thumb) {
    const gl = this.gl, E = scene.env, far = 140;
    const view = m4.look(cam.eye, cam.at), aspect = T.w / T.h, proj = m4.persp(cam.fov, aspect, 0.15, far);
    // 讓主角避開側欄：把畫面中心平移
    if (cam.shift) { proj[8] = -cam.shift[0]; proj[9] = -cam.shift[1]; }
    const vp = m4.mul(proj, view), tan = [Math.tan(cam.fov / 2) * aspect, Math.tan(cam.fov / 2)];
    this.vp = vp;
    const hasSh = !thumb;
    if (hasSh) {
      this.shadowPass(this.shNear, scene, cam.shadowAt || [0, 1, 0], cam.shadowR || 5, false);
      if (scene.farDirty !== false) { this.shadowPass(this.shFar, scene, [0, 0, -4], 34, true); scene.farDirty = false; }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, T.w, T.h);
    gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const envU = { uSun: E.sun, uSunCol: E.sunCol, uSkyTop: E.skyTop, uSkyHor: E.skyHor, uGround: E.ground, uStudio: E.studio || 0 };
    if (!thumb) {
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
      this.use(this.P.sky, { ...envU, uCam: new Float32Array([view[0], view[4], view[8], view[1], view[5], view[9], view[2], view[6], view[10]]), uTan: tan, uViewTop: E.viewTop || E.skyTop, uViewHor: E.viewHor || E.skyHor, uShift: cam.shift || [0, 0] });
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    }
    const u = { ...envU, uVP: vp, uEye: cam.eye, uTime: scene.time, uCheer: scene.cheer || 0, uFar: far, uFog: thumb ? 0 : E.fog || 0, uFogCol: E.fogCol || E.skyHor,
      uAtlas: this.tex(0, this.atlas), uSh: this.tex(1, this.shNear.t), uShFar: this.tex(2, this.shFar.t), uShM: this.shNear.m, uShFarM: this.shFar.m, uShPx: 1 / this.shNear.size, uHasSh: hasSh ? 1 : 0, uTint: [0, 0, 0, 0] };
    this.use(this.P.mesh, u); this.drawItems(scene.items);
    if (scene.insts && scene.insts.length) { this.use(this.P.inst, u); this.drawInst(scene.insts); }
    // 半透明
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    if (scene.shells && scene.shells.length) {
      this.use(this.P.shell, { uVP: vp, uEye: cam.eye, uTime: scene.time });
      for (const s of scene.shells) { this.set({ uM: s.m, uTint: s.color, uKind: s.kind || 0, uHit: s.hit || 0 }); gl.bindVertexArray(s.mesh.vao); gl.drawElements(gl.TRIANGLES, s.mesh.n, s.mesh.type, 0); }
    }
    if (scene.fx && scene.fx.count) this.drawFx(scene.fx, vp, cam, view);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fcol); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    return { tan, far };
  }
  full(target, w, h, P, vals) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); this.use(P, vals); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  aoPass(T, tan, far) {
    this.full(T.fao, T.hw, T.hh, this.P.ao, { uTex: this.tex(3, T.col), uTan: tan, uRes: [T.hw, T.hh], uFar: far });
    this.full(T.fao2, T.hw, T.hh, this.P.aob, { uTex: this.tex(3, T.ao), uRes: [T.hw, T.hh] });
  }

  render(scene, cam) {
    this.resize();
    const T = this.targets, { tan, far } = this.world(scene, cam, T, false), hi = this.quality > 0 && this.float;
    if (hi) {
      this.aoPass(T, tan, far);
      this.full(T.fb1, T.qw, T.qh, this.P.blur, { uTex: this.tex(3, T.col), uDir: [1.6 / T.qw, 0] });
      this.full(T.fb2, T.qw, T.qh, this.P.blur, { uTex: this.tex(3, T.b1), uDir: [0, 1.6 / T.qh] });
      this.full(T.fb1, T.qw, T.qh, this.P.blur, { uTex: this.tex(3, T.b2), uDir: [2.6 / T.qw, 0] });
      this.full(T.fb2, T.qw, T.qh, this.P.blur, { uTex: this.tex(3, T.b1), uDir: [0, 2.6 / T.qh] });
    }
    this.full(null, T.w, T.h, this.P.post, { uTex: this.tex(3, T.col), uAo: this.tex(4, hi ? T.ao2 : this.white), uBlur: this.tex(5, hi ? T.b2 : T.col), uFar: far, uRes: [T.w, T.h],
      uFocus: cam.focus || v3.len(v3.sub(cam.eye, cam.at)), uRange: cam.range || 4, uDof: hi ? cam.dof ?? 1 : 0, uExp: scene.env.exposure || 1, uSat: scene.env.sat || 1.1, uThumb: 0, uWhite: scene.white || 0 });
  }

  // 縮圖：把幾個節點畫成透明背景的小圖，回傳 canvas
  thumb(items, cam, env, size = 256) {
    const gl = this.gl, ss = size * 2;
    if (!this.thumbT || this.thumbT.w !== ss) { if (this.thumbT) { this.dropTargets(this.thumbT); gl.deleteFramebuffer(this.thumbF); gl.deleteTexture(this.thumbC); } this.thumbT = this.makeTargets(ss, ss, this.samples); this.thumbC = this.texture(ss, ss, gl.RGBA8); this.thumbF = this.fbo(this.thumbC); }
    const T = this.thumbT, { tan, far } = this.world({ env, items, insts: [], time: 0 }, cam, T, true);
    if (this.float) this.aoPass(T, tan, far);
    this.full(this.thumbF, ss, ss, this.P.post, { uTex: this.tex(3, T.col), uAo: this.tex(4, this.float ? T.ao2 : this.white), uBlur: this.tex(5, T.col), uFar: far, uRes: [ss, ss], uFocus: 1, uRange: 1, uDof: 0, uExp: env.exposure || 1, uSat: env.sat || 1.1, uThumb: 1, uWhite: 0 });
    const px = new Uint8Array(ss * ss * 4); gl.readPixels(0, 0, ss, ss, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const big = document.createElement('canvas'); big.width = big.height = ss;
    const c = big.getContext('2d'), img = c.createImageData(ss, ss);
    for (let y = 0; y < ss; y++) img.data.set(px.subarray((ss - 1 - y) * ss * 4, (ss - y) * ss * 4), y * ss * 4);
    c.putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = out.height = size; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, size, size);
    return out;
  }

  // ---------- 粒子 ----------
  initFx() {
    const gl = this.gl, N = 4096; this.fxData = new Float32Array(N * 16); this.fxVao = gl.createVertexArray(); this.fxBuf = gl.createBuffer();
    gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, this.fxData.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(k, 1); }
    gl.bindVertexArray(null);
  }
  drawFx(fx, vp, cam, view) {
    const gl = this.gl, n = fx.fill(this.fxData, cam.eye); if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxData, 0, n * 16);
    this.use(this.P.fx, { uVP: vp, uEye: cam.eye, uRight: [view[0], view[4], view[8]], uUp: [view[1], view[5], view[9]] });
    gl.bindVertexArray(this.fxVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  // 世界座標 → 畫面 CSS 座標
  toScreen(p) { const s = m4.project(this.vp, p), c = this.canvas; return [(s[0] * 0.5 + 0.5) * c.clientWidth, (0.5 - s[1] * 0.5) * c.clientHeight, s[2]]; }
}
