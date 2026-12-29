import { esc } from "./utils.js";
import { STATE } from "./state.js";
import { quantFetch } from "./api.js";

const TABS = [
  { id: "macro", label: "大盘估值", desc: "全A多维历史分位、31行业温度地图与沪深300 ERP", kw: "dapan guzhi macro csi300 erp 温度 行业 宽基" },
  { id: "industry", label: "行业相关", desc: "31 个申万一级行业相关性、PCA 与对冲组合", kw: "hangye xiangguan industry corr pca 申万 对冲" },
  { id: "portfolio", label: "自选组合", desc: "多策略动态调仓优化、回撤与反事实检验", kw: "zuhe portfolio opt erc 风险平价 权重 回测" },
  { id: "compare", label: "同业对比", desc: "申万行业直选与红利 / 白马 / 周期三模式横比", kw: "tongye duibi compare peers 散点 横比" },
  { id: "stock", label: "个股看板", desc: "K 线复权、历史分位带、绝对估值与财报排雷", kw: "gegu stock kline dcf rim 财报 估值 三表" },
  { id: "screener", label: "多维筛选", desc: "PR-v2 市赚率、慢变量五件套与全市场快照", kw: "shaixuan screener pr 慢变量 选股 股息" },
  { id: "inspect", label: "数据质检", desc: "四库就绪度、快照扫描、同步任务与交叉抽检", kw: "zhijian inspect health db overview 水位线 同步" },
  { id: "holdings", label: "持仓明细", desc: "当前持仓分布、净值走势、交易记录与清仓复盘", kw: "chicang holdings position 交易 记录 成交 盈亏 净值" }
];

const DEFAULT_QUICK_STOCKS = [
  { code: "600519.SH", name: "贵州茅台" },
  { code: "000858.SZ", name: "五粮液" },
  { code: "300750.SZ", name: "宁德时代" },
  { code: "600036.SH", name: "招商银行" },
  { code: "601318.SH", name: "中国平安" },
  { code: "688981.SH", name: "中芯国际" }
];

