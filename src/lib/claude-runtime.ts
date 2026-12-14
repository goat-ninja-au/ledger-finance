// Access to the Claude artifact runtime (window.claude.use). Only present when
// Ledger runs as a hosted Claude artifact; resolves null everywhere else.
type Use = (name: string) => Promise<unknown>;

function runtime(): { use?: Use } | undefined {
  return typeof window === "undefined" ? undefined : (window as unknown as { claude?: { use?: Use } }).claude;
}

async function waitForRuntime(ms = 3000) {
  const start = Date.now();
  while (!runtime()?.use && Date.now() - start < ms) await new Promise((r) => setTimeout(r, 50));
  return runtime();
}

export async function claudeUse<T = unknown>(name: string, timeoutMs = 12000): Promise<T | null> {
  const c = await waitForRuntime();
  if (!c?.use) return null;
  return Promise.race([
    (c.use(name) as Promise<T | null>).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
  ]);
}
