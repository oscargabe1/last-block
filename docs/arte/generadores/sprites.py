import numpy as np
from PIL import Image
W,H=32,48
def hx(s): s=s.lstrip('#'); return tuple(int(s[i:i+2],16) for i in (0,2,4))
def ramp(base, k=0.72, hk=1.22):
    b=np.array(hx(base),float)
    return (tuple(np.clip(b*hk+8,0,255).astype(int)), hx(base), tuple((b*k).astype(int)), tuple((b*k*k).astype(int)))
class S:
    def __init__(s): s.px=np.zeros((H,W,4),np.uint8)
    def set(s,x,y,c):
        if 0<=x<W and 0<=y<H: s.px[y,x,:3]=c; s.px[y,x,3]=255
    def rect(s,x0,y0,x1,y1,base,shade=True,round_=False,lightcol=None):
        r=ramp(base) if isinstance(base,str) else base
        w=x1-x0+1
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                if round_ and (y in(y0,y1)) and (x in(x0,x1)): continue
                t=(x-x0)/max(w-1,1)
                c=r[1]
                if shade:
                    if t>0.62: c=r[2]
                    if x==x0 or y==y0: c=r[0]
                    if t>0.9 and w>3: c=r[3] if w>5 else r[2]
                s.set(x,y,c)
    def pix(s,pts,c):
        c=hx(c) if isinstance(c,str) else c
        for x,y in pts: s.set(x,y,c)
    def hline(s,x0,x1,y,c):
        s.pix([(x,y) for x in range(x0,x1+1)],c)
    def vline(s,x,y0,y1,c):
        s.pix([(x,y) for y in range(y0,y1+1)],c)
    def outline(s,col='#0c0a10'):
        a=s.px[:,:,3]>0
        out=s.px.copy()
        oc=np.array(hx(col))
        for y in range(H):
            for x in range(W):
                if a[y,x]: continue
                nb=[(x+1,y),(x-1,y),(x,y+1),(x,y-1)]
                hit=[(X,Y) for X,Y in nb if 0<=X<W and 0<=Y<H and a[Y,X]]
                if hit:
                    X,Y=hit[0]; c=s.px[Y,X,:3].astype(float)
                    out[y,x,:3]=(c*0.25+oc*0.75).astype(np.uint8); out[y,x,3]=255
        s.px=out
    def img(s,scale=1):
        im=Image.fromarray(s.px,'RGBA')
        return im.resize((W*scale,H*scale),Image.NEAREST) if scale>1 else im

def body(s,skin,top,pants,boots,arms=None,hair=None,hairstyle='short',pantsW=False):
    arms=arms or top
    # legs (stance)
    s.rect(10,30,15,42,pants); s.rect(16,30,21,42,pants)
    s.vline(15,34,42,ramp(pants)[3]); s.vline(16,34,42,ramp(pants)[2])
    s.hline(11,20,30,ramp(pants)[1])
    s.rect(9,42,15,46,boots); s.rect(16,42,22,46,boots)
    s.hline(9,15,46,ramp(boots)[3]); s.hline(16,22,46,ramp(boots)[3])
    for y in (34,35): s.px[y,15,3]=0; s.px[y,16,3]=0
    for y in range(36,47): s.px[y,15,3]=0;
    # torso tapered
    s.rect(9,16,22,20,top); s.rect(10,21,21,24,top); s.rect(11,25,20,29,top)
    s.pix([(9,16),(22,16)],ramp(top)[2]); s.px[16,9,3]=0; s.px[16,22,3]=0
    # arms
    s.rect(6,17,8,24,arms); s.rect(23,17,25,24,arms)
    s.rect(7,24,9,28,arms); s.rect(22,24,24,28,arms)
    s.rect(7,28,9,31,skin); s.rect(22,28,24,31,skin)
    s.pix([(8,31),(23,31)],ramp(skin)[2])
    # neck
    s.rect(14,14,17,16,skin)
    # head
    s.rect(12,5,19,13,skin,round_=True); s.rect(13,14,18,14,skin)
    sr=ramp(skin)
    # eyes / face
    s.pix([(14,10),(17,10)],'#1a1216'); s.pix([(14,9),(17,9)],sr[2])
    s.pix([(15,12),(16,12)],sr[2]); s.pix([(18,11),(19,11)],sr[2])
    s.pix([(15,13),(16,13)],sr[3])
    if hair:
        hr=ramp(hair)
        if hairstyle=='short':
            s.rect(12,4,19,7,hair,round_=True); s.pix([(12,8),(19,8),(19,9)],hr[2])
        elif hairstyle=='slick':
            s.rect(11,3,19,7,hair,round_=True); s.vline(11,7,13,hr[1]); s.vline(12,8,14,hr[2]); s.pix([(19,8)],hr[2])
            s.vline(10,9,16,hr[2]); s.vline(11,14,17,hr[2])
        elif hairstyle=='pony':
            s.rect(12,3,19,7,hair,round_=True); s.vline(12,8,11,hr[2]); s.pix([(19,8),(19,9)],hr[2])
            s.rect(20,5,22,8,hair); s.vline(21,9,19,hr[1]); s.vline(22,9,17,hr[2]); s.vline(20,9,13,hr[2])

