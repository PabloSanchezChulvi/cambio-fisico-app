// node test.mjs   Comprueba el CSV, la cola de cambios, las reglas de la serie que toca y que las cuentas coinciden con ../panel.py
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import * as L from './logica.js'

const raro = 'fecha,ejercicio,serie,notas\n2027-01-04,"Jalón al pecho, agarre prono",1,"dijo ""bien"""\n'
assert.equal(L.escribirCSV(L.leerCSV(raro)), raro)
assert.equal(L.escribirCSV(L.leerCSV('\ufeff' + raro.replaceAll('\n', '\r\n').trimEnd())), raro)
assert.throws(() => L.leerCSV('a,b\n"x,1\n'))
assert.equal(L.num('22,5'), 22.5); assert.equal(L.num(''), null); assert.equal(L.num('abc'), null)
assert.equal(L.lunes('2027-01-10'), '2027-01-04'); assert.equal(L.diaDe('2027-01-04'), 'lunes'); assert.equal(L.sumaDias('2026-12-31', 1), '2027-01-01')

const base = L.leerCSV('fecha,ejercicio,serie,kg\n2027-01-04,A,1,60\n2027-01-06,A,1,65\n')
const ops = [{ k: '2027-01-05|A|1', v: { fecha: '2027-01-05', ejercicio: 'A', serie: '1', kg: '62' } }, { k: '2027-01-04|A|1', v: { kg: '61' } }, { k: '2027-01-06|A|1', v: null }]
const uno = L.aplicar(base, ops, L.CLAVE.series)
assert.equal(L.escribirCSV(uno), 'fecha,ejercicio,serie,kg\n2027-01-04,A,1,61\n2027-01-05,A,1,62\n')
assert.deepEqual(L.aplicar(uno, ops, L.CLAVE.series), uno)
assert.equal(base.filas[0].kg, '60')
// una fila que se queda sin datos se va; si el PC escribió algo en ella, se queda
{ const m = L.leerCSV('fecha,peso_kg,menu\n2027-01-04,77,\n'), quita = [{ k: '2027-01-04', v: { fecha: '2027-01-04', peso_kg: '' } }], n = t => L.aplicar(L.leerCSV(t), quita, L.CLAVE.medidas).filas.length
  assert.equal(L.aplicar(m, quita, L.CLAVE.medidas).filas.length, 0); assert.equal(n('fecha,peso_kg,menu\n'), 0); assert.equal(n('fecha,peso_kg,menu\n2027-01-04,77,si\n'), 1) }

