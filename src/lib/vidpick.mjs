// 视频挑得准：每个知识点的标题里必须有什么、不能有什么（物理 content/ph/videos.txt，数学 content/videos.txt），再加学段和“不是讲课”的通用过滤。
import { videoFits } from './vtitle.mjs';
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
// —— 数学 ——
const NOT_MA = /物理|化学|生物|地理|历史|政治|英语|日语|语文|编程|考研|大一|专升本|成考|自考|竞赛|IMO|AMC|SAT|GRE|IB数学|A-?level|大学|微积分|线代|公务员|公考|行测|国考|省考|考公|事业编|机器学习|神经网络|游戏|手游|说播课|培智|特殊教育|管综|MBA|会计(?!算)|CAD|PLC|数控|钓鱼|股票|期货|彩票|麻将|扑克|投资|玄学|风水|歌$|之歌|ASMR|小品|相声|电影|动漫|教学设计|教学反思|听课|评课|磨课|教研|备课|板书|越狱|iOS|僵尸|攻速|什么梗|完结文|完结|力扣|LeetCode|回溯|剪枝|计组|原码|几何画板|小说|剧情|实况|攻略|模拟(授|上)课|信息学|资料分析|数值分析|数学分析|秒一题|冲刺课|国考|Origin|MATLAB|敬请指正|免费下载|biiyy/i;
// 小学的词太日常（搭配、付钱、位置），标题里还得看得出是数学课；很短的标题就是课名，放过
const LOOKS = /数学|年级|人教|奥数|小学|微课|[上下]册|课时|公开课|优质课|第.{1,3}[课讲节集单]|单元|[一二三四五六][上下]|^\d{1,2}[.、]|幼小衔接|应用题|计算|口算|竖式|知识点|讲解|算术|数感|思维|例题|L\d/;
const BEYOND = /矩阵|积分|极坐标|任意角|弧度|极限|导数|复数/; // 初中及以下不会讲到的
const SEC = /高中|高[一二三](?!角)|高考|新高考|必修|选修|选必|中职|职高|高职|单招|春考|对口|学考|会考|强基|一数|一轮|二轮/;
const MID = /初中|初[一二三](?!步)|中考|[七八九]年级|[七八九][上下](?![a-z])|八升九/;
const PRI = /小学|小升初|[一二三四五六]年级|(^|[^第十])[一二三四五六][上下](?=$|[^面图述底边列课册方])|附小|小奥|幼小/;
// 小学：标题明说了年级，就不能和这一课差太多（“六年级 位置与方向”不是三年级那一课）
const CNUM = '一二三四五六七八九';
function gradesSaid(t) {
  const out = [];
  for (const m of t.matchAll(/([一二三四五六七八九])年级|(?:^|[^第十])([一二三四五六七八九])[上下](?=$|[^面图述底边列课册方])/g)) out.push(CNUM.indexOf(m[1] || m[2]) + 1);
  for (const m of t.matchAll(/(?<!\d)([1-9])年级/g)) out.push(+m[1]);
  for (const m of t.matchAll(/([一二三四五六七八九])年数学|(?<![A-Za-z])L([1-9])(?=[-—]|第)/g)) out.push(m[2] ? +m[2] : CNUM.indexOf(m[1]) + 1);
  return out;
}
function misfitMath(title, pid, rule) {
  const t = clean(title), g = +pid.match(/^g(\d+)/)[1];
  if (NOT_MA.test(t)) return 'not maths lesson';
  const hi = SEC.test(t), mid = MID.test(t), pri = PRI.test(t);
  if (g <= 6 ? (hi || mid) && !pri : g <= 9 ? (hi || pri) && !mid : (pri || mid) && !hi) return 'stage';
  if (!videoFits(title, pid) || (g <= 9 && BEYOND.test(t))) return 'stage';
  const said = gradesSaid(t);
  if (g <= 6 && said.length && !said.some(x => Math.abs(x - g) <= 1)) return 'grade';
  if (g <= 6 && /(^|[^\d.])[12]\d\.\d/.test(t)) return 'grade'; // 初中课本的章节号
  if (g <= 6 && t.length > 14 && !LOOKS.test(t)) return 'not maths lesson';
  if (!rule) return null;
  if (!new RegExp(rule.must, 'i').test(t)) return 'topic';
  if (rule.not && new RegExp(rule.not, 'i').test(t)) return 'other topic';
  return null;
}
// 课堂录像（公开课、优质课）和中职课往后放：学生自己看，讲解视频更合适
export const secondBest = title => (/公开课|优质课|[一二特]等奖|课堂实录|实录|观摩|大赛|国赛|教案|课件分享|展示课/.test(title) ? 0.9 : 0) + (/中职|职高|高职|单招|春考|对口/.test(title) ? 0.8 : 0);

// 返回 null = 合适；否则说明为什么不收
export function misfit(title, pid, rule) {
  if (/^g\d/.test(pid)) return misfitMath(title, pid, rule);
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
export const lessony = title => /物理|数学|讲解|例题|小学|初中|高中|中考|高考|年级|[八九][上下]|必修|选修|选必|高[一二三]|初[二三]|第.{1,3}[章节讲课集]|(^|[^\d.])\d{1,2}\.\d|实验|公开课|优质课|题型|考点|知识点/.test(title);
