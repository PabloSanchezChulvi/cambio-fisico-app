# Cambio físico

App web instalable para registrar entrenamientos y medidas. Sin servidor: lee y escribe unos CSV en un repositorio privado de GitHub, con una clave que cada dispositivo guarda para sí. Funciona sin cobertura y sube los cambios al volver la red.

- `logica.js`: CSV, fusión de cambios y cuentas (peso siguiente, fuerza estimada, volumen). Se prueba con `node test.mjs`.
- `datos.js`: lo guardado en el dispositivo, la cola y la sincronización.
- `app.js` y `estilo.css`: pantallas.
- `materia.js`: el cuerpo y las cifras de partículas (WebGL2, sin librerías). Sin WebGL2 la app funciona igual, con cifras normales.
- `cuerpo.bin`: 68 805 puntos de la superficie del cuerpo, 12 bytes cada uno: posición, normal, grupo muscular, sombra y azar.
- `sw.js`: funcionamiento sin red. **Al publicar cambios, sube `VERSION`.**

Tipografía: Mona Sans, licencia OFL (`mona-OFL.txt`).

Modelo anatómico: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Muestreado en puntos y con las proporciones modificadas.

Las fases admiten dos columnas opcionales: `carga` (`igual` o `igual pierna`: esa semana no se sube de peso) y `calibra` (ejercicios cuya última serie va a RIR 0, separados por punto y coma). Sin ellas, la app sigue igual.
