export const STATE = {
  activeTab: "inspect",
  health: null,
  overview: null,
  inspectLoaded: false,
  screenerLoaded: false,
  screener: {
    view: "overview",
    offset: 0,
    limit: 50,
    sort_by: "avg_turnover_20d",
    sort_dir: "desc",
    total: 0,
    items: []
  },
  stock: {
    code: "600519.SH",
    loadedCode: "",
    adjust: "forward",
    klineLimit: 250,
    chartMode: "candle",
    ma5: true,
    ma20: true,
    ma60: true,
    finMode: "quarter",
    stmtType: "income",
    stmtCols: "core",
    stmtShowDeltas: true,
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
    peerAnchorCode: "",
    peerLevel: "l2",
    peerSortBy: "total_market_cap",
    peerOpen: true,
    peerLoading: false,
    peerError: "",
    peerData: null,
    peerCache: {}
  },
  industry: {
    subView: "industry",
    loaded: false,
    loadedKey: "",
    loading: false,
    window: "750d",
    freq: "daily",
    weighting: "mcap",
    corrMode: "raw",
    sortMode: "cluster",
    scope: "all",
    customCodes: [],
    rollWin: 60,
    pairA: "",
    pairB: "",
    tableSortBy: "total_mcap",
    tableSortDir: "desc",
    pcaPlane: "pc23",
    hedgeStrategy: "min_vol",
    hedgeK: 5,
    hedgeCap: "0.35",
    hedgeAnchor: "",
    hedgeChartMode: "nav",
    data: null
  },
  portfolio: {
    loaded: false,
    loadedKey: "",
    loading: false,
    window: "750d",
    strategy: "max_sharpe",
    weightCap: "0.35",
    rebalance: "quarterly",
    excludedCodes: [],
    customWeights: {},
    cache: {},
    benchData: null
  }
};

export const LS_WATCHLIST_KEY = "quant_workbench_watchlist_v1";
export const LS_COMPARE_KEY = "quant_workbench_compare_v1";
export const DEFAULT_WATCHLIST = [
  { code: "600519.SH", name: "贵州茅台" },
  { code: "600036.SH", name: "招商银行" },
  { code: "601318.SH", name: "中国平安" },
  { code: "002594.SZ", name: "比亚迪" },
  { code: "600900.SH", name: "长江电力" }
];

export function lsGetJson(key) {
  try {
    const raw = window.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function lsSetJson(key, val) {
  try { window.localStorage?.setItem(key, JSON.stringify(val)); } catch {}
}

export function initPersistedLists() {
  const savedWl = lsGetJson(LS_WATCHLIST_KEY);
  if (Array.isArray(savedWl) && savedWl.length) {
    STATE.watchlist = savedWl
      .filter(it => it && it.code)
      .slice(0, 20)
      .map(it => ({ code: String(it.code).trim().toUpperCase(), name: String(it.name || "") }));
  } else {
    STATE.watchlist = DEFAULT_WATCHLIST.map(x => ({ ...x }));
  }

  const savedCmp = lsGetJson(LS_COMPARE_KEY);
  if (Array.isArray(savedCmp) && savedCmp.length) {
    const codes = [];
    for (const it of savedCmp) {
      const c = String(typeof it === "string" ? it : it?.code || "").trim().toUpperCase();
      if (c && !codes.includes(c) && codes.length < 10) {
        codes.push(c);
        if (typeof it === "object" && it?.name) STATE.compare.names[c] = String(it.name);
      }
    }
    STATE.compare.codes = codes;
  }
  if (!STATE.compare.codes.length) {
    STATE.compare.codes = STATE.watchlist.slice(0, 5).map(it => {
      if (it.name) STATE.compare.names[it.code] = it.name;
      return it.code;
    });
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
