// Datos y sincronización con GitHub. Lo apuntado va a una cola en el dispositivo y se sube cuando hay red.
import * as L from './logica.js'

export const hoy = () => new Date().toLocaleDateString('sv')  // AAAA-MM-DD en hora local
export const LS = {
  leer: (k, d) => { try { return JSON.parse(localStorage.getItem('cf.' + k)) ?? d } catch { return d } },
  poner: (k, v) => localStorage.setItem('cf.' + k, JSON.stringify(v)),
}
/** Lo que la pantalla quiere saber. app.js lo rellena. */
export const avisos = { estado() {}, datos() {}, aviso() {}, ejercicios: () => [] }

const RUTA = { series: 'Registro/series.csv', medidas: 'Registro/medidas.csv', rutina: 'Plan/rutina.csv', fases: 'Plan/fases.csv', tecnica: 'Plan/Ejercicios.md' }
const duenio = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : ''
export let cfg = LS.leer('cfg', { repo: duenio && duenio + '/cambio-fisico-datos', clave: '' })
export let D, ocupado = false, error = ''
let repetir = false, espera

export const cola = () => LS.leer('cola', [])  // cambios hechos aquí que aún no están en GitHub

export function leerDatos() {
  const t = f => L.leerCSV(LS.leer('csv.' + f, ''))
  const registro = f => L.aplicar(t(f), cola().filter(o => o.f === f), L.CLAVE[f]).filas.filter(r => /^\d{4}-\d\d-\d\d$/.test(r.fecha))  // una fecha mal escrita no se enseña, pero sigue en el CSV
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

export async function sincronizar(conPlan = false) {
  if (!cfg.clave) return
  if (ocupado) { repetir = true; return }
  ocupado = true; avisos.estado()
  try {
    if (conPlan) for (const f of ['rutina', 'fases', 'tecnica']) LS.poner('csv.' + f, (await bajar(f)).txt)
    await subir('series'); await subir('medidas')
    LS.poner('ultima', Date.now()); error = ''
  } catch (e) { error = e.message }
  ocupado = false
  avisos.datos()
  if (repetir) { repetir = false; if (!error) return sincronizar() }
  if (conPlan && !error) guardarFotosDelDia()
}

export function apuntar(f, v, fila = v) {
  const k = L.idFila(fila, L.CLAVE[f])
  try { LS.poner('cola', [...cola(), { id: crypto.randomUUID(), f, k, v }]) } catch { return avisos.aviso('No queda espacio en el móvil: este apunte no se ha guardado') }
  clearTimeout(espera); espera = setTimeout(sincronizar, 1500)
  leerDatos()
  return true
}

export async function foto(ruta) {
  const c = await caches.open('fotos'), k = '/' + ruta
  let r = await c.match(k)
  if (!r) {
    r = new Response(new Blob([await (await api(ruta, {}, 'application/vnd.github.raw+json')).arrayBuffer()], { type: 'image/jpeg' }))
    await c.put(k, r.clone())
  }
  return r.blob()
}

async function guardarFotosDelDia() {  // para verlas luego sin cobertura
  for (const e of avisos.ejercicios()) for (const f of D.tecnica.get(e)?.fotos ?? []) await foto(f).catch(() => {})
}

/** Prueba la clave y, si vale, baja todo. Devuelve el error o nada. */
export async function conectar(clave, repo = cfg.repo) {
  const anterior = cfg
  cfg = { repo: repo.trim(), clave: clave.trim() }
  try { await api(RUTA.series) } catch (e) { cfg = anterior; return e.message }
  LS.poner('cfg', cfg)
  navigator.storage?.persist?.()
  await sincronizar(true)
  return error
}

export async function quitarDatos() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('cf.')) localStorage.removeItem(k)
  await caches.delete('fotos')
}
