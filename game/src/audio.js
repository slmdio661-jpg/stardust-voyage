// Pure WebAudio synthesizer for Stardust Voyage v2 (zero external assets).
export function createAudioEngine(){
  let ctx=null,muted=false,tG=null,tO=null,tF=null,tL=0;
  const ensure=(raw)=>{if(!raw&&muted)return null;const AC=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);if(!AC)return null;if(!ctx)try{ctx=new AC();}catch{return null;}if(ctx.state==='suspended')ctx.resume().catch(()=>{});return ctx.state==='running'?ctx:null;};
  const tone=(f0,f1,d,ty,g,dl=0)=>{const ac=ensure();if(!ac)return;const t0=ac.currentTime+dl,o=ac.createOscillator(),gn=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f0,t0);if(f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t0+d);gn.gain.setValueAtTime(1e-4,t0);gn.gain.linearRampToValueAtTime(g,t0+Math.min(.02,d*.25));gn.gain.exponentialRampToValueAtTime(1e-4,t0+d);o.connect(gn);gn.connect(ac.destination);o.start(t0);o.stop(t0+d+.02);};
  const setThrustLevel=(lv)=>{
    tL=Math.max(0,Math.min(1,Number(lv)||0));
    if(muted||!ctx||ctx.state!=='running'){if(tG&&ctx)tG.gain.setTargetAtTime(1e-4,ctx.currentTime,.06);return;}
    if(!tO){tO=ctx.createOscillator();tF=ctx.createBiquadFilter();tG=ctx.createGain();tO.type='sawtooth';tO.frequency.value=54;tF.type='lowpass';tF.frequency.value=180;tF.Q.value=2.2;tG.gain.value=1e-4;tO.connect(tF);tF.connect(tG);tG.connect(ctx.destination);tO.start();}
    const t=ctx.currentTime;tG.gain.setTargetAtTime(tL>.02?.014+tL*.032:1e-4,t,.08);tO.frequency.setTargetAtTime(48+tL*38,t,.08);tF.frequency.setTargetAtTime(140+tL*260,t,.08);
  };
  const setMuted=(v)=>{muted=Boolean(v);if(muted&&tG&&ctx)tG.gain.setTargetAtTime(1e-4,ctx.currentTime,.04);else if(!muted)setThrustLevel(tL);};
  return{
    unlock:()=>ensure(true),setMuted,isMuted:()=>muted,toggleMute:()=>{setMuted(!muted);return muted;},setThrustLevel,
    playSelect:()=>{tone(520,740,.09,'triangle',.045);tone(780,920,.06,'sine',.025,.03);},
    playScanStart:()=>{tone(320,640,.22,'sine',.05);tone(640,960,.24,'triangle',.035,.09);},
    playDiscovery:()=>[440,554.4,659.3,880].forEach((n,i)=>{tone(n,n*1.005,.34,'triangle',.055,i*.075);tone(n*2,n*2,.22,'sine',.02,i*.075+.02);}),
    playMine:()=>{tone(220,145,.14,'sawtooth',.04);tone(620,860,.12,'triangle',.035,.05);tone(920,1180,.14,'sine',.03,.11);},
    playWarning:()=>{tone(260,210,.14,'sawtooth',.045);tone(260,195,.16,'sawtooth',.045,.18);},
    playChoice:()=>{tone(392,523.3,.14,'triangle',.05);tone(587.3,784,.22,'sine',.05,.09);},
    playViewSwitch:()=>{tone(280,620,.18,'sine',.045);tone(620,420,.16,'triangle',.03,.08);},
    playBeaconWin:()=>[261.6,329.6,392,523.3,659.3,784,1046.5].forEach((n,i)=>{tone(n,n*1.01,.65,'triangle',.055,i*.085);tone(n*.5,n*.5,.7,'sine',.03,i*.085);}),
  };
}
