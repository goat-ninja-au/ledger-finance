"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClock, Car, Home, Pencil, PiggyBank, Plane, Plus, ShieldCheck, Target, Trash2, Wallet, type LucideIcon } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, FormActions, Input, Modal, PageHeader, Progress, Select, StatCard } from "@/components/ui";
import { GOAL_KINDS } from "@/lib/constants";
import { projectGoal } from "@/lib/finance";
import { formatDate, formatMoney, formatPercent, round2, uid } from "@/lib/format";
import { goalSchema, type GoalInput } from "@/lib/schemas";
import type { Goal, GoalKind } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";
import { useToast } from "@/providers/toast-provider";

const ICONS: Record<GoalKind, LucideIcon> = {
  emergency: ShieldCheck,
  car: Car,
  holiday: Plane,
  house: Home,
  general: PiggyBank,
  other: Target,
};

export default function GoalsPage() {
  const { data, remove } = useFinance();
  const { currency } = data.settings;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [contributing, setContributing] = useState<Goal | null>(null);

  const totals = useMemo(() => {
    const target = data.goals.reduce((s, g) => s + g.target, 0);
    const saved = data.goals.reduce((s, g) => s + Math.min(g.current, g.target), 0);
    const monthly = data.goals.reduce((s, g) => s + g.monthlyContribution, 0);
    return { target, saved, monthly, pct: target > 0 ? (saved / target) * 100 : 0 };
  }, [data.goals]);

  return (
    <>
      <PageHeader title="Savings goals" description="Track progress and see when you'll get there at your current pace."
        actions={<Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>New goal</Button>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total saved" value={formatMoney(totals.saved, currency, { cents: false })} tone="positive" />
        <StatCard label="Total targets" value={formatMoney(totals.target, currency, { cents: false })} />
        <StatCard label="Overall progress" value={formatPercent(totals.pct, 0)} />
        <StatCard label="Monthly contributions" value={formatMoney(totals.monthly, currency, { cents: false })} />
      </div>

      {data.goals.length === 0 ? (
        <Card className="mt-4">
          <EmptyState icon={Target} title="No savings goals yet" description="Create a goal like an emergency fund, a holiday or a house deposit."
            action={<Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Create a goal</Button>} />
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {data.goals.map((g) => (
            <GoalCard key={g.id} goal={g} currency={currency}
              onEdit={() => { setEditing(g); setFormOpen(true); }} onDelete={() => setDeleting(g)} onContribute={() => setContributing(g)} />
          ))}
        </div>
      )}

      <GoalFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />
      <ContributionModal goal={contributing} onClose={() => setContributing(null)} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete goal?"
        message={<>“{deleting?.name}” and its progress will be removed.</>}
        onConfirm={async () => { if (deleting) await remove("goals", deleting.id); setDeleting(null); }} />
    </>
  );
}

function GoalCard({ goal, currency, onEdit, onDelete, onContribute }: { goal: Goal; currency: string; onEdit: () => void; onDelete: () => void; onContribute: () => void }) {
  const { data } = useFinance();
  const p = projectGoal(goal);
  const Icon = ICONS[goal.kind];
  const done = p.remaining === 0;
  return (
    <Card className="group flex flex-col p-5 transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" aria-hidden /></span>
          <div className="min-w-0">
            <p className="truncate font-medium">{goal.name}</p>
            <p className="text-xs text-muted">{GOAL_KINDS[goal.kind]}</p>
          </div>
        </div>
        <div className="flex opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
          <button onClick={onEdit} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${goal.name}`}><Pencil className="size-3.5" /></button>
          <button onClick={onDelete} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${goal.name}`}><Trash2 className="size-3.5" /></button>
        </div>
      </div>

      <div className="mt-5 flex items-end justify-between">
        <p className="num text-2xl font-semibold tracking-tight">{formatMoney(goal.current, currency, { cents: false })}</p>
        <p className="num text-sm text-muted">of {formatMoney(goal.target, currency, { cents: false })}</p>
      </div>
      <Progress value={p.pct} label={`${goal.name} progress`} className="mt-3 h-2" />
      <div className="mt-2 flex justify-between text-xs">
        <span className="num font-medium text-accent">{formatPercent(p.pct, 0)}</span>
        <span className="num text-muted">{done ? "Goal reached" : `${formatMoney(p.remaining, currency, { cents: false })} to go`}</span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs">
        <div>
          <dt className="text-faint">Target date</dt>
          <dd className="num mt-0.5 text-fg">{goal.targetDate ? formatDate(goal.targetDate, data.settings.dateFormat) : "None set"}</dd>
        </div>
        <div>
          <dt className="text-faint">Est. completion</dt>
          <dd className="num mt-0.5 flex items-center gap-1.5 text-fg">
            {done ? "Done" : p.estimatedDate ? formatDate(p.estimatedDate, data.settings.dateFormat) : "Add contributions"}
            {!done && p.onTrack === true && <Badge tone="success">On track</Badge>}
            {!done && p.onTrack === false && <Badge tone="warning">Behind</Badge>}
          </dd>
        </div>
        <div>
          <dt className="text-faint">Contributing</dt>
          <dd className="num mt-0.5 text-fg">{formatMoney(goal.monthlyContribution, currency, { cents: false })}/mo</dd>
        </div>
        <div>
          <dt className="text-faint">Needed for target</dt>
          <dd className="num mt-0.5 text-fg">{p.requiredMonthly !== null && !done ? `${formatMoney(p.requiredMonthly, currency, { cents: false })}/mo` : "—"}</dd>
        </div>
      </dl>
      {!done && p.monthsToGo !== null && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <CalendarClock className="size-3.5" aria-hidden />
          About {p.monthsToGo} month{p.monthsToGo === 1 ? "" : "s"} at your current pace
        </p>
      )}
      <Button className="mt-4 w-full" icon={Wallet} onClick={onContribute} disabled={done}>Add contribution</Button>
    </Card>
  );
}

function GoalFormModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Goal | null }) {
  const { add, update } = useFinance();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<GoalInput>({ resolver: zodResolver(goalSchema) });

  useEffect(() => {
    if (!open) return;
    reset(editing
      ? { ...editing, targetDate: editing.targetDate ?? "" }
      : { name: "", kind: "general", target: NaN, current: 0, targetDate: "", monthlyContribution: 0 });
  }, [open, editing, reset]);

  const submit = handleSubmit(async (v) => {
    const rec = { ...v, targetDate: v.targetDate || null };
    const ok = editing ? await update("goals", { ...editing, ...rec }) : await add("goals", { id: uid(), ...rec });
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit goal" : "New savings goal"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Goal name" error={errors.name?.message}>{(p) => <Input {...p} placeholder="e.g. Emergency fund" {...register("name")} />}</Field>
          <Field label="Type" error={errors.kind?.message}>
            {(p) => <Select {...p} {...register("kind")}>{Object.entries(GOAL_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target amount" error={errors.target?.message}>
            {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" {...register("target", { valueAsNumber: true })} />}
          </Field>
          <Field label="Saved so far" error={errors.current?.message}>
            {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" {...register("current", { valueAsNumber: true })} />}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target date (optional)" error={errors.targetDate?.message}>{(p) => <Input {...p} type="date" {...register("targetDate")} />}</Field>
          <Field label="Monthly contribution" hint="Used to estimate your completion date" error={errors.monthlyContribution?.message}>
            {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" {...register("monthlyContribution", { valueAsNumber: true })} />}
          </Field>
        </div>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save" : "Create goal"} />
      </form>
    </Modal>
  );
}

function ContributionModal({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const { update } = useFinance();
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setAmount(""); setError(""); }, [goal]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!amount || !Number.isFinite(n) || n === 0) return setError("Enter an amount (use a negative number to withdraw)");
    if (!goal) return;
    const next = round2(goal.current + n);
    if (next < 0) return setError("That would take the balance below $0");
    setSaving(true);
    const ok = await update("goals", { ...goal, current: next });
    setSaving(false);
    if (ok) {
      toast.show(n > 0 ? `Added to ${goal.name}` : `Withdrew from ${goal.name}`, "success");
      onClose();
    }
  };

  return (
    <Modal open={!!goal} onClose={onClose} title="Add contribution" description={goal?.name} size="sm">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Amount" error={error} hint="Negative amounts record a withdrawal">
          {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />}
        </Field>
        <FormActions onCancel={onClose} submitting={saving} submitLabel="Save" />
      </form>
    </Modal>
  );
}
