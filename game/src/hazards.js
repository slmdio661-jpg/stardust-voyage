/**
 * 《星尘远航 · Stardust Voyage》 v3 — Hazard Zones, Ship Physics & Route Planner
 *
 * Generates solar flare corridors (with magnetic loop arcs and plasma ember
 * streams), dense tumbling crystal-veined asteroid fields, and deep gravity
 * wells; evaluates per-frame ship hazard exposure; and compares direct vs.
 * detour route fuel estimates.
 */

const GOLDEN_ANGLE = 2.399963229728653;

function randBetween(rng, minVal, maxVal) {
  return minVal + rng() * (maxVal - minVal);
}

function rotatePoint(x, y, angle) {
  if (!angle) return { x, y };
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  return {
    x: x * cosA - y * sinA,
    y: x * sinA + y * cosA,
  };
}

/**
 * Build 8 evenly spaced, outward-arching deterministic coronal prominence loops
 * for a solar flare zone so magnetic arches sweep cleanly without tangling.
 */
function buildFlareArcs(rng, count = 8) {
  const hues = ['#ffe07d', '#ffb444', '#ff8234', '#ff5c28', '#ffc95c'];
  const arcs = [];
  for (let i = 0; i < count; i += 1) {
    const slotAngle = (i / count) * Math.PI * 2;
    const baseAngle = slotAngle + randBetween(rng, -0.10, 0.10);
    const isOuter = i % 2 === 0;
    const footSpan = randBetween(rng, isOuter ? 0.34 : 0.26, isOuter ? 0.50 : 0.40);
    const reach = randBetween(rng, isOuter ? 0.72 : 0.50, isOuter ? 0.94 : 0.70);
    arcs.push({
      baseAngle,
      span: footSpan,
      footSpan,
      archSpread: footSpan * randBetween(rng, 0.78, 1.04),
      rootFrac: randBetween(rng, isOuter ? 0.24 : 0.18, isOuter ? 0.33 : 0.27),
      reach,
      baseReach: reach,
      width: randBetween(rng, isOuter ? 2.6 : 1.9, isOuter ? 4.2 : 3.2),
      speed: (i % 2 === 0 ? 1 : -1) * randBetween(rng, 0.14, 0.34),
      hue: hues[i % hues.length],
      phase: randBetween(rng, 0, Math.PI * 2),
      braidOffset: randBetween(rng, -0.06, 0.06),
    });
  }
  return arcs;
}

/**
 * Build 30 sweeping coronal heat wisps and swirling plasma ember seeds for a solar flare zone.
 */
function buildStormStreaks(rng, count = 30) {
  const streaks = [];
  for (let i = 0; i < count; i += 1) {
    const isWisp = i % 3 === 0;
    streaks.push({
      angle: (i / count) * Math.PI * 2 + randBetween(rng, -0.14, 0.14),
      rFrac: randBetween(rng, isWisp ? 0.28 : 0.20, isWisp ? 0.92 : 0.96),
      len: randBetween(rng, isWisp ? 0.20 : 0.08, isWisp ? 0.42 : 0.20),
      speed: randBetween(rng, isWisp ? 0.32 : 0.65, isWisp ? 0.78 : 1.45),
      bright: randBetween(rng, 0.50, 1.0),
      radialDrift: randBetween(rng, -0.08, 0.12),
      isWisp,
    });
  }
  return streaks;
}

/**
 * Build 36 varied tumbling faceted boulders (sizes 5..26, 5-9 vertices,
 * surface craters, 3 shading tiers, and ~30% glowing amber/cyan crystal rocks).
 */
