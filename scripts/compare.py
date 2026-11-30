#!/usr/bin/env python3
"""Usage: compare.py old.json new.json [--tol 1] [--skip prefix1,prefix2]
Flattens both JSON documents and prints only values that differ by more than --tol (numbers, px allowed) or are not equal.
Aliases treated as equal: start=left, end=right, rgb()/rgba() spacing differences."""
import json, re, sys

ALIAS = {'start': 'left', 'end': 'right'}

def flat(d, p=''):
    out = {}
    if isinstance(d, dict):
        for k, v in d.items(): out.update(flat(v, f'{p}{k}.'))
    elif isinstance(d, list):
        for i, v in enumerate(d): out.update(flat(v, f'{p}{i}.'))
    else:
        out[p[:-1]] = d
    return out

def num(x):
    try: return float(re.sub(r'px$', '', str(x)))
    except ValueError: return None

def norm(x):
    s = ALIAS.get(x, x)
    return re.sub(r'\s+', '', s) if isinstance(s, str) else s

def main():
    a, b = sys.argv[1], sys.argv[2]
    tol = float(sys.argv[sys.argv.index('--tol') + 1]) if '--tol' in sys.argv else 1.0
    skip = tuple(sys.argv[sys.argv.index('--skip') + 1].split(',')) if '--skip' in sys.argv else ()
    fa, fb = flat(json.load(open(a))), flat(json.load(open(b)))
    rows = []
    for k in sorted(set(fa) | set(fb)):
        if skip and k.startswith(skip): continue
        x, y = fa.get(k), fb.get(k)
        if norm(x) == norm(y): continue
        nx, ny = num(x), num(y)
        if nx is not None and ny is not None and abs(nx - ny) <= tol: continue
        rows.append((k, x, y))
    print(f'{len(rows)} differing values (tolerance {tol})')
    for k, x, y in rows: print(f'  {k}: old={x}  new={y}')

main()
