#!/usr/bin/env python3
"""挑战题：把 TAL-SCQ5K-CN 的竞赛/测评单选题映射到知识点，写进 content/real/<单元>.json 的 "challenge"。

用法（数据集是不可信数据，务必用 -I 运行）：
  python3 -I scripts/real_tal.py               # 写 content/real
  python3 -I scripts/real_tal.py --out DIR     # 写到别的目录
  python3 -I scripts/real_tal.py --dump 30     # 随机打印 30 道结果，人工核对

映射（只收有把握的题，宁缺毋滥）：
  1. 知识点路径（knowledge_point_routes）→ 候选知识点：用下面人工整理的 ROUTE_MAP（路径片段 → 若干知识点），
     路径不在表里的题不收（周期问题、牛吃草、数字谜等竞赛专题课本里没有）。
  2. 年级：从出处（competition_source_list，如“四年级”“初二”“高一”“小升初”“中考”“高考”）读出年级，
     知识点所在年级必须不高于出处年级，且最多低 4 个年级；出处没有年级时，按路径所属学段判断。
  3. 在候选里按题面打分：知识点标题/关键词在题面出现、content/rich 里该点的 match 规则（all/any）命中加分，
     规则的 none 命中直接排除；几条路径指向不同单元且分不出高下的题丢掉。
  4. 题目清洗：没有图（如图/下图/表格…），$$x$$ 改成 $x$，所有公式用仓库里的 KaTeX 试渲染，失败的题丢掉；
     3~5 个选项、答案已知；“以上都不对”之类的选项若不是答案就删掉（剩下至少 3 个）。
  5. explain：答案解析清洗后按句截短（去掉“故选 X”这类句子）。每个知识点最多 30 道，出处尽量分散。
"""
import json, os, re, sys, glob, argparse, random, hashlib, subprocess, html
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'content')
TAL_GLOB = '/tmp/ds/tal/ch_single_choice_constructed_5K/*.jsonl'
CAP = 30

