# Draws the laid textures at 4096 and halves them: python3 make.py litter moss sand, in an empty folder of its own.
# Leaves <name>.npy (2048, linear light) and <name>-h.npy (its height, 0..1) for pack.py, and pictures to look at.
import cv2, numpy as np, subprocess, sys, os
HERE=os.path.dirname(os.path.abspath(__file__))
def first(n): # a picture of the first pack, from the version that had it without a height
    b=subprocess.run(['git','-C',HERE,'show',f'7ffae64:public/tex/env/ultra/{n}'],capture_output=True,check=True).stdout; return cv2.imdecode(np.frombuffer(b,np.uint8),cv2.IMREAD_COLOR)
lin=lambda im:np.where((f:=im.astype(np.float32)/255)<=.04045,f/12.92,((f+.055)/1.055)**2.4).astype(np.float32)
srgb=lambda l:np.clip(np.where(l<=.0031308,l*12.92,1.055*np.maximum(l,1e-9)**(1/2.4)-.055)*255+.5,0,255).astype(np.uint8)
def up(n,o):
    a=lin(first(n)[...,::-1]); b=cv2.copyMakeBorder(a,8,8,8,8,cv2.BORDER_WRAP); b=cv2.resize(b,None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC)[16:-16,16:-16]; np.maximum(b,0).astype(np.float32).tofile(o)
if not os.path.exists('soil.f32'): up('forest-soil.webp','soil.f32'); up('dry-leaf.webp','leaf.f32')
subprocess.check_call('gcc -O3 -march=native -ffast-math -o lay "'+HERE+'/lay.c" -lm',shell=True)
for k in sys.argv[1:]:
    subprocess.check_call(['./lay',k,'soil.f32','leaf.f32',k])
    a=np.fromfile(k+'.f32',np.float32).reshape(4096,4096,3); m=cv2.resize(a,(2048,2048),interpolation=cv2.INTER_AREA); np.save(k+'.npy',m)
    h=cv2.resize(np.fromfile(k+'-h.f32',np.float32).reshape(4096,4096),(2048,2048),interpolation=cv2.INTER_AREA); cm=h/(4096/{'moss':2}.get(k,4)); lo,hi=np.percentile(cm,[1,99]); np.save(k+'-h.npy',np.clip((cm-lo)/(hi-lo),0,1)); print(k,'height from low to high %.3f cm'%(hi-lo)); cv2.imwrite(k+'-h.jpg',cv2.resize(np.clip((cm-lo)/(hi-lo),0,1)*255,(700,700),interpolation=cv2.INTER_AREA))
    s=srgb(m); cv2.imwrite(k+'.png',s[...,::-1]); print(k,'linear avg',m.mean((0,1)).round(4),'std',s.std((0,1)).round(1))
    w=cv2.resize(m,(700,700),interpolation=cv2.INTER_AREA); t=np.tile(cv2.resize(m,(234,234),interpolation=cv2.INTER_AREA),(3,3,1))[:700,:700]
    cv2.imwrite(k+'-look.jpg',np.hstack([srgb(w),srgb(t),s[300:1000,300:1000]])[...,::-1],[1,92])