// ---------- La serie que toca ----------
{
  const R = { ejercicio: 'Jalón', reps_min: '8', reps_max: '12', rir: '1; última serie 0-1', secundarios: 'biceps' }
  const F = ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'].map((semana, i) => ({ semana, columna: i === 2 ? 'series_descarga' : 'series', rir: '' }))
  const S = (fecha, kg, ...reps) => reps.map((x, i) => ({ fecha, ejercicio: 'Jalón', serie: String(i + 1), kg: String(kg), reps: String(x) }))
  const c = (series, fecha = '2027-01-11') => L.consejo(series, 'Jalón', R, fecha, F)
  const q = (x, ...ks) => ks.map(k => x[k])
  // salto: el menor usado de 1 kg o más; sin historial, el del plan; el de buscar la carga no vale
  assert.equal(L.salto(S('a', 55, 8), 'Jalón', 55), 2.5); assert.equal(L.salto([...S('a', 55, 8), ...S('b', 60, 8), ...S('b', 60.5, 8)], 'Jalón', 55), 5)
  assert.equal(L.salto([...S('a', 20, 8), ...S('a', 60, 8)], 'Jalón', 60), 2.5)
  for (const [e, kg, x] of [['Prensa inclinada de piernas', 100, 5], ['Gemelo en prensa', 60, 2.5], ['Peso muerto rumano con barra', 80, 5], ['Elevación lateral con mancuernas', 8, 1], ['Curl inclinado con mancuernas', 12, 2]]) assert.equal(L.salto([], e, kg), x, e)
  // peso siguiente
  assert.deepEqual(q(c([]), 'clase', 'kg'), ['primera', null])
  assert.deepEqual(q(c(S('2027-01-04', 55, 12, 12, 12)), 'clase', 'kg', 'antes', 'tope'), ['sube', 57.5, 55, 12])
  assert.deepEqual(q(c(S('2027-01-04', 55, 12, 11, 12)), 'clase', 'kg', 'faltan'), ['repite', 55, 1])
  assert.deepEqual(q(c(S('2027-01-04', 20, 12, 12)), 'clase', 'kg', 'tope', 'faltan'), ['grande', 20, 14, 4])
  assert.deepEqual(q(c(S('2027-01-04', 20, 14, 14)), 'clase', 'kg'), ['sube', 22.5])
  assert.deepEqual(q(c(S('2027-01-04', 100, 6, 5)), 'clase', 'kg'), ['baja', 95]); assert.deepEqual(q(c(S('2027-01-04', 0, 14, 15)), 'clase', 'kg'), ['sube', 2.5]); assert.equal(c(S('2027-01-04', 0, 3)).kg, 0)
  const conDescarga = [...S('2027-01-11', 55, 12, 12), ...S('2027-01-18', 55, 9)]
  assert.deepEqual(q(c(conDescarga, '2027-01-18'), 'clase', 'kg'), ['descarga', 55]); assert.deepEqual(q(c(conDescarga, '2027-01-25'), 'clase', 'kg'), ['vuelta', 55])
  // semanas que mandan repetir el peso
  { const G = F.map((f, i) => ({ ...f, carga: ['', 'igual', '', 'igual pierna'][i] })), d = (series, fecha, r = R) => L.consejo(series, 'Jalón', r, fecha, G), sube = S('2027-01-04', 55, 12, 12)
    assert.deepEqual(q(d(sube, '2027-01-11'), 'clase', 'kg'), ['fijo', 55]); assert.deepEqual(q(d(S('2027-01-04', 55, 5, 4), '2027-01-11'), 'clase', 'kg'), ['fijo', 55])
    assert.deepEqual(q(d(sube.map(s => ({ ...s, rir: '4' })), '2027-01-11'), 'clase', 'kg', 'antes'), ['sobra', 57.5, 55])
    assert.equal(d(S('2027-01-04', 10, 25, 25), '2027-01-11').clase, 'sobra'); assert.equal(d(S('2027-01-04', 10, 25, 13), '2027-01-11').clase, 'fijo')
    assert.equal(d(sube, '2027-01-25').clase, 'sube'); assert.equal(d(sube, '2027-01-25', { ...R, musculo: 'isquios' }).clase, 'fijo'); assert.equal(d(S('2027-01-04', 55, 5), '2027-01-25', { ...R, musculo: 'isquios' }).clase, 'baja') }
  assert.equal(c([...S('2027-01-04', 57.5, 9, 9), { ...S('2027-01-04', 55, 11)[0], serie: '3' }]).mezcla, true)
  // repeticiones previstas
  const u = c(S('2027-01-04', 55, 12, 12, 12))
  assert.equal(L.previstas(u, R, 57.5, 1), 10); assert.equal(L.previstas(u, R, 55, 1), 12); assert.equal(L.previstas(u, R, 57.5, 3, { kg: '57.5', reps: '9' }), 9)
  assert.equal(L.previstas(u, R, 100, 1), 8); assert.equal(L.previstas(c([]), R, 40, 1), 10); assert.equal(L.previstas(c(conDescarga, '2027-01-18'), R, 55, 1), 10)
  assert.equal(L.previstas(c(S('2027-01-04', 55, 9)), R, 55, 3), 10)
  // la primera vez: subir, bajar o repetir
  for (const [reps, rir, toca, x] of [[8, 4, '3', 1], [8, 3, '3', 0], [8, 2, '3', 0], [8, 1, '3', -1], [8, null, '3', 0], [14, null, '3', 1], [5, null, '3', -1], [14, 0, '3', 0], [8, 1, '1-2', 0]]) assert.equal(L.tanteo(reps, rir, { ...R, reps_min: '6' }, toca), x, [reps, rir, toca].join())
  for (const [e, x] of [['Curl inclinado con mancuernas', 'Kilos de una mancuerna'], ['Gemelo en prensa', 'Solo los discos'], ['Peso muerto rumano con barra', 'Con la barra, 20 incluidos'], ['Curl predicador con barra Z o en máquina', 'Con la barra incluida'], ['Dominadas', 'Solo el lastre'], ['Jalón al pecho, agarre prono', 'El número de la placa']]) assert.equal(L.queKilos(e), x)
  // RIR
  assert.equal(L.rirDe(R, { rir: '' }, false), '1'); assert.equal(L.rirDe(R, { rir: '' }, true), '0-1'); assert.equal(L.rirDe({ ...R, rir: '1-2, nunca al fallo' }, {}, true), '1-2')
  assert.equal(L.rirDe(R, { rir: '2 (rumano 3)' }), '2'); assert.equal(L.rirDe({ ...R, ejercicio: 'Peso muerto rumano' }, { rir: '2 (rumano 3)' }), '3')
  assert.equal(L.rirDe(R, { rir: '1-2, básicos 2' }), '2'); assert.equal(L.rirDe({ ...R, secundarios: '' }, { rir: '1-2, básicos 2' }), '1-2'); assert.equal(L.rirDe(R, { rir: '3-4' }), '3-4')
  assert.equal(L.rirDe({ ...R, ejercicio: 'Peso muerto rumano' }, { rir: '1-2, básicos 2, rumano 2-3' }), '2-3')
  assert.equal(L.rirDe(R, { rir: '3', calibra: 'Otro;Jalón' }, true), '0'); assert.equal(L.rirDe(R, { rir: '3', calibra: 'Otro;Jalón' }, false), '3')
  // hueco y superserie
  assert.equal(L.hueco([2], 3), 1); assert.equal(L.hueco([1, 2], 3), 3); assert.equal(L.hueco([1, 2], 2), null)
  const it = (id, hechas, plan, fuera) => ({ id, hechas, plan, fuera }), par = (a, b) => L.toca([[it('z', 3, 3)], [it('a', a, 4), it('b', b, 3)], [it('c', 0, 3)]]).id
  assert.equal(par(0, 0), 'a'); assert.equal(par(1, 0), 'b'); assert.equal(par(3, 3), 'a'); assert.equal(par(4, 3), 'c'); assert.equal(L.toca([[it('a', 0, 3, true)]]), null)
  // semáforo
  const t = (...v) => { const sem = Object.fromEntries(v.map((x, i) => ['2027-01-' + (18 + i), x]).filter(x => x[1])); return { ejercicio: 'T', sem, estado: L.estado(sem) } }
  assert.equal(L.semaforo([t()]).color, ''); assert.equal(L.semaforo([t(100, 101), t(90, 90)]).color, 'verde'); assert.equal(L.semaforo([t(100, 90), t(90, 90)]).color, 'aviso')
  assert.equal(L.semaforo([t(100, 90, 90), t(90, 90, 90)]).color, 'ámbar'); assert.equal(L.semaforo([t(100, 90), t(100, 90), t(100, 90)]).color, 'rojo')
}