# route fragment (regex on one full route) -> candidate points, most likely first
ROUTE_MAP = [
    # ---------------- primary: 拓展思维 / 知识标签
    (r'鸡兔同笼', ['g4bu09p01', 'g4bu09p02']),
    (r'间隔问题->直线型两端都有', ['g5au07p01']),
    (r'间隔问题->直线型两端都没有', ['g5au07p02']),
    (r'间隔问题->封闭型', ['g5au07p03']),
    (r'抽屉原理->最不利原则', ['g6bu05p02']),
    (r'抽屉原理->(简单|构造型)抽屉原理|鸽巢问题', ['g6bu05p01', 'g6bu05p02']),
    (r'应用题模块->工程问题', ['g6au03p04']),
    (r'应用题模块->平均数问题', ['g4bu08p01', 'g4bu08p02']),
    (r'分百应用题->(量率对应求单位1|转化单位1)', ['g6au03p03', 'g6au06p04']),
    (r'分百应用题->(量率对应已知单位1|认识单位1)', ['g6au01p04', 'g6au03p03', 'g6au06p04']),
    (r'分百应用题->求分率|已知单位一和部分量，求分率', ['g6au06p03', 'g5bu04p01']),
    (r'比例应用题->按比分配', ['g6au04p03']),
    (r'比例应用题', ['g6au04p03', 'g6bu04p05']),
    (r'计算模块->比和比例->比$|计算模块->比和比例->比->', ['g6au04p01', 'g6au04p02']),
    (r'计算模块->比和比例->比例|方程基础->比例方程', ['g6bu04p01', 'g6bu04p02']),
    (r'浓度问题', ['g6au06p04']),
    (r'经济问题->利息问题', ['g6bu02p04']),
    (r'经济问题->基本经济概念', ['g6bu02p01', 'g6au06p04']),
    (r'和差倍问题->(和倍问题|差倍|倍的基本计算)', ['g3au05p02', 'g3au05p03']),
    (r'归一归总问题', ['g3bu04p03', 'g3au06p04']),
    (r'列方程解应用题->(一元一次方程解应用题|列方程解应用题等量代换)', ['g5au05p04', 'g7au05p04']),
    (r'列方程解应用题->多元一次方程解应用题', ['g7bu04p04']),
    (r'方程解行程问题->一元一次方程', ['g5au05p04', 'g7au05p04']),
    (r'加减法应用->重叠问题|容斥原理->二量容斥', ['g3au09p01', 'g3au09p02']),
    (r'直线型行程问题->路程速度时间|数量关系->路程=速度×时间', ['g4au04p04']),
    (r'直线型行程问题->两人相遇与追及问题', ['g5au05p04', 'g7au05p04']),
    (r'整数加减->整数加减巧算', ['g4bu03p01', 'g4bu03p02']),
    (r'整数加减->整数加法运算->加法横式', ['g2au02p01', 'g2au02p03']),
    (r'整数加减->整数减法运算->减法横式', ['g2au02p02', 'g2au02p03']),
    (r'整数乘除->整数乘除法巧算', ['g4bu03p03', 'g4bu03p05', 'g4bu03p04']),
    (r'整数除法运算->带余除法', ['g2bu06p03', 'g2bu06p01']),
    (r'计算模块->整数->(整数提取公因数|整数分配律)', ['g4bu03p04']),
    (r'计算模块->整数->四则混合运算|混合运算->整数四则混合运算', ['g4bu01p03', 'g4bu01p04']),
    (r'计算模块->小数->小数乘除', ['g5au01p02', 'g5au03p02', 'g5au01p04']),
    (r'计算模块->小数->小数加减', ['g4bu06p01', 'g4bu06p02']),
    (r'计算模块->小数->小数基础', ['g4bu04p01', 'g4bu04p02', 'g4bu04p03']),
    (r'计算模块->小数->循环小数', ['g5au03p04']),
    (r'计算模块->小数->小数四则运算|混合运算->分、小数四则混合运算', ['g5au01p04', 'g6au01p03']),
    (r'计算模块->分数->分数基础', ['g5bu04p04', 'g5bu04p05', 'g5bu04p01', 'g5bu04p03']),
    (r'计算模块->分数->(分数运算|分数巧算|繁分数)', ['g6au01p03', 'g5bu06p03', 'g6au03p02']),
    (r'计算模块->方程基础->一元一次方程|简易方程', ['g5au05p03', 'g7au05p02', 'g7au05p03']),
    (r'计算模块->方程基础->不等式', ['g7bu05p02']),
    (r'计算模块->公式类运算->(完全平方公式|平方差公式)', ['g8au04p03']),
    (r'单位换算->面积单位换算', ['g3bu05p04', 'g4au02p03']),
    (r'公因数与公倍数->公倍数与最小公倍数', ['g5bu04p05']),
    (r'公因数与公倍数->公因数与最大公因数', ['g5bu04p04']),
    (r'数论模块->因数与倍数->因数与倍数基础|数的特征->(倍数|因数|因数与倍数)$', ['g5bu02p01']),
    (r'数论模块->质数与合数|数的特征->质数与合数|数论模块->分解质因数', ['g5bu02p03']),
    (r'数论模块->奇数与偶数', ['g5bu02p04']),
    (r'数论模块->整除->整除特征', ['g5bu02p02']),
    (r'时间问题->认识钟表|常见的量->钟表', ['g2au07p01', 'g1au07p01']),
    (r'组合模块->时间问题->时间计算', ['g3au01p03', 'g2au07p03', 'g3bu06p03']),
    (r'方向与坐标->方向', ['g3bu01p02', 'g3bu01p01']),
    (r'操作与策略->统筹规划|数学广角->优化', ['g4au08p01', 'g4au08p02']),
    (r'操作与策略->游戏策略', ['g4au08p03']),
    (r'加乘原理->组数问题|计数模块->排列组合->排列|数学广角->排列组合->排列数', ['g3bu08p01', 'g2au08p01']),
    (r'计数模块->排列组合->组合|数学广角->排列组合->组合数', ['g3bu08p02', 'g2au08p02']),
    (r'加乘原理->(乘法原理|加乘原理综合)', ['g3bu08p03', 'g2au08p03']),
    (r'几何模块->立体图形->长方体与正方体', ['g5bu03p02', 'g5bu03p03', 'g5bu03p04']),
    (r'几何模块->立体图形->圆柱与圆锥', ['g6bu03p02', 'g6bu03p03', 'g6bu03p04']),
    (r'几何模块->曲线型->圆与扇形|测量->面积->圆的面积', ['g6au05p03', 'g6au05p02', 'g6au05p04']),
    (r'数学广角->找规律->数字排列规律', ['g1bu07p02']),
    (r'数学广角->推理', ['g2bu09p01']),
    (r'数学广角->数与形', ['g6au08p01', 'g6au08p02']),
    (r'比较大小->小数比较大小', ['g4bu04p02', 'g3bu07p02']),
    (r'认、读、写数->分数', ['g5bu04p01', 'g3au08p02']),
    (r'认、读、写数->小数', ['g4bu04p01']),
    (r'百分数的简单实际问题', ['g6au06p04']),
    (r'乘法->小数乘法', ['g5au01p01', 'g5au01p02']),
    (r'加法->分数加法', ['g5bu06p02', 'g5bu06p01']),
    (r'数的运算的实际应用（应用题）->分数的简单实际问题', ['g6au01p04', 'g3au08p04']),
    (r'除法->整数除法', ['g4au06p03', 'g4au06p02']),
    (r'统计与概率->概率->(可能性的大小|游戏公平性)', ['g5au04p02']),
    # ---------------- junior (课内体系 / 竞赛)
    (r'有理数->正数和负数', ['g7au01p01']),
    (r'有理数->有理数的概念及分类', ['g7au01p02']),
    (r'有理数->数轴', ['g7au01p03']),
    (r'有理数->(相反数|绝对值)|绝对值->', ['g7au01p04']),
    (r'有理数->有理数比较大小', ['g7au01p05']),
    (r'有理数->(有理数基础运算|有理数的运算|有理数运算巧解)|数的运算->有理数运算问题', ['g7au02p04', 'g7au02p02', 'g7au02p03', 'g7au02p01']),
    (r'有理数->倒数与负倒数', ['g7au02p03']),
    (r'有理数->(科学记数法|近似数与有效数字)', ['g7au02p05']),
    (r'实数->平方根', ['g7bu02p01']),
    (r'实数->立方根', ['g7bu02p02']),
    (r'实数->(实数基础概念|无理数有关的计算|实数运算)', ['g7bu02p03']),
    (r'整式的加减->(整式有关的概念|多项式|整式的定义)', ['g7au04p01', 'g7au04p02']),
    (r'整式的加减->整式的加减运算', ['g7au04p04', 'g7au04p02', 'g7au04p03']),
    (r'整式的加减->整式加减化简求值', ['g7au04p04', 'g7au03p03']),
    (r'整式的乘除->幂的运算', ['g8au04p01']),
    (r'整式的乘除->乘法公式|整式->乘法公式', ['g8au04p03']),
    (r'整式的乘除->(整式的乘除运算|整式乘除化简求值)|整式->整式的乘除运算', ['g8au04p02', 'g8au04p03']),
    (r'知识点->式->因式分解|数与式->因式分解', ['g8au04p04']),
    (r'分式->分式的基础', ['g8au05p01']),
    (r'分式->(分式的运算|分式化简求值)|数与式->分式->分式的基本运算', ['g8au05p02']),
    (r'二次根式->二次根式的基础', ['g8bu01p01', 'g8bu01p02']),
    (r'二次根式->(二次根式的运算|二次根式化简求值)|数与式->二次根式', ['g8bu01p03', 'g8bu01p02']),
    (r'一元一次方程->(一元一次方程的相关概念|含参一元一次方程)', ['g7au05p01', 'g7au05p02']),
    (r'一元一次方程->解一元一次方程', ['g7au05p03', 'g7au05p02']),
    (r'一元一次方程->一元一次方程与实际问题', ['g7au05p04']),
    (r'等式与方程->等式', ['g7au05p01']),
    (r'二元一次方程（组）->二元一次方程$|二元一次方程（组）->二元一次方程->', ['g7bu04p01']),
    (r'二元一次方程（组）->(解二元一次方程组|二元一次方程组$|二元一次方程组->|含参二元一次方程组)', ['g7bu04p03', 'g7bu04p02']),
    (r'二元一次方程（组）->二元一次方程组应用题', ['g7bu04p04']),
    (r'不等式（组）->一元一次不等式$|不等式（组）->一元一次不等式->', ['g7bu05p02']),
    (r'不等式（组）->一元一次不等式组', ['g7bu05p03']),
    (r'不等式（组）->不等式$|不等式（组）->不等式->', ['g7bu05p01', 'g7bu05p02']),
    (r'不等式（组）->不等式组应用', ['g7bu05p04']),
    (r'不等式（组）->含参不等式', ['g7bu05p03', 'g7bu05p02']),
    (r'方程与不等式->分式方程', ['g8au05p04']),
    (r'一元二次方程->(一元二次方程的基础|一元二次方程的解)', ['g9au01p01']),
    (r'一元二次方程->(根的判别式的应用|一元二次方程根的判别式)', ['g9au01p03']),
    (r'一元二次方程->(根与系数的关系|一元二次方程的根与系数的关系)', ['g9au01p04']),
    (r'一元二次方程->解一元二次方程', ['g9au01p02', 'g9au01p03', 'g9au01p04']),
    (r'一元二次方程->一元二次方程与实际问题', ['g9au01p05']),
    (r'知识点->函数->一次函数->(一次函数基础|一次函数的图象与性质|正比例函数)', ['g8bu04p02', 'g8bu04p03']),
    (r'知识点->函数->一次函数->一次函数与方程、不等式', ['g8bu04p04']),
    (r'知识点->函数->函数概念和图象', ['g8bu04p01']),
    (r'课内体系->知识点->函数->二次函数', ['g9au02p03', 'g9au02p02', 'g9au02p04', 'g9au02p01']),
    (r'知识点->函数->反比例函数', ['g9bu01p02', 'g9bu01p01']),
    (r'平面直角坐标系->坐标系基础', ['g7bu03p02', 'g7bu03p01']),
    (r'坐标系中的平移', ['g7bu03p03']),
    (r'三角形及多边形->(与三角形有关的线段|三角形的基础|三角形的概念及分类)|知识点->三角形->三角形基础', ['g8au01p01', 'g8au01p02']),
    (r'三角形及多边形->与三角形有关的角', ['g8au01p03']),
    (r'三角形及多边形->多边形', ['g8au01p04']),
    (r'全等三角形->全等三角形的判定', ['g8au02p02', 'g8au02p03']),
    (r'勾股定理及应用->勾股定理基础', ['g8bu02p01']),
    (r'勾股定理及应用->勾股定理应用', ['g8bu02p02']),
    (r'等腰三角形->(等腰三角形基础|等腰三角形的性质|等腰三角形的判定)|特殊三角形->等腰三角形', ['g8au03p03']),
    (r'等腰三角形->等边三角形', ['g8au03p04']),
    (r'相似三角形->相似三角形的判定', ['g9bu02p02']),
    (r'相似三角形->相似三角形基础', ['g9bu02p03', 'g9bu02p02']),
    (r'相似(三角形)?->比例线段', ['g9bu02p01']),
    (r'锐角三角函数及解直角三角形->锐角三角函数', ['g9bu03p01', 'g9bu03p02']),
    (r'锐角三角函数及解直角三角形->解直角三角形', ['g9bu03p03']),
    (r'几何图形->立体图形与平面图形', ['g7au06p01']),
    (r'几何图形初步->直线、射线、线段', ['g7au06p02']),
    (r'几何图形初步->角->', ['g7au06p03', 'g7au06p04']),
    (r'相交线与平行线->相交线', ['g7bu01p01']),
    (r'相交线与平行线->平行线的判定与性质', ['g7bu01p03', 'g7bu01p02']),
    (r'几何图形初步->命题与证明', ['g7bu01p04']),
    (r'特殊平行四边形->矩形', ['g8bu03p03']),
    (r'特殊平行四边形->菱形', ['g8bu03p04']),
    (r'特殊平行四边形->正方形', ['g8bu03p05']),
    (r'圆与多边形->正多边形与圆', ['g9au04p04']),
    (r'与圆有关的位置关系->直线与圆', ['g9au04p03']),
    (r'几何变换->轴对称->', ['g8au03p01']),
    (r'数据的分析->中位数', ['g8bu05p02']),
    (r'数据的分析->平均数', ['g8bu05p01', 'g4bu08p01']),
    (r'数据的分析->方差', ['g8bu05p03', 'g10bu04p04']),
    (r'统计与概率->概率->(事件与概率|概率的计算方法|概率公式|概率的定义)', ['g9au05p02', 'g9au05p01', 'g10bu05p02']),
    (r'统计与概率->统计->(随机抽样|用样本估计总体)', ['g7bu06p01', 'g10bu04p01']),
    # ---------------- senior high
    (r'集合->集合的概念与表示方法', ['g10au01p01']),
    (r'集合->集合的基本关系', ['g10au01p02']),
    (r'集合->集合的基本运算', ['g10au01p03']),
    (r'竞赛->知识点->集合->集合的概念与运算', ['g10au01p03', 'g10au01p01', 'g10au01p02']),
    (r'常用逻辑用语->充分条件与必要条件', ['g10au01p04']),
    (r'常用逻辑用语->命题->全称量词', ['g10au01p05']),
    (r'等式与不等式->不等式', ['g10au02p01', 'g10au02p02', 'g10au02p03']),
    (r'等式与不等式->等式', ['g10au02p01']),
    (r'几个重要的不等式->均值', ['g10au02p02']),
    (r'竞赛->知识点->不等式->不等式的解法', ['g10au02p03']),
    (r'函数的概念及其表示->(函数的概念|函数的定义域|函数的值域)', ['g10au03p01']),
    (r'函数的概念及其表示->函数的表示方法', ['g10au03p02']),
    (r'函数的概念与性质->函数的性质->单调性', ['g10au03p03']),
    (r'函数的概念与性质->函数的性质->奇偶性', ['g10au03p04']),
    (r'函数的概念与性质->二次函数', ['g10au02p03']),
    (r'基本初等函数->实数指数幂运算', ['g10au04p01']),
    (r'基本初等函数->指数函数', ['g10au04p02']),
    (r'基本初等函数->对数的概念及其运算', ['g10au04p03']),
    (r'基本初等函数->对数函数', ['g10au04p04']),
    (r'函数的应用->(函数的零点|函数与方程)', ['g10au04p05']),
    (r'函数的应用->函数的实际应用', ['g10au04p05', 'g10au03p05']),
    (r'三角函数的概念->任意角与弧度制', ['g10au05p01']),
    (r'三角函数的概念->任意角的三角函数', ['g10au05p02', 'g10au05p03']),
    (r'课内体系->知识点->三角函数->三角恒等变换', ['g10au05p05']),
    (r'课内体系->知识点->三角函数->三角函数的图象与性质', ['g10au05p04']),
    (r'解三角形->余弦定理', ['g10bu01p04']),
    (r'解三角形->(正弦定理|三角形面积公式)', ['g10bu01p05']),
    (r'解三角形->(正余弦定理的综合应用|解三角形的实际应用)', ['g10bu01p04', 'g10bu01p05']),
    (r'平面向量的运算->平面向量的线性运算|平面向量的基本概念', ['g10bu01p01']),
    (r'平面向量的运算->数量积', ['g10bu01p03']),
    (r'平面向量基本定理及其坐标表示', ['g10bu01p02']),
    (r'复数->复数的概念及几何意义->复数的基本概念|复数->复数的概念及几何意义->复数的代数表示法', ['g10bu02p01', 'g10bu02p02']),
    (r'复数->复数的运算', ['g10bu02p03']),
    (r'复数->复数的三角形式', ['g10bu02p04']),
    (r'基本立体图形->空间几何体的体积、表面积', ['g10bu03p02']),
    (r'基本立体图形->(空间几何体的概念|平面图形、空间几何体的直观图认识)', ['g10bu03p01']),
    (r'立体几何初步->基本图形位置关系', ['g10bu03p03', 'g10bu03p04', 'g10bu03p05']),
    (r'计数原理->两个基本计数原理|排列组合与概率->两个基本计数原理', ['g11bu02p01']),
    (r'计数原理->排列与组合->排列', ['g11bu02p02']),
    (r'计数原理->排列与组合->组合', ['g11bu02p03']),
    (r'计数原理->排列与组合|排列组合与概率->排列与组合', ['g11bu02p03', 'g11bu02p02']),
    (r'二项式定理', ['g11bu02p04']),
    (r'知识点->数列->数列的概念', ['g11au04p01']),
    (r'知识点->数列->等差数列->等差数列的前n项和', ['g11au04p03']),
    (r'知识点->数列->等差数列', ['g11au04p02', 'g11au04p03']),
    (r'知识点->数列->等比数列', ['g11au04p04']),
    (r'直线与方程->倾斜角和斜率', ['g11au02p01']),
    (r'直线与方程->直线方程的五种形式', ['g11au02p02']),
    (r'直线与方程->(平面中的距离|直线的位置关系)', ['g11au02p03']),
    (r'圆与方程->圆的标准方程', ['g11au02p04']),
    (r'圆与方程->直线与圆的位置关系', ['g11au02p05']),
    (r'椭圆->椭圆的定义、标准方程', ['g11au03p01']),
    (r'椭圆->椭圆的简单几何性质', ['g11au03p02']),
    (r'双曲线->双曲线的(定义、标准方程|几何性质)', ['g11au03p03']),
    (r'抛物线->抛物线的定义、标准方程', ['g11au03p04']),
    (r'直线和(椭圆|抛物线)的位置关系|直线与圆锥曲线问题', ['g11au03p05']),
    (r'导数->导数的运算', ['g11bu01p02']),
    (r'导数->导数的应用->导数与单调性', ['g11bu01p03']),
    (r'导数->导数的应用->导数与极值', ['g11bu01p04']),
    (r'条件概率与事件的独立性->事件的独立性', ['g10bu05p04']),
    (r'事件与概率->古典概型', ['g10bu05p02']),
]

