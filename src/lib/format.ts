import type { DateFormatPref, ISODate } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const moneyCache = new Map<string, Intl.NumberFormat>();
function moneyFmt(currency: string, compact: boolean, cents: boolean) {
  const key = `${currency}|${compact}|${cents}`;
  let f = moneyCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      minimumFractionDigits: compact ? 0 : cents ? 2 : 0,
      maximumFractionDigits: compact ? 1 : cents ? 2 : 0,
    });
    moneyCache.set(key, f);
  }
  return f;
}

export function formatMoney(
  value: number,
  currency = "AUD",
  opts: { compact?: boolean; cents?: boolean; sign?: boolean } = {},
) {
  const { compact = false, cents = true, sign = false } = opts;
  const v = Number.isFinite(value) ? value : 0;
  const s = moneyFmt(currency, compact, cents).format(Math.abs(v));
  if (v < 0) return `−${s}`;
  if (sign && v > 0) return `+${s}`;
  return s;
}

export function formatPercent(value: number, digits = 1, sign = false) {
  if (!Number.isFinite(value)) return "—";
  const s = `${Math.abs(value).toFixed(digits)}%`;
  if (value < 0) return `−${s}`;
  if (sign && value > 0) return `+${s}`;
  return s;
}

export function formatNumber(value: number, maxDigits = 4) {
  return new Intl.NumberFormat("en-AU", { maximumFractionDigits: maxDigits }).format(value);
}

/* ---------------------------------- Dates --------------------------------- */

export function parseISO(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, (m || 1) - 1, day || 1);
}

export function toISO(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayISO(): ISODate {
  return toISO(new Date());
}

export function monthKey(d: ISODate | Date): string {
  const s = typeof d === "string" ? d : toISO(d);
  return s.slice(0, 7);
}

export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), lastDay));
  return r;
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function daysBetween(a: Date, b: Date) {
  const ms = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() -
    new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  return Math.round(ms / 86_400_000);
}

export function formatDate(d: ISODate | null | undefined, pref: DateFormatPref = "dd/MM/yyyy") {
  if (!d) return "—";
  const date = parseISO(d);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  switch (pref) {
    case "yyyy-MM-dd":
      return `${yyyy}-${mm}-${dd}`;
    case "d MMM yyyy":
      return `${date.getDate()} ${MONTHS[date.getMonth()]} ${yyyy}`;
    default:
      return `${dd}/${mm}/${yyyy}`;
  }
}

/** "2026-07" -> "Jul 26" (chart axis) or "July 2026" (long). */
export function formatMonth(key: string, long = false) {
  const [y, m] = key.split("-").map(Number);
  if (long) {
    return new Date(y, m - 1, 1).toLocaleDateString("en-AU", { month: "long", year: "numeric" });
  }
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
}

/** Australian-style financial year label for a date: FY2026-27 runs 1 Jul 2026 – 30 Jun 2027. */
export function financialYearOf(d: Date, fyStartMonth = 7) {
  const startYear = d.getMonth() + 1 >= fyStartMonth ? d.getFullYear() : d.getFullYear() - 1;
  const start = new Date(startYear, fyStartMonth - 1, 1);
  const end = new Date(startYear + 1, fyStartMonth - 1, 0); // last day before next FY
  const label =
    fyStartMonth === 1 ? `${startYear}` : `FY${startYear}–${String(startYear + 1).slice(2)}`;
  return { start, end, startISO: toISO(start), endISO: toISO(end), label, startYear };
}

export function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
