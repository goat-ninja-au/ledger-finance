// Core domain types. All money values are stored as plain numbers in dollars
// (2 decimal places). Dates are ISO calendar dates: "YYYY-MM-DD".

export type ID = string;
export type ISODate = string;

export type TransactionType = "income" | "expense";
export type GstTreatment = "gst" | "gst_free" | "input_taxed" | "none";

export interface Transaction {
  id: ID;
  description: string;
  amount: number; // always positive; direction comes from `type`
  type: TransactionType;
  category: string;
  date: ISODate;
  account: string;
  notes: string;
  gst: GstTreatment;
  /** Bank's own transaction id when imported by bank sync (used to skip duplicates). */
  externalId?: string;
}

export interface Budget {
  id: ID;
  month: string; // "YYYY-MM"
  category: string;
  limit: number;
}

export type GoalKind = "emergency" | "car" | "holiday" | "house" | "general" | "other";

export interface Goal {
  id: ID;
  name: string;
  kind: GoalKind;
  target: number;
  current: number;
  targetDate: ISODate | null;
  monthlyContribution: number;
}

export type HoldingType = "shares" | "etf" | "crypto" | "cash" | "other";

export interface Holding {
  id: ID;
  name: string;
  symbol: string;
  type: HoldingType;
  units: number;
  costBase: number; // total amount invested (incl. brokerage)
  price: number; // manually entered unit price
  priceDate: ISODate;
  notes: string;
}

/** A manual price update, used to build investment history. */
export interface PricePoint {
  id: ID;
  holdingId: ID;
  date: ISODate;
  price: number;
}

export type BalanceKind = "asset" | "liability";

export interface BalanceItem {
  id: ID;
  name: string;
  kind: BalanceKind;
  category: string;
  balance: number; // always positive
  notes: string;
  /** Bank account id when kept up to date by bank sync. */
  externalId?: string;
}

export interface NetWorthSnapshot {
  id: ID;
  date: ISODate;
  assets: number;
  liabilities: number;
}

export type Frequency = "weekly" | "fortnightly" | "monthly" | "quarterly" | "yearly";

export interface Subscription {
  id: ID;
  name: string;
  amount: number;
  frequency: Frequency;
  nextRenewal: ISODate;
  category: string;
  active: boolean;
}

export type DateFormatPref = "dd/MM/yyyy" | "d MMM yyyy" | "yyyy-MM-dd";
export type ThemePref = "dark" | "light";
export type RangeKey = "3m" | "6m" | "12m" | "fy" | "all";

export interface Settings {
  currency: string;
  dateFormat: DateFormatPref;
  theme: ThemePref;
  fyStartMonth: number; // 1-12; Australia = 7 (July)
  monthlyIncomeAssumption: number;
  includePortfolioInNetWorth: boolean;
  dashboard: {
    defaultRange: RangeKey;
    showNetWorth: boolean;
    showIncomeExpense: boolean;
    showSpending: boolean;
    showSavings: boolean;
    showAllocation: boolean;
    showRecent: boolean;
  };
  isDemo: boolean;
  bank?: BankLinkSettings;
}

export interface BankLinkSettings {
  /** Basiq user id — only stored client-side in local mode (single user). */
  basiqUserId: string | null;
  connectedAt: string | null;
  lastSync: string | null;
}

export interface FinanceData {
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  holdings: Holding[];
  pricePoints: PricePoint[];
  balances: BalanceItem[];
  snapshots: NetWorthSnapshot[];
  subscriptions: Subscription[];
  settings: Settings;
}

/** Collections that hold arrays of records (everything except settings). */
export type CollectionKey = Exclude<keyof FinanceData, "settings">;
export type RecordOf<K extends CollectionKey> = FinanceData[K][number];
