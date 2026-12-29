import { esc, fmtNum, fmtPct, fmtMoneyShort, median, clamp, downloadCsv } from "./utils.js";
import { STATE } from "./state.js";
import { quantFetch, showGlobalAlert, clearGlobalAlert } from "./api.js";
import {
  setIndustryPcaHandlers,
  renderIndustryPcaSection,
  bindIndustryPcaEvents,
  resizeIndustryPcaCharts
} from "./industry-pca.js";

const CORE_12_NAMES = new Set([
  "银行", "煤炭", "石油石化", "公用事业",
  "有色金属", "基础化工",
  "食品饮料", "医药生物",
  "电子", "通信", "计算机", "电力设备"
]);

const GROUP_ORDER = [
  "大金融",
  "能源公用",
  "周期材料",
  "大消费医药",
  "地产基建综合",
  "高端制造",
  "科技TMT",
  "其他"
];

const SCOPE_GROUP_FILTER = {
  dividend: new Set(["大金融", "能源公用"]),
  cycle: new Set(["能源公用", "周期材料", "地产基建综合"]),
  tech_mfg: new Set(["科技TMT", "高端制造"]),
  consumer: new Set(["大消费医药"])
};

// ==================== Math & Statistics ====================

function toFloatSeries(arr) {
  const n = arr?.length || 0;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = arr[i];
    out[i] = (v !== null && v !== undefined && Number.isFinite(v)) ? v : NaN;
  }
  return out;
}

function pearsonCorrFast(a, b) {
  const n = Math.min(a.length, b.length);
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    if (x === x && y === y) {
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
      cnt++;
    }
  }
  if (cnt < 5) return null;
  const vx = sxx - (sx * sx) / cnt;
  const vy = syy - (sy * sy) / cnt;
  const denom = Math.sqrt(Math.max(vx, 0) * Math.max(vy, 0));
  if (denom < 1e-12) return null;
  const cov = sxy - (sx * sy) / cnt;
  return clamp(cov / denom, -1, 1);
}

function computeResidualsFast(rets, benchRets) {
  const n = Math.min(rets.length, benchRets.length);
  const out = new Float64Array(n);
  out.fill(NaN);
  let sx = 0, sy = 0, syy = 0, sxy = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const x = rets[i], y = benchRets[i];
    if (x === x && y === y) {
      sx += x;
      sy += y;
      syy += y * y;
      sxy += x * y;
      cnt++;
    }
  }
  if (cnt < 5) {
    out.set(rets.subarray(0, n));
    return out;
  }
  const mx = sx / cnt;
  const my = sy / cnt;
  const vb = syy - cnt * my * my;
  const cov = sxy - cnt * mx * my;
  const beta = vb > 1e-12 ? cov / vb : 0;
  const alpha = mx - beta * my;
  for (let i = 0; i < n; i++) {
    const x = rets[i], y = benchRets[i];
    if (x === x && y === y) {
      out[i] = x - alpha - beta * y;
    }
  }
  return out;
}

function computeRollingCorr(a, b, win) {
  const n = Math.min(a?.length || 0, b?.length || 0);
  const out = new Array(n).fill(null);
  if (n < win || win < 5) return out;
  const minValid = Math.max(5, Math.floor(win * 0.7));
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    if (x !== null && x !== undefined && y !== null && y !== undefined && x === x && y === y) {
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
      cnt++;
    }
    if (i >= win) {
      const ox = a[i - win], oy = b[i - win];
      if (ox !== null && ox !== undefined && oy !== null && oy !== undefined && ox === ox && oy === oy) {
        sx -= ox;
        sy -= oy;
        sxx -= ox * ox;
        syy -= oy * oy;
        sxy -= ox * oy;
        cnt--;
      }
    }
    if (i >= win - 1 && cnt >= minValid) {
      const vx = sxx - (sx * sx) / cnt;
      const vy = syy - (sy * sy) / cnt;
      const denom = Math.sqrt(Math.max(vx, 0) * Math.max(vy, 0));
      if (denom > 1e-12) {
        const cov = sxy - (sx * sy) / cnt;
        out[i] = clamp(cov / denom, -1, 1);
      }
    }
  }
  return out;
}

function ensureNav(obj) {
  if (!obj) return [];
  if (Array.isArray(obj.nav)) return obj.nav;
  const rets = obj.returns || [];
  const nav = new Array(rets.length);
  let cur = 100.0;
  for (let i = 0; i < rets.length; i++) {
    if (i > 0) {
      const r = rets[i];
      if (r !== null && r !== undefined && Number.isFinite(r)) {
        cur *= (1.0 + r);
      }
    }
    nav[i] = Math.round(cur * 10000) / 10000;
  }
  obj.nav = nav;
  return nav;
}

function buildDecimatedPath(arr, xOf, yOf, maxBuckets = 260) {
  const n = arr.length;
  if (n <= maxBuckets * 2) {
    let d = "";
    for (let i = 0; i < n; i++) {
      const v = arr[i];
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      d += (d ? "L" : "M") + xOf(i).toFixed(1) + "," + yOf(v).toFixed(1);
    }
    return d;
  }
  let d = "";
  const emit = (idx, val) => {
    d += (d ? "L" : "M") + xOf(idx).toFixed(1) + "," + yOf(val).toFixed(1);
  };
  const step = n / maxBuckets;
  for (let b = 0; b < maxBuckets; b++) {
    const s = Math.floor(b * step);
    const e = Math.min(n, Math.floor((b + 1) * step));
    let minIdx = -1, maxIdx = -1, minV = Infinity, maxV = -Infinity;
    for (let i = s; i < e; i++) {
      const v = arr[i];
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      if (v < minV) { minV = v; minIdx = i; }
      if (v > maxV) { maxV = v; maxIdx = i; }
    }
    if (minIdx === -1) continue;
    if (minIdx === maxIdx) {
      emit(minIdx, minV);
    } else if (minIdx < maxIdx) {
      emit(minIdx, minV);
      emit(maxIdx, maxV);
    } else {
      emit(maxIdx, maxV);
      emit(minIdx, minV);
    }
  }
  return d;
}

/**
 * UPGMA average-linkage hierarchical clustering on correlation matrix.
 * Orders leaves so correlated blocks sit cleanly along the diagonal,
 * with lower avg-correlation (defensive/independent) clusters placed first.
 */
function clusterSortIndices(corrMat, avgCorrs) {
  const n = corrMat.length;
  if (n <= 2) return Array.from({ length: n }, (_, i) => i);

  // Pairwise distance matrix d = 1 - r
  const dist = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return 0;
      const r = corrMat[i][j];
      return r !== null && Number.isFinite(r) ? (1 - r) : 1;
    })
  );

  let clusters = Array.from({ length: n }, (_, i) => ({
    leaves: [i],
    score: avgCorrs[i] ?? 0
  }));

  while (clusters.length > 1) {
    let bestI = 0, bestJ = 1, bestD = Infinity;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        let sumD = 0;
        const li = clusters[i].leaves;
        const lj = clusters[j].leaves;
        for (let a = 0; a < li.length; a++) {
          for (let b = 0; b < lj.length; b++) {
            sumD += dist[li[a]][lj[b]];
          }
        }
        const avgD = sumD / (li.length * lj.length);
        if (avgD < bestD) {
          bestD = avgD;
          bestI = i;
          bestJ = j;
        }
      }
    }
    const cA = clusters[bestI];
    const cB = clusters[bestJ];
    // Deterministic branch ordering: place lower avgCorr branch on left,
    // and flip edge orientation for smooth boundary transition.
    const left = cA.score <= cB.score ? cA : cB;
    const right = cA.score <= cB.score ? cB : cA;

    const lLeaves = left.leaves;
    const rLeaves = right.leaves;
    const candidates = [
      [lLeaves, rLeaves],
      [lLeaves.slice().reverse(), rLeaves],
      [lLeaves, rLeaves.slice().reverse()],
      [lLeaves.slice().reverse(), rLeaves.slice().reverse()]
    ];
    let bestLeaves = [...lLeaves, ...rLeaves];
    let bestBorder = Infinity;
    for (const [ll, rr] of candidates) {
      const borderD = dist[ll[ll.length - 1]][rr[0]];
      if (borderD < bestBorder) {
        bestBorder = borderD;
        bestLeaves = [...ll, ...rr];
      }
    }
    const mergedScore = bestLeaves.reduce((s, idx) => s + (avgCorrs[idx] ?? 0), 0) / bestLeaves.length;
    clusters.splice(bestJ, 1);
    clusters[bestI] = { leaves: bestLeaves, score: mergedScore };
  }

  return clusters[0].leaves;
}

// ==================== Color & Formatting ====================

