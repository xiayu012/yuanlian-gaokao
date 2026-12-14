#!/usr/bin/env python3
"""真实练习题匹配：从 Ape210K + CMATH 里按 content/rich/<单元>.json 的 match 规则挑题，写 content/real/<单元>.json。

用法（数据集是不可信数据，务必用 -I 运行）：
  python3 -I scripts/real_build.py                       # 用 content/rich 里所有 match 规则
  python3 -I scripts/real_build.py --rules extra.json    # 另加规则文件（{"<pointId>": {match...}} 或 rich 格式），rich 里已有的知识点以 rich 为准
  python3 -I scripts/real_build.py --out /tmp/real/out   # 写到别的目录（测试用）
  python3 -I scripts/real_build.py --dump 30             # 另外随机打印 30 道结果，人工核对

流程：
  1. 只解析一次数据集，建索引（缓存到 /tmp/real/ape_index.pkl，数据文件变了会自动重建）。
     每道题：算式用自写的安全四则解析器（Fraction 精确计算，不 eval）求值，必须等于给出的答案；
     题干必须自足（不引用图表、选项、上一题），没有乱码，长度 12~160 字，只问一个数。
  2. 每条规则（all/any/none 正则、nums、max/min、ops、maxOps、ans）筛出候选题。
  3. 一道题只进一个知识点：规则最具体者胜；同样具体时，取课程顺序靠后的知识点——前提是题里的数
     与那个年级相称（见 fits()），否则取靠前的。
  4. 去重（同文本，或同算式模板+同一组数），每点最多 40 道，优先算式模板多样、难度分散。
  5. 输出到 content/real/<单元>.json 的 "points"，保留文件里 real_tal.py 写的 "challenge"。
"""
import json, os, re, sys, glob, pickle, hashlib, argparse, random
from fractions import Fraction
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
APE_FILES = ['/tmp/ds/ape/train.json', '/tmp/ds/ape/test.json']
CMATH_FILE = '/tmp/ds/cmath2/datasets/cmath_dev.jsonl'
CACHE_DIR = '/tmp/real'
CACHE_VER = 7
CAP = 40

# ---------------------------------------------------------------- safe arithmetic parser
class ParseError(Exception):
    pass

TOK = re.compile(r'\s*(?:(\d+(?:\.\d+)?)|(\*\*|[-+*/^%()]))')

def tokenize(s):
    s = s.replace('（', '(').replace('）', ')').replace('×', '*').replace('÷', '/')
    out, i = [], 0
    while i < len(s):
        if s[i].isspace():
            i += 1
            continue
        m = TOK.match(s, i)
        if not m:
            raise ParseError('bad char %r' % s[i])
        if m.group(1) is not None:
            out.append(('n', m.group(1)))
        else:
            op = m.group(2)
            out.append(('o', '^' if op == '**' else op))
        i = m.end()
    return out

class Parser:
    """expr := term (+|- term)* ; term := power (*|/ power)* ; power := unary (^ power)? ;
    unary := - unary | postfix ; postfix := primary %* ; primary := NUM | NUM(a/b) | (a/b) | ( expr )"""

    def __init__(self, toks):
        self.t, self.i = toks, 0

    def peek(self, k=0):
        j = self.i + k
        return self.t[j] if j < len(self.t) else (None, None)

    def eat(self, kind=None, val=None):
        tk = self.peek()
        if tk[0] is None or (kind and tk[0] != kind) or (val and tk[1] != val):
            raise ParseError('expected %s %s got %s' % (kind, val, tk))
        self.i += 1
        return tk

    def parse(self):
        node = self.expr()
        if self.i != len(self.t):
            raise ParseError('trailing tokens')
        return node

    def expr(self):
        node = self.term()
        while self.peek()[1] in ('+', '-') and self.peek()[0] == 'o':
            op = self.eat()[1]
            node = ('bin', op, node, self.term())
        return node

    def term(self):
        node = self.power()
        while self.peek()[0] == 'o' and self.peek()[1] in ('*', '/'):
            op = self.eat()[1]
            node = ('bin', op, node, self.power())
        return node

    def power(self):
        base = self.unary()
        if self.peek() == ('o', '^'):
            self.eat()
            return ('bin', '^', base, self.power())
        return base

    def unary(self):
        if self.peek() == ('o', '-'):
            self.eat()
            return ('neg', self.unary())
        if self.peek() == ('o', '+'):
            self.eat()
            return self.unary()
        return self.postfix()

    def postfix(self):
        node = self.primary()
        while self.peek() == ('o', '%'):
            self.eat()
            node = ('pct', node)
        return node

    def frac_at(self, k):
        """(a/b) starting at offset k: returns (a,b) strings or None."""
        a, b, c, d, e = (self.peek(k + j) for j in range(5))
        if a == ('o', '(') and b[0] == 'n' and c == ('o', '/') and d[0] == 'n' and e == ('o', ')') \
                and '.' not in b[1] and '.' not in d[1]:
            return b[1], d[1]
        return None

    def primary(self):
        tk = self.peek()
        if tk[0] == 'n':
            self.eat()
            f = self.frac_at(0)
            if f and '.' not in tk[1]:            # mixed number 1(5/6)
                self.i += 5
                return ('mixed', tk[1], f[0], f[1])
            if self.peek()[0] == 'n' or self.peek() == ('o', '('):
                raise ParseError('implicit multiplication')
            return ('num', tk[1])
        if tk == ('o', '('):
            f = self.frac_at(0)
            if f:
                self.i += 5
                return ('frac', f[0], f[1])
            self.eat()
            node = self.expr()
            self.eat('o', ')')
            return ('paren', node)
        raise ParseError('unexpected %s' % (tk,))

def parse_expr(s):
    return Parser(tokenize(s)).parse()

