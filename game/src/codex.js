/**
 * Stardust Codex System Interface for 《星尘远航 · Stardust Voyage》 v3 (P0-3 & P2-3).
 * Renders the lower-half panoramic-safe 8-body Starfield Codex archive, active bonus chip strip,
 * custom stylized CSS mini-planet emblems, and one-click navigation targeting.
 */

const SHORT_BONUS_BY_ID = {
  bailu: { label: '能耗 -10%', tone: 'cyan' },
  chisha: { label: '矿产 +20%', tone: 'amber' },
  suixing: { label: '采速 +25%', tone: 'amber' },
  canghuan: { label: '巡航补燃', tone: 'mint' },
  oldport7: { label: '船坞换油', tone: 'cyan' },
  canglan: { label: '扫描 +22%', tone: 'sky' },
  yinghuo: { label: '炼油 +25%', tone: 'amber' },
  youlan: { label: '极速 +14%', tone: 'violet' },
};

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

/**
 * Builds the reusable stylized CSS planet emblem (no external images, zero SVG network assets).
 */
export function createPlanetEmblem(body, small = false) {
  const kind = body?.kind || 'frost';
  const wrap = createEl('div', `planet-emblem planet-${kind}${small ? ' is-sm' : ''}`);
  const orb = createEl('span', 'planet-orb');
  wrap.appendChild(orb);

  if (kind === 'ringed_giant') {
    wrap.appendChild(createEl('span', 'planet-ring-accent'));
  } else if (kind === 'frost') {
    wrap.appendChild(createEl('span', 'planet-aurora-accent'));
  } else if (kind === 'lava') {
    wrap.appendChild(createEl('span', 'planet-rift-accent'));
  } else if (kind === 'pulsar') {
    wrap.appendChild(createEl('span', 'planet-jet-accent'));
  } else if (kind === 'station') {
    wrap.appendChild(createEl('span', 'planet-dock-accent'));
  } else if (kind === 'asteroid_belt') {
    wrap.appendChild(createEl('span', 'planet-rocks-accent'));
  }

  return wrap;
}

/**
 * Computes active concise codex & anomaly perk chips for the Codex header bonus bar.
 */
export function computeCodexBonuses(bodies = [], ship = null) {
  const bonuses = [];
  const seen = new Set();

  for (const b of bodies || []) {
    if (!b || !b.scanned) continue;
    const preset = SHORT_BONUS_BY_ID[b.id];
    const label = preset ? preset.label : (b.shortPerk || b.perk || '').slice(0, 10);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    bonuses.push({
      id: b.id,
      label,
      tone: preset?.tone || 'cyan',
    });
  }

  // Include compact anomaly-granted perks if present on ship
  if (Array.isArray(ship?.unlockedPerks)) {
    const bodyPerks = new Set((bodies || []).map((b) => b.perk));
    for (const rawPerk of ship.unlockedPerks) {
      if (!rawPerk || bodyPerks.has(rawPerk)) continue;
      const compact = String(rawPerk).trim();
      if (compact && !seen.has(compact)) {
        seen.add(compact);
        bonuses.push({ id: `extra_${bonuses.length}`, label: compact, tone: 'gold' });
      }
    }
  }

  return bonuses;
}

/**
 * Renders all 8 codex celestial bodies into a crisp 2-column × 4-row grid with zero clipping.
 */
