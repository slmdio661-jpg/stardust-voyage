/**
 * 《星尘远航 · Stardust Voyage》 v3 — Application Bootstrap, Simulation Loop & Deterministic Shot Staging
 *
 * Connects the deterministic star system, vessel physics, hazard/anomaly interactions,
 * deep-space scanning, close-orbit planetary vista, Stardust Codex archive, Victory Settlement
 * experience, WebAudio synthesizer, and interactive test hooks.
 */

import {
  CODEX_TOTAL,
  generateStarSystem,
  findCelestialById,
  worldUnitsToKm,
  normalizeSeed,
} from './world.js';
import { updateHazardZones, evaluateHazardEffects, computeRouteComparison } from './hazards.js';
import { updateAnomalies, resolveAnomalyChoice } from './anomalies.js';
import { createSurveyShip, updateSurveyShip, refineOreToFuel } from './ship.js';
import {
  createSurveyState,
  addLogEntry,
  spawnFloatingPopup,
  applyBodyPerk,
  findNearestInteractable,
  triggerDeepScan,
  triggerExtractOrDock,
  updateSurveyActions,
  computeNextObjective,
  computeVoyageScore,
} from './scan.js';
import {
  createParticleSystem,
  emitFlareEmbers,
  seedDeterministicParticles,
  updateParticles,
} from './particles.js';
import {
  createCloseupState,
  canEnterCloseup,
  enterCloseupView,
  exitCloseupView,
  updateCloseupView,
} from './closeup.js';
import { createAudioEngine } from './audio.js';
import {
  createCameraController,
  updateCameraController,
  bindGameInputs,
} from './input.js';
import { renderGameFrame } from './render.js';
import { createHudController } from './ui.js';

const SUPPORTED_SHOTS = new Set(['cover', 'hazard', 'codex', 'victory', 'beacon', 'closeup']);

function readLaunchQuery() {
  const params = new URLSearchParams(window.location.search || '');
  const rawSeed = params.get('seed');
  const rawShot = (params.get('shot') || '').trim().toLowerCase();
  const parsedSeed = normalizeSeed(rawSeed);
  const normalizedShot = rawShot === 'beacon' ? 'victory' : rawShot;
  return {
    seed: parsedSeed,
    shotMode: SUPPORTED_SHOTS.has(normalizedShot) ? normalizedShot : null,
  };
}

function buildCurvedShipTrail(ship, pointCount, stepDist, turnDelta) {
  const trail = [];
  let cursorX = ship.x - Math.cos(ship.angle) * (ship.radius || 26) * 0.95;
  let cursorY = ship.y - Math.sin(ship.angle) * (ship.radius || 26) * 0.95;
  let backHeading = ship.angle + Math.PI;

  for (let i = 0; i < pointCount; i++) {
    const frac = i / Math.max(1, pointCount - 1);
    trail.push({
      x: cursorX,
      y: cursorY,
      alpha: Math.max(0.08, (1 - frac) * 0.95),
      power: ship.thrustPower || 0.95,
    });
    backHeading += turnDelta;
    cursorX += Math.cos(backHeading) * stepDist;
    cursorY += Math.sin(backHeading) * stepDist;
  }

  ship.trail = trail.reverse();
}

function buildExhaustParticles(ship, count, primaryColor, sparkColor) {
  const backX = -Math.cos(ship.angle);
  const backY = -Math.sin(ship.angle);
  const specs = [];

  for (let i = 0; i < count; i++) {
    const frac = (i + 1) / count;
    const lateral = Math.sin(i * 2.31) * (7 + frac * 18);
    const dist = (ship.radius || 26) * 1.15 + frac * 145;
    specs.push({
      x: ship.x + backX * dist - backY * lateral,
      y: ship.y + backY * dist + backX * lateral,
      vx: backX * (42 + (i % 5) * 16),
      vy: backY * (42 + (i % 5) * 16),
      size: 2.6 + (1 - frac) * 4.2,
      life: 0.48 + (1 - frac) * 0.45,
      maxLife: 0.95,
      color: i % 3 === 0 ? sparkColor : primaryColor,
      kind: i % 3 === 0 ? 'spark' : 'plasma',
    });
  }

  return specs;
}

function buildRingParticles(cx, cy, count, baseRadius, radialStep, colorA, colorB, kind) {
  const specs = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.28;
    const radius = baseRadius + (i % 4) * radialStep;
    specs.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      vx: Math.cos(angle) * 20,
      vy: Math.sin(angle) * 20,
      size: 2.4 + (i % 3) * 1.1,
      life: 0.78,
      maxLife: 1.0,
      color: i % 2 === 0 ? colorA : colorB,
      kind,
    });
  }
  return specs;
}