function isTypingTarget(el) {
  if (!el) return false;
  const tag = (el.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(el.isContentEditable);
}

function looksLikeFullCode(q) {
  return /^\d{6}\.(SH|SZ|BJ)$/i.test(q);
}

function looksLikeSixDigits(q) {
  return /^\d{6}$/.test(q);
}

function inferExchangeCode(digits) {
  if (/^(60|68|90)/.test(digits)) return `${digits}.SH`;
  if (/^(00|30|20)/.test(digits)) return `${digits}.SZ`;
  if (/^(43|83|87|88|92)/.test(digits)) return `${digits}.BJ`;
  return null;
}

export function initShell({ onSwitchTab, onOpenStock } = {}) {
  const isMac = /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || "");
  const kbdText = isMac ? "⌘ K" : "Ctrl K";
  const kbdEl = document.getElementById("wb-cmd-kbd");
  if (kbdEl) kbdEl.textContent = kbdText;
  document.querySelectorAll(".wb-shortcut-hint .wb-kbd").forEach(el => {
    el.textContent = kbdText;
  });

  initThemeToggle();

  // Sticky topbar subtle elevation on scroll
  const topbar = document.getElementById("wb-topbar");
  if (topbar) {
    const syncScroll = () => {
      topbar.classList.toggle("is-scrolled", window.scrollY > 4);
    };
    window.addEventListener("scroll", syncScroll, { passive: true });
    syncScroll();
  }

  // Status popover controls
  const statusBtn = document.getElementById("btn-status-pop");
  const statusPop = document.getElementById("wb-status-popover");
  const inspectBtn = document.getElementById("btn-pop-open-inspect");

  const setPopoverOpen = (open) => {
    if (!statusBtn || !statusPop) return;
    statusPop.classList.toggle("hidden", !open);
    statusBtn.setAttribute("aria-expanded", open ? "true" : "false");
  };

  if (statusBtn && statusPop) {
    statusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = statusPop.classList.contains("hidden");
      setPopoverOpen(willOpen);
    });
    statusPop.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", () => setPopoverOpen(false));
  }

  if (inspectBtn) {
    inspectBtn.addEventListener("click", () => {
      setPopoverOpen(false);
      onSwitchTab?.("inspect");
    });
  }

  // Command palette controls
  const openBtn = document.getElementById("btn-cmd-open");
  const overlay = document.getElementById("wb-cmd-overlay");
  const input = document.getElementById("wb-cmd-input");
  const listEl = document.getElementById("wb-cmd-list");
  if (!overlay || !input || !listEl) return;

  let items = [];
  let activeIdx = 0;
  let searchTimer = null;
  let searchSeq = 0;

  const isOpen = () => !overlay.classList.contains("hidden");

  const executeItem = (item) => {
    if (!item) return;
    closePalette();
    if (item.kind === "tab") {
      onSwitchTab?.(item.tab);
    } else if (item.kind === "stock") {
      onOpenStock?.(item.code);
    }
  };

  const renderItems = (groups, emptyMsg = "") => {
    items = [];
    if (!groups.length || groups.every(g => !g.rows.length)) {
      listEl.innerHTML = `<div class="wb-cmd-empty">${esc(emptyMsg || "未找到匹配结果")}</div>`;
      activeIdx = 0;
      return;
    }

    const parts = [];
    for (const group of groups) {
      if (!group.rows.length) continue;
      parts.push(`<div class="wb-cmd-group-label">${esc(group.title)}</div>`);
      for (const row of group.rows) {
        const idx = items.length;
        items.push(row);
        const tag = row.tag ? `<span class="wb-cmd-item-tag">${esc(row.tag)}</span>` : "";
        parts.push(
          `<button type="button" class="wb-cmd-item${idx === activeIdx ? " is-active" : ""}" data-cmd-idx="${idx}">` +
            `<span class="wb-cmd-item-main">` +
              `<span class="wb-cmd-item-title">${esc(row.title)}</span>` +
              (row.sub ? `<span class="wb-cmd-item-sub">${esc(row.sub)}</span>` : "") +
            `</span>` +
            tag +
          `</button>`
        );
      }
    }
    listEl.innerHTML = parts.join("");

    if (activeIdx >= items.length) activeIdx = 0;
    listEl.querySelectorAll(".wb-cmd-item").forEach(btn => {
      const idx = Number(btn.dataset.cmdIdx);
      btn.addEventListener("mouseenter", () => {
        activeIdx = idx;
        syncActiveClass();
      });
      btn.addEventListener("click", () => executeItem(items[idx]));
    });
  };

  const syncActiveClass = () => {
    listEl.querySelectorAll(".wb-cmd-item").forEach(btn => {
      const active = Number(btn.dataset.cmdIdx) === activeIdx;
      btn.classList.toggle("is-active", active);
      if (active) btn.scrollIntoView({ block: "nearest" });
    });
  };

  const buildDefaultGroups = () => {
    const wl = Array.isArray(STATE.watchlist) && STATE.watchlist.length
      ? STATE.watchlist.slice(0, 8)
      : DEFAULT_QUICK_STOCKS;
    return [
      {
        title: "切换模块",
        rows: TABS.map(t => ({
          kind: "tab",
          tab: t.id,
          title: t.label,
          sub: t.desc,
          tag: STATE.activeTab === t.id ? "当前" : "模块"
        }))
      },
      {
        title: Array.isArray(STATE.watchlist) && STATE.watchlist.length ? "自选观察标的" : "常用标的直达",
        rows: wl.map(it => ({
          kind: "stock",
          code: it.code,
          title: it.code,
          sub: it.name || "",
          tag: "个股"
        }))
      }
    ];
  };

  const refreshResults = () => {
    const raw = input.value.trim();
    const seq = ++searchSeq;
    activeIdx = 0;

    if (!raw) {
      if (searchTimer) clearTimeout(searchTimer);
      renderItems(buildDefaultGroups());
      return;
    }

    const ql = raw.toLowerCase();
    const matchedTabs = TABS.filter(t =>
      t.label.toLowerCase().includes(ql) ||
      t.desc.toLowerCase().includes(ql) ||
      t.kw.toLowerCase().includes(ql) ||
      t.id.includes(ql)
    ).map(t => ({
      kind: "tab",
      tab: t.id,
      title: t.label,
      sub: t.desc,
      tag: STATE.activeTab === t.id ? "当前" : "模块"
    }));

    const localQuick = [];
    if (looksLikeFullCode(raw)) {
      const code = raw.toUpperCase();
      localQuick.push({ kind: "stock", code, title: code, sub: "直接打开个股看板", tag: "直达" });
    } else if (looksLikeSixDigits(raw)) {
      const inferred = inferExchangeCode(raw);
      if (inferred) {
        localQuick.push({ kind: "stock", code: inferred, title: inferred, sub: "按代码推断交易所直达", tag: "直达" });
      }
    }

    renderItems([
      { title: "快速直达", rows: localQuick },
      { title: "匹配模块", rows: matchedTabs },
      { title: "搜索个股…", rows: [] }
    ], "正在检索 A 股标的…");

    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      try {
        const res = await quantFetch("/api/stocks", { q: raw, limit: 10 });
        if (seq !== searchSeq || !isOpen()) return;
        const rows = (res?.items || []).map(it => ({
          kind: "stock",
          code: it.thscode,
          title: it.thscode,
          sub: it.name || it.ticker || "",
          tag: it.exchange || "股票"
        }));
        const hasExact = rows.some(r => r.code === localQuick[0]?.code);
        const groups = [
          { title: "匹配个股", rows: rows.length ? rows : localQuick },
          { title: "匹配模块", rows: matchedTabs }
        ];
        if (!hasExact && rows.length && localQuick.length) {
          groups.unshift({ title: "快速直达", rows: localQuick });
        }
        renderItems(groups, `未找到与 “${raw}” 匹配的股票或模块`);
      } catch {
        if (seq !== searchSeq || !isOpen()) return;
        renderItems([
          { title: "快速直达", rows: localQuick },
          { title: "匹配模块", rows: matchedTabs }
        ], `搜索接口暂不可用，可输入完整代码（如 600519.SH）直达`);
      }
    }, 180);
  };

  const openPalette = () => {
    setPopoverOpen(false);
    overlay.classList.remove("hidden");
    input.value = "";
    activeIdx = 0;
    renderItems(buildDefaultGroups());
    requestAnimationFrame(() => input.focus());
  };

  const closePalette = () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchSeq++;
    overlay.classList.add("hidden");
  };

  if (openBtn) {
    openBtn.addEventListener("click", openPalette);
  }
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closePalette();
  });
  input.addEventListener("input", refreshResults);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length) {
        activeIdx = (activeIdx + 1) % items.length;
        syncActiveClass();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) {
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        syncActiveClass();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[activeIdx]) {
        executeItem(items[activeIdx]);
      } else {
        const raw = input.value.trim();
        if (looksLikeFullCode(raw)) executeItem({ kind: "stock", code: raw.toUpperCase() });
        else if (looksLikeSixDigits(raw)) {
          const inferred = inferExchangeCode(raw);
          if (inferred) executeItem({ kind: "stock", code: inferred });
        }
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (isOpen()) closePalette();
      else openPalette();
      return;
    }
    if (e.key === "Escape") {
      if (isOpen()) closePalette();
      else setPopoverOpen(false);
      return;
    }
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isOpen() && !isTypingTarget(e.target)) {
      e.preventDefault();
      openPalette();
    }
  });

  // Progressive UI enhancements (segmented sliders, unified Option-1 dropdown toolbars, Tab 5 sticky bar, Tab 6 collapse)
  applyGhostSegmentedClasses();
  initAllToolbarDropdowns();
  initSegmentedSliders();
  initCompareOptsPopover();
  initStockStickyBar();
  initScreenerFormToggle();
  initScreenerDetailsToggle();
  initNavScrollAffordance(onSwitchTab);
  initA11yEnhancements();
}

