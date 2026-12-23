/**
 * The 3D figure, drawn without a model file or a library: rounded shapes
 * described by their distance (signed distance fields), met by one ray per
 * pixel and lit by a small studio of soft boxes. One triangle covers the
 * canvas; everything else happens in the fragment shader. The uniforms are a
 * `FigurePose` (`../core/figure-pose.ts`).
 */

export const FIGURE_VERTEX = /* glsl */ `
attribute vec2 aCorner;
void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}
`;

export const FIGURE_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uTime,uBlink,uMouth,uSmile,uYaw,uPitch,uRoll,uBody,uPointL,uPointR,uGlow,uKick,uLean;
uniform vec2 uGaze;
uniform vec3 uHandL,uHandR,uFinger;
// the brand's mark on its chest: a picture, and how large it is (none: 0)
uniform sampler2D uMark;
uniform vec2 uMarkSize;
// how it arrives: turned around itself, its face and its mark still dark
uniform float uSpin,uWake,uMarkLit,uShine;
const vec3 INK=vec3(.105,.135,.185),SLATE=vec3(.050,.066,.098),GOLD=vec3(1.,.44,.0),PAPER=vec3(.90,.915,.94);
mat2 rot(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,-s,s,c);
}
float sph(vec3 p,float r) {
  return length(p)-r;
}
float ell(vec3 p,vec3 r) {
  float k=length(p/r);
  return k*(k-1.)/length(p/(r*r));
}
float rbox(vec3 p,vec3 b,float r) {
  vec3 q=abs(p)-b+r;
  return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;
}
float cap(vec3 p,vec3 a,vec3 b,float r) {
  vec3 pa=p-a,ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-r;
}
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2) {
  vec3 pa=p-a,ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  return length(pa-ba*h)-mix(r1,r2,h);
}
float cylx(vec3 p,float r,float h,float e) {
  vec2 d=vec2(length(p.yz)-r,abs(p.x)-h)+e;
  return min(max(d.x,d.y),0.)+length(max(d,0.))-e;
}
float tor(vec3 p,float R,float r) {
  vec2 q=vec2(length(p.xz)-R,p.y);
  return length(q)-r;
}
float smin(float a,float b,float k) {
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
vec2 mn(vec2 a,vec2 b) {
  return a.x<b.x?a:b;
}
vec3 whole(vec3 p) {
  p.xz=rot(uSpin)*p.xz;
  return p;
}
vec3 headP(vec3 p) {
  p-=vec3(uLean*.05,.18,0.);
  p.xy=rot(uRoll)*p.xy;
  p.xz=rot(uYaw)*p.xz;
  p.yz=rot(uPitch)*p.yz;
  return p;
}
vec3 bodyP(vec3 p) {
  p.xz=rot(uBody)*p.xz;
  return p;
}
// ids: 1 paper 2 ink glass 3 gold 4 suit 5 glove 6 glow
float torsoD(vec3 b) {
  float torso=cone(b,vec3(0.,-.40,0.),vec3(0.,-.66,0.),.215,.275);
  return smin(torso,ell(b-vec3(0.,-.70,.02),vec3(.285,.22,.265)),.1);
}
vec2 map(vec3 p) {
  p=whole(p);
  vec3 h=headP(p);
  float skull=rbox(h,vec3(.50,.40,.41),.33);
  vec2 r=vec2(skull,1.);
  float visor=rbox(h-vec3(0.,-.015,.085),vec3(.405,.292,.36),.235);
  r=mn(r,vec2(visor,2.));
  vec3 e=vec3(abs(h.x)-.505,h.y+.01,h.z+.01);
  r=mn(r,vec2(cylx(e,.15,.055,.045),3.));
  r=mn(r,vec2(cylx(e-vec3(.05,0.,0.),.085,.03,.02),4.));
  float sw=sin(uTime*2.1)*.03;
  r=mn(r,vec2(cap(h,vec3(0.,.38,-.02),vec3(sw,.56,-.03),.017),4.));
  r=mn(r,vec2(sph(h-vec3(sw,.60,-.03),.062),6.));
  vec3 b=bodyP(p);
  r=mn(r,vec2(torsoD(b),4.));
  r=mn(r,vec2(tor(b-vec3(0.,-.285,0.),.165,.05),3.));
  vec3 sR=vec3(.225,-.40,.02),sL=vec3(-.225,-.40,.02);
  vec3 eR=mix(sR,uHandR,.5)+vec3(.07,-.07,-.03),eL=mix(sL,uHandL,.5)+vec3(-.07,-.07,-.03);
  float aR=smin(cap(b,sR,eR,.072),cap(b,eR,uHandR,.066),.05),aL=smin(cap(b,sL,eL,.072),cap(b,eL,uHandL,.066),.05);
  r=mn(r,vec2(min(aR,aL),4.));
  vec3 cR=mix(eR,uHandR,.82),cL=mix(eL,uHandL,.82);
  r=mn(r,vec2(min(sph(b-cR,.082),sph(b-cL,.082)),3.));
  float gR=sph(b-uHandR,.108),gL=sph(b-uHandL,.108);
  vec3 tR=uHandR+normalize(vec3(-.75,.55,.45))*.115,tL=uHandL+normalize(vec3(.75,.55,.45))*.115;
  gR=smin(gR,cap(b,uHandR,tR,.043),.05);
  gL=smin(gL,cap(b,uHandL,tL,.043),.05);
  vec3 fd=normalize(uFinger);
  gR=smin(gR,cap(b,uHandR,uHandR+fd*(.09+.14*uPointR),.045),.04);
  gL=smin(gL,cap(b,uHandL,uHandL+fd*(.09+.14*uPointL),.045),.04);
  r=mn(r,vec2(min(gR,gL),5.));
  float k1=sin(uTime*1.7)*.05+uKick,k2=sin(uTime*1.7+1.9)*.05-uKick;
  vec3 lR=vec3(.125,-1.06,.03+k1),lL=vec3(-.125,-1.06,.03+k2);
  r=mn(r,vec2(min(cap(b,vec3(.115,-.80,0.),lR,.083),cap(b,vec3(-.115,-.80,0.),lL,.083)),4.));
  r=mn(r,vec2(min(ell(b-lR-vec3(.005,-.05,.045),vec3(.105,.083,.15)),ell(b-lL-vec3(-.005,-.05,.045),vec3(.105,.083,.15))),1.));
  r=mn(r,vec2(min(ell(b-lR-vec3(.005,-.105,.045),vec3(.108,.035,.155)),ell(b-lL-vec3(-.005,-.105,.045),vec3(.108,.035,.155))),3.));
  return r;
}
vec3 nrm(vec3 p) {
  vec2 e=vec2(1.,-1.)*.0012;
  return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
}
float shad(vec3 o,vec3 d) {
  float r=1.,t=.03;
  for(int i=0;i<18;i++) {
    float h=map(o+d*t).x;
    r=min(r,9.*h/t);
    t+=clamp(h,.02,.12);
    if(r<.01||t>1.6)break;
  }
  return clamp(r,0.,1.);
}
float ao(vec3 p,vec3 n) {
  float o=0.,s=1.;
  for(int i=1;i<5;i++) {
    float h=.045*float(i);
    o+=(h-map(p+n*h).x)*s;
    s*=.72;
  }
  return clamp(1.-1.9*o,0.,1.);
}
// a small studio: two soft boxes, a warm floor, a cool sky
vec3 env(vec3 d) {
  vec3 c=mix(vec3(.60,.56,.50),vec3(.86,.91,1.),smoothstep(-.5,.7,d.y));
  float a=smoothstep(.62,.80,d.y)*smoothstep(-.75,-.35,d.x)*smoothstep(.45,.05,d.x);
  c+=2.2*a;
  float b=smoothstep(.12,.0,abs(d.x-.80))*smoothstep(-.35,.0,d.y)*smoothstep(.75,.35,d.y);
  c+=1.3*b;
  return c;
}
float seg(vec2 p,vec2 a,vec2 b) {
  vec2 pa=p-a,ba=b-a;
  return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));
}
float faceD(vec2 q) {
  // eyes and mouth, in the head's front plane
  vec2 g=uGaze*vec2(.062,.045);
  vec2 e=vec2(abs(q.x-g.x)-.148,q.y-.035-g.y);
  float open=(1.-uBlink);
  float hy=.060*open;
  float hx=.052*(1.-smoothstep(0.,.35,open));
  float eye=length(max(abs(e)-vec2(hx,hy),0.))-mix(.016,.044,smoothstep(0.,.35,open));
  vec2 ar=e+vec2(0.,.030);
  float arc=(ar.y>0.?abs(length(ar)-.064):length(vec2(abs(ar.x)-.064,ar.y)))-.022;
  eye=mix(eye,arc,smoothstep(.6,.9,uSmile));
  vec2 m=q-vec2(g.x*.8,-.135+g.y*.7);
  float cur=m.y-(uSmile*.55+.35)*m.x*m.x*5.+.012;
  float line=max(abs(cur)-.014,abs(m.x)-.072);
  line=length(max(vec2(abs(m.x)-.062,abs(cur)-.004),0.))-.012;
  float mo=length(m*vec2(.62,1.)/vec2(1.,max(.16,uMouth*1.1)))-.040;
  mo*=max(.25,min(1.,uMouth*1.4));
  float mouth=mix(line,mo,smoothstep(.08,.22,uMouth));
  return min(eye,mouth);
}
void main() {
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec3 ro=vec3(0.,-.20,5.2),rd=normalize(vec3(uv*.50*.92,-1.));
  float t=3.9,mind=1e3,px=.46/uRes.y;
  vec2 h;
  bool hit=false;
  for(int i=0;i<72;i++) {
    vec3 p=ro+rd*t;
    h=map(p);
    float s=h.x/(t*px);
    mind=min(mind,s);
    if(h.x<.0009) {
      hit=true;
      break;
    }
    t+=h.x*.92;
    if(t>6.4)break;
  }
  if(!hit&&mind>1.) {
    gl_FragColor=vec4(0.);
    return;
  }
  vec3 p=ro+rd*t;
  if(!hit) {
    t=min(t,6.);
    p=ro+rd*t;
  }
  vec3 n=nrm(p),v=-rd;
  float id=h.y;
  vec3 L=normalize(vec3(-.55,.85,.75)),L2=normalize(vec3(.9,.15,.35));
  float sh=mix(.35,1.,shad(p+n*.01,L)),oc=ao(p,n);
  float df=max(dot(n,L),0.)*sh,wrap=max(dot(n,L)*.5+.5,0.);
  float fr=pow(1.-max(dot(n,v),0.),4.);
  vec3 rf=reflect(rd,n);
  vec3 H=normalize(L+v);
  vec3 base=PAPER,em=vec3(0.);
  float gloss=.18,ks=.55,sp=60.;
  vec3 wp=whole(p),hp=headP(wp),bp=bodyP(wp);
  if(id<1.5) {
    base=PAPER;
  }
  else if(id<2.5) {
    base=vec3(.009,.012,.020);
    gloss=.26;
    ks=1.0;
    sp=160.;
    if(hp.z>.1) {
      float d=faceD(hp.xy);
      float w=max(px*t*1.2,.003);
      float a=smoothstep(w,-w,d)*uWake;
      em=mix(vec3(0.),vec3(1.,.50,.035)*1.18,a);
      em+=vec3(1.,.40,.02)*.22*exp(-max(d,0.)*26.)*(1.-a)*uWake;
      base*=1.-a;
      gloss*=1.-.7*a;
    }
  }
  else if(id<3.5) {
    base=GOLD;
    gloss=.14;
    ks=.6;
  }
  else if(id<4.5) {
    base=SLATE;
    gloss=.07;
    ks=.22;
    sp=30.;
    // on the body only: an arm in front of it stays plain
    vec2 q=(bp.xy-vec2(0.,-.575))/max(uMarkSize,vec2(.001));
    if(uMarkSize.x>0.&&bp.z>.02&&abs(q.x)<.5&&abs(q.y)<.5&&abs(torsoD(bp))<.006) {
      vec4 m=texture2D(uMark,q+.5);
      vec3 ink=pow(m.rgb,vec3(2.2));
      float beam=exp(-pow((q.x+q.y*.25+.75-uShine*1.5)*7.,2.));
      base=mix(base,ink,m.a);
      em+=ink*m.a*(uMarkLit*(.34+.26*uGlow)+beam*1.6);
      gloss*=1.-.6*m.a;
    }
  }
  else if(id<5.5) {
    base=vec3(.95,.96,.98);
  }
  else {
    base=GOLD;
    em=vec3(1.,.45,.03)*(.25+.75*uGlow);
    gloss=.1;
  }
  vec3 sky=mix(vec3(.50,.47,.44),vec3(.80,.86,.98),n.y*.5+.5);
  vec3 c=base*(sky*.62*oc+vec3(1.,.97,.92)*(df*.86+wrap*.10*oc)+vec3(1.,.80,.50)*max(dot(n,L2),0.)*.16*oc);
  c+=env(rf)*(gloss*.20+fr*(.25+gloss*.8))*mix(.45,1.,oc)*(id>1.5&&id<2.5?.85:.55);
  c+=pow(max(dot(n,H),0.),sp)*ks*sh;
  c+=em;
  c=c/(1.+max(max(c.r,c.g),c.b)*.16);
  c=pow(clamp(c*1.06,0.,1.),vec3(.4545));
  float a=hit?1.:clamp(1.-mind,0.,1.);
  gl_FragColor=vec4(c*a,a);
}
`;
