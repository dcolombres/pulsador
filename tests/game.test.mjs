import test from "node:test";
import assert from "node:assert/strict";
import {
  applyBuzz,
  applyBuzzAgain,
  applyEnableNow,
  applyJoin,
  applyReset,
  applySetMaxPlayers,
  applyTimer,
  buzzersAreEnabled,
  createRoundRecord,
  normalizeCode,
  playerCount,
} from "../src/game.mjs";

test("normaliza el código de ronda", () => {
  assert.equal(normalizeCode(" rata-2712 "), "RATA2712");
});

test("el primero en pulsar gana y el resto queda bloqueado", () => {
  let round = createRoundRecord({ code: "RATA2712", maxPlayers: 12, now: 1 });
  round = applyJoin(round, { playerId: "a", name: "Ana", now: 2 }).round;
  round = applyJoin(round, { playerId: "b", name: "Beto", now: 3 }).round;
  round = applyEnableNow(round).round;

  const first = applyBuzz(round, { playerId: "b", now: 10 });
  assert.equal(first.ok, true);
  assert.equal(first.round.winner.name, "Beto");

  const second = applyBuzz(first.round, { playerId: "a", now: 11 });
  assert.equal(second.ok, false);
  assert.equal(second.alreadyWon, true);
});

test("no deja entrar más jugadores que el máximo, con tope 12", () => {
  let round = createRoundRecord({ code: "RATA2712", maxPlayers: 12, now: 1 });
  for (let i = 0; i < 12; i += 1) {
    const joined = applyJoin(round, { playerId: `p${i}`, name: `Jugador ${i}`, now: i + 2 });
    assert.equal(joined.ok, true);
    round = joined.round;
  }
  assert.equal(playerCount(round), 12);
  const extra = applyJoin(round, { playerId: "p12", name: "Sobra", now: 20 });
  assert.equal(extra.ok, false);
});

test("el timer habilita al vencer y buzz-again limpia el ganador", () => {
  let round = createRoundRecord({ code: "RATA2712", maxPlayers: 4, now: 1000 });
  round = applyJoin(round, { playerId: "a", name: "Ana", now: 1001 }).round;
  round = applyTimer(round, { seconds: 5, now: 2000 }).round;
  assert.equal(buzzersAreEnabled(round, 4000), false);
  assert.equal(buzzersAreEnabled(round, 7000), true);
  round = applyBuzz(round, { playerId: "a", now: 7001 }).round;
  round = applyBuzzAgain(round).round;
  assert.equal(round.winner, null);
  assert.equal(buzzersAreEnabled(round, 8000), false);
});

test("reset saca a los jugadores y conserva código y cupo", () => {
  let round = createRoundRecord({ code: "RATA2712", maxPlayers: 8, now: 1 });
  round = applyJoin(round, { playerId: "a", name: "Ana", now: 2 }).round;
  round = applyReset(round, { now: 9 }).round;
  assert.equal(round.code, "RATA2712");
  assert.equal(round.maxPlayers, 8);
  assert.equal(playerCount(round), 0);
  assert.equal(round.winner, null);
});

test("no permite bajar el máximo por debajo de los jugadores actuales", () => {
  let round = createRoundRecord({ code: "RATA2712", maxPlayers: 12, now: 1 });
  round = applyJoin(round, { playerId: "a", name: "Ana", now: 2 }).round;
  round = applyJoin(round, { playerId: "b", name: "Beto", now: 3 }).round;
  const lowered = applySetMaxPlayers(round, 1);
  assert.equal(lowered.ok, false);
});
