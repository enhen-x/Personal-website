import { esc, fmtInt, fmtNum, fmtPct, clsSign, clamp, downloadCsv } from "./utils.js";
import { STATE, CHARTS, destroyChart } from "./state.js";
import { quantFetch, showGlobalAlert, clearGlobalAlert } from "./api.js";
import { createChartShell, attachBarTooltip } from "./charts.js";

const PALETTE = [
  "#3730a3", "#0f766e", "#b45309", "#dc2626", "#2563eb",
  "#7c3aed", "#0284c7", "#059669", "#c2410c", "#475569",
  "#be185d", "#0d9488"
];

let _handlers = {
  onOpenStock: null,
  onDataLoaded: null
};

export function setHoldingsHandlers(handlers = {}) {
  _handlers = { ..._handlers, ...handlers };
}

function setSegActive(segId, attr, value) {
  const seg = document.getElementById(segId);
  if (!seg) return;
  seg.querySelectorAll("button").forEach(btn => {
    btn.classList.toggle("active", String(btn.dataset[attr]) === String(value));
  });
}

function fmtHoldRateSafe(row) {
  const rate = row?.hold_rate ?? row?.rate;
  if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) return { text: "--", cls: "flat" };
  const n = Number(rate);
  if (row?.cost_price != null && Number(row.cost_price) <= 0) return { text: "负成本", cls: "up" };
  if (Math.abs(n) > 500) return { text: "极值", cls: "flat" };
  return { text: fmtPct(n, 1, true), cls: clsSign(n) };
}

function fmtPctRatioSafe(pct) {
  const n = Number(pct || 0);
  if (n > 0 && n < 0.05) return "<0.1%";
  return `${n.toFixed(1)}%`;
}

function fmtLotsDetail(row) {
  const qty = row?.quantity;
  const lots = row?.lots;
  if (qty === null || qty === undefined || Number(qty) === 0) return "--";
  if (lots !== null && lots !== undefined) {
    const lotTxt = Math.abs(lots - Math.round(lots)) < 1e-4 ? fmtInt(lots) : fmtNum(lots, 2);
    return `<div>${esc(lotTxt)}手</div><div class="hl-cell-sub">${esc(fmtInt(qty))}股</div>`;
  }
  return `<div>${esc(fmtInt(qty))}股</div>`;
}

function opPillClass(op) {
  const s = String(op || "");
  if (s.includes("买")) return "hl-op-buy";
  if (s.includes("卖")) return "hl-op-sell";
  if (s.includes("息") || s.includes("红")) return "hl-op-div";
  if (s.includes("税")) return "hl-op-tax";
  return "hl-op-other";
}

function parseIsoCutoff(rangeKey, latestDateStr) {
  if (rangeKey === "all") return "";
  const daysMap = { "30d": 30, "90d": 90, "180d": 180, "1y": 365 };
  const days = daysMap[rangeKey];
  if (!days) return "";
  const base = /^\d{4}-\d{2}-\d{2}$/.test(String(latestDateStr || ""))
    ? new Date(`${latestDateStr}T00:00:00Z`)
    : new Date();
  const cut = new Date(base.getTime() - days * 86400000);
  return cut.toISOString().slice(0, 10);
}

function filterPnlSeries(rawSeries, windowKey) {
  const series = Array.isArray(rawSeries) ? rawSeries : [];
  if (series.length < 2) return series;
  const nMap = { "3m": 65, "6m": 130, "1y": 260 };
  const n = nMap[windowKey];
  if (!n || series.length <= n) return series;
  return series.slice(series.length - n);
}

let _silentLoadPromise = null;

