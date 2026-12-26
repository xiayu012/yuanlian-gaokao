// 物理视频挑得准：每个知识点的标题里必须有什么、不能有什么（content/ph/videos.txt），再加学段和“不是讲课”的通用过滤。
const NOT_PH = /大物|大学物理|普通物理|工程热力学|COMSOL|仿真|奥锐|手游|网游|攻略.*(支线|关卡)|医学|护理|维修|说明书|财务|音质|数学|化学|生物|编程|竞赛|考研|讲座|日语|音频|母带|拾音器|反馈电路|PLC|电工|安装|维修|装修|拆机|华为|通信原理|通信技术|太阳能板|充电宝|音响|ASMR|钢琴|即兴曲|原神|WARFRAME|Abaqus|缺氧|铲铲|星陨|八部金刚|信号与系统|模拟电子|理论力学|统计物理|医用|注册核|量子力学|信号课|核电站AZ|露营|歌词|无人声|之歌|民科|运算放大器|CPU|数量关系|Q-TOF|RCL|标称电压|电磁学 ?第|六上第|晶胞|磁晶|广播频点|通信概述|移动通信期末|光纤通信期末|通信讲师/i;
const HIGH = /高中|高[一二三]|高考|新高|必修|选修|选必|一轮|二轮|系统课|基础课(?!程)/;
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
  if (/^ph[89]/.test(pid)) { if (HIGH.test(t) && !JUNIOR.test(t)) return 'stage'; }
  else if (JUNIOR.test(t) && !HIGH.test(t)) return 'stage';
  if (!rule) return null;
  if (!new RegExp(rule.must, 'i').test(t)) return 'topic';
  if (rule.not && new RegExp(rule.not, 'i').test(t)) return 'other topic';
  return null;
}
// 标题里看得出是物理课的，排在前面；看不出的（多半是科普、生活视频）往后放
export const lessony = title => /物理|初中|高中|中考|高考|年级|[八九][上下]|必修|选修|选必|高[一二三]|初[二三]|第.{1,3}[章节讲课集]|(^|[^\d.])\d{1,2}\.\d|实验|公开课|优质课|题型|考点|知识点/.test(title);
