/* Construa a ponte: vigas, pistas, cabos, fundações, juntas de 2 pinos e motores; veículos, vento, terremoto e barco */
(function(){
// ===== NÚCLEO DA SIMULAÇÃO (sem interface) =====
const W=40,H=24,GY=10,WATER=20,BED=23;
const PRICE={pista:12,viga:8,reforcada:20,cabo:4};
const MAXLEN={pista:4,viga:10,reforcada:10,cabo:16};
const COST={fundacao:120,motor:100,pino2:10};
const VEH={
 robo:{n:'Robô',mass:4,ax:[[0,.5],[-2.2,.5]]},
 caminhao:{n:'Caminhão',mass:24,ax:[[0,.25],[-3.2,.35],[-5.2,.4]]},
 dois:{n:'Dois robôs',mass:8,ax:[[0,.25],[-2.2,.25],[-8,.25],[-10.2,.25]]},
 trem:{n:'Trem',mass:11,ax:[[0,.17],[-2.4,.17],[-4.8,.16],[-7.2,.17],[-9.6,.16],[-12,.17]]}
};
const holesOf=len=>Math.round(len)+1;
function priceOf(nodes,beams){let c=0;for(const b of beams){const a=nodes[b.a],q=nodes[b.b];c+=holesOf(Math.hypot(a.x-q.x,a.y-q.y))*PRICE[b.type]}for(const n of nodes){if(n.fund)c+=COST.fundacao;if(n.motor)c+=COST.motor;if(n.rigid)c+=COST.pino2}return c}
function inRock(l,x,y){if(y>GY&&(x<l.cl||x>l.cr))return true;for(const r of (l.rocks||[]))if(x>=r[0]&&x<=r[1]&&y>r[2])return true;return false}
function makeSim(l,nodes,beams,opt){
 const o=Object.assign({g:20,sub:24,rho:.12,nodeM:.15,alpha:2e-7,damp:.9995},opt||{});
 const N=nodes.map(n=>({x:n.x,y:n.y,x0:n.x,y0:n.y,px:n.x,py:n.y,vx:0,vy:0,fixed:!!n.fixed,m:o.nodeM,fx:0,fy:0,rigid:!!n.rigid,motor:!!n.motor,fund:!!n.fund,kin:null,expo:0}));
 const B=beams.map(b=>{const L=Math.hypot(N[b.a].x-N[b.b].x,N[b.a].y-N[b.b].y);return {a:b.a,b:b.b,L,type:b.type,broken:false,f:0,peak:0}});
 for(const b of B){const dens={pista:1.4,viga:1,reforcada:1.6,cabo:.25}[b.type];const m=o.rho*b.L*dens;N[b.a].m+=m/2;N[b.b].m+=m/2;N[b.a].expo+=b.L/2;N[b.b].expo+=b.L/2;
  const base={pista:360,viga:460,reforcada:880,cabo:900}[b.type];b.maxT=base;b.maxC=b.type==='cabo'?Infinity:base*Math.min(1,(b.type==='reforcada'?7:5)/Math.max(b.L,1))}
 // juntas com 2 pinos: guardam o ângulo entre as peças
 const RJ=[];N.forEach((n,i)=>{if(!n.rigid||n.fixed)return;const nb=B.filter(b=>b.type!=='cabo'&&(b.a===i||b.b===i)).map(b=>({b,o:b.a===i?b.b:b.a}));for(let x=0;x<nb.length;x++)for(let y=x+1;y<nb.length;y++){const A=nb[x],C=nb[y];RJ.push({max:100,c:i,a:A.o,b:C.o,ba:A.b,bb:C.b,r:Math.atan2(N[A.o].y-n.y,N[A.o].x-n.x)-Math.atan2(N[C.o].y-n.y,N[C.o].x-n.x),ok:true})}});
 // motores (ponte levadiça): as peças presas ao motor giram com ele
 const MOT=[];B.forEach(b=>{[[b.a,b.b],[b.b,b.a]].forEach(([m,j])=>{if(N[m].motor&&!N[j].fixed){MOT.push({m,j,L:b.L,a0:Math.atan2(N[j].y-N[m].y,N[j].x-N[m].x)});N[j].kin=1}})});
 const v=VEH[l.veh||'robo'];const vLen=-v.ax[v.ax.length-1][0];
 const S={N,B,RJ,MOT,t:0,lift:0,phase:l.boat?'barco':'veiculo',boat:l.boat?{t:0}:null,
  veh:{x:2+vLen,ys:v.ax.map(()=>GY),fall:false,vy:0,spin:0},status:'run',why:'',broke:0,brokeNow:0,v,vLen,slipped:0};
 const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
 function surf(x,yp){if(x<=l.cl+.05||x>=l.cr-.05)return {y:GY,b:null};let best=null;
  for(const dx of [0,.5,-.5]){const xx=x+dx;for(const b of B){if(b.broken||b.type!=='pista')continue;const p=N[b.a],q=N[b.b];const x0=Math.min(p.x,q.x),x1=Math.max(p.x,q.x);if(xx<x0-.02||xx>x1+.02||x1-x0<.2)continue;const t=(xx-p.x)/(q.x-p.x),y=p.y+(q.y-p.y)*t;if(y<yp-1.2||y>yp+.9)continue;if(!best||Math.abs(y-yp)<Math.abs(best.y-yp))best={y,b,t}}if(best)return best}
  return null}
 function segHitsRect(p,q,r){const steps=12;for(let i=0;i<=steps;i++){const x=p.x+(q.x-p.x)*i/steps,y=p.y+(q.y-p.y)*i/steps;if(x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1)return true}return false}
 S.step=function(){if(S.status!=='run')return;const dt=1/60,h=dt/o.sub;S.t+=dt;S.brokeNow=0;
  // eventos: barco, motores, vento, terremoto
  if(S.boat){const bt=S.boat;bt.cx=(l.cl+l.cr)/2;
   if(S.phase==='barco'){if(S.lift<1)S.lift=Math.min(1,S.lift+1/90);else{bt.t=(bt.t||0)+1;const r={x0:bt.cx-3,x1:bt.cx+3,y0:6,y1:WATER};for(const b of B){if(b.broken)continue;if(segHitsRect(N[b.a],N[b.b],r)){S.status='fail';S.why='O barco bateu na ponte! As duas metades precisam abrir e deixar o meio livre.';return}}if(bt.t>120)S.phase='descer'}}
   else if(S.phase==='descer'){S.lift=Math.max(0,S.lift-1/90);if(S.lift===0)S.phase='veiculo'}}
  const liftPrev=S.liftPrev??0;S.liftPrev=S.lift;S.qt=S.qt||0;const qOn=!!l.quake&&S.phase==='veiculo';
  N.forEach(n=>{n.fx=0;n.fy=0});
  if(l.wind)N.forEach(n=>{if(!n.fixed)n.fx+=l.wind*(1+.4*Math.sin(S.t*1.7))*n.expo*.6});
  // veículo
  const V=S.veh;if(S.phase==='veiculo'&&S.t>1.2){
   if(!V.fall){const nx=V.x+.06;const sup=v.ax.map(([oo],i)=>surf(nx+oo,V.ys[i]));
    if(sup.every(s=>s)){V.x=nx;V.spin+=8;sup.forEach((s,i)=>{V.ys[i]=s.y;if(s.b){const W8=v.mass*o.g*v.ax[i][1],p=N[s.b.a],q=N[s.b.b],t=Math.max(0,Math.min(1,s.t));p.fy+=W8*(1-t);q.fy+=W8*t}})}
    else V.fall=true}
   else{V.vy+=.02;V.ys=V.ys.map(y=>y+V.vy);V.x+=.02}
   if(V.x+v.ax[v.ax.length-1][0]>l.cr+1.5){S.status='win';return}
   if(Math.max(...V.ys)>WATER-.3){S.status='fail';S.why=`${v.n==='Trem'?'O trem caiu':v.n==='Caminhão'?'O caminhão caiu':'O robô caiu'} no rio! A ponte não aguentou ou ficou um buraco no caminho.`;return}
  }
  if(S.t>60){S.status='fail';S.why='O tempo acabou antes de atravessar.';return}
  // física
  B.forEach(b=>b.f=0);
  const ease=x=>x*x*(3-2*x);
  for(let s=0;s<o.sub;s++){
   const lf=ease(liftPrev+(S.lift-liftPrev)*(s+1)/o.sub);
   if(qOn){S.qt+=h;const q=Math.sin(S.qt*2*Math.PI*1.4)*.35*Math.min(1,S.qt);N.forEach(n=>{if(n.fixed)n.x=n.x0+q})}
   for(const k of MOT){const m=N[k.m],j=N[k.j],sg=Math.cos(k.a0)>=0?-1:1,a=k.a0+sg*lf*1.4;j.x=m.x+k.L*Math.cos(a);j.y=m.y+k.L*Math.sin(a)}
   for(const n of N){if(n.fixed||n.kin)continue;n.vx+=(n.fx/n.m)*h;n.vy+=(o.g+n.fy/n.m)*h;const dmp=S.t<1?.97:o.damp;n.vx*=dmp;n.vy*=dmp;n.px=n.x;n.py=n.y;n.x+=n.vx*h;n.y+=n.vy*h;if(n.y>BED){n.y=BED;n.vy*=-.2;n.vx*=.8}}
   for(const b of B){if(b.broken)continue;const p=N[b.a],q=N[b.b];const w1=(p.fixed||p.kin)?0:1/p.m,w2=(q.fixed||q.kin)?0:1/q.m;
    let dx=p.x-q.x,dy=p.y-q.y;const d=Math.hypot(dx,dy)||1e-9;dx/=d;dy/=d;const C=d-b.L;if(b.type==='cabo'&&C<0)continue;
    if(w1+w2===0){continue}const at=o.alpha/(h*h);const dl=-C/(w1+w2+at);
    p.x+=w1*dl*dx;p.y+=w1*dl*dy;q.x-=w2*dl*dx;q.y-=w2*dl*dy;const F=dl/(h*h);if(Math.abs(F)>Math.abs(b.f))b.f=F}
   for(const r of RJ){if(!r.ok||r.ba.broken||r.bb.broken)continue;const c=N[r.c],A=N[r.a],Bn=N[r.b];
    const ux=A.x-c.x,uy=A.y-c.y,vx=Bn.x-c.x,vy=Bn.y-c.y,uu=ux*ux+uy*uy||1e-9,vv=vx*vx+vy*vy||1e-9;
    const C=wrap(Math.atan2(uy,ux)-Math.atan2(vy,vx)-r.r);
    const gax=-uy/uu,gay=ux/uu,gbx=vy/vv,gby=-vx/vv,gcx=-(gax+gbx),gcy=-(gay+gby);
    const wa=(A.fixed||A.kin)?0:1/A.m,wb=(Bn.fixed||Bn.kin)?0:1/Bn.m,wc=(c.fixed||c.kin)?0:1/c.m;
    const den=wa*(gax*gax+gay*gay)+wb*(gbx*gbx+gby*gby)+wc*(gcx*gcx+gcy*gcy)+2e-6/(h*h);if(den<1e-12)continue;
    const dl=-C/den;A.x+=wa*gax*dl;A.y+=wa*gay*dl;Bn.x+=wb*gbx*dl;Bn.y+=wb*gby*dl;c.x+=wc*gcx*dl;c.y+=wc*gcy*dl;
    const M=Math.abs(dl/(h*h));if(M>(r.mm||0))r.mm=M;if(S.t>1&&S.phase==='veiculo'&&M>r.max){r.ok=false;S.slipped++}}
   for(const n of N){if(n.fixed||n.kin)continue;n.vx=(n.x-n.px)/h;n.vy=(n.y-n.py)/h}
  }
  if(S.phase!=='veiculo'||S.t<1)return;
  for(const b of B){if(b.broken)continue;b.peak=Math.max(b.peak,Math.abs(b.f));const lim=b.f>0?b.maxC:b.maxT;if(Math.abs(b.f)>lim){b.broken=true;S.broke++;S.brokeNow++}}
 };
 return S;
}
// ===== FIM DO NÚCLEO =====
// ===== FASES =====
const REAL={
 trelica:'Muitas pontes de trem usam treliças de aço: fileiras de triângulos que dividem o peso entre várias peças.',
 viga:'A Ponte Rio–Niterói é uma ponte de vigas apoiada em muitos pilares no fundo do mar.',
 arco:'A Ponte JK, em Brasília, tem três grandes arcos que seguram a pista.',
 suspensa:'A Golden Gate, nos Estados Unidos, e a Ponte Hercílio Luz, em Florianópolis, são pontes suspensas: a pista fica pendurada em cabos.',
 vento:'Em 1940, a ponte de Tacoma Narrows, nos Estados Unidos, caiu porque o vento a fez balançar. Desde então, toda ponte é testada contra o vento.',
 terremoto:'Em lugares com terremotos, como o Japão, as pontes são projetadas para balançar sem quebrar.',
 levadica:'A Tower Bridge, em Londres, é uma ponte levadiça: as duas metades sobem para os navios passarem.'
};
const LV=[
 {w:'Rio',n:'Primeira treliça',cl:14,cr:22,anc:[[14,10],[22,10],[14,13],[22,13]],veh:'robo',tools:['pista','viga'],budget:400,stars:[230,300],real:'trelica',
  goal:'Construa uma ponte para o robô atravessar o riacho.',tip:'Uma pista sozinha dobra no pino do meio. Ligue esse pino aos pontos fixos de baixo com vigas: assim nascem dois triângulos.'},
 {w:'Rio',n:'O vale',cl:14,cr:26,anc:[[14,10],[26,10],[14,14],[26,14]],veh:'robo',tools:['pista','viga'],budget:500,stars:[300,400],real:'trelica',
  goal:'O vão é maior. Faça triângulos para segurar a pista.',tip:'Use o mesmo truque dos triângulos. Vigas mais curtas aguentam mais força quando são empurradas.'},
 {w:'Rio',n:'Pilar no rio',cl:12,cr:28,anc:[[12,10],[28,10],[12,13],[28,13]],veh:'robo',tools:['pista','viga','fundacao'],budget:1000,stars:[700,850],real:'viga',
  goal:'Um vão grande demais para os pontos fixos da beira. Crie um apoio no fundo do rio.',tip:'Use a ferramenta Fundação no fundo do rio e suba um pilar de vigas até a pista. Depois ligue o pilar à pista com triângulos.'},
 {w:'Rio',n:'Caminhão pesado',cl:14,cr:26,anc:[[14,10],[26,10],[14,14],[26,14]],veh:'caminhao',tools:['pista','viga','reforcada'],budget:1100,stars:[550,750],real:'trelica',
  goal:'Agora quem atravessa é um caminhão pesado.',tip:'Faça uma fileira de triângulos embaixo da pista (treliça) ou troque as vigas que ficarem vermelhas por vigas reforçadas.'},
 {w:'Montanha',n:'Desfiladeiro',cl:12,cr:28,anc:[[12,10],[28,10]],veh:'robo',tools:['pista','viga','reforcada'],budget:900,stars:[640,760],real:'arco',
  goal:'Aqui só existem pontos fixos na beira, nada embaixo.',tip:'Construa por cima da pista: um arco de vigas com diagonais formando triângulos. Arco sem diagonais desaba!'},
 {w:'Montanha',n:'Ponte suspensa',cl:10,cr:30,rocks:[[8,10,4],[30,32,4]],anc:[[10,10],[30,10],[10,4],[30,4]],veh:'robo',tools:['pista','viga','cabo'],budget:800,stars:[520,650],real:'suspensa',
  goal:'Use as torres de pedra para pendurar a pista com cabos de aço.',tip:'Prenda cabos do alto das torres até os pinos da pista. Cabos são leves e muito fortes, mas só aguentam puxão (tração): não servem para empurrar.'},
 {w:'Montanha',n:'Vento forte',cl:14,cr:28,anc:[[14,10],[28,10],[14,14],[28,14]],veh:'robo',wind:1.2,tools:['pista','viga','reforcada','pino2'],budget:1000,stars:[700,850],real:'vento',
  goal:'Rajadas de vento empurram a ponte de lado.',tip:'Uma treliça com triângulos pequenos (uma fileira deles embaixo da pista) resiste melhor ao vento do que poucas vigas compridas.'},
 {w:'Montanha',n:'Terremoto',cl:14,cr:26,anc:[[14,10],[26,10],[14,14],[26,14]],veh:'robo',quake:1,tools:['pista','viga','reforcada','pino2'],budget:700,stars:[300,450],real:'terremoto',
  goal:'O chão vai tremer enquanto o robô atravessa!',tip:'Peças pesadas balançam mais e fazem mais força. Prefira uma estrutura leve, com triângulos, e trave as juntas da pista com 2 pinos.'},
 {w:'Cidade',n:'Dois robôs',cl:13,cr:27,anc:[[13,10],[27,10],[13,13],[27,13]],veh:'dois',tools:['pista','viga','reforcada','pino2'],budget:1000,stars:[620,780],real:'trelica',
  goal:'Dois robôs atravessam juntos, um atrás do outro.',tip:'Com dois robôs, o meio da ponte recebe peso por mais tempo. Faça uma treliça inteira embaixo da pista.'},
 {w:'Cidade',n:'O trem',cl:12,cr:28,anc:[[12,10],[28,10],[12,13],[28,13]],veh:'trem',tools:['pista','viga','reforcada','cabo','fundacao','pino2'],budget:1200,stars:[680,850],real:'viga',
  goal:'Um trem comprido e pesado precisa atravessar.',tip:'O trem espalha o peso pela ponte toda. Uma treliça inteira ou um pilar no meio do rio resolvem.'},
 {w:'Cidade',n:'Ponte levadiça',cl:15,cr:25,anc:[[15,10],[25,10],[15,13],[25,13]],veh:'robo',boat:1,tools:['pista','viga','motor','pino2'],budget:800,stars:[520,650],real:'levadica',
  goal:'Um barco alto vai passar! A ponte precisa abrir para ele e depois fechar para o robô.',tip:'Coloque um motor em cada ponto fixo de cima. As peças presas ao motor sobem com ele. Monte as duas metades com triângulos presos só no motor e deixe 1 furo de espaço no meio.'},
 {w:'Cidade',n:'Grande desafio',cl:10,cr:30,anc:[[10,10],[30,10],[10,13],[30,13]],veh:'caminhao',wind:1,tools:['pista','viga','reforcada','cabo','fundacao','pino2'],budget:2400,stars:[1350,1700],real:'viga',
  goal:'Caminhão pesado, vão enorme e vento. Use tudo o que aprendeu!',tip:'Fundação e pilar no meio do rio, treliça dos dois lados e vigas reforçadas onde ficar vermelho.'},
 {w:'Livre',n:'Modo livre',cl:10,cr:30,rocks:[[8,10,4],[30,32,4]],anc:[[10,10],[30,10],[10,13],[30,13],[10,4],[30,4]],veh:'robo',tools:['pista','viga','reforcada','cabo','fundacao','pino2','motor'],budget:99999,stars:[0,0],free:1,real:'trelica',
  goal:'Invente a sua ponte! Escolha o veículo e teste à vontade.',tip:'Experimente cada tipo de ponte: treliça, arco, pilar e suspensa. Use "Ver forças" para entender quem empurra e quem puxa.'}
];
// ===== INTERFACE =====
const root=document.getElementById('g-ponte');
if(root){
const U=24,K={k:'#1b1724',p:'#5a2d91',pl:'#b393ea',g:'#2fd38a',gd:'#139a62',y:'#ffc928',r:'#ff6b5e',s:'#dde0e6',sd:'#8c8f99',w:'#fff'};
const TOOLS={pista:['Pista','#ffc928'],viga:['Viga','#3a3d46'],reforcada:['Viga reforçada','#3d2f7a'],cabo:['Cabo de aço','#8a94a6'],fundacao:['Fundação','#a3a7ae'],pino2:['2 pinos','#111'],motor:['Motor','#3fb6d6'],apagar:['Apagar','']};
const TIPS={pista:`Onde o veículo anda. Até ${MAXLEN.pista+1} furos.`,viga:`Estrutura. Até ${MAXLEN.viga+1} furos.`,reforcada:`Quase 2 vezes mais forte, porém mais pesada.`,cabo:`Só aguenta puxão (tração). Leve e comprido, até ${MAXLEN.cabo+1} furos.`,fundacao:`Toque no fundo do rio para criar um ponto fixo.`,pino2:`Toque num pino da ponte para travar o ângulo das peças.`,motor:`Toque num ponto fixo vermelho para colocar um motor. As peças presas nele sobem juntas.`,apagar:'Toque numa peça, fundação, motor ou junta de 2 pinos para tirar.'};
let lv=0,nodes=[],beams=[],hist=[],tool='pista',drag=null,selN=null,sim=null,raf=0,view='tensao',slow=false,autoSlow=0,freeVeh='robo';
let rec={};try{rec=JSON.parse(localStorage.getItem('pontesRecordes')||'{}')}catch(e){}
const L=()=>LV[lv];
root.innerHTML=`<style>
.pt-worlds{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 8px}
.pt-worlds button{min-height:44px;padding:0 16px;border-radius:999px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 14px Lexend,sans-serif;cursor:pointer}
.pt-worlds button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.pt-lvls{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.pt-lvls button{min-height:44px;padding:4px 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer;text-align:left;line-height:1.2}
.pt-lvls button small{display:block;color:#e0a300;font-size:12px;letter-spacing:1px}
.pt-lvls button.on{background:var(--pur);border-color:var(--pur);color:#fff}
.pt-info{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 16px;align-items:start;background:var(--gray);border-radius:18px;padding:14px 16px}
.pt-info h3{margin:0 0 4px;font-size:20px}.pt-info p{margin:0}
.pt-badges{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.pt-badges span{background:var(--bg);border-radius:999px;padding:4px 10px;font:700 12px Lexend,sans-serif}
.pt-tipbtn{min-height:44px;padding:0 14px;border-radius:12px;border:2px solid var(--pur);background:var(--bg);color:var(--pur);font:700 14px Lexend,sans-serif;cursor:pointer}
.pt-tip{grid-column:1/-1;background:var(--bg);border-radius:14px;padding:12px 14px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.pt-tip b{display:block;font:700 14px Lexend,sans-serif;margin-bottom:4px;color:var(--pur)}
.pt-tools{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 8px}
.pt-tools button{min-height:44px;padding:0 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.pt-tools button[aria-pressed=true]{border-color:var(--pur);background:color-mix(in srgb,var(--pur) 12%,var(--bg))}
.pt-tools i{display:inline-block;width:20px;height:8px;border-radius:4px}
.pt-ttip{font-size:14px;color:var(--soft);margin:0 0 8px;min-height:20px}
.pt-budget{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font:700 14px Lexend,sans-serif;margin-bottom:8px}
.pt-bbar{flex:1 1 160px;height:10px;border-radius:9px;background:var(--gray);overflow:hidden;min-width:120px}.pt-bbar i{display:block;height:100%;background:var(--grn)}
.pt-budget.over .pt-bbar i{background:#d1343b}.pt-budget small{color:var(--soft);font-weight:600}
.pt-wrap{background:linear-gradient(#cfe6ff,#eef6ff 60%);border-radius:20px;overflow:hidden;position:relative}
.pt-wrap svg{display:block;width:100%;height:auto;touch-action:none;user-select:none}
.pt-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.pt-bar .btn{min-height:44px}
.pt-tg{min-height:44px;padding:0 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer}
.pt-tg[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
#pt-msg{font-weight:700;min-height:26px;margin:6px 0 0}#pt-msg.good{color:var(--grn-ink)}#pt-msg.bad{color:#d1343b}
.pt-stars{font-size:22px;letter-spacing:3px;color:#e0a300}
.pt-leg{display:flex;flex-wrap:wrap;gap:12px;font-size:14px;color:var(--soft);margin-top:6px}
.pt-leg span{display:inline-flex;align-items:center;gap:6px}.pt-leg i{width:28px;height:8px;border-radius:4px;display:inline-block}
.pt-help{background:var(--gray);border-radius:18px;padding:12px 16px;margin-top:14px}
.pt-help summary{font:700 15px Lexend,sans-serif;cursor:pointer;min-height:32px;display:flex;align-items:center}
.pt-help ul{margin:8px 0 0;padding-left:20px}.pt-help li{margin-bottom:4px}
#g-ponte select{width:auto;min-height:40px;padding:0 10px;font:600 14px Inter,sans-serif}
@media(max-width:700px){.pt-info{grid-template-columns:minmax(0,1fr)}.pt-tip{grid-template-columns:minmax(0,1fr)}}
</style>
<div class="pt-worlds" id="pt-worlds"></div>
<div class="pt-lvls" id="pt-lvls"></div>
<div class="pt-info" id="pt-info"></div>
<div class="pt-tools" id="pt-tools" role="group" aria-label="Ferramentas"></div>
<p class="pt-ttip" id="pt-ttip"></p>
<div class="pt-budget" id="pt-budget"></div>
<div class="pt-wrap"><svg id="pt-svg" viewBox="0 0 ${W*U} ${H*U}" role="img" aria-label="Área de construção da ponte"></svg></div>
<div class="pt-bar"><button class="btn g" id="pt-test">▶ Testar a ponte</button><button class="btn o" id="pt-edit" hidden>✎ Voltar a construir</button><button class="btn o" id="pt-undo">↶ Desfazer</button><button class="btn o" id="pt-clr">Limpar</button><button class="pt-tg" id="pt-slow" aria-pressed="false">Câmera lenta</button><button class="pt-tg" id="pt-view" aria-pressed="false">Ver forças</button></div>
<p id="pt-msg" aria-live="polite"></p>
<div class="pt-leg" id="pt-leg"></div>
<details class="pt-help"><summary>Como construir e o que cada peça faz</summary><ul>
<li>Arraste a partir de um <b>pino</b> (ponto preto) ou de um <b>ponto fixo</b> (vermelho) até outro lugar. Ou toque no pino e depois no destino.</li>
<li>Cada junta é um <b>pino</b>, que deixa as peças girarem: por isso quadrados se deformam e <b>triângulos ficam firmes</b>. Com <b>2 pinos</b> a junta trava, mas tem limite.</li>
<li><b>Compressão</b> é quando a peça é empurrada; <b>tração</b>, quando é puxada. Vigas compridas empurradas quebram mais fácil. <b>Cabos</b> só trabalham puxados.</li>
<li>Toque em <b>Ver forças</b> durante o teste: azul é compressão, laranja é tração. Use <b>Câmera lenta</b> para ver onde quebrou.</li></ul></details>`;
const $p=id=>document.getElementById(id);
const nodeAt=(x,y)=>nodes.findIndex(n=>n.x===x&&n.y===y);
const blen=b=>Math.hypot(nodes[b.a].x-nodes[b.b].x,nodes[b.a].y-nodes[b.b].y);
const snap=()=>{hist.push(JSON.stringify({nodes,beams}));if(hist.length>80)hist.shift()};
function load(i){lv=i;stopSim();nodes=L().anc.map(([x,y])=>({x,y,fixed:1}));beams=[];hist=[];selN=null;if(!L().tools.includes(tool))tool=L().tools[0];drawChrome();draw();msg('')}
function msg(t,c){$p('pt-msg').innerHTML=t;$p('pt-msg').className=c||''}
function drawChrome(){
 const worlds=['Rio','Montanha','Cidade','Livre'],cw=L().w;
 $p('pt-worlds').innerHTML=worlds.map(w=>`<button data-w="${w}" aria-pressed="${w===cw}">${w==='Livre'?'Modo livre':'Mundo '+(worlds.indexOf(w)+1)+': '+w}</button>`).join('');
 $p('pt-lvls').innerHTML=LV.map((l,i)=>l.w!==cw?'':`<button data-lv="${i}" class="${i===lv?'on':''}">${l.free?'Modo livre':`${i+1}. ${l.n}`}${rec[i]?`<small>✓ concluída</small>`:''}</button>`).join('');
 const l=L(),badges=[`Veículo: ${VEH[l.free?freeVeh:l.veh].n}`];if(l.wind)badges.push('Vento');if(l.quake)badges.push('Terremoto');if(l.boat)badges.push('Barco passando');
 $p('pt-info').innerHTML=`<div><h3>${l.free?'Modo livre':`Fase ${lv+1} · ${l.n}`}</h3><p>${l.goal}</p><div class="pt-badges">${badges.map(b=>`<span>${b}</span>`).join('')}${l.free?`<label><span class="sr">Veículo</span><select id="pt-veh">${Object.entries(VEH).map(([k,v])=>`<option value="${k}"${k===freeVeh?' selected':''}>${v.n}</option>`).join('')}</select></label>`:''}</div></div><button class="pt-tipbtn" id="pt-tipb" aria-expanded="false">Dica da professora</button><div class="pt-tip" id="pt-tip" hidden><div><b>Dica</b>${l.tip}</div><div><b>Na vida real</b>${REAL[l.real]}</div></div>`;
 $p('pt-tools').innerHTML=[...l.tools,'apagar'].map(t=>`<button data-tool="${t}" aria-pressed="${t===tool}">${TOOLS[t][1]?`<i style="background:${TOOLS[t][1]}"></i>`:'✕'} ${TOOLS[t][0]}</button>`).join('');
 $p('pt-ttip').textContent=TIPS[tool];
 legend();
}
function legend(){$p('pt-leg').innerHTML=view==='forcas'?`<span><i style="background:#2f6fde"></i>compressão (empurrando)</span><span><i style="background:#ff8a1f"></i>tração (puxando)</span><span><i style="background:#c0392b;outline:2px dashed #c0392b"></i>quebrou</span>`:`<span><i style="background:${K.g}"></i>pouca força</span><span><i style="background:${K.y}"></i>força média</span><span><i style="background:${K.r}"></i>quase quebrando</span><span><i style="background:#c0392b;outline:2px dashed #c0392b"></i>quebrou</span>`}
function budgetHUD(){$p('pt-budget').innerHTML=`<span>Peças na ponte: ${beams.length}</span>`}
// ---------- desenho ----------
function terrain(t){const l=L();let s=`<rect x="0" y="${WATER*U}" width="${W*U}" height="${(H-WATER)*U}" fill="#5aa7e8"/><rect x="0" y="${(BED+.15)*U}" width="${W*U}" height="${(H-BED)*U}" fill="#4a7fb3"/><path d="M0 ${WATER*U+8}${Array.from({length:12},()=>'q40 -8 80 0').join('')}" stroke="#8cc4f2" stroke-width="3" fill="none"/>`;
 const cliff=(x0,x1)=>`<rect x="${x0*U}" y="${GY*U}" width="${(x1-x0)*U}" height="${(H-GY)*U}" fill="#a0703f"/><rect x="${x0*U}" y="${GY*U}" width="${(x1-x0)*U}" height="10" fill="#6fbf5a"/><path d="M${x0*U} ${(GY+3)*U}H${x1*U}M${x0*U} ${(GY+6)*U}H${x1*U}" stroke="#8a5e33" stroke-width="3"/>`;
 s+=cliff(0,l.cl)+cliff(l.cr,W);
 for(const r of (l.rocks||[]))s+=`<path d="M${r[0]*U} ${H*U}V${(r[2]+1)*U}q0 -${U} ${U*.6} -${U}H${r[1]*U-U*.6}q${U*.6} 0 ${U*.6} ${U}V${H*U}z" fill="#8d8f96"/><path d="M${r[0]*U+6} ${(r[2]+3)*U}h${(r[1]-r[0])*U-12}M${r[0]*U+6} ${(r[2]+5)*U}h${(r[1]-r[0])*U-12}" stroke="#74767d" stroke-width="3"/>`;
 s+=`<g transform="translate(${(W-1.6)*U} ${GY*U})"><path d="M0 0V-70" stroke="${K.k}" stroke-width="4"/><path d="M2 -70h30l-8 10 8 10H2z" fill="${K.r}" stroke="${K.k}" stroke-width="2.5"/></g>`;
 if(l.wind){const o=((t||0)*120)%(W*U);s+=Array.from({length:6},(_,i)=>{const x=((i*170+o)%(W*U+120))-60,y=(2+i*1.3)*U;return `<path d="M${x} ${y}h60q14 0 14-10" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`}).join('')}
 return s}
function beamShape(p,q,type,col,ghost){const len=Math.hypot(q.x-p.x,q.y-p.y),ang=Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI,Lp=len*U;
 if(type==='cabo')return `<line x1="${p.x*U}" y1="${p.y*U}" x2="${q.x*U}" y2="${q.y*U}" stroke="${col||'#6b7280'}" stroke-width="4" stroke-linecap="round" opacity="${ghost?.6:1}"/>`;
 const th=type==='pista'?14:type==='reforcada'?16:12,fill=col||TOOLS[type][1],hole=type==='pista'?'#c79a10':type==='reforcada'?'#8b7fd1':'#5d6068',n=Math.max(1,Math.round(len));
 return `<g transform="translate(${p.x*U} ${p.y*U}) rotate(${ang})" opacity="${ghost?.6:1}"><rect x="-${th/2}" y="-${th/2}" width="${Lp+th}" height="${th}" rx="${th/2}" fill="${fill}" stroke="${K.k}" stroke-width="1.5"/>${type==='reforcada'?`<rect x="0" y="-2" width="${Lp}" height="4" fill="#00000033"/>`:''}${Array.from({length:n-1},(_,k)=>`<circle cx="${(k+1)*Lp/n}" cy="0" r="3.2" fill="${hole}"/>`).join('')}${type==='pista'?Array.from({length:n},(_,k)=>`<rect x="${(k+.5)*Lp/n-4}" y="${-th/2-4}" width="8" height="4" rx="1" fill="${fill}" stroke="${K.k}" stroke-width="1"/>`).join(''):''}</g>`}
function pinSVG(n,sel){const x=n.x*U,y=n.y*U;let s='';
 if(n.fund)s+=`<rect x="${x-14}" y="${y-2}" width="28" height="${(H-n.y)*U}" fill="#a3a7ae" stroke="${K.k}" stroke-width="1.5"/>`;
 if(n.fixed){s+=`<rect x="${x-9}" y="${y-9}" width="18" height="18" rx="4" fill="${K.r}" stroke="${K.k}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="4" fill="${K.k}"/>`;if(n.motor)s+=`<g transform="translate(${x} ${y})"><circle r="13" fill="#3fb6d6" stroke="${K.k}" stroke-width="2"/><path d="M-6 -2a6 6 0 1 1 2 6" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M-9 -5l3 4 3-4z" fill="#fff"/></g>`}
 else if(n.rigid)s+=`<circle cx="${x-4}" cy="${y}" r="5.5" fill="#111" stroke="#777" stroke-width="1.5"/><circle cx="${x+4}" cy="${y}" r="5.5" fill="#111" stroke="#777" stroke-width="1.5"/>`;
 else s+=`<circle cx="${x}" cy="${y}" r="6.5" fill="#111" stroke="#666" stroke-width="2"/>`;
 if(sel)s+=`<circle cx="${x}" cy="${y}" r="14" fill="none" stroke="${K.gd}" stroke-width="3"/>`;return s}
function validTarget(x,y){const l=L();if(x<0||x>W||y<1)return false;if(y>BED-1)return false;if(inRock(l,x,y))return false;return true}
function draw(){
 const l=L(),g=[];for(let x=0;x<=W;x++)for(let y=1;y<=BED;y++){if(y===BED){if(tool==='fundacao'&&x>l.cl&&x<l.cr&&!inRock(l,x,y)&&nodeAt(x,y)<0)g.push(`<circle cx="${x*U}" cy="${y*U}" r="5" fill="none" stroke="#fff" stroke-width="2.5"/>`);continue}if(validTarget(x,y))g.push(`<circle cx="${x*U}" cy="${y*U}" r="1.6" fill="#a9bfd8"/>`)}
 const bs=beams.map((b,i)=>`<g data-b="${i}">${beamShape(nodes[b.a],nodes[b.b],b.type)}</g>`).join('');
 const ns=nodes.map((n,i)=>`<g data-n="${i}">${pinSVG(n,i===selN)}</g>`).join('');
 let gh='';if(drag&&drag.to){const v=valid(drag.from,drag.to);gh=beamShape(nodes[drag.from],drag.to,tool,v.ok?null:'#ff6b5e',1)+`<g transform="translate(${Math.min(drag.to.x*U+12,W*U-220)} ${drag.to.y*U-16})"><rect x="-4" y="-16" width="${v.ok?130:215}" height="22" rx="6" fill="#fff" stroke="${v.ok?K.gd:K.r}" stroke-width="2"/><text x="4" y="0" font-size="13" font-family="Inter,sans-serif" font-weight="700" fill="${v.ok?K.k:'#c0392b'}">${v.ok?`${TOOLS[tool][0]} ${holesOf(v.len)} furos`:v.why}</text></g>`}
 const hint=tool==='motor'?nodes.map(n=>n.fixed&&!n.fund&&!n.motor?`<circle cx="${n.x*U}" cy="${n.y*U}" r="16" fill="none" stroke="#3fb6d6" stroke-width="3" stroke-dasharray="4 4"/>`:'').join(''):tool==='pino2'?nodes.map(n=>!n.fixed&&!n.rigid?`<circle cx="${n.x*U}" cy="${n.y*U}" r="12" fill="none" stroke="${K.gd}" stroke-width="3" stroke-dasharray="4 4"/>`:'').join(''):'';
 $p('pt-svg').innerHTML=terrain()+g.join('')+bs+ns+gh+hint+vehSVG(null)+(l.boat?boatSVG(0):'');
 budgetHUD();
}
// veículos
function vehSVG(S){const l=L(),v=VEH[l.free?freeVeh:l.veh];const fx=S?S.veh.x:2+(-v.ax[v.ax.length-1][0]);const ys=S?S.veh.ys:v.ax.map(()=>GY);const sp=S?S.veh.spin:0;
 const P=v.ax.map(([o],i)=>({x:(fx+o)*U,y:ys[i]*U}));
 const wheel=(p,r=9)=>`<g transform="translate(${p.x} ${p.y-r-1}) rotate(${sp})"><circle r="${r}" fill="#2b2d33" stroke="${K.k}" stroke-width="2"/><path d="M-${r*.6} 0h${r*1.2}M0 -${r*.6}v${r*1.2}" stroke="#3fb6d6" stroke-width="3"/></g>`;
 const body=(a,b,h,fill,extra='')=>{const ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,len=Math.hypot(b.x-a.x,b.y-a.y);return `<g transform="translate(${b.x} ${b.y-16}) rotate(${ang})"><rect x="-12" y="${-h}" width="${len+24}" height="${h}" rx="6" fill="${fill}" stroke="${K.k}" stroke-width="2"/>${extra}</g>`};
 let s='';const kind=l.free?freeVeh:l.veh;
 if(kind==='robo'||kind==='dois'){for(let i=0;i<P.length;i+=2){const a=P[i+1],b=P[i];s+=body(a,b,26,'#f4f5f8',`<rect x="10" y="-22" width="28" height="18" rx="3" fill="#20222a"/><circle cx="18" cy="-13" r="2.5" fill="#fff"/><circle cx="30" cy="-13" r="2.5" fill="#fff"/><rect x="${Math.hypot(b.x-a.x,b.y-a.y)+8}" y="-20" width="10" height="12" rx="3" fill="${K.k}"/>`)+wheel(a)+wheel(b)}}
 else if(kind==='caminhao'){s+=body(P[2],P[1],30,'#ffc928',`<path d="M4 -22h${Math.hypot(P[1].x-P[2].x,P[1].y-P[2].y)+12}" stroke="#e0a300" stroke-width="3"/>`)+body(P[1],P[0],34,'#ff6b5e',`<rect x="${Math.hypot(P[0].x-P[1].x,P[0].y-P[1].y)-10}" y="-28" width="18" height="12" rx="2" fill="#cfe9ff" stroke="${K.k}" stroke-width="1.5"/>`)+P.map(p=>wheel(p,10)).join('')}
 else{for(let i=0;i<P.length;i+=2){const a=P[i+1],b=P[i];s+=body(a,b,24,i===0?'#5a2d91':'#2fd38a',i===0?`<rect x="${Math.hypot(b.x-a.x,b.y-a.y)}" y="-34" width="10" height="12" fill="${K.k}"/>`:'')+wheel(a,8)+wheel(b,8)}}
 return `<g>${s}</g>`}
function boatSVG(S){const l=L();if(!l.boat)return '';const cx=(l.cl+l.cr)/2*U;const show=S?(S.phase==='barco'&&S.lift>=1?1:S.phase==='barco'?.35:0):.25;if(!show)return '';
 return `<g opacity="${show}" transform="translate(${cx} ${WATER*U})"><path d="M-70 -14h140l-20 22h-100z" fill="#ffffff" stroke="${K.k}" stroke-width="3"/><path d="M0 -14V-${(WATER-6)*U}" stroke="${K.k}" stroke-width="4"/><path d="M4 -${(WATER-6.5)*U}L60 -30H4z" fill="#ff6b5e" stroke="${K.k}" stroke-width="2"/><path d="M-4 -${(WATER-8)*U}L-50 -40H-4z" fill="#ffc928" stroke="${K.k}" stroke-width="2"/></g>`}
// ---------- edição ----------
function valid(a,to){const p=nodes[a];const len=Math.hypot(to.x-p.x,to.y-p.y);const j=nodeAt(to.x,to.y);
 if(len<1||j===a)return {ok:false,why:'muito curta',len};
 if(len>MAXLEN[tool]+.01)return {ok:false,why:`${TOOLS[tool][0]}: no máximo ${MAXLEN[tool]+1} furos`,len};
 if(j<0&&!validTarget(to.x,to.y))return {ok:false,why:'não dá para prender aí',len};
 if(j>=0&&beams.some(b=>(b.a===a&&b.b===j)||(b.a===j&&b.b===a)))return {ok:false,why:'já existe essa peça',len};
 return {ok:true,len}}
function addBeam(a,to){const v=valid(a,to);if(!v.ok){msg(v.why,'bad');return}snap();let j=nodeAt(to.x,to.y);if(j<0){nodes.push({x:to.x,y:to.y});j=nodes.length-1}beams.push({a,b:j,type:tool});msg('')}
function prune(){const used=new Set();beams.forEach(b=>{used.add(b.a);used.add(b.b)});const map=[],nn=[];nodes.forEach((n,i)=>{if(n.fixed||used.has(i)){map[i]=nn.length;nn.push(n)}});beams.forEach(b=>{b.a=map[b.a];b.b=map[b.b]});nodes=nn;selN=null}
function ptAt(cx,cy){const m=$p('pt-svg').getScreenCTM();if(!m)return null;const p=new DOMPoint(cx,cy).matrixTransform(m.inverse());return {fx:p.x/U,fy:p.y/U,x:Math.round(p.x/U),y:Math.round(p.y/U)}}
function nearNode(pt){let best=-1,bd=.6;nodes.forEach((n,i)=>{const d=Math.hypot(n.x-pt.fx,n.y-pt.fy);if(d<bd){bd=d;best=i}});return best}
const isBuild=t=>['pista','viga','reforcada','cabo'].includes(t);
$p('pt-svg').addEventListener('pointerdown',e=>{if(sim)return;const pt=ptAt(e.clientX,e.clientY);if(!pt)return;const n=nearNode(pt),l=L();
 if(tool==='apagar'){if(n>=0&&(nodes[n].fund||nodes[n].motor||nodes[n].rigid)){snap();const nd=nodes[n];if(nd.fund){beams=beams.filter(b=>b.a!==n&&b.b!==n);nd.fixed=0;nd.fund=0}else if(nd.motor)nd.motor=0;else nd.rigid=0;prune();draw();return}
  const bEl=e.target.closest('[data-b]');if(bEl){snap();beams.splice(+bEl.dataset.b,1);prune();draw()}return}
 if(tool==='fundacao'){if(pt.y===BED&&pt.x>l.cl&&pt.x<l.cr&&nodeAt(pt.x,BED)<0&&!inRock(l,pt.x,BED)){snap();nodes.push({x:pt.x,y:BED,fixed:1,fund:1});draw();msg('')}else msg('Toque num dos círculos brancos no fundo do rio.','bad');return}
 if(tool==='motor'){if(n>=0&&nodes[n].fixed&&!nodes[n].fund){snap();nodes[n].motor=!nodes[n].motor;draw();msg('')}else msg('Toque num ponto fixo vermelho para colocar o motor.','bad');return}
 if(tool==='pino2'){if(n>=0&&!nodes[n].fixed){snap();nodes[n].rigid=!nodes[n].rigid;draw();msg('')}else msg('Toque num pino preto da ponte.','bad');return}
 if(n<0){if(selN!=null){addBeam(selN,{x:pt.x,y:pt.y});selN=null;draw()}return}
 e.preventDefault();drag={from:n,x0:e.clientX,y0:e.clientY,to:null,moved:false}});
addEventListener('pointermove',e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<6)return;drag.moved=true;const pt=ptAt(e.clientX,e.clientY);if(!pt)return;const j=nearNode(pt);drag.to=j>=0?{x:nodes[j].x,y:nodes[j].y}:{x:pt.x,y:pt.y};draw()});
addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;
 if(!d.moved){if(selN!=null&&selN!==d.from){addBeam(selN,{x:nodes[d.from].x,y:nodes[d.from].y});selN=null}else selN=selN===d.from?null:d.from;draw();return}
 if(d.to)addBeam(d.from,d.to);draw()});
