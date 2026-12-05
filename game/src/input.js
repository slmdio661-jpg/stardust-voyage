// Camera controller, coordinate transforms, keyboard flight/action hotkeys, and pointer handlers.
import { getSelectableBodies } from './world.js';

export const createCameraController = (x = 420, y = -150, zoom = 0.88) => ({ x, y, zoom, targetZoom: zoom, followShip: true, shakeX: 0, shakeY: 0, shakePhase: 0, minZoom: 0.22, maxZoom: 1.85 });

export function updateCameraController(cam, ship, dt, shake = 0) {
  if (!cam) return;
  const d = Math.min(0.05, Math.max(0.0001, dt || 0.016));
  cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, d * 10);
  if (cam.followShip && ship) {
    const f = Math.min(1, d * 5.6);
    cam.x += (ship.x + (ship.vx || 0) * 0.22 - cam.x) * f;
    cam.y += (ship.y + (ship.vy || 0) * 0.22 - cam.y) * f;
  }
  if (shake > 0.005) { cam.shakePhase += d * 42; cam.shakeX = Math.sin(cam.shakePhase * 1.37) * shake * 14; cam.shakeY = Math.cos(cam.shakePhase * 1.91) * shake * 11.9; }
  else { cam.shakeX = cam.shakeY = 0; }
}

export const screenToWorld = (c, w, h, sx, sy) => { const z = Math.max(0.05, c?.zoom || 1); return { x: (sx - w * 0.5) / z + (c?.x || 0), y: (sy - h * 0.5) / z + (c?.y || 0) }; };
export const worldToScreen = (c, w, h, wx, wy) => ({ x: (wx - (c?.x || 0)) * (c?.zoom || 1) + w * 0.5, y: (wy - (c?.y || 0)) * (c?.zoom || 1) + h * 0.5 });

function hitTest(world, cam, wx, wy) {
  const z = Math.max(0.22, cam?.zoom || 1);
  let best = null, bestS = Infinity;
  for (const it of getSelectableBodies(world)) {
    const hr = Math.max((it.radius || 28) * 1.28, 30 / z), d = Math.hypot(it.x - wx, it.y - wy);
    if (d <= hr && d / Math.max(24, hr) < bestS) { bestS = d / Math.max(24, hr); best = it; }
  }
  return best;
}

export function bindGameInputs(canvas, camera, getWorld, getCloseup, cb = {}) {
  const held = new Set(), drag = { active: false, moved: false, sx: 0, sy: 0, lx: 0, ly: 0 };
  const prevent = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const map = {
    KeyE: () => cb.onScan?.(), Space: () => cb.onExtractOrDock?.(), KeyF: () => cb.onRefine?.(),
    KeyV: () => cb.onToggleCloseup?.(), KeyM: () => cb.onToggleCodex?.(), KeyH: () => cb.onToggleHandbook?.(),
    KeyC: () => cb.onCenterCamera?.(), KeyP: () => cb.onTogglePause?.(), Escape: () => cb.onEscape?.(),
    Digit1: () => cb.onChoiceKey?.(0), Numpad1: () => cb.onChoiceKey?.(0), Digit2: () => cb.onChoiceKey?.(1), Numpad2: () => cb.onChoiceKey?.(1),
  };
  const ptOf = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, w: r.width || canvas.clientWidth || 960, h: r.height || canvas.clientHeight || 720 }; };

  const onKD = (ev) => {
    const t = ev.target?.tagName?.toUpperCase();
    if (t === 'INPUT' || t === 'TEXTAREA') return;
    cb.onUserGesture?.(); if (prevent.has(ev.code)) ev.preventDefault();
    held.add(ev.code); if (!ev.repeat) map[ev.code]?.();
  };
  const onKU = (ev) => held.delete(ev.code);
  const onBlur = () => { held.clear(); drag.active = false; };
  const onWheel = (ev) => {
    if (getCloseup?.()) return;
    ev.preventDefault(); cb.onUserGesture?.();
    camera.targetZoom = Math.max(camera.minZoom, Math.min(camera.maxZoom, camera.targetZoom * (ev.deltaY < 0 ? 1.13 : 1 / 1.13)));
  };
  const onDown = (ev) => {
    if (ev.button !== 0) return;
    cb.onUserGesture?.(); if (getCloseup?.()) return;
    const p = ptOf(ev); Object.assign(drag, { active: true, moved: false, sx: p.x, sy: p.y, lx: p.x, ly: p.y });
    canvas.style.cursor = 'grabbing';
  };
  const onMove = (ev) => {
    if (getCloseup?.()) { canvas.style.cursor = 'default'; return; }
    const p = ptOf(ev);
    if (drag.active) {
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) drag.moved = true;
      if (drag.moved) { camera.followShip = false; camera.x -= (p.x - drag.lx) / Math.max(0.2, camera.zoom); camera.y -= (p.y - drag.ly) / Math.max(0.2, camera.zoom); }
      drag.lx = p.x; drag.ly = p.y; return;
    }
    const wp = screenToWorld(camera, p.w, p.h, p.x, p.y), hit = hitTest(getWorld(), camera, wp.x, wp.y);
    canvas.style.cursor = hit ? 'pointer' : 'grab'; cb.onHoverTarget?.(hit);
  };
  const onUp = (ev) => {
    if (!drag.active) return;
    const moved = drag.moved; drag.active = drag.moved = false;
    if (getCloseup?.()) { canvas.style.cursor = 'default'; return; }
    const p = ptOf(ev), wp = screenToWorld(camera, p.w, p.h, p.x, p.y), hit = hitTest(getWorld(), camera, wp.x, wp.y);
    canvas.style.cursor = hit ? 'pointer' : 'grab'; if (!moved) cb.onSelectTarget?.(hit);
  };

  window.addEventListener('keydown', onKD); window.addEventListener('keyup', onKU); window.addEventListener('blur', onBlur);
  canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
  return {
    getFlightInput: () => ({ forward: held.has('KeyW') || held.has('ArrowUp'), backward: held.has('KeyS') || held.has('ArrowDown'), left: held.has('KeyA') || held.has('ArrowLeft'), right: held.has('KeyD') || held.has('ArrowRight'), brake: held.has('ShiftLeft') || held.has('ShiftRight') }),
    resetKeys: () => held.clear(),
    destroy() {
      window.removeEventListener('keydown', onKD); window.removeEventListener('keyup', onKU); window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
    },
  };
}
