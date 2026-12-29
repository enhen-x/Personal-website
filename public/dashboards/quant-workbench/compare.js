import { esc, fmtNum, fmtPct, fmtMoneyShort, clsSign, median, clamp } from "./utils.js";
import { STATE, saveWatchlist, saveCompareList } from "./state.js";
import { quantFetch, fetchFinancialsChecked, fetchSharesSafe, fetchStockBundle, fetchStockBundlesBatch, unpackBundleKline } from "./api.js";
import { evaluateStockValuation, computePeerMetrics } from "./valuation-engine.js";

let compareHandlers = {
  onOpenStock: null
};

export function setCompareHandlers(handlers = {}) {
  compareHandlers = { ...compareHandlers, ...handlers };
}

export function syncStockWatchButton() {
  const btn = document.getElementById("btn-stk-watch");
  if (!btn) return;
  const code = (STATE.stock.code || "").trim().toUpperCase();
  const inWl = STATE.watchlist.some(it => it.code === code);
  btn.classList.toggle("active", inWl);
  btn.textContent = inWl ? "★ 已在自选" : "☆ 加入自选";
}

export function getSortedDashboardHoldings() {
  const list = Array.isArray(STATE.holdings?.data?.holdings) ? STATE.holdings.data.holdings : [];
  return list
    .filter(r => r && r.has_dashboard !== false && r.thscode)
    .slice()
    .sort((a, b) => (Number(b.position_ratio) || 0) - (Number(a.position_ratio) || 0));
}

export function renderWatchlistBar(opts = {}) {
  const bar = document.getElementById("stk-watchlist-bar");
  if (!bar) return;
  const curCode = (STATE.stock.code || "").trim().toUpperCase();
  const holdings = getSortedDashboardHoldings();

  if (!STATE.holdings?.data && !STATE.holdings?.loaded && !opts.failed) {
    bar.innerHTML = `<span class="ctrl-label">我的持仓:</span><span class="flat" style="font-size:11.5px;">载入持仓中…</span>`;
    return;
  }
  if (!holdings.length) {
    bar.innerHTML = `<span class="ctrl-label">我的持仓:</span><span class="flat" style="font-size:11.5px;">${opts.failed ? "持仓数据暂不可用" : "暂无可展示持仓"}</span>`;
    return;
  }

  bar.innerHTML = `<span class="ctrl-label">我的持仓 (${holdings.length}):</span>` + holdings.map(r => {
    const code = String(r.thscode).trim().toUpperCase();
    const active = code === curCode ? " active" : "";
    const name = r.stock_name || r.stock_code || code;
    const pctVal = r.position_ratio != null && Number.isFinite(Number(r.position_ratio))
      ? `${Number(r.position_ratio).toFixed(1)}%`
      : "";
    const title = `${code} ${name}${pctVal ? ` · 仓位 ${pctVal}` : ""}`;
    return `<span class="watch-pill hl-hold-pill${active}" data-hold-code="${esc(code)}" title="${esc(title)}">${esc(name)}${pctVal ? `<span class="hl-hold-pct">${esc(pctVal)}</span>` : ""}</span>`;
  }).join("");

  bar.querySelectorAll(".watch-pill[data-hold-code]").forEach(pill => {
    pill.addEventListener("click", () => {
      const c = pill.dataset.holdCode;
      if (c) compareHandlers.onOpenStock?.(c, true);
    });
  });
}

export function toggleCurrentStockWatchlist() {
  const code = (STATE.stock.code || "").trim().toUpperCase();
  if (!code) return;
  const idx = STATE.watchlist.findIndex(it => it.code === code);
  if (idx >= 0) {
    STATE.watchlist.splice(idx, 1);
  } else {
    const sym = STATE.stock.valSnap?.symSnap || STATE.stock.finData?.symbol || STATE.stock.klineData?.symbol;
    const name = sym?.name || STATE.compare.names[code] || "";
    STATE.watchlist.unshift({ code, name });
    if (STATE.watchlist.length > 20) STATE.watchlist = STATE.watchlist.slice(0, 20);
  }
  saveWatchlist();
  syncStockWatchButton();
  renderWatchlistBar();
}

let peerReqSeq = 0;

function swLevelLabel(lv) {
  if (lv === "l3") return "申万三级";
  if (lv === "l1") return "申万一级";
  return "申万二级";
}

export function syncPeerPanelControls() {
  const cmp = STATE.compare;
  const isIndustryMode = cmp.peerMode === "industry";
  const lv = cmp.peerLevel || "l2";
  let sb = cmp.peerSortBy || "total_market_cap";
  if (isIndustryMode && sb === "mkt_cap_proximity") {
    sb = "total_market_cap";
    cmp.peerSortBy = sb;
  }
  const levelSeg = document.getElementById("seg-cmp-peer-level");
  if (levelSeg) {
    levelSeg.classList.toggle("hidden", isIndustryMode);
    levelSeg.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.val === lv));
  }
  document.querySelectorAll("#seg-cmp-peer-sort button").forEach(b => {
    const hideProx = isIndustryMode && b.dataset.val === "mkt_cap_proximity";
    b.classList.toggle("hidden", hideProx);
    b.classList.toggle("active", b.dataset.val === sb);
  });
  const toggleBtn = document.getElementById("btn-cmp-peers-toggle");
  if (toggleBtn) {
    toggleBtn.textContent = cmp.peerOpen ? "收起" : "展开";
    toggleBtn.setAttribute("aria-expanded", String(Boolean(cmp.peerOpen)));
  }
  const listEl = document.getElementById("cmp-peers-list");
  if (listEl) {
    listEl.classList.toggle("hidden", !cmp.peerOpen);
  }
}

export function renderIndustryDropdowns() {
  const sel1 = document.getElementById("cmp-ind-l1");
  const sel2 = document.getElementById("cmp-ind-l2");
  const sel3 = document.getElementById("cmp-ind-l3");
  const repBtn = document.getElementById("btn-cmp-ind-replace");
  if (!sel1 || !sel2 || !sel3) return;

  const cmp = STATE.compare;
  const catalog = cmp.indCatalog;
  const l1List = Array.isArray(catalog?.l1) ? catalog.l1 : [];

  sel1.innerHTML = `<option value="">${cmp.indCatalogLoading && !l1List.length ? "加载申万行业目录…" : "选择申万一级行业…"}</option>` +
    l1List.map(g => `<option value="${esc(g.code)}">${esc(g.name)} (${g.count})</option>`).join("");
  sel1.value = l1List.some(g => g.code === cmp.indL1) ? cmp.indL1 : "";

  const curL1 = l1List.find(g => g.code === sel1.value) || null;
  const l2List = curL1?.l2 || [];
  sel2.disabled = !curL1 || !l2List.length;
  sel2.innerHTML = `<option value="">${curL1 ? `全部二级 (${curL1.count})` : "全部二级行业"}</option>` +
    l2List.map(g => `<option value="${esc(g.code)}">${esc(g.name)} (${g.count})</option>`).join("");
  sel2.value = l2List.some(g => g.code === cmp.indL2) ? cmp.indL2 : "";

  const curL2 = l2List.find(g => g.code === sel2.value) || null;
  const l3List = curL2?.l3 || [];
  sel3.disabled = !curL2 || !l3List.length;
  sel3.innerHTML = `<option value="">${curL2 ? `全部三级 (${curL2.count})` : "全部三级行业"}</option>` +
    l3List.map(g => `<option value="${esc(g.code)}">${esc(g.name)} (${g.count})</option>`).join("");
  sel3.value = l3List.some(g => g.code === cmp.indL3) ? cmp.indL3 : "";

  if (repBtn) {
    const activeItems = getActivePeerItems();
    const canReplace = Boolean(sel1.value && !cmp.peerLoading && (cmp.peerMode === "industry" ? activeItems.length > 0 : true));
    repBtn.disabled = !canReplace;
  }
}

export async function loadIndustryCatalog(forceFresh = false) {
  const cmp = STATE.compare;
  if (!forceFresh && cmp.indCatalog?.l1?.length) {
    renderIndustryDropdowns();
    return cmp.indCatalog;
  }
  if (cmp.indCatalogLoading && !forceFresh) return null;
  cmp.indCatalogLoading = true;
  renderIndustryDropdowns();
  try {
    const data = await quantFetch("/api/industries/catalog", {}, forceFresh ? { fresh: true } : undefined);
    cmp.indCatalog = data;
    return data;
  } catch (err) {
    console.warn("[compare] loadIndustryCatalog failed:", err?.message);
    return null;
  } finally {
    cmp.indCatalogLoading = false;
    renderIndustryDropdowns();
  }
}

function getActiveIndustrySelection() {
  const cmp = STATE.compare;
  if (cmp.indL3) return { level: "l3", code: cmp.indL3 };
  if (cmp.indL2) return { level: "l2", code: cmp.indL2 };
  if (cmp.indL1) return { level: "l1", code: cmp.indL1 };
  return null;
}

function getActivePeerItems() {
  const cmp = STATE.compare;
  if (cmp.peerMode === "industry") {
    const sel = getActiveIndustrySelection();
    if (!sel) return [];
    return cmp.peerData?.level === sel.level && cmp.peerData?.industry_code === sel.code && Array.isArray(cmp.peerData?.items)
      ? cmp.peerData.items
      : [];
  }
  const anchorCode = (cmp.peerAnchorCode || "").trim().toUpperCase();
  const data = cmp.peerData?.target?.thscode === anchorCode ? cmp.peerData : null;
  return Array.isArray(data?.items) ? data.items : [];
}

export async function loadIndustryMembersBySelection(opts = {}) {
  const { open = true, forceFresh = false } = opts;
  const cmp = STATE.compare;
  const sel = getActiveIndustrySelection();
  cmp.peerMode = "industry";
  cmp.peerAnchorCode = "";
  if (!sel) {
    peerReqSeq++;
    cmp.peerData = null;
    cmp.peerError = "";
    cmp.peerLoading = false;
    renderIndustryDropdowns();
    renderCompareBasketTags();
    renderIndustryPeersPanel();
    renderCompareIndustryOverview();
    return null;
  }
  loadAndRenderCompareIndustryOverview(false);

  if (open) cmp.peerOpen = true;
  if (cmp.peerSortBy === "mkt_cap_proximity") {
    cmp.peerSortBy = "total_market_cap";
  }
  const sortBy = cmp.peerSortBy || "total_market_cap";
  const cacheKey = `${sel.level}|${sel.code}|${sortBy}`;
  renderIndustryDropdowns();
  renderCompareBasketTags();

  if (!forceFresh && cmp.indMembersCache[cacheKey]) {
    cmp.peerData = cmp.indMembersCache[cacheKey];
    cmp.peerError = "";
    cmp.peerLoading = false;
    renderIndustryDropdowns();
    renderIndustryPeersPanel();
    return cmp.peerData;
  }

  const seq = ++peerReqSeq;
  cmp.peerLoading = true;
  cmp.peerError = "";
  renderIndustryDropdowns();
  renderIndustryPeersPanel();

  try {
    const data = await quantFetch(
      "/api/industries/members",
      { level: sel.level, code: sel.code, sort_by: sortBy, limit: 20 },
      forceFresh ? { fresh: true } : undefined
    );
    if (seq !== peerReqSeq) return null;
    cmp.peerLoading = false;
    cmp.peerError = "";
    cmp.peerData = data;
    cmp.indMembersCache[cacheKey] = data;
    if (Array.isArray(data?.items)) {
      for (const it of data.items) {
        if (it?.thscode && it?.name) {
          cmp.names[String(it.thscode).toUpperCase()] = it.name;
        }
      }
    }
    renderIndustryDropdowns();
    renderIndustryPeersPanel();
    return data;
  } catch (err) {
    if (seq !== peerReqSeq) return null;
    if ((err?.status === 404 || err?.status === 422 || err?.status === 400) && sel?.code) {
      try {
        const scrRes = await quantFetch(
          "/api/screener",
          {
            [`sw_${sel.level}`]: sel.code,
            sort_by: sortBy,
            sort_dir: "desc",
            limit: 20
          },
          forceFresh ? { fresh: true } : undefined
        );
        if (seq !== peerReqSeq) return null;
        const scrItems = Array.isArray(scrRes?.items) ? scrRes.items : [];
        const sample = scrItems[0] || {};
        const pathParts = [sample.sw_l1_name];
        if ((sel.level === "l2" || sel.level === "l3") && sample.sw_l2_name) pathParts.push(sample.sw_l2_name);
        if (sel.level === "l3" && sample.sw_l3_name) pathParts.push(sample.sw_l3_name);
        const reshaped = {
          level: sel.level,
          industry_code: sel.code,
          industry_name: sample[`sw_${sel.level}_name`] || sel.code,
          path: pathParts.filter(Boolean),
          total_in_industry: Number(scrRes?.total || scrItems.length),
          items: scrItems
        };
        cmp.peerLoading = false;
        cmp.peerError = "";
        cmp.peerData = reshaped;
        cmp.indMembersCache[cacheKey] = reshaped;
        for (const it of scrItems) {
          if (it?.thscode && it?.name) cmp.names[String(it.thscode).toUpperCase()] = it.name;
        }
        renderIndustryDropdowns();
        renderIndustryPeersPanel();
        return reshaped;
      } catch {
        // fall through to original error display
      }
    }
    cmp.peerLoading = false;
    cmp.peerError = err?.message || "请求失败";
    cmp.peerData = null;
    renderIndustryDropdowns();
    renderIndustryPeersPanel();
    return null;
  }
}

export async function replaceBasketWithIndustryTop(maxAdd = 5) {
  const cmp = STATE.compare;
  const sel = getActiveIndustrySelection();
  if (!sel) return 0;
  let items = getActivePeerItems();
  if (!items.length || cmp.peerMode !== "industry") {
    const data = await loadIndustryMembersBySelection({ open: true });
    items = Array.isArray(data?.items) ? data.items : [];
  }
  if (!items.length) return 0;

  const nextCodes = [];
  for (const it of items) {
    if (nextCodes.length >= Math.min(maxAdd, 10)) break;
    const c = String(it?.thscode || "").trim().toUpperCase();
    if (!/^\d{6}\.(SH|SZ|BJ)$/.test(c) || nextCodes.includes(c)) continue;
    if (it.name) cmp.names[c] = it.name;
    nextCodes.push(c);
  }
  if (!nextCodes.length) return 0;

  cmp.codes = nextCodes;
  cmp.errors = {};
  cmp.dirty = true;
  saveCompareList();
  renderCompareBasketTags();
  renderIndustryPeersPanel();
  if (STATE.activeTab === "compare") {
    await loadComparePeers(false);
  }
  return nextCodes.length;
}

export async function openCompareForIndustry(swL1Code, opts = {}) {
  const { maxAdd = 5, scrollToScatter = true } = opts;
  const code = String(swL1Code || "").trim();
  if (!code) return 0;

  const cmp = STATE.compare;
  // 1. Immediately clear existing basket & stale scatter/table
  cmpLoadSeq++;
  cmp.peerMode = "industry";
  cmp.indL1 = code;
  cmp.indL2 = "";
  cmp.indL3 = "";
  cmp.indOvWin = "";
  cmp.indOvMode = "";
  cmp.peerAnchorCode = "";
  cmp.peerSortBy = "total_market_cap";
  cmp.peerOpen = true;
  cmp.codes = [];
  cmp.errors = {};
  cmp.loading = false;
  cmp.loaded = true;
  cmp.dirty = false;
  saveCompareList();
  syncCompareControls();
  renderIndustryDropdowns();
  renderCompareBasketTags();
  renderCompareResults();

  const statusEl = document.getElementById("cmp-status");
  if (statusEl) statusEl.textContent = "正在加载该行业走势、前 5 标的并绘制散点图…";

  // 2. Load catalog + industry overview (trend + percentile) + clicked SW-L1 members in parallel
  const ovPromise = loadAndRenderCompareIndustryOverview(false);
  const catalogPromise = loadIndustryCatalog(false);
  const data = await loadIndustryMembersBySelection({ open: true });
  await Promise.all([catalogPromise, ovPromise]);

  // Abort if user switched to another industry while loading
  if (cmp.peerMode !== "industry" || cmp.indL1 !== code) return 0;

  if (!Array.isArray(data?.items) || !data.items.length) {
    if (statusEl) statusEl.textContent = "未获取到该行业成分股";
    return 0;
  }

  // 3. Replace basket with top 5 and wait for bundle fetch + 2D scatter render
  const added = await replaceBasketWithIndustryTop(maxAdd);

  // 4. Smoothly scroll the industry overview card (above 2D scatter) into view
  if (added > 0 && scrollToScatter && STATE.activeTab === "compare" && cmp.indL1 === code) {
    requestAnimationFrame(() => {
      const ovCard = document.getElementById("cmp-ind-overview-card");
      const target = (ovCard && !ovCard.classList.contains("hidden"))
        ? ovCard
        : (document.getElementById("cmp-scatter-wrap")?.closest(".module-card") || document.getElementById("cmp-scatter-wrap"));
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  return added;
}

const CMP_OV_WINS = [
  ["3y", "3年", 156],
  ["5y", "5年", 260],
  ["since2016", "2016起", 0],
  ["10y", "10年", 520],
  ["all", "全史", null]
];

function cmpOvIsFin(v) {
  return v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
}

function cmpOvTempMeta(temp) {
  if (!cmpOvIsFin(temp)) return { label: "--", color: "#9CA3AF", pillCls: "pill-fail" };
  const t = Number(temp);
  if (t < 20) return { label: "冰点", color: "#0F766E", pillCls: "pill-pass" };
  if (t < 40) return { label: "偏低", color: "#0D9488", pillCls: "pill-pass" };
  if (t < 60) return { label: "适中", color: "#4B5563", pillCls: "pill-mid" };
  if (t < 80) return { label: "偏高", color: "#DC2626", pillCls: "pill-hot" };
  return { label: "过热", color: "#991B1B", pillCls: "pill-hot" };
}

function cmpOvGuard(ind, temp) {
  if (!cmpOvIsFin(temp)) return null;
  const t = Number(temp);
  const pe = cmpOvIsFin(ind?.pe_med) ? Number(ind.pe_med) : null;
  const pb = cmpOvIsFin(ind?.pb_med) ? Number(ind.pb_med) : null;
  const pr = cmpOvIsFin(ind?.pr_star_med) ? Number(ind.pr_star_med) : null;
  const div = cmpOvIsFin(ind?.div_med) ? Number(ind.div_med) : null;
  if (t < 35 && ((pr !== null && pr >= 2.8 && pe !== null && pe >= 35) || (pe !== null && pe >= 45 && pb !== null && pb >= 2.5))) {
    return { cls: "guard-rich", shortLabel: "偏贵", tip: "历史泡沫拉低了相对分位，但当前绝对PE/PR*仍偏高，谨防伪低估" };
  }
  if (t >= 65 && ((pb !== null && pb <= 1.0 && pe !== null && pe <= 15) || (pr !== null && pr <= 1.0 && div !== null && div >= 3.0))) {
    return { cls: "guard-cheap", shortLabel: "低估", tip: "低基数修复推高了相对分位，但绝对PB/PE/PR*仍处价值区" };
  }
  return null;
}

function getActiveCompareIndL1() {
  const cmp = STATE.compare;
  if (cmp.indL1) return String(cmp.indL1).trim();
  const t = cmp.peerData?.target;
  if (t?.sw_l1_code) return String(t.sw_l1_code).trim();
  return "";
}

async function ensureCompareIndustryOverviewData(forceFresh = false) {
  const cmp = STATE.compare;
  const tasks = [];
  if (!cmp.indIndicesData?.industries?.length || forceFresh) {
    tasks.push(
      quantFetch(
        "/api/industries/indices",
        { window: "all", freq: "weekly", weighting: "mcap", compact: 1 },
        forceFresh ? { fresh: true } : undefined
      ).then(d => {
        if (d && Array.isArray(d.industries) && d.industries.length) cmp.indIndicesData = d;
      }).catch(err => {
        console.warn("[compare] load industry indices failed:", err?.message);
      })
    );
  }
  if (!STATE.macro?.data?.industries?.length || forceFresh) {
    tasks.push(
      quantFetch("/api/market/valuation-overview", {}, forceFresh ? { fresh: true } : undefined).then(d => {
        if (d && Array.isArray(d.industries) && d.industries.length) {
          STATE.macro.data = d;
          STATE.macro.source = "backend";
          STATE.macro.loaded = true;
        }
      }).catch(err => {
        console.warn("[compare] load valuation overview failed:", err?.message);
      })
    );
  }
  if (tasks.length) {
    cmp.indIndicesLoading = true;
    try {
      await Promise.all(tasks);
    } finally {
      cmp.indIndicesLoading = false;
    }
  }
}

export async function loadAndRenderCompareIndustryOverview(forceFresh = false) {
  const code = getActiveCompareIndL1();
  const card = document.getElementById("cmp-ind-overview-card");
  if (!code) {
    if (card) card.classList.add("hidden");
    return;
  }
  if (card) card.classList.remove("hidden");
  renderCompareIndustryOverview();
  await ensureCompareIndustryOverviewData(forceFresh);
  if (getActiveCompareIndL1() === code) {
    renderCompareIndustryOverview();
  }
}

export function renderCompareIndustryOverview() {
  const card = document.getElementById("cmp-ind-overview-card");
  if (!card) return;
  const code = getActiveCompareIndL1();
  if (!code) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");

  const cmp = STATE.compare;
  const winKey = cmp.indOvWin || STATE.macro?.window || "all";
  const ovData = STATE.macro?.data;
  const hasAdaptive = Boolean(ovData?.industries?.[0]?.horizons_adaptive || ovData?.broad?.[0]?.horizons_adaptive);
  const rawMode = cmp.indOvMode || STATE.macro?.calcMode || "adaptive";
  const calcMode = hasAdaptive ? (rawMode === "raw" ? "raw" : "adaptive") : "raw";

  document.querySelectorAll("#seg-cmp-ind-win button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === winKey);
  });
  document.querySelectorAll("#seg-cmp-ind-mode button").forEach(b => {
    const enabled = b.dataset.val === "raw" || hasAdaptive;
    b.disabled = !enabled;
    b.classList.toggle("active", b.dataset.val === calcMode);
  });

  const idxData = cmp.indIndicesData;
  const ovInd = (ovData?.industries || []).find(x => x.code === code) || null;
  const idxInd = (idxData?.industries || []).find(x => x.code === code)
    || (ovInd ? (idxData?.industries || []).find(x => x.name === ovInd.name) : null)
    || null;
  const indName = ovInd?.name || idxInd?.name || (cmp.indCatalog?.l1 || []).find(g => g.code === code)?.name || code;

  const titleEl = document.getElementById("cmp-ind-ov-title");
  const subEl = document.getElementById("cmp-ind-ov-sub");
  if (titleEl) titleEl.textContent = `${indName} · 行业总体走势与当前估值分位`;
  if (subEl) {
    const metaParts = [
      ovInd?.sector_group || idxInd?.sector_group || "",
      ovInd?.count ? `${ovInd.count}只成分股` : (idxInd?.constituents ? `${idxInd.constituents}只` : ""),
      ovInd?.is_pb_heavy ? "PB锚行业(75% PB + 25% PE)" : "PE/PB等权",
      `口径: ${calcMode === "adaptive" ? "抗泡沫加权" : "原始等权"}`
    ].filter(Boolean);
    subEl.textContent = metaParts.join(" · ");
  }

  // ---- Left: Industry total-return NAV curve vs ALL_A ----
  const statsEl = document.getElementById("cmp-ind-ov-trend-stats");
  const svg = document.getElementById("cmp-ind-trend-svg");
  if (idxData?.dates?.length && idxInd?.returns?.length && svg) {
    const datesAll = idxData.dates;
    let startIdx = 0;
    if (winKey === "3y") startIdx = Math.max(0, datesAll.length - 156);
    else if (winKey === "5y") startIdx = Math.max(0, datesAll.length - 260);
    else if (winKey === "10y") startIdx = Math.max(0, datesAll.length - 520);
    else if (winKey === "since2016") {
      const i16 = datesAll.findIndex(d => String(d) >= "2016-01-01");
      startIdx = i16 >= 0 ? i16 : 0;
    }
    const dates = datesAll.slice(startIdx);
    const indRets = (idxInd.returns || []).slice(startIdx);
    const bmRets = (idxData.benchmark?.returns || []).slice(startIdx);
    const n = dates.length;
    const indNav = new Array(n);
    const bmNav = new Array(n);
    indNav[0] = 100;
    bmNav[0] = 100;
    let peak = 100, maxDd = 0;
    for (let i = 1; i < n; i++) {
      const ri = Number.isFinite(Number(indRets[i])) ? Number(indRets[i]) : 0;
      const rb = Number.isFinite(Number(bmRets[i])) ? Number(bmRets[i]) : 0;
      indNav[i] = indNav[i - 1] * (1 + ri);
      bmNav[i] = bmNav[i - 1] * (1 + rb);
      if (indNav[i] > peak) peak = indNav[i];
      const dd = peak > 0 ? (indNav[i] / peak - 1) * 100 : 0;
      if (dd < maxDd) maxDd = dd;
    }
    const indRetPct = indNav[n - 1] - 100;
    const bmRetPct = bmNav[n - 1] - 100;
    const excessPct = indRetPct - bmRetPct;

    if (statsEl) {
      const chip = (lbl, val, color = "") =>
        `<span class="kv-chip"><span>${esc(lbl)}</span><strong${color ? ` style="color:${color};"` : ""}>${esc(val)}</strong></span>`;
      statsEl.innerHTML = [
        chip("区间涨跌", `${indRetPct >= 0 ? "+" : ""}${indRetPct.toFixed(1)}%`, indRetPct >= 0 ? "var(--crimson)" : "var(--emerald)"),
        chip("相对全A", `${excessPct >= 0 ? "+" : ""}${excessPct.toFixed(1)}%`, excessPct >= 0 ? "var(--crimson)" : "var(--emerald)"),
        chip("区间最大回撤", `${maxDd.toFixed(1)}%`, "#4B5563"),
        cmpOvIsFin(idxInd.beta_all_a) ? chip("Beta", Number(idxInd.beta_all_a).toFixed(2)) : "",
        cmpOvIsFin(idxInd.mcap_share_pct) ? chip("市值占比", `${Number(idxInd.mcap_share_pct).toFixed(1)}%`) : ""
      ].filter(Boolean).join("");
    }

    const W = 560, H = 196, PL = 46, PR = 14, PT = 16, PB = 24;
    const pw = W - PL - PR, ph = H - PT - PB;
    let minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < n; i++) {
      if (indNav[i] < minV) minV = indNav[i];
      if (indNav[i] > maxV) maxV = indNav[i];
      if (bmNav[i] < minV) minV = bmNav[i];
      if (bmNav[i] > maxV) maxV = bmNav[i];
    }
    const pad = Math.max(4, (maxV - minV) * 0.08);
    minV = Math.max(0, minV - pad);
    maxV = maxV + pad;
    const xOf = (i) => PL + (i / Math.max(1, n - 1)) * pw;
    const yOf = (v) => PT + (1 - (v - minV) / Math.max(1e-6, maxV - minV)) * ph;

    const decimate = (arr, maxPts = 220) => {
      const step = Math.max(1, Math.floor(arr.length / maxPts));
      let d = "";
      for (let i = 0; i < arr.length; i += step) {
        d += `${d ? "L" : "M"}${xOf(i).toFixed(1)},${yOf(arr[i]).toFixed(1)}`;
      }
      if ((arr.length - 1) % step !== 0) {
        d += `L${xOf(arr.length - 1).toFixed(1)},${yOf(arr[arr.length - 1]).toFixed(1)}`;
      }
      return d;
    };

    let overlays = "";
    if (winKey === "all") {
      const idxFirstGe = (t) => dates.findIndex(d => String(d) >= t);
      const idxLastLe = (t) => {
        for (let i = dates.length - 1; i >= 0; i--) { if (String(dates[i]) <= t) return i; }
        return -1;
      };
      for (const [lo, hi, lbl] of [["2007-01-01", "2008-06-30", "07-08"], ["2014-11-01", "2015-12-31", "15"]]) {
        const i0 = idxFirstGe(lo), i1 = idxLastLe(hi);
        if (i0 >= 0 && i1 >= i0) {
          const x0 = xOf(i0), w = Math.max(4, xOf(i1) - x0);
          overlays += `<rect x="${x0.toFixed(1)}" y="${PT}" width="${w.toFixed(1)}" height="${ph}" fill="rgba(220,38,38,0.06)" />` +
            `<text x="${(x0 + w / 2).toFixed(1)}" y="${PT - 4}" text-anchor="middle" font-size="8.5" fill="#B91C1C">${lbl}</text>`;
        }
      }
      const i16 = idxFirstGe("2016-01-01");
      if (i16 > 0) {
        const x16 = xOf(i16);
        overlays += `<line x1="${x16.toFixed(1)}" y1="${PT}" x2="${x16.toFixed(1)}" y2="${(PT + ph).toFixed(1)}" stroke="#6B7280" stroke-width="0.9" stroke-dasharray="3,3" />`;
      }
    }

    const grids = [0, 0.5, 1].map(f => {
      const y = PT + f * ph;
      const v = maxV - f * (maxV - minV);
      return `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="#E5E7EB" stroke-dasharray="3,3" />` +
        `<text x="${PL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280">${v.toFixed(0)}</text>`;
    }).join("");
    const baseLine = (100 >= minV && 100 <= maxV)
      ? `<line x1="${PL}" y1="${yOf(100).toFixed(1)}" x2="${W - PR}" y2="${yOf(100).toFixed(1)}" stroke="#D1D5DB" stroke-width="1" />`
      : "";
    const xTicks = [0, 0.5, 1].map(f => {
      const idx = Math.round(f * (n - 1));
      return `<text x="${xOf(idx).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="9.5" fill="#6B7280">${esc(String(dates[idx]).slice(0, 7))}</text>`;
    }).join("");

    const indPath = decimate(indNav);
    const bmPath = decimate(bmNav);
    const areaPath = `${indPath}L${xOf(n - 1).toFixed(1)},${(PT + ph).toFixed(1)}L${xOf(0).toFixed(1)},${(PT + ph).toFixed(1)}Z`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `
      ${overlays}
      ${grids}
      ${baseLine}
      <path d="${areaPath}" fill="rgba(30,58,138,0.06)" />
      <path d="${bmPath}" fill="none" stroke="#9CA3AF" stroke-width="1.3" stroke-dasharray="4,3" />
      <path d="${indPath}" fill="none" stroke="#1E3A8A" stroke-width="1.9" />
      <circle cx="${xOf(n - 1).toFixed(1)}" cy="${yOf(indNav[n - 1]).toFixed(1)}" r="3.2" fill="#1E3A8A" />
      ${xTicks}
    `;
  } else if (svg) {
    if (statsEl) statsEl.innerHTML = `<span class="flat">${cmp.indIndicesLoading ? "加载行业全收益序列中…" : "暂无该行业全收益指数数据"}</span>`;
    svg.innerHTML = "";
  }

  // ---- Right: Current Valuation & Percentiles ----
  const valPanel = document.getElementById("cmp-ind-ov-val-panel");
  if (!valPanel) return;
  if (!ovInd) {
    valPanel.innerHTML = `<div class="flat" style="font-size:12px;padding:18px 0;">${cmp.indIndicesLoading ? "加载行业估值分位中…" : "暂无该行业估值快照数据"}</div>`;
    return;
  }

  const getH = (wk) => (calcMode === "adaptive" && ovInd.horizons_adaptive?.[wk]) ? ovInd.horizons_adaptive[wk] : (ovInd.horizons?.[wk] || {});
  const h = getH(winKey);
  const rawH = ovInd.horizons?.[winKey] || {};
  const ti = cmpOvTempMeta(h.temp);
  const guard = cmpOvGuard(ovInd, h.temp);
  const rawTag = (calcMode === "adaptive" && cmpOvIsFin(h.temp) && cmpOvIsFin(rawH.temp) && Math.abs(h.temp - rawH.temp) >= 5)
    ? `<span class="macro-raw-diff" title="原始等权 ${rawH.temp.toFixed(0)}°，抗泡沫加权校准后为 ${h.temp.toFixed(0)}°">原${rawH.temp.toFixed(0)}°</span>`
    : "";
  const guardHtml = guard
    ? `<span class="macro-guard-badge ${guard.cls}" title="${esc(guard.tip)}">${esc(guard.shortLabel)}</span>`
    : "";

  const winBtns = CMP_OV_WINS.map(([wk, lbl]) => {
    const hw = getH(wk);
    const wt = cmpOvTempMeta(hw.temp);
    return `<button type="button" class="cmp-ind-win-btn${wk === winKey ? " active" : ""}" data-ov-win="${wk}">
      <span class="w-lbl">${lbl}</span>
      <span class="w-val" style="color:${wt.color};">${cmpOvIsFin(hw.temp) ? `${Number(hw.temp).toFixed(0)}°` : "--"}</span>
    </button>`;
  }).join("");

  valPanel.innerHTML = `
    <div class="cmp-ind-val-hero">
      <div class="cmp-ind-val-temp-wrap">
        <span class="cmp-ind-val-temp" style="color:${ti.color};">${cmpOvIsFin(h.temp) ? `${Number(h.temp).toFixed(0)}°` : "--"}</span>
        <span class="status-pill ${ti.pillCls}">${esc(ti.label)}</span>
        ${rawTag}${guardHtml}
      </div>
      <span class="flat" style="font-size:10.5px;">${ovInd.is_pb_heavy ? "PB锚" : "均衡锚"} · ${ovData?.as_of_date || "--"}</span>
    </div>
    <div class="cmp-ind-val-bars">
      <div class="cmp-ind-val-bar-row">
        <div class="cmp-ind-val-bar-lbl">
          <span>PE_TTM ${cmpOvIsFin(ovInd.pe_med) ? `${Number(ovInd.pe_med).toFixed(1)}x` : "--"}</span>
          <span class="mono">分位 ${cmpOvIsFin(h.pe_pct) ? `${Number(h.pe_pct).toFixed(0)}%` : "--"}</span>
        </div>
        <div class="cmp-ind-val-bar-track"><span style="width:${clamp(h.pe_pct || 0, 0, 100)}%;background:#3730A3;"></span></div>
      </div>
      <div class="cmp-ind-val-bar-row">
        <div class="cmp-ind-val-bar-lbl">
          <span>PB_LF ${cmpOvIsFin(ovInd.pb_med) ? `${Number(ovInd.pb_med).toFixed(2)}x` : "--"}</span>
          <span class="mono">分位 ${cmpOvIsFin(h.pb_pct) ? `${Number(h.pb_pct).toFixed(0)}%` : "--"}</span>
        </div>
        <div class="cmp-ind-val-bar-track"><span style="width:${clamp(h.pb_pct || 0, 0, 100)}%;background:#0F766E;"></span></div>
      </div>
    </div>
    <div class="cmp-ind-val-grid">
      <div class="cmp-ind-val-cell"><span>股息率</span><strong>${cmpOvIsFin(ovInd.div_med) ? `${Number(ovInd.div_med).toFixed(2)}%` : "--"}</strong></div>
      <div class="cmp-ind-val-cell"><span>中位ROE</span><strong>${cmpOvIsFin(ovInd.roe_med) ? `${Number(ovInd.roe_med).toFixed(1)}%` : "--"}</strong></div>
      <div class="cmp-ind-val-cell"><span>中位PR*</span><strong>${cmpOvIsFin(ovInd.pr_star_med) ? Number(ovInd.pr_star_med).toFixed(2) : "--"}</strong></div>
      <div class="cmp-ind-val-cell"><span>破净率</span><strong>${cmpOvIsFin(ovInd.broken_net_pct) ? `${Number(ovInd.broken_net_pct).toFixed(0)}%` : "--"}</strong></div>
      <div class="cmp-ind-val-cell"><span>击球≤0.4</span><strong>${ovInd.pr_hit_count ?? 0}只</strong></div>
      <div class="cmp-ind-val-cell"><span>建仓≤0.6</span><strong>${ovInd.pr_build_count ?? 0}只</strong></div>
    </div>
    <div class="cmp-ind-win-strip">${winBtns}</div>
  `;

  valPanel.querySelectorAll(".cmp-ind-win-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      STATE.compare.indOvWin = btn.dataset.ovWin || "all";
      renderCompareIndustryOverview();
    });
  });
}

