// 著色器。風格：大白天的塗裝玩具——乾淨的日光、柔和的明暗交界、清楚的反光。
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;

const MESH_IN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aMisc; layout(location=4) in vec2 aUv;
#ifdef INST
layout(location=5) in vec4 iPos; layout(location=6) in vec4 iCol; layout(location=7) in vec4 iAni;
#endif
uniform mat4 uVP, uM; uniform float uTime, uCheer;
vec3 place(out vec3 n){
  vec3 p = aPos; n = aNrm.xyz;
#ifdef INST
  float hop = max(0., sin(uTime*(5.+iAni.y*2.)+iAni.x*6.28))*(.02+uCheer*.32)*iAni.y;
  float sw = sin(uTime*(2.+iAni.y)+iAni.x*9.)*(.04+uCheer*.12);
  p.xy = mat2(cos(sw),sin(sw),-sin(sw),cos(sw))*p.xy; p.y += hop;
  p *= iCol.a; float c=cos(iPos.w), s=sin(iPos.w);
  mat3 r = mat3(c,0.,-s, 0.,1.,0., s,0.,c); p = r*p + iPos.xyz; n = r*n;
#endif
  vec4 w = uM*vec4(p,1.); n = mat3(uM)*n;
  float k = aMisc.y;
  if(k>0.){ float a=uTime*3.2+w.x*1.7+w.z*1.3; w.xyz += vec3(sin(a)*.05, cos(a*1.3)*.04, sin(a*.9+1.)*.16)*k; n = normalize(n+vec3(0.,0.,cos(a)*.35*k)); }
  return w.xyz;
}`;

export const MESH_VS = HEAD + '/*DEF*/' + MESH_IN + `
out vec3 vW, vN; out vec4 vCol, vMisc; out vec2 vUv; out float vTintK;
void main(){
  vec3 n; vec3 w = place(n); vW = w; vN = n; vCol = aCol; vMisc = aMisc; vUv = aUv; vTintK = 0.;
#ifdef INST
  if(aCol.r>.99 && aCol.g<.01 && aCol.b>.99) vCol.rgb = iCol.rgb;
#endif
  gl_Position = uVP*vec4(w,1.);
}`;

export const DEPTH_VS = HEAD + '/*DEF*/' + MESH_IN + 'void main(){ vec3 n; gl_Position = uVP*vec4(place(n),1.); }';
export const DEPTH_FS = HEAD + 'void main(){}';

const SKY_FN = `
uniform vec3 uSun, uSunCol, uSkyTop, uSkyHor, uGround; uniform float uStudio;
vec3 skyCol(vec3 r){ return mix(uSkyHor, uSkyTop, pow(smoothstep(-.02,.75,r.y),.8)); }
vec3 envCol(vec3 r, float rough){
  vec3 c = mix(uGround, skyCol(r), smoothstep(-.1-rough*.5,.1+rough*.5,r.y));
  c += uSunCol*pow(max(dot(r,uSun),0.), mix(260.,10.,rough))*mix(1.6,.18,rough);
  if(uStudio>0.){ // 工坊天窗的反光：一整排大窗格
    vec2 q = r.xz/max(r.y,.08); vec2 g = vec2(q.x*.9+.2, q.y*1.1-.25);
    float win = smoothstep(1.25,1.1,abs(g.x))*smoothstep(.7,.55,abs(g.y))*smoothstep(.05,.2,r.y);
    float bar = smoothstep(.03,.07,abs(fract(g.x*1.2+.5)-.5));
    c += vec3(1.,1.,.98)*win*bar*uStudio*(1.-rough*.9);
  }
  return c;
}`;

export const MESH_FS = HEAD + SKY_FN + `
in vec3 vW, vN; in vec4 vCol, vMisc; in vec2 vUv;
uniform vec3 uEye; uniform vec4 uTint; uniform float uFar, uFog; uniform vec3 uFogCol;
uniform sampler2D uAtlas; uniform sampler2DShadow uSh, uShFar; uniform mat4 uShM, uShFarM; uniform float uShPx, uHasSh;
out vec4 o;
vec3 lin(vec3 c){ return c*c*(c*.305306011+.682171111)+c*.012522878; }
float tap(sampler2DShadow s, vec3 c, float px){
  float a=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) a += texture(s, vec3(c.xy+vec2(x,y)*px*1.35, c.z)); return a/9.;
}
float shadow(vec3 w, vec3 n){
  if(uHasSh<.5) return 1.;
  vec3 c = (uShM*vec4(w+n*.03,1.)).xyz*.5+.5;
  if(all(greaterThan(c.xy,vec2(.01)))&&all(lessThan(c.xy,vec2(.99)))&&c.z<1.) return tap(uSh, vec3(c.xy,c.z-.0012), uShPx);
  c = (uShFarM*vec4(w+n*.15,1.)).xyz*.5+.5;
  if(all(greaterThan(c.xy,vec2(.01)))&&all(lessThan(c.xy,vec2(.99)))&&c.z<1.) return tap(uShFar, vec3(c.xy,c.z-.0025), uShPx);
  return 1.;
}
void main(){
  vec3 V = normalize(uEye-vW), N = normalize(vN);
  if(vMisc.y>.001 && dot(N,V)<0.) N=-N;
  vec3 alb = lin(vCol.rgb); float gloss = vMisc.x, metal = vCol.a;
  if(vMisc.z>.5){ vec4 t = texture(uAtlas, vUv); alb = mix(alb, lin(t.rgb/max(t.a,.001)), t.a); }
  float D = length(uEye-vW), nl = dot(N,uSun), sh = shadow(vW,N);
  float dif = smoothstep(-.08,.72,nl)*mix(1.,sh,smoothstep(-.1,.15,nl));
  vec3 amb = mix(uGround*.8, mix(uSkyHor,uSkyTop,.35), N.y*.5+.5)*.66;
  float nv = max(dot(N,V),0.), f = pow(1.-nv,4.), rough = 1.-gloss;
  vec3 env = envCol(reflect(-V,N), rough);
  vec3 H = normalize(V+uSun); float sp = pow(max(dot(N,H),0.), mix(8.,320.,gloss*gloss))*gloss*gloss*2.2*sh*step(0.,nl);
  vec3 c1 = alb*(uSunCol*dif+amb) + env*(.025+.42*f)*gloss + uSunCol*sp + alb*uSkyHor*f*.25;
  vec3 c2 = alb*env*1.12 + alb*(uSunCol*dif*.35+amb*.25) + uSunCol*sp*alb*1.6;
  vec3 c = mix(c1,c2,metal);
  c = mix(c, alb*1.05, vMisc.w);
  c = mix(c, uTint.rgb, uTint.a);
  c = mix(c, uFogCol, (1.-exp(-D*uFog))*.85);
  o = vec4(c, min(dot(vW-uEye, vW-uEye)>0. ? D/uFar : 1., .999));
}`;

const FULL_VS = HEAD + 'out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,1.,1.); }';
export { FULL_VS };

export const SKY_FS = HEAD + SKY_FN + `
in vec2 vUv; uniform mat3 uCam; uniform vec2 uTan; out vec4 o;
uniform vec3 uViewTop, uViewHor; uniform vec2 uShift;
void main(){
  vec3 r = normalize(uCam*vec3((vUv*2.-1.-uShift)*uTan,-1.)); vec3 c = mix(uViewHor, uViewTop, pow(smoothstep(-.02,.62,r.y),.75));
  float s = max(dot(r,uSun),0.); c += uSunCol*(pow(s,900.)*3.+pow(s,24.)*.10);
  o = vec4(c,1.);
}`;

// 粒子：0 煙團 1 圓珠 2 火花 3 紙片 4 星 5 圈 6 液滴 7 電 8 雪花 9 熱氣 10 加號 11 叉 12 撞擊星
export const FX_VS = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aV; layout(location=2) in vec4 aC; layout(location=3) in vec4 aT;
uniform mat4 uVP; uniform vec3 uEye, uRight, uUp; out vec2 q; out vec4 c; out vec4 t;
void main(){
  vec2 k = vec2(float(gl_VertexID&1), float((gl_VertexID>>1)&1))*2.-1.; q=k; c=aC; t=aT;
  vec3 p = aP.xyz, r=uRight, u=uUp; float s=aP.w;
  if(aT.x==2.||aT.x==7.){ vec3 d=aV.xyz; float L=length(d); d/=max(L,1e-5); vec3 e=normalize(uEye-p); u=d*(aT.x==7.?L/s:max(1.,L*aT.y)); r=normalize(cross(d,e)); }
  else { float a=aT.z, ca=cos(a), sa=sin(a); vec3 r2=r*ca+u*sa; u=u*ca-r*sa; r=r2; if(aT.x==3.) u*=cos(aT.w); }
  gl_Position = uVP*vec4(p+(r*k.x+u*k.y)*s,1.);
}`;
export const FX_FS = HEAD + `
in vec2 q; in vec4 c; in vec4 t; out vec4 o;
vec3 lin(vec3 c){ return c*c*(c*.305306011+.682171111)+c*.012522878; }
float star(vec2 p){ float a=atan(p.x,p.y), n=6.2832/5., k=abs(mod(a+n*.5,n)-n*.5); float r=length(p); return r*cos(k)*1.+r*sin(k)*.75; }
void main(){
  float d=length(q), a=0.; vec3 col=lin(c.rgb); float w=fwidth(d)*1.5; int k=int(t.x+.5);
  if(k==0){ a=smoothstep(1.,1.-w,d); col*=mix(.72,1.08,smoothstep(-.7,.6,q.y-q.x*.4)); }
  else if(k==1){ a=smoothstep(1.,1.-w,d); col=col*mix(.6,1.1,smoothstep(-.8,.8,q.y-q.x*.3))+smoothstep(.35,.2,length(q-vec2(-.3,.4)))*.7; }
  else if(k==2){ a=smoothstep(1.,.2,abs(q.x))*smoothstep(1.,.3,abs(q.y)); col*=1.9; }
  else if(k==3){ a=1.; col*=.75+.35*abs(cos(t.w)); }
  else if(k==4){ float s=star(q); a=smoothstep(.62,.62-w,s); col*=1.15; }
  else if(k==5){ a=smoothstep(1.,1.-w,d)*smoothstep(t.y-w*2.,t.y,d); }
  else if(k==6){ vec2 p=vec2(q.x, q.y*.8+.15); float e=length(vec2(p.x*(1.+max(0.,p.y)*1.8), p.y)); a=smoothstep(.75,.75-w,e); col+=smoothstep(.22,.1,length(q-vec2(-.18,-.1)))*.5; }
  else if(k==7){ a=smoothstep(1.,.25,abs(q.x)); col=mix(col,vec3(1.),smoothstep(.45,.1,abs(q.x))*.9)*1.25; }
  else if(k==8){ float an=atan(q.y,q.x); float m=abs(cos(an*3.)); a=smoothstep(.25+.7*pow(m,6.),.2+.7*pow(m,6.)-.05,d); }
  else if(k==10){ vec2 p=abs(q); float e=min(max(p.x,p.y*2.9),max(p.y,p.x*2.9)); a=smoothstep(.95,.95-w,e); col*=1.1; }
  else if(k==11){ vec2 p=abs(vec2(q.x+q.y,q.x-q.y))*.7071; float e=min(max(p.x,p.y*3.2),max(p.y,p.x*3.2)); a=smoothstep(.95,.95-w,e); }
  else if(k==12){ float an=atan(q.y,q.x), m=abs(fract(an*1.4324)-.5)*2.; float e=d/mix(.52,1.,pow(m,1.4)); a=smoothstep(1.,1.-w,e); col=mix(col,vec3(1.),smoothstep(.62,.55,e)); }
  else { a=smoothstep(1.,1.-w,length(vec2(q.x*(1.15+q.y*.35),q.y))); col=mix(col,vec3(1.,.93,.45),smoothstep(.75,.2,length(q+vec2(0.,.3)))); col*=1.15; }
  a*=c.a; if(a<.004) discard; o=vec4(col*a, a);
}`;

