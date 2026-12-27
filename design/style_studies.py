import json,math
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageFont
import numpy as np
els=json.load(open('../geo/osm.json'))['elements'];bl=json.load(open('../geo/bld.json'))['features'];D=json.load(open('disc.json'))
CLA,CLO=49.2865,-123.1235;kx=111320*math.cos(math.radians(CLA));S=1400;span=3100
def P(lo,la):return ((lo-CLO)*kx/span*S+S/2,(CLA-la)*111200/span*S+S/2)
def path():
    a=D['path'];N=D['N'];c=D['cell'];k=111320*math.cos(math.radians(49.2838))
    return [P(-123.1215+(a[i]+.5-N/2)*c/k,49.2838-(a[i+1]+.5-N/2)*c/111200) for i in range(0,len(a),2)]
pa=path()
# water mask: upscale the already-classified pixel map data
M=json.load(open('meta.json'));d=np.array(Image.open('data.png'))[:M['H'],:,0];LA0,LA1,LO0,LO1=M['b']
w=Image.fromarray(((d==0)*255).astype('uint8'));x0,y0=P(LO0,LA1);x1,y1=P(LO1,LA0)
water=Image.new('L',(S,S),0);water.paste(w.resize((int(x1-x0),int(y1-y0)),Image.BICUBIC),(int(x0),int(y0)))
water=water.filter(ImageFilter.GaussianBlur(4)).point(lambda v:255 if v>127 else 0)
def mask(draw):
    m=Image.new('L',(S,S),0);draw(ImageDraw.Draw(m));return m
roads=lambda wd:mask(lambda g:[g.line([P(p['lon'],p['lat']) for p in e['geometry']],fill=255,width=wd*(2 if e['tags'].get('highway') in('primary','secondary','tertiary','trunk') else 1),joint='curve') for e in els if e['type']=='way' and e.get('tags',{}).get('highway') in('residential','unclassified','primary','secondary','tertiary','trunk')])
park=mask(lambda g:[g.polygon([P(p['lon'],p['lat']) for p in e['geometry']],fill=255) for e in els if e['type']=='way' and e.get('tags',{}).get('leisure') in('park','garden') and len(e['geometry'])>2])
B=[]
for f in bl:
    ge=f['geometry'];h=f['properties'].get('hgt_agl') or 0
    if not ge or h<3:continue
    for r in([ge['coordinates']] if ge['type']=='Polygon' else ge['coordinates']):
        q=[P(*p) for p in r[0]]
        if -60<q[0][0]<S+60 and -60<q[0][1]<S+160:B.append((h,q))
B.sort(key=lambda b:sum(y for _,y in b[1])/len(b[1]))
walk=mask(lambda g:(g.line(pa,fill=255,width=190,joint='curve'),[g.ellipse((x-95,y-95,x+95,y+95),fill=255) for x,y in pa[::8]])).filter(ImageFilter.GaussianBlur(28))
disc=mask(lambda g:g.ellipse((40,40,S-40,S-40),fill=255))
def solid(c):return Image.new('RGB',(S,S),c)
def fill(im,m,c):im.paste(solid(c),(0,0),m)
def glow(im,m,c,r,k=1.0):
    g=m.filter(ImageFilter.GaussianBlur(r)).point(lambda v:min(255,int(v*k)))
    return ImageChops.screen(im,ImageChops.multiply(solid(c),g.convert('RGB')))
def extrude(g,h,q,side,top,k=.55,edge=None):
    z=h*k;t=[(x,y-z) for x,y in q]
    for (ax,ay),(bx,by) in zip(q,q[1:]):g.polygon([(ax,ay),(bx,by),(bx,by-z),(ax,ay-z)],fill=side)
    g.polygon(t,fill=top,outline=edge)
def mix(a,b,t):return tuple(int(x+(y-x)*t) for x,y in zip(a,b))
def route(im,c,core,wd=9):
    m=mask(lambda g:g.line(pa[:300],fill=255,width=wd,joint='curve'));im=glow(im,m,c,16,2.2);fill(im,m,core);return im

def frost():   # glowing frosted glass
    im=solid((150,196,212));fill(im,water,(62,112,136))
    im=glow(im,ImageChops.subtract(water.filter(ImageFilter.MaxFilter(15)),water),(190,240,255),10,1.5)
    fill(im,roads(5),(196,232,242))
    g=ImageDraw.Draw(im)
    for h,q in B:extrude(g,h,q,mix((120,170,190),(215,245,255),min(1,h/90)),mix((180,218,232),(245,255,255),min(1,h/90)))
    im=im.filter(ImageFilter.GaussianBlur(1.6))
    warm=solid((170,222,240));fill(warm,water,(46,96,128));fill(warm,roads(5),(255,238,214))
    g=ImageDraw.Draw(warm)
    for h,q in B:extrude(g,h,q,(92,160,196),(255,255,255))
    im.paste(warm,(0,0),walk);return route(im,(255,170,120),(255,244,232))
