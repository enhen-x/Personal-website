import { esc, fmtInt, fmtNum, fmtPct, fmtMoneyShort, fmtVol, clsSign, median, clamp } from "./utils.js";
import { STATE } from "./state.js";
import { quantFetch, fetchStockBundlesBatch, showGlobalAlert, clearGlobalAlert } from "./api.js";

const FIN_INDUSTRIES = new Set(["银行", "非银金融"]);

const CLIENT_ONLY_SORT_KEYS = new Set([
  "slow_score",
  "bm",
  "ep_pct",
  "ocfa_pct",
  "acc_pct",
  "ag_pct",
  "droe_pp"
]);

const UNIVERSE_TTL_MS = 10 * 60 * 1000;
const UNIVERSE_CACHE = {
  rows: null,
  loadedAt: 0,
  mcapCut30: null,
  industries: [],
  loadingPromise: null
};

// Per-symbol Stage-2 bundle enrichment cache (persists across filter/sort tweaks)
const ENRICH_CACHE = new Map();

let screenerHandlers = {
  onOpenStock: null,
  onAddCompare: null,
  onRemoveCompare: null,
  onToggleWatchlist: null
};

export function setScreenerHandlers(handlers = {}) {
  screenerHandlers = { ...screenerHandlers, ...handlers };
}

