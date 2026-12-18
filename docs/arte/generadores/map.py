import numpy as np, sys, functools
from PIL import Image, ImageDraw
sys.path.insert(0,'/tmp/lb/scripts')
import sprites as SP
rng=np.random.default_rng(7)
W,H=960,540
OX,OY=448,-60
def S(x,y,z=0): return (OX+(x-y)*32, OY+(x+y)*16-z)
def hx(s): s=s.lstrip('#'); return np.array([int(s[i:i+2],16) for i in (0,2,4)],float)
img=np.zeros((H,W,3),float)
emis=np.zeros((H,W,3),float)
# ---------- ground ----------
N=22
M=np.full((N,N),'dirt',object)
for x in range(N):
    for y in range(N):
        if y in (8,9): M[y,x]='road'
        elif y in (7,10): M[y,x]='walk'
        elif x==9: M[y,x]='alley'
for x in range(5,9):
    for y in (11,12,13): M[y,x]='grass'
for x in range(15,20):
    for y in range(15,20): M[y,x]='lot'
for y in range(0,7):
    M[y,14]='alley'
for x in range(10,14):
    for y in range(11,16): M[y,x]='wood'
yy,xx=np.mgrid[0:H,0:W].astype(float)
u=(xx-OX)/32; v=(yy-OY)/16
wx=(u+v)/2; wy=(v-u)/2
ix=np.clip(np.floor(wx).astype(int),0,N-1); iy=np.clip(np.floor(wy).astype(int),0,N-1)
fx=wx-np.floor(wx); fy=wy-np.floor(wy)
mat=M[iy,ix]
noise=rng.normal(0,1,(H,W))
cols={'road':'#34363d','walk':'#5d5d63','alley':'#433e3a','grass':'#353d2b','dirt':'#2c2926','lot':'#35373d','wood':'#5a4230'}
for k,c in cols.items():
    m=mat==k; img[m]=hx(c)
