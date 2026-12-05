// Deterministic deep-space anomaly sites and 2-way tactical branching events.
import { addLogEntry, spawnFloatingPopup } from './scan.js';

const findHazard = (hazards, id) => (hazards || []).find((h) => h.id === id) || null;

function rotatePt(x, y, a) {
  if (!a) return { x, y };
  const c = Math.cos(a), s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}

function makeChoice(key, label, effectHint, accent, ore, fuel, stardust, perk, perkLabel, logTitle, logDetail) {
  return { key, label, effectHint, accent, reward: { ore, fuel, stardust, perk, perkLabel }, logTitle, logDetail };
}

function makeSite(rng, id, subkind, name, subtitle, pt, primaryColor, glowColor, highRisk, eventTitle, eventSummary, eventTag, choices) {
  return {
    id, kind: 'anomaly', subkind, name, subtitle,
    x: Math.round(pt.x), y: Math.round(pt.y),
    radius: 26, scanRadius: 190, mineRadius: 135,
    primaryColor, glowColor, highRisk,
    riskLabel: highRisk ? '高危高回报' : '深空异常信号',
    resolved: false, pulsePhase: rng() * Math.PI * 2,
    eventTitle, eventSummary, eventTag, choices,
  };
}

function applyAnomalyPerk(ship, perk, perkLabel) {
  if (!ship || !perk) return;
  if (perk === 'scanRange') ship.scanRangeMult = (ship.scanRangeMult || 1) * 1.18;
  else if (perk === 'fuelEfficiency') ship.fuelBurnMult = (ship.fuelBurnMult || 1) * 0.88;
  else if (perk === 'maxSpeed') ship.maxSpeedMult = (ship.maxSpeedMult || 1) * 1.12;
  else if (perk === 'oreYield') ship.oreYieldMult = (ship.oreYieldMult || 1) * 1.18;
  else if (perk === 'refineYield') ship.refineYieldMult = (ship.refineYieldMult || 1) * 1.22;
  if (perkLabel && Array.isArray(ship.unlockedPerks)) ship.unlockedPerks.push(perkLabel);
}

