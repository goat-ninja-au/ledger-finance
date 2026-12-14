import { createRoot } from "react-dom/client";
import type { ComponentType } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { FinanceProvider } from "@/providers/finance-provider";
import { ToastProvider } from "@/providers/toast-provider";
import Overview from "@/app/(app)/overview/page";
import Transactions from "@/app/(app)/transactions/page";
import Budgets from "@/app/(app)/budgets/page";
import Goals from "@/app/(app)/goals/page";
import Investments from "@/app/(app)/investments/page";
import NetWorth from "@/app/(app)/net-worth/page";
import Subscriptions from "@/app/(app)/subscriptions/page";
import Assistant from "@/app/(app)/assistant/page";
import Settings from "@/app/(app)/settings/page";
import { usePathname } from "./shims/navigation";
import { useEffect } from "react";

const ROUTES: Record<string, ComponentType> = {
  "/overview": Overview,
  "/transactions": Transactions,
  "/budgets": Budgets,
  "/goals": Goals,
  "/investments": Investments,
  "/net-worth": NetWorth,
  "/subscriptions": Subscriptions,
  "/assistant": Assistant,
  "/settings": Settings,
};

function App() {
  const path = usePathname();
  const Page = ROUTES[path] ?? Overview;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <ToastProvider>
      <FinanceProvider>
        <AppShell>
          <Page />
        </AppShell>
      </FinanceProvider>
    </ToastProvider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
