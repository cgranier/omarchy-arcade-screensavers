// ----------------------------------------------------------------- textures
function tileNoise(size, oct, seed) {
  const out = new Float32Array(size * size), r = makeRng(seed); let amp = 1, tot = 0;
  for (let o = 0, f = 4; o < oct; o++, f *= 2, amp *= 0.52) {
    const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r() * 2 - 1; tot += amp;
    for (let y = 0; y < size; y++) { const fy = y / size * f, y0 = fy | 0, y1 = (y0 + 1) % f; let v = fy - y0; v = v * v * (3 - 2 * v);
      for (let x = 0; x < size; x++) { const fx = x / size * f, x0 = fx | 0, x1 = (x0 + 1) % f; let u = fx - x0; u = u * u * (3 - 2 * u);
        out[y * size + x] += amp * lerp(lerp(g[y0 * f + x0], g[y0 * f + x1], u), lerp(g[y1 * f + x0], g[y1 * f + x1], u), v); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
function packTexture(h, alb, size, k) {   // RG = surface gradient, B = albedo, A = height
  const d = new Uint8Array(size * size * 4), at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4;
    d[i] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) * k, 0, 255); d[i + 1] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) * k, 0, 255); d[i + 2] = clamp(alb[y * size + x] * 255, 0, 255); d[i + 3] = clamp(at(x, y) * 127 + 128, 0, 255); }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
function makeRockTexture() {
  const S = 512, h = tileNoise(S, 7, 31), a = tileNoise(S, 6, 77), r = makeRng(8), alb = new Float32Array(S * S);
  for (let c = 0; c < 150; c++) { const cx = r() * S, cy = r() * S, R = 3 + 34 * Math.pow(r(), 3.4), q = Math.ceil(R * 1.4);
    for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) { const e = Math.hypot(x, y) / R; if (e > 1.4) continue; const i = (((cy + y | 0) + S) % S) * S + (((cx + x | 0) + S) % S); h[i] += R / 34 * (e < 1 ? .55 * (e * e - 1) + .12 : .12 * (1 - (e - 1) / .4)); } }
  for (let i = 0; i < alb.length; i++) alb[i] = clamp(.52 + a[i] * .62 + h[i] * .22, 0, 1);
  return packTexture(h, alb, S, 620);
}
function makePanelTexture() {
  const S = 512, h = new Float32Array(S * S), alb = new Float32Array(S * S).fill(.8), r = makeRng(55), n = tileNoise(S, 6, 12);
  (function cut(x, y, w, hh, d) {
    if (d > 0 && (w > 46 || hh > 46) && r() < .94) { if (w > hh) { const c = Math.round(w * r.range(.3, .7)); cut(x, y, c, hh, d - 1); cut(x + c, y, w - c, hh, d - 1); } else { const c = Math.round(hh * r.range(.3, .7)); cut(x, y, w, c, d - 1); cut(x, y + c, w, hh - c, d - 1); } return; }
    const tone = r.range(.72, .92), lift = r() < .25 ? .35 : 0, vent = r() < .12;
    for (let j = y; j < y + hh; j++) for (let i = x; i < x + w; i++) { const q = j * S + i, e = Math.min(i - x, j - y, x + w - 1 - i, y + hh - 1 - j); h[q] = e < 1 ? -.35 : lift * .5; alb[q] = e < 1 ? .52 : tone; if (vent && e > 3 && (j - y) % 6 < 2) { h[q] = -.5; alb[q] = .2; } if (e === 4 && (i - x) % 12 === 4 && (j - y) % 12 === 4) alb[q] *= .5; }
  })(0, 0, S, S, 9);
  for (let i = 0; i < alb.length; i++) alb[i] = clamp(alb[i] * (.92 + n[i] * .4), 0, 1); return packTexture(h, alb, S, 80);
}
function makeGrainTexture() { const S = 256, a = tileNoise(S, 7, 5), b = tileNoise(S, 7, 6), c = tileNoise(S, 5, 7), d = new Uint8Array(S * S * 4), r = makeRng(3);
  for (let i = 0; i < S * S; i++) { d[i * 4] = clamp(a[i] * 170 + 128, 0, 255); d[i * 4 + 1] = clamp(b[i] * 170 + 128, 0, 255); d[i * 4 + 2] = clamp(c[i] * 170 + 128, 0, 255); d[i * 4 + 3] = r() * 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

// ------------------------------------------------------------ shared uniforms
const white1 = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white1.needsUpdate = true;
const U = {
  uTime: { value: 0 }, uSunDir: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(3, 2.85, 2.6) }, uPlanetDir: { value: new V3(1, 0, 0) }, uPlanetCol: { value: new THREE.Color() },
  uAmb: { value: new THREE.Color() }, uDustCol: { value: new THREE.Color() }, uDustDen: { value: .0008 }, uReveal: { value: 1e5 }, uOrigin: { value: new V3() }, uWire: { value: new THREE.Color() }, uWireAmt: { value: 0 }, uFlatBg: { value: new THREE.Color() }, uFlat: { value: 1 },
  uShadowMap: { value: white1 }, uShadowMat: { value: new M4() }, uPL: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uPC: { value: [0, 1, 2, 3].map(() => new V3()) },
  uRock: { value: null }, uPanel: { value: null }, uGrain: { value: null }, uSky: { value: null }, uCam: { value: new V3() }, uFlicker: { value: 0 },
};
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.02+vec3(3.1,1.7,5.3);a*=.5;}return s;}`;
const LIGHT = `
#include <packing>
uniform vec3 uSunDir,uSunCol,uPlanetDir,uPlanetCol,uAmb,uDustCol,uOrigin,uWire,uFlatBg,uCam;uniform float uDustDen,uReveal,uWireAmt,uTime,uFlicker;
uniform sampler2D uShadowMap;uniform mat4 uShadowMat;uniform vec4 uPL[4];uniform vec3 uPC[4];
float shadowAt(vec3 wp,vec3 N){vec3 c=(uShadowMat*vec4(wp+N*.5,1.)).xyz;if(c.x<.01||c.y<.01||c.x>.99||c.y>.99||c.z>1.)return 1.;float s=0.,z=c.z-.0015,t=1./1024.;
 s+=step(z,unpackRGBAToDepth(texture2D(uShadowMap,c.xy+vec2(-.6,-.3)*t)));s+=step(z,unpackRGBAToDepth(texture2D(uShadowMap,c.xy+vec2(.6,-.6)*t)));s+=step(z,unpackRGBAToDepth(texture2D(uShadowMap,c.xy+vec2(-.4,.7)*t)));s+=step(z,unpackRGBAToDepth(texture2D(uShadowMap,c.xy+vec2(.7,.5)*t)));
 vec2 e=abs(c.xy-.5)*2.;return mix(s*.25,1.,smoothstep(.8,.98,max(e.x,e.y)));}
