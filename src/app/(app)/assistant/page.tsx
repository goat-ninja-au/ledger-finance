"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Bot, Calculator, KeyRound, Loader2, RotateCcw, Sparkles, User } from "lucide-react";
import { Badge, Button, Card, CardHeader, PageHeader, Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  budgetProgress,
  netWorthHistory,
  netWorthSummary,
  projectGoal,
  spendingByCategory,
  subscriptionTotals,
  sumBy,
  txBetween,
  txInMonth,
} from "@/lib/finance";
import { addMonths, formatDate, formatMoney, monthKey, toISO } from "@/lib/format";
import { useFinance } from "@/providers/finance-provider";
import { IS_ARTIFACT, IS_PAGES } from "@/lib/env";
import { claudeUse } from "@/lib/claude-runtime";
import { ASSISTANT_SYSTEM_PROMPT, buildFinancialContext } from "@/lib/ai-context";

type Sample = ((input: { role: "user" | "assistant"; content: string }[], opts?: { onText?: (p: { text: string }) => void; cache?: boolean; signal?: AbortSignal }) => Promise<{ text: string }>);

const SUGGESTIONS = [
  "How much did I spend this month?",
  "What category am I spending the most on?",
  "How much did I save this year?",
  "How has my net worth changed?",
  "What subscriptions am I paying for?",
  "Am I staying within my budgets?",
  "How long will it take to reach my savings goals?",
];

interface Msg {
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

export default function AssistantPage() {
  const { data, mode } = useFinance();
  const [status, setStatus] = useState<"checking" | "ready" | "missing" | "error">("checking");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const sampleRef = useRef<Sample | null>(null);

  useEffect(() => {
    if (IS_ARTIFACT) {
      claudeUse<Sample>("sample").then((sm) => {
        sampleRef.current = sm;
        setStatus(sm ? "ready" : "missing");
      });
      return;
    }
    if (IS_PAGES) {
      setStatus("missing");
      return;
    }
    fetch("/api/assistant")
      .then((r) => r.json())
      .then((j: { configured: boolean }) => setStatus(j.configured ? "ready" : "missing"))
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || sending) return;
    const next: Msg[] = [...messages.filter((m) => !m.error), { role: "user", content: q }];
    setMessages(next);
    setInput("");
    setSending(true);
    if (IS_ARTIFACT && sampleRef.current) {
      // Hosted on Claude: ask Claude directly with the computed summary. Memoryless, so send everything each time.
      const preamble = `${ASSISTANT_SYSTEM_PROMPT}\n\n<financial_data>\n${buildFinancialContext(data)}\n</financial_data>\n\n`;
      const input = next.map((m, i) => ({ role: m.role, content: i === 0 ? `${preamble}Question: ${m.content}` : m.content }));
      setMessages((m) => [...m, { role: "assistant", content: "" }]);
      try {
        const res = await sampleRef.current(input, {
          cache: false,
          onText: ({ text }) => setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: text }]),
        });
        setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: res.text || "I couldn't produce an answer for that." }]);
      } catch (e) {
        const code = (e as { code?: string })?.code;
        if (code === "not_granted") setStatus("missing");
        const msg = code === "rate_limited" ? "Claude is busy right now. Wait a moment and try again." : (e as { message?: string })?.message || "Something went wrong.";
        setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: msg, error: true }]);
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
      return;
    }
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // In local mode the browser sends its own data; in Supabase mode the server loads it (and ignores this).
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), data: mode === "local" ? data : undefined }),
      });
      const j = (await res.json()) as { reply?: string; error?: string; code?: string };
      if (j.code === "not_configured") setStatus("missing");
      setMessages((m) => [...m, res.ok && j.reply ? { role: "assistant", content: j.reply } : { role: "assistant", content: j.error ?? "Something went wrong.", error: true }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Couldn't reach the server. Check your connection and try again.", error: true }]);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  return (
    <>
      <PageHeader
        title="AI assistant"
        description="Ask questions about your own financial data. Powered by Claude."
        actions={messages.length > 0 && <Button variant="ghost" icon={RotateCcw} onClick={() => setMessages([])}>New chat</Button>}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="flex min-h-[560px] flex-col xl:col-span-2">
          {status === "checking" && <div className="space-y-3 p-6"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-24" /></div>}
          {(status === "missing" || status === "error") && <SetupMessage failed={status === "error"} />}
          {status === "ready" && (
            <>
              <div className="flex-1 space-y-5 overflow-y-auto p-5" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                    <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent"><Sparkles className="size-5" aria-hidden /></span>
                    <p className="mt-4 font-medium">What would you like to know?</p>
                    <p className="mt-1 max-w-sm text-sm text-muted">Answers are based only on the data in your Ledger.{data.settings.isDemo && " You're currently using demo data."}</p>
                    <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} onClick={() => send(s)} className="rounded-full border border-line-strong bg-surface-2 px-3 py-1.5 text-[13px] text-muted transition hover:border-accent/40 hover:text-fg">
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.filter((m) => m.content).map((m, i) => <Bubble key={i} msg={m} />)
                )}
                {sending && !(messages[messages.length - 1]?.role === "assistant" && messages[messages.length - 1]?.content) && (
                  <div className="flex items-center gap-3 text-sm text-muted">
                    <span className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent"><Bot className="size-4" aria-hidden /></span>
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Analysing your data…
                  </div>
                )}
                <div ref={endRef} />
              </div>
              <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="border-t border-line p-3">
                <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-surface-2 p-1.5 focus-within:border-accent/50 focus-within:ring-2 focus-within:ring-accent/15">
                  <label htmlFor="ask" className="sr-only">Ask a question</label>
                  <textarea
                    id="ask"
                    ref={inputRef}
                    rows={1}
                    value={input}
                    maxLength={2000}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void send(input);
                      }
                    }}
                    placeholder="Ask about your spending, budgets, goals…"
                    className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-fg placeholder:text-faint focus:outline-none"
                  />
                  <Button type="submit" variant="primary" size="icon" disabled={!input.trim() || sending} aria-label="Send question"><ArrowUp className="size-4" /></Button>
                </div>
                <p className="mt-2 px-1 text-[11px] text-faint">General information only — not financial or tax advice.</p>
              </form>
            </>
          )}
        </Card>

        <QuickFacts />
      </div>
    </>
  );
}

