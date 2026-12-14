"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import type { z } from "zod";
import { AuthCard } from "@/components/auth-card";
import { Button, Field, Input } from "@/components/ui";
import { emailSchema } from "@/lib/schemas";
import { getBrowserSupabase } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema) });

  const submit = handleSubmit(async ({ email }) => {
    setError(null);
    const sb = getBrowserSupabase();
    if (!sb) return;
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/update-password` });
    if (error) return setError(error.message);
    setSent(true);
  });

  return (
    <AuthCard title="Reset your password" description="We'll email you a secure reset link" footer={<Link href="/login" className="text-accent hover:underline">Back to sign in</Link>}>
      {sent ? (
        <div className="text-center text-sm">
          <MailCheck className="mx-auto size-6 text-accent" aria-hidden />
          <p className="mt-3 font-medium">Check your email</p>
          <p className="mt-1 text-muted">If an account exists for that address, a reset link is on its way.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
          <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
    </AuthCard>
  );
}
