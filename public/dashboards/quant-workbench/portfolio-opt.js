import { esc, fmtNum, fmtPct, clamp, downloadCsv } from "./utils.js";
import { STATE, lsGetJson, lsSetJson, saveWatchlist } from "./state.js";
import { quantFetch, showGlobalAlert, clearGlobalAlert } from "./api.js";

const LS_PF_WEIGHTS_KEY = "quant_workbench_pf_weights_v1";
const RF_ANNUAL = 0.02; // 2.0% risk-free rate for Sharpe ratio

const WINDOW_LIMIT_MAP = {
  "250d": 320,
  "750d": 840,
  "1250d": 1360,
  "2500d": 2650,
  "all": 6000
};

const STRATEGY_LABELS = {
  max_sharpe: "最大夏普",
  min_vol: "最小波动",
  erc: "风险平价 ERC",
  max_div: "最大分散度",
  equal: "自选等权",
  custom: "自定义权重"
};

let _lastComputed = null;
let _pfStage1Cache = { key: "", benchRef: null, val: null };
let _pfStage2Cache = { s1Ref: null, cap: "", val: null };
let _pfStage3Cache = { s2Ref: null, rebalance: "", val: null };
let _handlers = {
  onOpenStock: null,
  onWatchlistChanged: null
};

export function setPortfolioHandlers(handlers = {}) {
  _handlers = { ..._handlers, ...handlers };
}

export function initPersistedPortfolioWeights() {
  const saved = lsGetJson(LS_PF_WEIGHTS_KEY);
  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    STATE.portfolio.customWeights = { ...saved };
  }
}

function saveCustomWeights() {
  lsSetJson(LS_PF_WEIGHTS_KEY, STATE.portfolio.customWeights);
}

// ==================== Math & Optimizers ====================

function projBoxSimplex(v, hi, outBuf = null) {
  const n = v.length;
  const effHi = Math.max(hi, 1 / n + 1e-6);
  let loT = v[0];
  let hiT = v[0];
  for (let i = 1; i < n; i++) {
    if (v[i] < loT) loT = v[i];
    if (v[i] > hiT) hiT = v[i];
  }
  loT -= effHi;
  for (let it = 0; it < 28; it++) {
    const mid = 0.5 * (loT + hiT);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let x = v[i] - mid;
      if (x > effHi) x = effHi;
      else if (x < 0) x = 0;
      sum += x;
    }
    if (Math.abs(sum - 1) < 1e-7) {
      loT = hiT = mid;
      break;
    }
    if (sum > 1) loT = mid;
    else hiT = mid;
  }
  const tau = 0.5 * (loT + hiT);
  const out = outBuf || new Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    let val = v[i] - tau;
    if (val > effHi) val = effHi;
    else if (val < 0) val = 0;
    out[i] = val;
    sum += val;
  }
  if (sum > 0) {
    const inv = 1 / sum;
    for (let i = 0; i < n; i++) out[i] *= inv;
  }
  return out;
}

function portVar(cov, w) {
  let v = 0;
  for (let i = 0; i < w.length; i++) {
    const wi = w[i];
    const row = cov[i];
    for (let j = 0; j < w.length; j++) v += wi * w[j] * row[j];
  }
  return Math.max(v, 1e-14);
}

function portRet(mu, w) {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += w[i] * mu[i];
  return s;
}

function solveMinVol(cov, wCap) {
  const n = cov.length;
  if (n <= 1) return [1];
  const hi = Math.max(Number(wCap) || 0.35, 1 / n + 1e-6);
  let w = new Array(n).fill(1 / n);
  let tr = 0;
  for (let i = 0; i < n; i++) tr += cov[i][i];
  const step = tr > 1e-12 ? 0.45 / tr : 1;
  for (let it = 0; it < 260; it++) {
    const g = new Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += cov[i][j] * w[j];
      g[i] = 2 * s;
    }
    const next = projBoxSimplex(w.map((wi, i) => wi - step * g[i]), hi);
    let diff = 0;
    for (let i = 0; i < n; i++) diff += Math.abs(next[i] - w[i]);
    w = next;
    if (diff < 1e-9) break;
  }
  return w;
}

function solveErc(cov, wCap) {
  const n = cov.length;
  if (n <= 1) return [1];
  const hi = Math.max(Number(wCap) || 0.35, 1 / n + 1e-6);
  let w = new Array(n);
  let sumIv = 0;
  for (let i = 0; i < n; i++) {
    const iv = 1 / Math.sqrt(Math.max(cov[i][i], 1e-12));
    w[i] = iv;
    sumIv += iv;
  }
  for (let i = 0; i < n; i++) w[i] /= sumIv;

  const target = 1 / n;
  for (let it = 0; it < 180; it++) {
    let maxChg = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(cov[i][i], 1e-12);
      let b = 0;
      for (let j = 0; j < n; j++) if (j !== i) b += cov[i][j] * w[j];
      const disc = b * b + 4 * a * target;
      const xNew = Math.max(1e-8, (-b + Math.sqrt(Math.max(disc, 0))) / (2 * a));
      maxChg = Math.max(maxChg, Math.abs(xNew - w[i]));
      w[i] = xNew;
    }
    if (maxChg < 1e-9) break;
  }
  const s = w.reduce((acc, x) => acc + x, 0) || 1;
  w = w.map(x => x / s);
  return hi < 0.999 ? projBoxSimplex(w, hi) : w;
}

function solveMaxDiv(cov, wCap) {
  const n = cov.length;
  if (n <= 1) return [1];
  const hi = Math.max(Number(wCap) || 0.35, 1 / n + 1e-6);
  const sig = Array.from({ length: n }, (_, i) => Math.sqrt(Math.max(cov[i][i], 1e-12)));
  const corr = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => cov[i][j] / (sig[i] * sig[j]))
  );
  const z = solveMinVol(corr, 1.0);
  const raw = z.map((zi, i) => zi / sig[i]);
  const s = raw.reduce((acc, x) => acc + x, 0) || 1;
  const w = raw.map(x => x / s);
  return hi < 0.999 ? projBoxSimplex(w, hi) : w;
}

function solveMaxSharpe(muAnn, covAnn, wCap) {
  const n = covAnn.length;
  if (n <= 1) return [1];
  const hi = Math.max(Number(wCap) || 0.35, 1 / n + 1e-6);

  const sharpeOf = (w) => {
    const r = portRet(muAnn, w);
    const sig = Math.sqrt(portVar(covAnn, w));
    return (r - RF_ANNUAL) / sig;
  };

  function ascendFrom(w0) {
    let w = projBoxSimplex(w0, hi);
    let curS = sharpeOf(w);
    for (let it = 0; it < 200; it++) {
      const r = portRet(muAnn, w);
      const v = portVar(covAnn, w);
      const sig = Math.sqrt(v);
      const excess = r - RF_ANNUAL;
      const g = new Array(n);
      for (let i = 0; i < n; i++) {
        let cw = 0;
        for (let j = 0; j < n; j++) cw += covAnn[i][j] * w[j];
        g[i] = (muAnn[i] * sig - excess * (cw / sig)) / v;
      }
      // Backtracking line search
      let step = 0.5;
      let improved = false;
      for (let ls = 0; ls < 14; ls++) {
        const cand = projBoxSimplex(w.map((wi, i) => wi + step * g[i]), hi);
        const sCand = sharpeOf(cand);
        if (sCand > curS + 1e-10) {
          w = cand;
          curS = sCand;
          improved = true;
          break;
        }
        step *= 0.45;
      }
      if (!improved) break;
    }
    return { w, s: curS };
  }

  // Multi-start: equal, min-vol, ERC, and greedy top-return feasible corner
  const corner = new Array(n).fill(0);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => muAnn[b] - muAnn[a]);
  let rem = 1.0;
  for (const idx of order) {
    const alloc = Math.min(hi, rem);
    corner[idx] = alloc;
    rem = Math.max(0, rem - alloc);
  }
  const starts = [
    new Array(n).fill(1 / n),
    solveMinVol(covAnn, hi),
    solveErc(covAnn, hi),
    corner
  ];

  let best = null;
  for (const st of starts) {
    const res = ascendFrom(st);
    if (!best || res.s > best.s) best = res;
  }
  return best ? best.w : new Array(n).fill(1 / n);
}

// ==================== Rebalanced Backtest & Drawdown Details ====================

