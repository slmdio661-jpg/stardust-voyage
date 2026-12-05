// Master star-chart compositor, survey ship, nebulae, hazards, routes, and radar (deterministic).
import{renderCentralStar,renderCelestialBody,renderHomeboundBeacon}from'./planets.js';
import{renderCloseupScene}from'./closeup.js';
import{renderParticles}from'./particles.js';
import{computeRouteComparison}from'./hazards.js';
import{CODEX_TOTAL,WORLD_RADIUS}from'./world.js';

const FONT='"PingFang SC","Microsoft YaHei",sans-serif',TAU=Math.PI*2,C=Math.cos,S=Math.sin;
const wrap=(v,sp)=>((((v+sp*.5)%sp)+sp)%sp)-sp*.5;
const rg=(c,a,b,r0,d,e,r1,s)=>{const g=c.createRadialGradient(a,b,r0,d,e,r1);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const lg=(c,a,b,d,e,s)=>{const g=c.createLinearGradient(a,b,d,e);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const dc=(c,x,y,r,f,st,lw=1)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,0,TAU);if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const ln=(c,a,b,d,e,st,lw=1)=>{c.strokeStyle=st;c.lineWidth=lw;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();};
const pl=(c,pts,f,st,lw=1,cl=true)=>{c.beginPath();pts.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y));if(cl)c.closePath();if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const at=(c,x,y,fn)=>{c.save();c.translate(x||0,y||0);fn();c.restore();};
const lite=(c,fn)=>{c.save();c.globalCompositeOperation='lighter';fn();c.restore();};
const pill=(c,x,y,w,h,r)=>{const k=Math.min(r,h*.5,w*.5);c.beginPath();c.moveTo(x+k,y);c.lineTo(x+w-k,y);c.quadraticCurveTo(x+w,y,x+w,y+k);c.lineTo(x+w,y+h-k);c.quadraticCurveTo(x+w,y+h,x+w-k,y+h);c.lineTo(x+k,y+h);c.quadraticCurveTo(x,y+h,x,y+h-k);c.lineTo(x,y+k);c.quadraticCurveTo(x,y,x+k,y);c.closePath();};
const tagBox=(c,x,y,txt,bg,bd,fg,h=23,pad=18)=>{const tw=c.measureText(txt).width+pad;c.fillStyle=bg;c.strokeStyle=bd;c.lineWidth=1.3;pill(c,x-tw*.5,y-h*.5,tw,h,h*.5);c.fill();c.stroke();c.fillStyle=fg;c.textAlign='center';c.fillText(txt,x,y+4);};

