# Quant Data FastAPI 接口文档

> **最近更新**：2026-12-25
> **线上调用链路**：浏览器 → Vercel `sin1` 同源透明代理（`/api/quant`，详见 `api/quant.js`）→ Altare 新加坡后端 FastAPI（源码备份：`G:\桌面\web3\SSH\backend\app\api\main.py`，端口 `30687`）
> **旧公网 Tunnel 地址（备查）**：`https://quant-api.schelling.org.cn`
> **鉴权原则**：除 `GET /health` 外，所有 `/api/*` 接口均需携带 `Authorization: Bearer <QUANT_API_TOKEN>` 或 `X-Api-Token: <QUANT_API_TOKEN>`（**严禁将 Token 暴露到前端仓库或浏览器**）。

> **同步状态提示（2026-12-25）**
> 本文档汇总共 **15 个端点**（含 `/health`）：
> - **新加坡 Altare 主力后端已全部上线运行（15/15 端点）**：包含 `GET /api/market/valuation-overview`（2005-01-07 至今 1,124 周、31 申万一级、`3Y/5Y/10Y/ALL` 全史分位）以及 **83 列** `/api/screener` 快照（5,591 只股票，含 `pe_pct_{3y,5y,10y,all}` / `pb_pct_{3y,5y,10y,all}`、19 个 P6-2 多年因子与 4 个股东回报/股权融资比列）。
> - **前端/代理层提示**：本地 `http://localhost:4321`（经 `.env` 指向 `https://schelling.org.cn/api/quant`）当前已直接拿到 79 列快照并立即解锁全市场 `3年 / 5年 / 10年 / 全史`；将本次前端改动及 `api/quant.js` 推送至 GitHub/Vercel 后，线上 `schelling.org.cn` 代理也将放行 `/api/market/valuation-overview` 直出后端 2005 至今周频全史数据。

---

## 1. Vercel 透明代理层（`api/quant.js`）

- **请求格式**：`GET /api/quant?endpoint=<ALLOWED_PATH>&<query_params>&v=5&fresh=1`
- **白名单（`ALLOWED_ENDPOINT_PATTERNS`）**：`/health`、`/api/overview`、`/api/stocks`、`/api/stocks/bundles`、`/api/portfolio/series`、`/api/screener`、`/api/market/valuation-overview`、`/api/industries/indices`、`/api/industries/catalog`、`/api/industries/members`、`/api/holdings`、`/api/stocks/{code}/(kline|financials|peers|shares|bundle)`。
- **缓存策略（CDN / 浏览器）**：
  | 端点 | `Cache-Control` / `CDN-Cache-Control` |
  | :--- | :--- |
  | `/health` | `max-age=15, s-maxage=30, stale-while-revalidate=60` |
  | `/api/overview` | `max-age=30, s-maxage=120, stale-while-revalidate=600` |
  | `/api/screener` | `max-age=60, s-maxage=300, stale-while-revalidate=1800` |
  | `/api/market/valuation-overview` | `max-age=300, s-maxage=3600, stale-while-revalidate=14400` |
  | `/api/industries/indices` | `max-age=300, s-maxage=3600, stale-while-revalidate=14400` |
  | `/api/industries/catalog`、`/members` | `max-age=300, s-maxage=3600, stale-while-revalidate=86400` |
  | `/api/stocks`、`/bundles`、`/portfolio/series`、`/holdings`、`/{code}/bundle` | `max-age=120, s-maxage=600, stale-while-revalidate=3600` |
  | `/api/stocks/{code}/kline` | `max-age=60, s-maxage=300, stale-while-revalidate=3600` |
  | `/api/stocks/{code}/(financials|shares)` | `max-age=300, s-maxage=3600, stale-while-revalidate=86400` |
  | `/api/stocks/{code}/peers` | `max-age=120, s-maxage=3600, stale-while-revalidate=86400` |
  - 传入 `fresh=1` 时强制返回 `no-store`；上游超时阈值为 `15s`（`504`）。

