// 愿联高考 英语引擎：词汇量测试、背词（间隔复习）、按“认识的词占比”推真题文章、按题型练真题。
// 纯函数，浏览器和 Node（模拟学生）共用。依据见调研“语文英语怎么考到顶尖分”第一、四部分：
// - 读懂一篇文章要认识约 95% 的词，舒服地读要 98%（Laufer 2010）；高考阅读按 3000 词族约 95.9%（Yu 2021）
// - 背词用自测 + 间隔复习，间隔太短反而差（Kim & Webb）
// - 语法和题型方法几个月能练出来（Norris & Ortega 2000）
import { nowMs } from './clock.mjs';
import { DAY, INTERVALS, dayKey } from './engine.mjs';

// 测试分段（按学习顺序的词 id）：小学、初中、高中两段、高考以上
export const BANDS = [[0, 300], [300, 575], [575, 1100], [1100, 1715], [1715, 2216], [2216, 3218], [3218, 4000], [4000, 5000], [5000, 6500], [6500, 8000]];
export const TEST_PER_BAND = 8;
export const NEW_PER_DAY = 10, NEW_PER_SET = 5, REVIEWS_PER_SET = 12;
export const EX_MIN_SIZE = 1700; // 词汇量到初中毕业水平才开始练高考题型
export const READ_MIN = 0.93, READ_BEST = 0.97; // 认识的词占比：低于 0.93 先不推这篇；越接近 0.97 越优先
export const EN_FROM_GRADE = 3; // 义务教育课标：三年级起开英语
export const KIND_NAMES = { read: '阅读理解', ext: '阅读', lis: '听力', cloze: '完形填空', seven: '七选五', gfill: '语法填空', mcq: '单项选择' };
// 听力：听懂要认识约 95% 的词（van Zeeland & Schmitt 2013）。词汇量是测出来的估计，偏保守（认识的段也只估到九成左右），
// 所以门槛和阅读一样从 93% 起，越接近 97.5% 越优先；听不懂可以再听、答完看原文
export const LIS_MIN = 0.93, LIS_BEST = 0.975;

export function enOn(st) { return !!st && (st.grade == null || st.grade >= EN_FROM_GRADE); }
export function enState(st) {
  if (!st.en || st.en.v !== 1) st.en = { v: 1, test: null, p: null, start: 0, w: {}, q: [], it: {}, gp: {}, kd: {}, day: null };
  return st.en;
}
export function enDay(en, now = nowMs()) {
  const k = dayKey(now);
  if (!en.day || en.day.k !== k) en.day = { k, nw: 0, sets: 0, rd: 0, ex: 0, ls: 0 };
  return en.day;
}