export function renderStarfieldBackdrop(c,world,cam,w,h,t){
  const cx=cam?.x||0,cy=cam?.y||0,z=cam?.zoom||1;
  c.fillStyle=rg(c,w*.45,h*.42,40,w*.5,h*.5,Math.max(w,h)*.92,[[0,'#0f1c3a'],[.52,'#091228'],[1,'#040815']]);c.fillRect(0,0,w,h);
  at(c,w*.5,h*.5,()=>{c.rotate(-.46);c.fillStyle=lg(c,0,-h*.42,0,h*.42,[[0,'#204a9400'],[.35,'#305eae1c'],[.5,'#744ab221'],[.68,'#2a86ac1a'],[1,'#204a9400']]);c.fillRect(-w,-h*.42,w*2,h*.84);});
  lite(c,()=>{
    const nSp=Math.max(w,h)*2.15,sc=.78+Math.min(.45,z*.25);
    for(const n of world?.nebulae||[]){
      const p=n.parallax||.3,sx=w*.5+wrap((n.x||0)-cx*p,nSp),sy=h*.5+wrap((n.y||0)-cy*p,nSp),rx=(n.rx||260)*sc,ry=(n.ry||170)*sc;
      if(sx+rx<-40||sx-rx>w+40||sy+ry<-40||sy-ry>h+40)continue;
      at(c,sx,sy,()=>{c.rotate(n.rotation||0);c.scale(1,ry/rx);c.globalAlpha=Math.min(.54,(n.alpha||.16)*1.45);dc(c,0,0,rx,rg(c,0,0,rx*.05,0,0,rx,[[0,n.colorInner||'#3ec6e08c'],[.52,n.colorMid||'#7048d047'],[1,'#0000']]));});
    }
    const gSp=Math.max(w,h)*2.4;
    for(const g of world?.galaxies||[]){
      const p=g.parallax||.16,gx=w*.5+wrap((g.x||0)-cx*p,gSp),gy=h*.5+wrap((g.y||0)-cy*p,gSp),gr=g.radius||86;
      if(gx+gr<-20||gx-gr>w+20||gy+gr<-20||gy-gr>h+20)continue;
      at(c,gx,gy,()=>{
        c.rotate(g.rotation||.4);c.scale(1,g.tilt||.44);
        c.globalAlpha=.34;dc(c,0,0,gr*1.1,rg(c,0,0,0,0,0,gr*1.1,[[0,g.coreColor||'#fff0cdb8'],[.24,g.armColor||'#80b2ff44'],[.65,'#4860b814'],[1,'#0000']]));
        for(let arm=0;arm<2;arm++)for(let k=1;k<=18;k++){
          const u=k/18,a=arm*Math.PI+u*5.4,d=u*gr*.92,px=C(a)*d,py=S(a)*d,pr=gr*(.24-u*.13);
          c.globalAlpha=(1-u)*.14;dc(c,px,py,pr,rg(c,px,py,0,px,py,pr,[[0,g.armColor||'#9cccff'],[1,'#0000']]));
          if(k%2===0){c.globalAlpha=(1-u)*.42;dc(c,px+S(k*3)*3,py+C(k*5)*3,1.2+(1-u)*1.2,'#eef6ff');}
        }
      });
    }
  });
  const sSp=Math.max(w,h)*1.65;
  (world?.stars||[]).forEach((s,i)=>{
    const p=s.parallax||(s.layer===2?.85:s.layer===1?.48:.2),sx=w*.5+wrap((s.x||0)-cx*p,sSp),sy=h*.5+wrap((s.y||0)-cy*p,sSp);
    if(sx<-12||sx>w+12||sy<-12||sy>h+12)return;
    const al=Math.min(1,(s.alpha||.72)*(.62+.38*S(t*(s.twinkleSpeed||1.6)+(s.twinkleOffset||i)))),sz=s.size||1.2;
    c.globalAlpha=al;dc(c,sx,sy,sz,s.color||'#e4f2ff');
    if(s.crossFlare||sz>=2.2){c.globalAlpha=al*.58;const fl=sz*4.4;ln(c,sx-fl,sy,sx+fl,sy,s.color||'#d8f4ff',.9);ln(c,sx,sy-fl,sx,sy+fl,s.color||'#d8f4ff',.9);}
  });
  c.globalAlpha=1;
}

