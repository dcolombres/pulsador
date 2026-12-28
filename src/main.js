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
const RESULT_MS = 15000;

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
  adminName: "",
  timerSeconds: 5,
  now: Date.now(),
  resultKey: "",
  resultDeadline: 0,
  playAgainKey: "",
  helpOpen: false,
  helpTab: "player",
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

function winnerKey(round) {
  if (!round?.winner) return "";
  return `${round.code}:${round.winner.playerId}:${round.winner.buzzedAt}`;
}

function goHomeFromResult() {
  state.resultKey = "";
  state.resultDeadline = 0;
  state.playAgainKey = "";
  state.view = "home";
  state.error = "";
  state.notice = "";
  render();
}

function syncResultState() {
  const key = winnerKey(state.round);
  if (!key) {
    state.resultKey = "";
    state.resultDeadline = 0;
    return;
  }
  if (state.resultKey !== key) {
    state.resultKey = key;
    state.now = Date.now();
    state.resultDeadline = state.now + RESULT_MS;
    if (state.playAgainKey !== key) state.playAgainKey = "";
  }
  const showingResult =
    state.player &&
    (state.view === "player-game" || state.view === "admin-round") &&
    state.playAgainKey !== key;
  if (showingResult && Date.now() >= state.resultDeadline) {
    if (state.view === "admin-round") {
      state.playAgainKey = key;
    } else {
      goHomeFromResult();
    }
  }
}

function watch(code) {
  if (unsubscribe) unsubscribe();
  unsubscribe = null;
  if (!backend || !code) return;
  unsubscribe = backend.subscribe(code, (round) => {
    state.round = round;
    const playerView = state.view === "player-game" || state.view === "admin-round";
    if (state.player && playerView && !round) {
      savePlayer(null);
      if (state.view === "player-game") {
        state.view = "join";
        state.error = "La ronda ya no existe.";
      }
    }
    if (
      state.player &&
      round &&
      playerView &&
      !round.players?.[state.player.playerId]
    ) {
      savePlayer(null);
      if (state.view === "player-game") {
        state.view = "join";
        state.notice = "Saliste de la ronda porque se reinició.";
      } else {
        state.notice = "La ronda se reinició. Volvé a entrar con tu nombre para jugar.";
      }
    }
    syncResultState();
    render();
  });
}

function startTicker() {
  if (tickTimer) return;
  tickTimer = setInterval(() => {
    state.now = Date.now();
    syncResultState();
    if (
      state.round &&
      (state.view === "player-game" || state.view === "admin-round")
    ) {
      render();
    }
  }, 250);
}

function countdownSeconds(round) {
  if (!round?.enableAt || state.now >= round.enableAt || round.winner) return null;
  return Math.max(0, Math.ceil((round.enableAt - state.now) / 1000));
}

function resultSecondsLeft() {
  if (!state.resultDeadline) return 0;
  const left = Math.ceil((state.resultDeadline - Date.now()) / 1000);
  return Math.max(0, Math.min(15, left));
}

function phaseLabel(round) {
  const phase = roundPhase(round, state.now);
  if (phase === "locked") return `${round.winner.name} pulsó primero`;
  if (phase === "armed") return "Pulsadores habilitados";
  if (phase === "countdown") {
    return `Cuenta regresiva: ${countdownSeconds(round)}s`;
  }
  return "Esperando habilitación";
}

function phaseHelp(round) {
  const phase = roundPhase(round, state.now);
  if (phase === "locked") {
    return `${round.winner.name} pulsó primero. Después de la respuesta, permití pulsar de nuevo.`;
  }
  if (phase === "armed") return "Los jugadores ya pueden pulsar. El primero gana.";
  if (phase === "countdown") {
    return `Los pulsadores se habilitan en ${countdownSeconds(round)} segundos.`;
  }
  return "Los jugadores están en espera. Habilitá ahora o con timer.";
}

function renderResult({ won, winnerName, admin = false }) {
  const left = resultSecondsLeft();
  const headline = won
    ? `<h1>PULSASTE PRIMERO</h1>`
    : `<p class="result-line">QUÉ LÁSTIMA</p>
       <p class="winner-name">${escapeHtml(winnerName)}</p>
       <p class="result-line">PULSÓ PRIMERO</p>`;
  return `
    <div class="result ${won ? "win" : "lose"}">
      ${headline}
      <button class="btn btn-primary" data-action="play-again">Jugar de nuevo</button>
      <p class="muted">${
        admin
          ? `Si no tocás, seguís en el panel en ${left}s.`
          : `Si no tocás, volvés al inicio en ${left}s.`
      }</p>
    </div>
  `;
}

