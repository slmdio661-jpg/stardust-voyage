// Close-orbit planetary vista renderer for 《星尘远航 · Stardust Voyage》 v3 (P0-1 cover showpiece & P1-4 aurora/ground craft).

const TAU = Math.PI * 2;

const ALTITUDE_BY_KIND = {
  frost: 42,
  dune: 38,
  asteroid_belt: 18,
  ringed_giant: 120,
  station: 6,
  ocean: 54,
  lava: 66,
  pulsar: 180,
  beacon: 35,
};

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function drawRoundedPill(c, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

export function createCloseupState() {
  return {
    active: false,
    body: null,
    altitudeKm: 42,
    orbitPhase: 0.6,
    scanSweep: 0.68,
  };
}

export function canEnterCloseup(ship, target) {
  if (!ship || !target || !target.closeupRadius) return false;
  return Math.hypot((target.x || 0) - (ship.x || 0), (target.y || 0) - (ship.y || 0)) <= target.closeupRadius;
}

export function enterCloseupView(cu, body, ship) {
  if (!cu || !body) return;
  cu.active = true;
  cu.body = body;
  cu.altitudeKm = ALTITUDE_BY_KIND[body.kind] || 48;
  cu.orbitPhase = 0.6;
  cu.scanSweep = 0.68;
  if (ship) {
    ship.thrusting = false;
  }
}

export function exitCloseupView(cu) {
  if (!cu) return;
  cu.active = false;
  cu.body = null;
}

export function updateCloseupView(cu, dt, sv) {
  if (!cu || !cu.active) return;
  const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
  cu.orbitPhase += step * 0.55;
  const scanSpeed = sv?.activeScan ? 1.55 : 0.42;
  cu.scanSweep = (cu.scanSweep + step * scanSpeed) % 1;
}

/**
 * Rich multi-layered cosmic sky for close-orbit scenes: fills upper-left with colored nebulae,
 * tilted spiral galaxy, crescent moon, diffraction stars, and upper-right distant solar flare.
 */
function renderCloseupSky(c, w, h, kind, t) {
  // Base cosmic twilight sky gradient tailored subtly by planet biome
  const skyGrad = c.createLinearGradient(0, 0, 0, h * 0.66);
  if (kind === 'dune') {
    skyGrad.addColorStop(0, '#070818');
    skyGrad.addColorStop(0.45, '#19142c');
    skyGrad.addColorStop(0.82, '#4a2826');
    skyGrad.addColorStop(1, '#78402c');
  } else if (kind === 'lava') {
    skyGrad.addColorStop(0, '#090614');
    skyGrad.addColorStop(0.46, '#220e24');
    skyGrad.addColorStop(0.82, '#4d1b1d');
    skyGrad.addColorStop(1, '#7c2b1a');
  } else if (kind === 'ringed_giant') {
    skyGrad.addColorStop(0, '#040a1a');
    skyGrad.addColorStop(0.48, '#0a223b');
    skyGrad.addColorStop(0.84, '#13485a');
    skyGrad.addColorStop(1, '#1e6e72');
  } else {
    skyGrad.addColorStop(0, '#04091a');
    skyGrad.addColorStop(0.42, '#0a1b3c');
    skyGrad.addColorStop(0.78, '#0f3056');
    skyGrad.addColorStop(1, '#174d6e');
  }
  c.fillStyle = skyGrad;
  c.fillRect(0, 0, w, h);

  // Lush multi-lobe colored nebulae saturating upper-left & upper-center (kept balanced so spiral galaxy stays crisp)
  c.save();
  c.globalCompositeOperation = 'lighter';
  const nebulaLobes = [
    { x: w * 0.10, y: h * 0.12, rx: w * 0.30, ry: h * 0.21, rot: -0.28, c0: 'rgba(46, 114, 248, 0.24)', c1: 'rgba(24, 58, 168, 0.10)' },
    { x: w * 0.34, y: h * 0.16, rx: w * 0.28, ry: h * 0.18, rot: -0.18, c0: 'rgba(138, 78, 246, 0.22)', c1: 'rgba(76, 36, 158, 0.09)' },
    { x: w * 0.15, y: h * 0.33, rx: w * 0.26, ry: h * 0.16, rot: 0.16, c0: 'rgba(38, 198, 224, 0.22)', c1: 'rgba(16, 96, 146, 0.08)' },
    { x: w * 0.48, y: h * 0.12, rx: w * 0.25, ry: h * 0.15, rot: -0.22, c0: 'rgba(224, 108, 152, 0.18)', c1: 'rgba(116, 42, 112, 0.07)' },
    { x: w * 0.74, y: h * 0.18, rx: w * 0.26, ry: h * 0.17, rot: 0.24, c0: 'rgba(244, 162, 86, 0.16)', c1: 'rgba(128, 62, 38, 0.06)' },
    { x: w * 0.56, y: h * 0.29, rx: w * 0.28, ry: h * 0.17, rot: -0.12, c0: 'rgba(44, 188, 208, 0.18)', c1: 'rgba(16, 86, 134, 0.06)' },
  ];

  for (const nb of nebulaLobes) {
    c.save();
    c.translate(nb.x, nb.y);
    c.rotate(nb.rot);
    c.scale(1, nb.ry / nb.rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, nb.rx);
    g.addColorStop(0, nb.c0);
    g.addColorStop(0.5, nb.c1);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, nb.rx, 0, TAU);
    c.fill();
    c.restore();
  }
  c.restore();

  // Authentic distant tilted barred logarithmic spiral galaxy in upper-left twilight sky
  // Uses source-over dust lanes + screen spiral arms so it never blows out into a solid white oval!
  const gx = w * 0.235;
  const gy = h * 0.205;
  const gRad = Math.min(w, h) * 0.148;
  const gTilt = 0.41;
  c.save();
  c.translate(gx, gy);
  c.rotate(-0.34);

  // 1. Soft velvety translucent outer galactic halo (source-over, never clipped)
  c.save();
  c.scale(1, gTilt);
  const gEnv = c.createRadialGradient(0, 0, gRad * 0.05, 0, 0, gRad * 1.24);
  gEnv.addColorStop(0, 'rgba(124, 108, 196, 0.28)');
  gEnv.addColorStop(0.38, 'rgba(66, 98, 184, 0.18)');
  gEnv.addColorStop(0.74, 'rgba(42, 40, 118, 0.08)');
  gEnv.addColorStop(1, 'rgba(12, 14, 48, 0)');
  c.fillStyle = gEnv;
  c.beginPath();
  c.arc(0, 0, gRad * 1.24, 0, TAU);
  c.fill();
  c.restore();

  // 2. Soft dark warm-indigo cosmic dust absorption lanes tracing the concave inner edges of both primary arms
  c.save();
  c.lineCap = 'round';
  for (let arm = 0; arm < 2; arm++) {
    const baseA = arm * Math.PI + 0.18;
    for (let s = 2; s < 34; s++) {
      const f0 = (s - 1) / 34;
      const f1 = s / 34;
      const ang0 = baseA + f0 * 3.1;
      const ang1 = baseA + f1 * 3.1;
      const r0 = gRad * (0.12 + Math.pow(f0, 1.04) * 0.78);
      const r1 = gRad * (0.12 + Math.pow(f1, 1.04) * 0.78);
      const dustA = Math.sin(f1 * Math.PI) * 0.24;
      c.strokeStyle = `rgba(12, 10, 32, ${dustA})`;
      c.lineWidth = Math.max(1.2, (1 - f1 * 0.52) * 5.6);
      c.beginPath();
      c.moveTo(Math.cos(ang0) * r0, Math.sin(ang0) * r0 * gTilt);
      c.lineTo(Math.cos(ang1) * r1, Math.sin(ang1) * r1 * gTilt);
      c.stroke();
    }
  }
  c.restore();

  // 3. Sweeping primary & secondary logarithmic spiral arms in screen blend (velvety translucent, never white-out)
  c.save();
  c.globalCompositeOperation = 'screen';
  c.lineCap = 'round';

  const armSpecs = [
    { offset: 0.24, turns: 3.45, rMax: 1.02, width: 12.5, alpha: 0.26, primary: true },
    { offset: Math.PI + 0.24, turns: 3.45, rMax: 1.02, width: 12.5, alpha: 0.26, primary: true },
    { offset: 1.25, turns: 2.55, rMax: 0.78, width: 7.4, alpha: 0.18, primary: false },
    { offset: Math.PI + 1.25, turns: 2.55, rMax: 0.78, width: 7.4, alpha: 0.18, primary: false },
  ];

  for (let aIdx = 0; aIdx < armSpecs.length; aIdx++) {
    const sp = armSpecs[aIdx];
    const pts = [];
    const steps = 42;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const ang = sp.offset + f * sp.turns;
      const rDist = gRad * (0.09 + Math.pow(f, 0.96) * sp.rMax);
      pts.push({
        x: Math.cos(ang) * rDist,
        y: Math.sin(ang) * rDist * gTilt,
        f,
      });
    }

    for (let s = 1; s < pts.length; s++) {
      const p0 = pts[s - 1];
      const p1 = pts[s];
      const f = p1.f;
      const env = Math.sin(Math.min(1, f * 1.05) * Math.PI) * 0.55 + (1 - f) * 0.45;
      const segA = sp.alpha * env;

      // Soft outer violet/cyan nebular arm envelope
      c.strokeStyle = f < 0.34
        ? `rgba(246, 198, 128, ${segA * 0.85})`
        : f < 0.70
          ? `rgba(104, 198, 255, ${segA})`
          : `rgba(156, 114, 248, ${segA * 0.88})`;
      c.lineWidth = Math.max(1.0, sp.width * (1 - f * 0.68));
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();

      // Delicate luminous stellar spine along primary spiral ridges
      if (sp.primary) {
        c.strokeStyle = f < 0.30
          ? `rgba(255, 226, 168, ${segA * 1.15})`
          : `rgba(176, 236, 255, ${segA * 1.05})`;
        c.lineWidth = Math.max(0.65, 2.2 * (1 - f * 0.65));
        c.beginPath();
        c.moveTo(p0.x, p0.y);
        c.lineTo(p1.x, p1.y);
        c.stroke();
      }
    }

    // Crisp OB blue-white star clusters & warm rose/gold H-II knots nestled along the spiral arms
    for (let s = 3; s < pts.length - 1; s += sp.primary ? 2 : 3) {
      const p = pts[s];
      const spread = (1 - p.f * 0.35) * 6.5;
      for (let d = 0; d < 2; d++) {
        const jx = (hash01(s * 17.3 + aIdx * 23 + d * 7) - 0.5) * spread * 2;
        const jy = (hash01(s * 31.7 + aIdx * 11 + d * 13) - 0.5) * spread * 0.9;
        const dotA = (1 - p.f * 0.58) * (0.28 + hash01(s * 5.9 + d) * 0.36);
        const knotCol = (s + d) % 5 === 0
          ? `rgba(246, 144, 196, ${dotA * 0.85})`
          : (s + d) % 3 === 0
            ? `rgba(255, 232, 178, ${dotA})`
            : `rgba(182, 234, 255, ${dotA})`;
        c.fillStyle = knotCol;
        c.beginPath();
        c.arc(p.x + jx, p.y + jy, 0.6 + hash01(s * 9.1 + d * 3) * 0.95, 0, TAU);
        c.fill();
      }
    }
  }

  // 4. Compact barred warm-gold galactic nucleus (soft translucent glow, never a white blob)
  c.save();
  c.rotate(0.20);
  const barG = c.createLinearGradient(-gRad * 0.24, 0, gRad * 0.24, 0);
  barG.addColorStop(0, 'rgba(244, 190, 114, 0)');
  barG.addColorStop(0.5, 'rgba(255, 224, 158, 0.44)');
  barG.addColorStop(1, 'rgba(244, 190, 114, 0)');
  c.strokeStyle = barG;
  c.lineWidth = 4.2;
  c.beginPath();
  c.moveTo(-gRad * 0.24, 0);
  c.lineTo(gRad * 0.24, 0);
  c.stroke();
  c.restore();

  c.save();
  c.scale(1, 0.52);
  const gCore = c.createRadialGradient(0, 0, 0, 0, 0, gRad * 0.26);
  gCore.addColorStop(0, 'rgba(255, 246, 214, 0.80)');
  gCore.addColorStop(0.32, 'rgba(255, 206, 128, 0.48)');
  gCore.addColorStop(0.68, 'rgba(156, 134, 234, 0.14)');
  gCore.addColorStop(1, 'rgba(92, 74, 186, 0)');
  c.fillStyle = gCore;
  c.beginPath();
  c.arc(0, 0, gRad * 0.26, 0, TAU);
  c.fill();
  c.restore();

  c.restore(); // end screen blend
  c.restore(); // end galaxy transform

  // Rich deterministic starfield with diffraction flares
  c.save();
  c.globalCompositeOperation = 'lighter';
  const starPalette = ['#ffffff', '#dceeff', '#b4e4ff', '#ffe6bc', '#d4c4ff', '#aefdf2'];
  for (let i = 0; i < 185; i++) {
    const sx = hash01(i * 11.3 + 1.2) * w;
    const sy = hash01(i * 19.7 + 4.8) * (h * 0.59);
    const bright = hash01(i * 31.1) > 0.9;
    const tw = 0.62 + 0.38 * Math.sin(t * (1.2 + hash01(i * 7.1) * 2.2) + i * 1.7);
    const sr = bright ? 1.8 + hash01(i * 5.3) * 1.3 : 0.65 + hash01(i * 3.9) * 1.15;
    c.globalAlpha = (bright ? 0.96 : 0.36 + hash01(i * 13.7) * 0.5) * tw;
    c.fillStyle = starPalette[i % starPalette.length];
    c.beginPath();
    c.arc(sx, sy, sr, 0, TAU);
    c.fill();

    if (bright) {
      const fl = sr * 5.2;
      c.strokeStyle = 'rgba(220, 245, 255, 0.66)';
      c.lineWidth = 0.85;
      c.beginPath();
      c.moveTo(sx - fl, sy);
      c.lineTo(sx + fl, sy);
      c.moveTo(sx, sy - fl);
      c.lineTo(sx, sy + fl);
      c.stroke();
    }
  }
  c.globalAlpha = 1;

  // Distant warm sun starlight flare positioned cleanly in far upper-right corner (separate from ship exhaust)
  const sunX = w * 0.908;
  const sunY = h * 0.108;
  const sunHalo = c.createRadialGradient(sunX, sunY, 1, sunX, sunY, 96);
  sunHalo.addColorStop(0, 'rgba(255, 252, 232, 0.94)');
  sunHalo.addColorStop(0.16, 'rgba(255, 218, 134, 0.64)');
  sunHalo.addColorStop(0.46, 'rgba(255, 156, 74, 0.22)');
  sunHalo.addColorStop(1, 'rgba(255, 120, 52, 0)');
  c.fillStyle = sunHalo;
  c.beginPath();
  c.arc(sunX, sunY, 96, 0, TAU);
  c.fill();

  // Crisp tapered solar diffraction spikes
  const spikeSpecs = [
    [sunX - 58, sunY, sunX + 58, sunY, 1.4, 'rgba(255, 242, 198, 0.78)'],
    [sunX, sunY - 46, sunX, sunY + 46, 1.4, 'rgba(255, 242, 198, 0.78)'],
    [sunX - 28, sunY - 28, sunX + 28, sunY + 28, 0.95, 'rgba(255, 206, 128, 0.44)'],
    [sunX - 28, sunY + 28, sunX + 28, sunY - 28, 0.95, 'rgba(255, 206, 128, 0.44)'],
  ];
  for (const [x0, y0, x1, y1, lw, col] of spikeSpecs) {
    const sg = c.createLinearGradient(x0, y0, x1, y1);
    sg.addColorStop(0, 'rgba(255, 230, 160, 0)');
    sg.addColorStop(0.5, col);
    sg.addColorStop(1, 'rgba(255, 230, 160, 0)');
    c.strokeStyle = sg;
    c.lineWidth = lw;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  }
  c.restore();

  // Sharp crescent icy moon on mid upper-left whose shadowed side blends naturally into the twilight sky
  const mx = w * 0.105;
  const my = h * 0.365;
  const mr = 25;
  c.save();
  c.translate(mx, my);
  c.rotate(-0.22);

  // Delicate lunar glow behind sunlit limb
  c.save();
  c.globalCompositeOperation = 'lighter';
  const mg = c.createRadialGradient(mr * 0.45, -mr * 0.1, mr * 0.25, mr * 0.2, 0, mr * 2.0);
  mg.addColorStop(0, 'rgba(176, 236, 255, 0.32)');
  mg.addColorStop(0.55, 'rgba(92, 168, 232, 0.10)');
  mg.addColorStop(1, 'rgba(54, 118, 192, 0)');
  c.fillStyle = mg;
  c.beginPath();
  c.arc(mr * 0.2, 0, mr * 2.0, 0, TAU);
  c.fill();
  c.restore();

  // Whisper-soft translucent earthshine on shadowed lunar hemisphere (blends smoothly into cosmic sky)
  const earthshine = c.createRadialGradient(mr * 0.2, 0, mr * 0.15, 0, 0, mr);
  earthshine.addColorStop(0, 'rgba(28, 58, 96, 0.28)');
  earthshine.addColorStop(0.75, 'rgba(12, 28, 56, 0.20)');
  earthshine.addColorStop(1, 'rgba(8, 18, 40, 0.08)');
  c.fillStyle = earthshine;
  c.beginPath();
  c.arc(0, 0, mr, 0, TAU);
  c.fill();

  // Pure sunlit icy crescent lune path (outer sunlit arc + smooth curved inner terminator)
  const traceCrescent = () => {
    c.beginPath();
    c.arc(0, 0, mr, -Math.PI * 0.52, Math.PI * 0.52, false);
    c.bezierCurveTo(mr * 0.34, mr * 0.62, mr * 0.34, -mr * 0.62, Math.cos(-Math.PI * 0.52) * mr, Math.sin(-Math.PI * 0.52) * mr);
    c.closePath();
  };

  c.save();
  traceCrescent();
  c.clip();

  const moonLit = c.createRadialGradient(mr * 0.72, -mr * 0.28, mr * 0.06, mr * 0.15, 0, mr * 1.12);
  moonLit.addColorStop(0, '#f8feff');
  moonLit.addColorStop(0.45, '#b6e6fc');
  moonLit.addColorStop(0.85, '#5b9ec8');
  moonLit.addColorStop(1, '#2d5c8e');
  c.fillStyle = moonLit;
  c.fillRect(-mr, -mr, mr * 2, mr * 2);

  // Subtle frost micro-craters exclusively inside the illuminated crescent
  c.fillStyle = 'rgba(54, 114, 166, 0.32)';
  c.beginPath();
  c.arc(mr * 0.66, -mr * 0.18, 2.8, 0, TAU);
  c.arc(mr * 0.52, -mr * 0.54, 1.9, 0, TAU);
  c.arc(mr * 0.58, mr * 0.34, 2.3, 0, TAU);
  c.fill();
  c.restore();

  // Crisp luminous outer sunlit rim stroke
  c.strokeStyle = 'rgba(232, 252, 255, 0.88)';
  c.lineWidth = 1.25;
  c.beginPath();
  c.arc(0, 0, mr, -Math.PI * 0.50, Math.PI * 0.50);
  c.stroke();
  c.restore();
}

