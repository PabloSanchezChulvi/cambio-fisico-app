// El cuerpo, los aparatos y las cifras. WebGL2 sin librerías.
// La malla (cuerpo.bin) se mueve con el esqueleto de gestos.js. Encima vive un enjambre de partículas que nace de su superficie: un muelle las lleva del cuerpo a la cifra y de vuelta.
import { crearGesto } from './gestos.js'
export const GRUPOS = 'otro pecho espalda deltoide_anterior deltoide_lateral deltoide_posterior biceps triceps abdomen cuadriceps isquios gluteo gemelo antebrazo piel'.split(' ')
const NG = GRUPOS.length, MAXC = 24

const CARNE = `
uniform highp sampler2D hue; const float TALLA = 32767./32000.;
vec3 ap(int b, int f, vec4 p){ b *= 3; return vec3(dot(texelFetch(hue,ivec2(b,f),0),p), dot(texelFetch(hue,ivec2(b+1,f),0),p), dot(texelFetch(hue,ivec2(b+2,f),0),p)); }
vec3 carne(vec4 p, vec2 ls, int f){ float i = min(floor(ls.y/40.),5.); int b = int(ls.x+.5)*7+int(i); return mix(ap(b,f,p),ap(b+1,f,p),clamp(ls.y/40.-i,0.,1.)); }`
const FIBRA = `
uniform highp sampler2D fib_; vec4 tab(float i, int k){ return texelFetch(fib_,ivec2(int(i+.5),k),0); }
vec3 uni(vec3 v){ return v*inversesqrt(max(dot(v,v),1e-8)); }
vec3 haz(vec3 o, vec3 n, vec4 a, vec3 c){ vec3 f = a.xyz; if(a.w>.5){ f -= o; f -= c*dot(f,c); } f -= n*dot(f,n); f = uni(f); return f.y<0.?-f:f; }   // hacia dónde corre la fibra en este punto
vec3 madeja(vec3 o, vec4 a, vec3 c){ if(a.w>.5){ vec3 d = o-a.xyz; d -= c*dot(d,c); float l = max(length(d),.03); return d/l*(44.+l*7.); } o -= c; return o*190. - a.xyz*dot(o,a.xyz)*183.; }   // espacio estirado a lo largo de la fibra
`
const RUIDO = `
float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`
const LUCES = `
vec3 brasa(float x){ return vec3(.80,.045,.03)*smoothstep(0.,.4,x) + vec3(.42,.24,.02)*smoothstep(.25,.85,x) + vec3(.12,.38,.12)*smoothstep(.65,1.2,x) + vec3(.05,.28,.55)*smoothstep(1.,1.6,x); }
// estudio: una ventana grande arriba a la izquierda, una tira azul a la derecha y otra detrás
vec3 estudio(vec3 r){
  vec3 a = normalize(vec3(-.55,.50,.67)), x = normalize(cross(vec3(0,1,0),a)), y = cross(a,x); float d = dot(r,a); vec2 w = vec2(dot(r,x),dot(r,y))/max(d,.05); float v = d>.05 ? smoothstep(.62,.10,abs(w.x))*smoothstep(1.05,.35,abs(w.y))*(.5+.5*smoothstep(-.8,.7,w.y)) : 0.;
  vec3 h = normalize(vec3(r.x,r.y*.4,r.z)); float tira = pow(max(dot(h,normalize(vec3(.95,.05,-.02))),0.),16.), otra = pow(max(dot(h,normalize(vec3(-.90,0.,-.40))),0.),22.), alta = smoothstep(.70,.98,dot(r,normalize(vec3(.1,.97,-.15))));
  return vec3(.92,.96,1.)*v*v*3.6 + vec3(.09,.34,1.)*tira*2.6 + vec3(1.,.40,.17)*otra*1.5 + vec3(.6,.75,1.)*alta*.8 + vec3(.020,.032,.056)*(r.y*.5+.6); }`

