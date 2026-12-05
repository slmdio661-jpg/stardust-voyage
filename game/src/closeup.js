// Close-Orbit / Planetary Horizon panorama view (deterministic).
const FONT='"PingFang SC","Microsoft YaHei",sans-serif',TAU=Math.PI*2,C=Math.cos,S=Math.sin;
const ALT={ringed_giant:120,pulsar:180,lava:66,ocean:54,frost:42,dune:38,asteroid_belt:18,station:6,beacon:24};
const ATMO={frost:['#80f2ffb8','#38b2ff47'],ringed_giant:['#68f8e8ad','#2aa8c642'],lava:['#ff8034bd','#c42a1247'],dune:['#ffc272ad','#bc5c2c42'],ocean:['#5ee2ffbd','#2286ec47'],asteroid_belt:['#e0c0886b','#7c6c6024'],station:['#5ee4ff7a','#2a80c429'],pulsar:['#9af4ffd9','#6c62ff57'],beacon:['#ffde86c2','#48e4ea47']};
const TAGS={
  frost:[['极光磁暴层 · 离子峰值',.66,.28,.72,.21,'#64f8d2'],['液态甲烷湖 · -182°C',.62,.72,.72,.62,'#6eefff']],
  ringed_giant:[['三重冰晶主环 · 卡西尼缝',.68,.25,.72,.19,'#f8dc96'],['翡翠气旋风暴眼',.6,.72,.72,.64,'#66f5dc']],
  lava:[['玄武岩裂谷 · 熔岩河',.6,.72,.71,.62,'#ff9648'],['高热火山灰羽流',.66,.34,.73,.25,'#ffcf70']],
  dune:[['赤铁风蚀沙丘带',.61,.7,.72,.6,'#ffc278'],['大裂谷露天铁矿脉',.44,.78,.56,.84,'#f28b50']],
  ocean:[['生物荧光潮汐列岛',.62,.72,.72,.62,'#64ffd8'],['深海涡流云带',.48,.62,.62,.52,'#8ad8ff']],
  asteroid_belt:[['高纯度琥珀硅晶脉',.61,.68,.71,.58,'#ffd972'],['微重力碎岩轨道流',.66,.34,.73,.25,'#b4c6dc']],
  station:[['旧纪元自动燃料船坞',.6,.68,.71,.58,'#78f2ff'],['高增益中继通信塔',.66,.36,.73,.26,'#ffd478']],
  pulsar:[['相对论双极等离子喷流',.67,.28,.73,.2,'#9cf4ff'],['强磁层吸积电离盘',.6,.7,.71,.61,'#a896ff']],
  beacon:[['共振跃迁星门环阵',.66,.32,.73,.22,'#ffe188'],['古星谐波能量导管',.6,.7,.71,.61,'#6ef8ea']],
};
const lg=(c,a,b,d,e,s)=>{const g=c.createLinearGradient(a,b,d,e);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const rg=(c,a,b,r0,d,e,r1,s)=>{const g=c.createRadialGradient(a,b,r0,d,e,r1);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const dc=(c,x,y,r,f,st,lw=1)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,0,TAU);if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const el=(c,x,y,rx,ry,rot,f,st,lw=1)=>{if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const ln=(c,a,b,d,e,st,lw=1)=>{c.strokeStyle=st;c.lineWidth=lw;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();};
const pill=(c,x,y,w,h,r,f,st,lw=1.3)=>{const k=Math.min(r,h*.5,w*.5);c.beginPath();c.moveTo(x+k,y);c.lineTo(x+w-k,y);c.quadraticCurveTo(x+w,y,x+w,y+k);c.lineTo(x+w,y+h-k);c.quadraticCurveTo(x+w,y+h,x+w-k,y+h);c.lineTo(x+k,y+h);c.quadraticCurveTo(x,y+h,x,y+h-k);c.lineTo(x,y+k);c.quadraticCurveTo(x,y,x+k,y);c.closePath();if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};

export function createCloseupState(){return{active:false,body:null,altitudeKm:42,orbitPhase:0,scanSweep:0};}
export function canEnterCloseup(ship,t){return Boolean(ship&&t?.closeupRadius&&Math.hypot((t.x||0)-(ship.x||0),(t.y||0)-(ship.y||0))<=t.closeupRadius);}
export function enterCloseupView(cu,body,ship){if(!cu||!body)return false;cu.active=true;cu.body=body;cu.altitudeKm=ALT[body.kind]||48;cu.orbitPhase=.55;cu.scanSweep=.25;if(ship)cu.shipHeading=ship.angle||0;return true;}
export function exitCloseupView(cu){if(cu){cu.active=false;cu.body=null;}}
export function updateCloseupView(cu,dt,sv){if(!cu?.active)return;const st=Math.min(.05,dt||.016);cu.orbitPhase+=st*.24;cu.scanSweep=sv?.activeScan?(sv.activeScan.progress||0):(cu.scanSweep+st*.28)%1;}

function drawSky(c,w,h,kind,t){
  const pal={lava:[[0,'#0a0714'],[.52,'#1d1022'],[1,'#3d161b']],dune:[[0,'#090e1f'],[.55,'#191d36'],[1,'#412824']],ringed_giant:[[0,'#060c1d'],[.5,'#0d1f3a'],[1,'#153b4f']],frost:[[0,'#050b1b'],[.45,'#0b1b38'],[1,'#12385c']]};
  c.fillStyle=lg(c,0,0,0,h*.72,pal[kind]||[[0,'#060c1d'],[.55,'#0e1d3b'],[1,'#153459']]);c.fillRect(0,0,w,h);
  c.save();c.globalCompositeOperation='lighter';
  for(const[cx,cy,rx,ry,c1,c2]of[[.22,.22,.34,.22,'#3698e029','#6848d614'],[.78,.2,.3,.2,kind==='lava'?'#f25c2a29':'#3ee2c626','#546ce00f'],[.48,.12,.28,.16,'#8a56de1f','#2a86c40a']]){
    c.save();c.translate(w*cx,h*cy);c.scale(1,(h*ry)/(w*rx));dc(c,0,0,w*rx,rg(c,0,0,0,0,0,w*rx,[[0,c1],[.55,c2],[1,'#0000']]));c.restore();
  }
  c.restore();
  const cols=['#fff','#cef','#ffe8be','#b8d8ff','#a8fff2'];
  for(let i=0;i<115;i++){
    const sx=(((i*197.3+43)%1000)/1e3)*w,sy=(((i*313.7+19)%1000)/1e3)*h*.64,sz=.75+(i%4)*.48;
    c.globalAlpha=.35+(.5+.5*S(t*(1.2+(i%5)*.45)+i*1.9))*.62;dc(c,sx,sy,sz,cols[i%5]);
    if(i%19===0){const fl=sz*5.2;ln(c,sx-fl,sy,sx+fl,sy,'#d8f6ffa6',.9);ln(c,sx,sy-fl,sx,sy+fl,'#d8f6ffa6',.9);}
  }
  c.globalAlpha=1;
  const sx=w*.84,sy=h*.16;dc(c,sx,sy,64,rg(c,sx,sy,2,sx,sy,64,[[0,'#fffce6'],[.22,'#ffdc80c7'],[.55,'#ffa84838'],[1,'#0000']]));
  c.save();c.globalCompositeOperation='lighter';ln(c,sx-88,sy,sx+88,sy,lg(c,sx-88,sy,sx+88,sy,[[0,'#ffe09400'],[.5,'#ffecb273'],[1,'#ffe09400']]),2.2);c.restore();
  c.save();c.translate(w*.16,h*.24);dc(c,0,0,20,rg(c,7,-5,2,0,0,20,[[0,'#e6f6ff'],[.55,'#729bb8'],[1,'#12223a']]));dc(c,-7,2,18.8,'#060c1ae0');c.restore();
}

function drawPhenomenon(c,w,h,kind,t,op){
  c.save();c.globalCompositeOperation='lighter';
  if(kind==='frost'){
    [[.44,24,.26,'#36ffc68f','#40dcff57','#a460ff00',.4],[.39,28,.3,'#52ffde7a','#8872ff5c','#c456ff00',2.1],[.48,18,.2,'#74ffd46b','#3ae0e438','#48a8ff00',3.7]].forEach(([by,amp,hh,c1,c2,c3,ph],r)=>{
      for(let s=0;s<40;s++){
        const u=s/39,x=w*(.04+u*.92),yb=h*by+Math.pow(u-.52,2)*h*.42+S(u*7.2+t*1.15+ph+op)*amp+C(u*13.5-t*.8+ph)*amp*.35,yt=yb-h*hh*(.65+.35*S(u*11+t*1.6+r));
        c.globalAlpha=S(u*Math.PI)*(.58+.42*S(u*19+t*2.1+r));ln(c,x,yb,x-16,yt,lg(c,x,yb,x-14,yt,[[0,'#3effcc00'],[.16,c1],[.55,c2],[1,c3]]),(w/40)*1.55);
      }
    });
  }else if(kind==='ringed_giant'){
    c.save();c.translate(w*.54,h*1.24);c.rotate(-.22);
    for(const[rx,ry,lw,col]of[[1.14,.94,26,'#b0e8f03d'],[1.09,.9,36,'#f8e0ae6b'],[1.03,.85,18,'#0c1a2e8c'],[.96,.79,42,'#68e4e070'],[.89,.73,22,'#fff0c65c']]){c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.ellipse(0,0,w*rx,h*ry,0,Math.PI*1.08,Math.PI*1.92);c.stroke();}
    c.restore();
  }else if(kind==='lava'){
    for(let i=0;i<26;i++){const u=(i*.037+t*.14)%1;dc(c,w*(.12+((i*73)%78)/100)+S(t*2+i)*14,h*(.64-u*.46),(1-u)*3.6+1,i&1?'#ffd66cd1':'#ff8630bf');}
  }else if(kind==='pulsar'){
    c.fillStyle=lg(c,w*.62,h*.65,w*.74,0,[[0,'#dafcffd1'],[.45,'#54c6ff6b'],[1,'#6256ff00']]);c.beginPath();c.moveTo(w*.56,h*.68);c.lineTo(w*.66,0);c.lineTo(w*.82,0);c.lineTo(w*.66,h*.68);c.closePath();c.fill();
  }else if(kind==='beacon'){
    for(let i=0;i<5;i++){const bx=w*(.28+i*.12);c.fillStyle=lg(c,bx,h*.62,bx+(i-2)*34,0,[[0,i&1?'#62f8f070':'#ffe0807a'],[1,'#0000']]);c.beginPath();c.moveTo(bx-16,h*.66);c.lineTo(bx+(i-2)*44-38,0);c.lineTo(bx+(i-2)*44+38,0);c.lineTo(bx+16,h*.66);c.closePath();c.fill();}
  }
  c.restore();
}

function drawHorizon(c,w,h,body,op){
  const kind=body.kind||'frost',cx=w*.52,R=Math.max(w,h)*1.44,cy=h*.54+R,sh=S(op||0)*34,[ac1,ac2]=ATMO[kind]||ATMO.frost,fillH=(s)=>{c.fillStyle=s;c.fillRect(0,h*.48,w,h*.56);};
  c.fillStyle=rg(c,cx,cy,R-10,cx,cy,R+78,[[0,ac1],[.36,ac2],[1,'#0000']]);c.beginPath();c.arc(cx,cy,R+78,Math.PI*1.18,Math.PI*1.82);c.lineTo(cx,cy);c.closePath();c.fill();
  c.save();c.beginPath();c.arc(cx,cy,R,0,TAU);c.clip();
  if(kind==='frost'){
    fillH(rg(c,w*.26,h*.56,30,w*.56,h*.92,w*.92,[[0,'#eaf9ff'],[.36,'#9cd9f2'],[.72,'#3d79ad'],[1,'#122c52']]));
    [[.61,'#e8faffc2','#3066947a',14],[.71,'#b6e6f8bd','#1c44728f',20],[.83,'#7ab8e0ad','#0e264ca8',24]].forEach(([ry,sc,sd,amp],s)=>{
      const yAt=(x)=>h*ry+Math.pow((x-w*.52)/w,2)*86+S(x*.012+s*2.3+sh*.02)*amp+C(x*.031-s*1.4)*amp*.45;
      c.fillStyle=sd;c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=28)c.lineTo(x,yAt(x));c.lineTo(w,h);c.closePath();c.fill();
      c.strokeStyle=sc;c.lineWidth=3.2;c.beginPath();for(let x=0;x<=w;x+=28)x?c.lineTo(x,yAt(x)):c.moveTo(x,yAt(x));c.stroke();
    });
    for(const[lx,ly,rx,ry,rot]of[[.61,.72,108,22,.09],[.3,.78,84,17,-.11],[.78,.85,92,18,.14]]){
      c.save();c.translate(w*lx,h*ly);c.rotate(rot);
      el(c,0,0,rx,ry,0,rg(c,-rx*.15,-ry*.2,4,0,0,rx,[[0,'#88fff4'],[.45,'#25d4ca'],[.85,'#10768f'],[1,'#0c4763']]),'#dafffcd6',2);
      c.globalCompositeOperation='lighter';el(c,0,-4,rx*1.2,ry*1.8,0,rg(c,0,-4,4,0,0,rx*1.2,[[0,'#5cffe842'],[1,'#0000']]));c.restore();
    }
    c.strokeStyle='#d6f8ff73';c.lineWidth=1.4;
    for(const cr of[[[.12,.68],[.26,.72],[.42,.69],[.52,.75]],[[.52,.62],[.66,.65],[.82,.71]],[[.36,.86],[.54,.82],[.68,.88]]]){c.beginPath();cr.forEach(([x,y],k)=>k?c.lineTo(w*x,h*y):c.moveTo(w*x,h*y));c.stroke();}
  }else if(kind==='ringed_giant'){
    fillH(lg(c,0,h*.52,0,h,[[0,'#8feae0'],[.28,'#2d9395'],[.56,'#dec894'],[.82,'#24737e'],[1,'#0f2c46']]));
    ['#b4f2e6','#2b868e','#ecd9a8','#c9945a','#44b8ae','#184d68'].forEach((col,i)=>{c.strokeStyle=col;c.lineWidth=34;c.beginPath();c.arc(cx,cy,R-24-i*44,Math.PI*1.24,Math.PI*1.76);c.stroke();});
    el(c,w*.6,h*.74,102,44,.08,rg(c,w*.6,h*.74,8,w*.6,h*.74,98,[[0,'#fff4cc'],[.32,'#e29e4c'],[.68,'#4be2ca'],[1,'#18607000']]));
  }else if(kind==='lava'){
    fillH(lg(c,0,h*.52,0,h,[[0,'#442622'],[.45,'#241213'],[1,'#0f0708']]));
    c.save();c.globalCompositeOperation='lighter';c.lineCap='round';
    const rv=[[[.08,.78],[.28,.72],[.48,.76],[.68,.69],[.92,.78]],[[.18,.9],[.42,.83],[.6,.73],[.78,.84]],[[.52,.59],[.58,.68],[.66,.86]]];
    for(const[lw,col]of[[18,'#ff3e1273'],[8,'#ff9224db'],[3,'#fff6bafa']]){c.strokeStyle=col;c.lineWidth=lw;for(const p of rv){c.beginPath();p.forEach(([x,y],k)=>k?c.lineTo(w*x,h*y):c.moveTo(w*x,h*y));c.stroke();}}
    c.restore();
  }else if(kind==='dune'){
    fillH(lg(c,0,h*.52,0,h,[[0,'#f4ba74'],[.42,'#cc723a'],[.82,'#7d341c'],[1,'#36130b']]));
    for(let d=0;d<6;d++){c.fillStyle=d&1?'#f6b66c57':'#9a421e7a';c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=36)c.lineTo(x,h*(.6+d*.068)+S(x*.015+d*1.7)*18+Math.pow((x-w*.52)/w,2)*76);c.lineTo(w,h);c.closePath();c.fill();}
  }else if(kind==='ocean'){
    fillH(lg(c,0,h*.52,0,h,[[0,'#36b4e6'],[.42,'#135ba4'],[.85,'#072756'],[1,'#04122b']]));
    c.save();c.globalCompositeOperation='lighter';for(let i=0;i<8;i++){const ix=w*(.22+i*.085),iy=h*(.66+(i%3)*.075);el(c,ix,iy,52,16,-.1,rg(c,ix,iy,3,ix,iy,52,[[0,'#80ffe0d9'],[.48,'#26dcd652'],[1,'#0000']]));}c.restore();
  }else{
    fillH(lg(c,0,h*.52,0,h,[[0,kind==='beacon'?'#3a5d7c':kind==='pulsar'?'#3a6eb8':'#4a4a54'],[.5,'#1d273c'],[1,'#0a101d']]));
    c.strokeStyle=kind==='beacon'?'#ffda76a6':'#6ee8ff85';c.lineWidth=3;
    for(let i=0;i<7;i++){const rx=w*(.14+i*.12),ry=h*(.66+(i&1)*.08);c.beginPath();c.moveTo(rx-44,ry+26);c.lineTo(rx,ry-14);c.lineTo(rx+48,ry+18);c.stroke();}
  }
  fillH(rg(c,w*.34,h*.52,60,w*.55,h*.92,w*.92,[[0,'#ffffff0f'],[.62,'#0610242e'],[1,'#020612a8']]));c.restore();
  c.save();c.globalCompositeOperation='lighter';c.strokeStyle=ac1;c.lineWidth=4.2;c.beginPath();c.arc(cx,cy,R,Math.PI*1.24,Math.PI*1.76);c.stroke();c.restore();
}