vec3 ambient(vec3 N){float p=dot(N,uPlanetDir)*.5+.5;return uAmb+uPlanetCol*p*p+uPlanetCol*.35*max(-N.y,0.);}
vec3 pointLights(vec3 wp,vec3 N){vec3 s=vec3(0);for(int i=0;i<4;i++){vec3 d=uPL[i].xyz-wp;float r2=dot(d,d)+30.;s+=uPC[i]*uPL[i].w/r2*max(dot(N,d)*inversesqrt(r2)*.8+.2,0.);}return s;}
vec3 dust(vec3 c,vec3 wp){vec3 d=wp-uCam;float l=length(d);float m=max(dot(d/l,uSunDir),0.);float ph=.35+.5*m*m+1.6*pow(m,14.);return mix(c,uDustCol*ph,1.-exp(-l*uDustDen));}
vec3 finish(vec3 c,vec3 wp,vec3 b){c=dust(c,wp);float k=uReveal-distance(wp,uOrigin);
 if(k<0.){vec3 a=b/max(fwidth(b),vec3(1e-5));float e=min(a.x,min(a.y,a.z));c=mix(uFlatBg,uWire,(1.-smoothstep(.5,1.5,e))*uWireAmt);}
 c+=uWire*(3.5*exp(-abs(k)*.14)+.7*exp(-max(k,0.)*.03)*step(0.,k))*step(uReveal,9000.);return c;}`;

const mat = (o) => { const m = new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: Object.assign({}, U, o.uniforms || {}) })); return m; };

const rockMat = mat({
  vertexShader: `attribute vec3 aBary;attribute float aCap;attribute vec4 iFx;attribute vec3 iTint;uniform float uFlat;
varying vec3 vW,vB,vO,vN,vNo,vT;varying vec4 vF;varying float vCap;varying mat3 vR;
void main(){mat4 im=instanceMatrix;float s=length(im[0].xyz);vec4 w=im*vec4(position,1.);w.y*=uFlat;vR=mat3(im)/s;vN=vR*normal;vNo=normal;vW=w.xyz;vB=aBary;vCap=aCap;vF=iFx;vT=iTint;vO=position*s+iFx.w*61.;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: LIGHT + `uniform sampler2D uRock;varying vec3 vW,vB,vO,vN,vNo,vT;varying vec4 vF;varying float vCap;varying mat3 vR;
vec4 tri(vec3 p,vec3 w,out vec3 g){vec4 a=texture2D(uRock,p.yz),b=texture2D(uRock,p.zx),c=texture2D(uRock,p.xy);g=vec3(0,a.rg-.502)*w.x+vec3(b.g-.502,0,b.r-.502)*w.y+vec3(c.rg-.502,0)*w.z;return a*w.x+b*w.y+c*w.z;}
void main(){vec3 no=normalize(vNo),w=pow(abs(no),vec3(5.));w/=w.x+w.y+w.z;vec3 g1,g2;float dist=distance(vW,uCam);
 vec4 a=tri(vO*.016,w,g1),b=tri(vO*.085+.37,w,g2);float near=1.-smoothstep(120.,420.,dist);float k=vF.y;
 float ice=step(1.5,k)*step(k,2.5),vol=step(2.5,k),met=step(.5,k)*step(k,1.5);
 vec3 g=g1*mix(3.4,1.6,ice)+g2*2.5*near;g-=no*dot(g,no);vec3 N=normalize(vR*normalize(no-g));vec3 V=normalize(uCam-vW);
 float al=a.b*.62+b.b*.38*near+.19*(1.-near);float cav=smoothstep(.2,.6,a.a*.5+b.a*.5);
 vec3 alb=vT*(.24+al*.95)*mix(.45,1.,cav);alb=mix(alb,alb*vec3(1.14,.95,.78),smoothstep(.45,.75,a.b)*.6);
 alb=mix(alb,mix(vec3(.30,.44,.55),vec3(.80,.90,.96),al),ice*.9);alb=mix(alb,alb*vec3(.7,.72,.8),met);
 alb=mix(alb,alb*1.3+.02,vCap*.5);
 float sh=shadowAt(vW,normalize(vN));float nl=dot(N,uSunDir);float gl=smoothstep(-.15,.25,dot(normalize(vN),uSunDir));
 float d=max(nl,0.)*sh*gl;vec3 H=normalize(uSunDir+V);float nh=max(dot(N,H),0.),fr=pow(1.-max(dot(N,V),0.),4.);
 vec3 c=alb*(uSunCol*d+ambient(N)*mix(.55,1.,cav)+pointLights(vW,N));
 c+=uSunCol*d*(ice*(.9*pow(nh,90.)+.25*pow(nh,14.))+met*.55*pow(nh,26.)+.03*pow(nh,8.));
 c+=ice*(uPlanetCol*.8+uAmb)*fr*1.6+ice*uSunCol*vec3(.10,.26,.34)*max(-nl*.5+.5,0.)*pow(max(dot(-V,uSunDir),0.),2.)*.7*al*al*2.;
 float heat=vF.x*(vCap*.94+.06)*smoothstep(.75,.2,b.a*.6+a.a*.4);c+=vec3(9.,2.1,.35)*heat*heat*1.7+vec3(2.6,.35,.03)*heat;
 float crack=smoothstep(.47,.33,a.a);c+=vol*crack*vec3(7.,1.3,.16)*(.65+.35*sin(uTime*5.+vF.w*9.));
 c+=vF.z*vec3(1.6,1.3,1.);gl_FragColor=vec4(finish(c,vW,vB),1.);}`,
});