function simulatePortfolio(dates, retMatrix, weights, rebalMode) {
  const n = weights.length;
  const T = dates.length;
  const nav = new Array(T);
  const dailyRets = new Array(T).fill(0);
  nav[0] = 100.0;

  let vals = weights.map(w => 100.0 * w);
  for (let t = 1; t < T; t++) {
    // Rebalance at start of new month / quarter / half-year before applying day t return
    if (rebalMode !== "buy_hold" && isPfRebalDate(dates[t - 1] || "", dates[t] || "", rebalMode)) {
      const curTotal = nav[t - 1];
      vals = weights.map(w => curTotal * w);
    }

    let total = 0;
    for (let i = 0; i < n; i++) {
      const r = retMatrix[i][t];
      vals[i] *= Math.max(1 + (Number.isFinite(r) ? r : 0), 1e-6);
      total += vals[i];
    }
    nav[t] = total;
    dailyRets[t] = nav[t - 1] > 0 ? (total / nav[t - 1] - 1) : 0;
  }

  return computeSeriesDiagnostics(dates, nav, dailyRets.slice(1));
}

function computeSeriesDiagnostics(dates, nav, obsRets) {
  const nObs = obsRets.length;
  if (nObs < 2 || !nav.length) {
    return {
      nav, ddSeries: nav.map(() => 0),
      periodRet: 0, annRet: 0, annVol: 0, maxDd: 0,
      sharpe: 0, calmar: 0,
      ddPeakDate: "", ddTroughDate: "", ddRecoverDays: null
    };
  }
  const totalRet = nav[nav.length - 1] / nav[0] - 1;
  const years = nObs / 252;
  const annRet = years > 0.12 && 1 + totalRet > 0 ? ((1 + totalRet) ** (1 / years) - 1) * 100 : totalRet * 100;
  const mean = obsRets.reduce((s, x) => s + x, 0) / nObs;
  const variance = obsRets.reduce((s, x) => s + (x - mean) ** 2, 0) / (nObs - 1);
  const annVol = Math.sqrt(Math.max(variance, 0) * 252) * 100;
  const sharpe = annVol > 1e-6 ? (annRet - RF_ANNUAL * 100) / annVol : 0;

  let peak = nav[0];
  let peakIdx = 0;
  let maxDd = 0;
  let maxPeakIdx = 0;
  let maxTroughIdx = 0;
  const ddSeries = new Array(nav.length);
  for (let i = 0; i < nav.length; i++) {
    if (nav[i] > peak) {
      peak = nav[i];
      peakIdx = i;
    }
    const dd = peak > 0 ? (nav[i] / peak - 1) * 100 : 0;
    ddSeries[i] = dd;
    if (dd < maxDd) {
      maxDd = dd;
      maxPeakIdx = peakIdx;
      maxTroughIdx = i;
    }
  }
  let recoverDays = null;
  const targetPeak = nav[maxPeakIdx];
  for (let i = maxTroughIdx + 1; i < nav.length; i++) {
    if (nav[i] >= targetPeak) {
      recoverDays = i - maxTroughIdx;
      break;
    }
  }
  const calmar = Math.abs(maxDd) > 0.1 ? annRet / Math.abs(maxDd) : 0;

  return {
    nav,
    ddSeries,
    periodRet: totalRet * 100,
    annRet,
    annVol,
    maxDd,
    sharpe,
    calmar,
    ddPeakDate: dates[maxPeakIdx] || "",
    ddTroughDate: dates[maxTroughIdx] || "",
    ddRecoverDays: recoverDays
  };
}

// ==================== Data Fetching (Controlled Batch + Cache) ====================

async function fetchStockBundle(code, minBars) {
  const cache = STATE.portfolio.cache;
  const existing = cache[code];
  if (existing && existing.items.length >= minBars * 0.92 && existing.metaLoaded) {
    return existing;
  }
  const [kl, peer] = await Promise.all([
    quantFetch(`/api/stocks/${encodeURIComponent(code)}/kline`, { adjust: "backward", limit: minBars }),
    quantFetch(`/api/stocks/${encodeURIComponent(code)}/peers`, { level: "l1", limit: 1 }).catch(() => null)
  ]);
  const entry = {
    code,
    name: kl?.symbol?.name || STATE.watchlist.find(x => x.code === code)?.name || code,
    sw1: peer?.target?.sw_l1_name || "未分类",
    sw2: peer?.target?.sw_l2_name || "",
    totalMcap: peer?.target?.total_market_cap ?? null,
    items: Array.isArray(kl?.items) ? kl.items : [],
    metaLoaded: true
  };
  cache[code] = entry;
  return entry;
}

export async function loadPortfolioData(forceFresh = false) {
  const st = STATE.portfolio;
  if (st.loading && !forceFresh) return;

  const wl = STATE.watchlist || [];
  renderPortfolioWatchlistBar();
  if (!wl.length) {
    const status = document.getElementById("pf-status-banner");
    if (status) status.textContent = "自选股池为空，请在上方搜索并添加至少 2 只股票开始组合测算。";
    return;
  }

  st.loading = true;
  const statusEl = document.getElementById("pf-status-banner");
  const minBars = WINDOW_LIMIT_MAP[st.window] || 840;
  const activeCodes = wl.map(x => x.code).filter(c => !st.excludedCodes.includes(c));
  const toFetch = activeCodes.length ? activeCodes : wl.map(x => x.code);

  if (forceFresh) {
    for (const c of toFetch) delete st.cache[c];
    st.benchData = null;
  }

  // Reuse ALL_A benchmark from Tab 5 Industry Correlation if same window & daily
  if (
    !st.benchData ||
    st.benchData.window !== st.window ||
    !st.benchData.benchmark?.nav?.length
  ) {
    const ind = STATE.industry.data;
    if (
      !forceFresh &&
      ind &&
      ind.meta?.window === st.window &&
      ind.meta?.freq === "daily" &&
      Array.isArray(ind.dates) &&
      ind.benchmark
    ) {
      if (!Array.isArray(ind.benchmark.nav) && Array.isArray(ind.benchmark.returns)) {
        const rets = ind.benchmark.returns;
        const nav = new Array(rets.length);
        let cur = 100.0;
        for (let i = 0; i < rets.length; i++) {
          if (i > 0 && Number.isFinite(rets[i])) cur *= (1.0 + rets[i]);
          nav[i] = Math.round(cur * 10000) / 10000;
        }
        ind.benchmark.nav = nav;
      }
      if (Array.isArray(ind.benchmark.nav) && ind.benchmark.nav.length) {
        st.benchData = {
          window: st.window,
          dates: ind.dates,
          benchmark: ind.benchmark
        };
      }
    }
  }

  const missingCodes = toFetch.filter((code) => {
    const existing = st.cache[code];
    return !(existing && existing.items.length >= minBars * 0.92 && existing.metaLoaded);
  });
  const needBench = !(st.benchData && st.benchData.window === st.window && st.benchData.benchmark?.nav?.length);

  if (!missingCodes.length && !needBench) {
    st.loaded = true;
    st.loadedKey = `${st.window}|${toFetch.join(",")}`;
    if (statusEl) statusEl.classList.add("hidden");
    st.loading = false;
    renderPortfolioAll();
    return;
  }

  if (statusEl) {
    statusEl.classList.remove("hidden");
    statusEl.textContent = `正在批量加载 ${missingCodes.length || toFetch.length} 只自选股全收益日线与全A基准…`;
  }

  try {
    // Fast path: 1 single batch HTTP request for all uncached stocks + ALL_A benchmark
    let batchOk = false;
    try {
      const reqCodes = missingCodes.length ? missingCodes : toFetch.slice(0, 1);
      const res = await quantFetch(
        "/api/portfolio/series",
        {
          codes: reqCodes.join(","),
          window: st.window,
          limit: minBars,
          include_benchmark: needBench ? 1 : 0
        },
        forceFresh ? { fresh: true } : undefined
      );
      if (res && res.stocks) {
        for (const c of missingCodes) {
          const item = res.stocks[c];
          if (!item) continue;
          const rows = Array.isArray(item.rows) ? item.rows : [];
          st.cache[c] = {
            code: c,
            name: item.name || STATE.watchlist.find(x => x.code === c)?.name || c,
            sw1: item.sw1 || "未分类",
            sw2: item.sw2 || "",
            totalMcap: item.totalMcap ?? null,
            items: rows.map(r => ({ date: r[0], close: r[1] })),
            metaLoaded: true
          };
        }
        if (needBench && res.benchmark && Array.isArray(res.benchmark.dates)) {
          st.benchData = {
            window: st.window,
            dates: res.benchmark.dates,
            benchmark: { code: "ALL_A", name: "全A流通市值加权", nav: res.benchmark.nav || [] }
          };
        }
        batchOk = true;
      }
    } catch (batchErr) {
      console.warn("[portfolio] /api/portfolio/series fallback:", batchErr?.message);
    }

    // Legacy fallback if batch endpoint not yet available
    if (!batchOk) {
      const benchPromise = needBench
        ? quantFetch(
            "/api/industries/indices",
            { window: st.window, freq: "daily", weighting: "mcap" },
            forceFresh ? { fresh: true } : undefined
          )
        : Promise.resolve(null);

      let doneCount = 0;
      const batchSize = 4;
      for (let i = 0; i < missingCodes.length; i += batchSize) {
        const slice = missingCodes.slice(i, i + batchSize);
        await Promise.all(slice.map(async c => {
          try {
            await fetchStockBundle(c, minBars);
          } catch (err) {
            console.warn(`[portfolio] failed to load ${c}:`, err);
          } finally {
            doneCount++;
            if (statusEl) {
              statusEl.textContent = `正在加载自选股全收益日线 (${doneCount}/${missingCodes.length})…`;
            }
          }
        }));
      }
      const indData = await benchPromise;
      if (indData) {
        st.benchData = {
          window: st.window,
          dates: indData?.dates || [],
          benchmark: indData?.benchmark || null
        };
      }
    }

    clearGlobalAlert();
    st.loaded = true;
    st.loadedKey = `${st.window}|${toFetch.join(",")}`;
    if (statusEl) statusEl.classList.add("hidden");
    renderPortfolioAll();
  } catch (err) {
    showGlobalAlert(err);
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.textContent = `自选股组合数据加载失败：${err?.message || "请重试"}`;
    }
  } finally {
    st.loading = false;
  }
}