export function renderIndustryPeersPanel() {
  const panel = document.getElementById("cmp-peers-panel");
  const badgeEl = document.getElementById("cmp-peers-badge");
  const anchorEl = document.getElementById("cmp-peers-anchor-info");
  const listEl = document.getElementById("cmp-peers-list");
  const fillBtn = document.getElementById("btn-cmp-peers-fill");
  if (!panel || !listEl) return;

  const cmp = STATE.compare;
  const isIndustryMode = cmp.peerMode === "industry";
  const sel = isIndustryMode ? getActiveIndustrySelection() : null;
  const anchorCode = !isIndustryMode ? (cmp.peerAnchorCode || "").trim().toUpperCase() : "";

  if ((isIndustryMode && !sel) || (!isIndustryMode && !anchorCode)) {
    panel.classList.add("hidden");
    listEl.innerHTML = "";
    renderIndustryDropdowns();
    return;
  }

  panel.classList.remove("hidden");
  syncPeerPanelControls();

  const data = isIndustryMode
    ? (cmp.peerData?.level === sel.level && cmp.peerData?.industry_code === sel.code ? cmp.peerData : null)
    : (cmp.peerData?.target?.thscode === anchorCode ? cmp.peerData : null);

  if (badgeEl) {
    badgeEl.textContent = isIndustryMode ? "行业成分" : "同业推荐";
  }

  if (anchorEl) {
    if (isIndustryMode) {
      if (cmp.peerLoading && !data) {
        anchorEl.innerHTML = `加载成分股…`;
      } else if (data) {
        const cnt = data.total_in_industry ?? data.items?.length ?? 0;
        const shortPath = data.industry_name || (Array.isArray(data.path) ? data.path[data.path.length - 1] : sel.code);
        const fullPath = Array.isArray(data.path) && data.path.length ? data.path.join(" › ") : shortPath;
        anchorEl.innerHTML = `<strong title="${esc(fullPath)}">${esc(shortPath)}</strong> <span class="flat">(${cnt}只)</span>`;
      } else {
        anchorEl.innerHTML = `选择行业查看成分股`;
      }
    } else {
      const target = data?.target;
      const anchorName = target?.name || cmp.names[anchorCode] || "";
      if (cmp.peerLoading && !data) {
        anchorEl.innerHTML = `查询 <strong>${esc(anchorName || anchorCode)}</strong> 同行…`;
      } else if (data) {
        const pathParts = [target?.sw_l1_name, target?.sw_l2_name, target?.sw_l3_name].filter(Boolean);
        const pathText = pathParts.length ? pathParts.join(" › ") : (data.industry_name || "未分类");
        const effLv = data.effective_level || cmp.peerLevel || "l2";
        const reqLv = data.requested_level || cmp.peerLevel || "l2";
        const fallbackBadge = effLv !== reqLv
          ? `<span class="cmp-peers-fallback-pill" title="${esc(swLevelLabel(reqLv))}同行不足3只，已自动扩展至${esc(swLevelLabel(effLv))}">已扩至${esc(swLevelLabel(effLv))}</span>`
          : "";
        const cntTxt = data.total_in_industry != null ? ` <span class="flat">(${data.total_in_industry}只)</span>` : "";
        anchorEl.innerHTML = `<strong title="${esc(anchorCode + " · " + pathText)}">${esc(anchorName || anchorCode)}</strong> · ${esc(data.industry_name || "--")}${cntTxt}${fallbackBadge}`;
      } else {
        anchorEl.innerHTML = `<strong>${esc(anchorName || anchorCode)}</strong> · 点击已选切换`;
      }
    }
  }

  const items = Array.isArray(data?.items) ? data.items : [];
  if (fillBtn) {
    const remaining = Math.max(0, 10 - cmp.codes.length);
    const candidates = items.filter(it => it?.thscode && !cmp.codes.includes(it.thscode));
    const canAdd = Math.min(5, remaining, candidates.length);
    fillBtn.disabled = Boolean(cmp.peerLoading || canAdd === 0);
    if (remaining === 0) {
      fillBtn.textContent = "篮子已满(10)";
    } else if (canAdd > 0) {
      fillBtn.textContent = `+ 补齐前${canAdd}只`;
    } else {
      fillBtn.textContent = data ? "已全选" : "+ 补齐前5只";
    }
  }
  renderIndustryDropdowns();

  if (!cmp.peerOpen) return;

  if (cmp.peerLoading) {
    listEl.innerHTML = `<div class="flat" style="font-size:12px;padding:12px 4px;grid-column:1 / -1;">正在拉取申万行业成分股列表…</div>`;
    return;
  }
  if (cmp.peerError) {
    const errPrefix = isIndustryMode ? "行业成分股加载失败" : "同业推荐加载失败";
    listEl.innerHTML = `<div class="up" style="font-size:12px;padding:12px 4px;grid-column:1 / -1;">${errPrefix}：${esc(cmp.peerError)}</div>`;
    return;
  }
  if (!items.length) {
    listEl.innerHTML = `<div class="flat" style="font-size:12px;padding:12px 4px;grid-column:1 / -1;">当前申万行业下暂无更多可比公司（可放宽行业层级扩大范围）</div>`;
    return;
  }

  listEl.innerHTML = items.map(it => {
    const c = String(it.thscode || "").toUpperCase();
    const nm = it.name || c;
    const inBasket = cmp.codes.includes(c);
    const subInd = it.sw_l3_name || it.sw_l2_name || data?.industry_name || "--";
    const mcNum = Number(it.total_market_cap);
    const mcapStr = Number.isFinite(mcNum) && mcNum >= 1e8
      ? `${Math.round(mcNum / 1e8)}亿`
      : fmtMoneyShort(it.total_market_cap).replace("元", "");
    const peStr = it.pe_ttm != null ? `${fmtNum(it.pe_ttm, 1)}x` : "--";
    const pbStr = it.pb != null ? `${fmtNum(it.pb, 2)}x` : "--";
    const roeStr = it.roe_ttm_pct != null ? `${Number(it.roe_ttm_pct).toFixed(1)}%` : "--";
    const divStr = it.div_yield_ttm != null ? `${Number(it.div_yield_ttm).toFixed(2)}%` : "--";
    const tip = `${nm} (${c})\n${subInd} · 市值 ${fmtMoneyShort(it.total_market_cap)}\nPE ${peStr} · PB ${pbStr} · ROE ${roeStr} · 股息 ${divStr}`;
    return `
      <div class="peer-card${inBasket ? " in-basket" : ""}" data-peer-card="${esc(c)}" data-peer-name="${esc(nm)}" title="${esc(tip)}">
        <div class="peer-card-top">
          <div class="peer-card-name">${esc(nm)}</div>
          <button type="button" class="btn-peer-toggle ${inBasket ? "added" : ""}" data-peer-code="${esc(c)}" data-peer-name="${esc(nm)}" aria-label="${inBasket ? "移除" : "加入"} ${esc(nm)}">${inBasket ? "✓" : "+"}</button>
        </div>
        <div class="peer-card-metrics">${esc(mcapStr)} · PE <strong>${esc(it.pe_ttm != null ? fmtNum(it.pe_ttm, 1) : "--")}</strong> · 息${esc(it.div_yield_ttm != null ? Number(it.div_yield_ttm).toFixed(1) + "%" : "--")}</div>
      </div>
    `;
  }).join("");

  const togglePeer = (c, nm) => {
    if (STATE.compare.codes.includes(c)) {
      removeCompareStock(c, true);
    } else {
      addCompareStock(c, nm, true, { updatePeerAnchor: false });
    }
  };
  listEl.querySelectorAll(".peer-card[data-peer-card]").forEach(card => {
    card.addEventListener("click", (e) => {
      if (e.target.closest(".btn-peer-toggle")) return;
      togglePeer(card.dataset.peerCard, card.dataset.peerName || "");
    });
  });
  listEl.querySelectorAll(".btn-peer-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      togglePeer(btn.dataset.peerCode, btn.dataset.peerName || "");
    });
  });
}

export async function loadIndustryPeers(anchorCode, opts = {}) {
  const { open = true, forceFresh = false } = opts;
  const clean = String(anchorCode || "").trim().toUpperCase();
  if (!/^\d{6}\.(SH|SZ|BJ)$/.test(clean)) {
    peerReqSeq++;
    STATE.compare.peerAnchorCode = "";
    STATE.compare.peerMode = "industry";
    STATE.compare.peerData = null;
    STATE.compare.peerError = "";
    STATE.compare.peerLoading = false;
    renderCompareBasketTags();
    renderIndustryPeersPanel();
    return null;
  }

  STATE.compare.peerMode = "stock";
  STATE.compare.peerAnchorCode = clean;
  if (open) STATE.compare.peerOpen = true;

  const level = STATE.compare.peerLevel || "l2";
  const sortBy = STATE.compare.peerSortBy || "total_market_cap";
  const cacheKey = `${clean}|${level}|${sortBy}`;
  renderCompareBasketTags();

  if (!forceFresh && STATE.compare.peerCache[cacheKey]) {
    STATE.compare.peerData = STATE.compare.peerCache[cacheKey];
    STATE.compare.peerError = "";
    STATE.compare.peerLoading = false;
    const t = STATE.compare.peerData?.target;
    if (t?.sw_l1_code) {
      STATE.compare.indL1 = t.sw_l1_code || "";
      STATE.compare.indL2 = t.sw_l2_code || "";
      STATE.compare.indL3 = t.sw_l3_code || "";
    }
    renderIndustryPeersPanel();
    return STATE.compare.peerData;
  }

  const seq = ++peerReqSeq;
  STATE.compare.peerLoading = true;
  STATE.compare.peerError = "";
  renderIndustryPeersPanel();

  try {
    let data = null;
    try {
      data = await quantFetch(
        `/api/stocks/${encodeURIComponent(clean)}/peers`,
        { level, sort_by: sortBy, limit: 12, include_self: "false" },
        forceFresh ? { fresh: true } : undefined
      );
    } catch (peerErr) {
      // Fallback for older backends whose /peers sort_by only accepts total_market_cap | mkt_cap_proximity | avg_turnover_20d
      if ((peerErr?.status === 422 || peerErr?.status === 400) && (sortBy === "div_yield_ttm" || sortBy === "roe_ttm_pct")) {
        const fbData = await quantFetch(
          `/api/stocks/${encodeURIComponent(clean)}/peers`,
          { level, sort_by: "total_market_cap", limit: 30, include_self: "false" },
          forceFresh ? { fresh: true } : undefined
        );
        const fbItems = Array.isArray(fbData?.items) ? [...fbData.items] : [];
        fbItems.sort((a, b) => {
          const va = a?.[sortBy];
          const vb = b?.[sortBy];
          const ha = va !== null && va !== undefined && Number.isFinite(Number(va));
          const hb = vb !== null && vb !== undefined && Number.isFinite(Number(vb));
          if (!ha && !hb) return String(a?.thscode || "").localeCompare(String(b?.thscode || ""));
          if (!ha) return 1;
          if (!hb) return -1;
          const diff = Number(vb) - Number(va);
          return diff !== 0 ? diff : String(a?.thscode || "").localeCompare(String(b?.thscode || ""));
        });
        data = { ...fbData, items: fbItems.slice(0, 12) };
      } else {
        throw peerErr;
      }
    }
    if (seq !== peerReqSeq) return null;
    STATE.compare.peerLoading = false;
    STATE.compare.peerError = "";
    STATE.compare.peerData = data;
    STATE.compare.peerCache[cacheKey] = data;
    if (data?.target?.sw_l1_code) {
      STATE.compare.indL1 = data.target.sw_l1_code || "";
      STATE.compare.indL2 = data.target.sw_l2_code || "";
      STATE.compare.indL3 = data.target.sw_l3_code || "";
      loadAndRenderCompareIndustryOverview(false);
    }
    if (data?.target?.thscode && data.target.name) {
      STATE.compare.names[data.target.thscode] = data.target.name;
    }
    if (Array.isArray(data?.items)) {
      for (const it of data.items) {
        if (it?.thscode && it?.name) {
          STATE.compare.names[String(it.thscode).toUpperCase()] = it.name;
        }
      }
    }
    renderCompareBasketTags();
    renderIndustryPeersPanel();
    return data;
  } catch (err) {
    if (seq !== peerReqSeq) return null;
    STATE.compare.peerLoading = false;
    STATE.compare.peerError = err?.message || "请求失败";
    STATE.compare.peerData = null;
    renderIndustryPeersPanel();
    return null;
  }
}

export function addTopRecommendedPeers(maxAdd = 5) {
  const items = getActivePeerItems();
  if (!items.length) return 0;

  let added = 0;
  for (const it of items) {
    if (added >= maxAdd || STATE.compare.codes.length >= 10) break;
    const c = String(it?.thscode || "").trim().toUpperCase();
    if (!/^\d{6}\.(SH|SZ|BJ)$/.test(c) || STATE.compare.codes.includes(c)) continue;
    if (it.name) STATE.compare.names[c] = it.name;
    STATE.compare.codes.push(c);
    added++;
  }

  if (added > 0) {
    STATE.compare.dirty = true;
    saveCompareList();
    renderCompareBasketTags();
    renderIndustryPeersPanel();
    if (STATE.activeTab === "compare") {
      loadComparePeers(false);
    }
  }
  return added;
}

export function addCompareStock(code, name = "", reloadIfActive = true, opts = {}) {
  const { updatePeerAnchor = true } = opts;
  const clean = String(code || "").trim().toUpperCase();
  if (!/^\d{6}\.(SH|SZ|BJ)$/.test(clean)) return false;
  if (name) STATE.compare.names[clean] = name;
  let listChanged = false;
  if (!STATE.compare.codes.includes(clean)) {
    if (STATE.compare.codes.length >= 10) {
      STATE.compare.codes.shift();
    }
    STATE.compare.codes.push(clean);
    STATE.compare.dirty = true;
    saveCompareList();
    listChanged = true;
  }
  if (updatePeerAnchor) {
    STATE.compare.peerAnchorCode = clean;
  }
  renderCompareBasketTags();
  if (reloadIfActive && STATE.activeTab === "compare") {
    if (listChanged) loadComparePeers(false);
    if (updatePeerAnchor) {
      loadIndustryPeers(clean, { open: true });
    } else {
      renderIndustryPeersPanel();
    }
  } else if (STATE.activeTab === "compare") {
    renderIndustryPeersPanel();
  }
  return true;
}

export function removeCompareStock(code, rerender = true) {
  const clean = String(code || "").trim().toUpperCase();
  const wasAnchor = clean === STATE.compare.peerAnchorCode;
  STATE.compare.codes = STATE.compare.codes.filter(c => c !== clean);
  delete STATE.compare.errors[clean];
  if (wasAnchor) {
    STATE.compare.peerAnchorCode = STATE.compare.codes[0] || "";
  }
  saveCompareList();
  renderCompareBasketTags();
  if (rerender && STATE.activeTab === "compare") {
    renderCompareResults();
    if (wasAnchor) {
      loadIndustryPeers(STATE.compare.peerAnchorCode, { open: STATE.compare.peerOpen });
    } else {
      renderIndustryPeersPanel();
    }
  }
}

export function renderCompareBasketTags() {
  const box = document.getElementById("cmp-basket-tags");
  if (!box) return;
  if (!STATE.compare.codes.length) {
    box.innerHTML = `<span class="flat" style="font-size:12px;">对比篮子为空，请在上方直接选择申万行业或搜索添加同业标的</span>`;
    return;
  }
  const anchorCode = (STATE.compare.peerAnchorCode || "").trim().toUpperCase();
  box.innerHTML = `<span class="ctrl-label cmp-basket-lbl">已选</span>` + STATE.compare.codes.map(c => {
    const cached = STATE.compare.cache[c];
    const nm = cached?.snap?.name || STATE.compare.names[c] || "";
    const err = STATE.compare.errors[c];
    const lbl = nm || c;
    const tip = `${c}${nm ? " " + nm : ""} · 点击切换同业推荐`;
    const errMark = err ? ` <span class="up" title="${esc(err)}">!</span>` : "";
    const isAnchor = c === anchorCode ? " is-anchor" : "";
    return `<span class="cmp-tag${isAnchor}" data-cmp-tag="${esc(c)}" title="${esc(tip)}"><span>${esc(lbl)}${errMark}</span><span class="x-del" data-cmp-del="${esc(c)}" title="移除">×</span></span>`;
  }).join("");

  box.querySelectorAll(".cmp-tag[data-cmp-tag]").forEach(tag => {
    tag.addEventListener("click", (e) => {
      if (e.target.closest("[data-cmp-del]")) return;
      loadIndustryPeers(tag.dataset.cmpTag, { open: true });
    });
  });
  box.querySelectorAll("[data-cmp-del]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      removeCompareStock(el.dataset.cmpDel, true);
    });
  });
}

export const COMPARE_RESEARCH_MODES = {
  dividend: {
    label: "红利模式",
    brief: "高股息 · 防缩水 · 提息弹性",
    defaultView: "div_return_stab",
    views: [
      { val: "div_return_stab", label: "回报 vs 稳定性" },
      { val: "div_elast_cov", label: "弹性 vs 持续性" },
      { val: "div_return_risk", label: "回报 vs 低波回撤" }
    ]
  },
  quality: {
    label: "白马质量",
    brief: "ROIC · 复利增速 · 现金回款",
    defaultView: "quality_roic_val",
    views: [
      { val: "quality_roic_val", label: "ROIC vs 估值" },
      { val: "quality_compound_roiic", label: "增速 vs 再投资" },
      { val: "long_term_roe_pb", label: "复利性价比" },
      { val: "quality_roic_cash", label: "ROIC vs 含金量" }
    ]
  },
  cycle: {
    label: "周期模式",
    brief: "5Y健康分 · 绝对PB · 反转弹性",
    defaultView: "cycle_quality_pb",
    views: [
      { val: "cycle_quality_pb", label: "长期质地 vs 估值" },
      { val: "cycle_supply_safety", label: "长期财务健康 vs 造血" },
      { val: "cycle_elasticity_val", label: "反转弹性 vs 绝对估值" },
      { val: "cycle_odds_inflection", label: "周期水位与边际" }
    ]
  }
};

export function renderScatterSubTabs() {
  const cmp = STATE.compare;
  const rMode = COMPARE_RESEARCH_MODES[cmp.researchMode] ? cmp.researchMode : "dividend";
  const cfg = COMPARE_RESEARCH_MODES[rMode];
  const validVals = cfg.views.map(v => v.val);
  if (!validVals.includes(cmp.scatterMode)) {
    cmp.scatterMode = cfg.defaultView;
  }

  const seg = document.getElementById("seg-cmp-scatter");
  if (seg) {
    if (seg.dataset.renderedMode !== rMode || seg.querySelectorAll("button").length !== cfg.views.length) {
      seg.innerHTML = cfg.views.map(v =>
        `<button type="button" data-val="${esc(v.val)}"${v.val === cmp.scatterMode ? ' class="active"' : ""}>${esc(v.label)}</button>`
      ).join("");
      seg.dataset.renderedMode = rMode;
    } else {
      seg.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.val === cmp.scatterMode));
    }
  }
}

