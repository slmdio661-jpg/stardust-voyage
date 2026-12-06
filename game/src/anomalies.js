/**
 * 《星尘远航 · Stardust Voyage》 v3 — Deep-Space Anomalies & Tactical Choices
 *
 * Defines 6 deterministic anomaly sites across the star system (including
 * 「旧哨三号」 derelict station on the solar flare fringe), animates beacon
 * pulses, and resolves two-way captain decisions into resources, ship perks,
 * and discovery log entries.
 */

import { addLogEntry, spawnFloatingPopup } from './scan.js';

function rotateOffset(x, y, angle) {
  if (!angle) return { x, y };
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  return {
    x: x * cosA - y * sinA,
    y: x * sinA + y * cosA,
  };
}

function findHazardById(hazards, id) {
  return (hazards || []).find((zone) => zone.id === id) || null;
}

function createChoiceOption({
  key,
  label,
  effectHint,
  accent,
  ore = 0,
  fuel = 0,
  stardust = 0,
  perk = null,
  perkLabel = '',
  logTitle,
  logDetail,
}) {
  return {
    key,
    label,
    effectHint,
    accent,
    reward: { ore, fuel, stardust, perk, perkLabel },
    logTitle,
    logDetail,
  };
}

function createAnomalySite(rng, config) {
  return {
    id: config.id,
    kind: 'anomaly',
    subkind: config.subkind,
    name: config.name,
    subtitle: config.subtitle,
    x: Math.round(config.position.x),
    y: Math.round(config.position.y),
    radius: 26,
    scanRadius: 192,
    mineRadius: 138,
    primaryColor: config.primaryColor,
    glowColor: config.glowColor,
    highRisk: Boolean(config.highRisk),
    riskLabel: config.highRisk ? '高危高回报' : '深空异常信号',
    resolved: false,
    pulsePhase: rng() * Math.PI * 2,
    eventTitle: config.eventTitle,
    eventSummary: config.eventSummary,
    eventTag: config.eventTag,
    choices: config.choices,
  };
}

/**
 * Apply permanent upgrade perks granted by anomaly research / salvage choices.
 */
function grantAnomalyPerk(ship, perkKey, perkLabel) {
  if (!ship || !perkKey) return;

  switch (perkKey) {
    case 'scanRange':
      ship.scanRangeMult = Math.min(2.4, (ship.scanRangeMult || 1) * 1.18);
      break;
    case 'fuelEfficiency':
      ship.fuelBurnMult = Math.max(0.45, (ship.fuelBurnMult || 1) * 0.88);
      break;
    case 'maxSpeed':
      ship.maxSpeedMult = Math.min(1.85, (ship.maxSpeedMult || 1) * 1.12);
      break;
    case 'oreYield':
      ship.oreYieldMult = Math.min(2.5, (ship.oreYieldMult || 1) * 1.18);
      break;
    case 'refineYield':
      ship.refineYieldMult = Math.min(2.5, (ship.refineYieldMult || 1) * 1.22);
      break;
    default:
      break;
  }

  if (perkLabel && Array.isArray(ship.unlockedPerks) && !ship.unlockedPerks.includes(perkLabel)) {
    ship.unlockedPerks.push(perkLabel);
  }
}

/**
 * Create the 6 deterministic anomaly sites anchored near hazard borders and trade lanes.
 */