/**
 * P1-4 Volumetric Variable-Opacity Aurora Curtain (3 overlapping sinuous ribbon layers, NOT uniform bars!).
 */
function renderVolumetricAurora(c, w, h, t) {
  c.save();
  c.globalCompositeOperation = 'lighter';

  const ribbons = [
    {
      yBase: h * 0.36,
      xStart: w * 0.02,
      xEnd: w * 0.96,
      amp1: 38,
      amp2: 18,
      freq1: 1.55,
      freq2: 3.3,
      phase: 0.4,
      minH: 72,
      maxH: 174,
      opacity: 0.74,
      tilt: -0.14,
      steps: 136,
    },
    {
      yBase: h * 0.30,
      xStart: w * 0.10,
      xEnd: w * 0.88,
      amp1: 32,
      amp2: 16,
      freq1: 1.9,
      freq2: 4.1,
      phase: 2.15,
      minH: 64,
      maxH: 150,
      opacity: 0.48,
      tilt: 0.11,
      steps: 122,
    },
    {
      yBase: h * 0.42,
      xStart: w * 0.04,
      xEnd: w * 0.78,
      amp1: 24,
      amp2: 12,
      freq1: 2.35,
      freq2: 5.0,
      phase: 4.1,
      minH: 48,
      maxH: 118,
      opacity: 0.44,
      tilt: -0.08,
      steps: 108,
    },
  ];

  for (let rIdx = 0; rIdx < ribbons.length; rIdx++) {
    const rb = ribbons[rIdx];
    const span = rb.xEnd - rb.xStart;
    const basePoints = [];

    for (let i = 0; i <= rb.steps; i++) {
      const u = i / rb.steps;
      const x = rb.xStart + u * span;
      const curveY =
        rb.yBase -
        Math.sin(u * Math.PI) * 52 +
        Math.sin(u * Math.PI * rb.freq1 + rb.phase + t * 0.35) * rb.amp1 +
        Math.cos(u * Math.PI * rb.freq2 - rb.phase + t * 0.55) * rb.amp2;

      // Smooth organic fold modulation (creates silky translucent aurora veils with bright folds & soft gaps)
      const edgeFade = Math.sin(u * Math.PI);
      const foldWave =
        0.30 +
        0.70 *
          Math.pow(
            0.5 +
              0.5 *
                Math.sin(u * 11.5 + rb.phase * 1.7 + t * 0.52) *
                Math.cos(u * 4.8 - rb.phase + t * 0.28),
            1.4,
          );
      const shimmer = 0.78 + 0.22 * Math.sin(u * 23.0 + rIdx * 2.1 + t * 1.4);
      // Gently part aurora intensity directly over the upper-left spiral galaxy so both shine clearly
      const galDx = (x - w * 0.235) / (w * 0.12);
      const galDy = (curveY - h * 0.205) / (h * 0.16);
      const galDistSq = galDx * galDx + galDy * galDy;
      const galaxyClear = 0.42 + 0.58 * Math.min(1, galDistSq * 0.65);
      const colAlpha = rb.opacity * edgeFade * foldWave * shimmer * galaxyClear * 0.70;
      const colHeight = (rb.minH + (rb.maxH - rb.minH) * (0.35 + 0.65 * foldWave)) * (0.72 + 0.28 * galaxyClear);
      const colWidth = (span / rb.steps) * (2.6 + 1.8 * foldWave);

      basePoints.push({ x, y: curveY, alpha: colAlpha });

      if (colAlpha < 0.025) continue;

      const topX = x + colHeight * rb.tilt;
      const topY = curveY - colHeight;

      const cg = c.createLinearGradient(x, curveY + 6, topX, topY);
      cg.addColorStop(0, `rgba(92, 255, 206, 0)`);
      cg.addColorStop(0.08, `rgba(88, 255, 202, ${Math.min(0.92, colAlpha * 1.05)})`);
      cg.addColorStop(0.32, `rgba(54, 224, 248, ${colAlpha * 0.66})`);
      cg.addColorStop(0.64, `rgba(148, 92, 255, ${colAlpha * 0.38})`);
      cg.addColorStop(0.86, `rgba(232, 92, 192, ${colAlpha * 0.16})`);
      cg.addColorStop(1, 'rgba(232, 92, 192, 0)');

      c.strokeStyle = cg;
      c.lineWidth = colWidth;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, curveY + 4);
      c.lineTo(topX, topY);
      c.stroke();
    }

    // Crisp luminous emerald-mint lower ionization filament tracing the curtain fold
    for (let i = 1; i < basePoints.length; i++) {
      const p0 = basePoints[i - 1];
      const p1 = basePoints[i];
      const a = Math.min(0.95, (p0.alpha + p1.alpha) * 0.68);
      if (a < 0.05) continue;
      c.strokeStyle = `rgba(144, 255, 224, ${a})`;
      c.lineWidth = 2.6 + a * 2.2;
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();
    }
  }

  c.restore();
}