const MALLA_V = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec2 ls; layout(location=2) in vec3 n; layout(location=3) in float g; layout(location=4) in float im; layout(location=5) in float ao;
uniform float asp, esc, t, suelo, espejo; uniform mat3 rot; uniform vec3 foco, sitio; uniform float calor[${NG}], frio[${NG}];
out float vE; out vec3 vN, vF, vO, vN0, vP; flat out vec4 vA; flat out vec3 vC; out vec4 vD;${CARNE}${FIBRA}
void main(){
  int k = int(g+.5); float c = calor[k]; vec3 o = p*TALLA; vD = vec4(c, frio[k], ao, k==14?0.:k==0?.55:1.);
  vec3 b = carne(vec4(o+n*c*(.006+.0025*sin(t*3.+o.y*9.)),1.), ls, 0);
  vec3 nn = carne(vec4(n,0.),ls,0); vE = 1.; if(espejo>.5){ vE = .42*exp(-max(b.y-suelo,0.)*3.4)*smoothstep(suelo-.03,suelo,b.y); b.y = 2.*suelo-b.y; nn.y = -nn.y; }
  vec3 q = rot*(b-foco)*esc + sitio; vP = q; vN = rot*nn; vA = tab(im,0); vC = tab(im,1).xyz; vF = rot*carne(vec4(haz(o,n,vA,vC),0.),ls,0); vO = o; vN0 = n;
  float w = (3.2-q.z)/3.2; gl_Position = vec4(q.x/asp, q.y, -q.z*.3*w, w);
}`
const MALLA_F = `#version 300 es
precision highp float;
in float vE; in vec3 vN, vF, vO, vN0, vP; flat in vec4 vA; flat in vec3 vC; in vec4 vD; out vec4 o;
uniform float t, mez, polvo, corte, brillo;${FIBRA}${RUIDO}${LUCES}
void main(){
  float borde = n3(vO*34.)*.65+n3(vO*95.)*.35, l = smoothstep(0.,1.,mez*1.7-borde*.7), hueco = max(l-.5, polvo*2.3-borde-.12); if(hueco>0.) discard;
  vec3 n = uni(vN), v = normalize(vec3(0.,0.,3.2)-vP), f = uni(vF); float cal = vD.x, mus = vD.w, ao = vD.z*vD.z*(3.-2.*vD.z);
  // estrías: ruido muy estirado a lo largo de la fibra, sin aguas porque cada músculo lleva su propio espacio
  vec3 f0 = haz(vO,uni(vN0),vA,vC), b0 = cross(uni(vN0),f0), q = madeja(vO,vA,vC), q2 = madeja(vO+b0*.0028,vA,vC); float nit = 1.-smoothstep(.45,1.3,length(fwidth(q))), w = dot(vO,f0)*7.;
  float e1 = n3(q), e2 = n3(q*.3+9.), fib = mix(.5,e1,nit)*.5+e2*.5, dd = (n3(q2)-e1)*nit + (n3(q2*.3+9.)-e2)*1.6;
  n = uni(n + cross(n,f)*dd*.36*mus);
  float nv = clamp(dot(n,v),0.,1.), fr = pow(1.-nv,4.)*smoothstep(-.45,.02,dot(n,v))*smoothstep(-.3,.1,dot(uni(vN),v));
  vec3 base = mix(vec3(.036,.044,.064), vec3(.042,.054,.082)*(.40+1.2*fib), mus);
  float k1 = max(0.,dot(n,normalize(vec3(-.55,.62,.55)))), k2 = max(0.,dot(n,normalize(vec3(.95,.1,-.1))));
  vec3 c = base*(k1*2.3*vec3(.86,.93,1.) + k2*k2*vec3(.2,.65,1.9)*1.6 + .22) * (.12+.88*ao);
  c += estudio(reflect(-v,n))*(.13+.87*fr)*(.06+.94*ao)*mix(.62,1.15,fib);
  // el calor corre por dentro de la fibra
  float corre = pow(.5+.5*sin(w*2.2-t*3.4+e2*7.),2.), hilo = pow(fib,1.9), temp = cal*(.10+1.30*hilo+.42*corre*fib)*(.30+.45*nv+.55*k1)*(.30+.70*ao);
  c = mix(c, c*.55, clamp(cal*1.4,0.,1.)) + brasa(temp)*smoothstep(.02,.16,cal);
  c += vec3(.10,.42,1.)*vD.y*(.12+fr+.35*fib*nv)*ao;
  c += vec3(1.,.42,.12)*smoothstep(-.10,0.,hueco)*step(.004,mez+polvo)*1.5;   // el borde que se deshace arde
  float y = vP.y*3.2/(3.2-vP.z), k = smoothstep(corte-.02,corte+.3,y)*vE; if(k<.004) discard;
  o = vec4(clamp(c,0.,6.)*k*brillo, k);
}`

const COSA_V = `#version 300 es
precision highp float;
layout(location=0) in vec3 c;   // ángulo como (cos, sin) y anillo
uniform vec4 A[${MAXC}], B[${MAXC}], W[${MAXC}]; uniform float asp, esc, suelo, espejo; out float vE; uniform mat3 rot; uniform vec3 foco, sitio;
out vec3 vN, vP; flat out float mat; out float vH;
void main(){
  vec4 a = A[gl_InstanceID], b = B[gl_InstanceID], w = W[gl_InstanceID]; mat = w.w; float blando = mat>.5&&mat<1.5 ? 1. : 0.;
  int i = int(c.z+.5); float h = i<2?0.:i==2?.02:i==3?.07:i==4?.93:i==5?.98:1., r = i==0||i==7?0.:i==1||i==6?mix(.94,.62,blando):i==2||i==5?mix(1.,.9,blando):1.;
  float cu = blando>.5||a.w>3.*b.w ? .42 : 1.; vec2 e = sign(c.xy)*pow(abs(c.xy),vec2(cu)), en = cu<1. ? sign(c.xy)*pow(abs(c.xy),vec2(1.6))*vec2(b.w/a.w*2.,1.) : c.xy;
  vH = h; vec3 z = normalize(b.xyz-a.xyz), x = normalize(w.xyz-z*dot(z,w.xyz)+vec3(1e-4,2e-4,0.)), y = cross(z,x);
  vec3 p = mix(a.xyz,b.xyz,h) + x*e.x*a.w*r + y*e.y*b.w*r;
  float tapa = i<=1?-1.:i>=6?1.:i==2?-.5*blando:i==5?.5*blando:0.;
  vec3 n = normalize(mix(normalize(x*en.x + y*en.y), z*tapa, abs(tapa)));
  vE = 1.; if(espejo>.5){ vE = .42*exp(-max(p.y-suelo,0.)*3.4)*smoothstep(suelo-.03,suelo,p.y); p.y = 2.*suelo-p.y; n.y = -n.y; }
  vec3 q = rot*(p-foco)*esc+sitio; vP = q; vN = rot*n; float k = (3.2-q.z)/3.2; gl_Position = vec4(q.x/asp, q.y, -q.z*.3*k, k);
}`
const COSA_F = `#version 300 es
precision highp float;
in float vE; in vec3 vN, vP; flat in float mat; in float vH; out vec4 o; uniform float asoma, mez, corte;${LUCES}
vec3 tope(vec3 c){ return c*min(1.,.9/max(max(c.r,c.g),max(c.b,1e-3))); }
void main(){
  vec3 n = normalize(vN), v = normalize(vec3(0.,0.,3.2)-vP), r = reflect(-v,n); float nv = clamp(dot(n,v),0.,1.), fr = pow(1.-nv,4.), k1 = max(0.,dot(n,normalize(vec3(-.55,.62,.55)))); vec3 c;
  if(mat<.5) c = vec3(.030,.034,.042)*(.4+1.6*k1) + tope(estudio(r))*(.36+.5*fr);
  else if(mat<1.5||mat>2.5) c = vec3(.020,.026,.040)*(.5+2.2*k1) + tope(estudio(r))*(.05+.45*fr);
  else c = vec3(.34,.44,.62)*(.35+.65*nv)*exp(-vH*vH*5.);
  float k = (mat>1.5&&mat<2.5 ? smoothstep(.95,.35,vH) : 1.)*vE*asoma*smoothstep(.55,.2,mez)*smoothstep(corte-.02,corte+.3,vP.y*3.2/(3.2-vP.z)); if(k<.01) discard; o = vec4(c*k,k);
}`

const MUEVE = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec3 cu; layout(location=3) in vec2 ls; layout(location=4) in vec3 no; layout(location=5) in float g; layout(location=6) in vec4 az; layout(location=7) in vec3 ci;
uniform float dt, t, mez, polvo, esc, fuerza; uniform mat3 rot, rotC; uniform vec3 giro, foco, sitio, sitioC, golpe, dedo; uniform float calor[${NG}];
out vec3 oPos; out vec3 oVel;${CARNE}
float h(float n){ return fract(sin(n)*43758.5453); }
vec3 rizo(vec3 p){ return vec3(sin(p.y*1.7+t*.31)+cos(p.z*2.3-t*.27), sin(p.z*1.9-t*.23)+cos(p.x*2.1+t*.33), sin(p.x*1.6+t*.29)+cos(p.y*2.2-t*.21))*.5; }
void main(){
  float r = az.x, r2 = az.y, id = float(gl_VertexID); int gi = int(g+.5); vec4 p = vec4(cu*TALLA+no*(.003+calor[gi]*.008),1.);
  vec3 ahora = carne(p,ls,0), antes = carne(p,ls,1), q = rot*(ahora-foco)*esc + sitio, vb = cross(giro,q-sitio) + rot*(ahora-antes)*esc/dt;
  float vida = fract(t*(.16+.22*r2)+az.w); if(az.z<.07) q += vec3(rizo(vec3(az.w*9.,t*.5,r*7.)).xz*.10*vida, 0.).xzy + vec3(0.,vida*vida*.42,.03);   // unas pocas suben como ascuas
  float l = smoothstep(0.,1.,(mez*1.7-r*.7));
  vec3 c = rotC*vec3(ci.xy, ci.z>.5 ? .05 : (r2-.5)*.16) + sitioC; c += rizo(c*3.+r*6.)*.006;
  bool enCifra = l>.5; vec3 m = enCifra ? c : q, vm = enCifra ? vec3(0.) : vb;
  vec3 nube = vec3((h(id*.137)-.5)*2.4, (h(id*.731)-.5)*3., (h(id*.377)-.5)*2.); float sue = smoothstep(0.,1.,polvo*1.5-r2*.5);
  m = mix(m, nube+rizo(nube*1.3+t*.1)*.25, sue); vm *= 1.-sue;
  vec3 d = m-pos; float dist = length(d), k = mix(70.,150.,r2)*(1.-.8*sue), am = 2.*sqrt(k)*mix(.62,.95,r);
  vec3 a = d*k - (vel-vm)*am + rizo(pos*2.6+r*2.)*min(dist,.9)*mix(14.,44.,r);           // el viaje va en remolinos, no en línea recta
  vec3 e = pos-golpe; float de = dot(e,e); a += normalize(e+vec3(1e-4))*fuerza*exp(-de*3.)*mix(.4,1.6,r2);
  vec3 o = vec3(pos.xy-dedo.xy, .06); float dd = dot(o,o); a += normalize(o)*dedo.z*exp(-dd*46.)*30.;
  vec3 v = vel + a*dt; float mv = length(v); if(mv>9.) v *= 9./mv;
  oVel = v; oPos = pos + v*dt; if(dist>40.||!(dist==dist)){ oPos = m; oVel = vec3(0.); }
}`
const VACIO = `#version 300 es
precision mediump float; void main(){}`

