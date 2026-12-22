/* Monte o circuito: bateria, fios, LED, lâmpada, buzina, motor, interruptor e resistor.
   O circuito é calculado de verdade (análise nodal), então série e paralelo se comportam como na vida real. */
(function(){
const root=document.getElementById('g-circuito');if(!root)return;
const S=60,PAD=34;let COLS=12,ROWS=7;
const VBAT=9,RBAT=1,RW=0.01;
const SPEC={
 bateria:{n:'Bateria 9 V',d:'Dá energia ao circuito. A corrente sai pelo + e volta pelo −.'},
 lampada:{n:'Lâmpada',d:'Acende quando a corrente passa. Mais corrente, mais brilho.',R:30},
 led:{n:'LED',d:'Só acende de um lado: a perna + vai para o lado do + da bateria. Precisa de resistor.'},
 resistor:{n:'Resistor',d:'Segura a corrente para proteger o LED. Este é de 330 Ω.',R:330},
 buzina:{n:'Buzina',d:'Apita quando a corrente passa.',R:450},
 motor:{n:'Motor',d:'Gira a hélice. Invertendo a bateria, gira para o outro lado.',R:30},
 interruptor:{n:'Interruptor',d:'Abre e fecha o caminho. Toque nele para ligar e desligar.'}
};
const LIT={lampada:.29,led:.02,buzina:.012,motor:.29};
const FASES=[
 {n:'Acenda a lâmpada',goal:'Ligue a bateria à lâmpada com dois fios, formando um caminho fechado.',tools:['lampada'],init:[['bateria',1,3,3]],
  tip:'A corrente sai do + da bateria, passa pela lâmpada e volta pelo −. Se o caminho abrir em algum ponto, nada funciona: isso é um circuito aberto.',
  check:c=>c.lit('lampada')>=1,ok:'Circuito fechado! A energia da bateria virou luz.'},
 {n:'O LED tem lado certo',goal:'Acenda o LED sem queimar. Use o resistor para proteger o LED.',tools:['led','resistor'],init:[['bateria',1,3,3]],
  tip:'A perna + do LED vai para o lado do + da bateria. Sem resistor passa corrente demais e o LED queima. Com o resistor no caminho, ele acende certinho.',
  check:c=>c.lit('led')>=1&&!c.burned,ok:'LED aceso! O resistor segurou a corrente e o LED ficou protegido.'},
 {n:'Liga e desliga',goal:'Coloque um interruptor no caminho da lâmpada. Toque no interruptor para ligar e desligar.',tools:['lampada','interruptor'],init:[['bateria',1,3,3]],
  tip:'O interruptor abre e fecha o caminho da corrente. Aberto, o circuito fica interrompido e a lâmpada apaga.',
  check:c=>c.count('interruptor')>=1&&c.lit('lampada')>=1&&c.controls('lampada'),ok:'Agora você controla a lâmpada: interruptor fechado, circuito fechado; aberto, circuito aberto.'},
 {n:'Lâmpadas em série',goal:'Ligue duas lâmpadas em série: uma depois da outra, num caminho só.',tools:['lampada'],init:[['bateria',1,3,3]],
  tip:'Em série, a corrente passa por uma lâmpada e depois pela outra. Ligue a saída da primeira lâmpada na entrada da segunda.',
  check:c=>c.lamps().length>=2&&c.lamps().every(p=>p.b>.2)&&c.sameCurrent('lampada')&&c.lamps().every(p=>p.b<.75),
  ok:'Em série! Repare que as duas brilham menos: elas dividem a energia da bateria. E se você tirar uma, a outra apaga, porque o caminho é um só.'},
 {n:'Lâmpadas em paralelo',goal:'Agora ligue duas lâmpadas em paralelo: cada uma com o seu caminho até a bateria.',tools:['lampada'],init:[['bateria',1,3,3]],
  tip:'Em paralelo, as duas lâmpadas ficam ligadas nos mesmos dois pontos: as duas pernas da esquerda juntas e as duas da direita juntas.',
  check:c=>c.lamps().length>=2&&c.lamps().every(p=>p.b>.85),
  ok:'Em paralelo! Cada lâmpada recebe a força toda da bateria e brilha forte. Se uma apagar, a outra continua acesa. É assim que as lâmpadas de casa são ligadas.'},
 {n:'LEDs em série',goal:'Acenda dois LEDs em série com um resistor só.',tools:['led','resistor'],init:[['bateria',1,3,3]],
  tip:'Ligue o − do primeiro LED no + do segundo. O resistor pode ficar em qualquer ponto do caminho.',
  check:c=>c.lit('led')>=2&&!c.burned&&c.sameCurrent('led'),ok:'Os dois LEDs dividem a mesma corrente. Cada LED "gasta" um pouco da tensão da bateria.'},
 {n:'Como em casa',goal:'Duas lâmpadas, dois interruptores: cada interruptor acende só a sua lâmpada.',tools:['lampada','interruptor'],init:[['bateria',1,3,3]],
  tip:'Monte as lâmpadas em paralelo e coloque um interruptor no caminho de cada uma.',
  check:c=>c.lamps().length>=2&&c.count('interruptor')>=2&&c.eachOwnSwitch(),ok:'É assim na sua casa: cada cômodo tem o seu interruptor, e as lâmpadas estão em paralelo.'},
 {n:'Campainha',goal:'Faça uma campainha: a buzina toca só quando o interruptor está fechado.',tools:['buzina','interruptor'],init:[['bateria',1,3,3]],
  tip:'É igual ao circuito da lâmpada com interruptor, trocando a lâmpada pela buzina.',
  check:c=>c.count('buzina')>=1&&c.count('interruptor')>=1&&c.controls('buzina'),ok:'Trim! A buzina é um atuador: transforma energia elétrica em som.'},
 {n:'Ventilador com luz',goal:'Faça o motor girar e um LED acender junto, avisando que o ventilador está ligado.',tools:['motor','led','resistor','interruptor'],init:[['bateria',1,3,3]],
  tip:'Ligue o motor e o conjunto LED + resistor em paralelo, cada um no seu caminho até a bateria.',
  check:c=>c.lit('motor')>=1&&c.lit('led')>=1&&!c.burned,ok:'Motor e LED funcionando juntos! Agora gire a bateria duas vezes e veja o motor girar ao contrário. E o LED, acende?'},
 {n:'Laboratório livre',goal:'Monte o circuito que quiser com todas as peças.',tools:['bateria','lampada','led','resistor','buzina','motor','interruptor'],init:[['bateria',1,3,3]],free:1,
  tip:'Teste: o que acontece com o brilho quando você junta mais lâmpadas em série? E em paralelo?',check:()=>false}
];
let sentP={},lv=0,parts=[],wires=[],hist=[],tool='mover',sel=-1,drag=null,res=null,unlocked=false,sound=true,showI=true,raf=0,last=0,done={},audio=null;
try{done=JSON.parse(localStorage.getItem('circuitoFases')||'{}')}catch(e){}
const DIR=[[1,0],[0,1],[-1,0],[0,-1]];
const term=p=>{const d=DIR[p.r];return [[p.x,p.y],[p.x+2*d[0],p.y+2*d[1]]]};
const inB=(x,y)=>x>=0&&y>=0&&x<COLS&&y<ROWS;
const key=([x,y])=>x+','+y;
const px=x=>PAD+x*S;
const snap=()=>{hist.push(JSON.stringify({parts,wires}));if(hist.length>80)hist.shift()};

// ---------- cálculo do circuito ----------
function solve(P,Wr){
 const id=new Map(),nk=k=>{if(!id.has(k))id.set(k,id.size);return id.get(k)};
 P.forEach(p=>term(p).forEach(t=>nk(key(t))));Wr.forEach(w=>{nk(key(w.a));nk(key(w.b))});
 const n=id.size;if(!n)return {P:[],W:[],bat:0};
 const els=[];// {a,b,g,e,kind,ref}
 Wr.forEach((w,i)=>els.push({a:id.get(key(w.a)),b:id.get(key(w.b)),g:1/RW,e:0,w:i}));
 P.forEach((p,i)=>{const [A,B]=term(p).map(t=>id.get(key(t)));const s=SPEC[p.t];
  if(p.t==='bateria')els.push({a:A,b:B,g:1/RBAT,e:VBAT,p:i});
  else if(p.t==='interruptor'){if(p.on)els.push({a:A,b:B,g:1/RW,e:0,p:i});else els.push({a:A,b:B,g:1e-9,e:0,p:i})}
  else if(p.t==='led')els.push({a:A,b:B,g:1/10,e:2,p:i,led:1,on:1});
  else els.push({a:A,b:B,g:1/s.R,e:0,p:i})});
 let V=new Array(n).fill(0);
 for(let it=0;it<30;it++){
  const G=Array.from({length:n},()=>new Float64Array(n+1));
  for(let k=0;k<n;k++)G[k][k]+=1e-9;
  G[0][0]+=1;// referência
  for(const e of els){let g=e.g,E=e.e;if(e.led&&!e.on){g=1e-9;E=0}
   G[e.a][e.a]+=g;G[e.b][e.b]+=g;G[e.a][e.b]-=g;G[e.b][e.a]-=g;G[e.a][n]+=g*E;G[e.b][n]-=g*E}
  // eliminação de Gauss
  for(let c=0;c<n;c++){let m=c;for(let r=c+1;r<n;r++)if(Math.abs(G[r][c])>Math.abs(G[m][c]))m=r;[G[c],G[m]]=[G[m],G[c]];const pv=G[c][c]||1e-12;
   for(let r=0;r<n;r++){if(r===c)continue;const f=G[r][c]/pv;if(f)for(let k=c;k<=n;k++)G[r][k]-=f*G[c][k]}}
  V=G.map((row,i)=>row[n]/(row[i]||1e-12));
  let ch=false;for(const e of els)if(e.led){const vd=V[e.a]-V[e.b];if(e.on&&(vd-2)*10<0){e.on=0;ch=true}else if(!e.on&&vd>2.0001){e.on=1;ch=true}}
  if(!ch)break}
 const cur=e=>{let g=e.g,E=e.e;if(e.led&&!e.on){g=1e-9;E=0}return g*(V[e.a]-V[e.b])-g*E};
 const out={P:P.map(()=>({I:0})),W:Wr.map(()=>({I:0})),bat:0};
 for(const e of els){const I=cur(e);if(e.w!=null)out.W[e.w].I=I;else out.P[e.p].I=I}
 P.forEach((p,i)=>{const I=out.P[i].I,a=Math.abs(I);const o=out.P[i];
  if(p.t==='bateria'){o.out=-I;out.bat=Math.max(out.bat,-I);o.short=-I>1}
  else if(p.t==='led'){o.burn=I>.045;o.b=o.burn?0:Math.min(1,Math.max(0,I)/LIT.led);o.on=!o.burn&&I>.003}
  else if(p.t in LIT){o.b=Math.min(1,a/LIT[p.t]);o.on=a>(p.t==='lampada'?.04:p.t==='motor'?.06:.008)}});
 return out}
function checker(){
 const R=res,on=t=>parts.filter((p,i)=>p.t===t&&R.P[i].on).length;
 const sw=parts.map((p,i)=>p.t==='interruptor'?i:-1).filter(i=>i>=0);
 const withSw=st=>{const P=parts.map((p,i)=>{const k=sw.indexOf(i);return k>=0?{...p,on:st[k]}:p});return solve(P,wires)};
 return {
  lit:on,count:t=>parts.filter(p=>p.t===t).length,burned:R.P.some(o=>o.burn),
  lamps:()=>parts.map((p,i)=>p.t==='lampada'?R.P[i]:null).filter(Boolean),
  sameCurrent:t=>{const I=parts.map((p,i)=>p.t===t?Math.abs(R.P[i].I):null).filter(x=>x!=null);return I.length>=2&&Math.max(...I)-Math.min(...I)<.03*Math.max(...I)&&Math.abs(R.bat-I[0])<.05*R.bat},
  controls:t=>{if(!sw.length)return false;const all=withSw(sw.map(()=>1)),none=withSw(sw.map(()=>0));const f=r=>parts.some((p,i)=>p.t===t&&r.P[i].on);return f(all)&&!f(none)},
  eachOwnSwitch:()=>{if(sw.length>4)return false;const L=parts.map((p,i)=>p.t==='lampada'?i:-1).filter(i=>i>=0);const states=[];
   for(let m=0;m<1<<sw.length;m++){const st=sw.map((_,k)=>m>>k&1);const r=withSw(st);states.push([st,L.map(i=>r.P[i].on?1:0)])}
   // cada lâmpada deve seguir exatamente um interruptor, e lâmpadas diferentes seguem interruptores diferentes
   const owner=L.map((_,j)=>sw.findIndex((_,k)=>states.every(([st,l])=>l[j]===st[k])));
   return owner.every(o=>o>=0)&&new Set(owner).size===owner.length}
 }}

// ---------- desenho ----------
const K='#1b1724';
function lbl(p,x,y,t,size=15,fill=K){return `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" font-family="Lexend,sans-serif" fill="${fill}" text-anchor="middle" dominant-baseline="central" transform="rotate(${-p.r*90} ${x} ${y})">${t}</text>`}
function partSVG(p,o,i){const on=o&&o.on,b=o?o.b||0:0;let s='';
 const lead=`<path d="M0 0H120" stroke="#9aa0aa" stroke-width="6" stroke-linecap="round"/>`;
 if(p.t==='bateria'){const hot=o&&o.short;s=`<path d="M0 0H120" stroke="#9aa0aa" stroke-width="6"/><rect x="26" y="-24" width="68" height="48" rx="7" fill="${hot?'#c0392b':'#2b2d33'}" stroke="${K}" stroke-width="2.5"/><rect x="26" y="-24" width="14" height="48" rx="5" fill="#ff8a1f"/>${lbl(p,14,-22,'+',20,'#c0392b')}${lbl(p,106,-22,'−',20)}${lbl(p,67,0,'9 V',15,'#fff')}`}
 else if(p.t==='lampada'){s=lead+(b>.02?`<circle cx="60" cy="-22" r="${28+b*14}" fill="#ffd84d" opacity="${.18+b*.5}"/>`:'')+`<rect x="48" y="-8" width="24" height="14" rx="3" fill="#a3a7ae" stroke="${K}" stroke-width="2"/><circle cx="60" cy="-24" r="17" fill="${b>.02?`rgb(255,${236-b*20},${150-b*100})`:'#f4f5f8'}" stroke="${K}" stroke-width="2.5"/><path d="M53 -9V-22l4 -6 3 6 3 -6 4 6V-9" fill="none" stroke="${b>.02?'#e07b00':'#777'}" stroke-width="2"/>`}
 else if(p.t==='led'){const burn=o&&o.burn,c=burn?'#4a4a4a':'#ff3b3b';s=`<path d="M0 0H50V-6M120 0H70V-6" stroke="#9aa0aa" stroke-width="5" fill="none" stroke-linejoin="round"/>`+(b>.02?`<circle cx="60" cy="-22" r="${22+b*12}" fill="#ff3b3b" opacity="${.15+b*.45}"/>`:'')+`<path d="M46 -6V-22a14 14 0 0 1 28 0V-6z" fill="${c}" opacity="${burn?1:.55+b*.45}" stroke="${K}" stroke-width="2.5"/><rect x="43" y="-9" width="34" height="6" rx="2" fill="${c}" stroke="${K}" stroke-width="2"/>${lbl(p,22,-16,'+',18,'#c0392b')}${lbl(p,98,-16,'−',18)}`+(burn?`<path d="M56 -40q-6 -8 0 -14t0 -14M66 -42q6 -8 0 -14" stroke="#888" stroke-width="3" fill="none" stroke-linecap="round"/>`:'')}
 else if(p.t==='resistor'){s=lead+`<rect x="34" y="-11" width="52" height="22" rx="9" fill="#e8c99b" stroke="${K}" stroke-width="2.5"/><rect x="44" y="-11" width="5" height="22" fill="#ff8a1f"/><rect x="53" y="-11" width="5" height="22" fill="#ff8a1f"/><rect x="62" y="-11" width="5" height="22" fill="#8b4513"/><rect x="74" y="-11" width="4" height="22" fill="#d4a017"/>`}
 else if(p.t==='buzina'){s=lead+`<circle cx="60" cy="-4" r="22" fill="#20222a" stroke="${K}" stroke-width="2.5"/><circle cx="60" cy="-4" r="5" fill="#555"/>`+(on?`<g class="ck-wave" fill="none" stroke="var(--pur-strong,#5a2d91)" stroke-width="3.5" stroke-linecap="round"><path d="M88 -18q8 14 0 28M96 -26q14 22 0 44"/><path d="M32 -18q-8 14 0 28M24 -26q-14 22 0 44"/></g>`:'')}
 else if(p.t==='motor'){s=lead+`<rect x="38" y="-18" width="44" height="34" rx="9" fill="#c9ccd3" stroke="${K}" stroke-width="2.5"/><rect x="58" y="-34" width="4" height="18" fill="#777"/><g class="ck-rot" data-v="${o?o.I:0}" data-on="${on?1:0}" transform="translate(60 -38)"><g><path d="M0 0L-26 -8a8 8 0 0 1 2 -10zM0 0L26 8a8 8 0 0 1 -2 10z" fill="#3fb6d6" stroke="${K}" stroke-width="2"/><circle r="5" fill="${K}"/></g></g>`}
 else if(p.t==='interruptor'){s=`<path d="M0 0H40M80 0H120" stroke="#9aa0aa" stroke-width="6" stroke-linecap="round"/><rect x="30" y="-6" width="60" height="18" rx="6" fill="#fff4d6" stroke="${K}" stroke-width="2.5"/><circle cx="42" cy="0" r="5" fill="${K}"/><circle cx="78" cy="0" r="5" fill="${K}"/><path d="M42 0L${p.on?'78 -2':'72 -26'}" stroke="#d1343b" stroke-width="7" stroke-linecap="round"/>${lbl(p,60,26,p.on?'ligado':'desligado',12,'#555')}`}
 const selS=i===sel?`<rect x="-14" y="-52" width="148" height="88" rx="14" fill="none" stroke="var(--pur)" stroke-width="3" stroke-dasharray="6 5"/>`:'';
 return `<g data-p="${i}" transform="translate(${px(p.x)} ${px(p.y)}) rotate(${p.r*90})" style="cursor:pointer">${selS}<rect x="-10" y="-48" width="140" height="80" fill="transparent"/>${s}<circle r="7" fill="#c9ccd3" stroke="${K}" stroke-width="2"/><circle cx="120" r="7" fill="#c9ccd3" stroke="${K}" stroke-width="2"/></g>`}
const WCOL=['#d1343b','#1b1724','#2f6fde','#139a62','#e07b00'];
function draw(){
 res=solve(parts,wires);
 let g='';for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)g+=`<circle cx="${px(x)}" cy="${px(y)}" r="${tool==='fio'?5:3.5}" fill="${tool==='fio'?'#8a7fb0':'#c3c6cf'}"/>`;
 const ws=wires.map((w,i)=>{const I=res.W[i].I,a=Math.abs(I);const d=`M${px(w.a[0])} ${px(w.a[1])}L${px(w.b[0])} ${px(w.b[1])}`;
  return `<g data-w="${i}"><path d="${d}" stroke="transparent" stroke-width="24"/><path d="${d}" stroke="${WCOL[i%WCOL.length]}" stroke-width="8" stroke-linecap="round"/>${showI&&a>.001?`<path class="ck-flow" data-v="${I>0?1:-1}" data-s="${Math.min(1,.25+a*2.5)}" d="${d}" stroke="#ffe066" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 17"/>`:''}</g>`}).join('');
 const ps=parts.map((p,i)=>partSVG(p,res.P[i],i)).join('');
 let gh='';if(drag&&drag.kind==='fio'&&drag.to){gh=`<path d="M${px(drag.a[0])} ${px(drag.a[1])}L${px(drag.to[0])} ${px(drag.to[1])}" stroke="var(--pur)" stroke-width="8" stroke-linecap="round" opacity=".5"/>`}
 if(drag&&drag.kind==='fio'&&!drag.to||selPt)gh+=`<circle cx="${px((drag?.a||selPt)[0])}" cy="${px((drag?.a||selPt)[1])}" r="12" fill="none" stroke="var(--pur)" stroke-width="3"/>`;
 $c('ck-svg').innerHTML=g+ps+ws+gh;
 status();
}
function status(){const f=FASES[lv],c=checker(),R=res;let warn='';
 if(R.P.some((o,i)=>parts[i].t==='bateria'&&o.short))warn=`<div class="ck-warn"><b>Curto-circuito!</b> A corrente foi direto do + para o − da bateria, sem passar por nenhuma peça. Na vida real a bateria esquenta muito e pode estragar ou até pegar fogo. Coloque uma peça no caminho.</div>`;
 else if(R.P.some(o=>o.burn))warn=`<div class="ck-warn"><b>O LED queimou!</b> Passou corrente demais por ele. Coloque um resistor no caminho do LED para segurar a corrente.</div>`;
 const rows=parts.map((p,i)=>{const o=R.P[i];if(p.t==='bateria')return `<li><span>Bateria</span><b>${Math.round(Math.max(0,o.out)*1000)} mA saindo</b></li>`;if(!(p.t in LIT))return '';
  const st=p.t==='led'?(o.burn?'queimou':o.on?'aceso':'apagado'):p.t==='lampada'?(o.on?`acesa · brilho ${Math.round(o.b*100)}%`:'apagada'):p.t==='buzina'?(o.on?'tocando':'em silêncio'):(o.on?`girando ${o.I>0?'→':'←'}`:'parado');
  const nm=SPEC[p.t].n+' '+(parts.slice(0,i+1).filter(q=>q.t===p.t).length);return `<li><span>${nm}</span><b>${Math.round(Math.abs(o.I)*1000)} mA · ${st}</b></li>`}).join('');
 $c('ck-meter').innerHTML=warn+`<ul>${rows}</ul>`;
 const win=!f.free&&f.check(c)&&!warn;
 if(win&&!sentP[lv]){sentP[lv]=1;window.dispatchEvent(new CustomEvent('imo:progresso',{detail:{jogo:'circuito',fase:lv+1,pontos:null}}))}
 if(win&&!done[lv]){done[lv]=1;try{localStorage.setItem('circuitoFases',JSON.stringify(done))}catch(e){}chrome()}
 $c('ck-msg').innerHTML=win?`<div class="ck-ok"><b>Missão cumprida!</b> ${f.ok}${lv<FASES.length-1?` <button class="btn g" id="ck-next" style="min-height:40px;margin-left:6px">Próxima fase →</button>`:''}</div>`:'';
 buzz(parts.some((p,i)=>p.t==='buzina'&&R.P[i].on));
}
function buzz(onb){if(!sound||root.closest('[hidden]')||root.hidden)onb=false;
 if(onb&&!audio){try{const A=window.AudioContext||window.webkitAudioContext;const ctx=new A(),o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.value=880;g.gain.value=.04;o.connect(g).connect(ctx.destination);o.start();audio={ctx,o}}catch(e){}}
 else if(!onb&&audio){try{audio.o.stop();audio.ctx.close()}catch(e){}audio=null}}
function anim(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;
 root.querySelectorAll('.ck-flow').forEach(el=>{const v=+el.dataset.v*+el.dataset.s;el._o=(el._o||0)-v*dt*90;el.setAttribute('stroke-dashoffset',el._o)});
 root.querySelectorAll('.ck-rot').forEach(el=>{if(el.dataset.on!=='1')return;const I=+el.dataset.v;el._a=((el._a||0)+Math.sign(I)*Math.min(1,Math.abs(I)/.29)*dt*900)%360;el.firstChild.setAttribute('transform',`rotate(${el._a})`)});
 raf=requestAnimationFrame(anim)}

// ---------- interface ----------
const $c=id=>document.getElementById(id);
const lockIco=`<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-2px"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="11" width="16" height="11" rx="3" fill="currentColor"/></svg>`;
root.innerHTML=`<style>
.ck-lvls{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 12px}
.ck-lvls button{min-height:44px;padding:4px 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer;text-align:left;line-height:1.2}
.ck-lvls button.on{background:var(--pur);border-color:var(--pur)}
.ck-lvls small{display:block;font-size:12px;color:var(--grn-ink,#139a62)}
.ck-info{background:var(--gray);border-radius:18px;padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 16px;align-items:start}
.ck-info h3{margin:0 0 4px;font-size:20px}.ck-info p{margin:0}
.ck-tipb{min-height:44px;padding:0 14px;border-radius:12px;border:2px solid #5a2d91;background:var(--bg);color:#5a2d91;font:700 14px Lexend,sans-serif;cursor:pointer}
.ck-tip{grid-column:1/-1;background:var(--bg);border-radius:14px;padding:12px 14px}
.ck-tools{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 6px}
.ck-tools button{min-height:44px;padding:0 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer}
.ck-tools button[aria-pressed=true]{border-color:#5a2d91;background:color-mix(in srgb,#5a2d91 12%,var(--bg))}
.ck-hint{font-size:14px;color:var(--soft);margin:0 0 8px;min-height:20px}
.ck-board{background:#f7f3e8;border-radius:20px;overflow:hidden;border:2px solid var(--line)}
.ck-board svg{display:block;width:100%;height:auto;touch-action:none;user-select:none}
.ck-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.ck-tg{min-height:44px;padding:0 12px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 13px Lexend,sans-serif;cursor:pointer}
.ck-tg[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.ck-sel{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#ck-meter ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px}
#ck-meter li{background:var(--gray);border-radius:12px;padding:8px 12px;display:flex;justify-content:space-between;gap:8px;font-size:14px}#ck-meter li span{white-space:nowrap}#ck-meter li b{text-align:right}
.ck-warn{background:#ffe3e0;color:#7a1712;border-radius:14px;padding:12px 14px;margin-bottom:8px}
.ck-ok{background:#dff7ea;color:#0d4f33;border-radius:14px;padding:12px 14px;margin:8px 0}
.ck-wave{animation:ckw .5s infinite alternate}@keyframes ckw{from{opacity:.25}to{opacity:1}}
.ck-lock{background:var(--pur2);color:#14101c;border-radius:18px;padding:16px 18px;margin-top:12px}
.ck-lock form{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.ck-lock input{flex:1 1 180px;min-height:48px}
@media(max-width:700px){.ck-info{grid-template-columns:minmax(0,1fr)}}
</style>
<div class="ck-lvls" id="ck-lvls"></div>
<div id="ck-main">
<div class="ck-info" id="ck-info"></div>
<div class="ck-tools" id="ck-tools" role="group" aria-label="Peças e ferramentas"></div>
<p class="ck-hint" id="ck-hint"></p>
<div class="ck-board"><svg id="ck-svg" role="img" aria-label="Quadro de montagem do circuito"></svg></div>
<div class="ck-bar"><span class="ck-sel" id="ck-sel"></span><button class="btn o" id="ck-undo">↶ Desfazer</button><button class="btn o" id="ck-clr">Limpar</button><button class="ck-tg" id="ck-flow" aria-pressed="true">Ver corrente</button><button class="ck-tg" id="ck-snd" aria-pressed="true">Som</button></div>
<div id="ck-msg" aria-live="polite"></div>
<div id="ck-meter"></div>
</div>
<div id="ck-lockbox" hidden></div>`;
function load(i){lv=i;const narrow=(root.clientWidth||innerWidth)<620;COLS=narrow?8:12;ROWS=narrow?8:7;$c('ck-svg').setAttribute('viewBox',`0 0 ${(COLS-1)*S+PAD*2} ${(ROWS-1)*S+PAD*2}`);const f=FASES[i];sel=-1;selPt=null;hist=[];tool='mover';
 parts=f.init.map(([t,x,y,r=0])=>({t,x,y,r,on:t==='interruptor'?1:0,fixed:1}));
 // bateria em pé à esquerda: + em cima
 parts.forEach(p=>{if(p.t==='bateria'){p.x=1;p.y=2;p.r=1}});wires=[];chrome();draw()}
let selPt=null;
function chrome(){const f=FASES[lv];
 $c('ck-lvls').innerHTML=FASES.map((F,i)=>`<button data-lv="${i}" class="${i===lv?'on':''}">${F.locked&&!unlocked?lockIco+' ':''}${F.free?'Livre':(i+1)+'. '+F.n}${done[i]?'<small>✓ concluída</small>':''}</button>`).join('');
 const locked=f.locked&&!unlocked;$c('ck-main').hidden=locked;$c('ck-lockbox').hidden=!locked;
 if(locked){$c('ck-lockbox').innerHTML=`<div class="ck-lock"><b>${lockIco} Esta fase é só para alunos.</b> Para continuar, digite o código que a professora passou na aula.<form id="ck-form"><label class="sr" for="ck-pwd">Código da aula</label><input type="password" id="ck-pwd" placeholder="Código da aula" autocomplete="off"><button class="btn g">Liberar fases</button></form><p id="ck-lmsg" aria-live="polite" style="margin:8px 0 0;font-weight:700"></p></div>`;return}
 $c('ck-info').innerHTML=`<div><h3>${f.free?'Laboratório livre':`Fase ${lv+1} · ${f.n}`}</h3><p>${f.goal}</p></div><button class="ck-tipb" id="ck-tipb" aria-expanded="false">Dica da professora</button><div class="ck-tip" id="ck-tip" hidden>${f.tip}</div>`;
 const T=[['mover','Mover e ligar'],['girar','⟳ Girar'],['fio','Fio'],...f.tools.map(t=>[t,SPEC[t].n]),['apagar','Apagar']];
 $c('ck-tools').innerHTML=T.map(([k,n])=>`<button data-tool="${k}" aria-pressed="${k===tool}">${n}</button>`).join('');
 hint()}
function hint(){const h={mover:'Arraste uma peça para mudar de lugar. Toque numa peça para escolher e girar. Toque no interruptor para ligar e desligar.',fio:'Arraste de um ponto até outro para ligar com fio. Ou toque num ponto e depois no outro.',apagar:'Toque numa peça ou num fio para tirar.',girar:'Toque numa peça para girar. Cada toque gira um quarto de volta. Girando duas vezes, o + e o − trocam de lado.'};
 $c('ck-hint').textContent=h[tool]||`${SPEC[tool].d} Toque num ponto do quadro para colocar.`;
 $c('ck-sel').innerHTML=sel>=0&&parts[sel]&&tool!=='apagar'&&tool!=='fio'?`<b>${SPEC[parts[sel].t].n}:</b><button class="btn o" id="ck-rotb">⟳ Girar</button><button class="btn o" id="ck-delb">Tirar</button>`:''}
function rot(i){const p=parts[i];for(let k=1;k<=4;k++){const r=(p.r+k)%4,d=DIR[r];if(inB(p.x+2*d[0],p.y+2*d[1])){snap();p.r=r;break}}sel=i;draw();hint()}
function ptAt(e){const m=$c('ck-svg').getScreenCTM();if(!m)return null;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());const x=Math.round((p.x-PAD)/S),y=Math.round((p.y-PAD)/S);return {x:Math.max(0,Math.min(COLS-1,x)),y:Math.max(0,Math.min(ROWS-1,y)),fx:(p.x-PAD)/S,fy:(p.y-PAD)/S}}
function place(t,x,y){let r=0;if(!inB(x+2,y))r=2;if(!inB(x+2*DIR[r][0],y))r=1;if(!inB(x,y+2)&&r===1)r=3;snap();parts.push({t,x,y,r,on:t==='interruptor'?1:0});sel=parts.length-1;draw();hint()}
function addWire(a,b){if(a[0]===b[0]&&a[1]===b[1])return;if(wires.some(w=>(key(w.a)===key(a)&&key(w.b)===key(b))||(key(w.a)===key(b)&&key(w.b)===key(a))))return;snap();wires.push({a,b})}
const svg=$c('ck-svg');
svg.addEventListener('pointerdown',e=>{const pt=ptAt(e);if(!pt)return;const pg=e.target.closest('[data-p]'),wg=e.target.closest('[data-w]');
 if(tool==='apagar'){if(pg){if(parts[+pg.dataset.p].fixed&&!FASES[lv].free){$c('ck-hint').textContent='A bateria desta fase não sai: ela é a fonte de energia do circuito.';return}snap();parts.splice(+pg.dataset.p,1);sel=-1}else if(wg){snap();wires.splice(+wg.dataset.w,1)}draw();hint();return}
 if(tool==='girar'){if(pg)rot(+pg.dataset.p);return}
 if(tool==='fio'){e.preventDefault();drag={kind:'fio',a:[pt.x,pt.y],x0:e.clientX,y0:e.clientY,moved:false,to:null};draw();return}
 if(tool==='mover'){if(pg){e.preventDefault();const i=+pg.dataset.p;drag={kind:'part',i,x0:e.clientX,y0:e.clientY,moved:false,ox:parts[i].x-pt.fx,oy:parts[i].y-pt.fy,snap0:JSON.stringify({parts,wires})}}else{sel=-1;draw();hint()}return}
 if(SPEC[tool])place(tool,pt.x,pt.y)});
addEventListener('pointermove',e=>{if(!drag)return;if(!drag.moved&&Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<6)return;drag.moved=true;const pt=ptAt(e);if(!pt)return;
 if(drag.kind==='fio'){drag.to=[pt.x,pt.y];draw()}
 else{const p=parts[drag.i],nx=Math.round(pt.fx+drag.ox),ny=Math.round(pt.fy+drag.oy);const d=DIR[p.r];if(inB(nx,ny)&&inB(nx+2*d[0],ny+2*d[1])&&(nx!==p.x||ny!==p.y)){p.x=nx;p.y=ny;draw()}}});
addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;
 if(d.kind==='fio'){if(d.moved&&d.to)addWire(d.a,d.to);else{if(selPt){addWire(selPt,d.a);selPt=null}else selPt=d.a}draw();return}
 if(!d.moved){const p=parts[d.i];if(p.t==='interruptor'){p.on=p.on?0:1}sel=d.i;draw();hint()}else{hist.push(d.snap0);sel=d.i;hint()}});
