import { NextResponse } from "next/server";
import { ASSISTANT_SYSTEM_PROMPT, buildFinancialContext } from "@/lib/ai-context";
import { isSupabaseConfigured } from "@/lib/config";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { loadAllForUser } from "@/lib/store/supabase";
import { getServerSupabase } from "@/lib/supabase/server";
import type { FinanceData } from "@/lib/types";

// Server-only: the API key is read here and never sent to the browser.
const API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const MAX_MESSAGES = 12;
const MAX_CHARS = 4000;

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: Boolean(API_KEY), mode: isSupabaseConfigured ? "supabase" : "local", model: MODEL });
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function isFinanceData(v: unknown): v is FinanceData {
  if (!v || typeof v !== "object") return false;
  const d = v as Record<string, unknown>;
  return ["transactions", "budgets", "goals", "holdings", "pricePoints", "balances", "snapshots", "subscriptions"].every((k) => Array.isArray(d[k]));
}

export async function POST(req: Request) {
  if (!API_KEY) {
    return NextResponse.json(
      { code: "not_configured", error: "The AI assistant isn't set up. Add ANTHROPIC_API_KEY to your server environment." },
      { status: 503 },
    );
  }

  let body: { messages?: unknown; data?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is ChatMessage => !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "Send a question to ask." }, { status: 400 });
  }
  // The API requires the conversation to start with a user turn.
  while (messages.length && messages[0].role !== "user") messages.shift();

  // Resolve whose data to analyse.
  let data: FinanceData;
  if (isSupabaseConfigured) {
    // Authenticated mode: load ONLY the signed-in user's rows (RLS enforced). Client-sent data is ignored.
    const sb = await getServerSupabase();
    const { data: auth } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    if (!sb || !auth.user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    try {
      data = await loadAllForUser(sb);
    } catch {
      return NextResponse.json({ error: "Couldn't load your data." }, { status: 500 });
    }
  } else {
    // Local demo mode: the browser sends its own locally stored data.
    if (!isFinanceData(body.data)) return NextResponse.json({ error: "Missing financial data." }, { status: 400 });
    data = body.data;
    data.settings = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
  }

  const context = buildFinancialContext(data);

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1024,
        system: `${ASSISTANT_SYSTEM_PROMPT}\n\n<financial_data>\n${context}\n</financial_data>`,
        messages,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("Anthropic API error", res.status, detail.slice(0, 500));
      const msg = res.status === 401 ? "The Claude API key was rejected. Check ANTHROPIC_API_KEY." :
        res.status === 429 ? "The AI service is busy (rate limited). Try again shortly." :
        "The AI service returned an error. Try again.";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    const json = (await res.json()) as { content?: { type: string; text?: string }[] };
    const reply = (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    return NextResponse.json({ reply: reply || "I couldn't produce an answer for that." });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Couldn't reach the AI service." }, { status: 502 });
  }
}