def evaluate(node, fraclits=None):
    k = node[0]
    if k == 'num':
        return Fraction(node[1])
    if k == 'frac':
        if int(node[2]) == 0:
            raise ZeroDivisionError
        return Fraction(int(node[1]), int(node[2]))
    if k == 'mixed':
        return int(node[1]) + Fraction(int(node[2]), int(node[3]))
    if k == 'paren':
        return evaluate(node[1])
    if k == 'neg':
        return -evaluate(node[1])
    if k == 'pct':
        return evaluate(node[1]) / 100
    if k == 'bin':
        a, b = evaluate(node[2]), evaluate(node[3])
        op = node[1]
        if op == '+': return a + b
        if op == '-': return a - b
        if op == '*': return a * b
        if op == '/':
            if b == 0: raise ZeroDivisionError
            return a / b
        if op == '^':
            if b.denominator != 1 or abs(b) > 12 or abs(a) > 10 ** 6:
                raise ParseError('bad power')
            return a ** int(b)
    raise ParseError('node %r' % (k,))

def walk(node):
    yield node
    for c in node[1:]:
        if isinstance(c, tuple):
            yield from walk(c)

def fmt_value(v, prefer=None):
    """Fraction -> answer string: int, finite decimal (<=6 places), or a/b."""
    if v.denominator == 1:
        return str(v.numerator)
    if prefer != 'frac':
        d = v.denominator
        for p in (2, 5):
            while d % p == 0:
                d //= p
        if d == 1:
            s = ('%.6f' % float(v)) if abs(v) < 10 ** 9 else None
            if s is not None:
                s = s.rstrip('0').rstrip('.')
                if Fraction(s) == v:
                    return s
    return '%d/%d' % (v.numerator, v.denominator)

# ---------------------------------------------------------------- text analysis
NUM_RE = re.compile(r'(\d+)\((\d+)/(\d+)\)|\((\d+)/(\d+)\)|(?<![\d.])(\d+)/(\d+)(?![\d.])|(\d+(?:\.\d+)?)(%?)')

def text_numbers(t):
    """[(value Fraction, kind)] kinds: int dec frac pct"""
    out = []
    for m in NUM_RE.finditer(t):
        try:
            if m.group(1):
                if int(m.group(3)) == 0: continue
                out.append((int(m.group(1)) + Fraction(int(m.group(2)), int(m.group(3))), 'frac'))
            elif m.group(4):
                if int(m.group(5)) == 0: continue
                out.append((Fraction(int(m.group(4)), int(m.group(5))), 'frac'))
            elif m.group(6):
                if int(m.group(7)) == 0: continue
                out.append((Fraction(int(m.group(6)), int(m.group(7))), 'frac'))
            else:
                v = Fraction(m.group(8))
                if m.group(9):
                    out.append((v, 'pct'))
                else:
                    out.append((v, 'dec' if '.' in m.group(8) else 'int'))
        except (ValueError, ZeroDivisionError):
            continue
    return out

FIGURE = re.compile(r'如图|下图|上图|图中|看图|图示|右图|左图|见图|附图|图[1-9一二三四]|下表|上表|表中|如表|统计表|统计图|列表如下|如下表|下面的表|图所示|观察图|阴影|涂色|方格图|格子图|示意图')
CHOICEY = re.compile(r'下列|下面[^，。．？]{0,6}(?:哪|中)|以下哪|选项|[ABCD][\.．、]|①|②|③|判断|对的|错的|√|打[√×]|是否|能否|能不能|够不够|对吗|为什么|怎样|如何|哪个|哪种|哪家|哪一|哪些|哪几|谁|比较一下|还是|可能|一定|填[“"]?[>＞<＜=]|[<>＜＞]')
MULTI = re.compile(r'分别|各是|各多少|各有|各要|各需|各[用买种做运]|[（(][1-9一二三][)）]|第[一二三1-9]问|有哪|两种方法|多种方法')
CONTEXT = re.compile(r'上题|这道题|此题|题目中|例题|第\d+题|上面的|根据上|上述|下面的|前面的|同上|照样子|仿照')
BADCH = re.compile(r'[^一-鿿0-9A-Za-z，．。？、：；“”"…《》！,.?!:;()（）/%*=+\-~～°℃π·\s—\'‘’]')
UNIT_TOK = re.compile(r'(?<![A-Za-z])(?:cm|mm|dm|km|kg|ml|mL|m|g|L|t|x|[A-F])(?![A-Za-z])')
INSTR = re.compile(r'[（(][^（）()]{0,20}(?:方程|方法|列式|叙述|解答|综合算式|算式|写出|过程|计算机|用计算器|表示|保留|结果|得数|精确|单位)[^（）()]{0,20}[)）]')
BLANKS = re.compile(r'\(\(\(\)\)/\(\(\)\)\)|\(\(\)\)|\(\s*\)|（\s*）|_{2,}|＿+')
PCT_ASK = re.compile(r'百分之几|百分之多少|百分数|百分率|百分比|(?:出勤|合格|发芽|成活|及格|优秀|命中|增长|出粉|出油|含糖|含盐|含水|出米|正确|达标|中奖|损耗|利润|升学|入学|就业|节约|升值)率(?:是多少|为多少|是几|多少|$|？|\?)')

UNITS = sorted('''平方千米 平方分米 平方厘米 平方毫米 立方分米 立方厘米 立方米 平方米 千米/时 千米/小时 米/秒 米/分 千米 分米 厘米 毫米 米 公顷 公里 千克 公斤 克 吨 毫升 升 元 角 分钟 小时 秒 天 周 年 个月 岁 度 ° ℃ 人 个 只 本 棵 页 辆 张 块 支 次 名 条 箱 袋 盒 件 双 朵 根 头 匹 台 套 份 道 层 瓶 杯 包 筐 篮 桶 枝 颗 粒 段 节 盆 场 组 排 行 列 间 座 架 艘 首 篇 题 位 户 家 所 步 圈 倍 字 分 时 日 斤 两 片 碗 盘 把 顶 部 对 副 捆 车 船 堆 壶 罐 课 局 届 级 号'''.split(), key=len, reverse=True)

def find_unit(t):
    """unit after the last 多少/几 question word (None if none)."""
    best = None
    for m in re.finditer(r'(?<![第百])(多少|几)(?!分之)', t):
        rest = t[m.end():]
        if rest.startswith('钱') or rest.startswith('元钱'):
            best = '元'
            continue
        u = None
        for cand in UNITS:
            if rest.startswith(cand):
                u = cand
                break
        if u == '个月' and len(rest) > 2 and '一' <= rest[2] <= '鿿' and rest[2] not in '后前里内中':
            u = '个'
        if u == '分' and rest[1:2] and rest[1:2] in '之':
            u = None
        best = u
    return best

