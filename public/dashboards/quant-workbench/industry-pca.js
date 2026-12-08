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

function shouldRebalanceDate(prevD, curD, freq) {
  if (!prevD || !curD) return false;
  if (freq === "monthly") {
    return curD.slice(0, 7) !== prevD.slice(0, 7);
  }
  if (freq === "quarterly") {
    const pq = Math.floor((Number(prevD.slice(5, 7)) - 1) / 3);
    const cq = Math.floor((Number(curD.slice(5, 7)) - 1) / 3);
    return prevD.slice(0, 4) !== curD.slice(0, 4) || pq !== cq;
  }
  if (freq === "semiannual") {
    const ph = Number(prevD.slice(5, 7)) <= 6 ? 0 : 1;
    const ch = Number(curD.slice(5, 7)) <= 6 ? 0 : 1;
    return prevD.slice(0, 4) !== curD.slice(0, 4) || ph !== ch;
  }
  if (freq === "annual") {
    return prevD.slice(0, 4) !== curD.slice(0, 4);
  }
  return false;
}

function computeWindowCovCorr(R, startT, endT, idxs = null) {
  const n = idxs ? idxs.length : R.length;
  const len = endT - startT;
  const means = new Float64Array(n);
  for (let a = 0; a < n; a++) {
    const src = R[idxs ? idxs[a] : a];
    let s = 0;
    for (let t = startT; t < endT; t++) s += src[t];
    means[a] = len > 0 ? s / len : 0;
  }
  const cov = new Array(n);
  const corr = new Array(n);
  const stds = new Float64Array(n);
  for (let a = 0; a < n; a++) {
    cov[a] = new Float64Array(n);
    corr[a] = new Float64Array(n);
  }
  const denom = Math.max(1, len - 1);
  for (let a = 0; a < n; a++) {
    const ra = R[idxs ? idxs[a] : a];
    const ma = means[a];
    for (let b = a; b < n; b++) {
      const rb = R[idxs ? idxs[b] : b];
      const mb = means[b];
      let s = 0;
      for (let t = startT; t < endT; t++) s += (ra[t] - ma) * (rb[t] - mb);
      const c = s / denom;
      cov[a][b] = cov[b][a] = c;
    }
    stds[a] = Math.sqrt(Math.max(cov[a][a], 1e-16));
  }
  for (let a = 0; a < n; a++) {
    corr[a][a] = 1;
    const sa = stds[a];
    for (let b = a + 1; b < n; b++) {
      const r = clamp(cov[a][b] / (sa * stds[b]), -1, 1);
      corr[a][b] = corr[b][a] = r;
    }
  }
  return { cov, corr };
}

function solveWeightsForStrategy(subCov, strategy, wCap, hasAnchor) {
  if (strategy === "erc" || strategy === "pca_ortho") {
    return solveErcWeights(subCov, wCap, 140, hasAnchor);
  }
  if (strategy === "max_div") {
    return solveMaxDivWeights(subCov, wCap, 140, hasAnchor);
  }
  return solveMinVolWeights(subCov, wCap, 140, hasAnchor);
}

function calcSeriesMetrics(nav, rets, periodsPerYear) {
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

function finalizeDiagnostics(cov, corr, sel, w, btDates, portNav, ewNav, benchNav, portRets, ewRets, benchSlice, periodsPerYear, extra = {}) {
  const k = sel.length;
  const pStats = calcSeriesMetrics(portNav, portRets, periodsPerYear);
  const bStats = calcSeriesMetrics(benchNav, benchSlice, periodsPerYear);
  const ewStats = calcSeriesMetrics(ewNav, ewRets, periodsPerYear);

  const sc = subsetCov(cov, sel);
  const pVar = calcPortVar(sc, w);
  const divRatio = calcDivRatio(sc, w);
  const effN = 1 / (w.reduce((s, x) => s + x * x, 0) || 1);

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
    ddReductionPp: pStats.maxDd - bStats.maxDd,
    isDynamic: false,
    rebalHistory: [],
    pointRegimes: null,
    rebalCount: 0,
    annTurnoverPct: 0,
    effLookback: 0,
    ...extra
  };
}

