# warm evening city, seen through the glass
import json,math,base64,random
from PIL import Image,ImageDraw,ImageFilter,ImageChops
exec(open("styles.py").read().split("def mask(draw):")[0].replace("S=1400;span=3100","S=1800;span=2500").replace("CLA,CLO=49.2865,-123.1235","CLA,CLO=49.2838,-123.1108"))
src=open('styles.py').read();exec(src[src.index("B=[]"):src.index("walk=mask(")])
W,H=900,1600;random.seed(3)
def mk(fn):
    m=Image.new('L',(S,S),0);fn(ImageDraw.Draw(m));return m
def fill(im,m,c):im.paste(Image.new('RGB',(S,S),c),(0,0),m)
im=Image.new('RGB',(S,S),(30,34,66));fill(im,water,(10,26,52))
def lines(kinds,wd):return mk(lambda g:[g.line([P(p['lon'],p['lat']) for p in e['geometry']],fill=255,width=wd,joint='curve') for e in els if e['type']=='way' and e.get('tags',{}).get('highway') in kinds])
r=lines(('residential','unclassified','primary','secondary','tertiary','trunk'),8)
im=ImageChops.screen(im,ImageChops.multiply(Image.new('RGB',(S,S),(255,130,60)),r.filter(ImageFilter.GaussianBlur(10)).convert('RGB')))
fill(im,r,(255,180,100))
g=ImageDraw.Draw(im)
for h,q in B:
    z=h*.75;warm=random.random()
    for (ax,ay),(bx,by) in zip(q,q[1:]):
        g.polygon([(ax,ay),(bx,by),(bx,by-z),(ax,ay-z)],fill=(58,66,112) if bx>ax else (38,44,82))
        L=math.hypot(bx-ax,by-ay)
        if L>7 and bx>ax:
            for fy in range(5,int(z),7):
                for k in range(3,int(L)-2,6):
                    if random.random()<.38:
                        x=ax+(bx-ax)*k/L;y=ay+(by-ay)*k/L-fy;g.rectangle((x,y,x+2,y+3),fill=(255,206,128) if warm<.75 else (170,225,255))
    g.polygon([(x,y-z) for x,y in q],fill=(104,112,164) if h>45 else (92,80,120),outline=(150,156,205))
glowm=im.point(lambda v:v if v>170 else 0).filter(ImageFilter.GaussianBlur(9));im=ImageChops.screen(im,glowm)
x0,y0=(S-W*1.0)/2,(S-H)/2
im=im.crop((int(x0),int(y0),int(x0)+W,int(y0)+H)).resize((720,1280),Image.LANCZOS)
im.save('../fog/city.jpg',quality=82)
sc=720/W
pt=lambda x,y:[round((x-int(x0))*sc/720,4),round((y-int(y0))*sc/1280,4)]
spots=[pt(*P(-123.10889,49.28438)),pt(*P(-123.10409,49.28339)),pt(*P(-123.10478,49.28044)),pt(*P(-123.1082,49.2812))]
json.dump(dict(path=[pt(*p) for p in pa[::3]],spots=spots),open('../fog/meta.json','w'))
print(spots)
