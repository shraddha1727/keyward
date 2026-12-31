/** Tiny fetch wrapper shared by web + app. Configure once with configureApi(). */
import type { ErrorCode } from "./types";

export class ApiErr extends Error {
  constructor(public status: number, public code: ErrorCode, message: string, public body?: Record<string, unknown>) {
    super(message);
  }
}

let BASE = "";
let getToken: () => string | null = () => null;
let onUnauthorized: () => void = () => {};

export function configureApi(o: { base?: string; token: () => string | null; onUnauthorized: () => void }) {
  BASE = (o.base ?? "").replace(/\/$/, "");
  getToken = o.token;
  onUnauthorized = o.onUnauthorized;
}
export const apiBase = () => BASE;

export async function api<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const t = opts.auth === false ? null : getToken();
  if (t) headers.authorization = `Bearer ${t}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiErr(0, "server_error", "You're offline or the server can't be reached.");
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 401 && data.error === "unauthorized" && t) onUnauthorized();
    throw new ApiErr(res.status, (data.error as ErrorCode) ?? "server_error", (data.message as string) ?? "Something went wrong", data);
  }
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
