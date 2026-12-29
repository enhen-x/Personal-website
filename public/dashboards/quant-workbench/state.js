export const STATE = {
  activeTab: "macro",
  health: null,
  overview: null,
  inspectLoaded: false,
  screenerLoaded: false,
  macro: {
    loaded: false,
    loading: false,
    source: "",
    window: "all",
    calcMode: "adaptive",
    indView: "heatmap",
    indSort: "temp_desc",
    tblSortKey: "temp",
    tblSortDir: "desc",
    sectorScope: "all",
    csi300Mode: "compact",
    csi300Data: null,
    data: null
  },
  screener: {
    view: "overview",
    strategyTab: "slow",
    offset: 0,
    limit: 50,
    sort_by: "avg_turnover_20d",
    sort_dir: "desc",
    total: 0,
    items: [],
    filteredAll: [],
    clientMode: false,
    mcapCut30: null,
    universeCount: 0,
    enrichedCount: 0,
    enriching: false,
    prEnrichedCount: 0,
    prEnriching: false
  },
  stock: {
    code: "600519.SH",
    loadedCode: "",
    userPicked: false,
    adjust: "forward",
    klineLimit: 250,
    chartMode: "candle",
    ma5: true,
    ma20: true,
    ma60: true,
    showTrades: true,
    finMode: "quarter",
    stmtType: "income",
    stmtCols: "core",
    stmtShowDeltas: false,
    stmtLimit: 40,
    klineData: null,
    bundleRaw: null,
    bundleCode: "",
    valKlineData: null,
    valFwdKlineData: null,
    valFwdLoadedCode: "",
    finData: null,
    valFinData: null,
    valAllLoadedCode: "",
    eaFullFinLoadedCode: "",
    shareData: null,
    valMetric: "pe",
    valWindow: 1250,
    valAlignMode: "pit",
    dcfBase: "fcf_ttm",
    dcfCycleYears: 5,
    dcfCycleAgg: "mean",
    dcfNormYears: 5,
    dcfNormFadeYears: 3,
    dcfPreset: "neutral",
    dcfRMode: "capm",
    dcfNetCashAdj: false,
    dcfParentFcfAdj: true,
    rimAllowBelowBook: false,
    dcfG1: 10,
    dcfG2: 2.5,
    dcfR: 9.0,
    dcfMos: 20,
    dcfAutoFittedCode: "",
    valSnap: null,
    eaPeriod: "",
    eaChartMode: "capex_fcf",
    eaTrendSpan: "auto",
    eaWcSpan: "20",
    eaMeSpan: "20",
    eaDupontSpan: "20",
    eaDebtSpan: "20",
    eaShareholderSpan: "20",
    eaShareholderMode: "cash_shares",
    eaGrowthSpan: "20",
    eaFilter: "issues",
    eaWatchlistOpen: false
  },
  watchlist: [],
  compare: {
    loaded: false,
    dirty: true,
    loading: false,
    codes: [],
    names: {},
    cache: {},
    errors: {},
    scatterMode: "div_return_stab",
    researchMode: "dividend",
    divElasticityMode: "dps_cagr",
    divRiskAxis: "max_dd",
    qualValAxis: "pe_norm",
    qualGrowAxis: "g_cagr",
    qualCompAxis: "bogle_ret",
    qualCompYAxis: "pb",
    qualCashAxis: "cash_conv",
    cycleQualXAxis: "roe_5y",
    cycleQualYAxis: "pb",
    cycleMoatAxis: "health",
    cycleSafetyAxis: "ocf_capex_5y",
    cycleElastAxis: "peak_yield",
    cycleElastYAxis: "pb",
    cycleOddsAxis: "roe_pb_5y",
    cycleInflectAxis: "cycle_pct",
    showGrowthArrows: true,
    showRiskRings: true,
    rMode: "capm",
    scenario: "neutral",
    horizon: "ttm",
    netCashAdj: false,
    rimAllowBelowBook: false,
    sortBy: "impliedIrr",
    sortDir: "desc",
    tableView: "core",
    tableDetails: false,
    peerAnchorCode: "",
    peerMode: "industry",
    peerLevel: "l2",
    peerSortBy: "total_market_cap",
    peerOpen: false,
    peerLoading: false,
    peerError: "",
    peerData: null,
    peerCache: {},
    indCatalog: null,
    indCatalogLoading: false,
    indL1: "",
    indL2: "",
    indL3: "",
    indMembersCache: {},
    indIndicesData: null,
    indIndicesLoading: false,
    indOvWin: "",
    indOvMode: ""
  },
  industry: {
    subView: "industry",
    loaded: false,
    loadedKey: "",
    loading: false,
    window: "all",
    freq: "weekly",
    weighting: "mcap",
    corrMode: "residual",
    sortMode: "cluster",
    scope: "all",
    customCodes: [],
    rollWin: 60,
    pairA: "",
    pairB: "",
    tableSortBy: "total_mcap",
    tableSortDir: "desc",
    pcaPlane: "pc23",
    hedgeSelectMode: "auto",
    hedgeCustomCodes: [],
    hedgeStrategy: "erc",
    hedgeK: 5,
    hedgeCap: "0.50",
    hedgeAnchor: "801780.SI",
    hedgeRebalMode: "static",
    hedgeRebalFreq: "semiannual",
    hedgeLookback: 250,
    hedgeChartMode: "nav",
    data: null
  },
  portfolio: {
    loaded: false,
    loadedKey: "",
    loading: false,
    window: "all",
    strategy: "rel_bias",
    weightCap: "0.35",
    weightFloor: "0.05",
    rebalance: "quarterly",
    optMode: "dynamic",
    lookback: 120,
    alignStart: "lock",
    volEstimator: "ewma",
    biasDir: "revert",
    biasStrength: 1.0,
    excludedCodes: [],
    customWeights: {},
    cache: {},
    benchData: null
  },
  holdings: {
    loaded: false,
    loading: false,
    data: null,
    pnlWindow: "1y",
    pnlBench: "hs300",
    expView: "stock",
    posQuery: "",
    posMarket: "all",
    posSortBy: "position_ratio",
    posSortDir: "desc",
    subTab: "trades",
    tradeQuery: "",
    tradeOp: "all",
    tradeRange: "90d",
    tradeLimit: 100
  }
};