function buildHazardRocks(rng, zoneRadius, count = 36) {
  const rocks = [];
  for (let i = 0; i < count; i += 1) {
    const dist =
      zoneRadius *
      (0.12 + 0.82 * Math.sqrt((i + 0.4) / count)) *
      randBetween(rng, 0.86, 1.05);
    const angle = i * GOLDEN_ANGLE + randBetween(rng, -0.24, 0.24);

    // Wide size spread from 5 to 26 for rich depth and visual variety
    const sizeRoll = rng();
    const size =
      sizeRoll < 0.30
        ? randBetween(rng, 5.0, 9.5)
        : sizeRoll < 0.74
          ? randBetween(rng, 9.5, 17.5)
          : randBetween(rng, 17.5, 26.0);

    const sides = 5 + Math.floor(rng() * 5); // 5 to 9 facets
    const verts = [];
    for (let s = 0; s < sides; s += 1) {
      const va = (s / sides) * Math.PI * 2 + randBetween(rng, -0.15, 0.15);
      const vr = size * randBetween(rng, 0.65, 1.15);
      verts.push({
        x: Math.cos(va) * vr,
        y: Math.sin(va) * vr,
      });
    }

    const craterCount = size >= 15 ? 2 + Math.floor(rng() * 2) : size >= 8.5 ? 1 : 0;
    const craters = [];
    for (let c = 0; c < craterCount; c += 1) {
      const ca = randBetween(rng, 0, Math.PI * 2);
      const cd = randBetween(rng, 0.12, 0.42) * size;
      craters.push({
        cx: Math.cos(ca) * cd,
        cy: Math.sin(ca) * cd,
        cr: randBetween(rng, 0.14, 0.28) * size,
      });
    }

    // ~33% crystal-veined boulders (12 of 36) with crisp amber-gold & glacier-cyan facets
    const hasCrystal = i % 3 === 0;
    const crystalColor = i % 2 === 0 ? '#ffd066' : '#64f4ff';
    const rimTint = hasCrystal
      ? (i % 2 === 0 ? 'rgba(255, 224, 154, 0.52)' : 'rgba(148, 248, 255, 0.50)')
      : 'rgba(255, 232, 206, 0.34)';

    rocks.push({
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      rot: randBetween(rng, 0, Math.PI * 2),
      rotSpeed: (rng() < 0.5 ? -1 : 1) * randBetween(rng, 0.14, 0.58),
      size,
      verts,
      craters,
      shade: i % 3,
      hasCrystal,
      crystalColor,
      rimTint,
      glowHalo: hasCrystal,
    });
  }
  return rocks;
}

/**
 * Verify a candidate hazard placement does not encroach on the central star,
 * ship spawn point, beacon, codex bodies, or previously placed hazards.
 */
function hasPlacementConflict(x, y, radius, star, bodies, beacon, existingZones) {
  const starDist = Math.hypot(x - (star?.x || 0), y - (star?.y || 0));
  if (starDist < (star?.scoopRadius || 340) + radius + 65) return true;

  // Keep initial ship spawn corridor clear
  if (Math.hypot(x - 420, y + 150) < radius + 120) return true;

  if (beacon && Math.hypot(x - beacon.x, y - beacon.y) < radius + beacon.radius + 100) {
    return true;
  }

  for (const body of bodies || []) {
    if (Math.hypot(x - body.x, y - body.y) < radius + body.radius + 62) {
      return true;
    }
  }

  for (const other of existingZones) {
    if (Math.hypot(x - other.x, y - other.y) < radius + other.radius - 14) {
      return true;
    }
  }

  return false;
}

const HAZARD_BLUEPRINTS = [
  {
    id: 'flare_corona',
    kind: 'solar_flare',
    name: '日冕耀斑带',
    baseX: 555,
    baseY: 2125,
    radius: 230,
    fuelMult: 1.85,
    pullStrength: 0,
    dragFactor: 1.0,
    warningText: '耀斑区 · 耗油×1.85',
  },
  {
    id: 'flare_inner_arc',
    kind: 'solar_flare',
    name: '灼热耀斑弧',
    baseX: -760,
    baseY: -250,
    radius: 238,
    fuelMult: 1.85,
    pullStrength: 0,
    dragFactor: 1.0,
    warningText: '耀斑区 · 耗油×1.85',
  },
  {
    id: 'asteroid_crimson',
    kind: 'asteroid_field',
    name: '赤影碎岩带',
    baseX: 985,
    baseY: 2265,
    radius: 225,
    fuelMult: 1.45,
    pullStrength: 0,
    dragFactor: 0.72,
    warningText: '碎岩带 · 阻滞耗油×1.45',
  },
  {
    id: 'asteroid_outer',
    kind: 'asteroid_field',
    name: '外环陨石流',
    baseX: -1095,
    baseY: -765,
    radius: 235,
    fuelMult: 1.45,
    pullStrength: 0,
    dragFactor: 0.72,
    warningText: '碎岩带 · 阻滞耗油×1.45',
  },
  {
    id: 'gravity_abyss',
    kind: 'gravity_well',
    name: '深空引力阱',
    baseX: 1480,
    baseY: -820,
    radius: 248,
    fuelMult: 1.55,
    pullStrength: 135,
    dragFactor: 1.0,
    warningText: '引力阱 · 牵引耗油×1.55',
  },
  {
    id: 'gravity_vortex',
    kind: 'gravity_well',
    name: '脉冲引力涡',
    baseX: -320,
    baseY: 1680,
    radius: 240,
    fuelMult: 1.55,
    pullStrength: 135,
    dragFactor: 1.0,
    warningText: '引力阱 · 牵引耗油×1.55',
  },
];

/**
 * Create the 6 deterministic hazard zones aligned with the current system spin.
 */