img+=noise[...,None]*4
# coarse noise blotches (stains)
blot=np.array(Image.fromarray((rng.random((H//8,W//8))*255).astype(np.uint8)).resize((W,H),Image.BILINEAR),float)/255
img*= (0.86+0.22*blot)[...,None]
m=mat=='walk'; seam=(np.minimum((fx*2)%1,(fy*2)%1)<0.045)&m; img[seam]*=0.7
m=mat=='alley'; seam=(np.minimum((fx*4)%1,(fy*4+ (np.floor(fx*4)%2)*0.5)%1)<0.06)&m; img[seam]*=0.72
m=mat=='wood'; seam=((fy*3)%1<0.08)&m; img[seam]*=0.6
seam=m&(((fx*1.5+np.floor(fy*3)*0.37)%1)<0.03); img[seam]*=0.7
# curb
curb=((mat=='walk')&(((iy==7)&(fy>0.9))|((iy==10)&(fy<0.1)))); img[curb]=hx('#7a7a80')
# lane dashes
lane=(mat=='road')&(np.abs(wy-9)<0.035)&((wx%1.4)<0.7); img[lane]=hx('#8a7a40')
# crosswalk on road at x 9
cw=(mat=='road')&(ix==9)&((wy*5)%1<0.5)&(fx>0.08)&(fx<0.92); img[cw]=img[cw]*0.4+hx('#8a8a8a')*0.6*0.8
# parking stalls
st=(mat=='lot')&((fx<0.04))&(fy<0.85); img[st]=hx('#9a9a9a')*0.7
# grass texture
g=(mat=='grass')&(noise>1.2); img[g]=hx('#4a5236')
# cracks in road
cr=np.array(Image.fromarray((rng.random((H//3,W//3))*255).astype(np.uint8)).resize((W,H),Image.NEAREST),float)
img[(mat=='road')&(cr>250)]*=0.55
# decals: blood, debris, papers
def splat(x,y,r,col='#4a0c0c'):
    sx,sy=S(x,y)
    for _ in range(int(r*r*1.5)):
        a=rng.random()*6.28; d=rng.random()**0.6*r
        px=int(sx+np.cos(a)*d*2); py=int(sy+np.sin(a)*d)
        if 0<=px<W and 0<=py<H: img[py,px]=hx(col)*(0.7+rng.random()*0.5)
for (x,y,r) in [(10.2,8.6,9),(9.4,4.2,7),(13.5,9.6,6),(6.2,8.2,5),(9.5,12.5,8)]: splat(x,y,r)
for _ in range(90):
    x=rng.random()*20; y=rng.random()*20; sx,sy=S(x,y)
    sx=int(sx); sy=int(sy)
    if 0<sx<W-3 and 0<sy<H-2: img[sy:sy+1,sx:sx+2]=hx(rng.choice(['#8a8478','#555048','#6a6050','#3a3632']))
# ---------- drawing helpers ----------
def put(x,y,c,e=None):
    if 0<=x<W and 0<=y<H:
        img[y,x]=c
        emis[y,x]=e if e is not None else 0
def face(x0,y0,x1,y1,h,z0,tex,side):
    # side 'L': face at y=y1 from x0..x1 ; 'R': face at x=x1 from y1..y0
    if side=='L':
        sx0,sy0=S(x0,y1,z0); n=int(round((x1-x0)*32))
        for c in range(n):
            for vv in range(int(h)):
                col,e=tex(c,vv,n); put(int(sx0+c),int(sy0+c//2-vv),col,e)
    else:
        sx0,sy0=S(x1,y1,z0); n=int(round((y1-y0)*32))
        for c in range(n):
            for vv in range(int(h)):
                col,e=tex(c,vv,n); put(int(sx0+c),int(sy0-c//2-vv),col,e)
def top(x0,y0,x1,y1,h,col,edge=None):
    pts=[S(x0,y0,h),S(x1,y0,h),S(x1,y1,h),S(x0,y1,h)]
    im=Image.new('L',(W,H),0); ImageDraw.Draw(im).polygon(pts,fill=255)
    mm=np.array(im)>0
    img[mm]=hx(col)+noise[mm][:,None]*3; emis[mm]=0
    if edge:
        ImageDraw.Draw(im).polygon(pts,fill=0,outline=255); e=np.array(im)>0; img[e]=hx(edge)
def windows_tex(base,kind,floors,shop=False,seed=0,lightness=1.0):
    r=np.random.default_rng(seed); states={}
    B=hx(base)*lightness
    def tex(c,vv,n):
        fl=vv//40; fv=vv%40
        # base material
        if kind=='brick':
            row=vv//4; off=(row%2)*4; bx=(c+off)//8
            col=B*(0.85+0.3*((bx*7+row*13)%5)/5)
            if vv%4==0 or (c+off)%8==0: col=B*0.55
        elif kind=='siding':
            col=B*(0.95 if vv%3 else 0.6)
        else:
            col=B*(0.9+0.1*np.sin(c*0.3)*np.cos(vv*0.2))
            if (c*13)%17==0 and fv>20: col=col*0.8
        # top cornice
        if vv>=floors*40-3: col=B*1.2 if vv==floors*40-1 else B*0.5
        # windows
        wc=(c-6)%20
        if 0<=wc<10 and 12<=fv<30 and c>=4 and c<n-6:
            key=(fl,(c-6)//20)
            if key not in states:
                p=r.random(); states[key]='lit' if p<0.13 else 'board' if p<0.35 else 'broken' if p<0.5 else 'dark'
            s=states[key]
            if fl==0 and shop: s='shutter'
            if wc in (0,9) or fv in (12,29): return B*0.45,None
            if s=='dark': return (hx('#141922') if not (wc==2 and fv>20) else hx('#2a3444')),None
            if s=='lit': return hx('#3a2a18'), (hx('#e0a858')*(0.55 if wc%3 else 0.45))
            if s=='board': return (hx('#4e3c28')*(0.7 if (fv+wc)%5==0 else 1.0)),None
            if s=='broken': return (hx('#0d1016') if (wc*3+fv)%7 else hx('#5a6470')),None
            if s=='shutter': return (hx('#5a5c60') if fv%3 else hx('#3a3c40')),None
        if fl==0 and shop and 2<=c<n-2 and fv<30 and (c//48)%2==0:
            return (hx('#505256') if fv%3 else hx('#36383c')),None
        # door
        if fl==0 and not shop and n>60 and n//2-6<=c<n//2+6 and fv<26:
            return hx('#2a1c14') if c not in (n//2-6,n//2+5) else B*0.4,None
        # grime gradient at bottom
        if vv<8: col=col*(0.7+vv*0.035)
        return col,None
    return tex
objs=[]
def building(x0,y0,x1,y1,floors,kind,base,roof='#26262c',shop=False,seed=0):
    def draw():
        h=floors*40
        face(x0,y0,x1,y1,h,0,windows_tex(base,kind,floors,shop,seed,1.0),'L')
        face(x0,y0,x1,y1,h,0,windows_tex(base,kind,floors,shop,seed+50,0.68),'R')
        top(x0,y0,x1,y1,h,roof,'#3e3e46')
        # roof junk
        r=np.random.default_rng(seed)
        for _ in range(2):
            ax=x0+0.5+r.random()*(x1-x0-1.5); ay=y0+0.5+r.random()*(y1-y0-1.5)
            box(ax,ay,ax+0.7,ay+0.5,10,h,'#55575c')()
    objs.append(((x0,y0,x1,y1),draw))
def box(x0,y0,x1,y1,h,z0,col,colR=None):
    def draw():
        c=hx(col)
        face(x0,y0,x1,y1,h,z0,lambda a,b,n:(c*(0.9 if b%5 else 0.75),None),'L')
        face(x0,y0,x1,y1,h,z0,lambda a,b,n:(c*0.62,None),'R')
        top(x0,y0,x1,y1,h+z0,'#%02x%02x%02x'%tuple((c*1.15).clip(0,255).astype(int)))
    return draw
def obj_box(x0,y0,x1,y1,h,col,z0=0):
    objs.append(((x0,y0,x1,y1),box(x0,y0,x1,y1,h,z0,col)))
def car(x,y,col,along='x',wreck=False):
    L,Wd=(1.9,0.9) if along=='x' else (0.9,1.9)
    def draw():
        for (a,b) in ([(0.25,0),(1.45,0),(0.25,Wd-0.12),(1.45,Wd-0.12)] if along=='x' else [(0,0.25),(0,1.45),(Wd-0.12,0.25),(Wd-0.12,1.45)]):
            box(x+a,y+b,x+a+(0.32 if along=='x' else 0.12),y+b+(0.12 if along=='x' else 0.32),6,0,'#121214')()
        c=hx(col)
        def body(cc,vv,n): 
            if vv==7: return c*1.25,None
            if vv<3: return c*0.5,None
            return c*(0.95 if (cc//3)%9 else 0.7),None
        def bodyR(cc,vv,n):
            if 3<=vv<=5 and (cc<5 or cc>n-6): return (hx('#e8d8a0') if along=='x' else hx('#a02020')),None
            return body(cc,vv,n)[0]*0.65,None
        face(x,y,x+L,y+Wd,9,2,body,'L'); face(x,y,x+L,y+Wd,9,2,bodyR,'R'); top(x,y,x+L,y+Wd,11,'#%02x%02x%02x'%tuple((c*1.1).clip(0,255).astype(int)))
        def glass(cc,vv,n):
            if wreck: return (hx('#101012') if (cc+vv)%4 else hx('#3a3a40')),None
            return (hx('#3c5068') if vv>3 and cc%7>1 else hx('#1c2430')),None
        if along=='x': cb=(x+0.5,y+0.12,x+1.35,y+Wd-0.12)
        else: cb=(x+0.12,y+0.5,x+Wd-0.12,y+1.35)
        face(*cb,7,11,glass,'L'); face(*cb,7,11,lambda a,b,n:(glass(a,b,n)[0]*0.7,None),'R'); top(*cb,18,'#%02x%02x%02x'%tuple((c*0.95).clip(0,255).astype(int)))
    objs.append(((x,y,x+L,y+Wd),draw))
lamps=[]
def lamp(x,y,on=True,col=(1.0,0.66,0.32)):
    def draw():
        sx,sy=S(x,y)
        for z in range(64):
            put(int(sx),int(sy-z),hx('#2a2c30')); put(int(sx+1),int(sy-z),hx('#1a1c20'))
        for i in range(6): put(int(sx+i),int(sy-64),hx('#2a2c30'))
        for i in range(3,8):
            put(int(sx+i),int(sy-62),hx('#d8b070') if on else hx('#333333'), hx('#ffd890') if on else None)
    objs.append(((x,y,x+0.05,y+0.05),draw))
    if on: lamps.append((x,y,col))
sprites_on_map=[]
def actor(x,y,which,flip=False):
    im=np.array(getattr(SP,which)().img(1))
    if flip: im=im[:,::-1]
    def draw():
        sx,sy=S(x,y)
        # shadow
        for dx in range(-7,8):
            for dy in range(-2,3):
                if dx*dx/49+dy*dy/6<1: 
                    px,py=int(sx+dx),int(sy+dy)
                    if 0<=px<W and 0<=py<H: img[py,px]*=0.55
        for j in range(im.shape[0]):
            for i in range(im.shape[1]):
                if im[j,i,3]>0: put(int(sx-16+i),int(sy-46+j),im[j,i,:3].astype(float))
    objs.append(((x,y,x+0.05,y+0.05),draw))
def fence(x0,y0,x1,y1):
    def draw():
        n=int(max(abs(x1-x0),abs(y1-y0))*32)
        for c in range(n):
            t=c/n; x=x0+(x1-x0)*t; y=y0+(y1-y0)*t; sx,sy=S(x,y)
            for z in range(22):
                if c%10==0: put(int(sx),int(sy-z),hx('#5a5c62'))
                elif (c+z)%3==0 and (c-z)%3==0 or z==21: put(int(sx),int(sy-z),hx('#45474c'))
    objs.append(((min(x0,x1),min(y0,y1),max(x0,x1)+0.01,max(y0,y1)+0.01),draw))
# ---------- scene ----------
building(0,1,4,6.8,3,'brick','#6a3428',seed=1,shop=True)
building(4,2,8.8,6.8,2,'siding','#3c4654',seed=2)
building(10,0,13.8,6.8,4,'concrete','#5a5850',seed=3,shop=True)
building(15,2,20,6.8,2,'brick','#5a3a30',seed=4)
building(0,11,4.6,15,2,'concrete','#4a4e48',seed=5,shop=True)
building(5,14,8.8,17,1,'siding','#5c5444',seed=6)
# cutaway interior (roof hidden, as when the survivor enters)
for (a,b,c,d) in [(10,11,13.9,11.15),(10,11,10.15,16)]: obj_box(a,b,c,d,22,'#4e3428')
for (a,b,c,d) in [(10,15.85,11.2,16),(12.2,15.85,13.9,16),(13.75,11,13.9,13),(13.75,14,13.9,16)]: obj_box(a,b,c,d,22,'#4e3428')
obj_box(10.4,11.3,11.6,11.8,12,'#3a3d52'); obj_box(12.2,12.8,13.0,13.6,10,'#4a3420'); obj_box(10.3,13.6,10.8,14.6,24,'#c8c8c0')
obj_box(12.6,11.3,13.5,11.7,16,'#2e2a26')
building(15,11,20,14.4,1,'concrete','#605a50',seed=8,shop=True)
fence(5,11,8.8,11); fence(8.8,11,8.8,14); fence(5,11,5,14)
car(2.2,8.15,'#5a2a26',wreck=True); car(6.0,9.05,'#3a4a5a'); car(15.5,8.1,'#2a2c30',wreck=True)
car(9.1,15.6,'#4a4a3a',along='y'); car(15.6,16.2,'#6a6a70'); car(17.6,16.2,'#3a2a2a',wreck=True)
car(12.6,9.0,'#20304a')  # police
obj_box(9.15,2.4,9.85,3.4,14,'#2c4a34'); obj_box(9.15,12.0,9.85,13.0,14,'#2c4a34')
obj_box(14.15,4.0,14.8,4.6,12,'#3a2e24'); obj_box(8.95,6.9,9.95,7.05,10,'#8a4a20')
for (bx,by) in [(3.6,10.3),(11.2,7.3),(0.6,7.3)]: obj_box(bx,by,bx+0.35,by+0.35,9,'#3a3632')
lamp(3.0,7.2,True); lamp(8.2,10.6,False); lamp(13.0,7.2,True,(0.7,0.85,1.0)); lamp(18.2,10.6,True)
actor(10.6,8.2,'kane')
for (zx,zy) in [(9.4,6.3),(14.4,6.0),(7.3,8.6),(16.4,9.3),(15.0,10.4),(4.2,9.6),(12.0,14.6),(11.6,9.95),(9.5,12.4)]:
    actor(zx,zy,'zombie',flip=zx>10.6)
def cmp(a,b):
    A,B=a[0],b[0]
    ab=A[2]<=B[0]+1e-6 or A[3]<=B[1]+1e-6
    ba=B[2]<=A[0]+1e-6 or B[3]<=A[1]+1e-6
    if ab and not ba: return -1
    if ba and not ab: return 1
    ca=(A[0]+A[2]+A[1]+A[3]); cb=(B[0]+B[2]+B[1]+B[3])
    return -1 if ca<cb else 1
objs.sort(key=functools.cmp_to_key(cmp))
for _,d in objs: d()
# ---------- lighting ----------
light=np.zeros((H,W,3),float)+np.array([0.27,0.31,0.45])
def glow(sx,sy,rx,ry,col,k=1.0):
    d=((xx-sx)/rx)**2+((yy-sy)/ry)**2
    light[:]+= (np.clip(1-d,0,1)**1.6)[...,None]*np.array(col)*k
for (x,y,c) in lamps:
    sx,sy=S(x,y); glow(sx+6,sy+4,150,78,c,1.3); glow(sx+5,sy-50,40,60,c,0.35)
# flashlight cone from kane toward +x (screen down-right)
sx,sy=S(10.6,8.2); ang=np.arctan2(yy-sy,(xx-sx)); dist=np.hypot((xx-sx),(yy-sy)*1.6)
cone=np.clip(1-np.abs(ang-0.45)/0.32,0,1)*np.clip(1-dist/230,0,1)*(dist>4)
light+=cone[...,None]*np.array([0.95,0.95,1.0])*1.1
glow(sx,sy-20,28,30,(0.5,0.5,0.55),0.5)
# police lights
px,py=S(13.4,9.3); glow(px-10,py-14,70,40,(0.9,0.1,0.1),0.55); glow(px+14,py-10,70,40,(0.15,0.3,1.0),0.55)
# lit window spill
em_l=emis.sum(-1)>0
img2=img*light+emis
# fog band
fog=np.array(Image.fromarray((rng.random((H//40,W//40))*255).astype(np.uint8)).resize((W,H),Image.BICUBIC),float)/255
img2+= (fog*14)[...,None]*np.array([0.5,0.6,0.8])
# vignette
vg=np.clip(1-(((xx-W/2)/(W*0.62))**2+((yy-H/2)/(H*0.7))**2),0,1)**0.7
img2*= (0.35+0.65*vg)[...,None]
out=np.clip(img2,0,255).astype(np.uint8)
# slight posterize to keep a pixel-art palette feel
out=(out//6*6).astype(np.uint8)
Image.fromarray(out).save('/tmp/lb/art/map_1x.png')
Image.fromarray(out).resize((W*2,H*2),Image.NEAREST).save('/tmp/lb/art/map_2x.png')