/**
 * Shared horizon curve Y value for close-orbit planets.
 */
function horizonYAt(x, w, h) {
  const nx = (x - w * 0.5) / (w * 0.5);
  return h * 0.535 + nx * nx * h * 0.072;
}

/**
 * P1-4 Detailed Frost Planet Surface (「白露」): curved frosted limb, sculpted glacial ridges,
 * wind-swept snow ripples, intricate glowing ice crevasses, and 3 aurora-reflecting methane lakes.
 */
function renderFrostHorizonAndGround(c, w, h, t) {
  const cy = h * 0.535;
  const edgeY = h * 0.607;

  // Atmospheric cyan-mint scattering halo along curved planetary horizon
  c.save();
  c.globalCompositeOperation = 'lighter';
  const atmo = c.createLinearGradient(0, cy - 58, 0, edgeY + 34);
  atmo.addColorStop(0, 'rgba(64, 222, 245, 0)');
  atmo.addColorStop(0.55, 'rgba(84, 242, 232, 0.34)');
  atmo.addColorStop(0.84, 'rgba(144, 252, 248, 0.52)');
  atmo.addColorStop(1, 'rgba(64, 188, 236, 0)');
  c.fillStyle = atmo;
  c.beginPath();
  c.moveTo(0, edgeY + 26);
  c.quadraticCurveTo(w * 0.5, cy - 72, w, edgeY + 26);
  c.lineTo(w, edgeY + 60);
  c.lineTo(0, edgeY + 60);
  c.closePath();
  c.fill();
  c.restore();

  // Main curved frosted ice sheet base
  c.save();
  c.beginPath();
  c.moveTo(0, edgeY);
  c.quadraticCurveTo(w * 0.5, cy - 34, w, edgeY);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();

  const iceBase = c.createLinearGradient(0, cy - 16, 0, h);
  iceBase.addColorStop(0, '#9be4ff');
  iceBase.addColorStop(0.14, '#56a4d2');
  iceBase.addColorStop(0.42, '#24588c');
  iceBase.addColorStop(0.76, '#12335e');
  iceBase.addColorStop(1, '#091b38');
  c.fillStyle = iceBase;
  c.fill();
  c.clip();

  // Helper: chiseled crystalline glacial ridge range with vertex-aligned sunlit & shadowed ice facets
  const drawCrystallineGlacierRange = (peaks, bodyTop, bodyBottom, litCol, shadowCol, rimCol, rimW) => {
    const minY = Math.min(...peaks.map((p) => p[1])) * h;
    const maxY = Math.max(...peaks.map((p) => p[1])) * h + 115;
    const rg = c.createLinearGradient(0, minY, 0, maxY);
    rg.addColorStop(0, bodyTop);
    rg.addColorStop(1, bodyBottom);

    // Sculpted angular mountain silhouette
    c.fillStyle = rg;
    c.beginPath();
    c.moveTo(0, peaks[0][1] * h);
    for (let i = 1; i < peaks.length; i++) {
      c.lineTo(peaks[i][0] * w, peaks[i][1] * h);
    }
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();

    // Vertex-aligned crystalline sunlit (right/star-facing) & shaded (left) glacier cliff facets
    for (let i = 1; i < peaks.length - 1; i++) {
      const prev = peaks[i - 1];
      const curr = peaks[i];
      const next = peaks[i + 1];
      // Detect mountain peak crest (higher on screen = smaller Y than neighbors)
      if (curr[1] < prev[1] && curr[1] < next[1]) {
        const px = curr[0] * w;
        const py = curr[1] * h;
        const baseY = Math.max(prev[1], next[1]) * h + 28;
        const spineX = px - (next[0] - prev[0]) * w * 0.06;

        // Sunlit upper-right icy facet
        const litG = c.createLinearGradient(px, py, next[0] * w, baseY);
        litG.addColorStop(0, litCol);
        litG.addColorStop(1, 'rgba(92, 184, 228, 0)');
        c.fillStyle = litG;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(next[0] * w, next[1] * h);
        c.lineTo(spineX + (next[0] - curr[0]) * w * 0.52, baseY);
        c.lineTo(spineX, baseY);
        c.closePath();
        c.fill();

        // Deep glacial blue-indigo shadow facet on left flank
        const shG = c.createLinearGradient(px, py, prev[0] * w, baseY);
        shG.addColorStop(0, shadowCol);
        shG.addColorStop(1, 'rgba(8, 26, 56, 0)');
        c.fillStyle = shG;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(spineX, baseY);
        c.lineTo(prev[0] * w, prev[1] * h);
        c.closePath();
        c.fill();

        // Crisp glacial spine highlight catching starlight
        c.strokeStyle = 'rgba(216, 250, 255, 0.34)';
        c.lineWidth = 1.0;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(spineX, baseY * 0.96);
        c.stroke();
      }
    }

    // Crisp icy alpine rim highlight tracing the jagged ridge silhouette
    c.strokeStyle = rimCol;
    c.lineWidth = rimW;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, peaks[0][1] * h);
    for (let i = 1; i < peaks.length; i++) {
      c.lineTo(peaks[i][0] * w, peaks[i][1] * h);
    }
    c.stroke();
  };

  // Tier 1: Distant natural asymmetric crystalline alpine peaks along the curved planetary horizon
  drawCrystallineGlacierRange(
    [
      [0.0, 0.604], [0.04, 0.588], [0.072, 0.576], [0.118, 0.589], [0.155, 0.562], [0.188, 0.553],
      [0.232, 0.574], [0.276, 0.548], [0.308, 0.538], [0.362, 0.562], [0.415, 0.541], [0.448, 0.529],
      [0.506, 0.552], [0.562, 0.533], [0.594, 0.524], [0.658, 0.553], [0.715, 0.542], [0.748, 0.535],
      [0.806, 0.564], [0.858, 0.550], [0.890, 0.544], [0.946, 0.578], [1.0, 0.596],
    ],
    '#5ea6d4',
    '#1c4e82',
    'rgba(222, 252, 255, 0.32)',
    'rgba(14, 46, 86, 0.36)',
    'rgba(224, 252, 255, 0.66)',
    1.45,
  );

  // Atmospheric horizon frost mist veil separating distant glacial peaks from mid-ground cliffs
  c.save();
  const mistBand = c.createLinearGradient(0, h * 0.53, 0, h * 0.665);
  mistBand.addColorStop(0, 'rgba(160, 238, 255, 0)');
  mistBand.addColorStop(0.42, 'rgba(144, 234, 255, 0.22)');
  mistBand.addColorStop(0.74, 'rgba(84, 186, 232, 0.12)');
  mistBand.addColorStop(1, 'rgba(28, 86, 140, 0)');
  c.fillStyle = mistBand;
  c.fillRect(0, h * 0.53, w, h * 0.14);
  c.restore();

  // Tier 2: Mid-ground sculpted glacial cliff ridges with natural shoulder crags
  drawCrystallineGlacierRange(
    [
      [0.0, 0.648], [0.055, 0.620], [0.088, 0.602], [0.145, 0.628], [0.212, 0.604], [0.252, 0.588],
      [0.328, 0.625], [0.415, 0.616], [0.512, 0.598], [0.552, 0.584], [0.642, 0.621],
      [0.722, 0.596], [0.764, 0.580], [0.848, 0.614], [0.916, 0.602], [0.946, 0.595], [1.0, 0.630],
    ],
    '#3472a6',
    '#11325e',
    'rgba(204, 246, 255, 0.38)',
    'rgba(9, 28, 58, 0.44)',
    'rgba(196, 246, 255, 0.56)',
    1.3,
  );

  // Tier 3: Soft undulating snow-drift plain gently descending toward the foreground lakes
  c.save();
  const plainPts = [
    [0.0, 0.682], [0.14, 0.656], [0.29, 0.674], [0.48, 0.650],
    [0.67, 0.672], [0.84, 0.650], [1.0, 0.678],
  ];
  const pg = c.createLinearGradient(0, h * 0.64, 0, h);
  pg.addColorStop(0, '#22568a');
  pg.addColorStop(0.45, '#123664');
  pg.addColorStop(1, '#081834');
  c.fillStyle = pg;
  c.beginPath();
  c.moveTo(0, plainPts[0][1] * h);
  for (let i = 0; i < plainPts.length - 1; i++) {
    const x0 = plainPts[i][0] * w;
    const y0 = plainPts[i][1] * h;
    const x1 = plainPts[i + 1][0] * w;
    const y1 = plainPts[i + 1][1] * h;
    c.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
  }
  c.lineTo(w, plainPts[plainPts.length - 1][1] * h);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.fill();
  c.restore();

  // Windswept snow/ice drift contour ripples across the frost plains
  for (let row = 0; row < 15; row++) {
    const ry = h * (0.652 + row * 0.025);
    c.strokeStyle = row % 2 === 0 ? 'rgba(182, 242, 255, 0.15)' : 'rgba(10, 32, 68, 0.22)';
    c.lineWidth = 1.15 + row * 0.09;
    c.beginPath();
    for (let s = 0; s <= 28; s++) {
      const u = s / 28;
      const sx = u * w;
      const sy = ry + Math.sin(u * 8.4 + row * 1.35) * (3.2 + row * 0.45) + Math.cos(u * 17.5 - row) * 1.3;
      if (s === 0) c.moveTo(sx, sy);
      else c.lineTo(sx, sy);
    }
    c.stroke();
  }

  // Translucent frosty cyan-indigo glacial ice fissures with pale specular ice-lip highlights & delicate sub-branches
  const cracks = [
    { w: 1.8, pts: [[0.04, 0.716], [0.085, 0.740], [0.125, 0.752], [0.165, 0.786], [0.21, 0.836], [0.255, 0.874], [0.30, 0.930], [0.345, 0.988]] },
    { w: 1.05, pts: [[0.125, 0.752], [0.175, 0.766], [0.235, 0.784], [0.295, 0.822]] },
    { w: 0.85, pts: [[0.21, 0.836], [0.168, 0.876], [0.145, 0.920]] },
    { w: 1.85, pts: [[0.492, 0.764], [0.522, 0.795], [0.548, 0.822], [0.532, 0.864], [0.518, 0.908], [0.556, 0.954], [0.582, 0.992]] },
    { w: 1.15, pts: [[0.548, 0.822], [0.594, 0.846], [0.644, 0.872], [0.690, 0.924], [0.722, 0.974]] },
    { w: 0.85, pts: [[0.532, 0.864], [0.490, 0.902], [0.464, 0.946]] },
    { w: 1.55, pts: [[0.352, 0.816], [0.388, 0.848], [0.428, 0.874], [0.452, 0.922], [0.478, 0.980]] },
    { w: 1.0, pts: [[0.428, 0.874], [0.386, 0.914], [0.346, 0.954]] },
    { w: 1.6, pts: [[0.750, 0.716], [0.792, 0.750], [0.834, 0.776], [0.875, 0.816], [0.918, 0.856], [0.966, 0.922]] },
    { w: 1.05, pts: [[0.834, 0.776], [0.804, 0.828], [0.778, 0.878], [0.812, 0.950]] },
    { w: 0.95, pts: [[0.562, 0.658], [0.596, 0.682], [0.634, 0.708], [0.674, 0.735]] },
    { w: 0.95, pts: [[0.248, 0.665], [0.288, 0.682], [0.326, 0.704], [0.358, 0.728]] },
  ];

  const traceCrack = (pts, ox = 0, oy = 0) => {
    c.beginPath();
    pts.forEach(([fx, fy], idx) => {
      if (idx === 0) c.moveTo(w * fx + ox, h * fy + oy);
      else c.lineTo(w * fx + ox, h * fy + oy);
    });
  };

  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const cr of cracks) {
    // 1. Soft translucent frost depression halo
    c.strokeStyle = 'rgba(18, 62, 114, 0.34)';
    c.lineWidth = cr.w * 2.8;
    traceCrack(cr.pts, 0, 0.6);
    c.stroke();

    // 2. Translucent deep glacial indigo-teal fissure interior (never stark pitch black)
    c.strokeStyle = 'rgba(14, 48, 92, 0.56)';
    c.lineWidth = cr.w;
    traceCrack(cr.pts, 0, 0);
    c.stroke();

    // 3. Refracted sub-surface icy cyan fissure depth
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(72, 214, 250, 0.28)';
    c.lineWidth = Math.max(0.9, cr.w * 0.95);
    traceCrack(cr.pts, 0.5, 0.3);
    c.stroke();

    // 4. Crisp pale frosted ice-lip specular highlight on sunward edge
    c.strokeStyle = 'rgba(208, 250, 255, 0.58)';
    c.lineWidth = Math.max(0.75, cr.w * 0.58);
    traceCrack(cr.pts, 1.35, -1.05);
    c.stroke();
    c.restore();
  }

  // Three luminous liquid methane lakes nestled organically into frosted snow-drift basins (P1-4)
  const lakes = [
    { x: w * 0.41, y: h * 0.72, rx: 126, ry: 37, hero: true },
    { x: w * 0.19, y: h * 0.765, rx: 72, ry: 21, hero: false },
    { x: w * 0.695, y: h * 0.805, rx: 86, ry: 25, hero: false },
  ];

  for (const lk of lakes) {
    c.save();
    c.translate(lk.x, lk.y);

    // Organic soft frosted snow-drift bank blending lake shore seamlessly into frost terrain
    const driftG = c.createRadialGradient(lk.rx * 0.08, lk.ry * 0.15, lk.rx * 0.58, 0, 2, lk.rx * 1.48);
    driftG.addColorStop(0, 'rgba(164, 236, 255, 0.42)');
    driftG.addColorStop(0.42, 'rgba(92, 184, 228, 0.22)');
    driftG.addColorStop(0.78, 'rgba(26, 84, 140, 0.08)');
    driftG.addColorStop(1, 'rgba(14, 48, 92, 0)');
    c.fillStyle = driftG;
    c.beginPath();
    c.ellipse(0, 3, lk.rx * 1.48, lk.ry * 1.72, 0, 0, TAU);
    c.fill();

    // Sculpted frosted ice-rim shelf with sunlit upper-right highlight
    const shelfG = c.createLinearGradient(lk.rx, -lk.ry, -lk.rx, lk.ry);
    shelfG.addColorStop(0, 'rgba(204, 248, 255, 0.52)');
    shelfG.addColorStop(0.55, 'rgba(104, 198, 236, 0.30)');
    shelfG.addColorStop(1, 'rgba(24, 72, 124, 0.24)');
    c.fillStyle = shelfG;
    c.beginPath();
    c.ellipse(0, 1.5, lk.rx * 1.12, lk.ry * 1.20, 0, 0, TAU);
    c.fill();

    // Soft translucent shoreline ice lip depression
    c.fillStyle = 'rgba(10, 42, 78, 0.86)';
    c.beginPath();
    c.ellipse(0, 0, lk.rx * 1.03, lk.ry * 1.06, 0, 0, TAU);
    c.fill();

    // Liquid methane mirror fill with translucent layered depth
    const lg = c.createRadialGradient(-lk.rx * 0.12, -lk.ry * 0.14, lk.ry * 0.1, 0, 0, lk.rx);
    lg.addColorStop(0, '#5ef8e6');
    lg.addColorStop(0.38, '#1fa6c9');
    lg.addColorStop(0.76, '#0d4e7d');
    lg.addColorStop(1, '#072748');
    c.fillStyle = lg;
    c.beginPath();
    c.ellipse(0, 0, lk.rx, lk.ry, 0, 0, TAU);
    c.fill();

    // Clip inside lake for shimmering reflected aurora ribbons & depth rings
    c.save();
    c.beginPath();
    c.ellipse(0, 0, lk.rx, lk.ry, 0, 0, TAU);
    c.clip();

    c.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 3; r++) {
      const shimmerShift = Math.sin(t * 1.9 + r * 2.2) * 8;
      const ry = (r - 1) * lk.ry * 0.44;
      const ag = c.createLinearGradient(-lk.rx, ry, lk.rx, ry);
      ag.addColorStop(0, 'rgba(72, 255, 212, 0)');
      ag.addColorStop(0.32, r === 1 ? 'rgba(92, 255, 214, 0.56)' : 'rgba(138, 118, 255, 0.36)');
      ag.addColorStop(0.68, r === 1 ? 'rgba(74, 232, 255, 0.48)' : 'rgba(84, 255, 212, 0.32)');
      ag.addColorStop(1, 'rgba(138, 118, 255, 0)');
      c.strokeStyle = ag;
      c.lineWidth = lk.hero ? 7.5 : 4.5;
      c.beginPath();
      c.moveTo(-lk.rx * 0.9, ry);
      c.quadraticCurveTo(shimmerShift, ry + 5, lk.rx * 0.9, ry - 2);
      c.stroke();
    }

    // Subtle concentric depth contours
    c.strokeStyle = 'rgba(182, 255, 248, 0.32)';
    c.lineWidth = 1.0;
    c.beginPath();
    c.ellipse(0, 0, lk.rx * 0.72, lk.ry * 0.68, 0, 0, TAU);
    c.stroke();
    c.restore();

    // Crisp bright ice shoreline specular edge
    c.strokeStyle = 'rgba(218, 255, 252, 0.76)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(0, 0, lk.rx, lk.ry, 0, 0, TAU);
    c.stroke();

    // Delicate cryogenic mist halo above lake surface
    c.save();
    c.globalCompositeOperation = 'lighter';
    const mist = c.createRadialGradient(0, -lk.ry * 0.2, lk.ry * 0.2, 0, -lk.ry * 0.2, lk.rx * 1.25);
    mist.addColorStop(0, 'rgba(116, 255, 242, 0.26)');
    mist.addColorStop(0.6, 'rgba(72, 214, 248, 0.10)');
    mist.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = mist;
    c.beginPath();
    c.ellipse(0, -lk.ry * 0.2, lk.rx * 1.25, lk.ry * 1.55, 0, 0, TAU);
    c.fill();
    c.restore();

    c.restore();
  }

  c.restore();

  // Luminous atmospheric horizon rim filament
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = 'rgba(164, 250, 255, 0.78)';
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(0, edgeY);
  c.quadraticCurveTo(w * 0.5, cy - 34, w, edgeY);
  c.stroke();
  c.restore();
}

