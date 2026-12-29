import { esc, fmtInt, fmtNum, fmtMoneyShort, median, clamp, downloadCsv } from "./utils.js";
import { STATE } from "./state.js";
import { quantFetch } from "./api.js";
import { ensureFullUniverse, decorateRowPrVars } from "./screener.js";

const SW_SECTOR_GROUP_MAP = {
  "银行": "大金融", "非银金融": "大金融",
  "煤炭": "能源公用", "石油石化": "能源公用", "公用事业": "能源公用",
  "有色金属": "周期材料", "基础化工": "周期材料", "钢铁": "周期材料", "建筑材料": "周期材料", "环保": "周期材料",
  "食品饮料": "大消费医药", "医药生物": "大消费医药", "家用电器": "大消费医药", "农林牧渔": "大消费医药",
  "商贸零售": "大消费医药", "社会服务": "大消费医药", "美容护理": "大消费医药", "轻工制造": "大消费医药", "纺织服饰": "大消费医药",
  "房地产": "地产基建综合", "建筑装饰": "地产基建综合", "交通运输": "地产基建综合", "综合": "地产基建综合",
  "汽车": "高端制造", "电力设备": "高端制造", "机械设备": "高端制造", "国防军工": "高端制造",
  "电子": "科技TMT", "通信": "科技TMT", "计算机": "科技TMT", "传媒": "科技TMT"
};

const GROUP_ORDER = ["大金融", "能源公用", "周期材料", "大消费医药", "地产基建综合", "高端制造", "科技TMT", "其他"];
const PB_HEAVY_INDS = new Set(["银行", "非银金融", "煤炭", "石油石化", "有色金属", "钢铁", "基础化工", "农林牧渔", "建筑装饰", "房地产", "建筑材料"]);

let _handlers = {
  onJumpIndustryCompare: null,
  onJumpIndustryScreener: null,
  onJumpPrHitPool: null,
  onSyncCsi300Frame: null
};

export function setMacroHandlers(handlers = {}) {
  _handlers = { ..._handlers, ...handlers };
}

/**
 * Extract latest valuation, ERP, dividend spread and relative percentiles from csi300-core.json.
 */
export function buildCsi300Summary(rawCore) {
  if (!rawCore || !Array.isArray(rawCore.dates) || !rawCore.dates.length) return null;
  const n = rawCore.dates.length;
  const lastIdx = n - 1;
  const ey = isFin(rawCore.ey?.[lastIdx]) ? Number(rawCore.ey[lastIdx]) : null;
  const dy = isFin(rawCore.dy?.[lastIdx]) ? Number(rawCore.dy[lastIdx]) : null;
  const cn10y = isFin(rawCore.cn10y?.[lastIdx]) ? Number(rawCore.cn10y[lastIdx]) : null;
  const pe = ey !== null && ey > 0 ? roundOpt(100 / ey, 2) : null;
  const erp = ey !== null && cn10y !== null ? roundOpt(ey - cn10y, 2) : null;
  const dySpread = dy !== null && cn10y !== null ? roundOpt(dy - cn10y, 2) : null;
  return {
    latestDate: String(rawCore.meta?.latest_date || rawCore.dates[lastIdx] || "--").slice(0, 10),
    h300: isFin(rawCore.h300?.[lastIdx]) ? Number(rawCore.h300[lastIdx]) : null,
    pe,
    ey,
    eyHistPct: isFin(rawCore.meta?.ey_hist_pct) ? Number(rawCore.meta.ey_hist_pct) : null,
    dy,
    dyHistPct: isFin(rawCore.meta?.dy_hist_pct) ? Number(rawCore.meta.dy_hist_pct) : null,
    cn10y,
    erp,
    dySpread,
    pct3y: isFin(rawCore.pct_ew_3y?.[lastIdx]) ? Number(rawCore.pct_ew_3y[lastIdx]) : null,
    pct5y: isFin(rawCore.pct_ew_5y?.[lastIdx]) ? Number(rawCore.pct_ew_5y[lastIdx]) : null,
    pctExp: isFin(rawCore.pct_ew_exp?.[lastIdx]) ? Number(rawCore.pct_ew_exp[lastIdx]) : null
  };
}

function buildDecimatedLinePath(arr, xOf, yOf, maxPts = 220) {
  const n = arr.length;
  if (!n) return "";
  const step = Math.max(1, Math.floor(n / maxPts));
  let d = "";
  for (let i = 0; i < n; i += step) {
    const v = arr[i];
    if (!isFin(v)) continue;
    d += `${d ? "L" : "M"}${xOf(i).toFixed(1)},${yOf(Number(v)).toFixed(1)}`;
  }
  const lastV = arr[n - 1];
  if (isFin(lastV) && (n - 1) % step !== 0) {
    d += `${d ? "L" : "M"}${xOf(n - 1).toFixed(1)},${yOf(Number(lastV)).toFixed(1)}`;
  }
  return d;
}

export function setCsi300Mode(mode) {
  const next = mode === "full" ? "full" : "compact";
  STATE.macro.csi300Mode = next;
  document.querySelectorAll("#seg-macro-csi300-mode button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === next);
  });
  const compactEl = document.getElementById("macro-csi300-compact");
  const fullEl = document.getElementById("macro-csi300-full");
  if (compactEl) compactEl.classList.toggle("hidden", next !== "compact");
  if (fullEl) fullEl.classList.toggle("hidden", next !== "full");

  if (next === "full") {
    const frame = document.getElementById("macro-embed-frame");
    if (frame && !frame.getAttribute("src") && frame.dataset.src) {
      frame.setAttribute("src", frame.dataset.src);
    }
    _handlers.onSyncCsi300Frame?.();
  }

  // Update inline toggle button label in broad table if present
  const inlineBtn = document.getElementById("btn-broad-csi-toggle");
  if (inlineBtn) {
    inlineBtn.textContent = next === "full" ? "收起回测 ↑" : "完整回测 ↓";
  }
}