def render_math_text(t):
    """Ape text -> stem text with KaTeX fractions."""
    t = re.sub(r'(平方|立方)?(千米|分米|厘米|毫米|米)\*\*([23])',
               lambda m: ('平方' if m.group(3) == '2' else '立方') + m.group(2), t)
    t = re.sub(r'(\d+)\((\d+)/(\d+)\)', r'$\1\\frac{\2}{\3}$', t)
    t = re.sub(r'\((\d+)/(\d+)\)', r'$\\frac{\1}{\2}$', t)
    t = re.sub(r'(?<![\d.$])(\d+)/(\d+)(?![\d.])', r'$\\frac{\1}{\2}$', t)
    t = t.replace('*', '×')
    t = re.sub(r'(?<=[\d)])-(?=[\d(])', '−', t)
    t = t.replace('．', '。')
    t = re.sub(r'\$\s*\$', '', t)
    return t

def make_stem(orig, pct_ask):
    """returns stem or None"""
    t = INSTR.sub('', orig).strip()
    t = re.sub(r'\s+', '', t)
    n_bl = len(BLANKS.findall(t))
    if n_bl > 1:
        return None
    if '**' in re.sub(r'(千米|分米|厘米|毫米|米)\*\*[23]', '', t):
        return None
    t = BLANKS.sub('____', t)
    if n_bl == 0:
        unit = '%' if pct_ask else find_unit(t)
        core = t.rstrip('。．.，,；;：:')
        ends_q = core.endswith(('？', '?'))
        core = core.rstrip('？?')
        if ends_q or re.search(r'(多少|几)[^，。．？]{0,8}$', core):
            core += '？'
        else:
            core += '。'
        t = core + '____' + (unit or '')
    else:
        if pct_ask and not re.search(r'____%', t):
            return None            # percent asked but blank not marked as % -> ambiguous
    return render_math_text(t)

def clean_ok(t):
    if not (12 <= len(t) <= 160):
        return False
    if BADCH.search(t):
        return False
    if re.search(r'[A-Za-z]', UNIT_TOK.sub('', t)):
        return False
    if t.count('(') != t.count(')') or t.count('（') != t.count('）'):
        return False
    if re.search(r'[□△○☆★?？]{2,}|\.\.|，，|。。|．．|……', t):
        return False
    if FIGURE.search(t) or CHOICEY.search(t) or MULTI.search(t) or CONTEXT.search(t):
        return False
    if re.search(r'[□△○☆★◇■●▲xX]', t):
        return False
    if re.search(r'大约|约[是为有用多需要]|约\d|估计|估算|估一估|大概|近似|四舍五入|保留', t):
        return False                        # estimation: the exact equation is not the expected answer
    if t.count('？') + t.count('?') > 1:
        return False
    clauses = [c for c in re.split(r'[，。．？；,.?;！!]', t) if re.search(r'多少|几(?!乎|何)', c)]
    if len(clauses) > 1:
        return False
    if BLANKS.search(t) and any(not BLANKS.search(c) for c in clauses):
        return False
    return True

# ---------------------------------------------------------------- equation -> explain
COMMON_CONST = {Fraction(c) for c in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '12', '24', '30', '31', '60', '100', '180', '360', '365', '366', '1000', '10000', '3600', '3.14', '0.5', '1000000']}

PREC = {'+': 1, '-': 1, '*': 2, '/': 2, '^': 3}

def render_eq(node, latex, fraclit):
    """precedence-aware rendering (redundant parentheses of the source equation are dropped)"""
    return _rend(node, latex, fraclit)[0]

def _rend(node, latex, fraclit):
    k = node[0]
    div = '\\div ' if latex else '÷'
    if k == 'num':
        return node[1], 9
    if k == 'frac':
        if fraclit:
            return ('\\frac{%s}{%s}' % (node[1], node[2]) if latex else '%s/%s' % (node[1], node[2])), 9
        return '%s%s%s' % (node[1], div, node[2]), 2
    if k == 'mixed':
        if fraclit:
            return ('%s\\frac{%s}{%s}' % node[1:] if latex else '%s又%s/%s' % node[1:]), 9
        return '%s+%s%s%s' % (node[1], node[2], div, node[3]), 1
    if k == 'paren':
        return _rend(node[1], latex, fraclit)
    if k == 'neg':
        s, p = _rend(node[1], latex, fraclit)
        return '-' + (s if p >= 2 else '(' + s + ')'), 2
    if k == 'pct':
        s, p = _rend(node[1], latex, fraclit)
        return (s if p >= 9 else '(' + s + ')') + ('\\%' if latex else '%'), 9
    op = node[1]
    pr = PREC[op]
    a, pa = _rend(node[2], latex, fraclit)
    b, pb = _rend(node[3], latex, fraclit)
    if pa < pr or (op == '^' and pa <= pr):
        a = '(' + a + ')'
    if pb < pr or (pb == pr and op in '-/') or (op in '+*' and pb == pr and False):
        b = '(' + b + ')'
    if op == '^':
        return ('%s^{%s}' % (a, b) if latex else '%s^%s' % (a, b)), 3
    sym = {'+': '+', '-': '-' if latex else '−', '*': '\\times ' if latex else '×', '/': div}[op]
    return a + sym + b, pr

def tex_value(s):
    m = re.fullmatch(r'(-?)(\d+)/(\d+)', s)
    if m:
        return '%s\\frac{%s}{%s}' % m.groups()
    return s

def build_explain(node, fraclit, ans_str, pct_ask, value):
    has_frac = any(n[0] in ('frac', 'mixed') and fraclit for n in walk(node)) or any(n[0] == 'bin' and n[1] == '^' for n in walk(node))
    vstr = fmt_value(value, 'frac' if '/' in ans_str and not pct_ask else None)
    if has_frac or '/' in vstr:
        body = render_eq(node, True, fraclit) + '=' + tex_value(vstr)
        if pct_ask:
            body += '=' + ans_str + '\\%'
        return '列式：$' + body + '$'
    body = render_eq(node, False, fraclit) + '=' + vstr
    if pct_ask:
        body += '=' + ans_str + '%'
    return '列式：' + body

