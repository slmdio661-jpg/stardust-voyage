/**
 * 《星尘远航 · Stardust Voyage》 v3 — Survey Ship Physics & Fuel Systems
 *
 * Manages 「星澜号」 flight kinematics, smooth roll banking, distance-traveled
 * odometer (km), luminous 54-point plasma trail buffer, hazard drag/heat/gravity,
 * solar hydrogen scooping, onboard/dock ore-to-fuel refining, and stranded checks.
 */

import { WORLD_RADIUS, KM_PER_WORLD_UNIT } from './world.js';
import { evaluateHazardEffects, computeRouteComparison } from './hazards.js';
import { emitThrustParticles, emitBrakePuffs } from './particles.js';

export const SHIP_MAX_FUEL = 100;
export const ONBOARD_REFINE_ORE_COST = 25;
export const STATION_REFINE_ORE_COST = 15;

const MAX_TRAIL_POINTS = 54;
const TRAIL_SAMPLE_INTERVAL = 0.024;
const BASE_THRUST_ACCEL = 296;
const BASE_MAX_SPEED = 298;
const TURN_RATE = 2.85;

/**
 * Create a fresh 「星澜号」 survey vessel positioned on the inner approach to 「白露」.
 */
export function createSurveyShip() {
  return {
    x: 420,
    y: -150,
    vx: 0,
    vy: 0,
    speed: 0,
    angle: -1.14,
    angularVel: 0,
    bankAngle: 0,
    thrustPower: 0,
    thrusting: false,
    braking: false,
    scooping: false,
    radius: 26,
    fuel: SHIP_MAX_FUEL,
    maxFuel: SHIP_MAX_FUEL,
    ore: 35,
    stardust: 50,
    distanceTraveled: 0,
    inHazard: null,
    heatLevel: 0,
    fuelBurnMult: 1,
    oreYieldMult: 1,
    mineSpeedMult: 1,
    scanRangeMult: 1,
    refineYieldMult: 1,
    maxSpeedMult: 1,
    passiveRegen: false,
    stationDiscount: false,
    unlockedPerks: [],
    trail: [],
    trailAccum: 0,
    strandedTimer: 0,
  };
}

/**
 * Advance ship physics, fuel consumption, hazard forces, solar scooping,
 * distance odometer, engine trail points, and stranded detection.
 */
