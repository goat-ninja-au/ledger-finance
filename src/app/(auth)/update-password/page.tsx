"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { AuthCard } from "@/components/auth-card";
import { Button, Field, Input } from "@/components/ui";
import { newPasswordSchema } from "@/lib/schemas";
import { getBrowserSupabase } from "@/lib/supabase/client";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof newPasswordSchema>>({ resolver: zodResolver(newPasswordSchema) });

  const submit = handleSubmit(async ({ password }) => {
    setError(null);
    const sb = getBrowserSupabase();
    if (!sb) return;
    const { error } = await sb.auth.updateUser({ password });
    if (error) return setError(error.message.includes("session") ? "Your reset link has expired. Request a new one." : error.message);
    router.replace("/overview");
  });

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <p role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <Field label="New password" error={errors.password?.message} hint="At least 8 characters">{(p) => <Input {...p} type="password" autoComplete="new-password" {...register("password")} />}</Field>
        <Field label="Confirm password" error={errors.confirm?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...register("confirm")} />}</Field>
        <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>Update password</Button>
      </form>
    </AuthCard>
  );
}
