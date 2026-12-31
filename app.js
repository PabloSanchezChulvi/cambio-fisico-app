import * as L from './logica.js'

const { num } = L
const $ = s => document.querySelector(s)
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const coma = (x, dec) => x == null ? '-' : (dec == null ? String(x) : x.toFixed(dec)).replace('.', ',')
const hoy = () => new Date().toLocaleDateString('sv')  // AAAA-MM-DD en hora local
const fechaLarga = iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const fechaCorta = iso => new Date(iso + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const LS = {
  leer: (k, d) => { try { return JSON.parse(localStorage.getItem('cf.' + k)) ?? d } catch { return d } },
  poner: (k, v) => localStorage.setItem('cf.' + k, JSON.stringify(v)),
}

// ---------- Datos y sincronización ----------
const RUTA = { series: 'Registro/series.csv', medidas: 'Registro/medidas.csv', rutina: 'Plan/rutina.csv', fases: 'Plan/fases.csv', tecnica: 'Plan/Ejercicios.md' }
const duenio = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : ''
let cfg = LS.leer('cfg', { repo: duenio && duenio + '/cambio-fisico-datos', clave: '' })
let D, ocupado = false, repetir = false, error = '', espera

const cola = () => LS.leer('cola', [])  // cambios hechos aquí que aún no están en GitHub

function leerDatos() {
  const t = f => L.leerCSV(LS.leer('csv.' + f, ''))
  const registro = f => L.aplicar(t(f), cola().filter(o => o.f === f), L.CLAVE[f]).filas
  D = { series: registro('series'), medidas: registro('medidas'), rutina: t('rutina').filas, fases: t('fases').filas, tecnica: L.fichas(LS.leer('csv.tecnica', '')) }
  D.plan = L.porDefecto(D.rutina)
  D.sesiones = [...new Set(D.rutina.filter(r => +r.orden).map(r => r.dia))]
}

async function api(ruta, opciones = {}, accept = 'application/vnd.github+json') {
  let r
  try {
    r = await fetch(`https://api.github.com/repos/${cfg.repo}/contents/${encodeURI(ruta)}`, {
      cache: 'no-store', signal: AbortSignal.timeout(20000), ...opciones, headers: { Authorization: `Bearer ${cfg.clave}`, Accept: accept } })
  } catch { throw Error('Sin conexión') }
  if (r.ok || r.status === 409) return r
  throw Error({ 401: 'La clave no vale o ha caducado', 403: 'La clave no tiene permiso para escribir', 404: 'La clave no llega al repositorio de datos' }[r.status] ?? `GitHub responde con el error ${r.status}`)
}

async function bajar(f) {
  const { content, encoding, sha } = await (await api(RUTA[f])).json()
  // ponytail: por encima de 1 MB GitHub no manda el contenido por aquí (unos 3 años de series). Llegado el caso, archivar años viejos.
  if (encoding !== 'base64') throw Error(`${RUTA[f]} es demasiado grande`)
  const txt = new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), c => c.charCodeAt(0)))
  const columna = { series: 'reps', medidas: 'peso_kg', rutina: 'orden', fases: 'semana' }[f]
  if (columna && !L.leerCSV(txt).campos.includes(columna)) throw Error(`${RUTA[f]} está dañado, no se toca`)
  return { sha, txt }
}

const base64 = txt => btoa(Array.from(new TextEncoder().encode(txt), b => String.fromCharCode(b)).join(''))

async function subir(f) {
  for (let intento = 0; intento < 5; intento++) {
    const { txt, sha } = await bajar(f), ops = cola().filter(o => o.f === f)
    const nuevo = ops.length ? L.escribirCSV(L.aplicar(L.leerCSV(txt), ops, L.CLAVE[f])) : txt
    if (nuevo !== txt) {
      const r = await api(RUTA[f], { method: 'PUT', body: JSON.stringify({ message: `App: ${f}`, content: base64(nuevo), sha }) })
      if (r.status === 409) { await new Promise(ok => setTimeout(ok, 600 * (intento + 1))); continue }  // otro escribió antes: releer y volver a aplicar
    }
    const hechos = new Set(ops.map(o => o.id))
    LS.poner('csv.' + f, nuevo)
    LS.poner('cola', cola().filter(o => !hechos.has(o.id)))
    return
  }
  throw Error('GitHub está ocupado, se reintenta en un minuto')
}

async function sincronizar(conPlan = false) {
  if (!cfg.clave) return
  if (ocupado) { repetir = true; return }
  ocupado = true; pintarEstado()
  try {
    if (conPlan) for (const f of ['rutina', 'fases', 'tecnica']) LS.poner('csv.' + f, (await bajar(f)).txt)
    await subir('series'); await subir('medidas')
    LS.poner('ultima', Date.now()); error = ''
  } catch (e) { error = e.message }
  ocupado = false
  pintarSiLibre()
  if (repetir) { repetir = false; if (!error) return sincronizar() }
  if (conPlan && !error) guardarFotosDelDia()
}

function apuntar(f, v, fila = v) {
  const k = L.idFila(fila, L.CLAVE[f])
  try { LS.poner('cola', [...cola(), { id: crypto.randomUUID(), f, k, v }]) } catch { return avisar('No queda espacio en el móvil: este apunte no se ha guardado') }
  clearTimeout(espera); espera = setTimeout(sincronizar, 1500)
  leerDatos()
}