// ==================== Core Computation ====================

function isPfRebalDate(prevD, curD, rebalMode) {
  if (!prevD || !curD) return false;
  if (rebalMode === "monthly") return curD.slice(0, 7) !== prevD.slice(0, 7);
  if (rebalMode === "semiannual") {
    const ph = Number(prevD.slice(5, 7)) <= 6 ? 0 : 1;
    const ch = Number(curD.slice(5, 7)) <= 6 ? 0 : 1;
    return prevD.slice(0, 4) !== curD.slice(0, 4) || ph !== ch;
  }
  const pq = Math.floor((Number(prevD.slice(5, 7)) - 1) / 3);
  const cq = Math.floor((Number(curD.slice(5, 7)) - 1) / 3);
  return prevD.slice(0, 4) !== curD.slice(0, 4) || pq !== cq;
}

function computePfWindowStats(retMatrix, startT, endT) {
  const n = retMatrix.length;
  const len = endT - startT;
  const muDaily = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const row = retMatrix[i];
    for (let t = startT; t < endT; t++) s += row[t];
    muDaily[i] = len > 0 ? s / len : 0;
  }
  const covAnn = Array.from({ length: n }, () => new Float64Array(n));
  const denom = Math.max(1, len - 1);
  for (let i = 0; i < n; i++) {
    const ri = retMatrix[i];
    const mi = muDaily[i];
    for (let j = i; j < n; j++) {
      const rj = retMatrix[j];
      const mj = muDaily[j];
      let s = 0;
      for (let t = startT; t < endT; t++) s += (ri[t] - mi) * (rj[t] - mj);
      const c = (s / denom) * 252;
      covAnn[i][j] = covAnn[j][i] = c;
    }
  }
  const muAnn = Array.from({ length: n }, (_, i) => muDaily[i] * 252);
  return { muAnn, covAnn };
}

function solvePfByKey(key, muAnn, covAnn, cap) {
  const n = covAnn.length;
  if (key === "max_sharpe") return solveMaxSharpe(muAnn, covAnn, cap);
  if (key === "min_vol") return solveMinVol(covAnn, cap);
  if (key === "erc") return solveErc(covAnn, cap);
  if (key === "max_div") return solveMaxDiv(covAnn, cap);
  return new Array(n).fill(1 / n);
}

function simulateDynamicPortfolio(dates, retMatrix, key, cap, rebalMode, effLookback, fixedW = null) {
  const n = retMatrix.length;
  const T = dates.length;
  const oosDates = dates.slice(effLookback);
  const oosLen = oosDates.length;
  const nav = new Array(oosLen);
  const dailyRets = new Array(Math.max(0, oosLen - 1)).fill(0);
  nav[0] = 100.0;

  let curTotal = 100.0;
  let vals = new Array(n).fill(100.0 / n);
  let curW = new Array(n).fill(1 / n);
  let totalTurnover = 0;
  const rebalHistory = [];
  const effRebal = rebalMode === "buy_hold" ? "quarterly" : rebalMode;

  for (let t = effLookback; t < T; t++) {
    const oosIdx = t - effLookback;
    const isInitial = oosIdx === 0;
    const isRebal = isInitial || isPfRebalDate(dates[t - 1], dates[t], effRebal);

    if (isRebal) {
      const prevW = isInitial ? null : vals.map(v => (curTotal > 0 ? v / curTotal : 0));
      let nextW;
      if (fixedW) {
        nextW = fixedW.slice();
      } else {
        const { muAnn, covAnn } = computePfWindowStats(retMatrix, t - effLookback + 1, t + 1);
        nextW = solvePfByKey(key, muAnn, covAnn, cap);
      }
      let to = 0;
      if (prevW) {
        let l1 = 0;
        for (let i = 0; i < n; i++) l1 += Math.abs(nextW[i] - prevW[i]);
        to = 0.5 * l1;
        totalTurnover += to;
      }
      curW = nextW;
      vals = curW.map(w => curTotal * w);
      rebalHistory.push({ date: dates[t], w: curW.slice(), turnoverPct: to * 100 });
    }

    if (t + 1 < T) {
      let nextTotal = 0;
      for (let i = 0; i < n; i++) {
        const r = retMatrix[i][t + 1];
        vals[i] *= Math.max(1 + (Number.isFinite(r) ? r : 0), 1e-6);
        nextTotal += vals[i];
      }
      dailyRets[oosIdx] = curTotal > 0 ? (nextTotal / curTotal - 1) : 0;
      curTotal = nextTotal;
      nav[oosIdx + 1] = curTotal;
    }
  }

  const diag = computeSeriesDiagnostics(oosDates, nav, dailyRets);
  const { covAnn: latestCov } = computePfWindowStats(retMatrix, Math.max(1, T - effLookback), T);
  const pV = portVar(latestCov, curW);
  let wSig = 0;
  for (let i = 0; i < n; i++) wSig += curW[i] * Math.sqrt(Math.max(latestCov[i][i], 1e-12));
  const dr = wSig / Math.sqrt(pV);
  const effN = 1 / (curW.reduce((s, x) => s + x * x, 0) || 1);
  const riskContrib = curW.map((wi, i) => {
    let cw = 0;
    for (let j = 0; j < n; j++) cw += latestCov[i][j] * curW[j];
    return (wi * cw / pV) * 100;
  });
  const years = dailyRets.length / 252;
  const annTurnoverPct = years > 0.15 ? (totalTurnover / years) * 100 : totalTurnover * 100;

  return {
    key,
    label: STRATEGY_LABELS[key],
    w: curW,
    diag,
    dr,
    effN,
    riskContrib,
    isDynamic: true,
    rebalHistory,
    rebalCount: rebalHistory.length,
    annTurnoverPct
  };
}

function buildStrategyResult(key, w, commonDates, retMatrix, covAnn, rebalance) {
  const n = w.length;
  const diag = simulatePortfolio(commonDates, retMatrix, w, rebalance);
  const pV = portVar(covAnn, w);
  let wSig = 0;
  for (let i = 0; i < n; i++) wSig += w[i] * Math.sqrt(Math.max(covAnn[i][i], 1e-12));
  const dr = wSig / Math.sqrt(pV);
  const effN = 1 / (w.reduce((s, x) => s + x * x, 0) || 1);
  const riskContrib = w.map((wi, i) => {
    let cw = 0;
    for (let j = 0; j < n; j++) cw += covAnn[i][j] * w[j];
    return (wi * cw / pV) * 100;
  });
  return { key, label: STRATEGY_LABELS[key], w, diag, dr, effN, riskContrib };
}

