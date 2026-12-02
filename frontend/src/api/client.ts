export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const cookie = (name: string) =>
  document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1) ?? '';

/** Turns Django's error shapes ({detail}, {field: [messages]}) into one sentence. */
export function errorMessage(data: unknown): string {
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) return data.map(errorMessage).join(' ');
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    return errorMessage(d.detail ?? Object.values(d));
  }
  return 'Something went wrong. Please try again.';
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const POLL_MS = 3000;
const MAX_POLLS = 60;

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  for (let poll = 0; ; poll++) {
    const headers: Record<string, string> = {};
    if (method !== 'GET') headers['X-CSRFToken'] = cookie('csrftoken');
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await fetch('/api' + path, {
        method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiError('Could not reach the server.', 0);
    }
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => null);
    if (res.ok) return data as T;
    // The same request is already running (for example in another tab): wait for its result.
    if (res.status === 409 && data?.code === 'in_progress' && poll < MAX_POLLS) {
      await wait(POLL_MS);
      continue;
    }
    throw new ApiError(errorMessage(data), res.status);
  }
}

export const api = {
  get: <T,>(path: string) => send<T>('GET', path),
  post: <T,>(path: string, body: unknown = {}) => send<T>('POST', path, body),
  patch: <T,>(path: string, body: unknown) => send<T>('PATCH', path, body),
  delete: (path: string) => send<void>('DELETE', path),
};
/** crypto.randomUUID is missing on plain-HTTP addresses, so this uses getRandomValues. */
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