function _relLum(r, g, b) {
  const ch = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function corrCellColors(r, isDiag) {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (isDiag) {
    return isDark ? { bg: "#172033", fg: "#64748b" } : { bg: "#f8fafc", fg: "#64748b" };
  }
  if (r === null || !Number.isFinite(r)) {
    return isDark ? { bg: "#131c2e", fg: "#64748b" } : { bg: "#fafaf9", fg: "#64748b" };
  }
  if (r < 0) {
    // Negative correlation -> Teal / Emerald-Blue (strong diversification)
    const t = clamp(-r / 0.72, 0, 1);
    if (isDark) {
      const rr = Math.round(23 + t * (13 - 23));
      const gg = Math.round(32 + t * (148 - 32));
      const bb = Math.round(51 + t * (136 - 51));
      const fg = _relLum(rr, gg, bb) < 0.30 ? "#f1f5f9" : "#0f172a";
      return { bg: `rgb(${rr},${gg},${bb})`, fg };
    }
    const rr = Math.round(248 - t * (248 - 15));
    const gg = Math.round(252 - t * (252 - 118));
    const bb = Math.round(251 - t * (251 - 110));
    const fg = _relLum(rr, gg, bb) < 0.30 ? "#ffffff" : "#0f172a";
    return { bg: `rgb(${rr},${gg},${bb})`, fg };
  }
  // Positive correlation -> Warm Paper -> Amber -> Terracotta/Crimson
  const t = clamp(r / 0.95, 0, 1);
  let rr, gg, bb;
  if (isDark) {
    if (t < 0.45) {
      const u = t / 0.45;
      rr = Math.round(23 + u * (120 - 23));
      gg = Math.round(32 + u * (68 - 32));
      bb = Math.round(51 + u * (38 - 51));
    } else {
      const u = (t - 0.45) / 0.55;
      rr = Math.round(120 + u * (185 - 120));
      gg = Math.round(68 - u * (68 - 52));
      bb = Math.round(38 + u * (52 - 38));
    }
    const fg = _relLum(rr, gg, bb) < 0.34 ? "#f8fafc" : "#0f172a";
    return { bg: `rgb(${rr},${gg},${bb})`, fg };
  }
  if (t < 0.45) {
    const u = t / 0.45;
    rr = Math.round(252 + u * (254 - 252));
    gg = Math.round(251 - u * (251 - 235));
    bb = Math.round(248 - u * (248 - 195));
  } else {
    const u = (t - 0.45) / 0.55;
    rr = Math.round(254 - u * (254 - 185));
    gg = Math.round(235 - u * (235 - 36));
    bb = Math.round(195 - u * (195 - 36));
  }
  const fg = _relLum(rr, gg, bb) < 0.30 ? "#ffffff" : "#0f172a";
  return { bg: `rgb(${rr},${gg},${bb})`, fg };
}

function fmtCorrCell(r, compact) {
  if (r === null || !Number.isFinite(r)) return "--";
  if (Math.abs(r - 1) < 1e-6) return "1.0";
  if (!compact) return r.toFixed(2);
  const s = r.toFixed(2);
  if (s === "-0.00" || s === "0.00") return ".00";
  if (s.startsWith("-0.")) return `-${s.slice(2)}`;
  if (s.startsWith("0.")) return s.slice(1);
  return s;
}

function getEffectiveRollWin() {
  const st = STATE.industry;
  if (st.freq === "weekly") {
    return st.rollWin >= 100 ? 52 : 26;
  }
  return st.rollWin >= 100 ? 120 : 60;
}

// ==================== Computation Cache for Active View ====================

let _lastComputed = null;
let _corrStage1Cache = { dataRef: null, scopeKey: "", val: null };
let _corrStage2Cache = { stage1Ref: null, viewKey: "", val: null };

function getScopedIndustries(allInds) {
  const st = STATE.industry;
  if (!Array.isArray(allInds) || !allInds.length) return [];
  if (st.scope === "all") return allInds.slice();
  if (st.scope === "core") {
    return allInds.filter(x => CORE_12_NAMES.has(x.name));
  }
  if (SCOPE_GROUP_FILTER[st.scope]) {
    const allowed = SCOPE_GROUP_FILTER[st.scope];
    return allInds.filter(x => allowed.has(x.sector_group));
  }
  if (st.scope === "custom") {
    if (!st.customCodes.length) {
      st.customCodes = allInds.filter(x => CORE_12_NAMES.has(x.name)).map(x => x.code);
    }
    const set = new Set(st.customCodes);
    const chosen = allInds.filter(x => set.has(x.code));
    return chosen.length >= 2 ? chosen : allInds.slice(0, 12);
  }
  return allInds.slice();
}

function computeActiveAnalysis() {
  const data = STATE.industry.data;
  if (!data || !Array.isArray(data.industries) || data.industries.length < 2) {
    _lastComputed = null;
    return null;
  }

  const st = STATE.industry;
  const scoped = getScopedIndustries(data.industries);
  const n = scoped.length;
  if (n < 2) {
    _lastComputed = null;
    return null;
  }

  // Stage 1 cache: raw & residual matrices keyed by (data, scoped codes)
  const scopeKey = `${st.scope}|${scoped.map(x => x.code).join(",")}`;
  let s1;
  if (_corrStage1Cache.dataRef === data && _corrStage1Cache.scopeKey === scopeKey && _corrStage1Cache.val) {
    s1 = _corrStage1Cache.val;
  } else {
    const an = data.analytics;
    const precompOk = Boolean(
      an &&
      Array.isArray(an.codes) &&
      an.codes.length === n &&
      Array.isArray(an.raw_corr) &&
      Array.isArray(an.res_corr) &&
      an.codes.every((c, i) => c === scoped[i].code)
    );
    const benchF = toFloatSeries(data.benchmark?.returns || []);
    const rawSeries = scoped.map(ind => toFloatSeries(ind.returns || []));

    if (precompOk) {
      // Zero-compute fast path: reuse backend NumPy precomputed 31x31 matrices; residuals computed lazily for selected pair only
      s1 = {
        scoped,
        benchF,
        rawSeries,
        resSeries: new Array(n).fill(null),
        rawMat: an.raw_corr,
        resMat: an.res_corr,
        analytics: an
      };
    } else {
      const resSeries = rawSeries.map(rs => computeResidualsFast(rs, benchF));
      const rawMat = Array.from({ length: n }, () => new Array(n).fill(null));
      const resMat = Array.from({ length: n }, () => new Array(n).fill(null));
      for (let i = 0; i < n; i++) {
        rawMat[i][i] = 1;
        resMat[i][i] = 1;
        for (let j = i + 1; j < n; j++) {
          const rr = pearsonCorrFast(rawSeries[i], rawSeries[j]);
          const nr = pearsonCorrFast(resSeries[i], resSeries[j]);
          rawMat[i][j] = rr;
          rawMat[j][i] = rr;
          resMat[i][j] = nr;
          resMat[j][i] = nr;
        }
      }
      s1 = { scoped, benchF, rawSeries, resSeries, rawMat, resMat, analytics: null };
    }
    _corrStage1Cache = { dataRef: data, scopeKey, val: s1 };
    _corrStage2Cache = { stage1Ref: null, viewKey: "", val: null };
  }

  // Stage 2 cache: display ordering (including UPGMA clustering) & summary stats
  const viewKey = `${st.corrMode}|${st.sortMode}`;
  let s2;
  if (_corrStage2Cache.stage1Ref === s1 && _corrStage2Cache.viewKey === viewKey && _corrStage2Cache.val) {
    s2 = _corrStage2Cache.val;
  } else {
    const { rawSeries, resSeries, rawMat, resMat } = s1;
    const activeMatRaw = st.corrMode === "residual" ? resMat : rawMat;
    const rawAvgCorrs = [];
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const v = activeMatRaw[i][j];
        if (v !== null && Number.isFinite(v)) { sum += v; cnt++; }
      }
      rawAvgCorrs.push(cnt ? sum / cnt : null);
    }

    let order = Array.from({ length: n }, (_, i) => i);
    if (st.sortMode === "cluster") {
      order = clusterSortIndices(activeMatRaw, rawAvgCorrs);
    } else if (st.sortMode === "mcap") {
      order.sort((a, b) => (scoped[b].total_mcap || 0) - (scoped[a].total_mcap || 0));
    } else if (st.sortMode === "group") {
      order.sort((a, b) => {
        const ga = GROUP_ORDER.indexOf(scoped[a].sector_group);
        const gb = GROUP_ORDER.indexOf(scoped[b].sector_group);
        const da = ga === -1 ? 99 : ga;
        const db = gb === -1 ? 99 : gb;
        if (da !== db) return da - db;
        return (scoped[b].total_mcap || 0) - (scoped[a].total_mcap || 0);
      });
    } else if (st.sortMode === "avg_corr") {
      order.sort((a, b) => (rawAvgCorrs[a] ?? 9) - (rawAvgCorrs[b] ?? 9));
    }

    const items = order.map(idx => scoped[idx]);
    const ordRawSeries = order.map(idx => rawSeries[idx]);
    const ordResSeries = order.map(idx => resSeries[idx]);
    const ordRawMat = order.map(i => order.map(j => rawMat[i][j]));
    const ordResMat = order.map(i => order.map(j => resMat[i][j]));
    const activeMat = st.corrMode === "residual" ? ordResMat : ordRawMat;
    const avgCorrs = order.map(idx => rawAvgCorrs[idx]);

    const offDiag = [];
    let minPair = null;
    let maxPair = null;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const v = activeMat[i][j];
        if (v === null || !Number.isFinite(v)) continue;
        offDiag.push(v);
        if (!minPair || v < minPair.val) {
          minPair = { i, j, a: items[i], b: items[j], val: v, raw: ordRawMat[i][j], res: ordResMat[i][j] };
        }
        if (!maxPair || v > maxPair.val) {
          maxPair = { i, j, a: items[i], b: items[j], val: v, raw: ordRawMat[i][j], res: ordResMat[i][j] };
        }
      }
    }

    const meanCorr = offDiag.length ? offDiag.reduce((s, x) => s + x, 0) / offDiag.length : null;
    const medCorr = median(offDiag);
    const negSharePct = offDiag.length
      ? (offDiag.filter(x => x < 0).length / offDiag.length) * 100
      : 0;

    const diversifiers = items
      .map((ind, idx) => ({ ind, idx, avgCorr: avgCorrs[idx] }))
      .filter(x => x.avgCorr !== null)
      .sort((a, b) => a.avgCorr - b.avgCorr);

    const codeToIdx = new Map(items.map((x, idx) => [x.code, idx]));
    s2 = {
      order,
      benchF: s1.benchF,
      analytics: s1.analytics,
      items,
      codeToIdx,
      ordRawSeries,
      ordResSeries,
      ordRawMat,
      ordResMat,
      activeMat,
      avgCorrs,
      meanCorr,
      medCorr,
      negSharePct,
      pairCount: offDiag.length,
      minPair,
      maxPair,
      diversifiers
    };
    _corrStage2Cache = { stage1Ref: s1, viewKey, val: s2 };
  }

  // Validate / auto-select active pair
  let idxA = s2.codeToIdx.get(st.pairA);
  let idxB = s2.codeToIdx.get(st.pairB);
  if (idxA === undefined || idxB === undefined || idxA === idxB) {
    if (s2.minPair) {
      idxA = s2.minPair.i;
      idxB = s2.minPair.j;
    } else {
      idxA = 0;
      idxB = Math.min(1, n - 1);
    }
    st.pairA = s2.items[idxA].code;
    st.pairB = s2.items[idxB].code;
  }

  _lastComputed = {
    meta: data.meta,
    dates: data.dates || [],
    benchmark: data.benchmark || null,
    allIndustries: data.industries,
    ...s2,
    idxA,
    idxB
  };
  return _lastComputed;
}

