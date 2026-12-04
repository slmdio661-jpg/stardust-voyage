// Survey ship physics, inertial drift, fuel consumption, particles, and navigation.

import { WORLD_RADIUS } from './world.js';

export const SHIP_MAX_FUEL = 100;
export const SHIP_BASE_ACCEL = 235;
export const SHIP_BASE_MAX_SPEED = 275;
export const SHIP_BASE_FUEL_RATE = 3.1; // fuel per second at full thrust

/** Create a new survey ship state at the safe inner departure orbit. */
export function createShip() {
  return {
    x: 410,
    y: -140,
    vx: 26,
    vy: -14,
    angle: -0.45,
    radius: 17,
    fuel: SHIP_MAX_FUEL,
    maxFuel: SHIP_MAX_FUEL,
    ore: 30,
    stardust: 50,
    thrusting: false,
    braking: false,
    thrustPower: 0,
    solarScooping: false,
    heatWarning: false,
    dryTimer: 0,
    // Tactical upgrades unlocked via discoveries
    bonuses: {
      fuelEfficiency: 1.0,
      mineYieldMult: 1.0,
      mineSpeedMult: 1.0,
      scanRangeMult: 1.0,
      refineMult: 1.0,
      maxSpeedMult: 1.0,
      passiveFuelRegen: 0,
    },
    trail: [],
    sparks: [],
  };
}

