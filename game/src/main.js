// Main game bootstrap, animation loop, state machine, and deterministic ?shot=&?seed= staging.

import { generateWorld, findWorldObject, CODEX_TOTAL } from './world.js';
import { createShip, updateShip, refineOreToFuel } from './ship.js';
import {
  createSurveyState,
  addLogEntry,
  applyBodyPerk,
  triggerScan,
  triggerMineOrDock,
  updateSurvey,
  computeVoyageScore,
  spawnPopup,
} from './scan.js';
import { createAudioEngine } from './audio.js';
import { createCamera, updateCamera, attachInput } from './input.js';
import { renderScene } from './render.js';
import { createUIController } from './ui.js';

const canvas = document.getElementById('space-canvas');
const ctx = canvas.getContext('2d');
const audio = createAudioEngine();

const params = new URLSearchParams(window.location.search);
const initialSeed = parseInt(params.get('seed') || '7', 10) || 7;
const shotMode = (params.get('shot') || '').trim().toLowerCase();

let state = null;
let inputCtrl = null;
let ui = null;

/** Resize canvas backing store to crisp devicePixelRatio inside viewport stage. */
function resizeCanvas() {
  const stage = document.getElementById('canvas-stage');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, stage.clientWidth);
  const h = Math.max(320, stage.clientHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state) {
    state.camera.viewWidth = w;
    state.camera.viewHeight = h;
  }
}

/** Build a fresh live game session for the given seed and optional deterministic shot mode. */
function initSession(seed, shot = '') {
  const world = generateWorld(seed);
  const ship = createShip();
  const survey = createSurveyState();
  const camera = createCamera(ship.x, ship.y, 0.72);
  const stage = document.getElementById('canvas-stage');
  camera.viewWidth = Math.max(320, stage.clientWidth);
  camera.viewHeight = Math.max(320, stage.clientHeight);

  state = {
    seed,
    world,
    ship,
    survey,
    camera,
    selectedTarget: world.bodies[0], // Default nav to Bailu
    mode: 'playing', // 'playing' | 'paused' | 'codex' | 'failed' | 'victory'
    elapsed: 0,
    time: 0,
    speed: Math.hypot(ship.vx, ship.vy),
    freezeForShot: false,
  };

  // Seed opening flight log entry
  addLogEntry(
    survey,
    0,
    '启航',
    '离港：晨曦近轨出发点',
    '目标：勘测全部 8 处天体并抵达最远处的「归雁信标」',
    true
  );

  if (shot) {
    applyDeterministicShot(state, shot);
  }

  if (ui) {
    ui.closeModal();
    if (!shot) {
      ui.showBanner('WASD 推进 · 点击天体设导航 · E 扫描 · Space 采集 · 祝远航顺利', 4.5, 'cyan');
    }
  }
}

/** Helper to mark a body scanned cleanly with matching log record during deterministic staging. */
function stageScannedBody(st, bodyId, timeSec, highlight = false, minedRatio = 0.5, oreOverride = null) {
  const body = findWorldObject(st.world, bodyId);
  if (!body || !body.codex) return null;
  body.scanned = true;
  body.scanProgress = 1;
  body.oreLeft = Math.round(body.oreYield * (1 - minedRatio));
  st.survey.codexCount += 1;
  applyBodyPerk(st.ship, body);

  const oreGain = oreOverride !== null ? oreOverride : Math.round(body.oreYield * 0.45);
  const title = `发现：${body.subtitle}「${body.name}」`;
  const detail = `${body.trait}，+${oreGain} 矿石 +${body.stardustReward} 星尘`;
  addLogEntry(st.survey, timeSec, '发现', title, detail, highlight);
  return body;
}

/** Helper to build a smooth curved exhaust trail behind the ship for crisp motion readability. */
function seedShipTrail(ship, count = 24, stepDist = 6.5) {
  ship.trail = [];
  const bx = -Math.cos(ship.angle);
  const by = -Math.sin(ship.angle);
  const px = -by;
  const py = bx;
  for (let i = count; i >= 1; i--) {
    const t = i / count;
    const curve = Math.sin(t * 2.2) * 8 * t;
    ship.trail.push({
      x: ship.x + bx * (16 + i * stepDist) + px * curve,
      y: ship.y + by * (16 + i * stepDist) + py * curve,
      life: Math.max(0.08, 1 - t * 0.92),
      thrust: 0.9,
    });
  }
}

