import json,math,sys
import numpy as np
from PIL import Image,ImageDraw
G=sys.argv[1]; OUT=sys.argv[2]
LA0,LA1,LO0,LO1=49.2668,49.3190,-123.1675,-123.0885
W=960; mx=(LO1-LO0)*111320*math.cos(math.radians(49.29))/W
H=int((LA1-LA0)*111200/mx*0.82); PAD=56
print('m/px',mx,'grid',W,H)
P=lambda lo,la:((lo-LO0)/(LO1-LO0)*W,(LA1-la)/(LA1-LA0)*H)
rng=np.random.default_rng(7)
els=json.load(open(G+'/osm.json'))['elements']
try:els+=json.load(open(G+'/wood.json'))['elements']
except Exception as e:print('no wood relations',e)
def tag(e,k):return e.get('tags',{}).get(k)
def pts(g):return [P(p['lon'],p['lat']) for p in g]
# land/water: draw coast, flood water
cim=Image.new('L',(W,H),0);d=ImageDraw.Draw(cim)
for e in els:
    if tag(e,'natural')=='coastline':d.line(pts(e['geometry']),fill=1,width=1)
# water lies on the right of an OSM coastline: seed from there
seeds=[]
for e in els:
    if tag(e,'natural')!='coastline':continue
    g=pts(e['geometry'])
    for (x0,y0),(x1,y1) in zip(g,g[1:]):
        L=math.hypot(x1-x0,y1-y0)
        if L<4:continue
        mxx,myy=(x0+x1)/2,(y0+y1)/2; nx,ny=-(y1-y0)/L,(x1-x0)/L  # right side, y down
        s=(int(mxx+nx*3),int(myy+ny*3))
        if 0<=s[0]<W and 0<=s[1]<H:seeds.append(s)
land_s=[]
for e in els:
    if tag(e,'natural')!='coastline':continue
    q=pts(e['geometry'])
    for (x0,y0),(x1,y1) in zip(q,q[1:]):
        L=math.hypot(x1-x0,y1-y0)
        if L<4:continue
        t=(int((x0+x1)/2+(y1-y0)/L*3),int((y0+y1)/2-(x1-x0)/L*3))
        if 0<=t[0]<W and 0<=t[1]<H:land_s.append(t)
# label connected regions, then vote land or water from which side of the coast they sit
lab=np.array(cim).astype(np.int32);lab[lab==1]=-1;im=Image.fromarray(np.where(lab<0,1,0).astype('int32'),mode='I');k=2
for s0 in seeds+land_s:
    if im.getpixel(s0)==0:ImageDraw.floodfill(im,s0,k);k+=1
lab=np.array(im);v=np.zeros(k)
for x,y in seeds:v[lab[y,x]]+=1
for x,y in land_s:v[lab[y,x]]-=1
water=(v[lab]>0)&(lab>1)
print('regions',[(i,int((lab==i).sum()),v[i]) for i in range(2,k) if (lab==i).sum()>800])
def poly(sel,extra=lambda e:True):
    im=Image.new('L',(W,H),0);d=ImageDraw.Draw(im)
    for e in els:
        if not sel(e):continue
        if e['type']=='way' and len(e['geometry'])>2:d.polygon(pts(e['geometry']),fill=1)
        elif e['type']=='relation':
            # join outer rings
            segs=[pts(m['geometry']) for m in e['members'] if m.get('role')!='inner' and 'geometry' in m]
            while segs:
                r=segs.pop(0);ok=True
                while ok and math.dist(r[0],r[-1])>.01:
                    ok=False
                    for i,s in enumerate(segs):
                        if math.dist(r[-1],s[0])<.01:r=r+s[1:];segs.pop(i);ok=True;break
                        if math.dist(r[-1],s[-1])<.01:r=r+s[::-1][1:];segs.pop(i);ok=True;break
                if len(r)>2:d.polygon(r,fill=1)
    return np.array(im)>0
