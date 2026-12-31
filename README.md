# Cambio físico

App web instalable para registrar entrenamientos y medidas. Sin servidor: lee y escribe unos CSV en un repositorio privado de GitHub, con una clave que cada dispositivo guarda para sí. Funciona sin cobertura y sube los cambios al volver la red.

- `logica.js`: CSV, fusión de cambios y cuentas (peso siguiente, fuerza estimada, volumen). Se prueba con `node test.mjs`.
- `datos.js`: lo guardado en el dispositivo, la cola y la sincronización.
- `app.js` y `estilo.css`: pantallas.
- `materia.js`: el cuerpo y las cifras de partículas (WebGL2, sin librerías). Sin WebGL2 la app funciona igual, con cifras normales. Si el dispositivo va justo, baja la calidad solo.
- `gestos.js`: el esqueleto y el movimiento de cada ejercicio, de una postura a otra. `gestoDe(nombre)` elige el movimiento por el nombre; si no reconoce el ejercicio, el cuerpo se queda de pie.
- `cuerpo.bin`: la malla del cuerpo, unos 40 000 vértices de 16 bytes con posición, hueso, normal, músculo y sombra, más la dirección de las fibras de cada músculo.
- `sw.js`: funcionamiento sin red. **Al publicar cambios, sube `VERSION`.**

Tipografía: Mona Sans, licencia OFL (`mona-OFL.txt`).

Modelo anatómico: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Malla rehecha, con las proporciones modificadas y con el dorsal y el recto abdominal esculpidos aparte.

Las fases admiten dos columnas opcionales: `carga` (`igual` o `igual pierna`: esa semana no se sube de peso) y `calibra` (ejercicios cuya última serie va a RIR 0, separados por punto y coma). Sin ellas, la app sigue igual.
