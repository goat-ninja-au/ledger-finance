"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { DonutChart, IncomeExpenseChart, NetWorthChart, SavingsChart } from "@/components/charts";
import { TransactionFormModal } from "@/components/forms/transaction-form";
import { Badge, Button, Card, CardHeader, Change, EmptyState, PageHeader, RangeTabs, StatCard } from "@/components/ui";
import { HOLDING_TYPES } from "@/lib/constants";
import {
  allocationByType,
  netWorthSummary,
  monthlySeries,
  netWorthHistory,
  overviewKpis,
  resolveRangeMonths,
  spendingByCategory,
  groupBalances,
} from "@/lib/finance";
import { formatDate, formatMoney, formatPercent, toISO } from "@/lib/format";
import type { RangeKey } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";
import { TransactionRow } from "@/components/transaction-row";

export default function OverviewPage() {
  const { data } = useFinance();
  const { currency, dateFormat, dashboard } = data.settings;
  const [range, setRange] = useState<RangeKey>(dashboard.defaultRange);
  const [adding, setAdding] = useState(false);

  const k = useMemo(() => overviewKpis(data), [data]);
  const months = useMemo(() => resolveRangeMonths(data, range), [data, range]);
  const startISO = months.length ? `${months[0]}-01` : null;
  const series = useMemo(() => monthlySeries(data.transactions, months), [data.transactions, months]);
  const nwHistory = useMemo(() => netWorthHistory(data, startISO), [data, startISO]);
  const spending = useMemo(
    () => spendingByCategory(data.transactions.filter((t) => !startISO || t.date >= startISO)),
    [data.transactions, startISO],
  );
  const allocation = useMemo(() => {
    const nw = netWorthSummary(data);
    const manual = groupBalances(data.balances, "asset");
    const portfolio = data.settings.includePortfolioInNetWorth
      ? allocationByType(data.holdings).map((a) => ({ name: HOLDING_TYPES[a.type as keyof typeof HOLDING_TYPES], value: a.value }))
      : [];
    return { items: [...manual, ...portfolio], total: nw.assets };
  }, [data]);

  const rangeTotals = useMemo(() => {
    const inc = series.reduce((s, r) => s + r.income, 0);
    const exp = series.reduce((s, r) => s + r.expenses, 0);
    return { inc, exp, rate: inc > 0 ? ((inc - exp) / inc) * 100 : 0 };
  }, [series]);

  const hasTx = data.transactions.length > 0;
  const nowLabel = new Date().toLocaleDateString("en-AU", { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader
        title="Overview"
        description={`Your financial position as of ${formatDate(toISO(new Date()), dateFormat)}`}
        actions={
          <>
            <RangeTabs value={range} onChange={setRange} />
            <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Add transaction</Button>
          </>
        }
      />

      {/* Hero: net worth */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="relative overflow-hidden p-6 xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[13px] text-muted">Total net worth</p>
              <p className="num mt-1 text-4xl font-semibold tracking-tight sm:text-[44px]">{formatMoney(k.netWorth, currency)}</p>
              <p className="mt-2 text-[13px]">
                {k.netWorthChange === null ? (
                  <span className="text-faint">Not enough history yet</span>
                ) : (
                  <>
                    <span className={k.netWorthChange >= 0 ? "num font-medium text-accent" : "num font-medium text-danger"}>
                      {formatMoney(k.netWorthChange, currency, { sign: true })}
                    </span>{" "}
                    <span className="text-faint">in the last month</span>
                  </>
                )}
              </p>
            </div>
            <div className="flex gap-6 text-right">
              <div>
                <p className="text-[12px] text-muted">Assets</p>
                <p className="num mt-0.5 text-[15px] font-medium">{formatMoney(k.assets, currency, { cents: false })}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted">Liabilities</p>
                <p className="num mt-0.5 text-[15px] font-medium">{formatMoney(k.liabilities, currency, { cents: false })}</p>
              </div>
            </div>
          </div>
          {dashboard.showNetWorth && (
            <div className="-mx-2 mt-6">
              {nwHistory.length > 1 ? (
                <NetWorthChart data={nwHistory} currency={currency} dateFormat={dateFormat} height={240} />
              ) : (
                <EmptyState icon={Scale} title="No net worth history yet" description="Add assets and liabilities, then record snapshots to see your trend."
                  action={<Link href="/net-worth"><Button size="sm">Go to Net Worth</Button></Link>} className="py-8" />
              )}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-1">
          <StatCard label="Total assets" value={formatMoney(k.assets, currency, { cents: false })} icon={Landmark}
            sub={<MiniBreakdown items={allocation.items} total={k.assets} currency={currency} />} />
          <StatCard label="Total liabilities" value={formatMoney(k.liabilities, currency, { cents: false })} icon={Receipt}
            sub={<MiniBreakdown items={groupBalances(data.balances, "liability")} total={k.liabilities} currency={currency} tone="danger" />} />
        </div>
      </div>

      {/* Monthly KPIs */}
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label={`Income · ${nowLabel.split(" ")[0]}`}
          value={formatMoney(k.income, currency)}
          icon={ArrowDownRight}
          sub={k.usingAssumption ? <Badge tone="warning">Using income assumption</Badge> : <Change value={k.incomeChange} suffix="vs same day last month" />}
        />
        <StatCard label={`Expenses · ${nowLabel.split(" ")[0]}`} value={formatMoney(k.expenses, currency)} icon={ArrowUpRight} sub={<Change value={k.expenseChange} invert suffix="vs same day last month" />} />
        <StatCard
          label="Net cash flow"
          value={formatMoney(k.net, currency, { sign: true })}
          tone={k.net >= 0 ? "positive" : "negative"}
          icon={Wallet}
          sub={<span className="text-faint">Month to date</span>}
        />
        <StatCard
          label="Savings rate"
          value={formatPercent(k.savingsRate)}
          tone={k.savingsRate >= 0 ? undefined : "negative"}
          icon={PiggyBank}
          sub={<span className="text-faint">Range avg {formatPercent(rangeTotals.rate)}</span>}
        />
      </div>

      {/* Charts */}
      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        {dashboard.showIncomeExpense && (
          <Card className="xl:col-span-3">
            <CardHeader
              title="Income vs expenses"
              description={
                <span className="num">
                  {formatMoney(rangeTotals.inc, currency, { cents: false })} in · {formatMoney(rangeTotals.exp, currency, { cents: false })} out
                </span>
              }
              action={<Legend items={[["Income", "#34d399"], ["Expenses", "#475569"]]} />}
            />
            <div className="p-3 pt-4">
              {hasTx ? <IncomeExpenseChart rows={series} currency={currency} /> : <NoTx onAdd={() => setAdding(true)} />}
            </div>
          </Card>
        )}
        {dashboard.showSpending && (
          <Card className="xl:col-span-2">
            <CardHeader title="Spending by category" description="Hover a slice for detail" />
            <div className="p-5">
              {spending.length ? (
                <DonutChart items={spending} currency={currency} centerLabel="Total spent" height={180} maxSlices={6} />
              ) : (
                <EmptyState icon={Banknote} title="No spending in this range" className="py-10" />
              )}
            </div>
          </Card>
        )}
        {dashboard.showSavings && (
          <Card className="xl:col-span-3">
            <CardHeader title="Monthly savings" description="Amount saved and savings rate"
              action={<Legend items={[["Saved", "#2dd4bf"], ["Rate", "#a78bfa"]]} />} />
            <div className="p-3 pt-4">
              {hasTx ? <SavingsChart rows={series} currency={currency} /> : <NoTx onAdd={() => setAdding(true)} />}
            </div>
          </Card>
        )}
        {dashboard.showAllocation && (
          <Card className="xl:col-span-2">
            <CardHeader title="Asset allocation" description="Where your assets sit today" />
            <div className="p-5">
              {allocation.items.length ? (
                <DonutChart items={allocation.items} currency={currency} centerLabel="Total assets" height={180} maxSlices={6} />
              ) : (
                <EmptyState icon={TrendingUp} title="No assets recorded" className="py-10"
                  action={<Link href="/net-worth"><Button size="sm">Add assets</Button></Link>} />
              )}
            </div>
          </Card>
        )}
      </div>

      {/* Recent activity */}
      {dashboard.showRecent && (
        <Card className="mt-4">
          <CardHeader
            title="Recent activity"
            action={
              <div className="flex gap-2">
                <Link href="/transactions"><Button size="sm" variant="ghost">View all</Button></Link>
                <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>Add</Button>
              </div>
            }
          />
          <div className="mt-3">
            {hasTx ? (
              <table className="w-full text-sm">
                <caption className="sr-only">Most recent transactions</caption>
                <thead>
                  <tr className="border-y border-line text-left text-xs text-faint">
                    <th scope="col" className="px-5 py-2.5 font-normal">Transaction</th>
                    <th scope="col" className="hidden px-3 py-2.5 font-normal md:table-cell">Category</th>
                    <th scope="col" className="hidden px-3 py-2.5 font-normal sm:table-cell">Date</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-normal">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.slice(0, 8).map((t) => (
                    <TransactionRow key={t.id} t={t} currency={currency} dateFormat={dateFormat} />
                  ))}
                </tbody>
              </table>
            ) : (
              <NoTx onAdd={() => setAdding(true)} />
            )}
          </div>
        </Card>
      )}

      <TransactionFormModal open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function MiniBreakdown({ items, total, currency, tone = "accent" }: { items: { name: string; value: number }[]; total: number; currency: string; tone?: "accent" | "danger" }) {
  const top = [...items].sort((a, b) => b.value - a.value).slice(0, 3);
  if (!top.length) return <span className="text-faint">Nothing recorded yet</span>;
  return (
    <ul className="mt-2 hidden space-y-2 xl:block">
      {top.map((i) => (
        <li key={i.name}>
          <div className="flex justify-between gap-2 text-[12px]">
            <span className="truncate text-muted">{i.name}</span>
            <span className="num text-fg">{formatMoney(i.value, currency, { cents: false })}</span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-3">
            <div className={tone === "accent" ? "h-full rounded-full bg-accent/70" : "h-full rounded-full bg-danger/70"} style={{ width: `${total > 0 ? (i.value / total) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex gap-3 text-xs text-muted">
      {items.map(([l, c]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}

function NoTx({ onAdd }: { onAdd: () => void }) {
  return (
    <EmptyState icon={Receipt} title="No transactions yet" description="Add your first transaction or import a CSV from your bank."
      action={<Button size="sm" variant="primary" icon={Plus} onClick={onAdd}>Add transaction</Button>} className="py-10" />
  );
}
