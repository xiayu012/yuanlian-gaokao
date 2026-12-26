// 题型层：把 content/types/<单元>.json 里的"题型课"转成和知识点一样的学习单元（构建时和校验时共用）。
export const TIER_D = { 基础: 1, 中档: 2, 压轴: 3 };

function stepsMd(steps) { return steps.map((s, i) => `${i + 1}. ${s}`).join('\n'); }

// 一个题型 → 一个"知识点"：讲解 = 通法 + 完整例题 + 留最后一步的例题；第一道练习就是那最后一步
// svg：例题带的图放在例题题干下面（物理）
export function typeToPoint(t, { svg = false } = {}) {
  const fig = e => (svg && e?.svg ? `\n${String(e.svg).replace(/\s*\n\s*/g, ' ')}` : '');
  const [e1, e2] = t.examples || [];
  const parts = [`**通法：${t.method.name}**`, stepsMd(t.method.steps)];
  if (t.norm) parts.push(svg ? `**卷面上这样写**\n\n${t.norm}` : t.norm);
  if (e1) parts.push(`**例1** ${e1.stem}${fig(e1)}`, `解：\n\n${stepsMd(e1.steps)}`);
  if (e2) parts.push(`**例2** ${e2.stem}${fig(e2)}`, `解：\n\n${stepsMd(e2.steps)}\n\n最后一步你来写。`);
  const qs = [];
  if (e2?.last) {
    qs.push({ ...e2.last, id: 'fade', lead: 1, difficulty: 1, ...(svg && e2.svg && !e2.last.svg ? { svg: e2.svg } : {}), stem: `${e2.stem}\n\n前面已经写到：\n\n${stepsMd(e2.steps)}\n\n${e2.last.stem}`, explain: (e2.last.explain || '').replace(/^第\d+步：/, `第${e2.steps.length + 1}步：`) });
  }
  for (const q of t.questions || []) qs.push({ ...q, difficulty: TIER_D[q.tier] || q.difficulty || 2 });
  return {
    id: t.id, title: t.title, kind: 'type', band: t.band || 1, prereq: t.prereq || [], keywords: t.keywords || [],
    method: t.method.name, lesson: parts.join('\n\n'), questions: qs,
  };
}
