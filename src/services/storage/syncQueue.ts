type Removal = { kind: 'conversation' | 'note'; id: string };
type Pending = { version: string; removals: Removal[] };
const memory = new Map<string, Pending>();

// The payload lives in scoped IndexedDB and metadata storage. Only identifiers
// and a generation marker are needed here, even after a tab has closed.
export function pendingSync(scope: string): Pending | undefined {
  const key = 'mcphub:outbox:' + scope;
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch { /* Fall back to this tab when browser storage is unavailable. */ }
  return memory.get(key);
}

export function markPending(scope: string, removal?: Removal) {
  const key = 'mcphub:outbox:' + scope;
  const removals = pendingSync(scope)?.removals ?? [];
  if (removal && !removals.some(r => r.kind === removal.kind && r.id === removal.id)) {
    removals.push(removal);
  }
  const next = { version: crypto.randomUUID(), removals };
  memory.set(key, next);
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(next));
    if (globalThis.localStorage) memory.delete(key);
  } catch { /* Keep in memory. */ }
}

export function acknowledge(scope: string, version?: string) {
  if (!version || pendingSync(scope)?.version !== version) return;
  const key = 'mcphub:outbox:' + scope;
  memory.delete(key);
  try { globalThis.localStorage?.removeItem(key); } catch { /* Replaying deletions is safe. */ }
}
