import * as L from './logica.js'
import { crearMateria, GRUPOS } from './materia.js'
import { gestoDe } from './gestos.js'
import { hoy, LS, avisos, cfg, D, ocupado, error, cola, leerDatos, sincronizar, apuntar, foto, conectar, quitarDatos } from './datos.js'

const { num, lunes, diaDe, sumaDias } = L
const $ = (s, r = document) => r.querySelector(s)

// ---------- Texto ----------
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const coma = (x, dec) => x == null ? '' : (dec == null ? String(+(+x).toFixed(2)) : (+x).toFixed(dec)).replace('.', ',')
const kilos = kg => kg === 0 ? 'sin peso' : coma(kg)
/** Kilos en columna: los decimales ocupan siempre lo mismo y las unidades caen unas bajo otras. */
const enCol = kg => { const [a, b] = kilos(kg).split(','); return kg ? `${a}<span class="dec">${b ? `,${b}` : ''}</span>` : a }
const lista = xs => xs.join(', ').replace(/, ([^,]*)$/, ' y $1')
const fechaDe = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('es-ES', o).replace(',', '')
const larga = iso => fechaDe(iso, { weekday: 'long', day: 'numeric', month: 'long' })
const corta = iso => fechaDe(iso, { day: 'numeric', month: 'short' }).replace('sept', 'sep')
const mayus = t => t && t[0].toUpperCase() + t.slice(1), minus = t => t[0].toLowerCase() + t.slice(1)
const DIA = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' }
const musculo = m => mayus(({ biceps: 'bíceps', triceps: 'tríceps', cuadriceps: 'cuádriceps', gluteo: 'glúteo' })[m] ?? m.replaceAll('_', ' ').replace('deltoide', 'hombro'))
const reloj = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const varias = (n, una, mas) => `${n} ${n === 1 ? una : mas}`
/** «Remo con pecho apoyado, codos abiertos» -> [Remo, con pecho apoyado, codos abiertos] */
function parte(e) {
  const m = e.match(/^(.+?)(?:, | (?=(?:con|en|al|a|boca|sobre|de pie|de piernas|de rodillas|sentado|tumbado|específica)(?:\s|$)))(.*)$/)
  return m ? [m[1], m[2]] : [e, '']
}
const corto = e => minus(parte(e)[0])
/** Ancho de una cifra en em, para que el peso llene siempre el mismo hueco. */
const ancho = t => [...t].reduce((s, x) => s + (x === ',' ? .3 : x === ' ' ? .25 : /\d/.test(x) ? .66 : .56), .1).toFixed(2)
const rango = (a, b, p = 1) => Array.from({ length: Math.max(0, Math.round((b - a) / p) + 1) }, (_, i) => +(a + i * p).toFixed(1))

// ---------- Estado de la pantalla ----------
let fecha = hoy()  // el día elegido
const ui = { pantalla: 'hoy', ver: null, sel: null, panel: null, historia: null, mide: null, ult: null, borrada: null, seguro: null }
const pon = (k, v) => { try { LS.poner(k, v) } catch { avisar('No queda espacio en el móvil') } }
const decir = t => { $('#dicho').textContent = t }
let tope
function avisar(t, etiqueta, haz) {
  const a = $('#aviso'); ($('#ajustes[open]') ?? document.body).append(a); a.textContent = t; a.hidden = false
  if (haz) { const b = document.createElement('button'); b.className = 't'; b.textContent = etiqueta; b.onclick = () => { a.hidden = true; haz() }; a.append(b) }
  clearTimeout(tope); tope = setTimeout(() => { a.hidden = true }, 4500)
}

// ---------- La sesión ----------
const fase = () => L.faseDe(fecha, D.fases)
const sesionDe = s => D.sesiones.includes(s.sesion) ? s.sesion : diaDe(s.fecha)
const nombreDe = dia => D.rutina.find(r => r.dia === dia && +r.orden)?.nombre || ''
const musculosDe = dia => [...new Set(D.rutina.filter(r => r.dia === dia && +r.orden).map(r => musculo(r.musculo).toLowerCase()))].join(', ')
const seriesDe = (dia, columna) => D.rutina.filter(r => r.dia === dia).reduce((t, r) => t + (+r[columna] || 0), 0)
const hechasEn = (semana, dia) => D.series.filter(s => lunes(s.fecha) === semana && sesionDe(s) === dia).length

/** El día de esa semana en que cae una sesión. */
const diaEn = (semana, d) => sumaDias(semana, (L.DIAS.indexOf(d) + 6) % 7)
/** Lo que tocará en un ejercicio la próxima vez que salga después de un día: puede ser esa misma semana. */
const proximo = (e, p, series = D.series, desde = fecha) => L.consejo(series, e, p, rango(1, 7).map(n => sumaDias(desde, n)).find(x => D.rutina.some(r => +r.orden && r.ejercicio === e && r.dia === diaDe(x))) ?? sumaDias(desde, 7), D.fases)
const SUBE = ['sube', 'sobra']

function sesionActual() {
  const elegida = LS.leer('sesion', {})
  if (elegida.fecha === fecha && D.sesiones.includes(elegida.dia)) return elegida.dia
  const hecha = D.series.findLast(s => s.fecha === fecha), dia = hecha ? sesionDe(hecha) : diaDe(fecha)
  return D.sesiones.includes(dia) && !(fase().fuera === 'antes' && !hecha) ? dia : fase().fuera === 'antes' ? D.sesiones[0] : null
}

/** Los pesajes de una semana: cuántos y su media, con un decimal como la báscula. */
const pesajes = w => { const v = D.medidas.filter(x => lunes(x.fecha) === w && num(x.peso_kg)).map(x => num(x.peso_kg)); return { n: v.length, media: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) } }
const BASTAN = 4  // pesajes por semana para que su media se pueda comparar (Seguimiento.md)

/** Lo que solo vive aquí mientras se entrena: pesos puestos, orden cambiado, prisa, series de más y notas sin serie. */
const claveHoja = () => `${fecha}|${sesionActual()}`
const hoja = () => ({ kg: {}, extra: {}, nota: {}, ...LS.leer('hoja', {})[claveHoja()] })
function guardaHoja(v) {
  const t = LS.leer('hoja', {}), limite = sumaDias(hoy(), -7)
  pon('hoja', { ...Object.fromEntries(Object.entries(t).filter(([k]) => k >= limite)), [claveHoja()]: { ...hoja(), ...v } })
}

const TARDE = 'no cuenta como testigo'
/** La nota de una serie sin el «Sustituye a …» que pone la app. */
const sinCambio = (nota, e) => { const t = `Sustituye a ${e}`; return nota === t ? '' : nota.startsWith(t + '. ') ? nota.slice(t.length + 2) : nota }
/** La sesión de la fecha elegida: bloques de ejercicios con sus casillas, hechas o por hacer. */
function sesion() {
  const dia = sesionActual(), f = fase(), H = hoja(), cambios = LS.leer('cambios', {}); if (!dia) return null
  const deHoy = D.series.filter(s => s.fecha === fecha); let i = 0  // de cualquier sesión: la fila es fecha + ejercicio + serie y no puede pisarse
  let bs = L.bloques(D.rutina, dia).map(b => b.map(r => {
    const subs = [...new Set(D.rutina.filter(x => x.sustituye_a === r.ejercicio).map(x => x.ejercicio))]
    // Lo que se hizo en su lugar: los sustitutos del plan y cualquier otro cuya nota lo diga, aunque se apuntara en otro dispositivo
    const puestos = new Set([r.ejercicio, ...subs, ...deHoy.filter(s => sinCambio(s.notas, r.ejercicio) !== s.notas).map(s => s.ejercicio)])
    const activo = cambios[`${fecha}|${dia}|${r.ejercicio}`] ?? deHoy.findLast(s => puestos.has(s.ejercicio))?.ejercicio ?? r.ejercicio
    const suyas = deHoy.filter(s => s.ejercicio === activo).sort((a, b) => a.serie - b.serie), nums = suyas.map(s => num(s.serie))
    const otras = deHoy.filter(s => s.ejercicio !== activo && puestos.has(s.ejercicio))
    const total = Math.max(0, +r[f.columna] + (H.extra[r.ejercicio] ?? 0) - otras.length, ...nums), p = D.plan.get(activo) ?? r
    const c = L.consejo(D.series, activo, p, fecha, D.fases), kg = H.kg[activo] ?? num(suyas.at(-1)?.kg) ?? c.kg
    return { i: i++, r, p, subs, activo, c, kg, suyas, total, hechas: otras.length + suyas.length, plan: otras.length + total, falta: L.hueco(nums, total), testigo: r.testigo === 'si' && activo === r.ejercicio, descanso: +r.descanso_seg,
      celdas: [...otras.map(s => ({ e: s.ejercicio, n: num(s.serie), s })), ...rango(1, total).map(n => ({ e: activo, n, s: suyas.find(s => num(s.serie) === n) }))] }
  }))
  const its = bs.flat()
  if (H.orden) bs.sort((a, b) => H.orden.indexOf(a[0].r.ejercicio) - H.orden.indexOf(b[0].r.ejercicio))
  if (H.prisa) bs.slice(3).forEach(b => b.forEach(it => { it.fuera = !it.hechas }))
  // Un testigo que va tercero o después no mide nada: se dice y no se pregunta el RIR
  bs.forEach(b => b.forEach(it => { it.b = b; it.tarde = it.testigo && !it.hechas && its.filter(x => x !== it && x.hechas).length > 1 }))
  // «previo»: el bloque no ha empezado y nadie ha dicho que hoy se entrene. «viva»: lo que se ve es ahora.
  const previo = f.fuera === 'antes' && fecha === hoy() && !H.entrena && !deHoy.length
  return { dia, fase: f, previo, viva: !previo && fecha === hoy(), prisa: H.prisa, bs, its, toca: L.toca(bs), sinRir: its.find(it => it.r.testigo === 'si' && it.celdas.some(c => c.s && c.n === 1 && c.e === it.r.ejercicio && !c.s.rir && !c.s.notas.includes(TARDE))) }
}
/** Lo que se mira en la pantalla de serie: una serie que se corrige, el ejercicio abierto o el hueco. */
function foco(S) {
  if (ui.sel) {
    const { e, n } = ui.sel, it = S.its.find(it => it.celdas.some(c => c.s && c.e === e && c.n === n))
    if (it) {  // si se corrige una serie del ejercicio que se dejó, manda ese y no el que lo sustituye
      const p = D.plan.get(e) ?? it.r, suyas = it.celdas.filter(c => c.s && c.e === e).map(c => c.s)
      return { it: e === it.activo ? it : { ...it, activo: e, p, suyas, c: L.consejo(D.series, e, p, fecha, D.fases) }, ...ui.sel, s: suyas.find(s => num(s.serie) === n) }
    }
    ui.sel = null
  }
  const it = S.its[ui.ver] ?? S.toca
  return it && { it, e: it.activo, n: it.falta }
}
const pasoDe = (it, kg = it.kg) => it.c.paso ?? L.salto(D.series, it.activo, kg)
const topeDe = (it, kg) => L.tope(it.p, kg, pasoDe(it, kg))
const raya = (it, s) => num(s.reps) >= topeDe(it, num(s.kg)) ? 'tope' : ''
const previstasDe = (it, n = it.falta, kg = it.kg) => kg === null ? null : L.previstas(it.c, it.p, kg, n, it.suyas.at(-1))

const medio = p => Math.round((+p.reps_min + +p.reps_max) / 2)
/** La primera vez, tras cada serie: lo que has contestado o hecho dice si el peso es el tuyo. */
function tantea(it, u, f) {
  const kg = num(u.kg), dicho = it.suyas.findLast(s => num(s.kg) === kg && s.rir !== ''), rir = dicho ? num(dicho.rir) : null, reps = num(u.reps), va = L.tanteo(reps, rir, it.p, L.rirDe({ ...it.r, ejercicio: it.activo }, f, false))
  if (va < 0 && !kg) return 'Ibas justo. Repite sin peso.'
  if (!va) return rir === null ? 'Repite el peso.' : 'Ese es tu peso. Repítelo.'
  return `${va > 0 ? reps > +it.p.reps_max ? `Te salieron ${reps}` : `Te sobraban ${rir > 3 ? '4 o más' : rir}` : reps < +it.p.reps_min ? `Solo salieron ${reps}` : 'Ibas justo'}: prueba con ${kilos(Math.max(0, +(kg + va * pasoDe(it, kg)).toFixed(2)))}.`
}
/** Lo que toca la próxima vez, en una frase. */
const futuro = c => ({ sube: `La próxima vez subes a ${coma(c.kg)}.`, sobra: `La próxima vez subes a ${coma(c.kg)}.`, baja: `La próxima vez bajas a ${coma(c.kg)}.`, repite: `Con ${c.tope} en todas subes a ${coma(c.kg + c.paso)}.`, grande: `Con ${c.tope} en todas subes a ${coma(c.kg + c.paso)}.`,
  descarga: 'La próxima vez, descarga con el mismo peso.', vuelta: 'La próxima vez repites el peso de antes de la descarga.', fijo: 'La próxima vez, el mismo peso.' })[c.clase]

/** La frase del entrenador. */
function voz(it, f, n) {
  if (it.tarde) return 'Va después de otros dos ejercicios: esta semana este testigo queda en blanco.'
  if (n === it.total && n !== null && L.calibra(it.activo, f)) return 'Esta, al fallo: así calibras el RIR.'
  const { c } = it, u = it.suyas.at(-1), cambia = `${it.kg === c.kg ? 'hoy subes' : `te tocan ${coma(c.kg)}`}.`
  if (n === null) return futuro(proximo(it.activo, it.p))
  if (c.clase === 'primera' && u) return tantea(it, u, f)
  const testigo = it.r.testigo === 'si' && !it.testigo ? ' El testigo queda en blanco esta semana.' : ''
  const quedan = it.celdas.filter(x => !x.s)
  if (u && quedan.length && c.clase !== 'descarga' && it.suyas.every(s => raya(it, s) && num(s.kg) === it.kg)) {
    // La promesa se saca de la misma cuenta que se hará ese día, como si las que quedan también llegaran
    const tope = topeDe(it, it.kg), n = proximo(it.activo, it.p, [...D.series, ...quedan.map(x => ({ ...u, serie: String(x.n), reps: String(tope) }))])
    return `Con ${tope} en ${quedan.length === 1 ? 'la que queda' : 'las que quedan'}, ${SUBE.includes(n.clase) ? `la próxima vez subes a ${coma(n.kg)}` : 'llegas al tope. La próxima vez, el mismo peso'}.`
  }
  return { primera: `Primera vez. Busca un peso con el que salgan ${medio(it.p)} y te queden 3.`, fijo: 'Esta semana, el mismo peso.', sobra: `Te sobraban repeticiones: ${cambia}`, descarga: 'Descarga: el mismo peso, parando antes.', vuelta: 'Vienes de descarga: repites el peso de antes.',
    sube: `Hiciste ${topeDe(it, c.antes)} en todas: ${cambia}`, baja: `Ninguna llegó a ${esc(it.p.reps_min)}: hoy bajas.`,
    grande: `El salto a ${coma(c.kg + (c.paso ?? 0))} es grande. Antes, ${c.tope} en todas.`, repite: `Repites hasta que salgan ${c.tope} en todas.` }[c.clase] + testigo
}

