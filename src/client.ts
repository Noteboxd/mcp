import { DEFAULT_API_BASE_URL, PACKAGE_NAME, PACKAGE_VERSION } from "./config.js";

export interface ClientOptions {
  apiKey: string;
  baseUrl?: string;
}

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  method?: "GET" | "POST";
}

export class NoteboxdApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "NoteboxdApiError";
  }
}

export class NoteboxdClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(opts: ClientOptions) {
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_API_BASE_URL).replace(/\/+$/, "");
  }

  async request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
    if (!path.startsWith("/v2/")) throw new NoteboxdApiError(0, "UNSUPPORTED_VERSION", "This client only supports API v2");
    const url = new URL(`${this.baseUrl}${path}`);
    if (opts.query) {
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: "application/json",
      "User-Agent": `${PACKAGE_NAME}/${PACKAGE_VERSION}`,
    };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        redirect: "error",
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new NoteboxdApiError(0, "NETWORK_ERROR", `Could not reach ${this.baseUrl}: ${detail}`);
    }

    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }

    if (!res.ok) {
      const envelope = json as { error?: { code?: string; message?: string } } | undefined;
      const code = envelope?.error?.code ?? `HTTP_${res.status}`;
      const message = envelope?.error?.message ?? res.statusText ?? "Request failed";
      throw new NoteboxdApiError(res.status, code, message);
    }

    if (json === undefined || json === null || typeof json !== "object") {
      throw new NoteboxdApiError(res.status, "INVALID_RESPONSE", "Expected a JSON API v2 response; no data was returned.");
    }
    return json as T;
  }
}
