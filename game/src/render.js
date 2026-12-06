// Main map renderer for 《星尘远航 · Stardust Voyage》 v3: backdrop nebulae/galaxies, hero ship, hazards, danger vignette, victory beams, and tactical radar.
import { renderCelestialBody, renderFacetedBoulder } from './planets.js';
import { renderParticles } from './particles.js';
import { renderCloseupScene } from './closeup.js';

const TAU = Math.PI * 2;
const FONT_UI = '"PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';

function wrapCoord(value, span) {
  const half = span * 0.5;
  let v = ((value + half) % span + span) % span - half;
  return v;
}

function drawRoundedRect(c, x, y, w, h, r) {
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

function drawWorldPill(c, x, y, text, borderColor, textColor, bg = 'rgba(7, 17, 34, 0.78)', fontSize = 11.5) {
  c.save();
  c.font = `600 ${fontSize}px ${FONT_UI}`;
  const tw = c.measureText(text).width;
  const pw = tw + 16;
  const ph = fontSize + 10;
  drawRoundedRect(c, x - pw * 0.5, y - ph * 0.5, pw, ph, 6);
  c.fillStyle = bg;
  c.fill();
  c.strokeStyle = borderColor;
  c.lineWidth = 1.05;
  c.stroke();
  c.fillStyle = textColor;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + 0.5);
  c.restore();
}

function hash01(seed) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function worldToScreen(wx, wy, cam, w, h) {
  const zoom = cam?.zoom || 0.88;
  const cx = cam?.x || 0;
  const cy = cam?.y || 0;
  return {
    x: w * 0.5 + (wx - cx) * zoom,
    y: h * 0.5 + (wy - cy) * zoom,
  };
}

/**
 * Suppresses world-space labels that would sit behind the lower Codex / Victory panel
 * or clip half-cut along viewport edges while a full-width overlay panel is open.
 */
function canShowWorldLabel(wx, wy, cam, w, h, st) {
  if (!st?.hideRadar) return true;
  const pt = worldToScreen(wx, wy, cam, w, h);
  const panelTop = st.victoryStage ? 286 : 224;
  if (pt.y + 13 > panelTop) return false;
  if (pt.y < 24 || pt.x < 44 || pt.x > w - 44) return false;
  return true;
}

/**
 * Authentic tilted barred logarithmic spiral galaxy renderer:
 * combines translucent cosmic envelope, dark warm-indigo dust lanes, sweeping multi-arm
 * logarithmic ribbons via screen blending, OB star knots, and a soft warm-gold core (zero white-egg blowout).
 */
function drawSpiralGalaxy(c, sx, sy, g, t) {
  const r = (g.radius || 170) * 0.92;
  const tilt = g.tilt || 0.44;
  const rot = (g.rotation || 0) + t * 0.004;
  const armCol = g.armColor || '#88d4ff';
  const coreCol = g.coreColor || '#ffdf9e';
  const seedBase = ((g.x || 17) * 0.13 + (g.y || 31) * 0.29);

  c.save();
  c.translate(sx, sy);
  c.rotate(rot);

  // 1. Soft velvety translucent outer galactic halo envelope (source-over, never clipped)
  c.save();
  c.scale(1, tilt);
  const env = c.createRadialGradient(0, 0, r * 0.05, 0, 0, r * 1.24);
  env.addColorStop(0, 'rgba(128, 112, 198, 0.28)');
  env.addColorStop(0.38, 'rgba(68, 98, 184, 0.18)');
  env.addColorStop(0.74, 'rgba(40, 38, 116, 0.08)');
  env.addColorStop(1, 'rgba(12, 14, 48, 0)');
  c.fillStyle = env;
  c.beginPath();
  c.arc(0, 0, r * 1.24, 0, TAU);
  c.fill();
  c.restore();

  // 2. Soft dark warm-indigo cosmic dust absorption lanes hugging the concave inner curve of both primary arms
  c.save();
  c.lineCap = 'round';
  const arms = g.arms || 2;
  for (let a = 0; a < arms; a++) {
    const baseA = (a / arms) * TAU + 0.16;
    for (let s = 2; s < 32; s++) {
      const f0 = (s - 1) / 32;
      const f1 = s / 32;
      const ang0 = baseA + f0 * 3.05;
      const ang1 = baseA + f1 * 3.05;
      const r0 = r * (0.11 + Math.pow(f0, 1.03) * 0.78);
      const r1 = r * (0.11 + Math.pow(f1, 1.03) * 0.78);
      const dustA = Math.sin(f1 * Math.PI) * 0.24;
      c.strokeStyle = `rgba(12, 10, 30, ${dustA})`;
      c.lineWidth = Math.max(1.2, (1 - f1 * 0.52) * (r * 0.040));
      c.beginPath();
      c.moveTo(Math.cos(ang0) * r0, Math.sin(ang0) * r0 * tilt);
      c.lineTo(Math.cos(ang1) * r1, Math.sin(ang1) * r1 * tilt);
      c.stroke();
    }
  }
  c.restore();

  // 3. Sweeping logarithmic primary & secondary spiral arms in screen blend (velvety translucent, never white-out)
  c.save();
  c.globalCompositeOperation = 'screen';
  c.lineCap = 'round';

  const armDefs = [
    { offset: 0.22, turns: 3.45, rMax: 1.00, wFrac: 0.082, alpha: 0.26, primary: true },
    { offset: Math.PI + 0.22, turns: 3.45, rMax: 1.00, wFrac: 0.082, alpha: 0.26, primary: true },
    { offset: 1.24, turns: 2.55, rMax: 0.78, wFrac: 0.048, alpha: 0.18, primary: false },
    { offset: Math.PI + 1.24, turns: 2.55, rMax: 0.78, wFrac: 0.048, alpha: 0.18, primary: false },
  ];

  for (let aIdx = 0; aIdx < armDefs.length; aIdx++) {
    const def = armDefs[aIdx];
    const pts = [];
    const steps = 40;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const ang = def.offset + f * def.turns;
      const dist = r * (0.09 + Math.pow(f, 0.96) * def.rMax);
      pts.push({
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist * tilt,
        f,
      });
    }

    for (let s = 1; s < pts.length; s++) {
      const p0 = pts[s - 1];
      const p1 = pts[s];
      const f = p1.f;
      const envFade = Math.sin(Math.min(1, f * 1.05) * Math.PI) * 0.52 + (1 - f) * 0.48;
      const segA = def.alpha * envFade;

      // Soft outer spiral ribbon transitioning warm gold -> cyan/armColor -> violet
      c.strokeStyle = f < 0.32
        ? `rgba(248, 200, 128, ${segA * 0.88})`
        : f < 0.68
          ? armCol
          : `rgba(156, 114, 246, ${segA * 0.90})`;
      c.globalAlpha = f >= 0.32 && f < 0.68 ? segA * 0.92 : 1;
      c.lineWidth = Math.max(1.1, r * def.wFrac * (1 - f * 0.68));
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();

      // Delicate stellar ridge filament inside primary arms
      if (def.primary) {
        c.globalAlpha = 1;
        c.strokeStyle = f < 0.30
          ? `rgba(255, 226, 166, ${segA * 1.08})`
          : `rgba(176, 234, 255, ${segA * 0.96})`;
        c.lineWidth = Math.max(0.7, r * 0.015 * (1 - f * 0.65));
        c.beginPath();
        c.moveTo(p0.x, p0.y);
        c.lineTo(p1.x, p1.y);
        c.stroke();
      }
    }

    // Crisp embedded star-forming OB clusters & subtle warm rose/gold knots
    c.globalAlpha = 1;
    for (let s = 3; s < pts.length - 1; s += def.primary ? 2 : 3) {
      const p = pts[s];
      const spread = (1 - p.f * 0.35) * (r * 0.048);
      for (let d = 0; d < 2; d++) {
        const jx = (hash01(seedBase + s * 17.3 + aIdx * 23 + d * 7) - 0.5) * spread * 2;
        const jy = (hash01(seedBase + s * 31.7 + aIdx * 11 + d * 13) - 0.5) * spread * 0.9;
        const dotA = (1 - p.f * 0.55) * (0.28 + hash01(seedBase + s * 5.9 + d) * 0.38);
        c.fillStyle = (s + d) % 5 === 0
          ? `rgba(246, 146, 198, ${dotA * 0.84})`
          : (s + d) % 3 === 0
            ? `rgba(255, 232, 178, ${dotA})`
            : `rgba(186, 236, 255, ${dotA})`;
        c.beginPath();
        c.arc(p.x + jx, p.y + jy, 0.65 + hash01(seedBase + s * 9.1 + d * 3) * 0.95, 0, TAU);
        c.fill();
      }
    }
  }

  // 4. Subtle tilted warm galactic bar
  c.save();
  c.rotate(0.18);
  const barG = c.createLinearGradient(-r * 0.24, 0, r * 0.24, 0);
  barG.addColorStop(0, 'rgba(244, 190, 114, 0)');
  barG.addColorStop(0.5, 'rgba(255, 222, 152, 0.42)');
  barG.addColorStop(1, 'rgba(244, 190, 114, 0)');
  c.strokeStyle = barG;
  c.lineWidth = Math.max(2.4, r * 0.032);
  c.beginPath();
  c.moveTo(-r * 0.24, 0);
  c.lineTo(r * 0.24, 0);
  c.stroke();
  c.restore();

  // 5. Compact soft warm-gold galactic nucleus (translucent core, zero overexposed egg)
  c.save();
  c.scale(1, Math.max(0.46, tilt));
  const bulge = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.25);
  bulge.addColorStop(0, 'rgba(255, 246, 214, 0.78)');
  bulge.addColorStop(0.32, coreCol);
  bulge.addColorStop(0.68, 'rgba(154, 132, 236, 0.14)');
  bulge.addColorStop(1, 'rgba(88, 72, 184, 0)');
  c.globalAlpha = 0.88;
  c.fillStyle = bulge;
  c.beginPath();
  c.arc(0, 0, r * 0.25, 0, TAU);
  c.fill();
  c.restore();

  c.restore(); // end screen blend
  c.restore();
}

