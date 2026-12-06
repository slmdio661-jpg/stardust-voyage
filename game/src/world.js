/**
 * 《星尘远航 · Stardust Voyage》 v3 — Deterministic Star System Generator
 *
 * Builds the central star (晨曦主星), 8 codex survey bodies, the outer
 * Homebound Beacon (归雁信标), hazard zones, anomaly sites, multi-lobe
 * parallax nebulae, distant tilted spiral galaxies, and 920 twinkling stars.
 */

import { createHazardZones } from './hazards.js';
import { createAnomalies } from './anomalies.js';

export const WORLD_RADIUS = 3800;
export const CODEX_TOTAL = 8;
export const KM_PER_WORLD_UNIT = 0.5;

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Convert world-space distance units to HUD kilometers using the unified scale.
 */
export function worldUnitsToKm(worldDist) {
  const safeDist = Number(worldDist);
  if (!Number.isFinite(safeDist) || safeDist <= 0) return 0;
  return Math.round(safeDist * KM_PER_WORLD_UNIT);
}

/**
 * Normalize an arbitrary seed value into a deterministic integer (defaults to 7).
 */
export function normalizeSeed(seed) {
  if (seed === null || seed === undefined || seed === '') return 7;
  const parsed = Number(seed);
  return Number.isFinite(parsed) ? Math.floor(parsed) : 7;
}

/**
 * Deterministic 32-bit Mulberry32 PRNG.
 * Produces repeatable floats in [0, 1) for any numeric seed (including 0).
 */
