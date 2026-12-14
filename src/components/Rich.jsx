'use client';
import katex from 'katex';
import { marked } from 'marked';
import { useMemo } from 'react';

// Markdown + KaTeX（数学公式在本站渲染，不依赖国外 CDN）
export function renderRich(src, inline = false) {
  const math = [];
  let s = String(src ?? '');
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => { math.push(k(m, true)); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\$([^$\n]+?)\$/g, (_, m) => { math.push(k(m, false)); return `@@M${math.length - 1}@@`; });
  s = s.replace(/"([^"\n]*)"/g, '“$1”'); // 中文里的直引号换成弯引号
  let html = inline ? marked.parseInline(s) : marked.parse(s, { breaks: true });
  html = html.replace(/@@M(\d+)@@/g, (_, i) => math[+i]);
  return html;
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
