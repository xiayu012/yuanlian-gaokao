'use client';
import katex from 'katex';
import { marked } from 'marked';
import { useMemo } from 'react';
import { mdFix } from '@/lib/plainmath.mjs';

// Markdown + KaTeX（数学公式在本站渲染，不依赖国外 CDN）
export function renderRich(src, inline = false) {
  const math = [], short = [];
  let s = String(src ?? '');
  // 内容里直接画的图（物理例题）：整段先取出来，里面的引号、空行不能动
  s = s.replace(/<svg[\s\S]*?<\/svg>/g, m => { math.push(`<span class="figure">${m}</span>`); short.push(true); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => { math.push(k(m, true)); short.push(false); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\$([^$\n]+?)\$/g, (_, m) => { math.push(k(m, false)); short.push(m.length <= 24); return `@@M${math.length - 1}@@`; });
  s = s.replace(/"([^"\n]*)"/g, '“$1”'); // 中文里的直引号换成弯引号
  s = mdFix(s);
  let html = inline ? marked.parseInline(s) : marked.parse(s, { breaks: true });
  html = html.replace(/(<img[^>]*>)(?:\s*<br\s*\/?>)+/g, '$1'); // 图自己占一行，后面的换行会多出一行空白
  // 公式后面紧跟的中文标点和公式粘在一起，避免逗号句号被挤到下一行行首
  // 长公式（nwl）内部仍可在运算符处换行：换行与否看两侧的最近公共祖先，公式内部是 katex-html（可换），公式和标点之间是 nw（不换）
  // 长公式外面包 nw 不够（浏览器仍会在公式末尾和标点之间断行），所以把标点放进公式最后一段 base 里
  html = html.replace(/([（「『“]*)@@M(\d+)@@([，。、；：！？）」』”]*)/g, (all, a, i, p) => (!a && !p) ? all : short[+i] ? `<span class="nw">${a}${math[+i]}${p}</span>` : `<span class="nwl">${glue(math[+i], a, p)}</span>`);
  html = html.replace(/@@M(\d+)@@/g, (_, i) => math[+i]);
  return html;
}
function glue(m, a, p) {
  if (p) {
    let at = m.length;
    for (let n = 0; n < 3; n++) { at = m.lastIndexOf('</span>', at - 1); if (at < 0) return a + m + p; }
    m = m.slice(0, at) + `<span class="kpn">${p}</span>` + m.slice(at);
  }
  if (a) {
    const k = '<span class="base">', at = m.indexOf(k);
    if (at < 0) return a + m;
    m = m.slice(0, at + k.length) + `<span class="kpn">${a}</span>` + m.slice(at + k.length);
  }
  return m;
}
// 手机上行内分数太小：含分数的行内公式按课本习惯用正常大小排
function k(tex, display) {
  if (!display && /\\frac/.test(tex)) tex = '\\displaystyle ' + tex;
  try { return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: false, output: 'html' }); }
  catch { return tex; }
}
export default function Rich({ text, inline, className }) {
  const html = useMemo(() => renderRich(text, inline), [text, inline]);
  const Tag = inline ? 'span' : 'div';
  return <Tag className={className ? `rich ${className}` : 'rich'} dangerouslySetInnerHTML={{ __html: html }} />;
}
