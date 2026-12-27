'use client';
// 开发者模式：14 项提分功能（来自调研“重点高中数学靠什么提分”），每项一个按钮直接看效果
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { makePreset } from '@/lib/devpresets.mjs';
import { setDevOffset, isDev, setDev } from '@/lib/clock.mjs';
import { Loading } from '@/components/ui';

const FEATURES = [
  { n: 1, name: '题型层', what: '方法讲解 → 例题 → 留最后一步你来写 → 自己做，按题型记掌握', href: '/learn/g11au01t01' },
  { n: 2, name: '真题和模考题入库', what: '题目上方显示出处，比如“2023 新课标I卷 第17题”；预测分用真题校准', href: '/dev/q?pid=g11au03t01&qid=q5' },
  { n: 3, name: '限时', what: '高中题右上角计时；答对但超时记为还不够熟；卡住 3 分钟提示先跳过', href: '/dev/q?pid=g10bu03t01&qid=q3' },
  { n: 4, name: '解答题按得分点给分', what: '大题按小问给分，显示“这题得 9/13 分”', href: '/dev/q?pid=g11au01t01&qid=q7' },
  { n: 5, name: '错题闭卷重做', what: '做错的题 3 天、3 周、3 个月后重做，连对两次才过', preset: 's2', href: '/go' },
  { n: 6, name: '高中界面换成试卷感', what: '高中显示出处、分值、计时，安静的对错反馈', preset: 'g10', href: '/go' },
  { n: 7, name: '交错复习', what: '复习时不同章节轮流出，不提示题型名', preset: 's2', mod: 'noWrong', href: '/go' },
  { n: 8, name: '目标分数分档', what: '按预测分自动定档，决定先学哪些题型', preset: 's2', href: '/score' },
  { n: 9, name: '多选题按真实规则计分', what: '每题 6 分，选错 0 分，部分选对按个数给分', href: '/dev/q?pid=g11bu01t04&qid=q2' },
  { n: 10, name: '课表按重点高中节奏', what: '高三按一轮（9~2 月）、二轮（3~4 月）、三轮（5~6 月）排', preset: 's2', href: '/schedule' },
  { n: 11, name: '计算专项', what: '高中每天一组限时短计算（求导、韦达、三角化简）', preset: 'g10', href: '/go' },
  { n: 12, name: '整卷实战', what: '二轮每两周、三轮每周一套：用还没做过的新高考真卷，120 分钟，做完看分和时间分配', preset: 's3', mod: 'paperNow', href: '/go' },
  { n: 13, name: '按方法刷高考真题', what: '1.3 万道往年真题按 181 个方法归类，挑还没练熟的方法出一道；做完看老师式拆解（套路、思路、易错、快法）', preset: 's2', mod: 'drillNow', href: '/go' },
  { n: 14, name: '错型重做', what: '某个方法做错，3 天后换一道同方法的别的真题；连对且够快才算熟，之后间隔复习', preset: 's2', mod: 'drillRedo', href: '/go' },
  { n: 15, name: '抓薄弱处', what: '做错一道真题后，用几道小题找出卡在哪一步、缺哪个旧知识，只补那一点，再换一道同类真题验收，3 天后重做当初错的那道；没过关一直排第一', preset: 's2', mod: 'weakNow', href: '/go' },
];

export default function Features() {
  const { graph, replace } = useApp() || {};
  const router = useRouter();
  if (!graph) return <Loading />;
  const show = f => {
    if (!isDev()) setDev(true);
    if (f.preset) {
      const { state, at } = makePreset(f.preset, graph, f.mod);
      setDevOffset(at - Date.now());
      replace(state);
    }
    router.push(f.href);
  };
  return (
    <div className="feats">
      <div className="ask">{FEATURES.length} 项提分功能</div>
      <div className="line">点“看效果”会把你变成合适的学生，直接到那一屏。只改开发者模式那份进度。</div>
      {FEATURES.map(f => (
        <div key={f.n} className="feat">
          <div className="feat-t"><b>{f.n}. {f.name}</b><span>{f.what}</span></div>
          <button type="button" onClick={() => show(f)}>看效果</button>
        </div>
      ))}
    </div>
  );
}
