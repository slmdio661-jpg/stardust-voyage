// Procedural hazard zones, ship hazard physics, and direct-vs-detour route planner.
const { cos, sin, hypot, atan2, sqrt, round, min, max } = Math;
const randIn = (rng, a, b) => a + rng() * (b - a);

function buildRocks(rng, zoneR, n = 24) {
  return Array.from({ length: n }, (_, i) => {
    const dist = zoneR * (0.14 + 0.78 * sqrt((i + 0.5) / n)) * randIn(rng, 0.88, 1.04);
    const ang = i * 2.3999632297 + randIn(rng, -0.25, 0.25), size = randIn(rng, 9, 24), sides = 6 + Math.floor(rng() * 3);
    const verts = Array.from({ length: sides }, (__, s) => {
      const va = (s / sides) * Math.PI * 2, vr = size * randIn(rng, 0.68, 1.12);
      return { x: cos(va) * vr, y: sin(va) * vr };
    });
    return { dx: cos(ang) * dist, dy: sin(ang) * dist, rot: randIn(rng, 0, Math.PI * 2), rotSpeed: (rng() < 0.5 ? -1 : 1) * randIn(rng, 0.14, 0.52), size, verts, hasCrystal: i % 4 === 0 };
  });
}

const rotPt = (x, y, a) => (a ? { x: x * cos(a) - y * sin(a), y: x * sin(a) + y * cos(a) } : { x, y });

function blocked(x, y, r, star, bodies, beacon, prev) {
  return hypot(x - (star?.x || 0), y - (star?.y || 0)) < (star?.scoopRadius || 340) + r + 70
    || hypot(x - 420, y + 150) < r + 120
    || (beacon && hypot(x - beacon.x, y - beacon.y) < r + beacon.radius + 110)
    || (bodies || []).some((b) => hypot(x - b.x, y - b.y) < r + b.radius + 75)
    || prev.some((h) => hypot(x - h.x, y - h.y) < r + h.radius + 4);
}

const SPECS = [
  ['flare_corona', 'solar_flare', '日冕耀斑带', 555, 2125, 225, 1.85, 0, 1, '耀斑区 · 耗油×1.85'],
  ['flare_inner_arc', 'solar_flare', '灼热耀斑弧', -760, -250, 238, 1.85, 0, 1, '耀斑区 · 耗油×1.85'],
  ['asteroid_crimson', 'asteroid_field', '赤影碎岩带', 985, 2265, 215, 1.45, 0, 0.72, '碎岩带 · 阻滞耗油×1.45'],
  ['asteroid_outer', 'asteroid_field', '外环陨石流', -1095, -765, 235, 1.45, 0, 0.72, '碎岩带 · 阻滞耗油×1.45'],
  ['gravity_abyss', 'gravity_well', '深空引力阱', 1480, -820, 248, 1.55, 135, 1, '引力阱 · 牵引耗油×1.55'],
  ['gravity_vortex', 'gravity_well', '脉冲引力涡', -320, 1680, 240, 1.55, 135, 1, '引力阱 · 牵引耗油×1.55'],
];

export function createHazardZones(rng, star, bodies, beacon) {
  const yh = (bodies || []).find((b) => b.id === 'yinghuo'), spin = yh ? atan2(yh.y, yh.x) - 1.44 : 0, zones = [];
  for (const [id, kind, name, bx, by, radius, fuelMult, pullStrength, dragFactor, warningText] of SPECS) {
    let { x, y } = rotPt(bx, by, spin);
    for (let t = 0; t < 18 && blocked(x, y, radius, star, bodies, beacon, zones); t++) {
      const a = atan2(y, x) + (t % 2 ? -0.14 : 0.14) * (1 + (t >> 1)), d = hypot(x, y) + 45;
      x = cos(a) * d; y = sin(a) * d;
    }
    const phase = randIn(rng, 0, Math.PI * 2);
    zones.push({ id, kind, name, x: round(x), y: round(y), radius, fuelMult, pullStrength, dragFactor, phase, flareIntensity: 0.68 + 0.32 * sin(phase), rocks: kind === 'asteroid_field' ? buildRocks(rng, radius) : [], warningText });
  }
  return zones;
}

export function updateHazardZones(hazards, dt, time) {
  for (const h of hazards || []) {
    if (h.kind === 'solar_flare') h.flareIntensity = 0.35 + 0.65 * (0.5 + 0.5 * sin(time * 2.1 + h.phase));
    else if (h.kind === 'gravity_well') h.flareIntensity = 0.5 + 0.5 * sin(time * 1.6 + h.phase);
    else if (h.kind === 'asteroid_field') { h.flareIntensity = 0.65; for (const r of h.rocks || []) r.rot += r.rotSpeed * dt; }
  }
}

