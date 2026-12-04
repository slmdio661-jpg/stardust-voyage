// Pure Canvas 2D vector renderer for Stardust Voyage.
// Draws deep-space nebulae, star-chart grid, celestial bodies, rings, ship, scan pulses, and nav vectors.

import { WORLD_RADIUS } from './world.js';
import { estimateFuelTo } from './ship.js';

/** Render one complete frame of the star map and ship onto the 2D context. */
export function renderScene(ctx, width, height, state) {
  const { world, ship, survey, camera, selectedTarget, hoveredObject, time } = state;

  ctx.save();
  drawBackdrop(ctx, width, height, world, camera, time);

  // Transform into world camera coordinates
  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawStarChartGrid(ctx, world, selectedTarget, camera.zoom);
  drawStar(ctx, world.star, camera.zoom, time);

  // Navigation line beneath ship and target for clean legibility
  if (selectedTarget) {
    drawNavigationVector(ctx, ship, selectedTarget, camera.zoom, time);
  }

  // Draw anomalies
  for (const anomaly of world.anomalies) {
    if (!anomaly.resolved) {
      drawAnomaly(ctx, anomaly, selectedTarget, hoveredObject, camera.zoom, time);
    }
  }

  // Draw all 8 surveyable celestial bodies
  for (const body of world.bodies) {
    drawBody(ctx, body, ship, selectedTarget, hoveredObject, camera.zoom, time);
  }

  // Draw the outer Homebound Beacon
  drawBeacon(ctx, world.beacon, ship, survey, selectedTarget, hoveredObject, camera.zoom, time);

  // Draw active scan waves, scan lock reticle, and mining beam
  drawSurveyEffects(ctx, ship, survey, time);

  // Draw survey ship, exhaust trail, sparks, and velocity drift arrow
  drawShip(ctx, ship, camera.zoom, time);

  // Draw floating resource popups
  drawPopups(ctx, survey, camera.zoom);

  ctx.restore();

  // Draw subtle off-screen edge indicator for the selected target or beacon
  drawOffscreenIndicator(ctx, width, height, camera, selectedTarget || world.beacon);

  // Draw compact circular tactical star-chart minimap in bottom-right of canvas
  drawMinimap(ctx, width, height, world, ship, selectedTarget);

  ctx.restore();
}