// ==================== Rendering: KPIs, Picker & Matrix ====================

function renderCustomPicker(allInds) {
  const wrap = document.getElementById("ind-custom-picker");
  if (!wrap) return;
  const st = STATE.industry;
  wrap.classList.toggle("hidden", st.scope !== "custom");
  if (st.scope !== "custom") return;

  const selected = new Set(st.customCodes);
  const byGroup = new Map();
  for (const ind of allInds) {
    const g = ind.sector_group || "其他";
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(ind);
  }

  const groupsHtml = GROUP_ORDER.filter(g => byGroup.has(g)).map(g => {
    const pills = byGroup.get(g).map(ind => {
      const on = selected.has(ind.code);
      return `<button type="button" class="ind-pick-pill${on ? " active" : ""}" data-code="${esc(ind.code)}">${esc(ind.name)}</button>`;
    }).join("");
    return `<div class="ind-pick-group"><span class="ind-pick-glabel">${esc(g)}</span><div class="ind-pick-pills">${pills}</div></div>`;
  }).join("");

  wrap.innerHTML = `
    <div class="ind-pick-bar">
      <span class="ind-pick-summary">已选 <strong class="mono">${selected.size}</strong> / ${allInds.length} 个申万一级行业（至少选 2 个）</span>
      <div class="ind-pick-actions">
        <button type="button" class="preset-btn" data-pick-action="all">全选</button>
        <button type="button" class="preset-btn" data-pick-action="core">哑铃核心12</button>
        <button type="button" class="preset-btn" data-pick-action="top10">前10大市值</button>
      </div>
    </div>
    <div class="ind-pick-groups">${groupsHtml}</div>
  `;
}

function renderSummaryKpis(ctx) {
  const st = STATE.industry;
  const modeLbl = st.corrMode === "residual" ? "去大盘残差" : "原始收益率";
  const wtLbl = st.weighting === "equal" ? "等权指数" : "流通市值加权";
  const freqLbl = st.freq === "weekly" ? "周频" : "日频";

  const k1Val = document.getElementById("ind-kpi1-val");
  const k1Pill = document.getElementById("ind-kpi1-pill");
  const k1Meta = document.getElementById("ind-kpi1-meta");
  if (k1Val) {
    k1Val.textContent = ctx.meanCorr !== null ? ctx.meanCorr.toFixed(3) : "--";
    if (k1Pill) {
      const high = ctx.meanCorr !== null && ctx.meanCorr >= 0.55;
      const low = ctx.meanCorr !== null && ctx.meanCorr <= 0.25;
      k1Pill.className = `status-pill ${low ? "pill-pass" : (high ? "pill-hot" : "pill-mid")}`;
      k1Pill.textContent = low ? "显著分化" : (high ? "高度同频" : "温和联动");
    }
    if (k1Meta) {
      k1Meta.textContent = `中位数 ${ctx.medCorr !== null ? ctx.medCorr.toFixed(3) : "--"} · 负相关占比 ${ctx.negSharePct.toFixed(1)}% · ${ctx.pairCount} 组行业对（${modeLbl}）`;
    }
  }

  const k2Val = document.getElementById("ind-kpi2-val");
  const k2Pill = document.getElementById("ind-kpi2-pill");
  const k2Meta = document.getElementById("ind-kpi2-meta");
  const k2Card = document.getElementById("ind-kpi2-card");
  if (k2Val && ctx.minPair) {
    k2Val.textContent = `${ctx.minPair.a.name} × ${ctx.minPair.b.name}`;
    if (k2Pill) {
      k2Pill.className = `status-pill ${ctx.minPair.val < 0 ? "pill-pass" : "pill-mid"}`;
      k2Pill.textContent = `r = ${ctx.minPair.val >= 0 ? "+" : ""}${ctx.minPair.val.toFixed(3)}`;
    }
    if (k2Meta) {
      k2Meta.textContent = `原始 ${ctx.minPair.raw !== null ? ctx.minPair.raw.toFixed(2) : "--"} / 去大盘 ${ctx.minPair.res !== null ? ctx.minPair.res.toFixed(2) : "--"} · 点击定位走势`;
    }
    if (k2Card) {
      k2Card.dataset.pairA = ctx.minPair.a.code;
      k2Card.dataset.pairB = ctx.minPair.b.code;
    }
  }

  const k3Val = document.getElementById("ind-kpi3-val");
  const k3Pill = document.getElementById("ind-kpi3-pill");
  const k3Meta = document.getElementById("ind-kpi3-meta");
  const k3Card = document.getElementById("ind-kpi3-card");
  if (k3Val && ctx.maxPair) {
    k3Val.textContent = `${ctx.maxPair.a.name} × ${ctx.maxPair.b.name}`;
    if (k3Pill) {
      k3Pill.className = "status-pill pill-hot";
      k3Pill.textContent = `r = ${ctx.maxPair.val >= 0 ? "+" : ""}${ctx.maxPair.val.toFixed(3)}`;
    }
    if (k3Meta) {
      k3Meta.textContent = `原始 ${ctx.maxPair.raw !== null ? ctx.maxPair.raw.toFixed(2) : "--"} / 去大盘 ${ctx.maxPair.res !== null ? ctx.maxPair.res.toFixed(2) : "--"} · 点击定位走势`;
    }
    if (k3Card) {
      k3Card.dataset.pairA = ctx.maxPair.a.code;
      k3Card.dataset.pairB = ctx.maxPair.b.code;
    }
  }

  const k4Val = document.getElementById("ind-kpi4-val");
  const k4Pill = document.getElementById("ind-kpi4-pill");
  const k4Meta = document.getElementById("ind-kpi4-meta");
  if (k4Val && ctx.diversifiers.length) {
    const top3 = ctx.diversifiers.slice(0, 3);
    k4Val.textContent = top3.map(x => x.ind.name).join(" · ");
    if (k4Pill) {
      k4Pill.className = "status-pill pill-pass";
      k4Pill.textContent = `均 r = ${top3[0].avgCorr.toFixed(2)}`;
    }
    if (k4Meta) {
      k4Meta.textContent = `${top3.map(x => `${x.ind.name}(${x.avgCorr.toFixed(2)})`).join(" / ")} · ${wtLbl}/${freqLbl}`;
    }
  }

  const title1 = document.getElementById("ind-matrix-title");
  if (title1) {
    title1.textContent = `一、申万一级行业${st.weighting === "equal" ? "等权" : "流通市值加权"}相关性热力矩阵`;
  }
  const navTitle = document.getElementById("ind-pair-nav-title");
  if (navTitle) {
    navTitle.textContent = `归一化${st.weighting === "equal" ? "等权" : "流通市值加权"}净值走势（基期 = 100）`;
  }
  const title3 = document.getElementById("ind-summary-title");
  if (title3) {
    title3.textContent = `四、申万一级自建${st.weighting === "equal" ? "等权" : "流通市值加权"}指数画像与分散度排行`;
  }
  const subtitle = document.getElementById("ind-matrix-desc");
  if (subtitle && ctx.meta) {
    const m = ctx.meta;
    subtitle.textContent = `${m.start_date} ~ ${m.end_date} · ${m.return_obs}期${freqLbl} · ${wtLbl} · ${modeLbl}`;
  }
}