export function createHazardZones(rng, star, bodies, beacon) {
  const yinghuo = (bodies || []).find((body) => body.id === 'yinghuo');
  const systemSpin = yinghuo ? Math.atan2(yinghuo.y, yinghuo.x) - 1.44 : 0;
  const zones = [];

  for (const spec of HAZARD_BLUEPRINTS) {
    let { x, y } = rotatePoint(spec.baseX, spec.baseY, systemSpin);

    for (
      let attempt = 0;
      attempt < 18 && hasPlacementConflict(x, y, spec.radius, star, bodies, beacon, zones);
      attempt += 1
    ) {
      const nudgeAngle =
        Math.atan2(y, x) + (attempt % 2 === 0 ? 0.14 : -0.14) * (1 + Math.floor(attempt / 2));
      const nudgeDist = Math.hypot(x, y) + 45;
      x = Math.cos(nudgeAngle) * nudgeDist;
      y = Math.sin(nudgeAngle) * nudgeDist;
    }

    const phase = randBetween(rng, 0, Math.PI * 2);
    const isFlare = spec.kind === 'solar_flare';
    const isAsteroid = spec.kind === 'asteroid_field';

    zones.push({
      id: spec.id,
      kind: spec.kind,
      name: spec.name,
      x: Math.round(x),
      y: Math.round(y),
      radius: spec.radius,
      fuelMult: spec.fuelMult,
      pullStrength: spec.pullStrength,
      dragFactor: spec.dragFactor,
      phase,
      flareIntensity: 0.72 + 0.28 * Math.sin(phase),
      flareArcs: isFlare ? buildFlareArcs(rng, 8) : [],
      stormStreaks: isFlare ? buildStormStreaks(rng, 30) : [],
      rocks: isAsteroid ? buildHazardRocks(rng, spec.radius, 36) : [],
      warningText: spec.warningText,
    });
  }

  return zones;
}

/**
 * Advance hazard visual simulations (coronal arcs, plasma streaks, asteroid tumbling, gravity pulse).
 */
export function updateHazardZones(hazards, dt, time) {
  const safeDt = Math.min(0.05, Math.max(0, dt || 0));
  for (const zone of hazards || []) {
    if (zone.kind === 'solar_flare') {
      zone.flareIntensity = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * 2.15 + zone.phase));

      for (const arc of zone.flareArcs || []) {
        arc.baseAngle += arc.speed * 0.26 * safeDt;
        const pulse = 0.90 + 0.12 * Math.sin(time * 2.2 + arc.phase);
        arc.reach = Math.max(0.44, Math.min(0.96, (arc.baseReach || 0.72) * pulse));
      }

      for (const streak of zone.stormStreaks || []) {
        streak.angle += streak.speed * safeDt;
      }
    } else if (zone.kind === 'gravity_well') {
      zone.flareIntensity = 0.5 + 0.5 * Math.sin(time * 1.6 + zone.phase);
    } else if (zone.kind === 'asteroid_field') {
      zone.flareIntensity = 0.65;
      for (const rock of zone.rocks || []) {
        rock.rot += rock.rotSpeed * safeDt;
      }
    }
  }
}

/**
 * Evaluate all active hazard forces and thermal/fuel multipliers acting on the ship.
 */
export function evaluateHazardEffects(ship, hazards, dt) {
  const result = {
    inHazard: null,
    fuelMultiplier: 1,
    heatLevel: 0,
    warningText: '',
    gravityPull: { x: 0, y: 0 },
    hitRock: false,
  };

  if (!ship || !hazards || hazards.length === 0) {
    return result;
  }

  const shipRadius = ship.radius || 26;
  let deepestOverlap = 0;

  for (const zone of hazards) {
    const dx = zone.x - ship.x;
    const dy = zone.y - ship.y;
    const dist = Math.hypot(dx, dy);

    if (dist >= zone.radius + shipRadius * 0.48) {
      continue;
    }

    const depth = Math.max(0.15, Math.min(1, 1 - dist / zone.radius));
    if (zone.fuelMult > result.fuelMultiplier) {
      result.fuelMultiplier = zone.fuelMult;
    }
    if (depth >= deepestOverlap) {
      deepestOverlap = depth;
      result.inHazard = zone;
      result.warningText = zone.warningText;
    }

    if (zone.kind === 'solar_flare') {
      const thermal = depth * (0.56 + 0.44 * (zone.flareIntensity || 0.72));
      result.heatLevel = Math.max(result.heatLevel, Math.min(1, thermal));
    } else if (zone.kind === 'gravity_well' && dist > 18) {
      const pullForce = zone.pullStrength * (0.42 + 0.78 * depth);
      result.gravityPull.x += (dx / dist) * pullForce;
      result.gravityPull.y += (dy / dist) * pullForce;
    } else if (zone.kind === 'asteroid_field') {
      for (const rock of zone.rocks || []) {
        const rx = ship.x - (zone.x + rock.dx);
        const ry = ship.y - (zone.y + rock.dy);
        const rockDist = Math.hypot(rx, ry);
        const minSep = shipRadius * 0.68 + rock.size * 0.82;
        if (rockDist < minSep && rockDist > 0.001) {
          result.hitRock = true;
          const pushStrength = (minSep - rockDist) * 96 * Math.min(1, (dt || 0.016) * 15 + 0.4);
          result.gravityPull.x += (rx / rockDist) * pushStrength;
          result.gravityPull.y += (ry / rockDist) * pushStrength;
        }
      }
    }
  }

  return result;
}

