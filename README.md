# Ledger — Personal Finance Dashboard

**Live (free web version):** https://goat-ninja-au.github.io/ledger-finance/

A premium, private personal finance dashboard built for Australians. It covers transactions, budgets, savings goals, investments, net worth (including super and HECS-HELP), subscriptions and a Claude-powered AI assistant.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Supabase (auth + Postgres + RLS) · Recharts · Lucide · React Hook Form + Zod

---

## Quick start (local demo mode, no accounts needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase keys set, Ledger runs in **local mode**:

- Your data is saved in your browser (`localStorage`).
- It starts with clearly labelled Australian **demo data**. You can reset it, or clear it to start fresh, from **Settings → Your data**.
- Sign-in pages show a notice instead of a form.

> Local mode data lives in one browser on one device. Use **Settings → Download backup** regularly, or connect Supabase.

---

## What needs configuring

Copy `.env.example` to `.env.local` and fill in what you want to use. Everything is optional.

| Variable | Needed for | Where to get it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Accounts and cloud sync | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Accounts and cloud sync | Supabase → Project Settings → API (the `anon` / publishable key) |
| `ANTHROPIC_API_KEY` | AI assistant | console.anthropic.com → API Keys |
| `ANTHROPIC_MODEL` | Optional model override | Defaults to `claude-sonnet-5-5` |

Restart `npm run dev` after changing env vars.

### 1. Supabase (auth + database)

1. Create a project at supabase.com.
2. Open **SQL Editor**, paste the contents of `supabase/migrations/0001_init.sql` and run it. This creates every table, index and trigger, and **enables Row Level Security** on all of them.
3. Under **Authentication → URL Configuration**:
   - set **Site URL** to your app URL (e.g. `http://localhost:3000`)
   - add `http://localhost:3000/auth/callback` (and your production equivalent) to **Redirect URLs**. Email confirmation and password reset both rely on this.
4. Add the URL and anon key to `.env.local`, then restart.

You'll now be sent to `/login`. Sign up, then go to **Settings → Load demo data** if you want example data in your account.

**Security model**
- Every table has a `user_id` column that defaults to `auth.uid()`. RLS policies only allow `select / insert / update / delete` where `user_id = auth.uid()`.
- A trigger stops a price point from referencing another user's holding.
- `src/proxy.ts` refreshes the session and redirects signed-out users. Real access control is enforced by RLS in the database.
- No bank credentials or banking passwords are ever requested or stored. Data is entered manually or imported from CSV.

### 2. Claude API (AI assistant)

Add `ANTHROPIC_API_KEY` to `.env.local` and restart.

- The key is only read on the server in `src/app/api/assistant/route.ts` and is never sent to the browser. Do **not** prefix it with `NEXT_PUBLIC_`.
- **Supabase mode:** the server loads the signed-in user's data itself, under RLS. Any data sent from the browser is ignored, so the assistant can only ever see the current user's records.
- **Local mode:** the browser sends its own locally stored data with the question.
- The server pre-computes accurate figures (`src/lib/ai-context.ts`), such as month-to-date spending, FY savings, budget status and goal ETAs. Claude reasons over these numbers rather than guessing.
- Without a key, the page shows setup instructions and a **Quick facts** panel. That panel is calculated directly and labelled "Not AI".

---

## Bank sync (CommBank and other Australian banks)

Ledger can import transactions and account balances through **Basiq**, an accredited open banking (Consumer Data Right) provider. You log in on your bank's own consent screen, so Ledger never sees your banking password. Access is read-only and can be revoked.

**Set up (full app only, as it needs a server to keep the key secret):**
1. Create a Basiq account and an API key in the Basiq dashboard. The sandbox is free and comes with a test bank called **Hooli**.
2. Add `BASIQ_API_KEY=...` to `.env.local` and restart `npm run dev`.
3. Go to **Settings → Bank connection → Connect bank**, approve sharing on the bank's page, then press **Sync now**. After that, a **Sync bank** button also appears on Transactions.
4. To use real banks (e.g. CommBank) instead of the sandbox, your Basiq account must be switched to live. Contact Basiq for that.

**How it works**
- Only *posted* transactions are imported. Pending ones are skipped until they settle.
- Each imported transaction keeps the bank's id, so syncing again never creates duplicates.
- Categories are picked automatically (Woolworths → Groceries, Ampol → Fuel, salary → Salary & wages, …) and you can change any of them.
- Bank accounts appear on **Net Worth**: everyday and savings accounts as assets, credit cards, loans and mortgages as debts. Only the last 4 digits of account numbers are kept.
- **Disconnect** deletes the Basiq user, which removes access to your bank data. Transactions you've already imported stay.