export function renderSurveyShip(c,ship,t,sm=1){
  if(!ship)return;
  const x=ship.x||0,y=ship.y||0,bk=Math.max(-1,Math.min(1,ship.bankAngle||0)),pow=ship.thrustPower??(ship.thrusting?1:.18),tr=ship.trail;
  if(Array.isArray(tr)&&tr.length>=2){
    const hf=Math.hypot(tr[0].x-x,tr[0].y-y)<=Math.hypot(tr[tr.length-1].x-x,tr[tr.length-1].y-y),n=tr.length;
    lite(c,()=>{c.lineCap='round';for(let i=0;i<n-1;i++){const a=hf?tr[i]:tr[n-1-i],b=hf?tr[i+1]:tr[n-2-i],f=Math.max(0,1-i/(n-1));ln(c,a.x,a.y,b.x,b.y,`rgba(68,226,255,${f*.34})`,(10.5*f+1.5)*sm);ln(c,a.x,a.y,b.x,b.y,i<4?`rgba(255,224,138,${f*.62})`:`rgba(176,250,255,${f*.56})`,(4.2*f+.8)*sm);}});
  }
  at(c,x,y,()=>{
    c.rotate(ship.angle||0);c.scale(sm,sm);
    const up=1-bk*.24,lo=1+bk*.24,sp=bk*2.1,fl=(10+pow*28)*(.92+.08*S(t*26));
    lite(c,()=>{
      for(const ny of[-6.5*up,6.5*lo]){
        pl(c,[[-14,ny-3.6],[-15-fl,ny],[-14,ny+3.6]],lg(c,-15,ny,-15-fl,ny,[[0,'#fff6c8f2'],[.32,'#5ceeffd6'],[.7,'#ffa8386b'],[1,'#4098ff00']]));
        if(pow>.3){pl(c,[[-14,ny-1.6],[-15-fl*.56,ny],[-14,ny+1.6]],'#fff');c.fillStyle='#fff5c8e6';c.beginPath();c.ellipse(-15-fl*.34,ny,2.6,1.3,0,0,TAU);c.fill();}
      }
      if(ship.braking){ln(c,10,-7*up,18,-14*up,'#ccf6ffe0',2.4);ln(c,10,7*lo,18,14*lo,'#ccf6ffe0',2.4);}
    });
    const wg=lg(c,-14,-22,14,22,[[0,'#c8dceb'],[.5,'#6a87a4'],[1,'#31465e']]);
    for(const[sd,m]of[[-1,up],[1,lo]])pl(c,[[7,sd*4.5*m],[-7,sd*21.5*m],[-14,sd*18.5*m],[-11,sd*5*m]],wg,'#9ddaf2',1.1);
    ln(c,-2,-11*up,-9,-17*up,'#5cf2ec',1.5);ln(c,-2,11*lo,-9,17*lo,'#5cf2ec',1.5);
    c.fillStyle='#3c536d';c.strokeStyle='#8ec2de';c.lineWidth=.9;
    c.fillRect(-15.5,-9.2*up,9,4.2);c.strokeRect(-15.5,-9.2*up,9,4.2);c.fillRect(-15.5,5*lo,9,4.2);c.strokeRect(-15.5,5*lo,9,4.2);
    pl(c,[[23.5,sp*.2],[9,-6.6*up+sp*.3],[-11,-5.8*up+sp*.2],[-15,sp*.2],[-11,5.8*lo+sp*.2],[9,6.6*lo+sp*.3]],lg(c,-14,-8,22,8,[[0,'#4f6b88'],[.42,'#d8ebf8'],[.78,'#f4fbff'],[1,'#9fd4eb']]),'#d4f2ff',1.15);
    ln(c,-11,sp*.25,19,sp*.25,'#203e5c8c',.9);
    dc(c,-5.5,sp*.45,3.6,'#143e56d9','#6cf8ee',1.3);dc(c,-5.5,sp*.45,1.3,'#c8ffff');
    c.fillStyle=rg(c,8.5,-1.2+sp*.5,.8,7.2,sp*.5,6.4,[[0,'#e6ffff'],[.4,'#44e6f5'],[.85,'#126b94'],[1,'#082c46']]);
    c.beginPath();c.ellipse(7.2,sp*.45,6.8,3.4,0,0,TAU);c.fill();c.strokeStyle='#a8fbff';c.lineWidth=.9;c.stroke();
    c.strokeStyle='#ffffffd9';c.lineWidth=1.1;c.beginPath();c.arc(8.2,sp*.45-.8,3.2,-2.5,-.8);c.stroke();
    const st=.65+.35*S(t*6.5);dc(c,-10.5,-20.2*up,2,`rgba(104,252,245,${st})`);dc(c,-10.5,20.2*lo,2,`rgba(255,198,86,${st})`);
  });
}