// ---------- Piezas ----------
const ICONO = { atras: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', mas: '<path d="M12 6v12M6 12h12"/>', menos: '<path d="M6 12h12"/>', hecho: '<path d="m6 12.5 4 4 8-9"/>' }
const icono = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONO[n]}</svg>`
/** Dial de números: se gira con el dedo y se toca el que vale. */
const regla = ({ vals, en = () => true, centro, puesto, a, txt = coma, de, muda, id = '' }) => `<div class="regla ${muda ? 'muda' : ''}" data-de="${esc(id)}" role="group" aria-label="${de}">${vals.map(v =>
  `<button data-a="${a}" data-v="${v}" class="${en(v) ? 'en' : ''}${v === centro ? ' centro' : ''}" ${v === (centro ?? vals[0]) ? '' : 'tabindex="-1"'} ${puesto === undefined ? '' : `aria-pressed="${v === puesto}"`} ${muda ? 'aria-disabled="true"' : ''}><span>${txt(v)}</span></button>`).join('')}</div>`
const cuantas = v => v === 4 ? '4+' : v
const preguntaRir = (it, puesto, extra = '') => `<div class="pregunta cristal"><p><b>¿Cuántas te quedaban${extra}?</b>${fase().valida === 'no' ? '' : ' Sin este dato no cuenta como testigo.'}</p><div class="opciones" role="group" aria-label="Repeticiones que te quedaban en la primera serie de ${esc(corto(it.activo))}">${rango(0, 4).map(v => `<button data-a="rir" data-v="${v}" data-i="${it.i}" aria-pressed="${v === puesto}">${cuantas(v)}</button>`).join('')}</div></div>`
const nombre = (e, h = 'h2') => { const [a, b] = parte(e); return `<${h} class="${a.length > 18 ? 'largo' : ''}">${esc(a)}</${h}>${b ? `<p>${esc(b)}</p>` : ''}` }
/** Lo último apuntado o borrado cuando no hay descanso que lo enseñe, con su vuelta atrás. */
function huella(S) {
  const b = ui.borrada, u = ui.ult, s = u?.fecha === fecha && S.its.flatMap(x => x.celdas).find(c => c.s && c.e === u.e && c.n === u.n)?.s
  if (b) return `<div class="voz huella"><p>Serie ${esc(b.serie)} borrada</p><button class="t" data-a="rehaz">Deshacer</button></div>`
  return s ? `<div class="voz huella"><p>Apuntado: ${esc(s.reps)} en ${esc(corto(u.e))}</p><button class="t" data-a="corrige" data-v="${u.n}" data-e="${esc(u.e)}">Corregir</button><button class="t" data-a="deshacer">Deshacer</button></div>` : ''
}
const cabecera = (titulo, sub, conFecha = true) => `<header class="cab"><div class="alto">${conFecha ? `<label class="fecha pastilla"><span>${mayus(larga(fecha))}</span><input type="date" id="fecha" aria-label="Cambiar de día" value="${fecha}" max="${hoy()}"></label>` : ui.historia ? `<button class="pastilla" data-a="historia">${icono('atras')}Progreso</button>` : '<span></span>'}<button id="estado" class="pastilla" data-a="ajustes"></button></div><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ''}${conFecha && fecha !== hoy() ? '<button class="pastilla" data-a="ahora">Volver a hoy</button>' : ''}</header>`
/** Fichas de las series: encendida = hecha, con cerco = la que toca, apagada = las que vienen. */
const casillas = (it, tocan, ult, kg = it.kg) => it.celdas.map(c => c.s ? `<i class="si" ${ult && c.e === ult.e && c.n === ult.n ? 'data-ult' : ''}>${num(c.s.kg) === kg ? '' : `<small>${kilos(num(c.s.kg))}</small>`}<span class="${raya(it, c.s)}">${esc(c.s.reps)}</span></i>` : tocan && c.n === it.falta && it.kg !== null ? `<i class="hueco">${previstasDe(it)}</i>` : `<i>${it.kg === null ? '<u></u>' : previstasDe(it, c.n)}</i>`).join('')
/** Las primeras series, si se hicieron con otro ejercicio. */
const conOtro = it => { const o = it.celdas.filter(c => c.s && c.e !== it.activo); return o.length ? `${o.length === 1 ? 'La primera' : `Las ${o.length} primeras`}, ${lista([...new Set(o.map(c => corto(c.e)))])}` : '' }
/** Lo mismo que dice la línea, en palabras. */
const enVoz = it => { const h = it.celdas.filter(c => c.s).map(c => c.s.reps), q = it.plan - it.hechas; return esc(`${it.activo}. ${it.kg === null ? `Sin peso todavía, de ${it.p.reps_min} a ${it.p.reps_max} repeticiones` : it.kg ? `${coma(it.kg)} kilos` : 'Sin peso'}.${h.length ? ` ${h.length === 1 ? 'Hecha' : 'Hechas'} ${lista(h)}.` : ''}${conOtro(it) && ` ${conOtro(it)}.`}${q ? ` ${q === 1 ? 'Falta' : 'Faltan'} ${q}${it.kg === null ? '' : `, ${previstasDe(it)} previstas`}.` : ''}`) }

// ---------- Hoy ----------
const anillo = (h, dentro = '') => `<span class="anillo ${h >= 1 ? 'lleno' : ''}" style="--h:${h.toFixed(3)}">${dentro}</span>`
function vHoy() {
  const S = sesion(), f = fase(), explica = f.fuera ? '' : `<h2>Semana ${f.numero} de ${f.total}, ${esc(minus(f.fase))}</h2><p>${esc(f.nota)}</p>`
  const semana = `<section class="semana cristal">${f.fuera === 'antes' ? '<h2>Primera semana</h2><p>' + esc(f.nota) + '</p>' : explica}
    <div class="cinco">${D.sesiones.map(d => { const h = hechasEn(lunes(fecha), d), p = seriesDe(d, f.columna); return `<button data-a="sesion" data-v="${d}" aria-pressed="${d === S?.dia}" aria-label="${DIA[d]}, ${esc(nombreDe(d))}: ${h} de ${p} series"><span>${DIA[d].slice(0, 3)}</span>${anillo(Math.min(1, h / p), `<b>${h || p}</b>`)}<span>${esc(nombreDe(d))}</span></button>` }).join('')}</div></section>`
  if (!S) {
    const man = rango(1, 7).map(n => sumaDias(fecha, n)).find(d => D.sesiones.includes(diaDe(d))), d = diaDe(man)
    return `<div class="hoy libre">${cabecera('Descanso', `${man === sumaDias(fecha, 1) && fecha === hoy() ? 'Mañana' : `El ${DIA[d].toLowerCase()}`} toca ${esc(minus(nombreDe(d) || musculosDe(d)))}: ${varias(seriesDe(d, L.faseDe(man, D.fases).columna), 'serie', 'series')}. Si entrenas hoy, elige la sesión abajo.`)}<div class="cuerpo"></div><div class="hoja">${semana}</div></div>`
  }
  const fin = !S.toca, quedan = S.its.filter(it => !it.fuera).reduce((t, it) => t + it.plan - it.hechas, 0), min = L.minutos(S.bs), titulo = esc(nombreDe(S.dia) || DIA[S.dia]), con = nombreDe(S.dia) ? '' : `${esc(mayus(musculosDe(S.dia)))}. `
  document.body.toggleAttribute('data-fin', fin)
  const cab = S.previo ? cabecera(D.fases[0].semana <= sumaDias(fecha, 6) ? `Empieza el ${diaDe(D.fases[0].semana)}` : `Empieza el ${corta(D.fases[0].semana)}`, `${mayus(fechaDe(diaEn(D.fases[0].semana, S.dia), { day: 'numeric', month: 'long' }))}, ${esc(minus(nombreDe(S.dia) || musculosDe(S.dia)))}: ${quedan} series en unos ${min} minutos.`)
    : cabecera(titulo, f.fuera === 'despues' ? `${con}El bloque ha terminado. Pide la revisión para preparar el siguiente.` : fin ? `${con}${varias(S.its.reduce((t, it) => t + it.hechas, 0), 'serie hecha', 'series hechas')}.${S.prisa ? ' La versión corta cuenta como sesión cumplida.' : ''}`
      : `${con}${quedan === 1 ? 'Queda 1 serie' : `Quedan ${quedan} series`}. ${fecha === hoy() ? `Acabas hacia las ${new Date(Date.now() + min * 6e4).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}.` : `Estás apuntando el ${larga(fecha)}.`}`)
  const kgDe = (it, toca) => !toca && it.suyas.length ? Math.max(...it.suyas.map(s => num(s.kg))) : it.kg
  // El que toca, en grande
  const T = S.toca, grande = T ? (() => { const [a, b] = parte(T.activo), par = T.b.find(x => x.i !== T.i)
    return `<button class="destaca cristal" data-a="abre" data-i="${T.i}" aria-current="step" aria-label="${enVoz(T)}"><span class="nom"><b>${esc(a)}</b><small>${esc(conOtro(T) || b)}</small></span>
      <span class="kg ${T.kg ? '' : 'cero'}">${T.kg === null ? '' : `${kilos(T.kg)}${T.kg ? '<small>kg</small>' : ''}`}</span><span class="linea" style="--n:${T.celdas.length}">${casillas(T, true)}</span>
      <span class="va">${S.previo ? 'Ver la primera serie' : `Empezar la serie ${T.hechas + 1}`}</span>${par ? `<small class="junto">En superserie con ${esc(corto(par.activo))}</small>` : ''}</button>` })() : ''
  const fila = it => {
    const [a, b] = parte(it.activo), n = fin && it.hechas && it.kg !== null ? proximo(it.activo, it.p) : null, kg = kgDe(it)
    return `<li class="${it.fuera ? 'fuera' : ''}"><button data-a="abre" data-i="${it.i}" aria-label="${enVoz(it)}${n ? ` ${proxima(it, n).replace(/^<s>.*<strong>(.*)<\/strong>/, 'La próxima vez, $1')}.` : ''}">${anillo(it.plan ? it.hechas / it.plan : 0, it.hechas >= it.plan ? icono('hecho') : `<b>${it.plan - it.hechas}</b>`)}
      <span class="nom"><b>${esc(a)}</b><small>${n ? proxima(it, n) : esc(conOtro(it) || b)}</small></span><span class="der"><b class="kg ${kg ? '' : 'cero'}">${kg === null ? `${esc(it.p.reps_min)}-${esc(it.p.reps_max)}` : kilos(kg)}</b><span class="linea">${kg === null ? 'repeticiones' : casillas(it, false, null, kg)}</span></span></button></li>`
  }
  const resto = S.bs.map(b => b.filter(it => it !== T)).filter(b => b.length)
  const filas = resto.length ? `<ol class="sesion cristal">${resto.map(b => b.length > 1 ? `<li class="par"><ol>${b.map(fila).join('')}</ol></li>` : fila(b[0])).join('')}</ol>` : ''
  const prisa = S.prisa ? `<p class="prisa">${fin ? '' : 'Versión corta: cuenta como sesión cumplida. '}<button class="t" data-a="prisa">Hacerla entera</button></p>` : !fin && !S.previo && S.bs.length > 3 ? '<p class="prisa"><button class="t" data-a="prisa">Voy con prisa</button></p>' : ''
  return `<div class="hoy ${fin ? 'fin' : ''}">${cab}<div class="cuerpo"></div><div class="hoja">${fin ? `${huella(S)}${S.sinRir ? preguntaRir(S.sinRir, null, ` en la primera de ${corto(S.sinRir.activo)}`) : ''}${estreno(S)}` : grande}${filas}${prisa}${semana}</div></div>`
}
/** Al acabar: qué toca la próxima vez en ese ejercicio. */
const proxima = (it, n) => [...SUBE, 'baja'].includes(n.clase) ? `<s>${kilos(n.antes)}</s> <strong>${kilos(n.kg)}</strong>` : n.clase === 'descarga' ? 'Descarga: el mismo peso' : n.clase === 'vuelta' || n.clase === 'fijo' ? 'La próxima vez, el mismo peso' : n.mezcla ? `Repite ${kilos(n.kg)} en todas` : `Con ${n.faltan} más subes a ${coma(n.kg + n.paso)}`
/** Una sola cifra: la carga que se estrena o, si no sube nada, las repeticiones que faltan para la más cercana. */
function estreno(S) {
  const cs = S.its.filter(it => it.hechas).map(it => ({ it, n: proximo(it.activo, it.p) })).filter(x => x.n.ref)
  if (!cs.length) return ''
  const sube = cs.filter(x => SUBE.includes(x.n.clase)), en = x => esc(mayus(corto(x.it.activo))), pinta = (antetitulo, cifra, antes, txt) => `<section class="estreno cristal"><p>${antetitulo}</p><p class="cifron"><span data-cuenta>${cifra}</span>${antes ? `<s>${antes}</s>` : ''}</p><p>${txt}</p></section>`
  if (sube.length) { const { n } = sube[0], mas = sube.length - 1; return pinta(`${en(sube[0])} sube a`, coma(n.kg), kilos(n.antes), `kg la próxima vez.${mas ? ` ${mas === 1 ? 'Otro más sube' : `Otros ${mas} suben`} con él.` : ''}`) }
  const cerca = cs.filter(x => x.n.faltan > 0 && !x.n.mezcla).sort((a, b) => a.n.faltan - b.n.faltan)[0]
  if (cerca) { const { n } = cerca; return pinta(`${en(cerca)}: te ${n.faltan === 1 ? 'falta' : 'faltan'}`, String(n.faltan), '', `${n.faltan === 1 ? 'repetición' : 'repeticiones'} para subir a ${coma(n.kg + n.paso)} kg.`) }
  const { n } = cs[0]; return pinta(en(cs[0]), kilos(n.kg), '', n.clase === 'descarga' ? 'La semana que viene descargas: los mismos pesos, parando antes.' : 'La semana que viene, los mismos pesos.')
}

// ---------- Serie ----------
/** Las sesiones pasadas y la de hoy en barras: cada una sube hasta el tope, que es la línea. */
function barras(it, F, kg, prevista) {
  const { n, s } = F, u = it.suyas.at(-1), nueva = !it.c.previas.length, tope = kg === null ? +it.p.reps_max : topeDe(it, kg)
  const pasadas = nueva ? !s && u ? [{ fecha, kg: num(u.kg), sets: [] }] : [] : it.c.previas.slice(-4), base = Math.max(0, +it.p.reps_min - 5), alto = r => Math.max(.1, Math.min(1.12, (num(r) - base) / (tope - base))).toFixed(3), llega = (r, k) => num(r) >= L.tope(it.p, k, pasoDe(it, k)) ? 'tope' : ''
  const antes = nueva ? '' : pasadas.map((p, i) => `<li class="vez v${pasadas.length - i}" style="--n:${p.sets.length}"><span class="oculto">${corta(p.fecha)}, ${kilos(p.kg)}${p.kg ? ' kilos' : ''}: ${p.sets.map(x => x.reps).join(', ')}</span><span class="cols" aria-hidden="true">${p.sets.map(x => `<i class="${llega(x.reps, num(x.kg))}" style="--a:${alto(x.reps)}"><b>${esc(x.reps)}</b></i>`).join('')}</span><span class="pie" aria-hidden="true"><b>${kilos(p.kg)}</b><small>${corta(p.fecha)}</small></span></li>`).join('')
  const linea = it.celdas.map(c => {
    if (c.s && !(s && c.s === s)) return `<button data-a="corrige" data-v="${c.n}" data-e="${esc(c.e)}" class="${llega(c.s.reps, num(c.s.kg))} ${ui.ult?.n === c.n && ui.ult.e === c.e ? 'nueva' : ''}" style="--a:${alto(c.s.reps)}" aria-label="Serie ${c.n}: ${kilos(num(c.s.kg))} por ${esc(c.s.reps)}. Corregir"><b>${esc(c.s.reps)}</b>${num(c.s.kg) !== kg || c.e !== it.activo ? `<small>${kilos(num(c.s.kg))}</small>` : ''}</button>`
    return c.s || (!s && c.n === n && kg !== null) ? `<span class="hueco" style="--a:${alto(prevista)}" role="img" aria-label="Serie ${c.n}, ${c.s ? `corrigiéndola: ${prevista}` : `la que toca: ${prevista} previstas`}"><b>${prevista}</b></span>` : '<i style="--a:.1"><u></u></i>'
  }).join('')
  return `<ol class="barras ${it.celdas.length > 4 ? 'muchas' : ''} ${nueva ? 'nueva' : ''}"><li class="tope-raya" aria-hidden="true"><b>${tope}</b></li>${antes}<li class="deHoy" style="--n:${it.celdas.length}"><span class="cols">${linea}</span><span class="pie"><b>${fecha === hoy() ? 'Hoy' : corta(fecha)}</b></span></li></ol>`
}
function vSerie() {
  const S = sesion(), F = S && foco(S); if (!F) { ui.pantalla = 'hoy'; return vHoy() }
  const { it, n, s } = F, otro = it.b.find(x => x.i !== it.i), kg = s ? ui.sel.kg ?? num(s.kg) : it.kg, lleno = !s && n === null
  const f = S.fase, prevista = s ? num(s.reps) : lleno ? null : previstasDe(it), paso = kg === null ? null : pasoDe(it, kg)
  const panel = { ocupada: pOcupada, tecnica: pTecnica }[ui.panel]
  const cab = `<header class="alto"><button class="pastilla vuelve" data-a="hoy" aria-label="Volver a ${esc(nombreDe(S.dia) || DIA[S.dia])}">${icono('atras')}</button>${fecha === hoy() ? '<b class="demas pastilla" data-demas></b>' : `<b class="demas pastilla">${fechaDe(fecha, { weekday: 'short', day: 'numeric' })}</b>`}<span class="hueca"></span>${panel ? '<button class="pastilla" data-a="panel" data-v="">Volver a la serie</button>'
    : `<button class="pastilla" data-a="panel" data-v="tecnica">Técnica</button>${S.previo ? '' : '<button class="pastilla" data-a="panel" data-v="ocupada">Ocupada</button><button class="pastilla" data-a="nota">Nota</button>'}`}</header>
    <div class="quien">${nombre(F.e, 'h1')}</div>`
  if (panel) return `<div class="serie panel ${ui.panel}"><div class="cuerpo"></div>${cab}${panel(it, S)}</div>`

  const fallo = it.r.rir.match(/(nunca|sin llegar) al fallo/)?.[0]
  const reserva = `<p class="rango">${lleno ? '<b>Hecho</b>' : `<b>${s ? `Corrigiendo la serie ${n}` : `Serie ${n} de ${it.total}`}</b><span>De ${esc(it.p.reps_min)} a ${esc(it.p.reps_max)}</span><span>RIR ${esc(L.rirDe({ ...it.r, ejercicio: it.activo }, f, n === it.total))}${fallo ? `, ${fallo}` : ''}</span>`}</p>`
  const pregunta = ui.borrada ? '' : s && it.r.testigo === 'si' && F.e === it.r.ejercicio && n === 1 ? preguntaRir(it, s.rir === '' ? null : Math.min(4, num(s.rir))) : !s && S.sinRir ? preguntaRir(S.sinRir, null, S.sinRir.i === it.i ? ' en la primera' : ` en la primera de ${corto(S.sinRir.activo)}`) : ''
  const sig = L.toca(S.bs), junto = !s && !ui.borrada && ui.ult?.fecha === fecha && ui.ult.e === otro?.activo, pie = S.previo ? `<div class="acabado"><p>El ${fechaDe(diaEn(D.fases[0].semana, S.dia), { weekday: 'long', day: 'numeric' })} se apunta aquí.</p><button class="boton" data-a="entrena">Entrenar hoy</button></div>` : lleno ? `<div class="acabado">${sig ? `<button class="boton" data-a="sigue">Sigue con ${esc(corto(sig.activo))}</button>` : '<button class="boton" data-a="hoy">Ver el final</button>'}<button class="pastilla" data-a="otra">Otra serie</button></div>`
    : `<div class="dial">${regla({ id: `${F.e}|${n}`, vals: rango(1, 100), en: x => x >= +it.p.reps_min && x <= Math.max(+it.p.reps_max, it.c.tope ?? 0), centro: prevista ?? medio(it.p), a: 'rep', de: 'Repeticiones hechas', muda: kg === null })}<p class="pista">${kg === null ? 'Escribe antes los kilos' : 'Toca las que has hecho'}</p></div>`
  const suya = it.suyas.find(x => num(x.serie) === 1), deMas = !s && !lleno && hoja().extra[it.r.ejercicio] > 0 && n === it.total
  return `<div class="serie ${otro ? 'doble' : ''} ${pregunta ? 'pregunto' : ''} ${kg === null ? 'sinkg' : ''} ${s ? 'corrijo' : ''}"><div class="plana">${cab}
    ${otro ? `<div class="otro"><button class="pastilla" data-a="abre" data-i="${otro.i}">Con <b>${esc(corto(otro.activo))}</b><span class="linea">${otro.kg === null ? '' : `${kilos(otro.kg)}: `}${casillas(otro, false)}</span></button>${junto ? '<button class="t" data-a="deshacer">Deshacer</button>' : ''}</div>` : ''}
    <div class="carga"><label class="peso ${kg === null ? 'hueco' : ''}" style="--em:${ancho(kg === null ? '57,5' : kilos(kg))}"><input id="kg" ${kg === null ? '' : 'data-cifra'} type="text" inputmode="decimal" autocomplete="off" placeholder="kg" aria-label="Peso en kilos" value="${kg === null ? '' : kilos(kg)}" ${lleno || S.previo ? 'readonly' : ''}>${kg === null ? `<small>${L.queKilos(it.activo)}</small>` : ''}</label>${kg === null ? '<div class="cuerpo"></div>' : ''}</div>
    <div class="teclas">${lleno || S.previo ? '' : teclas(it, kg, paso)}</div>
    ${pregunta || !s && !junto && huella(S) || `<p class="voz">${voz(it, f, n)}</p>`}
    ${barras(it, F, kg, prevista)}${reserva}
    ${s ? `<div class="pide"><button class="pastilla" data-a="borra">Borrarla</button><button class="pastilla" data-a="suelta">Dejarla como está</button></div>` : ''}${pie}</div>
    ${S.previo ? '' : `<section class="debajo cristal"><label>Nota de ${esc(corto(it.activo))}<input id="nota" type="text" maxlength="200" autocomplete="off" placeholder="Asiento en 4, molestia, otra máquina" value="${esc(suya ? sinCambio(suya.notas, it.r.ejercicio) : hoja().nota[it.activo])}"></label>${lleno || s ? '' : deMas ? '<button class="t" data-a="menos">Quitar la serie añadida</button>' : '<button class="t" data-a="otra">Añadir una serie</button>'}</section>`}</div>`
}
/** Las teclas llevan escrito el peso al que te llevan. */
const teclas = (it, kg, paso) => kg === null ? (L.sinPeso(it.activo) ? `<button data-a="kg" data-v="0" data-i="${it.i}">Sin peso</button>` : '')
  : `${kg > 0 ? `<button data-a="kg" data-v="-1" data-i="${it.i}" aria-label="Bajar a ${kilos(Math.max(0, kg - paso))}">${icono('menos')}<span>${kilos(Math.max(0, +(kg - paso).toFixed(2)))}</span></button>` : ''}<button data-a="kg" data-v="1" data-i="${it.i}" aria-label="Subir a ${coma(kg + paso)}"><span>${coma(kg + paso)}</span>${icono('mas')}</button>`

/** La última vez: el peso y sus series. */
const ultima = u => `<i class="ult" aria-label="${kilos(u.kg)}: ${u.sets.map(s => esc(s.reps)).join(', ')}" role="img"><b>${kilos(u.kg)}</b><span>${u.sets.map(s => esc(s.reps)).join(' ')}</span></i>`
function pOcupada(it, S) {
  const i = S.bs.indexOf(it.b), sig = S.bs.slice(i + 1).find(b => b.some(x => !x.fuera && x.falta !== null)), deHoy = new Set(S.its.map(x => x.r.ejercicio))
  const opcion = e => { const u = L.previas(D.series, e).at(-1), [a, b] = parte(e); return `<li><button data-a="cambia" data-v="${esc(e)}"><span class="nom"><b>${esc(a)}</b><small>${esc(b)}</small></span>${u ? ultima(u) : ''}</button></li>` }
  const resto = [...D.plan.values()].filter(x => +x.orden && !deHoy.has(x.ejercicio) && !it.subs.includes(x.ejercicio) && x.ejercicio !== it.activo).map(x => x.ejercicio)
  return `<div class="hoja">${sig ? `<ul class="opcionesEj cristal"><li><button data-a="antes"><span class="nom"><b>Hago antes ${esc(sig.map(x => corto(x.activo)).join(' y '))}</b><small>Y luego vuelves a ${esc(corto(it.activo))}</small></span></button></li></ul>` : ''}
    ${it.r.testigo === 'si' ? '<p class="voz">Es un testigo. Si lo cambias, esta semana queda en blanco, no como caída.</p>' : ''}
    <h2>Lo cambias por</h2><ul class="opcionesEj cristal">${[it.r.ejercicio, ...it.subs].filter(e => e !== it.activo).map(opcion).join('')}</ul>
    <h2>Otro de la rutina</h2><ul class="opcionesEj cristal">${resto.map(opcion).join('')}</ul></div>`
}
function pTecnica(it) {
  const t = D.tecnica.get(it.activo) ?? D.tecnica.get(it.r.ejercicio); if (!t) return '<p class="voz">Este ejercicio no tiene ficha.</p>'
  return `<div class="tecnica hoja">${it.activo !== it.r.ejercicio && !D.tecnica.has(it.activo) ? `<p class="voz">La ficha es la de ${esc(corto(it.r.ejercicio))}.</p>` : ''}<div class="fotos">${t.fotos.map((f, i) => `<figure><img data-ruta="${esc(f)}" alt="${i ? 'Final' : 'Inicio'} del movimiento"></figure>`).join('')}</div><div class="ficha cristal">${texto(t.texto)}</div>${M && gestoDe(it.activo) ? '<p class="voz">La figura orienta el gesto. Para los detalles, manda la ficha.</p>' : ''}</div>`
}
/** El poco Markdown que usan las fichas: párrafos, listas y negrita. El texto se escapa antes. */
function texto(md) {
  const linea = t => esc(t.replace('⭐ ', '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(Para buscar un vídeo:<\/b> )(.+)/, (_, a, q) => `${a}<a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">${q}</a>`)
  return md.split(/\n\s*\n/).map(b => b.split('\n').map(l => `<p>${linea(l.replace(/^- /, ''))}</p>`).join('')).join('')
}