def eq_template(node, fraclit):
    k = node[0]
    if k == 'num':
        return 'n'
    if k in ('frac', 'mixed'):
        return 'f' if fraclit else '(n/n)'
    if k == 'paren':
        return '(' + eq_template(node[1], fraclit) + ')'
    if k == 'neg':
        return '-' + eq_template(node[1], fraclit)
    if k == 'pct':
        return eq_template(node[1], fraclit) + '%'
    return eq_template(node[2], fraclit) + node[1] + eq_template(node[3], fraclit)

def eq_stats(node, fraclit):
    ops, nums = [], []
    for n in walk(node):
        if n[0] == 'bin':
            ops.append(n[1])
        elif n[0] == 'neg':
            ops.append('-')
        elif n[0] == 'num':
            nums.append(Fraction(n[1]))
        elif n[0] in ('frac', 'mixed'):
            if fraclit:
                nums.append(evaluate(n))
            else:
                ops.append('/')
                nums.extend([Fraction(int(n[-2])), Fraction(int(n[-1]))] if n[0] == 'frac' else [evaluate(n)])
    return ops, nums

CONV = {Fraction(c) for c in ['10', '100', '1000', '10000', '60', '3600', '0.1', '0.01', '0.001']}

def unit_mismatch(orig, eqnums):
    """question asks e.g. 多少米 but the text only gives 千米 and the equation never converts"""
    u = find_unit(orig)
    if u not in ('米', '克', '升'):
        return False
    stated = re.findall(r'(千|公|分|厘|毫|平方|立方)?' + u, orig)[:-1]   # mentions before the asked one
    if not stated or any(not p for p in stated) or any(p in ('平方', '立方') for p in stated):
        return False
    return not any(v in CONV for v in eqnums)

def analyse(orig, eq_rhs, ans_raw, node=None):
    """Common analysis for an Ape/CMATH problem. Returns dict or None (dropped)."""
    if not clean_ok(orig):
        return None
    try:
        if node is None:
            node = parse_expr(eq_rhs)
        value = evaluate(node)
        ans_node = parse_expr(ans_raw)
        ans_val = evaluate(ans_node)
    except (ParseError, ZeroDivisionError, ValueError, OverflowError, RecursionError):
        return None
    if value != ans_val:
        return None
    # fraction literals in the equation are fractions only if the text writes fractions
    fraclit = bool(re.search(r'\d/\d', orig))
    ops, eqnums = eq_stats(node, fraclit)
    if not ops:
        return None
    tnums = text_numbers(orig)
    tvals = {v for v, _ in tnums}
    tvals_pct = {v / 100 for v, k in tnums if k == 'pct'}
    for v in eqnums:
        if v not in tvals and v not in COMMON_CONST and v not in tvals_pct:
            return None                     # equation uses a number the text never gives
    pct_text = bool(PCT_ASK.search(orig)) or re.search(r'\)%|）%', orig) is not None
    if ans_raw.strip().endswith('%') and not pct_text:
        return None                         # answer is a percent but the question never asks for one
    pct_ask = pct_text
    if re.search(r'几成|几折|[：:]\s*[(（]?\s*[)）]?$', orig):
        return None
    if pct_ask:
        shown = value * 100
        ans_str = fmt_value(shown)
        if '/' in ans_str or len(ans_str.split('.')[-1]) > 2 and '.' in ans_str:
            return None
    else:
        frac_ask = bool(re.search(r'几分之几', orig)) or '((())/(()))' in orig or ans_raw.strip().startswith('(') or re.fullmatch(r'\d+\(\d+/\d+\)', ans_raw.strip()) is not None
        ans_str = fmt_value(value, 'frac' if frac_ask else None)
        if '.' in ans_str and len(ans_str.split('.')[1]) > 4:
            return None
    if unit_mismatch(orig, eqnums):
        return None
    stem = make_stem(orig, pct_ask)
    if not stem:
        return None
    ansnum = Fraction(ans_str)
    nops = len(ops)
    return {
        'text': orig,
        'stem': stem,
        'answer': ans_str,
        'ansval': ansnum,
        'kinds': sorted({k for _, k in tnums}),
        'tmax': float(max((abs(v) for v, _ in tnums), default=0)),
        'tmin': float(min((abs(v) for v, _ in tnums), default=0)),
        'ops': ''.join(sorted(set(ops))),
        'nops': nops,
        'template': eq_template(node, fraclit),
        'numkey': tuple(sorted(str(v) for v in eqnums)),
        'explain': build_explain(node, fraclit, ans_str, pct_ask, value),
        'difficulty': 1 if nops <= 1 else (2 if nops <= 3 else 3),
        'quality': quality(orig, stem, tnums, eqnums),
        'lextext': orig + (' %' if pct_ask else '') + (' 1/2' if '/' in ans_str else '') + (' 0.5' if '.' in ans_str else ''),
    }

def quality(orig, stem, tnums, eqnums):
    q = 0.0
    tv = Counter(v for v, _ in tnums)
    used = sum(1 for v in tv if v in set(eqnums))
    q += 1.0 if used == len(tv) else -0.5 * (len(tv) - used)
    if stem.endswith('____'):
        q -= 0.3
    if 20 <= len(orig) <= 90:
        q += 0.5
    if '。' in stem[:-6] and stem.count('。') > 2:
        q -= 0.2
    return q

