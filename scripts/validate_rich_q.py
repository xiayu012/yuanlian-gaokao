#!/usr/bin/env python3
"""给 validate_rich.mjs 用：对一个临时文件里每个知识点的 questions 逐题跑 validate_content.check_q。"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from validate_content import check_q
errs = 0
for f in sys.argv[1:]:
    d = json.load(open(f))
    for p in d['points']:
        ids = [q.get('id') for q in p['questions']]
        if len(set(ids)) != len(ids): print(f'ERR {p["id"]}: duplicate question ids'); errs += 1
        for q in p['questions']:
            for e in check_q(q, f'{p["id"]}:{q.get("id")}'): print('ERR', e); errs += 1
print(f'errors={errs}')
sys.exit(1 if errs else 0)
