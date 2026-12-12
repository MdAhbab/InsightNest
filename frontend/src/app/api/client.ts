// Fetch-based API client for InsightNest (Dual Mode: Live Spring Boot Backend + Static Browser Atlas)
// Base URL from VITE_API_URL env var (default: http://localhost:8080/api/v1)

import { PROTOTYPE_MODE, PROTOTYPE_AUTH_KEY, prototypeRequest, prototypeDocumentUrl } from "./prototype";
import { STATIC_AUTH_KEY } from "../static/types";

const RAW_API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "")
  .trim()
  .replace(/\/+$/, "");
const RAW_STATIC_FLAG = ((import.meta.env.VITE_STATIC_MODE as string | undefined) ?? "")
  .trim()
  .toLowerCase();

function isLocalHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

function isLocalApiUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);
}

export const IS_STATIC_MODE: boolean =
  !PROTOTYPE_MODE &&
  (RAW_STATIC_FLAG === "true" ||
    (RAW_STATIC_FLAG !== "false" &&
      !isLocalHost() &&
      (RAW_API_URL.length === 0 || isLocalApiUrl(RAW_API_URL))));

export const API_BASE_URL = RAW_API_URL || "http://localhost:8080/api/v1";

export const AUTH_KEY = PROTOTYPE_MODE
  ? PROTOTYPE_AUTH_KEY
  : IS_STATIC_MODE
    ? STATIC_AUTH_KEY
    : "insightnest.auth.v2";

let staticRouterPromise: Promise<typeof import("../static/router")> | null = null;
function loadStaticRouter() {
  return (staticRouterPromise ??= import("../static/router"));
}

/** Normalized error thrown by all API calls */
export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** Shape stored in localStorage */
export interface StoredAuth {
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    fullName: string;
    email: string;
    roles: string[];
    representedUniversityId?: number | null;
    representedUniversityName?: string | null;
  };
}

function loadAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    // Shape validation (bug 10)
    if (
      parsed &&
      typeof parsed === "object" &&
      "accessToken" in parsed &&
      "refreshToken" in parsed &&
      "user" in parsed &&
      typeof (parsed as StoredAuth).accessToken === "string" &&
      typeof (parsed as StoredAuth).refreshToken === "string" &&
      typeof (parsed as StoredAuth).user === "object" &&
      (parsed as StoredAuth).user !== null &&
      typeof (parsed as StoredAuth).user.id === "number" &&
      typeof (parsed as StoredAuth).user.fullName === "string" &&
      typeof (parsed as StoredAuth).user.email === "string" &&
      Array.isArray((parsed as StoredAuth).user.roles)
    ) {
      return parsed as StoredAuth;
    }
    return null;
  } catch {
    return null;
  }
}

function saveAuth(auth: StoredAuth) {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function clearAuth() {
  try {
    localStorage.removeItem(AUTH_KEY);
    // Drop legacy key (bug 10)
    if (!PROTOTYPE_MODE && !IS_STATIC_MODE) {
      localStorage.removeItem("insightnest.session");
    }
  } catch {
    // Ignore storage access errors
  }
}

export function getStoredAuth(): StoredAuth | null {
  return loadAuth();
}

/** Safely parses JSON responses, returning undefined for 204/205 or empty 200 OK bodies. */
async function parseJsonSafe<T>(res: Response): Promise<T> {
  if (res.status === 204 || res.status === 205) return undefined as T;
  const text = await res.text();
  return text.trim() ? (JSON.parse(text) as T) : (undefined as T);
}

/** Parse backend error shape {timestamp,status,error,message,path,errors?} */
async function parseError(res: Response): Promise<ApiError> {
  let status = res.status;
  let message = res.statusText || "Request failed";
  let fieldErrors: Record<string, string> | undefined;
  try {
    const body = (await res.json()) as {
      status?: number;
      message?: string;
      errors?:
        | { field?: string; defaultMessage?: string; message?: string }[]
        | Record<string, unknown>;
    };
    if (typeof body.status === "number") status = body.status;
    if (typeof body.message === "string" && body.message) message = body.message;
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      const parsed: Record<string, string> = {};
      for (const e of body.errors) {
        if (e && typeof e.field === "string" && e.field) {
          parsed[e.field] = String(e.defaultMessage ?? e.message ?? "Invalid");
        }
      }
      if (Object.keys(parsed).length > 0) fieldErrors = parsed;
    } else if (body.errors && typeof body.errors === "object" && !Array.isArray(body.errors)) {
      const parsed: Record<string, string> = {};
      for (const [field, val] of Object.entries(body.errors)) {
        if (field && val != null) {
          parsed[field] = typeof val === "string" ? val : String(val);
        }
      }
      if (Object.keys(parsed).length > 0) fieldErrors = parsed;
    }
  } catch {
    // keep defaults
  }
  return new ApiError(status, message, fieldErrors);
}