const hullMat = (inst) => mat({
  uniforms: { uGlow: { value: new THREE.Color(1, 1, 1) }, uHurt: { value: 0 }, uTex: { value: .055 } },
  vertexShader: `attribute vec3 aCol,aMat,aBary;${inst ? "attribute vec4 iFx;" : ""}uniform float uFlat;varying vec3 vW,vN,vNo,vO,vC,vM,vB;varying vec4 vF;varying mat3 vR;
void main(){mat4 m=${inst ? "modelMatrix*instanceMatrix" : "modelMatrix"};vF=${inst ? "iFx" : "vec4(0)"};float s=length(m[0].xyz);vR=mat3(m)/s;vec4 w=m*vec4(position,1.);w.y*=uFlat;vW=w.xyz;vN=vR*normal;vNo=normal;vO=position${inst ? "*s+iFx.w*17." : ""};vC=aCol;vM=aMat;vB=aBary;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: LIGHT + `uniform sampler2D uPanel;uniform samplerCube uSky;uniform vec3 uGlow;uniform float uHurt,uTex;varying vec3 vW,vN,vNo,vO,vC,vM,vB;varying vec4 vF;varying mat3 vR;
void main(){vec3 no=normalize(vNo),w=pow(abs(no),vec3(6.));w/=w.x+w.y+w.z;vec3 p=vO*uTex;vec4 a=texture2D(uPanel,p.yz),b=texture2D(uPanel,p.zx),e=texture2D(uPanel,p.xy);vec4 t=a*w.x+b*w.y+e*w.z;
 vec3 g=vec3(0,a.rg-.502)*w.x+vec3(b.g-.502,0,b.r-.502)*w.y+vec3(e.rg-.502,0)*w.z;float smo=step(vM.x,.1);g*=1.-smo;g-=no*dot(g,no);
 vec3 N=normalize(vR*normalize(no-g*1.1)),V=normalize(uCam-vW);if(dot(N,V)<0.)N=normalize(N-V*dot(N,V)*1.02);
 vec3 alb=vC*mix(.35+t.b*.8,1.,smo);float ro=clamp(vM.x+(.75-t.b)*.35*(1.-smo),.05,1.),me=vM.y;float sh=shadowAt(vW,normalize(vN));
 vec3 L=uSunDir,H=normalize(L+V);float nl=max(dot(N,L),0.),nh=max(dot(N,H),0.),nv=max(dot(N,V),.03),vh=max(dot(V,H),0.);float al=ro*ro,a2=al*al,q=nh*nh*(a2-1.)+1.;float D=a2/(3.14*q*q);float G=.25/mix(2.*nl*nv+.001,nl+nv,al);
 vec3 f0=mix(vec3(.04),alb,me),F=f0+(1.-f0)*pow(1.-vh,5.),Fe=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);
 vec3 c=uSunCol*nl*sh*(alb*(1.-me)+min(D*G,40.)*F);c+=alb*(ambient(N)*1.5+uSunCol*.012*(.6+.4*dot(N,V)));
 vec3 R=reflect(-V,N);vec3 env=textureCube(uSky,R,ro*7.).rgb*1.4+uPlanetCol*2.4*smoothstep(.35,.95,dot(R,uPlanetDir))+uAmb*.8+uDustCol*.6*smoothstep(.1,-.5,R.y);c+=env*Fe*(1.-ro*.4);
 c+=pointLights(vW,N)*(alb*(1.-me*.5)+Fe*.4);
 c+=uGlow*vM.z*7.;float edge=max(vF.y,0.);c+=uGlow*edge*2.2*smoothstep(.5,.3,t.b);c+=vec3(5.,1.2,.2)*vF.x*vF.x*smoothstep(.85,.3,t.b);c+=vec3(2.,.5,.3)*(uHurt+vF.z);
 gl_FragColor=vec4(finish(c,vW,vB),1.);}`,
});

// Scenery rocks wrap around the camera entirely on the GPU, the way the 2D arena wraps
const pebbleMat = (size, thick, sheet) => mat({
  uniforms: { uSize: { value: new V3(size, thick, size) }, uSheet: { value: sheet } },
  vertexShader: `attribute vec4 iP;attribute vec4 iS;uniform vec3 uSize,uCam;uniform float uTime,uSheet;varying vec3 vW,vN,vP;varying float vA;
vec3 rot(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}
void main(){vec3 c=vec3(uCam.x,mix(uCam.y,uSheet,step(uSheet,-1.)),uCam.z);vec3 b=iP.xyz*uSize+vec3(uTime*1.6,0.,uTime*.7);vec3 o=mod(b-c+uSize*.5,uSize)-uSize*.5;float f=max(abs(o.x),abs(o.z))/uSize.x*2.;float s=iP.w*(1.-smoothstep(.82,1.,f));
 vec3 k=normalize(iS.xyz-.5);float a=iS.w*6.28+uTime*(iS.x-.5)*.8;vec3 st=vec3(.7+iS.y*.6,.6+iS.z*.6,1.);vec3 w=c+o+rot(position*st,k,a)*s;vN=rot(normalize(normal/st),k,a);vP=position*2.+iS.xyz*9.;vA=iS.y;vW=w;gl_Position=s<.01?vec4(0,0,-2,1):projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader: LIGHT + `uniform sampler2D uRock;varying vec3 vW,vN,vP;varying float vA;
void main(){vec3 an=abs(vN);vec2 uv=an.x>an.y&&an.x>an.z?vP.yz:an.y>an.z?vP.zx:vP.xy;vec4 t=texture2D(uRock,uv*.15,-.6);vec3 N=normalize(normalize(vN)+vec3(t.r-.5,t.g-.5,t.r-t.g)*2.4);float nl=max(dot(N,uSunDir),0.)*smoothstep(-.1,.3,dot(normalize(vN),uSunDir));vec3 alb=mix(vec3(.40,.36,.32),vec3(.62,.64,.68),step(.72,vA))*(.35+t.b*.9);vec3 c=alb*(uSunCol*nl*shadowAt(vW,N)+ambient(N)+pointLights(vW,N));gl_FragColor=vec4(finish(c,vW,vec3(1.)),1.);}`,
});