function renderCsi300CompactPanel(winKey) {
  const raw = STATE.macro.csi300Data;
  const ribbon = document.getElementById("macro-csi300-ribbon");
  const trSvg = document.getElementById("macro-csi300-tr-svg");
  const pctSvg = document.getElementById("macro-csi300-pct-svg");
  const trStat = document.getElementById("macro-csi300-tr-stat");
  const pctStat = document.getElementById("macro-csi300-pct-stat");
  const anchors = document.getElementById("macro-csi300-anchors");

  const sum = buildCsi300Summary(raw);
  if (!raw || !sum) {
    if (ribbon) ribbon.textContent = "暂未获取到 csi300-core.json 数据";
    return;
  }

  if (ribbon) {
    ribbon.textContent = `最新 ${sum.latestDate} · 全收益点位 ${isFin(sum.h300) ? fmtNum(sum.h300, 1) : "--"} · PE_TTM ${isFin(sum.pe) ? `${sum.pe.toFixed(1)}x` : "--"} · 股债ERP ${isFin(sum.erp) ? `${sum.erp.toFixed(2)}%` : "--"}`;
  }

  const idx2016 = raw.dates.findIndex(d => String(d) >= "2016-01-01");
  const lenMap = {
    "3y": 756,
    "5y": 1260,
    "since2016": idx2016 >= 0 ? (raw.dates.length - idx2016) : 2520,
    "10y": 2520,
    "all": raw.dates.length
  };
  const take = Math.min(raw.dates.length, lenMap[winKey] || 1260);
  const startIdx = Math.max(0, raw.dates.length - take);
  const dates = raw.dates.slice(startIdx);
  const h300 = (raw.h300 || []).slice(startIdx);
  const pctKey = winKey === "3y" ? "pct_ew_3y" : (winKey === "5y" ? "pct_ew_5y" : "pct_ew_exp");
  const pctLbl = winKey === "3y" ? "3Y滚动分位" : (winKey === "5y" ? "5Y滚动分位" : (winKey === "since2016" ? "2016起扩张分位" : "全史扩张分位"));
  const pctArr = (raw[pctKey] || []).slice(startIdx);

  // Left SVG: Total Return curve
  if (trSvg && dates.length >= 2) {
    const W = 520, H = 160, PL = 46, PR = 20, PT = 14, PB = 24;
    const pw = W - PL - PR, ph = H - PT - PB;
    const validTr = h300.filter(isFin).map(Number);
    const minV = validTr.length ? Math.min(...validTr) * 0.96 : 0;
    const maxV = validTr.length ? Math.max(...validTr) * 1.04 : 100;
    const xOf = (i) => PL + (i / Math.max(1, dates.length - 1)) * pw;
    const yOf = (v) => PT + (1 - (v - minV) / Math.max(1e-6, maxV - minV)) * ph;

    const firstValid = validTr[0];
    const lastValid = validTr[validTr.length - 1];
    const chgPct = firstValid > 0 ? ((lastValid / firstValid) - 1) * 100 : null;
    if (trStat) {
      trStat.textContent = chgPct !== null ? `区间 ${chgPct >= 0 ? "+" : ""}${chgPct.toFixed(1)}%` : "--";
      trStat.style.color = chgPct !== null && chgPct >= 0 ? "var(--crimson)" : "var(--emerald)";
    }

    const grids = [0, 0.5, 1].map(f => {
      const y = PT + f * ph;
      const v = maxV - f * (maxV - minV);
      return `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="#E5E7EB" stroke-dasharray="3,3"/>` +
        `<text x="${PL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#475569">${v.toFixed(0)}</text>`;
    }).join("");
    const xTicks = [0, 0.5, 1].map(f => {
      const idx = Math.round(f * (dates.length - 1));
      const anchor = f === 0 ? "start" : (f === 1 ? "end" : "middle");
      return `<text x="${xOf(idx).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}" font-size="10" fill="#475569">${esc(String(dates[idx]).slice(0, 7))}</text>`;
    }).join("");
    const lineD = buildDecimatedLinePath(h300, xOf, yOf);
    const lastX = xOf(dates.length - 1);
    const lastY = isFin(lastValid) ? yOf(lastValid) : PT;
    trSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    trSvg.innerHTML = `
      ${grids}
      <path d="${lineD}" fill="none" stroke="#111827" stroke-width="1.8" />
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.2" fill="#B91C1C" />
      ${xTicks}
    `;
  }

  // Right SVG: Dynamic Relative Percentile
  if (pctSvg && dates.length >= 2) {
    const W = 520, H = 160, PL = 38, PR = 20, PT = 14, PB = 24;
    const pw = W - PL - PR, ph = H - PT - PB;
    const xOf = (i) => PL + (i / Math.max(1, dates.length - 1)) * pw;
    const yOf = (v) => PT + (1 - clamp(v, 0, 100) / 100) * ph;

    const lastPct = pctArr.length && isFin(pctArr[pctArr.length - 1]) ? Number(pctArr[pctArr.length - 1]) : null;
    const ti = tempTier(lastPct);
    if (pctStat) {
      pctStat.textContent = lastPct !== null ? `${pctLbl} ${lastPct.toFixed(1)}%` : "--";
      pctStat.style.color = ti.color;
    }

    const xTicks = [0, 0.5, 1].map(f => {
      const idx = Math.round(f * (dates.length - 1));
      const anchor = f === 0 ? "start" : (f === 1 ? "end" : "middle");
      return `<text x="${xOf(idx).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}" font-size="10" fill="#475569">${esc(String(dates[idx]).slice(0, 7))}</text>`;
    }).join("");
    const lineD = buildDecimatedLinePath(pctArr, xOf, yOf);
    const lastX = xOf(dates.length - 1);
    const lastY = lastPct !== null ? yOf(lastPct) : yOf(50);

    pctSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    pctSvg.innerHTML = `
      <rect x="${PL}" y="${yOf(100).toFixed(1)}" width="${pw}" height="${(yOf(80) - yOf(100)).toFixed(1)}" fill="rgba(185,28,28,0.07)" />
      <rect x="${PL}" y="${yOf(20).toFixed(1)}" width="${pw}" height="${(yOf(0) - yOf(20)).toFixed(1)}" fill="rgba(15,118,110,0.09)" />
      <line x1="${PL}" y1="${yOf(80).toFixed(1)}" x2="${W - PR}" y2="${yOf(80).toFixed(1)}" stroke="#DC2626" stroke-width="0.9" stroke-dasharray="3,3" />
      <line x1="${PL}" y1="${yOf(50).toFixed(1)}" x2="${W - PR}" y2="${yOf(50).toFixed(1)}" stroke="#9CA3AF" stroke-width="1" stroke-dasharray="4,3" />
      <line x1="${PL}" y1="${yOf(20).toFixed(1)}" x2="${W - PR}" y2="${yOf(20).toFixed(1)}" stroke="#0F766E" stroke-width="0.9" stroke-dasharray="3,3" />
      <text x="${PL - 6}" y="${(yOf(100) + 4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280">100%</text>
      <text x="${PL - 6}" y="${(yOf(80) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#DC2626">80%</text>
      <text x="${PL - 6}" y="${(yOf(50) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280">50%</text>
      <text x="${PL - 6}" y="${(yOf(20) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#0F766E">20%</text>
      <text x="${PL - 6}" y="${(yOf(0) + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280">0%</text>
      <path d="${lineD}" fill="none" stroke="#3730A3" stroke-width="1.7" />
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.4" fill="${ti.color}" />
      ${xTicks}
    `;
  }

  // Bottom valuation anchor pills
  if (anchors) {
    const item = (lbl, val, sub = "") => `
      <div class="macro-anchor-item">
        <span class="macro-anchor-lbl">${esc(lbl)}</span>
        <strong class="mono">${esc(val)}</strong>
        ${sub ? `<span class="macro-anchor-sub">${esc(sub)}</span>` : ""}
      </div>
    `;
    anchors.innerHTML = [
      item("PE_TTM (1/EY)", isFin(sum.pe) ? `${sum.pe.toFixed(2)}x` : "--", isFin(sum.eyHistPct) ? `EY分位 ${sum.eyHistPct.toFixed(1)}%` : ""),
      item("盈利收益率 EY", isFin(sum.ey) ? `${sum.ey.toFixed(2)}%` : "--", "越高越便宜"),
      item("股息率 DY_TTM", isFin(sum.dy) ? `${sum.dy.toFixed(2)}%` : "--", isFin(sum.dyHistPct) ? `分位 ${sum.dyHistPct.toFixed(1)}%` : ""),
      item("10Y 国债收益率", isFin(sum.cn10y) ? `${sum.cn10y.toFixed(2)}%` : "--", "无风险锚"),
      item("股债风险溢价 ERP", isFin(sum.erp) ? `${sum.erp.toFixed(2)}%` : "--", "EY − 10Y"),
      item("股债息差", isFin(sum.dySpread) ? `${sum.dySpread >= 0 ? "+" : ""}${sum.dySpread.toFixed(2)}%` : "--", "DY − 10Y"),
      item("3Y / 5Y / 全史分位", `${isFin(sum.pct3y) ? sum.pct3y.toFixed(0) : "--"}% / ${isFin(sum.pct5y) ? sum.pct5y.toFixed(0) : "--"}% / ${isFin(sum.pctExp) ? sum.pctExp.toFixed(0) : "--"}%`, "动态相对比值")
    ].join("");
  }
}

function isFin(v) {
  return v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
}

function tempTier(temp) {
  if (!isFin(temp)) return { cls: "temp-na", pillCls: "pill-fail", label: "--", color: "#9CA3AF" };
  const t = Number(temp);
  if (t < 20) return { cls: "temp-freeze", pillCls: "pill-pass", label: "冰点", color: "#0F766E" };
  if (t < 40) return { cls: "temp-cool", pillCls: "pill-pass", label: "偏低", color: "#0D9488" };
  if (t < 60) return { cls: "temp-mid", pillCls: "pill-mid", label: "适中", color: "#B45309" };
  if (t < 80) return { cls: "temp-warm", pillCls: "pill-hot", label: "偏高", color: "#DC2626" };
  return { cls: "temp-hot", pillCls: "pill-hot", label: "过热", color: "#991B1B" };
}

