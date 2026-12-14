// Decides whose Basiq user a request may touch.
//
// Supabase mode: the link is stored server-side in `bank_links` (users can read
// their own row but can't write it), so a person can never point the server at
// someone else's bank data. Writing the link needs SUPABASE_SERVICE_ROLE_KEY.
//
// Local mode (no accounts): single-person use on your own machine. The browser
// keeps the Basiq user id. Allowed in development, or when
// ALLOW_LOCAL_BANK_SYNC=true is set for a private deployment.
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, SUPABASE_URL } from "../config";
import { getServerSupabase } from "../supabase/server";

const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export type Access =
  | { ok: true; mode: "supabase"; userId: string; email: string | null; basiqUserId: string | null }
  | { ok: true; mode: "local" }
  | { ok: false; status: number; error: string };

export async function resolveAccess(): Promise<Access> {
  if (!isSupabaseConfigured) {
    const allowed = process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_BANK_SYNC === "true";
    if (!allowed) {
      return { ok: false, status: 403, error: "Bank sync is turned off on this deployment. Use Supabase accounts, or set ALLOW_LOCAL_BANK_SYNC=true for a private, single-person deployment." };
    }
    return { ok: true, mode: "local" };
  }
  const sb = await getServerSupabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !data.user) return { ok: false, status: 401, error: "Please sign in." };
  const { data: link } = await sb.from("bank_links").select("basiq_user_id").maybeSingle();
  return { ok: true, mode: "supabase", userId: data.user.id, email: data.user.email ?? null, basiqUserId: link?.basiq_user_id ?? null };
}

function admin() {
  if (!SERVICE_KEY) throw new Error("Bank sync with accounts needs SUPABASE_SERVICE_ROLE_KEY on the server.");
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

export async function saveLink(userId: string, basiqUserId: string) {
  const { error } = await admin().from("bank_links").upsert({ user_id: userId, basiq_user_id: basiqUserId, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function removeLink(userId: string) {
  const { error } = await admin().from("bank_links").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export const serviceRoleConfigured = () => Boolean(SERVICE_KEY);

/** Basiq user ids are UUID-like; reject anything else before it reaches a URL. */
export const validBasiqId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);