let _matrixViewMode = "auto";
let _lastRenderedMatrixMode = "";
let _rankBaseCode = "";
let _matrixResizeObserver = null;

function resolveEffectiveMatrixView(width, n) {
  if (_matrixViewMode !== "auto") return _matrixViewMode;
  if (n <= 12) return "numeric";
  if (width > 0 && width < 600) return "rank";
  if (width > 0 && width < 1060) return "blocks";
  return "numeric";
}

function renderCorrRankingView(container, ctx) {
  const { items, activeMat, ordRawMat, ordResMat } = ctx;
  const tip = document.getElementById("ind-matrix-tooltip");
  if (tip) tip.style.display = "none";

  let baseIdx = items.findIndex(it => it.code === _rankBaseCode);
  if (baseIdx < 0) baseIdx = Math.max(0, Math.min(ctx.idxA || 0, items.length - 1));
  const baseItem = items[baseIdx];
  _rankBaseCode = baseItem.code;

  const entries = [];
  for (let j = 0; j < items.length; j++) {
    if (j === baseIdx) continue;
    const r = activeMat[baseIdx][j];
    if (r === null || !Number.isFinite(r)) continue;
    entries.push({
      idx: j,
      item: items[j],
      r,
      rawR: ordRawMat[baseIdx][j],
      resR: ordResMat[baseIdx][j]
    });
  }
  entries.sort((a, b) => a.r - b.r);

  const minE = entries[0];
  const maxE = entries[entries.length - 1];
  const maxAbs = Math.max(0.4, ...entries.map(e => Math.abs(e.r)));

  const optionsHtml = items.map(it =>
    `<option value="${esc(it.code)}"${it.code === baseItem.code ? " selected" : ""}>${esc(it.name)}（${esc(it.sector_group)}）</option>`
  ).join("");

  const rowsHtml = entries.map(e => {
    const pct = clamp((Math.abs(e.r) / maxAbs) * 50, 1, 50);
    const isNeg = e.r < 0;
    const barStyle = isNeg
      ? `right:50%;width:${pct.toFixed(1)}%;background:${corrCellColors(e.r, false).bg};`
      : `left:50%;width:${pct.toFixed(1)}%;background:${corrCellColors(e.r, false).bg};`;
    const valCls = isNeg ? "is-neg" : "is-pos";
    const isActivePair = (e.item.code === STATE.industry.pairA && baseItem.code === STATE.industry.pairB) ||
      (e.item.code === STATE.industry.pairB && baseItem.code === STATE.industry.pairA);
    const tipTxt = `原始 ${e.rawR !== null ? (e.rawR >= 0 ? "+" : "") + e.rawR.toFixed(3) : "--"} / 去大盘 ${e.resR !== null ? (e.resR >= 0 ? "+" : "") + e.resR.toFixed(3) : "--"} · 点击查看双行业走势`;
    return `<button type="button" class="ind-rank-row${isActivePair ? " is-active-pair" : ""}" data-rank-code="${esc(e.item.code)}" title="${esc(tipTxt)}">
      <span class="ind-rank-name">${esc(e.item.name)}</span>
      <span class="ind-rank-track"><i class="ind-rank-axis"></i><i class="ind-rank-bar" style="${barStyle}"></i></span>
      <span class="ind-rank-val mono ${valCls}">${e.r >= 0 ? "+" : ""}${e.r.toFixed(2)}</span>
    </button>`;
  }).join("");

  container.innerHTML = `<div class="ind-rank-view">
    <div class="ind-rank-head">
      <div class="ind-rank-picker">
        <span class="ind-ctrl-label">基准行业</span>
        <select id="ind-rank-base" class="select ind-rank-select" aria-label="选择基准行业">${optionsHtml}</select>
      </div>
      <div class="ind-rank-summary">
        ${minE ? `<span class="ind-rank-badge is-neg">最对冲 ${esc(minE.item.name)} ${minE.r >= 0 ? "+" : ""}${minE.r.toFixed(2)}</span>` : ""}
        ${maxE ? `<span class="ind-rank-badge is-pos">最同频 ${esc(maxE.item.name)} ${maxE.r >= 0 ? "+" : ""}${maxE.r.toFixed(2)}</span>` : ""}
      </div>
    </div>
    <div class="ind-rank-list">${rowsHtml}</div>
  </div>`;

  const selEl = container.querySelector("#ind-rank-base");
  if (selEl) {
    selEl.addEventListener("change", (ev) => {
      _rankBaseCode = ev.target.value;
      renderCorrRankingView(container, ctx);
    });
  }
  container.querySelectorAll(".ind-rank-row[data-rank-code]").forEach(btn => {
    btn.addEventListener("click", () => {
      selectIndustryPair(baseItem.code, btn.dataset.rankCode, true);
    });
  });
}

function renderCorrMatrix(ctx) {
  const container = document.getElementById("ind-matrix-scroll");
  if (!container) return;

  const { items, activeMat, idxA, idxB } = ctx;
  const n = items.length;
  const compact = n > 16;
  const wrapW = container.clientWidth || document.getElementById("ind-matrix-wrap")?.clientWidth || window.innerWidth;
  const viewMode = resolveEffectiveMatrixView(wrapW, n);
  _lastRenderedMatrixMode = viewMode;

  document.querySelectorAll("#seg-ind-matrix-view button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === _matrixViewMode);
  });

  if (viewMode === "rank") {
    renderCorrRankingView(container, ctx);
    return;
  }

  const isBlocks = viewMode === "blocks";
  let html = `<table class="ind-corr-table${compact ? " is-compact" : ""}${isBlocks ? " is-blocks" : ""}" id="ind-corr-table"><thead><tr>`;
  html += `<th class="ind-corner-cell"><span class="ind-corner-lbl">${n}×${n}</span></th>`;
  for (let j = 0; j < n; j++) {
    const ind = items[j];
    const isSel = j === idxA || j === idxB;
    html += `<th class="ind-col-th${isSel ? " is-selected" : ""}" data-col="${j}" title="${esc(ind.name)}（${esc(ind.sector_group)} · 市值占比 ${ind.mcap_share_pct ?? "--"}%）"><div class="ind-col-lbl">${esc(ind.name)}</div></th>`;
  }
  html += `</tr></thead><tbody>`;

  for (let i = 0; i < n; i++) {
    const indI = items[i];
    const isRowSel = i === idxA || i === idxB;
    html += `<tr>`;
    html += `<th class="ind-row-th${isRowSel ? " is-selected" : ""}" data-row="${i}" title="${esc(indI.name)}（${esc(indI.sector_group)} · ${indI.constituents}只成分股）"><span class="ind-row-name">${esc(indI.name)}</span></th>`;
    for (let j = 0; j < n; j++) {
      const isDiag = i === j;
      const v = activeMat[i][j];
      const { bg, fg } = corrCellColors(v, isDiag);
      const isActivePair = (i === idxA && j === idxB) || (i === idxB && j === idxA);
      const cellTxt = isBlocks ? "" : fmtCorrCell(v, compact);
      html += `<td class="ind-cell${isDiag ? " is-diag" : ""}${isActivePair ? " is-active-pair" : ""}" data-r="${i}" data-c="${j}" style="background:${bg};color:${fg};">${cellTxt}</td>`;
    }
    html += `</tr>`;
  }
  html += `</tbody></table>`;
  container.innerHTML = html;

  bindMatrixInteractions(ctx);
}

