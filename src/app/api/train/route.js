import { NextResponse } from 'next/server';
import { getModel, exampleText } from '@/lib/vw.server';
import { listAll, getBytes, getJSON, putBytes, putJSON } from '@/lib/blob.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 每天一次（vercel.json 里的 cron）：把新的推荐奖励喂给 VW 学习，存回模型。
export async function GET(req) {
  const auth = req.headers.get('authorization');
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse('forbidden', { status: 403 });
  const state = (await getJSON('models/state.json')) || { done: [] };
  const done = new Set(state.done);
  const blobs = (await listAll('events/')).filter(b => !done.has(b.pathname));
  const { model } = await getModel(() => getBytes('models/cb.vw'));
  let learned = 0;
  for (const b of blobs) {
    try {
      const evs = await (await fetch(b.url)).json();
      for (const e of evs) {
        if (e.k !== 'cb' || !e.shared || !Array.isArray(e.acts) || e.chosen == null || !(e.prob > 0)) continue;
        model.learn({ text_context: exampleText(e.shared, e.acts), labels: [{ action: e.chosen, cost: Math.max(-1, Math.min(1, +e.cost || 0)), probability: e.prob }] });
        learned++;
      }
      done.add(b.pathname);
    } catch {}
  }
  if (learned) await putBytes('models/cb.vw', model.getModelAsArray());
  await putJSON('models/state.json', { done: [...done].slice(-50000), at: Date.now(), learned });
  return NextResponse.json({ files: blobs.length, learned });
}
