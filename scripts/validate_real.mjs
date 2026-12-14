// 检查真题数据：每个公式 KaTeX 能排出来、每个自动判分的答案能被判题程序认成对的、键盘打得出来
// 用法: node scripts/validate_real.mjs <real 目录> [--list]
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { checkAnswer } from '../src/lib/check.mjs';
import { itemKeys, baseKeys, completeGroups } from '../src/lib/mathinput.js';

const dir = process.argv[2] || 'content/zhenti';
const list = process.argv.includes('--list');
const base = new Set([...baseKeys('g12a'), 'sin', 'cos', 'tan', '×', '+', '(', ')']);
const bad = { tex: [], ans: [], keys: [] };
const texErr = {};
let nItems = 0, nMath = 0;
function texOk(s, where) {
  let ok = true;
  const t = String(s || '');
  // 公式外不能留 LaTeX 命令、空花括号、落单的 $（页面会原样显示出来）
  const out = t.replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, '');
  const res = out.match(/\\[a-zA-Z%, ]+|\{\}|\$|\[\[/g);
  if (res) { ok = false; for (const r of res) texErr['outside ' + r] = (texErr['outside ' + r] || 0) + 1; }
  for (const m of t.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g)) {
    nMath++;
    try { katex.renderToString(m[1] || m[2], { displayMode: !!m[1], throwOnError: true, strict: false }); }
    catch (e) { ok = false; const k = String(e.message).replace(/position \d+.*$/s, '').slice(0, 70); texErr[k] = (texErr[k] || 0) + 1; }
  }
  return ok;
}
function texts(q) {
  const out = [q.stem, q.explain, ...(q.choices || [])];
  for (const p of q.parts || []) out.push(p.stem, p.sol);
  return out;
}
for (const f of fs.readdirSync(path.join(dir, 'p'))) {
  const P = JSON.parse(fs.readFileSync(path.join(dir, 'p', f), 'utf8'));
  for (const q of P.qs) {
    nItems++;
    const id = `${P.id}#${q.q}`;
    if (!texts(q).every(texOk)) bad.tex.push(id);
    const fills = q.type === 'fill' ? [q] : (q.parts || []).filter(p => p.type === 'fill');
    for (const p of fills) {
      const it = { ...p, type: 'fill' };
      if (!checkAnswer(it, String(p.answer))) bad.ans.push(`${id} ${p.answer} ${p.answerKind}`);
      const ks = completeGroups(itemKeys(it));
      const extra = [...ks].filter(k => !base.has(k) && !/^[a-z]$/.test(k));
      if (extra.length) bad.keys.push(`${id} ${p.answer} [${extra.join(' ')}]`);
    }
    if (q.type === 'choice' && !(q.answer >= 0 && q.answer < q.choices.length)) bad.ans.push(id + ' choice');
  }
}
console.log(`items ${nItems}, math ${nMath}`);
console.log(`tex bad items ${bad.tex.length}, answer bad ${bad.ans.length}, keys bad ${bad.keys.length}`);
console.log(Object.entries(texErr).sort((a, b) => b[1] - a[1]).slice(0, 25));
if (list) console.log(JSON.stringify(bad, null, 1));
else { console.log(bad.ans.slice(0, 15)); console.log(bad.keys.slice(0, 15)); }
fs.writeFileSync('/tmp/real_bad.json', JSON.stringify(bad));
