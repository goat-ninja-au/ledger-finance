"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Database, Download, FlaskConical, Moon, RotateCcw, ShieldCheck, Sparkles, Sun, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, ConfirmDialog, Field, Input, PageHeader, Segmented, Select, Toggle } from "@/components/ui";
import { CURRENCIES, RANGE_OPTIONS } from "@/lib/constants";
import { downloadFile } from "@/lib/csv";
import { financialYearOf, formatDate, todayISO } from "@/lib/format";
import { settingsSchema, type SettingsInput } from "@/lib/schemas";
import { useFinance } from "@/providers/finance-provider";
import { IS_PAGES } from "@/lib/env";
import { BankSyncCard } from "@/components/bank-sync";
import { useToast } from "@/providers/toast-provider";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function SettingsPage() {
  const { data, mode, cloud, userEmail, updateSettings, loadDemo, clearAll, signOut } = useFinance();
  const toast = useToast();
  const [confirm, setConfirm] = useState<"demo" | "clear" | null>(null);
  const [working, setWorking] = useState(false);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isDirty, isSubmitting } } = useForm<SettingsInput>({
    resolver: zodResolver(settingsSchema),
    defaultValues: data.settings,
  });
  useEffect(() => {
    reset(data.settings);
  }, [data.settings, reset]);

  const values = watch();
  const fy = financialYearOf(new Date(), values.fyStartMonth || 7);

  const save = handleSubmit(async (v) => {
    if (await updateSettings(v)) toast.show("Settings saved", "success");
  });

  const exportBackup = async () => {
    try {
      if (await downloadFile(`ledger-backup-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json")) toast.show("Backup downloaded", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Backup failed.", "error");
    }
  };

  return (
    <>
      <PageHeader title="Settings" description="Personalise Ledger and manage your data." />

      <form onSubmit={save} noValidate className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Preferences" description="Regional and display settings" />
          <div className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Currency" error={errors.currency?.message} hint="Formatting only — no conversion is applied">
                {(p) => <Select {...p} {...register("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}
              </Field>
              <Field label="Date format" error={errors.dateFormat?.message} hint={`Today: ${formatDate(todayISO(), values.dateFormat)}`}>
                {(p) => (
                  <Select {...p} {...register("dateFormat")}>
                    <option value="dd/MM/yyyy">DD/MM/YYYY (Australian)</option>
                    <option value="d MMM yyyy">D MMM YYYY</option>
                    <option value="yyyy-MM-dd">YYYY-MM-DD (ISO)</option>
                  </Select>
                )}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Financial year starts" error={errors.fyStartMonth?.message} hint={`Current: ${fy.label} (${formatDate(fy.startISO, values.dateFormat)} – ${formatDate(fy.endISO, values.dateFormat)})`}>
                {(p) => (
                  <Select {...p} {...register("fyStartMonth", { valueAsNumber: true })}>
                    {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}{i === 6 ? " (Australia)" : ""}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Monthly income assumption" error={errors.monthlyIncomeAssumption?.message} hint="Used on the overview when no income is recorded yet this month">
                {(p) => <Input {...p} type="number" step="0.01" min="0" {...register("monthlyIncomeAssumption", { valueAsNumber: true })} />}
              </Field>
            </div>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-muted">Theme</p>
              <Segmented label="Theme" value={values.theme} onChange={(t) => setValue("theme", t, { shouldDirty: true })}
                options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
              <span className="ml-2 inline-flex text-faint">{values.theme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}</span>
            </div>
            <Toggle label="Include investment portfolio in net worth" description="Adds your holdings' value to total assets"
              checked={values.includePortfolioInNetWorth} onChange={(v) => setValue("includePortfolioInNetWorth", v, { shouldDirty: true })} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Dashboard" description="Choose what appears on your overview" />
          <div className="space-y-1 p-5">
            <Field label="Default chart range">
              {(p) => <Select {...p} {...register("dashboard.defaultRange")}>{RANGE_OPTIONS.map((r) => <option key={r.key} value={r.key}>{r.label === "FY" ? "Financial year" : r.label === "All" ? "All time" : `Last ${r.label.replace("M", " months")}`}</option>)}</Select>}
            </Field>
            <div className="pt-3">
              {([
                ["showNetWorth", "Net worth chart"],
                ["showIncomeExpense", "Income vs expenses"],
                ["showSpending", "Spending by category"],
                ["showSavings", "Monthly savings"],
                ["showAllocation", "Asset allocation"],
                ["showRecent", "Recent activity"],
              ] as const).map(([k, label]) => (
                <Toggle key={k} label={label} checked={values.dashboard?.[k] ?? true} onChange={(v) => setValue(`dashboard.${k}`, v, { shouldDirty: true })} />
              ))}
            </div>
          </div>
        </Card>

        <div className="sticky bottom-20 z-10 flex justify-end gap-2 xl:col-span-2 lg:bottom-4">
          {isDirty && <Button type="button" variant="ghost" onClick={() => reset(data.settings)}>Discard</Button>}
          <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>Save settings</Button>
        </div>
      </form>

      <div className="mt-4">
        <BankSyncCard />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card id="data" className="scroll-mt-24">
          <CardHeader title="Your data" description={mode === "supabase" ? "Stored securely in Supabase" : cloud ? "Saved privately to your Claude account" : "Stored in this browser"} />
          <div className="space-y-3 p-5">
            <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">
              {data.settings.isDemo ? <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> : <Database className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />}
              <p className="text-muted">
                {data.settings.isDemo
                  ? `You're using demo data. ${mode === "artifact" ? "Choose \u201cStart with my own data\u201d to begin your real records \u2014 they'll be saved privately to your Claude account and sync across your devices." : "Clear it to start fresh with your own figures, or reset it to restore the original example."}`
                  : "You're using your own data."}{" "}
                {!cloud && mode !== "supabase" && "Clearing your browser data will erase it — download a backup regularly."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button icon={Download} onClick={exportBackup}>Download backup (JSON)</Button>
              <Button icon={RotateCcw} onClick={() => setConfirm("demo")}>{data.settings.isDemo ? "Reset demo data" : "Load demo data"}</Button>
              <Button variant={data.settings.isDemo && mode === "artifact" ? "primary" : "danger"} icon={data.settings.isDemo && mode === "artifact" ? Sparkles : Trash2} onClick={() => setConfirm("clear")}>
                {data.settings.isDemo && mode === "artifact" ? "Start with my own data" : "Clear all data"}
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Account & security" />
          <div className="space-y-3 p-5 text-sm">
            {mode === "supabase" ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted">Signed in as <span className="text-fg">{userEmail}</span></p>
                <Button onClick={signOut}>Sign out</Button>
              </div>
            ) : mode === "artifact" ? (
              <p className="text-muted">{cloud ? "Your records are stored privately under your Claude account — only you can see them, not even the page's owner." : "Demo data stays in this browser. Your own records, once you start them, are stored privately under your Claude account."}</p>
            ) : (
              <p className="text-muted">{IS_PAGES ? "This is the free web version: there are no accounts, and everything you enter stays in this browser on this device. Nothing is sent to a server." : <>Running without an account. Add your Supabase URL and anon key to <code className="rounded bg-surface-3 px-1 text-xs text-fg">.env.local</code> to enable sign-in and sync — see the README.</>}</p>
            )}
            <p className="flex items-start gap-2 text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              Ledger never connects to your bank and never asks for or stores banking passwords. All figures are entered by you or imported from CSV files you choose.
            </p>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={confirm === "demo"}
        onClose={() => setConfirm(null)}
        title={data.settings.isDemo ? "Reset demo data?" : "Replace your data with demo data?"}
        message="This replaces everything currently stored with the example Australian dataset. Your existing records will be deleted."
        confirmLabel="Load demo data"
        loading={working}
        onConfirm={async () => { setWorking(true); await loadDemo(); setWorking(false); setConfirm(null); }}
      />
      <ConfirmDialog
        open={confirm === "clear"}
        onClose={() => setConfirm(null)}
        title={data.settings.isDemo && mode === "artifact" ? "Start with your own data?" : "Clear all data?"}
        message={data.settings.isDemo && mode === "artifact" ? "The demo data will be removed and you'll start with an empty Ledger. Your preferences are kept." : "All transactions, budgets, goals, investments, net worth items and subscriptions will be permanently deleted. Your preferences are kept. This can't be undone."}
        confirmLabel={data.settings.isDemo && mode === "artifact" ? "Start fresh" : "Clear everything"}
        loading={working}
        onConfirm={async () => { setWorking(true); await clearAll(); setWorking(false); setConfirm(null); }}
      />
    </>
  );
}