function renderBuzzer(round, player) {
  const enabled = buzzersAreEnabled(round, state.now);
  const countdown = countdownSeconds(round);
  const waitingNext = Boolean(round.winner);
  return `
    <div class="buzzer-top">
      <div>
        <div class="brand">${escapeHtml(player.name)}</div>
        <div class="muted">${escapeHtml(round.code)} · ${playerCount(round)}/${round.maxPlayers}</div>
      </div>
      <span class="status-pill">${escapeHtml(phaseLabel(round))}</span>
    </div>
    ${
      countdown !== null
        ? `<p class="countdown-banner">El pulsador se habilita en <strong>${countdown}</strong></p>`
        : ""
    }
    <div class="buzzer-wrap">
      <button class="buzzer" data-action="buzz" ${enabled && !waitingNext ? "" : "disabled"}>
        ${
          waitingNext
            ? "LISTO"
            : enabled
              ? "PULSAR"
              : countdown !== null
                ? `${countdown}`
                : "ESPERÁ"
        }
      </button>
    </div>
  `;
}

function renderHome() {
  const canContinue = Boolean(state.player);
  return `
    <main class="screen">
      <div class="brand">Trivia en vivo</div>
      <h1>Pulsador</h1>
      <p class="lead">Entrá con el código de la ronda y tu nombre. El primero en pulsar gana el derecho a responder.</p>
      ${warning ? `<p class="banner">${escapeHtml(warning)}</p>` : ""}
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      <div class="home-actions">
        ${
          canContinue
            ? `<button class="btn btn-ok" data-action="continue-round">Seguir como ${escapeHtml(state.player.name)}</button>`
            : ""
        }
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
  const key = winnerKey(round);
  if (winner && state.playAgainKey !== key) {
    const won = winner.playerId === player.playerId;
    return `
      <main class="screen buzzer-screen">
        ${renderResult({ won, winnerName: winner.name })}
      </main>
    `;
  }

  return `
    <main class="screen buzzer-screen">
      ${renderBuzzer(round, player)}
    </main>
  `;
}

function renderAdminGate() {
  return `
    <main class="screen admin">
      <button class="btn btn-ghost" data-action="go-home">Volver</button>
      <h1>Admin</h1>
      <p class="muted">Creá una ronda o abrí una existente. Si ponés tu nombre, también jugás.</p>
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
        <label>Tu nombre para jugar
          <input name="adminName" maxlength="24" value="${escapeHtml(state.adminName)}" placeholder="Diego" required />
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
        <label>Tu nombre para jugar
          <input name="adminName" maxlength="24" value="${escapeHtml(state.adminName)}" placeholder="Diego" required />
        </label>
        <button class="btn" type="submit">Administrar y jugar</button>
      </form>
    </main>
  `;
}

function renderAdminJoin() {
  return `
    <section class="card stack">
      <h2>Jugar también</h2>
      <p class="muted">Entrá con tu nombre para tener pulsador además de los controles.</p>
      <form class="stack" data-form="admin-join">
        <label>Tu nombre
          <input name="adminName" maxlength="24" value="${escapeHtml(state.adminName)}" required />
        </label>
        <button class="btn btn-primary" type="submit">Entrar a jugar</button>
      </form>
    </section>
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
  const phase = roundPhase(round, state.now);
  const adminPlayer =
    state.player && state.player.code === round.code
      ? round.players?.[state.player.playerId]
        ? state.player
        : null
      : null;
  const key = winnerKey(round);
  const showResult = Boolean(round.winner && adminPlayer && state.playAgainKey !== key);

  return `
    <main class="screen admin">
      <div class="row">
        <button class="btn btn-ghost" data-action="admin-leave">Salir</button>
        <span class="status-pill status-${escapeHtml(phase)}">${escapeHtml(phaseLabel(round))}</span>
      </div>
      <h1>Ronda ${escapeHtml(round.code)}</h1>
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      ${state.notice ? `<p class="ok">${escapeHtml(state.notice)}</p>` : ""}

      <section class="card stack state-card state-${escapeHtml(phase)}">
        <h2>Estado de la ronda</h2>
        <p class="state-title">${escapeHtml(phaseLabel(round))}</p>
        <p>${escapeHtml(phaseHelp(round))}</p>
        <p class="muted">${playerCount(round)} de ${round.maxPlayers} jugadores</p>
      </section>

      <section class="card stack">
        <h2>1. Habilitar pulsadores</h2>
        <p class="muted">Usalo cuando todos estén listos.</p>
        <button class="btn btn-primary" data-action="enable" ${round.winner || phase === "armed" ? "disabled" : ""}>Habilitar ahora</button>
        <form class="stack" data-form="timer">
          <label>Segundos de cuenta regresiva
            <input name="seconds" type="number" min="1" max="300" value="${escapeHtml(state.timerSeconds)}" />
          </label>
          <button class="btn btn-warn" type="submit" ${round.winner ? "disabled" : ""}>Habilitar con timer</button>
        </form>
      </section>

      <section class="card stack">
        <h2>2. Después de una respuesta</h2>
        <button class="btn btn-ok" data-action="buzz-again" ${round.winner ? "" : "disabled"}>Permitir pulsar de nuevo</button>
        <button class="btn" data-action="reset">Reiniciar ronda</button>
        <p class="muted">Reiniciar saca a todos. Tienen que volver a entrar con el mismo código.</p>
      </section>

      <section class="card stack">
        <h2>Cupo</h2>
        <form class="row" data-form="max-players">
          <input name="maxPlayers" type="number" min="1" max="12" value="${escapeHtml(round.maxPlayers)}" />
          <button class="btn" type="submit">Guardar máximo</button>
        </form>
      </section>

      ${
        adminPlayer
          ? `<section class="card stack admin-play">
              <h2>Tu pulsador</h2>
              ${
                showResult
                  ? renderResult({
                      won: round.winner.playerId === adminPlayer.playerId,
                      winnerName: round.winner.name,
                      admin: true,
                    })
                  : renderBuzzer(round, adminPlayer)
              }
            </section>`
          : renderAdminJoin()
      }

      <section class="card stack">
        <h2>Jugadores</h2>
        ${
          players.length
            ? `<ul class="player-list">${players
                .map((player) => {
                  const winner = round.winner?.playerId === player.id;
                  return `<li><span>${escapeHtml(player.name)}${
                    adminPlayer?.playerId === player.id ? " · vos" : ""
                  }</span>${winner ? "<strong>Pulsó primero</strong>" : ""}</li>`;
                })
                .join("")}</ul>`
            : `<p class="muted">Nadie entró todavía.</p>`
        }
      </section>
    </main>
  `;
}

