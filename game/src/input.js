/**
 * 《星尘远航 · Stardust Voyage》 v3 — Camera Controller & Input Bindings
 *
 * Provides smooth ship-following camera dynamics, screen/world coordinate
 * transforms, celestial hit-testing, keyboard flight & action hotkeys,
 * mouse wheel zoom, drag panning, click targeting, and pointer hover state.
 */

import { getSelectableBodies } from './world.js';

const PREVENT_DEFAULT_KEYS = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Create a camera state centered at `(x, y)` with smooth zoom and shake tracking.
 */
export function createCameraController(x = 420, y = -150, zoom = 0.88) {
  return {
    x,
    y,
    zoom,
    targetZoom: zoom,
    followShip: true,
    shakeX: 0,
    shakeY: 0,
    shakePhase: 0,
    minZoom: 0.22,
    maxZoom: 1.85,
  };
}

/**
 * Smoothly interpolate zoom, ship lead-following offset, and impact shake.
 */
export function updateCameraController(cam, ship, dt, shake = 0) {
  if (!cam) return;
  const stepDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));

  cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, stepDt * 10);

  if (cam.followShip && ship) {
    const leadX = ship.x + (ship.vx || 0) * 0.22;
    const leadY = ship.y + (ship.vy || 0) * 0.22;
    const followRate = Math.min(1, stepDt * 5.6);
    cam.x += (leadX - cam.x) * followRate;
    cam.y += (leadY - cam.y) * followRate;
  }

  if (shake > 0.005) {
    cam.shakePhase += stepDt * 42;
    cam.shakeX = Math.sin(cam.shakePhase * 1.37) * shake * 14;
    cam.shakeY = Math.cos(cam.shakePhase * 1.91) * shake * 11.9;
  } else {
    cam.shakeX = 0;
    cam.shakeY = 0;
  }
}

/**
 * Convert canvas pixel coordinates `(sx, sy)` into world coordinates.
 */
export function screenToWorld(cam, w, h, sx, sy) {
  const safeZoom = Math.max(0.05, cam?.zoom || 1);
  return {
    x: (sx - w * 0.5) / safeZoom + (cam?.x || 0),
    y: (sy - h * 0.5) / safeZoom + (cam?.y || 0),
  };
}

/**
 * Convert world coordinates `(wx, wy)` into canvas pixel coordinates.
 */
export function worldToScreen(cam, w, h, wx, wy) {
  const zoom = cam?.zoom || 1;
  return {
    x: (wx - (cam?.x || 0)) * zoom + w * 0.5,
    y: (wy - (cam?.y || 0)) * zoom + h * 0.5,
  };
}

/**
 * Locate the closest selectable celestial body, anomaly, star, or beacon under `(wx, wy)`.
 */
function pickSelectableAt(world, cam, wx, wy) {
  const zoom = Math.max(0.22, cam?.zoom || 1);
  let bestTarget = null;
  let bestNormalizedDist = Infinity;

  for (const item of getSelectableBodies(world)) {
    const hitRadius = Math.max((item.radius || 28) * 1.28, 30 / zoom);
    const dist = Math.hypot(item.x - wx, item.y - wy);
    if (dist <= hitRadius) {
      const normalized = dist / Math.max(24, hitRadius);
      if (normalized < bestNormalizedDist) {
        bestNormalizedDist = normalized;
        bestTarget = item;
      }
    }
  }

  return bestTarget;
}

/**
 * Attach all keyboard, wheel, pointer drag, click, and hover listeners for gameplay.
 * Returns `{ getFlightInput, resetKeys, destroy }`.
 */