export const SCREENER_FIELDS = [
  { key: "slow_score", label: "慢变量行业分", view: ["slow"], fmt: "slowScore", sortable: true },
  { key: "bm", label: "BM (1/PB)", view: ["slow", "valuation"], fmt: "num2", sortable: true },
  { key: "ep_pct", label: "EP% (1/PE)", view: ["slow", "valuation"], fmt: "pct", sortable: true },
  { key: "div_yield_ttm", label: "股息率 DY%", view: ["overview", "slow", "valuation"], fmt: "pct", sortable: true },
  { key: "ocfa_pct", label: "OCFA_L%", view: ["slow", "safety"], fmt: "ocfaCell", sortable: true },
  { key: "acc_pct", label: "ACC_L应计%", view: ["slow", "safety"], fmt: "accCell", sortable: true },
  { key: "ag_pct", label: "AG资产增速%", view: ["slow", "safety"], fmt: "agCell", sortable: true },
  { key: "droe_pp", label: "ΔROE(1阶)", view: ["slow", "profit"], fmt: "droeCell", sortable: true },
  { key: "avg_turnover_20d", label: "20日均额", view: ["overview", "price"], fmt: "money", sortable: true },
  { key: "close", label: "收盘价(前复权)", view: ["overview", "price"], fmt: "num2", sortable: true },
  { key: "unadj_close", label: "不复权价", view: ["valuation", "price"], fmt: "num2", sortable: true },
  { key: "total_market_cap", label: "总市值", view: ["overview", "slow", "valuation"], fmt: "money", sortable: true },
  { key: "pe_ttm", label: "PE_TTM", view: ["overview", "slow", "valuation"], fmt: "num2", sortable: true },
  { key: "pb", label: "PB", view: ["overview", "slow", "valuation"], fmt: "num2", sortable: true },
  { key: "ps_ttm", label: "PS_TTM", view: ["valuation"], fmt: "num2", sortable: true },
  { key: "pcf_ttm", label: "PCF_TTM", view: ["valuation"], fmt: "num2", sortable: true },
  { key: "dps_ttm", label: "每股分红(TTM)", view: ["valuation"], fmt: "num3", sortable: true },
  { key: "pe_pct_5y", label: "5年PE分位%", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pb_pct_5y", label: "5年PB分位%", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "total_shares", label: "总股本", view: ["valuation", "safety"], fmt: "vol", sortable: true },
  { key: "pct_chg_1d", label: "1日涨跌%", view: ["overview", "price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_5d", label: "5日涨跌%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_20d", label: "20日涨跌%", view: ["overview", "price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_60d", label: "60日涨跌%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_250d", label: "250日涨跌%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "volume", label: "成交量", view: ["price"], fmt: "vol", sortable: true },
  { key: "turnover", label: "当日成交额", view: ["price"], fmt: "money", sortable: true },
  { key: "trade_date", label: "行情日", view: ["price"], fmt: "text", sortable: true },
  { key: "roe_ttm_pct", label: "TTM ROE%", view: ["overview", "slow", "profit"], fmt: "pct", sortable: true },
  { key: "q_rev_yoy_pct", label: "单季营收YoY%", view: ["overview", "profit"], fmt: "pctColor", sortable: true },
  { key: "q_np_yoy_pct", label: "单季净利YoY%", view: ["overview", "profit"], fmt: "pctColor", sortable: true },
  { key: "gross_margin_pct", label: "毛利率%", view: ["overview", "profit"], fmt: "pct", sortable: true },
  { key: "net_margin_pct", label: "净利率%", view: ["profit"], fmt: "pct", sortable: true },
  { key: "rd_ratio_pct", label: "研发费用率%", view: ["profit"], fmt: "pct", sortable: true },
  { key: "q_operating_income", label: "单季营收", view: ["profit"], fmt: "money", sortable: true },
  { key: "q_parent_holder_net_profit", label: "单季归母净利", view: ["profit"], fmt: "money", sortable: true },
  { key: "ttm_operating_income", label: "TTM营收", view: ["profit"], fmt: "money", sortable: true },
  { key: "ttm_parent_holder_net_profit", label: "TTM归母净利", view: ["profit"], fmt: "money", sortable: true },
  { key: "debt_to_assets_pct", label: "资产负债率%", view: ["overview", "safety"], fmt: "pct", sortable: true },
  { key: "ocf_to_np_ratio", label: "OCF/净利润", view: ["overview", "safety"], fmt: "num2", sortable: true },
  { key: "cash_to_debt_ratio", label: "现金/总负债", view: ["safety"], fmt: "num2", sortable: true },
  { key: "ttm_ocf", label: "TTM经营现金流", view: ["safety"], fmt: "money", sortable: true },
  { key: "assets_total", label: "资产总计", view: ["safety"], fmt: "money", sortable: true },
  { key: "holder_equity_total", label: "股东权益", view: ["safety"], fmt: "money", sortable: true },
  { key: "cash", label: "货币资金", view: ["safety"], fmt: "money", sortable: true },
  { key: "total_debt", label: "负债合计", view: ["safety"], fmt: "money", sortable: true },
  { key: "fiscal_period_full", label: "最新财报期", view: ["overview", "safety"], fmt: "fiscal", sortable: false },
  { key: "report_date", label: "披露日", view: ["safety"], fmt: "text", sortable: true },
  { key: "period_end", label: "报告期末", view: ["safety"], fmt: "text", sortable: true },
  { key: "currency", label: "币种", view: ["safety"], fmt: "text", sortable: false }
];

export const SCREENER_PRESETS = {
  empirical_slow: {
    ex_shell30: true,
    ex_st: true,
    ex_bj: true,
    per_ind: 0,
    min_bm: 0.45,
    min_ep: 5.0,
    min_div_yield: 2.5,
    min_ocfa: 4.0,
    max_acc: 2.0,
    max_ag: 15,
    min_turnover_20d_yi: 0.5,
    sort_by: "slow_score",
    sort_dir: "desc",
    view: "slow"
  },
  empirical_balanced: {
    ex_shell30: true,
    ex_st: true,
    ex_bj: true,
    per_ind: 2,
    min_bm: 0.45,
    min_ep: 5.0,
    min_div_yield: 2.5,
    min_ocfa: 4.0,
    max_acc: 2.0,
    max_ag: 15,
    min_turnover_20d_yi: 0.5,
    sort_by: "slow_score",
    sort_dir: "desc",
    view: "slow"
  },
  liquid: { sort_by: "avg_turnover_20d", sort_dir: "desc", view: "overview" },
  quality: { min_roe: 15, max_debt_ratio: 60, min_ocf_to_np: 0.8, min_turnover_20d_yi: 0.5, sort_by: "roe_ttm_pct", sort_dir: "desc" },
  value_div: { max_pe: 15, min_div_yield: 4, min_roe: 10, min_turnover_20d_yi: 0.5, sort_by: "div_yield_ttm", sort_dir: "desc" },
  deep_pb: { max_pb: 1.0, min_roe: 8, min_div_yield: 3, min_turnover_20d_yi: 0.5, sort_by: "pb", sort_dir: "asc" },
  pb_roe: { min_roe: 12, max_pb_pct_5y: 30, max_pe_pct_5y: 40, min_ocf_to_np: 0.7, sort_by: "roe_ttm_pct", sort_dir: "desc" },
  growth: { min_q_rev_yoy: 15, min_q_np_yoy: 20, min_gross_margin: 30, min_roe: 10, sort_by: "q_np_yoy_pct", sort_dir: "desc" },
  rd: { min_rd_ratio: 5, min_gross_margin: 35, max_debt_ratio: 55, sort_by: "rd_ratio_pct", sort_dir: "desc" },
  momentum: { min_pct_60d: 15, min_turnover_20d_yi: 1.0, min_q_np_yoy: 0, sort_by: "pct_chg_60d", sort_dir: "desc" },
  rebound: { max_pct_250d: -15, min_roe: 10, min_ocf_to_np: 0.8, sort_by: "roe_ttm_pct", sort_dir: "desc" }
};

function isFiniteNum(v) {
  return v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
}

function isStOrDelist(row) {
  const nm = String(row?.name || "").toUpperCase();
  return nm.includes("ST") || nm.includes("退");
}

function isFinIndustry(row) {
  return FIN_INDUSTRIES.has(String(row?.sw_l1_name || ""));
}

/**
 * Derive snapshot-native slow variables (BM, EP, OCFA_L, ACC_L) and merge any Stage-2 bundle enrichment.
 */
function decorateRowSlowVars(row) {
  const pb = isFiniteNum(row.pb) ? Number(row.pb) : null;
  const pe = isFiniteNum(row.pe_ttm) ? Number(row.pe_ttm) : null;
  const assets = isFiniteNum(row.assets_total) ? Number(row.assets_total) : null;
  const ttmOcf = isFiniteNum(row.ttm_ocf) ? Number(row.ttm_ocf) : null;
  const ttmPnp = isFiniteNum(row.ttm_parent_holder_net_profit) ? Number(row.ttm_parent_holder_net_profit) : null;
  const ocfToNp = isFiniteNum(row.ocf_to_np_ratio) ? Number(row.ocf_to_np_ratio) : null;
  const isFin = isFinIndustry(row);

  const bm = pb !== null && pb > 0 ? Math.round((1 / pb) * 1000) / 1000 : null;
  const epPct = pe !== null && pe > 0 ? Math.round((100 / pe) * 100) / 100 : null;

  let ocfaPct = null;
  if (ttmOcf !== null && assets !== null && assets > 0) {
    ocfaPct = Math.round(((ttmOcf / assets) * 100) * 100) / 100;
  }

  let accPct = null;
  if (!isFin && ttmOcf !== null && assets !== null && assets > 0) {
    let ttmNpEst = null;
    if (ocfToNp !== null && Math.abs(ocfToNp) > 0.05 && ttmOcf * ocfToNp > 0) {
      const cand = ttmOcf / ocfToNp;
      if (ttmPnp === null || (cand > 0 && (ttmPnp <= 0 || (cand / ttmPnp >= 0.3 && cand / ttmPnp <= 3.0)))) {
        ttmNpEst = cand;
      }
    }
    if (ttmNpEst === null && ttmPnp !== null) {
      ttmNpEst = ttmPnp;
    }
    if (ttmNpEst !== null) {
      accPct = Math.round((((ttmNpEst - ttmOcf) / assets) * 100) * 100) / 100;
    }
  }

  row.bm = bm;
  row.ep_pct = epPct;
  row.ocfa_pct = ocfaPct;
  row.acc_pct = accPct;
  row._isFin = isFin;
  row._enriched = false;
  row.ag_pct = null;
  row.droe_pp = null;

  const enr = ENRICH_CACHE.get(row.thscode);
  if (enr) {
    row._enriched = true;
    if (enr.ocfa_pct !== null) row.ocfa_pct = enr.ocfa_pct;
    if (!isFin && enr.acc_pct !== null) row.acc_pct = enr.acc_pct;
    row.ag_pct = enr.ag_pct;
    row.droe_pp = enr.droe_pp;
  }
  return row;
}

/**
 * Compute 0-100 intra-group percentile ranks with midrank handling for ties.
 */
function computePctRanks(pairs, higherIsBetter = true) {
  const n = pairs.length;
  const out = new Map();
  if (n === 0) return out;
  if (n === 1) {
    out.set(pairs[0][0], 50);
    return out;
  }
  const sorted = [...pairs].sort((a, b) => (higherIsBetter ? a[1] - b[1] : b[1] - a[1]));
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && sorted[j + 1][1] === sorted[i][1]) j++;
    const avgRank = 0.5 * (i + j);
    const pct = (avgRank / (n - 1)) * 100;
    for (let k = i; k <= j; k++) {
      out.set(sorted[k][0], pct);
    }
    i = j + 1;
  }
  return out;
}

/**
 * Map total asset growth AG (%) onto an empirical 0-100 capital-discipline score.
 * Clamped at -5% on the low end to avoid rewarding distressed liquidation.
 */
function agDisciplineScore(agPct) {
  if (!isFiniteNum(agPct)) return null;
  const eff = Math.max(-5, Number(agPct));
  return clamp(85 - eff * 2.2, 0, 100);
}

/**
 * Recompute LSY 30% shell cutoff and intra-industry slow-variable composite scores across the cached universe.
 */
function recomputeUniverseScores(allRows) {
  for (const r of allRows) {
    decorateRowSlowVars(r);
    r.slow_score = null;
    r._slowFactors = 0;
  }

  // Exact non-BJ 30% market-cap shell cutoff (LSY 2019)
  const nonBjMcaps = [];
  const indSet = new Set();
  for (const r of allRows) {
    if (r.sw_l1_name) indSet.add(r.sw_l1_name);
    if (r.exchange !== "BJ" && r.sw_l1_name && isFiniteNum(r.total_market_cap) && Number(r.total_market_cap) > 0) {
      nonBjMcaps.push(Number(r.total_market_cap));
    }
  }
  nonBjMcaps.sort((a, b) => a - b);
  const cut30 = nonBjMcaps.length ? nonBjMcaps[Math.floor(nonBjMcaps.length * 0.30)] : null;
  UNIVERSE_CACHE.mcapCut30 = cut30;
  UNIVERSE_CACHE.industries = Array.from(indSet).sort((a, b) => a.localeCompare(b, "zh-CN"));
  STATE.screener.mcapCut30 = cut30;
  STATE.screener.universeCount = allRows.length;

  updateShellCutoffBadge();
  populateIndustrySelect(UNIVERSE_CACHE.industries);

  // Group ex-shell30 non-ST stocks by SW-L1 industry for intra-industry percentile ranking
  const byInd = new Map();
  for (const r of allRows) {
    if (!r.sw_l1_name || r.exchange === "BJ" || isStOrDelist(r)) continue;
    if (cut30 !== null && !(Number(r.total_market_cap) >= cut30)) continue;
    if (!byInd.has(r.sw_l1_name)) byInd.set(r.sw_l1_name, []);
    byInd.get(r.sw_l1_name).push(r);
  }

  const baseDims = [
    { key: "bm", w5: 0.25, w6: 0.22, hib: true, finOk: true },
    { key: "ep_pct", w5: 0.25, w6: 0.20, hib: true, finOk: true },
    { key: "div_yield_ttm", w5: 0.20, w6: 0.18, hib: true, finOk: true },
    { key: "ocfa_pct", w5: 0.15, w6: 0.13, hib: true, finOk: false },
    { key: "acc_pct", w5: 0.15, w6: 0.15, hib: false, finOk: false }
  ];

  for (const [indName, grp] of byInd.entries()) {
    const isFin = FIN_INDUSTRIES.has(indName);
    const rankMaps = {};
    for (const d of baseDims) {
      if (isFin && !d.finOk) continue;
      const pairs = [];
      for (const r of grp) {
        if (isFiniteNum(r[d.key])) pairs.push([r.thscode, Number(r[d.key])]);
      }
      rankMaps[d.key] = computePctRanks(pairs, d.hib);
    }

    for (const r of grp) {
      const hasAg = isFiniteNum(r.ag_pct);
      let wSum = 0;
      let sSum = 0;
      let cnt = 0;
      for (const d of baseDims) {
        if (isFin && !d.finOk) continue;
        const rk = rankMaps[d.key]?.get(r.thscode);
        if (rk !== undefined) {
          const w = hasAg ? d.w6 : d.w5;
          wSum += w;
          sSum += w * rk;
          cnt++;
        }
      }
      if (hasAg) {
        const agSc = agDisciplineScore(r.ag_pct);
        if (agSc !== null) {
          wSum += 0.12;
          sSum += 0.12 * agSc;
          cnt++;
        }
      }
      const minW = isFin ? 0.40 : 0.55;
      r.slow_score = wSum >= minW ? Math.round((sSum / wSum) * 10) / 10 : null;
      r._slowFactors = cnt;
    }
  }
}

function updateShellCutoffBadge() {
  const el = document.getElementById("scr-shell-cutoff");
  if (!el) return;
  const cut = UNIVERSE_CACHE.mcapCut30;
  if (cut && cut > 0) {
    el.textContent = `≥ ${(cut / 1e8).toFixed(1)}亿`;
  } else {
    el.textContent = "自动计算";
  }
}

function populateIndustrySelect(industries) {
  const sel = document.getElementById("f-sw-l1");
  if (!sel || !industries.length) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">全部行业 (${industries.length})</option>` +
    industries.map(ind => `<option value="${esc(ind)}">${esc(ind)}</option>`).join("");
  if (prev && industries.includes(prev)) {
    sel.value = prev;
  }
}

/**
 * Fetch and cache the full A-share screener snapshot (reuses API_CACHE with Tab 7 inspect).
 */
async function ensureFullUniverse(onProgress) {
  const now = Date.now();
  if (UNIVERSE_CACHE.rows && now - UNIVERSE_CACHE.loadedAt < UNIVERSE_TTL_MS) {
    return UNIVERSE_CACHE.rows;
  }
  if (UNIVERSE_CACHE.loadingPromise) {
    return UNIVERSE_CACHE.loadingPromise;
  }

  UNIVERSE_CACHE.loadingPromise = (async () => {
    const pageLimit = 500;
    const baseParams = { sort_by: "avg_turnover_20d", sort_dir: "desc", limit: pageLimit, offset: 0 };
    onProgress?.(0, null);
    const first = await quantFetch("/api/screener", baseParams);
    const total = Number(first?.total || first?.items?.length || 0);
    const raw = [...(first?.items || [])];
    onProgress?.(raw.length, total);

    const offsets = [];
    for (let off = pageLimit; off < total; off += pageLimit) {
      offsets.push(off);
    }

    let cursor = 0;
    const workers = Array.from({ length: Math.min(4, offsets.length) }, async () => {
      while (cursor < offsets.length) {
        const off = offsets[cursor++];
        const res = await quantFetch("/api/screener", { ...baseParams, offset: off });
        if (Array.isArray(res?.items)) raw.push(...res.items);
        onProgress?.(Math.min(raw.length, total), total);
      }
    });
    if (workers.length) await Promise.all(workers);

    const dedup = new Map();
    for (const r of raw) {
      if (r?.thscode && !dedup.has(r.thscode)) {
        dedup.set(r.thscode, { ...r });
      }
    }
    const rows = Array.from(dedup.values());
    UNIVERSE_CACHE.rows = rows;
    UNIVERSE_CACHE.loadedAt = Date.now();
    recomputeUniverseScores(rows);
    return rows;
  })();

  try {
    return await UNIVERSE_CACHE.loadingPromise;
  } finally {
    UNIVERSE_CACHE.loadingPromise = null;
  }
}

function setActiveViewUi(view) {
  STATE.screener.view = view;
  document.querySelectorAll("#seg-scr-view button").forEach(b => {
    b.classList.toggle("active", b.dataset.view === view);
  });
}

export function initScreenerSortOptions() {
  const sel = document.getElementById("f-sort-by");
  const sortableCols = SCREENER_FIELDS.filter(f => f.sortable);
  sel.innerHTML = sortableCols.map(f =>
    `<option value="${esc(f.key)}" ${f.key === "avg_turnover_20d" ? "selected" : ""}>${esc(f.label)} (${esc(f.key)})</option>`
  ).join("");
}

export function clearScreenerInputs() {
  document.querySelectorAll("#scr-form input").forEach(inp => {
    if (inp.type === "checkbox") inp.checked = false;
    else inp.value = "";
  });
  const exEl = document.getElementById("f-exchange");
  if (exEl) exEl.value = "";
  const swEl = document.getElementById("f-sw-l1");
  if (swEl) swEl.value = "";
  const piEl = document.getElementById("f-per-ind");
  if (piEl) piEl.value = "0";
  document.getElementById("f-sort-by").value = "avg_turnover_20d";
  document.getElementById("f-sort-dir").value = "desc";
}

export function applyScreenerPreset(presetName) {
  clearScreenerInputs();
  const p = SCREENER_PRESETS[presetName] || {};
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el && v !== undefined) el.value = v;
  };
  const setChk = (id, v) => {
    const el = document.getElementById(id);
    if (el && v !== undefined) el.checked = Boolean(v);
  };

  setChk("f-ex-shell30", p.ex_shell30);
  setChk("f-ex-st", p.ex_st);
  setChk("f-ex-bj", p.ex_bj);
  if (p.per_ind !== undefined) setVal("f-per-ind", String(p.per_ind));
  setVal("f-min-bm", p.min_bm);
  setVal("f-min-ep", p.min_ep);
  setVal("f-min-ocfa", p.min_ocfa);
  setVal("f-max-acc", p.max_acc);
  setVal("f-max-ag", p.max_ag);
  setVal("f-min-slow-score", p.min_slow_score);

  setVal("f-min-roe", p.min_roe);
  setVal("f-max-debt", p.max_debt_ratio);
  setVal("f-min-ocf", p.min_ocf_to_np);
  setVal("f-min-turnover", p.min_turnover_20d_yi);
  setVal("f-min-rev-yoy", p.min_q_rev_yoy);
  setVal("f-min-np-yoy", p.min_q_np_yoy);
  setVal("f-min-gm", p.min_gross_margin);
  setVal("f-min-rd", p.min_rd_ratio);
  setVal("f-min-pct60", p.min_pct_60d);
  setVal("f-max-pct250", p.max_pct_250d);
  setVal("f-min-pe", p.min_pe);
  setVal("f-max-pe", p.max_pe);
  setVal("f-min-pb", p.min_pb);
  setVal("f-max-pb", p.max_pb);
  setVal("f-min-ps", p.min_ps);
  setVal("f-max-ps", p.max_ps);
  setVal("f-min-div", p.min_div_yield);
  setVal("f-max-div", p.max_div_yield);
  setVal("f-min-mktcap", p.min_mkt_cap_yi);
  setVal("f-max-mktcap", p.max_mkt_cap_yi);
  setVal("f-max-pe-pct5y", p.max_pe_pct_5y);
  setVal("f-max-pb-pct5y", p.max_pb_pct_5y);
  if (p.sort_by) setVal("f-sort-by", p.sort_by);
  if (p.sort_dir) setVal("f-sort-dir", p.sort_dir);
  if (p.view) setActiveViewUi(p.view);

  document.querySelectorAll(".scr-preset").forEach(b => b.classList.toggle("active", b.dataset.preset === presetName));
}