/**
 * Matching rich close-orbit surface/orbital vistas for all other planets & celestial targets.
 */
function renderBiomeVista(c, w, h, body, t) {
  const kind = body?.kind || 'frost';
  const cy = h * 0.535;
  const edgeY = h * 0.607;

  if (kind === 'frost') {
    renderVolumetricAurora(c, w, h, t);
    renderFrostHorizonAndGround(c, w, h, t);
    return {
      targetX: w * 0.41,
      targetY: h * 0.72,
      callout1: { x: w * 0.42, y: h * 0.145, tx: w * 0.40, ty: h * 0.24, text: '极光磁暴层 · 离子峰值', color: '#6ef8df' },
      callout2: { x: w * 0.14, y: h * 0.642, tx: w * 0.305, ty: h * 0.698, text: '液态甲烷湖 · -182°C', color: '#7eefff' },
    };
  }

  if (kind === 'ringed_giant') {
    // Sweeping crystalline planetary ring arch soaring diagonally across the sky
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = i % 2 === 0 ? `rgba(148, 246, 238, ${0.34 - i * 0.025})` : `rgba(246, 220, 162, ${0.28 - i * 0.02})`;
      c.lineWidth = 9 - i * 0.6;
      c.beginPath();
      c.ellipse(w * 0.45, h * 1.04, w * (0.76 + i * 0.032), h * (0.72 + i * 0.024), -0.22, Math.PI * 1.05, Math.PI * 1.92);
      c.stroke();
    }
    c.restore();

    // Emerald gas giant cloud deck horizon & swirling storm vortex
    c.save();
    c.beginPath();
    c.moveTo(0, edgeY);
    c.quadraticCurveTo(w * 0.5, cy - 34, w, edgeY);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    const gg = c.createLinearGradient(0, cy - 16, 0, h);
    gg.addColorStop(0, '#7ff6e4');
    gg.addColorStop(0.24, '#2fa89c');
    gg.addColorStop(0.62, '#165b6e');
    gg.addColorStop(1, '#082738');
    c.fillStyle = gg;
    c.fill();
    c.clip();

    for (let i = 0; i < 8; i++) {
      const y0 = h * (0.58 + i * 0.055);
      c.strokeStyle = i % 2 ? 'rgba(182, 255, 242, 0.24)' : 'rgba(246, 214, 146, 0.18)';
      c.lineWidth = 14 + (i % 3) * 6;
      c.beginPath();
      c.moveTo(0, y0);
      c.bezierCurveTo(w * 0.3, y0 - 22, w * 0.7, y0 + 22, w, y0 - 8);
      c.stroke();
    }

    // Swirling storm eye
    const ex = w * 0.42;
    const ey = h * 0.74;
    const eg = c.createRadialGradient(ex, ey, 6, ex, ey, 132);
    eg.addColorStop(0, '#eafff8');
    eg.addColorStop(0.35, 'rgba(72, 245, 206, 0.72)');
    eg.addColorStop(1, 'rgba(20, 102, 114, 0)');
    c.fillStyle = eg;
    c.beginPath();
    c.ellipse(ex, ey, 132, 46, -0.08, 0, TAU);
    c.fill();
    c.restore();

    return {
      targetX: w * 0.42,
      targetY: h * 0.74,
      callout1: { x: w * 0.41, y: h * 0.16, tx: w * 0.38, ty: h * 0.25, text: '三重冰晶光环带', color: '#8ef8ec' },
      callout2: { x: w * 0.56, y: h * 0.69, tx: w * 0.48, ty: h * 0.73, text: '千年翡翠风暴眼', color: '#ffd988' },
    };
  }

  if (kind === 'dune') {
    c.save();
    c.beginPath();
    c.moveTo(0, edgeY);
    c.quadraticCurveTo(w * 0.5, cy - 32, w, edgeY);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    const dg = c.createLinearGradient(0, cy - 12, 0, h);
    dg.addColorStop(0, '#ffd496');
    dg.addColorStop(0.22, '#db7d44');
    dg.addColorStop(0.62, '#8b3a1d');
    dg.addColorStop(1, '#3b150d');
    c.fillStyle = dg;
    c.fill();
    c.clip();

    // Sculpted sandstone mesas & sweeping dune ridges
    for (let r = 0; r < 6; r++) {
      const baseY = h * (0.59 + r * 0.068);
      c.fillStyle = r % 2 === 0 ? 'rgba(255, 206, 138, 0.22)' : 'rgba(64, 22, 12, 0.42)';
      c.beginPath();
      c.moveTo(0, baseY);
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        c.lineTo(u * w, baseY + Math.sin(u * 7.5 + r * 1.9) * (16 + r * 2));
      }
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.closePath();
      c.fill();
    }
    c.restore();

    return {
      targetX: w * 0.42,
      targetY: h * 0.73,
      callout1: { x: w * 0.43, y: h * 0.16, tx: w * 0.42, ty: h * 0.28, text: '高空赤铁尘暴带', color: '#ffc982' },
      callout2: { x: w * 0.55, y: h * 0.68, tx: w * 0.47, ty: h * 0.72, text: '风蚀高纯赤铁矿脉', color: '#ffd98c' },
    };
  }

  if (kind === 'lava') {
    c.save();
    c.beginPath();
    c.moveTo(0, edgeY);
    c.quadraticCurveTo(w * 0.5, cy - 32, w, edgeY);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    const lv = c.createLinearGradient(0, cy - 12, 0, h);
    lv.addColorStop(0, '#6a3834');
    lv.addColorStop(0.28, '#381e24');
    lv.addColorStop(0.7, '#1d1016');
    lv.addColorStop(1, '#0e070c');
    c.fillStyle = lv;
    c.fill();
    c.clip();

    // Glowing branching magma rivers & caldera
    c.globalCompositeOperation = 'lighter';
    const pulse = 0.78 + 0.22 * Math.sin(t * 2.8);
    c.strokeStyle = `rgba(255, 96, 30, ${0.88 * pulse})`;
    c.lineWidth = 10;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(w * 0.12, h * 0.64);
    c.quadraticCurveTo(w * 0.34, h * 0.72, w * 0.42, h * 0.73);
    c.quadraticCurveTo(w * 0.60, h * 0.76, w * 0.84, h * 0.88);
    c.moveTo(w * 0.42, h * 0.73);
    c.quadraticCurveTo(w * 0.34, h * 0.85, w * 0.25, h * 0.98);
    c.stroke();

    c.strokeStyle = `rgba(255, 234, 134, ${0.95 * pulse})`;
    c.lineWidth = 3.2;
    c.stroke();

    const cg = c.createRadialGradient(w * 0.42, h * 0.73, 4, w * 0.42, h * 0.73, 118);
    cg.addColorStop(0, 'rgba(255, 248, 182, 0.92)');
    cg.addColorStop(0.4, 'rgba(255, 112, 34, 0.52)');
    cg.addColorStop(1, 'rgba(255, 52, 16, 0)');
    c.fillStyle = cg;
    c.beginPath();
    c.ellipse(w * 0.42, h * 0.73, 118, 36, 0, 0, TAU);
    c.fill();
    c.restore();

    return {
      targetX: w * 0.42,
      targetY: h * 0.73,
      callout1: { x: w * 0.43, y: h * 0.16, tx: w * 0.42, ty: h * 0.28, text: '高热火山灰云层', color: '#ff9c66' },
      callout2: { x: w * 0.55, y: h * 0.68, tx: w * 0.47, ty: h * 0.72, text: '黑曜石熔岩裂谷', color: '#ffd166' },
    };
  }

  // Ocean, Station, Asteroid Belt, Pulsar, Beacon close-orbit panorama
  c.save();
  c.beginPath();
  c.moveTo(0, edgeY);
  c.quadraticCurveTo(w * 0.5, cy - 32, w, edgeY);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  const og = c.createLinearGradient(0, cy - 12, 0, h);
  og.addColorStop(0, kind === 'ocean' ? '#60d6ff' : '#5698c4');
  og.addColorStop(0.35, kind === 'ocean' ? '#1c63b4' : '#1c3b62');
  og.addColorStop(1, '#071834');
  c.fillStyle = og;
  c.fill();
  c.clip();

  // Bioluminescent islands / orbital surface texture
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const ix = w * (0.16 + i * 0.14);
    const iy = h * (0.67 + (i % 3) * 0.065);
    const ig = c.createRadialGradient(ix, iy, 2, ix, iy, 68);
    ig.addColorStop(0, 'rgba(92, 255, 224, 0.56)');
    ig.addColorStop(1, 'rgba(42, 200, 232, 0)');
    c.fillStyle = ig;
    c.beginPath();
    c.ellipse(ix, iy, 68, 20, 0, 0, TAU);
    c.fill();
  }
  c.restore();

  return {
    targetX: w * 0.42,
    targetY: h * 0.72,
    callout1: { x: w * 0.42, y: h * 0.16, tx: w * 0.41, ty: h * 0.28, text: `${body?.name || '近轨'} · 高空大气层`, color: '#78f5ea' },
    callout2: { x: w * 0.55, y: h * 0.675, tx: w * 0.47, ty: h * 0.71, text: body?.trait || '地表特征锁定', color: '#8ae8ff' },
  };
}