function bindMatrixInteractions(ctx) {
  const table = document.getElementById("ind-corr-table");
  const tip = document.getElementById("ind-matrix-tooltip");
  const wrap = document.getElementById("ind-matrix-wrap");
  if (!table || !tip || !wrap) return;

  let prevRowTh = null;
  let prevColTh = null;
  const rowThs = table.querySelectorAll("tbody th.ind-row-th");
  const colThs = table.querySelectorAll("thead th.ind-col-th");

  function clearHover() {
    if (prevRowTh) prevRowTh.classList.remove("is-hover");
    if (prevColTh) prevColTh.classList.remove("is-hover");
    prevRowTh = null;
    prevColTh = null;
    tip.style.display = "none";
  }

  table.onmouseover = (e) => {
    const td = e.target.closest("td.ind-cell");
    if (!td) return;
    const i = Number(td.dataset.r);
    const j = Number(td.dataset.c);
    if (!Number.isInteger(i) || !Number.isInteger(j)) return;

    if (prevRowTh) prevRowTh.classList.remove("is-hover");
    if (prevColTh) prevColTh.classList.remove("is-hover");
    prevRowTh = rowThs[i] || null;
    prevColTh = colThs[j] || null;
    if (prevRowTh) prevRowTh.classList.add("is-hover");
    if (prevColTh) prevColTh.classList.add("is-hover");

    const a = ctx.items[i];
    const b = ctx.items[j];
    const rawR = ctx.ordRawMat[i][j];
    const resR = ctx.ordResMat[i][j];

    if (i === j) {
      tip.innerHTML = `
        <div class="tt-date">${esc(a.name)}（${esc(a.sector_group)}）</div>
        <div class="tt-row"><span>成分股 / 市值占比</span><strong>${a.constituents} 只 / ${fmtNum(a.mcap_share_pct, 2)}%</strong></div>
        <div class="tt-row"><span>区间涨跌 / 年化波动</span><strong>${fmtPct(a.period_return_pct, 1, true)} / ${fmtNum(a.ann_vol_pct, 1)}%</strong></div>
        <div class="tt-row"><span>对全A Beta / 均相关</span><strong>${fmtNum(a.beta_all_a, 2)} / ${ctx.avgCorrs[i] !== null ? ctx.avgCorrs[i].toFixed(3) : "--"}</strong></div>
        <div class="tt-row"><span>前3权重股</span><strong>${esc((a.top_stocks || []).join(" · ") || "--")}</strong></div>
      `;
    } else {
      tip.innerHTML = `
        <div class="tt-date">${esc(a.name)} × ${esc(b.name)}</div>
        <div class="tt-row"><span>原始收益率相关</span><strong>${rawR !== null ? (rawR >= 0 ? "+" : "") + rawR.toFixed(3) : "--"}</strong></div>
        <div class="tt-row"><span>去大盘(残差)相关</span><strong>${resR !== null ? (resR >= 0 ? "+" : "") + resR.toFixed(3) : "--"}</strong></div>
        <div class="tt-row"><span>板块归属</span><strong>${esc(a.sector_group)} vs ${esc(b.sector_group)}</strong></div>
        <div class="tt-row"><span>区间收益对比</span><strong>${fmtPct(a.period_return_pct, 1, true)} / ${fmtPct(b.period_return_pct, 1, true)}</strong></div>
        <div class="ind-tt-hint">点击单元格查看双行业净值与滚动相关性</div>
      `;
    }

    tip.style.display = "block";
    const wrapRect = wrap.getBoundingClientRect();
    const tdRect = td.getBoundingClientRect();
    let left = tdRect.right - wrapRect.left + 10;
    let top = tdRect.top - wrapRect.top - 10;
    const tipW = tip.offsetWidth || 230;
    const tipH = tip.offsetHeight || 130;
    if (left + tipW > wrapRect.width - 8) {
      left = Math.max(8, tdRect.left - wrapRect.left - tipW - 10);
    }
    if (top + tipH > wrapRect.height - 8) {
      top = Math.max(8, wrapRect.height - tipH - 8);
    }
    if (top < 6) top = 6;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };

  table.onmouseleave = clearHover;

  table.onclick = (e) => {
    const td = e.target.closest("td.ind-cell");
    if (!td) return;
    const i = Number(td.dataset.r);
    const j = Number(td.dataset.c);
    if (!Number.isInteger(i) || !Number.isInteger(j) || i === j) return;
    selectIndustryPair(ctx.items[i].code, ctx.items[j].code, true);
  };
}

// ==================== Rendering: Pair Deep-Dive SVG Charts ====================

function renderPairSection(ctx) {
  const { items, idxA, idxB, dates, benchmark, ordRawSeries, ordResSeries, ordRawMat, ordResMat } = ctx;
  const indA = items[idxA];
  const indB = items[idxB];
  if (!indA || !indB) return;

  const st = STATE.industry;
  const rawR = ordRawMat[idxA][idxB];
  const resR = ordResMat[idxA][idxB];
  const activeR = st.corrMode === "residual" ? resR : rawR;
  let sA = ordRawSeries[idxA];
  let sB = ordRawSeries[idxB];
  if (st.corrMode === "residual") {
    if (!ordResSeries[idxA]) ordResSeries[idxA] = computeResidualsFast(ordRawSeries[idxA], ctx.benchF);
    if (!ordResSeries[idxB]) ordResSeries[idxB] = computeResidualsFast(ordRawSeries[idxB], ctx.benchF);
    sA = ordResSeries[idxA];
    sB = ordResSeries[idxB];
  }
  const effWin = getEffectiveRollWin();
  const rollSeries = computeRollingCorr(sA, sB, effWin);
  const validRoll = rollSeries.filter(v => v !== null && Number.isFinite(v));
  const latestRoll = validRoll.length ? validRoll[validRoll.length - 1] : null;
  const minRoll = validRoll.length ? Math.min(...validRoll) : null;
  const maxRoll = validRoll.length ? Math.max(...validRoll) : null;

  // Update pair selectors & header
  const selA = document.getElementById("ind-pair-a");
  const selB = document.getElementById("ind-pair-b");
  if (selA && selB) {
    const optsHtml = items.map(x => `<option value="${esc(x.code)}">${esc(x.name)} (${esc(x.sector_group)})</option>`).join("");
    selA.innerHTML = optsHtml;
    selB.innerHTML = optsHtml;
    selA.value = indA.code;
    selB.value = indB.code;
  }

  // Update roll window button labels according to daily vs weekly
  const btnR1 = document.getElementById("btn-ind-roll-short");
  const btnR2 = document.getElementById("btn-ind-roll-long");
  if (btnR1 && btnR2) {
    btnR1.textContent = st.freq === "weekly" ? "26周滚动" : "60日滚动";
    btnR2.textContent = st.freq === "weekly" ? "52周滚动" : "120日滚动";
    btnR1.classList.toggle("active", st.rollWin < 100);
    btnR2.classList.toggle("active", st.rollWin >= 100);
  }

  const pillsEl = document.getElementById("ind-pair-metrics");
  if (pillsEl) {
    const retDiff = (indA.period_return_pct ?? 0) - (indB.period_return_pct ?? 0);
    pillsEl.innerHTML = `
      <span class="ind-pair-chip">原始相关 <strong class="mono">${rawR !== null ? (rawR >= 0 ? "+" : "") + rawR.toFixed(3) : "--"}</strong></span>
      <span class="ind-pair-chip">去大盘残差 <strong class="mono">${resR !== null ? (resR >= 0 ? "+" : "") + resR.toFixed(3) : "--"}</strong></span>
      <span class="ind-pair-chip">最新${effWin}${st.freq === "weekly" ? "周" : "日"}滚动 <strong class="mono">${latestRoll !== null ? (latestRoll >= 0 ? "+" : "") + latestRoll.toFixed(3) : "--"}</strong></span>
      <span class="ind-pair-chip">滚动区间 <strong class="mono">${minRoll !== null ? minRoll.toFixed(2) : "--"} ~ ${maxRoll !== null ? maxRoll.toFixed(2) : "--"}</strong></span>
      <span class="ind-pair-chip">${esc(indA.name)} − ${esc(indB.name)} 收益差 <strong class="mono ${retDiff >= 0 ? "up" : "down"}">${fmtPct(retDiff, 1, true)}</strong></span>
    `;
  }

  renderPairNavSvg(dates, indA, indB, benchmark);
  renderPairRollSvg(dates, rollSeries, activeR, effWin, indA, indB);
}

