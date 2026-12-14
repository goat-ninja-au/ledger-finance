"use client";

import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { TAX_RELATED } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney } from "@/lib/format";
import type { DateFormatPref, Transaction } from "@/lib/types";
import { Badge } from "@/components/ui";

export function TransactionRow({
  t,
  currency,
  dateFormat,
  onEdit,
  onDelete,
  showAccount,
}: {
  t: Transaction;
  currency: string;
  dateFormat: DateFormatPref;
  onEdit?: (t: Transaction) => void;
  onDelete?: (t: Transaction) => void;
  showAccount?: boolean;
}) {
  const income = t.type === "income";
  return (
    <tr className="group border-b border-line last:border-0 transition-colors hover:bg-surface-2/60">
      <td className="w-full max-w-0 py-3 pl-4 pr-2 sm:pl-5">
        <div className="flex items-center gap-3">
          <span
            className={cn("grid size-8 shrink-0 place-items-center rounded-lg", income ? "bg-accent-soft text-accent" : "bg-surface-3 text-muted")}
            aria-label={income ? "Income" : "Expense"}
            role="img"
          >
            {income ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{t.description}</p>
            <p className="truncate text-xs text-faint md:hidden">
              {onEdit && <button onClick={() => onEdit(t)} className="mr-2 text-accent sm:hidden">Edit</button>}
              {t.category} · {formatDate(t.date, dateFormat)}
            </p>
            {t.notes && <p className="hidden truncate text-xs text-faint md:block">{t.notes}</p>}
          </div>
        </div>
      </td>
      <td className="hidden px-3 py-3 md:table-cell">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted">{t.category}</span>
          {TAX_RELATED.has(t.category) && <Badge tone="accent">Tax</Badge>}
          {t.gst === "gst" && <Badge>GST</Badge>}
          {t.externalId && <Badge>Bank</Badge>}
        </div>
      </td>
      {showAccount && <td className="hidden px-3 py-3 text-muted xl:table-cell">{t.account}</td>}
      <td className="num hidden whitespace-nowrap px-3 py-3 text-muted sm:table-cell">{formatDate(t.date, dateFormat)}</td>
      <td className={cn("num whitespace-nowrap py-3 pl-2 pr-4 text-right font-medium sm:px-5", income ? "text-accent" : "text-fg")}>
        {income ? "+" : "−"}
        {formatMoney(t.amount, currency)}
      </td>
      {(onEdit || onDelete) && (
        <td className="hidden w-px whitespace-nowrap py-3 pr-4 sm:table-cell">
          <div className="flex justify-end gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
            {onEdit && (
              <button onClick={() => onEdit(t)} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label={`Edit ${t.description}`}>
                <Pencil className="size-3.5" />
              </button>
            )}
            {onDelete && (
              <button onClick={() => onDelete(t)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${t.description}`}>
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}