const PUNTO = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec3 cu; layout(location=3) in vec2 ls; layout(location=4) in vec3 no; layout(location=5) in float g; layout(location=6) in vec4 az; layout(location=7) in vec3 ci; layout(location=8) in float im; layout(location=9) in float ao;
uniform float t, mez, polvo, asp, tam, esc, densidad, corte, alto, area; uniform mat3 rot; uniform float calor[${NG}]; uniform vec3 tono;
out vec4 col; out vec3 eje;${CARNE}${FIBRA}${LUCES}
void main(){
  float r = az.x, cal = calor[int(g+.5)], l = smoothstep(0.,1.,(mez*1.7-r*.7)), prof = 3.2/(3.2-pos.z), v = length(vel); bool enCifra = l>.5;
  gl_Position = vec4(pos.x*prof/asp, pos.y*prof, -pos.z*.3-.004, 1.);
  vec3 c; float a, s; vec2 d2 = vec2(1.,0.); float largo = 1.;
  if(enCifra){
    float br = .5+.5*sin(ci.x*5.-t*1.1+ci.y*3.+r*1.2), y = clamp(ci.y/alto*.5+.5,0.,1.); vec3 base = mix(tono*tono*tono,tono,smoothstep(.0,.9,y));
    c = mix(base*(.13+.17*br*r+.13*y), mix(base,vec3(1.),.10+.55*y)*(.30+.30*br*y+.1*y), ci.z)*area; a = 1.; s = 1.;
  } else {
    // posada: chispas que recorren la fibra del músculo caliente; en lo demás, apenas un brillo
    vec3 n = rot*carne(vec4(no,0.),ls,0), f = rot*carne(vec4(haz(cu*TALLA,no,tab(im,0),tab(im,1).xyz),0.),ls,0); float chispa = pow(.5+.5*sin(t*(1.6+az.z*2.2)+az.w*6.28),6.);
    c = brasa(cal*.8+.4*chispa*cal)*(.75*chispa*step(.72,az.z)); a = smoothstep(.0,.5,n.z)*(.3+.7*ao)*smoothstep(corte-.02,corte+.3,pos.y*prof); d2 = f.xy; largo = 3.2; s = .8*pow(esc,.6);
    if(az.z<.07){ float vida = fract(t*(.16+.22*az.y)+az.w); c = mix(vec3(1.,.62,.25),vec3(1.,.16,.06),vida)*smoothstep(.25,.8,cal)*1.6; a = smoothstep(0.,.12,vida)*pow(1.-vida,1.6)*smoothstep(corte,corte+.3,pos.y*prof); s = .75; largo = 1.; }
    float suelta = max(smoothstep(.02,.5,mez), smoothstep(0.,.15,polvo)); c = mix(c, vec3(.09,.12,.19)+brasa(cal)*.35, suelta*.85); a = mix(a,.75,suelta);
  }
  // en el viaje se encienden y se estiran con la velocidad
  c += mix(vec3(1.,.42,.12),vec3(.35,.65,1.),step(.9,r))*min(v*.09,.34)*(enCifra?.8:.5)*step(.06,mez*(1.-mez)+polvo+smoothstep(1.2,2.5,v)); if(v>1.1){ d2 = vel.xy; largo = min(1.+v*1.1,5.); a = max(a,min(v*.35,.8)); }
  a *= mix(1.,.45,polvo); eje = vec3(normalize(d2+vec2(1e-4,0.)), largo);
  float px = max(1.,tam*prof*mix(.75,1.35,r)*s); largo = px*largo<2.5 ? 1. : largo; eje.z = largo; col = vec4(c*a*densidad*(largo>1.?1.25:1.),1.); gl_PointSize = px*mix(1.,largo,.8);
}`
const PINTA = `#version 300 es
precision mediump float; in vec4 col; in vec3 eje; out vec4 o;
void main(){ vec2 p = gl_PointCoord*2.-1.; p.y = -p.y; p = vec2(dot(p,eje.xy), dot(p,vec2(-eje.y,eje.x))*eje.z); float d = dot(p,p); if(d>1.) discard; o = vec4(col.rgb*(1.-d*d*.75),0.); }`

const LLENA = `#version 300 es
out vec2 uv; void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`
const DESENFOCA = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D s; uniform vec2 paso; uniform float corta;
vec3 l(vec2 q){ vec3 c = texture(s,q).rgb; float m = max(c.r,max(c.g,c.b)); return c*mix(1.,smoothstep(.12,.55,m),corta); }
void main(){ vec3 c = l(uv)*.227; c += (l(uv+paso*1.385)+l(uv-paso*1.385))*.316; c += (l(uv+paso*3.231)+l(uv-paso*3.231))*.0703; o = vec4(c,1.); }`
const MEZCLA = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s, b1, b2; uniform float t, asp, halo; uniform vec3 fondoA, fondoB; uniform vec2 centro;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 p = (uv*2.-1.-centro)*vec2(asp,1.); float niebla = n(p*1.3+vec2(t*.03,-t*.05))*.6+n(p*3.1-vec2(t*.05,t*.03))*.4, g = exp(-dot(p*vec2(1.15,.75),p*vec2(1.15,.75))*1.1);
  vec4 q = texture(s,uv); vec3 c = (fondoA + fondoB*g*(.45+.9*niebla))*(1.-min(q.a,1.)) + q.rgb + texture(b1,uv).rgb*.45*halo + texture(b2,uv).rgb*.62*halo;
  c = 1.-exp(-c*1.3);                                    // que las luces fuertes no se quemen de golpe
  c += (h(gl_FragCoord.xy+fract(t))-.5)/160.; o = vec4(c,1.);   // sin escalones en los degradados
}`

/** Puntos repartidos por la superficie: más donde hay músculo. 24 bytes: los 16 del vértice, cuatro azares y sitio libre. */
function siembra(datos, desde, nv, nt, cuantos) {
  const V = desde, i16 = new Int16Array(datos, V, nv * 8), u8 = new Uint8Array(datos, V, nv * 16), i8 = new Int8Array(datos, V, nv * 16), T = new Uint16Array(datos, V + nv * 16, nt * 3), suma = new Float32Array(nt); let s = 0
  for (let i = 0; i < nt; i++) { const [a, b, c] = [T[i * 3] * 8, T[i * 3 + 1] * 8, T[i * 3 + 2] * 8], q = k => [i16[b + k] - i16[a + k], i16[c + k] - i16[a + k]], [x, X] = q(0), [y, Y] = q(1), [z, Z] = q(2), g = u8[a * 2 + 11]; s += Math.hypot(y * Z - z * Y, z * X - x * Z, x * Y - y * X) * (g && g < 14 ? 1.7 : 1) * (.25 + u8[a * 2 + 15] / 255); suma[i] = s }
  const out = new ArrayBuffer(cuantos * 20), O = new Int16Array(out), o8 = new Uint8Array(out), s8 = new Int8Array(out)
  for (let i = 0; i < cuantos; i++) {
    const x = Math.random() * s; let lo = 0, hi = nt - 1; while (lo < hi) { const m = lo + hi >> 1; suma[m] < x ? lo = m + 1 : hi = m }
    let u = Math.random(), w = Math.random(); if (u + w > 1) { u = 1 - u; w = 1 - w } const k = [1 - u - w, u, w], v = [T[lo * 3], T[lo * 3 + 1], T[lo * 3 + 2]], jefe = v[k.indexOf(Math.max(...k))], mez = f => k[0] * f(v[0]) + k[1] * f(v[1]) + k[2] * f(v[2]), j = i * 20
    for (let c = 0; c < 3; c++) { O[i * 10 + c] = mez(a => i16[a * 8 + c]); s8[j + 8 + c] = mez(a => i8[a * 16 + 8 + c]); o8[j + 12] = u8[jefe * 16 + 12] }
    const l = u8[jefe * 16 + 6]; o8[j + 6] = l; o8[j + 7] = mez(a => u8[(u8[a * 16 + 6] === l ? a : jefe) * 16 + 7]); o8[j + 11] = u8[jefe * 16 + 11]; o8[j + 15] = mez(a => u8[a * 16 + 15]); for (let c = 0; c < 4; c++) o8[j + 16 + c] = Math.random() * 256
  }
  return out
}

export async function crearMateria(lienzo, { url = 'cuerpo.bin', n: cuantos = 60000, fuente = 'Mona' } = {}) {
  const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null
  const datos = await (await fetch(url)).arrayBuffer(), [nv, nt, nm] = new Uint32Array(datos, 0, 3), V0 = 16 + nm * 32, gesto = crearGesto()
  const flota = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'), COLOR = flota ? gl.RGBA16F : gl.RGBA8, muestras = Math.min(4, Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, COLOR, gl.SAMPLES) ?? [0])))
  const sombra = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x }
  const programa = (v, f, tf) => {
    const p = gl.createProgram(); gl.attachShader(p, sombra(gl.VERTEX_SHADER, v)); gl.attachShader(p, sombra(gl.FRAGMENT_SHADER, f))
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.SEPARATE_ATTRIBS)
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name) }
    return { p, u }
  }
  const malla = programa(MALLA_V, MALLA_F), cosa = programa(COSA_V, COSA_F), mueve = programa(MUEVE, VACIO, ['oPos', 'oVel']), punto = programa(PUNTO, PINTA), desenfoca = programa(LLENA, DESENFOCA), mezcla = programa(LLENA, MEZCLA)

  // ---------- Búferes ----------
  const bufer = (d, uso = gl.STATIC_DRAW, donde = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(donde, b); gl.bufferData(donde, d, uso); return b }
  const at = (i, b, n, tipo = gl.FLOAT, norm = false, paso = 0, des = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, tipo, norm, paso, des) }
  const vaoMalla = gl.createVertexArray(); gl.bindVertexArray(vaoMalla)
  { const b = bufer(new Uint8Array(datos, V0, nv * 16)); at(0, b, 3, gl.SHORT, true, 16, 0); at(1, b, 2, gl.UNSIGNED_BYTE, false, 16, 6); at(2, b, 3, gl.BYTE, true, 16, 8); at(3, b, 1, gl.UNSIGNED_BYTE, false, 16, 11); at(4, b, 1, gl.UNSIGNED_BYTE, false, 16, 12); at(5, b, 1, gl.UNSIGNED_BYTE, true, 16, 15); bufer(new Uint16Array(datos, V0 + nv * 16, nt * 3), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER) }
  const LADOS = 20, vaoCosa = gl.createVertexArray(), ringed = [], ind = []; for (let r = 0; r < 8; r++) for (let i = 0; i <= LADOS; i++) { const a = i / LADOS * 6.28318; ringed.push(Math.cos(a), Math.sin(a), r) } for (let r = 0; r < 7; r++) for (let i = 0; i < LADOS; i++) { const a = r * (LADOS + 1) + i, b = a + LADOS + 1; ind.push(a, a + 1, b, b, a + 1, b + 1) }
  gl.bindVertexArray(vaoCosa); at(0, bufer(new Float32Array(ringed)), 3); bufer(new Uint16Array(ind), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)
  gl.bindVertexArray(null)
  const semillas = bufer(siembra(datos, V0, nv, nt, cuantos)), ini = new Float32Array(cuantos * 3)
  for (let i = 0; i < cuantos; i++) { const a = Math.random() * 6.283, r = 1.2 + Math.random() * 1.6; ini[i * 3] = Math.cos(a) * r; ini[i * 3 + 1] = (Math.random() - .5) * 3.4; ini[i * 3 + 2] = Math.sin(a) * r }
  const cifra = new Float32Array(cuantos * 3), bCifra = bufer(cifra, gl.DYNAMIC_DRAW)
  const lados = [0, 1].map(() => ({ pos: bufer(ini, gl.DYNAMIC_COPY), vel: bufer(new Float32Array(cuantos * 3), gl.DYNAMIC_COPY) }))
  for (const l of lados) {
    l.vao = gl.createVertexArray(); gl.bindVertexArray(l.vao); const S = semillas
    at(0, l.pos, 3); at(1, l.vel, 3); at(2, S, 3, gl.SHORT, true, 20, 0); at(3, S, 2, gl.UNSIGNED_BYTE, false, 20, 6); at(4, S, 3, gl.BYTE, true, 20, 8); at(5, S, 1, gl.UNSIGNED_BYTE, false, 20, 11); at(8, S, 1, gl.UNSIGNED_BYTE, false, 20, 12); at(9, S, 1, gl.UNSIGNED_BYTE, true, 20, 15); at(6, S, 4, gl.UNSIGNED_BYTE, true, 20, 16); at(7, bCifra, 3)
    l.tf = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, l.tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, l.pos); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, l.vel); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
  }
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); const nada = gl.createVertexArray()
  // Los huesos viajan en una textura de 105×2: este fotograma y el anterior
  const tHue = gl.createTexture(), hue = new Float32Array(840); gl.bindTexture(gl.TEXTURE_2D, tHue); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); hue.set(gesto.H, 0); hue.set(gesto.H, 420)
  const subeHue = () => { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tHue); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 105, 2, 0, gl.RGBA, gl.FLOAT, hue) }

  const tFib = gl.createTexture(); { const t = new Float32Array(datos, 16, nm * 8), r = new Float32Array(nm * 8); for (let i = 0; i < nm; i++) for (let k = 0; k < 4; k++) { r[i * 4 + k] = t[i * 8 + k]; r[(nm + i) * 4 + k] = t[i * 8 + 4 + k] } gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tFib); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, nm, 2, 0, gl.RGBA, gl.FLOAT, r) }

  // ---------- Láminas ----------
  let T = {}, W = 0, H = 0, dpr = 1, fino = null, hondo = null
  const lamina = (w, h) => {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t)
    flota ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }
  }
  function mide() {
    dpr = Math.min(devicePixelRatio || 1, M.dprMax); const w = Math.round(lienzo.clientWidth * dpr), h = Math.round(lienzo.clientHeight * dpr), s = M.liso ? muestras : 0; if (w === W && h === H && M.conS === s || !w || !h) return
    for (const x of Object.values(T)) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f) } if (fino) { gl.deleteFramebuffer(fino.f); gl.deleteRenderbuffer(fino.c); fino = null } if (hondo) gl.deleteRenderbuffer(hondo)
    lienzo.width = W = w; lienzo.height = H = h; M.conS = s; const c = d => lamina(Math.max(1, w / d | 0), Math.max(1, h / d | 0)); T = { a: c(1), b: c(4), c: c(4), d: c(10), e: c(10) }
    const rb = (fmt, donde) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); s ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, donde, gl.RENDERBUFFER, r); return r }
    if (s) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); fino = { f, c: rb(COLOR, gl.COLOR_ATTACHMENT0) } } else gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.f)
    hondo = rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)
    if (s && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { M.liso = false; W = 0; mide() }
  }

  // ---------- Lo que se le pide ----------
  const nuevo = () => ({ mez: 0, polvo: 0, esc: .86, suelo: -.98, foco: [0, 0, 0], sitio: [0, 0, 0], sitioC: [0, 0, 0], giro: null, cab: 0, tono: [1, .62, .3], fondoB: [.05, .09, .16], fondoA: [.008, .010, .017] })
  const M = {
    gl, gesto, cuantos, n: cuantos, dprMax: 2, liso: true, calor: new Float32Array(NG), frio: new Float32Array(NG), quiere: { ...nuevo(), calor: new Float32Array(NG), frio: new Float32Array(NG) }, es: { ...nuevo(), polvo: 1, esc: .7, yaw: -.5, vy: 0 },
    gira: .22, corte: -9, alto: 1, area: 1, dedo: [0, 0, 0], fuerza: 0, golpe: [0, 0, 0], halo: 1, texto: '', inclina: [0, 0],
    /** Forma una cifra con las partículas, del mismo tamaño que el texto de la página. */
    escribe(txt, { px = 180, peso = 750 } = {}) {
      const clave = `${txt}|${px}|${peso}|${lienzo.clientHeight}`; if (clave === M.texto) return; M.texto = clave
      const c = M.papel ??= Object.assign(document.createElement('canvas'), { width: 900, height: 420 }), x = c.getContext('2d', { willReadFrequently: true }); let g = 340
      x.clearRect(0, 0, 900, 420); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'
      const f = () => { x.font = `${peso} ${g}px ${fuente}, sans-serif` }
      f(); const w = x.measureText(txt).width; if (w > 880) { g *= 880 / w; f() }
      const y0 = 210 + x.measureText('0').actualBoundingBoxAscent / 2; x.fillText(txt, 450, y0)
      const d = x.getImageData(0, 0, 900, 420).data, sitios = []; for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 128) sitios.push(n)
      if (!sitios.length) return
      const hay = (X, Y) => X >= 0 && Y >= 0 && X < 900 && Y < 420 && d[(Y * 900 + X) * 4 + 3] > 128, borde = sitios.filter(n => { const X = n % 900, Y = n / 900 | 0; return !hay(X - 4, Y) || !hay(X + 4, Y) || !hay(X, Y - 4) || !hay(X, Y + 4) })
      const N = sitios.length, B = borde.length, k = px / g / (lienzo.clientHeight / 2)
      for (let i = 0; i < cuantos; i++) { const b = i % 5 < 2, u = (i * .6180339887) % 1, s = b ? borde[u * B | 0] : sitios[u * N | 0], X = s % 900, Y = s / 900 | 0; cifra[i * 3] = (X - 450 + Math.random()) * k; cifra[i * 3 + 1] = (210 - Y + Math.random()) * k; cifra[i * 3 + 2] = b ? 1 : 0 }
      M.alto = 125 * g / 340 * k; M.area = Math.min(1.5, N * k * k / .125); gl.bindBuffer(gl.ARRAY_BUFFER, bCifra); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cifra); gl.bindBuffer(gl.ARRAY_BUFFER, null)
    },
    /** Un escalón menos de trabajo para la gráfica; tres de golpe si va muy lenta. Si a 30 por segundo dos escalones no la aceleran, el freno es otro (ahorro de batería) y vuelve a lo de antes. Si ni al mínimo puede, se apaga y la app sigue sin cuerpo. */
    afloja(ms) {
      if (M.nivel === 9) { if (ms < 60) return; M.nivel = 0 }
      if (M.nivel >= 5) { if (ms > 120 && ++M.nivel > 6) gl.getExtension('WEBGL_lose_context')?.loseContext(); return }
      if (!M.nivel) M.entero = [M.dprMax, M.n, ms]
      if (M.nivel === 2 && ms < 60 && ms > M.entero[2] * .9) { [M.dprMax, M.n] = M.entero; M.nivel = 9; M.liso = true; return document.body.classList.remove('ligero') }
      for (let i = ms > 60 ? 3 : 1; i--;) { M.nivel = (M.nivel ?? 0) + 1; if (M.nivel % 2) M.dprMax = Math.max(1, M.dprMax * .78); else M.n = Math.max(16000, M.n * .6 | 0) } if (M.nivel > 1) M.liso = false; document.body.classList.toggle('ligero', M.nivel > 1)
    },
    estalla(en, f = 60) { M.golpe = en; M.fuerza = f },
    fotograma, mide,
  }
  let lado = 0, t = 0, antes = 0
  const hacia = (a, b, k) => a + (b - a) * k
  function paso(dt) {
    const e = M.es, q = M.quiere; t += dt
    const s = 1 - Math.exp(-dt * 4.2), sl = 1 - Math.exp(-dt * 2.4), rapido = 1 - Math.exp(-dt * 7)
    e.mez = Math.abs(q.mez - e.mez) < .002 ? q.mez : e.mez + Math.sign(q.mez - e.mez) * Math.min(Math.abs(q.mez - e.mez), dt * 1.7)
    e.polvo = Math.abs(q.polvo - e.polvo) < .002 ? q.polvo : hacia(e.polvo, q.polvo, sl); e.esc = hacia(e.esc, q.esc, s); e.suelo = hacia(e.suelo, gesto.G.suelo, s); gesto.jadeo = M.jadeo ?? 0
    for (const k of ['foco', 'sitio', 'sitioC', 'tono', 'fondoA', 'fondoB']) for (let i = 0; i < 3; i++) e[k][i] = hacia(e[k][i], q[k][i], s)
    const pulso = gesto.G.lento ? 1 : .42 + .68 * gesto.fuerza
    for (let i = 0; i < NG; i++) { M.calor[i] = hacia(M.calor[i], q.calor[i] * (M.late ? pulso : 1), M.late ? rapido : sl); M.frio[i] = hacia(M.frio[i], q.frio[i], sl) }
    if (M.agarrado) e.vy = hacia(e.vy, 0, .2); else {
      if (q.giro !== null) { let d = (q.giro + (M.vaiven ?? 0) * Math.sin(t * .5) - e.yaw) % 6.28318; if (d > 3.14159) d -= 6.28318; if (d < -3.14159) d += 6.28318; e.vy = hacia(e.vy, d * 3.2, 1 - Math.exp(-dt * 5)) } else e.vy = hacia(e.vy, M.gira, 1 - Math.exp(-dt * 1.3))
      e.yaw += e.vy * dt
    }
    e.cab = hacia(e.cab, q.cab ?? 0, s); M.fuerza *= Math.exp(-dt * 9); if (M.fuerza < .05) M.fuerza = 0
    hue.copyWithin(420, 0, 420); gesto.paso(dt, M.parado); hue.set(gesto.H, 0); subeHue()
  }
  const gira = (x, y) => { const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y); return [a, b * d, -b * c, 0, c, d, b, -a * d, a * c] }
  const pon = u => { const e = M.es; gl.uniform1i(u.hue, 3); if (u.fib_) gl.uniform1i(u.fib_, 4); gl.uniform1f(u.t, t); gl.uniform1f(u.mez, e.mez); gl.uniform1f(u.polvo, e.polvo); gl.uniform1f(u.esc, e.esc); gl.uniform1f(u.asp, W / H); gl.uniform1f(u.corte, M.corte); if (u.suelo) gl.uniform1f(u.suelo, e.suelo); gl.uniformMatrix3fv(u.rot, false, gira(e.yaw, e.cab)); gl.uniform3fv(u.foco, e.foco); gl.uniform3fv(u.sitio, e.sitio); if (u.calor) gl.uniform1fv(u.calor, M.calor); if (u.frio) gl.uniform1fv(u.frio, M.frio) }
  function simula(dt) {
    const e = M.es, { p, u } = mueve, de = lados[lado], a = lados[1 - lado]; gl.useProgram(p); pon(u)
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.fuerza, M.fuerza); gl.uniformMatrix3fv(u.rotC, false, gira(...M.inclina)); gl.uniform3f(u.giro, 0, e.vy, 0); gl.uniform3fv(u.sitioC, e.sitioC); gl.uniform3fv(u.golpe, M.golpe); gl.uniform3fv(u.dedo, M.dedo)
    gl.bindVertexArray(de.vao); gl.enable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, a.tf); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, M.n); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); lado = 1 - lado
  }
  const usa = (i, x) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.t) }, A = new Float32Array(MAXC * 4), B = new Float32Array(MAXC * 4), C = new Float32Array(MAXC * 4)
  function dibuja() {
    const e = M.es; gl.bindFramebuffer(gl.FRAMEBUFFER, fino ? fino.f : T.a.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (e.mez < .97 && e.polvo < .6) {
      const xs = gesto.asoma > .05 ? gesto.cosas.slice(0, MAXC) : [], ySuelo = (e.suelo - e.foco[1]) * e.esc + e.sitio[1], espejos = M.liso && e.mez < .3 && e.polvo < .3 && ySuelo > (M.fondo ?? -1) ? [1, 0] : [0]
      xs.forEach(([a, b, r1, r2, d, m], i) => { A.set([...a, r1], i * 4); B.set([...b, r2], i * 4); C.set([...d, m], i * 4) })
      for (const x of espejos) {   // primero el reflejo; encima, lo de verdad
        gl.enable(gl.CULL_FACE); gl.cullFace(x ? gl.FRONT : gl.BACK); gl.useProgram(malla.p); pon(malla.u); gl.uniform1f(malla.u.espejo, x); gl.uniform1f(malla.u.brillo, M.brillo ?? 1.3); gl.bindVertexArray(vaoMalla); gl.drawElements(gl.TRIANGLES, nt * 3, gl.UNSIGNED_SHORT, 0); gl.disable(gl.CULL_FACE)
        if (xs.length) { const { p, u } = cosa; gl.useProgram(p); pon(u); gl.uniform1f(u.espejo, x); gl.uniform1f(u.asoma, gesto.asoma); gl.uniform4fv(u.A, A); gl.uniform4fv(u.B, B); gl.uniform4fv(u.W, C); gl.bindVertexArray(vaoCosa); gl.drawElementsInstanced(gl.TRIANGLES, ind.length, gl.UNSIGNED_SHORT, 0, xs.length) }
      }
    }
    { const { p, u } = punto; gl.useProgram(p); pon(u); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
      gl.uniform1f(u.tam, M.tam ?? H / 430 * Math.sqrt(70000 / M.n)); gl.uniform1f(u.densidad, M.densidad ?? .62); gl.uniform1f(u.alto, M.alto); gl.uniform1f(u.area, M.area); gl.uniform3fv(u.tono, e.tono)
      gl.bindVertexArray(lados[lado].vao); gl.drawArrays(gl.POINTS, 0, M.n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true) }
    if (fino) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fino.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.a.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST) }
    gl.bindVertexArray(nada)
    const pasa = (de, a, dx, dy, corta = 0) => { gl.useProgram(desenfoca.p); gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.viewport(0, 0, a.w, a.h); usa(0, de); gl.uniform1i(desenfoca.u.s, 0); gl.uniform1f(desenfoca.u.corta, corta); gl.uniform2f(desenfoca.u.paso, dx / a.w, dy / a.h); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    pasa(T.a, T.b, 1, 0, 1); pasa(T.b, T.c, 0, 1); pasa(T.c, T.b, 1.6, 0); pasa(T.b, T.c, 0, 1.6); pasa(T.c, T.d, 1.4, 0); pasa(T.d, T.e, 0, 1.4); pasa(T.e, T.d, 2.2, 0); pasa(T.d, T.e, 0, 2.2)
    const { p, u } = mezcla; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); usa(0, T.a); usa(1, T.c); usa(2, T.e); gl.uniform1i(u.s, 0); gl.uniform1i(u.b1, 1); gl.uniform1i(u.b2, 2)
    gl.uniform1f(u.t, t); gl.uniform1f(u.asp, W / H); gl.uniform1f(u.halo, M.halo); gl.uniform3fv(u.fondoA, e.fondoA); gl.uniform3fv(u.fondoB, e.fondoB); gl.uniform2f(u.centro, e.sitio[0] / (W / H), e.sitio[1]); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function fotograma(ms) {
    mide(); const dt = Math.min(.05, Math.max(.001, (ms - antes) / 1000)); antes = ms; paso(dt)
    if (M.n) { const n = dt > .02 ? 2 : 1; for (let i = 0; i < n; i++) simula(dt / n) }
    dibuja()
  }
  return M
}