/**
 * Configure genuine, deterministic in-engine game states for ?shot=cover|flight|scan|beacon.
 * The simulation holds still until the player presses a key or clicks so headless captures are identical.
 */
function applyDeterministicShot(st, shot) {
  const { world, ship, survey, camera } = st;
  st.freezeForShot = true;
  st.time = 12.4;

  const bailu = findWorldObject(world, 'bailu');
  const chisha = findWorldObject(world, 'chisha');
  const suixing = findWorldObject(world, 'suixing');
  const canghuan = findWorldObject(world, 'canghuan');
  const oldport = findWorldObject(world, 'oldport7');
  const canglan = findWorldObject(world, 'canglan');
  const yinghuo = findWorldObject(world, 'yinghuo');
  const youlan = findWorldObject(world, 'youlan');

  if (shot === 'cover') {
    // Wide panoramic star chart showing Dawn Star, Bailu, Chisha, Suixing, Canghuan, Old Port 7, and ship on route
    st.elapsed = 148;
    stageScannedBody(st, 'bailu', 32, false, 0.4, 40);
    stageScannedBody(st, 'chisha', 68, false, 0.5);
    stageScannedBody(st, 'suixing', 105, false, 0.6);
    stageScannedBody(st, 'oldport7', 136, true, 0.3);

    ship.fuel = 84;
    ship.ore = 145;
    ship.stardust = 365;
    ship.x = 240;
    ship.y = -480;
    ship.angle = Math.atan2(canghuan.y - ship.y, canghuan.x - ship.x);
    ship.vx = Math.cos(ship.angle) * 124;
    ship.vy = Math.sin(ship.angle) * 124;
    ship.thrustPower = 0.92;
    ship.thrusting = true;
    seedShipTrail(ship, 28, 7.8);
    st.speed = 124;
    st.selectedTarget = canghuan;

    camera.followShip = false;
    camera.x = 390;
    camera.y = -320;
    camera.zoom = 0.295;
    camera.targetZoom = 0.295;
    if (ui) ui.setPersistentBanner('星图全景巡航 · 目标：带环巨星「苍环」· 图鉴 4/8', 'cyan');
  } else if (shot === 'flight') {
    // Close dynamic flight skimming the ringed gas giant Canghuan with nav vector to Old Port 7
    st.elapsed = 214;
    stageScannedBody(st, 'bailu', 34, false, 0.5, 40);
    stageScannedBody(st, 'chisha', 76, false, 0.6);
    stageScannedBody(st, 'suixing', 118, false, 0.6);
    stageScannedBody(st, 'canglan', 168, false, 0.4);
    stageScannedBody(st, 'canghuan', 202, true, 0.3);

    ship.fuel = 72;
    ship.ore = 175;
    ship.stardust = 480;
    ship.x = canghuan.x + 178;
    ship.y = canghuan.y + 106;
    ship.angle = Math.atan2(oldport.y - ship.y, oldport.x - ship.x);
    ship.vx = Math.cos(ship.angle) * 158;
    ship.vy = Math.sin(ship.angle) * 158;
    ship.thrustPower = 1.0;
    ship.thrusting = true;
    seedShipTrail(ship, 30, 6.2);
    // Deterministic sparks
    for (let i = 0; i < 8; i++) {
      const spread = (i - 3.5) * 0.08;
      const dist = 22 + i * 7.5;
      ship.sparks.push({
        x: ship.x - Math.cos(ship.angle + spread) * dist,
        y: ship.y - Math.sin(ship.angle + spread) * dist,
        vx: 0,
        vy: 0,
        life: 0.7 - i * 0.07,
        maxLife: 0.8,
        color: i % 2 === 0 ? '#5cf2e2' : '#ffbe55',
        size: 2.6,
      });
    }
    st.speed = 158;
    st.selectedTarget = oldport;

    camera.followShip = false;
    camera.x = canghuan.x + 115;
    camera.y = canghuan.y + 60;
    camera.zoom = 0.96;
    camera.targetZoom = 0.96;
    if (ui) ui.setPersistentBanner('掠过「苍环」三重冰晶环带 · 航向「旧港七号」补给船坞', 'cyan');
  } else if (shot === 'scan') {
    // Mid-discovery scan moment beside frost planet Bailu with pulse rings and highlighted log entry
    st.elapsed = 262;
    stageScannedBody(st, 'chisha', 42, false, 0.5);
    stageScannedBody(st, 'suixing', 89, false, 0.6);
    stageScannedBody(st, 'canghuan', 134, false, 0.5);
    stageScannedBody(st, 'oldport7', 178, false, 0.5);
    stageScannedBody(st, 'canglan', 219, false, 0.4);
    stageScannedBody(st, 'bailu', 260, true, 0.3, 40);

    ship.fuel = 66;
    ship.ore = 215;
    ship.stardust = 595;
    ship.x = bailu.x - 148;
    ship.y = bailu.y + 92;
    ship.angle = Math.atan2(bailu.y - ship.y, bailu.x - ship.x);
    ship.vx = 18;
    ship.vy = -12;
    ship.thrustPower = 0.28;
    seedShipTrail(ship, 16, 4.5);
    st.speed = 22;
    st.selectedTarget = bailu;

    // Active radial scanner waves & discovery telemetry cone/ring (zero overlapping text)
    survey.activeScan = {
      target: bailu,
      progress: 0.92,
      duration: 1.5,
    };
    survey.scanWaves.push(
      { x: ship.x, y: ship.y, radius: 132, maxRadius: 230, life: 0.78, color: '#5ff5e0' },
      { x: bailu.x, y: bailu.y, radius: 102, maxRadius: 185, life: 0.85, color: '#7be3f6' }
    );
    spawnPopup(survey, bailu.x + 128, bailu.y - 34, '+40 矿石  +80 星尘  图鉴 6/8', '#5ff5e0');

    camera.followShip = false;
    camera.x = bailu.x - 18;
    camera.y = bailu.y + 22;
    camera.zoom = 1.12;
    camera.targetZoom = 1.12;
    if (ui) ui.setPersistentBanner('发现：霜原行星「白露」液态甲烷湖，+40 矿石 +80 星尘 · 图鉴 6/8', 'cyan');
  } else if (shot === 'beacon') {
    // Climax approach to the monumental Homebound Beacon with nearby Pulsar & 8/8 codex complete
    st.elapsed = 342;
    stageScannedBody(st, 'bailu', 38, false, 0.6, 40);
    stageScannedBody(st, 'chisha', 78, false, 0.7);
    stageScannedBody(st, 'suixing', 118, false, 0.8);
    stageScannedBody(st, 'canghuan', 162, false, 0.6);
    stageScannedBody(st, 'oldport7', 201, false, 0.7);
    stageScannedBody(st, 'canglan', 246, false, 0.5);
    stageScannedBody(st, 'yinghuo', 288, false, 0.7);
    stageScannedBody(st, 'youlan', 326, false, 0.4);
    addLogEntry(
      survey,
      340,
      '信标',
      '锁定：归雁信标共振',
      '《星尘图鉴》8/8 全部集齐！靠近灯塔按空格开启跃迁结算',
      true
    );

    ship.fuel = 34;
    ship.ore = 340;
    ship.stardust = 895;
    const beacon = world.beacon;
    ship.x = beacon.x - 240;
    ship.y = beacon.y + 148;
    ship.angle = Math.atan2(beacon.y - ship.y, beacon.x - ship.x);
    ship.vx = Math.cos(ship.angle) * 96;
    ship.vy = Math.sin(ship.angle) * 96;
    ship.thrustPower = 0.82;
    ship.thrusting = true;
    seedShipTrail(ship, 26, 6.2);
    st.speed = 96;
    st.selectedTarget = beacon;

    survey.scanWaves.push({
      x: beacon.x,
      y: beacon.y,
      radius: 118,
      maxRadius: 215,
      life: 0.84,
      color: '#f6c25b',
    });

    camera.followShip = false;
    camera.x = (beacon.x * 0.68 + youlan.x * 0.32);
    camera.y = (beacon.y * 0.68 + youlan.y * 0.32) + 45;
    camera.zoom = 0.66;
    camera.targetZoom = 0.66;
    if (ui) {
      ui.setPersistentBanner('《星尘图鉴》8/8 已集齐 · 归雁信标共振就绪 · 按 SPACE 启程归航', 'gold');
    }
  }
}

