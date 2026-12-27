"""One-off: download the few z14 OpenFreeMap tiles under the map (an "offline download" within their terms:
<10 tiles, sequential, unique User-Agent) and keep the POI points. Data (c) OpenStreetMap contributors (ODbL),
tiles by OpenFreeMap (c) OpenMapTiles. Output: cache/poi.json"""
import json, math, gzip, os, urllib.request
UA = 'pixel-fog-map-prototype/0.2 (offline tile download)'
BBOX = (-123.1300, 49.2688, -123.0930, 49.2942)      # lon0, lat0, lon1, lat1 of the map square


def get(url):
    r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip'}), timeout=30)
    b = r.read()
    return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b


def fields(b):
    i, n = 0, len(b)
    def varint():
        nonlocal i
        v = s = 0
        while True:
            c = b[i]; i += 1; v |= (c & 127) << s; s += 7
            if c < 128:
                return v
    while i < n:
        k = varint(); f, w = k >> 3, k & 7
        if w == 0:
            yield f, varint()
        elif w == 2:
            L = varint(); yield f, b[i:i + L]; i += L
        elif w == 5:
            yield f, b[i:i + 4]; i += 4
        elif w == 1:
            yield f, b[i:i + 8]; i += 8


def packed(b):
    out, v, s = [], 0, 0
    for c in b:
        v |= (c & 127) << s; s += 7
        if c < 128:
            out.append(v); v = s = 0
    return out


def value(b):
    for f, v in fields(b):
        if f == 1: return v.decode('utf-8', 'replace')
        if f == 6: return (v >> 1) ^ -(v & 1)
        if f == 7: return bool(v)
        return v


def lonlat(z, x, y, px, py, ext):
    n = 2 ** z
    return ((x + px / ext) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + py / ext) / n)))))


def tile_of(z, lon, lat):
    n = 2 ** z
    return (int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n))


tj = json.loads(get('https://tiles.openfreemap.org/planet'))
tpl = tj['tiles'][0]
x0, y0 = tile_of(14, BBOX[0], BBOX[3]); x1, y1 = tile_of(14, BBOX[2], BBOX[1])
print(tpl, 'tiles', x0, x1, y0, y1, (x1 - x0 + 1) * (y1 - y0 + 1))
pois = []
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        data = get(tpl.format(z=14, x=x, y=y))
        open(f'cache/14_{x}_{y}.pbf', 'wb').write(data)
        for f, layer in fields(data):
            if f != 3:
                continue
            lf = list(fields(layer))
            name = next(v for k, v in lf if k == 1).decode()
            if name != 'poi':
                continue
            keys = [v.decode() for k, v in lf if k == 3]
            vals = [value(v) for k, v in lf if k == 4]
            ext = next((v for k, v in lf if k == 5), 4096)
            for k, feat in lf:
                if k != 2:
                    continue
                ff = dict(fields(feat))
                t = packed(ff.get(2, b''))
                props = {keys[t[i]]: vals[t[i + 1]] for i in range(0, len(t), 2)}
                g = packed(ff.get(4, b''))
                if ff.get(3) != 1 or len(g) < 3:
                    continue
                px = (g[1] >> 1) ^ -(g[1] & 1); py = (g[2] >> 1) ^ -(g[2] & 1)
                if not (0 <= px < ext and 0 <= py < ext):
                    continue
                lon, lat = lonlat(14, x, y, px, py, ext)
                if BBOX[0] <= lon <= BBOX[2] and BBOX[1] <= lat <= BBOX[3]:
                    pois.append(dict(name=props.get('name'), cls=props.get('class'), sub=props.get('subclass'),
                                     rank=props.get('rank'), lon=round(lon, 6), lat=round(lat, 6)))
json.dump(pois, open('cache/poi.json', 'w'), ensure_ascii=False)
import collections
print(len(pois), collections.Counter(p['cls'] for p in pois).most_common(25))
