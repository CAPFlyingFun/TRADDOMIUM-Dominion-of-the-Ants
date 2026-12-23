// LAID TEXTURES: thousands of small things with height, dropped onto a square that wraps, seen from straight above.
// What lies on top hides what is under it, and what is low between things sees less of the sky and is darker.
//   lay litter|moss|sand soil.f32 leaf.f32 out     writes out.f32 (N x N x 3, linear light) and out-h.f32 (N x N, height in px)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#define N 4096
#define M (N-1)
typedef float f;
static f *C,*H,*soil,*leafp; static uint8_t *K;
static uint32_t S=1; static uint32_t r32(void){S+=0x6D2B79F5u;uint32_t t=S;t=(t^(t>>15))*(1|t);t^=t+(t^(t>>7))*(61|t);return t^(t>>14);}
static f R(void){return r32()/4294967296.0f;} static f B(f a,f b){return a+(b-a)*R();}
static f cl(f x,f a,f b){return x<a?a:x>b?b:x;} static f ss(f a,f b,f x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);} static f mix(f a,f b,f t){return a+(b-a)*t;}
static f hash(int x,int y,int s){uint32_t h=((uint32_t)(x+17)*0x27d4eb2du)^((uint32_t)(y+29)*0x165667b1u)^((uint32_t)(s+101)*0x85ebca6bu);h=(h^(h>>15))*0x2c1b3c6du;h=(h^(h>>12))*0x297a2d39u;return (h^(h>>15))/4294967296.0f;}
static f vn(f x,f y,int s){int i=floorf(x),j=floorf(y);f a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);return mix(mix(hash(i,j,s),hash(i+1,j,s),a),mix(hash(i,j+1,s),hash(i+1,j+1,s),a),b);}
static f fb(f x,f y,int s){return (vn(x,y,s)+.5f*vn(x*2.03f,y*2.03f,s+7)+.25f*vn(x*4.1f,y*4.1f,s+13))/1.75f;}
#define P(x,y) ((((size_t)((y)&M))*N)+((x)&M))
static void put(int x,int y,f z,const f*c){size_t p=P(x,y);if(z>H[p]){H[p]=z;C[p*3]=c[0];C[p*3+1]=c[1];C[p*3+2]=c[2];}}
static f under(f x,f y,f r){f s=0;int n=0;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){s+=H[P((int)(x+i*r*.4f),(int)(y+j*r*.4f))];n++;}return s/n;}
static void src(const f*t,f x,f y,f*o){int i=floorf(x),j=floorf(y);f a=x-i,b=y-j;for(int k=0;k<3;k++)o[k]=mix(mix(t[P(i,j)*3+k],t[P(i+1,j)*3+k],a),mix(t[P(i,j+1)*3+k],t[P(i+1,j+1)*3+k],a),b);}

