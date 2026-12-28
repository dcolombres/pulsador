# Pulsador

Pulsador de trivia para reuniones presenciales. Cada persona abre el sitio en el celular, entra con el código de la ronda y su nombre, y ve un solo botón grande. El primero en pulsar gana el derecho a responder. El resto ve el nombre de quien ganó.

La interfaz está en español. El MVP es una web pensada para el teléfono. Más adelante puede haber app nativa.

## Cómo correrlo en local

Hace falta Node.js 22 o similar.

```bash
npm install
npm run dev
```

Eso levanta:

- la web en [http://127.0.0.1:5173](http://127.0.0.1:5173)
- un servidor local de tiempo real en el puerto `8787`

Mientras `public/config.js` tenga los valores de ejemplo (`PEGAR_...`), la app usa ese modo local. Sirve para probar en la misma computadora o en celulares conectados a la misma red, abriendo la IP de la máquina.

Para probar el flujo:

1. Abrí **Soy admin**, creá la ronda `RATA2712` con máximo 12 y tu nombre para jugar también.
2. En otra pestaña o celular, abrí **Soy jugador**, código `RATA2712` y un nombre.
3. En admin, tocá **Habilitar ahora** o **Habilitar con timer**. Con timer, los jugadores ven la cuenta regresiva.
4. El primero que pulse ve **PULSASTE PRIMERO**. Los demás ven **QUÉ LÁSTIMA {nombre} PULSÓ PRIMERO**.
5. En esa pantalla está **Jugar de nuevo**. Si no lo tocan en 15 segundos, vuelven al inicio.
6. **Permitir pulsar de nuevo** limpia el ganador. **Reiniciar ronda** también saca a todos: tienen que volver a entrar.

Otros comandos:

```bash
npm test
npm run build
npm start
```

`npm start` sirve `dist/` y el servidor local. Antes corré `npm run build` **sin** `GITHUB_PAGES=true`, para que los archivos usen rutas `/`.

## Cómo publicar en GitHub Pages

GitHub Pages solo sirve archivos estáticos. El vivo de la ronda no puede vivir en Pages: hace falta Firebase Realtime Database (u otro backend). El sitio publicado queda en:

`https://dcolombres.github.io/pulsador/`

Pasos:

1. Configurá Firebase (abajo) y dejá la config web en el repo o en variables de GitHub.
2. En el repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. El workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) se dispara al pushear a `main` (o a mano desde Actions).
4. Cuando el job `deploy` termina, Pages muestra la URL.

Este PR no publica solo: Pages se activa en `main`, después del merge, y solo si Diego habilita Pages.

El build de Pages usa la base `/pulsador/` porque el sitio es de proyecto, no `dcolombres.github.io`.

## Configurar Firebase (obligatorio para Pages)

No hace falta una cuenta paga. El plan Spark alcanza para esta trivia.

1. Entrá a [https://console.firebase.google.com](https://console.firebase.google.com) con la cuenta de Diego.
2. **Crear un proyecto**, por ejemplo `pulsador-trivia`. Podés desactivar Google Analytics.
3. En el proyecto: **Compilación → Realtime Database → Crear base de datos**. Elegí una región cercana (por ejemplo `southamerica-east1` si está disponible, si no `us-central1`). Empezá en **modo bloqueado**.
4. En **Reglas**, pegá el contenido de [`firebase.rules.json`](firebase.rules.json) y publicá.
5. Arriba a la izquierda: **Configuración del proyecto → Tus apps → Web** (`</>`). Registrá la app `pulsador-web`. Firebase muestra un objeto `firebaseConfig`.
6. Copiá esos valores a [`public/config.js`](public/config.js):

```js
window.PULSADOR_CONFIG = {
  firebase: {
    apiKey: "...",
    authDomain: "...firebaseapp.com",
    databaseURL: "https://....firebaseio.com",
    projectId: "...",
    appId: "...",
  },
};
```

`databaseURL` es obligatorio. Si la consola no lo muestra en el snippet, está en Realtime Database, arriba de los datos.

7. Alternativa sin editar el archivo en git: en **Settings → Secrets and variables → Actions → Variables**, creá:

- `PULSADOR_FIREBASE_API_KEY`
- `PULSADOR_FIREBASE_AUTH_DOMAIN`
- `PULSADOR_FIREBASE_DATABASE_URL`
- `PULSADOR_FIREBASE_PROJECT_ID`
- `PULSADOR_FIREBASE_APP_ID`

El workflow de Pages escribe `public/config.js` con esas variables si están definidas.

La config web de Firebase viaja en el navegador: no es un secreto de servidor. No pegues claves de cuentas de servicio ni JSON de admin.

### Qué no cubre este MVP

Las reglas permiten leer y escribir cualquier ronda si se conoce (o se adivina) el código. El código es la llave de la reunión, igual que en la mesa. No hay login de admin aparte. No uses esto para datos sensibles.

Si Pages abre y ves el aviso de que falta Firebase, la config sigue con `PEGAR_...`.

## Cómo dirigir una ronda

1. El admin abre el sitio, entra a **Soy admin** y crea la ronda con un código fácil de dictar, por ejemplo `RATA2712`.
2. Elige cuántas personas pueden entrar (máximo 12) y escribe su nombre: el admin también juega, con controles y pulsador.
3. Dicta el código. Cada jugador entra con código y nombre. Nombres repetidos no se aceptan.
4. Cuando están listos, el admin habilita los pulsadores **ahora** o con un **timer** de 1 a 300 segundos. Con timer, cada celular muestra la cuenta regresiva.
5. El primero en pulsar gana. En su pantalla dice **PULSASTE PRIMERO**. En las demás, **QUÉ LÁSTIMA** y el nombre de quien pulsó primero.
6. En esa pantalla hay **Jugar de nuevo**. Si no lo tocan en 15 segundos, vuelven a la pantalla inicial.
7. Después de la respuesta, **Permitir pulsar de nuevo** deja a los mismos jugadores y espera otra habilitación.
8. **Reiniciar ronda** borra ganador y jugadores. Sirve para empezar de cero con el mismo código.

Si alguien recarga el celular, sigue en la ronda mientras no se haya reiniciado.

## Desarrollo

- `src/game.mjs`: reglas de la ronda (cupo, primer pulso, timer, reset).
- `src/backend/local.mjs` + `server/local-server.mjs`: modo local.
- `src/backend/firebase.mjs`: modo publicado, con transacciones para que gane un solo pulso.
- `public/config.js`: config de Firebase.

```bash
npm test
```