export function readScreenerParams() {
  const val = (id) => (document.getElementById(id)?.value || "").trim();
  const chk = (id) => Boolean(document.getElementById(id)?.checked);
  const numVal = (id) => {
    const s = val(id);
    if (!s) return undefined;
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
  };
  const turnoverYi = numVal("f-min-turnover");
  const minMktCapYi = numVal("f-min-mktcap");
  const maxMktCapYi = numVal("f-max-mktcap");
  const limit = Number(document.getElementById("f-limit").value) || 50;
  STATE.screener.limit = limit;
  STATE.screener.sort_by = document.getElementById("f-sort-by").value || "avg_turnover_20d";
  STATE.screener.sort_dir = document.getElementById("f-sort-dir").value || "desc";

  return {
    q: val("f-q") || undefined,
    exchange: val("f-exchange") || undefined,
    sw_l1: val("f-sw-l1") || undefined,
    ex_shell30: chk("f-ex-shell30"),
    ex_st: chk("f-ex-st"),
    ex_bj: chk("f-ex-bj"),
    per_ind: Number(val("f-per-ind")) || 0,
    min_bm: numVal("f-min-bm"),
    min_ep: numVal("f-min-ep"),
    min_ocfa: numVal("f-min-ocfa"),
    max_acc: numVal("f-max-acc"),
    max_ag: numVal("f-max-ag"),
    min_slow_score: numVal("f-min-slow-score"),
    min_close: numVal("f-min-close"),
    max_close: numVal("f-max-close"),
    min_turnover_20d: turnoverYi !== undefined ? Math.round(turnoverYi * 1e8) : undefined,
    min_pct_1d: numVal("f-min-pct1"),
    max_pct_1d: numVal("f-max-pct1"),
    min_pct_20d: numVal("f-min-pct20"),
    max_pct_20d: numVal("f-max-pct20"),
    min_pct_60d: numVal("f-min-pct60"),
    max_pct_60d: numVal("f-max-pct60"),
    min_pct_250d: numVal("f-min-pct250"),
    max_pct_250d: numVal("f-max-pct250"),
    min_q_rev_yoy: numVal("f-min-rev-yoy"),
    min_q_np_yoy: numVal("f-min-np-yoy"),
    min_gross_margin: numVal("f-min-gm"),
    min_net_margin: numVal("f-min-nm"),
    min_roe: numVal("f-min-roe"),
    max_debt_ratio: numVal("f-max-debt"),
    min_ocf_to_np: numVal("f-min-ocf"),
    min_rd_ratio: numVal("f-min-rd"),
    min_pe: numVal("f-min-pe"),
    max_pe: numVal("f-max-pe"),
    min_pb: numVal("f-min-pb"),
    max_pb: numVal("f-max-pb"),
    min_ps: numVal("f-min-ps"),
    max_ps: numVal("f-max-ps"),
    min_div_yield: numVal("f-min-div"),
    max_div_yield: numVal("f-max-div"),
    min_mkt_cap: minMktCapYi !== undefined ? Math.round(minMktCapYi * 1e8) : undefined,
    max_mkt_cap: maxMktCapYi !== undefined ? Math.round(maxMktCapYi * 1e8) : undefined,
    max_pe_pct_5y: numVal("f-max-pe-pct5y"),
    max_pb_pct_5y: numVal("f-max-pb-pct5y"),
    sort_by: STATE.screener.sort_by,
    sort_dir: STATE.screener.sort_dir,
    limit,
    offset: STATE.screener.offset
  };
}

