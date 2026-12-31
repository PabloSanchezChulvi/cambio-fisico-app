// Lógica pura, sin pantalla ni red. Las cuentas son las de panel.py: test.mjs comprueba que dan lo mismo.

export const CLAVE = { series: ['fecha', 'ejercicio', 'serie'], medidas: ['fecha'] }  // las mismas que sync.py
export const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

export const num = t => { t = String(t ?? '').trim().replace(',', '.'); return t && Number.isFinite(+t) ? +t : null }
const utc = iso => new Date(iso + 'T00:00:00Z')
export const sumaDias = (iso, n) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const diaDe = iso => DIAS[utc(iso).getUTCDay()]
export const lunes = iso => sumaDias(iso, -((utc(iso).getUTCDay() + 6) % 7))
export const agrupar = (xs, f) => { const m = new Map(); for (const x of xs) { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]) } return m }

// ---------- CSV ----------
export function leerCSV(txt) {
  const filas = []; let fila = [], v = '', dentro = false
  txt = txt.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  if (txt && !txt.endsWith('\n')) txt += '\n'
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i]
    if (dentro) { if (c !== '"') v += c; else if (txt[i + 1] === '"') { v += '"'; i++ } else dentro = false }
    else if (c === '"') dentro = true
    else if (c === ',') { fila.push(v); v = '' }
    else if (c === '\n') { fila.push(v); v = ''; if (fila.some(x => x.trim())) filas.push(fila); fila = [] }
    else v += c
  }
  if (dentro) throw Error('El CSV tiene unas comillas sin cerrar')
  const campos = filas.shift() ?? []
  return { campos, filas: filas.map(f => Object.fromEntries(campos.map((c, i) => [c, f[i] ?? '']))) }
}

