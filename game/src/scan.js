// Scanning, resource extraction, anomalies, codex tracking, and discovery log.

import { CODEX_TOTAL } from './world.js';
import { refineOreToFuel } from './ship.js';

/** Format mission elapsed seconds as MM:SS. */
export function formatMissionTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Create scan, mining, and discovery log state. */
export function createSurveyState() {
  return {
    codexCount: 0,
    activeScan: null,     // { target, progress, duration, pulseRadius }
    activeBeam: null,     // { target, timer, particles }
    scanWaves: [],        // Expanding radial waves for visual feedback
    popups: [],           // Floating world-space resource popups
    log: [],              // Newest first: { id, timeStr, badge, title, detail, highlight }
    nextLogId: 1,
    totalOreMined: 0,
    totalAnomalies: 0,
  };
}

/** Append an entry to the discovery log (newest at top). */
export function addLogEntry(survey, elapsedSeconds, badge, title, detail, highlight = false) {
  if (highlight) {
    for (const item of survey.log) item.highlight = false;
  }
  survey.log.unshift({
    id: survey.nextLogId++,
    timeStr: formatMissionTime(elapsedSeconds),
    badge,
    title,
    detail,
    highlight,
  });
  if (survey.log.length > 26) survey.log.pop();
}

/** Spawn a floating resource / discovery text popup in world coordinates. */
export function spawnPopup(survey, x, y, text, color = '#5ff5e0') {
  survey.popups.push({
    x,
    y,
    vy: -28,
    text,
    color,
    life: 2.2,
    maxLife: 2.2,
  });
}

/** Apply tactical discovery perk to ship stats when a body is scanned. */
export function applyBodyPerk(ship, body) {
  switch (body.id) {
    case 'bailu':
      ship.bonuses.fuelEfficiency *= 0.92;
      break;
    case 'chisha':
      ship.bonuses.mineYieldMult *= 1.15;
      break;
    case 'suixing':
      ship.bonuses.mineSpeedMult *= 1.25;
      break;
    case 'canghuan':
      ship.bonuses.passiveFuelRegen += 0.45;
      break;
    case 'canglan':
      ship.bonuses.scanRangeMult *= 1.2;
      break;
    case 'yinghuo':
      ship.bonuses.refineMult *= 1.2;
      break;
    case 'youlan':
      ship.bonuses.maxSpeedMult *= 1.12;
      break;
    default:
      break;
  }
}

/** Find the closest interactable body/anomaly/beacon within scan range of the ship. */
export function findNearestInteractable(world, ship, preferredTarget = null) {
  const rangeMult = ship.bonuses.scanRangeMult;
  const candidates = [
    ...world.bodies,
    world.beacon,
    ...world.anomalies.filter((a) => !a.resolved),
  ];

  // Give slight priority to the player's currently selected target if in range
  if (preferredTarget) {
    const d = Math.hypot(preferredTarget.x - ship.x, preferredTarget.y - ship.y);
    if (d <= preferredTarget.scanRadius * rangeMult + 20) {
      return { target: preferredTarget, dist: d };
    }
  }

  let best = null;
  let bestDist = Infinity;
  for (const obj of candidates) {
    const d = Math.hypot(obj.x - ship.x, obj.y - ship.y);
    if (d <= obj.scanRadius * rangeMult && d < bestDist) {
      best = obj;
      bestDist = d;
    }
  }
  return best ? { target: best, dist: bestDist } : null;
}

/** Trigger an active radar scan toward the nearest unscanned body or anomaly. */
export function triggerScan(world, ship, survey, elapsed, audio, selectedTarget) {
  if (survey.activeScan) return { started: false, message: '扫描正在进行中' };

  const found = findNearestInteractable(world, ship, selectedTarget);
  if (!found) {
    // Emit an empty pulse wave so the player always sees scanner feedback
    survey.scanWaves.push({
      x: ship.x,
      y: ship.y,
      radius: 14,
      maxRadius: 185 * ship.bonuses.scanRangeMult,
      life: 1.0,
      color: '#57d8ff',
    });
    if (audio) audio.playScanPing(false);
    return { started: false, message: '扫描范围内无目标，请靠近天体或异常点' };
  }

  const target = found.target;
  if (target.kind === 'beacon') {
    survey.scanWaves.push({
      x: ship.x,
      y: ship.y,
      radius: 16,
      maxRadius: 240,
      life: 1.0,
      color: '#5ff5e0',
    });
    if (audio) audio.playScanPing(true);
    const remain = CODEX_TOTAL - survey.codexCount;
    const msg =
      remain === 0
        ? '归雁信标共振就绪！按空格启动跃迁结算'
        : `归雁信标响应中（尚有 ${remain} 处星体未录图鉴，亦可按空格提前归航）`;
    addLogEntry(survey, elapsed, '信标', '扫描：归雁信标', msg, true);
    return { started: false, message: msg };
  }

  if (target.kind === 'anomaly' && target.resolved) {
    return { started: false, message: '该异常信号已解析完毕' };
  }
  if (target.codex && target.scanned) {
    return { started: false, message: `${target.name} 已录入《星尘图鉴》` };
  }

  survey.activeScan = {
    target,
    progress: 0,
    duration: target.kind === 'anomaly' ? 1.15 : 1.55,
  };
  survey.scanWaves.push({
    x: ship.x,
    y: ship.y,
    radius: 18,
    maxRadius: found.dist + target.radius + 55,
    life: 1.0,
    color: '#5ff5e0',
  });
  if (audio) audio.playScanPing(true);
  return { started: true, target };
}

