// Celestial body renderers for 《星尘远航 · Stardust Voyage》 v3: star, planets, rings, boulders, station, pulsar, and beacon.

const TAU = Math.PI * 2;

function getSunDirection(body) {
  const dist = Math.hypot(body?.x || 0, body?.y || 0);
  if (dist < 1) return { x: -0.7, y: -0.7 };
  return { x: -(body.x || 0) / dist, y: -(body.y || 0) / dist };
}

function drawAtmosphericHalo(c, r, innerColor, outerColor) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(0, 0, r * 0.84, 0, 0, r * 1.48);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.55, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r * 1.48, 0, TAU);
  c.fill();
  c.restore();
}

function drawTerminatorShade(c, r, sunDir, rimColor = 'rgba(130, 232, 255, 0.34)') {
  // Spherical shadow opposite the central star
  const shadowX = -sunDir.x * r * 0.56;
  const shadowY = -sunDir.y * r * 0.56;
  const shade = c.createRadialGradient(sunDir.x * r * 0.42, sunDir.y * r * 0.42, r * 0.18, shadowX, shadowY, r * 1.48);
  shade.addColorStop(0, 'rgba(255,255,255,0.16)');
  shade.addColorStop(0.48, 'rgba(8,16,32,0.06)');
  shade.addColorStop(0.76, 'rgba(4,9,22,0.58)');
  shade.addColorStop(1, 'rgba(2,5,14,0.88)');
  c.fillStyle = shade;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Crisp sunlit atmospheric crescent highlight
  c.save();
  c.globalCompositeOperation = 'lighter';
  const rimAngle = Math.atan2(sunDir.y, sunDir.x);
  c.strokeStyle = rimColor;
  c.lineWidth = Math.max(1.8, r * 0.055);
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, 0, r * 0.97, rimAngle - 1.05, rimAngle + 1.05);
  c.stroke();
  c.restore();
}

function drawOrbitingMoon(c, b, t, sunDir) {
  if (!b.hasMoon || !b.moonDist) return;
  const ang = (b.moonAngle || 0) + t * 0.16;
  const mx = Math.cos(ang) * b.moonDist;
  const my = Math.sin(ang) * b.moonDist * 0.68;
  const mr = Math.max(5.5, b.radius * 0.13);

  c.save();
  c.translate(mx, my);
  const g = c.createRadialGradient(sunDir.x * mr * 0.45, sunDir.y * mr * 0.45, mr * 0.1, 0, 0, mr);
  g.addColorStop(0, '#eef7ff');
  g.addColorStop(0.55, '#8ca8c4');
  g.addColorStop(1, '#1a283f');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, mr, 0, TAU);
  c.fill();
  c.restore();
}

/**
 * Shared faceted asteroid boulder renderer used by both asteroid belt body and hazard fields.
 */
export function renderFacetedBoulder(c, rock, sunDir = { x: -0.7, y: -0.65 }) {
  const verts = rock.verts;
  if (!verts || verts.length < 3) return;

  const shadePalette = [
    { hi: '#b8a99a', mid: '#6e625a', lo: '#302927' },
    { hi: '#c9a68a', mid: '#7c5848', lo: '#36221c' },
    { hi: '#9fb0be', mid: '#596674', lo: '#262e38' },
  ];
  const pal = shadePalette[(rock.shade || 0) % shadePalette.length];

  c.save();
  c.translate(rock.dx, rock.dy);
  c.rotate(rock.rot || 0);

  const tracePoly = () => {
    c.beginPath();
    c.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) c.lineTo(verts[i].x, verts[i].y);
    c.closePath();
  };

  // Base sunlit-to-shadowed body fill
  const lx = sunDir.x * rock.size * 0.65;
  const ly = sunDir.y * rock.size * 0.65;
  const grad = c.createLinearGradient(lx, ly, -lx, -ly);
  grad.addColorStop(0, pal.hi);
  grad.addColorStop(0.48, pal.mid);
  grad.addColorStop(1, pal.lo);

  tracePoly();
  c.fillStyle = grad;
  c.fill();

  // Clip interior for beveled facets, craters, and crystal veins
  c.save();
  tracePoly();
  c.clip();

  // Sunlit ridge bevel facet
  c.fillStyle = 'rgba(255, 238, 212, 0.22)';
  c.beginPath();
  c.moveTo(verts[0].x, verts[0].y);
  c.lineTo(verts[1].x, verts[1].y);
  c.lineTo(verts[Math.min(2, verts.length - 1)].x * 0.45, verts[Math.min(2, verts.length - 1)].y * 0.45);
  c.lineTo(-rock.size * 0.12, -rock.size * 0.08);
  c.closePath();
  c.fill();

  // Deep shadow bevel facet
  const lastIdx = verts.length - 1;
  c.fillStyle = 'rgba(10, 12, 22, 0.42)';
  c.beginPath();
  c.moveTo(verts[Math.floor(verts.length * 0.5)].x, verts[Math.floor(verts.length * 0.5)].y);
  c.lineTo(verts[Math.floor(verts.length * 0.72)].x, verts[Math.floor(verts.length * 0.72)].y);
  c.lineTo(verts[lastIdx].x, verts[lastIdx].y);
  c.lineTo(0, 0);
  c.closePath();
  c.fill();

  // Subtle surface impact craters
  const craters = rock.craters && rock.craters.length
    ? rock.craters
    : [{ cx: -rock.size * 0.22, cy: rock.size * 0.16, cr: rock.size * 0.22 }];
  for (const cr of craters) {
    c.fillStyle = 'rgba(14, 15, 24, 0.44)';
    c.beginPath();
    c.arc(cr.cx, cr.cy, cr.cr, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255, 240, 215, 0.25)';
    c.lineWidth = 0.85;
    c.beginPath();
    c.arc(cr.cx, cr.cy, cr.cr, -Math.PI * 0.85, Math.PI * 0.12);
    c.stroke();
  }

  // Glowing amber or cyan crystal veins
  if (rock.hasCrystal) {
    const veinColor = rock.crystalColor || '#ffd068';
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = veinColor;
    c.lineWidth = Math.max(1.2, rock.size * 0.11);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-rock.size * 0.48, -rock.size * 0.15);
    c.lineTo(-rock.size * 0.05, rock.size * 0.08);
    c.lineTo(rock.size * 0.42, -rock.size * 0.22);
    c.moveTo(-rock.size * 0.05, rock.size * 0.08);
    c.lineTo(rock.size * 0.26, rock.size * 0.36);
    c.stroke();

    c.strokeStyle = '#ffffff';
    c.lineWidth = 0.75;
    c.stroke();
    c.restore();
  }
  c.restore();

  // Crisp outer rim contour (tinted slightly on crystal-bearing asteroids)
  tracePoly();
  c.strokeStyle = rock.rimTint || 'rgba(255, 232, 206, 0.34)';
  c.lineWidth = rock.hasCrystal ? 1.05 : 0.9;
  c.stroke();

  // External crystal gleam halo + subtle crystalline glint dot
  if (rock.hasCrystal) {
    const veinColor = rock.crystalColor || '#ffd068';
    const isCyan = veinColor.toLowerCase().includes('5f') || veinColor.toLowerCase().includes('6') || veinColor.toLowerCase().includes('7');
    c.save();
    c.globalCompositeOperation = 'lighter';
    const glowR = rock.size * 0.88;
    const g = c.createRadialGradient(rock.size * 0.14, -rock.size * 0.05, 0, rock.size * 0.14, -rock.size * 0.05, glowR);
    g.addColorStop(0, isCyan ? 'rgba(130, 252, 255, 0.54)' : 'rgba(255, 224, 124, 0.56)');
    g.addColorStop(0.48, isCyan ? 'rgba(64, 224, 255, 0.18)' : 'rgba(255, 168, 62, 0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(rock.size * 0.14, -rock.size * 0.05, glowR, 0, TAU);
    c.fill();
    c.restore();
  }

  c.restore();
}