export function syncCompareControls() {
  const cmp = STATE.compare;
  const rMode = COMPARE_RESEARCH_MODES[cmp.researchMode] ? cmp.researchMode : "dividend";
  cmp.researchMode = rMode;
  renderScatterSubTabs();

  document.querySelectorAll("#seg-cmp-research-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === rMode));
  const briefEl = document.getElementById("cmp-mode-brief");
  if (briefEl) briefEl.textContent = COMPARE_RESEARCH_MODES[rMode].brief;
  const qualGlossEl = document.getElementById("cmp-quality-glossary");
  if (qualGlossEl) qualGlossEl.classList.toggle("hidden", rMode !== "quality");
  const cycGlossEl = document.getElementById("cmp-cycle-glossary");
  if (cycGlossEl) cycGlossEl.classList.toggle("hidden", rMode !== "cycle");

  document.querySelectorAll("#seg-cmp-r-mode button").forEach(b => b.classList.toggle("active", b.dataset.val === cmp.rMode));
  document.querySelectorAll("#seg-cmp-scenario button").forEach(b => b.classList.toggle("active", b.dataset.val === cmp.scenario));
  document.querySelectorAll("#seg-cmp-horizon button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.horizon || "ttm")));

  const elWrap = document.getElementById("wrap-cmp-div-elasticity");
  if (elWrap) elWrap.classList.toggle("hidden", cmp.scatterMode !== "div_elast_cov");
  document.querySelectorAll("#seg-cmp-div-elasticity button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.divElasticityMode || "dps_cagr")));

  const rkWrap = document.getElementById("wrap-cmp-div-risk");
  if (rkWrap) rkWrap.classList.toggle("hidden", cmp.scatterMode !== "div_return_risk");
  document.querySelectorAll("#seg-cmp-div-risk button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.divRiskAxis || "max_dd")));

  const qvWrap = document.getElementById("wrap-cmp-qual-val");
  if (qvWrap) qvWrap.classList.toggle("hidden", cmp.scatterMode !== "quality_roic_val");
  document.querySelectorAll("#seg-cmp-qual-val button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === (cmp.qualValAxis || "pe_norm"));
    if (b.dataset.val === "pe_norm") {
      const hz = cmp.horizon || "ttm";
      b.textContent = hz === "ttm" ? "PE_TTM" : (hz === "5y" ? "5Y均利PE" : "3Y均利PE");
    }
  });

  const qgWrap = document.getElementById("wrap-cmp-qual-grow");
  if (qgWrap) qgWrap.classList.toggle("hidden", cmp.scatterMode !== "quality_compound_roiic");
  document.querySelectorAll("#seg-cmp-qual-grow button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.qualGrowAxis || "g_cagr")));

  const qCompY = cmp.qualCompYAxis || "pb";
  cmp.qualCompYAxis = qCompY;
  if (qCompY !== "roe_vol" && cmp.qualCompAxis === "roe_pb") {
    cmp.qualCompAxis = "bogle_ret";
  }
  const qcompYWrap = document.getElementById("wrap-cmp-qual-comp-y");
  if (qcompYWrap) qcompYWrap.classList.toggle("hidden", cmp.scatterMode !== "long_term_roe_pb");
  document.querySelectorAll("#seg-cmp-qual-comp-y button").forEach(b => b.classList.toggle("active", b.dataset.val === qCompY));

  const qcompWrap = document.getElementById("wrap-cmp-qual-comp");
  if (qcompWrap) qcompWrap.classList.toggle("hidden", cmp.scatterMode !== "long_term_roe_pb");
  document.querySelectorAll("#seg-cmp-qual-comp button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.qualCompAxis || "bogle_ret")));
  const roePbBtn = document.querySelector('#seg-cmp-qual-comp button[data-val="roe_pb"]');
  if (roePbBtn) roePbBtn.classList.toggle("hidden", qCompY !== "roe_vol");

  const qcWrap = document.getElementById("wrap-cmp-qual-cash");
  if (qcWrap) qcWrap.classList.toggle("hidden", cmp.scatterMode !== "quality_roic_cash");
  document.querySelectorAll("#seg-cmp-qual-cash button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.qualCashAxis || "cash_conv")));

  const cqxWrap = document.getElementById("wrap-cmp-cyc-qual-x");
  if (cqxWrap) cqxWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_quality_pb");
  document.querySelectorAll("#seg-cmp-cyc-qual-x button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleQualXAxis || "roe_5y")));

  const cqyWrap = document.getElementById("wrap-cmp-cyc-qual-y");
  if (cqyWrap) cqyWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_quality_pb");
  document.querySelectorAll("#seg-cmp-cyc-qual-y button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleQualYAxis || "pb")));

  const coWrap = document.getElementById("wrap-cmp-cyc-odds");
  if (coWrap) coWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_odds_inflection");
  document.querySelectorAll("#seg-cmp-cyc-odds button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleOddsAxis || "roe_pb_5y")));

  const ciWrap = document.getElementById("wrap-cmp-cyc-inflect");
  if (ciWrap) ciWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_odds_inflection");
  document.querySelectorAll("#seg-cmp-cyc-inflect button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleInflectAxis || "cycle_pct")));

  const cmWrap = document.getElementById("wrap-cmp-cyc-moat");
  if (cmWrap) cmWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_supply_safety");
  document.querySelectorAll("#seg-cmp-cyc-moat button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleMoatAxis || "health")));

  const csWrap = document.getElementById("wrap-cmp-cyc-safety");
  if (csWrap) csWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_supply_safety");
  document.querySelectorAll("#seg-cmp-cyc-safety button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleSafetyAxis || "ocf_capex_5y")));

  const ceWrap = document.getElementById("wrap-cmp-cyc-elast");
  if (ceWrap) ceWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_elasticity_val");
  document.querySelectorAll("#seg-cmp-cyc-elast button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleElastAxis || "peak_yield")));

  const ceyWrap = document.getElementById("wrap-cmp-cyc-elast-y");
  if (ceyWrap) ceyWrap.classList.toggle("hidden", cmp.scatterMode !== "cycle_elasticity_val");
  document.querySelectorAll("#seg-cmp-cyc-elast-y button").forEach(b => b.classList.toggle("active", b.dataset.val === (cmp.cycleElastYAxis || "pb")));

  const fillGoodLbl = document.getElementById("cmp-legend-fill-good");
  const fillMidLbl = document.getElementById("cmp-legend-fill-mid");
  const fillBadLbl = document.getElementById("cmp-legend-fill-bad");
  if (fillGoodLbl && fillMidLbl && fillBadLbl) {
    if (rMode === "cycle") {
      fillGoodLbl.textContent = "跨周期低估 (均ROE/PB ≥ 8% 或优质破净)";
      fillMidLbl.textContent = "跨周期合理 (4.5%~8%)";
      fillBadLbl.textContent = "跨周期偏贵/炒作 (< 4.5% 或长期亏损)";
    } else {
      fillGoodLbl.textContent = "低估空间 ≥ +15%";
      fillMidLbl.textContent = "估值合理 (-10% ~ +15%)";
      fillBadLbl.textContent = "偏贵 ≤ -10%";
    }
  }
  const goodLbl = document.getElementById("cmp-legend-ring-good");
  const badLbl = document.getElementById("cmp-legend-ring-bad");
  if (goodLbl && badLbl) {
    if (rMode === "dividend") {
      goodLbl.textContent = "稳健真红利";
      badLbl.textContent = "红利排雷(覆盖<1x/不稳/大回撤)";
    } else if (rMode === "quality") {
      goodLbl.textContent = "核心白马";
      badLbl.textContent = "白马排雷(净现<0.7x/高应计/高有息债/高波动)";
    } else if (rMode === "cycle") {
      goodLbl.textContent = "周期优选(质优低估/低估高弹性)";
      badLbl.textContent = "周期排雷(长期财务脆弱/资金链/顶峰溢价)";
    } else {
      goodLbl.textContent = "低波稳健";
      badLbl.textContent = "高负债/高回撤预警";
    }
  }
  const ncBtn = document.getElementById("btn-cmp-netcash");
  if (ncBtn) {
    ncBtn.classList.toggle("active", cmp.netCashAdj);
    ncBtn.setAttribute("aria-pressed", String(cmp.netCashAdj));
    ncBtn.textContent = cmp.netCashAdj ? "DCF含净现金: 开" : "DCF含净现金: 关";
  }
  const rimBtn = document.getElementById("btn-cmp-rim-below");
  if (rimBtn) {
    rimBtn.classList.toggle("active", cmp.rimAllowBelowBook);
    rimBtn.setAttribute("aria-pressed", String(cmp.rimAllowBelowBook));
    rimBtn.textContent = cmp.rimAllowBelowBook ? "RIM允许破净: 开" : "RIM允许破净: 关";
  }
  const arrowBtn = document.getElementById("btn-cmp-arrows");
  if (arrowBtn) {
    arrowBtn.classList.toggle("active", Boolean(cmp.showGrowthArrows));
    arrowBtn.setAttribute("aria-pressed", String(Boolean(cmp.showGrowthArrows)));
    arrowBtn.textContent = cmp.showGrowthArrows ? "增速拖尾箭头: 开" : "增速拖尾箭头: 关";
  }
  const riskBtn = document.getElementById("btn-cmp-risk-rings");
  if (riskBtn) {
    riskBtn.classList.toggle("active", Boolean(cmp.showRiskRings));
    riskBtn.setAttribute("aria-pressed", String(Boolean(cmp.showRiskRings)));
    riskBtn.textContent = cmp.showRiskRings ? "风控外环: 开" : "风控外环: 关";
  }
}

function storeCompareBundle(code, bundle) {
  const fin = bundle?.financials || null;
  const shareData = bundle?.shares || null;
  const kNone = unpackBundleKline(bundle, "none", 1250);
  const kFwd = unpackBundleKline(bundle, "forward", 750);
  const snap = evaluateStockValuation({
    finData: fin,
    kUnadj: kNone,
    kAdj: kFwd,
    shareData,
    valWindow: 1250,
    valAlignMode: STATE.stock.valAlignMode || "pit",
    dcfRMode: STATE.compare.rMode
  });
  if (snap.name) STATE.compare.names[code] = snap.name;
  STATE.compare.cache[code] = { fin, kNone, kFwd, shareData, snap };
  delete STATE.compare.errors[code];
}

export async function fetchOneComparePeer(code, forceFresh = false) {
  try {
    const bundle = await fetchStockBundle(
      code,
      { klineLimit: 1250, finLimit: 40, sharesLimit: 200 },
      forceFresh ? { fresh: true } : undefined
    );
    storeCompareBundle(code, bundle);
    return;
  } catch {
    // Fallback to legacy 4-request path if /bundle fails
  }
  const enc = encodeURIComponent(code);
  const [fin, kNone, kFwd, shareData] = await Promise.all([
    forceFresh ? quantFetch(`/api/stocks/${enc}/financials`, { limit: 40 }, { fresh: true }) : fetchFinancialsChecked(code, 40),
    quantFetch(`/api/stocks/${enc}/kline`, { adjust: "none", limit: 1250 }, forceFresh ? { fresh: true } : undefined),
    quantFetch(`/api/stocks/${enc}/kline`, { adjust: "forward", limit: 750 }, forceFresh ? { fresh: true } : undefined),
    fetchSharesSafe(code, 80, forceFresh)
  ]);
  const snap = evaluateStockValuation({
    finData: fin,
    kUnadj: kNone,
    kAdj: kFwd,
    shareData,
    valWindow: 1250,
    valAlignMode: STATE.stock.valAlignMode || "pit",
    dcfRMode: STATE.compare.rMode
  });
  if (snap.name) STATE.compare.names[code] = snap.name;
  STATE.compare.cache[code] = { fin, kNone, kFwd, shareData, snap };
  delete STATE.compare.errors[code];
}

let cmpLoadSeq = 0;

export async function loadComparePeers(forceReload = false) {
  const seq = ++cmpLoadSeq;
  const codes = [...STATE.compare.codes];
  const statusEl = document.getElementById("cmp-status");
  if (!codes.length) {
    STATE.compare.loading = false;
    STATE.compare.loaded = true;
    STATE.compare.dirty = false;
    if (statusEl) statusEl.textContent = "篮子为空";
    renderCompareResults();
    return;
  }

  const needFetch = forceReload ? codes : codes.filter(c => !STATE.compare.cache[c]);
  if (!needFetch.length) {
    STATE.compare.loading = false;
    STATE.compare.loaded = true;
    STATE.compare.dirty = false;
    if (statusEl) statusEl.textContent = `已就绪 · ${codes.length} 只标的（本地内存复用）`;
    renderCompareResults();
    return;
  }

  STATE.compare.loading = true;
  let done = 0;
  if (statusEl) statusEl.textContent = `正在批量拉取并测算 (0 / ${needFetch.length})…`;

  // Split into up to 2 parallel chunks of 5 so large baskets paint progressively while minimizing DB scans
  const chunks = [];
  const chunkSize = needFetch.length > 5 ? 5 : needFetch.length;
  for (let i = 0; i < needFetch.length; i += chunkSize) {
    chunks.push(needFetch.slice(i, i + chunkSize));
  }

  let finishedChunks = 0;
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const res = await fetchStockBundlesBatch(
          chunk,
          { klineLimit: 1250, finLimit: 40, sharesLimit: 200 },
          forceReload ? { fresh: true } : undefined
        );
        if (seq !== cmpLoadSeq) return;
        for (const c of chunk) {
          if (res.items[c]) {
            try {
              storeCompareBundle(c, res.items[c]);
            } catch (err) {
              STATE.compare.errors[c] = err?.message || "测算失败";
            }
          } else {
            try {
              await fetchOneComparePeer(c, forceReload);
            } catch (fbErr) {
              if (seq !== cmpLoadSeq) return;
              STATE.compare.errors[c] = fbErr?.message || res.errors[c] || "请求失败";
            }
          }
          if (seq !== cmpLoadSeq) return;
          done++;
        }
      } catch (err) {
        if (seq !== cmpLoadSeq) return;
        for (const c of chunk) {
          try {
            await fetchOneComparePeer(c, forceReload);
          } catch (fbErr) {
            if (seq !== cmpLoadSeq) return;
            STATE.compare.errors[c] = fbErr?.message || err?.message || "请求失败";
          }
          if (seq !== cmpLoadSeq) return;
          done++;
        }
      } finally {
        if (seq === cmpLoadSeq) {
          finishedChunks++;
          if (statusEl) statusEl.textContent = `测算进度 ${done} / ${needFetch.length}…`;
          if (chunks.length > 1 && finishedChunks < chunks.length) {
            renderCompareBasketTags();
            renderCompareResults();
          }
        }
      }
    })
  );

  if (seq !== cmpLoadSeq) return;

  STATE.compare.loading = false;
  STATE.compare.loaded = true;
  STATE.compare.dirty = false;

  const okCount = codes.filter(c => STATE.compare.cache[c]?.snap).length;
  const errCount = codes.length - okCount;
  if (statusEl) {
    statusEl.textContent = errCount > 0
      ? `已计算 ${okCount} 只 · ${errCount} 只拉取失败`
      : `对比已就绪 · 共 ${okCount} 只标的`;
  }
  renderCompareBasketTags();
  renderCompareResults();
}

let _cmpRowsMemo = {
  key: "",
  snaps: [],
  rows: []
};

export function getCompareRows() {
  const opts = {
    rMode: STATE.compare.rMode,
    scenario: STATE.compare.scenario,
    netCashAdj: STATE.compare.netCashAdj,
    rimAllowBelowBook: STATE.compare.rimAllowBelowBook
  };
  const key = `${opts.rMode}|${opts.scenario}|${opts.netCashAdj ? 1 : 0}|${opts.rimAllowBelowBook ? 1 : 0}`;
  const snaps = [];
  for (const c of STATE.compare.codes) {
    const cached = STATE.compare.cache[c];
    if (cached?.snap) snaps.push(cached.snap);
  }
  if (
    _cmpRowsMemo.key === key &&
    _cmpRowsMemo.snaps.length === snaps.length &&
    _cmpRowsMemo.snaps.every((s, i) => s === snaps[i])
  ) {
    return _cmpRowsMemo.rows;
  }
  const rows = snaps.map(snap => computePeerMetrics(snap, opts));
  _cmpRowsMemo = { key, snaps, rows };
  return rows;
}

export function niceAxisRange(vals, forceZeroMin = false, clampSpan = null) {
  const clean = vals.filter(v => v !== null && v !== undefined && Number.isFinite(v));
  if (!clean.length) return [0, 10];
  const rawMin = Math.min(...clean);
  let lo = rawMin;
  let hi = Math.max(...clean);
  let span = hi - lo;
  if (span < 1e-6) {
    const d = Math.max(1, Math.abs(lo) * 0.25);
    lo -= d;
    hi += d;
    span = hi - lo;
  }
  lo -= span * 0.14;
  hi += span * 0.16;
  if (forceZeroMin && rawMin >= 0) lo = Math.max(0, lo);
  if (clampSpan) {
    lo = Math.max(clampSpan[0], lo);
    hi = Math.min(clampSpan[1], hi);
  }
  if (hi - lo < 1e-6) hi = lo + 1;
  return [lo, hi];
}

export function makeTicks(lo, hi, targetCount = 5) {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const rough = span / targetCount;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let step = mag;
  if (norm >= 5) step = 5 * mag;
  else if (norm >= 2) step = 2 * mag;
  const first = Math.ceil(lo / step) * step;
  const out = [];
  for (let v = first; v <= hi + step * 1e-6; v += step) {
    out.push(+v.toFixed(6));
  }
  return out.length ? out : [lo, hi];
}

export function renderCompareScatter(rows) {
  const wrap = document.getElementById("cmp-scatter-wrap");
  const svg = document.getElementById("cmp-scatter-svg");
  const tt = document.getElementById("cmp-scatter-tooltip");
  if (!wrap || !svg) return;
  if (tt) tt.style.display = "none";

  const mode = STATE.compare.scatterMode || "div_return_stab";
  const isDivMode = STATE.compare.researchMode === "dividend";
  const isQualMode = STATE.compare.researchMode === "quality";
  const isCycleMode = STATE.compare.researchMode === "cycle";
  const hz = STATE.compare.horizon || "ttm";
  const elMode = STATE.compare.divElasticityMode || "dps_cagr";
  const rkMode = STATE.compare.divRiskAxis || "max_dd";
  const qvMode = STATE.compare.qualValAxis || "pe_norm";
  const qGrow = STATE.compare.qualGrowAxis || "g_cagr";
  const qComp = STATE.compare.qualCompAxis || "bogle_ret";
  const qCompY = STATE.compare.qualCompYAxis || "pb";
  const qCompEff = (qCompY !== "roe_vol" && qComp === "roe_pb") ? "bogle_ret" : qComp;
  const qcMode = STATE.compare.qualCashAxis || "cash_conv";
  const cycQualX = STATE.compare.cycleQualXAxis || "roe_5y";
  const cycQualY = STATE.compare.cycleQualYAxis || "pb";
  const cycOdds = STATE.compare.cycleOddsAxis || "roe_pb_5y";
  const cycInflect = STATE.compare.cycleInflectAxis || "cycle_pct";
  const cycMoat = STATE.compare.cycleMoatAxis || "health";
  const cycSafety = STATE.compare.cycleSafetyAxis || "ocf_capex_5y";
  const cycElast = STATE.compare.cycleElastAxis || "peak_yield";
  const cycElastY = STATE.compare.cycleElastYAxis || "pb";
  const hzLabel = hz === "5y" ? "5年均" : (hz === "3y" ? "3年均" : "TTM");
  const ltTag = hz === "5y" ? "5年" : "3年";
  const allFin = rows.length > 0 && rows.every(r => r.isFinancial);
  const configs = {
    cycle_quality_pb: {
      xLabel: cycQualX === "health"
        ? "5Y财务健康评分 (0~100 · 杠杆/现金/造血/韧性)"
        : (cycQualX === "roic_5y"
          ? "5年平均 ROIC (% · 跨周期资本回报)"
          : (cycQualX === "gm_5y"
            ? "5年平均毛利率 (% · 跨周期产品力/成本优势)"
            : "5年完整周期平均 ROE (% · 越右长期赚钱能力越强)")),
      yLabel: cycQualY === "ev_ebit_norm"
        ? "5年正常化 EV/EBIT (倍 · 去亏损畸变 · 越低越便宜)"
        : "当前市净率 PB (绝对倍数 · <1.0x破净 · 越低越便宜)",
      subtitle: `横轴${cycQualX === "health" ? "近 5 年综合财务健康评分（当季亏损仍可识别长周期龙头）" : (cycQualX === "roic_5y" ? "近 5 年完整周期平均 ROIC" : (cycQualX === "gm_5y" ? "近 5 年平均毛利率" : "近 5 年完整周期平均 ROE"))} · 纵轴${cycQualY === "ev_ebit_norm" ? "5Y 正常化 EV/EBIT" : "当前绝对 PB（不受历史炒作高点 PB 假便宜误导）"} · 右下代表跨周期质优且真便宜`,
      badge: "占优区：长周期质地优异 · 绝对估值便宜",
      badgePos: "br",
      forceZeroX: cycQualX === "health",
      ...(cycQualX === "health" ? { clampX: [0, 100] } : {}),
      forceZeroY: true,
      xFmt: v => (cycQualX === "health" ? `${v.toFixed(0)}分` : `${v.toFixed(1)}%`),
      yFmt: v => (cycQualY === "ev_ebit_norm" ? `${v.toFixed(1)}x` : `${v.toFixed(2)}x`),
      getX: r => (cycQualX === "health"
        ? r.cycHealthScore
        : (cycQualX === "roic_5y"
          ? (r.roic5yMean ?? r.roic3yMean)
          : (cycQualX === "gm_5y" ? r.ttmGmMean5y : (r.roeMean5y ?? r.roeMean3y)))),
      getY: r => (cycQualY === "ev_ebit_norm" ? (r.evToEbitNorm5y ?? r.evToEbitNorm3y) : r.pb)
    },
    cycle_supply_safety: {
      xLabel: cycMoat === "debt_5y"
        ? "5年平均资产负债率 (% · 越左长期杠杆越克制)"
        : (cycMoat === "gm_5y"
          ? "5年平均毛利率 (% · 跨周期成本护城河)"
          : "5Y财务健康评分 (0~100 · 杠杆/现金/造血/韧性)"),
      yLabel: cycSafety === "fcf_assets_5y"
        ? "5年平均自由现金流 / 总资产 (% · >0跨周期净造血)"
        : (cycSafety === "cash_debt_5y"
          ? "5年平均货币资金 / 负债比 (% · 越厚越抗寒)"
          : "5年累计 OCF / CapEx (倍 · ≥1.0x靠自身造血覆盖扩产)"),
      subtitle: `横轴${cycMoat === "debt_5y" ? "5 年平均负债率（衡量跨周期加杠杆节制度）" : (cycMoat === "gm_5y" ? "5 年平均毛利率" : "5Y 长期财务健康评分（综合负债、现金垫、造血比与正盈利季占比）")} · 纵轴${cycSafety === "fcf_assets_5y" ? "5 年平均 FCF / 总资产" : (cycSafety === "cash_debt_5y" ? "5 年平均现金覆盖负债比" : "5 年累计经营现金流覆盖资本开支倍数（≥1.0x 自给自足）")} · 专筛整轮周期财务最好的真龙头`,
      badge: cycMoat === "debt_5y" ? "占优区：低长期负债 · 强跨周期造血" : "占优区：长期财务健康 · 强跨周期造血",
      badgePos: cycMoat === "debt_5y" ? "tl" : "tr",
      forceZeroX: cycMoat !== "gm_5y",
      ...(cycMoat === "health" ? { clampX: [0, 100] } : {}),
      forceZeroY: cycSafety === "cash_debt_5y",
      xFmt: v => (cycMoat === "health" ? `${v.toFixed(0)}分` : `${v.toFixed(1)}%`),
      yFmt: v => (cycSafety === "ocf_capex_5y" ? `${v.toFixed(2)}x` : (cycSafety === "fcf_assets_5y" ? `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` : `${v.toFixed(0)}%`)),
      getX: r => (cycMoat === "debt_5y"
        ? r.debtRatio5yMean
        : (cycMoat === "gm_5y" ? r.ttmGmMean5y : r.cycHealthScore)),
      getY: r => (cycSafety === "fcf_assets_5y"
        ? r.fcfToAssets5yPct
        : (cycSafety === "cash_debt_5y" ? r.cashToDebt5yMean : r.ocfToCapex5y))
    },
    cycle_elasticity_val: {
      xLabel: cycElast === "gm_elast"
        ? "毛利+1pp盈利弹性 = TTM营收 ÷ 总市值 × 1% (% · 即 1/PS)"
        : (cycElast === "rev_ev_5y"
          ? "5年均营收 / 企业价值 EV (倍 · 单位EV买到的产能体量)"
          : "5年峰值盈利收益率 = 5Y峰值净利 ÷ 总市值 (% · 越右弹性越大)"),
      yLabel: cycElastY === "ev_ebit_norm"
        ? "5年正常化 EV/EBIT (倍 · 越低越便宜)"
        : (cycElastY === "pb_med_ratio"
          ? "当前 PB ÷ 5年PB中位数 (倍 · <1.0x低于中位)"
          : "当前市净率 PB (绝对倍数 · <1.0x破净 · 越低越便宜)"),
      subtitle: `横轴${cycElast === "gm_elast" ? "毛利率每修复 1pp 对应当前市值的税前弹性" : (cycElast === "rev_ev_5y" ? "5 年平均营收 / EV（重资产产能弹性）" : "近 5 年周期高点净利相对当前市值收益率")} · 纵轴${cycElastY === "ev_ebit_norm" ? "5Y 正常化 EV/EBIT" : (cycElastY === "pb_med_ratio" ? "当前 PB 相对 5 年中位数倍数" : "当前绝对 PB（防炒作高 PB）")} · 右下为高反转弹性且低估值标的`,
      badge: "占优区：高反转弹性 · 低绝对估值",
      badgePos: "br",
      forceZeroX: true,
      forceZeroY: true,
      xFmt: v => (cycElast === "rev_ev_5y" ? `${v.toFixed(2)}x` : (cycElast === "gm_elast" ? `${v.toFixed(2)}%` : `${v.toFixed(0)}%`)),
      yFmt: v => `${v.toFixed(2)}x`,
      getX: r => (cycElast === "gm_elast"
        ? r.gmElasticityPct
        : (cycElast === "rev_ev_5y" ? r.rev5yToEv : r.peakEarnYield5y)),
      getY: r => (cycElastY === "ev_ebit_norm"
        ? (r.evToEbitNorm5y ?? r.evToEbitNorm3y)
        : (cycElastY === "pb_med_ratio" ? r.pbToMed5y : r.pb))
    },
    cycle_odds_inflection: {
      xLabel: cycOdds === "ebit_norm_yield"
        ? "5年中枢 EBIT/EV 收益率 (% · 正常化盈利收益率 · 越右越便宜)"
        : (cycOdds === "pb_med_ratio"
          ? "相对5年PB中位折价 (%) · (1 - PB/P50 · >0低于5年中位)"
          : "跨周期 implied 回报 = 5Y均ROE ÷ 当前PB (% · 越右越便宜)"),
      yLabel: cycInflect === "gm_yoy"
        ? "单季毛利率同比 ΔGM YoY (pp · >0为右侧拐头)"
        : (cycInflect === "gm_qoq"
          ? "单季毛利率环比 ΔGM QoQ (pp · >0为边际回暖)"
          : "盈利周期分位 (TTM EBIT 在5Y峰谷区间 0%~100%)"),
      subtitle: `横轴${cycOdds === "ebit_norm_yield" ? "5 年正向中枢 EBIT/EV 收益率" : (cycOdds === "pb_med_ratio" ? "当前 PB 相对近 5 年中位数的折价率（剔除历史暴炒极值干扰）" : "5Y 平均 ROE ÷ 当前 PB（跨周期隐含估值回报）")} · 纵轴${cycInflect === "gm_yoy" ? "单季毛利率同比" : (cycInflect === "gm_qoq" ? "单季毛利率环比" : "当前盈利在近 5 年峰谷区间分位（右下=高回报低水位，警惕 >80% 顶峰接盘）")}`,
      badge: cycInflect === "cycle_pct" ? "占优区：高跨周期回报 · 盈利低分位" : "占优区：高跨周期回报 · 景气右侧拐头",
      badgePos: cycInflect === "cycle_pct" ? "br" : "tr",
      forceZeroX: false,
      forceZeroY: cycInflect === "cycle_pct",
      ...(cycInflect === "cycle_pct" ? { clampY: [0, 100] } : {}),
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => (cycInflect === "cycle_pct" ? `${v.toFixed(0)}%` : `${v >= 0 ? "+" : ""}${v.toFixed(1)}pp`),
      getX: r => (cycOdds === "ebit_norm_yield"
        ? (r.ebitNormYield5y ?? r.ebitNormYield3y)
        : (cycOdds === "pb_med_ratio" ? r.pbMedDiscountPct : (r.roeToPb5y ?? r.roeToPb3y))),
      getY: r => (cycInflect === "gm_yoy"
        ? r.qGmYoyPp
        : (cycInflect === "gm_qoq" ? r.qGmQoqPp : r.ebitCyclePct5y))
    },
    quality_roic_val: qvMode === "pb"
      ? {
          xLabel: hz === "ttm" ? "TTM ROE (%)" : `${ltTag}平均 ROE (%)`,
          yLabel: "当前市净率 PB (倍)",
          subtitle: `横轴 ${hz === "ttm" ? "TTM ROE" : ltTag + "平均 ROE"} · 纵轴当前 PB · 斜虚线为 PB = ROE / 同业平均折现率 r 合理估值前沿 · 右下角占优`,
          badge: `占优区：高${hz === "ttm" ? "" : ltTag}ROE · 低PB`,
          badgePos: "br",
          forceZeroX: false,
          forceZeroY: true,
          xFmt: v => `${v.toFixed(1)}%`,
          yFmt: v => `${v.toFixed(2)}x`,
          getX: r => (hz === "5y" ? r.roeMean5y : (hz === "3y" ? r.roeMean3y : r.roeTtm)),
          getY: r => r.pb
        }
      : {
          xLabel: hz === "3y"
            ? (allFin ? "3年 ROE 均值 (% · 金融)" : "3年 ROIC 均值 (% · 剔除杠杆)")
            : (allFin ? "5年 ROE 均值 (% · 金融)" : "5年 ROIC 均值 (% · 剔除杠杆)"),
          yLabel: hz === "ttm" ? "市盈率 PE_TTM (倍 · 越低越便宜)" : `${ltTag}均利 PE (倍 · 越低越便宜)`,
          subtitle: `横轴 ${hz === "3y" ? "3" : "5"} 年平均资本回报 ${allFin ? "ROE" : "ROIC"} · 纵轴${hz === "ttm" ? "当前 PE_TTM" : ltTag + "均利 PE"} · 斜射线为神奇公式前沿 (PE = 1.0×ROIC)，右下兼得高回报与低估值`,
          badge: "占优区：高ROIC · 低均利PE",
          badgePos: "br",
          forceZeroX: false,
          forceZeroY: true,
          xFmt: v => `${v.toFixed(1)}%`,
          yFmt: v => `${v.toFixed(1)}x`,
          getX: r => (hz === "3y" ? r.roic3yMean : (r.roic5yMean ?? r.roic3yMean)),
          getY: r => (hz === "5y" ? r.pe5yNorm : (hz === "3y" ? r.pe3yNorm : r.peTtm))
        },
    quality_roic_cash: qcMode === "ar_ratio"
      ? {
          xLabel: hz === "3y"
            ? (allFin ? "3年 ROE 均值 (% · 金融)" : "3年 ROIC 均值 (% · 剔除杠杆)")
            : (allFin ? "5年 ROE 均值 (% · 金融)" : "5年 ROIC 均值 (% · 剔除杠杆)"),
          yLabel: "应收账款 / TTM 营收 (% · 越低回款越真)",
          subtitle: `横轴 ${hz === "3y" ? "3" : "5"} 年平均 ROIC · 纵轴应收账款占营收比 · 斜射线下方占优，Y=35% 以上防渠道压货/回款恶化风险`,
          badge: "占优区：高ROIC · 低应收占比",
          badgePos: "br",
          forceZeroX: false,
          forceZeroY: true,
          xFmt: v => `${v.toFixed(1)}%`,
          yFmt: v => `${v.toFixed(1)}%`,
          getX: r => (hz === "3y" ? r.roic3yMean : (r.roic5yMean ?? r.roic3yMean)),
          getY: r => r.arToRevPct
        }
      : {
          xLabel: hz === "3y"
            ? (allFin ? "3年 ROE 均值 (% · 金融)" : "3年 ROIC 均值 (% · 剔除杠杆)")
            : (allFin ? "5年 ROE 均值 (% · 金融)" : "5年 ROIC 均值 (% · 剔除杠杆)"),
          yLabel: `${hz === "3y" ? "3年" : "5年"}盈利现金含量 OCF/归母净利 (倍)`,
          subtitle: `横轴 ${hz === "3y" ? "3" : "5"} 年平均 ROIC · 纵轴 ${hz === "3y" ? "3" : "5"} 年净现比 · 绿斜线平衡资本效率与现金含金量，Y=0.70x 以下为纸面富贵排雷红线`,
          badge: "占优区：高ROIC · 高盈利现金含量",
          badgePos: "tr",
          forceZeroX: false,
          forceZeroY: false,
          xFmt: v => `${v.toFixed(1)}%`,
          yFmt: v => `${v.toFixed(2)}x`,
          getX: r => (hz === "3y" ? r.roic3yMean : (r.roic5yMean ?? r.roic3yMean)),
          getY: r => (hz === "3y" ? (r.cashConv3y ?? r.cashConv5y) : (r.cashConv5y ?? r.cashConv3y))
        },
    div_return_stab: {
      xLabel: "综合股东回报率 (% · 股息+净回购)",
      yLabel: "分红稳定性评分 (0~100 · 连分/低CV/无缩水)",
      subtitle: "横轴综合股东回报率（现金股息+历史股本净回购） · 纵轴分红稳定性评分 · 绿斜线(稳健+10×回报≥115)平衡收益与确定性，Y=50分以下为红利陷阱红线",
      badge: "占优区：高股东回报 · 高稳定性",
      badgePos: "tr",
      forceZeroX: true,
      clampY: [0, 100],
      xFmt: v => `${v.toFixed(2)}%`,
      yFmt: v => `${v.toFixed(0)}分`,
      getX: r => r.shareholderYieldPct,
      getY: r => r.divStabilityScore
    },
    div_elast_cov: {
      xLabel: elMode === "forward_pot" ? "前瞻提息潜能 g₁×(1-派息率) (%)" : "历史股息弹性 DPS 3Y CAGR (%)",
      yLabel: allFin ? "盈利分红覆盖倍数 (x · 金融净利口径)" : "FCF 覆盖倍数 (x · FCF / (分红+回购))",
      subtitle: `横轴${elMode === "forward_pot" ? "前瞻提息潜能（盈利增速×留存比例）" : "近3年每股分红复合增速 DPS 3Y CAGR"} · 纵轴${hz === "3y" ? "3年均值" : "TTM"}现金流/盈利分红覆盖倍数 · 斜虚线衡量弹性与现金垫权衡，Y=1.0x 以下为透支警戒区`,
      badge: "占优区：提息高弹性 · 现金流充裕",
      badgePos: "tr",
      forceZeroX: false,
      forceZeroY: false,
      xFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
      yFmt: v => `${v.toFixed(2)}x`,
      getX: r => (elMode === "forward_pot" ? r.divElasticityForward : r.divCagr3y),
      getY: r => (hz === "3y" ? (r.fcf3yDivCoverage ?? r.fcfDivCoverage) : r.fcfDivCoverage)
    },
    div_return_risk: {
      xLabel: "综合股东回报率 (% · 股息+净回购)",
      yLabel: rkMode === "vol_3y" ? "近3年股价年化波动率 (% · 越低越稳)" : "近3年最大回撤幅度 (% · 越低越稳)",
      subtitle: `横轴综合股东回报率 · 纵轴近3年${rkMode === "vol_3y" ? "股价年化波动率" : "最大回撤幅度"} · 斜射线为「回报/风险」性价比前沿（越偏右下单位风险补偿越高）`,
      badge: `占优区：高回报 · ${rkMode === "vol_3y" ? "低波动" : "低回撤"}`,
      badgePos: "br",
      forceZeroX: true,
      forceZeroY: true,
      xFmt: v => `${v.toFixed(2)}%`,
      yFmt: v => `${v.toFixed(0)}%`,
      getX: r => r.shareholderYieldPct,
      getY: r => (rkMode === "vol_3y" ? r.vol3y : r.maxDd3yAbs)
    },
    pb_roe: {
      xLabel: hz === "ttm" ? "TTM ROE (%)" : `${ltTag}平均 ROE (%)`,
      yLabel: "当前市净率 PB (倍)",
      subtitle: `横轴 ${hz === "ttm" ? "TTM ROE" : ltTag + "平均 ROE"} · 纵轴当前 PB · 斜虚线为 PB = ROE / 同业平均折现率 r 合理估值前沿 · 右下角占优`,
      badge: `占优区：高${hz === "ttm" ? "" : ltTag}ROE · 低PB`,
      badgePos: "br",
      forceZeroX: false,
      forceZeroY: true,
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => `${v.toFixed(2)}x`,
      getX: r => (hz === "5y" ? r.roeMean5y : (hz === "3y" ? r.roeMean3y : r.roeTtm)),
      getY: r => r.pb
    },
    irr_upside: {
      xLabel: "现价隐含回报 IRR (%)",
      yLabel: "绝对估值空间 (%)",
      subtitle: "横轴现价隐含年化回报 IRR · 纵轴现价相对中性模型空间 · 右上象限兼备高回报与安全边际",
      badge: "占优区：高IRR · 正安全边际",
      badgePos: "tr",
      forceZeroX: false,
      forceZeroY: false,
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
      getX: r => r.impliedIrr,
      getY: r => r.dcfUpsidePct ?? r.rimUpsidePct
    },
    div_growth: {
      xLabel: "5年净利增速 g₁ → 近1Y边际增速 (%)",
      yLabel: "股东总回报率 (%)",
      subtitle: "横轴 5Y 增速基准 g₁（拖尾箭头指向近1Y增速） · 纵轴股东总回报率(股息+净回购) · 斜虚线为 10% 等回报线",
      badge: "占优区：高股东回报 · 高成长 / 向右加速",
      badgePos: "tr",
      forceZeroX: false,
      forceZeroY: true,
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => `${v.toFixed(2)}%`,
      getX: r => r.g1Base,
      getX2: r => r.npYoy1y,
      getY: r => r.shareholderYieldPct
    },
    pe_pct: {
      xLabel: "近5年 PE 历史分位 (%)",
      yLabel: hz === "ttm" ? "市盈率 PE_TTM (倍)" : `${ltTag}均利 PE (倍)`,
      subtitle: `横轴近 5 年 PIT+ASOF 历史 PE 分位 · 纵轴${hz === "ttm" ? "当前 PE_TTM" : "现市值 / " + ltTag + "平均净利"} · 左下象限为低估值兼低历史分位`,
      badge: "占优区：低PE · 低历史分位",
      badgePos: "bl",
      clampX: [0, 100],
      forceZeroY: true,
      xFmt: v => `${v.toFixed(0)}%`,
      yFmt: v => `${v.toFixed(1)}x`,
      getX: r => r.pePct5y,
      getY: r => (hz === "5y" ? r.pe5yNorm : (hz === "3y" ? r.pe3yNorm : r.peTtm))
    },
    cf_return: {
      xLabel: hz === "ttm" ? "FCF 收益率 (%)" : `${ltTag}平均 FCF 收益率 (%)`,
      yLabel: "股东总回报率 (%)",
      subtitle: `横轴 ${hz === "ttm" ? "TTM" : ltTag + "均值"} FCF/市值 · 纵轴股东总回报率(股息+净回购) · 斜线为「股东回报 = FCF (100% 覆盖线)」，右下为有余粮真现金牛`,
      badge: "占优区：高FCF · 股东回报全覆盖",
      badgePos: "br",
      forceZeroX: false,
      forceZeroY: true,
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => `${v.toFixed(2)}%`,
      getX: r => (hz === "5y" ? r.fcf5yYieldPct : (hz === "3y" ? r.fcf3yYieldPct : r.fcfYieldPct)),
      getY: r => r.shareholderYieldPct
    },
    roic_stability: {
      xLabel: hz === "3y"
        ? (allFin ? "3年 ROE 均值 (% · 金融)" : "3年 ROIC 均值 (% · 剔除杠杆)")
        : (allFin ? "5年 ROE 均值 (% · 金融)" : "5年 ROIC 均值 (% · 剔除杠杆)"),
      yLabel: `${hz === "3y" ? "3年" : "5年"} ROE 波动率 (% · 越低越稳)`,
      subtitle: `横轴 ${hz === "3y" ? "3" : "5"} 年平均资本回报 ROIC（金融股自动标注 ROE 代理） · 纵轴 ${hz === "3y" ? "3" : "5"} 年 ROE 波动率 · 斜射线为「ROIC/波动」效率前沿（右下占优）`,
      badge: "占优区：高ROIC · 低盈利波动",
      badgePos: "br",
      forceZeroX: false,
      forceZeroY: true,
      xFmt: v => `${v.toFixed(1)}%`,
      yFmt: v => `${v.toFixed(1)}%`,
      getX: r => (hz === "3y" ? r.roic3yMean : r.roic5yMean),
      getY: r => (hz === "3y" ? (r.roeVol3y ?? r.roeVol5y) : r.roeVol5y)
    },
    div_stability: {
      xLabel: "分红稳定性评分 (0~100 · 连分/波动/缩水)",
      yLabel: "股东总回报率 (%)",
      subtitle: "横轴分红稳定性综合评分（连续分红年数+5年低波动+零缩水） · 纵轴股东总回报率 · 右上象限为高息稳健真红利，左上防突击分红陷阱",
      badge: "占优区：高回报 · 稳健真红利",
      badgePos: "tr",
      clampX: [0, 100],
      forceZeroY: true,
      xFmt: v => `${v.toFixed(0)}分`,
      yFmt: v => `${v.toFixed(2)}%`,
      getX: r => r.divStabilityScore,
      getY: r => r.shareholderYieldPct
    },
    quality_compound_roiic: qGrow === "bogle_ret"
      ? {
          xLabel: `${ltTag}复利总回报 = 股东回报 + 净利增速 g (%)`,
          yLabel: `${ltTag}留存再投资效率 ROIIC (Δ净利÷累计留存 %)`,
          subtitle: `横轴 Bogle/Terry Smith 复利总回报（股东总回报 + ${ltTag}净利复合增速） · 纵轴留存再投资增量回报 ROIIC · 右上为「复利白马」（既能滚雪球留存、每留1元还赚高回报），左侧/偏下为「现金奶牛」，0%以下为价值毁灭`,
          badge: "占优区：复利白马 (高总回报 · 高再投资效率)",
          badgePos: "tr",
          forceZeroX: false,
          forceZeroY: false,
          xFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
          yFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
          getX: r => (hz === "5y" ? (r.bogleRet5y ?? r.bogleRet3y) : (r.bogleRet3y ?? r.bogleRet5y)),
          getY: r => (hz === "5y" ? (r.roiic5yPct ?? r.roiic3yPct) : (r.roiic3yPct ?? r.roiic5yPct))
        }
      : {
          xLabel: `${ltTag}净利复合增速 g → 近1Y增速 (%)`,
          yLabel: `${ltTag}留存再投资效率 ROIIC (Δ净利÷累计留存 %)`,
          subtitle: `横轴 ${ltTag}净利复合增速（拖尾箭头指向近1Y增速） · 纵轴每留存1元利润的增量回报 ROIIC · 右上为真正把高ROIC再投资出去的「复利白马」，左侧为「现金奶牛」，Y<0%为无效/负效扩产`,
          badge: "占优区：复利白马 (高增速g · 高再投资效率)",
          badgePos: "tr",
          forceZeroX: false,
          forceZeroY: false,
          xFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
          yFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
          getX: r => (hz === "5y" ? (r.npCagr5y ?? r.g1Base) : (r.npCagr3y ?? r.g1Base)),
          getX2: r => r.npYoy1y,
          getY: r => (hz === "5y" ? (r.roiic5yPct ?? r.roiic3yPct) : (r.roiic3yPct ?? r.roiic5yPct))
        },
    long_term_roe_pb: qCompY === "pb"
      ? (qCompEff === "irr"
        ? {
            xLabel: "现价隐含年化回报 IRR (% · 含成长复利)",
            yLabel: "当前市净率 PB (倍 · 越低越便宜)",
            subtitle: "横轴两阶段 DCF 现价隐含年化回报 IRR · 纵轴当前市净率 PB · 绿斜射线为「同业中位 PB/IRR」前沿，越偏右下性价比越高",
            badge: "占优区：高隐含 IRR · 低 PB",
            badgePos: "br",
            forceZeroX: false,
            forceZeroY: true,
            xFmt: v => `${v.toFixed(1)}%`,
            yFmt: v => `${v.toFixed(2)}x`,
            getX: r => r.impliedIrr,
            getY: r => r.pb
          }
        : {
            xLabel: `${ltTag}复利总回报 = 股东回报 + 净利增速 g (%)`,
            yLabel: "当前市净率 PB (倍 · 越低越便宜)",
            subtitle: `横轴 ${ltTag}复利总回报（股东回报率 + ${ltTag}净利复合增速 g） · 纵轴当前市净率 PB · 绿斜射线为「同业中位 PB/总回报」前沿，越偏右下代表相同复利回报下付出的 PB 越低（性价比越高）`,
            badge: "占优区：高复利总回报 · 低 PB/总回报",
            badgePos: "br",
            forceZeroX: false,
            forceZeroY: true,
            xFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
            yFmt: v => `${v.toFixed(2)}x`,
            getX: r => (hz === "5y" ? (r.bogleRet5y ?? r.bogleRet3y) : (r.bogleRet3y ?? r.bogleRet5y)),
            getY: r => r.pb
          })
      : (qCompY === "pe_norm"
        ? (qCompEff === "irr"
          ? {
              xLabel: "现价隐含年化回报 IRR (% · 含成长复利)",
              yLabel: hz === "ttm" ? "市盈率 PE_TTM (倍 · 越低越便宜)" : `${ltTag}均利 PE (倍 · 越低越便宜)`,
              subtitle: `横轴现价隐含年化回报 IRR · 纵轴${hz === "ttm" ? "当前 PE_TTM" : ltTag + "均利 PE"} · 绿斜射线为同业中位 PE/IRR 前沿，右下兼顾高隐含回报与低倍数`,
              badge: "占优区：高隐含 IRR · 低均利 PE",
              badgePos: "br",
              forceZeroX: false,
              forceZeroY: true,
              xFmt: v => `${v.toFixed(1)}%`,
              yFmt: v => `${v.toFixed(1)}x`,
              getX: r => r.impliedIrr,
              getY: r => (hz === "5y" ? (r.pe5yNorm ?? r.peTtm) : (hz === "3y" ? (r.pe3yNorm ?? r.peTtm) : r.peTtm))
            }
          : {
              xLabel: `${ltTag}复利总回报 = 股东回报 + 净利增速 g (%)`,
              yLabel: hz === "ttm" ? "市盈率 PE_TTM (倍 · 越低越便宜)" : `${ltTag}均利 PE (倍 · 越低越便宜)`,
              subtitle: `横轴 ${ltTag}复利总回报（股东回报率 + ${ltTag}净利复合增速 g） · 纵轴${hz === "ttm" ? "当前 PE_TTM" : ltTag + "均利 PE"} · 绿斜射线为「同业中位 PEGY」前沿（辅以 PEGY=1.0x 黄金基准），越偏右下性价比越高`,
              badge: "占优区：高复利总回报 · 低 PEGY",
              badgePos: "br",
              forceZeroX: false,
              forceZeroY: true,
              xFmt: v => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
              yFmt: v => `${v.toFixed(1)}x`,
              getX: r => (hz === "5y" ? (r.bogleRet5y ?? r.bogleRet3y) : (r.bogleRet3y ?? r.bogleRet5y)),
              getY: r => (hz === "5y" ? (r.pe5yNorm ?? r.peTtm) : (hz === "3y" ? (r.pe3yNorm ?? r.peTtm) : r.peTtm))
            })
        : (qCompEff === "roe_pb"
          ? {
              xLabel: `${ltTag}平均 ROE / 当前 PB (% · 长期账面性价比)`,
              yLabel: `${ltTag} ROE 波动率 (% · 越低越稳)`,
              subtitle: `横轴 ${ltTag}平均 ROE / 当前 PB（长期隐含账面回报，当前口径：${hzLabel}） · 纵轴 ${ltTag} ROE 波动率 · 斜射线为「长期性价比/波动」效率前沿，越偏右下越稳健超值`,
              badge: `占优区：高${ltTag} ROE/PB · 低盈利波动`,
              badgePos: "br",
              forceZeroX: false,
              forceZeroY: true,
              xFmt: v => `${v.toFixed(1)}%`,
              yFmt: v => `${v.toFixed(1)}%`,
              getX: r => (hz === "5y" ? r.roeToPb5y : r.roeToPb3y),
              getY: r => (hz === "5y" ? r.roeVol5y : (r.roeVol3y ?? r.roeVol5y))
            }
          : (qCompEff === "irr"
            ? {
                xLabel: "现价隐含年化回报 IRR (% · 含成长复利)",
                yLabel: `${ltTag} ROE 波动率 (% · 越低越稳)`,
                subtitle: `横轴两阶段 DCF 现价隐含年化回报 IRR（综合当下估值与长期增速 g₁，避免静态 ROE/PB 错杀优质成长白马） · 纵轴 ${ltTag} ROE 波动率 · 斜射线为「风险调整复利前沿 (IRR ÷ 波动)」，越偏右下越稳健超值`,
                badge: "占优区：高隐含复利 IRR · 低盈利波动",
                badgePos: "br",
                forceZeroX: false,
                forceZeroY: true,
                xFmt: v => `${v.toFixed(1)}%`,
                yFmt: v => `${v.toFixed(1)}%`,
                getX: r => r.impliedIrr,
                getY: r => (hz === "5y" ? r.roeVol5y : (r.roeVol3y ?? r.roeVol5y))
              }
            : {
                xLabel: `${ltTag}复利总回报 = 股东回报 + 净利增速 g (%)`,
                yLabel: `${ltTag} ROE 波动率 (% · 越低越稳)`,
                subtitle: `横轴长期复利总回报（Bogle/Terry Smith 公式：股东回报率 + ${ltTag}净利复合增速 g，区分复利白马与零增长现金奶牛） · 纵轴 ${ltTag} ROE 波动率 · 斜射线衡量单位波动复利回报`,
                badge: "占优区：高复利总回报 · 低盈利波动",
                badgePos: "br",
                forceZeroX: false,
                forceZeroY: true,
                xFmt: v => `${v.toFixed(1)}%`,
                yFmt: v => `${v.toFixed(1)}%`,
                getX: r => (hz === "5y" ? (r.bogleRet5y ?? r.bogleRet3y) : (r.bogleRet3y ?? r.bogleRet5y)),
                getY: r => (hz === "5y" ? r.roeVol5y : (r.roeVol3y ?? r.roeVol5y))
              })))
  };
  const cfg = configs[mode] || configs.pb_roe;
  const subEl = document.getElementById("cmp-scatter-subtitle");
  if (subEl) subEl.textContent = cfg.subtitle;

  const pts = rows
    .map(r => ({
      row: r,
      x: cfg.getX(r),
      x2: typeof cfg.getX2 === "function" ? cfg.getX2(r) : null,
      y: cfg.getY(r)
    }))
    .filter(p => p.x !== null && p.y !== null && Number.isFinite(p.x) && Number.isFinite(p.y));

  const w = Math.max(290, wrap.clientWidth || 720);
  const isNarrow = w < 480;
  const h = isNarrow ? 340 : 420;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);

  if (!pts.length) {
    const isAllFinCycleNonFin = !STATE.compare.loading && allFin && (
      mode === "cycle_supply_safety"
      || mode === "cycle_odds_inflection"
      || (mode === "cycle_quality_pb" && (cycQualX === "health" || cycQualX === "gm_5y" || cycQualY === "ev_ebit_norm"))
      || (mode === "cycle_elasticity_val" && (cycElast !== "peak_yield" || cycElastY === "ev_ebit_norm"))
    );
    if (isAllFinCycleNonFin) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2 - 8}" text-anchor="middle" fill="#6B7280" font-size="${isNarrow ? 11.5 : 13}" font-family="Noto Sans SC, sans-serif"><tspan x="${w / 2}" dy="0">EV/EBIT、单季毛利率与 CapEx 仅适用于非金融实业标的</tspan><tspan x="${w / 2}" dy="18">请添加实业标的，或切换赔率/景气轴至「ΔROE边际差」</tspan></text>`;
    } else if (isNarrow && !STATE.compare.loading) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2 - 8}" text-anchor="middle" fill="#6B7280" font-size="12" font-family="Noto Sans SC, sans-serif"><tspan x="${w / 2}" dy="0">当前篮子暂无足够有效散点数据</tspan><tspan x="${w / 2}" dy="18">请添加标的或切换上方对比模式</tspan></text>`;
    } else {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="${isNarrow ? 12 : 13}" font-family="Noto Sans SC, sans-serif">${STATE.compare.loading ? "正在加载同业标的并测算…" : "当前篮子暂无足够的有效散点数据（请添加或切换指标模式）"}</text>`;
    }
    return;
  }

  const pad = isNarrow ? { l: 46, r: 16, t: 26, b: 44 } : { l: 58, r: 28, t: 28, b: 48 };
  const plotW = Math.max(120, w - pad.l - pad.r);
  const plotH = Math.max(120, h - pad.t - pad.b);

  const showArrows = (mode === "div_growth" || (mode === "quality_compound_roiic" && qGrow === "g_cagr")) && Boolean(STATE.compare.showGrowthArrows);
  const showRings = Boolean(STATE.compare.showRiskRings);
  const xValsForRange = [];
  for (const p of pts) {
    xValsForRange.push(p.x);
    if (showArrows && p.x2 != null && Number.isFinite(p.x2)) {
      xValsForRange.push(p.x2);
    }
  }

  const [xLo, xHi] = niceAxisRange(xValsForRange, cfg.forceZeroX, cfg.clampX || null);
  const [yLo, yHi] = niceAxisRange(pts.map(p => p.y), cfg.forceZeroY, cfg.clampY || null);
  const toPxX = (v) => pad.l + ((v - xLo) / (xHi - xLo)) * plotW;
  const toPxY = (v) => pad.t + plotH - ((v - yLo) / (yHi - yLo)) * plotH;

  const xTicks = makeTicks(xLo, xHi, isNarrow ? 4 : 6);
  const yTicks = makeTicks(yLo, yHi, 5);

  const parts = [];
  parts.push(
    `<defs>` +
      `<clipPath id="cmp-plot-clip"><rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" /></clipPath>` +
      `<marker id="cmp-arrow-up" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0.5 L5.5,3 L0,5.5 z" fill="#0F766E" /></marker>` +
      `<marker id="cmp-arrow-down" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0.5 L5.5,3 L0,5.5 z" fill="#DC2626" /></marker>` +
    `</defs>`
  );
  parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);

  // Frontier / Sloped Efficiency & Hard-Floor Reference Lines inside clipPath
  const refParts = [];
  const avgR = median(rows.map(r => r.rUsed)) || 8.0;
  const xSpan = Math.max(1e-6, xHi - xLo);
  const ySpan = Math.max(1e-6, yHi - yLo);
  const addSlopeRegion = (yFn, side, fill) => {
    const xA = xLo - xSpan * 0.25;
    const xB = xHi + xSpan * 0.25;
    const yA = yFn(xA);
    const yB = yFn(xB);
    if (!Number.isFinite(yA) || !Number.isFinite(yB)) return;
    const yEdge = side === "above"
      ? Math.max(yHi + ySpan * 2.5, yA + ySpan, yB + ySpan)
      : Math.min(yLo - ySpan * 2.5, yA - ySpan, yB - ySpan);
    const ptsAttr = [
      `${toPxX(xA).toFixed(1)},${toPxY(yA).toFixed(1)}`,
      `${toPxX(xB).toFixed(1)},${toPxY(yB).toFixed(1)}`,
      `${toPxX(xB).toFixed(1)},${toPxY(yEdge).toFixed(1)}`,
      `${toPxX(xA).toFixed(1)},${toPxY(yEdge).toFixed(1)}`
    ].join(" ");
    refParts.push(`<polygon points="${ptsAttr}" fill="${fill}" />`);
  };
  const refLabelSpecs = [];
  const addSlopeLine = (yFn, stroke, width, dash, opacity, label, labelColor, preferSide = "right") => {
    const y0 = yFn(xLo);
    const y1 = yFn(xHi);
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) return;
    const xA = xLo - xSpan * 0.25;
    const xB = xHi + xSpan * 0.25;
    const yA = yFn(xA);
    const yB = yFn(xB);
    if (!Number.isFinite(yA) || !Number.isFinite(yB)) return;
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : "";
    refParts.push(`<line x1="${toPxX(xA).toFixed(1)}" y1="${toPxY(yA).toFixed(1)}" x2="${toPxX(xB).toFixed(1)}" y2="${toPxY(yB).toFixed(1)}" stroke="${stroke}" stroke-width="${width}"${dashAttr} opacity="${opacity}" />`);
    if (!label) return;
    // Intersect line with visible box [xLo, xHi] x [yLo, yHi] so label always sits cleanly inside chart
    const slope = (y1 - y0) / xSpan;
    let visX0 = xLo;
    let visX1 = xHi;
    if (Math.abs(slope) > 1e-9) {
      const txLo = xLo + (yLo - y0) / slope;
      const txHi = xLo + (yHi - y0) / slope;
      visX0 = Math.max(visX0, Math.min(txLo, txHi));
      visX1 = Math.min(visX1, Math.max(txLo, txHi));
    } else if (y0 < yLo || y0 > yHi) {
      return;
    }
    if (visX1 <= visX0 + xSpan * 0.04) return;
    refLabelSpecs.push({ yFn, visX0, visX1, label, labelColor: labelColor || stroke, preferSide });
  };
  const drawZeroX = () => {
    if (xLo < 0 && xHi > 0) {
      const xz = toPxX(0);
      refParts.push(`<line x1="${xz.toFixed(1)}" y1="${pad.t}" x2="${xz.toFixed(1)}" y2="${pad.t + plotH}" stroke="#9CA3AF" stroke-width="1" stroke-dasharray="3 3" />`);
    }
  };

  if (mode === "div_return_stab") {
    // Sloped iso-value frontier: Stability + 10 * Yield >= 115, with hard floor Stability = 50
    addSlopeRegion(x => 115 - 10 * x, "above", "rgba(15,118,110,0.065)");
    const ry50 = toPxY(50);
    const brH = Math.max(0, pad.t + plotH - Math.max(pad.t, ry50));
    if (brH > 0) {
      refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ry50)}" width="${plotW}" height="${brH}" fill="rgba(185,28,28,0.055)" />`);
    }
    drawZeroX();
    addSlopeLine(x => 115 - 10 * x, "#0F766E", 1.35, "5 4", 0.85, "综合优势边界 (稳健+10×回报≥115)", "#0F766E", "right");
    refParts.push(`<line x1="${pad.l}" y1="${ry50}" x2="${pad.l + plotW}" y2="${ry50}" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.8" />`);
    if (ry50 >= pad.t + 14 && ry50 <= pad.t + plotH - 4) {
      refParts.push(`<text x="${pad.l + 8}" y="${ry50 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">稳定性红线 50分</text>`);
    }
  } else if (mode === "div_elast_cov") {
    // Hard solvency floor at Y=1.0x + sloped elasticity-coverage iso-value frontier
    const slope = elMode === "forward_pot" ? -0.20 : -0.08;
    const baseInter = elMode === "forward_pot" ? 2.00 : 1.90;
    addSlopeRegion(x => baseInter + slope * x, "above", "rgba(15,118,110,0.065)");
    const ry1 = toPxY(1.0);
    const lowH = Math.max(0, pad.t + plotH - Math.max(pad.t, ry1));
    if (lowH > 0) {
      refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ry1)}" width="${plotW}" height="${lowH}" fill="rgba(185,28,28,0.055)" />`);
    }
    drawZeroX();
    const medInter = median(pts.map(p => p.y - slope * p.x));
    if (medInter != null && Math.abs(medInter - baseInter) > 0.08) {
      addSlopeLine(x => medInter + slope * x, "#6B7280", 1.0, "3 4", 0.65, "同业中位边界", "#6B7280", "left");
    }
    addSlopeLine(
      x => baseInter + slope * x,
      "#0F766E",
      1.35,
      "5 4",
      0.85,
      elMode === "forward_pot" ? "弹性-覆盖综合边界" : "增速-覆盖综合边界",
      "#0F766E",
      "right"
    );
    refParts.push(`<line x1="${pad.l}" y1="${ry1}" x2="${pad.l + plotW}" y2="${ry1}" stroke="#DC2626" stroke-width="1.3" stroke-dasharray="5 4" opacity="0.82" />`);
    if (ry1 >= pad.t + 14 && ry1 <= pad.t + plotH - 4) {
      refParts.push(`<text x="${pad.l + 8}" y="${ry1 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">1.0x 覆盖警戒线</text>`);
    }
  } else if (mode === "div_return_risk") {
    // Upward Sharpe/Calmar efficiency ray: Y = X / ratio (below & right = higher return per unit risk)
    const baseRatio = rkMode === "vol_3y" ? 0.17 : 0.16;
    const rkBad = rkMode === "vol_3y" ? 42 : 45;
    addSlopeRegion(x => x / baseRatio, "below", "rgba(15,118,110,0.065)");
    const ryBad = toPxY(rkBad);
    const badH = Math.max(0, Math.min(pad.t + plotH, ryBad) - pad.t);
    if (badH > 0) {
      refParts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${badH}" fill="rgba(185,28,28,0.04)" />`);
    }
    drawZeroX();
    const posRatios = pts.filter(p => p.x > 0 && p.y > 0.5).map(p => p.x / p.y);
    const medRatio = posRatios.length >= 2 ? median(posRatios) : null;
    if (medRatio != null && Math.abs(medRatio - baseRatio) > 0.015) {
      addSlopeLine(x => x / medRatio, "#6B7280", 1.0, "3 4", 0.7, `同业中位 (${medRatio.toFixed(2)}x)`, "#6B7280", "mid");
    }
    addSlopeLine(
      x => x / baseRatio,
      "#0F766E",
      1.35,
      "5 4",
      0.85,
      rkMode === "vol_3y" ? `回报/波动前沿 (${baseRatio.toFixed(2)}x)` : `Calmar 效率前沿 (${baseRatio.toFixed(2)}x)`,
      "#0F766E",
      "right"
    );
  } else if (mode === "cycle_quality_pb") {
    drawZeroX();
    if (cycQualY === "pb") {
      const ry1 = toPxY(1.0);
      if (ry1 >= pad.t && ry1 <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ry1}" x2="${pad.l + plotW}" y2="${ry1}" stroke="#0F766E" stroke-width="1.15" stroke-dasharray="4 3" opacity="0.72" />`);
        if (ry1 >= pad.t + 14 && ry1 <= pad.t + plotH - 4) {
          refParts.push(`<text x="${pad.l + 8}" y="${ry1 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">1.0x 破净重置底线</text>`);
        }
      }
      if (cycQualX === "roe_5y" || cycQualX === "roic_5y") {
        addSlopeRegion(x => x / 8.0, "below", "rgba(15,118,110,0.065)");
        const posSlopes = pts.filter(p => p.x > 1 && p.y > 0).map(p => p.y / p.x);
        const medSlope = posSlopes.length >= 2 ? clamp(median(posSlopes), 0.03, 1.5) : null;
        if (medSlope != null && Math.abs(medSlope - 1 / 8.0) > 0.025) {
          addSlopeLine(x => medSlope * x, "#6B7280", 1.0, "3 4", 0.72, `同业中位 (5Y均/PB = ${(1 / medSlope).toFixed(1)}%)`, "#6B7280", "mid");
        }
        addSlopeLine(x => x / 8.0, "#0F766E", 1.35, "5 4", 0.88, "8% 跨周期回报前沿 (PB = 均回报/8%)", "#0F766E", "right");
      } else {
        const medX = median(pts.map(p => p.x));
        const medY = median(pts.map(p => p.y));
        const splitX = cycQualX === "health" ? 60 : (medX ?? 20);
        const splitY = medY ?? 2.0;
        const rxS = toPxX(splitX);
        const ryS = toPxY(splitY);
        if (rxS < pad.l + plotW && ryS < pad.t + plotH) {
          const optX = Math.max(pad.l, rxS);
          const optY = Math.max(pad.t, ryS);
          const optW = pad.l + plotW - optX;
          const optH = pad.t + plotH - optY;
          if (optW > 0 && optH > 0) {
            refParts.push(`<rect x="${optX.toFixed(1)}" y="${optY.toFixed(1)}" width="${optW.toFixed(1)}" height="${optH.toFixed(1)}" fill="rgba(15,118,110,0.065)" />`);
          }
        }
        if (rxS >= pad.l && rxS <= pad.l + plotW) {
          refParts.push(`<line x1="${rxS.toFixed(1)}" y1="${pad.t}" x2="${rxS.toFixed(1)}" y2="${pad.t + plotH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.75" />`);
          const lblAnchor = rxS > pad.l + plotW - 120 ? "end" : "start";
          const lblX = lblAnchor === "end" ? (rxS - 5) : (rxS + 5);
          refParts.push(`<text x="${lblX.toFixed(1)}" y="${pad.t + 14}" text-anchor="${lblAnchor}" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">${cycQualX === "health" ? "60分 财务健康分界" : `同业中位 (${splitX.toFixed(1)}%)`}</text>`);
        }
        if (ryS >= pad.t && ryS <= pad.t + plotH) {
          refParts.push(`<line x1="${pad.l}" y1="${ryS.toFixed(1)}" x2="${pad.l + plotW}" y2="${ryS.toFixed(1)}" stroke="#6B7280" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.72" />`);
        }
      }
    } else {
      const medX = median(pts.map(p => p.x));
      const medY = median(pts.map(p => p.y));
      const splitX = cycQualX === "health" ? 60 : (medX ?? 10);
      const splitY = medY ?? 15;
      const rxS = toPxX(splitX);
      const ryS = toPxY(splitY);
      if (rxS < pad.l + plotW && ryS < pad.t + plotH) {
        const optX = Math.max(pad.l, rxS);
        const optY = Math.max(pad.t, ryS);
        const optW = pad.l + plotW - optX;
        const optH = pad.t + plotH - optY;
        if (optW > 0 && optH > 0) {
          refParts.push(`<rect x="${optX.toFixed(1)}" y="${optY.toFixed(1)}" width="${optW.toFixed(1)}" height="${optH.toFixed(1)}" fill="rgba(15,118,110,0.065)" />`);
        }
      }
      if (rxS >= pad.l && rxS <= pad.l + plotW) {
        refParts.push(`<line x1="${rxS.toFixed(1)}" y1="${pad.t}" x2="${rxS.toFixed(1)}" y2="${pad.t + plotH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.75" />`);
      }
      if (ryS >= pad.t && ryS <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ryS.toFixed(1)}" x2="${pad.l + plotW}" y2="${ryS.toFixed(1)}" stroke="#6B7280" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.72" />`);
      }
    }
  } else if (mode === "cycle_odds_inflection") {
    drawZeroX();
    if (cycInflect === "cycle_pct") {
      const xAnchor = clamp(median(pts.map(p => p.x)) || 8, 4, 25);
      const yFn = x => clamp(25 + (35 / xAnchor) * x, 20, 85);
      addSlopeRegion(yFn, "below", "rgba(15,118,110,0.065)");
      const ryTop = toPxY(80);
      const topH = Math.max(0, Math.min(pad.t + plotH, ryTop) - pad.t);
      if (topH > 0) {
        refParts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${topH}" fill="rgba(185,28,28,0.055)" />`);
      }
      if (ryTop >= pad.t && ryTop <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ryTop}" x2="${pad.l + plotW}" y2="${ryTop}" stroke="#DC2626" stroke-width="1.25" stroke-dasharray="4 4" opacity="0.82" />`);
        if (ryTop >= pad.t + 14 && ryTop <= pad.t + plotH - 4) {
          refParts.push(`<text x="${pad.l + 8}" y="${ryTop - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">80% 周期顶部警戒线（严防顶峰接盘）</text>`);
        }
      }
      const ryBot = toPxY(25);
      if (ryBot >= pad.t && ryBot <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ryBot}" x2="${pad.l + plotW}" y2="${ryBot}" stroke="#0F766E" stroke-width="1.1" stroke-dasharray="4 3" opacity="0.72" />`);
        if (ryBot >= pad.t + 14 && ryBot <= pad.t + plotH - 4) {
          refParts.push(`<text x="${pad.l + 8}" y="${ryBot - 5}" text-anchor="start" font-size="10" fill="#0F766E" font-family="Noto Sans SC, sans-serif">25% 盈利周期底部区</text>`);
        }
      }
      addSlopeLine(yFn, "#0F766E", 1.35, "5 4", 0.85, "跨周期赔率-水位前沿", "#0F766E", "right");
    } else {
      const yFn = x => 3.0 - 0.35 * x;
      addSlopeRegion(yFn, "above", "rgba(15,118,110,0.065)");
      const ry0 = toPxY(0);
      if (ry0 >= pad.t && ry0 <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ry0}" x2="${pad.l + plotW}" y2="${ry0}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.78" />`);
        if (ry0 >= pad.t + 14 && ry0 <= pad.t + plotH - 4) {
          refParts.push(`<text x="${pad.l + 8}" y="${ry0 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">0pp 左/右侧分界线</text>`);
        }
      }
      addSlopeLine(yFn, "#0F766E", 1.35, "5 4", 0.85, "赔率-拐点前沿", "#0F766E", "right");
    }
  } else if (mode === "cycle_supply_safety") {
    drawZeroX();
    const safetyFloor = cycSafety === "fcf_assets_5y" ? 0 : (cycSafety === "cash_debt_5y" ? 20 : 1.0);
    const floorLbl = cycSafety === "fcf_assets_5y"
      ? "0% 5年净自由现金流红线"
      : (cycSafety === "cash_debt_5y" ? "20% 5年现金覆盖红线" : "1.0x 5年自我造血红线 (OCF≥CapEx)");
    const ryFloor = toPxY(safetyFloor);
    const lowH = Math.max(0, pad.t + plotH - Math.max(pad.t, ryFloor));
    if (lowH > 0) {
      refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ryFloor)}" width="${plotW}" height="${lowH}" fill="rgba(185,28,28,0.055)" />`);
    }
    if (ryFloor >= pad.t && ryFloor <= pad.t + plotH) {
      refParts.push(`<line x1="${pad.l}" y1="${ryFloor}" x2="${pad.l + plotW}" y2="${ryFloor}" stroke="#DC2626" stroke-width="1.25" stroke-dasharray="4 4" opacity="0.82" />`);
      if (ryFloor >= pad.t + 14 && ryFloor <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + 8}" y="${ryFloor - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">${esc(floorLbl)}</text>`);
      }
    }
    const medX = median(pts.map(p => p.x));
    const medY = median(pts.map(p => p.y));
    const splitX = cycMoat === "health" ? 60 : (medX ?? 50);
    const targetFloorY = Math.max(safetyFloor, medY ?? safetyFloor);
    const rxMed = toPxX(splitX);
    const ryMed = toPxY(targetFloorY);
    if (cycMoat === "debt_5y") {
      if (rxMed > pad.l && ryMed > pad.t) {
        const optW = Math.min(pad.l + plotW, rxMed) - pad.l;
        const optH = Math.min(pad.t + plotH, ryMed) - pad.t;
        if (optW > 0 && optH > 0) {
          refParts.push(`<rect x="${pad.l}" y="${pad.t}" width="${optW.toFixed(1)}" height="${optH.toFixed(1)}" fill="rgba(15,118,110,0.065)" />`);
        }
      }
    } else if (rxMed < pad.l + plotW && ryMed > pad.t) {
      const optX = Math.max(pad.l, rxMed);
      const optW = pad.l + plotW - optX;
      const optH = Math.min(pad.t + plotH, ryMed) - pad.t;
      if (optW > 0 && optH > 0) {
        refParts.push(`<rect x="${optX.toFixed(1)}" y="${pad.t}" width="${optW.toFixed(1)}" height="${optH.toFixed(1)}" fill="rgba(15,118,110,0.065)" />`);
      }
    }
    if (rxMed >= pad.l && rxMed <= pad.l + plotW) {
      refParts.push(`<line x1="${rxMed.toFixed(1)}" y1="${pad.t}" x2="${rxMed.toFixed(1)}" y2="${pad.t + plotH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.72" />`);
      const putLeft = rxMed > pad.l + plotW - 140;
      const lblX = putLeft ? (rxMed - 5) : (rxMed + 5);
      const lblAnchor = putLeft ? "end" : "start";
      const medTxt = cycMoat === "health" ? "60分 长期健康分界" : `同业中位 (${splitX.toFixed(1)}%)`;
      refParts.push(`<text x="${lblX.toFixed(1)}" y="${(pad.t + plotH - 8).toFixed(1)}" text-anchor="${lblAnchor}" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">${esc(medTxt)}</text>`);
    }
    if (medY != null && Math.abs(medY - safetyFloor) > ySpan * 0.06 && ryMed >= pad.t && ryMed <= pad.t + plotH) {
      refParts.push(`<line x1="${pad.l}" y1="${ryMed.toFixed(1)}" x2="${pad.l + plotW}" y2="${ryMed.toFixed(1)}" stroke="#6B7280" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.72" />`);
      if (ryMed >= pad.t + 14 && ryMed <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + plotW - 8}" y="${ryMed - 5}" text-anchor="end" font-size="10" fill="#6B7280" font-family="Noto Sans SC, sans-serif">长期造血同业中位</text>`);
      }
    }
  } else if (mode === "cycle_elasticity_val") {
    drawZeroX();
    if (cycElastY === "pb" || cycElastY === "pb_med_ratio") {
      const ry1 = toPxY(1.0);
      if (ry1 >= pad.t && ry1 <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ry1}" x2="${pad.l + plotW}" y2="${ry1}" stroke="#0F766E" stroke-width="1.15" stroke-dasharray="4 3" opacity="0.75" />`);
        if (ry1 >= pad.t + 14 && ry1 <= pad.t + plotH - 4) {
          refParts.push(`<text x="${pad.l + 8}" y="${ry1 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">${cycElastY === "pb_med_ratio" ? "1.0x 5年中位PB线" : "1.0x 破净重置底线"}</text>`);
        }
      }
    }
    const posSlopes = pts.filter(p => p.x > 0.05 && p.y > 0).map(p => p.y / p.x);
    const medSlope = clamp((posSlopes.length >= 2 ? median(posSlopes) : posSlopes[0]) || 0.2, 0.01, 25);
    addSlopeRegion(x => medSlope * x, "below", "rgba(15,118,110,0.065)");
    addSlopeLine(x => medSlope * x, "#0F766E", 1.35, "5 4", 0.85, `同业弹性-估值性价比前沿 (斜率=${medSlope.toFixed(2)})`, "#0F766E", "right");
  } else if (mode === "quality_roic_val") {
    drawZeroX();
    if (qvMode === "pb") {
      addSlopeRegion(x => x / avgR, "below", "rgba(15,118,110,0.06)");
      addSlopeLine(x => x / avgR, "#3730A3", 1.35, "5 4", 0.85, `PB = ROE / ${avgR.toFixed(1)}% (1x 合理线)`, "#3730A3", "right");
    } else {
      addSlopeRegion(x => x, "below", "rgba(15,118,110,0.065)");
      const posPeRatios = pts.filter(p => p.x > 0 && p.y > 0).map(p => p.y / p.x);
      const medPeRatio = posPeRatios.length >= 2 ? median(posPeRatios) : null;
      if (medPeRatio != null && Math.abs(medPeRatio - 1.0) > 0.12) {
        addSlopeLine(x => medPeRatio * x, "#6B7280", 1.0, "3 4", 0.7, `同业中位 (PE=${medPeRatio.toFixed(1)}×ROIC)`, "#6B7280", "mid");
      }
      addSlopeLine(x => x, "#0F766E", 1.35, "5 4", 0.85, "神奇公式前沿 (PE = 1.0×ROIC)", "#0F766E", "right");
    }
  } else if (mode === "quality_roic_cash") {
    drawZeroX();
    if (qcMode === "ar_ratio") {
      addSlopeRegion(x => x / 0.9, "below", "rgba(15,118,110,0.065)");
      const ry35 = toPxY(35);
      const topH = Math.max(0, Math.min(pad.t + plotH, ry35) - pad.t);
      if (topH > 0) {
        refParts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${topH}" fill="rgba(185,28,28,0.05)" />`);
      }
      refParts.push(`<line x1="${pad.l}" y1="${ry35}" x2="${pad.l + plotW}" y2="${ry35}" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.8" />`);
      if (ry35 >= pad.t + 14 && ry35 <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + 8}" y="${ry35 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">高应收警戒线 35%</text>`);
      }
      addSlopeLine(x => x / 0.9, "#0F766E", 1.35, "5 4", 0.85, "低应收高效率前沿 (ROIC/应收 ≥ 0.9)", "#0F766E", "right");
    } else {
      addSlopeRegion(x => 1.25 - 0.015 * x, "above", "rgba(15,118,110,0.065)");
      const ry07 = toPxY(0.70);
      const lowH = Math.max(0, pad.t + plotH - Math.max(pad.t, ry07));
      if (lowH > 0) {
        refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ry07)}" width="${plotW}" height="${lowH}" fill="rgba(185,28,28,0.055)" />`);
      }
      const ry10 = toPxY(1.0);
      if (ry10 >= pad.t && ry10 <= pad.t + plotH) {
        refParts.push(`<line x1="${pad.l}" y1="${ry10}" x2="${pad.l + plotW}" y2="${ry10}" stroke="#9CA3AF" stroke-width="1" stroke-dasharray="3 3" />`);
      }
      addSlopeLine(x => 1.25 - 0.015 * x, "#0F766E", 1.35, "5 4", 0.85, "盈利含金量前沿 (净现比+0.015×ROIC≥1.25)", "#0F766E", "right");
      refParts.push(`<line x1="${pad.l}" y1="${ry07}" x2="${pad.l + plotW}" y2="${ry07}" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.82" />`);
      if (ry07 >= pad.t + 14 && ry07 <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + 8}" y="${ry07 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">0.70x 含金量红线</text>`);
      }
    }
  } else if (mode === "pb_roe") {
    drawZeroX();
    addSlopeRegion(x => x / avgR, "below", "rgba(15,118,110,0.055)");
    addSlopeLine(x => x / avgR, "#3730A3", 1.35, "5 4", 0.8, `PB = ROE / ${avgR.toFixed(1)}% (1x 合理线)`, "#3730A3", "right");
  } else if (mode === "irr_upside") {
    const rx = toPxX(avgR);
    const ry = toPxY(0);
    refParts.push(`<rect x="${Math.max(pad.l, rx)}" y="${pad.t}" width="${Math.max(0, pad.l + plotW - Math.max(pad.l, rx))}" height="${Math.max(0, Math.min(pad.t + plotH, ry) - pad.t)}" fill="rgba(15,118,110,0.05)" />`);
    refParts.push(`<line x1="${rx}" y1="${pad.t}" x2="${rx}" y2="${pad.t + plotH}" stroke="#6B7280" stroke-width="1" stroke-dasharray="4 4" />`);
    refParts.push(`<line x1="${pad.l}" y1="${ry}" x2="${pad.l + plotW}" y2="${ry}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="5 4" />`);
  } else if (mode === "div_growth") {
    drawZeroX();
    addSlopeRegion(x => 10 - x, "above", "rgba(15,118,110,0.055)");
    addSlopeLine(x => 10 - x, "#0F766E", 1.35, "5 4", 0.85, "10% 等回报前沿 (g₁+回报=10%)", "#0F766E", "right");
  } else if (mode === "pe_pct") {
    const medY = median(pts.map(p => p.y));
    const rx = toPxX(50);
    const ry = medY != null ? toPxY(medY) : pad.t + plotH * 0.5;
    refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ry)}" width="${Math.max(0, Math.min(pad.l + plotW, rx) - pad.l)}" height="${Math.max(0, pad.t + plotH - Math.max(pad.t, ry))}" fill="rgba(15,118,110,0.05)" />`);
    refParts.push(`<line x1="${rx}" y1="${pad.t}" x2="${rx}" y2="${pad.t + plotH}" stroke="#6B7280" stroke-width="1" stroke-dasharray="4 4" />`);
    refParts.push(`<line x1="${pad.l}" y1="${ry}" x2="${pad.l + plotW}" y2="${ry}" stroke="#6B7280" stroke-width="1" stroke-dasharray="4 4" />`);
  } else if (mode === "cf_return") {
    const loB = Math.min(xLo, yLo) - 50;
    const hiB = Math.max(xHi, yHi) + 50;
    const abovePts = `${toPxX(loB)},${toPxY(loB)} ${toPxX(loB)},${toPxY(hiB)} ${toPxX(hiB)},${toPxY(hiB)}`;
    const belowPts = `${toPxX(0)},${toPxY(0)} ${toPxX(0)},${toPxY(loB)} ${toPxX(hiB)},${toPxY(loB)} ${toPxX(hiB)},${toPxY(hiB)}`;
    refParts.push(`<polygon points="${abovePts}" fill="rgba(185,28,28,0.04)" />`);
    refParts.push(`<polygon points="${belowPts}" fill="rgba(15,118,110,0.05)" />`);
    drawZeroX();
    refParts.push(`<line x1="${toPxX(loB)}" y1="${toPxY(loB)}" x2="${toPxX(hiB)}" y2="${toPxY(hiB)}" stroke="#0F766E" stroke-width="1.4" stroke-dasharray="5 4" />`);
    const tAnchor = Math.max(xLo + 0.5, Math.min(xHi, yHi) - (xHi - xLo) * 0.05);
    const lblY = clamp(toPxY(tAnchor) - 7, pad.t + 14, pad.t + plotH - 18);
    const lblX = clamp(toPxX(tAnchor), pad.l + 110, pad.l + plotW - 8);
    refParts.push(`<text x="${lblX.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="end" font-size="10" font-weight="600" fill="#0F766E" font-family="Noto Sans SC, sans-serif">股东回报 = FCF (100% 覆盖线)</text>`);
  } else if (mode === "roic_stability") {
    drawZeroX();
    const posRatios = pts.filter(p => p.x > 0 && p.y > 0.5).map(p => p.x / p.y);
    const ratio = clamp(median(posRatios) || 3.0, 1.5, 8.0);
    addSlopeRegion(x => x / ratio, "below", "rgba(15,118,110,0.055)");
    addSlopeLine(x => x / ratio, "#0F766E", 1.35, "5 4", 0.85, `效率前沿 (ROIC/波动 = ${ratio.toFixed(1)}x)`, "#0F766E", "right");
  } else if (mode === "div_stability") {
    const rx75 = toPxX(75);
    const rx50 = toPxX(50);
    const ry4 = toPxY(4);
    refParts.push(`<rect x="${Math.max(pad.l, rx75)}" y="${pad.t}" width="${Math.max(0, pad.l + plotW - Math.max(pad.l, rx75))}" height="${Math.max(0, Math.min(pad.t + plotH, ry4) - pad.t)}" fill="rgba(15,118,110,0.06)" />`);
    refParts.push(`<rect x="${pad.l}" y="${pad.t}" width="${Math.max(0, Math.min(pad.l + plotW, rx50) - pad.l)}" height="${Math.max(0, Math.min(pad.t + plotH, ry4) - pad.t)}" fill="rgba(185,28,28,0.04)" />`);
    refParts.push(`<line x1="${rx75}" y1="${pad.t}" x2="${rx75}" y2="${pad.t + plotH}" stroke="#0F766E" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.75" />`);
    refParts.push(`<line x1="${pad.l}" y1="${ry4}" x2="${pad.l + plotW}" y2="${ry4}" stroke="#6B7280" stroke-width="1" stroke-dasharray="4 4" />`);
    if (rx75 >= pad.l && rx75 <= pad.l + plotW - 10) {
      refParts.push(`<text x="${rx75 + 5}" y="${pad.t + 14}" text-anchor="start" font-size="10" fill="#0F766E" font-family="Noto Sans SC, sans-serif">稳健线 75分</text>`);
    }
  } else if (mode === "quality_compound_roiic") {
    drawZeroX();
    const yFn = qGrow === "bogle_ret" ? (x => 28 - 0.9 * x) : (x => 22 - 1.0 * x);
    addSlopeRegion(yFn, "above", "rgba(15,118,110,0.065)");
    const ry0 = toPxY(0);
    const lowH = Math.max(0, pad.t + plotH - Math.max(pad.t, ry0));
    if (lowH > 0) {
      refParts.push(`<rect x="${pad.l}" y="${Math.max(pad.t, ry0)}" width="${plotW}" height="${lowH}" fill="rgba(185,28,28,0.055)" />`);
    }
    if (ry0 >= pad.t && ry0 <= pad.t + plotH) {
      refParts.push(`<line x1="${pad.l}" y1="${ry0}" x2="${pad.l + plotW}" y2="${ry0}" stroke="#DC2626" stroke-width="1.25" stroke-dasharray="4 4" opacity="0.82" />`);
      if (ry0 >= pad.t + 14 && ry0 <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + 8}" y="${ry0 - 5}" text-anchor="start" font-size="10" font-weight="600" fill="#DC2626" font-family="Noto Sans SC, sans-serif">0% 再投资价值毁灭红线</text>`);
      }
    }
    const ry12 = toPxY(12);
    if (ry12 >= pad.t && ry12 <= pad.t + plotH) {
      refParts.push(`<line x1="${pad.l}" y1="${ry12}" x2="${pad.l + plotW}" y2="${ry12}" stroke="#6B7280" stroke-width="1.05" stroke-dasharray="3 3" opacity="0.72" />`);
      if (ry12 >= pad.t + 14 && ry12 <= pad.t + plotH - 4) {
        refParts.push(`<text x="${pad.l + 8}" y="${ry12 - 5}" text-anchor="start" font-size="10" fill="#6B7280" font-family="Noto Sans SC, sans-serif">12% 合格再投资线</text>`);
      }
    }
    addSlopeLine(
      yFn,
      "#0F766E",
      1.35,
      "5 4",
      0.85,
      qGrow === "bogle_ret" ? "复利白马前沿 (ROIIC+0.9×总回报≥28)" : "复利白马前沿 (ROIIC+g≥22%)",
      "#0F766E",
      "right"
    );
  } else if (mode === "long_term_roe_pb") {
    drawZeroX();
    const drawAvgRLine = () => {
      const rxAvg = toPxX(avgR);
      if (rxAvg >= pad.l && rxAvg <= pad.l + plotW) {
        refParts.push(`<line x1="${rxAvg.toFixed(1)}" y1="${pad.t}" x2="${rxAvg.toFixed(1)}" y2="${pad.t + plotH}" stroke="#6B7280" stroke-width="1" stroke-dasharray="4 4" opacity="0.75" />`);
        if (rxAvg <= pad.l + plotW - 72) {
          refParts.push(`<text x="${(rxAvg + 5).toFixed(1)}" y="${pad.t + 14}" text-anchor="start" font-size="10" fill="#6B7280" font-family="Noto Sans SC, sans-serif">同业折现率 ${avgR.toFixed(1)}%</text>`);
        }
      }
    };
    if (qCompY === "pb") {
      drawAvgRLine();
      const posRatios = pts.filter(p => p.x > 0.5 && p.y > 0).map(p => p.y / p.x);
      const medSlope = clamp((posRatios.length >= 2 ? median(posRatios) : posRatios[0]) || 0.25, 0.04, 1.5);
      addSlopeRegion(x => medSlope * x, "below", "rgba(15,118,110,0.065)");
      if (qCompEff === "bogle_ret" && Math.abs(medSlope - 0.20) > 0.04) {
        addSlopeLine(x => 0.20 * x, "#6B7280", 1.0, "3 4", 0.70, "参考基准 (PB/总回报 = 0.20x)", "#6B7280", "mid");
      }
      addSlopeLine(
        x => medSlope * x,
        "#0F766E",
        1.35,
        "5 4",
        0.85,
        qCompEff === "irr" ? `同业性价比前沿 (PB/IRR = ${medSlope.toFixed(2)}x)` : `同业性价比前沿 (PB/总回报 = ${medSlope.toFixed(2)}x)`,
        "#0F766E",
        "right"
      );
    } else if (qCompY === "pe_norm") {
      drawAvgRLine();
      const posRatios = pts.filter(p => p.x > 0.5 && p.y > 0).map(p => p.y / p.x);
      if (qCompEff === "bogle_ret") {
        const medPegy = clamp((posRatios.length >= 2 ? median(posRatios) : posRatios[0]) || 1.0, 0.25, 6.0);
        addSlopeRegion(x => medPegy * x, "below", "rgba(15,118,110,0.065)");
        if (Math.abs(medPegy - 1.0) > 0.12) {
          addSlopeLine(x => 1.0 * x, "#6B7280", 1.0, "3 4", 0.72, "PEGY = 1.0x 黄金基准", "#6B7280", "mid");
        }
        addSlopeLine(x => medPegy * x, "#0F766E", 1.35, "5 4", 0.88, `同业性价比前沿 (PEGY = ${medPegy.toFixed(2)}x)`, "#0F766E", "right");
      } else {
        const medSlope = clamp((posRatios.length >= 2 ? median(posRatios) : posRatios[0]) || 1.2, 0.3, 5.0);
        addSlopeRegion(x => medSlope * x, "below", "rgba(15,118,110,0.065)");
        addSlopeLine(x => medSlope * x, "#0F766E", 1.35, "5 4", 0.85, `同业性价比前沿 (PE/IRR = ${medSlope.toFixed(2)}x)`, "#0F766E", "right");
      }
    } else if (qCompEff === "roe_pb") {
      const posRatios = pts.filter(p => p.x > 0 && p.y > 0.5).map(p => p.x / p.y);
      const ratio = clamp(median(posRatios) || 2.5, 1.2, 7.0);
      addSlopeRegion(x => x / ratio, "below", "rgba(15,118,110,0.055)");
      addSlopeLine(x => x / ratio, "#0F766E", 1.35, "5 4", 0.85, `长期性价比前沿 (${ltTag} ROE/PB ÷ 波动 = ${ratio.toFixed(1)}x)`, "#0F766E", "right");
    } else {
      drawAvgRLine();
      const posRatios = pts.filter(p => p.x > 0 && p.y > 0.5).map(p => p.x / p.y);
      const ratio = clamp(median(posRatios) || 3.5, 1.5, 8.0);
      addSlopeRegion(x => x / ratio, "below", "rgba(15,118,110,0.06)");
      const lbl = qCompEff === "irr"
        ? `风险调整复利前沿 (IRR÷波动 = ${ratio.toFixed(1)}x)`
        : `复利总回报前沿 (总回报÷波动 = ${ratio.toFixed(1)}x)`;
      addSlopeLine(x => x / ratio, "#0F766E", 1.35, "5 4", 0.85, lbl, "#0F766E", "right");
    }
  }
  if ((mode === "div_growth" || mode === "cf_return" || mode === "div_stability") && yLo < 0 && yHi > 0) {
    const yZeroPx = toPxY(0);
    refParts.push(`<line x1="${pad.l}" y1="${yZeroPx}" x2="${pad.l + plotW}" y2="${yZeroPx}" stroke="#9CA3AF" stroke-width="1" stroke-dasharray="3 3" />`);
  }

  // Gridlines & ticks
  for (const xv of xTicks) {
    const px = toPxX(xv);
    if (px < pad.l || px > pad.l + plotW) continue;
    parts.push(`<line x1="${px}" y1="${pad.t}" x2="${px}" y2="${pad.t + plotH}" stroke="#F3F4F6" stroke-width="1" />`);
    parts.push(`<text x="${px}" y="${pad.t + plotH + 16}" text-anchor="middle" font-size="10.5" fill="#6B7280" font-family="ui-monospace, monospace">${esc(cfg.xFmt(xv))}</text>`);
  }
  for (const yv of yTicks) {
    const py = toPxY(yv);
    if (py < pad.t || py > pad.t + plotH) continue;
    parts.push(`<line x1="${pad.l}" y1="${py}" x2="${pad.l + plotW}" y2="${py}" stroke="#F3F4F6" stroke-width="1" />`);
    parts.push(`<text x="${pad.l - 8}" y="${py + 3.5}" text-anchor="end" font-size="10.5" fill="#6B7280" font-family="ui-monospace, monospace">${esc(cfg.yFmt(yv))}</text>`);
  }

  parts.push(`<g clip-path="url(#cmp-plot-clip)">${refParts.join("")}</g>`);

  // Axis titles
  parts.push(`<text x="${pad.l + plotW / 2}" y="${h - 10}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#374151" font-family="Noto Sans SC, sans-serif">${esc(cfg.xLabel)}</text>`);
  const yAxisX = isNarrow ? 12 : 15;
  parts.push(`<text x="${yAxisX}" y="${pad.t + plotH / 2}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#374151" font-family="Noto Sans SC, sans-serif" transform="rotate(-90 ${yAxisX} ${pad.t + plotH / 2})">${esc(cfg.yLabel)}</text>`);

  // Sweet-spot badge (with halo + reserved box so peer labels never collide with it)
  const bx = cfg.badgePos.includes("r") ? (pad.l + plotW - 10) : (pad.l + 10);
  const by = cfg.badgePos.includes("b") ? (pad.t + plotH - 10) : (pad.t + 18);
  const bAnchor = cfg.badgePos.includes("r") ? "end" : "start";
  const badgeW = Math.min(plotW * 0.48, cfg.badge.length * 11 + 12);
  const badgeBox = {
    x1: bAnchor === "end" ? bx - badgeW : bx,
    y1: by - 13,
    x2: bAnchor === "end" ? bx : bx + badgeW,
    y2: by + 4
  };
  parts.push(`<text x="${bx}" y="${by}" text-anchor="${bAnchor}" font-size="11" font-weight="600" fill="#0F766E" opacity="0.92" style="pointer-events:none;paint-order:stroke;stroke:#FFFFFF;stroke-width:4px;stroke-linejoin:round;" font-family="Noto Sans SC, sans-serif">${esc(cfg.badge)}</text>`);

  // Prepare bubbles sorted large-to-small so small bubbles render on top
  const bubbles = pts.map(p => {
    let fill = "#6B7280";
    if (isCycleMode) {
      const cycY = p.row.roeToPb5y ?? p.row.roeToPb3y;
      const isQualNetNet = p.row.pb != null && p.row.pb <= 1.05 && (p.row.cycHealthScore ?? 0) >= 55 && (cycY == null || cycY >= 2.0);
      if (isQualNetNet || (cycY != null && cycY >= 8.0)) {
        fill = "#0F766E";
      } else if (cycY != null && cycY >= 4.5) {
        fill = "#374151";
      } else if (cycY != null) {
        fill = "#B91C1C";
      }
    } else {
      const up = p.row.dcfUpsidePct ?? p.row.rimUpsidePct;
      fill = up == null ? "#6B7280" : (up >= 15 ? "#0F766E" : (up <= -10 ? "#B91C1C" : "#374151"));
    }
    const radius = 7 + clamp(Math.log10(Math.max(1e9, p.row.mktCap || 1e10) / 1e9), 0, 3.6) * 3.8;
    return {
      ...p,
      cx: toPxX(p.x),
      cy: toPxY(p.y),
      r: radius,
      fill,
      label: p.row.name || p.row.code
    };
  }).sort((a, b) => b.r - a.r);

  // Growth tail arrows layer (5Y -> 1Y)
  const arrowElems = [];
  if (showArrows) {
    for (const b of bubbles) {
      if (b.x2 == null || !Number.isFinite(b.x2) || Math.abs(b.x2 - b.x) < 0.8) continue;
      const isAccel = b.x2 > b.x;
      const sx = b.cx + (isAccel ? b.r * 0.72 : -b.r * 0.72);
      const tx = toPxX(b.x2);
      if (Math.abs(tx - sx) < 4) continue;
      const strokeColor = isAccel ? "#0F766E" : "#DC2626";
      const markerId = isAccel ? "cmp-arrow-up" : "cmp-arrow-down";
      arrowElems.push(`<line x1="${sx.toFixed(1)}" y1="${b.cy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${b.cy.toFixed(1)}" stroke="${strokeColor}" stroke-width="1.65" stroke-opacity="0.72" marker-end="url(#${markerId})" style="pointer-events:none;" />`);
    }
  }

  // Risk-control outer rings (mode-aware)
  const ringElems = [];
  if (showRings) {
    for (const b of bubbles) {
      const rFlag = isDivMode
        ? b.row.divRiskFlag
        : (isQualMode
          ? b.row.qualityRiskFlag
          : (isCycleMode ? b.row.cycleRiskFlag : b.row.riskFlag));
      if (rFlag === "high_risk") {
        ringElems.push(`<circle cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" r="${(b.r + 3.8).toFixed(1)}" fill="none" stroke="#DC2626" stroke-width="1.6" stroke-dasharray="3.5 2.5" stroke-opacity="0.92" style="pointer-events:none;" />`);
      } else if (rFlag === "low_vol") {
        ringElems.push(`<circle cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" r="${(b.r + 3.5).toFixed(1)}" fill="none" stroke="#0F766E" stroke-width="1.7" stroke-opacity="0.75" style="pointer-events:none;" />`);
      }
    }
  }

  // Collision-avoiding label placement (reserve sweet-spot badge box + slope-line labels first)
  const placedBoxes = [badgeBox];
  const overlapArea = (a, b) => {
    const dx = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
    const dy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
    return dx * dy;
  };
  const refLabelElems = [];
  for (const rl of refLabelSpecs) {
    const rw = Math.max(60, [...rl.label].reduce((s, ch) => s + (ch.charCodeAt(0) > 127 ? 11 : 6.4), 0) + 10);
    const rh = 14;
    const fracOrder = rl.preferSide === "left"
      ? [0.14, 0.28, 0.42, 0.58, 0.78]
      : (rl.preferSide === "mid" ? [0.55, 0.36, 0.20, 0.74, 0.86] : [0.80, 0.62, 0.44, 0.25, 0.12]);
    let best = null;
    let bestScore = Infinity;
    for (const frac of fracOrder) {
      const lxVal = rl.visX0 + (rl.visX1 - rl.visX0) * frac;
      const lyVal = rl.yFn(lxVal);
      if (!Number.isFinite(lyVal)) continue;
      const anchor = rl.preferSide === "left" ? "start" : (rl.preferSide === "mid" ? "middle" : "end");
      const rawPx = toPxX(lxVal) + (anchor === "start" ? 4 : (anchor === "end" ? -4 : 0));
      const px = clamp(rawPx, pad.l + (anchor === "start" ? 6 : rw / 2 + 4), pad.l + plotW - (anchor === "end" ? 6 : rw / 2 + 4));
      const rawPy = toPxY(lyVal);
      const yOffsets = [-6, 13, -18, 25];
      for (const yo of yOffsets) {
        const py = clamp(rawPy + yo, pad.t + 13, pad.t + plotH - 5);
        const bx1 = anchor === "start" ? px : (anchor === "end" ? px - rw : px - rw / 2);
        const box = { x1: bx1, y1: py - 11, x2: bx1 + rw, y2: py + 3 };
        let score = 0;
        if (frac !== fracOrder[0]) score += 30;
        if (yo !== yOffsets[0]) score += 12;
        for (const pb of placedBoxes) score += overlapArea(box, pb) * 12;
        for (const ob of bubbles) {
          const bBox = { x1: ob.cx - ob.r - 3, y1: ob.cy - ob.r - 3, x2: ob.cx + ob.r + 3, y2: ob.cy + ob.r + 3 };
          score += overlapArea(box, bBox) * 8;
        }
        if (score < bestScore) {
          bestScore = score;
          best = { px, py, anchor, box };
        }
      }
    }
    if (best) {
      placedBoxes.push(best.box);
      refLabelElems.push(`<text x="${best.px.toFixed(1)}" y="${best.py.toFixed(1)}" text-anchor="${best.anchor}" font-size="11" font-weight="600" fill="${rl.labelColor}" style="pointer-events:none;paint-order:stroke;stroke:#FFFFFF;stroke-width:3.5px;stroke-linejoin:round;" font-family="Noto Sans SC, sans-serif">${esc(rl.label)}</text>`);
    }
  }
  const labelElems = [];
  for (const b of bubbles) {
    const lw = Math.max(44, b.label.length * 11 + 8);
    const lh = 15;
    const candidates = [
      { tx: b.cx + b.r + 5, ty: b.cy + 4, anchor: "start", bx1: b.cx + b.r + 4, by1: b.cy - 8 },
      { tx: b.cx, ty: b.cy - b.r - 5, anchor: "middle", bx1: b.cx - lw / 2, by1: b.cy - b.r - 17 },
      { tx: b.cx - b.r - 5, ty: b.cy + 4, anchor: "end", bx1: b.cx - b.r - 4 - lw, by1: b.cy - 8 },
      { tx: b.cx, ty: b.cy + b.r + 13, anchor: "middle", bx1: b.cx - lw / 2, by1: b.cy + b.r + 2 },
      { tx: b.cx + b.r + 6, ty: b.cy - b.r - 3, anchor: "start", bx1: b.cx + b.r + 5, by1: b.cy - b.r - 15 },
      { tx: b.cx - b.r - 6, ty: b.cy + b.r + 13, anchor: "end", bx1: b.cx - b.r - 5 - lw, by1: b.cy + b.r + 2 },
      { tx: b.cx + b.r + 6, ty: b.cy + b.r + 14, anchor: "start", bx1: b.cx + b.r + 5, by1: b.cy + b.r + 3 },
      { tx: b.cx, ty: b.cy - b.r - 20, anchor: "middle", bx1: b.cx - lw / 2, by1: b.cy - b.r - 32 },
      { tx: b.cx, ty: b.cy + b.r + 28, anchor: "middle", bx1: b.cx - lw / 2, by1: b.cy + b.r + 17 }
    ];
    let best = candidates[0];
    let bestScore = Infinity;
    for (const cand of candidates) {
      const box = { x1: cand.bx1, y1: cand.by1, x2: cand.bx1 + lw, y2: cand.by1 + lh };
      let score = 0;
      if (box.x1 < pad.l || box.x2 > pad.l + plotW || box.y1 < pad.t || box.y2 > pad.t + plotH) score += 2000;
      for (const pb of placedBoxes) score += overlapArea(box, pb) * 10;
      for (const ob of bubbles) {
        if (ob === b) continue;
        const bBox = { x1: ob.cx - ob.r, y1: ob.cy - ob.r, x2: ob.cx + ob.r, y2: ob.cy + ob.r };
        score += overlapArea(box, bBox) * 4;
      }
      if (score < bestScore) {
        bestScore = score;
        best = cand;
        if (score === 0) break;
      }
    }
    placedBoxes.push({ x1: best.bx1, y1: best.by1, x2: best.bx1 + lw, y2: best.by1 + lh });
    labelElems.push(`<text x="${best.tx.toFixed(1)}" y="${best.ty.toFixed(1)}" text-anchor="${best.anchor}" font-size="11" font-weight="600" fill="#111827" style="pointer-events:none;paint-order:stroke;stroke:#FFFFFF;stroke-width:3px;stroke-linejoin:round;" font-family="Noto Sans SC, sans-serif">${esc(b.label)}</text>`);
  }

  const dotElems = bubbles.map(b =>
    `<circle class="scatter-dot" data-cmp-dot="${esc(b.row.code)}" cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" r="${b.r.toFixed(1)}" fill="${b.fill}" fill-opacity="0.72" stroke="#FFFFFF" stroke-width="1.8" />`
  );

  if (arrowElems.length) {
    parts.push(`<g clip-path="url(#cmp-plot-clip)">${arrowElems.join("")}</g>`);
  }
  if (ringElems.length) {
    parts.push(`<g>${ringElems.join("")}</g>`);
  }
  parts.push(`<g>${dotElems.join("")}</g>`);
  if (refLabelElems.length) {
    parts.push(`<g>${refLabelElems.join("")}</g>`);
  }
  parts.push(`<g>${labelElems.join("")}</g>`);
  svg.innerHTML = parts.join("");

  // Bind scatter interactions
  const byCode = new Map(bubbles.map(b => [b.row.code, b]));
  svg.querySelectorAll(".scatter-dot[data-cmp-dot]").forEach(dot => {
    const code = dot.dataset.cmpDot;
    const b = byCode.get(code);
    if (!b) return;
    const showTip = () => {
      const r = b.row;
      const dcfUp = r.dcfUpsidePct != null ? fmtPct(r.dcfUpsidePct, 1, true) : "--";
      const rimUp = r.rimUpsidePct != null ? fmtPct(r.rimUpsidePct, 1, true) : "--";
      const shTotal = r.shareholderYieldPct != null ? `${r.shareholderYieldPct.toFixed(2)}%` : "--";
      const divPart = r.divYieldPct != null
        ? (r.hasPostExDilution && r.rawDivYieldPct != null
          ? `原TTM ${r.rawDivYieldPct.toFixed(2)}%`
          : `股息${r.divYieldPct.toFixed(2)}%`)
        : "股息--";
      const bbVal = r.buybackYieldPct || 0;
      const bbPart = bbVal >= 0.05
        ? ` + 回购${bbVal.toFixed(2)}%`
        : (r.hasPostExDilution
          ? ` · 除息后股本摊薄+${r.postExDilutePct.toFixed(1)}%`
          : (bbVal <= -0.05 ? ` · 股本扩张+${Math.abs(bbVal).toFixed(2)}%(除息前已反映)` : ""));
      const bbLbl = bbVal >= 0.05 ? "+回购" : "";
      const bbNoteTag = (!r.hasPostExDilution && Math.abs(bbVal) >= 0.05 && r.buybackNote) ? ` · ${r.buybackNote}` : "";
      const fcfPart = r.fcfYieldPct != null ? `${r.fcfYieldPct.toFixed(1)}%` : "--";
      const ccPart = r.cashConv5y != null ? `${r.cashConv5y.toFixed(2)}x` : "--";
      const roicTag = r.roicIsRoeProxy ? "ROE" : "ROIC";
      const roicVal = r.roic5yMean != null ? `${r.roic5yMean.toFixed(1)}%` : "--";
      const roeVolVal = r.roeVol5y != null ? `${r.roeVol5y.toFixed(1)}%` : "--";
      const g5Val = r.g1Base != null ? fmtPct(r.g1Base, 1, true) : "--";
      const g1Val = r.npYoy1yRaw != null ? fmtPct(r.npYoy1yRaw, 1, true) : "--";
      const gDir = (r.npYoy1yRaw != null && r.g1Base != null)
        ? (r.npYoy1yRaw > r.g1Base + 0.8 ? " 加速↑" : (r.npYoy1yRaw < r.g1Base - 0.8 ? " 放缓↓" : " 持平"))
        : "";
      const debtStr = r.debtRatioPct != null ? `${r.debtRatioPct.toFixed(0)}%` : "--";
      const ncStr = r.netCashToMktCap != null ? fmtPct(r.netCashToMktCap, 0, true) : "--";
      const vol3Str = r.vol3y != null ? `${r.vol3y.toFixed(0)}%` : "--";
      const dd3Str = r.maxDd3y != null ? `${r.maxDd3y.toFixed(0)}%` : "--";
      const rFlag = isDivMode
        ? r.divRiskFlag
        : (isQualMode
          ? r.qualityRiskFlag
          : (isCycleMode ? r.cycleRiskFlag : r.riskFlag));
      const riskBadge = isDivMode
        ? (rFlag === "low_vol"
          ? ` <span style="color:#6EE7B7;">[稳健真红利]</span>`
          : (rFlag === "high_risk" ? ` <span style="color:#FCA5A5;">[红利排雷预警]</span>` : ""))
        : (isQualMode
          ? (rFlag === "low_vol"
            ? ` <span style="color:#6EE7B7;">[核心白马]</span>`
            : (rFlag === "high_risk" ? ` <span style="color:#FCA5A5;">[白马排雷预警]</span>` : ""))
          : (isCycleMode
            ? (rFlag === "low_vol"
              ? ` <span style="color:#6EE7B7;">[${esc(r.cycleArchetype || "周期优选")}]</span>`
              : (rFlag === "high_risk"
                ? ` <span style="color:#FCA5A5;">[${esc(r.cycleArchetype || "周期排雷")}]</span>`
                : (r.cycleArchetype && r.cycleArchetype !== "周期观察"
                  ? ` <span style="color:#FBBF24;">[${esc(r.cycleArchetype)}]</span>`
                  : "")))
            : (rFlag === "low_vol"
              ? ` <span style="color:#6EE7B7;">[低波稳健]</span>`
              : (rFlag === "high_risk" ? ` <span style="color:#FCA5A5;">[高负债/回撤预警]</span>` : ""))));
      const covVal = hz === "3y" ? (r.fcf3yDivCoverage ?? r.fcfDivCoverage) : r.fcfDivCoverage;
      const covStr = covVal != null ? `${covVal.toFixed(2)}x${r.fcfCoverageIsProfitProxy ? "(净利)" : ""}` : "--";
      const capexStr = r.capexToOcfPct != null ? `CapEx/OCF ${r.capexToOcfPct.toFixed(0)}%` : (r.payoutPct != null ? `派息率 ${r.payoutPct.toFixed(0)}%` : "");
      const covLabel = r.fcfCoverageIsProfitProxy ? "盈利留存覆盖 (金融)" : "FCF 覆盖倍数";
      const covDetail = r.fcfCoverageIsProfitProxy
        ? `${covStr} · ${r.payoutBasis || "TTM"}派息 ${r.payoutPct != null ? r.payoutPct.toFixed(1) + "%" : "--"}`
        : `${covStr}${capexStr ? ` · ${capexStr}` : ""}`;
      const divBreakRow = r.divEventsShort
        ? `<div class="tt-row"><span class="tt-lbl">近12月除息拆解</span><span class="tt-val">${esc(r.divEventsShort)}</span></div>`
        : "";
      const dpsCagrStr = r.divCagr3y != null ? `3Y DPS ${fmtPct(r.divCagr3y, 1, true)}` : "3Y DPS --";
      const fwdPotStr = r.divElasticityForward != null ? `潜能 ${fmtPct(r.divElasticityForward, 1, true)}` : "潜能 --";
      const pbBogleTip = hz === "5y" ? (r.pbToBogle5y ?? r.pbToBogle3y) : (r.pbToBogle3y ?? r.pbToBogle5y);
      const pegyTip = hz === "5y" ? (r.pegy5y ?? r.pegy3y) : (r.pegy3y ?? r.pegy5y);
      const dstScore = r.divStabilityScore != null ? `${r.divStabilityScore}分(${r.divStabilityGrade || "--"})` : "--";
      const dstConsec = r.divConsecYears != null ? `连分${r.divConsecYears}年` : "";
      const dstCv = r.divCv5y != null ? ` · CV ${r.divCv5y.toFixed(2)}` : "";
      const dstCut = r.divCutCount5y > 0 ? ` · 缩水${r.divCutCount5y}次` : "";
      const trapBadge = r.divYieldTrap ? ` <span style="color:#FBBF24;">[高息波动提示]</span>` : "";

      tt.innerHTML = `
        <div class="tt-date">${esc(r.name)} <span style="opacity:.7;font-weight:400;">(${esc(r.code)})</span>${riskBadge}${trapBadge}</div>
        <div class="tt-row"><span class="tt-lbl">${esc(cfg.xLabel)}</span><span class="tt-val">${esc(cfg.xFmt(b.x))}</span></div>
        <div class="tt-row"><span class="tt-lbl">${esc(cfg.yLabel)}</span><span class="tt-val">${esc(cfg.yFmt(b.y))}</span></div>
        <div class="tt-row"><span class="tt-lbl">不复权价 / 市值</span><span class="tt-val">¥${fmtNum(r.unadjPrice)} / ${fmtMoneyShort(r.mktCap)}</span></div>
        <div class="tt-row"><span class="tt-lbl">隐含回报 IRR</span><span class="tt-val" style="color:${(r.impliedIrr ?? 0) >= 8 ? "#6EE7B7" : "#FCA5A5"};">${r.impliedIrr != null ? r.impliedIrr.toFixed(2) + "%" : "--"}</span></div>
        <div class="tt-row"><span class="tt-lbl">${esc(r.dcfBaseLabel)} / RIM</span><span class="tt-val">¥${fmtNum(r.dcfMid)}(${esc(dcfUp)}) / ¥${fmtNum(r.rimMid)}(${esc(rimUp)})</span></div>
        <div class="tt-row"><span class="tt-lbl">股东回报 (股息${bbLbl})</span><span class="tt-val">${esc(shTotal)} (${esc(divPart)}${esc(bbPart)}${esc(bbNoteTag)})</span></div>
        ${divBreakRow}
        <div class="tt-row"><span class="tt-lbl">分红稳定性</span><span class="tt-val">${esc(dstScore)}${dstConsec ? ` · ${esc(dstConsec + dstCv + dstCut)}` : ""}</span></div>
        <div class="tt-row"><span class="tt-lbl">${esc(covLabel)}</span><span class="tt-val">${esc(covDetail)}</span></div>
        <div class="tt-row"><span class="tt-lbl">股息弹性 (3Y/潜能)</span><span class="tt-val">${esc(dpsCagrStr)} / ${esc(fwdPotStr)}</span></div>
        <div class="tt-row"><span class="tt-lbl">FCF收益 / 5Y净现比</span><span class="tt-val">${esc(fcfPart)} / ${esc(ccPart)}</span></div>
        <div class="tt-row"><span class="tt-lbl">5Y ${esc(roicTag)} / ROE波动</span><span class="tt-val">${esc(roicVal)} (${esc(r.roicDebtBasis || "--")}) / ${esc(roeVolVal)}</span></div>
        <div class="tt-row"><span class="tt-lbl">再投资ROIIC / 复利总回报</span><span class="tt-val">${r.roiic3yPct != null ? fmtPct(r.roiic3yPct, 1, true) : "--"} (留存${r.reinvestRatePct != null ? r.reinvestRatePct.toFixed(0) + "%" : "--"}) / ${r.bogleRet3y != null ? fmtPct(r.bogleRet3y, 1, true) : "--"} [${esc(r.qualityArchetype || "均衡白马")}]</span></div>
        <div class="tt-row"><span class="tt-lbl">PB/复利总回报 · PEGY</span><span class="tt-val">${pbBogleTip != null ? pbBogleTip.toFixed(2) + "x" : "--"} · ${pegyTip != null ? pegyTip.toFixed(2) + "x" : "--"}</span></div>
        <div class="tt-row"><span class="tt-lbl">应计比率 / 应收占比</span><span class="tt-val">${r.accrualRatio != null ? fmtPct(r.accrualRatio, 1, true) : "--"} / ${r.arToRevPct != null ? r.arToRevPct.toFixed(1) + "%" : (r.isFinancial ? "金融免算" : "--")}</span></div>
        <div class="tt-row"><span class="tt-lbl">5Y财务健康分 (长周期造血)</span><span class="tt-val">${r.isFinancial ? "金融免算" : `${r.cycHealthScore != null ? r.cycHealthScore + "分" : "--"} · 5Y OCF/CapEx ${r.ocfToCapex5y != null ? r.ocfToCapex5y.toFixed(2) + "x" : "--"} · 5Y均负债 ${r.debtRatio5yMean != null ? r.debtRatio5yMean.toFixed(0) + "%" : "--"}`}</span></div>
        <div class="tt-row"><span class="tt-lbl">跨周期回报 (5Y均ROE÷PB)</span><span class="tt-val">${r.roeToPb5y != null ? r.roeToPb5y.toFixed(1) + "%" : "--"} · 5Y PB中位比 ${r.pbToMed5y != null ? r.pbToMed5y.toFixed(2) + "x" : "--"} (${r.pbMedDiscountPct != null ? fmtPct(r.pbMedDiscountPct, 0, true) + "折价" : "--"})</span></div>
        <div class="tt-row"><span class="tt-lbl">正常化 EV/EBIT (5Y · 水位分位)</span><span class="tt-val">${r.isFinancial ? "金融免算" : `${r.evToEbitNorm5y != null ? r.evToEbitNorm5y.toFixed(1) + "x" : "--"} / 3Y ${r.evToEbitNorm3y != null ? r.evToEbitNorm3y.toFixed(1) + "x" : "--"} · 盈利分位 ${r.ebitCyclePct5y != null ? r.ebitCyclePct5y.toFixed(0) + "%" : "--"} (${r.evDebtBasis})`}</span></div>
        <div class="tt-row"><span class="tt-lbl">反转弹性 (5Y峰值收益/+1pp毛利)</span><span class="tt-val">${r.isFinancial ? `${r.peakEarnYield5y != null ? r.peakEarnYield5y.toFixed(0) + "%" : "--"} / 金融--` : `${r.peakEarnYield5y != null ? r.peakEarnYield5y.toFixed(0) + "%" : "--"} / ${r.gmElasticityPct != null ? r.gmElasticityPct.toFixed(2) + "%" : "--"} · [${esc(r.cycleArchetype || "周期观察")}]`}</span></div>
        <div class="tt-row"><span class="tt-lbl">3Y/5Y 均 ROE/PB</span><span class="tt-val">${r.roeToPb3y != null ? r.roeToPb3y.toFixed(1) + "%" : "--"} / ${r.roeToPb5y != null ? r.roeToPb5y.toFixed(1) + "%" : "--"} (3Y ROE ${r.roeMean3y != null ? r.roeMean3y.toFixed(1) + "%" : "--"} · 均PB ${r.pb3yAvg != null ? r.pb3yAvg.toFixed(2) + "x" : "--"})</span></div>
        <div class="tt-row"><span class="tt-lbl">增速 (5Y→1Y)</span><span class="tt-val">${esc(g5Val)} → ${esc(g1Val)}${esc(gDir)}</span></div>
        <div class="tt-row"><span class="tt-lbl">负债率 / 净现金比</span><span class="tt-val">${esc(debtStr)}${!r.isFinancial && r.estIbDebtRatioPct != null ? ` (有息≈${r.estIbDebtRatioPct.toFixed(0)}%)` : ""} / ${esc(ncStr)}</span></div>
        <div class="tt-row"><span class="tt-lbl">3Y波动 / 最大回撤</span><span class="tt-val">${esc(vol3Str)} / ${esc(dd3Str)}</span></div>
        <div style="margin-top:4px;font-size:10px;opacity:0.75;">点击气泡进入个股深度看板 →</div>
      `;
      tt.style.display = "block";
      const tw = Math.min(tt.offsetWidth || 250, w - 12);
      const th = tt.offsetHeight || 220;
      const rawTx = b.cx + b.r + 14 + tw > w ? (b.cx - b.r - tw - 14) : (b.cx + b.r + 14);
      const tx = clamp(rawTx, 6, Math.max(6, w - tw - 6));
      const ty = clamp(b.cy - th / 2, 6, Math.max(6, h - th - 6));
      tt.style.left = `${tx}px`;
      tt.style.top = `${ty}px`;
      document.querySelectorAll(`#cmp-tbody tr[data-cmp-row]`).forEach(tr => {
        tr.classList.toggle("is-hover", tr.dataset.cmpRow === code);
      });
    };
    dot.addEventListener("mouseenter", showTip);
    dot.addEventListener("mouseleave", () => {
      tt.style.display = "none";
      document.querySelectorAll(`#cmp-tbody tr.is-hover`).forEach(tr => tr.classList.remove("is-hover"));
    });
    dot.addEventListener("click", () => compareHandlers.onOpenStock?.(code, false));
  });
}

