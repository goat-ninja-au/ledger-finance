// Shapes shared between the bank-sync API routes and the client.
import type { BalanceKind, GstTreatment, TransactionType } from "./types";

export interface SyncedTransaction {
  externalId: string;
  description: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  account: string;
  gst: GstTreatment;
}

export interface SyncedAccount {
  externalId: string;
  name: string;
  kind: BalanceKind;
  category: string;
  balance: number;
  last4: string;
}

export interface BankStatus {
  configured: boolean;
  allowed: boolean; // false when this deployment isn't permitted to run bank sync
  reason?: string;
  linked: boolean; // server knows a link (Supabase mode)
  mode: "local" | "supabase";
  sandbox: boolean;
}

export interface SyncResult {
  accounts: SyncedAccount[];
  transactions: SyncedTransaction[];
  skippedPending: number;
}