// ---------- Descanso ----------
function vDescanso() {
  const S = sesion(), d = LS.leer('descanso'); if (S?.its[ui.ver]?.falta === null) ui.ver = null
  const it = S && foco(S)?.it; if (!d || !it) { ui.pantalla = 'hoy'; return vHoy() }  // el mismo que abrirá «Empezar»
  const u = d.ult && (d.ult.fecha ?? fecha) === fecha && S.its.flatMap(x => x.celdas).find(c => c.s && c.e === d.ult.e && c.n === d.ult.n), otro = it.b.find(x => x.i !== it.i && x.falta !== null), m = D.plan.get(d.ult?.e)?.musculo
  return `<div class="descanso"><svg class="filo" aria-hidden="true"><defs><linearGradient id="brasa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd694"/><stop offset=".5" stop-color="#ff8a3c"/><stop offset="1" stop-color="#ff3d4a"/></linearGradient></defs><rect class="halo" width="100%" height="100%" rx="46" pathLength="1"/><rect width="100%" height="100%" rx="46" pathLength="1"/></svg>
    <header class="alto"><button class="pastilla vuelve" data-a="hoy" aria-label="Volver a ${esc(nombreDe(S.dia) || DIA[S.dia])}">${icono('atras')}</button><span class="hueca"></span>${u ? `<button class="pastilla" data-a="corrige" data-v="${u.n}" data-e="${esc(u.e)}">Corregir el ${esc(u.s.reps)}</button><button class="pastilla" data-a="deshacer">Deshacer</button>` : ''}</header>
    <div class="cuerpo"></div>
    <div class="reloj"><p class="tiempo" id="tiempo" role="timer"></p><p id="recupera" data-m="${m ? `${musculo(m)} recuperando` : 'Descanso'}">${m ? `${musculo(m)} recuperando` : 'Descanso'}</p></div>
    <div class="abajo">${S.sinRir ? preguntaRir(S.sinRir, null, S.sinRir.activo === u?.e ? '' : ` en la primera de ${corto(S.sinRir.activo)}`) : ''}
    <div class="viene cristal ${S.sinRir ? 'breve' : ''}"><div class="quien">${nombre(it.activo)}</div>
      <div class="pesa"><b class="kg ${it.kg === null ? 'hueco' : it.kg ? '' : 'cero'}">${it.kg === null ? 'Sin peso puesto' : `${kilos(it.kg)}${it.kg ? '<small>kg</small>' : ''}`}</b><div class="teclas">${it.kg === null ? '' : teclas(it, it.kg, pasoDe(it))}</div></div>
      <div class="linea" role="img" aria-label="${enVoz(it)}">${casillas(it, true, d.ult)}</div>
      ${otro ? `<p class="luego">Y seguido, ${esc(corto(otro.activo))}${otro.kg === null ? '' : `, ${kilos(otro.kg)}`}</p>` : ''}</div>
    <div class="botones"><button class="pastilla" data-a="mas">+30 s</button><button class="boton" data-a="empezar">Empezar</button></div></div></div>`
}