function initNavScrollAffordance() {
  const nav = document.getElementById("primary-tabs");
  if (!nav) return;

  const updateMasks = () => {
    const maxScroll = Math.max(0, nav.scrollWidth - nav.clientWidth);
    nav.classList.toggle("has-overflow-left", nav.scrollLeft > 4);
    nav.classList.toggle("has-overflow-right", maxScroll - nav.scrollLeft > 4);
  };

  nav.addEventListener("scroll", updateMasks, { passive: true });
  window.addEventListener("resize", updateMasks, { passive: true });
  nav.querySelectorAll("button[data-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      requestAnimationFrame(() => {
        btn.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
        setTimeout(updateMasks, 220);
      });
    });
  });

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(updateMasks);
    ro.observe(nav);
  }
  updateMasks();
  setTimeout(updateMasks, 200);
}

function initA11yEnhancements() {
  const syncSortableHeaders = () => {
    document.querySelectorAll("th[data-sort], th.sortable").forEach(th => {
      if (!th.hasAttribute("tabindex")) th.setAttribute("tabindex", "0");
      if (!th.hasAttribute("role")) th.setAttribute("role", "button");
      const cl = th.classList;
      const txt = th.textContent || "";
      if (cl.contains("sort-asc") || cl.contains("sorted-asc") || txt.includes("▲")) {
        th.setAttribute("aria-sort", "ascending");
      } else if (cl.contains("sort-desc") || cl.contains("sorted-desc") || txt.includes("▼")) {
        th.setAttribute("aria-sort", "descending");
      } else {
        th.setAttribute("aria-sort", "none");
      }
    });
    document.querySelectorAll(".hl-donut-item[data-open-stock]").forEach(el => {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
      if (!el.hasAttribute("role")) el.setAttribute("role", "button");
    });
  };

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.matches("th[data-sort], th.sortable, .hl-donut-item[data-open-stock], tr.clickable-row, td.ind-heat-cell")) {
      e.preventDefault();
      t.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }
  });

  let pending = false;
  const scheduleSync = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      syncSortableHeaders();
    });
  };

  const mo = new MutationObserver(scheduleSync);
  mo.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"]
  });
  syncSortableHeaders();
}

const GHOST_SEG_IDS = [
  "seg-macro-window",
  "seg-macro-csi300-mode",
  "seg-macro-ind-view",
  "seg-ind-window",
  "seg-ind-roll",
  "seg-ind-pca-plane",
  "seg-ind-hedge-chart",
  "seg-pf-window",
  "seg-cmp-ind-win",
  "seg-cmp-research-mode",
  "seg-cmp-table-view",
  "seg-k-limit",
  "seg-val-metric",
  "seg-val-window",
  "seg-ea-all-span",
  "seg-ea-trend-span",
  "seg-ea-wc-span",
  "seg-ea-me-span",
  "seg-ea-dupont-span",
  "seg-ea-debt-span",
  "seg-ea-sh-span",
  "seg-ea-growth-span",
  "seg-fin-mode",
  "seg-stmt-type",
  "seg-stmt-cols"
];

function applyGhostSegmentedClasses() {
  for (const id of GHOST_SEG_IDS) {
    document.getElementById(id)?.classList.add("seg-ghost");
  }
}