/** Deep-space indigo gradient, procedural nebulae, and 3-layer parallax starfield. */
function drawBackdrop(ctx, width, height, world, camera, time) {
  const bg = ctx.createRadialGradient(
    width * 0.44,
    height * 0.42,
    40,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.85
  );
  bg.addColorStop(0, '#0c1c36');
  bg.addColorStop(0.55, '#071122');
  bg.addColorStop(1, '#030710');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Parallax nebula clouds
  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  for (const neb of world.nebulae) {
    const sx = (neb.x - camera.x * 0.42) * camera.zoom;
    const sy = (neb.y - camera.y * 0.42) * camera.zoom;
    const sr = neb.radius * Math.max(0.45, camera.zoom * 0.85);
    if (sx + sr < -width * 0.6 || sx - sr > width * 0.6 || sy + sr < -height * 0.6 || sy - sr > height * 0.6) {
      continue;
    }
    const g = ctx.createRadialGradient(sx, sy, sr * 0.08, sx, sy, sr);
    g.addColorStop(0, neb.colors[0]);
    g.addColorStop(1, neb.colors[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Seamless infinite-tiled multi-layer twinkling starfield
  const spanW = width + 80;
  const spanH = height + 80;
  for (const s of world.stars) {
    const rawX = (s.x - camera.x * s.parallax * 0.55);
    const rawY = (s.y - camera.y * s.parallax * 0.55);
    const sx = ((((rawX % spanW) + spanW) % spanW) - spanW * 0.5);
    const sy = ((((rawY % spanH) + spanH) % spanH) - spanH * 0.5);
    const twinkle = 0.65 + 0.35 * Math.sin(time * s.twinkleSpeed + s.twinkleOffset);
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(sx, sy, s.size * (0.72 + s.parallax * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Astronomical polar chart grid and faint orbital tracks. */
function drawStarChartGrid(ctx, world, selectedTarget, zoom) {
  const invZ = 1 / Math.max(0.25, zoom);

  // Polar coordinate sector spokes
  ctx.save();
  ctx.strokeStyle = 'rgba(104, 178, 224, 0.075)';
  ctx.lineWidth = Math.max(1, 0.9 * invZ);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 260, Math.sin(a) * 260);
    ctx.lineTo(Math.cos(a) * WORLD_RADIUS, Math.sin(a) * WORLD_RADIUS);
    ctx.stroke();
  }

  // Range circles
  const rings = [800, 1600, 2400, 3200, WORLD_RADIUS];
  ctx.setLineDash([8 * invZ, 10 * invZ]);
  for (const r of rings) {
    ctx.strokeStyle = r === WORLD_RADIUS ? 'rgba(246, 194, 91, 0.16)' : 'rgba(104, 178, 224, 0.095)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Individual body orbital ellipses
  for (const body of world.bodies) {
    const isSel = selectedTarget && selectedTarget.id === body.id;
    ctx.strokeStyle = isSel
      ? 'rgba(95, 245, 224, 0.28)'
      : body.scanned
        ? 'rgba(95, 245, 224, 0.11)'
        : 'rgba(148, 196, 232, 0.08)';
    ctx.lineWidth = isSel ? 1.8 * invZ : 1.0 * invZ;
    ctx.beginPath();
    ctx.arc(0, 0, body.orbitDist, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Central Dawn Star with layered corona and solar scoop indicator. */
function drawStar(ctx, star, zoom, time) {
  const invZ = 1 / Math.max(0.32, zoom);
  ctx.save();
  // Solar scoop safe harvest zone ring
  ctx.strokeStyle = 'rgba(255, 206, 104, 0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.scoopRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer radiant corona
  const pulse = 1 + 0.04 * Math.sin(time * 2.1);
  const corona = ctx.createRadialGradient(
    star.x,
    star.y,
    star.radius * 0.55,
    star.x,
    star.y,
    star.coronaRadius * 1.45 * pulse
  );
  corona.addColorStop(0, 'rgba(255, 243, 196, 0.92)');
  corona.addColorStop(0.32, 'rgba(255, 184, 72, 0.45)');
  corona.addColorStop(0.68, 'rgba(235, 114, 38, 0.12)');
  corona.addColorStop(1, 'rgba(235, 114, 38, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.coronaRadius * 1.45 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Solar core sphere
  const core = ctx.createRadialGradient(
    star.x - star.radius * 0.22,
    star.y - star.radius * 0.22,
    10,
    star.x,
    star.y,
    star.radius
  );
  core.addColorStop(0, '#fffdf0');
  core.addColorStop(0.55, '#ffd778');
  core.addColorStop(1, '#e87e28');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
  ctx.fill();

  // Label
  drawWorldPill(ctx, star.x, star.y + star.radius + 26 * invZ, '晨曦主星 · 采氢区', '#ffd778', invZ);
  ctx.restore();
}

/** Dashed glowing route line from ship to selected target with distance & fuel badge. */
function drawNavigationVector(ctx, ship, target, zoom, time) {
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 28) return;

  const invZ = 1 / Math.max(0.32, zoom);
  ctx.save();

  // Soft outer glow
  ctx.strokeStyle = 'rgba(95, 245, 224, 0.18)';
  ctx.lineWidth = 6 * invZ;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();

  // Animated dashed core vector
  ctx.strokeStyle = '#6cf7e5';
  ctx.lineWidth = 2.1 * invZ;
  ctx.setLineDash([12 * invZ, 9 * invZ]);
  ctx.lineDashOffset = -time * 38 * invZ;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Directional chevron & telemetry badge placed cleanly along visible segment
  const nx = dx / dist;
  const ny = dy / dist;
  const angle = Math.atan2(ny, nx);
  const anchorDist = Math.min(dist * 0.48, 220 * invZ);
  const midX = ship.x + nx * anchorDist;
  const midY = ship.y + ny * anchorDist;

  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(angle);
  ctx.fillStyle = '#f6c25b';
  const sz = 7.5 * invZ;
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.75, -sz * 0.65);
  ctx.lineTo(-sz * 0.35, 0);
  ctx.lineTo(-sz * 0.75, sz * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Only show mid-line pill when route is long enough so close-up scans & beacon approaches stay uncluttered
  if (dist > 340) {
    const fuelEst = estimateFuelTo(ship, target);
    const label = `航向 ${target.name} · ${Math.round(dist)} AU · 约耗油 ${fuelEst}%`;
    const offsetX = -ny * 22 * invZ;
    const offsetY = nx * 22 * invZ;
    drawWorldPill(ctx, midX + offsetX, midY + offsetY, label, '#78f9ea', invZ);
  }

  ctx.restore();
}

/** Render one of the 8 distinct celestial bodies with bespoke surface art and rings. */
function drawBody(ctx, body, ship, selectedTarget, hoveredObject, zoom, time) {
  const invZ = 1 / Math.max(0.32, zoom);
  const isSelected = selectedTarget && selectedTarget.id === body.id;
  const isHovered = hoveredObject && hoveredObject.id === body.id;
  const distToShip = Math.hypot(ship.x - body.x, ship.y - body.y);
  const inScanRange = distToShip <= body.scanRadius * ship.bonuses.scanRangeMult;

  ctx.save();
  ctx.translate(body.x, body.y);

  // Subtle scan-range indicator ring when nearby or selected
  if (inScanRange || isSelected || isHovered) {
    ctx.strokeStyle = body.scanned
      ? 'rgba(95, 245, 224, 0.24)'
      : inScanRange
        ? 'rgba(95, 245, 224, 0.42)'
        : 'rgba(246, 194, 91, 0.26)';
    ctx.lineWidth = 1.5 * invZ;
    ctx.setLineDash([6 * invZ, 6 * invZ]);
    ctx.beginPath();
    ctx.arc(0, 0, body.scanRadius * ship.bonuses.scanRangeMult, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Atmospheric glow halo
  const haloR = body.radius * (body.kind === 'pulsar' ? 2.6 : 1.75);
  const halo = ctx.createRadialGradient(0, 0, body.radius * 0.6, 0, 0, haloR);
  halo.addColorStop(0, body.glowColor);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Back half of planetary rings (for ringed gas giant)
  if (body.hasRings) {
    drawPlanetaryRings(ctx, body.radius, body.ringTilt, 'back');
  }

  // Draw specific body type
  if (body.kind === 'asteroid_belt') {
    drawAsteroidBelt(ctx, body, time);
  } else if (body.kind === 'station') {
    drawSurveyStation(ctx, body, time);
  } else if (body.kind === 'pulsar') {
    drawPulsar(ctx, body, time);
  } else {
    drawPlanetSphere(ctx, body);
  }

  // Front half of planetary rings
  if (body.hasRings) {
    drawPlanetaryRings(ctx, body.radius, body.ringTilt, 'front');
  }

  // Orbiting moon
  if (body.hasMoon) {
    const ma = body.moonAngle + time * 0.22;
    const mx = Math.cos(ma) * body.moonDist;
    const my = Math.sin(ma) * body.moonDist * 0.72;
    ctx.strokeStyle = 'rgba(180, 220, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.moonDist, body.moonDist * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c8dce8';
    ctx.beginPath();
    ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Selection / hover corner reticle
  if (isSelected || isHovered) {
    drawTargetBrackets(ctx, body.radius + 14 * invZ, isSelected ? '#5ff5e0' : '#f6c25b', invZ, time);
  }

  // World label beneath celestial body
  const statusTag = body.scanned ? '✓ ' : '';
  const oreTag = body.oreLeft > 0 ? '' : ' · 采罄';
  const label = `${statusTag}${body.name} · ${body.subtitle}${oreTag}`;
  const labelColor = body.scanned ? '#6ef7e4' : isSelected ? '#ffd670' : '#dceeff';
  drawWorldPill(ctx, 0, body.radius + (body.hasRings ? 30 : 22) * invZ, label, labelColor, invZ);

  ctx.restore();
}

/** Paint a rich shaded vector planet sphere with type-specific continents, bands, or lava cracks. */
function drawPlanetSphere(ctx, body) {
  const r = body.radius;
  ctx.save();

  // Clip interior of planet disc
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // Base lit sphere gradient (luminous jewel-like contrast)
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.08, 0, 0, r * 1.25);
  grad.addColorStop(0, body.primaryColor);
  grad.addColorStop(0.68, body.secondaryColor);
  grad.addColorStop(1, '#0e1d36');
  ctx.fillStyle = grad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  if (body.kind === 'ringed_giant') {
    // Rich horizontal gas bands + storm oval
    const bands = [
      { y: -0.58, h: 0.16, c: 'rgba(235, 196, 134, 0.38)' },
      { y: -0.26, h: 0.22, c: 'rgba(110, 232, 224, 0.34)' },
      { y: 0.08, h: 0.18, c: 'rgba(240, 168, 92, 0.42)' },
      { y: 0.38, h: 0.2, c: 'rgba(42, 126, 146, 0.45)' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.c;
      ctx.fillRect(-r, b.y * r, r * 2, b.h * r);
    }
    // Storm vortex eye
    ctx.fillStyle = 'rgba(255, 208, 132, 0.65)';
    ctx.beginPath();
    ctx.ellipse(r * 0.22, r * 0.16, r * 0.22, r * 0.11, -0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.kind === 'frost') {
    // Polar ice cap + glowing liquid methane lake arcs
    ctx.fillStyle = 'rgba(230, 252, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.8, r * 0.72, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const f of body.features) {
      ctx.fillStyle = 'rgba(40, 178, 215, 0.58)';
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(f.a) * f.r * r,
        Math.sin(f.a) * f.r * r,
        f.size * r * 1.15,
        f.size * r * 0.46,
        f.tilt,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (body.kind === 'desert') {
    // Terracotta dust bands and canyon scars
    for (const f of body.features) {
      ctx.fillStyle = 'rgba(92, 30, 16, 0.42)';
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(f.a) * f.r * r,
        Math.sin(f.a) * f.r * r,
        f.size * r * 1.25,
        f.size * r * 0.34,
        f.tilt,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (body.kind === 'ocean') {
    // Bioluminescent archipelagos + swirling white clouds
    for (const f of body.features) {
      ctx.fillStyle = 'rgba(92, 252, 224, 0.62)';
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(f.a) * f.r * r,
        Math.sin(f.a) * f.r * r,
        f.size * r * 0.75,
        f.size * r * 0.42,
        f.tilt,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(225, 248, 255, 0.45)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(-r * 0.15, -r * 0.1, r * 0.62, 0.2, 2.0);
    ctx.stroke();
  } else if (body.kind === 'lava') {
    // Glowing molten magma rifts across dark crust
    ctx.strokeStyle = '#ff9838';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = '#ff5e1a';
    ctx.shadowBlur = 8;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
      ctx.quadraticCurveTo(
        Math.cos(a + 0.35) * r * 0.52,
        Math.sin(a + 0.35) * r * 0.52,
        Math.cos(a - 0.15) * r * 0.88,
        Math.sin(a - 0.15) * r * 0.88
      );
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  // Night-side terminator crescent shadow (subtle enough to keep surface bands vivid)
  const shadow = ctx.createRadialGradient(-r * 0.42, -r * 0.42, r * 0.55, r * 0.22, r * 0.22, r * 1.18);
  shadow.addColorStop(0, 'rgba(0,0,0,0)');
  shadow.addColorStop(0.72, 'rgba(4,12,26,0.16)');
  shadow.addColorStop(1, 'rgba(3,8,18,0.46)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.restore();

  // Crisp bright sunlit atmospheric rim arc
  ctx.strokeStyle = 'rgba(220, 248, 255, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.85, Math.PI * 1.72);
  ctx.stroke();
}

/** Multi-band translucent planetary rings split into back/front halves for true depth. */
function drawPlanetaryRings(ctx, radius, tilt, half) {
  ctx.save();
  ctx.rotate(tilt);
  const start = half === 'back' ? Math.PI : 0;
  const end = half === 'back' ? Math.PI * 2 : Math.PI;

  const layers = [
    { rx: radius * 2.18, ry: radius * 0.58, w: 7, c: 'rgba(104, 224, 218, 0.34)' },
    { rx: radius * 1.88, ry: radius * 0.5, w: 11, c: 'rgba(244, 198, 128, 0.44)' },
    { rx: radius * 1.54, ry: radius * 0.41, w: 6, c: 'rgba(130, 238, 232, 0.38)' },
  ];
  for (const l of layers) {
    ctx.strokeStyle = l.c;
    ctx.lineWidth = l.w;
    ctx.beginPath();
    ctx.ellipse(0, 0, l.rx, l.ry, 0, start, end);
    ctx.stroke();
  }
  ctx.restore();
}

/** Clustered crystalline asteroid field. */
function drawAsteroidBelt(ctx, body, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 186, 112, 0.16)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.66, 0, Math.PI * 2);
  ctx.stroke();

  for (const rock of body.rocks) {
    ctx.save();
    ctx.translate(rock.dx, rock.dy);
    ctx.rotate(rock.rot + time * rock.rotSpeed);
    ctx.fillStyle = rock.hasCrystal ? '#8b7359' : '#655a54';
    ctx.strokeStyle = rock.hasCrystal ? '#f6c25b' : '#9f948c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    rock.verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (rock.hasCrystal) {
      ctx.fillStyle = '#ffd670';
      ctx.beginPath();
      ctx.arc(1, -1, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Derelict survey space station with rotating ring, solar wings, and docking beacon. */
function drawSurveyStation(ctx, body, time) {
  ctx.save();
  // Solar wing trusses
  ctx.rotate(-0.42);
  ctx.fillStyle = '#1d4c70';
  ctx.strokeStyle = '#6ec8e8';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-58, -11, 34, 22);
  ctx.strokeRect(-58, -11, 34, 22);
  ctx.fillRect(24, -11, 34, 22);
  ctx.strokeRect(24, -11, 34, 22);

  // Panel grid lines
  ctx.strokeStyle = 'rgba(130, 224, 255, 0.35)';
  ctx.lineWidth = 1;
  for (let x = -49; x <= -33; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, -11);
    ctx.lineTo(x, 11);
    ctx.stroke();
  }
  for (let x = 33; x <= 49; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, -11);
    ctx.lineTo(x, 11);
    ctx.stroke();
  }

  // Rotating habitat ring
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#c4dce8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.stroke();

  // Spokes
  ctx.strokeStyle = '#7ea3b8';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
    ctx.stroke();
  }

  // Central docking hub + pulsing amber light
  ctx.fillStyle = '#20364c';
  ctx.strokeStyle = '#f6c25b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const blink = 0.5 + 0.5 * Math.sin(time * 4.2);
  ctx.fillStyle = `rgba(255, 198, 76, ${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Rotating relativistic pulsar anomaly core. */
function drawPulsar(ctx, body, time) {
  ctx.save();
  ctx.rotate(time * 0.9);

  // Twin relativistic plasma jets
  for (const dir of [-1, 1]) {
    const jet = ctx.createLinearGradient(0, 0, dir * 105, 0);
    jet.addColorStop(0, 'rgba(170, 250, 255, 0.85)');
    jet.addColorStop(0.5, 'rgba(72, 165, 255, 0.35)');
    jet.addColorStop(1, 'rgba(72, 165, 255, 0)');
    ctx.fillStyle = jet;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(dir * 105, -20);
    ctx.lineTo(dir * 105, 20);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
  }

  // Interference rings
  ctx.strokeStyle = 'rgba(122, 247, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 16, 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 16, -0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Core
  ctx.fillStyle = '#e8ffff';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Monumental outer Homebound Beacon with four radiant pylons and harmonic waves. */
function drawBeacon(ctx, beacon, ship, survey, selectedTarget, hoveredObject, zoom, time) {
  const invZ = 1 / Math.max(0.32, zoom);
  const isSelected = selectedTarget && selectedTarget.id === beacon.id;
  const isHovered = hoveredObject && hoveredObject.id === beacon.id;

  ctx.save();
  ctx.translate(beacon.x, beacon.y);

  // Pulsing concentric harmonic waves visible across the star chart
  for (let i = 0; i < 3; i++) {
    const phase = (time * 0.48 + i / 3) % 1;
    const r = 46 + phase * 185;
    ctx.strokeStyle = `rgba(95, 245, 224, ${(1 - phase) * 0.42})`;
    ctx.lineWidth = 2.4 * invZ;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer radiant glow
  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 155);
  glow.addColorStop(0, 'rgba(145, 255, 242, 0.72)');
  glow.addColorStop(0.42, 'rgba(95, 245, 224, 0.24)');
  glow.addColorStop(0.75, 'rgba(246, 194, 91, 0.12)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.fill();

  // Octagonal jump-gate structure
  ctx.save();
  ctx.rotate(time * 0.18);
  ctx.strokeStyle = '#6cf7e5';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 52;
    const py = Math.sin(a) * 52;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Four golden anchor pylons
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = '#f6c25b';
    ctx.beginPath();
    ctx.moveTo(42, -5);
    ctx.lineTo(74, -2);
    ctx.lineTo(74, 2);
    ctx.lineTo(42, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Inner jump portal vortex
  const vortex = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
  vortex.addColorStop(0, '#ffffff');
  vortex.addColorStop(0.45, '#5ff5e0');
  vortex.addColorStop(1, 'rgba(24, 98, 128, 0.15)');
  ctx.fillStyle = vortex;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();

  if (isSelected || isHovered) {
    drawTargetBrackets(ctx, 82, '#f6c25b', invZ, time);
  }

  const label = `✦ 归雁信标 · 终点灯塔 (${survey.codexCount}/8)`;
  drawWorldPill(ctx, 0, 88 * invZ, label, '#ffd978', invZ);
  ctx.restore();
}

/** Random anomaly signal marker (distress pod, ancient relic, or meteor shower). */
function drawAnomaly(ctx, anomaly, selectedTarget, hoveredObject, zoom, time) {
  const invZ = 1 / Math.max(0.35, zoom);
  const isSelected = selectedTarget && selectedTarget.id === anomaly.id;
  const isHovered = hoveredObject && hoveredObject.id === anomaly.id;

  ctx.save();
  ctx.translate(anomaly.x, anomaly.y);

  // Pulsing signal ring
  const pulse = (time * 0.8 + anomaly.pulsePhase) % 1;
  ctx.strokeStyle = anomaly.primaryColor;
  ctx.globalAlpha = (1 - pulse) * 0.65;
  ctx.lineWidth = 2 * invZ;
  ctx.beginPath();
  ctx.arc(0, 0, 14 + pulse * 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Orbiting meteors if meteor shower anomaly
  if (anomaly.subkind === 'meteor') {
    ctx.fillStyle = '#ff8b66';
    for (const m of anomaly.meteors) {
      const a = m.angle + time * m.speed;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * m.dist, Math.sin(a) * m.dist, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Diamond anomaly beacon icon
  ctx.fillStyle = anomaly.primaryColor;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6 * invZ;
  const s = 11 * Math.max(0.9, invZ * 0.72);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s, 0);
  ctx.lineTo(0, s);
  ctx.lineTo(-s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isSelected || isHovered) {
    drawTargetBrackets(ctx, 28 * invZ, anomaly.primaryColor, invZ, time);
  }

  drawWorldPill(ctx, 0, 26 * invZ, `◈ ${anomaly.name}`, anomaly.primaryColor, invZ);
  ctx.restore();
}

/** Active scan waves, scan progress reticle around target, and mining laser beam. */
function drawSurveyEffects(ctx, ship, survey, time) {
  // Expanding radial scanner waves
  for (const w of survey.scanWaves) {
    ctx.save();
    ctx.strokeStyle = w.color;
    ctx.globalAlpha = Math.max(0, w.life * 0.82);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = Math.max(0, w.life * 0.14);
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Active target scan beam & circular progress ring
  if (survey.activeScan) {
    const { target, progress } = survey.activeScan;
    ctx.save();
    // Cone scan beam from ship toward target
    const angle = Math.atan2(target.y - ship.y, target.x - ship.x);
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const cone = ctx.createLinearGradient(ship.x, ship.y, target.x, target.y);
    cone.addColorStop(0, 'rgba(95, 245, 224, 0.45)');
    cone.addColorStop(1, 'rgba(95, 245, 224, 0.08)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(
      ship.x + Math.cos(angle - 0.16) * dist,
      ship.y + Math.sin(angle - 0.16) * dist
    );
    ctx.lineTo(
      ship.x + Math.cos(angle + 0.16) * dist,
      ship.y + Math.sin(angle + 0.16) * dist
    );
    ctx.closePath();
    ctx.fill();

    // Progress arc around target
    const r = target.radius + 26;
    ctx.strokeStyle = 'rgba(95, 245, 224, 0.26)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#6cf7e5';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(target.x, target.y, r, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
    ctx.stroke();

    // Pulsing inner sonar ring
    const innerR = target.radius + 8 + ((time * 42) % 36);
    ctx.strokeStyle = 'rgba(246, 194, 91, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, innerR, 0, Math.PI * 2);
    ctx.stroke();

    drawWorldPill(
      ctx,
      target.x,
      target.y - target.radius - 42,
      `深度扫描中 ${Math.round(progress * 100)}%`,
      '#5ff5e0',
      0.92
    );
    ctx.restore();
  }

  // Active mining tractor beam
  if (survey.activeBeam) {
    const { target, timer } = survey.activeBeam;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 206, 92, ${Math.min(1, timer * 2)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();

    // Flowing ore energy beads along beam
    for (let i = 0; i < 5; i++) {
      const t = (1 - ((time * 2.2 + i * 0.2) % 1));
      const bx = target.x + (ship.x - target.x) * t;
      const by = target.y + (ship.y - target.y) * t;
      ctx.fillStyle = '#ffe594';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Iconic top-down survey vessel with plasma trail, sparks, and velocity drift indicator. */
function drawShip(ctx, ship, zoom, time) {
  const invZ = 1 / Math.max(0.5, zoom);
  const scale = Math.max(1.0, Math.min(1.85, 0.92 * invZ));

  ctx.save();

  // Engine plasma ribbon trail
  if (ship.trail.length > 2) {
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1];
      const b = ship.trail[i];
      const alpha = Math.max(0, b.life * 0.65);
      ctx.strokeStyle = b.thrust > 0.2
        ? `rgba(92, 242, 226, ${alpha})`
        : `rgba(246, 194, 91, ${alpha * 0.55})`;
      ctx.lineWidth = Math.max(1.5, 5.5 * b.life * scale * 0.65);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Exhaust sparks
  for (const p of ship.sparks) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * scale * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Inertial velocity vector arrow (shows drift direction clearly)
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 18) {
    const vxLen = Math.min(82, speed * 0.36) * scale * 0.75;
    const va = Math.atan2(ship.vy, ship.vx);
    ctx.strokeStyle = 'rgba(246, 194, 91, 0.55)';
    ctx.lineWidth = 1.8 * scale * 0.7;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(ship.x + Math.cos(va) * vxLen, ship.y + Math.sin(va) * vxLen);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Subtle presence halo around ship so it reads instantly even at wide map zoom
  const halo = ctx.createRadialGradient(ship.x, ship.y, 4, ship.x, ship.y, 42 * scale);
  halo.addColorStop(0, 'rgba(95, 245, 224, 0.28)');
  halo.addColorStop(1, 'rgba(95, 245, 224, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 42 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Transform to ship local space
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(scale, scale);

  // Twin engine exhaust plumes
  if (ship.thrustPower > 0.05) {
    const flicker = 0.85 + 0.3 * Math.sin(time * 48);
    const flameLen = (15 + ship.thrustPower * 24) * flicker;
    for (const ny of [-6.5, 6.5]) {
      const fg = ctx.createLinearGradient(-13, ny, -13 - flameLen, ny);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.35, '#5ff5e0');
      fg.addColorStop(0.75, '#f6a844');
      fg.addColorStop(1, 'rgba(246, 168, 68, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-12, ny - 3.4);
      ctx.lineTo(-13 - flameLen, ny);
      ctx.lineTo(-12, ny + 3.4);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Forward retro-brake puffs
  if (ship.braking) {
    ctx.fillStyle = 'rgba(255, 206, 118, 0.72)';
    ctx.beginPath();
    ctx.moveTo(14, -5);
    ctx.lineTo(24, -8);
    ctx.lineTo(15, -2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 5);
    ctx.lineTo(24, 8);
    ctx.lineTo(15, 2);
    ctx.fill();
  }

  // Main swept delta hull
  ctx.fillStyle = '#e7f2fa';
  ctx.strokeStyle = '#244b68';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(22, 0);        // sharp prow
  ctx.lineTo(6, -8.5);
  ctx.lineTo(-11, -15.5);   // left wingtip
  ctx.lineTo(-15, -10.5);
  ctx.lineTo(-11, -5.5);
  ctx.lineTo(-13, 0);       // tail notch
  ctx.lineTo(-11, 5.5);
  ctx.lineTo(-15, 10.5);
  ctx.lineTo(-11, 15.5);    // right wingtip
  ctx.lineTo(6, 8.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wing amber accent stripes
  ctx.fillStyle = '#f5b041';
  ctx.beginPath();
  ctx.moveTo(-2, -9.5);
  ctx.lineTo(-10, -13.5);
  ctx.lineTo(-11, -10.5);
  ctx.lineTo(-3, -7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2, 9.5);
  ctx.lineTo(-10, 13.5);
  ctx.lineTo(-11, 10.5);
  ctx.lineTo(-3, 7);
  ctx.closePath();
  ctx.fill();

  // Luminous teal cockpit canopy
  ctx.fillStyle = '#4ef2e0';
  ctx.strokeStyle = '#123e54';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(6.5, 0, 6.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dorsal scanner dish ring
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-4.5, 0, 3.4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/** Draw floating world-space reward popups. */
function drawPopups(ctx, survey, zoom) {
  const invZ = 1 / Math.max(0.55, zoom);
  ctx.save();
  ctx.font = `700 ${Math.round(14 * invZ)}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  for (const p of survey.popups) {
    const alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(6, 14, 28, 0.85)';
    const w = ctx.measureText(p.text).width + 18 * invZ;
    const h = 24 * invZ;
    roundRect(ctx, p.x - w * 0.5, p.y - h * 0.72, w, h, 6 * invZ);
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.4 * invZ;
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Draw rotating sci-fi targeting corner brackets around a selected body. */
function drawTargetBrackets(ctx, radius, color, invZ, time) {
  ctx.save();
  ctx.rotate(time * 0.45);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4 * invZ;
  const span = 0.36;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, a - span, a + span);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a crisp dark pill label in world space so names stay readable at any zoom. */
function drawWorldPill(ctx, x, y, text, color, invZ) {
  const fontSize = Math.round(12.5 * Math.max(0.85, Math.min(1.9, invZ * 0.92)));
  ctx.save();
  ctx.font = `600 ${fontSize}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const metrics = ctx.measureText(text);
  const padX = 9 * Math.max(0.85, invZ * 0.85);
  const h = fontSize + 8 * Math.max(0.85, invZ * 0.85);
  const w = metrics.width + padX * 2;

  ctx.fillStyle = 'rgba(6, 14, 28, 0.82)';
  ctx.strokeStyle = 'rgba(116, 206, 236, 0.35)';
  ctx.lineWidth = 1.1 * Math.max(0.85, invZ * 0.85);
  roundRect(ctx, x - w * 0.5, y - h * 0.5, w, h, h * 0.45);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

/** Draw screen-edge directional arrow when the active navigation target is offscreen. */
function drawOffscreenIndicator(ctx, width, height, camera, target) {
  if (!target) return;
  const sx = (target.x - camera.x) * camera.zoom + width * 0.5;
  const sy = (target.y - camera.y) * camera.zoom + height * 0.5;
  const margin = 44;
  if (sx >= margin && sx <= width - margin && sy >= margin && sy <= height - margin) return;

  const cx = width * 0.5;
  const cy = height * 0.5;
  const angle = Math.atan2(sy - cy, sx - cx);
  const edgeX = Math.max(margin, Math.min(width - margin, cx + Math.cos(angle) * (width * 0.46)));
  const edgeY = Math.max(76, Math.min(height - 76, cy + Math.sin(angle) * (height * 0.44)));

  ctx.save();
  ctx.translate(edgeX, edgeY);
  ctx.rotate(angle);
  ctx.fillStyle = '#f6c25b';
  ctx.strokeStyle = '#071122';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Compact circular star-chart radar in bottom-right of canvas stage. */
function drawMinimap(ctx, width, height, world, ship, selectedTarget) {
  const rad = 56;
  const cx = width - rad - 16;
  const cy = height - rad - 16;
  const scale = (rad - 8) / WORLD_RADIUS;

  ctx.save();
  // Radar disc backdrop
  ctx.fillStyle = 'rgba(6, 15, 30, 0.86)';
  ctx.strokeStyle = 'rgba(95, 245, 224, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Range circles
  ctx.strokeStyle = 'rgba(114, 198, 230, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.38, 0, Math.PI * 2);
  ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Central Dawn Star
  ctx.fillStyle = '#ffd778';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // 8 Celestial bodies
  for (const b of world.bodies) {
    const bx = cx + b.x * scale;
    const by = cy + b.y * scale;
    ctx.fillStyle = b.scanned ? '#5ff5e0' : '#f6c25b';
    ctx.beginPath();
    ctx.arc(bx, by, selectedTarget && selectedTarget.id === b.id ? 3.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Homebound Beacon diamond
  const gx = cx + world.beacon.x * scale;
  const gy = cy + world.beacon.y * scale;
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(gx, gy - 4.2);
  ctx.lineTo(gx + 4.2, gy);
  ctx.lineTo(gx, gy + 4.2);
  ctx.lineTo(gx - 4.2, gy);
  ctx.closePath();
  ctx.fill();

  // Ship blip
  const sx = cx + ship.x * scale;
  const sy = cy + ship.y * scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5ff5e0';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(sx, sy, 6.2, 0, Math.PI * 2);
  ctx.stroke();

  // Label
  ctx.font = '700 10px "Segoe UI", "PingFang SC", sans-serif';
  ctx.fillStyle = '#93b3cc';
  ctx.textAlign = 'center';
  ctx.fillText('星图雷达', cx, cy + rad - 6);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
