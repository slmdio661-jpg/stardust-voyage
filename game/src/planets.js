// Procedural high-detail celestial body renderers (deterministic).
const FONT='"PingFang SC","Microsoft YaHei",sans-serif',TAU=Math.PI*2,C=Math.cos,S=Math.sin;
const rg=(c,a,b,r0,d,e,r1,s)=>{const g=c.createRadialGradient(a,b,r0,d,e,r1);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const lg=(c,a,b,d,e,s)=>{const g=c.createLinearGradient(a,b,d,e);for(const[o,k]of s)g.addColorStop(o,k);return g;};
const dc=(c,x,y,r,f,st,lw=1)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,0,TAU);if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const el=(c,x,y,rx,ry,rot,f,st,lw=1)=>{if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const gl=(c,x,y,r0,r1,s)=>dc(c,x,y,r1,rg(c,x,y,r0,x,y,r1,s));
const ln=(c,a,b,d,e,st,lw=1)=>{c.strokeStyle=st;c.lineWidth=lw;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();};
const pl=(c,pts,sc,f,st,lw=1,cl=false)=>{c.beginPath();pts.forEach(([x,y],k)=>k?c.lineTo(x*sc,y*sc):c.moveTo(x*sc,y*sc));if(cl)c.closePath();if(f){c.fillStyle=f;c.fill();}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke();}};
const ldir=(b)=>{const d=Math.hypot(b.x||0,b.y||0);return d<1?[-.68,-.73]:[-(b.x||0)/d,-(b.y||0)/d];};
const clipD=(c,r,fn)=>{c.save();c.beginPath();c.arc(0,0,r,0,TAU);c.clip();fn();c.restore();};
const lite=(c,fn)=>{c.save();c.globalCompositeOperation='lighter';fn();c.restore();};
const at=(c,x,y,fn)=>{c.save();c.translate(x||0,y||0);fn();c.restore();};

function termRim(c,r,lx,ly,rim,nt='#040a1ac8',ra=.86){
  dc(c,0,0,r,rg(c,lx*r*.48,ly*r*.48,r*.08,lx*r*.25,ly*r*.25,r*1.18,[[0,'#fffcee3d'],[.55,'#fff5dc0d'],[1,'#0000']]));
  dc(c,0,0,r,rg(c,lx*r*.42,ly*r*.42,r*.46,-lx*r*.25,-ly*r*.25,r*1.38,[[0,'#0000'],[.58,'#040a1a24'],[.82,nt],[1,'#020612eb']]));
  const sa=Math.atan2(ly,lx);
  lite(c,()=>{c.strokeStyle=rim;for(const[al,wf,sp]of[[ra,.065,1.28],[ra*.34,.13,1.05]]){c.globalAlpha=al;c.lineWidth=Math.max(2.2,r*wf);c.beginPath();c.arc(0,0,r-c.lineWidth*.35,sa-sp,sa+sp);c.stroke();}});
}

function moon(c,b,t,c1,c2,cr){
  if(!b.hasMoon)return;
  const r=b.radius||56,d=b.moonDist||r*(b.hasRings?2.65:1.78),a=(b.moonAngle||.9)+t*.22,mr=Math.max(5.5,r*.135),[lx,ly]=ldir(b);
  at(c,C(a)*d,S(a)*d*(b.hasRings?.56:.78),()=>{dc(c,0,0,mr,rg(c,lx*mr*.4,ly*mr*.4,mr*.1,0,0,mr,[[0,c1],[.62,c2],[1,'#0c1324']]));dc(c,-mr*.22,mr*.16,mr*.24,cr);dc(c,mr*.28,-mr*.18,mr*.16,cr);});
}