export function bindGameInputs(canvas, camera, getWorld, getCloseup, callbacks = {}) {
  const heldKeys = new Set();
  const dragState = {
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
  };

  const hotkeyActions = {
    KeyE: () => callbacks.onScan?.(),
    Space: () => callbacks.onExtractOrDock?.(),
    KeyF: () => callbacks.onRefine?.(),
    KeyV: () => callbacks.onToggleCloseup?.(),
    KeyM: () => callbacks.onToggleCodex?.(),
    KeyH: () => callbacks.onToggleHandbook?.(),
    KeyC: () => callbacks.onCenterCamera?.(),
    KeyP: () => callbacks.onTogglePause?.(),
    Escape: () => callbacks.onEscape?.(),
    Digit1: () => callbacks.onChoiceKey?.(0),
    Numpad1: () => callbacks.onChoiceKey?.(0),
    Digit2: () => callbacks.onChoiceKey?.(1),
    Numpad2: () => callbacks.onChoiceKey?.(1),
  };

  function pointerToCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      w: rect.width || canvas.clientWidth || 972,
      h: rect.height || canvas.clientHeight || 746,
    };
  }

  function handleKeyDown(event) {
    const tag = event.target?.tagName?.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    callbacks.onUserGesture?.();
    if (PREVENT_DEFAULT_KEYS.has(event.code)) {
      event.preventDefault();
    }

    heldKeys.add(event.code);
    if (!event.repeat) {
      const action = hotkeyActions[event.code];
      if (action) action();
    }
  }

  function handleKeyUp(event) {
    heldKeys.delete(event.code);
  }

  function handleWindowBlur() {
    heldKeys.clear();
    dragState.active = false;
    dragState.moved = false;
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      handleWindowBlur();
    }
  }

  function handleWheel(event) {
    if (getCloseup?.() || callbacks.isCameraLocked?.()) return;
    event.preventDefault();
    callbacks.onUserGesture?.();

    const zoomFactor = event.deltaY < 0 ? 1.13 : 1 / 1.13;
    const clamped = Math.max(
      camera.minZoom,
      Math.min(camera.maxZoom, camera.targetZoom * zoomFactor),
    );
    camera.targetZoom = clamped;
  }

  function handlePointerDown(event) {
    if (event.button !== 0) return;
    callbacks.onUserGesture?.();
    if (getCloseup?.() || callbacks.isCameraLocked?.()) return;

    const pt = pointerToCanvas(event);
    dragState.active = true;
    dragState.moved = false;
    dragState.startX = pt.x;
    dragState.startY = pt.y;
    dragState.lastX = pt.x;
    dragState.lastY = pt.y;
    canvas.style.cursor = 'grabbing';
  }

  function handlePointerMove(event) {
    if (getCloseup?.() || callbacks.isCameraLocked?.()) {
      canvas.style.cursor = 'default';
      return;
    }

    const pt = pointerToCanvas(event);
    if (dragState.active) {
      if (Math.hypot(pt.x - dragState.startX, pt.y - dragState.startY) > 6) {
        dragState.moved = true;
      }
      if (dragState.moved) {
        const invZoom = 1 / Math.max(0.2, camera.zoom);
        camera.followShip = false;
        camera.x -= (pt.x - dragState.lastX) * invZoom;
        camera.y -= (pt.y - dragState.lastY) * invZoom;
      }
      dragState.lastX = pt.x;
      dragState.lastY = pt.y;
      return;
    }

    const worldPt = screenToWorld(camera, pt.w, pt.h, pt.x, pt.y);
    const hovered = pickSelectableAt(getWorld(), camera, worldPt.x, worldPt.y);
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    callbacks.onHoverTarget?.(hovered);
  }

  function handlePointerUp(event) {
    if (!dragState.active) return;
    const wasDragged = dragState.moved;
    dragState.active = false;
    dragState.moved = false;

    if (getCloseup?.()) {
      canvas.style.cursor = 'default';
      return;
    }

    const pt = pointerToCanvas(event);
    const worldPt = screenToWorld(camera, pt.w, pt.h, pt.x, pt.y);
    const hit = pickSelectableAt(getWorld(), camera, worldPt.x, worldPt.y);
    canvas.style.cursor = hit ? 'pointer' : 'grab';

    if (!wasDragged) {
      callbacks.onSelectTarget?.(hit);
    }
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleWindowBlur);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  canvas.addEventListener('wheel', handleWheel, { passive: false });
  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handleWindowBlur);

  return {
    getFlightInput() {
      return {
        forward: heldKeys.has('KeyW') || heldKeys.has('ArrowUp'),
        backward: heldKeys.has('KeyS') || heldKeys.has('ArrowDown'),
        left: heldKeys.has('KeyA') || heldKeys.has('ArrowLeft'),
        right: heldKeys.has('KeyD') || heldKeys.has('ArrowRight'),
        brake: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
      };
    },

    resetKeys() {
      heldKeys.clear();
    },

    destroy() {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handleWindowBlur);
    },
  };
}
