// El cuerpo y las cifras, hechos de las mismas partículas. WebGL2 sin librerías.
// Cada partícula tiene un sitio en el cuerpo (cuerpo.bin) y otro en la cifra; un muelle la lleva de uno a otro.
export const GRUPOS = 'otro pecho espalda deltoide_anterior deltoide_lateral deltoide_posterior biceps triceps abdomen cuadriceps isquios gluteo gemelo antebrazo piel'.split(' ')
const NG = GRUPOS.length

const MUEVE = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec3 cu; layout(location=3) in vec3 no; layout(location=4) in vec3 me; layout(location=5) in vec3 ci;
uniform float dt, t, mez, polvo, esc, fuerza, escC; uniform mat3 rot, rotC; uniform vec3 giro, foco, sitio, sitioC, golpe, dedo; uniform float calor[${NG}];
out vec3 oPos; out vec3 oVel;
float h(float n){ return fract(sin(n)*43758.5453); }
vec3 rizo(vec3 p){ return vec3(sin(p.y*1.7+t*.31)+cos(p.z*2.3-t*.27), sin(p.z*1.9-t*.23)+cos(p.x*2.1+t*.33), sin(p.x*1.6+t*.29)+cos(p.y*2.2-t*.21))*.5; }
void main(){
  float r = me.z, r2 = h(r*91.7+cu.x*13.), id = float(gl_VertexID);
  float g = me.x*255., cal = calor[int(g+.5)];
  // el músculo que trabaja se hincha un poco y late
  vec3 b = cu + no*(cal*(.012+.006*sin(t*3.+cu.y*9.)) + .003*sin(t*1.5)*step(0.,cu.y));
  vec3 q = rot*(b-foco)*esc + sitio, vb = cross(giro, q-sitio);
  float l = smoothstep(0.,1.,(mez*1.7-r*.7));
  vec3 c = rotC*vec3(ci.xy*escC, ci.z>.5 ? .05 : (r2-.5)*.16) + sitioC;
  c += rizo(c*3.+r*6.)*.006;
  bool enCifra = l>.5;
  vec3 m = enCifra ? c : q, vm = enCifra ? vec3(0.) : vb;
  // suelto: polvo en suspensión alrededor
  vec3 nube = vec3((h(id*.137)-.5)*2.4, (h(id*.731)-.5)*3., (h(id*.377)-.5)*2.);
  float sue = smoothstep(0.,1.,polvo*1.5-r2*.5);
  m = mix(m, nube+rizo(nube*1.3+t*.1)*.25, sue); vm *= 1.-sue;
  vec3 d = m-pos; float dist = length(d);
  float k = mix(70.,150.,r2)*(1.-.8*sue), am = 2.*sqrt(k)*mix(.62,.95,r);
  vec3 a = d*k - (vel-vm)*am;
  a += rizo(pos*2.6+r*2.)*min(dist,.9)*mix(14.,44.,r);           // el viaje va en remolinos, no en línea recta
  vec3 e = pos-golpe; float de = dot(e,e);
  a += normalize(e+vec3(1e-4))*fuerza*exp(-de*3.)*mix(.4,1.6,r2);
  vec3 o = vec3(pos.xy-dedo.xy, .06); float dd = dot(o,o);
  a += normalize(o)*dedo.z*exp(-dd*46.)*30.;
  vec3 v = vel + a*dt; float mv = length(v); if(mv>9.) v *= 9./mv;
  oVel = v; oPos = pos + v*dt;
  if(dist>40.||!(dist==dist)){ oPos = m; oVel = vec3(0.); }
}`
const VACIO = `#version 300 es
precision mediump float; void main(){}`

const PUNTO = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos; layout(location=1) in vec3 vel; layout(location=2) in vec3 cu; layout(location=3) in vec3 no; layout(location=4) in vec3 me; layout(location=5) in vec3 ci;
uniform float t, mez, polvo, asp, tam, esc, densidad, corte, alto, area; uniform mat3 rot; uniform float calor[${NG}], frio[${NG}]; uniform vec3 tono;
out vec4 col;
vec3 brasa(float x){ return vec3(.85,.05,.04)*smoothstep(0.,.4,x) + vec3(.35,.26,.02)*smoothstep(.25,.85,x) + vec3(.10,.36,.12)*smoothstep(.65,1.2,x) + vec3(.05,.28,.55)*smoothstep(1.,1.6,x); }
void main(){
  float r = me.z, ao = me.y; int g = int(me.x*255.+.5); float cal = calor[g], fr = frio[g];
  float l = smoothstep(0.,1.,(mez*1.7-r*.7)); bool enCifra = l>.5;
  float prof = 3.2/(3.2-pos.z);
  gl_Position = vec4(pos.x*prof/asp, pos.y*prof, 0., 1.);
  vec3 n = rot*no;
  float cara = smoothstep(-.12,.45,n.z);
  float luz = max(0.,dot(n,normalize(vec3(-.55,.62,.55)))), luz2 = max(0.,dot(n,normalize(vec3(.9,.15,-.25)))), canto = pow(1.-clamp(n.z,0.,1.),2.5);
  float rel = smoothstep(.18,.86,ao); rel = .12+.88*rel*rel;
  vec3 piel = vec3(.045,.075,.125)*(.3+.7*rel) + vec3(.74,.82,.95)*pow(luz,1.7)*rel*1.25 + vec3(.12,.42,.95)*(luz2*1.1+canto*.42)*rel;
  float pulso = .5+.5*sin(t*2.6+r*6.28);
  vec3 vivo = brasa(cal*(.30+.95*pow(luz,1.4)*rel+.35*canto*rel) + .22*cal*pulso*r*r)*(.35+1.05*rel);
  vec3 c = mix(piel, vivo, smoothstep(.02,.3,cal));
  c = mix(c, vec3(.25,.75,1.)*(.3+luz+canto)*rel, fr*.8);
  float a = cara;
  if(enCifra){ float br = .5+.5*sin(ci.x*5.-t*1.1+ci.y*3.+r*1.2), fi = ci.z; float y = clamp(ci.y/alto*.5+.5,0.,1.); vec3 base = mix(tono*tono*tono,tono,smoothstep(.0,.9,y)); c = mix(base*(.13+.17*br*r+.13*y), mix(base,vec3(1.),.10+.55*y)*(.30+.30*br*y+.1*y), fi)*area; a = 1.; }
  // en el viaje, las partículas se encienden con la velocidad
  float v = length(vel); c += mix(vec3(1.,.42,.12),vec3(.35,.65,1.),step(.9,r))*min(v*.13,.55)*(enCifra?.8:.6); a = max(a, min(v*.35,.8));
  a *= mix(1.,.35,polvo);
  if(!enCifra) a *= smoothstep(corte-.02,corte+.3,pos.y*prof);
  col = vec4(c*a*densidad, 1.);
  gl_PointSize = max(1.,tam*prof*mix(.75,1.35,r)*mix(pow(esc,.78),1.,l)*(1.+cal*.25));
}`
const PINTA = `#version 300 es
precision mediump float; in vec4 col; out vec4 o;
void main(){ vec2 p = gl_PointCoord*2.-1.; float d = dot(p,p); if(d>1.) discard; o = vec4(col.rgb*(1.-d*d*.75),1.); }`