STAGE_OF_GRADE = lambda g: 'p' if g <= 6 else ('j' if g <= 9 else 'h')

def src_grades(sources):
    s = ' '.join(sources)
    gs = set()
    cn = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9}
    for m in re.finditer(r'([一二三四五六七八九])年级', s):
        gs.add(cn[m.group(1)])
    for m in re.finditer(r'初([一二三])', s):
        gs.add(6 + cn[m.group(1)])
    for m in re.finditer(r'高([一二三])', s):
        gs.add(9 + cn[m.group(1)])
    if '小升初' in s:
        gs.add(6)
    if '中考' in s:
        gs.add(9)
    if '高考' in s:
        gs.add(12)
    stage = None
    if not gs:
        if re.search(r'小学|小学生', s): stage = 'p'
        elif re.search(r'初中|中学生|七年级|八年级|九年级', s): stage = 'j'
        elif re.search(r'高中|联赛|数学竞赛预赛', s): stage = 'h'
    return gs, stage

# ---------------------------------------------------------------- cleaning
FIG = re.compile(r'如图|下图|上图|图中|图示|右图|左图|见图|图所示|图\s*\d|表格|下表|上表|如表|<img|\.png|\.jpg|\\includegraphics|阴影|观察.{0,4}图')
NONE_OPT = re.compile(r'^(以上(都|均|答案都|答案均|说法都|结论都)?(不对|不正确|错误|不是|都不对)|都不对|无法确定|不能确定|以上都有可能)$')