# ---------------------------------------------------------------- CMATH: recover an equation by search
def cmath_equation(text, golden):
    nums = []
    for m in re.finditer(r'(?<![\d.])(\d+(?:\.\d+)?)(%?)', text):
        nums.append(m.group(1) + m.group(2))
    if not 1 <= len(nums) <= 4 or re.search(r'\d/\d', text):
        return None
    try:
        target = evaluate(parse_expr(golden))
    except Exception:
        return None
    found = {}

    def leaves(ns):
        return [(Fraction(s.rstrip('%')) / (100 if s.endswith('%') else 1), s) for s in ns]

    def combos(items):
        if len(items) == 1:
            yield items[0]
            return
        for i in range(len(items)):
            for j in range(len(items)):
                if i == j:
                    continue
                rest = [items[k] for k in range(len(items)) if k not in (i, j)]
                (va, sa, pa), (vb, sb, pb) = items[i], items[j]
                cands = []
                if i < j:
                    cands.append((va + vb, '%s+%s' % (sa, sb), 1))
                    cands.append((va * vb, '%s*%s' % (wrap(sa, pa, 2), wrap(sb, pb, 2)), 2))
                cands.append((va - vb, '%s-%s' % (sa, wrap(sb, pb, 1)), 1))
                if vb != 0:
                    cands.append((va / vb, '%s/%s' % (wrap(sa, pa, 2), wrap(sb, pb, 3)), 2))
                for c in cands:
                    yield from combos(rest + [c])

    def wrap(s, prec, need):
        return '(' + s + ')' if prec < need else s

    base = [(v, s, 9) for v, s in leaves(nums)]
    for extra in ([], [(Fraction(1), '1', 9)]):
        for v, s, p in combos(base + extra):
            if v == target:
                found.setdefault(s, None)
        if found:
            break
    if not found:
        return None
    # prefer the simplest; skip if the candidates disagree on the operator set (ambiguous)
    cands = sorted(found, key=lambda s: (len(re.findall(r'[-+*/]', s)), s.count('('), s))
    opsets = {frozenset(re.findall(r'[-+*/]', s)) for s in cands if len(re.findall(r'[-+*/]', s)) == len(re.findall(r'[-+*/]', cands[0]))}
    if len(opsets) > 1:
        return None
    return cands[0]

# ---------------------------------------------------------------- index
def file_sig(paths):
    h = hashlib.sha1()
    for p in paths:
        st = os.stat(p)
        h.update(('%s:%d:%d;' % (p, st.st_size, int(st.st_mtime))).encode())
    h.update(('v%d' % CACHE_VER).encode())
    h.update(open(os.path.abspath(__file__), 'rb').read())
    return h.hexdigest()

def norm_text_key(t):
    return re.sub(r'[\W_]+', '', t)

def build_index(quiet=False):
    paths = [p for p in APE_FILES + [CMATH_FILE] if os.path.exists(p)]
    sig = file_sig(paths)
    cache = os.path.join(CACHE_DIR, 'ape_index.pkl')
    if os.path.exists(cache):
        try:
            with open(cache, 'rb') as f:
                d = pickle.load(f)
            if d.get('sig') == sig:
                return d['items']
        except Exception:
            pass
    items, seen = [], set()
    stats = Counter()
    for p in APE_FILES:
        if not os.path.exists(p):
            continue
        with open(p, encoding='utf-8') as f:
            for line in f:
                stats['ape_total'] += 1
                try:
                    r = json.loads(line)
                    t, eq, ans = str(r['original_text']).strip(), str(r['equation']).strip(), str(r['ans']).strip()
                except Exception:
                    continue
                if not eq.startswith('x=') or 'x' in eq[2:] or ':' in eq:
                    continue
                a = analyse(t, eq[2:], ans)
                if not a:
                    continue
                k = norm_text_key(t)
                if k in seen:
                    continue
                seen.add(k)
                a['src'] = 'ape'
                a['ref'] = 'ape:%s' % r.get('id')
                items.append(a)
                stats['ape_kept'] += 1
    if os.path.exists(CMATH_FILE):
        with open(CMATH_FILE, encoding='utf-8') as f:
            for i, line in enumerate(f):
                stats['cmath_total'] += 1
                try:
                    r = json.loads(line)
                    t, g, grade = str(r['input']).strip(), str(r['golden']).strip(), int(r['grade'])
                except Exception:
                    continue
                k = norm_text_key(t)
                if k in seen:
                    continue
                eq = cmath_equation(t, g)
                if not eq:
                    continue
                a = analyse(t, eq, g)
                if not a:
                    continue
                seen.add(k)
                a['src'] = 'cmath'
                a['ref'] = 'cmath:dev:%d' % i
                a['grade'] = grade
                items.append(a)
                stats['cmath_kept'] += 1
    os.makedirs(CACHE_DIR, exist_ok=True)
    with open(cache, 'wb') as f:
        pickle.dump({'sig': sig, 'items': items}, f)
    if not quiet:
        print('index:', dict(stats))
    return items

# ---------------------------------------------------------------- rules
KIND_ALLOWED = {'int': {'int'}, 'dec': {'int', 'dec', 'pct'}, 'frac': {'int', 'frac'}, 'any': {'int', 'dec', 'frac', 'pct'}}

def ans_ok(kind, v):
    if kind in (None, 'any'):
        return True
    if v < 0:
        return False
    if kind == 'int':
        return v.denominator == 1 and v > 0
    if kind == 'dec':
        d = v.denominator
        for p in (2, 5):
            while d % p == 0:
                d //= p
        return d == 1
    if kind == 'frac':
        return True
    return True

def compile_rule(r):
    def rx(lst):
        if lst is None:
            return []
        if isinstance(lst, str):
            lst = [lst]
        return [re.compile(x) for x in lst]
    c = dict(r)
    c['_all'], c['_any'], c['_none'] = rx(r.get('all')), rx(r.get('any')), rx(r.get('none'))
    return c

def specificity(r):
    s = 3 * len(r['_all']) + (2 if r['_any'] else 0) + 0.25 * len(r['_none'])
    if r.get('nums', 'any') != 'any': s += 1
    if 'max' in r: s += 1
    if 'min' in r: s += 1
    if r.get('ops'): s += 1 + 0.5 * max(0, 4 - len(set(r['ops']) & set('+-*/^')))
    if 'maxOps' in r: s += 1
    if r.get('ans', 'any') != 'any': s += 0.5
    return s