async function foto(ruta) {
  const c = await caches.open('fotos'), k = '/' + ruta
  let r = await c.match(k)
  if (!r) {
    r = new Response(new Blob([await (await api(ruta, {}, 'application/vnd.github.raw+json')).arrayBuffer()], { type: 'image/jpeg' }))
    await c.put(k, r.clone())
  }
  return r.blob()
}

async function guardarFotosDelDia() {  // para verlas luego sin cobertura
  const dia = sesionActual(); if (!dia) return
  for (const r of D.rutina.filter(r => r.dia === dia && +r.orden)) for (const f of D.tecnica.get(r.ejercicio)?.fotos ?? []) await foto(f).catch(() => {})
}

// ---------- Estado de la pantalla ----------
let vista = 'hoy', fecha = hoy(), fechaElegida = false, abierto = null, borrador = {}, extras = {}, tope

const muscu = m => ({ biceps: 'bíceps', triceps: 'tríceps', cuadriceps: 'cuádriceps', gluteo: 'glúteo' })[m] ?? m.replaceAll('_', ' ')
const DIA = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' }
const sesionDe = s => D.sesiones.includes(s.sesion) ? s.sesion : L.diaDe(s.fecha)

function sesionActual() {
  const elegida = LS.leer('sesion', {})
  if (elegida.fecha === fecha && D.sesiones.includes(elegida.dia)) return elegida.dia
  const hecha = D.series.findLast(s => s.fecha === fecha), dia = hecha ? sesionDe(hecha) : L.diaDe(fecha)
  return D.sesiones.includes(dia) ? dia : null
}

/** Los ejercicios de una sesión con lo que ya hay apuntado en la fecha elegida. */
function huecos(dia, fase) {
  const deHoy = D.series.filter(s => s.fecha === fecha && sesionDe(s) === dia), cambios = LS.leer('cambios', {})
  return D.rutina.filter(r => r.dia === dia && +r.orden).sort((a, b) => a.orden - b.orden).map(r => {
    const subs = [...new Set(D.rutina.filter(x => x.sustituye_a === r.ejercicio).map(x => x.ejercicio))]
    const activo = cambios[`${fecha}|${dia}|${r.ejercicio}`] ?? [r.ejercicio, ...subs].find(n => deHoy.some(s => s.ejercicio === n)) ?? r.ejercicio
    const nombres = new Set([r.ejercicio, ...subs, activo])
    const suyas = deHoy.filter(s => s.ejercicio === activo), hechas = deHoy.filter(s => nombres.has(s.ejercicio)).length
    return { r, dia, subs, activo, suyas, hechas, plan: +r[fase.columna], pareja: +r.descanso_seg <= 30 }  // ponytail: superserie = descanso de 30 s o menos
  })
}

function consejo(h, fase) {
  const previas = D.series.filter(s => s.ejercicio === h.activo && s.fecha < fecha && num(s.kg) !== null && num(s.reps))
  const dia = previas.at(-1)?.fecha
  if (!dia) return { txt: 'Primera vez: busca un peso que te deje a mitad del rango con 3 repeticiones en reserva.', series: [] }
  const series = previas.filter(s => s.fecha === dia), p = D.plan.get(h.activo), pares = series.map(s => [num(s.kg), num(s.reps)])
  const kg = coma(Math.max(...pares.map(x => x[0]))) + ' kg', eraDescarga = D.fases.find(f => f.semana === L.lunes(dia))?.columna === 'series_descarga'
  const txt = fase.columna === 'series_descarga' ? `Descarga: ${kg}, parando antes.`
    : eraDescarga ? `Vienes de descarga: repite ${kg}.`
    : !p ? `La última vez, ${kg}.`
    : { SUBE: `Sube de ${kg}. Si el salto pasa del 7 %, antes suma 2-3 repeticiones.`, BAJA: `Baja de ${kg} un 5-10 %.`, Mismo: `Repite ${kg} y busca 1 repetición más en alguna serie.` }[L.siguiente(pares, +p.reps_min, +p.reps_max)]
  return { txt, series, ultima: `Última vez, ${fechaCorta(dia)}: ${series.map(s => `${coma(num(s.kg))} x ${s.reps}`).join(', ')}` }
}

/** Qué ejercicio dejar abierto tras apuntar una serie en el número i. */
function abrirTras(hs, i) {
  const falta = h => h && h.hechas < h.plan
  if (hs[i].pareja && falta(hs[i + 1])) return i + 1
  if (hs[i - 1]?.pareja && falta(hs[i - 1])) return i - 1
  if (falta(hs[i])) return i
  const j = hs.findIndex((h, n) => n > i && falta(h))
  return j >= 0 ? j : hs.findIndex(falta)
}

// ---------- Pintar ----------
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>'

function pintarEstado() {
  const b = $('#estado'), n = cola().length; if (!b) return
  b.classList.toggle('mal', !!error && error !== 'Sin conexión')
  b.textContent = ocupado ? 'Sincronizando' : error && error !== 'Sin conexión' ? 'Revisar' : n ? `${n} por subir` : error || 'Al día'
}

