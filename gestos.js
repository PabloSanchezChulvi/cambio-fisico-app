// El esqueleto y los movimientos. Cada ejercicio va de A (estirado) a B (contraído), con la técnica de Plan/Ejercicios.md.
// Ejes: x hacia fuera (el otro lado es su espejo), y arriba, z hacia delante. Ángulos en grados; positivo = hacia delante.
const J = { hombro: [.1995, .6011, -.0184], codo: [.2461, .2805, -.0299], muneca: [.2874, .0184, .023], nudillo: [.2944, -.078, .0445], mano: [.3011, -.1724, .0632], cadera: [.101, .0287, -.0195], rodilla: [.0862, -.4805, -.0172], tobillo: [.0816, -.908, -.0241], punta: [.092, -.9713, .1092], lumbar: [0, .2241, -.046], cuello: [0, .6839, -.0345], coronilla: [0, .9383, .0057] }

// ---------- Vectores, matrices 3×3 por filas y cuaterniones: lo justo ----------
const sum = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dif = (a, b) => sum(a, b, -1), esc = (a, k) => [a[0] * k, a[1] * k, a[2] * k], pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni = a => esc(a, 1 / (Math.hypot(...a) || 1))
const por = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
const mat = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[j + 3] + a[i * 3 + 2] * b[j + 6]); return r }
const tras = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], ID = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const enX = g => { const a = g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c] }
/** Marco con un eje a lo largo del hueso y otro en la bisagra. */
const marco = (d, h) => { const a = uni(d), b = uni(sum(h, a, -pt(a, h))), c = cruz(a, b); return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]] }
const aQ = m => { const t = m[0] + m[4] + m[8]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4] }
  const i = m[0] > m[4] && m[0] > m[8] ? 0 : m[4] > m[8] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i * 4] - m[j * 4] - m[k * 4]) * 2, q = []; q[i] = s / 4; q[j] = (m[j * 3 + i] + m[i * 3 + j]) / s; q[k] = (m[k * 3 + i] + m[i * 3 + k]) / s; q[3] = (m[k * 3 + j] - m[j * 3 + k]) / s; return q }
const aM = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
const medio = (a, b) => { const p = aQ(a), q = aQ(b), s = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -1 : 1, r = p.map((v, i) => v + q[i] * s), l = Math.hypot(...r) || 1; return aM(r.map(v => v / l)) }
const u0 = dif(J.codo, J.hombro), f0 = dif(J.muneca, J.codo), m0 = dif(J.rodilla, J.cadera), p0 = dif(J.tobillo, J.rodilla), X = [1, 0, 0]
const Fu = tras(marco(u0, cruz(u0, f0))), Ff = tras(marco(f0, cruz(u0, f0))), Fm = tras(marco(m0, X)), Fp = tras(marco(p0, X))

