import { NextResponse } from 'next/server';
import { chat, gatewayToken, takeQuota } from '@/lib/chat.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const clip = (s, n) => String(s ?? '').slice(0, n);
// 网页传来的当前题目只当资料，长度都截断
function cleanCtx(c) {
  if (!c || typeof c !== 'object') return {};
  const it = c.item && typeof c.item === 'object' && JSON.stringify(c.item).length < 20000 ? c.item : null;
  return {
    page: clip(c.page, 40), pid: clip(c.pid, 40), title: clip(c.title, 80), gradeName: clip(c.gradeName, 20),
    hs: !!c.hs, mastery: typeof c.mastery === 'number' ? c.mastery : undefined,
    lesson: clip(c.lesson, 2500), item: it,
    answered: !!c.answered, ok: !!c.ok, skipped: !!c.skipped, input: clip(c.input, 200),
  };
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad' }, { status: 400 }); }
  const device = clip(body?.d, 40).replace(/[^\w-]/g, '') || 'anon';
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const raw = Array.isArray(body?.msgs) ? body.msgs.slice(-12) : [];
  const messages = raw
    .filter(m => m && (m.r === 'u' || m.r === 'a') && m.t)
    .map(m => ({ role: m.r === 'u' ? 'user' : 'assistant', content: clip(m.t, 1500) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') return NextResponse.json({ error: 'bad' }, { status: 400 });
  let ctx = {};
  try { ctx = cleanCtx(body.ctx); } catch {}
  try {
    const stop = await takeQuota(device, ip);
    if (stop) return NextResponse.json({ text: stop, limited: true });
  } catch {}
  const token = await gatewayToken(req);
  if (!token) return NextResponse.json({ text: '老师暂时不在线，稍后再试。' , down: true });
  try {
    const r = await chat({ token, ctx, messages });
    return NextResponse.json({ text: r.text || '我没想好怎么说，换个问法试试？', m: r.model.includes('sonnet') ? 's' : 'h' });
  } catch (e) {
    console.error('chat failed', String(e.message || e).slice(0, 500));
    return NextResponse.json({ text: '网络有点问题，再发一次试试。', err: true });
  }
}