function renderHelp() {
  const playerHelp = `
    <ol>
      <li>Tocá <strong>Soy jugador</strong>.</li>
      <li>Escribí el código de la ronda y tu nombre.</li>
      <li>Esperá. Si hay timer, vas a ver la cuenta regresiva.</li>
      <li>Cuando el botón diga <strong>PULSAR</strong>, tocalo lo más rápido que puedas.</li>
      <li>Si llegaste primero, ves <strong>PULSASTE PRIMERO</strong>.</li>
      <li>Si no, ves <strong>QUÉ LÁSTIMA</strong>, el nombre de quien ganó y <strong>PULSÓ PRIMERO</strong>.</li>
      <li>Tocá <strong>Jugar de nuevo</strong>. Si no lo hacés en 15 segundos, volvés al inicio.</li>
    </ol>
  `;
  const adminHelp = `
    <ol>
      <li>Tocá <strong>Soy admin</strong>.</li>
      <li>Creá la ronda con un código, el máximo de jugadores (hasta 12) y tu nombre: también jugás.</li>
      <li>Dictá el código. Cada persona entra con código y nombre.</li>
      <li>Cuando estén listos, tocá <strong>Habilitar ahora</strong> o <strong>Habilitar con timer</strong>.</li>
      <li>El primero en pulsar gana. Después de la respuesta, tocá <strong>Permitir pulsar de nuevo</strong>.</li>
      <li><strong>Reiniciar ronda</strong> saca a todos: tienen que volver a entrar.</li>
    </ol>
  `;
  return `
    <button class="help-fab" data-action="open-help" aria-label="Ayuda">?</button>
    ${
      state.helpOpen
        ? `<div class="help-backdrop" data-action="close-help"></div>
           <section class="help-sheet" role="dialog" aria-labelledby="help-title">
             <div class="row">
               <h2 id="help-title">Ayuda</h2>
               <button class="btn btn-ghost" data-action="close-help">Cerrar</button>
             </div>
             <div class="row help-tabs">
               <button class="btn ${state.helpTab === "player" ? "btn-primary" : ""}" data-action="help-player">Jugadores</button>
               <button class="btn ${state.helpTab === "admin" ? "btn-primary" : ""}" data-action="help-admin">Admin</button>
             </div>
             ${state.helpTab === "admin" ? adminHelp : playerHelp}
           </section>`
        : ""
    }
  `;
}