const TOOLBAR_DROPDOWN_SPECS = [
  // Tab 1: Macro
  { segId: "seg-macro-calc-mode", label: "口径", short: { adaptive: "抗泡沫", raw: "原始等权" } },

  // Tab 2: Industry Correlation primary toolbar (mounted in #ind-tb-menus)
  { segId: "seg-ind-freq", mountId: "ind-tb-menus", label: "频率", short: { daily: "日频", weekly: "周频" } },
  { segId: "seg-ind-weight", mountId: "ind-tb-menus", label: "加权", short: { mcap: "流通市值", equal: "等权" } },
  { segId: "seg-ind-corr-mode", mountId: "ind-tb-menus", label: "口径", short: { raw: "原始收益", residual: "去大盘" } },
  { segId: "seg-ind-sort", mountId: "ind-tb-menus", label: "排序", short: { cluster: "层次聚类", mcap: "市值降序", group: "板块分组", avg_corr: "独立优先" } },
  { segId: "seg-ind-scope", mountId: "ind-tb-menus", label: "范围", short: { all: "全部31", core: "核心12", dividend: "金融能源", cycle: "周期资源", tech_mfg: "科技制造", consumer: "消费医药", custom: "自定义" } },

  // Tab 2: Lower Hedge Optimizer
  { segId: "seg-ind-hedge-select-mode", label: "组合方式", short: { auto: "智能寻优", custom: "自选行业" } },
  { segId: "seg-ind-hedge-strat", label: "策略", short: { min_vol: "最小方差", erc: "风险平价", max_div: "最大分散", pca_ortho: "PCA正交" } },
  { segId: "seg-ind-hedge-k", label: "个数" },
  { segId: "seg-ind-hedge-cap", label: "上限" },
  { segId: "seg-ind-hedge-rebal-mode", label: "调仓", short: { static: "静态定期", dyn_weight: "动态调权", dyn_rotate: "动态轮动" } },
  { segId: "seg-ind-hedge-rebal-freq", label: "频率" },
  { segId: "seg-ind-hedge-lookback", label: "回看" },

  // Tab 3: Watchlist Portfolio
  { segId: "seg-pf-strategy", label: "方案", short: { rel_bias: "相对乖离", inv_vol: "波动率倒数", erc: "风险平价", min_vol: "最小波动", max_div: "最大分散", max_sharpe: "最大夏普", equal: "等权", custom: "自定义" } },
  { segId: "seg-pf-cap", label: "上限" },
  { segId: "seg-pf-floor", label: "下限" },
  { segId: "seg-pf-rebal", label: "再平衡" },
  { segId: "seg-pf-opt-mode", label: "口径", short: { static: "静态样本", dynamic: "动态调仓" } },
  { segId: "seg-pf-lookback", label: "回看" },
  { segId: "seg-pf-vol-est", label: "波动", short: { ewma: "EWMA", simple: "等权滚动" } },
  { segId: "seg-pf-align-start", label: "对齐", short: { lock: "同起点", max: "最早可算" } },
  { segId: "seg-pf-bias-dir", label: "方向", short: { revert: "逆向低吸", momentum: "顺势动量" } },
  { segId: "seg-pf-bias-strength", label: "强度" },

  // Tab 4: Peer Compare (r-mode, scenario, horizon stay inside #cmp-opts-popover as 1-click segs)
  { segId: "seg-cmp-peer-level", label: "层级" },
  { segId: "seg-cmp-peer-sort", label: "排序" },
  { segId: "seg-cmp-ind-mode", label: "口径", short: { adaptive: "抗泡沫", raw: "原始等权" } },
  { segId: "seg-cmp-scatter", label: "视图" },
  { segId: "seg-cmp-div-elasticity", label: "弹性口径" },
  { segId: "seg-cmp-div-risk", label: "风险轴" },
  { segId: "seg-cmp-qual-val", label: "估值轴" },
  { segId: "seg-cmp-qual-grow", label: "增速轴" },
  { segId: "seg-cmp-qual-comp-y", label: "纵轴" },
  { segId: "seg-cmp-qual-comp", label: "横轴" },
  { segId: "seg-cmp-qual-cash", label: "质量轴" },
  { segId: "seg-cmp-cyc-qual-x", label: "横轴" },
  { segId: "seg-cmp-cyc-qual-y", label: "纵轴" },
  { segId: "seg-cmp-cyc-moat", label: "护城河轴" },
  { segId: "seg-cmp-cyc-safety", label: "安全轴" },
  { segId: "seg-cmp-cyc-elast", label: "弹性轴" },
  { segId: "seg-cmp-cyc-elast-y", label: "估值轴" },
  { segId: "seg-cmp-cyc-odds", label: "赔率轴" },
  { segId: "seg-cmp-cyc-inflect", label: "水位轴" },

  // Tab 5: Stock Dashboard
  { segId: "seg-k-adjust", label: "复权" },
  { segId: "seg-k-mode", label: "图型" },
  { segId: "seg-val-align", label: "对齐", short: { pit: "PIT披露日", period_end: "会计期末" } },
  { segId: "seg-dcf-base", label: "基期", short: { fcf_ttm: "TTM FCF", fcf_cycle: "周期FCF", norm_rev: "常态回归", np_ttm: "TTM净利", div_ttm: "DDM分红" } },
  { segId: "seg-dcf-r-mode", label: "折现率", short: { capm: "CAPM", hist_gordon: "5Y股息+g" } },
  { segId: "seg-dcf-cycle-years", label: "周期" },
  { segId: "seg-dcf-cycle-agg", label: "平滑" },
  { segId: "seg-dcf-norm-years", label: "常态窗" },
  { segId: "seg-dcf-norm-fade", label: "回归期" },
  { segId: "seg-ea-chart-mode", label: "指标" },
  { segId: "seg-ea-sh-mode", label: "口径" },
  { segId: "seg-ea-filter", label: "筛选" },

  // Tab 6: Screener
  { segId: "seg-scr-view", label: "视图" }
];

function getSegBtnKey(btn) {
  return btn?.dataset?.val ?? btn?.dataset?.view ?? (btn?.textContent || "").trim();
}

const SELECT_DROPDOWN_SPECS = [
  // Tab 2: Industry Correlation
  {
    selId: "ind-hedge-anchor",
    label: "锚定",
    formatVal: (text, val) => {
      if (!val) return "自动最优";
      return text.replace(/^锚定[：:]\s*/, "").replace(/\s*\([^)]*\)\s*$/, "");
    },
    formatTriggerKey: (val) => (val ? "锚定" : "")
  },
  { selId: "ind-pair-a", label: "A" },
  { selId: "ind-pair-b", label: "B" },

  // Tab 4: Peer Compare Shenwan cascading selectors
  {
    selId: "cmp-ind-l1",
    label: "",
    compact: true,
    formatVal: (text, val) => (!val ? "申万一级" : text)
  },
  {
    selId: "cmp-ind-l2",
    label: "",
    compact: true,
    formatVal: (text, val) => (!val ? (text.startsWith("全部") ? text : "申万二级") : text)
  },
  {
    selId: "cmp-ind-l3",
    label: "",
    compact: true,
    formatVal: (text, val) => (!val ? (text.startsWith("全部") ? text : "申万三级") : text)
  },

  // Tab 5: Stock search exchange filter & statements period selector
  {
    selId: "stk-search-ex",
    label: "",
    menuMinWidth: 112,
    formatVal: (text, val) => (val ? val : "全部")
  },
  { selId: "sel-stmt-limit", label: "", mono: true, menuMinWidth: 108 },

  // Tab 6: Screener sort, limit & strategy filters
  {
    selId: "f-sort-by",
    label: "排序",
    menuMinWidth: 210,
    formatVal: (text) => text.replace(/\s*\([^)]+\)\s*$/, ""),
    formatOpt: (text) => {
      const m = text.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      return m ? { title: m[1].trim(), sub: m[2].trim() } : { title: text, sub: "" };
    }
  },
  { selId: "f-sort-dir", label: "", menuMinWidth: 112 },
  { selId: "f-limit", label: "每页", mono: true, menuMinWidth: 96 },
  { selId: "f-sw-l1", label: "申万", menuMinWidth: 150 },
  { selId: "f-per-ind", label: "均衡", menuMinWidth: 140 },
  { selId: "f-pr-track", label: "轨道", menuMinWidth: 210 },
  { selId: "f-enrich-n", label: "", mono: true, menuMinWidth: 108 },
  { selId: "f-pr-enrich-n", label: "", mono: true, menuMinWidth: 108 }
];