export function renderCentralStar(c, star, t = 0) {
  if (!star) return;
  const r = star.radius || 118;
  const corona = star.coronaRadius || r * 2.0;

  c.save();
  c.translate(star.x || 0, star.y || 0);

  // Hydrogen scoop range indicator ring
  if (star.scoopRadius) {
    c.save();
    c.strokeStyle = 'rgba(255, 212, 114, 0.24)';
    c.lineWidth = 1.4;
    c.setLineDash([8, 8]);
    c.beginPath();
    c.arc(0, 0, star.scoopRadius, 0, TAU);
    c.stroke();
    c.restore();
  }

  // Outer multi-layer corona bloom
  c.save();
  c.globalCompositeOperation = 'lighter';
  const bloom = c.createRadialGradient(0, 0, r * 0.5, 0, 0, corona * 1.45);
  bloom.addColorStop(0, 'rgba(255, 245, 198, 0.92)');
  bloom.addColorStop(0.32, 'rgba(255, 186, 78, 0.52)');
  bloom.addColorStop(0.64, 'rgba(242, 110, 36, 0.20)');
  bloom.addColorStop(1, 'rgba(242, 80, 20, 0)');
  c.fillStyle = bloom;
  c.beginPath();
  c.arc(0, 0, corona * 1.45, 0, TAU);
  c.fill();

  // Subtle radial solar corona streamers
  for (let i = 0; i < 12; i++) {
    const sa = (i / 12) * TAU + t * 0.03;
    const sLen = corona * (1.05 + (i % 3) * 0.16);
    const sg = c.createLinearGradient(Math.cos(sa) * r * 0.9, Math.sin(sa) * r * 0.9, Math.cos(sa) * sLen, Math.sin(sa) * sLen);
    sg.addColorStop(0, 'rgba(255, 224, 134, 0.28)');
    sg.addColorStop(0.55, 'rgba(255, 148, 52, 0.10)');
    sg.addColorStop(1, 'rgba(255, 112, 32, 0)');
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(Math.cos(sa - 0.06) * r * 0.92, Math.sin(sa - 0.06) * r * 0.92);
    c.lineTo(Math.cos(sa) * sLen, Math.sin(sa) * sLen);
    c.lineTo(Math.cos(sa + 0.06) * r * 0.92, Math.sin(sa + 0.06) * r * 0.92);
    c.closePath();
    c.fill();
  }

  // Animated coronal prominence arches
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + t * (i % 2 ? 0.08 : -0.06);
    const pulse = 0.85 + 0.25 * Math.sin(t * 2.2 + i * 1.7);
    const a1 = a - 0.16;
    const a2 = a + 0.16;
    const peakR = r * (1.22 + (i % 3) * 0.12 * pulse);
    c.strokeStyle = i % 2 ? 'rgba(255, 198, 96, 0.42)' : 'rgba(255, 134, 52, 0.34)';
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(Math.cos(a1) * r * 0.96, Math.sin(a1) * r * 0.96);
    c.quadraticCurveTo(Math.cos(a) * peakR, Math.sin(a) * peakR, Math.cos(a2) * r * 0.96, Math.sin(a2) * r * 0.96);
    c.stroke();
  }
  c.restore();

  // Incandescent photosphere sphere with warm convective limb darkening
  const core = c.createRadialGradient(-r * 0.18, -r * 0.18, r * 0.06, 0, 0, r);
  core.addColorStop(0, '#fffef2');
  core.addColorStop(0.36, '#ffe694');
  core.addColorStop(0.72, '#f8a23d');
  core.addColorStop(0.92, '#df6322');
  core.addColorStop(1, '#b63c16');
  c.fillStyle = core;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Subtle solar convection cells
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  for (let i = 0; i < 14; i++) {
    const ang = i * 2.39996 + t * 0.05;
    const dist = r * (0.2 + 0.65 * ((i * 0.37) % 1));
    const cellR = r * (0.12 + (i % 4) * 0.045);
    c.fillStyle = i % 2 ? 'rgba(255, 250, 210, 0.20)' : 'rgba(220, 92, 28, 0.16)';
    c.beginPath();
    c.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, cellR, 0, TAU);
    c.fill();
  }
  c.restore();

  c.restore();
}

/**
 * Upgraded Ringed Gas Giant (「苍环」): micro-ringlets, Cassini gap shadow, planet shadow on back rings,
 * glittering ice-shard sparkles, and swirling emerald storm eye.
 */