export function renderHazardZones(c,hazards,t,zoom=1){
  if(!Array.isArray(hazards))return;
  const inv=Math.max(.72,Math.min(1.5,1/Math.max(.55,zoom)));
  for(const h of hazards){
    if(!h)continue;
    const r=h.radius||220;
    at(c,h.x,h.y,()=>{
      if(h.kind==='solar_flare'){
        const it=h.flareIntensity??.72;
        dc(c,0,0,r,rg(c,0,0,r*.1,0,0,r,[[0,`rgba(255,128,42,${.34*it})`],[.58,`rgba(232,62,28,${.22*it})`],[1,'#b41c100a']]));
        lite(c,()=>{for(let k=0;k<5;k++){const a0=k*1.28+t*.22+(h.phase||0);c.strokeStyle=k&1?`rgba(255,86,38,${.46*it})`:`rgba(255,178,66,${.58*it})`;c.lineWidth=(3.4-(k&1))*inv;c.beginPath();c.arc(0,0,r*(.42+(k%3)*.19),a0,a0+1.15);c.stroke();}});
        c.setLineDash([12*inv,8*inv]);dc(c,0,0,r,null,`rgba(255,108,62,${.65+it*.25})`,2.1*inv);c.setLineDash([]);
      }else if(h.kind==='asteroid_field'){
        dc(c,0,0,r,rg(c,0,0,r*.15,0,0,r,[[0,'#c47e442e'],[.7,'#884a2a1f'],[1,'#0000']]));
        for(const rk of h.rocks||[]){const sz=rk.size||10;at(c,rk.dx,rk.dy,()=>{c.rotate((rk.rot||0)+t*(rk.rotSpeed||.22));const pts=rk.verts?.length>=3?rk.verts.map((v)=>[v.x,v.y]):Array.from({length:6},(_,v)=>{const va=(v/6)*TAU,vr=sz*(v&1?.74:1);return[C(va)*vr,S(va)*vr];});pl(c,pts,'#5c4b44','#e2b2828f',1.1);if(rk.hasCrystal)ln(c,-sz*.3,0,sz*.28,-sz*.25,'#ffcb62',1.6);});}
        c.setLineDash([9*inv,8*inv]);dc(c,0,0,r,null,'#ffa854b8',2*inv);c.setLineDash([]);
      }else if(h.kind==='gravity_well'){
        dc(c,0,0,r,rg(c,0,0,r*.06,0,0,r,[[0,'#8862ff5c'],[.5,'#5460e02e'],[1,'#2a4ab805']]));
        for(let k=0;k<3;k++){const ph=1-((t*.38+k*.33)%1);dc(c,0,0,r*(.18+ph*.8),null,`rgba(154,134,255,${(1-ph)*.65+.14})`,1.8*inv);}
        for(let i=0;i<6;i++){c.save();c.rotate((i/6)*TAU+t*.35);pl(c,[[r*.62+10,-7],[r*.62,0],[r*.62+10,7]],null,'#88e4ffa6',1.8*inv,false);c.restore();}
        c.setLineDash([10*inv,9*inv]);dc(c,0,0,r,null,'#9c84ffb8',2*inv);c.setLineDash([]);
      }
      c.save();c.scale(inv,inv);c.font=`700 12px ${FONT}`;
      tagBox(c,0,-r/inv-15,`⚠ ${h.warningText||h.name||'危险航区'}`,'#100a16d6',h.kind==='gravity_well'?'#a690ff':h.kind==='asteroid_field'?'#ffb45c':'#ff744c',h.kind==='gravity_well'?'#dfd6ff':'#ffd8b0',24,20);
      c.restore();
    });
  }
}

export function renderAnomalies(c,anomalies,t,zoom=1){
  if(!Array.isArray(anomalies))return;
  const inv=Math.max(.75,Math.min(1.45,1/Math.max(.55,zoom)));
  anomalies.forEach((a,i)=>{
    if(!a)return;
    const hr=Boolean(a.highRisk),res=Boolean(a.resolved),sz=res?9:13;
    at(c,a.x,a.y,()=>{
      if(!res){
        for(let p=0;p<2;p++){const u=(t*.68+p*.5+(a.pulsePhase||i*.7))%1;dc(c,0,0,16+u*(hr?52:38),null,hr?`rgba(255,146,66,${(1-u)*.78})`:`rgba(98,248,236,${(1-u)*.72})`,1.8*inv);}
        dc(c,0,0,34,rg(c,0,0,2,0,0,34,[[0,hr?'#ffbc5c8f':'#6cfaf07a'],[1,'#0000']]));
      }
      c.save();c.rotate(t*(res?.15:.9)+i);pl(c,[[0,-sz],[sz,0],[0,sz],[-sz,0]],res?'#2a4054b3':'#0c1a2ce0',res?'#64859e':hr?'#ff9f43':'#64f5e8',2);dc(c,0,0,res?2.5:4,res?'#80a2ba':'#fff');c.restore();
      if(!res){c.save();c.scale(inv,inv);c.font=`700 11.5px ${FONT}`;tagBox(c,0,33,hr?`◆ ${a.name} · 高危`:`◆ ${a.name}`,'#0a1222db',hr?'#ff723ad9':'#5cf5e8d1',hr?'#ffe0b4':'#d8fffa',22,18);c.restore();}
    });
  });
}

