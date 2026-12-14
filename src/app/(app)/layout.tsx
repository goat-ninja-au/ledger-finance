import { AppShell } from "@/components/layout/app-shell";
import { FinanceProvider } from "@/providers/finance-provider";
import { ToastProvider } from "@/providers/toast-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <FinanceProvider>
        <AppShell>{children}</AppShell>
      </FinanceProvider>
    </ToastProvider>
  );
}