// ---------- Medidas ----------
const MEDIDAS = { peso_kg: ['Peso', 'kg', 30, 250], cintura_cm: ['Cintura', 'cm', 40, 200], sueno_h: ['Sueño', 'h', 0, 24], pasos: ['Pasos', '', 0, 100000], kcal: ['Calorías', 'kcal', 0, 10000], proteina_g: ['Proteína', 'g', 0, 500], notas: ['Nota', ''] }
function vMedidas() {
  const m = D.medidas.find(x => x.fecha === fecha) ?? {}, peso = num(m.peso_kg), ult = D.medidas.findLast(x => x.fecha < fecha && num(x.peso_kg)), previo = num(ult?.peso_kg)
  const c = peso === null || Math.abs(peso - previo) <= 2 ? previo ?? peso : peso  // la regla no se mueve al tocarla
  const w = lunes(fecha), esta = pesajes(w), otra = pesajes(sumaDias(w, -7)), el = ult && `${ult.fecha === sumaDias(hoy(), -1) ? 'Ayer' : `El ${corta(ult.fecha)}`}, ${coma(previo, 1)}.`
  const sub = peso === null ? ult ? `Toca lo que marque la báscula. ${el}` : 'Escribe lo que marque la báscula.' : esta.n > 1 ? `Media de ${esta.n < BASTAN ? `${esta.n} pesajes` : 'la semana'}, ${coma(esta.media, 1)} kg.${otra.n >= BASTAN ? ` La anterior, ${coma(otra.media, 1)}.` : ''}` : `Guardado.${el ? ` ${el}` : ''}`
  const linea = k => {
    const [t, u] = MEDIDAS[k], v = m[k] ?? '', p = D.medidas.findLast(x => x.fecha < fecha && x[k] && k !== 'notas')
    if (ui.mide === k) return `<li><label class="abierta"><span>${t}</span><input id="m-${k}" data-m="${k}" type="text" ${k === 'notas' ? 'maxlength="300"' : `inputmode="${/pasos|kcal/.test(k) ? 'numeric' : 'decimal'}"`} autocomplete="off" value="${esc(k === 'notas' ? v : v.replace('.', ','))}"><span>${u}</span></label>${p ? `<small>La última, ${coma(num(p[k]))} el ${corta(p.fecha)}</small>` : ''}</li>`
    return `<li><button data-a="mide" data-v="${k}"><span>${t}</span>${v ? `<b>${esc(k === 'notas' ? v : coma(num(v)))}${u ? ` ${u}` : ''}</b>` : '<u aria-label="sin apuntar"></u>'}</button></li>`
  }
  const dia = x => { const xs = [x.menu && `menú ${x.menu === 'si' ? 'sí' : 'no'}`, x.cintura_cm && `cintura ${coma(num(x.cintura_cm))}`, x.sueno_h && `${coma(num(x.sueno_h))} h`, x.pasos && `${coma(num(x.pasos))} pasos`, x.kcal && `${coma(num(x.kcal))} kcal`, x.proteina_g && `${coma(num(x.proteina_g))} g de proteína`].filter(Boolean).join(', ')
    return `<li><button data-a="dia" data-v="${esc(x.fecha)}" ${x.fecha === fecha ? 'aria-current="date"' : ''}><span>${mayus(fechaDe(x.fecha, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><b>${x.peso_kg ? coma(num(x.peso_kg), 1) : '<u></u>'}</b><small>${esc(xs)}</small></button></li>` }
  const dias = D.medidas.filter(x => x.fecha !== fecha && Object.keys(MEDIDAS).some(k => x[k])).toReversed().slice(0, 14)
  return `<div class="medidas">${cabecera('Peso', sub)}
    <section class="pesaje"><label class="peso ${peso === null ? 'hueco' : ''}" style="--em:${ancho(coma(peso ?? 75, 1))}"><input id="m-peso_kg" ${peso === null ? 'placeholder="kg"' : 'data-cifra'} data-m="peso_kg" type="text" inputmode="decimal" autocomplete="off" aria-label="Peso en kilos" value="${peso === null ? '' : coma(peso, 1)}"></label>${peso === null ? '<div class="cuerpo"></div>' : ''}
      ${c == null ? '' : `<div class="dial">${regla({ vals: rango(Math.max(30, c - 2), Math.min(250, c + 2), .1), en: x => Number.isInteger(x), centro: +c.toFixed(1), puesto: peso, a: 'peso', txt: x => coma(x, 1), de: 'Peso en kilos' })}</div>`}</section>
    <div class="hoja"><section class="menu cristal"><h2>Menú</h2><div class="segmentos" data-en="${m.menu ?? ''}" role="group" aria-label="¿Menú cumplido?">${[['si', 'Cumplido'], ['no', 'No']].map(([v, t]) => `<button data-a="menu" data-v="${v}" aria-pressed="${m.menu === v}">${t}</button>`).join('')}</div></section>
    <ul class="resto cristal">${Object.keys(MEDIDAS).filter(k => !/peso|menu/.test(k)).map(linea).join('')}</ul>
    ${dias.length ? `<section class="dias"><h2>Días anteriores</h2><ul class="cristal">${dias.map(dia).join('')}</ul></section>` : ''}</div></div>`
}
function medir(k, txt) {
  const [t, , min, max] = MEDIDAS[k], entero = /pasos|kcal/.test(k), x = entero ? txt.trim().replace(/\.(?=\d{3}(\D|$))/g, '') : txt.trim(), n = num(x)  // «8.500» pasos son ocho mil quinientos
  if (entero && n !== null && !Number.isInteger(n)) { avisar(`${t}: escribe el número entero`); return false }
  if (max && x && (n === null || n < min || n > max)) { avisar(`${t}: tiene que estar entre ${min} y ${max}`); return false }
  const v = max && x ? String(n) : x, antes = D.medidas.find(x => x.fecha === fecha)?.[k] ?? ''
  if (v !== antes && apuntar('medidas', { fecha, [k]: v })) decir(v ? `${t} guardado` : `${t} borrado`)
  return true
}