// ---------- 词汇量测试 ----------
// 每段随机抽 8 个词，四选一看中文意思，可以点“不认识”。从低到高测，连续两段几乎不会就停。
export function createTest(rnd = Math.random, startBand = 0) {
  const items = [];
  BANDS.forEach(([a, b], bi) => {
    const got = new Set();
    while (got.size < TEST_PER_BAND) got.add(a + Math.floor(rnd() * (b - a)));
    for (const w of got) items.push({ b: bi, w });
  });
  return { items, i: 0, res: [], band: startBand };
}
export function testNext(t) {
  while (t.i < t.items.length) {
    const it = t.items[t.i];
    if (it.b < t.band) { t.i++; continue; }
    if (stopBands(t) <= it.b) return null;
    return it;
  }
  return null;
}
// 连续两段（猜测校正后）都低于 30%：后面不用测了
function stopBands(t) {
  const p = bandScores(t);
  for (let b = 1; b < BANDS.length; b++) if (p[b] != null && p[b - 1] != null && p[b] < 0.3 && p[b - 1] < 0.3) return b + 1;
  return BANDS.length;
}
export function testRecord(t, ok, skip = false) {
  const it = t.items[t.i];
  t.res.push({ b: it.b, w: it.w, ok: ok ? 1 : 0, skip: skip ? 1 : 0 });
  t.i++;
}
// 每段“认识”的比例：答错说明是猜的，按四选一扣掉猜对的部分（不认识不扣）
export function bandScores(t) {
  return BANDS.map((_, b) => {
    const r = t.res.filter(x => x.b === b);
    if (!r.length) return b < t.band ? 1 : null;
    const ok = r.filter(x => x.ok).length, wrong = r.filter(x => !x.ok && !x.skip).length;
    return Math.max(0, Math.min(1, (ok - wrong / 3) / r.length));
  });
}
export function testFinish(st, t, now = nowMs()) {
  const en = enState(st);
  const p = bandScores(t);
  // 没测到的高段：按最后测到那段的一半往下估
  let last = 0;
  for (let b = 0; b < p.length; b++) { if (p[b] == null) p[b] = Math.max(0, last * 0.5); last = p[b]; }
  en.p = p.map(x => Math.round(x * 100) / 100);
  // 从第一个“认识不到七成”或连续两段不到 85% 的段开始背（每段只测 8 个词，单段偶尔失手不算）
  let sb = p.findIndex((x, b) => x < 0.7 || (x < 0.85 && (p[b + 1] ?? 0) < 0.85)); if (sb < 0) sb = BANDS.length - 1;
  en.start = BANDS[sb][0];
  // 测试里答对的词直接算认识；答错和不认识的词排进生词，先背
  for (const r of t.res) {
    if (r.ok) { if (r.w >= en.start) en.w[r.w] = { s: 'placed', k: 2, due: now + INTERVALS[2] * DAY, n: 1, ok: 1 }; }
    else if (!en.q.includes(r.w)) en.q.push(r.w);
  }
  en.test = null; en.tested = now;
  en.size0 = vocabSize(st);
  return en;
}
// 估计词汇量 = 前面的段全认识 + 各段认识比例 × 段长 + 背会的词
export function vocabSize(st) {
  const en = st.en; if (!en?.p) return 0;
  let n = 0;
  BANDS.forEach(([a, b], bi) => { n += (b - a) * (en.p[bi] || 0); });
  // 背会的词：按“原来不认识”的那部分加上
  for (const [w, r] of Object.entries(en.w)) if (r.s === 'known') n += 1 - (en.p[bandOfWord(+w)] || 0);
  return Math.round(Math.min(n, BANDS[BANDS.length - 1][1]));
}
export function bandOfWord(w) { const i = BANDS.findIndex(([a, b]) => w >= a && w < b); return i < 0 ? BANDS.length - 1 : i; }

// 这个词学生认识的可能性（0~1）
export function knowP(en, w) {
  const r = en.w[w];
  if (r) return r.s === 'learning' ? 0.4 : r.miss ? 0.6 : 1;
  if (en.q.includes(w)) return 0;
  const p = en.p?.[bandOfWord(w)] ?? 0;
  // 起背点以下的段测出来已经会了（每段只抽 8 个词，偶尔点错一个会把这段估成八成多）：按 97% 算，
  // 否则常用词全打九折，认识的词占比永远到不了 93%，阅读和听力一篇都推不出来
  return w < en.start ? Math.max(p, 0.97) : p;
}
// 一篇文章学生认识的词占比（不在词表里的词算不认识；专有名词、带中文注释的不算）
export function coverage(en, item) {
  if (!item.n) return 1;
  let k = 0;
  for (let i = 0; i < item.wl.length; i += 2) k += knowP(en, item.wl[i]) * item.wl[i + 1];
  return k / item.n;
}

// ---------- 背词 ----------
// en.w[id] = { s: learning|known|placed, k 间隔档, due, n, ok, run, miss }
// 新词：看卡片 → 马上认一遍。之后按 1/3/7/16/35/80/180 天复习：前两次认中文意思，之后听音/看中文拼写。
export function nextNewWord(en, nWords) {
  while (en.q.length && en.w[en.q[0]]) en.q.shift();
  if (en.q.length) return en.q[0];
  for (let w = en.start; w < nWords; w++) if (!en.w[w]) return w;
  return null;
}
export function dueWords(en, now = nowMs(), limit = 100) {
  return Object.entries(en.w).filter(([, r]) => r.due && r.due <= now).sort((a, b) => a[1].due - b[1].due).slice(0, limit).map(([w]) => +w);
}
// 复习方式：认意思（四选一）或拼写
export const reviewMode = r => (r && r.k >= 2 && r.s !== 'placed' ? 'spell' : 'mean');
export function learnWord(en, w, now = nowMs()) {
  en.q = en.q.filter(x => x !== w);
  en.w[w] = { s: 'learning', k: 0, due: now + INTERVALS[0] * DAY, n: 0, ok: 0, run: 0, at: now };
}
export function recordWord(en, w, ok, { now = nowMs(), first = false } = {}) {
  const r = en.w[w] || (en.w[w] = { s: 'learning', k: 0, due: 0, n: 0, ok: 0, run: 0 });
  r.n++; r.last = now;
  if (first) { if (ok) r.ok++; else r.due = now + 10 * 60000; return r; } // 刚学完那一下：错了十分钟后再来
  if (ok) {
    r.ok++; r.run = (r.run || 0) + 1;
    r.k = Math.min(r.k + 1, INTERVALS.length - 1);
    r.due = now + INTERVALS[r.k] * DAY;
    if (r.s === 'learning' && r.k >= 2) r.s = 'known';
    if (r.s === 'placed' && r.k >= 3) r.s = 'known';
    r.miss = 0;
  } else {
    r.run = 0; r.miss = 1;
    r.k = 0; r.due = now + INTERVALS[0] * DAY;
    if (r.s !== 'learning') r.s = 'learning';
  }
  return r;
}
// 阅读时点开查的词：还没背过就排到生词最前面
export function lookedUp(en, w) {
  if (w < 0) return;
  const r = en.w[w];
  if (r) { if (r.s !== 'learning') { r.s = 'learning'; r.k = 0; r.due = nowMs() + INTERVALS[0] * DAY; } return; }
  en.q = [w, ...en.q.filter(x => x !== w)].slice(0, 200);
}