export function createAnomalies(rng, bodies, hazards) {
  const yinghuo = (bodies || []).find((body) => body.id === 'yinghuo');
  const systemSpin = yinghuo ? Math.atan2(yinghuo.y, yinghuo.x) - 1.44 : 0;

  const flareCorona = findHazardById(hazards, 'flare_corona');
  const flareInner = findHazardById(hazards, 'flare_inner_arc');
  const gravityAbyss = findHazardById(hazards, 'gravity_abyss');
  const asteroidOuter = findHazardById(hazards, 'asteroid_outer');

  return [
    createAnomalySite(rng, {
      id: 'anomaly_derelict',
      subkind: 'derelict_station',
      name: '废弃勘测站残骸',
      subtitle: '高危富矿异常',
      position: flareCorona
        ? { x: flareCorona.x + 130, y: flareCorona.y - 150 }
        : rotateOffset(685, 1975, systemSpin),
      primaryColor: '#ffb74d',
      glowColor: 'rgba(255, 168, 66, 0.58)',
      highRisk: true,
      eventTitle: '发现废弃勘测站「旧哨三号」',
      eventSummary:
        '残骸滞留在耀斑带边缘，密封货舱留有高纯度晶矿与备用液氢，黑匣子仍在播发未解密的深空星图。抉择下一步行动：',
      eventTag: '高危抉择事件',
      choices: [
        createChoiceOption({
          key: '1',
          label: '打捞货舱富矿与备用燃料',
          effectHint: '+65 矿石 · +18% 燃料 · 立即缓解燃油紧张',
          accent: 'amber',
          ore: 65,
          fuel: 18,
          stardust: 35,
          logTitle: '打捞：旧哨三号货舱',
          logDetail: '冒险截获 +65 矿石、+18% 燃料，续航危机解除',
        }),
        createChoiceOption({
          key: '2',
          label: '深度解码黑匣子录入图鉴',
          effectHint: '+145 星尘 · 永久扫描半径 +18% · 录入异常档案',
          accent: 'cyan',
          ore: 10,
          stardust: 145,
          perk: 'scanRange',
          perkLabel: '扫描半径 +18%',
          logTitle: '解码：旧哨三号黑匣子',
          logDetail: '+145 星尘，扫描仪波束永久增幅 +18%',
        }),
      ],
    }),

    createAnomalySite(rng, {
      id: 'anomaly_flare_pod',
      subkind: 'flare_ore_pod',
      name: '耀斑边缘富矿囊',
      subtitle: '高热晶矿裂隙',
      position: flareInner
        ? { x: flareInner.x + 155, y: flareInner.y + 135 }
        : rotateOffset(-605, -115, systemSpin),
      primaryColor: '#ff8a50',
      glowColor: 'rgba(255, 122, 68, 0.56)',
      highRisk: true,
      eventTitle: '捕获耀斑边缘「炽晶富矿囊」',
      eventSummary:
        '日冕高能流将漂浮岩壳炙烤出致密炽晶矿脉，外壳极不稳定，仅够执行一次定向切割或热能催化。抉择方案：',
      eventTag: '高危抉择事件',
      choices: [
        createChoiceOption({
          key: '1',
          label: '强切晶核并紧急提取炽晶矿',
          effectHint: '+80 矿石 · +40 星尘 · 永久采矿产量 +18%',
          accent: 'amber',
          ore: 80,
          stardust: 40,
          perk: 'oreYield',
          perkLabel: '炽晶增产 +18%',
          logTitle: '强切：炽晶富矿囊',
          logDetail: '高热抢采 +80 矿石，采矿产量永久提升 +18%',
        }),
        createChoiceOption({
          key: '2',
          label: '引导耀斑热流完成裂解补燃',
          effectHint: '+26% 燃料 · +95 星尘 · 炼油转化 +22%',
          accent: 'cyan',
          fuel: 26,
          stardust: 95,
          perk: 'refineYield',
          perkLabel: '裂解炼油 +22%',
          logTitle: '补燃：耀斑热流催化',
          logDetail: '裂解补给 +26% 燃料与 +95 星尘，炼油效率 +22%',
        }),
      ],
    }),

    createAnomalySite(rng, {
      id: 'anomaly_monolith_abyss',
      subkind: 'ancient_monolith',
      name: '古星跃迁方碑',
      subtitle: '引力畸变遗迹',
      position: gravityAbyss
        ? { x: gravityAbyss.x - 152, y: gravityAbyss.y - 140 }
        : rotateOffset(1328, -960, systemSpin),
      primaryColor: '#78e8ff',
      glowColor: 'rgba(104, 224, 255, 0.58)',
      highRisk: true,
      eventTitle: '共鸣深空「古星跃迁方碑」',
      eventSummary:
        '悬停在引力阱外缘的几何碑体散发微弱跃迁谐波，可逆向拓印推进曲率算法，或剥离表层超导晶板。抉择方案：',
      eventTag: '高危抉择事件',
      choices: [
        createChoiceOption({
          key: '1',
          label: '剥离碑体超导晶板与液氢罐',
          effectHint: '+55 矿石 · +22% 燃料 · 航速上限 +12%',
          accent: 'amber',
          ore: 55,
          fuel: 22,
          stardust: 45,
          perk: 'maxSpeed',
          perkLabel: '曲率提速 +12%',
          logTitle: '剥离：古星方碑晶板',
          logDetail: '获取 +55 矿石、+22% 燃料，航速上限 +12%',
        }),
        createChoiceOption({
          key: '2',
          label: '拓印古星引力导航谐波谱',
          effectHint: '+175 星尘 · 永久推进能耗 -12%',
          accent: 'cyan',
          fuel: 8,
          stardust: 175,
          perk: 'fuelEfficiency',
          perkLabel: '引力节油 -12%',
          logTitle: '拓印：古星导航谐波',
          logDetail: '破译 +175 星尘，推进能耗永久降低 12%',
        }),
      ],
    }),

    createAnomalySite(rng, {
      id: 'anomaly_asteroid_pod',
      subkind: 'flare_ore_pod',
      name: '陨石流封存矿舱',
      subtitle: '碎岩高危信标',
      position: asteroidOuter
        ? { x: asteroidOuter.x - 142, y: asteroidOuter.y - 120 }
        : rotateOffset(-1237, -885, systemSpin),
      primaryColor: '#ffc15e',
      glowColor: 'rgba(255, 193, 94, 0.55)',
      highRisk: true,
      eventTitle: '定位碎岩流「封存矿舱」',
      eventSummary:
        '外环陨石流裹挟着一只早期勘探队丢弃的无人矿舱，舱内封存着精炼矿锭与压缩推进剂。抉择方案：',
      eventTag: '高危抉择事件',
      choices: [
        createChoiceOption({
          key: '1',
          label: '破拆舱锁全量转运矿锭',
          effectHint: '+75 矿石 · +12% 燃料 · 充盈船舱储备',
          accent: 'amber',
          ore: 75,
          fuel: 12,
          stardust: 30,
          logTitle: '破拆：外环封存矿舱',
          logDetail: '回收 +75 矿石与 +12% 燃料，续航充裕',
        }),
        createChoiceOption({
          key: '2',
          label: '提取航迹芯片校准远距雷达',
          effectHint: '+135 星尘 · 永久扫描半径 +18%',
          accent: 'cyan',
          ore: 15,
          stardust: 135,
          perk: 'scanRange',
          perkLabel: '雷达增程 +18%',
          logTitle: '校准：矿舱航迹芯片',
          logDetail: '+135 星尘，扫描范围永久增幅 +18%',
        }),
      ],
    }),

    createAnomalySite(rng, {
      id: 'anomaly_buoy_inner',
      subkind: 'survey_buoy',
      name: '失联科考浮标',
      subtitle: '内环加密信标',
      position: rotateOffset(975, -75, systemSpin),
      primaryColor: '#5ef2d6',
      glowColor: 'rgba(94, 242, 214, 0.52)',
      highRisk: false,
      eventTitle: '接通失联科考浮标「星瞳七号」',
      eventSummary:
        '内环航道漂浮的自动测绘浮标电量将竭，可抽取其应急氢电池并拆解外壳，或完整下载星区光谱数据。抉择方案：',
      eventTag: '科考异常抉择',
      choices: [
        createChoiceOption({
          key: '1',
          label: '抽取应急氢池并拆解合金壳',
          effectHint: '+40 矿石 · +20% 燃料 · 稳健补给',
          accent: 'amber',
          ore: 40,
          fuel: 20,
          stardust: 25,
          logTitle: '拆解：星瞳七号浮标',
          logDetail: '回收 +40 矿石与 +20% 应急液氢燃料',
        }),
        createChoiceOption({
          key: '2',
          label: '保存浮标并下载星区光谱库',
          effectHint: '+115 星尘 · 永久推进能耗 -12%',
          accent: 'cyan',
          fuel: 5,
          stardust: 115,
          perk: 'fuelEfficiency',
          perkLabel: '航路优化 -12%',
          logTitle: '下载：星瞳七号光谱库',
          logDetail: '+115 星尘，推进能耗永久降低 12%',
        }),
      ],
    }),

    createAnomalySite(rng, {
      id: 'anomaly_buoy_outer',
      subkind: 'survey_buoy',
      name: '失联科考浮标 · 远望',
      subtitle: '外环跃迁监听站',
      position: rotateOffset(1570, -1585, systemSpin),
      primaryColor: '#79f2e2',
      glowColor: 'rgba(121, 242, 226, 0.52)',
      highRisk: false,
      eventTitle: '接通外环监听浮标「远望二号」',
      eventSummary:
        '部署在脉冲星航道旁的长波监听浮标缓存了归雁信标的共振校验码，同时附挂一只未启封的维修燃料荚。抉择方案：',
      eventTag: '科考异常抉择',
      choices: [
        createChoiceOption({
          key: '1',
          label: '启封外挂维修燃料荚与矿包',
          effectHint: '+50 矿石 · +24% 燃料 · 冲刺外环归航',
          accent: 'amber',
          ore: 50,
          fuel: 24,
          stardust: 30,
          logTitle: '启封：远望二号燃料荚',
          logDetail: '获得 +50 矿石与 +24% 燃料，外环续航无忧',
        }),
        createChoiceOption({
          key: '2',
          label: '同步脉冲星共振校验参数',
          effectHint: '+155 星尘 · 永久航速上限 +12%',
          accent: 'cyan',
          fuel: 6,
          stardust: 155,
          perk: 'maxSpeed',
          perkLabel: '共振提速 +12%',
          logTitle: '同步：远望二号校验码',
          logDetail: '+155 星尘，飞船巡航极速永久提升 +12%',
        }),
      ],
    }),
  ];
}