// ---------- Posturas ----------
// c pelvis, e espalda, k cuello; u brazo, f antebrazo (en ejes del pecho, o del mundo con w: 1); m muslo, p pierna, t pie (null = sigue a la pierna); g puño cerrado
const PIE = { c: 0, e: 0, k: 0, u: [.27, -.96, -.03], f: [.08, -.95, .27], m: [.14, -.99, .02], p: [.07, -1, -.03], t: 0, g: .25 }
const SENTADO = { ...PIE, c: -10, k: 6, m: [.24, -.06, .97], p: [.06, -1, -.02], g: 1 }, TUMBADO = { ...PIE, c: -90, m: [.3, -.12, .94], p: [.05, -1, -.08], g: 1 }, DE_PIE = { ...PIE, g: 1 }
const INCLINADO = { ...TUMBADO, c: -58, k: 14, m: [.3, -.3, .9] }, PRENSA = { ...PIE, c: -48, k: 18, u: [.3, -.9, .1], f: [.12, -.9, .35], t: -135, g: 1 }
const g = (base, A, B, o = {}) => ({ A: { ...base, ...A }, B: { ...base, ...A, ...B }, fijo: 'cadera', vista: -.6, ...o })
const respaldo = 'respaldo', asiento = 'asiento'
const GESTOS = {
  posado: g(PIE, { u: [.98, .1, .12], f: [-.38, .92, .08], g: 1, m: [.2, -.97, .02] }, { u: [.98, .17, .14], f: [-.56, .82, .04], k: -4 }, { fijo: 'tobillo', vista: -.45, lento: 1 }),
  quieto: g(PIE, {}, { e: -2, u: [.29, -.95, -.04] }, { fijo: 'tobillo', vista: null, lento: 1 }),
  jalon: g(SENTADO, { u: [.55, .84, .06], f: [.1, .99, .04] }, { c: -16, u: [.52, -.82, .16], f: [.08, .97, .2] }, { vista: 2.75, barra: .16, cable: [0, 1.75, .25], pon: [asiento], ver: 'torso' }),
  jalonNeutro: g(SENTADO, { u: [.24, .95, .2], f: [-.02, 1, .02] }, { c: -14, u: [.26, -.8, .46], f: [-.1, .93, .34] }, { vista: 2.7, barra: .03, cable: [0, 1.75, .3], pon: [asiento], ver: 'torso' }),
  dominada: g(PIE, { u: [.5, .86, .02], f: [.1, .99, .04], m: [.06, -.99, .1], p: [.03, -.8, -.6], t: null, g: 1 }, { c: 4, u: [.55, -.8, .18], f: [.06, .98, .16] }, { vista: 2.75, fijo: 'agarre', barra: .3, aire: .22 }),
  remo: g(SENTADO, { c: 8, u: [.12, -.2, .97], f: [.0, .1, .99] }, { u: [.17, -.86, -.45], f: [.02, .05, 1] }, { vista: 2.2, manijas: 1, pon: [asiento, 'pechera'], ver: 'torso' }),
  remoAbierto: g(SENTADO, { c: 8, u: [.3, -.08, .95], f: [-.02, .02, 1] }, { u: [.86, -.2, -.42], f: [.02, .02, 1] }, { vista: 2.55, manijas: 1, pon: [asiento, 'pechera'], ver: 'torso' }),
  remoTumbado: g(PIE, { c: 55, k: -25, m: [.18, -.86, -.5], p: [.06, -.9, -.42], t: 20, w: 1, u: [.14, -.99, .04], f: [.05, -.98, .12], g: 1 }, { u: [.78, .28, -.42], f: [0, -1, .02] }, { vista: 2.3, mancuernas: 'x', pon: ['pechera'] }),
  remoMano: g(PIE, { c: 72, k: -30, m: [.12, -.98, .16], p: [.05, -.99, -.08], w: 1, u: [.12, -.98, .14], f: [.02, -.98, .16], u2: [.2, -.97, .12], f2: [.05, -.98, .18], g: 1, m2: [.1, -.9, .42], p2: [.05, -.12, -.99], t2: null }, { u: [.24, .42, -.87], f: [.02, -1, .06] }, { vista: 1.9, mancuernas: 'z', solo: 1, pon: ['banco'] }),
  pressPlano: g(SENTADO, { c: -14, u: [.84, -.36, -.3], f: [0, .04, 1] }, { u: [.24, -.12, .96], f: [-.14, .06, .98] }, { vista: -.75, manijas: 1, pon: [asiento, respaldo], ver: 'torso' }),
  banca: g(TUMBADO, { u: [.82, -.42, -.2], f: [0, 0, 1] }, { u: [.32, -.06, .94], f: [.02, .02, 1] }, { vista: -1.05, barra: .3, discos: 1, pon: ['banco'] }),
  pressMancuernas: g(TUMBADO, { u: [.84, -.42, -.22], f: [.02, 0, 1] }, { u: [.24, -.06, .97], f: [-.1, .02, 1] }, { vista: -1.05, mancuernas: 'x', pon: ['banco'] }),
  inclinado: g(INCLINADO, { u: [.8, -.5, -.05], f: [0, .5, .86] }, { u: [.3, .42, .85], f: [.02, .54, .84] }, { vista: -.95, barra: .3, discos: 1, pon: ['banco'] }),
  inclinadoMancuernas: g(INCLINADO, { u: [.82, -.5, -.08], f: [.02, .5, .86] }, { u: [.22, .42, .87], f: [-.1, .54, .84] }, { vista: -.95, mancuernas: 'x', pon: ['banco'] }),
  pressHombro: g(SENTADO, { u: [.74, -.56, .32], f: [.02, .99, .08] }, { u: [.36, .91, .16], f: [-.12, .99, .02] }, { vista: -.5, manijas: 1, pon: [asiento, respaldo], ver: 'torso' }),
  pressHombroMancuernas: g(SENTADO, { u: [.74, -.56, .32], f: [.02, .99, .08] }, { u: [.36, .91, .16], f: [-.12, .99, .02] }, { vista: -.5, mancuernas: 'x', pon: [asiento, respaldo], ver: 'torso' }),
  lateral: g(DE_PIE, { u: [.2, -.97, .06], f: [.12, -.97, .2] }, { u: [.94, .0, .3], f: [.9, -.03, .42] }, { vista: -.3, mancuernas: 'z', fijo: 'tobillo', ver: 'torso' }),
  lateralSentado: g(SENTADO, { u: [.2, -.97, .06], f: [.12, -.97, .2] }, { u: [.94, .02, .3], f: [.9, -.03, .42] }, { vista: -.35, mancuernas: 'z', pon: [asiento], ver: 'torso' }),
  lateralPolea: g(DE_PIE, { u: [.12, -.97, .16], f: [-.02, -.95, .3], u2: [.27, -.96, -.03], f2: [.08, -.95, .27] }, { u: [.94, .0, .3], f: [.9, -.03, .42] }, { vista: -.3, solo: 1, cable: [-.55, -.95, .1], fijo: 'tobillo' }),
  curlMartillo: g(DE_PIE, { u: [.06, -.99, .1], f: [-.4, -.84, .36] }, { u: [.06, -.97, .2], f: [-.4, .68, .62] }, { vista: -.75, cuerda: 1, cable: [0, -.95, .85], fijo: 'tobillo', ver: 'torso' }),
  curlMartilloMancuernas: g(DE_PIE, { u: [.18, -.98, .04], f: [.1, -.97, .22] }, { u: [.17, -.97, .17], f: [.04, .76, .65] }, { vista: -.7, mancuernas: 'z', fijo: 'tobillo', ver: 'torso' }),
  curlInclinado: g(INCLINADO, { c: -40, w: 1, u: [.24, -.97, -.03], f: [.2, -.97, .12] }, { u: [.24, -.96, .08], f: [.1, .68, .72] }, { vista: -.85, mancuernas: 'x', pon: ['banco'], ver: 'torso' }),
  curlPredicador: g(SENTADO, { c: 6, u: [.14, -.76, .63], f: [.06, -.7, .71] }, { f: [-.02, .86, .5] }, { vista: -.85, barra: .08, pon: [asiento, 'atril'], ver: 'torso' }),
  curlPolea: g(DE_PIE, { u: [.16, -.9, .4], f: [.06, -.82, .57] }, { f: [.02, .84, .54] }, { vista: -.8, barra: .08, cable: [0, -.95, .95], fijo: 'tobillo', ver: 'torso' }),
  copa: g(DE_PIE, { c: 6, u: [0, .86, .5], f: [-.34, -.42, -.84], m2: [.12, -.93, .34], p2: [.06, -1, .06], m: [.12, -.96, -.24], p: [.06, -.94, -.34], t: 10 }, { u: [0, .88, .46], f: [-.26, .92, .28] }, { vista: 2.35, cuerda: 1, cable: [0, -.85, -.95], fijo: 'tobillo', ver: 'torso' }),
  copaMancuerna: g(SENTADO, { u: [-.06, .93, .34], f: [-.42, -.4, -.81] }, { u: [-.06, .95, .28], f: [-.42, .9, .12] }, { vista: 2.35, una: 1, pon: [asiento], ver: 'torso' }),
  jalonTriceps: g(DE_PIE, { c: 8, u: [.1, -.98, .1], f: [-.3, .22, .92] }, { u: [.1, -.985, .06], f: [-.24, -.94, .22] }, { vista: 2.3, barra: .06, cable: [0, 1.15, .45], fijo: 'tobillo', ver: 'torso' }),
  fondos: g(SENTADO, { u: [.34, -.3, -.88], f: [.02, -.98, .16] }, { u: [.22, -.97, -.1], f: [.06, -.98, .16] }, { vista: -1, manijas: 1, pon: [asiento, respaldo], ver: 'torso' }),
  aperturas: g(SENTADO, { u: [.95, -.12, -.1], f: [.72, -.04, .68] }, { u: [.34, -.14, .93], f: [-.36, .02, .93] }, { vista: -.5, manijas: 1, pon: [asiento, respaldo], ver: 'torso' }),
  aperturasBanco: g(TUMBADO, { u: [.95, -.14, -.14], f: [.7, 0, .7] }, { u: [.32, -.1, .94], f: [-.1, 0, .99] }, { vista: -1.05, mancuernas: 'z', pon: ['banco'] }),
  cruce: g(DE_PIE, { c: 14, k: -8, u: [.93, .24, -.02], f: [.76, .22, .6] }, { u: [.36, -.52, .78], f: [-.34, -.5, .8] }, { vista: -.45, manijas: 1, cable: [1.15, .95, -.2], doble: 1, fijo: 'tobillo', ver: 'torso' }),
  pajaros: g(PIE, { c: 42, k: -18, m: [.18, -.9, -.42], p: [.06, -.93, -.36], t: 18, u: [.16, -.72, .67], f: [.06, -.68, .73], g: 1 }, { u: [.95, -.12, .05], f: [.9, -.1, .4] }, { vista: 2.75, mancuernas: 'z', pon: ['pechera'] }),
  contractoraInversa: g(SENTADO, { c: 4, u: [.22, -.06, .97], f: [-.06, 0, 1] }, { u: [.96, -.06, -.12], f: [.88, -.04, .46] }, { vista: 2.75, manijas: 1, pon: [asiento, 'pechera'], ver: 'torso' }),
  cruceInverso: g(DE_PIE, { u: [-.12, .02, .99], f: [-.3, .04, .95] }, { u: [.96, -.04, -.08], f: [.93, -.03, .3] }, { vista: 2.75, cable: [-1.1, .6, .35], doble: 1, fijo: 'tobillo', ver: 'torso' }),
  pullover: g(DE_PIE, { c: 34, k: -14, u: [.18, .7, .68], f: [.08, .6, .8], m: [.14, -.98, .16], p: [.07, -1, -.1] }, { c: 26, u: [.2, -.96, .16], f: [.1, -.93, .32] }, { vista: 2.35, barra: .1, cable: [0, 1.2, .85], fijo: 'tobillo' }),
  pulloverBanco: g(TUMBADO, { u: [-.05, .97, .18], f: [-.42, .86, .28] }, { u: [-.05, .12, .98], f: [-.42, .22, .88] }, { vista: -1.2, una: 1, pon: ['banco'] }),
  hack: g(PIE, { c: -16, k: 8, u: [.5, -.78, .22], f: [-.06, .9, .42], m: [.12, -.97, .2], p: [.06, -1, .04], g: 1 }, { c: -20, m: [.3, -.02, .95], p: [.05, -.96, -.26] }, { al: 1, vista: -.85, fijo: 'tobillo', pon: [respaldo], hombreras: 1 }),
  sentadilla: g(PIE, { c: 4, k: -2, u: [.52, -.72, -.46], f: [.2, .93, .3], m: [.16, -.98, .1], p: [.07, -1, -.05], g: 1 }, { c: 32, k: -20, m: [.36, -.04, .93], p: [.06, -.93, -.35] }, { al: 1, vista: -.85, fijo: 'tobillo', nuca: 1 }),
  goblet: g(PIE, { c: 2, u: [.1, -.9, .42], f: [-.62, .6, .5], m: [.18, -.98, .1], p: [.08, -1, -.05], t: 10, g: 1 }, { c: 20, k: -12, m: [.42, .02, .91], p: [.06, -.9, -.42] }, { al: 1, vista: -.75, fijo: 'tobillo', una: 1 }),
  bulgara: g(PIE, { c: 6, u: [.18, -.98, .05], f: [.1, -.98, .18], w: 1, m: [.1, -.95, .3], p: [.05, -1, -.02], m2: [.1, -.944, -.329], p2: [.05, -.356, -.935], t2: null, g: 1 }, { c: 16, k: -8, m: [.16, -.25, .95], p: [.05, -.96, -.26], m2: [.1, -1, 0], p2: [.05, .58, -.81] }, { al: 1, vista: -1, fijo: 'tobillo', mancuernas: 'z', pon: ['cajon'] }),
  prensa: g(PRENSA, { m: [.16, .62, .77], p: [.05, .68, .73] }, { m: [.34, .92, .06], p: [-.04, -.12, .99] }, { al: 1, vista: -1, pon: ['banco'], plancha: 1 }),
  gemeloPrensa: g(PRENSA, { m: [.14, .6, .79], p: [.05, .66, .75], t: -154 }, { t: -96 }, { vista: 1.95, pon: ['banco'], plancha: 1 }),
  extension: g(SENTADO, { c: -26, k: 14, u: [.26, -.95, -.1], f: [.1, -.95, .25], m: [.16, .02, .99], p: [.04, -.99, -.1], t: null }, { p: [.08, .06, .99] }, { vista: -.85, pon: [asiento, respaldo], rodillo: .8 }),
  femoralSentado: g(SENTADO, { c: -18, k: 10, u: [.26, -.95, -.1], f: [.1, -.95, .25], m: [.16, .06, .99], p: [.06, -.02, 1], t: null }, { p: [.04, -.86, -.5] }, { vista: 2, pon: [asiento, respaldo], rodillo: .86 }),
  femoralTumbado: g(PIE, { c: 88, k: -30, u: [.5, .6, .6], f: [-.4, .84, .3], m: [.12, -.06, -.99], p: [.05, -.03, -1], t: null, g: 1 }, { p: [.05, .97, -.05] }, { vista: 2.2, pon: ['banco'], rodillo: .86 }),
  femoralPie: g(DE_PIE, { c: 14, u: [.3, -.5, .8], f: [.05, .1, .99], t: null, m: [.12, -.99, .04], p: [.05, -1, -.1], m2: [.12, -.98, .1], p2: [.06, -1, -.05], t2: 0 }, { p: [.05, .05, -1] }, { vista: 2.1, fijo: 'tobillo2' }),
  gemelo: g(DE_PIE, { u: [.44, -.5, .72], f: [-.05, .9, .42], m: [.13, -.99, .03], p: [.07, -1, -.02], t: -16 }, { t: 34 }, { vista: 2.55, fijo: 'punta', hombreras: 1, escalon: 1 }),
  crunchPolea: g(PIE, { c: 14, e: 0, m: [.13, -.97, .2], p: [.05, -.04, -1], t: 80, u: [.22, .5, .82], f: [-.52, .3, -.8], g: 1 }, { c: 22, e: 68, k: 18 }, { vista: -1, cuerda: 1, cable: [0, 1.35, .4], fijo: 'tobillo' }),
  crunchMaquina: g(SENTADO, { c: -6, u: [.32, .3, .9], f: [-.12, .95, -.25] }, { c: 2, e: 52, k: 14 }, { vista: -1, manijas: 1, pon: [asiento, 'lumbar'] }),
  crunchSuelo: g(TUMBADO, { m: [.16, .66, .74], p: [.05, -.74, .67], t: 0, u: [.34, -.6, .72], f: [-.7, .5, .5] }, { e: 40, k: 14 }, { vista: -1.15, pon: ['banco'] }),
  crunchInverso: g(TUMBADO, { m: [.12, .72, .68], p: [.05, -.42, .9], t: null, u: [.34, .9, .28], f: [-.2, .72, -.66] }, { c: -138, e: 48, m: [.12, .8, -.6], p: [.05, .5, .86] }, { vista: -1.15, fijo: 'cuello', pon: ['banco'] }),
  rodillas: g(PIE, { u: [.24, -.96, -.12], f: [.04, .02, 1], m: [.08, -.99, .08], p: [.04, -1, -.04], t: null, g: 1 }, { c: -34, e: 42, m: [.12, .3, .95], p: [.05, -.96, .1] }, { vista: -.95, fijo: 'cuello', manijas: 1, pon: ['lumbar'] }),
  cadera45: g(PIE, { c: 122, k: -14, u: [.4, -.72, .56], f: [-.78, .42, .46], m: [.12, -.7, -.7], p: [.06, -.7, -.7], t: null, g: 1 }, { c: 46 }, { vista: 2, pon: ['cadera'], tiempo: 'baja' }),
  hipThrust: g(PIE, { c: -38, k: 26, u: [.3, -.88, .34], f: [-.02, -.86, .5], m: [.2, .34, .92], p: [.06, -.98, -.2], g: 1 }, { c: -88, k: 34, u: [.3, -.95, .1], f: [-.02, -.98, .2], m: [.2, -.02, .98], p: [.06, -1, 0] }, { vista: -1.15, fijo: 'cuello', hueso: 1, pon: ['lumbar'] }),
  patada: g(PIE, { c: 26, k: -10, u: [.34, -.4, .85], f: [-.05, .2, .98], m: [.12, -.55, .83], p: [.05, -.9, -.42], m2: [.12, -.97, .2], p2: [.06, -1, -.06], t2: 0, t: null, g: 1 }, { m: [.12, -.86, -.5], p: [.05, -.9, -.44] }, { vista: 2, fijo: 'tobillo2', pon: ['pechera'] }),
  rumano: g(PIE, { c: 2, w: 1, u: [.12, -.99, .1], f: [.06, -.99, .14], m: [.13, -.98, .08], p: [.07, -1, -.05], g: 1 }, { c: 74, k: -26, u: [.12, -.99, .06], f: [.06, -.99, .02], m: [.13, -.92, .4], p: [.07, -1, -.06] }, { al: 1, vista: 1.95, fijo: 'tobillo', barra: .3, discos: 1 }),
}
/** Qué movimiento es cada ejercicio. El primero que encaja, manda. */
const CUAL = [
  [/crunch inverso/, 'crunchInverso'], [/elevación de rodillas/, 'rodillas'], [/crunch en máquina/, 'crunchMaquina'], [/colchoneta/, 'crunchSuelo'], [/crunch/, 'crunchPolea'],
  [/gemelo.*prensa/, 'gemeloPrensa'], [/gemelo/, 'gemelo'], [/prensa/, 'prensa'], [/hack/, 'hack'], [/búlgara/, 'bulgara'], [/goblet/, 'goblet'], [/sentadilla/, 'sentadilla'], [/rumano/, 'rumano'], [/hip thrust/, 'hipThrust'], [/extensión de cadera/, 'cadera45'], [/máquina de glúteo/, 'patada'], [/extensión de cuádriceps/, 'extension'],
  [/femoral tumbado/, 'femoralTumbado'], [/femoral de pie/, 'femoralPie'], [/femoral/, 'femoralSentado'],
  [/jalón de tríceps/, 'jalonTriceps'], [/fondos/, 'fondos'], [/sobre la cabeza con mancuerna/, 'copaMancuerna'], [/sobre la cabeza/, 'copa'], [/dominadas/, 'dominada'], [/jalón.*(neutro|una mano)/, 'jalonNeutro'], [/jalón/, 'jalon'], [/pullover con mancuerna/, 'pulloverBanco'], [/pullover/, 'pullover'],
  [/boca abajo en banco.*|remo con mancuernas/, 'remoTumbado', /remo/], [/pájaros/, 'pajaros'], [/contractora inversa/, 'contractoraInversa'], [/cruce inverso/, 'cruceInverso'], [/remo con mancuerna/, 'remoMano'], [/remo.*codos abiertos/, 'remoAbierto'], [/remo/, 'remo'],
  [/aperturas con mancuernas/, 'aperturasBanco'], [/cruce/, 'cruce'], [/aperturas/, 'aperturas'], [/press de hombro.*mancuernas/, 'pressHombroMancuernas'], [/press de hombro/, 'pressHombro'], [/inclinado con mancuernas a|press inclinado con mancuernas/, 'inclinadoMancuernas'], [/press inclinado/, 'inclinado'], [/press plano con mancuernas/, 'pressMancuernas'], [/press de banca/, 'banca'], [/press/, 'pressPlano'],
  [/lateral.*sentado/, 'lateralSentado'], [/lateral en polea/, 'lateralPolea'], [/lateral/, 'lateral'], [/martillo con mancuernas/, 'curlMartilloMancuernas'], [/martillo/, 'curlMartillo'], [/curl inclinado/, 'curlInclinado'], [/predicador/, 'curlPredicador'], [/curl/, 'curlPolea'],
]
export const gestoDe = e => { const n = e.toLowerCase(); return CUAL.find(([r, , y]) => r.test(n) && (!y || y.test(n)))?.[1] ?? null }