/**
 * Sleek tapered cyan-sapphire plasma exhaust wake fading cleanly within ~168px behind the hero ship
 * with trailing luminous plasma sparks so it never merges visually into the upper-right starlight flare (P0-1).
 */
function renderHeroExhaustWake(c, sx, sy, angle, t) {
  const bx = -Math.cos(angle);
  const by = -Math.sin(angle);
  const perpX = -by;
  const perpY = bx;

  // Dual nozzle exit points behind the huge 2.95x hero ship, dissolving cleanly by ~168px
  const n0x = sx + bx * 52;
  const n0y = sy + by * 52;
  const tailX = sx + bx * 168 + perpX * 18;
  const tailY = sy + by * 168 + perpY * 18;
  const ctrlX = sx + bx * 108 + perpX * 4;
  const ctrlY = sy + by * 108 + perpY * 4;

  const pt = (f) => {
    const inv = 1 - f;
    return {
      x: inv * inv * n0x + 2 * inv * f * ctrlX + f * f * tailX,
      y: inv * inv * n0y + 2 * inv * f * ctrlY + f * f * tailY,
    };
  };

  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';

  // Sleek segmented twin plasma plumes that taper smoothly to transparent without blowing out to a thick white bar
  const segs = 18;
  for (let i = 0; i < segs; i++) {
    const f0 = i / segs;
    const f1 = (i + 1) / segs;
    const p0 = pt(f0);
    const p1 = pt(f1);
    const fade = Math.pow(1 - f0, 1.72);

    // Subtle translucent sapphire outer ionization haze
    c.strokeStyle = `rgba(54, 198, 255, ${0.24 * fade})`;
    c.lineWidth = Math.max(1.2, 24 * (1 - f0 * 0.84));
    c.beginPath();
    c.moveTo(p0.x, p0.y);
    c.lineTo(p1.x, p1.y);
    c.stroke();

    // Twin tapered cyan-to-amber-gold ion core streams
    for (const side of [-1, 1]) {
      const lat0 = side * (17.5 * (1 - f0 * 0.42));
      const lat1 = side * (17.5 * (1 - f1 * 0.42));
      c.strokeStyle = f0 < 0.25
        ? `rgba(176, 252, 255, ${0.72 * fade})`
        : f0 < 0.62
          ? `rgba(74, 218, 255, ${0.58 * fade})`
          : `rgba(255, 204, 108, ${0.42 * fade})`;
      c.lineWidth = Math.max(0.9, 6.2 * (1 - f0 * 0.85));
      c.beginPath();
      c.moveTo(p0.x + perpX * lat0, p0.y + perpY * lat0);
      c.lineTo(p1.x + perpX * lat1, p1.y + perpY * lat1);
      c.stroke();
    }
  }

  // Sparkling fading cyan & gold plasma particles trailing delicately out of the tapered wake
  for (let i = 0; i < 28; i++) {
    const f = ((i / 28) + (t * 0.22)) % 1;
    const base = pt(f);
    const jitter = Math.sin(i * 3.7 + t * 2.1) * (10 + f * 22);
    const px = base.x + perpX * jitter;
    const py = base.y + perpY * jitter;
    const sz = (1 - f * 0.72) * (1.4 + (i % 3) * 0.85);
    const alpha = Math.pow(1 - f, 1.45) * 0.84;

    const haloR = sz * 2.8;
    const hg = c.createRadialGradient(px, py, 0, px, py, haloR);
    hg.addColorStop(0, i % 3 === 0 ? `rgba(255, 232, 148, ${alpha})` : `rgba(164, 250, 255, ${alpha})`);
    hg.addColorStop(0.45, i % 3 === 0 ? `rgba(255, 178, 72, ${alpha * 0.45})` : `rgba(56, 188, 255, ${alpha * 0.45})`);
    hg.addColorStop(1, 'rgba(32, 120, 255, 0)');
    c.fillStyle = hg;
    c.beginPath();
    c.arc(px, py, haloR, 0, TAU);
    c.fill();
  }
  c.restore();
}

