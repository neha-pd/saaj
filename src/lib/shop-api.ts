/**
 * Connection to SAAJ's own backend (the server/ folder).
 *
 * It is switched on by `npm run build:live`. Without it (the GitHub Pages copy) the
 * site works as before: a catalogue whose orders go to WhatsApp.
 */
export const SHOP_ON = process.env.NEXT_PUBLIC_SHOP === "on";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
      headers: opts.body ? { "content-type": "application/json" } : undefined,
      body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "offline", "Couldn't reach SAAJ. Check your internet and try again.");
  }
  const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "server", data?.error ?? "Something went wrong. Please try again.");
  return data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");