def neon():    # fine glowing lines on black
    im=solid((3,7,11));fill(im,water,(6,24,36))
    im=glow(im,ImageChops.subtract(water.filter(ImageFilter.MaxFilter(7)),water),(120,215,255),9,2)
    for wk,col,fc in((False,(34,66,80),(8,16,22)),(True,(170,232,255),(14,44,60))):
        L=solid((0,0,0));g=ImageDraw.Draw(L)
        for h,q in B:extrude(g,h,q,fc,fc,.55,col)
        fill(L,roads(1),col)
        if wk:im=ImageChops.screen(im,Image.composite(ImageChops.screen(L,L.filter(ImageFilter.GaussianBlur(7))),solid((0,0,0)),walk))
        else:im=ImageChops.screen(im,L)
    return route(im,(90,210,255),(235,252,255),6)
def clay():    # soft matte clay model
    def layer(base,sea,green,st,side,top,hi):
        im=solid(base);fill(im,water,sea);fill(im,park,green);fill(im,roads(6),st)
        sh=mask(lambda g:[g.polygon([(x+h*.5,y+h*.22) for x,y in q],fill=150) for h,q in B]+[g.polygon(q,fill=150) for h,q in B]).filter(ImageFilter.GaussianBlur(7))
        im.paste(ImageChops.multiply(im,solid((120,150,175))),(0,0),sh)
        g=ImageDraw.Draw(im)
        for h,q in B:extrude(g,h,q,side,hi if h>60 else top)
        return im
    im=layer((208,218,224),(150,176,192),(196,210,214),(228,235,238),(170,186,198),(224,231,235),(236,241,244))
    im.paste(layer((236,226,214),(92,170,196),(150,196,160),(255,250,240),(214,140,122),(250,186,160),(255,226,200)),(0,0),walk)
    return route(im,(255,120,90),(255,255,255))
def paper():   # ink-print poster
    im=solid((232,241,243));fill(im,water,(28,74,120))
    for i,r in enumerate((13,31,55)):
        ring=ImageChops.subtract(ImageChops.subtract(water,water.filter(ImageFilter.MinFilter(9)) if False else water.filter(ImageFilter.GaussianBlur(r)).point(lambda v:255 if v>245 else 0)),Image.new('L',(S,S),0))
        edge=ImageChops.subtract(ring.filter(ImageFilter.MaxFilter(3)),ring.filter(ImageFilter.MinFilter(3)))
        fill(im,ImageChops.multiply(edge,water),(120,190,214))
    fill(im,park,(120,180,170));fill(im,roads(3),(150,190,205))
    g=ImageDraw.Draw(im)
    for h,q in B:extrude(g,h,q,(176,206,216),(214,230,234),.35,(130,170,190))
    wk=solid((246,240,226));fill(wk,water,(28,74,120));fill(wk,park,(70,150,128));fill(wk,roads(3),(28,60,96))
    g=ImageDraw.Draw(wk)
    for h,q in B:extrude(g,h,q,(28,74,120),(255,128,96) if h<45 else (255,190,120),.35,(20,40,70))
    im.paste(wk,(0,0),walk.point(lambda v:255 if v>110 else 0));return route(im,(255,255,255),(232,60,60),11)
def finish(im,halo):
    n=np.random.default_rng(1).normal(0,4,(S,S,1));im=Image.fromarray(np.clip(np.array(im)+n,0,255).astype('uint8'))
    out=solid((0,0,0));ring=mask(lambda g:g.ellipse((34,34,S-34,S-34),outline=255,width=12))
    out=glow(out,ring,halo,30,3);out.paste(im,(0,0),disc);fill(out,ring,mix(halo,(255,255,255),.55));return out
fs=[('A  Frosted glass',frost,(170,226,245)),('B  Night lines',neon,(100,200,255)),('C  Soft clay',clay,(190,225,240)),('D  Print poster',paper,(150,215,235))]
W=Image.new('RGB',(1600,1760),(0,0,0));g=ImageDraw.Draw(W)
try:F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',34)
except OSError:F=ImageFont.load_default(34)
for i,(nm,fn,hl) in enumerate(fs):
    x,y=(i%2)*800,(i//2)*880
    W.paste(finish(fn(),hl).resize((800,800),Image.LANCZOS),(x,y+10));g.text((x+400,y+838),nm,font=F,fill=(225,242,248),anchor='mm')
W.save('styles.png')