export function renderCentralStar(c,star,t){
  const r=star.radius||118,sR=star.scoopRadius||340,cR=star.coronaRadius||r*2.25;
  at(c,star.x,star.y,()=>{
    gl(c,0,0,r*.72,cR*1.48,[[0,'#ffe08285'],[.32,'#ffa23a3d'],[.68,'#dc541c14'],[1,'#0000']]);
    lite(c,()=>{
      for(let i=0;i<12;i++){const L=r*(1.75+S(t*.9+i*1.7)*.28);c.save();c.rotate((i/12)*TAU+t*.04);pl(c,[[r*.85,-12],[L,0],[r*.85,12]],1,lg(c,r*.85,0,L,0,[[0,'#ffd67838'],[1,'#ff963200']]),null,1,true);c.restore();}
      for(let i=0;i<5;i++){
        const a=i*1.26+.35+S(t*.35+i)*.05,sp=.26+(i&1)*.1,h=r*(1.28+S(t*1.3+i*2.1)*.1);
        for(const[col,lw]of[['#ff863094',6.5],['#ffe8a0b8',2.2]]){c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(C(a)*r*.96,S(a)*r*.96);c.quadraticCurveTo(C(a+sp*.5)*h,S(a+sp*.5)*h,C(a+sp)*r*.96,S(a+sp)*r*.96);c.stroke();}
      }
    });
    clipD(c,r,()=>{
      c.fillStyle=rg(c,-r*.18,-r*.18,r*.08,0,0,r,[[0,'#fff9d6'],[.38,'#ffd96e'],[.75,'#f28b2c'],[1,'#c44616']]);c.fillRect(-r,-r,r*2,r*2);
      for(let i=0;i<24;i++){const a=i*2.4+t*.06,d=Math.sqrt((i+.5)/24)*r*.88;gl(c,C(a)*d,S(a)*d,0,r*(.11+(i%4)*.04),[[0,i&1?'#ffa83847':'#fff8c85c'],[1,'#ff6e1400']]);}
      for(const[x,y,s]of[[-.28,.22,.09],[.34,-.18,.075],[.12,.44,.065]])el(c,x*r,y*r,r*s,r*s*.72,x,'#8a2a0c73','#fff2b96b',1.6);
    });
    dc(c,0,0,r,null,'#fff4c4d8',2.4);
    c.save();c.rotate(t*.03);c.setLineDash([12,10]);dc(c,0,0,sR,null,'#ffc65c70',1.75);c.setLineDash([]);
    for(let i=0;i<8;i++){const a=(i/8)*TAU;ln(c,C(a)*(sR-7),S(a)*(sR-7),C(a)*(sR+7),S(a)*(sR+7),'#ffd67a85',1.5);}
    c.restore();c.font=`600 12px ${FONT}`;c.textAlign='center';c.fillStyle='#ffd67ec7';c.fillText('采氢补燃圈',0,sR-12);
  });
}

function ringHalf(c,r,tilt,front,lx,ly,t){
  c.save();c.rotate(tilt);c.beginPath();c.rect(-r*3.1,front?0:-r*1.4,r*6.2,r*1.4);c.clip();
  const sq=.305;
  for(const[rx,lw,col]of[[2.5,.14,'#88d6e02e'],[2.34,.16,'#c4eef570'],[2.22,.08,'#e8f8fa9e'],[2.08,.09,'#08101ea3'],[1.93,.14,'#f4daa4c7'],[1.8,.14,'#74e0dabd'],[1.67,.13,'#fce8bacc'],[1.54,.11,'#68c6cc94'],[1.38,.14,'#5cbac447']])el(c,0,0,r*rx,r*rx*sq,0,null,col,r*lw);
  [2.38,2.26,1.97,1.87,1.74,1.61,1.48].forEach((f,i)=>el(c,0,0,r*f,r*f*sq,0,null,i&1?'#74f5ee5c':'#fffaec70',1.25));
  if(!front){const sx=(-lx*C(tilt)-ly*S(tilt))>=0?r*.75:-r*.75;pl(c,[[0,0],[sx*2.7,-r*1.1],[sx*.2,-r*1.1]],1,lg(c,0,0,sx*2.4,-r*.45,[[0,'#040a18bd'],[.65,'#040a1875'],[1,'#040a1800']]),null,1,true);}
  lite(c,()=>{
    const cnt=front?14:9;
    for(let i=0;i<cnt;i++){
      const th=(front?0:Math.PI)+((i+.5)/cnt)*Math.PI,tr=1.56+((i*37)%10)*.088,gx=C(th)*r*tr,gy=S(th)*r*tr*sq,gs=(1.6+(i%3)*.9)*(.55+.45*S(t*2.8+i*2.3));
      dc(c,gx,gy,gs,i%3?'#b4fcffe6':'#fff0c0e6');
      if(i%4===0){ln(c,gx-gs*3,gy,gx+gs*3,gy,'#ffffffa6',.9);ln(c,gx,gy-gs*3,gx,gy+gs*3,'#ffffffa6',.9);}
    }
  });
  c.restore();
}