// ---------- De la postura a los huesos ----------
const lerp = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
/** Completa una postura: el otro lado, las bisagras y el pie. */
function llena(P) {
  const q = { ...P, w: P.w ?? 0 }
  for (const [a, b] of [['u', 'u2'], ['f', 'f2'], ['m', 'm2'], ['p', 'p2']]) { q[a] = uni(P[a]); q[b] = P[b] ? uni(P[b]) : q[a] }
  const h = (u, f) => { const c = cruz(u, f), l = Math.hypot(...c); return uni(sum(esc(c, 1 / (l || 1)), [-1, 0, 0], l < .12 ? .8 : 0)) }
  q.h = h(q.u, q.f); q.h2 = h(q.u2, q.f2)
  const pie = (t, p) => t ?? Math.atan2(-p[2], -p[1]) * 180 / Math.PI; q.t2 = pie('t2' in P ? P.t2 : P.t, q.p2); q.t = pie(P.t, q.p); return q
}
const CLAVES = ['c', 'e', 'k', 'u', 'f', 'm', 'p', 't', 'g', 'u2', 'f2', 'm2', 'p2', 't2', 'h', 'h2', 'w']
const entre = (a, b, k) => { const r = {}; for (const c of CLAVES) r[c] = lerp(a[c], b[c], k); return r }
/** Huesos: 5 cadenas (tronco, brazos, piernas) de 7. Cada articulación lleva en medio un hueso a mitad de giro para que la carne no se estrangule. */
function huesos(P, raiz = [0, 0, 0]) {
  const H = new Float32Array(420), pos = {}, Rp = enX(P.c), Rc = enX(P.c + P.e), Rh = enX(P.c + P.e + P.k), pelvis = [0, J.cadera[1], J.cadera[2]]
  const pon = (l, i, R, de, a, esp) => { const t = dif(a, por(R, de)), o = (l * 7 + i) * 12; let m = [R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2]]; if (esp) m = m.map((v, j) => [1, 2, 3, 4, 8].includes(j) ? -v : v); H.set(m, o) }
  const enP = v => sum(sum(por(Rp, dif(v, pelvis)), pelvis), raiz), L = enP(J.lumbar), enC = v => sum(por(Rc, dif(v, J.lumbar)), L), C = enC(J.cuello)
  const tronco = [[Rp, pelvis, enP(pelvis)], [medio(Rp, Rc), J.lumbar, L], [Rc, J.lumbar, L], [medio(Rc, Rh), J.cuello, C], [Rh, J.cuello, C]]; for (let i = 0; i < 7; i++) pon(0, i, ...tronco[Math.min(i, 4)])
  Object.assign(pos, { pelvis: enP(pelvis), lumbar: L, cuello: C, coronilla: sum(por(Rh, dif(J.coronilla, J.cuello)), C), Rp, Rc })
  for (const lado of [0, 1]) {
    const s = lado ? '2' : '', Rw = P.w > .5 ? ID : Rc, u = P['u' + s], f = P['f' + s], h = P['h' + s], ul = P.w > .5 ? por(tras(Rc), u) : u
    // la escápula acompaña: sube con el brazo arriba y se abre con el brazo delante
    const S = enC(sum(J.hombro, [-.025 * Math.max(0, ul[1]), .055 * Math.max(0, ul[1] + .15), .03 * ul[2]])), Ru = mat(Rw, mat(marco(u, h), Fu)), Rf = mat(Rw, mat(marco(f, h), Ff)), E = sum(S, por(Ru, u0)), W = sum(E, por(Rf, f0)), K = sum(W, por(Rf, dif(J.nudillo, J.muneca)))
    const Rd = mat(Rf, enX(-155 * P.g)), b = [[Rc, J.lumbar, L], [medio(Rc, Ru), J.hombro, S], [Ru, J.hombro, S], [medio(Ru, Rf), J.codo, E], [Rf, J.codo, E], [medio(Rf, Rd), J.nudillo, K], [Rd, J.nudillo, K]]; b.forEach((x, i) => pon(1 + lado, i, ...x, lado))
    const D = enP(J.cadera), Rm = mat(marco(P['m' + s], X), Fm), Rs = mat(marco(P['p' + s], X), Fp), R = sum(D, por(Rm, m0)), T = sum(R, por(Rs, p0)), Rt = enX(P['t' + s])
    const p = [[Rp, pelvis, enP(pelvis)], [medio(Rp, Rm), J.cadera, D], [Rm, J.cadera, D], [medio(Rm, Rs), J.rodilla, R], [Rs, J.rodilla, R], [medio(Rs, Rt), J.tobillo, T], [Rt, J.tobillo, T]]; p.forEach((x, i) => pon(3 + lado, i, ...x, lado))
    const esp = v => lado ? [-v[0], v[1], v[2]] : v
    Object.assign(pos, { ['hombro' + s]: esp(S), ['codo' + s]: esp(E), ['muneca' + s]: esp(W), ['agarre' + s]: esp(sum(K, por(Rf, [0, .012, .03]))), ['cadera' + s]: esp(D), ['rodilla' + s]: esp(R), ['tobillo' + s]: esp(T), ['punta' + s]: esp(sum(T, por(Rt, dif(J.punta, J.tobillo)))), ['Rf' + s]: Rf })
  }
  return { H, pos }
}