function backtestPortfolio(ctx, cov, corr, R, validRows, sel, w, rebalFreq = "semiannual") {
  const periodsPerYear = STATE.industry.freq === "weekly" ? 52 : 252;
  const M = validRows.length;
  const k = sel.length;
  const benchRets = ctx.benchmark?.returns || [];

  const portNav = [100];
  const ewNav = [100];
  const benchNav = [100];
  const btDates = [ctx.dates[Math.max(0, (validRows[0] ?? 1) - 1)] || ctx.dates[0]];
  const portRets = [];
  const ewRets = [];
  const benchSlice = [];

  let curTotal = 100.0;
  let ewTotal = 100.0;
  let curVals = w.map(wi => curTotal * wi);
  let ewVals = sel.map(() => ewTotal / k);
  let rebalCount = 1;
  let totalOneWayTurnover = 0;

  for (let t = 0; t < M; t++) {
    const rawIdx = validRows[t];
    const curD = ctx.dates[rawIdx] || "";
    const prevD = t > 0 ? (ctx.dates[validRows[t - 1]] || "") : "";

    if (t > 0 && shouldRebalanceDate(prevD, curD, rebalFreq)) {
      let l1 = 0;
      if (curTotal > 0) {
        for (let a = 0; a < k; a++) {
          l1 += Math.abs(w[a] - curVals[a] / curTotal);
        }
      }
      totalOneWayTurnover += 0.5 * l1;
      rebalCount += 1;
      for (let a = 0; a < k; a++) {
        curVals[a] = curTotal * w[a];
        ewVals[a] = ewTotal / k;
      }
    }

    let nextTotal = 0;
    let nextEwTotal = 0;
    for (let a = 0; a < k; a++) {
      const mult = Math.max(1 + R[sel[a]][t], 1e-6);
      curVals[a] *= mult;
      ewVals[a] *= mult;
      nextTotal += curVals[a];
      nextEwTotal += ewVals[a];
    }

    const rp = curTotal > 0 ? (nextTotal / curTotal - 1) : 0;
    const rew = ewTotal > 0 ? (nextEwTotal / ewTotal - 1) : 0;
    const rb = Number.isFinite(benchRets[rawIdx]) ? benchRets[rawIdx] : 0;

    curTotal = nextTotal;
    ewTotal = nextEwTotal;
    portRets.push(rp);
    ewRets.push(rew);
    benchSlice.push(rb);
    portNav.push(curTotal);
    ewNav.push(ewTotal);
    benchNav.push(benchNav[benchNav.length - 1] * Math.max(1 + rb, 1e-6));
    btDates.push(curD);
  }

  const years = portRets.length / periodsPerYear;
  const annTurnoverPct = years > 0.15 ? (totalOneWayTurnover / years) * 100 : totalOneWayTurnover * 100;

  return finalizeDiagnostics(
    cov,
    corr,
    sel,
    w,
    btDates,
    portNav,
    ewNav,
    benchNav,
    portRets,
    ewRets,
    benchSlice,
    periodsPerYear,
    {
      isDynamic: false,
      rebalMode: "static",
      rebalFreq,
      rebalCount,
      annTurnoverPct
    }
  );
}

/**
 * Walk-Forward Out-of-Sample Dynamic Rebalancing Backtest (Zero Look-Ahead Bias).
 * - mode === "dyn_weight": keep fixed K industries, dynamically re-optimize weights from trailing lookback window.
 * - mode === "dyn_rotate": dynamically re-select K industries AND re-optimize weights from trailing lookback window.
 */