export function renderRingedPlanet(c,b,t){
  const r=b.radius||94,tilt=b.ringTilt??-.3,[lx,ly]=ldir(b);
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.85,r*1.42,[[0,'#48e8da57'],[.55,'#2aa8bc24'],[1,'#0000']]);
    ringHalf(c,r,tilt,false,lx,ly,t);
    clipD(c,r,()=>{
      c.rotate(tilt);c.fillStyle=lg(c,0,-r,0,r,[[0,'#1c4f69'],[.32,'#2d8b8c'],[.55,'#d2c28e'],[.82,'#226c74'],[1,'#12314a']]);c.fillRect(-r-2,-r-2,r*2+4,r*2+4);
      const dr=t*.14;
      [[-.84,.15,'#276780',2.8,1.9],[-.68,.14,'#55b9b4',3.4,2.3],[-.52,.13,'#a5e1d5',3.8,2.5],[-.37,.15,'#267985',3.2,2.1],[-.2,.16,'#e6d3a3',4,2.7],[-.04,.15,'#f3e7c4',3.4,2.3],[.12,.16,'#c89b62',3.8,2.6],[.29,.16,'#39a09a',4.2,2.2],[.46,.15,'#78d8cc',3.3,2.6],[.63,.16,'#1f6478',3,2],[.8,.2,'#143b57',2.4,1.8]].forEach(([by,bh,col,amp,f],i)=>{
        const yc=by*r,h2=bh*r*.5;c.fillStyle=col;c.beginPath();c.moveTo(-r-6,yc-h2);
        for(let x=-r-6;x<=r+6;x+=6)c.lineTo(x,yc-h2+S(x*.032*f+i*1.4+dr)*amp);
        for(let x=r+6;x>=-r-6;x-=6)c.lineTo(x,yc+h2+C(x*.03*f+i*1.9-dr*.8)*amp);
        c.closePath();c.fill();c.strokeStyle=i&1?'#102a3e38':'#ecfff838';c.lineWidth=1.2;c.beginPath();
        for(let x=-r;x<=r;x+=7){const y=yc+S(x*.035*f+i*2.1+dr)*amp*.8;x===-r?c.moveTo(x,y):c.lineTo(x,y);}c.stroke();
      });
      const sx=-r*.18+S((b.stormAngle||.35)+t*.08)*r*.14,sy=r*.24,sw=r*.26,sh=r*.16;
      el(c,sx,sy,sw*1.24,sh*1.32,-.08,'#ebfcf46b');
      el(c,sx,sy,sw,sh,-.08,rg(c,sx-sw*.15,sy-sh*.1,sh*.12,sx,sy,sw,[[0,'#fff2c2'],[.28,'#e39f4b'],[.58,'#4be0c8'],[.84,'#1b6d7c'],[1,'#185c6c26']]));
      c.strokeStyle='#f5fff8b8';c.lineWidth=1.6;
      for(let arm=0;arm<2;arm++){c.beginPath();for(let u=0;u<=1;u+=.08){const a=arm*Math.PI+u*7.2+t*.6;u?c.lineTo(sx+C(a)*sw*(.14+u*.74),sy+S(a)*sh*(.14+u*.74)):c.moveTo(sx+C(a)*sw*.14,sy+S(a)*sh*.14);}c.stroke();}
      el(c,r*.34,-r*.28,r*.11,r*.06,.1,'#f2faec85');
      c.strokeStyle='#040c1a47';c.lineWidth=r*.09;c.beginPath();c.ellipse(0,-r*.06,r*1.58,r*.28,0,.18,Math.PI-.18);c.stroke();
      c.rotate(-tilt);termRim(c,r,lx,ly,'#7ff8ec','#041022c2',.9);
    });
    ringHalf(c,r,tilt,true,lx,ly,t);moon(c,b,t,'#dff6f8','#688ea0','#1a2c3e73');
  });
}

