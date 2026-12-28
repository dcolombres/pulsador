export const MAX_PLAYERS_CAP = 12;
export const MIN_CODE_LENGTH = 4;
export const MAX_CODE_LENGTH = 16;
export const MAX_NAME_LENGTH = 24;

export function normalizeCode(raw) {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function isValidCode(code) {
  return (
    typeof code === "string" &&
    code.length >= MIN_CODE_LENGTH &&
    code.length <= MAX_CODE_LENGTH &&
    /^[A-Z0-9]+$/.test(code)
  );
}

export function normalizeName(raw) {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_NAME_LENGTH);
}

export function isValidName(name) {
  return typeof name === "string" && name.length >= 1 && name.length <= MAX_NAME_LENGTH;
}

export function clampMaxPlayers(value) {
  const n = Number.parseInt(String(value), 10);
  if (!Number.isFinite(n)) return MAX_PLAYERS_CAP;
  return Math.min(MAX_PLAYERS_CAP, Math.max(1, n));
}

export function playerList(round) {
  const players = round?.players ?? {};
  return Object.entries(players).map(([id, player]) => ({
    id,
    name: player.name,
    joinedAt: player.joinedAt ?? 0,
  }));
}

export function playerCount(round) {
  return playerList(round).length;
}

export function findPlayerByName(round, name) {
  const needle = normalizeName(name).toLocaleLowerCase("es");
  return playerList(round).find(
    (player) => player.name.toLocaleLowerCase("es") === needle,
  );
}

export function buzzersAreEnabled(round, now = Date.now()) {
  if (!round || round.winner) return false;
  if (round.buzzersEnabled) return true;
  return Boolean(round.enableAt && now >= round.enableAt);
}

export function roundPhase(round, now = Date.now()) {
  if (!round) return "missing";
  if (round.winner) return "locked";
  if (buzzersAreEnabled(round, now)) return "armed";
  if (round.enableAt && now < round.enableAt) return "countdown";
  return "waiting";
}

export function createRoundRecord({ code, maxPlayers, now = Date.now() }) {
  const normalized = normalizeCode(code);
  if (!isValidCode(normalized)) {
    throw new Error("El código debe tener entre 4 y 16 letras o números.");
  }
  return {
    code: normalized,
    maxPlayers: clampMaxPlayers(maxPlayers),
    createdAt: now,
    buzzersEnabled: false,
    enableAt: null,
    winner: null,
    players: {},
  };
}

export function applyJoin(round, { playerId, name, now = Date.now() }) {
  if (!round) {
    return { ok: false, error: "No hay una ronda con ese código." };
  }
  const cleanName = normalizeName(name);
  if (!isValidName(cleanName)) {
    return { ok: false, error: "Escribí un nombre de hasta 24 caracteres." };
  }
  if (!playerId) {
    return { ok: false, error: "Falta el identificador del jugador." };
  }
  if (round.players?.[playerId]) {
    return { ok: true, round, rejoined: true };
  }
  if (findPlayerByName(round, cleanName)) {
    return { ok: false, error: "Ese nombre ya está en la ronda." };
  }
  if (playerCount(round) >= round.maxPlayers) {
    return {
      ok: false,
      error: `La ronda ya tiene el máximo de ${round.maxPlayers} jugadores.`,
    };
  }
  const next = structuredClone(round);
  next.players = next.players ?? {};
  next.players[playerId] = { name: cleanName, joinedAt: now };
  return { ok: true, round: next, rejoined: false };
}

export function applyBuzz(round, { playerId, now = Date.now() }) {
  if (!round) {
    return { ok: false, error: "La ronda no existe." };
  }
  const player = round.players?.[playerId];
  if (!player) {
    return { ok: false, error: "No estás en esta ronda." };
  }
  if (round.winner) {
    return { ok: false, error: "Ya hay un ganador.", round, alreadyWon: true };
  }
  if (!buzzersAreEnabled(round, now)) {
    return { ok: false, error: "El pulsador todavía no está habilitado." };
  }
  const next = structuredClone(round);
  next.buzzersEnabled = false;
  next.enableAt = null;
  next.winner = {
    playerId,
    name: player.name,
    buzzedAt: now,
  };
  return { ok: true, round: next };
}

export function applyEnableNow(round) {
  if (!round) return { ok: false, error: "La ronda no existe." };
  if (round.winner) {
    return { ok: false, error: "Primero permití pulsar de nuevo o reiniciá la ronda." };
  }
  const next = structuredClone(round);
  next.buzzersEnabled = true;
  next.enableAt = null;
  return { ok: true, round: next };
}

export function applyTimer(round, { seconds, now = Date.now() }) {
  if (!round) return { ok: false, error: "La ronda no existe." };
  if (round.winner) {
    return { ok: false, error: "Primero permití pulsar de nuevo o reiniciá la ronda." };
  }
  const n = Number.parseInt(String(seconds), 10);
  if (!Number.isFinite(n) || n < 1 || n > 300) {
    return { ok: false, error: "El temporizador debe ser entre 1 y 300 segundos." };
  }
  const next = structuredClone(round);
  next.buzzersEnabled = false;
  next.enableAt = now + n * 1000;
  return { ok: true, round: next };
}

export function applyBuzzAgain(round) {
  if (!round) return { ok: false, error: "La ronda no existe." };
  const next = structuredClone(round);
  next.winner = null;
  next.buzzersEnabled = false;
  next.enableAt = null;
  return { ok: true, round: next };
}

export function applyReset(round, { now = Date.now() } = {}) {
  if (!round) return { ok: false, error: "La ronda no existe." };
  const next = createRoundRecord({
    code: round.code,
    maxPlayers: round.maxPlayers,
    now,
  });
  next.createdAt = round.createdAt ?? now;
  return { ok: true, round: next };
}

export function applySetMaxPlayers(round, maxPlayers) {
  if (!round) return { ok: false, error: "La ronda no existe." };
  const nextMax = clampMaxPlayers(maxPlayers);
  if (playerCount(round) > nextMax) {
    return {
      ok: false,
      error: `Ya hay ${playerCount(round)} jugadores. No se puede bajar el máximo a ${nextMax}.`,
    };
  }
  const next = structuredClone(round);
  next.maxPlayers = nextMax;
  return { ok: true, round: next };
}

export function generateCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function newPlayerId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