function calcTemp(pePct, pbPct, isPbHeavy = false) {
  const hasPe = isFin(pePct);
  const hasPb = isFin(pbPct);
  if (hasPe && hasPb) {
    return Math.round(((isPbHeavy ? 0.25 : 0.5) * Number(pePct) + (isPbHeavy ? 0.75 : 0.5) * Number(pbPct)) * 10) / 10;
  }
  if (hasPb) return Math.round(Number(pbPct) * 10) / 10;
  if (hasPe) return Math.round(Number(pePct) * 10) / 10;
  return null;
}

function roundOpt(v, digits = 2) {
  if (!isFin(v)) return null;
  const f = Math.pow(10, digits);
  return Math.round(Number(v) * f) / f;
}

function computeGroupMetricsFromSnap(grp, isPbHeavy = false) {
  const pes = grp.filter(r => isFin(r.pe_ttm) && Number(r.pe_ttm) > 0 && Number(r.pe_ttm) < 300).map(r => Number(r.pe_ttm));
  const pbs = grp.filter(r => isFin(r.pb) && Number(r.pb) > 0 && Number(r.pb) < 50).map(r => Number(r.pb));
  const divs = grp.filter(r => isFin(r.div_yield_ttm) && Number(r.div_yield_ttm) >= 0).map(r => Number(r.div_yield_ttm));
  const roes = grp.filter(r => isFin(r.roe_ttm_pct)).map(r => Number(r.roe_ttm_pct));
  const prs = grp.filter(r => isFin(r.pr_star) && Number(r.pr_star) > 0 && Number(r.pr_star) < 10).map(r => Number(r.pr_star));

  let mcapPe = 0, npPe = 0, mcapPb = 0, eqPb = 0, totMcap = 0;
  let pbValid = 0, broken = 0, prHit = 0, prD5 = 0, prBuild = 0;
  for (const r of grp) {
    const mc = isFin(r.total_market_cap) && Number(r.total_market_cap) > 0 ? Number(r.total_market_cap) : 0;
    totMcap += mc;
    const pnp = isFin(r.ttm_parent_holder_net_profit) ? Number(r.ttm_parent_holder_net_profit) : 0;
    const eq = isFin(r.holder_equity_total) ? Number(r.holder_equity_total) : 0;
    if (mc > 0 && pnp > 0) { mcapPe += mc; npPe += pnp; }
    if (mc > 0 && eq > 0) { mcapPb += mc; eqPb += eq; }
    if (isFin(r.pb) && Number(r.pb) > 0) {
      pbValid++;
      if (Number(r.pb) < 1.0) broken++;
    }
    if (isFin(r.pr_star) && Number(r.pr_star) > 0) {
      const pr = Number(r.pr_star);
      if (pr <= 0.40) prHit++;
      if (pr <= 0.50) prD5++;
      if (pr <= 0.60) prBuild++;
    }
  }

  const horizons = {};
  for (const w of ["3y", "5y", "10y", "all"]) {
    const peKey = `pe_pct_${w}`;
    const pbKey = `pb_pct_${w}`;
    const pePcts = grp.filter(r => isFin(r[peKey])).map(r => Number(r[peKey]));
    const pbPcts = grp.filter(r => isFin(r[pbKey])).map(r => Number(r[pbKey]));
    const peP = roundOpt(median(pePcts), 1);
    const pbP = roundOpt(median(pbPcts), 1);
    horizons[w] = {
      pe_pct: peP,
      pb_pct: pbP,
      temp: calcTemp(peP, pbP, isPbHeavy)
    };
  }

  return {
    count: grp.length,
    total_mcap: Math.round(totMcap * 100) / 100,
    pe_med: roundOpt(median(pes), 2),
    pb_med: roundOpt(median(pbs), 2),
    pe_agg: npPe > 0 ? roundOpt(mcapPe / npPe, 2) : null,
    pb_agg: eqPb > 0 ? roundOpt(mcapPb / eqPb, 2) : null,
    div_med: roundOpt(median(divs), 2),
    roe_med: roundOpt(median(roes), 2),
    pr_star_med: roundOpt(median(prs), 2),
    broken_net_count: broken,
    broken_net_pct: pbValid > 0 ? roundOpt((broken / pbValid) * 100, 1) : null,
    pr_hit_count: prHit,
    pr_d5_count: prD5,
    pr_build_count: prBuild,
    horizons
  };
}

/**
 * Fallback aggregator: compute broad-market & 31 SW-L1 valuation temperature directly from
 * the 54+ column /api/screener snapshot when /api/market/valuation-overview is not yet deployed.
 */
export function buildOverviewFromSnapshot(universe) {
  const valid = [];
  let maxDate = "";
  for (const raw of universe || []) {
    if (!raw || !raw.sw_l1_name || !(isFin(raw.total_market_cap) && Number(raw.total_market_cap) > 0)) continue;
    const r = isFin(raw.pr_star) ? raw : decorateRowPrVars({ ...raw });
    valid.push(r);
    const td = String(r.trade_date || "").slice(0, 10);
    if (td && td > maxDate) maxDate = td;
  }

  const top300 = [...valid].sort((a, b) => Number(b.total_market_cap) - Number(a.total_market_cap)).slice(0, 300);
  const divCore = valid.filter(r =>
    isFin(r.div_yield_ttm) && Number(r.div_yield_ttm) >= 3.5 &&
    isFin(r.pe_ttm) && Number(r.pe_ttm) > 0 &&
    isFin(r.roe_ttm_pct) && Number(r.roe_ttm_pct) >= 8
  );

  const allM = computeGroupMetricsFromSnap(valid, false);
  const topM = computeGroupMetricsFromSnap(top300, false);
  const divM = computeGroupMetricsFromSnap(divCore, true);

  const prValidCnt = valid.filter(r => isFin(r.pr_star) && Number(r.pr_star) > 0).length;
  const highDivCnt = valid.filter(r => isFin(r.div_yield_ttm) && Number(r.div_yield_ttm) >= 4.0).length;

  const byInd = new Map();
  const indCode = new Map();
  for (const r of valid) {
    const nm = String(r.sw_l1_name);
    if (!byInd.has(nm)) byInd.set(nm, []);
    byInd.get(nm).push(r);
    if (r.sw_l1_code && !indCode.has(nm)) indCode.set(nm, String(r.sw_l1_code));
  }

  const industries = [];
  for (const [nm, grp] of byInd.entries()) {
    const isPbHeavy = PB_HEAVY_INDS.has(nm);
    const m = computeGroupMetricsFromSnap(grp, isPbHeavy);
    industries.push({
      code: indCode.get(nm) || "",
      name: nm,
      sector_group: SW_SECTOR_GROUP_MAP[nm] || "其他",
      is_pb_heavy: isPbHeavy,
      ...m
    });
  }
  industries.sort((a, b) => {
    const ta = a.horizons["5y"].temp ?? 999;
    const tb = b.horizons["5y"].temp ?? 999;
    return ta !== tb ? ta - tb : a.name.localeCompare(b.name, "zh-CN");
  });

  const availWindows = ["3y", "5y", "10y", "all"].filter(w => {
    const h = allM.horizons?.[w];
    return h && (isFin(h.pe_pct) || isFin(h.pb_pct));
  });
  const effectiveWindows = availWindows.length ? availWindows : ["5y"];

  return {
    schema_ver: 1,
    source: "snapshot",
    as_of_date: maxDate || "--",
    hist_start_date: null,
    hist_weeks: 0,
    available_windows: effectiveWindows,
    breadth: {
      total_valid: allM.count,
      broken_net_count: allM.broken_net_count,
      broken_net_pct: allM.broken_net_pct,
      pr_valid_count: prValidCnt,
      pr_hit_count: allM.pr_hit_count,
      pr_d5_count: allM.pr_d5_count,
      pr_d5_pct: prValidCnt > 0 ? roundOpt((allM.pr_d5_count / prValidCnt) * 100, 1) : null,
      pr_build_count: allM.pr_build_count,
      high_div_count: highDivCnt,
      high_div_pct: valid.length > 0 ? roundOpt((highDivCnt / valid.length) * 100, 1) : null,
      all_a_pr_med: allM.pr_star_med,
      all_a_div_med: allM.div_med
    },
    broad: [
      {
        code: "ALL_A_MED",
        name: "全A等权中位",
        desc: "个股历史估值分位中位数（消除权重失真）",
        pe: allM.pe_med,
        pb: allM.pb_med,
        div_yield: allM.div_med,
        pr_star_med: allM.pr_star_med,
        count: allM.count,
        horizons: allM.horizons
      },
      {
        code: "ALL_A_CAP",
        name: "全A整体法",
        desc: "Σ总市值 / Σ盈利(净资产)，偏大盘权重视角",
        pe: allM.pe_agg,
        pb: allM.pb_agg,
        div_yield: allM.div_med,
        pr_star_med: allM.pr_star_med,
        count: allM.count,
        horizons: allM.horizons
      },
      {
        code: "TOP300_CAP",
        name: "大盘核心300",
        desc: "总市值前300大龙头整体法（近似沪深300）",
        pe: topM.pe_agg,
        pb: topM.pb_agg,
        div_yield: topM.div_med,
        pr_star_med: topM.pr_star_med,
        count: topM.count,
        horizons: topM.horizons
      },
      {
        code: "DIV_CORE",
        name: "高息稳健核心",
        desc: "股息率≥3.5% 且 ROE≥8% 盈利标的",
        pe: divM.pe_med,
        pb: divM.pb_med,
        div_yield: divM.div_med,
        pr_star_med: divM.pr_star_med,
        count: divM.count,
        horizons: divM.horizons
      }
    ],
    industries,
    history: null
  };
}