// ------------------------------------------- backdrop: planet, rings, black hole
// Traced analytically in one pass at the far plane, so only visible sky costs anything.
const skyBakeMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() } },
  vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: NOISE + `varying vec3 d;uniform vec3 c1,c2,c3;void main(){vec3 r=normalize(d);vec3 gn=normalize(vec3(.35,.82,.45));float g=dot(r,gn);vec3 q=vec3(fbm(r*2.2+3.),fbm(r*2.2+9.),fbm(r*2.2+17.));
 float n=fbm(r*2.6+q*2.2),m=fbm(r*5.+q*3.+4.),dk=fbm(r*4.3-q*2.4+21.);float band=exp(-g*g*9.);float cl=smoothstep(.42,.9,n+band*.30);float lane=smoothstep(.40,.62,dk);
 vec3 c=vec3(.0010,.0013,.0024);c+=band*vec3(.030,.027,.027)*(.35+m*1.2)*mix(1.,.12,lane*band);vec3 neb=mix(c1,c2,smoothstep(.35,.65,m));neb=mix(neb,c3,smoothstep(.55,.8,q.x));
 c+=neb*cl*cl*.30*mix(1.,.10,lane)+neb*pow(cl,5.)*.38*smoothstep(.45,.75,m)*(1.-lane*.7);gl_FragColor=vec4(c,1.);}`,
});
const planetBakeMat = new THREE.ShaderMaterial({
  depthWrite: false, depthTest: false, uniforms: { p1: { value: new THREE.Color() }, p2: { value: new THREE.Color() }, p3: { value: new THREE.Color() }, p4: { value: new THREE.Color() } },
  vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: NOISE + `varying vec2 u;uniform vec3 p1,p2,p3,p4;
vec2 storm(vec3 s,vec3 c,float r){float d=distance(s*vec3(1.,1.9,1.),c*vec3(1.,1.9,1.))/r;return vec2(exp(-d*d*1.6),d);}
void main(){float lo=u.x*6.28318,la=(u.y-.5)*3.14159;vec3 s=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo));
 vec3 c1=normalize(vec3(.5,-.36,-.8)),c2=normalize(vec3(-.8,.28,.4)),c3=normalize(vec3(-.2,-.62,.7));vec2 a=storm(s,c1,.26),b=storm(s,c2,.12),c=storm(s,c3,.09);
 vec3 q=s;q.y+=a.x*.12*sin(a.y*9.)+b.x*.07;vec3 st=vec3(q.x*2.2,q.y*13.,q.z*2.2);float w1=fbm(st+1.),w2=fbm(vec3(q.x*7.,q.y*20.,q.z*7.)+w1*3.6),w3=fbm(vec3(q.x*20.,q.y*46.,q.z*20.)+w2*4.);
 float shear=.5+.5*sin(q.y*34.);float y=q.y*7.5+(w1-.5)*.65+(w2-.5)*.55*shear+(w3-.5)*.20;float n=vn(vec3(y,3.3,1.))*.65+vn(vec3(y*2.7,8.,2.))*.35;
 vec3 col=mix(p1,p2,smoothstep(.25,.5,n));col=mix(col,p3,smoothstep(.48,.68,n));col=mix(col,p4,smoothstep(.66,.86,n));col*=.72+.55*w2*.7+.28*w3;
 col=mix(col,p4*1.12,a.x*(.55+.45*sin(a.y*11.+w2*7.)));col=mix(col,p1*.8,b.x*.8);col=mix(col,p4*1.2,c.x*.8);col*=1.-.32*smoothstep(.6,1.,abs(s.y));gl_FragColor=vec4(col,1.);}`,
});
const backUniforms = {
  uInvVP: { value: new M4() }, uPlanetPos: { value: new V3() }, uPlanetR: { value: 7000 }, uPlanetTex: { value: null }, uSheetY: { value: -340 }, uRingCol: { value: new THREE.Color() }, uAtmo: { value: new THREE.Color() },
  uBH: { value: new THREE.Vector4(0, 0, 1, 0) }, uBHn: { value: new V3(0, 1, 0) }, uSunVis: { value: 1 }, uSkyReveal: { value: 10 }, uAim: { value: new V3(1, 0, 0) }, uSunDisk: { value: 1 },
};
const backMat = mat({
  depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: backUniforms,
  vertexShader: `uniform mat4 uInvVP;uniform vec3 uCam;varying vec3 vD;void main(){vec4 p=uInvVP*vec4(position.xy,1.,1.);vD=p.xyz/p.w-uCam;gl_Position=vec4(position.xy,1.,1.);}`,
  fragmentShader: `uniform samplerCube uSky;uniform sampler2D uPlanetTex,uGrain;uniform vec3 uCam,uSunDir,uSunCol,uPlanetPos,uRingCol,uAtmo,uBHn,uFlatBg,uWire,uAim,uDustCol;uniform vec4 uBH;uniform float uPlanetR,uSheetY,uTime,uSunVis,uSkyReveal,uFlicker,uSunDisk,uDustDen;varying vec3 vD;
float ringD(float r){float k=smoothstep(.52,.56,r)*(1.-smoothstep(1.55,1.75,r));float n=texture2D(uGrain,vec2(r*2.3,.13)).r*.5+texture2D(uGrain,vec2(r*9.7,.37)).g*.3+texture2D(uGrain,vec2(r*41.,.71)).r*.2;float gap=smoothstep(.004,.010,abs(r-.83))*smoothstep(.002,.006,abs(r-1.22))*smoothstep(.001,.004,abs(r-.66));return k*gap*smoothstep(.22,.68,n);}
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?vec2(1e9,-1.):vec2(-b-sqrt(h),-b+sqrt(h));}
vec4 disk(vec3 q,vec3 rd){float rs=uBH.w,r=length(q)/rs;float a=smoothstep(2.6,3.4,r)*(1.-smoothstep(6.,11.5,r));if(a<=0.)return vec4(0);vec3 t=normalize(cross(uBHn,vec3(.3,.1,.9))),b=cross(uBHn,t);float an=atan(dot(q,b),dot(q,t));float sp=an/6.28318-uTime*.35/pow(r,1.1);
 float n=texture2D(uGrain,vec2(sp*2.,r*.11)).r*.6+texture2D(uGrain,vec2(sp*5.,r*.43)).g*.4;n=smoothstep(.25,.8,n);vec3 tv=normalize(cross(uBHn,q));float dop=pow(1.+.55*dot(tv,-rd),3.);float T=pow(3.2/r,1.6);vec3 c=mix(vec3(2.6,.55,.10),vec3(3.4,2.5,1.7),clamp(T,0.,1.))*(.25+n*1.3)*dop*T*2.4;float al=a*(.35+.65*n);return vec4(c*al,al);}
void main(){vec3 rd=normalize(vD),r0=rd;vec4 front=vec4(0),back=vec4(0);float hole=0.;float gem=0.;
 if(uBH.w>0.){vec3 B=uBH.xyz;float tc=dot(rd,B);if(tc>0.){vec3 P=rd*tc-B;float b=length(P),rs=uBH.w;float al=min(2.3*rs/b,2.6);vec3 r2=normalize(rd*cos(al)-P/b*sin(al));
  float dn=dot(rd,uBHn),t1=dot(B,uBHn)/dn;if(t1>0.&&t1<tc)front=disk(rd*t1-B,rd);hole=1.-smoothstep(2.45*rs,2.62*rs,b);vec3 P0=rd*tc;float t2=dot(B-P0,uBHn)/dot(r2,uBHn);if(t2>0.&&t2<14.*rs)back=disk(P0+r2*t2-B,rd);gem=exp(-abs(b-2.72*rs)/(.05*rs))*1.6;rd=normalize(mix(rd,r2,smoothstep(16.*rs,6.*rs,b)*step(2.*rs,b)));}}
 vec3 c=textureCube(uSky,rd).rgb;float sd=dot(rd,uSunDir);float occ=1.;vec3 O=-uPlanetPos;vec2 h=sph(O,rd,uPlanetR);float D=length(uPlanetPos.xz);
 vec3 sun=uSunCol*(smoothstep(.99990,.99996,sd)*30.*uSunDisk+pow(max(sd,0.),5000.)*1.6*uSunDisk+pow(max(sd,0.),160.)*.05+pow(max(sd,0.),9.)*.010);
 if(h.x>0.&&h.x<1e8){vec3 n=(O+rd*h.x)/uPlanetR;float nl=dot(n,uSunDir),nv=max(dot(n,-rd),0.);vec2 uv=vec2(atan(n.z,n.x)/6.28318+uTime*.0006+n.y*.02,asin(clamp(n.y,-1.,1.))/3.14159+.5);
  vec2 fl=(texture2D(uGrain,uv*vec2(5.,9.)+uTime*.0011).rg-.5)*.004;vec3 a=texture2D(uPlanetTex,uv+fl,-.5).rgb;float lit=smoothstep(-.10,.55,nl)*(.35+.65*max(nl,0.));
  float rs=1.;if(uSunDir.y*n.y<0.){float t=-n.y/uSunDir.y;float rr=length((n+uSunDir*t).xz)*uPlanetR/D;rs=1.-ringD(rr)*.78;}
  vec3 term=mix(vec3(1.,.42,.18),vec3(1.),smoothstep(-.02,.34,nl));vec3 p=a*uSunCol*lit*term*rs*(.55+.45*pow(nv,.45));float rim=pow(1.-nv,3.4);p+=uAtmo*rim*(smoothstep(-.25,.5,nl)*1.3+pow(max(sd,0.),5.)*2.2);
  float ng=smoothstep(.05,-.25,nl);float lg=texture2D(uGrain,uv*vec2(7.,5.)).b;p+=ng*vec3(.5,.62,1.)*smoothstep(.55,.85,lg)*uFlicker*1.1;c=p;occ=0.;}
 else{float t=dot(uPlanetPos,rd);if(t>0.){float b=length(uPlanetPos-rd*t)/uPlanetR-1.;vec3 q=normalize(rd*t-uPlanetPos);float gl=exp(-b*55.)*.9+exp(-b*13.)*.14;c+=uAtmo*gl*(smoothstep(-.35,.6,dot(q,uSunDir))+pow(max(sd,0.),6.)*3.5);}}
 c+=sun*occ;
 float hy=uCam.y-uSheetY;if(rd.y<-.0004&&hy>0.){float t=hy/-rd.y;if(t<h.x||h.x<0.){vec3 w=uCam+rd*t;vec3 rel=vec3(w.x,0.,w.z)-vec3(uPlanetPos.x+uCam.x,0.,uPlanetPos.z+uCam.z);float r=length(rel)/D;float de=ringD(r);
  float f1=1.-smoothstep(1500.,7000.,t),f2=1.-smoothstep(500.,2400.,t),f3=1.-smoothstep(4000.,20000.,t);vec2 er=normalize(uPlanetPos.xz),et=vec2(-er.y,er.x);vec2 lw=vec2(r*D,dot(w.xz,et));vec4 g1=texture2D(uGrain,lw*vec2(.0011,.00007)),g2=texture2D(uGrain,lw*vec2(.0052,.00055)),g3=texture2D(uGrain,lw*vec2(.021,.0085)),g4=texture2D(uGrain,w.xz*.031);
  float gr=mix(.5,g1.r,f3)*.62+mix(.5,g2.g,f1)*.34+mix(.5,g3.r*.4+g4.r*.6,f2)*.14;float sp=texture2D(uGrain,w.xz*.0013).a,sp2=texture2D(uGrain,w.zx*.0031+.3).a;vec2 s=vec2(uSunDir.x,uSunDir.z);float rel2=(g4.r-texture2D(uGrain,w.xz*.031+s*.02).r)*f2*1.2+(g3.g-.5)*f2*.5;float glint=pow(g4.a,26.)*f2*3.;
  vec2 ps=sph(rel,uSunDir,uPlanetR);float shd=(ps.y>0.&&ps.x>0.&&ps.x<1e8)?.03:1.;float m=max(sd,0.);float ph=.55+.35*max(-sd,0.)+1.5*pow(m,5.);
  vec3 rc=uRingCol*uSunCol*(.03+1.25*gr*gr*gr+glint*.2+(smoothstep(.90,1.,sp)*.55*f3+smoothstep(.93,1.,sp2)*.8*f1))*mix(.42,1.,smoothstep(500.,5200.,t))*max(.25+rel2*2.4+.5,.1)*ph*shd*(.40+abs(uSunDir.y)*1.5);rc+=uRingCol*uAtmo*.05;float a=clamp(de*1.15,0.,.985)*smoothstep(.0003,.004,-rd.y);a=max(a,.9*(1.-smoothstep(3000.,9000.,t)));
  c=mix(c,rc,a);}}
 float haze=exp(-abs(r0.y+.012)*13.);float mm=max(dot(r0,uSunDir),0.);c+=uDustCol*haze*(.25+1.1*pow(mm,6.))*(uDustDen*700.)*(occ*.7+.3);
 c=mix(c,vec3(0),hole);c=c*(1.-back.a*(1.-hole))+back.rgb*(1.-hole);c+=vec3(3.,1.9,1.1)*gem*(1.-hole)*step(.0001,uBH.w);c=c*(1.-front.a)+front.rgb;
 float an=acos(clamp(dot(r0,uAim),-1.,1.))+texture2D(uGrain,r0.xz*.6+r0.y).r*.25;float k=uSkyReveal-an;if(uSkyReveal<4.)c=mix(uFlatBg,c,smoothstep(0.,.06,k))+uWire*2.*exp(-abs(k)*26.);
 gl_FragColor=vec4(c,1.);}`,
});