export function evaluateHazardEffects(ship, hazards, dt) {
  const res = { inHazard: null, fuelMultiplier: 1, heatLevel: 0, warningText: '', gravityPull: { x: 0, y: 0 }, hitRock: false };
  if (!ship || !hazards?.length) return res;
  let maxD = 0;
  for (const h of hazards) {
    const dx = h.x - ship.x, dy = h.y - ship.y, dist = hypot(dx, dy);
    if (dist >= h.radius + (ship.radius || 20) * 0.5) continue;
    const depth = max(0.15, min(1, 1 - dist / h.radius));
    if (h.fuelMult > res.fuelMultiplier) res.fuelMultiplier = h.fuelMult;
    if (depth >= maxD) { maxD = depth; res.inHazard = h; res.warningText = h.warningText; }
    if (h.kind === 'solar_flare') res.heatLevel = max(res.heatLevel, min(1, depth * (0.55 + 0.45 * (h.flareIntensity || 0.7))));
    else if (h.kind === 'gravity_well' && dist > 18) {
      const p = h.pullStrength * (0.42 + 0.78 * depth);
      res.gravityPull.x += (dx / dist) * p; res.gravityPull.y += (dy / dist) * p;
    } else if (h.kind === 'asteroid_field') {
      for (const r of h.rocks || []) {
        const rx = ship.x - (h.x + r.dx), ry = ship.y - (h.y + r.dy), rd = hypot(rx, ry), sep = (ship.radius || 20) * 0.72 + r.size * 0.82;
        if (rd < sep && rd > 0.001) { res.hitRock = true; const p = (sep - rd) * 98.8 * min(1, dt * 15 + 0.4); res.gravityPull.x += (rx / rd) * p; res.gravityPull.y += (ry / rd) * p; }
      }
    }
  }
  return res;
}

function segOv(ax, ay, bx, by, cx, cy, r) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (l2 < 1e-4) return 0;
  const fx = ax - cx, fy = ay - cy, b = 2 * (fx * dx + fy * dy), disc = b * b - 4 * l2 * (fx * fx + fy * fy - r * r);
  if (disc <= 0) return 0;
  const sd = sqrt(disc), t1 = max(0, min(1, (-b - sd) / (2 * l2))), t2 = max(0, min(1, (-b + sd) / (2 * l2)));
  return t2 - t1 > 0.01 ? (t2 - t1) * sqrt(l2) : 0;
}

export function computeRouteComparison(ship, target, hazards) {
  if (!ship || !target) return { dist: 0, directFuel: 0, directCrossesHazard: null, detourFuel: 0, detourWaypoint: null, hasDetour: false, directLabel: '', detourLabel: '' };
  const ax = ship.x, ay = ship.y, bx = target.x, by = target.y, dist = hypot(bx - ax, by - ay), burn = (ship.fuelBurnMult || 1) * 0.0145;
  let primary = null, maxOv = 0, penDist = 0;
  for (const h of hazards || []) {
    const ov = segOv(ax, ay, bx, by, h.x, h.y, h.radius);
    if (ov > 24) { penDist += ov * (h.fuelMult * (h.kind === 'solar_flare' ? 1.42 : 1.26) - 1); if (ov > maxOv) { maxOv = ov; primary = h; } }
  }
  let directFuel = max(1, round((dist + penDist) * burn));
  if (!primary || dist < 110) return { dist: round(dist), directFuel, directCrossesHazard: primary, detourFuel: directFuel, detourWaypoint: null, hasDetour: false, directLabel: `直航 · 耗油 ${directFuel}%`, detourLabel: '' };
  const nx = -(by - ay) / dist, ny = (bx - ax) / dist, m = primary.radius + 96;
  const opts = [1, -1].map((sg) => {
    const x = round(primary.x + nx * m * sg), y = round(primary.y + ny * m * sg);
    let pen = 0;
    for (const h of hazards || []) pen += (segOv(ax, ay, x, y, h.x, h.y, h.radius) + segOv(x, y, bx, by, h.x, h.y, h.radius)) * h.fuelMult;
    const len = hypot(x - ax, y - ay) + hypot(bx - x, by - y);
    return { x, y, len, pen, score: len + pen * 3 };
  });
  const best = opts[0].score <= opts[1].score ? opts[0] : opts[1];
  const detourFuel = max(1, round((best.len * 0.89 + best.pen * 0.45) * burn));
  if (detourFuel >= directFuel) directFuel = detourFuel + max(3, round(maxOv * 0.015));
  return { dist: round(dist), directFuel, directCrossesHazard: primary, detourFuel, detourWaypoint: { x: best.x, y: best.y }, hasDetour: true, directLabel: `直穿危险区 · 耗油 ${directFuel}%`, detourLabel: `安全绕行 · 耗油 ${detourFuel}%` };
}