// ---- litter -----------------------------------------------------------------------------------------------
static const f PAL[][3]={{.085,.050,.027},{.150,.085,.042},{.215,.128,.066},{.285,.185,.098},{.245,.135,.045},{.150,.098,.056},{.052,.033,.021},{.330,.230,.135},{.175,.082,.034}};
static const f LM[3]={.4455f,.1490f,.0290f};
static void scrap(f cx,f cy,f L,f W,int whole,f lift){
  f an=B(0,6.2832f),ca=cosf(an),sa=sinf(an),z0=under(cx,cy,L*.5f)+lift; const f*pal=PAL[r32()%9]; f tone=B(.72,1.3); int s=r32()&0xffffff;
  f sx=B(0,N),sy=B(0,N),sc=B(1.1,2.3),turn=B(0,6.28f),ct=cosf(turn),st=sinf(turn); f a1=B(.05,.2),a2=B(.05,.17),a3=B(.03,.1),p1=B(0,6.3),p2=B(0,6.3),p3=B(0,6.3);
  f cup=B(-.35,.55),roll=B(-.3,.6),tiltx=B(-.16,.16),tilty=B(-.16,.16),midoff=whole?0:B(-.8,.8)*W; f holes=R()<.3?B(.5,.62):9; f vein=R()<.5?B(1.25,1.7):B(.55,.8); f edge=B(.6,.9); f con=B(.7,1.15);
  f gap=B(34,62),slant=B(.6,1.1); int E=(int)(sqrtf(L*L+W*W)*1.35f)+3;
  for(int y=-E;y<=E;y++)for(int x=-E;x<=E;x++){ f u=x*ca+y*sa,v=-x*sa+y*ca,m;
    if(whole){ f t=(u/L+1)*.5f; if(t<=0||t>=1)continue; f w=W*powf(sinf(3.14159f*powf(t,.8f)),.85f)*(1+.09f*(vn(u*.05f,v>0?9.f:3.f,s)-.5f)*2); m=1-fabsf(v)/(w+.01f); if(m<=0)continue; m=m*w/W; }
    else { f th=atan2f(v/W,u/L),rr=hypotf(u/L,v/W); f lim=.8f+a1*cosf(2*th+p1)+a2*cosf(3*th+p2)+a3*cosf(7*th+p3)+.17f*(vn(cosf(th)*4+9,sinf(th)*4+9,s)-.5f)+.10f*(vn(cosf(th)*15+40,sinf(th)*15+40,s+3)-.5f); m=lim-rr; if(m<=0)continue; }
    if(holes<1&&fb(u*.045f+50,v*.045f+50,s+5)>holes)continue;
    f o[3]; src(leafp,sx+(u*ct-v*st)*sc,sy+(u*st+v*ct)*sc,o); f lum=(o[0]/LM[0]*.45f+o[1]/LM[1]*.55f); lum=powf(cl(lum,.15,4),con);
    f vm=v-midoff, d=fabsf(vm); f mid=1-ss(whole?5:4,whole?10:8,d*(1+.0f)); f q=(u-d*slant)/gap; q=fabsf(q-floorf(q)-.5f)*gap; f sec=(1-ss(2.2,5,q))*ss(2,14,d); f ve=fmaxf(mid,sec*.75f);
    f c[3]; f blot=mix(.62,1.25,fb(u*.02f+7,v*.02f+3,s+9)); f rim=mix(edge,1,ss(0,.16,m)); for(int k=0;k<3;k++){f hue=powf(cl(o[k]/LM[k],.3,2.2)/fmaxf(lum,.3),.12f); c[k]=pal[k]*tone*lum*hue*blot*rim*mix(1,vein,ve);}
    f z=z0+(u/L)*(u/L)*cup*L*.35f+(v/W)*(v/W)*roll*W*.35f+u*tiltx+v*tilty+ve*4+(fb(u*.03f,v*.03f,s+21)-.5f)*13; put((int)cx+x,(int)cy+y,z,c); } }
static void stick(f cx,f cy,f L,f w,const f*pal,f bend,f lift,int grooved){ f an=B(0,6.2832f),k=bend/L; int n=(int)(L*1.3f); f z0=under(cx,cy,L*.25f)+lift,tz=B(-.05,.05),tone=B(.75,1.3); int s=r32()&0xffff; f x=0,y=0,a=an; f px=cx-cosf(an)*L*.5f,py=cy-sinf(an)*L*.5f;
  for(int i=0;i<n;i++){ f t=(f)i/n; a=an+k*(t-.5f)*L+.18f*(vn(t*6,3,s)-.5f); x+=cosf(a)*L/n; y+=sinf(a)*L/n; f ww=w*(1-.45f*t)*(1+.18f*(vn(t*11,8,s)-.5f)); int E=(int)ww+2; f nx=-sinf(a),ny=cosf(a);
    for(int j=-E;j<=E;j++){ f q=(f)j/ww; if(fabsf(q)>=1)continue; f h=sqrtf(1-q*q); f g=grooved?.72f+.5f*vn(q*4+20,t*L*.03f,s+2):.86f+.25f*vn(q*2,t*L*.05f,s); f c[3]; for(int e=0;e<3;e++)c[e]=pal[e]*tone*g*(.62f+.45f*h); f X=px+x+nx*j,Y=py+y+ny*j; for(int ii=0;ii<2;ii++)put((int)(X+ii*cosf(a)*.6f),(int)(Y+ii*sinf(a)*.6f),z0+h*ww+(t-.5f)*L*tz,c);} } }
