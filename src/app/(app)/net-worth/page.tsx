"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, GraduationCap, Landmark, Link2, Pencil, Plus, Scale, ShieldCheck, Trash2 } from "lucide-react";
import { NetWorthChart } from "@/components/charts";
import { Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, FormActions, Input, Modal, PageHeader, RangeTabs, Segmented, Select, StatCard, Textarea } from "@/components/ui";
import { balanceCategories } from "@/lib/constants";
import { netWorthHistory, netWorthSummary, rangeStart } from "@/lib/finance";
import { formatMoney, formatPercent, toISO, uid } from "@/lib/format";
import { balanceSchema, type BalanceInput } from "@/lib/schemas";
import type { BalanceItem, BalanceKind, RangeKey } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";

export default function NetWorthPage() {
  const { data, remove, recordSnapshot } = useFinance();
  const { currency, dateFormat, fyStartMonth } = data.settings;
  const [range, setRange] = useState<RangeKey>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BalanceItem | null>(null);
  const [newKind, setNewKind] = useState<BalanceKind>("asset");
  const [deleting, setDeleting] = useState<BalanceItem | null>(null);
  const [snapping, setSnapping] = useState(false);

  const nw = useMemo(() => netWorthSummary(data), [data]);
  const start = rangeStart(range, fyStartMonth);
  const history = useMemo(() => netWorthHistory(data, start ? toISO(start) : null), [data, start]);
  const first = history[0];
  const change = first && history.length > 1 ? nw.netWorth - first.netWorth : null;

  const supers = data.balances.filter((b) => b.category === "Superannuation");
  const hecs = data.balances.filter((b) => b.category === "HECS-HELP");
  const superTotal = supers.reduce((s, b) => s + b.balance, 0);
  const hecsTotal = hecs.reduce((s, b) => s + b.balance, 0);

  const openNew = (kind: BalanceKind) => { setEditing(null); setNewKind(kind); setFormOpen(true); };

  return (
    <>
      <PageHeader
        title="Net worth"
        description="Net worth = total assets − total liabilities"
        actions={
          <>
            <Button icon={Camera} loading={snapping} onClick={async () => { setSnapping(true); await recordSnapshot(); setSnapping(false); }}>Record snapshot</Button>
            <Button variant="primary" icon={Plus} onClick={() => openNew("asset")}>Add item</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Net worth" value={formatMoney(nw.netWorth, currency, { cents: false })} tone={nw.netWorth >= 0 ? "positive" : "negative"}
          sub={change !== null ? <span><span className={change >= 0 ? "text-accent" : "text-danger"}>{formatMoney(change, currency, { cents: false, sign: true })}</span> <span className="text-faint">over range</span></span> : undefined} />
        <StatCard label="Total assets" value={formatMoney(nw.assets, currency, { cents: false })} />
        <StatCard label="Total liabilities" value={formatMoney(nw.liabilities, currency, { cents: false })} />
        <StatCard label="Debt-to-asset ratio" value={nw.assets > 0 ? formatPercent((nw.liabilities / nw.assets) * 100) : "—"} />
      </div>

      <Card className="mt-4">
        <CardHeader title="Net worth history" description="Monthly snapshots (saved automatically each month) plus today's live figure" action={<RangeTabs value={range} onChange={setRange} />} />
        <div className="p-3 pt-4">
          {history.length > 1 ? <NetWorthChart data={history} currency={currency} dateFormat={dateFormat} /> : (
            <EmptyState icon={Scale} title="Not enough history yet" description="Snapshots are recorded once a month automatically. You can also record one now." className="py-10" />
          )}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <BalanceList kind="asset" items={data.balances.filter((b) => b.kind === "asset")} total={nw.assets} currency={currency}
          portfolio={data.settings.includePortfolioInNetWorth ? nw.portfolio : null}
          onAdd={() => openNew("asset")} onEdit={(b) => { setEditing(b); setFormOpen(true); }} onDelete={setDeleting} />
        <BalanceList kind="liability" items={data.balances.filter((b) => b.kind === "liability")} total={nw.liabilities} currency={currency}
          onAdd={() => openNew("liability")} onEdit={(b) => { setEditing(b); setFormOpen(true); }} onDelete={setDeleting} />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent"><ShieldCheck className="size-4" aria-hidden /></span>
            <div>
              <p className="text-sm font-medium">Superannuation</p>
              <p className="text-xs text-muted">{supers.length} fund{supers.length === 1 ? "" : "s"} tracked</p>
            </div>
            <p className="num ml-auto text-lg font-semibold">{formatMoney(superTotal, currency, { cents: false })}</p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Super is counted in your assets, but it's generally preserved until you reach preservation age and meet a condition of release.
            Update balances from your fund's statement or app. Add super as an asset with the “Superannuation” category.
          </p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-warning-soft text-warning"><GraduationCap className="size-4" aria-hidden /></span>
            <div>
              <p className="text-sm font-medium">HECS-HELP debt</p>
              <p className="text-xs text-muted">{hecs.length} loan{hecs.length === 1 ? "" : "s"} tracked</p>
            </div>
            <p className="num ml-auto text-lg font-semibold">{formatMoney(hecsTotal, currency, { cents: false })}</p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            HELP debts are indexed each 1 June and compulsory repayments are worked out through your tax return. Ledger doesn't calculate
            indexation or repayments — check your balance in myGov (ATO) and update it here.
          </p>
        </Card>
      </div>

      <BalanceFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} defaultKind={newKind} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.kind ?? "item"}?`}
        message={<>“{deleting?.name}” will be removed from your net worth. Past snapshots aren't changed.</>}
        onConfirm={async () => { if (deleting) await remove("balances", deleting.id); setDeleting(null); }} />
    </>
  );
}

function BalanceList({
  kind, items, total, currency, portfolio, onAdd, onEdit, onDelete,
}: {
  kind: BalanceKind; items: BalanceItem[]; total: number; currency: string; portfolio?: number | null;
  onAdd: () => void; onEdit: (b: BalanceItem) => void; onDelete: (b: BalanceItem) => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, BalanceItem[]>();
    for (const b of items) map.set(b.category, [...(map.get(b.category) ?? []), b]);
    return [...map.entries()].sort((a, b) => b[1].reduce((s, x) => s + x.balance, 0) - a[1].reduce((s, x) => s + x.balance, 0));
  }, [items]);
  const isAsset = kind === "asset";

  return (
    <Card>
      <CardHeader
        title={isAsset ? "Assets" : "Liabilities"}
        description={<span className="num">{formatMoney(total, currency)}</span>}
        action={<Button size="sm" icon={Plus} onClick={onAdd}>Add {isAsset ? "asset" : "liability"}</Button>}
      />
      <div className="mt-3">
        {items.length === 0 && !portfolio ? (
          <EmptyState icon={Landmark} title={`No ${isAsset ? "assets" : "liabilities"} yet`} className="py-10"
            description={isAsset ? "Bank accounts, super, property, vehicles…" : "Credit cards, loans, mortgages, HECS-HELP…"} />
        ) : (
          <ul>
            {groups.map(([cat, list]) => (
              <li key={cat} className="border-t border-line">
                <div className="flex items-center justify-between px-5 pb-1 pt-3 text-xs text-faint">
                  <span>{cat}</span>
                  <span className="num flex items-center">{formatMoney(list.reduce((s, b) => s + b.balance, 0), currency, { cents: false })}<span className="w-[60px]" aria-hidden /></span>
                </div>
                <ul>
                  {list.map((b) => (
                    <li key={b.id} className="group flex items-center justify-between gap-3 px-5 py-2 hover:bg-surface-2/60">
                      <div className="min-w-0">
                        <p className="truncate text-sm">{b.name}</p>
                        {b.notes && <p className="truncate text-xs text-faint">{b.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="num text-sm font-medium">{formatMoney(b.balance, currency)}</span>
                        <div className="ml-1 flex w-14 justify-end opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                          <button onClick={() => onEdit(b)} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${b.name}`}><Pencil className="size-3.5" /></button>
                          <button onClick={() => onDelete(b)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${b.name}`}><Trash2 className="size-3.5" /></button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {isAsset && portfolio !== null && portfolio !== undefined && portfolio > 0 && (
              <li className="border-t border-line">
                <div className="flex items-center justify-between gap-3 px-5 py-3">
                  <Link href="/investments" className="flex items-center gap-2 text-sm text-muted hover:text-fg">
                    <Link2 className="size-3.5" aria-hidden /> Investment portfolio <span className="text-xs text-faint">(linked)</span>
                  </Link>
                  <span className="num flex items-center text-sm font-medium">{formatMoney(portfolio, currency)}<span className="w-[60px]" aria-hidden /></span>
                </div>
              </li>
            )}
          </ul>
        )}
      </div>
    </Card>
  );
}

function BalanceFormModal({ open, onClose, editing, defaultKind }: { open: boolean; onClose: () => void; editing: BalanceItem | null; defaultKind: BalanceKind }) {
  const { add, update } = useFinance();
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<BalanceInput>({ resolver: zodResolver(balanceSchema) });
  const kind = watch("kind") ?? defaultKind;

  useEffect(() => {
    if (!open) return;
    reset(editing ? { ...editing } : { name: "", kind: defaultKind, category: balanceCategories(defaultKind)[0], balance: NaN, notes: "" });
  }, [open, editing, defaultKind, reset]);

  const submit = handleSubmit(async (v) => {
    const ok = editing ? await update("balances", { ...editing, ...v }) : await add("balances", { id: uid(), ...v });
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? `Edit ${editing.kind}` : `Add ${kind}`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {!editing && (
          <Segmented label="Item type" value={kind} onChange={(k) => { setValue("kind", k); setValue("category", balanceCategories(k)[0]); }}
            options={[{ value: "asset", label: "Asset" }, { value: "liability", label: "Liability" }]} />
        )}
        <Field label="Name" error={errors.name?.message}>{(p) => <Input {...p} placeholder={kind === "asset" ? "e.g. ING Savings" : "e.g. Credit card"} {...register("name")} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" error={errors.category?.message}>
            {(p) => <Select {...p} {...register("category")}>{balanceCategories(kind).map((c) => <option key={c}>{c}</option>)}</Select>}
          </Field>
          <Field label={kind === "asset" ? "Current value" : "Amount owed"} error={errors.balance?.message}>
            {(p) => <Input {...p} type="number" step="0.01" min="0" {...register("balance", { valueAsNumber: true })} />}
          </Field>
        </div>
        <Field label="Notes" error={errors.notes?.message} hint="Never store passwords or full account numbers here.">
          {(p) => <Textarea {...p} rows={2} {...register("notes")} />}
        </Field>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save" : "Add"} />
      </form>
    </Modal>
  );
}
