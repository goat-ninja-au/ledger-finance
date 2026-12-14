"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BellRing, Pause, Pencil, Play, Plus, Repeat, Trash2 } from "lucide-react";
import { DonutChart } from "@/components/charts";
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, Field, FormActions, Input, Modal, PageHeader, Select, StatCard, Toggle } from "@/components/ui";
import { FREQUENCIES, SUBSCRIPTION_CATEGORIES } from "@/lib/constants";
import { annualCost, monthlyCost, nextRenewalDate, subscriptionTotals, upcomingRenewals } from "@/lib/finance";
import { daysBetween, formatDate, formatMoney, parseISO, todayISO, uid } from "@/lib/format";
import { subscriptionSchema, type SubscriptionInput } from "@/lib/schemas";
import type { Subscription } from "@/lib/types";
import { cn } from "@/lib/cn";
import { useFinance } from "@/providers/finance-provider";

export default function SubscriptionsPage() {
  const { data, update, remove } = useFinance();
  const { currency, dateFormat } = data.settings;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [deleting, setDeleting] = useState<Subscription | null>(null);

  const totals = useMemo(() => subscriptionTotals(data.subscriptions), [data.subscriptions]);
  const upcoming = useMemo(() => upcomingRenewals(data.subscriptions, 30), [data.subscriptions]);
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data.subscriptions) if (s.active) map.set(s.category, (map.get(s.category) ?? 0) + monthlyCost(s));
    return [...map.entries()].map(([name, value]) => ({ name, value }));
  }, [data.subscriptions]);
  const sorted = [...data.subscriptions].sort((a, b) => Number(b.active) - Number(a.active) || monthlyCost(b) - monthlyCost(a));

  return (
    <>
      <PageHeader title="Subscriptions" description="Recurring payments, what they cost you, and what's renewing soon."
        actions={<Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add subscription</Button>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Monthly cost" value={formatMoney(totals.monthly, currency)} />
        <StatCard label="Annual cost" value={formatMoney(totals.annual, currency, { cents: false })} />
        <StatCard label="Active subscriptions" value={totals.count} sub={<span className="text-faint">{data.subscriptions.length - totals.count} paused</span>} />
        <StatCard label="Renewing in 7 days" value={upcoming.filter((u) => u.inDays <= 7).length} />
      </div>

      {data.subscriptions.length === 0 ? (
        <Card className="mt-4">
          <EmptyState icon={Repeat} title="No subscriptions tracked" description="Add streaming, software, gym memberships and other recurring payments."
            action={<Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Add subscription</Button>} />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="All subscriptions" description="Costs normalised to monthly and annual" />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Subscriptions</caption>
                <thead>
                  <tr className="border-y border-line text-left text-xs text-faint">
                    <th scope="col" className="px-5 py-2.5 font-normal">Service</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right font-normal sm:table-cell">Billed</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-normal">Monthly</th>
                    <th scope="col" className="hidden px-3 py-2.5 text-right font-normal md:table-cell">Annual</th>
                    <th scope="col" className="hidden px-3 py-2.5 font-normal lg:table-cell">Next renewal</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s) => (
                    <tr key={s.id} className={cn("group border-b border-line last:border-0 hover:bg-surface-2/60", !s.active && "opacity-55")}>
                      <td className="px-5 py-3">
                        <p className="font-medium">{s.name}</p>
                        <p className="flex items-center gap-1.5 text-xs text-faint">{s.category}{!s.active && <Badge>Paused</Badge>}</p>
                      </td>
                      <td className="num hidden px-3 py-3 text-right text-muted sm:table-cell">
                        {formatMoney(s.amount, currency)} <span className="text-faint">/ {FREQUENCIES[s.frequency].label.toLowerCase()}</span>
                      </td>
                      <td className="num px-3 py-3 text-right font-medium">{formatMoney(monthlyCost(s), currency)}</td>
                      <td className="num hidden px-3 py-3 text-right text-muted md:table-cell">{formatMoney(annualCost(s), currency)}</td>
                      <td className="num hidden px-3 py-3 text-muted lg:table-cell">{s.active ? formatDate(nextRenewalDate(s), dateFormat) : "—"}</td>
                      <td className="w-px whitespace-nowrap py-3 pr-4">
                        <div className="flex justify-end gap-0.5">
                          <button onClick={() => update("subscriptions", { ...s, active: !s.active })} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg"
                            aria-label={s.active ? `Pause ${s.name}` : `Resume ${s.name}`} title={s.active ? "Pause" : "Resume"}>
                            {s.active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                          </button>
                          <button onClick={() => { setEditing(s); setFormOpen(true); }} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${s.name}`}><Pencil className="size-3.5" /></button>
                          <button onClick={() => setDeleting(s)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${s.name}`}><Trash2 className="size-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Upcoming renewals" description="Next 30 days" />
              <ul className="p-3">
                {upcoming.length === 0 ? <li className="px-2 py-6 text-center text-sm text-muted">Nothing renews in the next 30 days.</li> : upcoming.map((u) => (
                  <li key={u.sub.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BellRing className={cn("size-4 shrink-0", u.inDays <= 3 ? "text-warning" : "text-faint")} aria-hidden />
                      <div className="min-w-0">
                        <p className="truncate text-sm">{u.sub.name}</p>
                        <p className="num text-xs text-faint">{formatDate(u.date, dateFormat)} · {u.inDays === 0 ? "today" : u.inDays === 1 ? "tomorrow" : `in ${u.inDays} days`}</p>
                      </div>
                    </div>
                    <span className="num text-sm font-medium">{formatMoney(u.sub.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            {byCategory.length > 0 && (
              <Card>
                <CardHeader title="Monthly cost by category" />
                <div className="p-5"><DonutChart items={byCategory} currency={currency} centerLabel="Per month" height={160} /></div>
              </Card>
            )}
          </div>
        </div>
      )}

      <SubscriptionFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete subscription?"
        message={<>“{deleting?.name}” will be removed. Tip: pause it instead if you might resume it.</>}
        onConfirm={async () => { if (deleting) await remove("subscriptions", deleting.id); setDeleting(null); }} />
    </>
  );
}

function SubscriptionFormModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Subscription | null }) {
  const { add, update } = useFinance();
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<SubscriptionInput>({ resolver: zodResolver(subscriptionSchema) });
  useEffect(() => {
    if (!open) return;
    reset(editing ? { ...editing } : { name: "", amount: NaN, frequency: "monthly", nextRenewal: todayISO(), category: "Streaming", active: true });
  }, [open, editing, reset]);
  const amount = watch("amount");
  const frequency = watch("frequency");
  const nextRenewal = watch("nextRenewal");
  const preview = Number.isFinite(amount) && frequency ? (amount * FREQUENCIES[frequency].perYear) / 12 : null;
  const pastDate = nextRenewal && daysBetween(new Date(), parseISO(nextRenewal)) < 0;

  const submit = handleSubmit(async (v) => {
    const ok = editing ? await update("subscriptions", { ...editing, ...v }) : await add("subscriptions", { id: uid(), ...v });
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit subscription" : "Add subscription"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name?.message}>{(p) => <Input {...p} placeholder="e.g. Netflix" {...register("name")} />}</Field>
          <Field label="Category" error={errors.category?.message}>
            {(p) => <Select {...p} {...register("category")}>{SUBSCRIPTION_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount per payment" error={errors.amount?.message}>{(p) => <Input {...p} type="number" step="0.01" min="0" {...register("amount", { valueAsNumber: true })} />}</Field>
          <Field label="Billing frequency" error={errors.frequency?.message}>
            {(p) => <Select {...p} {...register("frequency")}>{Object.entries(FREQUENCIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}
          </Field>
        </div>
        <Field label="Next renewal date" error={errors.nextRenewal?.message} hint={pastDate ? "Past dates roll forward automatically by the billing frequency." : undefined}>
          {(p) => <Input {...p} type="date" {...register("nextRenewal")} />}
        </Field>
        {preview !== null && <p className="num text-xs text-muted">≈ {formatMoney(preview, "AUD")} per month · {formatMoney(preview * 12, "AUD")} per year</p>}
        <Toggle label="Active" description="Paused subscriptions don't count towards totals" checked={watch("active") ?? true} onChange={(v) => setValue("active", v)} />
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save" : "Add subscription"} />
      </form>
    </Modal>
  );
}