def kane():
    s=S(); body(s,'#c98d68','#3f4a2c','#33382a','#2a2420',arms='#4d5a35',hair='#2b2119')
    vest=ramp('#2c3322')
    s.rect(11,17,20,27,'#2c3322')
    for x in (12,15,18): s.rect(x,21,x+1,24,'#454f33')
    s.hline(11,20,26,'#1c2016'); s.pix([(13,18),(18,18)],'#56603c')
    # patch shoulder
    s.pix([(7,19),(8,19),(7,20),(8,20)],'#7a2a24')
    # belt + holster
    s.hline(10,21,29,'#1c1a16'); s.pix([(15,29),(16,29)],'#8a7a4a')
    s.rect(19,31,21,35,'#1f1d1a')
    # rifle diagonal
    for i in range(20):
        x=4+i; y=32-i//2
        s.set(x,y,hx('#5a5f66')); s.set(x,y+1,hx('#24272b')); s.set(x,y+2,hx('#16181b'))
    s.rect(2,31,5,35,'#4a3826'); s.pix([(12,31),(12,32),(13,33)],'#24272b'); s.pix([(24,21),(25,21),(26,20)],'#5a5f66')
    # stubble
    s.pix([(14,13),(17,13),(18,12)],'#9e6b4e')
    s.outline(); return s

def brooks():
    s=S(); body(s,'#6b4430','#2e4d7a','#1e2a40','#141418',arms='#3a5d8e')
    # cap
    s.rect(11,3,20,6,'#1b2740',round_=True); s.hline(13,21,7,'#0f1626'); s.pix([(15,4),(16,4)],'#c9a640')
    # badge, tie, pockets
    s.pix([(13,19),(14,19),(13,20)],'#d8b84a'); s.vline(16,17,24,'#121a2a'); s.pix([(15,17),(17,17)],'#d6dbe4')
    s.rect(18,19,20,21,'#284369'); s.pix([(18,19)],'#3f6297')
    s.hline(10,21,28,'#141418'); s.hline(10,21,29,'#1d1d22'); s.pix([(15,28),(16,28)],'#b9b9c0')
    # radio on shoulder, baton
    s.rect(9,17,10,19,'#111111'); s.pix([(9,16)],'#333333')
    s.vline(22,30,38,'#0e0e12'); s.vline(23,31,37,'#26262c')
    # pistol holster
    s.rect(19,30,21,33,'#101014')
    s.pix([(18,12)],'#4e3022')
    s.outline(); return s

