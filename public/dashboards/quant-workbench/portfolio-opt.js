import { esc, fmtNum, fmtPct, clamp, downloadCsv } from "./utils.js";
import { STATE, lsGetJson, lsSetJson, saveWatchlist } from "./state.js";
import { quantFetch, showGlobalAlert, clearGlobalAlert } from "./api.js";

const LS_PF_WEIGHTS_KEY = "quant_workbench_pf_weights_v1";
const RF_ANNUAL = 0.02; // 2.0% risk-free rate for Sharpe ratio
const ONE_WAY_COST_RATE = 0.0015; // 15 bps single-side (30 bps round-trip) for net-of-cost audit

const PF_PALETTE = [
  "#0f766e", "#1d4ed8", "#d97706", "#b91c1c", "#7c3aed", "#0284c7",
  "#15803d", "#c2410c", "#475569", "#be185d", "#0d9488", "#4f46e5"
];

const WINDOW_LIMIT_MAP = {
  "250d": 320,
  "750d": 840,
  "1250d": 1360,
  "2500d": 2650,
  "all": 6000
};

const STRATEGY_LABELS = {
  rel_bias: "相对乖离/波动",
  inv_vol: "波动率倒数",
  erc: "风险平价 ERC",
  min_vol: "最小波动",
  max_div: "最大分散度",
  max_sharpe: "最大夏普",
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

function resolveWeightBounds(n, wCap, wFloor = 0) {
  if (n <= 1) return { lo: 1, hi: 1 };
  const eq = 1 / n;
  const rawHi = Number(wCap);
  const rawLo = Number(wFloor);
  const hi = Math.max(Number.isFinite(rawHi) && rawHi > 0 ? rawHi : 0.35, eq);
  const lo = Math.max(0, Number.isFinite(rawLo) ? rawLo : 0);
  if (lo >= eq - 1e-6) return { lo: eq, hi: eq };
  return { lo, hi: Math.max(hi, eq + 1e-6) };
}

function projBoxSimplex(v, hi, lo = 0, outBuf = null) {
  const n = v.length;
  if (n <= 1) return [1];
  const bounds = resolveWeightBounds(n, hi, lo);
  const effLo = bounds.lo;
  const effHi = bounds.hi;
  if (effHi - effLo < 1e-7) return new Array(n).fill(1 / n);

  let minV = v[0];
  let maxV = v[0];
  for (let i = 1; i < n; i++) {
    if (v[i] < minV) minV = v[i];
    if (v[i] > maxV) maxV = v[i];
  }
  let loT = minV - effHi;
  let hiT = maxV - effLo;
  for (let it = 0; it < 36; it++) {
    const mid = 0.5 * (loT + hiT);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let x = v[i] - mid;
      if (x > effHi) x = effHi;
      else if (x < effLo) x = effLo;
      sum += x;
    }
    if (Math.abs(sum - 1) < 1e-9) {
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
    else if (val < effLo) val = effLo;
    out[i] = val;
    sum += val;
  }
  if (sum > 0 && Math.abs(sum - 1) > 1e-6) {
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

/**
 * Exact two-sided proportional water-filling:
 * Finds unique scale lambda > 0 such that sum_i clamp(lambda * raw_i, lo, hi) = 1.
 * Guarantees exact score ratios among uncapped/unfloored assets and strict [lo, hi] bounds.
 */
function waterfillCap(rawScores, wCap, wFloor = 0) {
  const n = rawScores.length;
  if (n <= 1) return [1];
  const { lo, hi } = resolveWeightBounds(n, wCap, wFloor);
  if (hi - lo < 1e-7) return new Array(n).fill(1 / n);

  const a = new Array(n);
  let minA = Infinity;
  let maxA = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.max(Number(rawScores[i]) || 0, 1e-12);
    a[i] = v;
    if (v < minA) minA = v;
    if (v > maxA) maxA = v;
  }

  let lamLo = lo > 0 ? lo / maxA : 0;
  let lamHi = hi / minA;
  for (let it = 0; it < 46; it++) {
    const mid = 0.5 * (lamLo + lamHi);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let x = mid * a[i];
      if (x > hi) x = hi;
      else if (x < lo) x = lo;
      sum += x;
    }
    if (Math.abs(sum - 1) < 1e-10) {
      lamLo = lamHi = mid;
      break;
    }
    if (sum > 1) lamHi = mid;
    else lamLo = mid;
  }
  const lam = 0.5 * (lamLo + lamHi);
  const w = new Array(n);
  let tot = 0;
  for (let i = 0; i < n; i++) {
    let x = lam * a[i];
    if (x > hi) x = hi;
    else if (x < lo) x = lo;
    w[i] = x;
    tot += x;
  }
  return tot > 0 && Math.abs(tot - 1) > 1e-6 ? w.map(x => x / tot) : w;
}

function solveInvVol(cov, wCap, wFloor = 0) {
  const n = cov.length;
  if (n <= 1) return [1];
  const invSig = Array.from({ length: n }, (_, i) => 1 / Math.sqrt(Math.max(cov[i][i], 1e-12)));
  return waterfillCap(invSig, wCap, wFloor);
}

/**
 * Relative BIAS / Volatility Rebalancing Solver:
 * - R_i = P_i / MA_L (= 1 + BIAS_i > 0)
 * - Relative BIAS vs peers: dB_i = R_i / mean(R) - 1
 * - Volatility-normalized relative BIAS score: z_i = clamp(dB_i / sigma_i, -2.5, 2.5)
 * - Raw target weight: w_i ∝ (1 / sigma_i) * exp(sign * strength * z_i)
 *   (sign = -1 for mean-reversion buy-low/sell-high; sign = +1 for momentum)
 */
function solveRelBias(ratios, cov, wCap, biasDir = "revert", biasStrength = 1.0, wFloor = 0) {
  const n = cov.length;
  if (n <= 1) return [1];
  const validR = ratios && ratios.length === n ? ratios : new Array(n).fill(1);
  let meanR = 0;
  for (let i = 0; i < n; i++) meanR += validR[i];
  meanR = meanR > 1e-9 ? meanR / n : 1.0;

  const sign = biasDir === "momentum" ? 1 : -1;
  const gamma = Number.isFinite(Number(biasStrength)) ? Number(biasStrength) : 1.0;
  const raw = new Array(n);
  for (let i = 0; i < n; i++) {
    const sig = Math.sqrt(Math.max(cov[i][i], 1e-12));
    const relBias = validR[i] / meanR - 1;
    const z = clamp(relBias / sig, -2.5, 2.5);
    raw[i] = (1 / sig) * Math.exp(sign * gamma * z);
  }
  return waterfillCap(raw, wCap, wFloor);
}

function solveMinVol(cov, wCap, wFloor = 0) {
  const n = cov.length;
  if (n <= 1) return [1];
  const { lo, hi } = resolveWeightBounds(n, wCap, wFloor);
  if (hi - lo < 1e-7) return new Array(n).fill(1 / n);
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
    const next = projBoxSimplex(w.map((wi, i) => wi - step * g[i]), hi, lo);
    let diff = 0;
    for (let i = 0; i < n; i++) diff += Math.abs(next[i] - w[i]);
    w = next;
    if (diff < 1e-9) break;
  }
  return w;
}

function ensurePsdCov(cov, minEig = 1e-6) {
  const n = cov.length;
  if (n <= 1) return cov;
  const a = Array.from({ length: n }, (_, i) => Float64Array.from(cov[i]));
  const v = Array.from({ length: n }, (_, i) => {
    const row = new Float64Array(n);
    row[i] = 1;
    return row;
  });
  for (let sweep = 0; sweep < 25; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p][q];
        const absApq = Math.abs(apq);
        if (absApq > maxOff) maxOff = absApq;
        if (absApq < 1e-13) continue;
        const app = a[p][p];
        const aqq = a[q][q];
        const tau = (aqq - app) / (2 * apq);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = a[r][p];
          const arq = a[r][q];
          a[r][p] = a[p][r] = c * arp - s * arq;
          a[r][q] = a[q][r] = s * arp + c * arq;
        }
        a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        a[p][q] = a[q][p] = 0;
        for (let r = 0; r < n; r++) {
          const vrp = v[r][p];
          const vrq = v[r][q];
          v[r][p] = c * vrp - s * vrq;
          v[r][q] = s * vrp + c * vrq;
        }
      }
    }
    if (maxOff < 1e-12) break;
  }
  let needsFix = false;
  const eigs = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (a[i][i] < minEig) { eigs[i] = minEig; needsFix = true; }
    else eigs[i] = a[i][i];
  }
  if (!needsFix) return cov;
  const out = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += v[i][k] * eigs[k] * v[j][k];
      out[i][j] = out[j][i] = s;
    }
  }
  return out;
}

function solveErc(cov, wCap, wFloor = 0) {
  const n = cov.length;
  if (n <= 1) return [1];
  const { lo, hi } = resolveWeightBounds(n, wCap, wFloor);
  if (hi - lo < 1e-7) return new Array(n).fill(1 / n);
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
  if (!(hi < 0.999 || lo > 0)) return w;
  const clipped = projBoxSimplex(w, hi, lo);
  const hitBound = w.some(x => x > hi + 1e-7 || x < lo - 1e-7);
  if (!hitBound) return clipped;
  // Refine with projected gradient backtracking so ERC remains strictly optimal under binding box bounds
  const evalObj = (wv) => {
    const sw = new Array(n);
    let pv = 0;
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let j = 0; j < n; j++) acc += cov[i][j] * wv[j];
      sw[i] = acc;
      pv += wv[i] * acc;
    }
    const tgt = pv / n;
    let f = 0;
    for (let i = 0; i < n; i++) {
      const d = wv[i] * sw[i] - tgt;
      f += d * d;
    }
    return { f, sw, pv };
  };
  let curW = clipped;
  let cur = evalObj(curW);
  const scale = cur.pv > 1e-12 ? cur.pv * cur.pv : 1;
  for (let it = 0; it < 160; it++) {
    const tgt = cur.pv / n;
    const rc = curW.map((wi, i) => wi * cur.sw[i] - tgt);
    const sumD = rc.reduce((a, b) => a + b, 0);
    const g = new Array(n);
    for (let m = 0; m < n; m++) {
      let acc = rc[m] * cur.sw[m];
      for (let i = 0; i < n; i++) acc += rc[i] * curW[i] * cov[i][m];
      acc -= (2 / n) * cur.sw[m] * sumD;
      g[m] = (2 * acc) / scale;
    }
    let step = 1.0;
    let accepted = false;
    for (let ls = 0; ls < 16; ls++) {
      const nw = projBoxSimplex(curW.map((wi, i) => wi - step * g[i]), hi, lo);
      const nxt = evalObj(nw);
      if (nxt.f < cur.f - 1e-18) {
        let diff = 0;
        for (let i = 0; i < n; i++) diff += Math.abs(nw[i] - curW[i]);
        curW = nw;
        cur = nxt;
        accepted = true;
        if (diff < 1e-7) return curW;
        break;
      }
      step *= 0.45;
    }
    if (!accepted) break;
  }
  return curW;
}

