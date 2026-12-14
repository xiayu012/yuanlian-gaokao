#!/usr/bin/env python3
"""校验 content/real/*.json（真实练习题 + 挑战题）的格式。

用法：python3 scripts/validate_real.py [目录]      默认 content/real
检查：
  - 文件名与 "unit" 一致，且是 skeleton.json 里的单元；points / challenge 的键是该单元的知识点；
  - 练习题（points）：id/type=fill/stem/answer/answerKind=number/difficulty 1~3/src/explain 齐全，
    answer 能解析成数（整数、小数、负数、a/b），stem 含空（____），$ 成对；
  - 挑战题（challenge）：type=choice，choices 3~5 个且不重复、不为空，answer 是合法下标，
    difficulty 1~3，challenge=1，$ 成对；
  - 同一文件内 id 不重复。
有错误时退出码为 1。
"""
import json, os, re, sys, glob
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
NUM = re.compile(r'^-?(\d+(\.\d+)?|\d+/\d+)$')

def parse_num(s):
    if not isinstance(s, str) or not NUM.match(s.strip()):
        return None
    try:
        return Fraction(s.strip())
    except (ValueError, ZeroDivisionError):
        return None

def dollars_ok(s):
    return isinstance(s, str) and s.replace('\\$', '').count('$') % 2 == 0

def main():
    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(CONTENT, 'real')
    sk = json.load(open(os.path.join(CONTENT, 'skeleton.json'), encoding='utf-8'))
    units = {u['id'] for u in sk}
    errs, n_fill, n_choice, n_files = [], 0, 0, 0
    for path in sorted(glob.glob(os.path.join(d, '*.json'))):
        n_files += 1
        name = os.path.basename(path)[:-5]
        E = lambda m: errs.append('%s: %s' % (name, m))
        try:
            doc = json.load(open(path, encoding='utf-8'))
        except Exception as e:
            E('JSON 解析失败 %s' % e)
            continue
        if doc.get('unit') != name:
            E('unit 字段 %r 与文件名不符' % doc.get('unit'))
        if name not in units:
            E('不是 skeleton 里的单元')
        pids = set()
        up = os.path.join(CONTENT, 'units', name + '.json')
        if os.path.exists(up):
            pids = {p['id'] for p in json.load(open(up, encoding='utf-8'))['points']}
        ids = set()
        for sec in ('points', 'challenge'):
            block = doc.get(sec, {})
            if not isinstance(block, dict):
                E('%s 不是对象' % sec)
                continue
            for pid, qs in block.items():
                if pids and pid not in pids:
                    E('%s 里的 %s 不是本单元知识点' % (sec, pid))
                if not isinstance(qs, list):
                    E('%s.%s 不是数组' % (sec, pid))
                    continue
                for q in qs:
                    qid = q.get('id')
                    W = lambda m: E('%s %s: %s' % (pid, qid, m))
                    if not qid or qid in ids:
                        W('id 缺失或重复')
                    ids.add(qid)
                    if not isinstance(q.get('stem'), str) or not q['stem'].strip():
                        W('stem 为空')
                    if not isinstance(q.get('explain'), str) or not q['explain'].strip():
                        W('explain 为空')
                    if not isinstance(q.get('src'), str) or not q['src'].strip():
                        W('src 为空')
                    if q.get('difficulty') not in (1, 2, 3):
                        W('difficulty 应为 1~3')
                    for k in ('stem', 'explain'):
                        if not dollars_ok(q.get(k, '')):
                            W('%s 的 $ 不成对' % k)
                    if sec == 'points':
                        n_fill += 1
                        if q.get('type') != 'fill':
                            W('type 应为 fill')
                        if q.get('answerKind') != 'number':
                            W('answerKind 应为 number')
                        if parse_num(q.get('answer')) is None:
                            W('answer %r 不是数' % q.get('answer'))
                        if '____' not in q.get('stem', ''):
                            W('stem 没有 ____')
                    else:
                        n_choice += 1
                        ch = q.get('choices')
                        if q.get('type') != 'choice':
                            W('type 应为 choice')
                        if not isinstance(ch, list) or not 3 <= len(ch) <= 5:
                            W('choices 应为 3~5 个')
                            continue
                        if any(not isinstance(c, str) or not c.strip() for c in ch) or len(set(ch)) != len(ch):
                            W('choices 有空项或重复')
                        if any(not dollars_ok(c) for c in ch):
                            W('choices 的 $ 不成对')
                        a = q.get('answer')
                        if not isinstance(a, int) or isinstance(a, bool) or not 0 <= a < len(ch):
                            W('answer 下标 %r 无效' % a)
                        if q.get('challenge') != 1:
                            W('challenge 应为 1')
    for e in errs[:200]:
        print('ERROR', e)
    if len(errs) > 200:
        print('... 共 %d 条错误' % len(errs))
    print('%d 个文件，练习题 %d，挑战题 %d，错误 %d' % (n_files, n_fill, n_choice, len(errs)))
    sys.exit(1 if errs else 0)

if __name__ == '__main__':
    main()