// ---------- Aparatos: cilindros y cojines [desde, hasta, ancho, grueso, dirección del ancho, material] ----------
const HIERRO = 0, COJIN = 1, CABLE = 2, GOMA = 3
function aparatos(G, p) {
  const r = [], pata = q => { tubo(q, [q[0], G.suelo, q[2]], .02); tubo([q[0] - .16, G.suelo + .012, q[2]], [q[0] + .16, G.suelo + .012, q[2]], .012) }, tubo = (a, b, w = .012, k = HIERRO) => r.push([a, b, w, w, [0, 1, 0], k]), medioDe = (a, b) => esc(sum(a, b), .5), a = p.agarre, b = p.agarre2, eje = uni(dif(a, b))
  const cojin = (de, hasta, ancho, grueso, dir = X) => r.push([de, hasta, ancho, grueso, dir, COJIN]), enT = (R, o, v) => sum(por(R, v), o)
  if (G.barra) { const x = [sum(b, eje, -G.barra), sum(a, eje, G.barra)]; tubo(...x, .013); if (G.discos) for (const [q, s] of [[x[0], 1], [x[1], -1]]) { tubo(sum(q, eje, .02 * s), sum(q, eje, .055 * s), .17, GOMA); tubo(sum(q, eje, .06 * s), sum(q, eje, .085 * s), .12, GOMA); tubo(sum(q, eje, .01 * s), sum(q, eje, .1 * s), .03) } }
  if (G.nuca) { const n = enT(p.Rc, p.cuello, [0, -.055, -.12]); tubo(sum(n, X, -.62), sum(n, X, .62), .014); for (const s of [-1, 1]) { tubo(sum(n, X, .54 * s), sum(n, X, .58 * s), .19, GOMA); tubo(sum(n, X, .53 * s), sum(n, X, .6 * s), .035) } }
  if (G.hueso) { const n = enT(p.Rp, p.pelvis, [0, .02, .2]); tubo(sum(n, X, -.5), sum(n, X, .5), .03) }
  if (G.mancuernas) for (const [q, R, s] of G.solo ? [[a, p.Rf, 1]] : [[a, p.Rf, 1], [b, p.Rf2, -1]]) {
    let d = G.mancuernas === 'x' ? [1, 0, 0] : [0, 0, 1]; d = uni(G.mancuernas === 'x' ? d : cruz(por(R, uni(f0)), [1, 0, 0])); if (G.mancuernas === 'z' && Math.abs(d[2]) < .3 && Math.abs(d[1]) < .3) d = [0, 0, 1]; d = [d[0] * s, d[1], d[2]]
    tubo(sum(q, d, -.1), sum(q, d, .1), .014); for (const t of [-1, 1]) tubo(sum(q, d, .055 * t), sum(q, d, .12 * t), .046) }
  if (G.una) { const q = medioDe(a, b), d = [0, 1, 0]; tubo(sum(q, d, -.12), sum(q, d, .06), .015); tubo(sum(q, d, -.17), sum(q, d, -.1), .062); tubo(sum(q, d, .04), sum(q, d, .11), .062) }
  if (G.cuerda && G.cable) { const n = medioDe(a, b), d = uni(dif(G.cable, n)), nudo = sum(n, d, .1); tubo(a, nudo, .012, COJIN); tubo(b, nudo, .012, COJIN); tubo(nudo, G.cable, .005, CABLE) }
  else if (G.cable && G.doble) { const c2 = [-G.cable[0], G.cable[1], G.cable[2]]; tubo(a, G.cable, .005, CABLE); tubo(b, c2, .005, CABLE) }
  else if (G.cable) tubo(G.solo ? a : medioDe(a, b), G.cable, .005, CABLE)
  if (G.manijas) for (const [q, R, s] of [[a, p.Rf, 1], [b, p.Rf2, -1]]) { const n = por(R, [0, 0, 1]), d = [n[0] * s, n[1], n[2]], v = Math.abs(d[1]) > .75 ? [1, 0, 0] : [0, 1, 0]; tubo(sum(q, v, -.075), sum(q, v, .075), .02) }
  if (G.hombreras) for (const s of [-1, 1]) { const q = sum(s > 0 ? p.hombro : p.hombro2, por(p.Rc, [-.06 * s, .1, 0])), z = por(p.Rc, [0, 0, 1]); cojin(sum(q, z, -.13), sum(q, z, .1), .055, .03) }
  if (G.rodillo) { const de = p.rodilla, k = G.rodillo, q = lerp(p.rodilla, p.tobillo, k), q2 = lerp(p.rodilla2, p.tobillo2, k), d = uni(dif(p.tobillo, de)), n = uni(cruz([1, 0, 0], d)), z = /femoral/.test(G.id) ? .075 : -.075; cojin(sum(sum(q2, n, z), X, -.09), sum(sum(q, n, z), X, .09), .036, .036, [0, 1, 0]) }
  if (G.plancha) { const q = medioDe(p.punta, p.punta2), n = [0, .7, .7], c = [0, G.suelo?.[1] ?? q[1], G.suelo?.[2] ?? q[2]]; const o = sum(q, n, .05), t = [0, .7, -.7]; r.push([sum(o, t, -.24), sum(o, t, .2), .32, .016, X, HIERRO]) }
  if (G.escalon) { const q = medioDe(p.punta, p.punta2); cojin([-.3, q[1] - .05, q[2] - .02], [.3, q[1] - .05, q[2] - .02], .07, .03, [0, 0, 1]) }
  for (const x of G.pon ?? []) {
    if (x === asiento) { const q = p.pelvis; cojin([0, q[1] - .135, q[2] - .14], [0, q[1] - .135, q[2] + .3], .2, .032); pata([0, q[1] - .16, q[2] + .06]) }
    if (x === respaldo) cojin(enT(p.Rp, p.pelvis, [0, -.02, -.155]), enT(p.Rc, p.cuello, [0, .02, -.15]), .165, .03)
    if (x === 'banco') { const R = p.Rp, cab = G.id === 'remoMano' ? [0, 0, 0] : null; if (G.id === 'crunchInverso') { const a = G.pA; cojin(enT(a.Rp, a.pelvis, [0, -.1, -.15]), enT(a.Rp, a.pelvis, [0, .98, -.15]), .16, .034) } else if (cab) { const y = p.rodilla2[1] - .07, z = p.rodilla2[2]; cojin([-.1, y, z - .32], [-.1, y, z + .95], .15, .035) } else { cojin(enT(R, p.pelvis, [0, -.12, -.15]), enT(R, p.pelvis, [0, G.id === 'femoralTumbado' ? .75 : .98, G.id === 'femoralTumbado' ? .2 : -.15]), .16, .034) } }
    if (x === 'cajon') { const q = G.pA.tobillo2; cojin([q[0] - .3, q[1] - .06, q[2] - .06], [q[0] + .3, q[1] - .06, q[2] - .06], .15, .04, [0, 0, 1]) }
    if (x === 'pechera') cojin(enT(p.Rc, p.lumbar, [0, .02, .205]), enT(p.Rc, p.cuello, [0, -.1, .205]), .13, .03)
    if (x === 'atril') { const q = lerp(medioDe(p.codo, p.codo2), medioDe(p.hombro, p.hombro2), .1), d = uni(dif(p.codo, p.hombro)); d[0] = 0; const n = uni(cruz(X, d)); cojin(sum(sum(q, d, -.16), n, .085), sum(sum(q, d, .05), n, .085), .26, .028) }
    if (x === 'lumbar') { const q = enT(p.Rp, p.pelvis, [0, .3, -.17]); if (G.id === 'hipThrust') { const c = enT(p.Rc, p.cuello, [0, -.16, -.17]); cojin([-.42, c[1], c[2]], [.42, c[1], c[2]], .1, .05, [0, 0, 1]) } else cojin([0, p.pelvis[1], q[2]], [0, p.pelvis[1] + .5, q[2]], .15, .03) }
    if (x === 'cadera') { const d = uni(dif(p.rodilla, p.cadera)); d[0] = 0; const n = uni(cruz(d, X)), c = sum(p.pelvis, n, -.15); const o = n[2] > 0 ? sum(p.pelvis, n, .15) : c; cojin(sum(o, d, -.02), sum(o, d, .26), .17, .035) }
  }
  for (const [a, b, w, , , k] of [...r]) if (k === COJIN && G.pon?.includes('banco') && w > .14 && a[0] === b[0]) for (const t of [.16, .82]) pata(lerp(a, b, t))
  return r
}

