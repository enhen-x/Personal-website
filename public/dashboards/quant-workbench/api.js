export const API_CACHE = new Map();
export const INFLIGHT = new Map();
export const API_SCHEMA_VER = "14";

export function getClientCacheTtlMs(endpoint) {
  if (endpoint === "/health") return 20000;
  if (endpoint === "/api/overview") return 60000;
  if (endpoint === "/api/screener") return 180000;
  if (endpoint === "/api/market/valuation-overview") return 300000;
  if (endpoint === "/api/industries/indices") return 300000;
  if (endpoint === "/api/industries/catalog" || endpoint === "/api/industries/members") return 600000;
  if (endpoint === "/api/industries/champions") return 300000;
  if (endpoint === "/api/stocks") return 300000;
  if (endpoint === "/api/holdings") return 120000;
  if (endpoint === "/api/stocks/bundles" || endpoint === "/api/portfolio/series") return 180000;
  if (/\/kline$/.test(endpoint)) return 180000;
  if (/\/bundle$/.test(endpoint)) return 180000;
  if (/\/(financials|peers|shares)$/.test(endpoint)) return 600000;
  return 60000;
}

export function buildQuantUrl(endpoint, params = {}, fresh = false) {
  const url = new URL("/api/quant", window.location.origin);
  url.searchParams.set("endpoint", endpoint);
  const merged = { ...params };
  if (
    endpoint === "/api/screener" ||
    endpoint === "/api/market/valuation-overview" ||
    endpoint === "/api/stocks" ||
    endpoint === "/api/stocks/bundles" ||
    endpoint === "/api/portfolio/series" ||
    endpoint === "/api/industries/indices" ||
    endpoint === "/api/industries/catalog" ||
    endpoint === "/api/industries/members" ||
    /\/(financials|peers|shares|bundle)$/.test(endpoint)
  ) {
    merged.v = API_SCHEMA_VER;
  } else if (endpoint === "/api/industries/champions") {
    merged.v = "15";
  } else if (endpoint === "/api/holdings") {
    merged.v = "2";
  }
  const keys = Object.keys(merged).sort();
  for (const k of keys) {
    const v = merged[k];
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }
  if (fresh) {
    url.searchParams.set("fresh", "1");
  }
  return url.toString();
}

export async function quantFetch(endpoint, params = {}, options = {}) {
  const fresh = Boolean(options?.fresh);
  const cacheKey = buildQuantUrl(endpoint, params, false);
  const fetchUrl = buildQuantUrl(endpoint, params, fresh);

  if (!fresh) {
    const cached = API_CACHE.get(cacheKey);
    if (cached) {
      if (Date.now() < cached.expiresAt) {
        updateLatencyBadge(cached.latencyMs, true);
        return cached.data;
      }
      API_CACHE.delete(cacheKey);
    }

    const pending = INFLIGHT.get(cacheKey);
    if (pending) {
      return pending;
    }
  }

  const reqPromise = (async () => {
    const t0 = performance.now();
    let ok = false;
    let status = 0;
    let text = "";
    let latencyMs = null;

    const preloadMap = window.__QUANT_PRELOAD__;
    if (!fresh && preloadMap && preloadMap[cacheKey]) {
      const prePromise = preloadMap[cacheKey];
      delete preloadMap[cacheKey];
      const pre = await prePromise;
      if (pre) {
        ok = pre.ok;
        status = pre.status;
        text = pre.text;
        latencyMs = Number.isFinite(pre.latencyMs) ? pre.latencyMs : Math.round(performance.now() - t0);
      }
    }

    if (!status) {
      const res = await fetch(fetchUrl, fresh ? { cache: "no-store" } : undefined);
      const clientMs = Math.round(performance.now() - t0);
      const proxyMsHeader = res.headers.get("X-Proxy-Latency-Ms");
      latencyMs = proxyMsHeader ? Number(proxyMsHeader) : clientMs;
      ok = res.ok;
      status = res.status;
      text = await res.text();
    }

    updateLatencyBadge(latencyMs, false);

    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { raw: text };
    }

    if (!ok) {
      const formatDetail = (d) => {
        if (!d) return "";
        if (typeof d === "string") return d;
        if (Array.isArray(d)) {
          return d.map(item => {
            if (typeof item === "string") return item;
            if (item && typeof item === "object") {
              const loc = Array.isArray(item.loc) ? item.loc.join(".") : "";
              return loc ? `${loc}: ${item.msg || JSON.stringify(item)}` : (item.msg || JSON.stringify(item));
            }
            return String(item);
          }).join("; ");
        }
        return typeof d === "object" ? JSON.stringify(d) : String(d);
      };
      const detailText = formatDetail(payload?.detail);
      const errMsg = payload?.error || detailText || `HTTP ${status}`;
      const err = new Error(errMsg);
      err.status = status;
      err.code = payload?.code || "";
      err.hint = payload?.hint || "";
      err.detail = payload?.error ? detailText : "";
      throw err;
    }

    API_CACHE.set(cacheKey, {
      data: payload,
      latencyMs,
      expiresAt: Date.now() + getClientCacheTtlMs(endpoint)
    });
    return payload;
  })();

  if (!fresh) {
    INFLIGHT.set(cacheKey, reqPromise);
  }

  try {
    return await reqPromise;
  } finally {
    if (!fresh && INFLIGHT.get(cacheKey) === reqPromise) {
      INFLIGHT.delete(cacheKey);
    }
  }
}