export const LS_WATCHLIST_KEY = "quant_workbench_watchlist_v1";
export const LS_COMPARE_KEY = "quant_workbench_compare_v1";
const LS_EMPTY_DEFAULT_MIGRATED_KEY = "quant_workbench_empty_defaults_v2";
const LEGACY_DEFAULT_CODES = new Set(["600519.SH", "600036.SH", "601318.SH", "002594.SZ", "600900.SH"]);
export const DEFAULT_WATCHLIST = [];

export function lsGetJson(key) {
  try {
    const raw = window.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function lsSetJson(key, val) {
  try { window.localStorage?.setItem(key, JSON.stringify(val)); } catch {}
}

function isLegacyDefaultOnly(list) {
  if (!Array.isArray(list) || !list.length) return false;
  const codes = list.map(it => String(typeof it === "string" ? it : it?.code || "").trim().toUpperCase()).filter(Boolean);
  return codes.length > 0 && codes.length <= LEGACY_DEFAULT_CODES.size && codes.every(c => LEGACY_DEFAULT_CODES.has(c));
}

export function initPersistedLists() {
  let savedWl = lsGetJson(LS_WATCHLIST_KEY);
  let savedCmp = lsGetJson(LS_COMPARE_KEY);

  // One-time cleanup if localStorage only holds the legacy hardcoded 5-stock preset pool
  if (!lsGetJson(LS_EMPTY_DEFAULT_MIGRATED_KEY)) {
    if (isLegacyDefaultOnly(savedWl)) {
      savedWl = [];
      lsSetJson(LS_WATCHLIST_KEY, []);
    }
    if (isLegacyDefaultOnly(savedCmp)) {
      savedCmp = [];
      lsSetJson(LS_COMPARE_KEY, []);
    }
    lsSetJson(LS_EMPTY_DEFAULT_MIGRATED_KEY, true);
  }

  if (Array.isArray(savedWl)) {
    STATE.watchlist = savedWl
      .filter(it => it && it.code)
      .slice(0, 20)
      .map(it => ({ code: String(it.code).trim().toUpperCase(), name: String(it.name || "") }));
  } else {
    STATE.watchlist = [];
  }

  if (Array.isArray(savedCmp)) {
    const codes = [];
    for (const it of savedCmp) {
      const c = String(typeof it === "string" ? it : it?.code || "").trim().toUpperCase();
      if (c && !codes.includes(c) && codes.length < 10) {
        codes.push(c);
        if (typeof it === "object" && it?.name) STATE.compare.names[c] = String(it.name);
      }
    }
    STATE.compare.codes = codes;
  } else {
    STATE.compare.codes = [];
  }
}

export function saveWatchlist() {
  lsSetJson(LS_WATCHLIST_KEY, STATE.watchlist);
}

export function saveCompareList() {
  lsSetJson(
    LS_COMPARE_KEY,
    STATE.compare.codes.map(c => ({ code: c, name: STATE.compare.names[c] || "" }))
  );
}

export const CHARTS = {};

export function destroyChart(key) {
  if (CHARTS[key]) {
    try { CHARTS[key].plot.destroy(); } catch {}
    delete CHARTS[key];
  }
}
