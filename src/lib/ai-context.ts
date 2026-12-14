// Builds a compact, factual summary of a user's finances for the AI assistant.
// All numbers are computed here deterministically so the model reasons over
// accurate figures instead of raw rows.
import {
  budgetProgress,
  monthlyCost,
  monthlySeries,
  monthsInRange,
  netWorthHistory,
  netWorthSummary,
  portfolioSummary,
  projectGoal,
  spendingByCategory,
  subscriptionTotals,
  sumBy,
  txBetween,
  txInMonth,
  nextRenewalDate,
  holdingValue,
} from "./finance";
import { FREQUENCIES } from "./constants";
import { addMonths, financialYearOf, formatMonth, monthKey, toISO } from "./format";
import type { FinanceData } from "./types";

const m = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function buildFinancialContext(data: FinanceData, now = new Date()): string {
  const lines: string[] = [];
  const push = (s = "") => lines.push(s);
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -1));
  const fy = financialYearOf(now, data.settings.fyStartMonth);
  const todayISO = toISO(now);
  const tx = data.transactions;

  push(`Today: ${todayISO}. Currency: ${data.settings.currency}. Current financial year: ${fy.label} (${fy.startISO} to ${fy.endISO}).`);
  if (data.settings.isDemo) push("NOTE: This is demo data, not the user's real finances.");
  push(`Transactions on record: ${tx.length}${tx.length ? ` (from ${tx[tx.length - 1].date} to ${tx[0].date})` : ""}.`);
  push();

  // This month / last month
  for (const [label, key] of [["This month", thisMonth], ["Last month", lastMonth]] as const) {
    const list = txInMonth(tx, key);
    const inc = sumBy(list, "income");
    const exp = sumBy(list, "expense");
    push(`## ${label} (${formatMonth(key, true)}${key === thisMonth ? ", month to date" : ""})`);
    push(`Income ${m(inc)}; expenses ${m(exp)}; net ${m(inc - exp)}; savings rate ${inc > 0 ? (((inc - exp) / inc) * 100).toFixed(1) : "n/a"}%.`);
    const cats = spendingByCategory(list).slice(0, 10);
    if (cats.length) push(`Spending by category: ${cats.map((c) => `${c.name} ${m(c.value)}`).join("; ")}.`);
    push();
  }

  // Year to date
  const calStart = `${now.getFullYear()}-01-01`;
  for (const [label, s, e] of [
    [`Calendar year ${now.getFullYear()} to date`, calStart, todayISO],
    [`Financial year ${fy.label} to date`, fy.startISO, todayISO],
  ] as const) {
    const list = txBetween(tx, s, e);
    const inc = sumBy(list, "income");
    const exp = sumBy(list, "expense");
    push(`## ${label}`);
    push(`Income ${m(inc)}; expenses ${m(exp)}; saved (income − expenses) ${m(inc - exp)}.`);
    const cats = spendingByCategory(list).slice(0, 8);
    if (cats.length) push(`Top spending: ${cats.map((c) => `${c.name} ${m(c.value)}`).join("; ")}.`);
    push();
  }

  // Monthly trend (last 12 months)
  const months = monthsInRange(new Date(now.getFullYear(), now.getMonth() - 11, 1), now);
  push("## Monthly cash flow, last 12 months (income / expenses / net)");
  for (const r of monthlySeries(tx, months)) push(`${r.month}: ${m(r.income)} / ${m(r.expenses)} / ${m(r.net)}`);
  push();

  // Net worth
  const nw = netWorthSummary(data);
  push("## Net worth");
  push(`Now: assets ${m(nw.assets)} (incl. investment portfolio ${m(nw.portfolio)}), liabilities ${m(nw.liabilities)}, net worth ${m(nw.netWorth)}.`);
  const hist = netWorthHistory(data, null);
  for (const back of [1, 3, 6, 12]) {
    const cutoff = toISO(addMonths(now, -back));
    const p = [...hist].reverse().find((h) => h.date <= cutoff);
    if (p) push(`${back} month(s) ago (${p.date}): net worth ${m(p.netWorth)} → change ${m(nw.netWorth - p.netWorth)}.`);
  }
  if (data.balances.length) {
    push("Items: " + data.balances.map((b) => `${b.name} [${b.kind}, ${b.category}] ${m(b.balance)}`).join("; ") + ".");
  }
  push();

  // Budgets
  const bp = budgetProgress(data.budgets, tx, thisMonth);
  push(`## Budgets for ${formatMonth(thisMonth, true)}`);
  if (!bp.length) push("No budgets set for this month.");
  for (const b of bp) {
    push(`${b.budget.category}: spent ${m(b.spent)} of ${m(b.budget.limit)} (${b.pct.toFixed(0)}%) — ${b.status === "over" ? "OVER budget" : b.status === "warning" ? "close to limit" : "within budget"}.`);
  }
  push();

  // Goals
  push("## Savings goals");
  if (!data.goals.length) push("No goals set.");
  for (const g of data.goals) {
    const p = projectGoal(g, now);
    push(
      `${g.name}: ${m(g.current)} of ${m(g.target)} (${p.pct.toFixed(0)}%), contributing ${m(g.monthlyContribution)}/month, ` +
        `target date ${g.targetDate ?? "none"}, ` +
        (p.monthsToGo === null ? "no contributions so completion can't be estimated" : `estimated completion ${p.estimatedDate} (~${p.monthsToGo} months)`) +
        (p.onTrack === false ? ", BEHIND target date" : p.onTrack ? ", on track" : "") +
        (p.requiredMonthly ? `, needs ${m(p.requiredMonthly)}/month to hit target date` : "") +
        ".",
    );
  }
  push();

  // Subscriptions
  const st = subscriptionTotals(data.subscriptions);
  push("## Subscriptions");
  push(`Active: ${st.count}, total ${m(st.monthly)}/month, ${m(st.annual)}/year.`);
  for (const s of data.subscriptions) {
    push(`${s.name} (${s.category}): ${m(s.amount)} ${FREQUENCIES[s.frequency].label.toLowerCase()} ≈ ${m(monthlyCost(s))}/month${s.active ? `, next renewal ${nextRenewalDate(s, now)}` : ", PAUSED"}.`);
  }
  push();

  // Investments
  const ps = portfolioSummary(data.holdings);
  push("## Investments (manually entered prices, not live)");
  push(`Value ${m(ps.value)}, invested ${m(ps.invested)}, unrealised P&L ${m(ps.pnl)} (${ps.pct.toFixed(1)}%).`);
  for (const h of data.holdings) push(`${h.name} ${h.symbol ? `(${h.symbol})` : ""} [${h.type}]: value ${m(holdingValue(h))}, cost ${m(h.costBase)}, price as at ${h.priceDate}.`);

  return lines.join("\n");
}

export const ASSISTANT_SYSTEM_PROMPT = `You are Ledger's financial assistant for an Australian user. You answer questions about the user's own financial data, which is provided below as pre-computed figures.

Rules:
- Use only the figures provided. Never invent transactions, balances or market prices. If the data doesn't answer the question, say so and suggest what to record.
- Be concise and specific: lead with the number, then one or two sentences of context. Use AUD formatting like $1,234.56 and Australian spelling.
- You may do simple arithmetic on the provided figures; show the working briefly when you do.
- You are not a licensed financial adviser or tax agent. Don't give personal financial product advice, and don't calculate official tax, HECS-HELP repayments or super obligations. For those, point to the ATO, myGov or a registered professional.
- The Australian financial year runs 1 July to 30 June.
- Format with short paragraphs or brief bullet lists. No headings.`;
