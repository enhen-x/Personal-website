import { esc, fmtNum, fmtMoneyShort } from "./utils.js";
import { STATE } from "./state.js";
import { quarterIndex } from "./valuation-engine.js";

export const FIELD_ZH = {
  fiscal_year: "财年",
  fiscal_period: "季度",
  period_end: "报告期末",
  report_date: "披露日",
  effective_report_date: "PIT生效披露日",
  q_operating_income: "单季营业收入",
  q_operating_costs: "单季营业成本",
  q_operating_profit: "单季营业利润",
  q_net_profit: "单季净利润",
  q_parent_holder_net_profit: "单季归母净利润",
  operating_income: "营业收入(YTD)",
  total_operating_income: "营业总收入(YTD)",
  operating_costs: "营业成本(YTD)",
  operating_expenses: "营业总成本(YTD)",
  sales_fee: "销售费用(YTD)",
  manage_fee: "管理费用(YTD)",
  research_and_development_expenses: "研发费用(YTD)",
  operating_profit: "营业利润(YTD)",
  interest_expenses: "利息费用(YTD)",
  profit_total: "利润总额(YTD)",
  income_tax_expense: "所得税费用(YTD)",
  net_profit: "净利润(YTD)",
  parent_holder_net_profit: "归母净利润(YTD)",
  basic_eps: "基本每股收益",
  rd_expenses: "研发费用(YTD)",
  sale_expenses: "销售费用(YTD)",
  admin_expenses: "管理费用(YTD)",
  finance_expenses: "财务费用(YTD)",
  assets_total: "资产总计",
  total_current_assets: "流动资产合计",
  non_current_nets_total: "非流动资产合计",
  accounts_receivable: "应收账款",
  total_liabilities: "负债合计",
  total_debt: "负债合计",
  holder_equity_total: "股东权益合计",
  parent_holder_equity_total: "归母股东权益",
  cash: "货币资金",
  monetary_fund: "货币资金",
  debt_to_assets_pct: "资产负债率(%)",
  q_act_cash_flow_net: "单季经营现金流净额",
  q_pay_fixed_assets_etc_cash: "单季购建固定资产支付现金",
  act_cash_flow_net: "经营现金流净额(YTD)",
  invest_cash_flow_net: "投资现金流净额(YTD)",
  financing_cash_flow_net: "筹资现金流净额(YTD)",
  finance_cash_flow_net: "筹资现金流净额(YTD)",
  pay_fixed_assets_etc_cash: "购建固定资产支付现金(YTD)",
  pay_dividends_profits_interest_cash: "分红/付息支付现金(YTD)",
  cash_equivalents_net_addition: "现金净增加额(YTD)"
};

export const CORE_COLS = {
  income: [
    "__period__",
    "q_operating_income", "q_operating_costs", "q_operating_profit",
    "q_parent_holder_net_profit", "rd_expenses"
  ],
  balance: [
    "__period__",
    "assets_total", "total_debt", "total_liabilities",
    "holder_equity_total", "cash", "monetary_fund", "debt_to_assets_pct"
  ],
  cashflow: [
    "__period__",
    "q_act_cash_flow_net", "q_pay_fixed_assets_etc_cash",
    "act_cash_flow_net", "invest_cash_flow_net", "finance_cash_flow_net"
  ]
};

const FIELD_SHORT = {
  __period__: "报告期",
  q_operating_income: "单季营收",
  q_operating_costs: "营业成本",
  q_operating_profit: "营业利润",
  q_parent_holder_net_profit: "归母净利",
  rd_expenses: "研发(YTD)",
  assets_total: "总资产",
  total_debt: "总负债",
  total_liabilities: "总负债",
  holder_equity_total: "股东权益",
  cash: "货币资金",
  monetary_fund: "货币资金",
  debt_to_assets_pct: "负债率%",
  q_act_cash_flow_net: "经营(季)",
  q_pay_fixed_assets_etc_cash: "资本开支(季)",
  act_cash_flow_net: "经营(YTD)",
  invest_cash_flow_net: "投资(YTD)",
  finance_cash_flow_net: "筹资(YTD)"
};