lake=poly(lambda e:tag(e,'natural')=='water')
water|=lake
park=poly(lambda e:tag(e,'leisure') in('park','garden','golf_course') or tag(e,'landuse') in('grass','forest'))&~water
wood=poly(lambda e:tag(e,'natural')=='wood' or tag(e,'landuse')=='forest')&~water
# Stanley Park is forest except its tagged lawns
yy_,xx_=np.mgrid[0:H,0:W];x1,y1=P(-123.117,49.2968);lawn=poly(lambda e:tag(e,'landuse')=='grass' or tag(e,'leisure') in('garden','golf_course','pitch'))
wood|=park&~lawn&(xx_<x1)&(yy_<y1)&~water
beach=poly(lambda e:tag(e,'natural')=='beach')&~lake
pitch=poly(lambda e:tag(e,'leisure')=='pitch')&~water
water&=~beach
rd=Image.new('L',(W,H),0);d=ImageDraw.Draw(rd)
for kinds,v,w in [(('path','footway','cycleway'),1,1),(('residential','unclassified'),2,1),(('tertiary','secondary'),3,2),(('primary','trunk','motorway'),4,2)]:
    for e in els:
        if e['type']=='way' and tag(e,'highway') in kinds:d.line(pts(e['geometry']),fill=v,width=w)