// ---------- Progreso: todo sobre el mismo eje de doce semanas ----------
const pct = v => `${+v.toFixed(2)}%`
function eje() {
  const F = D.fases, ya = F.findIndex(f => f.semana === lunes(hoy())), N = F.length
  const x = iso => Math.max(-1.5, (Date.parse(iso) - Date.parse(F[0].semana)) / 864e5 + .5) / 7 / N * 100
  const cls = i => i === ya ? 'aqui' : ''
  return { F, ya, N, x, cls, centro: w => (F.findIndex(f => f.semana === w) + .5) / N * 100, dentro: w => F.some(f => f.semana === w),
    fila: (et, celdas, cl = '') => `<div class="r ${cl}"><div class="et">${et}</div>${celdas}</div>`, tabla: (filas, cl = '') => `<div class="eje ${cl} ${ya < 0 ? 'sin' : ''}" style="--i:${ya};--N:${N}">${filas}</div>` }
}
/** Una línea con un punto por semana, a la altura de su valor. Las semanas que aún se medirán llevan una raya. */
function curva(E, sem, { base, alto, txt = v => coma(v, 0), mide = () => false, suelo }) {
  const ws = Object.keys(sem).filter(E.dentro).sort(), y = v => 50 - (v - base) / alto * 42, pts = ws.map(w => [E.centro(w), y(sem[w])])
  // Dos veces: entera y, encima, el trozo de esta semana, que va en tinta sobre el celeste
  const dibujo = (x, w) => `<svg viewBox="${x} 0 ${w} 100" preserveAspectRatio="none" aria-hidden="true">${suelo ? `<path d="M${[suelo.de, suelo.a].map((w, i) => `${(E.centro(w) + (i - .5) * 100 / E.N).toFixed(2)} ${y(suelo.v).toFixed(2)}`).join('L')}"/>` : ''}<polyline points="${pts.map(p => p.map(v => v.toFixed(2)).join()).join(' ')}"/></svg>`
  return `<div class="curva">${dibujo(0, 100)}${E.ya < 0 ? '' : dibujo(E.ya * 100 / E.N, 100 / E.N)}${ws.map((w, i) => `<i class="pt ${E.cls(E.F.findIndex(f => f.semana === w))}" style="left:${pct(pts[i][0])};top:${pct(pts[i][1])}"><em>${txt(sem[w])}</em></i>`).join('')}${E.F.filter(f => !sem[f.semana] && mide(f)).map(f => `<u class="${E.cls(E.F.indexOf(f))}" style="left:${pct(E.centro(f.semana))}"></u>`).join('')}</div>`
}
function vProgreso() {
  if (ui.historia) return vHistoria(ui.historia)
  const E = eje(), { F, ya, fila } = E, f = L.faseDe(hoy(), F), w = lunes(hoy()), fin = sumaDias(F.at(-1).semana, 6)
  const cab = cabecera(f.fuera === 'antes' ? `${F.length} semanas` : f.fuera ? 'Bloque terminado' : `Semana ${f.numero} de ${f.total}`, `${f.fuera ? '' : `${esc(f.fase)}. `}Del ${fechaDe(F[0].semana, { day: 'numeric', month: 'long' })} al ${fechaDe(fin, { day: 'numeric', month: 'long' })}.`, false)
  const semanas = fila('Semana', F.map((_, i) => `<i class="${E.cls(i)} ${i <= ya ? 'si' : ''}">${i + 1}</i>`).join(''), 'num') + `<div class="r fases" aria-hidden="true"><div class="et"></div>${[...L.agrupar(F.map((f, i) => ({ f, i })), x => x.f.fase)].map(([n, xs]) => `<span class="${E.cls(xs[0].i)} ${xs.length > 1 && xs.some(x => x.i === ya) ? 'partida' : ''}" style="grid-column:${xs[0].i + 2}/span ${xs.length};--s:${xs.length}">${esc(n)}</span>`).join('')}</div>`

  // Sesiones. Cumplida: hecha al menos la versión corta (los tres primeros bloques).
  let tocaban = 0, cumplidas = 0
  const minimo = (d, c) => L.bloques(D.rutina, d).slice(0, 3).flat().reduce((t, r) => t + +r[c], 0)
  const ses = D.sesiones.map(d => fila(`<b>${DIA[d].slice(0, 3)}</b> ${esc(nombreDe(d))}`, F.map((f, i) => {
    const h = hechasEn(f.semana, d), p = seriesDe(d, f.columna), pasada = diaEn(f.semana, d) < hoy(), v = h || (pasada ? 0 : p)
    if (pasada) { tocaban++; cumplidas += h >= minimo(d, f.columna) }
    return `<i class="celda ${E.cls(i)} ${h || pasada ? 'si' : ''}" style="--h:${p ? Math.min(1, h / p).toFixed(2) : 0};--k:${i}"><span>${v}</span></i>`
  }).join(''))).join('')

  // Peso: solo lo medido
  const M = D.medidas.filter(m => num(m.peso_kg)).map(m => [m.fecha, num(m.peso_kg)]), medias = [...L.porSemana(D.medidas, 'peso_kg')], u = medias.at(-1)
  let peso = '', dice = 'Aún no hay pesajes. Apunta el primero en Medidas.'
  if (M.length) {
    const ys = M.map(m => m[1]), medio = (Math.min(...ys) + Math.max(...ys)) / 2, amplio = Math.max(1, Math.max(...ys) - Math.min(...ys)), y = v => 50 - (v - medio) / amplio * 66
    const { media } = pesajes(u[0]), otra = pesajes(sumaDias(u[0], -7)), dif = Math.round((media - otra.media) * 10) / 10, sin = Math.abs(dif) < .15 ? 'igual que' : `${coma(Math.abs(dif), 1)} ${dif < 0 ? 'menos' : 'más'} que`
    dice = M.length === 1 ? `Un pesaje: ${coma(M[0][1], 1)} kg el ${corta(M[0][0])}. Con ${BASTAN} por semana, la media ya dice algo.` : `${u[0] === w ? 'Esta semana' : `La semana del ${corta(u[0])}`}, ${coma(media, 1)} kg de media${otra.n >= BASTAN ? `: ${sin} la anterior` : ''}.`
    // Cada cifra va pegada a su barra, por el lado donde hay menos pesajes
    const lado = (s, v) => { const cerca = M.filter(m => lunes(m[0]) === s).map(m => y(v) - y(m[1])).filter(d => Math.abs(d) < 14); return cerca.filter(d => d > 0).length > cerca.filter(d => d < 0).length ? 'bajo' : '' }
    peso = fila(`<span class="ultimo" style="top:${pct(y(u[1]))}"><b>${coma(u[1], 1)}</b> kg</span>`, `<div class="curva pesos ${M.length < 4 ? 'poco' : ''}">${M.map(([d, v]) => `<i class="dia ${lunes(d) === w ? 'aqui' : ''}" style="left:${pct(E.x(d))};top:${pct(y(v))}"></i>`).join('')}${medias.filter(([s]) => E.dentro(s)).map(([s, v], i, a) => `<i class="media ${s === w ? 'aqui' : ''}" style="left:${pct(E.centro(s))};top:${pct(y(v))}"></i><em class="${i ? 'pc' : ''} ${s === w ? 'aqui' : ''} ${lado(s, v)}" style="left:${pct(E.centro(s))};top:${pct(y(v))}">${coma(v, 1)}</em>`).join('')}</div>`, `kilos ${M.length < 4 ? 'poco' : ''}`)
  }

  // Testigos
  const T = L.testigos(D.series, D.rutina, F), luz = L.semaforo(T), base = t => t.referencia ?? Object.values(t.sem)[0], nombres = es => lista(es.map(corto)), rel = (t, v) => (v / base(t) - 1) * 100
  // El suelo: un 4,5 % por debajo de la mejor de las tres semanas anteriores (la misma cuenta que estado())
  const suelo = t => { const s = Object.keys(t.sem).sort().slice(-4); return s.length > 1 ? { de: s[0], a: s.at(-1), v: rel(t, Math.max(...s.slice(0, -1).map(w => t.sem[w])) * .955) } : null }
  const alto = Math.max(4, ...T.flatMap(t => [...Object.values(t.sem).map(v => Math.abs(rel(t, v))), Math.abs(suelo(t)?.v ?? 0)]))
  const regla = { '': `Se mide desde la semana 3 con ${D.series.length ? 'la primera serie de cada testigo' : `la primera serie de seis testigos: ${nombres(T.map(t => t.ejercicio))}`}. Apunta también las que te quedaban.`, verde: `${T.some(suelo) ? 'Ninguno cae un 4,5 % o más: no toques nada. La raya fina es ese límite.' : 'Primera medida. La semana que viene ya se compara.'}`, aviso: `${mayus(nombres(luz.caen))} ${luz.caen.length > 1 ? 'caen' : 'cae'} esta semana. Revisa técnica y sueño; si se repite, baja un 10 % ahí.`,
    ámbar: `${mayus(nombres(luz.repite))} ${luz.repite.length > 1 ? 'caen' : 'cae'} dos semanas seguidas: baja un 10 % solo ahí y revisa técnica y sueño.`, rojo: `${luz.caen.length} testigos caen esta semana. La siguiente: las series de la semana 2, la misma carga, RIR 2-3 y 7 horas de sueño.` }[luz.color].replace('semana 3', `semana ${F.findIndex(f => f.valida !== 'no') + 1}`)
  const tes = !D.series.length ? fila('<b>Testigos</b>', curva(E, {}, { base: 0, alto, mide: f => f.valida !== 'no' }), 'tes') : T.map(t => { const b = base(t), d = b && rel(t, t.ultima)
    return fila(`<button data-a="historia" data-v="${esc(t.ejercicio)}"><b>${esc(parte(t.ejercicio)[0])}</b>${t.ultima === null ? `<small class="ape">${esc(parte(t.ejercicio)[1])}</small>` : `<small class="dato">${coma(t.ultima, 0)} kg${Math.abs(d) < .05 ? '' : `, ${d > 0 ? '+' : '−'}${coma(Math.abs(d), 1)} %`}</small>`}</button>`, curva(E, Object.fromEntries(Object.entries(t.sem).map(([w, v]) => [w, rel(t, v)])), { base: 0, alto, suelo: suelo(t), txt: v => coma((v / 100 + 1) * b, 0), mide: f => f.valida !== 'no' }), 'tes') }).join('')

  // Series por músculo
  const V = L.volumen(D.series, D.rutina), planes = Object.fromEntries([...new Set(F.map(f => f.columna))].map(c => [c, L.volumenPlan(D.rutina, c)])), lleno = planes[F.find(f => f.referencia === 'si')?.columna ?? F[0].columna], max = Math.max(...Object.values(planes).flatMap(Object.values)), col = f.columna
  const vol = Object.keys(lleno).filter(m => lleno[m]).sort((a, b) => lleno[b] - lleno[a]).map(m => fila(`<b>${esc(musculo(m))}</b><small>${ya < 0 ? `${coma(planes[col][m])} la primera` : `${coma(V[w]?.[m] ?? 0)} de ${coma(planes[col][m] ?? 0)}`}</small>`, F.map((f, i) => { const p = planes[f.columna][m] ?? 0, h = V[f.semana]?.[m] ?? 0; return `<i class="barra ${E.cls(i)}" style="--p:${(p / max).toFixed(3)};--h:${(h / max).toFixed(3)}"><em class="${h ? 'si' : ''}">${coma(h || p)}</em></i>` }).join(''))).join('')

  // Lo demás que se mide
  const otras = ['cintura_cm', 'sueno_h', 'pasos', 'kcal', 'proteina_g'].map(k => { const s = [...L.porSemana(D.medidas, k)].filter(([w]) => E.dentro(w)); if (!s.length) return ''
    const vs = s.map(x => x[1]), a = Math.min(...vs), b = Math.max(...vs), [t, un] = MEDIDAS[k], dec = /pasos|kcal|prot/.test(k) ? 0 : 1
    return fila(`<b>${t}</b><small>${coma(vs.at(-1), dec)} ${un}</small>`, curva(E, Object.fromEntries(s), { base: (a + b) / 2, alto: Math.max((b - a) / 2, a * .01), txt: v => coma(v, dec) }), 'tes') }).join('')
  const men = L.agrupar(D.medidas.filter(m => m.menu), m => lunes(m.fecha)), menu = men.size ? fila('<b>Menú</b><small>días cumplidos</small>', F.map((f, i) => { const xs = men.get(f.semana); return `<i class="si ${E.cls(i)}">${xs ? xs.filter(m => m.menu === 'si').length : ''}</i>` }).join('')) : ''

  const todos = D.sesiones.map(d => `<div><h3>${DIA[d]}${nombreDe(d) ? `, ${esc(minus(nombreDe(d)))}` : ''}</h3><ul>${L.bloques(D.rutina, d).flat().map(r => { const u = L.previas(D.series, r.ejercicio).at(-1), [a, b] = parte(r.ejercicio); return `<li><button data-a="historia" data-v="${esc(r.ejercicio)}"><span class="nom"><b>${esc(a)}</b><small>${esc(b)}</small></span>${u ? ultima(u) : '<u></u>'}</button></li>` }).join('')}</ul></div>`).join('')

  // El cuerpo enseña la semana: cuanto más caliente, más series hechas de las que pide el plan
  const deSemana = ya < 0 ? {} : V[w] ?? {}, pide = planes[col]; ui.vol = Object.fromEntries(Object.keys(lleno).map(m => [m, pide[m] ? Math.min(1.05, (deSemana[m] ?? 0) / pide[m]) : 0]))
  const chips = `<div class="chips" role="group" aria-label="Series por músculo esta semana">${Object.keys(lleno).filter(m => lleno[m]).sort((a, b) => lleno[b] - lleno[a]).map(m => `<button class="pastilla" data-a="musculo" data-v="${m}" aria-pressed="${ui.musculo === m}" style="--h:${ui.vol[m].toFixed(2)}">${esc(musculo(m))} <b>${coma(deSemana[m] ?? 0)}<small> de ${coma(pide[m] ?? 0)}</small></b></button>`).join('')}</div>`
  return `<div class="progreso">${cab}<div class="cuerpo"></div>${chips}<div class="hoja">${E.tabla(semanas, 'cabeza cristal')}
    <section class="cristal"><h2>Series de cada sesión</h2>${tocaban ? `<p>${cumplidas} de ${tocaban} sesiones cumplidas.</p>` : ''}${E.tabla(ses)}</section>
    <section class="cristal"><h2>Peso</h2><p>${dice}</p>${peso && E.tabla(peso)}</section>
    <section class="cristal"><h2>Fuerza</h2><p>${esc(regla)}</p>${E.tabla(tes)}</section>
    ${D.series.length ? `<section class="cristal"><h2>Series hechas por músculo</h2>${E.tabla(vol, 'vol')}</section>` : ''}
    ${otras || menu ? `<section class="cristal"><h2>Medias de la semana</h2>${E.tabla(menu + otras)}</section>` : ''}
    ${D.series.length ? `<section class="todos cristal"><h2>Ejercicio a ejercicio</h2><div>${todos}</div></section>` : ''}</div></div>`
}
/** La historia de un ejercicio: repeticiones hacia arriba, semanas hacia la derecha y cada peso, un escalón. */
function vHistoria(e) {
  const E = eje(), p = D.plan.get(e), ps = L.previas(D.series, e), [a, b] = parte(e), it = { p, activo: e, c: {} }, u = ps.at(-1)
  if (!p) { ui.historia = null; return vProgreso() }
  const ayer = sumaDias(hoy(), -1), c = proximo(e, p, D.series, u?.fecha > ayer ? u.fecha : ayer)
  const dentro = ps.filter(x => E.dentro(lunes(x.fecha))), reps = dentro.flatMap(x => x.sets.map(s => num(s.reps))), y0 = Math.min(+p.reps_min, ...reps) - 1, y1 = Math.max(c.tope, +p.reps_max, ...reps) + 1, y = v => (y1 - v) / (y1 - y0) * 100
  const tramos = []; for (const x of dentro) if (tramos.at(-1)?.kg !== x.kg) tramos.push(x)
  const lineas = [+p.reps_min, +p.reps_max]
  const dibujo = E.tabla(E.fila('Semana', E.F.map((_, i) => `<i class="${E.cls(i)} ${i <= E.ya ? 'si' : ''}">${i + 1}</i>`).join(''), 'num') + E.fila(lineas.map(v => `<b style="top:${pct(y(v))}">${v}</b>`).join(''), `<div class="curva dibujo">${lineas.map(v => `<hr style="top:${pct(y(v))}">`).join('')}${tramos.map((x, i) => { const l = E.centro(lunes(x.fecha)) - 50 / E.N, cerca = i && l - E.centro(lunes(tramos[i - 1].fecha)) + 50 / E.N < 18; x.alto = cerca ? !tramos[i - 1].alto : false; return `<em class="escalon ${x.alto ? 'bajo' : ''} ${x === tramos.at(-1) ? 'si' : ''}" style="left:${pct(l)}"><span>${kilos(x.kg)}${i || !x.kg ? '' : ' kg'}</span></em>` }).join('')}${dentro.flatMap(x => x.sets.map((s, i) => `<i class="pt ${lunes(x.fecha) === lunes(hoy()) ? 'aqui' : ''}" style="--d:${i - (x.sets.length - 1) / 2};--m:${x.sets.length + 1};--x:${pct(E.centro(lunes(x.fecha)))};top:${pct(y(num(s.reps)))}"></i>`)).join('')}</div>`, 'alta'))
  const dice = !u ? 'Aún no lo has hecho. Aquí verás cada serie y cada subida de peso.' : futuro(c) + (p.testigo === 'si' ? ' Es un testigo: su fuerza se estima en kilos con la primera serie y el RIR.' : '')
  return `<div class="progreso historiaEj">${cabecera(esc(a), `${esc(mayus(b))}${b ? '. ' : ''}${dice}`, false)}<div class="cuerpo"></div><div class="hoja"><section class="cristal"><h2>Repeticiones</h2>${dibujo}</section>
    ${ps.length ? `<section class="lista cristal"><h2>Serie a serie</h2><ol style="--n:${Math.max(...ps.map(x => x.sets.length))}">${ps.toReversed().map(x => `<li class="${x.sets.some(s => num(s.kg) !== x.kg) ? 'mixta' : ''}"><span>${corta(x.fecha)}</span><b>${enCol(x.kg)}</b>${x.sets.map(s => `<i>${num(s.kg) === x.kg ? '' : `<small>${coma(num(s.kg))}</small>`}<span class="${raya(it, s)}">${esc(s.reps)}</span></i>`).join('')}</li>`).join('')}</ol></section>` : ''}</div></div>`
}

// ---------- Conectar y ajustes ----------
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone, raton = matchMedia('(hover: hover) and (pointer: fine)'), quieto = matchMedia('(prefers-reduced-motion: reduce)')
const CLAVE_NUEVA = 'https://github.com/settings/personal-access-tokens/new?name=Cambio+fisico&description=App+de+entrenamiento&expires_in=366&contents=write'
const deGithub = location.hostname.endsWith('.github.io')
function vConectar() {
  return `<form id="conectar"><h1>Conecta tus datos</h1><div class="cuerpo"></div><div class="hoja"><ol class="cristal">
    ${instalada || raton.matches ? '' : '<li><details><summary>Instala la app</summary><p>En iPhone, abre esta página en Safari y toca Compartir y Añadir a pantalla de inicio. En Android, abre el menú de Chrome y toca Instalar aplicación. Después ábrela desde el icono y sigue ahí.</p></details></li>'}
    <li><h2>Crea la clave en GitHub</h2><p>El enlace llega con el nombre y el permiso ya puestos. En «Repository access» elige «Only select repositories» y marca solo <b>${esc(cfg.repo.split('/')[1] || 'el repositorio de datos')}</b>. Pulsa «Generate token» y copia la clave.</p><a class="t" href="${CLAVE_NUEVA}" target="_blank" rel="noopener">Crear la clave</a></li></ol>
    <div class="cristal"><h2>Pégala aquí</h2><label>Clave<input id="clave" type="password" autocomplete="off" required></label><p>Se guarda solo en este dispositivo.</p>
    ${deGithub ? '' : `<label>Repositorio de datos<input id="repo" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="usuario/repositorio" value="${esc(cfg.repo)}"></label>`}<button class="boton">Conectar</button></div></div></form>`
}
const QUITAR = 'Quitar mis datos de este dispositivo'
function pintarAjustes() {
  const n = cola().length, ultima = LS.leer('ultima'), clave = error.startsWith('La clave'), suben = n === 1 ? 'Sube' : 'Suben'
  const sincroniza = `<button class="${clave ? 't' : 'boton'}" data-a="sincronizar">Sincronizar ahora</button>`
  const nueva = `<details ${clave ? 'open' : ''}><summary>Cambiar la clave</summary><form id="nueva-clave"><p>Caduca como mucho al año. <a href="${CLAVE_NUEVA}" target="_blank" rel="noopener">Crear otra en GitHub</a> no borra nada de aquí.</p><label>Clave nueva<input id="clave2" type="password" autocomplete="off" required></label><button class="boton">Guardar la clave</button></form></details>`
  document.body.append($('#aviso'))  // un aviso con el diálogo abierto vive dentro de él, para que se vea
  $('#ajustes').innerHTML = `<h2>Sincronización</h2>
    <p>${error ? `<b>${esc(error)}.</b> ` : ''}${n ? `Hay ${varias(n, 'cambio guardado', 'cambios guardados')} aquí. ${suben} ${clave ? 'cuando pongas una clave nueva' : `${n === 1 ? 'solo' : 'solos'} al haber conexión`}.` : 'Todo lo de este dispositivo está subido.'}</p>
    <p>Última vez: ${ultima ? new Date(ultima).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) : 'nunca'}</p>
    ${clave ? nueva + sincroniza : sincroniza + nueva}
    <button class="t" data-a="salir" ${n ? 'disabled' : ''}>${QUITAR}</button>
    <button class="t" data-a="cerrar">Cerrar</button><small>Modelo anatómico: BodyParts3D, © The Database Center for Life Science, CC BY 4.0, modificado.</small>`
}
function pintarEstado() {
  const b = $('#estado'), n = cola().length; if (!b) return
  b.classList.toggle('mal', !!error && error !== 'Sin conexión')
  b.textContent = ocupado ? 'Sincronizando' : error && error !== 'Sin conexión' ? 'Revisar' : n ? `${n} por subir` : error || 'Al día'
}

