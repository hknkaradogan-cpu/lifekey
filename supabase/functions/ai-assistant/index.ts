// LIFEKEY AI backend (Supabase Edge Function, Deno).
// - Verifies the caller's JWT; the AI key lives only here (ANTHROPIC_API_KEY secret).
// - Enforces per-user daily limits (free vs premium) via the ai_usage table.
// - mode "chat": answers ONLY from the user's records sent as context; returns facts / suggestions / sources.
// - mode "extract": OCR + field extraction from a document photo; missing fields are null, never guessed.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';
const LIMITS = { free: 10, premium: 200 };
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const LANG = { en: 'English', tr: 'Turkish', de: 'German', ar: 'Arabic' } as Record<string, string>;

async function callClaude(content: unknown[], system: string, maxTokens = 1200) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': ANTHROPIC_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }),
  });
  if (!res.ok) throw new Error(`ai_provider_${res.status}`);
  const data = await res.json();
  const text = (data.content ?? []).map((c: any) => c.text ?? '').join('');
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('ai_bad_response');
  return { parsed: JSON.parse(match[0]), tokens: (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!ANTHROPIC_KEY) return json({ error: 'ai_not_configured' }, 503);

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Consent is checked server-side too.
  const { data: prefs } = await admin.from('user_preferences').select('ai_consent').eq('user_id', user.id).maybeSingle();
  if (!prefs?.ai_consent) return json({ error: 'consent_required' }, 403);

  // Rate limiting.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
  const { data: sub } = await admin.from('subscriptions').select('status,current_period_end').eq('user_id', user.id).maybeSingle();
  const premium = sub?.status === 'active' && new Date(sub.current_period_end) > new Date();
  if ((count ?? 0) >= (premium ? LIMITS.premium : LIMITS.free)) return json({ error: 'rate_limited' }, 429);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const language = LANG[body.language] ?? 'English';

  try {
    if (body.mode === 'extract') {
      if (typeof body.image_base64 !== 'string' || body.image_base64.length > 12_000_000) return json({ error: 'bad_image' }, 400);
      const system = `You read photos of personal documents (passports, IDs, invoices, receipts, warranties, contracts, insurance). Return ONLY JSON with keys: title, category (one of passport, identity, driving_license, invoice, receipt, warranty, contract, insurance, travel, other), issue_date, expiry_date, purchase_date, warranty_until (all YYYY-MM-DD), amount (number), currency (ISO 4217), merchant, text (the readable text, max 3000 chars). Use null for anything not clearly printed on the document. Never guess or infer missing values. Write title in ${language}. Do not include passport/ID numbers in title.`;
      const { parsed, tokens } = await callClaude([
        { type: 'image', source: { type: 'base64', media_type: body.mime ?? 'image/jpeg', data: body.image_base64 } },
        { type: 'text', text: 'Extract the fields as JSON.' },
      ], system, 1500);
      await admin.from('ai_usage').insert({ user_id: user.id, mode: 'extract', tokens });
      const dateOk = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
      return json({
        title: typeof parsed.title === 'string' ? parsed.title.slice(0, 120) : null,
        category: typeof parsed.category === 'string' ? parsed.category : null,
        issue_date: dateOk(parsed.issue_date), expiry_date: dateOk(parsed.expiry_date), purchase_date: dateOk(parsed.purchase_date), warranty_until: dateOk(parsed.warranty_until),
        amount: typeof parsed.amount === 'number' ? parsed.amount : null,
        currency: typeof parsed.currency === 'string' && /^[A-Z]{3}$/.test(parsed.currency) ? parsed.currency : null,
        merchant: typeof parsed.merchant === 'string' ? parsed.merchant.slice(0, 120) : null,
        text: typeof parsed.text === 'string' ? parsed.text.slice(0, 3000) : null,
      });
    }

    if (body.mode === 'chat') {
      const question = String(body.question ?? '').slice(0, 1000);
      const context = JSON.stringify(body.context ?? {}).slice(0, 60000);
      const system = `You are LIFEKEY, a personal life assistant. Answer in ${language}. Use ONLY the user's records in the JSON context; never invent records, dates or amounts. Never state visa or legal rules as fact. You cannot pay bills, cancel subscriptions or change records — say so if asked, and offer a draft instead. Return ONLY JSON: {"facts": string[] (statements taken directly from records), "suggestions": string[] (advice, clearly optional), "sources": [{"type": "document"|"payment"|"reminder"|"trip", "id": string, "label": string}] (records you used), "draft": string|null (only when the user asks for a message)}.`;
      const { parsed, tokens } = await callClaude([{ type: 'text', text: `Records:\n${context}\n\nQuestion: ${question}` }], system);
      await admin.from('ai_usage').insert({ user_id: user.id, mode: 'chat', tokens });
      return json({ facts: parsed.facts ?? [], suggestions: parsed.suggestions ?? [], sources: parsed.sources ?? [], draft: parsed.draft ?? null });
    }
    return json({ error: 'unknown_mode' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
});