export async function fetchFinancialsChecked(code, limit) {
  const ep = `/api/stocks/${encodeURIComponent(code)}/financials`;
  let data = await quantFetch(ep, { limit });
  if (data && !Array.isArray(data.adjustment_events)) {
    data = await quantFetch(ep, { limit }, { fresh: true });
  }
  return data;
}

export async function fetchSharesSafe(code, limit = 200, fresh = false) {
  try {
    return await quantFetch(
      `/api/stocks/${encodeURIComponent(code)}/shares`,
      { limit },
      fresh ? { fresh: true } : undefined
    );
  } catch {
    return null;
  }
}

export function unpackBundleKline(bundle, adjust = "forward", limit = 0) {
  const rows = Array.isArray(bundle?.kline_rows) ? bundle.kline_rows : [];
  const slice = limit > 0 && rows.length > limit ? rows.slice(rows.length - limit) : rows;
  const items = new Array(slice.length);
  for (let i = 0; i < slice.length; i++) {
    const r = slice[i];
    const factor = adjust === "none" ? 1.0 : Number(adjust === "backward" ? (r[8] ?? 1.0) : (r[7] ?? 1.0));
    const apply = (val) => {
      if (val === null || val === undefined) return null;
      return adjust === "none" ? val : Math.round(val * factor * 10000) / 10000;
    };
    items[i] = {
      date: r[0],
      open: apply(r[1]),
      high: apply(r[2]),
      low: apply(r[3]),
      close: apply(r[4]),
      volume: r[5],
      turnover: r[6],
      factor
    };
  }
  return {
    symbol: bundle?.symbol || {},
    adjust,
    count: items.length,
    items
  };
}

export async function fetchStockBundle(code, { klineLimit = 1250, finLimit = 40, sharesLimit = 200 } = {}, options = {}) {
  const ep = `/api/stocks/${encodeURIComponent(code)}/bundle`;
  const bundle = await quantFetch(
    ep,
    { kline_limit: klineLimit, fin_limit: finLimit, shares_limit: sharesLimit },
    options
  );
  if (bundle && typeof bundle === "object") {
    bundle._requestedKlineLimit = klineLimit;
    bundle._requestedFinLimit = finLimit;
    bundle._requestedSharesLimit = sharesLimit;
    const now = Date.now();
    if (bundle.financials) {
      const finKey = buildQuantUrl(`/api/stocks/${encodeURIComponent(code)}/financials`, { limit: finLimit }, false);
      API_CACHE.set(finKey, { data: bundle.financials, latencyMs: 0, expiresAt: now + 600000 });
    }
    if (bundle.shares) {
      const shKey = buildQuantUrl(`/api/stocks/${encodeURIComponent(code)}/shares`, { limit: sharesLimit }, false);
      API_CACHE.set(shKey, { data: bundle.shares, latencyMs: 0, expiresAt: now + 600000 });
    }
  }
  return bundle;
}

function seedPerStockBundleCache(code, bundle, { klineLimit, finLimit, sharesLimit }) {
  if (!bundle || typeof bundle !== "object") return;
  bundle._requestedKlineLimit = klineLimit;
  bundle._requestedFinLimit = finLimit;
  bundle._requestedSharesLimit = sharesLimit;
  const now = Date.now();
  const enc = encodeURIComponent(code);
  const bKey = buildQuantUrl(`/api/stocks/${enc}/bundle`, { kline_limit: klineLimit, fin_limit: finLimit, shares_limit: sharesLimit }, false);
  API_CACHE.set(bKey, { data: bundle, latencyMs: 0, expiresAt: now + 180000 });
  if (bundle.financials) {
    const finKey = buildQuantUrl(`/api/stocks/${enc}/financials`, { limit: finLimit }, false);
    API_CACHE.set(finKey, { data: bundle.financials, latencyMs: 0, expiresAt: now + 600000 });
  }
  if (bundle.shares) {
    const shKey = buildQuantUrl(`/api/stocks/${enc}/shares`, { limit: sharesLimit }, false);
    API_CACHE.set(shKey, { data: bundle.shares, latencyMs: 0, expiresAt: now + 600000 });
  }
}