export function renderRingedPlanet(c, b, t = 0) {
  const r = b.radius || 94;
  const tilt = b.ringTilt ?? -0.3;
  const sunDir = getSunDirection(b);

  const drawRingLayer = (isFront) => {
    c.save();
    c.rotate(tilt);

    // Clip to back (y <= 0) or front (y >= 0) half of the inclined ring plane
    c.beginPath();
    if (isFront) {
      c.rect(-r * 3.1, 0, r * 6.2, r * 2.6);
    } else {
      c.rect(-r * 3.1, -r * 2.6, r * 6.2, r * 2.6);
    }
    c.clip();

    const flat = 0.31;
    // Inner translucent C-ring, dense B-ring, Cassini division gap, crisp A-ring, outer gossamer F-ring
    const ringlets = [
      { rad: 1.24, w: 3.4, col: 'rgba(130, 216, 224, 0.18)' },
      { rad: 1.31, w: 4.5, col: 'rgba(150, 232, 236, 0.28)' },
      { rad: 1.39, w: 5.5, col: 'rgba(178, 245, 242, 0.42)' },
      { rad: 1.47, w: 7.2, col: 'rgba(218, 248, 242, 0.62)' },
      { rad: 1.55, w: 6.4, col: 'rgba(246, 226, 178, 0.56)' },
      { rad: 1.63, w: 5.4, col: 'rgba(184, 246, 238, 0.54)' },
      { rad: 1.70, w: 4.2, col: 'rgba(225, 250, 248, 0.46)' },
      // Cassini gap around 1.77 - 1.84 (subtle dark shadow band)
      { rad: 1.80, w: 5.6, col: 'rgba(8, 22, 36, 0.44)' },
      // Outer A-ring with crisp icy ringlets
      { rad: 1.90, w: 6.2, col: 'rgba(164, 238, 240, 0.54)' },
      { rad: 1.98, w: 4.8, col: 'rgba(240, 224, 182, 0.48)' },
      { rad: 2.06, w: 4.0, col: 'rgba(196, 248, 246, 0.42)' },
      { rad: 2.13, w: 2.8, col: 'rgba(148, 232, 236, 0.34)' },
      // Delicate outer F-ring
      { rad: 2.25, w: 1.6, col: 'rgba(168, 248, 242, 0.36)' },
    ];

    for (let i = 0; i < ringlets.length; i++) {
      const band = ringlets[i];
      const rx = r * band.rad;
      const ry = rx * flat;
      c.strokeStyle = band.col;
      c.lineWidth = Math.max(1.1, (band.w / 94) * r);
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.stroke();
    }

    // Fine luminous micro-ringlet highlights
    c.lineWidth = 0.8;
    for (let i = 0; i < 8; i++) {
      const frac = 1.35 + i * 0.11;
      if (frac > 1.75 && frac < 1.85) continue;
      const rx = r * frac;
      c.strokeStyle = i % 2 ? 'rgba(255, 248, 224, 0.24)' : 'rgba(128, 255, 244, 0.24)';
      c.beginPath();
      c.ellipse(0, 0, rx, rx * flat, 0, 0, TAU);
      c.stroke();
    }

    // Cast planet's curved shadow across the back rings opposite starlight
    if (!isFront) {
      const cosT = Math.cos(-tilt);
      const sinT = Math.sin(-tilt);
      const shX = -(sunDir.x * cosT - sunDir.y * sinT);
      const shY = -(sunDir.x * sinT + sunDir.y * cosT);
      const shAng = Math.atan2(shY, shX);
      c.save();
      c.fillStyle = 'rgba(2, 8, 20, 0.72)';
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, r * 2.38, shAng - 0.38, shAng + 0.38);
      c.closePath();
      c.fill();
      c.restore();
    }

    // Glittering ice-shard sparkles along sunlit ring edges
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const a = (isFront ? 0.12 : Math.PI + 0.12) + ((i * 0.43 + 0.2) % (Math.PI - 0.24));
      const rr = r * (1.36 + ((i * 0.31) % 0.84));
      if (rr > r * 1.75 && rr < r * 1.85) continue;
      const sx = Math.cos(a) * rr;
      const sy = Math.sin(a) * rr * flat;
      const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.8 + i * 1.9));
      const spR = (1.1 + (i % 3) * 0.55) * tw;
      c.globalAlpha = tw * 0.88;
      c.fillStyle = i % 3 === 0 ? '#ffe9a8' : '#e6ffff';
      c.beginPath();
      c.arc(sx, sy, spR, 0, TAU);
      c.fill();
      if (i % 4 === 0) {
        c.strokeStyle = 'rgba(220, 255, 252, 0.75)';
        c.lineWidth = 0.75;
        c.beginPath();
        c.moveTo(sx - spR * 2.4, sy);
        c.lineTo(sx + spR * 2.4, sy);
        c.moveTo(sx, sy - spR * 2.4);
        c.lineTo(sx, sy + spR * 2.4);
        c.stroke();
      }
    }
    c.restore();

    c.restore();
  };

  c.save();
  c.translate(b.x || 0, b.y || 0);

  drawAtmosphericHalo(c, r, 'rgba(84, 236, 220, 0.38)', 'rgba(32, 134, 168, 0.14)');
  drawRingLayer(false);

  // Gas giant globe
  const baseGrad = c.createRadialGradient(sunDir.x * r * 0.35, sunDir.y * r * 0.35, r * 0.12, 0, 0, r);
  baseGrad.addColorStop(0, '#8ff5e6');
  baseGrad.addColorStop(0.42, '#40bfa9');
  baseGrad.addColorStop(0.78, '#1e6e80');
  baseGrad.addColorStop(1, '#0d2b44');
  c.fillStyle = baseGrad;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Flowing atmospheric cloud bands & swirling emerald storm eye
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  c.rotate(tilt);

  const bands = [
    { y: -0.68, h: 0.14, col: 'rgba(176, 252, 242, 0.32)' },
    { y: -0.45, h: 0.17, col: 'rgba(26, 98, 122, 0.38)' },
    { y: -0.22, h: 0.15, col: 'rgba(116, 240, 220, 0.34)' },
    { y: -0.02, h: 0.16, col: 'rgba(246, 214, 146, 0.24)' },
    { y: 0.20, h: 0.19, col: 'rgba(32, 124, 138, 0.40)' },
    { y: 0.44, h: 0.16, col: 'rgba(146, 244, 228, 0.30)' },
    { y: 0.66, h: 0.16, col: 'rgba(16, 62, 92, 0.42)' },
  ];
  for (let i = 0; i < bands.length; i++) {
    const bd = bands[i];
    const y0 = bd.y * r;
    const bh = bd.h * r;
    c.fillStyle = bd.col;
    c.beginPath();
    c.moveTo(-r * 1.2, y0 - bh * 0.5);
    c.bezierCurveTo(-r * 0.4, y0 - bh * 0.85, r * 0.4, y0 + bh * 0.35, r * 1.2, y0 - bh * 0.45);
    c.lineTo(r * 1.2, y0 + bh * 0.55);
    c.bezierCurveTo(r * 0.4, y0 + bh * 0.95, -r * 0.4, y0 - bh * 0.15, -r * 1.2, y0 + bh * 0.55);
    c.closePath();
    c.fill();
  }

  // Swirling emerald storm eye
  const eyeX = r * 0.24;
  const eyeY = r * 0.16;
  const eyeRx = r * 0.24;
  const eyeRy = r * 0.14;
  const eyeG = c.createRadialGradient(eyeX, eyeY, eyeRy * 0.1, eyeX, eyeY, eyeRx);
  eyeG.addColorStop(0, '#e8fff9');
  eyeG.addColorStop(0.32, '#4cf2c8');
  eyeG.addColorStop(0.7, '#198d84');
  eyeG.addColorStop(1, 'rgba(18, 86, 102, 0)');
  c.fillStyle = eyeG;
  c.beginPath();
  c.ellipse(eyeX, eyeY, eyeRx, eyeRy, -0.14, 0, TAU);
  c.fill();

  // Counter-rotating storm spiral filaments + warm golden outer eyewall rim
  c.strokeStyle = 'rgba(248, 224, 166, 0.34)';
  c.lineWidth = Math.max(1.0, r * 0.016);
  c.beginPath();
  c.ellipse(eyeX, eyeY, eyeRx * 0.94, eyeRy * 0.92, -0.14, 0, TAU);
  c.stroke();

  c.strokeStyle = 'rgba(232, 255, 248, 0.68)';
  c.lineWidth = Math.max(1.2, r * 0.02);
  for (let s = 0; s < 2; s++) {
    const offset = s * Math.PI + t * 0.35;
    c.beginPath();
    for (let k = 0; k <= 14; k++) {
      const f = k / 14;
      const a = offset + f * Math.PI * 1.65;
      const px = eyeX + Math.cos(a) * eyeRx * (0.18 + f * 0.72);
      const py = eyeY + Math.sin(a) * eyeRy * (0.18 + f * 0.72);
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
  }
  c.restore();

  drawTerminatorShade(c, r, sunDir, 'rgba(154, 254, 244, 0.50)');
  drawRingLayer(true);
  drawOrbitingMoon(c, b, t, sunDir);

  c.restore();
}

