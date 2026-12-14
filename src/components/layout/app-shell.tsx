"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  ChevronsLeft,
  Cloud,
  MonitorDown,
  ChevronsRight,
  FlaskConical,
  Gauge,
  LineChart,
  LogOut,
  Menu,
  PiggyBank,
  Repeat,
  Scale,
  Settings,
  Target,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { IS_ARTIFACT, IS_PAGES } from "@/lib/env";
import { claudeUse } from "@/lib/claude-runtime";
import { useFinance } from "@/providers/finance-provider";
import { Button, Skeleton } from "@/components/ui";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/overview", label: "Overview", icon: Gauge },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/budgets", label: "Budgets", icon: PiggyBank },
  { href: "/goals", label: "Savings Goals", icon: Target },
  { href: "/investments", label: "Investments", icon: LineChart },
  { href: "/net-worth", label: "Net Worth", icon: Scale },
  { href: "/subscriptions", label: "Subscriptions", icon: Repeat },
  { href: "/assistant", label: "AI Assistant", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_TABS = ["/overview", "/transactions", "/budgets", "/net-worth"];

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/overview" className="flex items-center gap-2.5 rounded-md" aria-label="Ledger home">
      <span className="grid size-7 place-items-center rounded-lg bg-accent/15 ring-1 ring-accent/30">
        <svg viewBox="0 0 24 24" className="size-4 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M5 19V5M5 19h14M9 15l3-4 3 2 4-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {!collapsed && <span className="text-[15px] font-semibold tracking-tight">Ledger</span>}
    </Link>
  );
}

function NavLinks({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            title={collapsed ? label : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] transition-colors",
              active ? "bg-surface-3 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              collapsed && "justify-center px-0",
            )}
          >
            {active && <span className="absolute left-0 top-2 h-5 w-0.5 rounded-full bg-accent" aria-hidden />}
            <Icon className={cn("size-[17px] shrink-0", active ? "text-accent" : "text-faint group-hover:text-muted")} aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function InstallButton({ collapsed }: { collapsed?: boolean }) {
  const [state, setState] = useState<string | null>(null);
  const [api, setApi] = useState<{ install?: { state(): Promise<string>; request(): Promise<unknown>; open?: () => Promise<unknown> } } | null>(null);
  useEffect(() => {
    if (!IS_ARTIFACT) return;
    let alive = true;
    claudeUse<NonNullable<typeof api>>("desktop", 8000).then(async (d) => {
      const st = await d?.install?.state().catch(() => null);
      if (alive && d && st) { setApi(d); setState(st); }
    });
    return () => { alive = false; };
  }, []);
  if (!api || (state !== "available" && state !== "installed")) return null;
  const label = state === "installed" ? "Open desktop app" : "Install as app";
  return (
    <button
      onClick={async () => {
        try {
          if (state === "installed") await api.install?.open?.();
          else { await api.install?.request(); setState(await api.install!.state()); }
        } catch {}
      }}
      title={label}
      className={cn("flex h-8 w-full items-center justify-center gap-2 rounded-lg border border-line text-xs text-muted transition hover:border-accent/40 hover:text-fg")}
    >
      <MonitorDown className="size-4" aria-hidden />
      {!collapsed && label}
    </button>
  );
}

function AccountFooter({ collapsed }: { collapsed?: boolean }) {
  const { mode, cloud, data, userEmail, signOut } = useFinance();
  if (mode === "artifact") {
    const demo = data.settings.isDemo;
    return (
      <div className={cn("rounded-xl border border-line bg-surface-2 p-3", collapsed && "p-2")}>
        {collapsed ? (
          cloud ? <Cloud className="mx-auto size-4 text-accent" aria-label="Saved to your account" /> : <FlaskConical className="mx-auto size-4 text-warning" aria-label="Demo data" />
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-xs font-medium text-fg">
              {cloud ? <Cloud className="size-3.5 text-accent" aria-hidden /> : <FlaskConical className="size-3.5 text-warning" aria-hidden />}
              {cloud ? "Synced to your account" : demo ? "Demo mode" : "Saved in this browser"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {cloud ? "Private to you. Available on any device signed in to Claude." : "Start your own data in Settings to save it to your account."}
            </p>
          </>
        )}
      </div>
    );
  }
  if (mode === "local") {
    return (
      <div className={cn("rounded-xl border border-line bg-surface-2 p-3", collapsed && "p-2")}>
        {collapsed ? (
          <FlaskConical className="mx-auto size-4 text-warning" aria-label="Local demo mode" />
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-xs font-medium text-fg">
              <FlaskConical className="size-3.5 text-warning" aria-hidden /> Local mode
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {IS_PAGES ? "Your data is saved in this browser only. Download a backup in Settings." : IS_ARTIFACT ? "Saved in this browser only. Open on claude.ai while signed in to sync." : "Data is saved in this browser only. Connect Supabase to sync."}
            </p>
          </>
        )}
      </div>
    );
  }
  return (
    <div className={cn("flex items-center gap-2", collapsed && "flex-col")}>
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-medium uppercase text-muted">
        {userEmail?.[0] ?? "?"}
      </div>
      {!collapsed && <p className="min-w-0 flex-1 truncate text-xs text-muted">{userEmail}</p>}
      <button onClick={signOut} className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-fg" aria-label="Sign out" title="Sign out">
        <LogOut className="size-4" />
      </button>
    </div>
  );
}

function DemoBanner() {
  const { data, mode } = useFinance();
  if (!data.settings.isDemo) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-2.5 text-[13px]">
      <p className="text-fg">
        <span className="font-medium text-warning">Demo data.</span>{" "}
        <span className="text-muted">
          You're viewing example Australian figures{mode !== "supabase" ? ", saved in this browser" : ""}. Investment prices are illustrative, not live market data.
        </span>
      </p>
      <Link href="/settings#data" className="font-medium text-warning underline-offset-4 hover:underline">
        {mode === "artifact" ? "Start with my own data" : "Reset or clear"}
      </Link>
    </div>
  );
}

