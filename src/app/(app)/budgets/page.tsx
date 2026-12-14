"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Pencil, PiggyBank, Plus, Trash2 } from "lucide-react";
import { BudgetHistoryChart } from "@/components/charts";
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, FormActions, Input, Modal, PageHeader, Progress, Select, StatCard } from "@/components/ui";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { budgetProgress, spendingByCategory, txInMonth, type BudgetProgress } from "@/lib/finance";
import { addMonths, formatMonth, formatMoney, formatPercent, monthKey, uid } from "@/lib/format";
import { budgetSchema, type BudgetInput } from "@/lib/schemas";
import type { Budget } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";
import { useToast } from "@/providers/toast-provider";
import { cn } from "@/lib/cn";

const shiftMonth = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(addMonths(new Date(y, m - 1, 1), n));
};

export default function BudgetsPage() {
  const { data, add, remove } = useFinance();
  const toast = useToast();
  const { currency } = data.settings;
  const [month, setMonth] = useState(monthKey(new Date()));
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);
  const [copying, setCopying] = useState(false);

  const progress = useMemo(() => budgetProgress(data.budgets, data.transactions, month), [data.budgets, data.transactions, month]);
  const totals = useMemo(() => {
    const limit = progress.reduce((s, p) => s + p.budget.limit, 0);
    const spent = progress.reduce((s, p) => s + p.spent, 0);
    return { limit, spent, remaining: limit - spent, pct: limit > 0 ? (spent / limit) * 100 : 0 };
  }, [progress]);

  const unbudgeted = useMemo(() => {
    const budgeted = new Set(progress.map((p) => p.budget.category));
    return spendingByCategory(txInMonth(data.transactions, month)).filter((c) => !budgeted.has(c.name));
  }, [data.transactions, month, progress]);

  const history = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)).map((m) => {
      const p = budgetProgress(data.budgets, data.transactions, m);
      return { month: m, budgeted: p.reduce((s, x) => s + x.budget.limit, 0), spent: p.reduce((s, x) => s + x.spent, 0) };
    }).filter((r) => r.budgeted > 0);
  }, [data.budgets, data.transactions, month]);

  const alerts = progress.filter((p) => p.status !== "ok");
  const prevMonth = shiftMonth(month, -1);
  const prevBudgets = data.budgets.filter((b) => b.month === prevMonth);
  const isCurrent = month === monthKey(new Date());

  const copyPrevious = async () => {
    const existing = new Set(progress.map((p) => p.budget.category));
    const toAdd = prevBudgets.filter((b) => !existing.has(b.category)).map((b) => ({ ...b, id: uid(), month }));
    if (!toAdd.length) return toast.show("All of last month's budgets already exist here.", "info");
    setCopying(true);
    if (await add("budgets", toAdd)) toast.show(`Copied ${toAdd.length} budgets from ${formatMonth(prevMonth, true)}`, "success");
    setCopying(false);
  };

  return (
    <>
      <PageHeader
        title="Budgets"
        description="Set monthly limits by category and track how you're tracking."
        actions={
          <>
            <div className="flex items-center rounded-lg border border-line bg-surface-2">
              <Button size="icon" variant="ghost" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft className="size-4" /></Button>
              <span className="min-w-32 text-center text-sm font-medium" aria-live="polite">{formatMonth(month, true)}</span>
              <Button size="icon" variant="ghost" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight className="size-4" /></Button>
            </div>
            {!isCurrent && <Button variant="ghost" onClick={() => setMonth(monthKey(new Date()))}>This month</Button>}
            <Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>New budget</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total budgeted" value={formatMoney(totals.limit, currency, { cents: false })} />
        <StatCard label="Spent" value={formatMoney(totals.spent, currency, { cents: false })} sub={<span className="text-faint">{formatPercent(totals.pct, 0)} of budget</span>} />
        <StatCard label={totals.remaining >= 0 ? "Remaining" : "Over budget"} value={formatMoney(Math.abs(totals.remaining), currency, { cents: false })} tone={totals.remaining >= 0 ? "positive" : "negative"} />
        <StatCard label="Alerts" value={alerts.length} tone={alerts.some((a) => a.status === "over") ? "negative" : undefined}
          sub={<span className="text-faint">{alerts.filter((a) => a.status === "over").length} over · {alerts.filter((a) => a.status === "warning").length} close</span>} />
      </div>

      {alerts.length > 0 && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p className="text-muted">
            {alerts.map((a, i) => (
              <span key={a.budget.id}>
                {i > 0 && " · "}
                <span className="text-fg">{a.budget.category}</span>{" "}
                {a.status === "over" ? `is ${formatMoney(-a.remaining, currency, { cents: false })} over` : `is at ${formatPercent(a.pct, 0)}`}
              </span>
            ))}
          </p>
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Category budgets"
            description={`${progress.length} categories budgeted for ${formatMonth(month, true)}`}
            action={prevBudgets.length > 0 && <Button size="sm" icon={Copy} onClick={copyPrevious} loading={copying}>Copy last month</Button>}
          />
          {progress.length === 0 ? (
            <EmptyState icon={PiggyBank} title={`No budgets for ${formatMonth(month, true)}`}
              description={prevBudgets.length ? "Copy last month's budgets or create new ones." : "Create a budget to set a spending limit for a category."}
              action={<div className="flex gap-2">{prevBudgets.length > 0 && <Button icon={Copy} onClick={copyPrevious} loading={copying}>Copy last month</Button>}<Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>New budget</Button></div>} />
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {progress.map((p) => (
                <BudgetRow key={p.budget.id} p={p} currency={currency}
                  onEdit={() => { setEditing(p.budget); setFormOpen(true); }} onDelete={() => setDeleting(p.budget)} />
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Budget history" description="Total budgeted vs spent, last 6 months" />
            <div className="p-3 pt-4">
              {history.length ? <BudgetHistoryChart rows={history} currency={currency} height={220} /> : <p className="px-2 py-10 text-center text-sm text-muted">No budget history yet.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Unbudgeted spending" description="Categories with spending but no limit" />
            <ul className="p-3">
              {unbudgeted.length === 0 ? (
                <li className="px-2 py-4 text-sm text-muted">Everything you spent on this month is budgeted.</li>
              ) : (
                unbudgeted.slice(0, 8).map((c) => (
                  <li key={c.name} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-surface-2">
                    <span className="text-muted">{c.name}</span>
                    <span className="num">{formatMoney(c.value, currency)}</span>
                  </li>
                ))
              )}
            </ul>
          </Card>
        </div>
      </div>

      <BudgetFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} month={month} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete budget?"
        message={<>The {deleting?.category} budget for {deleting && formatMonth(deleting.month, true)} will be removed. Your transactions aren't affected.</>}
        onConfirm={async () => { if (deleting) await remove("budgets", deleting.id); setDeleting(null); }} />
    </>
  );
}

function BudgetRow({ p, currency, onEdit, onDelete }: { p: BudgetProgress; currency: string; onEdit: () => void; onDelete: () => void }) {
  const tone = p.status === "over" ? "danger" : p.status === "warning" ? "warning" : "accent";
  return (
    <li className="group px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate font-medium">{p.budget.category}</p>
          {p.status === "over" && <Badge tone="danger">Over</Badge>}
          {p.status === "warning" && <Badge tone="warning">Close to limit</Badge>}
        </div>
        <div className="flex items-center gap-1">
          <p className="num text-sm">
            <span className="font-medium">{formatMoney(p.spent, currency, { cents: false })}</span>
            <span className="text-faint"> / {formatMoney(p.budget.limit, currency, { cents: false })}</span>
          </p>
          <div className="ml-2 flex opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
            <button onClick={onEdit} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${p.budget.category} budget`}><Pencil className="size-3.5" /></button>
            <button onClick={onDelete} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${p.budget.category} budget`}><Trash2 className="size-3.5" /></button>
          </div>
        </div>
      </div>
      <Progress value={p.pct} tone={tone} label={`${p.budget.category} budget used`} className="mt-2.5" />
      <p className={cn("num mt-1.5 text-xs", p.remaining < 0 ? "text-danger" : "text-muted")}>
        {p.remaining >= 0 ? `${formatMoney(p.remaining, currency)} left` : `${formatMoney(-p.remaining, currency)} over`} · {formatPercent(p.pct, 0)} used
      </p>
    </li>
  );
}

function BudgetFormModal({ open, onClose, editing, month }: { open: boolean; onClose: () => void; editing: Budget | null; month: string }) {
  const { data, add, update } = useFinance();
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<BudgetInput>({ resolver: zodResolver(budgetSchema) });

  useEffect(() => {
    if (open) reset(editing ? { month: editing.month, category: editing.category, limit: editing.limit } : { month, category: "Groceries", limit: NaN });
  }, [open, editing, month, reset]);

  const submit = handleSubmit(async (v) => {
    const clash = data.budgets.find((b) => b.month === v.month && b.category === v.category && b.id !== editing?.id);
    if (clash) return setError("category", { message: "This category already has a budget for that month" });
    const ok = editing ? await update("budgets", { ...editing, ...v }) : await add("budgets", { id: uid(), ...v });
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit budget" : "New budget"} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Month" error={errors.month?.message}>{(p) => <Input {...p} type="month" {...register("month")} />}</Field>
        <Field label="Category" error={errors.category?.message}>
          {(p) => <Select {...p} {...register("category")}>{EXPENSE_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}</Select>}
        </Field>
        <Field label="Monthly limit (AUD)" error={errors.limit?.message}>
          {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" {...register("limit", { valueAsNumber: true })} />}
        </Field>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save" : "Create budget"} />
      </form>
    </Modal>
  );
}
