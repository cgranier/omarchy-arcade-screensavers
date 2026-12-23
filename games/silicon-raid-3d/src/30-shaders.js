// ================================================================ shaders
// The board scrolls in +z under a fixed arena. Its pattern repeats every
// PERIOD units, so shadows and occlusion are baked once per sector.
const PERIOD = 2048, NEAR = 432, FH = 20, FAR = 1616;   // FH: height every craft and bullet flies at
const white1 = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white1.needsUpdate = true;
const col3 = () => new THREE.Color(0, 0, 0);
const U = {
  uTime: { value: 0 }, uScroll: { value: 0 }, uCam: { value: new V3() }, uSun: { value: new V3(.62, .62, -.35).normalize() }, uSunC: { value: col3() }, uShear: { value: new THREE.Vector2() },
  uAmbU: { value: col3() }, uAmbD: { value: col3() }, uFog: { value: col3() }, uFogG: { value: col3() }, uFogD: { value: .0011 }, uGlow: { value: col3() }, uGlow2: { value: col3() }, uZen: { value: col3() },
  uMask: { value: col3() }, uCopper: { value: col3() }, uSilk: { value: col3() }, uEm: { value: 1 }, uLight: { value: 0 },
  uTop: { value: white1 }, uShade: { value: white1 }, uLit: { value: white1 }, uRef: { value: white1 }, uLabels: { value: white1 },
  uWave: { value: -4000 }, uCut: { value: -4000 }, uEmp: { value: new THREE.Vector4(0, 0, -1, 0) }, uShock: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uStyle: { value: 0 }, uPower: { value: 1 }, uBeat: { value: 0 },
};
const SHADE = `
uniform float uTime,uScroll,uFogD,uEm,uWave,uCut,uPower,uLight,uBeat;uniform vec3 uCam,uSun,uSunC,uAmbU,uAmbD,uFog,uFogG,uGlow,uGlow2,uZen;uniform vec2 uShear;uniform vec4 uEmp;
uniform sampler2D uTop,uShade,uLit,uRef;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec3 sky(vec3 d){float h=d.y;float f=pow(max(-d.z,0.),6.);vec3 c=mix(uFog,uZen,smoothstep(-.02,.55,h));return c+uFogG*f*exp(-abs(h-.07)*5.);}
vec3 fogged(vec3 c,vec3 w){vec3 r=w-uCam;float d=length(r);r/=d;float a=1.-exp(-pow(d*uFogD,2.)*(1.+.6*exp(-max(w.y,0.)*.03)));return mix(c,sky(vec3(r.x,max(r.y,0.)*.4+.01,r.z)),clamp(a,0.,1.));}
float power(vec2 p){float e=uPower;if(uEmp.z>0.){float d=length(p-uEmp.xy),b=h1(floor(vec2(p.x,p.y-uScroll)/64.)),t=1.-uEmp.w-b*.8,k=t<=0.?0.:t<.16?step(.5,fract(t*31.)):1.;e*=mix(1.,k,step(d,uEmp.z))+exp(-pow((d-uEmp.z)*.05,2.))*6.*min(1.,uEmp.w*3.);}return e;}
vec2 occl(vec3 w){vec2 bc=vec2(w.x/1280.+.5,(w.z-uScroll+1616.)/2048.),sc=bc+uShear*w.y/vec2(1280.,2048.),px=vec2(.9/1280.,.9/2048.);float hh=w.y+1.4,sh=.5*(step(texture2D(uShade,sc+px).r,hh)+step(texture2D(uShade,sc-px).r,hh));
 float a1=texture2D(uTop,bc,2.5).r-w.y,a2=texture2D(uTop,bc,4.5).r-w.y;return vec2(sh,1./(1.+max(a1,0.)*.07+max(a2,0.)*.045));}
vec3 shade(vec3 w,vec3 n,vec3 alb,float ro,float me,vec3 em,float ground,vec2 oc){float sh=oc.x,ao=oc.y;
 vec3 v=normalize(uCam-w);float nv=max(dot(n,v),.001);vec2 lp=w.xz/400.+.5;
 float at=1./(1.+pow((w.y-20.)*.032,2.));vec4 L=texture2D(uLit,lp+n.xz*.035);vec3 lit=L.rgb*(.30+.70*max(ground,abs(n.y)*.6))*at;float dyn=1.-ground*.62*min(texture2D(uRef,lp).a,1.);
 vec3 dif=uSunC*max(dot(n,uSun),0.)*sh*dyn+(mix(uAmbD,uAmbU,n.y*.5+.5)+uAmbU*(1.-ground)*(.9*max(n.z,0.)+.35))*ao*mix(1.,dyn,.5)+lit;
 vec3 f0=mix(vec3(.04),alb,me),r=reflect(-v,n);float fr=pow(1.-nv,5.)*(1.-ro*.75);vec3 F=f0+(1.-f0)*fr;
 vec3 h=normalize(v+uSun);float a=ro*ro,q=max(dot(n,h),0.);q=q*q*(a*a-1.)+1.;float D=a*a/(3.1416*q*q);
 vec3 env=r.y>0.?sky(r)*(1.+2.*smoothstep(.72,.95,r.y+.1*r.x)*(1.-ro)):mix(uAmbD,uFog,.5)*.6;
 vec3 rl=vec3(0.);if(n.y>.5){float t=max(20.-w.y,0.)/max(r.y,.12);rl=texture2D(uRef,(w.xz+r.xz*t)/400.+.5,ro*4.).rgb*step(w.y,19.);}else rl=lit*.5;
 vec3 c=alb*(1.-me)*dif+F*(env*(.35+.65*ao)+rl*(1.-ro*.6)*1.6+lit*me*.5)+uSunC*F*min(D*.25,12.)*sh*dyn*max(dot(n,uSun),0.);
 return c+em*power(w.xz);}
`;
const mat = (o) => new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: Object.assign({}, U, o.uniforms || {}) }));