function poseVessel(ship, cfg) {
  ship.x = cfg.x;
  ship.y = cfg.y;
  ship.angle = cfg.angle;
  ship.bankAngle = cfg.bank ?? 0;
  ship.thrustPower = cfg.power ?? 0.9;
  ship.thrusting = (cfg.power ?? 0.9) > 0.1;
  ship.speed = cfg.speed ?? 180;
  ship.vx = Math.cos(cfg.angle) * ship.speed;
  ship.vy = Math.sin(cfg.angle) * ship.speed;
  ship.fuel = cfg.fuel ?? 75;
  ship.ore = cfg.ore ?? 120;
  ship.stardust = cfg.stardust ?? 420;
  ship.distanceTraveled = cfg.distance ?? 4800;
  ship.heatLevel = cfg.heat ?? 0;
}

function bootstrapGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const audio = createAudioEngine();
  const { seed: initialSeed, shotMode: initialShot } = readLaunchQuery();

  let viewportW = 972;
  let viewportH = 746;
  let activeModal = null;
  let hazardWarnCooldown = 0;

  const state = {
    seed: initialSeed,
    shotMode: initialShot,
    shotFrozen: Boolean(initialShot),
    world: null,
    ship: null,
    survey: null,
    camera: null,
    particles: null,
    closeup: null,
    selectedTarget: null,
    hoveredTarget: null,
    nearestInteractable: null,
    routeInfo: null,
    hazardInfo: null,
    nextObjective: null,
    activeAnomalyEvent: null,
    banner: { text: '', tone: 'info', timer: 0 },
    victoryStage: false,
    hideRadar: false,
    elapsed: 0,
    time: 0,
    codexComplete: false,
    paused: false,
    muted: false,
    status: 'playing',
  };

  function showBanner(text, tone = 'info', duration = 6.5) {
    state.banner = { text, tone, timer: duration };
    hud.setBanner(text, tone);
  }

  function isAnyModalBlocking() {
    const open = hud.isModalOpen();
    if (!open && activeModal) {
      activeModal = null;
      if (state.status === 'paused') {
        state.status = 'playing';
        state.paused = false;
      }
    }
    return open;
  }

  function canPlayerAct() {
    return state.status === 'playing' && !state.paused && !isAnyModalBlocking();
  }

  function syncDerivedState() {
    const { ship, world, survey, selectedTarget } = state;
    if (!ship || !world || !survey) return;

    survey.beaconReady = survey.codexCount >= CODEX_TOTAL;
    state.codexComplete = survey.beaconReady;
    state.nearestInteractable = findNearestInteractable(ship, world, selectedTarget, survey);
    state.routeInfo = selectedTarget
      ? computeRouteComparison(ship, selectedTarget, world.hazards)
      : null;
    state.hazardInfo = evaluateHazardEffects(ship, world.hazards, 0.016);
    if (!state.shotFrozen) {
      ship.inHazard = state.hazardInfo?.inHazard || null;
    } else if (state.hazardInfo?.inHazard) {
      ship.inHazard = state.hazardInfo.inHazard;
    }
    state.nextObjective = computeNextObjective(ship, world, survey, selectedTarget);
    state.hideRadar = Boolean(hud.isCodexOpen() || hud.isVictoryOpen() || state.victoryStage);
  }

  function refreshHud() {
    hud.update(state);
  }

  function closeActiveModal() {
    activeModal = null;
    hud.closeModal();
    if (state.status === 'paused') {
      state.status = 'playing';
      state.paused = false;
    }
    syncDerivedState();
    refreshHud();
  }

  function markBodyCatalogued(bodyId) {
    const body = findCelestialById(state.world, bodyId);
    if (!body || !body.codex || body.scanned) return;
    body.scanned = true;
    body.scanProgress = 1;
    state.survey.scannedIds.add(body.id);
    state.survey.codexCount = state.survey.scannedIds.size;
    state.survey.totalScans += 1;
    applyBodyPerk(state.ship, body);
  }

  function populateLogRows(rows) {
    for (const [sec, title, detail, tone] of rows) {
      addLogEntry(state.survey, sec, title, detail, tone);
    }
  }

  function handleAnomalyChoice(choiceIdx) {
    if (!state.activeAnomalyEvent) return { ok: false };
    const result = resolveAnomalyChoice(
      state.activeAnomalyEvent,
      choiceIdx,
      state.ship,
      state.survey,
      state.elapsed,
      audio,
    );
    if (result.ok) {
      state.activeAnomalyEvent = null;
      hud.closeAnomalyChoice();
      showBanner(`异常抉择：${result.choice.logTitle}（${result.summaryText}）`, 'discovery', 6);
      syncDerivedState();
      refreshHud();
    }
    return result;
  }

  function handleSelectTarget(target) {
    state.selectedTarget = target || null;
    if (target) {
      audio.playSelect();
      const route = computeRouteComparison(state.ship, target, state.world.hazards);
      if (route.hasDetour) {
        showBanner(
          `航路对比：「${target.name}」直穿耗油 ${route.directFuel}% · 安全绕行 ${route.detourFuel}%`,
          'warning',
          6,
        );
      } else {
        const km = worldUnitsToKm(route.dist);
        showBanner(`锁定目标：${target.name}（距 ${km} km）`, 'info', 4);
      }
    }
    syncDerivedState();
    refreshHud();
  }

  function handleDeepScan() {
    if (!canPlayerAct()) return { ok: false };
    state.shotFrozen = false;
    const focus = state.closeup.active ? state.closeup.body : state.selectedTarget;
    const result = triggerDeepScan(
      state.ship,
      state.world,
      state.survey,
      focus,
      state.elapsed,
      audio,
      state.particles,
    );
    if (result.message) {
      showBanner(result.message, result.ok ? 'discovery' : 'warning', 4.5);
    }
    syncDerivedState();
    refreshHud();
    return result;
  }

  function stageVictoryPanorama(beacon, shipOverrides = {}) {
    if (!beacon) return;
    poseVessel(state.ship, {
      x: beacon.x - 224,
      y: beacon.y + 12,
      angle: -0.05,
      bank: -0.14,
      power: 0.96,
      speed: shipOverrides.speed ?? Math.max(185, Math.round(state.ship.speed || 220)),
      fuel: shipOverrides.fuel ?? state.ship.fuel,
      ore: shipOverrides.ore ?? state.ship.ore,
      stardust: shipOverrides.stardust ?? state.ship.stardust,
      distance: shipOverrides.distance ?? Math.max(state.ship.distanceTraveled || 0, 1200),
    });
    buildCurvedShipTrail(state.ship, 30, 8.8, 0.015);
    // Keep the blazing beacon & ship centered in the open upper panorama while pushing the offscreen pulsar jet cleanly out of view
    Object.assign(state.camera, {
      followShip: false,
      x: beacon.x - 62,
      y: beacon.y + 220,
      zoom: 1.0,
      targetZoom: 1.0,
    });
    state.survey.scanWaves = [
      { x: beacon.x, y: beacon.y, radius: 132, maxRadius: 340, alpha: 0.72, color: '#ffd978' },
      { x: beacon.x, y: beacon.y, radius: 214, maxRadius: 340, alpha: 0.42, color: '#62f8ec' },
    ];
    seedDeterministicParticles(state.particles, [
      ...buildExhaustParticles(state.ship, 24, '#6cf6ff', '#ffd978'),
      ...buildRingParticles(beacon.x, beacon.y, 28, 76, 26, '#ffd978', '#68f8ec', 'beacon'),
    ]);
  }

  function enterVictoryShowcase() {
    if (state.closeup.active) {
      exitCloseupView(state.closeup);
    }
    const beacon = state.world.beacon;
    state.status = 'victory';
    state.paused = true;
    state.victoryStage = true;
    state.hideRadar = true;
    state.selectedTarget = beacon || state.selectedTarget;
    activeModal = 'victory';
    audio.setThrustLevel(0);

    stageVictoryPanorama(beacon);

    const voyageScore = computeVoyageScore(state.ship, state.survey, state.elapsed);
    hud.openVictoryPanel(state, voyageScore);
    syncDerivedState();
    refreshHud();
  }

  function handleExtractOrDock() {
    if (!canPlayerAct()) return { ok: false };
    state.shotFrozen = false;
    const focus = state.closeup.active ? state.closeup.body : state.selectedTarget;
    const result = triggerExtractOrDock(
      state.ship,
      state.world,
      state.survey,
      focus,
      state.elapsed,
      audio,
      state.particles,
    );
    if (result.message) {
      const tone = result.action === 'beacon_win' ? 'gold' : result.ok ? 'discovery' : 'warning';
      showBanner(result.message, tone, 5);
    }
    if (result.action === 'beacon_win') {
      enterVictoryShowcase();
      return result;
    }
    syncDerivedState();
    refreshHud();
    return result;
  }

  function handleOreRefine() {
    if (!canPlayerAct()) return { ok: false };
    state.shotFrozen = false;
    const oldport = findCelestialById(state.world, 'oldport7');
    const nearDock = Boolean(
      oldport && Math.hypot(oldport.x - state.ship.x, oldport.y - state.ship.y) <= oldport.mineRadius,
    );
    const result = refineOreToFuel(state.ship, nearDock);
    if (result.ok) {
      addLogEntry(
        state.survey,
        state.elapsed,
        nearDock ? '船坞精炼补燃' : '舰载矿石炼油',
        `-${result.oreCost} 矿石 → +${result.fuelGain}% 燃料`,
        'mine',
      );
      spawnFloatingPopup(state.survey, state.ship.x, state.ship.y - 38, `+${result.fuelGain}% 燃料`, '#6ef5e4');
      audio.playMine();
      showBanner(`炼油完成：+${result.fuelGain}% 燃料`, 'discovery', 4);
    } else {
      const msg = result.reason === 'full' ? '燃料舱已满' : `矿石不足（需 ${result.oreCost}）`;
      showBanner(msg, result.reason === 'full' ? 'info' : 'warning', 3.5);
      if (result.reason !== 'full') audio.playWarning();
    }
    syncDerivedState();
    refreshHud();
    return result;
  }

  function handleToggleCloseup() {
    if (!canPlayerAct()) return { active: false, bodyId: null };
    state.shotFrozen = false;

    if (state.closeup.active) {
      exitCloseupView(state.closeup);
      audio.playViewSwitch();
      showBanner('返回星区星图视角', 'info', 3);
      syncDerivedState();
      refreshHud();
      return { active: false, bodyId: null };
    }

    let candidate = state.selectedTarget;
    if (!canEnterCloseup(state.ship, candidate)) {
      const nearest = findNearestInteractable(state.ship, state.world, null, state.survey);
      if (nearest && canEnterCloseup(state.ship, nearest.target)) {
        candidate = nearest.target;
      }
    }
    if (!canEnterCloseup(state.ship, candidate)) {
      showBanner('请先飞近行星再按 [V] 切换近轨特写', 'warning', 4);
      return { active: false, bodyId: null };
    }

    const dx = state.ship.x - candidate.x;
    const dy = state.ship.y - candidate.y;
    const dist = Math.hypot(dx, dy) || 1;
    const orbitLimit = Math.max((candidate.radius || 52) + 48, (candidate.mineRadius || 160) * 0.88);
    if (dist > orbitLimit) {
      state.ship.x = candidate.x + (dx / dist) * orbitLimit;
      state.ship.y = candidate.y + (dy / dist) * orbitLimit;
    }
    state.ship.vx *= 0.25;
    state.ship.vy *= 0.25;

    enterCloseupView(state.closeup, candidate, state.ship);
    state.selectedTarget = candidate;
    audio.playViewSwitch();
    showBanner(`近轨特写：${candidate.name}（${candidate.subtitle}）· [E] 扫描 / [V] 返回`, 'closeup', 5);
    syncDerivedState();
    refreshHud();
    return { active: true, bodyId: candidate.id };
  }

  function handleCenterCamera() {
    if (state.closeup.active) exitCloseupView(state.closeup);
    Object.assign(state.camera, {
      followShip: true,
      x: state.ship.x,
      y: state.ship.y,
      targetZoom: 0.88,
    });
    audio.playSelect();
  }

  function handleCodexSelectBody(body) {
    activeModal = null;
    if (state.status === 'paused') {
      state.status = 'playing';
      state.paused = false;
    }
    state.shotFrozen = false;
    if (!body) {
      syncDerivedState();
      refreshHud();
      return;
    }
    if (state.closeup.active) exitCloseupView(state.closeup);
    handleSelectTarget(body);
    Object.assign(state.camera, {
      followShip: false,
      x: body.x,
      y: body.y,
      targetZoom: 0.92,
    });
  }

  function handleToggleCodex() {
    if (hud.isCodexOpen()) {
      hud.closeCodexPanel();
      activeModal = null;
      if (state.status === 'paused') {
        state.status = 'playing';
        state.paused = false;
      }
      syncDerivedState();
      refreshHud();
      return;
    }
    if (state.status !== 'playing' && state.status !== 'paused') return;
    activeModal = 'codex';
    hud.openCodexPanel(state.world, state.survey, state.ship, handleCodexSelectBody);
    syncDerivedState();
    refreshHud();
  }

  function handleToggleHandbook() {
    if (activeModal === 'handbook' && hud.isModalOpen()) {
      closeActiveModal();
      return;
    }
    if (state.status === 'playing' || state.status === 'paused') {
      activeModal = 'handbook';
      hud.openHandbookModal();
      syncDerivedState();
    }
  }

  function handleTogglePause() {
    if (state.status === 'victory' || state.status === 'failed') return;
    if (activeModal === 'pause' && hud.isModalOpen()) {
      closeActiveModal();
      return;
    }
    state.paused = true;
    state.status = 'paused';
    activeModal = 'pause';
    audio.setThrustLevel(0);
    hud.openPauseModal(state.seed);
  }

  function handleToggleMute() {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    hud.setAudioMuted(state.muted);
    syncDerivedState();
  }

  function handleEscape() {
    if (state.status === 'victory' || state.status === 'failed') return;
    if (hud.isCodexOpen()) {
      hud.closeCodexPanel();
      activeModal = null;
      syncDerivedState();
      refreshHud();
      return;
    }
    if (isAnyModalBlocking()) {
      closeActiveModal();
      return;
    }
    if (state.closeup.active) {
      handleToggleCloseup();
      return;
    }
    handleTogglePause();
  }

  /**
   * Deterministic staging for all four v3 showcase compositions (`seed=7`):
   *   1. cover   — Close-orbit frost planet 「白露」 with aurora, methane lakes, BIG hero ship & glowing scan beam
   *   2. hazard  — Upgraded solar flare arcs + crystal asteroid field + red danger vignette + anomaly choice popup
   *   3. codex   — Panoramic-safe 《星尘图鉴》 8-card system interface with 「苍环」 & hero ship above
   *   4. victory — Triumph stage with blazing 「归雁信标」, BIG ship + warp tether beams, and 8/8 Victory Settlement Deck
   */
  function applyDeterministicShot(mode) {
    const { world, ship, survey, camera, particles, closeup } = state;
    const setCamera = (x, y, zoom, follow = false) => {
      Object.assign(camera, { x, y, zoom, targetZoom: zoom, followShip: follow });
    };

    state.time = 6.4;
    state.shotFrozen = true;
    state.victoryStage = false;
    state.hideRadar = false;
    survey.log = [];

    if (mode === 'cover' || mode === 'closeup') {
      const bailu = findCelestialById(world, 'bailu');
      ['chisha', 'suixing', 'canghuan', 'oldport7', 'canglan'].forEach(markBodyCatalogued);
      poseVessel(ship, {
        x: bailu.x + 118,
        y: bailu.y - 64,
        angle: 2.46,
        bank: -0.34,
        power: 0.98,
        speed: 148,
        fuel: 72,
        ore: 185,
        stardust: 640,
        distance: 5280,
      });
      state.elapsed = 324;
      state.selectedTarget = bailu;
      bailu.scanProgress = 0.86;
      setCamera(bailu.x, bailu.y, 1.05, true);
      Object.assign(closeup, {
        active: true,
        body: bailu,
        altitudeKm: 42,
        orbitPhase: 0.52,
        scanSweep: 0.86,
      });
      survey.activeScan = { target: bailu, progress: 0.86, duration: 1.5, x: bailu.x, y: bailu.y };
      populateLogRows([
        [108, '录入：赤砂 2/8', '矿脉共振 · 采矿 +20%', 'mine'],
        [162, '录入：苍环 4/8', '气层采氢 · 巡航补燃', 'discovery'],
        [236, '录入：沧澜 5/8', '广域测绘 · 扫描 +22%', 'discovery'],
        [298, '近轨：霜原「白露」', '轨高 42 km · 极光磁暴', 'discovery'],
        [324, '地表扫描：白露 86%', '锁定液态甲烷湖光谱', 'discovery'],
      ]);
      showBanner('近轨地表特写：霜原行星「白露」· 极光磁暴与液态甲烷湖深度扫描 86%', 'closeup', 999);
    } else if (mode === 'hazard') {
      const yinghuo = findCelestialById(world, 'yinghuo');
      const derelict = findCelestialById(world, 'anomaly_derelict');
      const flare = world.hazards.find((h) => h.id === 'flare_corona');

      ['bailu', 'chisha', 'suixing', 'canghuan', 'oldport7'].forEach(markBodyCatalogued);
      // Poise the hero vessel clear of the derelict marker/label on the upper-right solar flare flank
      poseVessel(ship, {
        x: 825,
        y: 1865,
        angle: 2.46,
        bank: 0.36,
        power: 0.96,
        speed: 204,
        fuel: 31,
        ore: 120,
        stardust: 540,
        distance: 5120,
        heat: 0.64,
      });
      ship.inHazard = flare || null;
      state.elapsed = 308;
      state.selectedTarget = yinghuo;
      state.activeAnomalyEvent = derelict;
      survey.pendingAnomalyEvent = derelict;
      if (flare) flare.flareIntensity = 0.96;

      // Frame flare, derelict anomaly, hero ship, detour pill, lava planet, and asteroid belt cleanly without overlap
      setCamera(425, 2205, 0.71, false);
      buildCurvedShipTrail(ship, 28, 8.6, 0.024);
      seedDeterministicParticles(particles, [
        ...buildExhaustParticles(ship, 22, '#76f6ff', '#ffbe5c'),
        ...(flare ? buildRingParticles(flare.x, flare.y, 28, 52, 40, '#ff7232', '#ffd264', 'ember') : []),
      ]);

      const route = computeRouteComparison(ship, yinghuo, world.hazards);
      populateLogRows([
        [134, '录入：苍环 4/8', '气层采氢 · 巡航补燃', 'discovery'],
        [182, '录入：旧港七号 5/8', '船坞重启 · 优惠换油', 'discovery'],
        [259, '警报：日冕耀斑带', '高热辐射 · 耗油 ×1.85', 'hazard'],
        [286, '航路：荧惑裂谷', `直穿 ${route.directFuel}% · 绕行 ${route.detourFuel}%`, 'hazard'],
        [308, '异常：旧哨三号残骸', '耀斑边缘待舰长抉择', 'anomaly'],
      ]);
      hud.openAnomalyChoice(derelict, handleAnomalyChoice);
      showBanner('高危星区警报：日冕耀斑耗油×1.85 · 废弃勘测站「旧哨三号」待抉择', 'warning', 999);
    } else if (mode === 'codex') {
      const canghuan = findCelestialById(world, 'canghuan');
      ['bailu', 'chisha', 'suixing', 'canghuan', 'oldport7', 'canglan'].forEach(markBodyCatalogued);
      poseVessel(ship, {
        x: canghuan.x + 272,
        y: canghuan.y - 6,
        angle: 3.06,
        bank: -0.24,
        power: 0.92,
        speed: 188,
        fuel: 68,
        ore: 210,
        stardust: 795,
        distance: 6420,
      });
      state.elapsed = 364;
      state.selectedTarget = canghuan;
      // Frame 「苍环」 + its 「✓ 苍环」 label + hero ship cleanly above #codex-panel while keeping eastern hazards/anomalies offscreen
      setCamera(canghuan.x + 52, canghuan.y + 338, 0.83, false);
      buildCurvedShipTrail(ship, 28, 8.5, -0.016);
      survey.scanWaves = [
        { x: canghuan.x, y: canghuan.y, radius: 132, maxRadius: 290, alpha: 0.54, color: '#64f6e8' },
      ];
      seedDeterministicParticles(particles, [
        ...buildExhaustParticles(ship, 20, '#6cf6ff', '#ffd67a'),
        ...buildRingParticles(canghuan.x, canghuan.y, 16, canghuan.radius + 22, 16, '#64f6e8', '#ffe49e', 'scan'),
      ]);
      populateLogRows([
        [118, '录入：碎星带 3/8', '聚焦采掘 · 采速 +25%', 'mine'],
        [176, '录入：苍环 4/8', '气层采氢 · 巡航补燃', 'discovery'],
        [244, '录入：旧港七号 5/8', '船坞重启 · 低价换油', 'discovery'],
        [312, '录入：沧澜 6/8', '广域测绘 · 扫描 +22%', 'discovery'],
        [364, '查阅：《星尘图鉴》', '已收录 6/8 · 增益生效中', 'discovery'],
      ]);
      activeModal = 'codex';
      state.hideRadar = true;
      hud.openCodexPanel(world, survey, ship, handleCodexSelectBody);
    } else if (mode === 'victory') {
      const beacon = world.beacon;
      world.bodies.forEach((b) => markBodyCatalogued(b.id));
      survey.totalAnomalies = 3;
      survey.totalOreMined = 425;
      survey.beaconReady = true;
      survey.beaconActivated = true;
      state.elapsed = 492;
      state.status = 'victory';
      state.victoryStage = true;
      state.hideRadar = true;
      state.selectedTarget = beacon;

      stageVictoryPanorama(beacon, {
        speed: 242,
        fuel: 46,
        ore: 310,
        stardust: 1280,
        distance: 9840,
      });
      populateLogRows([
        [378, '录入：白露 7/8', '低温冷凝 · 能耗 -10%', 'discovery'],
        [415, '拓印：古星方碑', '+175 星尘 · 引力节油', 'anomaly'],
        [454, '录入：幽蓝脉冲核 8/8', '脉冲校准 · 极速 +14%', 'discovery'],
        [455, '《星尘图鉴》8/8 集齐', '归雁信标共振点亮', 'beacon'],
        [492, '激活：归雁信标跃迁', '全图鉴归航胜利结算', 'beacon'],
      ]);
      activeModal = 'victory';
      const score = computeVoyageScore(ship, survey, state.elapsed);
      hud.openVictoryPanel(state, score);
    }

    syncDerivedState();
  }

  function initializeSession(seed, shotMode = null) {
    const previousCamera = state.camera;
    Object.assign(state, {
      seed,
      shotMode,
      shotFrozen: Boolean(shotMode),
      world: generateStarSystem(seed),
      ship: createSurveyShip(),
      survey: createSurveyState(),
      particles: createParticleSystem(),
      closeup: createCloseupState(),
      hoveredTarget: null,
      activeAnomalyEvent: null,
      victoryStage: false,
      hideRadar: false,
      elapsed: 0,
      time: 0,
      paused: false,
      status: 'playing',
    });

    const freshCam = createCameraController(state.ship.x, state.ship.y, 0.88);
    state.camera = previousCamera ? Object.assign(previousCamera, freshCam) : freshCam;
    state.selectedTarget = findCelestialById(state.world, 'bailu');
    activeModal = null;
    hazardWarnCooldown = 0;
    hud.closeAllOverlays();

    if (shotMode) {
      applyDeterministicShot(shotMode);
    } else {
      populateLogRows([
        [0, '航路：先赴「白露」', '点天体比耗油，近距 [V] 进近轨', 'info'],
        [0, '起航：星澜号勘测舰', '集齐 8/8 图鉴点亮「归雁信标」', 'system'],
      ]);
      showBanner('星澜号启航 · WASD 推进 · [E] 扫描 · [V] 近轨 · [M] 图鉴 · [H] 手册', 'info', 8);
      syncDerivedState();
    }

    renderGameFrame(ctx, viewportW, viewportH, state);
    refreshHud();
  }

  const hud = createHudController({
    onScan: handleDeepScan,
    onExtractOrDock: handleExtractOrDock,
    onMineOrDock: handleExtractOrDock,
    onRefine: handleOreRefine,
    onToggleCloseup: handleToggleCloseup,
    onCenterCamera: handleCenterCamera,
    onCenter: handleCenterCamera,
    onOpenCodex: handleToggleCodex,
    onOpenHandbook: handleToggleHandbook,
    onToggleMute: handleToggleMute,
    onToggleAudio: handleToggleMute,
    onTogglePause: handleTogglePause,
    onPause: handleTogglePause,
    onRestart: () => initializeSession(state.seed, null),
    onSelectTarget: handleSelectTarget,
    onChooseAnomaly: handleAnomalyChoice,
    onCloseModal: closeActiveModal,
  });

  function handleResize() {
    const host = canvas.parentElement || document.body;
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viewportW = Math.max(320, Math.floor(rect.width || window.innerWidth));
    viewportH = Math.max(240, Math.floor(rect.height || window.innerHeight));
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state.world) {
      renderGameFrame(ctx, viewportW, viewportH, state);
    }
  }

  window.addEventListener('resize', handleResize);
  handleResize();
  initializeSession(initialSeed, initialShot);

  const inputController = bindGameInputs(
    canvas,
    state.camera,
    () => state.world,
    () => Boolean(state.closeup?.active),
    {
      isCameraLocked: () => state.status === 'victory' || state.status === 'failed',
      onUserGesture: () => audio.unlock(),
      onScan: handleDeepScan,
      onExtractOrDock: handleExtractOrDock,
      onRefine: handleOreRefine,
      onToggleCloseup: handleToggleCloseup,
      onToggleCodex: handleToggleCodex,
      onToggleHandbook: handleToggleHandbook,
      onCenterCamera: handleCenterCamera,
      onTogglePause: handleTogglePause,
      onChoiceKey: (choiceIdx) => {
        if (state.activeAnomalyEvent) handleAnomalyChoice(choiceIdx);
      },
      onEscape: handleEscape,
      onSelectTarget: handleSelectTarget,
      onHoverTarget: (hovered) => {
        state.hoveredTarget = hovered;
      },
    },
  );

  const debugApi = {
    getState() {
      const { ship, survey, closeup, world, routeInfo } = state;
      return {
        seed: state.seed,
        worldSeed: world?.seed ?? state.seed,
        shotMode: state.shotMode,
        status: state.status,
        paused: state.paused,
        elapsed: Number(state.elapsed.toFixed(2)),
        codexCount: survey.codexCount,
        codexTotal: CODEX_TOTAL,
        totalAnomalies: survey.totalAnomalies,
        beaconReady: survey.beaconReady,
        beaconActivated: survey.beaconActivated,
        victoryStage: state.victoryStage,
        ship: {
          x: Math.round(ship.x),
          y: Math.round(ship.y),
          speed: Math.round(ship.speed),
          fuel: Number(ship.fuel.toFixed(1)),
          ore: ship.ore,
          stardust: ship.stardust,
          distanceTraveled: Number((ship.distanceTraveled || 0).toFixed(1)),
          inHazard: ship.inHazard?.id || null,
          unlockedPerks: [...ship.unlockedPerks],
        },
        closeup: {
          active: Boolean(closeup.active),
          bodyId: closeup.body?.id || null,
          altitudeKm: closeup.altitudeKm || 0,
        },
        selectedTargetId: state.selectedTarget?.id || null,
        activeAnomalyId: state.activeAnomalyEvent?.id || null,
        nextObjective: state.nextObjective?.text || '',
        nextObjectiveTone: state.nextObjective?.tone || '',
        nextObjectiveKm: state.nextObjective?.distanceKm ?? 0,
        routeInfo: routeInfo
          ? {
              hasDetour: Boolean(routeInfo.hasDetour),
              directFuel: routeInfo.directFuel,
              detourFuel: routeInfo.detourFuel,
            }
          : null,
        bodies: (world?.bodies || []).map((b) => ({
          id: b.id,
          name: b.name,
          scanned: Boolean(b.scanned),
          oreLeft: b.oreLeft || 0,
        })),
        anomalies: (world?.anomalies || []).map((a) => ({
          id: a.id,
          name: a.name,
          resolved: Boolean(a.resolved),
        })),
        logCount: survey.log.length,
        logTitles: survey.log.slice(0, 6).map((entry) => entry.title),
        modalOpen: isAnyModalBlocking(),
        codexOpen: hud.isCodexOpen(),
        victoryOpen: hud.isVictoryOpen(),
      };
    },
    teleportNear(targetId) {
      const target = findCelestialById(state.world, targetId);
      if (!target) return { ok: false, id: targetId };
      state.shotFrozen = false;
      const offset = Math.max((target.radius || 32) + 56, 92);
      Object.assign(state.ship, {
        x: target.x - offset,
        y: target.y + 18,
        vx: 0,
        vy: 0,
        speed: 0,
        angle: Math.atan2(-18, offset),
      });
      state.selectedTarget = target;
      Object.assign(state.camera, {
        followShip: true,
        x: state.ship.x,
        y: state.ship.y,
      });
      syncDerivedState();
      refreshHud();
      return { ok: true, id: target.id, x: state.ship.x, y: state.ship.y };
    },
    triggerScan: handleDeepScan,
    triggerMineOrDock: handleExtractOrDock,
    triggerRefine: handleOreRefine,
    toggleCloseup: handleToggleCloseup,
    chooseAnomaly: handleAnomalyChoice,
    openHandbook: handleToggleHandbook,
    openCodex: handleToggleCodex,
    centerCamera: handleCenterCamera,
    togglePause: handleTogglePause,
    toggleMute: handleToggleMute,
    closeModal: closeActiveModal,
    restart(seedOverride) {
      initializeSession(seedOverride ?? state.seed, null);
      return debugApi.getState();
    },
  };

  window.__STARDUST_DEBUG__ = debugApi;
  window.__STARDUST_V3__ = debugApi;
  window.__STARDUST_V2__ = debugApi;

  let previousTimestamp = 0;
  function animationFrame(ts) {
    const dt = previousTimestamp
      ? Math.min(0.05, Math.max(0.001, (ts - previousTimestamp) / 1000))
      : 0.016;
    previousTimestamp = ts;

    const flight = inputController.getFlightInput();
    if (
      state.shotFrozen &&
      (flight.forward || flight.backward || flight.left || flight.right || flight.brake)
    ) {
      state.shotFrozen = false;
    }

    if (canPlayerAct() && !state.shotFrozen) {
      const { world, ship, survey, camera, particles, closeup } = state;
      state.time += dt;
      state.elapsed += dt;
      if (hazardWarnCooldown > 0) hazardWarnCooldown -= dt;

      updateHazardZones(world.hazards, dt, state.time);
      updateAnomalies(world.anomalies, dt);
      for (const hz of world.hazards) {
        if (hz.kind === 'solar_flare') {
          emitFlareEmbers(particles, hz, dt);
        }
      }

      if (closeup.active) {
        updateCloseupView(closeup, dt, survey);
        ship.thrusting = false;
        ship.thrustPower *= 0.88;
        audio.setThrustLevel(0);
      } else {
        const step = updateSurveyShip(ship, world, flight, dt, particles);
        audio.setThrustLevel(ship.thrusting ? ship.thrustPower : 0);
        if (step.hazardInfo.inHazard && hazardWarnCooldown <= 0) {
          hazardWarnCooldown = 3.2;
          audio.playWarning();
          showBanner(
            `进入${step.hazardInfo.inHazard.name}（${step.hazardInfo.warningText}）`,
            'warning',
            3.6,
          );
        }
        if (step.stranded) {
          state.status = 'failed';
          state.paused = true;
          activeModal = 'failure';
          audio.setThrustLevel(0);
          audio.playWarning();
          addLogEntry(survey, state.elapsed, '燃料耗尽：飞船搁浅', '深空勘测被迫中止', 'hazard');
          hud.openFailureModal(ship, survey, state.elapsed);
        }
      }

      const surveyResult = updateSurveyActions(
        ship,
        world,
        survey,
        dt,
        state.elapsed,
        audio,
        particles,
      );
      if (surveyResult.triggeredAnomaly) {
        state.activeAnomalyEvent = surveyResult.triggeredAnomaly;
        hud.openAnomalyChoice(surveyResult.triggeredAnomaly, handleAnomalyChoice);
        showBanner(`异常抉择：${surveyResult.triggeredAnomaly.eventTitle} · 按 [1]/[2]`, 'warning', 8);
      } else if (surveyResult.completedBody) {
        const body = surveyResult.completedBody;
        const done = survey.codexCount >= CODEX_TOTAL;
        showBanner(
          done
            ? '《星尘图鉴》8/8 集齐！前往外环「归雁信标」按 [Space] 跃迁归航'
            : `图鉴录入：${body.name}（${survey.codexCount}/8）· ${body.perk}`,
          done ? 'gold' : 'discovery',
          7,
        );
      }

      updateParticles(particles, dt);
      updateCameraController(camera, ship, dt, survey.cameraShake);
      if (state.banner.timer > 0) {
        state.banner.timer = Math.max(0, state.banner.timer - dt);
      }
      syncDerivedState();
    }

    renderGameFrame(ctx, viewportW, viewportH, state);
    refreshHud();
    window.requestAnimationFrame(animationFrame);
  }

  window.requestAnimationFrame(animationFrame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapGame, { once: true });
} else {
  bootstrapGame();
}