function needsClientEngine(p) {
  return Boolean(
    p.ex_shell30 ||
    p.ex_st ||
    p.ex_bj ||
    p.per_ind > 0 ||
    p.min_bm !== undefined ||
    p.min_ep !== undefined ||
    p.min_ocfa !== undefined ||
    p.max_acc !== undefined ||
    p.max_ag !== undefined ||
    p.min_slow_score !== undefined ||
    CLIENT_ONLY_SORT_KEYS.has(p.sort_by) ||
    STATE.screener.view === "slow"
  );
}

function applyClientFiltersAndSort(universe, p) {
  const cut30 = UNIVERSE_CACHE.mcapCut30;
  const qLower = p.q ? p.q.toLowerCase() : "";

  const matched = [];
  for (const r of universe) {
    if (qLower) {
      const hay = `${r.thscode || ""} ${r.ticker || ""} ${r.name || ""}`.toLowerCase();
      if (!hay.includes(qLower)) continue;
    }
    if (p.exchange && String(r.exchange || "").toUpperCase() !== p.exchange.toUpperCase()) continue;
    if (p.ex_bj && String(r.exchange || "").toUpperCase() === "BJ") continue;
    if (p.sw_l1 && r.sw_l1_name !== p.sw_l1 && r.sw_l1_code !== p.sw_l1) continue;

    if (p.ex_shell30) {
      if (!r.sw_l1_name || String(r.exchange || "").toUpperCase() === "BJ") continue;
      if (cut30 !== null && !(isFiniteNum(r.total_market_cap) && Number(r.total_market_cap) >= cut30)) continue;
    }
    if (p.ex_st) {
      if (isStOrDelist(r)) continue;
      if (!(isFiniteNum(r.pe_ttm) && Number(r.pe_ttm) > 0)) continue;
      if (!(isFiniteNum(r.pb) && Number(r.pb) > 0)) continue;
    }

    // Standard range checks
    if (p.max_pe !== undefined && p.min_pe === undefined && !(isFiniteNum(r.pe_ttm) && Number(r.pe_ttm) > 0)) continue;
    if (p.max_pb !== undefined && p.min_pb === undefined && !(isFiniteNum(r.pb) && Number(r.pb) > 0)) continue;
    if (p.max_ps !== undefined && p.min_ps === undefined && !(isFiniteNum(r.ps_ttm) && Number(r.ps_ttm) > 0)) continue;

    const checks = [
      ["close", ">=", p.min_close],
      ["close", "<=", p.max_close],
      ["avg_turnover_20d", ">=", p.min_turnover_20d],
      ["pct_chg_1d", ">=", p.min_pct_1d],
      ["pct_chg_1d", "<=", p.max_pct_1d],
      ["pct_chg_20d", ">=", p.min_pct_20d],
      ["pct_chg_20d", "<=", p.max_pct_20d],
      ["pct_chg_60d", ">=", p.min_pct_60d],
      ["pct_chg_60d", "<=", p.max_pct_60d],
      ["pct_chg_250d", ">=", p.min_pct_250d],
      ["pct_chg_250d", "<=", p.max_pct_250d],
      ["q_rev_yoy_pct", ">=", p.min_q_rev_yoy],
      ["q_np_yoy_pct", ">=", p.min_q_np_yoy],
      ["gross_margin_pct", ">=", p.min_gross_margin],
      ["net_margin_pct", ">=", p.min_net_margin],
      ["roe_ttm_pct", ">=", p.min_roe],
      ["debt_to_assets_pct", "<=", p.max_debt_ratio],
      ["ocf_to_np_ratio", ">=", p.min_ocf_to_np],
      ["rd_ratio_pct", ">=", p.min_rd_ratio],
      ["pe_ttm", ">=", p.min_pe],
      ["pe_ttm", "<=", p.max_pe],
      ["pb", ">=", p.min_pb],
      ["pb", "<=", p.max_pb],
      ["ps_ttm", ">=", p.min_ps],
      ["ps_ttm", "<=", p.max_ps],
      ["div_yield_ttm", ">=", p.min_div_yield],
      ["div_yield_ttm", "<=", p.max_div_yield],
      ["total_market_cap", ">=", p.min_mkt_cap],
      ["total_market_cap", "<=", p.max_mkt_cap],
      ["pe_pct_5y", "<=", p.max_pe_pct_5y],
      ["pb_pct_5y", "<=", p.max_pb_pct_5y],
      ["bm", ">=", p.min_bm],
      ["ep_pct", ">=", p.min_ep],
      ["slow_score", ">=", p.min_slow_score]
    ];

    let ok = true;
    for (const [k, op, th] of checks) {
      if (th === undefined) continue;
      if (!isFiniteNum(r[k])) { ok = false; break; }
      const v = Number(r[k]);
      if (op === ">=" && v < th) { ok = false; break; }
      if (op === "<=" && v > th) { ok = false; break; }
    }
    if (!ok) continue;

    // Cash-flow / accrual slow variables (exempt banks & non-bank financials per empirical study)
    if (p.min_ocfa !== undefined && !r._isFin) {
      if (!isFiniteNum(r.ocfa_pct) || Number(r.ocfa_pct) < p.min_ocfa) continue;
    }
    if (p.max_acc !== undefined && !r._isFin) {
      if (!isFiniteNum(r.acc_pct) || Number(r.acc_pct) > p.max_acc) continue;
    }
    // AG filter only applies to rows whose AG has been enriched (never drops un-enriched rows prematurely)
    if (p.max_ag !== undefined && isFiniteNum(r.ag_pct)) {
      if (Number(r.ag_pct) > p.max_ag) continue;
    }

    matched.push(r);
  }

  // Sort (nulls last)
  const sortKey = p.sort_by || "slow_score";
  const asc = p.sort_dir === "asc";
  matched.sort((a, b) => {
    const va = a[sortKey];
    const vb = b[sortKey];
    const ha = va !== null && va !== undefined && va !== "";
    const hb = vb !== null && vb !== undefined && vb !== "";
    if (!ha && !hb) return String(a.thscode || "").localeCompare(String(b.thscode || ""));
    if (!ha) return 1;
    if (!hb) return -1;
    if (typeof va === "number" && typeof vb === "number") {
      if (va !== vb) return asc ? va - vb : vb - va;
    } else {
      const cmp = String(va).localeCompare(String(vb), "zh-CN");
      if (cmp !== 0) return asc ? cmp : -cmp;
    }
    return String(a.thscode || "").localeCompare(String(b.thscode || ""));
  });

  // Optional per-industry balanced cap (keeps top K per SW-L1 industry in sorted order)
  if (p.per_ind > 0) {
    const counts = new Map();
    const balanced = [];
    for (const r of matched) {
      const ind = r.sw_l1_name || "未分类";
      const cur = counts.get(ind) || 0;
      if (cur < p.per_ind) {
        counts.set(ind, cur + 1);
        balanced.push(r);
      }
    }
    return balanced;
  }
  return matched;
}

