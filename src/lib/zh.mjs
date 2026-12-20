// 愿联高考 语文引擎：古诗文默写（间隔复习、逐字判）、文言实词虚词、高考真题按题型练。
// 纯函数，浏览器和 Node（模拟学生）共用。依据见调研“语文英语怎么考到顶尖分”第二、四部分：
// - 默写错一个字整空不给分（2024 新课标I卷评分参考）；背诵类用“自测 + 间隔复习”，重读和划线效果低（Dunlosky 2013）
// - 篇目按课标：义务教育 1～6 年级 75 篇、7～9 年级 60 篇；高中按教育部 2019 年说明的高考背诵范围 60 篇
// - 文言实词虚词按考试大纲 120 + 18 个；翻译按“大意 + 关键词”给分；简答按点给分
import { nowMs } from './clock.mjs';
import { DAY, INTERVALS, dayKey } from './engine.mjs';

export const STAGES = { p: '小学', j: '初中', h: '高中' };
export const KIND_NAMES = { wenyan: '文言文阅读', shige: '古诗阅读', moxie: '名篇名句默写', yymcq: '语言运用', yyzg: '语言运用', xdmcq: '论述类阅读', wenxue: '文学类阅读', shiyong: '实用类阅读' };
export const REAL_KINDS = ['wenyan', 'shige', 'xdmcq', 'yymcq', 'wenxue', 'shiyong', 'yyzg', 'moxie'];
export const RECITE_PER_SET = 12, RECITE_SETS = 3, BACKLOG = 24, NEW_SENSES = 6, SENSES_PER_SET = 12;
export const WORD_FROM_GRADE = 9, REAL_FROM_GRADE = 10;
// 方法提示（每条有出处，见调研文档二.1、二.2）
export const TIPS = {
  moxie: '默写错一个字，整空不给分。',
  tr: '翻译按大意和关键词给分：先把关键词译准，再连成通顺的现代汉语。',
  sa: '简答按点给分：问什么答什么，分点写，每点把观点放在开头。',
  bing: '改病句要写出改好的整句，只写怎么改不给分。',
};

export function zhState(st) {
  if (!st.zh || st.zh.v !== 1) st.zh = { v: 1, u: {}, pz: {}, w: {}, it: {}, kd: {}, day: null };
  return st.zh;
}
export function zhDay(zh, now = nowMs()) {
  const k = dayKey(now);
  if (!zh.day || zh.day.k !== k) zh.day = { k, np: 0, ck: 0, rs: 0, nw: 0, ws: 0, rl: 0, rd: 0 };
  return zh.day;
}
export const stageOf = g => (g == null ? 'h' : g <= 6 ? 'p' : g <= 9 ? 'j' : 'h');

