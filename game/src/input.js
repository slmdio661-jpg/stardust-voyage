// Keyboard & mouse controller plus smooth camera zoom/pan for the star chart.

import { getSelectableObjects } from './world.js';

export const MIN_ZOOM = 0.24;
export const MAX_ZOOM = 1.65;

/** Create camera state that can smoothly follow the ship or freely pan. */
export function createCamera(x = 410, y = -140, zoom = 0.78) {
  return {
    x,
    y,
    zoom,
    targetZoom: zoom,
    followShip: true,
    viewWidth: 1000,
    viewHeight: 800,
  };
}

/** Convert screen coordinates (relative to canvas) to world coordinates. */
export function screenToWorld(camera, sx, sy) {
  return {
    x: camera.x + (sx - camera.viewWidth * 0.5) / camera.zoom,
    y: camera.y + (sy - camera.viewHeight * 0.5) / camera.zoom,
  };
}

/** Convert world coordinates to screen coordinates (relative to canvas). */
export function worldToScreen(camera, wx, wy) {
  return {
    x: (wx - camera.x) * camera.zoom + camera.viewWidth * 0.5,
    y: (wy - camera.y) * camera.zoom + camera.viewHeight * 0.5,
  };
}

/** Pick the closest selectable celestial object under a screen point. */
export function pickWorldObject(world, camera, sx, sy) {
  const wp = screenToWorld(camera, sx, sy);
  const objects = getSelectableObjects(world);
  let best = null;
  let bestDist = Infinity;

  for (const obj of objects) {
    const hitRadius = Math.max(obj.radius + 16, 26 / camera.zoom);
    const d = Math.hypot(wp.x - obj.x, wp.y - obj.y);
    if (d <= hitRadius && d < bestDist) {
      best = obj;
      bestDist = d;
    }
  }
  return best;
}

/** Update camera zoom interpolation and optional ship-following. */
export function updateCamera(camera, ship, dt) {
  camera.zoom += (camera.targetZoom - camera.zoom) * Math.min(1, dt * 10);
  if (camera.followShip) {
    // Subtle look-ahead in direction of ship velocity
    const leadX = ship.x + ship.vx * 0.22;
    const leadY = ship.y + ship.vy * 0.22;
    const lerp = Math.min(1, dt * 6.5);
    camera.x += (leadX - camera.x) * lerp;
    camera.y += (leadY - camera.y) * lerp;
  }
}

/** Bind keyboard & pointer events to the canvas and window. */
export function attachInput(canvas, camera, getWorld, callbacks) {
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    brake: false,
  };

  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let camStartX = 0;
  let camStartY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let hoveredObject = null;

  function onKeyDown(e) {
    if (e.repeat && ['KeyE', 'Space', 'KeyM', 'Escape', 'KeyF', 'KeyC'].includes(e.code)) {
      return;
    }
    callbacks.onUserInteract();

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.up = true;
        camera.followShip = true;
        e.preventDefault();
        break;
      case 'KeyS':
      case 'ArrowDown':
        keys.down = true;
        camera.followShip = true;
        e.preventDefault();
        break;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = true;
        camera.followShip = true;
        e.preventDefault();
        break;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = true;
        camera.followShip = true;
        e.preventDefault();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        keys.brake = true;
        break;
      case 'KeyE':
        callbacks.onScan();
        e.preventDefault();
        break;
      case 'Space':
        callbacks.onMineOrDock();
        e.preventDefault();
        break;
      case 'KeyM':
        callbacks.onToggleCodex();
        e.preventDefault();
        break;
      case 'KeyF':
        callbacks.onRefine();
        e.preventDefault();
        break;
      case 'KeyC':
        camera.followShip = true;
        break;
      case 'Escape':
        callbacks.onEscape();
        e.preventDefault();
        break;
      case 'Equal':
      case 'NumpadAdd':
        camera.targetZoom = Math.min(MAX_ZOOM, camera.targetZoom * 1.18);
        break;
      case 'Minus':
      case 'NumpadSubtract':
        camera.targetZoom = Math.max(MIN_ZOOM, camera.targetZoom / 1.18);
        break;
      default:
        break;
    }
  }

  function onKeyUp(e) {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.up = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        keys.down = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        keys.brake = false;
        break;
      default:
        break;
    }
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    callbacks.onUserInteract();
    const rect = canvas.getBoundingClientRect();
    dragStartX = e.clientX - rect.left;
    dragStartY = e.clientY - rect.top;
    camStartX = camera.x;
    camStartY = camera.y;
    isDragging = true;
    dragMoved = false;
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;

    if (isDragging) {
      const dx = mouseX - dragStartX;
      const dy = mouseY - dragStartY;
      if (Math.hypot(dx, dy) > 5) {
        dragMoved = true;
        camera.followShip = false;
        camera.x = camStartX - dx / camera.zoom;
        camera.y = camStartY - dy / camera.zoom;
      }
    }

    const world = getWorld();
    hoveredObject = pickWorldObject(world, camera, mouseX, mouseY);
    canvas.style.cursor = isDragging && dragMoved ? 'grabbing' : hoveredObject ? 'pointer' : 'grab';
  }

  function onPointerUp(e) {
    if (!isDragging) return;
    isDragging = false;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (!dragMoved) {
      const picked = pickWorldObject(getWorld(), camera, sx, sy);
      if (picked) {
        callbacks.onSelectTarget(picked);
      }
    }
    canvas.style.cursor = hoveredObject ? 'pointer' : 'grab';
  }

  function onWheel(e) {
    e.preventDefault();
    callbacks.onUserInteract();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    camera.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.targetZoom * factor));
  }

  function onBlur() {
    keys.up = keys.down = keys.left = keys.right = keys.brake = false;
    isDragging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    keys,
    getHover: () => ({ object: hoveredObject, x: mouseX, y: mouseY }),
    clearHover: () => {
      hoveredObject = null;
    },
  };
}
