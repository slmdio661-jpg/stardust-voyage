// Deep scanning, extraction, station docking, anomaly scan handoff, and survey log state.
import { CODEX_TOTAL } from './world.js';
import { refineOreToFuel } from './ship.js';
import { emitMiningSparks, emitScanBurst } from './particles.js';

export const formatMissionTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const createSurveyState = () => ({
  codexCount: 0, codexTotal: CODEX_TOTAL, scannedIds: new Set(), totalScans: 0, totalOreMined: 0, totalAnomalies: 0,
  activeScan: null, activeBeam: null, scanWaves: [], popups: [], log: [],
  pendingAnomalyEvent: null, cameraShake: 0, beaconReady: false, beaconActivated: false, nextLogId: 1,
});

export function addLogEntry(sv, elapsed, title, detail, tone = 'info') {
  if (!sv) return null;
  const time = formatMissionTime(elapsed);
  const e = { id: sv.nextLogId++, time, timeStr: time, title, detail, kind: tone, tone };
  sv.log.unshift(e);
  if (sv.log.length > 40) sv.log.length = 40;
  return e;
}

export const spawnFloatingPopup = (sv, x, y, text, color = '#6ef5e4') => sv?.popups.push({ x, y, text, color, life: 2.1, maxLife: 2.1, vy: -30 });
const wave = (sv, x, y, radius, maxRadius, color, alpha = 0.94) => sv.scanWaves.push({ x, y, radius, maxRadius, alpha, color });
const targetsOf = (w) => [...(w.bodies || []), ...(w.anomalies || []), w.beacon].filter(Boolean);

export function applyBodyPerk(ship, b) {
  if (!ship || !b) return;
  ({
    bailu: () => { ship.fuelBurnMult *= 0.9; }, chisha: () => { ship.oreYieldMult *= 1.2; },
    suixing: () => { ship.mineSpeedMult *= 1.25; }, canghuan: () => { ship.passiveRegen = true; },
    oldport7: () => { ship.stationDiscount = true; }, canglan: () => { ship.scanRangeMult *= 1.22; },
    yinghuo: () => { ship.refineYieldMult *= 1.25; }, youlan: () => { ship.maxSpeedMult *= 1.14; },
  })[b.id]?.();
  if (b.perk && !ship.unlockedPerks.includes(b.perk)) ship.unlockedPerks.push(b.perk);
}

function evalReach(ship, t, sv) {
  const dist = Math.hypot(t.x - ship.x, t.y - ship.y);
  const inScanRange = t.scanRadius > 0 && dist <= t.scanRadius * (ship.scanRangeMult || 1);
  const inMineRange = t.mineRadius > 0 && dist <= t.mineRadius;
  const canCloseup = t.closeupRadius > 0 && dist <= t.closeupRadius;
  const isA = t.kind === 'anomaly', isB = t.kind === 'beacon', isS = t.kind === 'star';
  return {
    target: t, dist: Math.round(dist), inScanRange, inMineRange, canCloseup,
    canScan: inScanRange && !isS && ((t.codex && !t.scanned) || (isA && !t.resolved) || isB),
    canDock: inMineRange && Boolean(t.canTrade),
    canMine: inMineRange && !isA && !isB && !isS && (t.oreLeft || 0) > 0,
    canBeacon: isB && dist <= Math.max(t.mineRadius || 0, 225) && (sv?.codexCount || 0) >= CODEX_TOTAL,
  };
}

export function findNearestInteractable(ship, world, pref = null, sv = null) {
  if (!ship || !world) return null;
  if (pref) { const p = evalReach(ship, pref, sv); if (p.inScanRange || p.inMineRange || p.canCloseup) return p; }
  let best = null;
  for (const item of targetsOf(world)) {
    const i = evalReach(ship, item, sv);
    if ((i.inScanRange || i.inMineRange || i.canCloseup) && (!best || i.dist < best.dist)) best = i;
  }
  return best;
}

