import { NextResponse } from 'next/server';
import { q, kvGet, hasDB } from '@/lib/db.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 某个单元收集到的外部资源（只有链接），去掉被很多人反馈“打不开”的。
export async function GET(req, { params }) {
  const { unit } = await params;
  const empty = NextResponse.json({ items: [] }, { headers: { 'cache-control': 'public, s-maxage=300' } });
  if (!hasDB() || !/^[\w-]{1,40}$/.test(unit)) return empty;
  try {
    const [rows, dead] = await Promise.all([q('SELECT data FROM resources WHERE unit = $1', [unit]), kvGet('res:dead')]);
    const data = rows[0]?.data;
    if (!data) return empty;
    const items = (data.items || []).filter(it => !(dead && dead[it.id] >= 3));
    return NextResponse.json({ ...data, items }, { headers: { 'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
  } catch { return empty; }
}