function initAllToolbarDropdowns() {
  const allDropdowns = [];
  const closeAll = (except = null) => {
    for (const dd of allDropdowns) {
      if (dd === except) continue;
      dd.menu.classList.add("hidden");
      dd.trigger.setAttribute("aria-expanded", "false");
    }
  };

  const clampMenuPosition = (menu) => {
    menu.classList.remove("wb-dd-menu-right");
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth - 10) {
      menu.classList.add("wb-dd-menu-right");
      const r2 = menu.getBoundingClientRect();
      if (r2.left < 10) {
        menu.classList.remove("wb-dd-menu-right");
      }
    }
  };

  const openToggle = (ddEntry) => {
    const willOpen = ddEntry.menu.classList.contains("hidden");
    closeAll(ddEntry);
    ddEntry.menu.classList.toggle("hidden", !willOpen);
    ddEntry.trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
    if (willOpen) {
      requestAnimationFrame(() => clampMenuPosition(ddEntry.menu));
    }
  };

  const caretSvg = `<svg class="wb-dd-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg>`;

  for (const cfg of TOOLBAR_DROPDOWN_SPECS) {
    const seg = document.getElementById(cfg.segId);
    if (!seg) continue;

    const mountHost = cfg.mountId ? document.getElementById(cfg.mountId) : null;
    if (!mountHost) {
      // Hide original canonical control in place (stays live for JS event/state compatibility)
      seg.classList.add("wb-seg-source");
      seg.setAttribute("aria-hidden", "true");
      const prev = seg.previousElementSibling;
      if (prev && (prev.classList.contains("ind-ctrl-label") || prev.classList.contains("ctrl-label"))) {
        prev.classList.add("wb-dd-ext-lbl");
      }
    }

    const wrap = document.createElement("div");
    wrap.className = "wb-dd";
    wrap.dataset.ddFor = cfg.segId;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "wb-dd-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = `<span class="wb-dd-key">${esc(cfg.label)}</span><span class="wb-dd-val">--</span>${caretSvg}`;

    const menu = document.createElement("div");
    menu.className = "wb-dd-menu hidden";
    menu.setAttribute("role", "menu");

    const valEl = trigger.querySelector(".wb-dd-val");
    const optMap = new Map();
    let builtSig = "";

    const rebuildMenu = () => {
      const buttons = Array.from(seg.querySelectorAll(":scope > button"));
      const sig = buttons.map(b => `${getSegBtnKey(b)}:${(b.textContent || "").trim()}:${b.disabled ? 1 : 0}`).join("|");
      if (sig === builtSig) return;
      builtSig = sig;
      menu.innerHTML = "";
      optMap.clear();

      for (const btn of buttons) {
        const key = getSegBtnKey(btn);
        const fullText = (btn.textContent || "").trim();
        const shortText = cfg.short?.[key] || fullText;
        const desc = btn.getAttribute("title") || "";

        const opt = document.createElement("button");
        opt.type = "button";
        opt.className = "wb-dd-opt";
        opt.disabled = Boolean(btn.disabled);
        opt.setAttribute("role", "menuitemradio");
        opt.innerHTML =
          `<span class="wb-dd-opt-title">${esc(fullText)}</span>` +
          (desc ? `<span class="wb-dd-opt-sub">${esc(desc)}</span>` : "");
        opt.addEventListener("click", (e) => {
          e.stopPropagation();
          if (btn.disabled) return;
          closeAll();
          btn.click();
          syncState();
        });
        menu.appendChild(opt);
        optMap.set(key, { opt, shortText, fullText, btn });
      }
      trigger.disabled = buttons.length > 0 && buttons.every(b => b.disabled);
    };

    const syncState = () => {
      rebuildMenu();
      const buttons = Array.from(seg.querySelectorAll(":scope > button"));
      const active = seg.querySelector(":scope > button.active") || buttons[0];
      const activeKey = active ? getSegBtnKey(active) : "";
      const info = optMap.get(activeKey);
      if (valEl && info) {
        valEl.textContent = info.shortText;
        trigger.title = `${cfg.label}：${info.fullText}`;
      }
      for (const [k, rec] of optMap.entries()) {
        const sel = k === activeKey;
        rec.opt.classList.toggle("is-selected", sel);
        rec.opt.setAttribute("aria-checked", sel ? "true" : "false");
        rec.opt.disabled = Boolean(rec.btn.disabled);
      }
    };

    const ddEntry = { wrap, trigger, menu };
    allDropdowns.push(ddEntry);

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      openToggle(ddEntry);
    });

    wrap.appendChild(trigger);
    wrap.appendChild(menu);

    if (mountHost) {
      mountHost.appendChild(wrap);
    } else {
      seg.after(wrap);
    }

    const mo = new MutationObserver(syncState);
    mo.observe(seg, {
      attributes: true,
      attributeFilter: ["class", "disabled"],
      childList: true,
      subtree: true
    });
    syncState();
  }

  // Export dropdown proxy on Tab 2
  const exportWrap = document.getElementById("ind-export-dd");
  if (exportWrap) {
    const trigger = exportWrap.querySelector("#btn-ind-export-dd");
    const menu = exportWrap.querySelector(".wb-dd-menu");
    if (trigger && menu) {
      const ddEntry = { wrap: exportWrap, trigger, menu };
      allDropdowns.push(ddEntry);
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        openToggle(ddEntry);
      });
      menu.querySelectorAll("[data-proxy-click]").forEach(item => {
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          closeAll();
          document.getElementById(item.dataset.proxyClick)?.click();
        });
      });
    }
  }

  // Upgrade toolbar native <select> elements to .wb-dd pills (eliminates double arrows & vertical offset in Chromium/WebView)
  const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  for (const cfg of SELECT_DROPDOWN_SPECS) {
    const sel = document.getElementById(cfg.selId);
    if (!sel || sel.tagName !== "SELECT") continue;

    sel.classList.add("wb-seg-source");
    sel.setAttribute("aria-hidden", "true");
    sel.tabIndex = -1;
    const prev = sel.previousElementSibling;
    if (prev && (prev.classList.contains("ind-ctrl-label") || prev.classList.contains("ctrl-label"))) {
      prev.classList.add("wb-dd-ext-lbl");
    }

    const wrap = document.createElement("div");
    wrap.className = `wb-dd wb-dd-select${cfg.compact ? " is-compact-sel" : ""}`;
    wrap.dataset.ddFor = cfg.selId;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = `wb-dd-trigger${cfg.mono ? " is-mono" : ""}`;
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML =
      `<span class="wb-dd-key"></span>` +
      `<span class="wb-dd-val">--</span>` +
      caretSvg;

    const menu = document.createElement("div");
    menu.className = "wb-dd-menu hidden";
    menu.setAttribute("role", "listbox");
    if (cfg.menuMinWidth) menu.style.minWidth = `${cfg.menuMinWidth}px`;

    const keyEl = trigger.querySelector(".wb-dd-key");
    const valEl = trigger.querySelector(".wb-dd-val");
    let builtSig = "";
    const optRecords = [];

    const readVal = () => (nativeValueDesc?.get ? nativeValueDesc.get.call(sel) : sel.value);
    const writeVal = (v) => {
      if (nativeValueDesc?.set) nativeValueDesc.set.call(sel, v);
      else sel.value = v;
    };

    const rebuildMenu = () => {
      const options = Array.from(sel.options || []);
      const sig = options.map(o => `${o.value}\u0001${o.textContent}\u0001${o.disabled ? 1 : 0}`).join("\u0002");
      if (sig === builtSig) return;
      builtSig = sig;
      menu.innerHTML = "";
      optRecords.length = 0;

      for (const o of options) {
        const rawText = (o.textContent || "").trim();
        const parsed = cfg.formatOpt ? cfg.formatOpt(rawText, o.value) : { title: rawText, sub: "" };
        const optBtn = document.createElement("button");
        optBtn.type = "button";
        optBtn.className = "wb-dd-opt";
        optBtn.disabled = Boolean(o.disabled);
        optBtn.setAttribute("role", "option");
        optBtn.innerHTML =
          `<span class="wb-dd-opt-title">${esc(parsed.title)}</span>` +
          (parsed.sub ? `<span class="wb-dd-opt-sub">${esc(parsed.sub)}</span>` : "");
        optBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (o.disabled || sel.disabled) return;
          closeAll();
          const changed = readVal() !== o.value;
          writeVal(o.value);
          syncState();
          if (changed) {
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
        menu.appendChild(optBtn);
        optRecords.push({ val: o.value, rawText, btn: optBtn, opt: o });
      }
    };

    const syncState = () => {
      rebuildMenu();
      const curVal = readVal();
      const matched = optRecords.find(r => r.val === curVal) || optRecords[0];
      const lbl = cfg.formatTriggerKey ? cfg.formatTriggerKey(curVal) : (cfg.label || "");
      if (keyEl) {
        keyEl.textContent = lbl;
        keyEl.classList.toggle("hidden", !lbl);
      }
      if (valEl) {
        const disp = matched
          ? (cfg.formatVal ? cfg.formatVal(matched.rawText, matched.val) : matched.rawText)
          : "--";
        valEl.textContent = disp;
      }
      const titleBase = sel.getAttribute("title") || sel.getAttribute("aria-label") || cfg.label || "";
      trigger.title = matched ? (titleBase ? `${titleBase}：${matched.rawText}` : matched.rawText) : titleBase;
      trigger.disabled = Boolean(sel.disabled) || optRecords.length === 0;
      for (const r of optRecords) {
        const active = matched && r.val === matched.val;
        r.btn.classList.toggle("is-selected", active);
        r.btn.setAttribute("aria-selected", active ? "true" : "false");
        r.btn.disabled = Boolean(r.opt.disabled);
      }
    };

    // Intercept programmatic sel.value = ... writes so trigger label never drifts
    if (nativeValueDesc?.get && nativeValueDesc?.set) {
      Object.defineProperty(sel, "value", {
        configurable: true,
        enumerable: true,
        get() {
          return nativeValueDesc.get.call(this);
        },
        set(v) {
          nativeValueDesc.set.call(this, v);
          syncState();
        }
      });
    }

    const ddEntry = { wrap, trigger, menu };
    allDropdowns.push(ddEntry);

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      if (trigger.disabled) return;
      openToggle(ddEntry);
      requestAnimationFrame(() => {
        const selOpt = menu.querySelector(".wb-dd-opt.is-selected");
        if (selOpt) selOpt.scrollIntoView({ block: "nearest" });
      });
    });

    sel.addEventListener("change", syncState);
    const mo = new MutationObserver(syncState);
    mo.observe(sel, {
      attributes: true,
      attributeFilter: ["disabled", "selected", "title", "class"],
      childList: true,
      subtree: true
    });

    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    sel.after(wrap);
    syncState();
  }

  document.addEventListener("click", () => closeAll());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAll();
  });
}