// ---------------------------------------------------------------- particles
// kinds: 0 spark streak, 1 lit dust, 2 glow, 3 shock ring, 4 straight beam
const partMat = mat({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  vertexShader: `attribute vec3 iPos,iVel,iCol;attribute vec4 iD;uniform float uTime,uFlat;varying vec2 q;varying vec3 vC,vW;varying float vK,vKind,vS;
void main(){float t=uTime-iD.x,k=t/iD.y;if(k<0.||k>=1.){gl_Position=vec4(0,0,-2,1);return;}float kd=iD.w;float dr=kd<.5?1.1:kd<1.5?1.7:.5;vec3 p=kd>3.5?iPos:iPos+iVel*(1.-exp(-dr*t))/dr;p.y*=uFlat;vec4 v=viewMatrix*vec4(p,1.);q=position.xy;float s=iD.z;
 if(kd<.5||kd>3.5){vec3 e=kd>3.5?iVel:iVel*exp(-dr*t)*.055;vec3 b=(viewMatrix*vec4(e,0.)).xyz;vec3 ax=length(b)>.001?b:vec3(.001,0,0);vec3 sd=normalize(cross(ax,v.xyz));float w=max(s,-v.z*.0011);v.xyz+=ax*q.x*(kd>3.5?.5:1.)+sd*q.y*w*(1.-k*.6);}
 else{float g=kd<1.5?.45+1.5*sqrt(k):kd<2.5?1.-k*.4:pow(k,.45);float a=iD.x*17.+iPos.x;float ca=cos(a+t*.2),sa=sin(a+t*.2);v.xy+=mat2(ca,sa,-sa,ca)*q*s*g;}
 vC=iCol;vK=k;vKind=kd;vW=p;vS=fract(iPos.x*.37+iPos.z*.71);gl_Position=projectionMatrix*v;}`,
  fragmentShader: LIGHT + `uniform sampler2D uGrain;varying vec2 q;varying vec3 vC,vW;varying float vK,vKind,vS;
void main(){float r=length(q);vec4 o;if(vKind<.5||vKind>3.5){float a=exp(-q.y*q.y*7.)*(1.-smoothstep(.6,1.,abs(q.x)))*(1.-vK)*(vKind>3.5?1.:1.);o=vec4(vC*a,0.);}
 else if(vKind<1.5){if(r>1.)discard;vec4 g=texture2D(uGrain,q*.22+vS);float d=smoothstep(1.,.15,r+(g.r-.5)*.9)*smoothstep(0.,.05,vK)*(1.-vK)*(1.-vK)*.5*smoothstep(10.,75.,distance(vW,uCam));vec3 n=normalize(vec3(q,sqrt(max(1.-r*r,.01))));vec3 V=normalize(vW-uCam);float f=pow(max(dot(V,uSunDir),0.),4.);
  vec3 c=vC*(uSunCol*(.30+.5*f+g.g*.22)+uAmb+uPlanetCol*.5+pointLights(vW,-V)*.5);c+=vec3(5.,1.1,.15)*exp(-vK*17.);o=vec4(dust(c,vW)*d,d);}
 else if(vKind<2.5){float a=exp(-r*r*5.5)*(1.-smoothstep(.75,1.,r))*(1.-vK)*(1.-vK);o=vec4(vC*a,0.);}
 else{float a=exp(-pow((r-.86)*15.,2.))*(1.-vK)*(1.-vK);o=vec4(vC*a,0.);}
 if(uReveal<9000.&&distance(vW,uOrigin)>uReveal)discard;gl_FragColor=o;}`,
});
const moteMat = mat({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uVel: { value: new V3() } },
  vertexShader: `attribute vec3 iPos;uniform vec3 uCam,uVel,uSunDir;varying vec2 q;varying float vA;void main(){vec3 S=vec3(240.);vec3 o=mod(iPos*S-uCam+S*.5,S)-S*.5;vec4 v=viewMatrix*vec4(uCam+o,1.);vec3 b=(viewMatrix*vec4(uVel*.012,0.)).xyz;b+=vec3(.0,.03,.0);vec3 s=normalize(cross(b,v.xyz));q=position.xy;float w=max(.035,-v.z*.0009);v.xyz+=b*q.x+s*q.y*w;float l=length(o);vA=smoothstep(3.,14.,l)*(1.-smoothstep(70.,118.,l))*(.35+1.8*pow(max(dot(normalize(o),uSunDir),0.),5.));gl_Position=projectionMatrix*v;}`,
  fragmentShader: `uniform vec3 uSunCol;uniform float uReveal;varying vec2 q;varying float vA;void main(){gl_FragColor=vec4(uSunCol*.16*vA*exp(-q.y*q.y*4.)*(1.-q.x*q.x)*step(400.,uReveal),1.);}`,
});
const flameMat = mat({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uGlow: { value: new THREE.Color() }, uPow: { value: 0 } },
  vertexShader: `varying vec2 vU;varying vec3 vN,vV;uniform float uPow,uFlat;void main(){vU=uv;vec3 p=position;p.x*=.35+uPow;vec4 w=modelMatrix*vec4(p,1.);w.y*=uFlat;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform sampler2D uGrain;uniform vec3 uGlow;uniform float uTime,uPow;varying vec2 vU;varying vec3 vN,vV;void main(){float k=1.-vU.y;float n=texture2D(uGrain,vec2(vU.x*.6,k*.35-uTime*2.6)).r;float f=pow(abs(dot(vN,vV)),1.6);float a=pow(1.-k,1.7)*(.55+.9*n)*f;float di=.7+.5*sin(k*34.-uTime*60.)*exp(-k*3.);gl_FragColor=vec4((uGlow*2.6+vec3(2.6)*exp(-k*9.))*a*a*1.5*di*(.35+uPow),1.);}`,
});

