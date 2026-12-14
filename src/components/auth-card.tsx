"use client";

import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/config";
import { Button, Card } from "@/components/ui";

export function AuthCard({ title, description, children, footer }: { title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <>
      <div className="mb-8 flex flex-col items-center text-center">
        <span className="grid size-10 place-items-center rounded-xl bg-accent/15 ring-1 ring-accent/30">
          <svg viewBox="0 0 24 24" className="size-5 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M5 19V5M5 19h14M9 15l3-4 3 2 4-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h1 className="mt-5 text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <Card className="p-6">
        {isSupabaseConfigured ? children : (
          <div className="text-center text-sm">
            <FlaskConical className="mx-auto size-5 text-warning" aria-hidden />
            <p className="mt-3 font-medium">Accounts aren't enabled</p>
            <p className="mt-1 text-muted">Supabase isn't configured, so Ledger is running in local mode with data saved in this browser.</p>
            <Link href="/overview" className="mt-5 block"><Button variant="primary" className="w-full">Continue in local mode</Button></Link>
          </div>
        )}
      </Card>
      {isSupabaseConfigured && footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
    </>
  );
}
