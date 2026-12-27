import sys,glob,json,math,gzip,heapq,collections
sys.path.append('py');import mapbox_vector_tile as mvt
C=json.load(open('cities.json'));SEG=set()
for f in glob.glob('t/*'):
    _,x,y=f.split('/')[1].split('_');x=int(x);y=int(y)
    d=mvt.decode(gzip.decompress(open(f,'rb').read()),default_options={'y_coord_down':True})
    L=d.get('transportation')
    if not L:continue
    E=L['extent']
    def ll(p):
        lo=(x+p[0]/E)/16384*360-180;la=math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+p[1]/E)/16384))))
        return (round(lo,4),round(la,4))
    for ft in L['features']:
        if ft['properties'].get('class') not in('minor','secondary','tertiary','primary','pedestrian') or ft['properties'].get('brunnel'):continue
        g=ft['geometry'];ls=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
        for l in ls:
            q=[ll(p) for p in l]
            for a,b in zip(q,q[1:]):
                if a!=b:SEG.add((min(a,b),max(a,b)))
# roads in the tiles cross without a shared point, so add one at every crossing
S=list(SEG);grid=collections.defaultdict(list);cuts=collections.defaultdict(list)
for i,(a,b) in enumerate(S):
    for gx in range(int(min(a[0],b[0])*500),int(max(a[0],b[0])*500)+1):
        for gy in range(int(min(a[1],b[1])*500),int(max(a[1],b[1])*500)+1):
            for j in grid[gx,gy]:
                c,d=S[j];r=(b[0]-a[0],b[1]-a[1]);q=(d[0]-c[0],d[1]-c[1]);den=r[0]*q[1]-r[1]*q[0]
                if abs(den)<1e-14:continue
                t=((c[0]-a[0])*q[1]-(c[1]-a[1])*q[0])/den;u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den
                if -.04<=t<=1.04 and -.04<=u<=1.04:
                    p=(round(a[0]+r[0]*t,5),round(a[1]+r[1]*t,5));cuts[i].append((t,p));cuts[j].append((u,p))
            grid[gx,gy].append(i)
G=collections.defaultdict(set)
for i,(a,b) in enumerate(S):
    c=[a]+[p for _,p in sorted(set(cuts[i]))]+[b]
    for u,v in zip(c,c[1:]):
        if u!=v:G[u].add(v);G[v].add(u)
# keep the biggest connected piece
seen=set();comps=[]
for n in G:
    if n in seen:continue
    comp=[n];seen.add(n)
    for u in comp:
        for v in G[u]:
            if v not in seen:seen.add(v);comp.append(v)
    comps.append(comp)
def M(a,b):return math.hypot((a[0]-b[0])*111320*math.cos(math.radians(a[1])),(a[1]-b[1])*111200)
def near(p):return min(best,key=lambda n:M(n,p))
def astar(s,e):
    D={s:0};pr={};pq=[(0,s)]
    while pq:
        _,u=heapq.heappop(pq)
        if u==e:break
        for v in G[u]:
            n=D[u]+M(u,v)
            if n<D.get(v,1e18):D[v]=n;pr[v]=u;heapq.heappush(pq,(n+M(v,e),v))
    o=[e]
    while o[-1]!=s:o.append(pr[o[-1]])
    return o[::-1]
W={'Vancouver':[(-123.1162,49.2846),(-123.1089,49.2844),(-123.1041,49.2834),(-123.1048,49.2805),(-123.1082,49.2813),(-123.1160,49.2790),(-123.1210,49.2825),(-123.1162,49.2846)],
'New York':[(-73.9880,40.7530),(-73.9840,40.7550),(-73.9800,40.7525),(-73.9855,40.7490),(-73.9920,40.7500),(-73.9880,40.7570)],
'Tokyo':[(139.7016,35.6590),(139.7030,35.6645),(139.7085,35.6670),(139.7110,35.6620),(139.7060,35.6560),(139.6980,35.6580),(139.7016,35.6620)]}
R={}
for n,w in W.items():
    best=max((c for c in comps if abs(c[0][0]-w[0][0])<.1 and abs(c[0][1]-w[0][1])<.1),key=len)
    pts=[min(best,key=lambda q:M(q,p)) for p in w];path=[]
    for a,b in zip(pts,pts[1:]):path+=astar(a,b)[:-1]
    path.append(pts[-1]);R[n]=path;print(n,len(path),round(sum(M(a,b) for a,b in zip(path,path[1:]))),'m')
json.dump(R,open('routes.json','w'))