export function getActiveStatementRowsAndCols() {
  const fin = STATE.stock.finData;
  const type = STATE.stock.stmtType;
  const rows = type === "income"
    ? (fin?.income_statements || [])
    : (type === "balance" ? (fin?.balance_sheets || []) : (fin?.cash_flow_statements || []));

  if (!rows.length) return { rows: [], cols: [] };

  const allKeys = Array.from(new Set(rows.flatMap(r => Object.keys(r)))).filter(k => k !== "thscode" && k !== "market");
  let cols;
  if (STATE.stock.stmtCols === "core") {
    const preferred = CORE_COLS[type] || [];
    const seenLabels = new Set();
    cols = [];
    for (const k of preferred) {
      if (k === "__period__") {
        cols.push(k);
        seenLabels.add("报告期");
        continue;
      }
      if (!allKeys.includes(k)) continue;
      // Avoid duplicate alias columns (e.g. total_debt + total_liabilities, cash + monetary_fund)
      const shortLbl = FIELD_SHORT[k] || FIELD_ZH[k] || k;
      if (seenLabels.has(shortLbl)) continue;
      seenLabels.add(shortLbl);
      cols.push(k);
    }
    if (cols.length < 4) cols = ["__period__", ...allKeys.filter(k => !["fiscal_year", "fiscal_period", "period_end", "report_date"].includes(k)).slice(0, 5)];
  } else {
    const metaFirst = ["fiscal_year", "fiscal_period", "period_end", "report_date"].filter(k => allKeys.includes(k));
    const rest = allKeys.filter(k => !metaFirst.includes(k));
    cols = [...metaFirst, ...rest];
  }
  return { rows, cols };
}

export function calcStmtChange(curr, prev, isPctMetric) {
  if (curr === null || curr === undefined || curr === "" || prev === null || prev === undefined || prev === "") return null;
  const c = Number(curr);
  const p = Number(prev);
  if (!Number.isFinite(c) || !Number.isFinite(p)) return null;
  if (isPctMetric) {
    return { val: c - p, unit: "pp" };
  }
  if (Math.abs(p) < 1e-9) return null;
  return { val: ((c - p) / Math.abs(p)) * 100, unit: "%" };
}

export function getStandaloneQuarterVal(row, col, rowByQi) {
  if (!row) return null;
  const v = row[col];
  if (v === null || v === undefined || v === "" || typeof v !== "number" || !Number.isFinite(v)) return null;
  const fp = String(row.fiscal_period || "").toUpperCase();
  if (fp === "Q1") return v;
  const qi = quarterIndex(row.fiscal_year, fp);
  if (!qi) return null;
  const prev = rowByQi.get(qi - 1);
  if (!prev || Number(prev.fiscal_year) !== Number(row.fiscal_year)) return null;
  const pv = prev[col];
  if (pv === null || pv === undefined || pv === "" || typeof pv !== "number" || !Number.isFinite(pv)) return null;
  return v - pv;
}