// --------------------------------------------------------------------- post
const fsTri = new THREE.BufferGeometry(); fsTri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); fsTri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(), fsMesh = new THREE.Mesh(fsTri, null); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const fsPass = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: f });
const downMat = fsPass({ t: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t;uniform vec2 p;uniform float first;varying vec2 v;vec3 s(vec2 o){vec3 c=texture2D(t,v+o*p).rgb;if(first>.5){c=min(c,vec3(60.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l)/(1.+l*.045);}return c;}
void main(){vec3 c=s(vec2(0))*.25;c+=(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.1875;gl_FragColor=vec4(c,1.);}`);
const upMat = fsPass({ t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t;uniform vec2 p;uniform float k;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.25;c+=(texture2D(t,v+vec2(p.x,0.)).rgb+texture2D(t,v-vec2(p.x,0.)).rgb+texture2D(t,v+vec2(0.,p.y)).rgb+texture2D(t,v-vec2(0.,p.y)).rgb)*.125;c+=(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb)*.0625;gl_FragColor=vec4(c*k,1.);}`);
upMat.blending = THREE.AdditiveBlending; upMat.transparent = true;
const rayMat = fsPass({ t: { value: null }, s: { value: new THREE.Vector2() }, k: { value: 0 } }, `uniform sampler2D t;uniform vec2 s;uniform float k;varying vec2 v;void main(){vec2 d=(s-v)/22.*.92;float n=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec2 p=v+d*n;vec3 c=vec3(0);float w=1.;for(int i=0;i<22;i++){vec3 q=texture2D(t,p).rgb;c+=min(q,vec3(9.))*w;w*=.945;p+=d;}gl_FragColor=vec4(c/22.*k,1.);}`);
const compMat = fsPass({ t: { value: null }, b: { value: null }, r: { value: null }, rp: { value: new THREE.Vector2() }, exposure: { value: 1 }, warp: { value: 0 }, flash: { value: new THREE.Color(0, 0, 0) }, time: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, ab: { value: 0 }, sun: { value: new V3() }, aspect: { value: 1 }, desat: { value: 0 }, vig: { value: 1 } },
  `uniform sampler2D t,b,r;uniform float exposure,warp,time,ab,aspect,desat,vig;uniform vec3 flash,tint,sun;uniform vec2 rp;varying vec2 v;
vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(o*x,0.,1.);}
float circ(vec2 p,float r,float s){return 1.-smoothstep(r-s,r,length(p*vec2(aspect,1.)));}
void main(){vec2 d=v-.5;vec3 c;float e=ab*dot(d,d)+warp*.02;c.r=texture2D(t,v-d*e).r;c.g=texture2D(t,v).g;c.b=texture2D(t,v+d*e).b;
 if(warp>.001){vec3 s=vec3(0);float n=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));for(int i=0;i<10;i++){s+=texture2D(t,.5+d*(1.-warp*.55*(float(i)+n)/10.)).rgb;}c=mix(c,s*.1*(1.+warp),min(warp*2.,1.));}
 c+=texture2D(b,v).rgb*.115+(texture2D(r,v+vec2(1.,.35)*rp).rgb+texture2D(r,v+vec2(-.35,1.)*rp).rgb+texture2D(r,v+vec2(-1.,-.35)*rp).rgb+texture2D(r,v+vec2(.35,-1.)*rp).rgb)*.25;
 if(sun.z>0.){vec2 a=sun.xy-.5;c+=sun.z*(vec3(.30,.16,.06)*circ(v-.5+a*.42,.055,.02)*.10+vec3(.08,.20,.26)*circ(v-.5+a*.75,.10,.015)*.07+vec3(.20,.10,.24)*circ(v-.5-a*.45,.03,.01)*.12);c+=sun.z*vec3(.14,.20,.34)*exp(-abs((v.y-sun.y))*85.)*exp(-abs(v.x-sun.x)*2.6)*.5;}
 c*=exposure*(1.-.42*vig*smoothstep(.25,.95,length(d*vec2(1.15,1.))));c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),desat);c=aces(c*tint*.92)+flash;c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5)-.5)*.016;gl_FragColor=vec4(c,1.);}`);
const fxaaMat = fsPass({ t: { value: null }, p: { value: new THREE.Vector2() }, sharp: { value: .25 } }, `uniform sampler2D t;uniform vec2 p;uniform float sharp;varying vec2 v;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=texture2D(t,v).rgb,a=texture2D(t,v+vec2(-1.,-1.)*p).rgb,b=texture2D(t,v+vec2(1.,-1.)*p).rgb,c=texture2D(t,v+vec2(-1.,1.)*p).rgb,d=texture2D(t,v+vec2(1.,1.)*p).rgb;float lm=L(m),la=L(a),lb=L(b),lc=L(c),ld=L(d);float mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld)));
 if(mx-mn<.05){gl_FragColor=vec4(sharp>0.?clamp(m+(m-(a+b+c+d)*.25)*sharp,0.,1.):m,1.);return;}vec2 g=vec2(-((la+lb)-(lc+ld)),(la+lc)-(lb+ld));float k=1./(min(abs(g.x),abs(g.y))+max((la+lb+lc+ld)*.03125,.0078));g=clamp(g*k,-8.,8.)*p;
 vec3 r1=.5*(texture2D(t,v+g*(-.1667)).rgb+texture2D(t,v+g*.1667).rgb),r2=r1*.5+.25*(texture2D(t,v-g*.5).rgb+texture2D(t,v+g*.5).rgb);float l=L(r2);gl_FragColor=vec4(l<mn||l>mx?r1:r2,1.);}`);
// Catmull-Rom upscale from the adaptive render size to the canvas, clamped so it cannot ring
const upscaleMat = fsPass({ t: { value: null }, z: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 z;varying vec2 v;void main(){vec2 q=v*z,c=floor(q-.5)+.5,f=q-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;vec2 a=(c-1.)/z,m=(c+w2/w)/z,b=(c+2.)/z;
 vec4 s=vec4(texture2D(t,m).rgb,1.)*w.x*w.y+vec4(texture2D(t,vec2(m.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(t,vec2(a.x,m.y)).rgb,1.)*w0.x*w.y+vec4(texture2D(t,vec2(b.x,m.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(t,vec2(m.x,b.y)).rgb,1.)*w.x*w3.y;
 vec3 g=texture2D(t,c/z).rgb,h=texture2D(t,(c+vec2(1.,0.))/z).rgb,i=texture2D(t,(c+vec2(0.,1.))/z).rgb,j=texture2D(t,(c+1.)/z).rgb;gl_FragColor=vec4(clamp(s.rgb/s.a,min(min(g,h),min(i,j)),max(max(g,h),max(i,j))),1.);}`);
