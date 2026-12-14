"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isSupabaseConfigured } from "@/lib/config";
import { createDemoData, createEmptyData } from "@/lib/demo-data";
import { netWorthSummary } from "@/lib/finance";
import { monthKey, todayISO, uid } from "@/lib/format";
import { LocalStore } from "@/lib/store/local";
import { createArtifactStore } from "@/lib/store/artifact";
import { IS_ARTIFACT } from "@/lib/env";
import { SupabaseStore } from "@/lib/store/supabase";
import type { FinanceStore, StoreMode } from "@/lib/store/types";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { CollectionKey, FinanceData, RecordOf, Settings } from "@/lib/types";
import { useToast } from "./toast-provider";

type Status = "loading" | "ready" | "error";

interface FinanceContextValue {
  status: Status;
  error: string | null;
  mode: StoreMode;
  /** True when data is saved to the person's Claude account (artifact build). */
  cloud: boolean;
  userEmail: string | null;
  data: FinanceData;
  add<K extends CollectionKey>(key: K, records: RecordOf<K> | RecordOf<K>[]): Promise<boolean>;
  update<K extends CollectionKey>(key: K, record: RecordOf<K>): Promise<boolean>;
  remove<K extends CollectionKey>(key: K, ids: string | string[]): Promise<boolean>;
  updateSettings(patch: Partial<Settings>): Promise<boolean>;
  recordSnapshot(): Promise<boolean>;
  loadDemo(): Promise<void>;
  clearAll(): Promise<void>;
  reload(): Promise<void>;
  signOut(): Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const storeRef = useRef<FinanceStore | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<FinanceData>(createEmptyData);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const [mode, setMode] = useState<StoreMode>(isSupabaseConfigured ? "supabase" : "local");
  const [cloud, setCloud] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      let store: FinanceStore;
      if (isSupabaseConfigured) {
        const sb = getBrowserSupabase()!;
        const { data: auth } = await sb.auth.getUser();
        if (!auth.user) {
          window.location.href = "/login";
          return;
        }
        setUserEmail(auth.user.email ?? null);
        store = new SupabaseStore(sb);
      } else if (IS_ARTIFACT) {
        store = (await createArtifactStore()) ?? new LocalStore();
      } else {
        store = new LocalStore();
      }
      storeRef.current = store;
      const loaded = await store.load();
      setMode(store.mode);
      setCloud(Boolean(store.isCloud));

      // Auto-record one net worth snapshot per month so history builds itself.
      const hasItems = loaded.balances.length > 0 || loaded.holdings.length > 0;
      const thisMonth = monthKey(new Date());
      if (hasItems && !loaded.snapshots.some((s) => s.date.startsWith(thisMonth))) {
        const nw = netWorthSummary(loaded);
        const snap = { id: uid(), date: todayISO(), assets: nw.assets, liabilities: nw.liabilities };
        loaded.snapshots = [...loaded.snapshots, snap];
        store.insert("snapshots", [snap]).catch(() => undefined);
      }
      setData(loaded);
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong loading your data.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
  }, [data.settings.theme]);

  /** Optimistic write: update state, persist, roll back on failure. */
  const mutate = useCallback(
    async (next: FinanceData, persist: (s: FinanceStore) => Promise<void>, success?: string) => {
      const prev = dataRef.current;
      setData(next);
      try {
        if (!storeRef.current) throw new Error("Storage isn't ready yet.");
        await persist(storeRef.current);
        setCloud(Boolean(storeRef.current.isCloud));
        if (success) toast.show(success, "success");
        return true;
      } catch (e) {
        setData(prev);
        toast.show(e instanceof Error ? `Couldn't save: ${e.message}` : "Couldn't save your change.", "error");
        return false;
      }
    },
    [toast],
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      status,
      error,
      mode,
      cloud,
      userEmail,
      data,
      add: (key, records) => {
        const list = Array.isArray(records) ? records : [records];
        const cur = dataRef.current;
        let merged = [...list, ...(cur[key] as RecordOf<typeof key>[])];
        if (key === "transactions") {
          merged = (merged as FinanceData["transactions"]).sort((a, b) => b.date.localeCompare(a.date)) as typeof merged;
        }
        return mutate({ ...cur, [key]: merged }, (s) => s.insert(key, list));
      },
      update: (key, record) => {
        const cur = dataRef.current;
        const next = (cur[key] as RecordOf<typeof key>[]).map((r) => (r.id === record.id ? record : r));
        if (key === "transactions") (next as FinanceData["transactions"]).sort((a, b) => b.date.localeCompare(a.date));
        return mutate({ ...cur, [key]: next }, (s) => s.update(key, record));
      },
      remove: (key, ids) => {
        const list = Array.isArray(ids) ? ids : [ids];
        const set = new Set(list);
        const cur = dataRef.current;
        const next = { ...cur, [key]: (cur[key] as RecordOf<typeof key>[]).filter((r) => !set.has(r.id)) };
        // Cascade: deleting a holding removes its price history.
        if (key === "holdings") next.pricePoints = cur.pricePoints.filter((p) => !set.has(p.holdingId));
        return mutate(next, (s) => s.remove(key, list));
      },
      updateSettings: (patch) => {
        const cur = dataRef.current;
        const settings = { ...cur.settings, ...patch, dashboard: { ...cur.settings.dashboard, ...(patch.dashboard ?? {}) } };
        return mutate({ ...cur, settings }, (s) => s.saveSettings(settings));
      },
      recordSnapshot: () => {
        const cur = dataRef.current;
        const nw = netWorthSummary(cur);
        const today = todayISO();
        const existing = cur.snapshots.filter((s) => s.date === today).map((s) => s.id);
        const snap = { id: uid(), date: today, assets: nw.assets, liabilities: nw.liabilities };
        const next = { ...cur, snapshots: [...cur.snapshots.filter((s) => s.date !== today), snap] };
        return mutate(
          next,
          async (s) => {
            await s.remove("snapshots", existing);
            await s.insert("snapshots", [snap]);
          },
          "Net worth snapshot saved",
        );
      },
      loadDemo: async () => {
        const demo = createDemoData();
        await mutate(demo, (s) => s.replaceAll(demo), "Demo data loaded");
      },
      clearAll: async () => {
        const empty = createEmptyData();
        empty.settings = { ...dataRef.current.settings, isDemo: false };
        await mutate(empty, (s) => s.replaceAll(empty), "All data cleared");
      },
      reload: load,
      signOut: async () => {
        const sb = getBrowserSupabase();
        if (sb) await sb.auth.signOut();
        window.location.href = "/login";
      },
    }),
    [status, error, mode, cloud, userEmail, data, mutate, load],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used inside FinanceProvider");
  return ctx;
}

/** Convenience formatters bound to the user's settings. */
export function useFormat() {
  const { data } = useFinance();
  const { currency, dateFormat } = data.settings;
  return useMemo(() => ({ currency, dateFormat }), [currency, dateFormat]);
}