# Concepts and the unit where the curriculum (人教版) first teaches them. A problem that uses a concept
# from a later unit is out of syllabus for an earlier point and is not matched there.
LEXICON = [
    (r'(?<!巧)克(?!力)|千克|公斤', 'g2bu08'),
    (r'倍', 'g3au05'),
    (r'余数', 'g2bu06'),
    (r'秒', 'g3au01'),
    (r'毫米|分米|千米|公里|吨', 'g3au03'),
    (r'周长', 'g3au07'),
    (r'\d/\d|分之', 'g3au08'),
    (r'面积|平方(?:米|分米|厘米)', 'g3bu05'),
    (r'\d\.\d', 'g3bu07'),
    (r'亿|\d{6,}', 'g4au01'),
    (r'公顷|平方千米', 'g4au02'),
    (r'\d+(?:度|°)|角度|度数|多少度|几度|多少°|夹角|时针[与和]分针|分针[与和]时针', 'g4au03'),
    (r'既[^，。．]{0,8}又|都参加|都喜欢|都会|都订|两种都|两项都|都不', 'g3au09'),
    (r'等边|等腰|三角形[^，。．]{0,10}角|内角', 'g4bu05'),
    (r'速度|时速|每小时行|千米/时|千米/小时|米/分|米/秒|千米/秒|相遇|相向|追上|追及', 'g4au04'),
    (r'平均数|平均成绩|平均身高|平均体重|平均年龄|平均分(?!给|成|到)|平均速度', 'g4bu08'),
    (r'鸡兔|鸡和兔|兔和鸡', 'g4bu09'),
    (r'方程|未知数', 'g5au05'),
    (r'(?:平行四边形|三角形|梯形)[^，。．？]{0,12}面积|面积[^，。．？]{0,12}(?:平行四边形|三角形|梯形)', 'g5au06'),
    (r'质数|合数|因数|公倍数|公因数|约数', 'g5bu02'),
    (r'体积|容积|表面积|棱长|立方|长方体|正方体|(?<![上提])升(?![高旗级起入学])', 'g5bu03'),
    (r'倒数|工程|合作|合做|合修|单独做', 'g6au03'),
    (r'\d+[：:∶]\d+|比是|比为|按比|比值', 'g6au04'),
    (r'半径|直径|π|3\.14|圆的|圆形|圆周|扇形', 'g6au05'),
    (r'%|百分|浓度|含盐|含糖|盐水|糖水', 'g6au06'),
    (r'零下|负数|(?<![\d)])-\d', 'g6bu01'),
    (r'打.{0,2}折|[一二三四五六七八九]折|折扣|利息|利率|税|[一二三四五六七八九]成', 'g6bu02'),
    (r'圆柱|圆锥', 'g6bu03'),
    (r'比例', 'g6bu04'),
]

OPND = re.compile(r'列式：\$?\s*(.+?)\s*(÷|\\div|×|\\times)\s*(.+?)\s*=')

def opnd_kind(x):
    if '%' in x:
        return 'pct'
    if re.fullmatch(r'\\frac\{\d+\}\{1\}', x.strip()):
        return 'int'
    if 'frac' in x or '/' in x:
        return 'frac'
    return 'dec' if '.' in x else 'int'

# titles that say exactly which operand is which kind: (op, rule over the two operand kinds)
STRICT = [
    ('除数是整数', '/', lambda a, b: a == 'dec' and b == 'int'),
    ('一个数除以小数', '/', lambda a, b: b == 'dec'),
    ('小数乘整数', '*', lambda a, b: {a, b} == {'dec', 'int'}),
    ('小数乘小数', '*', lambda a, b: a == 'dec' and b == 'dec'),
    ('分数乘整数', '*', lambda a, b: {a, b} == {'frac', 'int'}),
    ('分数乘分数', '*', lambda a, b: a == 'frac' and b == 'frac'),
]

def strict_ok(title, it):
    for key, op, ok in STRICT:
        if key in title:
            if it['nops'] != 1 or it['ops'] != op:
                return False
            m = OPND.search(it['explain'])
            if not m:
                return False
            return ok(opnd_kind(m.group(1)), opnd_kind(m.group(3)))
    return True

def title_ok(title, it):
    """the problem must actually use what the point's title is about"""
    if not strict_ok(title, it):
        return False
    ops = it['ops']
    kinds = it['kinds']
    if '小数' in title and '分数' not in title and 'dec' not in kinds and '.' not in it['answer']:
        return False
    if '分数' in title and '小数' not in title and 'frac' not in kinds and '分之' not in it['text'] and '/' not in it['answer']:
        return False
    if '百分' in title and 'pct' not in kinds and '百分' not in it['text']:
        return False
    mul = '乘' in title
    div = '除' in title or '商' in title
    if mul and not div and '*' not in ops and '^' not in ops:
        return False
    if div and not mul and '/' not in ops:
        return False
    sub = '减' in title
    if '加' in title and not sub and not mul and not div and '+' not in ops:
        return False
    if sub and '加' not in title and not mul and not div and '-' not in ops:
        return False
    return True

# largest answer that is still in range for the term (numbers taught so far)
ANS_MAX = {'g1a': 20, 'g1b': 100, 'g2a': 100, 'g2b': 10000, 'g3a': 10000, 'g3b': 100000}

def point_terms(title, keywords):
    """2~6 character terms from a point's title and keywords, minus generic words"""
    generic = {'解决问题', '认识', '计算', '应用', '问题', '方法', '简便', '口算', '笔算', '规律', '意义', '性质',
               '实际问题', '概念', '综合', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '上册', '下册',
               '初一', '初二', '初三', '七年级', '八年级', '九年级', '数学广角', '解法', '求法', '变式', '判定', '图象', '计算方法'}
    terms = set()
    for chunk in re.split(r'[\s,，、：:（）()；;/“”"·与和及的]+', title + ' ' + ' '.join(keywords)):
        chunk = re.sub(r'[0-9A-Za-z~=＝+×÷\-\.]+', '', chunk)
        if 2 <= len(chunk) <= 6 and chunk not in generic:
            terms.add(chunk)
    return sorted(terms)

KBIT = {'int': 1, 'dec': 2, 'frac': 4, 'pct': 8}
OBIT = {'+': 1, '-': 2, '*': 4, '/': 8, '^': 16}

