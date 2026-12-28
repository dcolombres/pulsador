# Pulsador

Pulsador de trivia para reuniones presenciales. Cada persona abre el sitio en el celular, entra con el código de la ronda y su nombre, y ve un solo botón grande. El primero en pulsar gana el derecho a responder.

La interfaz está en español. En la app, el botón **?** explica el juego para jugadores y para el admin.

Historial de cambios: [CHANGELOG.md](CHANGELOG.md).

## Cómo correrlo en local

Hace falta Node.js 22 o similar.

```bash
npm install
npm run dev
```

Eso levanta:

- la web en [http://127.0.0.1:5173](http://127.0.0.1:5173)
- un servidor local de tiempo real en el puerto `8787`

`public/config.js` ya tiene la config web de Firebase. En local, abrí la app con `?backend=local` para usar el servidor de desarrollo en la misma computadora o en celulares de la misma red.

Otros comandos:

```bash
npm test
npm run build
npm start
```

`npm start` sirve `dist/` y el servidor local. Antes corré `npm run build` **sin** `GITHUB_PAGES=true`, para que los archivos usen rutas `/`.

## Cómo jugar

1. El admin crea la ronda y dicta el código, por ejemplo `RATA2712`.
2. Cada jugador toca **Soy jugador**, escribe el código y su nombre.
3. Espera. Si hay timer, ve la cuenta regresiva. Cuando el botón dice **PULSAR**, toca.
4. El primero ve **PULSASTE PRIMERO**.
5. Los demás ven tres líneas: **QUÉ LÁSTIMA**, el nombre de quien ganó, y **PULSÓ PRIMERO**.
6. En esa pantalla está **Jugar de nuevo**. Si no lo tocan en 15 segundos, vuelven al inicio.

Nombres repetidos no se aceptan. El máximo es 12 por ronda, incluido el admin si también juega.

## Cómo dirigir una ronda (admin)

1. Tocá **Soy admin**.
2. Creá la ronda: código, máximo de jugadores (1 a 12) y tu nombre. El admin también juega, con controles y pulsador.
3. Dictá el código.
4. Cuando estén listos, **Habilitar ahora** o **Habilitar con timer** (1 a 300 segundos).
5. Después de la respuesta, **Permitir pulsar de nuevo**. Los mismos jugadores siguen; hay que habilitar otra vez.
6. **Reiniciar ronda** borra ganador y jugadores. Sirve para empezar de cero con el mismo código.

Si alguien recarga el celular, sigue en la ronda mientras no se haya reiniciado.

## Configurar Firebase (obligatorio para Pages)

GitHub Pages solo sirve archivos estáticos. El vivo de la ronda no puede vivir en Pages: hace falta Firebase Realtime Database.

El proyecto web ya está en [`public/config.js`](public/config.js): `pulsador-1ab60`, con Realtime Database en `https://pulsador-1ab60-default-rtdb.firebaseio.com`. El workflow de Pages publica ese archivo. Si hay variables de Actions (`PULSADOR_FIREBASE_*`), las usa en su lugar.

Falta confirmar en la consola que las reglas de [`firebase.rules.json`](firebase.rules.json) estén publicadas:

1. Entrá a [https://console.firebase.google.com](https://console.firebase.google.com) con la cuenta de Diego.
2. Abrí el proyecto `pulsador-1ab60`.
3. **Compilación → Realtime Database → Reglas**.
4. Pegá el contenido de `firebase.rules.json` y publicá.

La config web de Firebase viaja en el navegador: no es un secreto de servidor. No pegues claves de cuentas de servicio ni JSON de admin.

Las reglas permiten leer y escribir cualquier ronda si se conoce (o se adivina) el código. El código es la llave de la reunión. No uses esto para datos sensibles.

## Cómo publicar en GitHub Pages

El sitio publicado queda en:

`https://dcolombres.github.io/pulsador/`

Pasos:

1. Confirmá que las reglas de Firebase estén publicadas (arriba). La config web ya está en `public/config.js`.
2. En el repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. El workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) se dispara al pushear a `main` (o a mano desde Actions).
4. Cuando el job `deploy` termina, Pages muestra la URL.

Pages se activa en `main`, después del merge, y solo si Diego habilita Pages.

El build de Pages usa la base `/pulsador/` porque el sitio es de proyecto, no `dcolombres.github.io`.

## Desarrollo

- `src/game.mjs`: reglas de la ronda (cupo, primer pulso, timer, reset).
- `src/backend/local.mjs` + `server/local-server.mjs`: modo local.
- `src/backend/firebase.mjs`: modo publicado, con transacciones para que gane un solo pulso.
- `public/config.js`: config de Firebase.

```bash
npm test
```
