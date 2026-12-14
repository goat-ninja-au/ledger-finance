// Merges a bank sync result into Ledger data without creating duplicates.
import { uid } from "./format";
import type { SyncResult } from "./bank-types";
import type { BalanceItem, FinanceData, Transaction } from "./types";

export interface MergePlan {
  newTransactions: Transaction[];
  newBalances: BalanceItem[];
  updatedBalances: BalanceItem[];
}

export function planBankMerge(data: FinanceData, result: SyncResult): MergePlan {
  const seen = new Set(data.transactions.map((t) => t.externalId).filter(Boolean) as string[]);
  const newTransactions: Transaction[] = [];
  for (const t of result.transactions) {
    if (seen.has(t.externalId)) continue;
    seen.add(t.externalId);
    newTransactions.push({ id: uid(), notes: "Imported from bank", ...t });
  }

  const byExternal = new Map(data.balances.filter((b) => b.externalId).map((b) => [b.externalId!, b]));
  const newBalances: BalanceItem[] = [];
  const updatedBalances: BalanceItem[] = [];
  for (const a of result.accounts) {
    const existing = byExternal.get(a.externalId);
    const notes = a.last4 ? `Synced from bank · ••${a.last4}` : "Synced from bank";
    if (existing) {
      // Keep the person's own name/category edits; refresh only the balance.
      if (existing.balance !== a.balance) updatedBalances.push({ ...existing, balance: a.balance });
    } else {
      newBalances.push({ id: uid(), name: a.name, kind: a.kind, category: a.category, balance: a.balance, notes, externalId: a.externalId });
    }
  }
  return { newTransactions, newBalances, updatedBalances };
}