function backtestDynamicHedge(ctx, base, fixedSel, fixedW, opts) {
  const { strategy, effK, wCap, anchorIdx, rebalMode, rebalFreq, lookbackDays } = opts;
  const isWeekly = STATE.industry.freq === "weekly";
  const periodsPerYear = isWeekly ? 52 : 252;
  const R = base.R;
  const validRows = base.validRows;
  const M = validRows.length;
  const n = ctx.items.length;
  const hasAnchor = Number.isInteger(anchorIdx) && anchorIdx >= 0 && anchorIdx < n;

  const targetLookback = isWeekly ? Math.max(16, Math.round(lookbackDays / 5)) : lookbackDays;
  const effLookback = Math.min(targetLookback, Math.max(16, Math.floor(M * 0.4)));
  if (M < effLookback + 10) {
    // Insufficient sample for walk-forward; gracefully fall back to static
    return {
      sel: fixedSel,
      w: fixedW,
      bt: backtestPortfolio(ctx, base.cov, base.corr, R, validRows, fixedSel, fixedW, rebalFreq)
    };
  }

  const benchRets = ctx.benchmark?.returns || [];
  const portNav = [100];
  const ewNav = [100];
  const benchNav = [100];
  const startRawIdx = validRows[effLookback];
  const btDates = [ctx.dates[Math.max(0, startRawIdx - 1)] || ctx.dates[startRawIdx] || ""];
  const portRets = [];
  const ewRets = [];
  const benchSlice = [];
  const rebalHistory = [];
  const pointRegimes = [0];

  let curSel = fixedSel.slice();
  let curW = fixedW.slice();
  let curVals = [];
  let ewVals = [];
  let curTotal = 100.0;
  let ewTotal = 100.0;
  let totalOneWayTurnover = 0;
  let latestCov = base.cov;
  let latestCorr = base.corr;

  for (let t = effLookback; t < M; t++) {
    const curRawIdx = validRows[t];
    const prevRawIdx = validRows[t - 1];
    const curD = ctx.dates[curRawIdx] || "";
    const prevD = ctx.dates[prevRawIdx] || "";
    const isInitial = t === effLookback;
    const isRebal = isInitial || shouldRebalanceDate(prevD, curD, rebalFreq);

    if (isRebal) {
      // Compute drifted weights before rebalance for exact one-way turnover
      const oldWMap = new Map();
      if (!isInitial && curTotal > 0) {
        for (let a = 0; a < curSel.length; a++) {
          oldWMap.set(curSel[a], curVals[a] / curTotal);
        }
      }

      let nextSel, nextW;
      if (rebalMode === "dyn_weight") {
        const { cov: subCov, corr: subCorr } = computeWindowCovCorr(R, t - effLookback, t, fixedSel);
        nextSel = fixedSel.slice();
        nextW = solveWeightsForStrategy(subCov, strategy, wCap, hasAnchor);
        // Keep full-space latestCov/latestCorr updated for the selected subset
        if (t + effLookback >= M - 2 || isInitial) {
          const fullWin = computeWindowCovCorr(R, t - effLookback, t, null);
          latestCov = fullWin.cov;
          latestCorr = fullWin.corr;
        }
      } else {
        const { cov: wCov, corr: wCorr } = computeWindowCovCorr(R, t - effLookback, t, null);
        const wPca = strategy === "pca_ortho" ? computePcaModel(ctx.items, wCorr) : null;
        const solved = selectHedgeSubset(ctx.items, wCov, wCorr, wPca, strategy, effK, wCap, anchorIdx);
        nextSel = solved.sel;
        nextW = solved.w;
        latestCov = wCov;
        latestCorr = wCorr;
      }

      let turnover = 0;
      if (!isInitial) {
        const allIdxs = new Set([...oldWMap.keys(), ...nextSel]);
        const newWMap = new Map();
        for (let a = 0; a < nextSel.length; a++) newWMap.set(nextSel[a], nextW[a]);
        let l1 = 0;
        for (const idx of allIdxs) {
          l1 += Math.abs((newWMap.get(idx) || 0) - (oldWMap.get(idx) || 0));
        }
        turnover = 0.5 * l1;
        totalOneWayTurnover += turnover;
      }

      curSel = nextSel;
      curW = nextW;
      curVals = curW.map(wi => curTotal * wi);
      ewVals = curSel.map(() => ewTotal / curSel.length);

      rebalHistory.push({
        date: curD,
        sel: curSel.slice(),
        w: curW.slice(),
        turnoverPct: turnover * 100
      });
    }

    const regimeIdx = rebalHistory.length - 1;
    if (t === effLookback) pointRegimes[0] = regimeIdx;

    let nextTotal = 0;
    let nextEwTotal = 0;
    for (let a = 0; a < curSel.length; a++) {
      const rVal = R[curSel[a]][t];
      const mult = Math.max(1 + rVal, 1e-6);
      curVals[a] *= mult;
      ewVals[a] *= mult;
      nextTotal += curVals[a];
      nextEwTotal += ewVals[a];
    }

    const rp = curTotal > 0 ? (nextTotal / curTotal - 1) : 0;
    const rew = ewTotal > 0 ? (nextEwTotal / ewTotal - 1) : 0;
    const rb = Number.isFinite(benchRets[curRawIdx]) ? benchRets[curRawIdx] : 0;

    curTotal = nextTotal;
    ewTotal = nextEwTotal;
    portRets.push(rp);
    ewRets.push(rew);
    benchSlice.push(rb);
    portNav.push(curTotal);
    ewNav.push(ewTotal);
    benchNav.push(benchNav[benchNav.length - 1] * Math.max(1 + rb, 1e-6));
    btDates.push(curD);
    pointRegimes.push(regimeIdx);
  }

  // Ensure latest trailing window cov/corr reflects the final holding period
  const endWin = computeWindowCovCorr(R, M - effLookback, M, null);
  latestCov = endWin.cov;
  latestCorr = endWin.corr;

  const years = portRets.length / periodsPerYear;
  const annTurnoverPct = years > 0.15 ? (totalOneWayTurnover / years) * 100 : totalOneWayTurnover * 100;
  const latestRegime = rebalHistory[rebalHistory.length - 1] || { sel: curSel, w: curW, date: btDates[btDates.length - 1] };

  const bt = finalizeDiagnostics(
    latestCov,
    latestCorr,
    latestRegime.sel,
    latestRegime.w,
    btDates,
    portNav,
    ewNav,
    benchNav,
    portRets,
    ewRets,
    benchSlice,
    periodsPerYear,
    {
      isDynamic: true,
      rebalMode,
      rebalFreq,
      effLookback,
      rebalHistory,
      pointRegimes,
      rebalCount: rebalHistory.length,
      annTurnoverPct,
      latestDate: latestRegime.date
    }
  );
  return { sel: latestRegime.sel, w: latestRegime.w, bt };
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

      let holdingsHtml = "";
      if (bt.isDynamic && bt.pointRegimes && bt.rebalHistory?.length && _lastCtx?.items) {
        const reg = bt.rebalHistory[bt.pointRegimes[idx]];
        if (reg) {
          const pairs = reg.sel
            .map((indIdx, p) => ({ nm: _lastCtx.items[indIdx]?.name || "", pct: reg.w[p] * 100 }))
            .sort((a, b) => b.pct - a.pct)
            .map(x => `${esc(x.nm)} ${x.pct.toFixed(0)}%`)
            .join(" · ");
          holdingsHtml = `<div class="tt-row" style="margin-top:4px;padding-top:4px;border-top:1px dashed #e2e8f0;font-size:10.5px;color:#475569;"><span>当期持仓 (${esc(reg.date)})</span></div><div style="font-size:10.5px;color:#0f172a;line-height:1.35;">${pairs}</div>`;
        }
      }
      tip.innerHTML = `
        <div class="tt-date">${esc(dates[idx])}（${isDd ? "水下回撤" : "归一化净值"}）</div>
        <div class="tt-row"><span style="color:#0f766e">${bt.isDynamic ? "动态调仓组合" : "对冲优化组合"}</span><strong>${isDd ? fmtPct(sPort[idx], 2) : `${fmtNum(sPort[idx], 1)} (${fmtPct(sPort[idx] - 100, 1, true)})`}</strong></div>
        <div class="tt-row"><span style="color:#d97706">入选行业等权</span><strong>${isDd ? fmtPct(sEw[idx], 2) : `${fmtNum(sEw[idx], 1)} (${fmtPct(sEw[idx] - 100, 1, true)})`}</strong></div>
        <div class="tt-row"><span style="color:#64748b">全A流通市值加权</span><strong>${isDd ? fmtPct(sBench[idx], 2) : `${fmtNum(sBench[idx], 1)} (${fmtPct(sBench[idx] - 100, 1, true)})`}</strong></div>
        ${holdingsHtml}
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

  const isCustom = STATE.industry.hedgeSelectMode === "custom";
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
        isAnchor: !isCustom && STATE.industry.hedgeAnchor === ind.code
      };
    }).sort((a, b) => b.weightPct - a.weightPct);

    tbody.innerHTML = rows.map(r => `
      <tr class="ind-hedge-row" data-code="${esc(r.ind.code)}" title="${isCustom ? "点击从自选固定组合中移除该行业" : "点击锚定该行业重新寻优"}">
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

  // Update titles & dynamic rebalance history timeline
  const tblTitle = document.getElementById("ind-hedge-tbl-title");
  if (tblTitle) {
    if (isCustom) {
      tblTitle.textContent = bt.isDynamic
        ? `自选固定 ${sel.length} 行业最新动态权重（${bt.latestDate || ""} 调权 · 点击行移除）`
        : `自选固定 ${sel.length} 行业权重与风险贡献（固定板块不切换 · 点击行移除）`;
    } else {
      tblTitle.textContent = bt.isDynamic
        ? `最新一期动态持仓权重（${bt.latestDate || ""} 调仓 · 点击行可切换锚定）`
        : `固定 ${sel.length} 行业权重与风险贡献（点击行可切换锚定）`;
    }
  }
  const btTitle = document.getElementById("ind-hedge-bt-title");
  if (btTitle) {
    const fMap = { monthly: "月度", quarterly: "季度", semiannual: "半年度", annual: "年度" };
    if (bt.isDynamic) {
      const mLbl = bt.rebalMode === "dyn_rotate" ? "动态轮动换板块(样本外)" : `固定${sel.length}行业·动态调权(样本外)`;
      const unitLbl = STATE.industry.freq === "weekly" ? "周" : "日";
      btTitle.textContent = `${mLbl} · ${fMap[bt.rebalFreq] || "半年度"} · 回看${bt.effLookback}${unitLbl} · 调仓${bt.rebalCount}次 · 年化换手${bt.annTurnoverPct.toFixed(0)}%`;
    } else {
      btTitle.textContent = `${isCustom ? "自选" : ""}固定${sel.length}行业组合回测 · 静态${fMap[bt.rebalFreq] || "半年度"}再平衡 · 调仓${bt.rebalCount}次 · 年化换手${bt.annTurnoverPct.toFixed(1)}%`;
    }
  }

  const logDetails = document.getElementById("ind-hedge-rebal-log");
  const logSummary = document.getElementById("ind-hedge-rebal-summary");
  const logBody = document.getElementById("ind-hedge-rebal-tbody");
  if (logDetails && logBody) {
    if (bt.isDynamic && bt.rebalHistory?.length) {
      logDetails.classList.remove("hidden");
      if (logSummary) {
        logSummary.textContent = `展开动态调仓历史明细（共 ${bt.rebalHistory.length} 期 · 年化单边换手 ${bt.annTurnoverPct.toFixed(1)}% · 样本外区间 ${bt.btDates[0]} ~ ${bt.btDates[bt.btDates.length - 1]}）`;
      }
      logBody.innerHTML = bt.rebalHistory.slice().reverse().map((reg, revIdx) => {
        const periodNo = bt.rebalHistory.length - revIdx;
        const holdStr = reg.sel
          .map((indIdx, p) => ({ nm: ctx.items[indIdx]?.name || "", pct: reg.w[p] * 100 }))
          .sort((a, b) => b.pct - a.pct)
          .map(x => `<span class="ind-rebal-chip">${esc(x.nm)} <strong>${x.pct.toFixed(1)}%</strong></span>`)
          .join(" ");
        return `<tr>
          <td class="mono">#${periodNo}</td>
          <td class="mono">${esc(reg.date)}</td>
          <td class="right mono">${periodNo === 1 ? "建仓" : `${reg.turnoverPct.toFixed(1)}%`}</td>
          <td>${holdStr}</td>
        </tr>`;
      }).join("");
    } else {
      logDetails.classList.add("hidden");
    }
  }

  renderHedgeBacktestSvg(bt);
}

