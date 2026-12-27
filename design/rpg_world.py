# top-down pixel world from real map data. 1 pixel = 1 metre, turned so downtown streets run straight
import json,math,random,base64,collections
from PIL import Image,ImageDraw,ImageFilter,ImageChops
import numpy as np
G='../geo/';random.seed(4)
els=json.load(open(G+'osm.json'))['elements']
CLA,CLO=49.2828,-123.1125;kx=111320*math.cos(math.radians(CLA))
def XY(lo,la):return ((lo-CLO)*kx,(CLA-la)*111200)
# dominant street direction
hist=collections.Counter()
for e in els:
    if e['type']=='way' and e.get('tags',{}).get('highway') in('residential','secondary','tertiary'):
        q=[XY(p['lon'],p['lat']) for p in e['geometry']]
        for a,b in zip(q,q[1:]):
            if math.dist(a,XY(-123.118,49.283))<450:hist[round(math.degrees(math.atan2(b[1]-a[1],b[0]-a[0])))%90]+=math.dist(a,b)
TH=max(hist,key=lambda k:hist[k-1]+hist[k]+hist[k+1]);TH=TH if TH<45 else TH-90
c,s=math.cos(math.radians(-TH)),math.sin(math.radians(-TH));W,H=1600,1900
def P(lo,la):
    x,y=XY(lo,la);return (round(x*c-y*s+W/2),round(x*s+y*c+H/2))
print('turned',TH)
def C(h):return tuple(int(h[i:i+2],16) for i in(0,2,4))
OUT=C('2a1f3d')
def mask(fn):
    m=Image.new('L',(W,H),0);fn(ImageDraw.Draw(m));return m
# water from the coast lines: flood, then vote which side each region is on
big=json.load(open('../gen/meta.json'));D=np.array(Image.open('../gen/data.png'))[:big['H'],:,0]==0;LA0,LA1,LO0,LO1=big['b']
src=Image.fromarray((D*255).astype('uint8'))
# inverse-map every world pixel back onto that water mask
yy,xx=np.mgrid[0:H,0:W];u=xx-W/2;v=yy-H/2;mx_=u*c+v*s;my_=-u*s+v*c
lo=CLO+mx_/kx;la=CLA-my_/111200
ix=((lo-LO0)/(LO1-LO0)*big['W']);iy=((LA1-la)/(LA1-LA0)*big['H'])
sm=np.array(src.resize((big['W']*4,big['H']*4),Image.BILINEAR).filter(ImageFilter.GaussianBlur(5)))
water=sm[np.clip((iy*4).astype(int),0,sm.shape[0]-1),np.clip((ix*4).astype(int),0,sm.shape[1]-1)]>127
water|=np.array(mask(lambda g:[g.polygon([P(p['lon'],p['lat']) for p in e['geometry']],fill=255) for e in els if e['type']=='way' and e.get('tags',{}).get('natural')=='water' and len(e['geometry'])>2]))>0
park=(np.array(mask(lambda g:[g.polygon([P(p['lon'],p['lat']) for p in e['geometry']],fill=255) for e in els if e['type']=='way' and (e.get('tags',{}).get('leisure') in('park','garden','pitch') or e.get('tags',{}).get('landuse') in('grass','forest') or e.get('tags',{}).get('natural')=='wood') and len(e['geometry'])>2]))>0)&~water
rng=np.random.default_rng(4)
def tile(base,dots,n,sz=64):
    t=Image.new('RGB',(sz,sz),C(base));g=ImageDraw.Draw(t)
    for col,shape in dots:
        for _ in range(n):
            x,y=random.randrange(sz-6),random.randrange(sz-4)
            for dx,dy in shape:g.point((x+dx,y+dy),fill=C(col))
    a=Image.new('RGB',(W,H))
    for i in range(0,W,sz):
        for j in range(0,H,sz):a.paste(t,(i,j))
    return a