const cabecera = (titulo, sub, resto = '') => `<div class="ancho"><div class="titular"><div><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ''}</div><button id="estado" data-a="ajustes"></button></div>${resto}</div>`
const campoFecha = () => `<input class="fecha" type="date" id="fecha" aria-label="Fecha" value="${fecha}" max="${hoy()}">`

function pintar() {
  if (!cfg.clave || !LS.leer('ultima')) return pintarConectar()
  leerDatos()
  $('#aviso').hidden = true
  const foco = document.activeElement?.id
  $('#pestanas').hidden = false
  for (const b of $('#pestanas').children) b.dataset.vista === vista ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')
  document.body.dataset.placa = ''
  ;({ hoy: pintarHoy, medidas: pintarMedidas, progreso: pintarProgreso })[vista]()
  pintarEstado()
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true })
}

/** Tras sincronizar en segundo plano no se repinta si hay un campo en uso: se perdería el teclado. */
function pintarSiLibre() {
  if (document.activeElement?.matches('input, select')) { pintarEstado(); document.activeElement.addEventListener('blur', () => setTimeout(pintarSiLibre), { once: true }) }
  else pintar()
}

function pintarHoy() {
  const fase = L.faseDe(fecha, D.fases), dia = sesionActual(), i = D.sesiones.indexOf(dia), semana = L.lunes(fecha)
  document.body.dataset.placa = i
  const lista = dia ? D.rutina.filter(r => r.dia === dia && +r.orden) : []
  const musculos = [...new Set(lista.map(r => muscu(r.musculo)))].join(', ')
  const discos = D.sesiones.map((s, n) => {
    const plan = D.rutina.filter(r => r.dia === s).reduce((t, r) => t + +r[fase.columna], 0), hechas = D.series.filter(x => L.lunes(x.fecha) === semana && sesionDe(x) === s).length
    return `<button class="disco" data-placa="${n}" data-a="sesion" data-dia="${s}" aria-current="${s === dia}" aria-label="${DIA[s]}, ${hechas} de ${plan} series" style="--alto:${78 - n * 10}px;--lleno:${Math.min(100, hechas / plan * 100)}%"><i></i><span>${DIA[s].slice(0, 3)}</span></button>`
  }).join('')
  $('#cabecera').innerHTML = cabecera(dia ? DIA[dia] : 'Descanso', dia ? musculos[0].toUpperCase() + musculos.slice(1) : 'Hoy no tocan pesas', `${campoFecha()}<div class="barra">${discos}</div>`)

  const explica = fase.fuera === 'antes' ? `<strong>El bloque empieza el ${fechaLarga(D.fases[0].semana)}.</strong> Esto es lo que toca la primera semana.`
    : fase.fuera === 'despues' ? '<strong>El bloque ha terminado.</strong> Pide la revisión para preparar el siguiente.'
    : `<strong>Semana ${fase.numero} de ${fase.total}, ${esc(fase.fase.toLowerCase())}.</strong> ${esc(fase.nota)}`
  if (!dia) { $('#vista').innerHTML = `<div class="ancho"><p class="fase">${explica}</p><p class="suave">Si hoy entrenas igualmente, toca en la barra la sesión que vas a hacer.</p></div>`; return }

  const hs = huecos(dia, fase)
  if (abierto === null) abierto = hs.findIndex(h => h.hechas < h.plan)
  $('#vista').innerHTML = `<div class="ancho"><p class="fase">${explica}</p><div class="lista">${hs.map((h, n) => ejercicio(h, n, fase)).join('')}</div></div>`
}

function ejercicio(h, i, fase) {
  const { r, activo, plan, hechas } = h, p = D.plan.get(activo) ?? r, abre = abierto === i, desc = +r.descanso_seg
  const datos = `${plan} x ${p.reps_min}-${p.reps_max}, RIR ${fase.rir || r.rir}${h.pareja ? ', superserie con el siguiente' : `, descanso ${desc < 120 ? desc + ' s' : (desc % 60 ? `${Math.floor(desc / 60)}:${desc % 60}` : desc / 60) + ' min'}`}`
  let cuerpo = ''
  if (abre) {
    const c = consejo(h, fase), otras = hechas - h.suyas.length, ultima = Math.max(0, ...h.suyas.map(s => num(s.serie) ?? 0))
    const total = Math.max(ultima, plan - otras, 1) + (extras[`${fecha}|${activo}`] ?? 0)
    const opcion = n => `<option ${n === activo ? 'selected' : ''}>${esc(n)}</option>`
    const resto = [...D.plan.values()].filter(x => +x.orden && x.ejercicio !== r.ejercicio).map(x => x.ejercicio)
    const ficha = D.tecnica.get(activo), nota = h.suyas.find(s => num(s.serie) === 1)
    cuerpo = `<div class="cuerpo" id="cuerpo-${i}"><p class="consejo">${esc(c.txt)}</p>${c.ultima ? `<p class="suave">${esc(c.ultima)}</p>` : ''}
      ${Array.from({ length: total }, (_, n) => serie(h, i, n + 1, c)).join('')}
      <div class="fila"><button class="boton dos" data-a="extra" data-i="${i}">Añadir serie</button>
      <label class="caja"><select id="cambio-${i}" data-a="cambio" data-i="${i}">${opcion(r.ejercicio)}<optgroup label="Si está ocupado">${h.subs.map(opcion).join('')}</optgroup><optgroup label="Otro de la rutina">${resto.filter(n => !h.subs.includes(n)).map(opcion).join('')}</optgroup></select><span>¿Máquina ocupada?</span></label></div>
      ${nota ? `<input class="texto" id="nota-${i}" data-a="nota" data-i="${i}" maxlength="200" aria-label="Nota del ejercicio" placeholder="Nota: dolor, máquina distinta..." value="${esc(nota.notas)}">` : ''}
      ${ficha ? `<details class="tecnica"><summary>Técnica</summary><div class="fotos">${ficha.fotos.map(f => `<img alt="" data-ruta="${esc(f)}">`).join('')}</div>${texto(ficha.texto)}</details>` : ''}</div>`
  }
  return `<section class="ejercicio ${hechas >= plan ? 'completo' : ''}"><button class="cabeza" id="cabeza-${i}" data-a="abrir" data-i="${i}" aria-expanded="${abre}"><b>${esc(activo)}</b><small>${r.testigo === 'si' && activo === r.ejercicio ? 'Testigo. ' : ''}${esc(datos)}</small><span class="cuenta">${hechas}/${plan}</span></button>${cuerpo}</section>`
}