// ==================== Custom Fixed-Industry Picker ====================

function renderHedgeCustomPicker(ctx) {
  const el = document.getElementById("ind-hedge-custom-picker");
  if (!el || !ctx) return;
  const isCustom = STATE.industry.hedgeSelectMode === "custom";
  el.classList.toggle("hidden", !isCustom);
  if (!isCustom) return;

  const selected = STATE.industry.hedgeCustomCodes.filter(c => ctx.codeToIdx.has(c));
  const selectedSet = new Set(selected);
  const byGroup = new Map();
  for (const ind of ctx.items) {
    const g = ind.sector_group || "其他";
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(ind);
  }
  const groupOrder = ["大金融", "能源公用", "大消费医药", "科技制造", "周期材料", "地产基建"];
  const orderedGroups = [...groupOrder.filter(g => byGroup.has(g)), ...[...byGroup.keys()].filter(g => !groupOrder.includes(g))];

  const selectedChips = selected.map(code => {
    const ind = ctx.items[ctx.codeToIdx.get(code)];
    return `<button type="button" class="ind-hedge-selected-chip" data-hpick-code="${esc(code)}" title="点击移除">${esc(ind.name)} ×</button>`;
  }).join("");

  const groupsHtml = orderedGroups.map(g => {
    const list = byGroup.get(g).slice().sort((a, b) => (b.total_mcap || 0) - (a.total_mcap || 0));
    return `
      <div class="ind-pick-group">
        <span class="ind-pick-glabel">${esc(g)}</span>
        <div class="ind-pick-pills">
          ${list.map(ind => `<button type="button" class="ind-pick-pill ${selectedSet.has(ind.code) ? "active" : ""}" data-hpick-code="${esc(ind.code)}">${esc(ind.name)}</button>`).join("")}
        </div>
      </div>
    `;
  }).join("");

  el.innerHTML = `
    <div class="ind-pick-bar">
      <span class="ind-pick-summary">
        自选固定组合：已选 <strong class="mono">${selected.length}</strong> 个行业（至少 2 个 · 固定板块不随时间切换，且不影响上方 31 行业矩阵与 PCA）
        ${selected.length < 2 ? `<span class="ind-hedge-custom-warn"> · 请再勾选 ${2 - selected.length} 个行业</span>` : ""}
      </span>
      <div class="ind-pick-actions">
        <button type="button" class="preset-btn" data-hpick-act="load-auto">载入当前寻优组合</button>
        <button type="button" class="preset-btn" data-hpick-act="clear">清空重选</button>
      </div>
    </div>
    ${selectedChips ? `<div class="ind-hedge-selected-strip">${selectedChips}</div>` : ""}
    <div class="ind-pick-groups">${groupsHtml}</div>
  `;
}

