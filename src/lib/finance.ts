// Pure calculation helpers. Everything here is deterministic and unit-testable.
import { FREQUENCIES } from "./constants";
import {
  addMonths,
  daysBetween,
  financialYearOf,
  monthKey,
  parseISO,
  round2,
  toISO,
} from "./format";
import type {
  BalanceItem,
  Budget,
  FinanceData,
  Goal,
  Holding,
  PricePoint,
  RangeKey,
  Subscription,
  Transaction,
} from "./types";

/* ------------------------------ Date ranges ------------------------------ */

export function rangeStart(range: RangeKey, fyStartMonth = 7, now = new Date()): Date | null {
  switch (range) {
    case "3m":
      return new Date(now.getFullYear(), now.getMonth() - 2, 1);
    case "6m":
      return new Date(now.getFullYear(), now.getMonth() - 5, 1);
    case "12m":
      return new Date(now.getFullYear(), now.getMonth() - 11, 1);
    case "fy":
      return financialYearOf(now, fyStartMonth).start;
    default:
      return null;
  }
}

/** Month keys ("YYYY-MM") from start to the current month inclusive. */
export function monthsInRange(start: Date, now = new Date()): string[] {
  const out: string[] = [];
  let d = new Date(start.getFullYear(), start.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 1);
  while (d <= end) {
    out.push(monthKey(d));
    d = addMonths(d, 1);
  }
  return out;
}

export function earliestDate(data: FinanceData): Date {
  const dates = [
    ...data.transactions.map((t) => t.date),
    ...data.snapshots.map((s) => s.date),
  ].sort();
  return dates.length ? parseISO(dates[0]) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
}

export function resolveRangeMonths(data: FinanceData, range: RangeKey, now = new Date()) {
  const start = rangeStart(range, data.settings.fyStartMonth, now) ?? earliestDate(data);
  return monthsInRange(start, now);
}

/* ------------------------------ Transactions ----------------------------- */

export function sumBy(txs: Transaction[], type: "income" | "expense") {
  return round2(txs.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0));
}

export function txInMonth(txs: Transaction[], key: string) {
  return txs.filter((t) => t.date.startsWith(key));
}

export function txBetween(txs: Transaction[], startISO: string, endISO: string) {
  return txs.filter((t) => t.date >= startISO && t.date <= endISO);
}

export interface MonthlyRow {
  month: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number; // %
}

export function monthlySeries(txs: Transaction[], months: string[]): MonthlyRow[] {
  const map = new Map<string, { income: number; expenses: number }>();
  for (const m of months) map.set(m, { income: 0, expenses: 0 });
  for (const t of txs) {
    const row = map.get(t.date.slice(0, 7));
    if (!row) continue;
    if (t.type === "income") row.income += t.amount;
    else row.expenses += t.amount;
  }
  return months.map((m) => {
    const r = map.get(m)!;
    const net = r.income - r.expenses;
    return {
      month: m,
      income: round2(r.income),
      expenses: round2(r.expenses),
      net: round2(net),
      savingsRate: r.income > 0 ? round2((net / r.income) * 100) : 0,
    };
  });
}

export function spendingByCategory(txs: Transaction[]) {
  const map = new Map<string, number>();
  for (const t of txs) {
    if (t.type !== "expense") continue;
    map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value: round2(value) }))
    .sort((a, b) => b.value - a.value);
}

/* --------------------------------- Budgets -------------------------------- */

export type BudgetStatus = "ok" | "warning" | "over";

export interface BudgetProgress {
  budget: Budget;
  spent: number;
  remaining: number;
  pct: number;
  status: BudgetStatus;
}

export const BUDGET_WARNING_PCT = 80;

export function budgetProgress(budgets: Budget[], txs: Transaction[], month: string): BudgetProgress[] {
  const monthTx = txInMonth(txs, month).filter((t) => t.type === "expense");
  return budgets
    .filter((b) => b.month === month)
    .map((b) => {
      const spent = round2(monthTx.filter((t) => t.category === b.category).reduce((s, t) => s + t.amount, 0));
      const pct = b.limit > 0 ? (spent / b.limit) * 100 : spent > 0 ? 100 : 0;
      const status: BudgetStatus = pct > 100 ? "over" : pct >= BUDGET_WARNING_PCT ? "warning" : "ok";
      return { budget: b, spent, remaining: round2(b.limit - spent), pct, status };
    })
    .sort((a, b) => b.pct - a.pct);
}

