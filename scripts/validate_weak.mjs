// 病因单小题检查（要用 mathjs、katex，随网站一起构建时跑）：标准答案用键盘敲得出、敲出来判对，0/1/2/-1/999 不会误判成对，公式都能排出来。
// 只报告，不拦构建。node scripts/validate_weak.mjs
import fs from 'node:fs';
import katex from 'katex';
import { checkAnswer } from '../src/lib/check.mjs';
import { itemKeys, sortKeys, completeGroups, baseKeys, slotCount } from '../src/lib/mathinput.js';
import { tokensOK, typedCandidates, splitTop } from './typecheck.mjs';
const D = new URL('../public/content/weak/', import.meta.url).pathname;
const HINT = /[（(][^（）()]*(逗号|隔开)[^（）()]*[）)]/g, MATH = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
const blanksOf = s => { let b = 0; String(s || '').replace(HINT, '').split(MATH).forEach((x, i) => { if (i % 2 === 0) b += (x.match(/_{2,}/g) || []).length; }); return b; };
let n = 0, bad = 0; const log = [];
const err = (k, m) => { bad++; log.push(`${k} ${m}`); };
const tex = (k, s) => { for (const [i, x] of String(s || '').split(MATH).entries()) if (i % 2) { try { katex.renderToString(x.replace(/^\$+|\$+$/g, ''), { throwOnError: true, strict: 'ignore' }); } catch (e) { err(k, '公式 ' + x + ' ' + e.message.slice(0, 80)); } } else if (/\\[a-zA-Z]{2,}/.test(x)) err(k, '公式外面有命令 ' + x.slice(0, 60)); };
for (const f of fs.readdirSync(D)) {
  const T = JSON.parse(fs.readFileSync(D + f, 'utf8'));
  for (const nd of T.nodes) {
    tex(`${T.mid}:${nd.id}`, nd.t); tex(`${T.mid}:${nd.id}`, nd.teach);
    nd.q.forEach((q, i) => {
      n++; const k = `${T.mid}:${nd.id}#${i}`;
      tex(k, q.stem); tex(k, q.explain);
      const keys = sortKeys(completeGroups(itemKeys(q, new Set(baseKeys('g12a')))));
      const bl = blanksOf(q.stem), slots = slotCount(q, bl);
      const nv = q.answerKind === 'tuple' || q.answerKind === 'set' ? splitTop(String(q.answer)).length : 1;
      if (!bl && !/[?？]$/.test(q.stem.trim())) err(k, '没有空 ' + q.stem.slice(-30));
      if (q.answerKind === 'tuple' && bl > 1 && bl !== nv) err(k, `题干 ${bl} 个空，答案 ${nv} 个值`);
      let ok = false, why = '';
      for (const c of typedCandidates(q)) {
        const strs = slots > 1 ? c : [c.join(',')];
        const ks = slots === 1 && c.length > 1 && !keys.includes(',') ? [...keys, ','] : keys;
        const miss = strs.flatMap(s => tokensOK(s.replace(/×/g, '*'), ks));
        if (miss.length) { why = '键盘缺 ' + [...new Set(miss)].join(' '); continue; }
        if (checkAnswer(q, strs.map(s => s.replace(/×/g, '*')).join(','))) { ok = true; break; }
        why = `敲出 ${strs.join(',')} 判错`;
      }
      if (!ok) { err(k, `答案 ${q.answer}（${q.answerKind}）：${why}`); return; }
      for (const v of ['0', '1', '2', '-1', '999']) {
        const inp = nv > 1 ? Array(nv).fill(v).join(',') : v;
        let same = false; try { same = checkAnswer({ ...q, answer: inp }, String(q.answer)); } catch {}
        if (!same && checkAnswer(q, inp)) { err(k, `错答 ${inp} 被判对（答案 ${q.answer}）`); break; }
      }
    });
  }
}
for (let i = 0; i < log.length; i += 8) console.log('weak ✗ ' + log.slice(i, i + 8).join(' ‖ '));
console.log(`weak: 检查 ${n} 道小题，问题 ${bad}`);
