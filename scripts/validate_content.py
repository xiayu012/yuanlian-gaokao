#!/usr/bin/env python3
"""Validate unit content files: structure + SymPy re-check of answers. Usage: validate_content.py FILE... [--quiet]"""
import json, sys
import re as _re
from sympy import *  # noqa
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor
x,y,z,a,b,n,t = symbols('x y z a b n t')
TR = standard_transformations + (implicit_multiplication_application, convert_xor)
NS = {k: v for k, v in globals().items() if not k.startswith('_')}
NS.update(dict(x=x,y=y,z=z,a=a,b=b,n=n,t=t))

def norm(s):
    s = _re.sub(r'√\s*([0-9]+(?:\.[0-9]+)?|[a-z])', r'sqrt(\1)', str(s).strip())
    s = s.replace('√', 'sqrt').replace('π', 'pi').replace('×', '*').replace('÷', '/').replace('−','-').replace('，', ',')
    return s
def P(s):
    return parse_expr(norm(s), local_dict=NS, transformations=TR)
def eqv(u, v):
    try:
        d = simplify(sympify(u) - sympify(v))
        if d == 0: return True
        return abs(complex(N(d))) < 1e-9
    except Exception:
        return False
def as_list(v):
    if isinstance(v, (list, tuple, set, FiniteSet)): return list(v)
    if isinstance(v, dict): return list(v.values())
    return [v]

WIDGET_TYPES = ('grid', 'numberline', 'vertical', 'bars', 'judge', 'match', 'order', 'steps')

def check_q(q, where):
    errs = []
    for k in ('id', 'type', 'stem', 'answer'):
        if k not in q: errs.append(f'{where}: missing {k}')
    if errs: return errs
    if q['type'] == 'choice':
        ch = q.get('choices')
        if not isinstance(ch, list) or len(ch) < 2: errs.append(f'{where}: choices')
        elif not isinstance(q['answer'], int) or not 0 <= q['answer'] < len(ch): errs.append(f'{where}: answer index')
        elif len(set(map(str, ch))) != len(ch): errs.append(f'{where}: duplicate choices')
        if 'verify' in q and 'choiceValues' in q and not errs:
            try:
                v = eval(q['verify'], NS)
                vals = [P(c) for c in q['choiceValues']]
                ok = [i for i, c in enumerate(vals) if eqv(c, v)]
                if ok != [q['answer']]: errs.append(f'{where}: verify matches choices {ok}, answer {q["answer"]}')
            except Exception as e: errs.append(f'{where}: verify error {e}')
    elif q['type'] == 'multi':
        ch = q.get('choices')
        a = q['answer']
        if not isinstance(ch, list) or len(ch) < 3: errs.append(f'{where}: choices')
        elif not isinstance(a, list) or not a or len(set(a)) != len(a) or not all(isinstance(i, int) and 0 <= i < len(ch) for i in a): errs.append(f'{where}: multi answer')
    elif q['type'] in WIDGET_TYPES:
        # 多问解答题里的填空/选择小问，照样用 SymPy 核对
        if q['type'] == 'steps':
            for i, pt in enumerate(q.get('parts') or []):
                if pt.get('type') in ('fill', 'choice'):
                    pp = dict(pt); pp.setdefault('id', f'part{i+1}'); pp.setdefault('stem', q['stem'])
                    errs += check_q(pp, f'{where}:part{i+1}')  # 交互题型由 scripts/validate_interactive.mjs 用 JS 判题代码核对
    elif q['type'] == 'fill':
        kind = q.get('answerKind', 'number')
        if kind not in ('number', 'set', 'tuple', 'expr', 'interval'): errs.append(f'{where}: answerKind {kind}'); return errs
        if kind == 'interval' or q.get('accept'): return errs  # 由 validate_interactive.mjs 核对
        try:
            ans = [P(s) for s in norm(q['answer']).split(',')] if kind in ('set', 'tuple') else [P(q['answer'])]
        except Exception as e:
            return [f'{where}: cannot parse answer {q["answer"]!r}: {e}']
        if kind == 'number' and any(s.free_symbols for s in ans): errs.append(f'{where}: number answer has symbols')
        if 'verify' in q:
            try:
                v = eval(q['verify'], NS)
                vl = as_list(v) if kind in ('set', 'tuple') else [v]
                if kind == 'set':
                    good = len(vl) == len(ans) and all(any(eqv(u, w) for w in vl) for u in ans)
                else:
                    good = len(vl) == len(ans) and all(eqv(u, w) for u, w in zip(ans, vl))
                if not good: errs.append(f'{where}: verify {vl} != answer {q["answer"]}')
            except Exception as e: errs.append(f'{where}: verify error {e}')
    else:
        errs.append(f'{where}: type {q["type"]}')
    return errs

def check_file(path, skeleton_ids):
    errs, stats = [], dict(points=0, q=0, verified=0, templates=0)
    try: d = json.load(open(path))
    except Exception as e: return [f'{path}: bad json {e}'], stats
    uid = d.get('unit')
    if uid not in skeleton_ids: errs.append(f'{path}: unknown unit {uid}')
    pts = d.get('points') or []
    if not (1 <= len(pts) <= 8): errs.append(f'{path}: {len(pts)} points')
    ids = [p.get('id') for p in pts]
    for i, p in enumerate(pts):
        w = f'{path}:{p.get("id")}'
        if p.get('id') != f'{uid}p{i+1:02d}': errs.append(f'{w}: id should be {uid}p{i+1:02d}')
        for k in ('title', 'lesson', 'keywords', 'questions'):
            if not p.get(k): errs.append(f'{w}: missing {k}')
        for pr in p.get('prereq', []):
            if pr not in ids[:i]: errs.append(f'{w}: prereq {pr} not an earlier point of this unit')
        if 'diagram' in p and (not p['diagram'].lstrip().startswith('<svg') or '<script' in p['diagram']): errs.append(f'{w}: bad diagram')
        qs = p.get('questions') or []
        if len(qs) < 4: errs.append(f'{w}: only {len(qs)} questions')
        if len({q.get('id') for q in qs}) != len(qs): errs.append(f'{w}: duplicate question ids')
        for q in qs:
            errs += check_q(q, f'{w}:{q.get("id")}')
            stats['q'] += 1; stats['verified'] += 'verify' in q
        stats['points'] += 1; stats['templates'] += len(p.get('templates') or [])
    return errs, stats

if __name__ == '__main__':
    import os
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    sk = {u['id'] for u in json.load(open(os.path.join(root, 'content/skeleton.json')))}
    files = [f for f in sys.argv[1:] if not f.startswith('--')]
    allerr, tot = [], dict(points=0, q=0, verified=0, templates=0)
    for f in files:
        e, s = check_file(f, sk); allerr += e
        for k in tot: tot[k] += s[k]
    for e in allerr: print('ERR', e)
    print(f'files={len(files)} points={tot["points"]} questions={tot["q"]} verified={tot["verified"]} templates={tot["templates"]} errors={len(allerr)}')
    sys.exit(1 if allerr else 0)
