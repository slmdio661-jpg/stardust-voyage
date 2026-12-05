// Deterministic glowing particle system (thrust, brake, mining, scan, flare).
const MAX_P=420,C=Math.cos,S=Math.sin,TAU=Math.PI*2;
const h01=(n)=>{const v=S(n*127.1+311.7)*43758.5453123;return v-Math.floor(v);};
const rnd=(ps)=>h01(ps.counter=(ps.counter+1)%1000003);
const add=(ps,p)=>{if(ps.items.length>=MAX_P)ps.items.shift();ps.items.push(p);};
export function createParticleSystem(){return{items:[],counter:17,tAcc:0,bAcc:0,fAcc:0};}

export function emitThrustParticles(ps,ship,dt){
  const pow=ship?(ship.thrustPower??(ship.thrusting?1:0)):0;if(!ps||pow<=.05)return;
  ps.tAcc+=52*pow*Math.max(.008,dt||.016);const n=Math.min(8,Math.floor(ps.tAcc)),a=ship.angle||0,ca=C(a),sa=S(a);ps.tAcc-=n;
  for(let i=0;i<n;i++){
    const r1=rnd(ps),r2=rnd(ps),r3=rnd(ps),off=(i&1?-1:1)*(6.2+r1*1.4),bk=18+r2*4,sp=(r1-.5)*.34,spd=(125+r2*135)*(.65+pow*.55),core=r3>.36,l=.24+r3*.34;
    add(ps,{x:ship.x-ca*bk-sa*off,y:ship.y-sa*bk+ca*off,vx:(ship.vx||0)*.32-C(a+sp)*spd,vy:(ship.vy||0)*.32-S(a+sp)*spd,size:core?2.4+r2*3:1.7+r1*2.2,life:l,maxLife:l,color:core?(r1>.5?'#c6fbff':'#52ebff'):'#ffbe55',glow:core?'#52ebffd8':'#ffb248d8',kind:core?'plasma':'spark',drag:.94});
  }
}

export function emitBrakePuffs(ps,ship,dt){
  if(!ps||!ship)return;ps.bAcc+=34*Math.max(.008,dt||.016);const n=Math.min(6,Math.floor(ps.bAcc)),a=ship.angle||0,ca=C(a),sa=S(a);ps.bAcc-=n;
  for(let i=0;i<n;i++){
    const r1=rnd(ps),r2=rnd(ps),sd=i&1?-1:1,ja=a+sd*(.58+(r1-.5)*.22),spd=75+r2*70,l=.22+r2*.2;
    add(ps,{x:ship.x+ca*10-sa*sd*9,y:ship.y+sa*10+ca*sd*9,vx:(ship.vx||0)*.35+C(ja)*spd,vy:(ship.vy||0)*.35+S(ja)*spd,size:2+r1*2.4,life:l,maxLife:l,color:'#dff7ff',glow:'#82e0ffb8',kind:'rcs',drag:.92});
  }
}

export function emitMiningSparks(ps,x0,y0,x1,y1,count=12){
  if(!ps)return;const dx=x1-x0,dy=y1-y0,base=Math.atan2(-dy,-dx);
  for(let i=0;i<count;i++){
    const r1=rnd(ps),r2=rnd(ps),r3=rnd(ps),t=i<count*.45?.85+r1*.15:.18+r1*.75,ang=base+(r2-.5)*1.9,spd=50+r3*135,l=.34+r3*.38,g=r1>.35;
    add(ps,{x:x0+dx*t,y:y0+dy*t,vx:C(ang)*spd,vy:S(ang)*spd,size:g?2.2+r2*2.6:1.8+r3*2,life:l,maxLife:l,color:g?'#ffd66b':'#fff4cc',glow:g?'#ffc444e6':'#fff0b4d8',kind:'spark',drag:.95});
  }
}

export function emitScanBurst(ps,x,y,color='#5ff5e0',count=22){
  if(!ps)return;
  for(let i=0;i<count;i++){
    const r1=rnd(ps),r2=rnd(ps),a=(i/count)*TAU+(r1-.5)*.22,spd=48+r2*128,l=.55+r1*.48;
    add(ps,{x:x+C(a)*(12+r2*18),y:y+S(a)*(12+r2*18),vx:C(a)*spd,vy:S(a)*spd,size:2.1+r2*3,life:l,maxLife:l,color:i%3?color:'#d8fff8',glow:color,kind:'scan',drag:.955});
  }
}

