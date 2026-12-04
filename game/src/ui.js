// DOM HUD, Discovery Log panel, Codex modal, tooltips, and Endgame / Failure overlays.

import { CODEX_TOTAL } from './world.js';
import { estimateFuelTo } from './ship.js';
import { formatMissionTime } from './scan.js';

/** Query and bind all HUD controls and return a clean render/state UI controller. */
export function createUIController(handlers) {
  const els = {
    fuelVal: document.getElementById('hud-fuel-val'),
    fuelBar: document.getElementById('hud-fuel-bar'),
    fuelChip: document.getElementById('hud-fuel-chip'),
    oreVal: document.getElementById('hud-ore-val'),
    stardustVal: document.getElementById('hud-stardust-val'),
    codexVal: document.getElementById('hud-codex-val'),
    speedVal: document.getElementById('hud-speed-val'),
    timeVal: document.getElementById('hud-time-val'),
    logCount: document.getElementById('log-count'),
    logList: document.getElementById('log-list'),
    targetName: document.getElementById('target-name'),
    targetMeta: document.getElementById('target-meta'),
    targetHint: document.getElementById('target-hint'),
    btnScan: document.getElementById('btn-scan'),
    btnMine: document.getElementById('btn-mine'),
    btnRefine: document.getElementById('btn-refine'),
    btnCodex: document.getElementById('btn-codex'),
    btnCenter: document.getElementById('btn-center'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    banner: document.getElementById('status-banner'),
    tooltip: document.getElementById('hover-tooltip'),
    modalOverlay: document.getElementById('modal-overlay'),
    modalContent: document.getElementById('modal-content'),
  };

  els.btnScan.addEventListener('click', handlers.onScan);
  els.btnMine.addEventListener('click', handlers.onMineOrDock);
  els.btnRefine.addEventListener('click', handlers.onRefine);
  els.btnCodex.addEventListener('click', handlers.onToggleCodex);
  els.btnCenter.addEventListener('click', handlers.onCenter);
  els.btnMute.addEventListener('click', handlers.onToggleMute);
  els.btnPause.addEventListener('click', handlers.onTogglePause);

  let lastLogSignature = '';
  let toastText = '';
  let toastTimer = 0;

  /** Show a temporary crisp status banner above the bottom dock. */
  function showBanner(text, duration = 3.2, accent = 'cyan') {
    toastText = text;
    toastTimer = duration;
    els.banner.textContent = text;
    els.banner.dataset.accent = accent;
    els.banner.classList.add('visible');
  }

  /** Keep a persistent mission callout visible (e.g., Beacon Ready). */
  function setPersistentBanner(text, accent = 'gold') {
    toastText = text;
    toastTimer = 9999;
    els.banner.textContent = text;
    els.banner.dataset.accent = accent;
    els.banner.classList.add('visible');
  }

  /** Update top HUD counters, target telemetry card, discovery log, and hover tooltip. */
  function updateHUD(state, dt) {
    const { ship, survey, selectedTarget, hovered, elapsed, muted, speed } = state;

    // Top bar numeric readouts
    const fuelPct = Math.round((ship.fuel / ship.maxFuel) * 100);
    els.fuelVal.textContent = `${fuelPct}%`;
    els.fuelBar.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;
    els.fuelChip.classList.toggle('low', fuelPct <= 25);
    els.fuelChip.classList.toggle('mid', fuelPct > 25 && fuelPct <= 45);

    els.oreVal.textContent = String(Math.round(ship.ore));
    els.stardustVal.textContent = String(Math.round(ship.stardust));
    els.codexVal.textContent = `${survey.codexCount} / ${CODEX_TOTAL}`;
    els.speedVal.textContent = `${Math.round(speed)} m/s`;
    els.timeVal.textContent = formatMissionTime(elapsed);

    els.btnMute.textContent = muted ? '静音中' : '音效开';
    els.btnMute.classList.toggle('muted', muted);

    // Bottom-left target telemetry card
    if (selectedTarget) {
      const dist = Math.round(Math.hypot(selectedTarget.x - ship.x, selectedTarget.y - ship.y));
      const estFuel = estimateFuelTo(ship, selectedTarget);
      els.targetName.textContent = `${selectedTarget.name} · ${selectedTarget.subtitle}`;
      els.targetMeta.textContent = `距离 ${dist} AU  |  预计耗油 ${estFuel}%`;

      if (selectedTarget.kind === 'beacon') {
        els.targetHint.textContent =
          survey.codexCount >= CODEX_TOTAL
            ? '图鉴已集齐！靠近后按 [SPACE] 激活归雁信标'
            : `终点灯塔（图鉴 ${survey.codexCount}/${CODEX_TOTAL}，靠近可提前归航）`;
        els.btnMine.textContent = '启动信标 [Space]';
      } else if (selectedTarget.kind === 'anomaly') {
        els.targetHint.textContent = selectedTarget.resolved
          ? '异常信号已解析完毕'
          : '靠近后按 [E] 扫描解析，触发随机星海事件';
        els.btnMine.textContent = '回收异常 [Space]';
      } else {
        const scanTxt = selectedTarget.scanned ? '已录入图鉴' : '未扫描 [E]';
        const oreTxt = selectedTarget.oreLeft > 0 ? `剩余矿石 ${selectedTarget.oreLeft}` : '矿脉已采罄';
        els.targetHint.textContent = `${scanTxt} · ${oreTxt}` + (selectedTarget.canTrade ? ' · 可对接补油' : '');
        els.btnMine.textContent = selectedTarget.canTrade && selectedTarget.oreLeft <= 0
          ? '船坞补油 [Space]'
          : '采集矿石 [Space]';
      }
    } else {
      els.targetName.textContent = '自由巡航 · 点击星图天体设定航向';
      els.targetMeta.textContent = 'WASD 推进  |  Shift 制动  |  滚轮缩放';
      els.targetHint.textContent = '靠近晨曦主星外环可自动采氢补燃';
      els.btnMine.textContent = '采集/对接 [Space]';
    }

    // Refine button enabled indicator
    els.btnRefine.disabled = ship.ore < 25 || ship.fuel >= ship.maxFuel - 0.5;

    // Update Discovery Log DOM only when entries change
    const sig = survey.log.map((item) => `${item.id}:${item.highlight ? 1 : 0}`).join(',');
    if (sig !== lastLogSignature) {
      lastLogSignature = sig;
      els.logCount.textContent = `${survey.log.length} 条记录`;
      els.logList.innerHTML = survey.log
        .map(
          (item) => `
          <article class="log-entry${item.highlight ? ' is-highlight' : ''}">
            <div class="log-head">
              <span class="log-badge badge-${escapeHtml(item.badge)}">${escapeHtml(item.badge)}</span>
              <span class="log-time">${escapeHtml(item.timeStr)}</span>
            </div>
            <div class="log-title">${escapeHtml(item.title)}</div>
            <div class="log-detail">${escapeHtml(item.detail)}</div>
          </article>
        `
        )
        .join('');
    }

    // Floating hover tooltip on canvas
    if (hovered && hovered.object) {
      const obj = hovered.object;
      const dist = Math.round(Math.hypot(obj.x - ship.x, obj.y - ship.y));
      const status =
        obj.kind === 'beacon'
          ? `终点跃迁灯塔 (${survey.codexCount}/${CODEX_TOTAL})`
          : obj.kind === 'anomaly'
            ? '未解析异常信号'
            : obj.scanned
              ? `✓ 已勘测 · 矿石余量 ${obj.oreLeft}`
              : `未勘测 · 蕴藏矿石 ${obj.oreLeft}`;
      els.tooltip.innerHTML = `
        <div class="tt-name">${escapeHtml(obj.name)} <span>${escapeHtml(obj.subtitle)}</span></div>
        <div class="tt-row">距离 <b>${dist} AU</b> · ${escapeHtml(status)}</div>
        <div class="tt-sub">左键点击设为导航目标</div>
      `;
      els.tooltip.style.left = `${Math.min(window.innerWidth - 330, hovered.x + 18)}px`;
      els.tooltip.style.top = `${Math.max(72, hovered.y - 16)}px`;
      els.tooltip.classList.add('visible');
    } else {
      els.tooltip.classList.remove('visible');
    }

    // Auto-hide transient banner
    if (toastTimer > 0 && toastTimer < 9000) {
      toastTimer -= dt;
      if (toastTimer <= 0 && toastText) {
        els.banner.classList.remove('visible');
      }
    }
  }

  /** Hide any open modal overlay. */
  function closeModal() {
    els.modalOverlay.classList.remove('open');
    els.modalContent.innerHTML = '';
  }

  /** Render the 8-entry《星尘图鉴》Codex modal. */
  function openCodexModal(world, survey, onSelectBody) {
    const cards = world.bodies
      .map((b) => {
        const scanned = b.scanned;
        return `
          <div class="codex-card ${scanned ? 'scanned' : 'unscanned'}" data-body-id="${b.id}">
            <div class="codex-orb" style="background: radial-gradient(circle at 32% 32%, ${b.primaryColor}, ${b.secondaryColor}); box-shadow: 0 0 14px ${b.glowColor};"></div>
            <div class="codex-body">
              <div class="codex-title">
                <span>${escapeHtml(b.name)}</span>
                <small>${escapeHtml(b.subtitle)}</small>
                <em class="codex-tag">${scanned ? '已收录' : '待勘测'}</em>
              </div>
              <div class="codex-lore">${scanned ? escapeHtml(b.lore) : '尚未完成近距扫描，点击卡片设为星图导航目标。'}</div>
              <div class="codex-perk">${scanned ? `特性：${escapeHtml(b.trait)} · ${escapeHtml(b.perk)}` : `轨道半径：约 ${Math.round(b.orbitDist)} AU`}</div>
            </div>
          </div>
        `;
      })
      .join('');

    els.modalContent.innerHTML = `
      <div class="modal-header">
        <div>
          <h2>《星尘图鉴》· 勘测进度 ${survey.codexCount} / ${CODEX_TOTAL}</h2>
          <p>勘测全部 8 处星体可解锁飞船增益并最大化归航评级，点击任意卡片设定导航。</p>
        </div>
        <button class="btn-primary" id="modal-close-btn">关闭 [M / Esc]</button>
      </div>
      <div class="codex-grid">${cards}</div>
    `;

    els.modalOverlay.classList.add('open');
    document.getElementById('modal-close-btn').addEventListener('click', handlers.onCloseModal);
    els.modalContent.querySelectorAll('.codex-card').forEach((card) => {
      card.addEventListener('click', () => {
        onSelectBody(card.dataset.bodyId);
        handlers.onCloseModal();
      });
    });
  }

  /** Render Pause overlay with quick controls reference. */
  function openPauseModal(seed) {
    els.modalContent.innerHTML = `
      <div class="modal-center">
        <h2>远航已暂停</h2>
        <p class="modal-sub">星尘远航 · STARDUST VOYAGE（星图种子 #${seed}）</p>
        <div class="help-box">
          <div><b>WASD / 方向键</b>：推进飞行（带惯性漂移，滑行不耗油）</div>
          <div><b>Shift</b>：逆向姿态制动稳定</div>
          <div><b>鼠标滚轮 / 拖拽</b>：缩放与平移星图，<b>C</b> 键回中飞船</div>
          <div><b>点击天体</b>：设定导航航向与耗油预估</div>
          <div><b>E 键</b>：扫描附近天体或异常信号，更新图鉴与日志</div>
          <div><b>Space 键</b>：采集矿石、旧港七号补油、启动归雁信标</div>
          <div><b>F 键</b>：船载微精炼器（25 矿石 → 应急燃料）</div>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" id="pause-resume">继续远航 [Esc]</button>
          <button class="btn-secondary" id="pause-restart">重新开始本星图</button>
        </div>
      </div>
    `;
    els.modalOverlay.classList.add('open');
    document.getElementById('pause-resume').addEventListener('click', handlers.onTogglePause);
    document.getElementById('pause-restart').addEventListener('click', () => handlers.onRestart(false));
  }

  /** Render Fuel-Out Failure overlay with restart option. */
  function openFailureModal(ship, survey, elapsed) {
    els.modalContent.innerHTML = `
      <div class="modal-center">
        <div class="grade-badge grade-fail">漂流</div>
        <h2>燃料耗尽 · 孤舟失速</h2>
        <p class="modal-sub">勘测船主推进剂已归零且矿石不足以应急精炼，信号飘散在深空。</p>
        <div class="summary-grid">
          <div class="sum-card"><span>图鉴进度</span><b>${survey.codexCount} / ${CODEX_TOTAL}</b></div>
          <div class="sum-card"><span>星尘收益</span><b>${Math.round(ship.stardust)}</b></div>
          <div class="sum-card"><span>采集矿石</span><b>${survey.totalOreMined}</b></div>
          <div class="sum-card"><span>航行用时</span><b>${formatMissionTime(elapsed)}</b></div>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" id="fail-retry">重新启航</button>
          <button class="btn-secondary" id="fail-newseed">生成新星图</button>
        </div>
      </div>
    `;
    els.modalOverlay.classList.add('open');
    document.getElementById('fail-retry').addEventListener('click', () => handlers.onRestart(false));
    document.getElementById('fail-newseed').addEventListener('click', () => handlers.onRestart(true));
  }

  /** Render Endgame Victory / Beacon Scoring screen. */
  function openVictoryModal(ship, survey, elapsed, score) {
    const canKeepExploring = survey.codexCount < CODEX_TOTAL;
    els.modalContent.innerHTML = `
      <div class="modal-center">
        <div class="grade-badge grade-win">${escapeHtml(score.grade)}</div>
        <h2>归雁信标已激活 · 远航结算</h2>
        <p class="modal-sub">授予称号：<b>${escapeHtml(score.title)}</b> · 综合评分 <b>${score.total}</b></p>
        <div class="summary-grid">
          <div class="sum-card"><span>星尘图鉴</span><b>${survey.codexCount} / ${CODEX_TOTAL}</b><small>+${score.codexPoints + score.fullBonus} 分</small></div>
          <div class="sum-card"><span>星尘 / 矿石</span><b>${Math.round(ship.stardust)} / ${Math.round(ship.ore)}</b><small>资源 +${score.resourcePoints} 分</small></div>
          <div class="sum-card"><span>剩余燃料</span><b>${Math.round(ship.fuel)}%</b><small>异常事件 ${survey.totalAnomalies} 次</small></div>
          <div class="sum-card"><span>远航用时</span><b>${formatMissionTime(elapsed)}</b><small>效率 +${score.timeBonus} 分</small></div>
        </div>
        <div class="modal-actions">
          ${canKeepExploring ? '<button class="btn-secondary" id="win-continue">继续补全图鉴</button>' : ''}
          <button class="btn-primary" id="win-new">开启新星图远航</button>
          <button class="btn-secondary" id="win-replay">重玩当前星图</button>
        </div>
      </div>
    `;
    els.modalOverlay.classList.add('open');
    if (canKeepExploring) {
      document.getElementById('win-continue').addEventListener('click', handlers.onCloseModal);
    }
    document.getElementById('win-new').addEventListener('click', () => handlers.onRestart(true));
    document.getElementById('win-replay').addEventListener('click', () => handlers.onRestart(false));
  }

  return {
    updateHUD,
    showBanner,
    setPersistentBanner,
    closeModal,
    openCodexModal,
    openPauseModal,
    openFailureModal,
    openVictoryModal,
  };
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
