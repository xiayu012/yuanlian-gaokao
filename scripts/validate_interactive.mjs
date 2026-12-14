// 核对交互题型、多选、区间、答案不唯一的题：用和网页上同一套判题代码，拿标准答案作答必须判对。
import fs from 'node:fs';
import { validateWidget, isWidgetType } from '../src/lib/widgets.mjs';
import { checkAnswer } from '../src/lib/check.mjs';
const files = process.argv.slice(2);
let n = 0, errs = 0; const byType = {};
function fillErr(q) {
  if (q.answerKind === 'interval') return checkAnswer(q, String(q.answer).replace(/inf/g, '∞')) ? null : '区间答案自己判不对';
  if (q.accept) {
    if (q.answerExample == null) return 'accept 题要给 answerExample';
    if (!checkAnswer(q, String(q.answerExample))) return 'answerExample 不满足 accept';
    if (q.reject && q.reject.some(r => checkAnswer(q, String(r)))) return 'reject 里的错答案被判对了';
  }
  return null;
}
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const p of d.points) for (const q of p.questions) {
    byType[q.type] = (byType[q.type] || 0) + 1;
    let e = [];
    if (isWidgetType(q.type)) { n++; e = validateWidget(q); }
    else if (q.type === 'fill' && (q.answerKind === 'interval' || q.accept)) { n++; const x = fillErr(q); if (x) e = [x]; }
    else if (q.type === 'multi') { n++; if (!checkAnswer(q, q.answer)) e = ['多选自己判不对']; }
    if (q.type === 'steps') q.parts.forEach((pt, i) => { if (pt.type === 'fill') { const x = fillErr(pt); if (x) e.push(`第${i + 1}问 ${x}`); } });
    for (const x of e) { console.log(`ERR ${f}:${p.id}:${q.id}: ${x}`); errs++; }
  }
}
console.log(`interactive=${n} errors=${errs} types=${JSON.stringify(byType)}`);
process.exit(errs ? 1 : 0);