// ---------- Pintar ----------
const VISTAS = { hoy: vHoy, serie: vSerie, descanso: vDescanso, progreso: vProgreso, medidas: vMedidas, conectar: vConectar }
let visto = {}  // lo último pintado
/** Para volver a enfocar lo mismo después de rehacer la pantalla. */
const senas = e => !e || e === document.body ? '' : e.id ? '#' + CSS.escape(e.id) : e.dataset.a || e.dataset.vista ? e.tagName + ['a', 'v', 'i', 'e', 'vista'].filter(k => k in e.dataset).map(k => `[data-${k}="${CSS.escape(e.dataset[k])}"]`).join('') : ''
function pinta(fondo) {
  if (!cfg.clave || !LS.leer('ultima')) ui.pantalla = 'conectar'
  else { if (ui.pantalla === 'conectar') ui.pantalla = 'hoy'; leerDatos() }
  const activo = $('#vista').contains(document.activeElement) ? senas(document.activeElement) : '', reglas = [...document.querySelectorAll('.regla')].map(r => [r.dataset.de + $('.centro', r)?.dataset.v, r.scrollLeft])
  document.body.removeAttribute('data-fin')
  const html = VISTAS[ui.pantalla]()  // puede cambiar ui.pantalla si ya no queda nada que hacer ahí
  if (fondo && visto.html === html && visto.pantalla === ui.pantalla) return pintarEstado()
  visto = { html, pantalla: ui.pantalla, que: queToca() }
  document.body.dataset.pantalla = ui.pantalla; $('#vista').innerHTML = html
  $('#pestanas').hidden = !['hoy', 'progreso', 'medidas'].includes(ui.pantalla)
  for (const b of $('#pestanas').children) b.dataset.vista === ui.pantalla ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')
  if (ui.pantalla !== 'conectar') pintarEstado()
  centrar(reglas); tic()
  for (const img of document.querySelectorAll('img[data-ruta]')) foto(img.dataset.ruta).then(b => { img.src = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(img.src) }).catch(() => { img.parentElement.hidden = true })
  escena(); document.querySelectorAll('.progreso .hoja > *').forEach(e => ojo.observe(e))
  if (activo) { const h = $('#vista h1'); if (h) h.tabIndex = -1; ($(activo) ?? h)?.focus({ preventScroll: true }) }
}
/** Centra cada regla en su número, salvo si ya se veía la misma: entonces se queda donde la dejó el dedo. */
const centrar = (antes = []) => { for (const [i, r] of document.querySelectorAll('.regla').entries()) { const c = $('.centro', r) ?? $('.en', r); if (c) r.scrollLeft = antes[i]?.[0] === r.dataset.de + c.dataset.v ? antes[i][1] : c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2; r.en = null; gira(r) } }
/** El ejercicio, la serie y el peso que enseña la pantalla de serie o la de descanso. */
const queToca = () => { const S = ['serie', 'descanso'].includes(ui.pantalla) && sesion(), F = S && foco(S); return F ? [F.e, F.n, F.it.kg].join('|') : '' }
/** Tras sincronizar en segundo plano no se repinta si hay un campo en uso ni a mitad de una serie, salvo que haya cambiado lo que toca. */
function pintarSiLibre() {
  if (ui.pantalla === 'serie' || ui.pantalla === 'descanso') { leerDatos(); if (queToca() !== visto.que) { ir(ui.pantalla); avisar('Ha cambiado desde otro dispositivo') } return }
  if (document.activeElement?.matches('input')) { pintarEstado(); document.activeElement.addEventListener('blur', () => setTimeout(pintarSiLibre, 300), { once: true }) }
  else pinta(true)
}
function ir(v) {
  if (v !== 'serie') { ui.panel = null; ui.sel = null } if (v === 'hoy') ui.ver = null
  ui.borrada = ui.seguro = null; mismo = { ...dedo, hasta: Date.now() - dedo.t < 600 ? Date.now() + 600 : 0 }
  if (v !== 'hoy' && !history.state?.dentro) history.pushState({ dentro: true }, '')
  ui.pantalla = v; pinta(); scrollTo(0, 0); entra(); despierta()
  const h = $('#vista h1, .viene h2'), a = v === 'serie' && raton.matches ? $('.regla:not(.muda) .centro') ?? $('#kg:not([readonly])') : v === 'descanso' && raton.matches ? $('[data-a=empezar]') : null
  if (h) h.tabIndex = -1; (a ?? h)?.focus({ preventScroll: true })  // el teclado y el lector de pantalla siguen desde lo nuevo
}