function LoadingState() {
  return (
    <div aria-busy="true" aria-label="Loading your data" className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}

function ErrorState() {
  const { error, reload } = useFinance();
  return (
    <div role="alert" className="mx-auto mt-20 max-w-md rounded-2xl border border-danger/25 bg-danger-soft p-6 text-center">
      <p className="font-medium text-fg">We couldn't load your data</p>
      <p className="mt-1 text-sm text-muted">{error}</p>
      <Button className="mt-5" onClick={reload}>Try again</Button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { status } = useFinance();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("ledger:sidebar") === "collapsed");
    } catch {}
  }, []);
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = drawer ? "hidden" : "";
  }, [drawer]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("ledger:sidebar", c ? "expanded" : "collapsed");
      } catch {}
      return !c;
    });
  };

  return (
    <div className="app-glow min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-3 focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface/80 backdrop-blur-xl transition-[width] duration-200 lg:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <div className={cn("flex h-16 items-center", collapsed ? "justify-center" : "px-5")}>
          <Logo collapsed={collapsed} />
        </div>
        <div className={cn("flex-1 overflow-y-auto py-2", collapsed ? "px-2.5" : "px-3")}>
          <NavLinks collapsed={collapsed} />
        </div>
        <div className={cn("space-y-3 border-t border-line p-3")}>
          <AccountFooter collapsed={collapsed} />
          <InstallButton collapsed={collapsed} />
          <button
            onClick={toggle}
            className="flex h-8 w-full items-center justify-center gap-2 rounded-lg text-xs text-muted transition hover:bg-surface-2 hover:text-fg"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/80 px-4 backdrop-blur-xl lg:hidden">
        <Logo />
        <button
          onClick={() => setDrawer(true)}
          className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
          aria-label="Open menu"
          aria-expanded={drawer}
          aria-controls="mobile-drawer"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {/* Mobile drawer */}
      <div
        className={cn("fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity lg:hidden", drawer ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={() => setDrawer(false)}
        aria-hidden
      />
      <aside
        id="mobile-drawer"
        aria-label="Menu"
        aria-hidden={!drawer}
        inert={!drawer}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-line bg-surface transition-transform duration-200 lg:hidden",
          drawer ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <Logo />
          <button onClick={() => setDrawer(false)} className="rounded-lg p-2 text-muted hover:bg-surface-2" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <NavLinks onNavigate={() => setDrawer(false)} />
        </div>
        <div className="space-y-3 border-t border-line p-3">
          <AccountFooter />
          <InstallButton />
        </div>
      </aside>

      {/* Mobile bottom tabs */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {NAV.filter((n) => MOBILE_TABS.includes(n.href)).map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn("flex flex-col items-center gap-1 py-2.5 text-[10.5px]", active ? "text-accent" : "text-muted")}>
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-1 py-2.5 text-[10.5px] text-muted">
          <Menu className="size-5" aria-hidden />
          More
        </button>
      </nav>

      <main
        id="main"
        className={cn(
          "px-4 pb-28 pt-6 transition-[padding] duration-200 sm:px-6 lg:pb-12 lg:pt-8",
          collapsed ? "lg:pl-[calc(68px+2rem)]" : "lg:pl-[calc(15rem+2rem)]",
          "lg:pr-8",
        )}
      >
        <div className="mx-auto max-w-[1400px]">
          {status === "loading" && <LoadingState />}
          {status === "error" && <ErrorState />}
          {status === "ready" && (
            <div key={pathname} className="fade-in">
              <DemoBanner />
              {children}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