/**
 * P0-1 & P1-4 Volumetric Glowing Scan Beam with 4 descending scan-pulse rings, 28 glowing particles,
 * and holographic topographic grid + laser scanline projected onto the hero methane lake.
 */
function renderVolumetricScanBeam(c, w, sx, sy, angle, gx, gy, sweep, progress, t) {
  const bx0 = sx + Math.cos(angle) * 60;
  const by0 = sy + Math.sin(angle) * 60;
  const coneHalfW = 116;

  c.save();
  c.globalCompositeOperation = 'lighter';

  // Wide volumetric beam gradient
  const beamGrad = c.createLinearGradient(bx0, by0, gx, gy);
  beamGrad.addColorStop(0, 'rgba(196, 255, 250, 0.72)');
  beamGrad.addColorStop(0.24, 'rgba(72, 245, 224, 0.44)');
  beamGrad.addColorStop(0.76, 'rgba(48, 226, 214, 0.24)');
  beamGrad.addColorStop(1, 'rgba(76, 255, 214, 0.42)');

  c.fillStyle = beamGrad;
  c.beginPath();
  c.moveTo(bx0, by0);
  c.lineTo(gx - coneHalfW, gy + 8);
  c.lineTo(gx + coneHalfW, gy + 8);
  c.closePath();
  c.fill();

  // Inner concentrated spectral core beam
  const innerGrad = c.createLinearGradient(bx0, by0, gx, gy);
  innerGrad.addColorStop(0, 'rgba(240, 255, 255, 0.85)');
  innerGrad.addColorStop(0.55, 'rgba(92, 252, 232, 0.28)');
  innerGrad.addColorStop(1, 'rgba(92, 255, 224, 0.14)');
  c.fillStyle = innerGrad;
  c.beginPath();
  c.moveTo(bx0, by0);
  c.lineTo(gx - coneHalfW * 0.46, gy + 6);
  c.lineTo(gx + coneHalfW * 0.46, gy + 6);
  c.closePath();
  c.fill();

  // Crisp bright outer laser boundary rails
  c.strokeStyle = 'rgba(138, 255, 244, 0.82)';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(bx0, by0);
  c.lineTo(gx - coneHalfW, gy + 8);
  c.moveTo(bx0, by0);
  c.lineTo(gx + coneHalfW, gy + 8);
  c.stroke();

  // 4 traveling elliptical scan-pulse rings descending down the volumetric cone
  for (let r = 0; r < 4; r++) {
    const f = ((sweep + r * 0.25) % 1);
    const rx = bx0 + (gx - bx0) * f;
    const ry = by0 + (gy - by0) * f;
    const half = 8 + (coneHalfW - 8) * f;
    const alpha = Math.sin(f * Math.PI) * 0.78;
    c.strokeStyle = `rgba(144, 255, 238, ${alpha})`;
    c.lineWidth = 1.8 + f * 1.1;
    c.beginPath();
    c.ellipse(rx, ry, half, half * 0.28, 0, 0, TAU);
    c.stroke();
  }

  // 28 glowing floating scan particles sparkling within the light cone
  for (let i = 0; i < 28; i++) {
    const f = ((hash01(i * 17.3 + 2.1) + t * 0.11) % 0.92) + 0.06;
    const lat = (hash01(i * 29.9 + 5.7) * 2 - 1) * 0.88;
    const cx = bx0 + (gx - bx0) * f;
    const cy = by0 + (gy - by0) * f;
    const half = 6 + (coneHalfW - 6) * f;
    const px = cx + lat * half + Math.sin(t * 2.4 + i) * 3;
    const py = cy + Math.cos(t * 1.9 + i * 1.3) * 3;
    const tw = 0.55 + 0.45 * Math.sin(t * 3.8 + i * 2.1);
    const pr = 1.3 + (i % 3) * 0.95;

    c.globalAlpha = tw * 0.92;
    c.fillStyle = i % 4 === 0 ? '#fff2b0' : i % 2 === 0 ? '#ffffff' : '#6cfce6';
    c.beginPath();
    c.arc(px, py, pr, 0, TAU);
    c.fill();

    // Soft halo around brighter scan motes
    if (i % 3 === 0) {
      const hg = c.createRadialGradient(px, py, 0, px, py, pr * 4.2);
      hg.addColorStop(0, 'rgba(128, 255, 240, 0.55)');
      hg.addColorStop(1, 'rgba(72, 240, 224, 0)');
      c.fillStyle = hg;
      c.beginPath();
      c.arc(px, py, pr * 4.2, 0, TAU);
      c.fill();
    }
  }
  c.globalAlpha = 1;

  // Holographic topographic grid + smooth elliptical sonar pulse contour projected over the target lake
  // (No harsh vertical bar artifact — follows the true elliptical perspective plane of the lake)
  c.save();
  c.translate(gx, gy);
  c.strokeStyle = 'rgba(116, 255, 236, 0.56)';
  c.lineWidth = 1.15;
  for (const scale of [1.0, 0.72, 0.44]) {
    c.beginPath();
    c.ellipse(0, 0, coneHalfW * scale, 34 * scale, 0, 0, TAU);
    c.stroke();
  }

  // Delicate perspective crosshair ticks
  c.strokeStyle = 'rgba(124, 255, 236, 0.34)';
  c.lineWidth = 1.0;
  c.beginPath();
  c.moveTo(-coneHalfW * 0.96, 0);
  c.lineTo(coneHalfW * 0.96, 0);
  c.moveTo(0, -32);
  c.lineTo(0, 32);
  c.stroke();

  // Animated expanding elliptical sonar-sweep ring with soft radial glow (replaces vertical white bar)
  const pulseF = ((sweep * 1.15) % 1);
  const pulseAlpha = Math.sin(pulseF * Math.PI) * 0.84;
  c.strokeStyle = `rgba(186, 255, 248, ${pulseAlpha})`;
  c.lineWidth = 2.0;
  c.beginPath();
  c.ellipse(0, 0, coneHalfW * (0.18 + pulseF * 0.80), 34 * (0.18 + pulseF * 0.80), 0, 0, TAU);
  c.stroke();

  // Soft curved horizontal radar sweep shimmer ribbon across perspective ellipse
  const sweepY = Math.sin(sweep * TAU) * 20;
  const maxHalfX = Math.sqrt(Math.max(0.08, 1 - (sweepY / 34) ** 2)) * coneHalfW * 0.94;
  const sweepG = c.createLinearGradient(-maxHalfX, sweepY, maxHalfX, sweepY);
  sweepG.addColorStop(0, 'rgba(128, 255, 242, 0)');
  sweepG.addColorStop(0.25, 'rgba(148, 255, 244, 0.62)');
  sweepG.addColorStop(0.5, 'rgba(228, 255, 252, 0.85)');
  sweepG.addColorStop(0.75, 'rgba(148, 255, 244, 0.62)');
  sweepG.addColorStop(1, 'rgba(128, 255, 242, 0)');
  c.strokeStyle = sweepG;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-maxHalfX, sweepY);
  c.lineTo(maxHalfX, sweepY);
  c.stroke();

  // Crisp glowing emitter glow at ship sensor nozzle
  c.restore();
  const emitG = c.createRadialGradient(bx0, by0, 1, bx0, by0, 26);
  emitG.addColorStop(0, '#ffffff');
  emitG.addColorStop(0.4, 'rgba(92, 255, 236, 0.85)');
  emitG.addColorStop(1, 'rgba(64, 224, 236, 0)');
  c.fillStyle = emitG;
  c.beginPath();
  c.arc(bx0, by0, 26, 0, TAU);
  c.fill();

  c.restore();

  // Clean untruncated telemetry pill beside the scanned lake with generous padding & clear spacing
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const pillText = pct >= 100
    ? '深度扫描 100% · 光谱建档完成'
    : `深度扫描 ${pct}% · 光谱校准中`;
  c.save();
  c.font = '600 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const tw = c.measureText(pillText).width;
  const pw = tw + 32;
  const ph = 30;
  const px = Math.min(w - pw - 196, gx + 132);
  const py = gy + 12;

  drawRoundedPill(c, px, py, pw, ph, 8);
  c.fillStyle = 'rgba(7, 22, 42, 0.82)';
  c.fill();
  c.strokeStyle = 'rgba(94, 248, 230, 0.74)';
  c.lineWidth = 1.25;
  c.stroke();

  // Glowing status dot
  c.fillStyle = '#5efce4';
  c.beginPath();
  c.arc(px + 13, py + ph * 0.5, 3.6, 0, TAU);
  c.fill();

  c.fillStyle = '#dffef9';
  c.textBaseline = 'middle';
  c.fillText(pillText, px + 23, py + ph * 0.5 + 0.5);
  c.restore();
}

