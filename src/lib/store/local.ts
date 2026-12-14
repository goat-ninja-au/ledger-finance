import { DEFAULT_SETTINGS } from "../constants";
import { createDemoData } from "../demo-data";
import type { CollectionKey, FinanceData, RecordOf, Settings } from "../types";
import type { FinanceStore } from "./types";

const KEY = "ledger:data:v1";

function read(): FinanceData | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FinanceData;
    // Merge settings so newly-added preferences get defaults.
    parsed.settings = {
      ...DEFAULT_SETTINGS,
      ...parsed.settings,
      dashboard: { ...DEFAULT_SETTINGS.dashboard, ...(parsed.settings?.dashboard ?? {}) },
    };
    return parsed;
  } catch {
    return null;
  }
}

export class LocalStore implements FinanceStore {
  mode = "local" as const;
  private data: FinanceData | null = null;

  private persist() {
    if (!this.data) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      throw new Error("Couldn't save to this browser's storage. It may be full or disabled.", { cause: e });
    }
  }

  async load() {
    this.data = read() ?? createDemoData();
    try {
      this.persist();
    } catch {
      // Storage unavailable (private mode / sandbox): keep working in memory.
    }
    return structuredClone(this.data);
  }

  async insert<K extends CollectionKey>(key: K, records: RecordOf<K>[]) {
    if (!this.data) return;
    (this.data[key] as RecordOf<K>[]) = [...records, ...(this.data[key] as RecordOf<K>[])];
    this.persist();
  }

  async update<K extends CollectionKey>(key: K, record: RecordOf<K>) {
    if (!this.data) return;
    (this.data[key] as RecordOf<K>[]) = (this.data[key] as RecordOf<K>[]).map((r) =>
      r.id === record.id ? record : r,
    );
    this.persist();
  }

  async remove<K extends CollectionKey>(key: K, ids: string[]) {
    if (!this.data) return;
    const set = new Set(ids);
    (this.data[key] as RecordOf<K>[]) = (this.data[key] as RecordOf<K>[]).filter((r) => !set.has(r.id));
    this.persist();
  }

  async saveSettings(settings: Settings) {
    if (!this.data) return;
    this.data.settings = settings;
    this.persist();
  }

  async replaceAll(data: FinanceData) {
    this.data = structuredClone(data);
    this.persist();
  }
}
