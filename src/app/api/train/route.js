import { NextResponse } from 'next/server';
import { getModel, exampleText } from '@/lib/vw.server';
import { q, kvGet, kvSet, getModelBytes, putModelBytes, hasDB } from '@/lib/db.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 每天一次（vercel.json 里的 cron）：把新的推荐奖励喂给 VW 学习，存回模型；顺手把打不开的链接记下来。
export async function GET(req) {
  const auth = req.headers.get('authorization');
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse('forbidden', { status: 403 });
  if (!hasDB()) return NextResponse.json({ db: false });
  const state = (await kvGet('train:state')) || { last: 0 };
  const { model } = await getModel(() => getModelBytes());
  let learned = 0, last = +state.last || 0, rows;
  const dead = (await kvGet('res:dead')) || {};
  do {
    rows = await q("SELECT id, data FROM events WHERE id > $1 AND data->>'k' IN ('cb','dead') ORDER BY id LIMIT 5000", [last]);
    for (const { id, data: e } of rows) {
      last = Math.max(last, +id);
      if (e.k === 'dead') { const r = String(e.r || ''); if (r) dead[r] = (dead[r] || 0) + 1; continue; }
      if (!e.shared || !Array.isArray(e.acts) || e.chosen == null || !(e.prob > 0)) continue;
      try {
        model.learn({ text_context: exampleText(e.shared, e.acts), labels: [{ action: e.chosen, cost: Math.max(-1, Math.min(1, +e.cost || 0)), probability: e.prob }] });
        learned++;
      } catch {}
    }
  } while (rows.length === 5000);
  if (learned) await putModelBytes(model.getModelAsArray());
  await kvSet('res:dead', dead);
  await kvSet('train:state', { last, at: Date.now(), learned });
  return NextResponse.json({ learned, last });
}
