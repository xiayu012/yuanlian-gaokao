// 检查“自评填空 → 自动判分”的转换结果：node scripts/check_fill.mjs <out.jsonl>
// 每行 {paper,q,type:'fill',answer,answerKind} 或 {paper,q,keep:'self',why}
// 检查：键盘能敲出答案、敲出来判对、0/1/2/-1/999 这类错答不被判对、空格数和答案个数对得上
import fs from 'node:fs';
import { checkAnswer } from '../src/lib/check.mjs';
import { itemKeys, sortKeys, completeGroups, baseKeys, slotCount } from '../src/lib/mathinput.js';
import { tokensOK, typedCandidates, splitTop } from './typecheck.mjs';
const P = new URL('../content/zhenti/p/', import.meta.url).pathname;
const HINT = /[（(][^（）()]*(逗号|隔开)[^（）()]*[）)]/g;
const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
const countBlanks = stem => { let b = 0; String(stem || '').replace(HINT, '').split(MATH_SPLIT).forEach((s, i) => { if (i % 2 === 0) b += (s.match(/_{2,}/g) || []).length; }); return b; };
let bad = 0, conv = 0, keep = 0;
const err = (k, m) => { bad++; console.log('✗', k, m); };
for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  let r; try { r = JSON.parse(l); } catch { err('?', '坏行 ' + l.slice(0, 60)); continue; }
  const k = `${r.paper}#${r.q}`;
  if (r.keep) { keep++; continue; }
  const paper = JSON.parse(fs.readFileSync(P + r.paper + '.json', 'utf8'));
  const q0 = paper.qs.find(x => x.q === r.q); if (!q0) { err(k, '没有这道题'); continue; }
  const q = { ...q0, type: 'fill', answer: r.answer, answerKind: r.answerKind || 'number', stem: r.stem || q0.stem };
  if (!['number', 'tuple', 'set', 'interval', 'expr'].includes(q.answerKind)) { err(k, 'answerKind 不认识'); continue; }
  const keys = sortKeys(completeGroups(itemKeys(q, new Set(baseKeys('g12a')))));
  const n = slotCount(q, countBlanks(q.stem));
  const nv = q.answerKind === 'tuple' || q.answerKind === 'set' ? splitTop(String(q.answer)).length : 1;
  const blanks = countBlanks(q.stem);
  if (q.answerKind === 'tuple' && blanks && blanks !== nv) err(k, `题干 ${blanks} 个空，答案 ${nv} 个值`);
  // 敲答案
  let okTyped = false, why = '';
  for (const c of typedCandidates(q)) {
    const strs = n > 1 ? c : [c.join(',')];
    const ks = n === 1 && c.length > 1 && !keys.includes(',') ? [...keys, ','] : keys;
    const miss = strs.flatMap(s => tokensOK(s.replace(/×/g, '*'), ks));
    if (miss.length) { why = '键盘缺 ' + [...new Set(miss)].join(' '); continue; }
    if (checkAnswer(q, strs.map(s => s.replace(/×/g, '*')).join(','))) { okTyped = true; break; }
    why = `敲出 ${strs.join(',')} 判错`;
  }
  if (!okTyped) { err(k, `答案 ${q.answer}：${why}`); continue; }
  for (const v of ['0', '1', '2', '-1', '999']) {
    const inp = nv > 1 ? Array(nv).fill(v).join(',') : v;
    let same = false; try { same = checkAnswer({ ...q, answer: inp }, String(q.answer)); } catch {}
    if (!same && checkAnswer(q, inp)) { err(k, `错答 ${inp} 被判对`); break; }
  }
  conv++;
}
console.log(`转成自动判分 ${conv}，保留自评 ${keep}，问题 ${bad}`);
process.exitCode = bad ? 1 : 0;
