import { esc, fmtNum, fmtPct, fmtMoneyShort, clamp } from "./utils.js";
import { STATE } from "./state.js";
import {
  evaluateStockValuation,
  selectDefaultDcfBase,
  computeCycleFcfStats,
  computeNormalizedCycleStats,
  getParentFcfScale,
  getBaseCashFlowByKey,
  calcTwoStageDCF,
  solveImpliedReturn,
  calcMeanRevertingDCF,
  solveImpliedReturnMeanRev,
  calcRIM
} from "./valuation-engine.js";
import { renderValuationBandChart } from "./charts.js";

export function computeValuationSnapshot() {
  const finData = STATE.stock.valFinData || STATE.stock.finData;
  const kMain = STATE.stock.klineData;
  const kUnadj = STATE.stock.valKlineData || (kMain?.adjust === "none" ? kMain : null);
  const curCode = STATE.stock.code;
  const kAdj = (STATE.stock.valFwdKlineData && STATE.stock.valFwdLoadedCode === curCode && STATE.stock.valFwdKlineData.items?.length >= 2)
    ? STATE.stock.valFwdKlineData
    : ((kMain && kMain.adjust !== "none" && kMain.items?.length >= 2) ? kMain : null);
  return evaluateStockValuation({
    finData,
    kUnadj,
    kAdj,
    kMain,
    shareData: STATE.stock.shareData,
    valWindow: STATE.stock.valWindow,
    valAlignMode: STATE.stock.valAlignMode,
    dcfRMode: STATE.stock.dcfRMode
  });
}

export function autoFitDcfDefaults(snap) {
  const code = STATE.stock.code;
  if (STATE.stock.dcfAutoFittedCode === code) return;
  STATE.stock.dcfAutoFittedCode = code;

  const rMode = STATE.stock.dcfRMode === "hist_gordon" ? "hist_gordon" : "capm";
  const neut = snap?.dcfModel?.presetsByMode?.[rMode]?.neutral || snap?.dcfModel?.presets?.neutral;
  STATE.stock.dcfPreset = "neutral";
  STATE.stock.dcfG1 = neut ? neut.g1 : 7.0;
  STATE.stock.dcfG2 = neut ? neut.g2 : 2.5;
  STATE.stock.dcfR = neut ? neut.r : 9.0;
  STATE.stock.dcfMos = neut ? neut.mos : 20;
  const defBase = selectDefaultDcfBase(snap);
  STATE.stock.dcfNormYears = 5;
  STATE.stock.dcfNormFadeYears = 3;
  if (defBase === "fcf_3y") {
    const fcf5yClean = (snap?.fcf5yAvg > 0) && !(snap?.qNow?.ttmNp > 0 && snap.fcf5yAvg > snap.qNow.ttmNp * 1.8);
    STATE.stock.dcfBase = "fcf_cycle";
    STATE.stock.dcfCycleYears = fcf5yClean ? 5 : 3;
    STATE.stock.dcfCycleAgg = "mean";
  } else {
    STATE.stock.dcfBase = defBase;
    STATE.stock.dcfCycleYears = 5;
    STATE.stock.dcfCycleAgg = "mean";
  }

  document.querySelectorAll(".val-preset").forEach(b => b.classList.toggle("active", b.dataset.preset === "neutral"));
  syncValuationControls();
}

export function getNormModePresetValues(snap, presetKey = "neutral") {
  const ns = computeNormalizedCycleStats(snap, STATE.stock.dcfNormYears, STATE.stock.dcfNormFadeYears);
  const baseG1 = ns?.suggestedSteadyG1 ?? 3.5;
  if (presetKey === "conservative") {
    return { g1: +Math.max(1.0, baseG1 - 1.5).toFixed(1), mos: 20 };
  }
  if (presetKey === "optimistic") {
    return { g1: +Math.min(8.0, baseG1 + 1.5).toFixed(1), mos: 10 };
  }
  return { g1: baseG1, mos: 15 };
}

export function applyBaseModeChange(newBase) {
  const prevBase = STATE.stock.dcfBase;
  STATE.stock.dcfBase = newBase;
  const snap = STATE.stock.valSnap;
  const rMode = STATE.stock.dcfRMode === "hist_gordon" ? "hist_gordon" : "capm";
  const presetKey = STATE.stock.dcfPreset === "custom" ? "neutral" : (STATE.stock.dcfPreset || "neutral");
  if (newBase === "norm_rev") {
    const np = getNormModePresetValues(snap, presetKey);
    STATE.stock.dcfG1 = np.g1;
    STATE.stock.dcfMos = np.mos;
  } else if (prevBase === "norm_rev" && STATE.stock.dcfPreset !== "custom") {
    const p = snap?.dcfModel?.presetsByMode?.[rMode]?.[presetKey] || snap?.dcfModel?.presets?.[presetKey];
    if (p) {
      STATE.stock.dcfG1 = p.g1;
      STATE.stock.dcfMos = p.mos;
    }
  }
  renderValuationModels();
}