// Rises out of the board as the build wave passes, with a small overshoot
const BUILD = `float build(float z,float s){float t=clamp((z-uWave)/170.-s*.35,0.,1.);float q=t-1.;return t<=0.?0.:1.+2.6*q*q*q+1.6*q*q;}`;
// Wreckage is animated here: iHit = (time of the hit, direction, how it breaks, random).
// 1 topples about its base edge, 2 is thrown clear, 3 is crushed, 4 only burns out.
const RUIN = `float wreck(inout vec3 p,inout vec3 q){float ag=iHit.z>0.?uTime-iHit.x:-1.;if(ag<=0.)return -1.;vec2 d=vec2(cos(iHit.y),sin(iHit.y)),e=vec2(-d.y,d.x);
 if(iHit.z<1.5){float u=ag/(.55+iScl.y*.006),a=u<1.?1.5*pow(u,2.4):1.5-.13*abs(sin((u-1.)*8.))*exp(-(u-1.)*4.),hw=.5*dot(abs(d),iScl.xz),c=cos(a),s=sin(a),l=dot(p.xz,d)-hw,m=dot(p.xz,e),y=p.y;p.y=max(y*c-l*s,.3);p.xz=d*(l*c+y*s+hw)+e*m;l=dot(q.xz,d);m=dot(q.xz,e);y=q.y;q.y=y*c-l*s;q.xz=d*(l*c+y*s)+e*m;}
 else if(iHit.z<2.5){float u=min(ag/(.7+iHit.w*.6),1.),a=u*(5.+iHit.w*8.),c=cos(a),s=sin(a),h=iScl.y*.5,l=dot(p.xz,d),m=dot(p.xz,e),y=p.y-h;p.y=max(y*c-l*s+h,.2)+(30.+70.*iHit.w)*4.*u*(1.-u);p.xz=d*(l*c+y*s+(26.+80.*fract(iHit.w*7.))*u)+e*m;l=dot(q.xz,d);m=dot(q.xz,e);y=q.y;q.y=y*c-l*s;q.xz=d*(l*c+y*s)+e*m;}
 else if(iHit.z<3.5){float u=smoothstep(0.,.18,ag);p.y*=mix(1.,.26+.24*iHit.w,u)*(1.+.25*u*sin(p.x*.7+iHit.w*9.)*sin(p.z*.6));p.xz*=1.+.16*u;}
 return ag;}`;