/** Complete an active scan, applying rewards, codex increment, perks, and log entry. */
function completeScan(ship, survey, target, elapsed, audio) {
  if (target.kind === 'anomaly') {
    target.resolved = true;
    survey.totalAnomalies += 1;
    ship.stardust += target.stardust;
    ship.ore += target.ore;
    ship.fuel = Math.max(4, Math.min(ship.maxFuel, ship.fuel + target.fuel));
    if (target.subkind === 'relic') {
      ship.bonuses.scanRangeMult *= 1.15;
    }
    const deltaParts = [];
    if (target.ore > 0) deltaParts.push(`+${target.ore} 矿石`);
    if (target.stardust > 0) deltaParts.push(`+${target.stardust} 星尘`);
    if (target.fuel > 0) deltaParts.push(`+${target.fuel} 燃料`);
    if (target.fuel < 0) deltaParts.push(`${target.fuel} 燃料`);

    const detail = `${target.desc}（${deltaParts.join(' ')}）`;
    addLogEntry(survey, elapsed, '异常', `解析：${target.name}`, detail, true);
    spawnPopup(survey, target.x, target.y - 26, deltaParts.join('  '), target.primaryColor);
    if (audio) audio.playDiscovery();
    return;
  }

  // Core Codex celestial body
  target.scanned = true;
  target.scanProgress = 1;
  survey.codexCount += 1;
  ship.stardust += target.stardustReward;
  const bonusOre = Math.round(target.oreYield * 0.45 * ship.bonuses.mineYieldMult);
  ship.ore += bonusOre;
  survey.totalOreMined += bonusOre;
  if (target.fuelBonus > 0) {
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + target.fuelBonus);
  }
  applyBodyPerk(ship, target);

  const rewardText = `+${bonusOre} 矿石  +${target.stardustReward} 星尘` +
    (target.fuelBonus > 0 ? `  +${target.fuelBonus} 燃料` : '');
  const title = `发现：${target.subtitle}「${target.name}」`;
  const detail = `${target.trait}，${rewardText} · ${target.perk}`;

  addLogEntry(survey, elapsed, '发现', title, detail, true);
  spawnPopup(survey, target.x, target.y - target.radius - 14, rewardText, '#5ff5e0');
  survey.scanWaves.push({
    x: target.x,
    y: target.y,
    radius: target.radius,
    maxRadius: target.radius + 145,
    life: 1.0,
    color: target.primaryColor,
  });
  if (audio) audio.playDiscovery();
}