export function renderFrostPlanet(c, b, t = 0) {
  const r = b.radius || 56;
  const sunDir = getSunDirection(b);

  c.save();
  c.translate(b.x || 0, b.y || 0);

  drawAtmosphericHalo(c, r, 'rgba(104, 236, 255, 0.42)', 'rgba(54, 152, 224, 0.14)');

  // Frost globe
  const g = c.createRadialGradient(sunDir.x * r * 0.36, sunDir.y * r * 0.36, r * 0.08, 0, 0, r);
  g.addColorStop(0, '#eefaff');
  g.addColorStop(0.45, '#8ad4f5');
  g.addColorStop(0.82, '#3474a8');
  g.addColorStop(1, '#123055');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Ice fracture lines & methane basins inside globe
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();

  // Frozen polar sheet
  c.fillStyle = 'rgba(235, 252, 255, 0.38)';
  c.beginPath();
  c.ellipse(0, -r * 0.78, r * 0.85, r * 0.36, -0.1, 0, TAU);
  c.fill();

  // Liquid methane basins with subtle luminous turquoise sheen
  for (const feat of (b.features || []).slice(0, 4)) {
    const bx = feat.x * r * 0.75;
    const by = feat.y * r * 0.75;
    const rx = feat.r * r * 0.85;
    const ry = feat.r * r * 0.48;
    c.fillStyle = 'rgba(22, 114, 166, 0.50)';
    c.beginPath();
    c.ellipse(bx, by, rx, ry, feat.angle, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(128, 248, 255, 0.42)';
    c.lineWidth = 0.85;
    c.stroke();
  }

  // Translucent cyan-indigo glacial fissures + frosted specular lip
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(18, 62, 112, 0.56)';
  c.lineWidth = 2.0;
  c.beginPath();
  c.moveTo(-r * 0.65, -r * 0.15);
  c.lineTo(-r * 0.12, r * 0.04);
  c.lineTo(r * 0.38, -r * 0.24);
  c.moveTo(-r * 0.12, r * 0.04);
  c.lineTo(r * 0.22, r * 0.48);
  c.stroke();

  c.strokeStyle = 'rgba(196, 250, 255, 0.72)';
  c.lineWidth = 0.95;
  c.beginPath();
  c.moveTo(-r * 0.65 + 0.9, -r * 0.15 - 0.8);
  c.lineTo(-r * 0.12 + 0.9, r * 0.04 - 0.8);
  c.lineTo(r * 0.38 + 0.9, -r * 0.24 - 0.8);
  c.moveTo(-r * 0.12 + 0.9, r * 0.04 - 0.8);
  c.lineTo(r * 0.22 + 0.9, r * 0.48 - 0.8);
  c.stroke();
  c.restore();

  drawTerminatorShade(c, r, sunDir, 'rgba(148, 246, 255, 0.52)');

  // Dual-layered glowing northern aurora curtain ribbons hugging the upper limb
  c.save();
  c.globalCompositeOperation = 'lighter';
  const wave = Math.sin(t * 2.1 + (b.pulsePhase || 0)) * 3;
  const aur = c.createLinearGradient(-r * 0.7, -r * 0.9, r * 0.7, -r * 0.5);
  aur.addColorStop(0, 'rgba(72, 255, 212, 0)');
  aur.addColorStop(0.35, 'rgba(76, 255, 214, 0.68)');
  aur.addColorStop(0.65, 'rgba(130, 128, 255, 0.58)');
  aur.addColorStop(1, 'rgba(180, 108, 255, 0)');
  c.strokeStyle = aur;
  c.lineWidth = Math.max(3, r * 0.11);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 0.74, -r * 0.52 + wave);
  c.quadraticCurveTo(0, -r * 1.18 - wave, r * 0.72, -r * 0.58 + wave * 0.5);
  c.stroke();

  c.strokeStyle = 'rgba(136, 255, 232, 0.42)';
  c.lineWidth = Math.max(1.5, r * 0.05);
  c.beginPath();
  c.moveTo(-r * 0.58, -r * 0.68 - wave * 0.5);
  c.quadraticCurveTo(r * 0.06, -r * 1.28 + wave * 0.6, r * 0.60, -r * 0.72 - wave * 0.4);
  c.stroke();
  c.restore();

  drawOrbitingMoon(c, b, t, sunDir);
  c.restore();
}

export function renderDunePlanet(c, b, t = 0) {
  const r = b.radius || 52;
  const sunDir = getSunDirection(b);

  c.save();
  c.translate(b.x || 0, b.y || 0);

  drawAtmosphericHalo(c, r, 'rgba(245, 162, 92, 0.38)', 'rgba(176, 78, 36, 0.12)');

  const g = c.createRadialGradient(sunDir.x * r * 0.36, sunDir.y * r * 0.36, r * 0.08, 0, 0, r);
  g.addColorStop(0, '#ffdca6');
  g.addColorStop(0.46, '#e2884c');
  g.addColorStop(0.84, '#923d1e');
  g.addColorStop(1, '#3d170f');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Wind-carved red sandstone dunes & deep rust canyon rifts
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  for (let i = -3; i <= 3; i++) {
    const yy = i * r * 0.25;
    c.strokeStyle = i % 2 === 0 ? 'rgba(255, 224, 168, 0.28)' : 'rgba(112, 38, 16, 0.36)';
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.moveTo(-r * 1.1, yy);
    c.bezierCurveTo(-r * 0.35, yy - r * 0.14, r * 0.35, yy + r * 0.14, r * 1.1, yy - r * 0.05);
    c.stroke();
  }
  // Exposed hematite canyon scar with sunlit sand lip
  c.strokeStyle = 'rgba(66, 20, 10, 0.58)';
  c.lineWidth = Math.max(1.8, r * 0.055);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 0.52, r * 0.14);
  c.lineTo(-r * 0.08, -r * 0.06);
  c.lineTo(r * 0.44, r * 0.08);
  c.stroke();
  c.strokeStyle = 'rgba(255, 214, 148, 0.38)';
  c.lineWidth = 1.0;
  c.beginPath();
  c.moveTo(-r * 0.52, r * 0.12);
  c.lineTo(-r * 0.08, -r * 0.08);
  c.lineTo(r * 0.44, r * 0.06);
  c.stroke();
  c.restore();

  drawTerminatorShade(c, r, sunDir, 'rgba(255, 210, 138, 0.48)');
  c.restore();
}

export function renderOceanPlanet(c, b, t = 0) {
  const r = b.radius || 62;
  const sunDir = getSunDirection(b);

  c.save();
  c.translate(b.x || 0, b.y || 0);

  drawAtmosphericHalo(c, r, 'rgba(72, 204, 255, 0.44)', 'rgba(28, 110, 212, 0.15)');

  const g = c.createRadialGradient(sunDir.x * r * 0.35, sunDir.y * r * 0.35, r * 0.08, 0, 0, r);
  g.addColorStop(0, '#6ed8ff');
  g.addColorStop(0.45, '#2b7bd6');
  g.addColorStop(0.82, '#123c7a');
  g.addColorStop(1, '#071a3c');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();

  // Bioluminescent tidal island chains + specular ocean gleam
  c.save();
  c.globalCompositeOperation = 'lighter';
  const spec = c.createRadialGradient(sunDir.x * r * 0.42, sunDir.y * r * 0.42, 0, sunDir.x * r * 0.42, sunDir.y * r * 0.42, r * 0.42);
  spec.addColorStop(0, 'rgba(216, 250, 255, 0.32)');
  spec.addColorStop(1, 'rgba(72, 198, 255, 0)');
  c.fillStyle = spec;
  c.beginPath();
  c.arc(sunDir.x * r * 0.42, sunDir.y * r * 0.42, r * 0.42, 0, TAU);
  c.fill();

  const pulse = 0.72 + 0.28 * Math.sin(t * 2.2 + (b.pulsePhase || 0));
  for (const feat of (b.features || []).slice(0, 6)) {
    const fx = feat.x * r * 0.72;
    const fy = feat.y * r * 0.72;
    const gr = feat.r * r * 0.74;
    const bg = c.createRadialGradient(fx, fy, 0, fx, fy, gr);
    bg.addColorStop(0, `rgba(116, 255, 232, ${0.64 * pulse})`);
    bg.addColorStop(0.5, `rgba(48, 224, 218, ${0.26 * pulse})`);
    bg.addColorStop(1, 'rgba(42, 214, 212, 0)');
    c.fillStyle = bg;
    c.beginPath();
    c.arc(fx, fy, gr, 0, TAU);
    c.fill();
  }
  c.restore();

  // Swirling white oceanic cloud wisps
  c.strokeStyle = 'rgba(225, 245, 255, 0.34)';
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(-r * 0.18, -r * 0.22, r * 0.55, 0.2, 1.9);
  c.moveTo(r * 0.55, r * 0.15);
  c.arc(r * 0.15, r * 0.22, r * 0.42, -0.2, 1.45);
  c.stroke();
  c.restore();

  drawTerminatorShade(c, r, sunDir, 'rgba(116, 238, 255, 0.50)');
  drawOrbitingMoon(c, b, t, sunDir);
  c.restore();
}

