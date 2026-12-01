// Rubik's Cube solver v3 — two-phase (Kociemba) from scratch, golfed.
// Face turns are fixed data (3D geometry, verified vs the spec); pruning
// tables built at runtime. Deterministic node budgets, no clock.
import{mkdirSync,readdirSync,readFileSync,writeFileSync}from'node:fs';
import{join}from'node:path';
const B="30124567000000003012456789ab000000000000|41207563200110028123b56749a0000000000000|15230467120021000923486715ab010001001100|01235674000000000123567489ab000000000000|026341570120021001a34597826b000000000000|0137452600120021012b456a8937000100010011".split('|').map(s=>{const a=[...s].map(c=>c.charCodeAt(0)-48>9?c.charCodeAt(0)-87:c.charCodeAt(0)-48);return[a.slice(0,8),a.slice(8,16),a.slice(16,28),a.slice(28)];});
const CF=[8,9,20,6,18,38,0,36,47,2,45,11,29,26,15,27,44,24,33,53,42,35,17,51],EF=[5,10,7,19,3,37,1,46,32,16,28,25,30,43,34,52,23,12,21,41,50,39,48,14],CC='URFUFLULBUBRDFRDLFDBLDRB',EC='URUFULUBDRDFDLDBFRFLBLBR',F='URFDLB';
let cp=[],co=[],ep=[],eo=[];
function pf(s){
 if(!/^[URFDLB]{54}$/.test(s))return 0;
 for(let i=0;i<6;i++)if(s[9*i+4]!==F[i])return 0;
 cp=[0,1,2,3,4,5,6,7];co=[0,0,0,0,0,0,0,0];ep=[0,1,2,3,4,5,6,7,8,9,10,11];eo=[0,0,0,0,0,0,0,0,0,0,0,0];
 let m=0;
 for(let i=0;i<8;i++){
  let o=0;while(o<3&&s[CF[i*3+o]]!=='U'&&s[CF[i*3+o]]!=='D')o++;
  if(o===3)return 0;
  let j=-1;for(let c=0;c<8;c++)if(CC[c*3]===s[CF[i*3+o]]&&CC[c*3+1]===s[CF[i*3+(o+1)%3]]&&CC[c*3+2]===s[CF[i*3+(o+2)%3]]){j=c;break;}
  if(j<0||(m>>j)&1)return 0;m|=1<<j;cp[i]=j;co[i]=o;
 }
 m=0;
 for(let i=0;i<12;i++){
  const a=s[EF[i*2]],b=s[EF[i*2+1]];
  let j=-1,o=0;for(let c=0;c<12;c++)if(EC[c*2]===a&&EC[c*2+1]===b){j=c;break;}
  if(j<0){for(let c=0;c<12;c++)if(EC[c*2]===b&&EC[c*2+1]===a){j=c;break;}o=1;}
  if(j<0||(m>>j)&1)return 0;m|=1<<j;ep[i]=j;eo[i]=o;
 }
 if(co.reduce((a,b)=>a+b)%3||eo.reduce((a,b)=>a+b)%2)return 0;
 const iv=a=>{let n=0;for(let i=a.length-1;i>=1;i--)for(let j=i-1;j>=0;j--)if(a[j]>a[i])n++;return n;};
 return iv(cp)%2===iv(ep)%2?1:0;
}
function ap(f,c){
 const m=B[f],n=c?8:12,p=new Array(n),o=new Array(n);
 for(let t=0;t<n;t++){const q=m[c?0:2][t];p[t]=(c?cp:ep)[q];o[t]=((c?co:eo)[q]+m[c?1:3][t])%(c?3:2);}
 if(c){cp=p;co=o;}else{ep=p;eo=o;}
}
const FA=[1,1,2,6,24,120,720,5040,40320,362880,3628800,39916800,479001600];
const ck=(n,k)=>{if(k<0||k>n||n<0)return 0;if(k>n-k)k=n-k;let s=1;for(let i=0;i<k;i++)s=s*(n-i)/(i+1);return s;};
function pg(a,v,e){
 const n=a.length,k=v.length,S=new Uint8Array(64);
 for(const x of v)S[x]=1;
 let A=0,t=0;const ord=[];
 for(let s=0;s<n;s++){const j=e?n-1-s:s;if(S[a[j]]){t++;A+=ck(e?s:j,t);ord.push(a[j]);}}
 const sq=e?ord.reverse():ord,rest=v.slice().sort((x,y)=>x-y);
 let b=0;
 for(let i=0;i<k;i++){const d=rest.indexOf(sq[i]);b=b*(k-i)+d;rest.splice(d,1);}
 return A*FA[k]+b;
}
function pt(a,v,i,e){
 const n=a.length,k=v.length,b0=i%FA[k];
 let A=(i/FA[k])|0;
 const p=new Array(k);
 for(let q=k;q>=1;q--){let w=q-1;while(ck(w+1,q)<=A)w++;p[q-1]=w;A-=ck(w,q);}
 const rest=v.slice().sort((x,y)=>x-y),sq=new Array(k);
 let b=b0;
 for(let z=0;z<k;z++){const f=FA[k-1-z],d=(b/f)|0;b%=f;sq[z]=rest.splice(d,1)[0];}
 for(let j=0;j<n;j++)a[j]=-1;
 for(let z=0;z<k;z++){const pos=e?n-1-p[k-1-z]:p[z];a[pos]=sq[z];}
 return a;
}
const gT=()=>{let v=0;for(let i=0;i<=6;i++)v=3*v+co[i];return v;};
const sT=v=>{let s=0;for(let i=6;i>=0;i--){co[i]=v%3;v=(v/3)|0;s+=co[i];}co[7]=(3-s%3)%3;};
const gF=()=>{let v=0;for(let i=0;i<=10;i++)v=2*v+eo[i];return v;};
const sF=v=>{let s=0;for(let i=10;i>=0;i--){eo[i]=v%2;v=(v/2)|0;s+=eo[i];}eo[11]=(2-s%2)%2;};
const C6=[0,1,2,3,4,5],E6=[0,1,2,3,4,5],E3=[0,1,2],E35=[3,4,5],E4=[8,9,10,11];
const gU=()=>pg(cp,C6,0),sU=v=>pt(cp,C6,v,0),gD=()=>pg(ep,E6,0),sD=v=>pt(ep,E6,v,0),gL=()=>pg(ep,E3,0),sL=v=>pt(ep,E3,v,0),gB=()=>pg(ep,E35,0),sB=v=>pt(ep,E35,v,0),gS=()=>pg(ep,E4,1),sS=v=>pt(ep,E4,v,1);
const pa=()=>{let s=0;for(let i=7;i>=1;i--)for(let j=i-1;j>=0;j--)if(cp[j]>cp[i])s++;return s%2;};
function mt(g,s,n,c){
 const t=new Int32Array(n*18);
 for(let i=0;i<n;i++){
  s(i);
  for(let f=0;f<6;f++){
   for(let p=0;p<3;p++){ap(f,c);t[i*18+f*3+p]=g();}
   ap(f,c);
  }
 }
 return t;
}
function pr(n,ms,nx){
 const t=new Uint8Array(n).fill(255);
 t[0]=0;
 const q=new Int32Array(n);
 let h=0,e=0;
 q[e++]=0;
 while(h<e){const i=q[h++],d=t[i]+1;for(let k=0;k<ms.length;k++){const j=nx(i,ms[k]);if(t[j]===255){t[j]=d;q[e++]=j;}}}
 return t;
}
const A18=Array.from({length:18},(_,m)=>m),M2=[0,1,2,4,7,9,10,11,13,16];
const P2=new Uint8Array(18);for(const m of M2)P2[m]=1;
const PF=new Uint8Array(18);for(let m=0;m<18;m++)PF[m]=m%3===1?0:1;
let T=null;
function it(){
 if(T)return T;
 const tw=mt(gT,sT,2187,1),fl=mt(gF,sF,2048,0),fb=mt(gS,sS,11880,0),ur=mt(gU,sU,20160,1),ud=mt(gD,sD,20160,0),ul=mt(gL,sL,1320,0),ub=mt(gB,sB,1320,0);
 const mg=new Int32Array(336*336);
 for(let x=0;x<336;x++)for(let y=0;y<336;y++){
  sL(x);const A=ep.slice();sB(y);
  let bad=0;
  for(let i=0;i<8;i++){if(A[i]!==-1){if(ep[i]!==-1){bad=1;break;}ep[i]=A[i];}}
  mg[x*336+y]=bad?-1:gD();
 }
 const qF=pr(495*2048,A18,(i,m)=>{const s=i%495,f=(i/495)|0;return fl[f*18+m]*495+((fb[s*24*18+m]/24)|0);});
 const qT=pr(495*2187,A18,(i,m)=>{const s=i%495,t=(i/495)|0;return tw[t*18+m]*495+((fb[s*24*18+m]/24)|0);});
 const qU=pr(24*20160*2,M2,(i,m)=>{const p=i%2,s2=((i/2)|0)%24,c=((i/2/24)|0);return(ur[c*18+m]*24+fb[s2*18+m])*2+(p^PF[m]);});
 const qD=pr(24*20160*2,M2,(i,m)=>{const p=i%2,s2=((i/2)|0)%24,c=((i/2/24)|0);return(ud[c*18+m]*24+fb[s2*18+m])*2+(p^PF[m]);});
 const qb=(n,q,ct)=>{const A=new Uint8Array(n*495*18);for(let c=0;c<n;c++)for(let s=0;s<495;s++)for(let m=0;m<18;m++)A[(c*495+s)*18+m]=q[ct[c*18+m]*495+((fb[s*24*18+m]/24)|0)];return A;};
 const QF=qb(2048,qF,fl),QT=qb(2187,qT,tw);
 T={tw,fl,fb,ur,ud,ul,ub,mg,qF,qT,qU,qD,QF,QT};
 return T;
}
function st(){return{fl:gF(),tw:gT(),fb:gS(),ur:gU(),ud:gD(),ul:gL(),ub:gB(),pa:pa()};}
function nx(l,p2){
 return(p2?M2:A18).filter(m=>{const f=(m/3)|0;return l===6||(f!==l&&f!==l-3);});
}
const N1=Array.from({length:7},(_,l)=>nx(l,0)),N2=Array.from({length:7},(_,l)=>nx(l,1));
const PH=new Int8Array(64);
const d1=(f,t,s)=>Math.max(T.qF[f*495+s],T.qT[t*495+s]),d2=(u,r,fb,p)=>Math.max(T.qD[(24*u+fb)*2+p],T.qU[(24*r+fb)*2+p]);
function sv(s0,o){
 it();
 const ml=o.ml!==undefined?o.ml:22,nb=o.nb!==undefined?o.nb:Infinity,fi=!!o.fi;


 let bs=null,bl=ml+1,sp=0,sd=false;
 function p2(d,t,u,r,fb,p,l){
  if(++sp>nb){sd=true;return false;}
  if(t===0)return d2(u,r,fb,p)===0;
  if(d2(u,r,fb,p)>t)return false;
  for(const m of N2[l]){PH[d]=m;
   if(p2(d+1,t-1,T.ud[u*18+m],T.ur[r*18+m],T.fb[fb*18+m],p^PF[m],(m/3)|0))return true;
   if(sd)return false;
  }
  return false;
 }
 function s2(d1v){
  let ur=s0.ur,fb=s0.fb,p=s0.pa,ul=s0.ul,ub=s0.ub;
  for(let i=0;i<d1v;i++){
   const m=PH[i];
   ur=T.ur[ur*18+m];fb=T.fb[fb*18+m];p^=PF[m];ul=T.ul[ul*18+m];ub=T.ub[ub*18+m];
  }
  const ud=T.mg[ul*336+ub];
  if(ud<0)return;
  const l=d1v===0?6:(PH[d1v-1]/3)|0;
  const m2=d2(ud,ur,fb,p);
  for(let d=m2;d1v+d<bl;d++){
   if(p2(d1v,d,ud,ur,fb,p,l)){bs=[...PH.subarray(0,d1v+d)];bl=d1v+d;if(fi)sd=true;return;}
   if(sd)return;
  }
 }
 function p1(d,t,f,tw,s,l){
  if(++sp>nb){sd=true;return;}
  if(t===0){if(d1(f,tw,s)===0&&(d===0||!P2[PH[d-1]]))s2(d);return;}
  if(d1(f,tw,s)>t)return;
  for(const m of N1[l]){PH[d]=m;
   p1(d+1,t-1,T.fl[f*18+m],T.tw[tw*18+m],(T.fb[s*24*18+m]/24)|0,(m/3)|0);
   if(sd)return;
  }
 }
 for(let d=0;d<bl&&!sd;d++)p1(0,d,s0.fl,s0.tw,(s0.fb/24)|0,6);
 return{mv:bs,nd:Math.min(sp,nb)};
}
// Rotations: two generator facelet perms (char = 35 + source index), their face
// maps, and the 24 shortest words over x,y,X,Y (x,y = 90-degree turns about the
// R/L and U/D axes). Words verified to cover all 24 whole-cube rotations.
const PX="XWVUTSRQP.14-03,/2#$%&'()*+56789:;<=MJGNKHOLIFEDCBA@?>",PY="%(+$'*#&)56789:;<=GHIJKLMNODA>EB?FC@PQRSTUVWX,-./01234",FX="213540",FY="051324",W=" x y X Y xx xy xY yx yy yX Xy XY Yx YX xxy xxY xyx xyy xyX xYx xYX yyx xxyy".split(' ');
function rg(s,c){const x=c=='x'||c=='X',P=x?PX:PY,G=x?FX:FY,n=c=='X'||c=='Y'?3:1;let o=s;for(let t=0;t<n;t++){let a='';for(let j=0;j<54;j++)a+=F[+G[F.indexOf(o[P.charCodeAt(j)-35])]];o=a;}return o;}
function rc(s,w){let o=s;for(const c of w)o=rg(o,c);return o;}
function mm(w){const t=[0,1,2,3,4,5];for(const c of w){const x=c=='x'||c=='X',G=x?FX:FY,n=c=='X'||c=='Y'?3:1;for(let k=0;k<n;k++)for(let f=0;f<6;f++)t[f]=+G[t[f]];}const m=[0,0,0,0,0,0];for(let f=0;f<6;f++)m[t[f]]=f;return m;}
// v3 search: total-length bounded DFS, phase-1 depth iterated upward.
// Prunes: h1>t and d+h1>=bl. At subgroup entry phase-2 completes optimally
// (t2 from h2 upward); expansion stops at subgroup states. Children with
// t>=4 are ordered by child phase-1 LB (precomputed QF/QT tables).
const oLB=new Int32Array(64*18),oM=new Int32Array(64*18),tM=new Int32Array(64*18),bC=new Int32Array(16);
function s3(s0,nb){
 it();


 let bs=null,bl=23,sp=0,sd=false;
 function q2(d,t,u,r,fb,p,l){
  if(++sp>nb){sd=true;return false;}
  if(t===0)return d2(u,r,fb,p)===0;
  if(d2(u,r,fb,p)>t)return false;
  for(const m of N2[l]){PH[d]=m;
   if(q2(d+1,t-1,T.ud[u*18+m],T.ur[r*18+m],T.fb[fb*18+m],p^PF[m],(m/3)|0))return true;
   if(sd)return false;
  }
  return false;
 }
 function cp(d,ur,ul,ub2,fb,p,l){
  const ud=T.mg[ul*336+ub2];
  if(ud<0)return false;
  const h2=d2(ud,ur,fb,p);
  for(let t2=h2;d+t2<bl;t2++){
   if(q2(d,t2,ud,ur,fb,p,l)){bs=[...PH.subarray(0,d+t2)];bl=d+t2;return true;}
   if(sd)return false;
  }
  return false;
 }
 function q1(d,t,f,tw,ur,ul,ub2,fb,p,l){
  if(++sp>nb){sd=true;return;}
  const h1=d1(f,tw,(fb/24)|0);
  if(h1>t)return;
  if(d+h1>=bl)return;
  if(h1===0){
   if(d===0||!P2[PH[d-1]]){cp(d,ur,ul,ub2,fb,p,l);if(sd)return;}
   return;
  }
  if(d+1>=bl)return;
  if(t===0)return;
  const nx=N1[l],rc1=m=>{PH[d]=m;q1(d+1,t-1,T.fl[f*18+m],T.tw[tw*18+m],T.ur[ur*18+m],T.ul[ul*18+m],T.ub[ub2*18+m],T.fb[fb*18+m],p^PF[m],(m/3)|0);};
  if(t>=4){
   const base=d*18;let n=0;
   const s=(fb/24)|0,qfb=(f*495+s)*18,qtb=(tw*495+s)*18;
   for(const m of nx){
    const lb=Math.max(T.QF[qfb+m],T.QT[qtb+m]);
    if(lb>t-1)continue;
    if(d+1+lb>=bl)continue;
    const i=base+n++;oLB[i]=lb;oM[i]=m;
   }
   bC.fill(0);
   for(let a=0;a<n;a++)bC[oLB[base+a]]++;
   for(let b=1;b<16;b++)bC[b]+=bC[b-1];
   for(let a=n-1;a>=0;a--){const i=base+a;tM[base+--bC[oLB[i]]]=oM[i];}
   for(let a=0;a<n;a++){rc1(tM[base+a]);if(sd)return;}
   return;
  }
  for(const m of nx){rc1(m);if(sd)return;}
 }
 for(let dv=d1(s0.fl,s0.tw,(s0.fb/24)|0);dv<bl&&!sd;dv++)q1(0,dv,s0.fl,s0.tw,s0.ur,s0.ul,s0.ub,s0.fb,s0.pa,6);
 return{mv:bs,nd:Math.min(sp,nb)};
}
const ML=22;
function sc(s){
 if(!pf(s.trim()))return'U';
 let best=null,bl=ML+1;
 const upd=(r,mv)=>{if(mv&&mv.length<bl){const m=mm(W[r]);best=mv.map(z=>m[(z/3)|0]*3+z%3);bl=mv.length;}};
 const pb=[];
 for(let r=0;r<24;r++){
  if(!pf(rc(s,W[r])))continue;
  const res=sv(st(),{ml:ML,nb:500000});
  pb.push({r,l:res.mv?res.mv.length:99,nd:res.nd});
  upd(r,res.mv);
 }
 pb.sort((a,b)=>a.l-b.l||a.nd-b.nd);
 const p0=pb[0]?pb[0].l:99;
 for(let k=0;k<5;k++){
  if(k>=2&&bl<21)break;
  const p=pb[k];
  if(!p||p.l>22)continue;
  if(!pf(rc(s,W[p.r])))continue;
  const nb=k===0?(p0<=16?1000000:p0<=18?2500000:5000000):k===1?(p0<=16?0:p0<=18?1000000:1500000):k===4?2000000:4000000;
  if(!nb)continue;
  const res=s3(st(),nb);
  upd(p.r,res.mv);
 }
 if(!best){
  pf(s.trim());
  const r2=sv(st(),{ml:ML,nb:50000000,fi:true});
  if(r2.mv)best=r2.mv;
 }
 return best?best.map(x=>F[(x/3)|0]+['','2',"'"][x%3]).join(' '):'U';
}
const I=process.env.MAKEFUN_INPUT_DIR??'/input',O=process.env.MAKEFUN_OUTPUT_DIR??'/output';
for(const id of readdirSync(I).sort()){
 const s=readFileSync(join(I,id,'cube.txt'),'utf8');
 mkdirSync(join(O,id),{recursive:true});
 writeFileSync(join(O,id,'solution.txt'),sc(s)+'\n');
}