const cityMat = (o) => mat({
  defines: Object.assign({}, o && o.rotor ? { ROTOR: 1 } : {}, o && o.bake ? { BAKE: 1 } : {}),
  uniforms: { uBakeZ: { value: 0 }, uBakeS: { value: new THREE.Vector2() } },
  vertexShader: `attribute vec3 aCol,aMat;attribute vec2 aLab;attribute vec4 iPos,iScl,iCol,iHit;attribute float iRot;uniform float uScroll,uWave,uTime,uBakeZ;uniform vec2 uBakeS;varying vec3 w,n,c;varying vec4 m;varying vec3 lab;varying float hy;${BUILD}
${RUIN}
void main(){vec3 p=position,q=normal;
#ifdef ROTOR
 float ra=uTime*(7.+iPos.w*5.)+iPos.w*40.,rc=cos(ra),rs=sin(ra);p.xz=mat2(rc,-rs,rs,rc)*p.xz;q.xz=mat2(rc,-rs,rs,rc)*q.xz;
#endif
 p*=iScl.xyz;q=normalize(q/iScl.xyz);float co=cos(iRot),si=sin(iRot);p.xz=mat2(co,-si,si,co)*p.xz;q.xz=mat2(co,-si,si,co)*q.xz;float ag=wreck(p,q);
#ifdef BAKE
 vec3 b=vec3(iPos.x+p.x,iPos.y+p.y,iPos.z+p.z+uBakeZ);hy=b.y;gl_Position=vec4((b.x+uBakeS.x*b.y)/640.,(b.z+uBakeS.y*b.y)/1024.-1.,1.-b.y/220.,1.);
#else
 float z=mod(iPos.z+uScroll,2048.)-1616.,g=build(z,iPos.w);if(g<=0.){gl_Position=vec4(0.,0.,-9.,1.);return;}hy=ag>0.?1.+exp(-ag*.4):0.;p.y*=g;
 w=vec3(iPos.x+p.x,iPos.y*g+p.y,z+p.z);n=q;c=aMat.z<0.?iCol.rgb:aCol;m=vec4(aMat.xy,max(aMat.z,0.),iCol.a+exp(-max(z-uWave,0.)*.012)*step(-1700.,uWave)*3.);if(ag>0.)m.z*=ag<.55?step(.5,fract(ag*17.+iHit.w*9.)):0.;lab=vec3(aLab,iScl.w);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
#endif
}`,
  fragmentShader: o && o.bake ? `varying float hy;void main(){gl_FragColor=vec4(hy,0.,0.,1.);}` : `${SHADE}uniform sampler2D uLabels;varying vec3 w,n,c;varying vec4 m;varying vec3 lab;varying float hy;
void main(){vec3 a=c;float ro=m.x,me=m.y;if(lab.x>=0.){vec2 q=vec2((mod(lab.z,4.)+lab.x)/4.,1.-(floor(lab.z/4.)+1.-lab.y)/16.);float t=texture2D(uLabels,q).r;a=mix(a,vec3(.72),t*.8);ro=mix(ro,.7,t);me*=1.-t;}
 float k=fract(m.w);vec3 g=mix(uGlow,uGlow2,step(.5,k));vec3 em=g*m.z*(floor(m.w)*.32+.30)*uEm*(.8+.2*sin(uTime*2.+w.z*.05)+uBeat*.6);if(m.w>2.5)em+=g*(m.w-2.)*.10;if(hy>.5){float h=hy-1.;a*=.30;ro=min(1.,ro+.3);vec2 e=vec2(w.x+w.y*.7,w.z-uScroll+w.y*.6);float f=sin(e.x*.62+sin(e.y*.41)*1.9)*sin(e.y*.55+sin(e.x*.37)*2.1);em+=vec3(2.6,.50,.06)*h*h*smoothstep(.13,.0,abs(f))*(.35+.65*h1(floor(e*.12)));}
 gl_FragColor=vec4(fogged(shade(w,normalize(n),a,ro,me,em,0.,occl(w)),w),1.);}`,
});
// Craft, turrets, bosses, debris: ordinary instance matrices plus tint, glow and hit flash
const dynMat = mat({
  vertexShader: `attribute vec3 aCol,aMat;attribute vec4 iCol,iGl;varying vec3 w,n,c;varying vec4 m;varying vec3 g;
void main(){vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;mat3 k=mat3(instanceMatrix);n=normalize(k*(normal/vec3(dot(k[0],k[0]),dot(k[1],k[1]),dot(k[2],k[2]))));c=aMat.z<0.?iCol.rgb:aCol;m=vec4(aMat.xy,max(aMat.z,0.),iCol.a);g=iGl.rgb;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `${SHADE}varying vec3 w,n,c;varying vec4 m;varying vec3 g;void main(){vec3 q=normalize(n),v=normalize(uCam-w);float rim=pow(1.-max(dot(q,v),0.),3.);vec3 s=shade(w,q,mix(c,vec3(1.),m.w*.18),m.x,m.y,vec3(0.),0.,vec2(1.,1.));s+=g*(m.z*2.6+rim*.22)+mix(g,vec3(1.),.5)*m.w*.35;gl_FragColor=vec4(fogged(s,w),1.);}`,
});
// The copper pattern never changes within a sector, so it is drawn once into two
// textures as distances (crisp at any zoom) and the board only reads them back.
const patMat = (second) => new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: second ? { SECOND: 1 } : {}, uniforms: { uW: { value: new THREE.Vector2(1, 1) }, uStyle: U.uStyle, uShade: U.uShade, uTop: U.uTop },
  vertexShader: `varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `uniform float uStyle;uniform vec2 uW;uniform sampler2D uShade,uTop;varying vec2 v;float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float jog(float y,float T,float A){float t=abs(mod(y,T)-T*.5)-T*.25;return clamp(t,-A,A);}
// Parallel copper with 45 degree jogs. x: distance to a line, y: distance to a via ring, z: random per line
vec3 traces(vec2 p,float P,float T,float A,float dens){
 float x=p.x+jog(p.y,T,A)+jog(p.y+T*.37,T*4.,A*1.6),id=floor(x/P),y=p.y+floor(h1(vec2(id,3.))*16.)*T*.5,L=T*(1.+floor(h1(vec2(id,7.))*3.)),s=floor(y/L),on=step(h1(vec2(id,s)),dens),nx=step(h1(vec2(id,s+1.)),dens),pv=step(h1(vec2(id,s-1.)),dens),u=y-s*L,m=P*.42;
 float d=abs(x-(id+.5)*P);float l=d;if(pv<.5)l=length(vec2(d,max(m-u,0.)));if(nx<.5&&u>L*.5)l=length(vec2(d,max(m-(L-u),0.)));if(on<.5)l=9.;
 float a=pv<.5?length(vec2(d,u-m)):9.,b=nx<.5?length(vec2(d,L-u-m)):9.,q=on<.5?9.:abs(min(a,b)-P*.23)-P*.09;return vec3(l,q,h1(vec2(id,s+11.)));}
void main(){vec2 p=vec2((v.x-.5)*1280.,v.y*2048.);vec3 a,b;
 if(uStyle<.5){a=traces(p,9.,128.,14.,.66);b=traces(p.yx+31.,14.,210.,12.,.30);}else if(uStyle<1.5){a=traces(p,7.,128.,10.,.80);b=traces(p.yx+9.,20.,260.,8.,.22);}
 else if(uStyle<2.5){a=traces(p,24.,256.,26.,.72);b=traces(p.yx+77.,17.,220.,14.,.34);}else{a=traces(p,6.,64.,0.,.70);b=traces(p.yx,12.,128.,0.,.45);}
 vec2 zc=p/vec2(118.,256.);float z1=h1(floor(zc)+uStyle*7.),pour=step(z1,.36)*step(uStyle,2.5);vec2 ze=abs(fract(zc)-.5)*vec2(118.,256.);float edge=min(59.-ze.x,128.-ze.y),in1=pour*clamp(edge-4.,0.,1.);if(in1>.5)a.xy=b.xy=vec2(9.);if(z1<.45)b.xy=vec2(9.);
 vec2 sv=(fract(p/16.)-.5)*16.;vec2 cc=abs(fract((p-sv)/vec2(118.,256.))-.5)*vec2(118.,256.);float st=in1*step(9.,min(59.-cc.x,128.-cc.y))>.5?abs(length(sv)-1.8)-.7:9.;
#ifdef SECOND
 vec2 sk=abs(fract(p/vec2(340.,512.))-.5)*vec2(340.,512.);float silk=min(sk.y<214.?abs(sk.x-150.):9.,sk.x<150.?abs(sk.y-214.):9.);vec2 sc=vec2(v.x,v.y);float sh=0.;for(int i=0;i<12;i++){float t=float(i)*2.4,q=sqrt(float(i)/12.)*2.6;sh+=step(texture2D(uShade,sc+vec2(cos(t),sin(t))*q/vec2(1280.,2048.)).r,1.4)/12.;}
 float a1=texture2D(uTop,v,2.5).r,a2=texture2D(uTop,v,4.5).r,ao=1./(1.+a1*.07+a2*.045);vec2 ht=abs(fract(vec2(p.x+p.y,p.x-p.y)/11.)-.5)*11.;float hatch=1.-smoothstep(.9,1.9,min(ht.x,ht.y));gl_FragColor=vec4(in1*(edge<6.5||st<1.6?1.:hatch),silk/8.,sh,ao);
#else
 gl_FragColor=vec4(a.x/8.,b.x/8.,min(min(a.y,b.y),st)/8.+.25,a.x<uW.x+1.3||b.x>uW.y+1.6?a.z*.49:.51+b.z*.49);
#endif
}`,
});
const floorMat = mat({
  uniforms: { uP1: { value: white1 }, uP2: { value: white1 }, uW: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: `${SHADE}uniform sampler2D uP1,uP2;uniform vec2 uW;uniform vec3 uMask,uCopper,uSilk;uniform vec4 uShock[4];uniform float uStyle;varying vec3 w;float seg(float d,float r,float f){return clamp((r-d)/f+.5,0.,1.);}
void main(){if(w.z<uCut)discard;vec2 p=vec2(w.x,w.z-uScroll),t=vec2(p.x/1280.+.5,(p.y+1616.)/2048.);float d=length(uCam-w);vec3 vd=(uCam-w)/d;float f=d*.0011/max(vd.y,.09)+.12;vec4 a=texture2D(uP1,t),b=texture2D(uP2,t);
 float big=smoothstep(26.,3.,f),la=seg(a.x*8.,uW.x,f),lb=seg(a.y*8.,uW.y,f)*(1.-la),via=seg((a.z-.25)*8.,0.,f),cu=max(max(la,lb),b.r*.42);
 float vert=step(a.w,.495),hs=vert>.5?a.w*2.04:a.w*2.-1.,run=vert>.5?p.y:p.x,ph=fract(run/420.*(fract(hs*7.3)>.35?1.:-1.)-uTime*(.10+fract(hs*13.7)*.25)+fract(hs*31.1)),pu=max(la,lb*step(uW.x+1.6,a.x*8.))*exp(-(1.-ph)*16.);
 vec3 alb=mix(uMask,uCopper,cu*.75);float me=cu*.35,ro=mix(.30,.36,cu);
 if(uStyle>2.5){vec2 g=abs(fract(p/64.)-.5)*64.;float gr=max(seg(32.-g.x,1.1,f),seg(32.-g.y,1.1,f));vec3 ir=.5+.5*cos(6.28*(dot(vd.xz,vec2(1.1,.7))+h1(floor(p/64.))*.35+p.x*.002)+vec3(0.,2.1,4.2));alb=mix(alb*.5+ir*.055*(1.-uLight*.4),vec3(.55,.42,.2),gr*.6);me=.75;ro=.17;}
 alb=mix(alb,vec3(.80,.56,.22),via);me=mix(me,1.,via);alb=mix(alb,uSilk,seg(b.g*8.,.6,f)*.26);
 float rail=seg(abs(abs(w.x)-124.),.9,f)+.5*seg(abs(abs(w.x)-128.),.4,f);   // the playfield edge is a pair of live rails
 vec3 em=(uGlow*(la*.030+lb*.016)+mix(uGlow2,uGlow,vert)*pu*3.4+uGlow*via*.02)*uEm*big+uGlow*rail*(.55+uBeat)*uEm;
 for(int i=0;i<4;i++){vec4 s=uShock[i];if(s.w>0.){float r=length(w.xz-s.xy);em+=(uGlow*.12+uGlow2*(cu+via)*1.6)*s.w*exp(-pow((r-s.z)*.11,2.))*uEm;}}
 if(uWave>-1700.)em+=uGlow*exp(-abs(w.z-uWave)*.018)*(.25+cu*3.)*uEm;
 vec3 c=shade(w,vec3(0.,1.,0.),alb,ro,me,em,1.,b.ba);gl_FragColor=vec4(fogged(c,w),1.);}`,
});
// Inside the case: a colossal intake fan turning in front of the light
const backMat = mat({
  depthWrite: false, uniforms: { uInv: { value: new M4() }, uVoid: { value: 0 } },
  vertexShader: `uniform mat4 uInv;varying vec3 d;void main(){vec4 a=uInv*vec4(position.xy,1.,1.),b=uInv*vec4(position.xy,-1.,1.);d=a.xyz/a.w-b.xyz/b.w;gl_Position=vec4(position.xy,1.,1.);}`,
  fragmentShader: `${SHADE}uniform float uVoid;varying vec3 d;void main(){vec3 r=normalize(d);vec3 c=sky(r);float below=step(r.y,0.);if(r.z<0.){vec2 p=r.xy/-r.z;p.y-=.20;float R=length(p)/.30,a=atan(p.y,p.x),e=fwidth(R)*1.2+.002;
 float disc=smoothstep(1.+e,1.-e,R);float an=a+uTime*.55+R*.9,bl=abs(fract(an*7./6.2832)-.5)*2.,blade=smoothstep(.62,.55,bl+.12*R)*smoothstep(.24-e,.24+e,R)*smoothstep(.95+e,.95-e,R),hub=smoothstep(.26+e,.26-e,R),frame=smoothstep(.985-e,.985+e,R)*smoothstep(1.10+e,1.10-e,R);
 float spokes=smoothstep(.018,.010,abs(sin(a*2.+.785))*R*.35)*step(R,1.);vec3 light=(uFogG*1.5+uGlow*.5)*(.30+1.1*exp(-R*2.6)+.25*max(-p.y,0.));c=mix(c,light,disc);c=mix(c,uFog*.30+uFogG*.10,max(blade*.93,spokes));c=mix(c,uFog*.22,max(hub,frame));
 c+=uGlow*(smoothstep(.02,0.,abs(R-1.05))+smoothstep(.012,0.,abs(R-.2)))*2.2*uEm;vec2 q=p/.30*14.;if(max(abs(q.x),abs(q.y))<2.3){vec2 g=floor((q/4.2+.5)*11.);vec2 k=abs(g-5.);float m=max(k.x,k.y),on=(mod(m,2.)>.5&&!(m<4.&&g.x==5.&&mod(m,4.)>2.))?1.:0.;c+=uGlow2*on*1.4*uEm;}
 c+=uFogG*exp(-R*1.5)*.55;}
 vec2 g=r.xz/max(r.y,.02);float gl=max(smoothstep(.03,.0,abs(fract(g.x*1.6)-.5)-.0),0.);c+=uGlow*gl*.05*smoothstep(.12,.7,r.y)*uEm;
 c=mix(c,uFog*.25,uVoid);gl_FragColor=vec4(c,1.);}`,
});
// Everything that glows: orbs, streaks, flat rings and discs in one draw call
const glyphMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uCam: U.uCam, uTime: U.uTime },
  vertexShader: `attribute vec3 a,b;attribute vec4 col,par;uniform vec3 uCam;varying vec2 v;varying vec4 c,q;varying float len;void main(){c=col;q=par;v=position.xy;vec3 w;float s=par.x;len=1.;
 if(par.y<.5||par.y>4.5){vec4 o=viewMatrix*vec4(a,1.);o.xy+=position.xy*s;gl_Position=projectionMatrix*o;return;}
 if(par.y<1.5){vec3 d=b-a;len=length(d);d=len>.001?d/len:vec3(0.,0.,1.);vec3 e=normalize(cross(d,uCam-(a+b)*.5));w=mix(a,b,position.y*.5+.5)+d*position.y*s+e*position.x*s;len=len/s*.5+1.;}
 else if(par.y<3.5)w=a+vec3(position.x*s,0.,position.y*s*(b.z>0.?b.z:1.));
 else {vec3 d=b-a;w=mix(a,b,position.x*.5+.5);w.y+=(position.y*.5+.5)*s;}
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader: `uniform float uTime;varying vec2 v;varying vec4 c,q;varying float len;void main(){float a=0.,k=0.;vec3 o=c.rgb;
 if(q.y<.5){float r=length(v);if(r>1.)discard;float core=smoothstep(.38,.22,r),rim=smoothstep(.68,.60,r)*(1.-core),dark=smoothstep(1.,.70,r);o=vec3(1.,.98,.95)*core*q.z+c.rgb*rim*2.3;a=max(max(core,rim)*.98,dark*.62);}
 else if(q.y<1.5){float y=v.y*len,e=max(abs(y)-(len-1.),0.),r=length(vec2(v.x,e));if(r>1.)discard;float core=smoothstep(.42,.24,r),g=pow(1.-r,1.8);o=(vec3(1.)*core*q.z+c.rgb*g*1.5)*c.a;a=core*c.a*q.w;}
 else if(q.y<2.5){float r=length(v),d=abs(r-(1.-q.z)),l=smoothstep(q.z,q.z*.4,d);if(q.w>0.){float s=fract(atan(v.y,v.x)*q.w/6.2832+uTime*.6);l*=step(.35,s);}o=c.rgb*l*c.a;a=l*c.a*.35;}
 else if(q.y<3.5){vec2 z=abs(v);float e=max(z.x,z.y),l=smoothstep(1.-q.z,1.,e);float ch=q.w>0.?step(.5,fract(v.y*q.w+z.x*1.2-uTime*2.5))*.55:0.;o=c.rgb*(l+.16+ch*.35)*c.a;a=c.a*(.12+l*.4);}
 else if(q.y<4.5){float y=v.y*.5+.5,l=mix(q.z,q.w,v.x*.5+.5);o=c.rgb*l*(.35+1.8*smoothstep(.86,1.,y)+.5*smoothstep(.12,0.,y));a=l*.25;}
 else {float r=length(v);if(r>1.)discard;o=c.rgb*pow(1.-r,2.4)*c.a;}
 gl_FragColor=vec4(o,a);}`,
});
// Additive pools of light seen from above. Alpha carries craft shadows.
const poolMat = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { k: { value: new THREE.Vector2(1, 0) } },
  vertexShader: `attribute vec4 e;attribute vec4 col;uniform vec2 k;varying vec2 v;varying vec4 c;void main(){v=position.xy;c=col;float r=col.a>0.?e.z:mix(e.w,e.z,k.x);c.rgb*=mix(1.,1.,k.x);gl_Position=vec4(e.xy/200.+position.xy*r/200.,0.,1.);}`,
  fragmentShader: `uniform vec2 k;varying vec2 v;varying vec4 c;void main(){float r=length(v);if(r>1.)discard;float g=1.-r*r;g*=g;gl_FragColor=vec4(c.rgb*g*mix(2.4,1.,k.x),c.a*g*1.3);}`,
});
// The live 2D frame, hung in space. Undoes the tone curve so its colours survive.
const pageMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, uniforms: { t: { value: null }, uCut: { value: 400 }, uTime: U.uTime, uGlow: U.uGlow, oi: { value: new THREE.Matrix3() }, ai: { value: new THREE.Matrix3() }, uEdge: { value: 0 } },
  vertexShader: `varying vec2 v;varying vec3 w;void main(){v=uv;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D t;uniform mat3 oi,ai;uniform float uCut,uTime,uEdge;uniform vec3 uGlow;varying vec2 v;varying vec3 w;void main(){float j=sin(floor(w.x/6.)*12.9+floor(uTime*24.))*5.+sin(floor(w.x/17.)*3.1)*7.;float e=uCut+j*uEdge-w.z;if(e<0.)discard;vec3 y=min(pow(texture2D(t,v).rgb,vec3(2.2)),vec3(.93));y=clamp(oi*y,0.,.96);
 vec3 a=1.-y*.983729,b=.0245786-y*.432951,c=.000090537+y*.238081;vec3 x=ai*((-b+sqrt(max(b*b+4.*a*c,0.)))/(2.*a));x/=.92;gl_FragColor=vec4(x+uGlow*exp(-e*.14)*4.*uEdge,1.);}`,
});
{ const A3 = new THREE.Matrix3().set(.59719, .35458, .04823, .076, .90834, .01566, .0284, .13383, .83777), O3 = new THREE.Matrix3().set(1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602); pageMat.uniforms.ai.value.copy(A3).invert(); pageMat.uniforms.oi.value.copy(O3).invert(); }
