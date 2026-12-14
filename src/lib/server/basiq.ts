// Server-only Basiq (open banking) client. Never import this from client code:
// it reads BASIQ_API_KEY, which must stay on the server.
import { categoriseBankAccount, categoriseBankTransaction } from "../bank-categories";
import type { SyncResult, SyncedAccount, SyncedTransaction } from "../bank-types";

const API = (process.env.BASIQ_API_URL || "https://au-api.basiq.io").replace(/\/$/, "");
const CONSENT_UI = (process.env.BASIQ_CONSENT_URL || "https://consent.basiq.io/home").replace(/\/$/, "");
const KEY = process.env.BASIQ_API_KEY || "";
const VERSION = "3.0";

export const basiqConfigured = Boolean(KEY);

export class BasiqError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

let serverToken: { value: string; expires: number } | null = null;

async function requestToken(scope: "SERVER_ACCESS" | "CLIENT_ACCESS", userId?: string): Promise<string> {
  const body = new URLSearchParams({ scope });
  if (userId) body.set("userId", userId);
  const res = await fetch(`${API}/token`, {
    method: "POST",
    headers: {
      // Basiq expects the key exactly as issued (it is already encoded).
      Authorization: `Basic ${KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "basiq-version": VERSION,
    },
    body,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new BasiqError(res.status === 401 || res.status === 403 ? "Basiq rejected the API key. Check BASIQ_API_KEY." : `Couldn't get a Basiq token (${res.status}).`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new BasiqError("Basiq returned no access token.");
  return json.access_token;
}

async function serverAccess() {
  // Tokens last 60 minutes; refresh a little early.
  if (serverToken && serverToken.expires > Date.now()) return serverToken.value;
  const value = await requestToken("SERVER_ACCESS");
  serverToken = { value, expires: Date.now() + 45 * 60_000 };
  return value;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await serverAccess();
  const url = path.startsWith("http") ? path : `${API}${path}`;
  if (!url.startsWith(API)) throw new BasiqError("Refusing to follow a link outside the Basiq API.");
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", "basiq-version": VERSION, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (res.status === 404) throw new BasiqError("The bank connection wasn't found. Connect your bank again.", 404);
  if (!res.ok) throw new BasiqError(`Basiq request failed (${res.status}).`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function createBasiqUser(email: string, mobile?: string): Promise<string> {
  const body: Record<string, string> = { email };
  if (mobile) body.mobile = mobile;
  const json = await api<{ id?: string }>("/users", { method: "POST", body: JSON.stringify(body) });
  if (!json.id) throw new BasiqError("Basiq didn't return a user id.");
  return json.id;
}

export async function deleteBasiqUser(userId: string) {
  await api(`/users/${encodeURIComponent(userId)}`, { method: "DELETE" }).catch((e) => {
    if (!(e instanceof BasiqError && e.status === 404)) throw e;
  });
}

/** A one-time link to Basiq's consent screen, where the person picks their bank and approves sharing. */
export async function consentUrl(userId: string) {
  const token = await requestToken("CLIENT_ACCESS", userId);
  return `${CONSENT_UI}?token=${encodeURIComponent(token)}`;
}

interface BasiqList<T> {
  data: T[];
  links?: { next?: string };
}
interface BasiqAccount {
  id: string;
  name?: string;
  displayName?: string;
  accountNo?: string;
  balance?: string | null;
  class?: { type?: string; product?: string };
  status?: string;
}
interface BasiqTransaction {
  id: string;
  status: "pending" | "posted";
  description: string;
  amount: string;
  account: string;
  direction: "debit" | "credit";
  class?: string;
  postDate?: string | null;
  transactionDate?: string | null;
  subClass?: { code?: string; title?: string } | null;
  enrich?: { cleanDescription?: string } | null;
}

async function collect<T>(path: string, maxPages = 20): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = path;
  for (let i = 0; next && i < maxPages; i++) {
    const page: BasiqList<T> = await api<BasiqList<T>>(next);
    out.push(...(page.data ?? []));
    next = page.links?.next;
  }
  return out;
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Pull accounts and posted transactions, already shaped for Ledger. */
export async function syncUser(userId: string, sinceISO?: string): Promise<SyncResult> {
  const uid = encodeURIComponent(userId);
  const [accounts, txs] = await Promise.all([
    collect<BasiqAccount>(`/users/${uid}/accounts`),
    collect<BasiqTransaction>(`/users/${uid}/transactions?limit=500`),
  ]);

  const accountName = new Map<string, string>();
  const syncedAccounts: SyncedAccount[] = accounts
    .filter((a) => a.status !== "unavailable")
    .map((a) => {
      const { kind, category } = categoriseBankAccount(a.class?.type ?? "");
      const name = tidy(a.displayName || a.name || a.class?.product || "Bank account");
      accountName.set(a.id, name);
      const raw = Number(a.balance ?? 0);
      return {
        externalId: a.id,
        name,
        kind,
        category,
        balance: Math.round(Math.abs(Number.isFinite(raw) ? raw : 0) * 100) / 100,
        last4: (a.accountNo ?? "").replace(/\D/g, "").slice(-4),
      };
    });

  let skippedPending = 0;
  const transactions: SyncedTransaction[] = [];
  for (const t of txs) {
    if (t.status !== "posted") {
      skippedPending++;
      continue; // pending items change id/amount when they post
    }
    const date = (t.postDate || t.transactionDate || "").slice(0, 10);
    const amount = Number(t.amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount === 0) continue;
    if (sinceISO && date < sinceISO) continue;
    const type = t.direction === "credit" || amount > 0 ? "income" : "expense";
    const description = tidy(t.enrich?.cleanDescription || t.description || "Bank transaction").slice(0, 200);
    const { category, gst } = categoriseBankTransaction({ description: `${description} ${t.description ?? ""}`, type, subClassTitle: t.subClass?.title, txClass: t.class });
    transactions.push({
      externalId: t.id,
      description,
      amount: Math.round(Math.abs(amount) * 100) / 100,
      type,
      category,
      date,
      account: accountName.get(t.account) ?? "Bank account",
      gst,
    });
  }
  return { accounts: syncedAccounts, transactions, skippedPending };
}

export const isSandboxKeyHint = () => API.includes("sandbox") || process.env.BASIQ_SANDBOX === "true";