/** User interaction callbacks wired to both keyboard/mouse and HUD buttons. */
const handlers = {
  onUserInteract() {
    audio.unlock();
    if (state && state.freezeForShot) {
      state.freezeForShot = false;
    }
  },
  onSelectTarget(obj) {
    if (!state || state.mode !== 'playing') return;
    state.selectedTarget = obj;
    audio.playSelect();
    ui.showBanner(`已设定导航目标：${obj.name}（${obj.subtitle}）`, 2.4, 'cyan');
  },
  onScan() {
    if (!state || state.mode !== 'playing') return;
    const res = triggerScan(
      state.world,
      state.ship,
      state.survey,
      state.elapsed,
      audio,
      state.selectedTarget
    );
    if (res.started) {
      ui.showBanner(`正在深度扫描「${res.target.name}」...`, 1.8, 'cyan');
    } else if (res.message) {
      ui.showBanner(res.message, 2.6, 'gold');
    }
  },
  onMineOrDock() {
    if (!state || state.mode !== 'playing') return;
    const res = triggerMineOrDock(
      state.world,
      state.ship,
      state.survey,
      state.elapsed,
      audio,
      state.selectedTarget
    );
    if (res.action === 'beacon_win') {
      state.mode = 'victory';
      audio.setThrustLevel(0);
      const score = computeVoyageScore(state.ship, state.survey, state.elapsed);
      ui.openVictoryModal(state.ship, state.survey, state.elapsed, score);
    } else if (res.message) {
      ui.showBanner(res.message, 2.4, res.action === 'mined' || res.action === 'trade' ? 'gold' : 'cyan');
    }
  },
  onRefine() {
    if (!state || state.mode !== 'playing') return;
    const res = refineOreToFuel(state.ship, false);
    if (res.ok) {
      audio.playMine();
      addLogEntry(
        state.survey,
        state.elapsed,
        '精炼',
        '船载精炼：矿石转燃料',
        `消耗 ${res.oreCost} 矿石，补充 +${res.fuelGain}% 燃料`,
        false
      );
      spawnPopup(state.survey, state.ship.x, state.ship.y - 28, `+${res.fuelGain}% 燃料`, '#f6c25b');
      ui.showBanner(`精炼成功：消耗 ${res.oreCost} 矿石，+${res.fuelGain}% 燃料`, 2.4, 'gold');
    } else {
      ui.showBanner(res.reason, 2.2, 'warn');
    }
  },
  onToggleCodex() {
    if (!state || state.mode === 'failed' || state.mode === 'victory') return;
    if (state.mode === 'codex') {
      state.mode = 'playing';
      ui.closeModal();
    } else {
      state.mode = 'codex';
      audio.setThrustLevel(0);
      ui.openCodexModal(state.world, state.survey, (bodyId) => {
        const obj = findWorldObject(state.world, bodyId);
        if (obj) {
          state.selectedTarget = obj;
          audio.playSelect();
          ui.showBanner(`已从图鉴锁定航向：${obj.name}`, 2.4, 'cyan');
        }
      });
    }
  },
  onTogglePause() {
    if (!state || state.mode === 'failed' || state.mode === 'victory') return;
    if (state.mode === 'paused') {
      state.mode = 'playing';
      ui.closeModal();
    } else {
      state.mode = 'paused';
      audio.setThrustLevel(0);
      ui.openPauseModal(state.seed);
    }
  },
  onEscape() {
    if (!state) return;
    if (state.mode === 'codex') {
      state.mode = 'playing';
      ui.closeModal();
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      ui.closeModal();
    } else if (state.mode === 'playing') {
      state.mode = 'paused';
      audio.setThrustLevel(0);
      ui.openPauseModal(state.seed);
    }
  },
  onCloseModal() {
    if (!state) return;
    state.mode = 'playing';
    ui.closeModal();
  },
  onCenter() {
    if (!state) return;
    state.camera.followShip = true;
    audio.playSelect();
  },
  onToggleMute() {
    audio.setMuted(!audio.isMuted());
  },
  onRestart(newSeed) {
    const nextSeed = newSeed ? state.seed + 1 : state.seed;
    initSession(nextSeed, '');
  },
};

