export class SourceError extends Error {
  readonly source: string;
  readonly limit: boolean;
  constructor(source: string, message: string, limit = false) {
    super(message);
    this.source = source;
    this.limit = limit;
    this.name = "SourceError";
  }
}

function delay(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function retryDelay(response: Response, attempt: number) {
  const header = response.headers.get("retry-after") ?? "";
  const seconds = /^\d+$/.test(header) ? Number(header) : Date.parse(header) - Date.now();
  return Number.isFinite(seconds) && seconds >= 0 ? Math.min(3000, Math.max(250, seconds * 1000)) : 300 * 2 ** attempt;
}

export async function fetchWithRetry(url: URL, source: string, init: RequestInit = {}, options: { timeout?: number; retries?: number; signal?: AbortSignal } = {}) {
  const retries = options.retries ?? 2;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const timeout = AbortSignal.timeout(options.timeout ?? 7000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    let response: Response;
    try { response = await fetch(url, { ...init, signal, redirect: "manual" }); }
    catch {
      if (options.signal?.aborted) throw new SourceError(source, "Búsqueda cancelada.");
      if (attempt === retries) throw new SourceError(source, `${source} no respondió. Reintentarlo más tarde.`);
      await delay(300 * 2 ** attempt, options.signal);
      continue;
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw new SourceError(source, `${source} devolvió una redirección inesperada.`);
      const next = new URL(location, url);
      if (next.protocol !== "https:" || next.origin !== url.origin) throw new SourceError(source, `${source} devolvió una redirección inesperada.`);
      return fetchWithRetry(next, source, init, options);
    }
    if (response.ok) return response;
    const limit = response.status === 429;
    const retryable = limit || [500, 502, 503, 504].includes(response.status);
    await response.body?.cancel();
    if (!retryable || attempt === retries) {
      throw new SourceError(source, limit ? `${source} ha limitado las consultas. Reintenta en unos minutos.` : `${source} no está disponible ahora (${response.status}).`, limit);
    }
    await delay(retryDelay(response, attempt), options.signal);
  }
  throw new SourceError(source, `${source} no está disponible ahora.`);
}

export async function fetchJson<T>(url: URL, source: string, init: RequestInit = {}, options: { timeout?: number; retries?: number; signal?: AbortSignal } = {}) {
  const response = await fetchWithRetry(url, source, init, options);
  try { return await response.json() as T; }
  catch { throw new SourceError(source, `${source} devolvió una respuesta inesperada.`); }
}

export async function fetchText(url: URL, source: string, init: RequestInit = {}, options: { timeout?: number; retries?: number; signal?: AbortSignal } = {}) {
  const response = await fetchWithRetry(url, source, init, options);
  return response.text();
}
