import { esc, fmtNum, fmtPct, clamp, downloadCsv } from "./utils.js";
import { STATE } from "./state.js";

const GROUP_COLORS = {
  "大金融": "#1d4ed8",
  "能源公用": "#0f766e",
  "周期材料": "#b45309",
  "科技TMT": "#dc2626",
  "高端制造": "#7c3aed",
  "大消费医药": "#059669",
  "地产基建综合": "#64748b",
  "其他": "#475569"
};

let _lastCtx = null;
let _lastResult = null;
let _pcaBaseCache = { key: "", metaRef: null, val: null };
let _handlers = {
  onFocusSubset: null,
  onSelectPair: null
};

export function setIndustryPcaHandlers(handlers = {}) {
  _handlers = { ..._handlers, ...handlers };
}

// ==================== Linear Algebra & Optimization ====================

function buildCovCorr(items, rawSeries) {
  const n = items.length;
  const rawLen = rawSeries[0]?.length || 0;
  // Use indices 1..rawLen-1 (skip index 0 which is null anchor)
  const validRows = [];
  for (let t = 0; t < rawLen; t++) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const v = rawSeries[i]?.[t];
      if (v === null || v === undefined || !Number.isFinite(v)) {
        ok = false;
        break;
      }
    }
    if (ok) validRows.push(t);
  }

  const M = validRows.length;
  const R = Array.from({ length: n }, () => new Float64Array(M));
  const means = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const src = rawSeries[i];
    for (let k = 0; k < M; k++) {
      const v = src[validRows[k]];
      R[i][k] = v;
      s += v;
    }
    means[i] = M > 0 ? s / M : 0;
  }

  const cov = Array.from({ length: n }, () => new Float64Array(n));
  const corr = Array.from({ length: n }, () => new Float64Array(n));
  const stds = new Float64Array(n);
  const denom = Math.max(1, M - 1);

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = 0;
      const ri = R[i], rj = R[j], mi = means[i], mj = means[j];
      for (let k = 0; k < M; k++) s += (ri[k] - mi) * (rj[k] - mj);
      const c = s / denom;
      cov[i][j] = cov[j][i] = c;
    }
    stds[i] = Math.sqrt(Math.max(cov[i][i], 1e-16));
  }
  for (let i = 0; i < n; i++) {
    corr[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const r = clamp(cov[i][j] / (stds[i] * stds[j]), -1, 1);
      corr[i][j] = corr[j][i] = r;
    }
  }
  return { validRows, M, R, means, stds, cov, corr };
}

/**
 * Exact symmetric Jacobi eigendecomposition for correlation matrix (N <= 40).
 */
function jacobiEigen(mat) {
  const m = mat.length;
  const a = Array.from({ length: m }, (_, i) => Float64Array.from(mat[i]));
  const V = Array.from({ length: m }, (_, i) => {
    const row = new Float64Array(m);
    row[i] = 1;
    return row;
  });

  const maxIter = Math.min(600, m * m * 3);
  for (let iter = 0; iter < maxIter; iter++) {
    let maxVal = 0, p = 0, q = 1;
    for (let i = 0; i < m; i++) {
      for (let j = i + 1; j < m; j++) {
        const av = Math.abs(a[i][j]);
        if (av > maxVal) { maxVal = av; p = i; q = j; }
      }
    }
    if (maxVal < 1e-11) break;

    const apq = a[p][q];
    const diff = a[q][q] - a[p][p];
    let t;
    if (Math.abs(apq) < Math.abs(diff) * 1e-18) {
      t = apq / diff;
    } else {
      const phi = diff / (2 * apq);
      t = (phi < 0 ? -1 : 1) / (Math.abs(phi) + Math.sqrt(phi * phi + 1));
    }
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    const tau = s / (1 + c);
    const h = t * apq;
    a[p][p] -= h;
    a[q][q] += h;
    a[p][q] = a[q][p] = 0;

    for (let r = 0; r < m; r++) {
      if (r === p || r === q) continue;
      const arp = a[r][p], arq = a[r][q];
      const nrp = arp - s * (arq + tau * arp);
      const nrq = arq + s * (arp - tau * arq);
      a[r][p] = a[p][r] = nrp;
      a[r][q] = a[q][r] = nrq;
    }
    for (let r = 0; r < m; r++) {
      const vrp = V[r][p], vrq = V[r][q];
      V[r][p] = vrp - s * (vrq + tau * vrp);
      V[r][q] = vrq + s * (vrp - tau * vrq);
    }
  }

  const pairs = Array.from({ length: m }, (_, i) => ({
    val: Math.max(0, a[i][i]),
    vec: Array.from({ length: m }, (_, r) => V[r][i])
  })).sort((x, y) => y.val - x.val);

  // Canonical sign orientation for interpretability
  for (let k = 0; k < pairs.length; k++) {
    const v = pairs[k].vec;
    if (k === 0) {
      const sum = v.reduce((s, x) => s + x, 0);
      if (sum < 0) for (let i = 0; i < m; i++) v[i] = -v[i];
    } else {
      let maxIdx = 0;
      for (let i = 1; i < m; i++) if (Math.abs(v[i]) > Math.abs(v[maxIdx])) maxIdx = i;
      if (v[maxIdx] < 0) for (let i = 0; i < m; i++) v[i] = -v[i];
    }
  }
  return pairs;
}

function computePcaModel(items, corr) {
  const n = items.length;
  const eig = jacobiEigen(corr);
  const totalVar = eig.reduce((s, e) => s + e.val, 0) || n;
  const varShares = eig.map(e => e.val / totalVar);
  const cumShares = [];
  let run = 0;
  for (let k = 0; k < varShares.length; k++) {
    run += varShares[k];
    cumShares.push(run);
  }
  // Effective Number of Bets (entropy-based independent factor count)
  const enb = Math.exp(
    -varShares.filter(p => p > 1e-12).reduce((s, p) => s + p * Math.log(p), 0)
  );
  const pc80Idx = cumShares.findIndex(c => c >= 0.8);
  const pc80Count = pc80Idx === -1 ? n : pc80Idx + 1;

  // Interpret top 3 PCs
  const pcSummaries = [];
  for (let k = 0; k < Math.min(3, n); k++) {
    const v = eig[k].vec;
    const ranked = items.map((ind, i) => ({ name: ind.name, load: v[i] })).sort((a, b) => b.load - a.load);
    const pos = ranked.slice(0, 3);
    const neg = ranked.slice(-3).reverse();
    let theme = k === 0 ? "全市场共同因子 (Beta)" : (k === 1 ? "核心风格分化轴" : "次级板块轮动轴");
    pcSummaries.push({
      k: k + 1,
      sharePct: varShares[k] * 100,
      cumPct: cumShares[k] * 100,
      theme,
      pos,
      neg
    });
  }

  return { eig, varShares, cumShares, enb, pc80Count, pcSummaries };
}

// ==================== Portfolio Weight Solvers ====================