function initSegmentedSliders() {
  const segList = Array.from(document.querySelectorAll(".seg:not(.wb-seg-source)"));
  if (!segList.length) return;

  const ensureThumb = (seg) => {
    let thumb = seg.querySelector(":scope > .seg-thumb");
    if (!thumb) {
      thumb = document.createElement("span");
      thumb.className = "seg-thumb";
      thumb.setAttribute("aria-hidden", "true");
      seg.insertBefore(thumb, seg.firstChild);
    }
    return thumb;
  };

  const syncSeg = (seg, instant = false) => {
    if (!seg || !seg.isConnected) return;
    if (seg.offsetParent === null) {
      seg.classList.remove("has-thumb");
      return;
    }
    const buttons = Array.from(seg.querySelectorAll(":scope > button"));
    const active = seg.querySelector(":scope > button.active");
    if (!active || !buttons.length) {
      seg.classList.remove("has-thumb");
      const thumb = seg.querySelector(":scope > .seg-thumb");
      if (thumb) thumb.classList.remove("is-visible");
      return;
    }

    // Check if wrapped onto multiple lines; fall back to CSS pill if wrapped
    const firstTop = buttons[0].offsetTop;
    const isWrapped = buttons.some(btn => Math.abs(btn.offsetTop - firstTop) > 4);
    const thumb = ensureThumb(seg);
    if (isWrapped) {
      seg.classList.remove("has-thumb");
      thumb.classList.remove("is-visible");
      return;
    }

    const x = active.offsetLeft;
    const y = active.offsetTop;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    if (w <= 0 || h <= 0) {
      seg.classList.remove("has-thumb");
      thumb.classList.remove("is-visible");
      return;
    }

    const wasVisible = thumb.classList.contains("is-visible");
    if (instant || !wasVisible) {
      thumb.classList.add("is-instant");
    }
    thumb.style.width = `${w}px`;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    thumb.classList.add("is-visible");
    seg.classList.add("has-thumb");

    if (instant || !wasVisible) {
      // Force layout flush before re-enabling smooth slide transition
      void thumb.offsetWidth;
      thumb.classList.remove("is-instant");
    }
  };

  let rafPending = false;
  const syncAll = (instant = false) => {
    if (rafPending && !instant) return;
    rafPending = !instant;
    const run = () => {
      rafPending = false;
      for (const seg of segList) syncSeg(seg, instant);
    };
    if (instant) run();
    else requestAnimationFrame(run);
  };

  // Watch active class changes triggered by any JS module
  const mo = new MutationObserver((records) => {
    const touched = new Set();
    let resyncHidden = false;
    for (const r of records) {
      if (r.type !== "attributes" || !(r.target instanceof Element)) continue;
      if (r.target.tagName === "BUTTON") {
        const seg = r.target.closest(".seg");
        if (seg) touched.add(seg);
      } else if (r.target.id?.startsWith("pane-") || r.target.id?.startsWith("scr-strat-") || r.target.id === "scr-form") {
        resyncHidden = true;
      }
    }
    if (resyncHidden) {
      requestAnimationFrame(() => syncAll(true));
    } else if (touched.size) {
      requestAnimationFrame(() => {
        for (const seg of touched) syncSeg(seg, false);
      });
    }
  });

  for (const seg of segList) {
    ensureThumb(seg);
    mo.observe(seg, { attributes: true, attributeFilter: ["class"], subtree: true });
    seg.addEventListener("click", (e) => {
      if (e.target.closest("button")) {
        requestAnimationFrame(() => syncSeg(seg, false));
      }
    });
  }

  // Also resync when tab panes or collapsible sections become visible
  document.querySelectorAll("section[id^='pane-'], #scr-strat-slow, #scr-strat-pr, #scr-form").forEach(el => {
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
  });

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => syncAll(true));
    for (const seg of segList) ro.observe(seg);
  }
  window.addEventListener("resize", () => syncAll(true), { passive: true });
  document.querySelectorAll("#primary-tabs button").forEach(btn => {
    btn.addEventListener("click", () => requestAnimationFrame(() => syncAll(true)));
  });

  // Initial sync after layout & fonts settle
  syncAll(true);
  setTimeout(() => syncAll(true), 200);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => syncAll(true)).catch(() => {});
  }
}