// ---------- 篇目拆分 ----------
// 句（unit）：诗一联、词曲文一句；块（chunk）：一次新背的量，同一段里不超过 6 句、约 110 字
const strip = s => String(s || '').replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, '');
export const zhChars = strip;
export function units(p) { return p.paras.flat(); }
export function chunks(p) {
  if (p._ch) return p._ch;
  const out = []; let i = 0;
  for (const para of p.paras) {
    let cur = [], len = 0;
    for (const s of para) {
      const n = strip(s).length;
      if (cur.length && (cur.length >= 6 || len + n > 110)) { out.push(cur); cur = []; len = 0; }
      cur.push(i++); len += n;
    }
    if (cur.length) {
      // 很短的段（诗词的一联一段）并到上一块
      const last = out[out.length - 1];
      const lastLen = last ? last.reduce((a, j) => a + strip(units(p)[j]).length, 0) : 0;
      if (last && last.length + cur.length <= 6 && lastLen + len <= 110) last.push(...cur); else out.push(cur);
    }
  }
  Object.defineProperty(p, '_ch', { value: out, enumerable: false });
  return out;
}
// 一句拆成小句（带标点）
export function clauses(s) {
  const m = String(s).match(/[^，。？！；：、]+[，。？！；：、]?[”’」』）)]*/g) || [s];
  return m.filter(x => strip(x));
}
// 挖空：n 偶数挖后半句、奇数挖前半句；挖掉的字不超过 20 个
export function cloze(s, n = 0) {
  const cs = clauses(s);
  if (cs.length === 1) return { pre: '', ans: cs[0], post: '' };
  const half = Math.ceil(cs.length / 2);
  let a = n % 2 === 0 ? half : 0, b = n % 2 === 0 ? cs.length : half;
  while (b - a > 1 && strip(cs.slice(a, b).join('')).length > 20) { if (n % 2 === 0) a++; else b--; }
  return { pre: cs.slice(0, a).join(''), ans: cs.slice(a, b).join(''), post: cs.slice(b).join('') };
}
// 判分：只比汉字，错一个字算错（和高考一样）
export const checkRecite = (input, ans) => strip(input) === strip(ans) && strip(ans).length > 0;
// 对照：答案里每个字是否写对（最长公共子序列）
export function diffChars(input, ans) {
  const a = [...strip(ans)], b = [...strip(input)];
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = new Array(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < b.length;) { if (a[i] === b[j]) { ok[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return a.map((c, i) => [c, ok[i]]);
}

// ---------- 背诵记录 ----------
// zh.u['pid:i'] = { k 间隔档, due, n, ok, miss }  zh.pz[pid] = { s: learn|known, c: 已背到第几块, at }
const ukey = (pid, i) => pid + ':' + i;
export function recordUnit(zh, pid, i, ok, { now = nowMs(), first = false } = {}) {
  const key = ukey(pid, i);
  const r = zh.u[key] || (zh.u[key] = { k: 0, due: now + INTERVALS[0] * DAY, n: 0, ok: 0 });
  r.n++; r.last = now;
  if (first) { if (ok) r.ok++; else r.due = now + 10 * 60000; return r; }
  if (ok) { r.ok++; r.k = Math.min(r.k + 1, INTERVALS.length - 1); r.due = now + INTERVALS[r.k] * DAY; r.miss = 0; }
  else { r.miss = 1; r.k = 0; r.due = now + INTERVALS[0] * DAY; }
  return r;
}
export function dueUnits(zh, now = nowMs(), limit = 100) {
  return Object.entries(zh.u).filter(([, r]) => r.due <= now).sort((a, b) => a[1].due - b[1].due).slice(0, limit).map(([k]) => { const j = k.lastIndexOf(':'); return { pid: k.slice(0, j), i: +k.slice(j + 1) }; });
}
// 抽查通过：整篇算会背，复习时间错开
export function markKnown(zh, p, now = nowMs(), rnd = Math.random) {
  units(p).forEach((_, i) => { const key = ukey(p.id, i); if (!zh.u[key]) zh.u[key] = { k: 2, due: now + Math.round((3 + rnd() * 13) * DAY), n: 0, ok: 0, chk: 1 }; });
  zh.pz[p.id] = { s: 'known', c: chunks(p).length, at: now, chk: 1 };
}
export function poemProgress(zh, p) {
  const us = units(p);
  const known = us.filter((_, i) => (zh.u[ukey(p.id, i)]?.k || 0) >= 2).length;
  return { known, n: us.length };
}

// ---------- 排背诵 ----------
// 当前学段的篇目按教材顺序新背；更早学段的篇目先抽查（会背就跳过，不会再背）
function earlier(p, g) {
  const s = stageOf(g);
  if ('pjh'.indexOf(p.st) < 'pjh'.indexOf(s)) return true;
  if (p.st === 'p' && s === 'p' && g != null) return p.o < g * 2; // 小学：比学生年级早的篇目
  return false;
}
export function nextPoemTask(st, P, now = nowMs()) {
  const zh = zhState(st), g = st.grade, s = stageOf(g);
  // 正在背的篇目先背完
  for (const p of P) { const z = zh.pz[p.id]; if (z && z.s === 'learn' && z.c < chunks(p).length) return { kind: 'zhpoem', pid: p.id, c: z.c }; }
  const order = ['h', 'j', 'p'].includes(s) ? [s, ...['h', 'j', 'p'].filter(x => x !== s && 'pjh'.indexOf(x) < 'pjh'.indexOf(s)).reverse()] : [s];
  const fresh = P.filter(p => !zh.pz[p.id] && p.st === s && !earlier(p, g));
  if (fresh.length) return { kind: 'zhpoem', pid: fresh[0].id, c: 0 };
  // 当前学段背完了：抽查更早的篇目
  for (const stg of order) {
    const q = P.find(p => !zh.pz[p.id] && p.st === stg && earlier(p, g));
    if (q) return { kind: 'zhcheck', pid: q.id };
  }
  return null;
}
export function nextCheck(st, P) {
  const zh = zhState(st), g = st.grade;
  const s = stageOf(g);
  for (const stg of [s, 'j', 'p']) { const q = P.find(p => !zh.pz[p.id] && p.st === stg && earlier(p, g)); if (q) return { kind: 'zhcheck', pid: q.id }; }
  return null;
}
// 抽查选句：开头、中间、结尾各一句（短诗就是全部）
export function checkUnits(p) {
  const n = units(p).length;
  if (n <= 3) return [...Array(n).keys()];
  return [0, Math.floor(n / 2), n - 1];
}

// ---------- 文言实词虚词 ----------
// zh.w['wi:si'] = { k, due, n, ok, miss }。新义项顺序：先每个字的第一个义项，再第二个……
export function senseOrder(W) {
  const out = [], max = Math.max(...W.map(w => w.s.length));
  for (let s = 0; s < max; s++) W.forEach((w, wi) => { if (s < w.s.length) out.push(wi + ':' + s); });
  return out;
}
export function nextNewSenses(zh, W, n) {
  const out = [];
  for (const k of senseOrder(W)) { if (out.length >= n) break; if (!zh.w[k]) out.push(k); }
  return out;
}
export function dueSenses(zh, now = nowMs(), limit = 100) {
  return Object.entries(zh.w).filter(([, r]) => r.due <= now).sort((a, b) => a[1].due - b[1].due).slice(0, limit).map(([k]) => k);
}
export function recordSense(zh, key, ok, { now = nowMs(), first = false } = {}) {
  const r = zh.w[key] || (zh.w[key] = { k: 0, due: now + INTERVALS[0] * DAY, n: 0, ok: 0 });
  r.n++; r.last = now;
  if (first) { if (ok) r.ok++; else r.due = now + 10 * 60000; return r; }
  if (ok) { r.ok++; r.k = Math.min(r.k + 1, INTERVALS.length - 1); r.due = now + INTERVALS[r.k] * DAY; r.miss = 0; }
  else { r.miss = 1; r.k = 0; r.due = now + INTERVALS[0] * DAY; }
  return r;
}
// 四个选项：正确义项 + 同一个字的其他义项（最容易混的）+ 不够再用干扰项
export function senseChoices(W, key, rnd = Math.random) {
  const [wi, si] = key.split(':').map(Number), w = W[wi];
  const right = w.s[si].m;
  const others = w.s.map(x => x.m).filter((m, j) => j !== si && m !== right);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const opts = [right, ...others.slice(0, 3)];
  for (const x of w.x || []) { if (opts.length >= 4) break; if (!opts.includes(x)) opts.push(x); }
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { opts, right };
}
// 例句轮换：每次复习换一句
export function senseExample(W, key, n = 0) {
  const [wi, si] = key.split(':').map(Number), ex = W[wi].s[si].ex;
  return ex[n % ex.length];
}

// ---------- 真题 ----------
// zh.it[id] = { at, got, tot }  zh.kd[kind] = { n 总分, ok 得分 }
export function pickReal(zh, R, known = 0) {
  const rate = k => { const s = zh.kd[k]; return s && s.n ? s.ok / s.n : 0.5; };
  const kinds = REAL_KINDS.filter(k => k !== 'moxie' || known >= 20).sort((a, b) => rate(a) - rate(b) || (zh.kd[a]?.n || 0) - (zh.kd[b]?.n || 0));
  for (const k of kinds) {
    const pool = R.filter(x => x.k === k && !zh.it[x.id]).sort((a, b) => (+b.y || 0) - (+a.y || 0));
    if (pool.length) return pool[0].id;
  }
  return null;
}
export function recordReal(zh, item, got, tot, now = nowMs()) {
  zh.it[item.id] = { at: now, got, tot };
  const kd = zh.kd[item.k] || (zh.kd[item.k] = { n: 0, ok: 0 });
  kd.n += tot; kd.ok += got;
}
export const qScore = q => (q.type === 'mcq' ? (q.score || (Array.isArray(q.ans) ? 5 : 3)) : q.type === 'fill' ? (q.ans?.length || 1) : (q.score || (q.pts || []).reduce((a, p) => a + (+p.v || 0), 0) || 4));

// ---------- 阅读积累：现代文 + 整本书 ----------
// 调研文档二.3、四.5：课标阅读量必修、选择性必修各不低于 150 万字；整本书读一部长篇小说和一部学术著作；
// 阅读量对语言能力的解释率高中约 30%（Mol & Bus 2011），见效最慢，软件能做的是保证每天在读、读得懂。
// 现代文按难度 1–7（小学三四年级 … 高三），读完 3 道选择题；全对往上调，错一半以上往下调。
// 整本书按教材顺序一章一章读，每章 2–3 道题确认读过。每天一件，现代文和整本书轮流。
export const READ_FROM_GRADE = 3, LIT = new Set(['sw', 'xs', 'sh']);
export function readStart(g) { return g == null ? 5 : g <= 4 ? 1 : g <= 6 ? 2 : g === 7 ? 3 : g <= 9 ? 4 : g === 10 ? 5 : 6; }
export function rdState(zh, g) {
  if (!zh.rd) zh.rd = { lv: readStart(g), h: {}, ch: 0, bk: {}, alt: 0, lg: null };
  return zh.rd;
}
// 挑一篇：没读过、难度最接近当前水平（略高一点可以，太高不行），初中起文学类和论述/信息类交替
export function pickText(rd, idx, g) {
  const want = rd.lv, prefLit = g != null && g >= 7 ? !LIT.has(rd.lg || 'xx') : null;
  let best = null, bs = 1e9;
  for (const t of idx) {
    if (rd.h[t.id]) continue;
    let s = Math.abs(t.lv - want) + (t.lv > want + 1 ? 3 : 0);
    if (prefLit != null && LIT.has(t.g) !== prefLit) s += 0.6;
    if (s < bs) { bs = s; best = t; }
  }
  return best ? best.id : null;
}
export function recordText(rd, t, got, tot, now = nowMs()) {
  rd.h[t.id] = { got, tot, at: now };
  rd.ch += t.n || 0; rd.lg = t.g;
  const r = tot ? got / tot : 0;
  rd.lv = Math.max(1, Math.min(7, rd.lv + (r >= 1 ? 0.3 : r >= 0.6 ? 0 : r > 0 ? -0.4 : -0.6)));
}
// 这个学生该读的书（按教材顺序；年级靠后的先读本年级的）
const BOOK_ORDER = { 7: ['zhxs', 'xyj', 'ltxz', 'jdct'], 8: ['jdct', 'zhxs', 'ltxz', 'xyj'], 9: ['ltxz', 'jdct', 'zhxs', 'xyj'], h: ['xtzg', 'hlm', 'zhxs', 'ltxz', 'jdct', 'xyj'] };
export function bookList(g) { return g == null || g >= 10 ? BOOK_ORDER.h : g >= 7 ? BOOK_ORDER[g] : []; }
export function curBook(rd, books, g) {
  for (const id of bookList(g)) {
    const b = books.find(x => x.id === id); if (!b) continue;
    const z = rd.bk[id];
    if (z && (z.skip || z.c > b.ch.length)) continue;
    return { b, c: z?.c || 1 };
  }
  return null;
}
export function recordChapter(rd, b, n, got, tot, len, now = nowMs()) {
  const z = rd.bk[b.id] || (rd.bk[b.id] = { c: 1, got: 0, tot: 0, at: now });
  z.c = Math.max(z.c, n + 1); z.got += got; z.tot += tot; z.at = now;
  rd.ch += len || 0;
}
export function skipBook(rd, id) { (rd.bk[id] ||= { c: 1, got: 0, tot: 0 }).skip = 1; }
export function nextRead(st, data, now = nowMs()) {
  const g = st.grade;
  if (g != null && g < READ_FROM_GRADE) return null;
  const zh = zhState(st), rd = rdState(zh, g);
  const bk = data.B ? curBook(rd, data.B, g) : null;
  const tid = data.T ? pickText(rd, data.T, g) : null;
  const useBook = bk && (rd.alt % 2 === 1 || !tid);
  if (useBook) return { kind: 'zhbook', b: bk.b.id, n: bk.c };
  if (tid) return { kind: 'zhtext', id: tid };
  return null;
}

// ---------- 今天语文排什么 ----------
// data: { P 篇目, W 字词, R 真题 }
export function nextZh(st, data, now = nowMs(), { extra = false } = {}) {
  if (!st || !data?.P) return null;
  const zh = zhState(st), day = zhDay(zh, now), g = st.grade;
  if (zh.force) return zh.force; // 开发者模式：指定下一件
  const due = dueUnits(zh, now);
  // 默写复习每天最多 3 组；积压太多时先不背新的（新背的会变成更多复习）
  if (day.rs < RECITE_SETS && (due.length >= 8 || (due.length && day.rs === 0))) return { kind: 'zhrecite' };
  const newMax = g != null && g >= 10 ? 2 : 1; // 高中 60 篇约 200 块，每天两块约 100 天背完
  if (day.np < newMax && due.length < BACKLOG) { const t = nextPoemTask(st, data.P, now); if (t) return t; }
  if (day.ck < 1 && day.np >= 1) { const t = nextCheck(st, data.P); if (t) return t; }
  if (data.W && (g == null || g >= WORD_FROM_GRADE)) {
    const wd = dueSenses(zh, now);
    const left = nextNewSenses(zh, data.W, 1).length && day.nw < NEW_SENSES;
    if ((wd.length >= 6 || (wd.length && day.ws === 0) || left) && day.ws < (wd.length >= 12 ? 2 : 1)) return { kind: 'zhwords' };
  }
  if (!day.rd) { const t = nextRead(st, data, now); if (t) return t; }
  if (data.R && (g == null || g >= REAL_FROM_GRADE) && !day.rl) {
    const known = data.P.filter(p => p.st === 'h' && zh.pz[p.id]?.s === 'known').length;
    const id = pickReal(zh, data.R, known); if (id) return { kind: 'zhreal', id };
  }
  if (due.length && day.rs < RECITE_SETS) return { kind: 'zhrecite' };
  if (extra && due.length < BACKLOG) { const t = nextPoemTask(st, data.P, now); if (t) return { ...t, extra: true }; }
  if (extra && day.rd < 4) { const t = nextRead(st, data, now); if (t) return { ...t, extra: true }; }
  return null;
}
export function finishZh(st, task, now = nowMs()) {
  const zh = zhState(st), day = zhDay(zh, now);
  zh.force = null;
  if (task.kind === 'zhpoem') day.np++;
  if (task.kind === 'zhcheck') day.ck++;
  if (task.kind === 'zhrecite') day.rs++;
  if (task.kind === 'zhwords') day.ws++;
  if (task.kind === 'zhreal') day.rl++;
  if (task.kind === 'zhtext' || task.kind === 'zhbook') { day.rd = (day.rd || 0) + 1; const rd = rdState(zh, st.grade); rd.alt = (rd.alt || 0) + 1; }
}
export function zhLabel(t, data) {
  if (!t) return '';
  const p = data?.P?.find(x => x.id === t.pid);
  if (t.kind === 'zhpoem') return `背《${p?.t || ''}》`;
  if (t.kind === 'zhcheck') return `抽查《${p?.t || ''}》`;
  if (t.kind === 'zhrecite') return '古诗文默写复习';
  if (t.kind === 'zhwords') return '文言字词';
  if (t.kind === 'zhtext') { const x = data?.T?.find(y => y.id === t.id); return `现代文阅读《${x?.t || ''}》`; }
  if (t.kind === 'zhbook') { const b = data?.B?.find(y => y.id === t.b); return `读《${b?.t || ''}》${b?.ch?.find(c => c.n === t.n)?.t || ''}`; }
  if (t.kind === 'zhreal') { const r = data?.R?.find(x => x.id === t.id); return `语文${KIND_NAMES[r?.k] || '真题'}`; }
  return '语文';
}

// 开发者模式：下一件直接做某种语文任务
export function devForceZh(st, data, kind, now = nowMs()) {
  const zh = zhState(st);
  if (kind.startsWith('poem:')) { const p = data.P.find(x => x.id === kind.slice(5)); if (p) { const c = Math.min(zh.pz[p.id]?.c || 0, chunks(p).length - 1); zh.force = { kind: 'zhpoem', pid: p.id, c }; } return; }
  if (kind === 'poem') { const t = nextPoemTask(st, data.P, now); zh.force = t && t.kind === 'zhpoem' ? t : { kind: 'zhpoem', pid: data.P.find(p => p.st === stageOf(st.grade))?.id || data.P[0].id, c: 0 }; return; }
  if (kind === 'check') { const t = nextCheck(st, data.P) || { kind: 'zhcheck', pid: data.P.find(p => p.st === 'j' && !zh.pz[p.id])?.id || data.P[80].id }; zh.force = t; return; }
  if (kind === 'recite') { // 把一篇会背的诗排成今天到期
    const p = data.P.find(x => x.st === stageOf(st.grade)) || data.P[0];
    units(p).forEach((_, i) => { zh.u[ukey(p.id, i)] = { k: 2, due: now - 1000, n: 2, ok: 2 }; });
    zh.pz[p.id] = { s: 'known', c: chunks(p).length, at: now };
    zh.force = { kind: 'zhrecite' }; return;
  }
  if (kind === 'text' || kind.startsWith('text:')) { const rd = rdState(zh, st.grade); const id = kind.slice(5) || pickText(rd, data.T, st.grade); if (id) zh.force = { kind: 'zhtext', id }; return; }
  if (kind === 'book' || kind.startsWith('book:')) { // book 或 book:hlm 或 book:hlm:5
    const [, b, n] = kind.split(':'); const rd = rdState(zh, st.grade);
    const cb = b ? { b: data.B.find(x => x.id === b), c: +n || rd.bk[b]?.c || 1 } : curBook(rd, data.B, st.grade) || { b: data.B[0], c: 1 };
    if (cb?.b) zh.force = { kind: 'zhbook', b: cb.b.id, n: Math.min(cb.c, cb.b.ch.length) }; return;
  }
  if (kind === 'words') { zh.force = { kind: 'zhwords', extra: true }; return; }
  if (REAL_KINDS.includes(kind)) { const it = data.R.find(x => x.k === kind && !zh.it[x.id]) || data.R.find(x => x.k === kind); if (it) zh.force = { kind: 'zhreal', id: it.id }; }
}
