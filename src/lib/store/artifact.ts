// Persistence for the hosted Claude artifact build.
// - Demo data is never written to the cloud: it's generated in memory and any
//   edits are kept in this browser (LocalStore).
// - Once the person starts their own records, everything is stored privately
//   under data/users/<id>/ in the artifact's db (private to that person,
//   including from the artifact owner). Transactions are grouped one document
//   per month; everything else lives in one "state" document.
import { DEFAULT_SETTINGS } from "../constants";
import type { CollectionKey, FinanceData, RecordOf, Settings, Transaction } from "../types";
import { claudeUse } from "../claude-runtime";
import { LocalStore } from "./local";
import type { FinanceStore } from "./types";

/* Minimal structural types for the db capability we use. */
interface Snap { exists: boolean; id: string; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface QSnap { docs: Snap[]; metadata: { fromCache: boolean } }
interface DocRef {
  set(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(n: (s: Snap) => void, e?: (err: { code: string; message: string }) => void): () => void;
  collection(p: string): ColRef;
}
interface ColRef {
  doc(id: string): DocRef;
  onSnapshot(n: (s: QSnap) => void, e?: (err: { code: string; message: string }) => void): () => void;
}
interface Db { doc(p: string): DocRef }
interface UserCap { id(): Promise<string | null> }

const STATE_KEYS = ["budgets", "goals", "holdings", "pricePoints", "balances", "snapshots", "subscriptions"] as const;

function errorMessage(e: unknown) {
  const err = e as { code?: string; message?: string };
  if (err?.code === "quota_exceeded") return "Your storage is full. Delete some old records and try again.";
  if (err?.code === "resource_exhausted") return "Too many changes at once. Wait a moment and try again.";
  return err?.message || "Couldn't save to your account.";
}

/** Wait for the first snapshot confirmed by the server (not a cached copy). */
function confirmed<T extends { metadata: { fromCache: boolean } }>(
  subscribe: (n: (s: T) => void, e: (err: { code: string; message: string }) => void) => () => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let unsub: (() => void) | null = null;
    let done = false;
    const finish = () => {
      done = true;
      clearTimeout(timer);
      if (unsub) unsub();
    };
    const timer = setTimeout(() => {
      finish();
      reject(new Error("Couldn't reach your saved data. Check your connection and try again."));
    }, 10_000);
    unsub = subscribe(
      (s) => {
        if (done || s.metadata.fromCache) return;
        finish();
        resolve(s);
      },
      (err) => {
        if (done) return;
        finish();
        reject(new Error(errorMessage(err)));
      },
    );
    if (done && unsub) unsub();
  });
}