export async function fetchStockBundlesBatch(
  codes,
  { klineLimit = 1250, finLimit = 40, sharesLimit = 200 } = {},
  options = {}
) {
  const fresh = Boolean(options?.fresh);
  const items = {};
  const errors = {};
  const missing = [];
  const now = Date.now();

  for (const rawCode of codes) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) continue;
    if (!fresh) {
      const bKey = buildQuantUrl(
        `/api/stocks/${encodeURIComponent(code)}/bundle`,
        { kline_limit: klineLimit, fin_limit: finLimit, shares_limit: sharesLimit },
        false
      );
      const cached = API_CACHE.get(bKey);
      if (cached && now < cached.expiresAt && cached.data) {
        items[code] = cached.data;
        continue;
      }
    }
    missing.push(code);
  }

  if (!missing.length) {
    return { count: Object.keys(items).length, items, errors };
  }

  try {
    const res = await quantFetch(
      "/api/stocks/bundles",
      {
        codes: missing.join(","),
        kline_limit: klineLimit,
        fin_limit: finLimit,
        shares_limit: sharesLimit
      },
      options
    );
    const batchItems = res?.items || {};
    for (const c of missing) {
      if (batchItems[c]) {
        seedPerStockBundleCache(c, batchItems[c], { klineLimit, finLimit, sharesLimit });
        items[c] = batchItems[c];
      } else if (res?.errors?.[c]) {
        errors[c] = res.errors[c];
      }
    }
    return { count: Object.keys(items).length, items, errors };
  } catch (batchErr) {
    // Graceful fallback to per-stock /bundle if batch endpoint unavailable
    await Promise.all(
      missing.map(async (c) => {
        try {
          const b = await fetchStockBundle(c, { klineLimit, finLimit, sharesLimit }, options);
          if (b) items[c] = b;
        } catch (err) {
          errors[c] = err?.message || batchErr?.message || "请求失败";
        }
      })
    );
    return { count: Object.keys(items).length, items, errors };
  }
}

export function updateLatencyBadge(ms, fromCache = false) {
  const el = document.getElementById("srv-latency");
  if (!el) return;
  if (fromCache) {
    el.textContent = "缓存";
    return;
  }
  if (!Number.isFinite(ms)) return;
  el.textContent = `${Math.round(ms)}ms`;
}

export function showGlobalAlert(err) {
  const banner = document.getElementById("global-alert");
  const titleEl = document.getElementById("global-alert-title");
  const descEl = document.getElementById("global-alert-desc");
  const badgeEl = document.getElementById("srv-badge");

  let title = "请求异常";
  let desc = err?.message || "未知错误";
  let isWarn = false;

  if (err?.code === "PROXY_NOT_CONFIGURED" || err?.code === "TOKEN_NOT_CONFIGURED") {
    title = "服务端代理尚未配置环境变量";
    desc = `${err.message}。${err.hint || "请在 Vercel Dashboard 或本地 .env 中设置 QUANT_API_BASE 与 QUANT_API_TOKEN。"}`;
    badgeEl.className = "regime-badge pill-mid";
    badgeEl.textContent = "未配置";
    isWarn = true;
  } else if (err?.status === 503) {
    title = "后端数据库写锁暂忙或快照未就绪 (503)";
    desc = "market.duckdb 可能正在执行每日同步写锁（通常持续数秒），请稍候重试。";
    badgeEl.className = "regime-badge pill-mid";
    badgeEl.textContent = "写锁暂忙";
    isWarn = true;
  } else if (err?.status === 401) {
    title = "后端接口鉴权失败 (401)";
    desc = "服务端代理携带的 QUANT_API_TOKEN 与远程 FastAPI .env 不匹配，请核对环境变量。";
    badgeEl.className = "regime-badge pill-hot";
    badgeEl.textContent = "鉴权失败";
  } else if (err?.status === 502 || err?.status === 504) {
    title = err?.status === 504 ? "Quant API 响应超时 (504)" : "无法连接到 Quant Data API (502)";
    desc = `${err.detail || err.message}。若在本地开发，请确认已开启 SSH 端口转发隧道（8000 -> 8000）；若在线上，请检查隧道/域名状态。`;
    badgeEl.className = "regime-badge pill-hot";
    badgeEl.textContent = "离线";
  } else {
    desc = `${err.message}${err.detail ? `（${err.detail}）` : ""}`;
  }

  banner.className = `alert-banner${isWarn ? " warn" : ""}`;
  titleEl.textContent = title;
  descEl.textContent = desc;
}

export function clearGlobalAlert() {
  const banner = document.getElementById("global-alert");
  banner.className = "alert-banner hidden";
}
