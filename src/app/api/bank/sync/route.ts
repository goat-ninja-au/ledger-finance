import { NextResponse } from "next/server";
import { BasiqError, basiqConfigured, syncUser } from "@/lib/server/basiq";
import { resolveAccess, validBasiqId } from "@/lib/server/bank-access";

export const dynamic = "force-dynamic";

/** Fetch accounts + posted transactions from the person's connected bank(s). Read-only. */
export async function POST(req: Request) {
  if (!basiqConfigured) return NextResponse.json({ error: "Bank sync isn't set up." }, { status: 503 });
  const access = await resolveAccess();
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const body = (await req.json().catch(() => ({}))) as { basiqUserId?: unknown; since?: unknown };

  const basiqUserId = access.mode === "supabase" ? access.basiqUserId : validBasiqId(body.basiqUserId) ? body.basiqUserId : null;
  if (!basiqUserId) return NextResponse.json({ error: "No bank is connected yet." }, { status: 400 });
  const since = typeof body.since === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.since) ? body.since : undefined;

  try {
    return NextResponse.json(await syncUser(basiqUserId, since));
  } catch (e) {
    console.error("bank sync", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Sync failed." }, { status: e instanceof BasiqError ? e.status : 500 });
  }
}