// ---------- 真题：阅读和题型 ----------
// en.it[id] = { at, n, ok }  en.kd[kind] = { n, ok }  en.gp[语法点] = { n, ok }
// 真题阅读（read）和简单文章（ext：VOA 入门课、VOA 慢速英语、分级短文）一起排，挑认识的词最接近 97% 的一篇。
// 同一篇材料，听过就不再拿来读（反过来也一样），免得题目重复。
function usedParents(en, idx) {
  const s = new Set();
  for (const x of idx.items) if (x.p && en.it[x.id]) s.add(x.p);
  return s;
}
// 词汇量到初中毕业水平以后：真题阅读和 VOA 文章轮着来，不再推入门课和分级短文（除非别的都没有）
const easyId = id => /^(lle|e\d)/.test(id);
export function pickRead(en, idx, now = nowMs(), size = 0) {
  const used = usedParents(en, idx);
  let c = idx.items.filter(x => (x.k === 'read' || x.k === 'ext') && x.n && !en.it[x.id] && !used.has(x.id)).map(x => ({ x, c: coverage(en, x) })).filter(o => o.c >= READ_MIN);
  if (!c.length) return null;
  if (size >= EX_MIN_SIZE) {
    const hard = c.filter(o => !easyId(o.x.id));
    if (hard.length) c = hard;
    const real = c.filter(o => o.x.k === 'read'), voa = c.filter(o => o.x.k === 'ext');
    if (real.length && voa.length) c = en.rdLast === 'read' ? voa : real;
  }
  c.sort((a, b) => Math.abs(a.c - READ_BEST) - Math.abs(b.c - READ_BEST) || (b.x.y || 0) - (a.x.y || 0));
  return c[0].x.id;
}
// 听力：认识 95% 以上的词才推。词汇量到初中毕业水平后，仿高考格式和真人原声（VOA）轮着来；
// 仿高考一套一套按顺序做（第一节 5 段短对话一组，第二节每段一组）。入门课按课的顺序（安娜的故事是连着的）。
export const isGk = f => f === 'gk1' || f === 'gk2';
export function pickListen(en, idx, size = 0) {
  const c = idx.items.filter(x => x.k === 'lis' && x.n && !en.it[x.id] && !en.it[x.p]).map(x => ({ x, c: coverage(en, x) })).filter(o => o.c >= LIS_MIN);
  if (!c.length) return null;
  const gk = c.filter(o => isGk(o.x.f));
  let other = c.filter(o => !isGk(o.x.f));
  // 词汇量到初中毕业水平以后，非仿高考的部分只听 VOA 原声；VOA 听完了才回到入门材料
  if (size >= EX_MIN_SIZE && other.some(o => o.x.f === 'voa')) other = other.filter(o => o.x.f === 'voa');
  else if (size >= EX_MIN_SIZE && gk.length) other = [];
  const wantGk = gk.length && (!other.length || (size >= EX_MIN_SIZE && en.lsLast !== 'gk'));
  if (wantGk) return gk.sort((a, b) => a.x.id.localeCompare(b.x.id, 'en', { numeric: true }))[0].x.id;
  // 入门课和分级短文：同一课/同一级里按顺序；不同材料之间挑最接近 98.5% 的
  other.sort((a, b) => Math.abs(a.c - LIS_BEST) - Math.abs(b.c - LIS_BEST));
  const best = other[0].x;
  if (best.f === 'lle') {
    const same = other.filter(o => o.x.f === 'lle').sort((a, b) => a.x.id.localeCompare(b.x.id, 'en', { numeric: true }));
    return same[0].x.id;
  }
  return best.id;
}
// 听力题按题型记对错（en.lt），讲解时针对最常错的题型给方法
export function recordListen(en, unit, results, now = nowMs()) {
  recordItem(en, { id: unit.id, kind: 'lis' }, results, now);
  en.lt = en.lt || {};
  for (const r of results) if (r.t) { const g = en.lt[r.t] || (en.lt[r.t] = { n: 0, ok: 0 }); g.n++; if (r.ok) g.ok++; }
  en.lsLast = isGk(unit.fmt) ? 'gk' : 'other';
}
// 题型练习：完形、七选五、语法填空、单选轮着来，做得最差的题型优先；语法填空挑含最弱语法点的一篇
export const EX_KINDS = ['gfill', 'seven', 'cloze', 'mcq'];
export function pickExercise(en, idx) {
  const rate = k => { const s = en.kd[k]; return s && s.n ? s.ok / s.n : 0.5; };
  const kinds = EX_KINDS.slice().sort((a, b) => rate(a) - rate(b) || (en.kd[a]?.n || 0) - (en.kd[b]?.n || 0));
  for (const k of kinds) {
    let pool = idx.items.filter(x => x.k === k && !en.it[x.id] && coverage(en, x) >= READ_MIN - 0.03);
    if (!pool.length) continue;
    if (k === 'mcq') { pool = pool.slice(0, 5); return { ek: k, ids: pool.map(x => x.id) }; }
    if (k === 'gfill') {
      const weak = id => { const gs = idx.items.find(x => x.id === id)?.gp || []; return gs.reduce((s, g) => { const r = en.gp[g]; return s + (r && r.n ? 1 - r.ok / r.n : 0.6); }, 0); };
      pool.sort((a, b) => weak(b.id) - weak(a.id));
    } else pool.sort((a, b) => b.y - a.y);
    return { ek: k, ids: [pool[0].id] };
  }
  return null;
}
export function recordItem(en, item, results, now = nowMs()) {
  // results: [{n, ok, gp?}]
  const ok = results.filter(r => r.ok).length;
  en.it[item.id] = { at: now, n: results.length, ok };
  if (item.kind === 'read' || item.kind === 'ext') en.rdLast = item.kind;
  const kd = en.kd[item.kind] || (en.kd[item.kind] = { n: 0, ok: 0 });
  kd.n += results.length; kd.ok += ok;
  for (const r of results) if (r.gp) { const g = en.gp[r.gp] || (en.gp[r.gp] = { n: 0, ok: 0 }); g.n++; if (r.ok) g.ok++; }
}

