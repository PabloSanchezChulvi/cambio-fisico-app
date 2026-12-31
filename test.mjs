// node test.mjs   Comprueba el CSV, la cola de cambios y que las cuentas coinciden con ../panel.py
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

if (existsSync(new URL('../panel.py', import.meta.url))) {
  const lee = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
  const rutina = L.leerCSV(lee('Plan/rutina.csv')).filas, fases = L.leerCSV(lee('Plan/fases.csv')).filas, fich = L.fichas(lee('Plan/Ejercicios.md'))
  for (const r of rutina.filter(r => r.orden)) assert.equal(fich.get(r.ejercicio)?.fotos.length, 2, r.ejercicio)
  assert.equal(L.faseDe('2027-02-18', fases).columna, 'series_descarga'); assert.equal(L.faseDe('2026-12-31', fases).fuera, 'antes'); assert.equal(L.faseDe('2027-05-01', fases).fuera, 'despues')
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
