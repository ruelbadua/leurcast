// @ts-nocheck
/**
 * Round 64: the premium live countdowns' scenes (drawn on a canvas every frame). Each function makes a fresh scene with its own
 * state, so two screens never share one. Ported from the supplied designs; the shared engine is in engine.ts.
 */

export function aurora() {
let E,low,lx,bands,stars,far,near,trees;
const LW=480,LH=270;
const curtain=c=>{const k=E.canvas(2,128),x=k.getContext('2d');const g=x.createLinearGradient(0,0,0,128);g.addColorStop(0,`rgba(${c},0)`);g.addColorStop(.5,`rgba(${c},.22)`);g.addColorStop(.88,`rgba(${c},.95)`);g.addColorStop(1,`rgba(${c},0)`);x.fillStyle=g;x.fillRect(0,0,2,128);return k};
const ridge=(base,amp,seed,step)=>{const p=[];for(let x=-20;x<=E.W+20;x+=step){const n=Math.sin(x*.0021+seed)*.55+Math.sin(x*.0049+seed*2.1)*.3+Math.sin(x*.0113+seed*3.7)*.15+Math.sin(x*.027+seed*5)*.06;p.push([x,base-(n*.5+.5)*amp])}return p};
const poly=(c,p,f)=>{c.beginPath();c.moveTo(p[0][0],E.H+10);p.forEach(q=>c.lineTo(q[0],q[1]));c.lineTo(p[p.length-1][0],E.H+10);c.closePath();c.fillStyle=f;c.fill()};
return{
name:'Aurora',c1:'#5dffb0',c2:'#4cc9ff',
init(env){
  E=env;low=E.canvas(LW,LH);lx=low.getContext('2d');
  const sg=curtain('70,255,160'),sc=curtain('70,200,255'),sp=curtain('170,110,255');
  bands=[
    {y:LH*.46,a:22,s1:.30,s2:.50,p:0,h:LH*.40,al:.85,spr:sg},
    {y:LH*.52,a:18,s1:.22,s2:.42,p:2.1,h:LH*.34,al:.7,spr:sc},
    {y:LH*.40,a:26,s1:.18,s2:.35,p:4.0,h:LH*.36,al:.55,spr:sg},
    {y:LH*.47,a:20,s1:.26,s2:.55,p:5.3,h:LH*.28,al:.45,spr:sp}];
  stars=[];for(let i=0;i<220;i++)stars.push({x:E.rr(0,E.W),y:Math.pow(E.rnd(),1.4)*E.H*.66,s:E.rr(.5,1.9),p:E.rr(0,6.28),f:E.rr(.6,2.4)});
  far=ridge(770,230,1.3,10);near=ridge(910,150,4.7,8);
  trees=[];for(let x=-20;x<E.W+30;x+=15){const h=E.rr(38,125)*(.7+.3*Math.sin(x*.004));trees.push([x,1010-E.rr(0,26)],[x+7.5,1010-h-E.rr(0,26)])}
  trees.push([E.W+30,1010]);
},
digit:'roll',noAutoSparks:true,
ring(A){
  const ctx=A.ctx,T=A.T,TAU=A.TAU,CX=A.CX,CY=A.CY,R=A.R,pf=A.pulseFin,end=A.finished?TAU:TAU*A.vf;
  const P=this._p||(this._p={fly:A.makeFlow(130,{spread:75,wspan:.3,smin:.6,sspan:1.8,wmin:.06}),stars:Array.from({length:48},(_,i)=>({a:i/48*TAU,r:R+84+(i%3)*16,p:A.rnd()*6}))});
  const rb=(th,ph)=>R+9*Math.sin(5*th+T*.7+ph)+5*Math.sin(9*th-T*1.1-ph*.6);
  // wavy faint track
  ctx.globalCompositeOperation='source-over';ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.1)';ctx.beginPath();
  for(let th=0;th<=TAU+.03;th+=.03){const r=rb(th,0);const x=CX+Math.sin(th)*r,y=CY-Math.cos(th)*r;th===0?ctx.moveTo(x,y):ctx.lineTo(x,y)}ctx.stroke();
  // star dots
  for(const s of P.stars){const x=CX+Math.sin(s.a)*s.r,y=CY-Math.cos(s.a)*s.r;ctx.fillStyle=`rgba(210,240,255,${.15+.45*(.5+.5*Math.sin(T*1.4+s.p))})`;ctx.beginPath();ctx.arc(x,y,1.6,0,6.283);ctx.fill()}
  if(end>.004){
    ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
    // curtain rays
    for(let th=.02;th<end;th+=.04){
      const r=rb(th,0),len=14+46*(.5+.5*Math.sin(th*7+T*1.3))*(.6+.4*Math.sin(th*3-T*.8));
      const s=Math.sin(th),c=-Math.cos(th),col=A.mix(A.c1,A.c2,th/TAU);
      ctx.lineWidth=3;ctx.strokeStyle=A.rgba(col,.3*pf);ctx.beginPath();ctx.moveTo(CX+s*r,CY+c*r);ctx.lineTo(CX+s*(r+len*.55),CY+c*(r+len*.55));ctx.stroke();
      ctx.strokeStyle=A.rgba(col,.1*pf);ctx.beginPath();ctx.moveTo(CX+s*(r+len*.55),CY+c*(r+len*.55));ctx.lineTo(CX+s*(r+len),CY+c*(r+len));ctx.stroke();
    }
    // three flowing ribbons
    for(const [col,ph,al] of [[A.c1,0,1],[A.c2,1.7,.8],[[170,110,255],3.4,.6]]){
      for(const [lw,a] of [[20,.06],[10,.14],[4,.9]]){
        ctx.lineWidth=lw;ctx.strokeStyle=A.rgba(col,a*al*pf);ctx.beginPath();
        for(let th=0;;th+=.03){const q=Math.min(th,end),r=rb(q,ph);const x=CX+Math.sin(q)*r,y=CY-Math.cos(q)*r;th===0?ctx.moveTo(x,y):ctx.lineTo(x,y);if(th>=end)break}
        ctx.stroke();
      }
    }
  }
  A.drawFlow(P.fly,{trail:.15,dim:.18,wob:22});
  if(!A.finished&&A.vf>.003){const r=rb(end,0),x=CX+Math.sin(end)*r,y=CY-Math.cos(end)*r;
    ctx.globalCompositeOperation='lighter';ctx.drawImage(A.gl[1],x-90,y-90,180,180);ctx.drawImage(A.glW,x-30,y-30,60,60);
    if(A.running&&A.rnd()<.7){const nx=Math.sin(end),ny=-Math.cos(end);A.spark(x,y,nx*A.rr(10,70)+A.rr(-20,20),ny*A.rr(10,70)+A.rr(-30,10)-20,A.rr(1,2.2),A.rr(.8,2.4),A.rnd()<.5?0:1)}}
},
draw(ctx,t){
  const L=lx;L.globalCompositeOperation='source-over';
  const g=L.createLinearGradient(0,0,0,LH);g.addColorStop(0,'#01030a');g.addColorStop(.55,'#05122a');g.addColorStop(.8,'#0a2a3c');g.addColorStop(1,'#0b3a45');
  L.fillStyle=g;L.fillRect(0,0,LW,LH);
  L.globalCompositeOperation='lighter';
  for(const b of bands){
    for(let x=0;x<LW;x+=2){
      const yb=b.y+Math.sin(x*.018+t*b.s1+b.p)*b.a+Math.sin(x*.047-t*b.s2)*b.a*.4;
      const h=b.h*(.6+.4*Math.sin(x*.031+t*.45+b.p*2))*(.72+.28*Math.sin(x*.11+t*1.3+b.p));
      L.globalAlpha=b.al*(.55+.45*Math.sin(x*.05+t*.6+b.p));
      L.drawImage(b.spr,x,yb-h,2.2,h);
    }
  }
  L.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(low,0,0,E.W,E.H);
  // stars
  for(const s of stars){const a=(.35+.65*Math.sin(t*s.f+s.p)*.5+.325)*Math.min(1,(E.H*.66-s.y)/200+.35);ctx.fillStyle=`rgba(220,235,255,${Math.max(0,a)})`;ctx.beginPath();ctx.arc(s.x,s.y,s.s,0,6.283);ctx.fill()}
  // horizon glow
  const hg=ctx.createLinearGradient(0,560,0,800);hg.addColorStop(0,'rgba(40,200,170,0)');hg.addColorStop(1,'rgba(40,200,170,.16)');
  ctx.fillStyle=hg;ctx.fillRect(0,560,E.W,240);
  poly(ctx,far,'#061220');
  const fg=ctx.createLinearGradient(0,720,0,1000);fg.addColorStop(0,'rgba(70,200,190,0)');fg.addColorStop(.35,'rgba(70,200,190,.10)');fg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=fg;ctx.fillRect(0,720,E.W,280);
  poly(ctx,near,'#03080d');
  ctx.beginPath();ctx.moveTo(trees[0][0],E.H+10);trees.forEach(q=>ctx.lineTo(q[0],q[1]));ctx.lineTo(E.W+30,E.H+10);ctx.closePath();ctx.fillStyle='#010305';ctx.fill();
}};
}