static void grain(f cx,f cy,f r,const f*pal,f lift){ f an=B(0,6.28f),ca=cosf(an),sa=sinf(an),e=B(.5,.95),z0=under(cx,cy,r)+lift,tone=B(.5,1.4); int s=r32()&0xffff,E=(int)(r*1.15f)+2; f ax[7],ay[7],ad[7]; int nf=5+r32()%3; for(int i=0;i<nf;i++){f t=(i+B(-.32,.32))*6.2832f/nf;ax[i]=cosf(t);ay[i]=sinf(t);ad[i]=B(.72,1);} f gx=B(-.4,.4),gy=B(-.4,.4),cx0=B(-.35,.35),cy0=B(-.35,.35);
  for(int y=-E;y<=E;y++)for(int x=-E;x<=E;x++){ f u=(x*ca+y*sa)/r,v=(-x*sa+y*ca)/(r*e),q=-9; for(int k=0;k<nf;k++)q=fmaxf(q,(u*ax[k]+v*ay[k])/ad[k]); q+=.10f*(vn(u*3+5,v*3+5,s)-.5f); if(q>=1)continue; f top=1-ss(.45,1,q); f face=(u-cx0)*gx+(v-cy0)*gy; f g=.72f+.5f*vn(u*3+9,v*3+9,s)+.22f*(vn(u*9+9,v*9+9,s+1)-.5f); f c[3]; for(int k=0;k<3;k++)c[k]=pal[k]*tone*g*(.62f+.42f*top)*(1+face*.5f); put((int)cx+x,(int)cy+y,z0+(.25f+.6f*top)*r+face*r*.5f,c);} }

static void litter(void){
  for(size_t i=0;i<(size_t)N*N;i++){ for(int k=0;k<3;k++)C[i*3+k]=soil[i*3+k]*.80f; f l=soil[i*3]*.4f+soil[i*3+1]*.6f; H[i]=cl(l,0,.25f)*55; }
  const f px=N/4.0f; // one cm
  static const f WOOD[][3]={{.11,.070,.042},{.20,.140,.085},{.075,.050,.033},{.27,.20,.125}}; static const f ROOT[][3]={{.36,.27,.17},{.24,.165,.095},{.16,.10,.055}}; static const f GR[][3]={{.10,.055,.03},{.15,.085,.045},{.06,.035,.02},{.24,.16,.09},{.17,.08,.035},{.20,.13,.08},{.11,.065,.035},{.085,.048,.026},{.36,.28,.19}};
  for(int i=0;i<1500;i++)scrap(B(0,N),B(0,N),px*B(.03,.085),px*B(.02,.06),0,2);
  for(int i=0;i<330;i++)stick(B(0,N),B(0,N),px*B(.15,.7),px*B(.0035,.008),ROOT[r32()%3],B(-1.6,1.6),4,0);
  for(int i=0;i<420;i++)scrap(B(0,N),B(0,N),px*B(.09,.19),px*B(.055,.13),0,4);
  for(int i=0;i<7500;i++)grain(B(0,N),B(0,N),px*powf(R(),3.0f)*.026f+px*.0045f,GR[r32()%9],0);
  for(int i=0;i<58;i++)scrap(B(0,N),B(0,N),px*B(.2,.44),px*B(.13,.28),0,9);
  for(int i=0;i<15;i++)scrap(B(0,N),B(0,N),px*B(.34,.62),px*B(.10,.2),1,12);
  for(int i=0;i<46;i++)stick(B(0,N),B(0,N),px*B(.25,1.0),px*B(.010,.022),WOOD[r32()%4],B(-.5,.5),8,1);
  for(int i=0;i<260;i++)scrap(B(0,N),B(0,N),px*B(.035,.12),px*B(.025,.075),0,7);
  for(int i=0;i<150;i++)stick(B(0,N),B(0,N),px*B(.2,.8),px*B(.003,.006),ROOT[r32()%3],B(-1.8,1.8),8,0);
  for(int i=0;i<6000;i++)grain(B(0,N),B(0,N),px*powf(R(),3.6f)*.022f+px*.0038f,GR[r32()%8],0);
}

// ---- moss -------------------------------------------------------------------------------------------------
static void blade(f cx,f cy,f an,f L,f W,f z0,f rise,f droop,const f*lo,const f*hi,f tone,int s){
  f ca=cosf(an),sa=sinf(an),bend=B(-.35,.35); int E=(int)L+3; int x0=0; (void)x0;
  int n=(int)(L*1.5f); for(int i=0;i<n;i++){ f t=(f)i/n; f w=W*powf(sinf(3.14159f*cl(powf(t,.62f),0,1)),.9f); f a=bend*t*t*L*.5f; f X=cx+ca*t*L-sa*a,Y=cy+sa*t*L+ca*a; int ww=(int)w+1;
    for(int j=-ww;j<=ww;j++){ f q=j/(w+.01f); if(fabsf(q)>=1)continue; f fold=fabsf(q); f rib=1-ss(.05,.2,fold); f z=z0+rise*L*t-droop*L*t*t+fold*fold*W*.55f; f sh=mix(.62,1.12,ss(.0,.75,t))*(.82f+.26f*fold)*mix(1,1.28,rib*ss(0,.2,t)*(1-t))*(.88f+.24f*vn(t*9,q*2+5,s)); f c[3]; f g=ss(.1,1,t); for(int k=0;k<3;k++)c[k]=mix(lo[k],hi[k],g)*tone*sh; put((int)(X-sa*j),(int)(Y+ca*j),z,c); put((int)(X-sa*(j+.5f)),(int)(Y+ca*(j+.5f)),z,c);} } }