def match_all(items, rules, grade_of, seq_of=None, titles=None, terms=None):
    """vectorised numeric prefilter, then regexes on the survivors. -> {item index: [pointIds]}"""
    import numpy as np
    n = len(items)
    kinds = np.array([sum(KBIT[k] for k in it['kinds']) for it in items], dtype=np.int64)
    tmax = np.array([it['tmax'] for it in items])
    tmin = np.array([it['tmin'] for it in items])
    opsm = np.array([sum(OBIT.get(o, 32) for o in it['ops']) for it in items], dtype=np.int64)
    nops = np.array([it['nops'] for it in items])
    a_int = np.array([ans_ok('int', it['ansval']) for it in items])
    a_dec = np.array([ans_ok('dec', it['ansval']) for it in items])
    a_nn = np.array([it['ansval'] >= 0 for it in items])
    cm = np.array([it['src'] == 'cmath' for it in items])
    cgrade = np.array([it.get('grade', 0) for it in items])
    ansv = np.array([float(it['ansval']) for it in items])
    out = defaultdict(list)
    lex = []
    if seq_of:
        for pat, unit in LEXICON:
            rx = re.compile(pat)
            lex.append((seq_of[unit], np.array([bool(rx.search(it['lextext'])) for it in items])))
    for pid, r in rules.items():
        allowed = sum(KBIT[k] for k in KIND_ALLOWED.get(r.get('nums', 'any'), KIND_ALLOWED['any']))
        m = (kinds & ~allowed) == 0
        if 'max' in r: m &= tmax <= r['max']
        if 'min' in r: m &= (tmin >= r['min']) | (kinds == 0)
        if r.get('ops'):
            ob = sum(OBIT.get(o, 0) for o in set(r['ops']))
            m &= (opsm & ~ob) == 0
        if 'maxOps' in r: m &= nops <= r['maxOps']
        a = r.get('ans', 'any')
        if a == 'int': m &= a_int
        elif a == 'dec': m &= a_dec
        elif a == 'frac': m &= a_nn
        g = grade_of[pid]
        m &= ~cm | (np.abs(cgrade - g) <= 2)
        gt = pid[:3] + ('a' if pid[3] == 'a' else 'b')
        if gt in ANS_MAX:
            m &= ansv <= ANS_MAX[gt]
        if seq_of:
            useq = seq_of[pid[:6]]
            for lseq, hit in lex:
                if lseq > useq:
                    m &= ~hit
        for i in np.nonzero(m)[0]:
            t = items[i]['text']
            if all(x.search(t) for x in r['_all']) and (not r['_any'] or any(x.search(t) for x in r['_any'])) \
                    and not any(x.search(t) for x in r['_none']) \
                    and (titles is None or title_ok(titles[pid], items[i])) \
                    and (g < 7 or not terms or any(w in t for w in terms[pid])):
                out[int(i)].append(pid)
    return out

def rule_matches(r, it, grade):
    allowed = KIND_ALLOWED.get(r.get('nums', 'any'), KIND_ALLOWED['any'])
    for k in it['kinds']:
        if k not in allowed:
            return False
    if 'max' in r and it['tmax'] > r['max']:
        return False
    if 'min' in r and it['kinds'] and it['tmin'] < r['min']:
        return False
    ops = r.get('ops')
    if ops:
        for o in it['ops']:
            if o not in ops:
                return False
    if 'maxOps' in r and it['nops'] > r['maxOps']:
        return False
    if not ans_ok(r.get('ans'), it['ansval']):
        return False
    if it['src'] == 'cmath' and abs(it['grade'] - grade) > 2:
        return False
    t = it['text']
    for x in r['_all']:
        if not x.search(t):
            return False
    if r['_any'] and not any(x.search(t) for x in r['_any']):
        return False
    for x in r['_none']:
        if x.search(t):
            return False
    return True

# smallest "largest number" that still makes a problem appropriate for a grade (tie-break only)
GRADE_FLOOR = {1: 0, 2: 10, 3: 10, 4: 100, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0}

def fits(it, grade, rule):
    if grade >= 5 and grade <= 6 and rule.get('nums') in ('dec', 'frac'):
        return any(k != 'int' for k in it['kinds']) or it['tmax'] >= 100
    return it['tmax'] >= GRADE_FLOOR.get(grade, 0)

def load_rules(extra_files, only_extra=False):
    sk = json.load(open(os.path.join(CONTENT, 'skeleton.json'), encoding='utf-8'))
    order, unit_of, grade_of, titles, terms, tterms = {}, {}, {}, {}, {}, {}
    n = 0
    for u in sk:
        up = os.path.join(CONTENT, 'units', u['id'] + '.json')
        if not os.path.exists(up):
            continue
        for p in json.load(open(up, encoding='utf-8'))['points']:
            order[p['id']] = n
            n += 1
            unit_of[p['id']] = u['id']
            grade_of[p['id']] = int(u['grade'])
            titles[p['id']] = p['title']
            terms[p['id']] = point_terms(p['title'], p.get('keywords') or [])
            tterms[p['id']] = point_terms(p['title'], [])
    rules = {}
    if not only_extra:
        for f in sorted(glob.glob(os.path.join(CONTENT, 'rich', '*.json'))):
            try:
                d = json.load(open(f, encoding='utf-8'))
            except Exception as e:
                print('WARN cannot read %s: %s' % (f, e))
                continue
            for pid, p in (d.get('points') or {}).items():
                m = p.get('match') if isinstance(p, dict) else None
                if m and pid in order and grade_of[pid] <= 9:
                    rules[pid] = m
    for ef in extra_files:
        d = json.load(open(ef, encoding='utf-8'))
        if 'points' in d and isinstance(d['points'], dict):
            d = {k: v.get('match') for k, v in d['points'].items() if isinstance(v, dict)}
        for pid, m in d.items():
            if pid.startswith('_') or not m or pid not in order:
                continue
            if pid not in rules:
                rules[pid] = m
    comp = {}
    for pid, m in rules.items():
        try:
            comp[pid] = compile_rule(m)
        except re.error as e:
            print('WARN bad regex in %s: %s' % (pid, e))
    return comp, order, unit_of, grade_of, titles, terms, tterms

# ---------------------------------------------------------------- selection
def stable_hash(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)

def select(cands, cap=CAP):
    """greedy: fewest already-picked of same template, then difficulty balance, then quality"""
    by_key, out = {}, []
    for it in cands:                                   # dedupe same numbers + template
        k = (it['template'], it['numkey'])
        if k not in by_key or it['quality'] > by_key[k]['quality']:
            by_key[k] = it
    pool = sorted(by_key.values(), key=lambda it: (-it['quality'], stable_hash(it['ref'])))
    tcount, dcount = Counter(), Counter()
    avail_d = sorted({it['difficulty'] for it in pool})
    while pool and len(out) < cap:
        best, bi = None, -1
        for i, it in enumerate(pool):
            key = (-min(it.get('rel', 0), 1), tcount[it['template']], dcount[it['difficulty']], -it['quality'], stable_hash(it['ref']))
            if best is None or key < best:
                best, bi = key, i
        it = pool.pop(bi)
        out.append(it)
        tcount[it['template']] += 1
        dcount[it['difficulty']] += 1
    out.sort(key=lambda it: (it['difficulty'], stable_hash(it['ref'])))
    return out