export const escribirCSV = ({ campos, filas }) => [campos, ...filas.map(f => campos.map(c => f[c] ?? ''))]
  .map(f => f.map(v => /[",\n\r]/.test(v) ? `"${String(v).replaceAll('"', '""')}"` : v).join(',') + '\n').join('')

export const idFila = (fila, clave) => clave.map(c => String(fila[c] ?? '').trim()).join('|')

/** Aplica los cambios pendientes: {k: id de la fila, v: campos nuevos, o null para borrar}. Repetirlos no cambia nada. Una fila que se queda sin datos se va. */
export function aplicar({ campos, filas }, ops, clave) {
  campos = [...campos]; filas = [...filas]
  for (const { k, v } of ops) {
    const i = filas.findIndex(f => idFila(f, clave) === k)
    if (v === null) { if (i >= 0) filas.splice(i, 1); continue }
    for (const c in v) if (!campos.includes(c)) campos.push(c)
    const fila = { ...filas[i], ...v }, vacia = Object.keys(fila).every(c => clave.includes(c) || !fila[c])
    if (i >= 0) filas.splice(i, 1, ...vacia ? [] : [fila]); else if (!vacia) filas.push(fila)
  }
  return { campos, filas: filas.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0) }
}

// ---------- Cuentas de panel.py ----------
export const e1rm = (kg, reps, rir) => kg * (1 + (reps + rir) / 30)

export function porSemana(filas, campo) {
  const g = agrupar(filas.filter(f => num(f[campo]) !== null), f => lunes(f.fecha))
  return new Map([...g].sort(([a], [b]) => a < b ? -1 : 1).map(([s, fs]) => [s, fs.reduce((t, f) => t + num(f[campo]), 0) / fs.length]))
}

export function testigos(series, rutina, fases) {
  const fuera = new Set(fases.filter(f => f.valida === 'no').map(f => f.semana))
  const ref = new Set(fases.filter(f => f.referencia === 'si').map(f => f.semana))
  return rutina.filter(r => r.testigo === 'si').map(({ ejercicio }) => {
    const sem = {}
    for (const s of series) {
      const w = lunes(s.fecha), [kg, reps, rir] = [num(s.kg), num(s.reps), num(s.rir)]
      if (s.ejercicio !== ejercicio || num(s.serie) !== 1 || fuera.has(w) || rir === null || kg === null || !reps) continue
      sem[w] = Math.max(sem[w] ?? 0, e1rm(kg, reps, rir))
    }
    const orden = Object.keys(sem).sort(), refs = orden.filter(w => ref.has(w)).map(w => sem[w])
    return { ejercicio, sem, estado: estado(sem), referencia: refs.length ? Math.max(...refs) : null, ultima: sem[orden.at(-1)] ?? null }
  })
}

export function estado(sem) {
  const s = Object.keys(sem).sort()
  if (s.length < 2) return 'sin comparar todavía'
  const previa = Math.max(...s.slice(-4, -1).map(w => sem[w])), ahora = sem[s.at(-1)]
  return ahora < previa * 0.955 ? 'CAÍDA' : ahora > previa ? 'sube' : 'se mantiene'
}

/** Doble progresión sobre la última sesión: series = [[kg, reps], ...]. */
export function siguiente(series, rmin, rmax) {
  const tope = Math.max(...series.map(([kg]) => kg)), reps = series.filter(([kg]) => kg === tope).map(([, r]) => r)
  if (Math.min(...reps) >= rmax && reps.length === series.length) return 'SUBE'
  return Math.max(...reps) < rmin ? 'BAJA' : 'Mismo'
}

export const porDefecto = rutina => { const m = new Map(); for (const r of rutina) if (!m.has(r.ejercicio)) m.set(r.ejercicio, r); return m }

const reparto = (acc, e, n) => { acc[e.musculo] = (acc[e.musculo] ?? 0) + n; for (const m of e.secundarios.split(';').filter(Boolean)) acc[m] = (acc[m] ?? 0) + n / 2; return acc }

/** Series por músculo: 1 directa, 0,5 por secundario. */
export function volumen(series, rutina) {
  const mapa = porDefecto(rutina), vol = {}
  for (const s of series) { const e = mapa.get(s.ejercicio); if (e) reparto(vol[lunes(s.fecha)] ??= {}, e, 1) }
  return vol
}
export const volumenPlan = (rutina, columna) => rutina.reduce((acc, r) => reparto(acc, r, +r[columna]), {})

/** Fase de la semana de esa fecha. Fuera del bloque devuelve la más cercana y dice por qué lado se sale. */
export function faseDe(fecha, fases) {
  const w = lunes(fecha), f = fases.find(x => x.semana === w)
  if (f) return { ...f, numero: fases.indexOf(f) + 1, total: fases.length }
  if (w < fases[0].semana) return { ...fases[0], fuera: 'antes' }
  return { ...fases.at(-1), columna: 'series', rir: '', nota: '', fuera: 'despues' }
}

/** Fichas de Ejercicios.md: nombre -> {fotos, texto}. Si un ejercicio sale dos veces manda la primera. */
export function fichas(md) {
  const m = new Map()
  for (const trozo of md.replace(/\r\n?/g, '\n').split(/^### /m).slice(1)) {
    const [nombre, ...resto] = trozo.split(/^## |^---$/m)[0].split('\n')
    const texto = resto.join('\n')
    if (!m.has(nombre.trim())) m.set(nombre.trim(), {
      fotos: [...texto.matchAll(/!\[\[(.+?)(?:\|\d+)?\]\]/g)].map(x => x[1]),
      texto: texto.replace(/!\[\[.+?\]\]/g, '').trim(),
    })
  }
  return m
}

// ---------- La serie que toca (reglas de Plan/Entrenamiento.md) ----------
/** Los ejercicios de una sesión, en bloques: una superserie (descanso de 30 s o menos) va junta con el siguiente. */
export function bloques(rutina, dia) {
  const bs = []; let junto = false
  for (const r of rutina.filter(r => r.dia === dia && +r.orden).sort((a, b) => a.orden - b.orden)) {
    junto ? bs.at(-1).push(r) : bs.push([r])
    junto = +r.descanso_seg > 0 && +r.descanso_seg <= 30
  }
  return bs
}

/** Las veces anteriores de un ejercicio, de la más vieja a la última. */
export const previas = (series, ejercicio, antesDe = '9999') =>
  [...agrupar(series.filter(s => s.ejercicio === ejercicio && s.fecha < antesDe && num(s.kg) !== null && num(s.reps)), s => s.fecha)]
    .sort(([a], [b]) => a < b ? -1 : 1)
    .map(([fecha, fs]) => ({ fecha, kg: Math.max(...fs.map(f => num(f.kg))), sets: fs.sort((a, b) => a.serie - b.serie) }))

const saltoDelPlan = (e, kg) => /mancuern|pájaros|goblet/i.test(e) ? (kg < 10 ? 1 : 2) : /hack|rumano|prensa (inclinada|horizontal)|^sentadilla/i.test(e) ? 5 : 2.5
/** Qué kilos se escriben (Registro mínimo de Entrenamiento.md). */
export const queKilos = e => /mancuern|pájaros|goblet/i.test(e) ? 'Kilos de una mancuerna' : /multipower|hack|prensa|disco/i.test(e) ? 'Solo los discos' : /barra(?! Z)/i.test(e) ? 'Con la barra, 20 incluidos' : /barra Z/i.test(e) ? 'Con la barra incluida' : sinPeso(e) ? 'Solo el lastre' : 'El número de la placa'
/** Ejercicios que se pueden hacer sin peso añadido. */
export const sinPeso = e => /dominad|crunch inverso|extensión de cadera|elevación de rodillas/i.test(e)

/** El menor salto de peso ya usado (de 1 kg o más). Sin historial, o si el usado es de cuando buscaba la carga, el del plan. */
export function salto(series, ejercicio, kg) {
  const usados = [...new Set(series.filter(s => s.ejercicio === ejercicio).map(s => num(s.kg)).filter(x => x !== null))].sort((a, b) => a - b)
  const menor = Math.min(...usados.slice(1).map((x, i) => +(x - usados[i]).toFixed(2)).filter(x => x >= 1)), plan = saltoDelPlan(ejercicio, kg)
  return menor <= plan * 4 ? menor : plan
}

/** Repeticiones que hay que llegar a hacer en todas para subir: si el salto pasa del 7 %, dos más que el tope. */
export const tope = (r, kg, paso) => +r.reps_max + (paso / kg > 0.07 ? 2 : 0)

const esDescarga = (fecha, fases) => fases.find(f => f.semana === lunes(fecha))?.columna === 'series_descarga'

const PIERNA = /cuadriceps|isquios|gluteo|gemelo/
/** Qué peso toca en esa fecha y por qué. {clase, kg, antes, tope, paso, ref: la sesión con la que se compara, previas}
 *  La columna opcional `carga` de fases.csv frena las subidas: «igual» repite el peso, salvo que sobraran 4 o más o todas pasaran del máximo en 2; «igual pierna» no sube en pierna. */
export function consejo(series, ejercicio, r, fecha, fases) {
  const ps = previas(series, ejercicio, fecha), ref = ps.findLast(p => !esDescarga(p.fecha, fases)) ?? ps.at(-1)
  if (!ref) return { clase: 'primera', kg: null, previas: ps, tope: +r.reps_max }
  const { kg } = ref, paso = salto(series, ejercicio, kg), t = tope(r, kg, paso), c = { kg, tope: t, paso, ref, previas: ps }
  if (faseDe(fecha, fases).columna === 'series_descarga') return { ...c, clase: 'descarga' }
  if (ref !== ps.at(-1)) return { ...c, clase: 'vuelta' }
  const sets = ref.sets.map(s => [num(s.kg), num(s.reps)]), v = siguiente(sets, +r.reps_min, t), carga = fases.find(f => f.semana === lunes(fecha))?.carga ?? ''
  const sobra = carga === 'igual' && (num(ref.sets[0].rir) >= 4 || Math.min(...sets.map(([, x]) => x)) >= +r.reps_max + 2)
  if (carga === 'igual' && !sobra || carga === 'igual pierna' && v === 'SUBE' && PIERNA.test(r.musculo)) return { ...c, clase: 'fijo' }
  if (sobra) return { ...c, clase: 'sobra', antes: kg, kg: +(kg + paso).toFixed(2) }
  if (v === 'SUBE') { const nuevo = +(kg + paso).toFixed(2); return { ...c, clase: 'sube', antes: kg, kg: nuevo, tope: tope(r, nuevo, paso) } }
  if (v === 'BAJA' && kg > 0) return { ...c, clase: 'baja', antes: kg, kg: Math.max(0, +(kg - paso * Math.max(1, Math.ceil(kg * 0.05 / paso))).toFixed(2)) }
  return { ...c, clase: siguiente(sets, +r.reps_min, +r.reps_max) === 'SUBE' ? 'grande' : 'repite', mezcla: sets.some(([x]) => x < kg), faltan: ref.sets.reduce((s, x) => s + Math.max(0, t - num(x.reps)), 0) }
}

/** Repeticiones previstas para la serie n con ese peso, según lo último hecho hoy o la misma serie de la otra vez. */
export function previstas(c, r, kg, n, hoy) {
  const min = +r.reps_min, max = Math.max(+r.reps_max, c.tope ?? 0), ref = hoy ?? c.ref?.sets[Math.min(n, c.ref.sets.length) - 1]
  if (!ref) return Math.round((min + +r.reps_max) / 2)
  const suyas = num(ref.reps), igual = num(ref.kg) === kg, menos = !hoy && c.clase === 'descarga' ? 2 : 0
  if (igual) return Math.min(Math.max(1, suyas - menos + (hoy || menos || c.clase === 'vuelta' ? 0 : 1)), Math.max(max, suyas))
  return Math.min(Math.max(Math.floor(num(ref.kg) / Math.max(kg, 1) * (30 + suyas) - 30) - menos, min), max)
}

/** La primera vez con un ejercicio, qué hacer con el peso tras una serie: 1 sube, -1 baja, 0 repite. Pesan las repeticiones y, si se sabe, el RIR frente al que toca («3», «1-2»). */
export function tanteo(reps, rir, r, toca) {
  const [a, b = a] = toca.split('-').map(Number), deReps = reps > +r.reps_max ? 1 : reps < +r.reps_min ? -1 : 0
  return Math.sign(deReps + (rir === null ? 0 : rir > b ? 1 : rir < a - 1 ? -1 : 0))
}

/** Si esa semana la última serie del ejercicio va al fallo para calibrar el RIR (columna opcional `calibra` de fases.csv). */
export const calibra = (ejercicio, fase) => (fase.calibra ?? '').split(';').includes(ejercicio)

/** RIR de una serie: el de la semana si lo hay («2 (rumano 3)», «1-2, básicos 2») y si no el del ejercicio («1; última serie 0-1»). */
export function rirDe(r, fase, ultima) {
  if (ultima && calibra(r.ejercicio, fase)) return '0'
  if (fase.rir) {
    const casos = [...fase.rir.matchAll(/(\p{L}+) (\d[\d-]*)/gu)], suyo = casos.find(([, quien]) => r.ejercicio.toLowerCase().includes(quien.toLowerCase())), basico = casos.find(([, quien]) => /^básicos?$/i.test(quien))
    return suyo?.[2] ?? (r.secundarios && +r.reps_min <= 8 ? basico?.[2] : null) ?? fase.rir.match(/^\d[\d-]*/)?.[0] ?? fase.rir
  }
  return (ultima && r.rir.match(/última serie (\d[\d-]*)/)?.[1]) || r.rir.split(/[;,] /)[0]
}

/** El primer número de serie que falta de 1 a total, o null. Si se borra la 1 y queda la 2, falta la 1. */
export function hueco(hechas, total) { for (let n = 1; n <= total; n++) if (!hechas.includes(n)) return n; return null }

/** Minutos que quedan: calentar si aún no hay nada hecho, montar cada bloque pendiente, y cada serie con su descanso (tras la última no hay). */
export function minutos(bs) {
  const quedan = bs.map(b => b.filter(x => !x.fuera && x.hechas < x.plan)).filter(b => b.length); if (!quedan.length) return 0
  const s = quedan.flat().reduce((t, x) => t + (x.plan - x.hechas) * (45 + x.descanso), 0) - quedan.at(-1).at(-1).descanso
  return Math.round((bs.flat().some(x => x.hechas) ? 0 : 8) + 2.2 * quedan.length + s / 60)
}

/** En una lista de bloques de {hechas, plan, fuera}: el que toca. En una superserie, el que va por detrás. */
export function toca(bs) {
  for (const b of bs) { const p = b.filter(x => !x.fuera && x.hechas < x.plan).sort((x, y) => x.hechas - y.hechas); if (p.length) return p[0] }
  return null
}

/** Semáforo de los testigos (Plan/Seguimiento.md): rojo con 3 en la misma semana, ámbar con 1 o 2 dos semanas seguidas. */
export function semaforo(ts) {
  const ult = ts.flatMap(t => Object.keys(t.sem)).sort().at(-1), caen = ts.filter(t => t.estado === 'CAÍDA' && t.sem[ult])
  const repite = caen.filter(t => estado(Object.fromEntries(Object.entries(t.sem).filter(([w]) => w !== ult))) === 'CAÍDA')
  return { color: !ult ? '' : caen.length >= 3 ? 'rojo' : repite.length ? 'ámbar' : caen.length ? 'aviso' : 'verde', caen: caen.map(t => t.ejercicio), repite: repite.map(t => t.ejercicio) }
}
