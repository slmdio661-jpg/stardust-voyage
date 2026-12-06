/**
 * Victory Settlement Screen & 8/8 Codex Card Wall for 《星尘远航 · Stardust Voyage》 v3 (P0-2 & P2-3).
 * Displays the celebratory golden Homebound Beacon triumph banner, 5-column voyage settlement metrics,
 * and a zero-clipping 4×2 complete Stardust Codex archive card wall below the open upper panorama.
 */
import { createPlanetEmblem } from './codex.js';

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function formatClock(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatNumber(n) {
  return Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-US');
}

/**
 * Builds the 5-column Victory Settlement Metrics strip payload.
 */
export function buildSettlementMetrics(ship, survey, elapsed, score) {
  const codexCount = survey?.codexCount ?? 8;
  const codexTotal = survey?.codexTotal ?? 8;
  const timeText = formatClock(elapsed);
  const rawDistance = Number(ship?.distanceTraveled);
  const distanceKm = Number.isFinite(rawDistance) && rawDistance > 0
    ? Math.round(rawDistance)
    : Math.max(1200, Math.round((elapsed || 0) * 20));
  const stardust = Math.round(ship?.stardust || 0);
  const ore = Math.round(ship?.ore || 0);
  const fuel = Math.round(ship?.fuel || 0);
  const anomalies = survey?.totalAnomalies || 0;

  return [
    {
      key: 'codex',
      label: '图鉴收录',
      value: `${codexCount} / ${codexTotal}`,
      accent: 'gold',
    },
    {
      key: 'time',
      label: '总用时',
      value: timeText,
      accent: 'cyan',
    },
    {
      key: 'distance',
      label: '总航程',
      value: `${formatNumber(distanceKm)} km`,
      accent: 'sky',
    },
    {
      key: 'resources',
      label: '资源结算',
      value: `${formatNumber(stardust)} 星尘 · ${formatNumber(ore)} 矿石`,
      accent: 'amber',
    },
    {
      key: 'fuel',
      label: '余燃 / 异常',
      value: `${fuel}% 燃料 · ${anomalies} 抉择`,
      accent: 'mint',
    },
  ];
}

/**
 * Renders all 8 codex celestial bodies in a crisp 4 columns × 2 rows victory archive wall with zero clipping.
 */
export function renderVictoryCardWall(wallEl, bodies = []) {
  if (!wallEl) return;
  wallEl.innerHTML = '';

  for (const body of bodies || []) {
    if (!body) continue;
    const card = createEl('div', 'victory-card');
    card.dataset.bodyId = body.id || '';

    const head = createEl('div', 'victory-card-head');
    head.appendChild(createPlanetEmblem(body, true));

    const titleWrap = createEl('div', 'victory-card-titles');
    titleWrap.appendChild(createEl('div', 'victory-card-name', body.name || '未知天体'));
    titleWrap.appendChild(createEl('div', 'victory-card-sub', body.subtitle || ''));
    head.appendChild(titleWrap);

    head.appendChild(createEl('span', 'victory-card-check', '✓'));
    card.appendChild(head);

    const lore = body.shortLore || body.lore || '';
    card.appendChild(createEl('div', 'victory-card-lore', lore));

    const perkText = body.shortPerk || body.perk || '星域增益已激活';
    const perkRow = createEl('div', 'victory-card-perk');
    perkRow.style.display = 'flex';
    perkRow.style.alignItems = 'center';
    perkRow.style.justifyContent = 'space-between';
    perkRow.style.gap = '6px';

    const perkLabel = createEl('span', 'victory-card-perk-text', `✦ ${perkText}`);
    perkLabel.style.overflow = 'hidden';
    perkLabel.style.textOverflow = 'ellipsis';
    perkLabel.style.whiteSpace = 'nowrap';
    perkRow.appendChild(perkLabel);

    if (body.stardustReward) {
      const rewardChip = createEl('span', 'victory-card-reward', `+${body.stardustReward} 星尘`);
      rewardChip.style.flexShrink = '0';
      rewardChip.style.color = '#7ef6eb';
      rewardChip.style.fontFamily = 'var(--font-mono)';
      rewardChip.style.fontSize = '10px';
      rewardChip.style.fontWeight = '700';
      perkRow.appendChild(rewardChip);
    }

    card.appendChild(perkRow);

    wallEl.appendChild(card);
  }
}

/**
 * Populates and reveals the `#victory-banner` and `#victory-panel` settlement experience.
 */
export function renderVictorySettlement(dom = {}, state = {}, score = null, callbacks = {}) {
  const banner = dom.banner || document.getElementById('victory-banner');
  const panel = dom.panel || document.getElementById('victory-panel');
  const rankTitle = dom.rankTitle || document.getElementById('victory-rank-title');
  const scorePill = dom.scorePill || document.getElementById('victory-score-pill');
  const metricsGrid = dom.metricsGrid || document.getElementById('victory-metrics-grid');
  const wallTitle = dom.wallTitle || document.getElementById('victory-wall-title');
  const cardWall = dom.cardWall || document.getElementById('victory-card-wall');
  const restartBtn = dom.restartBtn || document.getElementById('btn-victory-restart');

  const ship = state?.ship || {};
  const survey = state?.survey || {};
  const bodies = state?.world?.bodies || state?.bodies || [];
  const elapsed = state?.elapsed || 0;
  const resolvedScore = score || { total: 4280, rank: 'S · 星海拓荒者' };

  if (banner) {
    banner.textContent = '✦ 归雁信标已点亮 · 跃迁归航达成 ✦';
    banner.classList.remove('hidden');
  }

  if (rankTitle) {
    rankTitle.textContent = `★ 远航胜利结算 · 综合评级 ${resolvedScore.rank || 'S · 星海拓荒者'}`;
  }

  if (scorePill) {
    scorePill.textContent = `总评 ${formatNumber(resolvedScore.total)} 分`;
  }

  const metrics = buildSettlementMetrics(ship, survey, elapsed, resolvedScore);
  if (metricsGrid) {
    metricsGrid.innerHTML = '';
    for (const m of metrics) {
      const cell = createEl('div', `victory-metric accent-${m.accent}`);
      cell.appendChild(createEl('div', 'victory-metric-label', m.label));
      cell.appendChild(createEl('div', 'victory-metric-value', m.value));
      metricsGrid.appendChild(cell);
    }
  }

  const count = survey?.codexCount ?? bodies.filter((b) => b.scanned).length;
  const total = survey?.codexTotal ?? (bodies.length || 8);
  if (wallTitle) {
    wallTitle.textContent = `《星尘图鉴》${count}/${total} 完整档案墙 · 全增益已激活`;
  }

  renderVictoryCardWall(cardWall, bodies);

  if (restartBtn) {
    restartBtn.onclick = () => {
      if (typeof callbacks.onRestart === 'function') {
        callbacks.onRestart();
      }
    };
  }

  if (panel) {
    panel.classList.remove('hidden');
  }

  return metrics;
}
