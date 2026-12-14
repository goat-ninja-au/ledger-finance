"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, FileUp, Plus, Receipt, Search, SlidersHorizontal, X } from "lucide-react";
import { TransactionFormModal } from "@/components/forms/transaction-form";
import { TransactionRow } from "@/components/transaction-row";
import { Button, Card, ConfirmDialog, EmptyState, Input, Modal, PageHeader, Select } from "@/components/ui";
import { ALL_CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { csvToTransactions, downloadFile, transactionsToCsv, type CsvImportResult } from "@/lib/csv";
import { financialYearOf, formatMoney, todayISO } from "@/lib/format";
import type { Transaction } from "@/lib/types";
import { useFinance } from "@/providers/finance-provider";
import { useToast } from "@/providers/toast-provider";
import { BankSyncButton } from "@/components/bank-sync";

type SortKey = "date" | "amount" | "description" | "category";
const PAGE_SIZE = 25;

export default function TransactionsPage() {
  const { data, add, remove } = useFinance();
  const toast = useToast();
  const { currency, dateFormat, fyStartMonth } = data.settings;

  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "income" | "expense">("all");
  const [category, setCategory] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "date", dir: "desc" });
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = data.transactions.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (category !== "all" && t.category !== category) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      if (needle && !`${t.description} ${t.notes} ${t.category} ${t.account}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sort.key) {
        case "amount":
          return ((a.type === "income" ? a.amount : -a.amount) - (b.type === "income" ? b.amount : -b.amount)) * dir;
        case "description":
          return a.description.localeCompare(b.description) * dir;
        case "category":
          return a.category.localeCompare(b.category) * dir;
        default:
          return a.date.localeCompare(b.date) * dir;
      }
    });
  }, [data.transactions, q, type, category, from, to, sort]);

  const totals = useMemo(() => {
    const inc = filtered.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = filtered.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    return { inc, exp, net: inc - exp };
  }, [filtered]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const activeFilters = [type !== "all", category !== "all", !!from, !!to].filter(Boolean).length;

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "description" || key === "category" ? "asc" : "desc" }));

  const clearFilters = () => {
    setType("all");
    setCategory("all");
    setFrom("");
    setTo("");
    setQ("");
    setPage(1);
  };

  const setFy = () => {
    const fy = financialYearOf(new Date(), fyStartMonth);
    setFrom(fy.startISO);
    setTo(fy.endISO);
    setPage(1);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.show("That file is over 5 MB. Split it into smaller files.", "error");
      return;
    }
    const text = await file.text();
    setImportResult(csvToTransactions(text));
    if (fileRef.current) fileRef.current.value = "";
  };

  const confirmImport = async () => {
    if (!importResult?.transactions.length) return;
    setImporting(true);
    const ok = await add("transactions", importResult.transactions);
    setImporting(false);
    if (ok) {
      toast.show(`Imported ${importResult.transactions.length} transactions`, "success");
      setImportResult(null);
    }
  };

  const exportCsv = async () => {
    if (!filtered.length) return toast.show("Nothing to export with the current filters.", "info");
    try {
      if (await downloadFile(`transactions-${todayISO()}.csv`, transactionsToCsv(filtered))) toast.show(`Exported ${filtered.length} transactions`, "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Export failed.", "error");
    }
  };

  const SortHead = ({ k, label, className }: { k: SortKey; label: string; className?: string }) => (
    <th scope="col" className={cn("px-3 py-2.5 font-normal", className)} aria-sort={sort.key === k ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => toggleSort(k)} className={cn("inline-flex items-center gap-1 hover:text-fg", sort.key === k && "text-fg")}>
        {label}
        {sort.key === k && (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  );

  return (
    <>
      <PageHeader
        title="Transactions"
        description={`${data.transactions.length.toLocaleString("en-AU")} transactions recorded`}
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Import CSV file" onChange={(e) => onFile(e.target.files?.[0])} />
            <BankSyncButton />
            <Button icon={FileUp} onClick={() => fileRef.current?.click()}>Import CSV</Button>
            <Button icon={Download} onClick={exportCsv}>Export</Button>
            <Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add transaction</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        {[
          ["Income", totals.inc, "text-accent"],
          ["Expenses", totals.exp, "text-fg"],
          ["Net", totals.net, totals.net >= 0 ? "text-accent" : "text-danger"],
        ].map(([l, v, c]) => (
          <Card key={l as string} className="min-w-0 px-3 py-3 sm:px-4">
            <p className="text-xs text-muted">{l as string} <span className="hidden text-faint sm:inline">(filtered)</span></p>
            <p className={cn("num mt-0.5 truncate text-[15px] font-semibold sm:text-lg", c as string)}>{formatMoney(v as number, currency, { sign: l === "Net", cents: false })}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
            <Input value={q} onChange={(e) => resetPage(setQ)(e.target.value)} placeholder="Search description, notes, category…" className="pl-9" aria-label="Search transactions" />
          </div>
          <Select value={type} onChange={(e) => resetPage(setType)(e.target.value as typeof type)} className="w-36" aria-label="Filter by type">
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </Select>
          <Button icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            Filters{activeFilters > 0 && <span className="num rounded bg-accent-soft px-1.5 text-xs text-accent">{activeFilters}</span>}
          </Button>
          {(activeFilters > 0 || q) && <Button variant="ghost" icon={X} onClick={clearFilters}>Clear</Button>}
        </div>
        {showFilters && (
          <div className="grid gap-3 border-b border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={category} onChange={(e) => resetPage(setCategory)(e.target.value)} aria-label="Filter by category">
              <option value="all">All categories</option>
              {ALL_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
            </Select>
            <Input type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} aria-label="From date" />
            <Input type="date" value={to} onChange={(e) => resetPage(setTo)(e.target.value)} aria-label="To date" />
            <Button onClick={setFy}>This financial year</Button>
          </div>
        )}

        {filtered.length === 0 ? (
          data.transactions.length === 0 ? (
            <EmptyState icon={Receipt} title="No transactions yet" description="Add one manually or import a CSV exported from your bank."
              action={<Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Add transaction</Button>} />
          ) : (
            <EmptyState icon={Search} title="No matching transactions" description="Try a different search or clear your filters."
              action={<Button onClick={clearFilters}>Clear filters</Button>} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Transactions</caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-faint">
                  <SortHead k="description" label="Transaction" className="pl-5" />
                  <SortHead k="category" label="Category" className="hidden md:table-cell" />
                  <th scope="col" className="hidden px-3 py-2.5 font-normal xl:table-cell">Account</th>
                  <SortHead k="date" label="Date" className="hidden sm:table-cell" />
                  <SortHead k="amount" label="Amount" className="pr-5 text-right" />
                  <th scope="col" className="hidden sm:table-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <TransactionRow key={t.id} t={t} currency={currency} dateFormat={dateFormat} showAccount
                    onEdit={(tx) => { setEditing(tx); setFormOpen(true); }} onDelete={setDeleting} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
            <span className="num">
              {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" onClick={() => setPage(current - 1)} disabled={current === 1} aria-label="Previous page"><ChevronLeft className="size-4" /></Button>
              <span className="num px-2">Page {current} / {pages}</span>
              <Button size="icon" variant="ghost" onClick={() => setPage(current + 1)} disabled={current === pages} aria-label="Next page"><ChevronRight className="size-4" /></Button>
            </div>
          </div>
        )}
      </Card>

      <TransactionFormModal open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete transaction?"
        message={<>“{deleting?.description}” will be permanently removed.</>}
        onConfirm={async () => {
          if (deleting && (await remove("transactions", deleting.id))) toast.show("Transaction deleted", "success");
          setDeleting(null);
        }}
      />

      <Modal open={!!importResult} onClose={() => setImportResult(null)} title="Import transactions" description="Review before adding to your records" size="lg">
        {importResult && (
          <div className="space-y-4 text-sm">
            <p>
              <span className="num font-medium text-accent">{importResult.transactions.length}</span> transactions ready to import
              {importResult.errors.length > 0 && <>, <span className="num font-medium text-danger">{importResult.errors.length}</span> rows skipped</>}.
            </p>
            {importResult.errors.length > 0 && (
              <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-danger/20 bg-danger-soft p-3 text-xs text-danger">
                {importResult.errors.slice(0, 50).map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            {importResult.transactions.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-lg border border-line">
                <table className="w-full text-xs">
                  <tbody>
                    {importResult.transactions.slice(0, 20).map((t) => (
                      <tr key={t.id} className="border-b border-line last:border-0">
                        <td className="num px-3 py-2 text-muted">{t.date}</td>
                        <td className="px-3 py-2">{t.description}</td>
                        <td className="px-3 py-2 text-muted">{t.category}</td>
                        <td className={cn("num px-3 py-2 text-right", t.type === "income" ? "text-accent" : "")}>
                          {t.type === "income" ? "+" : "−"}{formatMoney(t.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {importResult.transactions.length > 20 && <p className="px-3 py-2 text-xs text-faint">…and {importResult.transactions.length - 20} more</p>}
              </div>
            )}
            <details className="text-xs text-muted">
              <summary className="cursor-pointer hover:text-fg">Expected CSV format</summary>
              <p className="mt-2">Header row with <code className="text-fg">date, description, amount</code> (required) and optionally <code className="text-fg">type, category, account, gst, notes</code>. Dates as DD/MM/YYYY or YYYY-MM-DD. Without a type column, negative amounts are treated as expenses.</p>
            </details>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button variant="ghost" onClick={() => setImportResult(null)}>Cancel</Button>
              <Button variant="primary" onClick={confirmImport} loading={importing} disabled={!importResult.transactions.length}>
                Import {importResult.transactions.length || ""}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
