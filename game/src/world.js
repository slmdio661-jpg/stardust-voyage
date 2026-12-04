// Procedural star chart generator and celestial catalog for Stardust Voyage.
// Uses a deterministic Mulberry32 PRNG seeded from ?seed= so layouts are repeatable.

export const WORLD_RADIUS = 3600;
export const CODEX_TOTAL = 8;

/** Deterministic pseudo-random generator (Mulberry32). */
export function createRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rangeRand(rng, min, max) {
  return min + rng() * (max - min);
}

/** Blueprint definitions for the 8 core surveyable celestial bodies. */
const BODY_BLUEPRINTS = [
  {
    id: 'bailu',
    name: '白露',
    subtitle: '霜原行星',
    kind: 'frost',
    orbitRadius: 640,
    angleOffset: -0.62,
    radius: 52,
    scanRadius: 215,
    mineRadius: 155,
    primaryColor: '#a6f4ff',
    secondaryColor: '#2c8cb0',
    glowColor: 'rgba(128, 240, 255, 0.48)',
    oreYield: 40,
    stardustReward: 80,
    fuelBonus: 12,
    trait: '液态甲烷湖',
    perk: '低温冷凝：推进能耗 -8%',
    lore: '表面覆盖半透明氮冰与浅蓝甲烷湖，大气在恒星微光下折射出霜环。',
    hasMoon: true,
  },
  {
    id: 'chisha',
    name: '赤砂',
    subtitle: '锈漠行星',
    kind: 'desert',
    orbitRadius: 840,
    angleOffset: 0.62,
    radius: 48,
    scanRadius: 205,
    mineRadius: 150,
    primaryColor: '#f5a55c',
    secondaryColor: '#9c4322',
    glowColor: 'rgba(248, 162, 86, 0.44)',
    oreYield: 55,
    stardustReward: 70,
    fuelBonus: 0,
    trait: '赤铁峡谷群',
    perk: '矿脉共振：采集矿石 +15%',
    lore: '风蚀峡谷纵横数千公里，暴露的赤铁矿层在低轨即可捕捉强反射。',
    hasMoon: false,
  },
  {
    id: 'suixing',
    name: '碎星带',
    subtitle: '晶矿小行星带',
    kind: 'asteroid_belt',
    orbitRadius: 1080,
    angleOffset: 2.18,
    radius: 76,
    scanRadius: 255,
    mineRadius: 195,
    primaryColor: '#e0b878',
    secondaryColor: '#6d5c52',
    glowColor: 'rgba(245, 200, 118, 0.36)',
    oreYield: 85,
    stardustReward: 75,
    fuelBonus: 10,
    trait: '高纯度硅晶矿簇',
    perk: '高效采集束：采矿速度 +25%',
    lore: '由古行星解体残留的星岩环带，碎石间闪烁着琥珀色稀有晶体。',
    hasMoon: false,
  },
  {
    id: 'canghuan',
    name: '苍环',
    subtitle: '带环气态巨行星',
    kind: 'ringed_giant',
    orbitRadius: 1320,
    angleOffset: -1.16,
    radius: 78,
    scanRadius: 280,
    mineRadius: 205,
    primaryColor: '#68e3dc',
    secondaryColor: '#c9884a',
    glowColor: 'rgba(96, 230, 222, 0.45)',
    oreYield: 50,
    stardustReward: 110,
    fuelBonus: 24,
    trait: '三重冰晶光环',
    perk: '气层采氢：星图巡航补燃 +10%',
    lore: '青绿与琥珀云带交织的巨星，宽阔环带中蕴藏丰富的氢冰颗粒。',
    hasRings: true,
    ringTilt: -0.34,
    hasMoon: true,
  },
  {
    id: 'oldport7',
    name: '旧港七号',
    subtitle: '废弃勘测空间站',
    kind: 'station',
    orbitRadius: 1580,
    angleOffset: 0.08,
    radius: 46,
    scanRadius: 225,
    mineRadius: 175,
    primaryColor: '#b0ddf0',
    secondaryColor: '#f8bc4d',
    glowColor: 'rgba(248, 188, 77, 0.42)',
    oreYield: 35,
    stardustReward: 95,
    fuelBonus: 28,
    trait: '自动补给船坞',
    perk: '船坞重启：可按空格以矿石低价换油',
    lore: '旧纪元前沿勘测中继站，自动燃料泵仍在微弱脉冲下维持运转。',
    canTrade: true,
    hasMoon: false,
  },
  {
    id: 'canglan',
    name: '沧澜',
    subtitle: '汐海行星',
    kind: 'ocean',
    orbitRadius: 1940,
    angleOffset: -2.42,
    radius: 58,
    scanRadius: 230,
    mineRadius: 165,
    primaryColor: '#48c2ff',
    secondaryColor: '#1a5696',
    glowColor: 'rgba(72, 206, 255, 0.48)',
    oreYield: 45,
    stardustReward: 120,
    fuelBonus: 18,
    trait: '荧光潮汐列岛',
    perk: '深海测绘：扫描半径 +20%',
    lore: '全球性深蓝海洋随潮汐翻涌，赤道群岛在夜侧绽放青绿色生物辉光。',
    hasMoon: true,
  },
  {
    id: 'yinghuo',
    name: '荧惑裂谷',
    subtitle: '熔岩裂谷行星',
    kind: 'lava',
    orbitRadius: 2320,
    angleOffset: 1.48,
    radius: 54,
    scanRadius: 225,
    mineRadius: 165,
    primaryColor: '#ff8447',
    secondaryColor: '#4f201e',
    glowColor: 'rgba(255, 130, 68, 0.48)',
    oreYield: 75,
    stardustReward: 135,
    fuelBonus: 0,
    trait: '炽热地幔裂隙',
    perk: '热能回收：精炼燃料产量 +20%',
    lore: '黑曜石地壳被炽亮熔岩裂缝撕开，火山灰层中富含重金属矿砂。',
    hasMoon: false,
  },
  {
    id: 'youlan',
    name: '幽蓝脉冲核',
    subtitle: '高能异常点',
    kind: 'pulsar',
    orbitRadius: 2660,
    angleOffset: -0.46,
    radius: 46,
    scanRadius: 260,
    mineRadius: 175,
    primaryColor: '#8cf9ff',
    secondaryColor: '#3a7eff',
    glowColor: 'rgba(132, 248, 255, 0.56)',
    oreYield: 30,
    stardustReward: 170,
    fuelBonus: 15,
    trait: '双极引力喷流',
    perk: '脉冲校准：航速上限 +12%',
    lore: '高速旋转的致密星核释放对称蓝白喷流，记录着星系最深处的秘密。',
    hasMoon: false,
  },
];

