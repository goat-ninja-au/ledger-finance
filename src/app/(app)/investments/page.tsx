"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, LineChart, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { DonutChart, PortfolioChart } from "@/components/charts";
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, FormActions, Input, Modal, PageHeader, RangeTabs, Select, StatCard, Textarea } from "@/components/ui";
import { HOLDING_TYPES } from "@/lib/constants";
import { allocationByType, holdingValue, portfolioHistory, portfolioSummary, resolveRangeMonths } from "@/lib/finance";
import { formatDate, formatMoney, formatNumber, formatPercent, todayISO, uid } from "@/lib/format";
import { holdingSchema, priceUpdateSchema, type HoldingInput, type PriceUpdateInput } from "@/lib/schemas";
import type { Holding, HoldingType, RangeKey } from "@/lib/types";
import { cn } from "@/lib/cn";
import { useFinance } from "@/providers/finance-provider";
import { useToast } from "@/providers/toast-provider";

export default function InvestmentsPage() {
  const { data, remove } = useFinance();
  const { currency, dateFormat } = data.settings;
  const [range, setRange] = useState<RangeKey>("12m");
  const [typeFilter, setTypeFilter] = useState<"all" | HoldingType>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [pricing, setPricing] = useState<Holding | null>(null);
  const [deleting, setDeleting] = useState<Holding | null>(null);

  const summary = useMemo(() => portfolioSummary(data.holdings), [data.holdings]);
  const allocation = useMemo(
    () => allocationByType(data.holdings).map((a) => ({ name: HOLDING_TYPES[a.type as HoldingType], value: a.value })),
    [data.holdings],
  );
  const months = useMemo(() => resolveRangeMonths(data, range), [data, range]);
  const history = useMemo(() => portfolioHistory(data.holdings, data.pricePoints, months).filter((h) => h.value > 0), [data.holdings, data.pricePoints, months]);
  const visible = data.holdings
    .filter((h) => typeFilter === "all" || h.type === typeFilter)
    .sort((a, b) => holdingValue(b) - holdingValue(a));

  return (
    <>
      <PageHeader title="Investments" description="Manually tracked holdings. Prices are what you enter — nothing here is live market data."
        actions={<Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add holding</Button>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Portfolio value" value={formatMoney(summary.value, currency, { cents: false })} />
        <StatCard label="Total invested" value={formatMoney(summary.invested, currency, { cents: false })} />
        <StatCard label="Unrealised P&L" value={formatMoney(summary.pnl, currency, { cents: false, sign: true })} tone={summary.pnl >= 0 ? "positive" : "negative"} />
        <StatCard label="Return" value={formatPercent(summary.pct, 1, true)} tone={summary.pct >= 0 ? "positive" : "negative"} sub={<span className="text-faint">On cost base, before tax</span>} />
      </div>

      {data.holdings.length === 0 ? (
        <Card className="mt-4">
          <EmptyState icon={LineChart} title="No holdings yet" description="Add shares, ETFs, crypto or cash investments and record prices manually as they change."
            action={<Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Add holding</Button>} />
        </Card>
      ) : (
        <>
          <div className="mt-4 grid gap-4 xl:grid-cols-5">
            <Card className="xl:col-span-3">
              <CardHeader title="Investment history" description="Value based on your recorded prices; dashed line is amount invested" action={<RangeTabs value={range} onChange={setRange} />} />
              <div className="p-3 pt-4">
                {history.length > 1 ? <PortfolioChart data={history} currency={currency} /> : <p className="py-16 text-center text-sm text-muted">Record price updates over time to build your history.</p>}
              </div>
            </Card>
            <Card className="xl:col-span-2">
              <CardHeader title="Asset allocation" description="By investment type" />
              <div className="p-5"><DonutChart items={allocation} currency={currency} centerLabel="Portfolio" height={180} /></div>
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader title="Holdings" action={
              <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} className="h-8 w-40 text-[13px]" aria-label="Filter holdings by type">
                <option value="all">All types</option>
                {Object.entries(HOLDING_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            } />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Investment holdings</caption>
                <thead>
                  <tr className="border-y border-line text-left text-xs text-faint">
                    <th scope="col" className="px-5 py-2.5 font-normal">Holding</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right font-normal md:table-cell">Units</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right font-normal lg:table-cell">Price</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right font-normal sm:table-cell">Invested</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-normal">Value</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-normal">P&amp;L</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((h) => {
                    const value = holdingValue(h);
                    const pnl = value - h.costBase;
                    const pct = h.costBase > 0 ? (pnl / h.costBase) * 100 : 0;
                    return (
                      <tr key={h.id} className="group border-b border-line last:border-0 hover:bg-surface-2/60">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="num grid h-8 min-w-10 place-items-center rounded-lg bg-surface-3 px-1.5 text-[11px] font-semibold text-muted">{h.symbol || "—"}</span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{h.name}</p>
                              <p className="text-xs text-faint">{HOLDING_TYPES[h.type]} · priced {formatDate(h.priceDate, dateFormat)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="num hidden px-3 py-3 text-right text-muted md:table-cell">{formatNumber(h.units, 8)}</td>
                        <td className="num hidden px-3 py-3 text-right text-muted lg:table-cell">{formatMoney(h.price, currency)}</td>
                        <td className="num hidden px-3 py-3 text-right text-muted sm:table-cell">{formatMoney(h.costBase, currency, { cents: false })}</td>
                        <td className="num px-3 py-3 text-right font-medium">{formatMoney(value, currency, { cents: false })}</td>
                        <td className={cn("num px-3 py-3 text-right", pnl >= 0 ? "text-accent" : "text-danger")}>
                          <div>{formatMoney(pnl, currency, { cents: false, sign: true })}</div>
                          <div className="text-xs opacity-80">{formatPercent(pct, 1, true)}</div>
                        </td>
                        <td className="w-px whitespace-nowrap py-3 pr-4">
                          <div className="flex justify-end gap-0.5">
                            <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => setPricing(h)} aria-label={`Update price for ${h.name}`}><span className="hidden xl:inline">Price</span></Button>
                            <button onClick={() => { setEditing(h); setFormOpen(true); }} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${h.name}`}><Pencil className="size-3.5" /></button>
                            <button onClick={() => setDeleting(h)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${h.name}`}><Trash2 className="size-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="mt-3 flex items-start gap-2 text-xs text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Figures use your manually entered prices and cost base. They don't account for tax, CGT discounts, franking credits or fees beyond what you include. Not financial advice.
          </p>
        </>
      )}

      <HoldingFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
      <PriceModal holding={pricing} onClose={() => setPricing(null)} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete holding?"
        message={<>“{deleting?.name}” and its price history will be permanently removed.</>}
        onConfirm={async () => { if (deleting) await remove("holdings", deleting.id); setDeleting(null); }} />
    </>
  );
}

function HoldingFormModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Holding | null }) {
  const { add, update } = useFinance();
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<HoldingInput>({ resolver: zodResolver(holdingSchema) });

  useEffect(() => {
    if (!open) return;
    reset(editing ? { ...editing } : { name: "", symbol: "", type: "etf", units: NaN, costBase: NaN, price: NaN, priceDate: todayISO(), notes: "" });
  }, [open, editing, reset]);

  const units = watch("units");
  const price = watch("price");
  const preview = Number.isFinite(units) && Number.isFinite(price) ? units * price : null;

  const submit = handleSubmit(async (v) => {
    const rec = { ...v, symbol: v.symbol.toUpperCase() };
    let ok: boolean;
    if (editing) {
      ok = await update("holdings", { ...editing, ...rec });
      if (ok && (editing.price !== rec.price || editing.priceDate !== rec.priceDate)) {
        await add("pricePoints", { id: uid(), holdingId: editing.id, date: rec.priceDate, price: rec.price });
      }
    } else {
      const id = uid();
      ok = await add("holdings", { id, ...rec });
      if (ok) await add("pricePoints", { id: uid(), holdingId: id, date: rec.priceDate, price: rec.price });
    }
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit holding" : "Add holding"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" error={errors.name?.message} className="sm:col-span-2">{(p) => <Input {...p} placeholder="e.g. Vanguard Australian Shares" {...register("name")} />}</Field>
          <Field label="Code" error={errors.symbol?.message}>{(p) => <Input {...p} placeholder="VAS" className="uppercase" {...register("symbol")} />}</Field>
        </div>
        <Field label="Type" error={errors.type?.message}>
          {(p) => <Select {...p} {...register("type")}>{Object.entries(HOLDING_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Units held" error={errors.units?.message}>{(p) => <Input {...p} type="number" step="any" min="0" {...register("units", { valueAsNumber: true })} />}</Field>
          <Field label="Total invested (cost base)" hint="Including brokerage" error={errors.costBase?.message}>
            {(p) => <Input {...p} type="number" step="0.01" min="0" {...register("costBase", { valueAsNumber: true })} />}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current unit price" hint="Enter from your broker — not fetched live" error={errors.price?.message}>
            {(p) => <Input {...p} type="number" step="any" min="0" {...register("price", { valueAsNumber: true })} />}
          </Field>
          <Field label="Price as at" error={errors.priceDate?.message}>{(p) => <Input {...p} type="date" {...register("priceDate")} />}</Field>
        </div>
        {preview !== null && <p className="text-xs text-muted">Value: <span className="num text-fg">{formatMoney(preview, "AUD")}</span></p>}
        <Field label="Notes" error={errors.notes?.message}>{(p) => <Textarea {...p} rows={2} {...register("notes")} />}</Field>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save" : "Add holding"} />
      </form>
    </Modal>
  );
}

function PriceModal({ holding, onClose }: { holding: Holding | null; onClose: () => void }) {
  const { data, add, update } = useFinance();
  const toast = useToast();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<PriceUpdateInput>({ resolver: zodResolver(priceUpdateSchema) });
  useEffect(() => {
    if (holding) reset({ price: holding.price, date: todayISO() });
  }, [holding, reset]);

  const recent = holding
    ? data.pricePoints.filter((p) => p.holdingId === holding.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
    : [];

  const submit = handleSubmit(async (v) => {
    if (!holding) return;
    const ok = await add("pricePoints", { id: uid(), holdingId: holding.id, date: v.date, price: v.price });
    if (ok && v.date >= holding.priceDate) await update("holdings", { ...holding, price: v.price, priceDate: v.date });
    if (ok) {
      toast.show(`Price updated for ${holding.symbol || holding.name}`, "success");
      onClose();
    }
  });

  return (
    <Modal open={!!holding} onClose={onClose} title="Update price" description={holding?.name} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Unit price" error={errors.price?.message}>{(p) => <Input {...p} type="number" step="any" min="0" autoFocus {...register("price", { valueAsNumber: true })} />}</Field>
          <Field label="As at" error={errors.date?.message}>{(p) => <Input {...p} type="date" {...register("date")} />}</Field>
        </div>
        {recent.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-faint">Recent prices</p>
            <ul className="space-y-1 text-xs">
              {recent.map((p) => (
                <li key={p.id} className="num flex justify-between text-muted">
                  <span>{formatDate(p.date, data.settings.dateFormat)}</span>
                  <span className="text-fg">{formatMoney(p.price, data.settings.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-faint"><Badge>Manual</Badge> Ledger never fetches or invents market prices.</p>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel="Save price" />
      </form>
    </Modal>
  );
}
