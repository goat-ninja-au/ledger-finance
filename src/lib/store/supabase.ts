import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS } from "../constants";
import type { CollectionKey, FinanceData, RecordOf, Settings } from "../types";
import type { FinanceStore } from "./types";

/** Collection -> table name. All tables have `user_id uuid default auth.uid()` + RLS. */
export const TABLES: Record<CollectionKey, string> = {
  transactions: "transactions",
  budgets: "budgets",
  goals: "goals",
  holdings: "holdings",
  pricePoints: "price_points",
  balances: "balance_items",
  snapshots: "net_worth_snapshots",
  subscriptions: "subscriptions",
};

/** Numeric columns (Postgres numeric can arrive as strings). */
const NUMERIC = new Set([
  "amount", "limit", "target", "current", "monthlyContribution", "units", "costBase",
  "price", "balance", "assets", "liabilities",
]);

const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toRow(record: object) {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) row[k === "limit" ? "limit_amount" : toSnake(k)] = v;
  return row;
}

function fromRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "user_id" || k === "created_at" || k === "updated_at") continue;
    const key = k === "limit_amount" ? "limit" : toCamel(k);
    out[key] = NUMERIC.has(key) && v !== null ? Number(v) : v;
  }
  return out as T;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadAllForUser(sb: SupabaseClient): Promise<FinanceData> {
  const keys = Object.keys(TABLES) as CollectionKey[];
  const results = await Promise.all(keys.map((k) => sb.from(TABLES[k]).select("*")));
  const data = {} as FinanceData;
  results.forEach((res, i) => {
    check(res.error);
    (data as unknown as Record<string, unknown>)[keys[i]] = (res.data ?? []).map((r) => fromRow(r));
  });
  const { data: s, error } = await sb.from("user_settings").select("data").maybeSingle();
  check(error);
  const stored = (s?.data ?? {}) as Partial<Settings>;
  data.settings = {
    ...DEFAULT_SETTINGS,
    ...stored,
    dashboard: { ...DEFAULT_SETTINGS.dashboard, ...(stored.dashboard ?? {}) },
  };
  data.transactions.sort((a, b) => b.date.localeCompare(a.date));
  return data;
}

export class SupabaseStore implements FinanceStore {
  mode = "supabase" as const;
  constructor(private sb: SupabaseClient) {}

  load() {
    return loadAllForUser(this.sb);
  }

  async insert<K extends CollectionKey>(key: K, records: RecordOf<K>[]) {
    if (!records.length) return;
    // Chunk large CSV imports.
    for (let i = 0; i < records.length; i += 500) {
      const { error } = await this.sb.from(TABLES[key]).insert(records.slice(i, i + 500).map(toRow));
      check(error);
    }
  }

  async update<K extends CollectionKey>(key: K, record: RecordOf<K>) {
    const { error } = await this.sb.from(TABLES[key]).update(toRow(record)).eq("id", record.id);
    check(error);
  }

  async remove<K extends CollectionKey>(key: K, ids: string[]) {
    if (!ids.length) return;
    const { error } = await this.sb.from(TABLES[key]).delete().in("id", ids);
    check(error);
  }

  async saveSettings(settings: Settings) {
    const { data: auth } = await this.sb.auth.getUser();
    if (!auth.user) throw new Error("Not signed in");
    const { error } = await this.sb
      .from("user_settings")
      .upsert({ user_id: auth.user.id, data: settings, updated_at: new Date().toISOString() });
    check(error);
  }

  async replaceAll(data: FinanceData) {
    // Delete children before parents (price_points references holdings).
    const order: CollectionKey[] = [
      "pricePoints", "transactions", "budgets", "goals", "holdings", "balances", "snapshots", "subscriptions",
    ];
    for (const key of order) {
      // RLS restricts the delete to the signed-in user's rows.
      const { error } = await this.sb.from(TABLES[key]).delete().not("id", "is", null);
      check(error);
    }
    const insertOrder: CollectionKey[] = [
      "holdings", "pricePoints", "transactions", "budgets", "goals", "balances", "snapshots", "subscriptions",
    ];
    for (const key of insertOrder) await this.insert(key, data[key] as RecordOf<typeof key>[]);
    await this.saveSettings(data.settings);
  }
}