function renderFloatingCallout(c, callout) {
  if (!callout) return;
  c.save();
  c.font = '600 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const tw = c.measureText(callout.text).width;
  const pw = tw + 20;
  const ph = 24;
  const px = callout.x;
  const py = callout.y;

  // Delicate leader line connecting cleanly from the nearest edge of the pill to the feature point
  const anchorX = callout.tx > px + pw * 0.5 ? px + pw - 6 : px + 8;
  c.strokeStyle = 'rgba(134, 244, 255, 0.55)';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(callout.tx, callout.ty);
  c.lineTo(anchorX, py + ph * 0.5);
  c.stroke();

  c.fillStyle = callout.color || '#78f5ea';
  c.beginPath();
  c.arc(callout.tx, callout.ty, 3.0, 0, TAU);
  c.fill();

  drawRoundedPill(c, px, py, pw, ph, 7);
  c.fillStyle = 'rgba(8, 20, 40, 0.72)';
  c.fill();
  c.strokeStyle = 'rgba(126, 234, 255, 0.45)';
  c.lineWidth = 1.0;
  c.stroke();

  c.fillStyle = callout.color || '#d8faff';
  c.textBaseline = 'middle';
  c.fillText(callout.text, px + 10, py + ph * 0.5 + 0.5);
  c.restore();
}