function initCompareOptsPopover() {
  const btn = document.getElementById("btn-cmp-opts-pop");
  const pop = document.getElementById("cmp-opts-popover");
  const dot = document.getElementById("cmp-opts-dot");
  if (!btn || !pop) return;

  const syncDot = () => {
    if (!dot) return;
    const r = STATE.compare.rMode || "capm";
    const sc = STATE.compare.scenario || "neutral";
    const hz = STATE.compare.horizon || "ttm";
    const dirty = r !== "capm" || sc !== "neutral" || hz !== "ttm" || Boolean(STATE.compare.netCashAdj) || Boolean(STATE.compare.rimAllowBelowBook);
    dot.classList.toggle("hidden", !dirty);
  };

  const setOpen = (open) => {
    pop.classList.toggle("hidden", !open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      // Resync sliding thumbs inside the newly visible popover
      window.dispatchEvent(new Event("resize"));
    }
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(pop.classList.contains("hidden"));
  });
  pop.addEventListener("click", (e) => {
    e.stopPropagation();
    setTimeout(syncDot, 20);
  });
  document.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false);
  });
  syncDot();
}

function initStockStickyBar() {
  const bar = document.getElementById("stk-sticky-bar");
  const pane = document.getElementById("pane-stock");
  if (!bar || !pane) return;

  const miniTitle = document.getElementById("stk-mini-title");
  const miniPrice = document.getElementById("stk-mini-price");
  const miniChg = document.getElementById("stk-mini-chg");
  const srcTitle = document.getElementById("stk-current-title");
  const srcPrice = document.getElementById("stk-kpi1-val");
  const srcChg = document.getElementById("stk-kpi1-pill");

  const syncSummary = () => {
    if (miniTitle && srcTitle) miniTitle.textContent = srcTitle.textContent || "--";
    if (miniPrice && srcPrice) miniPrice.textContent = srcPrice.textContent || "--";
    if (miniChg && srcChg) {
      miniChg.textContent = srcChg.textContent || "--";
      miniChg.className = srcChg.className || "status-pill pill-fail";
    }
  };
  syncSummary();

  const mo = new MutationObserver(syncSummary);
  [srcTitle, srcPrice, srcChg].forEach(el => {
    if (el) mo.observe(el, { childList: true, characterData: true, attributes: true, attributeFilter: ["class"], subtree: true });
  });

  const anchorBtns = Array.from(bar.querySelectorAll(".stk-anchor-btn[data-stk-target]"));
  const setActiveAnchor = (targetId) => {
    for (const btn of anchorBtns) {
      btn.classList.toggle("is-active", btn.dataset.stkTarget === targetId);
    }
  };

  anchorBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.stkTarget;
      const el = id ? document.getElementById(id) : null;
      if (!el) return;
      if (id === "stk-sec-stmts") {
        const det = document.getElementById("stmt-details");
        if (det && !det.open) det.open = true;
      }
      setActiveAnchor(id);
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // Scroll spy for standalone viewport scrolling
  const sections = anchorBtns
    .map(b => document.getElementById(b.dataset.stkTarget))
    .filter(Boolean);
  if (typeof IntersectionObserver !== "undefined" && sections.length) {
    const io = new IntersectionObserver((entries) => {
      const visible = entries
        .filter(e => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]?.target?.id) {
        setActiveAnchor(visible[0].target.id);
      }
    }, { rootMargin: "-115px 0px -60% 0px", threshold: [0, 0.1] });
    sections.forEach(s => io.observe(s));
  }

  // Stuck shadow feedback in standalone mode
  window.addEventListener("scroll", () => {
    if (pane.classList.contains("hidden")) return;
    const rect = bar.getBoundingClientRect();
    bar.classList.toggle("is-stuck", rect.top <= 54 && window.scrollY > 120);
  }, { passive: true });
}

