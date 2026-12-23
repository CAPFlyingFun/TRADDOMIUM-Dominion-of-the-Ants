// TRADDOMIUM native procedural material generator. No external images.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { createCanvas } = require('@napi-rs/canvas');
const N = 2048, TAU = Math.PI*2;
const out = process.argv[2] || '/tmp/ant-textures-v2/pack';
const tiers = ['ultra-low','low','medium','high','ultra'];
const sizes = [128,256,512,1024,2048];
const clamp = (v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const ss=(a,b,x)=>smooth(clamp((x-a)/(b-a)));
function hash(x,y,s){let a=(Math.imul(x+17,0x27d4eb2d)^Math.imul(y+29,0x165667b1)^Math.imul(s+101,0x85ebca6b))>>>0;a=Math.imul(a^(a>>>15),0x2c1b3c6d);a=Math.imul(a^(a>>>12),0x297a2d39);return ((a^(a>>>15))>>>0)/4294967295}
function rand(seed){return ()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=t+Math.imul(t^(t>>>7),61|t)^t;return ((t^(t>>>14))>>>0)/4294967296}}
function lattice(px,py,seed){
 const g=new Float32Array(px*py);for(let y=0;y<py;y++)for(let x=0;x<px;x++)g[y*px+x]=hash(x,y,seed);
 return(u,v)=>{let a=u*px,b=v*py,x=Math.floor(a),y=Math.floor(b),fx=smooth(a-x),fy=smooth(b-y);x=((x%px)+px)%px;y=((y%py)+py)%py;const x2=(x+1)%px,y2=(y+1)%py;return mix(mix(g[y*px+x],g[y*px+x2],fx),mix(g[y2*px+x],g[y2*px+x2],fx),fy)};
}
function fbm(px,py,seed,oct=4){const f=[];let w=0;for(let i=0;i<oct;i++){f.push(lattice(Math.min(N/2,px*2**i),Math.min(N/2,py*2**i),seed+i*131));w+=.5**i;}return(u,v)=>{let s=0,a=1;for(let i=0;i<f.length;i++){s+=a*f[i](u,v);a*=.5}return s/w};}
function cells(px,py,seed){const a=new Float32Array(px*py*4);for(let j=0;j<py;j++)for(let i=0;i<px;i++){let p=(j*px+i)*4;a[p]=.14+.72*hash(i,j,seed);a[p+1]=.14+.72*hash(i,j,seed+11);a[p+2]=hash(i,j,seed+29);a[p+3]=hash(i,j,seed+31)}
 const r={d:0,edge:0,t:0,w:0,dx:0,dy:0};return(u,v)=>{let x=u*px,y=v*py,ix=Math.floor(x),iy=Math.floor(y),f=999,g=999;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const xx=ix+i,yy=iy+j,p=(((yy%py+py)%py)*px+(xx%px+px)%px)*4;let dx=x-xx-a[p],dy=y-yy-a[p+1],d=dx*dx+dy*dy;if(d<f){g=f;f=d;r.t=a[p+2];r.w=a[p+3];r.dx=dx;r.dy=dy}else if(d<g)g=d}r.d=Math.sqrt(f);r.edge=Math.sqrt(g)-r.d;return r}}
