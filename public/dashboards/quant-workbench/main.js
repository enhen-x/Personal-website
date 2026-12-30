import { esc, fmtNum, fmtPct, fmtMoneyShort, clamp, downloadCsv } from "./utils.js";
import { STATE, initPersistedLists, saveWatchlist, saveCompareList } from "./state.js";
import { initShell } from "./shell.js";
import { quantFetch, fetchFinancialsChecked, fetchSharesSafe, fetchStockBundle, unpackBundleKline, showGlobalAlert, clearGlobalAlert } from "./api.js";
import { renderHealthAndStatus, renderOverview, runSnapshotScan, runStockProbe, exportInspectReportCsv, loadInspectData } from "./inspect.js";
import {
  setScreenerHandlers,
  initScreenerSortOptions,
  applyScreenerPreset,
  clearScreenerInputs,
  setScreenerStrategyTab,
  renderScreenerTable,
  sortScreenerLocally,
  runScreener,
  enrichScreenerSlowVars,
  enrichScreenerPrVars,
  openScreenerForIndustry,
  getScreenerExportRows
} from "./screener.js";
import {
  setMacroHandlers,
  loadMacroValuationOverview,
  renderMacroValuationOverview,
  bindMacroEvents
} from "./macro-valuation.js";
import {
  renderStockKlineCharts,
  renderStockFinCharts,
  renderValuationBandChart,
  resizeStockCharts
} from "./charts.js";
import { FIELD_ZH, getActiveStatementRowsAndCols, renderStatementTable } from "./statements-table.js";
import { renderValuationModels, renderStockValuation, applyBaseModeChange, getNormModePresetValues } from "./valuation-ui.js";
import { renderEarningsAudit, loadWatchlistEarningsRadar } from "./earnings-audit.js";
import {
  COMPARE_RESEARCH_MODES,
  setCompareHandlers,
  syncStockWatchButton,
  getSortedDashboardHoldings,
  renderWatchlistBar,
  toggleCurrentStockWatchlist,
  addCompareStock,
  removeCompareStock,
  renderCompareBasketTags,
  syncCompareControls,
  loadComparePeers,
  getCompareRows,
  renderCompareScatter,
  renderCompareResults,
  performCompareSearch,
  loadIndustryCatalog,
  renderIndustryDropdowns,
  loadIndustryMembersBySelection,
  replaceBasketWithIndustryTop,
  openCompareForIndustry,
  loadAndRenderCompareIndustryOverview,
  renderCompareIndustryOverview,
  loadIndustryPeers,
  renderIndustryPeersPanel,
  addTopRecommendedPeers
} from "./compare.js";
import {
  setIndustryChampionsHandlers,
  loadIndustryChampions,
  bindIndustryChampionsEvents
} from "./industry-champions.js";
import {
  syncIndustryControls,
  loadIndustryCorrelation,
  renderIndustryCorrelation,
  bindIndustryEvents,
  resizeIndustryCharts
} from "./industry-corr.js";
import {
  setPortfolioHandlers,
  initPersistedPortfolioWeights,
  syncPortfolioControls,
  loadPortfolioData,
  renderPortfolioAll,
  renderPortfolioWatchlistBar,
  bindPortfolioEvents,
  resizePortfolioCharts
} from "./portfolio-opt.js";
import {
  setHoldingsHandlers,
  loadHoldingsData,
  ensureHoldingsLoadedSilently,
  renderHoldingsAll,
  bindHoldingsEvents,
  resizeHoldingsCharts
} from "./holdings.js";

if (window.self !== window.top) {
  document.documentElement.classList.add("is-embedded");
}

let _macroResizeObserver = null;

function syncMacroFrameHeight() {
  const frame = document.getElementById("macro-embed-frame");
  if (!(frame instanceof HTMLIFrameElement)) return;
  try {
    const doc = frame.contentDocument;
    if (!doc) return;
    const root = doc.querySelector(".wrap") || doc.body;
    if (!root) return;
    const h = Math.ceil(Math.max(root.getBoundingClientRect().height, root.scrollHeight || 0)) + 12;
    if (h > 300) frame.style.height = `${h}px`;
  } catch {
    // Ignore transient iframe access errors
  }
}

function initMacroIframeAutoResize() {
  const frame = document.getElementById("macro-embed-frame");
  if (!(frame instanceof HTMLIFrameElement)) return;
  const bind = () => {
    try {
      const doc = frame.contentDocument;
      if (!doc) return;
      doc.documentElement.style.overflowY = "hidden";
      if (_macroResizeObserver) {
        _macroResizeObserver.disconnect();
        _macroResizeObserver = null;
      }
      const target = doc.querySelector(".wrap") || doc.body;
      if (target && typeof ResizeObserver !== "undefined") {
        _macroResizeObserver = new ResizeObserver(() => {
          requestAnimationFrame(syncMacroFrameHeight);
        });
        _macroResizeObserver.observe(target);
      }
      syncMacroFrameHeight();
      try {
        const curTheme = document.documentElement.getAttribute("data-theme") || "light";
        frame.contentWindow?.postMessage({ type: "wb-theme", theme: curTheme }, window.location.origin);
      } catch {}
      setTimeout(syncMacroFrameHeight, 300);
      setTimeout(syncMacroFrameHeight, 1000);
    } catch {
      // Ignore transient iframe errors
    }
  };
  frame.addEventListener("load", bind);
  if (frame.contentDocument?.readyState === "complete") {
    bind();
  }
}

