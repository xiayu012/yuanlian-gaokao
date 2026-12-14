import { NextResponse } from 'next/server';
import { features, exampleText, getModel } from '@/lib/vw.server';
import { getBytes } from '@/lib/blob.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 给一个知识点的学习资源排序。返回排序结果 + 本次决策的记录（之后用学生的表现当奖励回传训练）
export async function POST(req) {
  try {
    const { ctx, items } = await req.json();
    if (!Array.isArray(items) || !items.length) return NextResponse.json({ order: [] });
    const list = items.slice(0, 40);
    const { shared, acts } = features(ctx, list);
    const { model } = await getModel(() => getBytes('models/cb.vw'));
    const ex = { text_context: exampleText(shared, acts) };
    const pmf = model.predict(ex); // [{action, score}] 按概率从高到低
    const chosen = model.samplePmf(pmf);
    const probs = {}; pmf.forEach(p => { probs[p.action] = p.score; });
    const rest = list.map((it, i) => i).filter(i => i !== chosen.action)
      .sort((a, b) => (probs[b] - probs[a]) || ((list[a].rank ?? 99) - (list[b].rank ?? 99)));
    const order = [chosen.action, ...rest].map(i => list[i].id);
    return NextResponse.json({ order, chosen: chosen.action, prob: probs[chosen.action] ?? chosen.score, shared, acts });
  } catch (e) {
    return NextResponse.json({ order: null, error: String(e?.message || e) }, { status: 200 });
  }
}
