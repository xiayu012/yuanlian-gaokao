import { NextResponse } from 'next/server';
import { putJSON, hasBlob } from '@/lib/blob.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 学习信号（作答、看了哪个资源、推荐奖励）。批量写入独立的 Blob 存储，供推荐引擎训练。
export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return new NextResponse(null, { status: 400 }); }
  const events = (body?.events || []).slice(0, 200);
  if (!events.length || !hasBlob()) return new NextResponse(null, { status: 204 });
  const day = new Date().toISOString().slice(0, 10);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try { await putJSON(`events/${day}/${id}.json`, events); } catch {}
  return new NextResponse(null, { status: 204 });
}