def clean(t):
    t = str(t).replace('$$', '$').replace('　', ' ').replace('&nbsp;', ' ')
    t = re.sub(r'<br\s*/?>', ' ', t)
    t = html.unescape(t)
    # text-mode LaTeX symbols that KaTeX rejects in math mode
    t = re.sub(r'(?:\\textasciitilde\s*(?:\{\})?\s*){2,}', '（　　）', t)
    t = re.sub(r'\\textasciitilde(?:\{\})?', r'\\sim ', t)
    t = re.sub(r'\\textless(?:\{\})?', '<', t)
    t = re.sub(r'\\textgreater(?:\{\})?', '>', t)
    t = re.sub(r'\\textbar(?:\{\})?', '|', t)
    t = t.replace('\\centerdot', '\\cdot ')
    t = re.sub(r'\\left\s*\{(?=\s)', r'\\left\\{', t)
    t = re.sub(r'\\right\s*\}', r'\\right\\}', t)
    t = re.sub(r'[（(]\s*(?:~|\\~|\s|\\quad|\\qquad)*[)）]', '（　　）', t)
    # "~" outside math is a spacer
    parts = t.split('$')
    for i in range(0, len(parts), 2):
        parts[i] = re.sub(r'~+', ' ', parts[i])
        parts[i] = parts[i].replace('\\_', '_')
    t = '$'.join(parts)
    t = re.sub(r'[ \t]+', ' ', t).strip()
    t = re.sub(r'^\s*\d+[\.．、]\s*', '', t)          # leading "1." numbering
    return t

