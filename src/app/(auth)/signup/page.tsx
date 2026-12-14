"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import type { z } from "zod";
import { AuthCard } from "@/components/auth-card";
import { Button, Field, Input } from "@/components/ui";
import { signupSchema } from "@/lib/schemas";
import { getBrowserSupabase } from "@/lib/supabase/client";

type Values = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(signupSchema) });

  const submit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const sb = getBrowserSupabase();
    if (!sb) return;
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (error) return setError(error.message);
    if (data.session) {
      router.replace("/overview");
      router.refresh();
    } else setSent(true);
  });

  return (
    <AuthCard title="Create your account" description="Private, secure personal finance" footer={<>Already have an account? <Link href="/login" className="text-accent hover:underline">Sign in</Link></>}>
      {sent ? (
        <div className="text-center text-sm">
          <MailCheck className="mx-auto size-6 text-accent" aria-hidden />
          <p className="mt-3 font-medium">Check your email</p>
          <p className="mt-1 text-muted">We've sent a confirmation link. Open it to finish creating your account.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
          <Field label="Password" error={errors.password?.message} hint="At least 8 characters">{(p) => <Input {...p} type="password" autoComplete="new-password" {...register("password")} />}</Field>
          <Field label="Confirm password" error={errors.confirm?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register("confirm")} />}</Field>
          <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Create account</Button>
          <p className="text-center text-xs text-faint">Ledger never asks for your bank login.</p>
        </form>
      )}
    </AuthCard>
  );
}