/** Shortest signed angular delta between two angles in radians. */
function angleDiff(from, to) {
  let d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Compute fuel-cost estimate to travel to a target (for nav telemetry). */
export function estimateFuelTo(ship, target) {
  if (!target) return 0;
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  // Burn-coast-brake estimate in units of fuel
  const baseCost = (dist / 135) * ship.bonuses.fuelEfficiency;
  return Math.max(1, Math.round(baseCost));
}

/** Refine onboard ore into emergency fuel (25 ore -> 25 * refineMult fuel). */
export function refineOreToFuel(ship, atStation = false) {
  const oreCost = atStation ? 15 : 25;
  const fuelGain = Math.round((atStation ? 36 : 25) * ship.bonuses.refineMult);
  if (ship.ore < oreCost) {
    return { ok: false, reason: `矿石不足（需要 ${oreCost} 矿石）` };
  }
  if (ship.fuel >= ship.maxFuel - 0.5) {
    return { ok: false, reason: '燃料舱已满，无需补充' };
  }
  ship.ore -= oreCost;
  const actual = Math.min(ship.maxFuel - ship.fuel, fuelGain);
  ship.fuel = Math.min(ship.maxFuel, ship.fuel + fuelGain);
  ship.dryTimer = 0;
  return { ok: true, oreCost, fuelGain: Math.round(actual), atStation };
}

/** Step ship inertial movement, thrust, solar scoop, boundary containment, and exhaust trail. */
export function updateShip(ship, world, input, dt) {
  const axInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ayInput = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const inputLen = Math.hypot(axInput, ayInput);
  const wantsThrust = inputLen > 0.01 && ship.fuel > 0.01;
  const wantsBrake = input.brake && ship.fuel > 0.01;

  ship.thrusting = wantsThrust;
  ship.braking = wantsBrake && !wantsThrust;

  const accel = SHIP_BASE_ACCEL;
  const maxSpeed = SHIP_BASE_MAX_SPEED * ship.bonuses.maxSpeedMult;

  if (wantsThrust) {
    const nx = axInput / inputLen;
    const ny = ayInput / inputLen;
    ship.vx += nx * accel * dt;
    ship.vy += ny * accel * dt;

    const desiredAngle = Math.atan2(ny, nx);
    ship.angle += angleDiff(ship.angle, desiredAngle) * Math.min(1, dt * 11);
    ship.thrustPower = Math.min(1, ship.thrustPower + dt * 6);

    const fuelUse = SHIP_BASE_FUEL_RATE * ship.bonuses.fuelEfficiency * dt;
    ship.fuel = Math.max(0, ship.fuel - fuelUse);
  } else {
    ship.thrustPower = Math.max(0, ship.thrustPower - dt * 5.5);
  }

  if (ship.braking) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 4) {
      const decel = Math.min(speed, 210 * dt);
      ship.vx -= (ship.vx / speed) * decel;
      ship.vy -= (ship.vy / speed) * decel;
      ship.fuel = Math.max(0, ship.fuel - 0.9 * ship.bonuses.fuelEfficiency * dt);
    } else {
      ship.vx *= 0.85;
      ship.vy *= 0.85;
    }
  }

  // Gentle space drag so drift feels smooth and controllable without losing momentum
  const drag = Math.pow(0.92, dt);
  ship.vx *= drag;
  ship.vy *= drag;

  // Clamp top velocity
  const speedNow = Math.hypot(ship.vx, ship.vy);
  if (speedNow > maxSpeed) {
    ship.vx = (ship.vx / speedNow) * maxSpeed;
    ship.vy = (ship.vy / speedNow) * maxSpeed;
  }

  // Integrate position
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Solar corona interaction around central star
  const starDist = Math.hypot(ship.x - world.star.x, ship.y - world.star.y);
  ship.solarScooping = false;
  ship.heatWarning = false;
  if (starDist < world.star.scoopRadius && starDist > world.star.coronaRadius) {
    ship.solarScooping = true;
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + 3.4 * dt);
  } else if (starDist <= world.star.coronaRadius) {
    // Repulsive solar wind keeps ship from clipping inside star core
    ship.heatWarning = true;
    const pushX = (ship.x - world.star.x) / Math.max(1, starDist);
    const pushY = (ship.y - world.star.y) / Math.max(1, starDist);
    ship.vx += pushX * 320 * dt;
    ship.vy += pushY * 320 * dt;
    if (starDist < world.star.radius + 26) {
      ship.x = world.star.x + pushX * (world.star.radius + 26);
      ship.y = world.star.y + pushY * (world.star.radius + 26);
    }
  }

  // Gentle passive cruise regen if ringed giant perk unlocked
  if (ship.bonuses.passiveFuelRegen > 0 && ship.fuel > 0 && ship.fuel < ship.maxFuel) {
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + ship.bonuses.passiveFuelRegen * dt);
  }

  // Soft outer sector containment
  const distFromCenter = Math.hypot(ship.x, ship.y);
  if (distFromCenter > WORLD_RADIUS) {
    const nx = ship.x / distFromCenter;
    const ny = ship.y / distFromCenter;
    ship.x = nx * WORLD_RADIUS;
    ship.y = ny * WORLD_RADIUS;
    ship.vx -= nx * 60 * dt;
    ship.vy -= ny * 60 * dt;
  }

  // Record engine plasma trail
  if (ship.thrustPower > 0.1 || speedNow > 24) {
    const tailX = ship.x - Math.cos(ship.angle) * 18;
    const tailY = ship.y - Math.sin(ship.angle) * 18;
    ship.trail.push({
      x: tailX,
      y: tailY,
      life: 1.0,
      thrust: ship.thrustPower,
    });
    if (ship.trail.length > 42) ship.trail.shift();
  }
  for (let i = ship.trail.length - 1; i >= 0; i--) {
    ship.trail[i].life -= dt * 1.35;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }

  // Emit exhaust sparks while thrusting
  if (wantsThrust) {
    const backAngle = ship.angle + Math.PI + (Math.random() - 0.5) * 0.45;
    const sparkSpeed = 65 + Math.random() * 75;
    ship.sparks.push({
      x: ship.x - Math.cos(ship.angle) * 17,
      y: ship.y - Math.sin(ship.angle) * 17,
      vx: ship.vx * 0.35 + Math.cos(backAngle) * sparkSpeed,
      vy: ship.vy * 0.35 + Math.sin(backAngle) * sparkSpeed,
      life: 0.55 + Math.random() * 0.25,
      maxLife: 0.8,
      color: Math.random() > 0.35 ? '#5cf2e2' : '#ffbe55',
      size: 1.6 + Math.random() * 1.8,
    });
  }
  for (let i = ship.sparks.length - 1; i >= 0; i--) {
    const p = ship.sparks[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) ship.sparks.splice(i, 1);
  }

  // Check stranded-without-fuel condition (only fails when fuel is 0 and cannot refine or coast to scoop)
  const canRefine = ship.ore >= 25;
  if (ship.fuel <= 0.01 && !canRefine && !ship.solarScooping) {
    ship.dryTimer += dt;
  } else {
    ship.dryTimer = 0;
  }

  return {
    speed: Math.hypot(ship.vx, ship.vy),
    stranded: ship.dryTimer >= 3.0,
  };
}