export function triggerDeepScan(ship, world, sv, sel, elapsed, audio, ps) {
  if (!ship || !world || !sv) return { ok: false, reason: 'invalid', message: '' };
  if (sv.activeScan) return { ok: false, reason: 'busy', message: '深度扫描进行中…' };

  let t = sel && evalReach(ship, sel, sv).inScanRange ? sel : null;
  if (!t) {
    let bestD = Infinity;
    for (const item of targetsOf(world)) {
      const i = evalReach(ship, item, sv);
      if (i.inScanRange && ((item.codex && !item.scanned) || (item.kind === 'anomaly' && !item.resolved)) && i.dist < bestD) { bestD = i.dist; t = item; }
    }
    if (!t) { const n = findNearestInteractable(ship, world, sel, sv); if (n?.inScanRange) t = n.target; }
  }
  if (!t) return { ok: false, reason: 'out_of_range', message: '请飞近天体或异常信号再按 [E]' };
  if (t.kind === 'star') return { ok: false, reason: 'star', message: '主星采氢圈内可自动免费补燃' };
  if (t.kind === 'beacon') {
    const ready = sv.codexCount >= CODEX_TOTAL;
    wave(sv, t.x, t.y, 40, t.scanRadius, ready ? '#ffd978' : '#6ef5e4', 0.9);
    audio?.playScanStart?.();
    return { ok: true, isBeacon: true, target: t, message: ready ? '归雁信标就绪！按 [Space] 跃迁归航' : `信标校验：图鉴 ${sv.codexCount}/${CODEX_TOTAL}` };
  }
  if (t.kind === 'anomaly') {
    if (t.resolved) return { ok: false, reason: 'resolved', message: `${t.name} 已归档` };
    sv.activeScan = { target: t, progress: 0, duration: 0.85, x: t.x, y: t.y };
    wave(sv, t.x, t.y, 18, t.scanRadius * 0.9, t.highRisk ? '#ffb74d' : '#6ef5e4', 0.95);
    audio?.playScanStart?.();
    return { ok: true, target: t, isAnomaly: true, message: `破译异常：${t.name}…` };
  }
  if (t.scanned) return { ok: false, reason: 'already_scanned', message: `${t.name} 已录入图鉴` };
  sv.activeScan = { target: t, progress: 0, duration: 1.45, x: t.x, y: t.y };
  wave(sv, ship.x, ship.y, 26, t.scanRadius, '#5ff5e0', 0.92);
  if (ps) emitScanBurst(ps, ship.x, ship.y, '#5ff5e0', 10);
  audio?.playScanStart?.();
  return { ok: true, target: t, isAnomaly: false, message: `深度扫描：${t.name}…` };
}

