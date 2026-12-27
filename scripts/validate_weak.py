# 检查 content/weak/*.json（病因单）：结构、引用、SymPy 核对答案。用法: python3 -I scripts/validate_weak.py content/weak/circ.pos.json ...
import json, os, sys
import re as rx
from sympy import *
from sympy.parsing.sympy_parser import parse_expr
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
x, y, z, a, b, c, n, t, m, k, r, p, q, d, e_, h, s, u, v, w = symbols('x y z a b c n t m k r p q d e_ h s u v w', real=True)
NS = {**{s_: globals()[s_] for s_ in 'x y z a b c n t m k r p q d h s u v w'.split()}}
for nm in 'Rational sqrt pi E sin cos tan log exp solve Eq simplify expand factor factorial binomial Sum diff integrate floor Mod gcd lcm Abs oo Matrix Interval Max Min asin acos atan solveset S nsolve limit Point Line Circle cbrt root Integer I re im conjugate'.split(): NS[nm] = globals()[nm]
NS.update(range=range, sum=sum, len=len, sorted=sorted, abs=abs, set=set, list=list, max=max, min=min)
units = {}
def point(pid):
    u = pid.rsplit('p', 1)[0]
    if u not in units:
        f = f'{ROOT}/content/units/{u}.json'
        units[u] = {pp['id']: pp for pp in json.load(open(f))['points']} if os.path.exists(f) else {}
    return units[u].get(pid)
def ev(s_):
    s_ = str(s_).replace('^', '**').replace('π', 'pi')
    s_ = rx.sub(r'(\d)(?=[a-z(])', r'\1*', s_) if not rx.search(r'[a-z]\d', s_) else s_
    return parse_expr(s_, local_dict={**NS, 'e': E})
def eq(A, B):
    try: return simplify(sympify(A) - sympify(B)) == 0 or abs(N(sympify(A) - sympify(B))) < 1e-9
    except Exception: return False
def check(q):
    out = []
    kind = q.get('answerKind', 'number')
    if kind not in ('number', 'set', 'tuple', 'expr', 'interval'): return ['answerKind 不对 ' + kind]
    ans = q.get('answer')
    if not isinstance(ans, str): return ['answer 要写成字符串']
    if '____' not in q['stem']: out.append('题干没有 ____')
    for f in ('stem', 'explain'):
        t_ = q.get(f) or ''
        if not t_: out.append('缺 ' + f)
        if t_.count('$') % 2: out.append(f + ' 里 $ 不成对')
        if rx.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\t\r]', t_): out.append(f + ' 有控制字符（反斜杠没写成两个）')
    if kind == 'interval':
        if not rx.fullmatch(r'([\[(][^\[\](),∪]+,[^\[\](),∪]+[\])])(∪[\[(][^\[\](),∪]+,[^\[\](),∪]+[\])])*', ans.replace(' ', '').replace('sqrt(', 'sqrt{').replace('}', '')) and 'sqrt' not in ans: out.append('区间写法不对 ' + ans)
        return out
    parts = [ev(z_) for z_ in rx.split(r',(?![^(]*\))', ans)]
    if 'verify' not in q: out.append('缺 verify'); return out
    try: V = eval(q['verify'], {'__builtins__': {}}, NS)
    except Exception as ex: return out + [f'verify 出错 {ex}']
    if kind in ('number', 'expr'):
        if isinstance(V, (list, tuple, set)): V = list(V)[0] if len(V) == 1 else V
        if len(parts) != 1 or not eq(parts[0], V): out.append(f'答案 {ans} ≠ 核对 {V}')
    else:
        V = list(V) if isinstance(V, (list, tuple, set, FiniteSet)) else [V]
        if len(V) != len(parts): out.append(f'个数不对 {ans} / {V}')
        elif kind == 'tuple':
            if not all(eq(A, B) for A, B in zip(parts, V)): out.append(f'答案 {ans} ≠ {V}')
        else:
            left = list(V)
            for A in parts:
                j = next((i for i, B in enumerate(left) if eq(A, B)), None)
                if j is None: out.append(f'{A} 不在 {V}'); break
                left.pop(j)
    return out
def packet(mid):
    f = f'/root/work/pk/{mid}.md'
    return rx.findall(r'^### (\S+#\d+)', open(f).read(), rx.M) if os.path.exists(f) else None
bad = 0
for f in sys.argv[1:]:
    D = json.load(open(f)); mid = D['mid']; err = []
    if os.path.basename(f) != mid + '.json': err.append('文件名和 mid 不一致')
    ids = [nd['id'] for nd in D['nodes']]
    if len(set(ids)) != len(ids): err.append('节点 id 重复')
    stems = set(); nq = 0
    for nd in D['nodes']:
        w_ = f"{nd['id']} {nd.get('t')}"
        if nd.get('of') and nd['of'] not in ids: err.append(w_ + ': of 不存在')
        if nd.get('pid') and not point(nd['pid']): err.append(w_ + ': pid 不存在 ' + nd['pid'])
        if not nd.get('t') or len(nd['t']) > 24: err.append(w_ + ': t 要 1~24 字')
        if not nd.get('teach') or len(nd['teach']) > 420: err.append(w_ + ': teach 缺或太长')
        for f_ in ('teach',):
            if (nd.get(f_) or '').count('$') % 2: err.append(w_ + ': teach $ 不成对')
            if rx.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\t\r]', nd.get(f_) or ''): err.append(w_ + ': teach 有控制字符')
        if rx.search(r'年级|初[一二三]|高[一二三]|小学|初中|高中', (nd.get('t') or '') + (nd.get('teach') or '')): err.append(w_ + ': 不能出现年级字样')
        if len(nd.get('q', [])) < 3: err.append(w_ + ': 小题不足 3 道')
        for i, q_ in enumerate(nd.get('q', [])):
            nq += 1
            if 'ref' in q_:
                pid, qid = q_['ref'].split('/'); pp = point(pid)
                qq = next((z_ for z_ in (pp or {}).get('questions', []) if z_['id'] == qid), None)
                if not qq: err.append(f'{w_} 第{i+1}题: 引用不存在 {q_["ref"]}')
                elif qq['type'] != 'fill': err.append(f'{w_} 第{i+1}题: 引用的不是填空 {q_["ref"]}')
                st = qq and qq['stem']
            else:
                st = q_.get('stem'); err += [f'{w_} 第{i+1}题: {e1}' for e1 in check(q_)]
            if st in stems: err.append(f'{w_} 第{i+1}题: 题目重复')
            stems.add(st)
    pk = packet(mid)
    for k_, v_ in D.get('need', {}).items():
        if not v_ or any(i not in ids for i in v_): err.append(f'need {k_}: 节点不对 {v_}')
        if pk is not None and k_ not in pk: err.append(f'need {k_}: 不在题目清单里')
    if pk is not None:
        miss = [k_ for k_ in pk if k_ not in D.get('need', {})]
        if miss: err.append('need 漏了 ' + ' '.join(miss))
    used = {i for v_ in D.get('need', {}).values() for i in v_}
    par = {nd['id']: nd.get('of') for nd in D['nodes']}
    for i in ids:
        if i not in used and not par[i]: err.append(f'步骤 {i} 没有任何题用到')
    core = [nd['id'] for nd in D['nodes'] if nd.get('core')]
    if not core: err.append('没有 core 步骤')
    print(mid, len(ids), '节点', nq, '小题', '问题', len(err))
    for e1 in err: print('  ', e1)
    bad += len(err)
sys.exit(1 if bad else 0)
