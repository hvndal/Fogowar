"""rail lines (class rail / transit, not tunnels) from the cached tiles -> cache/rail.json"""
import json, sys, os, math, gzip
os.chdir('/tmp/claude-0/s/984647716677/scratchpad/v2/art/world')
src = open('fetch_poi.py').read()
exec(src[src.index('def fields'):src.index('tj = json.loads')])
def lines(g):
    out, cur, x, y, i = [], [], 0, 0, 0
    while i < len(g):
        cmd, n = g[i] & 7, g[i] >> 3; i += 1
        for _ in range(n if cmd in (1, 2) else 0):
            x += (g[i] >> 1) ^ -(g[i] & 1); y += (g[i+1] >> 1) ^ -(g[i+1] & 1); i += 2
            if cmd == 1:
                if cur: out.append(cur)
                cur = []
            cur.append((x, y))
    if cur: out.append(cur)
    return out
rail = []
for fn in sorted(os.listdir('cache')):
    if not fn.endswith('.pbf'): continue
    z, x, y = map(int, fn[:-4].split('_'))
    for f, layer in fields(open('cache/' + fn, 'rb').read()):
        lf = list(fields(layer))
        if next(v for k, v in lf if k == 1) != b'transportation': continue
        keys = [v.decode() for k, v in lf if k == 3]; vals = [value(v) for k, v in lf if k == 4]
        ext = next((v for k, v in lf if k == 5), 4096)
        for k, feat in lf:
            if k != 2: continue
            ff = dict(fields(feat)); t = packed(ff.get(2, b''))
            pr = {keys[t[i]]: vals[t[i+1]] for i in range(0, len(t), 2)}
            if pr.get('class') not in ('rail', 'transit') or pr.get('brunnel') == 'tunnel' or ff.get(3) != 2: continue
            for ln in lines(packed(ff.get(4, b''))):
                rail.append(dict(cls=pr.get('class'), sub=pr.get('subclass'), br=pr.get('brunnel'),
                                 pts=[[round(a, 6) for a in lonlat(z, x, y, px, py, ext)] for px, py in ln]))
json.dump(rail, open('cache/rail.json', 'w'))
import collections
print(len(rail), collections.Counter((r['cls'], r['sub'], r['br']) for r in rail))