export function renderCodexCards(gridEl, bodies = [], onSelectBody = null, selectedId = null) {
  if (!gridEl) return;
  gridEl.innerHTML = '';

  for (const body of bodies || []) {
    if (!body) continue;
    const scanned = Boolean(body.scanned);
    const isSelected = Boolean(selectedId && body.id === selectedId);
    const card = createEl('button', `codex-card ${scanned ? 'is-scanned' : 'is-pending'}${isSelected ? ' is-selected' : ''}`);
    card.type = 'button';
    card.dataset.bodyId = body.id || '';
    card.dataset.scanned = scanned ? 'true' : 'false';
    card.title = `点击定位并锁定「${body.name || '未知天体'}」`;
    card.setAttribute(
      'aria-label',
      `${body.name || '未知天体'} · ${body.subtitle || ''} · ${scanned ? '已收录' : '待勘测'}`,
    );

    // Left stylized planet artwork emblem (44x44)
    const emblem = createPlanetEmblem(body, false);
    card.appendChild(emblem);

    // Right information stack
    const info = createEl('div', 'codex-card-body');

    const headRow = createEl('div', 'codex-card-head');
    const titleGroup = createEl('div', 'codex-card-title-group');
    titleGroup.appendChild(createEl('span', 'codex-card-name', body.name || '未知天体'));
    titleGroup.appendChild(createEl('span', 'codex-card-sub', `· ${body.subtitle || ''}`));
    headRow.appendChild(titleGroup);

    const statusPill = createEl(
      'span',
      `codex-status-pill ${scanned ? 'is-scanned' : 'is-pending'}`,
      scanned ? '已收录 ✓' : '待勘测',
    );
    headRow.appendChild(statusPill);
    info.appendChild(headRow);

    const loreText = body.shortLore || body.lore || '';
    info.appendChild(createEl('div', 'codex-card-lore', loreText));

    const footRow = createEl('div', 'codex-card-foot');
    const perkLabel = body.perk || body.shortPerk || '待扫描解锁增益';
    footRow.appendChild(createEl('span', 'codex-card-perk', `✦ ${perkLabel}`));
    footRow.appendChild(createEl('span', 'codex-card-reward', `+${body.stardustReward || 0} 星尘`));
    info.appendChild(footRow);

    card.appendChild(info);

    card.addEventListener('click', () => {
      if (typeof onSelectBody === 'function') {
        onSelectBody(body);
      }
    });

    gridEl.appendChild(card);
  }
}

/**
 * Controller for the panoramic-safe `#codex-panel` system interface.
 */
export function createCodexPanel(dom = {}, callbacks = {}) {
  const panel = dom.panel || document.getElementById('codex-panel');
  const countBadge = dom.countBadge || document.getElementById('codex-count-badge');
  const progressFill = dom.progressFill || document.getElementById('codex-progress-fill');
  const bonusRow = dom.bonusRow || document.getElementById('codex-bonus-row');
  const grid = dom.grid || document.getElementById('codex-card-grid');
  const closeBtn = dom.closeBtn || document.getElementById('btn-codex-close');

  let openState = false;
  let activeSelectHandler = callbacks.onSelectBody || null;

  function renderBonuses(bodies, ship) {
    if (!bonusRow) return;
    bonusRow.innerHTML = '';
    bonusRow.appendChild(createEl('span', 'codex-bonus-label', '已激活增益：'));

    const list = computeCodexBonuses(bodies, ship);
    if (!list.length) {
      bonusRow.appendChild(createEl('span', 'codex-bonus-empty', '尚未解锁增益 · 前往天体按 [E] 深度扫描'));
      return;
    }

    for (const item of list.slice(0, 8)) {
      bonusRow.appendChild(createEl('span', `codex-bonus-chip tone-${item.tone}`, item.label));
    }
  }

  function refresh(world, survey, ship, selectedId = null) {
    const bodies = world?.bodies || [];
    const total = survey?.codexTotal || bodies.length || 8;
    const count = survey?.codexCount ?? bodies.filter((b) => b.scanned).length;
    const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;

    if (countBadge) countBadge.textContent = `已收录 ${count} / ${total}`;
    if (progressFill) progressFill.style.width = `${pct}%`;

    renderBonuses(bodies, ship);
    renderCodexCards(
      grid,
      bodies,
      (body) => {
        close(false);
        if (typeof activeSelectHandler === 'function') {
          activeSelectHandler(body);
        }
      },
      selectedId,
    );
  }

  function open(world, survey, ship = null, onSelectOverride = null, selectedId = null) {
    if (typeof onSelectOverride === 'function') {
      activeSelectHandler = onSelectOverride;
    } else if (typeof callbacks.onSelectBody === 'function') {
      activeSelectHandler = callbacks.onSelectBody;
    }

    refresh(world, survey, ship, selectedId);
    openState = true;
    if (panel) panel.classList.remove('hidden');
    callbacks.onVisibilityChange?.(true);
  }

  function close(notifyClose = true) {
    if (!openState && panel?.classList.contains('hidden')) return;
    openState = false;
    if (panel) panel.classList.add('hidden');
    callbacks.onVisibilityChange?.(false);
    if (notifyClose) {
      callbacks.onClose?.();
    }
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => close());
  }

  return {
    open,
    close,
    refresh,
    isOpen: () => openState,
  };
}