// Initialize UI, session, and input controller
ui = createUIController(handlers);
initSession(initialSeed, shotMode);
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

inputCtrl = attachInput(
  canvas,
  state.camera,
  () => state.world,
  {
    onUserInteract: handlers.onUserInteract,
    onSelectTarget: handlers.onSelectTarget,
    onScan: handlers.onScan,
    onMineOrDock: handlers.onMineOrDock,
    onToggleCodex: handlers.onToggleCodex,
    onRefine: handlers.onRefine,
    onEscape: handlers.onEscape,
  }
);

// Expose a lightweight read-only debug hook for automated smoke tests (zero external side effects)
window.__STARDUST_DEBUG__ = {
  getState: () => ({
    mode: state.mode,
    seed: state.seed,
    fuel: state.ship.fuel,
    ore: state.ship.ore,
    stardust: state.ship.stardust,
    codexCount: state.survey.codexCount,
    logCount: state.survey.log.length,
    targetId: state.selectedTarget ? state.selectedTarget.id : null,
  }),
  triggerScan: () => handlers.onScan(),
  triggerMineOrDock: () => handlers.onMineOrDock(),
  triggerRefine: () => handlers.onRefine(),
  teleportNear: (id) => {
    const obj = findWorldObject(state.world, id);
    if (!obj) return false;
    state.freezeForShot = false;
    state.ship.x = obj.x - (obj.radius + 52);
    state.ship.y = obj.y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.selectedTarget = obj;
    return true;
  },
  drainFuel: () => {
    state.freezeForShot = false;
    state.ship.fuel = 0;
    state.ship.ore = 0;
    state.ship.dryTimer = 2.95;
  },
  restart: () => handlers.onRestart(false),
};