export function updateSurveyShip(ship, world, input, dt, particles) {
  const stepDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
  const prevX = ship.x;
  const prevY = ship.y;

  // Rotational control and smooth visual banking
  const turnAxis = (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
  const forward = Boolean(input?.forward);
  const backward = Boolean(input?.backward);
  const braking = Boolean(input?.brake);

  ship.angularVel += (turnAxis * TURN_RATE - ship.angularVel) * Math.min(1, stepDt * 12);
  ship.angle += ship.angularVel * stepDt;
  if (ship.angle > Math.PI * 2 || ship.angle < -Math.PI * 2) {
    ship.angle = ((ship.angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }
  ship.bankAngle += (turnAxis * 0.92 - ship.bankAngle) * Math.min(1, stepDt * 7.5);

  // Evaluate active hazard zones (flare heat, asteroid drag/bounces, gravity pull)
  const hazardInfo = evaluateHazardEffects(ship, world?.hazards || [], stepDt);
  ship.inHazard = hazardInfo.inHazard;
  ship.heatLevel += (hazardInfo.heatLevel - ship.heatLevel) * Math.min(1, stepDt * 6.2);

  // Main / reverse thruster ignition and fuel burn
  const hasFuel = ship.fuel > 0.01;
  let isBurning = false;
  let targetThrust = 0;

  if (hasFuel && (forward || backward)) {
    const thrustDir = forward ? 1 : -0.56;
    ship.vx += Math.cos(ship.angle) * BASE_THRUST_ACCEL * thrustDir * stepDt;
    ship.vy += Math.sin(ship.angle) * BASE_THRUST_ACCEL * thrustDir * stepDt;

    isBurning = true;
    targetThrust = forward ? 1.0 : 0.45;

    const baseBurnRate = forward ? 3.15 : 2.0;
    const fuelSpent =
      baseBurnRate * (ship.fuelBurnMult || 1) * hazardInfo.fuelMultiplier * stepDt;
    ship.fuel = Math.max(0, ship.fuel - fuelSpent);
  }

  ship.thrusting = isBurning;
  ship.thrustPower += (targetThrust - ship.thrustPower) * Math.min(1, stepDt * 10);

  // Passive solar flare thermal bleed
  if (hazardInfo.inHazard?.kind === 'solar_flare' && ship.fuel > 0) {
    ship.fuel = Math.max(0, ship.fuel - 0.55 * hazardInfo.heatLevel * stepDt);
  }

  // Apply external gravity / asteroid deflection impulses
  ship.vx += hazardInfo.gravityPull.x * stepDt;
  ship.vy += hazardInfo.gravityPull.y * stepDt;

  // Inertial damping and active RCS braking
  const preBrakeSpeed = Math.hypot(ship.vx, ship.vy);
  ship.braking = braking && preBrakeSpeed > 8;

  if (braking && preBrakeSpeed > 0.4) {
    const brakeDecay = Math.exp(-5.4 * stepDt);
    ship.vx *= brakeDecay;
    ship.vy *= brakeDecay;
    if (Math.hypot(ship.vx, ship.vy) < 0.4) {
      ship.vx = 0;
      ship.vy = 0;
    }
    if (hasFuel && preBrakeSpeed > 22) {
      ship.fuel = Math.max(0, ship.fuel - 0.75 * (ship.fuelBurnMult || 1) * stepDt);
    }
    if (particles && preBrakeSpeed > 18) {
      emitBrakePuffs(particles, ship, stepDt);
    }
  } else {
    const spaceDrag = Math.pow(0.985, stepDt * 60);
    ship.vx *= spaceDrag;
    ship.vy *= spaceDrag;
  }

  // Additional dense debris drag inside asteroid fields
  if (hazardInfo.inHazard?.kind === 'asteroid_field') {
    const fieldDrag = Math.pow(hazardInfo.inHazard.dragFactor || 0.72, stepDt * 1.9);
    ship.vx *= fieldDrag;
    ship.vy *= fieldDrag;
  }

  // Speed cap and positional integration
  const speedCap = BASE_MAX_SPEED * (ship.maxSpeedMult || 1);
  let speed = Math.hypot(ship.vx, ship.vy);
  if (speed > speedCap) {
    const scale = speedCap / speed;
    ship.vx *= scale;
    ship.vy *= scale;
    speed = speedCap;
  }

  ship.x += ship.vx * stepDt;
  ship.y += ship.vy * stepDt;

  // Central star collision safety boundary & free solar hydrogen scooping
  const star = world?.star;
  if (star) {
    const dx = ship.x - star.x;
    const dy = ship.y - star.y;
    const starDist = Math.hypot(dx, dy);
    const minSafeDist = star.radius + ship.radius + 18;

    if (starDist < minSafeDist) {
      const nx = starDist > 0.001 ? dx / starDist : 1;
      const ny = starDist > 0.001 ? dy / starDist : 0;
      const inwardSpeed = ship.vx * nx + ship.vy * ny;
      ship.x = star.x + nx * minSafeDist;
      ship.y = star.y + ny * minSafeDist;
      if (inwardSpeed < 0) {
        ship.vx -= inwardSpeed * nx * 1.4;
        ship.vy -= inwardSpeed * ny * 1.4;
      }
    }

    ship.scooping = starDist <= star.scoopRadius;
    if (ship.scooping && ship.fuel < ship.maxFuel) {
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + 16.5 * stepDt);
    }
  } else {
    ship.scooping = false;
  }

  // Passive atmospheric hydrogen regen unlocked by 「苍环」
  if (ship.passiveRegen && !ship.inHazard && ship.fuel < ship.maxFuel) {
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + 0.92 * stepDt);
  }

  // Outer star system perimeter soft boundary
  const radialDist = Math.hypot(ship.x, ship.y);
  const maxAllowedRadius = WORLD_RADIUS - 110;
  if (radialDist > maxAllowedRadius) {
    const nx = ship.x / radialDist;
    const ny = ship.y / radialDist;
    ship.x = nx * maxAllowedRadius;
    ship.y = ny * maxAllowedRadius;
    const outwardSpeed = ship.vx * nx + ship.vy * ny;
    if (outwardSpeed > 0) {
      ship.vx -= outwardSpeed * nx * 0.85;
      ship.vy -= outwardSpeed * ny * 0.85;
    }
    ship.vx -= nx * 90 * stepDt;
    ship.vy -= ny * 90 * stepDt;
  }

  // Update odometer in kilometers using actual displacement
  const movedDist = Math.hypot(ship.x - prevX, ship.y - prevY);
  if (movedDist > 0.0001) {
    ship.distanceTraveled = (ship.distanceTraveled || 0) + movedDist * KM_PER_WORLD_UNIT;
  }

  ship.speed = Math.hypot(ship.vx, ship.vy);

  // Dual-nozzle thrust wake particles
  if (particles && isBurning && forward) {
    emitThrustParticles(particles, ship, stepDt);
  }

  // Sample luminous 54-point plasma ribbon trail behind the twin nozzles
  ship.trailAccum = (ship.trailAccum || 0) + stepDt;
  if (ship.trailAccum >= TRAIL_SAMPLE_INTERVAL && (ship.speed > 16 || isBurning)) {
    ship.trailAccum = 0;
    const nozzleOffset = ship.radius * 0.92;
    ship.trail.push({
      x: ship.x - Math.cos(ship.angle) * nozzleOffset,
      y: ship.y - Math.sin(ship.angle) * nozzleOffset,
      alpha: isBurning ? 0.96 : 0.48,
      power: Math.max(0.18, ship.thrustPower),
    });
    if (ship.trail.length > MAX_TRAIL_POINTS) {
      ship.trail.shift();
    }
  }

  // Fade existing trail nodes smoothly
  const fadeRate = isBurning ? 0.72 : 1.25;
  for (let i = ship.trail.length - 1; i >= 0; i -= 1) {
    ship.trail[i].alpha -= stepDt * fadeRate;
    if (ship.trail[i].alpha <= 0.02) {
      ship.trail.splice(i, 1);
    }
  }

  // Detect fuel depletion strand condition (cannot refine onboard, dock trade, scoop, or regen)
  const dockStation = (world?.bodies || []).find((body) => body.canTrade);
  const canDockTrade = Boolean(
    dockStation &&
    ship.ore >= STATION_REFINE_ORE_COST &&
    Math.hypot(dockStation.x - ship.x, dockStation.y - ship.y) <= (dockStation.mineRadius || 170),
  );
  const canRecover = ship.ore >= ONBOARD_REFINE_ORE_COST || canDockTrade || ship.scooping || ship.passiveRegen;
  if (ship.fuel <= 0.01 && !canRecover && ship.speed < 35) {
    ship.strandedTimer += stepDt;
  } else {
    ship.strandedTimer = Math.max(0, ship.strandedTimer - stepDt * 2);
  }

  return {
    speed: ship.speed,
    stranded: ship.strandedTimer > 3.0,
    hazardInfo,
  };
}

/**
 * Convert mined ore into liquid hydrogen fuel (onboard or at Old Port 7 station discount).
 */
export function refineOreToFuel(ship, atStation = false) {
  if (!ship) {
    return { ok: false, oreCost: 0, fuelGain: 0, reason: 'invalid' };
  }
  if (ship.fuel >= ship.maxFuel - 0.5) {
    return { ok: false, oreCost: 0, fuelGain: 0, reason: 'full' };
  }

  const oreCost = atStation ? STATION_REFINE_ORE_COST : ONBOARD_REFINE_ORE_COST;
  if (ship.ore < oreCost) {
    return { ok: false, oreCost, fuelGain: 0, reason: 'no_ore' };
  }

  const baseYield = atStation ? 34 : ship.stationDiscount ? 30 : 28;
  const fuelYield = Math.round(baseYield * (ship.refineYieldMult || 1));
  const previousFuel = ship.fuel;

  ship.ore = Math.max(0, Math.round(ship.ore - oreCost));
  ship.fuel = Math.min(ship.maxFuel, +(ship.fuel + fuelYield).toFixed(1));

  return {
    ok: true,
    oreCost,
    fuelGain: Math.round(ship.fuel - previousFuel),
    reason: 'ok',
  };
}

/**
 * Convenience wrapper exposing hazard-aware fuel comparison for a target route.
 */
export function estimateRouteFuel(ship, target, hazards) {
  return computeRouteComparison(ship, target, hazards);
}
