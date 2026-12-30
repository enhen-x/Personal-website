import { esc, fmtMoneyShort, clamp, downloadCsv } from "./utils.js";
import { quantFetch } from "./api.js";

const WEIGHTS_STORAGE_KEY = "quant-wb-champ-weights-v2";

// Thin client-side state: all filtering, archetype classification, percentile ranking,
// risk penalties, and Top 1-5 selection are computed on the backend via /api/industries/champions.
const CHAMP_STATE = {
  loaded: false,
  loading: false,
  error: "",
  meta: null,
  industries: [],
  typeDefs: [],
  typeDefMap: {},
  defaultModels: null,
  models: null,
  customWeights: null, // null when using backend defaults; compact { typeKey: { factorKey: weight } } when customized
  topN: 3,
  typeFilter: "all",
  indFilter: "",
  view: "cards", // "cards" | "table"
  indSort: "score_desc", // "score_desc" | "name" | "count_desc"
  tblSortKey: "score",
  tblSortDir: "desc",
  exSt: true,
  exShell30: true,
  exBj: true,
  minTurnoverYi: 0.3,
  weightsOpen: false,
  activeWeightTab: "dividend",
  searchQ: "",
  reqSeq: 0,
  weightDebounce: null,
  subSelections: {}, // { [l1]: { l2: "", l3: "" } }
  subOverrides: {},  // { [l1]: filtered industry object from backend }
  subLoading: {}     // { [l1]: bool }
};

let handlers = {
  onOpenStock: null,
  onCompareCodes: null
};

export function setIndustryChampionsHandlers(h = {}) {
  handlers = { ...handlers, ...h };
}

function loadSavedWeights() {
  try {
    const raw = localStorage.getItem(WEIGHTS_STORAGE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object" && Object.keys(obj).length) {
      CHAMP_STATE.customWeights = obj;
    }
  } catch {
    // ignore storage errors
  }
}

function saveCustomWeights(obj) {
  try {
    if (!obj) {
      localStorage.removeItem(WEIGHTS_STORAGE_KEY);
    } else {
      localStorage.setItem(WEIGHTS_STORAGE_KEY, JSON.stringify(obj));
    }
  } catch {
    // ignore quota errors
  }
}

loadSavedWeights();

function cloneModels(src) {
  const out = {};
  for (const [k, arr] of Object.entries(src || {})) {
    out[k] = (arr || []).map(f => ({ ...f }));
  }
  return out;
}

function fmtFactorVal(val, fmt) {
  if (val == null || !Number.isFinite(Number(val))) return "--";
  const v = Number(val);
  if (fmt === "pct1") return `${v.toFixed(1)}%`;
  if (fmt === "pct0") return `${v.toFixed(0)}%`;
  if (fmt === "pp1") return `${v > 0 ? "+" : ""}${v.toFixed(1)}pp`;
  if (fmt === "x2") return `${v.toFixed(2)}x`;
  if (fmt === "yrs") return `${Math.round(v)}年`;
  if (fmt === "num2") return v.toFixed(2);
  if (fmt === "num1") return v.toFixed(1);
  if (fmt === "num0") return v.toFixed(0);
  return String(v);
}

function scoreColor(s) {
  if (s >= 72) return "var(--emerald)";
  if (s >= 56) return "var(--indigo)";
  if (s >= 42) return "var(--ochre)";
  return "var(--ink-muted)";
}

function buildBreakdownTooltip(rec) {
  const tMeta = CHAMP_STATE.typeDefMap[rec.type];
  const lines = [
    `【${rec.name} ${rec.code}】${tMeta?.label || rec.type} · 综合分 ${Number(rec.score).toFixed(1)}（原始分 ${Number(rec.raw_score).toFixed(1)}${rec.penalty > 0 ? ` · 扣分 -${rec.penalty}` : ""} · 权重覆盖 ${rec.coverage_pct}%）`,
    `分型依据：${rec.cls_reason || "--"}`,
    `── 指标分位贡献（全市场统一分位）──`
  ];
  for (const b of rec.breakdown || []) {
    if (!b.weight || b.weight <= 0) continue;
    const arrow = b.dir > 0 ? "↑" : "↓";
    lines.push(`${arrow} ${b.label}(${b.weight}%): ${fmtFactorVal(b.raw_val, b.fmt)} → ${b.pct != null ? b.pct + "分" : "缺失(重归一)"}`);
  }
  if (Array.isArray(rec.risk_flags) && rec.risk_flags.length) {
    lines.push(`── 排雷扣分 ──`);
    for (const f of rec.risk_flags) lines.push(`${f.lbl} ${f.pts}分（${f.tip}）`);
  }
  return lines.join("\n");
}

function getEffectiveGroup(g) {
  return CHAMP_STATE.subOverrides[g.l1] || g;
}

