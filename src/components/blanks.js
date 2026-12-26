// 题干里的 ____ 换成可点的空格（普通填空题和物理大题的小问共用）
import { renderRich } from './Rich';
const HINT = /[（(][^（）()]*(逗号|隔开)[^（）()]*[）)]/g;
const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
// 空格数 = 要填的值数时一一对应；只有一处 ____ 但要填几个值时，在那里放一组空格
export function countBlanks(stem) {
  let blanks = 0;
  String(stem || '').replace(HINT, '').split(MATH_SPLIT).forEach((s, i) => { if (i % 2 === 0) blanks += (s.match(/_{2,}/g) || []).length; });
  return blanks;
}
export function buildStem(stem, n) {
  const segs = String(stem || '').replace(HINT, '').split(MATH_SPLIT);
  const blanks = countBlanks(stem);
  let mode = 'below';
  if (blanks === n && n > 0) mode = 'each';
  else if (blanks === 1 && n > 1) mode = 'group';
  let k = 0;
  const src = mode === 'below' ? segs.join('') : segs.map((s, i) => (i % 2 ? s : s.replace(/_{2,}/g, () => (mode === 'each' ? `@@S${k++}@@` : '@@G@@')))).join('');
  return { html: renderRich(src), mode };
}