/**
 * P1-3 Rich multi-layer starfield, multi-lobe colored nebulae, and prominent distant spiral galaxies.
 */
export function renderStarfieldBackdrop(c, w, h, world, cam, t = 0) {
  const cx = cam?.x || 0;
  const cy = cam?.y || 0;

  // Deep cosmic gradient base
  const bg = c.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#040817');
  bg.addColorStop(0.5, '#071228');
  bg.addColorStop(1, '#040a1a');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // Subtle sweeping galactic dust band diagonally across the viewport
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(w * 0.5, h * 0.48);
  c.rotate(-0.42);
  const band = c.createLinearGradient(0, -h * 0.36, 0, h * 0.36);
  band.addColorStop(0, 'rgba(42, 72, 165, 0)');
  band.addColorStop(0.35, 'rgba(62, 92, 198, 0.09)');
  band.addColorStop(0.5, 'rgba(128, 86, 212, 0.12)');
  band.addColorStop(0.68, 'rgba(44, 158, 194, 0.08)');
  band.addColorStop(1, 'rgba(30, 62, 142, 0)');
  c.fillStyle = band;
  c.fillRect(-w * 0.9, -h * 0.36, w * 1.8, h * 0.72);
  c.restore();

  // Multi-lobe colorful nebulae wrapped smoothly across viewports so space is always vibrant
  const wrapSpanX = Math.max(w * 2.1, 2100);
  const wrapSpanY = Math.max(h * 2.1, 1650);

  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const nb of world?.nebulae || []) {
    const p = nb.parallax || 0.28;
    const sx = w * 0.5 + wrapCoord(nb.x - cx * p, wrapSpanX);
    const sy = h * 0.5 + wrapCoord(nb.y - cy * p, wrapSpanY);
    if (sx < -680 || sx > w + 680 || sy < -520 || sy > h + 520) continue;

    c.save();
    c.translate(sx, sy);
    c.rotate(nb.rotation || 0);
    c.globalAlpha = Math.min(0.58, (nb.alpha || 0.7) * 0.44);

    const lobes = Array.isArray(nb.lobes) && nb.lobes.length
      ? nb.lobes
      : [{ ox: 0, oy: 0, rx: nb.rx || 380, ry: nb.ry || 240, rot: 0 }];
    const colCore = nb.colorCore || nb.colorInner || 'rgba(56, 206, 224, 0.28)';
    const colMid = nb.colorMid || 'rgba(34, 92, 172, 0.13)';
    const colOuter = nb.colorOuter || 'rgba(18, 32, 86, 0.04)';

    for (const lb of lobes) {
      c.save();
      c.translate(lb.ox || 0, lb.oy || 0);
      c.rotate(lb.rot || 0);
      const rx = Math.max(60, lb.rx || 240);
      const ry = Math.max(45, lb.ry || 165);
      c.scale(1, ry / rx);
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, colCore);
      grad.addColorStop(0.42, colMid);
      grad.addColorStop(0.76, colOuter);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.arc(0, 0, rx, 0, TAU);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  c.restore();

  // Prominent distant tilted spiral galaxies
  const galSpanX = Math.max(w * 1.9, 1850);
  const galSpanY = Math.max(h * 1.9, 1450);
  for (const g of world?.galaxies || []) {
    const p = g.parallax || 0.14;
    const sx = w * 0.5 + wrapCoord(g.x - cx * p, galSpanX);
    const sy = h * 0.5 + wrapCoord(g.y - cy * p, galSpanY);
    if (sx < -320 || sx > w + 320 || sy < -260 || sy > h + 260) continue;
    drawSpiralGalaxy(c, sx, sy, g, t);
  }

  // Multi-parallax twinkling starfield with diffraction cross-flares
  const starSpanX = Math.max(w * 1.4, 1550);
  const starSpanY = Math.max(h * 1.4, 1200);
  c.save();
  for (const s of world?.stars || []) {
    const p = s.parallax || 0.35;
    const sx = w * 0.5 + wrapCoord(s.x - cx * p, starSpanX);
    const sy = h * 0.5 + wrapCoord(s.y - cy * p, starSpanY);
    if (sx < -12 || sx > w + 12 || sy < -12 || sy > h + 12) continue;

    const tw = 0.64 + 0.36 * Math.sin(t * (s.twinkleSpeed || 1.8) + (s.twinkleOffset || 0));
    const alpha = Math.min(1, (s.alpha || 0.7) * tw);
    const sr = s.size || 1.3;

    c.globalAlpha = alpha;
    c.fillStyle = s.color || '#eaf6ff';
    c.beginPath();
    c.arc(sx, sy, sr, 0, TAU);
    c.fill();

    if (s.crossFlare) {
      const fl = sr * 4.4;
      c.globalAlpha = alpha * 0.68;
      c.strokeStyle = s.color || '#dcf4ff';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(sx - fl, sy);
      c.lineTo(sx + fl, sy);
      c.moveTo(sx, sy - fl);
      c.lineTo(sx, sy + fl);
      c.stroke();
    }
  }
  c.restore();
}

/**
 * P1-1 Heroic Detailed Survey Ship 「星澜号」 (default map multiplier sm = 1.75!).
 * Renders thick multi-layer plasma ribbon wake + sculpted paneled hull, reactor core, panoramic cockpit,
 * glowing cyan wing trim, navigation strobes, and twin engine nacelles with Mach shock diamonds.
 */