export function renderLavaPlanet(c, b, t = 0) {
  const r = b.radius || 60;
  const sunDir = getSunDirection(b);
  const pulse = 0.80 + 0.20 * Math.sin(t * 2.6 + (b.pulsePhase || 0));

  c.save();
  c.translate(b.x || 0, b.y || 0);

  // Warm atmospheric thermal rim halo (deep crimson -> molten amber)
  drawAtmosphericHalo(c, r, 'rgba(255, 108, 36, 0.56)', 'rgba(182, 34, 14, 0.18)');

  // Layered dark obsidian & basalt volcanic crust
  const g = c.createRadialGradient(sunDir.x * r * 0.34, sunDir.y * r * 0.34, r * 0.08, 0, 0, r);
  g.addColorStop(0, '#5a3634');
  g.addColorStop(0.38, '#321c22');
  g.addColorStop(0.76, '#1b0f14');
  g.addColorStop(1, '#0d060a');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();

  // Clip interior for layered basalt tectonic plates, branching jagged magma rifts, and calderas
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();

  // Layered dark basalt crust plates with beveled tectonic edges
  const basaltPlates = [
    [[-0.95, -0.85], [-0.24, -0.82], [-0.34, -0.24], [-0.56, -0.10], [-0.92, -0.22]],
    [[-0.22, -0.82], [0.58, -0.88], [0.46, -0.08], [0.18, -0.18], [-0.10, -0.04], [-0.30, -0.26]],
    [[-0.90, -0.14], [-0.58, -0.04], [-0.64, 0.24], [-0.46, 0.52], [-0.88, 0.62]],
    [[-0.50, 0.02], [-0.12, 0.02], [-0.26, 0.24], [-0.16, 0.52], [-0.42, 0.78], [-0.62, 0.30]],
    [[0.22, -0.12], [0.88, -0.12], [0.86, 0.16], [0.58, 0.24], [0.34, 0.12]],
    [[0.34, 0.18], [0.88, 0.24], [0.68, 0.86], [0.36, 0.72], [0.18, 0.42]],
  ];
  for (let i = 0; i < basaltPlates.length; i++) {
    const poly = basaltPlates[i];
    c.fillStyle = i % 2 === 0 ? 'rgba(18, 9, 13, 0.64)' : 'rgba(34, 18, 22, 0.48)';
    c.strokeStyle = 'rgba(148, 44, 20, 0.32)';
    c.lineWidth = 1.2;
    c.beginPath();
    poly.forEach(([px, py], idx) => {
      if (idx === 0) c.moveTo(px * r, py * r);
      else c.lineTo(px * r, py * r);
    });
    c.closePath();
    c.fill();
    c.stroke();
  }

  // Subtle smoky basalt highland patches for crusty depth
  for (const [px, py, pr] of [[-0.42, -0.44, 0.22], [0.44, -0.42, 0.20], [-0.06, 0.62, 0.24], [0.52, 0.48, 0.21]]) {
    const pg = c.createRadialGradient(px * r, py * r, 0, px * r, py * r, pr * r);
    pg.addColorStop(0, 'rgba(68, 38, 36, 0.34)');
    pg.addColorStop(1, 'rgba(14, 7, 10, 0)');
    c.fillStyle = pg;
    c.beginPath();
    c.arc(px * r, py * r, pr * r, 0, TAU);
    c.fill();
  }

  c.globalCompositeOperation = 'lighter';

  // Primary jagged tectonic magma rift networks
  const primaryRifts = [
    [[-0.92, -0.20], [-0.72, -0.14], [-0.56, -0.09], [-0.44, -0.19], [-0.34, -0.24], [-0.20, -0.11], [-0.10, -0.02], [0.05, -0.10], [0.18, -0.18], [0.34, -0.09], [0.46, -0.04], [0.64, -0.13], [0.86, -0.15]],
    [[-0.34, -0.24], [-0.28, -0.39], [-0.21, -0.52], [-0.11, -0.64], [-0.02, -0.82]],
    [[-0.10, -0.02], [-0.19, 0.11], [-0.26, 0.22], [-0.18, 0.36], [-0.14, 0.48], [-0.28, 0.63], [-0.40, 0.82]],
    [[0.18, -0.18], [0.26, -0.02], [0.32, 0.14], [0.22, 0.28], [0.16, 0.42], [0.27, 0.58], [0.38, 0.78]],
    [[0.32, 0.14], [0.46, 0.22], [0.60, 0.26], [0.74, 0.19], [0.89, 0.16]],
    [[-0.56, -0.09], [-0.63, 0.08], [-0.66, 0.24], [-0.55, 0.37], [-0.46, 0.50], [-0.56, 0.68]],
  ];

  // Secondary delicate branching magma tributary cracks
  const tributaryRifts = [
    [[-0.21, -0.52], [-0.42, -0.56], [-0.60, -0.46]],
    [[0.46, -0.04], [0.54, -0.28], [0.44, -0.52]],
    [[-0.14, 0.48], [0.02, 0.56], [0.16, 0.42]],
    [[0.60, 0.26], [0.66, 0.48], [0.52, 0.66]],
    [[-0.26, 0.22], [-0.44, 0.20], [-0.66, 0.24]],
  ];

  const traceChains = (chains) => {
    c.beginPath();
    for (const chain of chains) {
      chain.forEach(([fx, fy], idx) => {
        if (idx === 0) c.moveTo(fx * r, fy * r);
        else c.lineTo(fx * r, fy * r);
      });
    }
  };

  c.lineJoin = 'round';
  c.lineCap = 'round';

  // Layer 1: Wide molten crimson thermal halo
  c.strokeStyle = `rgba(218, 36, 12, ${0.46 * pulse})`;
  c.lineWidth = r * 0.145;
  traceChains(primaryRifts);
  c.stroke();

  c.strokeStyle = `rgba(210, 40, 14, ${0.34 * pulse})`;
  c.lineWidth = r * 0.078;
  traceChains(tributaryRifts);
  c.stroke();

  // Layer 2: Vivid molten orange-red lava bed
  c.strokeStyle = `rgba(255, 96, 22, ${0.88 * pulse})`;
  c.lineWidth = r * 0.058;
  traceChains(primaryRifts);
  c.stroke();

  c.strokeStyle = `rgba(255, 108, 28, ${0.72 * pulse})`;
  c.lineWidth = r * 0.028;
  traceChains(tributaryRifts);
  c.stroke();

  // Layer 3: Incandescent golden-amber lava channel
  c.strokeStyle = `rgba(255, 206, 72, ${0.95 * pulse})`;
  c.lineWidth = Math.max(1.2, r * 0.024);
  traceChains(primaryRifts);
  c.stroke();

  c.strokeStyle = `rgba(255, 214, 96, ${0.82 * pulse})`;
  c.lineWidth = Math.max(0.85, r * 0.012);
  traceChains(tributaryRifts);
  c.stroke();

  // Layer 4: White-hot core filaments along the hottest rift spines
  c.strokeStyle = `rgba(255, 250, 214, ${0.90 * pulse})`;
  c.lineWidth = Math.max(0.75, r * 0.011);
  traceChains(primaryRifts.slice(0, 4));
  c.stroke();

  // Glowing volcanic caldera vents & magma junctions
  const calderas = [
    [-0.10, -0.02, 0.21],
    [0.18, -0.18, 0.17],
    [0.32, 0.14, 0.17],
    [-0.34, -0.24, 0.15],
    [-0.26, 0.22, 0.15],
    [-0.56, -0.09, 0.13],
    [0.16, 0.42, 0.13],
  ];
  for (const [hx, hy, hr] of calderas) {
    const hg = c.createRadialGradient(hx * r, hy * r, 0, hx * r, hy * r, hr * r);
    hg.addColorStop(0, `rgba(255, 252, 212, ${0.96 * pulse})`);
    hg.addColorStop(0.28, `rgba(255, 168, 48, ${0.72 * pulse})`);
    hg.addColorStop(0.68, `rgba(226, 52, 16, ${0.28 * pulse})`);
    hg.addColorStop(1, 'rgba(190, 28, 10, 0)');
    c.fillStyle = hg;
    c.beginPath();
    c.arc(hx * r, hy * r, hr * r, 0, TAU);
    c.fill();
  }

  // Fiery interior rim glow hugging the crust perimeter
  c.strokeStyle = `rgba(255, 114, 42, ${0.44 * pulse})`;
  c.lineWidth = Math.max(2.0, r * 0.055);
  c.beginPath();
  c.arc(0, 0, r * 0.96, 0, TAU);
  c.stroke();

  c.restore();

  drawTerminatorShade(c, r, sunDir, 'rgba(255, 162, 74, 0.56)');

  // Tiny rising volcanic embers drifting gently off the heated limb
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const phase = ((t * 0.24 + i * 0.29) % 1);
    const baseAng = (i / 12) * TAU + Math.sin(i * 2.7) * 0.18;
    const ang = baseAng + phase * 0.22;
    const dist = r * (1.03 + phase * 0.32);
    const ex = Math.cos(ang) * dist;
    const ey = Math.sin(ang) * dist;
    const alpha = Math.sin(phase * Math.PI) * (0.65 + 0.35 * pulse);
    const er = (1.1 + (i % 3) * 0.55) * (1 - phase * 0.45);
    c.fillStyle = i % 3 === 0 ? `rgba(255, 240, 164, ${alpha})` : `rgba(255, 126, 44, ${alpha})`;
    c.beginPath();
    c.arc(ex, ey, er, 0, TAU);
    c.fill();
  }
  c.restore();

  c.restore();
}

