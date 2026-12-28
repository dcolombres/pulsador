import { createFirebaseBackend } from "./firebase.mjs";
import { createLocalBackend } from "./local.mjs";

function firebaseConfigured(firebase) {
  if (!firebase) return false;
  const values = [
    firebase.apiKey,
    firebase.databaseURL,
    firebase.projectId,
    firebase.appId,
  ];
  return values.every(
    (value) =>
      typeof value === "string" &&
      value.length > 0 &&
      !value.includes("PEGAR_"),
  );
}

function isLocalHost() {
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export function resolveBackend() {
  const params = new URLSearchParams(window.location.search);
  const forced = params.get("backend");
  const firebase = window.PULSADOR_CONFIG?.firebase;

  if (forced === "local" || (!firebaseConfigured(firebase) && isLocalHost())) {
    return {
      backend: createLocalBackend(),
      warning: firebaseConfigured(firebase)
        ? null
        : "Modo local de desarrollo: los celulares tienen que abrir esta misma computadora. Para GitHub Pages configurá Firebase.",
    };
  }

  if (firebaseConfigured(firebase)) {
    return { backend: createFirebaseBackend(firebase), warning: null };
  }

  return {
    backend: null,
    warning:
      "Falta configurar Firebase Realtime Database. Seguí el README para pegar la config web en public/config.js.",
  };
}