function initScreenerFormToggle() {
  const btn = document.getElementById("btn-scr-toggle-form");
  const lbl = document.getElementById("scr-toggle-lbl");
  const badge = document.getElementById("scr-active-count");
  const form = document.getElementById("scr-form");
  const actions = document.querySelector("#pane-screener .filter-actions");
  if (!btn || !form) return;

  const updateActiveCount = () => {
    if (!badge) return;
    let count = 0;
    form.querySelectorAll("input[type='number'], input[type='text']").forEach(inp => {
      if (inp.value !== "" && inp.value !== null && inp.value !== undefined) count++;
    });
    form.querySelectorAll("input[type='checkbox']").forEach(chk => {
      if (chk.checked) count++;
    });
    form.querySelectorAll("select").forEach(sel => {
      if (sel.id === "f-enrich-n" || sel.id === "f-pr-enrich-n" || sel.id === "f-per-ind") {
        if (sel.id === "f-per-ind" && sel.value !== "0") count++;
        return;
      }
      if (sel.value && sel.value !== "all") count++;
    });
    badge.textContent = String(count);
    badge.classList.toggle("hidden", count === 0);
  };

  const applyCollapsed = (collapsed) => {
    form.classList.toggle("is-collapsed", collapsed);
    if (actions) actions.classList.toggle("is-compact", collapsed);
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    if (lbl) lbl.textContent = collapsed ? "展开条件" : "收起条件";
  };

  btn.addEventListener("click", () => {
    const next = !form.classList.contains("is-collapsed");
    applyCollapsed(next);
    updateActiveCount();
  });

  form.addEventListener("input", updateActiveCount);
  form.addEventListener("change", updateActiveCount);
  document.querySelectorAll("#pane-screener .scr-preset, #btn-scr-reset").forEach(el => {
    el.addEventListener("click", () => setTimeout(updateActiveCount, 30));
  });
  updateActiveCount();
}

function initScreenerDetailsToggle() {
  const btn = document.getElementById("btn-scr-tbl-details");
  const wrap = document.querySelector("#pane-screener .table-wrap.tall");
  if (!btn || !wrap) return;
  const sync = () => {
    const showAll = wrap.classList.contains("show-all-cols");
    btn.classList.toggle("is-active", showAll);
    btn.setAttribute("aria-pressed", showAll ? "true" : "false");
    btn.textContent = showAll ? "精简列" : "全部列";
  };
  btn.addEventListener("click", () => {
    wrap.classList.toggle("show-all-cols");
    sync();
  });
  sync();
}

const THEME_STORAGE_KEY = "quant-wb-theme";

function resolveTheme(pref) {
  if (pref === "light" || pref === "dark") return pref;
  const sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  return sysDark ? "dark" : "light";
}

function initThemeToggle() {
  const wrap = document.getElementById("wb-theme-toggle");
  const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  const getPref = () => {
    try {
      const v = localStorage.getItem(THEME_STORAGE_KEY);
      return (v === "light" || v === "dark" || v === "system") ? v : "system";
    } catch {
      return "system";
    }
  };

  const applyTheme = (pref, emit = false) => {
    const prevResolved = document.documentElement.getAttribute("data-theme") || "light";
    const resolved = resolveTheme(pref);
    document.documentElement.setAttribute("data-theme-pref", pref);
    document.documentElement.setAttribute("data-theme", resolved);
    document.documentElement.style.colorScheme = resolved;
    if (window.self !== window.top) {
      try { window.parent.postMessage({ type: "wb-theme", theme: resolved, pref }, window.location.origin); } catch {}
    }
    if (wrap) {
      wrap.querySelectorAll("button[data-theme-val]").forEach(btn => {
        const active = btn.dataset.themeVal === pref;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    if (emit && prevResolved !== resolved) {
      window.dispatchEvent(new CustomEvent("wb-theme-change", { detail: { pref, theme: resolved } }));
    }
  };

  if (wrap) {
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-theme-val]");
      if (!btn) return;
      const pref = btn.dataset.themeVal;
      if (pref !== "system" && pref !== "light" && pref !== "dark") return;
      try { localStorage.setItem(THEME_STORAGE_KEY, pref); } catch {}
      applyTheme(pref, true);
    });
  }

  if (media) {
    const onSysChange = () => {
      if (getPref() === "system") applyTheme("system", true);
    };
    if (typeof media.addEventListener === "function") media.addEventListener("change", onSysChange);
    else if (typeof media.addListener === "function") media.addListener(onSysChange);
  }

  applyTheme(getPref(), false);
}
