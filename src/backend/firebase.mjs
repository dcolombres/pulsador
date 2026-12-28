import { initializeApp } from "firebase/app";
import {
  getDatabase,
  onValue,
  ref,
  runTransaction,
  get,
} from "firebase/database";
import {
  applyBuzz,
  applyBuzzAgain,
  applyEnableNow,
  applyJoin,
  applyReset,
  applySetMaxPlayers,
  applyTimer,
  createRoundRecord,
} from "../game.mjs";

function roundRef(db, code) {
  return ref(db, `rounds/${code}`);
}

function unwrap(snapshotValue) {
  if (!snapshotValue) return null;
  return {
    ...snapshotValue,
    players: snapshotValue.players ?? {},
    winner: snapshotValue.winner ?? null,
    enableAt: snapshotValue.enableAt ?? null,
    buzzersEnabled: Boolean(snapshotValue.buzzersEnabled),
  };
}

async function transact(db, code, mutator) {
  let failure = null;
  const result = await runTransaction(roundRef(db, code), (current) => {
    const applied = mutator(unwrap(current));
    if (!applied.ok) {
      failure = applied.error;
      return;
    }
    return applied.round;
  });
  const round = unwrap(result.snapshot.val());
  if (!result.committed) {
    const error = new Error(failure || "No se pudo actualizar la ronda. Probá de nuevo.");
    error.round = round;
    throw error;
  }
  return round;
}

export function createFirebaseBackend(config) {
  const app = initializeApp(config);
  const db = getDatabase(app);

  return {
    mode: "firebase",
    async getRound(code) {
      const snapshot = await get(roundRef(db, code));
      return unwrap(snapshot.val());
    },
    subscribe(code, onChange) {
      return onValue(roundRef(db, code), (snapshot) => {
        onChange(unwrap(snapshot.val()));
      });
    },
    async createRound(code, maxPlayers) {
      const record = createRoundRecord({ code, maxPlayers });
      const result = await runTransaction(roundRef(db, code), (current) => {
        if (current) return;
        return record;
      });
      if (!result.committed) {
        throw new Error("Ya existe una ronda con ese código.");
      }
      return unwrap(result.snapshot.val());
    },
    async join(code, playerId, name) {
      let failure = null;
      const result = await runTransaction(roundRef(db, code), (current) => {
        const applied = applyJoin(unwrap(current), { playerId, name });
        if (!applied.ok) {
          failure = applied.error;
          return;
        }
        return applied.round;
      });
      if (!result.committed) {
        throw new Error(failure || "No se pudo entrar a la ronda.");
      }
      return unwrap(result.snapshot.val());
    },
    async buzz(code, playerId) {
      let failure = null;
      const result = await runTransaction(roundRef(db, code), (current) => {
        const applied = applyBuzz(unwrap(current), { playerId });
        if (!applied.ok) {
          failure = applied.error;
          return;
        }
        return applied.round;
      });
      const round = unwrap(result.snapshot.val());
      if (!result.committed) {
        const error = new Error(failure || "No se pudo registrar el pulsado.");
        error.round = round;
        throw error;
      }
      return round;
    },
    enable(code) {
      return transact(db, code, (round) => applyEnableNow(round));
    },
    startTimer(code, seconds) {
      return transact(db, code, (round) => applyTimer(round, { seconds }));
    },
    buzzAgain(code) {
      return transact(db, code, (round) => applyBuzzAgain(round));
    },
    reset(code) {
      return transact(db, code, (round) => applyReset(round));
    },
    setMaxPlayers(code, maxPlayers) {
      return transact(db, code, (round) => applySetMaxPlayers(round, maxPlayers));
    },
  };
}