export function ensureHoldingsLoadedSilently(onReady) {
  if (STATE.holdings.data) {
    onReady?.(STATE.holdings.data);
    return Promise.resolve(STATE.holdings.data);
  }
  if (_silentLoadPromise) {
    return _silentLoadPromise.then(d => {
      if (d) onReady?.(d);
      return d;
    });
  }
  _silentLoadPromise = quantFetch("/api/holdings")
    .then(data => {
      STATE.holdings.data = data;
      STATE.holdings.loaded = true;
      onReady?.(data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      _silentLoadPromise = null;
    });
  return _silentLoadPromise;
}

export async function loadHoldingsData(fresh = false) {
  if (STATE.holdings.loading && !fresh) return;
  STATE.holdings.loading = true;

  const statusEl = document.getElementById("hl-sync-badge");
  if (statusEl && !STATE.holdings.data) {
    statusEl.className = "status-pill pill-mid";
    statusEl.textContent = "加载中…";
  }

  try {
    const data = await quantFetch("/api/holdings", {}, fresh ? { fresh: true } : undefined);
    clearGlobalAlert();
    STATE.holdings.data = data;
    STATE.holdings.loaded = true;
    renderHoldingsAll();
    _handlers.onDataLoaded?.(data);
  } catch (err) {
    if (statusEl) {
      statusEl.className = "status-pill pill-hot";
      statusEl.textContent = "加载失败";
    }
    const errTxt = esc(err?.message || "服务暂不可用");
    const pnlBox = document.getElementById("chart-hl-pnl");
    if (pnlBox) pnlBox.innerHTML = `<div class="chart-empty">净值走势加载失败：${errTxt}</div>`;
    const expBox = document.getElementById("hl-exposure-wrap");
    if (expBox) expBox.innerHTML = `<div class="chart-empty">仓位分布加载失败：${errTxt}</div>`;
    const tbody = document.getElementById("hl-pos-tbody");
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="center flat" style="padding:24px;">持仓数据加载失败：${errTxt}</td></tr>`;
    const tradeTbody = document.getElementById("hl-trade-tbody");
    if (tradeTbody) tradeTbody.innerHTML = `<tr><td colspan="5" class="center flat" style="padding:22px;">交易记录加载失败：${errTxt}</td></tr>`;
    const clearedTbody = document.getElementById("hl-cleared-tbody");
    if (clearedTbody) clearedTbody.innerHTML = `<tr><td colspan="8" class="center flat" style="padding:22px;">清仓记录加载失败：${errTxt}</td></tr>`;
    showGlobalAlert(err);
  } finally {
    STATE.holdings.loading = false;
  }
}

export function renderHoldingsAll() {
  const data = STATE.holdings.data;
  if (!data) return;
  syncHoldingsControls();
  renderHoldingsMeta(data);
  renderHoldingsKpis(data);
  renderHoldingsPnlChart(data);
  renderHoldingsExposure(data);
  renderHoldingsTable(data);
  renderHoldingsSubPane(data);
}

function syncHoldingsControls() {
  setSegActive("seg-hl-pnl-win", "val", STATE.holdings.pnlWindow);
  setSegActive("seg-hl-pnl-bench", "val", STATE.holdings.pnlBench);
  setSegActive("seg-hl-exp-view", "val", STATE.holdings.expView);
  setSegActive("seg-hl-pos-mkt", "val", STATE.holdings.posMarket);
  setSegActive("seg-hl-subtab", "val", STATE.holdings.subTab);
  setSegActive("seg-hl-trade-range", "val", STATE.holdings.tradeRange);
  setSegActive("seg-hl-trade-op", "val", STATE.holdings.tradeOp);

  document.getElementById("hl-sub-trades")?.classList.toggle("hidden", STATE.holdings.subTab !== "trades");
  document.getElementById("hl-sub-cleared")?.classList.toggle("hidden", STATE.holdings.subTab !== "cleared");
}

function renderHoldingsMeta(data) {
  const meta = data.meta || {};
  const badge = document.getElementById("hl-sync-badge");
  const timeEl = document.getElementById("hl-sync-times");
  const warnEl = document.getElementById("hl-auth-warn");

  const expired = meta.auth_status === "expired";
  if (badge) {
    badge.className = `status-pill ${expired ? "pill-mid" : "pill-pass"}`;
    badge.textContent = expired ? "授权需续期" : "已自动同步";
  }
  if (timeEl) {
    const parts = [];
    if (meta.latest_broker_sync_time) parts.push(`持仓截至 ${meta.latest_broker_sync_time}`);
    if (meta.updated_at) parts.push(`后端拉取 ${meta.updated_at}`);
    parts.push("每交易日 20:30 自动更新");
    timeEl.textContent = parts.join(" · ");
  }
  if (warnEl) {
    if (expired) {
      warnEl.classList.remove("hidden");
      warnEl.textContent = `当前保留上次成功快照。授权状态已过期（${meta.last_error || "需在后端重新授权"}）。`;
    } else {
      warnEl.classList.add("hidden");
      warnEl.textContent = "";
    }
  }
}

function renderHoldingsKpis(data) {
  const s = data.summary || {};

  // 1. 总仓位（仅比例，无绝对金额）
  const posRatio = s.position_ratio != null ? Number(s.position_ratio) : null;
  const lev = s.leverage_ratio != null ? Number(s.leverage_ratio) : 1.0;
  const v1 = document.getElementById("hl-kpi1-val");
  const p1 = document.getElementById("hl-kpi1-pill");
  const b1 = document.getElementById("hl-kpi1-bar");
  const m1 = document.getElementById("hl-kpi1-meta");
  if (v1) v1.textContent = posRatio != null ? `${posRatio.toFixed(1)}%` : "--";
  if (p1) {
    p1.className = `status-pill ${lev > 1.01 ? "pill-mid" : "pill-pass"}`;
    p1.textContent = lev > 1.01 ? `杠杆 ${lev.toFixed(2)}x` : "无杠杆";
  }
  if (b1) b1.style.width = `${clamp(posRatio || 0, 0, 100)}%`;
  if (m1) {
    const cashTxt = s.cash_ratio_pct != null ? `${Number(s.cash_ratio_pct).toFixed(1)}%` : "--";
    const debtTxt = s.debt_ratio_pct != null ? `${Number(s.debt_ratio_pct).toFixed(1)}%` : "0.0%";
    m1.textContent = `现金占比 ${cashTxt}` + (Number(s.debt_ratio_pct) > 0 ? ` · 负债比 ${debtTxt}` : "");
  }

  // 2. 持仓集中度
  const top1Pct = s.top1_ratio_pct != null ? Number(s.top1_ratio_pct) : null;
  const top3Pct = s.top3_ratio_pct != null ? Number(s.top3_ratio_pct) : null;
  const v2 = document.getElementById("hl-kpi2-val");
  const p2 = document.getElementById("hl-kpi2-pill");
  const b2 = document.getElementById("hl-kpi2-bar");
  const m2 = document.getElementById("hl-kpi2-meta");
  if (v2) v2.textContent = top3Pct != null ? `${top3Pct.toFixed(1)}%` : "--";
  if (p2) {
    p2.className = "status-pill pill-mid";
    p2.textContent = top1Pct != null ? `重仓 ${top1Pct.toFixed(1)}%` : `${s.holdings_count || 0} 只`;
  }
  if (b2) b2.style.width = `${clamp(top3Pct || 0, 0, 100)}%`;
  if (m2) {
    const parts = [];
    if (s.top1_name) parts.push(`第一大 ${s.top1_name}`);
    if (s.holdings_count != null) parts.push(`共 ${s.holdings_count} 只`);
    if (s.avg_hold_days != null) parts.push(`均持 ${s.avg_hold_days} 天`);
    m2.textContent = parts.join(" · ") || "--";
  }

  // 3. 当日收益率
  const dayRet = s.latest_daily_ret_pct != null ? Number(s.latest_daily_ret_pct) : (s.today_profit_rate != null ? Number(s.today_profit_rate) : null);
  const v3 = document.getElementById("hl-kpi3-val");
  const p3 = document.getElementById("hl-kpi3-pill");
  const b3 = document.getElementById("hl-kpi3-bar");
  const m3 = document.getElementById("hl-kpi3-meta");
  if (v3) {
    v3.textContent = dayRet != null ? fmtPct(dayRet, 2, true) : "--";
    v3.className = `kpi-num ${clsSign(dayRet)}`;
  }
  if (p3) {
    p3.className = `status-pill ${dayRet > 0 ? "pill-hot" : (dayRet < 0 ? "pill-pass" : "pill-fail")}`;
    p3.textContent = `涨 ${s.win_today_count ?? 0} / 跌 ${s.lose_today_count ?? 0}`;
  }
  if (b3) {
    b3.style.width = `${clamp(Math.abs(dayRet || 0) * 20, 8, 100)}%`;
    b3.style.background = (dayRet || 0) >= 0 ? "var(--mkt-up)" : "var(--mkt-down)";
  }
  if (m3) {
    const hdTxt = s.today_profit_rate != null ? fmtPct(s.today_profit_rate, 2, true) : "--";
    m3.textContent = `现有持仓加权当日涨跌 ${hdTxt}`;
  }

  // 4. 区间收益率
  const pRet = s.period_return_rate != null ? Number(s.period_return_rate) : null;
  const v4 = document.getElementById("hl-kpi4-val");
  const p4 = document.getElementById("hl-kpi4-pill");
  const b4 = document.getElementById("hl-kpi4-bar");
  const m4 = document.getElementById("hl-kpi4-meta");
  if (v4) {
    v4.textContent = pRet != null ? fmtPct(pRet, 2, true) : "--";
    v4.className = `kpi-num ${clsSign(pRet)}`;
  }
  if (p4) {
    p4.className = `status-pill ${pRet > 0 ? "pill-hot" : (pRet < 0 ? "pill-pass" : "pill-fail")}`;
    p4.textContent = "近1年累计";
  }
  if (b4) {
    b4.style.width = `${clamp(Math.abs(pRet || 0) * 2.5, 8, 100)}%`;
    b4.style.background = (pRet || 0) >= 0 ? "var(--mkt-up)" : "var(--mkt-down)";
  }
  if (m4) {
    const ex = s.period_excess_hs300_pct != null ? fmtPct(s.period_excess_hs300_pct, 2, true) : "--";
    const hr = s.hold_return_pct != null ? fmtPct(s.hold_return_pct, 2, true) : "--";
    m4.textContent = `超额沪深300 ${ex} · 当前浮盈率 ${hr}`;
  }
}

function renderHoldingsPnlChart(data) {
  destroyChart("hlPnl");
  const box = document.getElementById("chart-hl-pnl");
  if (!box) return;

  const series = filterPnlSeries(data.pnl_trend || [], STATE.holdings.pnlWindow);
  if (series.length < 2 || typeof window.uPlot === "undefined") {
    box.innerHTML = `<div class="chart-empty">${series.length < 2 ? "暂无足够净值曲线数据" : "图表引擎加载中…"}</div>`;
    return;
  }

  const benchKey = STATE.holdings.pnlBench || "hs300";
  const benchNames = { hs300: "沪深300", sh_index: "上证指数", zz500: "中证500", chinext: "创业板指" };
  const benchLabel = benchNames[benchKey] || "沪深300";

  const baseNav = series.find(r => r.nav_index != null && r.nav_index > 0)?.nav_index ?? null;
  const baseBench = series.find(r => r[benchKey] != null && r[benchKey] > 0)?.[benchKey] ?? null;

  const labels = series.map(r => r.date);
  const xs = series.map((_, i) => i);
  const navRet = series.map(r => (baseNav && r.nav_index != null ? +((r.nav_index / baseNav - 1) * 100).toFixed(2) : null));
  const benchRet = series.map(r => (baseBench && r[benchKey] != null ? +((r[benchKey] / baseBench - 1) * 100).toFixed(2) : null));

  const lastNav = navRet.filter(v => v != null).slice(-1)[0];
  const lastBench = benchRet.filter(v => v != null).slice(-1)[0];
  const alpha = lastNav != null && lastBench != null ? lastNav - lastBench : null;

  const statsEl = document.getElementById("hl-pnl-stats");
  if (statsEl) {
    statsEl.innerHTML =
      `<span>组合 <strong class="mono ${clsSign(lastNav)}">${esc(fmtPct(lastNav, 2, true))}</strong></span>` +
      `<span>${esc(benchLabel)} <strong class="mono ${clsSign(lastBench)}">${esc(fmtPct(lastBench, 2, true))}</strong></span>` +
      `<span>超额 <strong class="mono ${clsSign(alpha)}">${esc(fmtPct(alpha, 2, true))}</strong></span>`;
  }

  const shell = createChartShell("chart-hl-pnl", [
    { label: "合并组合累计收益(%)", color: "#3730a3", thick: true },
    { label: `${benchLabel}累计收益(%)`, color: "#94a3b8", thick: false }
  ]);

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const axisCol = isDark ? "#94a3b8" : "#64748b";
  const gridCol = isDark ? "#1e293b" : "#f1f5f9";
  const portCol = isDark ? "#818cf8" : "#3730a3";
  const portFill = isDark ? "rgba(129, 140, 248, 0.14)" : "rgba(55, 48, 163, 0.08)";
  const benchCol = isDark ? "#64748b" : "#94a3b8";

  const u = new window.uPlot(
    {
      width: shell.width,
      height: shell.height,
      padding: [10, 28, 6, 4],
      legend: { show: false },
      scales: { x: { time: false } },
      axes: [
        {
          stroke: axisCol,
          space: 96,
          grid: { stroke: gridCol, width: 1 },
          font: "11px 'JetBrains Mono', monospace",
          values: (_u, vals) => {
            let prev = "";
            return vals.map(v => {
              const idx = Math.round(v);
              const dt = labels[idx];
              if (!dt) return "";
              const lbl = STATE.holdings.pnlWindow === "1y" ? dt.slice(2, 7) : dt.slice(5);
              if (lbl === prev) return "";
              prev = lbl;
              return lbl;
            });
          }
        },
        {
          stroke: axisCol,
          grid: { stroke: gridCol, width: 1 },
          size: 56,
          font: "11px 'JetBrains Mono', monospace",
          values: (_u, vals) => vals.map(v => (v == null ? "" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`))
        }
      ],
      series: [
        {},
        {
          label: "组合",
          stroke: portCol,
          width: 2.2,
          fill: portFill,
          points: { show: false }
        },
        {
          label: benchLabel,
          stroke: benchCol,
          width: 1.5,
          dash: [4, 4],
          points: { show: false }
        }
      ],
      hooks: {
        setCursor: [
          attachBarTooltip(shell.stage, shell.tooltip, labels, (idx) => {
            const pt = series[idx];
            const nr = navRet[idx];
            const br = benchRet[idx];
            const rows = [
              { name: "组合收益", color: portCol, val: nr != null ? fmtPct(nr, 2, true) : "--", valStyle: nr > 0 ? `color:${isDark ? "#f87171" : "#dc2626"};` : (nr < 0 ? `color:${isDark ? "#34d399" : "#059669"};` : "") },
              { name: benchLabel, color: benchCol, val: br != null ? fmtPct(br, 2, true) : "--" }
            ];
            if (pt?.daily_ret_pct != null) {
              rows.push({
                name: "当日涨跌",
                color: pt.daily_ret_pct >= 0 ? "#dc2626" : "#059669",
                val: fmtPct(pt.daily_ret_pct, 2, true)
              });
            }
            if (pt?.position_ratio != null) {
              rows.push({ name: "仓位", color: "#64748b", val: `${Number(pt.position_ratio).toFixed(1)}%` });
            }
            return { rows };
          })
        ]
      }
    },
    [xs, navRet, benchRet],
    shell.stage
  );

  CHARTS.hlPnl = { plot: u, containerId: "chart-hl-pnl" };
}