function drawWorldEffects(c,ship,sv,t){
  if(!sv)return;
  for(const w of sv.scanWaves||[]){c.save();c.globalAlpha=Math.max(0,Math.min(1,w.alpha??.6));dc(c,w.x,w.y,w.radius||20,null,w.color||'#64f8e6',2.4);c.restore();}
  const sc=sv.activeScan;
  if(sc?.target&&ship){
    const tg=sc.target,dx=(tg.x||0)-ship.x,dy=(tg.y||0)-ship.y,d=Math.hypot(dx,dy)||1,px=-dy/d,py=dx/d,tr=(tg.radius||46)*.72,pr=Math.max(0,Math.min(1,sc.progress||0));
    lite(c,()=>{
      pl(c,[[ship.x+(dx/d)*14,ship.y+(dy/d)*14],[tg.x+px*tr,tg.y+py*tr],[tg.x-px*tr,tg.y-py*tr]],lg(c,ship.x,ship.y,tg.x,tg.y,[[0,'#80fff58c'],[.55,'#48eee03d'],[1,'#36d4dc14']]));
      for(let k=0;k<3;k++){const f=(t*.9+k*.33)%1,hw=8+tr*f;ln(c,ship.x+dx*f-px*hw,ship.y+dy*f-py*hw,ship.x+dx*f+px*hw,ship.y+dy*f+py*hw,`rgba(124,255,242,${(1-f)*.75})`,1.8);}
      const rr=(tg.radius||48)+18;dc(c,tg.x,tg.y,rr,null,'#5cf2e447',3.5);
      c.strokeStyle='#68ffe8';c.lineWidth=3.8;c.beginPath();c.arc(tg.x,tg.y,rr,-Math.PI/2,-Math.PI/2+TAU*pr);c.stroke();
    });
  }
  const bm=sv.activeBeam;
  if(bm){
    const fx=bm.fromX??ship?.x??0,fy=bm.fromY??ship?.y??0,tx=bm.toX??bm.target?.x??fx,ty=bm.toY??bm.target?.y??fy;
    lite(c,()=>{ln(c,fx,fy,tx,ty,'#ffac3473',10);ln(c,fx,fy,tx,ty,bm.color||'#ffe596',2.8);dc(c,tx,ty,24,rg(c,tx,ty,2,tx,ty,24,[[0,'#fff'],[.45,'#ffcc52d9'],[1,'#ff761800']]));});
  }
}