function projBoxSimplex(v, hi, loArr = null, outBuf = null, maxBisect = 26) {
  const n = v.length;
  let loT = v[0];
  let hiT = v[0];
  for (let i = 1; i < n; i++) {
    if (v[i] < loT) loT = v[i];
    if (v[i] > hiT) hiT = v[i];
  }
  loT -= hi;
  for (let it = 0; it < maxBisect; it++) {
    const mid = 0.5 * (loT + hiT);
    let sum = 0;
    if (loArr) {
      for (let i = 0; i < n; i++) {
        let x = v[i] - mid;
        if (x > hi) x = hi;
        else if (x < loArr[i]) x = loArr[i];
        sum += x;
      }
    } else {
      for (let i = 0; i < n; i++) {
        let x = v[i] - mid;
        if (x > hi) x = hi;
        else if (x < 0) x = 0;
        sum += x;
      }
    }
    if (Math.abs(sum - 1) < 1e-7) {
      loT = hiT = mid;
      break;
    }
    if (sum > 1) loT = mid;
    else hiT = mid;
  }
  const tau = 0.5 * (loT + hiT);
  const out = outBuf || new Float64Array(n);
  let sum = 0;
  if (loArr) {
    for (let i = 0; i < n; i++) {
      let val = v[i] - tau;
      if (val > hi) val = hi;
      else if (val < loArr[i]) val = loArr[i];
      out[i] = val;
      sum += val;
    }
  } else {
    for (let i = 0; i < n; i++) {
      let val = v[i] - tau;
      if (val > hi) val = hi;
      else if (val < 0) val = 0;
      out[i] = val;
      sum += val;
    }
  }
  if (sum > 0) {
    const inv = 1 / sum;
    for (let i = 0; i < n; i++) out[i] *= inv;
  }
  return out;
}

function makeAnchorLowerBounds(k, hasAnchor, hi) {
  if (!hasAnchor) return null;
  const lo = new Float64Array(k);
  // Guarantee anchored core industry retains a meaningful floor weight (>=15% for K<=5, >=10% for K=8)
  lo[0] = Math.min(hi, Math.min(0.15, 0.8 / k));
  return lo;
}

function solveMinVolWeights(subCov, wCap, maxIter = 160, hasAnchor = false, tol = 1e-8) {
  const k = subCov.length;
  if (k <= 1) return [1];
  if (wCap === "equal") return new Array(k).fill(1 / k);
  const hi = Math.max(Number(wCap) || 0.35, 1 / k + 1e-6);
  const lo = makeAnchorLowerBounds(k, hasAnchor, hi);
  let w = new Float64Array(k);
  w.fill(1 / k);
  const cand = new Float64Array(k);
  let next = new Float64Array(k);
  const bisectSteps = tol >= 1e-6 ? 20 : 28;

  let tr = 0;
  for (let i = 0; i < k; i++) tr += subCov[i][i];
  const step2 = tr > 1e-12 ? 0.9 / tr : 2.0;

  for (let it = 0; it < maxIter; it++) {
    for (let i = 0; i < k; i++) {
      let s = 0;
      const row = subCov[i];
      for (let j = 0; j < k; j++) s += row[j] * w[j];
      cand[i] = w[i] - step2 * s;
    }
    projBoxSimplex(cand, hi, lo, next, bisectSteps);
    let diff = 0;
    for (let i = 0; i < k; i++) diff += Math.abs(next[i] - w[i]);
    const tmp = w;
    w = next;
    next = tmp;
    if (diff < tol) break;
  }
  return Array.from(w);
}

/**
 * Exact Equal Risk Contribution (Risk Parity) via cyclical coordinate descent (Griveau-Billion et al.).
 */
function solveErcWeights(subCov, wCap, maxIter = 120, hasAnchor = false, tol = 1e-9) {
  const k = subCov.length;
  if (k <= 1) return [1];
  if (wCap === "equal") return new Array(k).fill(1 / k);
  const hi = Math.max(Number(wCap) || 0.35, 1 / k + 1e-6);
  const lo = makeAnchorLowerBounds(k, hasAnchor, hi);

  // Initialize inverse-vol weights
  const w = new Float64Array(k);
  let sumIv = 0;
  for (let i = 0; i < k; i++) {
    const iv = 1 / Math.sqrt(Math.max(subCov[i][i], 1e-14));
    w[i] = iv;
    sumIv += iv;
  }
  for (let i = 0; i < k; i++) w[i] /= sumIv;

  const target = 1 / k;
  for (let it = 0; it < maxIter; it++) {
    let maxChg = 0;
    for (let i = 0; i < k; i++) {
      const a = Math.max(subCov[i][i], 1e-14);
      let b = 0;
      const row = subCov[i];
      for (let j = 0; j < k; j++) {
        if (j !== i) b += row[j] * w[j];
      }
      // Solve a*x^2 + b*x - target = 0 for x > 0
      const disc = b * b + 4 * a * target;
      const xNew = Math.max(1e-8, (-b + Math.sqrt(Math.max(disc, 0))) / (2 * a));
      const chg = Math.abs(xNew - w[i]);
      if (chg > maxChg) maxChg = chg;
      w[i] = xNew;
    }
    if (maxChg < tol) break;
  }
  let s = 0;
  for (let i = 0; i < k; i++) s += w[i];
  const invS = s > 0 ? 1 / s : 1;
  for (let i = 0; i < k; i++) w[i] *= invS;
  if (hi < 0.999 || lo) {
    projBoxSimplex(w, hi, lo, w, tol >= 1e-6 ? 20 : 28);
  }
  return Array.from(w);
}

/**
 * Maximize Diversification Ratio DR = (w^T sigma) / sqrt(w^T Cov w)
 * Equivalent to solving Min-Vol on correlation matrix then dividing by sigma_i and normalizing!
 */
function solveMaxDivWeights(subCov, wCap, maxIter = 140, hasAnchor = false, tol = 1e-8) {
  const k = subCov.length;
  if (k <= 1) return [1];
  if (wCap === "equal") return new Array(k).fill(1 / k);
  const hi = Math.max(Number(wCap) || 0.35, 1 / k + 1e-6);
  const lo = makeAnchorLowerBounds(k, hasAnchor, hi);

  const sig = new Float64Array(k);
  for (let i = 0; i < k; i++) sig[i] = Math.sqrt(Math.max(subCov[i][i], 1e-14));
  const subCorr = new Array(k);
  for (let i = 0; i < k; i++) {
    const row = new Float64Array(k);
    const si = sig[i];
    const ci = subCov[i];
    for (let j = 0; j < k; j++) row[j] = ci[j] / (si * sig[j]);
    subCorr[i] = row;
  }
  const z = solveMinVolWeights(subCorr, 1.0, maxIter, false, tol);
  const raw = new Float64Array(k);
  let s = 0;
  for (let i = 0; i < k; i++) {
    raw[i] = z[i] / sig[i];
    s += raw[i];
  }
  const invS = s > 0 ? 1 / s : 1;
  for (let i = 0; i < k; i++) raw[i] *= invS;
  if (hi < 0.999 || lo) {
    projBoxSimplex(raw, hi, lo, raw, tol >= 1e-6 ? 20 : 28);
  }
  return Array.from(raw);
}

function subsetCov(cov, idxs) {
  const k = idxs.length;
  const out = new Array(k);
  for (let a = 0; a < k; a++) {
    const row = new Float64Array(k);
    const ca = cov[idxs[a]];
    for (let b = 0; b < k; b++) row[b] = ca[idxs[b]];
    out[a] = row;
  }
  return out;
}

function calcPortVar(subCov, w) {
  let v = 0;
  for (let a = 0; a < w.length; a++) {
    const row = subCov[a];
    const wa = w[a];
    for (let b = 0; b < w.length; b++) v += wa * w[b] * row[b];
  }
  return Math.max(v, 1e-16);
}