// A shoot is a tuft of leaves as thin as hairs, upright, spilling away from the middle of the tuft it is in.
static void shoot(f cx,f cy,f r,f z0,f yel,f tone,f away,f spill){
  f spin=B(0,6.28f); f lo[3]={mix(.017,.030,yel),mix(.042,.058,yel),mix(.006,.008,yel)}, hi[3]={mix(.092,.172,yel),mix(.170,.236,yel),mix(.016,.024,yel)}; int s=r32()&0xffff;
  int n=15+r32()%6; for(int i=0;i<n;i++){ f k=(f)i/n,a=spin+i*2.39996f+B(-.3,.3); f L=r*mix(1.05,.45,k)*B(.75,1.25)*(1+spill*.55f*cosf(a-away)); blade(cx,cy,a,L,1.9f+L*B(.018,.030),z0+k*r*.5f,mix(.55,1.35,k),mix(.35,.45,k),lo,hi,tone*mix(.72,1.22,k),s+i); }
}
static void moss(void){
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){size_t p=P(x,y);C[p*3]=.016f;C[p*3+1]=.034f;C[p*3+2]=.006f;H[p]=-N/2.0f*.075f;}
  enum{T=120,G=138}; // rounded tufts a millimetre or three across, and the shoots they are made of
  const f px=N/2.0f; f tx[T],ty[T],tr[T],tq[T],tt[T],tz[T]; for(int i=0;i<T;i++){ for(int k=0;k<40;k++){tx[i]=B(0,N);ty[i]=B(0,N);f near=9e9;for(int q=0;q<i;q++){f dx=fabsf(tx[q]-tx[i]),dy=fabsf(ty[q]-ty[i]);dx=fminf(dx,N-dx);dy=fminf(dy,N-dy);near=fminf(near,hypotf(dx,dy));}if(near>N*.070f)break;} tr[i]=N*B(.050,.080);tq[i]=R();tt[i]=B(.84,1.16);tz[i]=B(-.02,.03);}
  for(int i=0;i<G*G;i++)shoot(B(0,N),B(0,N),px*B(.024,.034),-px*B(.045,.07),R()*.4f,.75f,0,0);
  int n=G*G,*o=malloc(n*sizeof(int)); for(int i=0;i<n;i++)o[i]=i; for(int i=n-1;i>0;i--){int j=r32()%(i+1),t=o[i];o[i]=o[j];o[j]=t;}
  for(int q=0;q<n;q++){int i=o[q];f cx=((i%G)+B(-.2,1.2))*N/G,cy=((i/G)+B(-.2,1.2))*N/G; f best=9,bx=0,by=0;int b=0; for(int k=0;k<T;k++){f dx=cx-tx[k],dy=cy-ty[k];dx-=N*floorf(dx/N+.5f);dy-=N*floorf(dy/N+.5f);f d=hypotf(dx,dy)/tr[k];if(d<best){best=d;b=k;bx=dx;by=dy;}}
    f dome=sqrtf(fmaxf(0,1-best*best)); shoot(cx,cy,px*B(.017,.028),px*(.10f*dome-.045f+tz[b]+B(0,.007)),cl(tq[b]*.6f+B(-.05,.45),0,1),tt[b]*mix(.68,1.14,dome)*B(.84,1.16),atan2f(by,bx),cl(best,0,1));}
}