/**
 * Compact semi-transparent close-orbit info badge at top-left (leaving nebula & spiral galaxy visible).
 */
function renderCloseupInfoBadge(c, body, cu) {
  const x = 16;
  const y = 50;
  const w = 248;
  const h = 54;

  c.save();
  drawRoundedPill(c, x, y, w, h, 10);
  c.fillStyle = 'rgba(7, 17, 34, 0.64)';
  c.fill();
  c.strokeStyle = 'rgba(104, 232, 248, 0.46)';
  c.lineWidth = 1.15;
  c.stroke();

  c.fillStyle = '#70f8ea';
  c.font = '700 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  c.textBaseline = 'top';
  c.fillText(`近轨特写 · ${body?.name || '白露'}`, x + 12, y + 10);

  c.fillStyle = '#b9d6ef';
  c.font = '500 11px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  c.fillText(`${body?.subtitle || '霜原行星'} · 轨高 ${cu?.altitudeKm || 42} km · [V] 返回`, x + 12, y + 31);
  c.restore();
}

export function renderCloseupScene(c, w, h, st, helpers = {}) {
  const cu = st?.closeup;
  const body = cu?.body || st?.selectedTarget;
  const t = st?.time || 0;
  const op = cu?.orbitPhase || 0.6;
  const kind = body?.kind || 'frost';

  // 1. Rich cosmic sky (nebulae, tilted spiral galaxy, crescent moon, stars, upper-right solar flare)
  renderCloseupSky(c, w, h, kind, t);

  // 2. Biome aurora/sky phenomena + sculpted planetary horizon, ridges, cracks & lakes
  const vista = renderBiomeVista(c, w, h, body, t);

  // 3. Hero ship positioned BIG, centre-right, angled down-left directly toward the hero lake (P0-1)
  const sx = w * 0.615 + Math.sin(op * 0.9) * 10;
  const sy = h * 0.35 + Math.cos(op * 1.1) * 5;
  const shipAngle = 2.46;

  // Thick sweeping cyan-gold exhaust ribbon entering from upper-right
  renderHeroExhaustWake(c, sx, sy, shipAngle, t);

  // Volumetric glowing scan beam + particles + holographic lake projection
  const activeScanProg = st?.survey?.activeScan?.target?.id === body?.id
    ? st.survey.activeScan.progress
    : (body?.scanProgress || (body?.scanned ? 1 : 0.86));
  renderVolumetricScanBeam(c, w, sx, sy, shipAngle, vista.targetX, vista.targetY, cu?.scanSweep || 0.68, activeScanProg, t);

  // Render hero survey ship at dramatic crisp scale 2.95x
  if (typeof helpers.renderSurveyShip === 'function') {
    const heroProxyShip = {
      ...(st?.ship || {}),
      x: sx,
      y: sy,
      angle: shipAngle,
      bankAngle: -0.34,
      thrusting: true,
      thrustPower: 0.98,
      heatLevel: 0,
      trail: [],
    };
    helpers.renderSurveyShip(c, heroProxyShip, t, 2.95);
  }

  // 4. Clean non-overlapping floating feature callouts & compact close-orbit badge
  renderFloatingCallout(c, vista.callout1);
  renderFloatingCallout(c, vista.callout2);
  renderCloseupInfoBadge(c, body, cu);

  // 5. Tactical Radar at bottom-right (unless hidden by full-width panel)
  if (!st?.hideRadar && typeof helpers.renderTacticalRadar === 'function') {
    helpers.renderTacticalRadar(c, w, h, st);
  }
}