addEventListener('pointercancel',()=>{drag=null});
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.lv){load(+b.dataset.lv);return}
 if(b.dataset.tool){tool=b.dataset.tool;sel=-1;selPt=null;chrome();draw();return}
 const id=b.id;
 if(id==='ck-tipb'){const t=$c('ck-tip');t.hidden=!t.hidden;b.setAttribute('aria-expanded',!t.hidden)}
 if(id==='ck-rotb'&&sel>=0)rot(sel);
 if(id==='ck-delb'&&sel>=0){if(parts[sel].fixed&&!FASES[lv].free)return;snap();parts.splice(sel,1);sel=-1;draw();hint()}
 if(id==='ck-undo'){const h=hist.pop();if(h){const o=JSON.parse(h);parts=o.parts;wires=o.wires;sel=-1}draw();hint()}
 if(id==='ck-clr'){snap();load(lv)}
 if(id==='ck-flow'){showI=!showI;b.setAttribute('aria-pressed',showI);draw()}
 if(id==='ck-snd'){sound=!sound;b.setAttribute('aria-pressed',sound);status()}
 if(id==='ck-next')load(lv+1)});
root.addEventListener('submit',e=>{if(e.target.id!=='ck-form')return;e.preventDefault();if(window.liberarAulas)window.liberarAulas($c('ck-pwd'),$c('ck-lmsg'),e.target.querySelector('button'))});
window.Circuito={reset(){buzz(false);load(0)},unlock(u){unlocked=!!u;chrome();if(!$c('ck-main').hidden)draw()},hide(){buzz(false)},show(){status()},_s:()=>({parts,wires,res,lv}),_set:(P,W)=>{parts=P;wires=W;draw()}};
load(0);raf=requestAnimationFrame(anim);
})();