export function createSeededRng(seed) {
  const normalized = normalizeSeed(seed);
  let state = (normalized === 0 ? 0x9e3779b9 : normalized) >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sample a uniform float in [min, max).
 */
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Generate procedural surface terrain seeds used by planet renderers.
 */
function buildSurfaceFeatures(rng, count = 8) {
  const features = [];
  for (let i = 0; i < count; i += 1) {
    features.push({
      x: randRange(rng, -0.68, 0.68),
      y: randRange(rng, -0.64, 0.64),
      r: randRange(rng, 0.11, 0.28),
      angle: randRange(rng, 0, Math.PI * 2),
      elongation: randRange(rng, 0.55, 1.45),
      intensity: randRange(rng, 0.5, 1.0),
      seed: rng(),
    });
  }
  return features;
}

/**
 * Generate 32 varied irregular asteroid rocks for the 碎星带 belt,
 * complete with faceted polygons, surface craters, shading tiers, and crystal veins.
 */
function buildAsteroidBeltRocks(rng, beltRadius, count = 32) {
  const rocks = [];
  for (let i = 0; i < count; i += 1) {
    const radialFraction = 0.16 + 0.94 * Math.sqrt((i + 0.35) / count);
    const dist = beltRadius * radialFraction * randRange(rng, 0.85, 1.08);
    const angle = i * GOLDEN_ANGLE + randRange(rng, -0.24, 0.24);

    // Mix small pebbles, medium boulders, and larger mineral-rich chunks
    const tierRoll = rng();
    const size =
      tierRoll < 0.32
        ? randRange(rng, 5.5, 9.5)
        : tierRoll < 0.78
          ? randRange(rng, 9.5, 17.5)
          : randRange(rng, 17.5, 24.5);

    const sides = 5 + Math.floor(rng() * 5); // 5 to 9 facets
    const verts = [];
    for (let s = 0; s < sides; s += 1) {
      const vertexAngle = (s / sides) * Math.PI * 2 + randRange(rng, -0.14, 0.14);
      const vertexRadius = size * randRange(rng, 0.64, 1.15);
      verts.push({
        x: Math.cos(vertexAngle) * vertexRadius,
        y: Math.sin(vertexAngle) * vertexRadius,
      });
    }

    const craterCount = size >= 14 ? 2 + Math.floor(rng() * 2) : size >= 8.5 ? 1 : 0;
    const craters = [];
    for (let c = 0; c < craterCount; c += 1) {
      const cAngle = randRange(rng, 0, Math.PI * 2);
      const cDist = randRange(rng, 0.12, 0.44) * size;
      craters.push({
        cx: Math.cos(cAngle) * cDist,
        cy: Math.sin(cAngle) * cDist,
        cr: randRange(rng, 0.14, 0.27) * size,
      });
    }

    const hasCrystal = i % 3 === 0 || (i % 7 === 2 && size >= 11);
    const crystalColor = i % 2 === 0 ? '#ffcb6b' : '#64f2ff';
    const shade = i % 3;

    rocks.push({
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      rot: randRange(rng, 0, Math.PI * 2),
      rotSpeed: (rng() < 0.5 ? -1 : 1) * randRange(rng, 0.12, 0.48),
      size,
      verts,
      hasCrystal,
      crystalColor,
      glowHalo: hasCrystal,
      shade,
      craters,
    });
  }
  return rocks;
}

/**
 * Generate 920 multi-parallax twinkling stars across 3 depth layers.
 */
function buildStarfield(rng, count = 920) {
  const palette = [
    '#f6f9ff',
    '#d6ecff',
    '#b2daff',
    '#ffe9c4',
    '#ffd29e',
    '#dac6ff',
    '#b4fff0',
    '#ffd6e4',
  ];
  const parallaxLayers = [0.20, 0.50, 0.88];
  const stars = [];

  for (let i = 0; i < count; i += 1) {
    const layer = i < 390 ? 0 : i < 710 ? 1 : 2;
    const span = layer === 0 ? 1950 : layer === 1 ? 2950 : 4200;
    const isBright = rng() > 0.905;

    let size;
    if (layer === 0) {
      size = randRange(rng, 0.7, 1.55);
    } else if (layer === 1) {
      size = randRange(rng, 1.0, isBright ? 2.6 : 2.05);
    } else {
      size = randRange(rng, 1.25, isBright ? 3.35 : 2.35);
    }

    stars.push({
      layer,
      parallax: parallaxLayers[layer],
      x: randRange(rng, -span, span),
      y: randRange(rng, -span, span),
      size,
      alpha: isBright ? randRange(rng, 0.80, 1.0) : randRange(rng, 0.34, 0.82),
      color: palette[Math.floor(rng() * palette.length)],
      twinkleSpeed: randRange(rng, 0.85, 3.25),
      twinkleOffset: randRange(rng, 0, Math.PI * 2),
      crossFlare: isBright && layer >= 1,
    });
  }
  return stars;
}

/**
 * Generate 42 multi-lobe nebula clouds across 3 parallax layers (0.18, 0.34, 0.52)
 * using lush blue/cyan, violet/magenta, and solar-amber/rose cosmic palettes.
 */
function buildNebulae(rng, count = 42) {
  const palettes = [
    // Deep sapphire / teal-cyan
    {
      core: 'rgba(72, 224, 240, 0.38)',
      mid: 'rgba(32, 134, 198, 0.22)',
      outer: 'rgba(14, 52, 112, 0.06)',
    },
    // Amethyst violet / cosmic magenta
    {
      core: 'rgba(166, 98, 248, 0.36)',
      mid: 'rgba(116, 48, 178, 0.21)',
      outer: 'rgba(42, 18, 86, 0.06)',
    },
    // Solar amber / warm dust rose
    {
      core: 'rgba(255, 162, 86, 0.34)',
      mid: 'rgba(212, 88, 92, 0.19)',
      outer: 'rgba(96, 32, 48, 0.05)',
    },
    // Rose magenta / electric plum
    {
      core: 'rgba(238, 94, 176, 0.34)',
      mid: 'rgba(148, 42, 128, 0.19)',
      outer: 'rgba(62, 16, 68, 0.05)',
    },
    // Aurora emerald / glacier cyan
    {
      core: 'rgba(74, 232, 198, 0.34)',
      mid: 'rgba(26, 128, 146, 0.20)',
      outer: 'rgba(12, 54, 78, 0.05)',
    },
    // Cobalt blue / indigo stardust
    {
      core: 'rgba(104, 146, 255, 0.35)',
      mid: 'rgba(48, 72, 182, 0.20)',
      outer: 'rgba(18, 28, 96, 0.05)',
    },
  ];

  const parallaxValues = [0.18, 0.34, 0.52];
  const layerSpans = [1380, 2150, 2950];
  const nebulae = [];

  for (let i = 0; i < count; i += 1) {
    const layerIdx = i % 3;
    const parallax = parallaxValues[layerIdx];
    const spread = layerSpans[layerIdx];
    const angle = i * GOLDEN_ANGLE + randRange(rng, -0.32, 0.32);
    const dist = Math.sqrt((i + 0.45) / count) * spread * randRange(rng, 0.78, 1.08);
    const palette = palettes[i % palettes.length];

    const baseRx = randRange(rng, 250, 520);
    const baseRy = randRange(rng, 170, 370);
    const lobeCount = 3 + (i % 2); // 3 or 4 organic overlapping lobes
    const lobes = [];

    for (let l = 0; l < lobeCount; l += 1) {
      const lobeAngle = (l / lobeCount) * Math.PI * 2 + randRange(rng, -0.5, 0.5);
      const offsetDist = l === 0 ? randRange(rng, 0, 35) : randRange(rng, 70, 190);
      lobes.push({
        ox: Math.cos(lobeAngle) * offsetDist,
        oy: Math.sin(lobeAngle) * offsetDist * 0.75,
        rx: baseRx * randRange(rng, 0.55, 1.02),
        ry: baseRy * randRange(rng, 0.52, 0.96),
        rot: randRange(rng, -Math.PI * 0.5, Math.PI * 0.5),
      });
    }

    nebulae.push({
      x: Math.round(Math.cos(angle) * dist),
      y: Math.round(Math.sin(angle) * dist),
      parallax,
      rotation: randRange(rng, 0, Math.PI),
      alpha: randRange(rng, 0.58, 0.94),
      colorCore: palette.core,
      colorInner: palette.core,
      colorMid: palette.mid,
      colorOuter: palette.outer,
      rx: baseRx,
      ry: baseRy,
      lobes,
    });
  }

  return nebulae;
}

/**
 * Generate 5 prominent distant tilted spiral galaxies.
 * Positioned so key framing views (initial, codex, hazard, victory) enjoy
 * a clear upper-left or panoramic background galaxy without clutter.
 */
function buildGalaxies(rng) {
  const galaxySpecs = [
    // Prominent upper-left galaxy for codex (苍环) & initial views
    {
      x: -225,
      y: -410,
      radius: 205,
      tilt: 0.44,
      rotation: -0.34,
      armColor: '#8cd6ff',
      coreColor: '#ffebc2',
      dustColor: 'rgba(134, 86, 214, 0.42)',
    },
    // Prominent upper-left galaxy visible during southern hazard corridor view
    {
      x: -185,
      y: 95,
      radius: 190,
      tilt: 0.48,
      rotation: 0.28,
      armColor: '#c9a4ff',
      coreColor: '#ffe0ba',
      dustColor: 'rgba(196, 84, 152, 0.38)',
    },
    // Upper-right distant sapphire-gold galaxy (frames eastern outer ring & victory sky without blocking beacon rays)
    {
      x: 825,
      y: -395,
      radius: 168,
      tilt: 0.42,
      rotation: -0.46,
      armColor: '#7cf2e2',
      coreColor: '#fff2cc',
      dustColor: 'rgba(46, 128, 178, 0.40)',
    },
    // Lower-right warm rose-amber spiral galaxy
    {
      x: 560,
      y: 480,
      radius: 174,
      tilt: 0.50,
      rotation: 0.38,
      armColor: '#ffb58a',
      coreColor: '#fff0ce',
      dustColor: 'rgba(168, 68, 92, 0.38)',
    },
    // Outer lower-left cyan-violet spiral galaxy
    {
      x: -595,
      y: 445,
      radius: 168,
      tilt: 0.46,
      rotation: -0.22,
      armColor: '#90c2ff',
      coreColor: '#e8f7ff',
      dustColor: 'rgba(72, 74, 186, 0.40)',
    },
  ];

  return galaxySpecs.map((spec) => ({
    x: Math.round(spec.x + randRange(rng, -24, 24)),
    y: Math.round(spec.y + randRange(rng, -24, 24)),
    radius: spec.radius,
    tilt: spec.tilt,
    rotation: spec.rotation + randRange(rng, -0.08, 0.08),
    parallax: 0.14,
    armColor: spec.armColor,
    coreColor: spec.coreColor,
    dustColor: spec.dustColor,
    arms: 2,
  }));
}

/**
 * Canonical definitions for the 8《星尘图鉴》celestial bodies.
 */
const CODEX_BODY_BLUEPRINTS = [
  {
    id: 'bailu',
    name: '白露',
    subtitle: '霜原行星',
    kind: 'frost',
    orbitRadius: 680,
    angleOffset: -0.62,
    radius: 56,
    oreYield: 45,
    stardustReward: 90,
    fuelBonus: 14,
    trait: '极光冰盖与液态甲烷湖',
    perk: '低温冷凝：推进能耗 -10%',
    shortPerk: '推进能耗 -10%',
    shortLore: '极光冰盖间流淌着幽蓝液态甲烷湖',
    surfaceInfo: '轨道高度 42 km · 地表 -182°C · 极光磁暴与液态甲烷湖',
    lore: '终年被极光磁暴笼罩的冰霜世界，冰裂谷间流淌着幽蓝的液态甲烷湖。',
    primaryColor: '#bceeff',
    secondaryColor: '#4c94bf',
    accentColor: '#66f5d4',
    glowColor: 'rgba(104, 232, 255, 0.48)',
    extra: { hasMoon: true, hasAurora: true },
  },
  {
    id: 'chisha',
    name: '赤砂',
    subtitle: '沙海行星',
    kind: 'dune',
    orbitRadius: 910,
    angleOffset: 0.58,
    radius: 52,
    oreYield: 65,
    stardustReward: 80,
    fuelBonus: 0,
    trait: '风蚀赤铁沙丘与峡谷',
    perk: '矿脉共振：采集矿石 +20%',
    shortPerk: '采集矿石 +20%',
    shortLore: '季风雕琢万里赤铁沙丘与富矿峡谷',
    surfaceInfo: '轨道高度 38 km · 风暴沙丘带 · 暴露高纯度赤铁矿脉',
    lore: '高速季风雕琢出万里赤铁沙丘，干涸峡谷深处埋藏高纯度工业矿脉。',
    primaryColor: '#e58d54',
    secondaryColor: '#984022',
    accentColor: '#ffd499',
    glowColor: 'rgba(238, 144, 84, 0.45)',
    extra: {},
  },
  {
    id: 'suixing',
    name: '碎星带',
    subtitle: '晶矿小行星带',
    kind: 'asteroid_belt',
    orbitRadius: 1180,
    angleOffset: 2.15,
    radius: 84,
    oreYield: 95,
    stardustReward: 85,
    fuelBonus: 10,
    trait: '高纯度硅晶碎岩簇',
    perk: '聚焦采掘束：采矿速度 +25%',
    shortPerk: '采矿速度 +25%',
    shortLore: '古行星崩解遗留的琥珀硅晶碎岩带',
    surfaceInfo: '轨道高度 18 km · 密集碎岩环 · 琥珀色硅晶矿脉',
    lore: '古行星崩解后留下的富矿碎岩簇，岩缝间闪烁着高价值琥珀色硅晶。',
    primaryColor: '#b5a898',
    secondaryColor: '#61564f',
    accentColor: '#ffcb6b',
    glowColor: 'rgba(255, 198, 108, 0.38)',
    extra: {},
  },
  {
    id: 'canghuan',
    name: '苍环',
    subtitle: '带环气态巨行星',
    kind: 'ringed_giant',
    orbitRadius: 1420,
    angleOffset: -1.14,
    radius: 94,
    oreYield: 55,
    stardustReward: 130,
    fuelBonus: 26,
    trait: '三重冰晶光环与翡翠风暴眼',
    perk: '气层采氢：星图巡航持续补燃',
    shortPerk: '巡航持续补燃',
    shortLore: '三重冰晶光环环绕千年翡翠风暴眼',
    surfaceInfo: '轨道高度 120 km · 翡翠风暴气层 · 三重冰晶光环带',
    lore: '星区最壮丽的翡翠色气态巨星，三重冰晶光环与千年风暴眼交相辉映。',
    primaryColor: '#56d6c6',
    secondaryColor: '#256c7e',
    accentColor: '#f5ce84',
    glowColor: 'rgba(88, 224, 212, 0.48)',
    extra: { hasRings: true, ringTilt: -0.30, hasMoon: true, stormAngle: 0.35 },
  },
  {
    id: 'oldport7',
    name: '旧港七号',
    subtitle: '废弃勘测空间站',
    kind: 'station',
    orbitRadius: 1680,
    angleOffset: 0.12,
    radius: 50,
    oreYield: 40,
    stardustReward: 105,
    fuelBonus: 30,
    trait: '自动补给船坞与中继台',
    perk: '船坞重启：可按空格以矿石低价换油',
    shortPerk: '船坞低价换油',
    shortLore: '旧纪元深空补给船坞仍维持低功运转',
    surfaceInfo: '对接轨距 6 km · 旧纪元中继船坞 · 自动燃料泵待命',
    lore: '旧纪元深空补给船坞仍在低功耗运转，重启后能以优惠比例将矿石换为燃料。',
    primaryColor: '#bbd9eb',
    secondaryColor: '#537087',
    accentColor: '#6ef5e4',
    glowColor: 'rgba(116, 226, 242, 0.48)',
    extra: { canTrade: true },
  },
  {
    id: 'canglan',
    name: '沧澜',
    subtitle: '汐海行星',
    kind: 'ocean',
    orbitRadius: 2040,
    angleOffset: -2.38,
    radius: 62,
    oreYield: 50,
    stardustReward: 135,
    fuelBonus: 18,
    trait: '荧光潮汐列岛与深海涡流',
    perk: '广域测绘：扫描半径 +22%',
    shortPerk: '扫描半径 +22%',
    shortLore: '夜侧群岛泛起百里青绿生物荧光潮',
    surfaceInfo: '轨道高度 54 km · 全球深海 · 夜侧生物荧光群岛',
    lore: '被深邃海洋覆盖的潮汐行星，夜半球群岛泛起绵延百里的青绿色生物荧光。',
    primaryColor: '#3a90e8',
    secondaryColor: '#133d7a',
    accentColor: '#57f7d6',
    glowColor: 'rgba(78, 188, 255, 0.48)',
    extra: { hasMoon: true },
  },
  {
    id: 'yinghuo',
    name: '荧惑裂谷',
    subtitle: '熔岩裂谷行星',
    kind: 'lava',
    orbitRadius: 2420,
    angleOffset: 1.44,
    radius: 60,
    oreYield: 85,
    stardustReward: 150,
    fuelBonus: 0,
    trait: '黑曜石地幔裂隙与火山口',
    perk: '地热精炼：矿石炼油产量 +25%',
    shortPerk: '矿石炼油 +25%',
    shortLore: '黑曜石地幔裂隙持续喷涌炽白熔岩',
    surfaceInfo: '轨道高度 66 km · 炽热熔岩裂隙 · 重金属火山灰层',
    lore: '焦黑黑曜石地壳布满炽白熔岩裂隙，剧烈地热持续喷涌珍贵重金属矿尘。',
    primaryColor: '#3d282c',
    secondaryColor: '#ff5d24',
    accentColor: '#ffd159',
    glowColor: 'rgba(255, 104, 48, 0.56)',
    extra: {},
  },
  {
    id: 'youlan',
    name: '幽蓝脉冲核',
    subtitle: '高能异常天体',
    kind: 'pulsar',
    orbitRadius: 2780,
    angleOffset: -0.44,
    radius: 50,
    oreYield: 35,
    stardustReward: 190,
    fuelBonus: 16,
    trait: '双极引力喷流与强磁层',
    perk: '脉冲校准：飞船航速上限 +14%',
    shortPerk: '航速上限 +14%',
    shortLore: '致密脉冲星双极蓝白喷流照亮外环',
    surfaceInfo: '安全轨距 180 km · 致密脉冲星核 · 双极蓝白喷流',
    lore: '极高速自转的致密脉冲星核，双极相对论蓝白喷流照亮整个外环深空。',
    primaryColor: '#a2e8ff',
    secondaryColor: '#3268ff',
    accentColor: '#e6fbff',
    glowColor: 'rgba(112, 200, 255, 0.64)',
    extra: {},
  },
];

/**
 * Generate the complete deterministic star system for a given seed.
 */
export function generateStarSystem(seed = 7) {
  const normalizedSeed = normalizeSeed(seed);
  const rng = createSeededRng(normalizedSeed);
  const systemSpin = normalizedSeed === 7 ? 0 : ((normalizedSeed - 7) * 0.37) % (Math.PI * 2);

  const star = {
    id: 'dawn_star',
    name: '晨曦主星',
    subtitle: 'G型黄矮星',
    kind: 'star',
    x: 0,
    y: 0,
    radius: 118,
    coronaRadius: 230,
    scoopRadius: 340,
    scanRadius: 340,
    mineRadius: 0,
    closeupRadius: 0,
    primaryColor: '#ffd87a',
    secondaryColor: '#f27d2e',
    accentColor: '#fff4c9',
    glowColor: 'rgba(255, 196, 86, 0.52)',
    codex: false,
    scanned: false,
    mined: false,
    shortLore: '黄金恒星日冕圈可免费补充液氢燃料',
    lore: '恒星系核心主星，飞船进入日冕采氢圈后可自动免费补充液氢燃料。',
    surfaceInfo: '恒星采氢圈 · 靠近自动免费补燃',
  };

  const bodies = CODEX_BODY_BLUEPRINTS.map((bp) => {
    const angle = bp.angleOffset + systemSpin;
    const x = Math.round(Math.cos(angle) * bp.orbitRadius);
    const y = Math.round(Math.sin(angle) * bp.orbitRadius);

    return {
      id: bp.id,
      name: bp.name,
      subtitle: bp.subtitle,
      kind: bp.kind,
      orbitRadius: bp.orbitRadius,
      angleOffset: bp.angleOffset,
      angle,
      radius: bp.radius,
      x,
      y,
      oreYield: bp.oreYield,
      oreLeft: bp.oreYield,
      stardustReward: bp.stardustReward,
      fuelBonus: bp.fuelBonus,
      trait: bp.trait,
      perk: bp.perk,
      shortPerk: bp.shortPerk,
      shortLore: bp.shortLore,
      surfaceInfo: bp.surfaceInfo,
      lore: bp.lore,
      primaryColor: bp.primaryColor,
      secondaryColor: bp.secondaryColor,
      accentColor: bp.accentColor,
      glowColor: bp.glowColor,
      ...bp.extra,
      scanRadius: Math.round(bp.radius * 2.55 + 98),
      mineRadius: Math.round(bp.radius * 1.85 + 78),
      closeupRadius: Math.round(bp.radius * 3.6 + 90),
      features: buildSurfaceFeatures(rng, 8),
      rocks: bp.kind === 'asteroid_belt' ? buildAsteroidBeltRocks(rng, bp.radius, 32) : [],
      scanned: false,
      mined: false,
      scanProgress: 0,
      codex: true,
      moonAngle: randRange(rng, 0, Math.PI * 2),
      moonDist: bp.extra.hasMoon ? Math.round(bp.radius * 1.95 + 24) : 0,
      pulsePhase: randRange(rng, 0, Math.PI * 2),
    };
  });

  const beaconDist = 3160;
  const beaconAngle = -0.31 + systemSpin;
  const beacon = {
    id: 'homebound_beacon',
    name: '归雁信标',
    subtitle: '深空跃迁灯塔',
    kind: 'beacon',
    orbitRadius: beaconDist,
    angle: beaconAngle,
    x: Math.round(Math.cos(beaconAngle) * beaconDist),
    y: Math.round(Math.sin(beaconAngle) * beaconDist),
    radius: 74,
    scanRadius: 300,
    mineRadius: 230,
    closeupRadius: 315,
    primaryColor: '#ffd978',
    secondaryColor: '#5ff4e6',
    accentColor: '#fff6d6',
    glowColor: 'rgba(255, 214, 108, 0.58)',
    codex: false,
    scanned: false,
    mined: false,
    oreLeft: 0,
    oreYield: 0,
    pulsePhase: 0.4,
    trait: '远航归途跃迁共振阵',
    perk: '集齐 8/8 星尘图鉴后激活归航跃迁',
    shortPerk: '8/8 归航跃迁',
    shortLore: '集齐八枚星尘图鉴后点亮跃迁归途',
    surfaceInfo: '外环深空 · 跃迁信标阵 · 集齐 8/8 图鉴共振归航',
    lore: '屹立于星区外环的远古跃迁灯塔，唯有录入 8/8 完整星尘图鉴方可启动归航谐振。',
  };

  const hazards = createHazardZones(rng, star, bodies, beacon);
  const anomalies = createAnomalies(rng, bodies, hazards);

  return {
    seed: normalizedSeed,
    radius: WORLD_RADIUS,
    star,
    bodies,
    beacon,
    hazards,
    anomalies,
    stars: buildStarfield(rng, 920),
    nebulae: buildNebulae(rng, 42),
    galaxies: buildGalaxies(rng),
  };
}

/**
 * Return all map entities that the player can click or hover to target.
 */
export function getSelectableBodies(world) {
  if (!world) return [];
  return [
    world.star,
    ...(world.bodies || []),
    world.beacon,
    ...(world.anomalies || []),
  ].filter(Boolean);
}

/**
 * Look up any celestial body, star, beacon, or anomaly site by its unique ID.
 */
export function findCelestialById(world, id) {
  if (!world || !id) return null;
  if (world.star && world.star.id === id) return world.star;
  if (world.beacon && world.beacon.id === id) return world.beacon;
  const body = (world.bodies || []).find((entry) => entry.id === id);
  if (body) return body;
  return (world.anomalies || []).find((entry) => entry.id === id) || null;
}
