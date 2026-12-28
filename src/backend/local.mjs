function apiBase() {
  return "";
}

async function post(path, body) {
  const response = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    const error = new Error(data.error || "No se pudo completar la acción.");
    error.round = data.round ?? null;
    throw error;
  }
  return data;
}

export function createLocalBackend() {
  return {
    mode: "local",
    async getRound(code) {
      const response = await fetch(`/api/rounds/${encodeURIComponent(code)}`);
      const data = await response.json();
      return data.round ?? null;
    },
    subscribe(code, onChange) {
      const source = new EventSource(`/api/rounds/${encodeURIComponent(code)}/events`);
      source.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          onChange(data.round ?? null);
        } catch {
          // ignore malformed events
        }
      };
      source.onerror = () => {
        // EventSource reconnects automatically
      };
      return () => source.close();
    },
    async createRound(code, maxPlayers) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/create`, { maxPlayers });
      return data.round;
    },
    async join(code, playerId, name) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/join`, { playerId, name });
      return data.round;
    },
    async buzz(code, playerId) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/buzz`, { playerId });
      return data.round;
    },
    async enable(code) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/enable`, {});
      return data.round;
    },
    async startTimer(code, seconds) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/timer`, { seconds });
      return data.round;
    },
    async buzzAgain(code) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/buzz-again`, {});
      return data.round;
    },
    async reset(code) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/reset`, {});
      return data.round;
    },
    async setMaxPlayers(code, maxPlayers) {
      const data = await post(`/api/rounds/${encodeURIComponent(code)}/max-players`, { maxPlayers });
      return data.round;
    },
  };
}
