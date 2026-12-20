// 英语内容打包：content/en → public/content/en
// words.json  词表 [[词, 音标, 中文, 级, 词频]]，下标就是词的 id（学习顺序）
// idx.json    真题索引：每篇的出处、题型、题数、用到的词（算“认识多少”用）
// i/<id>.json 单篇全文 + 本篇每个词形对应的词 id（点词看意思用）
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const src = path.join(root, 'content/en');
const out = path.join(root, 'public/content/en');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'i'), { recursive: true });

const words = JSON.parse(fs.readFileSync(path.join(src, 'words.json'), 'utf8'));
const forms = JSON.parse(fs.readFileSync(path.join(src, 'forms.json'), 'utf8'));
const id = new Map();
words.forEach((w, i) => { id.set(w.w, i); id.set(w.w.toLowerCase(), id.get(w.w.toLowerCase()) ?? i); for (const a of w.alt || []) if (!id.has(a)) id.set(a, i); });
const fmap = new Map(Object.entries(forms));
export function lemma(tok) {
  const t = tok.replace(/’/g, "'");
  for (const c of [t, t.toLowerCase()]) {
    if (id.has(c)) return id.get(c);
    const f = fmap.get(c);
    if (f != null && id.has(f)) return id.get(f);
  }
  return -1;
}
const TOK = /[A-Za-z]+(?:['’][A-Za-z]+)?/g;
// 一段文字 → [{t 原词, wid, cap 句中大写(多半是专有名词), gloss 后面跟了中文注释}]
function tokens(text) {
  const out = [];
  const clean = text.replace(/\[\[\d+\]\]/g, ' ');
  for (const m of clean.matchAll(TOK)) {
    // 's n't 're 'll 've 'd 缩写：只看主干
    let t = m[0].replace(/’/g, "'");
    if (/^can't$/i.test(t)) t = t.slice(0, 3);
    else if (/^won't$/i.test(t)) t = 'will';
    else if (/n't$/i.test(t)) t = t.slice(0, -3);
    else t = t.replace(/'(s|re|ll|ve|d|m)$/i, '');
    if (!t) continue;
    const before = clean.slice(Math.max(0, m.index - 3), m.index);
    const sentStart = m.index === 0 || /[.!?"“]\s*$|\n\s*$/.test(before);
    const after = clean.slice(m.index + m[0].length, m.index + m[0].length + 2);
    out.push({ t, wid: lemma(t), cap: /^[A-Z]/.test(t) && !sentStart, gloss: /^\s?[（(][\u4e00-\u9fff]/.test(after) });
  }
  return out;
}
const kinds = ['read', 'cloze', 'seven', 'gfill', 'mcq'];
const idx = [];
const exampleOf = new Map(); // 词 id → 真题里的一句例句
let nItems = 0, nQs = 0;
for (const k of kinds) {
  const f = path.join(src, 'real', k + '.json');
  if (!fs.existsSync(f)) continue;
  for (const it of JSON.parse(fs.readFileSync(f, 'utf8'))) {
    const all = [it.title, it.text, ...(it.opts || []), ...it.qs.flatMap(q => [q.stem, ...(q.opts || [])])].filter(Boolean).join('\n');
    const toks = tokens(all);
    const cnt = new Map(); let oov = 0, n = 0;
    const lx = {};
    for (const x of toks) {
      if (x.wid >= 0) { cnt.set(x.wid, (cnt.get(x.wid) || 0) + 1); n++; lx[x.t.toLowerCase()] = x.wid; }
      else if (!x.cap && !x.gloss && x.t.length > 1) { oov++; n++; }
    }
    idx.push({ id: it.id, k, s: it.src, y: it.year, nq: it.qs.length, n, oov, ...(k === 'gfill' ? { gp: [...new Set(it.qs.map(q => q.gp).filter(Boolean))] } : {}), wl: [...cnt.entries()].sort((a, b) => a[0] - b[0]).flat() });
    fs.writeFileSync(path.join(out, 'i', it.id + '.json'), JSON.stringify({ ...it, lx }));
    nItems++; nQs += it.qs.length;
    // 例句：真题原文里含这个词、长度合适的一句（不含空格题的空）
    if (k === 'read' || k === 'mcq') {
      const text = k === 'mcq' ? '' : it.text;
      for (const sen of text.split(/(?<=[.!?])\s+|\n+/)) {
        const s = sen.trim();
        if (s.length < 30 || s.length > 140 || /\[\[|_{2,}|[（(][\u4e00-\u9fff]/.test(s) || !/^[A-Z“"]/.test(s)) continue;
        for (const x of tokens(s)) if (x.wid >= 0 && !exampleOf.has(x.wid)) exampleOf.set(x.wid, [s, it.src]);
      }
    }
  }
}
const W = words.map((w, i) => {
  const a = [w.w, w.ph || '', w.zh, w.lv, w.r || 0]; if (w.alt?.length) a.push(w.alt);
  return a;
});
const ex = {};
for (const [i, v] of exampleOf) ex[i] = v;
fs.writeFileSync(path.join(out, 'words.json'), JSON.stringify(W));
fs.writeFileSync(path.join(out, 'ex.json'), JSON.stringify(ex));
fs.writeFileSync(path.join(out, 'idx.json'), JSON.stringify({ items: idx, grammar: JSON.parse(fs.readFileSync(path.join(src, 'real/grammar.json'), 'utf8')).map(g => ({ id: g.id, zh: g.zh })) }));
console.log(`en: ${W.length} words, ${Object.keys(ex).length} with examples, ${nItems} items, ${nQs} questions`);