function getFilteredGroups() {
  const indF = CHAMP_STATE.indFilter;
  const q = CHAMP_STATE.searchQ.trim().toLowerCase();
  const list = [];

  for (const rawG of CHAMP_STATE.industries || []) {
    const g = getEffectiveGroup(rawG);
    if (indF && g.l1 !== indF) continue;
    const sel = CHAMP_STATE.subSelections[g.l1];
    const hasSubSel = Boolean(sel?.l2 || sel?.l3);
    if (CHAMP_STATE.typeFilter !== "all" && !hasSubSel && !(g.picks || []).length) continue;
    if (q) {
      const hitInd = String(g.l1 || "").toLowerCase().includes(q)
        || String(g.selected_l2 || "").toLowerCase().includes(q)
        || String(g.selected_l3 || "").toLowerCase().includes(q);
      const hitPick = (g.picks || []).some(p =>
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.code || "").toLowerCase().includes(q) ||
        String(p.l2 || "").toLowerCase().includes(q)
      );
      if (!hitInd && !hitPick) continue;
    }
    list.push(g);
  }

  if (CHAMP_STATE.indSort === "name") {
    list.sort((a, b) => a.l1.localeCompare(b.l1, "zh-CN"));
  } else if (CHAMP_STATE.indSort === "count_desc") {
    list.sort((a, b) => (b.pool_count - a.pool_count) || (b.avg_top_score - a.avg_top_score));
  } else {
    list.sort((a, b) => (b.avg_top_score - a.avg_top_score) || (b.pool_count - a.pool_count));
  }
  return list;
}