def math_segments(t):
    parts = t.split('$')
    if len(parts) % 2 == 0:
        return None                                  # unbalanced
    return [parts[i] for i in range(1, len(parts), 2)]

def katex_bad(segments):
    """returns set of segments that KaTeX cannot render (uses the repo's katex)"""
    uniq = sorted(set(segments))
    js = r"""
const katex = require('katex');
let data = '';
process.stdin.on('data', d => data += d);
process.stdin.on('end', () => {
  const segs = JSON.parse(data); const bad = [];
  for (const s of segs) { try { katex.renderToString(s, {throwOnError: true, strict: 'ignore'}); } catch (e) { bad.push(s); } }
  process.stdout.write(JSON.stringify(bad));
});"""
    try:
        r = subprocess.run(['node', '-e', js], input=json.dumps(uniq), capture_output=True, text=True, cwd=ROOT, timeout=300)
        return set(json.loads(r.stdout))
    except Exception as e:
        print('WARN katex check unavailable:', e)
        return set()

def outside_math(t, fn):
    parts = t.split('$')
    for i in range(0, len(parts), 2):
        parts[i] = fn(parts[i])
    return '$'.join(parts)

def tidy_text(t):
    """text-mode LaTeX / HTML leftovers outside $...$"""
    t = re.sub(r'</?p>|</?span[^>]*>|</?div[^>]*>', ' ', t)
    def f(x):
        x = re.sub(r'\\uline\{\s*\}', '（　　）', x)
        x = re.sub(r'\\(?:emph|textbf|text|uline|underline)\{([^{}]*)\}', r'\1', x)
        x = re.sub(r'\\hfill|\\break|\\newline|\\\\|\\noindent|\\par\b', ' ', x)
        return x
    t = outside_math(t, f)
    return re.sub(r'[ \t\n]+', ' ', t).strip()