function calcDivRatio(subCov, w) {
  let wSig = 0;
  for (let a = 0; a < w.length; a++) wSig += w[a] * Math.sqrt(Math.max(subCov[a][a], 1e-16));
  return wSig / Math.sqrt(calcPortVar(subCov, w));
}

// ==================== Subset Selection (K out of N) ====================

function selectHedgeSubset(items, cov, corr, pca, strategy, K, wCap, anchorIdx) {
  const n = items.length;
  const effK = clamp(K, 2, n);
  const hasAnchor = Number.isInteger(anchorIdx) && anchorIdx >= 0 && anchorIdx < n;

  // Helper: evaluate candidate subset (lower score is better)
  function evalSubset(cand, fast = true) {
    const sc = subsetCov(cov, cand);
    const iters = fast ? 36 : 200;
    const tol = fast ? 1e-6 : 1e-8;
    let w;
    if (strategy === "erc") {
      w = solveErcWeights(sc, wCap, iters, hasAnchor, tol);
      return { w, score: calcPortVar(sc, w) };
    }
    if (strategy === "max_div") {
      w = solveMaxDivWeights(sc, wCap, iters, hasAnchor, tol);
      // Maximize DR (so minimize -DR)
      return { w, score: -calcDivRatio(sc, w) };
    }
    w = solveMinVolWeights(sc, wCap, iters, hasAnchor, tol);
    return { w, score: calcPortVar(sc, w) };
  }

  let sel;
  if (strategy === "pca_ortho") {
    // Spread across PC2, PC3, PC4 orthogonal risk space (normalized by sqrt(lambda))
    const dims = Math.min(4, pca.eig.length);
    const startPc = dims >= 3 ? 1 : 0; // use PC2..PC4 when available so we maximize style orthogonality!
    const coords = items.map((_, i) => {
      const c = [];
      for (let d = startPc; d < Math.min(startPc + 3, dims); d++) {
        c.push(pca.eig[d].vec[i] * Math.sqrt(Math.max(pca.eig[d].val, 1e-6)));
      }
      return c;
    });
    const distPca = (i, j) => {
      let s = 0;
      for (let d = 0; d < coords[i].length; d++) {
        const diff = coords[i][d] - coords[j][d];
        s += diff * diff;
      }
      return Math.sqrt(s);
    };

    // Start from anchor or lowest-vol industry
    let first = hasAnchor ? anchorIdx : 0;
    if (!hasAnchor) {
      for (let i = 1; i < n; i++) if (cov[i][i] < cov[first][first]) first = i;
    }
    sel = [first];
    while (sel.length < effK) {
      let bestC = -1, bestMetric = -Infinity;
      for (let c = 0; c < n; c++) {
        if (sel.includes(c)) continue;
        let minD = Infinity;
        for (const sIdx of sel) minD = Math.min(minD, distPca(c, sIdx));
        // Mild preference for lower single-industry vol when PCA distance ties
        const volPenalty = Math.sqrt(cov[c][c]) * 4.0;
        const metric = minD - volPenalty * 0.15;
        if (metric > bestMetric) {
          bestMetric = metric;
          bestC = c;
        }
      }
      if (bestC === -1) break;
      sel.push(bestC);
    }
    const sc = subsetCov(cov, sel);
    const w = solveErcWeights(sc, wCap, 220, hasAnchor);
    return { sel, w };
  }

  // Greedy forward selection for min_vol / erc / max_div
  let startIdx = hasAnchor ? anchorIdx : 0;
  if (!hasAnchor) {
    if (strategy === "max_div") {
      // Pick industry with lowest average correlation
      let bestAvg = Infinity;
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let j = 0; j < n; j++) if (i !== j) sum += corr[i][j];
        if (sum < bestAvg) { bestAvg = sum; startIdx = i; }
      }
    } else {
      for (let i = 1; i < n; i++) if (cov[i][i] < cov[startIdx][startIdx]) startIdx = i;
    }
  }

  const inSel = new Uint8Array(n);
  inSel[startIdx] = 1;
  sel = [startIdx];
  while (sel.length < effK) {
    let bestC = -1, bestScore = Infinity;
    const cand = sel.concat(-1);
    const lastPos = cand.length - 1;
    for (let c = 0; c < n; c++) {
      if (inSel[c]) continue;
      cand[lastPos] = c;
      const { score } = evalSubset(cand, true);
      if (score < bestScore) { bestScore = score; bestC = c; }
    }
    if (bestC === -1) break;
    sel.push(bestC);
    inSel[bestC] = 1;
  }

  // 1-swap local refinement (never swap index 0 if anchored)
  const swapStart = hasAnchor ? 1 : 0;
  let curScore = evalSubset(sel, true).score;
  const swapCand = sel.slice();
  for (let pass = 0; pass < 2; pass++) {
    let improved = false;
    for (let pos = swapStart; pos < sel.length; pos++) {
      const oldIdx = sel[pos];
      for (let c = 0; c < n; c++) {
        if (inSel[c]) continue;
        swapCand[pos] = c;
        const { score } = evalSubset(swapCand, true);
        if (score < curScore - 1e-10) {
          inSel[sel[pos]] = 0;
          sel[pos] = c;
          inSel[c] = 1;
          curScore = score;
          improved = true;
        }
      }
      swapCand[pos] = sel[pos];
    }
    if (!improved) break;
  }

  const finalRes = evalSubset(sel, false);
  return { sel, w: finalRes.w };
}

// ==================== Portfolio Backtest & Diagnostics ====================