function renderSummaryAndFilters(groups) {
  const summaryEl = document.getElementById("cmp-champ-summary");
  const distEl = document.getElementById("cmp-champ-type-pills");
  const indSel = document.getElementById("cmp-champ-ind-filter");
  const meta = CHAMP_STATE.meta;

  if (summaryEl) {
    if (CHAMP_STATE.loading && !CHAMP_STATE.loaded) {
      summaryEl.textContent = "正在从后端拉取全行业分型精选…";
    } else if (CHAMP_STATE.error) {
      summaryEl.textContent = `加载失败：${CHAMP_STATE.error}`;
    } else if (meta) {
      const totalPicks = groups.reduce((s, g) => s + (g.picks || []).length, 0);
      const srcTag = meta.source === "backend_precomputed" ? "后端预计算" : "后端实时重算";
      const msTxt = meta.compute_ms != null ? ` · ${meta.compute_ms}ms` : "";
      summaryEl.textContent = `${srcTag}${msTxt} · 扫描 ${Number(meta.total_scanned || 0).toLocaleString("en-US")} → 合格 ${Number(meta.total_eligible || 0).toLocaleString("en-US")} 只 · 展示 ${groups.length}/${meta.industry_count || 0} 行业 · 精选 ${totalPicks} 只`;
    }
  }

  if (distEl) {
    const counts = meta?.type_counts || {};
    const totalElig = meta?.total_eligible || 0;
    const allBtn = `<button type="button" class="cmp-champ-tpill${CHAMP_STATE.typeFilter === "all" ? " active" : ""}" data-champ-type="all">全部类型 <span class="mono">${totalElig}</span></button>`;
    const pills = (CHAMP_STATE.typeDefs || []).map(t => {
      const cnt = counts[t.key] || 0;
      const act = CHAMP_STATE.typeFilter === t.key ? " active" : "";
      return `<button type="button" class="cmp-champ-tpill ${t.badge_cls}${act}" data-champ-type="${esc(t.key)}" title="${esc(t.criteria || "")}"><i class="cmp-champ-tdot" style="background:${t.color};"></i>${esc(t.label)} <span class="mono">${cnt}</span></button>`;
    }).join("");
    distEl.innerHTML = allBtn + pills;
    distEl.querySelectorAll("[data-champ-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        CHAMP_STATE.typeFilter = btn.dataset.champType || "all";
        loadIndustryChampions(false);
      });
    });
  }

  if (indSel && (CHAMP_STATE.industries || []).length) {
    const cur = CHAMP_STATE.indFilter;
    const inds = Array.from(new Set(CHAMP_STATE.industries.map(x => x.l1))).sort((a, b) => a.localeCompare(b, "zh-CN"));
    if (inds.length > Number(indSel.dataset.count || 0)) {
      indSel.innerHTML = `<option value="">全部行业 (${inds.length})</option>` + inds.map(n => `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
      indSel.dataset.count = String(inds.length);
    } else {
      indSel.value = cur;
    }
  }
}

function renderWeightEditor() {
  const panel = document.getElementById("cmp-champ-weights-panel");
  if (!panel) return;
  panel.classList.toggle("hidden", !CHAMP_STATE.weightsOpen);
  if (!CHAMP_STATE.weightsOpen) return;
  if (!CHAMP_STATE.models || !(CHAMP_STATE.typeDefs || []).length) {
    panel.innerHTML = `<div class="cmp-champ-empty">加载默认权重模型中…</div>`;
    return;
  }

  const tKey = CHAMP_STATE.activeWeightTab;
  const factors = CHAMP_STATE.models[tKey] || [];
  const tMeta = CHAMP_STATE.typeDefMap[tKey];
  const sumW = factors.reduce((s, f) => s + Math.max(0, Number(f.weight) || 0), 0);

  const tabsHtml = CHAMP_STATE.typeDefs.map(t =>
    `<button type="button" class="${t.key === tKey ? "active" : ""}" data-champ-wtab="${esc(t.key)}">${esc(t.label)}</button>`
  ).join("");

  const rowsHtml = factors.map(f => {
    const dirTxt = f.dir > 0 ? "↑ 高优" : "↓ 低优";
    const pctShare = sumW > 0 ? Math.round((Number(f.weight) / sumW) * 100) : 0;
    return `
      <div class="cmp-champ-wrow" title="${esc(f.tip || "")}">
        <span class="cmp-champ-wlbl">${esc(f.label)} <small class="cmp-champ-wdir${f.dir > 0 ? " is-up" : " is-dn"}">${dirTxt}</small></span>
        <input type="range" min="0" max="50" step="1" value="${f.weight}" data-champ-wkey="${esc(f.key)}" />
        <input type="number" class="input cmp-champ-wnum mono" min="0" max="100" step="1" value="${f.weight}" data-champ-wkey="${esc(f.key)}" />
        <span class="cmp-champ-wpct mono">${pctShare}%</span>
      </div>`;
  }).join("");

  panel.innerHTML = `
    <div class="cmp-champ-whead">
      <div class="seg" id="seg-champ-wtab">${tabsHtml}</div>
      <div class="inline-group">
        <span class="cmp-champ-wsum mono">权重合计 <strong>${sumW}</strong>（提交后端归一化重算）</span>
        <button type="button" class="btn btn-sm" id="btn-champ-wreset">恢复默认权重</button>
      </div>
    </div>
    <div class="cmp-champ-wcrit"><strong>${esc(tMeta?.label || "")}分类条件：</strong>${esc(tMeta?.criteria || "")}</div>
    <div class="cmp-champ-wgrid">${rowsHtml}</div>
  `;

  panel.querySelectorAll("[data-champ-wtab]").forEach(btn => {
    btn.addEventListener("click", () => {
      CHAMP_STATE.activeWeightTab = btn.dataset.champWtab;
      renderWeightEditor();
    });
  });
  panel.querySelectorAll("[data-champ-wkey]").forEach(inp => {
    inp.addEventListener("input", () => {
      const k = inp.dataset.champWkey;
      const v = clamp(Math.round(Number(inp.value) || 0), 0, 100);
      const item = (CHAMP_STATE.models[tKey] || []).find(x => x.key === k);
      if (!item) return;
      item.weight = v;
      panel.querySelectorAll(`[data-champ-wkey="${k}"]`).forEach(el => {
        if (el !== inp) el.value = String(v);
      });
      const newSum = (CHAMP_STATE.models[tKey] || []).reduce((s, f) => s + Number(f.weight || 0), 0);
      const sumEl = panel.querySelector(".cmp-champ-wsum strong");
      if (sumEl) sumEl.textContent = String(newSum);
      panel.querySelectorAll(".cmp-champ-wrow").forEach((rowEl, i) => {
        const f = CHAMP_STATE.models[tKey][i];
        const sp = rowEl.querySelector(".cmp-champ-wpct");
        if (sp && f) sp.textContent = `${newSum > 0 ? Math.round((Number(f.weight || 0) / newSum) * 100) : 0}%`;
      });

      const compact = {};
      for (const [tk, arr] of Object.entries(CHAMP_STATE.models)) {
        compact[tk] = {};
        for (const f of arr) compact[tk][f.key] = Number(f.weight || 0);
      }
      CHAMP_STATE.customWeights = compact;
      saveCustomWeights(compact);
      if (CHAMP_STATE.weightDebounce) clearTimeout(CHAMP_STATE.weightDebounce);
      CHAMP_STATE.weightDebounce = setTimeout(() => loadIndustryChampions(false), 260);
    });
  });
  document.getElementById("btn-champ-wreset")?.addEventListener("click", () => {
    CHAMP_STATE.customWeights = null;
    if (CHAMP_STATE.defaultModels) CHAMP_STATE.models = cloneModels(CHAMP_STATE.defaultModels);
    saveCustomWeights(null);
    loadIndustryChampions(false);
  });
}

function buildSingleCardHtml(g) {
  const base = (CHAMP_STATE.industries || []).find(x => x.l1 === g.l1) || g;
  const subTree = Array.isArray(g.sub_tree) && g.sub_tree.length ? g.sub_tree : (Array.isArray(base.sub_tree) ? base.sub_tree : []);
  const sel = CHAMP_STATE.subSelections[g.l1] || { l2: "", l3: "" };
  const isLoading = Boolean(CHAMP_STATE.subLoading[g.l1]);

  const l2Node = sel.l2 ? subTree.find(n => n.l2 === sel.l2 || n.l2_code === sel.l2) : null;
  const l3Nodes = l2Node && Array.isArray(l2Node.l3s) ? l2Node.l3s : [];

  const l2OptsHtml = `<option value="">全部二级${subTree.length ? ` (${subTree.length})` : ""}</option>` + subTree.map(n =>
    `<option value="${esc(n.l2)}"${n.l2 === sel.l2 ? " selected" : ""}>${esc(n.l2)} (${n.count})</option>`
  ).join("");
  const l3OptsHtml = `<option value="">${sel.l2 ? `全部三级${l3Nodes.length ? ` (${l3Nodes.length})` : ""}` : "全部三级"}</option>` + l3Nodes.map(k =>
    `<option value="${esc(k.l3)}"${k.l3 === sel.l3 ? " selected" : ""}>${esc(k.l3)} (${k.count})</option>`
  ).join("");

  const mixHtml = (CHAMP_STATE.typeDefs || []).filter(t => (g.mix?.[t.key] || 0) > 0).map(t =>
    `<span class="cmp-champ-mix-item" title="${esc(t.label)} ${g.mix[t.key]} 只"><i style="background:${t.color};"></i>${g.mix[t.key]}</span>`
  ).join("");

  const rowsHtml = isLoading
    ? `<div class="cmp-champ-no-pick">筛选子行业中…</div>`
    : ((g.picks || []).length ? g.picks.map((rec, idx) => {
      const tMeta = CHAMP_STATE.typeDefMap[rec.type];
      const sc = Number(rec.score || 0);
      const scCol = scoreColor(sc);
      const tip = buildBreakdownTooltip(rec);
      const flagHtml = Array.isArray(rec.risk_flags) && rec.risk_flags.length
        ? `<span class="cmp-champ-flag" title="${esc(rec.risk_flags.map(f => `${f.lbl} ${f.pts}分：${f.tip}`).join("\n"))}">${esc(rec.risk_flags[0].lbl)}${rec.risk_flags.length > 1 ? `+${rec.risk_flags.length - 1}` : ""}</span>`
        : "";
      return `
        <div class="cmp-champ-row" title="${esc(tip)}">
          <span class="cmp-champ-rank rank-${idx + 1} mono">${idx + 1}</span>
          <div class="cmp-champ-info">
            <div class="cmp-champ-name-line">
              <button type="button" class="cmp-champ-stk-btn" data-champ-stock="${esc(rec.code)}">${esc(rec.name)}</button>
              <span class="cmp-champ-code mono">${esc(rec.code)}</span>
              <span class="cmp-champ-tbadge ${tMeta?.badge_cls || ""}">${esc(tMeta?.short_label || rec.type)}</span>
              ${flagHtml}
            </div>
            <div class="cmp-champ-metrics">${(rec.key_pills || []).map(x => `<span>${esc(x)}</span>`).join("")}</div>
          </div>
          <div class="cmp-champ-score-box">
            <span class="cmp-champ-score mono" style="color:${scCol};">${sc.toFixed(1)}</span>
            <span class="cmp-champ-sbar"><i style="width:${clamp(sc, 0, 100).toFixed(0)}%;background:${scCol};"></i></span>
          </div>
        </div>`;
    }).join("") : `<div class="cmp-champ-no-pick">当前筛选下暂无满足门槛标的</div>`);

  const cmpCodes = Array.isArray(g.compare_codes) && g.compare_codes.length
    ? g.compare_codes.slice(0, 5)
    : (g.picks || []).slice(0, 5).map(p => p.code);
  const cmpNamesObj = (g.compare_names && typeof g.compare_names === "object")
    ? g.compare_names
    : Object.fromEntries((g.picks || []).slice(0, 5).map(p => [p.code, p.name]));
  const codesAttr = cmpCodes.join(",");
  const namesAttr = encodeURIComponent(JSON.stringify(cmpNamesObj));
  const topType = g.compare_mode_type || g.picks?.[0]?.type || "whitehorse";
  const cmpMode = CHAMP_STATE.typeDefMap[topType]?.compare_mode || "quality";
  const l2CodeAttr = g.selected_l2_code || l2Node?.l2_code || "";
  const l3Node = sel.l3 ? l3Nodes.find(k => k.l3 === sel.l3 || k.l3_code === sel.l3) : null;
  const l3CodeAttr = g.selected_l3_code || l3Node?.l3_code || "";
  const subBarHtml = subTree.length ? `
    <div class="cmp-champ-sub-filters">
      <select class="select cmp-champ-sub-sel${sel.l2 ? " is-active" : ""}" data-champ-l2="${esc(g.l1)}" aria-label="${esc(g.l1)} 申万二级筛选">${l2OptsHtml}</select>
      <select class="select cmp-champ-sub-sel${sel.l3 ? " is-active" : ""}" data-champ-l3="${esc(g.l1)}" aria-label="${esc(g.l1)} 申万三级筛选"${!sel.l2 || !l3Nodes.length ? " disabled" : ""}>${l3OptsHtml}</select>
    </div>` : "";

  return `
    <article class="cmp-champ-card" data-champ-card="${esc(g.l1)}">
      <div class="cmp-champ-card-head">
        <div class="cmp-champ-card-title">
          <h3>${esc(g.l1)}</h3>
          <span class="cmp-champ-cnt mono" title="合格标的数 / 当前范围总数">${g.pool_count}/${g.total_count}</span>
        </div>
        <div class="cmp-champ-card-actions">
          <div class="cmp-champ-mix">${mixHtml}</div>
          ${cmpCodes.length ? `<button type="button" class="cmp-champ-cmp-btn" data-champ-compare="${esc(codesAttr)}" data-champ-names="${namesAttr}" data-champ-mode="${esc(cmpMode)}" data-champ-l1="${esc(g.l1_code || "")}" data-champ-l2code="${esc(l2CodeAttr)}" data-champ-l3code="${esc(l3CodeAttr)}" title="清空上方篮子并默认载入当前范围精选前 ${cmpCodes.length} 只进行散点对比">对比前${cmpCodes.length} →</button>` : ""}
        </div>
      </div>
      ${subBarHtml}
      <div class="cmp-champ-rows">${rowsHtml}</div>
    </article>`;
}

function renderCards(container, groups) {
  if (!groups.length) {
    container.innerHTML = `<div class="cmp-champ-empty">当前筛选条件下暂无符合要求的行业标的</div>`;
    return;
  }

  container.innerHTML = `<div class="cmp-champ-grid">${groups.map(buildSingleCardHtml).join("")}</div>`;
  bindBodyRowActions(container);
}

function replaceSingleCard(l1) {
  const cardEl = Array.from(document.querySelectorAll("#cmp-champ-body .cmp-champ-card"))
    .find(el => el.dataset.champCard === l1);
  const rawG = (CHAMP_STATE.industries || []).find(x => x.l1 === l1);
  if (!cardEl || !rawG) return;
  const effG = getEffectiveGroup(rawG);
  const tmp = document.createElement("div");
  tmp.innerHTML = buildSingleCardHtml(effG);
  const nextEl = tmp.firstElementChild;
  if (nextEl) {
    cardEl.replaceWith(nextEl);
    bindBodyRowActions(nextEl);
  }
}

async function fetchIndustrySubFilter(l1) {
  const sel = CHAMP_STATE.subSelections[l1] || { l2: "", l3: "" };
  if (!sel.l2 && !sel.l3) {
    delete CHAMP_STATE.subOverrides[l1];
    delete CHAMP_STATE.subLoading[l1];
    replaceSingleCard(l1);
    return;
  }
  CHAMP_STATE.subLoading[l1] = true;
  replaceSingleCard(l1);

  const params = {
    top_n: CHAMP_STATE.topN,
    type_filter: CHAMP_STATE.typeFilter,
    ex_st: CHAMP_STATE.exSt,
    ex_shell30: CHAMP_STATE.exShell30,
    ex_bj: CHAMP_STATE.exBj,
    min_turnover_yi: CHAMP_STATE.minTurnoverYi,
    sw_l1: l1
  };
  if (sel.l2) params.sw_l2 = sel.l2;
  if (sel.l3) params.sw_l3 = sel.l3;
  if (CHAMP_STATE.customWeights) params.weights = JSON.stringify(CHAMP_STATE.customWeights);

  try {
    const res = await quantFetch("/api/industries/champions", params);
    const curSel = CHAMP_STATE.subSelections[l1] || { l2: "", l3: "" };
    if (curSel.l2 !== sel.l2 || curSel.l3 !== sel.l3) return;
    if (res?.industry) {
      CHAMP_STATE.subOverrides[l1] = res.industry;
    }
  } catch {
    // Keep prior card state cleanly on transient error
  } finally {
    const curSel = CHAMP_STATE.subSelections[l1] || { l2: "", l3: "" };
    if (curSel.l2 === sel.l2 && curSel.l3 === sel.l3) {
      CHAMP_STATE.subLoading[l1] = false;
      replaceSingleCard(l1);
    }
  }
}

function getFlatChampionRows(groups) {
  const flat = [];
  for (const g of groups) {
    (g.picks || []).forEach((rec, idx) => {
      flat.push({ ...rec, indRank: idx + 1, l1Code: g.l1_code });
    });
  }
  const k = CHAMP_STATE.tblSortKey || "score";
  const dir = CHAMP_STATE.tblSortDir === "asc" ? 1 : -1;
  flat.sort((a, b) => {
    const val = (r) => {
      if (k === "score") return r.score;
      if (k === "l1") return r.l1;
      if (k === "indRank") return r.indRank;
      if (k === "type") return r.type;
      if (k === "mcap") return r.mcap;
      if (k === "pe_ttm") return r.metrics?.pe_ttm;
      if (k === "pb") return r.metrics?.pb;
      if (k === "div") return r.metrics?.eff_div_yield;
      if (k === "roe5y") return r.metrics?.roe_5y_mean;
      return r.score;
    };
    const va = val(a);
    const vb = val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "string") return va.localeCompare(vb, "zh-CN") * dir;
    return (va - vb) * dir;
  });
  return flat;
}

function renderTable(container, groups) {
  const flat = getFlatChampionRows(groups);
  if (!flat.length) {
    container.innerHTML = `<div class="cmp-champ-empty">当前筛选条件下暂无符合要求的行业标的</div>`;
    return;
  }

  const th = (key, lbl, cls = "") => {
    const active = CHAMP_STATE.tblSortKey === key;
    const arrow = active ? (CHAMP_STATE.tblSortDir === "asc" ? " ▲" : " ▼") : "";
    return `<th class="${cls} sortable" data-champ-sort="${key}">${lbl}${arrow}</th>`;
  };

  const rowsHtml = flat.map(rec => {
    const tMeta = CHAMP_STATE.typeDefMap[rec.type];
    const m = rec.metrics || {};
    const scCol = scoreColor(rec.score);
    const tip = buildBreakdownTooltip(rec);
    const metricsTxt = (rec.key_pills || []).join(" · ");
    const flagTxt = Array.isArray(rec.risk_flags) && rec.risk_flags.length
      ? rec.risk_flags.map(f => `${f.lbl}${f.pts}`).join(" ")
      : "—";
    return `
      <tr title="${esc(tip)}">
        <td class="left"><strong>${esc(rec.l1)}</strong></td>
        <td class="center mono"><span class="cmp-champ-rank rank-${rec.indRank}">${rec.indRank}</span></td>
        <td class="left"><button type="button" class="cmp-champ-stk-btn" data-champ-stock="${esc(rec.code)}">${esc(rec.name)}</button> <span class="cmp-champ-code mono">${esc(rec.code)}</span></td>
        <td class="center"><span class="cmp-champ-tbadge ${tMeta?.badge_cls || ""}">${esc(tMeta?.label || rec.type)}</span></td>
        <td class="mono"><strong style="color:${scCol};">${Number(rec.score).toFixed(1)}</strong>${rec.penalty > 0 ? `<small class="cmp-champ-pen"> -${rec.penalty}</small>` : ""}</td>
        <td class="left cmp-champ-tbl-metrics">${esc(metricsTxt)}</td>
        <td class="mono">${fmtMoneyShort(rec.mcap)}</td>
        <td class="mono">${m.pe_ttm != null ? Number(m.pe_ttm).toFixed(1) + "x" : "--"}</td>
        <td class="mono">${m.pb != null ? Number(m.pb).toFixed(2) + "x" : "--"}</td>
        <td class="mono">${m.eff_div_yield != null ? Number(m.eff_div_yield).toFixed(2) + "%" : "--"}</td>
        <td class="mono">${m.roe_5y_mean != null ? Number(m.roe_5y_mean).toFixed(1) + "%" : "--"}</td>
        <td class="left cmp-champ-tbl-risk">${esc(flagTxt)}</td>
        <td class="center">
          <button type="button" class="btn-icon" data-champ-stock="${esc(rec.code)}" title="打开个股看板">↗</button>
        </td>
      </tr>`;
  }).join("");

  container.innerHTML = `
    <div class="table-wrap tall">
      <table class="cmp-champ-table">
        <thead>
          <tr>
            ${th("l1", "行业", "left")}
            ${th("indRank", "排名", "center")}
            <th class="left">标的</th>
            ${th("type", "分类", "center")}
            ${th("score", "综合分")}
            <th class="left">类型核心指标</th>
            ${th("mcap", "总市值")}
            ${th("pe_ttm", "PE")}
            ${th("pb", "PB")}
            ${th("div", "广义股息")}
            ${th("roe5y", "5Y均ROE")}
            <th class="left">排雷扣分</th>
            <th class="center">看板</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;

  container.querySelectorAll("[data-champ-sort]").forEach(el => {
    el.addEventListener("click", () => {
      const k = el.dataset.champSort;
      if (CHAMP_STATE.tblSortKey === k) {
        CHAMP_STATE.tblSortDir = CHAMP_STATE.tblSortDir === "asc" ? "desc" : "asc";
      } else {
        CHAMP_STATE.tblSortKey = k;
        CHAMP_STATE.tblSortDir = (k === "l1" || k === "indRank" || k === "pb" || k === "pe_ttm") ? "asc" : "desc";
      }
      renderTable(container, getFilteredGroups());
    });
  });
  bindBodyRowActions(container);
}

function bindBodyRowActions(container) {
  container.querySelectorAll("[data-champ-stock]").forEach(btn => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.champStock;
      if (code) handlers.onOpenStock?.(code, true);
    });
  });
  container.querySelectorAll("[data-champ-compare]").forEach(btn => {
    btn.addEventListener("click", () => {
      const codes = (btn.dataset.champCompare || "").split(",").filter(Boolean);
      let names = {};
      try { names = JSON.parse(decodeURIComponent(btn.dataset.champNames || "%7B%7D")); } catch {}
      const mode = btn.dataset.champMode || "quality";
      const l1Code = btn.dataset.champL1 || "";
      const l2Code = btn.dataset.champL2code || "";
      const l3Code = btn.dataset.champL3code || "";
      if (codes.length) handlers.onCompareCodes?.(codes, names, mode, l1Code, l2Code, l3Code);
    });
  });
  container.querySelectorAll("select[data-champ-l2]").forEach(sel => {
    sel.addEventListener("change", () => {
      const l1 = sel.dataset.champL2;
      if (!l1) return;
      CHAMP_STATE.subSelections[l1] = { l2: sel.value || "", l3: "" };
      fetchIndustrySubFilter(l1);
    });
  });
  container.querySelectorAll("select[data-champ-l3]").forEach(sel => {
    sel.addEventListener("change", () => {
      const l1 = sel.dataset.champL3;
      if (!l1) return;
      const prev = CHAMP_STATE.subSelections[l1] || { l2: "", l3: "" };
      CHAMP_STATE.subSelections[l1] = { l2: prev.l2, l3: sel.value || "" };
      fetchIndustrySubFilter(l1);
    });
  });
}