function serie(h, i, n, c) {
  const s = h.suyas.find(x => num(x.serie) === n), b = borrador[`${fecha}|${h.activo}|${n}`] ?? {}
  const previa = c.series.find(x => num(x.serie) === n) ?? c.series.at(-1), kgAntes = h.suyas.filter(x => num(x.serie) < n).at(-1)?.kg ?? previa?.kg ?? ''
  const conRir = h.r.testigo === 'si' && h.activo === h.r.ejercicio && n === 1
  const caja = (campo, uni, valor, hueco, modo) => `<label class="caja"><input id="${campo}-${i}-${n}" data-c="${campo}" inputmode="${modo}" autocomplete="off" aria-label="${{ kg: 'Peso', reps: 'Repeticiones', rir: 'RIR' }[campo]}, serie ${n}" value="${esc(String(valor).replace('.', ','))}" placeholder="${esc(hueco)}"><span>${uni}</span></label>`
  return `<div class="serie ${s ? 'hecha' : ''} ${conRir ? 'con-rir' : ''}" data-i="${i}" data-n="${n}"><span>${n}</span>
    ${caja('kg', 'kg', b.kg ?? s?.kg ?? kgAntes, '', 'decimal')}${caja('reps', 'reps', b.reps ?? s?.reps ?? '', previa?.reps ?? '', 'numeric')}${conRir ? caja('rir', 'RIR', b.rir ?? s?.rir ?? '', '', 'numeric') : ''}
    <button class="ok" id="ok-${i}-${n}" data-a="ok" aria-pressed="${!!s}" aria-label="Serie ${n} hecha">${CHECK}</button></div>`
}

/** El poco Markdown que usan las fichas: párrafos, listas y negrita. El texto se escapa antes. */
function texto(md) {
  const linea = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(Para buscar un vídeo:<\/strong> )(.+)/, (_, a, q) => `${a}<a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}">${q}</a>`)
  return md.split(/\n\s*\n/).map(b => b.startsWith('- ') ? `<ul>${b.split('\n').map(l => `<li>${linea(l.replace(/^- /, ''))}</li>`).join('')}</ul>` : `<p>${linea(b)}</p>`).join('')
}

const MEDIDAS = [['peso_kg', 'Peso (kg)', 30, 250], ['cintura_cm', 'Cintura (cm)', 40, 200], ['pasos', 'Pasos', 0, 100000], ['sueno_h', 'Sueño (h)', 0, 24], ['kcal', 'Calorías (kcal)', 0, 10000], ['proteina_g', 'Proteína (g)', 0, 500]]

