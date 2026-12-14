import type { CollectionKey, FinanceData, RecordOf, Settings } from "../types";

export type StoreMode = "local" | "supabase" | "artifact";

/** Persistence adapter. The provider keeps state in memory and mirrors writes here. */
export interface FinanceStore {
  mode: StoreMode;
  /** Artifact build only: true when records are saved to the Claude account. */
  readonly isCloud?: boolean;
  load(): Promise<FinanceData>;
  insert<K extends CollectionKey>(key: K, records: RecordOf<K>[]): Promise<void>;
  update<K extends CollectionKey>(key: K, record: RecordOf<K>): Promise<void>;
  remove<K extends CollectionKey>(key: K, ids: string[]): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  /** Replace everything (used for reset / load demo / clear). */
  replaceAll(data: FinanceData): Promise<void>;
}
