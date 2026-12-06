// HUD controller for 《星尘远航 · Stardust Voyage》 v3: topbar chips, Next Objective bar, Discovery Log, Target Dock, Anomaly Card, Codex Panel, Victory Panel, and Modals.
import { CODEX_TOTAL, worldUnitsToKm } from './world.js';
import { ONBOARD_REFINE_ORE_COST, STATION_REFINE_ORE_COST } from './ship.js';
import { formatMissionTime } from './scan.js';
import { createCodexPanel } from './codex.js';
import { renderVictorySettlement } from './victory.js';

const COMPACT_PERK_LABELS = {
  '星图巡航持续补燃': '巡航补燃',
  '可按空格以矿石低价换油': '船坞换油',
  '矿石炼油产量 +25%': '炼油 +25%',
  '飞船航速上限 +14%': '航速 +14%',
};

function formatCompactPerk(perkText) {
  const stripped = perkText.includes('：') ? perkText.split('：')[1] : perkText;
  return COMPACT_PERK_LABELS[stripped] || stripped;
}

function normalizeObjectiveTone(tone) {
  if (tone === 'amber') return 'warning';
  if (tone === 'cyan') return 'info';
  return tone || 'info';
}

function byId(id) {
  return document.getElementById(id);
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

/**
 * Fallback Next Objective computation when st.nextObjective is not pre-populated.
 */
function deriveFallbackObjective(st) {
  const { ship, world, survey, selectedTarget, activeAnomalyEvent, status } = st || {};
  if (!ship || !world) {
    return { text: '下一步：启航勘测星区天体 · 按 [E] 扫描', tone: 'info' };
  }
  if (status === 'victory' || survey?.beaconActivated) {
    return { text: '下一步：归雁信标已点亮 · 远航达成', tone: 'gold' };
  }
  if (activeAnomalyEvent && !activeAnomalyEvent.resolved) {
    return { text: `下一步：处理异常「${activeAnomalyEvent.name}」 · 按 [1]/[2]`, tone: 'warning' };
  }

  const beacon = world.beacon;
  if ((survey?.beaconReady || (survey?.codexCount || 0) >= CODEX_TOTAL) && beacon) {
    const rawDist = Math.hypot(beacon.x - ship.x, beacon.y - ship.y);
    const dist = worldUnitsToKm(rawDist);
    if (rawDist <= Math.max(beacon.mineRadius || 215, 230)) {
      return { text: '下一步：已抵「归雁信标」 · 按 [Space] 跃迁归航', tone: 'gold' };
    }
    return { text: `下一步：前往「归雁信标」 ${dist} km · 按 [Space] 跃迁`, tone: 'gold' };
  }

  let focus = selectedTarget && selectedTarget.codex && !selectedTarget.scanned ? selectedTarget : null;
  if (!focus) {
    let bestD = Infinity;
    for (const b of world.bodies || []) {
      if (!b.codex || b.scanned) continue;
      const d = Math.hypot(b.x - ship.x, b.y - ship.y);
      if (d < bestD) {
        bestD = d;
        focus = b;
      }
    }
  }
  if (focus) {
    const rawDist = Math.hypot(focus.x - ship.x, focus.y - ship.y);
    const distKm = worldUnitsToKm(rawDist);
    if (rawDist <= (focus.scanRadius || 220) * (ship.scanRangeMult || 1)) {
      return { text: `下一步：已抵「${focus.name}」 · 按 [E] 深度扫描`, tone: 'discovery' };
    }
    return { text: `下一步：前往「${focus.name}」 ${distKm} km · 按 [E] 扫描`, tone: 'info' };
  }
  return { text: '下一步：探索未知星域并收集星尘与矿石', tone: 'info' };
}

export function createHudController(handlers = {}) {
  const dom = {
    fuelVal: byId('chip-fuel-val'),
    fuelBar: byId('chip-fuel-bar'),
    fuelChip: byId('chip-fuel'),
    oreVal: byId('chip-ore-val'),
    stardustVal: byId('chip-stardust-val'),
    codexVal: byId('chip-codex-val'),
    codexChip: byId('chip-codex'),
    btnCodex: byId('btn-codex'),
    btnCenter: byId('btn-center'),
    btnHandbook: byId('btn-handbook'),
    btnAudio: byId('btn-audio'),
    btnPause: byId('btn-pause'),

    statusBanner: byId('status-banner'),
    victoryBanner: byId('victory-banner'),
    anomalyCard: byId('anomaly-choice-card'),
    anomalyTag: byId('anomaly-event-tag'),
    anomalyTitle: byId('anomaly-event-title'),
    anomalySummary: byId('anomaly-event-summary'),
    anomalyChoices: byId('anomaly-choices-list'),

    targetDock: byId('target-dock'),
    dockName: byId('dock-target-name'),
    dockSub: byId('dock-target-sub'),
    dockDist: byId('dock-target-dist'),
    dockMeta: byId('dock-target-meta'),
    btnDockScan: byId('btn-dock-scan'),
    btnDockExtract: byId('btn-dock-extract'),
    btnDockCloseup: byId('btn-dock-closeup'),
    btnDockRefine: byId('btn-dock-refine'),

    missionClock: byId('mission-clock'),
    nextObjBar: byId('next-objective-bar'),
    nextObjText: byId('next-objective-text'),
    perkStrip: byId('perk-strip'),
    logList: byId('log-list'),

    codexPanel: byId('codex-panel'),
    victoryPanel: byId('victory-panel'),
    modalOverlay: byId('modal-overlay'),
    modalTitle: byId('modal-title'),
    modalBody: byId('modal-body'),
    modalFooter: byId('modal-footer'),
    btnModalClose: byId('btn-modal-close'),
  };

  let lastState = null;
  let bannerText = '';
  let bannerTone = 'info';
  let victoryOpen = false;
  let activeModalKind = null;
  let lastLogSignature = '';
  let lastPerkSignature = '';

  function syncOverlayVisibility() {
    const fullLowerOpen = codexPanel.isOpen() || victoryOpen;

    if (dom.targetDock) {
      dom.targetDock.classList.toggle('hidden', fullLowerOpen);
    }

    if (dom.statusBanner) {
      const showBanner = Boolean(bannerText) && !fullLowerOpen;
      dom.statusBanner.classList.toggle('hidden', !showBanner);
    }

    if (dom.victoryBanner) {
      dom.victoryBanner.classList.toggle('hidden', !victoryOpen);
    }

    if (dom.anomalyCard) {
      const hasPendingAnomaly = Boolean(
        lastState?.activeAnomalyEvent && !lastState.activeAnomalyEvent.resolved,
      );
      dom.anomalyCard.classList.toggle('hidden', fullLowerOpen || !hasPendingAnomaly);
    }
  }

  const codexPanel = createCodexPanel(
    {
      panel: dom.codexPanel,
      countBadge: byId('codex-count-badge'),
      progressFill: byId('codex-progress-fill'),
      bonusRow: byId('codex-bonus-row'),
      grid: byId('codex-card-grid'),
      closeBtn: byId('btn-codex-close'),
    },
    {
      onSelectBody: (body) => handlers.onSelectTarget?.(body),
      onVisibilityChange: () => syncOverlayVisibility(),
      onClose: () => handlers.onCloseModal?.(),
    },
  );

  function setBanner(text = '', tone = 'info') {
    bannerText = String(text || '');
    bannerTone = tone || 'info';
    if (dom.statusBanner) {
      dom.statusBanner.textContent = bannerText;
      dom.statusBanner.className = `status-banner tone-${bannerTone}`;
    }
    syncOverlayVisibility();
  }

  function setAudioMuted(muted) {
    if (!dom.btnAudio) return;
    dom.btnAudio.textContent = muted ? '静音' : '音效';
    dom.btnAudio.classList.toggle('is-muted', Boolean(muted));
  }

  function openAnomalyChoice(anomaly, onChoose) {
    if (!anomaly || !dom.anomalyCard) return;
    if (dom.anomalyTag) {
      dom.anomalyTag.textContent = anomaly.eventTag || (anomaly.highRisk ? '高危抉择事件' : '深空异常抉择');
      dom.anomalyTag.className = `anomaly-tag ${anomaly.highRisk ? 'is-high' : 'is-normal'}`;
    }
    if (dom.anomalyTitle) {
      dom.anomalyTitle.textContent = anomaly.eventTitle || anomaly.name;
    }
    if (dom.anomalySummary) {
      dom.anomalySummary.textContent = anomaly.eventSummary || '';
    }
    if (dom.anomalyChoices) {
      dom.anomalyChoices.innerHTML = '';
      (anomaly.choices || []).forEach((ch, idx) => {
        const btn = createEl('button', `anomaly-choice-btn accent-${ch.accent || 'cyan'}`);
        btn.type = 'button';

        const keyBadge = createEl('span', 'choice-key', `[${ch.key || idx + 1}]`);
        const content = createEl('div', 'choice-copy');
        content.appendChild(createEl('div', 'choice-label', ch.label || '执行方案'));
        content.appendChild(createEl('div', 'choice-hint', ch.effectHint || ''));

        btn.appendChild(keyBadge);
        btn.appendChild(content);
        btn.addEventListener('click', () => {
          if (typeof onChoose === 'function') onChoose(idx);
          else handlers.onChooseAnomaly?.(idx);
        });
        dom.anomalyChoices.appendChild(btn);
      });
    }

    if (!codexPanel.isOpen() && !victoryOpen) {
      dom.anomalyCard.classList.remove('hidden');
    }
  }

  function closeAnomalyChoice() {
    if (dom.anomalyCard) dom.anomalyCard.classList.add('hidden');
  }

  function openCodexPanel(world, survey, shipOrSelect = null, maybeSelect = null) {
    const isFn = typeof shipOrSelect === 'function';
    const ship = isFn ? lastState?.ship : (shipOrSelect || lastState?.ship);
    const onSelect = isFn ? shipOrSelect : maybeSelect;

    closeModalOverlayOnly();
    if (victoryOpen) closeVictoryPanel();
    codexPanel.open(
      world || lastState?.world,
      survey || lastState?.survey,
      ship,
      onSelect,
      lastState?.selectedTarget?.id || null,
    );
    syncOverlayVisibility();
  }

  function closeCodexPanel() {
    codexPanel.close();
    syncOverlayVisibility();
  }

  function openVictoryPanel(arg1, arg2, arg3, arg4) {
    closeModalOverlayOnly();
    if (codexPanel.isOpen()) codexPanel.close();
    closeAnomalyChoice();

    let statePayload;
    let scorePayload;
    let cbPayload;

    if (arg1 && (arg1.world || arg1.ship || arg1.survey)) {
      statePayload = arg1;
      scorePayload = arg2;
      cbPayload = arg3 || {};
    } else {
      statePayload = {
        world: lastState?.world,
        ship: arg1 || lastState?.ship,
        survey: arg2 || lastState?.survey,
        elapsed: typeof arg3 === 'number' ? arg3 : (lastState?.elapsed || 0),
      };
      scorePayload = arg4;
      cbPayload = {};
    }

    victoryOpen = true;
    renderVictorySettlement(
      {
        banner: dom.victoryBanner,
        panel: dom.victoryPanel,
        rankTitle: byId('victory-rank-title'),
        scorePill: byId('victory-score-pill'),
        metricsGrid: byId('victory-metrics-grid'),
        wallTitle: byId('victory-wall-title'),
        cardWall: byId('victory-card-wall'),
        restartBtn: byId('btn-victory-restart'),
      },
      statePayload,
      scorePayload,
      {
        onRestart: () => {
          closeVictoryPanel();
          if (typeof cbPayload.onRestart === 'function') cbPayload.onRestart();
          else handlers.onRestart?.();
        },
      },
    );
    syncOverlayVisibility();
  }

  function closeVictoryPanel() {
    victoryOpen = false;
    if (dom.victoryPanel) dom.victoryPanel.classList.add('hidden');
    if (dom.victoryBanner) dom.victoryBanner.classList.add('hidden');
    syncOverlayVisibility();
  }

  function openModalBox(kind, title, buildBody, footerButtons = []) {
    if (codexPanel.isOpen()) codexPanel.close(false);
    activeModalKind = kind;
    if (dom.modalTitle) dom.modalTitle.textContent = title;
    if (dom.btnModalClose) {
      dom.btnModalClose.classList.toggle('hidden', kind === 'failure');
    }
    if (dom.modalBody) {
      dom.modalBody.innerHTML = '';
      buildBody(dom.modalBody);
    }
    if (dom.modalFooter) {
      dom.modalFooter.innerHTML = '';
      for (const spec of footerButtons) {
        const btn = createEl('button', `modal-btn ${spec.primary ? 'is-primary' : ''}`, spec.label);
        btn.type = 'button';
        btn.addEventListener('click', spec.onClick);
        dom.modalFooter.appendChild(btn);
      }
    }
    if (dom.modalOverlay) dom.modalOverlay.classList.remove('hidden');
  }

  function closeModalOverlayOnly() {
    activeModalKind = null;
    if (dom.btnModalClose) dom.btnModalClose.classList.remove('hidden');
    if (dom.modalOverlay) dom.modalOverlay.classList.add('hidden');
  }

  function closeModal() {
    const hadCodex = codexPanel.isOpen();
    closeModalOverlayOnly();
    if (hadCodex) codexPanel.close(false);
    syncOverlayVisibility();
  }

  function closeAllOverlays() {
    closeModalOverlayOnly();
    codexPanel.close(false);
    closeVictoryPanel();
    closeAnomalyChoice();
    lastLogSignature = '';
    lastPerkSignature = '';
    syncOverlayVisibility();
  }

  function openHandbookModal() {
    openModalBox(
      'handbook',
      '星澜号 · 远航勘测手册',
      (body) => {
        const sections = [
          {
            h: '核心任务目标',
            p: '驾驶「星澜号」探索星区 8 处代表性天体，按 [E] 完成深度扫描录入《星尘图鉴》；集齐 8/8 图鉴后前往外环「归雁信标」按 [Space] 启动跃迁归航。',
          },
          {
            h: '能源与矿石循环',
            p: '靠近「晨曦主星」日冕采氢圈可免费自动补燃；靠近行星或小行星带按 [Space] 采矿；按 [F] 随时将矿石精炼为燃料，或在「旧港七号」船坞以优惠比例换油。',
          },
          {
            h: '危险星区与异常抉择',
            p: '点击任意天体可自动对比「直穿危险区」与「安全绕行」的预估耗油。扫描高危异常信号后按 [1] 或 [2] 在即时补给与永久星舰增益间做出抉择。',
          },
          {
            h: '快捷操作一览',
            p: 'WASD / 方向键推进转向 · Shift 制动 · E 深度扫描 · Space 采矿/船坞/信标跃迁 · V 近轨特写 · F 矿石炼油 · M 星尘图鉴 · C 镜头居中 · H 手册 · P/Esc 暂停。',
          },
        ];
        for (const s of sections) {
          const card = createEl('div', 'handbook-block');
          card.appendChild(createEl('h4', '', s.h));
          card.appendChild(createEl('p', '', s.p));
          body.appendChild(card);
        }
      },
      [{ label: '返回航行 [Esc]', primary: true, onClick: () => { closeModal(); handlers.onCloseModal?.(); } }],
    );
  }

  function openPauseModal(seed = 7) {
    openModalBox(
      'pause',
      '远航已暂停',
      (body) => {
        body.appendChild(createEl('p', 'modal-lead', `当前星区种子：#${seed} · 所有星体坐标、危险星区与异常信号均为确定性生成。`));
        body.appendChild(createEl('p', 'modal-note', '可随时按 [P] 或 [Esc] 继续当前远航，或重新初始化星澜号状态开启全新航次。'));
      },
      [
        { label: '继续远航 [Esc]', primary: true, onClick: () => { closeModal(); handlers.onCloseModal?.(); } },
        { label: '重新起航', primary: false, onClick: () => { closeAllOverlays(); handlers.onRestart?.(); } },
      ],
    );
  }

  function openFailureModal(ship, survey, elapsed) {
    openModalBox(
      'failure',
      '液氢燃料耗尽 · 飞船搁浅',
      (body) => {
        body.appendChild(createEl('p', 'modal-lead', '推进舱燃料归零且船舱矿石不足以完成舰载炼油，本次深空勘测被迫中止。'));
        const summary = createEl('div', 'failure-stats');
        summary.appendChild(createEl('span', '', `图鉴收录：${survey?.codexCount || 0} / ${CODEX_TOTAL}`));
        summary.appendChild(createEl('span', '', `航行用时：${formatMissionTime(elapsed)}`));
        summary.appendChild(createEl('span', '', `累计星尘：${Math.round(ship?.stardust || 0)}`));
        body.appendChild(summary);
      },
      [{ label: '重新启航', primary: true, onClick: () => { closeAllOverlays(); handlers.onRestart?.(); } }],
    );
  }

  function updateTargetDock(st) {
    const { ship, selectedTarget, nearestInteractable, routeInfo, closeup, survey } = st;
    const focus = closeup?.active ? closeup.body : (selectedTarget || nearestInteractable?.target);
    if (!focus) return;

    const rawDist = Math.hypot((focus.x || 0) - (ship?.x || 0), (focus.y || 0) - (ship?.y || 0));
    const distKm = worldUnitsToKm(rawDist);

    if (dom.dockName) dom.dockName.textContent = focus.name || '未知目标';
    if (dom.dockSub) dom.dockSub.textContent = focus.subtitle || '';
    if (dom.dockDist) {
      dom.dockDist.textContent = closeup?.active ? `轨高 ${closeup.altitudeKm || 42} km` : `${distKm} km`;
    }

    if (dom.dockMeta) {
      if (closeup?.active) {
        dom.dockMeta.textContent = focus.surfaceInfo || focus.trait || '近轨光谱观测中';
      } else if (routeInfo?.hasDetour) {
        dom.dockMeta.textContent = `直穿 ${routeInfo.directFuel}% 油 · 安全绕行 ${routeInfo.detourFuel}% 油`;
      } else if (focus.kind === 'beacon') {
        dom.dockMeta.textContent = survey?.beaconReady
          ? '8/8 图鉴共振就绪 · 靠近按 [Space] 跃迁归航'
          : `需收录 8/8 图鉴激活（当前 ${survey?.codexCount || 0}/8）`;
      } else if (focus.kind === 'anomaly') {
        dom.dockMeta.textContent = focus.resolved
          ? '✓ 异常信号已归档'
          : `${focus.riskLabel || '深空异常信号'} · 靠近按 [E] 破译`;
      } else if (focus.codex) {
        const oreText = (focus.oreLeft || 0) > 0 ? `富矿 ${focus.oreLeft}` : '富矿已采尽';
        dom.dockMeta.textContent = `${focus.scanned ? '✓ 已录入图鉴' : '待扫描录入'} · ${oreText} · ${focus.shortPerk || focus.perk || ''}`;
      } else {
        dom.dockMeta.textContent = focus.surfaceInfo || focus.riskLabel || focus.lore || '';
      }
    }

    // Highlight actionable buttons
    const reach = nearestInteractable && nearestInteractable.target?.id === focus.id ? nearestInteractable : null;
    if (dom.btnDockScan) {
      dom.btnDockScan.classList.toggle('is-ready', Boolean(reach?.canScan || (closeup?.active && !focus.scanned)));
    }
    if (dom.btnDockExtract) {
      const label = reach?.canBeacon
        ? '[Space] 跃迁'
        : reach?.canDock
          ? '[Space] 船坞换油'
          : '[Space] 采矿';
      dom.btnDockExtract.textContent = label;
      dom.btnDockExtract.classList.toggle('is-ready', Boolean(reach?.canMine || reach?.canDock || reach?.canBeacon));
    }
    if (dom.btnDockCloseup) {
      dom.btnDockCloseup.textContent = closeup?.active ? '[V] 返回星图' : '[V] 近轨';
      dom.btnDockCloseup.classList.toggle('is-ready', Boolean(closeup?.active || reach?.canCloseup));
    }
    if (dom.btnDockRefine) {
      const requiredOre = reach?.canDock ? STATION_REFINE_ORE_COST : ONBOARD_REFINE_ORE_COST;
      const canRefine = (ship?.ore || 0) >= requiredOre && (ship?.fuel || 0) < (ship?.maxFuel || 100) - 0.5;
      dom.btnDockRefine.classList.toggle('is-ready', canRefine);
    }
  }

  function updateLogAndPerks(st) {
    const { ship, survey, elapsed } = st;

    if (dom.missionClock) {
      dom.missionClock.textContent = formatMissionTime(elapsed);
    }

    // P2-1 Next Objective HUD Bar directly below #log-header
    if (dom.nextObjBar && dom.nextObjText) {
      const obj = st.nextObjective || deriveFallbackObjective(st);
      const rawText = String(obj?.text || '');
      dom.nextObjText.textContent = rawText.startsWith('▸') ? rawText : `▸ ${rawText}`;
      dom.nextObjBar.className = `next-objective-bar tone-${normalizeObjectiveTone(obj?.tone)}`;
    }

    // Compact unlocked perk strip (max 4 pills + overflow count so log list height stays rock-solid)
    const perks = Array.isArray(ship?.unlockedPerks) ? ship.unlockedPerks : [];
    const perkSig = perks.join('|');
    if (dom.perkStrip && perkSig !== lastPerkSignature) {
      lastPerkSignature = perkSig;
      dom.perkStrip.innerHTML = '';
      if (!perks.length) {
        dom.perkStrip.appendChild(createEl('span', 'perk-empty', '已解锁星舰增益将显示在此'));
      } else {
        const shown = perks.slice(0, 4);
        for (const p of shown) {
          dom.perkStrip.appendChild(createEl('span', 'perk-chip', formatCompactPerk(p)));
        }
        if (perks.length > 4) {
          dom.perkStrip.appendChild(createEl('span', 'perk-chip is-more', `+${perks.length - 4}`));
        }
      }
    }

    // Discovery log: strictly up to 5 crisp cards with ZERO vertical clipping at 1280x800
    const entries = (survey?.log || []).slice(0, 5);
    const logSig = entries.map((e) => `${e.id}:${e.time || e.timeStr}:${e.title}:${e.detail}`).join('|');
    if (dom.logList && logSig !== lastLogSignature) {
      lastLogSignature = logSig;
      dom.logList.innerHTML = '';
      for (const item of entries) {
        const card = createEl('div', `log-card tone-${item.tone || item.kind || 'info'}`);
        const head = createEl('div', 'log-card-head');
        head.appendChild(createEl('span', 'log-card-title', item.title || ''));
        head.appendChild(createEl('span', 'log-card-time', item.time || item.timeStr || '00:00'));
        card.appendChild(head);
        card.appendChild(createEl('div', 'log-card-detail', item.detail || ''));
        dom.logList.appendChild(card);
      }
    }
  }

  function update(st) {
    if (!st) return;
    lastState = st;

    const ship = st.ship || {};
    const survey = st.survey || {};
    const fuel = Math.max(0, Math.min(100, Math.round(ship.fuel || 0)));

    if (dom.fuelVal) dom.fuelVal.textContent = `${fuel}%`;
    if (dom.fuelBar) dom.fuelBar.style.width = `${fuel}%`;
    if (dom.fuelChip) {
      dom.fuelChip.classList.toggle('is-warn', fuel <= 30 && fuel > 15);
      dom.fuelChip.classList.toggle('is-danger', fuel <= 15);
    }
    if (dom.oreVal) dom.oreVal.textContent = String(Math.round(ship.ore || 0));
    if (dom.stardustVal) dom.stardustVal.textContent = String(Math.round(ship.stardust || 0));

    const codexCount = survey.codexCount || 0;
    const codexTotal = survey.codexTotal || CODEX_TOTAL;
    if (dom.codexVal) dom.codexVal.textContent = `${codexCount} / ${codexTotal}`;
    if (dom.codexChip) dom.codexChip.classList.toggle('is-complete', codexCount >= codexTotal);

    updateTargetDock(st);
    updateLogAndPerks(st);
    syncOverlayVisibility();
  }

  // Wire static topbar, target dock, and modal controls
  dom.btnCodex?.addEventListener('click', () => handlers.onOpenCodex?.());
  dom.btnCenter?.addEventListener('click', () => (handlers.onCenterCamera || handlers.onCenter)?.());
  dom.btnHandbook?.addEventListener('click', () => handlers.onOpenHandbook?.());
  dom.btnAudio?.addEventListener('click', () => (handlers.onToggleMute || handlers.onToggleAudio)?.());
  dom.btnPause?.addEventListener('click', () => (handlers.onTogglePause || handlers.onPause)?.());

  dom.btnDockScan?.addEventListener('click', () => handlers.onScan?.());
  dom.btnDockExtract?.addEventListener('click', () => (handlers.onExtractOrDock || handlers.onMineOrDock)?.());
  dom.btnDockCloseup?.addEventListener('click', () => handlers.onToggleCloseup?.());
  dom.btnDockRefine?.addEventListener('click', () => handlers.onRefine?.());

  dom.btnModalClose?.addEventListener('click', () => {
    if (activeModalKind === 'failure') return;
    closeModal();
    handlers.onCloseModal?.();
  });
  dom.modalOverlay?.addEventListener('click', (ev) => {
    if (ev.target === dom.modalOverlay && activeModalKind !== 'failure') {
      closeModal();
      handlers.onCloseModal?.();
    }
  });

  return {
    update,
    updateHud: update,
    setBanner,
    setAudioMuted,
    openAnomalyChoice,
    closeAnomalyChoice,
    openCodexPanel,
    openCodexModal: openCodexPanel,
    closeCodexPanel,
    isCodexOpen: () => codexPanel.isOpen(),
    openVictoryPanel,
    openVictoryModal: openVictoryPanel,
    closeVictoryPanel,
    isVictoryOpen: () => victoryOpen,
    openHandbookModal,
    openPauseModal,
    openFailureModal,
    closeModal,
    isModalOpen: () => Boolean(activeModalKind || codexPanel.isOpen() || victoryOpen),
    closeAllOverlays,
  };
}