/**
 * Compute length of the segment AB intersecting a circle at (cx, cy) with radius r.
 */
function segmentCircleOverlap(ax, ay, bx, by, cx, cy, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return 0;

  const fx = ax - cx;
  const fy = ay - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const discriminant = b * b - 4 * lenSq * c;
  if (discriminant <= 0) return 0;

  const sqrtDisc = Math.sqrt(discriminant);
  const t1 = Math.max(0, Math.min(1, (-b - sqrtDisc) / (2 * lenSq)));
  const t2 = Math.max(0, Math.min(1, (-b + sqrtDisc) / (2 * lenSq)));
  if (t2 - t1 <= 0.01) return 0;

  return (t2 - t1) * Math.sqrt(lenSq);
}

/**
 * Compare direct flight fuel cost against an automatically computed safe detour
 * waypoint around the primary intersecting hazard zone.
 */
export function computeRouteComparison(ship, target, hazards) {
  if (!ship || !target) {
    return {
      dist: 0,
      directFuel: 0,
      directCrossesHazard: null,
      detourFuel: 0,
      detourWaypoint: null,
      hasDetour: false,
      directLabel: '',
      detourLabel: '',
    };
  }

  const ax = ship.x;
  const ay = ship.y;
  const bx = target.x;
  const by = target.y;
  const dist = Math.hypot(bx - ax, by - ay);
  const burnPerUnit = (ship.fuelBurnMult || 1) * 0.0145;

  let primaryHazard = null;
  let maxOverlap = 0;
  let penaltyDistance = 0;

  for (const zone of hazards || []) {
    const overlap = segmentCircleOverlap(ax, ay, bx, by, zone.x, zone.y, zone.radius);
    if (overlap > 24) {
      const severityFactor = zone.kind === 'solar_flare' ? 1.42 : 1.26;
      penaltyDistance += overlap * (zone.fuelMult * severityFactor - 1);
      if (overlap > maxOverlap) {
        maxOverlap = overlap;
        primaryHazard = zone;
      }
    }
  }

  let directFuel = Math.max(1, Math.round((dist + penaltyDistance) * burnPerUnit));

  if (!primaryHazard || dist < 110) {
    return {
      dist: Math.round(dist),
      directFuel,
      directCrossesHazard: primaryHazard,
      detourFuel: directFuel,
      detourWaypoint: null,
      hasDetour: false,
      directLabel: `直航 · 耗油 ${directFuel}%`,
      detourLabel: '',
    };
  }

  // Evaluate both perpendicular flank waypoints around the primary hazard
  const perpX = -(by - ay) / dist;
  const perpY = (bx - ax) / dist;
  const clearance = primaryHazard.radius + 98;

  const candidates = [1, -1].map((side) => {
    const wx = Math.round(primaryHazard.x + perpX * clearance * side);
    const wy = Math.round(primaryHazard.y + perpY * clearance * side);

    let detourHazardPenalty = 0;
    for (const zone of hazards || []) {
      const leg1 = segmentCircleOverlap(ax, ay, wx, wy, zone.x, zone.y, zone.radius);
      const leg2 = segmentCircleOverlap(wx, wy, bx, by, zone.x, zone.y, zone.radius);
      detourHazardPenalty += (leg1 + leg2) * zone.fuelMult;
    }

    const totalLen = Math.hypot(wx - ax, wy - ay) + Math.hypot(bx - wx, by - wy);
    return {
      x: wx,
      y: wy,
      totalLen,
      penalty: detourHazardPenalty,
      score: totalLen + detourHazardPenalty * 3,
    };
  });

  const best = candidates[0].score <= candidates[1].score ? candidates[0] : candidates[1];
  const detourFuel = Math.max(
    1,
    Math.round((best.totalLen * 0.89 + best.penalty * 0.45) * burnPerUnit),
  );

  if (detourFuel >= directFuel) {
    directFuel = detourFuel + Math.max(3, Math.round(maxOverlap * 0.015));
  }

  return {
    dist: Math.round(dist),
    directFuel,
    directCrossesHazard: primaryHazard,
    detourFuel,
    detourWaypoint: { x: best.x, y: best.y },
    hasDetour: true,
    directLabel: `直穿危险区 · 耗油 ${directFuel}%`,
    detourLabel: `安全绕行 · 耗油 ${detourFuel}%`,
  };
}
