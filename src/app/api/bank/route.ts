import { NextResponse } from "next/server";
import type { BankStatus } from "@/lib/bank-types";
import { BasiqError, basiqConfigured, deleteBasiqUser, isSandboxKeyHint } from "@/lib/server/basiq";
import { removeLink, resolveAccess, validBasiqId } from "@/lib/server/bank-access";

export const dynamic = "force-dynamic";

/** Is bank sync available, and is this person linked? */
export async function GET() {
  const access = await resolveAccess();
  const status: BankStatus = {
    configured: basiqConfigured,
    allowed: access.ok,
    reason: access.ok ? undefined : access.error,
    linked: access.ok && access.mode === "supabase" ? Boolean(access.basiqUserId) : false,
    mode: access.ok ? access.mode : "local",
    sandbox: isSandboxKeyHint(),
  };
  return NextResponse.json(status);
}

/** Disconnect: delete the Basiq user (revokes access to the bank data) and forget the link. */
export async function DELETE(req: Request) {
  if (!basiqConfigured) return NextResponse.json({ error: "Bank sync isn't set up." }, { status: 503 });
  const access = await resolveAccess();
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    if (access.mode === "supabase") {
      if (access.basiqUserId) await deleteBasiqUser(access.basiqUserId);
      await removeLink(access.userId);
    } else {
      const body = (await req.json().catch(() => ({}))) as { basiqUserId?: unknown };
      if (validBasiqId(body.basiqUserId)) await deleteBasiqUser(body.basiqUserId);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't disconnect." }, { status: e instanceof BasiqError ? e.status : 500 });
  }
}
