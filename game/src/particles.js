// Particle engine for 《星尘远航 · Stardust Voyage》 v3: deterministic thruster wakes, flare storms, mining sparks, and scan bursts.

const MAX_PARTICLES = 460;

/**
 * Deterministic lightweight PRNG step stored on the particle system so visual bursts stay reproducible.
 */
function nextRand(ps) {
  let state = (ps.rngState + 0x6d2b79f5) | 0;
  ps.rngState = state;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randBetween(ps, min, max) {
  return min + nextRand(ps) * (max - min);
}

function pushParticle(ps, spec) {
  if (!ps || !Array.isArray(ps.items)) return;
  if (ps.items.length >= MAX_PARTICLES) {
    ps.items.shift();
  }
  const life = Math.max(0.05, Number(spec.life) || 0.5);
  const maxLife = Math.max(life, Number(spec.maxLife) || life);
  ps.items.push({
    x: Number(spec.x) || 0,
    y: Number(spec.y) || 0,
    vx: Number(spec.vx) || 0,
    vy: Number(spec.vy) || 0,
    size: Math.max(0.8, Number(spec.size) || 2.5),
    life,
    maxLife,
    color: spec.color || '#6ef5ff',
    secondaryColor: spec.secondaryColor || null,
    kind: spec.kind || 'spark',
    drag: Number.isFinite(spec.drag) ? spec.drag : 0.96,
    stretch: Number.isFinite(spec.stretch) ? spec.stretch : 1,
  });
}

export function createParticleSystem(seed = 707) {
  return {
    items: [],
    rngState: (Number(seed) || 707) >>> 0,
    thrustAccum: 0,
    brakeAccum: 0,
    emberAccum: 0,
  };
}

/**
 * Dual-nozzle aligned plasma wake + warm golden outer sparks behind the survey ship (P1-1).
 */
export function emitThrustParticles(ps, ship, dt) {
  if (!ps || !ship || !ship.thrusting || (ship.thrustPower || 0) < 0.08) return;
  const power = Math.min(1.25, Math.max(0.2, ship.thrustPower || 0.75));
  ps.thrustAccum += Math.min(0.05, dt || 0.016) * (46 + power * 36);

  const cosA = Math.cos(ship.angle);
  const sinA = Math.sin(ship.angle);
  const backX = -cosA;
  const backY = -sinA;
  const perpX = -sinA;
  const perpY = cosA;

  const hullRadius = ship.radius || 26;
  const nozzleBack = hullRadius * 1.18;
  const nozzleOffset = hullRadius * 0.43;

  while (ps.thrustAccum >= 1) {
    ps.thrustAccum -= 1;
    const side = nextRand(ps) < 0.5 ? -1 : 1;
    const jitterLat = randBetween(ps, -2.4, 2.4);
    const ox = ship.x + backX * nozzleBack + perpX * (side * nozzleOffset + jitterLat);
    const oy = ship.y + backY * nozzleBack + perpY * (side * nozzleOffset + jitterLat);

    // Rich cyan-white plasma core plume
    const coreSpeed = randBetween(ps, 95, 195) * power;
    const spread = randBetween(ps, -0.14, 0.14);
    const cCos = Math.cos(ship.angle + Math.PI + spread);
    const cSin = Math.sin(ship.angle + Math.PI + spread);

    pushParticle(ps, {
      x: ox,
      y: oy,
      vx: (ship.vx || 0) * 0.28 + cCos * coreSpeed,
      vy: (ship.vy || 0) * 0.28 + cSin * coreSpeed,
      size: randBetween(ps, 3.2, 5.8) * (0.85 + power * 0.25),
      life: randBetween(ps, 0.24, 0.46),
      maxLife: 0.46,
      color: nextRand(ps) < 0.45 ? '#e4ffff' : '#58f2ff',
      secondaryColor: '#2aa6ff',
      kind: 'plasma',
      drag: 0.91,
      stretch: 1.5,
    });

    // Warm golden outer exhaust sparks
    if (nextRand(ps) < 0.52) {
      const sparkSpeed = randBetween(ps, 125, 240) * power;
      const sAng = ship.angle + Math.PI + randBetween(ps, -0.34, 0.34);
      pushParticle(ps, {
        x: ox + perpX * side * randBetween(ps, 1.5, 4.5),
        y: oy + perpY * side * randBetween(ps, 1.5, 4.5),
        vx: (ship.vx || 0) * 0.22 + Math.cos(sAng) * sparkSpeed,
        vy: (ship.vy || 0) * 0.22 + Math.sin(sAng) * sparkSpeed,
        size: randBetween(ps, 1.5, 3.1),
        life: randBetween(ps, 0.28, 0.56),
        maxLife: 0.56,
        color: nextRand(ps) < 0.55 ? '#ffd67a' : '#ff9f4a',
        secondaryColor: '#fff5cf',
        kind: 'spark',
        drag: 0.93,
        stretch: 1.85,
      });
    }
  }
}

/**
 * Forward/lateral RCS retro-brake puffs when braking with Shift.
 */
export function emitBrakePuffs(ps, ship, dt) {
  if (!ps || !ship) return;
  ps.brakeAccum += Math.min(0.05, dt || 0.016) * 34;

  const cosA = Math.cos(ship.angle);
  const sinA = Math.sin(ship.angle);
  const perpX = -sinA;
  const perpY = cosA;
  const r = ship.radius || 26;

  while (ps.brakeAccum >= 1) {
    ps.brakeAccum -= 1;
    const side = nextRand(ps) < 0.5 ? -1 : 1;
    const px = ship.x + cosA * (r * 0.62) + perpX * (side * r * 0.46);
    const py = ship.y + sinA * (r * 0.62) + perpY * (side * r * 0.46);
    const jetAng = ship.angle + side * randBetween(ps, 0.26, 0.58);
    const jetSpd = randBetween(ps, 48, 96);

    pushParticle(ps, {
      x: px,
      y: py,
      vx: (ship.vx || 0) * 0.35 + Math.cos(jetAng) * jetSpd,
      vy: (ship.vy || 0) * 0.35 + Math.sin(jetAng) * jetSpd,
      size: randBetween(ps, 2.6, 5.2),
      life: randBetween(ps, 0.22, 0.38),
      maxLife: 0.38,
      color: '#bfefff',
      kind: 'rcs',
      drag: 0.88,
      stretch: 1,
    });
  }
}

/**
 * Golden-amber crystalline mining sparks spraying along the extraction beam.
 */
export function emitMiningSparks(ps, x0, y0, x1, y1, count = 14) {
  if (!ps) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  for (let i = 0; i < count; i++) {
    const frac = randBetween(ps, 0.15, 0.96);
    const sx = x0 + dx * frac + randBetween(ps, -6, 6);
    const sy = y0 + dy * frac + randBetween(ps, -6, 6);
    const scatterAng = Math.atan2(-uy, -ux) + randBetween(ps, -1.1, 1.1);
    const spd = randBetween(ps, 32, 118);

    pushParticle(ps, {
      x: sx,
      y: sy,
      vx: Math.cos(scatterAng) * spd,
      vy: Math.sin(scatterAng) * spd,
      size: randBetween(ps, 1.8, 3.8),
      life: randBetween(ps, 0.32, 0.68),
      maxLife: 0.68,
      color: i % 3 === 0 ? '#76f8ea' : i % 2 === 0 ? '#ffd573' : '#ff9f46',
      kind: 'spark',
      drag: 0.94,
      stretch: 1.65,
    });
  }
}

/**
 * Radial luminous ring burst for deep scans, anomalies, and beacon resonance.
 */
export function emitScanBurst(ps, x, y, color = '#64f6e8', count = 20) {
  if (!ps) return;
  const isGold = typeof color === 'string' && color.toLowerCase().includes('ffd');
  for (let i = 0; i < count; i++) {
    const ang = (i / Math.max(1, count)) * Math.PI * 2 + randBetween(ps, -0.14, 0.14);
    const spd = randBetween(ps, 46, 138);
    pushParticle(ps, {
      x: x + Math.cos(ang) * randBetween(ps, 6, 18),
      y: y + Math.sin(ang) * randBetween(ps, 6, 18),
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: randBetween(ps, 2.2, 4.6),
      life: randBetween(ps, 0.48, 0.96),
      maxLife: 0.96,
      color: i % 4 === 0 ? '#ffffff' : color,
      secondaryColor: isGold ? '#64f6e8' : '#ffd878',
      kind: isGold ? 'beacon' : 'scan',
      drag: 0.95,
      stretch: 1.2,
    });
  }
}

/**
 * Streaking solar-orange plasma embers swirling through solar flare hazard zones (P1-2).
 */
export function emitFlareEmbers(ps, hz, dt) {
  if (!ps || !hz) return;
  const intensity = Math.max(0.35, hz.flareIntensity || 0.72);
  ps.emberAccum += Math.min(0.05, dt || 0.016) * (14 + intensity * 18);

  while (ps.emberAccum >= 1) {
    ps.emberAccum -= 1;
    const ang = randBetween(ps, 0, Math.PI * 2);
    const dist = hz.radius * Math.sqrt(randBetween(ps, 0.05, 0.92));
    const tangAng = ang + Math.PI * 0.5 + randBetween(ps, -0.28, 0.28);
    const spd = randBetween(ps, 45, 135) * (0.75 + intensity * 0.55);

    pushParticle(ps, {
      x: hz.x + Math.cos(ang) * dist,
      y: hz.y + Math.sin(ang) * dist,
      vx: Math.cos(tangAng) * spd + Math.cos(ang) * randBetween(ps, 12, 34),
      vy: Math.sin(tangAng) * spd + Math.sin(ang) * randBetween(ps, 12, 34),
      size: randBetween(ps, 2.0, 4.4),
      life: randBetween(ps, 0.45, 0.95),
      maxLife: 0.95,
      color: nextRand(ps) < 0.35 ? '#fff0a8' : nextRand(ps) < 0.7 ? '#ff9638' : '#ff5624',
      secondaryColor: '#ff3d1f',
      kind: 'ember',
      drag: 0.965,
      stretch: 2.15,
    });
  }
}

/**
 * Populate a deterministic array of particles for fixed-frame showcase shots.
 */
export function seedDeterministicParticles(ps, specs) {
  if (!ps) return;
  ps.items = [];
  for (const spec of specs || []) {
    pushParticle(ps, spec);
  }
}

export function updateParticles(ps, dt) {
  if (!ps || !Array.isArray(ps.items)) return;
  const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
  const items = ps.items;

  for (let i = items.length - 1; i >= 0; i--) {
    const p = items[i];
    p.life -= step;
    if (p.life <= 0) {
      items.splice(i, 1);
      continue;
    }
    const damping = Math.pow(p.drag, step * 60);
    p.vx *= damping;
    p.vy *= damping;
    p.x += p.vx * step;
    p.y += p.vy * step;
  }
}

export function renderParticles(c, ps) {
  if (!c || !ps || !ps.items?.length) return;

  c.save();
  for (const p of ps.items) {
    const ratio = Math.max(0, Math.min(1, p.life / (p.maxLife || 1)));
    const spd = Math.hypot(p.vx, p.vy);

    if (p.kind === 'rcs') {
      c.globalCompositeOperation = 'source-over';
      const expand = p.size * (1.75 - ratio * 0.65);
      c.globalAlpha = ratio * 0.46;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, expand * 2.1);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'rgba(180,235,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, expand * 2.1, 0, Math.PI * 2);
      c.fill();
      continue;
    }

    c.globalCompositeOperation = 'lighter';

    if (p.kind === 'plasma' || p.kind === 'thrust') {
      const haloR = p.size * (2.2 + (1 - ratio) * 0.9);
      c.globalAlpha = ratio * 0.36;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
      g.addColorStop(0, '#ecffff');
      g.addColorStop(0.20, p.color);
      g.addColorStop(0.55, p.secondaryColor || '#1e90ff');
      g.addColorStop(1, 'rgba(20, 120, 255, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      c.fill();

      if (spd > 14) {
        const tailLen = Math.min(30, (spd * 0.088 + p.size * 1.65) * (p.stretch || 1.35));
        const ux = p.vx / spd;
        const uy = p.vy / spd;
        const tx = p.x - ux * tailLen;
        const ty = p.y - uy * tailLen;
        const streakG = c.createLinearGradient(p.x, p.y, tx, ty);
        streakG.addColorStop(0, '#e8ffff');
        streakG.addColorStop(0.28, p.color);
        streakG.addColorStop(0.70, p.secondaryColor || '#2688ff');
        streakG.addColorStop(1, 'rgba(30, 140, 255, 0)');
        c.globalAlpha = ratio * 0.72;
        c.strokeStyle = streakG;
        c.lineWidth = Math.max(1.2, p.size * (0.58 + ratio * 0.36));
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(tx, ty);
        c.stroke();
      }
      continue;
    }

    if (p.kind === 'ember' || p.kind === 'spark') {
      const tailLen = spd > 10 ? Math.min(36, (spd * 0.11 + p.size * 1.9) * (p.stretch || 1.75)) : p.size * 2.0;
      const ux = spd > 10 ? p.vx / spd : 1;
      const uy = spd > 10 ? p.vy / spd : 0;

      // Fiery warm amber-orange glow halo without clipping to flat white
      c.globalAlpha = ratio * (p.kind === 'ember' ? 0.44 : 0.34);
      const glowR = p.size * (p.kind === 'ember' ? 2.8 : 2.1);
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
      g.addColorStop(0, '#fff4cc');
      g.addColorStop(0.26, p.color);
      g.addColorStop(0.62, p.secondaryColor || '#ff521c');
      g.addColorStop(1, 'rgba(220, 48, 16, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      c.fill();

      // Tapered incandescent ember streak
      c.globalAlpha = ratio * 0.84;
      const tx = p.x - ux * tailLen;
      const ty = p.y - uy * tailLen;
      const grad = c.createLinearGradient(p.x, p.y, tx, ty);
      grad.addColorStop(0, '#fff8de');
      grad.addColorStop(0.32, p.color);
      grad.addColorStop(0.72, p.secondaryColor || '#ff6422');
      grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
      c.strokeStyle = grad;
      c.lineWidth = Math.max(1.1, p.size * 0.68);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(tx, ty);
      c.stroke();
      continue;
    }

    // 'scan' & 'beacon' crisp starlight motes with subtle tinted halo & 4-point glint
    const orbR = p.size * (p.kind === 'beacon' ? 2.6 : 2.2);
    c.globalAlpha = ratio * 0.46;
    const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, orbR);
    g.addColorStop(0, '#fffdf0');
    g.addColorStop(0.24, p.color);
    g.addColorStop(0.62, p.secondaryColor || p.color);
    g.addColorStop(1, 'rgba(80, 220, 240, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(p.x, p.y, orbR, 0, Math.PI * 2);
    c.fill();

    // Crisp 4-point starlight cross-glint
    c.globalAlpha = ratio * 0.86;
    const arm = p.size * (p.kind === 'beacon' ? 1.85 : 1.45);
    c.strokeStyle = p.color;
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(p.x - arm, p.y);
    c.lineTo(p.x + arm, p.y);
    c.moveTo(p.x, p.y - arm);
    c.lineTo(p.x, p.y + arm);
    c.stroke();

    c.fillStyle = '#fffef4';
    const d = p.size * 0.62;
    c.beginPath();
    c.moveTo(p.x, p.y - d);
    c.lineTo(p.x + d * 0.62, p.y);
    c.lineTo(p.x, p.y + d);
    c.lineTo(p.x - d * 0.62, p.y);
    c.closePath();
    c.fill();
  }
  c.restore();
}