export function renderSurveyShip(c, ship, t = 0, sm = 1.75) {
  if (!c || !ship) return;
  const scale = Number.isFinite(sm) ? sm : 1.75;

  // 1. Thick multi-layer plasma ribbon trail in world space
  const trail = ship.trail;
  if (Array.isArray(trail) && trail.length > 2) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.lineJoin = 'round';

    const n = trail.length;
    for (let i = 1; i < n; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const f = i / (n - 1);
      const pw = Math.max(0.25, p1.power || 0.75);
      const baseA = Math.min(1, (p1.alpha ?? f) * f) * pw;
      if (baseA < 0.02) continue;

      // Outer electric cyan glow aura
      c.strokeStyle = `rgba(42, 186, 255, ${baseA * 0.24})`;
      c.lineWidth = (3.2 + f * 11.0) * (scale * 0.56);
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();

      // Mid vibrant azure plasma stream
      c.strokeStyle = `rgba(92, 238, 255, ${baseA * 0.46})`;
      c.lineWidth = (1.6 + f * 5.6) * (scale * 0.56);
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();

      // Inner crisp cyan-gold core filament (preserves jewel color without white blob blowout)
      c.strokeStyle = f > 0.68
        ? `rgba(232, 252, 255, ${baseA * 0.78})`
        : `rgba(255, 206, 114, ${baseA * 0.58})`;
      c.lineWidth = (0.7 + f * 2.1) * (scale * 0.56);
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.stroke();

      // Luminous wake resonance nodes
      if (i % 5 === 0 && f > 0.25) {
        const nodeR = (1.6 + f * 2.4) * (scale * 0.5);
        c.fillStyle = `rgba(255, 224, 134, ${baseA * 0.62})`;
        c.beginPath();
        c.arc(p1.x, p1.y, nodeR, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  }

  // 2. Sculpted Multi-Panel Survey Ship Hull in local ship coordinates
  const bank = Math.max(-0.6, Math.min(0.6, ship.bankAngle || 0));
  const portScale = 1 - bank * 0.16;
  const stbdScale = 1 + bank * 0.16;
  const power = ship.thrusting ? Math.max(0.42, ship.thrustPower || 0.85) : Math.max(0, ship.thrustPower || 0);

  c.save();
  c.translate(ship.x || 0, ship.y || 0);
  c.rotate(ship.angle || 0);
  c.scale(scale, scale);

  // Subtle under-hull luminous thruster ambient rim
  c.save();
  c.globalCompositeOperation = 'lighter';
  const ambient = c.createRadialGradient(-2, 0, 2, -2, 0, 26);
  ambient.addColorStop(0, 'rgba(96, 232, 255, 0.22)');
  ambient.addColorStop(0.6, 'rgba(54, 152, 240, 0.08)');
  ambient.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = ambient;
  c.beginPath();
  c.arc(-2, 0, 26, 0, TAU);
  c.fill();
  c.restore();

  // Blazing twin plasma exhaust plumes + shock diamonds
  if (power > 0.08) {
    const flicker = 0.88 + 0.12 * Math.sin(t * 42) + 0.06 * Math.cos(t * 27);
    const plumeLen = (15 + power * 23) * flicker;

    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const ny = side * 6.8 * (side < 0 ? portScale : stbdScale);
      const nx = -14.8;

      // Outer amber-cyan thrust aura
      const outerG = c.createLinearGradient(nx, ny, nx - plumeLen * 1.15, ny);
      outerG.addColorStop(0, 'rgba(255, 252, 230, 0.96)');
      outerG.addColorStop(0.24, 'rgba(92, 244, 255, 0.86)');
      outerG.addColorStop(0.62, 'rgba(255, 194, 88, 0.42)');
      outerG.addColorStop(1, 'rgba(42, 132, 255, 0)');
      c.fillStyle = outerG;
      c.beginPath();
      c.moveTo(nx, ny - 3.6);
      c.quadraticCurveTo(nx - plumeLen * 0.55, ny - 1.6, nx - plumeLen * 1.15, ny);
      c.quadraticCurveTo(nx - plumeLen * 0.55, ny + 1.6, nx, ny + 3.6);
      c.closePath();
      c.fill();

      // White-hot inner Mach core
      const coreG = c.createLinearGradient(nx, ny, nx - plumeLen * 0.65, ny);
      coreG.addColorStop(0, '#ffffff');
      coreG.addColorStop(0.55, 'rgba(182, 252, 255, 0.9)');
      coreG.addColorStop(1, 'rgba(84, 224, 255, 0)');
      c.fillStyle = coreG;
      c.beginPath();
      c.moveTo(nx, ny - 1.7);
      c.lineTo(nx - plumeLen * 0.65, ny);
      c.lineTo(nx, ny + 1.7);
      c.closePath();
      c.fill();

      // Luminous Mach shock diamonds
      for (let d = 1; d <= 2; d++) {
        const dx = nx - plumeLen * (0.22 * d);
        c.fillStyle = 'rgba(255, 250, 222, 0.85)';
        c.beginPath();
        c.moveTo(dx + 2.2, ny);
        c.lineTo(dx, ny - 1.5);
        c.lineTo(dx - 2.6, ny);
        c.lineTo(dx, ny + 1.5);
        c.closePath();
        c.fill();
      }
    }
    c.restore();
  }

  // Wide swept main delta wings (port & starboard with bank perspective)
  for (const side of [-1, 1]) {
    const s = side * (side < 0 ? portScale : stbdScale);
    const wingG = c.createLinearGradient(4, 0, -14, s * 17);
    wingG.addColorStop(0, '#d8e8f8');
    wingG.addColorStop(0.45, '#7e9cb8');
    wingG.addColorStop(1, '#314b68');

    c.fillStyle = wingG;
    c.strokeStyle = '#9ec2de';
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(6.5, s * 3.8);
    c.lineTo(-4.5, s * 16.4);
    c.lineTo(-10.8, s * 16.0);
    c.lineTo(-13.2, s * 8.2);
    c.lineTo(-11.5, s * 3.6);
    c.closePath();
    c.fill();
    c.stroke();

    // Inner armored wing sub-panel & seam lines
    c.fillStyle = 'rgba(22, 42, 68, 0.56)';
    c.beginPath();
    c.moveTo(1.5, s * 5.2);
    c.lineTo(-5.8, s * 13.4);
    c.lineTo(-10.4, s * 12.8);
    c.lineTo(-9.2, s * 5.2);
    c.closePath();
    c.fill();

    c.strokeStyle = 'rgba(218, 240, 255, 0.35)';
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(-2.5, s * 5.0);
    c.lineTo(-8.4, s * 14.2);
    c.stroke();

    // Glowing cyan leading-edge energy trim strip
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = '#68f6ff';
    c.lineWidth = 1.35;
    c.beginPath();
    c.moveTo(5.6, s * 4.7);
    c.lineTo(-4.8, s * 15.6);
    c.stroke();
    c.restore();

    // Wingtip navigation strobes (red port / emerald-cyan starboard)
    const strobe = 0.55 + 0.45 * Math.sin(t * 5.2 + (side < 0 ? 0 : 1.4));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = side < 0 ? `rgba(255, 92, 92, ${strobe})` : `rgba(82, 255, 212, ${strobe})`;
    c.beginPath();
    c.arc(-7.6, s * 16.0, 1.55, 0, TAU);
    c.fill();
    c.restore();
  }

  // Forward canard stabilizer fins
  for (const side of [-1, 1]) {
    const s = side * (side < 0 ? portScale : stbdScale);
    c.fillStyle = '#a4c2dc';
    c.strokeStyle = '#537390';
    c.lineWidth = 0.65;
    c.beginPath();
    c.moveTo(15.2, s * 2.2);
    c.lineTo(9.8, s * 6.8);
    c.lineTo(7.4, s * 5.8);
    c.lineTo(9.8, s * 2.5);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // Twin armored outboard engine nacelles with incandescent amber-cyan nozzle rings
  for (const side of [-1, 1]) {
    const s = side * (side < 0 ? portScale : stbdScale);
    const ny = s * 6.8;
    const nacG = c.createLinearGradient(-15, ny - 2.8, -15, ny + 2.8);
    nacG.addColorStop(0, '#c6ddf0');
    nacG.addColorStop(0.5, '#6887a4');
    nacG.addColorStop(1, '#253952');

    c.fillStyle = nacG;
    c.strokeStyle = '#8eb3d2';
    c.lineWidth = 0.75;
    drawRoundedRect(c, -15.4, ny - 2.6, 12.6, 5.2, 2.2);
    c.fill();
    c.stroke();

    // Glowing intake trim & amber-cyan nozzle ring
    c.fillStyle = '#5ef4ff';
    c.fillRect(-4.2, ny - 1.5, 1.4, 3.0);

    c.fillStyle = power > 0.1 ? '#ffd876' : '#5aa6c4';
    c.fillRect(-16.1, ny - 2.1, 1.3, 4.2);
  }

  // Sculpted beveled central fuselage body
  const hullG = c.createLinearGradient(0, -6.5, 0, 6.5);
  hullG.addColorStop(0, '#eef7ff');
  hullG.addColorStop(0.35, '#c4ddf2');
  hullG.addColorStop(0.68, '#6f8fae');
  hullG.addColorStop(1, '#2d4560');

  c.fillStyle = hullG;
  c.strokeStyle = '#b4d5ee';
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(22.5, 0);
  c.quadraticCurveTo(16.0, -4.6, 5.5, -5.8);
  c.lineTo(-10.5, -5.4);
  c.lineTo(-14.6, -3.4);
  c.lineTo(-14.6, 3.4);
  c.lineTo(-10.5, 5.4);
  c.lineTo(5.5, 5.8);
  c.quadraticCurveTo(16.0, 4.6, 22.5, 0);
  c.closePath();
  c.fill();
  c.stroke();

  // Precision nose sensor probe needle
  c.strokeStyle = '#dff7ff';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(22.0, 0);
  c.lineTo(27.2, 0);
  c.stroke();
  c.fillStyle = '#6cf8ff';
  c.beginPath();
  c.arc(27.2, 0, 1.15, 0, TAU);
  c.fill();

  // Fuselage beveled dorsal spine & armor panel seam lines
  c.strokeStyle = 'rgba(30, 54, 82, 0.62)';
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(3.5, -4.8);
  c.lineTo(3.5, 4.8);
  c.moveTo(-4.8, -5.0);
  c.lineTo(-4.8, 5.0);
  c.moveTo(-11.2, 0);
  c.lineTo(15.5, 0);
  c.stroke();

  // Recessed glowing dorsal turquoise reactor core
  c.save();
  c.globalCompositeOperation = 'lighter';
  const reactorPulse = 0.8 + 0.2 * Math.sin(t * 4.5);
  const rxG = c.createRadialGradient(-7.8, 0, 0.5, -7.8, 0, 4.4);
  rxG.addColorStop(0, '#ffffff');
  rxG.addColorStop(0.45, `rgba(92, 252, 236, ${reactorPulse})`);
  rxG.addColorStop(1, 'rgba(38, 178, 255, 0)');
  c.fillStyle = rxG;
  c.beginPath();
  c.ellipse(-7.8, 0, 4.2, 2.3, 0, 0, TAU);
  c.fill();
  c.restore();

  c.strokeStyle = '#9feef6';
  c.lineWidth = 0.7;
  c.beginPath();
  c.ellipse(-7.8, 0, 3.2, 1.7, 0, 0, TAU);
  c.stroke();

  // Large panoramic cyan glass cockpit canopy with curved reflection & metallic frame struts
  const glassG = c.createLinearGradient(14.5, -3.4, 3.0, 3.4);
  glassG.addColorStop(0, '#d8ffff');
  glassG.addColorStop(0.32, '#5ce6ff');
  glassG.addColorStop(0.75, '#196ba8');
  glassG.addColorStop(1, '#0c2c58');
  c.fillStyle = glassG;
  c.beginPath();
  c.moveTo(15.8, 0);
  c.quadraticCurveTo(12.2, -3.6, 5.4, -3.4);
  c.quadraticCurveTo(2.4, 0, 5.4, 3.4);
  c.quadraticCurveTo(12.2, 3.6, 15.8, 0);
  c.closePath();
  c.fill();

  // Canopy metallic frame struts
  c.strokeStyle = '#254260';
  c.lineWidth = 0.8;
  c.stroke();
  c.beginPath();
  c.moveTo(10.6, -2.8);
  c.lineTo(10.6, 2.8);
  c.stroke();

  // Curved glass specular highlight streak
  c.strokeStyle = 'rgba(240, 255, 255, 0.85)';
  c.lineWidth = 1.05;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(13.8, -0.9);
  c.quadraticCurveTo(10.2, -2.4, 6.2, -1.7);
  c.stroke();

  // Thermal shield bow shimmer when entering solar flare heat
  if ((ship.heatLevel || 0) > 0.14) {
    const heatA = Math.min(0.85, (ship.heatLevel || 0) * 0.95);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255, 118, 52, ${heatA})`;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(6, 0, 20, -1.1, 1.1);
    c.stroke();
    c.restore();
  }

  c.restore();
}

/**
 * P1-2 Upgraded Hazard Zones: menacing fiery amber-gold solar coronal flare storm with radially anchored
 * outward-sweeping magnetic prominence arches & glowing embers, 36 faceted tumbling crystal asteroid boulders,
 * and collapsing indigo gravity wells.
 */
export function renderHazardZones(c, world, t = 0, labelFilter = null) {
  for (const h of world?.hazards || []) {
    const r = h.radius || 225;
    c.save();
    c.translate(h.x || 0, h.y || 0);

    if (h.kind === 'solar_flare') {
      const inten = Math.max(0.48, h.flareIntensity || 0.82);

      // 1. Warm dark-crimson thermal absorption veil (source-over) neutralizes blue nebula underneath
      // so the flare renders as pure fiery amber/orange/gold with ZERO neon-pink tint!
      const heatShade = c.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 1.06);
      heatShade.addColorStop(0, `rgba(92, 16, 4, ${0.62 * inten})`);
      heatShade.addColorStop(0.44, `rgba(74, 14, 6, ${0.42 * inten})`);
      heatShade.addColorStop(0.82, `rgba(48, 10, 6, ${0.20 * inten})`);
      heatShade.addColorStop(1, 'rgba(32, 6, 4, 0)');
      c.fillStyle = heatShade;
      c.beginPath();
      c.arc(0, 0, r * 1.06, 0, TAU);
      c.fill();

      c.save();
      c.globalCompositeOperation = 'lighter';

      // 2. Incandescent fiery amber/orange-gold plasma field & convective core
      const coreG = c.createRadialGradient(0, 0, r * 0.02, 0, 0, r * 1.04);
      coreG.addColorStop(0, `rgba(255, 246, 178, ${0.86 * inten})`);
      coreG.addColorStop(0.14, `rgba(255, 198, 64, ${0.68 * inten})`);
      coreG.addColorStop(0.34, `rgba(248, 114, 24, ${0.40 * inten})`);
      coreG.addColorStop(0.68, `rgba(196, 44, 12, ${0.18 * inten})`);
      coreG.addColorStop(1, 'rgba(150, 22, 6, 0)');
      c.fillStyle = coreG;
      c.beginPath();
      c.arc(0, 0, r * 1.04, 0, TAU);
      c.fill();

      // Roiling convective inner solar turbulence & fiery flare wisps (organic eruption, not a rigid ring)
      for (let e = 0; e < 9; e++) {
        const ea = (e / 9) * TAU + t * (e % 2 ? 0.34 : -0.26);
        const er = r * (0.10 + (e % 4) * 0.065);
        c.strokeStyle = e % 2 === 0 ? `rgba(255, 224, 114, ${0.46 * inten})` : `rgba(255, 118, 28, ${0.42 * inten})`;
        c.lineWidth = 2.6 - (e % 3) * 0.5;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, er, ea, ea + 0.92);
        c.stroke();
      }

      // 3. Sweeping organic magnetic coronal prominence loops anchored radially with asymmetric solar wind shear
      const arcs = Array.isArray(h.flareArcs) && h.flareArcs.length
        ? h.flareArcs
        : Array.from({ length: 8 }, (_, i) => ({
            baseAngle: (i / 8) * TAU + 0.15,
            footSpan: 0.38,
            archSpread: 0.36,
            rootFrac: 0.24,
            reach: i % 2 === 0 ? 0.84 : 0.60,
            width: i % 2 === 0 ? 3.4 : 2.5,
            speed: (i % 2 ? 1 : -1) * 0.22,
            phase: i * 1.1,
            braidOffset: 0.03,
          }));

      for (let i = 0; i < arcs.length; i++) {
        const arc = arcs[i];
        const rot = arc.baseAngle + t * (arc.speed || 0.22) * 0.35;
        const footHalf = (arc.footSpan || arc.span || 0.38) * 0.5;
        const splay = (arc.archSpread || footHalf * 1.8) * 0.62;
        const rootR = r * (arc.rootFrac || 0.22);
        const pulse = 0.92 + 0.10 * Math.sin(t * 2.4 + (arc.phase || i * 1.4));
        const peakR = r * Math.min(0.96, Math.max(rootR / r + 0.24, (arc.reach || 0.74) * pulse));
        const lean = ((i % 2 === 0 ? 1 : -1) * 0.14) + (arc.braidOffset || 0);

        // Footpoints anchored inside the turbulent flare heart
        const a0 = rot - footHalf;
        const a1 = rot + footHalf;
        const x0 = Math.cos(a0) * rootR;
        const y0 = Math.sin(a0) * rootR;
        const x1 = Math.cos(a1) * rootR;
        const y1 = Math.sin(a1) * rootR;

        // Asymmetric wind-sheared outward control points -> wild sweeping coronal arches (never rigid petals or pretzels!)
        const c1A = rot - splay * 0.74 + lean;
        const c2A = rot + splay * 0.96 + lean * 1.15;
        const cx1 = Math.cos(c1A) * (peakR * 0.92);
        const cy1 = Math.sin(c1A) * (peakR * 0.92);
        const cx2 = Math.cos(c2A) * (peakR * 1.05);
        const cy2 = Math.sin(c2A) * (peakR * 1.05);
        const lw = arc.width || 3.2;

        // Outer deep scarlet-orange coronal plasma veil
        c.strokeStyle = `rgba(228, 54, 12, ${0.40 * inten})`;
        c.lineWidth = lw * 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x0, y0);
        c.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
        c.stroke();

        // Mid molten amber-orange magnetic plasma prominence
        c.strokeStyle = `rgba(255, 134, 24, ${0.74 * inten})`;
        c.lineWidth = lw * 1.4;
        c.stroke();

        // Slender incandescent golden-ivory filament spine
        c.strokeStyle = `rgba(255, 232, 134, ${0.84 * inten})`;
        c.lineWidth = Math.max(0.95, lw * 0.42);
        c.stroke();

        // Wispy plasma tongue ejecting tangentially off major prominence crests
        if (i % 2 === 0) {
          const crestA = rot + lean * 0.85;
          const crestX = Math.cos(crestA) * (peakR * 0.82);
          const crestY = Math.sin(crestA) * (peakR * 0.82);
          const tipA = crestA + (i % 4 === 0 ? 0.28 : -0.28);
          const tipR = Math.min(r * 0.98, peakR * 1.14);
          const tipX = Math.cos(tipA) * tipR;
          const tipY = Math.sin(tipA) * tipR;
          const wg = c.createLinearGradient(crestX, crestY, tipX, tipY);
          wg.addColorStop(0, `rgba(255, 186, 62, ${0.58 * inten})`);
          wg.addColorStop(0.55, `rgba(248, 92, 22, ${0.34 * inten})`);
          wg.addColorStop(1, 'rgba(210, 42, 10, 0)');
          c.strokeStyle = wg;
          c.lineWidth = Math.max(1.2, lw * 0.62);
          c.beginPath();
          c.moveTo(crestX, crestY);
          c.quadraticCurveTo(
            Math.cos(crestA + (tipA - crestA) * 0.45) * (tipR * 0.96),
            Math.sin(crestA + (tipA - crestA) * 0.45) * (tipR * 0.96),
            tipX,
            tipY,
          );
          c.stroke();
        }
      }

      // 4. Radial heat distortion wisps & swirling fiery coronal ember sparks
      const streaks = Array.isArray(h.stormStreaks) && h.stormStreaks.length
        ? h.stormStreaks
        : Array.from({ length: 30 }, (_, i) => ({
            angle: (i / 30) * TAU,
            rFrac: 0.25 + ((i * 0.37) % 0.70),
            len: 0.14 + (i % 4) * 0.05,
            speed: 0.45 + (i % 5) * 0.15,
            bright: 0.55 + (i % 3) * 0.2,
            isWisp: i % 3 === 0,
          }));

      for (let i = 0; i < streaks.length; i++) {
        const st = streaks[i];
        const ang = (st.angle || 0) + t * (st.speed || 0.5) * 0.45;
        const sr = r * (st.rFrac || 0.6);
        const arcLen = st.len || 0.20;
        const al = (st.bright || 0.7) * inten;

        if (st.isWisp) {
          // Subtle thermal corona wisp curving outward
          const wx0 = Math.cos(ang) * sr;
          const wy0 = Math.sin(ang) * sr;
          const wx1 = Math.cos(ang + arcLen) * Math.min(r * 0.96, sr * 1.14);
          const wy1 = Math.sin(ang + arcLen) * Math.min(r * 0.96, sr * 1.14);
          const wg = c.createLinearGradient(wx0, wy0, wx1, wy1);
          wg.addColorStop(0, `rgba(255, 166, 52, ${al * 0.52})`);
          wg.addColorStop(0.5, `rgba(255, 102, 24, ${al * 0.36})`);
          wg.addColorStop(1, 'rgba(220, 48, 12, 0)');
          c.strokeStyle = wg;
          c.lineWidth = 2.4;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(wx0, wy0);
          c.quadraticCurveTo(
            Math.cos(ang + arcLen * 0.52) * sr * 1.09,
            Math.sin(ang + arcLen * 0.52) * sr * 1.09,
            wx1,
            wy1,
          );
          c.stroke();
        } else {
          // Crisp glowing tangential ember spark & short comet tail
          c.strokeStyle = i % 2 === 0 ? `rgba(255, 224, 118, ${al * 0.68})` : `rgba(255, 128, 36, ${al * 0.64})`;
          c.lineWidth = i % 4 === 0 ? 2.1 : 1.35;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(0, 0, sr, ang, ang + arcLen * 0.72);
          c.stroke();

          // Bright ember head spark
          const ex = Math.cos(ang + arcLen * 0.72) * sr;
          const ey = Math.sin(ang + arcLen * 0.72) * sr;
          c.fillStyle = `rgba(255, 242, 174, ${al * 0.88})`;
          c.beginPath();
          c.arc(ex, ey, i % 4 === 0 ? 2.2 : 1.45, 0, TAU);
          c.fill();
        }
      }
      c.restore();

      // 5. Crisp dashed fiery-amber perimeter & cardinal danger ticks
      c.strokeStyle = `rgba(255, 134, 54, ${0.68 + 0.20 * inten})`;
      c.lineWidth = 2.0;
      c.setLineDash([10, 8]);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      c.setLineDash([]);

      c.strokeStyle = `rgba(255, 198, 96, ${0.65 * inten})`;
      c.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        const ka = (k * Math.PI) / 2;
        c.beginPath();
        c.moveTo(Math.cos(ka) * (r - 6), Math.sin(ka) * (r - 6));
        c.lineTo(Math.cos(ka) * (r + 6), Math.sin(ka) * (r + 6));
        c.stroke();
      }

      if (!labelFilter || labelFilter(h.x, h.y - r - 16)) {
        drawWorldPill(c, 0, -r - 16, `${h.name} · 耗油×${h.fuelMult}`, 'rgba(255, 146, 68, 0.82)', '#ffe0b6', 'rgba(34, 12, 6, 0.86)');
      }
    } else if (h.kind === 'asteroid_field') {
      // Dusty amber-brown asteroid debris halo
      const dust = c.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 1.12);
      dust.addColorStop(0, 'rgba(186, 128, 72, 0.22)');
      dust.addColorStop(0.68, 'rgba(116, 76, 46, 0.14)');
      dust.addColorStop(1, 'rgba(72, 46, 30, 0)');
      c.fillStyle = dust;
      c.beginPath();
      c.arc(0, 0, r * 1.12, 0, TAU);
      c.fill();

      // Dashed caution perimeter
      c.strokeStyle = 'rgba(240, 178, 96, 0.44)';
      c.lineWidth = 1.6;
      c.setLineDash([7, 8]);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      c.setLineDash([]);

      // Render all 36 varied tumbling faceted crystal boulders (P1-2)
      const dist = Math.hypot(h.x || 0, h.y || 0) || 1;
      const sunDir = { x: -(h.x || 0) / dist, y: -(h.y || 0) / dist };
      for (const rock of h.rocks || []) {
        renderFacetedBoulder(c, rock, sunDir);
      }

      if (!labelFilter || labelFilter(h.x, h.y - r - 16)) {
        drawWorldPill(c, 0, -r - 16, `${h.name} · 阻滞耗油×${h.fuelMult}`, 'rgba(245, 186, 98, 0.74)', '#ffe4b4', 'rgba(28, 18, 10, 0.84)');
      }
    } else if (h.kind === 'gravity_well') {
      // Deep indigo-violet spacetime curvature well
      c.save();
      c.globalCompositeOperation = 'lighter';
      const gg = c.createRadialGradient(0, 0, r * 0.04, 0, 0, r * 1.08);
      gg.addColorStop(0, 'rgba(190, 146, 255, 0.62)');
      gg.addColorStop(0.28, 'rgba(116, 72, 232, 0.34)');
      gg.addColorStop(0.7, 'rgba(54, 42, 152, 0.16)');
      gg.addColorStop(1, 'rgba(28, 22, 92, 0)');
      c.fillStyle = gg;
      c.beginPath();
      c.arc(0, 0, r * 1.08, 0, TAU);
      c.fill();

      // Collapsing concentric warped gravity rings
      for (let i = 0; i < 4; i++) {
        const f = 1 - ((t * 0.42 + i * 0.25) % 1);
        const rr = r * (0.14 + f * 0.86);
        const al = Math.sin(f * Math.PI) * 0.64;
        c.strokeStyle = `rgba(168, 128, 255, ${al})`;
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(0, 0, rr, 0, TAU);
        c.stroke();
      }

      // Rotating inward directional gravity pull chevrons
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + t * 0.22;
        const dist = r * (0.58 + 0.16 * Math.sin(t * 2.4 + i));
        c.save();
        c.rotate(a);
        c.strokeStyle = 'rgba(196, 168, 255, 0.74)';
        c.lineWidth = 2.0;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(dist + 9, -6);
        c.lineTo(dist, 0);
        c.lineTo(dist + 9, 6);
        c.stroke();
        c.restore();
      }
      c.restore();

      // Dark singularity core
      c.fillStyle = '#090618';
      c.strokeStyle = '#c8a6ff';
      c.lineWidth = 2.0;
      c.beginPath();
      c.arc(0, 0, r * 0.11, 0, TAU);
      c.fill();
      c.stroke();

      c.strokeStyle = 'rgba(168, 124, 255, 0.56)';
      c.lineWidth = 1.6;
      c.setLineDash([8, 7]);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
      c.setLineDash([]);

      if (!labelFilter || labelFilter(h.x, h.y - r - 16)) {
        drawWorldPill(c, 0, -r - 16, `${h.name} · 牵引耗油×${h.fuelMult}`, 'rgba(176, 134, 255, 0.72)', '#e6d4ff', 'rgba(18, 12, 36, 0.84)');
      }
    }

    c.restore();
  }
}

export function renderAnomalies(c, world, t = 0, sel = null, hov = null, labelFilter = null) {
  for (const a of world?.anomalies || []) {
    const isSel = sel?.id === a.id;
    const isHov = hov?.id === a.id;
    const pulse = 0.68 + 0.32 * Math.sin((a.pulsePhase || 0) + t * 2.2);
    const col = a.resolved ? '#6688a2' : a.primaryColor || '#ffb74d';

    c.save();
    c.translate(a.x || 0, a.y || 0);

    // Glowing anomaly pulse halo
    if (!a.resolved) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(0, 0, 4, 0, 0, 42 * pulse);
      g.addColorStop(0, a.glowColor || 'rgba(255, 184, 78, 0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 42 * pulse, 0, TAU);
      c.fill();
      c.restore();
    }

    // Rotating segmented diamond scanner reticle
    c.save();
    c.rotate(t * (a.highRisk ? 0.65 : 0.4));
    c.strokeStyle = col;
    c.lineWidth = isSel || isHov ? 2.2 : 1.5;
    c.beginPath();
    c.moveTo(0, -24);
    c.lineTo(24, 0);
    c.lineTo(0, 24);
    c.lineTo(-24, 0);
    c.closePath();
    c.stroke();
    c.restore();

    // Mini bespoke site silhouette
    c.fillStyle = a.resolved ? '#3a5064' : '#26384c';
    c.strokeStyle = col;
    c.lineWidth = 1.5;
    if (a.subkind === 'derelict_station') {
      c.beginPath();
      c.rect(-11, -7, 14, 14);
      c.moveTo(3, -3);
      c.lineTo(13, -9);
      c.lineTo(11, 6);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (a.subkind === 'ancient_monolith') {
      c.beginPath();
      c.moveTo(0, -14);
      c.lineTo(7, 10);
      c.lineTo(-7, 10);
      c.closePath();
      c.fill();
      c.stroke();
    } else {
      c.beginPath();
      c.arc(0, 0, 9, 0, TAU);
      c.fill();
      c.stroke();
    }

    // Blinking core beacon dot
    c.fillStyle = a.resolved ? '#88a6be' : '#ffffff';
    c.beginPath();
    c.arc(0, 0, 3.2 * pulse, 0, TAU);
    c.fill();

    // Floating anomaly tag (clipped cleanly when behind lower Codex / Victory panel)
    if (!a.resolved && (!labelFilter || labelFilter(a.x, a.y + 36))) {
      drawWorldPill(
        c,
        0,
        36,
        a.highRisk ? `▲ ${a.name}` : `✦ ${a.name}`,
        a.highRisk ? 'rgba(255, 178, 76, 0.78)' : 'rgba(104, 244, 224, 0.68)',
        a.highRisk ? '#ffe0aa' : '#c6fff6',
        'rgba(14, 20, 34, 0.84)',
        11,
      );
    }

    c.restore();
  }
}

/**
 * P1-2 Visceral pulsing red-orange danger perimeter vignette + crimson corner warning brackets.
 */
export function renderDangerVignette(c, w, h, heatLevel = 0, inHazard = null, t = 0) {
  const heat = Math.max(0, Math.min(1, Number(heatLevel) || 0));
  if (!inHazard && heat <= 0.08) return;

  const baseStrength = Math.max(heat, inHazard ? 0.56 : 0);
  const pulse = 0.84 + 0.16 * Math.sin(t * 5.4);
  const intensity = Math.min(1, baseStrength * pulse);

  c.save();
  // Radial edge crimson-orange vignette keeping central viewport crisp
  const cx = w * 0.5;
  const cy = h * 0.5;
  const outerR = Math.hypot(w, h) * 0.56;
  const innerR = Math.min(w, h) * 0.34;
  const vig = c.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  vig.addColorStop(0, 'rgba(220, 38, 18, 0)');
  vig.addColorStop(0.58, `rgba(218, 42, 18, ${0.14 * intensity})`);
  vig.addColorStop(0.84, `rgba(232, 54, 22, ${0.38 * intensity})`);
  vig.addColorStop(1, `rgba(255, 76, 26, ${0.62 * intensity})`);
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  // Subtle glowing crimson tactical alert brackets at all 4 canvas corners
  const pad = 12;
  const arm = 26;
  c.strokeStyle = `rgba(255, 94, 58, ${0.78 * intensity})`;
  c.lineWidth = 2.6;
  c.lineCap = 'square';
  c.beginPath();
  // Top-left
  c.moveTo(pad, pad + arm);
  c.lineTo(pad, pad);
  c.lineTo(pad + arm, pad);
  // Top-right
  c.moveTo(w - pad - arm, pad);
  c.lineTo(w - pad, pad);
  c.lineTo(w - pad, pad + arm);
  // Bottom-left
  c.moveTo(pad, h - pad - arm);
  c.lineTo(pad, h - pad);
  c.lineTo(pad + arm, h - pad);
  // Bottom-right
  c.moveTo(w - pad - arm, h - pad);
  c.lineTo(w - pad, h - pad);
  c.lineTo(w - pad, h - pad - arm);
  c.stroke();
  c.restore();
}

/**
 * Victory Triumph Stage: focused cyan-gold resonant warp energy streams flowing cleanly
 * from the hero ship's prow emitter INTO the blazing 「归雁信标」 heart (no horizontal bar overshooting right!).
 */
function renderVictoryWarpTether(c, ship, beacon, t) {
  if (!ship || !beacon) return;

  c.save();
  c.globalCompositeOperation = 'lighter';

  // Anchor start right at the hero ship's forward nose emitter so hull stays crisp
  const ang = ship.angle || 0;
  const sx = ship.x + Math.cos(ang) * 46;
  const sy = ship.y + Math.sin(ang) * 46;
  const bx = beacon.x;
  const by = beacon.y;
  const dx = bx - sx;
  const dy = by - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;

  // 1. Tapered translucent cyan-to-gold convergent plasma ribbon (narrow at prow, blossoms gently into beacon core)
  const ribbonG = c.createLinearGradient(sx, sy, bx, by);
  ribbonG.addColorStop(0, 'rgba(108, 250, 242, 0.50)');
  ribbonG.addColorStop(0.45, 'rgba(92, 236, 234, 0.34)');
  ribbonG.addColorStop(0.82, 'rgba(255, 214, 108, 0.44)');
  ribbonG.addColorStop(1, 'rgba(255, 242, 184, 0.62)');
  c.fillStyle = ribbonG;
  c.beginPath();
  c.moveTo(sx + nx * 3.5, sy + ny * 3.5);
  c.quadraticCurveTo(sx + dx * 0.5 + nx * 14, sy + dy * 0.5 + ny * 14, bx + nx * 7, by + ny * 7);
  c.lineTo(bx - nx * 7, by - ny * 7);
  c.quadraticCurveTo(sx + dx * 0.5 - nx * 14, sy + dy * 0.5 - ny * 14, sx - nx * 3.5, sy - ny * 3.5);
  c.closePath();
  c.fill();

  // 2. Three delicate counter-weaving cyan & gold harmonic filaments pinching cleanly into the beacon heart
  const filamentConfigs = [
    { dir: 1, amp: 16, freq: 3.0, phase: 0, width: 2.2, col: 'rgba(255, 218, 114, 0.86)' },
    { dir: -1, amp: 16, freq: 3.0, phase: 0.3, width: 2.2, col: 'rgba(96, 248, 238, 0.84)' },
    { dir: 1, amp: 9, freq: 4.5, phase: 1.6, width: 1.4, col: 'rgba(196, 252, 248, 0.68)' },
  ];
  c.lineCap = 'round';
  for (const fc of filamentConfigs) {
    c.strokeStyle = fc.col;
    c.lineWidth = fc.width;
    c.beginPath();
    for (let i = 0; i <= 32; i++) {
      const f = i / 32;
      const env = Math.sin(f * Math.PI);
      const wave = Math.sin(f * Math.PI * fc.freq - t * 3.8 + fc.phase) * fc.amp * env * fc.dir;
      const px = sx + dx * f + nx * wave;
      const py = sy + dy * f + ny * wave;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
  }

  // 3. Slender luminous gold-cyan resonant core thread (crisp & focused, never a thick white bar)
  const coreG = c.createLinearGradient(sx, sy, bx, by);
  coreG.addColorStop(0, 'rgba(164, 255, 248, 0.88)');
  coreG.addColorStop(0.55, 'rgba(255, 238, 174, 0.82)');
  coreG.addColorStop(1, 'rgba(255, 252, 224, 0.94)');
  c.strokeStyle = coreG;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(bx, by);
  c.stroke();

  // 4. Compact emitter spark right at the ship nose sensor
  const noseG = c.createRadialGradient(sx, sy, 0, sx, sy, 14);
  noseG.addColorStop(0, 'rgba(232, 255, 252, 0.90)');
  noseG.addColorStop(0.45, 'rgba(92, 246, 238, 0.45)');
  noseG.addColorStop(1, 'rgba(64, 212, 238, 0)');
  c.fillStyle = noseG;
  c.beginPath();
  c.arc(sx, sy, 14, 0, TAU);
  c.fill();

  // 5. Traveling starlight convergence beads streaming gracefully from ship emitter into the beacon core
  for (let i = 0; i < 9; i++) {
    const f = ((i / 9) + t * 0.48) % 1;
    const env = Math.sin(f * Math.PI);
    const lat = Math.sin(f * Math.PI * 3.0 - t * 3.8 + (i % 2 ? 0 : Math.PI)) * 6.5 * env;
    const px = sx + dx * f + nx * lat;
    const py = sy + dy * f + ny * lat;
    const rad = 7.5 + env * 3.5;
    const bg = c.createRadialGradient(px, py, 0, px, py, rad);
    bg.addColorStop(0, '#fffef2');
    bg.addColorStop(0.32, i % 2 ? 'rgba(255, 216, 108, 0.82)' : 'rgba(98, 248, 238, 0.82)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = bg;
    c.beginPath();
    c.arc(px, py, rad, 0, TAU);
    c.fill();
  }

  c.restore();
}

export function renderNavigationOverlay(c, w, h, st) {
  const { world, ship, survey, selectedTarget, hoveredTarget, routeInfo, time = 0, victoryStage } = st || {};
  if (!world || !ship) return;

  // Suppress cluttered overlays during victory showcase so the upper panorama stays pristine
  if (victoryStage) {
    // Keep only expanding beacon waves in world space
    for (const wv of survey?.scanWaves || []) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = wv.color || '#ffd978';
      c.globalAlpha = Math.max(0, Math.min(1, wv.alpha || 0.5));
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(wv.x, wv.y, wv.radius, 0, TAU);
      c.stroke();
      c.restore();
    }
    return;
  }

  // 1. Subtle orbital tracks around central star
  c.save();
  c.strokeStyle = 'rgba(110, 174, 224, 0.11)';
  c.lineWidth = 1.0;
  for (const b of world.bodies || []) {
    if (!b.orbitRadius) continue;
    c.beginPath();
    c.arc(0, 0, b.orbitRadius, 0, TAU);
    c.stroke();
  }
  c.restore();

  // 2. Direct vs Safe Detour Route Comparison Lines (Shot 2 hazard decision clarity!)
  if (selectedTarget && routeInfo && !st.hideRoutes) {
    c.save();
    if (routeInfo.hasDetour && routeInfo.detourWaypoint) {
      const wp = routeInfo.detourWaypoint;

      // Dashed crimson-amber direct path through hazard
      c.strokeStyle = 'rgba(255, 118, 72, 0.85)';
      c.lineWidth = 2.2;
      c.setLineDash([8, 7]);
      c.beginPath();
      c.moveTo(ship.x, ship.y);
      c.lineTo(selectedTarget.x, selectedTarget.y);
      c.stroke();

      // Smooth emerald-cyan safe detour path
      c.strokeStyle = 'rgba(84, 248, 222, 0.92)';
      c.lineWidth = 2.6;
      c.setLineDash([12, 5]);
      c.beginPath();
      c.moveTo(ship.x, ship.y);
      c.quadraticCurveTo(wp.x, wp.y, selectedTarget.x, selectedTarget.y);
      c.stroke();
      c.setLineDash([]);

      // Crisp route comparison pills — dynamically anchor waypoint beacon + emerald detour pill right ON the curve clear of UI!
      const midX = (ship.x + selectedTarget.x) * 0.5;
      const midY = (ship.y + selectedTarget.y) * 0.5;
      drawWorldPill(c, midX, midY - 12, routeInfo.directLabel, 'rgba(255, 128, 76, 0.88)', '#ffd8c2', 'rgba(34, 12, 10, 0.90)', 11);

      const cam = st.camera;
      const hasAnomalyCard = Boolean(st.activeAnomalyEvent && !st.activeAnomalyEvent.resolved && !st.hideRadar);
      const evalCurve = (u) => {
        const inv = 1 - u;
        return {
          x: inv * inv * ship.x + 2 * inv * u * wp.x + u * u * selectedTarget.x,
          y: inv * inv * ship.y + 2 * inv * u * wp.y + u * u * selectedTarget.y,
        };
      };
      const isPillClear = (wx, wy) => {
        const sc = worldToScreen(wx, wy, cam, w, h);
        if (sc.y < 54 || sc.y > h - 134 || sc.x < 72 || sc.x > w - 72) return false;
        if (hasAnomalyCard && sc.x - 68 < 366 && sc.y - 14 < 316 && sc.y + 14 > 46) return false;
        return true;
      };

      let curveDot = evalCurve(0.50);
      let detourAnchor = { x: curveDot.x - 10, y: curveDot.y - 20 };
      if (!isPillClear(detourAnchor.x, detourAnchor.y)) {
        const candidates = [0.68, 0.74, 0.56, 0.38, 0.80];
        for (const u of candidates) {
          const pt = evalCurve(u);
          if (isPillClear(pt.x - 16, pt.y)) {
            curveDot = pt;
            detourAnchor = { x: pt.x - 16, y: pt.y - 20 };
            break;
          }
        }
      }

      // Luminous emerald waypoint beacon seated right ON the detour curve
      c.fillStyle = '#5ef8e0';
      c.beginPath();
      c.arc(curveDot.x, curveDot.y, 5.2, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(200, 255, 248, 0.85)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(curveDot.x, curveDot.y, 9.2, 0, TAU);
      c.stroke();

      drawWorldPill(c, detourAnchor.x, detourAnchor.y, routeInfo.detourLabel, 'rgba(92, 250, 226, 0.90)', '#dcfff9', 'rgba(8, 28, 40, 0.92)', 11);
    } else if (routeInfo.dist > 90) {
      c.strokeStyle = 'rgba(104, 232, 248, 0.34)';
      c.lineWidth = 1.4;
      c.setLineDash([6, 8]);
      c.beginPath();
      c.moveTo(ship.x, ship.y);
      c.lineTo(selectedTarget.x, selectedTarget.y);
      c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }

  // 3. Target lock & range rings on selected / hovered celestial target
  for (const tgt of [hoveredTarget, selectedTarget]) {
    if (!tgt) continue;
    const isSel = tgt.id === selectedTarget?.id;
    const r = (tgt.radius || 36) + 12;

    c.save();
    c.translate(tgt.x || 0, tgt.y || 0);

    // Scan radius guide ring
    if (isSel && tgt.scanRadius) {
      c.strokeStyle = 'rgba(92, 244, 232, 0.24)';
      c.lineWidth = 1.2;
      c.setLineDash([6, 8]);
      c.beginPath();
      c.arc(0, 0, tgt.scanRadius * (ship.scanRangeMult || 1), 0, TAU);
      c.stroke();
      c.setLineDash([]);
    }

    // Rotating corner reticle brackets
    c.rotate(time * 0.35 * (isSel ? 1 : -1));
    c.strokeStyle = isSel ? '#6cf8ea' : 'rgba(176, 226, 255, 0.65)';
    c.lineWidth = isSel ? 2.2 : 1.4;
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2 - 0.24;
      c.beginPath();
      c.arc(0, 0, r, a0, a0 + 0.48);
      c.stroke();
    }
    c.restore();
  }

  // 4. Active Deep-Scan beam & circular progress arc
  if (survey?.activeScan?.target) {
    const t = survey.activeScan.target;
    const prog = Math.max(0, Math.min(1, survey.activeScan.progress || 0));
    c.save();
    c.globalCompositeOperation = 'lighter';

    const bg = c.createLinearGradient(ship.x, ship.y, t.x, t.y);
    bg.addColorStop(0, 'rgba(130, 255, 246, 0.85)');
    bg.addColorStop(1, 'rgba(72, 244, 224, 0.28)');
    c.strokeStyle = bg;
    c.lineWidth = 10;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ship.x, ship.y);
    c.lineTo(t.x, t.y);
    c.stroke();

    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.2;
    c.stroke();

    // Progress arc wrapping the scanned celestial body
    const ar = (t.radius || 46) + 20;
    c.strokeStyle = '#62fce4';
    c.lineWidth = 4.2;
    c.beginPath();
    c.arc(t.x, t.y, ar, -Math.PI * 0.5, -Math.PI * 0.5 + prog * TAU);
    c.stroke();
    c.restore();
  }

  // 5. Active Mining / Dock Transfer beam
  if (survey?.activeBeam) {
    const bm = survey.activeBeam;
    const alpha = Math.max(0.15, (bm.timer || 0.3) / (bm.duration || 0.7));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = alpha;
    c.strokeStyle = bm.color || '#ffca64';
    c.lineWidth = 7.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(bm.fromX, bm.fromY);
    c.lineTo(bm.toX, bm.toY);
    c.stroke();

    c.strokeStyle = '#fff9de';
    c.lineWidth = 2.2;
    c.stroke();
    c.restore();
  }

  // 6. Expanding scan / beacon shockwaves
  for (const wv of survey?.scanWaves || []) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = wv.color || '#66f6e8';
    c.globalAlpha = Math.max(0, Math.min(1, wv.alpha || 0.5));
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(wv.x, wv.y, wv.radius, 0, TAU);
    c.stroke();
    c.restore();
  }

  // 7. Crisp celestial name badges (suppressed cleanly behind Codex / Victory lower modal panel)
  if (!st.hideBodyLabels) {
    const labelList = [world.star, ...(world.bodies || []), world.beacon].filter(Boolean);
    for (const b of labelList) {
      const yOff = (b.radius || 48) + (b.kind === 'ringed_giant' ? 30 : 20);
      if (!canShowWorldLabel(b.x, b.y + yOff, st.camera, w, h, st)) continue;
      const isBeacon = b.kind === 'beacon';
      const badge = b.codex
        ? (b.scanned ? `✓ ${b.name}` : `${b.name} · 待扫`)
        : isBeacon
          ? (survey?.beaconReady ? `★ ${b.name} · 可跃迁` : `${b.name} (${survey?.codexCount || 0}/8)`)
          : b.name;
      const borderCol = isBeacon
        ? (survey?.beaconReady ? 'rgba(255, 218, 114, 0.85)' : 'rgba(130, 180, 216, 0.55)')
        : b.scanned
          ? 'rgba(84, 255, 224, 0.68)'
          : 'rgba(255, 194, 96, 0.62)';
      const textCol = isBeacon && survey?.beaconReady
        ? '#ffe89c'
        : b.scanned
          ? '#b8fff2'
          : '#e8f3ff';
      drawWorldPill(c, b.x, b.y + yOff, badge, borderCol, textCol, 'rgba(6, 15, 30, 0.78)', 11);
    }
  }

  // 8. Floating harvest / discovery popups
  for (const pop of survey?.popups || []) {
    const alpha = Math.max(0, Math.min(1, (pop.life || 0) / (pop.maxLife || 1)));
    c.save();
    c.globalAlpha = alpha;
    c.font = `700 13px ${FONT_UI}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(4, 10, 22, 0.75)';
    c.fillText(pop.text, pop.x + 1, pop.y + 1);
    c.fillStyle = pop.color || '#72f8ea';
    c.fillText(pop.text, pop.x, pop.y);
    c.restore();
  }
}

/**
 * P2-2 Tactical Radar: distinguishes visited/scanned codex bodies (emerald-cyan #54ffe0 circle+ring)
 * vs unvisited bodies (warm amber-gold #ffb852 diamond) with a crisp built-in legend.
 * Hidden automatically when st.hideRadar is true (Codex / Victory panels open).
 */
export function renderTacticalRadar(c, w, h, st) {
  if (!c || !st || st.hideRadar || !st.world || !st.ship) return;

  const { world, ship, survey, selectedTarget, time = 0 } = st;
  const boxW = 160;
  const boxH = 178;
  const bx = w - boxW - 14;
  const by = h - boxH - 14;
  const cx = bx + boxW * 0.5;
  const cy = by + 79;
  const radarR = 64;
  const worldR = world.radius || 3800;
  const mapScale = (radarR - 6) / worldR;

  c.save();

  // Translucent tactical radar glass panel
  drawRoundedRect(c, bx, by, boxW, boxH, 12);
  c.fillStyle = 'rgba(6, 15, 30, 0.80)';
  c.fill();
  c.strokeStyle = 'rgba(104, 212, 240, 0.36)';
  c.lineWidth = 1.2;
  c.stroke();

  // Circular radar grid rings & crosshairs
  c.strokeStyle = 'rgba(92, 184, 222, 0.20)';
  c.lineWidth = 1.0;
  for (const frac of [0.33, 0.66, 1.0]) {
    c.beginPath();
    c.arc(cx, cy, radarR * frac, 0, TAU);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(cx - radarR, cy);
  c.lineTo(cx + radarR, cy);
  c.moveTo(cx, cy - radarR);
  c.lineTo(cx, cy + radarR);
  c.stroke();

  // Gentle radar sweep wedge
  const sweepA = (time * 0.9) % TAU;
  c.save();
  c.beginPath();
  c.arc(cx, cy, radarR, 0, TAU);
  c.clip();
  c.fillStyle = 'rgba(84, 248, 224, 0.10)';
  c.beginPath();
  c.moveTo(cx, cy);
  c.arc(cx, cy, radarR, sweepA - 0.55, sweepA);
  c.closePath();
  c.fill();

  // Hazard zones tinted dots
  for (const hz of world.hazards || []) {
    const hx = cx + (hz.x || 0) * mapScale;
    const hy = cy + (hz.y || 0) * mapScale;
    const hr = Math.max(4, (hz.radius || 220) * mapScale);
    c.fillStyle = hz.kind === 'solar_flare'
      ? 'rgba(255, 108, 48, 0.30)'
      : hz.kind === 'gravity_well'
        ? 'rgba(154, 108, 255, 0.28)'
        : 'rgba(232, 168, 86, 0.26)';
    c.beginPath();
    c.arc(hx, hy, hr, 0, TAU);
    c.fill();
  }

  // Central Star
  c.fillStyle = '#ffe082';
  c.beginPath();
  c.arc(cx, cy, 4.2, 0, TAU);
  c.fill();

  // Anomalies (tiny crisp pips)
  for (const an of world.anomalies || []) {
    if (an.resolved) continue;
    const ax = cx + (an.x || 0) * mapScale;
    const ay = cy + (an.y || 0) * mapScale;
    c.fillStyle = an.highRisk ? '#ff9e52' : '#7ef2e2';
    c.fillRect(ax - 1.5, ay - 1.5, 3, 3);
  }

  // Codex celestial bodies: visited (emerald-cyan #54ffe0 circle + ring) vs unvisited (amber-gold #ffb852 diamond)
  for (const b of world.bodies || []) {
    const px = cx + (b.x || 0) * mapScale;
    const py = cy + (b.y || 0) * mapScale;
    const isSel = selectedTarget?.id === b.id;

    if (b.scanned) {
      c.strokeStyle = 'rgba(84, 255, 224, 0.52)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(px, py, isSel ? 5.6 : 4.4, 0, TAU);
      c.stroke();

      c.fillStyle = '#54ffe0';
      c.beginPath();
      c.arc(px, py, 2.7, 0, TAU);
      c.fill();
    } else {
      c.fillStyle = '#ffb852';
      const d = isSel ? 4.3 : 3.4;
      c.beginPath();
      c.moveTo(px, py - d);
      c.lineTo(px + d, py);
      c.lineTo(px, py + d);
      c.lineTo(px - d, py);
      c.closePath();
      c.fill();
    }

    if (isSel) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.0;
      c.beginPath();
      c.arc(px, py, 6.8, 0, TAU);
      c.stroke();
    }
  }

  // Homebound Beacon star marker
  if (world.beacon) {
    const bpx = cx + (world.beacon.x || 0) * mapScale;
    const bpy = cy + (world.beacon.y || 0) * mapScale;
    c.fillStyle = survey?.beaconReady ? '#ffe27c' : '#8cb8d6';
    c.beginPath();
    c.moveTo(bpx, bpy - 5);
    c.lineTo(bpx + 1.8, bpy - 1.8);
    c.lineTo(bpx + 5, bpy);
    c.lineTo(bpx + 1.8, bpy + 1.8);
    c.lineTo(bpx, bpy + 5);
    c.lineTo(bpx - 1.8, bpy + 1.8);
    c.lineTo(bpx - 5, bpy);
    c.lineTo(bpx - 1.8, bpy - 1.8);
    c.closePath();
    c.fill();
  }

  // Survey Ship directional chevron
  const spx = cx + (ship.x || 0) * mapScale;
  const spy = cy + (ship.y || 0) * mapScale;
  c.save();
  c.translate(spx, spy);
  c.rotate(ship.angle || 0);
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(5.8, 0);
  c.lineTo(-3.8, -3.5);
  c.lineTo(-2.0, 0);
  c.lineTo(-3.8, 3.5);
  c.closePath();
  c.fill();
  c.restore();

  c.restore(); // end radar circle clip

  // Compact radar header & crisp bottom visited/unvisited legend (P2-2)
  c.fillStyle = 'rgba(154, 204, 236, 0.85)';
  c.font = `600 9.5px ${FONT_UI}`;
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillText('星区雷达', bx + 9, by + 6);

  const ly = by + boxH - 18;
  // ● 已访 (emerald-cyan)
  c.fillStyle = '#54ffe0';
  c.beginPath();
  c.arc(bx + 26, ly + 4, 3.2, 0, TAU);
  c.fill();
  c.fillStyle = '#c8fff5';
  c.font = `600 10.5px ${FONT_UI}`;
  c.textBaseline = 'middle';
  c.fillText('已访', bx + 34, ly + 4.5);

  // ◆ 未访 (warm amber-gold)
  const dx = bx + 94;
  c.fillStyle = '#ffb852';
  c.beginPath();
  c.moveTo(dx, ly + 0.4);
  c.lineTo(dx + 3.6, ly + 4);
  c.lineTo(dx, ly + 7.6);
  c.lineTo(dx - 3.6, ly + 4);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffe2b0';
  c.fillText('未访', dx + 8, ly + 4.5);

  c.restore();
}

export function renderGameFrame(c, w, h, st) {
  if (!c || !st || !st.world) return;

  // Close-orbit planetary showpiece vista
  if (st.closeup?.active) {
    renderCloseupScene(c, w, h, st, {
      renderSurveyShip,
      renderTacticalRadar,
    });
    return;
  }

  const { world, ship, camera, particles, survey, time = 0, victoryStage } = st;
  const zoom = camera?.zoom || 0.88;
  const camX = camera?.x || 0;
  const camY = camera?.y || 0;
  const shake = survey?.cameraShake || 0;
  const shakeX = shake > 0.01 ? Math.sin(time * 54) * shake * 6 : 0;
  const shakeY = shake > 0.01 ? Math.cos(time * 47) * shake * 6 : 0;

  // 1. Rich cosmic backdrop (nebulae, spiral galaxies, multi-parallax stars)
  renderStarfieldBackdrop(c, w, h, world, camera, time);

  // 2. World-space camera transform
  c.save();
  c.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
  c.scale(zoom, zoom);
  c.translate(-camX, -camY);

  const labelFilter = (wx, wy) => canShowWorldLabel(wx, wy, camera, w, h, st);

  // Hazard zones under celestial bodies & ship
  renderHazardZones(c, world, time, labelFilter);

  // Central Star + 8 Codex Celestial Bodies + Homebound Beacon
  renderCelestialBody(c, world.star, time);
  for (const b of world.bodies || []) {
    let bodyOpts = {};
    if (b.kind === 'pulsar') {
      // Attenuate long bipolar pulsar jets when pulsar body is offscreen so no stray white sticks intrude
      const sc = worldToScreen(b.x, b.y, camera, w, h);
      const maxH = victoryStage ? 290 : h;
      const offDist = Math.max(0, -sc.x, sc.x - w, -sc.y, sc.y - maxH);
      const jetScale = victoryStage && offDist > 0 ? 0 : Math.max(0, Math.min(1, 1 - offDist / 26));
      bodyOpts = { jetScale };
    }
    renderCelestialBody(c, b, time, bodyOpts);
  }
  if (world.beacon) {
    renderCelestialBody(c, world.beacon, time, {
      beaconDone: Boolean(survey?.beaconReady || survey?.beaconActivated || victoryStage),
      victoryMode: Boolean(victoryStage),
    });
  }

  // Victory converging golden-cyan warp tether beams connecting ship prow into blazing beacon core
  if (victoryStage && world.beacon) {
    renderVictoryWarpTether(c, ship, world.beacon, time);
  }

  // Deep-space anomaly sites
  if (!victoryStage) {
    renderAnomalies(c, world, time, st.selectedTarget, st.hoveredTarget, labelFilter);
  }

  // Navigation overlays, scan beams, waves, route comparisons, labels
  renderNavigationOverlay(c, w, h, st);

  // Particles (thruster wakes, flare embers, mining sparks, scan bursts)
  renderParticles(c, particles);

  // Heroic Survey Ship 「星澜号」 (bigger scale 1.75x default, or extra commanding 1.95x in victory triumph)
  renderSurveyShip(c, ship, time, victoryStage ? 1.95 : 1.75);

  c.restore();

  // 3. Subtle golden triumph bloom across upper showcase in Victory stage
  if (victoryStage) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const vg = c.createRadialGradient(w * 0.55, h * 0.17, 10, w * 0.55, h * 0.17, w * 0.52);
    vg.addColorStop(0, 'rgba(255, 224, 128, 0.16)');
    vg.addColorStop(0.55, 'rgba(84, 240, 232, 0.07)');
    vg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h * 0.45);
    c.restore();
  }

  // 4. Screen-space red-orange Danger Vignette when in hazard or high heat (P1-2)
  if (!victoryStage) {
    renderDangerVignette(c, w, h, ship.heatLevel, st.hazardInfo?.inHazard || ship.inHazard, time);
  }

  // 5. Screen-space Tactical Radar (P2-2, automatically hidden when Codex/Victory open)
  renderTacticalRadar(c, w, h, st);
}