// ---------- Escena: las partículas cuentan lo mismo que la pantalla ----------
let M = null, tocado = 0  // el motor (nulo si el móvil no puede) y la última vez que alguien tocó algo
/** Dónde mirar cada músculo: punto, giro y aumento. */
const MIRA = {
  pecho: [[.06, .5, .08], -.4, 2], espalda: [[0, .42, -.08], 3.5, 1.65], deltoide_anterior: [[.18, .55, 0], -.5, 2.3], deltoide_lateral: [[.2, .54, 0], -.95, 2.3], deltoide_posterior: [[.16, .53, -.05], 3.8, 2.2],
  biceps: [[.2, .42, 0], -.55, 2.3], triceps: [[.2, .42, -.05], 3.9, 2.2], abdomen: [[0, .24, .05], -.4, 1.9], cuadriceps: [[.03, -.26, 0], -.4, 1.6], isquios: [[.03, -.28, 0], 3.55, 1.6], gluteo: [[.04, .03, -.05], 3.65, 1.8], gemelo: [[.03, -.62, 0], 3.6, 1.8],
}
const BRASA = [1, .5, .18], ORO = [1, .64, .25], HIELO = [.42, .72, 1], CENTRO = [0, 0, 0]
const deGrupo = m => GRUPOS.indexOf(m)
let mira = { foco: CENTRO, zoom: 1 }, baile = 0
/** El cuerpo hace el ejercicio: su encuadre sale del propio movimiento. */
function hace(e) { const id = gestoDe(e); if (!id) return false; M.gesto.haz(id); mira = M.gesto.encuadre(id); M.quiere.giro = mira.vista; M.late = true; return true }
function escena() {
  if (!M) return
  const q = M.quiere, P = ui.pantalla, S = ['hoy', 'serie', 'descanso'].includes(P) && D ? sesion() : null
  q.calor.fill(0); q.frio.fill(0); q.polvo = 0; q.mez = 0; q.giro = null; q.tono = BRASA; q.cab = .04; q.fondoB = [.045, .085, .15]; mira = { foco: CENTRO, zoom: 1 }; M.late = false; M.vaiven = .13; M.jadeo = 0; M.gesto.ritmo = 1
  const enciende = (r, v) => { q.calor[deGrupo(r.musculo)] = Math.max(q.calor[deGrupo(r.musculo)], v); for (const m of r.secundarios.split(';').filter(Boolean)) q.calor[deGrupo(m)] = Math.max(q.calor[deGrupo(m)], v * .3) }
  const acerca = (m, k = 1) => { const [foco, giro, zoom] = MIRA[m] ?? [CENTRO, null, 1]; mira = { foco, zoom: 1 + (zoom - 1) * k }; q.giro = giro }
  let quieta = true
  if (P === 'conectar') { const [id, ...ms] = MUESTRA[baile % MUESTRA.length]; M.gesto.haz(id); mira = M.gesto.encuadre(id); q.giro = mira.vista; M.late = quieta = false; ms.forEach((m, i) => { q.calor[deGrupo(m)] = i ? .5 : 1 }) }
  else if (P === 'hoy' && S) {
    const ys = S.its.map(it => MIRA[it.p.musculo]?.[0][1] ?? 0), alto = ys.reduce((a, b) => a + b, 0) / ys.length
    for (const it of S.its) if (it.hechas) enciende(it.p, .45 + .6 * Math.min(1, it.hechas / it.plan))
    if (S.toca) { enciende(S.toca.p, .5); q.giro = MIRA[S.toca.p.musculo]?.[1] ?? null }
    mira = S.toca ? { foco: [0, alto * .72, 0], zoom: 1.46 } : { foco: CENTRO, zoom: 1.04 }
    if (S.toca) { if (hace(S.toca.activo)) { quieta = false; enciende(S.toca.p, 1) } } else { M.gesto.haz('posado'); mira = M.gesto.encuadre('posado'); q.giro = mira.vista; quieta = false }
    q.fondoB = S.toca ? q.fondoB : [.16, .06, .035]
  } else if (P === 'serie' && S && !ui.panel) {
    const F = foco(S), n = $('[data-cifra]'); if (!F) return
    if (n) { q.mez = 1; q.tono = SUBE.includes(F.it.c.clase) ? ORO : F.it.c.clase === 'descarga' ? HIELO : BRASA; q.fondoB = F.it.c.clase === 'descarga' ? q.fondoB : [.15, .055, .03]; escribeCifra(n) }
    else { acerca(F.it.p.musculo, .8); quieta = !hace(F.it.activo); enciende(F.it.p, quieta ? .75 : 1) }
  } else if (P === 'serie' && S) { const F = foco(S); if (F) { acerca(F.it.p.musculo, .8); quieta = !hace(F.it.activo); enciende(F.it.p, quieta ? .8 : 1) } }
  else if (P === 'descanso' && S) { const p = D.plan.get(LS.leer('descanso')?.ult?.e), sig = foco(S)?.it; if (p) { acerca(p.musculo); enciende(p, calorDescanso()) } q.fondoB = [.12, .055, .05]; if (quedan() < PREPARA && sig && hace(sig.activo)) { quieta = false; q.calor.fill(0); enciende(sig.p, 1) } const n = $('#recupera'); if (n) n.textContent = quieta ? n.dataset.m : `Ahora, ${corto(sig.activo)}` }
  else if (P === 'medidas') { const n = $('[data-cifra]'); if (n) { q.mez = 1; q.tono = HIELO; escribeCifra(n) } else mira.zoom = 1.02 }
  else if (P === 'progreso') {
    const m = ui.historia ? D.plan.get(ui.historia)?.musculo : ui.musculo
    for (const [g, v] of Object.entries(ui.vol ?? {})) if (GRUPOS.includes(g)) q.calor[deGrupo(g)] = v
    if (m) { if (ui.historia) q.calor.fill(0); acerca(m, .9); q.calor[deGrupo(m)] = Math.max(.7, q.calor[deGrupo(m)]) }
    if (ui.historia && hace(ui.historia)) { quieta = false; q.calor[deGrupo(m)] = 1 }
  }
  if (quieta) M.gesto.haz('quieto')
}
/** Lo que enseña la pantalla de conectar mientras no hay datos. */
const MUESTRA = [['posado', 'biceps', 'deltoide_lateral'], ['jalon', 'espalda', 'biceps'], ['sentadilla', 'cuadriceps', 'gluteo'], ['inclinadoMancuernas', 'pecho', 'deltoide_anterior'], ['rumano', 'isquios', 'gluteo'], ['lateral', 'deltoide_lateral']]
const PREPARA = 20, quedan = () => { const d = LS.leer('descanso'); return d ? (d.fin - Date.now()) / 1000 : 0 }  // los últimos segundos del descanso, el cuerpo enseña lo que viene
/** El músculo sale de la serie al rojo y se enfría según pasa el descanso. */
const calorDescanso = () => { const d = LS.leer('descanso'); return d ? .28 + .95 * Math.max(0, Math.min(1, (d.fin - Date.now()) / 1000 / d.total)) : .3 }
function escribeCifra(n) { const s = getComputedStyle(n), t = (n.value ?? n.textContent) || ''; if (t) M.escribe(t.replace('sin peso', '0'), { px: parseFloat(s.fontSize), peso: s.fontWeight }) }
const enMundo = (x, y) => { const h = innerHeight / 2; return [(x - innerWidth / 2) / h, (h - y) / h, 0] }
/** En cada fotograma el cuerpo y la cifra se ponen donde diga la página, así se mueven con ella. */
function ancla() {
  const h = innerHeight / 2, c = $('.cuerpo'), n = $('[data-cifra]'), q = M.quiere, tapa = $('.peso.hueco, .panel .hoja')?.getBoundingClientRect()
  const caja = c?.getBoundingClientRect(); M.corte = tapa && c && tapa.right > caja.left + 40 && tapa.left < caja.left + caja.width / 2 ? enMundo(0, tapa.top)[1] : -9  // el cuerpo se deshace antes de llegar al texto
  if (n) { const r = n.getBoundingClientRect(); M.es.sitioC = q.sitioC = enMundo(r.left + r.width / 2, r.top + r.height / 2) }
  if (c) { const r = c.getBoundingClientRect(), k = r.height / 2 / h; q.sitio = enMundo(r.left + r.width / 2, r.top + r.height / 2); q.foco = mira.foco
    if (mira.alto) { const H = $('.hoja, .reloj')?.getBoundingClientRect(), m = r.left + r.width / 2, t = H && H.left < m && H.right > m ? H.top : r.bottom, b = t > r.top + 120 ? Math.min(r.bottom, t + 14) : r.bottom, y = r.top + (ui.pantalla === 'descanso' ? 64 : 0), a = (b - y) / 2 / h; M.fondo = Math.max(-1, enMundo(0, b)[1] - .06); q.sitio = enMundo(r.left + r.width / 2, (y + b) / 2); q.esc = Math.min(a * .97 / mira.alto, r.width / 2 / h * .98 / mira.ancho) } else M.fondo = -1, q.esc = Math.min(k * .97, r.width / 2 / h * 2.1) * mira.zoom } else if (n) { q.sitio = q.sitioC; q.foco = CENTRO }
}
const vaiven = { x: 0, y: 0 }
let listo = 0
async function enciendeMotor() {
  const lienzo = $('#lienzo'), ahorra = navigator.connection?.saveData
  try { await document.fonts.load('750 300px Mona'); M = await crearMateria(lienzo, { n: raton.matches ? 64000 : 40000 }) } catch (e) { console.warn(e) }
  document.body.classList.toggle('sinmotor', !M); if (!M) return
  M.dprMax = raton.matches ? 2 : ahorra ? 1.25 : 1.75; if (quieto.matches) { M.gira = 0; M.parado = true }
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); M = null; document.body.classList.add('sinmotor') }, { once: true })
  lienzo.addEventListener('webglcontextrestored', enciendeMotor, { once: true })
  escena(); let antes = 0, suma = 0, vistos = 0; const suyo = M; listo = performance.now() + 1500  // el arranque y la vuelta de segundo plano siempre dan tirones: no cuentan
  const paso = ms => {
    if (M !== suyo) return
    requestAnimationFrame(paso); const dt = ms - antes, vivo = ms - tocado < 5000 || M.es.mez !== M.quiere.mez || Math.abs(M.es.vy) > .6
    if (dt < (vivo ? 12 : 30)) return  // en reposo, a 30 por segundo: menos batería
    antes = ms; ancla()
    const [x, y] = M.inclina; M.inclina = [x + ((vaiven.x || Math.sin(ms / 2100) * .14) - x) * .06, y + ((vaiven.y || Math.sin(ms / 2900) * .05) - y) * .06]
    if (ui.pantalla === 'descanso') { const g = deGrupo(D.plan.get(LS.leer('descanso')?.ult?.e)?.musculo); M.jadeo = quieto.matches ? 0 : Math.max(0, calorDescanso() - .28); if (quedan() < PREPARA !== !!M.late) escena(); else if (g > 0 && !M.late) M.quiere.calor[g] = calorDescanso() }
    if (ui.pantalla === 'conectar' && !quieto.matches && ms / 6800 > baile + 1) { baile = ms / 6800 | 0; escena() }
    M.fotograma(ms)
    // Si el móvil no llega, menos resolución y menos partículas hasta que vaya fino
    if (ms > listo) { suma += vivo ? dt : dt * .46; if (++vistos === 45 || suma > 1200 && vistos > 3) { if (suma / vistos > 22) M.afloja(suma / vistos); vistos = suma = 0 } }
  }
  requestAnimationFrame(paso)
}
/** La cifra revienta y las partículas vuelan al músculo que acaba de trabajar. */
function volar(boton, cambia) {
  const p = foco(sesion())?.it.p
  tocado = performance.now(); cambia()
  if (!M || !p || quieto.matches) return
  const r = boton?.getBoundingClientRect(); M.estalla(r?.width ? enMundo(r.left + r.width / 2, r.top) : M.es.sitioC, 80)
  if (ui.pantalla === 'serie') return
  M.es.mez = Math.min(M.es.mez, .8); M.calor[deGrupo(p.musculo)] = 1.7
  if (ui.pantalla === 'hoy') M.quiere.calor.forEach((v, g) => { if (v) M.calor[g] = 1.7 })  // la última: se enciende todo lo de hoy
}
/** Arrastrar el cuerpo lo gira, con inercia. */
let agarre = null
document.addEventListener('pointerdown', e => {
  tocado = performance.now(); luzDe(e); if (!M || !e.target.closest('.cuerpo')) return
  agarre = { x: e.clientX, y: e.clientY, t: e.timeStamp }; M.agarrado = true; M.quiere.giro = null
})
addEventListener('pointermove', e => {
  if (raton.matches) { vaiven.x = (e.clientX / innerWidth - .5) * .5; vaiven.y = (e.clientY / innerHeight - .5) * .22; luzDe(e) }
  if (!agarre || !M) return
  tocado = performance.now(); const dx = e.clientX - agarre.x, dt = Math.max(8, e.timeStamp - agarre.t); M.es.yaw += dx * .0075; M.es.vy = M.es.vy * .5 + dx * .0075 / dt * 1000 * .5; agarre = { x: e.clientX, y: e.clientY, t: e.timeStamp }
})
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { agarre = null; if (M) M.agarrado = false })
/** El cristal se ilumina donde está el dedo. */
function luzDe(e) { const c = e.target.closest?.('.cristal, .boton, .pastilla'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px') }

// ---------- Movimiento ----------
const CURVA = 'cubic-bezier(.2, .9, .25, 1)'
/** El dial en perspectiva: los números giran por detrás de un cilindro. */
function gira(r) {
  const w = r.clientWidth, c = r.scrollLeft + w / 2, hijos = r.children; if (!hijos.length || !w) return
  const p = hijos[0].offsetWidth, x0 = hijos[0].offsetLeft, i = Math.round((c - x0 - p / 2) / p), v = Math.ceil(w / p / 2) + 1
  for (let j = Math.max(0, i - v); j <= Math.min(hijos.length - 1, i + v); j++) { const d = (x0 + p * (j + .5) - c) / (w / 2), a = Math.min(1.1, Math.abs(d)), s = hijos[j].firstElementChild.style; s.transform = `translateY(${(a * a * 20).toFixed(1)}px) rotateY(${(-d * 52).toFixed(1)}deg) scale(${(1.06 - .56 * Math.min(1, a * 1.5)).toFixed(3)})`; s.opacity = (1 - .82 * a * a).toFixed(2) }
  if (r.en !== i) { hijos[r.en]?.classList.remove('lente'); hijos[i]?.classList.add('lente'); if (r.en != null && performance.now() - tocado < 3000) navigator.vibrate?.(3); r.en = i }
}
document.addEventListener('scroll', e => { if (e.target.matches?.('.regla')) { gira(e.target) } }, { capture: true, passive: true })
/** Cambia una cifra girando solo los dígitos distintos. */
function rueda(e, t) {
  const v = e.textContent; if (v === t) return
  if (v.length !== t.length) { e.innerHTML = [...t].map(c => `<span>${c}</span>`).join(''); return }
  ;[...t].forEach((c, i) => { if (v[i] === c) return; const s = e.children[i]; s.textContent = c; if (!quieto.matches) s.animate({ transform: ['translateY(-.34em) scaleY(.7)', 'none'], opacity: [.1, 1], filter: ['blur(6px)', 'blur(0)'] }, { duration: 380, easing: CURVA }) })
}
let entrada
/** Los paneles llegan uno detrás de otro solo al cambiar de pantalla, no en cada repintado. */
function entra() {
  const b = document.body.classList; clearTimeout(entrada); b.remove('entra'); void document.body.offsetWidth; b.add('entra'); entrada = setTimeout(() => b.remove('entra'), 1300); tocado = performance.now()
  if (quieto.matches) return
  for (const e of document.querySelectorAll('[data-cuenta]')) { const fin = num(e.textContent), dec = e.textContent.includes(',') ? 1 : 0; if (!fin) continue; const t0 = performance.now(), de = fin * .6, va = () => { const k = Math.min(1, (performance.now() - t0) / 1100); e.textContent = k < 1 ? coma(de + (fin - de) * (1 - (1 - k) ** 4), dec) : coma(fin); if (k < 1 && e.isConnected) requestAnimationFrame(va) }; va() }
}
/** Las gráficas se dibujan al llegar a ellas. */
const ojo = new IntersectionObserver(xs => { for (const x of xs) if (x.isIntersecting) { x.target.classList.add('visto'); ojo.unobserve(x.target) } }, { rootMargin: '0px 0px -8% 0px' })

// ---------- Reloj del descanso ----------
let luz
async function despierta() {
  const hace = ['serie', 'descanso'].includes(ui.pantalla)
  try { if (hace) luz ??= await navigator.wakeLock?.request('screen'); else { luz?.release(); luz = null } } catch { }
}
const queda = d => Math.ceil((d.fin - Date.now()) / 1000)
function descansar(seg, ult) { pon('descanso', seg ? { fin: Date.now() + seg * 1000, total: seg, ult } : null) }
function tic() {
  const d = LS.leer('descanso'), demas = $('[data-demas]'), otra = $('#queda')
  otra.hidden = !d; if (!d) { if (demas) demas.textContent = ''; return }
  const q = queda(d), t = q > 0 ? reloj(q) : `+${reloj(-q)}`
  if (q < -900) { pon('descanso', null); return tic() }
  if (demas) demas.textContent = q <= 0 && ui.panel ? 'Te toca' : t
  otra.textContent = q > 0 ? t : 'Te toca'; otra.ariaLabel = q > 0 ? 'Volver al descanso' : 'Te toca: volver a la serie'
  if (q <= 0 && !d.fin0) {  // se nota estés donde estés; quien mira otra pantalla se queda en ella
    navigator.vibrate?.([300, 120, 300]); pon('descanso', { ...d, fin0: 1 }); decir('Te toca')
    if (ui.pantalla === 'descanso') { ir('serie'); cerrojo = { hasta: Date.now() + 900, y: 0 } }  // quien iba a tocar «+30 s» no apunta nada
    if (q < -120) return
    const b = document.body.classList; b.remove('golpe'); void document.body.offsetWidth; b.add('golpe'); return
  }
  if (ui.pantalla !== 'descanso') return
  if (q <= 0) return ir('serie')
  $('.descanso').style.setProperty('--p', Math.max(0, Math.min(1, 1 - (d.fin - Date.now()) / 1000 / d.total)))
  rueda($('#tiempo'), t)
}
setInterval(tic, 250)

// ---------- Acciones ----------
let cerrojo = { hasta: 0, y: 0 }, dedo = { t: 0, x: -99, y: -99 }, mismo = { hasta: 0, ...dedo }  // zona que no responde; último toque; y ese mismo sitio tras cambiar de pantalla
const idDe = (e, n) => ({ fecha, ejercicio: e, serie: String(n) })
/** Cambia el peso del hueco, o el de la serie que se corrige. */
function pesoA(kg, i) {
  if (ui.sel) ui.sel.kg = kg
  else { const it = sesion().its[i]; guardaHoja({ kg: { ...hoja().kg, [it.activo]: kg } }) }
}
function mueveKg(v, i) {
  const S = sesion(), F = ui.sel && foco(S), it = F?.it ?? S.its[i], kg = F ? ui.sel.kg ?? num(F.s.kg) : it.kg, nuevo = kg === null || v === 0 ? 0 : Math.min(999, Math.max(0, +(kg + v * pasoDe(it, kg)).toFixed(2)))
  if (nuevo === kg) return
  pesoA(nuevo, it.i); navigator.vibrate?.(8); tocado = performance.now(); M?.estalla(M.es.sitioC, v > 0 ? 16 : 9); kg === null ? pinta() : refresca(true)
}
/** Cambia lo que depende del peso sin tocar el campo ni la tecla que se está pulsando. */
function refresca(campo) {
  const w = document.createElement('div'), nuevas = () => w.querySelectorAll('.teclas button'), t = $('.teclas'); w.innerHTML = VISTAS[ui.pantalla]()
  if (campo && $('#kg')) { $('#kg').value = $('#kg', w).value; $('.peso').style.cssText = $('.peso', w).style.cssText }
  const deTeclas = bs => [...bs].map(b => b.dataset.v).join()
  if (deTeclas(t.children) === deTeclas(nuevas())) nuevas().forEach((b, i) => { rueda($('span', t.children[i]), $('span', b).textContent); t.children[i].ariaLabel = b.ariaLabel }); else t.replaceWith($('.teclas', w))
  for (const s of ['.voz', '.regla', '.barras', '.rango', '.pesa .kg', '.viene .linea']) { const v = $(s), n = $(s, w); if (v && n) v.replaceWith(n) }
  visto.que = queToca(); centrar(); escena()
}
/** El peso puesto a mano dura hasta que hay una serie hecha con él: después manda lo apuntado. */
const olvidaKg = e => { const { [e]: _, ...kg } = hoja().kg; guardaHoja({ kg }) }
/** Guarda el peso corregido de una serie ya hecha. */
function cierraKg() {
  const F = ui.sel?.kg != null && foco(sesion()); if (!F || !ui.sel) return
  if (ui.sel.kg !== num(F.s.kg)) { apuntar('series', { ...idDe(F.e, F.n), kg: String(ui.sel.kg) }); olvidaKg(F.e); decir(`Serie ${F.n}: ${kilos(ui.sel.kg)}`); visto.que = queToca() }
}
const trasCorregir = () => { ui.sel = null; const d = LS.leer('descanso'); ir(d && queda(d) > 0 && fecha === hoy() ? 'descanso' : 'serie') }
/** Una nota sin series viaja en la nota del día: así llega aunque el ejercicio se salte. */
function notaDelDia(e, v) {
  const pone = t => t ? `${parte(e)[0]}: ${t}` : '', vieja = pone(hoja().nota[e]), dia = D.medidas.find(x => x.fecha === fecha)?.notas ?? ''
  const notas = [vieja ? dia.replace(vieja, '').replace(/^\. |\. $/g, '').replace('. . ', '. ') : dia, pone(v)].filter(Boolean).join('. ')
  if (notas !== dia) apuntar('medidas', { fecha, notas })
  guardaHoja({ nota: { ...hoja().nota, [e]: v } })
}

const ACCIONES = {
  ajustes: () => { pintarAjustes(); $('#ajustes').showModal() },
  cerrar: () => $('#ajustes').close(),
  sincronizar: async b => { b.disabled = true; await sincronizar(true); pintarAjustes() },
  salir: async b => {  // GitHub enseña la clave una sola vez: se pide un segundo toque
    if (cola().length) return
    if (b.dataset.seguro) { await quitarDatos(); return location.reload() }
    b.dataset.seguro = 1; b.textContent = 'Quitar la clave y los datos. Toca otra vez'; cerrojo = { hasta: Date.now() + 600, y: 0 }
    setTimeout(() => { delete b.dataset.seguro; b.textContent = QUITAR }, 5000)
  },
  // Hoy
  hoy: () => ir('hoy'),
  ahora: () => { fecha = hoy(); ui.ver = ui.mide = null; pinta() },
  entrena: () => { guardaHoja({ entrena: true }); pinta() },
  sesion: b => { pon('sesion', { fecha, dia: b.dataset.v }); ir('hoy') },
  prisa: () => { guardaHoja({ prisa: !hoja().prisa }); pinta() },
  abre: b => {
    const i = +b.dataset.i; ui.sel = ui.ult = null; ui.ver = i === sesion().toca?.i ? null : i; ir('serie')
  },
  // Serie
  panel: b => { ui.panel = b.dataset.v || null; pinta(); scrollTo(0, 0) },
  nota: () => $('#nota').focus(),
  kg: b => { mueveKg(+b.dataset.v, b.dataset.i); cierraKg() },
  otra: () => { const { it } = foco(sesion()); guardaHoja({ extra: { ...hoja().extra, [it.r.ejercicio]: (hoja().extra[it.r.ejercicio] ?? 0) + 1 } }); ui.ver = it.i; ir('serie') },
  menos: () => { const { it } = foco(sesion()); quitaExtra(it.r.ejercicio); ir('serie') },
  sigue: () => { ui.ver = null; ir('serie') },
  rep: b => {
    const S = sesion(), F = foco(S), { it, n, s } = F, campo = num($('#kg').value), reps = b.dataset.v
    if (b.parentElement.dataset.de !== `${F.e}|${n}`) { ir('serie'); return avisar('Ha cambiado lo que toca. Mira qué serie es') }
    if ($('#kg').getAttribute('aria-invalid') === 'true') return avisar('El peso va de 0 a 999 kg')
    const kg = s ? ui.sel.kg ?? num(s.kg) : it.kg
    if (kg === null || (campo === null && !$('#kg').value.startsWith('sin'))) { $('#kg').focus(); return avisar('Escribe antes el peso') }
    // Una coma olvidada (575 por 57,5) quedaría como base de lo siguiente: se pregunta una vez
    const ref = num(it.suyas.filter(x => x !== s).at(-1)?.kg) ?? it.c.ref?.kg, clave = `${F.e}|${n}|${kg}`
    if (kg > (ref ? ref * 1.5 : 300) && ui.seguro !== clave) {
      ui.seguro = clave; cerrojo = { hasta: Date.now() + 600, y: 0 }
      return avisar(`¿${coma(kg)} kg?${ref ? ` La última vez, ${coma(ref)}.` : ''} Toca otra vez para apuntarlo.`, `Son ${coma(kg / 10)}`, () => { pesoA(+(kg / 10).toFixed(2), it.i); cierraKg(); pinta() })
    }
    cerrojo = { hasta: Date.now() + 800, y: b.getBoundingClientRect().top }
    if (s) { apuntar('series', { ...idDe(F.e, n), kg: String(kg), reps }); olvidaKg(F.e); decir(`Serie ${n} corregida: ${reps}`); return volar(b, trasCorregir) }
    const cambio = it.activo === it.r.ejercicio ? '' : `Sustituye a ${it.r.ejercicio}`, nota = n === 1 ? hoja().nota[it.activo] : '', tarde = it.tarde && n === 1 ? `Va tercero o después: ${TARDE}` : ''
    if (!apuntar('series', { fecha, sesion: S.dia, ejercicio: it.activo, serie: String(n), rir: '', notas: [cambio, tarde, nota].filter(Boolean).join('. '), kg: String(kg), reps })) return
    olvidaKg(it.activo); if (nota) notaDelDia(it.activo, '')
    navigator.vibrate?.(12); decir(`Apuntado: ${kilos(kg)} por ${reps}`)
    const T = sesion(), suyo = L.toca([T.its[it.i].b])
    ui.ver = ui.ver !== null && suyo ? suyo.i : null
    const sig = T.its[ui.ver] ?? T.toca, pareja = sig && sig.i !== it.i && sig.b === T.its[it.i].b && sig.hechas < T.its[it.i].hechas
    ui.ult = { fecha, e: it.activo, n }
    if (!sig || pareja || fecha !== hoy()) { pon('descanso', null); return volar(b, () => ir(sig ? 'serie' : 'hoy')) }
    descansar(Math.max(...it.b.map(x => +x.r.descanso_seg)), ui.ult)
    volar(b, () => ir('descanso'))
  },
  corrige: b => { ui.sel = { e: b.dataset.e, n: +b.dataset.v }; ui.panel = null; ir('serie') },
  suelta: () => trasCorregir(),
  borra: () => {
    const { it, e, n, s } = foco(sesion()), d = LS.leer('descanso'); apuntar('series', null, idDe(e, n)); quitaExtra(it.r.ejercicio)
    if (d?.ult?.fecha === fecha && d.ult.e === e && d.ult.n === n) pon('descanso', null)
    ui.ver = it.i; ir('serie'); ui.borrada = s; ui.ult = null; pinta(); decir(`Serie ${n} borrada`)
  },
  rehaz: () => { apuntar('series', ui.borrada); decir(`Serie ${ui.borrada.serie} recuperada`); ir('serie') },
  rir: b => { const it = sesion().its[b.dataset.i]; apuntar('series', { ...idDe(it.r.ejercicio, 1), rir: b.dataset.v }); decir(`Te quedaban ${cuantas(+b.dataset.v)}`); pinta() },
  antes: () => {
    const S = sesion(), bs = S.bs.map(b => b[0].r.ejercicio), { it } = foco(S), i = S.bs.indexOf(it.b), j = S.bs.findIndex((b, k) => k > i && b.some(x => !x.fuera && x.falta !== null))
    bs.splice(i, 0, ...bs.splice(j, 1)); guardaHoja({ orden: bs }); ui.ver = null; ui.panel = null; ir('serie')
  },
  cambia: b => {
    const S = sesion(), { it } = foco(S), m = LS.leer('cambios', {})
    pon('cambios', { ...Object.fromEntries(Object.entries(m).filter(([k]) => k >= sumaDias(hoy(), -7))), [`${fecha}|${S.dia}|${it.r.ejercicio}`]: b.dataset.v }); ui.panel = null; ir('serie')
  },
  // Descanso
  mas: () => { const d = LS.leer('descanso'); pon('descanso', { ...d, fin: d.fin + 30000, total: d.total + 30 }); tic() },
  empezar: () => { pon('descanso', null); ui.ult = null; ir('serie'); if (foco(sesion())?.it.kg === null) $('#kg').focus() },
  vuelve: () => { const d = LS.leer('descanso'); fecha = hoy(); ir(d && queda(d) > 0 ? 'descanso' : 'serie') },
  deshacer: () => { const ult = LS.leer('descanso')?.ult ?? ui.ult; ui.ult = null; const it = sesion().its.find(x => x.celdas.some(c => c.s && c.e === ult.e && c.n === ult.n)); apuntar('series', null, idDe(ult.e, ult.n)); pon('descanso', null); ui.ver = it?.i ?? null; decir('Serie deshecha'); ir('serie') },
  // Medidas
  peso: b => { unaVez(b); medir('peso_kg', b.dataset.v); tocado = performance.now(); pinta(); M?.estalla(M.es.sitioC, 24) },
  menu: b => { unaVez(b); medir('menu', b.ariaPressed === 'true' ? '' : b.dataset.v); pinta() },
  mide: b => { ui.mide = b.dataset.v; pinta(); $(`#m-${ui.mide}`).focus() },
  dia: b => { fecha = b.dataset.v; ui.mide = null; pinta(); scrollTo(0, 0) },
  // Progreso
  musculo: b => { ui.musculo = ui.musculo === b.dataset.v ? null : b.dataset.v; for (const x of b.parentElement.children) x.ariaPressed = x.dataset.v === ui.musculo; tocado = performance.now(); escena() },
  historia: b => { const v = b.dataset.v ?? null; if (v) ui.alto = scrollY; ui.historia = v; ir('progreso'); if (!v) scrollTo(0, ui.alto ?? 0) },
}
MEDIDAS.menu = ['Menú', '']
/** El toque repetido no deshace lo que acaba de hacer: ni en ese botón ni a su altura. */
const unaVez = b => { const { top, bottom } = b.getBoundingClientRect(); cerrojo = { hasta: Date.now() + 800, y: top, fin: bottom } }
const quitaExtra = e => { const x = hoja().extra; if (x[e] > 0) guardaHoja({ extra: { ...x, [e]: x[e] - 1 } }) }

document.addEventListener('click', e => {
  // El dedo que repite no hace nada: 0,8 s en la zona de la regla tras apuntar, y 0,6 s en el mismo sitio tras cambiar de pantalla
  if (e.isTrusted && (e.detail ? Date.now() < cerrojo.hasta && e.clientY >= cerrojo.y && e.clientY <= (cerrojo.fin ?? Infinity) || Date.now() < mismo.hasta && Math.hypot(e.clientX - mismo.x, e.clientY - mismo.y) < 40 : Date.now() < mismo.hasta)) return
  dedo = { t: Date.now(), x: e.clientX, y: e.clientY }
  const b = e.target.closest('button[data-a], button[data-vista]'); if (!b || (repetido && b.dataset.a === 'kg')) { repetido = false; return }
  if (b.dataset.vista) { fecha = hoy(); ui.historia = ui.mide = ui.musculo = null; ir(b.dataset.vista) } else ACCIONES[b.dataset.a](b)
})

// Mantener pulsada una tecla de peso la repite, cada vez más deprisa.
let pulso, repetido = false
document.addEventListener('pointerdown', e => {
  repetido = false; const b = e.target.closest('[data-a=kg]'); if (!b || b.dataset.v === '0') return
  const { v, i } = b.dataset; let ms = 200
  const otra = () => { if (!b.isConnected) return para(); repetido = true; mueveKg(+v, i); ms = Math.max(50, ms * .85); pulso = setTimeout(otra, ms) }
  pulso = setTimeout(otra, 420)
})
const para = () => { clearTimeout(pulso); if (repetido) cierraKg() }
for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) addEventListener(t, para)

document.addEventListener('input', ({ target: t }) => {
  t.removeAttribute('aria-invalid'); $('#aviso').hidden = true
  if (t.id !== 'kg') return
  // Se escribe el peso: la regla, el hueco y las teclas cambian sin tocar el campo, para no cerrar el teclado.
  const v = num(t.value), mal = t.value.trim() !== '' && (v === null || v < 0 || v > 999), { it } = foco(sesion())
  t.setAttribute('aria-invalid', mal); if (!mal) pesoA(v, it.i)
  refresca()
  t.parentElement.style.setProperty('--em', ancho(t.value || '57,5')); tocado = performance.now(); t.toggleAttribute('data-cifra', v !== null && !mal); $('.regla')?.classList.toggle('muda', mal || v === null); $('.serie').classList.toggle('sinkg', v === null); centrar(); escena()
})
document.addEventListener('focusin', ({ target: t }) => { if (t.id === 'kg') { if (t.value === 'sin peso') t.value = '0'; t.select() } })
document.addEventListener('change', ({ target: t }) => {
  if (t.id === 'fecha') { if (t.value && t.value <= hoy()) { fecha = t.value; ui.ver = ui.mide = null; pinta() } }
  else if (t.id === 'kg') { if (t.getAttribute('aria-invalid') === 'true') avisar('El peso va de 0 a 999 kg'); else { cierraKg(); if (!t.value.trim()) refresca(true) } }  // vaciarlo devuelve el peso previsto
  else if (t.id === 'nota') {
    const { it } = foco(sesion()), v = t.value.trim()
    if (it.suyas.some(s => num(s.serie) === 1)) apuntar('series', { ...idDe(it.activo, 1), notas: [it.activo === it.r.ejercicio ? '' : `Sustituye a ${it.r.ejercicio}`, v].filter(Boolean).join('. ') }); else notaDelDia(it.activo, v)
    decir('Nota guardada')
  }
  else if (t.dataset.m) { if (medir(t.dataset.m, t.value)) { ui.mide = null; setTimeout(pintarSiLibre, 300) } else t.setAttribute('aria-invalid', true) }  // espera a que el toque que cerró el campo llegue a su botón
})

document.addEventListener('keydown', e => {
  const b = e.target.closest?.('.regla button'), al = { ArrowLeft: 'previousElementSibling', ArrowRight: 'nextElementSibling' }[e.key]
  if (e.key === 'Enter' && e.target.matches('input:not(form input)')) { e.preventDefault(); e.target.blur(); if (e.target.id === 'kg') $('.regla:not(.muda) .centro')?.focus() }
  if (!b) return
  if (al && b[al]) { e.preventDefault(); b.tabIndex = -1; b[al].tabIndex = 0; b[al].focus() }
  if (/^Arrow(Up|Down)$/.test(e.key) && ui.pantalla === 'serie') { e.preventDefault(); $(`[data-a=kg][data-v="${e.key === 'ArrowUp' ? 1 : -1}"]`)?.click(); $('.regla .centro')?.focus() }
})

document.addEventListener('submit', async e => {
  e.preventDefault()
  const nueva = e.target.id === 'nueva-clave', boton = $('.boton', e.target); boton.disabled = true
  const mal = await conectar($(nueva ? '#clave2' : '#clave').value, $('#repo')?.value ?? cfg.repo)
  boton.disabled = false; if (mal) return avisar(mal)
  if (nueva) $('#ajustes').close(); pinta(); scrollTo(0, 0)
})

let escondida = 0
document.addEventListener('visibilitychange', () => {
  listo = performance.now() + 1500
  if (document.hidden) { escondida = Date.now(); para(); document.activeElement?.blur(); luz = null; if (cola().length) sincronizar(); return }  // blur: lo escrito y sin confirmar se guarda
  if (fecha !== hoy() && Date.now() - escondida > 3e5) { fecha = hoy(); ui.ver = null; ir('hoy') }  // el día que se corregía por la mañana no vale para la sesión de la tarde
  despierta(); sincronizar(true)
})
history.scrollRestoration = 'manual'
addEventListener('popstate', () => { if (ui.panel) { ui.panel = null; history.pushState({ dentro: true }, ''); pinta() } else if (ui.historia) { history.pushState({ dentro: true }, ''); ACCIONES.historia({ dataset: {} }) } else ir('hoy') })
addEventListener('wheel', e => { const r = e.target.closest?.('.regla'); if (r && !e.shiftKey && !e.ctrlKey) { r.scrollLeft += e.deltaY; e.preventDefault() } }, { passive: false })
addEventListener('online', () => sincronizar(true))
let anchura = innerWidth; addEventListener('resize', () => { if (innerWidth !== anchura) { anchura = innerWidth; centrar() } })
setInterval(() => { if (cola().length && !document.hidden) sincronizar() }, 60000)

Object.assign(avisos, { estado: pintarEstado, datos: pintarSiLibre, aviso: avisar, ejercicios: () => { const d = sesionActual(); return d ? L.bloques(D.rutina, d).flat().map(r => r.ejercicio) : [] } })
navigator.serviceWorker?.register('sw.js')
const abierto = LS.leer('descanso'); if (abierto && queda(abierto) > 0) ui.pantalla = 'descanso'
sincronizar(true)  // antes de pintar: si los datos vienen rotos, bajan los buenos
pinta()
enciendeMotor(); entra()
