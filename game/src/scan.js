/**
 * 《星尘远航 · Stardust Voyage》 v3 — Scanning, Mining, Docking, Next Objective & Scoring
 *
 * Orchestrates deep celestial scanning, anomaly decryption handoffs, mineral
 * extraction, Old Port 7 resupply docking, Homebound Beacon activation,
 * live Next Objective guidance, discovery log state, and voyage settlement scoring.
 */

import { CODEX_TOTAL, worldUnitsToKm } from './world.js';
import { refineOreToFuel, ONBOARD_REFINE_ORE_COST, STATION_REFINE_ORE_COST } from './ship.js';
import { emitMiningSparks, emitScanBurst } from './particles.js';

/**
 * Format elapsed seconds as MM:SS.
 */
export function formatMissionTime(sec) {
  const totalSeconds = Math.max(0, Math.floor(sec || 0));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

/**
 * Initialize a clean per-voyage survey, scanning, VFX, and log state container.
 */
export function createSurveyState() {
  return {
    codexCount: 0,
    codexTotal: CODEX_TOTAL,
    scannedIds: new Set(),
    totalScans: 0,
    totalOreMined: 0,
    totalAnomalies: 0,
    activeScan: null,
    activeBeam: null,
    scanWaves: [],
    popups: [],
    log: [],
    pendingAnomalyEvent: null,
    cameraShake: 0,
    beaconReady: false,
    beaconActivated: false,
    nextLogId: 1,
  };
}

/**
 * Prepend a timestamped entry to the captain's discovery log (capped at 40 entries).
 */
export function addLogEntry(sv, elapsed, title, detail, tone = 'info') {
  if (!sv) return null;
  const timeText = formatMissionTime(elapsed);
  const entry = {
    id: sv.nextLogId++,
    time: timeText,
    timeStr: timeText,
    title,
    detail,
    kind: tone,
    tone,
  };
  sv.log.unshift(entry);
  if (sv.log.length > 40) {
    sv.log.length = 40;
  }
  return entry;
}

/**
 * Spawn an upward-drifting world-space feedback popup (e.g. "+90 星尘").
 */
export function spawnFloatingPopup(sv, x, y, text, color = '#6ef5e4') {
  if (!sv) return;
  sv.popups.push({
    x,
    y,
    text,
    color,
    life: 2.1,
    maxLife: 2.1,
    vy: -30,
  });
}

function emitScanWave(sv, x, y, radius, maxRadius, color, alpha = 0.94) {
  sv.scanWaves.push({ x, y, radius, maxRadius, alpha, color });
}

function collectInteractableTargets(world) {
  if (!world) return [];
  return [...(world.bodies || []), ...(world.anomalies || []), world.beacon].filter(Boolean);
}

function distanceKmBetween(ship, target) {
  if (!ship || !target) return 0;
  return worldUnitsToKm(Math.hypot(target.x - ship.x, target.y - ship.y));
}

/**
 * Apply the permanent ship upgrade perk unlocked by scanning a codex celestial body.
 * Idempotent: will not double-stack multipliers if the perk is already recorded.
 */
export function applyBodyPerk(ship, body) {
  if (!ship || !body) return;
  if (body.perk && Array.isArray(ship.unlockedPerks) && ship.unlockedPerks.includes(body.perk)) {
    return;
  }

  switch (body.id) {
    case 'bailu':
      ship.fuelBurnMult = Math.max(0.45, (ship.fuelBurnMult || 1) * 0.90);
      break;
    case 'chisha':
      ship.oreYieldMult = (ship.oreYieldMult || 1) * 1.20;
      break;
    case 'suixing':
      ship.mineSpeedMult = (ship.mineSpeedMult || 1) * 1.25;
      break;
    case 'canghuan':
      ship.passiveRegen = true;
      break;
    case 'oldport7':
      ship.stationDiscount = true;
      break;
    case 'canglan':
      ship.scanRangeMult = (ship.scanRangeMult || 1) * 1.22;
      break;
    case 'yinghuo':
      ship.refineYieldMult = (ship.refineYieldMult || 1) * 1.25;
      break;
    case 'youlan':
      ship.maxSpeedMult = (ship.maxSpeedMult || 1) * 1.14;
      break;
    default:
      break;
  }

  if (body.perk && Array.isArray(ship.unlockedPerks)) {
    ship.unlockedPerks.push(body.perk);
  }
}

/**
 * Evaluate interaction ranges and available actions for one target relative to the ship.
 */
function evaluateTargetReach(ship, target, sv) {
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const effectiveScanRadius = (target.scanRadius || 0) * (ship.scanRangeMult || 1);
  const inScanRange = target.scanRadius > 0 && dist <= effectiveScanRadius;
  const inMineRange = target.mineRadius > 0 && dist <= target.mineRadius;
  const canCloseup = target.closeupRadius > 0 && dist <= target.closeupRadius;

  const isAnomaly = target.kind === 'anomaly';
  const isBeacon = target.kind === 'beacon';
  const isStar = target.kind === 'star';

  return {
    target,
    dist: Math.round(dist),
    inScanRange,
    inMineRange,
    canCloseup,
    canScan:
      inScanRange &&
      !isStar &&
      ((target.codex && !target.scanned) || (isAnomaly && !target.resolved) || isBeacon),
    canDock: inMineRange && Boolean(target.canTrade),
    canMine: inMineRange && !isAnomaly && !isBeacon && !isStar && (target.oreLeft || 0) > 0,
    canBeacon:
      isBeacon &&
      dist <= Math.max(target.mineRadius || 0, 230) &&
      (sv?.codexCount || 0) >= CODEX_TOTAL,
  };
}

/**
 * Find the nearest celestial body, anomaly, or beacon within interaction range,
 * prioritizing `pref` if it is already reachable.
 */
export function findNearestInteractable(ship, world, pref = null, sv = null) {
  if (!ship || !world) return null;

  if (pref) {
    const preferredReach = evaluateTargetReach(ship, pref, sv);
    if (preferredReach.inScanRange || preferredReach.inMineRange || preferredReach.canCloseup) {
      return preferredReach;
    }
  }

  let closest = null;
  for (const candidate of collectInteractableTargets(world)) {
    const reach = evaluateTargetReach(ship, candidate, sv);
    if (reach.inScanRange || reach.inMineRange || reach.canCloseup) {
      if (!closest || reach.dist < closest.dist) {
        closest = reach;
      }
    }
  }
  return closest;
}

/**
 * Initiate a deep scan on the selected or nearest reachable codex body / anomaly / beacon.
 */
export function triggerDeepScan(ship, world, sv, sel, elapsed, audio, ps) {
  if (!ship || !world || !sv) {
    return { ok: false, reason: 'invalid', message: '' };
  }
  if (sv.activeScan) {
    return { ok: false, reason: 'busy', message: '深度扫描进行中…' };
  }

  const selReach = sel ? evaluateTargetReach(ship, sel, sv) : null;
  const selActionable = Boolean(
    selReach?.inScanRange &&
    sel &&
    ((sel.codex && !sel.scanned) || (sel.kind === 'anomaly' && !sel.resolved) || sel.kind === 'beacon'),
  );
  let target = selActionable ? sel : null;

  if (!target) {
    let bestDist = Infinity;
    for (const candidate of collectInteractableTargets(world)) {
      const reach = evaluateTargetReach(ship, candidate, sv);
      const needsScan =
        (candidate.codex && !candidate.scanned) ||
        (candidate.kind === 'anomaly' && !candidate.resolved);
      if (reach.inScanRange && needsScan && reach.dist < bestDist) {
        bestDist = reach.dist;
        target = candidate;
      }
    }
    if (!target && selReach?.inScanRange) {
      target = sel;
    }
    if (!target) {
      const nearest = findNearestInteractable(ship, world, sel, sv);
      if (nearest?.inScanRange) {
        target = nearest.target;
      }
    }
  }

  if (!target) {
    return { ok: false, reason: 'out_of_range', message: '请飞近天体或异常信号再按 [E]' };
  }
  if (target.kind === 'star') {
    return { ok: false, reason: 'star', message: '主星采氢圈内可自动免费补燃' };
  }

  if (target.kind === 'beacon') {
    const ready = sv.codexCount >= CODEX_TOTAL;
    emitScanWave(sv, target.x, target.y, 42, target.scanRadius, ready ? '#ffd978' : '#6ef5e4', 0.92);
    audio?.playScanStart?.();
    return {
      ok: true,
      isBeacon: true,
      target,
      message: ready
        ? '归雁信标就绪！按 [Space] 跃迁归航'
        : `信标校验：图鉴 ${sv.codexCount}/${CODEX_TOTAL}`,
    };
  }

  if (target.kind === 'anomaly') {
    if (target.resolved) {
      return { ok: false, reason: 'resolved', message: `${target.name} 已归档` };
    }
    sv.activeScan = {
      target,
      progress: 0,
      duration: 0.85,
      x: target.x,
      y: target.y,
    };
    emitScanWave(
      sv,
      target.x,
      target.y,
      18,
      target.scanRadius * 0.9,
      target.highRisk ? '#ffb74d' : '#6ef5e4',
      0.95,
    );
    audio?.playScanStart?.();
    return {
      ok: true,
      target,
      isAnomaly: true,
      message: `破译异常：${target.name}…`,
    };
  }

  if (target.scanned) {
    return { ok: false, reason: 'already_scanned', message: `${target.name} 已录入图鉴` };
  }

  sv.activeScan = {
    target,
    progress: 0,
    duration: 1.45,
    x: target.x,
    y: target.y,
  };
  emitScanWave(sv, ship.x, ship.y, 28, target.scanRadius, '#5ff5e0', 0.92);
  if (ps) {
    emitScanBurst(ps, ship.x, ship.y, '#5ff5e0', 10);
  }
  audio?.playScanStart?.();
  return {
    ok: true,
    target,
    isAnomaly: false,
    message: `深度扫描：${target.name}…`,
  };
}

/**
 * Trigger context-sensitive [Space] action: Homebound Beacon activation,
 * Old Port 7 station refueling trade, or planetary ore extraction.
 */
export function triggerExtractOrDock(ship, world, sv, sel, elapsed, audio, ps) {
  if (!ship || !world || !sv) {
    return { ok: false, action: 'none', message: '' };
  }

  // 1. Prioritize Homebound Beacon warp activation when in range
  const beacon = world.beacon;
  if (beacon && Math.hypot(beacon.x - ship.x, beacon.y - ship.y) <= Math.max(beacon.mineRadius, 230)) {
    if (sv.beaconActivated) {
      return {
        ok: true,
        action: 'beacon_win',
        target: beacon,
        message: '归雁信标已激活，跃迁归航达成！',
      };
    }
    if (sv.codexCount >= CODEX_TOTAL) {
      sv.beaconActivated = true;
      sv.cameraShake = 0.48;
      emitScanWave(sv, beacon.x, beacon.y, 44, 460, '#ffd978', 1.0);
      if (ps) {
        emitScanBurst(ps, beacon.x, beacon.y, '#ffd978', 38);
      }
      addLogEntry(sv, elapsed, '激活：归雁信标跃迁', '8/8 图鉴共振达成，归航开启！', 'beacon');
      audio?.playBeaconWin?.();
      return {
        ok: true,
        action: 'beacon_win',
        target: beacon,
        message: '归雁信标激活，跃迁归航成功！',
      };
    }
    return {
      ok: false,
      action: 'beacon_locked',
      target: beacon,
      message: `需集齐 8/8 图鉴（当前 ${sv.codexCount}/8）`,
    };
  }

  // 2. Locate selected or nearest body within extraction/docking range
  let target =
    sel?.mineRadius && Math.hypot(sel.x - ship.x, sel.y - ship.y) <= sel.mineRadius ? sel : null;

  if (!target) {
    let bestDist = Infinity;
    for (const candidate of [...(world.bodies || []), ...(world.anomalies || [])]) {
      if (!candidate.mineRadius) continue;
      const dist = Math.hypot(candidate.x - ship.x, candidate.y - ship.y);
      if (dist <= candidate.mineRadius && dist < bestDist) {
        bestDist = dist;
        target = candidate;
      }
    }
  }

  if (!target) {
    return { ok: false, action: 'none', message: '请靠近行星、船坞或信标再按 [Space]' };
  }
  if (target.kind === 'anomaly') {
    return { ok: false, action: 'use_scan', target, message: `请按 [E] 扫描「${target.name}」` };
  }

  // 3. Old Port 7 station preferential ore-to-fuel docking trade
  if (target.canTrade && ship.fuel < ship.maxFuel - 0.5) {
    if (ship.ore >= STATION_REFINE_ORE_COST) {
      const trade = refineOreToFuel(ship, true);
      if (trade.ok) {
        sv.activeBeam = {
          target,
          fromX: ship.x,
          fromY: ship.y,
          toX: target.x,
          toY: target.y,
          timer: 0.65,
          duration: 0.65,
          color: '#6ef5e4',
        };
        if (ps) {
          emitMiningSparks(ps, target.x, target.y, ship.x, ship.y, 12);
        }
        addLogEntry(
          sv,
          elapsed,
          `船坞补给：${target.name}`,
          `-${trade.oreCost} 矿石 → +${trade.fuelGain}% 燃料`,
          'mine',
        );
        spawnFloatingPopup(sv, target.x, target.y - target.radius - 16, `+${trade.fuelGain}% 燃料`, '#6ef5e4');
        audio?.playMine?.();
        return {
          ok: true,
          action: 'dock_trade',
          target,
          ...trade,
          message: `船坞补给：+${trade.fuelGain}% 燃料`,
        };
      }
    } else if ((target.oreLeft || 0) <= 0) {
      return {
        ok: false,
        action: 'no_ore',
        target,
        message: `船坞换油需至少 ${STATION_REFINE_ORE_COST} 矿石`,
      };
    }
  }

  // 4. Planetary mineral extraction
  if ((target.oreLeft || 0) <= 0) {
    return { ok: false, action: 'depleted', target, message: `${target.name} 富矿已采尽` };
  }

  const rawExtracted = Math.min(target.oreLeft, Math.round(28 * (ship.mineSpeedMult || 1)));
  const oreGain = Math.max(1, Math.round(rawExtracted * (ship.oreYieldMult || 1)));

  target.oreLeft = Math.max(0, target.oreLeft - rawExtracted);
  if (target.oreLeft === 0) {
    target.mined = true;
  }

  ship.ore = Math.round(ship.ore + oreGain);
  ship.stardust = Math.round(ship.stardust + 12);
  sv.totalOreMined += oreGain;

  sv.activeBeam = {
    target,
    fromX: ship.x,
    fromY: ship.y,
    toX: target.x,
    toY: target.y,
    timer: 0.72,
    duration: 0.72,
    color: '#ffca64',
  };
  sv.cameraShake = Math.max(sv.cameraShake, 0.28);

  if (ps) {
    emitMiningSparks(ps, ship.x, ship.y, target.x, target.y, 14);
  }
  addLogEntry(sv, elapsed, `采集：${target.name}`, `+${oreGain} 矿石 · +12 星尘`, 'mine');
  spawnFloatingPopup(sv, target.x, target.y - target.radius - 16, `+${oreGain} 矿石`, '#ffca64');
  audio?.playMine?.();

  return {
    ok: true,
    action: 'mine',
    target,
    oreGain,
    dustGain: 12,
    message: `采集 ${target.name}：+${oreGain} 矿石`,
  };
}

/**
 * Advance active scan progress, expanding scan waves, floating popups,
 * mining/docking beams, and camera shake decay.
 */
export function updateSurveyActions(ship, world, sv, dt, elapsed, audio, ps) {
  const outcome = { completedBody: null, triggeredAnomaly: null };
  if (!sv) return outcome;

  const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));

  if (sv.cameraShake > 0) {
    sv.cameraShake = Math.max(0, sv.cameraShake - safeDt * 1.45);
  }

  for (let i = sv.scanWaves.length - 1; i >= 0; i -= 1) {
    const wave = sv.scanWaves[i];
    wave.radius += safeDt * Math.max(210, wave.maxRadius * 1.15);
    wave.alpha = Math.max(0, 1 - wave.radius / wave.maxRadius);
    if (wave.radius >= wave.maxRadius || wave.alpha <= 0.02) {
      sv.scanWaves.splice(i, 1);
    }
  }

  for (let i = sv.popups.length - 1; i >= 0; i -= 1) {
    const popup = sv.popups[i];
    popup.y += (popup.vy || -28) * safeDt;
    popup.life -= safeDt;
    if (popup.life <= 0) {
      sv.popups.splice(i, 1);
    }
  }

  if (sv.activeBeam) {
    sv.activeBeam.fromX = ship.x;
    sv.activeBeam.fromY = ship.y;
    sv.activeBeam.toX = sv.activeBeam.target.x;
    sv.activeBeam.toY = sv.activeBeam.target.y;
    sv.activeBeam.timer -= safeDt;
    if (sv.activeBeam.timer <= 0) {
      sv.activeBeam = null;
    }
  }

  const scan = sv.activeScan;
  if (!scan?.target) return outcome;

  const target = scan.target;
  const maxLeash = Math.max(
    (target.scanRadius || 200) * (ship.scanRangeMult || 1) * 1.32,
    target.closeupRadius || 0,
  );
  if (Math.hypot(target.x - ship.x, target.y - ship.y) > maxLeash) {
    target.scanProgress = 0;
    sv.activeScan = null;
    spawnFloatingPopup(sv, ship.x, ship.y - 36, '超出范围，扫描中断', '#ff9868');
    return outcome;
  }

  scan.progress = Math.min(1, scan.progress + safeDt / scan.duration);
  target.scanProgress = scan.progress;
  if (scan.progress < 1) return outcome;

  // Scan finished
  sv.activeScan = null;

  if (target.kind === 'anomaly') {
    sv.pendingAnomalyEvent = target;
    sv.cameraShake = Math.max(sv.cameraShake, 0.24);
    const tint = target.highRisk ? '#ffb74d' : '#6ef5e4';
    emitScanWave(sv, target.x, target.y, 20, 215, tint, 0.95);
    if (ps) {
      emitScanBurst(ps, target.x, target.y, tint, 22);
    }
    addLogEntry(sv, elapsed, `发现异常：${target.name}`, '信号已破译，待舰长抉择', 'anomaly');
    audio?.playDiscovery?.();
    outcome.triggeredAnomaly = target;
    return outcome;
  }

  if (target.codex && !target.scanned) {
    target.scanned = true;
    target.scanProgress = 1;
    sv.scannedIds.add(target.id);
    sv.codexCount = sv.scannedIds.size;
    sv.totalScans += 1;

    ship.stardust = Math.round(ship.stardust + (target.stardustReward || 0));
    if (target.fuelBonus) {
      ship.fuel = Math.min(ship.maxFuel, +(ship.fuel + target.fuelBonus).toFixed(1));
    }

    applyBodyPerk(ship, target);
    sv.cameraShake = Math.max(sv.cameraShake, 0.35);
    emitScanWave(
      sv,
      target.x,
      target.y,
      target.radius * 0.6,
      target.scanRadius * 1.15,
      target.accentColor || '#5ff5e0',
      1.0,
    );
    if (ps) {
      emitScanBurst(ps, target.x, target.y, target.accentColor || '#5ff5e0', 26);
    }
    addLogEntry(
      sv,
      elapsed,
      `录入：${target.name}（${sv.codexCount}/${CODEX_TOTAL}）`,
      `+${target.stardustReward} 星尘 · ${target.perk}`,
      'discovery',
    );
    spawnFloatingPopup(
      sv,
      target.x,
      target.y - target.radius - 18,
      `${target.name} +${target.stardustReward} 星尘`,
      '#6ef5e4',
    );
    audio?.playDiscovery?.();

    if (sv.codexCount >= CODEX_TOTAL && !sv.beaconReady) {
      sv.beaconReady = true;
      addLogEntry(sv, elapsed, '《星尘图鉴》8/8 集齐', '归雁信标已共振，按 [Space] 归航', 'beacon');
    }

    outcome.completedBody = target;
  }

  return outcome;
}