export function renderLavaPlanet(c,b,t){
  const r=b.radius||60,[lx,ly]=ldir(b),pu=.78+S(t*2.4+(b.pulsePhase||0))*.22;
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.78,r*1.52,[[0,`rgba(255,92,34,${.42*pu})`],[.55,'#ba261229'],[1,'#0000']]);
    clipD(c,r,()=>{
      c.fillStyle=rg(c,lx*r*.35,ly*r*.35,r*.12,0,0,r,[[0,'#4d322c'],[.52,'#281817'],[1,'#12090a']]);c.fillRect(-r,-r,r*2,r*2);
      [[-.45,-.32,.28],[.36,-.36,.24],[-.18,.42,.3],[.44,.26,.22],[-.56,.16,.19]].forEach(([x,y,s],i)=>dc(c,x*r,y*r,s*r,i&1?'#12080a8f':'#54342e75'));
      termRim(c,r,lx,ly,'#ff8e42','#060308b8',.82);
      const fis=[[[-.82,-.22],[-.46,-.1],[-.14,-.26],[.22,-.08],[.64,-.24],[.88,-.06]],[[-.72,.34],[-.34,.18],[.02,.28],[.38,.12],[.76,.36]],[[-.22,-.82],[-.08,-.44],[-.14,-.26],[.02,.28],[-.12,.74]],[[.38,.12],[.28,.46],[.46,.76]],[[-.46,-.1],[-.54,.24],[-.34,.18]]];
      lite(c,()=>{c.lineCap='round';c.lineJoin='round';for(const[w,col]of[[r*.11,`rgba(255,62,18,${.42*pu})`],[r*.052,`rgba(255,134,36,${.84*pu})`],[r*.022,`rgba(255,244,178,${.95*pu})`]])for(const pts of fis)pl(c,pts,r,null,col,Math.max(1.2,w));for(const[x,y,s]of[[-.14,-.26,.14],[.38,.12,.16],[-.34,.18,.11]])gl(c,x*r,y*r,0,s*r*1.6,[[0,'#fff8c8'],[.35,'#ff992b'],[.72,'#ff38128c'],[1,'#ff280a00']]);});
    });
  });
}