### 通用 HTTP 状态码
| 状态码 | 含义 | 说明 |
| :--- | :--- | :--- |
| `200` | 成功 | 返回 JSON（`NaN`/`Inf` 清洗为 `null`，日期格式 `YYYY-MM-DD`），启用 GZip 压缩 |
| `400` | 参数错误 | 如 `sort_by` 不在白名单、当前快照缺少该列或 `codes` 超过上限 |
| `401` | 未授权 | 缺失或错误的 `QUANT_API_TOKEN` |
| `404` | 不存在 | 未找到对应的 `thscode` 或行业代码 |
| `422` | 校验失败 | FastAPI 参数类型/范围校验不通过 |
| `503` | 暂忙/未就绪 | DuckDB 写锁冲突或预计算快照尚未生成 |

---

## 2. 端点总览（共 15 个）

| # | 方法与路径 | 鉴权 | 核心用途 |
| :---: | :--- | :---: | :--- |
| 1 | `GET /health` | 否 | 四库与快照文件就绪探活 |
| 2 | `GET /api/overview` | 是 | 行情/三表/股本规模、水位线与最近 10 次同步记录 |
| 3 | `GET /api/stocks` | 是 | A 股目录模糊搜索与交易所/申万行业过滤 |
| 4 | `GET /api/screener` | 是 | 基本面 + 量价 + 多窗口历史分位 + P6-2 多年多因子 + 回报融资比全市场筛选快照（83 列） |
| 5 | `GET /api/market/valuation-overview` | 是 | 全市场宽基 + 31 申万一级 `3Y/5Y/10Y/ALL` 估值分位、宽度与周频历史 |
| 6 | `GET /api/stocks/{thscode}/kline` | 是 | 个股前复权 / 后复权 / 不复权日 K 线 |
| 7 | `GET /api/stocks/{thscode}/financials` | 是 | 个股三大财务报表（含单季拆解、PIT 披露日与除权除息事件） |
| 8 | `GET /api/stocks/{thscode}/peers` | 是 | 申万 2021 同行业可比公司查询（支持三级→二级→一级自动降级） |
| 9 | `GET /api/stocks/{thscode}/shares` | 是 | 巨潮官方历史股本变动时间序列（单位：股） |
| 10 | `GET /api/stocks/{thscode}/bundle` | 是 | 个股看板单次聚合包（K 线+双复权因子+三表+历史股本） |
| 11 | `GET /api/stocks/bundles` | 是 | 同业对比批量聚合包（最多 10 只，单次扫描 DuckDB/Parquet） |
| 12 | `GET /api/portfolio/series` | 是 | 组合优化轻量序列（最多 20 只后复权收盘价 + `ALL_A` 基准） |
| 13 | `GET /api/industries/catalog` | 是 | 申万 2021 一/二/三级完整行业树（含成分家数与总市值） |
| 14 | `GET /api/industries/members` | 是 | 指定申万一/二/三级行业成分股列表与核心指标 |
| 15 | `GET /api/industries/indices` | 是 | 2005 至今 31 申万一级流通市值加权全收益指数与 `ALL_A`（含 `compact=1` 预计算 gzip） |
| 16 | `GET /api/holdings` | 是 | 脱敏持仓明细快照（仓位比例、行业/个股分布、区间净值走势、收益率与交易流水；服务端剥离全部绝对金额） |

---

## 3. 核心接口明细

### 3.1 `GET /health`
探活四库文件存在性，无需鉴权。
```json
{
  "status": "ok",
  "market_db_exists": true,
  "financials_db_exists": true,
  "screener_snapshot_exists": true,
  "meta_db_exists": true
}
```

### 3.2 `GET /api/overview`
返回：
- `symbols_count`、`screener_snapshot_rows`
- `daily_kline`: `{ rows, min_date, max_date, adjustment_events_rows }`
- `financials`: `{ income, balance, cashflow }`，各含 `rows`, `symbols`, `min_period_end`, `max_period_end`, `max_report_date`
- `share_capital`: `{ rows, symbols, min_change_date, max_change_date }`
- `watermarks`（`meta.db` 水位线字典）、`recent_runs`（最近 10 条 `sync_runs`）