export function renderAsteroidField(c, b, t = 0) {
  const r = b.radius || 84;
  const sunDir = getSunDirection(b);

  c.save();
  c.translate(b.x || 0, b.y || 0);

  // Soft amber mineral dust cloud
  const dust = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.38);
  dust.addColorStop(0, 'rgba(255, 198, 108, 0.22)');
  dust.addColorStop(0.62, 'rgba(168, 114, 62, 0.12)');
  dust.addColorStop(1, 'rgba(120, 74, 38, 0)');
  c.fillStyle = dust;
  c.beginPath();
  c.arc(0, 0, r * 1.38, 0, TAU);
  c.fill();

  // Dashed orbital mineral cluster guide
  c.strokeStyle = 'rgba(255, 206, 118, 0.26)';
  c.lineWidth = 1.2;
  c.setLineDash([5, 7]);
  c.beginPath();
  c.arc(0, 0, r * 1.05, 0, TAU);
  c.stroke();
  c.setLineDash([]);

  for (const rock of b.rocks || []) {
    const animatedRock = {
      ...rock,
      rot: (rock.rot || 0) + t * (rock.rotSpeed || 0.2),
    };
    renderFacetedBoulder(c, animatedRock, sunDir);
  }

  c.restore();
}

export function renderSpaceStation(c, b, t = 0) {
  const r = b.radius || 50;

  c.save();
  c.translate(b.x || 0, b.y || 0);

  drawAtmosphericHalo(c, r, 'rgba(110, 236, 246, 0.34)', 'rgba(42, 132, 186, 0.12)');

  // Slowly rotating outer habitat ring
  c.save();
  c.rotate(t * 0.18);

  // Structural radial trusses
  c.strokeStyle = '#6f8ea6';
  c.lineWidth = 4.2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    c.beginPath();
    c.moveTo(Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22);
    c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    c.stroke();
  }

  // Outer docking ring
  c.strokeStyle = '#9fc0d8';
  c.lineWidth = 7.5;
  c.beginPath();
  c.arc(0, 0, r * 0.82, 0, TAU);
  c.stroke();

  c.strokeStyle = '#334c62';
  c.lineWidth = 3.2;
  c.beginPath();
  c.arc(0, 0, r * 0.82, 0, TAU);
  c.stroke();

  // Illuminated habitat viewport segments
  c.strokeStyle = '#6ef5e4';
  c.lineWidth = 2.2;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * TAU + 0.12;
    c.beginPath();
    c.arc(0, 0, r * 0.82, a0, a0 + 0.34);
    c.stroke();
  }

  // Twin solar array wings with fine photovoltaic panel grid
  for (const dir of [-1, 1]) {
    const wx = dir * r * 0.94 - (dir < 0 ? r * 0.56 : 0);
    const wy = -r * 0.24;
    const ww = r * 0.56;
    const wh = r * 0.48;
    c.fillStyle = '#184472';
    c.strokeStyle = '#7bd3ff';
    c.lineWidth = 1.1;
    c.fillRect(wx, wy, ww, wh);
    c.strokeRect(wx, wy, ww, wh);

    c.strokeStyle = 'rgba(138, 224, 255, 0.34)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(wx, 0);
    c.lineTo(wx + ww, 0);
    for (let gIdx = 1; gIdx <= 3; gIdx++) {
      const gx = wx + (ww * gIdx) / 4;
      c.moveTo(gx, wy);
      c.lineTo(gx, wy + wh);
    }
    c.stroke();
  }

  // Amber docking guidance strobes along the outer docking bay perimeter
  for (let i = 0; i < 4; i++) {
    const da = (i * Math.PI) / 2 + Math.PI / 4;
    c.fillStyle = i % 2 === 0 ? '#ffd878' : '#68f8ec';
    c.beginPath();
    c.arc(Math.cos(da) * r * 0.82, Math.sin(da) * r * 0.82, 2.1, 0, TAU);
    c.fill();
  }
  c.restore();

  // Central drydock reactor core
  const hub = c.createRadialGradient(-r * 0.1, -r * 0.1, 2, 0, 0, r * 0.36);
  hub.addColorStop(0, '#e8fbff');
  hub.addColorStop(0.5, '#688ea8');
  hub.addColorStop(1, '#263a4c');
  c.fillStyle = hub;
  c.beginPath();
  c.arc(0, 0, r * 0.36, 0, TAU);
  c.fill();

  // Pulsing cyan core beacon
  const blink = 0.55 + 0.45 * Math.sin(t * 3.6);
  c.fillStyle = `rgba(110, 245, 228, ${blink})`;
  c.beginPath();
  c.arc(0, 0, r * 0.14, 0, TAU);
  c.fill();

  c.restore();
}