function donutArcPath(cx, cy, rOuter, rInner, startAng, endAng) {
  const fullCircle = endAng - startAng >= Math.PI * 2 - 1e-4;
  if (fullCircle) {
    endAng = startAng + Math.PI * 2 - 1e-4;
  }
  const large = endAng - startAng > Math.PI ? 1 : 0;
  const sx1 = cx + rOuter * Math.cos(startAng);
  const sy1 = cy + rOuter * Math.sin(startAng);
  const ex1 = cx + rOuter * Math.cos(endAng);
  const ey1 = cy + rOuter * Math.sin(endAng);
  const sx2 = cx + rInner * Math.cos(endAng);
  const sy2 = cy + rInner * Math.sin(endAng);
  const ex2 = cx + rInner * Math.cos(startAng);
  const ey2 = cy + rInner * Math.sin(startAng);
  return (
    `M ${sx1.toFixed(2)} ${sy1.toFixed(2)} ` +
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${ex1.toFixed(2)} ${ey1.toFixed(2)} ` +
    `L ${sx2.toFixed(2)} ${sy2.toFixed(2)} ` +
    `A ${rInner} ${rInner} 0 ${large} 0 ${ex2.toFixed(2)} ${ey2.toFixed(2)} Z`
  );
}

function renderHoldingsExposure(data) {
  const wrap = document.getElementById("hl-exposure-wrap");
  if (!wrap) return;

  const isStock = STATE.holdings.expView !== "industry";
  const items = isStock
    ? (data.holdings || []).map(x => ({
        name: x.stock_name || x.stock_code,
        sub: x.sw_l1_name || x.market,
        pct: Math.max(0, Number(x.position_ratio || 0)),
        rate: x.hold_rate != null ? Number(x.hold_rate) : null,
        cost_price: x.cost_price,
        code: x.has_dashboard ? x.thscode : "",
        clickable: Boolean(x.has_dashboard)
      }))
    : (data.industry_exposure || []).map(x => ({
        name: x.name,
        sub: `${x.count} 只`,
        pct: Math.max(0, Number(x.weight_of_mv_pct || 0)),
        rate: x.hold_rate_pct != null ? Number(x.hold_rate_pct) : null,
        cost_price: null,
        code: "",
        clickable: false
      }));

  const titleEl = document.getElementById("hl-exp-title");
  if (titleEl) {
    titleEl.textContent = isStock ? "个股仓位分布（占持仓市值比）" : "行业仓位分布（占持仓市值比）";
  }

  const totalPct = items.reduce((acc, it) => acc + it.pct, 0);
  if (!items.length || totalPct <= 0) {
    wrap.innerHTML = `<div class="chart-empty">暂无分布数据</div>`;
    return;
  }

  const cx = 120, cy = 120, rOuter = 104, rInner = 62;
  let angle = -Math.PI / 2;
  const slicesHtml = items.map((it, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const sweep = (it.pct / totalPct) * Math.PI * 2;
    const d = donutArcPath(cx, cy, rOuter, rInner, angle, angle + sweep);
    angle += sweep;
    return `<path class="hl-donut-slice" data-slice-idx="${idx}" d="${d}" fill="${color}" stroke="#ffffff" stroke-width="1.8" />`;
  }).join("");

  const legendHtml = items.map((it, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const rFmt = fmtHoldRateSafe(it);
    return `
      <div class="hl-donut-item${it.clickable ? " is-clickable" : ""}" data-slice-idx="${idx}" ${it.clickable ? `data-open-stock="${esc(it.code)}" title="点击打开 ${esc(it.code)} 个股看板"` : ""}>
        <span class="hl-exp-name">
          <span class="hl-exp-dot" style="background:${color};"></span>
          <strong>${esc(it.name)}</strong>
          <span class="hl-exp-sub">${esc(it.sub)}</span>
        </span>
        <span class="hl-exp-nums mono">
          <strong>${esc(fmtPctRatioSafe(it.pct))}</strong>
          <span class="${rFmt.cls}">${esc(rFmt.text)}</span>
        </span>
      </div>
    `;
  }).join("");

  const defaultCenterTop = isStock ? `${items.length} 只` : `${items.length} 行业`;
  const defaultCenterSub = isStock ? "持仓权重" : "行业分布";

  wrap.innerHTML = `
    <div class="hl-donut-layout">
      <div class="hl-donut-stage">
        <svg class="hl-donut-svg" viewBox="0 0 240 240" role="img" aria-label="${isStock ? "个股仓位分布饼图" : "行业仓位分布饼图"}">
          ${slicesHtml}
        </svg>
        <div class="hl-donut-center" id="hl-donut-center">
          <div class="hl-donut-center-val mono">${esc(defaultCenterTop)}</div>
          <div class="hl-donut-center-lbl">${esc(defaultCenterSub)}</div>
        </div>
      </div>
      <div class="hl-donut-legend">${legendHtml}</div>
    </div>
  `;

  const centerEl = wrap.querySelector("#hl-donut-center");
  const setHover = (idx) => {
    wrap.querySelectorAll(".hl-donut-slice").forEach(el => {
      const i = Number(el.dataset.sliceIdx);
      el.classList.toggle("is-active", idx !== null && i === idx);
      el.classList.toggle("is-dim", idx !== null && i !== idx);
    });
    wrap.querySelectorAll(".hl-donut-item").forEach(el => {
      const i = Number(el.dataset.sliceIdx);
      el.classList.toggle("is-active", idx !== null && i === idx);
    });
    if (!centerEl) return;
    if (idx === null || !items[idx]) {
      centerEl.innerHTML = `<div class="hl-donut-center-val mono">${esc(defaultCenterTop)}</div><div class="hl-donut-center-lbl">${esc(defaultCenterSub)}</div>`;
    } else {
      const it = items[idx];
      const rFmt = fmtHoldRateSafe(it);
      centerEl.innerHTML =
        `<div class="hl-donut-center-val mono">${esc(fmtPctRatioSafe(it.pct))}</div>` +
        `<div class="hl-donut-center-lbl">${esc(it.name)}</div>` +
        (rFmt.text !== "--" ? `<div class="hl-donut-center-rate mono ${rFmt.cls}">${esc(rFmt.text)}</div>` : "");
    }
  };

  wrap.querySelectorAll("[data-slice-idx]").forEach(el => {
    const idx = Number(el.dataset.sliceIdx);
    el.addEventListener("mouseenter", () => setHover(idx));
    el.addEventListener("mouseleave", () => setHover(null));
  });
  wrap.querySelectorAll("[data-open-stock]").forEach(el => {
    el.addEventListener("click", () => {
      const code = el.dataset.openStock;
      if (code) _handlers.onOpenStock?.(code);
    });
  });
  wrap.querySelectorAll(".hl-donut-slice").forEach(el => {
    const idx = Number(el.dataset.sliceIdx);
    const it = items[idx];
    if (it?.clickable) {
      el.style.cursor = "pointer";
      el.addEventListener("click", () => _handlers.onOpenStock?.(it.code));
    }
  });
}

function getFilteredHoldings(data) {
  const q = (STATE.holdings.posQuery || "").trim().toLowerCase();
  const mkt = STATE.holdings.posMarket || "all";
  const rows = (data.holdings || []).filter(r => {
    if (mkt !== "all" && r.market !== mkt) return false;
    if (q) {
      const hay = `${r.stock_code} ${r.thscode} ${r.stock_name} ${r.sw_l1_name} ${r.sw_l2_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sb = STATE.holdings.posSortBy || "position_ratio";
  const dir = STATE.holdings.posSortDir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const va = a[sb];
    const vb = b[sb];
    if (typeof va === "string" || typeof vb === "string") {
      return String(va || "").localeCompare(String(vb || ""), "zh-Hans-CN") * dir;
    }
    const na = va == null ? -Infinity : Number(va);
    const nb = vb == null ? -Infinity : Number(vb);
    return (na - nb) * dir;
  });
  return rows;
}