/** Fired when the session can't be renewed, so the UI can reset (and demo mode can sign in again). */
export const SESSION_EXPIRED_EVENT = "insightnest:session-expired";

let refreshInFlight: Promise<boolean> | null = null;

/** Exchanges the refresh token once; concurrent 401s share the same attempt and its outcome. */
function refreshSession(refreshToken: string): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        saveAuth(await res.json() as StoredAuth);
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

function expireSession(message: string): never {
  clearAuth();
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  const curPath = window.location.hash.replace(/^#/, "").split("?")[0] || "/";
  if (curPath !== "/login" && curPath !== "/register") {
    const next = encodeURIComponent(window.location.hash.replace(/^#/, "") || "/");
    window.location.hash = `#/login?next=${next}`;
  }
  throw new ApiError(401, message);
}

/** Core fetch wrapper — attaches the Bearer token and renews it once on a 401. */
async function apiFetch(path: string, init: RequestInit = {}, _retry = false): Promise<Response> {
  if (PROTOTYPE_MODE) return prototypeRequest(path, init);
  if (IS_STATIC_MODE) {
    const { staticRequest } = await loadStaticRouter();
    return staticRequest(path, init);
  }
  const auth = loadAuth();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };

  // Don't set Content-Type for FormData (browser sets boundary automatically)
  if (init.body instanceof FormData) {
    delete headers["Content-Type"];
  }

  if (auth?.accessToken) {
    headers["Authorization"] = `Bearer ${auth.accessToken}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });

  // /auth/* answers 401 for bad credentials; let the caller show the server's message.
  if (res.status === 401 && !_retry && !path.startsWith("/auth/")) {
    const refreshToken = loadAuth()?.refreshToken;
    if (!refreshToken) expireSession("Please sign in to continue.");
    if (await refreshSession(refreshToken)) return apiFetch(path, init, true);
    expireSession("Session expired. Please sign in again.");
  }

  return res;
}

/** GET */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await apiFetch(path, { method: "GET" });
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** POST */
export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method: "POST",
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  };
  const res = await apiFetch(path, init);
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** PUT */
export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method: "PUT",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
  const res = await apiFetch(path, init);
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** PATCH */
export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method: "PATCH",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
  const res = await apiFetch(path, init);
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** DELETE */
export async function apiDelete<T = void>(path: string): Promise<T> {
  const res = await apiFetch(path, { method: "DELETE" });
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** Upload multipart/form-data */
export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const res = await apiFetch(path, { method: "POST", body: formData });
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}

/** Download a file (auth-gated). Returns object URL. */
export async function apiDownloadUrl(path: string): Promise<string> {
  if (PROTOTYPE_MODE) return prototypeDocumentUrl();
  if (IS_STATIC_MODE) {
    try {
      const { staticDownloadUrl } = await loadStaticRouter();
      return await staticDownloadUrl(path);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const msg = err instanceof Error ? err.message : "Failed to prepare download";
      throw new ApiError((err as { status?: number })?.status ?? 400, msg);
    }
  }
  const auth = loadAuth();
  const headers: Record<string, string> = {};
  if (auth?.accessToken) headers["Authorization"] = `Bearer ${auth.accessToken}`;
  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!res.ok) throw await parseError(res);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

/** Backend pagination shape */
export interface PageResponse<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

/** Unwrap paginated response */
export function unwrapPage<T>(data: PageResponse<T>): { items: T[]; meta: PageResponse<T>["page"] } {
  return { items: data.content, meta: data.page };
}

/** Direct auth fetch (no token — used for login/register/refresh) */
export async function apiAuthPost<T>(path: string, body: unknown): Promise<T> {
  if (PROTOTYPE_MODE) {
    const res = await prototypeRequest(path, { method: "POST", body: JSON.stringify(body) });
    if (!res.ok) throw await parseError(res);
    return parseJsonSafe<T>(res);
  }
  if (IS_STATIC_MODE) {
    const { staticRequest } = await loadStaticRouter();
    const res = await staticRequest(path, { method: "POST", body: JSON.stringify(body) });
    if (!res.ok) throw await parseError(res);
    return parseJsonSafe<T>(res);
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res);
  return parseJsonSafe<T>(res);
}
