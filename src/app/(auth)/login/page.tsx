"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { AuthCard } from "@/components/auth-card";
import { Button, Field, Input } from "@/components/ui";
import { loginSchema } from "@/lib/schemas";
import { getBrowserSupabase } from "@/lib/supabase/client";

type Values = z.infer<typeof loginSchema>;

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(params.get("error"));
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(loginSchema) });

  const submit = handleSubmit(async ({ email, password }) => {
    setError(null);
    const sb = getBrowserSupabase();
    if (!sb) return;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return setError(error.message === "Invalid login credentials" ? "Incorrect email or password." : error.message);
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/overview");
    router.refresh();
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="email" {...register("email")} />}</Field>
      <Field label="Password" error={errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="current-password" {...register("password")} />}</Field>
      <div className="flex justify-end"><Link href="/reset-password" className="text-xs text-muted hover:text-accent">Forgot password?</Link></div>
      <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Sign in</Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthCard title="Welcome back" description="Sign in to your Ledger" footer={<>New to Ledger? <Link href="/signup" className="text-accent hover:underline">Create an account</Link></>}>
      <Suspense><LoginForm /></Suspense>
    </AuthCard>
  );
}
