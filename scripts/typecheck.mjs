// 用题目的键盘敲标准答案：学生会怎么写、键盘上有没有这些键（audit_items.mjs 和内容转换脚本共用）
import { parseSet, setToIneq } from '../src/lib/widgets.mjs';
// ---------- 用键盘敲标准答案 ----------
// 输入框里实际出现的字符串：× 键插入 *，ln 键插入 ln(
const INSERT = { '×': '*', ln: 'ln(', sin: 'sin(', cos: 'cos(', tan: 'tan(' };
export function splitTop(s) {
  const out = []; let d = 0, cur = '';
  for (const c of s) { if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out;
}
// 学生会怎么写：去掉多余括号，sqrt → √，pi → π，* 在能省的地方省掉
export function studentForms(ans) {
  let t = String(ans).replace(/\s+/g, '').replace(/(?<![a-z])inf(?![a-z])/g, '∞').replace(/exp\(/g, 'e^(').replace(/(?<![a-zA-Z])E(?![a-zA-Z])/g, 'e').replace(/(?<![a-z])log\(/g, 'ln(').replace(/pi/g, 'π').replace(/sqrt\(/g, '√(');
  const forms = new Set([t]);
  let s = t;
  for (let i = 0; i < 6; i++) s = s.replace(/\((-?[0-9.]+|[a-zA-Zπ]|√[0-9]+)\)(?!\^)/g, (m, a, off, str) => (off > 0 && /[a-zA-Z√^]/.test(str[off - 1]) && !/^ln|sin|cos|tan/.test(str.slice(Math.max(0, off - 3), off)) ? m : a));
  s = s.replace(/√\(([0-9]+|[a-z])\)/g, '√$1');
  forms.add(s);
  if (/^\((?:[^()]|\([^()]*\))*\)$/.test(s)) forms.add(s.slice(1, -1));
  for (const f of [...forms]) forms.add(f.replace(/(\d)\*(?=[a-zA-Zπ√(])/g, '$1').replace(/([a-zA-Zπ)])\*(?=[a-zA-Z(√])/g, '$1'));
  return [...forms];
}
export function tokensOK(s, keys) {
  const allowed = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ...keys.map(k => INSERT[k] ?? k)].sort((a, b) => b.length - a.length);
  let i = 0;
  const miss = [];
  while (i < s.length) {
    const tok = allowed.find(a => s.startsWith(a, i));
    if (!tok) { miss.push(s[i]); i++; } else i += tok.length;
  }
  return miss;
}
export function typedCandidates(item) {
  const ak = item.answerKind || 'number';
  const ans = Array.isArray(item.answer) ? item.answer.join(',') : String(item.answer);
  if (ak === 'interval') {
    if (item.ineqVar) { try { return [[setToIneq(parseSet(ans), item.ineqVar)]]; } catch { return [[ans]]; } }
    return [[ans.replace(/(?<![a-z])inf(?![a-z])/g, '∞')]];
  }
  if (item.accept && item.answerExample != null) return [splitTop(String(item.answerExample)).map(x => x.replace(/sqrt\(/g, '√(').replace(/pi/g, 'π'))];
  const parts = ak === 'tuple' || ak === 'set' ? splitTop(ans) : [ans];
  // 每个空分别给出几种写法，取第一种能敲又能判对的组合（组合只按同一种写法规则配对）
  const per = parts.map(studentForms);
  const n = Math.max(...per.map(x => x.length));
  const out = [];
  for (let k = 0; k < n; k++) out.push(per.map(f => f[Math.min(k, f.length - 1)]));
  out.push(per.map(f => f[f.length - 1]));
  return out;
}