export function renderPulsar(c, b, t = 0, opts = {}) {
  const r = b.radius || 50;
  const jetAngle = -0.68 + Math.sin(t * 1.4) * 0.08;
  const jetScale = Number.isFinite(opts.jetScale) ? Math.max(0, Math.min(1, opts.jetScale)) : 1;

  c.save();
  c.translate(b.x || 0, b.y || 0);

  // Intense sapphire magnetic aura
  drawAtmosphericHalo(c, r * (0.95 + 0.2 * jetScale), 'rgba(114, 212, 255, 0.54)', 'rgba(46, 98, 255, 0.16)');

  // Relativistic twin bipolar plasma jets (smoothly attenuated when offscreen so no stray sticks intrude)
  if (jetScale > 0.02) {
    c.save();
    c.rotate(jetAngle);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = jetScale;
    const jetLen = r * (1.2 + 2.8 * jetScale);
    for (const dir of [-1, 1]) {
      const jg = c.createLinearGradient(0, 0, dir * jetLen, 0);
      jg.addColorStop(0, 'rgba(235, 252, 255, 0.92)');
      jg.addColorStop(0.24, 'rgba(104, 214, 255, 0.58)');
      jg.addColorStop(0.68, 'rgba(54, 114, 255, 0.20)');
      jg.addColorStop(1, 'rgba(42, 86, 255, 0)');
      c.fillStyle = jg;
      c.beginPath();
      c.moveTo(0, -r * 0.14);
      c.lineTo(dir * jetLen, -r * 0.48);
      c.lineTo(dir * jetLen, r * 0.48);
      c.lineTo(0, r * 0.14);
      c.closePath();
      c.fill();

      // Smoothly tapering collimated core beam (fades cleanly to transparent instead of abrupt stick)
      const cg = c.createLinearGradient(0, 0, dir * jetLen * 0.82, 0);
      cg.addColorStop(0, 'rgba(245, 254, 255, 0.88)');
      cg.addColorStop(0.45, 'rgba(148, 232, 255, 0.46)');
      cg.addColorStop(1, 'rgba(72, 148, 255, 0)');
      c.strokeStyle = cg;
      c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(dir * jetLen * 0.82, 0);
      c.stroke();
    }

    // Magnetic dipole field loops
    c.strokeStyle = `rgba(116, 218, 255, ${0.34 * jetScale})`;
    c.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(0, s * r * 0.80, r * 0.94, r * 0.60, 0, 0, TAU);
      c.stroke();
    }
    c.restore();
  }

  // Blazing neutron core
  const core = c.createRadialGradient(0, 0, 2, 0, 0, r * 0.68);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.38, '#b8f0ff');
  core.addColorStop(0.76, '#3b84ff');
  core.addColorStop(1, 'rgba(32, 64, 200, 0)');
  c.fillStyle = core;
  c.beginPath();
  c.arc(0, 0, r * 0.68, 0, TAU);
  c.fill();

  c.restore();
}

/**
 * Upgraded Homebound Beacon (「归雁信标」 — P0-2):
 * When `done || victoryMode`, renders a majestic golden-cyan starlight beacon halo, 12 alternating golden/cyan rays,
 * double rotating gyroscope rings, glowing outer pylons, expanding resonance shockwaves, and in `victoryMode`
 * extra converging energy arcs & radiant core brilliance.
 */