def fix_stem(t):
    t = tidy_text(t)
    t = re.sub(r'^\s*[（(]\s*\d+\s*分\s*[)）]\s*', '', t)
    if '（　　）' not in t and not re.search(r'[?？]|_{2,}|＿', t):
        m = re.search(r'(?<=[买是为有要需过看饱到])(?=(?:个|小时|分钟|秒|页|种|辆|元|米|厘米|千米|立方厘米|平方厘米|平方米|天|人|次|岁|名|条|只|根|块|张|本|棵|克|千克|升|度|倍|位|道|场|组|对|份)[．。.]?\s*$)', t)
        if m:
            t = t[:m.start()] + '（　　）' + t[m.start():]
        else:
            t = re.sub(r'([．。.]?)\s*$', r'（　　）\1', t, count=1)
    return t

def cut_safe(t, limit):
    """cut at a sentence end (or comma) outside $...$ near limit"""
    depth, last_stop, last_comma = 0, -1, -1
    for i, ch in enumerate(t):
        if ch == '$':
            depth ^= 1
        elif depth == 0:
            if ch in '。．；;':
                if i >= limit * 0.4 and last_stop >= 0 and i > limit:
                    break
                last_stop = i
            elif ch in '，,':
                if i <= limit:
                    last_comma = i
        if i > limit and last_stop >= 0:
            break
    if 0 <= last_stop <= limit * 1.4:
        return t[:last_stop + 1]
    if last_comma >= limit * 0.4:
        return t[:last_comma] + '。'
    return ''

def shorten_explain(t, limit=220):
    t = tidy_text(t)
    if '【详解】' in t:
        t = t.split('【详解】', 1)[1]
    t = re.split(r'【(?:点睛|点评|方法点睛|总结|拓展)】', t)[0]
    t = re.sub(r'【[^】]{1,6}】', '', t)
    t = re.sub(r'^\s*(解|答|详解|分析)[：:]\s*', '', t.strip())
    t = re.sub(r'[，,。．;；]?\s*(故|所以|因此)?\s*(本题)?(正确)?(答案|选项)?(应)?(选|为|是)?[：:]?\s*\$?\\?(?:text\{)?[A-E]\}?\$?\s*(项|选项)?[。．.]?\s*$', '', t.strip())
    t = re.sub(r'(故|所以|因此)?(本题)?(答案)?选[：:]?\s*\$?(\\text\{)?[A-E]\}?\$?[。．.]?', '', t)
    t = t.strip(' ，,')
    if not t or re.search(r'暂无解析|无解析|略$', t):
        return ''
    if len(t) <= limit:
        return t
    s = cut_safe(t, limit)
    return (s.strip() + '……') if s else ''

LATER = [   # (pattern in problem, allowed if point title/unit title matches, applies when point grade <= g)
    (re.compile(r'\\frac|分数|几分之'), re.compile(r'分'), 4),
    (re.compile(r'(?<![\d.])\d+\.\d+(?![\d.])|小数'), re.compile(r'小数'), 3),
    (re.compile(r'%|百分'), re.compile(r'百分|折扣|成数|税|利'), 5),
    (re.compile(r'方程|\$[^$]*[xy][^$]*\$'), re.compile(r'方程|字母|未知'), 4),
    (re.compile(r'\\sqrt|平方根|立方根'), re.compile(r'根|实数|勾股|三角函数|圆'), 7),
    (re.compile(r'(?:^|[=(（,，\s$])-\s*\d'), re.compile(r'负数|有理数|数轴|相反|绝对'), 6),
]
CALC_POINT = re.compile(r'交换律|结合律|分配律|性质|简便|巧算|口诀|笔算|口算')