const LLENA = `#version 300 es
out vec2 uv; void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`
const DESENFOCA = `#version 300 es
precision mediump float; in vec2 uv; out vec4 o; uniform sampler2D s; uniform vec2 paso;
void main(){ vec3 c = texture(s,uv).rgb*.227; c += (texture(s,uv+paso*1.385).rgb+texture(s,uv-paso*1.385).rgb)*.316; c += (texture(s,uv+paso*3.231).rgb+texture(s,uv-paso*3.231).rgb)*.0703; o = vec4(c,1.); }`
const MEZCLA = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s, b1, b2; uniform float t, asp, halo; uniform vec3 fondoA, fondoB; uniform vec2 centro;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 p = (uv*2.-1.-centro)*vec2(asp,1.);
  float niebla = n(p*1.3+vec2(t*.03,-t*.05))*.6+n(p*3.1-vec2(t*.05,t*.03))*.4;
  float g = exp(-dot(p*vec2(1.15,.75),p*vec2(1.15,.75))*1.1);
  vec3 c = fondoA + fondoB*g*(.45+.9*niebla);
  c += texture(s,uv).rgb + texture(b1,uv).rgb*.55*halo + texture(b2,uv).rgb*.75*halo;
  c = 1.-exp(-c*1.25);                                   // que las luces fuertes no se quemen de golpe
  c += (h(gl_FragCoord.xy+fract(t))-.5)/160.;            // sin escalones en los degradados
  o = vec4(c,1.);
}`

export async function crearMateria(lienzo, { url = 'cuerpo.bin', n: tope = 70000, fuente = 'Mona' } = {}) {
  const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null
  const datos = await (await fetch(url)).arrayBuffer(), P = 12, bruto = 13
  const cuantos = Math.min(tope, Math.floor(datos.byteLength / 12))
  const flota = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear')
  const sombra = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x }
  const programa = (v, f, tf) => {
    const p = gl.createProgram(); gl.attachShader(p, sombra(gl.VERTEX_SHADER, v)); gl.attachShader(p, sombra(gl.FRAGMENT_SHADER, f))
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.SEPARATE_ATTRIBS)
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name) }
    return { p, u }
  }
  const mueve = programa(MUEVE, VACIO, ['oPos', 'oVel']), punto = programa(PUNTO, PINTA), desenfoca = programa(LLENA, DESENFOCA), mezcla = programa(LLENA, MEZCLA)

  // buffers
  const bufer = (d, uso = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, uso); return b }
  const cuerpo = bufer(new Uint8Array(datos, 0, cuantos * 12)), ini = new Float32Array(cuantos * 3)
  for (let i = 0; i < cuantos; i++) { const a = Math.random() * 6.283, r = 1.2 + Math.random() * 1.6; ini[i * 3] = Math.cos(a) * r; ini[i * 3 + 1] = (Math.random() - .5) * 3.4; ini[i * 3 + 2] = Math.sin(a) * r }
  const cifra = new Float32Array(cuantos * 3), bCifra = bufer(cifra, gl.DYNAMIC_DRAW)
  const lados = [0, 1].map(() => ({ pos: bufer(ini, gl.DYNAMIC_COPY), vel: bufer(new Float32Array(cuantos * 3), gl.DYNAMIC_COPY) }))
  for (const l of lados) {
    l.vao = gl.createVertexArray(); gl.bindVertexArray(l.vao)
    const at = (i, b, n, tipo = gl.FLOAT, norm = false, paso = 0, des = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, tipo, norm, paso, des) }
    at(0, l.pos, 3); at(1, l.vel, 3); at(2, cuerpo, 3, gl.SHORT, true, 12, 0); at(3, cuerpo, 3, gl.BYTE, true, 12, 6); at(4, cuerpo, 3, gl.UNSIGNED_BYTE, true, 12, 9); at(5, bCifra, 3)
    l.tf = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, l.tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, l.pos); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, l.vel); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
  }
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null)
  const nada = gl.createVertexArray()

  // texturas del resplandor
  let T = {}, W = 0, H = 0, dpr = 1
  const lamina = (w, h) => {
    const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t)
    flota ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }
  }
  function mide() {
    dpr = Math.min(devicePixelRatio || 1, M.dprMax); const w = Math.round(lienzo.clientWidth * dpr), h = Math.round(lienzo.clientHeight * dpr); if (w === W && h === H || !w || !h) return
    for (const x of Object.values(T)) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f) }
    lienzo.width = W = w; lienzo.height = H = h; const c = (d) => lamina(Math.max(1, w / d | 0), Math.max(1, h / d | 0)); T = { a: c(1), b: c(4), c: c(4), d: c(10), e: c(10) }
  }

  // ---------- Lo que se le pide ----------
  const M = {
    gl, cuantos, n: cuantos, dprMax: 2, calor: new Float32Array(NG), frio: new Float32Array(NG), quiere: { mez: 0, polvo: 0, esc: .86, foco: [0, 0, 0], sitio: [0, 0, 0], sitioC: [0, 0, 0], escC: 1, giro: null, calor: new Float32Array(NG), frio: new Float32Array(NG), tono: [1, .62, .3], fondoB: [.05, .09, .16], fondoA: [.012, .014, .022] },
    es: { mez: 0, polvo: 1, esc: .7, foco: [0, 0, 0], sitio: [0, 0, 0], sitioC: [0, 0, 0], escC: 1, yaw: -.5, cab: 0, vy: 0, tono: [1, .62, .3], fondoB: [.02, .04, .08], fondoA: [.012, .014, .022] },
    gira: .22, corte: -9, alto: 1, area: 1, dedo: [0, 0, 0], fuerza: 0, golpe: [0, 0, 0], halo: 1, texto: '', inclina: [0, 0],
    /** Forma una cifra con las partículas. Devuelve [ancho, alto] en unidades de media pantalla. */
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
    /** Un escalón menos de trabajo para la gráfica. Si tras dos no va más rápido, el freno es otro (ahorro de batería) y vuelve a lo de antes. */
    afloja(ms) {
      if (M.nivel >= 5) return
      if (!M.nivel) M.entero = [M.dprMax, M.n, ms]
      if (M.nivel === 2 && ms > M.entero[2] * .9) { [M.dprMax, M.n] = M.entero; M.nivel = 9; return document.body.classList.remove('ligero') }
      M.nivel = (M.nivel ?? 0) + 1; if (M.nivel % 2) M.dprMax = Math.max(1, M.dprMax * .75); else M.n = Math.max(16000, M.n * .65 | 0); document.body.classList.toggle('ligero', M.nivel > 1)
    },
    estalla(en, f = 60) { M.golpe = en; M.fuerza = f },
    fotograma, mide,
  }
  let lado = 0, t = 0, antes = 0
  const hacia = (a, b, k) => a + (b - a) * k
  function paso(dt) {
    const e = M.es, q = M.quiere; t += dt
    const s = 1 - Math.exp(-dt * 4.2), sl = 1 - Math.exp(-dt * 2.4)
    e.mez = Math.abs(q.mez - e.mez) < .002 ? q.mez : e.mez + Math.sign(q.mez - e.mez) * Math.min(Math.abs(q.mez - e.mez), dt * 1.7)
    e.polvo = hacia(e.polvo, q.polvo, sl); e.esc = hacia(e.esc, q.esc, s); e.escC = hacia(e.escC, q.escC, s)
    for (const k of ['foco', 'sitio', 'sitioC', 'tono', 'fondoA', 'fondoB']) for (let i = 0; i < 3; i++) e[k][i] = hacia(e[k][i], q[k][i], s)
    for (let i = 0; i < NG; i++) { M.calor[i] = hacia(M.calor[i], q.calor[i], sl); M.frio[i] = hacia(M.frio[i], q.frio[i], sl) }
    if (M.agarrado) { e.vy = hacia(e.vy, 0, .2) } else {
      const objetivo = q.giro === null ? M.gira : 0
      if (q.giro !== null) { let d = (q.giro - e.yaw) % 6.28318; if (d > 3.14159) d -= 6.28318; if (d < -3.14159) d += 6.28318; e.vy = hacia(e.vy, d * 3.2, 1 - Math.exp(-dt * 5)) } else e.vy = hacia(e.vy, objetivo, 1 - Math.exp(-dt * 1.3))
      e.yaw += e.vy * dt
    }
    e.cab = hacia(e.cab, q.cab ?? 0, s)
    M.fuerza *= Math.exp(-dt * 9); if (M.fuerza < .05) M.fuerza = 0
  }
  const rotC = () => { const [x, y] = M.inclina, a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y); return [a, b * d, -b * c, 0, c, d, b, -a * d, a * c] }
  function rotacion() { const e = M.es, a = Math.cos(e.yaw), b = Math.sin(e.yaw), c = Math.cos(e.cab), d = Math.sin(e.cab); return [a, b * d, -b * c, 0, c, d, b, -a * d, a * c] }
  function simula(dt) {
    const e = M.es, { p, u } = mueve, de = lados[lado], a = lados[1 - lado]; gl.useProgram(p)
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.t, t); gl.uniform1f(u.mez, e.mez); gl.uniform1f(u.polvo, e.polvo); gl.uniform1f(u.esc, e.esc); gl.uniform1f(u.escC, e.escC); gl.uniform1f(u.fuerza, M.fuerza)
    gl.uniformMatrix3fv(u.rot, false, rotacion()); gl.uniformMatrix3fv(u.rotC, false, rotC()); gl.uniform3f(u.giro, 0, e.vy, 0); gl.uniform3fv(u.foco, e.foco); gl.uniform3fv(u.sitio, e.sitio); gl.uniform3fv(u.sitioC, e.sitioC); gl.uniform3fv(u.golpe, M.golpe); gl.uniform3fv(u.dedo, M.dedo); gl.uniform1fv(u.calor, M.calor)
    gl.bindVertexArray(de.vao); gl.enable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, a.tf); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, M.n); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); lado = 1 - lado
  }
  const usa = (i, x) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.t) }
  function dibuja() {
    const e = M.es, asp = W / H; { const { p, u } = punto; gl.useProgram(p)
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
      gl.uniform1f(u.t, t); gl.uniform1f(u.mez, e.mez); gl.uniform1f(u.polvo, e.polvo); gl.uniform1f(u.asp, asp); gl.uniform1f(u.tam, M.tam ?? H / 430 * Math.sqrt(70000 / M.n)); gl.uniform1f(u.esc, e.esc); gl.uniform1f(u.densidad, M.densidad ?? .62); gl.uniform1f(u.corte, M.corte); gl.uniform1f(u.alto, M.alto); gl.uniform1f(u.area, M.area)
      gl.uniformMatrix3fv(u.rot, false, rotacion()); gl.uniform1fv(u.calor, M.calor); gl.uniform1fv(u.frio, M.frio); gl.uniform3fv(u.tono, e.tono)
      gl.bindVertexArray(lados[lado].vao); gl.drawArrays(gl.POINTS, 0, M.n); gl.disable(gl.BLEND) }
    gl.bindVertexArray(nada)
    const pasa = (de, a, dx, dy) => { gl.useProgram(desenfoca.p); gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.viewport(0, 0, a.w, a.h); usa(0, de); gl.uniform1i(desenfoca.u.s, 0); gl.uniform2f(desenfoca.u.paso, dx / a.w, dy / a.h); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    pasa(T.a, T.b, 1, 0); pasa(T.b, T.c, 0, 1); pasa(T.c, T.b, 1.6, 0); pasa(T.b, T.c, 0, 1.6); pasa(T.c, T.d, 1.4, 0); pasa(T.d, T.e, 0, 1.4); pasa(T.e, T.d, 2.2, 0); pasa(T.d, T.e, 0, 2.2)
    const { p, u } = mezcla; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); usa(0, T.a); usa(1, T.c); usa(2, T.e); gl.uniform1i(u.s, 0); gl.uniform1i(u.b1, 1); gl.uniform1i(u.b2, 2)
    gl.uniform1f(u.t, t); gl.uniform1f(u.asp, asp); gl.uniform1f(u.halo, M.halo); gl.uniform3fv(u.fondoA, e.fondoA); gl.uniform3fv(u.fondoB, e.fondoB); gl.uniform2f(u.centro, e.sitio[0] / asp, e.sitio[1]); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function fotograma(ms) {
    mide(); const dt = Math.min(.05, Math.max(.001, (ms - antes) / 1000)); antes = ms; paso(dt)
    const n = dt > .02 ? 2 : 1; for (let i = 0; i < n; i++) simula(dt / n)
    dibuja()
  }
  return M
}