function renderIndustryChampionsBodyOnly() {
  const groups = getFilteredGroups();
  renderSummaryAndFilters(groups);
  const bodyEl = document.getElementById("cmp-champ-body");
  if (!bodyEl) return;
  if (CHAMP_STATE.view === "table") {
    renderTable(bodyEl, groups);
  } else {
    renderCards(bodyEl, groups);
  }
}

export function renderIndustryChampions() {
  syncChampionControls();
  renderWeightEditor();
  const bodyEl = document.getElementById("cmp-champ-body");
  if (!bodyEl) return;

  if (CHAMP_STATE.loading && !CHAMP_STATE.loaded) {
    renderSummaryAndFilters([]);
    bodyEl.innerHTML = `<div class="cmp-champ-empty">正在从后端拉取全行业精选（预计算结果）…</div>`;
    return;
  }
  if (CHAMP_STATE.error && !CHAMP_STATE.loaded) {
    renderSummaryAndFilters([]);
    bodyEl.innerHTML = `<div class="cmp-champ-empty">加载失败：${esc(CHAMP_STATE.error)}</div>`;
    return;
  }
  if (!CHAMP_STATE.loaded) {
    bodyEl.innerHTML = `<div class="cmp-champ-empty">切入「同业对比」后自动加载全行业精选…</div>`;
    return;
  }
  renderIndustryChampionsBodyOnly();
}