**Security model**
- `BASIQ_API_KEY` is only read by the server routes in `src/app/api/bank/`.
- With Supabase accounts, the link between your Ledger account and your Basiq user is stored server-side in `bank_links` (run `supabase/migrations/0002_bank_sync.sql`). Users can read their own link but can't change it, so nobody can point the server at someone else's data. This mode needs `SUPABASE_SERVICE_ROLE_KEY` on the server.
- Without accounts (local mode), bank sync is meant for one person on their own computer. It's on in `npm run dev`. For a private production deployment, set `ALLOW_LOCAL_BANK_SYNC=true`. Never do this on a public site without accounts.

## Features

- **Overview:** net worth, assets, liabilities, monthly income/expenses, net cash flow and savings rate. Interactive charts (net worth history, income vs expenses, spending by category, monthly savings, asset allocation) with 3M / 6M / 12M / FY / All ranges, plus recent activity.
- **Transactions:** add, edit and delete. Search, filter by category, type and date range (including "this financial year"), and sort by column. Paginated. CSV import (accepts DD/MM/YYYY, and treats negative amounts as expenses when there's no type column) and CSV export of the filtered view. Each transaction has a GST treatment and flags tax-related categories.
- **Budgets:** monthly limits per category, progress bars, warning at 80% and alert when over, remaining amount, "copy last month", 6-month history chart and unbudgeted spending.
- **Savings goals:** target, current amount, target date and monthly contribution. Shows progress %, estimated completion date, on-track/behind status, the monthly amount needed to hit the target date, and contributions/withdrawals.
- **Investments:** shares, ETFs, crypto, cash and other. Manual prices only (nothing is fetched or invented). Shows value, invested, unrealised P&L, return %, allocation, and price history built from your recorded price updates.
- **Net worth:** assets and liabilities by category (including Superannuation and HECS-HELP). Net worth = assets − liabilities. The investment portfolio is linked automatically (toggle in Settings). A snapshot is saved automatically each month, or on demand, to build the history chart.
- **Subscriptions:** weekly, fortnightly, monthly, quarterly or yearly billing. Monthly and annual totals, upcoming renewals (dates roll forward automatically), pause/resume, and cost by category.
- **Settings:** currency formatting, date format, dark/light theme, financial year start (July by default), monthly income assumption, dashboard sections, default chart range, backup download, demo reset and clear all.

### Australian specifics
AUD and `en-AU` formatting · DD/MM/YYYY dates · financial year 1 July – 30 June · superannuation tracking · HECS-HELP tracking · tax-related categories (work-related expenses, self-education, home office, DGR donations, tax agent fees, income protection) · GST treatment per transaction (includes GST / GST-free / input taxed / n/a).

**Not included, on purpose:** Ledger does **not** calculate official tax, HECS-HELP indexation or compulsory repayments, or super obligations. Those rules change and need proper validation. The app labels these as record-keeping aids and points to the ATO / myGov instead. Nothing in the app is financial advice.

---

## Project structure

```
src/
  app/
    (app)/            # authenticated app: overview, transactions, budgets, goals,
                      # investments, net-worth, subscriptions, assistant, settings
    (auth)/           # login, signup, reset-password, update-password
    api/assistant/    # server-only Claude API route
    auth/callback/    # Supabase email / reset link handler
  components/         # ui kit, charts, forms, layout shell
  lib/
    finance.ts        # all calculations (pure, deterministic)
    ai-context.ts     # financial summary for the assistant
    demo-data.ts      # seeded Australian demo dataset
    csv.ts            # CSV import/export
    schemas.ts        # Zod validation
    store/            # LocalStore + SupabaseStore behind one interface
  providers/          # FinanceProvider (state + optimistic writes), toasts
  proxy.ts            # session refresh + auth redirects (Supabase mode only)
supabase/migrations/  # schema + RLS
```

## Hosted version (Claude artifact)

`npm run build:artifact` bundles the same pages into a single static app in `dist-artifact/` (hash routing, no server). When it's hosted as a Claude artifact:
- Demo data stays in the browser. After **Start with my own data**, records are stored privately under the viewer's own Claude account (`data/users/<id>/`), so they sync across that person's devices.
- CSV export and backups use the artifact `downloads` capability.
- The AI assistant asks Claude through the `sample` capability, so no API key is needed.
- It can be installed as a desktop app from the Claude desktop app.

## Free web version (GitHub Pages)

`npm run build:pages` builds the same pages as a static site in `dist-pages/` and publishes it from the `gh-pages` branch. It runs entirely in the browser: no accounts, data saved in that browser (download backups from Settings), and real CSV/backup downloads. The AI assistant needs a server to keep the API key secret, so on Pages it shows the calculated Quick facts panel instead.

To update the live site after changing code:
```bash
npm run build:pages
cd dist-pages && git init -b gh-pages && git add -A && git commit -m "Deploy" \
  && git push -f https://github.com/goat-ninja-au/ledger-finance gh-pages
```

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm start          # run the production build
npm run typecheck  # TypeScript check
```

## Deploying

Works on Vercel or any Node host. Set the same env vars in your host's dashboard, add your production `/auth/callback` URL to Supabase's redirect list, and deploy.