def concept_ok(pt, text):
    lab = pt['title'] + ' ' + pt['utitle']
    for pat, allow, g in LATER:
        if pt['grade'] <= g and pat.search(text) and not allow.search(lab):
            return False
    if CALC_POINT.search(pt['title']) and not re.search(r'=|＝|计算|简便|算式|得数|结果', text):
        return False
    return True

def point_terms(title, keywords):
    generic = {'解决问题', '认识', '计算', '应用', '问题', '方法', '简便', '口算', '笔算', '规律', '意义', '性质',
               '实际问题', '概念', '综合', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '上册', '下册',
               '初一', '初二', '初三', '七年级', '八年级', '九年级', '数学广角', '解法', '求法', '变式', '判定', '图象', '计算方法'}
    terms = set()
    for chunk in re.split(r'[\s,，、：:（）()；;/“”"·与和及的]+', title + ' ' + ' '.join(keywords)):
        chunk = re.sub(r'[0-9A-Za-z~=＝+×÷\-\.]+', '', chunk)
        if 2 <= len(chunk) <= 6 and chunk not in generic:
            terms.add(chunk)
    return sorted(terms)

def load_points():
    sk = json.load(open(os.path.join(CONTENT, 'skeleton.json'), encoding='utf-8'))
    pts = {}
    for u in sk:
        up = os.path.join(CONTENT, 'units', u['id'] + '.json')
        if not os.path.exists(up):
            continue
        for p in json.load(open(up, encoding='utf-8'))['points']:
            pts[p['id']] = {'unit': u['id'], 'grade': int(u['grade']), 'title': p['title'], 'utitle': u.get('title', ''),
                            'terms': point_terms(p['title'], p.get('keywords') or []), 'rule': None}
    for f in glob.glob(os.path.join(CONTENT, 'rich', '*.json')):
        try:
            d = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        for pid, p in (d.get('points') or {}).items():
            if pid in pts and isinstance(p, dict) and p.get('match'):
                try:
                    m = p['match']
                    pts[pid]['rule'] = {k: [re.compile(x) for x in ([m[k]] if isinstance(m.get(k), str) else (m.get(k) or []))]
                                        for k in ('all', 'any', 'none')}
                except re.error:
                    pass
    return pts

def text_score(pt, text):
    s = sum(1 for w in pt['terms'] if w in text)
    r = pt['rule']
    if r:
        if any(x.search(text) for x in r['none']):
            return None
        if r['all'] and all(x.search(text) for x in r['all']) and (not r['any'] or any(x.search(text) for x in r['any'])):
            s += 2
    return s

def stable_hash(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)