export function renderCompareTable(rows) {
  const thead = document.getElementById("cmp-thead");
  const tbody = document.getElementById("cmp-tbody");
  if (!thead || !tbody) return;

  const hz = STATE.compare.horizon || "ttm";
  const isDivMode = STATE.compare.researchMode === "dividend";
  const isQualMode = STATE.compare.researchMode === "quality";
  const isCycleMode = STATE.compare.researchMode === "cycle";
  const elMode = STATE.compare.divElasticityMode || "dps_cagr";
  const qCompY = STATE.compare.qualCompYAxis || "pb";
  const cycInflect = STATE.compare.cycleInflectAxis || "cycle_pct";
  const cycMoatTbl = STATE.compare.cycleMoatAxis || "health";
  const cycElastTbl = STATE.compare.cycleElastAxis || "peak_yield";
  const allFinTbl = rows.length > 0 && rows.every(r => r.isFinancial);
  const peKey = hz === "5y" ? "pe5yNorm" : (hz === "3y" ? "pe3yNorm" : "peTtm");
  const peLbl = hz === "5y" ? "5Y均利PE (5Y均PE)" : (hz === "3y" ? "3Y均利PE (3Y均PE)" : "PE_TTM (5Y分位)");
  const evEbitKey = hz === "3y" ? "evToEbitNorm3y" : "evToEbitNorm5y";
  const evEbitLbl = hz === "3y" ? "3Y正常化EV/EBIT (分位)" : "5Y正常化EV/EBIT (分位)";
  const cycEdgeKey = cycInflect === "gm_yoy"
    ? "qGmYoyPp"
    : (cycInflect === "gm_qoq" ? "qGmQoqPp" : "ebitCyclePct5y");
  const cycEdgeLbl = cycInflect === "gm_yoy"
    ? "单季Δ毛利同比 (环比)"
    : (cycInflect === "gm_qoq" ? "单季Δ毛利环比 (同比)" : "盈利周期分位 (Δ毛利)");
  const cycMoatKey = "cycHealthScore";
  const cycMoatLbl = "5Y财务健康 (5Y造血)";
  const cycElastKey = cycElastTbl === "gm_elast" ? "gmElasticityPct" : "peakEarnYield5y";
  const cycElastLbl = cycElastTbl === "gm_elast" ? "毛利+1pp弹性 (周期分类)" : "5Y峰值收益 (周期分类)";
  const pbLbl = hz === "ttm" ? "PB (5Y分位)" : (hz === "3y" ? "PB (3Y均值)" : "PB (5Y均值)");
  const rpbKey = isCycleMode
    ? "roeToPb5y"
    : (hz === "5y" ? "roeToPb5y" : (hz === "3y" ? "roeToPb3y" : "roeToPbTtm"));
  const rpbLbl = isCycleMode
    ? "5Y均ROE/PB (跨周期回报)"
    : (hz === "5y" ? "5Y均ROE/PB (稳定)" : (hz === "3y" ? "3Y均ROE/PB (稳定)" : "ROE/PB (3Y/5Y均)"));
  const covKey = hz === "3y" ? "fcf3yDivCoverage" : "fcfDivCoverage";
  const covLbl = allFinTbl
    ? (hz === "3y" ? "3Y盈利覆盖 (派息率)" : "盈利覆盖 (派息率)")
    : (hz === "3y" ? "3Y覆盖倍数 (CapEx/OCF)" : "FCF覆盖倍数 (CapEx/OCF)");
  const elKey = elMode === "forward_pot" ? "divElasticityForward" : "divCagr3y";
  const elLbl = elMode === "forward_pot" ? "提息潜能 (3Y DPS)" : "DPS 3Y增速 (提息潜能)";
  const fcfKey = hz === "5y" ? "fcf5yYieldPct" : (hz === "3y" ? "fcf3yYieldPct" : "fcfYieldPct");
  const fcfLbl = hz === "5y" ? "5Y均FCF (5Y净现比)" : (hz === "3y" ? "3Y均FCF (3Y净现比)" : "FCF收益 (5Y净现比)");
  const roicKey = hz === "3y" ? "roic3yMean" : "roic5yMean";
  const roicLbl = hz === "3y" ? "3Y ROIC (3Y波动)" : "5Y ROIC (5Y波动)";
  const roiicKey = hz === "5y" ? "roiic5yPct" : "roiic3yPct";
  const roiicLbl = hz === "5y" ? "5Y再投资ROIIC (类型)" : "3Y再投资ROIIC (类型)";
  const pbBogleKey = qCompY === "pe_norm"
    ? (hz === "5y" ? "pegy5y" : "pegy3y")
    : (hz === "5y" ? "pbToBogle5y" : "pbToBogle3y");
  const pbBogleLbl = qCompY === "pe_norm"
    ? (hz === "5y" ? "5Y PEGY (PE/总回报)" : "3Y PEGY (PE/总回报)")
    : (hz === "5y" ? "PB/5Y复利回报" : "PB/3Y复利回报");

  const showDetails = Boolean(STATE.compare.tableDetails);
  const tblEl = thead.closest("table");
  if (tblEl) tblEl.classList.toggle("is-compact", !showDetails);
  const detBtn = document.getElementById("btn-cmp-tbl-details");
  if (detBtn) {
    detBtn.classList.toggle("is-active", showDetails);
    detBtn.setAttribute("aria-pressed", showDetails ? "true" : "false");
  }

  const colMap = {
    symbol: { key: "code", label: "标的", shortLabel: "标的", align: "left", sortable: true },
    code: { key: "code", label: "代码", shortLabel: "代码", align: "left", sortable: true },
    name: { key: "name", label: "简称", shortLabel: "简称", align: "left", sortable: false },
    mktCap: { key: "mktCap", label: "总市值", shortLabel: "市值", align: "", sortable: true },
    unadjPrice: { key: "unadjPrice", label: "不复权价", shortLabel: "现价", align: "", sortable: true },
    pe: { key: peKey, label: peLbl, shortLabel: hz === "5y" ? "5Y PE" : (hz === "3y" ? "3Y PE" : "PE"), align: "", sortable: true },
    evEbit: { key: evEbitKey, label: evEbitLbl, shortLabel: "EV/EBIT", align: "", sortable: true },
    cycEdge: { key: cycEdgeKey, label: cycEdgeLbl, shortLabel: cycInflect === "gm_yoy" ? "Δ毛利同比" : (cycInflect === "gm_qoq" ? "Δ毛利环比" : "周期分位"), align: "", sortable: true },
    cycMoat: { key: cycMoatKey, label: cycMoatLbl, shortLabel: "健康分", align: "", sortable: true },
    cycElast: { key: cycElastKey, label: cycElastLbl, shortLabel: cycElastTbl === "gm_elast" ? "毛利弹性" : "峰值收益", align: "", sortable: true },
    pb: { key: "pb", label: pbLbl, shortLabel: "PB", align: "", sortable: true },
    rpb: { key: rpbKey, label: rpbLbl, shortLabel: isCycleMode ? "5Y均ROE/PB" : "ROE/PB", align: "", sortable: true },
    sh: { key: "shareholderYieldPct", label: "股东回报 (股息/净回购)", shortLabel: "股东回报", align: "", sortable: true },
    dtf: { key: "netShYield5y", label: "5Y净股东回报 / 融资比", shortLabel: "5Y净回报", align: "", sortable: true },
    dst: { key: "divStabilityScore", label: "分红稳定性", shortLabel: "分红稳定", align: "", sortable: true },
    cov: { key: covKey, label: covLbl, shortLabel: allFinTbl ? "盈利覆盖" : "FCF覆盖", align: "", sortable: true },
    el: { key: elKey, label: elLbl, shortLabel: elMode === "forward_pot" ? "提息潜能" : "DPS增速", align: "", sortable: true },
    fcf: { key: fcfKey, label: fcfLbl, shortLabel: "FCF收益", align: "", sortable: true },
    roic: { key: roicKey, label: roicLbl, shortLabel: hz === "3y" ? "3Y ROIC" : "5Y ROIC", align: "", sortable: true },
    roiic: { key: roiicKey, label: roiicLbl, shortLabel: "ROIIC", align: "", sortable: true },
    pbBogle: { key: pbBogleKey, label: pbBogleLbl, shortLabel: qCompY === "pe_norm" ? "PEGY" : "PB/回报", align: "", sortable: true },
    qual: { key: "accrualRatio", label: "应计 / 应收比", shortLabel: "应计比", align: "", sortable: true },
    g1Base: { key: "g1Base", label: "5Y→1Y净利增速", shortLabel: "净利增速", align: "", sortable: true },
    dcf: { key: "dcfUpsidePct", label: "绝对估值 (口径/空间)", shortLabel: "DCF估值", align: "", sortable: true },
    rim: { key: "rimUpsidePct", label: "RIM估值 (空间)", shortLabel: "RIM估值", align: "", sortable: true },
    irr: { key: "impliedIrr", label: "隐含回报 IRR", shortLabel: "IRR", align: "", sortable: true },
    debt: { key: "debtRatioPct", label: "负债 / 净现金比", shortLabel: "负债率", align: "", sortable: true },
    vol: { key: "vol3y", label: "3Y波动 / 回撤", shortLabel: "3Y波动", align: "", sortable: true },
    actions: { key: "actions", label: "操作", shortLabel: "操作", align: "center", sortable: false }
  };

  const tblView = STATE.compare.tableView || "core";
  const viewOrders = {
    core: isDivMode
      ? ["symbol", "mktCap", "sh", "dtf", "dst", "cov", "el", "pe", "pb", "rpb", "actions"]
      : (isQualMode
        ? ["symbol", "mktCap", "roic", "roiic", "pbBogle", "irr", "rpb", "fcf", "qual", "pe", "actions"]
        : ["symbol", "mktCap", "cycMoat", "rpb", "pb", "cycElast", "evEbit", "cycEdge", "debt", "pe", "actions"]),
    valuation: ["symbol", "mktCap", "unadjPrice", "pe", "pb", "evEbit", "fcf", "g1Base", "dcf", "rim", "irr", "actions"],
    quality: ["symbol", "mktCap", "rpb", "roic", "roiic", "qual", "debt", "vol", "sh", "dtf", "dst", "cov", "el", "actions"],
    all: isDivMode
      ? ["symbol", "mktCap", "unadjPrice", "sh", "dtf", "dst", "cov", "el", "vol", "pe", "pb", "rpb", "fcf", "roic", "roiic", "pbBogle", "qual", "evEbit", "cycEdge", "g1Base", "dcf", "rim", "irr", "debt", "actions"]
      : (isQualMode
        ? ["symbol", "mktCap", "unadjPrice", "roic", "roiic", "pbBogle", "irr", "rpb", "fcf", "qual", "pe", "pb", "evEbit", "cycEdge", "g1Base", "dcf", "rim", "debt", "sh", "dtf", "vol", "dst", "cov", "el", "actions"]
        : ["symbol", "mktCap", "unadjPrice", "cycMoat", "rpb", "pb", "cycElast", "evEbit", "cycEdge", "debt", "pe", "roic", "roiic", "pbBogle", "fcf", "qual", "g1Base", "dcf", "rim", "irr", "vol", "sh", "dtf", "dst", "cov", "el", "actions"])
  };
  const order = viewOrders[tblView] || viewOrders.core;
  const cols = order.map(k => ({ ...colMap[k], id: k }));
  document.querySelectorAll("#seg-cmp-table-view button").forEach(btn => {
    btn.classList.toggle("active", (btn.dataset.view || "core") === tblView);
  });

  thead.innerHTML = `<tr>${cols.map(c => {
    const active = STATE.compare.sortBy === c.key;
    const arrow = active ? (STATE.compare.sortDir === "asc" ? " ▲" : " ▼") : "";
    const cls = [c.align, c.sortable ? "sortable" : "", active ? "sort-active" : ""].filter(Boolean).join(" ");
    const dispLbl = showDetails ? c.label : (c.shortLabel || c.label);
    const thTitle = dispLbl !== c.label ? ` title="${esc(c.label)}"` : "";
    return `<th class="${cls}"${thTitle} ${c.sortable ? `data-cmp-sort="${esc(c.key)}"` : ""}>${esc(dispLbl)}${arrow}</th>`;
  }).join("")}</tr>`;

  thead.querySelectorAll("th[data-cmp-sort]").forEach(th => {
    th.addEventListener("click", () => {
      const k = th.dataset.cmpSort;
      if (STATE.compare.sortBy === k) {
        STATE.compare.sortDir = STATE.compare.sortDir === "desc" ? "asc" : "desc";
      } else {
        STATE.compare.sortBy = k;
        STATE.compare.sortDir = (k === "peTtm" || k === "pe3yNorm" || k === "pe5yNorm" || k === "evToEbitTtm" || k === "evToEbit3y" || k === "evToEbit5y" || k === "evToEbitNorm3y" || k === "evToEbitNorm5y" || k === "pb" || k === "pbToBogle3y" || k === "pbToBogle5y" || k === "pegy3y" || k === "pegy5y" || k === "code" || k === "vol3y" || k === "debtRatioPct") ? "asc" : "desc";
      }
      renderCompareResults();
    });
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${cols.length}" class="center flat" style="padding:28px;">${STATE.compare.loading ? "正在并发拉取并计算同业数据…" : "暂无可展示的对比数据"}</td></tr>`;
    return;
  }

  const sk = STATE.compare.sortBy;
  const sdir = STATE.compare.sortDir === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const va = a[sk];
    const vb = b[sk];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "string") return va.localeCompare(vb) * sdir;
    return (va - vb) * sdir;
  });

  const fmtUpsideCell = (val, up, subPrefix = "") => {
    if (val == null) return `<span class="flat">--</span>`;
    const cls = up == null ? "flat" : (up >= 15 ? "down" : (up <= -10 ? "up" : "flat"));
    const color = up == null ? "var(--ink-faint)" : (up >= 15 ? "var(--emerald)" : (up <= -10 ? "var(--crimson)" : "var(--ink-muted)"));
    const sub = `${subPrefix ? subPrefix + " · " : ""}${up != null ? fmtPct(up, 1, true) : "--"}`;
    return `<strong>¥${fmtNum(val)}</strong><br><small class="${cls}" style="color:${color};font-size:10.5px;">${esc(sub)}</small>`;
  };

  // Compute column best values for subtle visual winner highlights (Option B)
  const bestMap = {};
  if (sorted.length >= 2) {
    const bestDefs = [
      { key: "shareholderYieldPct", mode: "max" },
      { key: "netShYield5y", mode: "max" },
      { key: "divStabilityScore", mode: "max", minPos: true },
      { key: covKey, mode: "max", minPos: true },
      { key: elKey, mode: "max" },
      { key: rpbKey, mode: "max", minPos: true },
      { key: roicKey, mode: "max", minPos: true },
      { key: roiicKey, mode: "max" },
      { key: fcfKey, mode: "max", minPos: true },
      { key: "impliedIrr", mode: "max" },
      { key: "dcfUpsidePct", mode: "max" },
      { key: "rimUpsidePct", mode: "max" },
      { key: cycMoatKey, mode: "max", minPos: true },
      { key: cycElastKey, mode: "max", minPos: true },
      { key: peKey, mode: "min", minPos: true },
      { key: "pb", mode: "min", minPos: true },
      { key: evEbitKey, mode: "min", minPos: true },
      { key: pbBogleKey, mode: "min", minPos: true },
      { key: "vol3y", mode: "min", minPos: true },
      { key: "debtRatioPct", mode: "min", minPos: true }
    ];
    for (const def of bestDefs) {
      const vals = sorted
        .map(r => r[def.key])
        .filter(v => v != null && Number.isFinite(Number(v)) && (!def.minPos || Number(v) > 0))
        .map(Number);
      if (vals.length >= 2) {
        bestMap[def.key] = def.mode === "max" ? Math.max(...vals) : Math.min(...vals);
      }
    }
  }
  const bestCls = (k, v) => {
    if (bestMap[k] == null || v == null || !Number.isFinite(Number(v))) return "";
    return Math.abs(Number(v) - bestMap[k]) < 1e-6 ? " cmp-cell-best" : "";
  };
  const scoreBar = (score, colorVar) => {
    const pct = Math.max(0, Math.min(100, Number(score) || 0));
    return `<span class="cmp-mini-bar" aria-hidden="true"><i style="width:${pct.toFixed(0)}%;background:${colorVar};"></i></span>`;
  };

  tbody.innerHTML = sorted.map(r => {
    const peMainVal = r[peKey];
    const peSub = hz === "5y"
      ? (r.pe5yAvg != null ? `5Y均PE ${fmtNum(r.pe5yAvg, 1)}x` : "--")
      : (hz === "3y"
        ? (r.pe3yAvg != null ? `3Y均PE ${fmtNum(r.pe3yAvg, 1)}x` : "--")
        : (r.pePct5y != null ? `${r.pePct5y.toFixed(0)}% 分位` : "--"));
    const pbSub = hz === "5y"
      ? (r.pb5yAvg != null ? `5Y均 ${fmtNum(r.pb5yAvg, 2)}x` : "--")
      : (hz === "3y"
        ? (r.pb3yAvg != null ? `3Y均 ${fmtNum(r.pb3yAvg, 2)}x` : "--")
        : (r.pbPct5y != null ? `${r.pbPct5y.toFixed(0)}% 分位` : "--"));
    const rpbMain = r[rpbKey];
    const rpbVolRef = hz === "5y" ? r.roeVol5y : (r.roeVol3y ?? r.roeVol5y);
    const rpbColor = rpbMain == null
      ? "var(--ink-faint)"
      : ((rpbMain >= (r.rUsed || 8) && (rpbVolRef == null || rpbVolRef <= 5))
        ? "var(--emerald)"
        : (rpbMain < 4 ? "var(--crimson)" : "var(--ink)"));
    const rpbSub = hz === "5y"
      ? `5Y ROE ${r.roeMean5y != null ? r.roeMean5y.toFixed(1) + "%" : "--"} · 波动±${r.roeVol5y != null ? r.roeVol5y.toFixed(1) + "%" : "--"}`
      : (hz === "3y"
        ? `3Y ROE ${r.roeMean3y != null ? r.roeMean3y.toFixed(1) + "%" : "--"} · 波动±${(r.roeVol3y ?? r.roeVol5y) != null ? (r.roeVol3y ?? r.roeVol5y).toFixed(1) + "%" : "--"}`
        : `3Y均 ${r.roeToPb3y != null ? r.roeToPb3y.toFixed(1) + "%" : "--"} · 5Y均 ${r.roeToPb5y != null ? r.roeToPb5y.toFixed(1) + "%" : "--"}`);
    const divTxt = r.divYieldPct != null
      ? (r.hasPostExDilution && r.rawDivYieldPct != null
        ? `原${r.rawDivYieldPct.toFixed(1)}%`
        : `股息${r.divYieldPct.toFixed(1)}%`)
      : "股息--";
    const bbVal = r.buybackYieldPct || 0;
    const bbHtml = bbVal >= 0.05
      ? ` <span style="color:var(--emerald);">+回购${bbVal.toFixed(2)}%</span>`
      : (bbVal <= -0.05
        ? ` · <span style="color:var(--ochre);">股本+${Math.abs(bbVal).toFixed(1)}%</span>`
        : (r.payoutPct != null ? `·派息${r.payoutPct.toFixed(0)}%` : ""));
    const shColor = (r.shareholderYieldPct != null && r.shareholderYieldPct < 0) ? "color:var(--crimson);" : "";
    const fcfMain = r[fcfKey];
    const ccHorizon = hz === "3y" ? (r.cashConv3y ?? r.cashConv5y) : r.cashConv5y;
    const fcfSub = ccHorizon != null ? `${hz === "3y" ? "3Y" : "5Y"}净现 ${ccHorizon.toFixed(2)}x` : `${hz === "3y" ? "3Y" : "5Y"}净现 --`;
    const roicMain = r[roicKey];
    const roicVolShow = hz === "3y" ? (r.roeVol3y ?? r.roeVol5y) : r.roeVol5y;
    const roicSub = `${r.roicIsRoeProxy ? "ROE口径" : (r.roicDebtBasis || "剔杠杆")} · 波动${roicVolShow != null ? roicVolShow.toFixed(1) + "%" : "--"}`;
    const roicTitleAttr = ` title="${esc(`ROIC 投入资本口径: ${r.roicDebtBasis || "--"}；权益口径: ${r.equityBasis || "--"}`)}"`;
    const roiicMain = r[roiicKey];
    const roiicStatus = hz === "5y" ? (r.roiic5yStatus || "insufficient") : (r.roiic3yStatus || "insufficient");
    const roiicColor = roiicMain == null
      ? (roiicStatus === "turnaround" ? "var(--ochre)" : "var(--ink-faint)")
      : (roiicMain >= 15 ? "var(--emerald)" : (roiicMain < 0 ? "var(--crimson)" : "var(--ink)"));
    const roiicSub = roiicMain == null && roiicStatus === "turnaround"
      ? "基期亏损转盈"
      : (roiicMain == null && roiicStatus === "loss"
        ? "窗口内亏损"
        : `${r.qualityArchetype || "均衡白马"}${r.reinvestRatePct != null ? ` · 留存${r.reinvestRatePct.toFixed(0)}%` : ""}`);
    const bogleValShow = hz === "5y" ? (r.bogleRet5y ?? r.bogleRet3y) : (r.bogleRet3y ?? r.bogleRet5y);
    const roiicTipTxt = roiicMain == null && roiicStatus === "turnaround"
      ? "窗口基期亏损或近两年多次亏损，跳过亏损年会导致 ROIIC 虚高，已标记为「扭亏」"
      : `留存再投资增量回报 ROIIC = Δ归母净利 ÷ 累计留存净利；长期复利总回报(股东回报+g) = ${bogleValShow != null ? fmtPct(bogleValShow, 1, true) : "--"}`;
    const roiicTitleAttr = ` title="${esc(roiicTipTxt)}"`;
    const pbBogleVal = r[pbBogleKey];
    const pbBogleColor = pbBogleVal == null
      ? "var(--ink-faint)"
      : (qCompY === "pe_norm"
        ? (pbBogleVal <= 1.0 ? "var(--emerald)" : (pbBogleVal > 2.0 ? "var(--crimson)" : "var(--ink)"))
        : (pbBogleVal <= 0.25 ? "var(--emerald)" : (pbBogleVal > 0.50 ? "var(--crimson)" : "var(--ink)")));
    const pbBogleAlt = hz === "5y" ? (r.pbToBogle5y ?? r.pbToBogle3y) : (r.pbToBogle3y ?? r.pbToBogle5y);
    const pegyAlt = hz === "5y" ? (r.pegy5y ?? r.pegy3y) : (r.pegy3y ?? r.pegy5y);
    const pbBogleSub = bogleValShow == null
      ? "基期亏损/无增速"
      : `总回报 ${fmtPct(bogleValShow, 1, true)} · ${qCompY === "pe_norm" ? (pbBogleAlt != null ? `PB/回报 ${pbBogleAlt.toFixed(2)}x` : "PB/回报 --") : (pegyAlt != null ? `PEGY ${pegyAlt.toFixed(2)}x` : "PEGY --")}`;
    const pbBogleTitleAttr = ` title="${esc(`PB ÷ 复利总回报(股东回报+净利增速g) 与 PEGY = 均利PE ÷ 复利总回报，数值越低代表在同等长期复利回报下付出的估值越便宜（性价比越高）`)}"`;
    const g1Sub = r.npYoy1yRaw != null ? `1Y ${fmtPct(r.npYoy1yRaw, 1, true)}` : "1Y --";
    const irrColor = r.impliedIrr == null ? "var(--ink-faint)" : (r.impliedIrr >= (r.rUsed || 8) ? "var(--emerald)" : "var(--crimson)");
    const debtTxt = r.debtRatioPct != null ? `${r.debtRatioPct.toFixed(0)}%` : "--";
    const ncSub = r.netCashToMktCap != null ? `净现 ${fmtPct(r.netCashToMktCap, 0, true)}` : "净现 --";
    const debtTitleAttr = !r.isFinancial
      ? ` title="${esc(`总负债率 ${debtTxt}，估算有息负债率 ${r.estIbDebtRatioPct != null ? r.estIbDebtRatioPct.toFixed(1) + "%" : "--"}（OPM 行业高总负债多为无息应付/预收）`)}"`
      : "";
    const volTxt = r.vol3y != null ? `${r.vol3y.toFixed(1)}%` : "--";
    const ddSub = r.maxDd3y != null ? `回撤 ${r.maxDd3y.toFixed(0)}%` : "--";
    const effRisk = isDivMode ? r.divRiskFlag : (isQualMode ? r.qualityRiskFlag : (isCycleMode ? r.cycleRiskFlag : r.riskFlag));
    const riskMark = isDivMode
      ? (effRisk === "low_vol"
        ? `<span style="color:var(--emerald);font-weight:600;">[真红利] </span>`
        : (effRisk === "high_risk" ? `<span style="color:var(--crimson);font-weight:600;">[排雷] </span>` : ""))
      : (isQualMode
        ? (effRisk === "low_vol"
          ? `<span style="color:var(--emerald);font-weight:600;">[白马] </span>`
          : (effRisk === "high_risk" ? `<span style="color:var(--crimson);font-weight:600;">[排雷] </span>` : ""))
        : (isCycleMode
          ? (effRisk === "low_vol"
            ? `<span style="color:var(--emerald);font-weight:600;">[${esc(r.cycleArchetype || "周期优选")}] </span>`
            : (effRisk === "high_risk"
              ? `<span style="color:var(--crimson);font-weight:600;">[${esc(r.cycleArchetype || "周期排雷")}] </span>`
              : (r.cycleArchetype && r.cycleArchetype !== "周期观察"
                ? `<span style="color:var(--ochre);font-weight:600;">[${esc(r.cycleArchetype)}] </span>`
                : "")))
          : (effRisk === "low_vol"
            ? `<span style="color:var(--emerald);font-weight:600;">[低波] </span>`
            : (effRisk === "high_risk" ? `<span style="color:var(--crimson);font-weight:600;">[预警] </span>` : ""))));
    const covVal = r[covKey];
    const covColor = covVal == null ? "var(--ink-faint)" : (covVal >= 1.2 ? "var(--emerald)" : (covVal < 1.0 ? "var(--crimson)" : "var(--ink)"));
    const covSub = r.fcfCoverageIsProfitProxy
      ? `${r.payoutBasis && r.payoutBasis.includes("普通股") ? "普通股盈利" : "盈利覆盖"} · 派息${r.payoutPct != null ? r.payoutPct.toFixed(0) + "%" : "--"}`
      : `CapEx/OCF ${r.capexToOcfPct != null ? r.capexToOcfPct.toFixed(0) + "%" : "--"}`;
    const shTitleParts = [];
    if (r.divEventsDetail) shTitleParts.push(r.divEventsDetail);
    if (Math.abs(bbVal) >= 0.05) {
      shTitleParts.push(
        bbVal >= 0
          ? `净回购: +${bbVal.toFixed(2)}% (${r.buybackSource}${r.buybackNote ? "·" + r.buybackNote : ""})`
          : (r.hasPostExDilution
            ? `股本扩张: +${Math.abs(bbVal).toFixed(2)}% (${r.buybackSource}${r.buybackNote ? "·" + r.buybackNote : ""}，已按利润与分红比例不变、最新股本摊薄计算预期股息率)`
            : `股本扩张: +${Math.abs(bbVal).toFixed(2)}% (${r.buybackSource}${r.buybackNote ? "·" + r.buybackNote : ""}，发生于最近除息前，最新派息已按新股本实施)`)
      );
    }
    const shTitleAttr = shTitleParts.length ? ` title="${esc(shTitleParts.join("\n"))}"` : "";
    const covTitleTxt = r.fcfCoverageIsProfitProxy
      ? `金融股不适用实业FCF，采用「${r.payoutBasis || "TTM"}净利 ÷ 现金分红」≈ 1 ÷ 派息率，倍数越高代表留存收益缓冲越厚`
      : `FCF ÷ (现金分红 + 净回购)，≥1.0x 表示自由现金流全覆盖`;
    const covTitleAttr = ` title="${esc(covTitleTxt)}"`;
    const elMain = r[elKey];
    const elAlt = elMode === "forward_pot"
      ? `3Y DPS ${r.divCagr3y != null ? fmtPct(r.divCagr3y, 1, true) : "--"}`
      : `潜能 ${r.divElasticityForward != null ? fmtPct(r.divElasticityForward, 1, true) : "--"}`;
    const dstColor = r.divStabilityScore >= 75
      ? "var(--emerald)"
      : (r.divStabilityScore >= 50 ? "var(--ink)" : (r.divStabilityScore > 0 ? "var(--crimson)" : "var(--ink-faint)"));
    const dstSub = r.divStabilityScore > 0
      ? `连分${r.divConsecYears ?? 0}年${r.divCv5y != null ? ` · CV ${r.divCv5y.toFixed(2)}` : ""}${r.divCutCount5y > 0 ? ` · 缩水${r.divCutCount5y}次` : ""}`
      : "近5年无稳定派息";
    const dstTrap = r.divYieldTrap ? `<span style="color:#D97706;font-weight:600;">[慎] </span>` : "";

    const evEbitVal = r[evEbitKey];
    const evEbitSub = r.isFinancial
      ? "金融免算"
      : `${r.ebitCyclePct5y != null ? `分位 ${r.ebitCyclePct5y.toFixed(0)}%` : "分位 --"} · ${r.evDebtBasis}`;
    const evEbitTitle = r.isFinancial
      ? "金融行业不适用 EV/EBIT"
      : `EV 口径: ${r.evDebtBasis}；正常化基准: ${hz === "3y" ? "3年" : "5年"}正向中枢 EBIT；盈利周期分位 = TTM EBIT 在近5年峰谷中的百分位 (>80% 严防周期顶低PE接盘)`;
    const cycEdgeMain = r[cycEdgeKey];
    const cycEdgeIsPctPos = cycEdgeKey === "ebitCyclePct5y";
    const cycEdgeColor = cycEdgeMain == null
      ? "var(--ink-faint)"
      : (cycEdgeIsPctPos
        ? (cycEdgeMain > 80 ? "var(--crimson)" : (cycEdgeMain <= 30 ? "var(--emerald)" : "var(--ink)"))
        : (cycEdgeMain > 0 ? "var(--emerald)" : (cycEdgeMain < -3 ? "var(--crimson)" : "var(--ink)")));
    const cycEdgeAlt = cycEdgeIsPctPos
      ? `Δ毛利同比 ${r.qGmYoyPp != null ? fmtPct(r.qGmYoyPp, 1, true).replace("%", "pp") : "--"}`
      : (cycInflect === "gm_qoq"
        ? `同比 ${r.qGmYoyPp != null ? fmtPct(r.qGmYoyPp, 1, true).replace("%", "pp") : "--"}`
        : `环比 ${r.qGmQoqPp != null ? fmtPct(r.qGmQoqPp, 1, true).replace("%", "pp") : "--"}`);
    const cycCapexTxt = r.capexToRevPct != null ? ` · CapEx ${r.capexToRevPct.toFixed(0)}%` : "";
    const cycMoatMain = r[cycMoatKey];
    const cycMoatColor = cycMoatMain == null ? "var(--ink-faint)" : (cycMoatMain >= 60 ? "var(--emerald)" : (cycMoatMain < 35 ? "var(--crimson)" : "var(--ink)"));
    const cycMoatSub = r.isFinancial
      ? "金融免算"
      : `5Y造血 ${r.ocfToCapex5y != null ? r.ocfToCapex5y.toFixed(2) + "x" : "--"} · 5Y债率 ${r.debtRatio5yMean != null ? r.debtRatio5yMean.toFixed(0) + "%" : "--"}`;
    const cycMoatTitle = r.isFinancial
      ? "金融行业不适用"
      : `5Y财务健康=${r.cycHealthScore ?? "--"}分；5Y累计OCF/CapEx=${r.ocfToCapex5y != null ? r.ocfToCapex5y.toFixed(2) + "x" : "--"}；5Y平均负债率=${r.debtRatio5yMean != null ? r.debtRatio5yMean.toFixed(1) + "%" : "--"}；5Y平均现金/债=${r.cashToDebt5yMean != null ? r.cashToDebt5yMean.toFixed(0) + "%" : "--"}；5Y平均毛利=${r.ttmGmMean5y != null ? r.ttmGmMean5y.toFixed(1) + "%" : "--"}`;
    const cycElastMain = r[cycElastKey];
    const cycElastSub = cycElastTbl === "gm_elast"
      ? `峰值收益 ${r.peakEarnYield5y != null ? r.peakEarnYield5y.toFixed(0) + "%" : "--"} · ${r.cycleArchetype || "周期观察"}`
      : `+1pp ${r.gmElasticityPct != null ? r.gmElasticityPct.toFixed(2) + "%" : "--"} · ${r.cycleArchetype || "周期观察"}`;
    const cycElastTitle = `毛利+1pp盈利弹性 = TTM营收 ÷ 总市值 × 1%（等价 1/PS）；5Y峰值盈利收益率 = 近5年最高年度净利 ÷ 总市值`;

    const cellHtml = {
      symbol: `<td class="left cmp-sym-cell"><div class="cmp-sym-wrap"><span class="cmp-sym-name">${esc(r.name)}</span><span class="cmp-sym-code mono">${esc(r.code)}</span></div></td>`,
      code: `<td class="left mono"><strong>${esc(r.code)}</strong></td>`,
      name: `<td class="left">${esc(r.name)}</td>`,
      mktCap: `<td class="mono">${esc(fmtMoneyShort(r.mktCap))}</td>`,
      unadjPrice: `<td class="mono">¥${fmtNum(r.unadjPrice)}</td>`,
      [peKey]: `<td class="${bestCls(peKey, peMainVal)}" title="${esc(peSub)}">${peMainVal != null ? `<strong>${fmtNum(peMainVal, 1)}x</strong><br><small class="flat" style="font-size:10.5px;">${peSub}</small>` : `<span class="flat">亏损/无</span>`}</td>`,
      [evEbitKey]: `<td class="${bestCls(evEbitKey, evEbitVal)}" title="${esc(`${evEbitSub}\n${evEbitTitle}`)}">${evEbitVal != null ? `<strong>${fmtNum(evEbitVal, 1)}x</strong><br><small class="flat" style="font-size:10.5px;">${esc(evEbitSub)}</small>` : `<span class="flat">${r.isFinancial ? "金融免算" : "亏损/无"}</span>`}</td>`,
      [cycEdgeKey]: `<td class="mono" title="${esc(cycEdgeAlt + cycCapexTxt)}"><strong style="color:${cycEdgeColor};">${cycEdgeMain != null ? (cycEdgeIsPctPos ? cycEdgeMain.toFixed(0) + "%" : fmtPct(cycEdgeMain, 1, true).replace("%", "pp")) : "--"}</strong><br><small class="flat" style="font-size:10.5px;">${esc(cycEdgeAlt + cycCapexTxt)}</small></td>`,
      [cycMoatKey]: `<td class="mono${bestCls(cycMoatKey, cycMoatMain)}" title="${esc(cycMoatTitle)}">${r.isFinancial ? `<span class="flat">金融免算</span>` : `<span class="cmp-score-cell"><strong style="color:${cycMoatColor};">${cycMoatMain != null ? cycMoatMain.toFixed(0) + "分" : "--"}</strong>${!showDetails && cycMoatMain != null ? scoreBar(cycMoatMain, cycMoatColor) : ""}</span><br><small class="flat" style="font-size:10.5px;">${esc(cycMoatSub)}</small>`}</td>`,
      [cycElastKey]: `<td class="mono${bestCls(cycElastKey, cycElastMain)}" title="${esc(`${cycElastSub}\n${cycElastTitle}`)}">${r.isFinancial && cycElastTbl === "gm_elast" ? `<span class="flat">金融免算</span>` : `<strong>${cycElastMain != null ? cycElastMain.toFixed(cycElastTbl === "gm_elast" ? 2 : 0) + "%" : "--"}</strong><br><small class="flat" style="font-size:10.5px;">${esc(cycElastSub)}</small>`}</td>`,
      pb: `<td class="${bestCls("pb", r.pb)}" title="${esc(pbSub)}">${r.pb != null ? `<strong>${fmtNum(r.pb, 2)}x</strong><br><small class="flat" style="font-size:10.5px;">${pbSub}</small>` : `--`}</td>`,
      [rpbKey]: `<td class="${bestCls(rpbKey, rpbMain)}" title="${esc(rpbSub)}">${rpbMain != null ? `<strong style="color:${rpbColor};">${rpbMain.toFixed(1)}%</strong><br><small class="flat" style="font-size:10.5px;">${esc(rpbSub)}</small>` : `<span class="flat">--</span><br><small class="flat" style="font-size:10.5px;">${esc(rpbSub)}</small>`}</td>`,
      shareholderYieldPct: `<td class="${bestCls("shareholderYieldPct", r.shareholderYieldPct)}" title="${esc(`${divTxt}${bbVal >= 0.05 ? ` +回购${bbVal.toFixed(2)}%` : (bbVal <= -0.05 ? ` · 股本+${Math.abs(bbVal).toFixed(1)}%` : (r.payoutPct != null ? ` · 派息${r.payoutPct.toFixed(0)}%` : ""))}${shTitleParts.length ? "\n" + shTitleParts.join("\n") : ""}`)}">${r.shareholderYieldPct != null ? `<strong style="${shColor}">${r.shareholderYieldPct.toFixed(2)}%</strong><br><small class="flat" style="font-size:10.5px;">${esc(divTxt)}${bbHtml}</small>` : `--`}</td>`,
      netShYield5y: (() => {
        const y5 = r.netShYield5y;
        const va = r.divToFinAll;
        const v5 = r.divToFin5y;
        const sinceTag = r.shFinSinceYr ? `${r.shFinSinceYr}起` : "上市起";
        const net = (r.cumDivAll != null && r.cumEqFinAll != null) ? (r.cumDivAll - r.cumEqFinAll) : null;
        const allSub = va == null ? "全史--" : (va >= 9990 ? "全史无融资" : `全史${va.toFixed(1)}x`);
        const f5Sub = v5 == null ? "5Y--" : (v5 >= 9990 ? "5Y无再融资" : `5Y${v5.toFixed(1)}x`);
        const tip = `${allSub} · ${f5Sub}\n近5年年均净股东回报率(扣再融资/当前市值) · 全史(${sinceTag})累计分红+回购 ${fmtMoneyShort(r.cumDivAll)} / 累计股权融资 ${fmtMoneyShort(r.cumEqFinAll)}${net != null ? ` · 净反哺 ${net >= 0 ? "+" : ""}${fmtMoneyShort(net)}` : ""}`;
        const mainHtml = y5 == null
          ? `<span class="flat">--</span>`
          : `<strong style="color:${y5 >= 3 ? "var(--emerald)" : (y5 >= 1 ? "var(--ochre)" : (y5 >= 0 ? "var(--ink)" : "var(--crimson)"))};">${y5 > 0 ? "+" : ""}${y5.toFixed(2)}%</strong>`;
        return `<td class="mono${bestCls("netShYield5y", y5)}" title="${esc(tip)}">${mainHtml}<br><small class="flat" style="font-size:10.5px;">${esc(`${allSub} · ${f5Sub}`)}</small></td>`;
      })(),
      divStabilityScore: `<td class="${bestCls("divStabilityScore", r.divStabilityScore)}" title="${esc(`${r.divStabilityGrade || "无分红"} · ${dstSub}`)}"><span class="cmp-score-cell">${dstTrap}<strong style="color:${dstColor};">${r.divStabilityScore ?? 0}分</strong>${!showDetails ? scoreBar(r.divStabilityScore, dstColor) : `<span class="cmp-dst-grade" style="color:${dstColor};"> ${esc(r.divStabilityGrade || "无分红")}</span>`}</span><br><small class="flat" style="font-size:10.5px;">${esc(dstSub)}</small></td>`,
      [covKey]: `<td class="${bestCls(covKey, covVal)}" title="${esc(`${covSub}\n${covTitleTxt}`)}">${covVal != null ? `<strong style="color:${covColor};">${covVal.toFixed(2)}x</strong><br><small class="flat" style="font-size:10.5px;">${esc(covSub)}</small>` : `<span class="flat">--</span><br><small class="flat" style="font-size:10.5px;">${esc(covSub)}</small>`}</td>`,
      [elKey]: `<td class="mono ${clsSign(elMain)}${bestCls(elKey, elMain)}" title="${esc(elAlt)}"><strong>${elMain != null ? fmtPct(elMain, 1, true) : "--"}</strong><br><small class="flat" style="font-size:10.5px;">${esc(elAlt)}</small></td>`,
      [fcfKey]: `<td class="${bestCls(fcfKey, fcfMain)}" title="${esc(fcfSub)}">${fcfMain != null ? `<strong>${fcfMain.toFixed(1)}%</strong><br><small class="flat" style="font-size:10.5px;">${esc(fcfSub)}</small>` : `<span class="flat">--</span><br><small class="flat" style="font-size:10.5px;">${esc(fcfSub)}</small>`}</td>`,
      [roicKey]: `<td class="${bestCls(roicKey, roicMain)}" title="${esc(`${roicSub}\nROIC 投入资本口径: ${r.roicDebtBasis || "--"}；权益口径: ${r.equityBasis || "--"}`)}">${roicMain != null ? `<strong>${roicMain.toFixed(1)}%</strong><br><small class="flat" style="font-size:10.5px;">${esc(roicSub)}</small>` : `--`}</td>`,
      [roiicKey]: `<td class="mono${bestCls(roiicKey, roiicMain)}" title="${esc(roiicTipTxt)}">${roiicMain != null ? `<strong style="color:${roiicColor};">${fmtPct(roiicMain, 1, true)}</strong>` : `<strong style="color:${roiicColor};">${roiicStatus === "turnaround" ? "扭亏" : (roiicStatus === "loss" ? "亏损" : "--")}</strong>`}<br><small class="flat" style="font-size:10.5px;">${esc(roiicSub)}</small></td>`,
      [pbBogleKey]: `<td class="mono${bestCls(pbBogleKey, pbBogleVal)}" title="${esc(`${pbBogleSub}\n数值越低代表同等复利速度下估值越便宜`)}">${pbBogleVal != null ? `<strong style="color:${pbBogleColor};">${pbBogleVal.toFixed(2)}x</strong>` : `<span class="flat">--</span>`}<br><small class="flat" style="font-size:10.5px;">${esc(pbBogleSub)}</small></td>`,
      accrualRatio: `<td title="${esc(r.arToRevPct != null ? `应收占营收 ${r.arToRevPct.toFixed(1)}%` : (r.isFinancial ? "金融免算" : "应收 --"))}">${r.accrualRatio != null ? `<strong style="color:${r.accrualRatio > 8 ? "var(--crimson)" : (r.accrualRatio <= 2 ? "var(--emerald)" : "var(--ink)")};">${fmtPct(r.accrualRatio, 1, true)}</strong>` : `<span class="flat">--</span>`}<br><small class="flat" style="font-size:10.5px;">${r.arToRevPct != null ? `应收 ${r.arToRevPct.toFixed(1)}%` : (r.isFinancial ? "金融免算" : "应收 --")}</small></td>`,
      g1Base: `<td class="mono ${clsSign(r.g1Base)}" title="${esc(g1Sub)}"><strong>${r.g1Base != null ? fmtPct(r.g1Base, 1, true) : "--"}</strong><br><small class="flat" style="font-size:10.5px;">${esc(g1Sub)}</small></td>`,
      dcfUpsidePct: `<td class="${bestCls("dcfUpsidePct", r.dcfUpsidePct)}" title="${esc(`${r.dcfBaseLabel || "DCF"} · 空间 ${r.dcfUpsidePct != null ? fmtPct(r.dcfUpsidePct, 1, true) : "--"}`)}">${fmtUpsideCell(r.dcfMid, r.dcfUpsidePct, r.dcfBaseLabel)}</td>`,
      rimUpsidePct: `<td class="${bestCls("rimUpsidePct", r.rimUpsidePct)}" title="${esc(`RIM 空间 ${r.rimUpsidePct != null ? fmtPct(r.rimUpsidePct, 1, true) : "--"}`)}">${fmtUpsideCell(r.rimMid, r.rimUpsidePct)}</td>`,
      impliedIrr: `<td class="mono${bestCls("impliedIrr", r.impliedIrr)}" style="font-weight:700;color:${irrColor};" title="${esc(`折现率 r = ${r.rUsed != null ? r.rUsed.toFixed(2) + "%" : "--"}`)}">${r.impliedIrr != null ? r.impliedIrr.toFixed(2) + "%" : "--"}<br><small class="flat" style="font-weight:400;font-size:10px;">r=${r.rUsed != null ? r.rUsed.toFixed(2) + "%" : "--"}</small></td>`,
      debtRatioPct: `<td class="mono${bestCls("debtRatioPct", r.debtRatioPct)}" title="${esc(`${ncSub}${!r.isFinancial ? `\n估算有息负债率 ${r.estIbDebtRatioPct != null ? r.estIbDebtRatioPct.toFixed(1) + "%" : "--"}` : ""}`)}">${esc(debtTxt)}<br><small class="flat" style="font-size:10.5px;">${esc(ncSub)}</small></td>`,
      vol3y: `<td class="mono${bestCls("vol3y", r.vol3y)}" title="${esc(ddSub)}">${riskMark}${esc(volTxt)}<br><small class="flat" style="font-size:10.5px;">${esc(ddSub)}</small></td>`,
      actions: `<td class="center cmp-act-cell"><button type="button" class="btn-icon" data-cmp-open="${esc(r.code)}" title="打开个股看板" aria-label="打开 ${esc(r.name)} 个股看板">↗</button><button type="button" class="btn-icon btn-icon-danger" data-cmp-rm="${esc(r.code)}" title="移除对比" aria-label="移除 ${esc(r.name)}">×</button></td>`
    };
    return `<tr data-cmp-row="${esc(r.code)}">${cols.map(c => cellHtml[c.id] || cellHtml[c.key] || "<td>--</td>").join("")}</tr>`;
  }).join("");

  tbody.querySelectorAll("tr[data-cmp-row]").forEach(tr => {
    const code = tr.dataset.cmpRow;
    tr.addEventListener("mouseenter", () => {
      document.querySelectorAll("#cmp-scatter-svg .scatter-dot").forEach(d => {
        d.classList.toggle("is-active", d.dataset.cmpDot === code);
      });
    });
    tr.addEventListener("mouseleave", () => {
      document.querySelectorAll("#cmp-scatter-svg .scatter-dot.is-active").forEach(d => d.classList.remove("is-active"));
    });
  });
  tbody.querySelectorAll("[data-cmp-open]").forEach(btn => {
    btn.addEventListener("click", () => compareHandlers.onOpenStock?.(btn.dataset.cmpOpen, false));
  });
  tbody.querySelectorAll("[data-cmp-rm]").forEach(btn => {
    btn.addEventListener("click", () => removeCompareStock(btn.dataset.cmpRm, true));
  });
}