// ---- sand -------------------------------------------------------------------------------------------------
/** A worn grain: a lopsided egg with a few flattened sides, a little see-through, so its rim is not dark. */
static void pebble(f cx,f cy,f r,const f*pal,f lift){ f an=B(0,6.28f),ca=cosf(an),sa=sinf(an),e=B(.62,.98),z0=under(cx,cy,r)+lift,tone=B(.8,1.16),sq=B(2.0,3.0),l1=B(0,.16),p1=B(0,6.3),l2=B(0,.09),p2=B(0,6.3); int s=r32()&0xffff,E=(int)(r*1.25f)+2; f tx=B(-.3,.3),ty=B(-.3,.3),cloud=B(0,.35);
  for(int y=-E;y<=E;y++)for(int x=-E;x<=E;x++){ f u=(x*ca+y*sa)/r,v=(-x*sa+y*ca)/(r*e),th=atan2f(v,u); f q=powf(powf(fabsf(u),sq)+powf(fabsf(v),sq),1/sq)/(1+l1*cosf(2*th+p1)+l2*cosf(3*th+p2)); if(q>=1)continue; f h=powf(1-powf(q,2.4f),.5f); f g=.90f+.16f*vn(u*2+9,v*2+9,s)+.14f*(vn(u*8+9,v*8+9,s+1)-.5f)-cloud*ss(.45,.8,vn(u*1.6f+30,v*1.6f+30,s+4))*.5f; f c[3]; for(int k=0;k<3;k++)c[k]=pal[k]*tone*g*(.80f+.24f*h); put((int)cx+x,(int)cy+y,z0+(h+(u*tx+v*ty)*.5f)*r*.75f,c);} }
static void sand(void){ static const f PL[][3]={{.64,.47,.25},{.70,.54,.31},{.55,.39,.19},{.76,.64,.42},{.60,.42,.21},{.67,.51,.30},{.50,.33,.15},{.82,.75,.58},{.58,.45,.28},{.44,.25,.09},{.73,.58,.36}}; static const f DK[][3]={{.13,.105,.08},{.20,.15,.10},{.085,.075,.065},{.27,.13,.055}};
  for(size_t i=0;i<(size_t)N*N;i++){C[i*3]=.30f;C[i*3+1]=.21f;C[i*3+2]=.10f;H[i]=0;} const f px=N/4.0f; int n=30000; for(int i=0;i<n;i++){ f k=R(); f r=k<.72f?B(.014,.027):k<.965f?B(.026,.040):B(.040,.062); int d=R()<.035f; pebble(B(0,N),B(0,N),px*r,d?DK[r32()%4]:PL[r32()%11],0);} }

// ---- the light, which comes from everywhere --------------------------------------------------------------
static f*blur(const f*a,int r){ f*t=malloc(sizeof(f)*N*N),*o=malloc(sizeof(f)*N*N); f k=1.0f/(2*r+1); for(int y=0;y<N;y++){double s=0;for(int i=-r;i<=r;i++)s+=a[P(i,y)];for(int x=0;x<N;x++){t[P(x,y)]=s*k;s+=a[P(x+r+1,y)]-a[P(x-r,y)];}} for(int x=0;x<N;x++){double s=0;for(int i=-r;i<=r;i++)s+=t[P(x,i)];for(int y=0;y<N;y++){o[P(x,y)]=s*k;s+=t[P(x,y+r+1)]-t[P(x,y-r)];}} free(t);return o; }
static f*blur2(const f*a,int r){f*b=blur(a,r),*c=blur(b,r);free(b);return c;}
int main(int c,char**v){
  size_t n=(size_t)N*N; C=malloc(n*12);H=malloc(n*4);soil=malloc(n*12);leafp=malloc(n*12); int m=!strcmp(v[1],"moss"),sa=!strcmp(v[1],"sand"); S=m?913:sa?703:3302; FILE*h; if(sa)sand();else if(!m){h=fopen(v[2],"rb");if(fread(soil,12,n,h)!=n)return 1;fclose(h);h=fopen(v[3],"rb");if(fread(leafp,12,n,h)!=n)return 1;fclose(h);litter();}else moss();
  static const int RL[]={3,9,26,70}; static const f AL[]={.070,.042,.0200,.0085}; static const int RM[]={4,12,34,90}; static const f AM[]={.020,.016,.0100,.0050};
  f*occ=calloc(n,4); for(int k=0;k<4;k++){f*b=blur2(H,m?RM[k]:RL[k]);f a=m?AM[k]:AL[k];for(size_t i=0;i<n;i++)occ[i]+=cl(b[i]-H[i],-6.0f/ (a*100),1e9)*a;free(b);}
  for(size_t i=0;i<n;i++){f a=occ[i]>0?1/(1+occ[i]*(m?1.2f:sa?.62f:1.25f)):1+cl(-occ[i],0,.5f)*.42f;a=fmaxf(a,m?.16f:sa?.34f:.20f);for(int k=0;k<3;k++)C[i*3+k]*=a;}
  char o[512]; snprintf(o,512,"%s.f32",v[4]);h=fopen(o,"wb");fwrite(C,12,n,h);fclose(h); snprintf(o,512,"%s-h.f32",v[4]);h=fopen(o,"wb");fwrite(H,4,n,h);fclose(h); return 0; }