addEventListener('pointercancel',()=>{if(drag){drag=null;draw()}});
root.addEventListener('change',e=>{if(e.target.id==='pt-veh'){freeVeh=e.target.value;drawChrome();draw()}});
root.addEventListener('click',e=>{
 const w=e.target.closest('[data-w]');if(w){const i=LV.findIndex(l=>l.w===w.dataset.w);load(i);return}
 const lb=e.target.closest('[data-lv]');if(lb){load(+lb.dataset.lv);return}
 const t=e.target.closest('[data-tool]');if(t&&!sim){tool=t.dataset.tool;selN=null;drawChrome();draw();return}
 const id=e.target.closest('button')?.id;
 if(id==='pt-tipb'){const tp=$p('pt-tip');tp.hidden=!tp.hidden;e.target.setAttribute('aria-expanded',!tp.hidden)}
 if(id==='pt-test')test();
 if(id==='pt-edit'){stopSim();draw();msg('')}
 if(id==='pt-undo'&&!sim){const h=hist.pop();if(h){const o=JSON.parse(h);nodes=o.nodes;beams=o.beams;selN=null}draw()}
 if(id==='pt-clr'&&!sim){snap();nodes=L().anc.map(([x,y])=>({x,y,fixed:1}));beams=[];selN=null;draw();msg('')}
 if(id==='pt-slow'){slow=!slow;e.target.setAttribute('aria-pressed',slow)}
 if(id==='pt-view'){view=view==='forcas'?'tensao':'forcas';$p('pt-view').setAttribute('aria-pressed',view==='forcas');legend();if(sim)render()}
 if(id==='pt-next'){load(Math.min(lv+1,LV.length-1))}
 if(id==='pt-copy'){const tx=e.target.dataset.txt;(navigator.clipboard?.writeText(tx)||Promise.reject()).then(()=>{e.target.textContent='Copiado!'}).catch(()=>{e.target.textContent='Não deu para copiar'})}
});
// ---------- simulação ----------
function stopSim(){cancelAnimationFrame(raf);sim=null;$p('pt-test').hidden=false;$p('pt-edit').hidden=true;['pt-undo','pt-clr'].forEach(i=>$p(i).disabled=false);root.querySelectorAll('[data-tool]').forEach(b=>b.disabled=false)}
function test(){if(!beams.length){msg('Construa a ponte primeiro: arraste a partir de um ponto fixo vermelho.','bad');return}
 const l=Object.assign({},L());if(l.free)l.veh=freeVeh;
 sim=makeSim(l,nodes,beams);selN=null;autoSlow=0;let acc=0,lastBroke=0;
 $p('pt-test').hidden=true;$p('pt-edit').hidden=false;['pt-undo','pt-clr'].forEach(i=>$p(i).disabled=true);root.querySelectorAll('[data-tool]').forEach(b=>b.disabled=true);
 msg(l.boat?'O barco está chegando: a ponte vai abrir...':'Testando...');
 const loop=()=>{if(!sim)return;const sp=(slow||autoSlow>0)?.25:1;acc+=sp;if(autoSlow>0)autoSlow--;
  while(acc>=1&&sim.status==='run'){sim.step();acc-=1;if(sim.broke>lastBroke){lastBroke=sim.broke;if(!slow)autoSlow=120}}
  if(l.boat&&sim.phase==='veiculo'&&!sim.saidGo){sim.saidGo=1;msg('O barco passou! Agora o robô vai atravessar.')}
  render();if(sim.status!=='run'){finish();return}raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop)}
