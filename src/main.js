import "./styles.css";
import { resolveBackend } from "./backend/index.mjs";
import {
  buzzersAreEnabled,
  generateCode,
  isValidCode,
  newPlayerId,
  normalizeCode,
  normalizeName,
  playerCount,
  playerList,
  roundPhase,
} from "./game.mjs";

const PLAYER_KEY = "pulsador.player";
const ADMIN_KEY = "pulsador.admin";

const state = {
  view: "home",
  error: "",
  notice: "",
  round: null,
  player: loadJson(PLAYER_KEY),
  adminCode: sessionStorage.getItem(ADMIN_KEY) || "",
  joinCode: "",
  joinName: "",
  adminCreateCode: "RATA2712",
  adminMaxPlayers: 12,
  timerSeconds: 5,
  now: Date.now(),
};

const { backend, warning } = resolveBackend();
let unsubscribe = null;
let tickTimer = null;

function loadJson(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

function savePlayer(player) {
  state.player = player;
  if (player) sessionStorage.setItem(PLAYER_KEY, JSON.stringify(player));
  else sessionStorage.removeItem(PLAYER_KEY);
}

function saveAdmin(code) {
  state.adminCode = code;
  if (code) sessionStorage.setItem(ADMIN_KEY, code);
  else sessionStorage.removeItem(ADMIN_KEY);
}

function setError(message) {
  state.error = message || "";
  render();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function watch(code) {
  if (unsubscribe) unsubscribe();
  unsubscribe = null;
  if (!backend || !code) return;
  unsubscribe = backend.subscribe(code, (round) => {
    state.round = round;
    if (state.player && state.view.startsWith("player") && !round) {
      savePlayer(null);
      state.view = "join";
      state.error = "La ronda ya no existe.";
    }
    if (
      state.player &&
      round &&
      state.view.startsWith("player") &&
      !round.players?.[state.player.playerId]
    ) {
      savePlayer(null);
      state.view = "join";
      state.notice = "Saliste de la ronda porque se reinició.";
    }
    render();
  });
}

function startTicker() {
  if (tickTimer) return;
  tickTimer = setInterval(() => {
    state.now = Date.now();
    if (state.round && (state.view === "player-game" || state.view === "admin-round")) {
      render();
    }
  }, 250);
}

function phaseLabel(round) {
  const phase = roundPhase(round, state.now);
  if (phase === "locked") return `Ganó ${round.winner.name}`;
  if (phase === "armed") return "Pulsadores habilitados";
  if (phase === "countdown") {
    const left = Math.max(0, Math.ceil((round.enableAt - state.now) / 1000));
    return `Se habilitan en ${left}s`;
  }
  return "Esperando habilitación";
}

function renderHome() {
  return `
    <main class="screen">
      <div class="brand">Trivia en vivo</div>
      <h1>Pulsador</h1>
      <p class="lead">Entrá con el código de la ronda y tu nombre. El primero en pulsar gana el derecho a responder.</p>
      ${warning ? `<p class="banner">${escapeHtml(warning)}</p>` : ""}
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      <div class="home-actions">
        <button class="btn btn-primary" data-action="go-join" ${backend ? "" : "disabled"}>Soy jugador</button>
        <button class="btn" data-action="go-admin" ${backend ? "" : "disabled"}>Soy admin</button>
      </div>
    </main>
  `;
}

function renderJoin() {
  return `
    <main class="screen">
      <button class="btn btn-ghost" data-action="go-home">Volver</button>
      <h1>Entrar a la ronda</h1>
      <p class="muted">Pedile el código a quien dirige la trivia.</p>
      ${state.notice ? `<p class="ok">${escapeHtml(state.notice)}</p>` : ""}
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      <form class="card stack" data-form="join">
        <label>Código
          <input name="code" maxlength="16" autocomplete="off" autocapitalize="characters" value="${escapeHtml(state.joinCode)}" placeholder="RATA2712" required />
        </label>
        <label>Tu nombre
          <input name="name" maxlength="24" autocomplete="nickname" value="${escapeHtml(state.joinName)}" placeholder="Ana" required />
        </label>
        <button class="btn btn-primary" type="submit">Entrar</button>
      </form>
    </main>
  `;
}

function renderPlayerGame() {
  const round = state.round;
  const player = state.player;
  if (!round || !player) {
    return renderJoin();
  }
  const winner = round.winner;
  if (winner) {
    const won = winner.playerId === player.playerId;
    return `
      <main class="screen buzzer-screen">
        <div class="result ${won ? "win" : "lose"}">
          <div class="brand">${escapeHtml(round.code)}</div>
          <h1>${won ? "¡Ganaste!" : "Ya pulsaron"}</h1>
          <p class="lead">${
            won
              ? "Fuiste el primero. Respondé ahora."
              : `Ganó <strong>${escapeHtml(winner.name)}</strong>.`
          }</p>
        </div>
      </main>
    `;
  }

  const enabled = buzzersAreEnabled(round, state.now);
  const countdown =
    round.enableAt && state.now < round.enableAt
      ? Math.max(0, Math.ceil((round.enableAt - state.now) / 1000))
      : null;

  return `
    <main class="screen buzzer-screen">
      <div class="buzzer-top">
        <div>
          <div class="brand">${escapeHtml(player.name)}</div>
          <div class="muted">${escapeHtml(round.code)} · ${playerCount(round)}/${round.maxPlayers}</div>
        </div>
        <span class="status-pill">${escapeHtml(phaseLabel(round))}</span>
      </div>
      <div class="buzzer-wrap">
        <button class="buzzer" data-action="buzz" ${enabled ? "" : "disabled"}>
          ${enabled ? "PULSAR" : countdown !== null ? `${countdown}` : "ESPERÁ"}
        </button>
      </div>
    </main>
  `;
}

function renderAdminGate() {
  return `
    <main class="screen admin">
      <button class="btn btn-ghost" data-action="go-home">Volver</button>
      <h1>Admin</h1>
      <p class="muted">Creá una ronda o abrí una existente con su código.</p>
      ${warning ? `<p class="banner">${escapeHtml(warning)}</p>` : ""}
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      <form class="card stack" data-form="create-round">
        <h2>Nueva ronda</h2>
        <label>Código
          <input name="code" maxlength="16" value="${escapeHtml(state.adminCreateCode)}" required />
        </label>
        <label>Máximo de jugadores (1 a 12)
          <input name="maxPlayers" type="number" min="1" max="12" value="${escapeHtml(state.adminMaxPlayers)}" required />
        </label>
        <div class="row">
          <button class="btn btn-ghost" type="button" data-action="random-code">Código al azar</button>
          <button class="btn btn-primary" type="submit">Crear ronda</button>
        </div>
      </form>
      <form class="card stack" data-form="open-round">
        <h2>Abrir ronda existente</h2>
        <label>Código
          <input name="code" maxlength="16" placeholder="RATA2712" required />
        </label>
        <button class="btn" type="submit">Administrar</button>
      </form>
    </main>
  `;
}

function renderAdminRound() {
  const round = state.round;
  if (!round) {
    return `
      <main class="screen admin">
        <button class="btn btn-ghost" data-action="admin-leave">Volver</button>
        <h1>Admin</h1>
        <p class="error">No hay una ronda con el código ${escapeHtml(state.adminCode)}.</p>
      </main>
    `;
  }
  const players = playerList(round).sort((a, b) => a.joinedAt - b.joinedAt);
  return `
    <main class="screen admin">
      <div class="row">
        <button class="btn btn-ghost" data-action="admin-leave">Salir</button>
        <span class="status-pill">${escapeHtml(phaseLabel(round))}</span>
      </div>
      <h1>Ronda ${escapeHtml(round.code)}</h1>
      <p class="muted">${playerCount(round)} de ${round.maxPlayers} jugadores</p>
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      ${state.notice ? `<p class="ok">${escapeHtml(state.notice)}</p>` : ""}
      <section class="card stack">
        <h2>Estado</h2>
        <p>${
          round.winner
            ? `Ganó <strong>${escapeHtml(round.winner.name)}</strong>.`
            : "Todavía no pulsó nadie."
        }</p>
        <div class="admin-grid">
          <button class="btn btn-primary" data-action="enable" ${round.winner ? "disabled" : ""}>Habilitar ahora</button>
          <form class="row" data-form="timer">
            <input name="seconds" type="number" min="1" max="300" value="${escapeHtml(state.timerSeconds)}" />
            <button class="btn btn-warn" type="submit" ${round.winner ? "disabled" : ""}>Habilitar con timer</button>
          </form>
          <button class="btn btn-ok" data-action="buzz-again">Permitir pulsar de nuevo</button>
          <button class="btn" data-action="reset">Reiniciar ronda</button>
        </div>
      </section>
      <section class="card stack">
        <h2>Cupo</h2>
        <form class="row" data-form="max-players">
          <input name="maxPlayers" type="number" min="1" max="12" value="${escapeHtml(round.maxPlayers)}" />
          <button class="btn" type="submit">Guardar máximo</button>
        </form>
      </section>
      <section class="card stack">
        <h2>Jugadores</h2>
        ${
          players.length
            ? `<ul class="player-list">${players
                .map((player) => `<li><span>${escapeHtml(player.name)}</span></li>`)
                .join("")}</ul>`
            : `<p class="muted">Nadie entró todavía.</p>`
        }
      </section>
    </main>
  `;
}

function render() {
  const app = document.getElementById("app");
  if (state.view === "join") app.innerHTML = renderJoin();
  else if (state.view === "player-game") app.innerHTML = renderPlayerGame();
  else if (state.view === "admin") app.innerHTML = renderAdminGate();
  else if (state.view === "admin-round") app.innerHTML = renderAdminRound();
  else app.innerHTML = renderHome();
}

async function onJoin(form) {
  const data = new FormData(form);
  const code = normalizeCode(data.get("code"));
  const name = normalizeName(data.get("name"));
  state.joinCode = code;
  state.joinName = name;
  if (!isValidCode(code)) {
    setError("El código debe tener entre 4 y 16 letras o números.");
    return;
  }
  try {
    const playerId = state.player?.code === code ? state.player.playerId : newPlayerId();
    await backend.join(code, playerId, name);
    savePlayer({ code, playerId, name });
    state.view = "player-game";
    state.error = "";
    state.notice = "";
    watch(code);
    startTicker();
    render();
  } catch (error) {
    setError(error.message);
  }
}

async function onCreateRound(form) {
  const data = new FormData(form);
  const code = normalizeCode(data.get("code"));
  const maxPlayers = data.get("maxPlayers");
  state.adminCreateCode = code;
  state.adminMaxPlayers = maxPlayers;
  try {
    await backend.createRound(code, maxPlayers);
    saveAdmin(code);
    state.view = "admin-round";
    state.error = "";
    watch(code);
    startTicker();
    render();
  } catch (error) {
    setError(error.message);
  }
}

async function onOpenRound(form) {
  const data = new FormData(form);
  const code = normalizeCode(data.get("code"));
  try {
    const round = await backend.getRound(code);
    if (!round) {
      setError("No hay una ronda con ese código.");
      return;
    }
    saveAdmin(code);
    state.round = round;
    state.view = "admin-round";
    state.error = "";
    watch(code);
    startTicker();
    render();
  } catch (error) {
    setError(error.message);
  }
}

async function adminAction(fn, notice) {
  try {
    await fn();
    state.error = "";
    state.notice = notice || "";
    render();
  } catch (error) {
    state.notice = "";
    setError(error.message);
  }
}

document.getElementById("app").addEventListener("click", async (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "go-home") {
    state.view = "home";
    state.error = "";
    render();
  }
  if (action === "go-join") {
    state.view = state.player ? "player-game" : "join";
    state.error = "";
    if (state.player) {
      watch(state.player.code);
      startTicker();
    }
    render();
  }
  if (action === "go-admin") {
    state.view = state.adminCode ? "admin-round" : "admin";
    state.error = "";
    if (state.adminCode) {
      watch(state.adminCode);
      startTicker();
    }
    render();
  }
  if (action === "admin-leave") {
    saveAdmin("");
    state.round = null;
    state.view = "admin";
    if (unsubscribe) unsubscribe();
    render();
  }
  if (action === "random-code") {
    state.adminCreateCode = generateCode();
    render();
  }
  if (action === "buzz" && state.player) {
    try {
      if (navigator.vibrate) navigator.vibrate(40);
      await backend.buzz(state.player.code, state.player.playerId);
    } catch (error) {
      if (error.round) state.round = error.round;
      else setError(error.message);
      render();
    }
  }
  if (action === "enable") {
    await adminAction(() => backend.enable(state.adminCode), "Pulsadores habilitados.");
  }
  if (action === "buzz-again") {
    await adminAction(
      () => backend.buzzAgain(state.adminCode),
      "Los jugadores pueden volver a pulsar cuando habilites.",
    );
  }
  if (action === "reset") {
    const confirmed = window.confirm(
      "¿Reiniciar la ronda? Se borra el ganador y todos los jugadores tienen que volver a entrar.",
    );
    if (!confirmed) return;
    await adminAction(() => backend.reset(state.adminCode), "Ronda reiniciada.");
  }
});

document.getElementById("app").addEventListener("submit", async (event) => {
  const form = event.target.closest("form");
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.form;
  if (kind === "join") await onJoin(form);
  if (kind === "create-round") await onCreateRound(form);
  if (kind === "open-round") await onOpenRound(form);
  if (kind === "timer") {
    const seconds = new FormData(form).get("seconds");
    state.timerSeconds = seconds;
    await adminAction(
      () => backend.startTimer(state.adminCode, seconds),
      `Los pulsadores se habilitan en ${seconds} segundos.`,
    );
  }
  if (kind === "max-players") {
    const maxPlayers = new FormData(form).get("maxPlayers");
    await adminAction(
      () => backend.setMaxPlayers(state.adminCode, maxPlayers),
      "Máximo actualizado.",
    );
  }
});

if (state.player) {
  state.view = "player-game";
  watch(state.player.code);
  startTicker();
} else if (state.adminCode) {
  state.view = "admin-round";
  watch(state.adminCode);
  startTicker();
}

render();