export function renderFrostPlanet(c,b,t){
  const r=b.radius||56,[lx,ly]=ldir(b);
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.82,r*1.5,[[0,'#82e8ff61'],[.55,'#48aef024'],[1,'#0000']]);
    clipD(c,r,()=>{
      c.fillStyle=rg(c,lx*r*.42,ly*r*.42,r*.1,0,0,r,[[0,'#eefaff'],[.45,'#9edcf5'],[.82,'#4a8ec2'],[1,'#1c426e']]);c.fillRect(-r,-r,r*2,r*2);
      el(c,0,-r*.86,r*.72,r*.28,0,'#f4fdffe0');el(c,0,r*.9,r*.56,r*.22,0,'#f4fdffe0');
      for(const[x,y,rx,ry,rot]of[[-.26,.08,.24,.11,-.25],[.24,-.14,.19,.09,.32],[.06,.38,.22,.08,-.14]])el(c,x*r,y*r,rx*r,ry*r,rot,'#2de0cf','#dafffac7',1.4);
      for(const cr of[[[-.78,-.18],[-.36,-.34],[.08,-.22],[.58,-.42]],[[-.64,.34],[-.14,.16],[.36,.28],[.74,.12]],[[-.08,-.68],[.06,-.16],[-.06,.52]]])pl(c,cr,r,null,'#dcf8ff9e',1.4);
      termRim(c,r,lx,ly,'#b2f4ff','#061430bd',.88);
    });
    lite(c,()=>{c.lineCap='round';for(let k=0;k<3;k++){const wv=S(t*1.9+k*1.5)*4,ay=-r*(1.03+k*.1);c.strokeStyle=lg(c,-r*.7,ay,r*.7,ay-r*.25,[[0,'#3ef5c600'],[.28,k===1?'#a46cff9e':'#42ffd2bf'],[.65,k===2?'#5ee0ffa3':'#8a76ff85'],[1,'#3ef5c600']]);c.lineWidth=Math.max(2.6,r*.085-k*1.1);c.beginPath();c.moveTo(-r*.68,-r*.72+wv*.4);c.bezierCurveTo(-r*.28,ay-r*.24+wv,r*.26,ay-r*.18-wv,r*.66,-r*.68-wv*.3);c.stroke();}});
    moon(c,b,t,'#e0f4ff','#7aa4c4','#1c345266');
  });
}

export function renderDunePlanet(c,b,t){
  const r=b.radius||52,[lx,ly]=ldir(b);
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.84,r*1.44,[[0,'#f4a25657'],[.6,'#c05c2e1f'],[1,'#0000']]);
    clipD(c,r,()=>{
      c.fillStyle=rg(c,lx*r*.4,ly*r*.4,r*.1,0,0,r,[[0,'#f7c17c'],[.48,'#d47c42'],[.84,'#8c3b20'],[1,'#3d150c']]);c.fillRect(-r,-r,r*2,r*2);
      ['#f4ba74','#df8d4c','#be6030','#eba860','#c76934','#9e4522','#dc8847'].forEach((col,i)=>{const dy=(-.75+i*.25)*r;c.strokeStyle=col;c.lineWidth=r*.13;c.beginPath();c.moveTo(-r*1.1,dy);c.bezierCurveTo(-r*.35,dy-r*.16,r*.35,dy+r*.18,r*1.1,dy-r*.06);c.stroke();c.strokeStyle='#ffe0ae57';c.lineWidth=1.3;c.beginPath();c.moveTo(-r*1.05,dy-r*.04);c.bezierCurveTo(-r*.35,dy-r*.2,r*.35,dy+r*.14,r*1.05,dy-r*.1);c.stroke();});
      c.lineCap='round';pl(c,[[-.56,-.18],[-.12,-.04],[.26,-.16],[.62,.04]],r,null,'#48160cb8',Math.max(2.6,r*.075));pl(c,[[-.28,.38],[.18,.28],[.48,.44]],r,null,'#48160cb8',Math.max(1.8,r*.05));
      el(c,r*.12,-r*.1,r*.65,r*.22,-.22,`rgba(255,208,140,${.14+S(t*.7)*.04})`);termRim(c,r,lx,ly,'#ffc478','#160806c7',.85);
    });
  });
}

