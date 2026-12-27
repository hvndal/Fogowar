
import heapq,base64,io
N=250;CELL=14.0;CLA,CLO=49.2838,-123.1215
kx=111320*math.cos(math.radians(CLA));ky=111200
def cell(la,lo):return (lo-CLO)*kx/CELL+N/2,(CLA-la)*ky/CELL+N/2
col=np.zeros((N,N,3),'uint8');ht=np.zeros((N,N,3),'uint8');rdc=np.zeros((N,N),int)
con3=['1b4348','2a5d55','35705a'];rn=['cf7a22','d99a2c','b9ab3c','5f7f35','d9559f']
for j in range(N):
    for i in range(N):
        if math.hypot(i+.5-N/2,j+.5-N/2)>N/2-.5:continue
        x,y=P(CLO+(i+.5-N/2)*CELL/kx,CLA-(j+.5-N/2)*CELL/ky);x=int(x);y=int(y)
        if not(0<=x<W-1 and 0<=y<H-1):continue
        w=np.s_[y:y+2,x:x+2]
        if water[w].mean()>.5 and not bridge[w].any():continue   # kind 0 = open glass / water
        r=road[w].max();b_=hs[bid[w]].max();gm=max(1,(g[y,x])*1.2)
        if bridge[w].any():k,hh,c_=1,6,C('f0c890')
        elif r>=2:k,hh,c_=1,gm,C('ecd3a4' if r>=3 else 'd8bb8c')
        elif b_>0:
            q=np.argmax(hs[bid[w]]);yy,xx=y+q//2,x+q%2;k,hh,c_=2,gm+max(4,b_),t[yy,xx]
        elif wood[y,x] and rng.random()<.8:k,hh,c_=3,gm+rng.integers(8,20),C(con3[rng.integers(3)])
        elif park[y,x] and rng.random()<.25 or (not park[y,x] and not beach[y,x] and rng.random()<.22):k,hh,c_=3,gm+rng.integers(5,10),C(rn[rng.integers(5) if rng.random()<.5 else rng.integers(4)])
        else:k,hh,c_=1,gm,flat[y,x]
        if r>=1 and k!=2 or bridge[w].any():rdc[j,i]=max(1,r)
        col[j,i]=np.clip(c_,0,255);ht[j,i]=(k*60,min(255,int(hh)),0)
def near(la,lo):
    a,b=cell(la,lo);J,I=np.nonzero(rdc>=1);q=np.argmin((I+.5-a)**2+(J+.5-b)**2);return int(I[q]),int(J[q])
def astar(s,e):
    D={s:0};pr={};pq=[(0,s)]
    while pq:
        f,u=heapq.heappop(pq)
        if u==e:break
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                v=(u[0]+dx,u[1]+dy)
                if v==u or not(0<=v[0]<N and 0<=v[1]<N) or ht[v[1],v[0],0]==0:continue
                w=math.hypot(dx,dy)*(1 if rdc[v[1],v[0]] else 9 if ht[v[1],v[0],0]!=120 else 25);n=D[u]+w
                if n<D.get(v,1e9):D[v]=n;pr[v]=u;heapq.heappush(pq,(n+math.dist(v,e),v))
    o=[e]
    while o[-1]!=s:o.append(pr[o[-1]])
    return o[::-1]
way=[('',49.2905,-123.1300),('',49.2858,-123.1120),('clock',49.28438,-123.10889),('fire',49.28339,-123.10409),('kee',49.28044,-123.10478),('houdini',49.2812,-123.1082),('',49.2766,-123.1130),('',49.2755,-123.1210),('',49.2800,-123.1240),('',49.2835,-123.1330),('',49.2868,-123.1400),('',49.2895,-123.1370),('',49.2915,-123.1290)]
path=[];ev=[]
c_=[near(a,b) for _,a,b in way]
for i in range(len(c_)-1):
    path+=astar(c_[i],c_[i+1])[:-1]
    if way[i+1][0]:ev.append([way[i+1][0],len(path),*[round(v,1) for v in cell(way[i+1][1],way[i+1][2])]])
def b64(a):
    f=io.BytesIO();Image.fromarray(a).save(f,'PNG',optimize=True);return 'data:image/png;base64,'+base64.b64encode(f.getvalue()).decode()
json.dump(dict(N=N,cell=CELL,col=b64(col),ht=b64(ht),path=[v for p_ in path for v in p_],ev=ev),open(OUT+'/disc.json','w'),separators=(',',':'))
Image.fromarray(col).resize((750,750),0).save(OUT+'/disc_prev.png')
print('path',len(path),ev,'solid cells',int((ht[...,0]>0).sum()),'tallest',ht[...,1].max())