function computePortfolioAnalysis() {
  const st = STATE.portfolio;
  const wl = STATE.watchlist || [];
  const activeList = wl
    .filter(x => !st.excludedCodes.includes(x.code))
    .map(x => st.cache[x.code])
    .filter(b => b && b.items && b.items.length >= 20);

  if (activeList.length < 2 || !st.benchData?.benchmark) {
    _lastComputed = null;
    return null;
  }

  const n = activeList.length;

  // Stage 1 cache: date alignment + return/cov/corr matrices + per-stock & benchmark stats
  const s1Key = `${st.window}|${activeList.map(b => `${b.code}:${b.items.length}`).join(",")}`;
  let s1;
  if (_pfStage1Cache.key === s1Key && _pfStage1Cache.benchRef === st.benchData && _pfStage1Cache.val) {
    s1 = _pfStage1Cache.val;
  } else {
    const bDates = st.benchData.dates || [];
    const bNavRaw = st.benchData.benchmark.nav || [];
    const benchMap = new Map();
    for (let i = 0; i < bDates.length; i++) {
      if (Number.isFinite(bNavRaw[i]) && bNavRaw[i] > 0) benchMap.set(bDates[i], bNavRaw[i]);
    }

    const stockMaps = activeList.map(b => {
      const m = new Map();
      for (const it of b.items) {
        if (it.date && Number.isFinite(it.close) && it.close > 0) m.set(it.date, it.close);
      }
      return m;
    });

    const commonDates = [];
    for (const d of bDates) {
      if (!benchMap.has(d)) continue;
      let allHave = true;
      for (let i = 0; i < stockMaps.length; i++) {
        if (!stockMaps[i].has(d)) { allHave = false; break; }
      }
      if (allHave) commonDates.push(d);
    }

    if (commonDates.length < 15) {
      _lastComputed = null;
      return null;
    }

    const T = commonDates.length;
    const retMatrix = Array.from({ length: n }, () => new Float64Array(T));
    const benchNav = new Array(T);
    const benchRets = new Array(T - 1);
    const b0 = benchMap.get(commonDates[0]);
    benchNav[0] = 100.0;

    for (let t = 1; t < T; t++) {
      const dPrev = commonDates[t - 1];
      const dCur = commonDates[t];
      const bp = benchMap.get(dPrev);
      const bc = benchMap.get(dCur);
      benchNav[t] = (bc / b0) * 100.0;
      benchRets[t - 1] = bp > 0 ? (bc / bp - 1) : 0;

      for (let i = 0; i < n; i++) {
        const p0 = stockMaps[i].get(dPrev);
        const p1 = stockMaps[i].get(dCur);
        retMatrix[i][t] = p0 > 0 ? (p1 / p0 - 1) : 0;
      }
    }

    const M = T - 1;
    const muDaily = new Float64Array(n);
    const stockStats = [];
    for (let i = 0; i < n; i++) {
      let s = 0;
      const obs = new Array(M);
      const navS = new Array(T);
      const pStart = stockMaps[i].get(commonDates[0]);
      navS[0] = 100.0;
      for (let t = 1; t < T; t++) {
        const r = retMatrix[i][t];
        obs[t - 1] = r;
        s += r;
        navS[t] = (stockMaps[i].get(commonDates[t]) / pStart) * 100.0;
      }
      muDaily[i] = s / M;
      stockStats.push(computeSeriesDiagnostics(commonDates, navS, obs));
    }

    const covDaily = Array.from({ length: n }, () => new Float64Array(n));
    const covAnn = Array.from({ length: n }, () => new Float64Array(n));
    const corrMat = Array.from({ length: n }, () => new Float64Array(n));
    const denom = Math.max(1, M - 1);
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        let s = 0;
        for (let t = 1; t < T; t++) {
          s += (retMatrix[i][t] - muDaily[i]) * (retMatrix[j][t] - muDaily[j]);
        }
        const c = s / denom;
        covDaily[i][j] = covDaily[j][i] = c;
        covAnn[i][j] = covAnn[j][i] = c * 252;
      }
    }
    for (let i = 0; i < n; i++) {
      corrMat[i][i] = 1;
      const si = Math.sqrt(Math.max(covDaily[i][i], 1e-16));
      for (let j = i + 1; j < n; j++) {
        const sj = Math.sqrt(Math.max(covDaily[j][j], 1e-16));
        const r = clamp(covDaily[i][j] / (si * sj), -1, 1);
        corrMat[i][j] = corrMat[j][i] = r;
      }
    }

    const muAnn = Array.from({ length: n }, (_, i) => muDaily[i] * 252);
    const benchDiag = computeSeriesDiagnostics(commonDates, benchNav, benchRets);

    let pairSum = 0, pairCnt = 0;
    const avgCorrPerStock = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        s += corrMat[i][j];
        if (j > i) { pairSum += corrMat[i][j]; pairCnt++; }
      }
      avgCorrPerStock[i] = n > 1 ? s / (n - 1) : 0;
    }
    const meanCorr = pairCnt ? pairSum / pairCnt : 0;

    let shortestStock = null;
    if (commonDates.length < bDates.length * 0.85) {
      let minLen = Infinity;
      for (let i = 0; i < activeList.length; i++) {
        const firstD = activeList[i].items[0]?.date || "";
        if (firstD > bDates[0] && activeList[i].items.length < minLen) {
          minLen = activeList[i].items.length;
          shortestStock = { name: activeList[i].name, code: activeList[i].code, start: firstD };
        }
      }
    }

    s1 = {
      commonDates,
      retMatrix,
      benchNav,
      benchRets,
      stockStats,
      covAnn,
      corrMat,
      muAnn,
      benchDiag,
      avgCorrPerStock,
      meanCorr,
      shortestStock
    };
    _pfStage1Cache = { key: s1Key, benchRef: st.benchData, val: s1 };
    _pfStage2Cache = { s1Ref: null, cap: "", val: null };
    _pfStage3Cache = { s2Ref: null, rebalance: "", val: null };
  }

  const capStr = String(Number(st.weightCap) || 0.35);
  const cap = Number(capStr);
  const isDynamicMode = st.optMode === "dynamic" && s1.commonDates.length >= 60;
  const effLookback = isDynamicMode
    ? Math.min(Number(st.lookback) || 250, Math.max(30, Math.floor(s1.commonDates.length * 0.38)))
    : 0;

  // Stage 2 cache: solved static weights (only depends on Stage 1 + weightCap)
  let s2;
  if (_pfStage2Cache.s1Ref === s1 && _pfStage2Cache.cap === capStr && _pfStage2Cache.val) {
    s2 = _pfStage2Cache.val;
  } else {
    s2 = {
      max_sharpe: solveMaxSharpe(s1.muAnn, s1.covAnn, cap),
      min_vol: solveMinVol(s1.covAnn, cap),
      erc: solveErc(s1.covAnn, cap),
      max_div: solveMaxDiv(s1.covAnn, cap),
      equal: new Array(n).fill(1 / n)
    };
    _pfStage2Cache = { s1Ref: s1, cap: capStr, val: s2 };
    _pfStage3Cache = { s2Ref: null, rebalance: "", val: null };
  }

  // Stage 3 cache: backtest simulations for the 5 fixed strategies (depends on Stage 2 + rebalance + optMode)
  const s3Key = `${st.rebalance}|${isDynamicMode ? "dyn" : "sta"}|${effLookback}`;
  let fixedResults;
  let activeDates;
  let activeBenchDiag;
  if (_pfStage3Cache.s2Ref === s2 && _pfStage3Cache.rebalance === s3Key && _pfStage3Cache.val) {
    ({ fixedResults, activeDates, activeBenchDiag } = _pfStage3Cache.val);
  } else if (isDynamicMode) {
    activeDates = s1.commonDates.slice(effLookback);
    const bSliceNav = s1.benchNav.slice(effLookback);
    const b0 = bSliceNav[0] || 100;
    const normBNav = bSliceNav.map(v => (v / b0) * 100);
    const bSliceRets = s1.benchRets.slice(effLookback);
    activeBenchDiag = computeSeriesDiagnostics(activeDates, normBNav, bSliceRets);

    fixedResults = {};
    for (const key of ["max_sharpe", "min_vol", "erc", "max_div", "equal"]) {
      fixedResults[key] = simulateDynamicPortfolio(
        s1.commonDates,
        s1.retMatrix,
        key,
        cap,
        st.rebalance,
        effLookback,
        key === "equal" ? s2.equal : null
      );
    }
    _pfStage3Cache = { s2Ref: s2, rebalance: s3Key, val: { fixedResults, activeDates, activeBenchDiag } };
  } else {
    activeDates = s1.commonDates;
    activeBenchDiag = s1.benchDiag;
    fixedResults = {};
    for (const [key, w] of Object.entries(s2)) {
      fixedResults[key] = buildStrategyResult(key, w, s1.commonDates, s1.retMatrix, s1.covAnn, st.rebalance);
    }
    _pfStage3Cache = { s2Ref: s2, rebalance: s3Key, val: { fixedResults, activeDates, activeBenchDiag } };
  }

  // Custom weights (fast, only re-simulates custom when edited)
  const rawCustom = activeList.map(b => {
    const v = Number(st.customWeights[b.code]);
    return Number.isFinite(v) && v >= 0 ? v : null;
  });
  const hasCustom = rawCustom.some(v => v !== null && v > 0);
  let wCustom;
  if (hasCustom) {
    const filled = rawCustom.map(v => v ?? 0);
    const sumC = filled.reduce((s, x) => s + x, 0);
    wCustom = sumC > 1e-6 ? filled.map(x => x / sumC) : s2.equal;
  } else {
    wCustom = s2.equal;
  }
  const customRes = hasCustom
    ? (isDynamicMode
      ? simulateDynamicPortfolio(s1.commonDates, s1.retMatrix, "custom", cap, st.rebalance, effLookback, wCustom)
      : buildStrategyResult("custom", wCustom, s1.commonDates, s1.retMatrix, s1.covAnn, st.rebalance))
    : { ...fixedResults.equal, key: "custom", label: STRATEGY_LABELS.custom };

  const stratResults = { ...fixedResults, custom: customRes };
  const activeKey = stratResults[st.strategy] ? st.strategy : "max_sharpe";
  const activeRes = stratResults[activeKey];

  // Shenwan L1 industry exposure under active weights & equal weights
  const indMap = new Map();
  for (let i = 0; i < n; i++) {
    const sw = activeList[i].sw1 || "未分类";
    if (!indMap.has(sw)) indMap.set(sw, { name: sw, optPct: 0, eqPct: 0, count: 0, stocks: [] });
    const g = indMap.get(sw);
    g.optPct += activeRes.w[i] * 100;
    g.eqPct += (100 / n);
    g.count += 1;
    g.stocks.push(activeList[i].name);
  }
  const industryExposure = [...indMap.values()].sort((a, b) => b.optPct - a.optPct);

  _lastComputed = {
    dates: activeDates,
    stocks: activeList,
    stockStats: s1.stockStats,
    corrMat: s1.corrMat,
    avgCorrPerStock: s1.avgCorrPerStock,
    meanCorr: s1.meanCorr,
    benchDiag: activeBenchDiag,
    stratResults,
    activeKey,
    activeRes,
    hasCustom,
    industryExposure,
    shortestStock: s1.shortestStock,
    isDynamicMode,
    effLookback
  };
  return _lastComputed;
}