export function triggerExtractOrDock(ship, world, sv, sel, elapsed, audio, ps) {
  if (!ship || !world || !sv) return { ok: false, action: 'none', message: '' };
  const bc = world.beacon;
  if (bc && Math.hypot(bc.x - ship.x, bc.y - ship.y) <= Math.max(bc.mineRadius, 230)) {
    if (sv.codexCount >= CODEX_TOTAL) {
      sv.beaconActivated = true; sv.cameraShake = 0.45;
      wave(sv, bc.x, bc.y, 40, 420, '#ffd978', 1);
      if (ps) emitScanBurst(ps, bc.x, bc.y, '#ffd978', 36);
      addLogEntry(sv, elapsed, '激活：归雁信标跃迁', '8/8 图鉴共振达成，归航开启！', 'beacon');
      audio?.playBeaconWin?.();
      return { ok: true, action: 'beacon_win', target: bc, message: '归雁信标激活，跃迁归航成功！' };
    }
    return { ok: false, action: 'beacon_locked', target: bc, message: `需集齐 8/8 图鉴（当前 ${sv.codexCount}/8）` };
  }

  let t = sel?.mineRadius && Math.hypot(sel.x - ship.x, sel.y - ship.y) <= sel.mineRadius ? sel : null;
  if (!t) {
    let bestD = Infinity;
    for (const b of [...(world.bodies || []), ...(world.anomalies || [])]) {
      const d = b.mineRadius ? Math.hypot(b.x - ship.x, b.y - ship.y) : Infinity;
      if (d <= b.mineRadius && d < bestD) { bestD = d; t = b; }
    }
  }
  if (!t) return { ok: false, action: 'none', message: '请靠近行星、船坞或信标再按 [Space]' };
  if (t.kind === 'anomaly') return { ok: false, action: 'use_scan', target: t, message: `请按 [E] 扫描「${t.name}」` };

  if (t.canTrade && ship.fuel < ship.maxFuel - 1 && ship.ore >= 15) {
    const tr = refineOreToFuel(ship, true);
    if (tr.ok) {
      sv.activeBeam = { target: t, fromX: ship.x, fromY: ship.y, toX: t.x, toY: t.y, timer: 0.65, duration: 0.65, color: '#6ef5e4' };
      if (ps) emitMiningSparks(ps, t.x, t.y, ship.x, ship.y, 12);
      addLogEntry(sv, elapsed, `船坞补给：${t.name}`, `-${tr.oreCost} 矿石 → +${tr.fuelGain}% 燃料`, 'mine');
      spawnFloatingPopup(sv, t.x, t.y - t.radius - 16, `+${tr.fuelGain}% 燃料`, '#6ef5e4');
      audio?.playMine?.();
      return { ok: true, action: 'dock_trade', target: t, ...tr, message: `船坞补给：+${tr.fuelGain}% 燃料` };
    }
  }
  if ((t.oreLeft || 0) <= 0) return { ok: false, action: 'depleted', target: t, message: `${t.name} 富矿已采尽` };

  const raw = Math.min(t.oreLeft, Math.round(28 * (ship.mineSpeedMult || 1)));
  const oreGain = Math.max(1, Math.round(raw * (ship.oreYieldMult || 1)));
  t.oreLeft = Math.max(0, t.oreLeft - raw); if (!t.oreLeft) t.mined = true;
  ship.ore = Math.round(ship.ore + oreGain); ship.stardust = Math.round(ship.stardust + 12); sv.totalOreMined += oreGain;
  sv.activeBeam = { target: t, fromX: ship.x, fromY: ship.y, toX: t.x, toY: t.y, timer: 0.72, duration: 0.72, color: '#ffca64' };
  sv.cameraShake = Math.max(sv.cameraShake, 0.28);
  if (ps) emitMiningSparks(ps, ship.x, ship.y, t.x, t.y, 14);
  addLogEntry(sv, elapsed, `采集：${t.name}`, `+${oreGain} 矿石 · +12 星尘`, 'mine');
  spawnFloatingPopup(sv, t.x, t.y - t.radius - 16, `+${oreGain} 矿石`, '#ffca64');
  audio?.playMine?.();
  return { ok: true, action: 'mine', target: t, oreGain, dustGain: 12, message: `采集 ${t.name}：+${oreGain} 矿石` };
}

