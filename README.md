# Cambio físico

App web instalable para registrar entrenamientos y medidas. Sin servidor: lee y escribe unos CSV en un repositorio privado de GitHub, con una clave que cada dispositivo guarda para sí. Funciona sin cobertura y sube los cambios al volver la red.

- `logica.js`: CSV, fusión de cambios y cuentas (peso siguiente, fuerza estimada, volumen). Se prueba con `node test.mjs`.
- `datos.js`: lo guardado en el dispositivo, la cola y la sincronización.
- `app.js` y `estilo.css`: pantallas.
- `sw.js`: funcionamiento sin red. **Al publicar cambios, sube `VERSION`.**

Tipografía: Encode Sans, licencia OFL (`encode-sans-OFL.txt`).

Las fases admiten dos columnas opcionales: `carga` (`igual` o `igual pierna`: esa semana no se sube de peso) y `calibra` (ejercicios cuya última serie va a RIR 0, separados por punto y coma). Sin ellas, la app sigue igual.
