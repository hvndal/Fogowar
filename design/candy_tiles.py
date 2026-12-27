import math,json,urllib.request,gzip,concurrent.futures as cf
base=json.load(open('tj.json'))['tiles'][0]
C={'Vancouver':(-123.1105,49.2825),'New York':(-73.9880,40.7530),'Tokyo':(139.7030,35.6590)}
def xy(lo,la):n=2**14;return int((lo+180)/360*n),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
def get(u):
    r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'map-prototype','Accept-Encoding':'gzip'}),timeout=30);d=r.read()
    return d if d[:2]==b'\x1f\x8b' else gzip.compress(d,9)
jobs={}
for n,(lo,la) in C.items():
    x,y=xy(lo,la)
    for i in(-1,0,1):
        for j in(-1,0,1):jobs[f't/14_{x+i}_{y+j}']=base.format(z=14,x=x+i,y=y+j)
for r in('0-255','256-511','8192-8447'):jobs[f'f/{r}']=f'https://tiles.openfreemap.org/fonts/Noto%20Sans%20Bold/{r}.pbf'
with cf.ThreadPoolExecutor(8) as ex:
    for k,d in zip(jobs,ex.map(get,jobs.values())):open(k,'wb').write(d)
json.dump(C,open('cities.json','w'))
print(sum(len(open(k,'rb').read()) for k in jobs)//1024,'KB')
