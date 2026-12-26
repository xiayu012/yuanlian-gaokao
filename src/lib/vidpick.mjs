// 物理视频挑得准：每个知识点的标题里必须有什么、不能有什么（content/ph/videos.txt），再加学段和“不是讲课”的通用过滤。
const NOT_PH = /大物|大学物理|普通物理|工程热力学|COMSOL|仿真|奥锐|手游|网游|攻略.*(支线|关卡)|医学|护理|维修|说明书|财务|音质|数学|化学|生物|编程|竞赛|考研|讲座/i;
const HIGH = /高中|高[一二三]|高考|新高|必修|选修|选必|一轮|二轮|系统课|基础课/;
const JUNIOR = /初中|初[一二三](?!速)|中考|[七八九]年级|[八九][上下]|小学/;
const clean = s => String(s || '').replace(/\s+/g, '');
export function parseRules(txt) {
  const out = {};
  for (const l of txt.split('\n')) {
    if (!l || l[0] === '#') continue;
    const i = l.indexOf(' '); const [must, not, q] = l.slice(i + 1).split(';').map(s => s.trim());
    out[l.slice(0, i)] = { must, not: not || '', q: q ? q.split('|') : [] };
  }
  return out;
}
// 返回 null = 合适；否则说明为什么不收
export function misfit(title, pid, rule) {
  const t = clean(title);
  if (NOT_PH.test(t)) return 'not physics lesson';
  if (/^ph[89]/.test(pid)) { if (HIGH.test(t) && !/初高中?衔接|初升高/.test(t)) return 'stage'; }
  else if (JUNIOR.test(t) && !HIGH.test(t)) return 'stage';
  if (!rule) return null;
  if (!new RegExp(rule.must, 'i').test(t)) return 'topic';
  if (rule.not && new RegExp(rule.not, 'i').test(t)) return 'other topic';
  return null;
}
