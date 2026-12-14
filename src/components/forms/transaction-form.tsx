"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ACCOUNTS, GST_LABELS, TAX_RELATED, categoriesFor, defaultGstFor } from "@/lib/constants";
import { todayISO, uid } from "@/lib/format";
import { transactionSchema, type TransactionInput } from "@/lib/schemas";
import type { Transaction } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";
import { Badge, Field, FormActions, Input, Modal, Segmented, Select, Textarea } from "@/components/ui";

const EMPTY: TransactionInput = {
  description: "",
  amount: NaN,
  type: "expense",
  category: "Groceries",
  date: "",
  account: "Everyday account",
  notes: "",
  gst: "gst_free",
};

export function TransactionFormModal({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
}) {
  const { add, update, remove } = useFinance();
  const form = useForm<TransactionInput>({ resolver: zodResolver(transactionSchema), defaultValues: EMPTY });
  const { register, handleSubmit, reset, watch, setValue, formState } = form;
  const { errors, isSubmitting } = formState;
  const type = watch("type");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const category = watch("category");

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    reset(editing ? { ...editing } : { ...EMPTY, date: todayISO() });
  }, [open, editing, reset]);

  const onType = (t: "income" | "expense") => {
    setValue("type", t);
    const first = categoriesFor(t)[0];
    setValue("category", first);
    setValue("gst", defaultGstFor(first));
  };

  const submit = handleSubmit(async (values) => {
    const ok = editing
      ? await update("transactions", { ...editing, ...values })
      : await add("transactions", { id: uid(), ...values });
    if (ok) onClose();
  });

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit transaction" : "Add transaction"}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Segmented
          label="Transaction type"
          value={type}
          onChange={onType}
          options={[
            { value: "expense", label: "Expense" },
            { value: "income", label: "Income" },
          ]}
        />
        <Field label="Description" error={errors.description?.message}>
          {(p) => <Input {...p} placeholder="e.g. Woolworths" autoComplete="off" {...register("description")} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (AUD)" error={errors.amount?.message}>
            {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" {...register("amount", { valueAsNumber: true })} />}
          </Field>
          <Field label="Date" error={errors.date?.message}>
            {(p) => <Input {...p} type="date" {...register("date")} />}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" error={errors.category?.message}>
            {(p) => (
              <Select
                {...p}
                {...register("category", { onChange: (e) => setValue("gst", defaultGstFor(e.target.value)) })}
              >
                {categoriesFor(type).map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Account" error={errors.account?.message}>
            {(p) => (
              <Select {...p} {...register("account")}>
                {ACCOUNTS.map((a) => <option key={a}>{a}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field label="GST treatment" hint="For your own record-keeping. Not a tax calculation." error={errors.gst?.message}>
          {(p) => (
            <Select {...p} {...register("gst")}>
              {Object.entries(GST_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          )}
        </Field>
        {TAX_RELATED.has(category) && (
          <p className="text-xs text-muted">
            <Badge tone="accent">Tax-related</Badge> Keep your receipt — this category may be relevant at tax time. Check ATO guidance or a registered tax agent.
          </p>
        )}
        <Field label="Notes" error={errors.notes?.message}>
          {(p) => <Textarea {...p} rows={2} placeholder="Optional" {...register("notes")} />}
        </Field>
        <FormActions onCancel={onClose} submitting={isSubmitting} submitLabel={editing ? "Save changes" : "Add transaction"} />
        {editing && (
          <button
            type="button"
            onClick={async () => {
              if (!confirmDelete) return setConfirmDelete(true);
              if (await remove("transactions", editing.id)) onClose();
            }}
            className="-mt-2 text-xs text-danger hover:underline"
          >
            {confirmDelete ? "Tap again to permanently delete" : "Delete this transaction"}
          </button>
        )}
      </form>
    </Modal>
  );
}