// ==================== Rendering ====================

export function renderPortfolioWatchlistBar() {
  const bar = document.getElementById("pf-watchlist-pills");
  if (!bar) return;
  const wl = STATE.watchlist || [];
  const excluded = new Set(STATE.portfolio.excludedCodes);
  if (!wl.length) {
    bar.innerHTML = `<span class="flat" style="font-size:12px;">暂无自选股，请在右侧搜索添加…</span>`;
    return;
  }
  bar.innerHTML = wl.map(it => {
    const on = !excluded.has(it.code);
    const cached = STATE.portfolio.cache[it.code];
    const nm = cached?.name || it.name || it.code;
    return `<span class="pf-wl-chip${on ? " active" : ""}" data-code="${esc(it.code)}">
      <button type="button" class="pf-wl-toggle" data-toggle-code="${esc(it.code)}" title="${on ? "点击移出本次组合测算" : "点击加入本次组合测算"}">${on ? "✓" : "+"} ${esc(nm)} <small class="mono">${esc(it.code.slice(0, 6))}</small></button>
      <button type="button" class="pf-wl-del" data-del-code="${esc(it.code)}" title="从自选池移除">×</button>
    </span>`;
  }).join("");
}

function renderPortfolioKpis(ctx) {
  const { activeRes, benchDiag, stratResults, meanCorr, industryExposure, dates, shortestStock } = ctx;
  const p = activeRes.diag;
  const b = benchDiag;
  const eq = stratResults.equal.diag;

  const excessAnn = p.annRet - b.annRet;
  const ddDiff = p.maxDd - b.maxDd; // positive => smaller drawdown than ALL_A
  const volDiffPct = b.annVol > 1e-6 ? (p.annVol / b.annVol - 1) * 100 : 0;

  const k1 = document.getElementById("pf-kpi1-val");
  const k1p = document.getElementById("pf-kpi1-pill");
  const k1m = document.getElementById("pf-kpi1-meta");
  if (k1) {
    k1.textContent = fmtPct(p.annRet, 1, true);
    k1.className = `kpi-num mono ${p.annRet >= 0 ? "up" : "down"}`;
    if (k1p) {
      k1p.className = `status-pill ${excessAnn >= 0 ? "pill-pass" : "pill-hot"}`;
      k1p.textContent = `超额全A ${excessAnn >= 0 ? "+" : ""}${excessAnn.toFixed(1)}pp`;
    }
    if (k1m) k1m.textContent = `区间 ${fmtPct(p.periodRet, 1, true)} · 全A年化 ${fmtPct(b.annRet, 1, true)} · 等权 ${fmtPct(eq.annRet, 1, true)}`;
  }

  const k2 = document.getElementById("pf-kpi2-val");
  const k2p = document.getElementById("pf-kpi2-pill");
  const k2m = document.getElementById("pf-kpi2-meta");
  if (k2) {
    k2.textContent = `${p.maxDd.toFixed(1)}%`;
    if (k2p) {
      k2p.className = `status-pill ${ddDiff >= 0 ? "pill-pass" : "pill-hot"}`;
      k2p.textContent = ddDiff >= 0 ? `回撤收窄 ${ddDiff.toFixed(1)}pp` : `回撤扩大 ${Math.abs(ddDiff).toFixed(1)}pp`;
    }
    const recStr = p.ddRecoverDays !== null ? `修复 ${p.ddRecoverDays} 日` : "尚未创新高";
    if (k2m) k2m.textContent = `全A最大回撤 ${b.maxDd.toFixed(1)}% · ${p.ddPeakDate.slice(2, 7)}~${p.ddTroughDate.slice(2, 7)} (${recStr})`;
  }

  const k3 = document.getElementById("pf-kpi3-val");
  const k3p = document.getElementById("pf-kpi3-pill");
  const k3m = document.getElementById("pf-kpi3-meta");
  if (k3) {
    k3.textContent = `${p.annVol.toFixed(1)}%`;
    if (k3p) {
      k3p.className = `status-pill ${p.sharpe >= b.sharpe ? "pill-pass" : "pill-mid"}`;
      k3p.textContent = `夏普 ${p.sharpe.toFixed(2)} (全A ${b.sharpe.toFixed(2)})`;
    }
    if (k3m) k3m.textContent = `较全A波动 ${volDiffPct >= 0 ? "+" : ""}${volDiffPct.toFixed(1)}% · Calmar ${p.calmar.toFixed(2)}`;
  }

  const k4 = document.getElementById("pf-kpi4-val");
  const k4p = document.getElementById("pf-kpi4-pill");
  const k4m = document.getElementById("pf-kpi4-meta");
  if (k4) {
    k4.textContent = `${activeRes.dr.toFixed(2)}x`;
    const topInd = industryExposure[0];
    if (k4p) {
      const concentrated = topInd && topInd.optPct > 45;
      k4p.className = `status-pill ${concentrated ? "pill-hot" : "pill-pass"}`;
      k4p.textContent = topInd ? `${topInd.name} ${topInd.optPct.toFixed(0)}%` : `均r ${meanCorr.toFixed(2)}`;
    }
    if (k4m) k4m.textContent = `有效持仓 ${activeRes.effN.toFixed(2)}/${ctx.stocks.length} · 股票均r ${meanCorr.toFixed(2)}`;
  }

  const noteEl = document.getElementById("pf-align-note");
  if (noteEl) {
    const rbMap = { buy_hold: "买入持有", monthly: "月度再平衡", quarterly: "季度再平衡", semiannual: "半年度再平衡" };
    const rbLabel = rbMap[STATE.portfolio.rebalance] || "季度再平衡";
    const dynTag = ctx.isDynamicMode
      ? ` · 滚动动态调仓(样本外 · 回看${ctx.effLookback}日 · 调仓${activeRes.rebalCount || 0}次 · 年化换手${(activeRes.annTurnoverPct || 0).toFixed(0)}%)`
      : " · 静态全样本权重";
    const extra = shortestStock ? ` · 提示：受 ${shortestStock.name} 上市/区间起点 (${shortestStock.start}) 限制，可取消勾选该股以拉长区间` : "";
    noteEl.textContent = `${ctx.isDynamicMode ? "样本外回测区间" : "共同对齐区间"}：${dates[0]} ~ ${dates[dates.length - 1]}（共 ${dates.length - 1} 个交易日 · 全收益含分红复投 · ${rbLabel}${dynTag} · 当前主方案：${activeRes.label}）${extra}`;
  }

  const pfLogDetails = document.getElementById("pf-rebal-log");
  const pfLogSummary = document.getElementById("pf-rebal-summary");
  const pfLogBody = document.getElementById("pf-rebal-tbody");
  if (pfLogDetails && pfLogBody) {
    if (ctx.isDynamicMode && activeRes.rebalHistory?.length) {
      pfLogDetails.classList.remove("hidden");
      if (pfLogSummary) {
        pfLogSummary.textContent = `展开「${activeRes.label}」动态调仓历史明细（共 ${activeRes.rebalHistory.length} 期 · 年化单边换手 ${(activeRes.annTurnoverPct || 0).toFixed(1)}%）`;
      }
      pfLogBody.innerHTML = activeRes.rebalHistory.slice().reverse().map((reg, revIdx) => {
        const no = activeRes.rebalHistory.length - revIdx;
        const chips = reg.w
          .map((wt, i) => ({ nm: ctx.stocks[i]?.name || "", pct: wt * 100 }))
          .filter(x => x.pct >= 0.5)
          .sort((a, b) => b.pct - a.pct)
          .map(x => `<span class="ind-rebal-chip">${esc(x.nm)} <strong>${x.pct.toFixed(1)}%</strong></span>`)
          .join(" ");
        return `<tr>
          <td class="mono">#${no}</td>
          <td class="mono">${esc(reg.date)}</td>
          <td class="right mono">${no === 1 ? "建仓" : `${reg.turnoverPct.toFixed(1)}%`}</td>
          <td>${chips}</td>
        </tr>`;
      }).join("");
    } else {
      pfLogDetails.classList.add("hidden");
    }
  }
}