export function renderNavigationOverlay(c,st,w,h){
  const{world,ship,camera:cam,survey:sv}=st||{};if(!world||!ship||!cam)return;
  const z=cam.zoom||1,toS=(wx,wy)=>({x:(wx-cam.x)*z+w*.5+(cam.shakeX||0),y:(wy-cam.y)*z+h*.5+(cam.shakeY||0)});
  const tg=st.selectedTarget,t=st.time??(st.elapsed||0);
  if(tg?.x!=null){
    const rt=st.routeInfo||computeRouteComparison(ship,tg,world.hazards||[]),pS=toS(ship.x,ship.y),pT=toS(tg.x,tg.y);
    c.save();
    if(rt?.hasDetour&&rt.detourWaypoint){
      const pM=toS(rt.detourWaypoint.x,rt.detourWaypoint.y);
      c.setLineDash([8,6]);ln(c,pS.x,pS.y,pT.x,pT.y,'#ff623ee0',2.4);
      c.setLineDash([10,6]);c.strokeStyle='#4ef8ceeb';c.lineWidth=2.6;c.beginPath();c.moveTo(pS.x,pS.y);c.quadraticCurveTo(pM.x,pM.y,pT.x,pT.y);c.stroke();c.setLineDash([]);
      const ax=.25*pS.x+.5*pM.x+.25*pT.x,ay=.25*pS.y+.5*pM.y+.25*pT.y;
      pl(c,[[ax,ay-6],[ax+6,ay],[ax,ay+6],[ax-6,ay]],'#56f8d2');c.font=`700 11.5px ${FONT}`;
      tagBox(c,(pS.x+pT.x)*.5,(pS.y+pT.y)*.5,rt.directLabel||`直穿危险区 · 耗油 ${rt.directFuel}%`,'#1e0a0ee0','#ff6b4a','#ffc8b4');
      tagBox(c,ax,ay-20,rt.detourLabel||`安全绕行 · 耗油 ${rt.detourFuel}%`,'#08181ee0','#52f5cc','#ccfff0');
    }else if(rt&&rt.dist>110){
      c.setLineDash([7,7]);ln(c,pS.x,pS.y,pT.x,pT.y,'#5cecff94',1.8);c.setLineDash([]);
      c.font=`600 11px ${FONT}`;tagBox(c,(pS.x+pT.x)*.5,(pS.y+pT.y)*.5,`${Math.round(rt.dist)} km · 耗油 ${rt.directFuel}%`,'#071222cc','#5cecff73','#c8f6ff',21,16);
    }
    const br=Math.max(22,((tg.radius||46)+16)*z*(1+S(t*4)*.04)),arm=Math.max(9,Math.min(18,br*.28));
    for(const[cx,cy]of[[-1,-1],[1,-1],[1,1],[-1,1]])pl(c,[[pT.x+cx*br-cx*arm,pT.y+cy*br],[pT.x+cx*br,pT.y+cy*br],[pT.x+cx*br,pT.y+cy*br-cy*arm]],null,tg.highRisk?'#ffad54':'#68f8eb',2,false);
    c.restore();
  }
  if(st.hoveredTarget&&st.hoveredTarget!==tg&&st.hoveredTarget.x!=null){const pH=toS(st.hoveredTarget.x,st.hoveredTarget.y);dc(c,pH.x,pH.y,Math.max(20,((st.hoveredTarget.radius||40)+12)*z),null,'#b4f0ff7a',1.5);}

  const placed=[],done=sv?(sv.codexCount||0)>=(sv.codexTotal||CODEX_TOTAL):false;
  c.save();c.font=`700 12px ${FONT}`;
  for(const b of[...(world.star?[world.star]:[]),...(world.bodies||[]),...(world.beacon?[world.beacon]:[])]){
    const p=toS(b.x||0,b.y||0),ly=p.y+((b.radius||52)+18)*z+12;
    if(p.x<-80||p.x>w+80||ly<44||ly>h-32)continue;
    let txt=b.name||'';if(b.scanned&&b.codex)txt+=' ✓';else if(b.kind==='beacon'&&done)txt=`★ ${txt} · 可跃迁`;
    const bw=c.measureText(txt).width+18,bx=p.x-bw*.5,by=ly-11;
    if(placed.some((o)=>!(bx+bw+4<o.x||bx>o.x+o.w+4||by+26<o.y||by>o.y+o.h+4)))continue;
    placed.push({x:bx,y:by,w:bw,h:22});
    const sel=tg?.id===b.id,rdy=b.kind==='beacon'&&done;
    tagBox(c,p.x,ly,txt,rdy?'#2a1c08e0':'#071020d1',rdy?'#ffd978':sel?'#68f8eb':b.scanned?'#5ef5e085':'#88b2d65c',rdy?'#ffeaa0':b.scanned?'#98fff0':'#e6f4ff',22,18);
  }
  c.restore();
  if(sv?.activeScan?.target){const t2=sv.activeScan.target,pt=toS(t2.x,t2.y);c.save();c.font=`700 12px ${FONT}`;tagBox(c,pt.x,pt.y-((t2.radius||50)+26)*z-16,`深度扫描 ${t2.name} · ${Math.round(Math.max(0,Math.min(1,sv.activeScan.progress||0))*100)}%`,'#061622e0','#62f8e4','#c8fff6',24,20);c.restore();}
  if(sv?.popups?.length){c.save();c.font=`700 13px ${FONT}`;c.textAlign='center';for(const pop of sv.popups){const p=toS(pop.x,pop.y);c.globalAlpha=Math.max(0,Math.min(1,(pop.life||.5)/(pop.maxLife||1)));c.fillStyle='#040a16d9';c.fillText(pop.text||'',p.x+1,p.y+1);c.fillStyle=pop.color||'#88fff0';c.fillText(pop.text||'',p.x,p.y);}c.restore();}
}