function renderPairNavSvg(dates, indA, indB, benchmark) {
  const svg = document.getElementById("ind-pair-nav-svg");
  const tip = document.getElementById("ind-pair-nav-tip");
  const wrap = document.getElementById("ind-pair-nav-wrap");
  if (!svg || !dates.length) return;

  const W = Math.max(460, Math.round(wrap?.clientWidth || 560));
  const H = 264;
  const pad = { top: 22, right: 62, bottom: 28, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const navA = ensureNav(indA);
  const navB = ensureNav(indB);
  const navM = ensureNav(benchmark);
  const n = dates.length;

  let minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < n; i++) {
    for (const v of [navA[i], navB[i], navM[i]]) {
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }
  if (!Number.isFinite(minV)) { minV = 80; maxV = 120; }
  const span = Math.max(maxV - minV, 8);
  minV -= span * 0.08;
  maxV += span * 0.08;

  const xOf = (i) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const yOf = (v) => pad.top + ((maxV - v) / (maxV - minV)) * plotH;
  const buildPath = (arr) => buildDecimatedPath(arr, xOf, yOf, 260);

  // Grid ticks
  const yTicks = 4;
  let gridHtml = "";
  for (let k = 0; k <= yTicks; k++) {
    const val = minV + ((maxV - minV) * k) / yTicks;
    const y = yOf(val);
    gridHtml += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#e5e7eb" stroke-dasharray="2,3" />`;
    gridHtml += `<text x="${pad.left - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b7280">${val.toFixed(0)}</text>`;
  }

  // Baseline 100
  if (100 >= minV && 100 <= maxV) {
    const y100 = yOf(100);
    gridHtml += `<line x1="${pad.left}" y1="${y100.toFixed(1)}" x2="${W - pad.right}" y2="${y100.toFixed(1)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3" />`;
  }

  // X ticks
  const xTickIdxs = [0, Math.floor((n - 1) * 0.33), Math.floor((n - 1) * 0.67), n - 1];
  for (const idx of xTickIdxs) {
    const x = xOf(idx);
    gridHtml += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${idx === 0 ? "start" : idx === n - 1 ? "end" : "middle"}" font-size="10.5" fill="#6b7280">${esc((dates[idx] || "").slice(0, 7))}</text>`;
  }

  // End-of-line labels with simple anti-overlap spacing
  const endLabels = [
    { val: navA[n - 1], ret: indA.period_return_pct, color: "#b91c1c" },
    { val: navB[n - 1], ret: indB.period_return_pct, color: "#0f766e" },
    { val: navM[n - 1], ret: benchmark?.period_return_pct, color: "#64748b" }
  ].filter(e => Number.isFinite(e.val)).map(e => ({ ...e, y: yOf(e.val) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < endLabels.length; k++) {
    if (endLabels[k].y - endLabels[k - 1].y < 13) {
      endLabels[k].y = endLabels[k - 1].y + 13;
    }
  }
  const endLabelsHtml = endLabels.map(e =>
    `<text x="${(W - pad.right + 5).toFixed(1)}" y="${(e.y + 3.5).toFixed(1)}" font-size="10.5" font-weight="600" fill="${e.color}">${fmtPct(e.ret, 1, true)}</text>`
  ).join("");

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${gridHtml}
    <path d="${buildPath(navM)}" fill="none" stroke="#94a3b8" stroke-width="1.3" stroke-dasharray="4,3" />
    <path d="${buildPath(navB)}" fill="none" stroke="#0f766e" stroke-width="2" />
    <path d="${buildPath(navA)}" fill="none" stroke="#b91c1c" stroke-width="2.1" />
    ${endLabelsHtml}
    <line id="ind-nav-xhair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="#475569" stroke-width="1" stroke-dasharray="2,2" visibility="hidden" />
    <rect id="ind-nav-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
  `;

  const leg = document.getElementById("ind-pair-nav-legend");
  if (leg) {
    leg.innerHTML = `
      <span class="ind-leg-item"><i style="background:#b91c1c"></i>${esc(indA.name)}</span>
      <span class="ind-leg-item"><i style="background:#0f766e"></i>${esc(indB.name)}</span>
      <span class="ind-leg-item"><i class="is-dash" style="border-color:#94a3b8"></i>全A流通市值加权</span>
    `;
  }

  const hit = svg.querySelector("#ind-nav-hit");
  const xhair = svg.querySelector("#ind-nav-xhair");
  if (hit && xhair && tip && wrap) {
    hit.onmousemove = (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const frac = clamp((relX - pad.left) / plotW, 0, 1);
      const idx = Math.round(frac * (n - 1));
      const x = xOf(idx);
      xhair.setAttribute("x1", x.toFixed(1));
      xhair.setAttribute("x2", x.toFixed(1));
      xhair.setAttribute("visibility", "visible");

      const vA = navA[idx], vB = navB[idx], vM = navM[idx];
      tip.innerHTML = `
        <div class="tt-date">${esc(dates[idx])}</div>
        <div class="tt-row"><span style="color:#b91c1c">${esc(indA.name)}</span><strong>${fmtNum(vA, 1)} (${fmtPct(vA - 100, 1, true)})</strong></div>
        <div class="tt-row"><span style="color:#0f766e">${esc(indB.name)}</span><strong>${fmtNum(vB, 1)} (${fmtPct(vB - 100, 1, true)})</strong></div>
        ${Number.isFinite(vM) ? `<div class="tt-row"><span style="color:#64748b">全A基准</span><strong>${fmtNum(vM, 1)} (${fmtPct(vM - 100, 1, true)})</strong></div>` : ""}
      `;
      tip.style.display = "block";
      const px = e.clientX - wrap.getBoundingClientRect().left;
      const tw = tip.offsetWidth || 190;
      tip.style.left = `${px + tw + 16 > wrap.clientWidth ? Math.max(8, px - tw - 12) : px + 12}px`;
      tip.style.top = "10px";
    };
    hit.onmouseleave = () => {
      xhair.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    };
  }
}

function renderPairRollSvg(dates, rollSeries, fullR, effWin, indA, indB) {
  const svg = document.getElementById("ind-pair-roll-svg");
  const tip = document.getElementById("ind-pair-roll-tip");
  const wrap = document.getElementById("ind-pair-roll-wrap");
  if (!svg || !dates.length) return;

  const W = Math.max(460, Math.round(wrap?.clientWidth || 560));
  const H = 264;
  const pad = { top: 22, right: 48, bottom: 28, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const n = dates.length;
  const validPts = [];
  for (let i = 0; i < n; i++) {
    if (rollSeries[i] !== null && Number.isFinite(rollSeries[i])) {
      validPts.push({ i, v: rollSeries[i] });
    }
  }

  if (validPts.length < 3) {
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="12.5" fill="#6b7280">当前回看窗口样本不足（需 ≥ ${effWin + 3} 期以绘制滚动相关性）</text>`;
    return;
  }

  const xOf = (i) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const yOf = (v) => pad.top + ((1.0 - clamp(v, -1, 1)) / 2.0) * plotH;

  // Shaded zones: negative (<0) soft teal, high positive (>0.6) soft crimson
  const yZero = yOf(0);
  const yHigh = yOf(0.6);
  const yTop = yOf(1.0);
  const yBot = yOf(-1.0);

  let gridHtml = `
    <rect x="${pad.left}" y="${yTop.toFixed(1)}" width="${plotW}" height="${(yHigh - yTop).toFixed(1)}" fill="rgba(185,28,28,0.05)" />
    <rect x="${pad.left}" y="${yZero.toFixed(1)}" width="${plotW}" height="${(yBot - yZero).toFixed(1)}" fill="rgba(15,118,110,0.06)" />
  `;

  for (const tv of [-1.0, -0.5, 0.0, 0.5, 1.0]) {
    const y = yOf(tv);
    const isZero = tv === 0;
    gridHtml += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${isZero ? "#64748b" : "#e5e7eb"}" stroke-width="${isZero ? "1.1" : "1"}" stroke-dasharray="${isZero ? "4,3" : "2,3"}" />`;
    gridHtml += `<text x="${pad.left - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b7280">${tv.toFixed(1)}</text>`;
  }

  // Full-period mean line
  if (fullR !== null && Number.isFinite(fullR)) {
    const yf = yOf(fullR);
    gridHtml += `<line x1="${pad.left}" y1="${yf.toFixed(1)}" x2="${W - pad.right}" y2="${yf.toFixed(1)}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="3,3" />`;
    gridHtml += `<text x="${(W - pad.right + 4).toFixed(1)}" y="${(yf + 3.5).toFixed(1)}" font-size="10" font-weight="600" fill="#b45309">均${fullR.toFixed(2)}</text>`;
  }

  // X ticks
  const xTickIdxs = [validPts[0].i, Math.floor((validPts[0].i + n - 1) / 2), n - 1];
  for (const idx of xTickIdxs) {
    const x = xOf(idx);
    gridHtml += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${idx === n - 1 ? "end" : idx === validPts[0].i ? "start" : "middle"}" font-size="10.5" fill="#6b7280">${esc((dates[idx] || "").slice(0, 7))}</text>`;
  }

  let pathD = "";
  for (const pt of validPts) {
    pathD += (pathD ? "L" : "M") + xOf(pt.i).toFixed(1) + "," + yOf(pt.v).toFixed(1);
  }
  const lastPt = validPts[validPts.length - 1];
  const lastColor = lastPt.v < 0 ? "#0f766e" : lastPt.v > 0.6 ? "#b91c1c" : "#1e293b";

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${gridHtml}
    <path d="${pathD}" fill="none" stroke="#1e293b" stroke-width="1.9" />
    <circle cx="${xOf(lastPt.i).toFixed(1)}" cy="${yOf(lastPt.v).toFixed(1)}" r="3.5" fill="${lastColor}" />
    <line id="ind-roll-xhair" x1="0" y1="${pad.top}" x2="0" y2="${H - pad.bottom}" stroke="#475569" stroke-width="1" stroke-dasharray="2,2" visibility="hidden" />
    <rect id="ind-roll-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
  `;

  const hit = svg.querySelector("#ind-roll-hit");
  const xhair = svg.querySelector("#ind-roll-xhair");
  const modeStr = STATE.industry.corrMode === "residual" ? "去大盘残差" : "原始收益";
  const unitStr = STATE.industry.freq === "weekly" ? "周" : "日";
  if (hit && xhair && tip && wrap) {
    hit.onmousemove = (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const frac = clamp((relX - pad.left) / plotW, 0, 1);
      const idx = Math.round(frac * (n - 1));
      const v = rollSeries[idx];
      if (v === null || !Number.isFinite(v)) {
        xhair.setAttribute("visibility", "hidden");
        tip.style.display = "none";
        return;
      }
      const x = xOf(idx);
      xhair.setAttribute("x1", x.toFixed(1));
      xhair.setAttribute("x2", x.toFixed(1));
      xhair.setAttribute("visibility", "visible");

      tip.innerHTML = `
        <div class="tt-date">${esc(dates[idx])}（${effWin}${unitStr}滚动）</div>
        <div class="tt-row"><span>${esc(indA.name)} × ${esc(indB.name)}</span><strong style="color:${v < 0 ? "#0f766e" : v > 0.6 ? "#b91c1c" : "#1e293b"}">${v >= 0 ? "+" : ""}${v.toFixed(3)}</strong></div>
        <div class="tt-row"><span>口径 / 窗口均值</span><strong>${modeStr} / ${fullR !== null ? fullR.toFixed(3) : "--"}</strong></div>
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

// ==================== Rendering: Summary Table ====================

function renderSummaryTable(ctx) {
  const thead = document.getElementById("ind-summary-thead");
  const tbody = document.getElementById("ind-summary-tbody");
  if (!thead || !tbody) return;

  const st = STATE.industry;
  const cols = [
    { key: "name", label: "申万一级行业", align: "left" },
    { key: "sector_group", label: "板块", align: "left" },
    { key: "constituents", label: "成分股", align: "right" },
    { key: "total_mcap", label: "总市值(占比)", align: "right" },
    { key: "top_stocks", label: "前3大权重股", align: "left", nosort: true },
    { key: "period_return_pct", label: "区间涨跌", align: "right" },
    { key: "ann_vol_pct", label: "年化波动", align: "right" },
    { key: "max_dd_pct", label: "最大回撤", align: "right" },
    { key: "beta_all_a", label: "对全A Beta", align: "right" },
    { key: "corr_all_a", label: "对全A相关", align: "right" },
    { key: "avgCorr", label: "跨行业均相关", align: "right" }
  ];

  thead.innerHTML = `<tr>${cols.map(c => {
    const active = st.tableSortBy === c.key;
    const arrow = active ? (st.tableSortDir === "asc" ? " ▲" : " ▼") : "";
    const cls = `${c.align === "right" ? "right" : ""}${c.nosort ? "" : " sortable"}${active ? " sorted" : ""}`;
    return `<th class="${cls}" ${c.nosort ? "" : `data-sort="${c.key}"`}>${esc(c.label)}${arrow}</th>`;
  }).join("")}</tr>`;

  const rows = ctx.items.map((ind, idx) => ({
    ...ind,
    avgCorr: ctx.avgCorrs[idx],
    _idx: idx
  }));

  const dir = st.tableSortDir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const va = a[st.tableSortBy];
    const vb = b[st.tableSortBy];
    if (typeof va === "string" || typeof vb === "string") {
      return String(va || "").localeCompare(String(vb || ""), "zh-CN") * dir;
    }
    const na = Number.isFinite(va) ? va : -Infinity;
    const nb = Number.isFinite(vb) ? vb : -Infinity;
    return (na - nb) * dir;
  });

  tbody.innerHTML = rows.map(r => {
    const isSel = r.code === st.pairA || r.code === st.pairB;
    const avgCls = r.avgCorr !== null && r.avgCorr <= 0.2 ? "down" : (r.avgCorr !== null && r.avgCorr >= 0.55 ? "up" : "");
    return `<tr class="ind-sum-row${isSel ? " is-selected" : ""}" data-code="${esc(r.code)}" title="点击以该行业为主角，自动配对最低相关行业">
      <td><strong>${esc(r.name)}</strong></td>
      <td><span class="ind-group-tag">${esc(r.sector_group)}</span></td>
      <td class="right mono">${r.constituents ?? "--"}</td>
      <td class="right mono">${fmtMoneyShort(r.total_mcap)} <span class="flat">(${fmtNum(r.mcap_share_pct, 1)}%)</span></td>
      <td class="ind-top-stocks">${esc((r.top_stocks || []).join(" · ") || "--")}</td>
      <td class="right mono ${(r.period_return_pct ?? 0) >= 0 ? "up" : "down"}">${fmtPct(r.period_return_pct, 1, true)}</td>
      <td class="right mono">${fmtNum(r.ann_vol_pct, 1)}%</td>
      <td class="right mono down">${fmtNum(r.max_dd_pct, 1)}%</td>
      <td class="right mono">${fmtNum(r.beta_all_a, 2)}</td>
      <td class="right mono">${r.corr_all_a !== null ? r.corr_all_a.toFixed(2) : "--"}</td>
      <td class="right mono ${avgCls}"><strong>${r.avgCorr !== null ? r.avgCorr.toFixed(3) : "--"}</strong></td>
    </tr>`;
  }).join("");
}

// ==================== Public Controller ====================

export function renderIndustryCorrelation() {
  const ctx = computeActiveAnalysis();
  if (!ctx) return;
  renderCustomPicker(ctx.allIndustries);
  renderSummaryKpis(ctx);
  renderCorrMatrix(ctx);
  renderPairSection(ctx);
  renderIndustryPcaSection(ctx);
  renderSummaryTable(ctx);
}

function updatePairSelectionHighlight(ctx) {
  const { idxA, idxB } = ctx;
  const table = document.getElementById("ind-corr-table");
  if (table) {
    table.querySelectorAll("th.is-selected").forEach(el => el.classList.remove("is-selected"));
    table.querySelectorAll("td.is-active-pair").forEach(el => el.classList.remove("is-active-pair"));
    const rowThs = table.querySelectorAll("tbody th.ind-row-th");
    const colThs = table.querySelectorAll("thead th.ind-col-th");
    rowThs[idxA]?.classList.add("is-selected");
    rowThs[idxB]?.classList.add("is-selected");
    colThs[idxA]?.classList.add("is-selected");
    colThs[idxB]?.classList.add("is-selected");
    table.querySelector(`td.ind-cell[data-r="${idxA}"][data-c="${idxB}"]`)?.classList.add("is-active-pair");
    table.querySelector(`td.ind-cell[data-r="${idxB}"][data-c="${idxA}"]`)?.classList.add("is-active-pair");
  }
  const tbody = document.getElementById("ind-summary-tbody");
  if (tbody) {
    const cA = STATE.industry.pairA;
    const cB = STATE.industry.pairB;
    tbody.querySelectorAll("tr.ind-sum-row").forEach(tr => {
      const c = tr.dataset.code;
      tr.classList.toggle("is-selected", c === cA || c === cB);
    });
  }
}

export function selectIndustryPair(codeA, codeB, scrollToPair = false) {
  if (!codeA || !codeB || codeA === codeB) return;
  STATE.industry.pairA = codeA;
  STATE.industry.pairB = codeB;
  if (_lastComputed && _lastComputed.codeToIdx.has(codeA) && _lastComputed.codeToIdx.has(codeB)) {
    _lastComputed.idxA = _lastComputed.codeToIdx.get(codeA);
    _lastComputed.idxB = _lastComputed.codeToIdx.get(codeB);
    updatePairSelectionHighlight(_lastComputed);
    renderPairSection(_lastComputed);
  } else {
    renderIndustryCorrelation();
  }
  if (scrollToPair) {
    const el = document.getElementById("ind-pair-card");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

export function selectIndustryBestHedge(codeA) {
  if (!_lastComputed) return;
  const idx = _lastComputed.codeToIdx.get(codeA);
  if (idx === undefined) return;
  let bestJ = -1;
  let bestVal = Infinity;
  for (let j = 0; j < _lastComputed.items.length; j++) {
    if (j === idx) continue;
    const v = _lastComputed.activeMat[idx][j];
    if (v !== null && v < bestVal) {
      bestVal = v;
      bestJ = j;
    }
  }
  if (bestJ !== -1) {
    selectIndustryPair(codeA, _lastComputed.items[bestJ].code, true);
  }
}

export function syncIndustryControls() {
  const st = STATE.industry;
  document.querySelectorAll("#seg-ind-window button").forEach(b => b.classList.toggle("active", b.dataset.val === st.window));
  document.querySelectorAll("#seg-ind-freq button").forEach(b => b.classList.toggle("active", b.dataset.val === st.freq));
  document.querySelectorAll("#seg-ind-weight button").forEach(b => b.classList.toggle("active", b.dataset.val === st.weighting));
  document.querySelectorAll("#seg-ind-corr-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === st.corrMode));
  document.querySelectorAll("#seg-ind-sort button").forEach(b => b.classList.toggle("active", b.dataset.val === st.sortMode));
  document.querySelectorAll("#seg-ind-scope button").forEach(b => b.classList.toggle("active", b.dataset.val === st.scope));
}

let _prefetchTimer = 0;
function scheduleIndustryPrefetch(win, freq, weighting) {
  if (_prefetchTimer) clearTimeout(_prefetchTimer);
  _prefetchTimer = setTimeout(() => {
    if (STATE.activeTab !== "industry") return;
    const altWt = weighting === "mcap" ? "equal" : "mcap";
    const altFreq = freq === "daily" ? "weekly" : "daily";
    const targets = [
      { window: win, freq, weighting: altWt, compact: 1 },
      { window: win, freq: altFreq, weighting, compact: 1 },
      { window: win, freq: altFreq, weighting: altWt, compact: 1 },
    ];
    if (win !== "750d") {
      targets.push({ window: "750d", freq: "daily", weighting, compact: 1 });
    }
    (async () => {
      for (const params of targets) {
        if (STATE.activeTab !== "industry") break;
        try {
          await quantFetch("/api/industries/indices", params);
        } catch {
          // ignore background prefetch errors
        }
      }
    })();
  }, 380);
}

export async function loadIndustryCorrelation(forceFresh = false) {
  const st = STATE.industry;
  if (st.loading && !forceFresh) return;
  st.loading = true;
  syncIndustryControls();

  const matrixWrap = document.getElementById("ind-matrix-scroll");
  if (matrixWrap && !st.data) {
    matrixWrap.innerHTML = `<div class="ind-loading-box">正在加载 31 个申万一级行业预计算指数与 PCA 矩阵…</div>`;
  }

  try {
    const data = await quantFetch(
      "/api/industries/indices",
      { window: st.window, freq: st.freq, weighting: st.weighting, compact: 1 },
      forceFresh ? { fresh: true } : undefined
    );
    clearGlobalAlert();
    st.data = data;
    st.loadedKey = `${st.window}|${st.freq}|${st.weighting}`;
    st.loaded = true;
    renderIndustryCorrelation();
    scheduleIndustryPrefetch(st.window, st.freq, st.weighting);
  } catch (err) {
    showGlobalAlert(err);
    if (matrixWrap) {
      matrixWrap.innerHTML = `<div class="ind-loading-box" style="color:var(--crimson);">行业指数加载失败：${esc(err?.message || "请稍后重试")}</div>`;
    }
  } finally {
    st.loading = false;
  }
}

export function exportIndustryMatrixCsv() {
  if (!_lastComputed) return;
  const { items, activeMat, meta } = _lastComputed;
  const st = STATE.industry;
  const headers = ["行业", ...items.map(x => x.name)];
  const rows = items.map((ind, i) => [
    ind.name,
    ...items.map((_, j) => {
      const v = activeMat[i][j];
      return v !== null && Number.isFinite(v) ? v.toFixed(4) : "";
    })
  ]);
  downloadCsv(
    `sw_l1_corr_${st.corrMode}_${st.weighting}_${st.window}_${st.freq}_${meta?.end_date || "latest"}.csv`,
    headers,
    rows
  );
}

export function exportIndustrySummaryCsv() {
  if (!_lastComputed) return;
  const { items, avgCorrs, meta } = _lastComputed;
  const st = STATE.industry;
  const headers = [
    "行业代码", "申万一级行业", "板块", "成分股数", "总市值(元)", "市值占比(%)",
    "前3大权重股", "区间涨跌(%)", "年化收益(%)", "年化波动(%)", "最大回撤(%)",
    "对全ABeta", "对全A相关", "跨行业均相关"
  ];
  const rows = items.map((ind, i) => [
    ind.code, ind.name, ind.sector_group, ind.constituents, ind.total_mcap, ind.mcap_share_pct,
    (ind.top_stocks || []).join("/"), ind.period_return_pct, ind.ann_return_pct, ind.ann_vol_pct,
    ind.max_dd_pct, ind.beta_all_a, ind.corr_all_a, avgCorrs[i] !== null ? Number(avgCorrs[i].toFixed(4)) : ""
  ]);
  downloadCsv(
    `sw_l1_indices_${st.weighting}_${st.window}_${st.freq}_${meta?.end_date || "latest"}.csv`,
    headers,
    rows
  );
}

export function bindIndustryEvents() {
  const bindSeg = (id, key, needsFetch) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-val]");
      if (!btn) return;
      const val = btn.dataset.val;
      if (STATE.industry[key] === val) return;
      STATE.industry[key] = val;
      syncIndustryControls();
      if (needsFetch) {
        loadIndustryCorrelation(false);
      } else {
        renderIndustryCorrelation();
      }
    });
  };

  bindSeg("seg-ind-window", "window", true);
  bindSeg("seg-ind-freq", "freq", true);
  bindSeg("seg-ind-weight", "weighting", true);
  bindSeg("seg-ind-corr-mode", "corrMode", false);
  bindSeg("seg-ind-sort", "sortMode", false);
  bindSeg("seg-ind-scope", "scope", false);

  // Custom industry picker delegation
  document.getElementById("ind-custom-picker")?.addEventListener("click", (e) => {
    const actBtn = e.target.closest("button[data-pick-action]");
    if (actBtn && STATE.industry.data?.industries) {
      const all = STATE.industry.data.industries;
      const act = actBtn.dataset.pickAction;
      if (act === "all") {
        STATE.industry.customCodes = all.map(x => x.code);
      } else if (act === "core") {
        STATE.industry.customCodes = all.filter(x => CORE_12_NAMES.has(x.name)).map(x => x.code);
      } else if (act === "top10") {
        STATE.industry.customCodes = all.slice(0, 10).map(x => x.code);
      }
      renderIndustryCorrelation();
      return;
    }
    const pill = e.target.closest("button.ind-pick-pill[data-code]");
    if (!pill) return;
    const code = pill.dataset.code;
    const cur = new Set(STATE.industry.customCodes);
    if (cur.has(code)) {
      if (cur.size <= 2) return; // keep at least 2 industries
      cur.delete(code);
    } else {
      cur.add(code);
    }
    STATE.industry.customCodes = [...cur];
    renderIndustryCorrelation();
  });

  // KPI quick-jump cards (min/max pair)
  ["ind-kpi2-card", "ind-kpi3-card"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const card = e.currentTarget;
      if (card.dataset.pairA && card.dataset.pairB) {
        selectIndustryPair(card.dataset.pairA, card.dataset.pairB, true);
      }
    });
  });

  // Matrix adaptive view mode switcher (自动 / 数字 / 色块 / 排行)
  document.querySelectorAll("#seg-ind-matrix-view button").forEach(btn => {
    btn.addEventListener("click", () => {
      _matrixViewMode = btn.dataset.val || "auto";
      if (_lastComputed) renderCorrMatrix(_lastComputed);
    });
  });

  const matrixWrapEl = document.getElementById("ind-matrix-wrap");
  if (matrixWrapEl && typeof ResizeObserver !== "undefined" && !_matrixResizeObserver) {
    _matrixResizeObserver = new ResizeObserver(() => {
      if (_matrixViewMode !== "auto" || !_lastComputed || STATE.activeTab !== "industry") return;
      const w = document.getElementById("ind-matrix-scroll")?.clientWidth || matrixWrapEl.clientWidth;
      const next = resolveEffectiveMatrixView(w, _lastComputed.items.length);
      if (next !== _lastRenderedMatrixMode) {
        requestAnimationFrame(() => {
          if (_lastComputed) renderCorrMatrix(_lastComputed);
        });
      }
    });
    _matrixResizeObserver.observe(matrixWrapEl);
  }

  // Pair selectors & quick buttons
  document.getElementById("ind-pair-a")?.addEventListener("change", (e) => {
    const nextA = e.target.value;
    const nextB = nextA === STATE.industry.pairB ? STATE.industry.pairA : STATE.industry.pairB;
    selectIndustryPair(nextA, nextB, false);
  });

  document.getElementById("ind-pair-b")?.addEventListener("change", (e) => {
    const nextB = e.target.value;
    const nextA = nextB === STATE.industry.pairA ? STATE.industry.pairB : STATE.industry.pairA;
    selectIndustryPair(nextA, nextB, false);
  });

  document.getElementById("btn-ind-pair-min")?.addEventListener("click", () => {
    if (_lastComputed?.minPair) {
      selectIndustryPair(_lastComputed.minPair.a.code, _lastComputed.minPair.b.code, false);
    }
  });

  document.getElementById("btn-ind-pair-max")?.addEventListener("click", () => {
    if (_lastComputed?.maxPair) {
      selectIndustryPair(_lastComputed.maxPair.a.code, _lastComputed.maxPair.b.code, false);
    }
  });

  document.getElementById("btn-ind-roll-short")?.addEventListener("click", () => {
    STATE.industry.rollWin = 60;
    if (_lastComputed) renderPairSection(_lastComputed);
  });

  document.getElementById("btn-ind-roll-long")?.addEventListener("click", () => {
    STATE.industry.rollWin = 120;
    if (_lastComputed) renderPairSection(_lastComputed);
  });

  // Summary table sorting & row click
  document.getElementById("ind-summary-thead")?.addEventListener("click", (e) => {
    const th = e.target.closest("th[data-sort]");
    if (!th) return;
    const key = th.dataset.sort;
    if (STATE.industry.tableSortBy === key) {
      STATE.industry.tableSortDir = STATE.industry.tableSortDir === "asc" ? "desc" : "asc";
    } else {
      STATE.industry.tableSortBy = key;
      STATE.industry.tableSortDir = (key === "avgCorr" || key === "name" || key === "sector_group") ? "asc" : "desc";
    }
    if (_lastComputed) renderSummaryTable(_lastComputed);
  });

  document.getElementById("ind-summary-tbody")?.addEventListener("click", (e) => {
    const tr = e.target.closest("tr.ind-sum-row[data-code]");
    if (!tr) return;
    selectIndustryBestHedge(tr.dataset.code);
  });

  // CSV Exports
  document.getElementById("btn-ind-csv-matrix")?.addEventListener("click", exportIndustryMatrixCsv);
  document.getElementById("btn-ind-csv-summary")?.addEventListener("click", exportIndustrySummaryCsv);

  // Wire PCA & Hedge Portfolio sub-module
  setIndustryPcaHandlers({
    onFocusSubset: (codes) => {
      if (!Array.isArray(codes) || codes.length < 2) return;
      STATE.industry.scope = "custom";
      STATE.industry.customCodes = codes.slice();
      syncIndustryControls();
      renderIndustryCorrelation();
      document.getElementById("ind-matrix-wrap")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });
  bindIndustryPcaEvents();
}

export function resizeIndustryCharts() {
  if (STATE.activeTab === "industry" && _lastComputed) {
    renderPairSection(_lastComputed);
    resizeIndustryPcaCharts();
  }
}