function pintarMedidas() {
  $('#cabecera').innerHTML = cabecera('Medidas', 'Peso en ayunas, mínimo 4 días por semana', campoFecha())
  const m = D.medidas.find(x => x.fecha === fecha) ?? {}, b = borrador['m|' + fecha] ?? {}
  const val = c => b[c] ?? (MEDIDAS.some(x => x[0] === c) ? (m[c] ?? '').replace('.', ',') : m[c] ?? '')
  const campo = ([c, nombre]) => `<label class="campo">${nombre}<input id="m-${c}" data-m="${c}" inputmode="${/pasos|kcal/.test(c) ? 'numeric' : 'decimal'}" autocomplete="off" value="${esc(val(c))}"></label>`
  const ultimas = [...D.medidas].reverse().slice(0, 14)
  $('#vista').innerHTML = `<div class="ancho dos-col"><form class="hoja" id="medidas"><h2>${fecha === hoy() ? 'Hoy' : esc(fechaLarga(fecha))}</h2>
    <div class="campos">${campo(MEDIDAS[0])}<label class="campo">Menú cumplido<select id="m-menu" data-m="menu">${[['', 'Sin apuntar'], ['si', 'Sí'], ['no', 'No']].map(([v, t]) => `<option value="${v}" ${val('menu') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="campos">${MEDIDAS.slice(1).map(campo).join('')}</div>
    <label class="campo">Notas<input id="m-notas" data-m="notas" maxlength="300" value="${esc(val('notas'))}"></label>
    <button class="boton">Guardar</button></form>
    <section class="hoja"><h2>Últimos días</h2>${ultimas.length ? `<div class="desliza"><table><tr><th>Día</th><th>Peso</th><th>Menú</th><th>Sueño</th><th>Pasos</th><th>Cintura</th></tr>${ultimas.map(x => `<tr><td><button data-a="dia" data-f="${esc(x.fecha)}">${fechaCorta(x.fecha)}</button></td><td>${coma(num(x.peso_kg))}</td><td>${{ si: 'Sí', no: 'No' }[x.menu] ?? '-'}</td><td>${coma(num(x.sueno_h))}</td><td>${coma(num(x.pasos))}</td><td>${coma(num(x.cintura_cm))}</td></tr>`).join('')}</table></div>` : '<p class="suave">Apunta tu primer peso al levantarte.</p>'}</section></div>`
}

function pintarProgreso() {
  $('#cabecera').innerHTML = cabecera('Progreso', 'Decide con medias semanales, nunca por un día')
  const col = Object.fromEntries(['peso_kg', 'cintura_cm', 'pasos', 'sueno_h', 'kcal', 'proteina_g'].map(c => [c, L.porSemana(D.medidas, c)]))
  const pesos = [...col.peso_kg], semanas = [...new Set(Object.values(col).flatMap(m => [...m.keys()]).concat(D.medidas.filter(m => m.menu).map(m => L.lunes(m.fecha))))].sort()
  const cambio = s => { const i = pesos.findIndex(([w]) => w === s); return i > 0 ? pesos[i][1] - pesos[i - 1][1] : null }
  const signo = (x, dec = 2) => x == null ? '-' : (x > 0 ? '+' : '') + coma(x, dec)
  const menu = s => { const m = D.medidas.filter(x => x.menu && L.lunes(x.fecha) === s); return m.length ? `${m.filter(x => x.menu === 'si').length}/${m.length}` : '-' }
  const dif = pesos.length > 1 ? cambio(pesos.at(-1)[0]) : null

  const tes = L.testigos(D.series, D.rutina, D.fases), icono = { sube: '▲ Sube', 'se mantiene': '= Se mantiene', CAÍDA: '▼ Caída' }
  const w = L.lunes(fecha), fase = L.faseDe(fecha, D.fases), vol = L.volumen(D.series, D.rutina)[w] ?? {}, plan = L.volumenPlan(D.rutina, fase.columna)
  $('#vista').innerHTML = `<div class="ancho"><section class="hoja"><h2>Peso</h2>
    <p id="lectura">${dif === null ? 'Con dos semanas de pesajes verás aquí la tendencia.' : `Media de la semana del ${fechaCorta(pesos.at(-1)[0])}: ${coma(pesos.at(-1)[1], 1)} kg, ${coma(Math.abs(dif), 2)} kg ${dif > 0 ? 'más' : 'menos'} que la anterior.`}</p>
    <div id="grafica"></div><p class="suave">Puntos: cada pesaje. Línea: media semanal.</p>
    <div class="desliza"><table><tr><th>Semana</th><th>Peso</th><th>Cambio</th><th>Menú</th><th>Cintura</th><th>Sueño</th><th>Pasos</th><th>kcal</th><th>Prot.</th></tr>
    ${semanas.toReversed().map(s => `<tr><td>${fechaCorta(s)}</td><td>${coma(col.peso_kg.get(s), 1)}</td><td>${signo(cambio(s))}</td><td>${menu(s)}</td><td>${coma(col.cintura_cm.get(s), 1)}</td><td>${coma(col.sueno_h.get(s), 1)}</td><td>${coma(col.pasos.get(s), 0)}</td><td>${coma(col.kcal.get(s), 0)}</td><td>${coma(col.proteina_g.get(s), 0)}</td></tr>`).join('')}</table></div></section>
    <div class="dos-col"><section class="hoja"><h2>Fuerza en los testigos</h2><p class="suave">Primera serie contando el RIR. Se compara con tu mejor marca de las semanas 3 y 4.</p><ul class="filas">
    ${tes.map(t => `<li><span>${esc(t.ejercicio)}</span><small>${t.ultima === null ? 'Aún sin semanas válidas' : `Última ${coma(t.ultima, 1)}${t.referencia ? `, referencia ${coma(t.referencia, 1)} (${signo((t.ultima / t.referencia - 1) * 100, 1)} %)` : ''}`}</small><strong class="${{ sube: 'sube', CAÍDA: 'cae' }[t.estado] ?? ''}">${icono[t.estado] ?? ''}</strong></li>`).join('')}</ul></section>
    <section class="hoja"><h2>Series de esta semana</h2><p class="suave">Hechas y planificadas por músculo. Directa cuenta 1 y secundaria 0,5.</p>
    ${Object.entries(plan).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([m, v]) => `<div class="musculo"><span>${muscu(m)[0].toUpperCase() + muscu(m).slice(1)}</span><div class="pista"><i style="width:${Math.min(100, (vol[m] ?? 0) / v * 100)}%"></i></div><span>${coma(vol[m] ?? 0)} de ${coma(v)}</span></div>`).join('')}</section></div></div>`
  grafica(D.medidas.filter(m => num(m.peso_kg) !== null).map(m => [m.fecha, num(m.peso_kg)]), pesos)
}

function grafica(dias, medias) {
  const caja = $('#grafica'); if (!caja || !dias.length) return
  const W = caja.clientWidth, H = 230, iz = 38, de = 14, ar = 12, ab = 26, dia = iso => Date.parse(iso) / 864e5
  const x0 = dia(dias[0][0]), x1 = Math.max(dia(dias.at(-1)[0]), x0 + 13), ys = dias.map(d => d[1]), paso = [.5, 1, 2, 5, 10].find(p => (Math.max(...ys) - Math.min(...ys)) / p <= 4) ?? 20
  const y0 = Math.floor(Math.min(...ys) / paso - .3) * paso, y1 = Math.ceil(Math.max(...ys) / paso + .3) * paso
  const X = d => iz + (d - x0) / (x1 - x0) * (W - iz - de), Y = v => ar + (y1 - v) / (y1 - y0) * (H - ar - ab)
  const rejilla = Array.from({ length: Math.round((y1 - y0) / paso) + 1 }, (_, i) => y0 + i * paso)
  // La media se pinta en el centro de los días pesados de esa semana, para que la línea no se salga de los puntos.
  const linea = medias.map(([s, v]) => { const d = dias.filter(x => L.lunes(x[0]) === s).map(x => dia(x[0])); return [X((d[0] + d.at(-1)) / 2), Y(v)] })
  caja.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Peso por día y media semanal. Los datos están en la tabla de abajo.">
    ${rejilla.map(v => `<line x1="${iz}" x2="${W - de}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--linea)"/><text x="0" y="${Y(v) + 4}">${coma(v)}</text>`).join('')}
    <text x="${iz}" y="${H - 4}">${fechaCorta(dias[0][0])}</text>${dias.length > 1 ? `<text x="${X(dia(dias.at(-1)[0]))}" y="${H - 4}" text-anchor="end">${dia(dias.at(-1)[0]) - x0 > 5 ? fechaCorta(dias.at(-1)[0]) : ''}</text>` : ''}
    <line id="guia" y1="${ar}" y2="${H - ab}" stroke="var(--suave)" visibility="hidden"/>
    ${dias.map(([d, v]) => `<circle cx="${X(dia(d))}" cy="${Y(v)}" r="4" fill="var(--suave)" opacity=".5"/>`).join('')}
    ${linea.length > 1 ? `<polyline points="${linea.map(p => p.join()).join(' ')}" fill="none" stroke="var(--dato)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${linea.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="var(--dato)" stroke="var(--hoja)" stroke-width="2"/>`).join('')}</svg>`
  const lectura = $('#lectura'), antes = lectura.textContent, guia = $('#guia')
  caja.onpointermove = e => {
    const px = (e.clientX - caja.getBoundingClientRect().left), [d, v] = dias.reduce((a, b) => Math.abs(X(dia(b[0])) - px) < Math.abs(X(dia(a[0])) - px) ? b : a), x = X(dia(d))
    guia.setAttribute('x1', x); guia.setAttribute('x2', x); guia.setAttribute('visibility', 'visible')
    lectura.textContent = `${fechaLarga(d)}: ${coma(v)} kg. Media de esa semana, ${coma(medias.find(m => m[0] === L.lunes(d))[1], 1)} kg.`
  }
  caja.onpointerleave = () => { guia.setAttribute('visibility', 'hidden'); lectura.textContent = antes }
}

