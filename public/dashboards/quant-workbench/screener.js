import { esc, fmtInt, fmtNum, fmtPct, fmtMoneyShort, fmtVol, clsSign, median, clamp } from "./utils.js";
import { STATE } from "./state.js";
import { quantFetch, fetchStockBundlesBatch, showGlobalAlert, clearGlobalAlert } from "./api.js";
import { quarterIndex, buildSplitMultiplierHelper, computeNetBuybackFromShares } from "./valuation-engine.js";

const FIN_INDUSTRIES = new Set(["银行", "非银金融"]);

// Shenwan 2021 track routing for PR-v2 (covering all 31 SW-L1 industries)
const PR_FIN_L1 = new Set(["银行", "非银金融"]);
const PR_PROP_L1 = new Set(["房地产", "建筑材料"]);
const PR_CYCLE_L1 = new Set(["煤炭", "石油石化", "有色金属", "钢铁", "基础化工", "农林牧渔", "建筑装饰"]);
const PR_TECH_L1 = new Set(["计算机", "电子", "传媒", "国防军工", "电力设备"]);

const PR_TRACK_META = {
  steady: { label: "稳健A", cls: "trk-a", desc: "稳健消费/制造/公用轨道" },
  financial: { label: "金融B", cls: "trk-b", desc: "银行/保险/券商金融轨道" },
  cycle: { label: "周期C", cls: "trk-c", desc: "强周期/产能周期独立轨道（第二公式 PB/(100×均ROE²)）" },
  excluded_tech: { label: "研发隔离", cls: "trk-x", desc: "高研发/硬科技隔离区（建议辅以 PEG / ROIC）" },
  excluded_property: { label: "地产高危", cls: "trk-x", desc: "结构性负增长高杠杆隔离区（不参与低PR主榜）" }
};

const CLIENT_ONLY_SORT_KEYS = new Set([
  "slow_score",
  "bm",
  "ep_pct",
  "ocfa_pct",
  "acc_pct",
  "ag_pct",
  "droe_pp",
  "pr_star",
  "pr_base",
  "pr_n",
  "broad_div_yield_pct",
  "roe_5y_mean",
  "roe_5y_std",
  "ocf_ratio_disp",
  "net_sh_yield_5y_pct",
  "div_to_fin_all",
  "div_to_fin_ann",
  "div_to_fin_5y",
  "cum_div_all",
  "cum_eq_fin_all"
]);

const UNIVERSE_TTL_MS = 10 * 60 * 1000;
const UNIVERSE_CACHE = {
  rows: null,
  loadedAt: 0,
  mcapCut30: null,
  industries: [],
  loadingPromise: null
};