export function emitFlareEmbers(ps,hz,dt){
  if(!ps||!hz)return;ps.fAcc+=(12+(hz.flareIntensity??.7)*16)*Math.max(.01,dt||.016);const n=Math.min(5,Math.floor(ps.fAcc)),rad=hz.radius||220;ps.fAcc-=n;
  for(let i=0;i<n;i++){
    const r1=rnd(ps),r2=rnd(ps),r3=rnd(ps),a=r1*TAU,d=rad*(.28+r2*.68),spd=24+r3*52,l=.7+r2*.75;
    add(ps,{x:hz.x+C(a)*d,y:hz.y+S(a)*d,vx:-S(a)*spd+C(a)*(10+r1*22),vy:C(a)*spd+S(a)*(10+r1*22),size:2+r3*3.1,life:l,maxLife:l,color:r1>.45?'#ff7d3b':'#ffd06b',glow:'#ff5c2ad8',kind:'ember',drag:.985});
  }
}

export function seedDeterministicParticles(ps,specs){
  if(!ps||!Array.isArray(specs))return;
  specs.forEach((s,i)=>{
    if(!s)return;
    if(s.type==='scan')return emitScanBurst(ps,s.x||0,s.y||0,s.color||'#5ff5e0',s.count||20);
    if(s.type==='spark'||s.type==='mining')return emitMiningSparks(ps,s.x||0,s.y||0,s.toX??(s.x||0)+40,s.toY??(s.y||0),s.count||14);
    if(s.type==='thrust'||s.type==='wake'){
      const cnt=s.count||18,a=s.angle||0,ca=C(a),sa=S(a);
      for(let k=0;k<cnt;k++){
        const f=k/Math.max(1,cnt-1),r1=h01(i*97+k*31+3),r2=h01(i*53+k*19+7),d=16+f*(s.length||95),j=(r1-.5)*(8+f*18);
        add(ps,{x:(s.x||0)-ca*d-sa*j,y:(s.y||0)-sa*d+ca*j,vx:-ca*(60+r2*60),vy:-sa*(60+r2*60),size:(1-f*.55)*(s.size||4.2)+r2*1.4,life:.65*(1-f*.65),maxLife:.65,color:s.color||(k%3?'#7ef4ff':'#ffd573'),glow:s.glow||(k%3?'#5ceeffe0':'#ffcd5cd8'),kind:'plasma',drag:.96});
      }
      return;
    }
    const ml=s.maxLife||s.life||.6;
    add(ps,{x:s.x||0,y:s.y||0,vx:s.vx||0,vy:s.vy||0,size:s.size||2.8,life:s.life??ml,maxLife:ml,color:s.color||'#6df4ff',glow:s.glow||s.color||'#6df4ffd8',kind:s.kind||'plasma',drag:s.drag??.96});
  });
}

export function updateParticles(ps,dt){
  if(!ps||!ps.items.length)return;const st=Math.min(.05,Math.max(.001,dt||.016)),arr=ps.items;let w=0;
  for(let i=0;i<arr.length;i++){const p=arr[i];if((p.life-=st)<=0)continue;const dm=Math.pow(p.drag||.96,st*60);p.vx*=dm;p.vy*=dm;p.x+=p.vx*st;p.y+=p.vy*st;arr[w++]=p;}
  arr.length=w;
}

export function renderParticles(c,ps){
  if(!ps||!ps.items.length)return;
  c.save();c.globalCompositeOperation='lighter';
  for(const p of ps.items){
    const rat=Math.max(0,Math.min(1,p.life/(p.maxLife||1))),a=Math.pow(rat,.72),r=Math.max(.6,p.size*(.45+rat*.65)),hr=r*(p.kind==='plasma'?3.2:2.6);
    const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,hr);g.addColorStop(0,p.color);g.addColorStop(.35,p.glow||p.color);g.addColorStop(1,'#0000');
    c.globalAlpha=a*.72;c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,hr,0,TAU);c.fill();c.globalAlpha=a*.95;
    if(p.kind==='spark'){const spd=Math.hypot(p.vx,p.vy)||1,tl=Math.min(14,spd*.065);c.strokeStyle=p.color;c.lineWidth=Math.max(1.1,r*.75);c.lineCap='round';c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-(p.vx/spd)*tl,p.y-(p.vy/spd)*tl);c.stroke();}
    else{c.fillStyle=p.kind==='ember'?p.color:'#fff';c.beginPath();c.arc(p.x,p.y,r*.55,0,TAU);c.fill();}
  }
  c.restore();
}
