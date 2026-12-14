import type {
  BalanceKind,
  Frequency,
  GoalKind,
  GstTreatment,
  HoldingType,
  RangeKey,
  Settings,
} from "./types";

export interface CategoryDef {
  name: string;
  /** Tax-related (potentially deductible / relevant at tax time). Informational only. */
  taxRelated?: boolean;
  /** Typical GST treatment in Australia — a hint, not tax advice. */
  defaultGst?: GstTreatment;
}

export const INCOME_CATEGORIES: CategoryDef[] = [
  { name: "Salary & wages", defaultGst: "none" },
  { name: "Freelance / ABN income", taxRelated: true, defaultGst: "gst" },
  { name: "Interest", taxRelated: true, defaultGst: "input_taxed" },
  { name: "Dividends", taxRelated: true, defaultGst: "none" },
  { name: "Government payments", defaultGst: "none" },
  { name: "Tax refund", defaultGst: "none" },
  { name: "Gifts received", defaultGst: "none" },
  { name: "Other income", defaultGst: "none" },
];

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { name: "Rent & mortgage", defaultGst: "input_taxed" },
  { name: "Groceries", defaultGst: "gst_free" },
  { name: "Utilities", defaultGst: "gst" },
  { name: "Phone & internet", defaultGst: "gst" },
  { name: "Transport", defaultGst: "gst" },
  { name: "Fuel", defaultGst: "gst" },
  { name: "Dining out", defaultGst: "gst" },
  { name: "Entertainment", defaultGst: "gst" },
  { name: "Shopping", defaultGst: "gst" },
  { name: "Health & medical", defaultGst: "gst_free" },
  { name: "Insurance", defaultGst: "gst" },
  { name: "Education", defaultGst: "gst_free" },
  { name: "Subscriptions", defaultGst: "gst" },
  { name: "Travel", defaultGst: "gst" },
  { name: "Personal care", defaultGst: "gst" },
  { name: "Sport & fitness", defaultGst: "gst" },
  { name: "Gifts", defaultGst: "gst" },
  // Australian tax-related expense categories (informational)
  { name: "Work-related expenses", taxRelated: true, defaultGst: "gst" },
  { name: "Self-education (work-related)", taxRelated: true, defaultGst: "gst_free" },
  { name: "Home office", taxRelated: true, defaultGst: "gst" },
  { name: "Donations (DGR)", taxRelated: true, defaultGst: "none" },
  { name: "Tax agent fees", taxRelated: true, defaultGst: "gst" },
  { name: "Income protection insurance", taxRelated: true, defaultGst: "input_taxed" },
  { name: "Bank fees", defaultGst: "input_taxed" },
  { name: "Other", defaultGst: "gst" },
];

export const ALL_CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
export const TAX_RELATED = new Set(ALL_CATEGORIES.filter((c) => c.taxRelated).map((c) => c.name));

export function categoriesFor(type: "income" | "expense") {
  return (type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => c.name);
}

export function defaultGstFor(category: string): GstTreatment {
  return ALL_CATEGORIES.find((c) => c.name === category)?.defaultGst ?? "none";
}

export const GST_LABELS: Record<GstTreatment, string> = {
  gst: "Includes GST",
  gst_free: "GST-free",
  input_taxed: "Input taxed",
  none: "Not applicable",
};

export const ACCOUNTS = [
  "Everyday account",
  "Savings account",
  "Credit card",
  "Offset account",
  "Cash",
  "Other",
];

export const ASSET_CATEGORIES = [
  "Cash",
  "Bank accounts",
  "Superannuation",
  "Investments (not in portfolio)",
  "Property",
  "Vehicles",
  "Other assets",
];

export const LIABILITY_CATEGORIES = [
  "Credit cards",
  "Personal loans",
  "Mortgages",
  "HECS-HELP",
  "Car loans",
  "Buy now, pay later",
  "Other liabilities",
];

export function balanceCategories(kind: BalanceKind) {
  return kind === "asset" ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
}

export const HOLDING_TYPES: Record<HoldingType, string> = {
  shares: "Shares",
  etf: "ETFs",
  crypto: "Crypto",
  cash: "Cash investments",
  other: "Other",
};

export const GOAL_KINDS: Record<GoalKind, string> = {
  emergency: "Emergency fund",
  car: "New car",
  holiday: "Holiday",
  house: "House deposit",
  general: "General savings",
  other: "Other",
};

export const FREQUENCIES: Record<Frequency, { label: string; perYear: number }> = {
  weekly: { label: "Weekly", perYear: 52 },
  fortnightly: { label: "Fortnightly", perYear: 26 },
  monthly: { label: "Monthly", perYear: 12 },
  quarterly: { label: "Quarterly", perYear: 4 },
  yearly: { label: "Yearly", perYear: 1 },
};

export const SUBSCRIPTION_CATEGORIES = [
  "Streaming",
  "Music",
  "Software",
  "Cloud storage",
  "News",
  "Fitness",
  "Phone & internet",
  "Insurance",
  "Other",
];

export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "12m", label: "12M" },
  { key: "fy", label: "FY" },
  { key: "all", label: "All" },
];

export const CURRENCIES = ["AUD", "NZD", "USD", "GBP", "EUR"];

export const DEFAULT_SETTINGS: Settings = {
  currency: "AUD",
  dateFormat: "dd/MM/yyyy",
  theme: "dark",
  fyStartMonth: 7,
  monthlyIncomeAssumption: 0,
  includePortfolioInNetWorth: true,
  dashboard: {
    defaultRange: "12m",
    showNetWorth: true,
    showIncomeExpense: true,
    showSpending: true,
    showSavings: true,
    showAllocation: true,
    showRecent: true,
  },
  isDemo: false,
};

/** Restrained chart palette tuned for dark backgrounds. */
export const CHART_COLORS = [
  "#34d399", // emerald
  "#2dd4bf", // teal
  "#60a5fa", // blue
  "#a78bfa", // violet
  "#fbbf24", // amber
  "#f472b6", // pink
  "#94a3b8", // slate
  "#fb923c", // orange
  "#4ade80", // green
  "#e879f9", // fuchsia
];