def run(args):
    items = build_index(args.quiet)
    rules, order, unit_of, grade_of, titles, terms, tterms = load_rules(args.rules, args.only_rules)
    if args.units:
        pre = tuple(args.units.split(','))
        rules = {k: v for k, v in rules.items() if k.startswith(pre)}
    spec = {pid: specificity(r) for pid, r in rules.items()}
    sk = json.load(open(os.path.join(CONTENT, 'skeleton.json'), encoding='utf-8'))
    seq_of = {u['id']: i for i, u in enumerate(sk)}
    matches = match_all(items, rules, grade_of, seq_of, titles, tterms)
    assign = defaultdict(list)
    for idx, ms in matches.items():
        it = items[idx]
        top = max(spec[p] for p in ms)
        best = sorted([p for p in ms if abs(spec[p] - top) < 1e-9], key=lambda p: order[p])
        choice = best[0]
        for p in reversed(best[1:]):                 # later point wins a tie if numbers fit
            if fits(it, grade_of[p], rules[p]):
                choice = p
                break
        it = dict(it)
        it['rel'] = sum(1 for w in terms[choice] if w in it['text'])
        assign[choice].append(it)
    out_dir = args.out or os.path.join(CONTENT, 'real')
    os.makedirs(out_dir, exist_ok=True)
    per_unit = defaultdict(dict)
    for pid in sorted(rules, key=lambda p: order[p]):
        sel = select(assign.get(pid, []))
        per_unit[unit_of[pid]][pid] = sel
    totals = Counter()
    grade_tot = defaultdict(Counter)
    lines = []
    all_selected = []
    for unit in sorted(per_unit, key=lambda u: min(order[p] for p in per_unit[u])):
        path = os.path.join(out_dir, unit + '.json')
        old = {}
        if os.path.exists(path):
            try:
                old = json.load(open(path, encoding='utf-8'))
            except Exception:
                old = {}
        pts, n = {}, 0
        for pid, sel in per_unit[unit].items():
            qs = []
            for it in sel:
                n += 1
                qs.append({'id': 'a%d' % n, 'type': 'fill', 'stem': it['stem'], 'answer': it['answer'],
                           'answerKind': 'number', 'difficulty': it['difficulty'], 'src': '练习题库',
                           'explain': it['explain'], 'ref': it['ref']})
                all_selected.append((pid, titles[pid], qs[-1], it))
                totals[it['src']] += 1
                grade_tot[grade_of[pid]][it['src']] += 1
            if qs:
                pts[pid] = qs
        doc = {'unit': unit, 'points': pts}
        if old.get('challenge'):
            doc['challenge'] = old['challenge']
        if pts or old:
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(doc, f, ensure_ascii=False, indent=1)
                f.write('\n')
        lines.append('%s  %s' % (unit, '  '.join('%s:%d' % (p[-3:], len(v)) for p, v in per_unit[unit].items())))
    write_sources(out_dir)
    if not args.quiet:
        print('\n'.join(lines))
        for g in sorted(grade_tot):
            print('grade %d: ape=%d cmath=%d' % (g, grade_tot[g]['ape'], grade_tot[g]['cmath']))
        print('TOTAL: points with rules=%d, problems ape=%d cmath=%d, points with 0 matches=%d' % (
            len(rules), totals['ape'], totals['cmath'], sum(1 for u in per_unit.values() for v in u.values() if not v)))
    if args.dump:
        rnd = random.Random(args.seed)
        for pid, title, q, it in rnd.sample(all_selected, min(args.dump, len(all_selected))):
            print('---', pid, title)
            print('  原题:', it['text'])
            print('  stem:', q['stem'])
            print('  答案:', q['answer'], '|', q['explain'], '| d=%d' % q['difficulty'], q['ref'])

SOURCES = """# 真实练习题来源

`content/real/*.json` 由 `scripts/real_build.py`（练习题，"points"）和 `scripts/real_tal.py`（挑战题，"challenge"）生成，不要手改；重新生成：

```
python3 -I scripts/real_build.py && python3 -I scripts/real_tal.py && python3 scripts/validate_real.py
```

| 数据集 | 内容 | 链接 | 许可 | 用法 |
|---|---|---|---|---|
| Ape210K | 约 21 万道小学数学应用题（题目、算式、答案），来自国内 K-12 作业平台 | https://github.com/Chenny0808/ape210k | 仓库公开发布供研究使用（见仓库说明） | 按知识点规则挑题，算式用精确分数重算核对答案，改写成填空题（src：练习题库） |
| CMATH | 600 道小学 1~6 年级数学应用题（dev 集） | https://github.com/XiaoMi/cmath | CC BY 4.0 | 同上；没有算式的题用题中数字搜索出唯一算式再核对 |
| TAL-SCQ5K-CN | 5000 道竞赛/测评单选题（小学到高中，带出处） | https://github.com/math-eval/TAL-SCQ5K | MIT | 按年级+知识点路径+关键词映射到知识点，作为挑战题（src：原出处） |

署名：CMATH © Xiaomi（CC BY 4.0，https://creativecommons.org/licenses/by/4.0/ ）；TAL-SCQ5K © TAL Education Group（MIT）。
题干只做了格式改写（分数写成 KaTeX、补填空横线和单位、去掉“用方程解”等作答要求），讲解（explain）是按算式重新生成的。
"""

def write_sources(out_dir):
    with open(os.path.join(out_dir, 'SOURCES.md'), 'w', encoding='utf-8') as f:
        f.write(SOURCES)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--rules', action='append', default=[], help='extra rules JSON (rich rules win)')
    ap.add_argument('--only-rules', action='store_true', help='use only --rules files, ignore content/rich')
    ap.add_argument('--out', help='output dir (default content/real)')
    ap.add_argument('--units', help='comma-separated unit/point id prefixes to build')
    ap.add_argument('--dump', type=int, default=0, help='print N random selected problems for hand-checking')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--quiet', action='store_true')
    run(ap.parse_args())

if __name__ == '__main__':
    sys.setrecursionlimit(5000)
    main()