def paste(img,tex,m):img.paste(tex,(0,0),Image.fromarray((m*255).astype('uint8')) if isinstance(m,np.ndarray) else m)
# ground: city paving
img=tile('d9c9a8',[('cbb894',[(0,0),(1,0)]),('e6d9bb',[(0,0),(0,1)])],70)
paste(img,tile('6fbf5a',[('57a74d',[(0,1),(1,0),(2,1)]),('8ed468',[(0,0),(0,1)]),('ffe27a',[(0,0)]),('5aaa50',[(0,0),(1,0)])],34),park)
paste(img,tile('2f86c9',[('59aee0',[(0,1),(1,0),(2,0),(3,0),(4,1)]),('2878b8',[(0,0),(1,0),(2,0),(3,0),(4,0),(5,0)]),('a6dcf0',[(0,0),(1,0)])],11),water)
wm=Image.fromarray((water*255).astype('uint8'))
for k,col in((15,'45a6d8'),(9,'6fcbe4'),(3,'e8fbff')):
    edge=(np.array(wm)>0)&~(np.array(wm.filter(ImageFilter.MinFilter(k)))>0);img.paste(C(col),(0,0),Image.fromarray((edge*255).astype('uint8')))
# sea wall around the land
lip=water&~np.array(Image.fromarray((water*255).astype('uint8')).transform((W,H),Image.AFFINE,(1,0,0,0,1,-6))).astype(bool)
img.paste(C('8a7596'),(0,0),Image.fromarray((lip*255).astype('uint8')))
g=ImageDraw.Draw(img)
ways=[e for e in els if e['type']=='way' and e.get('tags',{}).get('highway')]
def WID(h):return {'motorway':20,'trunk':20,'primary':20,'secondary':17,'tertiary':15,'residential':11,'unclassified':11}.get(h,0)
for extra,col in((8,'7d6c86'),(6,'f3ead6'),(1,'8f8aa6'),(0,'6d6a89')):
    for e in ways:
        w=WID(e['tags']['highway'])
        if w:
            q=[P(p['lon'],p['lat']) for p in e['geometry']];g.line(q,fill=C(col),width=w+extra,joint='curve')
            for x,y in q:g.ellipse((x-(w+extra)//2,y-(w+extra)//2,x+(w+extra)//2,y+(w+extra)//2),fill=C(col))
for e in ways:
    h=e['tags']['highway']
    if h in('footway','path','cycleway','pedestrian') and e['tags'].get('name'):
        g.line([P(p['lon'],p['lat']) for p in e['geometry']],fill=C('f3ead6'),width=4)
    if WID(h)>=15:
        q=[P(p['lon'],p['lat']) for p in e['geometry']]
        for a,b in zip(q,q[1:]):
            L=math.dist(a,b)
            for k in range(0,int(L),14):
                t,t2=k/L,min(1,(k+6)/L);g.line((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t2,a[1]+(b[1]-a[1])*t2),fill=C('ffd75e'),width=1)
# sprites
def outline(sp):
    a=np.array(sp);m=a[...,3]>0;n=np.zeros_like(m)
    for ax,d in((0,1),(0,-1),(1,1),(1,-1)):n|=np.roll(m,d,ax)
    a[n&~m]=(*OUT,255);return Image.fromarray(a)
def tree(dark,mid,lit,r):
    sp=Image.new('RGBA',(r*2+6,r*2+12),(0,0,0,0));d=ImageDraw.Draw(sp);cx=r+3
    d.rectangle((cx-2,r*2,cx+1,r*2+7),fill=(*C('7a4a32'),255))
    for x,y,rr in((cx,r+3,r),(cx-r//2,r+r//2+2,r//2+2),(cx+r//2,r+r//2+2,r//2+2)):d.ellipse((x-rr,y-rr,x+rr,y+rr),fill=(*C(dark),255))
    d.ellipse((cx-r+1,3,cx+r-3,r*2-2),fill=(*C(mid),255));d.ellipse((cx-r+3,5,cx+1,r+2),fill=(*C(lit),255))
    for _ in range(r):
        x,y=cx+random.randrange(-r+3,r-2),r+random.randrange(-r//2,r//2);d.point((x,y),fill=(*C(lit),255));d.point((x+1,y+1),fill=(*C(dark),255))
    return outline(sp)
TR=[tree('2e7d4f','4aa652','86d15f',8),tree('276b56','379063','62c072',7),tree('2e7d4f','4aa652','86d15f',6),tree('a3455f','dd6a8a','ffa9bd',7),tree('b5652c','e8933a','ffc75a',7)]
def car(col,vert):
    sp=Image.new('RGBA',(14,10),(0,0,0,0));d=ImageDraw.Draw(sp)
    d.rectangle((1,1,12,8),fill=(*C(col),255));d.rectangle((4,2,8,7),fill=(*C('bfe6f5'),255));d.rectangle((2,2,3,7),fill=(255,255,255,110));d.point((12,2),fill=(255,240,160,255));d.point((12,7),fill=(255,240,160,255))
    sp=outline(sp);return sp.rotate(90,expand=True) if vert else sp
# buildings: three-quarter view, a front wall below each roof
B=[]
for f in json.load(open(G+'bld.json'))['features']:
    ge=f['geometry'];h=f['properties'].get('hgt_agl') or 0
    if not ge or h<3:continue
    for r in([ge['coordinates']] if ge['type']=='Polygon' else ge['coordinates']):
        q=[P(*p) for p in r[0]]
        if -40<q[0][0]<W+40 and -40<q[0][1]<H+80:B.append((h,q))
B.sort(key=lambda b:max(y for _,y in b[1]))
low=[('d95763','a93b4c'),('e8894a','b8602f'),('8a6fc4','624b9a'),('4fae9b','35827a'),('d9a441','a97a28'),('6b8fd6','4a67a8')]
tall=[('e9eef8','9fb3d9'),('cfe4f2','7fa3cc'),('f4e6d8','c3a58e'),('dcd3f0','9d8fc9')]
bm=mask(lambda d:[d.polygon(q,fill=255) for h,q in B])
sh=ImageChops.offset(bm,7,6).filter(ImageFilter.MaxFilter(3))
img.paste(Image.eval(img,lambda v:int(v*.66)),(0,0),ImageChops.subtract(sh,bm))
for h,q in B:
    z=int(5+min(h,110)*.34);isT=h>24;roof,wall=random.choice(tall if isT else low);roof,wall=C(roof),C(wall)
    x0,x1=min(x for x,_ in q),max(x for x,_ in q);y0,y1=min(y for _,y in q),max(y for _,y in q)
    bw,bh=x1-x0+4,y1-y0+z+4
    sp=Image.new('RGBA',(bw,bh),(0,0,0,0));d=ImageDraw.Draw(sp)
    base=[(x-x0+2,y-y0+z+2) for x,y in q];top=[(x,y-z) for x,y in base]
    for k in range(z+1):d.polygon([(x,y-k) for x,y in base],fill=(*wall,255))
    d.polygon(top,fill=(*roof,255))
    a=np.array(sp);isw=(a[...,0]==wall[0])&(a[...,1]==wall[1])&(a[...,2]==wall[2])&(a[...,3]>0)
    gy,gx=np.mgrid[0:bh,0:bw]
    if isT:
        win=isw&(gy%5>=2)&(gx%4>=1)&(gx%4<=2);a[win]=(*C('3d4f7f'),255);a[win&(((gx//4)*7+(gy//5)*13)%5==0)]=(*C('ffe9a0'),255)
    else:
        win=isw&(gy%7>=3)&(gy%7<=4)&(gx%6>=2)&(gx%6<=3);a[win]=(*C('fff0b8'),255)
    isr=(a[...,0]==roof[0])&(a[...,1]==roof[1])&(a[...,2]==roof[2])&(a[...,3]>0)
    if not isT:a[isr&(gy%4==0),:3]=[int(v*.86) for v in roof];a[isr&(gy%4==0)&(gx%7==0),:3]=[int(v*.7) for v in roof]
    edge=isr&~np.roll(isr,1,0);a[edge,:3]=[min(255,int(v*1.18)+25) for v in roof]
    edge2=isr&~np.roll(isr,1,1);a[edge2,:3]=[min(255,int(v*1.12)+15) for v in roof]
    sp=Image.fromarray(a);d=ImageDraw.Draw(sp);d.line(top+[top[0]],fill=(*OUT,255))
    if isT and (x1-x0)>20 and (y1-y0)>20:
        cx,cy=sum(x for x,_ in top)//len(top),sum(y for _,y in top)//len(top)
        d.rectangle((cx-5,cy-4,cx+4,cy+3),fill=(*C('b9c2d6'),255),outline=(*OUT,255));d.rectangle((cx-3,cy-2,cx+1,cy),fill=(*C('8e99b5'),255))
    sp=outline(sp);img.paste(sp,(x0-2,y0-z-2),sp)
# trees and cars go wherever the ground is free
road=np.array(mask(lambda d:[d.line([P(p['lon'],p['lat']) for p in e['geometry']],fill=255,width=WID(e['tags']['highway'])+10) for e in ways if WID(e['tags']['highway'])]))>0
occ=(np.array(ImageChops.lighter(bm,ImageChops.offset(bm,0,-14)).filter(ImageFilter.MaxFilter(9)))>0)|water|road
spots=[(x,y) for y in range(12,H-12,13) for x in range(12,W-12,13)];random.shuffle(spots)
plant=[]
for x,y in spots:
    x+=random.randrange(-4,5);y+=random.randrange(-4,5)
    if occ[y,x]:continue
    r=random.random()
    if park[y,x] and r<.5:plant.append((y,x,random.choice([0,0,1,1,2,3,4])))
    elif not park[y,x] and r<.2:plant.append((y,x,random.choice([2,2,3,4,0])))
for y,x,k in sorted(plant):
    t=TR[k];d=ImageDraw.Draw(img);d.ellipse((x-6,y-2,x+10,y+4),fill=C('4b7f4e') if park[y,x] else C('a89a86'));img.paste(t,(x-t.width//2,y-t.height+4),t)
cars=['ef5b5b','ffd166','4cc9f0','f7f7ff','80ed99','b388eb']
for e in ways:
    if WID(e['tags']['highway'])<11:continue
    q=[P(p['lon'],p['lat']) for p in e['geometry']]
    for a,b in zip(q,q[1:]):
        if math.dist(a,b)<30 or random.random()>.3:continue
        t=random.random();x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t;dx,dy=b[0]-a[0],b[1]-a[1];n=math.hypot(dx,dy)
        sp=car(random.choice(cars),abs(dy)>abs(dx));off=4;px,py=int(x-dy/n*off),int(y+dx/n*off)
        if 8<px<W-8 and 8<py<H-8:img.paste(sp,(px-sp.width//2,py-sp.height//2),sp)
q=img.quantize(128,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE);q.save('map.png',optimize=True)
# street names, route, story spots
names={}
for e in ways:
    n=e['tags'].get('name')
    if n and WID(e['tags']['highway']):
        pp=[P(p['lon'],p['lat']) for p in e['geometry']]
        for a,b in zip(pp,pp[1:]):
            m=((a[0]+b[0])//2,(a[1]+b[1])//2)
            if math.dist(a,b)>45 and all(math.dist(m,o)>420 for o in names.get(n,[])) and 40<m[0]<W-40 and 40<m[1]<H-40:names.setdefault(n,[]).append(m)
lab=[]
for n,ms in names.items():
    for m in ms:
        if all(math.dist(m,(x,y))>75 for x,y,_,_ in lab):
            vert=any(abs(P(p['lon'],p['lat'])[0]-m[0])<15 for e in ways if e['tags'].get('name')==n for p in e['geometry'][:2])
            lab.append((m[0],m[1],n.replace(' Street',' St').replace(' Avenue',' Ave'),0))
ang={}
for e in ways:
    n=e['tags'].get('name')
    pp=[P(p['lon'],p['lat']) for p in e['geometry']]
    for a,b in zip(pp,pp[1:]):ang.setdefault(n,collections.Counter())[abs(b[1]-a[1])>abs(b[0]-a[0])]+=math.dist(a,b)
lab=[(x,y,n,int(ang.get(n.replace(' St',' Street').replace(' Ave',' Avenue'),collections.Counter({False:1})).most_common(1)[0][0])) for x,y,n,_ in lab]
route=[list(P(*p)) for p in json.load(open('../candy/routes.json'))['Vancouver']]
st=[list(P(*p)) for p in[(-123.10889,49.28438),(-123.10409,49.28339),(-123.10478,49.28044),(-123.1082,49.2812)]]
json.dump(dict(W=W,H=H,turn=TH,names=lab,route=route,spots=st,map='data:image/png;base64,'+base64.b64encode(open('map.png','rb').read()).decode()),open('data.json','w'))
img.crop((max(0,st[0][0]-200),st[0][1]-60,max(0,st[0][0]-200)+400,st[0][1]+260)).resize((1200,960),0).save('crop.png')
print(len(B),len(plant),len(lab),route[:3],st)