function getItemHorizon(item, winKey, mode = STATE.macro.calcMode) {
  if (mode === "adaptive" && item?.horizons_adaptive?.[winKey]) {
    return item.horizons_adaptive[winKey];
  }
  return item?.horizons?.[winKey] || {};
}

function getAbsValGuard(ind, temp) {
  if (!isFin(temp)) return null;
  const t = Number(temp);
  const pe = isFin(ind?.pe_med) ? Number(ind.pe_med) : null;
  const pb = isFin(ind?.pb_med) ? Number(ind.pb_med) : null;
  const pr = isFin(ind?.pr_star_med) ? Number(ind.pr_star_med) : null;
  const div = isFin(ind?.div_med) ? Number(ind.div_med) : null;
  if (t < 35) {
    if ((pr !== null && pr >= 2.8 && pe !== null && pe >= 35) || (pe !== null && pe >= 45 && pb !== null && pb >= 2.5)) {
      return {
        cls: "guard-rich",
        label: "绝对偏贵",
        shortLabel: "偏贵",
        tip: "历史泡沫拉低了相对分位，但当前绝对PE/PR*仍偏高，谨防伪低估"
      };
    }
  }
  if (t >= 65) {
    if ((pb !== null && pb <= 1.0 && pe !== null && pe <= 15) || (pr !== null && pr <= 1.0 && div !== null && div >= 3.0)) {
      return {
        cls: "guard-cheap",
        label: "绝对低估",
        shortLabel: "低估",
        tip: "低基数修复推高了相对分位，但绝对PB/PE/PR*仍处价值区"
      };
    }
  }
  return null;
}

function getActiveWindow(data) {
  const avail = Array.isArray(data?.available_windows) && data.available_windows.length
    ? data.available_windows
    : ["5y"];
  if (avail.includes(STATE.macro.window)) return STATE.macro.window;
  STATE.macro.window = avail.includes("all") ? "all" : (avail.includes("since2016") ? "since2016" : (avail.includes("5y") ? "5y" : avail[0]));
  return STATE.macro.window;
}

function getActiveCalcMode(data) {
  const hasAdaptive = Boolean(
    data?.broad?.[0]?.horizons_adaptive || data?.industries?.[0]?.horizons_adaptive
  );
  if (!hasAdaptive) return "raw";
  return STATE.macro.calcMode === "raw" ? "raw" : "adaptive";
}

function sortIndustriesForTable(industries, winKey, calcMode) {
  const scope = STATE.macro.sectorScope || "all";
  const list = scope === "all"
    ? [...industries]
    : industries.filter(ind => ind.sector_group === scope);
  const key = STATE.macro.tblSortKey || "temp";
  const dir = STATE.macro.tblSortDir === "desc" ? -1 : 1;

  const getVal = (ind) => {
    const h = getItemHorizon(ind, winKey, calcMode);
    if (key === "name") return String(ind.name || "");
    if (key === "pe_pct" || key === "pb_pct" || key === "temp") return isFin(h[key]) ? Number(h[key]) : null;
    return isFin(ind[key]) ? Number(ind[key]) : null;
  };

  list.sort((a, b) => {
    if (key === "name") {
      return dir * String(a.name || "").localeCompare(String(b.name || ""), "zh-CN");
    }
    const va = getVal(a);
    const vb = getVal(b);
    if (va === null && vb === null) return String(a.name || "").localeCompare(String(b.name || ""), "zh-CN");
    if (va === null) return 1;
    if (vb === null) return -1;
    if (va !== vb) return dir * (va - vb);
    return String(a.name || "").localeCompare(String(b.name || ""), "zh-CN");
  });
  return list;
}

function syncMacroTableSortHeaders() {
  const curKey = STATE.macro.tblSortKey || "temp";
  const curDir = STATE.macro.tblSortDir === "desc" ? "desc" : "asc";
  document.querySelectorAll("#macro-ind-table-wrap thead th.sortable").forEach(th => {
    const active = th.dataset.sort === curKey;
    th.classList.toggle("sort-active", active);
    if (active) {
      th.setAttribute("data-dir", curDir);
    } else {
      th.removeAttribute("data-dir");
    }
  });
}

function sortAndFilterIndustries(industries, winKey, calcMode) {
  const scope = STATE.macro.sectorScope || "all";
  const list = scope === "all"
    ? [...industries]
    : industries.filter(ind => ind.sector_group === scope);

  const sortMode = STATE.macro.indSort || "temp_asc";
  list.sort((a, b) => {
    const ha = getItemHorizon(a, winKey, calcMode);
    const hb = getItemHorizon(b, winKey, calcMode);
    if (sortMode === "temp_asc") {
      const va = isFin(ha.temp) ? Number(ha.temp) : 999;
      const vb = isFin(hb.temp) ? Number(hb.temp) : 999;
      return va !== vb ? va - vb : a.name.localeCompare(b.name, "zh-CN");
    }
    if (sortMode === "temp_desc") {
      const va = isFin(ha.temp) ? Number(ha.temp) : -1;
      const vb = isFin(hb.temp) ? Number(hb.temp) : -1;
      return va !== vb ? vb - va : a.name.localeCompare(b.name, "zh-CN");
    }
    if (sortMode === "pb_pct_asc") {
      const va = isFin(ha.pb_pct) ? Number(ha.pb_pct) : 999;
      const vb = isFin(hb.pb_pct) ? Number(hb.pb_pct) : 999;
      return va !== vb ? va - vb : a.name.localeCompare(b.name, "zh-CN");
    }
    if (sortMode === "pe_pct_asc") {
      const va = isFin(ha.pe_pct) ? Number(ha.pe_pct) : 999;
      const vb = isFin(hb.pe_pct) ? Number(hb.pe_pct) : 999;
      return va !== vb ? va - vb : a.name.localeCompare(b.name, "zh-CN");
    }
    if (sortMode === "pr_asc") {
      const va = isFin(a.pr_star_med) ? Number(a.pr_star_med) : 999;
      const vb = isFin(b.pr_star_med) ? Number(b.pr_star_med) : 999;
      return va !== vb ? va - vb : a.name.localeCompare(b.name, "zh-CN");
    }
    if (sortMode === "div_desc") {
      const va = isFin(a.div_med) ? Number(a.div_med) : -1;
      const vb = isFin(b.div_med) ? Number(b.div_med) : -1;
      return va !== vb ? vb - va : a.name.localeCompare(b.name, "zh-CN");
    }
    // group
    const ga = GROUP_ORDER.indexOf(a.sector_group);
    const gb = GROUP_ORDER.indexOf(b.sector_group);
    if (ga !== gb) return ga - gb;
    return (Number(ha.temp ?? 999)) - (Number(hb.temp ?? 999));
  });
  return list;
}