// Main animation loop
let lastFrameMs = performance.now();
function tick(nowMs) {
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  if (state.mode === 'playing' && !state.freezeForShot) {
    state.time += dt;
    state.elapsed += dt;

    const shipRes = updateShip(state.ship, state.world, inputCtrl.keys, dt);
    state.speed = shipRes.speed;
    audio.setThrustLevel(state.ship.thrustPower);

    updateSurvey(state.world, state.ship, state.survey, state.elapsed, dt, audio);
    updateCamera(state.camera, state.ship, dt);

    if (state.ship.solarScooping) {
      ui.showBanner('正在晨曦主星日冕外环采氢补燃...', 0.4, 'gold');
    }

    if (shipRes.stranded) {
      state.mode = 'failed';
      audio.setThrustLevel(0);
      audio.playWarning();
      ui.openFailureModal(state.ship, state.survey, state.elapsed);
    }
  }

  const hover = inputCtrl.getHover();
  renderScene(ctx, state.camera.viewWidth, state.camera.viewHeight, {
    world: state.world,
    ship: state.ship,
    survey: state.survey,
    camera: state.camera,
    selectedTarget: state.selectedTarget,
    hoveredObject: hover.object,
    time: state.time,
  });

  ui.updateHUD(
    {
      ship: state.ship,
      survey: state.survey,
      selectedTarget: state.selectedTarget,
      hovered: hover,
      elapsed: state.elapsed,
      muted: audio.isMuted(),
      speed: state.speed,
    },
    dt
  );

  requestAnimationFrame(tick);
}

// Paint immediately on first load so headless screenshots always capture a full frame
tick(performance.now());