/**
 * Compute a concise, actionable Next Objective directive for the HUD (P2-1).
 * Always returns `{ text, target, distanceKm, tone }`.
 */
export function computeNextObjective(ship, world, sv, sel = null) {
  if (!ship || !world || !sv) {
    return {
      text: '下一步：启动勘测舰航行',
      target: null,
      distanceKm: 0,
      tone: 'info',
    };
  }

  // 1. Victory reached
  if (sv.beaconActivated) {
    return {
      text: '下一步：归雁信标已点亮 · 远航达成',
      target: world.beacon || null,
      distanceKm: 0,
      tone: 'gold',
    };
  }

  // 2. Active anomaly decision awaiting captain input
  if (sv.pendingAnomalyEvent && !sv.pendingAnomalyEvent.resolved) {
    const anomaly = sv.pendingAnomalyEvent;
    return {
      text: `下一步：处理异常「${anomaly.name}」 [1]/[2]`,
      target: anomaly,
      distanceKm: distanceKmBetween(ship, anomaly),
      tone: 'warning',
    };
  }

  // 3. Ongoing scan in progress
  if (sv.activeScan?.target) {
    const scanTarget = sv.activeScan.target;
    const pct = Math.round((sv.activeScan.progress || 0) * 100);
    return {
      text: `下一步：持续扫描「${scanTarget.name}」 ${pct}%`,
      target: scanTarget,
      distanceKm: distanceKmBetween(ship, scanTarget),
      tone: 'discovery',
    };
  }

  // 4. Low fuel warning when cruising below 22%
  if (ship.fuel < 22) {
    if (ship.ore >= ONBOARD_REFINE_ORE_COST) {
      return {
        text: '下一步：燃料告警 · 按 [F] 炼油补燃',
        target: null,
        distanceKm: 0,
        tone: 'warning',
      };
    }
    const station = (world.bodies || []).find((b) => b.id === 'oldport7');
    const star = world.star;
    const useStation =
      station &&
      ship.ore >= STATION_REFINE_ORE_COST &&
      (!star ||
        Math.hypot(station.x - ship.x, station.y - ship.y) <
          Math.hypot(star.x - ship.x, star.y - ship.y));
    const refuelTarget = useStation ? station : star;
    if (refuelTarget) {
      const km = distanceKmBetween(ship, refuelTarget);
      const hint = useStation ? '按 [Space] 船坞换油' : '日冕圈采氢补燃';
      return {
        text: `下一步：赴「${refuelTarget.name}」 ${km} km · ${hint}`,
        target: refuelTarget,
        distanceKm: km,
        tone: 'warning',
      };
    }
  }

  // 5. All 8 codex bodies catalogued — guide player to the Homebound Beacon
  if (sv.codexCount >= CODEX_TOTAL && world.beacon) {
    const beacon = world.beacon;
    const dist = Math.hypot(beacon.x - ship.x, beacon.y - ship.y);
    const km = worldUnitsToKm(dist);
    if (dist <= Math.max(beacon.mineRadius || 230, 230)) {
      return {
        text: '下一步：抵达「归雁信标」 · 按 [Space] 跃迁',
        target: beacon,
        distanceKm: km,
        tone: 'gold',
      };
    }
    return {
      text: `下一步：前往「归雁信标」 ${km} km · 按 [Space] 跃迁`,
      target: beacon,
      distanceKm: km,
      tone: 'gold',
    };
  }

  // 6. Guide to selected unscanned body/anomaly, or nearest remaining codex body
  let nextTarget = null;
  if (
    sel &&
    ((sel.codex && !sel.scanned) || (sel.kind === 'anomaly' && !sel.resolved))
  ) {
    nextTarget = sel;
  } else {
    let bestDist = Infinity;
    for (const body of world.bodies || []) {
      if (body.codex && !body.scanned) {
        const d = Math.hypot(body.x - ship.x, body.y - ship.y);
        if (d < bestDist) {
          bestDist = d;
          nextTarget = body;
        }
      }
    }
  }

  if (nextTarget) {
    const dist = Math.hypot(nextTarget.x - ship.x, nextTarget.y - ship.y);
    const km = worldUnitsToKm(dist);
    const inScan = dist <= (nextTarget.scanRadius || 200) * (ship.scanRangeMult || 1);
    const tone = nextTarget.kind === 'anomaly' ? 'warning' : inScan ? 'discovery' : 'info';

    if (inScan) {
      return {
        text: `下一步：锁定「${nextTarget.name}」 · 按 [E] 扫描`,
        target: nextTarget,
        distanceKm: km,
        tone,
      };
    }
    return {
      text: `下一步：前往「${nextTarget.name}」 ${km} km · 按 [E] 扫描`,
      target: nextTarget,
      distanceKm: km,
      tone,
    };
  }

  return {
    text: '下一步：自由巡航并勘测外环星域',
    target: world.beacon || null,
    distanceKm: distanceKmBetween(ship, world.beacon),
    tone: 'info',
  };
}

/**
 * Calculate the complete voyage settlement score breakdown and captain rank.
 */
export function computeVoyageScore(ship, sv, elapsed) {
  const stardustScore = Math.round((ship?.stardust || 0) * 1.5);
  const codexScore = (sv?.codexCount || 0) * 260;
  const anomalyScore = (sv?.totalAnomalies || 0) * 180;
  const fuelBonus = Math.round((ship?.fuel || 0) * 4);
  const timeBonus = Math.max(0, Math.round(720 - (elapsed || 0) * 1.2));
  const total = stardustScore + codexScore + anomalyScore + fuelBonus + timeBonus;

  let rank = 'C · 见习领航员';
  if (total >= 4200) {
    rank = 'S · 星海拓荒者';
  } else if (total >= 3200) {
    rank = 'A · 资深星图师';
  } else if (total >= 2200) {
    rank = 'B · 远航勘测员';
  }

  return {
    total,
    stardustScore,
    codexScore,
    anomalyScore,
    fuelBonus,
    timeBonus,
    rank,
  };
}