function field(seed, fn){const rgb=Buffer.alloc(N*N*3),b=fbm(5,5,seed,4),f=fbm(30,30,seed+13,4),m=lattice(683,701,seed+29),warp=fbm(8,8,seed+101,3);let p=0;for(let y=0;y<N;y++){const v=(y+.5)/N;for(let x=0;x<N;x++){const u=(x+.5)/N,base=b(u,v),fine=f(u,v),micro=m(u,v),w=warp(u,v),r=fn(u,v,base,fine,micro,w,x,y);rgb[p++]=Math.round(clamp(r[0],0,255));rgb[p++]=Math.round(clamp(r[1],0,255));rgb[p++]=Math.round(clamp(r[2],0,255));}}return rgb}
function sand(){const c=cells(65,67,710),grain=lattice(213,227,160);return field(703,(u,v,b,f,m,w)=>{const q=c(u+(w-.5)*.0025,v+(f-.5)*.0025);const ridge=ss(.007,.09,q.edge);const shape=1-ss(.15,.76,q.d);let c0= q.t<.028?[113,102,82]:q.t>.975?[230,222,190]:[184+q.t*38,160+q.t*35,115+q.t*38];let d=(b-.5)*18+(f-.5)*25+(m-.5)*29+(grain(u,v)-.5)*18+(ridge-.8)*15+(shape-.58)*16;let inner=ss(.005,.22,q.edge)*(1-ss(.33,.90,q.d));return c0.map((z,i)=>mix([198,172,125][i],z,.28+.72*inner)+d)})}
function lava(){const small=cells(96,89,103),large=cells(28,31,105),cr=cells(9,12,121),rust=fbm(8,12,237,4),gr=lattice(300,287,238);return field(616,(u,v,b,f,m,w)=>{let q=small(u+(w-.5)*.015,v+(f-.5)*.015),l=large(u+(w-.5)*.018,v+(f-.5)*.018),c=cr(u+(w-.5)*.04,v+(f-.5)*.035);let pit=(q.t>.48?1-ss(.08,.22+q.w*.16,q.d):0)*.68+(l.t>.82?1-ss(.10,.33,l.d):0)*.64;let crack=(1-ss(.009,.04,c.edge))*ss(.36,.65,f)*.64;let ox=ss(.52,.73,rust(u,v))*ss(.32,.65,b);let z=105+(b-.5)*52+(f-.5)*54+(m-.5)*25+(gr(u,v)-.5)*19-Math.min(.85,pit)*60-crack*57;return [z+ox*34+4,z+ox*8,z-6-ox*15]})}
function grass(){const long=fbm(100,5,822,4),veins=lattice(31,3,823),width=lattice(200,7,824);return field(821,(u,v,b,f,m,w)=>{let x=u+(w-.5)*.005;let v1=Math.pow(.5+.5*Math.cos(TAU*(x*26+(veins(u,v)-.5)*.28)),12);let v2=Math.pow(.5+.5*Math.cos(TAU*(x*91+(veins(u,v)-.5)*.4)),9);let line=long(x,v),d=(line-.5)*28+(width(x,v)-.5)*11+(b-.5)*13+(f-.5)*8+(m-.5)*5;return [130+d+v1*15+v2*6,167+d+v1*12+v2*5,78+d+v1*11+v2*4]})}
function petal(){const thin=fbm(78,4,1701,4),veins=lattice(22,4,1702);return field(1700,(u,v,b,f,m,w)=>{const x=u+(w-.5)*.018;const rib=Math.pow(.5+.5*Math.cos(TAU*(x*19+(veins(u,v)-.5)*.36)),14),silk=thin(x,v);let d=(silk-.5)*11+(b-.5)*9+(f-.5)*6+(m-.5)*3-rib*7;return [235+d,234+d,222+d+rib*2]})}
function palm(){const fiber=fbm(100,22,1601,4),bands=lattice(10,4,1602),cr=cells(47,15,1603);return field(1600,(u,v,b,f,m,w)=>{let phase=v*13+(bands(u,v)-.5)*.65+(w-.5)*.45+(f-.5)*.13;const t=phase-Math.floor(phase);const pd=(a,b)=>Math.min(Math.abs(a-b),1-Math.abs(a-b));let ring=Math.exp(-((pd(t,.07)/.045)**2))+.6*Math.exp(-((pd(t,.92)/.035)**2));let scar=Math.exp(-((pd(t,.18)/.08)**2));let c=cr(u+(w-.5)*.008,v);let z=146+(b-.5)*33+(fiber(u,v)-.5)*39+(f-.5)*31+(m-.5)*13-ring*(25+f*14)+scar*10-(1-ss(.01,.04,c.edge))*9;return [z+10,z+2,z-11]})}
function moss(){const a=cells(87,91,910),c=cells(35,36,911),fiber=fbm(175,162,912,2);return field(913,(u,v,b,f,m,w)=>{const q=a(u+(w-.5)*.004,v+(f-.5)*.004),l=c(u,v);let angle=Math.atan2(q.dy,q.dx),petals=4+Math.floor(q.w*3),r=.20+.25*(.5+.5*Math.cos(angle*petals+q.t*TAU)),tip=1-ss(r*.18,r,q.d);let shoot=tip*(.52+.48*q.t);let cluster=1-ss(.13,.83,l.d);let z=(b-.5)*45+(f-.5)*31+(m-.5)*20+(fiber(u,v)-.5)*27+cluster*27;return [42+shoot*48+z,61+shoot*68+z,18+shoot*26+z*.59]})}
function rgbstr(c){return 'rgb('+c.map(v=>Math.round(clamp(v,0,255))).join(',')+')'}
function layered(seed,foliage){
 const rng=rand(seed),canvas=createCanvas(N,N),ctx=canvas.getContext('2d');
 const dirt=field(seed+79,(u,v,b,f,m,w)=>{let d=(b-.5)*21+(f-.5)*32+(m-.5)*23;if(foliage)return [36+d,56+d,21+d];return [64+d,45+d,30+d]});
 const id=ctx.createImageData(N,N);for(let i=0,j=0;i<dirt.length;i+=3,j+=4){id.data[j]=dirt[i];id.data[j+1]=dirt[i+1];id.data[j+2]=dirt[i+2];id.data[j+3]=255}ctx.putImageData(id,0,0);
 function wrap(x,y,r,fn){for(const X of [-N,0,N])for(const Y of [-N,0,N])if(x+X+r>=0&&x+X-r<=N&&y+Y+r>=0&&y+Y-r<=N)fn(x+X,y+Y)}
 // Each element is a small irregular organic surface patch, repeated toroidally.
 let amount=foliage?860:840;
 for(let i=0;i<amount;i++){
   let x=rng()*N,y=rng()*N,L=foliage?65+rng()*180:12+rng()*115,W=L*(foliage?.25+rng()*.23:.18+rng()*.44),angle=rng()*TAU,asym=(rng()-.5)*W*.2,tones=rng(),hue=rng();
   let base=foliage?[43+tones*56+hue*9,73+tones*62,23+tones*32]:[82+tones*64+hue*12,50+tones*38,27+tones*25];
   let points=Array.from({length:14},()=>.75+rng()*.45), damage=rng();
   wrap(x,y,L+W,(cx,cy)=>{
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);ctx.beginPath();
    if(foliage){
      ctx.moveTo(-L/2,0);ctx.bezierCurveTo(-L*.31,-W*.50,-L*.05,-W*.69,L*.23,-W*.29);ctx.bezierCurveTo(L*.36,-W*.18,L*.43,-W*.05,L*.5,0);
      ctx.bezierCurveTo(L*.30,W*.29,L*.05,W*.68,-L*.20,W*.48+asym);ctx.bezierCurveTo(-L*.37,W*.30,-L*.43,W*.1,-L/2,0);
    }else{
      for(let k=0;k<14;k++){let a=k/14*TAU,xx=Math.cos(a)*L*.5*points[k],yy=Math.sin(a)*W*.6*points[k];if(k===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)}
    }
    ctx.closePath();
    const grad=ctx.createLinearGradient(0,-W*.6,0,W*.6);
    grad.addColorStop(0,rgbstr(base.map(z=>z*.86)));grad.addColorStop(.36,rgbstr(base.map(z=>z*1.03)));grad.addColorStop(.52,rgbstr(base.map(z=>z*1.09)));grad.addColorStop(1,rgbstr(base.map(z=>z*.89)));ctx.fillStyle=grad;ctx.fill();
    ctx.strokeStyle=rgbstr(base.map(z=>z*.76));ctx.lineWidth=foliage?.9:.65;ctx.stroke();ctx.clip();
    // Primary vein and subtle branching veins. Litter fragments are broken, not intact leaves.
    ctx.strokeStyle=rgbstr(base.map(z=>z*(foliage?1.20:1.25)));ctx.lineWidth=foliage?Math.max(1,L*.009):.8;ctx.beginPath();ctx.moveTo(-L*.50,0);ctx.quadraticCurveTo(0,asym,L*.50,0);ctx.stroke();
    const n=foliage?Math.floor(5+L/38):4;
    for(let j=0;j<n;j++){let px=-L*.34+j/n*L*.68;let wh=Math.sqrt(Math.max(0,1-(px/(L*.53))**2))*W*.5;for(let side of [-1,1]){ctx.strokeStyle=rgbstr(base.map(z=>z*(1.10+(j%3)*.025)));ctx.lineWidth=foliage?.65:.5;ctx.beginPath();ctx.moveTo(px,asym*.3);ctx.quadraticCurveTo(px+L*.09,side*wh*.40,px+L*.14,side*wh);ctx.stroke();}}
    // Fine dots, minor tear marks and mottled pigment over each surface.
    if(damage>.79){ctx.fillStyle=rgbstr(base.map(z=>z*.67));ctx.beginPath();ctx.ellipse(L*.06,-W*.16,L*.018,W*.07,.1,0,TAU);ctx.fill()}
    ctx.restore();
   })
 }
 if(!foliage){
  for(let j=0;j<580;j++){const x=rng()*N,y=rng()*N,l=6+rng()*38,a=rng()*TAU,t=rng();wrap(x,y,l,(cx,cy)=>{ctx.strokeStyle=rgbstr([110+t*50,77+t*33,42+t*20]);ctx.lineWidth=.7+t*1.1;ctx.beginPath();ctx.moveTo(cx,cy);ctx.quadraticCurveTo(cx+Math.cos(a+.3)*l*.55,cy+Math.sin(a+.3)*l*.55,cx+Math.cos(a)*l,cy+Math.sin(a)*l);ctx.stroke()})}
 }
 const d=ctx.getImageData(0,0,N,N).data,output=Buffer.alloc(N*N*3);
 const coarse=fbm(24,28,seed+1,4),fine=fbm(175,190,seed+2,3),micro=lattice(821,897,seed+3);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let u=(x+.5)/N,v=(y+.5)/N,i=y*N+x;let noise=(coarse(u,v)-.5)*(foliage?28:41)+(fine(u,v)-.5)*(foliage?17:40)+(micro(u,v)-.5)*(foliage?8:25);for(let k=0;k<3;k++)output[i*3+k]=Math.round(clamp(d[i*4+k]+noise,0,255))}
 return output
}
const textures=[
 {name:'sand',priority:'high',repeatCm:[4],use:'dry and wet sand, ripples, sea floor',seed:703,gen:sand},
 {name:'lava-rock',priority:'high',repeatCm:[24,5],use:'bare lava ground, boulders, stones, pebbles',seed:616,gen:lava},
 {name:'grass-blade',priority:'high',repeatCm:[2],use:'grass, reeds, flower stems, straw (tint)',seed:821,gen:grass},
 {name:'tree-foliage',priority:'high',repeatCm:[60,30,20],use:'crowns, shrubs, beach plants respectively; opaque canopy material',seed:3301,gen:()=>layered(3301,true)},
 {name:'leaf-litter',priority:'medium',repeatCm:[8],use:'leafy forest floor; small decomposed fragments only',seed:3302,gen:()=>layered(3302,false)},
 {name:'moss',priority:'medium',repeatCm:[2],use:'moss cushions and dense green film',seed:913,gen:moss},
 {name:'palm-bark',priority:'medium',repeatCm:[40],use:'palm trunks; horizontal ring scars',seed:1600,gen:palm},
 {name:'flower-petal',priority:'medium',repeatCm:[2],use:'petals, neutral base for color tint',seed:1700,gen:petal},
];
function shrink(src,s){let n=s/2,b=Buffer.alloc(n*n*3);for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let c=0;c<3;c++){let k=((y*2)*s+x*2)*3+c;b[(y*n+x)*3+c]=Math.round((src[k]+src[k+3]+src[k+s*3]+src[k+s*3+3])/4)}return b}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 for(let t of tiers)fs.mkdirSync(path.join(out,t),{recursive:true});
 let manifest=[];
 for(const t of textures){
 const start=Date.now();console.log('Generating',t.name);
 let buf=t.gen(),s=N,files=[];for(let i=4;i>=0;i--){
  let file=path.join(tiers[i],t.name+'.webp');
  await sharp(buf,{raw:{width:s,height:s,channels:3}}).webp(['grass-blade','flower-petal'].includes(t.name)?{lossless:true,effort:5}:{quality:i===4?88:90,effort:5,smartSubsample:true}).toFile(path.join(out,file));
  files.unshift({path:file,width:s,height:s,bytes:fs.statSync(path.join(out,file)).size});
  if(i>0){buf=shrink(buf,s);s/=2}
 }
 manifest.push({name:t.name+'.webp',priority:t.priority,repeatCm:t.repeatCm,use:t.use,seed:t.seed,files});console.log(t.name,Math.round((Date.now()-start)/1000)+'s');
 }
 fs.writeFileSync(path.join(out,'texture-manifest.json'),JSON.stringify({pack:'TRADDOMIUM Environment Textures v2',resolutionSource:2048,maps:'base color RGB WebP, opaque',note:'Procedural periodic native 2048px; lower tiers filtered from same master. No normal/roughness/AO included. File names and repeat widths follow audit.',materials:manifest},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
