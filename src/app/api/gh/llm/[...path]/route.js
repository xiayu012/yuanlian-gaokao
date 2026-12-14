import { NextResponse } from 'next/server';
import { verifyGithub } from '@/lib/ghoidc.server';
import { gatewayToken } from '@/lib/chat.server';
import { q, hasDB } from '@/lib/db.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 给仓库里的“AI 开发”工作流用的模型通道：GitHub 身份令牌验明是本仓库 main 上的 ai-dev.yml，
// 再用本项目的 Vercel 身份转给 AI Gateway。仓库里不存任何密钥。每天最多 AGENT_DAILY 次请求。
const AGENT_DAILY = 600;
const ALLOWED = /^v1\/messages(\/count_tokens)?$/;
const MODELS = /^(anthropic\/)?claude-(haiku|sonnet)-/;

export async function POST(req, { params }) {
  const path = (await params).path.join('/');
  if (!ALLOWED.test(path)) return new NextResponse(null, { status: 404 });
  if (!(await verifyGithub(req, ['ai-dev.yml']))) return NextResponse.json({ type: 'error', error: { type: 'authentication_error', message: 'not allowed' } }, { status: 401 });
  const body = await req.text();
  if (body.length > 4e6) return new NextResponse(null, { status: 413 });
  let model = '';
  try { model = JSON.parse(body).model || ''; } catch {}
  if (!MODELS.test(model)) return NextResponse.json({ type: 'error', error: { type: 'invalid_request_error', message: 'model not allowed' } }, { status: 400 });
  if (hasDB() && path === 'v1/messages') {
    const d = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const r = await q(`INSERT INTO chat_usage (day, k, n) VALUES ($1, 'agent', 1) ON CONFLICT (day, k) DO UPDATE SET n = chat_usage.n + 1 RETURNING n`, [d]);
    if (r[0]?.n > AGENT_DAILY) return NextResponse.json({ type: 'error', error: { type: 'rate_limit_error', message: 'daily limit' } }, { status: 429 });
  }
  const token = await gatewayToken(req);
  const up = await fetch(`https://ai-gateway.vercel.sh/claude-code/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`, 'content-type': 'application/json',
      'anthropic-version': req.headers.get('anthropic-version') || '2023-06-01',
      ...(req.headers.get('anthropic-beta') ? { 'anthropic-beta': req.headers.get('anthropic-beta') } : {}),
    },
    body,
  });
  const h = new Headers();
  for (const k of ['content-type', 'request-id']) if (up.headers.get(k)) h.set(k, up.headers.get(k));
  return new Response(up.body, { status: up.status, headers: h });
}