function col(b){if(b.broken)return '#c0392b';const lim=b.f>0?b.maxC:b.maxT;const r=Math.min(1,Math.abs(b.f)/(isFinite(lim)?lim:b.maxT));
 if(view==='forcas'){if(Math.abs(b.f)<1)return b.type==='cabo'?'#9aa3b2':'#b9bec7';const a=.35+.65*r;return b.f>0?`rgba(47,111,222,${a})`:`rgba(255,138,31,${a})`}
 if(b.type==='pista'&&r<.4)return null;return r<.4?K.g:r<.75?K.y:K.r}
function render(){const S=sim;if(!S)return;const N=S.N;
 const bs=S.B.map(b=>{const p=N[b.a],q=N[b.b];if(b.broken){const mx=(p.x+q.x)/2,my=(p.y+q.y)/2,dx=(q.x-p.x)*.08,dy=(q.y-p.y)*.08;return beamShape(p,{x:mx-dx,y:my-dy},b.type,'#c0392b')+beamShape({x:mx+dx,y:my+dy},q,b.type,'#c0392b')}return beamShape(p,q,b.type,col(b))}).join('');
 const ns=N.map(n=>pinSVG(n,false)).join('');
 $p('pt-svg').innerHTML=terrain(S.t)+bs+ns+vehSVG(S)+boatSVG(S);
}
function finish(){const S=sim,l=L();cancelAnimationFrame(raf);
 if(S.status==='win'){if(!l.free)window.dispatchEvent(new CustomEvent('imo:progresso',{detail:{jogo:'ponte',fase:lv+1,pontos:beams.length}}));if(!l.free&&!rec[lv]){rec[lv]={ok:1,p:beams.length};try{localStorage.setItem('pontesRecordes',JSON.stringify(rec))}catch(e){}drawChrome()}
  const txt=l.free?`Construa a ponte (modo livre): ponte aprovada com ${VEH[freeVeh].n.toLowerCase()}!`:`Construa a ponte: Fase ${lv+1} (${l.n}) concluída com ${beams.length} peças!`;
  msg(`Ponte aprovada! Engenharia de primeira!${S.slipped?` (${S.slipped} junta${S.slipped>1?'s':''} de 2 pinos girou)`:''} <button class="btn o" id="pt-copy" data-txt="${txt.replace(/"/g,'&quot;')}" style="min-height:40px;margin-left:6px">Copiar resultado</button>${!l.free&&lv<LV.length-2?'<button class="btn g" id="pt-next" style="min-height:40px;margin-left:6px">Próxima fase →</button>':''}`,'good')}
 else msg(S.why+(S.broke?` ${S.broke} peça${S.broke>1?'s quebraram':' quebrou'}. Toque em "Ver forças" e "Câmera lenta" e teste de novo para ver onde.`:''),'bad');
 S.status='end';
}
window.Ponte={reset(){stopSim();load(0)}};
load(0);
}
})();
