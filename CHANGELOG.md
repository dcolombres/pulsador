# Changelog

Todos los cambios importantes de Pulsador. El formato sigue un orden de lo más nuevo a lo más viejo.

## 2026-12-28 — Config web de Firebase

- `public/config.js` usa el proyecto `pulsador-1ab60` para que GitHub Pages pueda sincronizar las rondas.
- El workflow de Pages publica esa config y falla si todavía quedan placeholders.

## 2026-12-28 — Ayuda, changelog y estilo de trivia

- Pantalla de quien no ganó, en tres líneas: **QUÉ LÁSTIMA**, el nombre destacado de quien pulsó primero, y **PULSÓ PRIMERO**.
- Estilo más de trivia: colores, tipografía y botones más marcados, pensado para el celular.
- Botón **?** con instrucciones cortas para jugadores y para el admin.
- README en español más claro y este changelog.

## 2026-12-28 — Cuenta regresiva de resultado a 15 segundos

- El aviso de **Jugar de nuevo** arranca en 15 segundos, no en 16.
- Si nadie toca el botón, a los 15 segundos el jugador vuelve al inicio. El admin vuelve a su panel.

## 2026-12-28 — Resultado, timer y admin que también juega

- Quien pulsa primero ve **PULSASTE PRIMERO**.
- El resto veía el nombre de quien ganó; después se pasó al texto de tres líneas.
- En el resultado hay **Jugar de nuevo**. Si no se toca en 15 segundos, se vuelve al inicio.
- Con **Habilitar con timer**, cada celular muestra la cuenta regresiva.
- El admin entra con su nombre, administra la ronda y también tiene pulsador.
- Panel de admin más claro: estado, habilitar, después de la respuesta, cupo y jugadores.

## 2026-12-28 — MVP web

- Web en español para trivia presencial.
- Entrada con código de ronda y nombre. Máximo 12 jugadores.
- Un solo botón grande. El primero en pulsar gana.
- Admin: crear ronda, cupo, habilitar ahora o con timer, pulsar de nuevo y reiniciar.
- Modo local para probar sin Firebase.
- Preparado para GitHub Pages, con Firebase Realtime Database para el vivo.