### 3.3 `GET /api/stocks`
查询参数：`q`、`exchange`（`SH/SZ/BJ`）、`sw_l1`、`sw_l2`、`sw_l3`、`limit`（`1~500`，默认 `50`）、`offset`（默认 `0`）。

### 3.4 `GET /api/screener`（54 基础列 + 6 多窗口分位列 + 19 P6-2 列 + 4 股东回报/融资比列 = 83 列）
数据源：`/root/quant_data/data/parquet/screener_latest_cn.parquet`（每日日线/财报/股本同步完成后由 `app.jobs.build_screener_snapshot` 自动重建）。

**查询参数**：
- 基础过滤：`q`、`exchange`、`sw_l1`、`sw_l2`、`sw_l3`
- 量价：`min_close`/`max_close`、`min_turnover_20d`、`min_pct_1d`/`max_pct_1d`、`min_pct_20d`/`max_pct_20d`、`min_pct_60d`/`max_pct_60d`、`min_pct_250d`/`max_pct_250d`
- 盈利与质量：`min_q_rev_yoy`、`min_q_np_yoy`、`min_gross_margin`、`min_net_margin`、`min_roe`、`max_debt_ratio`、`min_ocf_to_np`、`min_rd_ratio`
- 估值与分位：`min_pe`/`max_pe`、`min_pb`/`max_pb`、`min_ps`/`max_ps`、`min_div_yield`/`max_div_yield`、`min_mkt_cap`/`max_mkt_cap`、`max_pe_pct_3y`/`max_pb_pct_3y`、`max_pe_pct_5y`/`max_pb_pct_5y`、`max_pe_pct_10y`/`max_pb_pct_10y`、`max_pe_pct_all`/`max_pb_pct_all`
- **P6-2 新增过滤（后端自动检测列存在性，旧快照安全跳过）**：
  - `min_roe_5y`（`roe_5y_mean >=`）、`max_roe_std`（`roe_5y_std <=`）
  - `min_ocf_3y`（`ocf_to_np_3y >=`）、`max_ag`（`ag_pct <=`）
  - `min_listed_years`（`listed_years >=`）、`exclude_loss_5y`（`bool`，过滤 `COALESCE(loss_in_5y,0)=0`）
  - `min_div_to_fin_all`（`div_to_fin_all >=`，建议作反抽血门槛 `>=1.0`）、`min_net_sh_yield_5y`（`net_sh_yield_5y_pct >=`，%，主排序指标）、`min_div_to_fin_ann`（`div_to_fin_ann >=`，倍/年）、`min_div_to_fin_5y`（`div_to_fin_5y >=`）
- 排序分页：`sort_by`（白名单见下，默认 `avg_turnover_20d`）、`sort_dir`（`asc`/`desc`）、`limit`（`1~500`）、`offset`（`>=0`）

**54 个基础字段**：
- 标识与行业：`thscode`, `ticker`, `name`, `exchange`, `currency`, `sw_l1_code`, `sw_l1_name`, `sw_l2_code`, `sw_l2_name`, `sw_l3_code`, `sw_l3_name`
- 行情量价：`trade_date`, `close`, `unadj_close`, `volume`, `turnover`, `avg_turnover_20d`, `pct_chg_1d`, `pct_chg_5d`, `pct_chg_20d`, `pct_chg_60d`, `pct_chg_250d`
- 财报元数据：`fiscal_year`, `fiscal_period`, `report_date`, `period_end`
- 盈利与现金流：`q_operating_income`, `q_parent_holder_net_profit`, `ttm_operating_income`, `ttm_parent_holder_net_profit`, `ttm_ocf`, `q_rev_yoy_pct`, `q_np_yoy_pct`, `gross_margin_pct`, `net_margin_pct`, `rd_ratio_pct`, `roe_ttm_pct`, `debt_to_assets_pct`, `cash_to_debt_ratio`, `ocf_to_np_ratio`
- 资产负债存量：`assets_total`, `holder_equity_total`, `cash`, `total_debt`
- 股本与估值分位：`total_shares`, `total_market_cap`, `pe_ttm`, `pb`, `ps_ttm`, `pcf_ttm`, `dps_ttm`, `div_yield_ttm`, `pe_pct_5y`, `pb_pct_5y`