// ---------- 今天英语排什么 ----------
// 返回 { kind: entest|enwords|enread|enex|null, ... }
export function nextEn(st, idx, nWords, now = nowMs(), { extra = false } = {}) {
  if (!enOn(st)) return null;
  const en = enState(st), day = enDay(en, now);
  if (en.force) return en.force; // 开发者模式：指定下一件
  if (!en.p) return { kind: 'entest' };
  const due = dueWords(en, now);
  const newLeft = Math.max(0, NEW_PER_DAY - day.nw);
  const hasNew = nextNewWord(en, nWords) != null;
  if (due.length >= 6 || (due.length && day.sets === 0) || (newLeft > 0 && hasNew && day.sets < 2)) return { kind: 'enwords' };
  if (idx && !day.rd) { const id = pickRead(en, idx, now, vocabSize(st)); if (id) return { kind: 'enread', id }; }
  if (idx && !day.ls) { const id = pickListen(en, idx, vocabSize(st)); if (id) return { kind: 'enlisten', id }; }
  if (idx && !day.ex && vocabSize(st) >= EX_MIN_SIZE) { const ex = pickExercise(en, idx); if (ex) return { kind: 'enex', ...ex }; }
  if (due.length) return { kind: 'enwords' };
  if (extra && hasNew) return { kind: 'enwords', extra: true };
  return null;
}
export function finishEn(st, task, now = nowMs()) {
  const en = enState(st), day = enDay(en, now);
  en.force = null;
  if (task.kind === 'enwords') day.sets++;
  if (task.kind === 'enread') day.rd++;
  if (task.kind === 'enex') day.ex++;
  if (task.kind === 'enlisten') day.ls = (day.ls || 0) + 1;
}
export function enLabel(t) {
  if (!t) return '';
  return { entest: '英语词汇量测试', enwords: '背单词', enread: '英语阅读', enlisten: '英语听力', enex: `英语${KIND_NAMES[t.ek] || '题型练习'}` }[t.kind] || '英语';
}