/** Trigger mining / station docking / beacon activation (Space key). */
export function triggerMineOrDock(world, ship, survey, elapsed, audio, selectedTarget) {
  const found = findNearestInteractable(world, ship, selectedTarget);
  if (!found) {
    return { action: 'none', message: '请靠近行星、空间站或信标后再按空格采集/对接' };
  }

  const { target, dist } = found;
  if (dist > target.mineRadius + 24) {
    return { action: 'too_far', message: `距离「${target.name}」过远，请再靠近一些` };
  }

  // Beacon endgame docking
  if (target.kind === 'beacon') {
    target.activated = true;
    if (audio) audio.playDiscovery();
    addLogEntry(
      survey,
      elapsed,
      '归航',
      '抵达：归雁信标',
      `跃迁灯塔已激活，图鉴进度 ${survey.codexCount}/${CODEX_TOTAL}`,
      true
    );
    return { action: 'beacon_win' };
  }

  // Anomaly immediate interaction if close
  if (target.kind === 'anomaly' && !target.resolved) {
    completeScan(ship, survey, target, elapsed, audio);
    return { action: 'anomaly' };
  }

  // Station trade / refuel docking
  if (target.canTrade && target.oreLeft <= 0) {
    const res = refineOreToFuel(ship, true);
    if (res.ok) {
      if (audio) audio.playMine();
      spawnPopup(survey, target.x, target.y - 45, `+${res.fuelGain} 燃料  -${res.oreCost} 矿石`, '#f6c25b');
      addLogEntry(
        survey,
        elapsed,
        '对接',
        '补给：旧港七号船坞',
        `以 ${res.oreCost} 矿石换取 ${res.fuelGain} 单位高纯推进剂`,
        true
      );
      return { action: 'trade', message: `船坞补给 +${res.fuelGain} 燃料` };
    }
    // Trade surplus ore for stardust if fuel is already full
    if (ship.ore >= 20) {
      ship.ore -= 20;
      ship.stardust += 45;
      if (audio) audio.playMine();
      spawnPopup(survey, target.x, target.y - 45, '+45 星尘  -20 矿石', '#5ff5e0');
      addLogEntry(survey, elapsed, '贸易', '贸易：旧港七号', '出售 20 矿石，换得 +45 星尘', true);
      return { action: 'trade', message: '出售矿石 +45 星尘' };
    }
    return { action: 'trade_fail', message: res.reason };
  }

  // Planetary / asteroid mining
  if (target.codex && target.oreLeft > 0) {
    const batch = Math.min(target.oreLeft, Math.round(28 * ship.bonuses.mineYieldMult));
    target.oreLeft = Math.max(0, target.oreLeft - batch);
    ship.ore += batch;
    survey.totalOreMined += batch;

    // Small fuel harvest from gas giants / frost worlds / stations
    let fuelPick = 0;
    if (target.kind === 'ringed_giant' || target.kind === 'frost' || target.kind === 'station') {
      fuelPick = 10;
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + fuelPick);
    }

    survey.activeBeam = {
      target,
      timer: 0.65,
      color: target.primaryColor,
    };
    const msg = `+${batch} 矿石` + (fuelPick > 0 ? `  +${fuelPick} 燃料` : '');
    spawnPopup(survey, target.x, target.y - target.radius - 10, msg, '#f6c25b');
    addLogEntry(
      survey,
      elapsed,
      '采集',
      `采集：${target.name}`,
      `矿束提取 ${msg}（剩余矿脉 ${target.oreLeft}）`,
      false
    );
    if (audio) audio.playMine();
    return { action: 'mined', message: `采集成功：${msg}` };
  }

  return { action: 'empty', message: `${target.name} 表面矿脉已采集完毕` };
}

/** Update ongoing scan progress, scan waves, mining beam, and floating popups. */
export function updateSurvey(world, ship, survey, elapsed, dt, audio) {
  if (survey.activeScan) {
    const { target, duration } = survey.activeScan;
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const maxRange = target.scanRadius * ship.bonuses.scanRangeMult + 45;
    if (dist > maxRange) {
      survey.activeScan = null;
      spawnPopup(survey, ship.x, ship.y - 26, '扫描中断：超出距离', '#ff7b6b');
    } else {
      survey.activeScan.progress += dt / duration;
      if (target.codex) target.scanProgress = Math.min(1, survey.activeScan.progress);
      if (survey.activeScan.progress >= 1) {
        survey.activeScan = null;
        completeScan(ship, survey, target, elapsed, audio);
      }
    }
  }

  if (survey.activeBeam) {
    survey.activeBeam.timer -= dt;
    if (survey.activeBeam.timer <= 0) survey.activeBeam = null;
  }

  for (let i = survey.scanWaves.length - 1; i >= 0; i--) {
    const w = survey.scanWaves[i];
    w.life -= dt * 0.95;
    w.radius += (w.maxRadius - w.radius) * Math.min(1, dt * 4.5);
    if (w.life <= 0) survey.scanWaves.splice(i, 1);
  }

  for (let i = survey.popups.length - 1; i >= 0; i--) {
    const p = survey.popups[i];
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) survey.popups.splice(i, 1);
  }
}

/** Calculate final voyage score and explorer rank for the endgame screen. */
export function computeVoyageScore(ship, survey, elapsedSeconds) {
  const codexPoints = survey.codexCount * 400;
  const fullBonus = survey.codexCount >= CODEX_TOTAL ? 800 : 0;
  const resourcePoints = Math.round(ship.stardust * 2 + ship.ore * 1.5 + ship.fuel * 6);
  const timeBonus = Math.max(0, Math.round(900 - elapsedSeconds * 2.2));
  const total = codexPoints + fullBonus + resourcePoints + timeBonus;

  let grade = 'B';
  let title = '见习航行者';
  if (survey.codexCount >= CODEX_TOTAL && total >= 5200) {
    grade = 'S+';
    title = '星海传奇领航员';
  } else if (survey.codexCount >= 6 && total >= 4000) {
    grade = 'S';
    title = '黄金星图勘测官';
  } else if (survey.codexCount >= 4) {
    grade = 'A';
    title = '深空远航先驱';
  }

  return { total, codexPoints, fullBonus, resourcePoints, timeBonus, grade, title };
}