function solveMaxDiv(cov, wCap, wFloor = 0) {
  const n = cov.length;
  if (n <= 1) return [1];
  const { lo, hi } = resolveWeightBounds(n, wCap, wFloor);
  if (hi - lo < 1e-7) return new Array(n).fill(1 / n);
  const sig = Array.from({ length: n }, (_, i) => Math.sqrt(Math.max(cov[i][i], 1e-12)));
  const corr = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => cov[i][j] / (sig[i] * sig[j]))
  );
  const z = solveMinVol(corr, 1.0, 0);
  const raw = z.map((zi, i) => zi / sig[i]);
  const rawSum = raw.reduce((a, b) => a + b, 0) || 1;
  const unc = raw.map(x => x / rawSum);
  const seedW = waterfillCap(raw, hi, lo);
  if (!(hi < 0.999 || lo > 0) || !unc.some(x => x > hi + 1e-7 || x < lo - 1e-7)) return seedW;
  // Exact box-constrained DR maximization via warm-started projected gradient ascent
  const drOf = (wv) => {
    let num = 0;
    let pv = 0;
    const sw = new Array(n);
    for (let i = 0; i < n; i++) {
      num += wv[i] * sig[i];
      let acc = 0;
      for (let j = 0; j < n; j++) acc += cov[i][j] * wv[j];
      sw[i] = acc;
      pv += wv[i] * acc;
    }
    const den = Math.sqrt(Math.max(pv, 1e-14));
    return { dr: num / den, num, den, sw };
  };
  let bestW = seedW;
  let bestDr = drOf(seedW).dr;
  for (const w0 of [seedW, new Array(n).fill(1 / n)]) {
    let w = projBoxSimplex(w0, hi, lo);
    let cur = drOf(w);
    for (let it = 0; it < 140; it++) {
      const den3 = cur.den * cur.den * cur.den;
      const g = sig.map((si, i) => si / cur.den - (cur.num * cur.sw[i]) / den3);
      let step = 1.0;
      let accepted = false;
      for (let ls = 0; ls < 16; ls++) {
        const nw = projBoxSimplex(w.map((wi, i) => wi + step * g[i]), hi, lo);
        const nxt = drOf(nw);
        if (nxt.dr > cur.dr + 1e-12) {
          let diff = 0;
          for (let i = 0; i < n; i++) diff += Math.abs(nw[i] - w[i]);
          w = nw;
          cur = nxt;
          accepted = true;
          if (diff < 1e-7) break;
          break;
        }
        step *= 0.45;
      }
      if (!accepted) break;
    }
    if (cur.dr > bestDr) {
      bestDr = cur.dr;
      bestW = w;
    }
  }
  return bestW;
}

