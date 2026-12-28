import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyBuzz,
  applyBuzzAgain,
  applyEnableNow,
  applyJoin,
  applyReset,
  applySetMaxPlayers,
  applyTimer,
  createRoundRecord,
  isValidCode,
  normalizeCode,
} from "../src/game.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number.parseInt(process.env.PULSADOR_PORT ?? "8787", 10);
const serveDist = process.argv.includes("--serve-dist");

/** @type {Map<string, object>} */
const rounds = new Map();
/** @type {Map<string, Set<http.ServerResponse>>} */
const listeners = new Map();
/** @type {Map<string, Promise<void>>} */
const locks = new Map();

function withLock(code, fn) {
  const prev = locks.get(code) ?? Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  locks.set(
    code,
    prev.then(() => next),
  );
  return prev.then(fn).finally(() => {
    release();
    if (locks.get(code) === next) locks.delete(code);
  });
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function publicRound(round) {
  return round ? structuredClone(round) : null;
}

function notify(code) {
  const set = listeners.get(code);
  if (!set) return;
  const payload = `data: ${JSON.stringify({ round: publicRound(rounds.get(code) ?? null) })}\n\n`;
  for (const res of set) {
    res.write(payload);
  }
}

function mime(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  if (filePath.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function serveStatic(req, res) {
  const dist = path.join(ROOT, "dist");
  const url = new URL(req.url ?? "/", "http://localhost");
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const filePath = path.normalize(path.join(dist, rel));
  if (!filePath.startsWith(dist)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      fs.readFile(path.join(dist, "index.html"), (fallbackErr, fallback) => {
        if (fallbackErr) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fallback);
      });
      return;
    }
    res.writeHead(200, { "Content-Type": mime(filePath) });
    res.end(data);
  });
}

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true, mode: "local" });
    return;
  }

  const eventsMatch = url.pathname.match(/^\/api\/rounds\/([^/]+)\/events$/);
  if (eventsMatch && req.method === "GET") {
    const code = normalizeCode(eventsMatch[1]);
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });
    res.write(`data: ${JSON.stringify({ round: publicRound(rounds.get(code) ?? null) })}\n\n`);
    if (!listeners.has(code)) listeners.set(code, new Set());
    listeners.get(code).add(res);
    req.on("close", () => {
      listeners.get(code)?.delete(res);
    });
    return;
  }

  const roundMatch = url.pathname.match(/^\/api\/rounds\/([^/]+)(?:\/([^/]+))?$/);
  if (!roundMatch) {
    sendJson(res, 404, { ok: false, error: "Ruta no encontrada." });
    return;
  }

  const code = normalizeCode(roundMatch[1]);
  const action = roundMatch[2] ?? "";

  if (!isValidCode(code)) {
    sendJson(res, 400, { ok: false, error: "Código inválido." });
    return;
  }

  if (req.method === "GET" && !action) {
    sendJson(res, 200, { ok: true, round: publicRound(rounds.get(code) ?? null) });
    return;
  }

  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "Método no permitido." });
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 400, { ok: false, error: "JSON inválido." });
    return;
  }

  const result = await withLock(code, async () => {
    const current = rounds.get(code) ?? null;

    if (action === "create") {
      if (current) {
        return { status: 409, body: { ok: false, error: "Ya existe una ronda con ese código.", round: publicRound(current) } };
      }
      try {
        const round = createRoundRecord({
          code,
          maxPlayers: body.maxPlayers,
        });
        rounds.set(code, round);
        notify(code);
        return { status: 200, body: { ok: true, round: publicRound(round) } };
      } catch (error) {
        return { status: 400, body: { ok: false, error: error.message } };
      }
    }

    if (action === "join") {
      const applied = applyJoin(current, {
        playerId: body.playerId,
        name: body.name,
      });
      if (!applied.ok) return { status: 400, body: applied };
      rounds.set(code, applied.round);
      notify(code);
      return { status: 200, body: { ok: true, round: publicRound(applied.round), rejoined: applied.rejoined } };
    }

    if (action === "buzz") {
      const applied = applyBuzz(current, { playerId: body.playerId });
      if (!applied.ok) {
        return {
          status: applied.alreadyWon ? 409 : 400,
          body: { ...applied, round: publicRound(applied.round ?? current) },
        };
      }
      rounds.set(code, applied.round);
      notify(code);
      return { status: 200, body: { ok: true, round: publicRound(applied.round) } };
    }

    const adminActions = {
      enable: () => applyEnableNow(current),
      timer: () => applyTimer(current, { seconds: body.seconds }),
      "buzz-again": () => applyBuzzAgain(current),
      reset: () => applyReset(current),
      "max-players": () => applySetMaxPlayers(current, body.maxPlayers),
    };

    if (adminActions[action]) {
      const applied = adminActions[action]();
      if (!applied.ok) return { status: 400, body: applied };
      rounds.set(code, applied.round);
      notify(code);
      return { status: 200, body: { ok: true, round: publicRound(applied.round) } };
    }

    return { status: 404, body: { ok: false, error: "Acción no encontrada." } };
  });

  sendJson(res, result.status, result.body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    if (serveDist) {
      serveStatic(req, res);
      return;
    }
    sendJson(res, 404, { ok: false, error: "Usá Vite en desarrollo o --serve-dist." });
  } catch (error) {
    sendJson(res, 500, { ok: false, error: error.message ?? "Error interno." });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Pulsador local en http://127.0.0.1:${PORT}`);
});