/* ---------------------------------- Goals --------------------------------- */

export interface GoalProjection {
  pct: number;
  remaining: number;
  monthsToGo: number | null; // null = no contributions, can't estimate
  estimatedDate: string | null;
  onTrack: boolean | null; // null when no target date or no estimate
  requiredMonthly: number | null; // to hit target date
}

export function projectGoal(goal: Goal, now = new Date()): GoalProjection {
  const remaining = Math.max(0, round2(goal.target - goal.current));
  const pct = goal.target > 0 ? Math.min(100, (goal.current / goal.target) * 100) : 0;
  if (remaining === 0) {
    return { pct: 100, remaining: 0, monthsToGo: 0, estimatedDate: toISO(now), onTrack: true, requiredMonthly: 0 };
  }
  const monthsToGo = goal.monthlyContribution > 0 ? Math.ceil(remaining / goal.monthlyContribution) : null;
  const estimatedDate = monthsToGo !== null ? toISO(addMonths(now, monthsToGo)) : null;
  let requiredMonthly: number | null = null;
  let onTrack: boolean | null = null;
  if (goal.targetDate) {
    const days = daysBetween(now, parseISO(goal.targetDate));
    const monthsLeft = Math.max(days / 30.4375, 0);
    requiredMonthly = monthsLeft > 0 ? round2(remaining / monthsLeft) : remaining;
    if (estimatedDate) onTrack = estimatedDate <= goal.targetDate;
  }
  return { pct, remaining, monthsToGo, estimatedDate, onTrack, requiredMonthly };
}

/* ------------------------------- Investments ------------------------------ */

export function holdingValue(h: Holding) {
  return round2(h.units * h.price);
}

export function portfolioSummary(holdings: Holding[]) {
  const value = round2(holdings.reduce((s, h) => s + holdingValue(h), 0));
  const invested = round2(holdings.reduce((s, h) => s + h.costBase, 0));
  const pnl = round2(value - invested);
  const pct = invested > 0 ? (pnl / invested) * 100 : 0;
  return { value, invested, pnl, pct };
}

export function allocationByType(holdings: Holding[]) {
  const map = new Map<string, number>();
  for (const h of holdings) map.set(h.type, (map.get(h.type) ?? 0) + holdingValue(h));
  return [...map.entries()].map(([type, value]) => ({ type, value: round2(value) })).filter((r) => r.value > 0);
}

/**
 * Portfolio value at each month end, using the latest manual price recorded on
 * or before that date (units are assumed constant — this tracks price moves).
 */
export function portfolioHistory(holdings: Holding[], points: PricePoint[], months: string[]) {
  const byHolding = new Map<string, PricePoint[]>();
  for (const p of points) {
    const list = byHolding.get(p.holdingId) ?? [];
    list.push(p);
    byHolding.set(p.holdingId, list);
  }
  for (const list of byHolding.values()) list.sort((a, b) => a.date.localeCompare(b.date));

  return months.map((m) => {
    const [y, mo] = m.split("-").map(Number);
    const endISO = toISO(new Date(y, mo, 0));
    let value = 0;
    let invested = 0;
    for (const h of holdings) {
      const list = byHolding.get(h.id) ?? [];
      let price: number | null = null;
      for (const p of list) if (p.date <= endISO) price = p.price;
      if (price === null && h.priceDate <= endISO) price = h.price;
      if (price === null) continue; // not yet held / no price known
      value += h.units * price;
      invested += h.costBase;
    }
    return { month: m, value: round2(value), invested: round2(invested) };
  });
}

/* -------------------------------- Net worth ------------------------------- */

export function netWorthSummary(data: FinanceData) {
  const portfolio = data.settings.includePortfolioInNetWorth ? portfolioSummary(data.holdings).value : 0;
  const manualAssets = sumBalances(data.balances, "asset");
  const liabilities = sumBalances(data.balances, "liability");
  const assets = round2(manualAssets + portfolio);
  return { assets, liabilities, netWorth: round2(assets - liabilities), portfolio, manualAssets };
}

