import json,math,random
from PIL import Image,ImageDraw,ImageFilter,ImageChops
import numpy as np
src=open('styles.py').read()
exec(src.split("def mask(draw):")[0].replace("S=1400;span=3100","S=2000;span=1500").replace("CLA,CLO=49.2865,-123.1235","CLA,CLO=49.2827,-123.1078"))
def mk(fn):
    m=Image.new("L",(S,S),0);fn(ImageDraw.Draw(m));return m
mask=mk
exec(src[src.index("park=mask("):src.index("walk=mask(")])
random.seed(5);rng=np.random.default_rng(5);W,H=900,1600;INK=(43,26,20)
def paint(c,amt=26):
    n=rng.random((125,125));n=np.array(Image.fromarray((n*255).astype('uint8')).resize((S,S),Image.BICUBIC)).astype(float)/255-.5
    return Image.fromarray(np.clip(np.array(c,float)+n[...,None]*amt*2,0,255).astype('uint8'))
def wob(q,a=2.5):return [(x+math.sin(y*.11)*a,y+math.sin(x*.13)*a) for x,y in q]
def fill(im,m,c):im.paste(paint(c),(0,0),m)
im=paint((226,196,132))
ring=water.filter(ImageFilter.MaxFilter(17));fill(im,ring,INK);fill(im,water,(70,136,132))
g=ImageDraw.Draw(im)
w=np.array(water)
for _ in range(520):
    x,y=random.randrange(40,S-40),random.randrange(20,S-20)
    if w[y-12:y+12,x-30:x+30].min()>0:
        g.arc((x-26,y-12,x,y+12),20,160,fill=(232,230,200),width=4);g.arc((x,y-12,x+26,y+12),20,160,fill=(232,230,200),width=4)
fill(im,park,(132,146,76))
roads_=[e for e in els if e['type']=='way' and e.get('tags',{}).get('highway') in('residential','unclassified','primary','secondary','tertiary','trunk')]
for wd,c in((34,INK),(24,(246,229,186))):
    g=ImageDraw.Draw(im)
    for e in roads_:g.line(wob([P(p['lon'],p['lat']) for p in e['geometry']]),fill=c,width=wd,joint='curve')
walls=[(190,72,52),(214,150,52),(62,112,110),(232,210,164),(150,82,72),(108,128,92)]
g=ImageDraw.Draw(im)
for h,q in B:
    q=wob(q,3);z=12+min(h,110)*1.35;c=random.choice(walls);lean=random.uniform(-.09,.09)*z
    g.polygon([(x+z*.35,y+z*.1) for x,y in q]+[],fill=(150,112,76))
    faces=sorted(zip(q,q[1:]),key=lambda e:e[0][1]+e[1][1])
    for (ax,ay),(bx,by) in faces:
        f=c if bx>ax else tuple(int(v*.66) for v in c)
        poly=[(ax,ay),(bx,by),(bx+lean,by-z),(ax+lean,ay-z)];g.polygon(poly,fill=f);g.line(poly+[poly[0]],fill=INK,width=3)
        L=math.hypot(bx-ax,by-ay)
        if bx>ax and L>26:
            for fy in range(22,int(z)-12,28):
                for k in range(12,int(L)-8,22):
                    t=k/L;x=ax+(bx-ax)*t+lean*fy/z;y=ay+(by-ay)*t-fy
                    g.rounded_rectangle((x-5,y-8,x+5,y+7),radius=5,fill=(255,224,128),outline=INK,width=2)
    top=[(x+lean,y-z) for x,y in q];g.polygon(top,fill=tuple(min(255,int(v*1.2)+18) for v in c));g.line(top+[top[0]],fill=INK,width=5,joint='curve')
a=np.array(im,float)+rng.normal(0,9,(S,S,1))
im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
x0,y0=(S-1000)//2,(S-1780)//2
im=im.crop((x0,y0,x0+1000,y0+1780)).resize((720,1280),Image.LANCZOS);im.save('../toon/city.jpg',quality=80)
pt=lambda x,y:[round((x-x0)/1000,4),round((y-y0)/1780,4)]
spots=[pt(*P(-123.10889,49.28438)),pt(*P(-123.10409,49.28339)),pt(*P(-123.10478,49.28044)),pt(*P(-123.1082,49.2812))]
inpath=[pt(*p) for p in pa[::2]];inpath=[p for p in inpath if .14<p[0]<.86 and .1<p[1]<.82]
json.dump(dict(path=inpath,spots=spots),open('../toon/meta.json','w'));print(spots,len(inpath))