// Per-symbol Stage-2 bundle enrichment caches (persist across filter/sort tweaks)
const ENRICH_CACHE = new Map();
const PR_ENRICH_CACHE = new Map();
let BACKEND_PRECOMPUTED_V2 = true;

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
  { key: "pr_star", label: "增强 PR*", shortLabel: "PR*", view: ["pr"], fmt: "prStar", sortable: true },
  { key: "pr_track", label: "轨道", view: ["pr"], fmt: "prTrack", sortable: false },
  { key: "pr_base", label: "基础 PR", shortLabel: "基础PR", view: ["pr"], fmt: "prBase", sortable: true },
  { key: "pr_n", label: "修正 N", shortLabel: "修正N", view: ["pr"], fmt: "prN", sortable: true },
  { key: "broad_div_yield_pct", label: "广义股息率%", shortLabel: "广义股息%", view: ["pr"], fmt: "broadDiv", sortable: true },
  { key: "roe_5y_mean", label: "5Y均ROE%", shortLabel: "5Y ROE%", view: ["pr"], fmt: "roe5y", sortable: true },
  { key: "roe_5y_std", label: "ROE波动σ", shortLabel: "ROEσ", view: ["pr"], fmt: "roeStd", sortable: true },
  { key: "ocf_ratio_disp", label: "收现比", view: ["pr"], fmt: "ocfRatioPr", sortable: true },
  { key: "pr_zone", label: "区间/仓位", view: ["pr"], fmt: "prZone", sortable: false },
  { key: "net_sh_yield_5y_pct", label: "5Y净股东回报%", shortLabel: "5Y净回报%", view: ["overview", "pr", "valuation", "safety"], fmt: "netShYield5y", sortable: true },
  { key: "div_to_fin_all", label: "回报/融资(全史)", shortLabel: "回报/融资", view: ["pr", "valuation", "safety"], fmt: "divToFin", sortable: true },
  { key: "div_to_fin_ann", label: "年化回报/融资", shortLabel: "年化回/融", view: ["valuation", "safety"], fmt: "divToFinAnn", sortable: true },
  { key: "div_to_fin_5y", label: "回报/融资(5Y)", shortLabel: "5Y回/融", view: ["pr", "valuation", "safety"], fmt: "divToFin5y", sortable: true },
  { key: "cum_div_all", label: "累计分红回购", shortLabel: "累计分红", view: ["valuation", "safety"], fmt: "money", sortable: true },
  { key: "cum_eq_fin_all", label: "累计股权融资", shortLabel: "累计融资", view: ["valuation", "safety"], fmt: "money", sortable: true },
  { key: "pr_flags_text", label: "排雷标签", view: ["pr"], fmt: "prFlags", sortable: false },
  { key: "slow_score", label: "慢变量行业分", shortLabel: "慢变量分", view: ["slow"], fmt: "slowScore", sortable: true },
  { key: "bm", label: "BM (1/PB)", shortLabel: "BM", view: ["slow", "valuation"], fmt: "num2", sortable: true },
  { key: "ep_pct", label: "EP% (1/PE)", shortLabel: "EP%", view: ["slow", "valuation"], fmt: "pct", sortable: true },
  { key: "div_yield_ttm", label: "股息率 DY%", shortLabel: "股息率%", view: ["overview", "slow", "valuation"], fmt: "pct", sortable: true },
  { key: "ocfa_pct", label: "OCFA_L%", shortLabel: "OCFA%", view: ["slow", "safety"], fmt: "ocfaCell", sortable: true },
  { key: "acc_pct", label: "ACC_L应计%", shortLabel: "ACC应计%", view: ["slow", "safety"], fmt: "accCell", sortable: true },
  { key: "ag_pct", label: "AG资产增速%", shortLabel: "AG增速%", view: ["slow", "safety"], fmt: "agCell", sortable: true },
  { key: "droe_pp", label: "ΔROE(1阶)", shortLabel: "ΔROE", view: ["slow", "profit"], fmt: "droeCell", sortable: true },
  { key: "avg_turnover_20d", label: "20日均额", view: ["overview", "price"], fmt: "money", sortable: true },
  { key: "close", label: "收盘价(前复权)", shortLabel: "收盘价", view: ["overview", "price"], fmt: "num2", sortable: true },
  { key: "unadj_close", label: "不复权价", view: ["valuation", "price"], fmt: "num2", sortable: true },
  { key: "total_market_cap", label: "总市值", view: ["overview", "slow", "pr", "valuation"], fmt: "money", sortable: true },
  { key: "pe_ttm", label: "PE_TTM", shortLabel: "PE", view: ["overview", "slow", "pr", "valuation"], fmt: "num2", sortable: true },
  { key: "pb", label: "PB", view: ["overview", "slow", "pr", "valuation"], fmt: "num2", sortable: true },
  { key: "ps_ttm", label: "PS_TTM", shortLabel: "PS", view: ["valuation"], fmt: "num2", sortable: true },
  { key: "pcf_ttm", label: "PCF_TTM", shortLabel: "PCF", view: ["valuation"], fmt: "num2", sortable: true },
  { key: "dps_ttm", label: "每股分红(TTM)", shortLabel: "DPS", view: ["valuation"], fmt: "num3", sortable: true },
  { key: "pe_pct_3y", label: "3年PE分位%", shortLabel: "3Y PE位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pb_pct_3y", label: "3年PB分位%", shortLabel: "3Y PB位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pe_pct_5y", label: "5年PE分位%", shortLabel: "5Y PE位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pb_pct_5y", label: "5年PB分位%", shortLabel: "5Y PB位", view: ["pr", "valuation"], fmt: "pct1", sortable: true },
  { key: "pe_pct_10y", label: "10年PE分位%", shortLabel: "10Y PE位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pb_pct_10y", label: "10年PB分位%", shortLabel: "10Y PB位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pe_pct_all", label: "全史PE分位%", shortLabel: "全史PE位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "pb_pct_all", label: "全史PB分位%", shortLabel: "全史PB位", view: ["valuation"], fmt: "pct1", sortable: true },
  { key: "total_shares", label: "总股本", view: ["valuation", "safety"], fmt: "vol", sortable: true },
  { key: "pct_chg_1d", label: "1日涨跌%", shortLabel: "1日%", view: ["overview", "price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_5d", label: "5日涨跌%", shortLabel: "5日%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_20d", label: "20日涨跌%", shortLabel: "20日%", view: ["overview", "price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_60d", label: "60日涨跌%", shortLabel: "60日%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "pct_chg_250d", label: "250日涨跌%", shortLabel: "250日%", view: ["price"], fmt: "pctColor", sortable: true },
  { key: "volume", label: "成交量", view: ["price"], fmt: "vol", sortable: true },
  { key: "turnover", label: "当日成交额", shortLabel: "成交额", view: ["price"], fmt: "money", sortable: true },
  { key: "trade_date", label: "行情日", view: ["price"], fmt: "text", sortable: true },
  { key: "roe_ttm_pct", label: "TTM ROE%", shortLabel: "ROE%", view: ["overview", "slow", "pr", "profit"], fmt: "pct", sortable: true },
  { key: "q_rev_yoy_pct", label: "单季营收YoY%", shortLabel: "营收YoY%", view: ["overview", "profit"], fmt: "pctColor", sortable: true },
  { key: "q_np_yoy_pct", label: "单季净利YoY%", shortLabel: "净利YoY%", view: ["overview", "profit"], fmt: "pctColor", sortable: true },
  { key: "gross_margin_pct", label: "毛利率%", view: ["overview", "profit"], fmt: "pct", sortable: true },
  { key: "net_margin_pct", label: "净利率%", view: ["profit"], fmt: "pct", sortable: true },
  { key: "rd_ratio_pct", label: "研发费用率%", shortLabel: "研发率%", view: ["profit"], fmt: "pct", sortable: true },
  { key: "q_operating_income", label: "单季营收", view: ["profit"], fmt: "money", sortable: true },
  { key: "q_parent_holder_net_profit", label: "单季归母净利", shortLabel: "单季净利", view: ["profit"], fmt: "money", sortable: true },
  { key: "ttm_operating_income", label: "TTM营收", view: ["profit"], fmt: "money", sortable: true },
  { key: "ttm_parent_holder_net_profit", label: "TTM归母净利", shortLabel: "TTM净利", view: ["profit"], fmt: "money", sortable: true },
  { key: "debt_to_assets_pct", label: "资产负债率%", shortLabel: "负债率%", view: ["overview", "safety"], fmt: "pct", sortable: true },
  { key: "ocf_to_np_ratio", label: "OCF/净利润", shortLabel: "OCF/净利", view: ["overview", "safety"], fmt: "num2", sortable: true },
  { key: "cash_to_debt_ratio", label: "现金/总负债", shortLabel: "现金/负债", view: ["safety"], fmt: "num2", sortable: true },
  { key: "ttm_ocf", label: "TTM经营现金流", shortLabel: "TTM OCF", view: ["safety"], fmt: "money", sortable: true },
  { key: "assets_total", label: "资产总计", view: ["safety"], fmt: "money", sortable: true },
  { key: "holder_equity_total", label: "股东权益", view: ["safety"], fmt: "money", sortable: true },
  { key: "cash", label: "货币资金", view: ["safety"], fmt: "money", sortable: true },
  { key: "total_debt", label: "负债合计", view: ["safety"], fmt: "money", sortable: true },
  { key: "fiscal_period_full", label: "最新财报期", shortLabel: "财报期", view: ["overview", "safety"], fmt: "fiscal", sortable: false },
  { key: "report_date", label: "披露日", view: ["safety"], fmt: "text", sortable: true },
  { key: "period_end", label: "报告期末", view: ["safety"], fmt: "text", sortable: true },
  { key: "currency", label: "币种", view: ["safety"], fmt: "text", sortable: false }
];

const SCR_OVERVIEW_CORE_KEYS = new Set([
  "net_sh_yield_5y_pct",
  "div_yield_ttm",
  "close",
  "total_market_cap",
  "pe_ttm",
  "pb",
  "pct_chg_1d",
  "roe_ttm_pct"
]);

export const SCREENER_PRESETS = {
  empirical_slow: {
    strategy_tab: "slow",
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
    strategy_tab: "slow",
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
  pr_steady: {
    strategy_tab: "pr",
    pr_track: "steady",
    ex_st: true,
    ex_bj: true,
    min_roe: 10,
    max_pr_star: 0.60,
    min_ocf_to_np: 0.8,
    min_turnover_20d_yi: 0.5,
    sort_by: "pr_star",
    sort_dir: "asc",
    view: "pr"
  },
  pr_double5: {
    strategy_tab: "pr",
    pr_track: "steady_fin",
    ex_st: true,
    ex_bj: true,
    pr_double5: true,
    min_roe: 10,
    max_pr_star: 0.55,
    min_broad_div: 4.5,
    min_turnover_20d_yi: 0.5,
    sort_by: "pr_star",
    sort_dir: "asc",
    view: "pr"
  },
  pr_cycle: {
    strategy_tab: "pr",
    pr_track: "cycle",
    ex_st: true,
    ex_bj: true,
    max_pr_star: 0.60,
    max_pb_pct_5y: 40,
    min_turnover_20d_yi: 0.5,
    sort_by: "pr_star",
    sort_dir: "asc",
    view: "pr"
  },
  cash_cow: {
    strategy_tab: "pr",
    pr_track: "steady_fin",
    ex_st: true,
    ex_bj: true,
    min_div_to_fin_all: 1.0,
    min_net_sh_yield_5y: 3.0,
    min_div_yield: 3.0,
    min_roe: 10,
    min_turnover_20d_yi: 0.5,
    sort_by: "net_sh_yield_5y_pct",
    sort_dir: "desc",
    view: "pr"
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
 * Route a stock to its PR-v2 industry track per Shenwan 2021 classification.
 */
export function classifyPrTrack(row) {
  const l1 = String(row?.sw_l1_name || "");
  const l2 = String(row?.sw_l2_name || "");
  const l3 = String(row?.sw_l3_name || "");

  if (PR_FIN_L1.has(l1)) {
    return { track: "financial", isUtility: false, isBank: l1 === "银行" };
  }
  if (PR_PROP_L1.has(l1)) {
    return { track: "excluded_property", isUtility: false, isBank: false };
  }
  // Sub-industry overrides (solar / hog breeding / panel / shipping -> cycle; power grid -> steady)
  if (/光伏设备|养殖业|光学光电子/.test(l2) || /航运/.test(l3)) {
    return { track: "cycle", isUtility: false, isBank: false };
  }
  if (l1 === "电力设备" && /电网设备/.test(l2)) {
    return { track: "steady", isUtility: false, isBank: false };
  }
  if (PR_CYCLE_L1.has(l1)) {
    return { track: "cycle", isUtility: false, isBank: false };
  }
  if (PR_TECH_L1.has(l1)) {
    return { track: "excluded_tech", isUtility: false, isBank: false };
  }
  return { track: "steady", isUtility: l1 === "公用事业", isBank: false };
}

function roundTo(n, digits = 3) {
  const f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

export function hasBackendMultiyearCols(row) {
  if (!row || typeof row !== "object") return false;
  return (
    Object.prototype.hasOwnProperty.call(row, "roe_5y_mean") ||
    Object.prototype.hasOwnProperty.call(row, "ag_pct") ||
    Object.prototype.hasOwnProperty.call(row, "ocf_to_np_3y") ||
    Object.prototype.hasOwnProperty.call(row, "d_cash_3y") ||
    Object.prototype.hasOwnProperty.call(row, "buyback_yield_1y")
  );
}

function extractBackendSnapPr(row) {
  if (!hasBackendMultiyearCols(row)) return null;
  const nonCore = isFiniteNum(row.non_core_ratio) ? Number(row.non_core_ratio) : null;
  const coreScale = nonCore !== null && nonCore > 0 && nonCore < 1 ? clamp(1 - nonCore, 0.2, 1.0) : null;
  const listedYrs = isFiniteNum(row.listed_years) ? Number(row.listed_years) : null;
  const finYrs5y = isFiniteNum(row.fin_years_5y) ? Number(row.fin_years_5y) : null;
  return {
    roe_ttm_exact: isFiniteNum(row.roe_ttm_avg_eq) ? Number(row.roe_ttm_avg_eq) : null,
    roe_5y_mean: isFiniteNum(row.roe_5y_mean) ? Number(row.roe_5y_mean) : null,
    roe_5y_std: isFiniteNum(row.roe_5y_std) ? Number(row.roe_5y_std) : null,
    loss_in_5y: Number(row.loss_in_5y) === 1,
    history_lt_5y: (listedYrs !== null && listedYrs < 5) || (finYrs5y !== null && finYrs5y < 5),
    rev_declining_2y: Number(row.rev_declining_2y) === 1,
    non_core_ratio: nonCore,
    core_scale: coreScale,
    ocf_ratio_3y: isFiniteNum(row.ocf_to_np_3y) ? Number(row.ocf_to_np_3y) : null,
    fcf_div_cov_3y: isFiniteNum(row.fcf_div_cov_3y) ? Number(row.fcf_div_cov_3y) : null,
    roa_ttm_pct: isFiniteNum(row.roa_ttm_pct) ? Number(row.roa_ttm_pct) : null,
    int_cov: isFiniteNum(row.int_cov) ? Number(row.int_cov) : null,
    ib_debt_ratio_pct: null,
    goodwill_ratio_pct: null,
    d_cash_3y: isFiniteNum(row.d_cash_3y) ? Number(row.d_cash_3y) : null,
    consec_div_years: isFiniteNum(row.consec_div_years) ? Number(row.consec_div_years) : null,
    buyback_yield_pct: isFiniteNum(row.buyback_yield_1y) ? Math.max(0, Number(row.buyback_yield_1y)) : 0,
    _fromBackend: true
  };
}

/**
 * Compute PR-v2 enhanced Profit Ratio metrics on a screener row (Stage 1 snapshot + backend 5Y precompute / Stage 2 bundle enrichment).
 */
export function decorateRowPrVars(row, opts = {}) {
  const utilKr = Boolean(opts.utilKr);
  const { track, isUtility, isBank } = classifyPrTrack(row);
  const isFinTrack = track === "financial";
  const isCycleTrack = track === "cycle";
  const enr = PR_ENRICH_CACHE.get(row.thscode) || extractBackendSnapPr(row) || null;

  const peRaw = isFiniteNum(row.pe_ttm) ? Number(row.pe_ttm) : null;
  const pb = isFiniteNum(row.pb) ? Number(row.pb) : null;
  const roeSnap = isFiniteNum(row.roe_ttm_pct) ? Number(row.roe_ttm_pct) : null;
  const divYield = isFiniteNum(row.div_yield_ttm) ? Math.max(0, Number(row.div_yield_ttm)) : null;
  const ocfToNpSnap = isFiniteNum(row.ocf_to_np_ratio) ? Number(row.ocf_to_np_ratio) : null;
  const debtRatio = isFiniteNum(row.debt_to_assets_pct) ? Number(row.debt_to_assets_pct) : null;
  const cashToDebt = isFiniteNum(row.cash_to_debt_ratio) ? Number(row.cash_to_debt_ratio) : null;
  const assets = isFiniteNum(row.assets_total) ? Number(row.assets_total) : null;
  const equity = isFiniteNum(row.holder_equity_total) ? Number(row.holder_equity_total) : null;
  const ttmPnp = isFiniteNum(row.ttm_parent_holder_net_profit) ? Number(row.ttm_parent_holder_net_profit) : null;
  const pbPct5y = isFiniteNum(row.pb_pct_5y) ? Number(row.pb_pct_5y) : null;

  const flags = [];
  const addFlag = (code, label, severity, detail) => {
    flags.push({ code, label, severity, detail });
  };

  // Core-conservative earnings adjustment (Stage 2)
  let peUsed = peRaw;
  let roeUsed = enr && isFiniteNum(enr.roe_ttm_exact) ? Number(enr.roe_ttm_exact) : roeSnap;
  if (enr && isFiniteNum(enr.non_core_ratio) && enr.non_core_ratio > 0.20) {
    addFlag("high_non_core", "非经常>20%", "warn", `非核心损益占利润总额约 ${(enr.non_core_ratio * 100).toFixed(1)}%，已按扣非保守口径下修盈利`);
    if (isFiniteNum(enr.core_scale) && enr.core_scale > 0 && enr.core_scale < 1) {
      if (peUsed !== null && peUsed > 0) peUsed = peUsed / enr.core_scale;
      if (roeUsed !== null && roeUsed > 0) roeUsed = roeUsed * enr.core_scale;
    }
  }

  // ROA (TTM %)
  const roaPct = enr && isFiniteNum(enr.roa_ttm_pct)
    ? Number(enr.roa_ttm_pct)
    : (assets !== null && assets > 0 && ttmPnp !== null ? (ttmPnp / assets) * 100 : null);

  // Base PR calculation (Formula 1 / Formula 2 / ROA Derivative)
  let prBase = null;
  let prFormula = isCycleTrack ? "f2" : "f1";

  if (isCycleTrack) {
    const roeForF2 = enr && isFiniteNum(enr.roe_5y_mean) ? Number(enr.roe_5y_mean) : roeSnap;
    if (pb !== null && pb > 0 && roeForF2 !== null && roeForF2 > 0) {
      prBase = (100 * pb) / (roeForF2 * roeForF2);
    }
    if (pbPct5y !== null && pbPct5y > 60) {
      addFlag("pb_high_5y", "PB高分位", "warn", `5年PB分位 ${pbPct5y.toFixed(1)}% (>60%)，警惕周期高点伪低PR`);
    }
  } else {
    const equityBroken = (pb === null || pb <= 0) || (equity !== null && equity <= 0);
    const roeTooHigh = roeUsed !== null && roeUsed > 50;
    if (!isFinTrack && (equityBroken || roeTooHigh) && peUsed !== null && peUsed > 0 && roaPct !== null && roaPct > 0) {
      prBase = peUsed / (1.5 * roaPct);
      prFormula = "roa";
      addFlag("roa_derived", "ROA衍生", "info", equityBroken ? "净资产极小或为负，已切换 PE/(150×ROA)" : "ROE>50%虚高，已切换 PE/(150×ROA) 封顶保护");
    } else if (peUsed !== null && peUsed > 0 && roeUsed !== null && roeUsed > 0) {
      prBase = peUsed / roeUsed;
    }
  }

  // 1. Shareholder return modifier N_total
  let dCash = (peRaw !== null && peRaw > 0 && divYield !== null) ? (divYield / 100) * peRaw : 0;
  if (enr && isFiniteNum(enr.d_cash_3y)) {
    dCash = Number(enr.d_cash_3y);
  }
  const buybackYield = enr && isFiniteNum(enr.buyback_yield_pct) ? Math.max(0, Number(enr.buyback_yield_pct)) : 0;
  const dBuyback = (peRaw !== null && peRaw > 0 && buybackYield > 0) ? (buybackYield / 100) * peRaw : 0;
  const dTotal = dCash + dBuyback;
  const broadDivYield = (divYield ?? 0) + buybackYield;
  const prN = dTotal > 0 ? roundTo(clamp(0.50 / dTotal, 1.0, 2.0), 2) : 2.0;

  if (dCash > 1.0 || dTotal > 1.0) {
    addFlag("payout_over_100", "分红>100%", "warn", `广义股东回报率约 ${(dTotal * 100).toFixed(0)}% (>100%)，核查是否消耗存量现金或一次性派现`);
  }
  if (buybackYield >= 0.3) {
    addFlag("has_buyback", `回购+${buybackYield.toFixed(1)}%`, "ok", `近12月净注销回购收益率约 ${buybackYield.toFixed(2)}%，已纳入 N_total 修正`);
  }

  // 2. Cash-flow quality factor K_CF
  const ocfRatioDisp = isFinTrack ? null : (enr && isFiniteNum(enr.ocf_ratio_3y) ? Number(enr.ocf_ratio_3y) : ocfToNpSnap);
  let kCf = 1.0;
  if (!isFinTrack && ocfRatioDisp !== null) {
    if (ocfRatioDisp >= 0.9) kCf = 1.0;
    else if (ocfRatioDisp >= 0.6) kCf = 1.0 + ((0.9 - ocfRatioDisp) / 0.3) * 0.3;
    else kCf = 1.5;
    if (ocfRatioDisp < 0.8) {
      addFlag("low_ocf_ratio", "收现偏低", ocfRatioDisp < 0.6 ? "danger" : "warn", `${enr && isFiniteNum(enr.ocf_ratio_3y) ? "3年累计" : "TTM"}收现比 ${ocfRatioDisp.toFixed(2)} (<0.8)，警惕纸面利润`);
    }
  }
  if (!isFinTrack && enr && isFiniteNum(enr.fcf_div_cov_3y) && enr.fcf_div_cov_3y < 1.0) {
    addFlag("fcf_div_short", "FCF<分红", "warn", `近3年自由现金流/现金分红=${enr.fcf_div_cov_3y.toFixed(2)}x (<1.0)，核查是否举债分红`);
  }

  // 3. Leverage de-distortion factor K_Lev (distinguish interest-bearing debt from operating pre-receipts)
  let kLev = 1.0;
  if (!isFinTrack && prFormula !== "roa") {
    const intCov = enr && isFiniteNum(enr.int_cov) ? Number(enr.int_cov) : null;
    const ibDebtPct = enr && isFiniteNum(enr.ib_debt_ratio_pct) ? Number(enr.ib_debt_ratio_pct) : null;
    const isExempt = (intCov !== null && intCov >= 8)
      || (ibDebtPct !== null && ibDebtPct < 20)
      || (cashToDebt !== null && cashToDebt >= 0.8);
    let highDebtHit = false;
    if (!isExempt) {
      if (enr && (intCov !== null || ibDebtPct !== null)) {
        const levBad = (debtRatio !== null && debtRatio > 65) || (ibDebtPct !== null && ibDebtPct > 45);
        const covBad = intCov !== null ? intCov < 5 : (cashToDebt === null || cashToDebt < 0.5);
        highDebtHit = levBad && covBad;
      } else {
        highDebtHit = debtRatio !== null && debtRatio > 65 && (cashToDebt === null || cashToDebt < 0.5);
      }
    }
    if (highDebtHit) {
      const roaCapMult = (roaPct !== null && roaPct > 0 && roeUsed !== null && roeUsed > 1.8 * roaPct)
        ? roeUsed / (1.8 * roaPct)
        : 1.0;
      const effDebtPct = debtRatio !== null ? debtRatio : (ibDebtPct !== null ? ibDebtPct + 20 : 65);
      const debtMult = 1.15 + clamp((effDebtPct - 65) / 25, 0, 1) * 0.25;
      kLev = roundTo(clamp(Math.max(roaCapMult, debtMult), 1.15, 1.40), 2);
      addFlag("high_interest_debt", "有息高杠杆", "danger", `负债率 ${debtRatio !== null ? debtRatio.toFixed(1) + "%" : "--"}${ibDebtPct !== null ? ` / 有息 ${ibDebtPct.toFixed(1)}%` : ""}${intCov !== null ? ` / 利保 ${intCov.toFixed(1)}x` : ""}，施加 K_Lev=${kLev.toFixed(2)}`);
    }
  }

  // 4. Stability & trend factor K_Stab
  let kStab = 1.0;
  let roe5yMean = null;
  let roe5yStd = null;
  if (enr) {
    roe5yMean = isFiniteNum(enr.roe_5y_mean) ? roundTo(Number(enr.roe_5y_mean), 2) : null;
    roe5yStd = isFiniteNum(enr.roe_5y_std) ? roundTo(Number(enr.roe_5y_std), 2) : null;
    if (isFiniteNum(enr.roe_ttm_exact) && roe5yMean !== null && roe5yMean > 0 && enr.roe_ttm_exact < 0.75 * roe5yMean) {
      const drop = 1 - Number(enr.roe_ttm_exact) / roe5yMean;
      kStab = roundTo(clamp(1.25 + ((drop - 0.25) / 0.25) * 0.25, 1.25, 1.50), 2);
      addFlag("roe_declining", "ROE下台阶", "danger", `TTM ROE(${enr.roe_ttm_exact.toFixed(1)}%) 较5Y均(${roe5yMean.toFixed(1)}%) 下滑 ${(drop * 100).toFixed(0)}%，施加 K_Stab=${kStab.toFixed(2)}`);
    }
    if (roe5yStd !== null && roe5yStd > 5 && !isCycleTrack) {
      addFlag("roe_volatile", `σ=${roe5yStd.toFixed(1)}%`, "warn", `5年ROE总体标准差 ${roe5yStd.toFixed(2)}% (>5%)，盈利稳定性偏弱`);
    }
    if (enr.rev_declining_2y) {
      addFlag("rev_declining_2y", "营收连降", "danger", "连续2年营业收入负增长超10%，警惕结构性衰退下台阶");
    }
    if (enr.loss_in_5y) {
      addFlag("loss_in_5y", "5年曾亏损", "danger", "近5年存在年度亏损或负净资产记录");
    }
    if (enr.history_lt_5y) {
      addFlag("history_lt_5y", "不足5年", "warn", "有效完整年度财报不足5年（新股/次新风险）");
    }
    if (enr.goodwill_ratio_pct !== null && enr.goodwill_ratio_pct > 25) {
      addFlag("high_goodwill", "高商誉", "warn", `商誉/归母权益 = ${enr.goodwill_ratio_pct.toFixed(1)}% (>25%)`);
    }
  }

  // 5. Risk-free rate anchor K_r (conservative: only utility relief when toggle enabled)
  const kR = (utilKr && isUtility) ? 0.90 : 1.0;

  // Low-ROE downward distortion warning
  const lowRoeFloor = (isUtility && utilKr) ? 7 : 8;
  if (roeUsed !== null && roeUsed > 0 && roeUsed < lowRoeFloor && !isCycleTrack) {
    addFlag("low_roe_zone", "低ROE塌陷", "warn", `ROE ${roeUsed.toFixed(1)}% 低于 ${lowRoeFloor}%，PR 二次曲线在低ROE端偏苛刻`);
  }

  // Composite PR* (cycle track uses F2 * K_Lev without N penalty)
  let prStar = null;
  if (prBase !== null && Number.isFinite(prBase) && prBase > 0) {
    if (isCycleTrack) {
      prStar = roundTo(prBase * kLev, 3);
    } else {
      prStar = roundTo(prBase * prN * kCf * kLev * kStab * kR, 3);
    }
  }

  // Valuation zone & ladder mapping
  let prZoneKey = "na";
  let prZone = "--";
  if (prStar !== null) {
    if (prStar <= 0.40) { prZoneKey = "hit"; prZone = "击球 8-10%"; }
    else if (prStar <= 0.60) { prZoneKey = "build"; prZone = "建仓 4-7%"; }
    else if (prStar < 0.90) { prZoneKey = "hold"; prZone = "持有观察"; }
    else { prZoneKey = "sell"; prZone = "止盈减仓"; }
  }

  row.pr_track = track;
  row._prIsUtility = isUtility;
  row._prIsBank = isBank;
  row._prFormula = prFormula;
  row._prEnriched = Boolean(enr);
  row._prKR = kR;
  row._prKCF = roundTo(kCf, 2);
  row._prKLev = roundTo(kLev, 2);
  row._prKStab = roundTo(kStab, 2);
  row._prDCash = roundTo(dCash * 100, 1);
  row._prDBuyback = roundTo(dBuyback * 100, 1);
  row._prDTotal = roundTo(dTotal * 100, 1);
  row._prBuybackYield = roundTo(buybackYield, 2);
  row._prPeUsed = peUsed !== null ? roundTo(peUsed, 2) : null;
  row._prRoeUsed = roeUsed !== null ? roundTo(roeUsed, 2) : null;
  row._prRoaPct = roaPct !== null ? roundTo(roaPct, 2) : null;
  row._prConsecDivYrs = enr ? enr.consec_div_years : null;
  row._prLoss5y = Boolean(enr?.loss_in_5y);
  row._prHistoryLt5y = Boolean(enr?.history_lt_5y);
  row._prFlags = flags;
  row._prSevere = flags.some(f => f.severity === "danger");

  row.pr_base = prBase !== null ? roundTo(prBase, 3) : null;
  row.pr_n = isCycleTrack ? 1.0 : prN;
  row.pr_star = prStar;
  row.broad_div_yield_pct = roundTo(broadDivYield, 2);
  row.roe_5y_mean = roe5yMean;
  row.roe_5y_std = roe5yStd;
  row.ocf_ratio_disp = ocfRatioDisp !== null ? roundTo(ocfRatioDisp, 2) : null;
  row.pr_zone = prZone;
  row._prZoneKey = prZoneKey;
  row.pr_flags_text = flags.map(f => f.label).join(" | ");
  return row;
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

  // Preserve immutable copy of backend P6-2 slow-variable columns so repeated re-scoring is idempotent
  if (row._snapSlow === undefined) {
    if (hasBackendMultiyearCols(row)) {
      row._snapSlow = {
        ag_pct: isFiniteNum(row.ag_pct) ? Number(row.ag_pct) : null,
        ocfa_avg_pct: isFiniteNum(row.ocfa_avg_pct) ? Number(row.ocfa_avg_pct) : null,
        acc_avg_pct: isFiniteNum(row.acc_avg_pct) ? Number(row.acc_avg_pct) : null,
        droe_pp: isFiniteNum(row.droe_pp) ? Number(row.droe_pp) : null
      };
    } else {
      row._snapSlow = null;
    }
  }

  row.bm = bm;
  row.ep_pct = epPct;
  row.ocfa_pct = ocfaPct;
  row.acc_pct = accPct;
  row._isFin = isFin;
  row._enriched = false;
  row._backendEnriched = false;
  row.ag_pct = null;
  row.droe_pp = null;

  if (row._snapSlow) {
    const ss = row._snapSlow;
    const hasAny = ss.ag_pct !== null || ss.ocfa_avg_pct !== null || ss.acc_avg_pct !== null || ss.droe_pp !== null;
    if (hasAny) {
      row._enriched = true;
      row._backendEnriched = true;
      if (ss.ocfa_avg_pct !== null) row.ocfa_pct = ss.ocfa_avg_pct;
      if (!isFin && ss.acc_avg_pct !== null) row.acc_pct = ss.acc_avg_pct;
      if (ss.ag_pct !== null) row.ag_pct = ss.ag_pct;
      if (ss.droe_pp !== null) row.droe_pp = ss.droe_pp;
    }
  }

  // Manual Stage-2 bundle enrichment overrides backend snapshot if present
  const enr = ENRICH_CACHE.get(row.thscode);
  if (enr) {
    row._enriched = true;
    row._backendEnriched = false;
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
  const utilKr = Boolean(document.getElementById("f-pr-util-kr")?.checked);
  for (const r of allRows) {
    decorateRowSlowVars(r);
    decorateRowPrVars(r, { utilKr });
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

  // Reflect backend P6-2 precomputed multi-year coverage in status bars
  const backendReady = allRows.length > 0 && hasBackendMultiyearCols(allRows[0]);
  if (backendReady) {
    const slowSt = document.getElementById("scr-enrich-status");
    if (slowSt && !STATE.screener.enriching) {
      slowSt.textContent = "已启用后端每日快照预计算：全市场 5,000+ 只标的 AG / 平均资产 OCFA·ACC / ΔROE 与 6 因子满血综合分已即时就绪（仍可点击手动复核）";
    }
    const prSt = document.getElementById("scr-pr-enrich-status");
    if (prSt && !STATE.screener.prEnriching) {
      prSt.textContent = "已启用后端每日快照预计算：全市场 5Y均ROE / σ / 3Y收现比 / 3Y分红+净注销回购 / 5年亏损排雷已即时就绪（无需受前60只上限限制）";
    }
  }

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
 * Fetch and cache the full A-share screener snapshot (reuses API_CACHE with Tab 1 macro & Tab 7 inspect).
 */
export async function ensureFullUniverse(onProgress, forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && UNIVERSE_CACHE.rows && now - UNIVERSE_CACHE.loadedAt < UNIVERSE_TTL_MS) {
    return UNIVERSE_CACHE.rows;
  }
  if (!forceFresh && UNIVERSE_CACHE.loadingPromise) {
    return UNIVERSE_CACHE.loadingPromise;
  }

  UNIVERSE_CACHE.loadingPromise = (async () => {
    const pageLimit = 500;
    const baseParams = { sort_by: "avg_turnover_20d", sort_dir: "desc", limit: pageLimit, offset: 0 };
    const fetchPageWithRetry = async (params, maxAttempts = 3) => {
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await quantFetch("/api/screener", params, { fresh: forceFresh });
        } catch (err) {
          lastErr = err;
          const st = err?.status;
          const retryable = !st || st === 500 || st === 502 || st === 503 || st === 504;
          if (!retryable || attempt === maxAttempts) throw err;
          await new Promise((r) => setTimeout(r, 450 * attempt));
        }
      }
      throw lastErr;
    };

    onProgress?.(0, null);
    const first = await fetchPageWithRetry(baseParams);
    const total = Number(first?.total || first?.items?.length || 0);
    const raw = [...(first?.items || [])];
    onProgress?.(raw.length, total);

    const offsets = [];
    for (let off = pageLimit; off < total; off += pageLimit) {
      offsets.push(off);
    }

    let cursor = 0;
    const workers = Array.from({ length: Math.min(3, offsets.length) }, async () => {
      while (cursor < offsets.length) {
        const off = offsets[cursor++];
        const res = await fetchPageWithRetry({ ...baseParams, offset: off });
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

export function setScreenerStrategyTab(tab) {
  const next = tab === "pr" ? "pr" : "slow";
  STATE.screener.strategyTab = next;
  const slowPane = document.getElementById("scr-strat-slow");
  const prPane = document.getElementById("scr-strat-pr");
  if (slowPane) slowPane.classList.toggle("hidden", next !== "slow");
  if (prPane) prPane.classList.toggle("hidden", next !== "pr");
  document.querySelectorAll(".scr-strat-tab").forEach(b => {
    b.classList.toggle("active", b.dataset.strat === next);
  });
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
  const trkEl = document.getElementById("f-pr-track");
  if (trkEl) trkEl.value = "all";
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

  if (p.strategy_tab) {
    setScreenerStrategyTab(p.strategy_tab);
  }
  setVal("f-pr-track", p.pr_track);
  setChk("f-pr-double5", p.pr_double5);
  setChk("f-pr-util-kr", p.pr_util_kr);
  setChk("f-pr-clean-only", p.pr_clean_only);
  setChk("f-pr-min5y", p.pr_min5y);
  setVal("f-max-pr-star", p.max_pr_star);
  setVal("f-max-pr-base", p.max_pr_base);
  setVal("f-min-broad-div", p.min_broad_div);
  setVal("f-max-pr-n", p.max_pr_n);
  setVal("f-min-roe-5y", p.min_roe_5y);
  setVal("f-max-roe-std", p.max_roe_std);
  setVal("f-min-div-to-fin-all", p.min_div_to_fin_all);
  setVal("f-min-net-sh-yield-5y", p.min_net_sh_yield_5y);
  setVal("f-min-div-to-fin-5y", p.min_div_to_fin_5y);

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
    pr_track: val("f-pr-track") || "all",
    pr_double5: chk("f-pr-double5"),
    pr_util_kr: chk("f-pr-util-kr"),
    pr_clean_only: chk("f-pr-clean-only"),
    pr_min5y: chk("f-pr-min5y"),
    max_pr_star: numVal("f-max-pr-star"),
    max_pr_base: numVal("f-max-pr-base"),
    min_broad_div: numVal("f-min-broad-div"),
    max_pr_n: numVal("f-max-pr-n"),
    min_roe_5y: numVal("f-min-roe-5y"),
    max_roe_std: numVal("f-max-roe-std"),
    min_div_to_fin_all: numVal("f-min-div-to-fin-all"),
    min_net_sh_yield_5y: numVal("f-min-net-sh-yield-5y"),
    min_div_to_fin_5y: numVal("f-min-div-to-fin-5y"),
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
  // Prefer fast single-request server-side screening when backend precomputes PR-v2 & slow scores.
  // Drop to client engine only when backend lacks v2 columns or user ran manual Stage-2 bundle enrichment.
  if (!BACKEND_PRECOMPUTED_V2) return true;
  if (ENRICH_CACHE.size > 0 || PR_ENRICH_CACHE.size > 0) return true;
  return false;
}

function sortRowsByKey(rows, sortKey, sortDir) {
  const key = sortKey || "slow_score";
  const asc = sortDir === "asc";
  rows.sort((a, b) => {
    const va = a?.[key];
    const vb = b?.[key];
    const ha = va !== null && va !== undefined && va !== "" && !(typeof va === "number" && !Number.isFinite(va));
    const hb = vb !== null && vb !== undefined && vb !== "" && !(typeof vb === "number" && !Number.isFinite(vb));
    if (!ha && !hb) return String(a?.thscode || "").localeCompare(String(b?.thscode || ""));
    if (!ha) return 1;
    if (!hb) return -1;
    if (typeof va === "number" && typeof vb === "number") {
      if (va !== vb) return asc ? va - vb : vb - va;
    } else {
      const cmp = String(va).localeCompare(String(vb), "zh-CN");
      if (cmp !== 0) return asc ? cmp : -cmp;
    }
    return String(a?.thscode || "").localeCompare(String(b?.thscode || ""));
  });
  return rows;
}

export function sortScreenerLocally(sortBy, sortDir) {
  const key = sortBy || STATE.screener.sort_by || "avg_turnover_20d";
  const dir = sortDir || STATE.screener.sort_dir || "desc";
  STATE.screener.sort_by = key;
  STATE.screener.sort_dir = dir;
  const sortByEl = document.getElementById("f-sort-by");
  const sortDirEl = document.getElementById("f-sort-dir");
  if (sortByEl) sortByEl.value = key;
  if (sortDirEl) sortDirEl.value = dir;

  if (STATE.screener.clientMode && Array.isArray(STATE.screener.filteredAll) && STATE.screener.filteredAll.length) {
    sortRowsByKey(STATE.screener.filteredAll, key, dir);
    STATE.screener.offset = 0;
    STATE.screener.items = STATE.screener.filteredAll.slice(0, STATE.screener.limit || 50);
    renderScreenerTable();
    return true;
  }
  if (Array.isArray(STATE.screener.items) && STATE.screener.items.length) {
    sortRowsByKey(STATE.screener.items, key, dir);
    renderScreenerTable();
    return true;
  }
  return false;
}

function applyClientFiltersAndSort(universe, p) {
  const cut30 = UNIVERSE_CACHE.mcapCut30;
  const qLower = p.q ? p.q.toLowerCase() : "";
  const prTrackFilter = p.pr_track || "all";

  const matched = [];
  for (const r of universe) {
    if (qLower) {
      const hay = `${r.thscode || ""} ${r.ticker || ""} ${r.name || ""}`.toLowerCase();
      if (!hay.includes(qLower)) continue;
    }
    if (p.exchange && String(r.exchange || "").toUpperCase() !== p.exchange.toUpperCase()) continue;
    if (p.ex_bj && String(r.exchange || "").toUpperCase() === "BJ") continue;
    if (p.sw_l1 && r.sw_l1_name !== p.sw_l1 && r.sw_l1_code !== p.sw_l1) continue;

    // PR-v2 track filter
    if (prTrackFilter === "steady" && r.pr_track !== "steady") continue;
    if (prTrackFilter === "steady_fin" && r.pr_track !== "steady" && r.pr_track !== "financial") continue;
    if (prTrackFilter === "financial" && r.pr_track !== "financial") continue;
    if (prTrackFilter === "cycle" && r.pr_track !== "cycle") continue;

    if (p.ex_shell30) {
      if (!r.sw_l1_name || String(r.exchange || "").toUpperCase() === "BJ") continue;
      if (cut30 !== null && !(isFiniteNum(r.total_market_cap) && Number(r.total_market_cap) >= cut30)) continue;
    }
    if (p.ex_st) {
      if (isStOrDelist(r)) continue;
      if (!(isFiniteNum(r.pb) && Number(r.pb) > 0)) continue;
      // Allow negative single-year PE on cycle track when second formula produces valid pr_base
      const allowNegPeCycle = prTrackFilter === "cycle" && r.pr_track === "cycle" && isFiniteNum(r.pr_base) && Number(r.pr_base) > 0;
      if (!allowNegPeCycle && !(isFiniteNum(r.pe_ttm) && Number(r.pe_ttm) > 0)) continue;
    }

    // Standard range checks
    if (p.max_pe !== undefined && p.min_pe === undefined && !(isFiniteNum(r.pe_ttm) && Number(r.pe_ttm) > 0)) continue;
    if (p.max_pb !== undefined && p.min_pb === undefined && !(isFiniteNum(r.pb) && Number(r.pb) > 0)) continue;
    if (p.max_ps !== undefined && p.min_ps === undefined && !(isFiniteNum(r.ps_ttm) && Number(r.ps_ttm) > 0)) continue;

    // Relax ROE floor for banks (>=8%) and utilities when K_r enabled (>=7%)
    let effMinRoe = p.min_roe;
    if (effMinRoe !== undefined) {
      if (r._prIsBank && (prTrackFilter === "financial" || prTrackFilter === "steady_fin")) {
        effMinRoe = Math.min(effMinRoe, 8);
      } else if (r._prIsUtility && p.pr_util_kr) {
        effMinRoe = Math.min(effMinRoe, 7);
      }
    }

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
      ["roe_ttm_pct", ">=", effMinRoe],
      ["debt_to_assets_pct", "<=", p.max_debt_ratio],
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
      ["slow_score", ">=", p.min_slow_score],
      ["pr_star", "<=", p.max_pr_star],
      ["pr_base", "<=", p.max_pr_base],
      ["broad_div_yield_pct", ">=", p.min_broad_div],
      ["pr_n", "<=", p.max_pr_n]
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

    // Dual-5 hard rule (PR* <= 0.55 and broad dividend yield >= 4.5%)
    if (p.pr_double5) {
      if (!isFiniteNum(r.pr_star) || Number(r.pr_star) > 0.55) continue;
      if (!isFiniteNum(r.broad_div_yield_pct) || Number(r.broad_div_yield_pct) < 4.5) continue;
    }

    // OCF/NP filter (exempt financial track per PDF 3.2)
    if (p.min_ocf_to_np !== undefined && !r._isFin) {
      const ocfCheck = isFiniteNum(r.ocf_ratio_disp) ? Number(r.ocf_ratio_disp) : (isFiniteNum(r.ocf_to_np_ratio) ? Number(r.ocf_to_np_ratio) : null);
      if (ocfCheck === null || ocfCheck < p.min_ocf_to_np) continue;
    }

    // Stage-2 PR-v2 filters only drop rows that have been enriched (never drop un-enriched rows prematurely)
    if (p.min_roe_5y !== undefined && isFiniteNum(r.roe_5y_mean) && Number(r.roe_5y_mean) < p.min_roe_5y) continue;
    if (p.max_roe_std !== undefined && isFiniteNum(r.roe_5y_std) && Number(r.roe_5y_std) > p.max_roe_std) continue;
    if (p.min_div_to_fin_all !== undefined) {
      if (!isFiniteNum(r.div_to_fin_all) || Number(r.div_to_fin_all) < p.min_div_to_fin_all) continue;
    }
    if (p.min_net_sh_yield_5y !== undefined) {
      if (!isFiniteNum(r.net_sh_yield_5y_pct) || Number(r.net_sh_yield_5y_pct) < p.min_net_sh_yield_5y) continue;
    }
    if (p.min_div_to_fin_5y !== undefined) {
      if (!isFiniteNum(r.div_to_fin_5y) || Number(r.div_to_fin_5y) < p.min_div_to_fin_5y) continue;
    }
    if (p.pr_clean_only && r._prSevere) continue;
    if (p.pr_min5y && r._prEnriched && (r._prHistoryLt5y || r._prLoss5y)) continue;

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
  sortRowsByKey(matched, p.sort_by || "slow_score", p.sort_dir || "desc");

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
  if (col.fmt === "prStar") {
    const v = row.pr_star;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const zk = row._prZoneKey || "na";
    const fTag = row._prFormula === "f2" ? "F2" : (row._prFormula === "roa" ? "ROA" : "F1");
    const tip = `PR*=${num.toFixed(3)} [${fTag}] · N=${row.pr_n ?? "--"} · K_CF=${row._prKCF ?? 1} · K_Lev=${row._prKLev ?? 1} · K_Stab=${row._prKStab ?? 1} · K_r=${row._prKR ?? 1}${row._prEnriched ? " (已5年三表核验)" : " (快照初算)"}`;
    return `<span class="scr-pr-badge pr-${esc(zk)}" title="${esc(tip)}">${num.toFixed(2)}<span class="scr-score-sub">${fTag}${row._prEnriched ? "✓" : ""}</span></span>`;
  }
  if (col.fmt === "prTrack") {
    const meta = PR_TRACK_META[row.pr_track] || { label: "--", cls: "trk-x", desc: "" };
    const extra = row._prIsUtility ? " · 公用" : (row._prIsBank ? " · 银行" : "");
    return `<span class="scr-track-pill ${meta.cls}" title="${esc(meta.desc + extra)}">${esc(meta.label)}</span>`;
  }
  if (col.fmt === "prBase") {
    const v = row.pr_base;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const tip = row._prFormula === "f2"
      ? `第二公式 PB/(100×均ROE²)${row._prEnriched ? "（5Y均ROE）" : "（TTM ROE初算）"}`
      : (row._prFormula === "roa"
        ? `衍生公式 PE/(150×ROA)，ROA=${row._prRoaPct ?? "--"}%`
        : `第一公式 PE/(100×ROE)，PE=${row._prPeUsed ?? "--"} / ROE=${row._prRoeUsed ?? "--"}%`);
    return `<span title="${esc(tip)}">${num.toFixed(2)}</span>`;
  }
  if (col.fmt === "prN") {
    if (row.pr_track === "cycle") {
      return `<span class="scr-fin-exempt" title="周期轨道采用第二公式，不叠加分红修正系数 N">免N</span>`;
    }
    const v = row.pr_n;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const cls = num <= 1.05 ? "down" : (num >= 1.85 ? "up" : "");
    const tip = `现金支付率=${row._prDCash ?? 0}% + 回购=${row._prDBuyback ?? 0}% = 广义D ${row._prDTotal ?? 0}%${row._prEnriched ? " (3Y均值)" : " (TTM初算)"}`;
    return `<span class="${cls}" title="${esc(tip)}">${num.toFixed(2)}</span>`;
  }
  if (col.fmt === "broadDiv") {
    const v = row.broad_div_yield_pct;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const bb = Number(row._prBuybackYield || 0);
    const tip = `现金股息率 ${fmtPct(row.div_yield_ttm, 2, false)}${bb > 0 ? ` + 净注销回购 ${bb.toFixed(2)}%` : ""}`;
    const cls = num >= 4.5 ? "down" : "";
    return `<span class="${cls}" title="${esc(tip)}">${num.toFixed(2)}%${bb >= 0.3 ? `<span class="scr-score-sub" style="color:var(--emerald);margin-left:2px;">+购</span>` : ""}</span>`;
  }
  if (col.fmt === "roe5y") {
    if (!row._prEnriched || !isFiniteNum(row.roe_5y_mean)) {
      return `<span class="scr-pending-tag" title="点击上方「⚡ 核验5年ROE/回购/收现比」计算">待核验</span>`;
    }
    const num = Number(row.roe_5y_mean);
    const cls = num >= 15 ? "down" : (num < 8 ? "up" : "");
    return `<span class="${cls}" title="近5个滚动年度两期平均净资产 ROE 均值">${num.toFixed(1)}%</span>`;
  }
  if (col.fmt === "roeStd") {
    if (!row._prEnriched || !isFiniteNum(row.roe_5y_std)) {
      return `<span class="scr-pending-tag" title="点击上方「⚡ 核验5年ROE/回购/收现比」计算">待核验</span>`;
    }
    const num = Number(row.roe_5y_std);
    const cls = num <= 5 ? "down" : "up";
    return `<span class="${cls}" title="近5年 ROE 总体标准差（稳健榜要求 ≤5%）">${num.toFixed(1)}%</span>`;
  }
  if (col.fmt === "ocfRatioPr") {
    if (row._isFin) {
      return `<span class="scr-fin-exempt" title="银行/非银金融豁免收现比校验">金融豁免</span>`;
    }
    const v = row.ocf_ratio_disp;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const cls = num >= 0.9 ? "down" : (num < 0.8 ? "up" : "");
    const tip = row._prEnriched ? `3年累计收现比（K_CF=${row._prKCF ?? 1}）` : `TTM收现比初算（K_CF=${row._prKCF ?? 1}）`;
    return `<span class="${cls}" title="${esc(tip)}">${num.toFixed(2)}</span>`;
  }
  if (col.fmt === "netShYield5y") {
    const v = row.net_sh_yield_5y_pct;
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const color = num >= 3.0 ? "var(--emerald)" : (num >= 1.0 ? "var(--ochre)" : (num >= 0 ? "var(--ink)" : "var(--crimson)"));
    const fw = num >= 3.0 || num < 0 ? "700" : "500";
    const tip = "近5年年均净股东回报率 = (5Y分红+回购 − 5Y股权再融资) / 统计年数 / 当前总市值（以当前市值为分母，消除低发行价与上市年限失真）";
    return `<span class="mono" style="color:${color};font-weight:${fw};" title="${esc(tip)}">${num > 0 ? "+" : ""}${num.toFixed(2)}%</span>`;
  }
  if (col.fmt === "divToFin" || col.fmt === "divToFin5y" || col.fmt === "divToFinAnn") {
    const v = col.fmt === "divToFin5y" ? row.div_to_fin_5y : (col.fmt === "divToFinAnn" ? row.div_to_fin_ann : row.div_to_fin_all);
    if (!isFiniteNum(v)) return `<span class="flat">--</span>`;
    const num = Number(v);
    const sinceTag = row.sh_fin_since_yr ? `${row.sh_fin_since_yr}起` : "上市起";
    const annTxt = isFiniteNum(row.div_to_fin_ann) && Number(row.div_to_fin_ann) < 9990 ? ` · 年化 ${Number(row.div_to_fin_ann).toFixed(2)}x/年` : "";
    const tip = `反抽血门槛（≥1x 表示全史净反哺股东，横向排序请优先看 5Y净股东回报%）· 全史(${sinceTag})累计分红+回购 ${fmtMoneyShort(row.cum_div_all)} / 累计股权融资 ${fmtMoneyShort(row.cum_eq_fin_all)}${annTxt}`;
    if (num >= 9990) {
      return `<span class="mono" style="color:var(--emerald);font-weight:700;" title="${esc(tip)}">${col.fmt === "divToFin5y" ? "无再融资(∞)" : "无融资(∞)"}</span>`;
    }
    if (col.fmt === "divToFinAnn") {
      const color = num >= 0.25 ? "var(--emerald)" : (num >= 0.10 ? "var(--ochre)" : "var(--crimson)");
      const fw = num >= 0.25 ? "700" : "500";
      return `<span class="mono" style="color:${color};font-weight:${fw};" title="${esc(tip)}">${num.toFixed(2)}x/年</span>`;
    }
    const color = num >= 1.0 ? "var(--emerald)" : (num >= 0.5 ? "var(--ochre)" : "var(--crimson)");
    const fw = num >= 1.0 ? "700" : "500";
    return `<span class="mono" style="color:${color};font-weight:${fw};" title="${esc(tip)}">${num.toFixed(2)}x</span>`;
  }
  if (col.fmt === "prZone") {
    const zk = row._prZoneKey || "na";
    if (zk === "na") return `<span class="flat">--</span>`;
    return `<span class="scr-pr-badge pr-${esc(zk)}" title="PR* 区间映射阶梯仓位参考（A股单票≤10%、单行业≤25%）">${esc(row.pr_zone)}</span>`;
  }
  if (col.fmt === "prFlags") {
    const fl = Array.isArray(row._prFlags) ? row._prFlags : [];
    if (!fl.length) {
      return row._prEnriched
        ? `<span class="scr-flag-pill flg-ok">✓无雷</span>`
        : `<span class="scr-pending-tag">初筛干净</span>`;
    }
    return `<div class="scr-flags-wrap">${fl.slice(0, 3).map(f =>
      `<span class="scr-flag-pill flg-${esc(f.severity)}" title="${esc(f.detail)}">${esc(f.label)}</span>`
    ).join("")}${fl.length > 3 ? `<span class="scr-pending-tag" title="${esc(fl.slice(3).map(x => x.label).join("、"))}">+${fl.length - 3}</span>` : ""}</div>`;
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
  const prWrap = document.getElementById("scr-med-pr-wrap");
  const prEl = document.getElementById("scr-med-pr");
  if (prWrap && prEl) {
    const showPr = view === "pr";
    prWrap.classList.toggle("hidden", !showPr);
    if (showPr) {
      const medPr = median(items.filter(i => i.pr_star > 0 && i.pr_star < 10).map(i => i.pr_star));
      prEl.textContent = medPr !== null ? medPr.toFixed(2) : "--";
    }
  }

  const thead = document.getElementById("scr-thead");
  const tbody = document.getElementById("scr-tbody");

  const isExtCol = (c) => view === "overview" && !SCR_OVERVIEW_CORE_KEYS.has(c.key);
  thead.innerHTML = `
    <tr>
      <th class="left">代码</th>
      <th class="left">简称</th>
      <th class="left scr-col-sw">申万一级</th>
      ${cols.map(c => {
        const isActive = STATE.screener.sort_by === c.key;
        const arrow = isActive ? (STATE.screener.sort_dir === "asc" ? " ▲" : " ▼") : "";
        const cls = [c.sortable ? "sortable" : "", isActive ? "sort-active" : "", isExtCol(c) ? "scr-col-ext" : ""].filter(Boolean).join(" ");
        const disp = c.shortLabel || c.label;
        return `<th class="${cls}" data-sort="${c.sortable ? esc(c.key) : ""}" title="${esc(c.label)}">${esc(disp)}${arrow}</th>`;
      }).join("")}
      <th class="center">操作</th>
    </tr>
  `;

  thead.querySelectorAll("th[data-sort]").forEach(th => {
    const key = th.dataset.sort;
    if (!key) return;
    th.addEventListener("click", () => {
      let nextDir;
      if (STATE.screener.sort_by === key) {
        nextDir = STATE.screener.sort_dir === "desc" ? "asc" : "desc";
      } else {
        nextDir = (key === "acc_pct" || key === "ag_pct" || key === "pe_ttm" || key === "pb" || key === "pr_star" || key === "pr_base" || key === "pr_n" || /^p[eb]_pct_/.test(key) || key === "roe_5y_std") ? "asc" : "desc";
      }
      if (!sortScreenerLocally(key, nextDir)) {
        STATE.screener.offset = 0;
        runScreener(false);
      }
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
        <td class="left scr-col-sw"><span class="mini-pill">${esc(row.sw_l1_name || row.exchange || "--")}</span></td>
        ${cols.map(c => `<td${isExtCol(c) ? ' class="scr-col-ext"' : ""}>${formatScreenerCell(row, c)}</td>`).join("")}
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
  const sortHintEl = document.getElementById("scr-sort-hint");
  if (sortHintEl) {
    sortHintEl.textContent = (!STATE.screener.clientMode && items.length > 0 && total > items.length)
      ? `点击表头对当前 ${fmtInt(items.length)} 条本地排序（点「执行筛选」可全库重排）· 点击任意行进入个股看板`
      : "点击表头瞬时本地排序 · 点击任意行进入个股看板";
  }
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

/**
 * Compute Stage-2 PR-v2 metrics from a 24-quarter stock bundle (5Y ROE, 3Y cash/buyback payout,
 * 3Y cumulative OCF/NP, FCF dividend coverage, non-core ratio, interest coverage, goodwill).
 */
function extractBundlePrMetrics(bundle, row) {
  const fin = bundle?.financials || {};
  const bal = Array.isArray(fin.balance_sheets) ? fin.balance_sheets : [];
  const inc = Array.isArray(fin.income_statements) ? fin.income_statements : [];
  const cfs = Array.isArray(fin.cash_flow_statements) ? fin.cash_flow_statements : [];
  const adjEvents = Array.isArray(fin.adjustment_events) ? fin.adjustment_events : [];
  const { track } = classifyPrTrack(row);
  const isFin = track === "financial";

  const incByQi = new Map();
  for (const r of inc) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !incByQi.has(qi)) incByQi.set(qi, r);
  }
  const balByQi = new Map();
  for (const r of bal) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !balByQi.has(qi)) balByQi.set(qi, r);
  }
  const cfByQi = new Map();
  for (const r of cfs) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !cfByQi.has(qi)) cfByQi.set(qi, r);
  }

  const qi0 = inc.length ? quarterIndex(inc[0].fiscal_year, inc[0].fiscal_period) : 0;

  const getFieldNum = (obj, keys) => {
    if (!obj) return null;
    for (const k of keys) {
      if (isFiniteNum(obj[k])) return Number(obj[k]);
    }
    return null;
  };

  const getFlowStandalone = (map, qi, keys) => {
    const cur = map.get(qi);
    if (!cur) return null;
    const fp = String(cur.fiscal_period || "").toUpperCase();
    const ytdCur = getFieldNum(cur, keys);
    if (ytdCur === null) return null;
    if (fp === "Q1") return ytdCur;
    const prev = map.get(qi - 1);
    if (!prev || Number(prev.fiscal_year) !== Number(cur.fiscal_year)) return null;
    const ytdPrev = getFieldNum(prev, keys);
    if (ytdPrev === null) return null;
    return ytdCur - ytdPrev;
  };

  const sum4ByQi = (map, endQi, keys) => {
    if (!endQi) return null;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const qi = endQi - k;
      const r = map.get(qi);
      if (!r) return null;
      let v = null;
      // Prefer pre-split standalone field if first key starts with q_
      if (keys[0].startsWith("q_") && isFiniteNum(r[keys[0]])) {
        v = Number(r[keys[0]]);
      } else if (keys.length > 1) {
        v = getFlowStandalone(map, qi, keys.slice(1));
      } else {
        v = getFlowStandalone(map, qi, keys);
      }
      if (v === null) return null;
      s += v;
    }
    return s;
  };

  const pickParentEq = (b) => getFieldNum(b, ["parent_holder_equity_total", "total_hldr_eqy_exc_min_int", "holder_equity_total"]);

  // 5 rolling annual points (k = 0..4 => qi0, qi0-4, ..., qi0-16)
  const roeSeries = [];
  const pnpSeries = [];
  const revSeries = [];
  let lossIn5y = false;
  let validYears = 0;

  for (let k = 0; k < 5; k++) {
    const qEnd = qi0 - k * 4;
    if (qEnd <= 0) break;
    const pnp = sum4ByQi(incByQi, qEnd, ["q_parent_holder_net_profit", "parent_holder_net_profit"]);
    const rev = sum4ByQi(incByQi, qEnd, ["q_operating_income", "operating_income"]);
    const bEnd = balByQi.get(qEnd);
    const bBeg = balByQi.get(qEnd - 4);
    const eqEnd = pickParentEq(bEnd);
    const eqBeg = pickParentEq(bBeg);
    if (pnp !== null) pnpSeries.push(pnp);
    if (rev !== null) revSeries.push(rev);

    if (pnp !== null && eqEnd !== null) {
      validYears++;
      if (pnp <= 0 || eqEnd <= 0) lossIn5y = true;
      const avgEq = eqBeg !== null && eqBeg > 0 ? (eqEnd + eqBeg) / 2 : eqEnd;
      if (avgEq > 0) {
        roeSeries.push((pnp / avgEq) * 100);
      }
    }
  }

  const roeTtmExact = roeSeries.length > 0 ? roeSeries[0] : null;
  let roe5yMean = null;
  let roe5yStd = null;
  if (roeSeries.length >= 3) {
    roe5yMean = roeSeries.reduce((a, b) => a + b, 0) / roeSeries.length;
    const variance = roeSeries.reduce((a, b) => a + (b - roe5yMean) * (b - roe5yMean), 0) / roeSeries.length;
    roe5yStd = Math.sqrt(variance);
  }
  const historyLt5y = validYears < 5;

  // 2 consecutive years revenue decline > 10%
  let revDeclining2y = false;
  if (revSeries.length >= 3 && revSeries[1] > 0 && revSeries[2] > 0) {
    const g0 = (revSeries[0] - revSeries[1]) / revSeries[1];
    const g1 = (revSeries[1] - revSeries[2]) / revSeries[2];
    if (g0 < -0.10 && g1 < -0.10) revDeclining2y = true;
  }

  // Non-core profit ratio (core operating profit identity vs profit_total; or explicit deducted profit)
  const ttmPnp = pnpSeries.length > 0 ? pnpSeries[0] : null;
  const ttmDeducted = sum4ByQi(incByQi, qi0, ["q_deducted_net_profit", "deducted_parent_holder_net_profit", "non_recurring_profit"]);
  let nonCoreRatio = null;
  let coreScale = null;
  if (ttmDeducted !== null && ttmPnp !== null && ttmPnp > 0 && ttmDeducted >= 0) {
    nonCoreRatio = Math.max(0, (ttmPnp - ttmDeducted) / ttmPnp);
    coreScale = clamp(ttmDeducted / ttmPnp, 0.2, 1.0);
  } else {
    const ttmRev = sum4ByQi(incByQi, qi0, ["q_operating_income", "operating_income"]);
    const ttmOpExp = sum4ByQi(incByQi, qi0, ["operating_expenses"]);
    const ttmProfitTotal = sum4ByQi(incByQi, qi0, ["profit_total"]);
    if (ttmRev !== null && ttmOpExp !== null && ttmProfitTotal !== null && ttmProfitTotal > 0) {
      const ttmCoreOp = ttmRev - ttmOpExp;
      nonCoreRatio = Math.max(0, (ttmProfitTotal - ttmCoreOp) / ttmProfitTotal);
      coreScale = clamp(ttmCoreOp / ttmProfitTotal, 0.2, 1.0);
    }
  }

  // 3-year cumulative OCF / Net Profit & FCF / Cash Dividend coverage
  let ocfSum3y = 0;
  let npSum3y = 0;
  let fcfSum3y = 0;
  let divCashSum3y = 0;
  let ocf3yCount = 0;
  let fcf3yCount = 0;
  for (let k = 0; k < 3; k++) {
    const qEnd = qi0 - k * 4;
    if (qEnd <= 0) break;
    const ocf = sum4ByQi(cfByQi, qEnd, ["q_act_cash_flow_net", "act_cash_flow_net"]);
    const np = sum4ByQi(incByQi, qEnd, ["q_parent_holder_net_profit", "parent_holder_net_profit"]);
    if (ocf !== null && np !== null) {
      ocfSum3y += ocf;
      npSum3y += np;
      ocf3yCount++;
    }
    const capexRaw = sum4ByQi(cfByQi, qEnd, ["q_pay_fixed_assets_etc_cash", "pay_fixed_assets_etc_cash"]);
    const divCash = sum4ByQi(cfByQi, qEnd, ["pay_dividends_profits_interest_cash"]);
    if (ocf !== null && capexRaw !== null) {
      fcfSum3y += (ocf - Math.abs(capexRaw));
      if (divCash !== null) divCashSum3y += Math.max(0, divCash);
      fcf3yCount++;
    }
  }
  const ocfRatio3y = (!isFin && ocf3yCount >= 2 && npSum3y > 0) ? (ocfSum3y / npSum3y) : null;
  const fcfDivCov3y = (!isFin && fcf3yCount >= 2 && divCashSum3y > 1e6) ? (fcfSum3y / divCashSum3y) : null;

  // ROA (TTM %)
  const bal0 = balByQi.get(qi0);
  const bal4 = balByQi.get(qi0 - 4);
  const a0 = getFieldNum(bal0, ["assets_total"]);
  const a4 = getFieldNum(bal4, ["assets_total"]);
  const avgAssets = (a0 !== null && a0 > 0) ? (a4 !== null && a4 > 0 ? (a0 + a4) / 2 : a0) : null;
  const roaTtmPct = (avgAssets !== null && avgAssets > 0 && ttmPnp !== null) ? (ttmPnp / avgAssets) * 100 : null;

  // Interest coverage & interest-bearing debt ratio (non-financial)
  let intCov = null;
  let ibDebtRatioPct = null;
  let goodwillRatioPct = null;
  if (!isFin) {
    const ttmOpProf = sum4ByQi(incByQi, qi0, ["q_operating_profit", "operating_profit"]);
    const ttmIntExp = sum4ByQi(incByQi, qi0, ["interest_expenses"]);
    if (ttmOpProf !== null && ttmIntExp !== null && ttmIntExp > 1e5) {
      intCov = (ttmOpProf + ttmIntExp) / ttmIntExp;
    }
    const ibKeys = ["short_term_loan", "short_term_borrowing", "short_term_debt", "non_current_liab_due_1y", "long_term_loan", "bonds_payable", "lease_liab"];
    if (bal0 && a0 !== null && a0 > 0) {
      let hasAnyIb = false;
      let ibSum = 0;
      for (const key of ibKeys) {
        if (isFiniteNum(bal0[key])) {
          hasAnyIb = true;
          ibSum += Math.max(0, Number(bal0[key]));
        }
      }
      if (hasAnyIb) {
        ibDebtRatioPct = (ibSum / a0) * 100;
      }
      const gw = getFieldNum(bal0, ["goodwill"]);
      const eq0 = pickParentEq(bal0);
      if (gw !== null && gw > 0 && eq0 !== null && eq0 > 1e6) {
        goodwillRatioPct = (gw / eq0) * 100;
      }
    }
  }

  // 3-year annual cash payout ratio D_cash_3y & net cancellation buyback yield
  const refDate = String(row?.trade_date || inc[0]?.period_end || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const splitHelper = buildSplitMultiplierHelper(adjEvents);
  const totalShares = isFiniteNum(row?.total_shares) ? Number(row.total_shares) : null;
  const multNow = splitHelper.getMultAt(refDate) || 1;

  // Aggregate split-adjusted cash DPS per ex-date calendar year
  const dpsByYear = new Map();
  for (const e of adjEvents) {
    if (!e || !e.ex_date) continue;
    const exD = String(e.ex_date).slice(0, 10);
    if (exD > refDate) continue;
    const rawDps = Number(e.dividend_per_share);
    if (!(rawDps > 0)) continue;
    const multBefore = splitHelper.getMultBefore(exD) || 1;
    const adjDps = rawDps / (multNow / (multBefore || 1));
    if (adjDps > 0) {
      const yr = Number(exD.slice(0, 4));
      dpsByYear.set(yr, (dpsByYear.get(yr) || 0) + adjDps);
    }
  }

  // Match last 3 completed fiscal years (or ex-date years) against annual net profit
  const refYear = Number(refDate.slice(0, 4));
  const annualPnpByYr = new Map();
  for (const r of inc) {
    if (String(r.fiscal_period || "").toUpperCase() === "Q4" && isFiniteNum(r.parent_holder_net_profit)) {
      annualPnpByYr.set(Number(r.fiscal_year), Number(r.parent_holder_net_profit));
    }
  }

  const payoutList = [];
  let consecDivYears = 0;
  for (let yr = refYear; yr >= refYear - 2; yr--) {
    const dpsYr = dpsByYear.get(yr) || 0;
    if (dpsYr > 0) consecDivYears++;
    // Dividends paid in calendar year yr correspond to prior fiscal year (yr - 1) earnings
    const pnpPrev = annualPnpByYr.get(yr - 1) ?? annualPnpByYr.get(yr);
    if (totalShares !== null && totalShares > 0 && pnpPrev !== null && pnpPrev > 0) {
      const cashDivTotal = dpsYr * totalShares;
      payoutList.push(clamp(cashDivTotal / pnpPrev, 0, 2.5));
    }
  }
  const dCash3y = payoutList.length >= 2
    ? payoutList.reduce((a, b) => a + b, 0) / payoutList.length
    : null;

  let buybackYieldPct = 0;
  if (bundle?.shares) {
    const bbRes = computeNetBuybackFromShares(bundle.shares, refDate, splitHelper);
    if (bbRes && isFiniteNum(bbRes.buybackYieldPct) && bbRes.buybackYieldPct > 0) {
      buybackYieldPct = bbRes.buybackYieldPct;
    }
  }

  return {
    roe_ttm_exact: roeTtmExact,
    roe_5y_mean: roe5yMean,
    roe_5y_std: roe5yStd,
    loss_in_5y: lossIn5y,
    history_lt_5y: historyLt5y,
    rev_declining_2y: revDeclining2y,
    non_core_ratio: nonCoreRatio,
    core_scale: coreScale,
    ocf_ratio_3y: ocfRatio3y,
    fcf_div_cov_3y: fcfDivCov3y,
    roa_ttm_pct: roaTtmPct,
    int_cov: intCov,
    ib_debt_ratio_pct: ibDebtRatioPct,
    goodwill_ratio_pct: goodwillRatioPct,
    d_cash_3y: dCash3y,
    consec_div_years: consecDivYears,
    buyback_yield_pct: buybackYieldPct
  };
}

/**
 * Stage-2 PR-v2 bundle enrichment: fetch 24-quarter financials & share capital for top N candidates.
 * Simultaneously populates ENRICH_CACHE (slow variables) so both methods share cached bundle fetches.
 */
export async function enrichScreenerPrVars() {
  if (STATE.screener.prEnriching) return;
  const btn = document.getElementById("btn-scr-pr-enrich");
  const statusEl = document.getElementById("scr-pr-enrich-status");
  const nSel = Number(document.getElementById("f-pr-enrich-n")?.value || 60);

  const pool = STATE.screener.clientMode && STATE.screener.filteredAll.length
    ? STATE.screener.filteredAll
    : (STATE.screener.items || []);

  if (!pool.length) {
    if (statusEl) statusEl.textContent = "当前没有可核验的筛选标的，请先执行筛选。";
    return;
  }

  const targets = pool.slice(0, Math.min(nSel, pool.length));
  const pending = targets.filter(r => !PR_ENRICH_CACHE.has(r.thscode));
  if (!pending.length) {
    if (statusEl) statusEl.textContent = `前 ${targets.length} 只标的已完成 5 年三表核验（累计缓存 ${PR_ENRICH_CACHE.size} 只）。`;
    if (UNIVERSE_CACHE.rows) recomputeUniverseScores(UNIVERSE_CACHE.rows);
    runScreener(false);
    return;
  }

  STATE.screener.prEnriching = true;
  if (btn) btn.disabled = true;

  try {
    const chunks = [];
    for (let i = 0; i < pending.length; i += 10) {
      chunks.push(pending.slice(i, i + 10));
    }

    let done = 0;
    let cursor = 0;
    if (statusEl) statusEl.textContent = `正在批量拉取 5 年三表与股本变动核验 PR*：0 / ${pending.length}…`;

    const workers = Array.from({ length: Math.min(3, chunks.length) }, async () => {
      while (cursor < chunks.length) {
        const chunk = chunks[cursor++];
        const codes = chunk.map(r => r.thscode);
        const res = await fetchStockBundlesBatch(codes, { klineLimit: 1, finLimit: 24, sharesLimit: 200 });
        for (const r of chunk) {
          const b = res?.items?.[r.thscode];
          if (b) {
            PR_ENRICH_CACHE.set(r.thscode, extractBundlePrMetrics(b, r));
            if (!ENRICH_CACHE.has(r.thscode)) {
              ENRICH_CACHE.set(r.thscode, extractBundleSlowMetrics(b, isFinIndustry(r)));
            }
          }
          done++;
        }
        if (statusEl) statusEl.textContent = `正在批量拉取 5 年三表与股本变动核验 PR*：${done} / ${pending.length}…`;
      }
    });
    await Promise.all(workers);

    STATE.screener.prEnrichedCount = PR_ENRICH_CACHE.size;
    STATE.screener.enrichedCount = ENRICH_CACHE.size;
    const utilKr = Boolean(document.getElementById("f-pr-util-kr")?.checked);
    if (UNIVERSE_CACHE.rows) {
      recomputeUniverseScores(UNIVERSE_CACHE.rows);
    } else {
      for (const r of STATE.screener.items) {
        decorateRowSlowVars(r);
        decorateRowPrVars(r, { utilKr });
      }
    }
    if (statusEl) {
      statusEl.textContent = `已完成 ${targets.length} 只 PR-v2 核验（累计缓存 ${PR_ENRICH_CACHE.size} 只）· 5Y均ROE / σ / 3Y收现比 / 净注销回购 / K_Stab 已生效`;
    }
    runScreener(false);
  } catch (err) {
    if (statusEl) statusEl.textContent = `核验中断：${err?.message || "请求失败"}（已缓存 ${PR_ENRICH_CACHE.size} 只）`;
    showGlobalAlert(err);
  } finally {
    STATE.screener.prEnriching = false;
    if (btn) btn.disabled = false;
  }
}

export function openScreenerForIndustry(swL1Name, opts = {}) {
  const { preset = null, view = "pr", sortBy = "pr_star", sortDir = "asc" } = opts;
  if (preset) {
    applyScreenerPreset(preset);
  } else {
    clearScreenerInputs();
    document.querySelectorAll(".scr-preset").forEach(b => b.classList.remove("active"));
    setScreenerStrategyTab(view === "slow" ? "slow" : "pr");
    setActiveViewUi(view);
    const sortEl = document.getElementById("f-sort-by");
    const dirEl = document.getElementById("f-sort-dir");
    if (sortEl) sortEl.value = sortBy;
    if (dirEl) dirEl.value = sortDir;
  }
  const sel = document.getElementById("f-sw-l1");
  if (sel && swL1Name) {
    if (!Array.from(sel.options).some(o => o.value === swL1Name)) {
      const opt = document.createElement("option");
      opt.value = swL1Name;
      opt.textContent = swL1Name;
      sel.appendChild(opt);
    }
    sel.value = swL1Name;
  }
  runScreener(true);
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
    tbody.innerHTML = `<tr><td colspan="12" class="center flat" style="padding:24px;">正在筛选全市场预计算快照…</td></tr>`;
    const apiParams = { ...params };
    // Send clean query params: omit false booleans, "all" track, and 0 per_ind
    for (const bk of ["ex_shell30", "ex_st", "ex_bj", "pr_double5", "pr_util_kr", "pr_clean_only", "pr_min5y"]) {
      if (apiParams[bk]) apiParams[bk] = "true";
      else delete apiParams[bk];
    }
    if (!apiParams.per_ind || Number(apiParams.per_ind) <= 0) delete apiParams.per_ind;
    if (!apiParams.pr_track || apiParams.pr_track === "all") delete apiParams.pr_track;

    try {
      const data = await quantFetch("/api/screener", apiParams);
      const hasV2 = Boolean(data?.meta?.precomputed_v2);
      const needsV2 = Boolean(
        params.ex_shell30 || params.ex_st || params.ex_bj || params.per_ind > 0 ||
        params.min_bm !== undefined || params.min_ep !== undefined || params.min_ocfa !== undefined ||
        params.max_acc !== undefined || params.min_slow_score !== undefined ||
        (params.pr_track && params.pr_track !== "all") || params.pr_double5 || params.pr_util_kr ||
        params.pr_clean_only || params.pr_min5y || params.max_pr_star !== undefined ||
        params.max_pr_base !== undefined || params.min_broad_div !== undefined || params.max_pr_n !== undefined ||
        params.min_net_sh_yield_5y !== undefined || params.min_div_to_fin_ann !== undefined ||
        CLIENT_ONLY_SORT_KEYS.has(params.sort_by)
      );
      if (!hasV2 && needsV2) {
        BACKEND_PRECOMPUTED_V2 = false;
        return runScreener(resetOffset);
      }
      if (data?.meta) {
        UNIVERSE_CACHE.mcapCut30 = data.meta.mcap_cut30 ?? UNIVERSE_CACHE.mcapCut30;
        STATE.screener.mcapCut30 = data.meta.mcap_cut30 ?? STATE.screener.mcapCut30;
        if (data.meta.universe_count) STATE.screener.universeCount = data.meta.universe_count;
        if (Array.isArray(data.meta.industries) && data.meta.industries.length) {
          UNIVERSE_CACHE.industries = data.meta.industries;
          populateIndustrySelect(data.meta.industries);
        }
        updateShellCutoffBadge();
        if (hasV2) {
          const slowSt = document.getElementById("scr-enrich-status");
          if (slowSt && !STATE.screener.enriching) {
            slowSt.textContent = `后端全市场预计算直出（${fmtInt(data.meta.universe_count)} 只 · ${data.meta.col_count || 100} 列），筛选/排序毫秒级响应`;
          }
          const prSt = document.getElementById("scr-pr-enrich-status");
          if (prSt && !STATE.screener.prEnriching) {
            prSt.textContent = `后端全市场预计算直出（${fmtInt(data.meta.universe_count)} 只 · ${data.meta.col_count || 100} 列），5Y均ROE / σ / 3Y收现比 / 净注销回购已全量就绪`;
          }
        }
      }
      clearGlobalAlert();
      const utilKr = Boolean(params.pr_util_kr);
      const rows = (Array.isArray(data.items) ? data.items : []).map(r => {
        const row = { ...r };
        const origSlowScore = isFiniteNum(row.slow_score) ? Number(row.slow_score) : null;
        const origSlowFactors = isFiniteNum(row.slow_factors) ? Number(row.slow_factors) : null;
        decorateRowSlowVars(row);
        decorateRowPrVars(row, { utilKr });
        if (origSlowScore !== null) row.slow_score = origSlowScore;
        if (origSlowFactors !== null) row._slowFactors = origSlowFactors;
        return row;
      });
      STATE.screener.total = Number(data.total || 0);
      STATE.screener.items = rows;
      STATE.screener.filteredAll = [];
      STATE.screenerLoaded = true;
      renderScreenerTable();
    } catch (err) {
      if (BACKEND_PRECOMPUTED_V2 && err?.status === 400 && /Unsupported sort_by/i.test(String(err?.message || ""))) {
        BACKEND_PRECOMPUTED_V2 = false;
        return runScreener(resetOffset);
      }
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
    // Refresh utility K_r dynamically if user toggled the checkbox
    const wantUtilKr = Boolean(params.pr_util_kr);
    for (const r of universe) {
      if (r._prIsUtility && ((wantUtilKr && r._prKR !== 0.9) || (!wantUtilKr && r._prKR !== 1.0))) {
        decorateRowPrVars(r, { utilKr: wantUtilKr });
      }
    }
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
