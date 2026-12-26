// 把写给人看的文字变成能正常显示的样子：Markdown 里容易露馅的写法，和没写成公式的上下标。

// Markdown 前处理（公式已经先取走）：
// 1. **…：**后面紧跟汉字时，标准写法不认，星号会原样露出来 → 直接换成 <strong>
// 2. 80~100、100~120 这样的波浪号会被当成删除线 → 转义
// 3. 解答里缩进四格以上的行会被当成代码块 → 去掉缩进（``` 里的竖式不动，列表不动）
export function mdFix(src) {
  return String(src).split(/(```[\s\S]*?```|`[^`\n]+`)/).map((s, i) => (i % 2 ? s : s
    .replace(/^(?: {4,}| {0,3}\t[ \t]*)(?![-*+] |\d+[.)] )(?=\S)/gm, '')
    .replace(/(?<!\\)~/g, '\\~')
    .replace(/(?<=[“（(])\*(?=[”）)])/g, '\\*')
    .replace(/\*\*(?=\S)((?:(?!\*\*)[^\n])+?)\*\*/g, (_, t) => `<strong>${t.trimEnd()}</strong>`))).join('');
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/([*~[\]`\\])/g, '\\$1');
// 从 i 开始配对的括号，返回右括号的位置
function close(s, i) {
  const o = s[i], c = o === '{' ? '}' : ')';
  for (let d = 0, j = i; j < s.length; j++) { if (s[j] === o) d++; else if (s[j] === c && !--d) return j; }
  return -1;
}
// 老师拆解里的 a_{n+1}、2^n、e^(x1+x2)、log_a2：换成真正的上下标
export function scripts(src) {
  const s = String(src ?? '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '$') { const j = s.indexOf('$', i + 1); if (j > 0) { out += s.slice(i, j + 1); i = j; continue; } }
    // log2 3、log0.5 x：底数写成下标（log1=0 这种不是底数，不动）
    const lg = ch === 'l' && s.slice(i).match(/^log(\d(?:\.\d+)?)(?=\s?[\d(|{a-zA-Zα-ω])/);
    if (lg) { out += `log<sub>${lg[1]}</sub>`; i += lg[0].length - 1; continue; }
    // a1、x1x2、F1F2、A1B1C1：字母后的一位数字是下标（sin2x、ln2、PM2.5、x12、log_a2 的 2 不动）
    if (/\d/.test(ch) && i && !/[_^]/.test(s[i - 2] || '') && !/[\d.%个]/.test(s[i + 1] || '') && (/[A-Z]/.test(s[i - 1]) || (/[a-zα-ω]/.test(s[i - 1]) && !/[a-zA-Z_^]/.test(s[i - 2] || '')))) {
      const n = /[abST]/.test(s[i - 1]) && /^[2-9][nk](?![a-zA-Z\d])/.test(s.slice(i)) ? 2 : 1; // a2n 是 a₂ₙ
      out += `<sub>${s.slice(i, i + n)}</sub>`; i += n - 1; continue;
    }
    if ((ch !== '^' && ch !== '_') || !i || /[\s_]/.test(s[i - 1]) || !s[i + 1] || /[\s_]/.test(s[i + 1])) { out += esc(ch); continue; }
    const rest = s.slice(i + 1);
    let body = null, n = 0;
    if (rest[0] === '{' || rest[0] === '(') { const j = close(s, i + 1); if (j > 0) { body = s.slice(i + 2, j); n = j - i; } }
    else {
      const m = ch === '^' ? rest.match(/^(?:[-−]?\|[^|\u4e00-\u9fff]{1,6}\||\.{3}|[∞?…]|[-−+]?\d+(?:\.\d+)?(?![\d.])[nk]?|[-−]?[a-zα-ω]|[+\-−*∘°′]|[A-Z])/) : rest.match(/^(?:\d+[nk]?|[A-Z]+\d?|(?:max|min|ij|p0)|[a-zα-ω]|[+\-−])/);
      if (m) { body = m[0]; n = m[0].length; }
    }
    if (body == null || !body) { out += esc(ch); continue; }
    const tag = ch === '^' ? 'sup' : 'sub';
    out += `<${tag}>${scripts(body)}</${tag}>`; i += n;
  }
  return out;
}
