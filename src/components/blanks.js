// 题干里的 ____ 换成可点的空格（普通填空题和物理大题的小问共用）
import { renderRich } from './Rich';
const HINT = /[（(][^（）()]*(逗号|隔开)[^（）()]*[）)]/g;
// 括号里“用逗号隔开”这类说格式的话不显示（空格已经分好了）；说清“每个空填什么”的话要留下，比如“实部、虚部依次填”
const KEEP = /[实虚]部|坐标|按\s*[$“]|从小到大|单位|乘数|因数|上方|由此|不唯一|篱笆|序号|元素/;
const hint = m => {
  const t = m.slice(1, -1).replace(/[，,；;]?\s*用?逗号(隔开|分隔)|[，,；;]?\s*用逗号/g, '').replace(/^[，,；;\s]+/, '');
  return KEEP.test(t) ? `（${t}）` : '';
};
const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
// 空格数 = 要填的值数时一一对应；只有一处 ____ 但要填几个值时，在那里放一组空格
export function countBlanks(stem) {
  let blanks = 0;
  String(stem || '').replace(HINT, hint).split(MATH_SPLIT).forEach((s, i) => { if (i % 2 === 0) blanks += (s.match(/_{2,}/g) || []).length; });
  return blanks;
}
export function buildStem(stem, n) {
  const segs = String(stem || '').replace(HINT, hint).split(MATH_SPLIT);
  const blanks = countBlanks(stem);
  let mode = 'below';
  if (blanks === n && n > 0) mode = 'each';
  else if (blanks === 1 && n > 1) mode = 'group';
  let k = 0;
  const src = mode === 'below' ? segs.join('') : segs.map((s, i) => (i % 2 ? s : s.replace(/_{2,}/g, () => (mode === 'each' ? `@@S${k++}@@` : '@@G@@')))).join('');
  return { html: renderRich(src), mode };
}