**6 个新增多窗口历史分位字段** *(2005 至今 20 桶全史 PIT + 送转/历史股本对齐，已上线)*：
`pe_pct_3y`, `pb_pct_3y`, `pe_pct_10y`, `pb_pct_10y`, `pe_pct_all`, `pb_pct_all`（均要求窗口内至少 20 个有效交易日样本）

**19 个 P6-2 新增预计算多年因子字段** *(已上线并加入 `_SCREENER_SORT_COLS`)*：
| 字段 | 类型 | 口径说明 |
| :--- | :--- | :--- |
| `roe_ttm_avg_eq` | `double` | TTM 归母净利润 / 两期平均股东权益（%） |
| `roe_5y_mean` | `double` | 近 5 个滚动年度两期平均权益 ROE 均值（≥3 年有效时计算，%） |
| `roe_5y_std` | `double` | 近 5 年年度 ROE 总体标准差 σ（%） |
| `ocf_to_np_3y` | `double` | 近 3 年累计经营现金流 / 累计归母净利润（≥2 年且盈利为正） |
| `fcf_div_cov_3y` | `double` | 近 3 年累计自由现金流 / 现金分红及利息支出（>100 万时计算） |
| `d_cash_3y` | `double` | 近 3 个日历年年度现金分红支付率算术均值（截断 `[0, 2.5]`） |
| `consec_div_years` | `int32` | 近 3 个日历年正现金分红年数（`0~3`） |
| `buyback_yield_1y` | `double` | 近 12 月经送转股校正的净注销回购收益率（%，截断 `[-15, 15]`） |
| `non_core_ratio` | `double` | 非核心损益占利润总额比 `max(0, (利润总额 - (营收 - 营业总成本)) / 利润总额)` |
| `loss_in_5y` | `int32` | 近 5 年是否存在年度亏损或负净资产（`1`/`0`） |
| `listed_years` | `double` | 距首个交易日年数（`ROUND((max_date - first_date)/365.25, 1)`） |
| `fin_years_5y` | `int32` | 近 5 年有效完整年度财报期数（`0~5`） |
| `roa_ttm_pct` | `double` | TTM 归母净利润 / 两期平均总资产（%） |
| `int_cov` | `double` | 利息保障倍数 `(TTM 营业利润 + 利息费用) / 利息费用` |
| `ag_pct` | `double` | 总资产同比增速 `(A_t - A_{t-4}) / A_{t-4}`（%） |
| `ocfa_avg_pct` | `double` | 实证慢变量精确口径 `TTM OCF / 平均总资产`（%） |
| `acc_avg_pct` | `double` | 实证慢变量精确口径 `(TTM 净利润 - TTM OCF) / 平均总资产`（%） |
| `droe_pp` | `double` | 1 阶 ΔROE 同比变化（百分点） |
| `rev_declining_2y` | `int32` | 连续 2 年营业收入负增长超 10% 标记（`1`/`0`） |
| `div_to_fin_all` | `double` | 全史（上市起，取消 2005 截断）累计分红+严格注销回购 / 累计股权融资（倍，上限 `999.0`，`9999.0` 表示零融资；**建议作反抽血门槛 `>=1.0x`**；先 H 后 A / 红筹回 A 标的 `初H股占比 >= 35%` 如中国海油/中国移动采用纯 A 股股东口径 `A股分红+A股回购 ÷ A股融资`） |
| `div_to_fin_ann` | `double` | 年化回报/融资比 `div_to_fin_all / max(1, 统计年数)`（倍/年，辅助参考，受低发行价新股影响） |
| `div_to_fin_5y` | `double` | 近 5 年累计分红+严格注销回购 / 实质股权再融资（剔除仅含微额激励/期权行权 `<1% 市值` 或 `<5% 分红` 的噪音，倍，`9999.0` 表示无实质再融资） |
| `net_sh_yield_5y_pct` | `double` | **近 5 年年均净股东回报率（%）** = `((5Y分红+回购 − 5Y股权再融资) / min(5, 上市年数) / 当前总市值) × 100`，消除低发行价、换股回A与上市年限小分母失真，适合横向排序 |
| `cum_div_all` | `double` | 全史（上市起）累计现金分红 + 严格注销式回购金额（元） |
| `cum_eq_fin_all` | `double` | 全史（上市起）累计股权融资（Clean-Surplus 净资产注入法 + `allotment_price` 配股价交叉校验，兼容 2005 前 IPO 与 A+H 发行，元） |
| `sh_fin_since_yr` | `int32` | 回报/融资比实际起算年份（如 `2001`、`1996`、`2022`） |

