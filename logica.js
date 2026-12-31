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

/** Aplica los cambios pendientes: {k: id de la fila, v: campos nuevos, o null para borrar}. Repetirlos no cambia nada. */
export function aplicar({ campos, filas }, ops, clave) {
  campos = [...campos]; filas = [...filas]
  for (const { k, v } of ops) {
    const i = filas.findIndex(f => idFila(f, clave) === k)
    if (v === null) { if (i >= 0) filas.splice(i, 1); continue }
    for (const c in v) if (!campos.includes(c)) campos.push(c)
    if (i >= 0) filas[i] = { ...filas[i], ...v }; else filas.push(v)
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