export function renderHomeboundBeacon(c, b, done = false, t = 0, victoryMode = false) {
  if (!b) return;
  const active = Boolean(done || victoryMode);
  const scale = victoryMode ? 1.34 : active ? 1.12 : 1.0;
  const r = (b.radius || 74) * scale;

  c.save();
  c.translate(b.x || 0, b.y || 0);

  if (active) {
    c.save();
    c.globalCompositeOperation = 'lighter';

    // Grand symmetric golden-cyan starlight halo (luminous without washing out details)
    const haloR = r * (victoryMode ? 3.2 : 2.6);
    const halo = c.createRadialGradient(0, 0, r * 0.12, 0, 0, haloR);
    halo.addColorStop(0, 'rgba(255, 250, 214, 0.84)');
    halo.addColorStop(0.20, 'rgba(255, 214, 102, 0.52)');
    halo.addColorStop(0.48, 'rgba(84, 240, 232, 0.24)');
    halo.addColorStop(0.76, 'rgba(56, 140, 236, 0.08)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, 0, haloR, 0, TAU);
    c.fill();

    // 12 symmetric alternating golden & cyan starlight rays (tapered gracefully so no ray juts unevenly)
    const rayCount = 12;
    const baseRot = t * 0.14 + Math.PI / 12;
    for (let i = 0; i < rayCount; i++) {
      const a = baseRot + (i / rayCount) * TAU;
      const isGold = i % 2 === 0;
      const pulse = 0.90 + 0.10 * Math.sin(t * 2.4 + i * 1.1);
      const len = r * (isGold ? (victoryMode ? 2.65 : 2.25) : (victoryMode ? 2.05 : 1.75)) * pulse;
      const spread = isGold ? 0.072 : 0.052;

      const rg = c.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      rg.addColorStop(0, isGold ? 'rgba(255, 240, 178, 0.72)' : 'rgba(156, 255, 248, 0.62)');
      rg.addColorStop(0.46, isGold ? 'rgba(255, 194, 82, 0.30)' : 'rgba(78, 238, 232, 0.24)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a - spread) * len, Math.sin(a - spread) * len);
      c.lineTo(Math.cos(a + spread) * len, Math.sin(a + spread) * len);
      c.closePath();
      c.fill();
    }

    // Symmetric concentric harmonic warp rings + delicate geometric degree ticks
    const ringRadii = victoryMode ? [r * 1.38, r * 1.92] : [r * 1.34];
    for (let idx = 0; idx < ringRadii.length; idx++) {
      const rr = ringRadii[idx];
      c.strokeStyle = idx === 0 ? 'rgba(255, 224, 128, 0.52)' : 'rgba(98, 248, 238, 0.38)';
      c.lineWidth = idx === 0 ? 1.8 : 1.3;
      c.beginPath();
      c.arc(0, 0, rr, 0, TAU);
      c.stroke();

      // Rotating harmonic compass notches
      const ticks = 16;
      const dir = idx === 0 ? 1 : -1;
      for (let tk = 0; tk < ticks; tk++) {
        const ta = (tk / ticks) * TAU + t * 0.2 * dir;
        c.beginPath();
        c.moveTo(Math.cos(ta) * (rr - 4), Math.sin(ta) * (rr - 4));
        c.lineTo(Math.cos(ta) * (rr + 4), Math.sin(ta) * (rr + 4));
        c.stroke();
      }
    }

    // Expanding resonance shockwaves
    for (let w = 0; w < 3; w++) {
      const phase = ((t * 0.38 + w / 3) % 1);
      const wr = r * (0.98 + phase * (victoryMode ? 2.15 : 1.75));
      const wa = (1 - phase) * (victoryMode ? 0.58 : 0.42);
      c.strokeStyle = w % 2 === 0 ? `rgba(255, 222, 120, ${wa})` : `rgba(94, 248, 236, ${wa})`;
      c.lineWidth = 2.2 * (1 - phase * 0.5);
      c.beginPath();
      c.arc(0, 0, wr, 0, TAU);
      c.stroke();
    }

    // Extra symmetric inward-converging starlight arcs in victoryMode
    if (victoryMode) {
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * TAU - t * 0.38;
        const startR = r * 2.15;
        const sx = Math.cos(a0) * startR;
        const sy = Math.sin(a0) * startR;
        const ctrlA = a0 + 0.48;
        const cx = Math.cos(ctrlA) * r * 1.15;
        const cy = Math.sin(ctrlA) * r * 1.15;
        const ag = c.createLinearGradient(sx, sy, 0, 0);
        ag.addColorStop(0, 'rgba(96, 246, 238, 0)');
        ag.addColorStop(0.55, k % 2 ? 'rgba(98, 250, 238, 0.48)' : 'rgba(255, 218, 108, 0.54)');
        ag.addColorStop(1, 'rgba(255, 252, 224, 0.82)');
        c.strokeStyle = ag;
        c.lineWidth = 1.9;
        c.beginPath();
        c.moveTo(sx, sy);
        c.quadraticCurveTo(cx, cy, 0, 0);
        c.stroke();
      }
    }
    c.restore();
  } else {
    drawAtmosphericHalo(c, r, 'rgba(110, 210, 236, 0.24)', 'rgba(54, 118, 168, 0.08)');
  }

  // Double rotating gyroscope rings
  c.save();
  c.rotate(t * (active ? 0.45 : 0.14));
  c.strokeStyle = active ? '#ffd97a' : '#7395ad';
  c.lineWidth = active ? 4.4 : 3.2;
  c.beginPath();
  c.ellipse(0, 0, r * 1.08, r * 0.56, 0.32, 0, TAU);
  c.stroke();

  c.rotate(-t * (active ? 0.82 : 0.25));
  c.strokeStyle = active ? '#66f6e8' : '#5b7d96';
  c.lineWidth = active ? 3.8 : 2.6;
  c.beginPath();
  c.ellipse(0, 0, r * 0.94, r * 0.48, -0.58, 0, TAU);
  c.stroke();
  c.restore();

  // Four glowing outer monolith pylons
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    c.save();
    c.rotate(a);

    c.fillStyle = active ? '#2b3e54' : '#1f2d3d';
    c.strokeStyle = active ? '#ffde8a' : '#6b8aa0';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(r * 0.54, -r * 0.13);
    c.lineTo(r * 1.18, -r * 0.07);
    c.lineTo(r * 1.28, 0);
    c.lineTo(r * 1.18, r * 0.07);
    c.lineTo(r * 0.54, r * 0.13);
    c.closePath();
    c.fill();
    c.stroke();

    // Glowing conduit channel inside pylon
    c.strokeStyle = active ? (i % 2 === 0 ? '#ffe084' : '#64f8eb') : 'rgba(104, 210, 232, 0.42)';
    c.lineWidth = active ? 2.6 : 1.5;
    c.beginPath();
    c.moveTo(r * 0.62, 0);
    c.lineTo(r * 1.14, 0);
    c.stroke();

    c.restore();
  }

  // Central octagonal beacon chassis
  c.fillStyle = active ? '#384c63' : '#253546';
  c.strokeStyle = active ? '#ffe28e' : '#7ba0b8';
  c.lineWidth = 2.2;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const px = Math.cos(a) * r * 0.44;
    const py = Math.sin(a) * r * 0.44;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.stroke();

  // Radiant core brilliance
  const coreR = r * (victoryMode ? 0.42 : active ? 0.34 : 0.22);
  const coreG = c.createRadialGradient(0, 0, 1, 0, 0, coreR);
  if (active) {
    coreG.addColorStop(0, '#ffffff');
    coreG.addColorStop(0.38, '#fff2b0');
    coreG.addColorStop(0.72, '#ffd468');
    coreG.addColorStop(1, 'rgba(94, 248, 236, 0.1)');
  } else {
    coreG.addColorStop(0, '#d0f8ff');
    coreG.addColorStop(0.5, '#59b8d4');
    coreG.addColorStop(1, 'rgba(32, 74, 110, 0)');
  }
  c.fillStyle = coreG;
  c.beginPath();
  c.arc(0, 0, coreR, 0, TAU);
  c.fill();

  // Symmetric tapered radial gradient starburst at core (cleanly fades to transparent at all tips)
  if (active) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const primarySpike = r * (victoryMode ? 1.22 : 0.96);
    const diagSpike = r * (victoryMode ? 0.84 : 0.64);
    const flareAxes = [
      [0, primarySpike, 2.2, 'rgba(255, 244, 194, 0.84)'],
      [Math.PI * 0.5, primarySpike, 2.2, 'rgba(255, 244, 194, 0.84)'],
      [Math.PI * 0.25, diagSpike, 1.5, 'rgba(130, 252, 244, 0.72)'],
      [Math.PI * 0.75, diagSpike, 1.5, 'rgba(130, 252, 244, 0.72)'],
    ];
    for (const [ang, len, lw, col] of flareAxes) {
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      const fg = c.createLinearGradient(-dx, -dy, dx, dy);
      fg.addColorStop(0, 'rgba(255, 240, 180, 0)');
      fg.addColorStop(0.32, col);
      fg.addColorStop(0.5, 'rgba(255, 255, 246, 0.96)');
      fg.addColorStop(0.68, col);
      fg.addColorStop(1, 'rgba(255, 240, 180, 0)');
      c.strokeStyle = fg;
      c.lineWidth = lw;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-dx, -dy);
      c.lineTo(dx, dy);
      c.stroke();
    }
    c.restore();
  }

  c.restore();
}

export function renderCelestialBody(c, b, t = 0, opts = {}) {
  if (!c || !b) return;
  switch (b.kind) {
    case 'star':
      renderCentralStar(c, b, t);
      break;
    case 'ringed_giant':
      renderRingedPlanet(c, b, t);
      break;
    case 'lava':
      renderLavaPlanet(c, b, t);
      break;
    case 'frost':
      renderFrostPlanet(c, b, t);
      break;
    case 'dune':
      renderDunePlanet(c, b, t);
      break;
    case 'ocean':
      renderOceanPlanet(c, b, t);
      break;
    case 'asteroid_belt':
      renderAsteroidField(c, b, t);
      break;
    case 'station':
      renderSpaceStation(c, b, t);
      break;
    case 'pulsar':
      renderPulsar(c, b, t, opts);
      break;
    case 'beacon':
      renderHomeboundBeacon(c, b, Boolean(opts.beaconDone), t, Boolean(opts.victoryMode));
      break;
    default:
      renderFrostPlanet(c, b, t);
      break;
  }
}