export function sumBalances(items: BalanceItem[], kind: "asset" | "liability") {
  return round2(items.filter((b) => b.kind === kind).reduce((s, b) => s + b.balance, 0));
}

export function groupBalances(items: BalanceItem[], kind: "asset" | "liability") {
  const map = new Map<string, number>();
  for (const b of items) if (b.kind === kind) map.set(b.category, (map.get(b.category) ?? 0) + b.balance);
  return [...map.entries()].map(([name, value]) => ({ name, value: round2(value) })).sort((a, b) => b.value - a.value);
}

/** Snapshots plus a live "today" point, filtered to the selected range. */
export function netWorthHistory(data: FinanceData, startISO: string | null) {
  const now = netWorthSummary(data);
  const today = toISO(new Date());
  const pts = [...data.snapshots]
    .filter((s) => s.date !== today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({ date: s.date, assets: s.assets, liabilities: s.liabilities, netWorth: round2(s.assets - s.liabilities) }));
  pts.push({ date: today, assets: now.assets, liabilities: now.liabilities, netWorth: now.netWorth });
  return startISO ? pts.filter((p) => p.date >= startISO) : pts;
}

/* ------------------------------ Subscriptions ----------------------------- */

export function monthlyCost(s: Subscription) {
  return round2((s.amount * FREQUENCIES[s.frequency].perYear) / 12);
}

export function annualCost(s: Subscription) {
  return round2(s.amount * FREQUENCIES[s.frequency].perYear);
}

export function subscriptionTotals(subs: Subscription[]) {
  const active = subs.filter((s) => s.active);
  return {
    monthly: round2(active.reduce((t, s) => t + monthlyCost(s), 0)),
    annual: round2(active.reduce((t, s) => t + annualCost(s), 0)),
    count: active.length,
  };
}

/** Roll a renewal date forward until it is today or later. */
export function nextRenewalDate(s: Subscription, now = new Date()): string {
  let d = parseISO(s.nextRenewal);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let guard = 0;
  while (d < today && guard++ < 1000) {
    switch (s.frequency) {
      case "weekly":
        d.setDate(d.getDate() + 7);
        break;
      case "fortnightly":
        d.setDate(d.getDate() + 14);
        break;
      case "monthly":
        d = addMonths(d, 1);
        break;
      case "quarterly":
        d = addMonths(d, 3);
        break;
      case "yearly":
        d = addMonths(d, 12);
        break;
    }
  }
  return toISO(d);
}

export function upcomingRenewals(subs: Subscription[], withinDays = 30, now = new Date()) {
  return subs
    .filter((s) => s.active)
    .map((s) => ({ sub: s, date: nextRenewalDate(s, now) }))
    .map((r) => ({ ...r, inDays: daysBetween(now, parseISO(r.date)) }))
    .filter((r) => r.inDays <= withinDays)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/* ------------------------------ Overview KPIs ----------------------------- */

export function overviewKpis(data: FinanceData, now = new Date()) {
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -1));
  const cur = txInMonth(data.transactions, thisMonth);
  // Compare like with like: last month up to the same day of the month.
  const sameDay = String(now.getDate()).padStart(2, "0");
  const prev = txInMonth(data.transactions, lastMonth).filter((t) => t.date.slice(8, 10) <= sameDay);

  let income = sumBy(cur, "income");
  const usingAssumption = income === 0 && data.settings.monthlyIncomeAssumption > 0;
  if (usingAssumption) income = data.settings.monthlyIncomeAssumption;
  const expenses = sumBy(cur, "expense");
  const net = round2(income - expenses);
  const savingsRate = income > 0 ? (net / income) * 100 : 0;

  const prevIncome = sumBy(prev, "income");
  const prevExpenses = sumBy(prev, "expense");

  const nw = netWorthSummary(data);
  const history = netWorthHistory(data, null);
  const monthAgo = toISO(addMonths(now, -1));
  const prior = [...history].reverse().find((p) => p.date <= monthAgo);

  return {
    ...nw,
    income,
    expenses,
    net,
    savingsRate,
    usingAssumption,
    incomeChange: pctChange(income, prevIncome),
    expenseChange: pctChange(expenses, prevExpenses),
    netWorthChange: prior ? round2(nw.netWorth - prior.netWorth) : null,
  };
}

function pctChange(cur: number, prev: number) {
  if (prev === 0) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}