function syncChampionControls() {
  document.querySelectorAll("#seg-champ-topn button").forEach(b =>
    b.classList.toggle("active", Number(b.dataset.val) === CHAMP_STATE.topN)
  );
  document.querySelectorAll("#seg-champ-view button").forEach(b =>
    b.classList.toggle("active", b.dataset.val === CHAMP_STATE.view)
  );
  const sortEl = document.getElementById("cmp-champ-sort");
  if (sortEl) sortEl.value = CHAMP_STATE.indSort;
  const turnEl = document.getElementById("cmp-champ-turnover");
  if (turnEl) turnEl.value = String(CHAMP_STATE.minTurnoverYi);
  const chkSt = document.getElementById("chk-champ-ex-st");
  if (chkSt) chkSt.checked = CHAMP_STATE.exSt;
  const chkShell = document.getElementById("chk-champ-ex-shell");
  if (chkShell) chkShell.checked = CHAMP_STATE.exShell30;
  const chkBj = document.getElementById("chk-champ-ex-bj");
  if (chkBj) chkBj.checked = CHAMP_STATE.exBj;
  const wBtn = document.getElementById("btn-champ-weights");
  if (wBtn) {
    wBtn.classList.toggle("active", CHAMP_STATE.weightsOpen);
    wBtn.setAttribute("aria-expanded", String(CHAMP_STATE.weightsOpen));
  }
}

