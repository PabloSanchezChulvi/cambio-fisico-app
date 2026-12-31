# Cambio físico

App web instalable para registrar entrenamientos y medidas. Sin servidor: lee y escribe unos CSV en un repositorio privado de GitHub, con una clave que cada dispositivo guarda para sí. Funciona sin cobertura y sube los cambios al volver la red.

- `logica.js`: CSV, fusión de cambios y cuentas (progresión, fuerza estimada, volumen). Se prueba con `node test.mjs`.
- `app.js`: pantalla y sincronización.
- `sw.js`: funcionamiento sin red. **Al publicar cambios, sube `VERSION`.**

Tipografía: Archivo, licencia OFL (`archivo-OFL.txt`).