// ---------- Conectar y ajustes ----------
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone
const CLAVE_NUEVA = 'https://github.com/settings/personal-access-tokens/new?name=Cambio+fisico&description=App+de+entrenamiento&expires_in=366&contents=write'

function pintarConectar() {
  $('#pestanas').hidden = true
  $('#cabecera').innerHTML = '<div class="ancho"><h1>Cambio físico</h1></div>'
  $('#vista').innerHTML = `<form class="ancho conectar" id="conectar"><h2>Conecta este dispositivo con tus datos</h2><ol>
    ${instalada || !matchMedia('(pointer: coarse)').matches ? '' : '<li><strong>Instala la app antes de seguir.</strong><p>En iPhone, abre esta página en Safari y toca Compartir y Añadir a pantalla de inicio. En Android, abre el menú de Chrome y toca Instalar aplicación. Después ábrela desde el icono y sigue ahí.</p></li>'}
    <li><strong>Crea la clave en GitHub.</strong><p>El enlace llega con el nombre y el permiso ya puestos. En «Repository access» elige «Only select repositories» y marca solo <b>${esc(cfg.repo.split('/')[1] || 'el repositorio de datos')}</b>. Pulsa «Generate token» y copia la clave.</p><a class="boton" href="${CLAVE_NUEVA}" target="_blank" rel="noopener">Crear la clave</a></li>
    <li><strong>Pégala aquí.</strong><p class="suave">Se guarda solo en este dispositivo.</p>
    ${duenio ? '' : `<label class="campo">Repositorio de datos<input id="repo" placeholder="usuario/repositorio" value="${esc(cfg.repo)}"></label>`}
    <label class="campo">Clave<input id="clave" type="password" autocomplete="off" required></label></li></ol>
    <button class="boton">Conectar</button></form>`
}