export function renderCloseupScene(c,w,h,st,hp){
  const cu=st?.closeup,body=cu?.body;if(!body)return;
  const t=st.time??(st.elapsed||0),op=cu.orbitPhase||0;
  drawSky(c,w,h,body.kind,t);drawPhenomenon(c,w,h,body.kind,t,op);drawHorizon(c,w,h,body,op);
  const sx=w*.31+S(op*.9)*14,sy=h*.36+C(op*1.1)*7,gx=w*.55,gy=h*.72,scan=st.survey?.activeScan,prog=scan?Math.max(0,Math.min(1,scan.progress||0)):(cu.scanSweep||.5);

  c.save();c.globalCompositeOperation='lighter';
  c.fillStyle=lg(c,sx+18,sy+12,gx,gy,[[0,'#82fff594'],[.45,'#40ece83d'],[1,'#2ad4e00f']]);
  c.beginPath();c.moveTo(sx+16,sy+10);c.lineTo(gx-155,gy-8);c.lineTo(gx+155,gy+16);c.closePath();c.fill();
  ln(c,sx+16,sy+10,gx-155,gy-8,'#74fcf2ad',1.6);ln(c,sx+16,sy+10,gx+155,gy+16,'#74fcf2ad',1.6);
  for(let i=0;i<3;i++){const f=(t*.55+i*.33)%1;el(c,sx+16+(gx-sx-16)*f,sy+10+(gy-sy-10)*f,12+f*140,4+f*32,.07,null,`rgba(116,255,240,${(1-f)*.65})`,1.6);}
  c.save();c.translate(gx,gy);c.rotate(.07);
  for(let r=1;r<=3;r++){c.setLineDash(r===2?[10,6]:[]);el(c,0,0,r*54,r*14.5,0,null,r===1?'#92fff5d9':`rgba(74,236,232,${.58-r*.14})`,r===1?2:1.3);}
  c.setLineDash([]);c.strokeStyle=`rgba(88,245,234,${.42*(.72+.28*S(t*3.4))})`;c.lineWidth=1.05;
  for(let x=-120;x<=120;x+=30){c.beginPath();c.moveTo(x*.72,-32);c.quadraticCurveTo(x,0,x*1.12,34);c.stroke();}
  for(let y=-24;y<=24;y+=12){c.beginPath();c.moveTo(-132,y);c.quadraticCurveTo(0,y-10,132,y);c.stroke();}
  const swX=-120+((prog*240)%240);ln(c,swX,-32,swX+12,32,'#dafffceb',2.4);c.restore();c.restore();

  const rx=gx-184,ry=gy-36;
  c.save();pill(c,rx-24,ry-22,168,44,22,'#071122d1','#5ef5e694',1.4);dc(c,rx,ry,13,null,'#5ef5e638',3.2);
  c.strokeStyle='#62f8e4';c.lineWidth=3.2;c.beginPath();c.arc(rx,ry,13,-Math.PI/2,-Math.PI/2+TAU*prog);c.stroke();
  c.font=`700 12px ${FONT}`;c.fillStyle='#e8fbff';c.textAlign='left';c.fillText(scan?`深度扫描 ${Math.round(prog*100)}%`:'近轨遥感锁定',rx+22,ry-2);
  c.font=`500 10.5px ${FONT}`;c.fillStyle='#8adce8';c.fillText(scan?'光谱波束校准中...':'按 [E] 启动近轨扫描',rx+22,ry+13);c.restore();

  if(st.survey?.activeBeam){
    const tx=w*.48,ty=h*.75;c.save();c.globalCompositeOperation='lighter';ln(c,sx+8,sy+14,tx,ty,'#ffae3473',14);ln(c,sx+8,sy+14,tx,ty,'#ffe9a2',3.4);
    dc(c,tx,ty,38,rg(c,tx,ty,2,tx,ty,38,[[0,'#fff'],[.35,'#ffce56e6'],[1,'#ff761800']]));
    for(let i=0;i<10;i++){const a=-.45-(i/9)*2.2,d=14+((t*90+i*19)%44);dc(c,tx+C(a)*d,ty+S(a)*d,2.3,i&1?'#ff9a3c':'#ffe794');}c.restore();
  }

  const trail=Array.from({length:16},(_,i)=>{const f=i/15;return{x:sx-24-f*175,y:sy-f*34+S(f*3.1+op)*8};});
  hp?.renderSurveyShip?.(c,{x:sx,y:sy,angle:.17,bankAngle:-.26,thrustPower:.88,thrusting:true,braking:false,trail},t,2.35);

  c.save();c.font=`600 12px ${FONT}`;
  for(const[lbl,fx,fy,lx,ly,col]of TAGS[body.kind]||TAGS.frost){
    const px=w*fx,py=h*fy,tw=c.measureText(lbl).width+22,bx=Math.min(w-tw-18,w*lx),by=h*ly-14;
    dc(c,px,py,4.2,col);dc(c,px,py,8.5,null,col,1.4);c.beginPath();c.moveTo(px+7,py-4);c.lineTo(bx-10,h*ly);c.lineTo(bx,h*ly);c.stroke();
    pill(c,bx,by,tw,26,13,'#071122d6',col,1.2);c.fillStyle='#edf8ff';c.textAlign='left';c.fillText(lbl,bx+11,by+17);
  }
  c.restore();

  const t1=`近轨视图 · ${body.name}（${body.subtitle||'行星近轨'}）`,t2=`${body.surfaceInfo||`轨道高度 ${cu.altitudeKm||42} km`} · 按 [V] 返回星图`;
  c.save();c.font=`700 14px ${FONT}`;const w1=c.measureText(t1).width;c.font=`500 11.5px ${FONT}`;const w2=c.measureText(t2).width;
  pill(c,18,54,Math.max(w1,w2)+36,52,14,'#061021d6','#5ef0e88f',1.4);dc(c,33,72,4.2,'#5ef5e0');
  c.font=`700 14px ${FONT}`;c.fillStyle='#f0faff';c.textAlign='left';c.fillText(t1,44,77);
  c.font=`500 11.5px ${FONT}`;c.fillStyle='#9fd8ec';c.fillText(t2,32,96);c.restore();
  if(st.world&&st.ship)hp?.renderTacticalRadar?.(c,st.world,st.ship,st.selectedTarget||body,w,h,t);
}