export class ArtifactStore implements FinanceStore {
  mode = "artifact" as const;
  private data!: FinanceData;
  private own = false;
  private local = new LocalStore();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private db: Db, private uid: string) {}

  /** Whether records are stored in the person's account (vs demo in the browser). */
  get isCloud() {
    return this.own;
  }

  private stateRef() {
    return this.db.doc(`data/users/${this.uid}/state`);
  }
  private txCol() {
    return this.stateRef().collection("tx");
  }

  /** Run writes strictly one after another. */
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run.catch((e) => {
      throw new Error(errorMessage(e));
    });
  }

  async load() {
    const snap = await confirmed<Snap>((n, e) => this.stateRef().onSnapshot(n, e));
    const body = snap.exists ? snap.data() : undefined;
    if (!body || body.mode !== "own") {
      this.own = false;
      this.data = await this.local.load();
      return structuredClone(this.data);
    }
    const txSnap = await confirmed<QSnap>((n, e) => this.txCol().onSnapshot(n, e));
    const transactions = txSnap.docs
      .flatMap((d) => ((d.data()?.items as Transaction[]) ?? []))
      .sort((a, b) => b.date.localeCompare(a.date));
    const stored = (body.settings ?? {}) as Partial<Settings>;
    const data = { transactions, settings: {} as Settings } as FinanceData;
    for (const k of STATE_KEYS) (data as unknown as Record<string, unknown>)[k] = Array.isArray(body[k]) ? body[k] : [];
    data.settings = { ...DEFAULT_SETTINGS, ...stored, dashboard: { ...DEFAULT_SETTINGS.dashboard, ...(stored.dashboard ?? {}) }, isDemo: false };
    this.data = data;
    this.own = true;
    return structuredClone(this.data);
  }

  private stateBody(): Record<string, unknown> {
    const body: Record<string, unknown> = { mode: "own", settings: this.data.settings, savedAt: new Date().toISOString() };
    for (const k of STATE_KEYS) body[k] = this.data[k];
    return JSON.parse(JSON.stringify(body));
  }

  private writeState() {
    return this.enqueue(() => this.stateRef().set(this.stateBody()));
  }

  private writeMonths(months: Set<string>) {
    return this.enqueue(async () => {
      for (const m of months) {
        const items = this.data.transactions.filter((t) => t.date.startsWith(m));
        const ref = this.txCol().doc(m);
        if (items.length) await ref.set({ items: JSON.parse(JSON.stringify(items)) });
        else await ref.delete();
      }
    });
  }

  private async persist<K extends CollectionKey>(key: K, months: Set<string>) {
    if (key === "transactions") await this.writeMonths(months);
    else await this.writeState();
  }

  async insert<K extends CollectionKey>(key: K, records: RecordOf<K>[]) {
    if (!this.own) return this.local.insert(key, records);
    (this.data[key] as RecordOf<K>[]) = [...records, ...(this.data[key] as RecordOf<K>[])];
    const months = new Set<string>();
    if (key === "transactions") for (const r of records as Transaction[]) months.add(r.date.slice(0, 7));
    await this.persist(key, months);
  }

  async update<K extends CollectionKey>(key: K, record: RecordOf<K>) {
    if (!this.own) return this.local.update(key, record);
    const months = new Set<string>();
    (this.data[key] as RecordOf<K>[]) = (this.data[key] as RecordOf<K>[]).map((r) => {
      if (r.id !== record.id) return r;
      if (key === "transactions") months.add((r as Transaction).date.slice(0, 7));
      return record;
    });
    if (key === "transactions") months.add((record as Transaction).date.slice(0, 7));
    await this.persist(key, months);
  }

  async remove<K extends CollectionKey>(key: K, ids: string[]) {
    if (!this.own) return this.local.remove(key, ids);
    const set = new Set(ids);
    const months = new Set<string>();
    (this.data[key] as RecordOf<K>[]) = (this.data[key] as RecordOf<K>[]).filter((r) => {
      if (!set.has(r.id)) return true;
      if (key === "transactions") months.add((r as Transaction).date.slice(0, 7));
      return false;
    });
    if (key === "holdings") this.data.pricePoints = this.data.pricePoints.filter((p) => !set.has(p.holdingId));
    await this.persist(key, months);
  }

  async saveSettings(settings: Settings) {
    if (!this.own) return this.local.saveSettings(settings);
    this.data.settings = settings;
    await this.writeState();
  }

  /** Switching to demo keeps demo in the browser; anything else becomes the person's own cloud records. */
  async replaceAll(next: FinanceData) {
    const existingMonths = this.own ? new Set(this.data.transactions.map((t) => t.date.slice(0, 7))) : new Set<string>();
    if (next.settings.isDemo) {
      await this.enqueue(async () => {
        for (const m of existingMonths) await this.txCol().doc(m).delete();
        await this.stateRef().set({ mode: "demo", savedAt: new Date().toISOString() });
      });
      this.own = false;
      await this.local.replaceAll(next);
      this.data = structuredClone(next);
      return;
    }
    this.data = structuredClone({ ...next, settings: { ...next.settings, isDemo: false } });
    this.own = true;
    const months = new Set(this.data.transactions.map((t) => t.date.slice(0, 7)));
    await this.enqueue(async () => {
      for (const m of existingMonths) if (!months.has(m)) await this.txCol().doc(m).delete();
    });
    await this.writeMonths(months);
    await this.writeState();
  }
}

/** Connect to the artifact runtime; null means fall back to browser storage. */
export async function createArtifactStore(): Promise<ArtifactStore | null> {
  const [db, user] = await Promise.all([claudeUse<Db>("db"), claudeUse<UserCap>("user")]);
  if (!db || !user) return null;
  const id = await user.id().catch(() => null);
  if (!id) return null;
  return new ArtifactStore(db, id);
}