export function renderTacticalRadar(c,world,ship,sel,w,h,t){
  if(!world||!ship)return;
  const R=74,sc=(R-10)/(WORLD_RADIUS||3800);
  at(c,w-R-20,h-R-20,()=>{
    dc(c,0,0,R,rg(c,0,0,8,0,0,R,[[0,'#0c1c34e0'],[.85,'#060f1ee6'],[1,'#122a44f0']]),'#68e2f57a',1.6);
    dc(c,0,0,R*.36,null,'#68d4ee29');dc(c,0,0,R*.68,null,'#68d4ee29');ln(c,-R+6,0,R-6,0,'#68d4ee29');ln(c,0,-R+6,0,R-6,'#68d4ee29');
    for(const hz of world.hazards||[]){const gv=hz.kind==='gravity_well';dc(c,(hz.x||0)*sc,(hz.y||0)*sc,Math.max(4.5,(hz.radius||220)*sc),gv?'#9478ff3d':'#ff663a3d',gv?'#a48cff9e':'#ff76429e');}
    dc(c,0,0,4.2,'#ffd972');
    for(const b of world.bodies||[])dc(c,(b.x||0)*sc,(b.y||0)*sc,b.kind==='ringed_giant'?3.5:2.6,b.scanned?'#5ef5dc':'#7cb8e8');
    for(const a of world.anomalies||[])if(!a.resolved)dc(c,(a.x||0)*sc,(a.y||0)*sc,2.2,a.highRisk?'#ffa448':'#7ef8ec');
    if(world.beacon){const bx=(world.beacon.x||0)*sc,by=(world.beacon.y||0)*sc,p=3.2+S(t*4);pl(c,[[bx,by-p],[bx+p,by],[bx,by+p],[bx-p,by]],'#ffe07d');}
    if(sel?.x!=null)dc(c,sel.x*sc,sel.y*sc,6.2,null,'#6cf8ea',1.4);
    at(c,Math.max(-R+8,Math.min(R-8,(ship.x||0)*sc)),Math.max(-R+8,Math.min(R-8,(ship.y||0)*sc)),()=>{c.rotate(ship.angle||0);pl(c,[[5.5,0],[-4,-3.4],[-2,0],[-4,3.4]],'#fff');});
    c.font=`600 10px ${FONT}`;c.fillStyle='#9ad6eec7';c.textAlign='center';c.fillText('星域雷达',0,R-8);
  });
}

export function renderGameFrame(c,w,h,st){
  if(!c||!st)return;
  if(st.closeup?.active&&st.closeup.body){renderCloseupScene(c,w,h,st,{renderSurveyShip,renderTacticalRadar});return;}
  const{world,ship,survey:sv,particles}=st,cam=st.camera||{x:0,y:0,zoom:1,shakeX:0,shakeY:0},t=st.time??(st.elapsed||0);
  const done=st.codexComplete??(sv?(sv.codexCount||0)>=(sv.codexTotal||CODEX_TOTAL):false);
  renderStarfieldBackdrop(c,world,cam,w,h,t);if(!world)return;
  const z=cam.zoom||1;
  at(c,w*.5+(cam.shakeX||0),h*.5+(cam.shakeY||0),()=>{
    c.scale(z,z);c.translate(-(cam.x||0),-(cam.y||0));
    for(const b of world.bodies||[])if(b.orbitRadius)dc(c,0,0,b.orbitRadius,null,'#74b2e018',1.2/Math.max(.5,z));
    c.setLineDash([18,16]);dc(c,0,0,WORLD_RADIUS||3800,null,'#6898d024',1.2/Math.max(.5,z));c.setLineDash([]);
    renderHazardZones(c,world.hazards,t,z);if(world.star)renderCentralStar(c,world.star,t);
    for(const b of world.bodies||[])renderCelestialBody(c,b,t,done);
    if(world.beacon)renderHomeboundBeacon(c,world.beacon,done,t);
    renderAnomalies(c,world.anomalies,t,z);drawWorldEffects(c,ship,sv,t);
    if(particles)renderParticles(c,particles);renderSurveyShip(c,ship,t,1);
  });
  renderNavigationOverlay(c,st,w,h);renderTacticalRadar(c,world,ship,st.selectedTarget,w,h,t);
}