function renderDualNavAndDdCharts(ctx) {
  renderPfCurveSvg("pf-nav-svg", "pf-nav-tip", "pf-nav-wrap", ctx, false);
  renderPfCurveSvg("pf-dd-svg", "pf-dd-tip", "pf-dd-wrap", ctx, true);
}

function renderPfCurveSvg(svgId, tipId, wrapId, ctx, isDd) {
  const svg = document.getElementById(svgId);
  const tip = document.getElementById(tipId);
  const wrap = document.getElementById(wrapId);
  if (!svg || !ctx.dates.length) return;

  const dates = ctx.dates;
  const n = dates.length;
  const optS = isDd ? ctx.activeRes.diag.ddSeries : ctx.activeRes.diag.nav;
  const eqS = isDd ? ctx.stratResults.equal.diag.ddSeries : ctx.stratResults.equal.diag.nav;
  const benchS = isDd ? ctx.benchDiag.ddSeries : ctx.benchDiag.nav;
  const showCustom = ctx.hasCustom && ctx.activeKey !== "custom";
  const cusS = showCustom ? (isDd ? ctx.stratResults.custom.diag.ddSeries : ctx.stratResults.custom.diag.nav) : null;

  const W = Math.max(440, Math.round(wrap?.clientWidth || 540));
  const H = 266;
  const pad = { top: 20, right: 64, bottom: 28, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  let minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    const arr = cusS ? [optS[i], eqS[i], benchS[i], cusS[i]] : [optS[i], eqS[i], benchS[i]];
    for (const v of arr) {
      if (Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }
  if (isDd) {
    maxV = 0;
    minV = Math.min(minV, -5) * 1.08;
  } else {
    const sp = Math.max(maxV - minV, 8);
    minV -= sp * 0.08;
    maxV += sp * 0.08;
  }

  const xOf = (i) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const yOf = (v) => pad.top + ((maxV - v) / Math.max(maxV - minV, 1e-6)) * plotH;
  const buildPath = (arr) => arr.map((v, i) => (i ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join("");

  let html = "";
  for (let k = 0; k <= 4; k++) {
    const val = minV + ((maxV - minV) * k) / 4;
    const y = yOf(val);
    html += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#e5e7eb" stroke-dasharray="2,3" />`;
    html += `<text x="${pad.left - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b7280">${isDd ? val.toFixed(0) + "%" : val.toFixed(0)}</text>`;
  }
  if (!isDd && 100 >= minV && 100 <= maxV) {
    const y100 = yOf(100);
    html += `<line x1="${pad.left}" y1="${y100.toFixed(1)}" x2="${W - pad.right}" y2="${y100.toFixed(1)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3" />`;
  }
  if (isDd) {
    const y0 = yOf(0);
    const aB = `M${xOf(0).toFixed(1)},${y0.toFixed(1)} ` + benchS.map((v, i) => `L${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") + ` L${xOf(n - 1).toFixed(1)},${y0.toFixed(1)} Z`;
    const aP = `M${xOf(0).toFixed(1)},${y0.toFixed(1)} ` + optS.map((v, i) => `L${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") + ` L${xOf(n - 1).toFixed(1)},${y0.toFixed(1)} Z`;
    html += `<path d="${aB}" fill="rgba(148,163,184,0.16)" />`;
    html += `<path d="${aP}" fill="rgba(15,118,110,0.17)" />`;
  }

  for (const idx of [0, Math.floor((n - 1) * 0.33), Math.floor((n - 1) * 0.67), n - 1]) {
    html += `<text x="${xOf(idx).toFixed(1)}" y="${H - 8}" text-anchor="${idx === 0 ? "start" : idx === n - 1 ? "end" : "middle"}" font-size="10.5" fill="#6b7280">${esc((dates[idx] || "").slice(0, 7))}</text>`;
  }

  const ends = [
    { val: optS[n - 1], txt: isDd ? `${ctx.activeRes.diag.maxDd.toFixed(1)}%` : fmtPct(ctx.activeRes.diag.periodRet, 1, true), color: "#0f766e" },
    { val: eqS[n - 1], txt: isDd ? `${ctx.stratResults.equal.diag.maxDd.toFixed(1)}%` : fmtPct(ctx.stratResults.equal.diag.periodRet, 1, true), color: "#d97706" },
    { val: benchS[n - 1], txt: isDd ? `${ctx.benchDiag.maxDd.toFixed(1)}%` : fmtPct(ctx.benchDiag.periodRet, 1, true), color: "#64748b" }
  ];
  if (cusS) {
    ends.push({ val: cusS[n - 1], txt: isDd ? `${ctx.stratResults.custom.diag.maxDd.toFixed(1)}%` : fmtPct(ctx.stratResults.custom.diag.periodRet, 1, true), color: "#1d4ed8" });
  }
  ends.forEach(e => { e.y = yOf(e.val); });
  ends.sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) {
    if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${html}
    <path d="${buildPath(benchS)}" fill="none" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4,3" />
    <path d="${buildPath(eqS)}" fill="none" stroke="#d97706" stroke-width="1.5" stroke-dasharray="3,2" />
    ${cusS ? `<path d="${buildPath(cusS)}" fill="none" stroke="#1d4ed8" stroke-width="1.8" />` : ""}
    <path d="${buildPath(optS)}" fill="none" stroke="#0f766e" stroke-width="2.2" />
    ${ends.map(e => `<text x="${(W - pad.right + 5).toFixed(1)}" y="${(e.y + 3.5).toFixed(1)}" font-size="10.5" font-weight="600" fill="${e.color}">${e.txt}</text>`).join("")}
    <line class="pf-xhair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="#475569" stroke-width="1" stroke-dasharray="2,2" visibility="hidden" />
    <rect class="pf-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
  `;

  const hit = svg.querySelector(".pf-hit");
  const xhair = svg.querySelector(".pf-xhair");
  if (hit && xhair && tip && wrap) {
    hit.onmousemove = (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const idx = Math.round(clamp((relX - pad.left) / plotW, 0, 1) * (n - 1));
      const x = xOf(idx);
      xhair.setAttribute("x1", x.toFixed(1));
      xhair.setAttribute("x2", x.toFixed(1));
      xhair.setAttribute("visibility", "visible");

      const fVal = (v) => isDd ? fmtPct(v, 2) : `${fmtNum(v, 1)} (${fmtPct(v - 100, 1, true)})`;
      tip.innerHTML = `
        <div class="tt-date">${esc(dates[idx])}（${isDd ? "水下回撤" : "全收益净值"}）</div>
        <div class="tt-row"><span style="color:#0f766e">${esc(ctx.activeRes.label)}</span><strong>${fVal(optS[idx])}</strong></div>
        ${cusS ? `<div class="tt-row"><span style="color:#1d4ed8">自定义权重</span><strong>${fVal(cusS[idx])}</strong></div>` : ""}
        <div class="tt-row"><span style="color:#d97706">自选等权</span><strong>${fVal(eqS[idx])}</strong></div>
        <div class="tt-row"><span style="color:#64748b">全A流通市值加权</span><strong>${fVal(benchS[idx])}</strong></div>
      `;
      tip.style.display = "block";
      const px = e.clientX - wrap.getBoundingClientRect().left;
      const tw = tip.offsetWidth || 200;
      tip.style.left = `${px + tw + 16 > wrap.clientWidth ? Math.max(8, px - tw - 12) : px + 12}px`;
      tip.style.top = "10px";
    };
    hit.onmouseleave = () => {
      xhair.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    };
  }
}

function renderWeightsAndIndustryExposure(ctx) {
  const tbody = document.getElementById("pf-weights-tbody");
  if (tbody) {
    const wAct = ctx.activeRes.w;
    const rc = ctx.activeRes.riskContrib;
    const wCus = ctx.stratResults.custom.w;
    const rows = ctx.stocks.map((s, i) => ({
      i,
      s,
      optPct: wAct[i] * 100,
      cusPct: wCus[i] * 100,
      riskPct: rc[i],
      st: ctx.stockStats[i],
      avgR: ctx.avgCorrPerStock[i]
    })).sort((a, b) => b.optPct - a.optPct);

    tbody.innerHTML = rows.map(r => `
      <tr>
        <td>
          <a href="#stock/${encodeURIComponent(r.s.code)}" class="pf-stock-link" data-open-stock="${esc(r.s.code)}"><strong>${esc(r.s.name)}</strong></a>
          <div class="mono flat" style="font-size:10.5px;">${esc(r.s.code)}</div>
        </td>
        <td><span class="ind-group-tag">${esc(r.s.sw1)}</span></td>
        <td class="right mono">
          <div class="ind-w-bar-wrap">
            <span class="ind-w-bar"><i style="width:${clamp(r.optPct * 1.8, r.optPct > 0.1 ? 4 : 0, 100).toFixed(1)}%"></i></span>
            <strong>${r.optPct.toFixed(1)}%</strong>
          </div>
        </td>
        <td class="right">
          <input type="number" class="pf-w-input mono" data-w-code="${esc(r.s.code)}" value="${r.cusPct.toFixed(1)}" min="0" max="100" step="1" aria-label="${esc(r.s.name)}自定义权重" />
        </td>
        <td class="right mono">${r.riskPct.toFixed(1)}%</td>
        <td class="right mono ${r.st.annRet >= 0 ? "up" : "down"}">${fmtPct(r.st.annRet, 1, true)}</td>
        <td class="right mono">${r.st.annVol.toFixed(1)}%</td>
        <td class="right mono down">${r.st.maxDd.toFixed(1)}%</td>
        <td class="right mono">${r.avgR >= 0 ? "+" : ""}${r.avgR.toFixed(2)}</td>
      </tr>
    `).join("");
  }

  // Industry Exposure Bar Chart
  const expEl = document.getElementById("pf-industry-exposure");
  if (expEl) {
    const top = ctx.industryExposure[0];
    const warnHtml = top && top.optPct > 45
      ? `<div class="pf-exp-warn">集中度提示：<strong>${esc(top.name)}</strong> 权重达 ${top.optPct.toFixed(1)}%，存在单一行业偏高暴露，建议适当调低单股上限或补充异行业低相关标的。</div>`
      : `<div class="pf-exp-ok">行业分散良好：当前覆盖 ${ctx.industryExposure.length} 个申万一级行业，第一大行业 ${esc(top?.name || "--")} 占 ${top ? top.optPct.toFixed(1) : "0"}%。</div>`;

    expEl.innerHTML = warnHtml + `<div class="pf-exp-list">${ctx.industryExposure.map(g => `
      <div class="pf-exp-item">
        <div class="pf-exp-head">
          <span><strong>${esc(g.name)}</strong> <small class="flat">(${esc(g.stocks.join(" / "))})</small></span>
          <span class="mono"><strong>${g.optPct.toFixed(1)}%</strong> <small class="flat">等权 ${g.eqPct.toFixed(0)}%</small></span>
        </div>
        <div class="pf-exp-track">
          <div class="pf-exp-fill${g.optPct > 45 ? " is-warn" : ""}" style="width:${clamp(g.optPct, 1, 100).toFixed(1)}%"></div>
          <span class="pf-exp-eq-mark" style="left:${clamp(g.eqPct, 0, 100).toFixed(1)}%" title="等权占比 ${g.eqPct.toFixed(1)}%"></span>
        </div>
      </div>
    `).join("")}</div>`;
  }
}

function pfCorrColor(r, isDiag) {
  if (isDiag) return { bg: "#f1f5f9", fg: "#64748b" };
  if (r < 0) {
    const t = clamp(-r / 0.65, 0, 1);
    return {
      bg: `rgb(${Math.round(248 - t * 233)},${Math.round(252 - t * 134)},${Math.round(251 - t * 141)})`,
      fg: t >= 0.55 ? "#ffffff" : "#0f4c45"
    };
  }
  const t = clamp(r / 0.95, 0, 1);
  if (t < 0.45) {
    const u = t / 0.45;
    return { bg: `rgb(${Math.round(252 + u * 2)},${Math.round(251 - u * 16)},${Math.round(248 - u * 53)})`, fg: "#3f1d14" };
  }
  const u = (t - 0.45) / 0.55;
  return {
    bg: `rgb(${Math.round(254 - u * 69)},${Math.round(235 - u * 199)},${Math.round(195 - u * 159)})`,
    fg: t >= 0.68 ? "#ffffff" : "#3f1d14"
  };
}

function renderStockCorrAndStrategyCompare(ctx) {
  // 1. Watchlist stock correlation matrix
  const matWrap = document.getElementById("pf-corr-matrix");
  if (matWrap) {
    const n = ctx.stocks.length;
    const compact = n > 10;
    let html = `<table class="ind-corr-table pf-corr-table${compact ? " is-compact" : ""}"><thead><tr><th class="ind-corner-cell"><span class="ind-corner-lbl">${n}×${n}</span></th>`;
    for (let j = 0; j < n; j++) {
      html += `<th class="ind-col-th" title="${esc(ctx.stocks[j].name)}"><div class="ind-col-lbl">${esc(ctx.stocks[j].name)}</div></th>`;
    }
    html += `</tr></thead><tbody>`;
    for (let i = 0; i < n; i++) {
      html += `<tr><th class="ind-row-th">${esc(ctx.stocks[i].name)}</th>`;
      for (let j = 0; j < n; j++) {
        const v = ctx.corrMat[i][j];
        const { bg, fg } = pfCorrColor(v, i === j);
        html += `<td class="ind-cell${i === j ? " is-diag" : ""}" style="background:${bg};color:${fg};" title="${esc(ctx.stocks[i].name)} × ${esc(ctx.stocks[j].name)}: r = ${v.toFixed(3)}">${i === j ? "1.0" : v.toFixed(2)}</td>`;
      }
      html += `</tr>`;
    }
    html += `</tbody></table>`;
    matWrap.innerHTML = html;
  }

  // 2. Strategy PK Table vs ALL_A
  const pkBody = document.getElementById("pf-pk-tbody");
  if (pkBody) {
    const order = ["max_sharpe", "min_vol", "erc", "max_div", "equal", "custom"];
    const rowsHtml = order.map(k => {
      const r = ctx.stratResults[k];
      const d = r.diag;
      const isAct = k === ctx.activeKey;
      return `<tr class="pf-pk-row${isAct ? " is-active" : ""}" data-pk-strat="${k}" title="点击切换为主方案">
        <td><strong>${esc(r.label)}</strong>${isAct ? ` <span class="ind-anchor-badge">当前</span>` : ""}</td>
        <td class="right mono ${d.periodRet >= 0 ? "up" : "down"}">${fmtPct(d.periodRet, 1, true)}</td>
        <td class="right mono ${d.annRet >= 0 ? "up" : "down"}">${fmtPct(d.annRet, 1, true)}</td>
        <td class="right mono">${d.annVol.toFixed(1)}%</td>
        <td class="right mono down">${d.maxDd.toFixed(1)}%</td>
        <td class="right mono"><strong>${d.sharpe.toFixed(2)}</strong></td>
        <td class="right mono">${r.dr.toFixed(2)}x</td>
      </tr>`;
    }).join("");

    const b = ctx.benchDiag;
    const benchRow = `<tr class="pf-pk-bench">
      <td><strong>全A流通市值加权 (基准)</strong></td>
      <td class="right mono ${b.periodRet >= 0 ? "up" : "down"}">${fmtPct(b.periodRet, 1, true)}</td>
      <td class="right mono ${b.annRet >= 0 ? "up" : "down"}">${fmtPct(b.annRet, 1, true)}</td>
      <td class="right mono">${b.annVol.toFixed(1)}%</td>
      <td class="right mono down">${b.maxDd.toFixed(1)}%</td>
      <td class="right mono"><strong>${b.sharpe.toFixed(2)}</strong></td>
      <td class="right mono flat">--</td>
    </tr>`;
    pkBody.innerHTML = rowsHtml + benchRow;
  }
}

export function syncPortfolioControls() {
  const st = STATE.portfolio;
  document.querySelectorAll("#seg-pf-window button").forEach(b => b.classList.toggle("active", b.dataset.val === st.window));
  document.querySelectorAll("#seg-pf-strategy button").forEach(b => b.classList.toggle("active", b.dataset.val === st.strategy));
  document.querySelectorAll("#seg-pf-cap button").forEach(b => b.classList.toggle("active", String(b.dataset.val) === String(st.weightCap)));
  document.querySelectorAll("#seg-pf-rebal button").forEach(b => b.classList.toggle("active", b.dataset.val === st.rebalance));
  document.querySelectorAll("#seg-pf-opt-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.optMode || "static")));
}

export function renderPortfolioAll() {
  renderPortfolioWatchlistBar();
  syncPortfolioControls();
  const ctx = computePortfolioAnalysis();
  if (!ctx) {
    const note = document.getElementById("pf-align-note");
    if (note) note.textContent = "请至少勾选 2 只具有共同历史交易日的自选股以启动组合优化与全A对比。";
    return;
  }
  renderPortfolioKpis(ctx);
  renderDualNavAndDdCharts(ctx);
  renderWeightsAndIndustryExposure(ctx);
  renderStockCorrAndStrategyCompare(ctx);
}

export function exportPortfolioCsv() {
  if (!_lastComputed) return;
  const ctx = _lastComputed;
  const wAct = ctx.activeRes.w;
  const wCus = ctx.stratResults.custom.w;
  const rc = ctx.activeRes.riskContrib;
  const headers = [
    "代码", "股票简称", "申万一级行业", `${ctx.activeRes.label}权重(%)`, "自定义权重(%)",
    "风险贡献(%)", "单股年化收益(%)", "单股年化波动(%)", "单股最大回撤(%)", "组内均相关"
  ];
  const rows = ctx.stocks.map((s, i) => [
    s.code, s.name, s.sw1,
    Number((wAct[i] * 100).toFixed(2)),
    Number((wCus[i] * 100).toFixed(2)),
    Number(rc[i].toFixed(2)),
    Number(ctx.stockStats[i].annRet.toFixed(2)),
    Number(ctx.stockStats[i].annVol.toFixed(2)),
    Number(ctx.stockStats[i].maxDd.toFixed(2)),
    Number(ctx.avgCorrPerStock[i].toFixed(4))
  ]).sort((a, b) => b[3] - a[3]);
  downloadCsv(
    `watchlist_portfolio_${ctx.activeKey}_${STATE.portfolio.window}_${ctx.dates[ctx.dates.length - 1] || "latest"}.csv`,
    headers,
    rows
  );
}

// ==================== Event Binding ====================

export function bindPortfolioEvents() {
  const bindSeg = (id, key, needsFetch) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-val]");
      if (!btn) return;
      const val = btn.dataset.val;
      if (String(STATE.portfolio[key]) === String(val)) return;
      STATE.portfolio[key] = val;
      syncPortfolioControls();
      if (needsFetch) loadPortfolioData(false);
      else renderPortfolioAll();
    });
  };

  bindSeg("seg-pf-window", "window", true);
  bindSeg("seg-pf-strategy", "strategy", false);
  bindSeg("seg-pf-cap", "weightCap", false);
  bindSeg("seg-pf-rebal", "rebalance", false);
  bindSeg("seg-pf-opt-mode", "optMode", false);

  // Watchlist pill toggle & delete
  document.getElementById("pf-watchlist-pills")?.addEventListener("click", (e) => {
    const delBtn = e.target.closest("button[data-del-code]");
    if (delBtn) {
      const code = delBtn.dataset.delCode;
      STATE.watchlist = STATE.watchlist.filter(x => x.code !== code);
      STATE.portfolio.excludedCodes = STATE.portfolio.excludedCodes.filter(c => c !== code);
      delete STATE.portfolio.customWeights[code];
      saveWatchlist();
      saveCustomWeights();
      if (typeof _handlers.onWatchlistChanged === "function") _handlers.onWatchlistChanged();
      renderPortfolioAll();
      return;
    }
    const togBtn = e.target.closest("button[data-toggle-code]");
    if (togBtn) {
      const code = togBtn.dataset.toggleCode;
      const ex = new Set(STATE.portfolio.excludedCodes);
      if (ex.has(code)) {
        ex.delete(code);
        STATE.portfolio.excludedCodes = [...ex];
        if (!STATE.portfolio.cache[code]) {
          loadPortfolioData(false);
          return;
        }
      } else {
        ex.add(code);
        STATE.portfolio.excludedCodes = [...ex];
      }
      renderPortfolioAll();
    }
  });

  // Search & add stock to watchlist + portfolio
  const input = document.getElementById("pf-add-input");
  const dd = document.getElementById("pf-add-dropdown");
  let searchTimer = 0;
  if (input && dd) {
    input.addEventListener("input", () => {
      const q = input.value.trim();
      clearTimeout(searchTimer);
      if (!q) { dd.classList.add("hidden"); return; }
      searchTimer = setTimeout(async () => {
        try {
          const res = await quantFetch("/api/stocks", { q, limit: 8 });
          const items = res?.items || [];
          if (!items.length) {
            dd.innerHTML = `<div class="dd-item flat">未找到匹配标的</div>`;
          } else {
            dd.innerHTML = items.map(it =>
              `<div class="dd-item" data-add-code="${esc(it.thscode)}" data-add-name="${esc(it.name)}"><strong>${esc(it.name)}</strong> <span class="mono flat">${esc(it.thscode)}</span> <small class="flat">${esc(it.sw_l1_name || "")}</small></div>`
            ).join("");
          }
          dd.classList.remove("hidden");
        } catch {
          dd.classList.add("hidden");
        }
      }, 220);
    });
    dd.addEventListener("click", (e) => {
      const item = e.target.closest("[data-add-code]");
      if (!item) return;
      const code = item.dataset.addCode;
      const name = item.dataset.addName;
      dd.classList.add("hidden");
      input.value = "";
      if (!STATE.watchlist.some(x => x.code === code) && STATE.watchlist.length < 20) {
        STATE.watchlist.push({ code, name });
        saveWatchlist();
        if (typeof _handlers.onWatchlistChanged === "function") _handlers.onWatchlistChanged();
      }
      STATE.portfolio.excludedCodes = STATE.portfolio.excludedCodes.filter(c => c !== code);
      loadPortfolioData(false);
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".pf-add-box")) dd.classList.add("hidden");
    });
  }

  // Custom weight inputs & open-stock link
  document.getElementById("pf-weights-tbody")?.addEventListener("change", (e) => {
    const inp = e.target.closest("input[data-w-code]");
    if (!inp) return;
    const code = inp.dataset.wCode;
    const val = Math.max(0, Number(inp.value) || 0);
    STATE.portfolio.customWeights[code] = val;
    saveCustomWeights();
    renderPortfolioAll();
  });

  document.getElementById("pf-weights-tbody")?.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-open-stock]");
    if (!a) return;
    e.preventDefault();
    if (typeof _handlers.onOpenStock === "function") _handlers.onOpenStock(a.dataset.openStock);
  });

  // Apply optimal weights to custom / reset equal
  document.getElementById("btn-pf-apply-opt")?.addEventListener("click", () => {
    if (!_lastComputed) return;
    const { stocks, activeRes } = _lastComputed;
    stocks.forEach((s, i) => {
      STATE.portfolio.customWeights[s.code] = Number((activeRes.w[i] * 100).toFixed(1));
    });
    saveCustomWeights();
    STATE.portfolio.strategy = "custom";
    renderPortfolioAll();
  });

  document.getElementById("btn-pf-reset-eq")?.addEventListener("click", () => {
    if (!_lastComputed) return;
    const eqPct = Number((100 / _lastComputed.stocks.length).toFixed(1));
    _lastComputed.stocks.forEach(s => {
      STATE.portfolio.customWeights[s.code] = eqPct;
    });
    saveCustomWeights();
    renderPortfolioAll();
  });

  // Strategy PK table row click -> switch active strategy
  document.getElementById("pf-pk-tbody")?.addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-pk-strat]");
    if (!tr) return;
    const strat = tr.dataset.pkStrat;
    if (!strat || STATE.portfolio.strategy === strat) return;
    STATE.portfolio.strategy = strat;
    syncPortfolioControls();
    renderPortfolioAll();
  });

  document.getElementById("btn-pf-csv")?.addEventListener("click", exportPortfolioCsv);
}

export function resizePortfolioCharts() {
  if (STATE.activeTab === "industry" && STATE.industry.subView === "portfolio" && _lastComputed) {
    renderDualNavAndDdCharts(_lastComputed);
  }
}
