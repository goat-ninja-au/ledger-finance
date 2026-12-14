import { ALL_CATEGORIES, defaultGstFor } from "./constants";
import { round2, uid } from "./format";
import type { GstTreatment, Transaction } from "./types";
import { IS_ARTIFACT } from "./env";
import { claudeUse } from "./claude-runtime";

const HEADERS = ["date", "description", "amount", "type", "category", "account", "gst", "notes"] as const;

function escape(v: string | number) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function transactionsToCsv(txs: Transaction[]) {
  const lines = [HEADERS.join(",")];
  for (const t of txs) {
    lines.push([t.date, t.description, t.amount.toFixed(2), t.type, t.category, t.account, t.gst, t.notes].map(escape).join(","));
  }
  return lines.join("\n");
}

/** RFC-4180-ish parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY (Australian) or D/M/YY. */
function normaliseDate(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return null;
}

export interface CsvImportResult {
  transactions: Transaction[];
  errors: string[];
}

/**
 * Columns (header row required, case-insensitive): date, description, amount,
 * and optionally type, category, account, gst, notes. If `type` is missing,
 * negative amounts are treated as expenses (common bank export format).
 */
export function csvToTransactions(text: string): CsvImportResult {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const errors: string[] = [];
  if (rows.length < 2) return { transactions: [], errors: ["The file has no data rows."] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  for (const req of ["date", "description", "amount"]) {
    if (idx(req) === -1) errors.push(`Missing required column "${req}".`);
  }
  if (errors.length) return { transactions: [], errors };

  const known = new Set(ALL_CATEGORIES.map((c) => c.name));
  const out: Transaction[] = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (name: string) => (idx(name) >= 0 ? (r[idx(name)] ?? "").trim() : "");
    const date = normaliseDate(get("date"));
    const rawAmount = Number(get("amount").replace(/[$,\s]/g, ""));
    const description = get("description");
    if (!date) return void errors.push(`Row ${line}: invalid date "${get("date")}".`);
    if (!description) return void errors.push(`Row ${line}: missing description.`);
    if (!Number.isFinite(rawAmount) || rawAmount === 0) return void errors.push(`Row ${line}: invalid amount.`);
    const typeRaw = get("type").toLowerCase();
    const type: Transaction["type"] =
      typeRaw === "income" || typeRaw === "expense" ? typeRaw : rawAmount < 0 ? "expense" : "income";
    let category = get("category");
    if (!known.has(category)) category = type === "income" ? "Other income" : "Other";
    const gstRaw = get("gst") as GstTreatment;
    const gst: GstTreatment = ["gst", "gst_free", "input_taxed", "none"].includes(gstRaw) ? gstRaw : defaultGstFor(category);
    out.push({
      id: uid(),
      date,
      description: description.slice(0, 200),
      amount: round2(Math.abs(rawAmount)),
      type,
      category,
      account: get("account") || "Everyday account",
      gst,
      notes: get("notes").slice(0, 1000),
    });
  });
  return { transactions: out, errors };
}

/** Offer a file to the person. Resolves true if it was saved. */
export async function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8"): Promise<boolean> {
  if (IS_ARTIFACT) {
    const downloads = await claudeUse<{ save(r: { filename: string; data: string }): Promise<unknown> }>("downloads", 5000);
    if (!downloads) throw new Error("Downloads aren't available in this view. Open Ledger on claude.ai in a browser to save files.");
    try {
      await downloads.save({ filename: name, data: content });
      return true;
    } catch (e) {
      if ((e as { code?: string })?.code === "declined") return false;
      throw new Error((e as { message?: string })?.message || "The file couldn't be saved.");
    }
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