function backtestPortfolio(ctx, cov, corr, R, validRows, sel, w) {
  const periodsPerYear = STATE.industry.freq === "weekly" ? 52 : 252;
  const M = validRows.length;
  const k = sel.length;
  const benchRets = ctx.benchmark?.returns || [];

  const portNav = [100];
  const ewNav = [100];
  const benchNav = [100];
  const btDates = [ctx.dates[Math.max(0, (validRows[0] ?? 1) - 1)] || ctx.dates[0]];
  const portRets = [];
  const benchSlice = [];

  for (let t = 0; t < M; t++) {
    let rp = 0;
    let rew = 0;
    for (let a = 0; a < k; a++) {
      const rVal = R[sel[a]][t];
      rp += w[a] * rVal;
      rew += rVal / k;
    }
    const rawIdx = validRows[t];
    const rb = Number.isFinite(benchRets[rawIdx]) ? benchRets[rawIdx] : 0;
    portRets.push(rp);
    benchSlice.push(rb);
    portNav.push(portNav[portNav.length - 1] * Math.max(1 + rp, 1e-6));
    ewNav.push(ewNav[ewNav.length - 1] * Math.max(1 + rew, 1e-6));
    benchNav.push(benchNav[benchNav.length - 1] * Math.max(1 + rb, 1e-6));
    btDates.push(ctx.dates[rawIdx] || "");
  }

  function seriesMetrics(nav, rets) {
    const nObs = rets.length;
    if (nObs < 2) return { periodRet: 0, annRet: 0, annVol: 0, maxDd: 0, ddSeries: nav.map(() => 0), sharpeLike: 0 };
    const mean = rets.reduce((s, x) => s + x, 0) / nObs;
    const variance = rets.reduce((s, x) => s + (x - mean) ** 2, 0) / (nObs - 1);
    const annVol = Math.sqrt(Math.max(variance, 0) * periodsPerYear) * 100;
    const totalRet = nav[nav.length - 1] / nav[0] - 1;
    const years = nObs / periodsPerYear;
    const annRet = years > 0.12 && 1 + totalRet > 0 ? ((1 + totalRet) ** (1 / years) - 1) * 100 : totalRet * 100;
    let peak = nav[0];
    let maxDd = 0;
    const ddSeries = nav.map(v => {
      if (v > peak) peak = v;
      const dd = peak > 0 ? (v / peak - 1) * 100 : 0;
      if (dd < maxDd) maxDd = dd;
      return dd;
    });
    const sharpeLike = annVol > 1e-6 ? annRet / annVol : 0;
    return { periodRet: totalRet * 100, annRet, annVol, maxDd, ddSeries, sharpeLike };
  }

  const pStats = seriesMetrics(portNav, portRets);
  const bStats = seriesMetrics(benchNav, benchSlice);
  const ewStats = seriesMetrics(ewNav, portRets.map((_, t) => {
    let s = 0;
    for (let a = 0; a < k; a++) s += R[sel[a]][t] / k;
    return s;
  }));

  const sc = subsetCov(cov, sel);
  const pVar = calcPortVar(sc, w);
  const divRatio = calcDivRatio(sc, w);
  const effN = 1 / (w.reduce((s, x) => s + x * x, 0) || 1);

  // Per-constituent risk contribution & intra-basket avg correlation
  const riskContribPct = [];
  const intraCorr = [];
  let sumPairCorr = 0, pairCnt = 0;
  for (let a = 0; a < k; a++) {
    let mrc = 0;
    for (let b = 0; b < k; b++) mrc += sc[a][b] * w[b];
    riskContribPct.push((w[a] * mrc / pVar) * 100);

    let scorr = 0;
    for (let b = 0; b < k; b++) {
      if (a === b) continue;
      const rc = corr[sel[a]][sel[b]];
      scorr += rc;
      if (b > a) { sumPairCorr += rc; pairCnt++; }
    }
    intraCorr.push(k > 1 ? scorr / (k - 1) : 0);
  }
  const avgIntraCorr = pairCnt ? sumPairCorr / pairCnt : 0;

  return {
    btDates,
    portNav,
    ewNav,
    benchNav,
    pStats,
    bStats,
    ewStats,
    divRatio,
    effN,
    avgIntraCorr,
    riskContribPct,
    intraCorr,
    volReductionPct: bStats.annVol > 1e-6 ? (pStats.annVol / bStats.annVol - 1) * 100 : 0,
    ddReductionPp: pStats.maxDd - bStats.maxDd // positive means smaller drawdown (e.g. -11 - (-23) = +12pp)
  };
}

// ==================== Rendering: PCA Scree & Quadrant Plot ====================