function renderHoldingsTable(data) {
  const tbody = document.getElementById("hl-pos-tbody");
  const countEl = document.getElementById("hl-pos-count");
  if (!tbody) return;

  const rows = getFilteredHoldings(data);
  if (countEl) countEl.textContent = `显示 ${rows.length} / ${(data.holdings || []).length} 只持仓`;

  document.querySelectorAll("#hl-pos-table th[data-sort]").forEach(th => {
    th.classList.remove("sort-asc", "sort-desc");
    if (th.dataset.sort === STATE.holdings.posSortBy) {
      th.classList.add(STATE.holdings.posSortDir === "asc" ? "sort-asc" : "sort-desc");
    }
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="center flat" style="padding:22px;">无匹配持仓记录</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const nameHtml = r.has_dashboard
      ? `<button type="button" class="hl-stock-link" data-open-stock="${esc(r.thscode)}"><strong>${esc(r.stock_name || r.stock_code)}</strong><span class="hl-cell-sub mono">${esc(r.thscode)}</span></button>`
      : `<div><strong>${esc(r.stock_name || r.stock_code)}</strong><div class="hl-cell-sub mono">${esc(r.thscode)}</div></div>`;
    const priceTxt = r.current_price != null ? fmtNum(r.current_price, 2) : "--";
    const costTxt = r.cost_price != null ? fmtNum(r.cost_price, 3) : "--";
    const posPct = r.position_ratio != null ? `${Number(r.position_ratio).toFixed(2)}%` : "--";
    const dayCls = clsSign(r.day_rate);
    const hFmt = fmtHoldRateSafe(r);
    const holdCls = hFmt.cls;
    const holdTxt = r.cost_price != null && Number(r.cost_price) <= 0 ? "负成本" : (r.hold_rate != null && Math.abs(Number(r.hold_rate)) <= 500 ? fmtPct(r.hold_rate, 2, true) : hFmt.text);
    const m1 = r.m1_rate != null ? `<span class="${clsSign(r.m1_rate)}">${esc(fmtPct(r.m1_rate, 1, true))}</span>` : "--";
    const m3 = r.m3_rate != null ? `<span class="${clsSign(r.m3_rate)}">${esc(fmtPct(r.m3_rate, 1, true))}</span>` : "--";
    const m12 = r.m12_rate != null ? `<span class="${clsSign(r.m12_rate)}">${esc(fmtPct(r.m12_rate, 1, true))}</span>` : "--";

    return `
      <tr>
        <td>${nameHtml}</td>
        <td><span class="hl-ind-pill">${esc(r.sw_l1_name || "--")}</span></td>
        <td class="right mono"><strong>${esc(posPct)}</strong></td>
        <td class="right mono"><div>${esc(priceTxt)}</div><div class="hl-cell-sub">${esc(costTxt)}</div></td>
        <td class="right mono ${dayCls}">${r.day_rate != null ? esc(fmtPct(r.day_rate, 2, true)) : "--"}</td>
        <td class="right mono ${holdCls}">${esc(holdTxt)}</td>
        <td class="right mono hl-perf-stack">${m1} / ${m3} / ${m12}</td>
        <td class="right mono">${r.hold_days != null ? `${fmtInt(r.hold_days)}天` : "--"}</td>
        <td class="center">${r.has_dashboard ? `<button type="button" class="btn btn-sm" data-open-stock="${esc(r.thscode)}">看板</button>` : `<span class="flat" style="font-size:11px;">${esc(r.market === "HK" ? "港股" : "其他")}</span>`}</td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("[data-open-stock]").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.openStock;
      if (code) _handlers.onOpenStock?.(code);
    });
  });
}

function getFilteredTrades(data) {
  const all = data.trades || [];
  const latestDate = data.meta?.trade_end_date || all[0]?.date || "";
  const cutoff = parseIsoCutoff(STATE.holdings.tradeRange, latestDate);
  const op = STATE.holdings.tradeOp || "all";
  const q = (STATE.holdings.tradeQuery || "").trim().toLowerCase();

  return all.filter(r => {
    if (cutoff && r.date && r.date < cutoff) return false;
    if (op !== "all" && r.op_name !== op) return false;
    if (q) {
      const hay = `${r.stock_code} ${r.thscode} ${r.stock_name} ${r.op_name} ${r.sw_l1_name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderHoldingsSubPane(data) {
  if (STATE.holdings.subTab === "cleared") renderClearedTable(data);
  else renderTradesTable(data);
}

function renderTradesTable(data) {
  const tbody = document.getElementById("hl-trade-tbody");
  const statsEl = document.getElementById("hl-trade-stats");
  const moreBtn = document.getElementById("btn-hl-trade-more");
  if (!tbody) return;

  const filtered = getFilteredTrades(data);
  let buyCnt = 0, sellCnt = 0, divCnt = 0, taxCnt = 0;
  for (const r of filtered) {
    if (r.op_name === "买入") buyCnt++;
    else if (r.op_name === "卖出") sellCnt++;
    else if (r.op_name === "派息") divCnt++;
    else if (r.op_name === "缴税") taxCnt++;
  }

  if (statsEl) {
    statsEl.innerHTML =
      `<span>共 <strong class="mono">${fmtInt(filtered.length)}</strong> 笔</span>` +
      `<span>买入 <strong class="mono up">${buyCnt}笔</strong></span>` +
      `<span>卖出 <strong class="mono down">${sellCnt}笔</strong></span>` +
      `<span>派息 <strong class="mono">${divCnt}笔</strong></span>` +
      `<span>缴税 <strong class="mono">${taxCnt}笔</strong></span>`;
  }

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="center flat" style="padding:22px;">当前筛选下暂无交易记录</td></tr>`;
    moreBtn?.classList.add("hidden");
    return;
  }

  const limit = STATE.holdings.tradeLimit || 100;
  const shown = filtered.slice(0, limit);
  tbody.innerHTML = shown.map(r => {
    const nameHtml = r.has_dashboard
      ? `<button type="button" class="hl-stock-link" data-open-stock="${esc(r.thscode)}"><strong>${esc(r.stock_name || r.stock_code)}</strong><span class="hl-cell-sub mono">${esc(r.thscode)}</span></button>`
      : `<div><strong>${esc(r.stock_name || r.stock_code)}</strong><div class="hl-cell-sub mono">${esc(r.thscode || r.stock_code)}</div></div>`;
    const priceTxt = r.price != null && Number(r.price) > 0 ? fmtNum(r.price, 3) : "--";

    return `
      <tr>
        <td class="mono">${esc(r.date || "--")}</td>
        <td class="center"><span class="hl-op-pill ${opPillClass(r.op_name)}">${esc(r.op_name || "--")}</span></td>
        <td>${nameHtml}</td>
        <td class="right mono">${esc(priceTxt)}</td>
        <td class="right mono">${fmtLotsDetail(r)}</td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("[data-open-stock]").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.openStock;
      if (code) _handlers.onOpenStock?.(code);
    });
  });

  if (moreBtn) {
    if (filtered.length > limit) {
      moreBtn.classList.remove("hidden");
      moreBtn.textContent = `展开全部（还有 ${filtered.length - limit} 笔）`;
    } else {
      moreBtn.classList.add("hidden");
    }
  }
}