def moreau():
    s=S(); body(s,'#d9b39a','#16161c','#121216','#0a0a0c',arms='#1c1c24',hair='#120f10',hairstyle='slick')
    # shirt v + tie
    s.pix([(15,16),(16,16),(15,17),(16,17),(15,18),(16,18),(16,19)],'#dcdde3'); s.vline(16,17,23,'#101014'); s.pix([(15,17)],'#c8c9d0')
    # lapels
    s.pix([(14,16),(14,17),(17,17),(17,18),(14,18),(13,19)],'#2a2a34')
    s.hline(10,21,28,'#0c0c0f')
    # beard
    s.pix([(13,13),(14,13),(15,14),(16,14),(17,13),(18,13),(18,12),(13,12)],'#2a1d18')
    # pistol w/ silencer in right hand
    s.rect(23,29,25,31,'#2a2a30'); s.vline(25,32,38,'#3a3a42'); s.vline(26,32,37,'#1f1f25')
    s.outline(); return s

def cruz():
    s=S(); body(s,'#c4906c','#304a63','#5a4a36','#2a201a',arms='#c4906c',hair='#3a1f16',hairstyle='pony')
    # tank top / tactical top with harness
    s.rect(11,17,20,25,'#2a4058'); s.vline(12,17,27,'#191612'); s.vline(19,17,27,'#191612'); s.hline(12,19,22,'#191612')
    s.pix([(15,22),(16,22)],'#9a8a5a')
    # fingerless gloves
    s.rect(7,27,9,30,'#22201e'); s.rect(22,27,24,30,'#22201e')
    # belt + thigh holsters
    s.hline(10,21,28,'#1e1914'); s.hline(10,21,29,'#2c241c')
    s.rect(10,32,12,36,'#1a1612'); s.rect(19,32,21,36,'#1a1612'); s.hline(10,12,34,'#3a3028'); s.hline(19,21,34,'#3a3028')
    # narrower shoulders: carve
    s.pix([(7,17),(24,17)],(0,0,0)); s.px[17,7,3]=0; s.px[17,24,3]=0
    s.pix([(15,13),(16,13)],'#8e4a40')
    s.outline(); return s

def zombie():
    s=S(); body(s,'#7d8a6a','#5a4c4a','#2f3540','#2a2522',arms='#7d8a6a',hair='#2a2622')
    # torn shirt, blood
    s.pix([(12,24),(13,25),(18,26),(19,25),(11,27)],(0,0,0)); 
    for p in [(12,24),(13,25),(18,26),(19,25),(11,27)]: s.px[p[1],p[0],3]=0
    s.pix([(14,18),(15,19),(15,20),(16,21),(14,21),(13,22)],'#6e1414'); s.pix([(15,18),(16,20)],'#8c1c1c')
    s.pix([(14,10),(17,10)],'#e6e0b0'); s.pix([(15,13),(16,13),(15,12)],'#3a0c0c'); s.pix([(17,12),(18,13)],'#6e1414')
    s.pix([(12,8),(13,9)],'#5a6650')
    # arms raised forward: redraw arms higher
    s.px[17:32,6:10,3]=0; s.px[17:32,22:26,3]=0
    s.rect(7,17,9,22,'#5a4c4a'); s.rect(22,17,24,22,'#5a4c4a')
    s.rect(4,21,9,23,'#7d8a6a'); s.rect(22,20,28,22,'#7d8a6a'); s.pix([(3,21),(3,23),(28,19),(29,21)],'#6a775a')
    s.rect(18,33,20,35,'#7d8a6a')  # ripped pant knee
    s.outline(); return s

if __name__=='__main__':
    import sys
    out=sys.argv[1]
    chars={'kane':kane(),'brooks':brooks(),'moreau':moreau(),'cruz':cruz(),'zombie':zombie()}
    for k,v in chars.items():
        v.img(1).save(f'{out}/{k}.png'); v.img(8).save(f'{out}/{k}_x8.png')
    sheet=Image.new('RGBA',(5*40*6,56*6),(40,40,48,255))
    for i,v in enumerate(chars.values()):
        sheet.alpha_composite(v.img(6),(i*240+(240-192)//2,24))
    sheet.save(f'{out}/sheet.png')
