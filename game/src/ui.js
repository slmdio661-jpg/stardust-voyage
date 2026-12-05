// HUD controller, compact 5-entry log panel, non-blocking anomaly card, and modals.
const fmt=(s)=>{s=Math.max(0,Math.floor(s||0));return`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
const esc=(v)=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const orb=(k)=>{const m={frost:['#eefaff,#7fd4f5 52%,#245a92','1px solid #96f8ff'],dune:['#f9c882,#d4793c 55%,#5c2212','1px solid #ffc074'],asteroid_belt:['#d9c7a6,#7a6a5e 55%,#2d2624','1px dashed #ffd472'],ringed_giant:['#a8f0e2,#2d8f92 52%,#133652','2px solid #f4d694'],station:['#d6ecfa,#5a7b9e 56%,#1c2e45','1px solid #72efff'],ocean:['#58d8ff,#1562b2 55%,#061b42','1px solid #68ffe0'],lava:['#ff9838,#702218 52%,#1a0b0c','1px solid #ff7638'],pulsar:['#fff,#68d4ff 40%,#4842b8','1px solid #a8f2ff']},[g,b]=m[k]||m.frost;return`background:radial-gradient(circle at 32% 32%,${g});border:${b}`;};

export function createHudController(h={}){
  const $=(id)=>document.getElementById(id),on=(n,fn)=>n?.addEventListener('click',fn),go=(k1,k2,...a)=>(h[k1]||h[k2])?.(...a);
  const el={cf:$('chip-fuel'),ff:$('fuel-fill'),vf:$('val-fuel'),vo:$('val-ore'),vs:$('val-stardust'),cc:$('chip-codex'),vc:$('val-codex'),vt:$('val-speed-time'),bc:$('btn-codex'),bh:$('btn-handbook'),bv:$('btn-closeup'),br:$('btn-center'),ba:$('btn-audio'),bp:$('btn-pause'),ban:$('status-banner'),ac:$('anomaly-choice-card'),atag:$('anomaly-tag'),atit:$('anomaly-title'),asum:$('anomaly-summary'),ach:$('anomaly-choices'),dt:$('dock-title'),ds:$('dock-subtitle'),db:$('dock-badge'),dm:$('dock-meta'),bSc:$('btn-scan'),bEx:$('btn-extract'),bDc:$('btn-dock-closeup'),bRf:$('btn-refine'),lp:$('log-progress-pill'),ps:$('perk-strip'),ll:$('log-list'),lm:$('log-more-pill'),ov:$('modal-overlay'),mt:$('modal-title'),mb:$('modal-body'),mf:$('modal-footer'),mc:$('modal-close')};
  let exp=false,lSig='',pSig='',aId=null,aCb=null;
  for(const[n,k1,k2]of[[el.bc,'onOpenCodex'],[el.bh,'onOpenHandbook'],[el.bv,'onToggleCloseup'],[el.br,'onCenterCamera','onCenter'],[el.ba,'onToggleMute','onToggleAudio'],[el.bp,'onTogglePause','onPause'],[el.bSc,'onScan'],[el.bEx,'onMineOrDock','onExtractOrDock'],[el.bDc,'onToggleCloseup'],[el.bRf,'onRefine']])on(n,()=>go(k1,k2));
  on(el.mc,closeModal);on(el.ov,(e)=>e.target===el.ov&&closeModal());on(el.lm,()=>{exp=!exp;lSig='';});

  const setBanner=(t,tone='info')=>{if(el.ban&&t){el.ban.textContent=t;el.ban.className=`tone-${tone||'info'}`;}};
  const setAudioMuted=(m)=>{if(el.ba){el.ba.textContent=m?'静音中':'音效开';el.ba.classList.toggle('active',!m);}};
  const isModalOpen=()=>Boolean(el.ov&&!el.ov.classList.contains('hidden'));
  function closeModal(){el.ov?.classList.add('hidden');}
  function showModal(t,b,f){if(!el.ov)return;el.mt.textContent=t;el.mb.innerHTML=b;el.mf.innerHTML=f;el.ov.classList.remove('hidden');}

  function openAnomalyChoice(anom,cb){
    if(!el.ac||!anom)return;aId=anom.id||'anomaly';aCb=cb||h.onChooseAnomaly||null;
    el.atag.textContent=anom.eventTag||(anom.highRisk?'高危抉择事件':'深空异常事件');
    el.atit.textContent=anom.eventTitle||anom.name||'深空异常信号';el.asum.textContent=anom.eventSummary||'';el.ach.innerHTML='';
    (anom.choices||[]).forEach((ch,i)=>{
      const b=document.createElement('button');b.type='button';b.className=`choice-btn accent-${ch.accent||(i?'cyan':'amber')}`;
      b.innerHTML=`<div class="choice-top"><span class="choice-key">[${esc(ch.key||i+1)}]</span><span>${esc(ch.label)}</span></div><div class="choice-hint">${esc(ch.effectHint)}</div>`;
      b.addEventListener('click',()=>aCb?.(i,anom));el.ach.appendChild(b);
    });
    el.ac.classList.remove('hidden');
  }
  function closeAnomalyChoice(){aId=null;aCb=null;el.ac?.classList.add('hidden');}

  function openCodexModal(world,sv,onSel){
    const bodies=world?.bodies||[],cnt=sv?.codexCount??bodies.filter((b)=>b.scanned).length;
    showModal(`《星尘图鉴》 · 已收录 ${cnt} / ${sv?.codexTotal||bodies.length||8}`,`<p class="m-tip">点击星体卡片锁定导航与绕行路线。</p><div class="codex-grid" id="cg"></div>`,`<button class="hud-btn primary" id="m-ok">返回星图</button>`);
    const g=el.mb.querySelector('#cg');
    bodies.forEach((b)=>{
      const c=document.createElement('div');c.className=`codex-card${b.scanned?' scanned':''}`;
      c.innerHTML=`<div class="planet-orb" style="${orb(b.kind)}"></div><div class="codex-info"><div class="codex-head"><span class="codex-name">${esc(b.name)} · <span class="codex-sub">${esc(b.subtitle)}</span></span><span class="codex-state">${b.scanned?'已收录 ✓':'未勘测'}</span></div><div class="codex-lore">${esc(b.lore||b.trait)}</div><div class="codex-perk">${b.scanned?'已激活：':'解锁：'}${esc(b.perk)}</div></div>`;
      c.addEventListener('click',()=>{closeModal();(onSel||h.onSelectTarget)?.(b);});g.appendChild(c);
    });
    on(el.mf.querySelector('#m-ok'),closeModal);
  }

  function openHandbookModal(){
    showModal('《星尘远航 · 勘测航行手册》',`<div class="handbook-grid"><div class="handbook-sec"><h3>1. 燃料航线与补给</h3><ul><li><b>主星采氢圈</b>：驶入晨曦主星黄虚线内低速回油。</li><li><b>矿石炼油 [F]</b>：25 矿石炼油（荧惑裂谷增产 +25%）。</li><li><b>旧港七号</b>：按 <b>Space</b> 优惠以矿换油。</li><li><b>航线对比</b>：穿越危险区显示红线直穿与绿线绕行油耗。</li></ul></div><div class="handbook-sec"><h3>2. 三类深空危险航区</h3><ul><li><b>日冕耀斑</b>：耗油 <b>×1.85</b>，周边伴生高危异常。</li><li><b>深空碎岩带</b>：碎岩阻滞航速，耗油 <b>×1.45</b>。</li><li><b>强引力阱</b>：向心引力牵引，挣脱耗油 <b>×1.55</b>。</li></ul></div><div class="handbook-sec"><h3>3. 高危异常抉择 [1]/[2]</h3><p>靠近异常按 <b>[E]</b> 扫描触发抉择：<b>[1]</b> 打捞矿石燃料救急，或 <b>[2]</b> 解码获取星尘与永久舰体增幅。</p></div><div class="handbook-sec"><h3>4. 近轨特写 [V] 与归航</h3><p>进入近轨圈按 <b>[V]</b> 切入行星地平线视角扫描。集齐 <b>8/8 图鉴</b>后前往「归雁信标」按 <b>Space</b> 归航！</p></div></div>`,`<button class="hud-btn primary" id="hb-ok">明白，继续航行</button>`);
    on(el.mf.querySelector('#hb-ok'),closeModal);
  }

  function openPauseModal(seed){
    showModal('航行已暂停',`<p>当前星域：<b class="mono-cy">SEED #${esc(seed??7)}</b></p><p class="m-tip">可继续当前航行、查阅手册或重新启航。</p>`,`<button class="hud-btn" id="p-hb">手册 [H]</button><button class="hud-btn amber" id="p-re">重新启航</button><button class="hud-btn primary" id="p-go">继续 [Esc]</button>`);
    on(el.mf.querySelector('#p-hb'),openHandbookModal);on(el.mf.querySelector('#p-re'),()=>{closeModal();go('onRestart');});on(el.mf.querySelector('#p-go'),()=>{closeModal();go('onTogglePause','onPause');});
  }

  const sb=(n,l)=>`<div class="stat-box"><div class="stat-num">${esc(n)}</div><div class="stat-lbl">${l}</div></div>`;
  function openVictoryModal(ship,sv,elapsed,score){
    showModal('✦ 跃迁归航成功 · 《星尘图鉴》圆满完成',`<p>「星澜号」与外环「归雁信标」建立满载共振，晨曦星域观测数据已传回母星！</p><div class="summary-stats">${sb(score||0,'综合评分')}${sb(fmt(elapsed),'远航用时')}${sb(Math.round(ship?.stardust||0),'累计星尘')}${sb(`${sv?.codexCount||8} / 8`,'图鉴收录')}${sb(sv?.totalAnomalies||0,'异常抉择')}${sb(sv?.totalOreMined||0,'开采晶矿')}</div>`,`<button class="hud-btn gold" id="w-re">开启新的远航</button>`);
    on(el.mf.querySelector('#w-re'),()=>{closeModal();go('onRestart');});
  }
  function openFailureModal(ship,sv,elapsed){
    showModal('⚠ 推进燃料耗尽 · 飞船失速滞留',`<p>推进剂耗尽且矿石不足以炼油。请留意红线危险区额外油耗，及时绕行、炼油 [F] 或返回主星采氢圈。</p><div class="summary-stats">${sb(`${sv?.codexCount||0} / 8`,'已收录图鉴')}${sb(fmt(elapsed),'航行用时')}${sb(Math.round(ship?.stardust||0),'带回星尘')}</div>`,`<button class="hud-btn amber" id="f-re">重新启航</button>`);
    on(el.mf.querySelector('#f-re'),()=>{closeModal();go('onRestart');});
  }

  function renderLog(sv,ship){
    const logs=Array.isArray(sv?.log)?sv.log:[],tot=logs.length;
    if(el.lp)el.lp.textContent=`图鉴 ${sv?.codexCount||0} / ${sv?.codexTotal||8}`;
    const pk=Array.isArray(ship?.unlockedPerks)?ship.unlockedPerks:[],ps=pk.join('|');
    if(ps!==pSig&&el.ps){pSig=ps;el.ps.classList.toggle('empty',!pk.length);el.ps.innerHTML=pk.slice(0,4).map((p)=>`<span class="perk-chip">✦ ${esc(p)}</span>`).join('')+(pk.length>4?`<span class="perk-chip">+${pk.length-4}</span>`:'');}
    const vis=exp?logs:logs.slice(0,5),sig=`${exp?1:0}:${tot}:${vis.map((l)=>`${l.id||l.title}:${l.timeStr||l.time||''}`).join('|')}`;
    if(sig===lSig)return;lSig=sig;el.ll.classList.toggle('expanded',exp);
    el.ll.innerHTML=vis.map((it,i)=>`<div class="log-card tone-${esc(it.tone||it.kind||'info')}${i?'':' latest'}"><div class="log-card-top"><span class="log-card-title">${esc(it.title)}</span><span class="log-card-time">${esc(it.timeStr||it.time||'00:00')}</span></div><div class="log-card-detail">${esc(it.detail)}</div></div>`).join('');
    el.lm.classList.toggle('hidden',tot<=5);
    if(tot>5)el.lm.textContent=exp?`收起至最新 5 条（共 ${tot} 条）`:`共 ${tot} 条勘测记录 · 显示最新 5 条`;
  }

  function update(st){
    if(!st)return;
    const ship=st.ship||{},sv=st.survey||{},cu=st.closeup||{},fuel=Math.max(0,Math.min(100,Math.round(ship.fuel??100))),ore=Math.max(0,Math.round(ship.ore||0));
    const cc=sv.codexCount??0,ct=sv.codexTotal||8,done=cc>=ct;
    el.vf.textContent=`${fuel}%`;el.vf.className=`chip-val ${fuel<=22?'coral':fuel<=45?'amber':'cyan'}`;
    el.ff.style.width=`${fuel}%`;el.ff.className=`fuel-fill${fuel<=22?' crit':fuel<=45?' warn':''}`;
    el.cf.classList.toggle('fuel-warn',fuel>22&&fuel<=45);el.cf.classList.toggle('fuel-crit',fuel<=22);
    el.vo.textContent=String(ore);el.vs.textContent=String(Math.max(0,Math.round(ship.stardust||0)));
    el.vc.textContent=`${cc}/${ct}`;el.vc.className=`chip-val ${done?'gold':'cyan'}`;el.cc.classList.toggle('codex-done',done);
    el.vt.textContent=`${Math.round(Math.hypot(ship.vx||0,ship.vy||0))} m/s · ${fmt(st.elapsed??st.time??0)}`;
    if(st.banner?.text)setBanner(st.banner.text,st.banner.tone||'info');
    if(st.muted!=null)setAudioMuted(st.muted);
    el.bp.textContent=st.paused?'继续':'暂停';el.bp.classList.toggle('active',Boolean(st.paused));
    const tg=st.selectedTarget||st.nearestInteractable||null,rt=st.routeInfo||null,inCu=Boolean(cu.active&&cu.body);
    const canCu=inCu||Boolean(tg?.closeupRadius&&Math.hypot((tg.x||0)-(ship.x||0),(tg.y||0)-(ship.y||0))<=tg.closeupRadius);
    el.bv.textContent=inCu?'星图 [V]':'近轨 [V]';el.bv.classList.toggle('active',inCu);el.bv.disabled=!canCu;
    el.bDc.textContent=inCu?'返回星图 [V]':'近轨特写 [V]';el.bDc.classList.toggle('active',inCu);el.bDc.disabled=!canCu;
    if(tg){
      el.dt.textContent=tg.name||'未知天体';el.ds.textContent=tg.subtitle||'';
      const d=Math.round(Math.hypot((tg.x||0)-(ship.x||0),(tg.y||0)-(ship.y||0)));
      const[bt,bc]=tg.kind==='beacon'&&done?['共振就绪 · 可跃迁','gold']:rt?.directCrossesHazard?['⚠ 航线经危险区','warn']:tg.scanned?['已收录图鉴 ✓','']:tg.highRisk?['高危高回报','warn']:[inCu?'近轨锁定中':'航线已锁定',''];
      el.db.textContent=bt;el.db.className=bc;
      const pts=[`距 ${d} km`];if(rt?.directFuel!=null)pts.push(rt.hasDetour?`直穿耗油 ${rt.directFuel}% / 绕行 ${rt.detourFuel}%`:`预计耗油 ${rt.directFuel}%`);
      if(tg.oreLeft>0)pts.push(`剩余矿脉 ${Math.round(tg.oreLeft)}`);else if(tg.trait)pts.push(tg.trait);
      el.dm.textContent=pts.join(' · ');
      const[et,ec]=tg.kind==='station'?['船坞换油 [Space]','hud-btn primary']:tg.kind==='beacon'?[done?'跃迁归航 [Space]':'信标待激活',done?'hud-btn gold':'hud-btn']:['采集晶矿 [Space]','hud-btn amber'];
      el.bEx.textContent=et;el.bEx.className=ec;
    }
    el.bRf.disabled=ore<25||fuel>=100;
    if(st.activeAnomalyEvent&&!st.activeAnomalyEvent.resolved){if(aId!==st.activeAnomalyEvent.id)openAnomalyChoice(st.activeAnomalyEvent,h.onChooseAnomaly);}else if(aId)closeAnomalyChoice();
    renderLog(sv,ship);
  }
  return{update,updateHud:update,setBanner,setAudioMuted,openAnomalyChoice,closeAnomalyChoice,openCodexModal,openHandbookModal,openPauseModal,openVictoryModal,openFailureModal,closeModal,isModalOpen};
}