// ---------- El que se mueve ----------
const suave = k => k * k * (3 - 2 * k), LISTO = {}
function prepara(id) {
  if (LISTO[id]) return LISTO[id]
  const G = { ...GESTOS[id], id }, A = llena(G.A), B = llena(G.B), pa = huesos(A).pos, base = pa[G.fijo] ?? pa.cadera
  const en = k => { const P = entre(A, B, k); P.raiz = dif(base, huesos(P).pos[G.fijo] ?? huesos(P).pos.cadera); P.raiz[0] = 0; return P }
  // Encuadre: todo lo que ocupa el gesto, visto desde su cámara
  const y = G.vista ?? 0, c = Math.cos(y), s = Math.sin(y), pts = [], fuera = G.ver === 'torso' ? /rodilla|tobillo|punta|^R/ : /^R/
  for (const k of [0, .5, 1]) { const { pos } = huesos(en(k), en(k).raiz); for (const [n, v] of Object.entries(pos)) if (!fuera.test(n)) pts.push([v[0] * c + v[2] * s, v[1], v]) }
  const lim = (i, f) => f(...pts.map(p => p[i])), x0 = lim(0, Math.min), x1 = lim(0, Math.max), y0 = lim(1, Math.min), y1 = lim(1, Math.max), cx = (x0 + x1) / 2, bajo = Math.min(...[0, .5, 1].flatMap(k => { const { pos: p } = huesos(en(k), en(k).raiz); return [p.tobillo[1] - .085, p.tobillo2[1] - .085, p.punta[1] - .03, p.punta2[1] - .03, p.rodilla[1] - .07, p.pelvis[1] - .16] })), disco = G.discos || G.nuca ? .16 : G.mancuernas ? .05 : 0
  Object.assign(G, { en, suelo: bajo - (G.aire ?? 0), foco: [cx * c, (y0 + y1) / 2, cx * s], alto: (y1 - y0) / 2 + .1, ancho: (x1 - x0) / 2 * 1.06 + .13 + disco, pA: huesos(en(0), en(0).raiz).pos }); return LISTO[id] = G
}
/** Lleva la postura de fotograma en fotograma: ritmo, respiración y paso suave de un gesto a otro. */
export function crearGesto() {
  let G = prepara('quieto'), t = 0, de = null, k = 1, ahora = G.en(0)
  const E = {
    get id() { return G.id }, get G() { return G }, fase: '', fuerza: 0, jadeo: 0, ritmo: 1,
    haz(id) { id = GESTOS[id] ? id : 'quieto'; if (id === G.id) return; de = ahora; k = 0; t = 0; G = prepara(id) },
    encuadre: id => prepara(GESTOS[id] ? id : 'quieto'),
    paso(dt, parado) {
      t += dt * E.ritmo; k = Math.min(1, k + dt / .8); let u
      if (G.lento) { u = parado ? .5 : .5 - .5 * Math.cos(t * (1.5 + E.jadeo * 2.6)); u *= 1 + E.jadeo; E.fuerza = 0; E.fase = '' }
      else {
        // 1 s de esfuerzo, una pausa corta y 2,4 s de vuelta. Los de «al» empiezan bajando.
        const c = 4.3, x = parado ? 1.2 : (t + .001) % c; u = x < .35 ? 0 : x < 1.35 ? suave(x - .35) : x < 1.8 ? 1 : x < 4.2 ? 1 - suave((x - 1.8) / 2.4) : 0
        E.fase = x < .35 || x >= 4.2 ? 'abajo' : x < 1.35 ? 'va' : x < 1.8 ? 'arriba' : 'vuelve'; E.fuerza = x > .3 && x < 1.8 ? 1 : .45 + .35 * u
        if (G.al) { const y = parado ? 2 : t % c; u = y < 2.4 ? suave(y / 2.4) : y < 2.7 ? 1 : y < 3.8 ? 1 - suave((y - 2.7) / 1.1) : 0; E.fase = y < 2.4 ? 'vuelve' : y < 2.7 ? 'abajo' : y < 3.8 ? 'va' : 'arriba'; E.fuerza = y > 2.6 && y < 3.8 ? 1 : .4 + .4 * u }
      }
      const P = G.en(u); if (k < 1) { const q = suave(k), r = entre(de, P, q); r.w = P.w; if (de.w !== P.w) { r.u = q < .5 ? de.u : P.u } r.raiz = lerp(de.raiz, P.raiz, q); ahora = r } else ahora = P
      if (k < 1 && de.w !== P.w) { ahora = { ...ahora, u: P.u, f: P.f, u2: P.u2, f2: P.f2, h: P.h, h2: P.h2 } }
      const { H, pos } = huesos(ahora, ahora.raiz); E.H = H; E.pos = pos; E.cosas = G.lento ? [] : aparatos(G, pos); E.asoma = suave(k); return E
    },
  }
  E.paso(0); return E
}
export const TODOS = Object.keys(GESTOS)
