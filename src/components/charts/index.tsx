"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS } from "@/lib/constants";
import { formatDate, formatMonth, formatMoney, formatPercent } from "@/lib/format";
import type { MonthlyRow } from "@/lib/finance";
import type { DateFormatPref } from "@/lib/types";
import { cn } from "@/lib/cn";

const AXIS = { fill: "var(--faint)", fontSize: 11 };

interface TipRow {
  name: string;
  value: number;
  color: string;
  format?: "money" | "percent";
}

function TooltipBox({ title, rows, currency }: { title: string; rows: TipRow[]; currency: string }) {
  return (
    <div className="min-w-44 rounded-xl border border-line-strong bg-surface-2/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur">
      <p className="mb-1.5 font-medium text-fg">{title}</p>
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-2 rounded-full" style={{ background: r.color }} />
              {r.name}
            </span>
            <span className="num font-medium text-fg">
              {r.format === "percent" ? formatPercent(r.value) : formatMoney(r.value, currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const moneyTick = (currency: string) => (v: number) => formatMoney(v, currency, { compact: true });

/* ------------------------------ Net worth area ---------------------------- */

export function NetWorthChart({
  data,
  currency,
  dateFormat,
  height = 280,
}: {
  data: { date: string; netWorth: number; assets: number; liabilities: number }[];
  currency: string;
  dateFormat: DateFormatPref;
  height?: number;
}) {
  return (
    <div style={{ height }} role="img" aria-label="Net worth over time chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="nwFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            minTickGap={32}
            tickFormatter={(d: string) => formatMonth(d.slice(0, 7))}
          />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={moneyTick(currency)} domain={["auto", "auto"]} />
          <Tooltip
            cursor={{ stroke: "var(--line-strong)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof data)[number];
              return (
                <TooltipBox
                  title={formatDate(p.date, dateFormat)}
                  currency={currency}
                  rows={[
                    { name: "Net worth", value: p.netWorth, color: "#34d399" },
                    { name: "Assets", value: p.assets, color: "#60a5fa" },
                    { name: "Liabilities", value: p.liabilities, color: "#f87171" },
                  ]}
                />
              );
            }}
          />
          <Area type="monotone" dataKey="netWorth" stroke="#34d399" strokeWidth={2} fill="url(#nwFill)" activeDot={{ r: 4, strokeWidth: 0 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------------- Income vs expenses -------------------------- */

export function IncomeExpenseChart({ rows, currency, height = 280 }: { rows: MonthlyRow[]; currency: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Income versus expenses by month chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(m: string) => formatMonth(m)} minTickGap={8} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={moneyTick(currency)} />
          <Tooltip
            cursor={{ fill: "var(--grid)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as MonthlyRow;
              return (
                <TooltipBox
                  title={formatMonth(r.month, true)}
                  currency={currency}
                  rows={[
                    { name: "Income", value: r.income, color: "#34d399" },
                    { name: "Expenses", value: r.expenses, color: "#64748b" },
                    { name: "Net", value: r.net, color: r.net >= 0 ? "#2dd4bf" : "#f87171" },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="income" fill="#34d399" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="expenses" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ----------------------------- Savings trend ------------------------------ */

export function SavingsChart({ rows, currency, height = 260 }: { rows: MonthlyRow[]; currency: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Monthly savings and savings rate chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(m: string) => formatMonth(m)} minTickGap={8} />
          <YAxis yAxisId="l" tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={moneyTick(currency)} />
          <YAxis yAxisId="r" orientation="right" tick={AXIS} tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip
            cursor={{ fill: "var(--grid)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as MonthlyRow;
              return (
                <TooltipBox
                  title={formatMonth(r.month, true)}
                  currency={currency}
                  rows={[
                    { name: "Saved", value: r.net, color: r.net >= 0 ? "#2dd4bf" : "#f87171" },
                    { name: "Savings rate", value: r.savingsRate, color: "#a78bfa", format: "percent" },
                  ]}
                />
              );
            }}
          />
          <Bar yAxisId="l" dataKey="net" radius={[4, 4, 0, 0]} maxBarSize={26}>
            {rows.map((r) => (
              <Cell key={r.month} fill={r.net >= 0 ? "#2dd4bf" : "#f87171"} fillOpacity={0.85} />
            ))}
          </Bar>
          <Line yAxisId="r" type="monotone" dataKey="savingsRate" stroke="#a78bfa" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/* --------------------------------- Donut --------------------------------- */

export function DonutChart({
  items,
  currency,
  centerLabel,
  height = 220,
  maxSlices = 7,
}: {
  items: { name: string; value: number }[];
  currency: string;
  centerLabel: string;
  height?: number;
  maxSlices?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, maxSlices);
  const rest = sorted.slice(maxSlices).reduce((s, i) => s + i.value, 0);
  const data = rest > 0 ? [...top, { name: "Other", value: rest }] : top;
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = active !== null ? data[active] : null;

  return (
    <div className="@container"><div className="flex flex-col items-center gap-5 @[420px]:flex-row @[420px]:items-center">
      <div className="relative shrink-0" style={{ width: height, height }} role="img" aria-label={`${centerLabel} breakdown chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="70%"
              outerRadius="96%"
              paddingAngle={1.5}
              stroke="none"
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={CHART_COLORS[i % CHART_COLORS.length]} opacity={active === null || active === i ? 1 : 0.35} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[11px] text-muted">{shown ? shown.name : centerLabel}</p>
            <p className="num text-lg font-semibold">{formatMoney(shown ? shown.value : total, currency, { cents: false })}</p>
            {shown && total > 0 && <p className="num text-[11px] text-muted">{formatPercent((shown.value / total) * 100)}</p>}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {data.map((d, i) => (
          <li
            key={d.name}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            className={cn("flex items-center justify-between gap-3 rounded-md px-2 py-1 text-[13px] transition-colors", active === i && "bg-surface-2")}
          >
            <span className="flex min-w-0 items-center gap-2 text-muted">
              <span className="size-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="num shrink-0 text-fg">
              {formatMoney(d.value, currency, { cents: false })}
              <span className="ml-2 inline-block w-11 text-right text-faint">{total > 0 ? formatPercent((d.value / total) * 100, 0) : "—"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div></div>
  );
}

/* --------------------------- Portfolio history ---------------------------- */

export function PortfolioChart({
  data,
  currency,
  height = 280,
}: {
  data: { month: string; value: number; invested: number }[];
  currency: string;
  height?: number;
}) {
  return (
    <div style={{ height }} role="img" aria-label="Portfolio value over time chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="pfFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(m: string) => formatMonth(m)} minTickGap={16} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={moneyTick(currency)} domain={[(min: number) => Math.max(0, Math.floor((min * 0.85) / 1000) * 1000), "auto"]} />
          <Tooltip
            cursor={{ stroke: "var(--line-strong)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof data)[number];
              return (
                <TooltipBox
                  title={formatMonth(p.month, true)}
                  currency={currency}
                  rows={[
                    { name: "Value", value: p.value, color: "#60a5fa" },
                    { name: "Invested", value: p.invested, color: "#94a3b8" },
                    { name: "Gain / loss", value: p.value - p.invested, color: p.value >= p.invested ? "#34d399" : "#f87171" },
                  ]}
                />
              );
            }}
          />
          <Area type="stepAfter" dataKey="invested" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.5} fill="none" />
          <Area type="monotone" dataKey="value" stroke="#60a5fa" strokeWidth={2} fill="url(#pfFill)" activeDot={{ r: 4, strokeWidth: 0 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------------------- Budget history ------------------------------ */

export function BudgetHistoryChart({
  rows,
  currency,
  height = 240,
}: {
  rows: { month: string; budgeted: number; spent: number }[];
  currency: string;
  height?: number;
}) {
  return (
    <div style={{ height }} role="img" aria-label="Budget versus actual spending by month chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(m: string) => formatMonth(m)} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={moneyTick(currency)} />
          <Tooltip
            cursor={{ fill: "var(--grid)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipBox
                  title={formatMonth(r.month, true)}
                  currency={currency}
                  rows={[
                    { name: "Budgeted", value: r.budgeted, color: "#475569" },
                    { name: "Spent", value: r.spent, color: r.spent > r.budgeted ? "#f87171" : "#34d399" },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="budgeted" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={24} />
          <Bar dataKey="spent" radius={[4, 4, 0, 0]} maxBarSize={24}>
            {rows.map((r) => (
              <Cell key={r.month} fill={r.spent > r.budgeted ? "#f87171" : "#34d399"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