**17 个后端预计算 PR-v2 与慢变量衍生列（总计 `103` 列，前端单次请求直出）**：
`is_st`, `is_shell30`, `bm`, `ep_pct`, `ocfa_pct`, `acc_pct`, `slow_score`, `slow_factors`, `pr_track`, `pr_base`, `pr_n`, `pr_star`, `pr_star_util_kr`, `broad_div_yield_pct`, `ocf_ratio_disp`, `pr_severe`, `pr_history_lt_5y`；并新增支持服务端过滤参数 `ex_shell30`、`ex_st`、`ex_bj`、`per_ind`、`min_bm`、`min_ep`、`min_ocfa`、`max_acc`、`min_slow_score`、`pr_track`、`pr_double5`、`pr_util_kr`、`pr_clean_only`、`pr_min5y`、`max_pr_star`、`max_pr_base`、`min_broad_div`、`max_pr_n` 及响应 `meta`（`precomputed_v2`, `mcap_cut30`, `industries`, `universe_count`, `col_count`）。

### 3.5 `GET /api/market/valuation-overview` *(P6-1 新增，v2 抗泡沫加权已上线)*
数据源：`/root/quant_data/data/parquet/market_valuation_overview.json.gz`（随 `build_screener_snapshot` 每日自动重建，内存中按 `mtime_ns` 缓存 `gzip` 原字节直出，支持 `Content-Encoding: gzip`）。

`schema_ver: 2` 新增 `since2016` 窗口（2016-01-01 起现代体制）与 `horizons_adaptive` 抗泡沫加权分位（5 年时间半衰期 + `2007-01..2008-06` / `2014-11..2015-12` 超级泡沫期降权 90% + 上尾 `> med + 2.5 × 1.4826 × MAD` 极端周降权 80%），同时完整保留 `horizons` 原始等权口径。

