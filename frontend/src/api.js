async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail || detail;
    } catch {}
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const api = {
  login: (pid, email) =>
    request("/api/login", { method: "POST", body: JSON.stringify({ pid, email }) }),
  logout: () => request("/api/logout", { method: "POST" }),
  me: () => request("/api/me"),
  conversations: () => request("/api/conversations"),
  conversation: (id) => request(`/api/conversations/${id}`),
  deleteConversation: (id) => request(`/api/conversations/${id}`, { method: "DELETE" }),
  rateMessage: (messageId, payload) =>
    request(`/api/messages/${messageId}/rating`, { method: "POST", body: JSON.stringify(payload) }),
  setLanguage: (lang) =>
    request("/api/language", { method: "POST", body: JSON.stringify({ lang }) }),
  turnTelemetry: (turnId, payload) =>
    request(`/api/turns/${turnId}/telemetry`, { method: "POST", body: JSON.stringify(payload) }).catch(() => {}),
  turnTelemetryBeacon: (turnId, payload) => {
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      if (navigator.sendBeacon && navigator.sendBeacon(`/api/turns/${turnId}/telemetry`, blob)) return;
    } catch {}
    fetch(`/api/turns/${turnId}/telemetry`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  },
  // fire-and-forget: record a UI interaction for the study dataset
  event: (type, conversation_id = null, detail = null) =>
    request("/api/event", { method: "POST", body: JSON.stringify({ type, conversation_id, detail }) }).catch(() => {}),
};

// POST /api/chat and read the server-sent events: {cid, turn_id} {t} {error} {done, message_id, turn_id}
export async function streamChat(payload, onEvent) {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail || detail;
    } catch {}
    throw new Error(detail);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (chunk.startsWith("data: ")) onEvent(JSON.parse(chunk.slice(6)));
    }
  }
}
