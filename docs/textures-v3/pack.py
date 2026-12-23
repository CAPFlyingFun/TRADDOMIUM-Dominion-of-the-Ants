# Colour and height into one WebP a size: red, green, blue, and the height where see-through would be (half to full,
# so that no browser can round the colour away). Three are drawn here with true heights; the rest get theirs from the
# picture by Local Texture Lab v0.4's own Convert, at its usual settings. Run it where make.py was run: python3 pack.py,
# or with names (python3 pack.py moss) for only those.
import cv2, numpy as np, os, io, sys, subprocess
from PIL import Image
R=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../..'); OUT=R+'/public/tex/env'
T=[('ultra-low',128),('low',256),('medium',512),('high',1024),('ultra',2048)]
srgb=lambda l:np.clip(np.where(l<=.0031308,l*12.92,1.055*np.maximum(l,1e-9)**(1/2.4)-.055)*255+.5,0,255).astype(np.uint8)
def git(n,q,at): # a picture as it was before it had a height
    b=subprocess.run(['git','-C',R,'show',f'{at}:public/tex/env/{q}/{n}.webp'],capture_output=True).stdout; return np.array(Image.open(io.BytesIO(b)).convert('RGB'))
def box(a,r): k=2*r+1; return cv2.blur(cv2.copyMakeBorder(a,r,r,r,r,cv2.BORDER_WRAP),(k,k))[r:-r,r:-r]
def convert(rgb): # Texture Lab: generateFromImage + normalizeLevels
    w=rgb.shape[0]; lum=(rgb.astype(np.float32)@np.array([.2126,.7152,.0722],np.float32))/255; broad=box(lum,max(2,round(w/128))); lf,det,con=.62,.35,1.25
    v=lum+(broad-lum)*lf*.72+(lum-broad)*det*1.3; return ((v-.5)*con+.5-.04)/.92 # its levels are stretched to fit below, so a very pale picture isn't cut off
def stretch(h): lo,hi=np.percentile(h,[1,99]); return np.clip((h-lo)/(hi-lo),0,1)
def save(name,q,rgb,h):
    a=np.clip(127.5+h*127.5+.5,128,255).astype(np.uint8); im=Image.fromarray(np.dstack([rgb,a]),'RGBA'); p=f'{OUT}/{q}/{name}.webp'; im.save(p,'WEBP',quality={'ultra':83,'high':87}.get(q,90),alpha_quality={'ultra':32,'high':45}.get(q,60),method=6,exact=True)
    b=np.array(Image.open(p)); err=np.abs(b[...,:3].astype(int)-rgb).mean(); ea=np.abs(b[...,3].astype(int)-a).mean(); return os.path.getsize(p),err,ea
FIRST=['forest-soil','dry-leaf','green-leaf','tree-bark']; SECOND=['lava-rock','grass-blade','tree-foliage','palm-bark','flower-petal']; DRAWN={'sand':'sand','leaf-litter':'litter','moss':'moss'}
tot=dict.fromkeys([q for q,_ in T],0)
for n in [n for n in FIRST+SECOND+list(DRAWN) if len(sys.argv)<2 or n in sys.argv[1:]]:
    row=[]
    if n in DRAWN: m=np.load(DRAWN[n]+'.npy'); H=np.load(DRAWN[n]+'-h.npy').astype(np.float32)
    else:
        get=lambda q:git(n,q,'7ffae64' if n in FIRST else '1f6abe9'); H=stretch(convert(get('ultra'))).astype(np.float32); cv2.imwrite(f'h-{n}.jpg',cv2.resize(H,(500,500),interpolation=cv2.INTER_AREA)*255)
    for q,s in T:
        rgb=srgb(cv2.resize(m,(s,s),interpolation=cv2.INTER_AREA)) if n in DRAWN else get(q); h=cv2.GaussianBlur(cv2.copyMakeBorder(H,8,8,8,8,cv2.BORDER_WRAP),(0,0),.9)[8:-8,8:-8] if s==2048 else cv2.resize(H,(s,s),interpolation=cv2.INTER_AREA)
        size,e,ea=save(n,q,rgb,h); tot[q]+=size; row.append(f'{q} {size//1024}K ±{e:.1f}/{ea:.1f}')
    print(n.ljust(13),' '.join(row))
print({k:f'{v/1048576:.2f} MB' for k,v in tot.items()})
