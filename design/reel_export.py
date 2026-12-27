import json,math,random,base64,io
from PIL import Image,ImageDraw,ImageFilter,ImageChops
import numpy as np
src=open('styles.py').read()
exec(src.split("def mask(draw):")[0].replace("S=1400;span=3100","S=2048;span=2400").replace("CLA,CLO=49.2865,-123.1235","CLA,CLO=49.2825,-123.1140"))
def mk(fn):
    m=Image.new('L',(S,S),0);fn(ImageDraw.Draw(m));return m
mask=mk;exec(src[src.index("park=mask("):src.index("walk=mask(")])
random.seed(9);rng=np.random.default_rng(9);INK=(43,26,20)
def paint(c,a=22):
    n=np.array(Image.fromarray((rng.random((128,128))*255).astype('uint8')).resize((S,S),Image.BICUBIC),float)/255-.5
    return Image.fromarray(np.clip(np.array(c,float)+n[...,None]*a*2,0,255).astype('uint8'))
def fill(im,m,c):im.paste(paint(c),(0,0),m)
im=paint((222,196,138));fill(im,water.filter(ImageFilter.MaxFilter(11)),INK);fill(im,water,(52,118,122))
for r in(27,53):
    e=water.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(r/2)).point(lambda v:255 if v>240 else 0)
    fill(im,ImageChops.subtract(e.filter(ImageFilter.MaxFilter(5)),e),(160,196,170))
fill(im,park,(122,142,72));g=ImageDraw.Draw(im);w=np.array(water.filter(ImageFilter.MinFilter(9)))
for _ in range(700):
    x,y=random.randrange(30,S-30),random.randrange(10,S-10)
    if w[y,x]:g.arc((x-14,y-6,x,y+6),20,160,fill=(225,226,192),width=2);g.arc((x,y-6,x+14,y+6),20,160,fill=(225,226,192),width=2)
pw=np.array(park)
for _ in range(2600):
    x,y=random.randrange(10,S-10),random.randrange(10,S-10)
    if pw[y,x]:g.ellipse((x-6,y-8,x+6,y+4),fill=(68,100,56),outline=INK,width=2)
rd=[e for e in els if e['type']=='way' and e.get('tags',{}).get('highway') in('residential','unclassified','primary','secondary','tertiary','trunk')]
for wd,c in((17,INK),(11,(244,226,182))):
    for e in rd:g.line([P(p['lon'],p['lat']) for p in e['geometry']],fill=c,width=wd,joint='curve')
buf=io.BytesIO();im.save(buf,'JPEG',quality=78)
bs=[]
for h,q in B:
    c=[sum(p[0] for p in q)/len(q),sum(p[1] for p in q)/len(q)]
    if math.hypot(c[0]-S/2,c[1]-S/2)>S*.49:continue
    a=abs(sum(x0*y1-x1*y0 for (x0,y0),(x1,y1) in zip(q,q[1:]))/2)
    if a<90:continue
    # thin out collinear points
    o=[q[0]]
    for i in range(1,len(q)-1):
        (ax,ay),(bx,by),(cx,cy)=o[-1],q[i],q[i+1]
        if abs((bx-ax)*(cy-ay)-(by-ay)*(cx-ax))>math.hypot(cx-ax,cy-ay)*3:o.append(q[i])
    if len(o)<3:continue
    bs.append([round(h),random.randrange(6),[int(v) for p in o for v in p]])
PT=lambda lo,la:[round(v) for v in P(lo,la)]
spots=[PT(-123.10889,49.28438),PT(-123.10409,49.28339),PT(-123.10478,49.28044),PT(-123.1082,49.2812)]
path=[[round(x),round(y)] for x,y in pa[::2] if math.hypot(x-S/2,y-S/2)<S*.44]
json.dump(dict(S=S,ppm=S/span*.82 if False else S/2400,tex='data:image/jpeg;base64,'+base64.b64encode(buf.getvalue()).decode(),b=bs,path=path,spots=spots),open('../reel/data.json','w'),separators=(',',':'))
print(len(bs),len(path),spots)