export function createAnomalies(rng, bodies, hazards) {
  const yinghuo = (bodies || []).find((b) => b.id === 'yinghuo');
  const spin = yinghuo ? Math.atan2(yinghuo.y, yinghuo.x) - 1.44 : 0;
  const fc = findHazard(hazards, 'flare_corona');
  const fi = findHazard(hazards, 'flare_inner_arc');
  const ga = findHazard(hazards, 'gravity_abyss');
  const ao = findHazard(hazards, 'asteroid_outer');

  return [
    makeSite(
      rng, 'anomaly_derelict', 'derelict_station', '废弃勘测站残骸', '高危富矿异常',
      fc ? { x: fc.x + 130, y: fc.y - 150 } : rotatePt(685, 1975, spin),
      '#ffb74d', 'rgba(255, 168, 66, 0.58)', true,
      '发现废弃勘测站「旧哨三号」',
      '残骸滞留在耀斑带边缘，密封货舱留有高纯度晶矿与备用液氢，黑匣子仍在播发未解密的深空星图。抉择下一步行动：',
      '高危抉择事件',
      [
        makeChoice('1', '打捞货舱富矿与备用燃料', '+65 矿石 · +18% 燃料 · 立即缓解燃油紧张', 'amber', 65, 18, 35, null, '', '打捞：旧哨三号货舱', '冒险截获 +65 矿石、+18% 燃料，续航危机解除'),
        makeChoice('2', '深度解码黑匣子录入图鉴', '+145 星尘 · 永久扫描半径 +18% · 录入异常档案', 'cyan', 10, 0, 145, 'scanRange', '扫描半径 +18%', '解码：旧哨三号黑匣子', '+145 星尘，扫描仪波束永久增幅 +18%'),
      ],
    ),
    makeSite(
      rng, 'anomaly_flare_pod', 'flare_ore_pod', '耀斑边缘富矿囊', '高热晶矿裂隙',
      fi ? { x: fi.x + 155, y: fi.y + 135 } : rotatePt(-605, -115, spin),
      '#ff8a50', 'rgba(255, 122, 68, 0.56)', true,
      '捕获耀斑边缘「炽晶富矿囊」',
      '日冕高能流将漂浮岩壳炙烤出致密炽晶矿脉，外壳极不稳定，仅够执行一次定向切割或热能催化。抉择方案：',
      '高危抉择事件',
      [
        makeChoice('1', '强切晶核并紧急提取炽晶矿', '+80 矿石 · +40 星尘 · 永久采矿产量 +18%', 'amber', 80, 0, 40, 'oreYield', '炽晶增产 +18%', '强切：炽晶富矿囊', '高热抢采 +80 矿石，采矿产量永久提升 +18%'),
        makeChoice('2', '引导耀斑热流完成裂解补燃', '+26% 燃料 · +95 星尘 · 炼油转化 +22%', 'cyan', 0, 26, 95, 'refineYield', '裂解炼油 +22%', '补燃：耀斑热流催化', '裂解补给 +26% 燃料与 +95 星尘，炼油效率 +22%'),
      ],
    ),
    makeSite(
      rng, 'anomaly_monolith_abyss', 'ancient_monolith', '古星跃迁方碑', '引力畸变遗迹',
      ga ? { x: ga.x - 152, y: ga.y - 140 } : rotatePt(1328, -960, spin),
      '#78e8ff', 'rgba(104, 224, 255, 0.58)', true,
      '共鸣深空「古星跃迁方碑」',
      '悬停在引力阱外缘的几何碑体散发微弱跃迁谐波，可逆向拓印推进曲率算法，或剥离表层超导晶板。抉择方案：',
      '高危抉择事件',
      [
        makeChoice('1', '剥离碑体超导晶板与液氢罐', '+55 矿石 · +22% 燃料 · 航速上限 +12%', 'amber', 55, 22, 45, 'maxSpeed', '曲率提速 +12%', '剥离：古星方碑晶板', '获取 +55 矿石、+22% 燃料，航速上限 +12%'),
        makeChoice('2', '拓印古星引力导航谐波谱', '+175 星尘 · 永久推进能耗 -12%', 'cyan', 0, 8, 175, 'fuelEfficiency', '引力节油 -12%', '拓印：古星导航谐波', '破译 +175 星尘，推进能耗永久降低 12%'),
      ],
    ),
    makeSite(
      rng, 'anomaly_asteroid_pod', 'flare_ore_pod', '陨石流封存矿舱', '碎岩高危信标',
      ao ? { x: ao.x - 142, y: ao.y - 120 } : rotatePt(-1237, -885, spin),
      '#ffc15e', 'rgba(255, 193, 94, 0.55)', true,
      '定位碎岩流「封存矿舱」',
      '外环陨石流裹挟着一只早期勘探队丢弃的无人矿舱，舱内封存着精炼矿锭与压缩推进剂。抉择方案：',
      '高危抉择事件',
      [
        makeChoice('1', '破拆舱锁全量转运矿锭', '+75 矿石 · +12% 燃料 · 充盈船舱储备', 'amber', 75, 12, 30, null, '', '破拆：外环封存矿舱', '回收 +75 矿石与 +12% 燃料，续航充裕'),
        makeChoice('2', '提取航迹芯片校准远距雷达', '+135 星尘 · 永久扫描半径 +18%', 'cyan', 15, 0, 135, 'scanRange', '雷达增程 +18%', '校准：矿舱航迹芯片', '+135 星尘，扫描范围永久增幅 +18%'),
      ],
    ),
    makeSite(
      rng, 'anomaly_buoy_inner', 'survey_buoy', '失联科考浮标', '内环加密信标',
      rotatePt(975, -75, spin),
      '#5ef2d6', 'rgba(94, 242, 214, 0.52)', false,
      '接通失联科考浮标「星瞳七号」',
      '内环航道漂浮的自动测绘浮标电量将竭，可抽取其应急氢电池并拆解外壳，或完整下载星区光谱数据。抉择方案：',
      '科考异常抉择',
      [
        makeChoice('1', '抽取应急氢池并拆解合金壳', '+40 矿石 · +20% 燃料 · 稳健补给', 'amber', 40, 20, 25, null, '', '拆解：星瞳七号浮标', '回收 +40 矿石与 +20% 应急液氢燃料'),
        makeChoice('2', '保存浮标并下载星区光谱库', '+115 星尘 · 永久推进能耗 -12%', 'cyan', 0, 5, 115, 'fuelEfficiency', '航路优化 -12%', '下载：星瞳七号光谱库', '+115 星尘，推进能耗永久降低 12%'),
      ],
    ),
    makeSite(
      rng, 'anomaly_buoy_outer', 'survey_buoy', '失联科考浮标 · 远望', '外环跃迁监听站',
      rotatePt(1570, -1585, spin),
      '#79f2e2', 'rgba(121, 242, 226, 0.52)', false,
      '接通外环监听浮标「远望二号」',
      '部署在脉冲星航道旁的长波监听浮标缓存了归雁信标的共振校验码，同时附挂一只未启封的维修燃料荚。抉择方案：',
      '科考异常抉择',
      [
        makeChoice('1', '启封外挂维修燃料荚与矿包', '+50 矿石 · +24% 燃料 · 冲刺外环归航', 'amber', 50, 24, 30, null, '', '启封：远望二号燃料荚', '获得 +50 矿石与 +24% 燃料，外环续航无忧'),
        makeChoice('2', '同步脉冲星共振校验参数', '+155 星尘 · 永久航速上限 +12%', 'cyan', 0, 6, 155, 'maxSpeed', '共振提速 +12%', '同步：远望二号校验码', '+155 星尘，飞船巡航极速永久提升 +12%'),
      ],
    ),
  ];
}