**响应结构**：
```json
{
  "schema_ver": 2,
  "source": "backend",
  "as_of_date": "2026-12-25",
  "hist_start_date": "2005-01-07",
  "hist_weeks": 1124,
  "available_windows": ["3y", "5y", "since2016", "10y", "all"],
  "adaptive_meta": {
    "regime_cut": "2016-01-01",
    "half_life_years": 5,
    "bubble_periods": [["2007-01-01", "2008-06-30"], ["2014-11-01", "2015-12-31"]],
    "bubble_weight": 0.1,
    "upper_tail_sigma": 2.5,
    "upper_tail_weight": 0.2
  },
  "breadth": {
    "total_valid": 5300,
    "broken_net_count": 480,
    "broken_net_pct": 9.1,
    "pr_valid_count": 3200,
    "pr_hit_count": 180,
    "pr_d5_count": 420,
    "pr_d5_pct": 13.1,
    "pr_build_count": 690,
    "high_div_count": 510,
    "high_div_pct": 9.6,
    "all_a_pr_med": 1.15,
    "all_a_div_med": 1.32
  },
  "broad": [
    {
      "code": "ALL_A_MED",
      "name": "全A等权中位",
      "pe": 26.4,
      "pb": 2.15,
      "div_yield": 1.32,
      "pr_star_med": 1.15,
      "count": 5300,
      "horizons": {
        "3y": { "pe_pct": 52.1, "pb_pct": 44.3, "temp": 48.2 },
        "5y": { "pe_pct": 45.0, "pb_pct": 38.0, "temp": 41.5 },
        "since2016": { "pe_pct": 42.1, "pb_pct": 34.0, "temp": 38.1 },
        "10y": { "pe_pct": 41.2, "pb_pct": 33.8, "temp": 37.5 },
        "all": { "pe_pct": 39.5, "pb_pct": 30.1, "temp": 34.8 }
      },
      "horizons_adaptive": {
        "3y": {}, "5y": {}, "since2016": {}, "10y": {}, "all": {}
      }
    }
  ],
  "industries": [
    {
      "code": "801780.SI",
      "name": "银行",
      "sector_group": "大金融",
      "is_pb_heavy": true,
      "count": 42,
      "total_mcap": 12000000000000.0,
      "pe_med": 5.8,
      "pb_med": 0.56,
      "pe_agg": 5.5,
      "pb_agg": 0.54,
      "div_med": 4.9,
      "roe_med": 9.6,
      "pr_star_med": 0.85,
      "broken_net_count": 38,
      "broken_net_pct": 90.5,
      "pr_hit_count": 2,
      "pr_d5_count": 6,
      "pr_build_count": 12,
      "horizons": { "3y": {}, "5y": {}, "since2016": {}, "10y": {}, "all": {} },
      "horizons_adaptive": { "3y": {}, "5y": {}, "since2016": {}, "10y": {}, "all": {} }
    }
  ],
  "history": {
    "dates": ["2010-01-08", "..."],
    "all_a_pe": [35.2, "..."],
    "all_a_pb": [3.8, "..."],
    "top300_pe": [18.4, "..."],
    "top300_pb": [2.2, "..."],
    "broken_net_pct": [0.5, "..."]
  }
}
```
> 宽基数组包含：`ALL_A_MED`（全 A 等权中位）、`ALL_A_CAP`（全 A 整体法）、`TOP300_CAP`（大盘核心 300）、`DIV_CORE`（高息稳健核心）。金融/周期/地产行业 `temp = 0.25*pe_pct + 0.75*pb_pct`，其余行业 `0.5*pe_pct + 0.5*pb_pct`。

### 3.6 `GET /api/stocks/{thscode}/kline`
查询参数：`adjust`（`forward` / `backward` / `none`，默认 `forward`）、`start`、`end`、`limit`（`1~6000`，默认 `500`）。按日期升序返回。

### 3.7 `GET /api/stocks/{thscode}/financials`
查询参数：`limit`（`1~160`，默认 `40`）。返回 `symbol`（含申万分类及估值快照）、`income_statements[]`、`balance_sheets[]`、`cash_flow_statements[]`（均含单季拆解与 `effective_report_date` PIT 披露日）、`adjustment_events[]`。

### 3.8 `GET /api/stocks/{thscode}/peers`
查询参数：`level`（`l3/l2/l1`，不足 3 家自动向上降级）、`sort_by`（`total_market_cap` / `mkt_cap_proximity` / `avg_turnover_20d`）、`limit`（`1~30`，默认 `12`）、`include_self`（`bool`）。

### 3.9 `GET /api/stocks/{thscode}/shares`
查询参数：`start`、`end`、`limit`（`1~2000`，默认 `200`）。单位统一为**股**，按 `change_date` 降序。