function renderHedgeInsufficientCustom(selectedCount) {
  ["ind-hkpi1-val", "ind-hkpi2-val", "ind-hkpi3-val", "ind-hkpi4-val"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = "--";
  });
  ["ind-hkpi1-meta", "ind-hkpi2-meta", "ind-hkpi3-meta", "ind-hkpi4-meta"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = "请在上方勾选至少 2 个固定行业";
  });
  const tbody = document.getElementById("ind-hedge-tbody");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="center flat" style="padding:24px;">当前已选 ${selectedCount} 个行业，请至少勾选 2 个申万一级行业以计算组合净值与权重分配。</td></tr>`;
  }
  const svg = document.getElementById("ind-hedge-bt-svg");
  if (svg) svg.innerHTML = "";
  const logDetails = document.getElementById("ind-hedge-rebal-log");
  if (logDetails) logDetails.classList.add("hidden");
}

// ==================== Public Controller ====================

export function syncIndustryPcaControls() {
  const st = STATE.industry;
  const isCustom = st.hedgeSelectMode === "custom";
  if (isCustom) {
    if (st.hedgeStrategy === "pca_ortho") st.hedgeStrategy = "erc";
    if (st.hedgeRebalMode === "dyn_rotate") st.hedgeRebalMode = "static";
  }
  const isDyn = st.hedgeRebalMode === "dyn_weight" || st.hedgeRebalMode === "dyn_rotate";

  document.querySelectorAll("#seg-ind-hedge-select-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.hedgeSelectMode || "auto")));
  document.querySelectorAll("#seg-ind-pca-plane button").forEach(b => b.classList.toggle("active", b.dataset.val === st.pcaPlane));
  document.querySelectorAll("#seg-ind-hedge-strat button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === st.hedgeStrategy);
    if (b.dataset.val === "pca_ortho") b.classList.toggle("hidden", isCustom);
  });
  document.querySelectorAll("#seg-ind-hedge-k button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === st.hedgeK));
  document.querySelectorAll("#seg-ind-hedge-cap button").forEach(b => b.classList.toggle("active", String(b.dataset.val) === String(st.hedgeCap)));
  document.querySelectorAll("#seg-ind-hedge-rebal-mode button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === (st.hedgeRebalMode || "static"));
    if (b.dataset.val === "dyn_rotate") b.classList.toggle("hidden", isCustom);
  });
  document.querySelectorAll("#seg-ind-hedge-rebal-freq button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.hedgeRebalFreq || "semiannual")));
  document.querySelectorAll("#seg-ind-hedge-lookback button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(st.hedgeLookback || 250)));
  document.querySelectorAll("#seg-ind-hedge-chart button").forEach(b => b.classList.toggle("active", b.dataset.val === st.hedgeChartMode));

  document.getElementById("wrap-ind-hedge-k")?.classList.toggle("hidden", isCustom);
  document.getElementById("wrap-ind-hedge-anchor")?.classList.toggle("hidden", isCustom);
  document.getElementById("btn-ind-hedge-to-custom")?.classList.toggle("hidden", isCustom);
  document.getElementById("wrap-ind-hedge-rebal-freq")?.classList.remove("hidden");
  document.getElementById("wrap-ind-hedge-lookback")?.classList.toggle("hidden", !isDyn);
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

  // Stage 2 cache: Hedge subset + backtest keyed by mode/strategy/K/cap/anchor/custom/rebalMode/rebalFreq/lookback
  const st = STATE.industry;
  const isCustom = st.hedgeSelectMode === "custom";
  renderHedgeCustomPicker(ctx);

  const rebalMode = isCustom && st.hedgeRebalMode === "dyn_rotate" ? "static" : (st.hedgeRebalMode || "static");
  const rebalFreq = st.hedgeRebalFreq || "semiannual";
  const lookbackDays = Number(st.hedgeLookback) || 250;
  const strategy = isCustom && st.hedgeStrategy === "pca_ortho" ? "erc" : st.hedgeStrategy;

  if (isCustom) {
    const customSel = [];
    for (const code of st.hedgeCustomCodes) {
      if (ctx.codeToIdx.has(code)) {
        const idx = ctx.codeToIdx.get(code);
        if (!customSel.includes(idx)) customSel.push(idx);
      }
    }
    if (baseChanged || !document.getElementById("ind-pca-scree-svg")?.childElementCount) {
      renderPcaScreeSvg(base.pca);
    }
    if (customSel.length < 2) {
      renderPcaBiplotSvg(ctx, base.pca, new Set(customSel));
      renderHedgeInsufficientCustom(customSel.length);
      _lastResult = null;
      return;
    }

    const customKey = customSel.join(",");
    const hedgeKey = `custom|${customKey}|${strategy}|${st.hedgeCap}|${rebalMode}|${rebalFreq}|${rebalMode === "static" ? "" : lookbackDays}`;
    let hedgeRes = base.hedgeCache.get(hedgeKey);
    if (!hedgeRes) {
      const subCov = subsetCov(base.cov, customSel);
      const staticW = solveWeightsForStrategy(subCov, strategy, st.hedgeCap, false);
      if (rebalMode === "static") {
        const bt = backtestPortfolio(ctx, base.cov, base.corr, base.R, base.validRows, customSel, staticW, rebalFreq);
        hedgeRes = { sel: customSel, w: staticW, bt };
      } else {
        hedgeRes = backtestDynamicHedge(ctx, base, customSel, staticW, {
          strategy,
          effK: customSel.length,
          wCap: st.hedgeCap,
          anchorIdx: -1,
          rebalMode: "dyn_weight",
          rebalFreq,
          lookbackDays
        });
      }
      base.hedgeCache.set(hedgeKey, hedgeRes);
    }

    const { sel, w, bt } = hedgeRes;
    _lastResult = { ctx, pca: base.pca, sel, w, bt };
    renderPcaBiplotSvg(ctx, base.pca, new Set(sel));
    renderHedgePortfolioPanel(ctx, base.pca, sel, w, bt);
    return;
  }

  const anchorIdx = st.hedgeAnchor && ctx.codeToIdx.has(st.hedgeAnchor) ? ctx.codeToIdx.get(st.hedgeAnchor) : -1;
  const hedgeKey = `auto|${strategy}|${st.hedgeK}|${st.hedgeCap}|${anchorIdx}|${rebalMode}|${rebalFreq}|${rebalMode === "static" ? "" : lookbackDays}`;
  let hedgeRes = base.hedgeCache.get(hedgeKey);
  if (!hedgeRes) {
    const subsetKey = `auto_sub|${strategy}|${st.hedgeK}|${st.hedgeCap}|${anchorIdx}`;
    let subBase = base.hedgeCache.get(subsetKey);
    if (!subBase && rebalMode !== "dyn_rotate") {
      const { sel: sSel, w: sW } = selectHedgeSubset(
        ctx.items, base.cov, base.corr, base.pca,
        strategy, st.hedgeK, st.hedgeCap, anchorIdx
      );
      subBase = { sel: sSel, w: sW };
      base.hedgeCache.set(subsetKey, subBase);
    }

    if (rebalMode === "static") {
      const bt = backtestPortfolio(ctx, base.cov, base.corr, base.R, base.validRows, subBase.sel, subBase.w, rebalFreq);
      hedgeRes = { sel: subBase.sel, w: subBase.w, bt };
      base.hedgeCache.set(hedgeKey, hedgeRes);
    } else {
      const effK = clamp(st.hedgeK, 2, ctx.items.length);
      hedgeRes = backtestDynamicHedge(
        ctx,
        base,
        subBase?.sel || [],
        subBase?.w || [],
        {
          strategy,
          effK,
          wCap: st.hedgeCap,
          anchorIdx,
          rebalMode,
          rebalFreq,
          lookbackDays
        }
      );
      base.hedgeCache.set(hedgeKey, hedgeRes);
    }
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

  document.getElementById("seg-ind-hedge-select-mode")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-val]");
    if (!btn) return;
    const val = btn.dataset.val === "custom" ? "custom" : "auto";
    if (STATE.industry.hedgeSelectMode === val) return;
    if (val === "custom" && STATE.industry.hedgeCustomCodes.length < 2 && _lastResult?.sel?.length) {
      STATE.industry.hedgeCustomCodes = _lastResult.sel.map(idx => _lastResult.ctx.items[idx].code);
    }
    STATE.industry.hedgeSelectMode = val;
    syncIndustryPcaControls();
    if (_lastCtx) renderIndustryPcaSection(_lastCtx);
  });

  document.getElementById("btn-ind-hedge-to-custom")?.addEventListener("click", () => {
    if (_lastResult?.sel?.length) {
      STATE.industry.hedgeCustomCodes = _lastResult.sel.map(idx => _lastResult.ctx.items[idx].code);
    }
    STATE.industry.hedgeSelectMode = "custom";
    syncIndustryPcaControls();
    if (_lastCtx) renderIndustryPcaSection(_lastCtx);
  });

  document.getElementById("ind-hedge-custom-picker")?.addEventListener("click", (e) => {
    const codeBtn = e.target.closest("[data-hpick-code]");
    if (codeBtn) {
      const code = codeBtn.dataset.hpickCode;
      const cur = STATE.industry.hedgeCustomCodes;
      const pos = cur.indexOf(code);
      if (pos >= 0) cur.splice(pos, 1);
      else cur.push(code);
      if (_lastCtx) renderIndustryPcaSection(_lastCtx);
      return;
    }
    const actBtn = e.target.closest("[data-hpick-act]");
    if (!actBtn || !_lastCtx) return;
    const act = actBtn.dataset.hpickAct;
    if (act === "clear") {
      STATE.industry.hedgeCustomCodes = [];
      renderIndustryPcaSection(_lastCtx);
    } else if (act === "load-auto") {
      const base = _pcaBaseCache.val;
      if (base) {
        const st = STATE.industry;
        const anchorIdx = st.hedgeAnchor && _lastCtx.codeToIdx.has(st.hedgeAnchor) ? _lastCtx.codeToIdx.get(st.hedgeAnchor) : -1;
        const { sel } = selectHedgeSubset(_lastCtx.items, base.cov, base.corr, base.pca, st.hedgeStrategy, st.hedgeK, st.hedgeCap, anchorIdx);
        st.hedgeCustomCodes = sel.map(idx => _lastCtx.items[idx].code);
        renderIndustryPcaSection(_lastCtx);
      }
    }
  });

  bindSeg("seg-ind-pca-plane", "pcaPlane", v => v, (res) => {
    renderPcaBiplotSvg(res.ctx, res.pca, new Set(res.sel));
  });
  bindSeg("seg-ind-hedge-strat", "hedgeStrategy");
  bindSeg("seg-ind-hedge-k", "hedgeK", Number);
  bindSeg("seg-ind-hedge-cap", "hedgeCap");
  bindSeg("seg-ind-hedge-rebal-mode", "hedgeRebalMode");
  bindSeg("seg-ind-hedge-rebal-freq", "hedgeRebalFreq");
  bindSeg("seg-ind-hedge-lookback", "hedgeLookback", Number);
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
    if (STATE.industry.hedgeSelectMode === "custom") {
      const pos = STATE.industry.hedgeCustomCodes.indexOf(code);
      if (pos >= 0 && STATE.industry.hedgeCustomCodes.length > 2) {
        STATE.industry.hedgeCustomCodes.splice(pos, 1);
        if (_lastCtx) renderIndustryPcaSection(_lastCtx);
      }
      return;
    }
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