function Bubble({ msg }: { msg: Msg }) {
  const user = msg.role === "user";
  return (
    <div className={cn("flex gap-3", user && "flex-row-reverse")}>
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", user ? "bg-surface-3 text-muted" : "bg-accent-soft text-accent")}>
        {user ? <User className="size-4" aria-hidden /> : <Bot className="size-4" aria-hidden />}
      </span>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
          user ? "bg-surface-3 text-fg" : msg.error ? "border border-danger/25 bg-danger-soft text-danger" : "border border-line bg-surface-2 text-fg",
        )}
      >
        <span className="sr-only">{user ? "You said:" : "Assistant:"}</span>
        <RichText text={msg.content} />
      </div>
    </div>
  );
}

/** Minimal, safe markdown: paragraphs, bullet lists and **bold**. No HTML injection. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>));
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-faint">
              {lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-wrap">{inline(b)}</p>;
      })}
    </div>
  );
}

function SetupMessage({ failed }: { failed: boolean }) {
  if (IS_PAGES) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-warning-soft text-warning"><KeyRound className="size-5" aria-hidden /></span>
        <h2 className="mt-4 font-medium">AI chat isn't part of the free web version</h2>
        <p className="mt-1 max-w-md text-sm text-muted">It needs a server to keep the Claude API key secret. Run the full app with an API key (see the README on GitHub) to use it. The quick facts panel works here.</p>
      </div>
    );
  }
  if (IS_ARTIFACT) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-warning-soft text-warning"><KeyRound className="size-5" aria-hidden /></span>
        <h2 className="mt-4 font-medium">The AI assistant isn't available in this view</h2>
        <p className="mt-1 max-w-md text-sm text-muted">Open Ledger on claude.ai while signed in, and allow it to use Claude when asked. The quick facts panel works everywhere.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-warning-soft text-warning"><KeyRound className="size-5" aria-hidden /></span>
      <h2 className="mt-4 font-medium">{failed ? "Couldn't check the AI setup" : "The AI assistant isn't connected yet"}</h2>
      <p className="mt-1 max-w-md text-sm text-muted">
        {failed
          ? "The server didn't respond. Make sure the app is running, then refresh."
          : "Ledger uses the Claude API to answer questions. The key stays on the server and is never sent to your browser."}
      </p>
      {!failed && (
        <ol className="mt-6 w-full max-w-md space-y-2 text-left text-sm">
          {[
            <>Create an API key at <span className="text-fg">console.anthropic.com</span></>,
            <>Add <code className="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-fg">ANTHROPIC_API_KEY=your-key</code> to <code className="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-fg">.env.local</code></>,
            <>Restart the server (<code className="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-fg">npm run dev</code>) and reload this page</>,
          ].map((s, i) => (
            <li key={i} className="flex gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-muted">
              <span className="num grid size-5 shrink-0 place-items-center rounded-full bg-surface-3 text-xs text-fg">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-5 text-xs text-faint">In the meantime, the quick facts panel is calculated directly from your data.</p>
    </div>
  );
}

/** Deterministic answers to the common questions — always available, no AI involved. */
function QuickFacts() {
  const { data } = useFinance();
  const { currency, dateFormat, fyStartMonth } = data.settings;
  const facts = useMemo(() => {
    const now = new Date();
    const month = monthKey(now);
    const cur = txInMonth(data.transactions, month);
    const top = spendingByCategory(cur)[0];
    const fyStart = (now.getMonth() + 1 >= fyStartMonth ? now.getFullYear() : now.getFullYear() - 1);
    const fyStartISO = toISO(new Date(fyStart, fyStartMonth - 1, 1));
    const fyTx = txBetween(data.transactions, fyStartISO, toISO(now));
    const nw = netWorthSummary(data);
    const hist = netWorthHistory(data, null);
    const yearAgo = [...hist].reverse().find((h) => h.date <= toISO(addMonths(now, -12)));
    const budgets = budgetProgress(data.budgets, data.transactions, month);
    const subs = subscriptionTotals(data.subscriptions);
    const nextGoal = data.goals.map((g) => ({ g, p: projectGoal(g, now) })).filter((x) => x.p.remaining > 0).sort((a, b) => (a.p.monthsToGo ?? 1e9) - (b.p.monthsToGo ?? 1e9))[0];
    return [
      { q: "Spent this month", a: formatMoney(sumBy(cur, "expense"), currency) },
      { q: "Top category this month", a: top ? `${top.name} · ${formatMoney(top.value, currency, { cents: false })}` : "—" },
      { q: "Saved this financial year", a: formatMoney(sumBy(fyTx, "income") - sumBy(fyTx, "expense"), currency, { cents: false }) },
      { q: "Net worth change (12 months)", a: yearAgo ? formatMoney(nw.netWorth - yearAgo.netWorth, currency, { cents: false, sign: true }) : "Not enough history" },
      { q: "Subscriptions", a: `${subs.count} active · ${formatMoney(subs.monthly, currency)}/mo` },
      { q: "Budgets this month", a: budgets.length ? `${budgets.filter((b) => b.status === "over").length} over · ${budgets.filter((b) => b.status === "ok").length} on track` : "None set" },
      { q: nextGoal ? `Next goal: ${nextGoal.g.name}` : "Savings goals", a: nextGoal ? (nextGoal.p.estimatedDate ? `~${formatDate(nextGoal.p.estimatedDate, dateFormat)}` : "No contributions set") : "None in progress" },
    ];
  }, [data, currency, dateFormat, fyStartMonth]);

  return (
    <Card>
      <CardHeader title="Quick facts" description="Calculated directly from your data" action={<Badge><Calculator className="size-3" aria-hidden /> Not AI</Badge>} />
      <dl className="mt-3 divide-y divide-line">
        {facts.map((f) => (
          <div key={f.q} className="flex items-center justify-between gap-4 px-5 py-3">
            <dt className="text-[13px] text-muted">{f.q}</dt>
            <dd className="num text-right text-sm font-medium">{f.a}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