// 半透明外殼：護盾、風牆、黏膠
export const SHELL_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; uniform mat4 uVP,uM; out vec3 vN,vW,vP;
void main(){ vP=aPos; vec4 w=uM*vec4(aPos,1.); vW=w.xyz; vN=mat3(uM)*aNrm.xyz; gl_Position=uVP*w; }`;
export const SHELL_FS = HEAD + `
in vec3 vN,vW,vP; uniform vec3 uEye; uniform vec4 uTint; uniform float uTime,uKind,uHit; out vec4 o;
float hexd(vec2 p){ p=abs(p); return max(dot(p,normalize(vec2(1.,1.732))),p.x); }
float hexg(vec2 u){ vec2 r=vec2(1.,1.732),h=r*.5; vec2 a=mod(u,r)-h,b=mod(u-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; return .5-hexd(g); }
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vW); float f=pow(1.-abs(dot(N,V)),2.); vec3 p=normalize(vP);
  float a=.025+f*.42;
  if(uKind<.5){ float h=hexg(vec2(atan(p.x,p.z)*2.6,p.y*4.2)); a+=smoothstep(.07,.02,h)*.2*(.6+.4*sin(uTime*3.+p.y*6.))+uHit*.34; }
  else { a=.22+f*.5; }
  a*=uTint.a; o=vec4(uTint.rgb*a*1.1,a);
}`;

// ---------- 後製 ----------
export const AO_FS = HEAD + `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTan,uRes; uniform float uFar; out vec4 o;
vec3 P(vec2 u){ float d=textureLod(uTex,u,0.).a*uFar; vec3 r=vec3((u*2.-1.)*uTan,-1.); return r/length(r)*d; }
void main(){
  vec3 p=P(vUv); float D=-p.z; if(D>45.){ o=vec4(1.); return; }
  vec2 e=1./uRes; vec3 r=P(vUv+vec2(e.x,0.))-p, l=p-P(vUv-vec2(e.x,0.)), t=P(vUv+vec2(0.,e.y))-p, b=p-P(vUv-vec2(0.,e.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
  float R=mix(.34,1.1,smoothstep(9.,30.,D)), s=0.; float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
  vec2 rad=R/(D*uTan)*.5;
  for(int i=0;i<12;i++){ float k=(float(i)+.5)/12., a=a0+float(i)*2.39996; vec3 v=P(vUv+vec2(cos(a),sin(a))*rad*sqrt(k))-p; float d=length(v);
    s+=max(0.,dot(n,v)/max(d,1e-4)-.12)*smoothstep(R*1.15,R*.25,d); }
  o=vec4(clamp(1.-s/12.*2.1,0.,1.));
}`;
export const AOBLUR_FS = HEAD + `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uRes; out vec4 o;
void main(){ float s=0.; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++) s+=textureLod(uTex,vUv+(vec2(x,y)+.5)/uRes,0.).r; o=vec4(s/16.); }`;
export const BLUR_FS = HEAD + `
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){ vec4 s=texture(uTex,vUv)*.227; s+=(texture(uTex,vUv+uDir*1.385)+texture(uTex,vUv-uDir*1.385))*.316; s+=(texture(uTex,vUv+uDir*3.231)+texture(uTex,vUv-uDir*3.231))*.0703; o=s; }`;
export const POST_FS = HEAD + `
in vec2 vUv; uniform sampler2D uTex,uAo,uBlur; uniform vec2 uRes; uniform float uFar,uFocus,uRange,uDof,uExp,uSat,uThumb,uWhite; out vec4 o;
vec3 enc(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c)); }
float coc(float D){ return clamp((abs(D-uFocus)-uRange)/(uRange*2.4),0.,1.)*uDof*uRes.y*.0058; }
// 亮部壓縮：低於 0.72 的顏色原樣保留，塗裝的鮮豔度不會被洗掉
vec3 tone(vec3 c){
  float k=max(c.r,max(c.g,c.b)); const float a=.74, d=1.-a; if(k<a) return c;
  float n=1.-d*d/(k+d-a); c*=n/k; return mix(c, vec3(n), 1.-1./(.14*(k-n)+1.));
}
void main(){
  vec4 t=texture(uTex,vUv); vec3 c=t.rgb; float D=t.a*uFar, ao=texture(uAo,vUv).r, cov=1.;
  if(uThumb>.5){ cov=clamp((1.-t.a)/.93,0.,1.); c/=max(cov,.02); }
  if(uDof>0.){
    float R=coc(D);
    if(R>.7){ vec3 s=c; float w=1.;
      for(int i=0;i<26;i++){ float q=sqrt((float(i)+.5)/26.), g=float(i)*2.39996; vec2 v=vec2(cos(g),sin(g))*q*R; vec4 x=textureLod(uTex,vUv+v/uRes,0.); float r=coc(x.a*uFar), k=x.a*uFar>=D-.5?1.:smoothstep(0.,1.,r-length(v)+1.); s+=x.rgb*k; w+=k; }
      c=s/w; ao=mix(ao,1.,smoothstep(.7,3.,R)); }
  }
  c*=mix(vec3(.30,.33,.46),vec3(1.),ao);
  if(uThumb<.5) c+=max(texture(uBlur,vUv).rgb-1.5,0.)*.10;
  c*=uExp; c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uSat);
  c=tone(max(c,0.));
  c=mix(c,vec3(1.),uWhite);
  c=enc(clamp(c,0.,1.)); c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;
  o=vec4(c,uThumb>.5?cov:1.);
}`;