function renderPcaScreeSvg(pca) {
  const svg = document.getElementById("ind-pca-scree-svg");
  const wrap = document.getElementById("ind-pca-scree-wrap");
  if (!svg || !pca) return;

  const W = Math.max(440, Math.round(wrap?.clientWidth || 520));
  const H = 228;
  const pad = { top: 24, right: 44, bottom: 28, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const m = Math.min(8, pca.varShares.length);
  const bars = pca.varShares.slice(0, m).map(v => v * 100);
  const cums = pca.cumShares.slice(0, m).map(v => v * 100);
  const maxBar = Math.max(60, Math.ceil(Math.max(...bars) / 10) * 10);

  const slotW = plotW / m;
  const barW = Math.min(34, slotW * 0.56);
  const xCenter = (i) => pad.left + (i + 0.5) * slotW;
  const yBar = (v) => pad.top + ((maxBar - v) / maxBar) * plotH;
  const yCum = (v) => pad.top + ((100 - v) / 100) * plotH;

  let html = "";
  for (const pct of [0, 25, 50, 75, 100]) {
    const y = yCum(pct);
    html += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#e5e7eb" stroke-dasharray="2,3" />`;
    html += `<text x="${(W - pad.right + 5).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" font-size="10" fill="#64748b">${pct}%</text>`;
  }
  // 80% cumulative reference line
  const y80 = yCum(80);
  html += `<line x1="${pad.left}" y1="${y80.toFixed(1)}" x2="${W - pad.right}" y2="${y80.toFixed(1)}" stroke="#d97706" stroke-width="1" stroke-dasharray="4,3" />`;
  html += `<text x="${(W - pad.right - 4).toFixed(1)}" y="${(y80 - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#b45309">80% 累计阈值</text>`;

  // Left axis ticks (individual %)
  for (let k = 0; k <= 3; k++) {
    const val = (maxBar * k) / 3;
    const y = yBar(val);
    html += `<text x="${pad.left - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#6b7280">${val.toFixed(0)}%</text>`;
  }

  // Bars
  for (let i = 0; i < m; i++) {
    const cx = xCenter(i);
    const y = yBar(bars[i]);
    const bh = Math.max(1, pad.top + plotH - y);
    const fill = i === 0 ? "#334155" : i === 1 ? "#0f766e" : i === 2 ? "#b91c1c" : "#94a3b8";
    html += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${fill}" opacity="0.86" />`;
    html += `<text x="${cx.toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="${fill}">${bars[i].toFixed(1)}%</text>`;
    html += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#334155">PC${i + 1}</text>`;
  }

  // Cumulative line
  let lineD = "";
  for (let i = 0; i < m; i++) {
    lineD += (i ? "L" : "M") + xCenter(i).toFixed(1) + "," + yCum(cums[i]).toFixed(1);
  }
  html += `<path d="${lineD}" fill="none" stroke="#d97706" stroke-width="2" />`;
  for (let i = 0; i < m; i++) {
    const cx = xCenter(i);
    const cy = yCum(cums[i]);
    html += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#ffffff" stroke="#d97706" stroke-width="1.8" />`;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = html;

  // Render PC1~PC3 text summary below scree chart
  const sumEl = document.getElementById("ind-pca-factors");
  if (sumEl) {
    sumEl.innerHTML = `
      <div class="ind-pca-meta-bar">
        <span>有效独立因子数 (ENB) <strong class="mono">${pca.enb.toFixed(2)}</strong></span>
        <span>解释 80% 波动需 <strong class="mono">${pca.pc80Count}</strong> 个主成分</span>
      </div>
      ${pca.pcSummaries.map(pc => `
        <div class="ind-pca-factor-row">
          <span class="ind-pca-badge pc-${pc.k}">PC${pc.k} · ${pc.sharePct.toFixed(1)}%</span>
          <span class="ind-pca-poles">
            <span class="pole-pos">正向：${pc.pos.map(x => `${esc(x.name)}(+${x.load.toFixed(2)})`).join("、")}</span>
            <span class="pole-sep">vs</span>
            <span class="pole-neg">负向：${pc.neg.map(x => `${esc(x.name)}(${x.load.toFixed(2)})`).join("、")}</span>
          </span>
        </div>
      `).join("")}
    `;
  }
}

function renderPcaBiplotSvg(ctx, pca, selSet) {
  const svg = document.getElementById("ind-pca-biplot-svg");
  const tip = document.getElementById("ind-pca-biplot-tip");
  const wrap = document.getElementById("ind-pca-biplot-wrap");
  if (!svg || !pca || pca.eig.length < 2) return;

  const plane = STATE.industry.pcaPlane || "pc23";
  const axX = plane === "pc12" || pca.eig.length < 3 ? 0 : 1;
  const axY = plane === "pc12" || pca.eig.length < 3 ? 1 : 2;
  const vx = pca.eig[axX].vec;
  const vy = pca.eig[axY].vec;

  const W = Math.max(440, Math.round(wrap?.clientWidth || 520));
  const H = 312;
  const pad = { top: 22, right: 26, bottom: 32, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  let minX = Math.min(...vx, -0.05), maxX = Math.max(...vx, 0.05);
  let minY = Math.min(...vy, -0.05), maxY = Math.max(...vy, 0.05);
  const sx = Math.max(maxX - minX, 0.2);
  const sy = Math.max(maxY - minY, 0.2);
  minX -= sx * 0.14; maxX += sx * 0.14;
  minY -= sy * 0.14; maxY += sy * 0.14;

  const xOf = (v) => pad.left + ((v - minX) / (maxX - minX)) * plotW;
  const yOf = (v) => pad.top + ((maxY - v) / (maxY - minY)) * plotH;

  let html = "";
  // Zero cross axes
  if (0 >= minX && 0 <= maxX) {
    const x0 = xOf(0);
    html += `<line x1="${x0.toFixed(1)}" y1="${pad.top}" x2="${x0.toFixed(1)}" y2="${H - pad.bottom}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3" />`;
  }
  if (0 >= minY && 0 <= maxY) {
    const y0 = yOf(0);
    html += `<line x1="${pad.left}" y1="${y0.toFixed(1)}" x2="${W - pad.right}" y2="${y0.toFixed(1)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3" />`;
  }
  // Frame
  html += `<rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="none" stroke="#e5e7eb" />`;
  // Axis titles
  html += `<text x="${(pad.left + plotW / 2).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569">PC${axX + 1} 载荷（解释 ${(pca.varShares[axX] * 100).toFixed(1)}%）</text>`;
  html += `<text x="13" y="${(pad.top + plotH / 2).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569" transform="rotate(-90 13 ${(pad.top + plotH / 2).toFixed(1)})">PC${axY + 1} 载荷（${(pca.varShares[axY] * 100).toFixed(1)}%）</text>`;

  // Draw non-selected points first, then selected points on top
  const pts = ctx.items.map((ind, i) => ({
    i,
    ind,
    x: xOf(vx[i]),
    y: yOf(vy[i]),
    lx: vx[i],
    ly: vy[i],
    color: GROUP_COLORS[ind.sector_group] || "#475569",
    isSel: selSet.has(i)
  }));

  for (const pt of pts.filter(p => !p.isSel)) {
    html += `<circle class="pca-dot" data-idx="${pt.i}" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.5" fill="${pt.color}" opacity="0.58" style="cursor:pointer;" />`;
  }
  // Label extreme non-selected dots lightly if not crowded, plus all selected dots boldly
  const drawnLabels = [];
  const canPlace = (x, y) => !drawnLabels.some(l => Math.abs(l.x - x) < 42 && Math.abs(l.y - y) < 13);

  for (const pt of pts.filter(p => p.isSel)) {
    html += `<circle class="pca-dot is-sel" data-idx="${pt.i}" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="7.5" fill="${pt.color}" stroke="#0f172a" stroke-width="2" style="cursor:pointer;" />`;
    const lx = pt.x + (pt.x > W - 95 ? -10 : 10);
    const anchor = pt.x > W - 95 ? "end" : "start";
    let ly = pt.y + 3.5;
    for (const prev of drawnLabels) {
      if (Math.abs(prev.x - lx) < 52 && Math.abs(prev.y - ly) < 13) {
        ly = prev.y + (ly >= prev.y ? 13 : -13);
      }
    }
    drawnLabels.push({ x: lx, y: ly });
    html += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="700" fill="#0f172a" pointer-events="none">${esc(pt.ind.name)}</text>`;
  }

  // Light labels for prominent extreme industries (not selected)
  const extremes = pts.filter(p => !p.isSel).sort((a, b) => (b.lx * b.lx + b.ly * b.ly) - (a.lx * a.lx + a.ly * a.ly));
  for (const pt of extremes.slice(0, 12)) {
    if (!canPlace(pt.x, pt.y)) continue;
    drawnLabels.push({ x: pt.x, y: pt.y });
    const lx = pt.x + (pt.x > W - 85 ? -7 : 7);
    const anchor = pt.x > W - 85 ? "end" : "start";
    html += `<text x="${lx.toFixed(1)}" y="${(pt.y + 3).toFixed(1)}" text-anchor="${anchor}" font-size="9.8" fill="#64748b" pointer-events="none">${esc(pt.ind.name)}</text>`;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = html;

  svg.onmousemove = (e) => {
    const dot = e.target.closest(".pca-dot");
    if (!dot || !tip || !wrap) {
      if (tip) tip.style.display = "none";
      return;
    }
    const idx = Number(dot.dataset.idx);
    const pt = pts[idx];
    if (!pt) return;
    tip.innerHTML = `
      <div class="tt-date">${esc(pt.ind.name)}（${esc(pt.ind.sector_group)}）${pt.isSel ? " · ★ 已入选对冲组合" : ""}</div>
      <div class="tt-row"><span>PC${axX + 1} / PC${axY + 1} 载荷</span><strong>${pt.lx >= 0 ? "+" : ""}${pt.lx.toFixed(3)} / ${pt.ly >= 0 ? "+" : ""}${pt.ly.toFixed(3)}</strong></div>
      <div class="tt-row"><span>年化波动 / 对全A Beta</span><strong>${fmtNum(pt.ind.ann_vol_pct, 1)}% / ${fmtNum(pt.ind.beta_all_a, 2)}</strong></div>
      <div class="tt-row"><span>区间涨跌 / 最大回撤</span><strong>${fmtPct(pt.ind.period_return_pct, 1, true)} / ${fmtNum(pt.ind.max_dd_pct, 1)}%</strong></div>
    `;
    tip.style.display = "block";
    const rect = wrap.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const tw = tip.offsetWidth || 210;
    tip.style.left = `${px + tw + 16 > rect.width ? Math.max(8, px - tw - 12) : px + 12}px`;
    tip.style.top = `${clamp(py - 18, 6, Math.max(6, rect.height - 95))}px`;
  };
  svg.onmouseleave = () => {
    if (tip) tip.style.display = "none";
  };
}

// ==================== Rendering: Hedge Portfolio Backtest & Table ====================

function renderHedgeBacktestSvg(bt) {
  const svg = document.getElementById("ind-hedge-bt-svg");
  const tip = document.getElementById("ind-hedge-bt-tip");
  const wrap = document.getElementById("ind-hedge-bt-wrap");
  if (!svg || !bt || !bt.btDates.length) return;

  const isDd = STATE.industry.hedgeChartMode === "dd";
  const dates = bt.btDates;
  const sPort = isDd ? bt.pStats.ddSeries : bt.portNav;
  const sEw = isDd ? bt.ewStats.ddSeries : bt.ewNav;
  const sBench = isDd ? bt.bStats.ddSeries : bt.benchNav;
  const n = dates.length;

  const W = Math.max(440, Math.round(wrap?.clientWidth || 540));
  const H = 266;
  const pad = { top: 20, right: 64, bottom: 28, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  let minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    for (const v of [sPort[i], sEw[i], sBench[i]]) {
      if (Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }
  if (isDd) {
    maxV = 0;
    minV = Math.min(minV, -5);
    minV *= 1.08;
  } else {
    const sp = Math.max(maxV - minV, 8);
    minV -= sp * 0.08;
    maxV += sp * 0.08;
  }

  const xOf = (i) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const yOf = (v) => pad.top + ((maxV - v) / Math.max(maxV - minV, 1e-6)) * plotH;

  const buildPath = (arr) => {
    const len = arr.length;
    const maxBuckets = 260;
    if (len <= maxBuckets * 2) {
      return arr.map((v, i) => (i ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join("");
    }
    let d = "";
    const emit = (idx, val) => {
      d += (d ? "L" : "M") + xOf(idx).toFixed(1) + "," + yOf(val).toFixed(1);
    };
    const step = len / maxBuckets;
    for (let b = 0; b < maxBuckets; b++) {
      const s = Math.floor(b * step);
      const e = Math.min(len, Math.floor((b + 1) * step));
      let minI = s, maxI = s, minY = arr[s], maxY = arr[s];
      for (let i = s + 1; i < e; i++) {
        const v = arr[i];
        if (v < minY) { minY = v; minI = i; }
        if (v > maxY) { maxY = v; maxI = i; }
      }
      if (minI === maxI) emit(minI, minY);
      else if (minI < maxI) { emit(minI, minY); emit(maxI, maxY); }
      else { emit(maxI, maxY); emit(minI, minY); }
    }
    return d;
  };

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

  // Drawdown shading for portfolio vs benchmark
  if (isDd) {
    const y0 = yOf(0);
    const areaB = `M${xOf(0).toFixed(1)},${y0.toFixed(1)} ` + sBench.map((v, i) => `L${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") + ` L${xOf(n - 1).toFixed(1)},${y0.toFixed(1)} Z`;
    const areaP = `M${xOf(0).toFixed(1)},${y0.toFixed(1)} ` + sPort.map((v, i) => `L${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") + ` L${xOf(n - 1).toFixed(1)},${y0.toFixed(1)} Z`;
    html += `<path d="${areaB}" fill="rgba(148,163,184,0.16)" />`;
    html += `<path d="${areaP}" fill="rgba(15,118,110,0.16)" />`;
  }

  const xTickIdxs = [0, Math.floor((n - 1) * 0.33), Math.floor((n - 1) * 0.67), n - 1];
  for (const idx of xTickIdxs) {
    const x = xOf(idx);
    html += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${idx === 0 ? "start" : idx === n - 1 ? "end" : "middle"}" font-size="10.5" fill="#6b7280">${esc((dates[idx] || "").slice(0, 7))}</text>`;
  }

  // End callout labels
  const ends = [
    { val: sPort[n - 1], txt: isDd ? `${bt.pStats.maxDd.toFixed(1)}%` : fmtPct(bt.pStats.periodRet, 1, true), color: "#0f766e" },
    { val: sEw[n - 1], txt: isDd ? `${bt.ewStats.maxDd.toFixed(1)}%` : fmtPct(bt.ewStats.periodRet, 1, true), color: "#d97706" },
    { val: sBench[n - 1], txt: isDd ? `${bt.bStats.maxDd.toFixed(1)}%` : fmtPct(bt.bStats.periodRet, 1, true), color: "#64748b" }
  ].map(e => ({ ...e, y: yOf(e.val) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) {
    if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${html}
    <path d="${buildPath(sBench)}" fill="none" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4,3" />
    <path d="${buildPath(sEw)}" fill="none" stroke="#d97706" stroke-width="1.5" stroke-dasharray="3,2" />
    <path d="${buildPath(sPort)}" fill="none" stroke="#0f766e" stroke-width="2.2" />
    ${ends.map(e => `<text x="${(W - pad.right + 5).toFixed(1)}" y="${(e.y + 3.5).toFixed(1)}" font-size="10.5" font-weight="600" fill="${e.color}">${e.txt}</text>`).join("")}
    <line id="ind-hbt-xhair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="#475569" stroke-width="1" stroke-dasharray="2,2" visibility="hidden" />
    <rect id="ind-hbt-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
  `;

  const hit = svg.querySelector("#ind-hbt-hit");
  const xhair = svg.querySelector("#ind-hbt-xhair");
  if (hit && xhair && tip && wrap) {
    hit.onmousemove = (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const idx = Math.round(clamp((relX - pad.left) / plotW, 0, 1) * (n - 1));
      const x = xOf(idx);
      xhair.setAttribute("x1", x.toFixed(1));
      xhair.setAttribute("x2", x.toFixed(1));
      xhair.setAttribute("visibility", "visible");

      tip.innerHTML = `
        <div class="tt-date">${esc(dates[idx])}（${isDd ? "水下回撤" : "归一化净值"}）</div>
        <div class="tt-row"><span style="color:#0f766e">对冲优化组合</span><strong>${isDd ? fmtPct(sPort[idx], 2) : `${fmtNum(sPort[idx], 1)} (${fmtPct(sPort[idx] - 100, 1, true)})`}</strong></div>
        <div class="tt-row"><span style="color:#d97706">入选行业等权</span><strong>${isDd ? fmtPct(sEw[idx], 2) : `${fmtNum(sEw[idx], 1)} (${fmtPct(sEw[idx] - 100, 1, true)})`}</strong></div>
        <div class="tt-row"><span style="color:#64748b">全A市值加权</span><strong>${isDd ? fmtPct(sBench[idx], 2) : `${fmtNum(sBench[idx], 1)} (${fmtPct(sBench[idx] - 100, 1, true)})`}</strong></div>
      `;
      tip.style.display = "block";
      const px = e.clientX - wrap.getBoundingClientRect().left;
      const tw = tip.offsetWidth || 195;
      tip.style.left = `${px + tw + 16 > wrap.clientWidth ? Math.max(8, px - tw - 12) : px + 12}px`;
      tip.style.top = "10px";
    };
    hit.onmouseleave = () => {
      xhair.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    };
  }
}

function renderHedgePortfolioPanel(ctx, pca, sel, w, bt) {
  // Populate anchor selector
  const anchorSel = document.getElementById("ind-hedge-anchor");
  if (anchorSel) {
    const opts = `<option value="">自动最优（全市场寻优）</option>` +
      ctx.items
        .slice()
        .sort((a, b) => (b.total_mcap || 0) - (a.total_mcap || 0))
        .map(x => `<option value="${esc(x.code)}">锚定：${esc(x.name)} (${esc(x.sector_group)})</option>`)
        .join("");
    anchorSel.innerHTML = opts;
    anchorSel.value = ctx.codeToIdx.has(STATE.industry.hedgeAnchor) ? STATE.industry.hedgeAnchor : "";
  }

  // 4 Hedge KPIs
  const k1 = document.getElementById("ind-hkpi1-val");
  const k1p = document.getElementById("ind-hkpi1-pill");
  const k1m = document.getElementById("ind-hkpi1-meta");
  if (k1) {
    k1.textContent = `${bt.pStats.annVol.toFixed(2)}%`;
    if (k1p) {
      k1p.className = `status-pill ${bt.volReductionPct <= -15 ? "pill-pass" : "pill-mid"}`;
      k1p.textContent = `较全A ${bt.volReductionPct >= 0 ? "+" : ""}${bt.volReductionPct.toFixed(1)}%`;
    }
    if (k1m) k1m.textContent = `全A波动 ${bt.bStats.annVol.toFixed(2)}% · 入选等权 ${bt.ewStats.annVol.toFixed(2)}%`;
  }

  const k2 = document.getElementById("ind-hkpi2-val");
  const k2p = document.getElementById("ind-hkpi2-pill");
  const k2m = document.getElementById("ind-hkpi2-meta");
  if (k2) {
    k2.textContent = `${bt.pStats.maxDd.toFixed(1)}%`;
    if (k2p) {
      k2p.className = `status-pill ${bt.ddReductionPp > 0 ? "pill-pass" : "pill-hot"}`;
      k2p.textContent = bt.ddReductionPp >= 0 ? `回撤收窄 ${bt.ddReductionPp.toFixed(1)}pp` : `回撤扩大 ${Math.abs(bt.ddReductionPp).toFixed(1)}pp`;
    }
    if (k2m) k2m.textContent = `全A最大回撤 ${bt.bStats.maxDd.toFixed(1)}% · 入选等权 ${bt.ewStats.maxDd.toFixed(1)}%`;
  }

  const k3 = document.getElementById("ind-hkpi3-val");
  const k3p = document.getElementById("ind-hkpi3-pill");
  const k3m = document.getElementById("ind-hkpi3-meta");
  if (k3) {
    k3.textContent = `${bt.pStats.sharpeLike.toFixed(2)}`;
    if (k3p) {
      const better = bt.pStats.sharpeLike >= bt.bStats.sharpeLike;
      k3p.className = `status-pill ${better ? "pill-pass" : "pill-mid"}`;
      k3p.textContent = `全A ${bt.bStats.sharpeLike.toFixed(2)}`;
    }
    if (k3m) k3m.textContent = `年化收益 ${fmtPct(bt.pStats.annRet, 1, true)} · 区间 ${fmtPct(bt.pStats.periodRet, 1, true)}`;
  }

  const k4 = document.getElementById("ind-hkpi4-val");
  const k4p = document.getElementById("ind-hkpi4-pill");
  const k4m = document.getElementById("ind-hkpi4-meta");
  if (k4) {
    k4.textContent = `${bt.divRatio.toFixed(2)}x`;
    if (k4p) {
      k4p.className = `status-pill ${bt.divRatio >= 1.25 ? "pill-pass" : "pill-mid"}`;
      k4p.textContent = `组内均 r = ${bt.avgIntraCorr.toFixed(2)}`;
    }
    if (k4m) k4m.textContent = `有效持仓数 ${bt.effN.toFixed(2)} / ${sel.length} · DR 越高对冲降波越强`;
  }

  // Constituents allocation table
  const tbody = document.getElementById("ind-hedge-tbody");
  if (tbody) {
    const rows = sel.map((idx, pos) => {
      const ind = ctx.items[idx];
      const pc2 = pca.eig[1]?.vec[idx] ?? 0;
      const pc3 = pca.eig[2]?.vec[idx] ?? 0;
      const roleTag = Math.abs(pc2) >= Math.abs(pc3)
        ? (pc2 >= 0 ? `PC2正(+${pc2.toFixed(2)})` : `PC2负(${pc2.toFixed(2)})`)
        : (pc3 >= 0 ? `PC3正(+${pc3.toFixed(2)})` : `PC3负(${pc3.toFixed(2)})`);
      return {
        idx,
        ind,
        weightPct: w[pos] * 100,
        riskPct: bt.riskContribPct[pos],
        intraCorr: bt.intraCorr[pos],
        roleTag,
        isAnchor: STATE.industry.hedgeAnchor === ind.code
      };
    }).sort((a, b) => b.weightPct - a.weightPct);

    tbody.innerHTML = rows.map(r => `
      <tr class="ind-hedge-row" data-code="${esc(r.ind.code)}" title="点击锚定该行业重新寻优">
        <td>
          <strong>${esc(r.ind.name)}</strong>
          ${r.isAnchor ? `<span class="ind-anchor-badge">锚</span>` : ""}
        </td>
        <td><span class="ind-group-tag">${esc(r.ind.sector_group)}</span></td>
        <td class="right mono">
          <div class="ind-w-bar-wrap">
            <span class="ind-w-bar"><i style="width:${clamp(r.weightPct * 1.8, 4, 100).toFixed(1)}%"></i></span>
            <strong>${r.weightPct.toFixed(1)}%</strong>
          </div>
        </td>
        <td class="right mono">${fmtNum(r.ind.ann_vol_pct, 1)}%</td>
        <td class="right mono">${r.riskPct.toFixed(1)}%</td>
        <td class="right mono ${r.intraCorr <= 0.15 ? "down" : ""}">${r.intraCorr >= 0 ? "+" : ""}${r.intraCorr.toFixed(2)}</td>
        <td class="right mono"><span class="ind-pc-tag">${r.roleTag}</span></td>
      </tr>
    `).join("");
  }

  renderHedgeBacktestSvg(bt);
}

// ==================== Public Controller ====================

export function syncIndustryPcaControls() {
  const st = STATE.industry;
  document.querySelectorAll("#seg-ind-pca-plane button").forEach(b => b.classList.toggle("active", b.dataset.val === st.pcaPlane));
  document.querySelectorAll("#seg-ind-hedge-strat button").forEach(b => b.classList.toggle("active", b.dataset.val === st.hedgeStrategy));
  document.querySelectorAll("#seg-ind-hedge-k button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === st.hedgeK));
  document.querySelectorAll("#seg-ind-hedge-cap button").forEach(b => b.classList.toggle("active", String(b.dataset.val) === String(st.hedgeCap)));
  document.querySelectorAll("#seg-ind-hedge-chart button").forEach(b => b.classList.toggle("active", b.dataset.val === st.hedgeChartMode));
}

function buildBaseFromPrecomputed(ctx) {
  const an = ctx.analytics;
  const order = ctx.order;
  const items = ctx.items;
  const n = items.length;
  if (!an || !Array.isArray(order) || order.length !== n || !Array.isArray(an.cov) || !Array.isArray(an.raw_corr) || !Array.isArray(an.pca?.eig)) {
    return null;
  }

  const cov = new Array(n);
  const corr = new Array(n);
  for (let i = 0; i < n; i++) {
    const oi = order[i];
    const covRow = new Float64Array(n);
    const corrRow = new Float64Array(n);
    const srcCov = an.cov[oi];
    const srcCorr = an.raw_corr[oi];
    for (let j = 0; j < n; j++) {
      const oj = order[j];
      covRow[j] = srcCov[oj];
      corrRow[j] = srcCorr[oj];
    }
    cov[i] = covRow;
    corr[i] = corrRow;
  }

  const eig = an.pca.eig.map(e => ({
    val: e.val,
    vec: order.map(oi => e.vec[oi])
  }));
  const varShares = an.pca.varShares || [];
  const cumShares = an.pca.cumShares || [];
  const pcSummaries = [];
  for (let k = 0; k < Math.min(3, eig.length); k++) {
    const v = eig[k].vec;
    const ranked = items.map((ind, i) => ({ name: ind.name, load: v[i] })).sort((a, b) => b.load - a.load);
    pcSummaries.push({
      k: k + 1,
      sharePct: (varShares[k] || 0) * 100,
      cumPct: (cumShares[k] || 0) * 100,
      theme: k === 0 ? "全市场共同因子 (Beta)" : (k === 1 ? "核心风格分化轴" : "次级板块轮动轴"),
      pos: ranked.slice(0, 3),
      neg: ranked.slice(-3).reverse()
    });
  }

  // Build validRows & R directly from ordRawSeries (indices 1..rawLen-1 are all valid in precomputed views)
  const rawLen = ctx.ordRawSeries[0]?.length || 0;
  const M = Math.max(0, rawLen - 1);
  const validRows = new Array(M);
  for (let k = 0; k < M; k++) validRows[k] = k + 1;
  const R = ctx.ordRawSeries.map(src => src.subarray(1));

  return {
    validRows,
    M,
    R,
    cov,
    corr,
    pca: {
      eig,
      varShares,
      cumShares,
      enb: an.pca.enb,
      pc80Count: an.pca.pc80Count,
      pcSummaries
    }
  };
}

export function renderIndustryPcaSection(ctx) {
  _lastCtx = ctx;
  if (!ctx || !ctx.items || ctx.items.length < 3) return;
  syncIndustryPcaControls();

  // Stage 1 cache: Cov/Corr + PCA only depend on (data meta, item codes)
  const baseKey = ctx.items.map(x => x.code).join(",");
  let base;
  let baseChanged = false;
  if (_pcaBaseCache.metaRef === ctx.meta && _pcaBaseCache.key === baseKey && _pcaBaseCache.val) {
    base = _pcaBaseCache.val;
  } else {
    const pre = buildBaseFromPrecomputed(ctx);
    if (pre && pre.M >= 10) {
      base = { ...pre, hedgeCache: new Map() };
    } else {
      const built = buildCovCorr(ctx.items, ctx.ordRawSeries);
      if (built.M < 10) return;
      const pca = computePcaModel(ctx.items, built.corr);
      base = { ...built, pca, hedgeCache: new Map() };
    }
    _pcaBaseCache = { metaRef: ctx.meta, key: baseKey, val: base };
    baseChanged = true;
  }

  // Stage 2 cache: Hedge subset + backtest keyed by strategy/K/cap/anchor
  const st = STATE.industry;
  const anchorIdx = st.hedgeAnchor && ctx.codeToIdx.has(st.hedgeAnchor) ? ctx.codeToIdx.get(st.hedgeAnchor) : -1;
  const hedgeKey = `${st.hedgeStrategy}|${st.hedgeK}|${st.hedgeCap}|${anchorIdx}`;
  let hedgeRes = base.hedgeCache.get(hedgeKey);
  if (!hedgeRes) {
    const { sel, w } = selectHedgeSubset(
      ctx.items, base.cov, base.corr, base.pca,
      st.hedgeStrategy, st.hedgeK, st.hedgeCap, anchorIdx
    );
    const bt = backtestPortfolio(ctx, base.cov, base.corr, base.R, base.validRows, sel, w);
    hedgeRes = { sel, w, bt };
    base.hedgeCache.set(hedgeKey, hedgeRes);
  }

  const { sel, w, bt } = hedgeRes;
  _lastResult = { ctx, pca: base.pca, sel, w, bt };

  if (baseChanged || !document.getElementById("ind-pca-scree-svg")?.childElementCount) {
    renderPcaScreeSvg(base.pca);
  }
  renderPcaBiplotSvg(ctx, base.pca, new Set(sel));
  renderHedgePortfolioPanel(ctx, base.pca, sel, w, bt);
}

export function exportHedgePortfolioCsv() {
  if (!_lastResult) return;
  const { ctx, sel, w, bt } = _lastResult;
  const st = STATE.industry;
  const headers = ["申万一级行业", "行业代码", "板块", "建议权重(%)", "单行业年化波动(%)", "风险贡献占比(%)", "组合内均相关", "区间涨跌(%)", "最大回撤(%)", "对全ABeta"];
  const rows = sel.map((idx, pos) => {
    const ind = ctx.items[idx];
    return [
      ind.name, ind.code, ind.sector_group,
      Number((w[pos] * 100).toFixed(2)),
      ind.ann_vol_pct,
      Number(bt.riskContribPct[pos].toFixed(2)),
      Number(bt.intraCorr[pos].toFixed(4)),
      ind.period_return_pct,
      ind.max_dd_pct,
      ind.beta_all_a
    ];
  }).sort((a, b) => b[3] - a[3]);
  downloadCsv(
    `sw_l1_hedge_${st.hedgeStrategy}_k${sel.length}_${st.window}_${ctx.meta?.end_date || "latest"}.csv`,
    headers,
    rows
  );
}

export function bindIndustryPcaEvents() {
  const bindSeg = (id, key, parseFn = v => v, fastRender = null) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-val]");
      if (!btn) return;
      const val = parseFn(btn.dataset.val);
      if (STATE.industry[key] === val) return;
      STATE.industry[key] = val;
      syncIndustryPcaControls();
      if (fastRender && _lastResult) {
        fastRender(_lastResult);
      } else if (_lastCtx) {
        renderIndustryPcaSection(_lastCtx);
      }
    });
  };

  bindSeg("seg-ind-pca-plane", "pcaPlane", v => v, (res) => {
    renderPcaBiplotSvg(res.ctx, res.pca, new Set(res.sel));
  });
  bindSeg("seg-ind-hedge-strat", "hedgeStrategy");
  bindSeg("seg-ind-hedge-k", "hedgeK", Number);
  bindSeg("seg-ind-hedge-cap", "hedgeCap");
  bindSeg("seg-ind-hedge-chart", "hedgeChartMode", v => v, (res) => {
    renderHedgeBacktestSvg(res.bt);
  });

  document.getElementById("ind-hedge-anchor")?.addEventListener("change", (e) => {
    STATE.industry.hedgeAnchor = e.target.value || "";
    if (_lastCtx) renderIndustryPcaSection(_lastCtx);
  });

  document.getElementById("btn-ind-hedge-focus")?.addEventListener("click", () => {
    if (!_lastResult || typeof _handlers.onFocusSubset !== "function") return;
    const codes = _lastResult.sel.map(idx => _lastResult.ctx.items[idx].code);
    _handlers.onFocusSubset(codes);
  });

  document.getElementById("btn-ind-hedge-csv")?.addEventListener("click", exportHedgePortfolioCsv);

  document.getElementById("ind-hedge-tbody")?.addEventListener("click", (e) => {
    const tr = e.target.closest("tr.ind-hedge-row[data-code]");
    if (!tr) return;
    const code = tr.dataset.code;
    STATE.industry.hedgeAnchor = STATE.industry.hedgeAnchor === code ? "" : code;
    if (_lastCtx) renderIndustryPcaSection(_lastCtx);
  });
}

export function resizeIndustryPcaCharts() {
  if (STATE.activeTab === "industry" && _lastResult) {
    renderPcaScreeSvg(_lastResult.pca);
    renderPcaBiplotSvg(_lastResult.ctx, _lastResult.pca, new Set(_lastResult.sel));
    renderHedgeBacktestSvg(_lastResult.bt);
  }
}