function renderClearedTable(data) {
  const tbody = document.getElementById("hl-cleared-tbody");
  const statsEl = document.getElementById("hl-cleared-stats");
  if (!tbody) return;

  const list = data.cleared_positions || [];
  let winCnt = 0;
  const rates = [];
  for (const r of list) {
    if (r.total_profit_rate != null) {
      const rt = Number(r.total_profit_rate);
      rates.push(rt);
      if (rt > 0) winCnt++;
    }
  }
  if (statsEl) {
    const winRate = list.length ? (winCnt / list.length) * 100 : 0;
    const avgRate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
    statsEl.innerHTML =
      `<span>近1年已清仓 <strong class="mono">${list.length}</strong> 只</span>` +
      `<span>胜率 <strong class="mono">${winRate.toFixed(1)}%</strong> (${winCnt}/${list.length})</span>` +
      `<span>平均收益率 <strong class="mono ${clsSign(avgRate)}">${avgRate != null ? esc(fmtPct(avgRate, 2, true)) : "--"}</strong></span>`;
  }

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="center flat" style="padding:22px;">近 1 年暂无已清仓记录</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(r => {
    const nameHtml = r.has_dashboard
      ? `<button type="button" class="hl-stock-link" data-open-stock="${esc(r.thscode)}"><strong>${esc(r.stock_name || r.stock_code)}</strong><span class="hl-cell-sub mono">${esc(r.thscode)}</span></button>`
      : `<div><strong>${esc(r.stock_name || r.stock_code)}</strong><div class="hl-cell-sub mono">${esc(r.thscode || r.stock_code)}</div></div>`;
    const rCls = clsSign(r.total_profit_rate);
    const outCls = clsSign(r.outperform);
    return `
      <tr>
        <td>${nameHtml}</td>
        <td class="mono">${esc(r.open_date || "--")}</td>
        <td class="mono">${esc(r.close_date || "--")}</td>
        <td class="right mono">${r.hold_days != null ? `${fmtInt(r.hold_days)}天` : "--"}</td>
        <td class="right mono">${r.avg_buy_price != null ? esc(fmtNum(r.avg_buy_price, 3)) : "--"}</td>
        <td class="right mono">${r.avg_sell_price != null ? esc(fmtNum(r.avg_sell_price, 3)) : "--"}</td>
        <td class="right mono ${rCls}">${r.total_profit_rate != null ? esc(fmtPct(r.total_profit_rate, 2, true)) : "--"}</td>
        <td class="right mono ${outCls}">${r.outperform != null ? esc(fmtPct(r.outperform, 2, true)) : "--"}</td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("[data-open-stock]").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.openStock;
      if (code) _handlers.onOpenStock?.(code);
    });
  });
}

function bindSeg(segId, attr, onPick) {
  const seg = document.getElementById(segId);
  if (!seg) return;
  seg.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = btn.dataset[attr];
      setSegActive(segId, attr, val);
      onPick(val);
    });
  });
}

export function bindHoldingsEvents() {
  document.getElementById("btn-hl-refresh")?.addEventListener("click", () => loadHoldingsData(true));

  bindSeg("seg-hl-pnl-win", "val", (v) => {
    STATE.holdings.pnlWindow = v;
    if (STATE.holdings.data) renderHoldingsPnlChart(STATE.holdings.data);
  });
  bindSeg("seg-hl-pnl-bench", "val", (v) => {
    STATE.holdings.pnlBench = v;
    if (STATE.holdings.data) renderHoldingsPnlChart(STATE.holdings.data);
  });
  bindSeg("seg-hl-exp-view", "val", (v) => {
    STATE.holdings.expView = v;
    if (STATE.holdings.data) renderHoldingsExposure(STATE.holdings.data);
  });
  bindSeg("seg-hl-pos-mkt", "val", (v) => {
    STATE.holdings.posMarket = v;
    if (STATE.holdings.data) renderHoldingsTable(STATE.holdings.data);
  });
  bindSeg("seg-hl-subtab", "val", (v) => {
    STATE.holdings.subTab = v;
    syncHoldingsControls();
    if (STATE.holdings.data) renderHoldingsSubPane(STATE.holdings.data);
  });
  bindSeg("seg-hl-trade-range", "val", (v) => {
    STATE.holdings.tradeRange = v;
    STATE.holdings.tradeLimit = 100;
    if (STATE.holdings.data) renderTradesTable(STATE.holdings.data);
  });
  bindSeg("seg-hl-trade-op", "val", (v) => {
    STATE.holdings.tradeOp = v;
    STATE.holdings.tradeLimit = 100;
    if (STATE.holdings.data) renderTradesTable(STATE.holdings.data);
  });

  document.getElementById("hl-pos-search")?.addEventListener("input", (e) => {
    STATE.holdings.posQuery = e.target.value || "";
    if (STATE.holdings.data) renderHoldingsTable(STATE.holdings.data);
  });
  document.getElementById("hl-trade-search")?.addEventListener("input", (e) => {
    STATE.holdings.tradeQuery = e.target.value || "";
    STATE.holdings.tradeLimit = 100;
    if (STATE.holdings.data) renderTradesTable(STATE.holdings.data);
  });

  document.getElementById("btn-hl-trade-more")?.addEventListener("click", () => {
    STATE.holdings.tradeLimit = 5000;
    if (STATE.holdings.data) renderTradesTable(STATE.holdings.data);
  });

  document.querySelectorAll("#hl-pos-table th[data-sort]").forEach(th => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (STATE.holdings.posSortBy === col) {
        STATE.holdings.posSortDir = STATE.holdings.posSortDir === "desc" ? "asc" : "desc";
      } else {
        STATE.holdings.posSortBy = col;
        STATE.holdings.posSortDir = col === "stock_name" || col === "sw_l1_name" ? "asc" : "desc";
      }
      if (STATE.holdings.data) renderHoldingsTable(STATE.holdings.data);
    });
  });

  document.getElementById("btn-hl-export-pos")?.addEventListener("click", () => {
    if (!STATE.holdings.data) return;
    const rows = getFilteredHoldings(STATE.holdings.data).map(r => [
      r.thscode, r.stock_name, r.sw_l1_name, r.position_ratio ?? "",
      r.current_price ?? "", r.cost_price ?? "", r.day_rate ?? "",
      r.hold_rate ?? "", r.m1_rate ?? "", r.m3_rate ?? "",
      r.m12_rate ?? "", r.hold_days ?? ""
    ]);
    downloadCsv(
      `holdings_${STATE.holdings.data.meta?.trade_end_date || "latest"}.csv`,
      ["代码", "名称", "行业", "仓位%", "现价", "成本价", "当日%", "持仓收益率%", "近1月%", "近3月%", "近12月%", "持股天数"],
      rows
    );
  });

  document.getElementById("btn-hl-export-trades")?.addEventListener("click", () => {
    if (!STATE.holdings.data) return;
    const rows = getFilteredTrades(STATE.holdings.data).map(r => [
      r.date, r.op_name, r.thscode, r.stock_name, r.sw_l1_name,
      r.price ?? "", r.lots ?? "", r.quantity ?? ""
    ]);
    downloadCsv(
      `trades_${STATE.holdings.data.meta?.trade_end_date || "latest"}.csv`,
      ["日期", "操作", "代码", "名称", "行业", "成交价", "手数", "股数"],
      rows
    );
  });
}

export function resizeHoldingsCharts() {
  if (STATE.activeTab !== "holdings" || !STATE.holdings.data) return;
  renderHoldingsPnlChart(STATE.holdings.data);
}