async function conectar(clave, repo = cfg.repo) {
  const anterior = cfg
  cfg = { repo: repo.trim(), clave: clave.trim() }
  try { await api(RUTA.series) } catch (e) { cfg = anterior; return avisar(e.message) }
  LS.poner('cfg', cfg)
  navigator.storage?.persist?.()
  await sincronizar(true)
  if (error) avisar(error)
  pintar()
  return true
}

function pintarAjustes() {
  const n = cola().length, ultima = LS.leer('ultima')
  $('#ajustes').innerHTML = `<div><h2>Sincronización</h2>
    <p>${error ? `<strong class="cae">${esc(error)}.</strong> ` : ''}${n ? `Hay ${n} ${n === 1 ? 'cambio guardado' : 'cambios guardados'} aquí que aún no ${n === 1 ? 'ha' : 'han'} subido. Se ${n === 1 ? 'sube solo' : 'suben solos'} al haber conexión.` : 'Todo lo de este dispositivo está subido.'}</p>
    <p class="suave">Última vez: ${ultima ? new Date(ultima).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) : 'nunca'}</p>
    <button class="boton" data-a="sincronizar">Sincronizar ahora</button>
    <details><summary>Cambiar la clave</summary><form id="nueva-clave" class="conectar"><p>Caduca como mucho al año. <a href="${CLAVE_NUEVA}" target="_blank" rel="noopener">Crear otra en GitHub</a> no borra nada de aquí.</p><label class="campo">Clave nueva<input id="clave2" type="password" autocomplete="off" required></label><button class="boton dos">Guardar la clave</button></form></details>
    <button class="boton dos" data-a="salir" ${n ? 'disabled' : ''}>Quitar mis datos de este dispositivo</button>
    <button class="boton dos" data-a="cerrar">Cerrar</button></div>`
}

function avisar(txt) {
  const a = $('#aviso'); a.textContent = txt; a.hidden = false
  clearTimeout(tope); tope = setTimeout(() => { a.hidden = true }, 4500)
}

// ---------- Descanso ----------
let pantalla
function descansar(seg) {
  LS.poner('descanso', seg ? { fin: Date.now() + seg * 1000, total: seg } : null)
  if (seg) navigator.wakeLock?.request('screen').then(p => { pantalla?.release(); pantalla = p }).catch(() => {})
  else { pantalla?.release(); pantalla = null }
  tic()
}
function tic() {
  const d = LS.leer('descanso'), c = $('#descanso'); c.hidden = !d
  if (!d) return
  const queda = Math.ceil((d.fin - Date.now()) / 1000)
  if (queda < -120) return descansar(0)
  if (queda <= 0 && !c.classList.contains('fin') && queda > -3) navigator.vibrate?.([300, 120, 300])
  c.classList.toggle('fin', queda <= 0)
  c.style.setProperty('--va', Math.max(0, Math.min(100, 100 - queda / d.total * 100)) + '%')
  if (!c.firstChild) c.innerHTML = '<div class="ancho"><b></b><button data-a="mas">+30 s</button><button data-a="quitar">Quitar</button></div>'
  c.querySelector('b').textContent = queda > 0 ? `${Math.floor(queda / 60)}:${String(queda % 60).padStart(2, '0')}` : 'A por la serie'
}
setInterval(tic, 500)

// ---------- Acciones ----------
/** Lee y valida una fila de serie. Devuelve null y señala el campo si algo no cuadra. */
function valores(fila) {
  const v = {}
  for (const [c, min, max, entero, falta] of [['kg', 0, 999, false, 'Pon el peso en kg'], ['reps', 1, 100, true, 'Pon las repeticiones'], ['rir', 0, 10, false, 'En el testigo hace falta el RIR: cuántas repeticiones te quedaban']]) {
    const e = fila.querySelector(`[data-c=${c}]`); if (!e) continue
    const x = num(e.value), mal = x === null || x < min || x > max || (entero && !Number.isInteger(x))
    e.setAttribute('aria-invalid', mal)
    if (mal) { e.focus(); avisar(falta); return null }
    v[c] = String(x)
  }
  return v
}

const hueco = e => { const fase = L.faseDe(fecha, D.fases); return huecos(sesionActual(), fase)[+e.dataset.i] }

