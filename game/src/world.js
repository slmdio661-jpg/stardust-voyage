// Deterministic star system generator: star, 8 survey bodies, beacon, hazards, anomalies, and layered cosmos.
import { createHazardZones } from './hazards.js';
import { createAnomalies } from './anomalies.js';

export const WORLD_RADIUS = 3800;
export const CODEX_TOTAL = 8;

export function createSeededRng(seed) {
  let a = (Number(seed) || 7) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randRange = (rng, min, max) => min + rng() * (max - min);

function buildFeatures(rng, n = 8) {
  return Array.from({ length: n }, () => ({
    x: randRange(rng, -0.68, 0.68), y: randRange(rng, -0.64, 0.64), r: randRange(rng, 0.11, 0.28),
    angle: randRange(rng, 0, Math.PI * 2), elongation: randRange(rng, 0.55, 1.45), intensity: randRange(rng, 0.5, 1), seed: rng(),
  }));
}

function buildBeltRocks(rng, beltR, n = 24) {
  return Array.from({ length: n }, (_, i) => {
    const dist = beltR * (0.18 + 0.92 * Math.sqrt((i + 0.4) / n)) * randRange(rng, 0.86, 1.06);
    const ang = i * 2.3999632297 + randRange(rng, -0.22, 0.22);
    const size = randRange(rng, 7, 19), sides = 6 + Math.floor(rng() * 3);
    const verts = Array.from({ length: sides }, (__, s) => {
      const va = (s / sides) * Math.PI * 2, vr = size * randRange(rng, 0.66, 1.14);
      return { x: Math.cos(va) * vr, y: Math.sin(va) * vr };
    });
    return { dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, rot: randRange(rng, 0, Math.PI * 2), rotSpeed: (rng() < 0.5 ? -1 : 1) * randRange(rng, 0.12, 0.44), size, verts, hasCrystal: i % 3 === 0 };
  });
}

function buildStars(rng, n = 850) {
  const pal = ['#f4f8ff', '#d6ebff', '#b8dcff', '#ffe8c4', '#ffd4a3', '#d8c8ff', '#b5fff2'];
  const par = [0.20, 0.50, 0.88];
  return Array.from({ length: n }, (_, i) => {
    const layer = i < 360 ? 0 : i < 660 ? 1 : 2;
    const sp = layer === 0 ? 1900 : layer === 1 ? 2900 : 4100;
    const bright = rng() > 0.91;
    return {
      layer, parallax: par[layer], x: randRange(rng, -sp, sp), y: randRange(rng, -sp, sp),
      size: layer === 0 ? randRange(rng, 0.7, 1.5) : layer === 1 ? randRange(rng, 1.0, 2.1) : randRange(rng, 1.3, bright ? 3.2 : 2.3),
      alpha: bright ? randRange(rng, 0.78, 1) : randRange(rng, 0.34, 0.82),
      color: pal[Math.floor(rng() * pal.length)],
      twinkleSpeed: randRange(rng, 0.9, 3.2), twinkleOffset: randRange(rng, 0, Math.PI * 2), crossFlare: bright && layer >= 1,
    };
  });
}

function buildNebulae(rng, n = 36) {
  const pals = [
    ['rgba(42,206,214,0.34)', 'rgba(18,92,138,0.16)'],
    ['rgba(136,86,232,0.32)', 'rgba(54,34,128,0.16)'],
    ['rgba(242,146,68,0.28)', 'rgba(138,52,34,0.14)'],
    ['rgba(218,76,152,0.28)', 'rgba(98,28,86,0.14)'],
    ['rgba(58,178,156,0.30)', 'rgba(24,86,108,0.15)'],
    ['rgba(96,128,246,0.30)', 'rgba(34,48,126,0.15)'],
  ];
  return Array.from({ length: n }, (_, i) => {
    const layer = i % 2, ang = i * 2.3999632297 + randRange(rng, -0.35, 0.35);
    const dist = Math.sqrt((i + 0.5) / n) * (layer ? 2550 : 1550) * randRange(rng, 0.82, 1.08);
    const [colorInner, colorMid] = pals[i % pals.length];
    return { parallax: layer ? 0.48 : 0.25, x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, rx: randRange(rng, 320, 680), ry: randRange(rng, 210, 480), rotation: randRange(rng, 0, Math.PI), colorInner, colorMid, alpha: randRange(rng, 0.55, 0.92) };
  });
}

function buildGalaxies(rng) {
  return [
    [-460, -520, 195, 0.46, '#88d8ff', '#ffe7b8'],
    [640, -380, 175, 0.54, '#c8a6ff', '#ffdcb8'],
    [520, 560, 185, 0.42, '#ffb088', '#fff0cc'],
    [-620, 420, 165, 0.50, '#7af0df', '#e8faff'],
  ].map(([x, y, radius, tilt, armColor, coreColor]) => ({
    x: x + randRange(rng, -60, 60), y: y + randRange(rng, -60, 60), radius, tilt,
    rotation: randRange(rng, -0.9, 0.9), parallax: 0.16, armColor, coreColor,
  }));
}

// [id, name, subtitle, kind, orbitR, angle, r, ore, dust, fuel, trait, perk, surfaceInfo, lore, c1, c2, c3, glow, extra]
const BODY_ROWS = [
  ['bailu', '白露', '霜原行星', 'frost', 680, -0.62, 56, 45, 90, 14, '极光冰盖与液态甲烷湖', '低温冷凝：推进能耗 -10%', '轨道高度 42 km · 地表 -182°C · 极光磁暴与液态甲烷湖', '终年被极光磁暴笼罩的冰霜世界，冰裂谷间流淌着幽蓝的液态甲烷湖。', '#bceeff', '#4c94bf', '#66f5d4', 'rgba(104,232,255,0.48)', { hasMoon: true, hasAurora: true }],
  ['chisha', '赤砂', '沙海行星', 'dune', 910, 0.58, 52, 65, 80, 0, '风蚀赤铁沙丘与峡谷', '矿脉共振：采集矿石 +20%', '轨道高度 38 km · 风暴沙丘带 · 暴露高纯度赤铁矿脉', '高速季风雕琢出万里赤铁沙丘，干涸峡谷深处埋藏高纯度工业矿脉。', '#e58d54', '#984022', '#ffd499', 'rgba(238,144,84,0.45)', {}],
  ['suixing', '碎星带', '晶矿小行星带', 'asteroid_belt', 1180, 2.15, 84, 95, 85, 10, '高纯度硅晶碎岩簇', '聚焦采掘束：采矿速度 +25%', '轨道高度 18 km · 密集碎岩环 · 琥珀色硅晶矿脉', '古行星崩解后留下的富矿碎岩簇，岩缝间闪烁着高价值琥珀色硅晶。', '#b5a898', '#61564f', '#ffcb6b', 'rgba(255,198,108,0.38)', {}],
  ['canghuan', '苍环', '带环气态巨行星', 'ringed_giant', 1420, -1.14, 94, 55, 130, 26, '三重冰晶光环与翡翠风暴眼', '气层采氢：星图巡航持续补燃', '轨道高度 120 km · 翡翠风暴气层 · 三重冰晶光环带', '星区最壮丽的翡翠色气态巨星，三重冰晶光环与千年风暴眼交相辉映。', '#56d6c6', '#256c7e', '#f5ce84', 'rgba(88,224,212,0.48)', { hasRings: true, ringTilt: -0.30, hasMoon: true, stormAngle: 0.35 }],
  ['oldport7', '旧港七号', '废弃勘测空间站', 'station', 1680, 0.12, 50, 40, 105, 30, '自动补给船坞与中继台', '船坞重启：可按空格以矿石低价换油', '对接轨距 6 km · 旧纪元中继船坞 · 自动燃料泵待命', '旧纪元深空补给船坞仍在低功耗运转，重启后能以优惠比例将矿石换为燃料。', '#bbd9eb', '#537087', '#6ef5e4', 'rgba(116,226,242,0.48)', { canTrade: true }],
  ['canglan', '沧澜', '汐海行星', 'ocean', 2040, -2.38, 62, 50, 135, 18, '荧光潮汐列岛与深海涡流', '广域测绘：扫描半径 +22%', '轨道高度 54 km · 全球深海 · 夜侧生物荧光群岛', '被深邃海洋覆盖的潮汐行星，夜半球群岛泛起绵延百里的青绿色生物荧光。', '#3a90e8', '#133d7a', '#57f7d6', 'rgba(78,188,255,0.48)', { hasMoon: true }],
  ['yinghuo', '荧惑裂谷', '熔岩裂谷行星', 'lava', 2420, 1.44, 60, 85, 150, 0, '黑曜石地幔裂隙与火山口', '地热精炼：矿石炼油产量 +25%', '轨道高度 66 km · 炽热熔岩裂隙 · 重金属火山灰层', '焦黑黑曜石地壳布满炽白熔岩裂隙，剧烈地热持续喷涌珍贵重金属矿尘。', '#3d282c', '#ff5d24', '#ffd159', 'rgba(255,104,48,0.56)', {}],
  ['youlan', '幽蓝脉冲核', '高能异常天体', 'pulsar', 2780, -0.44, 50, 35, 190, 16, '双极引力喷流与强磁层', '脉冲校准：飞船航速上限 +14%', '安全轨距 180 km · 致密脉冲星核 · 双极蓝白喷流', '极高速自转的致密脉冲星核，双极相对论蓝白喷流照亮整个外环深空。', '#a2e8ff', '#3268ff', '#e6fbff', 'rgba(112,200,255,0.64)', {}],
];

export function generateStarSystem(seed = 7) {
  const s = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 7;
  const rng = createSeededRng(s);
  const spin = s === 7 ? 0 : ((s - 7) * 0.37) % (Math.PI * 2);

  const star = {
    id: 'dawn_star', name: '晨曦主星', subtitle: 'G型黄矮星', kind: 'star',
    x: 0, y: 0, radius: 118, coronaRadius: 230, scoopRadius: 340, scanRadius: 340, mineRadius: 0, closeupRadius: 0,
    primaryColor: '#ffd87a', secondaryColor: '#f27d2e', accentColor: '#fff4c9', glowColor: 'rgba(255,196,86,0.52)',
    codex: false, scanned: false, mined: false,
    lore: '恒星系核心主星，飞船进入日冕采氢圈后可自动免费补充液氢燃料。',
    surfaceInfo: '恒星采氢圈 · 靠近自动免费补燃',
  };

  const bodies = BODY_ROWS.map(([id, name, subtitle, kind, orbitRadius, angleOffset, radius, oreYield, stardustReward, fuelBonus, trait, perk, surfaceInfo, lore, primaryColor, secondaryColor, accentColor, glowColor, extra]) => {
    const angle = angleOffset + spin;
    return {
      id, name, subtitle, kind, orbitRadius, angleOffset, angle, radius,
      x: Math.round(Math.cos(angle) * orbitRadius), y: Math.round(Math.sin(angle) * orbitRadius),
      oreYield, oreLeft: oreYield, stardustReward, fuelBonus, trait, perk, surfaceInfo, lore,
      primaryColor, secondaryColor, accentColor, glowColor, ...extra,
      scanRadius: Math.round(radius * 2.55 + 98), mineRadius: Math.round(radius * 1.85 + 78),
      closeupRadius: Math.round(radius * 3.6 + 90),
      features: buildFeatures(rng, 8), rocks: kind === 'asteroid_belt' ? buildBeltRocks(rng, radius, 24) : [],
      scanned: false, mined: false, scanProgress: 0, codex: true,
      moonAngle: randRange(rng, 0, Math.PI * 2), moonDist: extra.hasMoon ? Math.round(radius * 1.95 + 24) : 0,
      pulsePhase: randRange(rng, 0, Math.PI * 2),
    };
  });

  const beaconDist = 3160, beaconAngle = -0.31 + spin;
  const beacon = {
    id: 'homebound_beacon', name: '归雁信标', subtitle: '深空跃迁灯塔', kind: 'beacon',
    orbitRadius: beaconDist, angle: beaconAngle,
    x: Math.round(Math.cos(beaconAngle) * beaconDist), y: Math.round(Math.sin(beaconAngle) * beaconDist),
    radius: 72, scanRadius: 295, mineRadius: 215, closeupRadius: 310,
    primaryColor: '#ffd978', secondaryColor: '#5ff4e6', accentColor: '#fff6d6', glowColor: 'rgba(255,214,108,0.58)',
    codex: false, scanned: false, mined: false, oreLeft: 0, oreYield: 0, pulsePhase: 0.4,
    trait: '远航归途跃迁共振阵', perk: '集齐 8/8 星尘图鉴后激活归航跃迁',
    surfaceInfo: '外环深空 · 跃迁信标阵 · 集齐 8/8 图鉴共振归航',
    lore: '屹立于星区外环的远古跃迁灯塔，唯有录入 8/8 完整星尘图鉴方可启动归航谐振。',
  };

  const hazards = createHazardZones(rng, star, bodies, beacon);
  const anomalies = createAnomalies(rng, bodies, hazards);
  return {
    seed: s, radius: WORLD_RADIUS, star, bodies, beacon, hazards, anomalies,
    stars: buildStars(rng, 850), nebulae: buildNebulae(rng, 36), galaxies: buildGalaxies(rng),
  };
}

export const getSelectableBodies = (w) => (w ? [w.star, ...(w.bodies || []), w.beacon, ...(w.anomalies || [])].filter(Boolean) : []);

export function findCelestialById(w, id) {
  if (!w || !id) return null;
  if (w.star?.id === id) return w.star;
  if (w.beacon?.id === id) return w.beacon;
  return (w.bodies || []).find((b) => b.id === id) || (w.anomalies || []).find((a) => a.id === id) || null;
}