/**
 * Animate anomaly beacon pulses each frame.
 */
export function updateAnomalies(anomalies, dt) {
  const safeDt = Math.min(0.05, Math.max(0, dt || 0));
  const phaseWrap = Math.PI * 200;
  for (const site of anomalies || []) {
    site.pulsePhase = ((site.pulsePhase || 0) + safeDt * (site.highRisk ? 2.4 : 1.7)) % phaseWrap;
  }
}

/**
 * Resolve one of the two choices on an active anomaly event, applying rewards,
 * perks, log records, floating feedback popups, and WebAudio chime.
 */
export function resolveAnomalyChoice(anomaly, choiceIndex, ship, survey, elapsed, audio) {
  if (!anomaly || anomaly.resolved || !ship || !Array.isArray(anomaly.choices)) {
    return { ok: false, choice: null, summaryText: '' };
  }

  const normalizedIdx = Number(choiceIndex);
  if (!Number.isInteger(normalizedIdx) || normalizedIdx < 0 || normalizedIdx >= anomaly.choices.length) {
    return { ok: false, choice: null, summaryText: '' };
  }

  const choice = anomaly.choices[normalizedIdx];
  if (!choice) {
    return { ok: false, choice: null, summaryText: '' };
  }

  const reward = choice.reward || {};
  if (reward.ore) {
    ship.ore = Math.max(0, Math.round((ship.ore || 0) + reward.ore));
  }
  if (reward.fuel) {
    const maxFuel = ship.maxFuel || 100;
    ship.fuel = Math.min(maxFuel, +((ship.fuel || 0) + reward.fuel).toFixed(1));
  }
  if (reward.stardust) {
    ship.stardust = Math.max(0, Math.round((ship.stardust || 0) + reward.stardust));
  }
  if (reward.perk) {
    grantAnomalyPerk(ship, reward.perk, reward.perkLabel);
  }

  anomaly.resolved = true;
  if (survey) {
    survey.totalAnomalies = (survey.totalAnomalies || 0) + 1;
    if (survey.pendingAnomalyEvent && survey.pendingAnomalyEvent.id === anomaly.id) {
      survey.pendingAnomalyEvent = null;
    }
  }

  const summaryParts = [];
  if (reward.ore) summaryParts.push(`+${reward.ore} 矿石`);
  if (reward.fuel) summaryParts.push(`+${reward.fuel}% 燃料`);
  if (reward.stardust) summaryParts.push(`+${reward.stardust} 星尘`);
  if (reward.perkLabel) summaryParts.push(reward.perkLabel);
  const summaryText = summaryParts.join(' · ');

  addLogEntry(survey, elapsed, choice.logTitle, choice.logDetail, 'anomaly');
  spawnFloatingPopup(
    survey,
    anomaly.x,
    anomaly.y - 36,
    summaryText || choice.logTitle,
    choice.accent === 'amber' ? '#ffca6b' : '#6ef4ec',
  );
  audio?.playChoice?.();

  return {
    ok: true,
    choice,
    summaryText,
  };
}