function renderMacroHistorySvg(history, winKey, calcMode) {
  const box = document.getElementById("macro-hist-box");
  const svg = document.getElementById("macro-hist-svg");
  if (!box || !svg) return;
  const dates = history?.dates || [];
  const pe = history?.all_a_pe || [];
  const broken = history?.broken_net_pct || [];
  if (dates.length < 12) {
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");

  const W = 1040, H = 190, PL = 46, PR = 46, PT = 18, PB = 26;
  const pw = W - PL - PR;
  const ph = H - PT - PB;
  const n = dates.length;

  const peValid = pe.filter(isFin).map(Number);
  const brValid = broken.filter(isFin).map(Number);
  const peMin = peValid.length ? Math.min(...peValid) * 0.92 : 0;
  const peMax = peValid.length ? Math.max(...peValid) * 1.06 : 60;
  const brMin = 0;
  const brMax = Math.max(20, (brValid.length ? Math.max(...brValid) : 20) * 1.15);

  const xOf = (i) => PL + (i / Math.max(1, n - 1)) * pw;
  const yPe = (v) => PT + (1 - (v - peMin) / Math.max(1e-6, peMax - peMin)) * ph;
  const yBr = (v) => PT + (1 - (v - brMin) / Math.max(1e-6, brMax - brMin)) * ph;

  const idxFirstGe = (target) => dates.findIndex(d => String(d) >= target);
  const idxLastLe = (target) => {
    for (let i = dates.length - 1; i >= 0; i--) {
      if (String(dates[i]) <= target) return i;
    }
    return -1;
  };

  let overlays = "";
  const idx2016 = idxFirstGe("2016-01-01");
  if (winKey === "since2016" && idx2016 > 0) {
    const x16 = xOf(idx2016);
    overlays += `<rect x="${PL}" y="${PT}" width="${Math.max(0, x16 - PL).toFixed(1)}" height="${ph}" fill="rgba(107,114,128,0.08)" />`;
  }
  const bubbleBands = [
    ["2007-01-01", "2008-06-30", "07-08泡沫"],
    ["2014-11-01", "2015-12-31", "15杠杆牛"]
  ];
  const bubbleFill = calcMode === "adaptive" ? "rgba(220,38,38,0.08)" : "rgba(220,38,38,0.045)";
  for (const [lo, hi, lbl] of bubbleBands) {
    const i0 = idxFirstGe(lo);
    const i1 = idxLastLe(hi);
    if (i0 >= 0 && i1 >= i0) {
      const x0 = xOf(i0);
      const x1 = xOf(i1);
      const w = Math.max(6, x1 - x0);
      overlays += `<rect x="${x0.toFixed(1)}" y="${PT}" width="${w.toFixed(1)}" height="${ph}" fill="${bubbleFill}" />`;
      overlays += `<text x="${(x0 + w / 2).toFixed(1)}" y="${PT - 5}" text-anchor="middle" font-size="9" fill="#B91C1C">${esc(lbl)}</text>`;
    }
  }
  if (idx2016 > 0) {
    const x16 = xOf(idx2016);
    overlays += `<line x1="${x16.toFixed(1)}" y1="${PT}" x2="${x16.toFixed(1)}" y2="${(PT + ph).toFixed(1)}" stroke="#4B5563" stroke-width="1" stroke-dasharray="4,3" />`;
    overlays += `<text x="${(x16 + 4).toFixed(1)}" y="${PT - 5}" text-anchor="start" font-size="9" fill="#374151">2016起 现代体制</text>`;
  }

  const buildPath = (arr, yFn) => {
    let d = "";
    for (let i = 0; i < arr.length; i++) {
      if (!isFin(arr[i])) continue;
      d += `${d ? "L" : "M"}${xOf(i).toFixed(1)},${yFn(Number(arr[i])).toFixed(1)}`;
    }
    return d;
  };

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const y = PT + f * ph;
    const lp = peMax - f * (peMax - peMin);
    const rp = brMax - f * (brMax - brMin);
    return `
      <line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="#E5E7EB" stroke-dasharray="3,3" />
      <text x="${PL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#3730A3">${lp.toFixed(0)}x</text>
      <text x="${W - PR + 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" font-size="10" fill="#0F766E">${rp.toFixed(0)}%</text>
    `;
  }).join("");

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const idx = Math.round(f * (n - 1));
    const x = xOf(idx);
    return `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10" fill="#6B7280">${esc(String(dates[idx]).slice(0, 7))}</text>`;
  }).join("");

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    ${overlays}
    ${gridLines}
    <path d="${buildPath(broken, yBr)}" fill="none" stroke="#0F766E" stroke-width="1.6" stroke-dasharray="4,3" />
    <path d="${buildPath(pe, yPe)}" fill="none" stroke="#3730A3" stroke-width="2" />
    ${xTicks}
  `;
}

export function renderMacroValuationOverview() {
  const data = STATE.macro.data;
  if (!data) return;

  const winKey = getActiveWindow(data);
  const hasAdaptive = Boolean(data?.broad?.[0]?.horizons_adaptive || data?.industries?.[0]?.horizons_adaptive);
  const calcMode = getActiveCalcMode(data);
  const isBackend = data.source === "backend";
  const avail = new Set(data.available_windows || ["5y"]);

  const srcPill = document.getElementById("macro-source-pill");
  if (srcPill) {
    srcPill.className = `status-pill ${isBackend ? "pill-pass" : "pill-mid"}`;
    const winLabels = { "3y": "3Y", "5y": "5Y", "since2016": "2016起", "10y": "10Y", "all": "全史" };
    const availTxt = (data.available_windows || ["5y"]).map(w => winLabels[w] || w).join("/");
    const modeTxt = calcMode === "adaptive" ? " · 抗泡沫加权" : " · 原始等权";
    srcPill.textContent = isBackend
      ? `后端全史周频 (${data.hist_start_date || "--"} 起 · ${data.hist_weeks || 0} 周${modeTxt})`
      : (avail.size >= 4
        ? `全A快照聚合 (${data.as_of_date || "--"} · ${availTxt})`
        : `实时全A快照聚合 (${data.as_of_date || "--"} · ${availTxt}口径)`);
  }

  document.querySelectorAll("#seg-macro-window button").forEach(b => {
    const w = b.dataset.val;
    const enabled = avail.has(w);
    b.disabled = !enabled;
    b.classList.toggle("active", w === winKey);
    if (!enabled) {
      b.title = "部署后端更新并重建快照后自动解锁";
    } else if (w === "since2016") {
      b.title = "2016年注册制/外资化后现代体制，彻底剥离07-08与15超级牛市";
    } else {
      b.title = "";
    }
  });

  document.querySelectorAll("#seg-macro-calc-mode button").forEach(b => {
    const m = b.dataset.val;
    const enabled = m === "raw" || hasAdaptive;
    b.disabled = !enabled;
    b.classList.toggle("active", m === calcMode);
    if (m === "adaptive" && !hasAdaptive) {
      b.title = "后端快照升级至 schema_ver 2 后自动解锁抗泡沫加权";
    }
  });

  document.querySelectorAll("#seg-macro-ind-view button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === STATE.macro.indView);
  });
  const indSortSel = document.getElementById("seg-macro-ind-sort");
  if (indSortSel && indSortSel.value !== STATE.macro.indSort) {
    indSortSel.value = STATE.macro.indSort || "temp_desc";
  }

  const broad = data.broad || [];
  const allAMed = broad.find(x => x.code === "ALL_A_MED") || broad[0] || {};
  const allAH = getItemHorizon(allAMed, winKey, calcMode);
  const br = data.breadth || {};
  const inds = data.industries || [];

  let coldCnt = 0, midCnt = 0, hotCnt = 0;
  for (const ind of inds) {
    const t = getItemHorizon(ind, winKey, calcMode)?.temp;
    if (!isFin(t)) continue;
    if (Number(t) < 35) coldCnt++;
    else if (Number(t) <= 65) midCnt++;
    else hotCnt++;
  }
  const coldest3 = [...inds]
    .filter(x => isFin(getItemHorizon(x, winKey, calcMode)?.temp))
    .sort((a, b) => Number(getItemHorizon(a, winKey, calcMode).temp) - Number(getItemHorizon(b, winKey, calcMode).temp))
    .slice(0, 3)
    .map(x => `${x.name}(${getItemHorizon(x, winKey, calcMode).temp.toFixed(0)}°)`)
    .join(" · ");

  // 5 KPI Cards
  const tInfo = tempTier(allAH.temp);
  const setKpi = (idx, val, pillTxt, pillCls, barPct, barColor, meta) => {
    const vEl = document.getElementById(`macro-kpi${idx}-val`);
    const pEl = document.getElementById(`macro-kpi${idx}-pill`);
    const bEl = document.getElementById(`macro-kpi${idx}-bar`);
    const mEl = document.getElementById(`macro-kpi${idx}-meta`);
    if (vEl) vEl.textContent = val;
    if (pEl) { pEl.textContent = pillTxt; pEl.className = `status-pill ${pillCls}`; }
    if (bEl) { bEl.style.width = `${clamp(barPct || 0, 0, 100)}%`; bEl.style.background = barColor; }
    if (mEl) mEl.textContent = meta;
  };

  setKpi(
    1,
    isFin(allAH.temp) ? `${Number(allAH.temp).toFixed(1)}°` : "--",
    tInfo.label,
    tInfo.pillCls,
    allAH.temp,
    tInfo.color,
    `中位 PE ${isFin(allAMed.pe) ? `${allAMed.pe.toFixed(1)}x` : "--"} (${isFin(allAH.pe_pct) ? `${allAH.pe_pct.toFixed(0)}%` : "--"}) · PB ${isFin(allAMed.pb) ? `${allAMed.pb.toFixed(2)}x` : "--"} (${isFin(allAH.pb_pct) ? `${allAH.pb_pct.toFixed(0)}%` : "--"})`
  );
  setKpi(
    2,
    isFin(br.broken_net_pct) ? `${Number(br.broken_net_pct).toFixed(1)}%` : "--",
    `${fmtInt(br.broken_net_count)} 只破净`,
    (br.broken_net_pct || 0) >= 10 ? "pill-pass" : "pill-mid",
    (br.broken_net_pct || 0) * 4,
    "var(--indigo)",
    `样本 ${fmtInt(br.total_valid)} 只 · 破净率越接近历史高位安全边际越厚`
  );
  setKpi(
    3,
    isFin(br.pr_d5_pct) ? `${Number(br.pr_d5_pct).toFixed(1)}%` : "--",
    `击球 ${fmtInt(br.pr_hit_count)} 只`,
    (br.pr_d5_pct || 0) >= 12 ? "pill-pass" : "pill-mid",
    (br.pr_d5_pct || 0) * 3,
    "var(--emerald)",
    `PR*≤0.50 共 ${fmtInt(br.pr_d5_count)} 只 · ≤0.60 建仓区 ${fmtInt(br.pr_build_count)} 只`
  );
  const csiSum = buildCsi300Summary(STATE.macro.csi300Data);

  setKpi(
    4,
    isFin(br.all_a_div_med) ? `${Number(br.all_a_div_med).toFixed(2)}%` : "--",
    `≥4% 共 ${fmtInt(br.high_div_count)} 只`,
    (br.high_div_pct || 0) >= 8 ? "pill-pass" : "pill-mid",
    (br.all_a_div_med || 0) * 20,
    "var(--ochre)",
    csiSum && isFin(csiSum.erp)
      ? `10Y国债 ${isFin(csiSum.cn10y) ? `${csiSum.cn10y.toFixed(2)}%` : "--"} · 沪深300 ERP ${csiSum.erp.toFixed(2)}% · 高息(${isFin(br.high_div_pct) ? `${br.high_div_pct.toFixed(1)}%` : "--"})`
      : `全A中位股息率 · 高息股(≥4%)占全市场 ${isFin(br.high_div_pct) ? `${br.high_div_pct.toFixed(1)}%` : "--"}`
  );
  setKpi(
    5,
    `${coldCnt} / ${midCnt} / ${hotCnt}`,
    `低 / 适 / 热`,
    coldCnt >= hotCnt ? "pill-pass" : "pill-hot",
    inds.length ? (coldCnt / inds.length) * 100 : 0,
    "var(--emerald)",
    coldest3 ? `最冷 Top3: ${coldest3}` : "31 个申万一级行业分布"
  );

  // Broad-market comparison table (merge official CSI 300 metrics into TOP300_CAP to avoid duplication)
  const bTbody = document.getElementById("macro-broad-tbody");
  if (bTbody) {
    bTbody.innerHTML = broad.map(b => {
      const h = getItemHorizon(b, winKey, calcMode);
      const rawH = b.horizons?.[winKey] || {};
      const isTop300 = b.code === "TOP300_CAP";
      const displayName = isTop300 && csiSum ? "沪深300（大盘核心）" : b.name;
      const displayDesc = isTop300 && csiSum
        ? `官方PE/股息/ERP（10Y国债 ${isFin(csiSum.cn10y) ? `${csiSum.cn10y.toFixed(2)}%` : "--"} · ERP ${isFin(csiSum.erp) ? `${csiSum.erp.toFixed(2)}%` : "--"}）+ 前300 PB/PR*`
        : (b.desc || "");
      const dispPe = isTop300 && csiSum && isFin(csiSum.pe) ? csiSum.pe : b.pe;
      const dispPePct = isTop300 && csiSum && calcMode !== "adaptive" && winKey !== "since2016" && winKey !== "10y"
        ? (winKey === "3y" ? csiSum.pct3y : (winKey === "5y" ? csiSum.pct5y : csiSum.pctExp))
        : h.pe_pct;
      const dispDiv = isTop300 && csiSum && isFin(csiSum.dy) ? csiSum.dy : b.div_yield;
      const dispTemp = isTop300 && csiSum ? calcTemp(dispPePct, h.pb_pct, false) : h.temp;
      const ti = tempTier(dispTemp);
      const rawDiffHtml = (calcMode === "adaptive" && isFin(dispTemp) && isFin(rawH.temp) && Math.abs(dispTemp - rawH.temp) >= 5)
        ? ` <span class="macro-raw-diff" title="原始等权分位温度 ${rawH.temp.toFixed(0)}°，抗泡沫加权校准后为 ${dispTemp.toFixed(0)}°">原${rawH.temp.toFixed(0)}°</span>`
        : "";
      const inlineAction = isTop300
        ? ` <button type="button" id="btn-broad-csi-toggle" class="btn-mini macro-inline-btn">${STATE.macro.csi300Mode === "full" ? "收起回测 ↑" : "完整回测 ↓"}</button>`
        : "";
      return `
        <tr>
          <td class="left"><strong>${esc(displayName)}</strong>${inlineAction}<div class="macro-sub-desc">${esc(displayDesc)}</div></td>
          <td>${isFin(dispPe) ? `${Number(dispPe).toFixed(1)}x` : "--"}</td>
          <td>${isFin(dispPePct) ? `${Number(dispPePct).toFixed(1)}%` : "--"}</td>
          <td>${isFin(b.pb) ? `${Number(b.pb).toFixed(2)}x` : "--"}</td>
          <td>${isFin(h.pb_pct) ? `${Number(h.pb_pct).toFixed(1)}%` : "--"}</td>
          <td>${isFin(dispDiv) ? `${Number(dispDiv).toFixed(2)}%` : "--"}</td>
          <td>${isFin(b.pr_star_med) ? Number(b.pr_star_med).toFixed(2) : "--"}</td>
          <td>
            <div class="macro-inline-temp">
              <div class="macro-pct-bar"><span style="width:${clamp(dispTemp || 0, 0, 100)}%;background:${ti.color};"></span></div>
              <span class="mono" style="min-width:38px;text-align:right;font-weight:700;color:${ti.color};">${isFin(dispTemp) ? `${Number(dispTemp).toFixed(0)}°` : "--"}</span>${rawDiffHtml}
            </div>
          </td>
          <td class="center"><span class="status-pill ${ti.pillCls}">${esc(ti.label)}</span></td>
        </tr>
      `;
    }).join("");

    document.getElementById("btn-broad-csi-toggle")?.addEventListener("click", () => {
      const next = STATE.macro.csi300Mode === "full" ? "compact" : "full";
      setCsi300Mode(next);
      if (next === "full") {
        document.getElementById("macro-csi300-submod")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  // Optional weekly macro history chart + integrated CSI 300 compact sub-module
  renderMacroHistorySvg(data.history, winKey, calcMode);
  renderCsi300CompactPanel(winKey);
  setCsi300Mode(STATE.macro.csi300Mode);

  // 31 SW-L1 industries heatmap / table
  const viewList = sortAndFilterIndustries(inds, winKey, calcMode);
  const heatEl = document.getElementById("macro-ind-heatmap");
  const tblWrap = document.getElementById("macro-ind-table-wrap");
  const tblBody = document.getElementById("macro-ind-tbody");

  const showHeat = STATE.macro.indView === "heatmap";
  if (heatEl) heatEl.classList.toggle("hidden", !showHeat);
  if (tblWrap) tblWrap.classList.toggle("hidden", showHeat);

  if (heatEl && showHeat) {
    heatEl.innerHTML = viewList.map(ind => {
      const h = getItemHorizon(ind, winKey, calcMode);
      const rawH = ind.horizons?.[winKey] || {};
      const ti = tempTier(h.temp);
      const guard = getAbsValGuard(ind, h.temp);
      const tempTxt = isFin(h.temp) ? `${Number(h.temp).toFixed(0)}°` : "--";
      const showRawDiff = calcMode === "adaptive" && isFin(h.temp) && isFin(rawH.temp) && Math.abs(h.temp - rawH.temp) >= 5;
      const rawTag = showRawDiff ? `<span class="macro-tile-raw">原${rawH.temp.toFixed(0)}°</span>` : "";
      const guardHtml = guard
        ? `<span class="macro-guard-badge ${guard.cls}" title="${esc(guard.tip)}">${esc(guard.shortLabel || guard.label)}</span>`
        : "";
      const peTxt = isFin(ind.pe_med) ? `${Number(ind.pe_med).toFixed(1)}x` : "--";
      const pbTxt = isFin(ind.pb_med) ? `${Number(ind.pb_med).toFixed(2)}x` : "--";
      const pePctTxt = isFin(h.pe_pct) ? `${Number(h.pe_pct).toFixed(0)}%` : "--";
      const pbPctTxt = isFin(h.pb_pct) ? `${Number(h.pb_pct).toFixed(0)}%` : "--";
      const footLeft = isFin(ind.pr_star_med)
        ? `PR* ${Number(ind.pr_star_med).toFixed(2)}`
        : `息 ${isFin(ind.div_med) ? `${Number(ind.div_med).toFixed(1)}%` : "--"}`;
      const rawInfo = isFin(rawH.temp) ? ` (原始 ${rawH.temp.toFixed(0)}°)` : "";
      const tipParts = [
        `${ind.name} · ${ind.sector_group} (${ind.count}只${ind.is_pb_heavy ? " · PB锚" : ""})`,
        `温度 ${tempTxt}${rawInfo} [${ti.label}]`,
        `PE ${peTxt} (${pePctTxt}) · PB ${pbTxt} (${pbPctTxt})`,
        `股息 ${isFin(ind.div_med) ? `${Number(ind.div_med).toFixed(1)}%` : "--"} · PR* ${isFin(ind.pr_star_med) ? Number(ind.pr_star_med).toFixed(2) : "--"} · 击球 ${ind.pr_hit_count ?? 0}`,
        guard ? `提示: ${guard.tip}` : "",
        `点击进入同业对比`
      ].filter(Boolean);
      return `
        <div class="macro-ind-card ${ti.cls}" data-code="${esc(ind.code)}" data-name="${esc(ind.name)}" title="${esc(tipParts.join("\n"))}">
          <div class="macro-tile-top">
            <span class="macro-ind-name">${esc(ind.name)}</span>
            ${guardHtml}
          </div>
          <div class="macro-tile-mid">
            <div><span class="macro-tile-temp">${tempTxt}</span>${rawTag}</div>
            <div class="macro-tile-kv">PE ${peTxt}<br/>PB ${pbTxt}</div>
          </div>
          <div class="macro-tile-bar"><span style="width:${clamp(h.temp || 0, 0, 100)}%;"></span></div>
          <div class="macro-tile-foot">
            <span class="mono">${esc(footLeft)}</span>
            <span class="macro-tile-acts">
              <button type="button" class="macro-tile-act btn-macro-cmp" data-code="${esc(ind.code)}">同业</button>
              <button type="button" class="macro-tile-act btn-macro-scr" data-name="${esc(ind.name)}">筛选</button>
            </span>
          </div>
        </div>
      `;
    }).join("");

    heatEl.querySelectorAll(".macro-ind-card").forEach(card => {
      card.addEventListener("click", (e) => {
        if (e.target.closest(".btn-macro-scr")) return;
        _handlers.onJumpIndustryCompare?.(card.dataset.code);
      });
    });
    heatEl.querySelectorAll(".btn-macro-cmp").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        _handlers.onJumpIndustryCompare?.(btn.dataset.code);
      });
    });
    heatEl.querySelectorAll(".btn-macro-scr").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        _handlers.onJumpIndustryScreener?.(btn.dataset.name);
      });
    });
  }

  if (tblBody && !showHeat) {
    const tblList = sortIndustriesForTable(inds, winKey, calcMode);
    syncMacroTableSortHeaders();
    tblBody.innerHTML = tblList.map(ind => {
      const h = getItemHorizon(ind, winKey, calcMode);
      const rawH = ind.horizons?.[winKey] || {};
      const ti = tempTier(h.temp);
      const guard = getAbsValGuard(ind, h.temp);
      const tempNum = isFin(h.temp) ? `${Number(h.temp).toFixed(0)}°` : "--";
      const rawTip = isFin(rawH.temp) ? ` (原始 ${rawH.temp.toFixed(0)}°)` : "";
      const rawDiffHtml = (calcMode === "adaptive" && isFin(h.temp) && isFin(rawH.temp) && Math.abs(h.temp - rawH.temp) >= 5)
        ? ` <span class="macro-raw-diff" title="原始等权分位温度 ${rawH.temp.toFixed(0)}°，抗泡沫加权校准后为 ${h.temp.toFixed(0)}°">原${rawH.temp.toFixed(0)}°</span>`
        : "";
      const guardHtml = guard
        ? `<span class="macro-guard-badge ${guard.cls}" title="${esc(guard.tip)}">${esc(guard.shortLabel || guard.label)}</span>`
        : "";
      const nameTip = `${ind.sector_group} · ${ind.count}只${ind.is_pb_heavy ? " · PB锚" : ""} · 击球/建仓 ${ind.pr_hit_count ?? 0}/${ind.pr_build_count ?? 0}`;
      return `
        <tr>
          <td class="left" title="${esc(nameTip)}"><strong>${esc(ind.name)}</strong>${guardHtml}</td>
          <td>${fmtMoneyShort(ind.total_mcap)}</td>
          <td>${isFin(ind.pe_med) ? `${Number(ind.pe_med).toFixed(1)}x` : "--"}</td>
          <td>${isFin(h.pe_pct) ? `${Number(h.pe_pct).toFixed(0)}%` : "--"}</td>
          <td>${isFin(ind.pb_med) ? `${Number(ind.pb_med).toFixed(2)}x` : "--"}</td>
          <td>${isFin(h.pb_pct) ? `${Number(h.pb_pct).toFixed(0)}%` : "--"}</td>
          <td>${isFin(ind.div_med) ? `${Number(ind.div_med).toFixed(1)}%` : "--"}</td>
          <td>${isFin(ind.roe_med) ? `${Number(ind.roe_med).toFixed(1)}%` : "--"}</td>
          <td>${isFin(ind.pr_star_med) ? Number(ind.pr_star_med).toFixed(2) : "--"}</td>
          <td>${isFin(ind.broken_net_pct) ? `${Number(ind.broken_net_pct).toFixed(0)}%` : "--"}</td>
          <td class="center"><span class="macro-temp-pill ${ti.pillCls}" title="${esc(ti.label + rawTip)}">${tempNum}</span>${rawDiffHtml}</td>
          <td class="center">
            <span class="macro-tbl-acts">
              <button type="button" class="macro-tbl-act btn-macro-cmp" data-code="${esc(ind.code)}">同业</button>
              <button type="button" class="macro-tbl-act btn-macro-scr" data-name="${esc(ind.name)}">筛选</button>
            </span>
          </td>
        </tr>
      `;
    }).join("");

    tblBody.querySelectorAll(".btn-macro-cmp").forEach(btn => {
      btn.addEventListener("click", () => _handlers.onJumpIndustryCompare?.(btn.dataset.code));
    });
    tblBody.querySelectorAll(".btn-macro-scr").forEach(btn => {
      btn.addEventListener("click", () => _handlers.onJumpIndustryScreener?.(btn.dataset.name));
    });
  }
}

export function exportMacroIndustriesCsv() {
  const data = STATE.macro.data;
  if (!data?.industries?.length) return;
  const winKey = getActiveWindow(data);
  const calcMode = getActiveCalcMode(data);
  const headers = [
    "code", "name", "sector_group", "count", "total_mcap",
    "pe_med", "pe_agg", "pe_pct", "pb_med", "pb_agg", "pb_pct",
    "temp", "temp_raw", "temp_adaptive", "div_med", "roe_med", "pr_star_med", "broken_net_pct",
    "pr_hit_count", "pr_build_count", "window", "calc_mode", "source"
  ];
  const rows = data.industries.map(ind => {
    const h = getItemHorizon(ind, winKey, calcMode);
    const hRaw = ind.horizons?.[winKey] || {};
    const hAdp = ind.horizons_adaptive?.[winKey] || {};
    return [
      ind.code, ind.name, ind.sector_group, ind.count, ind.total_mcap,
      ind.pe_med, ind.pe_agg, h.pe_pct, ind.pb_med, ind.pb_agg, h.pb_pct,
      h.temp, hRaw.temp, hAdp.temp, ind.div_med, ind.roe_med, ind.pr_star_med, ind.broken_net_pct,
      ind.pr_hit_count, ind.pr_build_count, winKey, calcMode, data.source
    ];
  });
  downloadCsv(`macro_industry_valuation_${data.as_of_date || "latest"}_${winKey}_${calcMode}.csv`, headers, rows);
}

export async function loadMacroValuationOverview(forceFresh = false) {
  if (STATE.macro.loading) return;
  STATE.macro.loading = true;
  const srcPill = document.getElementById("macro-source-pill");
  if (srcPill) {
    srcPill.className = "status-pill pill-mid";
    srcPill.textContent = "加载全A与31行业估值温度中…";
  }

  try {
    // Load CSI 300 core dataset in parallel (cached after first fetch)
    const csiPromise = (!STATE.macro.csi300Data || forceFresh)
      ? fetch("/dashboards/data/csi300-core.json").then(r => r.ok ? r.json() : null).catch(() => null)
      : Promise.resolve(STATE.macro.csi300Data);

    const [csiRes] = await Promise.all([
      csiPromise,
      (async () => {
        // 1. Try precomputed backend endpoint (10Y+ weekly PIT percentiles)
        try {
          const data = await quantFetch("/api/market/valuation-overview", {}, { fresh: forceFresh });
          if (data && Array.isArray(data.industries) && data.industries.length) {
            STATE.macro.data = data;
            STATE.macro.source = "backend";
            STATE.macro.loaded = true;
            return;
          }
        } catch {
          if (srcPill) {
            srcPill.textContent = "正在聚合全市场 3Y/5Y/10Y/全史 快照…";
          }
        }

        // 2. Fallback: shared full-universe /api/screener cache
        const universe = await ensureFullUniverse(null, forceFresh);
        const fallback = buildOverviewFromSnapshot(universe);
        STATE.macro.data = fallback;
        STATE.macro.source = "snapshot";
        STATE.macro.loaded = true;
      })()
    ]);
    if (csiRes) STATE.macro.csi300Data = csiRes;
    renderMacroValuationOverview();
  } catch (err) {
    if (srcPill) {
      srcPill.className = "status-pill pill-hot";
      srcPill.textContent = `加载失败：${err?.message || "请重试"}`;
    }
  } finally {
    STATE.macro.loading = false;
  }
}

export function bindMacroEvents() {
  document.querySelectorAll("#seg-macro-window button").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const w = btn.dataset.val || "since2016";
      STATE.macro.window = w;
      renderMacroValuationOverview();
    });
  });
  document.querySelectorAll("#seg-macro-calc-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      STATE.macro.calcMode = btn.dataset.val === "raw" ? "raw" : "adaptive";
      renderMacroValuationOverview();
    });
  });
  document.querySelectorAll("#seg-macro-ind-view button").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.macro.indView = btn.dataset.val === "table" ? "table" : "heatmap";
      renderMacroValuationOverview();
    });
  });
  document.getElementById("seg-macro-ind-sort")?.addEventListener("change", (e) => {
    const val = e.target.value || "temp_asc";
    STATE.macro.indSort = val;
    const presetMap = {
      temp_asc: ["temp", "asc"],
      temp_desc: ["temp", "desc"],
      pb_pct_asc: ["pb_pct", "asc"],
      pe_pct_asc: ["pe_pct", "asc"],
      pr_asc: ["pr_star_med", "asc"],
      div_desc: ["div_med", "desc"]
    };
    if (presetMap[val]) {
      STATE.macro.tblSortKey = presetMap[val][0];
      STATE.macro.tblSortDir = presetMap[val][1];
    }
    renderMacroValuationOverview();
  });
  const descDefaultCols = new Set(["total_mcap", "div_med", "roe_med", "broken_net_pct"]);
  document.querySelectorAll("#macro-ind-table-wrap thead th.sortable").forEach(th => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (!col) return;
      if (STATE.macro.tblSortKey === col) {
        STATE.macro.tblSortDir = STATE.macro.tblSortDir === "asc" ? "desc" : "asc";
      } else {
        STATE.macro.tblSortKey = col;
        STATE.macro.tblSortDir = descDefaultCols.has(col) ? "desc" : "asc";
      }
      renderMacroValuationOverview();
    });
  });
  document.getElementById("seg-macro-sector")?.addEventListener("change", (e) => {
    STATE.macro.sectorScope = e.target.value || "all";
    renderMacroValuationOverview();
  });
  document.getElementById("btn-macro-refresh")?.addEventListener("click", () => {
    loadMacroValuationOverview(true);
  });
  document.getElementById("btn-macro-csv")?.addEventListener("click", () => {
    exportMacroIndustriesCsv();
  });
  document.getElementById("macro-kpi3-card")?.addEventListener("click", () => {
    _handlers.onJumpPrHitPool?.();
  });
  document.querySelectorAll("#seg-macro-csi300-mode button").forEach(btn => {
    btn.addEventListener("click", () => {
      setCsi300Mode(btn.dataset.val === "full" ? "full" : "compact");
    });
  });
}
