import { NextResponse } from "next/server";
import { z } from "zod";
import { BasiqError, basiqConfigured, consentUrl, createBasiqUser } from "@/lib/server/basiq";
import { resolveAccess, saveLink, validBasiqId } from "@/lib/server/bank-access";

export const dynamic = "force-dynamic";

const body = z.object({
  email: z.email().optional(),
  mobile: z.string().regex(/^\+61\d{9}$/, "Use the format +614xxxxxxxx").optional(),
  basiqUserId: z.string().optional(),
});

/** Returns a link to Basiq's consent screen, creating the Basiq user on first use. */
export async function POST(req: Request) {
  if (!basiqConfigured) return NextResponse.json({ error: "Bank sync isn't set up. Add BASIQ_API_KEY to the server environment." }, { status: 503 });
  const access = await resolveAccess();
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid details." }, { status: 400 });
  const { email, mobile } = parsed.data;

  try {
    let basiqUserId: string | null;
    if (access.mode === "supabase") {
      basiqUserId = access.basiqUserId;
      if (!basiqUserId) {
        const userEmail = access.email ?? email;
        if (!userEmail) return NextResponse.json({ error: "An email address is needed." }, { status: 400 });
        basiqUserId = await createBasiqUser(userEmail, mobile);
        await saveLink(access.userId, basiqUserId);
      }
    } else {
      basiqUserId = validBasiqId(parsed.data.basiqUserId) ? parsed.data.basiqUserId : null;
      if (!basiqUserId) {
        if (!email) return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
        basiqUserId = await createBasiqUser(email, mobile);
      }
    }
    const url = await consentUrl(basiqUserId);
    // In Supabase mode the id never needs to reach the browser.
    return NextResponse.json({ consentUrl: url, basiqUserId: access.mode === "local" ? basiqUserId : null });
  } catch (e) {
    console.error("bank connect", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't start the bank connection." }, { status: e instanceof BasiqError ? e.status : 500 });
  }
}