export function formatScreenerCell(row, col) {
  if (col.fmt === "fiscal") {
    return `${row.fiscal_year || "--"}${row.fiscal_period || ""}`;
  }
  if (col.fmt === "slowScore") {
    const v = row.slow_score;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const cls = num >= 80 ? "scr-score-hi" : (num >= 65 ? "scr-score-mid" : "scr-score-lo");
    const tag = row._enriched && isFiniteNum(row.ag_pct) ? "6因子✓" : `${row._slowFactors || 5}因子`;
    return `<span class="scr-score-badge ${cls}" title="所属申万一级行业(${esc(row.sw_l1_name || "--")})去壳30%池内慢变量百分位综合分">${num.toFixed(1)}<span class="scr-score-sub">${tag}</span></span>`;
  }
  if (col.fmt === "accCell") {
    if (row._isFin) {
      return `<span class="scr-fin-exempt" title="银行/非银金融不适用传统经营应计率，实证中自动豁免">金融豁免</span>`;
    }
    const v = row.acc_pct;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const cls = num <= 0 ? "down" : (num > 3 ? "up" : "");
    const title = row._enriched ? "已按论文平均总资产与总净利润核验" : "快照期末总资产初算（点击核验可升级为平均总资产口径）";
    return `<span class="${cls}" title="${title}">${num > 0 ? "+" : ""}${num.toFixed(2)}%${row._enriched ? "" : ""}</span>`;
  }
  if (col.fmt === "ocfaCell") {
    const v = row.ocfa_pct;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    if (row._isFin) {
      return `<span class="flat" title="金融业资产负债表口径特殊，过滤与打分自动豁免">${num.toFixed(2)}%</span>`;
    }
    return `<span title="${row._enriched ? "已按平均总资产核验" : "快照期末总资产初算"}">${num.toFixed(2)}%</span>`;
  }
  if (col.fmt === "agCell") {
    const v = row.ag_pct;
    if (!isFiniteNum(v)) {
      return `<span class="scr-pending-tag" title="点击上方「⚡ 核验资产增速 AG 与 ΔROE」拉取三表计算">待核验</span>`;
    }
    const num = Number(v);
    const cls = num <= 10 ? "down" : (num > 15 ? "up" : "");
    return `<span class="${cls}" title="总资产同比增速 (A_t − A_{t-4}) / A_{t-4}，越低代表越克制盲目扩产">${num > 0 ? "+" : ""}${num.toFixed(1)}%</span>`;
  }
  if (col.fmt === "droeCell") {
    const v = row.droe_pp;
    if (!isFiniteNum(v)) {
      return `<span class="scr-pending-tag" title="点击上方「⚡ 核验资产增速 AG 与 ΔROE」拉取三表计算">待核验</span>`;
    }
    const num = Number(v);
    const cls = num > 0 ? "up" : (num < 0 ? "down" : "flat");
    return `<span class="${cls}" title="TTM ROE 同比变化（百分点），正值表示 1 阶景气改善、降低价值陷阱风险">${num > 0 ? "+" : ""}${num.toFixed(2)}pp</span>`;
  }
  const v = row[col.key];
  if (v === null || v === undefined || v === "") return `<span class="flat">--</span>`;
  if (col.fmt === "money") return `<span title="${esc(v)}">${esc(fmtMoneyShort(v))}</span>`;
  if (col.fmt === "vol") return `<span title="${esc(v)}">${esc(fmtVol(v))}</span>`;
  if (col.fmt === "num2") return esc(fmtNum(v, 2));
  if (col.fmt === "num3") return esc(fmtNum(v, 3));
  if (col.fmt === "pct") return esc(fmtPct(v, 2, false));
  if (col.fmt === "pct1") return esc(fmtPct(v, 1, false));
  if (col.fmt === "pctColor") return `<span class="${clsSign(v)}">${esc(fmtPct(v, 2, true))}</span>`;
  return esc(String(v));
}

