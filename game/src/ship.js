// Survey vessel physics, fuel consumption, hazard interaction, refining, and route estimation.
import { WORLD_RADIUS } from './world.js';
import { evaluateHazardEffects, computeRouteComparison } from './hazards.js';
import { emitThrustParticles, emitBrakePuffs } from './particles.js';

export const SHIP_MAX_FUEL = 100;
const { cos, sin, hypot, min, max, exp, pow, round } = Math;

export const createSurveyShip = () => ({
  x: 420, y: -150, vx: 0, vy: 0, speed: 0, angle: -1.14, angularVel: 0, bankAngle: 0,
  thrustPower: 0, thrusting: false, braking: false, scooping: false, radius: 22,
  fuel: SHIP_MAX_FUEL, maxFuel: SHIP_MAX_FUEL, ore: 35, stardust: 50, inHazard: null, heatLevel: 0,
  fuelBurnMult: 1, oreYieldMult: 1, mineSpeedMult: 1, scanRangeMult: 1, refineYieldMult: 1, maxSpeedMult: 1,
  passiveRegen: false, stationDiscount: false, unlockedPerks: [], trail: [], trailAccum: 0, strandedTimer: 0,
});

export function updateSurveyShip(s, world, inp, dt, ps) {
  const d = min(0.05, max(0.0001, dt || 0.016)), turn = (inp?.right ? 1 : 0) - (inp?.left ? 1 : 0);
  const fwd = Boolean(inp?.forward), rev = Boolean(inp?.backward), brk = Boolean(inp?.brake);
  s.angularVel += (turn * 2.85 - s.angularVel) * min(1, d * 12);
  s.angle += s.angularVel * d;
  s.bankAngle += (turn * 0.92 - s.bankAngle) * min(1, d * 7.5);

  const hz = evaluateHazardEffects(s, world?.hazards || [], d);
  s.inHazard = hz.inHazard;
  s.heatLevel += (hz.heatLevel - s.heatLevel) * min(1, d * 6);

  const canBurn = s.fuel > 0.01;
  let burning = false, tPow = 0;
  if (canBurn && (fwd || rev)) {
    const dir = fwd ? 1 : -0.56;
    s.vx += cos(s.angle) * 290 * dir * d; s.vy += sin(s.angle) * 290 * dir * d;
    burning = true; tPow = fwd ? 1 : 0.45;
    s.fuel = max(0, s.fuel - (fwd ? 3.15 : 2.0) * (s.fuelBurnMult || 1) * hz.fuelMultiplier * d);
  }
  s.thrusting = burning; s.thrustPower += (tPow - s.thrustPower) * min(1, d * 10);
  if (hz.inHazard?.kind === 'solar_flare' && s.fuel > 0) s.fuel = max(0, s.fuel - 0.55 * hz.heatLevel * d);

  s.vx += hz.gravityPull.x * d; s.vy += hz.gravityPull.y * d;
  const sp0 = hypot(s.vx, s.vy);
  s.braking = brk && sp0 > 8;
  if (brk && sp0 > 1) {
    const k = exp(-5.4 * d); s.vx *= k; s.vy *= k;
    if (canBurn && sp0 > 22) s.fuel = max(0, s.fuel - 0.75 * (s.fuelBurnMult || 1) * d);
    if (ps && sp0 > 18) emitBrakePuffs(ps, s, d);
  } else { const k = pow(0.985, d * 60); s.vx *= k; s.vy *= k; }

  if (hz.inHazard?.kind === 'asteroid_field') { const k = pow(hz.inHazard.dragFactor || 0.72, d * 1.9); s.vx *= k; s.vy *= k; }

  const maxSpd = 295 * (s.maxSpeedMult || 1);
  let speed = hypot(s.vx, s.vy);
  if (speed > maxSpd) { const k = maxSpd / speed; s.vx *= k; s.vy *= k; speed = maxSpd; }
  s.x += s.vx * d; s.y += s.vy * d;

  const star = world?.star;
  if (star) {
    const dx = s.x - star.x, dy = s.y - star.y, dist = hypot(dx, dy), minD = star.radius + s.radius + 18;
    if (dist < minD && dist > 0.001) {
      const nx = dx / dist, ny = dy / dist, vn = s.vx * nx + s.vy * ny;
      s.x = star.x + nx * minD; s.y = star.y + ny * minD;
      if (vn < 0) { s.vx -= vn * nx * 1.4; s.vy -= vn * ny * 1.4; }
    }
    s.scooping = dist <= star.scoopRadius;
    if (s.scooping && s.fuel < s.maxFuel) s.fuel = min(s.maxFuel, s.fuel + 16.5 * d);
  } else s.scooping = false;

  if (s.passiveRegen && !s.inHazard && s.fuel < s.maxFuel) s.fuel = min(s.maxFuel, s.fuel + 0.9 * d);

  const rd = hypot(s.x, s.y), maxR = WORLD_RADIUS - 110;
  if (rd > maxR) { const nx = s.x / rd, ny = s.y / rd; s.x = nx * maxR; s.y = ny * maxR; s.vx -= nx * 90 * d; s.vy -= ny * 90 * d; }

  s.speed = speed = hypot(s.vx, s.vy);
  if (ps && burning && fwd) emitThrustParticles(ps, s, d);

  if ((s.trailAccum += d) >= 0.028 && (speed > 18 || burning)) {
    s.trailAccum = 0;
    s.trail.push({ x: s.x - cos(s.angle) * s.radius * 0.95, y: s.y - sin(s.angle) * s.radius * 0.95, alpha: burning ? 0.92 : 0.45, power: s.thrustPower });
    if (s.trail.length > 44) s.trail.shift();
  }
  for (let i = s.trail.length - 1; i >= 0; i--) {
    if ((s.trail[i].alpha -= d * (burning ? 0.85 : 1.35)) <= 0.02) s.trail.splice(i, 1);
  }

  s.strandedTimer = s.fuel <= 0.01 && !(s.ore >= 25 || s.scooping || s.passiveRegen) && speed < 35 ? s.strandedTimer + d : max(0, s.strandedTimer - d * 2);
  return { speed, stranded: s.strandedTimer > 3.0, hazardInfo: hz };
}

export function refineOreToFuel(s, atStation = false) {
  if (!s) return { ok: false, oreCost: 0, fuelGain: 0, reason: 'invalid' };
  if (s.fuel >= s.maxFuel - 0.5) return { ok: false, oreCost: 0, fuelGain: 0, reason: 'full' };
  const oreCost = atStation ? 15 : 25;
  if (s.ore < oreCost) return { ok: false, oreCost, fuelGain: 0, reason: 'no_ore' };
  const gain = round((atStation ? 34 : s.stationDiscount ? 30 : 28) * (s.refineYieldMult || 1)), prev = s.fuel;
  s.ore = max(0, round(s.ore - oreCost)); s.fuel = min(s.maxFuel, +(s.fuel + gain).toFixed(1));
  return { ok: true, oreCost, fuelGain: round(s.fuel - prev), reason: 'ok' };
}

export const estimateRouteFuel = (ship, target, hazards) => computeRouteComparison(ship, target, hazards);