export function formatStmtDeltaHtml(prefix, chg) {
  if (!chg || !Number.isFinite(chg.val)) return `<span class="flat">${prefix}--</span>`;
  const v = chg.val;
  let txt;
  let cls;
  if (chg.unit === "pp") {
    if (Math.abs(v) < 0.005) {
      cls = "flat";
      txt = "0.00pp";
    } else {
      cls = v > 0 ? "up" : "down";
      txt = `${v > 0 ? "+" : ""}${v.toFixed(2)}pp`;
    }
  } else if (Math.abs(v) < 0.05) {
    cls = "flat";
    txt = "0.0%";
  } else if (v > 999) {
    cls = "up";
    txt = ">+999%";
  } else if (v < -999) {
    cls = "down";
    txt = "<-999%";
  } else {
    cls = v > 0 ? "up" : "down";
    txt = `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
  }
  return `<span class="${cls}">${prefix}${txt}</span>`;
}

export function formatStmtDeltaPlain(chg) {
  if (!chg || !Number.isFinite(chg.val)) return "--";
  const v = chg.val;
  const sign = v > 0 ? "+" : "";
  return chg.unit === "pp" ? `${sign}${v.toFixed(2)}pp` : `${sign}${v.toFixed(2)}%`;
}

export function renderStatementTable() {
  const thead = document.getElementById("stmt-thead");
  const tbody = document.getElementById("stmt-tbody");
  tbody.classList.toggle("hide-deltas", !STATE.stock.stmtShowDeltas);
  const { rows, cols } = getActiveStatementRowsAndCols();

  if (!rows.length) {
    thead.innerHTML = "";
    tbody.innerHTML = `<tr><td colspan="8" class="center flat" style="padding:24px;">暂无该报表数据</td></tr>`;
    return;
  }

  const fin = STATE.stock.finData;
  const valFin = STATE.stock.valFinData;
  const type = STATE.stock.stmtType;
  const refArr = type === "income"
    ? [...(valFin?.income_statements || []), ...(fin?.income_statements || [])]
    : (type === "balance"
      ? [...(valFin?.balance_sheets || []), ...(fin?.balance_sheets || [])]
      : [...(valFin?.cash_flow_statements || []), ...(fin?.cash_flow_statements || [])]);
  const rowByQi = new Map();
  for (const item of refArr) {
    const qi = quarterIndex(item.fiscal_year, item.fiscal_period);
    if (qi && !rowByQi.has(qi)) rowByQi.set(qi, item);
  }
  const isCore = STATE.stock.stmtCols === "core";
  const tableEl = thead.closest("table");
  if (tableEl) tableEl.classList.toggle("is-stmt-core", isCore);

  const isFlowStmt = type === "income" || type === "cashflow";
  const META_HIDE_MOBILE = new Set(["period_end", "report_date", "effective_report_date"]);

  thead.innerHTML = `<tr>${cols.map((c, idx) => {
    const isLeft = c === "__period__" || (isCore ? idx === 0 : idx < 4);
    const label = isCore ? (FIELD_SHORT[c] || FIELD_ZH[c] || c) : (FIELD_ZH[c] || c);
    const tip = c === "__period__" ? "报告期（悬停单元格查看报告期末与披露日）" : (FIELD_ZH[c] ? `${FIELD_ZH[c]} (${c})` : c);
    return `<th class="${isLeft ? "left" : ""}${META_HIDE_MOBILE.has(c) ? " stmt-meta-col" : ""}" title="${esc(tip)}">${esc(label)}</th>`;
  }).join("")}</tr>`;

  tbody.innerHTML = rows.map(r => {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    const yoyRow = qi ? rowByQi.get(qi - 4) : null;
    const qoqRow = qi ? rowByQi.get(qi - 1) : null;

    return `
    <tr>
      ${cols.map((c, idx) => {
        if (c === "__period__") {
          const pTxt = `${r.fiscal_year || "--"}${r.fiscal_period || ""}`;
          const disc = r.report_date ? String(r.report_date).slice(5) : (r.period_end ? String(r.period_end).slice(5) : "");
          const tip = `报告期末: ${r.period_end || "--"} | 披露日: ${r.report_date || "--"}`;
          return `<td class="left mono stmt-period-cell" title="${esc(tip)}"><span class="stmt-period-main">${esc(pTxt)}</span>${disc ? `<span class="stmt-period-sub">${esc(disc)}</span>` : ""}</td>`;
        }
        const v = r[c];
        const isLeft = isCore ? idx === 0 : idx < 4;
        const metaCls = META_HIDE_MOBILE.has(c) ? " stmt-meta-col" : "";
        if (v === null || v === undefined || v === "") return `<td class="${isLeft ? "left" : ""}${metaCls} flat">--</td>`;
        if (c === "fiscal_year" || c === "fiscal_period" || c === "period_end" || c === "report_date" || c === "effective_report_date") {
          return `<td class="left mono${metaCls}">${esc(v)}</td>`;
        }
        const isPct = c.endsWith("_pct") || c.includes("ratio");
        if (isPct || typeof v === "number") {
          const mainStr = isPct ? `${fmtNum(v, 2)}%` : fmtMoneyShort(v);
          const yoyChg = calcStmtChange(v, yoyRow ? yoyRow[c] : null, isPct);
          let qoqChg = null;
          if (isFlowStmt && !c.startsWith("q_") && !isPct) {
            const currSq = getStandaloneQuarterVal(r, c, rowByQi);
            const prevSq = getStandaloneQuarterVal(qoqRow, c, rowByQi);
            qoqChg = calcStmtChange(currSq, prevSq, false);
          } else {
            qoqChg = calcStmtChange(v, qoqRow ? qoqRow[c] : null, isPct);
          }
          const titleTxt = `原始值: ${v} | 同比: ${formatStmtDeltaPlain(yoyChg)} | 环比: ${formatStmtDeltaPlain(qoqChg)}`;
          return `<td title="${esc(titleTxt)}"><span class="stmt-main">${esc(mainStr)}</span><span class="stmt-chg">${formatStmtDeltaHtml("同", yoyChg)}<span class="sep">/</span>${formatStmtDeltaHtml("环", qoqChg)}</span></td>`;
        }
        return `<td class="left${metaCls}">${esc(v)}</td>`;
      }).join("")}
    </tr>
  `;
  }).join("");
}