### 3.10 `GET /api/stocks/{thscode}/bundle`
个股看板专用单次聚合包。
- **查询参数**：`kline_limit`（`1~6000`，默认 `1250`）、`fin_limit`（`1~160`，默认 `40`）、`shares_limit`（`1~2000`，默认 `200`）。
- **返回**：`{ symbol, kline_cols: ["date","open","high","low","close","volume","turnover","fwd_factor","bwd_factor"], kline_count, kline_rows, financials, shares }`，前端本地按需解包前/后/不复权 K 线，避免重复请求。

### 3.11 `GET /api/stocks/bundles`
同业对比与筛选二阶段批量聚合接口。
- **查询参数**：`codes`（逗号分隔 `thscode`，最多 **10** 只）、`kline_limit`（`1~6000`，默认 `1250`）、`fin_limit`（`1~160`，默认 `40`）、`shares_limit`（`1~2000`，默认 `200`）。
- **返回**：`{ count, items: { [thscode]: Bundle }, errors: { [thscode]: string } }`。

### 3.12 `GET /api/portfolio/series`
自选组合优化专用轻量接口（返回后复权收盘价序列 + 行业归属 + `ALL_A` 基准，极大降低传输体积）。
- **查询参数**：`codes`（逗号分隔，最多 **20** 只）、`window`（`60d/120d/250d/750d/1250d/2500d/all`，默认 `750d`）、`limit`（`30~6000`，默认 `840`）、`include_benchmark`（`bool`，默认 `true`）。
- **返回**：`{ window, count, benchmark: { code, name, dates, nav }, stocks: { [thscode]: { code, name, sw1, sw2, totalMcap, rows: [[date, bwd_close], ...] } } }`。

### 3.13 `GET /api/industries/catalog`
返回申万 2021 完整三级层级树 `{ l1_count, l1: [{ code, name, count, total_mcap, l2: [{ ..., l3: [...] }] }] }`。

### 3.14 `GET /api/industries/members`
查询参数：`level`（`l1/l2/l3`，默认 `l1`）、`code`（必填，申万代码）、`sort_by`（`total_market_cap` / `avg_turnover_20d` / `div_yield_ttm` / `roe_ttm_pct`）、`limit`（`1~50`，默认 `16`）。

### 3.15 `GET /api/industries/indices`
数据源：`sw_l1_indices_daily.parquet`（2005 至今 **动态 PIT 流通市值链式加权 + 上市满 1 年次新冷静期 + 后复权全收益**，含 31 申万一级与 `ALL_A` 基准）及预计算目录 `sw_indices_precomputed/`。
- **查询参数**：
  - `window`：`60d` / `120d` / `250d` / `750d` / `1250d` / `2500d` / `all`（默认 `all`）
  - `freq`：`daily` / `weekly`（默认 `daily`）
  - `weighting`：`mcap` / `equal`（默认 `mcap`）
  - `compact`：`bool`（默认 `false`；传 `1` 时命中预计算 `.json.gz` 原字节直出，省去 `nav` 数组并返回预计算相关性矩阵与 PCA 结果，显著提速）。

---

## 4. 后端部署同步步骤（P6-1 / P6-2，已于 2026-12-25 同步至 Altare）

后续如有后端更新，通过 Cloudflare Tunnel（`altare-cf`）执行以下步骤：

```bash
# 1. 上传 3 个修改后的后端文件
scp G:\桌面\web3\SSH\backend\app\config.py altare-cf:/root/quant_data/app/config.py
scp G:\桌面\web3\SSH\backend\app\jobs\build_screener_snapshot.py altare-cf:/root/quant_data/app/jobs/build_screener_snapshot.py
scp G:\桌面\web3\SSH\backend\app\api\main.py altare-cf:/root/quant_data/app/api/main.py

# 2. 在服务器上重建 79 列选股快照与大盘估值总览，并重启 API
ssh altare-cf "cd /root/quant_data && PYTHONPATH=/root/quant_data .venv/bin/python -m app.jobs.build_screener_snapshot && /root/quant_data/scripts/stop_services.sh && /root/quant_data/scripts/start_services.sh"
```
