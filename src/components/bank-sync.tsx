"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, ExternalLink, Landmark, Link2Off, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardHeader, ConfirmDialog, Field, Input, Modal, Skeleton } from "@/components/ui";
import type { BankStatus, SyncResult } from "@/lib/bank-types";
import { planBankMerge } from "@/lib/bank-merge";
import { IS_ARTIFACT, IS_PAGES } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { useFinance } from "@/providers/finance-provider";
import { useToast } from "@/providers/toast-provider";

const STATIC_BUILD = IS_ARTIFACT || IS_PAGES;

/** Bank sync state + actions, shared by the Settings card and the Transactions button. */
export function useBankSync() {
  const { data, mode, add, update, updateSettings } = useFinance();
  const toast = useToast();
  const [status, setStatus] = useState<BankStatus | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    if (STATIC_BUILD) return;
    try {
      const res = await fetch("/api/bank", { cache: "no-store" });
      setStatus((await res.json()) as BankStatus);
    } catch {
      setStatus({ configured: false, allowed: false, reason: "The server didn't respond.", linked: false, mode: "local", sandbox: false });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const localId = data.settings.bank?.basiqUserId ?? null;
  const linked = status?.mode === "supabase" ? status.linked : Boolean(localId);
  const ready = Boolean(status?.configured && status.allowed);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/bank/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ basiqUserId: mode === "supabase" ? undefined : localId }),
      });
      const json = (await res.json()) as SyncResult & { error?: string };
      if (!res.ok) throw new Error(json.error || "Sync failed.");
      const plan = planBankMerge(data, json);
      if (plan.newTransactions.length && !(await add("transactions", plan.newTransactions))) return;
      if (plan.newBalances.length && !(await add("balances", plan.newBalances))) return;
      for (const b of plan.updatedBalances) if (!(await update("balances", b))) return;
      await updateSettings({ bank: { basiqUserId: localId, connectedAt: data.settings.bank?.connectedAt ?? null, lastSync: new Date().toISOString() } });
      const parts = [];
      if (plan.newTransactions.length) parts.push(`${plan.newTransactions.length} new transaction${plan.newTransactions.length === 1 ? "" : "s"}`);
      if (plan.newBalances.length + plan.updatedBalances.length) parts.push(`${plan.newBalances.length + plan.updatedBalances.length} account balance${plan.newBalances.length + plan.updatedBalances.length === 1 ? "" : "s"}`);
      toast.show(parts.length ? `Synced ${parts.join(" and ")}` : "Already up to date", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Sync failed.", "error");
    } finally {
      setSyncing(false);
    }
  }, [data, mode, localId, add, update, updateSettings, toast]);

  return { status, linked, ready, syncing, sync, refresh, localId };
}

/** Compact button for the Transactions header. Hidden unless a bank is linked. */
export function BankSyncButton() {
  const { linked, ready, syncing, sync } = useBankSync();
  if (STATIC_BUILD || !ready || !linked) return null;
  return <Button icon={RefreshCw} loading={syncing} onClick={sync}>Sync bank</Button>;
}