export function renderOceanPlanet(c,b,t){
  const r=b.radius||62,[lx,ly]=ldir(b);
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.84,r*1.48,[[0,'#40d4ff5c'],[.55,'#2080e024'],[1,'#0000']]);
    clipD(c,r,()=>{
      c.fillStyle=rg(c,lx*r*.44,ly*r*.44,r*.08,0,0,r,[[0,'#36b8e8'],[.45,'#1567b5'],[.82,'#0a336b'],[1,'#041430']]);c.fillRect(-r,-r,r*2,r*2);
      gl(c,lx*r*.42,ly*r*.42,0,r*.45,[[0,'#dafcff9e'],[.45,'#5ce0ff2e'],[1,'#0000']]);
      for(const[x,y,rx,ry,rot]of[[-.32,-.18,.16,.08,-.4],[-.14,-.05,.11,.06,.2],[.24,.22,.21,.1,.35],[.42,.04,.13,.07,-.25],[-.05,.42,.15,.07,.15]]){el(c,x*r,y*r,rx*r*1.25,ry*r*1.25,rot,'#2ee0ce73');el(c,x*r,y*r,rx*r*.78,ry*r*.78,rot,'#256e5c');}
      c.strokeStyle='#e8f8ffa3';c.lineCap='round';for(let i=0;i<4;i++){const cy=(-.52+i*.34)*r,sh=S(t*.35+i*1.7)*5;c.lineWidth=r*(.09-(i&1)*.025);c.beginPath();c.moveTo(-r*.85,cy+sh);c.bezierCurveTo(-r*.2,cy-r*.14,r*.25,cy+r*.16,r*.88,cy-sh);c.stroke();}
      termRim(c,r,lx,ly,'#6ef2ff','#030e24c7',.9);
      lite(c,()=>{const gp=.7+.3*S(t*2.2),na=Math.atan2(-ly,-lx);for(let i=0;i<6;i++){const a=na+(i-2.5)*.34,d=r*(.34+(i%3)*.18);gl(c,C(a)*d,S(a)*d,0,r*.16,[[0,`rgba(116,255,224,${.88*gp})`],[.5,`rgba(38,224,212,${.42*gp})`],[1,'#0000']]);}});
    });
    moon(c,b,t,'#dcebf8','#6a829c','#14203473');
  });
}

export function renderAsteroidField(c,b,t){
  const r=b.radius||84,rocks=b.rocks?.length?b.rocks:Array.from({length:18},(_,i)=>{const a=(i/18)*TAU+.2,d=r*(.28+((i*37)%10)*.068);return{dx:C(a)*d,dy:S(a)*d*.84,rot:i*.7,rotSpeed:i&1?-.25:.25,size:7+(i%4)*3.5,hasCrystal:i%3===0};});
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.18,r*1.24,[[0,'#dcb27224'],[.65,'#8a76661a'],[1,'#0000']]);
    c.setLineDash([4,8]);el(c,0,0,r*1.05,r*.86,-.25,null,'#dab88038',1.2);c.setLineDash([]);
    rocks.forEach((rk,i)=>{
      const sz=rk.size||10;at(c,rk.dx,rk.dy,()=>{
        c.rotate((rk.rot||0)+t*(rk.rotSpeed||.2));
        const pts=rk.verts?.length>=3?rk.verts.map((v)=>[v.x,v.y]):Array.from({length:6},(_,v)=>{const va=(v/6)*TAU,vr=sz*(v&1?.78:1);return[C(va)*vr,S(va)*vr];});
        pl(c,pts,1,lg(c,-sz,-sz,sz,sz,[[0,'#a89a8c'],[.48,'#665b55'],[1,'#2b2424']]),'#d6c6b275',1.05,true);dc(c,-sz*.22,sz*.16,sz*.22,'#1a14168f');
        if(rk.hasCrystal){const sh=.72+.28*S(t*3.1+i*1.9);pl(c,[[-.35,-.15],[.15,-.32],[.42,.08]],sz,null,`rgba(255,212,92,${sh})`,1.8);dc(c,sz*.15,-sz*.32,2.2,`rgba(255,245,190,${sh})`);}
      });
    });
  });
}

