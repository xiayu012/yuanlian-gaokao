import { NextResponse } from 'next/server';
import { q, hasDB } from '@/lib/db.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 学习信号（作答、看了哪个资源、推荐奖励、打不开的链接）。写进独立库的 events 表，供推荐引擎训练。
export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return new NextResponse(null, { status: 400 }); }
  const events = (body?.events || []).filter(e => e && typeof e === 'object').slice(0, 200);
  if (!events.length || !hasDB()) return new NextResponse(null, { status: 204 });
  const json = JSON.stringify(events);
  if (json.length > 200000) return new NextResponse(null, { status: 413 });
  try { await q('INSERT INTO events (data) SELECT value FROM jsonb_array_elements($1::jsonb)', [json]); } catch {}
  return new NextResponse(null, { status: 204 });
}