road=np.array(rd)
# elevation
n=2**14;x0,y0=2586,5604
mos=np.zeros((5*256,5*256))
for i in range(5):
    for j in range(5):
        a=np.array(Image.open(f'{G}/e_{x0+i}_{y0+j}.png').convert('RGB')).astype(float)
        mos[j*256:j*256+256,i*256:i*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
lo=LO0+(np.arange(W)+.5)/W*(LO1-LO0);la=LA1-(np.arange(H)+.5)/H*(LA1-LA0)
tx=((lo+180)/360*n-x0)*256;ty=((1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*n-y0)*256
el=mos[np.clip(ty.astype(int),0,1279)[:,None],np.clip(tx.astype(int),0,1279)[None]]
def blur(a,k):
    for _ in range(2):
        for ax in(0,1):
            p=np.pad(a,[(k,k) if i==ax else (0,0) for i in(0,1)],'edge');s=np.cumsum(p,ax);s=np.insert(s,0,0,ax)
            a=(np.take(s,range(2*k+1,s.shape[ax]),ax)-np.take(s,range(0,s.shape[ax]-2*k-1),ax))/(2*k+1)
    return a
land=~water
el=blur(el,3)
noise=blur(rng.random((H,W)),3);noise=(noise-noise.mean())/noise.std()
big=blur(rng.random((H,W)),16);big=(big-big.mean())/big.std()
ter=np.floor(np.clip(el+noise*1.2,0,90)/9)
g=np.where(land,3+ter*3,0).astype(int);g=np.where(beach,1,g)
bridge=water&(road>=3);g=np.where(bridge,7,g)
# buildings
b=json.load(open(G+'/bld.json'))['features'];b.sort(key=lambda f:f['properties'].get('hgt_agl') or 0)
bi=Image.new('I',(W,H),0);d=ImageDraw.Draw(bi);hs=[0]
for f in b:
    h=f['properties'].get('hgt_agl') or 0
    ge=f['geometry']
    if not ge or h<3:continue
    hs.append(h);i=len(hs)-1
    for r in ([ge['coordinates']] if ge['type']=='Polygon' else ge['coordinates']):d.polygon([P(*q) for q in r[0]],fill=i)
bid=np.array(bi);hs=np.array(hs);bid=np.where(water|(road>=2),0,bid)
bh=np.clip(hs[bid]*.21,0,46).astype(int);bh=np.where(bid>0,np.maximum(bh,2),0)
print('buildings',len(hs),'tallest',hs.max(),'water%',water.mean())
h=g+bh
# shadows, light from upper left
sh=np.zeros((H,W),bool)
for k in range(1,44):
    dy=k//2;s=np.zeros_like(h);s[dy:,k:]=h[:H-dy,:W-k];sh|=(s>h+k*.95)
C=lambda s:np.array([int(s[i:i+2],16) for i in(0,2,4)],float)
def ramp(cols,t):
    cols=np.array([C(x) for x in cols]);return cols[np.clip(t,0,len(cols)-1).astype(int)]
top=np.zeros((H,W,3));side=np.zeros((H,W,3))
gr=ramp(['59651f','6d7a24','86892a','a5942f'],np.floor(1.4+big*.8+noise*.55))
city=ramp(['8a7a52','a08a5a','b39662','c4a26b'],np.floor(1.5+noise*.8+big*.4))
forest=ramp(['2f4a35','3c5838','4d6636'],np.floor(1+noise*.9))
wat=ramp(['262c58','2c3463','333d70','3c497d'],np.floor(1.4+noise*.5+big*.5))
top[:]=city;top[park]=gr[park];top[wood]=forest[wood]
top[pitch]=C('8f9a34');top[beach]=ramp(['e2b577','efc98c'],np.floor(.6+noise*.6))[beach]
for v,cx in((1,'c9a878'),(2,'d8bb8c'),(3,'ecd3a4'),(4,'f6dfb0')):top[road==v]=C(cx)
top[water]=wat[water]
# shallows
near=blur(land.astype(float),4)
top[water&(near>.12)]=C('3f5287');top[water&(near>.3)]=C('5170a0')
top[bridge]=C('f0c890')
side[:]=C('b46f55');side[beach]=C('c58f62');side[bridge]=C('7a4a62')
kind=(np.arange(len(hs))*7919)%5
low=ramp(['c9785a','d99a6c','b8655a','e0b080','a86f78'],kind[bid]);hi=ramp(['e8d7cf','cfd3e0','f0dcc0','b9c6dc','e3c3c4'],kind[bid])
tall=hs[bid]>24
t=np.where(tall[...,None],hi,low);m=bid>0;top[m]=t[m]
sd=np.where(tall[...,None],ramp(['5f7fa6','6f8bb0','8c7f98','55769c','7f8fb4'],kind[bid]),low*.62+C('40305c')*.25);side[m]=sd[m]
# roof edge light
edge=m&((np.roll(bid,1,0)!=bid)|(np.roll(bid,1,1)!=bid));top[edge]=np.minimum(255,top[edge]*1.12+10)
# terrace rim
up=np.roll(g,-1,0);rim=(g>up)&land&~m&(road==0);top[rim]=top[rim]*.5+C('f2b77c')*.5
flat=top.copy()
top=np.where((sh&~water)[...,None],top*np.array([.56,.52,.74])+np.array([8,4,20]),top)
top=np.where((sh&water)[...,None],top*.8,top)
if len(sys.argv)>3:
    exec(open(sys.argv[3]).read());sys.exit()
Hh=H+PAD
img=np.zeros((Hh,W,3));z=np.zeros((Hh,W),int)
# trees
tr=[]
for y in range(0,H,2):
    for x in range(int(rng.integers(0,3)),W,3):
        yy=min(H-1,y+int(rng.integers(0,2)));xx=min(W-1,x+int(rng.integers(0,3)))
        if water[yy,xx] or beach[yy,xx] or bh[yy,xx] or road[yy,xx] or pitch[yy,xx]:continue
        r=rng.random()
        if wood[yy,xx]:
            if r<.62:tr.append((yy,xx,'c' if rng.random()<.86 else 'r'))
        elif park[yy,xx]:
            if r<.13+.12*(big[yy,xx]>.3):tr.append((yy,xx,'r' if rng.random()<.72 else 'c'))
        elif r<.17:tr.append((yy,xx,'r'))
print('trees',len(tr))
rows={}
for y,x,k in tr:rows.setdefault(y,[]).append((x,k))
con=[['173c44','22525099'[:6],'35705a'],['1b4348','2a5d55','4a8560'],['14343f','1f4a4c','2e6452']]
rnd=[['5c5a22','8b8a2c','b9ab3c'],['8a4a1e','cf7a22','f0a63a'],['9a5a20','d99a2c','f5c84e'],['3b5a30','5f7f35','8ea445'],['8c2f6c','d9559f','f79ac6']]
def px(y,x,c,hz):
    if 0<=y<Hh and 0<=x<W:img[y,x]=c;z[y,x]=hz
for y in range(H):
    hr=h[y];gr0=g[y];mxh=hr.max();xs=np.arange(W)
    fr=y+PAD-hr
    for k in range(1,mxh+1):
        a=k<=hr
        if y+1<H:a&=(k<=hr)  # full column, later rows cover it
        r=fr+k;xa=xs[a];ra=np.clip(r[a],0,Hh-1)
        col=side[y][a].copy();lvl=hr[a]-k
        isb=(lvl>=gr0[a])&(bh[y][a]>0)
        # windows
        win=isb&tall[y][a]&((lvl-gr0[a])%3==1)&((xa+bid[y][a])%2==0);col[win]=col[win]*.55+C('ffd98a')*.45
        dk=isb&~win&((lvl-gr0[a])%3==0);col[dk]*=.86
        cl=~isb;col[cl]*=np.where(((xa[cl]*3+lvl[cl]*5)%7)<2,.82,1.0)[:,None]
        low1=cl&(lvl<=1);col[low1]=col[low1]*.5+C('5b3c66')*.5
        img[ra,xa]=col;z[ra,xa]=np.where(isb,lvl-gr0[a],0)
    img[np.clip(fr,0,Hh-1),xs]=top[y];z[np.clip(fr,0,Hh-1),xs]=bh[y]
    for x,k in rows.get(y,()):
        by=y+PAD-hr[x];dim=.72 if sh[y,x] else 1
        if k=='c':
            p=[C(q)*dim for q in con[rng.integers(3)]];s=int(rng.integers(6,10))
            for i in range(s):
                w=(i*2//5) if i<s-1 else 0
                for q in range(-w,w+1):px(by-s+1+i,x+q,p[2] if q<0 and i%2==0 else p[1] if q<=0 else p[0],s-i)
        else:
            q0=rng.random();w0=[3,1,2,0] if not park[y,x] else [0,3,1,2]
            i0=4 if q0<.05 else w0[int(q0*7)%4];p=[C(q)*dim for q in rnd[i0]]
            for dy,ws in enumerate([(-1,0),(-1,1),(-2,1),(-1,1)] if rng.random()<.6 else [(-1,0),(-1,1),(-1,0)]):
                for q in range(ws[0],ws[1]+1):px(by-3+dy,x+q,p[2] if q<0 and dy<2 else p[1] if q<1 else p[0],4-dy)
img=np.clip(img,0,255).astype('uint8')
im=Image.fromarray(img).quantize(96,method=Image.Quantize.MEDIANCUT,dither=0);im.save(OUT+'/map.png',optimize=True)
# data: R class(0 water 60 land 120 road 180 building) at ground grid; G ground height*4 ; B height above ground at screen pixel, all in Hh rows
cls=np.where(water,0,60);cls=np.where(m,180,cls);cls=np.where((road>0)|bridge,120,cls)
D=np.zeros((Hh,W,3),'uint8');D[:H,:,0]=cls;D[:H,:,1]=np.clip(g*4,0,255);D[...,2]=np.clip(z*5,0,255)
Image.fromarray(D).save(OUT+'/data.png',optimize=True)
json.dump(dict(W=W,H=H,PAD=PAD,mx=mx,b=[LA0,LA1,LO0,LO1]),open(OUT+'/meta.json','w'))
im.convert('RGB').crop((0,PAD,W,Hh-14)).resize((W*2,(H-14)*2),0).save(OUT+'/vancouver-pixel-map.png')
im.convert('RGB').resize((W*2,Hh*2),0).crop((700,700,1920,1700)).save(OUT+'/crop.png')