export async function loadIndustryChampions(forceFresh = false) {
  const seq = ++CHAMP_STATE.reqSeq;
  CHAMP_STATE.loading = true;
  CHAMP_STATE.error = "";
  syncChampionControls();
  if (!CHAMP_STATE.loaded) renderIndustryChampions();

  const params = {
    top_n: CHAMP_STATE.topN,
    type_filter: CHAMP_STATE.typeFilter,
    ex_st: CHAMP_STATE.exSt,
    ex_shell30: CHAMP_STATE.exShell30,
    ex_bj: CHAMP_STATE.exBj,
    min_turnover_yi: CHAMP_STATE.minTurnoverYi
  };
  if (CHAMP_STATE.customWeights) {
    params.weights = JSON.stringify(CHAMP_STATE.customWeights);
  }

  try {
    const res = await quantFetch("/api/industries/champions", params, forceFresh ? { fresh: true } : undefined);
    if (seq !== CHAMP_STATE.reqSeq) return;
    CHAMP_STATE.meta = res?.meta || null;
    CHAMP_STATE.industries = Array.isArray(res?.industries) ? res.industries : [];
    CHAMP_STATE.typeDefs = Array.isArray(res?.meta?.type_defs) ? res.meta.type_defs : [];
    CHAMP_STATE.typeDefMap = Object.fromEntries(CHAMP_STATE.typeDefs.map(t => [t.key, t]));
    if (res?.meta?.models) {
      if (!CHAMP_STATE.customWeights || !CHAMP_STATE.defaultModels) {
        CHAMP_STATE.defaultModels = cloneModels(res.meta.models);
      }
      CHAMP_STATE.models = cloneModels(res.meta.models);
    }
    CHAMP_STATE.loaded = true;
    const activeSubs = Object.entries(CHAMP_STATE.subSelections)
      .filter(([, v]) => v && (v.l2 || v.l3))
      .map(([k]) => k);
    if (activeSubs.length) {
      CHAMP_STATE.subOverrides = {};
      activeSubs.forEach(l1 => { fetchIndustrySubFilter(l1); });
    }
  } catch (err) {
    if (seq !== CHAMP_STATE.reqSeq) return;
    CHAMP_STATE.error = err?.message || "网络异常";
  } finally {
    if (seq === CHAMP_STATE.reqSeq) {
      CHAMP_STATE.loading = false;
      renderIndustryChampions();
    }
  }
}