export function renderScreenerTable() {
  const view = STATE.screener.view;
  const cols = SCREENER_FIELDS.filter(f => f.view.includes(view));
  const items = STATE.screener.items || [];
  const total = STATE.screener.total || 0;
  const offset = STATE.screener.offset || 0;
  const limit = STATE.screener.limit || 50;

  // Summary strip
  document.getElementById("scr-total").textContent = fmtInt(total);
  const medPe = median(items.filter(i => i.pe_ttm > 0 && i.pe_ttm < 500).map(i => i.pe_ttm));
  const medDiv = median(items.filter(i => i.div_yield_ttm !== null && i.div_yield_ttm !== undefined).map(i => i.div_yield_ttm));
  const medRoe = median(items.map(i => i.roe_ttm_pct));
  const medGm = median(items.map(i => i.gross_margin_pct));
  const medDebt = median(items.map(i => i.debt_to_assets_pct));
  const validPct1 = items.filter(i => i.pct_chg_1d !== null && i.pct_chg_1d !== undefined);
  const upRatio = validPct1.length ? (validPct1.filter(i => i.pct_chg_1d > 0).length / validPct1.length) * 100 : null;
  document.getElementById("scr-med-pe").textContent = medPe !== null ? `${medPe.toFixed(1)}x` : "--";
  document.getElementById("scr-med-div").textContent = medDiv !== null ? `${medDiv.toFixed(2)}%` : "--";
  document.getElementById("scr-med-roe").textContent = medRoe !== null ? `${medRoe.toFixed(1)}%` : "--";
  document.getElementById("scr-med-gm").textContent = medGm !== null ? `${medGm.toFixed(1)}%` : "--";
  document.getElementById("scr-med-debt").textContent = medDebt !== null ? `${medDebt.toFixed(1)}%` : "--";
  document.getElementById("scr-up-ratio").textContent = upRatio !== null ? `${upRatio.toFixed(0)}%` : "--";

  const thead = document.getElementById("scr-thead");
  const tbody = document.getElementById("scr-tbody");

  thead.innerHTML = `
    <tr>
      <th class="left">代码</th>
      <th class="left">简称</th>
      <th class="left">申万一级</th>
      ${cols.map(c => {
        const isActive = STATE.screener.sort_by === c.key;
        const arrow = isActive ? (STATE.screener.sort_dir === "asc" ? " ▲" : " ▼") : "";
        const cls = [c.sortable ? "sortable" : "", isActive ? "sort-active" : ""].filter(Boolean).join(" ");
        return `<th class="${cls}" data-sort="${c.sortable ? esc(c.key) : ""}">${esc(c.label)}${arrow}</th>`;
      }).join("")}
      <th class="center">操作</th>
    </tr>
  `;

  thead.querySelectorAll("th[data-sort]").forEach(th => {
    const key = th.dataset.sort;
    if (!key) return;
    th.addEventListener("click", () => {
      if (STATE.screener.sort_by === key) {
        STATE.screener.sort_dir = STATE.screener.sort_dir === "desc" ? "asc" : "desc";
      } else {
        STATE.screener.sort_by = key;
        STATE.screener.sort_dir = (key === "acc_pct" || key === "ag_pct" || key === "pe_ttm" || key === "pb") ? "asc" : "desc";
      }
      document.getElementById("f-sort-by").value = STATE.screener.sort_by;
      document.getElementById("f-sort-dir").value = STATE.screener.sort_dir;
      STATE.screener.offset = 0;
      runScreener(false);
    });
  });

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="${cols.length + 4}" class="center flat" style="padding:28px;">当前筛选条件下暂无匹配股票</td></tr>`;
  } else {
    tbody.innerHTML = items.map(row => {
      const inCmp = STATE.compare.codes.includes(row.thscode);
      const inWl = STATE.watchlist.some(it => it.code === row.thscode);
      return `
      <tr class="clickable" data-code="${esc(row.thscode)}">
        <td class="left mono"><strong>${esc(row.thscode)}</strong></td>
        <td class="left">${esc(row.name || row.ticker || "--")}</td>
        <td class="left"><span class="mini-pill">${esc(row.sw_l1_name || row.exchange || "--")}</span></td>
        ${cols.map(c => `<td>${formatScreenerCell(row, c)}</td>`).join("")}
        <td class="center">
          <div class="scr-act-group">
            <button type="button" class="btn-mini btn-scr-wl ${inWl ? "wl-added" : ""}" data-wl-code="${esc(row.thscode)}" data-wl-name="${esc(row.name || row.ticker || "")}" title="加入/移出自选池（可用于第3页自选组合优化）">${inWl ? "★自选" : "+自选"}</button>
            <button type="button" class="btn-mini btn-scr-cmp ${inCmp ? "added" : ""}" data-cmp-code="${esc(row.thscode)}" data-cmp-name="${esc(row.name || row.ticker || "")}">${inCmp ? "✓对比" : "+对比"}</button>
          </div>
        </td>
      </tr>
    `;
    }).join("");

    tbody.querySelectorAll(".btn-scr-wl").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const c = btn.dataset.wlCode;
        const nm = btn.dataset.wlName;
        const nowIn = Boolean(screenerHandlers.onToggleWatchlist?.(c, nm));
        btn.classList.toggle("wl-added", nowIn);
        btn.textContent = nowIn ? "★自选" : "+自选";
      });
    });

    tbody.querySelectorAll(".btn-scr-cmp").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const c = btn.dataset.cmpCode;
        const nm = btn.dataset.cmpName;
        if (STATE.compare.codes.includes(c)) {
          screenerHandlers.onRemoveCompare?.(c, false);
          btn.classList.remove("added");
          btn.textContent = "+对比";
        } else {
          const ok = Boolean(screenerHandlers.onAddCompare?.(c, nm, false));
          if (ok) {
            btn.classList.add("added");
            btn.textContent = "✓对比";
          }
        }
      });
    });

    tbody.querySelectorAll("tr[data-code]").forEach(tr => {
      tr.addEventListener("click", () => {
        screenerHandlers.onOpenStock?.(tr.dataset.code);
      });
    });
  }

  const from = total > 0 ? offset + 1 : 0;
  const to = Math.min(offset + items.length, total);
  const curPage = Math.floor(offset / limit) + 1;
  const maxPage = Math.max(1, Math.ceil(total / limit));
  document.getElementById("scr-page-info").textContent = `第 ${from} - ${to} 条 / 共 ${fmtInt(total)} 条`;
  document.getElementById("scr-page-num").textContent = `${curPage} / ${maxPage}`;
  document.getElementById("btn-scr-prev").disabled = offset <= 0;
  document.getElementById("btn-scr-next").disabled = offset + limit >= total;
}

/**
 * Compute exact paper-formula AG, avg-assets OCFA_L / ACC_L, and 1st-order ΔROE from a stock bundle.
 */
function extractBundleSlowMetrics(bundle, isFin) {
  const fin = bundle?.financials || {};
  const bal = Array.isArray(fin.balance_sheets) ? fin.balance_sheets : [];
  const inc = Array.isArray(fin.income_statements) ? fin.income_statements : [];
  const cfs = Array.isArray(fin.cash_flow_statements) ? fin.cash_flow_statements : [];

  let agPct = null;
  let avgAssets = null;
  let eq0 = null;
  let eq4 = null;
  let eq8 = null;

  if (bal.length > 0) {
    const b0 = bal[0];
    const y0 = Number(b0.fiscal_year);
    const p0 = String(b0.fiscal_period || "");
    const a0 = isFiniteNum(b0.assets_total) ? Number(b0.assets_total) : null;
    eq0 = isFiniteNum(b0.holder_equity_total) ? Number(b0.holder_equity_total) : null;

    const b4 = bal.find(x => Number(x.fiscal_year) === y0 - 1 && String(x.fiscal_period || "") === p0);
    const b8 = bal.find(x => Number(x.fiscal_year) === y0 - 2 && String(x.fiscal_period || "") === p0);
    const a4 = b4 && isFiniteNum(b4.assets_total) ? Number(b4.assets_total) : null;
    eq4 = b4 && isFiniteNum(b4.holder_equity_total) ? Number(b4.holder_equity_total) : null;
    eq8 = b8 && isFiniteNum(b8.holder_equity_total) ? Number(b8.holder_equity_total) : null;

    if (a0 !== null && a0 > 0 && a4 !== null && a4 > 0) {
      agPct = Math.round((((a0 - a4) / a4) * 100) * 100) / 100;
      avgAssets = (a0 + a4) / 2;
    } else if (a0 !== null && a0 > 0) {
      avgAssets = a0;
    }
  }

  const sumQ = (arr, start, field, fallbackField) => {
    if (arr.length < start + 4) return null;
    let s = 0;
    for (let i = start; i < start + 4; i++) {
      const r = arr[i];
      const v = isFiniteNum(r?.[field]) ? Number(r[field]) : (fallbackField && isFiniteNum(r?.[fallbackField]) ? Number(r[fallbackField]) : null);
      if (v === null) return null;
      s += v;
    }
    return s;
  };

  const ttmOcf = sumQ(cfs, 0, "q_act_cash_flow_net", null);
  const ttmNp = sumQ(inc, 0, "q_net_profit", "q_parent_holder_net_profit");
  const ttmPnp0 = sumQ(inc, 0, "q_parent_holder_net_profit", null);
  const ttmPnp4 = sumQ(inc, 4, "q_parent_holder_net_profit", null);

  let ocfaPct = null;
  let accPct = null;
  if (avgAssets !== null && avgAssets > 0 && ttmOcf !== null) {
    ocfaPct = Math.round(((ttmOcf / avgAssets) * 100) * 100) / 100;
    if (!isFin && ttmNp !== null) {
      accPct = Math.round((((ttmNp - ttmOcf) / avgAssets) * 100) * 100) / 100;
    }
  }

  let droePp = null;
  if (ttmPnp0 !== null && ttmPnp4 !== null && eq0 !== null && eq4 !== null) {
    const avgEq0 = (eq0 + eq4) / 2;
    const avgEq4 = eq8 !== null && eq8 > 0 ? (eq4 + eq8) / 2 : eq4;
    if (avgEq0 > 0 && avgEq4 > 0) {
      const roe0 = (ttmPnp0 / avgEq0) * 100;
      const roe4 = (ttmPnp4 / avgEq4) * 100;
      droePp = Math.round((roe0 - roe4) * 100) / 100;
    }
  }

  return { ag_pct: agPct, ocfa_pct: ocfaPct, acc_pct: accPct, droe_pp: droePp };
}

/**
 * Stage-2 bundle enrichment: fetch 10-quarter financials for top N candidates to compute exact AG, avg-assets ACC/OCFA & ΔROE.
 */
export async function enrichScreenerSlowVars() {
  if (STATE.screener.enriching) return;
  const btn = document.getElementById("btn-scr-enrich");
  const statusEl = document.getElementById("scr-enrich-status");
  const nSel = Number(document.getElementById("f-enrich-n")?.value || 60);

  const pool = STATE.screener.clientMode && STATE.screener.filteredAll.length
    ? STATE.screener.filteredAll
    : (STATE.screener.items || []);

  if (!pool.length) {
    if (statusEl) statusEl.textContent = "当前没有可核验的筛选标的，请先执行筛选。";
    return;
  }

  const targets = pool.slice(0, Math.min(nSel, pool.length));
  const pending = targets.filter(r => !ENRICH_CACHE.has(r.thscode));
  if (!pending.length) {
    if (statusEl) statusEl.textContent = `前 ${targets.length} 只标的已完成三表核验（累计缓存 ${ENRICH_CACHE.size} 只）。`;
    if (UNIVERSE_CACHE.rows) recomputeUniverseScores(UNIVERSE_CACHE.rows);
    runScreener(false);
    return;
  }

  STATE.screener.enriching = true;
  if (btn) btn.disabled = true;

  try {
    const chunks = [];
    for (let i = 0; i < pending.length; i += 10) {
      chunks.push(pending.slice(i, i + 10));
    }

    let done = 0;
    let cursor = 0;
    if (statusEl) statusEl.textContent = `正在批量拉取三表核验 AG 与 ΔROE：0 / ${pending.length}…`;

    const workers = Array.from({ length: Math.min(3, chunks.length) }, async () => {
      while (cursor < chunks.length) {
        const chunk = chunks[cursor++];
        const codes = chunk.map(r => r.thscode);
        const res = await fetchStockBundlesBatch(codes, { klineLimit: 1, finLimit: 10, sharesLimit: 1 });
        for (const r of chunk) {
          const b = res?.items?.[r.thscode];
          if (b) {
            const metrics = extractBundleSlowMetrics(b, isFinIndustry(r));
            ENRICH_CACHE.set(r.thscode, metrics);
          }
          done++;
        }
        if (statusEl) statusEl.textContent = `正在批量拉取三表核验 AG 与 ΔROE：${done} / ${pending.length}…`;
      }
    });
    await Promise.all(workers);

    STATE.screener.enrichedCount = ENRICH_CACHE.size;
    if (UNIVERSE_CACHE.rows) {
      recomputeUniverseScores(UNIVERSE_CACHE.rows);
    } else {
      for (const r of STATE.screener.items) decorateRowSlowVars(r);
    }
    if (statusEl) {
      statusEl.textContent = `已完成 ${targets.length} 只三表核验（累计缓存 ${ENRICH_CACHE.size} 只）· AG 过滤与 6 因子满血综合分已生效`;
    }
    runScreener(false);
  } catch (err) {
    if (statusEl) statusEl.textContent = `核验中断：${err?.message || "请求失败"}（已缓存 ${ENRICH_CACHE.size} 只）`;
    showGlobalAlert(err);
  } finally {
    STATE.screener.enriching = false;
    if (btn) btn.disabled = false;
  }
}

export function getScreenerExportRows() {
  if (STATE.screener.clientMode && STATE.screener.filteredAll.length) {
    return STATE.screener.filteredAll;
  }
  return STATE.screener.items || [];
}

export async function runScreener(resetOffset = true) {
  if (resetOffset) STATE.screener.offset = 0;
  const params = readScreenerParams();
  const tbody = document.getElementById("scr-tbody");
  const useClient = needsClientEngine(params);
  STATE.screener.clientMode = useClient;

  if (!useClient) {
    tbody.innerHTML = `<tr><td colspan="12" class="center flat" style="padding:24px;">正在筛选全市场快照…</td></tr>`;
    const apiParams = { ...params };
    delete apiParams.ex_shell30;
    delete apiParams.ex_st;
    delete apiParams.ex_bj;
    delete apiParams.per_ind;
    delete apiParams.min_bm;
    delete apiParams.min_ep;
    delete apiParams.min_ocfa;
    delete apiParams.max_acc;
    delete apiParams.max_ag;
    delete apiParams.min_slow_score;

    try {
      const data = await quantFetch("/api/screener", apiParams);
      clearGlobalAlert();
      const rows = (Array.isArray(data.items) ? data.items : []).map(r => decorateRowSlowVars({ ...r }));
      STATE.screener.total = Number(data.total || 0);
      STATE.screener.items = rows;
      STATE.screener.filteredAll = [];
      STATE.screenerLoaded = true;
      renderScreenerTable();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="12" class="center up" style="padding:24px;">筛选请求失败：${esc(err.message)}</td></tr>`;
      showGlobalAlert(err);
    }
    return;
  }

  // Client-side full-universe empirical slow-variable engine
  try {
    const universe = await ensureFullUniverse((loaded, total) => {
      const pct = total ? ` (${Math.round((loaded / total) * 100)}%)` : "";
      tbody.innerHTML = `<tr><td colspan="12" class="center flat" style="padding:24px;">正在同步全市场快照以计算去壳30%截断与行业内慢变量分位：${fmtInt(loaded)}${total ? ` / ${fmtInt(total)}` : ""}${pct}…（同步后缓存10分钟，调参瞬算）</td></tr>`;
    });
    clearGlobalAlert();
    const filtered = applyClientFiltersAndSort(universe, params);
    STATE.screener.filteredAll = filtered;
    STATE.screener.total = filtered.length;
    const maxOffset = Math.max(0, Math.floor((Math.max(1, filtered.length) - 1) / params.limit) * params.limit);
    if (STATE.screener.offset > maxOffset) STATE.screener.offset = 0;
    STATE.screener.items = filtered.slice(STATE.screener.offset, STATE.screener.offset + params.limit);
    STATE.screenerLoaded = true;
    renderScreenerTable();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="12" class="center up" style="padding:24px;">全市场慢变量快照载入失败：${esc(err.message)}</td></tr>`;
    showGlobalAlert(err);
  }
}
