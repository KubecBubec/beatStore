const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  status: number;
  payload?: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });
  if (!res.ok) {
    const raw = await res.text();
    let payload: unknown = raw;
    let message = `HTTP ${res.status}`;

    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = raw;
      }
    }

    if (typeof payload === "object" && payload && "error" in payload) {
      const errorMessage = (payload as { error?: unknown }).error;
      if (typeof errorMessage === "string" && errorMessage.trim()) {
        message = errorMessage;
      }
    } else if (typeof payload === "string" && payload.trim()) {
      message = payload.trim();
    }

    throw new ApiError(res.status, message, payload);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return {} as T;
  }

  return (await res.json()) as T;
}

export { API_URL };