export function renderSpaceStation(c,b,t){
  const r=b.radius||50;
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.25,r*1.65,[[0,'#54e8ff42'],[.55,'#3698d61a'],[1,'#0000']]);
    for(let w=0;w<4;w++){c.save();c.rotate((w*Math.PI)/2+Math.PI/4);c.fillStyle='#475c74';c.fillRect(r*.56,-2.5,r*.88,5);c.fillStyle=lg(c,r*.72,-12,r*1.4,12,[[0,'#16467a'],[.5,'#2570ad'],[1,'#123761']]);c.fillRect(r*.72,-12,r*.68,24);c.strokeStyle='#92d8f8';c.lineWidth=1.1;c.strokeRect(r*.72,-12,r*.68,24);for(let g=1;g<=3;g++)ln(c,r*(.72+g*.17),-12,r*(.72+g*.17),12,'#8ae0ff6b',.8);ln(c,r*.72,0,r*1.4,0,'#8ae0ff6b',.8);c.restore();}
    c.save();c.rotate(t*.24);for(let s=0;s<6;s++){const a=(s/6)*TAU;ln(c,0,0,C(a)*r*.86,S(a)*r*.86,'#6f89a6',3.2);}
    dc(c,0,0,r*.82,null,'#b4cce0',6.2);dc(c,0,0,r*.54,null,'#334c66',2.6);
    for(let p=0;p<18;p++){const a=(p/18)*TAU;dc(c,C(a)*r*.82,S(a)*r*.82,1.8,p%3?'#7ef4ff':'#ffd778');}c.restore();
    pl(c,Array.from({length:6},(_,h)=>[C((h/6)*TAU-Math.PI/6),S((h/6)*TAU-Math.PI/6)]),r*.38,lg(c,-r*.35,-r*.35,r*.35,r*.35,[[0,'#e2eef8'],[.55,'#7e99b5'],[1,'#314459']]),'#92e8ff',1.6,true);
    dc(c,0,0,r*.14,'#6cf4ff');const bc=S(t*4.2)>0?'#ff6454':'#ff645440';dc(c,r*.82,0,3.2,bc);dc(c,-r*.82,0,3.2,bc);
  });
}

export function renderPulsar(c,b,t){
  const r=b.radius||50,jl=r*4.6;
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.2,r*2.4,[[0,'#b6f0ffb8'],[.32,'#42aeff5c'],[.7,'#6248e81f'],[1,'#0000']]);
    lite(c,()=>{
      c.rotate(-.58+S(t*.9)*.08);
      for(const sd of[-1,1])for(let l=1;l<=3;l++){c.strokeStyle=l===1?'#7ce8ff85':'#8476ff57';c.lineWidth=2.2-l*.4;c.beginPath();c.moveTo(0,-r*.28);c.bezierCurveTo(sd*r*(.95+l*.56),-r*(.72+l*.38),sd*r*(.95+l*.56),r*(.72+l*.38),0,r*.28);c.stroke();}
      for(const d of[-1,1]){
        pl(c,[[-r*.16,0],[-r*.62,d*jl],[r*.62,d*jl],[r*.16,0]],1,lg(c,0,0,0,d*jl,[[0,'#dafaffeb'],[.28,'#48c6ff94'],[.75,'#5460ff38'],[1,'#2a3ec800']]),null,1,true);
        pl(c,[[-r*.06,0],[-r*.18,d*jl*.85],[r*.18,d*jl*.85],[r*.06,0]],1,lg(c,0,0,0,d*jl*.85,[[0,'#fffffff5'],[.45,'#9cf4ffb8'],[1,'#66d6ff00']]),null,1,true);
        for(let k=0;k<4;k++){const ph=(t*1.45+k*.25)%1,pw=r*(.14+ph*.34);el(c,0,d*(r*.45+ph*jl*.82),pw,pw*.28,0,null,`rgba(202,250,255,${(1-ph)*.8})`,2.4);}
      }
      el(c,0,0,r*1.15,r*.32,0,null,'#7ce0ff8f',3.2);gl(c,0,0,0,r*.72,[[0,'#fff'],[.32,'#c8f8ff'],[.65,'#4bb6ff'],[1,'#4282ff00']]);
    });
  });
}