export function goldenBokeh() {
let E,bg,sprs,soft,discs,dust;
const bokeh=(c,rim)=>{const s=256,k=E.canvas(s,s),x=k.getContext('2d');const g=x.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
  g.addColorStop(0,`rgba(${c},.26)`);g.addColorStop(.78,`rgba(${c},.34)`);g.addColorStop(.9,`rgba(${c},${rim?.85:.34})`);g.addColorStop(1,`rgba(${c},0)`);
  x.fillStyle=g;x.fillRect(0,0,s,s);return k};
return{
name:'Golden Bokeh',c1:'#ffd36b',c2:'#ff9a3c',
init(env){
  E=env;
  bg=E.canvas(E.W,E.H);const x=bg.getContext('2d');
  let g=x.createRadialGradient(E.W*.35,E.H*.45,0,E.W*.35,E.H*.45,E.W*.8);g.addColorStop(0,'#2a1706');g.addColorStop(.5,'#0e0803');g.addColorStop(1,'#030201');
  x.fillStyle=g;x.fillRect(0,0,E.W,E.H);
  g=x.createRadialGradient(E.W*.5,E.H*1.15,0,E.W*.5,E.H*1.15,E.H*.9);g.addColorStop(0,'rgba(255,140,40,.32)');g.addColorStop(1,'rgba(255,140,40,0)');
  x.fillStyle=g;x.fillRect(0,0,E.W,E.H);
  const cols=['255,205,100','255,160,60','255,230,170','255,170,130'];
  sprs=cols.map(c=>bokeh(c,true));soft=cols.map(c=>bokeh(c,false));
  discs=[];
  for(let i=0;i<110;i++){const layer=i<60?0:i<95?1:2;
    const r=layer===0?E.rr(14,40):layer===1?E.rr(40,85):E.rr(95,185);
    discs.push({x:E.rr(-100,E.W+100),y:E.rr(-100,E.H+200),r,layer,vy:-(layer===0?E.rr(8,20):layer===1?E.rr(14,30):E.rr(22,45)),sw:E.rr(10,40),f:E.rr(.1,.4),p:E.rr(0,6.28),al:layer===0?E.rr(.35,.9):layer===1?E.rr(.25,.6):E.rr(.12,.3),c:(E.rnd()*4)|0,tf:E.rr(.2,.8)})}
  dust=[];for(let i=0;i<150;i++)dust.push({x:E.rr(0,E.W),y:E.rr(0,E.H),s:E.rr(.6,2.2),vy:-E.rr(4,18),p:E.rr(0,6.28),f:E.rr(.8,2.8)});
},
digit:'scale',
ring(A){
  const ctx=A.ctx,T=A.T,TAU=A.TAU,CX=A.CX,CY=A.CY,R=A.R,pf=A.pulseFin,end=A.finished?TAU:TAU*A.vf,vf=A.vf,c1=A.c1,fin=A.finished;
  const P=this._p||(this._p={flow:A.makeFlow(320,{spread:30,wspan:.4,smin:.6,sspan:2.4})});
  ctx.globalCompositeOperation='source-over';
  // rotating dashed outer ring + hairlines
  ctx.save();ctx.setLineDash([2,16]);ctx.lineDashOffset=-T*10;ctx.lineWidth=2.5;ctx.strokeStyle=A.rgba(c1,.55);ctx.beginPath();ctx.arc(CX,CY,R+62,0,TAU);ctx.stroke();ctx.restore();
  ctx.lineWidth=1.2;ctx.strokeStyle=A.rgba(c1,.28);ctx.beginPath();ctx.arc(CX,CY,R+78,0,TAU);ctx.stroke();
  // 60 dots + 12 diamonds
  for(let i=0;i<60;i++){if(i%5===0)continue;const th=i/60*TAU,p=A.pos(th,R+96),lit=fin||i/60<vf;ctx.fillStyle=lit?A.rgba(c1,.75):'rgba(255,255,255,.14)';ctx.beginPath();ctx.arc(p[0],p[1],1.5,0,6.283);ctx.fill()}
  for(let i=0;i<12;i++){
    const th=i/12*TAU,p=A.pos(th,R+96),lit=fin||i/12<vf-.0001;
    ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(th);ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(7,0);ctx.lineTo(0,13);ctx.lineTo(-7,0);ctx.closePath();
    ctx.fillStyle=lit?A.rgba(A.mix(A.c1,A.c2,i/12),.95*pf):'rgba(255,255,255,.1)';ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=lit?'rgba(255,240,200,.8)':'rgba(255,255,255,.18)';ctx.stroke();ctx.restore();
    if(lit){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.55*pf;ctx.drawImage(A.gl[0],p[0]-26,p[1]-26,52,52);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}
  }
  // double track
  ctx.lineWidth=10;ctx.strokeStyle='rgba(255,255,255,.06)';ctx.beginPath();ctx.arc(CX,CY,R,0,TAU);ctx.stroke();
  ctx.lineWidth=1.5;ctx.strokeStyle='rgba(255,255,255,.1)';ctx.beginPath();ctx.arc(CX,CY,R-16,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(CX,CY,R+16,0,TAU);ctx.stroke();
  if(vf>.002){
    const st=A.conic(vf);ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.strokeStyle=st;
    for(const [lw,a] of [[44,.05],[24,.09],[12,.22],[6,1]]){ctx.lineWidth=lw;ctx.globalAlpha=a*pf;ctx.beginPath();ctx.arc(CX,CY,R,-Math.PI/2,-Math.PI/2+TAU*Math.min(vf,.9995));ctx.stroke()}
    ctx.lineWidth=1.8;ctx.globalAlpha=.75*pf;ctx.beginPath();ctx.arc(CX,CY,R-16,-Math.PI/2,-Math.PI/2+TAU*Math.min(vf,.9995));ctx.stroke();
    ctx.lineWidth=1.2;ctx.globalAlpha=.5*pf;ctx.beginPath();ctx.arc(CX,CY,R+16,-Math.PI/2,-Math.PI/2+TAU*Math.min(vf,.9995));ctx.stroke();
    ctx.globalAlpha=1;
    // travelling shimmer
    if(end>.15){const sh=((T*.2)%1)*end;for(let k=0;k<18;k++){ctx.strokeStyle=`rgba(255,240,200,${(1-k/18)*.85})`;ctx.lineWidth=7*(1-k/24);ctx.beginPath();ctx.arc(CX,CY,R,-Math.PI/2+sh-(k+1)*.014,-Math.PI/2+sh-k*.014);ctx.stroke()}}
  }
  A.drawFlow(P.flow,{star:true,trail:.28});
  // head flare
  if(!fin&&vf>.003){const th=end,p=A.pos(th,R);ctx.globalCompositeOperation='lighter';
    ctx.drawImage(A.gl[1],p[0]-80,p[1]-80,160,160);ctx.drawImage(A.glW,p[0]-34,p[1]-34,68,68);
    ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(th);ctx.strokeStyle='rgba(255,235,190,.7)';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-70,0);ctx.lineTo(70,0);ctx.moveTo(0,-26);ctx.lineTo(0,26);ctx.stroke();ctx.restore()}
},
draw(ctx,t,dt){
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.drawImage(bg,0,0);
  ctx.globalCompositeOperation='lighter';
  // diagonal light sweep
  ctx.save();ctx.translate(E.CX,E.CY);ctx.rotate(-.5);
  const sx=Math.sin(t*.1)*900;const g=ctx.createLinearGradient(sx-320,0,sx+320,0);
  g.addColorStop(0,'rgba(255,190,90,0)');g.addColorStop(.5,'rgba(255,190,90,.07)');g.addColorStop(1,'rgba(255,190,90,0)');
  ctx.fillStyle=g;ctx.fillRect(-2200,-1600,4400,3200);ctx.restore();
  // bokeh discs
  for(const d of discs){
    d.y+=d.vy*dt;if(d.y<-d.r*1.2){d.y=E.H+d.r*1.2;d.x=E.rr(-100,E.W+100)}
    const x=d.x+Math.sin(t*d.f+d.p)*d.sw;
    ctx.globalAlpha=d.al*(.6+.4*Math.sin(t*d.tf+d.p));
    ctx.drawImage((d.layer===2?soft:sprs)[d.c],x-d.r,d.y-d.r,d.r*2,d.r*2);
  }
  // anamorphic streaks
  for(let i=0;i<4;i++){
    const y=180+i*210+Math.sin(t*.2+i)*40,a=.05+.05*Math.sin(t*.5+i*1.7);
    const sg=ctx.createLinearGradient(0,0,E.W,0);sg.addColorStop(0,'rgba(255,190,100,0)');sg.addColorStop(.5,`rgba(255,200,120,${a})`);sg.addColorStop(1,'rgba(255,190,100,0)');
    ctx.globalAlpha=1;ctx.fillStyle=sg;ctx.fillRect(0,y,E.W,3);
  }
  // sparkle dust
  for(const p of dust){
    p.y+=p.vy*dt;if(p.y<-5){p.y=E.H+5;p.x=E.rr(0,E.W)}
    const a=Math.pow(.5+.5*Math.sin(t*p.f+p.p),3);
    ctx.globalAlpha=a*.9;ctx.fillStyle='rgb(255,225,160)';ctx.beginPath();ctx.arc(p.x+Math.sin(t*.3+p.p)*12,p.y,p.s,0,6.283);ctx.fill();
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}};
}

export function nebula() {
let E,low,lx,blobs,fils,dustB,sprs,dark,layers,shoot,nextShoot=3;
const LW=480,LH=270;
return{
name:'Nebula',c1:'#b58cff',c2:'#ff5fb0',
init(env){
  E=env;low=E.canvas(LW,LH);lx=low.getContext('2d');
  const cols=[[130,70,255],[255,70,175],[45,110,255],[30,210,225],[70,40,200]];
  sprs=cols.map(c=>E.sprite(128,[[0,E.rgba(c,1)],[.4,E.rgba(c,.4)],[1,E.rgba(c,0)]]));
  dark=E.sprite(128,[[0,'rgba(0,0,6,.9)'],[.5,'rgba(0,0,6,.35)'],[1,'rgba(0,0,6,0)']]);
  blobs=[];for(let i=0;i<44;i++)blobs.push({bx:E.rr(0,LW),by:E.rr(0,LH),r:E.rr(45,150),c:i%5,dx:E.rr(6,28),dy:E.rr(4,18),s:E.rr(.05,.16),p:E.rr(0,6.28),a:E.rr(.07,.22)});
  fils=[];for(let i=0;i<30;i++)fils.push({bx:E.rr(0,LW),by:E.rr(0,LH),r:E.rr(35,95),c:(E.rnd()*5)|0,rot:E.rr(0,3.14),rs:E.rr(-.03,.03),sx:E.rr(.12,.35),a:E.rr(.1,.26),p:E.rr(0,6.28)});
  dustB=[];for(let i=0;i<13;i++)dustB.push({bx:E.rr(0,LW),by:E.rr(0,LH),r:E.rr(55,140),dx:E.rr(5,20),s:E.rr(.04,.1),p:E.rr(0,6.28),a:E.rr(.25,.5)});
  const mk=(n,sp,smin,smax)=>{const a=[];for(let i=0;i<n;i++)a.push({x:E.rr(0,E.W),y:E.rr(0,E.H),s:E.rr(smin,smax),p:E.rr(0,6.28),f:E.rr(.5,2.2),c:E.rnd()<.2?[255,200,220]:E.rnd()<.4?[190,210,255]:[255,255,255]});return{sp,a}};
  layers=[mk(130,3,.4,1),mk(80,8,.7,1.5),mk(36,15,1.2,2.8)];
  shoot=null;
},
digit:'zoom',
ring(A){
  const ctx=A.ctx,T=A.T,TAU=A.TAU,CX=A.CX,CY=A.CY,R=A.R,pf=A.pulseFin,end=A.finished?TAU:TAU*A.vf,vf=A.vf,fin=A.finished;
  const P=this._p||(this._p={flow:A.makeFlow(360,{spread:70,smin:.5,sspan:2}),orb:[{rx:R+36,rot:0,sp:.5,d:1},{rx:R+68,rot:1.05,sp:-.35,d:-1},{rx:R+100,rot:2.1,sp:.28,d:1}]});
  ctx.globalCompositeOperation='source-over';
  // tilted orbital ellipses with planets
  P.orb.forEach((o,i)=>{
    const rot=o.rot+T*.04*o.d,ry=o.rx*.3;
    ctx.lineWidth=1.4;ctx.strokeStyle=A.rgba(i%2?A.c2:A.c1,.26);ctx.beginPath();ctx.ellipse(CX,CY,o.rx,ry,rot,0,TAU);ctx.stroke();
    const ph=T*o.sp+i*2,xp=o.rx*Math.cos(ph),yp=ry*Math.sin(ph),X=CX+xp*Math.cos(rot)-yp*Math.sin(rot),Y=CY+xp*Math.sin(rot)+yp*Math.cos(rot);
    ctx.globalCompositeOperation='lighter';ctx.drawImage(A.gl[i%2],X-30,Y-30,60,60);ctx.drawImage(A.glW,X-9,Y-9,18,18);ctx.globalCompositeOperation='source-over';
  });
  // inner dotted ring + thin track
  ctx.save();ctx.setLineDash([1,9]);ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.arc(CX,CY,R-46,0,TAU);ctx.stroke();ctx.restore();
  ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.arc(CX,CY,R,0,TAU);ctx.stroke();
  if(vf>.002){
    ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.strokeStyle=A.conic(vf);
    for(const [lw,a] of [[22,.07],[10,.2],[3.4,1]]){ctx.lineWidth=lw;ctx.globalAlpha=a*pf;ctx.beginPath();ctx.arc(CX,CY,R,-Math.PI/2,-Math.PI/2+TAU*Math.min(vf,.9995));ctx.stroke()}
    ctx.globalAlpha=1;
    // beaded outer dots
    for(let th=.03;th<end;th+=.07){const p=A.pos(th,R+17),s=1.4+2*(.5+.5*Math.sin(th*10-T*3));ctx.fillStyle=A.rgba(A.mix(A.c1,A.c2,th/TAU),.85*pf);ctx.beginPath();ctx.arc(p[0],p[1],s,0,6.283);ctx.fill()}
  }
  A.drawFlow(P.flow,{trail:.2,dim:.15,wob:16});
  // star flare head
  if(!fin&&vf>.003){const th=end,p=A.pos(th,R);ctx.globalCompositeOperation='lighter';
    ctx.drawImage(A.gl[1],p[0]-100,p[1]-100,200,200);ctx.drawImage(A.glW,p[0]-30,p[1]-30,60,60);
    ctx.strokeStyle='rgba(255,230,255,.8)';ctx.lineWidth=1.4;const L=58+10*Math.sin(T*3);ctx.beginPath();ctx.moveTo(p[0]-L,p[1]);ctx.lineTo(p[0]+L,p[1]);ctx.moveTo(p[0],p[1]-L);ctx.lineTo(p[0],p[1]+L);ctx.stroke();
    ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(p[0]-L*.5,p[1]-L*.5);ctx.lineTo(p[0]+L*.5,p[1]+L*.5);ctx.moveTo(p[0]+L*.5,p[1]-L*.5);ctx.lineTo(p[0]-L*.5,p[1]+L*.5);ctx.stroke()}
},
draw(ctx,t,dt){
  const L=lx;L.globalCompositeOperation='source-over';L.fillStyle='#02010a';L.fillRect(0,0,LW,LH);
  L.globalCompositeOperation='lighter';
  for(const b of blobs){const x=b.bx+Math.sin(t*b.s+b.p)*b.dx,y=b.by+Math.cos(t*b.s*.8+b.p)*b.dy;L.globalAlpha=b.a;L.drawImage(sprs[b.c],x-b.r,y-b.r,b.r*2,b.r*2)}
  for(const f of fils){
    L.save();L.translate(f.bx+Math.sin(t*.07+f.p)*10,f.by+Math.cos(t*.06+f.p)*6);L.rotate(f.rot+t*f.rs);L.scale(1,f.sx);
    L.globalAlpha=f.a*(.7+.3*Math.sin(t*.3+f.p));L.drawImage(sprs[f.c],-f.r,-f.r,f.r*2,f.r*2);L.restore();
  }
  L.globalCompositeOperation='source-over';
  for(const d of dustB){const x=d.bx+Math.sin(t*d.s+d.p)*d.dx;L.globalAlpha=d.a;L.drawImage(dark,x-d.r,d.by-d.r*.6,d.r*2,d.r*1.2)}
  L.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(low,0,0,E.W,E.H);
  // stars
  ctx.globalCompositeOperation='lighter';
  for(const ly of layers){
    for(const s of ly.a){
      const x=(s.x+t*ly.sp)%E.W,y=(s.y+t*ly.sp*.35)%E.H;
      const a=.35+.65*(.5+.5*Math.sin(t*s.f+s.p));
      ctx.fillStyle=E.rgba(s.c,a);ctx.beginPath();ctx.arc(x,y,s.s,0,6.283);ctx.fill();
      if(s.s>2.2){ctx.strokeStyle=E.rgba(s.c,a*.35);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-s.s*7,y);ctx.lineTo(x+s.s*7,y);ctx.moveTo(x,y-s.s*7);ctx.lineTo(x,y+s.s*7);ctx.stroke()}
    }
  }
  // shooting star
  if(!shoot&&t>nextShoot){const a=E.rr(.3,.7);shoot={x:E.rr(200,E.W),y:E.rr(0,300),vx:-Math.cos(a)*1300,vy:Math.sin(a)*1300,l:.7};nextShoot=t+E.rr(6,13)}
  if(shoot){
    shoot.x+=shoot.vx*dt;shoot.y+=shoot.vy*dt;shoot.l-=dt;
    if(shoot.l<=0)shoot=null;else{
      const tx=shoot.x-shoot.vx*.12,ty=shoot.y-shoot.vy*.12;const g=ctx.createLinearGradient(shoot.x,shoot.y,tx,ty);
      g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');
      ctx.strokeStyle=g;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(shoot.x,shoot.y);ctx.lineTo(tx,ty);ctx.stroke();
    }
  }
  ctx.globalCompositeOperation='source-over';
}};
}