function parseHash() {
  const raw = (window.location.hash || "").replace(/^#/, "");
  if (!raw || raw === "macro") return { tab: "macro" };
  if (raw === "industry") return { tab: "industry" };
  if (raw === "portfolio") return { tab: "portfolio" };
  if (raw === "compare") return { tab: "compare" };
  if (raw === "stock") return { tab: "stock", code: null };
  if (raw.startsWith("stock/")) {
    const code = decodeURIComponent(raw.slice(6)).trim().toUpperCase();
    return { tab: "stock", code: code || null };
  }
  if (raw === "screener") return { tab: "screener" };
  if (raw === "inspect") return { tab: "inspect" };
  if (raw === "holdings") return { tab: "holdings" };
  return { tab: "macro" };
}

function setTab(tab, opts = {}) {
  const { updateHash = true, stockCode = null } = opts;
  if (stockCode) {
    STATE.stock.code = stockCode.trim().toUpperCase();
    STATE.stock.userPicked = true;
  }
  STATE.activeTab = tab;

  document.querySelectorAll("#primary-tabs button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  document.getElementById("pane-macro")?.classList.toggle("hidden", tab !== "macro");
  document.getElementById("pane-industry")?.classList.toggle("hidden", tab !== "industry");
  document.getElementById("pane-portfolio")?.classList.toggle("hidden", tab !== "portfolio");
  document.getElementById("pane-compare")?.classList.toggle("hidden", tab !== "compare");
  document.getElementById("pane-stock")?.classList.toggle("hidden", tab !== "stock");
  document.getElementById("pane-screener")?.classList.toggle("hidden", tab !== "screener");
  document.getElementById("pane-inspect")?.classList.toggle("hidden", tab !== "inspect");
  document.getElementById("pane-holdings")?.classList.toggle("hidden", tab !== "holdings");

  const noteEl = document.getElementById("tab-context-note");
  if (tab === "macro") {
    noteEl.textContent = "全A多维历史分位、31个申万一级行业估值温度地图、沪深300 ERP 与历史回测";
    if (!STATE.macro.loaded) {
      loadMacroValuationOverview(false);
    } else {
      renderMacroValuationOverview();
    }
    requestAnimationFrame(() => {
      syncMacroFrameHeight();
      try {
        document.getElementById("macro-embed-frame")?.contentWindow?.dispatchEvent(new Event("resize"));
      } catch {}
    });
  } else if (tab === "industry") {
    noteEl.textContent = "31 个申万一级行业流通市值加权（剔除次新<1年）相关性、PCA 因子拆解与固定行业对冲";
    syncIndustryControls();
    const wantKey = `${STATE.industry.window}|${STATE.industry.freq}|${STATE.industry.weighting}`;
    if (!STATE.industry.loaded || STATE.industry.loadedKey !== wantKey || !STATE.industry.data) {
      loadIndustryCorrelation(false);
    } else {
      requestAnimationFrame(() => renderIndustryCorrelation());
    }
  } else if (tab === "portfolio") {
    noteEl.textContent = "自选股组合多策略权重优化（相对乖离/波动率动态调仓、单股上下限与有效性反事实检验）";
    syncPortfolioControls();
    renderPortfolioWatchlistBar();
    const activeCodes = STATE.watchlist.map(x => x.code).filter(c => !STATE.portfolio.excludedCodes.includes(c));
    const wantKey = `${STATE.portfolio.window}|${activeCodes.join(",")}`;
    if (!STATE.portfolio.loaded || STATE.portfolio.loadedKey !== wantKey) {
      loadPortfolioData(false);
    } else {
      requestAnimationFrame(() => renderPortfolioAll());
    }
  } else if (tab === "compare") {
    noteEl.textContent = "同业多维横比：申万行业直选 + 红利 / 白马质量 / 周期三模式定位";
    renderCompareBasketTags();
    syncCompareControls();
    loadIndustryCatalog(false);
    if (!opts.skipCompareAutoLoad) {
      if (STATE.compare.peerMode === "industry" && STATE.compare.indL1) {
        loadIndustryMembersBySelection({ open: STATE.compare.peerOpen });
        loadAndRenderCompareIndustryOverview(false);
      } else if (STATE.compare.codes.length) {
        const anchor = STATE.compare.peerAnchorCode && STATE.compare.codes.includes(STATE.compare.peerAnchorCode)
          ? STATE.compare.peerAnchorCode
          : STATE.compare.codes[0];
        loadIndustryPeers(anchor, { open: STATE.compare.peerOpen });
      } else {
        renderIndustryPeersPanel();
      }
      if (!STATE.compare.loaded || STATE.compare.dirty) {
        loadComparePeers(false);
      } else {
        renderCompareResults();
      }
      loadIndustryChampions(false);
    }
  } else if (tab === "stock") {
    noteEl.textContent = "个股复权行情、历史分位带、多维绝对估值、财报排雷与三表";
    const syncAndLoadStock = () => {
      syncStockWatchButton();
      renderWatchlistBar();
      if (STATE.stock.loadedCode !== STATE.stock.code || !STATE.stock.klineData) {
        loadStockDashboard(STATE.stock.code);
      } else {
        requestAnimationFrame(() => renderAllStockCharts());
      }
      if (STATE.activeTab === "stock") {
        const targetHash = `#stock/${encodeURIComponent(STATE.stock.code)}`;
        if (window.location.hash !== targetHash) history.replaceState(null, "", targetHash);
      }
    };

    if (!stockCode && !STATE.stock.userPicked) {
      const topNow = getSortedDashboardHoldings()[0];
      if (topNow?.thscode) {
        STATE.stock.code = String(topNow.thscode).trim().toUpperCase();
        syncAndLoadStock();
      } else if (!STATE.holdings.data && !STATE.holdings.loaded) {
        renderWatchlistBar();
        ensureHoldingsLoadedSilently().then((data) => {
          if (!STATE.stock.userPicked) {
            const top = getSortedDashboardHoldings()[0];
            if (top?.thscode) STATE.stock.code = String(top.thscode).trim().toUpperCase();
          }
          if (STATE.activeTab === "stock") {
            syncAndLoadStock();
            if (!data) renderWatchlistBar({ failed: true });
          }
        });
      } else {
        syncAndLoadStock();
      }
    } else {
      syncAndLoadStock();
    }
  } else if (tab === "screener") {
    noteEl.textContent = "103 字段预计算快照 + 增强型市赚率 PR-v2 + 实证慢变量五件套（后端直出 · 申万行业分轨 · 双5红利 · 去壳30%）";
    if (!STATE.screenerLoaded) runScreener(false);
  } else if (tab === "inspect") {
    noteEl.textContent = "全库就绪度、数据新鲜度、同步任务与个股样本交叉检验";
    if (!STATE.inspectLoaded) loadInspectData();
  } else if (tab === "holdings") {
    noteEl.textContent = "合并持仓明细、行业分布、区间净值走势、交易记录与清仓复盘（每交易日 20:30 自动同步）";
    if (!STATE.holdings.loaded) loadHoldingsData(false);
    else requestAnimationFrame(() => renderHoldingsAll());
  }

  if (updateHash) {
    const targetHash = tab === "stock"
      ? `#stock/${encodeURIComponent(STATE.stock.code)}`
      : `#${tab}`;
    if (window.location.hash !== targetHash) {
      history.replaceState(null, "", targetHash);
    }
  }
}

function renderAllStockCharts() {
  if (STATE.activeTab !== "stock") return;
  renderStockKlineCharts();
  if (STATE.stock.valSnap) {
    renderValuationBandChart(STATE.stock.valSnap);
  }
  renderEarningsAudit();
  renderStockFinCharts();
}

function renderStockKPIs() {
  const kData = STATE.stock.klineData;
  const fin = STATE.stock.finData;
  const items = kData?.items || [];
  const unadjItems = STATE.stock.valKlineData?.items || (kData?.adjust === "none" ? items : []);
  const sym = kData?.symbol || STATE.stock.valKlineData?.symbol || fin?.symbol || { thscode: STATE.stock.code, name: "" };

  document.getElementById("stk-current-title").textContent = `${sym.thscode || STATE.stock.code} ${sym.name || ""}`;
  const badge = document.getElementById("stk-current-badge");
  badge.className = "status-pill pill-pass";
  badge.textContent = `${sym.exchange || "--"} · ${sym.currency || "CNY"}`;
  const resolvedCode = (sym.thscode || STATE.stock.code || "").trim().toUpperCase();
  if (resolvedCode && sym.name) {
    STATE.compare.names[resolvedCode] = sym.name;
    const wlHit = STATE.watchlist.find(it => it.code === resolvedCode);
    if (wlHit && wlHit.name !== sym.name) {
      wlHit.name = sym.name;
      saveWatchlist();
      renderWatchlistBar();
    }
  }
  syncStockWatchButton();
  renderWatchlistBar();

  if (unadjItems.length) {
    const last = unadjItems[unadjItems.length - 1];
    const prev = unadjItems.length > 1 ? unadjItems[unadjItems.length - 2] : last;
    const dayPct = prev.close > 0 ? ((last.close / prev.close - 1) * 100) : 0;

    document.getElementById("stk-kpi1-val").textContent = `¥${fmtNum(last.close)}`;
    const p1 = document.getElementById("stk-kpi1-pill");
    p1.className = `status-pill ${dayPct >= 0 ? "pill-hot" : "pill-pass"}`;
    p1.textContent = fmtPct(dayPct, 2, true);
    document.getElementById("stk-kpi1-bar").style.width = `${clamp(50 + dayPct * 5, 5, 100)}%`;
    document.getElementById("stk-kpi1-bar").style.background = dayPct >= 0 ? "var(--crimson)" : "var(--emerald)";
    const m1 = document.getElementById("stk-kpi1-meta");
    m1.textContent = `${last.date} · 成交 ${fmtMoneyShort(last.turnover)}`;
    m1.title = `交易日 ${last.date} · 不复权口径 · 成交额 ${fmtMoneyShort(last.turnover)}`;
  } else {
    document.getElementById("stk-kpi1-val").textContent = "--";
    document.getElementById("stk-kpi1-meta").textContent = "暂无不复权行情数据";
  }

  const k2v = document.getElementById("stk-kpi2-val");
  if (k2v) {
    if (items.length) {
      const last = items[items.length - 1];
      const first = items[0];
      const periodPct = first.close > 0 ? ((last.close / first.close - 1) * 100) : 0;
      let hi = -Infinity;
      let lo = Infinity;
      for (const it of items) {
        if (it.high != null && it.high > hi) hi = it.high;
        if (it.low != null && it.low < lo) lo = it.low;
      }

      k2v.textContent = fmtPct(periodPct, 2, true);
      const p2 = document.getElementById("stk-kpi2-pill");
      if (p2) {
        p2.className = `status-pill ${periodPct >= 0 ? "pill-hot" : "pill-pass"}`;
        p2.textContent = `${items.length} 交易日`;
      }
      const posInRange = hi > lo ? ((last.close - lo) / (hi - lo)) * 100 : 50;
      const b2 = document.getElementById("stk-kpi2-bar");
      if (b2) b2.style.width = `${clamp(posInRange, 0, 100)}%`;
      const m2 = document.getElementById("stk-kpi2-meta");
      if (m2) m2.textContent = `区间低 ${fmtNum(lo)} / 高 ${fmtNum(hi)} · 当前位于区间 ${posInRange.toFixed(0)}% 分位`;
    } else {
      k2v.textContent = "--";
      const m2 = document.getElementById("stk-kpi2-meta");
      if (m2) m2.textContent = "暂无区间数据";
    }
  }

  const inc0 = fin?.income_statements?.[0];
  const bal0 = fin?.balance_sheets?.[0];
  const cfs0 = fin?.cash_flow_statements?.[0];

  if (inc0) {
    document.getElementById("stk-kpi3-val").textContent = `${inc0.fiscal_year || "--"}${inc0.fiscal_period || ""}`;
    document.getElementById("stk-kpi3-pill").textContent = inc0.report_date || "--";
    const m3 = document.getElementById("stk-kpi3-meta");
    m3.textContent = `期末 ${inc0.period_end || "--"} · ${fin.income_statements.length} 期`;
    m3.title = `报告期末: ${inc0.period_end || "--"} · 累计加载 ${fin.income_statements.length} 期`;

    document.getElementById("stk-kpi4-val").textContent = fmtMoneyShort(inc0.q_parent_holder_net_profit);
    const qMargin = inc0.q_operating_income > 0 && inc0.q_parent_holder_net_profit !== null
      ? (inc0.q_parent_holder_net_profit / inc0.q_operating_income) * 100
      : null;
    const p4 = document.getElementById("stk-kpi4-pill");
    p4.className = `status-pill ${qMargin !== null && qMargin >= 15 ? "pill-pass" : "pill-mid"}`;
    p4.textContent = qMargin !== null ? `净利率 ${qMargin.toFixed(1)}%` : "单季";
    document.getElementById("stk-kpi4-bar").style.width = `${clamp((qMargin || 0) * 2, 0, 100)}%`;
    const m4 = document.getElementById("stk-kpi4-meta");
    m4.textContent = `营收 ${fmtMoneyShort(inc0.q_operating_income)} · 累计 ${fmtMoneyShort(inc0.parent_holder_net_profit)}`;
    m4.title = `单季营收 ${fmtMoneyShort(inc0.q_operating_income)} · 累计归母净利 ${fmtMoneyShort(inc0.parent_holder_net_profit)}`;
  } else {
    document.getElementById("stk-kpi3-val").textContent = "--";
    document.getElementById("stk-kpi4-val").textContent = "--";
  }

  if (bal0 || cfs0) {
    const debtPct = bal0?.debt_to_assets_pct;
    const qOcf = cfs0?.q_act_cash_flow_net;
    const qNp = inc0?.q_parent_holder_net_profit;
    const ratio = qOcf !== null && qOcf !== undefined && qNp > 0 ? qOcf / qNp : null;

    document.getElementById("stk-kpi5-val").textContent = debtPct !== null && debtPct !== undefined ? `${Number(debtPct).toFixed(1)}%` : "--";
    const p5 = document.getElementById("stk-kpi5-pill");
    p5.className = `status-pill ${ratio !== null && ratio >= 0.8 ? "pill-pass" : "pill-mid"}`;
    p5.textContent = ratio !== null ? `OCF/净利 ${ratio.toFixed(2)}x` : "负债率";
    document.getElementById("stk-kpi5-bar").style.width = `${clamp(debtPct || 0, 0, 100)}%`;
    const m5 = document.getElementById("stk-kpi5-meta");
    m5.textContent = `OCF ${fmtMoneyShort(qOcf)} · 资产 ${fmtMoneyShort(bal0?.assets_total)}`;
    m5.title = `单季经营现金流 ${fmtMoneyShort(qOcf)} · 资产总计 ${fmtMoneyShort(bal0?.assets_total)}`;
  } else {
    document.getElementById("stk-kpi5-val").textContent = "--";
  }
}

async function loadStockKlineOnly() {
  const code = STATE.stock.code;
  const bundle = STATE.stock.bundleCode === code ? STATE.stock.bundleRaw : null;
  const bRows = Array.isArray(bundle?.kline_rows) ? bundle.kline_rows : null;
  if (bRows && (bRows.length >= STATE.stock.klineLimit || bRows.length < (bundle._requestedKlineLimit || 0))) {
    const kData = unpackBundleKline(bundle, STATE.stock.adjust, STATE.stock.klineLimit);
    clearGlobalAlert();
    STATE.stock.klineData = kData;
    renderStockKPIs();
    renderStockKlineCharts();
    return;
  }

  document.getElementById("chart-stk-price").innerHTML = `<div class="chart-empty">加载 ${esc(code)} 日 K 线中…</div>`;
  document.getElementById("chart-stk-vol").innerHTML = `<div class="chart-empty">加载成交量中…</div>`;

  try {
    const kData = await quantFetch(`/api/stocks/${encodeURIComponent(code)}/kline`, {
      adjust: STATE.stock.adjust,
      limit: STATE.stock.klineLimit
    });
    if (STATE.stock.code !== code) return;
    clearGlobalAlert();
    STATE.stock.klineData = kData;
    let shouldReval = false;
    if (STATE.stock.adjust === "none" && STATE.stock.klineLimit >= 1250 && STATE.stock.valAllLoadedCode !== code) {
      STATE.stock.valKlineData = kData;
      shouldReval = true;
    }
    if (STATE.stock.adjust !== "none" && STATE.stock.klineLimit >= 250) {
      STATE.stock.valFwdKlineData = kData;
      STATE.stock.valFwdLoadedCode = code;
      shouldReval = true;
    }
    if (shouldReval) {
      renderStockValuation();
    }
    renderStockKPIs();
    renderStockKlineCharts();
  } catch (err) {
    document.getElementById("chart-stk-price").innerHTML = `<div class="chart-empty">K线加载失败：${esc(err.message)}</div>`;
    document.getElementById("chart-stk-vol").innerHTML = `<div class="chart-empty">--</div>`;
    showGlobalAlert(err);
  }
}

async function loadStockFinancialsOnly() {
  try {
    const finData = await fetchFinancialsChecked(STATE.stock.code, STATE.stock.stmtLimit);
    clearGlobalAlert();
    STATE.stock.finData = finData;
    if (STATE.stock.stmtLimit >= 40 && STATE.stock.valAllLoadedCode !== STATE.stock.code) {
      STATE.stock.valFinData = finData;
      renderStockValuation();
    }
    renderStockKPIs();
    renderEarningsAudit();
    renderStockFinCharts();
    renderStatementTable();
  } catch (err) {
    showGlobalAlert(err);
  }
}

async function loadFullHistoryValuation() {
  const code = STATE.stock.code;
  if (!code) return;
  if (STATE.stock.valAllLoadedCode === code) {
    if (STATE.stock.valFinData || STATE.stock.finData) renderStockValuation();
    return;
  }

  const statsEl = document.getElementById("val-band-stats");
  const box = document.getElementById("chart-stk-valband");
  if (statsEl) statsEl.textContent = "正在拉取全历史不复权行情与财报（最长覆盖 20+ 年）…";
  if (box) box.innerHTML = `<div class="chart-empty">正在载入全历史估值分位带…</div>`;

  try {
    let kAll = null;
    let finAll = null;
    let shareAll = STATE.stock.shareData;
    try {
      const bundle = await fetchStockBundle(code, { klineLimit: 6000, finLimit: 160, sharesLimit: 500 });
      if (STATE.stock.code !== code) return;
      STATE.stock.bundleRaw = bundle;
      STATE.stock.bundleCode = code;
      kAll = unpackBundleKline(bundle, "none", 6000);
      finAll = bundle.financials;
      shareAll = bundle.shares || shareAll;
    } catch (bundleErr) {
      if (bundleErr?.status !== 404 && bundleErr?.status !== 400) throw bundleErr;
      const needShares = STATE.stock.shareData?.symbol?.thscode !== code || ((STATE.stock.shareData?.items?.length || 0) >= 200);
      [kAll, finAll, shareAll] = await Promise.all([
        quantFetch(`/api/stocks/${encodeURIComponent(code)}/kline`, { adjust: "none", limit: 6000 }),
        fetchFinancialsChecked(code, 160),
        needShares ? fetchSharesSafe(code, 500) : Promise.resolve(STATE.stock.shareData)
      ]);
    }
    if (STATE.stock.code !== code) return;
    STATE.stock.valKlineData = kAll;
    STATE.stock.valFinData = finAll;
    if (shareAll) STATE.stock.shareData = shareAll;
    STATE.stock.valAllLoadedCode = code;
    STATE.stock.eaFullFinLoadedCode = code;
    clearGlobalAlert();
    if (STATE.stock.valWindow === "all") {
      renderStockValuation();
    }
    renderEarningsAudit();
  } catch (err) {
    showGlobalAlert(err);
    if (STATE.stock.code === code && (STATE.stock.valFinData || STATE.stock.finData)) {
      renderStockValuation();
    }
  }
}

let _eaFullFinLoadingCode = "";
function needsFullEarningsHistory() {
  const spans = [
    STATE.stock.eaTrendSpan,
    STATE.stock.eaWcSpan,
    STATE.stock.eaMeSpan,
    STATE.stock.eaDupontSpan,
    STATE.stock.eaDebtSpan,
    STATE.stock.eaShareholderSpan,
    STATE.stock.eaGrowthSpan
  ];
  return spans.some(v => v === "40" || v === "all");
}

async function ensureFullEarningsHistory(needFullKline = false) {
  const code = STATE.stock.code;
  if (!code) return;
  const hasFullFin = STATE.stock.eaFullFinLoadedCode === code || STATE.stock.valAllLoadedCode === code;
  const hasFullKline = STATE.stock.valAllLoadedCode === code;
  const wantKline = needFullKline || STATE.stock.eaShareholderMode === "annual_return";
  if (hasFullFin && (!wantKline || hasFullKline)) return;
  if (_eaFullFinLoadingCode === code) return;
  _eaFullFinLoadingCode = code;

  const descEl = document.getElementById("ea-header-desc");
  if (descEl) descEl.textContent = wantKline ? "正在拉取全上市历史财报与行情（最长覆盖 40 年）…" : "正在拉取全上市历史财报（最长覆盖 40 年）…";

  try {
    let finAll = hasFullFin ? STATE.stock.valFinData : null;
    let shareAll = STATE.stock.shareData;
    let kAll = null;
    if (wantKline && !hasFullKline) {
      try {
        const bundle = await fetchStockBundle(code, { klineLimit: 6000, finLimit: 160, sharesLimit: 500 });
        if (STATE.stock.code !== code) return;
        STATE.stock.bundleRaw = bundle;
        STATE.stock.bundleCode = code;
        kAll = unpackBundleKline(bundle, "none", 6000);
        finAll = bundle.financials || finAll;
        shareAll = bundle.shares || shareAll;
      } catch (bundleErr) {
        if (bundleErr?.status !== 404 && bundleErr?.status !== 400) throw bundleErr;
        const needShares = STATE.stock.shareData?.symbol?.thscode !== code || ((STATE.stock.shareData?.items?.length || 0) >= 200);
        [finAll, shareAll, kAll] = await Promise.all([
          hasFullFin ? Promise.resolve(STATE.stock.valFinData) : fetchFinancialsChecked(code, 160),
          needShares ? fetchSharesSafe(code, 500) : Promise.resolve(STATE.stock.shareData),
          quantFetch(`/api/stocks/${encodeURIComponent(code)}/kline`, { adjust: "none", limit: 6000 })
        ]);
      }
    } else {
      const needShares = STATE.stock.shareData?.symbol?.thscode !== code || ((STATE.stock.shareData?.items?.length || 0) >= 200);
      [finAll, shareAll] = await Promise.all([
        hasFullFin ? Promise.resolve(STATE.stock.valFinData) : fetchFinancialsChecked(code, 160),
        needShares ? fetchSharesSafe(code, 500) : Promise.resolve(STATE.stock.shareData)
      ]);
    }
    if (STATE.stock.code !== code) return;
    if (finAll) STATE.stock.valFinData = finAll;
    if (shareAll) STATE.stock.shareData = shareAll;
    if (kAll) {
      STATE.stock.valKlineData = kAll;
      STATE.stock.valAllLoadedCode = code;
    }
    STATE.stock.eaFullFinLoadedCode = code;
    clearGlobalAlert();
    renderEarningsAudit();
    renderStockValuation();
  } catch (err) {
    showGlobalAlert(err);
    if (STATE.stock.code === code) renderEarningsAudit();
  } finally {
    if (_eaFullFinLoadingCode === code) _eaFullFinLoadingCode = "";
  }
}

async function loadStockDashboard(code) {
  const clean = (code || STATE.stock.code || "600519.SH").trim().toUpperCase();
  STATE.stock.code = clean;
  STATE.stock.loadedCode = clean;
  syncStockWatchButton();
  renderWatchlistBar();
  STATE.stock.dcfAutoFittedCode = "";
  STATE.stock.valAllLoadedCode = "";
  STATE.stock.eaFullFinLoadedCode = "";
  STATE.stock.shareData = null;
  STATE.stock.valFwdKlineData = null;
  STATE.stock.valFwdLoadedCode = "";
  STATE.stock.eaPeriod = "";

  document.getElementById("chart-stk-price").innerHTML = `<div class="chart-empty wb-skel wb-skel-block">正在载入 ${esc(clean)} 行情…</div>`;
  document.getElementById("chart-stk-vol").innerHTML = `<div class="chart-empty wb-skel">载入中…</div>`;
  document.getElementById("chart-stk-valband").innerHTML = `<div class="chart-empty wb-skel wb-skel-block">计算历史估值分位带中…</div>`;
  document.getElementById("chart-stk-profit").innerHTML = `<div class="chart-empty wb-skel">正在载入财报…</div>`;
  document.getElementById("chart-stk-cash").innerHTML = `<div class="chart-empty wb-skel">载入中…</div>`;

  try {
    const wantAll = STATE.stock.valWindow === "all";
    const wantFullEaFin = wantAll || needsFullEarningsHistory();
    const wantFullEaKline = wantAll || (STATE.stock.eaShareholderMode === "annual_return" && (STATE.stock.eaShareholderSpan === "40" || STATE.stock.eaShareholderSpan === "all"));
    const valKlineLimit = wantFullEaKline ? 6000 : 1250;
    const valFinLimit = wantFullEaFin ? 160 : Math.max(40, STATE.stock.stmtLimit);
    const sharesLimit = wantFullEaFin ? 500 : 200;
    const bundleKlineLimit = Math.max(STATE.stock.klineLimit, valKlineLimit);

    let kData = null;
    let finData = null;
    let valKData = null;
    let fwdKData = null;
    let shareData = null;

    try {
      const bundle = await fetchStockBundle(clean, {
        klineLimit: bundleKlineLimit,
        finLimit: valFinLimit,
        sharesLimit
      });
      if (STATE.stock.code !== clean) return;
      STATE.stock.bundleRaw = bundle;
      STATE.stock.bundleCode = clean;
      kData = unpackBundleKline(bundle, STATE.stock.adjust, STATE.stock.klineLimit);
      valKData = unpackBundleKline(bundle, "none", valKlineLimit);
      fwdKData = STATE.stock.adjust === "forward" && STATE.stock.klineLimit >= 260
        ? kData
        : unpackBundleKline(bundle, "forward", Math.max(260, STATE.stock.klineLimit));
      finData = bundle.financials;
      shareData = bundle.shares || null;
    } catch (bundleErr) {
      // Fallback to legacy 4-endpoint loading if backend has not yet deployed /bundle
      if (bundleErr?.status !== 404 && bundleErr?.status !== 400) throw bundleErr;
      STATE.stock.bundleRaw = null;
      STATE.stock.bundleCode = "";
      const needExtraValKline = !(STATE.stock.adjust === "none" && STATE.stock.klineLimit >= valKlineLimit);
      const hasFwdInMain = STATE.stock.adjust !== "none" && STATE.stock.klineLimit >= 250;
      const reqs = [
        quantFetch(`/api/stocks/${encodeURIComponent(clean)}/kline`, {
          adjust: STATE.stock.adjust,
          limit: STATE.stock.klineLimit
        }),
        fetchFinancialsChecked(clean, valFinLimit)
      ];
      let valKIdx = -1;
      if (needExtraValKline) {
        valKIdx = reqs.length;
        reqs.push(quantFetch(`/api/stocks/${encodeURIComponent(clean)}/kline`, {
          adjust: "none",
          limit: valKlineLimit
        }));
      }
      let fwdKIdx = -1;
      if (!hasFwdInMain) {
        fwdKIdx = reqs.length;
        reqs.push(quantFetch(`/api/stocks/${encodeURIComponent(clean)}/kline`, {
          adjust: "forward",
          limit: 260
        }));
      }
      const shareIdx = reqs.length;
      reqs.push(fetchSharesSafe(clean, sharesLimit));

      const results = await Promise.all(reqs);
      if (STATE.stock.code !== clean) return;
      kData = results[0];
      finData = results[1];
      valKData = valKIdx >= 0 ? results[valKIdx] : kData;
      fwdKData = fwdKIdx >= 0 ? results[fwdKIdx] : kData;
      shareData = results[shareIdx] || null;
    }

    clearGlobalAlert();
    STATE.stock.klineData = kData;
    STATE.stock.valKlineData = valKData;
    STATE.stock.valFwdKlineData = fwdKData;
    STATE.stock.valFwdLoadedCode = clean;
    STATE.stock.valFinData = finData;
    STATE.stock.shareData = shareData;
    STATE.stock.valAllLoadedCode = wantFullEaKline ? clean : "";
    STATE.stock.eaFullFinLoadedCode = wantFullEaFin ? clean : "";
    if (STATE.stock.stmtLimit < valFinLimit) {
      STATE.stock.finData = {
        symbol: finData.symbol,
        income_statements: (finData.income_statements || []).slice(0, STATE.stock.stmtLimit),
        balance_sheets: (finData.balance_sheets || []).slice(0, STATE.stock.stmtLimit),
        cash_flow_statements: (finData.cash_flow_statements || []).slice(0, STATE.stock.stmtLimit),
        adjustment_events: finData.adjustment_events || []
      };
    } else {
      STATE.stock.finData = finData;
    }

    // Progressive render: paint KPIs + primary K-line chart on the first frame, then valuation/audit/tables
    renderStockKPIs();
    renderStockKlineCharts();
    if (!STATE.holdings.data) {
      ensureHoldingsLoadedSilently().then((data) => {
        renderWatchlistBar({ failed: !data });
        if (data && STATE.activeTab === "stock" && STATE.stock.code === clean && STATE.stock.klineData) {
          renderStockKlineCharts();
        }
      });
    }
    requestAnimationFrame(() => {
      if (STATE.stock.code !== clean) return;
      renderStockValuation();
      if (STATE.activeTab === "stock" && STATE.stock.valSnap) {
        renderValuationBandChart(STATE.stock.valSnap);
      }
      renderEarningsAudit();
      renderStockFinCharts();
      renderStatementTable();
      if (STATE.stock.eaWatchlistOpen) {
        loadWatchlistEarningsRadar((c) => {
          setTab("stock", { stockCode: c });
          loadStockDashboard(c);
        });
      }
    });
  } catch (err) {
    document.getElementById("chart-stk-price").innerHTML = `<div class="chart-empty">标的数据加载失败：${esc(err.message)}</div>`;
    document.getElementById("chart-stk-valband").innerHTML = `<div class="chart-empty">--</div>`;
    document.getElementById("chart-stk-profit").innerHTML = `<div class="chart-empty">--</div>`;
    document.getElementById("chart-stk-cash").innerHTML = `<div class="chart-empty">--</div>`;
    showGlobalAlert(err);
  }
}

/* ==================== Search Autocomplete ==================== */
let searchTimer = null;
let cmpSearchTimer = null;
async function performStockSearch() {
  const q = document.getElementById("stk-search-input").value.trim();
  const exchange = document.getElementById("stk-search-ex").value;
  const dd = document.getElementById("stk-search-dropdown");

  if (!q) {
    dd.classList.add("hidden");
    return;
  }

  try {
    const res = await quantFetch("/api/stocks", { q, exchange: exchange || undefined, limit: 15 });
    const items = res.items || [];
    if (!items.length) {
      dd.innerHTML = `<div class="search-opt flat">未找到匹配 “${esc(q)}” 的标的</div>`;
    } else {
      dd.innerHTML = items.map(it => `
        <div class="search-opt" data-code="${esc(it.thscode)}">
          <span><strong>${esc(it.thscode)}</strong> · ${esc(it.name || it.ticker)}</span>
          <span class="mini-pill">${esc(it.exchange || "--")}</span>
        </div>
      `).join("");
      dd.querySelectorAll(".search-opt[data-code]").forEach(el => {
        el.addEventListener("click", () => {
          const c = el.dataset.code;
          document.getElementById("stk-search-input").value = c;
          dd.classList.add("hidden");
          setTab("stock", { stockCode: c });
          loadStockDashboard(c);
        });
      });
    }
    dd.classList.remove("hidden");
  } catch {
    dd.classList.add("hidden");
  }
}

function bindEvents() {
  document.querySelectorAll("#primary-tabs button").forEach(btn => {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  });

  document.getElementById("btn-refresh-global").addEventListener("click", () => loadInspectData(true));
  document.getElementById("btn-rerun-overview").addEventListener("click", () => loadInspectData(true));
  document.getElementById("btn-snap-scan").addEventListener("click", () => runSnapshotScan(true));
  document.getElementById("btn-inspect-csv").addEventListener("click", () => exportInspectReportCsv());
  document.getElementById("btn-retry-active").addEventListener("click", () => {
    if (STATE.activeTab === "inspect") loadInspectData(true);
    else if (STATE.activeTab === "screener") runScreener(false);
    else if (STATE.activeTab === "compare") loadComparePeers(true);
    else if (STATE.activeTab === "industry") loadIndustryCorrelation(true);
    else if (STATE.activeTab === "portfolio") loadPortfolioData(true);
    else if (STATE.activeTab === "holdings") loadHoldingsData(true);
    else if (STATE.activeTab === "macro") {
      loadMacroValuationOverview(true);
      const f = document.getElementById("macro-embed-frame");
      if (f instanceof HTMLIFrameElement && f.getAttribute("src")) f.src = f.src;
    }
    else loadStockDashboard(STATE.stock.code);
  });

  // Tab 1 probe
  document.getElementById("btn-run-probe").addEventListener("click", () => {
    runStockProbe(document.getElementById("probe-code-input").value);
  });
  document.getElementById("probe-code-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runStockProbe(e.target.value);
  });
  document.querySelectorAll(".probe-chip").forEach(btn => {
    btn.addEventListener("click", () => runStockProbe(btn.dataset.code));
  });
  document.getElementById("btn-probe-to-stock").addEventListener("click", () => {
    const code = document.getElementById("probe-code-input").value.trim().toUpperCase() || "600519.SH";
    setTab("stock", { stockCode: code });
    loadStockDashboard(code);
  });

  // Tab 2 screener
  document.querySelectorAll(".scr-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      applyScreenerPreset(btn.dataset.preset);
      runScreener(true);
    });
  });
  document.getElementById("btn-scr-reset").addEventListener("click", () => {
    clearScreenerInputs();
    document.querySelectorAll(".scr-preset").forEach(b => b.classList.remove("active"));
    runScreener(true);
  });
  document.getElementById("btn-scr-apply").addEventListener("click", () => runScreener(true));
  document.getElementById("scr-form").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runScreener(true);
  });
  const handleSortChange = () => {
    const sb = document.getElementById("f-sort-by").value;
    const sd = document.getElementById("f-sort-dir").value;
    if (!STATE.screenerLoaded || !sortScreenerLocally(sb, sd)) {
      runScreener(true);
    }
  };
  document.getElementById("f-sort-by").addEventListener("change", handleSortChange);
  document.getElementById("f-sort-dir").addEventListener("change", handleSortChange);
  document.getElementById("f-limit").addEventListener("change", () => runScreener(true));
  ["f-ex-shell30", "f-ex-st", "f-ex-bj", "f-sw-l1", "f-per-ind", "f-pr-track", "f-pr-double5", "f-pr-util-kr", "f-pr-clean-only", "f-pr-min5y"].forEach(id => {
    document.getElementById(id)?.addEventListener("change", () => runScreener(true));
  });
  document.querySelectorAll(".scr-strat-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      const strat = btn.dataset.strat === "pr" ? "pr" : "slow";
      setScreenerStrategyTab(strat);
      const link = document.getElementById("scr-strat-link");
      if (link) {
        if (strat === "pr") {
          link.textContent = "PR-v2 理论与五层漏斗说明 →";
          link.onclick = (ev) => {
            ev.preventDefault();
            const guide = document.querySelector(".scr-pr-guide");
            if (guide) {
              guide.open = true;
              guide.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
          };
        } else {
          link.textContent = "查看实证研究全文 →";
          link.onclick = null;
        }
      }
    });
  });
  document.getElementById("btn-scr-enrich")?.addEventListener("click", () => enrichScreenerSlowVars());
  document.getElementById("btn-scr-pr-enrich")?.addEventListener("click", () => enrichScreenerPrVars());

  document.querySelectorAll("#seg-scr-view button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-scr-view button").forEach(b => b.classList.toggle("active", b === btn));
      const prevView = STATE.screener.view;
      STATE.screener.view = btn.dataset.view;
      if (STATE.screener.view === "pr") {
        setScreenerStrategyTab("pr");
      } else if (STATE.screener.view === "slow") {
        setScreenerStrategyTab("slow");
      }
      if (!STATE.screenerLoaded) {
        runScreener(false);
      } else if (prevView !== STATE.screener.view) {
        renderScreenerTable();
      }
    });
  });

  document.getElementById("btn-scr-prev").addEventListener("click", () => {
    STATE.screener.offset = Math.max(0, STATE.screener.offset - STATE.screener.limit);
    runScreener(false);
  });
  document.getElementById("btn-scr-next").addEventListener("click", () => {
    STATE.screener.offset = STATE.screener.offset + STATE.screener.limit;
    runScreener(false);
  });

  document.getElementById("btn-scr-csv").addEventListener("click", () => {
    const items = getScreenerExportRows();
    if (!items.length) return;
    const allKeys = Object.keys(items[0]).filter(k => !k.startsWith("_"));
    downloadCsv(
      `screener_${new Date().toISOString().slice(0, 10)}.csv`,
      allKeys,
      items.map(it => allKeys.map(k => it[k]))
    );
  });

  // Tab 3 stock search & controls
  const searchInput = document.getElementById("stk-search-input");
  searchInput.addEventListener("input", () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(performStockSearch, 250);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      document.getElementById("stk-search-dropdown").classList.add("hidden");
      const val = searchInput.value.trim().toUpperCase();
      if (/^\d{6}\.(SH|SZ|BJ)$/.test(val)) {
        setTab("stock", { stockCode: val });
        loadStockDashboard(val);
      } else {
        performStockSearch();
      }
    }
  });
  document.getElementById("stk-search-ex").addEventListener("change", performStockSearch);
  document.getElementById("btn-stk-go").addEventListener("click", () => {
    const val = searchInput.value.trim().toUpperCase();
    document.getElementById("stk-search-dropdown").classList.add("hidden");
    if (/^\d{6}\.(SH|SZ|BJ)$/.test(val)) {
      setTab("stock", { stockCode: val });
      loadStockDashboard(val);
    } else {
      performStockSearch();
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".stock-search-wrap")) {
      document.getElementById("stk-search-dropdown").classList.add("hidden");
      const cdd = document.getElementById("cmp-search-dropdown");
      if (cdd) cdd.classList.add("hidden");
    }
  });

  document.getElementById("btn-stk-watch").addEventListener("click", toggleCurrentStockWatchlist);
  document.getElementById("btn-stk-to-compare").addEventListener("click", () => {
    const code = (STATE.stock.code || "").trim().toUpperCase();
    const sym = STATE.stock.valSnap?.symSnap || STATE.stock.finData?.symbol || STATE.stock.klineData?.symbol;
    const name = sym?.name || STATE.compare.names[code] || "";
    addCompareStock(code, name, false);
    const btn = document.getElementById("btn-stk-to-compare");
    btn.textContent = "✓ 已加入对比";
    setTimeout(() => { btn.textContent = "+ 同业对比"; }, 1400);
  });

  document.querySelectorAll("#seg-k-adjust button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-k-adjust button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.adjust = btn.dataset.val;
      loadStockKlineOnly();
    });
  });
  document.querySelectorAll("#seg-k-limit button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-k-limit button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.klineLimit = Number(btn.dataset.val) || 250;
      loadStockKlineOnly();
    });
  });
  document.querySelectorAll("#seg-k-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-k-mode button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.chartMode = btn.dataset.val;
      renderStockKlineCharts();
    });
  });

  ["chk-ma5", "chk-ma20", "chk-ma60"].forEach(id => {
    document.getElementById(id).addEventListener("change", (e) => {
      STATE.stock[id.replace("chk-", "")] = e.target.checked;
      renderStockKlineCharts();
    });
  });
  document.getElementById("chk-trades")?.addEventListener("change", (e) => {
    STATE.stock.showTrades = e.target.checked;
    renderStockKlineCharts();
  });

  // Valuation controls
  document.querySelectorAll("#seg-val-metric button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-val-metric button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.valMetric = btn.dataset.val;
      if (STATE.stock.valSnap) renderValuationBandChart(STATE.stock.valSnap);
    });
  });
  document.querySelectorAll("#seg-val-window button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-val-window button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.valWindow = btn.dataset.val === "all" ? "all" : (Number(btn.dataset.val) || 1250);
      if (STATE.stock.valWindow === "all") {
        loadFullHistoryValuation();
      } else if (STATE.stock.valFinData || STATE.stock.finData) {
        renderStockValuation();
      }
    });
  });
  document.querySelectorAll("#seg-val-align button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-val-align button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.valAlignMode = btn.dataset.val === "period_end" ? "period_end" : "pit";
      if (STATE.stock.valFinData || STATE.stock.finData) {
        renderStockValuation();
      }
    });
  });
  document.querySelectorAll("#seg-dcf-base button").forEach(btn => {
    btn.addEventListener("click", () => {
      applyBaseModeChange(btn.dataset.val);
    });
  });
  document.querySelectorAll("#seg-dcf-cycle-years button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.dcfCycleYears = Number(btn.dataset.val) || 5;
      renderValuationModels();
    });
  });
  document.querySelectorAll("#seg-dcf-cycle-agg button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.dcfCycleAgg = btn.dataset.val === "median" ? "median" : "mean";
      renderValuationModels();
    });
  });
  document.querySelectorAll("#seg-dcf-norm-years button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.dcfNormYears = Number(btn.dataset.val) || 5;
      renderValuationModels();
    });
  });
  document.querySelectorAll("#seg-dcf-norm-fade button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.dcfNormFadeYears = Number(btn.dataset.val) || 3;
      renderValuationModels();
    });
  });
  const handleValAction = (e) => {
    if (e.target.closest('[data-action="enable-parent-fcf"]')) {
      STATE.stock.dcfParentFcfAdj = true;
      renderValuationModels();
      return;
    }
    if (e.target.closest('[data-action="switch-norm-rev"]')) {
      applyBaseModeChange("norm_rev");
      return;
    }
    if (!e.target.closest('[data-action="jump-capex"]')) return;
    if (STATE.stock.valSnap?.isFinancial) return;
    const yrsRef = STATE.stock.dcfBase === "norm_rev" ? STATE.stock.dcfNormYears : STATE.stock.dcfCycleYears;
    STATE.stock.eaChartMode = "capex_fcf";
    STATE.stock.eaTrendSpan = yrsRef >= 7 ? "40" : "20";
    renderEarningsAudit();
    if (STATE.stock.eaTrendSpan === "40") ensureFullEarningsHistory();
    document.getElementById("earnings-audit-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  document.getElementById("val-dcf-warn")?.addEventListener("click", handleValAction);
  document.getElementById("val-cycle-bar")?.addEventListener("click", handleValAction);
  document.getElementById("val-norm-bar")?.addEventListener("click", handleValAction);
  document.querySelectorAll("#seg-dcf-r-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.dcfRMode = btn.dataset.val === "hist_gordon" ? "hist_gordon" : "capm";
      const snap = STATE.stock.valSnap;
      const presetKey = STATE.stock.dcfPreset === "custom" ? "neutral" : (STATE.stock.dcfPreset || "neutral");
      const p = snap?.dcfModel?.presetsByMode?.[STATE.stock.dcfRMode]?.[presetKey];
      if (p) {
        STATE.stock.dcfR = p.r;
      }
      renderValuationModels();
    });
  });
  document.getElementById("btn-dcf-parent-fcf")?.addEventListener("click", () => {
    const snap = STATE.stock.valSnap;
    if (!snap || snap.isFinancial || !snap.minorityDiluted) return;
    STATE.stock.dcfParentFcfAdj = !STATE.stock.dcfParentFcfAdj;
    renderValuationModels();
  });
  document.getElementById("btn-dcf-netcash").addEventListener("click", () => {
    if (STATE.stock.valSnap?.isFinancial) return;
    STATE.stock.dcfNetCashAdj = !STATE.stock.dcfNetCashAdj;
    renderValuationModels();
  });
  document.getElementById("btn-rim-below-book").addEventListener("click", () => {
    STATE.stock.rimAllowBelowBook = !STATE.stock.rimAllowBelowBook;
    renderValuationModels();
  });
  document.querySelectorAll(".val-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".val-preset").forEach(b => b.classList.toggle("active", b === btn));
      const snap = STATE.stock.valSnap;
      const mode = btn.dataset.preset;
      STATE.stock.dcfPreset = mode;
      const rMode = STATE.stock.dcfRMode === "hist_gordon" ? "hist_gordon" : "capm";
      const p = snap?.dcfModel?.presetsByMode?.[rMode]?.[mode] || snap?.dcfModel?.presets?.[mode];
      if (p) {
        if (STATE.stock.dcfBase === "norm_rev") {
          const np = getNormModePresetValues(snap, mode);
          STATE.stock.dcfG1 = np.g1;
          STATE.stock.dcfMos = np.mos;
        } else {
          STATE.stock.dcfG1 = p.g1;
          STATE.stock.dcfMos = p.mos;
        }
        STATE.stock.dcfG2 = p.g2;
        STATE.stock.dcfR = p.r;
      } else {
        if (mode === "conservative") {
          STATE.stock.dcfG1 = 4.0;
          STATE.stock.dcfG2 = 2.0;
          STATE.stock.dcfR = 9.5;
          STATE.stock.dcfMos = 25;
        } else if (mode === "optimistic") {
          STATE.stock.dcfG1 = 10.0;
          STATE.stock.dcfG2 = 3.0;
          STATE.stock.dcfR = 8.5;
          STATE.stock.dcfMos = 15;
        } else {
          STATE.stock.dcfG1 = 7.0;
          STATE.stock.dcfG2 = 2.5;
          STATE.stock.dcfR = 9.0;
          STATE.stock.dcfMos = 20;
        }
      }
      renderValuationModels();
    });
  });
  [
    ["rng-dcf-g1", "dcfG1"],
    ["rng-dcf-g2", "dcfG2"],
    ["rng-dcf-r", "dcfR"],
    ["rng-dcf-mos", "dcfMos"]
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener("input", (e) => {
      STATE.stock[key] = Number(e.target.value);
      STATE.stock.dcfPreset = "custom";
      document.querySelectorAll(".val-preset").forEach(b => b.classList.remove("active"));
      renderValuationModels();
    });
  });

  document.querySelectorAll("#seg-fin-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-fin-mode button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.finMode = btn.dataset.val;
      renderStockFinCharts();
    });
  });
  document.getElementById("sel-ea-period")?.addEventListener("change", (e) => {
    STATE.stock.eaPeriod = e.target.value || "";
    renderEarningsAudit();
  });
  document.querySelectorAll("#seg-ea-all-span button").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.val || "20";
      STATE.stock.eaTrendSpan = val;
      STATE.stock.eaWcSpan = val;
      STATE.stock.eaMeSpan = val;
      STATE.stock.eaDupontSpan = val;
      STATE.stock.eaDebtSpan = val;
      STATE.stock.eaShareholderSpan = val;
      STATE.stock.eaGrowthSpan = val;
      renderEarningsAudit();
      if (val === "40" || val === "all") ensureFullEarningsHistory();
    });
  });
  document.querySelectorAll("#seg-ea-trend-span button").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.val || "auto";
      STATE.stock.eaTrendSpan = val;
      renderEarningsAudit();
      if (val === "40" || val === "all") ensureFullEarningsHistory();
    });
  });
  document.querySelectorAll("#seg-ea-chart-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.eaChartMode = btn.dataset.val || "capex_fcf";
      renderEarningsAudit();
    });
  });
  document.querySelectorAll("#seg-ea-sh-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.val === "annual_return" ? "annual_return" : "cash_shares";
      STATE.stock.eaShareholderMode = mode;
      renderEarningsAudit();
      if (mode === "annual_return" && (STATE.stock.eaShareholderSpan === "40" || STATE.stock.eaShareholderSpan === "all")) {
        ensureFullEarningsHistory(true);
      }
    });
  });
  [
    ["seg-ea-wc-span", "eaWcSpan"],
    ["seg-ea-me-span", "eaMeSpan"],
    ["seg-ea-dupont-span", "eaDupontSpan"],
    ["seg-ea-debt-span", "eaDebtSpan"],
    ["seg-ea-sh-span", "eaShareholderSpan"],
    ["seg-ea-growth-span", "eaGrowthSpan"]
  ].forEach(([segId, stateKey]) => {
    document.querySelectorAll(`#${segId} button`).forEach(btn => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.val || "20";
        STATE.stock[stateKey] = val;
        renderEarningsAudit();
        if (val === "40" || val === "all") ensureFullEarningsHistory();
      });
    });
  });
  document.querySelectorAll("#seg-ea-filter button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.stock.eaFilter = btn.dataset.val || "all";
      renderEarningsAudit();
    });
  });
  document.getElementById("btn-ea-watchlist-toggle")?.addEventListener("click", () => {
    STATE.stock.eaWatchlistOpen = !STATE.stock.eaWatchlistOpen;
    const panel = document.getElementById("ea-watchlist-radar");
    const btn = document.getElementById("btn-ea-watchlist-toggle");
    if (panel) panel.classList.toggle("hidden", !STATE.stock.eaWatchlistOpen);
    if (btn) {
      btn.classList.toggle("active", STATE.stock.eaWatchlistOpen);
      btn.setAttribute("aria-pressed", String(STATE.stock.eaWatchlistOpen));
    }
    if (STATE.stock.eaWatchlistOpen) {
      loadWatchlistEarningsRadar((c) => {
        setTab("stock", { stockCode: c });
        loadStockDashboard(c);
      });
    }
  });
  document.querySelectorAll("#seg-stmt-type button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-stmt-type button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.stmtType = btn.dataset.val;
      renderStatementTable();
    });
  });
  document.querySelectorAll("#seg-stmt-cols button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#seg-stmt-cols button").forEach(b => b.classList.toggle("active", b === btn));
      STATE.stock.stmtCols = btn.dataset.val;
      renderStatementTable();
    });
  });
  document.getElementById("btn-stmt-deltas").addEventListener("click", () => {
    STATE.stock.stmtShowDeltas = !STATE.stock.stmtShowDeltas;
    const show = STATE.stock.stmtShowDeltas;
    const btn = document.getElementById("btn-stmt-deltas");
    btn.classList.toggle("active", show);
    btn.setAttribute("aria-pressed", String(show));
    btn.textContent = show ? "同比/环比: 开" : "同比/环比: 关";
    document.getElementById("stmt-tbody").classList.toggle("hide-deltas", !show);
  });
  document.getElementById("sel-stmt-limit").addEventListener("change", (e) => {
    STATE.stock.stmtLimit = Number(e.target.value) || 40;
    loadStockFinancialsOnly();
  });
  document.getElementById("btn-stmt-csv").addEventListener("click", () => {
    const { rows, cols } = getActiveStatementRowsAndCols();
    if (!rows.length) return;
    downloadCsv(
      `${STATE.stock.code}_${STATE.stock.stmtType}.csv`,
      cols.map(c => c === "__period__" ? "报告期" : (FIELD_ZH[c] ? `${FIELD_ZH[c]}(${c})` : c)),
      rows.map(r => cols.map(c => c === "__period__" ? `${r.fiscal_year || ""}${r.fiscal_period || ""}` : r[c]))
    );
  });

  // Tab 4 peer comparison controls
  const cmpSearch = document.getElementById("cmp-search-input");
  cmpSearch.addEventListener("input", () => {
    if (cmpSearchTimer) clearTimeout(cmpSearchTimer);
    cmpSearchTimer = setTimeout(performCompareSearch, 250);
  });
  cmpSearch.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      document.getElementById("cmp-search-dropdown").classList.add("hidden");
      const val = cmpSearch.value.trim().toUpperCase();
      if (/^\d{6}\.(SH|SZ|BJ)$/.test(val)) {
        cmpSearch.value = "";
        addCompareStock(val, "", true);
      } else {
        performCompareSearch();
      }
    }
  });
  document.getElementById("btn-cmp-add").addEventListener("click", () => {
    const val = cmpSearch.value.trim().toUpperCase();
    document.getElementById("cmp-search-dropdown").classList.add("hidden");
    if (/^\d{6}\.(SH|SZ|BJ)$/.test(val)) {
      cmpSearch.value = "";
      addCompareStock(val, "", true);
    } else {
      performCompareSearch();
    }
  });
  document.getElementById("btn-cmp-clear").addEventListener("click", () => {
    STATE.compare.codes = [];
    STATE.compare.errors = {};
    if (STATE.compare.peerMode !== "industry" || !STATE.compare.indL1) {
      STATE.compare.peerAnchorCode = "";
      STATE.compare.peerData = null;
      STATE.compare.peerError = "";
      STATE.compare.peerLoading = false;
    }
    saveCompareList();
    renderCompareBasketTags();
    renderIndustryPeersPanel();
    renderCompareResults();
  });
  document.getElementById("btn-cmp-refresh").addEventListener("click", () => {
    loadComparePeers(true);
    if (STATE.compare.peerMode === "industry" && STATE.compare.indL1) {
      loadIndustryMembersBySelection({ open: STATE.compare.peerOpen, forceFresh: true });
      loadAndRenderCompareIndustryOverview(true);
    } else if (STATE.compare.peerAnchorCode) {
      loadIndustryPeers(STATE.compare.peerAnchorCode, { open: STATE.compare.peerOpen, forceFresh: true });
    }
  });
  document.querySelectorAll("#seg-cmp-ind-win button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.indOvWin = btn.dataset.val || "all";
      renderCompareIndustryOverview();
    });
  });
  document.querySelectorAll("#seg-cmp-ind-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      STATE.compare.indOvMode = btn.dataset.val === "raw" ? "raw" : "adaptive";
      renderCompareIndustryOverview();
    });
  });
  document.getElementById("cmp-ind-l1")?.addEventListener("change", (e) => {
    STATE.compare.indL1 = e.target.value || "";
    STATE.compare.indL2 = "";
    STATE.compare.indL3 = "";
    loadIndustryMembersBySelection({ open: true });
  });
  document.getElementById("cmp-ind-l2")?.addEventListener("change", (e) => {
    STATE.compare.indL2 = e.target.value || "";
    STATE.compare.indL3 = "";
    loadIndustryMembersBySelection({ open: true });
  });
  document.getElementById("cmp-ind-l3")?.addEventListener("change", (e) => {
    STATE.compare.indL3 = e.target.value || "";
    loadIndustryMembersBySelection({ open: true });
  });
  document.getElementById("btn-cmp-ind-replace")?.addEventListener("click", () => {
    replaceBasketWithIndustryTop(5);
  });
  document.querySelectorAll("#seg-cmp-peer-level button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.peerLevel = btn.dataset.val || "l2";
      if (STATE.compare.peerMode === "stock" && STATE.compare.peerAnchorCode) {
        loadIndustryPeers(STATE.compare.peerAnchorCode, { open: true });
      }
    });
  });
  document.querySelectorAll("#seg-cmp-peer-sort button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.peerSortBy = btn.dataset.val || "total_market_cap";
      if (STATE.compare.peerMode === "industry" && STATE.compare.indL1) {
        loadIndustryMembersBySelection({ open: true });
      } else if (STATE.compare.peerAnchorCode) {
        loadIndustryPeers(STATE.compare.peerAnchorCode, { open: true });
      }
    });
  });
  document.getElementById("btn-cmp-peers-fill").addEventListener("click", () => {
    addTopRecommendedPeers(5);
  });
  document.getElementById("btn-cmp-peers-toggle").addEventListener("click", () => {
    STATE.compare.peerOpen = !STATE.compare.peerOpen;
    renderIndustryPeersPanel();
  });
  document.querySelectorAll("#seg-cmp-r-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.rMode = btn.dataset.val === "hist_gordon" ? "hist_gordon" : "capm";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-scenario button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.scenario = btn.dataset.val || "neutral";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-horizon button").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextHz = btn.dataset.val || "ttm";
      STATE.compare.horizon = nextHz;
      const sortRemap = {
        pe: { ttm: "peTtm", "3y": "pe3yNorm", "5y": "pe5yNorm" },
        evEbit: { ttm: "evToEbitTtm", "3y": "evToEbit3y", "5y": "evToEbit5y" },
        roeToPb: { ttm: "roeToPbTtm", "3y": "roeToPb3y", "5y": "roeToPb5y" },
        fcf: { ttm: "fcfYieldPct", "3y": "fcf3yYieldPct", "5y": "fcf5yYieldPct" },
        roic: { ttm: "roic5yMean", "3y": "roic3yMean", "5y": "roic5yMean" },
        roiic: { ttm: "roiic3yPct", "3y": "roiic3yPct", "5y": "roiic5yPct" },
        pbBogle: { ttm: "pbToBogle3y", "3y": "pbToBogle3y", "5y": "pbToBogle5y" },
        pegy: { ttm: "pegy3y", "3y": "pegy3y", "5y": "pegy5y" }
      };
      for (const grp of Object.values(sortRemap)) {
        if (Object.values(grp).includes(STATE.compare.sortBy)) {
          STATE.compare.sortBy = grp[nextHz] || grp.ttm;
          break;
        }
      }
      renderCompareResults();
    });
  });
  document.getElementById("btn-cmp-netcash").addEventListener("click", () => {
    STATE.compare.netCashAdj = !STATE.compare.netCashAdj;
    renderCompareResults();
  });
  document.getElementById("btn-cmp-rim-below").addEventListener("click", () => {
    STATE.compare.rimAllowBelowBook = !STATE.compare.rimAllowBelowBook;
    renderCompareResults();
  });
  document.querySelectorAll("#seg-cmp-research-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextMode = btn.dataset.val || "dividend";
      STATE.compare.researchMode = nextMode;
      const modeCfg = COMPARE_RESEARCH_MODES[nextMode];
      if (modeCfg) {
        STATE.compare.scatterMode = modeCfg.defaultView;
      }
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-div-elasticity button").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextEl = btn.dataset.val || "dps_cagr";
      STATE.compare.divElasticityMode = nextEl;
      if (STATE.compare.sortBy === "divCagr3y" || STATE.compare.sortBy === "divElasticityForward") {
        STATE.compare.sortBy = nextEl === "forward_pot" ? "divElasticityForward" : "divCagr3y";
      }
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-div-risk button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.divRiskAxis = btn.dataset.val || "max_dd";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-qual-val button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.qualValAxis = btn.dataset.val || "pe_norm";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-qual-grow button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.qualGrowAxis = btn.dataset.val || "g_cagr";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-qual-comp-y button").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextY = btn.dataset.val || "pb";
      STATE.compare.qualCompYAxis = nextY;
      if (nextY !== "roe_vol" && STATE.compare.qualCompAxis === "roe_pb") {
        STATE.compare.qualCompAxis = "bogle_ret";
      }
      const hz = STATE.compare.horizon || "ttm";
      if (["pbToBogle3y", "pbToBogle5y", "pegy3y", "pegy5y"].includes(STATE.compare.sortBy)) {
        STATE.compare.sortBy = nextY === "pe_norm"
          ? (hz === "5y" ? "pegy5y" : "pegy3y")
          : (hz === "5y" ? "pbToBogle5y" : "pbToBogle3y");
      }
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-qual-comp button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.qualCompAxis = btn.dataset.val || "bogle_ret";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-qual-cash button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.qualCashAxis = btn.dataset.val || "cash_conv";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-qual-x button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleQualXAxis = btn.dataset.val || "roe_5y";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-qual-y button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleQualYAxis = btn.dataset.val || "pb";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-odds button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleOddsAxis = btn.dataset.val || "roe_pb_5y";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-inflect button").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextInflect = btn.dataset.val || "cycle_pct";
      STATE.compare.cycleInflectAxis = nextInflect;
      if (["ebitCyclePct5y", "qGmYoyPp", "qGmQoqPp", "deltaRoeMarginPp"].includes(STATE.compare.sortBy)) {
        STATE.compare.sortBy = nextInflect === "gm_yoy"
          ? "qGmYoyPp"
          : (nextInflect === "gm_qoq" ? "qGmQoqPp" : "ebitCyclePct5y");
      }
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-moat button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleMoatAxis = btn.dataset.val || "health";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-safety button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleSafetyAxis = btn.dataset.val || "ocf_capex_5y";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-elast button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleElastAxis = btn.dataset.val || "peak_yield";
      renderCompareResults();
    });
  });
  document.querySelectorAll("#seg-cmp-cyc-elast-y button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.cycleElastYAxis = btn.dataset.val || "pb";
      renderCompareResults();
    });
  });
  const cmpScatterSeg = document.getElementById("seg-cmp-scatter");
  if (cmpScatterSeg) {
    cmpScatterSeg.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-val]");
      if (!btn) return;
      STATE.compare.scatterMode = btn.dataset.val || "div_return_stab";
      renderCompareResults();
    });
  }
  const cmpTblViewSeg = document.getElementById("seg-cmp-table-view");
  if (cmpTblViewSeg) {
    cmpTblViewSeg.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-view]");
      if (!btn) return;
      STATE.compare.tableView = btn.dataset.view || "core";
      renderCompareResults();
    });
  }
  const cmpTblDetBtn = document.getElementById("btn-cmp-tbl-details");
  if (cmpTblDetBtn) {
    cmpTblDetBtn.addEventListener("click", () => {
      STATE.compare.tableDetails = !STATE.compare.tableDetails;
      renderCompareResults();
    });
  }
  document.getElementById("btn-cmp-arrows").addEventListener("click", () => {
    STATE.compare.showGrowthArrows = !STATE.compare.showGrowthArrows;
    renderCompareResults();
  });
  document.getElementById("btn-cmp-risk-rings").addEventListener("click", () => {
    STATE.compare.showRiskRings = !STATE.compare.showRiskRings;
    renderCompareResults();
  });
  document.getElementById("btn-cmp-csv").addEventListener("click", () => {
    const rows = getCompareRows();
    if (!rows.length) return;
    const headers = [
      "code", "name", "mkt_cap", "unadj_close", "pe_ttm", "pe_3y_norm", "pe_5y_norm", "pe_pct_5y",
      "pb", "pb_3y_avg", "pb_5y_avg", "pb_pct_5y",
      "roe_ttm", "roe_3y_mean", "roe_5y_mean", "roe_3y_vol", "roe_3y_min",
      "roe_to_pb_ttm", "roe_to_pb_3y", "roe_to_pb_5y",
      "shareholder_yield_pct", "div_yield_ttm", "buyback_yield_pct", "buyback_source", "payout_pct",
      "div_stability_score", "div_stability_grade", "div_consec_years", "div_cv_5y", "div_cut_count_5y", "div_cagr_3y", "div_cagr_5y",
      "div_elasticity_fwd", "fcf_div_coverage", "capex_to_ocf_pct", "div_risk_flag",
      "fcf_yield_pct", "fcf_3y_yield_pct", "fcf_5y_yield_pct", "cash_conv_5y", "roic_5y_mean", "roe_vol_5y", "accrual_ratio_pct", "ar_to_rev_pct", "equity_basis", "roic_debt_basis", "est_ib_debt_ratio_pct", "quality_risk_flag",
      "np_cagr_5y", "rev_cagr_5y", "roiic_3y_pct", "roiic_5y_pct", "reinvest_rate_pct", "bogle_ret_3y_pct", "bogle_ret_5y_pct", "pb_to_bogle_3y", "pb_to_bogle_5y", "pegy_3y", "pegy_5y", "quality_archetype",
      "ev_to_ebit_ttm", "ev_to_ebit_3y", "ev_to_ebit_5y", "ev_to_ebit_norm_3y", "ev_to_ebit_norm_5y", "ebit_yield_5y", "ebit_norm_yield_5y", "ebit_peak_yield_5y", "ebit_cycle_pos", "ebit_cycle_pct_5y", "ev_debt_basis",
      "q_gm_yoy_pp", "q_gm_qoq_pp", "ttm_gm_min_5y", "ttm_gm_mean_5y", "ocf_margin_ttm", "fcf_to_assets_3y_pct", "fcf_to_assets_5y_pct", "debt_ratio_5y_mean", "cash_to_debt_5y_mean", "ocf_to_capex_5y", "rev_5y_to_ev", "pos_ocf_ratio_5y", "pos_np_ratio_5y", "cyc_health_score", "pb_to_med_5y", "pb_med_discount_pct", "delta_roe_margin_pp", "capex_to_rev_pct", "interest_coverage", "ocf_interest_coverage", "cash_to_debt_pct", "cash_to_ib_debt_pct", "net_cash_to_assets_pct", "gm_elasticity_pct", "peak_earn_yield_5y", "cycle_archetype", "cycle_risk_flag",
      "np_cagr_3y",
      "g1_base", "np_yoy_1y", "dcf_base", "dcf_mid", "dcf_upside_pct",
      "rim_mid", "rim_upside_pct", "implied_irr", "r_used", "net_cash_per_share",
      "debt_ratio_pct", "net_cash_to_mktcap", "vol_3y", "max_dd_3y", "risk_flag"
    ];
    downloadCsv(
      `peer_compare_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows.map(r => [
        r.code, r.name, r.mktCap, r.unadjPrice, r.peTtm, r.pe3yNorm, r.pe5yNorm, r.pePct5y,
        r.pb, r.pb3yAvg, r.pb5yAvg, r.pbPct5y,
        r.roeTtm, r.roeMean3y, r.roeMean5y, r.roeVol3y, r.roeMin3y,
        r.roeToPbTtm, r.roeToPb3y, r.roeToPb5y,
        r.shareholderYieldPct, r.divYieldPct, r.buybackYieldPct, r.buybackSource, r.payoutPct,
        r.divStabilityScore, r.divStabilityGrade, r.divConsecYears, r.divCv5y, r.divCutCount5y, r.divCagr3y, r.divCagr5y,
        r.divElasticityForward, r.fcfDivCoverage, r.capexToOcfPct, r.divRiskFlag,
        r.fcfYieldPct, r.fcf3yYieldPct, r.fcf5yYieldPct, r.cashConv5y, r.roic5yMean, r.roeVol5y, r.accrualRatio, r.arToRevPct, r.equityBasis, r.roicDebtBasis, r.estIbDebtRatioPct, r.qualityRiskFlag,
        r.npCagr5y, r.revCagr5y, r.roiic3yPct, r.roiic5yPct, r.reinvestRatePct, r.bogleRet3y, r.bogleRet5y, r.pbToBogle3y, r.pbToBogle5y, r.pegy3y, r.pegy5y, r.qualityArchetype,
        r.evToEbitTtm, r.evToEbit3y, r.evToEbit5y, r.evToEbitNorm3y, r.evToEbitNorm5y, r.ebitYield5y, r.ebitNormYield5y, r.ebitPeakYield5y, r.ebitCyclePos, r.ebitCyclePct5y, r.evDebtBasis,
        r.qGmYoyPp, r.qGmQoqPp, r.ttmGmMin5y, r.ttmGmMean5y, r.ocfMarginTtm, r.fcfToAssets3yPct, r.fcfToAssets5yPct, r.debtRatio5yMean, r.cashToDebt5yMean, r.ocfToCapex5y, r.rev5yToEv, r.posOcfRatio5y, r.posNpRatio5y, r.cycHealthScore, r.pbToMed5y, r.pbMedDiscountPct, r.deltaRoeMarginPp, r.capexToRevPct, r.interestCoverage, r.ocfInterestCoverage, r.cashToDebtPct, r.cashToIbDebtPct, r.netCashToAssetsPct, r.gmElasticityPct, r.peakEarnYield5y, r.cycleArchetype, r.cycleRiskFlag,
        r.npCagr3y,
        r.g1Base, r.npYoy1yRaw, r.dcfBase, r.dcfMid, r.dcfUpsidePct,
        r.rimMid, r.rimUpsidePct, r.impliedIrr, r.rUsed, r.netCashPerShare,
        r.debtRatioPct, r.netCashToMktCap, r.vol3y, r.maxDd3y, r.riskFlag
      ])
    );
  });

  window.addEventListener("hashchange", () => {
    const parsed = parseHash();
    setTab(parsed.tab, { updateHash: false, stockCode: parsed.code });
  });

  let lastViewportWidth = window.innerWidth;
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    const curWidth = window.innerWidth;
    if (Math.abs(curWidth - lastViewportWidth) < 2) return;
    lastViewportWidth = curWidth;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeStockCharts();
      if (STATE.activeTab === "macro") {
        syncMacroFrameHeight();
      } else if (STATE.activeTab === "compare") {
        renderCompareScatter(getCompareRows());
      } else if (STATE.activeTab === "industry") {
        resizeIndustryCharts();
      } else if (STATE.activeTab === "portfolio") {
        resizePortfolioCharts();
      } else if (STATE.activeTab === "holdings") {
        resizeHoldingsCharts();
      }
    }, 120);
  });
  bindIndustryEvents();
  bindPortfolioEvents();
  bindHoldingsEvents();
  bindMacroEvents();
  initMacroIframeAutoResize();
}

function openStockTab(code, forceReloadIfSame = false) {
  const clean = (code || STATE.stock.code || "600519.SH").trim().toUpperCase();
  const sameLoaded = STATE.stock.loadedCode === clean && Boolean(STATE.stock.klineData);
  setTab("stock", { stockCode: clean });
  if (forceReloadIfSame && sameLoaded) {
    loadStockDashboard(clean);
  }
}

function initApp() {
  setScreenerHandlers({
    onOpenStock: (c) => openStockTab(c, false),
    onAddCompare: addCompareStock,
    onRemoveCompare: removeCompareStock,
    onToggleWatchlist: (code, name) => {
      const clean = String(code || "").trim().toUpperCase();
      if (!clean) return false;
      const idx = STATE.watchlist.findIndex(it => it.code === clean);
      let nowIn = false;
      if (idx >= 0) {
        STATE.watchlist.splice(idx, 1);
      } else {
        STATE.watchlist.unshift({ code: clean, name: String(name || "") });
        if (STATE.watchlist.length > 20) STATE.watchlist = STATE.watchlist.slice(0, 20);
        nowIn = true;
      }
      saveWatchlist();
      syncStockWatchButton();
      renderWatchlistBar();
      renderPortfolioWatchlistBar();
      return nowIn;
    }
  });
  setCompareHandlers({
    onOpenStock: openStockTab
  });
  setIndustryChampionsHandlers({
    onOpenStock: openStockTab,
    onCompareCodes: (codes, names, mode, l1Code, l2Code, l3Code) => {
      if (!Array.isArray(codes) || !codes.length) return;
      STATE.compare.codes = codes.slice(0, 12);
      if (names && typeof names === "object") {
        Object.assign(STATE.compare.names, names);
      }
      if (mode && COMPARE_RESEARCH_MODES[mode]) {
        STATE.compare.researchMode = mode;
        STATE.compare.scatterMode = COMPARE_RESEARCH_MODES[mode].defaultView;
      }
      if (l1Code) {
        STATE.compare.peerMode = "industry";
        STATE.compare.indL1 = l1Code;
        STATE.compare.indL2 = l2Code || "";
        STATE.compare.indL3 = l3Code || "";
        renderIndustryDropdowns();
        loadIndustryMembersBySelection({ open: false });
        loadAndRenderCompareIndustryOverview(false);
      }
      STATE.compare.errors = {};
      STATE.compare.dirty = true;
      saveCompareList();
      renderCompareBasketTags();
      syncCompareControls();
      loadComparePeers(false);
      requestAnimationFrame(() => {
        const target = document.getElementById("cmp-scatter-wrap")?.closest(".module-card")
          || document.getElementById("pane-compare");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  });
  bindIndustryChampionsEvents();
  setPortfolioHandlers({
    onOpenStock: openStockTab,
    onWatchlistChanged: () => {
      syncStockWatchButton();
      renderWatchlistBar();
    }
  });
  setHoldingsHandlers({
    onOpenStock: openStockTab,
    onDataLoaded: () => {
      renderWatchlistBar();
    }
  });
  setMacroHandlers({
    onJumpIndustryCompare: (swL1Code) => {
      if (!swL1Code) return;
      setTab("compare", { skipCompareAutoLoad: true });
      openCompareForIndustry(swL1Code, { maxAdd: 5, scrollToScatter: true });
    },
    onJumpIndustryScreener: (swL1Name) => {
      if (!swL1Name) return;
      setTab("screener");
      openScreenerForIndustry(swL1Name, { view: "pr", sortBy: "pr_star", sortDir: "asc" });
    },
    onJumpPrHitPool: () => {
      setTab("screener");
      applyScreenerPreset("pr_double5");
      runScreener(true);
    },
    onSyncCsi300Frame: () => {
      requestAnimationFrame(syncMacroFrameHeight);
      setTimeout(syncMacroFrameHeight, 400);
    }
  });

  initPersistedLists();
  initPersistedPortfolioWeights();
  initScreenerSortOptions();
  applyScreenerPreset("liquid");
  bindEvents();
  initShell({
    onSwitchTab: (tab) => setTab(tab),
    onOpenStock: (code) => openStockTab(code, false)
  });

  window.addEventListener("wb-theme-change", (e) => {
    try {
      const nextTheme = e?.detail?.theme || document.documentElement.getAttribute("data-theme") || "light";
      const mFrame = document.getElementById("macro-embed-frame");
      if (mFrame instanceof HTMLIFrameElement) {
        try { mFrame.contentWindow?.postMessage({ type: "wb-theme", theme: nextTheme }, window.location.origin); } catch {}
      }
      const tab = STATE.activeTab;
      if (tab === "stock" && STATE.stock.code) {
        if (STATE.stock.klineData) renderStockKlineCharts();
        if (STATE.stock.finData) renderStockFinCharts();
        renderValuationBandChart();
      } else if (tab === "holdings" && STATE.holdings.data) {
        renderHoldingsAll();
      } else if (tab === "industry" && STATE.industry.data) {
        renderIndustryCorrelation();
      } else if (tab === "portfolio" && STATE.watchlist.length >= 2) {
        renderPortfolioAll();
      } else if (tab === "compare" && getCompareRows().length) {
        renderCompareScatter();
      } else if (tab === "macro" && STATE.macro.overview) {
        renderMacroValuationOverview();
      }
    } catch {
      // Ignore transient theme re-render errors if chart data isn't ready yet
    }
  });
  syncStockWatchButton();
  renderWatchlistBar();

  const initial = parseHash();
  setTab(initial.tab, { updateHash: false, stockCode: initial.code });

  if (initial.tab !== "inspect") {
    quantFetch("/health").then(renderHealthAndStatus).catch(() => {});
    quantFetch("/api/overview").then(renderOverview).catch(() => {});
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp, { once: true });
} else {
  initApp();
}