export function renderHomeboundBeacon(c,b,done,t){
  const r=b.radius||72,pu=.82+.18*S(t*2.8);
  at(c,b.x,b.y,()=>{
    gl(c,0,0,r*.25,r*(done?3.2:2.15),done?[[0,`rgba(255,236,166,${.72*pu})`],[.32,'#5ef2ea57'],[.68,'#ffc24824'],[1,'#0000']]:[[0,'#68ecff57'],[.55,'#4098e01f'],[1,'#0000']]);
    if(done)lite(c,()=>{for(let i=0;i<8;i++){const L=r*(i&1?2.55:3.6)*pu;c.save();c.rotate((i/8)*TAU+t*.18);pl(c,[[r*.15,-7],[L,0],[r*.15,7]],1,lg(c,r*.2,0,L,0,i&1?[[0,'#74faf5a6'],[.6,'#48e0eb38'],[1,'#0000']]:[[0,'#ffeeaec7'],[.6,'#ffc45642'],[1,'#0000']]),null,1,true);c.restore();}for(let w=0;w<2;w++){const wt=(t*.55+w*.5)%1;dc(c,0,0,r*(1.1+wt*2.2),null,`rgba(255,222,122,${(1-wt)*.62})`,2.4);}});
    c.save();c.rotate(t*.22);c.setLineDash([18,9]);dc(c,0,0,r*1.18,null,done?'#ffd878':'#7ac8df',3.2);c.setLineDash([]);
    for(let i=0;i<12;i++){const a=(i/12)*TAU;ln(c,C(a)*r*1.06,S(a)*r*1.06,C(a)*r*1.28,S(a)*r*1.28,done?'#ffeaa2d9':'#82e0f294',i%3?1.3:2.6);}c.restore();
    c.save();c.rotate(-t*.42);el(c,0,0,r*.94,r*.56,.4,null,done?'#72f8f0':'#58a8c9',2.6);el(c,0,0,r*.94,r*.56,-.4,null,done?'#72f8f0':'#58a8c9',2.6);c.restore();
    for(let p=0;p<4;p++){c.save();c.rotate((p*Math.PI)/2+Math.PI/4);pl(c,[[r*.36,-6],[r*1.06,-11],[r*1.16,0],[r*1.06,11],[r*.36,6]],1,lg(c,r*.36,0,r*1.08,0,[[0,done?'#ffe79e':'#a8d6eb'],[.5,'#4b6b88'],[1,'#22354a']]),done?'#ffe28c':'#7ae2f5',1.4,true);ln(c,r*.44,0,r*.98,0,done?'#fff5c8':'#7ff4ff',2.2);c.restore();}
    lite(c,()=>{gl(c,0,0,0,r*.48,[[0,'#fff'],[.35,done?'#ffe384':'#9af6ff'],[.75,done?'#52f0e4':'#3298d6'],[1,'#0000']]);c.rotate(t*.7);pl(c,[[0,-.24],[.16,0],[0,.24],[-.16,0]],r,'#fff',null,1,true);});
  });
}

export function renderCelestialBody(c,b,t,codexComplete=false){
  if(!b)return;
  const fns={star:renderCentralStar,ringed_giant:renderRingedPlanet,lava:renderLavaPlanet,frost:renderFrostPlanet,dune:renderDunePlanet,ocean:renderOceanPlanet,asteroid_belt:renderAsteroidField,station:renderSpaceStation,pulsar:renderPulsar};
  if(b.kind==='beacon')renderHomeboundBeacon(c,b,codexComplete,t);else(fns[b.kind]||renderFrostPlanet)(c,b,t);
  if(b.scanned&&b.codex)at(c,b.x,b.y,()=>{c.setLineDash([6,8]);dc(c,0,0,(b.radius||56)+12,null,'#5ef5e057',1.4);c.setLineDash([]);});
}