// ---------- 选项 ----------
// W[i] = [词, 音标, 中文, 级, 词频]。干扰项：同词性、学习顺序相近（难度相当）、中文意思不重样
export const posOf = zh => (String(zh).match(/^([a-z]+)\./) || [])[1] || '';
const mainSense = zh => String(zh).replace(/^[a-z]+\.\s*/, '').split(/[，；,;]/)[0];
export function meaningChoices(W, w, rnd = Math.random) {
  const zh = W[w][2], pos = posOf(zh), ms = mainSense(zh);
  const out = new Set(), used = new Set([ms]);
  for (let span = 150; out.size < 3 && span <= 9000; span *= 2) {
    for (let t = 0; t < 60 && out.size < 3; t++) {
      const j = Math.max(0, Math.min(W.length - 1, w + Math.round((rnd() * 2 - 1) * span)));
      if (j === w || out.has(j) || W[j][0].toLowerCase() === W[w][0].toLowerCase()) continue;
      if (span <= 600 && posOf(W[j][2]) !== pos) continue;
      const m = mainSense(W[j][2]);
      if (used.has(m)) continue;
      used.add(m); out.add(j);
    }
  }
  const opts = [w, ...out];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return opts;
}
// 拼写判分：不分大小写，忽略首尾空格；词表里的英美两种拼法都算对
export const normSpell = s => String(s || '').trim().toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');
// 语法填空判分：答案表里任一个都算对（"which/that" 已拆开）
export function checkFill(input, answers) {
  const a = normSpell(input);
  return (answers || []).some(x => normSpell(x) === a);
}

// 开发者模式：直接把词汇量设成某个水平（不用做测试）
export function devSetVocab(st, size, now = nowMs()) {
  const en = enState(st);
  en.w = {}; en.q = []; en.it = {}; en.kd = {}; en.gp = {}; en.day = null; en.force = null;
  en.p = BANDS.map(([a, b]) => Math.max(0, Math.min(1, (size - a) / (b - a) * 0.9 + (size > b ? 0.1 : 0))));
  const sb = en.p.findIndex(x => x < 0.85);
  en.start = BANDS[sb < 0 ? BANDS.length - 1 : sb][0];
  en.tested = now; en.size0 = vocabSize(st);
}
// 开发者模式：下一件直接做某种英语任务
export function devForce(st, idx, kind) {
  const en = enState(st);
  if (kind === 'entest') { en.force = { kind: 'entest' }; return; }
  if (kind === 'enwords') { en.force = { kind: 'enwords', extra: true }; return; }
  if (kind === 'spell') { // 几个学过两轮的词今天到期：这组复习是拼写
    const now = nowMs();
    for (let w = en.start, n = 0; n < 4; w++) if (!en.w[w]) { en.w[w] = { s: 'known', k: 2, due: now - 1000, n: 3, ok: 3, run: 2 }; n++; }
    en.force = { kind: 'enwords' }; return;
  }
  if (['lis', 'gk1', 'gk2', 'voa', 'lle', 'easy'].includes(kind)) {
    const pool = idx.items.filter(x => x.k === 'lis' && x.n && (kind === 'lis' || x.f === kind));
    const pick = pool.filter(x => !en.it[x.id]).sort((a, b) => coverage(en, b) - coverage(en, a))[0] || pool[0];
    if (pick) en.force = { kind: 'enlisten', id: pick.id };
    return;
  }
  if (kind === 'ext') {
    const pool = idx.items.filter(x => x.k === 'ext' && x.n);
    const pick = pool.filter(x => !en.it[x.id]).sort((a, b) => Math.abs(coverage(en, a) - READ_BEST) - Math.abs(coverage(en, b) - READ_BEST))[0] || pool[0];
    if (pick) en.force = { kind: 'enread', id: pick.id };
    return;
  }
  const pool = idx.items.filter(x => x.k === kind);
  const pick = pool.filter(x => !en.it[x.id]).sort((a, b) => coverage(en, b) - coverage(en, a))[0] || pool[0];
  if (kind === 'read') en.force = { kind: 'enread', id: pick.id };
  else if (kind === 'mcq') en.force = { kind: 'enex', ek: 'mcq', ids: pool.filter(x => !en.it[x.id]).slice(0, 5).map(x => x.id) };
  else en.force = { kind: 'enex', ek: kind, ids: [pick.id] };
}