def run(args):
    pts = load_points()
    for _, cands in ROUTE_MAP:
        for c in cands:
            assert c in pts, c
    route_rx = [(re.compile(p), c) for p, c in ROUTE_MAP]
    rows, seen = [], set()
    for f in sorted(glob.glob(TAL_GLOB)):
        with open(f, encoding='utf-8') as fh:
            for line in fh:
                try:
                    r = json.loads(line)
                except Exception:
                    continue
                k = r.get('queId') or r.get('qid')
                if k in seen:
                    continue
                seen.add(k)
                rows.append(r)
    stats = Counter()
    cand_items = []
    for r in rows:
        stats['total'] += 1
        try:
            prob = clean(r['problem'])
            opts = [clean(o[0]['content']) for o in r['answer_option_list']]
            letters = [o[0]['aoVal'] for o in r['answer_option_list']]
            ans = letters.index(str(r['answer_value']).strip())
            analysis = clean(' '.join(r.get('answer_analysis') or []))
            routes = list(r.get('knowledge_point_routes') or [])
            sources = list(r.get('competition_source_list') or [])
        except Exception:
            stats['bad_record'] += 1
            continue
        prob = fix_stem(prob)
        opts = [tidy_text(o) for o in opts]
        alltext = prob + ' '.join(opts)
        plain = re.sub(r'\$[^$]*\$', ' ', prob)
        if prob.startswith('-') or re.search(r'[A-Za-z]{4,}|翻译|英文', plain):
            stats['garbled'] += 1
            continue
        if FIG.search(alltext) or FIG.search(analysis[:60]):
            stats['figure'] += 1
            continue
        if not 3 <= len(opts) <= 5 or any(not o for o in opts) or len(set(opts)) != len(opts):
            stats['options'] += 1
            continue
        if math_segments(prob) is None or any(math_segments(o) is None for o in opts):
            stats['latex'] += 1
            continue
        if len(prob) < 6 or len(prob) > 400:
            stats['length'] += 1
            continue
        # drop "none of the above" options that are not the answer
        keep = [i for i, o in enumerate(opts) if i == ans or not NONE_OPT.match(re.sub(r'[\s．。.]', '', o))]
        expl = shorten_explain(analysis)
        letter_refs = re.search(r'[A-E]\s*(项|选项)|选项\s*[A-E]|[(（][A-E][)）]', expl)
        if len(keep) < len(opts) and len(keep) >= 3 and not letter_refs:
            opts2 = [opts[i] for i in keep]
            ans2 = keep.index(ans)
        else:
            opts2, ans2 = opts, ans
        # route -> candidates
        gs, stage = src_grades(sources)
        cands = []
        for rt in routes:
            for rx, cs in route_rx:
                if rx.search(rt):
                    for i, c in enumerate(cs):
                        cands.append((c, i))
                    break
        if not cands:
            stats['no_route'] += 1
            continue
        best = {}
        for c, rank in cands:
            pt = pts[c]
            g = pt['grade']
            if gs:
                if g > max(gs) + (1 if max(gs) >= 10 else 0) or min(gs) - g > 4:
                    continue
            elif stage and STAGE_OF_GRADE(g) != stage:
                continue
            if not concept_ok(pt, prob + ' ' + ' '.join(opts)):
                continue
            ts = text_score(pt, prob + ' ' + ' '.join(opts))
            if ts is None:
                continue
            sc = ts * 10 - rank
            if c not in best or sc > best[c]:
                best[c] = sc
        if not best:
            stats['grade_or_text'] += 1
            continue
        ranked = sorted(best.items(), key=lambda kv: -kv[1])
        units = {pts[c]['unit'] for c in best}
        if len(units) > 1 and len(ranked) > 1 and ranked[0][1] == ranked[1][1] and pts[ranked[0][0]]['unit'] != pts[ranked[1][0]]['unit']:
            stats['ambiguous'] += 1
            continue
        pid = ranked[0][0]
        cand_items.append({'pid': pid, 'stem': prob, 'choices': opts2, 'answer': ans2, 'explain': expl,
                           'src': sources[0].strip() if sources else '竞赛测评题', 'key': str(r.get('queId') or r.get('qid')),
                           'segs': (math_segments(prob) or []) + sum((math_segments(o) or [] for o in opts2), []) + (math_segments(expl) or [])})
    bad = katex_bad([s for it in cand_items for s in it['segs']])
    by_pid = defaultdict(list)
    for it in cand_items:
        if any(s in bad for s in it['segs']) or math_segments(it['explain']) is None:
            stats['katex'] += 1
            continue
        by_pid[it['pid']].append(it)
    out_dir = args.out or os.path.join(CONTENT, 'real')
    os.makedirs(out_dir, exist_ok=True)
    per_unit = defaultdict(dict)
    for pid, its in by_pid.items():
        its.sort(key=lambda it: stable_hash(it['key']))
        chosen, srcs = [], Counter()
        for it in sorted(its, key=lambda it: (srcs[it['src'][:6]], stable_hash(it['key']))):
            pass
        pool = list(its)
        while pool and len(chosen) < CAP:                # spread competitions
            pool.sort(key=lambda it: (srcs[re.sub(r'\d{4}年', '', it['src'])[:8]], stable_hash(it['key'])))
            it = pool.pop(0)
            chosen.append(it)
            srcs[re.sub(r'\d{4}年', '', it['src'])[:8]] += 1
        per_unit[pts[pid]['unit']][pid] = chosen
    grade_tot = Counter()
    all_rows = []
    touched = set()
    for unit in sorted(per_unit):
        path = os.path.join(out_dir, unit + '.json')
        doc = {}
        if os.path.exists(path):
            try:
                doc = json.load(open(path, encoding='utf-8'))
            except Exception:
                doc = {}
        doc.setdefault('unit', unit)
        doc.setdefault('points', {})
        ch, n = {}, 0
        for pid in sorted(per_unit[unit]):
            qs = []
            for it in per_unit[unit][pid]:
                n += 1
                q = {'id': 't%d' % n, 'type': 'choice', 'stem': it['stem'], 'choices': it['choices'], 'answer': it['answer'],
                     'explain': it['explain'] or ('答案：' + it['choices'][it['answer']]), 'difficulty': 3, 'src': it['src'], 'challenge': 1}
                qs.append(q)
                all_rows.append((pid, pts[pid]['title'], q))
                grade_tot[pts[pid]['grade']] += 1
            ch[pid] = qs
        doc['challenge'] = ch
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=1)
            f.write('\n')
        touched.add(unit)
    # clear stale challenge sections from earlier runs
    for path in glob.glob(os.path.join(out_dir, 'g*.json')):
        unit = os.path.basename(path)[:-5]
        if unit in touched:
            continue
        try:
            doc = json.load(open(path, encoding='utf-8'))
        except Exception:
            continue
        if doc.get('challenge'):
            doc['challenge'] = {}
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(doc, f, ensure_ascii=False, indent=1)
                f.write('\n')
    if not args.quiet:
        for unit in sorted(per_unit):
            print('%s  %s' % (unit, '  '.join('%s:%d' % (p[-3:], len(v)) for p, v in sorted(per_unit[unit].items()))))
        for g in sorted(grade_tot):
            print('grade %d: tal=%d' % (g, grade_tot[g]))
        print('TOTAL tal=%d  dropped: %s' % (sum(grade_tot.values()), dict(stats)))
    if args.dump:
        rnd = random.Random(args.seed)
        for pid, title, q in rnd.sample(all_rows, min(args.dump, len(all_rows))):
            print('---', pid, title, '|', q['src'])
            print('  ', q['stem'][:200])
            print('   选项:', ' / '.join(q['choices']), ' 答案:', q['answer'])
            print('   解析:', q['explain'][:200])

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out')
    ap.add_argument('--dump', type=int, default=0)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--quiet', action='store_true')
    run(ap.parse_args())

if __name__ == '__main__':
    main()