const ANOMALY_TEMPLATES = [
  {
    subkind: 'distress',
    name: '微弱求救信号',
    subtitle: '漂流逃生舱',
    color: '#ffb74d',
    glowColor: 'rgba(255, 183, 77, 0.4)',
    stardust: 65,
    fuel: 22,
    ore: 20,
    desc: '回收遇险勘测舱黑匣子，获得应急燃料与星尘奖励',
  },
  {
    subkind: 'relic',
    name: '古星遗物信号',
    subtitle: '漂浮方碑',
    color: '#5cf2d6',
    glowColor: 'rgba(92, 242, 214, 0.42)',
    stardust: 110,
    fuel: 10,
    ore: 15,
    desc: '破译古代星图碎片，扫描仪波束范围获得永久增幅',
  },
  {
    subkind: 'meteor',
    name: '陨石雨异常区',
    subtitle: '高危碎岩流',
    color: '#ff6e54',
    glowColor: 'rgba(255, 110, 84, 0.36)',
    stardust: 55,
    fuel: -8,
    ore: 65,
    desc: '穿越碎岩流险象环生，消耗少量避障燃料但截获丰厚富矿',
  },
];

/** Generate the full star chart: star, 8 survey bodies, beacon, anomalies, background stars & nebulae. */
export function generateWorld(seed = 7) {
  const rng = createRng(seed);

  // Central Star: Dawn Star
  const star = {
    id: 'dawn_star',
    name: '晨曦主星',
    subtitle: 'G型黄矮星',
    kind: 'star',
    x: 0,
    y: 0,
    radius: 112,
    coronaRadius: 215,
    scoopRadius: 310,
    primaryColor: '#ffd479',
    secondaryColor: '#f38630',
    glowColor: 'rgba(255, 196, 86, 0.48)',
    codex: false,
  };

  // Generate 8 surveyable celestial bodies
  const bodies = BODY_BLUEPRINTS.map((bp, index) => {
    const jitterAngle = rangeRand(rng, -0.14, 0.14);
    const jitterDist = rangeRand(rng, -45, 45);
    const angle = bp.angleOffset + jitterAngle;
    const dist = bp.orbitRadius + jitterDist;
    const x = Math.round(Math.cos(angle) * dist);
    const y = Math.round(Math.sin(angle) * dist);

    // Sub-asteroids for the asteroid belt
    const rocks = [];
    if (bp.kind === 'asteroid_belt') {
      for (let i = 0; i < 18; i++) {
        const ra = rangeRand(rng, 0, Math.PI * 2);
        const rr = rangeRand(rng, 14, bp.radius + 18);
        const sz = rangeRand(rng, 4.5, 12.5);
        const verts = [];
        const nVerts = 6 + Math.floor(rng() * 3);
        for (let v = 0; v < nVerts; v++) {
          const va = (v / nVerts) * Math.PI * 2;
          const vr = sz * rangeRand(rng, 0.68, 1.15);
          verts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
        }
        rocks.push({
          dx: Math.cos(ra) * rr,
          dy: Math.sin(ra) * rr,
          rot: rangeRand(rng, 0, Math.PI * 2),
          rotSpeed: rangeRand(rng, -0.35, 0.35),
          hasCrystal: i % 3 === 0,
          verts,
        });
      }
    }

    // Surface feature seeds for deterministic planetary painting
    const features = [];
    for (let f = 0; f < 6; f++) {
      features.push({
        a: rangeRand(rng, 0, Math.PI * 2),
        r: rangeRand(rng, 0.18, 0.66),
        size: rangeRand(rng, 0.14, 0.34),
        tilt: rangeRand(rng, -0.8, 0.8),
      });
    }

    return {
      ...bp,
      index,
      x,
      y,
      orbitDist: Math.hypot(x, y),
      orbitAngle: angle,
      codex: true,
      scanned: false,
      mined: false,
      scanProgress: 0,
      mineProgress: 0,
      oreLeft: bp.oreYield,
      moonAngle: rangeRand(rng, 0, Math.PI * 2),
      moonDist: bp.radius + (bp.hasRings ? 66 : 36),
      rocks,
      features,
      pulsePhase: rangeRand(rng, 0, Math.PI * 2),
    };
  });

  // Homebound Beacon on the outer edge (framed near the outer pulsar sector)
  const beaconAngle = -0.34 + rangeRand(rng, -0.04, 0.04);
  const beaconDist = 3040;
  const beacon = {
    id: 'homebound_beacon',
    name: '归雁信标',
    subtitle: '深空跃迁灯塔',
    kind: 'beacon',
    x: Math.round(Math.cos(beaconAngle) * beaconDist),
    y: Math.round(Math.sin(beaconAngle) * beaconDist),
    radius: 66,
    scanRadius: 270,
    mineRadius: 195,
    primaryColor: '#5ff5e0',
    secondaryColor: '#f6c25b',
    glowColor: 'rgba(95, 245, 224, 0.5)',
    codex: false,
    activated: false,
    pulsePhase: 0,
  };

  // Random anomaly signals scattered between orbits
  const anomalies = [];
  const anomalyRings = [1080, 1480, 1840, 2140, 2460, 2760];
  for (let i = 0; i < anomalyRings.length; i++) {
    const tmpl = ANOMALY_TEMPLATES[i % ANOMALY_TEMPLATES.length];
    const angle = (i * 1.13 + 0.68) + rangeRand(rng, -0.25, 0.25);
    const dist = anomalyRings[i] + rangeRand(rng, -70, 70);
    const ax = Math.round(Math.cos(angle) * dist);
    const ay = Math.round(Math.sin(angle) * dist);
    const meteors = [];
    if (tmpl.subkind === 'meteor') {
      for (let m = 0; m < 8; m++) {
        meteors.push({
          angle: rangeRand(rng, 0, Math.PI * 2),
          dist: rangeRand(rng, 22, 78),
          speed: rangeRand(rng, 0.45, 1.05),
          size: rangeRand(rng, 3.2, 6.8),
        });
      }
    }
    anomalies.push({
      id: `anomaly_${i + 1}`,
      kind: 'anomaly',
      subkind: tmpl.subkind,
      name: tmpl.name,
      subtitle: tmpl.subtitle,
      x: ax,
      y: ay,
      radius: 24,
      scanRadius: 175,
      mineRadius: 120,
      primaryColor: tmpl.color,
      glowColor: tmpl.glowColor,
      stardust: tmpl.stardust,
      fuel: tmpl.fuel,
      ore: tmpl.ore,
      desc: tmpl.desc,
      resolved: false,
      pulsePhase: rangeRand(rng, 0, Math.PI * 2),
      meteors,
    });
  }

  // Deep-space parallax stars
  const stars = [];
  for (let i = 0; i < 620; i++) {
    const palette = ['#e4f2ff', '#fff5dc', '#a6dfff', '#ffdcad', '#bdf9f0'];
    stars.push({
      x: rangeRand(rng, -WORLD_RADIUS * 1.45, WORLD_RADIUS * 1.45),
      y: rangeRand(rng, -WORLD_RADIUS * 1.45, WORLD_RADIUS * 1.45),
      size: rangeRand(rng, 1.0, 2.8),
      alpha: rangeRand(rng, 0.35, 0.96),
      parallax: i < 220 ? 0.28 : i < 440 ? 0.58 : 0.92,
      color: palette[Math.floor(rng() * palette.length)],
      twinkleSpeed: rangeRand(rng, 0.8, 2.8),
      twinkleOffset: rangeRand(rng, 0, Math.PI * 2),
    });
  }

  // Soft nebula clouds for depth and atmosphere
  const nebulae = [];
  const nebulaColors = [
    ['rgba(24, 108, 138, 0.24)', 'rgba(10, 32, 58, 0)'],
    ['rgba(54, 62, 146, 0.20)', 'rgba(12, 18, 48, 0)'],
    ['rgba(148, 86, 42, 0.16)', 'rgba(32, 18, 12, 0)'],
    ['rgba(28, 136, 124, 0.19)', 'rgba(8, 34, 42, 0)'],
  ];
  for (let i = 0; i < 22; i++) {
    const a = rangeRand(rng, 0, Math.PI * 2);
    const d = rangeRand(rng, 320, WORLD_RADIUS * 0.92);
    nebulae.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      radius: rangeRand(rng, 420, 960),
      colors: nebulaColors[i % nebulaColors.length],
    });
  }

  return {
    seed,
    star,
    bodies,
    beacon,
    anomalies,
    stars,
    nebulae,
  };
}

/** Return every selectable / hoverable map object in one flat list. */
export function getSelectableObjects(world) {
  return [...world.bodies, world.beacon, ...world.anomalies.filter((a) => !a.resolved)];
}

/** Find any celestial target by id. */
export function findWorldObject(world, id) {
  if (!id) return null;
  if (world.beacon.id === id) return world.beacon;
  if (world.star.id === id) return world.star;
  return (
    world.bodies.find((b) => b.id === id) ||
    world.anomalies.find((a) => a.id === id) ||
    null
  );
}