export function bindIndustryChampionsEvents() {
  document.querySelectorAll("#seg-champ-topn button").forEach(btn => {
    btn.addEventListener("click", () => {
      CHAMP_STATE.topN = clamp(Number(btn.dataset.val) || 3, 1, 5);
      loadIndustryChampions(false);
    });
  });
  document.querySelectorAll("#seg-champ-view button").forEach(btn => {
    btn.addEventListener("click", () => {
      CHAMP_STATE.view = btn.dataset.val === "table" ? "table" : "cards";
      renderIndustryChampions();
    });
  });
  document.getElementById("cmp-champ-ind-filter")?.addEventListener("change", (e) => {
    CHAMP_STATE.indFilter = e.target.value || "";
    renderIndustryChampionsBodyOnly();
  });
  document.getElementById("cmp-champ-sort")?.addEventListener("change", (e) => {
    CHAMP_STATE.indSort = e.target.value || "score_desc";
    renderIndustryChampionsBodyOnly();
  });
  document.getElementById("cmp-champ-turnover")?.addEventListener("change", (e) => {
    CHAMP_STATE.minTurnoverYi = Number(e.target.value) || 0;
    loadIndustryChampions(false);
  });
  document.getElementById("cmp-champ-search")?.addEventListener("input", (e) => {
    CHAMP_STATE.searchQ = e.target.value || "";
    renderIndustryChampionsBodyOnly();
  });
  [
    ["chk-champ-ex-st", "exSt"],
    ["chk-champ-ex-shell", "exShell30"],
    ["chk-champ-ex-bj", "exBj"]
  ].forEach(([id, key]) => {
    document.getElementById(id)?.addEventListener("change", (e) => {
      CHAMP_STATE[key] = Boolean(e.target.checked);
      loadIndustryChampions(false);
    });
  });
  document.getElementById("btn-champ-weights")?.addEventListener("click", () => {
    CHAMP_STATE.weightsOpen = !CHAMP_STATE.weightsOpen;
    syncChampionControls();
    renderWeightEditor();
  });
  document.getElementById("btn-champ-csv")?.addEventListener("click", () => {
    const flat = getFlatChampionRows(getFilteredGroups());
    if (!flat.length) return;
    downloadCsv(
      `全行业分型精选_Top${CHAMP_STATE.topN}.csv`,
      ["行业", "行业内排名", "代码", "简称", "股票类型", "综合分", "原始分", "排雷扣分", "权重覆盖%", "分型依据", "核心指标", "总市值(元)", "PE_TTM", "PB", "广义股息率%", "5Y均ROE%", "风险标签"],
      flat.map(r => [
        r.l1,
        r.indRank,
        r.code,
        r.name,
        CHAMP_STATE.typeDefMap[r.type]?.label || r.type,
        Number(r.score).toFixed(1),
        Number(r.raw_score).toFixed(1),
        r.penalty,
        r.coverage_pct,
        r.cls_reason || "",
        (r.key_pills || []).join(" | "),
        Math.round(r.mcap || 0),
        r.metrics?.pe_ttm ?? "",
        r.metrics?.pb ?? "",
        r.metrics?.eff_div_yield ?? "",
        r.metrics?.roe_5y_mean ?? "",
        (r.risk_flags || []).map(f => `${f.lbl}${f.pts}`).join(" ")
      ])
    );
  });
  document.getElementById("btn-champ-refresh")?.addEventListener("click", () => {
    loadIndustryChampions(true);
  });
}