export function syncValuationControls() {
  document.getElementById("rng-dcf-g1").value = STATE.stock.dcfG1;
  document.getElementById("rng-dcf-g2").value = STATE.stock.dcfG2;
  document.getElementById("rng-dcf-r").value = STATE.stock.dcfR;
  document.getElementById("rng-dcf-mos").value = STATE.stock.dcfMos;

  document.getElementById("lbl-dcf-g1").textContent = `${STATE.stock.dcfG1.toFixed(1)}%`;
  document.getElementById("lbl-dcf-g2").textContent = `${STATE.stock.dcfG2.toFixed(1)}%`;
  document.getElementById("lbl-dcf-r").textContent = `${STATE.stock.dcfR.toFixed(2)}%`;
  document.getElementById("lbl-dcf-mos").textContent = `${STATE.stock.dcfMos}%`;

  const snap = STATE.stock.valSnap;
  const model = snap?.dcfModel;
  const rMode = STATE.stock.dcfRMode === "hist_gordon" ? "hist_gordon" : "capm";
  const g1HintEl = document.getElementById("hint-dcf-g1");
  if (g1HintEl && model) {
    if (STATE.stock.dcfBase === "norm_rev") {
      g1HintEl.textContent = "常态回归后稳态增速（建议 2%–5%，已剔除涨价期高 YoY 干扰）";
      g1HintEl.title = model.g1Title || "";
    } else {
      g1HintEl.textContent = model.g1Hint;
      g1HintEl.title = model.g1Title || "";
    }
  }
  const rHintEl = document.getElementById("hint-dcf-r");
  if (rHintEl && model) {
    rHintEl.textContent = model.rHintByMode?.[rMode] || model.rHint;
  }
  const mosHintEl = document.getElementById("hint-dcf-mos");
  if (mosHintEl && model) {
    mosHintEl.textContent = STATE.stock.dcfBase === "norm_rev"
      ? `均值回归稳态模式 · 买入价=公允×(1−MOS)`
      : model.mosHint;
  }

  document.querySelectorAll("#seg-dcf-base button").forEach(b => b.classList.toggle("active", b.dataset.val === STATE.stock.dcfBase));
  document.querySelectorAll("#seg-dcf-cycle-years button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(STATE.stock.dcfCycleYears)));
  document.querySelectorAll("#seg-dcf-cycle-agg button").forEach(b => b.classList.toggle("active", b.dataset.val === STATE.stock.dcfCycleAgg));
  document.querySelectorAll("#seg-dcf-norm-years button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(STATE.stock.dcfNormYears)));
  document.querySelectorAll("#seg-dcf-norm-fade button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(STATE.stock.dcfNormFadeYears)));
  document.querySelectorAll("#seg-val-metric button").forEach(b => b.classList.toggle("active", b.dataset.val === STATE.stock.valMetric));
  document.querySelectorAll("#seg-val-window button").forEach(b => b.classList.toggle("active", String(b.dataset.val) === String(STATE.stock.valWindow)));
  document.querySelectorAll("#seg-val-align button").forEach(b => b.classList.toggle("active", b.dataset.val === STATE.stock.valAlignMode));
  document.querySelectorAll("#seg-dcf-r-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === rMode));
  document.querySelectorAll(".val-preset").forEach(b => b.classList.toggle("active", b.dataset.preset === STATE.stock.dcfPreset));

  const cycleBar = document.getElementById("val-cycle-bar");
  const cycleSumEl = document.getElementById("val-cycle-summary");
  const isCycleMode = STATE.stock.dcfBase === "fcf_cycle";
  if (cycleBar) cycleBar.classList.toggle("hidden", !isCycleMode);
  if (cycleSumEl && isCycleMode) {
    const stats = computeCycleFcfStats(snap, STATE.stock.dcfCycleYears, STATE.stock.dcfCycleAgg);
    if (!stats) {
      cycleSumEl.textContent = "缺少足够年度 FCF 样本";
      cycleSumEl.title = "";
    } else {
      const covTag = stats.actualYears < stats.requestedYears
        ? `实取 ${stats.actualYears}/${stats.requestedYears}年`
        : `近${stats.actualYears}年`;
      const aggLbl = stats.agg === "median" ? "中位数" : "均值";
      const capexJumpHtml = !snap?.isFinancial
        ? `<button type="button" class="val-jump-link" data-action="jump-capex" title="跳转至下方财报透视区的 OCF vs CapEx 折线图">CapEx走势↓</button>`
        : "";
      let posBadgeHtml = "";
      if (stats.curPosLabel) {
        const tone = stats.curPosTone || "neutral";
        const m = stats.curPosMeta;
        const posTipLines = ["经营周期阶段判定（资产归一化水位 × 单季边际动量）:"];
        if (m) {
          const ocfStr = m.ocfARatio != null ? `${m.ocfARatio.toFixed(2)}x中位` : "--";
          const ebitStr = m.ebitARatio != null ? `${m.ebitARatio.toFixed(2)}x中位` : "--";
          posTipLines.push(`• 资产归一化水位: OCF/资产 ${ocfStr} · EBIT/资产 ${ebitStr}`);
          if (m.qFcf0 != null || m.gmQoq != null) {
            const qfStr = (m.qFcf1 != null && m.qFcf0 != null)
              ? `单季FCF ${fmtMoneyShort(m.qFcf1)} → ${fmtMoneyShort(m.qFcf0)}`
              : (m.qFcf0 != null ? `单季FCF ${fmtMoneyShort(m.qFcf0)}` : "");
            const gmStr = (m.gmYoy != null || m.gmQoq != null)
              ? `毛利同比 ${m.gmYoy != null ? fmtPct(m.gmYoy, 1, true).replace("%", "pp") : "--"} / 环比 ${m.gmQoq != null ? fmtPct(m.gmQoq, 1, true).replace("%", "pp") : "--"}`
              : "";
            posTipLines.push(`• 最新边际动量: ${[qfStr, gmStr].filter(Boolean).join(" · ")}`);
          }
          if (m.pb != null && m.pbPct != null) {
            const pricedNote = (m.level === "low" && m.pbPct >= 40) ? "（估值已部分提前计价反转）" : "";
            posTipLines.push(`• 估值水位对照: 当前 PB ${fmtNum(m.pb, 2)}x (${m.pbPct.toFixed(0)}%分位)${pricedNote}`);
          }
        }
        posBadgeHtml = `<span class="val-cycle-pos tone-${esc(tone)}" title="${esc(posTipLines.join("\n"))}">${esc(stats.curPosLabel)}</span>`;
      }
      const parentScaleCyc = getParentFcfScale(snap, "fcf_cycle", STATE.stock.dcfParentFcfAdj);
      const parentAdjHtml = (parentScaleCyc < 1 && stats.value !== null)
        ? `<span class="val-cycle-sep">→</span><span>归母 <strong>${esc(fmtMoneyShort(stats.value * parentScaleCyc))}</strong> (×${(parentScaleCyc * 100).toFixed(0)}%)</span>`
        : "";
      cycleSumEl.innerHTML =
        `<span>${esc(covTag)} (${esc(stats.rangeText)}) ${aggLbl} <strong>${esc(fmtMoneyShort(stats.value))}</strong></span>`
        + parentAdjHtml
        + `<span class="val-cycle-sep">·</span><span>区间 ${esc(fmtMoneyShort(stats.minSample.fcf))} ~ ${esc(fmtMoneyShort(stats.maxSample.fcf))}</span>`
        + `<span class="val-cycle-sep">·</span><span>正FCF ${stats.posCount}/${stats.actualYears}年</span>`
        + posBadgeHtml
        + capexJumpHtml;
      cycleSumEl.title = "各年度滚算TTM FCF (悬停核对):\n"
        + stats.samples.map(s => `${s.label}: ${fmtMoneyShort(s.fcf)} (OCF ${fmtMoneyShort(s.ocf)} - CapEx ${fmtMoneyShort(s.capex)})`).join("\n");
    }
  }

  const normBar = document.getElementById("val-norm-bar");
  const normSumEl = document.getElementById("val-norm-summary");
  const isNormMode = STATE.stock.dcfBase === "norm_rev";
  if (normBar) normBar.classList.toggle("hidden", !isNormMode);
  if (normSumEl && isNormMode) {
    const ns = computeNormalizedCycleStats(snap, STATE.stock.dcfNormYears, STATE.stock.dcfNormFadeYears);
    if (!ns || ns.normNp === null) {
      normSumEl.textContent = "缺少足够净资产或年度 ROE 样本";
      normSumEl.title = "";
    } else {
      const covTag = ns.actualYears < ns.requestedYears
        ? `实取 ${ns.actualYears}/${ns.requestedYears}年`
        : `近${ns.actualYears}年`;
      const capexJumpHtml = !snap?.isFinancial
        ? `<button type="button" class="val-jump-link" data-action="jump-capex" title="跳转至下方财报透视区的 OCF vs CapEx 折线图">CapEx走势↓</button>`
        : "";
      const dirTip = `当前 TTM 归母净利 ${fmtMoneyShort(ns.curNp)} (ROE ${ns.curRoePct != null ? ns.curRoePct.toFixed(1) + "%" : "--"}) → 经 ${ns.fadeYears} 年线性回归至常态盈利 ${fmtMoneyShort(ns.normNp)} (中位ROE ${ns.medRoePct.toFixed(1)}%)`;
      const dirBadge = `<span class="val-cycle-pos tone-${esc(ns.dirTone)}" title="${esc(dirTip)}">${esc(ns.dirLabel)}</span>`;
      normSumEl.innerHTML =
        `<span>${esc(covTag)} (${esc(ns.rangeText)}) 中位ROE <strong>${ns.medRoePct.toFixed(1)}%</strong> × 净资产 ${esc(fmtMoneyShort(ns.curEquity))} = 常态 <strong>${esc(fmtMoneyShort(ns.normNp))}</strong></span>`
        + `<span class="val-cycle-sep">·</span><span>当前 ${esc(fmtMoneyShort(ns.curNp))} → ${ns.fadeYears}年回归</span>`
        + dirBadge
        + capexJumpHtml;
      normSumEl.title = "各年度滚算 ROE 与净资产 (悬停核对):\n"
        + ns.samples.map(s => `${s.label}: ROE ${s.roe.toFixed(1)}% (TTM净利 ${fmtMoneyShort(s.np)} / 净资产 ${fmtMoneyShort(s.equity)})`).join("\n");
    }
  }

  const isFin = Boolean(snap?.isFinancial);
  const pfBtn = document.getElementById("btn-dcf-parent-fcf");
  if (pfBtn) {
    const isFcfBase = STATE.stock.dcfBase === "fcf_ttm" || STATE.stock.dcfBase === "fcf_cycle" || STATE.stock.dcfBase === "fcf_3y";
    const diluted = Boolean(snap?.minorityDiluted && !isFin);
    const minPct = snap?.minoritySharePct ?? 0;
    const parPct = snap?.parentShareRatio != null ? (snap.parentShareRatio * 100).toFixed(0) : "100";
    const pfActive = diluted && isFcfBase && Boolean(STATE.stock.dcfParentFcfAdj);
    pfBtn.disabled = isFin || !diluted;
    pfBtn.classList.toggle("active", pfActive);
    pfBtn.setAttribute("aria-pressed", String(pfActive));
    if (isFin) {
      pfBtn.textContent = "FCF归母折算: 金融免算";
    } else if (!diluted) {
      pfBtn.textContent = `FCF归母折算: 少数${minPct.toFixed(0)}% (<15%)`;
    } else if (!isFcfBase) {
      pfBtn.textContent = `FCF归母折算: 当前已属归母口径`;
    } else {
      pfBtn.textContent = STATE.stock.dcfParentFcfAdj
        ? `FCF归母折算: 开 (×${parPct}%)`
        : `FCF归母折算: 关 (少数${minPct.toFixed(0)}%)`;
    }
    pfBtn.title = diluted
      ? `归母净利占比 ${(snap.parentShareRatio * 100).toFixed(1)}%（少数股东 ${minPct.toFixed(1)}% · ${snap.parentShareBasis || ""}）；开启后自动将合并 FCF 折算为归母 FCF，避免高估母公司权益`
      : `少数股东损益占比 ${minPct.toFixed(1)}%（未达 15% 触发阈值），合并 FCF 无需折算`;
  }
  const ncBtn = document.getElementById("btn-dcf-netcash");
  if (ncBtn) {
    const ncActive = Boolean(STATE.stock.dcfNetCashAdj && !isFin);
    ncBtn.disabled = isFin;
    ncBtn.classList.toggle("active", ncActive);
    ncBtn.setAttribute("aria-pressed", String(ncActive));
    ncBtn.textContent = isFin
      ? "DCF含净现金: 金融股不适用"
      : (ncActive ? "DCF含净现金: 开" : "DCF含净现金: 关");
  }
  const rimBtn = document.getElementById("btn-rim-below-book");
  if (rimBtn) {
    const rimActive = Boolean(STATE.stock.rimAllowBelowBook);
    rimBtn.classList.toggle("active", rimActive);
    rimBtn.setAttribute("aria-pressed", String(rimActive));
    rimBtn.textContent = rimActive ? "RIM允许破净: 开" : "RIM允许破净: 关";
  }
}

export function getActiveCycleStats(snap) {
  return STATE.stock.dcfBase === "fcf_cycle"
    ? computeCycleFcfStats(snap, STATE.stock.dcfCycleYears, STATE.stock.dcfCycleAgg)
    : null;
}

export function getActiveNormStats(snap) {
  return STATE.stock.dcfBase === "norm_rev"
    ? computeNormalizedCycleStats(snap, STATE.stock.dcfNormYears, STATE.stock.dcfNormFadeYears)
    : null;
}

export function getActiveBaseCashFlow(snap) {
  return getBaseCashFlowByKey(snap, STATE.stock.dcfBase, {
    cycleYears: STATE.stock.dcfCycleYears,
    cycleAgg: STATE.stock.dcfCycleAgg,
    normYears: STATE.stock.dcfNormYears,
    normFadeYears: STATE.stock.dcfNormFadeYears,
    parentFcfAdj: STATE.stock.dcfParentFcfAdj
  });
}

export function getEffectiveNetCashPerShare(snap) {
  if (!STATE.stock.dcfNetCashAdj || !snap || snap.isFinancial || STATE.stock.dcfBase === "div_ttm") return 0;
  const cash = snap.qNow?.cash;
  const debt = snap.qNow?.debt;
  const shares = snap.shares;
  if (cash != null && debt != null && shares > 0) {
    return (cash - debt) / shares;
  }
  return 0;
}

export function renderValuationKPIs(snap) {
  document.getElementById("val-unadj-price").textContent = snap.unadjPrice !== null ? `¥${fmtNum(snap.unadjPrice)}` : "--";
  document.getElementById("val-implied-shares").textContent = snap.shares !== null ? `${(snap.shares / 1e8).toFixed(2)}亿股` : "--";
  document.getElementById("val-implied-mktcap").textContent = snap.impliedMktCap !== null ? `${(snap.impliedMktCap / 1e8).toFixed(1)}亿元` : "--";
  document.getElementById("val-shares-src").textContent = snap.sharesSourceKind === "authoritative"
    ? `股本口径: 权威总股本 (${snap.sharesSrc})`
    : `股本估算期(兜底): ${snap.sharesSrc}${snap.isExactShares ? "" : " (顺延)"}`;

  const setCard = (id, mainText, pillText, pillCls, barPct, barColor, metaText) => {
    document.getElementById(id).textContent = mainText;
    const pEl = document.getElementById(`${id}-pill`);
    pEl.className = `status-pill ${pillCls}`;
    pEl.textContent = pillText;
    const bEl = document.getElementById(`${id}-bar`);
    bEl.style.width = `${clamp(barPct, 0, 100)}%`;
    if (barColor) bEl.style.background = barColor;
    document.getElementById(`${id}-meta`).textContent = metaText;
  };

  const pePct = snap.bands.pe.pct;
  setCard(
    "val-kpi-pe",
    snap.peTtm !== null ? `${fmtNum(snap.peTtm, 1)}x` : "亏损/无",
    pePct !== null ? `${pePct.toFixed(0)}% 分位` : "--",
    pePct !== null ? (pePct <= 25 ? "pill-pass" : (pePct >= 75 ? "pill-hot" : "pill-mid")) : "pill-fail",
    pePct ?? 0,
    pePct !== null && pePct <= 25 ? "var(--emerald)" : (pePct >= 75 ? "var(--crimson)" : "var(--ochre)"),
    snap.bands.pe.p50 !== null
      ? `P20 ${fmtNum(snap.bands.pe.p20, 1)}x · 中位 ${fmtNum(snap.bands.pe.p50, 1)}x · P80 ${fmtNum(snap.bands.pe.p80, 1)}x`
      : "盈利收益率 EY: " + (snap.peTtm > 0 ? `${(100 / snap.peTtm).toFixed(2)}%` : "--")
  );

  const pbPct = snap.bands.pb.pct;
  setCard(
    "val-kpi-pb",
    snap.pb !== null ? `${fmtNum(snap.pb, 2)}x` : "--",
    pbPct !== null ? `${pbPct.toFixed(0)}% 分位` : "--",
    pbPct !== null ? (pbPct <= 25 ? "pill-pass" : (pbPct >= 75 ? "pill-hot" : "pill-mid")) : "pill-fail",
    pbPct ?? 0,
    "var(--indigo)",
    snap.bvps !== null
      ? `每股净资产 ¥${fmtNum(snap.bvps)} · 中位 ${snap.bands.pb.p50 !== null ? fmtNum(snap.bands.pb.p50, 2) + "x" : "--"}`
      : "缺少净资产数据"
  );

  const psPct = snap.bands.ps.pct;
  setCard(
    "val-kpi-ps",
    snap.psTtm !== null ? `${fmtNum(snap.psTtm, 2)}x` : "--",
    psPct !== null ? `${psPct.toFixed(0)}% 分位` : "--",
    psPct !== null ? (psPct <= 25 ? "pill-pass" : (psPct >= 75 ? "pill-hot" : "pill-mid")) : "pill-fail",
    psPct ?? 0,
    "var(--ochre)",
    `TTM营收 ${fmtMoneyShort(snap.qNow?.ttmRev)} · 中位 ${snap.bands.ps.p50 !== null ? fmtNum(snap.bands.ps.p50, 2) + "x" : "--"}`
  );

  const fcfY = snap.fcfYieldPct;
  const fcfPct = snap.bands.fcf.pct;
  setCard(
    "val-kpi-fcf",
    fcfY !== null ? fmtPct(fcfY, 2, false) : "--",
    fcfY !== null ? (fcfY >= 5 ? "高现金回报" : (fcfY >= 2 ? "中性" : (fcfY >= 0 ? "偏低" : "负FCF"))) : "--",
    fcfY !== null ? (fcfY >= 5 ? "pill-pass" : (fcfY >= 0 ? "pill-mid" : "pill-hot")) : "pill-fail",
    fcfPct ?? clamp((fcfY || 0) * 10, 0, 100),
    fcfY !== null && fcfY >= 0 ? "var(--emerald)" : "var(--crimson)",
    `TTM FCF ${fmtMoneyShort(snap.qNow?.ttmFcf)} · P/FCF ${snap.pFcf !== null ? fmtNum(snap.pFcf, 1) + "x" : "--"}`
  );

  const divY = snap.approxDivYieldPct;
  const bb = snap.buybackYieldPct || 0;
  const shY = snap.shareholderYieldPct ?? divY;
  let divBaseMeta = "";
  if (snap.exDiv) {
    if (snap.exDiv.count > 0) {
      const dpsStr = fmtNum(snap.dpsTtm, snap.dpsTtm >= 10 ? 2 : 3);
      const payStr = snap.approxPayoutPct !== null ? `${snap.approxPayoutPct.toFixed(0)}%` : "--";
      if (snap.hasPostExDilution && snap.dpsTtmRaw > 0 && snap.rawDivYieldPct !== null && divY !== null) {
        divBaseMeta = `原${snap.rawDivYieldPct.toFixed(2)}% → 摊薄¥${dpsStr} · 派息${payStr}${snap.exDiv.hasSplit ? " · 含送转" : ""}`;
      } else {
        divBaseMeta = `¥${dpsStr} · 派息${payStr}${snap.exDiv.hasSplit ? " · 含送转" : ""}`;
      }
    } else {
      divBaseMeta = "近12月零现金除息";
    }
  } else {
    divBaseMeta = snap.qNow?.divIncludesBondInterest
      ? `股息 ${divY !== null ? divY.toFixed(2) + "%" : "--"} (含债券/优先股付息)`
      : `近似股息 ${divY !== null ? divY.toFixed(2) + "%" : "--"} · 派息 ${snap.approxPayoutPct !== null ? snap.approxPayoutPct.toFixed(0) + "%" : "--"}`;
  }
  const bbMeta = Math.abs(bb) >= 0.05
    ? (bb > 0
      ? ` · 回购+${bb.toFixed(2)}%`
      : (snap.hasPostExDilution ? "" : " · 除息前扩股"))
    : (snap.shareHistoryCount > 0 && !(snap.exDiv?.count > 0) ? " · 近12月股本无变动" : "");
  const divMeta = `${divBaseMeta}${bbMeta}`;

  let shPillText = "--";
  let shPillCls = "pill-fail";
  if (bb >= 0.05) {
    shPillText = `回购+${bb.toFixed(1)}%`;
    shPillCls = "pill-pass";
  } else if (bb <= -0.05) {
    shPillText = `股本+${Math.abs(bb).toFixed(1)}%`;
    shPillCls = Math.abs(bb) >= 3 ? "pill-hot" : "pill-mid";
  } else if (shY !== null) {
    shPillText = shY >= 3.0 ? "高股息" : (shY >= 1.5 ? "稳健" : (shY > 0 ? "低派息" : "零派息"));
    shPillCls = shY >= 3.0 ? "pill-pass" : (shY > 0 ? "pill-mid" : "pill-fail");
  }
  setCard(
    "val-kpi-div",
    shY !== null ? fmtPct(shY, 2, false) : "--",
    shPillText,
    shPillCls,
    shY !== null ? clamp(Math.max(0, shY) * 18, shY > 0 ? 4 : 0, 100) : 0,
    (shY !== null && shY < 0) ? "var(--crimson)" : "var(--emerald)",
    divMeta
  );
  const divMetaEl = document.getElementById("val-kpi-div-meta");
  if (divMetaEl) {
    const tipParts = [];
    if (snap.exDiv?.events?.length) {
      if (snap.hasPostExDilution && snap.dpsTtmRaw > 0) {
        tipParts.push("除息(原→按最新股本摊薄): " + snap.exDiv.events.map(e => `${e.date} 原¥${e.dps.toFixed(3)}→¥${(e.dpsDiluted ?? e.dps).toFixed(3)}/股`).join(" | "));
      } else {
        tipParts.push("除息: " + snap.exDiv.events.map(e => `${e.date} ¥${e.dps.toFixed(3)}/股`).join(" | "));
      }
    }
    if (snap.approxPayoutPct !== null) {
      tipParts.push(`派息率口径: ${snap.payoutBasis || "归母TTM"} (${snap.approxPayoutPct.toFixed(1)}%)`);
    }
    if (snap.buybackDetail) {
      const bd = snap.buybackDetail;
      tipParts.push(`历史股本: ${bd.prevDate} ${(bd.prevShares / 1e8).toFixed(2)}亿股 → ${bd.curDate} ${(bd.curShares / 1e8).toFixed(2)}亿股 (${bd.source}${bd.note ? "·" + bd.note : ""})`);
    }
    divMetaEl.title = tipParts.join("\n");
  }

  const peg = snap.peg;
  setCard(
    "val-kpi-peg",
    peg !== null ? fmtNum(peg, 2) : "--",
    peg !== null ? (peg <= 1.0 ? "PEG ≤ 1 占优" : (peg <= 1.8 ? "合理成长" : "成长溢价偏高")) : "不适用",
    peg !== null ? (peg <= 1.0 ? "pill-pass" : (peg <= 1.8 ? "pill-mid" : "pill-hot")) : "pill-fail",
    peg !== null ? clamp((peg / 2.5) * 100, 5, 100) : 0,
    "var(--indigo)",
    `${snap.cagrLabel}: ${snap.cagrNp !== null ? fmtPct(snap.cagrNp, 1, true) : "--"}`
  );

  // Overall valuation summary badge
  const overallPill = document.getElementById("val-overall-pill");
  const scores = [];
  if (pePct !== null) scores.push(pePct <= 25 ? 1 : (pePct >= 75 ? -1 : 0));
  if (pbPct !== null) scores.push(pbPct <= 25 ? 1 : (pbPct >= 75 ? -1 : 0));
  if (fcfY !== null) scores.push(fcfY >= 5 ? 1 : (fcfY < 1 ? -1 : 0));
  const netScore = scores.reduce((a, b) => a + b, 0);
  if (!scores.length) {
    overallPill.className = "status-pill pill-fail";
    overallPill.textContent = "部分指标缺失";
  } else if (netScore >= 2) {
    overallPill.className = "status-pill pill-pass";
    overallPill.textContent = "综合估值偏低 · 具备安全边际";
  } else if (netScore <= -2) {
    overallPill.className = "status-pill pill-hot";
    overallPill.textContent = "综合估值偏高 · 注意回撤风险";
  } else {
    overallPill.className = "status-pill pill-mid";
    overallPill.textContent = "综合估值中性 · 结合成长与DCF交叉验证";
  }
}


export function renderFootballField(snap) {
  const container = document.getElementById("val-football");
  const sumEl = document.getElementById("val-dcf-summary");
  const curPrice = snap.unadjPrice;
  const shares = snap.shares;
  const baseCF = getActiveBaseCashFlow(snap);
  const { dcfG1, dcfG2, dcfR, dcfMos, dcfBase, dcfNetCashAdj, rimAllowBelowBook, dcfCycleYears, dcfCycleAgg, dcfNormYears, dcfNormFadeYears } = STATE.stock;
  const cycleStats = getActiveCycleStats(snap);
  const normStats = getActiveNormStats(snap);
  const isNormRev = dcfBase === "norm_rev";

  let dcfLabel = "两阶段 DCF";
  if (isNormRev) {
    const yrTag = normStats ? `${normStats.actualYears}Y` : `${dcfNormYears}Y`;
    dcfLabel = `均值回归 DCF (${yrTag}常态)`;
  } else if (dcfBase === "fcf_cycle") {
    const yrTag = cycleStats ? `${cycleStats.actualYears}Y` : `${dcfCycleYears}Y`;
    const aggTag = dcfCycleAgg === "median" ? "中位" : "均值";
    dcfLabel = `两阶段 DCF (${yrTag}${aggTag})`;
  } else if (dcfBase === "fcf_3y") {
    dcfLabel = "两阶段 DCF (3Y)";
  } else if (dcfBase === "np_ttm") {
    dcfLabel = "两阶段 DCF (净利)";
  } else if (dcfBase === "div_ttm") {
    dcfLabel = "两阶段 DDM (分红)";
  }
  const dcfTag = dcfBase === "div_ttm" ? "DDM 中枢" : (isNormRev ? "常态回归中枢" : "DCF 中枢");
  const ncAdj = getEffectiveNetCashPerShare(snap);
  const ncActive = dcfNetCashAdj && !snap.isFinancial && dcfBase !== "div_ttm";

  const evalDcf = (rVal) => isNormRev
    ? calcMeanRevertingDCF(normStats?.curNp ?? null, normStats?.normNp ?? null, shares, dcfNormFadeYears, dcfG1, dcfG2, rVal)
    : calcTwoStageDCF(baseCF, shares, dcfG1, dcfG2, rVal);
  const dcfMidObj = evalDcf(dcfR);
  const dcfLowObj = evalDcf(Math.min(18, dcfR + 1.0));
  const dcfHighObj = evalDcf(Math.max(dcfG2 + 1.0, dcfR - 1.0));

  const applyNc = (obj) => {
    if (!obj) return null;
    const v = obj.valuePerShare + ncAdj;
    return v > 0 ? v : null;
  };
  const dcfMid = applyNc(dcfMidObj);
  const dcfLow = applyNc(dcfLowObj);
  const dcfHigh = applyNc(dcfHighObj);
  const dcfTarget = dcfMid !== null ? dcfMid * (1 - dcfMos / 100) : null;
  const opCurPrice = (curPrice > 0 && curPrice - ncAdj > 0) ? (curPrice - ncAdj) : null;
  const impliedR = opCurPrice !== null
    ? (isNormRev
      ? solveImpliedReturnMeanRev(normStats?.curNp ?? null, normStats?.normNp ?? null, shares, dcfNormFadeYears, dcfG1, dcfG2, opCurPrice)
      : solveImpliedReturn(baseCF, shares, dcfG1, dcfG2, opCurPrice))
    : null;
  const parentScale = getParentFcfScale(snap, dcfBase, STATE.stock.dcfParentFcfAdj);
  if (dcfMid !== null && curPrice > 0) {
    const upPct = ((dcfMid / curPrice - 1) * 100);
    const irrTxt = impliedR !== null ? ` · 现价隐含回报 ${impliedR.toFixed(2)}%` : "";
    const parTxt = parentScale < 1 ? ` · 归母折算 ×${(parentScale * 100).toFixed(0)}%` : "";
    const ncTxt = ncActive ? ` · 含净现金 ${ncAdj >= 0 ? "+" : ""}¥${fmtNum(ncAdj)}/股` : "";
    sumEl.textContent = `${dcfTag} ¥${fmtNum(dcfMid)} (${fmtPct(upPct, 1, true)}) · 安全边际买点 ¥${fmtNum(dcfTarget)}${irrTxt}${parTxt}${ncTxt}`;
  } else if (ncActive && dcfMidObj?.valuePerShare > 0 && dcfMidObj.valuePerShare + ncAdj <= 0) {
    sumEl.textContent = `计入净现金(${ncAdj >= 0 ? "+" : ""}¥${fmtNum(ncAdj)}/股)后权益估值 ≤ 0，可关闭「DCF含净现金」`;
  } else {
    sumEl.textContent = baseCF <= 0
      ? (isNormRev
        ? `所选${dcfNormYears}年窗口中位 ROE ≤ 0，无法计算常态均值回归估值`
        : (dcfBase === "fcf_cycle"
          ? `所选${dcfCycleYears}年周期FCF ≤ 0，可切换周期长度/中位数或改用「常态均值回归」`
          : "所选基期现金流 ≤ 0，可切换至「常态均值回归」或「TTM 归母净利」"))
      : "参数无效 (须满足 r > g₂ + 0.5%)";
  }

  const rimMid = calcRIM(snap.bvps, snap.roeTtm, snap.approxPayoutPct, dcfG2, dcfR, rimAllowBelowBook);
  const rimLow = calcRIM(snap.bvps, snap.roeTtm, snap.approxPayoutPct, dcfG2, Math.min(18, dcfR + 1.0), rimAllowBelowBook);
  const rimHigh = calcRIM(snap.bvps, snap.roeTtm, snap.approxPayoutPct, dcfG2, Math.max(dcfG2 + 1.0, dcfR - 1.0), rimAllowBelowBook);

  const peBand = snap.bands.pe;
  const peLow = (snap.epsTtm > 0 && peBand.p20 !== null) ? snap.epsTtm * peBand.p20 : null;
  const peMid = (snap.epsTtm > 0 && peBand.p50 !== null) ? snap.epsTtm * peBand.p50 : null;
  const peHigh = (snap.epsTtm > 0 && peBand.p80 !== null) ? snap.epsTtm * peBand.p80 : null;

  const pbBand = snap.bands.pb;
  const pbLow = (snap.bvps > 0 && pbBand.p20 !== null) ? snap.bvps * pbBand.p20 : null;
  const pbMid = (snap.bvps > 0 && pbBand.p50 !== null) ? snap.bvps * pbBand.p50 : null;
  const pbHigh = (snap.bvps > 0 && pbBand.p80 !== null) ? snap.bvps * pbBand.p80 : null;

  const cycleCovNote = (dcfBase === "fcf_cycle" && cycleStats && cycleStats.actualYears < cycleStats.requestedYears)
    ? ` | 实取${cycleStats.actualYears}/${cycleStats.requestedYears}年`
    : ((isNormRev && normStats && normStats.actualYears < normStats.requestedYears)
      ? ` | 实取${normStats.actualYears}/${normStats.requestedYears}年`
      : "");
  const fadeNote = isNormRev ? `${dcfNormFadeYears}年回归 | ` : "";
  const parSubNote = parentScale < 1 ? ` | 归母×${(parentScale * 100).toFixed(0)}%` : "";
  const models = [
    { name: dcfLabel, sub: `${fadeNote}r=${dcfR.toFixed(1)}%±1% | MOS ${dcfMos}%${parSubNote}${ncActive ? " | +净现金" : ""}${cycleCovNote}`, low: dcfLow, mid: dcfMid, high: dcfHigh, target: dcfTarget, color: "" },
    { name: "剩余收益 RIM", sub: rimAllowBelowBook ? "PB-ROE 5年渐近(允许破净)" : "PB-ROE 5年渐近", low: rimLow, mid: rimMid, high: rimHigh, color: "indigo" },
    { name: "历史 PE_TTM 锚", sub: `P20 ~ P50 ~ P80`, low: peLow, mid: peMid, high: peHigh, color: "ochre" },
    { name: "历史 PB 锚", sub: `P20 ~ P50 ~ P80`, low: pbLow, mid: pbMid, high: pbHigh, color: "ochre" }
  ];

  const allNums = [];
  if (curPrice > 0) allNums.push(curPrice);
  for (const m of models) {
    if (m.low > 0) allNums.push(m.low);
    if (m.mid > 0) allNums.push(m.mid);
    if (m.high > 0) allNums.push(m.high);
    if (m.target > 0) allNums.push(m.target);
  }

  if (allNums.length < 2) {
    container.innerHTML = `<div class="flat" style="text-align:center;padding:30px 0;">当前标的可计算模型较少（可能存在亏损或样本不足）</div>`;
    return;
  }

  const refVals = [];
  if (curPrice > 0) refVals.push(curPrice);
  for (const m of models) {
    if (m.mid > 0) refVals.push(m.mid);
  }
  refVals.sort((a, b) => a - b);
  const rawMin = Math.min(...allNums);
  const rawMax = Math.max(...allNums);
  const medRef = refVals.length ? refVals[Math.floor(refVals.length / 2)] : (curPrice || rawMax);
  const anchor = Math.max(curPrice || 0, medRef || 0);
  const axisMin = Math.max(0, rawMin * 0.85);
  const cappedMax = (anchor > 0 && rawMax > anchor * 2.6) ? (anchor * 2.4) : (rawMax * 1.10);
  const axisMax = Math.max(axisMin + 1, cappedMax);
  const toPct = (v) => clamp(((v - axisMin) / (axisMax - axisMin)) * 100, 0, 100);
  const curPct = curPrice > 0 ? toPct(curPrice) : null;

  container.innerHTML = models.map((m, idx) => {
    const hasRange = m.low > 0 && m.high > 0 && m.mid > 0;
    const lo = hasRange ? Math.min(m.low, m.high) : null;
    const hi = hasRange ? Math.max(m.low, m.high) : null;
    const leftPct = lo !== null ? Math.min(97, toPct(lo)) : 0;
    const rightPct = hi !== null ? toPct(hi) : leftPct;
    const widthPct = (lo !== null && hi !== null) ? Math.max(2, Math.min(100 - leftPct, rightPct - leftPct)) : 0;
    const midPct = m.mid > 0 ? toPct(m.mid) : null;
    const mosPct = m.target > 0 ? toPct(m.target) : null;
    const upside = (m.mid > 0 && curPrice > 0) ? ((m.mid / curPrice - 1) * 100) : null;

    return `
      <div class="fb-row">
        <div class="fb-name">${esc(m.name)}<small>${esc(m.sub)}</small></div>
        <div class="fb-track">
          ${hasRange ? `<div class="fb-band ${m.color}" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;"></div>` : ""}
          ${mosPct !== null ? `<div class="fb-mos-tick" style="left:${mosPct.toFixed(2)}%;" title="安全边际买点 ¥${fmtNum(m.target)}"></div>` : ""}
          ${midPct !== null ? `<div class="fb-mid-dot" style="left:${midPct.toFixed(2)}%;" title="中枢 ¥${fmtNum(m.mid)}"></div>` : ""}
          ${curPct !== null ? `<div class="fb-cur-line" style="left:${curPct.toFixed(2)}%;">${idx === 0 ? `<span class="fb-cur-label">现价 ¥${fmtNum(curPrice)}</span>` : ""}</div>` : ""}
        </div>
        <div class="fb-vals">
          ${hasRange
            ? `<strong>¥${fmtNum(m.mid)}</strong><small class="${upside !== null ? (upside >= 0 ? "down" : "up") : "flat"}" style="color:${upside >= 0 ? "var(--emerald)" : "var(--crimson)"};">${upside !== null ? fmtPct(upside, 1, true) : "--"} (${fmtNum(lo, 0)}~${fmtNum(hi, 0)})</small>`
            : `<span class="flat">不适用</span>`}
        </div>
      </div>
    `;
  }).join("");
}

export function renderDcfSensitivity(snap) {
  const wrap = document.getElementById("val-sens-wrap");
  const baseCF = getActiveBaseCashFlow(snap);
  const shares = snap.shares;
  const curPrice = snap.unadjPrice;
  const { dcfG1, dcfG2, dcfR, dcfBase, dcfNormFadeYears } = STATE.stock;
  const isNormRev = dcfBase === "norm_rev";
  const normStats = isNormRev ? getActiveNormStats(snap) : null;

  if (!(baseCF > 0) || !(shares > 0)) {
    const negMsg = isNormRev
      ? `所选 ${STATE.stock.dcfNormYears} 年窗口中位 ROE ≤ 0，无法生成均值回归敏感性矩阵（可调整「常态窗口」）`
      : (dcfBase === "fcf_cycle"
        ? `所选 ${STATE.stock.dcfCycleYears} 年周期 FCF ≤ 0，无法生成 DCF 敏感性矩阵（可调整「周期长度」/切换「中位数」，或改用「常态均值回归」）`
        : "当前基期现金流 ≤ 0，无法生成 DCF 敏感性矩阵（请切换为「常态均值回归」或「TTM 归母净利」）");
    wrap.innerHTML = `<div class="flat" style="text-align:center;padding:30px 0;">${esc(negMsg)}</div>`;
    return;
  }

  const ncAdj = getEffectiveNetCashPerShare(snap);
  const rSteps = [-1.0, -0.5, 0, 0.5, 1.0].map(d => +(clamp(dcfR + d, Math.max(dcfG2 + 1.0, 5.0), 16.0)).toFixed(2));
  const gDeltas = isNormRev ? [-2, -1, 0, 1, 2] : [-4, -2, 0, 2, 4];
  const gSteps = gDeltas.map(d => +(dcfG1 + d).toFixed(1));

  let html = `<table class="sens-table"><thead><tr><th class="left">r \\ g₁</th>${gSteps.map(g => `<th>${g.toFixed(1)}%</th>`).join("")}</tr></thead><tbody>`;
  for (let ri = 0; ri < rSteps.length; ri++) {
    const rVal = rSteps[ri];
    html += `<tr><td class="left"><strong>${rVal.toFixed(2)}%</strong></td>`;
    for (let gi = 0; gi < gSteps.length; gi++) {
      const gVal = gSteps[gi];
      const res = isNormRev
        ? calcMeanRevertingDCF(normStats?.curNp ?? null, normStats?.normNp ?? null, shares, dcfNormFadeYears, gVal, dcfG2, rVal)
        : calcTwoStageDCF(baseCF, shares, gVal, dcfG2, rVal);
      const rawVal = res ? res.valuePerShare + ncAdj : null;
      const val = (rawVal !== null && rawVal > 0) ? rawVal : null;
      const isCenter = ri === 2 && gi === 2;
      if (val === null) {
        html += `<td class="flat">--</td>`;
        continue;
      }
      const diff = curPrice > 0 ? ((val / curPrice - 1) * 100) : null;
      let cls = "hm-fair";
      if (diff !== null) {
        if (diff >= 15) cls = "hm-cheap";
        else if (diff <= -10) cls = "hm-rich";
      }
      if (isCenter) cls += " hm-center";
      html += `<td class="${cls}">¥${fmtNum(val, val >= 100 ? 0 : 1)}<span class="sens-sub">${diff !== null ? fmtPct(diff, 0, true) : ""}</span></td>`;
    }
    html += `</tr>`;
  }
  html += `</tbody></table>`;
  wrap.innerHTML = html;
}

export function renderDuPont(snap) {
  const grid = document.getElementById("val-dupont-grid");
  const acc = snap.accrualRatio;
  const netCash = snap.netCashToMktCap;
  const cards = [
    {
      lbl: "TTM ROE (估算)",
      val: snap.roeTtm !== null ? fmtPct(snap.roeTtm, 2, false) : "--",
      sub: "净利率 × 周转率 × 权益乘数"
    },
    {
      lbl: "销售净利率 (TTM)",
      val: snap.netMargin !== null ? fmtPct(snap.netMargin, 2, false) : "--",
      sub: "盈利护城河厚度"
    },
    {
      lbl: "总资产周转率 (TTM)",
      val: snap.assetTurnover !== null ? `${fmtNum(snap.assetTurnover, 2)}x` : "--",
      sub: "TTM营收 / 资产总计"
    },
    {
      lbl: "权益乘数",
      val: snap.equityMultiplier !== null ? `${fmtNum(snap.equityMultiplier, 2)}x` : "--",
      sub: "资产总计 / 股东权益"
    },
    {
      lbl: "应计比率 / 净现金比",
      val: `${acc !== null ? fmtPct(acc, 1, true) : "--"} / ${netCash !== null ? fmtPct(netCash, 1, true) : "--"}`,
      sub: acc !== null && acc <= 0 ? "应计 ≤ 0（盈利含金量高）" : "净现金=(现金-总负债)/市值"
    }
  ];
  grid.innerHTML = cards.map(c => `
    <div class="dp-card">
      <div class="dp-lbl">${esc(c.lbl)}</div>
      <div class="dp-val">${esc(c.val)}</div>
      <div class="dp-sub">${esc(c.sub)}</div>
    </div>
  `).join("");
}

export function renderDcfWarning(snap) {
  const warnEl = document.getElementById("val-dcf-warn");
  if (!warnEl || !snap) return;
  const base = STATE.stock.dcfBase;
  const baseCF = getActiveBaseCashFlow(snap);
  const ttmNp = snap.qNow?.ttmNp ?? 0;
  const cycleStats = getActiveCycleStats(snap);
  const cycleRef5 = !snap.isFinancial ? computeCycleFcfStats(snap, 5, "mean") : null;
  const isHighCycleOverheated = !snap.isFinancial
    && (base === "fcf_ttm" || base === "fcf_cycle" || base === "np_ttm")
    && cycleRef5?.curPosLabel === "景气高位"
    && STATE.stock.dcfG1 > 8.0
    && baseCF > 0;

  if (snap.isFinancial && (base === "fcf_ttm" || base === "fcf_3y" || base === "fcf_cycle")) {
    warnEl.innerHTML = `<div class="alert-title">金融标的 FCF 口径失真提示</div><div class="alert-desc">银行/保险/券商的经营现金流含客户存贷款、保费准备金及同业资金变动（当前基期 ${fmtMoneyShort(baseCF)}），直接套用 FCF 会显著高估 DCF。建议切换为上方「TTM 归母净利」或「TTM 分红(DDM)」口径。</div>`;
    warnEl.classList.remove("hidden");
  } else if (!snap.isFinancial && base === "fcf_cycle" && (!(baseCF > 0))) {
    let title = "多年周期 FCF 为负提示";
    let desc = `当前所选周期窗口的自由现金流中枢 (${fmtMoneyShort(baseCF)}) ≤ 0，通常对应持续扩产期（高 CapEx）或深度下行周期；可尝试调整「周期长度」、切换「中位数」，或改用「常态均值回归」交叉验证。`;
    const cause = cycleStats?.negFcfCause || "";
    const nYrs = cycleStats?.actualYears ?? STATE.stock.dcfCycleYears;
    if (cause === "capex_inflecting") {
      title = "多年周期 FCF 为负 · 判定：高 CapEx 扩产压制（已现拐点）";
      desc = `近 ${nYrs} 年均值 FCF 为 ${fmtMoneyShort(baseCF)}，主要系资本开支吞噬：年均经营现金流 OCF 仍达 ${fmtMoneyShort(cycleStats.meanOcf)}（${cycleStats.posOcfCount}/${nYrs}年为正），但年均 CapEx 高达 ${fmtMoneyShort(cycleStats.meanCapex)}。最新 TTM CapEx 已较峰值（${cycleStats.peakCapexSample.label} ${fmtMoneyShort(cycleStats.peakCapexSample.capex)}）回落至 ${fmtMoneyShort(cycleStats.latestCapex)}，且最新 TTM FCF 已转正至 ${fmtMoneyShort(cycleStats.latestFcf)}；建议结合下方走势核查后切至「常态均值回归」或「TTM FCF」。`;
    } else if (cause === "capex_expansion") {
      title = "多年周期 FCF 为负 · 判定：高 CapEx 主动扩产压制";
      desc = `近 ${nYrs} 年均值 FCF 为 ${fmtMoneyShort(baseCF)}，并非经营造血恶化：年均 OCF 达 ${fmtMoneyShort(cycleStats.meanOcf)}（${cycleStats.posOcfCount}/${nYrs}年为正），主要因年均 CapEx 达 ${fmtMoneyShort(cycleStats.meanCapex)} 仍处高位扩产期（最新 CapEx ${fmtMoneyShort(cycleStats.latestCapex)}）；建议切换「常态均值回归」校验扩产后的常态盈利估值。`;
    } else if (cause === "mixed_capex_cycle") {
      title = "多年周期 FCF 为负 · 判定：前期高扩产 + 当期周期下行叠加";
      desc = `近 ${nYrs} 年均值 FCF 为 ${fmtMoneyShort(baseCF)}（年均 OCF ${fmtMoneyShort(cycleStats.meanOcf)} vs 年均 CapEx ${fmtMoneyShort(cycleStats.meanCapex)}），同时当前 TTM OCF（${fmtMoneyShort(cycleStats.latestOcf)}）已显著低于周期均值，需区分产能折旧消化与行业景气下行压力；可缩短周期长度至扩产后稳态年份或切「常态均值回归」观察。`;
    } else if (cause === "operating_downturn") {
      title = "多年周期 FCF 为负 · 判定：经营造血深度下行";
      desc = `近 ${nYrs} 年均值 FCF 为 ${fmtMoneyShort(baseCF)}，且年均经营现金流 OCF（${fmtMoneyShort(cycleStats.meanOcf)}）偏弱、正 OCF 仅 ${cycleStats.posOcfCount}/${nYrs} 年，并非单纯高 CapEx 所致，需重点排查主业盈利修复能力与资产负债表安全度。`;
    }
    warnEl.innerHTML = `<div class="val-warn-row"><div><div class="alert-title">${esc(title)}</div><div class="alert-desc">${esc(desc)}</div></div><div class="inline-group"><button type="button" class="val-jump-btn" data-action="switch-norm-rev">切换常态均值回归 →</button><button type="button" class="val-jump-btn" data-action="jump-capex">查看 CapEx 折线图 ↓</button></div></div>`;
    warnEl.classList.remove("hidden");
  } else if (isHighCycleOverheated) {
    const m = cycleRef5.curPosMeta;
    const lvlTxt = (m?.ocfARatio != null && m?.ebitARatio != null)
      ? `（OCF/资产 ${m.ocfARatio.toFixed(2)}x中位 · EBIT/资产 ${m.ebitARatio.toFixed(2)}x中位）`
      : "";
    warnEl.innerHTML = `<div class="val-warn-row"><div><div class="alert-title">景气高位防双重高估提示</div><div class="alert-desc">当前标的处于「景气高位」${esc(lvlTxt)}，且前 5 年增速 g₁ (${STATE.stock.dcfG1.toFixed(1)}%) 受涨价周期高基数拉动，直接按直线复利外推存在显著高估风险；建议一键切换「常态均值回归」（锁定最新净资产体量 + 中位 ROE 线性回归），或将 g₁ 手动压平至 2%–5%。</div></div><button type="button" class="val-jump-btn" data-action="switch-norm-rev">切换常态均值回归 →</button></div>`;
    warnEl.classList.remove("hidden");
  } else if (!snap.isFinancial && snap.minorityDiluted && !STATE.stock.dcfParentFcfAdj && (base === "fcf_ttm" || base === "fcf_cycle") && baseCF > 0) {
    warnEl.innerHTML = `<div class="val-warn-row"><div><div class="alert-title">少数股东稀释未折算提示</div><div class="alert-desc">该公司少数股东损益占比达 ${snap.minoritySharePct.toFixed(1)}%（归母净利占比 ${(snap.parentShareRatio * 100).toFixed(1)}% · ${esc(snap.parentShareBasis)}），直接按 100% 合并报表 FCF 折现会系统性高估母公司股东权益；建议开启「FCF归母折算」。</div></div><button type="button" class="val-jump-btn" data-action="enable-parent-fcf">开启归母折算 (×${(snap.parentShareRatio * 100).toFixed(0)}%) →</button></div>`;
    warnEl.classList.remove("hidden");
  } else if (!snap.isFinancial && base === "fcf_cycle" && cycleStats?.outlierSkewed && STATE.stock.dcfCycleAgg === "mean") {
    warnEl.innerHTML = `<div class="alert-title">周期极值偏离提示</div><div class="alert-desc">近 ${cycleStats.actualYears} 年 FCF 均值 (${fmtMoneyShort(cycleStats.meanFcf)}) 显著高于中位数 (${fmtMoneyShort(cycleStats.medianFcf)})，可能受单年极端景气拉高，建议切换「中位数」口径对照。</div>`;
    warnEl.classList.remove("hidden");
  } else if (!snap.isFinancial && base !== "np_ttm" && base !== "norm_rev" && baseCF > 0 && ttmNp > 0 && baseCF > ttmNp * (base === "fcf_cycle" ? 2.2 : 1.8)) {
    warnEl.innerHTML = `<div class="alert-title">基期现金流显著高于净利提示</div><div class="alert-desc">所选基期现金流 (${fmtMoneyShort(baseCF)}) 达 TTM 归母净利 (${fmtMoneyShort(ttmNp)}) 的 ${(baseCF / ttmNp).toFixed(1)} 倍，DCF 结果可能受营运资金波动放大，建议切换「多年周期FCF」或「常态均值回归」交叉核对。</div>`;
    warnEl.classList.remove("hidden");
  } else {
    warnEl.classList.add("hidden");
    warnEl.textContent = "";
  }
}

export function renderValuationModels() {
  const snap = STATE.stock.valSnap;
  if (!snap) return;
  syncValuationControls();
  renderDcfWarning(snap);
  renderFootballField(snap);
  renderDcfSensitivity(snap);
}

export function renderStockValuation() {
  const snap = computeValuationSnapshot();
  STATE.stock.valSnap = snap;
  autoFitDcfDefaults(snap);
  renderValuationKPIs(snap);
  if (STATE.activeTab === "stock") {
    renderValuationBandChart(snap);
  }
  renderValuationModels();
  renderDuPont(snap);
}