if (existsSync(new URL('../panel.py', import.meta.url))) {
  const lee = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
  const rutina = L.leerCSV(lee('Plan/rutina.csv')).filas, fases = L.leerCSV(lee('Plan/fases.csv')).filas, fich = L.fichas(lee('Plan/Ejercicios.md'))
  for (const r of rutina.filter(r => r.orden)) assert.equal(fich.get(r.ejercicio)?.fotos.length, 2, r.ejercicio)
  assert.equal(L.faseDe('2027-02-18', fases).columna, 'series_descarga'); assert.equal(L.faseDe('2026-12-31', fases).fuera, 'antes'); assert.equal(L.faseDe('2027-05-01', fases).fuera, 'despues')
  assert.deepEqual(L.bloques(rutina, 'lunes').map(b => b.length), [1, 1, 1, 1, 2, 1])
  // los minutos de cada sesión, como los del plan (Entrenamiento.md)
  const tarda = (d, c) => L.minutos(L.bloques(rutina, d).map(b => b.map(r => ({ hechas: 0, plan: +r[c], descanso: +r.descanso_seg }))))
  for (const [d, m] of Object.entries({ lunes: 67, martes: 66, jueves: 58, viernes: 56, sabado: 59 })) { assert.ok(Math.abs(tarda(d, 'series') - m) <= 3, `${d} ${tarda(d, 'series')}`); assert.ok(tarda(d, 'series_s1') >= 36 && tarda(d, 'series_s1') <= 55) }
  assert.equal(L.minutos([[{ hechas: 3, plan: 3, descanso: 90 }]]), 0)
  let semilla = 7; const azar = n => (semilla = semilla * 48271 % 2147483647) % n
  const series = [], medidas = []
  for (let d = 0; d < 84; d++) {
    const fecha = L.sumaDias('2027-01-04', d)
    if (azar(4)) medidas.push({ fecha, peso_kg: String(75 + azar(30) / 10).replace('.', azar(2) ? ',' : '.') })
    for (const r of rutina.filter(r => r.dia === L.diaDe(fecha) && (r.orden || !azar(6)))) for (let s = 1; s <= 3; s++)
      series.push({ fecha, sesion: r.dia, ejercicio: azar(40) ? r.ejercicio : 'Inventado', serie: String(s), kg: String(40 + azar(20)), reps: String(5 + azar(12)), rir: azar(5) ? String(azar(4)) : '' })
  }
  const py = JSON.parse(execFileSync('python', ['-X', 'utf8', '-B', '-c', `
import json, sys; sys.path.insert(0, '..'); import panel as p
d = json.load(sys.stdin); s, m, r = d['series'], d['medidas'], p.leer(p.RAIZ / 'Plan/rutina.csv')
t, vol = p.testigos(s, r)[0], p.volumen(s, r)[0]
print(json.dumps(dict(peso={str(k): v for k, v in p.por_semana(m, 'peso_kg').items()},
  testigos={n: dict(sem={str(k): v for k, v in x.items()}, estado=p.estado(x)) for n, x in t.items()},
  vol={str(k): v for k, v in vol.items()}, sig=[p.siguiente(x, 6, 10) for x in d['sig']])))`],
  { cwd: new URL('.', import.meta.url), input: JSON.stringify({ series, medidas, sig: series.map((_, i) => series.slice(i, i + 3).map(s => [+s.kg % 3, +s.reps])) }), encoding: 'utf8' }))
  const cerca = (a, b) => { assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort()); for (const k in a) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, k) }
  cerca(Object.fromEntries(L.porSemana(medidas, 'peso_kg')), py.peso)
  const t = L.testigos(series, rutina, fases); assert.equal(t.length, 6)
  for (const x of t) { cerca(x.sem, py.testigos[x.ejercicio].sem); assert.equal(x.estado, py.testigos[x.ejercicio].estado) }
  const vol = L.volumen(series, rutina); assert.deepEqual(Object.keys(vol).sort(), Object.keys(py.vol).sort()); for (const w in vol) cerca(vol[w], py.vol[w])
  series.forEach((_, i) => assert.ok(py.sig[i].startsWith(L.siguiente(series.slice(i, i + 3).map(s => [+s.kg % 3, +s.reps]), 6, 10))))
}
console.log('ok')