export function updateAnomalies(anomalies, dt) {
  for (const a of anomalies || []) a.pulsePhase += dt * (a.highRisk ? 2.4 : 1.7);
}

export function resolveAnomalyChoice(anomaly, choiceIndex, ship, survey, elapsed, audio) {
  const choice = anomaly && !anomaly.resolved && anomaly.choices ? anomaly.choices[choiceIndex] : null;
  if (!choice) return { ok: false, choice: null, summaryText: '' };
  const rw = choice.reward || {};
  if (rw.ore) ship.ore = Math.round(ship.ore + rw.ore);
  if (rw.fuel) ship.fuel = Math.min(ship.maxFuel, +(ship.fuel + rw.fuel).toFixed(1));
  if (rw.stardust) ship.stardust = Math.round(ship.stardust + rw.stardust);
  if (rw.perk) applyAnomalyPerk(ship, rw.perk, rw.perkLabel);

  anomaly.resolved = true;
  survey.totalAnomalies = (survey.totalAnomalies || 0) + 1;
  if (survey.pendingAnomalyEvent?.id === anomaly.id) survey.pendingAnomalyEvent = null;

  const parts = [];
  if (rw.ore) parts.push(`+${rw.ore} 矿石`);
  if (rw.fuel) parts.push(`+${rw.fuel}% 燃料`);
  if (rw.stardust) parts.push(`+${rw.stardust} 星尘`);
  if (rw.perkLabel) parts.push(rw.perkLabel);
  const summaryText = parts.join(' · ');

  addLogEntry(survey, elapsed, choice.logTitle, choice.logDetail, 'anomaly');
  spawnFloatingPopup(survey, anomaly.x, anomaly.y - 34, summaryText || choice.logTitle, choice.accent === 'amber' ? '#ffca6b' : '#6ef4ec');
  audio?.playChoice?.();
  return { ok: true, choice, summaryText };
}