const ACCIONES = {
  ajustes: () => { pintarAjustes(); $('#ajustes').showModal() },
  cerrar: () => $('#ajustes').close(),
  sincronizar: async () => { await sincronizar(true); pintarAjustes() },
  salir: async () => { if (cola().length) return; for (const k of Object.keys(localStorage)) if (k.startsWith('cf.')) localStorage.removeItem(k); await caches.delete('fotos'); location.reload() },
  mas: () => { const d = LS.leer('descanso'); if (d) descansar(Math.max(0, Math.ceil((d.fin - Date.now()) / 1000)) + 30) },
  quitar: () => descansar(0),
  sesion: e => { LS.poner('sesion', { fecha, dia: e.dataset.dia }); abierto = null; pintar() },
  dia: e => { fecha = e.dataset.f; fechaElegida = fecha !== hoy(); pintar(); scrollTo(0, 0) },
  abrir: e => { abierto = abierto === +e.dataset.i ? -1 : +e.dataset.i; pintar() },
  extra: e => { const k = `${fecha}|${hueco(e).activo}`; extras[k] = (extras[k] ?? 0) + 1; pintar() },
  ok: e => {
    const fila = e.closest('.serie'), h = hueco(fila), n = +fila.dataset.n, i = +fila.dataset.i, k = `${fecha}|${h.activo}|${n}`, id = { fecha, ejercicio: h.activo, serie: String(n) }
    const hecha = h.suyas.find(s => num(s.serie) === n)
    if (hecha) { borrador[k] = { kg: hecha.kg, reps: hecha.reps, rir: hecha.rir }; apuntar('series', null, id); return pintar() }
    const v = valores(fila); if (!v) return
    delete borrador[k]
    const x = `${fecha}|${h.activo}`; if (extras[x] && n > h.plan - (h.hechas - h.suyas.length)) extras[x]--  // la serie añadida ya cuenta como hecha
    apuntar('series', { fecha, sesion: h.dia, ejercicio: h.activo, serie: String(n), rir: '', notas: h.activo === h.r.ejercicio ? '' : `Sustituye a ${h.r.ejercicio}`, ...v })
    if (fecha === hoy()) descansar(+h.r.descanso_seg)
    abierto = abrirTras(huecos(h.dia, L.faseDe(fecha, D.fases)), i)
    pintar()
    if (abierto !== i && abierto >= 0) document.getElementById(`cabeza-${abierto}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  },
}

document.addEventListener('click', e => {
  const b = e.target.closest('button[data-a], button[data-vista]'); if (!b) return
  if (b.dataset.vista) { vista = b.dataset.vista; pintar(); scrollTo(0, 0) } else ACCIONES[b.dataset.a](b)
})

document.addEventListener('input', ({ target: t }) => {
  t.removeAttribute('aria-invalid')
  const fila = t.closest('.serie')
  if (fila) (borrador[`${fecha}|${hueco(fila).activo}|${fila.dataset.n}`] ??= {})[t.dataset.c] = t.value
  if (t.dataset.m) (borrador['m|' + fecha] ??= {})[t.dataset.m] = t.value
})

document.addEventListener('change', ({ target: t }) => {
  const fila = t.closest('.serie.hecha')
  if (t.id === 'fecha') { if (t.value && t.value <= hoy()) { fecha = t.value; fechaElegida = fecha !== hoy(); abierto = null; pintar() } }
  else if (fila) {  // corregir una serie ya apuntada
    const v = valores(fila); if (!v) return
    const id = { fecha, ejercicio: hueco(fila).activo, serie: fila.dataset.n }
    delete borrador[`${fecha}|${id.ejercicio}|${id.serie}`]
    apuntar('series', { ...id, ...v }); pintarEstado()
  }
  else if (t.dataset.a === 'cambio') { const h = hueco(t), m = LS.leer('cambios', {}); LS.poner('cambios', { ...Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith(fecha))), [`${fecha}|${h.dia}|${h.r.ejercicio}`]: t.value }); pintar() }
  else if (t.dataset.a === 'nota') { apuntar('series', { fecha, ejercicio: hueco(t).activo, serie: '1', notas: t.value.trim() }); pintarEstado() }
})

document.addEventListener('submit', async e => {
  e.preventDefault()
  const boton = e.target.querySelector('.boton:not(a)')
  if (e.target.id === 'medidas') {
    const antes = D.medidas.find(x => x.fecha === fecha) ?? {}, v = {}
    for (const i of e.target.querySelectorAll('[data-m]')) {
      const c = i.dataset.m, lim = MEDIDAS.find(x => x[0] === c); let x = i.value.trim()
      if (lim && x) { const n = num(x); if (n === null || n < lim[2] || n > lim[3]) { i.setAttribute('aria-invalid', true); i.focus(); return avisar(`${lim[1]}: revisa el número`) } x = String(n) }
      if (x !== (antes[c] ?? '')) v[c] = x
    }
    if (!Object.keys(v).length) return avisar('No has cambiado nada')
    apuntar('medidas', { fecha, ...v }); delete borrador['m|' + fecha]; document.activeElement?.blur(); pintar()
    const b = $('#medidas .boton'); b.textContent = 'Guardado'; setTimeout(() => { b.textContent = 'Guardar' }, 1500)
  } else {
    boton.disabled = true
    const bien = await conectar(($('#nueva-clave') === e.target ? $('#clave2') : $('#clave')).value, $('#repo')?.value ?? cfg.repo)
    boton.disabled = false
    if (bien && $('#ajustes').open) $('#ajustes').close()
  }
})

document.addEventListener('toggle', e => {  // las fotos se cargan al abrir la técnica
  if (e.target.matches?.('.tecnica') && e.target.open) for (const img of e.target.querySelectorAll('img[data-ruta]:not([src])'))
    foto(img.dataset.ruta).then(b => { img.src = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(img.src) }).catch(() => { img.parentElement.hidden = true })
}, true)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (cola().length) sincronizar(); return }
  if (!fechaElegida && fecha !== hoy()) { fecha = hoy(); abierto = null; pintar() }
  sincronizar(true)
})
addEventListener('online', () => sincronizar(true))
addEventListener('resize', () => { if (vista === 'progreso' && cfg.clave) pintarSiLibre() })
setInterval(() => { if (cola().length && !document.hidden) sincronizar() }, 60000)

navigator.serviceWorker?.register('sw.js')
pintar()
tic()
sincronizar(true)