export function updateSurveyActions(ship, world, sv, dt, elapsed, audio, ps) {
  const out = { completedBody: null, triggeredAnomaly: null };
  if (!sv) return out;
  const sDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
  if (sv.cameraShake > 0) sv.cameraShake = Math.max(0, sv.cameraShake - sDt * 1.45);
  for (let i = sv.scanWaves.length - 1; i >= 0; i--) {
    const w = sv.scanWaves[i]; w.radius += sDt * Math.max(210, w.maxRadius * 1.15); w.alpha = Math.max(0, 1 - w.radius / w.maxRadius);
    if (w.radius >= w.maxRadius || w.alpha <= 0.02) sv.scanWaves.splice(i, 1);
  }
  for (let i = sv.popups.length - 1; i >= 0; i--) {
    const p = sv.popups[i]; p.y += (p.vy || -28) * sDt; p.life -= sDt;
    if (p.life <= 0) sv.popups.splice(i, 1);
  }
  if (sv.activeBeam) {
    Object.assign(sv.activeBeam, { fromX: ship.x, fromY: ship.y, toX: sv.activeBeam.target.x, toY: sv.activeBeam.target.y });
    if ((sv.activeBeam.timer -= sDt) <= 0) sv.activeBeam = null;
  }

  const scan = sv.activeScan;
  if (!scan?.target) return out;
  const t = scan.target;
  if (Math.hypot(t.x - ship.x, t.y - ship.y) > Math.max((t.scanRadius || 200) * (ship.scanRangeMult || 1) * 1.32, t.closeupRadius || 0)) {
    t.scanProgress = 0; sv.activeScan = null;
    spawnFloatingPopup(sv, ship.x, ship.y - 34, '超出范围，扫描中断', '#ff9868');
    return out;
  }
  scan.progress = Math.min(1, scan.progress + sDt / scan.duration); t.scanProgress = scan.progress;
  if (scan.progress < 1) return out;

  sv.activeScan = null;
  if (t.kind === 'anomaly') {
    sv.pendingAnomalyEvent = t; sv.cameraShake = Math.max(sv.cameraShake, 0.24);
    const col = t.highRisk ? '#ffb74d' : '#6ef5e4';
    wave(sv, t.x, t.y, 20, 210, col, 0.95);
    if (ps) emitScanBurst(ps, t.x, t.y, col, 22);
    addLogEntry(sv, elapsed, `发现异常：${t.name}`, '信号已破译，待舰长抉择', 'anomaly');
    audio?.playDiscovery?.(); out.triggeredAnomaly = t; return out;
  }
  if (t.codex && !t.scanned) {
    t.scanned = true; t.scanProgress = 1; sv.scannedIds.add(t.id); sv.codexCount = sv.scannedIds.size; sv.totalScans += 1;
    ship.stardust = Math.round(ship.stardust + (t.stardustReward || 0));
    if (t.fuelBonus) ship.fuel = Math.min(ship.maxFuel, +(ship.fuel + t.fuelBonus).toFixed(1));
    applyBodyPerk(ship, t); sv.cameraShake = Math.max(sv.cameraShake, 0.35);
    wave(sv, t.x, t.y, t.radius * 0.6, t.scanRadius * 1.15, t.accentColor || '#5ff5e0', 1);
    if (ps) emitScanBurst(ps, t.x, t.y, t.accentColor || '#5ff5e0', 26);
    addLogEntry(sv, elapsed, `录入：${t.name}（${sv.codexCount}/${CODEX_TOTAL}）`, `+${t.stardustReward} 星尘 · ${t.perk}`, 'discovery');
    spawnFloatingPopup(sv, t.x, t.y - t.radius - 18, `${t.name} +${t.stardustReward} 星尘`, '#6ef5e4');
    audio?.playDiscovery?.();
    if (sv.codexCount >= CODEX_TOTAL && !sv.beaconReady) {
      sv.beaconReady = true;
      addLogEntry(sv, elapsed, '《星尘图鉴》8/8 集齐', '归雁信标已共振，按 [Space] 归航', 'beacon');
    }
    out.completedBody = t;
  }
  return out;
}

export function computeVoyageScore(ship, sv, elapsed) {
  const stardustScore = Math.round((ship?.stardust || 0) * 1.5), codexScore = (sv?.codexCount || 0) * 260;
  const anomalyScore = (sv?.totalAnomalies || 0) * 180, fuelBonus = Math.round((ship?.fuel || 0) * 4);
  const timeBonus = Math.max(0, Math.round(720 - (elapsed || 0) * 1.2));
  const total = stardustScore + codexScore + anomalyScore + fuelBonus + timeBonus;
  const rank = total >= 4200 ? 'S · 星海拓荒者' : total >= 3200 ? 'A · 资深星图师' : total >= 2200 ? 'B · 远航勘测员' : 'C · 见习领航员';
  return { total, stardustScore, codexScore, anomalyScore, fuelBonus, timeBonus, rank };
}
