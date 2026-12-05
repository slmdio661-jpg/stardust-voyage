// Entry point for 《星尘远航 · Stardust Voyage》 v2: loop, HUD, deterministic shots, test hooks.
import { CODEX_TOTAL, generateStarSystem, findCelestialById } from './world.js';
import { updateHazardZones, evaluateHazardEffects, computeRouteComparison } from './hazards.js';
import { updateAnomalies, resolveAnomalyChoice } from './anomalies.js';
import { createSurveyShip, updateSurveyShip, refineOreToFuel } from './ship.js';
import { createSurveyState, addLogEntry, spawnFloatingPopup, applyBodyPerk, findNearestInteractable, triggerDeepScan, triggerExtractOrDock, updateSurveyActions, computeVoyageScore } from './scan.js';
import { createParticleSystem, emitFlareEmbers, seedDeterministicParticles, updateParticles } from './particles.js';
import { createCloseupState, canEnterCloseup, enterCloseupView, exitCloseupView, updateCloseupView } from './closeup.js';
import { createAudioEngine } from './audio.js';
import { createCameraController, updateCameraController, bindGameInputs } from './input.js';
import { renderGameFrame } from './render.js';
import { createHudController } from './ui.js';

const SHOTS = new Set(['cover', 'hazard', 'closeup', 'beacon']);
function parseQuery() {
  const p = new URLSearchParams(window.location.search || ''), s = p.get('seed'), sh = (p.get('shot') || '').trim().toLowerCase();
  return { seed: s !== null && Number.isFinite(+s) ? Math.floor(+s) : 7, shotMode: SHOTS.has(sh) ? sh : null };
}

function seedTrail(s, n, step, curve) {
  let x = s.x - Math.cos(s.angle) * s.radius * 0.9, y = s.y - Math.sin(s.angle) * s.radius * 0.9, d = s.angle + Math.PI;
  s.trail = Array.from({ length: n }, (_, i) => {
    const pt = { x, y, alpha: Math.max(0.08, (1 - i / (n - 1)) * 0.94), power: s.thrustPower || 0.9 };
    d += curve; x += Math.cos(d) * step; y += Math.sin(d) * step; return pt;
  }).reverse();
}

const mkExh = (s, n, cA, cB) => {
  const bx = -Math.cos(s.angle), by = -Math.sin(s.angle);
  return Array.from({ length: n }, (_, i) => {
    const f = (i + 1) / n, sp = Math.sin(i * 2.17) * (5 + f * 14), d = s.radius * 0.95 + f * 115;
    return { x: s.x + bx * d - by * sp, y: s.y + by * d + bx * sp, vx: bx * (35 + (i % 5) * 14), vy: by * (35 + (i % 5) * 14), size: 2.2 + (1 - f) * 3.6, life: 0.45 + (1 - f) * 0.45, maxLife: 0.9, color: i % 3 ? cA : cB, kind: 'thrust' };
  });
};

const mkRing = (cx, cy, n, r0, dr, cA, cB, kind) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + 0.3, r = r0 + (i % 4) * dr;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, size: 2.2 + (i % 3) * 0.9, life: 0.76, maxLife: 1, color: i % 2 ? cB : cA, kind };
});

