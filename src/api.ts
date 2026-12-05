export const API_BASE_URL = "https://dhruv-bot-backend.onrender.com";

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
  });
}

export const API_WEBSOCKET_URL = `${API_BASE_URL.replace(/^https/, "wss")}/ws`;