export function renderCompareResults() {
  syncCompareControls();
  const rows = getCompareRows();
  renderCompareScatter(rows);
  renderCompareTable(rows);
}

export async function performCompareSearch() {
  const inp = document.getElementById("cmp-search-input");
  const dd = document.getElementById("cmp-search-dropdown");
  if (!inp || !dd) return;
  const q = inp.value.trim();
  if (!q) {
    dd.classList.add("hidden");
    return;
  }
  try {
    const res = await quantFetch("/api/stocks", { q, limit: 15 });
    const items = res.items || [];
    if (!items.length) {
      dd.innerHTML = `<div class="search-opt flat">未找到匹配 “${esc(q)}” 的标的</div>`;
    } else {
      dd.innerHTML = items.map(it => {
        const metaTxt = [it.exchange || "--", it.sw_l2_name || it.sw_l1_name].filter(Boolean).join(" · ");
        return `
        <div class="search-opt" data-cmp-pick="${esc(it.thscode)}" data-cmp-pick-name="${esc(it.name || it.ticker || "")}">
          <span><strong>${esc(it.thscode)}</strong> · ${esc(it.name || it.ticker)}</span>
          <span class="mini-pill">${esc(metaTxt)}</span>
        </div>
      `;
      }).join("");
      dd.querySelectorAll(".search-opt[data-cmp-pick]").forEach(el => {
        el.addEventListener("click", () => {
          const c = el.dataset.cmpPick;
          const nm = el.dataset.cmpPickName;
          inp.value = "";
          dd.classList.add("hidden");
          addCompareStock(c, nm, true);
        });
      });
    }
    dd.classList.remove("hidden");
  } catch {
    dd.classList.add("hidden");
  }
}
