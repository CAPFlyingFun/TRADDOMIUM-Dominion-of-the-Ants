# Every picture at five sizes, and beside each its height in grey (black lowest, white highest), at most 1024 a side.
# Three are drawn here with true heights; the rest get theirs from the picture by Local Texture Lab v0.4's own Convert,
# at its usual settings. Run it where make.py was run: python3 pack.py, or with names (python3 pack.py moss) for only those.
import cv2, numpy as np, os, io, sys, subprocess
from PIL import Image
R=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../..'); OUT=R+'/public/tex/env'
T=[('ultra-low',128),('low',256),('medium',512),('high',1024),('ultra',2048)]
srgb=lambda l:np.clip(np.where(l<=.0031308,l*12.92,1.055*np.maximum(l,1e-9)**(1/2.4)-.055)*255+.5,0,255).astype(np.uint8)
def git(n,q,at): return subprocess.run(['git','-C',R,'show',f'{at}:public/tex/env/{q}/{n}.webp'],capture_output=True,check=True).stdout # the file as it was first put in
def wrap(a,r,f): return f(cv2.copyMakeBorder(a,r,r,r,r,cv2.BORDER_WRAP))[r:-r,r:-r]
def box(a,r): return wrap(a,r,lambda b:cv2.blur(b,(2*r+1,2*r+1)))
def convert(rgb): # Texture Lab: generateFromImage + normalizeLevels
    w=rgb.shape[0]; lum=(rgb.astype(np.float32)@np.array([.2126,.7152,.0722],np.float32))/255; broad=box(lum,max(2,round(w/128))); lf,det,con=.62,.35,1.25
    v=lum+(broad-lum)*lf*.72+(lum-broad)*det*1.3; return ((v-.5)*con+.5-.04)/.92 # its levels are stretched to fit below, so a very pale picture isn't cut off
def stretch(h): lo,hi=np.percentile(h,[1,99]); return np.clip((h-lo)/(hi-lo),0,1)
FIRST=['forest-soil','dry-leaf','green-leaf','tree-bark']; SECOND=['lava-rock','grass-blade','tree-foliage','palm-bark','flower-petal']; DRAWN={'sand':'sand','leaf-litter':'litter','moss':'moss'}
tot={q:[0,0] for q,_ in T}
for n in [n for n in FIRST+SECOND+list(DRAWN) if len(sys.argv)<2 or n in sys.argv[1:]]:
    at='7ffae64' if n in FIRST else '1f6abe9'; row=[]
    if n in DRAWN: m=np.load(DRAWN[n]+'.npy'); H=np.load(DRAWN[n]+'-h.npy').astype(np.float32)
    else: H=stretch(convert(np.array(Image.open(io.BytesIO(git(n,'ultra',at))).convert('RGB')))).astype(np.float32)
    for q,s in T:
        p=f'{OUT}/{q}/{n}.webp'; os.makedirs(f'{OUT}/{q}/height',exist_ok=True)
        if n in DRAWN: Image.fromarray(srgb(cv2.resize(m,(s,s),interpolation=cv2.INTER_AREA))).save(p,'WEBP',quality={'ultra':83,'high':87}.get(q,90),method=6)
        else: open(p,'wb').write(git(n,q,at))
        k=min(s,1024); h=cv2.resize(wrap(H,8,lambda b:cv2.GaussianBlur(b,(0,0),.5*2048/k)),(k,k),interpolation=cv2.INTER_AREA); t=f'{OUT}/{q}/height/{n}.webp'
        Image.fromarray((h*255+.5).astype(np.uint8)).convert('RGB').save(t,'WEBP',quality={'ultra':90,'high':90}.get(q,93),method=6)
        err=np.abs(np.array(Image.open(t).convert('L')).astype(int)-h*255).mean(); a,b=os.path.getsize(p),os.path.getsize(t); tot[q][0]+=a; tot[q][1]+=b; row.append(f'{q} {a//1024}+{b//1024}K ±{err:.1f}')
    print(n.ljust(13),' '.join(row))
print({q:f'{a/1048576:.2f}+{b/1048576:.2f} MB' for q,(a,b) in tot.items()})