const pose = (s, x, y, a, bank, pow, spd, fuel, ore, dust) => Object.assign(s, {
  x, y, angle: a, bankAngle: bank, thrustPower: pow, thrusting: pow > 0.1,
  speed: spd, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, fuel, ore, stardust: dust,
});

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d'), audio = createAudioEngine();
  const { seed: initSeed, shotMode: initShot } = parseQuery();
  let viewW = 960, viewH = 720, modal = null, warnCd = 0;

  const st = {
    seed: initSeed, shotMode: initShot, shotFrozen: Boolean(initShot),
    world: null, ship: null, survey: null, camera: null, particles: null, closeup: null,
    selectedTarget: null, hoveredTarget: null, nearestInteractable: null, routeInfo: null, hazardInfo: null,
    activeAnomalyEvent: null, banner: { text: '', tone: 'info', timer: 0 },
    elapsed: 0, time: 0, codexComplete: false, paused: false, muted: false, status: 'playing',
  };

  const banner = (text, tone = 'info', timer = 6.5) => { st.banner = { text, tone, timer }; ui?.setBanner?.(text, tone); };
  const drawHud = () => (ui.update ? ui.update(st) : ui.updateHud?.(st));
  const modalOpen = () => {
    if (typeof ui.isModalOpen !== 'function') return Boolean(modal);
    const open = Boolean(ui.isModalOpen());
    if (!open && modal) { modal = null; if (st.status === 'paused') { st.status = 'playing'; st.paused = false; } }
    return open;
  };
  const canAct = () => st.status === 'playing' && !st.paused && !modalOpen();
  const closeModal = () => { modal = null; ui.closeModal(); if (st.status === 'paused') { st.status = 'playing'; st.paused = false; } };
  const sync = () => {
    const { ship, world, survey, selectedTarget } = st;
    st.codexComplete = survey.beaconReady = survey.codexCount >= CODEX_TOTAL;
    st.nearestInteractable = findNearestInteractable(ship, world, selectedTarget, survey);
    st.routeInfo = selectedTarget ? computeRouteComparison(ship, selectedTarget, world.hazards) : null;
    st.hazardInfo = evaluateHazardEffects(ship, world.hazards, 0.016);
  };
  const markScanned = (id) => {
    const b = findCelestialById(st.world, id);
    if (!b?.codex || b.scanned) return;
    b.scanned = true; b.scanProgress = 1;
    st.survey.scannedIds.add(b.id); st.survey.codexCount = st.survey.scannedIds.size; st.survey.totalScans += 1;
    applyBodyPerk(st.ship, b);
  };
  const seedLogs = (rows) => rows.forEach(([s, t, d, tone]) => addLogEntry(st.survey, s, t, d, tone));

  const onChoice = (idx) => {
    if (!st.activeAnomalyEvent) return { ok: false };
    const r = resolveAnomalyChoice(st.activeAnomalyEvent, idx, st.ship, st.survey, st.elapsed, audio);
    if (r.ok) { st.activeAnomalyEvent = null; ui.closeAnomalyChoice(); banner(`异常抉择：${r.choice.logTitle}（${r.summaryText}）`, 'discovery', 6); sync(); }
    return r;
  };
  const onSelect = (t) => {
    st.selectedTarget = t || null;
    if (t) {
      audio.playSelect();
      const r = computeRouteComparison(st.ship, t, st.world.hazards);
      banner(r.hasDetour ? `航路：「${t.name}」直穿 ${r.directFuel}% · 绕行 ${r.detourFuel}%` : `锁定：${t.name} · ${r.dist} u`, r.hasDetour ? 'warning' : 'info', r.hasDetour ? 6 : 4);
    }
    sync();
  };
  const onScan = () => {
    if (!canAct()) return { ok: false };
    st.shotFrozen = false;
    const r = triggerDeepScan(st.ship, st.world, st.survey, st.closeup.active ? st.closeup.body : st.selectedTarget, st.elapsed, audio, st.particles);
    if (r.message) banner(r.message, r.ok ? 'discovery' : 'warning', 4.5);
    sync(); return r;
  };
  const onExtract = () => {
    if (!canAct()) return { ok: false };
    st.shotFrozen = false;
    const r = triggerExtractOrDock(st.ship, st.world, st.survey, st.closeup.active ? st.closeup.body : st.selectedTarget, st.elapsed, audio, st.particles);
    if (r.message) banner(r.message, r.action === 'beacon_win' ? 'gold' : r.ok ? 'discovery' : 'warning', 5);
    if (r.action === 'beacon_win') {
      if (st.closeup.active) exitCloseupView(st.closeup);
      st.status = 'victory'; st.paused = true; modal = 'victory';
      ui.openVictoryModal(st.ship, st.survey, st.elapsed, computeVoyageScore(st.ship, st.survey, st.elapsed));
    }
    sync(); return r;
  };
  const onRefine = () => {
    if (!canAct()) return { ok: false };
    st.shotFrozen = false;
    const dk = findCelestialById(st.world, 'oldport7');
    const atDk = Boolean(dk && Math.hypot(dk.x - st.ship.x, dk.y - st.ship.y) <= dk.mineRadius);
    const r = refineOreToFuel(st.ship, atDk);
    if (r.ok) {
      addLogEntry(st.survey, st.elapsed, atDk ? '船坞炼油' : '舰载炼油', `-${r.oreCost} 矿石 → +${r.fuelGain}% 燃料`, 'mine');
      spawnFloatingPopup(st.survey, st.ship.x, st.ship.y - 34, `+${r.fuelGain}% 燃料`, '#6ef5e4');
      audio.playMine(); banner(`炼油：+${r.fuelGain}% 燃料`, 'discovery', 4);
    } else {
      banner(r.reason === 'full' ? '燃料已满' : `矿石不足（需 ${r.oreCost}）`, r.reason === 'full' ? 'info' : 'warning', 3.5);
      if (r.reason !== 'full') audio.playWarning();
    }
    sync(); return r;
  };
  const onCloseup = () => {
    if (!canAct()) return { active: false, bodyId: null };
    st.shotFrozen = false;
    if (st.closeup.active) { exitCloseupView(st.closeup); audio.playViewSwitch(); banner('返回星图', 'info', 3); sync(); return { active: false, bodyId: null }; }
    let c = st.selectedTarget;
    if (!canEnterCloseup(st.ship, c)) { const n = findNearestInteractable(st.ship, st.world, null, st.survey); if (n && canEnterCloseup(st.ship, n.target)) c = n.target; }
    if (!canEnterCloseup(st.ship, c)) { banner('请先飞近天体再按 [V] 进近轨', 'warning', 4); return { active: false, bodyId: null }; }
    const dx = st.ship.x - c.x, dy = st.ship.y - c.y, d = Math.hypot(dx, dy) || 1, lim = Math.max((c.radius || 50) + 46, (c.mineRadius || 160) * 0.88);
    if (d > lim) { st.ship.x = c.x + (dx / d) * lim; st.ship.y = c.y + (dy / d) * lim; }
    st.ship.vx *= 0.25; st.ship.vy *= 0.25;
    enterCloseupView(st.closeup, c, st.ship); st.selectedTarget = c; audio.playViewSwitch();
    banner(`近轨：${c.name}（${c.subtitle}）· [E] 扫描 / [V] 返回`, 'closeup', 5);
    sync(); return { active: true, bodyId: c.id };
  };
  const onCenter = () => { if (st.closeup.active) exitCloseupView(st.closeup); Object.assign(st.camera, { followShip: true, x: st.ship.x, y: st.ship.y, targetZoom: 0.88 }); audio.playSelect(); };
  const onCodex = () => {
    if (modalOpen() && modal === 'codex') return closeModal();
    if (st.status !== 'playing' && st.status !== 'paused') return;
    modal = 'codex';
    ui.openCodexModal(st.world, st.survey, (b) => { closeModal(); if (!b) return; if (st.closeup.active) exitCloseupView(st.closeup); onSelect(b); Object.assign(st.camera, { followShip: false, x: b.x, y: b.y, targetZoom: 0.92 }); });
  };
  const onHandbook = () => { if (modalOpen() && modal === 'handbook') return closeModal(); if (st.status === 'playing' || st.status === 'paused') { modal = 'handbook'; ui.openHandbookModal(); } };
  const onPause = () => {
    if (st.status === 'victory' || st.status === 'failed') return;
    if (modalOpen() && modal === 'pause') return closeModal();
    st.paused = true; st.status = 'paused'; modal = 'pause'; audio.setThrustLevel(0); ui.openPauseModal(st.seed);
  };
  const onMute = () => { st.muted = !st.muted; audio.setMuted(st.muted); ui.setAudioMuted?.(st.muted); sync(); };
  const onEscape = () => (modalOpen() ? closeModal() : st.closeup.active ? onCloseup() : onPause());

  function applyShot(mode) {
    const { world, ship, survey, camera, particles } = st;
    const setCam = (x, y, z, f = false) => Object.assign(camera, { x, y, zoom: z, targetZoom: z, followShip: f });
    st.time = 6.4; st.shotFrozen = true; survey.log = [];

    if (mode === 'cover') {
      const ch = findCelestialById(world, 'canghuan');
      ['bailu', 'chisha', 'suixing', 'oldport7'].forEach(markScanned);
      pose(ship, ch.x + 195, ch.y + 72, -2.18, -0.45, 1, 214, 78, 165, 490);
      st.elapsed = 214; st.selectedTarget = ch; ch.scanProgress = 0.78;
      setCam(ch.x + 88, ch.y + 18, 1.48);
      survey.activeScan = { target: ch, progress: 0.78, duration: 1.45, x: ch.x, y: ch.y };
      survey.scanWaves = [{ x: ch.x, y: ch.y, radius: 138, maxRadius: 295, alpha: 0.56, color: '#5ff5e0' }, { x: ch.x, y: ch.y, radius: 215, maxRadius: 295, alpha: 0.28, color: '#86f9ec' }];
      seedTrail(ship, 26, 7.5, -0.028);
      seedDeterministicParticles(particles, [...mkExh(ship, 22, '#6df4ff', '#ffd074'), ...mkRing(ch.x, ch.y, 16, ch.radius + 18, 14, '#5ff5e0', '#ffdf92', 'scan')]);
      seedLogs([[42, '录入：白露 1/8', '耗油 -10%', 'discovery'], [78, '录入：赤砂 2/8', '矿产 +20%', 'mine'], [125, '录入：碎星带 3/8', '采矿 +25%', 'mine'], [169, '录入：旧港七号 4/8', '船坞换油', 'discovery'], [214, '扫描：苍环 78%', '翡翠风暴与三重冰环', 'discovery']]);
      banner('近距掠过带环巨星「苍环」· 深度扫描翡翠风暴与三重冰环', 'discovery', 999);
    } else if (mode === 'hazard') {
      const yh = findCelestialById(world, 'yinghuo'), dr = findCelestialById(world, 'anomaly_derelict'), fl = world.hazards.find((h) => h.id === 'flare_corona');
      ['bailu', 'chisha', 'suixing', 'canghuan', 'oldport7'].forEach(markScanned);
      pose(ship, 745, 1915, 2.38, 0.35, 0.9, 196, 31, 120, 540);
      ship.heatLevel = 0.44; st.elapsed = 308; st.selectedTarget = yh; st.activeAnomalyEvent = dr; survey.pendingAnomalyEvent = dr;
      if (fl) fl.flareIntensity = 0.92;
      setCam(485, 2232, 0.78);
      seedTrail(ship, 24, 8.2, 0.025);
      seedDeterministicParticles(particles, [...mkExh(ship, 18, '#7af5ff', '#ffbb5c'), ...(fl ? mkRing(fl.x, fl.y, 20, 48, 36, '#ff7d3b', '#ffd166', 'ember') : [])]);
      const rt = computeRouteComparison(ship, yh, world.hazards);
      seedLogs([[134, '录入：苍环 4/8', '气层采氢补燃', 'discovery'], [182, '录入：旧港七号 5/8', '船坞重启', 'discovery'], [259, '警报：日冕耀斑带', '耗油 ×1.85', 'hazard'], [286, '航路：荧惑裂谷', `直穿 ${rt.directFuel}% · 绕行 ${rt.detourFuel}%`, 'hazard'], [308, '异常：旧哨三号残骸', '耀斑边缘待抉择', 'anomaly']]);
      ui.openAnomalyChoice(dr, onChoice);
      banner('高危航段警告：日冕耀斑耗油×1.85 · 废弃勘测站抉择待命', 'warning', 999);
    } else if (mode === 'closeup') {
      const bl = findCelestialById(world, 'bailu');
      ['chisha', 'suixing', 'canghuan', 'oldport7', 'canglan', 'yinghuo'].forEach(markScanned);
      pose(ship, bl.x + 115, bl.y - 68, 2.86, -0.18, 0.56, 112, 64, 225, 690);
      st.elapsed = 376; st.selectedTarget = bl; bl.scanProgress = 0.86;
      setCam(bl.x, bl.y, 1.05, true);
      Object.assign(st.closeup, { active: true, body: bl, altitudeKm: 42, orbitPhase: 0.6, scanSweep: 0.68 });
      survey.activeScan = { target: bl, progress: 0.86, duration: 1.5, x: bl.x, y: bl.y };
      seedLogs([[222, '打捞：旧哨三号', '+65 矿石 · +18% 燃料', 'anomaly'], [268, '录入：沧澜 5/8', '扫描半径 +22%', 'discovery'], [319, '录入：荧惑裂谷 6/8', '矿石炼油 +25%', 'discovery'], [354, '近轨：霜原「白露」', '轨高 42 km · 极光', 'discovery'], [376, '地表扫描：白露 86%', '锁定液态甲烷湖', 'discovery']]);
      banner('近轨地表特写：霜原行星「白露」· 极光磁暴与液态甲烷湖扫描 86%', 'closeup', 999);
    } else if (mode === 'beacon') {
      const yl = findCelestialById(world, 'youlan'), bc = world.beacon;
      world.bodies.forEach((b) => markScanned(b.id));
      survey.beaconReady = true; st.elapsed = 492; st.selectedTarget = bc;
      pose(ship, bc.x - 245, bc.y - 36, Math.atan2(36, 245), -0.22, 0.92, 268, 42, 310, 1180);
      setCam(Math.round((yl.x + bc.x) * 0.5 + 15), Math.round((yl.y + bc.y) * 0.5 - 10), 0.72);
      survey.scanWaves = [{ x: bc.x, y: bc.y, radius: 148, maxRadius: 345, alpha: 0.68, color: '#ffd978' }, { x: bc.x, y: bc.y, radius: 248, maxRadius: 345, alpha: 0.34, color: '#5ff4e6' }];
      seedTrail(ship, 30, 8.6, 0.018);
      seedDeterministicParticles(particles, [...mkExh(ship, 24, '#6cf6ff', '#ffd978'), ...mkRing(bc.x, bc.y, 18, 82, 26, '#ffd978', '#66f7eb', 'scan')]);
      seedLogs([[378, '录入：白露 7/8', '仅余外环脉冲核', 'discovery'], [415, '拓印：古星方碑', '+175 星尘 · 节油', 'anomaly'], [454, '录入：幽蓝脉冲核 8/8', '极速 +14%', 'discovery'], [455, '《星尘图鉴》8/8 集齐', '归雁信标共振点亮', 'beacon'], [492, '接近：归雁信标', '按 SPACE 跃迁归航', 'beacon']]);
      banner('《星尘图鉴》8/8 全部集齐 · 归雁信标共振就绪 · 按 SPACE 跃迁归航', 'gold', 999);
    }
    sync();
  }

  function initSession(seed, shotMode = null) {
    const prevCam = st.camera;
    Object.assign(st, {
      seed, shotMode, shotFrozen: Boolean(shotMode), world: generateStarSystem(seed), ship: createSurveyShip(),
      survey: createSurveyState(), particles: createParticleSystem(), closeup: createCloseupState(),
      hoveredTarget: null, activeAnomalyEvent: null, elapsed: 0, time: 0, paused: false, status: 'playing',
    });
    const cam = createCameraController(st.ship.x, st.ship.y, 0.88);
    st.camera = prevCam ? Object.assign(prevCam, cam) : cam;
    st.selectedTarget = findCelestialById(st.world, 'bailu');
    modal = null; warnCd = 0; ui.closeModal(); ui.closeAnomalyChoice();
    if (shotMode) applyShot(shotMode);
    else {
      seedLogs([[0, '航路：先赴「白露」', '点天体比耗油，近距 [V] 进近轨', 'info'], [0, '起航：星澜号勘测舰', '集齐 8/8 图鉴激活「归雁信标」', 'system']]);
      banner('星澜号启航 · WASD 推进 · [E] 扫描 · [V] 近轨 · [H] 手册', 'info', 8);
      sync();
    }
    renderGameFrame(ctx, viewW, viewH, st); drawHud();
  }

  const ui = createHudController({
    onScan, onMineOrDock: onExtract, onExtractOrDock: onExtract, onRefine, onToggleCloseup: onCloseup,
    onCenterCamera: onCenter, onCenter, onOpenCodex: onCodex, onOpenHandbook: onHandbook,
    onToggleMute: onMute, onToggleAudio: onMute, onTogglePause: onPause, onPause,
    onRestart: () => initSession(st.seed, null), onSelectTarget: onSelect, onChooseAnomaly: onChoice, onCloseModal: closeModal,
  });

  const resize = () => {
    const r = (canvas.parentElement || document.body).getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = Math.max(320, Math.floor(r.width || window.innerWidth)); viewH = Math.max(240, Math.floor(r.height || window.innerHeight));
    canvas.width = Math.round(viewW * dpr); canvas.height = Math.round(viewH * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  window.addEventListener('resize', resize); resize();
  initSession(initSeed, initShot);

  const inputs = bindGameInputs(canvas, st.camera, () => st.world, () => Boolean(st.closeup?.active), {
    onUserGesture: () => audio.unlock(), onScan, onExtractOrDock: onExtract, onRefine, onToggleCloseup: onCloseup,
    onToggleCodex: onCodex, onToggleHandbook: onHandbook, onCenterCamera: onCenter, onTogglePause: onPause,
    onChoiceKey: (i) => { if (st.activeAnomalyEvent) onChoice(i); }, onEscape, onSelectTarget: onSelect,
    onHoverTarget: (h) => { st.hoveredTarget = h; },
  });

  window.__STARDUST_V2__ = {
    getState: () => {
      const { ship, survey, closeup } = st;
      return {
        seed: st.seed, shotMode: st.shotMode, status: st.status, paused: st.paused, elapsed: +st.elapsed.toFixed(2),
        codexCount: survey.codexCount, codexTotal: CODEX_TOTAL, totalAnomalies: survey.totalAnomalies,
        beaconReady: survey.beaconReady, beaconActivated: survey.beaconActivated,
        ship: { x: Math.round(ship.x), y: Math.round(ship.y), speed: Math.round(ship.speed), fuel: +ship.fuel.toFixed(1), ore: ship.ore, stardust: ship.stardust, inHazard: ship.inHazard?.id || null, unlockedPerks: [...ship.unlockedPerks] },
        closeup: { active: Boolean(closeup.active), bodyId: closeup.body?.id || null, altitudeKm: closeup.altitudeKm || 0 },
        selectedTargetId: st.selectedTarget?.id || null, activeAnomalyId: st.activeAnomalyEvent?.id || null,
        logCount: survey.log.length, logTitles: survey.log.slice(0, 6).map((e) => e.title), modalOpen: modalOpen(),
      };
    },
    teleportNear(id) {
      const t = findCelestialById(st.world, id);
      if (!t) return { ok: false, id };
      st.shotFrozen = false;
      const off = Math.max((t.radius || 32) + 52, 86);
      Object.assign(st.ship, { x: t.x - off, y: t.y + 18, vx: 0, vy: 0, speed: 0, angle: Math.atan2(-18, off) });
      st.selectedTarget = t; Object.assign(st.camera, { followShip: true, x: st.ship.x, y: st.ship.y });
      sync(); drawHud(); return { ok: true, id: t.id, x: st.ship.x, y: st.ship.y };
    },
    triggerScan: onScan, triggerMineOrDock: onExtract, triggerRefine: onRefine, toggleCloseup: onCloseup,
    chooseAnomaly: onChoice, openHandbook: onHandbook, openCodex: onCodex, closeModal,
    restart: (s) => { initSession(s ?? st.seed, null); return window.__STARDUST_V2__.getState(); },
  };

  let lastTs = 0;
  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    const fl = inputs.getFlightInput();
    if (st.shotFrozen && (fl.forward || fl.backward || fl.left || fl.right || fl.brake)) st.shotFrozen = false;
    if (canAct() && !st.shotFrozen) {
      const { world, ship, survey, camera, particles, closeup } = st;
      st.time += dt; st.elapsed += dt; if (warnCd > 0) warnCd -= dt;
      updateHazardZones(world.hazards, dt, st.time); updateAnomalies(world.anomalies, dt);
      for (const h of world.hazards) if (h.kind === 'solar_flare') emitFlareEmbers(particles, h, dt);
      if (closeup.active) {
        updateCloseupView(closeup, dt, survey); ship.thrusting = false; ship.thrustPower *= 0.88; audio.setThrustLevel(0);
      } else {
        const step = updateSurveyShip(ship, world, fl, dt, particles);
        audio.setThrustLevel(ship.thrusting ? ship.thrustPower : 0);
        if (step.hazardInfo.inHazard && warnCd <= 0) { warnCd = 3.2; audio.playWarning(); banner(`进入${step.hazardInfo.inHazard.name}（${step.hazardInfo.warningText}）`, 'warning', 3.6); }
        if (step.stranded) { st.status = 'failed'; st.paused = true; modal = 'failure'; audio.setThrustLevel(0); audio.playWarning(); addLogEntry(survey, st.elapsed, '燃料耗尽：搁浅', '勘测中止', 'hazard'); ui.openFailureModal(ship, survey, st.elapsed); }
      }
      const sv = updateSurveyActions(ship, world, survey, dt, st.elapsed, audio, particles);
      if (sv.triggeredAnomaly) { st.activeAnomalyEvent = sv.triggeredAnomaly; ui.openAnomalyChoice(sv.triggeredAnomaly, onChoice); banner(`异常抉择：${sv.triggeredAnomaly.eventTitle} · [1]/[2]`, 'warning', 8); }
      else if (sv.completedBody) { const b = sv.completedBody, done = survey.codexCount >= CODEX_TOTAL; banner(done ? '《星尘图鉴》8/8 集齐！前往「归雁信标」按 [Space] 归航' : `图鉴录入：${b.name}（${survey.codexCount}/8）· ${b.perk}`, done ? 'gold' : 'discovery', 7); }
      updateParticles(particles, dt); updateCameraController(camera, ship, dt, survey.cameraShake);
      if (st.banner.timer > 0) st.banner.timer = Math.max(0, st.banner.timer - dt);
      sync();
    }
    renderGameFrame(ctx, viewW, viewH, st); drawHud();
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
else bootstrap();