function render() {
  const app = document.getElementById("app");
  if (state.view === "join") app.innerHTML = renderJoin();
  else if (state.view === "player-game") app.innerHTML = renderPlayerGame();
  else if (state.view === "admin") app.innerHTML = renderAdminGate();
  else if (state.view === "admin-round") app.innerHTML = renderAdminRound();
  else app.innerHTML = renderHome();
  app.insertAdjacentHTML("beforeend", renderHelp());
}

async function joinAsPlayer(code, name) {
  const playerId =
    state.player?.code === code && state.player?.name === name
      ? state.player.playerId
      : newPlayerId();
  await backend.join(code, playerId, name);
  savePlayer({ code, playerId, name });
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
    await joinAsPlayer(code, name);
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
  const adminName = normalizeName(data.get("adminName"));
  state.adminCreateCode = code;
  state.adminMaxPlayers = maxPlayers;
  state.adminName = adminName;
  try {
    await backend.createRound(code, maxPlayers);
    saveAdmin(code);
    await joinAsPlayer(code, adminName);
    state.view = "admin-round";
    state.error = "";
    state.notice = "";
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
  const adminName = normalizeName(data.get("adminName"));
  state.adminName = adminName;
  try {
    const round = await backend.getRound(code);
    if (!round) {
      setError("No hay una ronda con ese código.");
      return;
    }
    saveAdmin(code);
    state.round = round;
    await joinAsPlayer(code, adminName);
    state.view = "admin-round";
    state.error = "";
    watch(code);
    startTicker();
    render();
  } catch (error) {
    setError(error.message);
  }
}

async function onAdminJoin(form) {
  const adminName = normalizeName(new FormData(form).get("adminName"));
  state.adminName = adminName;
  try {
    await joinAsPlayer(state.adminCode, adminName);
    state.error = "";
    state.notice = "Ya podés jugar y administrar.";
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
  if (action === "open-help") {
    state.helpOpen = true;
    state.helpTab = state.view === "admin" || state.view === "admin-round" ? "admin" : "player";
    render();
    return;
  }
  if (action === "close-help") {
    state.helpOpen = false;
    render();
    return;
  }
  if (action === "help-player") {
    state.helpTab = "player";
    render();
    return;
  }
  if (action === "help-admin") {
    state.helpTab = "admin";
    render();
    return;
  }
  if (action === "go-home") {
    state.view = "home";
    state.error = "";
    render();
  }
  if (action === "go-join") {
    state.view = "join";
    state.error = "";
    render();
  }
  if (action === "continue-round" && state.player) {
    state.view = state.adminCode === state.player.code ? "admin-round" : "player-game";
    state.error = "";
    watch(state.player.code);
    startTicker();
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
  if (action === "play-again") {
    state.playAgainKey = winnerKey(state.round);
    state.resultDeadline = 0;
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
  if (kind === "admin-join") await onAdminJoin(form);
  if (kind === "timer") {
    const seconds = new FormData(form).get("seconds");
    state.timerSeconds = seconds;
    await adminAction(
      () => backend.startTimer(state.adminCode, seconds),
      `Cuenta regresiva de ${seconds} segundos.`,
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

if (state.player && state.adminCode && state.player.code === state.adminCode) {
  state.view = "admin-round";
  watch(state.adminCode);
  startTicker();
} else if (state.player) {
  state.view = "player-game";
  watch(state.player.code);
  startTicker();
} else if (state.adminCode) {
  state.view = "admin-round";
  watch(state.adminCode);
  startTicker();
}

render();