export function BankSyncCard() {
  const { data, mode, updateSettings } = useFinance();
  const toast = useToast();
  const { status, linked, ready, syncing, sync, refresh, localId } = useBankSync();
  const [connectOpen, setConnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [working, setWorking] = useState(false);
  const lastSync = data.settings.bank?.lastSync;

  if (STATIC_BUILD) {
    return (
      <Card>
        <CardHeader title="Bank connection" description="Sync transactions from your bank" />
        <div className="space-y-2 p-5 text-sm text-muted">
          <p>Bank sync needs a server to keep the open banking key secret, so it's only in the full Ledger app (from GitHub). This version can still import a CSV from your bank on the Transactions page.</p>
        </div>
      </Card>
    );
  }

  const disconnect = async () => {
    setWorking(true);
    try {
      const res = await fetch("/api/bank", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ basiqUserId: localId }) });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Couldn't disconnect.");
      await updateSettings({ bank: { basiqUserId: null, connectedAt: null, lastSync: null } });
      await refresh();
      toast.show("Bank disconnected. Imported transactions are kept.", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Couldn't disconnect.", "error");
    } finally {
      setWorking(false);
      setDisconnecting(false);
    }
  };

  return (
    <Card id="bank" className="scroll-mt-24">
      <CardHeader
        title="Bank connection"
        description="Import transactions and balances through open banking (Consumer Data Right)"
        action={linked ? <Badge tone="success">Connected</Badge> : status?.sandbox ? <Badge tone="warning">Sandbox</Badge> : null}
      />
      <div className="space-y-4 p-5 text-sm">
        {!status ? (
          <Skeleton className="h-16" />
        ) : !status.configured ? (
          <div className="space-y-2 text-muted">
            <p>Bank sync isn't set up on this server yet.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Create a free Basiq account and an API key in its dashboard (the sandbox is free).</li>
              <li>Add <code className="rounded bg-surface-3 px-1 text-xs text-fg">BASIQ_API_KEY=your-key</code> to <code className="rounded bg-surface-3 px-1 text-xs text-fg">.env.local</code>.</li>
              <li>Restart the app and come back here.</li>
            </ol>
          </div>
        ) : !status.allowed ? (
          <p className="text-muted">{status.reason}</p>
        ) : linked ? (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent"><Landmark className="size-4" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">Bank connected</p>
                <p className="text-xs text-muted">{lastSync ? `Last synced ${formatDate(lastSync.slice(0, 10), data.settings.dateFormat)} at ${new Date(lastSync).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : "Not synced yet"}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={RefreshCw} loading={syncing} onClick={sync}>Sync now</Button>
              <Button icon={Plus} onClick={() => setConnectOpen(true)}>Add another bank</Button>
              <Button variant="ghost" icon={Link2Off} onClick={() => setDisconnecting(true)}>Disconnect</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted">Connect CommBank or any other Australian bank. You'll log in on your bank's own secure screen through Basiq — Ledger never sees your banking password.</p>
            <Button variant="primary" icon={Building2} onClick={() => setConnectOpen(true)}>Connect bank</Button>
          </>
        )}
        {ready && (
          <p className="flex items-start gap-2 text-xs text-faint">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Read-only access you can revoke any time. Only posted transactions are imported, and duplicates are skipped.
          </p>
        )}
      </div>

      <ConnectModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        needEmail={mode !== "supabase" && !localId}
        sandbox={Boolean(status?.sandbox)}
        localId={localId}
        onLinked={async (basiqUserId) => {
          if (mode !== "supabase" && basiqUserId) {
            await updateSettings({ bank: { basiqUserId, connectedAt: new Date().toISOString(), lastSync: data.settings.bank?.lastSync ?? null } });
          }
          await refresh();
        }}
      />
      <ConfirmDialog
        open={disconnecting}
        onClose={() => setDisconnecting(false)}
        title="Disconnect your bank?"
        message="Ledger will stop syncing and Basiq's access to your bank data will be removed. Transactions you've already imported stay in Ledger."
        confirmLabel="Disconnect"
        loading={working}
        onConfirm={disconnect}
      />
    </Card>
  );
}

function ConnectModal({
  open,
  onClose,
  needEmail,
  sandbox,
  localId,
  onLinked,
}: {
  open: boolean;
  onClose: () => void;
  needEmail: boolean;
  sandbox: boolean;
  localId: string | null;
  onLinked: (basiqUserId: string | null) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setUrl(null);
    }
  }, [open]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (needEmail && !/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    const m = mobile.replace(/\s/g, "").replace(/^0/, "+61");
    if (m && !/^\+61\d{9}$/.test(m)) return setError("Enter your mobile as 04xx xxx xxx.");
    setLoading(true);
    try {
      const res = await fetch("/api/bank/connect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: needEmail ? email : undefined, mobile: m || undefined, basiqUserId: localId ?? undefined }),
      });
      const json = (await res.json()) as { consentUrl?: string; basiqUserId?: string | null; error?: string };
      if (!res.ok || !json.consentUrl) throw new Error(json.error || "Couldn't start the connection.");
      await onLinked(json.basiqUserId ?? null);
      setUrl(json.consentUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start the connection.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Connect your bank" description="Secure, read-only access through open banking">
      {url ? (
        <div className="space-y-4 text-sm">
          <ol className="list-decimal space-y-1.5 pl-5 text-muted">
            <li>Open the secure bank connection page below. It opens in a new tab.</li>
            <li>Choose your bank (e.g. CommBank) and approve sharing on your bank's own screen.</li>
            <li>Come back here and press <span className="text-fg">Sync now</span>.</li>
          </ol>
          {sandbox && <p className="rounded-lg border border-warning/25 bg-warning-soft p-3 text-xs text-muted">Sandbox key: choose the test bank <span className="text-fg">Hooli</span> and use the test details from Basiq's testing docs. Real banks only work once your Basiq account is live.</p>}
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-sm font-medium text-[#04130d] hover:brightness-110">
            Open bank connection <ExternalLink className="size-4" aria-hidden />
          </a>
          <Button variant="ghost" className="w-full" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form onSubmit={start} noValidate className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          {needEmail && (
            <Field label="Email" hint="Basiq needs this to create your secure connection profile.">
              {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
          )}
          <Field label="Mobile (optional)" hint="Some banks send a one-time code to this number.">
            {(p) => <Input {...p} type="tel" autoComplete="tel" placeholder="04xx xxx xxx" value={mobile} onChange={(e) => setMobile(e.target.value)} />}
          </Field>
          <p className="text-xs text-faint">Never type your banking password into Ledger. You'll only enter it on your bank's own page.</p>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={loading}>Continue</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