export function stageBeams() {
let E,base,haze,hx,smoke,beams,dust,glow,floorS;
const HW=240,HH=135,PAL=[[90,165,255],[255,80,205],[190,235,255],[150,100,255]];
return{
name:'Stage Beams',c1:'#7fd0ff',c2:'#c46bff',
init(env){
  E=env;
  base=E.canvas(E.W,E.H);const x=base.getContext('2d');const g=x.createLinearGradient(0,0,0,E.H);g.addColorStop(0,'#04050d');g.addColorStop(.6,'#070a18');g.addColorStop(1,'#0a0c1c');x.fillStyle=g;x.fillRect(0,0,E.W,E.H);
  haze=E.canvas(HW,HH);hx=haze.getContext('2d');
  smoke=E.sprite(128,[[0,'rgba(150,170,230,1)'],[.45,'rgba(150,170,230,.35)'],[1,'rgba(150,170,230,0)']]);
  glow=PAL.map(c=>E.sprite(128,[[0,E.rgba(c,1)],[.2,E.rgba(c,.55)],[1,E.rgba(c,0)]]));
  floorS=E.sprite(256,[[0,'rgba(120,120,255,.6)'],[1,'rgba(120,120,255,0)']]);
  smoke.b=[];for(let i=0;i<24;i++)smoke.b.push({x:E.rr(0,HW),y:E.rr(10,HH),r:E.rr(30,80),dx:E.rr(10,30),s:E.rr(.04,.12),p:E.rr(0,6.28),a:E.rr(.05,.11)});
  beams=[];const N=9;for(let i=0;i<N;i++){const ox=(i+.5)*E.W/N;beams.push({ox,base:(E.CX-ox)/1500*.4,sw:E.rr(.32,.55)*(i%2?1:-1),sp:E.rr(.16,.36),ph:E.rr(0,6.28),c:i%4,w:E.rr(.04,.06)})}
  dust=[];for(let i=0;i<150;i++)dust.push({x:E.rr(0,E.W),y:E.rr(40,E.H),s:E.rr(.7,2.2),vx:E.rr(-6,6),vy:E.rr(-8,6),p:E.rr(0,6.28),f:E.rr(.5,1.8)});
},
digit:'flip',noAutoSparks:true,
ring(A){
  const ctx=A.ctx,T=A.T,TAU=A.TAU,CX=A.CX,CY=A.CY,R=A.R,pf=A.pulseFin,vf=A.vf,fin=A.finished;
  const P=this._p||(this._p={flow:A.makeFlow(200,{spread:26,smin:.5,sspan:1.8})});
  const N=120,r0=R-6,bump=(A.ds<=10?.8:.25)*Math.exp(-A.secAge*(A.ds<=10?5:6));
  // inner solid ring + progress
  ctx.globalCompositeOperation='source-over';ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.14)';ctx.beginPath();ctx.arc(CX,CY,R-24,0,TAU);ctx.stroke();
  if(vf>.002){ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.strokeStyle=A.conic(vf);for(const [lw,a] of [[12,.18],[3.4,1]]){ctx.lineWidth=lw;ctx.globalAlpha=a*pf;ctx.beginPath();ctx.arc(CX,CY,R-24,-Math.PI/2,-Math.PI/2+TAU*Math.min(vf,.9995));ctx.stroke()}ctx.globalAlpha=1}
  // equalizer LED bars
  ctx.lineCap='round';
  for(let pass=0;pass<2;pass++){
    ctx.globalCompositeOperation=pass?'lighter':'source-over';
    for(let i=0;i<N;i++){
      const th=i/N*TAU,lit=fin||i/N<vf;
      if(pass&&!lit)continue;
      const eq=(.5+.5*Math.sin(T*3.2+i*.7))*(.55+.45*Math.sin(T*1.9+i*.23+2)),len=lit?12+52*Math.min(1,eq+bump):8;
      const s=Math.sin(th),c=-Math.cos(th),col=A.mix(A.c1,A.c2,i/N);
      ctx.lineWidth=pass?12:5.2;
      ctx.strokeStyle=lit?A.rgba(col,(pass?.16:1)*pf):'rgba(255,255,255,.09)';
      ctx.beginPath();ctx.moveTo(CX+s*r0,CY+c*r0);ctx.lineTo(CX+s*(r0+len),CY+c*(r0+len));ctx.stroke();
    }
  }
  A.drawFlow(P.flow,{off:-6,trail:.25,dim:.15});
  // sparks rising off the lit bars
  if(A.running&&!fin&&vf>.01){for(let k=0;k<2;k++){const th=A.rnd()*TAU*vf,p=A.pos(th,R+40),nx=Math.sin(th),ny=-Math.cos(th),v=A.rr(60,190);A.spark(p[0],p[1],nx*v+A.rr(-20,20),ny*v+A.rr(-20,20),A.rr(.7,1.5),A.rr(.8,2.4),A.rnd()<.5?0:1)}}
  // head marker bar
  if(!fin&&vf>.003){const th=TAU*vf,s=Math.sin(th),c=-Math.cos(th);ctx.globalCompositeOperation='lighter';ctx.lineWidth=6;ctx.strokeStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.moveTo(CX+s*(R-34),CY+c*(R-34));ctx.lineTo(CX+s*(R+80),CY+c*(R+80));ctx.stroke();const p=A.pos(th,R+80);ctx.drawImage(A.gl[1],p[0]-60,p[1]-60,120,120)}
},
draw(ctx,t,dt){
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.drawImage(base,0,0);
  // haze (low-res)
  hx.globalCompositeOperation='source-over';hx.clearRect(0,0,HW,HH);hx.globalCompositeOperation='lighter';
  for(const b of smoke.b){const x=b.x+Math.sin(t*b.s+b.p)*b.dx,y=b.y+Math.cos(t*b.s*.7+b.p)*8;hx.globalAlpha=b.a*(.7+.3*Math.sin(t*.2+b.p));hx.drawImage(smoke,x-b.r,y-b.r*.7,b.r*2,b.r*1.4)}
  hx.globalAlpha=1;
  ctx.globalCompositeOperation='lighter';ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.globalAlpha=.9;ctx.drawImage(haze,0,0,E.W,E.H);
  // floor glow
  ctx.globalAlpha=.55+.25*Math.sin(t*.5);ctx.drawImage(floorS,E.CX-1200,E.H-300,2400,560);
  // beams
  const swell=Math.pow(Math.max(0,Math.sin(t*.35)),12)*.6;
  for(const b of beams){
    const I=.75+.25*Math.sin(t*.7+b.ox*.01)+swell,a=b.base+Math.sin(t*b.sp+b.ph)*b.sw;
    const dx=Math.sin(a),dy=Math.cos(a),px=Math.cos(a),py=-Math.sin(a),L=1800,col=PAL[b.c];
    const ex=b.ox+dx*L,ey=-10+dy*L;
    for(const [wd,al] of [[b.w*2.6,.35],[b.w,1],[.012,.7]]){
      const g=ctx.createLinearGradient(b.ox,-10,ex,ey);
      g.addColorStop(0,E.rgba(col,.34*al*I));g.addColorStop(.35,E.rgba(col,.14*al*I));g.addColorStop(1,E.rgba(col,0));
      const w=L*wd;ctx.fillStyle=g;ctx.globalAlpha=1;
      ctx.beginPath();ctx.moveTo(b.ox,-10);ctx.lineTo(ex+px*w,ey+py*w);ctx.lineTo(ex-px*w,ey-py*w);ctx.closePath();ctx.fill();
    }
    ctx.globalAlpha=Math.min(1,.8*I);ctx.drawImage(glow[b.c],b.ox-120,-100,240,240);
  }
  // dust motes
  for(const p of dust){
    p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<0)p.x=E.W;if(p.x>E.W)p.x=0;if(p.y<40)p.y=E.H;if(p.y>E.H)p.y=40;
    ctx.globalAlpha=.12+.38*Math.pow(.5+.5*Math.sin(t*p.f+p.p),2);ctx.fillStyle='rgb(200,215,255)';ctx.beginPath();ctx.arc(p.x,p.y,p.s,0,6.283);ctx.fill();
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  // truss
  ctx.fillStyle='#05060c';ctx.fillRect(0,0,E.W,34);ctx.fillStyle='rgba(120,150,255,.28)';ctx.fillRect(0,34,E.W,1);
  for(let x=12;x<E.W;x+=24){ctx.fillStyle='rgba(140,160,255,.14)';ctx.fillRect(x,8,2,2);ctx.fillRect(x,22,2,2)}
  for(const b of beams){ctx.fillStyle='#0b0d18';ctx.fillRect(b.ox-22,0,44,40);ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(b.ox-22,40,44,1.5)}
}};
}