function solveMaxSharpe(muAnn, covAnn, wCap, wFloor = 0) {
  const n = covAnn.length;
  if (n <= 1) return [1];
  const { lo, hi } = resolveWeightBounds(n, wCap, wFloor);
  if (hi - lo < 1e-7) return new Array(n).fill(1 / n);

  const sharpeOf = (w) => {
    const r = portRet(muAnn, w);
    const sig = Math.sqrt(portVar(covAnn, w));
    return (r - RF_ANNUAL) / sig;
  };

  function ascendFrom(w0) {
    let w = projBoxSimplex(w0, hi, lo);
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
        const cand = projBoxSimplex(w.map((wi, i) => wi + step * g[i]), hi, lo);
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

  // Multi-start: equal, min-vol, ERC, and greedy top-return feasible corner respecting [lo, hi]
  const corner = new Array(n).fill(lo);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => muAnn[b] - muAnn[a]);
  let rem = Math.max(0, 1.0 - n * lo);
  for (const idx of order) {
    const add = Math.min(hi - lo, rem);
    corner[idx] += add;
    rem = Math.max(0, rem - add);
  }
  const starts = [
    new Array(n).fill(1 / n),
    solveMinVol(covAnn, hi, lo),
    solveErc(covAnn, hi, lo),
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

// Rebalance portfolio values while freezing halted (untradable) stocks proportionally
function applyRebalanceWithFreeze(vals, curTotal, targetW, isTrad, t) {
  const n = vals.length;
  if (!(curTotal > 0)) return { newVals: vals.slice(), turnover: 0, frozenCount: 0 };
  const inv = 1 / curTotal;
  let frozenTotal = 0;
  let frozenCount = 0;
  if (isTrad) {
    for (let i = 0; i < n; i++) {
      if (isTrad[i][t] === 0) {
        frozenTotal += vals[i];
        frozenCount += 1;
      }
    }
  }
  const newVals = vals.slice();
  if (frozenCount === 0) {
    let l1 = 0;
    for (let i = 0; i < n; i++) {
      l1 += Math.abs(targetW[i] - vals[i] * inv);
      newVals[i] = curTotal * targetW[i];
    }
    return { newVals, turnover: 0.5 * l1, frozenCount: 0 };
  }
  let tradTargetSum = 0;
  for (let i = 0; i < n; i++) {
    if (isTrad[i][t] === 1) tradTargetSum += targetW[i];
  }
  const tradTotal = Math.max(0, curTotal - frozenTotal);
  if (!(tradTargetSum > 1e-12) || !(tradTotal > 0)) {
    return { newVals, turnover: 0, frozenCount };
  }
  let l1 = 0;
  for (let i = 0; i < n; i++) {
    if (isTrad[i][t] === 1) {
      const nv = tradTotal * (targetW[i] / tradTargetSum);
      l1 += Math.abs(nv - vals[i]) * inv;
      newVals[i] = nv;
    }
  }
  return { newVals, turnover: 0.5 * l1, frozenCount };
}

function simulatePortfolio(dates, retMatrix, weights, rebalMode, startIdx = 0, isTrad = null) {
  const n = weights.length;
  const T = dates.length;
  const subLen = T - startIdx;
  const subDates = startIdx > 0 ? dates.slice(startIdx) : dates;
  const nav = new Array(subLen);
  const netNav = new Array(subLen);
  const dailyRets = new Array(Math.max(0, subLen - 1)).fill(0);
  const netRets = new Array(Math.max(0, subLen - 1)).fill(0);
  nav[0] = 100.0;
  netNav[0] = 100.0;

  let vals = weights.map(w => 100.0 * w);
  let curTotal = 100.0;
  let costFactor = 1.0;
  let pendingFeeMult = 1.0;
  let rebalCount = 1;
  let totalTurnover = 0;

  for (let t = startIdx + 1; t < T; t++) {
    const outIdx = t - startIdx;
    // Rebalance at prior close entering a new period (freezing halted stocks when isTrad is present)
    if (rebalMode !== "buy_hold" && isPfRebalDate(dates[t - 1] || "", dates[t] || "", rebalMode)) {
      const { newVals, turnover } = applyRebalanceWithFreeze(vals, curTotal, weights, isTrad, t - 1);
      vals = newVals;
      totalTurnover += turnover;
      rebalCount += 1;
      const fm = Math.max(1 - 2 * ONE_WAY_COST_RATE * turnover, 0.5);
      costFactor *= fm;
      pendingFeeMult *= fm;
    }

    let nextTotal = 0;
    for (let i = 0; i < n; i++) {
      const r = retMatrix[i][t];
      const mult = Math.max(1 + (Number.isFinite(r) ? r : 0), 1e-6);
      vals[i] *= mult;
      nextTotal += vals[i];
    }
    const grossRet = curTotal > 0 ? (nextTotal / curTotal - 1) : 0;
    const netRet = (1 + grossRet) * pendingFeeMult - 1;
    pendingFeeMult = 1.0;
    dailyRets[outIdx - 1] = grossRet;
    netRets[outIdx - 1] = netRet;
    curTotal = nextTotal;
    nav[outIdx] = curTotal;
    netNav[outIdx] = curTotal * costFactor;
  }

  const diag = computeSeriesDiagnostics(subDates, nav, dailyRets);
  const netDiag = computeSeriesDiagnostics(subDates, netNav, netRets);
  const years = dailyRets.length / 252;
  const annTurnoverPct = years > 0.15 ? (totalTurnover / years) * 100 : totalTurnover * 100;
  return {
    ...diag,
    netDiag,
    rebalCount,
    annTurnoverPct,
    costDragAnnPp: diag.annRet - netDiag.annRet
  };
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
    renderPortfolioAll();
    const status = document.getElementById("pf-status-banner");
    if (status) {
      status.classList.remove("hidden");
      status.textContent = "自选股池为空，请在上方搜索添加或点击「载入示例组合 (5只)」开始组合测算。";
    }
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
  if (rebalMode === "annual") return curD.slice(0, 4) !== prevD.slice(0, 4);
  if (rebalMode === "semiannual") {
    const ph = Number(prevD.slice(5, 7)) <= 6 ? 0 : 1;
    const ch = Number(curD.slice(5, 7)) <= 6 ? 0 : 1;
    return prevD.slice(0, 4) !== curD.slice(0, 4) || ph !== ch;
  }
  const pq = Math.floor((Number(prevD.slice(5, 7)) - 1) / 3);
  const cq = Math.floor((Number(curD.slice(5, 7)) - 1) / 3);
  return prevD.slice(0, 4) !== curD.slice(0, 4) || pq !== cq;
}

function computePfWindowStats(retMatrix, startT, endT, volEstimator = "ewma") {
  const n = retMatrix.length;
  const len = endT - startT;
  const muDaily = new Float64Array(n);
  const covAnn = Array.from({ length: n }, () => new Float64Array(n));

  if (volEstimator === "ewma" && len >= 10) {
    const halfLife = Math.max(15, len / 3);
    const lam = Math.pow(0.5, 1 / halfLife);
    const wt = new Float64Array(len);
    let wSum = 0;
    let pw = 1.0;
    for (let k = len - 1; k >= 0; k--) {
      wt[k] = pw;
      wSum += pw;
      pw *= lam;
    }
    let wSqSum = 0;
    for (let k = 0; k < len; k++) {
      wt[k] /= wSum;
      wSqSum += wt[k] * wt[k];
    }
    const denom = Math.max(1e-6, 1 - wSqSum);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = retMatrix[i];
      for (let k = 0; k < len; k++) s += wt[k] * row[startT + k];
      muDaily[i] = s;
    }
    for (let i = 0; i < n; i++) {
      const ri = retMatrix[i];
      const mi = muDaily[i];
      for (let j = i; j < n; j++) {
        const rj = retMatrix[j];
        const mj = muDaily[j];
        let s = 0;
        for (let k = 0; k < len; k++) {
          s += wt[k] * (ri[startT + k] - mi) * (rj[startT + k] - mj);
        }
        const c = (s / denom) * 252;
        covAnn[i][j] = covAnn[j][i] = c;
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = retMatrix[i];
      for (let t = startT; t < endT; t++) s += row[t];
      muDaily[i] = len > 0 ? s / len : 0;
    }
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
  }
  const muAnn = Array.from({ length: n }, (_, i) => muDaily[i] * 252);
  const volsAnn = Array.from({ length: n }, (_, i) => Math.sqrt(Math.max(covAnn[i][i], 1e-12)) * 100);
  return { muAnn, covAnn, volsAnn };
}

function computeBiasRatiosAt(priceMatrix, prefixPrice, t, len) {
  const n = priceMatrix.length;
  const startK = Math.max(0, t - len + 1);
  const cnt = Math.max(1, t - startK + 1);
  const ratios = new Array(n);
  const biasesPct = new Array(n);
  for (let i = 0; i < n; i++) {
    const ma = (prefixPrice[i][t + 1] - prefixPrice[i][startK]) / cnt;
    const r = ma > 1e-12 ? priceMatrix[i][t] / ma : 1.0;
    ratios[i] = r;
    biasesPct[i] = (r - 1) * 100;
  }
  return { ratios, biasesPct };
}

function solvePfByKey(key, muAnn, covAnn, cap, floor = 0, ratios = null, biasOpts = null) {
  const n = covAnn.length;
  if (key === "rel_bias") {
    return solveRelBias(ratios, covAnn, cap, biasOpts?.dir || "revert", biasOpts?.strength ?? 1.0, floor);
  }
  if (key === "inv_vol") return solveInvVol(covAnn, cap, floor);
  if (key === "max_sharpe") return solveMaxSharpe(muAnn, covAnn, cap, floor);
  if (key === "min_vol") return solveMinVol(covAnn, cap, floor);
  if (key === "erc") return solveErc(covAnn, cap, floor);
  if (key === "max_div") return solveMaxDiv(covAnn, cap, floor);
  return new Array(n).fill(1 / n);
}

// Suspension-safe window estimation (parity with empirical multifactor study):
// skips halted 0%-return days for MA_L, drift, and volatility (Brownian-bridge gap scaling on resumption),
// estimates pairwise correlations over synchronized consecutive active days (gap === 1), and enforces PSD.
function computePfWindowSignalsAt(retMatrix, priceMatrix, prefixPrice, isTrad, gaps, hasSusp, t, len, volEstimator = "ewma") {
  if (!hasSusp || !isTrad || !gaps) {
    const startT = Math.max(1, t - len + 1);
    const stats = computePfWindowStats(retMatrix, startT, t + 1, volEstimator);
    const bias = computeBiasRatiosAt(priceMatrix, prefixPrice, t, len);
    return { ...stats, ...bias };
  }
  const n = retMatrix.length;
  const useEwma = volEstimator === "ewma" && len >= 10;
  const lam = useEwma ? Math.pow(0.5, 1 / Math.max(15, len / 3)) : 1.0;
  const MIN_ANN_VOL = 0.08;
  const muAnn = new Array(n);
  const sigAnn = new Float64Array(n);
  const volsAnn = new Array(n);
  const ratios = new Array(n);
  const biasesPct = new Array(n);
  const rawCov = Array.from({ length: n }, () => new Float64Array(n));
  const bufMu = new Float64Array(len);
  const bufVar = new Float64Array(len);
  const bufW = new Float64Array(len);

  for (let i = 0; i < n; i++) {
    const row = retMatrix[i];
    const px = priceMatrix[i];
    const tr = isTrad[i];
    const gp = gaps[i];
    let cnt = 0;
    let pSum = 0;
    let pw = 1.0;
    let wSum = 0.0;
    for (let k = t; k >= 1 && cnt < len; k--) {
      if (tr[k] === 1) {
        const g = gp[k] > 1 ? gp[k] : 1;
        const rawR = row[k];
        if (g === 1) {
          bufMu[cnt] = rawR;
          bufVar[cnt] = rawR;
        } else {
          const logR = Math.log(Math.max(1 + rawR, 1e-6));
          bufMu[cnt] = logR / g;
          bufVar[cnt] = logR / Math.sqrt(g);
        }
        bufW[cnt] = pw;
        wSum += pw;
        pw *= lam;
        pSum += px[k];
        cnt++;
      }
    }
    if (cnt >= 5 && wSum > 0) {
      let m = 0;
      let wsq = 0;
      for (let c = 0; c < cnt; c++) {
        const w = bufW[c] / wSum;
        bufW[c] = w;
        wsq += w * w;
        m += w * bufMu[c];
      }
      let v = 0;
      for (let c = 0; c < cnt; c++) {
        const d = bufVar[c] - m;
        v += bufW[c] * d * d;
      }
      const dEff = Math.max(1e-6, 1 - wsq);
      muAnn[i] = m * 252;
      sigAnn[i] = Math.max(MIN_ANN_VOL, Math.sqrt(Math.max(0, (v / dEff) * 252)));
      const ma = pSum / cnt;
      const r = ma > 1e-12 ? px[t] / ma : 1.0;
      ratios[i] = r;
      biasesPct[i] = (r - 1) * 100;
    } else {
      muAnn[i] = 0;
      sigAnn[i] = 0.30;
      ratios[i] = 1.0;
      biasesPct[i] = 0;
    }
    volsAnn[i] = sigAnn[i] * 100;
    rawCov[i][i] = sigAnn[i] * sigAnn[i];
  }

  const maxScan = Math.max(len * 3, 750);
  const kMin = Math.max(1, t - maxScan + 1);
  const bufXi = new Float64Array(len);
  const bufXj = new Float64Array(len);
  for (let i = 0; i < n; i++) {
    const ri = retMatrix[i], ti = isTrad[i], gi = gaps[i];
    for (let j = i + 1; j < n; j++) {
      const rj = retMatrix[j], tj = isTrad[j], gj = gaps[j];
      let cnt = 0;
      let pw = 1.0;
      let wSum = 0.0;
      for (let k = t; k >= kMin && cnt < len; k--) {
        if (ti[k] === 1 && gi[k] === 1 && tj[k] === 1 && gj[k] === 1) {
          bufXi[cnt] = ri[k];
          bufXj[cnt] = rj[k];
          bufW[cnt] = pw;
          wSum += pw;
          pw *= lam;
          cnt++;
        }
      }
      let corr = 0.30;
      if (cnt >= 5 && wSum > 0) {
        let mi = 0, mj = 0;
        for (let c = 0; c < cnt; c++) {
          const w = bufW[c] / wSum;
          bufW[c] = w;
          mi += w * bufXi[c];
          mj += w * bufXj[c];
        }
        let vi = 0, vj = 0, cij = 0;
        for (let c = 0; c < cnt; c++) {
          const di = bufXi[c] - mi;
          const dj = bufXj[c] - mj;
          const w = bufW[c];
          vi += w * di * di;
          vj += w * dj * dj;
          cij += w * di * dj;
        }
        if (vi > 1e-12 && vj > 1e-12) {
          const rawCorr = cij / Math.sqrt(vi * vj);
          const wtObs = Math.min(1, cnt / 30);
          corr = wtObs * rawCorr + (1 - wtObs) * 0.30;
        }
      }
      if (cnt < len) corr *= 0.98;
      corr = clamp(corr, -0.95, 0.98);
      rawCov[i][j] = rawCov[j][i] = corr * sigAnn[i] * sigAnn[j];
    }
  }
  const covAnn = ensurePsdCov(rawCov, 1e-6);
  return { muAnn, covAnn, volsAnn, ratios, biasesPct };
}

function simulateDynamicPortfolio(
  dates,
  retMatrix,
  priceMatrix,
  prefixPrice,
  key,
  cap,
  floor,
  rebalMode,
  effLookback,
  volEstimator = "ewma",
  biasOpts = null,
  fixedW = null,
  isTrad = null,
  gaps = null,
  hasSusp = false,
  oosStart = effLookback
) {
  const n = retMatrix.length;
  const T = dates.length;
  const startIdx = Math.max(effLookback, Math.min(oosStart, T - 2));
  const oosDates = dates.slice(startIdx);
  const oosLen = oosDates.length;
  const nav = new Array(oosLen);
  const netNav = new Array(oosLen);
  const dailyRets = new Array(Math.max(0, oosLen - 1)).fill(0);
  const netRets = new Array(Math.max(0, oosLen - 1)).fill(0);
  nav[0] = 100.0;
  netNav[0] = 100.0;

  let curTotal = 100.0;
  let costFactor = 1.0;
  let pendingFeeMult = 1.0;
  let vals = new Array(n).fill(100.0 / n);
  let curW = new Array(n).fill(1 / n);
  let totalTurnover = 0;
  const rebalHistory = [];
  const effRebal = rebalMode === "buy_hold" ? "quarterly" : rebalMode;

  for (let t = startIdx; t < T; t++) {
    const oosIdx = t - startIdx;
    const isInitial = oosIdx === 0;
    const isRebal = isInitial || isPfRebalDate(dates[t - 1], dates[t], effRebal);

    if (isRebal) {
      const { muAnn, covAnn, volsAnn, ratios, biasesPct } = computePfWindowSignalsAt(
        retMatrix, priceMatrix, prefixPrice, isTrad, gaps, hasSusp, t, effLookback, volEstimator
      );
      const targetW = fixedW ? fixedW.slice() : solvePfByKey(key, muAnn, covAnn, cap, floor, ratios, biasOpts);
      let to = 0;
      let frozenCount = 0;
      if (isInitial) {
        curW = targetW;
        vals = curW.map(w => curTotal * w);
      } else {
        const res = applyRebalanceWithFreeze(vals, curTotal, targetW, hasSusp ? isTrad : null, t);
        vals = res.newVals;
        to = res.turnover;
        frozenCount = res.frozenCount;
        totalTurnover += to;
        const fm = Math.max(1 - 2 * ONE_WAY_COST_RATE * to, 0.5);
        costFactor *= fm;
        pendingFeeMult *= fm;
        curW = curTotal > 0 ? vals.map(v => v / curTotal) : targetW;
      }
      rebalHistory.push({ date: dates[t], w: curW.slice(), vols: volsAnn, biases: biasesPct, turnoverPct: to * 100, frozenCount });
    }

    if (t + 1 < T) {
      let nextTotal = 0;
      for (let i = 0; i < n; i++) {
        const r = retMatrix[i][t + 1];
        const mult = Math.max(1 + (Number.isFinite(r) ? r : 0), 1e-6);
        vals[i] *= mult;
        nextTotal += vals[i];
      }
      const grossRet = curTotal > 0 ? (nextTotal / curTotal - 1) : 0;
      const netRet = (1 + grossRet) * pendingFeeMult - 1;
      pendingFeeMult = 1.0;
      dailyRets[oosIdx] = grossRet;
      netRets[oosIdx] = netRet;
      curTotal = nextTotal;
      nav[oosIdx + 1] = curTotal;
      netNav[oosIdx + 1] = curTotal * costFactor;
    }
  }

  const diag = computeSeriesDiagnostics(oosDates, nav, dailyRets);
  const netDiag = computeSeriesDiagnostics(oosDates, netNav, netRets);
  const { covAnn: latestCov, volsAnn: latestVols, biasesPct: latestBiases } = computePfWindowSignalsAt(
    retMatrix, priceMatrix, prefixPrice, isTrad, gaps, hasSusp, T - 1, effLookback, volEstimator
  );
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

  const weightStats = Array.from({ length: n }, (_, i) => {
    let sum = 0;
    let mn = 1;
    let mx = 0;
    for (const reg of rebalHistory) {
      const wi = reg.w[i] || 0;
      sum += wi;
      if (wi < mn) mn = wi;
      if (wi > mx) mx = wi;
    }
    const cnt = Math.max(1, rebalHistory.length);
    return {
      cur: curW[i] * 100,
      mean: (sum / cnt) * 100,
      min: mn * 100,
      max: mx * 100,
      volCur: latestVols[i],
      biasCur: latestBiases[i]
    };
  });

  return {
    key,
    label: STRATEGY_LABELS[key],
    w: curW,
    diag: { ...diag, netDiag, rebalCount: rebalHistory.length, annTurnoverPct, costDragAnnPp: diag.annRet - netDiag.annRet },
    dr,
    effN,
    riskContrib,
    isDynamic: true,
    rebalHistory,
    weightStats,
    rebalCount: rebalHistory.length,
    annTurnoverPct
  };
}

function computeYearlyAudit(dates, mainNav, bhNav, eqNav) {
  const byYr = new Map();
  for (let i = 0; i < dates.length; i++) {
    const yr = dates[i]?.slice(0, 4);
    if (!yr) continue;
    if (!byYr.has(yr)) byYr.set(yr, []);
    byYr.get(yr).push(i);
  }
  const rows = [];
  for (const [yr, idxs] of byYr.entries()) {
    if (idxs.length < 40) continue;
    const first = idxs[0];
    const baseIdx = first > 0 ? first - 1 : first;
    const last = idxs[idxs.length - 1];

    const mRet = mainNav[baseIdx] > 0 ? (mainNav[last] / mainNav[baseIdx] - 1) * 100 : 0;
    const bRet = bhNav[baseIdx] > 0 ? (bhNav[last] / bhNav[baseIdx] - 1) * 100 : 0;
    const eRet = eqNav[baseIdx] > 0 ? (eqNav[last] / eqNav[baseIdx] - 1) * 100 : 0;

    const mDr = [];
    const eDr = [];
    let mPeak = mainNav[baseIdx];
    let bPeak = bhNav[baseIdx];
    let mDd = 0;
    let bDd = 0;
    for (const k of idxs) {
      if (k > 0) {
        if (mainNav[k - 1] > 0) mDr.push(mainNav[k] / mainNav[k - 1] - 1);
        if (eqNav[k - 1] > 0) eDr.push(eqNav[k] / eqNav[k - 1] - 1);
      }
      if (mainNav[k] > mPeak) mPeak = mainNav[k];
      if (bhNav[k] > bPeak) bPeak = bhNav[k];
      const dm = mPeak > 0 ? (mainNav[k] / mPeak - 1) * 100 : 0;
      const db = bPeak > 0 ? (bhNav[k] / bPeak - 1) * 100 : 0;
      if (dm < mDd) mDd = dm;
      if (db < bDd) bDd = db;
    }
    const calcVol = (arr) => {
      if (arr.length < 2) return 0;
      const mu = arr.reduce((s, x) => s + x, 0) / arr.length;
      const v = arr.reduce((s, x) => s + (x - mu) ** 2, 0) / (arr.length - 1);
      return Math.sqrt(Math.max(v, 0) * 252) * 100;
    };
    rows.push({
      yr,
      mRet,
      bRet,
      eRet,
      excessBh: mRet - bRet,
      mVol: calcVol(mDr),
      eVol: calcVol(eDr),
      mDd,
      bDd
    });
  }
  const total = rows.length;
  const winRetBh = rows.filter(r => r.mRet > r.bRet).length;
  const winVolEq = rows.filter(r => r.mVol < r.eVol).length;
  const winDdBh = rows.filter(r => r.mDd > r.bDd).length;
  return { rows, total, winRetBh, winVolEq, winDdBh };
}

function buildStrategyResult(key, w, commonDates, retMatrix, covAnn, rebalance, isTrad = null) {
  const n = w.length;
  const diag = simulatePortfolio(commonDates, retMatrix, w, rebalance, 0, isTrad);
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

    const stockMaps = [];
    const firstDates = [];
    for (const b of activeList) {
      const m = new Map();
      let firstD = "";
      for (const it of b.items) {
        if (it.date && Number.isFinite(it.close) && it.close > 0) {
          m.set(it.date, it.close);
          if (!firstD || it.date < firstD) firstD = it.date;
        }
      }
      stockMaps.push(m);
      firstDates.push(firstD);
    }
    const maxFirstDate = firstDates.reduce((mx, d) => (d > mx ? d : mx), "");

    // Align onto the full market benchmark calendar from the latest stock IPO/window start
    // (preserves true elapsed trading days instead of dropping suspended bars via inner join)
    const commonDates = [];
    for (const d of bDates) {
      if (d >= maxFirstDate && benchMap.has(d)) commonDates.push(d);
    }

    if (commonDates.length < 15) {
      _lastComputed = null;
      return null;
    }

    const T = commonDates.length;
    const retMatrix = Array.from({ length: n }, () => new Float64Array(T));
    const priceMatrix = Array.from({ length: n }, () => new Float64Array(T));
    const isTrad = Array.from({ length: n }, () => new Uint8Array(T));
    const gaps = Array.from({ length: n }, () => new Int32Array(T));
    const prefixPrice = Array.from({ length: n }, () => new Float64Array(T + 1));
    const benchNav = new Array(T);
    const benchRets = new Array(T - 1);
    const b0 = benchMap.get(commonDates[0]);
    benchNav[0] = 100.0;

    for (let i = 0; i < n; i++) {
      let lastP = null;
      for (const it of activeList[i].items) {
        if (it.date <= commonDates[0] && Number.isFinite(it.close) && it.close > 0) lastP = it.close;
        else if (it.date > commonDates[0]) break;
      }
      if (!(lastP > 0)) {
        const firstVal = stockMaps[i].values().next().value;
        lastP = firstVal > 0 ? firstVal : 1;
      }
      let lastTradIdx = -1;
      for (let t = 0; t < T; t++) {
        const v = stockMaps[i].get(commonDates[t]);
        if (v !== undefined) {
          isTrad[i][t] = 1;
          gaps[i][t] = lastTradIdx >= 0 ? (t - lastTradIdx) : 1;
          lastTradIdx = t;
          lastP = v;
        } else {
          isTrad[i][t] = 0;
          gaps[i][t] = 0;
        }
        priceMatrix[i][t] = lastP;
        prefixPrice[i][t + 1] = prefixPrice[i][t] + lastP;
        retMatrix[i][t] = t > 0 && priceMatrix[i][t - 1] > 0 ? (priceMatrix[i][t] / priceMatrix[i][t - 1] - 1) : 0;
      }
    }

    let haltedDateCount = 0;
    for (let t = 0; t < T; t++) {
      if (t > 0) {
        const bp = benchMap.get(commonDates[t - 1]);
        const bc = benchMap.get(commonDates[t]);
        benchNav[t] = (bc / b0) * 100.0;
        benchRets[t - 1] = bp > 0 ? (bc / bp - 1) : 0;
      }
      for (let i = 0; i < n; i++) {
        if (isTrad[i][t] === 0) { haltedDateCount += 1; break; }
      }
    }
    const hasSusp = haltedDateCount > 0;

    const M = T - 1;
    const stockStats = [];
    for (let i = 0; i < n; i++) {
      const obs = new Array(M);
      const navS = new Array(T);
      const pStart = priceMatrix[i][0];
      navS[0] = 100.0;
      for (let t = 1; t < T; t++) {
        obs[t - 1] = retMatrix[i][t];
        navS[t] = pStart > 0 ? (priceMatrix[i][t] / pStart) * 100.0 : 100.0;
      }
      stockStats.push(computeSeriesDiagnostics(commonDates, navS, obs));
    }

    const fullSig = computePfWindowSignalsAt(
      retMatrix, priceMatrix, prefixPrice, isTrad, gaps, hasSusp, T - 1, Math.max(1, M), "simple"
    );
    const covAnn = fullSig.covAnn;
    const muAnn = fullSig.muAnn;
    const corrMat = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      corrMat[i][i] = 1;
      const si = Math.sqrt(Math.max(covAnn[i][i], 1e-16));
      for (let j = i + 1; j < n; j++) {
        const sj = Math.sqrt(Math.max(covAnn[j][j], 1e-16));
        const r = clamp(covAnn[i][j] / (si * sj), -1, 1);
        corrMat[i][j] = corrMat[j][i] = r;
      }
    }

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
    if (commonDates.length < bDates.length * 0.92 && maxFirstDate > bDates[0]) {
      let latestIdx = -1;
      for (let i = 0; i < activeList.length; i++) {
        if (firstDates[i] === maxFirstDate) { latestIdx = i; break; }
      }
      if (latestIdx >= 0) {
        shortestStock = { name: activeList[latestIdx].name, code: activeList[latestIdx].code, start: maxFirstDate };
      }
    }

    s1 = {
      commonDates,
      retMatrix,
      priceMatrix,
      prefixPrice,
      isTrad,
      gaps,
      hasSusp,
      haltedDateCount,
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
  const floorRaw = Number(st.weightFloor);
  const floor = Number.isFinite(floorRaw) && floorRaw >= 0 ? floorRaw : 0;
  const floorStr = String(floor);
  const isDynamicMode = st.optMode === "dynamic" && s1.commonDates.length >= 60;
  const volEstimator = st.volEstimator === "simple" ? "simple" : "ewma";
  const biasDir = st.biasDir === "momentum" ? "momentum" : "revert";
  const biasStrength = Number(st.biasStrength) || 1.0;
  const biasOpts = { dir: biasDir, strength: biasStrength };
  const maxWarm = Math.max(30, Math.floor(s1.commonDates.length * 0.38));
  const effLookback = isDynamicMode
    ? Math.min(Number(st.lookback) || 120, maxWarm)
    : 0;
  const alignStart = st.alignStart === "max" ? "max" : "lock";
  const oosStart = isDynamicMode
    ? (alignStart === "lock" ? Math.min(500, maxWarm) : effLookback)
    : 0;

  // Stage 2 cache: solved static weights (depends on Stage 1 + weightCap + weightFloor + biasOpts)
  const s2Key = `${capStr}|${floorStr}|${biasDir}|${biasStrength}|${Number(st.lookback) || 120}`;
  let s2;
  if (_pfStage2Cache.s1Ref === s1 && _pfStage2Cache.cap === s2Key && _pfStage2Cache.val) {
    s2 = _pfStage2Cache.val;
  } else {
    const staLb = Math.min(Number(st.lookback) || 120, s1.commonDates.length);
    const { ratios: latestRatios } = computePfWindowSignalsAt(
      s1.retMatrix, s1.priceMatrix, s1.prefixPrice, s1.isTrad, s1.gaps, s1.hasSusp,
      s1.commonDates.length - 1, staLb, "simple"
    );
    s2 = {
      rel_bias: solveRelBias(latestRatios, s1.covAnn, cap, biasDir, biasStrength, floor),
      inv_vol: solveInvVol(s1.covAnn, cap, floor),
      erc: solveErc(s1.covAnn, cap, floor),
      min_vol: solveMinVol(s1.covAnn, cap, floor),
      max_div: solveMaxDiv(s1.covAnn, cap, floor),
      max_sharpe: solveMaxSharpe(s1.muAnn, s1.covAnn, cap, floor),
      equal: new Array(n).fill(1 / n)
    };
    _pfStage2Cache = { s1Ref: s1, cap: s2Key, val: s2 };
    _pfStage3Cache = { s2Ref: null, rebalance: "", val: null };
  }

  // Stage 3 cache: backtest simulations for fixed strategies + Buy&Hold baseline + OOS-aligned stockStats
  const s3Key = `${st.rebalance}|${isDynamicMode ? "dyn" : "sta"}|${effLookback}|${oosStart}|${volEstimator}|${biasDir}|${biasStrength}|${floorStr}`;
  let fixedResults;
  let activeDates;
  let activeBenchDiag;
  let activeStockStats;
  let buyHoldDiag;
  if (_pfStage3Cache.s2Ref === s2 && _pfStage3Cache.rebalance === s3Key && _pfStage3Cache.val) {
    ({ fixedResults, activeDates, activeBenchDiag, activeStockStats, buyHoldDiag } = _pfStage3Cache.val);
  } else if (isDynamicMode) {
    activeDates = s1.commonDates.slice(oosStart);
    const bSliceNav = s1.benchNav.slice(oosStart);
    const b0 = bSliceNav[0] || 100;
    const normBNav = bSliceNav.map(v => (v / b0) * 100);
    const bSliceRets = s1.benchRets.slice(oosStart);
    activeBenchDiag = computeSeriesDiagnostics(activeDates, normBNav, bSliceRets);

    // Compute OOS-aligned individual stock stats so Table 3 strictly matches the OOS backtest window
    const T_all = s1.commonDates.length;
    const oosLen = activeDates.length;
    activeStockStats = [];
    for (let i = 0; i < n; i++) {
      const navS = new Array(oosLen);
      const obs = new Array(Math.max(0, oosLen - 1));
      navS[0] = 100.0;
      for (let t = oosStart + 1; t < T_all; t++) {
        const r = s1.retMatrix[i][t];
        const k = t - oosStart;
        obs[k - 1] = r;
        navS[k] = navS[k - 1] * Math.max(1 + (Number.isFinite(r) ? r : 0), 1e-6);
      }
      activeStockStats.push(computeSeriesDiagnostics(activeDates, navS, obs));
    }

    buyHoldDiag = simulatePortfolio(s1.commonDates, s1.retMatrix, s2.equal, "buy_hold", oosStart, s1.hasSusp ? s1.isTrad : null);

    fixedResults = {};
    for (const key of ["rel_bias", "inv_vol", "erc", "min_vol", "max_div", "max_sharpe", "equal"]) {
      fixedResults[key] = simulateDynamicPortfolio(
        s1.commonDates,
        s1.retMatrix,
        s1.priceMatrix,
        s1.prefixPrice,
        key,
        cap,
        floor,
        st.rebalance,
        effLookback,
        volEstimator,
        biasOpts,
        key === "equal" ? s2.equal : null,
        s1.isTrad,
        s1.gaps,
        s1.hasSusp,
        oosStart
      );
    }
    _pfStage3Cache = {
      s2Ref: s2,
      rebalance: s3Key,
      val: { fixedResults, activeDates, activeBenchDiag, activeStockStats, buyHoldDiag }
    };
  } else {
    activeDates = s1.commonDates;
    activeBenchDiag = s1.benchDiag;
    activeStockStats = s1.stockStats;
    buyHoldDiag = simulatePortfolio(s1.commonDates, s1.retMatrix, s2.equal, "buy_hold", 0, s1.hasSusp ? s1.isTrad : null);
    fixedResults = {};
    for (const [key, w] of Object.entries(s2)) {
      fixedResults[key] = buildStrategyResult(key, w, s1.commonDates, s1.retMatrix, s1.covAnn, st.rebalance, s1.hasSusp ? s1.isTrad : null);
    }
    _pfStage3Cache = {
      s2Ref: s2,
      rebalance: s3Key,
      val: { fixedResults, activeDates, activeBenchDiag, activeStockStats, buyHoldDiag }
    };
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
      ? simulateDynamicPortfolio(s1.commonDates, s1.retMatrix, s1.priceMatrix, s1.prefixPrice, "custom", cap, floor, st.rebalance, effLookback, volEstimator, biasOpts, wCustom, s1.isTrad, s1.gaps, s1.hasSusp, oosStart)
      : buildStrategyResult("custom", wCustom, s1.commonDates, s1.retMatrix, s1.covAnn, st.rebalance, s1.hasSusp ? s1.isTrad : null))
    : { ...fixedResults.equal, key: "custom", label: STRATEGY_LABELS.custom };

  const stratResults = { ...fixedResults, custom: customRes };
  const activeKey = stratResults[st.strategy] ? st.strategy : "rel_bias";
  const activeRes = stratResults[activeKey];

  // Counterfactual #3: Initial-period weights held with static periodic rebalancing (isolates rolling re-estimation alpha)
  const effRebal = isDynamicMode && st.rebalance === "buy_hold" ? "quarterly" : st.rebalance;
  const initW = (isDynamicMode && activeRes.rebalHistory?.length)
    ? activeRes.rebalHistory[0].w
    : activeRes.w;
  const initStaticDiag = simulatePortfolio(
    s1.commonDates,
    s1.retMatrix,
    initW,
    effRebal,
    oosStart,
    s1.hasSusp ? s1.isTrad : null
  );

  // Calendar-year audit & validation metrics
  const yearlyAudit = computeYearlyAudit(
    activeDates,
    activeRes.diag.nav,
    buyHoldDiag.nav,
    stratResults.equal.diag.nav
  );
  const pD = activeRes.diag;
  const eqD = stratResults.equal.diag;
  const netD = pD.netDiag || pD;
  const validation = {
    vsBhRetPp: pD.annRet - buyHoldDiag.annRet,
    vsBhNetRetPp: netD.annRet - buyHoldDiag.annRet,
    vsBhDdPp: pD.maxDd - buyHoldDiag.maxDd,
    vsBhSharpe: pD.sharpe - buyHoldDiag.sharpe,
    vsEqRetPp: pD.annRet - eqD.annRet,
    vsEqVolPp: pD.annVol - eqD.annVol,
    vsEqDdPp: pD.maxDd - eqD.maxDd,
    vsEqSharpe: pD.sharpe - eqD.sharpe,
    vsInitRetPp: pD.annRet - initStaticDiag.annRet,
    vsInitSharpe: pD.sharpe - initStaticDiag.sharpe,
    vsInitDdPp: pD.maxDd - initStaticDiag.maxDd,
    costDragAnnPp: pD.costDragAnnPp || 0,
    buyHoldDiag,
    initStaticDiag,
    yearlyAudit
  };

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
    stockStats: activeStockStats,
    corrMat: s1.corrMat,
    avgCorrPerStock: s1.avgCorrPerStock,
    meanCorr: s1.meanCorr,
    benchDiag: activeBenchDiag,
    buyHoldDiag,
    validation,
    stratResults,
    activeKey,
    activeRes,
    hasCustom,
    industryExposure,
    shortestStock: s1.shortestStock,
    haltedDateCount: s1.haltedDateCount || 0,
    alignStart,
    oosStart,
    isDynamicMode,
    effLookback,
    volEstimator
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
    bar.innerHTML = `<span class="flat" style="font-size:12px;">暂无自选股，请在右侧搜索添加，或</span> <button type="button" id="btn-pf-load-sample" class="preset-btn">载入示例组合 (5只)</button>`;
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
    if (k1m) {
      const bonus = ctx.validation?.vsBhRetPp ?? 0;
      k1m.textContent = `区间 ${fmtPct(p.periodRet, 1, true)} · 不调仓持有 ${fmtPct(ctx.buyHoldDiag.annRet, 1, true)} · 再平衡红利 ${bonus >= 0 ? "+" : ""}${bonus.toFixed(2)}pp/年`;
    }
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
    const rbMap = { buy_hold: "买入持有", monthly: "月度再平衡", quarterly: "季度再平衡", semiannual: "半年度再平衡", annual: "年度再平衡" };
    const rbLabel = rbMap[STATE.portfolio.rebalance] || "季度再平衡";
    const volLbl = ctx.volEstimator === "ewma" ? "EWMA波动" : "等权滚动";
    const dynTag = ctx.isDynamicMode
      ? ` · 滚动动态调仓(样本外 · ${volLbl}${ctx.effLookback}日 · 调仓${activeRes.rebalCount || 0}次 · 年化换手${(activeRes.annTurnoverPct || 0).toFixed(0)}%)`
      : " · 静态全样本权重";
    const suspTag = ctx.haltedDateCount > 0 ? ` · 停牌冻结修正(${ctx.haltedDateCount}日含停牌)` : "";
    const alignTag = ctx.isDynamicMode && ctx.alignStart === "lock" && ctx.oosStart > ctx.effLookback ? ` · 起点对齐${ctx.oosStart}日预热` : "";
    const extra = shortestStock ? ` · 受 ${shortestStock.name} 起点(${shortestStock.start})限制` : "";
    noteEl.textContent = `${dates[0]} ~ ${dates[dates.length - 1]} · ${dates.length - 1}日 · ${rbLabel}${dynTag}${alignTag}${suspTag} · ${activeRes.label}${extra}`;
  }

  const pfLogDetails = document.getElementById("pf-rebal-log");
  const pfLogSummary = document.getElementById("pf-rebal-summary");
  const pfLogBody = document.getElementById("pf-rebal-tbody");
  if (pfLogDetails && pfLogBody) {
    if (ctx.isDynamicMode && activeRes.rebalHistory?.length) {
      pfLogDetails.classList.remove("hidden");
      if (pfLogSummary) {
        pfLogSummary.textContent = `展开「${activeRes.label}」动态调仓历史明细（共 ${activeRes.rebalHistory.length} 期 · 年化单边换手 ${(activeRes.annTurnoverPct || 0).toFixed(1)}% · 含每期乖离率与波动率）`;
      }
      pfLogBody.innerHTML = activeRes.rebalHistory.slice().reverse().map((reg, revIdx) => {
        const no = activeRes.rebalHistory.length - revIdx;
        const chips = reg.w
          .map((wt, i) => ({ nm: ctx.stocks[i]?.name || "", pct: wt * 100, vol: reg.vols?.[i], bias: reg.biases?.[i] }))
          .filter(x => x.pct >= 0.5)
          .sort((a, b) => b.pct - a.pct)
          .map(x => {
            const bStr = Number.isFinite(x.bias) ? `乖${x.bias >= 0 ? "+" : ""}${x.bias.toFixed(0)}% ` : "";
            const vStr = Number.isFinite(x.vol) ? `σ${x.vol.toFixed(0)}%` : "";
            return `<span class="ind-rebal-chip">${esc(x.nm)} <strong>${x.pct.toFixed(1)}%</strong>${(bStr || vStr) ? ` <small class="flat">${bStr}${vStr}</small>` : ""}</span>`;
          })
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

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const gridColor = isDark ? "#253247" : "#e5e7eb";
  let html = "";
  for (let k = 0; k <= 4; k++) {
    const val = minV + ((maxV - minV) * k) / 4;
    const y = yOf(val);
    html += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="2,3" />`;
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

function renderDynamicWeightsChart(ctx) {
  const svg = document.getElementById("pf-dyn-w-svg");
  const wrap = document.getElementById("pf-dyn-w-wrap");
  const tip = document.getElementById("pf-dyn-w-tip");
  const legEl = document.getElementById("pf-dyn-w-legend");
  const titleEl = document.getElementById("pf-dyn-w-title");
  if (!svg || !ctx) return;

  const { activeRes, stocks, isDynamicMode } = ctx;
  const n = stocks.length;
  const hist = (isDynamicMode && activeRes.rebalHistory?.length >= 2)
    ? activeRes.rebalHistory
    : [
        { date: ctx.dates[0] || "", w: activeRes.w, vols: ctx.stockStats.map(s => s.annVol), turnoverPct: 0 },
        { date: ctx.dates[ctx.dates.length - 1] || "", w: activeRes.w, vols: ctx.stockStats.map(s => s.annVol), turnoverPct: 0 }
      ];
  const m = hist.length;

  if (titleEl) {
    titleEl.textContent = isDynamicMode
      ? `各股动态目标比例演变（共 ${m} 期 · 悬停查看当期比例与滚动波动率）`
      : "当前静态目标权重（切至「滚动动态调仓」即可查看各股随波动率动态演变曲线）";
  }

  // Order stacks by average weight descending so core holdings sit smoothly at the bottom
  const avgW = Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let k = 0; k < m; k++) s += (hist[k].w[i] || 0);
    return s / m;
  });
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => avgW[b] - avgW[a]);
  const colorByIdx = new Array(n);
  order.forEach((stockIdx, rank) => {
    colorByIdx[stockIdx] = PF_PALETTE[rank % PF_PALETTE.length];
  });

  if (legEl) {
    legEl.innerHTML = order.map((idx) => {
      const s = stocks[idx];
      const curPct = (activeRes.w[idx] || 0) * 100;
      const ws = activeRes.weightStats?.[idx];
      const extra = ws && isDynamicMode ? ` (均${ws.mean.toFixed(0)}%)` : "";
      return `<span class="pf-dyn-leg-item"><i class="pf-dyn-leg-swatch" style="background:${colorByIdx[idx]}"></i>${esc(s.name)} <strong class="mono">${curPct.toFixed(1)}%</strong><small class="flat">${extra}</small></span>`;
    }).join("");
  }

  const W = Math.max(420, Math.round(wrap?.clientWidth || 520));
  const H = 256;
  const pad = { top: 14, right: 16, bottom: 26, left: 38 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xOf = (k) => pad.left + (m > 1 ? (k / (m - 1)) * plotW : plotW / 2);
  const yOf = (pct) => pad.top + ((100 - clamp(pct, 0, 100)) / 100) * plotH;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  // Build cumulative percentage bands [0..100]
  const cumLower = new Float64Array(m);
  const cumUpper = new Float64Array(m);
  let areasHtml = "";

  for (const stockIdx of order) {
    for (let k = 0; k < m; k++) {
      cumUpper[k] = Math.min(100, cumLower[k] + (hist[k].w[stockIdx] || 0) * 100);
    }
    let d = "";
    for (let k = 0; k < m; k++) {
      d += (k ? "L" : "M") + xOf(k).toFixed(1) + "," + yOf(cumUpper[k]).toFixed(1);
    }
    for (let k = m - 1; k >= 0; k--) {
      d += "L" + xOf(k).toFixed(1) + "," + yOf(cumLower[k]).toFixed(1);
    }
    d += "Z";
    areasHtml += `<path d="${d}" fill="${colorByIdx[stockIdx]}" fill-opacity="0.80" stroke="${isDark ? "#111827" : "#ffffff"}" stroke-width="0.7" />`;
    for (let k = 0; k < m; k++) cumLower[k] = cumUpper[k];
  }

  let gridHtml = "";
  for (const pct of [0, 25, 50, 75, 100]) {
    const y = yOf(pct);
    gridHtml += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${isDark ? "rgba(226,232,240,0.14)" : "rgba(15,23,42,0.14)"}" stroke-dasharray="2,3" />`;
    gridHtml += `<text x="${pad.left - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="${isDark ? "#94a3b8" : "#6b7280"}">${pct}%</text>`;
  }

  const tickIdxs = m <= 2 ? [0, m - 1] : [0, Math.floor((m - 1) * 0.33), Math.floor((m - 1) * 0.66), m - 1];
  const seenTicks = new Set();
  for (const ti of tickIdxs) {
    if (seenTicks.has(ti)) continue;
    seenTicks.add(ti);
    const anchor = ti === 0 ? "start" : (ti === m - 1 ? "end" : "middle");
    gridHtml += `<text x="${xOf(ti).toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" font-size="10" fill="${isDark ? "#94a3b8" : "#6b7280"}">${esc((hist[ti]?.date || "").slice(0, 7))}</text>`;
  }

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${areasHtml}
    ${gridHtml}
    <line class="pf-dyn-xhair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="${isDark ? "#cbd5e1" : "#0f172a"}" stroke-width="1.2" stroke-dasharray="3,2" visibility="hidden" />
    <rect class="pf-dyn-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
  `;

  const hit = svg.querySelector(".pf-dyn-hit");
  const xhair = svg.querySelector(".pf-dyn-xhair");
  if (hit && xhair && tip && wrap) {
    hit.onmousemove = (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const k = Math.round(clamp((relX - pad.left) / plotW, 0, 1) * (m - 1));
      const x = xOf(k);
      xhair.setAttribute("x1", x.toFixed(1));
      xhair.setAttribute("x2", x.toFixed(1));
      xhair.setAttribute("visibility", "visible");

      const reg = hist[k];
      const rows = order
        .map(idx => ({
          idx,
          name: stocks[idx].name,
          pct: (reg.w[idx] || 0) * 100,
          vol: reg.vols?.[idx],
          bias: reg.biases?.[idx]
        }))
        .sort((a, b) => b.pct - a.pct);

      tip.innerHTML = `
        <div class="tt-date">${esc(reg.date)} ${isDynamicMode ? `· 第 #${k + 1} 期 · 换手 ${k === 0 ? "建仓" : `${reg.turnoverPct.toFixed(1)}%`}` : "（静态权重）"}</div>
        ${rows.map(r => {
          const metaParts = [];
          if (Number.isFinite(r.bias)) metaParts.push(`乖离 ${r.bias >= 0 ? "+" : ""}${r.bias.toFixed(1)}%`);
          if (Number.isFinite(r.vol)) metaParts.push(`σ ${r.vol.toFixed(0)}%`);
          const metaStr = metaParts.length ? ` <small style="color:#64748b;font-weight:400;">(${metaParts.join(" · ")})</small>` : "";
          return `<div class="tt-row"><span><i class="pf-dyn-leg-swatch" style="background:${colorByIdx[r.idx]};margin-right:4px;vertical-align:middle;"></i>${esc(r.name)}</span><strong>${r.pct.toFixed(1)}%${metaStr}</strong></div>`;
        }).join("")}
      `;
      tip.style.display = "block";
      const px = e.clientX - wrap.getBoundingClientRect().left;
      const tw = tip.offsetWidth || 215;
      tip.style.left = `${px + tw + 16 > wrap.clientWidth ? Math.max(8, px - tw - 12) : px + 12}px`;
      tip.style.top = "10px";
    };
    hit.onmouseleave = () => {
      xhair.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    };
  }
}

function renderDynamicValidationPanel(ctx) {
  const { activeRes, stratResults, validation, isDynamicMode } = ctx;
  const p = activeRes.diag;
  const net = p.netDiag || p;
  const eq = stratResults.equal.diag;
  const bh = validation.buyHoldDiag;
  const initS = validation.initStaticDiag;
  const ya = validation.yearlyAudit;

  const titleEl = document.getElementById("pf-dyn-panel-title");
  if (titleEl) {
    titleEl.textContent = isDynamicMode
      ? `二、各股动态调仓比例演变与有效性验证（${activeRes.label}）`
      : `二、目标权重与再平衡有效性验证（${activeRes.label} · 静态模式）`;
  }

  // Overall quantitative verdict
  const beatsBhNet = validation.vsBhNetRetPp > 0.25 || (validation.vsBhSharpe > 0.03 && validation.vsBhDdPp > 1.0);
  const beatsEqRisk = validation.vsEqSharpe >= 0.015 || (validation.vsEqVolPp <= -0.8 && validation.vsEqDdPp >= 0.8);
  const beatsInit = validation.vsInitSharpe >= 0.01 || validation.vsInitRetPp >= 0.2;

  let verdictText = "效果中性";
  let verdictCls = "pill-mid";
  let verdictNote = "";
  if (beatsBhNet && beatsEqRisk && (!isDynamicMode || beatsInit)) {
    verdictText = isDynamicMode ? "动态调仓综合有效" : "定期再平衡显著有效";
    verdictCls = "pill-pass";
    verdictNote = `扣费后仍跑赢不调仓买入持有 ${validation.vsBhNetRetPp >= 0 ? "+" : ""}${validation.vsBhNetRetPp.toFixed(2)}pp/年，且夏普高于等权再平衡（${p.sharpe.toFixed(2)} vs ${eq.sharpe.toFixed(2)}）、波动降低 ${Math.abs(validation.vsEqVolPp).toFixed(1)}pp。`;
  } else if (beatsBhNet && beatsEqRisk) {
    verdictText = "风控降波有效";
    verdictCls = "pill-pass";
    verdictNote = `相对不调仓净增厚 ${validation.vsBhNetRetPp >= 0 ? "+" : ""}${validation.vsBhNetRetPp.toFixed(2)}pp/年、回撤收窄 ${validation.vsBhDdPp.toFixed(1)}pp；相对等权再平衡降低波动 ${Math.abs(validation.vsEqVolPp).toFixed(1)}pp，但收益弹性略低于等权。`;
  } else if (beatsBhNet) {
    verdictText = "再平衡红利有效 · 动态改权增益弱";
    verdictCls = "pill-mid";
    verdictNote = `定期再平衡本身带来 ${validation.vsBhNetRetPp >= 0 ? "+" : ""}${validation.vsBhNetRetPp.toFixed(2)}pp/年净红利，但相对固定等权再平衡的夏普差值为 ${validation.vsEqSharpe >= 0 ? "+" : ""}${validation.vsEqSharpe.toFixed(2)}，直接等权再平衡可能更简洁。`;
  } else {
    verdictText = "当前参数未跑赢买入持有";
    verdictCls = "pill-hot";
    verdictNote = `当前方案扣费后年化较买入持有 ${validation.vsBhNetRetPp >= 0 ? "+" : ""}${validation.vsBhNetRetPp.toFixed(2)}pp/年，建议拉长回看窗口或切换「波动率倒数 / 最小波动 / 半年度」降低逆向磨损。`;
  }

  const vPill = document.getElementById("pf-val-verdict");
  if (vPill) {
    vPill.className = `status-pill ${verdictCls}`;
    vPill.textContent = verdictText;
  }
  const vSum = document.getElementById("pf-val-summary");
  if (vSum) vSum.textContent = verdictNote;

  // 4 validation cards
  const kpisEl = document.getElementById("pf-val-kpis");
  if (kpisEl) {
    const winBhPct = ya.total ? (ya.winRetBh / ya.total) * 100 : 0;
    const winVolPct = ya.total ? (ya.winVolEq / ya.total) * 100 : 0;
    const fmtDiff = (v, u = "pp") => `${v >= 0 ? "+" : ""}${v.toFixed(2)}${u}`;
    kpisEl.innerHTML = `
      <div class="pf-val-card">
        <div class="pf-val-card-head">
          <span class="pf-val-card-title">① 相对「不调仓持有」总红利</span>
          <span class="status-pill ${validation.vsBhNetRetPp >= 0 ? "pill-pass" : "pill-hot"}">${fmtDiff(validation.vsBhNetRetPp, "pp/年")}</span>
        </div>
        <div class="pf-val-card-val mono">回撤 ${validation.vsBhDdPp >= 0 ? "收窄" : "扩大"} ${Math.abs(validation.vsBhDdPp).toFixed(1)}pp</div>
        <div class="pf-val-card-sub">费前年化 ${fmtDiff(validation.vsBhRetPp)} · 夏普 ${fmtDiff(validation.vsBhSharpe, "")} · 跑赢年份 ${ya.winRetBh}/${ya.total} (${winBhPct.toFixed(0)}%)</div>
      </div>
      <div class="pf-val-card">
        <div class="pf-val-card-head">
          <span class="pf-val-card-title">② 相对「等权再平衡」动态增益</span>
          <span class="status-pill ${validation.vsEqSharpe >= 0 ? "pill-pass" : "pill-mid"}">夏普 ${fmtDiff(validation.vsEqSharpe, "")}</span>
        </div>
        <div class="pf-val-card-val mono">波动 ${validation.vsEqVolPp <= 0 ? "降" : "增"} ${Math.abs(validation.vsEqVolPp).toFixed(1)}pp</div>
        <div class="pf-val-card-sub">年化差 ${fmtDiff(validation.vsEqRetPp)} · 回撤差 ${fmtDiff(validation.vsEqDdPp)} · 降波年份 ${ya.winVolEq}/${ya.total} (${winVolPct.toFixed(0)}%)</div>
      </div>
      <div class="pf-val-card">
        <div class="pf-val-card-head">
          <span class="pf-val-card-title">③ 相对「首期固定权重」滚算价值</span>
          <span class="status-pill ${validation.vsInitSharpe >= 0 ? "pill-pass" : "pill-mid"}">夏普 ${fmtDiff(validation.vsInitSharpe, "")}</span>
        </div>
        <div class="pf-val-card-val mono">年化 ${fmtDiff(validation.vsInitRetPp, "pp/年")}</div>
        <div class="pf-val-card-sub">${isDynamicMode ? `检验每期按最新波动率重算是否优于首期定权不动（回撤差 ${fmtDiff(validation.vsInitDdPp)}）` : "静态模式下与首期固定权重一致，切至「滚动动态调仓」即可对比"}</div>
      </div>
      <div class="pf-val-card">
        <div class="pf-val-card-head">
          <span class="pf-val-card-title">④ 扣费稳健性（单边 0.15%）</span>
          <span class="status-pill ${validation.costDragAnnPp <= 0.25 ? "pill-pass" : "pill-mid"}">损耗 -${validation.costDragAnnPp.toFixed(2)}pp</span>
        </div>
        <div class="pf-val-card-val mono">费后年化 ${fmtPct(net.annRet, 2, true)}</div>
        <div class="pf-val-card-sub">年化单边换手 ${(p.annTurnoverPct || 0).toFixed(1)}% · 费后夏普 ${net.sharpe.toFixed(2)} · 调仓 ${p.rebalCount || 0} 期</div>
      </div>
    `;
  }

  // Counterfactual comparison table
  const tbody = document.getElementById("pf-val-tbody");
  if (tbody) {
    const rowHtml = (name, diag, toPct, cls = "") => `
      <tr class="${cls}">
        <td>${name}</td>
        <td class="right mono ${diag.annRet >= 0 ? "up" : "down"}">${fmtPct(diag.annRet, 2, true)}</td>
        <td class="right mono">${diag.annVol.toFixed(1)}%</td>
        <td class="right mono down">${diag.maxDd.toFixed(1)}%</td>
        <td class="right mono"><strong>${diag.sharpe.toFixed(2)}</strong></td>
        <td class="right mono">${toPct === null ? "0.0%" : `${toPct.toFixed(1)}%`}</td>
      </tr>
    `;
    tbody.innerHTML = [
      rowHtml(`<strong>${esc(activeRes.label)}（费前）</strong>`, p, p.annTurnoverPct || 0, "pf-val-row-main"),
      rowHtml(`${esc(activeRes.label)}（扣单边0.15%后）`, net, p.annTurnoverPct || 0, "pf-val-row-net"),
      isDynamicMode ? rowHtml("首期权重 · 同频固定再平衡", initS, initS.annTurnoverPct || 0) : "",
      rowHtml("自选等权 · 同频再平衡", eq, eq.annTurnoverPct || 0),
      rowHtml("自选等权 · 买入持有（不调仓）", bh, 0)
    ].join("");
  }

  // Yearly audit details
  const yDetails = document.getElementById("pf-val-yearly-details");
  const ySummary = document.getElementById("pf-val-yearly-summary");
  const yBody = document.getElementById("pf-val-yearly-tbody");
  if (yDetails && yBody) {
    if (ya.total > 0) {
      yDetails.classList.remove("hidden");
      if (ySummary) {
        ySummary.textContent = `展开分年度有效性检验（${ya.total} 个完整年 · 跑赢不调仓 ${ya.winRetBh}/${ya.total} 年 · 波动低于等权 ${ya.winVolEq}/${ya.total} 年 · 回撤优于不调仓 ${ya.winDdBh}/${ya.total} 年）`;
      }
      yBody.innerHTML = ya.rows.slice().reverse().map(r => `
        <tr>
          <td class="mono"><strong>${esc(r.yr)}</strong></td>
          <td class="right mono ${r.mRet >= 0 ? "up" : "down"}">${fmtPct(r.mRet, 1, true)}</td>
          <td class="right mono ${r.bRet >= 0 ? "up" : "down"}">${fmtPct(r.bRet, 1, true)}</td>
          <td class="right mono ${r.excessBh >= 0 ? "up" : "down"}">${fmtPct(r.excessBh, 1, true)}</td>
          <td class="right mono ${r.eRet >= 0 ? "up" : "down"}">${fmtPct(r.eRet, 1, true)}</td>
          <td class="right mono ${r.mVol <= r.eVol ? "up" : ""}">${r.mVol.toFixed(1)}% / ${r.eVol.toFixed(1)}%</td>
        </tr>
      `).join("");
    } else {
      yDetails.classList.add("hidden");
    }
  }

  renderDynamicWeightsChart(ctx);
}

function renderWeightsAndIndustryExposure(ctx) {
  const titleEl = document.getElementById("pf-weights-title");
  if (titleEl) {
    titleEl.textContent = ctx.isDynamicMode
      ? `三、最新一期动态权重（${ctx.dates[ctx.dates.length - 1] || ""}）与申万行业暴露`
      : "三、静态目标权重配置方案与申万行业暴露透视";
  }
  const tbody = document.getElementById("pf-weights-tbody");
  if (tbody) {
    const wAct = ctx.activeRes.w;
    const rc = ctx.activeRes.riskContrib;
    const wCus = ctx.stratResults.custom.w;
    const wsArr = ctx.activeRes.weightStats || null;
    const rows = ctx.stocks.map((s, i) => ({
      i,
      s,
      optPct: wAct[i] * 100,
      cusPct: wCus[i] * 100,
      riskPct: rc[i],
      st: ctx.stockStats[i],
      avgR: ctx.avgCorrPerStock[i],
      ws: wsArr ? wsArr[i] : null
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
          ${r.ws && ctx.isDynamicMode ? `<span class="pf-w-range-sub">均 ${r.ws.mean.toFixed(1)}% · ${r.ws.min.toFixed(0)}~${r.ws.max.toFixed(0)}%${Number.isFinite(r.ws.biasCur) ? ` · 乖离 ${r.ws.biasCur >= 0 ? "+" : ""}${r.ws.biasCur.toFixed(1)}%` : ""}</span>` : ""}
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
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (isDiag) return isDark ? { bg: "#172033", fg: "#64748b" } : { bg: "#f1f5f9", fg: "#64748b" };
  if (r < 0) {
    const t = clamp(-r / 0.65, 0, 1);
    if (isDark) {
      return {
        bg: `rgb(${Math.round(23 - t * 10)},${Math.round(32 + t * 116)},${Math.round(51 + t * 85)})`,
        fg: "#f1f5f9"
      };
    }
    return {
      bg: `rgb(${Math.round(248 - t * 233)},${Math.round(252 - t * 134)},${Math.round(251 - t * 141)})`,
      fg: t >= 0.55 ? "#ffffff" : "#0f4c45"
    };
  }
  const t = clamp(r / 0.95, 0, 1);
  if (isDark) {
    if (t < 0.45) {
      const u = t / 0.45;
      return { bg: `rgb(${Math.round(23 + u * 97)},${Math.round(32 + u * 36)},${Math.round(51 - u * 13)})`, fg: "#f1f5f9" };
    }
    const u = (t - 0.45) / 0.55;
    return { bg: `rgb(${Math.round(120 + u * 65)},${Math.round(68 - u * 16)},${Math.round(38 + u * 14)})`, fg: "#f8fafc" };
  }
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

  // 2. Strategy PK Table vs Buy&Hold & ALL_A
  const pkBody = document.getElementById("pf-pk-tbody");
  if (pkBody) {
    const order = ["rel_bias", "inv_vol", "erc", "min_vol", "max_div", "max_sharpe", "equal", "custom"];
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

    const bh = ctx.buyHoldDiag;
    const bhRow = `<tr class="pf-pk-bh">
      <td><strong>等权买入持有 (不调仓)</strong></td>
      <td class="right mono ${bh.periodRet >= 0 ? "up" : "down"}">${fmtPct(bh.periodRet, 1, true)}</td>
      <td class="right mono ${bh.annRet >= 0 ? "up" : "down"}">${fmtPct(bh.annRet, 1, true)}</td>
      <td class="right mono">${bh.annVol.toFixed(1)}%</td>
      <td class="right mono down">${bh.maxDd.toFixed(1)}%</td>
      <td class="right mono"><strong>${bh.sharpe.toFixed(2)}</strong></td>
      <td class="right mono flat">0换手</td>
    </tr>`;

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
    pkBody.innerHTML = rowsHtml + bhRow + benchRow;
  }
}

export function syncPortfolioControls() {
  const st = STATE.portfolio;
  const isDyn = st.optMode === "dynamic";
  const isRelBias = st.strategy === "rel_bias";
  if (isDyn && st.rebalance === "buy_hold") {
    st.rebalance = "quarterly";
  }
  document.querySelectorAll("#seg-pf-window button").forEach(b => b.classList.toggle("active", b.dataset.val === st.window));
  document.querySelectorAll("#seg-pf-strategy button").forEach(b => b.classList.toggle("active", b.dataset.val === st.strategy));
  document.querySelectorAll("#seg-pf-cap button").forEach(b => b.classList.toggle("active", String(b.dataset.val) === String(st.weightCap)));
  document.querySelectorAll("#seg-pf-floor button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(st.weightFloor ?? 0.05)));
  document.querySelectorAll("#seg-pf-rebal button").forEach(b => {
    const disableBh = isDyn && b.dataset.val === "buy_hold";
    b.disabled = disableBh;
    if (disableBh) b.title = "滚动动态调仓需按周期触发，若需对比不调仓请直接查看下方「等权买入持有」对照行";
    b.classList.toggle("active", b.dataset.val === st.rebalance);
  });
  document.querySelectorAll("#seg-pf-opt-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.optMode || "static")));
  document.querySelectorAll("#seg-pf-lookback button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(st.lookback || 120)));
  document.querySelectorAll("#seg-pf-vol-est button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.volEstimator || "ewma")));
  document.querySelectorAll("#seg-pf-align-start button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.alignStart || "lock")));
  document.getElementById("wrap-pf-align-start")?.classList.toggle("hidden", !isDyn);
  document.querySelectorAll("#seg-pf-bias-dir button").forEach(b => b.classList.toggle("active", b.dataset.val === (st.biasDir || "revert")));
  document.querySelectorAll("#seg-pf-bias-strength button").forEach(b => b.classList.toggle("active", Number(b.dataset.val) === Number(st.biasStrength || 1)));
  document.getElementById("pf-dyn-params-row")?.classList.toggle("hidden", !isDyn && !isRelBias);
  document.getElementById("wrap-pf-bias-dir")?.classList.toggle("hidden", !isRelBias);
  document.getElementById("wrap-pf-bias-strength")?.classList.toggle("hidden", !isRelBias);
  const fHint = document.getElementById("pf-dyn-formula-hint");
  if (fHint) {
    const flPct = Math.round((Number(st.weightFloor ?? 0.05) || 0) * 100);
    const capPct = Math.round((Number(st.weightCap) || 0.35) * 100);
    const boundTxt = `单股约束 ${flPct}%~${capPct >= 100 ? "不限" : `${capPct}%`}`;
    fHint.textContent = isRelBias
      ? `相对乖离公式：Rᵢ = Pᵢ/MA_${Number(st.lookback) || 120}，相对乖离 ΔBᵢ = Rᵢ/R̄ − 1，按 wᵢ ∝ (1/σᵢ)·exp(${st.biasDir === "momentum" ? "+" : "−"}${Number(st.biasStrength) || 1}·ΔBᵢ/σᵢ) 调仓（${boundTxt}）`
      : `完全样本外 Walk-Forward：每次调仓仅用调仓日前历史数据测算各股波动率并分配目标比例（${boundTxt}），自动验证相对不调仓与等权再平衡的真实净增效`;
  }
}

export function renderPortfolioAll() {
  renderPortfolioWatchlistBar();
  syncPortfolioControls();
  const ctx = computePortfolioAnalysis();
  if (!ctx) {
    const note = document.getElementById("pf-align-note");
    if (note) note.textContent = "请至少勾选 2 只具有共同历史交易日的自选股，或点击上方「载入示例组合 (5只)」快速体验。";
    const verdict = document.getElementById("pf-val-verdict");
    if (verdict) {
      verdict.className = "status-pill pill-fail";
      verdict.textContent = "待添加";
    }
    const valSummary = document.getElementById("pf-val-summary");
    if (valSummary) valSummary.textContent = "加入至少 2 只自选股后自动测算动态调仓与反事实对照";
    const valTbody = document.getElementById("pf-val-tbody");
    if (valTbody) valTbody.innerHTML = `<tr><td colspan="6" class="center flat" style="padding:20px;">请先添加自选股以运行对照检验</td></tr>`;
    const wtTbody = document.getElementById("pf-weights-tbody");
    if (wtTbody) wtTbody.innerHTML = `<tr><td colspan="9" class="center flat" style="padding:20px;">暂无标的</td></tr>`;
    const pkTbody = document.getElementById("pf-pk-tbody");
    if (pkTbody) pkTbody.innerHTML = `<tr><td colspan="7" class="center flat" style="padding:20px;">暂无标的</td></tr>`;
    const navSvg = document.getElementById("pf-nav-svg");
    if (navSvg) navSvg.innerHTML = `<text x="50%" y="50%" text-anchor="middle" fill="#64748b" font-size="13">暂无自选组合 · 添加 ≥2 只标的或载入示例组合后自动绘图</text>`;
    const ddSvg = document.getElementById("pf-dd-svg");
    if (ddSvg) ddSvg.innerHTML = `<text x="50%" y="50%" text-anchor="middle" fill="#64748b" font-size="13">添加标的后自动绘制回撤轨迹</text>`;
    const dynSvg = document.getElementById("pf-dyn-w-svg");
    if (dynSvg) dynSvg.innerHTML = `<text x="50%" y="50%" text-anchor="middle" fill="#64748b" font-size="13">添加标的后自动绘制动态权重演变</text>`;
    const expWrap = document.getElementById("pf-industry-exposure");
    if (expWrap) expWrap.innerHTML = `<div class="flat" style="text-align:center;padding:30px 0;">暂无行业暴露数据</div>`;
    const corrEl = document.getElementById("pf-corr-matrix");
    if (corrEl) corrEl.innerHTML = `<div class="flat" style="text-align:center;padding:30px 0;">暂无相关性数据</div>`;
    return;
  }
  renderPortfolioKpis(ctx);
  renderDualNavAndDdCharts(ctx);
  renderDynamicValidationPanel(ctx);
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
  document.getElementById("pf-watchlist-pills")?.addEventListener("click", (e) => {
    if (!e.target.closest("#btn-pf-load-sample")) return;
    const sample = [
      { code: "600519.SH", name: "贵州茅台" },
      { code: "600036.SH", name: "招商银行" },
      { code: "601318.SH", name: "中国平安" },
      { code: "600900.SH", name: "长江电力" },
      { code: "002594.SZ", name: "比亚迪" }
    ];
    for (const s of sample) {
      if (!STATE.watchlist.some(x => x.code === s.code)) {
        STATE.watchlist.push({ ...s });
      }
    }
    STATE.portfolio.excludedCodes = [];
    saveWatchlist();
    if (typeof _handlers.onWatchlistChanged === "function") _handlers.onWatchlistChanged();
    loadPortfolioData(false);
  });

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
  bindSeg("seg-pf-floor", "weightFloor", false);
  bindSeg("seg-pf-rebal", "rebalance", false);
  bindSeg("seg-pf-opt-mode", "optMode", false);
  bindSeg("seg-pf-lookback", "lookback", false);
  bindSeg("seg-pf-vol-est", "volEstimator", false);
  bindSeg("seg-pf-align-start", "alignStart", false);
  bindSeg("seg-pf-bias-dir", "biasDir", false);
  bindSeg("seg-pf-bias-strength", "biasStrength", false);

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
  if (STATE.activeTab === "portfolio" && _lastComputed) {
    renderDualNavAndDdCharts(_lastComputed);
    renderDynamicWeightsChart(_lastComputed);
  }
}
