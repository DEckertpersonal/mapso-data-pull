// rules-ask -- Supabase Edge Function behind the app's "Ask about the rules" screen.
//
// Deployed in the "mapso" project (tfpmjybkehqacumxiyux). The app sends the conversation (last few turns); this
// function adds the JBL rules knowledge base (kb.ts, built by scripts/build-rules-kb.py) and asks Claude.
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   from console.anthropic.com (never put it in the app)
//   JBL_SYNC_DB_KEY     already set for jbl-sync (else SUPABASE_SERVICE_ROLE_KEY is used)
// Limits: PER_DEVICE_PER_DAY questions per phone, ALL_PER_DAY for everyone (New York days), counted in
// rules_ask_usage by rules_ask_bump() (14_rules_ask.sql). No question text is stored.

import Anthropic from "npm:@anthropic-ai/sdk@1.17.0";
import { CAPTURED, INSTRUCTIONS, KB } from "./kb.ts";

declare const Deno: any;

const MODEL = "claude-opus-5-5";
const PER_DEVICE_PER_DAY = 25;
const ALL_PER_DAY = 400;
const MAX_TURNS = 6;
const MAX_QUESTION_CHARS = 600;
const MAX_ANSWER_CHARS = 3000;

const APP_NOTES = `
You are inside the MAPSO Hoops phone app (an unofficial app for the Map-SO club). The answer is shown as plain text
on a small screen:
- No markdown: no headings, tables, bold or asterisks. Short lines; use "• " for a list when it helps.
- Keep it under about 150 words unless the person asks for more.
- End with the source in parentheses, e.g. (Season Rules -- Pressing).
- You only answer questions about JBL rules, policies, codes of conduct and gyms. For anything else, say briefly
  that you only cover JBL rules and policies.`;

const SYSTEM = [
  { type: "text", text: `${INSTRUCTIONS}\n${APP_NOTES}` },
  {
    type: "text",
    text: `<knowledge_file name="JBL_RULES_KB.md" captured="${CAPTURED}">\n${KB}\n</knowledge_file>`,
    cache_control: { type: "ephemeral", ttl: "1h" },
  },
];

const env = (k: string) => Deno.env.get(k);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Turn = { role: "user" | "assistant"; content: string };

/** Clean up what the app sent; null if it is not a usable conversation. */
export function cleanTurns(raw: unknown): Turn[] | null {
  if (!Array.isArray(raw)) return null;
  const turns = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: String(m.content).trim().slice(0, m.role === "user" ? MAX_QUESTION_CHARS : MAX_ANSWER_CHARS) }))
    .slice(-MAX_TURNS) as Turn[];
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") return null;
  // roles must alternate
  return turns.every((t, i) => i === 0 || t.role !== turns[i - 1].role) ? turns : null;
}

async function bump(device: string): Promise<{ device_count: number; total_count: number }> {
  const key = env("JBL_SYNC_DB_KEY") ?? env("SUPABASE_SERVICE_ROLE_KEY");
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/rules_ask_bump`, { method: "POST", headers, body: JSON.stringify({ p_device: device }) });
  if (!r.ok) throw new Error(`usage counter: HTTP ${r.status}`);
  const rows = await r.json();
  return Array.isArray(rows) ? rows[0] : rows;
}

async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "bad_request" }, 405);
  const body = await req.json().catch(() => null);
  const device = String(body?.device ?? "");
  const turns = cleanTurns(body?.messages);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(device) || !turns) return json({ error: "bad_request" }, 400);
  if (!env("ANTHROPIC_API_KEY")) return json({ error: "not_configured", message: "Rules answers are not switched on yet." }, 503);

  try {
    const use = await bump(device);
    if (use.device_count > PER_DEVICE_PER_DAY) return json({ error: "limit", message: `That's ${PER_DEVICE_PER_DAY} questions today. Try again tomorrow.` }, 429);
    if (use.total_count > ALL_PER_DAY) return json({ error: "limit", message: "Rules answers are busy today. Try again tomorrow." }, 429);
  } catch (e) {
    console.error(e);
    return json({ error: "server", message: "Something went wrong. Try again." }, 500);
  }

  const client = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") });
  try {
    const params: any = {
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: turns,
    };
    const res: any = await client.beta.messages.create(params);
    const answer = (res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
    if (res.stop_reason === "refusal" || !answer) {
      return json({ answer: "I can't answer that one. Try asking about a specific JBL rule or policy.", captured: CAPTURED });
    }
    const u = res.usage ?? {};
    console.log(JSON.stringify({ in: u.input_tokens, cache_read: u.cache_read_input_tokens, cache_write: u.cache_creation_input_tokens, out: u.output_tokens }));
    return json({ answer, captured: CAPTURED });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error("ANTHROPIC_API_KEY was rejected");
    else if (e instanceof Anthropic.RateLimitError) return json({ error: "busy", message: "Lots of questions right now. Try again in a minute." }, 429);
    else console.error(e instanceof Anthropic.APIError ? `Claude API ${e.status}: ${e.message}` : e);
    return json({ error: "server", message: "Something went wrong. Try again." }, 500);
  }
}

if (typeof Deno !== "undefined") Deno.serve(handler);