export function deepOcean() {
let E,low,lx,img,rows,rays,bubbles,plankton,deep,frameN=0;
const LW=192,LH=108,TAU=6.283185307;
return{
name:'Deep Ocean',c1:'#62f0ff',c2:'#3f86ff',
init(env){
  E=env;low=E.canvas(LW,LH);lx=low.getContext('2d');img=lx.createImageData(LW,LH);
  const stops=[[0,[16,104,138]],[.45,[5,44,78]],[1,[1,8,22]]];
  rows=[];for(let y=0;y<LH;y++){const k=y/(LH-1);let a=stops[0],b=stops[1];if(k>stops[1][0]){a=stops[1];b=stops[2]}const u=(k-a[0])/(b[0]-a[0]);rows.push([0,1,2].map(i=>a[1][i]+(b[1][i]-a[1][i])*u))}
  rays=[];for(let i=0;i<9;i++)rays.push({ox:E.rr(-300,E.W+100),a:E.rr(.22,.34),sw:E.rr(.03,.08),s:E.rr(.08,.2),p:E.rr(0,6.28),w:E.rr(40,130),al:E.rr(.10,.22)});
  bubbles=[];for(let i=0;i<70;i++){const r=E.rr(2,14);bubbles.push({x:E.rr(0,E.W),y:E.rr(0,E.H),r,vy:-E.rr(30,90)*(r/8+.4),sw:E.rr(6,26),f:E.rr(.6,1.8),p:E.rr(0,6.28)})}
  plankton=[];for(let i=0;i<220;i++)plankton.push({x:E.rr(0,E.W),y:E.rr(0,E.H),s:E.rr(.6,1.8),vx:E.rr(-8,8),vy:E.rr(-10,3),p:E.rr(0,6.28),f:E.rr(.5,2)});
  deep=E.canvas(E.W,E.H);const x=deep.getContext('2d');const g=x.createLinearGradient(0,E.H*.5,0,E.H);g.addColorStop(0,'rgba(0,4,12,0)');g.addColorStop(1,'rgba(0,3,10,.7)');x.fillStyle=g;x.fillRect(0,0,E.W,E.H);
},
digit:'drop',noAutoSparks:true,
ring(A){
  const ctx=A.ctx,T=A.T,TAU=A.TAU,CX=A.CX,CY=A.CY,R=A.R,pf=A.pulseFin,vf=A.vf,fin=A.finished,end=fin?TAU:TAU*vf;
  const P=this._p||(this._p={flow:A.makeFlow(170,{spread:55,smin:.5,sspan:1.6,wspan:.35}),bub:[]});
  const wob=th=>R+7*Math.sin(8*th-T*2.2)+3*Math.sin(15*th+T*1.5);
  const path=(to)=>{ctx.beginPath();for(let th=0;;th+=.025){const q=Math.min(th,to),r=wob(q);const x=CX+Math.sin(q)*r,y=CY-Math.cos(q)*r;th===0?ctx.moveTo(x,y):ctx.lineTo(x,y);if(th>=to)break}};
  ctx.globalCompositeOperation='source-over';
  // wavy track
  ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.12)';path(TAU);ctx.stroke();
  // pearls
  for(let i=0;i<12;i++){const th=i/12*TAU,p=A.pos(th,R+84),lit=fin||i/12<vf-.0001;
    ctx.beginPath();ctx.arc(p[0],p[1],lit?6:4,0,6.283);ctx.fillStyle=lit?A.rgba(A.mix(A.c1,A.c2,i/12),.9*pf):'rgba(255,255,255,.12)';ctx.fill();
    if(lit){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.5*pf;ctx.drawImage(A.gl[0],p[0]-24,p[1]-24,48,48);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}}
  // expanding ripples
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<3;i++){const k=(T*.25+i/3)%1,r=R+10+k*120;ctx.lineWidth=2;ctx.strokeStyle=A.rgba(A.c1,.24*Math.pow(1-k,1.5));ctx.beginPath();ctx.arc(CX,CY,r,0,TAU);ctx.stroke()}
  // liquid arc
  if(end>.004){
    ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=A.conic(Math.max(vf,.002));
    for(const [lw,a] of [[38,.05],[20,.1],[10,.25],[5,.95]]){ctx.lineWidth=lw;ctx.globalAlpha=a*pf;path(end);ctx.stroke()}
    ctx.globalAlpha=1;
  }
  A.drawFlow(P.flow,{trail:.2,dim:.15,wob:20});
  // bubbles rising off the arc
  if(A.running&&!fin&&vf>.01&&A.rnd()<.55){const th=A.rnd()*end,p=A.pos(th,R+A.rr(-10,10));P.bub.push({x:p[0],y:p[1],r:A.rr(2,7.5),vy:-A.rr(30,85),ph:A.rr(0,6.28),l:A.rr(1.6,3.2),m:0});P.bub[P.bub.length-1].m=P.bub[P.bub.length-1].l}
  if(fin&&A.rnd()<.6){const th=A.rnd()*TAU,p=A.pos(th,R);P.bub.push({x:p[0],y:p[1],r:A.rr(2,8),vy:-A.rr(40,95),ph:A.rr(0,6.28),l:2.4,m:2.4})}
  for(let i=P.bub.length-1;i>=0;i--){
    const b=P.bub[i];b.l-=A.dt;if(b.l<=0){P.bub.splice(i,1);continue}
    b.y+=b.vy*A.dt;const x=b.x+Math.sin(T*2.2+b.ph)*7,a=Math.min(1,b.l/b.m*1.6);
    ctx.fillStyle=`rgba(150,235,255,${.05*a})`;ctx.beginPath();ctx.arc(x,b.y,b.r,0,6.283);ctx.fill();
    ctx.lineWidth=1.2;ctx.strokeStyle=`rgba(200,245,255,${.5*a})`;ctx.stroke();
    ctx.strokeStyle=`rgba(255,255,255,${.8*a})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,b.y,b.r*.65,3.5,4.4);ctx.stroke();
  }
  if(P.bub.length>200)P.bub.splice(0,P.bub.length-200);
  // head glow
  if(!fin&&vf>.003){const r=wob(end),x=CX+Math.sin(end)*r,y=CY-Math.cos(end)*r;ctx.globalCompositeOperation='lighter';ctx.drawImage(A.gl[1],x-80,y-80,160,160);ctx.drawImage(A.glW,x-30,y-30,60,60)}
},
draw(ctx,t,dt){
  frameN++;
  if(frameN%2===1){
    const tt=t*.5+23,d=img.data;let i=0;
    for(let y=0;y<LH;y++){
      const py=((y/LH*1.3*TAU)%TAU)-250,dep=Math.pow(Math.max(0,1-y/LH*1.25),1.6),r0=rows[y];
      for(let x=0;x<LW;x++){
        const px=((x/LW*2.2*TAU)%TAU)-250;let ix=px,iy=py,c=1;
        for(let n=0;n<5;n++){
          const t2=tt*(1-3.5/(n+1));
          const nx=px+Math.cos(t2-ix)+Math.sin(t2+iy),ny=py+Math.sin(t2-iy)+Math.cos(t2+ix);ix=nx;iy=ny;
          c+=1/Math.hypot(px/(Math.sin(ix+t2)/.005),py/(Math.cos(iy+t2)/.005));
        }
        c/=5;c=1.17-Math.pow(c,1.4);const v=Math.min(1.2,Math.pow(Math.abs(c),8))*dep;
        d[i]=Math.min(255,r0[0]+v*70);d[i+1]=Math.min(255,r0[1]+v*215);d[i+2]=Math.min(255,r0[2]+v*240);d[i+3]=255;i+=4;
      }
    }
    lx.putImageData(img,0,0);
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(low,0,0,E.W,E.H);
  ctx.globalCompositeOperation='lighter';
  // god rays
  for(const r of rays){
    const a=r.a+Math.sin(t*r.s+r.p)*r.sw,dx=Math.sin(a),dy=Math.cos(a),px=Math.cos(a),py=-Math.sin(a),L=1500;
    const ex=r.ox+dx*L,ey=-20+dy*L,w=r.w*3.2,al=r.al*(.7+.3*Math.sin(t*.4+r.p));
    const g=ctx.createLinearGradient(r.ox,-20,ex,ey);g.addColorStop(0,`rgba(130,225,255,${al})`);g.addColorStop(.5,`rgba(100,200,255,${al*.35})`);g.addColorStop(1,'rgba(100,200,255,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(r.ox-r.w*.15*px,-20-r.w*.15*py);ctx.lineTo(r.ox+r.w*.15*px,-20+r.w*.15*py);ctx.lineTo(ex+px*w,ey+py*w);ctx.lineTo(ex-px*w,ey-py*w);ctx.closePath();ctx.fill();
  }
  // plankton
  for(const p of plankton){
    p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<0)p.x=E.W;if(p.x>E.W)p.x=0;if(p.y<0)p.y=E.H;if(p.y>E.H)p.y=0;
    ctx.globalAlpha=.1+.5*Math.pow(.5+.5*Math.sin(t*p.f+p.p),2);ctx.fillStyle='rgb(150,235,255)';ctx.beginPath();ctx.arc(p.x,p.y,p.s,0,6.283);ctx.fill();
  }
  // bubbles
  ctx.globalAlpha=1;
  for(const b of bubbles){
    b.y+=b.vy*dt;if(b.y<-30){b.y=E.H+30;b.x=E.rr(0,E.W)}
    const x=b.x+Math.sin(t*b.f+b.p)*b.sw;
    ctx.fillStyle='rgba(150,230,255,.05)';ctx.beginPath();ctx.arc(x,b.y,b.r,0,6.283);ctx.fill();
    ctx.strokeStyle='rgba(190,240,255,.38)';ctx.lineWidth=1.2;ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,b.y,b.r*.68,3.5,4.4);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.drawImage(deep,0,0);
}};
}
