import { esc, fmtNum, fmtPct, fmtMoneyShort, clsSign, median, clamp } from "./utils.js";
import { STATE } from "./state.js";
import { fetchFinancialsChecked } from "./api.js";
import { quarterIndex, buildSplitMultiplierHelper, computeNetBuybackFromShares } from "./valuation-engine.js";

function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function pickField(obj, keys) {
  if (!obj) return null;
  for (const k of keys) {
    const n = numOrNull(obj[k]);
    if (n !== null) return n;
  }
  return null;
}

function pctYoY(curr, prev) {
  if (curr === null || prev === null || Math.abs(prev) < 1e-6) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function calcStd(arr) {
  const valid = arr.filter(v => v !== null && Number.isFinite(v));
  if (valid.length < 2) return null;
  const mean = valid.reduce((s, v) => s + v, 0) / valid.length;
  const variance = valid.reduce((s, v) => s + (v - mean) ** 2, 0) / valid.length;
  return Math.sqrt(variance);
}

function getFlowStandalone(row, key, byQi) {
  if (!row) return null;
  const v = numOrNull(row[key]);
  if (v === null) return null;
  const fp = String(row.fiscal_period || "").toUpperCase();
  if (fp === "Q1") return v;
  const qi = quarterIndex(row.fiscal_year, fp);
  if (!qi) return null;
  const prev = byQi.get(qi - 1);
  if (!prev || Number(prev.fiscal_year) !== Number(row.fiscal_year)) return null;
  const pv = numOrNull(prev[key]);
  if (pv === null) return null;
  return v - pv;
}

function detectFinancialCompany(finData, latestInc, latestBal) {
  const sw1 = String(finData?.symbol?.sw_l1_name || "");
  const name = String(finData?.symbol?.name || "");
  if (/银行|非银金融|保险|证券/.test(sw1) || /银行|保险|平安|人寿|太保|新华保险|证券|中信建投|东方财富/.test(name)) {
    return true;
  }
  if (latestInc && numOrNull(latestInc.operating_costs) === null && latestBal && numOrNull(latestBal.total_current_assets) === null) {
    return true;
  }
  return false;
}

function detectInsuranceCompany(finData) {
  const sym = finData?.symbol || {};
  const sw1 = String(sym.sw_l1_name || "");
  const sw2 = String(sym.sw_l2_name || "");
  const sw3 = String(sym.sw_l3_name || "");
  const ind = String(sym.industry || "");
  const name = String(sym.name || "");
  const code = String(sym.code || "").toUpperCase();
  if (/保险/.test(sw1 + sw2 + sw3 + ind)) return true;
  if (/保险|中国平安|中国人寿|中国太保|新华保险|中国人保|天茂/.test(name)) return true;
  return ["601318.SH", "601601.SH", "601628.SH", "601336.SH", "601319.SH", "000627.SZ"].includes(code);
}

function classifyInventoryProfile(finData) {
  const sym = finData?.symbol || {};
  const sw1 = String(sym.sw_l1_name || "");
  const sw2 = String(sym.sw_l2_name || "");
  const sw3 = String(sym.sw_l3_name || "");
  const name = String(sym.name || "");
  const sub = sw2 + sw3 + name;
  if (!/非白酒/.test(sw2) && /(?<!非)白酒|黄酒|中药/.test(sub)) {
    return {
      key: "baijiu_aging",
      label: "越陈越香型(白酒/中药)",
      auditHint: "基酒/药材周转天数天然偏长，请结合年报附注区分「半成品基酒蓄水」与「产成品/渠道动销滞销」"
    };
  }
  if (/食品饮料|家用电器|纺织服饰|美容护理|商贸零售|社会服务|轻工制造/.test(sw1)
    || /乳品|食品|调味|零食|啤酒|饮料|服装|家纺|家电|消费电子|化妆品|鞋帽/.test(sub)) {
    return {
      key: "consumer_perishable",
      label: "消费品(保质期/换季敏感)",
      auditHint: "消费品存在保质期或换季跌价风险，务必核查年报附注中「原材料 vs 库存商品(产成品)」结构及存货跌价准备"
    };
  }
  if (/电力设备|汽车|机械设备|电子|基础化工|有色金属|钢铁|煤炭|石油石化|建筑材料|房地产|国防军工|农林牧渔/.test(sw1)) {
    return {
      key: "cyclical_mfg",
      label: "周期/制造/地产",
      auditHint: "请结合行业景气核查附注区分「主动周期补库/原材料」与「下游滞销产成品」"
    };
  }
  return {
    key: "general",
    label: "一般实业",
    auditHint: "请结合附注核查存货构成（原材料/在产品/产成品）及跌价计提"
  };
}

function resolveTotalSharesAsOf(periodEnd, shareData, inc, sym, strictBefore = false) {
  const items = shareData?.items;
  if (Array.isArray(items) && items.length) {
    const valid = items
      .map(it => ({
        date: String(it.change_date || it.announce_date || ""),
        shares: numOrNull(it.total_shares)
      }))
      .filter(it => it.shares !== null && it.shares > 0);
    if (valid.length) {
      if (periodEnd) {
        let bestLe = null;
        for (const it of valid) {
          if (it.date && (strictBefore ? it.date < periodEnd : it.date <= periodEnd)) {
            if (!bestLe || it.date > bestLe.date) bestLe = it;
          }
        }
        if (bestLe) return bestLe.shares;
      }
      let earliest = valid[0];
      for (const it of valid) {
        if (it.date && (!earliest.date || it.date < earliest.date)) earliest = it;
      }
      return earliest.shares;
    }
  }
  const symShares = numOrNull(sym?.total_shares);
  if (symShares !== null && symShares >= 1e6) return symShares;
  const np = numOrNull(inc?.parent_holder_net_profit);
  const eps = numOrNull(inc?.basic_eps);
  if (np !== null && eps !== null && Math.abs(eps) >= 1e-4 && Math.abs(np) > 1e5 && (np * eps) > 0) {
    const est = np / eps;
    if (Number.isFinite(est) && est >= 1e6) return est;
  }
  return null;
}

function calcQuarterCommonDividend(prevPeriodEnd, periodEnd, adjEvents, shares) {
  if (!shares || !Array.isArray(adjEvents) || !adjEvents.length || !periodEnd) return null;
  let startExclusive = prevPeriodEnd || "";
  if (!startExclusive && /^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
    const yr = Number(periodEnd.slice(0, 4));
    const md = periodEnd.slice(5);
    if (md === "03-31") startExclusive = `${yr - 1}-12-31`;
    else if (md === "06-30") startExclusive = `${yr}-03-31`;
    else if (md === "09-30") startExclusive = `${yr}-06-30`;
    else if (md === "12-31") startExclusive = `${yr}-09-30`;
  }
  let totalDiv = 0;
  for (const ev of adjEvents) {
    const exDate = String(ev?.ex_date || "");
    const dps = numOrNull(ev?.dividend_per_share);
    if (!exDate || dps === null || dps <= 0) continue;
    if ((!startExclusive || exDate > startExclusive) && exDate <= periodEnd) {
      totalDiv += dps * shares;
    }
  }
  return totalDiv;
}

/**
 * Build chronological quarterly records combining Income, Balance Sheet, and Cash Flow
 * with standalone-quarter decomposition, TTM rollups, core vs non-core profit attribution,
 * receivable / inventory-proxy buildup metrics, and clean-surplus implied OCI.
 */
export function buildEarningsAuditTimeline(finData, shareData = null) {
  const incRows = finData?.income_statements || [];
  const balRows = finData?.balance_sheets || [];
  const cfRows = finData?.cash_flow_statements || [];
  const invProfile = classifyInventoryProfile(finData);
  if (!incRows.length) {
    return {
      quarters: [],
      isFinancial: false,
      isInsurance: false,
      invProfile,
      hasExactInventory: false,
      hasExactInvestIncome: false,
      hasExactGoodwill: false,
      hasExactImpairment: false,
      hasExactContractLiab: false,
      hasExactOci: false,
      hasExactShortDebt: false
    };
  }

  const incByQi = new Map();
  for (const r of incRows) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !incByQi.has(qi)) incByQi.set(qi, r);
  }
  const balByQi = new Map();
  for (const r of balRows) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !balByQi.has(qi)) balByQi.set(qi, r);
  }
  const cfByQi = new Map();
  for (const r of cfRows) {
    const qi = quarterIndex(r.fiscal_year, r.fiscal_period);
    if (qi && !cfByQi.has(qi)) cfByQi.set(qi, r);
  }

  const allQis = Array.from(incByQi.keys()).sort((a, b) => a - b);
  const latestQi = allQis[allQis.length - 1];
  const isFinancial = detectFinancialCompany(finData, incByQi.get(latestQi), balByQi.get(latestQi));
  const isInsurance = detectInsuranceCompany(finData);

  let hasExactInventory = false;
  let hasExactInvestIncome = false;
  let hasExactGoodwill = false;
  let hasExactImpairment = false;
  let hasExactContractLiab = false;
  let hasExactOci = false;
  let hasExactShortDebt = false;

  const rawQuarters = allQis.map(qi => {
    const inc = incByQi.get(qi);
    const bal = balByQi.get(qi) || null;
    const cf = cfByQi.get(qi) || null;
    const label = `${inc.fiscal_year}${String(inc.fiscal_period || "").toUpperCase()}`;

    const qRev = numOrNull(inc.q_operating_income) ?? getFlowStandalone(inc, "operating_income", incByQi);
    const qCost = numOrNull(inc.q_operating_costs) ?? getFlowStandalone(inc, "operating_costs", incByQi);
    const qOpExp = getFlowStandalone(inc, "operating_expenses", incByQi);
    const qSales = getFlowStandalone(inc, "sales_fee", incByQi);
    const qManage = getFlowStandalone(inc, "manage_fee", incByQi);
    const qRd = getFlowStandalone(inc, "research_and_development_expenses", incByQi)
      ?? getFlowStandalone(inc, "rd_expenses", incByQi);
    const qIntExp = getFlowStandalone(inc, "interest_expenses", incByQi);
    const qOpProf = numOrNull(inc.q_operating_profit) ?? getFlowStandalone(inc, "operating_profit", incByQi);
    const qProfitTotal = getFlowStandalone(inc, "profit_total", incByQi);
    const qTax = getFlowStandalone(inc, "income_tax_expense", incByQi);
    const qNetProfit = numOrNull(inc.q_net_profit) ?? getFlowStandalone(inc, "net_profit", incByQi);
    const qParentNp = numOrNull(inc.q_parent_holder_net_profit) ?? getFlowStandalone(inc, "parent_holder_net_profit", incByQi);

    // Optional explicit investment / fair-value / impairment fields if backend provides them later
    const qExactInv = getFlowStandalone(inc, "invest_income", incByQi) ?? getFlowStandalone(inc, "investment_income", incByQi);
    const qExactFv = getFlowStandalone(inc, "fair_value_change_income", incByQi) ?? getFlowStandalone(inc, "fair_value_change", incByQi);
    if (qExactInv !== null || qExactFv !== null) hasExactInvestIncome = true;
    const qAssetImp = getFlowStandalone(inc, "asset_impairment_loss", incByQi) ?? getFlowStandalone(inc, "assets_impairment_loss", incByQi);
    const qCreditImp = getFlowStandalone(inc, "credit_impairment_loss", incByQi) ?? getFlowStandalone(inc, "credit_impairment", incByQi);
    if (qAssetImp !== null || qCreditImp !== null) hasExactImpairment = true;
    const qExactOci = getFlowStandalone(inc, "other_comprehensive_income", incByQi) ?? getFlowStandalone(inc, "oci", incByQi);
    if (qExactOci !== null) hasExactOci = true;

    // Accounting identity decomposition:
    // Core Operating Profit = operating_income - operating_expenses (excludes invest/FV/subsidy/impairment)
    // Other Operating Net (invest + FV + subsidy + impairment + asset disposal) = operating_profit - coreOp
    // Non-Operating Net = profit_total - operating_profit
    // Total Non-Core Net = profit_total - coreOp
    const qCoreOp = (qRev !== null && qOpExp !== null) ? (qRev - qOpExp) : null;
    const qOtherOpNet = (qOpProf !== null && qCoreOp !== null) ? (qOpProf - qCoreOp) : null;
    const qNonOpNet = (qProfitTotal !== null && qOpProf !== null) ? (qProfitTotal - qOpProf) : null;
    const qNonCoreNet = (qProfitTotal !== null && qCoreOp !== null)
      ? (qProfitTotal - qCoreOp)
      : (qOtherOpNet !== null ? (qOtherOpNet + (qNonOpNet || 0)) : null);

    const qGrossProfit = (!isFinancial && qRev !== null && qCost !== null) ? (qRev - qCost) : null;
    const qGrossMarginPct = (!isFinancial && qGrossProfit !== null && qRev > 0) ? (qGrossProfit / qRev) * 100 : null;
    const qCoreOpMarginPct = (qCoreOp !== null && qRev > 0) ? (qCoreOp / qRev) * 100 : null;
    const qParentSharePct = (qNetProfit !== null && Math.abs(qNetProfit) > 1e5 && qParentNp !== null)
      ? clamp((qParentNp / qNetProfit) * 100, -200, 200)
      : null;

    const qOcf = cf ? (numOrNull(cf.q_act_cash_flow_net) ?? getFlowStandalone(cf, "act_cash_flow_net", cfByQi)) : null;
    const qCapexRaw = cf ? (numOrNull(cf.q_pay_fixed_assets_etc_cash) ?? getFlowStandalone(cf, "pay_fixed_assets_etc_cash", cfByQi)) : null;
    const qCapex = qCapexRaw !== null ? Math.abs(qCapexRaw) : null;
    const qFcf = (qOcf !== null && qCapex !== null) ? (qOcf - qCapex) : null;
    const qInvestCf = cf ? getFlowStandalone(cf, "invest_cash_flow_net", cfByQi) : null;
    const qFinCf = cf ? getFlowStandalone(cf, "financing_cash_flow_net", cfByQi) : null;
    const qDivCash = cf ? getFlowStandalone(cf, "pay_dividends_profits_interest_cash", cfByQi) : null;

    const assetsTotal = bal ? numOrNull(bal.assets_total) : null;
    const curAssets = bal ? numOrNull(bal.total_current_assets) : null;
    const nonCurAssets = bal ? numOrNull(bal.non_current_nets_total) : null;
    const cash = bal ? pickField(bal, ["cash", "monetary_fund"]) : null;
    const ar = bal ? numOrNull(bal.accounts_receivable) : null;
    const exactInv = bal ? pickField(bal, ["inventory", "inventories"]) : null;
    if (exactInv !== null) hasExactInventory = true;
    const exactGoodwill = bal ? pickField(bal, ["goodwill"]) : null;
    if (exactGoodwill !== null) hasExactGoodwill = true;
    const exactContractLiab = bal ? pickField(bal, ["contract_liabilities", "advance_receipts", "advance_from_customers"]) : null;
    if (exactContractLiab !== null) hasExactContractLiab = true;
    const exactShortDebt = bal ? pickField(bal, ["short_term_borrowing", "short_term_debt", "st_borrow"]) : null;
    const exactDue1yDebt = bal ? pickField(bal, ["non_current_liab_due_1y", "non_cur_liab_due_1y"]) : null;
    const shortTermDebtTotal = (exactShortDebt !== null || exactDue1yDebt !== null)
      ? ((exactShortDebt || 0) + (exactDue1yDebt || 0))
      : null;
    if (shortTermDebtTotal !== null) hasExactShortDebt = true;
    const invProxy = (!isFinancial && exactInv !== null)
      ? exactInv
      : ((!isFinancial && curAssets !== null && cash !== null)
        ? Math.max(0, curAssets - cash - (ar || 0))
        : null);
    const exactDebt = bal ? numOrNull(bal.total_debt) : null;
    const totalDebt = bal ? pickField(bal, ["total_debt", "total_liabilities"]) : null;
    const equity = bal ? pickField(bal, ["parent_holder_equity_total", "holder_equity_total"]) : null;
    const totalLiab = bal
      ? (numOrNull(bal.total_liabilities) ?? (assetsTotal !== null && equity !== null ? Math.max(0, assetsTotal - equity) : null))
      : null;
    const nonDebtLiab = (totalLiab !== null && totalDebt !== null) ? Math.max(0, totalLiab - totalDebt) : null;
    const debtRatioPct = bal
      ? (numOrNull(bal.debt_to_assets_pct) ?? (assetsTotal > 0 && totalDebt !== null ? (totalDebt / assetsTotal) * 100 : null))
      : null;
    const cashToDebtPct = (cash !== null && totalDebt > 0) ? (cash / totalDebt) * 100 : null;
    const netCash = (cash !== null && totalDebt !== null) ? (cash - totalDebt) : null;
    const nonDebtLiabPct = (nonDebtLiab !== null && assetsTotal > 1e6) ? clamp((nonDebtLiab / assetsTotal) * 100, 0, 100) : null;
    const equityMultiplier = (assetsTotal !== null && equity > 1e6) ? clamp(assetsTotal / equity, 0.5, 50) : null;

    const ytdTax = numOrNull(inc.income_tax_expense);
    const ytdPt = numOrNull(inc.profit_total);
    const ytdEffTaxPct = (ytdTax !== null && ytdPt > 1e6) ? clamp((ytdTax / ytdPt) * 100, -50, 100) : null;

    return {
      qi,
      fiscalYear: Number(inc.fiscal_year),
      fiscalPeriod: String(inc.fiscal_period || "").toUpperCase(),
      label,
      periodEnd: inc.period_end || "",
      reportDate: inc.report_date || inc.effective_report_date || "",
      effectiveReportDate: inc.effective_report_date || inc.report_date || "",
      qRev, qCost, qOpExp, qSales, qManage, qRd, qIntExp,
      qOpProf, qProfitTotal, qTax, qNetProfit, qParentNp,
      qExactInv, qExactFv, qAssetImp, qCreditImp, qExactOci,
      qCoreOp, qOtherOpNet, qNonOpNet, qNonCoreNet,
      qGrossProfit, qGrossMarginPct, qCoreOpMarginPct, qParentSharePct,
      qOcf, qCapex, qFcf, qInvestCf, qFinCf, qDivCash,
      assetsTotal, curAssets, nonCurAssets, cash, ar,
      exactInv, invProxy,
      exactGoodwill, exactContractLiab, exactShortDebt, exactDue1yDebt, shortTermDebtTotal,
      totalLiab, nonDebtLiab,
      invIsExact: exactInv !== null,
      hasExactDebt: exactDebt !== null,
      totalDebt, equity, debtRatioPct, cashToDebtPct,
      netCash, nonDebtLiabPct, equityMultiplier,
      ytdEffTaxPct,
      ytdProfitTotal: ytdPt,
      ytdCoreOp: (numOrNull(inc.operating_income) !== null && numOrNull(inc.operating_expenses) !== null)
        ? (numOrNull(inc.operating_income) - numOrNull(inc.operating_expenses))
        : null,
      ytdOpProf: numOrNull(inc.operating_profit)
    };
  });

  // Compute 4-quarter rolling TTM values & turnover days (DSO / DIO-proxy)
  const qByQi = new Map(rawQuarters.map(q => [q.qi, q]));
  const splitHelper = buildSplitMultiplierHelper(finData?.adjustment_events || []);
  const sum4 = (qi, field) => {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const item = qByQi.get(qi - k);
      if (!item || item[field] === null || !Number.isFinite(item[field])) return null;
      s += item[field];
    }
    return s;
  };

  for (const q of rawQuarters) {
    q.ttmRev = sum4(q.qi, "qRev");
    q.ttmCost = sum4(q.qi, "qCost");
    q.ttmCoreOp = sum4(q.qi, "qCoreOp");
    q.ttmNonCore = sum4(q.qi, "qNonCoreNet");
    q.ttmProfitTotal = sum4(q.qi, "qProfitTotal");
    q.ttmNetProfit = sum4(q.qi, "qNetProfit");
    q.ttmParentNp = sum4(q.qi, "qParentNp");
    q.ttmOcf = sum4(q.qi, "qOcf");
    q.ttmCapex = sum4(q.qi, "qCapex");
    q.ttmFcf = (q.ttmOcf !== null && q.ttmCapex !== null) ? (q.ttmOcf - q.ttmCapex) : null;
    q.ttmInvestCf = sum4(q.qi, "qInvestCf");
    q.ttmFinCf = sum4(q.qi, "qFinCf");
    q.ttmDivIntCash = sum4(q.qi, "qDivCash");
    q.ttmNonCapexInvOut = (q.ttmInvestCf !== null && q.ttmCapex !== null) ? -(q.ttmInvestCf + q.ttmCapex) : null;
    q.ttmSales = sum4(q.qi, "qSales");
    q.ttmManage = sum4(q.qi, "qManage");
    q.ttmRd = sum4(q.qi, "qRd");
    q.ttmIntExp = sum4(q.qi, "qIntExp");
    q.ttmTax = sum4(q.qi, "qTax");

    q.qSalesRatioPct = (q.qSales !== null && q.qRev > 1e6) ? clamp((q.qSales / q.qRev) * 100, -50, 200) : null;
    q.qManageRatioPct = (q.qManage !== null && q.qRev > 1e6) ? clamp((q.qManage / q.qRev) * 100, -50, 200) : null;
    q.qRdRatioPct = (q.qRd !== null && q.qRev > 1e6) ? clamp((q.qRd / q.qRev) * 100, -50, 200) : null;
    q.qSgaRatioPct = ((q.qSales !== null || q.qManage !== null) && q.qRev > 1e6)
      ? clamp((((q.qSales ?? 0) + (q.qManage ?? 0)) / q.qRev) * 100, -50, 200)
      : null;
    q.ttmSgaRatioPct = ((q.ttmSales !== null || q.ttmManage !== null) && q.ttmRev > 1e6)
      ? clamp((((q.ttmSales ?? 0) + (q.ttmManage ?? 0)) / q.ttmRev) * 100, -50, 200)
      : null;
    q.ttmGrossMarginPct = (!isFinancial && q.ttmRev > 1e6 && q.ttmCost !== null)
      ? clamp(((q.ttmRev - q.ttmCost) / q.ttmRev) * 100, -100, 100)
      : null;
    q.qOpMarginPct = (q.qRev > 1e6 && q.qOpProf !== null) ? clamp((q.qOpProf / q.qRev) * 100, -200, 200) : null;
    q.ttmOpMarginPct = (q.ttmRev > 1e6 && q.ttmProfitTotal !== null) ? clamp((q.ttmProfitTotal / q.ttmRev) * 100, -200, 200) : null;

    q.ttmCashConv = (q.ttmOcf !== null && q.ttmParentNp > 1e6) ? clamp(q.ttmOcf / q.ttmParentNp, -5, 10) : null;
    q.qCashConv = (q.qOcf !== null && q.qParentNp > 1e6) ? clamp(q.qOcf / q.qParentNp, -5, 10) : null;
    q.accrualRatioPct = (q.ttmNetProfit !== null && q.ttmOcf !== null && q.assetsTotal > 1e6)
      ? ((q.ttmNetProfit - q.ttmOcf) / q.assetsTotal) * 100
      : null;
    q.arToRevPct = (!isFinancial && q.ar !== null && q.ttmRev > 1e6) ? (q.ar / q.ttmRev) * 100 : null;
    q.dsoDays = (!isFinancial && q.ar !== null && q.ttmRev > 1e6) ? clamp((q.ar / q.ttmRev) * 365, 0, 999) : null;
    q.invToCostDays = (!isFinancial && q.invProxy !== null && q.ttmCost > 1e6)
      ? clamp((q.invProxy / q.ttmCost) * 365, 0, 2000)
      : ((!isFinancial && q.invProxy !== null && q.ttmRev > 1e6) ? clamp((q.invProxy / q.ttmRev) * 365, 0, 2000) : null);
    q.invToCurAssetsPct = (!isFinancial && q.invProxy !== null && q.curAssets > 1e6)
      ? clamp((q.invProxy / q.curAssets) * 100, 0, 100)
      : null;
    q.cashToShortDebt = (q.cash !== null && q.shortTermDebtTotal > 1e5) ? clamp(q.cash / q.shortTermDebtTotal, 0, 50) : null;
    q.ttmEffTaxPct = (q.ttmTax !== null && q.ttmProfitTotal > 1e6) ? clamp((q.ttmTax / q.ttmProfitTotal) * 100, -50, 100) : q.ytdEffTaxPct;
    q.ttmCapexToOcfPct = (!isFinancial && q.ttmCapex !== null && q.ttmOcf > 1e6)
      ? clamp((q.ttmCapex / q.ttmOcf) * 100, 0, 300)
      : null;
    q.ttmCapexToRevPct = (!isFinancial && q.ttmCapex !== null && q.ttmRev > 1e6)
      ? clamp((q.ttmCapex / q.ttmRev) * 100, 0, 150)
      : null;
    q.ttmEbit = (q.ttmProfitTotal !== null) ? (q.ttmProfitTotal + Math.max(0, q.ttmIntExp || 0)) : null;
    q.interestCoverage = (!isFinancial && q.ttmEbit !== null && q.ttmIntExp > 1e5)
      ? clamp(q.ttmEbit / q.ttmIntExp, -20, 200)
      : null;
    q.workingCapDrain = (q.ttmNetProfit !== null && q.ttmOcf !== null) ? (q.ttmNetProfit - q.ttmOcf) : null;

    // DuPont & capital return metrics (TTM ROE / ROIC / ROA / Net Margin / Asset Turnover)
    const prev4Q = qByQi.get(q.qi - 4) || null;
    const avgEq = (q.equity > 1e6 && prev4Q?.equity > 1e6)
      ? ((q.equity + prev4Q.equity) / 2)
      : (q.equity > 1e6 ? q.equity : null);
    const avgAssets = (q.assetsTotal > 1e6 && prev4Q?.assetsTotal > 1e6)
      ? ((q.assetsTotal + prev4Q.assetsTotal) / 2)
      : (q.assetsTotal > 1e6 ? q.assetsTotal : null);
    q.ttmRoePct = (q.ttmParentNp !== null && avgEq > 1e6)
      ? clamp((q.ttmParentNp / avgEq) * 100, -100, 150)
      : null;
    q.ttmRoaPct = (q.ttmNetProfit !== null && avgAssets > 1e6)
      ? clamp((q.ttmNetProfit / avgAssets) * 100, -50, 80)
      : null;
    q.ttmNetMarginPct = (q.ttmParentNp !== null && q.ttmRev > 1e6)
      ? clamp((q.ttmParentNp / q.ttmRev) * 100, -100, 100)
      : null;
    q.ttmAssetTurnover = (q.ttmRev !== null && avgAssets > 1e6)
      ? clamp(q.ttmRev / avgAssets, 0, 10)
      : null;
    if (!isFinancial && q.ttmEbit !== null && avgEq > 1e6) {
      const effTaxRate = q.ttmEffTaxPct !== null ? clamp(q.ttmEffTaxPct / 100, 0, 0.4) : 0.15;
      const nopat = q.ttmEbit * (1 - effTaxRate);
      const calcIc = (rec) => {
        if (!rec || !(rec.equity > 1e6)) return null;
        const interestDebt = rec.hasExactDebt ? (rec.totalDebt || 0) : (rec.shortTermDebtTotal || 0);
        const rawIc = rec.equity + interestDebt - Math.max(0, (rec.cash || 0) * 0.5);
        return Math.max(rec.equity * 0.5, rawIc);
      };
      const icCurr = calcIc(q);
      const icPrev = calcIc(prev4Q);
      const avgIc = (icCurr > 1e6 && icPrev > 1e6) ? ((icCurr + icPrev) / 2) : icCurr;
      q.ttmRoicPct = (avgIc > 1e6) ? clamp((nopat / avgIc) * 100, -80, 120) : null;
    } else {
      q.ttmRoicPct = null;
    }

    // Clean-surplus Implied OCI = ΔEquity - qNetProfit + CommonDividends(ex-date in quarter)
    const prevQ = qByQi.get(q.qi - 1) || null;
    q.qEquityDelta = (q.equity !== null && prevQ != null && prevQ.equity !== null) ? (q.equity - prevQ.equity) : null;
    const estShares = resolveTotalSharesAsOf(q.periodEnd, shareData, incByQi.get(q.qi), finData?.symbol);
    q.estShares = estShares;
    const bonusMult = splitHelper.getBonusMultAt(q.periodEnd) || 1;
    q.splitAdjShares = (estShares !== null && estShares > 0 && bonusMult > 0) ? (estShares / bonusMult) : null;
    q.qExactCommonDiv = calcQuarterCommonDividend(prevQ?.periodEnd || "", q.periodEnd, finData?.adjustment_events || [], estShares);
    q.qImpliedOci = q.qExactOci !== null
      ? q.qExactOci
      : ((q.qEquityDelta !== null && q.qNetProfit !== null)
        ? (q.qEquityDelta - q.qNetProfit + (q.qExactCommonDiv || 0))
        : null);
    q.qComprehensiveIncome = (q.qNetProfit !== null && q.qImpliedOci !== null)
      ? (q.qNetProfit + q.qImpliedOci)
      : null;
    q.qOciToEquityPct = (q.qImpliedOci !== null && q.equity > 1e6)
      ? (q.qImpliedOci / q.equity) * 100
      : null;
    q.ociIsExact = q.qExactOci !== null;
  }

  for (const q of rawQuarters) {
    q.ttmImpliedOci = sum4(q.qi, "qImpliedOci");
    q.ttmComprehensiveIncome = sum4(q.qi, "qComprehensiveIncome");
    q.ttmCommonDiv = sum4(q.qi, "qExactCommonDiv");
    q.divToFcfPct = (q.ttmCommonDiv !== null && q.ttmFcf > 1e6) ? clamp((q.ttmCommonDiv / q.ttmFcf) * 100, 0, 500) : null;
    q.divToNpPct = (q.ttmCommonDiv !== null && q.ttmParentNp > 1e6) ? clamp((q.ttmCommonDiv / q.ttmParentNp) * 100, 0, 500) : null;
    if (q.ttmIntExp !== null && q.ttmIntExp > 1e5) {
      q.ttmImpliedInt = q.ttmIntExp;
      q.impliedIntIsExact = true;
    } else if (q.ttmDivIntCash !== null && q.ttmCommonDiv !== null) {
      const parentRatio = (q.ttmNetProfit > q.ttmParentNp && q.ttmParentNp > 1e6)
        ? clamp(q.ttmParentNp / q.ttmNetProfit, 0.35, 1.0)
        : 1.0;
      const estTotalDiv = q.ttmCommonDiv / parentRatio;
      q.ttmImpliedInt = Math.max(0, q.ttmDivIntCash - estTotalDiv);
      q.impliedIntIsExact = false;
    } else {
      q.ttmImpliedInt = null;
      q.impliedIntIsExact = false;
    }
    q.cashToAssetsPct = (q.cash !== null && q.assetsTotal > 1e6) ? clamp((q.cash / q.assetsTotal) * 100, 0, 100) : null;
    q.impliedIntToCashPct = (q.ttmImpliedInt !== null && q.cash > 1e6) ? clamp((q.ttmImpliedInt / q.cash) * 100, 0, 200) : null;
  }

  return {
    quarters: rawQuarters,
    isFinancial,
    isInsurance,
    invProfile,
    hasExactInventory,
    hasExactInvestIncome,
    hasExactGoodwill,
    hasExactImpairment,
    hasExactContractLiab,
    hasExactOci,
    hasExactShortDebt
  };
}

function buildAnnualShareholderReturns(finData, shareData, klineUnadj, quarters) {
  const adjEvents = finData?.adjustment_events || [];
  const splitHelper = buildSplitMultiplierHelper(adjEvents);
  const kItems = (klineUnadj?.items || [])
    .filter(b => b && (b.date || b.trade_date) && numOrNull(b.close) > 0)
    .map(b => ({ date: String(b.date || b.trade_date).slice(0, 10), close: Number(b.close) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const yearFirstBar = new Map();
  const yearLastBar = new Map();
  for (const b of kItems) {
    const y = Number(b.date.slice(0, 4));
    if (!Number.isFinite(y)) continue;
    if (!yearFirstBar.has(y)) yearFirstBar.set(y, b);
    yearLastBar.set(y, b);
  }
  const latestBarDate = kItems.length ? kItems[kItems.length - 1].date : "";

  const incByYearQ4 = new Map();
  const latestQByYear = new Map();
  const yearQDivSum = new Map();
  const yearQFcfSum = new Map();
  for (const q of (quarters || [])) {
    const y = q.fiscalYear;
    if (!Number.isFinite(y)) continue;
    const curLatest = latestQByYear.get(y);
    if (!curLatest || q.qi > curLatest.qi) latestQByYear.set(y, q);
    if (q.fiscalPeriod === "Q4") incByYearQ4.set(y, q);
    if (q.qExactCommonDiv !== null && Number.isFinite(q.qExactCommonDiv)) {
      yearQDivSum.set(y, (yearQDivSum.get(y) || 0) + q.qExactCommonDiv);
    }
    if (q.qFcf !== null && Number.isFinite(q.qFcf)) {
      yearQFcfSum.set(y, (yearQFcfSum.get(y) || 0) + q.qFcf);
    }
  }

  const rawIncYtdByYear = new Map();
  const rawEpsYtdByYear = new Map();
  for (const r of (finData?.income_statements || [])) {
    const y = Number(r.fiscal_year);
    const fp = String(r.fiscal_period || "").toUpperCase();
    const np = numOrNull(r.parent_holder_net_profit);
    const eps = numOrNull(r.basic_eps);
    if (Number.isFinite(y) && fp === "Q4") {
      if (np !== null) rawIncYtdByYear.set(y, np);
      if (eps !== null) rawEpsYtdByYear.set(y, eps);
    }
  }

  const eventsByYear = new Map();
  for (const e of adjEvents) {
    if (!e || !e.ex_date) continue;
    const exDate = String(e.ex_date).slice(0, 10);
    const dps = numOrNull(e.dividend_per_share);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exDate) || !(dps > 0)) continue;
    const y = Number(exDate.slice(0, 4));
    if (!eventsByYear.has(y)) eventsByYear.set(y, []);
    eventsByYear.get(y).push({ exDate, dps });
  }

  // Strictly build annual share timeline from real shareData records only (never NP/EPS noisy estimates)
  const realShareRows = (Array.isArray(shareData?.items) ? shareData.items : [])
    .map(it => ({
      date: String(it.change_date || it.announce_date || "").slice(0, 10),
      shares: numOrNull(it.total_shares),
      reason: String(it.change_reason || "")
    }))
    .filter(it => /^\d{4}-\d{2}-\d{2}$/.test(it.date) && it.shares > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const getShareRowAsOf = (dateStr) => {
    let hit = null;
    for (let i = 0; i < realShareRows.length; i++) {
      if (realShareRows[i].date <= dateStr) hit = realShareRows[i];
      else break;
    }
    return hit;
  };

  const yearSet = new Set();
  for (const y of latestQByYear.keys()) yearSet.add(y);
  for (const y of yearLastBar.keys()) yearSet.add(y);
  for (const y of eventsByYear.keys()) yearSet.add(y);
  const years = Array.from(yearSet).filter(y => y >= 1990).sort((a, b) => a - b);
  if (!years.length) return [];

  const maxDataYear = Math.max(
    latestQByYear.size ? Math.max(...latestQByYear.keys()) : 0,
    yearLastBar.size ? Math.max(...yearLastBar.keys()) : 0
  );
  const latestQ = quarters && quarters.length ? quarters[quarters.length - 1] : null;
  const refNowDate = latestBarDate || latestQ?.periodEnd || `${maxDataYear}-12-31`;
  const multNow = splitHelper.getMultAt(refNowDate) || 1;

  const out = [];
  for (const y of years) {
    if (y > maxDataYear) continue;
    const bar = yearLastBar.get(y) || null;
    const prevBar = yearLastBar.get(y - 1) || null;
    const firstBar = yearFirstBar.get(y) || null;
    const qLast = latestQByYear.get(y) || null;
    const isYtd = y === maxDataYear && (
      (bar && Number(bar.date.slice(5, 7)) < 12) ||
      (qLast && qLast.fiscalPeriod !== "Q4")
    );
    const refDate = bar ? bar.date : (qLast?.periodEnd || `${y}-12-31`);
    const multAtYearEnd = splitHelper.getMultAt(refDate) || 1;

    const evs = eventsByYear.get(y) || [];
    let adjDpsYear = 0;
    let fwdDpsYear = 0;
    let divCashFromEvs = 0;
    let hasEvShares = false;
    for (const ev of evs) {
      const mBefore = splitHelper.getMultBefore(ev.exDate) || 1;
      const toYearEndFactor = mBefore > 0 ? (multAtYearEnd / mBefore) : 1;
      adjDpsYear += ev.dps / (toYearEndFactor > 0 ? toYearEndFactor : 1);
      const toNowFactor = mBefore > 0 ? (multNow / mBefore) : 1;
      fwdDpsYear += ev.dps / (toNowFactor > 0 ? toNowFactor : 1);
      const shAtEx = resolveTotalSharesAsOf(ev.exDate, shareData, null, finData?.symbol, true);
      if (shAtEx && shAtEx > 0) {
        divCashFromEvs += ev.dps * shAtEx;
        hasEvShares = true;
      }
    }
    const divCashYear = hasEvShares
      ? divCashFromEvs
      : (evs.length === 0 ? 0 : (yearQDivSum.get(y) ?? null));

    const divYieldPct = (bar && bar.close > 0)
      ? clamp((adjDpsYear / bar.close) * 100, 0, 50)
      : null;

    // Strict calendar-year net buyback / dilution yield using (y-1)-12-31 -> refDate
    let buybackYieldPct = null;
    let buybackNote = "";
    const curShRow = getShareRowAsOf(refDate);
    const prevShRow = getShareRowAsOf(`${y - 1}-12-31`);
    if (curShRow && prevShRow && prevShRow.shares > 0) {
      if (curShRow.date === prevShRow.date) {
        buybackYieldPct = 0;
      } else {
        const prevEndDate = `${y - 1}-12-31`;
        const bPrev = splitHelper.getBonusMultAt(prevEndDate) || 1;
        const bCurr = splitHelper.getBonusMultAt(refDate) || 1;
        let bonusFactor = bPrev > 0 ? (bCurr / bPrev) : 1;
        const between = realShareRows.filter(r => r.date > prevEndDate && r.date <= refDate);
        const reasons = [];
        for (const r of between) {
          if (r.reason && r.reason !== "定期报告" && !reasons.includes(r.reason)) reasons.push(r.reason);
        }
        // Fallback: if share change reason explicitly says pure bonus split while adjustment_events missed it
        if (bonusFactor <= 1.0001 && between.length) {
          let prevS = prevShRow.shares;
          for (const r of between) {
            if (/送股|转增/.test(r.reason) && !/增发|配股|回购|激励|转债/.test(r.reason)) {
              const step = r.shares / prevS;
              if (step >= 1.05 && step <= 10) bonusFactor *= step;
            }
            prevS = r.shares;
          }
        }
        const adjPrev = prevShRow.shares * bonusFactor;
        const rawBb = adjPrev > 0 ? ((adjPrev - curShRow.shares) / adjPrev) * 100 : 0;
        buybackYieldPct = Math.abs(rawBb) < 0.05 ? 0 : clamp(rawBb, -35, 25);
        buybackNote = reasons.slice(0, 2).join("/");
      }
    }

    const shareholderYieldPct = divYieldPct !== null
      ? (divYieldPct + (buybackYieldPct ?? 0))
      : null;

    let annualTsrPct = null;
    const baseBar = prevBar || (firstBar && bar && firstBar.date < bar.date ? firstBar : null);
    if (bar && baseBar && bar.close > 0 && baseBar.close > 0) {
      const mCurr = splitHelper.getMultAt(bar.date) || 1;
      const mBase = splitHelper.getMultAt(baseBar.date) || 1;
      const splitRatio = mBase > 0 ? (mCurr / mBase) : 1;
      const baseAdj = baseBar.close / (splitRatio > 0 ? splitRatio : 1);
      if (baseAdj > 0) {
        annualTsrPct = clamp(((bar.close + adjDpsYear - baseAdj) / baseAdj) * 100, -95, 500);
      }
    }

    const annualNp = rawIncYtdByYear.get(y) ?? incByYearQ4.get(y)?.ttmParentNp ?? qLast?.ttmParentNp ?? null;
    const annualFcf = incByYearQ4.get(y)?.ttmFcf ?? qLast?.ttmFcf ?? (yearQFcfSum.has(y) ? yearQFcfSum.get(y) : null);
    const yearEndEquity = incByYearQ4.get(y)?.equity ?? qLast?.equity ?? null;

    // Forward-adjusted per-share metrics (normalized to latest share split basis so all years are apples-to-apples)
    const toNowFromYearEnd = multAtYearEnd > 0 ? (multNow / multAtYearEnd) : 1;
    const shYearEnd = curShRow?.shares ?? resolveTotalSharesAsOf(refDate, shareData, null, finData?.symbol);
    let fwdEpsYear = null;
    if (annualNp !== null && shYearEnd > 0 && toNowFromYearEnd > 0) {
      fwdEpsYear = (annualNp / shYearEnd) / toNowFromYearEnd;
    } else if (rawEpsYtdByYear.has(y) && toNowFromYearEnd > 0) {
      fwdEpsYear = rawEpsYtdByYear.get(y) / toNowFromYearEnd;
    }
    const fwdFcfPerShare = (annualFcf !== null && shYearEnd > 0 && toNowFromYearEnd > 0)
      ? ((annualFcf / shYearEnd) / toNowFromYearEnd)
      : null;
    const fwdBvpsYear = (yearEndEquity !== null && shYearEnd > 0 && toNowFromYearEnd > 0)
      ? ((yearEndEquity / shYearEnd) / toNowFromYearEnd)
      : null;
    const fwdRetainedEps = (fwdEpsYear !== null) ? (fwdEpsYear - fwdDpsYear) : null;

    const payoutPct = (fwdEpsYear !== null && fwdEpsYear > 1e-4)
      ? clamp((fwdDpsYear / fwdEpsYear) * 100, 0, 300)
      : ((divCashYear !== null && annualNp > 1e6) ? clamp((divCashYear / annualNp) * 100, 0, 300) : null);

    if (fwdEpsYear === null && !(fwdDpsYear > 0) && divYieldPct === null) continue;
    out.push({
      year: y,
      label: isYtd ? `${y}*` : String(y),
      isYtd,
      endDate: refDate,
      endClose: bar?.close ?? null,
      adjDpsYear,
      fwdDpsYear,
      fwdEpsYear,
      fwdRetainedEps,
      fwdFcfPerShare,
      fwdBvpsYear,
      divCashYear,
      divYieldPct,
      buybackYieldPct,
      buybackNote,
      shareholderYieldPct,
      annualTsrPct,
      annualNp,
      payoutPct
    });
  }
  for (let i = 0; i < out.length; i++) {
    const cur = out[i];
    const prev = i > 0 && out[i - 1].year === cur.year - 1 ? out[i - 1] : null;
    cur.epsYoYPct = (prev && prev.fwdEpsYear !== null && Math.abs(prev.fwdEpsYear) > 1e-4 && cur.fwdEpsYear !== null)
      ? ((cur.fwdEpsYear - prev.fwdEpsYear) / Math.abs(prev.fwdEpsYear)) * 100
      : null;
    cur.intrinsicRoePct = (prev && prev.fwdBvpsYear > 1e-4 && cur.fwdBvpsYear !== null)
      ? clamp((((cur.fwdBvpsYear - prev.fwdBvpsYear) + cur.fwdDpsYear) / prev.fwdBvpsYear) * 100, -100, 150)
      : null;
  }
  return out;
}

/**
 * Pure audit engine for a selected quarter (defaults to latest).
 * Returns KPI summary, waterfall bridge items, 8-quarter trend points, and sorted red/yellow/clue/green checks.
 */
export function analyzeEarningsReport(finData, shareData = null, opts = {}) {
  const {
    quarters,
    isFinancial,
    isInsurance,
    invProfile,
    hasExactInventory,
    hasExactInvestIncome,
    hasExactGoodwill,
    hasExactImpairment,
    hasExactContractLiab,
    hasExactOci,
    hasExactShortDebt
  } = buildEarningsAuditTimeline(finData, shareData);
  if (!quarters.length) {
    return { ready: false, isFinancial, isInsurance, quarters: [], checks: [] };
  }

  const byQi = new Map(quarters.map(q => [q.qi, q]));
  let target = quarters[quarters.length - 1];
  if (opts.periodLabel) {
    const match = quarters.find(q => q.label === opts.periodLabel);
    if (match) target = match;
  }

  const yoy = byQi.get(target.qi - 4) || null;
  const qoq = byQi.get(target.qi - 1) || null;

  const targetIdx = quarters.findIndex(q => q.qi === target.qi);
  const recent8 = quarters.slice(Math.max(0, targetIdx - 7), targetIdx + 1);
  const priorSameSeason = [1, 2, 3].map(y => byQi.get(target.qi - 4 * y)).filter(Boolean);
  const priorSameSeason5 = [1, 2, 3, 4, 5].map(y => byQi.get(target.qi - 4 * y)).filter(Boolean);
  const priorSameSeasonAll = quarters.filter(q => q.qi < target.qi && q.fiscalPeriod === target.fiscalPeriod);
  const prior12 = quarters.slice(Math.max(0, targetIdx - 12), targetIdx);

  const seasonalAvg = (field) => {
    const vals = priorSameSeason.map(q => q[field]).filter(v => v !== null && Number.isFinite(v));
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  };

  // Core YoY / QoQ deltas
  const qRevYoY = pctYoY(target.qRev, yoy?.qRev ?? null);
  const qRevQoQ = pctYoY(target.qRev, qoq?.qRev ?? null);
  const qRevVs3y = pctYoY(target.qRev, seasonalAvg("qRev"));
  const qCostYoY = pctYoY(target.qCost, yoy?.qCost ?? null);
  const qCoreOpYoY = pctYoY(target.qCoreOp, yoy?.qCoreOp ?? null);
  const qNpYoY = pctYoY(target.qParentNp, yoy?.qParentNp ?? null);
  const qNpQoQ = pctYoY(target.qParentNp, qoq?.qParentNp ?? null);
  const qOcfYoY = pctYoY(target.qOcf, yoy?.qOcf ?? null);
  const qGmYoYPp = (target.qGrossMarginPct !== null && yoy?.qGrossMarginPct !== null)
    ? (target.qGrossMarginPct - yoy.qGrossMarginPct)
    : null;
  const qGmQoQPp = (target.qGrossMarginPct !== null && qoq?.qGrossMarginPct !== null)
    ? (target.qGrossMarginPct - qoq.qGrossMarginPct)
    : null;
  const coreMarginYoYPp = (target.qCoreOpMarginPct !== null && yoy?.qCoreOpMarginPct !== null)
    ? (target.qCoreOpMarginPct - yoy.qCoreOpMarginPct)
    : null;

  // Non-core profit & volatility attribution (key user concern #1)
  const qNonCoreSharePct = (target.qNonCoreNet !== null && target.qProfitTotal !== null)
    ? (Math.abs(target.qNonCoreNet) / Math.max(Math.abs(target.qProfitTotal), Math.abs(target.qCoreOp || 0), 1e6)) * 100
    : null;
  const ttmNonCoreSharePct = (target.ttmNonCore !== null && target.ttmProfitTotal !== null)
    ? (Math.abs(target.ttmNonCore) / Math.max(Math.abs(target.ttmProfitTotal), Math.abs(target.ttmCoreOp || 0), 1e6)) * 100
    : null;

  const dPt = (target.qProfitTotal !== null && yoy?.qProfitTotal !== null) ? (target.qProfitTotal - yoy.qProfitTotal) : null;
  const dCoreOp = (target.qCoreOp !== null && yoy?.qCoreOp !== null) ? (target.qCoreOp - yoy.qCoreOp) : null;
  const dNonCore = (target.qNonCoreNet !== null && yoy?.qNonCoreNet !== null) ? (target.qNonCoreNet - yoy.qNonCoreNet) : null;
  const ptSwingPct = (dPt !== null && yoy?.qProfitTotal !== null && Math.abs(yoy.qProfitTotal) > 1e6)
    ? (Math.abs(dPt) / Math.abs(yoy.qProfitTotal)) * 100
    : null;
  const nonCoreSwingSharePct = (dCoreOp !== null && dNonCore !== null && (Math.abs(dCoreOp) + Math.abs(dNonCore)) > 1e5)
    ? (Math.abs(dNonCore) / (Math.abs(dCoreOp) + Math.abs(dNonCore))) * 100
    : null;
  const stdNonCore8 = calcStd(recent8.map(q => q.qNonCoreNet));
  const stdCoreOp8 = calcStd(recent8.map(q => q.qCoreOp));
  const nonCoreVolRatio = (stdNonCore8 !== null && stdCoreOp8 !== null && stdCoreOp8 > 1e5)
    ? (stdNonCore8 / stdCoreOp8)
    : null;

  // Inventory-proxy & AR buildup metrics (key user concern #2)
  const arYoY = pctYoY(target.ar, yoy?.ar ?? null);
  const ttmRevYoY = pctYoY(target.ttmRev, yoy?.ttmRev ?? null);
  const ttmCostYoY = pctYoY(target.ttmCost, yoy?.ttmCost ?? null);
  const arScissorPp = (arYoY !== null && (ttmRevYoY ?? qRevYoY) !== null)
    ? (arYoY - (ttmRevYoY ?? qRevYoY))
    : null;
  const dsoDelta = (target.dsoDays !== null && yoy?.dsoDays !== null) ? (target.dsoDays - yoy.dsoDays) : null;

  const invYoY = pctYoY(target.invProxy, yoy?.invProxy ?? null);
  const invCostRefYoY = ttmCostYoY ?? qCostYoY ?? ttmRevYoY ?? qRevYoY;
  const invScissorPp = (invYoY !== null && invCostRefYoY !== null) ? (invYoY - invCostRefYoY) : null;
  const dioDelta = (target.invToCostDays !== null && yoy?.invToCostDays !== null)
    ? (target.invToCostDays - yoy.invToCostDays)
    : null;

  // Multi-year inventory drift (2Y / 3Y cumulative scissor + consecutive up-years) & wealth-mgmt filter
  const y1 = yoy;
  const y2 = byQi.get(target.qi - 8) || null;
  const y3 = byQi.get(target.qi - 12) || null;
  const costRef = (q) => (q ? (q.ttmCost > 1e6 ? q.ttmCost : (q.ttmRev > 1e6 ? q.ttmRev : null)) : null);
  const inv2yCumPct = pctYoY(target.invProxy, y2?.invProxy ?? null);
  const cost2yCumPct = pctYoY(costRef(target), costRef(y2));
  const invScissor2y = (inv2yCumPct !== null && cost2yCumPct !== null) ? (inv2yCumPct - cost2yCumPct) : null;
  const dioDelta2y = (target.invToCostDays !== null && y2 != null && y2.invToCostDays !== null)
    ? (target.invToCostDays - y2.invToCostDays)
    : null;

  const inv3yCumPct = pctYoY(target.invProxy, y3?.invProxy ?? null);
  const cost3yCumPct = pctYoY(costRef(target), costRef(y3));
  const invScissor3y = (inv3yCumPct !== null && cost3yCumPct !== null) ? (inv3yCumPct - cost3yCumPct) : null;
  const dioDelta3y = (target.invToCostDays !== null && y3 != null && y3.invToCostDays !== null)
    ? (target.invToCostDays - y3.invToCostDays)
    : null;

  const yearPairs = [[target, y1], [y1, y2], [y2, y3]];
  let consecutiveInvUpYears = 0;
  let streakBroken = false;
  let upYearCount3y = 0;
  for (const [currQ, prevQ] of yearPairs) {
    if (!currQ || !prevQ) {
      streakBroken = true;
      continue;
    }
    const gInv = pctYoY(currQ.invProxy, prevQ.invProxy);
    const gCost = pctYoY(costRef(currQ), costRef(prevQ));
    const sc = (gInv !== null && gCost !== null) ? (gInv - gCost) : null;
    const dd = (currQ.invToCostDays !== null && prevQ.invToCostDays !== null)
      ? (currQ.invToCostDays - prevQ.invToCostDays)
      : null;
    const isUp = gInv !== null && gInv > 3.0 && ((sc !== null && sc >= 3.0) || (dd !== null && dd >= 3.0));
    if (isUp) {
      upYearCount3y++;
      if (!streakBroken) consecutiveInvUpYears++;
    } else {
      streakBroken = true;
    }
  }

  const likelyWealthMgmtProxy = !target.invIsExact
    && target.ttmCashConv !== null && target.ttmCashConv >= 0.88
    && target.ttmNonCapexInvOut !== null && target.ttmNonCapexInvOut > Math.max(5e8, 0.05 * (target.invProxy || 0))
    && (target.cashToDebtPct === null || target.cashToDebtPct >= 40);

  let invRiskLevel = "pass";
  let isMultiYearInvDrift = false;

  // Expense ratios
  const qSalesRatio = (target.qSales !== null && target.qRev > 1e6) ? (target.qSales / target.qRev) * 100 : null;
  const qManageRatio = (target.qManage !== null && target.qRev > 1e6) ? (target.qManage / target.qRev) * 100 : null;
  const qRdRatio = (target.qRd !== null && target.qRev > 1e6) ? (target.qRd / target.qRev) * 100 : null;
  const prevSalesRatio = (yoy?.qSales !== null && yoy?.qRev > 1e6) ? (yoy.qSales / yoy.qRev) * 100 : null;
  const prevManageRatio = (yoy?.qManage !== null && yoy?.qRev > 1e6) ? (yoy.qManage / yoy.qRev) * 100 : null;
  const prevRdRatio = (yoy?.qRd !== null && yoy?.qRev > 1e6) ? (yoy.qRd / yoy.qRev) * 100 : null;
  const sgaNow = (qSalesRatio ?? 0) + (qManageRatio ?? 0);
  const sgaPrev = (prevSalesRatio !== null || prevManageRatio !== null) ? ((prevSalesRatio ?? 0) + (prevManageRatio ?? 0)) : null;
  const sgaYoYPp = (qSalesRatio !== null || qManageRatio !== null) && sgaPrev !== null ? (sgaNow - sgaPrev) : null;
  const rdYoYPp = (qRdRatio !== null && prevRdRatio !== null) ? (qRdRatio - prevRdRatio) : null;

  // Leverage & Cash
  const debtYoYPp = (target.debtRatioPct !== null && yoy?.debtRatioPct !== null)
    ? (target.debtRatioPct - yoy.debtRatioPct)
    : null;
  const debtYoYPct = pctYoY(target.totalDebt, yoy?.totalDebt ?? null);
  const debt3yPct = pctYoY(target.totalDebt, y3?.totalDebt ?? null);
  const cashToDebtYoYPp = (target.cashToDebtPct !== null && yoy?.cashToDebtPct !== null)
    ? (target.cashToDebtPct - yoy.cashToDebtPct)
    : null;
  const capexYoY = pctYoY(target.ttmCapex, yoy?.ttmCapex ?? null);

  // Minority share & share dilution
  const parentShareYoYPp = (target.qParentSharePct !== null && yoy?.qParentSharePct !== null)
    ? (target.qParentSharePct - yoy.qParentSharePct)
    : null;
  const shareDiluteInfo = (() => {
    if (!shareData?.items?.length) return { pct: null, splitAdjusted: false };
    const splitHelper = buildSplitMultiplierHelper(finData?.adjustment_events || []);
    const refDate = target.periodEnd || target.reportDate || undefined;
    const bb = computeNetBuybackFromShares(shareData, refDate, splitHelper);
    if (bb && bb.rawPct !== null && Number.isFinite(bb.rawPct)) {
      return {
        pct: -bb.rawPct,
        splitAdjusted: (bb.bonusFactor || 1) > 1.0001
      };
    }
    return { pct: null, splitAdjusted: false };
  })();
  const shareDilute12mPct = shareDiluteInfo.pct;

  // Effective tax rate shift vs 3Y median & 3Y same-season benchmarks for Dual-Anchor Base-Effect Filter
  const histTaxMed = median(prior12.map(q => q.ttmEffTaxPct));
  const taxDeltaPp = (target.ttmEffTaxPct !== null && histTaxMed !== null)
    ? (target.ttmEffTaxPct - histTaxMed)
    : null;

  const qGm3yMed = median(priorSameSeason.map(q => q.qGrossMarginPct));
  const qGmVs3yPp = (target.qGrossMarginPct !== null && qGm3yMed !== null)
    ? (target.qGrossMarginPct - qGm3yMed)
    : null;
  const coreMargin3yMed = median(priorSameSeason.map(q => q.qCoreOpMarginPct));
  const coreMarginVs3yPp = (target.qCoreOpMarginPct !== null && coreMargin3yMed !== null)
    ? (target.qCoreOpMarginPct - coreMargin3yMed)
    : null;
  const sgaOf = (q) => (q && q.qRev > 1e6 && (q.qSales !== null || q.qManage !== null))
    ? (((q.qSales ?? 0) + (q.qManage ?? 0)) / q.qRev) * 100
    : null;
  const sga3yMed = median(priorSameSeason.map(sgaOf));
  const sgaVs3yPp = ((qSalesRatio !== null || qManageRatio !== null) && sga3yMed !== null)
    ? (sgaNow - sga3yMed)
    : null;
  const dio3yMed = median(priorSameSeason.map(q => q.invToCostDays));
  const dio5yMed = median(priorSameSeason5.map(q => q.invToCostDays));
  const dioAllMed = median(priorSameSeasonAll.map(q => q.invToCostDays));
  const dioHistMed = dioAllMed ?? dio5yMed ?? dio3yMed;
  const dioUpperAnchor = (dio3yMed !== null && dioHistMed !== null)
    ? Math.max(dio3yMed, dioHistMed)
    : (dioHistMed ?? dio3yMed);
  const dioVsHistMed = (target.invToCostDays !== null && dioUpperAnchor !== null)
    ? (target.invToCostDays - dioUpperAnchor)
    : null;
  const ttmSgaNow = target.ttmSgaRatioPct;
  const ttmSgaPrev = yoy?.ttmSgaRatioPct ?? null;
  const ttmSgaYoYPp = (ttmSgaNow !== null && ttmSgaPrev !== null) ? (ttmSgaNow - ttmSgaPrev) : null;
  const ttmSga3yMed = median(priorSameSeason.map(q => q.ttmSgaRatioPct));
  const ttmSgaVs3yPp = (ttmSgaNow !== null && ttmSga3yMed !== null) ? (ttmSgaNow - ttmSga3yMed) : null;
  const dso3yMed = median(priorSameSeason.map(q => q.dsoDays));
  const dsoVs3y = (target.dsoDays !== null && dso3yMed !== null)
    ? (target.dsoDays - dso3yMed)
    : null;
  const capex3yMed = median(priorSameSeason.map(q => q.ttmCapex));
  const capexVs3yPct = pctYoY(target.ttmCapex, capex3yMed);
  const pShare3yMed = median(priorSameSeason.map(q => q.qParentSharePct));
  const pShareBaseHigh = yoy != null && yoy.qParentSharePct !== null && yoy.qParentSharePct > 101.0 && pShare3yMed !== null;
  const pShareBaseRef = pShareBaseHigh ? Math.min(100, pShare3yMed) : (yoy?.qParentSharePct ?? null);
  const parentShareEffDeltaPp = (target.qParentSharePct !== null && pShareBaseRef !== null)
    ? (target.qParentSharePct - pShareBaseRef)
    : parentShareYoYPp;

  // Shared IFRS 9/17 OCI-offset & minority denominator-compression helpers
  const insIfrsOciOffset = isInsurance
    && target.qImpliedOci !== null && target.qImpliedOci > 0
    && target.equity > 1e6
    && target.qImpliedOci >= Math.max(0.35 * Math.abs(target.qNetProfit || 0), 0.015 * target.equity)
    && target.qComprehensiveIncome !== null && target.qComprehensiveIncome > 0
    && (target.ttmComprehensiveIncome === null || target.ttmComprehensiveIncome > 0);
  const insCompEqPct = (isInsurance && target.qComprehensiveIncome !== null && target.equity > 1e6)
    ? (target.qComprehensiveIncome / target.equity) * 100
    : null;
  const minNow = (target.qNetProfit !== null && target.qParentNp !== null) ? (target.qNetProfit - target.qParentNp) : null;
  const minPrev = (yoy?.qNetProfit !== null && yoy?.qParentNp !== null) ? (yoy.qNetProfit - yoy.qParentNp) : null;
  const qTotalNpYoY = pctYoY(target.qNetProfit, yoy?.qNetProfit ?? null);
  const ttmParentSharePct = (target.ttmNetProfit > 1e6 && target.ttmParentNp !== null)
    ? (target.ttmParentNp / target.ttmNetProfit) * 100
    : null;
  const prevTtmParentSharePct = (yoy?.ttmNetProfit > 1e6 && yoy?.ttmParentNp !== null)
    ? (yoy.ttmParentNp / yoy.ttmNetProfit) * 100
    : null;
  const ttmParentShareDeltaPp = (ttmParentSharePct !== null && prevTtmParentSharePct !== null)
    ? (ttmParentSharePct - prevTtmParentSharePct)
    : null;

  // ==================== Build 12 Self-Check Rules ====================
  const checks = [];

  // 1. Non-core / Investment Income / FV / Impairment / Implied OCI Volatility Check
  if (isFinancial) {
    const opProfYoY = pctYoY(target.qOpProf, yoy?.qOpProf ?? null);
    const revOpGap = (opProfYoY !== null && qRevYoY !== null) ? Math.abs(opProfYoY - qRevYoY) : null;
    const nonOpShare = (target.qNonOpNet !== null && target.qProfitTotal)
      ? (Math.abs(target.qNonOpNet) / Math.abs(target.qProfitTotal)) * 100
      : null;
    const impOci = target.qImpliedOci;
    const compInc = target.qComprehensiveIncome;
    const ociEqPct = target.qOciToEquityPct;
    const equityScale = target.equity || 0;

    let level = "pass";
    let detail = isInsurance
      ? "保险利润表与净资产隐含 OCI 基本同步，未见剧烈 FVTPL 与 FVOCI/准备金背离。"
      : "金融业投资收益与公允价值变动已直接计入营业收入；营业外收支与隐含 OCI 波动温和。";

    if (target.qNetProfit > 1e6 && compInc !== null && compInc < 0 && equityScale > 1e6 && impOci !== null && impOci <= -0.025 * equityScale) {
      level = "fail";
      detail = `当期账面盈利 ${fmtMoneyShort(target.qNetProfit)}，但净资产端隐含 OCI 大幅回撤 ${fmtMoneyShort(impOci)}（占净资产 ${ociEqPct != null ? ociEqPct.toFixed(1) + "%" : "--"}），真实综合收益转负(${fmtMoneyShort(compInc)})，谨防 FVTPL 收益掩盖 FVOCI 资产或准备金折现率侵蚀净资产。`;
    } else if (impOci !== null && impOci < 0 && target.qNetProfit > 1e6 && equityScale > 1e6 && Math.abs(impOci) >= Math.max(0.45 * target.qNetProfit, 0.02 * equityScale)) {
      level = "warn";
      detail = `单季净利润 ${fmtMoneyShort(target.qNetProfit)}，但隐含 OCI 回撤 ${fmtMoneyShort(impOci)}，真实综合收益仅 ${fmtMoneyShort(compInc)}，利润表表现强于净资产真实增值。`;
    } else if (impOci !== null && impOci > 0 && equityScale > 1e6 && impOci >= Math.max(0.35 * Math.abs(target.qNetProfit || 0), 0.015 * equityScale) && (target.qNetProfit <= 0 || (qNpYoY !== null && qNpYoY <= -20))) {
      level = "warn";
      detail = `单季净利润(${fmtMoneyShort(target.qNetProfit)})受利润表投资/公允价值(FVTPL)波动压低，但净资产在派息(${fmtMoneyShort(target.qExactCommonDiv || 0)})后仍隐含 OCI 浮盈 +${fmtMoneyShort(impOci)}，真实综合收益约 ${fmtMoneyShort(compInc)}，利润表与资产负债表显著背离（详见下方「利润隐藏/蓄水池线索」）。`;
    } else if (nonOpShare !== null && nonOpShare >= 10) {
      level = "warn";
      detail = `单季营业外净额占利润总额 ${nonOpShare.toFixed(1)}%，建议核查一次性营业外收支。`;
    } else if (revOpGap !== null && revOpGap >= 35) {
      level = "warn";
      detail = `单季营业利润同比(${fmtPct(opProfYoY, 1, true)})与营收同比(${fmtPct(qRevYoY, 1, true)})背离 ${revOpGap.toFixed(0)}pp，可能受信用减值/拨备或投资收益波动驱动，建议核查附注。`;
    }
    checks.push({
      id: "non_core_profit",
      category: "利润真实性",
      title: isInsurance ? "投资损益与表外 OCI 波动" : "非核心损益 / 投资与 OCI 波动",
      level,
      metric: `隐含OCI ${impOci != null ? (impOci > 0 ? "+" : "") + fmtMoneyShort(impOci) : "--"}`,
      benchmark: `综合收益 ${compInc != null ? fmtMoneyShort(compInc) : "--"} · 营业外 ${target.qNonOpNet !== null ? fmtMoneyShort(target.qNonOpNet) : "--"}`,
      detail
    });
  } else {
    const reliesOnNonCore = target.qCoreOp !== null && target.qCoreOp <= 0 && target.qProfitTotal > 0;
    const severeSwing = nonCoreSwingSharePct !== null && nonCoreSwingSharePct >= 60 && (ptSwingPct === null || ptSwingPct >= 15);
    const severeShare = qNonCoreSharePct !== null && qNonCoreSharePct >= 35;
    const warnSwing = nonCoreSwingSharePct !== null && nonCoreSwingSharePct >= 40 && (ptSwingPct === null || ptSwingPct >= 10);
    const warnShare = (qNonCoreSharePct !== null && qNonCoreSharePct >= 20) || (ttmNonCoreSharePct !== null && ttmNonCoreSharePct >= 20);
    const wildVol = nonCoreVolRatio !== null && nonCoreVolRatio >= 0.85 && (qNonCoreSharePct === null || qNonCoreSharePct >= 12);

    const currNonCoreMaterial = qNonCoreSharePct === null || qNonCoreSharePct >= 15;
    const coreScale = Math.max(Math.abs(target.qCoreOp || 0), Math.abs(yoy?.qCoreOp || 0));
    const dNonCoreToCore = (dNonCore !== null && coreScale > 1e6) ? (Math.abs(dNonCore) / coreScale) * 100 : null;

    let level = "pass";
    let baseNote = "";
    if (reliesOnNonCore || severeSwing || severeShare) {
      level = "fail";
    } else if (warnSwing || warnShare || wildVol) {
      level = "warn";
    }

    if ((level === "fail" || level === "warn") && !reliesOnNonCore && !severeShare && !warnShare && !currNonCoreMaterial && qNonCoreSharePct !== null) {
      if (qNonCoreSharePct < 10 && (dNonCoreToCore === null || dNonCoreToCore < 20) && (nonCoreVolRatio === null || nonCoreVolRatio < 0.6)) {
        level = "pass";
        baseNote = `上期非核心基数(${fmtMoneyShort(yoy?.qNonCoreNet)})或主业微变放大了表观波动占比(${nonCoreSwingSharePct != null ? nonCoreSwingSharePct.toFixed(0) + "%" : "--"})，但当期非核心净额仅 ${fmtMoneyShort(target.qNonCoreNet)}（占利润 ${qNonCoreSharePct.toFixed(1)}%），主业盈利清晰。`;
      } else if (level === "fail") {
        level = "warn";
        baseNote = `同比利润波动受上期非核心高基数(${fmtMoneyShort(yoy?.qNonCoreNet)})扰动，但当期自身非核心占比仅 ${qNonCoreSharePct.toFixed(1)}%，非核心污染风险低于表观波动比，已降级为关注。`;
      }
    }

    const basisNote = hasExactInvestIncome ? "精确投资收益/公允价值科目" : "恒等式拆解(投资收益+公允价值+补助+减值+营业外)";
    let detail = "";
    if (baseNote) {
      detail = `${baseNote}（${basisNote}）`;
    } else if (reliesOnNonCore) {
      detail = `主业核心经营利润为负(${fmtMoneyShort(target.qCoreOp)})，完全依靠非核心损益(${fmtMoneyShort(target.qNonCoreNet)})扭亏为盈，盈利含金量存在重大风险（${basisNote}）。`;
    } else if (level === "fail") {
      detail = `单季非核心损益 ${fmtMoneyShort(target.qNonCoreNet)}（占利润比 ${qNonCoreSharePct != null ? qNonCoreSharePct.toFixed(1) + "%" : "--"}），本季利润同比变动中非核心项贡献达 ${nonCoreSwingSharePct != null ? nonCoreSwingSharePct.toFixed(0) + "%" : "--"}，说明利润剧烈波动主要由投资收益/公允价值/政府补助或减值主导，务必核查原报附注！`;
    } else if (level === "warn") {
      detail = `单季非核心损益占利润 ${qNonCoreSharePct != null ? qNonCoreSharePct.toFixed(1) + "%" : "--"}（TTM ${ttmNonCoreSharePct != null ? ttmNonCoreSharePct.toFixed(1) + "%" : "--"}），近 8 季非核心波动/主业波动比 ${nonCoreVolRatio != null ? nonCoreVolRatio.toFixed(2) + "x" : "--"}，需关注投资收益、补贴或减值扰动（${basisNote}）。`;
    } else {
      detail = `单季非核心损益仅占 ${qNonCoreSharePct != null ? qNonCoreSharePct.toFixed(1) + "%" : "--"}，利润增长主要由核心主业经营驱动（${basisNote}）。`;
    }
    checks.push({
      id: "non_core_profit",
      category: "利润真实性",
      title: "非核心损益 / 投资收益波动",
      level,
      metric: `单季 ${fmtMoneyShort(target.qNonCoreNet)} (${qNonCoreSharePct != null ? qNonCoreSharePct.toFixed(1) + "%" : "--"})`,
      benchmark: `波动占比 ${nonCoreSwingSharePct != null ? nonCoreSwingSharePct.toFixed(0) + "%" : "--"} · 8Q波比 ${nonCoreVolRatio != null ? nonCoreVolRatio.toFixed(2) + "x" : "--"}`,
      detail
    });
  }

  // 2. Inventory Buildup, Multi-Year Drift & Consumer/Aging Profile Check (key user concern #2)
  if (isFinancial) {
    checks.push({
      id: "inventory_buildup",
      category: "营运与囤货",
      title: "存货与囤货监控",
      level: "na",
      metric: "金融免算",
      benchmark: "--",
      detail: "银行/保险等金融企业无实业存货科目。"
    });
  } else {
    const invLabel = target.invIsExact ? "存货(精确)" : "存货代理(非现非应收流动资产)";
    const isHighCashDepositProfile = !target.invIsExact
      && target.invToCurAssetsPct !== null && target.invToCurAssetsPct > 75
      && target.qGrossMarginPct !== null && target.qGrossMarginPct > 75
      && target.ttmCashConv !== null && target.ttmCashConv >= 0.90;

    let level = "pass";
    let detail = "";
    const sc1Str = invScissorPp != null ? fmtPct(invScissorPp, 1, true).replace("%", "pp") : "--";
    const sc3Str = invScissor3y != null ? fmtPct(invScissor3y, 1, true).replace("%", "pp") : "--";
    const inv3yNotElevated = invScissor3y !== null && dioDelta3y !== null && invScissor3y <= 3.0 && dioDelta3y <= 3.0;
    const dioWithinHistBand = dioVsHistMed === null || dioVsHistMed <= 6.0;
    const invReboundInNormalBand = inv3yNotElevated && dioWithinHistBand;
    const streakNote = (consecutiveInvUpYears >= 2 && !invReboundInNormalBand) ? ` · 连增${consecutiveInvUpYears}年` : "";

    if (target.invProxy === null) {
      level = "na";
      detail = "资产负债表缺少流动资产或货币资金字段，暂无法测算囤货指标。";
    } else if (isHighCashDepositProfile) {
      level = (invScissorPp !== null && invScissorPp >= 25 && dioDelta !== null && dioDelta >= 30) ? "warn" : "pass";
      detail = `[${invProfile.label}] 当前「${invLabel}」占比高且毛利率 >75%、净现比优异，通常包含财务公司拆出资金/结构性存款等类现金项；1Y/3Y剪刀差 ${sc1Str}/${sc3Str}。${invProfile.auditHint}。`;
    } else {
      const cashDraining = target.ttmCashConv !== null && target.ttmCashConv < 0.85;
      let severe1y = false;
      let warn1y = false;
      let severeMultiYear = false;
      let warnMultiYear = false;

      if (invProfile.key === "consumer_perishable") {
        severeMultiYear = (consecutiveInvUpYears >= 2 && (
          (invScissor2y !== null && invScissor2y >= 22 && (dioDelta2y === null || dioDelta2y >= 15))
          || (invScissor3y !== null && invScissor3y >= 28 && (dioDelta3y === null || dioDelta3y >= 20))
        )) || (invScissor3y !== null && invScissor3y >= 38 && dioDelta3y !== null && dioDelta3y >= 25 && (invScissorPp === null || invScissorPp > -10));
        warnMultiYear = (consecutiveInvUpYears >= 2 && (
          (invScissor2y !== null && invScissor2y >= 10)
          || (dioDelta2y !== null && dioDelta2y >= 10)
        )) || (invScissor3y !== null && invScissor3y >= 18 && dioDelta3y !== null && dioDelta3y >= 15);
        severe1y = (invScissorPp !== null && invScissorPp >= 18 && dioDelta !== null && dioDelta >= 12)
          || (invYoY !== null && invYoY >= 20 && ttmRevYoY !== null && ttmRevYoY <= 5 && cashDraining);
        warn1y = (invScissorPp !== null && invScissorPp >= 10 && (dioDelta === null || dioDelta >= 5))
          || (dioDelta !== null && dioDelta >= 12);
      } else if (invProfile.key === "baijiu_aging") {
        severeMultiYear = ((invScissor3y !== null && invScissor3y >= 65)
          || (consecutiveInvUpYears >= 2 && invYoY !== null && invYoY >= 10 && invScissor3y !== null && invScissor3y >= 50))
          && target.ttmCashConv !== null && target.ttmCashConv < 0.65;
        warnMultiYear = consecutiveInvUpYears >= 2 && ((invScissor2y !== null && invScissor2y >= 20) || (invScissor3y !== null && invScissor3y >= 25));
        severe1y = invYoY !== null && invYoY >= 12 && invScissorPp !== null && invScissorPp >= 30 && target.ttmCashConv !== null && target.ttmCashConv < 0.45;
        warn1y = invScissorPp !== null && invScissorPp >= 20 && (target.ttmCashConv === null || target.ttmCashConv < 0.85);
      } else {
        severeMultiYear = consecutiveInvUpYears >= 2
          && ((invScissor2y !== null && invScissor2y >= 30) || (invScissor3y !== null && invScissor3y >= 40))
          && ((dioDelta2y !== null && dioDelta2y >= 25) || (dioDelta3y !== null && dioDelta3y >= 30));
        warnMultiYear = (consecutiveInvUpYears >= 2 && ((invScissor2y !== null && invScissor2y >= 15) || (dioDelta2y !== null && dioDelta2y >= 15)))
          || (invScissor3y !== null && invScissor3y >= 30 && dioDelta3y !== null && dioDelta3y >= 25 && (invScissorPp === null || invScissorPp > -10));
        severe1y = (invScissorPp !== null && invScissorPp >= 22 && dioDelta !== null && dioDelta >= 15)
          || (invYoY !== null && invYoY >= 25 && ttmRevYoY !== null && ttmRevYoY <= 5 && cashDraining);
        warn1y = (invScissorPp !== null && invScissorPp >= 12 && (dioDelta === null || dioDelta >= 6))
          || (dioDelta !== null && dioDelta >= 15);
      }

      isMultiYearInvDrift = (severeMultiYear || warnMultiYear) && !invReboundInNormalBand;
      if (severe1y || severeMultiYear) level = "fail";
      else if (warn1y || warnMultiYear) level = "warn";

      const dio3Str = dioDelta3y != null ? `${dioDelta3y >= 0 ? "+" : ""}${dioDelta3y.toFixed(0)}天` : "--";
      let reboundNote = "";
      if (invReboundInNormalBand) {
        if (level === "warn" && (invScissorPp === null || invScissorPp < 30) && (dioDelta === null || dioDelta < 20)) {
          level = "pass";
          reboundNote = `（全期同季校准：近 1–2 年回升系前期低谷反弹，3Y 累计剪刀差 ${sc3Str}、3Y 周转 ${dio3Str}，当前周转 ${target.invToCostDays != null ? target.invToCostDays.toFixed(0) + "天" : "--"} 仍处于全期同季中位(${dioHistMed != null ? dioHistMed.toFixed(0) + "天" : "--"})正常波动区间）`;
        } else if (level === "fail" && (invScissorPp === null || invScissorPp < 35) && (dioDelta === null || dioDelta < 25)
          && !(invYoY !== null && invYoY >= 25 && ttmRevYoY !== null && ttmRevYoY <= 5 && cashDraining)) {
          level = "warn";
          reboundNote = `（全期同季校准：单年剪刀差偏高但 3Y 累计 ${sc3Str}、3Y 周转 ${dio3Str} 未突破全期同季中位(${dioHistMed != null ? dioHistMed.toFixed(0) + "天" : "--"})，已降级为关注）`;
        }
      }

      let wealthNote = "";
      if (likelyWealthMgmtProxy && level === "fail") {
        level = "warn";
        wealthNote = `（代理滤镜提示：公司净现比 ${target.ttmCashConv.toFixed(2)}x 优异、非CapEx投资净流出 ${fmtMoneyShort(target.ttmNonCapexInvOut)} 且现金充裕，增幅更可能来自理财/结构性存款而非滞销存货，已降级为关注）`;
      }

      const driftText = isMultiYearInvDrift
        ? (consecutiveInvUpYears >= 2
          ? `呈连年结构性爬坡（连续走高 ${consecutiveInvUpYears} 年 · 3Y累计剪刀差 ${sc3Str}、3Y周转 ${dio3Str}）`
          : `较 3 年前中枢显著抬升（3Y累计剪刀差 ${sc3Str}、3Y周转 ${dio3Str}，近 1 年 ${sc1Str}）`)
        : `1Y同比 ${invYoY != null ? fmtPct(invYoY, 1, true) : "--"} · 3Y累计剪刀差 ${sc3Str}`;

      if (level === "fail") {
        detail = `[${invProfile.label}] ${invLabel}达 ${fmtMoneyShort(target.invProxy)}，${driftText}，显著跑赢产销增速并拖累周转（周转 ${target.invToCostDays != null ? target.invToCostDays.toFixed(0) + "天" : "--"}）。${invProfile.auditHint}。${wealthNote}`;
      } else if (level === "warn") {
        detail = `[${invProfile.label}] ${invLabel}偏快：${driftText}（周转 ${target.invToCostDays != null ? target.invToCostDays.toFixed(0) + "天" : "--"}）。${reboundNote || wealthNote || invProfile.auditHint + "。"}`;
      } else {
        detail = `[${invProfile.label}] ${invLabel}为 ${fmtMoneyShort(target.invProxy)}（${driftText}），周转天数 ${target.invToCostDays != null ? target.invToCostDays.toFixed(0) + "天" : "--"}，与产销规模基本匹配。${reboundNote}`;
      }
    }
    invRiskLevel = level;
    checks.push({
      id: "inventory_buildup",
      category: "营运与囤货",
      title: target.invIsExact ? "存货周转与连年囤货" : "存货代理 / 连年囤货异动",
      level,
      metric: `${fmtMoneyShort(target.invProxy)} (${invYoY != null ? fmtPct(invYoY, 1, true) : "--"})`,
      benchmark: `周转 ${target.invToCostDays != null ? target.invToCostDays.toFixed(0) + "天" : "--"} · 1Y/3Y ${sc1Str}/${sc3Str}${streakNote}`,
      detail
    });
  }

  // 3. Accounts Receivable Channel Stuffing Check
  if (isFinancial || target.ar === null) {
    checks.push({
      id: "ar_stuffing",
      category: "营运与囤货",
      title: "应收账款 / 渠道压货",
      level: "na",
      metric: isFinancial ? "金融免算" : "--",
      benchmark: "--",
      detail: isFinancial ? "金融企业无实业应收账款科目。" : "当期缺失应收账款数据。"
    });
  } else {
    const arPct = target.arToRevPct;
    let level = "pass";
    if ((arPct !== null && arPct >= 15 && ((arScissorPp !== null && arScissorPp >= 20) || (dsoDelta !== null && dsoDelta >= 15)))
      || (arPct !== null && arPct >= 35 && (arScissorPp === null || arScissorPp > 0))) {
      level = "fail";
    } else if ((arPct !== null && arPct >= 8 && ((arScissorPp !== null && arScissorPp >= 12) || (dsoDelta !== null && dsoDelta >= 8)))
      || (arPct !== null && arPct >= 25)) {
      level = "warn";
    }
    const dsoBaseBenign = dsoVs3y !== null && dsoVs3y <= 2.0 && (arScissorPp === null || arScissorPp < 35);
    let arBaseNote = "";
    if (level === "fail" && (arPct === null || arPct < 35) && dsoBaseBenign) {
      level = "warn";
      arBaseNote = `（高基数校准：应收同比剪刀差受去年同期高营收基数放大，但当期 DSO ${target.dsoDays.toFixed(0)}天仍不高于近 3 年同季中位 ${dso3yMed.toFixed(0)}天，已降级为关注）`;
    } else if (level === "warn" && (arPct === null || arPct < 20) && dsoBaseBenign) {
      level = "pass";
      arBaseNote = `（高基数校准：虽同比剪刀差偏高，但当期 DSO ${target.dsoDays.toFixed(0)}天仍不高于近 3 年同季中位 ${dso3yMed.toFixed(0)}天）`;
    }
    const detail = level === "fail"
      ? `应收账款 ${fmtMoneyShort(target.ar)} 占 TTM 营收 ${arPct != null ? arPct.toFixed(1) + "%" : "--"}，应收增速跑赢营收 ${arScissorPp != null ? fmtPct(arScissorPp, 1, true).replace("%", "pp") : "--"}，DSO 同比 ${dsoDelta != null ? (dsoDelta >= 0 ? "+" : "") + dsoDelta.toFixed(0) + "天" : "--"}，高度警惕放宽信用或向渠道压货！`
      : (level === "warn"
        ? `应收占 TTM 营收 ${arPct != null ? arPct.toFixed(1) + "%" : "--"}（DSO ${target.dsoDays != null ? target.dsoDays.toFixed(0) + "天" : "--"}），应收增速略快于营收，建议跟踪后续回款质量。${arBaseNote}`
        : `应收占 TTM 营收 ${arPct != null ? arPct.toFixed(1) + "%" : "--"}，DSO ${target.dsoDays != null ? target.dsoDays.toFixed(0) + "天" : "--"}（同比 ${dsoDelta != null ? (dsoDelta >= 0 ? "+" : "") + dsoDelta.toFixed(0) + "天" : "--"}），回款节奏健康。${arBaseNote}`);
    checks.push({
      id: "ar_stuffing",
      category: "营运与囤货",
      title: "应收账款 / 渠道压货",
      level,
      metric: `${fmtMoneyShort(target.ar)} (占营收 ${arPct != null ? arPct.toFixed(1) + "%" : "--"})`,
      benchmark: `DSO ${target.dsoDays != null ? target.dsoDays.toFixed(0) + "天" : "--"} · 3Y中位 ${dso3yMed != null ? dso3yMed.toFixed(0) + "天" : "--"} · 剪刀差 ${arScissorPp != null ? fmtPct(arScissorPp, 1, true).replace("%", "pp") : "--"}`,
      detail
    });
  }

  // 4. Gross Margin & Core Margin Shift (with 3Y Same-Season Median Dual-Anchor Base Filter)
  if (isFinancial) {
    const coreMarginStr = target.qCoreOpMarginPct != null ? `${target.qCoreOpMarginPct.toFixed(1)}%` : "--";
    let level = "pass";
    if (coreMarginYoYPp !== null && coreMarginYoYPp <= -6) level = "fail";
    else if (coreMarginYoYPp !== null && coreMarginYoYPp <= -3) level = "warn";
    let finBaseNote = "";
    if (level === "fail" && coreMarginVs3yPp !== null && coreMarginVs3yPp >= -1.0 && (coreMarginYoYPp === null || coreMarginYoYPp > -8.0)) {
      level = "warn";
      finBaseNote = `高基数校准：当季营业利润率 ${coreMarginStr} 同比回落 ${coreMarginYoYPp.toFixed(1)}pp，但相对近 3 年同季中位(${coreMargin3yMed.toFixed(1)}%)仅 ${fmtPct(coreMarginVs3yPp, 1, true).replace("%", "pp")}，已降级为关注。`;
    } else if (level === "warn" && coreMarginVs3yPp !== null && coreMarginVs3yPp >= 0 && (coreMarginYoYPp === null || coreMarginYoYPp > -5.0)) {
      level = "pass";
      finBaseNote = `高基数回落：虽低于去年同季高基数(${yoy?.qCoreOpMarginPct != null ? yoy.qCoreOpMarginPct.toFixed(1) + "%" : "--"})，但仍不低于近 3 年同季中位(${coreMargin3yMed.toFixed(1)}%)。`;
    }
    if ((level === "fail" || level === "warn") && isInsurance && insIfrsOciOffset && (insCompEqPct === null || insCompEqPct >= 0.5)) {
      level = "pass";
      finBaseNote = `IFRS 9/17 口径校准：单季利润表营业利润率(${coreMarginStr})受 FVTPL 投资波动与准备金折现率影响回落，但同期表外隐含 OCI 浮盈 +${fmtMoneyShort(target.qImpliedOci)}、真实综合收益达 ${fmtMoneyShort(target.qComprehensiveIncome)}（TTM 综合收益 ${fmtMoneyShort(target.ttmComprehensiveIncome)}），属新准则重分类错配而非主业盈利恶化（详见「投资损益与表外 OCI 波动」）。`;
    }
    checks.push({
      id: "margin_shift",
      category: "盈利能力",
      title: "单季营业利润率异动",
      level,
      metric: coreMarginStr,
      benchmark: `同比 ${coreMarginYoYPp != null ? fmtPct(coreMarginYoYPp, 1, true).replace("%", "pp") : "--"} · 3Y中位 ${coreMargin3yMed != null ? coreMargin3yMed.toFixed(1) + "%" : "--"}`,
      detail: finBaseNote || (level === "pass"
        ? `单季营业利润率 ${coreMarginStr}，同比保持稳定。`
        : (isInsurance
          ? `单季营业利润率同比下滑 ${coreMarginYoYPp.toFixed(1)}pp（较 3Y 同季中位 ${coreMarginVs3yPp != null ? fmtPct(coreMarginVs3yPp, 1, true).replace("%", "pp") : "--"}），且表外隐含 OCI 未形成有效对冲，需关注赔付率上升、准备金折现率或投资端真实亏损。`
          : `单季营业利润率同比下滑 ${coreMarginYoYPp.toFixed(1)}pp（较 3Y 同季中位 ${coreMarginVs3yPp != null ? fmtPct(coreMarginVs3yPp, 1, true).replace("%", "pp") : "--"}），需关注净息差收窄、手续费承压或信用减值加码。`))
    });
  } else {
    let level = "pass";
    if ((qGmYoYPp !== null && qGmYoYPp <= -4.0) || (qGmYoYPp !== null && qGmYoYPp <= -2.5 && qGmQoQPp !== null && qGmQoQPp <= -2.0)) {
      level = "fail";
    } else if ((qGmYoYPp !== null && qGmYoYPp <= -2.0) || (coreMarginYoYPp !== null && coreMarginYoYPp <= -3.5)) {
      level = "warn";
    }
    let gmBaseNote = "";
    if (qGmVs3yPp !== null) {
      const gmStr = target.qGrossMarginPct != null ? target.qGrossMarginPct.toFixed(1) + "%" : "--";
      const y1GmStr = yoy?.qGrossMarginPct != null ? yoy.qGrossMarginPct.toFixed(1) + "%" : "--";
      const medGmStr = qGm3yMed.toFixed(1) + "%";
      if (level === "fail") {
        if (qGmVs3yPp >= -0.5 && (qGmYoYPp === null || qGmYoYPp > -5.5)) {
          level = "pass";
          gmBaseNote = `高基数回落：单季毛利率 ${gmStr} 虽同比去年高基数(${y1GmStr})回落 ${qGmYoYPp != null ? qGmYoYPp.toFixed(1) + "pp" : "--"}，但仍持平/高于近 3 年同季中位(${medGmStr}，${fmtPct(qGmVs3yPp, 1, true).replace("%", "pp")})，未见趋势性恶化。`;
        } else if (qGmVs3yPp > -3.5 && (qGmYoYPp === null || qGmYoYPp > -8.0)) {
          level = "warn";
          gmBaseNote = `高基数放大：单季毛利率 ${gmStr} 同比回落 ${qGmYoYPp != null ? qGmYoYPp.toFixed(1) + "pp" : "--"}，但相对近 3 年同季中位(${medGmStr})变动 ${fmtPct(qGmVs3yPp, 1, true).replace("%", "pp")}，已降级为关注，建议持续跟踪定价权。`;
        }
      } else if (level === "warn") {
        if (qGmVs3yPp >= -0.5 && (coreMarginVs3yPp === null || coreMarginVs3yPp >= -1.5) && (qGmYoYPp === null || qGmYoYPp > -5.0)) {
          level = "pass";
          gmBaseNote = `高基数回落：单季毛利率 ${gmStr} 低于去年同期(${y1GmStr})，但仍持平/高于近 3 年同季中位(${medGmStr}，${fmtPct(qGmVs3yPp, 1, true).replace("%", "pp")})，主业盈利中枢稳健。`;
        }
      }
    }
    const detail = gmBaseNote || (level === "fail"
      ? `单季毛利率 ${target.qGrossMarginPct != null ? target.qGrossMarginPct.toFixed(1) + "%" : "--"}，同比骤降 ${qGmYoYPp != null ? qGmYoYPp.toFixed(1) + "pp" : "--"}（较 3Y 同季中位 ${qGmVs3yPp != null ? fmtPct(qGmVs3yPp, 1, true).replace("%", "pp") : "--"}，环比 ${qGmQoQPp != null ? fmtPct(qGmQoQPp, 1, true).replace("%", "pp") : "--"}），主业定价权或原材料成本承压明显。`
      : (level === "warn"
        ? `单季毛利率同比 ${qGmYoYPp != null ? fmtPct(qGmYoYPp, 1, true).replace("%", "pp") : "--"}（较 3Y 中位 ${qGmVs3yPp != null ? fmtPct(qGmVs3yPp, 1, true).replace("%", "pp") : "--"}），核心经营利润率同比 ${coreMarginYoYPp != null ? fmtPct(coreMarginYoYPp, 1, true).replace("%", "pp") : "--"}，建议关注价格战或成本抬升。`
        : `单季毛利率 ${target.qGrossMarginPct != null ? target.qGrossMarginPct.toFixed(1) + "%" : "--"}（同比 ${qGmYoYPp != null ? fmtPct(qGmYoYPp, 1, true).replace("%", "pp") : "--"} · 3Y中位 ${qGm3yMed != null ? qGm3yMed.toFixed(1) + "%" : "--"}），核心主业盈利能力稳定。`));
    checks.push({
      id: "margin_shift",
      category: "盈利能力",
      title: "单季毛利率与主业利润率",
      level,
      metric: `毛利 ${target.qGrossMarginPct != null ? target.qGrossMarginPct.toFixed(1) + "%" : "--"}`,
      benchmark: `同比 ${qGmYoYPp != null ? fmtPct(qGmYoYPp, 1, true).replace("%", "pp") : "--"} · 3Y中位 ${qGm3yMed != null ? qGm3yMed.toFixed(1) + "%" : "--"}`,
      detail
    });
  }

  // 5. SG&A / R&D Expense Ratio Control
  if (isFinancial || (qSalesRatio === null && qManageRatio === null && qRdRatio === null)) {
    checks.push({
      id: "expense_ratio",
      category: "盈利能力",
      title: "期间费用率控制",
      level: "na",
      metric: isFinancial ? "金融免算" : "--",
      benchmark: "--",
      detail: isFinancial ? "金融企业采用业务及管理费口径，不拆分实业销管研三费。" : "当期缺失三费细分数据。"
    });
  } else {
    let level = "pass";
    if (sgaYoYPp !== null && sgaYoYPp >= 4.0) level = "fail";
    else if (sgaYoYPp !== null && sgaYoYPp >= 2.0) level = "warn";

    let sgaBaseNote = "";
    if (sgaVs3yPp !== null) {
      if (level === "fail" && sgaVs3yPp <= 1.0 && sgaYoYPp < 6.5) {
        level = "warn";
        sgaBaseNote = `低基数回升：去年同期费用率(${sgaPrev.toFixed(1)}%)偏低放大了单年同比，当期 ${sgaNow.toFixed(1)}% 仍接近近 3 年同季中位(${sga3yMed.toFixed(1)}%)，已降级为关注。`;
      } else if (level === "warn" && sgaVs3yPp <= 0.5 && sgaYoYPp < 4.0) {
        level = "pass";
        sgaBaseNote = `低基数回升：虽同比去年(${sgaPrev.toFixed(1)}%)上行 +${sgaYoYPp.toFixed(1)}pp，但当期 ${sgaNow.toFixed(1)}% 仍不高于近 3 年同季中位(${sga3yMed.toFixed(1)}%)。`;
      } else if (sgaYoYPp !== null && sgaYoYPp >= 1.5 && sgaVs3yPp >= 6.0 && level !== "fail") {
        level = "fail";
        const ttmConfirm = ttmSgaNow !== null ? `，滚动 TTM 销+管率已升至 ${ttmSgaNow.toFixed(1)}%` : "";
        sgaBaseNote = `费用率多年持续抬升：当期销+管费用率 ${sgaNow.toFixed(1)}% 较近 3 年同季中位(${sga3yMed.toFixed(1)}%)高出 +${sgaVs3yPp.toFixed(1)}pp，且今年仍在继续上行(${fmtPct(sgaYoYPp, 1, true).replace("%", "pp")})${ttmConfirm}，盈利受营销/管理内卷侵蚀明显。`;
      }
    }

    if (ttmSgaNow !== null && ttmSgaYoYPp !== null) {
      if (level === "fail" && ttmSgaYoYPp <= 1.0 && (ttmSgaVs3yPp === null || ttmSgaVs3yPp <= 1.5) && (sgaYoYPp === null || sgaYoYPp < 12.0)) {
        level = "warn";
        sgaBaseNote = `TTM 校准：单季销+管费用率(${sgaNow.toFixed(1)}%)受单季营收分母或费用节奏放大，但滚动 4 季 TTM 销+管率 ${ttmSgaNow.toFixed(1)}%（同比 ${fmtPct(ttmSgaYoYPp, 1, true).replace("%", "pp")}）总体平稳，已降级为关注。`;
      } else if (level === "warn" && ttmSgaYoYPp <= 0.5 && (ttmSgaVs3yPp === null || ttmSgaVs3yPp <= 0.5) && (sgaVs3yPp === null || sgaVs3yPp <= 2.5)) {
        level = "pass";
        sgaBaseNote = `TTM 校准：单季费用率(${sgaNow.toFixed(1)}%)受淡季分母/季度投放节奏扰动，但全年滚动 TTM 销+管率 ${ttmSgaNow.toFixed(1)}%（同比 ${fmtPct(ttmSgaYoYPp, 1, true).replace("%", "pp")}）保持稳健。`;
      }
    }

    const ttmBench = ttmSgaNow != null ? ` · TTM ${ttmSgaNow.toFixed(1)}%` : "";
    const detail = sgaBaseNote || (level === "pass"
      ? `单季销+管费用率 ${sgaNow.toFixed(1)}%（同比 ${sgaYoYPp != null ? fmtPct(sgaYoYPp, 1, true).replace("%", "pp") : "--"} · 3Y中位 ${sga3yMed != null ? sga3yMed.toFixed(1) + "%" : "--"}${ttmBench}），研发费率 ${qRdRatio != null ? qRdRatio.toFixed(1) + "%" : "--"}（同比 ${rdYoYPp != null ? fmtPct(rdYoYPp, 1, true).replace("%", "pp") : "--"}），费用投放可控。`
      : `单季销售+管理费用率跳升 ${sgaYoYPp.toFixed(1)}pp 至 ${sgaNow.toFixed(1)}%（较 3Y 同季中位 ${sgaVs3yPp != null ? fmtPct(sgaVs3yPp, 1, true).replace("%", "pp") : "--"}${ttmBench}），费用刚性上升挤压主业利润，建议核查是否加大营销内卷或营收失速。`);
    checks.push({
      id: "expense_ratio",
      category: "盈利能力",
      title: "销管研费用率异动",
      level,
      metric: `销+管 ${sgaNow.toFixed(1)}% · 研 ${qRdRatio != null ? qRdRatio.toFixed(1) + "%" : "--"}`,
      benchmark: `同比 ${sgaYoYPp != null ? fmtPct(sgaYoYPp, 1, true).replace("%", "pp") : "--"} · 3Y中位 ${sga3yMed != null ? sga3yMed.toFixed(1) + "%" : "--"}${ttmBench}`,
      detail
    });
  }

  // 6. Cash Conversion & Accrual Quality
  if (isFinancial) {
    checks.push({
      id: "cash_quality",
      category: "现金含金量",
      title: "净现比与应计排雷",
      level: "na",
      metric: "金融免算",
      benchmark: "--",
      detail: "银行/保险经营现金流受存贷款与保费准备金波动主导，不适用实业净现比排雷。"
    });
  } else {
    let level = "pass";
    if ((target.ttmParentNp > 1e6 && target.ttmCashConv !== null && target.ttmCashConv < 0.55)
      || (target.accrualRatioPct !== null && target.accrualRatioPct > 8.0)
      || (target.qParentNp > 1e6 && target.qOcf !== null && target.qOcf < 0 && target.ttmCashConv !== null && target.ttmCashConv < 0.80)) {
      level = "fail";
    } else if ((target.ttmParentNp > 1e6 && target.ttmCashConv !== null && target.ttmCashConv < 0.80)
      || (target.accrualRatioPct !== null && target.accrualRatioPct > 5.0)
      || (target.qParentNp > 1e6 && target.qOcf !== null && target.qOcf < 0)) {
      level = "warn";
    }
    const detail = level === "fail"
      ? `TTM 净现比仅 ${target.ttmCashConv != null ? target.ttmCashConv.toFixed(2) + "x" : "--"}，应计比率 ${target.accrualRatioPct != null ? fmtPct(target.accrualRatioPct, 1, true) : "--"}，账面盈利未能转化为经营现金流入，纸面利润风险高！`
      : (level === "warn"
        ? `单季净现比 ${target.qCashConv != null ? target.qCashConv.toFixed(2) + "x" : "--"}，TTM 净现比 ${target.ttmCashConv != null ? target.ttmCashConv.toFixed(2) + "x" : "--"}，现金回笼偏弱，需结合应收与存货变动核查。`
        : `TTM 净现比 ${target.ttmCashConv != null ? target.ttmCashConv.toFixed(2) + "x" : "--"}，应计比率 ${target.accrualRatioPct != null ? fmtPct(target.accrualRatioPct, 1, true) : "--"}，利润现金含量扎实。`);
    checks.push({
      id: "cash_quality",
      category: "现金含金量",
      title: "盈利现金含金量 (净现比/应计)",
      level,
      metric: `TTM净现比 ${target.ttmCashConv != null ? target.ttmCashConv.toFixed(2) + "x" : "--"}`,
      benchmark: `单季 ${target.qCashConv != null ? target.qCashConv.toFixed(2) + "x" : "--"} · 应计 ${target.accrualRatioPct != null ? fmtPct(target.accrualRatioPct, 1, true) : "--"}`,
      detail
    });
  }

  // 7. CapEx Expansion & Free Cash Flow Pressure
  if (isFinancial) {
    checks.push({
      id: "capex_fcf",
      category: "现金含金量",
      title: "资本开支与自由现金流",
      level: "na",
      metric: "金融免算",
      benchmark: "--",
      detail: "金融企业不适用实业 CapEx / FCF 口径。"
    });
  } else {
    let level = "pass";
    let capexLowBaseNote = "";
    if (target.ttmFcf !== null && target.ttmFcf < 0 && (capexYoY === null || capexYoY > 15)) {
      if (capexYoY !== null && capexVs3yPct !== null && capexVs3yPct <= 5.0) {
        level = "warn";
        capexLowBaseNote = `（低基数校准：TTM FCF 为负但 CapEx 同比高增(+${capexYoY.toFixed(1)}%)系去年低基数，当前投入 ${fmtMoneyShort(target.ttmCapex)} 未显著超出近 3 年同季中位 ${fmtMoneyShort(capex3yMed)}，已降级为关注）`;
      } else {
        level = "fail";
      }
    } else if ((target.ttmFcf !== null && target.ttmFcf < 0) || (target.ttmCapexToOcfPct !== null && target.ttmCapexToOcfPct > 75)) {
      level = "warn";
    }
    const detail = level === "fail"
      ? `TTM 自由现金流为负 (${fmtMoneyShort(target.ttmFcf)}) 且资本开支同比 ${capexYoY != null ? fmtPct(capexYoY, 1, true) : "--"}，正处于高强度烧钱扩产阶段，需警惕产能过剩与融资需求。`
      : (level === "warn"
        ? `TTM CapEx 占 OCF 达 ${target.ttmCapexToOcfPct != null ? target.ttmCapexToOcfPct.toFixed(0) + "%" : "--"}，TTM FCF 为 ${fmtMoneyShort(target.ttmFcf)}，资本开支消耗较大。${capexLowBaseNote}`
        : `TTM 自由现金流 ${fmtMoneyShort(target.ttmFcf)}，CapEx/OCF ${target.ttmCapexToOcfPct != null ? target.ttmCapexToOcfPct.toFixed(0) + "%" : "--"}，造血覆盖资本开支游刃有余。`);
    checks.push({
      id: "capex_fcf",
      category: "现金含金量",
      title: "资本开支与 FCF 造血压力",
      level,
      metric: `TTM FCF ${fmtMoneyShort(target.ttmFcf)}`,
      benchmark: `CapEx/OCF ${target.ttmCapexToOcfPct != null ? target.ttmCapexToOcfPct.toFixed(0) + "%" : "--"} · 同比 ${capexYoY != null ? fmtPct(capexYoY, 1, true) : "--"}`,
      detail
    });
  }

  // 8. Leverage, Short-Term Debt, Inventory × Debt Resonance & Cash-Debt Double-High
  if (isFinancial) {
    let level = "pass";
    if (debtYoYPp !== null && debtYoYPp >= 2.5) level = "warn";
    checks.push({
      id: "leverage_cash",
      category: "财务安全",
      title: "资产负债率变动",
      level,
      metric: target.debtRatioPct != null ? `${target.debtRatioPct.toFixed(1)}%` : "--",
      benchmark: `同比 ${debtYoYPp != null ? fmtPct(debtYoYPp, 1, true).replace("%", "pp") : "--"}`,
      detail: `金融业天然高负债，重点关注资本充足率与负债率边际变化（同比 ${debtYoYPp != null ? fmtPct(debtYoYPp, 1, true).replace("%", "pp") : "--"}）。`
    });
  } else {
    let level = "pass";
    const baseFail = (target.debtRatioPct !== null && target.debtRatioPct >= 75 && (target.cashToDebtPct === null || target.cashToDebtPct < 15))
      || (debtYoYPp !== null && debtYoYPp >= 6.0 && (cashToDebtYoYPp !== null && cashToDebtYoYPp < -3))
      || (target.interestCoverage !== null && target.interestCoverage < 2.0)
      || (target.cashToShortDebt !== null && target.cashToShortDebt < 0.6);
    const baseWarn = (debtYoYPp !== null && debtYoYPp >= 3.5 && (target.debtRatioPct === null || target.debtRatioPct >= 45 || (target.cashToDebtPct !== null && target.cashToDebtPct < 100)))
      || (cashToDebtYoYPp !== null && cashToDebtYoYPp <= -12 && (target.cashToDebtPct === null || target.cashToDebtPct < 60))
      || (target.interestCoverage !== null && target.interestCoverage < 4.0)
      || (target.cashToShortDebt !== null && target.cashToShortDebt < 1.0);

    const invHasRisk = (invRiskLevel === "fail" || invRiskLevel === "warn" || isMultiYearInvDrift) && !likelyWealthMgmtProxy;
    const hasDebtBurden = target.debtRatioPct !== null && target.debtRatioPct >= 45
      && (target.cashToDebtPct === null || target.cashToDebtPct < 55);
    const debtRisingOrTight = hasDebtBurden && (
      (target.ttmFcf !== null && target.ttmFcf < 0 && target.ttmFinCf !== null && target.ttmFinCf > 1e6)
      || (target.debtRatioPct >= 60 && target.cashToDebtPct !== null && target.cashToDebtPct < 15)
      || (debtYoYPct !== null && debtYoYPct >= 8 && (
        (target.ttmFinCf !== null && target.ttmFinCf > 1e6)
        || (target.impliedIntToCashPct !== null && target.impliedIntToCashPct >= 3.0 && (target.cashToDebtPct === null || target.cashToDebtPct < 35))
      ))
    );
    const invDebtResonance = invHasRisk && debtRisingOrTight;
    const invDebtFail = invDebtResonance && invRiskLevel === "fail" && (
      (target.cashToDebtPct !== null && target.cashToDebtPct < 15 && target.debtRatioPct !== null && target.debtRatioPct >= 65)
      || (target.ttmFcf !== null && target.ttmFcf < 0 && target.ttmFinCf !== null && target.ttmFinCf > 1e6 && (target.cashToDebtPct === null || target.cashToDebtPct < 40))
    );

    const minorityClean = target.impliedIntIsExact || target.qParentSharePct === null || target.qParentSharePct >= 75;
    const cashDebtDoubleHigh = minorityClean
      && target.cashToAssetsPct !== null && target.cashToAssetsPct >= 15
      && target.debtRatioPct !== null && target.debtRatioPct >= 50
      && target.impliedIntToCashPct !== null && target.impliedIntToCashPct >= 5.0
      && (
        (target.ttmFinCf !== null && target.ttmFinCf > 1e6)
        || (debtYoYPct !== null && debtYoYPct >= 8)
        || (target.ttmImpliedInt !== null && target.ttmParentNp > 1e6 && target.ttmImpliedInt >= 0.25 * target.ttmParentNp)
      );
    const doubleHighFail = cashDebtDoubleHigh && target.impliedIntToCashPct >= 10.0 && target.ttmFinCf !== null && target.ttmFinCf > 1e6;

    if (baseFail || invDebtFail || doubleHighFail) level = "fail";
    else if (baseWarn || invDebtResonance || cashDebtDoubleHigh) level = "warn";

    const resonanceNotes = [];
    if (invDebtResonance) {
      resonanceNotes.push(`存货×债务联动：存货持续偏快的同时总负债同比 ${debtYoYPct != null ? fmtPct(debtYoYPct, 1, true) : "--"} / TTM筹资 ${fmtMoneyShort(target.ttmFinCf)} / 现金负债比仅 ${target.cashToDebtPct != null ? target.cashToDebtPct.toFixed(1) + "%" : "--"}，需警惕「卖不动靠借债囤货」或资金链承压`);
    }
    if (cashDebtDoubleHigh) {
      resonanceNotes.push(`存贷双高代理：账面货币资金占总资产 ${target.cashToAssetsPct.toFixed(1)}% 但资产负债率达 ${target.debtRatioPct.toFixed(1)}%，年化付息${target.impliedIntIsExact ? "" : "代理"}达 ${fmtMoneyShort(target.ttmImpliedInt)}（占现金 ${target.impliedIntToCashPct.toFixed(1)}%），警惕货币资金受限或真实流动性虚胖`);
    }
    const shortDebtNote = hasExactShortDebt
      ? `现金短债比 ${target.cashToShortDebt != null ? target.cashToShortDebt.toFixed(2) + "x" : "--"}`
      : "当前未拆分短期借款明细，已采用总负债+现金负债比+隐含付息/筹资流代理";

    const detail = level === "fail"
      ? `资产负债率 ${target.debtRatioPct != null ? target.debtRatioPct.toFixed(1) + "%" : "--"}（同比 ${debtYoYPp != null ? fmtPct(debtYoYPp, 1, true).replace("%", "pp") : "--"}），货币资金/总负债 ${target.cashToDebtPct != null ? target.cashToDebtPct.toFixed(1) + "%" : "--"}。${resonanceNotes.join("；") || `利息保障 ${target.interestCoverage != null ? target.interestCoverage.toFixed(1) + "x" : "--"}，偿债安全垫偏薄！`}（${shortDebtNote}）`
      : (level === "warn"
        ? `${resonanceNotes.join("；") || `负债率同比 ${debtYoYPp != null ? fmtPct(debtYoYPp, 1, true).replace("%", "pp") : "--"} 或现金负债比明显回落（${cashToDebtYoYPp != null ? fmtPct(cashToDebtYoYPp, 1, true).replace("%", "pp") : "--"}），需留意融资与资金链节奏。`}（${shortDebtNote}）`
        : `资产负债率 ${target.debtRatioPct != null ? target.debtRatioPct.toFixed(1) + "%" : "--"}，货币资金/总负债 ${target.cashToDebtPct != null ? target.cashToDebtPct.toFixed(1) + "%" : "--"}，资产负债表稳健（${shortDebtNote}）。`);

    const benchRight = hasExactShortDebt
      ? `现金短债 ${target.cashToShortDebt != null ? target.cashToShortDebt.toFixed(2) + "x" : "--"}`
      : (target.ttmImpliedInt !== null
        ? `年付息${target.impliedIntIsExact ? "" : "代理"} ${fmtMoneyShort(target.ttmImpliedInt)}`
        : `利保 ${target.interestCoverage != null ? target.interestCoverage.toFixed(1) + "x" : "--"}`);

    checks.push({
      id: "leverage_cash",
      category: "财务安全",
      title: hasExactShortDebt ? "短债偿付、存贷双高与存货联动" : "杠杆、存货×债务联动与存贷双高",
      level,
      metric: `负债率 ${target.debtRatioPct != null ? target.debtRatioPct.toFixed(1) + "%" : "--"}`,
      benchmark: `现金/债 ${target.cashToDebtPct != null ? target.cashToDebtPct.toFixed(1) + "%" : "--"} · ${benchRight}`,
      detail
    });
  }

  // 9. Minority Interest Leak & Share Dilution
  {
    let level = "pass";
    const diluteFail = shareDilute12mPct !== null && shareDilute12mPct >= 8.0;
    const diluteWarn = shareDilute12mPct !== null && shareDilute12mPct >= 3.0;
    const shareFail = parentShareEffDeltaPp !== null && parentShareEffDeltaPp <= -10 && target.qNetProfit > 1e6;
    const shareWarn = parentShareEffDeltaPp !== null && parentShareEffDeltaPp <= -5 && target.qNetProfit > 1e6;

    if (shareFail || diluteFail) {
      level = "fail";
    } else if (shareWarn || diluteWarn) {
      level = "warn";
    }

    const pShareStr = target.qParentSharePct != null ? `${target.qParentSharePct.toFixed(1)}%` : "--";
    const dilStr = shareDilute12mPct != null ? fmtPct(shareDilute12mPct, 2, true) : "--";
    const splitNote = shareDiluteInfo.splitAdjusted ? "（已剔除送转拆股）" : "";
    const pShareBaseNote = pShareBaseHigh ? "（已剔除去年>100%异常基数）" : "";
    const deltaShowStr = parentShareEffDeltaPp != null ? fmtPct(parentShareEffDeltaPp, 1, true).replace("%", "pp") : "--";

    let minCalibNote = "";
    if (!diluteFail && !diluteWarn && (shareFail || shareWarn)) {
      const minorityNotSurging = minNow !== null && minPrev !== null && minNow <= Math.max(minPrev * 1.10, minPrev + 2e8);
      const denominatorCompressed = qTotalNpYoY !== null && qTotalNpYoY <= -35;
      const ttmShareHealthy = ttmParentShareDeltaPp === null || ttmParentShareDeltaPp > -8.0;
      if (insIfrsOciOffset && minorityNotSurging) {
        level = "pass";
        minCalibNote = `归母占比降至 ${pShareStr} 系 IFRS 9/17 压低单季总净利分母(${fmtMoneyShort(target.qNetProfit)})所致，实际少数股东损益 ${fmtMoneyShort(minNow)}（去年同期 ${fmtMoneyShort(minPrev)}）并未异常扩张，且表外隐含 OCI 浮盈 +${fmtMoneyShort(target.qImpliedOci)}、TTM 归母占比 ${ttmParentSharePct != null ? ttmParentSharePct.toFixed(1) + "%" : "--"}、近 12 月实际股本变动 ${dilStr}${splitNote}，无利润外流或摊薄风险。`;
      } else if (minorityNotSurging && denominatorCompressed && ttmShareHealthy) {
        if (shareFail) {
          level = "warn";
          minCalibNote = `分母效应校准：单季归母占比(${pShareStr})下滑主要系总净利分母同比收缩(${qTotalNpYoY.toFixed(0)}%)放大，少数股东损益绝对额(${fmtMoneyShort(minNow)} vs 去年 ${fmtMoneyShort(minPrev)})未见异常扩张，TTM 归母占比 ${ttmParentSharePct != null ? ttmParentSharePct.toFixed(1) + "%" : "--"}、12M 股本 ${dilStr}${splitNote}，已降级为关注。`;
        } else if (shareWarn && (ttmParentShareDeltaPp === null || ttmParentShareDeltaPp > -3.0)) {
          level = "pass";
          minCalibNote = `分母效应校准：单季归母占比(${pShareStr})波动系总净利分母收缩放大，少数股东损益(${fmtMoneyShort(minNow)})未异常扩张且 TTM 归母占比 ${ttmParentSharePct != null ? ttmParentSharePct.toFixed(1) + "%" : "--"} 稳健，12M 股本 ${dilStr}${splitNote}。`;
        }
      }
    }

    const detail = minCalibNote || (level === "fail"
      ? `归母净利占总净利比例为 ${pShareStr}（较基数 ${deltaShowStr}${pShareBaseNote}），近 12 月实际股本变动 ${dilStr}${splitNote}，需警惕利润流向少数股东或大比例增发摊薄！`
      : (level === "warn"
        ? `归母净利占比变动 ${deltaShowStr}${pShareBaseNote} 或近 12 月实际股本扩张 ${dilStr}${splitNote}，注意摊薄影响。`
        : `归母净利占比 ${pShareStr}${pShareBaseNote}，近 12 月实际股本变动 ${dilStr}${splitNote}，股东权益归属清晰、无明显摊薄。`));
    const minBench = (minCalibNote && ttmParentSharePct != null)
      ? `TTM归母 ${ttmParentSharePct.toFixed(1)}% · 12M股本 ${dilStr}`
      : `${pShareBaseHigh ? "3Y基准" : "同比"} ${deltaShowStr} · 12M股本 ${dilStr}`;
    checks.push({
      id: "minority_dilution",
      category: "股东权益",
      title: "少数股东损益与股本摊薄",
      level,
      metric: `归母占比 ${pShareStr}`,
      benchmark: minBench,
      detail
    });
  }

  // 10. Effective Tax Rate Anomaly
  {
    let level = "pass";
    if (target.ttmEffTaxPct === null) {
      level = "na";
    } else if (taxDeltaPp !== null && Math.abs(taxDeltaPp) >= 8.0) {
      level = "warn";
    }
    const detail = level === "na"
      ? "当期税前利润为负或缺少所得税字段，暂免算有效税率。"
      : (level === "warn"
        ? `TTM 有效税率 ${target.ttmEffTaxPct.toFixed(1)}%，偏离近 3 年中位(${histTaxMed.toFixed(1)}%)达 ${fmtPct(taxDeltaPp, 1, true).replace("%", "pp")}，可能存在一次性递延所得税或税收优惠变化。`
        : `TTM 有效税率 ${target.ttmEffTaxPct.toFixed(1)}%（近 3 年中位 ${histTaxMed != null ? histTaxMed.toFixed(1) + "%" : "--"}），税负水平稳定。`);
    checks.push({
      id: "tax_rate_shift",
      category: "会计口径",
      title: "有效所得税率异动",
      level,
      metric: target.ttmEffTaxPct != null ? `${target.ttmEffTaxPct.toFixed(1)}%` : "--",
      benchmark: `3Y中位 ${histTaxMed != null ? histTaxMed.toFixed(1) + "%" : "--"}`,
      detail
    });
  }

  // 11. Goodwill / Asset Impairment & Big-Bath Check
  {
    const hasExactGw = target.exactGoodwill !== null;
    const hasExactImp = target.qAssetImp !== null || target.qCreditImp !== null;
    const isQ4Like = target.fiscalPeriod === "Q4" || target.fiscalPeriod === "FY";
    const nonCurYoYPct = pctYoY(target.nonCurAssets, yoy?.nonCurAssets ?? null);
    const nonCurDelta = (target.nonCurAssets !== null && yoy?.nonCurAssets !== null)
      ? (target.nonCurAssets - yoy.nonCurAssets)
      : null;
    const capexAdjustedShrink = (nonCurDelta !== null && target.ttmCapex !== null && (yoy?.nonCurAssets || target.assetsTotal || 0) > 1e6)
      ? ((nonCurDelta + target.ttmCapex) / (yoy?.nonCurAssets || target.assetsTotal)) * 100
      : null;

    const nonCashShield = target.qOcf !== null && target.qNetProfit !== null
      && target.qOcf > target.qNetProfit + Math.max(1e6, (target.qRev || 0) * 0.02);

    let level = "pass";
    let metric = "--";
    let benchmark = "商誉/减值科目或非流动净值 proxy";
    let detail = "";

    if (hasExactGw || hasExactImp) {
      const gwShareEq = (target.exactGoodwill !== null && target.equity > 1e6)
        ? (target.exactGoodwill / target.equity) * 100
        : null;
      const gwDropPct = (target.exactGoodwill !== null && yoy?.exactGoodwill > 1e6)
        ? pctYoY(target.exactGoodwill, yoy.exactGoodwill)
        : null;
      const impLoss = Math.abs(Math.min(0, target.qAssetImp || 0)) + Math.abs(Math.min(0, target.qCreditImp || 0))
        + (target.qAssetImp > 0 ? target.qAssetImp : 0) + (target.qCreditImp > 0 ? target.qCreditImp : 0);
      const impShareCore = (target.qCoreOp > 1e6)
        ? (impLoss / target.qCoreOp) * 100
        : (target.qRev > 1e6 ? (impLoss / target.qRev) * 100 : null);

      metric = hasExactGw
        ? `商誉 ${fmtMoneyShort(target.exactGoodwill)}${gwShareEq != null ? ` (${gwShareEq.toFixed(1)}%净资产)` : ""}`
        : `单季减值 ${fmtMoneyShort(impLoss)}`;
      benchmark = hasExactImp
        ? `减值/主业 ${impShareCore != null ? impShareCore.toFixed(1) + "%" : "--"} · 商誉同比 ${gwDropPct != null ? fmtPct(gwDropPct, 1, true) : "--"}`
        : `商誉同比 ${gwDropPct != null ? fmtPct(gwDropPct, 1, true) : "--"}`;

      if ((impLoss > 1e6 && impShareCore !== null && impShareCore >= 40)
        || (gwDropPct !== null && gwDropPct <= -20)) {
        level = "fail";
        detail = `当期计提大额商誉/资产减值（单季减值约 ${fmtMoneyShort(impLoss)}，商誉同比 ${gwDropPct != null ? fmtPct(gwDropPct, 1, true) : "--"}），存在并购后“业绩大洗澡”风险，需排查商誉悬顶与后续减值尾盘。`;
      } else if ((impLoss > 1e6 && impShareCore !== null && impShareCore >= 18)
        || (gwShareEq !== null && gwShareEq >= 25)
        || (gwDropPct !== null && gwDropPct <= -10)) {
        level = "warn";
        detail = `商誉占净资产 ${gwShareEq != null ? gwShareEq.toFixed(1) + "%" : "--"} 或存在阶段性减值计提（${fmtMoneyShort(impLoss)}），建议核查并购标的实际兑现度。`;
      } else {
        detail = `商誉及资产/信用减值科目保持平稳（商誉占净资产 ${gwShareEq != null ? gwShareEq.toFixed(1) + "%" : "--"}，未见集中大额减值冲击）。`;
      }
    } else if (isFinancial) {
      const opProfYoY = pctYoY(target.qOpProf, yoy?.qOpProf ?? null);
      const provDragPp = (qRevYoY !== null && opProfYoY !== null) ? (opProfYoY - qRevYoY) : null;
      metric = `营业利润同比 ${opProfYoY != null ? fmtPct(opProfYoY, 1, true) : "--"}`;
      benchmark = `相对营收增速差 ${provDragPp != null ? fmtPct(provDragPp, 1, true).replace("%", "pp") : "--"}`;
      if (target.qOpProf === null && target.nonCurAssets === null) {
        level = "na";
        detail = "缺少金融业营业利润与非流动资产数据，暂免算信用减值周期异动。";
      } else if (provDragPp !== null && provDragPp <= -28 && (isQ4Like || nonCashShield)) {
        if (isInsurance && insIfrsOciOffset) {
          level = "pass";
          detail = `IFRS 9/17 口径校准：单季营业利润同比(${fmtPct(opProfYoY, 1, true)})弱于营收主要受 FVTPL 投资波动与保险合同金融变动驱动，同期表外隐含 OCI 浮盈 +${fmtMoneyShort(target.qImpliedOci)}、真实综合收益为正(${fmtMoneyShort(target.qComprehensiveIncome)})，并非商誉或信用减值“大洗澡”（详见「投资损益与表外 OCI 波动」）。`;
        } else {
          level = "warn";
          detail = `单季营业利润同比(${fmtPct(opProfYoY, 1, true)})显著弱于营收(${fmtPct(qRevYoY, 1, true)}) ${Math.abs(provDragPp).toFixed(1)}pp，通常反映信用减值损失/拨备计提力度加大，建议核查银行/险企拨备计提附注。`;
        }
      } else {
        detail = "未检测到超出营收节奏的突发性单季大额信用减值/拨备冲击（注：当前字段未拆分商誉明细）。";
      }
    } else {
      const negOtherOp = (target.qOtherOpNet !== null && target.qOtherOpNet < 0) ? -target.qOtherOpNet : 0;
      const dragToCorePct = (target.qCoreOp > 1e6)
        ? (negOtherOp / target.qCoreOp) * 100
        : null;
      const dragToRevPct = (target.qRev > 1e6)
        ? (negOtherOp / target.qRev) * 100
        : null;

      if (target.qOtherOpNet === null && nonCurYoYPct === null) {
        level = "na";
        metric = "--";
        detail = "缺少其他经营净损益与非流动净值字段，暂无法评估商誉/资产减值迹象。";
      } else {
        metric = dragToCorePct !== null
          ? `负向其他经营 ${negOtherOp > 0 ? "-" + fmtMoneyShort(negOtherOp) : "无"} (${dragToCorePct.toFixed(1)}%主业)`
          : `非流动净值同比 ${nonCurYoYPct != null ? fmtPct(nonCurYoYPct, 1, true) : "--"}`;
        benchmark = `非流动净值 ${nonCurYoYPct != null ? fmtPct(nonCurYoYPct, 1, true) : "--"} · OCF>净利 ${nonCashShield ? "是" : "否"}`;

        const bigBathLoss = (negOtherOp > 0 && dragToCorePct !== null && dragToCorePct >= 40 && (isQ4Like || nonCashShield))
          || (target.qCoreOp > 1e6 && target.qOpProf < 0 && negOtherOp >= 0.5 * target.qCoreOp && nonCashShield)
          || (nonCurYoYPct !== null && nonCurYoYPct <= -20 && (target.ttmCapex ?? 0) > 0 && nonCashShield);

        const modImpair = (negOtherOp > 0 && ((dragToCorePct !== null && dragToCorePct >= 18) || (dragToRevPct !== null && dragToRevPct >= 2.5))
          && (nonCashShield || isQ4Like || (nonCurYoYPct !== null && nonCurYoYPct <= -8)))
          || (nonCurYoYPct !== null && nonCurYoYPct <= -12 && capexAdjustedShrink !== null && capexAdjustedShrink <= -6);

        if (bigBathLoss) {
          level = "fail";
          detail = `呈现典型非现金资产/商誉减值“大洗澡”特征：单季其他经营净损益拖累达 ${fmtMoneyShort(negOtherOp)}（${dragToCorePct != null ? `占主业 ${dragToCorePct.toFixed(1)}%` : ""}），非流动净值同比 ${nonCurYoYPct != null ? fmtPct(nonCurYoYPct, 1, true) : "--"}，但 OCF(${fmtMoneyShort(target.qOcf)}) 显著高于账面净利，建议立即核查年报/季报商誉及固定/无形资产减值附注。`;
        } else if (modImpair) {
          level = "warn";
          detail = `存在阶段性资产/信用减值或非流动资产超折旧缩水信号（非流动净值同比 ${nonCurYoYPct != null ? fmtPct(nonCurYoYPct, 1, true) : "--"}，负向其他经营拖累 ${fmtMoneyShort(negOtherOp)}），建议核查坏账与长期资产减值明细。`;
        } else {
          detail = `非流动资产净值保持稳健（同比 ${nonCurYoYPct != null ? fmtPct(nonCurYoYPct, 1, true) : "--"}），且未见集中在“其他经营净损益+OCF背离”中的大额资产/商誉减值冲击（若后端补齐 goodwill 字段将自动精确追踪）。`;
        }
      }
    }

    checks.push({
      id: "goodwill_impairment",
      category: "资产减值",
      title: "商誉 / 资产减值大洗澡",
      level,
      metric,
      benchmark,
      detail
    });
  }

  // 12. Hidden Profit / Earnings Reservoir Clues (Indigo "clue" level, non-alarm)
  {
    const clueNotes = [];
    let canAssess = false;
    let headlineMetric = "--";
    let headlineBench = "多通道保守会计信号";

    if (isFinancial) {
      const opProfYoY = pctYoY(target.qOpProf, yoy?.qOpProf ?? null);
      if (qRevYoY !== null && opProfYoY !== null) {
        canAssess = true;
        if (qRevYoY >= 3 && (qRevYoY - opProfYoY) >= 15 && target.qOcf !== null && target.qOcf > 0) {
          clueNotes.push(`营收同比增长 ${fmtPct(qRevYoY, 1, true)} 但营业利润同比压低 ${(qRevYoY - opProfYoY).toFixed(1)}pp，且经营现金流保持净流入（${fmtMoneyShort(target.qOcf)}），存在通过加厚信用拨备/未决准备金主动平滑或隐藏当期利润的线索`);
        }
      }
      if (target.qImpliedOci !== null && target.equity > 1e6) {
        canAssess = true;
        if (target.qImpliedOci >= Math.max(0.4 * Math.max(target.qNetProfit || 0, 0), 0.012 * target.equity)
          && target.qComprehensiveIncome !== null
          && target.qComprehensiveIncome > Math.max(target.qNetProfit || 0, 0) + 0.01 * target.equity
          && (target.qNetProfit <= 0 || (qNpYoY !== null && qNpYoY <= -15) || target.qImpliedOci >= Math.max(target.qNetProfit || 0, 1e6))) {
          if (isInsurance) {
            clueNotes.push(`保险新准则表外资产增值（隐含 OCI）：单季净资产环比变动 ${fmtMoneyShort(target.qEquityDelta)}，加回当季除权现金分红 ${fmtMoneyShort(target.qExactCommonDiv || 0)} 后，推算未进利润表的隐含 OCI 浮盈约 +${fmtMoneyShort(target.qImpliedOci)}（占净资产 +${target.qOciToEquityPct != null ? target.qOciToEquityPct.toFixed(1) : "--"}%），真实综合收益约 ${fmtMoneyShort(target.qComprehensiveIncome)}（对比账面净利 ${fmtMoneyShort(target.qNetProfit)}）。IFRS 9/17 下高股息 FVOCI 股票上涨浮盈仅增厚净资产、不进利润表（注：当前字段未拆分 OCI 明细，该净额亦含 FVOCI 债券及保险准备金折现率变动）`);
          } else {
            clueNotes.push(`表外其他综合收益增值（隐含 OCI）：单季净资产变动 ${fmtMoneyShort(target.qEquityDelta)}，加回当季除权派息 ${fmtMoneyShort(target.qExactCommonDiv || 0)} 后，隐含 OCI 浮盈约 +${fmtMoneyShort(target.qImpliedOci)}，真实综合收益约 ${fmtMoneyShort(target.qComprehensiveIncome)} 显著高于账面净利 ${fmtMoneyShort(target.qNetProfit)}（通常来自 FVOCI 债券/权益资产重估浮盈）`);
          }
        }
      }
      headlineMetric = clueNotes.length
        ? `命中 ${clueNotes.length} 条线索`
        : (target.qImpliedOci != null
          ? `隐含OCI ${target.qImpliedOci > 0 ? "+" : ""}${fmtMoneyShort(target.qImpliedOci)}`
          : `营收 ${fmtPct(qRevYoY, 1, true)} vs 营业利润 ${fmtPct(opProfYoY, 1, true)}`);
      headlineBench = target.qComprehensiveIncome != null
        ? `综合收益 ${fmtMoneyShort(target.qComprehensiveIncome)} vs 净利 ${fmtMoneyShort(target.qNetProfit)}`
        : "金融业拨备与表外OCI线索";
    } else {
      const ttmFcfToNp = (target.ttmFcf !== null && target.ttmParentNp > 1e6)
        ? (target.ttmFcf / target.ttmParentNp)
        : null;
      const gpYoY = (target.qGrossProfit !== null && yoy?.qGrossProfit > 1e6)
        ? pctYoY(target.qGrossProfit, yoy.qGrossProfit)
        : null;
      const sgaPlusRdNow = (qSalesRatio !== null || qManageRatio !== null || qRdRatio !== null)
        ? ((qSalesRatio ?? 0) + (qManageRatio ?? 0) + (qRdRatio ?? 0))
        : null;
      const sgaPlusRdPrev = (prevSalesRatio !== null || prevManageRatio !== null || prevRdRatio !== null)
        ? ((prevSalesRatio ?? 0) + (prevManageRatio ?? 0) + (prevRdRatio ?? 0))
        : null;
      const sgaPlusRdYoYPp = (sgaPlusRdNow !== null && sgaPlusRdPrev !== null) ? (sgaPlusRdNow - sgaPlusRdPrev) : null;

      if (ttmFcfToNp !== null || gpYoY !== null || target.qCoreOp !== null) {
        canAssess = true;
      }

      // Channel A: Strong FCF surplus & negative accruals (earnings understated vs cash)
      if (ttmFcfToNp !== null && ttmFcfToNp >= 1.15 && target.ttmCashConv !== null && target.ttmCashConv >= 1.35
        && target.accrualRatioPct !== null && target.accrualRatioPct <= -3.0) {
        clueNotes.push(`自由现金流大幅跑赢账面利润：TTM FCF/归母净利达 ${ttmFcfToNp.toFixed(2)}x、净现比 ${target.ttmCashConv.toFixed(2)}x、应计比 ${target.accrualRatioPct.toFixed(1)}%（真实造血能力强于账面盈利，常见于高折旧/预收款丰厚或保守确认）`);
      }

      // Channel B: Gross profit & cash outpace reported net profit
      if (gpYoY !== null && qNpYoY !== null && gpYoY >= 10 && (gpYoY - qNpYoY) >= 15
        && (target.qOcf === null || yoy?.qOcf === null || (qOcfYoY !== null && qOcfYoY >= gpYoY - 12) || (target.qCashConv !== null && target.qCashConv >= 1.1))) {
        clueNotes.push(`单季毛利(+${gpYoY.toFixed(1)}%)高增但归母净利(${fmtPct(qNpYoY, 1, true)})滞后 ${(gpYoY - qNpYoY).toFixed(1)}pp，经营现金流同步强劲，利润或被研发/折旧/减值计提消化在表内`);
      }

      // Channel C: Core operation resilient, depressed purely by non-core drag
      if (target.qCoreOp > 1e6 && target.qNonCoreNet !== null && target.qNonCoreNet <= -0.15 * target.qCoreOp
        && (qCoreOpYoY === null || qCoreOpYoY >= 0) && target.qOcf !== null && target.qOcf >= target.qCoreOp * 0.75) {
        clueNotes.push(`主业核心利润稳健(${fmtMoneyShort(target.qCoreOp)}，OCF 充沛)，但当期非核心净损益拖累 ${fmtMoneyShort(Math.abs(target.qNonCoreNet))}（占主业 ${((Math.abs(target.qNonCoreNet) / target.qCoreOp) * 100).toFixed(1)}%），具备一次性消化包袱/压低当期利润特征`);
      }

      // Channel D: Advance receipts / contract liabilities or non-debt reservoir expansion
      if (target.exactContractLiab !== null && yoy?.exactContractLiab > 1e6 && target.ttmRev > 1e6) {
        const clToRev = (target.exactContractLiab / target.ttmRev) * 100;
        const clYoY = pctYoY(target.exactContractLiab, yoy.exactContractLiab);
        if (clToRev >= 10 && clYoY !== null && clYoY >= (ttmRevYoY ?? 0) + 12) {
          clueNotes.push(`合同负债/预收蓄水池扩容：合同负债占 TTM 营收 ${clToRev.toFixed(1)}%（同比 ${fmtPct(clYoY, 1, true)}，快于营收），未来待确认收入储备充裕`);
        }
      } else if (target.nonDebtLiab !== null && yoy?.nonDebtLiab > 1e6 && target.ttmRev > 1e6 && yoy?.ttmRev > 1e6
        && target.ttmFcf > 0 && target.ttmCashConv >= 1.15 && (invScissorPp === null || invScissorPp <= 10)) {
        const ndNowPct = (target.nonDebtLiab / target.ttmRev) * 100;
        const ndPrevPct = (yoy.nonDebtLiab / yoy.ttmRev) * 100;
        if ((ndNowPct - ndPrevPct) >= 6.0) {
          clueNotes.push(`非有息经营负债（预收/应付/预计负债等）占 TTM 营收提升 ${(ndNowPct - ndPrevPct).toFixed(1)}pp 至 ${ndNowPct.toFixed(1)}%，同时现金流与存货健康，可能包含未确认预收或预提蓄水池`);
        }
      }

      // Channel E: Front-loaded SG&A / R&D while gross margin & cash stay firm
      if (sgaPlusRdYoYPp !== null && sgaPlusRdYoYPp >= 3.0
        && (qGmYoYPp === null || qGmYoYPp >= -1.0)
        && (qRevYoY === null || qRevYoY >= 0)
        && (target.ttmCashConv === null || target.ttmCashConv >= 1.0)) {
        clueNotes.push(`单季销售+管理+研发费用率同比上行 +${sgaPlusRdYoYPp.toFixed(1)}pp，但毛利率(${target.qGrossMarginPct != null ? target.qGrossMarginPct.toFixed(1) + "%" : "--"})与净现比(${target.ttmCashConv != null ? target.ttmCashConv.toFixed(2) + "x" : "--"})依然稳健，关注是否存在研发/费用前置计提`);
      }

      headlineMetric = clueNotes.length
        ? `命中 ${clueNotes.length} 条线索`
        : (ttmFcfToNp !== null ? `FCF/净利 ${ttmFcfToNp.toFixed(2)}x` : "常规匹配");
      headlineBench = ttmFcfToNp !== null
        ? `FCF/净利 ${ttmFcfToNp.toFixed(2)}x · 应计 ${target.accrualRatioPct != null ? target.accrualRatioPct.toFixed(1) + "%" : "--"}`
        : `毛利同比 ${gpYoY != null ? fmtPct(gpYoY, 1, true) : "--"}`;
    }

    const level = clueNotes.length > 0 ? "clue" : (canAssess ? "pass" : "na");
    const detail = level === "clue"
      ? `${clueNotes.join("；")}。（提示：藏利线索≠造假风险，往往意味着账面利润偏保守、安全边际更厚，可结合附注确认持久性。）`
      : (level === "na"
        ? "缺少足够的跨期利润与现金流样本，暂免算利润隐藏线索。"
        : "账面利润与自由现金流、毛利及费用节奏基本匹配，未发现明显的保守藏利或压低利润蓄水线索。");

    checks.push({
      id: "hidden_profit",
      category: "盈利蓄水",
      title: "利润隐藏 / 蓄水池线索",
      level,
      metric: headlineMetric,
      benchmark: headlineBench,
      detail
    });
  }

  const orderRank = { fail: 0, warn: 1, clue: 2, pass: 3, na: 4 };
  checks.sort((a, b) => orderRank[a.level] - orderRank[b.level]);

  const failCount = checks.filter(c => c.level === "fail").length;
  const warnCount = checks.filter(c => c.level === "warn").length;
  const clueCount = checks.filter(c => c.level === "clue").length;
  const passCount = checks.filter(c => c.level === "pass").length;

  let verdict = "本期财报主业清晰、现金流与营运结构总体稳健，未见重大异常信号。";
  if (failCount > 0) {
    const topFails = checks.filter(c => c.level === "fail").slice(0, 2).map(c => c.title).join("、");
    verdict = `检测到 ${failCount} 项高危异常（${topFails}）${clueCount > 0 ? `，另有 ${clueCount} 项藏利线索` : ""}，建议优先核查对应附注后再做估值判断。`;
  } else if (warnCount > 0) {
    const topWarns = checks.filter(c => c.level === "warn").slice(0, 2).map(c => c.title).join("、");
    verdict = `未见致命硬伤，但有 ${warnCount} 项关注项（${topWarns}）${clueCount > 0 ? `，另有 ${clueCount} 项藏利线索` : ""}，建议结合行业景气跟踪。`;
  } else if (clueCount > 0) {
    verdict = `未见明显财务风险，另识别到 ${clueCount} 项利润隐藏/蓄水线索（账面利润偏保守，真实现金造血能力可能高于表观盈利）。`;
  }

  // Waterfall items for selected standalone quarter
  const waterfall = [];
  if (!isFinancial) {
    const qOtherOpCost = (target.qOpExp !== null && target.qCost !== null) ? (target.qOpExp - target.qCost) : null;
    const qTaxAndMin = (target.qProfitTotal !== null && target.qParentNp !== null) ? (target.qProfitTotal - target.qParentNp) : null;
    if (target.qRev !== null) waterfall.push({ label: "营收", fullLabel: "单季营收", val: target.qRev, kind: "total", color: "#374151" });
    if (target.qCost !== null) waterfall.push({ label: "成本", fullLabel: "营业成本", val: -target.qCost, kind: "delta", color: "#9CA3AF" });
    if (target.qGrossProfit !== null) waterfall.push({ label: "毛利", fullLabel: "单季毛利", val: target.qGrossProfit, kind: "subtotal", color: "#2563EB" });
    if (qOtherOpCost !== null) waterfall.push({ label: "费用", fullLabel: "期间费用等", val: -qOtherOpCost, kind: "delta", color: "#9CA3AF" });
    if (target.qCoreOp !== null) waterfall.push({ label: "主业", fullLabel: "核心经营利润", val: target.qCoreOp, kind: "subtotal", color: target.qCoreOp >= 0 ? "#0F766E" : "#B91C1C" });
    if (target.qNonCoreNet !== null) waterfall.push({ label: "非核心", fullLabel: "非核心损益", val: target.qNonCoreNet, kind: "delta", color: target.qNonCoreNet >= 0 ? "#D97706" : "#DC2626" });
    if (target.qProfitTotal !== null) waterfall.push({ label: "税前", fullLabel: "利润总额", val: target.qProfitTotal, kind: "subtotal", color: "#374151" });
    if (qTaxAndMin !== null) waterfall.push({ label: "税/少", fullLabel: "税费与少数股东", val: -qTaxAndMin, kind: "delta", color: "#9CA3AF" });
    if (target.qParentNp !== null) waterfall.push({ label: "归母", fullLabel: "归母净利", val: target.qParentNp, kind: "total", color: target.qParentNp >= 0 ? "#0F766E" : "#B91C1C" });
    if (target.qOcf !== null) waterfall.push({ label: "OCF", fullLabel: "单季经营现金流 OCF", val: target.qOcf, kind: "compare", color: target.qOcf >= 0 ? "#0284C7" : "#DC2626" });
    if (target.qFcf !== null) waterfall.push({ label: "FCF", fullLabel: "单季自由现金流 FCF", val: target.qFcf, kind: "compare", color: target.qFcf >= 0 ? "#059669" : "#DC2626" });
  } else {
    const qTaxAndMin = (target.qProfitTotal !== null && target.qParentNp !== null) ? (target.qProfitTotal - target.qParentNp) : null;
    if (target.qRev !== null) waterfall.push({ label: "营收", fullLabel: "单季营收", val: target.qRev, kind: "total", color: "#374151" });
    if (target.qOpExp !== null) waterfall.push({ label: "支出", fullLabel: "营业支出", val: -target.qOpExp, kind: "delta", color: "#9CA3AF" });
    if (target.qOpProf !== null) waterfall.push({ label: "营业", fullLabel: "营业利润", val: target.qOpProf, kind: "subtotal", color: target.qOpProf >= 0 ? "#0F766E" : "#B91C1C" });
    if (target.qNonOpNet !== null) waterfall.push({ label: "营业外", fullLabel: "营业外净额", val: target.qNonOpNet, kind: "delta", color: target.qNonOpNet >= 0 ? "#D97706" : "#DC2626" });
    if (qTaxAndMin !== null) waterfall.push({ label: "税/少", fullLabel: "税费与少数股东", val: -qTaxAndMin, kind: "delta", color: "#9CA3AF" });
    if (target.qParentNp !== null) waterfall.push({ label: "归母", fullLabel: "归母净利", val: target.qParentNp, kind: "total", color: target.qParentNp >= 0 ? "#0F766E" : "#B91C1C" });
    if (target.qImpliedOci !== null && target.qComprehensiveIncome !== null) {
      waterfall.push({
        label: "隐含OCI",
        fullLabel: hasExactOci ? "其他综合收益 (OCI)" : "隐含 OCI (Δ净资产−净利+派息)",
        val: target.qImpliedOci,
        kind: "compare",
        color: target.qImpliedOci >= 0 ? "#4F46E5" : "#DC2626"
      });
      waterfall.push({
        label: "综合收益",
        fullLabel: "隐含综合收益 (净利+隐含OCI)",
        val: target.qComprehensiveIncome,
        kind: "compare",
        color: target.qComprehensiveIncome >= 0 ? "#0F766E" : "#B91C1C"
      });
    }
  }

  // Enrich all available history ending at target (up to 160 quarters / 40 years) so 8Q / 20Q / 40Q / All views work seamlessly
  const enrichTrendRange = quarters.slice(0, targetIdx + 1);
  const trendAll = enrichTrendRange.map(q => {
    const prev4 = byQi.get(q.qi - 4) || null;
    const dC = (q.qCoreOp !== null && prev4 != null && prev4.qCoreOp !== null) ? (q.qCoreOp - prev4.qCoreOp) : null;
    const dN = (q.qNonCoreNet !== null && prev4 != null && prev4.qNonCoreNet !== null) ? (q.qNonCoreNet - prev4.qNonCoreNet) : null;
    const ncContrib = (dC !== null && dN !== null && (Math.abs(dC) + Math.abs(dN)) > 1e5)
      ? (Math.abs(dN) / (Math.abs(dC) + Math.abs(dN))) * 100
      : null;
    return {
      ...q,
      arYoY: pctYoY(q.ar, prev4?.ar ?? null),
      invYoY: pctYoY(q.invProxy, prev4?.invProxy ?? null),
      revYoY: pctYoY(q.qRev, prev4?.qRev ?? null),
      coreOpYoY: pctYoY(q.qCoreOp, prev4?.qCoreOp ?? null),
      opProfYoY: pctYoY(q.qOpProf, prev4?.qOpProf ?? null),
      npYoY: pctYoY(q.qParentNp, prev4?.qParentNp ?? null),
      ocfYoY: pctYoY(q.qOcf, prev4?.qOcf ?? null),
      dCoreOp: dC,
      dNonCore: dN,
      nonCoreSwingSharePct: ncContrib
    };
  });
  const trend8 = trendAll.slice(-8);
  const annualReturns = buildAnnualShareholderReturns(finData, shareData, opts.klineData || null, quarters);
  const sym = finData?.symbol || {};
  const shareholderFin = {
    divToFinAll: numOrNull(sym.div_to_fin_all),
    divToFinAnn: numOrNull(sym.div_to_fin_ann),
    divToFin5y: numOrNull(sym.div_to_fin_5y),
    netShYield5y: numOrNull(sym.net_sh_yield_5y_pct),
    cumDivAll: numOrNull(sym.cum_div_all),
    cumEqFinAll: numOrNull(sym.cum_eq_fin_all),
    sinceYr: numOrNull(sym.sh_fin_since_yr)
  };

  return {
    ready: true,
    isFinancial,
    isInsurance,
    invProfile,
    hasExactInventory,
    hasExactInvestIncome,
    hasExactGoodwill,
    hasExactImpairment,
    hasExactContractLiab,
    hasExactOci,
    hasExactShortDebt,
    target,
    yoy,
    qoq,
    availablePeriods: quarters.slice(-8).reverse().map(q => ({
      label: q.label,
      reportDate: q.reportDate,
      periodEnd: q.periodEnd
    })),
    kpis: {
      qRevYoY, qRevQoQ, qRevVs3y,
      qCoreOpYoY,
      qOpProfYoY: pctYoY(target.qOpProf, yoy?.qOpProf ?? null),
      qNpYoY, qNpQoQ,
      qOcfYoY,
      qGmYoYPp, qGmQoQPp, qGm3yMed,
      sga3yMed, ttmSgaNow, ttmSgaYoYPp, ttmSga3yMed,
      qNonCoreSharePct, ttmNonCoreSharePct, nonCoreSwingSharePct, dNonCore,
      arYoY, invYoY, arScissorPp, invScissorPp, invScissor3y, dsoDelta, dioDelta, dioDelta3y, dio3yMed, dio5yMed, dioHistMed, consecutiveInvUpYears
    },
    counts: { fail: failCount, warn: warnCount, clue: clueCount, pass: passCount },
    verdict,
    waterfall,
    trend8,
    trendAll,
    annualReturns,
    shareholderFin,
    checks
  };
}

// ==================== SVG Renderers ====================

function renderWaterfallSvg(report) {
  const wrap = document.getElementById("ea-waterfall-wrap");
  const svg = document.getElementById("ea-waterfall-svg");
  const tt = document.getElementById("ea-waterfall-tooltip");
  if (!wrap || !svg) return;
  if (tt) tt.style.display = "none";

  const items = report.waterfall || [];
  const w = Math.max(300, wrap.clientWidth || 540);
  const h = 250;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  if (!items.length) {
    svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无单季利润拆解数据</text>`;
    return;
  }

  const scale = 1e8;
  const bars = [];
  let running = 0;
  for (const it of items) {
    const v = it.val / scale;
    if (it.kind === "total" || it.kind === "subtotal" || it.kind === "compare") {
      bars.push({ ...it, v, y0: Math.min(0, v), y1: Math.max(0, v) });
      if (it.kind !== "compare") running = v;
    } else {
      const next = running + v;
      bars.push({ ...it, v, y0: Math.min(running, next), y1: Math.max(running, next) });
      running = next;
    }
  }

  const allY = [0];
  for (const b of bars) {
    allY.push(b.y0, b.y1);
  }
  let yMin = Math.min(...allY);
  let yMax = Math.max(...allY);
  const span = Math.max(1e-3, yMax - yMin);
  yMax += span * 0.15;
  if (yMin < 0) yMin -= span * 0.18;

  const pad = { l: 46, r: 12, t: 18, b: 34 };
  const plotW = Math.max(120, w - pad.l - pad.r);
  const plotH = Math.max(90, h - pad.t - pad.b);
  const toY = (val) => pad.t + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

  const parts = [];
  parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);

  for (let i = 0; i <= 4; i++) {
    const tv = yMin + ((yMax - yMin) * i) / 4;
    const py = toY(tv);
    parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
    const tickTxt = Math.abs(tv) >= 100 ? tv.toFixed(0) : tv.toFixed(1);
    parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${tickTxt}</text>`);
  }

  const zeroY = toY(0);
  parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);

  const firstCompareIdx = bars.findIndex(b => b.kind === "compare");
  const slotW = plotW / bars.length;
  const barW = clamp(slotW * 0.56, 12, 34);

  if (firstCompareIdx > 0) {
    const sepX = pad.l + firstCompareIdx * slotW;
    parts.push(`<line x1="${sepX.toFixed(1)}" y1="${pad.t + 4}" x2="${sepX.toFixed(1)}" y2="${pad.t + plotH - 4}" stroke="#D1D5DB" stroke-width="1" stroke-dasharray="3 3" />`);
    parts.push(`<text x="${(sepX + 4).toFixed(1)}" y="${pad.t + 12}" font-size="9" fill="#6B7280" font-family="Noto Sans SC, sans-serif">${report.isFinancial ? "净资产/OCI对照" : "现金流对照"}</text>`);
  }

  const revBase = report.target.qRev > 0 ? report.target.qRev : null;
  bars.forEach((b, idx) => {
    const cx = pad.l + (idx + 0.5) * slotW;
    const x = cx - barW / 2;
    const topY = toY(b.y1);
    const botY = toY(b.y0);
    const bh = Math.max(2, botY - topY);
    const isHighlight = b.label === "非核心" || b.label === "主业" || b.label === "隐含OCI" || b.label === "综合收益";
    const fillOp = b.kind === "delta" ? 0.78 : 0.88;
    parts.push(`<rect class="ea-bar" data-wf-idx="${idx}" x="${x.toFixed(1)}" y="${topY.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${b.color}" fill-opacity="${fillOp}" ${isHighlight ? 'stroke="#111827" stroke-width="0.7"' : ""} />`);

    const valTxt = Math.abs(b.v) >= 100 ? b.v.toFixed(0) : b.v.toFixed(1);
    const lblY = b.v >= 0 ? Math.max(pad.t + 10, topY - 4) : Math.min(pad.t + plotH - 4, botY + 10);
    parts.push(`<text x="${cx.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="${b.color}" font-family="JetBrains Mono, monospace" style="pointer-events:none;">${b.kind === "delta" && b.v > 0 ? "+" : ""}${valTxt}</text>`);
    parts.push(`<text x="${cx.toFixed(1)}" y="${(pad.t + plotH + 16).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#4B5563" font-family="Noto Sans SC, sans-serif">${esc(b.label)}</text>`);
  });

  parts.push(`<text x="${pad.l + 4}" y="${pad.t + 11}" font-size="9" fill="#9CA3AF" font-family="Noto Sans SC, sans-serif">单位: 亿元</text>`);
  svg.innerHTML = parts.join("");

  if (tt) {
    svg.querySelectorAll(".ea-bar[data-wf-idx]").forEach(el => {
      const idx = Number(el.dataset.wfIdx);
      const b = bars[idx];
      el.addEventListener("mouseenter", () => {
        const useEqRatio = b.kind === "compare" && report.isFinancial && report.target.equity > 0;
        const pctLabel = useEqRatio ? "占期末净资产" : "占单季营收";
        const pctVal = useEqRatio
          ? `${((b.val / report.target.equity) * 100).toFixed(2)}%`
          : (revBase ? `${((b.val / revBase) * 100).toFixed(1)}%` : "--");
        tt.innerHTML = `
          <div class="tt-date">${esc(report.target.label)} · ${esc(b.fullLabel || b.label)}</div>
          <div class="tt-row"><span class="tt-lbl">单季金额</span><span class="tt-val">${esc(fmtMoneyShort(b.val))}</span></div>
          <div class="tt-row"><span class="tt-lbl">${pctLabel}</span><span class="tt-val">${esc(pctVal)}</span></div>
        `;
        tt.style.display = "block";
        const cx = pad.l + (idx + 0.5) * slotW;
        const tw = Math.min(tt.offsetWidth || 180, w - 12);
        const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
        tt.style.left = `${tx}px`;
        tt.style.top = `${Math.max(6, pad.t + 8)}px`;
      });
      el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
    });
  }
}

function renderTrendSvg(report, chartMode, span = 8, domIds = null) {
  const wrap = document.getElementById(domIds?.wrapId || "ea-trend-wrap");
  const svg = document.getElementById(domIds?.svgId || "ea-trend-svg");
  const tt = document.getElementById(domIds?.ttId || "ea-trend-tooltip");
  const legendEl = document.getElementById(domIds?.legendId || "ea-trend-legend");
  if (!wrap || !svg) return;
  if (tt) tt.style.display = "none";

  const allPts = report.trendAll || report.trend8 || [];
  const pts = (span === "all" || Number(span) <= 0 || Number(span) >= allPts.length)
    ? allPts
    : allPts.slice(-Math.max(1, Number(span)));
  const w = Math.max(300, wrap.clientWidth || 540);
  const h = 250;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);

  if (!pts.length) {
    svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无历史趋势数据</text>`;
    return;
  }

  const validModes = new Set(["capex_fcf", "working_cap", "margin_expense", "profit_mix", "dupont", "cash_debt", "shareholder", "growth_leverage"]);
  const mode = (!report.isFinancial && chartMode === "capex_fcf")
    ? "capex_fcf"
    : (validModes.has(chartMode) && chartMode !== "capex_fcf" ? chartMode : "profit_mix");
  const pad = { l: 46, r: 44, t: 18, b: 36 };
  const plotW = Math.max(120, w - pad.l - pad.r);
  const plotH = Math.max(90, h - pad.t - pad.b);
  const slotW = plotW / pts.length;
  const targetFp = report.target?.fiscalPeriod || "";
  const isLong = pts.length > 10;
  const isUltraLong = pts.length > 44;

  const drawXAxisTicksAndGuides = (parts, guideColor = "rgba(107,114,128,0.18)") => {
    const maxLabels = Math.max(5, Math.min(9, Math.floor(plotW / 54)));
    const sameSeasonIndices = [];
    if (targetFp) {
      pts.forEach((p, idx) => {
        if (p.fiscalPeriod === targetFp) sameSeasonIndices.push(idx);
      });
    }
    const seasonStep = sameSeasonIndices.length > maxLabels
      ? Math.ceil(sameSeasonIndices.length / maxLabels)
      : 1;
    const shownSeasonSet = new Set();
    if (sameSeasonIndices.length) {
      for (let i = sameSeasonIndices.length - 1; i >= 0; i -= seasonStep) {
        shownSeasonSet.add(sameSeasonIndices[i]);
      }
      // Also keep earliest season label if it does not collide with the next one
      const firstIdx = sameSeasonIndices[0];
      const nearestShown = Math.min(...Array.from(shownSeasonSet));
      if ((nearestShown - firstIdx) * slotW >= 42) {
        shownSeasonSet.add(firstIdx);
      }
    }
    const labelStep = isLong ? Math.max(1, Math.ceil(pts.length / maxLabels)) : 1;
    pts.forEach((p, idx) => {
      const cx = pad.l + (idx + 0.5) * slotW;
      const isSameSeason = targetFp && p.fiscalPeriod === targetFp;
      const showGuide = isLong && isSameSeason && (!isUltraLong || shownSeasonSet.has(idx));
      const showLbl = !isLong
        ? true
        : (sameSeasonIndices.length
          ? shownSeasonSet.has(idx)
          : (idx % labelStep === 0 || idx === pts.length - 1));
      if (showGuide) {
        parts.push(`<line x1="${cx.toFixed(1)}" y1="${pad.t}" x2="${cx.toFixed(1)}" y2="${pad.t + plotH}" stroke="${guideColor}" stroke-width="1" stroke-dasharray="2 3" />`);
      }
      if (showLbl) {
        parts.push(`<text x="${cx.toFixed(1)}" y="${(pad.t + plotH + 16).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="${isLong && isSameSeason ? "600" : "400"}" fill="${isLong && isSameSeason ? "#374151" : "#4B5563"}" font-family="JetBrains Mono, monospace">${esc(p.label.slice(2))}</text>`);
      }
    });
  };

  if (mode === "capex_fcf") {
    const hasCapexRev = pts.some(p => p.ttmCapexToRevPct !== null && Number.isFinite(p.ttmCapexToRevPct));
    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>TTM OCF(左·亿)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#DC2626;height:2px;"></span><span>TTM CapEx(左·亿)</span></span>` +
        `<span class="legend-item"><span class="legend-swatch" style="background:rgba(15,118,110,0.28);"></span><span>TTM FCF(左·柱)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #4F46E5;height:0;width:12px;background:transparent;"></span><span>CapEx/OCF(右)</span></span>` +
        (hasCapexRev ? `<span class="legend-item"><span class="legend-line" style="border-top:2px dotted #0284C7;height:0;width:12px;background:transparent;"></span><span>CapEx/营收(右)</span></span>` : "") +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const scale = 1e8;
    const moneyVals = [0];
    const ratioVals = [];
    for (const p of pts) {
      if (p.ttmOcf !== null && Number.isFinite(p.ttmOcf)) moneyVals.push(p.ttmOcf / scale);
      if (p.ttmCapex !== null && Number.isFinite(p.ttmCapex)) moneyVals.push(p.ttmCapex / scale);
      if (p.ttmFcf !== null && Number.isFinite(p.ttmFcf)) moneyVals.push(p.ttmFcf / scale);
      if (p.ttmOcf > 1e6 && p.ttmCapex !== null && Number.isFinite(p.ttmCapex)) {
        ratioVals.push(clamp((p.ttmCapex / p.ttmOcf) * 100, 0, 250));
      }
    }
    if (moneyVals.length <= 1) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无资本开支与现金流趋势数据</text>`;
      return;
    }

    let yMin = Math.min(...moneyVals);
    let yMax = Math.max(...moneyVals);
    const spanY = Math.max(1e-3, yMax - yMin);
    yMax += spanY * 0.15;
    if (yMin < 0) yMin -= spanY * 0.15;

    const rMin = 0;
    const rPeak = ratioVals.length ? Math.max(100, ...ratioVals) : 120;
    const rMax = Math.max(140, Math.min(250, Math.ceil((rPeak * 1.12) / 25) * 25));

    const toY = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
    const toRY = (v) => pad.t + plotH - ((v - rMin) / Math.max(1, rMax - rMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const mv = yMin + ((yMax - yMin) * i) / 4;
      const py = toY(mv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      const mTxt = (Math.abs(mv) >= 100 ? mv.toFixed(0) : mv.toFixed(1)) + "亿";
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.2" fill="#6B7280" font-family="JetBrains Mono, monospace">${mTxt}</text>`);
      const rv = rMin + ((rMax - rMin) * i) / 4;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#4F46E5" font-family="JetBrains Mono, monospace">${rv.toFixed(0)}%</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(220,38,38,0.16)");

    const zeroY = toY(0);
    const bw = clamp(slotW * 0.48, 3, 20);
    pts.forEach((p, idx) => {
      if (p.ttmFcf === null || !Number.isFinite(p.ttmFcf)) return;
      const v = p.ttmFcf / scale;
      const cx = pad.l + (idx + 0.5) * slotW;
      const yT = toY(Math.max(0, v));
      const yB = toY(Math.min(0, v));
      const fill = v >= 0 ? "rgba(15,118,110,0.20)" : "rgba(220,38,38,0.20)";
      parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${fill}" />`);
    });

    if (zeroY >= pad.t && zeroY <= pad.t + plotH) {
      parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);
    }
    if (rMax >= 100) {
      const balY = toRY(100);
      parts.push(`<line x1="${pad.l}" y1="${balY.toFixed(1)}" x2="${pad.l + plotW}" y2="${balY.toFixed(1)}" stroke="rgba(79,70,229,0.45)" stroke-width="1" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${(pad.l + plotW - 4).toFixed(1)}" y="${Math.max(pad.t + 10, balY - 4).toFixed(1)}" text-anchor="end" font-size="8.8" fill="#4F46E5" font-family="Noto Sans SC, sans-serif">100% 扩产线</text>`);
    }

    // Plot CapEx/OCF dashed segments split across gaps where OCF <= 0
    let curSeg = [];
    const ratioSegs = [];
    pts.forEach((p, idx) => {
      if (p.ttmOcf > 1e6 && p.ttmCapex !== null && Number.isFinite(p.ttmCapex)) {
        const pct = clamp((p.ttmCapex / p.ttmOcf) * 100, 0, 250);
        curSeg.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toRY(pct) });
      } else if (curSeg.length) {
        ratioSegs.push(curSeg);
        curSeg = [];
      }
    });
    if (curSeg.length) ratioSegs.push(curSeg);
    for (const seg of ratioSegs) {
      if (seg.length >= 2) {
        parts.push(`<polyline fill="none" stroke="#4F46E5" stroke-width="1.4" stroke-dasharray="3 2" points="${seg.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
    }

    // Plot CapEx/Revenue dotted intensity line on right axis
    if (hasCapexRev) {
      const revSegs = [];
      let rCur = [];
      pts.forEach((p, idx) => {
        if (p.ttmCapexToRevPct !== null && Number.isFinite(p.ttmCapexToRevPct)) {
          rCur.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toRY(clamp(p.ttmCapexToRevPct, 0, rMax)) });
        } else if (rCur.length) {
          revSegs.push(rCur);
          rCur = [];
        }
      });
      if (rCur.length) revSegs.push(rCur);
      for (const seg of revSegs) {
        if (seg.length >= 2) {
          parts.push(`<polyline fill="none" stroke="#0284C7" stroke-width="1.4" stroke-dasharray="2 2.5" points="${seg.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
        }
      }
    }

    const drawCfLine = (key, color) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        if (p[key] === null || !Number.isFinite(p[key])) return;
        segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p[key] / scale), fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="2.1" points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      for (const s of segPts) {
        if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.5" : (isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0");
        parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
      }
    };
    drawCfLine("ttmCapex", "#DC2626");
    drawCfLine("ttmOcf", "#0F766E");

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          const ratioStr = (p.ttmOcf > 1e6 && p.ttmCapex !== null)
            ? `${((p.ttmCapex / p.ttmOcf) * 100).toFixed(0)}%`
            : (p.ttmOcf != null && p.ttmOcf <= 0 ? "OCF≤0" : "--");
          const fcfColor = (p.ttmFcf ?? 0) >= 0 ? "#10B981" : "#EF4444";
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">TTM 经营现金流(OCF)</span><span class="tt-val">${esc(fmtMoneyShort(p.ttmOcf))} (单季 ${esc(fmtMoneyShort(p.qOcf))})</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 资本开支(CapEx)</span><span class="tt-val">${esc(fmtMoneyShort(p.ttmCapex))} (单季 ${esc(fmtMoneyShort(p.qCapex))})</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 自由现金流(FCF)</span><span class="tt-val" style="color:${fcfColor};">${esc(fmtMoneyShort(p.ttmFcf))}</span></div>
            <div class="tt-row"><span class="tt-lbl">CapEx / OCF</span><span class="tt-val">${esc(ratioStr)}</span></div>
            <div class="tt-row"><span class="tt-lbl">CapEx / 营收 (强度)</span><span class="tt-val" style="color:#7DD3FC;">${p.ttmCapexToRevPct != null ? p.ttmCapexToRevPct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 归母净利润</span><span class="tt-val">${esc(fmtMoneyShort(p.ttmParentNp))}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 235, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "working_cap") {
    if (report.isFinancial) {
      if (legendEl) {
        legendEl.innerHTML =
          `<span class="legend-item"><span class="legend-line" style="background:#111827;height:2px;"></span><span>期末净资产(左·亿)</span></span>` +
          `<span class="legend-item"><span class="legend-swatch" style="background:#4F46E5;"></span><span>隐含OCI/净资产(右·%)</span></span>` +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
      }
      const eqVals = pts.map(p => p.equity).filter(v => v !== null && Number.isFinite(v)).map(v => v / 1e8);
      const pctVals = [0];
      for (const p of pts) {
        if (p.qOciToEquityPct !== null && Number.isFinite(p.qOciToEquityPct)) pctVals.push(p.qOciToEquityPct);
      }
      if (!eqVals.length) {
        svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无净资产与隐含 OCI 趋势数据</text>`;
        return;
      }
      const eMinRaw = Math.min(...eqVals);
      const eMaxRaw = Math.max(...eqVals);
      const eSpan = Math.max(10, eMaxRaw - eMinRaw);
      const eMin = Math.max(0, eMinRaw - eSpan * 0.22);
      const eMax = eMaxRaw + eSpan * 0.16;
      const pMin = Math.min(...pctVals, -2) * 1.15;
      const pMax = Math.max(...pctVals, 2) * 1.15;
      const pSpan = Math.max(1, pMax - pMin);
      const toEqY = (v) => pad.t + plotH - ((v - eMin) / (eMax - eMin)) * plotH;
      const toPctY = (v) => pad.t + plotH - ((v - pMin) / pSpan) * plotH;

      const parts = [];
      parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
      for (let i = 0; i <= 4; i++) {
        const ev = eMin + ((eMax - eMin) * i) / 4;
        const py = toEqY(ev);
        parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
        parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${ev.toFixed(0)}亿</text>`);
        const pv = pMin + (pSpan * i) / 4;
        parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#4F46E5" font-family="JetBrains Mono, monospace">${pv.toFixed(1)}%</text>`);
      }

      drawXAxisTicksAndGuides(parts, "rgba(79,70,229,0.20)");

      const pZero = toPctY(0);
      const bw = clamp(slotW * 0.48, 3, 22);
      pts.forEach((p, idx) => {
        if (p.qOciToEquityPct === null) return;
        const v = p.qOciToEquityPct;
        const cx = pad.l + (idx + 0.5) * slotW;
        const yTop = toPctY(Math.max(0, v));
        const yBot = toPctY(Math.min(0, v));
        const fill = v >= 0 ? "rgba(79,70,229,0.28)" : "rgba(220,38,38,0.24)";
        parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yBot - yTop).toFixed(1)}" rx="2" fill="${fill}" />`);
      });
      if (pZero >= pad.t && pZero <= pad.t + plotH) {
        parts.push(`<line x1="${pad.l}" y1="${pZero.toFixed(1)}" x2="${pad.l + plotW}" y2="${pZero.toFixed(1)}" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="3 3" />`);
      }

      const eqSegs = [];
      pts.forEach((p, idx) => {
        if (p.equity === null) return;
        eqSegs.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toEqY(p.equity / 1e8), fp: p.fiscalPeriod });
      });
      if (eqSegs.length >= 2) {
        parts.push(`<polyline fill="none" stroke="#111827" stroke-width="2" points="${eqSegs.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      for (const s of eqSegs) {
        if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.6" : (isLong ? (s.fp === targetFp ? "4.0" : "2.1") : "3.2");
        parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="#111827" stroke="#FFFFFF" stroke-width="1.2" />`);
      }

      pts.forEach((p, idx) => {
        parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
      });
      svg.innerHTML = parts.join("");

      if (tt) {
        svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
          const idx = Number(el.dataset.trIdx);
          const p = pts[idx];
          el.addEventListener("mouseenter", () => {
            tt.innerHTML = `
              <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
              <div class="tt-row"><span class="tt-lbl">期末净资产</span><span class="tt-val">${esc(fmtMoneyShort(p.equity))}</span></div>
              <div class="tt-row"><span class="tt-lbl">净资产环比 ΔE</span><span class="tt-val">${esc(fmtMoneyShort(p.qEquityDelta))}</span></div>
              <div class="tt-row"><span class="tt-lbl">单季隐含 OCI</span><span class="tt-val">${esc(fmtMoneyShort(p.qImpliedOci))} (${p.qOciToEquityPct != null ? (p.qOciToEquityPct > 0 ? "+" : "") + p.qOciToEquityPct.toFixed(2) + "%" : "--"})</span></div>
              <div class="tt-row"><span class="tt-lbl">单季归母净利</span><span class="tt-val">${esc(fmtMoneyShort(p.qParentNp))}</span></div>
              <div class="tt-row"><span class="tt-lbl">TTM 隐含综合收益</span><span class="tt-val">${esc(fmtMoneyShort(p.ttmComprehensiveIncome))}</span></div>
            `;
            tt.style.display = "block";
            const cx = pad.l + (idx + 0.5) * slotW;
            const tw = Math.min(tt.offsetWidth || 210, w - 12);
            const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
            tt.style.left = `${tx}px`;
            tt.style.top = `${Math.max(6, pad.t + 6)}px`;
          });
          el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
        });
      }
      return;
    }
    const invLbl = report.hasExactInventory ? "存货周转天数(DIO)" : "存货代理周转天数";
    const invShortLbl = report.hasExactInventory ? "存货DIO" : "存货代理周转";
    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-line" style="background:#D97706;height:2px;"></span><span>${esc(invShortLbl)}(左)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#3730A3;height:2px;"></span><span>应收DSO(左)</span></span>` +
        `<span class="legend-item"><span class="legend-swatch" style="background:rgba(185,28,28,0.28);"></span><span>TTM营运吞噬(右·亿)</span></span>` +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }
    const dayVals = [];
    const drainVals = [0];
    for (const p of pts) {
      if (p.invToCostDays !== null) dayVals.push(p.invToCostDays);
      if (p.dsoDays !== null) dayVals.push(p.dsoDays);
      if (p.workingCapDrain !== null) drainVals.push(p.workingCapDrain / 1e8);
    }
    if (!dayVals.length) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无应收/存货代理周转天数数据</text>`;
      return;
    }
    const dMin = 0;
    const dMax = Math.max(30, Math.max(...dayVals) * 1.18);
    const drMin = Math.min(...drainVals) * 1.15;
    const drMax = Math.max(1, Math.max(...drainVals) * 1.2);
    const drSpan = Math.max(1, drMax - drMin);
    const toDayY = (v) => pad.t + plotH - ((v - dMin) / (dMax - dMin)) * plotH;
    const toDrY = (v) => pad.t + plotH - ((v - drMin) / drSpan) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const dv = dMin + ((dMax - dMin) * i) / 4;
      const py = toDayY(dv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${dv.toFixed(0)}天</text>`);
      const drv = drMin + (drSpan * i) / 4;
      const drvTxt = Math.abs(drv) < 0.5 ? "0亿" : `${drv.toFixed(0)}亿`;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#9CA3AF" font-family="JetBrains Mono, monospace">${drvTxt}</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(217,119,6,0.22)");

    const drZero = toDrY(0);
    const bw = clamp(slotW * 0.48, 3, 22);
    pts.forEach((p, idx) => {
      if (p.workingCapDrain === null) return;
      const v = p.workingCapDrain / 1e8;
      const cx = pad.l + (idx + 0.5) * slotW;
      const yTop = toDrY(Math.max(0, v));
      const yBot = toDrY(Math.min(0, v));
      const fill = v > 0 ? "rgba(185,28,28,0.22)" : "rgba(15,118,110,0.18)";
      parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yBot - yTop).toFixed(1)}" rx="2" fill="${fill}" />`);
    });
    if (drZero >= pad.t && drZero <= pad.t + plotH) {
      parts.push(`<line x1="${pad.l}" y1="${drZero.toFixed(1)}" x2="${pad.l + plotW}" y2="${drZero.toFixed(1)}" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="3 3" />`);
    }
    if (pts.length >= 12 && report.kpis?.dio3yMed != null && report.kpis.dio3yMed <= dMax) {
      const medY = toDayY(report.kpis.dio3yMed);
      parts.push(`<line x1="${pad.l}" y1="${medY.toFixed(1)}" x2="${pad.l + plotW}" y2="${medY.toFixed(1)}" stroke="rgba(217,119,6,0.52)" stroke-width="1" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${(pad.l + 4).toFixed(1)}" y="${Math.max(pad.t + 10, medY - 4).toFixed(1)}" font-size="8.8" fill="#B45309" font-family="Noto Sans SC, sans-serif">同季3Y中位 ${report.kpis.dio3yMed.toFixed(0)}天</text>`);
    }

    const drawLine = (key, color) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        if (p[key] === null) return;
        const cx = pad.l + (idx + 0.5) * slotW;
        const cy = toDayY(p[key]);
        segPts.push({ cx, cy, fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="2" points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      for (const s of segPts) {
        if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.6" : (isLong ? (s.fp === targetFp ? "4.0" : "2.1") : "3.2");
        parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.2" />`);
      }
    };
    drawLine("invToCostDays", "#D97706");
    drawLine("dsoDays", "#3730A3");

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          const drVal = p.workingCapDrain !== null ? fmtMoneyShort(p.workingCapDrain) : "--";
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">${esc(invLbl)}</span><span class="tt-val">${p.invToCostDays != null ? p.invToCostDays.toFixed(0) + "天" : "--"} (${esc(fmtMoneyShort(p.invProxy))})</span></div>
            <div class="tt-row"><span class="tt-lbl">存货代理同比</span><span class="tt-val">${p.invYoY != null ? fmtPct(p.invYoY, 1, true) : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">应收 DSO / 金额</span><span class="tt-val">${p.dsoDays != null ? p.dsoDays.toFixed(0) + "天" : "--"} (${esc(fmtMoneyShort(p.ar))})</span></div>
            <div class="tt-row"><span class="tt-lbl">应收同比 / 营收同比</span><span class="tt-val">${p.arYoY != null ? fmtPct(p.arYoY, 1, true) : "--"} / ${p.revYoY != null ? fmtPct(p.revYoY, 1, true) : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 净利−OCF</span><span class="tt-val">${esc(drVal)}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 210, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "margin_expense") {
    if (report.isFinancial) {
      if (legendEl) {
        legendEl.innerHTML =
          `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>单季营业利润率(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#111827;height:1.8px;"></span><span>TTM税前利润率(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#4F46E5;height:2px;"></span><span>TTM有效税率(右)</span></span>` +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
      }
      const mVals = [];
      const tVals = [];
      for (const p of pts) {
        if (p.qOpMarginPct !== null) mVals.push(p.qOpMarginPct);
        if (p.ttmOpMarginPct !== null) mVals.push(p.ttmOpMarginPct);
        if (p.ttmEffTaxPct !== null) tVals.push(p.ttmEffTaxPct);
      }
      if (!mVals.length) {
        svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无金融营业利润率数据</text>`;
        return;
      }
      const mMinRaw = Math.min(...mVals);
      const mMaxRaw = Math.max(...mVals);
      const mPad = Math.max(4, (mMaxRaw - mMinRaw) * 0.16);
      const mMin = mMinRaw - mPad;
      const mMax = mMaxRaw + mPad;
      const tMin = tVals.length ? Math.min(0, Math.min(...tVals) - 2) : 0;
      const tMax = tVals.length ? Math.max(30, Math.max(...tVals) * 1.18) : 35;
      const tSpan = Math.max(1, tMax - tMin);
      const toMY = (v) => pad.t + plotH - ((v - mMin) / Math.max(1e-3, mMax - mMin)) * plotH;
      const toTY = (v) => pad.t + plotH - ((v - tMin) / tSpan) * plotH;

      const parts = [];
      parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
      for (let i = 0; i <= 4; i++) {
        const mv = mMin + ((mMax - mMin) * i) / 4;
        const py = toMY(mv);
        parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
        parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#0F766E" font-family="JetBrains Mono, monospace">${mv.toFixed(0)}%</text>`);
        const tv = tMin + (tSpan * i) / 4;
        parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#4F46E5" font-family="JetBrains Mono, monospace">${tv.toFixed(0)}%</text>`);
      }
      drawXAxisTicksAndGuides(parts, "rgba(79,70,229,0.18)");
      const drawSeries = (key, toY, color, width = 2, dash = "", showDots = true) => {
        const segPts = [];
        pts.forEach((p, idx) => {
          if (p[key] === null) return;
          segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p[key]), fp: p.fiscalPeriod });
        });
        if (segPts.length >= 2) {
          parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
        }
        if (showDots) {
          for (const s of segPts) {
            if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.5" : (isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0");
            parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
          }
        }
      };
      drawSeries("ttmEffTaxPct", toTY, "#4F46E5", 1.5, "3 2", false);
      drawSeries("ttmOpMarginPct", toMY, "#111827", 1.8, "4 2.5", false);
      drawSeries("qOpMarginPct", toMY, "#0F766E", 2.1, "", true);

      pts.forEach((p, idx) => {
        parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
      });
      svg.innerHTML = parts.join("");
      if (tt) {
        svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
          const idx = Number(el.dataset.trIdx);
          const p = pts[idx];
          el.addEventListener("mouseenter", () => {
            tt.innerHTML = `
              <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
              <div class="tt-row"><span class="tt-lbl">单季营收</span><span class="tt-val">${esc(fmtMoneyShort(p.qRev))} (${p.revYoY != null ? fmtPct(p.revYoY, 1, true) : "--"})</span></div>
              <div class="tt-row"><span class="tt-lbl">单季营业利润率</span><span class="tt-val">${p.qOpMarginPct != null ? p.qOpMarginPct.toFixed(1) + "%" : "--"}</span></div>
              <div class="tt-row"><span class="tt-lbl">TTM 税前利润率</span><span class="tt-val">${p.ttmOpMarginPct != null ? p.ttmOpMarginPct.toFixed(1) + "%" : "--"}</span></div>
              <div class="tt-row"><span class="tt-lbl">TTM 有效税率</span><span class="tt-val">${p.ttmEffTaxPct != null ? p.ttmEffTaxPct.toFixed(1) + "%" : "--"}</span></div>
            `;
            tt.style.display = "block";
            const cx = pad.l + (idx + 0.5) * slotW;
            const tw = Math.min(tt.offsetWidth || 210, w - 12);
            const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
            tt.style.left = `${tx}px`;
            tt.style.top = `${Math.max(6, pad.t + 6)}px`;
          });
          el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
        });
      }
      return;
    }

    const hasRd = pts.some(p => p.qRdRatioPct !== null && Number.isFinite(p.qRdRatioPct));
    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>单季毛利率(左)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#DC2626;height:2.2px;"></span><span>TTM销+管率(右·全年)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #D97706;height:0;width:12px;background:transparent;"></span><span>单季销+管率(右)</span></span>` +
        (hasRd ? `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #4F46E5;height:0;width:12px;background:transparent;"></span><span>单季研发率(右)</span></span>` : "") +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }
    const gmVals = [];
    const expVals = [];
    for (const p of pts) {
      if (p.qGrossMarginPct !== null) gmVals.push(p.qGrossMarginPct);
      if (p.qSgaRatioPct !== null) expVals.push(p.qSgaRatioPct);
      if (p.ttmSgaRatioPct !== null) expVals.push(p.ttmSgaRatioPct);
      if (p.qRdRatioPct !== null) expVals.push(p.qRdRatioPct);
    }
    if (!gmVals.length && !expVals.length) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无毛利率与费用率数据</text>`;
      return;
    }
    const gmMinRaw = gmVals.length ? Math.min(...gmVals) : 0;
    const gmMaxRaw = gmVals.length ? Math.max(...gmVals) : 50;
    const gmPad = Math.max(4, (gmMaxRaw - gmMinRaw) * 0.18);
    const gmMin = Math.max(-50, gmMinRaw - gmPad);
    const gmMax = Math.min(100, gmMaxRaw + gmPad);
    const gmSpan = Math.max(1, gmMax - gmMin);

    const exMin = 0;
    const exMaxRaw = expVals.length ? Math.max(...expVals) : 30;
    const exMax = Math.max(15, exMaxRaw * 1.16);
    const toGmY = (v) => pad.t + plotH - ((v - gmMin) / gmSpan) * plotH;
    const toExY = (v) => pad.t + plotH - ((v - exMin) / Math.max(1, exMax - exMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const gv = gmMin + (gmSpan * i) / 4;
      const py = toGmY(gv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#0F766E" font-family="JetBrains Mono, monospace">${gv.toFixed(0)}%</text>`);
      const ev = exMin + ((exMax - exMin) * i) / 4;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#DC2626" font-family="JetBrains Mono, monospace">${ev.toFixed(0)}%</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(220,38,38,0.18)");

    if (pts.length >= 12 && report.kpis?.sga3yMed != null && report.kpis.sga3yMed <= exMax && report.kpis.sga3yMed >= exMin) {
      const medY = toExY(report.kpis.sga3yMed);
      parts.push(`<line x1="${pad.l}" y1="${medY.toFixed(1)}" x2="${pad.l + plotW}" y2="${medY.toFixed(1)}" stroke="rgba(220,38,38,0.45)" stroke-width="1" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${(pad.l + plotW - 4).toFixed(1)}" y="${Math.max(pad.t + 10, medY - 4).toFixed(1)}" text-anchor="end" font-size="8.8" fill="#B91C1C" font-family="Noto Sans SC, sans-serif">销+管同季3Y中位 ${report.kpis.sga3yMed.toFixed(1)}%</text>`);
    }

    const drawMeLine = (key, toY, color, width, dash = "", showDots = true) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        if (p[key] === null) return;
        segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p[key]), fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      if (showDots) {
        for (const s of segPts) {
          if (isUltraLong && targetFp && s.fp !== targetFp) continue;
          const dotR = isUltraLong ? "2.6" : (isLong ? (s.fp === targetFp ? "4.0" : "2.0") : "3.0");
          parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
        }
      }
    };
    if (hasRd) drawMeLine("qRdRatioPct", toExY, "#4F46E5", 1.5, "3 2", false);
    drawMeLine("qSgaRatioPct", toExY, "#D97706", 1.4, "3 2", true);
    drawMeLine("ttmSgaRatioPct", toExY, "#DC2626", 2.2, "", false);
    drawMeLine("qGrossMarginPct", toGmY, "#0F766E", 2.0, "", true);

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          const sSplit = (p.qSalesRatioPct != null || p.qManageRatioPct != null)
            ? ` (销${p.qSalesRatioPct != null ? p.qSalesRatioPct.toFixed(1) : "--"}%+管${p.qManageRatioPct != null ? p.qManageRatioPct.toFixed(1) : "--"}%)`
            : "";
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">单季营收</span><span class="tt-val">${esc(fmtMoneyShort(p.qRev))} (${p.revYoY != null ? fmtPct(p.revYoY, 1, true) : "--"})</span></div>
            <div class="tt-row"><span class="tt-lbl">单季毛利率</span><span class="tt-val">${p.qGrossMarginPct != null ? p.qGrossMarginPct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">单季主业利润率</span><span class="tt-val">${p.qCoreOpMarginPct != null ? p.qCoreOpMarginPct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">单季销+管费用率</span><span class="tt-val">${p.qSgaRatioPct != null ? p.qSgaRatioPct.toFixed(1) + "%" : "--"}${esc(sSplit)}</span></div>
            <div class="tt-row"><span class="tt-lbl">单季研发费用率</span><span class="tt-val">${p.qRdRatioPct != null ? p.qRdRatioPct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 销+管率(全年)</span><span class="tt-val" style="color:#FCA5A5;">${p.ttmSgaRatioPct != null ? p.ttmSgaRatioPct.toFixed(1) + "%" : "--"}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 225, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "dupont") {
    const isFin = report.isFinancial;
    if (legendEl) {
      legendEl.innerHTML = isFin
        ? `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>TTM ROE(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#4F46E5;height:2px;"></span><span>TTM ROA(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #DC2626;height:0;width:12px;background:transparent;"></span><span>权益乘数(右·倍)</span></span>` +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "")
        : `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>TTM ROE(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#4F46E5;height:2px;"></span><span>TTM ROIC(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #D97706;height:0;width:12px;background:transparent;"></span><span>TTM净利率(左)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="border-top:2px dotted #374151;height:0;width:12px;background:transparent;"></span><span>资产周转率(右·次)</span></span>` +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const leftVals = [];
    const rightVals = [];
    for (const p of pts) {
      if (p.ttmRoePct !== null) leftVals.push(p.ttmRoePct);
      if (isFin) {
        if (p.ttmRoaPct !== null) leftVals.push(p.ttmRoaPct);
        if (p.equityMultiplier !== null) rightVals.push(p.equityMultiplier);
      } else {
        if (p.ttmRoicPct !== null) leftVals.push(p.ttmRoicPct);
        if (p.ttmNetMarginPct !== null) leftVals.push(p.ttmNetMarginPct);
        if (p.ttmAssetTurnover !== null) rightVals.push(p.ttmAssetTurnover);
      }
    }
    if (!leftVals.length) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无资本回报与杜邦数据</text>`;
      return;
    }

    const lMinRaw = Math.min(...leftVals, 0);
    const lMaxRaw = Math.max(...leftVals, 10);
    const lPad = Math.max(3, (lMaxRaw - lMinRaw) * 0.14);
    const lMin = lMinRaw < 0 ? lMinRaw - lPad : 0;
    const lMax = lMaxRaw + lPad;
    const lSpan = Math.max(1, lMax - lMin);

    const rMin = 0;
    const rMaxRaw = rightVals.length ? Math.max(...rightVals) : (isFin ? 15 : 1.5);
    const rMax = Math.max(isFin ? 5 : 0.5, rMaxRaw * 1.18);

    const toLY = (v) => pad.t + plotH - ((v - lMin) / lSpan) * plotH;
    const toRY = (v) => pad.t + plotH - ((v - rMin) / Math.max(0.1, rMax - rMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const lv = lMin + (lSpan * i) / 4;
      const py = toLY(lv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#0F766E" font-family="JetBrains Mono, monospace">${lv.toFixed(0)}%</text>`);
      const rv = rMin + ((rMax - rMin) * i) / 4;
      const rTxt = isFin ? `${rv.toFixed(1)}x` : `${rv.toFixed(2)}x`;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="${isFin ? "#DC2626" : "#4B5563"}" font-family="JetBrains Mono, monospace">${rTxt}</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(15,118,110,0.16)");

    const zeroY = toLY(0);
    if (zeroY >= pad.t && zeroY <= pad.t + plotH) {
      parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);
    }
    if (15 >= lMin && 15 <= lMax) {
      const refY = toLY(15);
      parts.push(`<line x1="${pad.l}" y1="${refY.toFixed(1)}" x2="${pad.l + plotW}" y2="${refY.toFixed(1)}" stroke="rgba(15,118,110,0.38)" stroke-width="1" stroke-dasharray="4 3" />`);
      parts.push(`<text x="${(pad.l + 4).toFixed(1)}" y="${Math.max(pad.t + 10, refY - 4).toFixed(1)}" font-size="8.6" fill="#0F766E" font-family="Noto Sans SC, sans-serif">15% 优质线</text>`);
    }

    const drawDpLine = (key, toY, color, width, dash = "", showDots = true) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        if (p[key] === null || !Number.isFinite(p[key])) return;
        segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p[key]), fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      if (showDots) {
        for (const s of segPts) {
          if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.5" : (isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0");
          parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
        }
      }
    };

    if (isFin) {
      drawDpLine("equityMultiplier", toRY, "#DC2626", 1.6, "3 2", false);
      drawDpLine("ttmRoaPct", toLY, "#4F46E5", 1.8, "", true);
      drawDpLine("ttmRoePct", toLY, "#0F766E", 2.2, "", true);
    } else {
      drawDpLine("ttmAssetTurnover", toRY, "#374151", 1.5, "2 2.5", false);
      drawDpLine("ttmNetMarginPct", toLY, "#D97706", 1.5, "3 2", false);
      drawDpLine("ttmRoicPct", toLY, "#4F46E5", 1.9, "", true);
      drawDpLine("ttmRoePct", toLY, "#0F766E", 2.2, "", true);
    }

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">TTM ROE</span><span class="tt-val" style="color:#6EE7B7;">${p.ttmRoePct != null ? p.ttmRoePct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">${isFin ? "TTM ROA" : "TTM ROIC (估算)"}</span><span class="tt-val" style="color:#A5B4FC;">${isFin ? (p.ttmRoaPct != null ? p.ttmRoaPct.toFixed(2) + "%" : "--") : (p.ttmRoicPct != null ? p.ttmRoicPct.toFixed(1) + "%" : "--")}</span></div>
            <div class="tt-row"><span class="tt-lbl">① TTM 归母净利率</span><span class="tt-val">${p.ttmNetMarginPct != null ? p.ttmNetMarginPct.toFixed(1) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">② 总资产周转率</span><span class="tt-val">${p.ttmAssetTurnover != null ? p.ttmAssetTurnover.toFixed(2) + "x" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">③ 权益乘数 (总资产/净资产)</span><span class="tt-val">${p.equityMultiplier != null ? p.equityMultiplier.toFixed(2) + "x" : "--"}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 225, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "cash_debt") {
    const isFin = report.isFinancial;
    const scale = 1e8;
    const hasNonDebtSpread = !isFin && pts.some(p => p.nonDebtLiabPct !== null && p.nonDebtLiabPct > 0.5);
    if (legendEl) {
      legendEl.innerHTML = isFin
        ? `<span class="legend-item"><span class="legend-line" style="background:#374151;height:2px;"></span><span>总资产(左·亿)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>净资产(左·亿)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #4F46E5;height:0;width:12px;background:transparent;"></span><span>权益乘数(右·倍)</span></span>` +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "")
        : `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2px;"></span><span>货币资金(左·亿)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="background:#DC2626;height:2px;"></span><span>总债务(左·亿)</span></span>` +
          `<span class="legend-item"><span class="legend-swatch" style="background:rgba(15,118,110,0.28);"></span><span>净现金(左·柱)</span></span>` +
          `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #374151;height:0;width:12px;background:transparent;"></span><span>负债率(右)</span></span>` +
          (hasNonDebtSpread ? `<span class="legend-item"><span class="legend-line" style="border-top:2px dotted #4F46E5;height:0;width:12px;background:transparent;"></span><span>无息负债占比(右)</span></span>` : "") +
          (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const moneyVals = [0];
    const rightVals = [];
    for (const p of pts) {
      if (isFin) {
        if (p.assetsTotal !== null) moneyVals.push(p.assetsTotal / scale);
        if (p.equity !== null) moneyVals.push(p.equity / scale);
        if (p.equityMultiplier !== null) rightVals.push(p.equityMultiplier);
      } else {
        if (p.cash !== null) moneyVals.push(p.cash / scale);
        if (p.totalDebt !== null) moneyVals.push(p.totalDebt / scale);
        if (p.netCash !== null) moneyVals.push(p.netCash / scale);
        if (p.debtRatioPct !== null) rightVals.push(p.debtRatioPct);
        if (hasNonDebtSpread && p.nonDebtLiabPct !== null) rightVals.push(p.nonDebtLiabPct);
      }
    }
    if (moneyVals.length <= 1) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无现金与债务结构数据</text>`;
      return;
    }

    let yMin = Math.min(...moneyVals);
    let yMax = Math.max(...moneyVals);
    const spanY = Math.max(1e-3, yMax - yMin);
    yMax += spanY * 0.14;
    if (yMin < 0) yMin -= spanY * 0.14;

    const rMin = 0;
    const rMax = isFin
      ? Math.max(5, (rightVals.length ? Math.max(...rightVals) : 12) * 1.18)
      : Math.min(100, Math.max(60, Math.ceil(((rightVals.length ? Math.max(...rightVals) : 60) * 1.12) / 10) * 10));

    const toY = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
    const toRY = (v) => pad.t + plotH - ((v - rMin) / Math.max(0.1, rMax - rMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const mv = yMin + ((yMax - yMin) * i) / 4;
      const py = toY(mv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      const mTxt = Math.abs(mv) >= 10000 ? `${(mv / 10000).toFixed(1)}万亿` : `${Math.abs(mv) >= 100 ? mv.toFixed(0) : mv.toFixed(1)}亿`;
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9" fill="#6B7280" font-family="JetBrains Mono, monospace">${mTxt}</text>`);
      const rv = rMin + ((rMax - rMin) * i) / 4;
      const rTxt = isFin ? `${rv.toFixed(1)}x` : `${rv.toFixed(0)}%`;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="${isFin ? "#4F46E5" : "#4B5563"}" font-family="JetBrains Mono, monospace">${rTxt}</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(79,70,229,0.16)");

    if (!isFin) {
      const bw = clamp(slotW * 0.48, 3, 20);
      pts.forEach((p, idx) => {
        if (p.netCash === null) return;
        const v = p.netCash / scale;
        const cx = pad.l + (idx + 0.5) * slotW;
        const yT = toY(Math.max(0, v));
        const yB = toY(Math.min(0, v));
        const fill = v >= 0 ? "rgba(15,118,110,0.20)" : "rgba(220,38,38,0.18)";
        parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${fill}" />`);
      });
    }

    const zeroY = toY(0);
    if (zeroY >= pad.t && zeroY <= pad.t + plotH) {
      parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);
    }

    const drawCdLine = (getVal, toAxisY, color, width, dash = "", showDots = true) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        const v = getVal(p);
        if (v === null || !Number.isFinite(v)) return;
        segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toAxisY(v), fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      if (showDots) {
        for (const s of segPts) {
          if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.5" : (isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0");
          parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
        }
      }
    };

    if (isFin) {
      drawCdLine(p => p.equityMultiplier, toRY, "#4F46E5", 1.6, "3 2", false);
      drawCdLine(p => p.assetsTotal !== null ? p.assetsTotal / scale : null, toY, "#374151", 2.0, "", true);
      drawCdLine(p => p.equity !== null ? p.equity / scale : null, toY, "#0F766E", 2.0, "", true);
    } else {
      drawCdLine(p => p.debtRatioPct, toRY, "#374151", 1.5, "3 2", false);
      if (hasNonDebtSpread) {
        drawCdLine(p => p.nonDebtLiabPct, toRY, "#4F46E5", 1.6, "2 2.5", false);
      }
      drawCdLine(p => p.totalDebt !== null ? p.totalDebt / scale : null, toY, "#DC2626", 2.0, "", true);
      drawCdLine(p => p.cash !== null ? p.cash / scale : null, toY, "#0F766E", 2.1, "", true);
    }

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          const ncColor = (p.netCash ?? 0) >= 0 ? "#6EE7B7" : "#FCA5A5";
          tt.innerHTML = isFin
            ? `
              <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
              <div class="tt-row"><span class="tt-lbl">总资产</span><span class="tt-val">${esc(fmtMoneyShort(p.assetsTotal))}</span></div>
              <div class="tt-row"><span class="tt-lbl">归母净资产</span><span class="tt-val">${esc(fmtMoneyShort(p.equity))}</span></div>
              <div class="tt-row"><span class="tt-lbl">资产负债率</span><span class="tt-val">${p.debtRatioPct != null ? p.debtRatioPct.toFixed(1) + "%" : "--"}</span></div>
              <div class="tt-row"><span class="tt-lbl">权益乘数</span><span class="tt-val" style="color:#A5B4FC;">${p.equityMultiplier != null ? p.equityMultiplier.toFixed(2) + "x" : "--"}</span></div>
            `
            : `
              <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
              <div class="tt-row"><span class="tt-lbl">货币资金</span><span class="tt-val">${esc(fmtMoneyShort(p.cash))}</span></div>
              <div class="tt-row"><span class="tt-lbl">${p.hasExactDebt ? "有息/总债务" : "总负债(债务代理)"}</span><span class="tt-val">${esc(fmtMoneyShort(p.totalDebt))}</span></div>
              <div class="tt-row"><span class="tt-lbl">净现金 (现金−债务)</span><span class="tt-val" style="color:${ncColor};">${esc(fmtMoneyShort(p.netCash))}</span></div>
              <div class="tt-row"><span class="tt-lbl">资产负债率 / 现金债务比</span><span class="tt-val">${p.debtRatioPct != null ? p.debtRatioPct.toFixed(1) + "%" : "--"} / ${p.cashToDebtPct != null ? p.cashToDebtPct.toFixed(0) + "%" : "--"}</span></div>
              <div class="tt-row"><span class="tt-lbl">无息经营负债占比(OPM)</span><span class="tt-val" style="color:#A5B4FC;">${p.nonDebtLiabPct != null ? p.nonDebtLiabPct.toFixed(1) + "%" : "--"} (${esc(fmtMoneyShort(p.nonDebtLiab))})</span></div>
              <div class="tt-row"><span class="tt-lbl">利息覆盖倍数</span><span class="tt-val">${p.interestCoverage != null ? p.interestCoverage.toFixed(1) + "x" : "--"}</span></div>
            `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 235, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "shareholder") {
    const isFin = report.isFinancial;
    const scale = 1e8;
    const baseKey = isFin ? "ttmParentNp" : "ttmFcf";
    const baseLbl = isFin ? "TTM 归母净利" : "TTM FCF";
    const firstValidShare = pts.find(p => p.splitAdjShares !== null && p.splitAdjShares > 0)?.splitAdjShares || null;
    const shareIdxArr = pts.map(p => (firstValidShare && p.splitAdjShares > 0) ? (p.splitAdjShares / firstValidShare) * 100 : null);
    const hasShareIdx = shareIdxArr.some(v => v !== null);

    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-swatch" style="background:rgba(15,118,110,0.28);"></span><span>${esc(baseLbl)}(左·柱)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#D97706;height:2.2px;"></span><span>TTM 现金分红(左·亿)</span></span>` +
        (hasShareIdx ? `<span class="legend-item"><span class="legend-line" style="background:#7C3AED;height:2px;"></span><span>还原股本指数(右·首期=100)</span></span>` : "") +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const moneyVals = [0];
    for (const p of pts) {
      if (p[baseKey] !== null && Number.isFinite(p[baseKey])) moneyVals.push(p[baseKey] / scale);
      if (p.ttmCommonDiv !== null && Number.isFinite(p.ttmCommonDiv)) moneyVals.push(p.ttmCommonDiv / scale);
    }
    if (moneyVals.length <= 1 && !hasShareIdx) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无分红与股本回报数据</text>`;
      return;
    }

    let yMin = Math.min(...moneyVals);
    let yMax = Math.max(...moneyVals, 1);
    const spanY = Math.max(1e-3, yMax - yMin);
    yMax += spanY * 0.16;
    if (yMin < 0) yMin -= spanY * 0.16;

    const validS = shareIdxArr.filter(v => v !== null);
    const sMinRaw = validS.length ? Math.min(100, ...validS) : 95;
    const sMaxRaw = validS.length ? Math.max(100, ...validS) : 105;
    const sPad = Math.max(2, (sMaxRaw - sMinRaw) * 0.22);
    const sMin = Math.max(0, sMinRaw - sPad);
    const sMax = sMaxRaw + sPad;

    const toY = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
    const toSY = (v) => pad.t + plotH - ((v - sMin) / Math.max(0.5, sMax - sMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const mv = yMin + ((yMax - yMin) * i) / 4;
      const py = toY(mv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      const mTxt = (Math.abs(mv) >= 100 ? mv.toFixed(0) : mv.toFixed(1)) + "亿";
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.2" fill="#6B7280" font-family="JetBrains Mono, monospace">${mTxt}</text>`);
      if (hasShareIdx) {
        const sv = sMin + ((sMax - sMin) * i) / 4;
        parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#7C3AED" font-family="JetBrains Mono, monospace">${sv.toFixed(0)}</text>`);
      }
    }

    drawXAxisTicksAndGuides(parts, "rgba(124,58,237,0.16)");

    const bw = clamp(slotW * 0.48, 3, 20);
    pts.forEach((p, idx) => {
      if (p[baseKey] === null || !Number.isFinite(p[baseKey])) return;
      const v = p[baseKey] / scale;
      const cx = pad.l + (idx + 0.5) * slotW;
      const yT = toY(Math.max(0, v));
      const yB = toY(Math.min(0, v));
      const fill = v >= 0 ? "rgba(15,118,110,0.24)" : "rgba(220,38,38,0.22)";
      parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${fill}" />`);
    });

    const zeroY = toY(0);
    if (zeroY >= pad.t && zeroY <= pad.t + plotH) {
      parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);
    }
    if (hasShareIdx) {
      const base100Y = toSY(100);
      if (base100Y >= pad.t && base100Y <= pad.t + plotH) {
        parts.push(`<line x1="${pad.l}" y1="${base100Y.toFixed(1)}" x2="${pad.l + plotW}" y2="${base100Y.toFixed(1)}" stroke="rgba(124,58,237,0.42)" stroke-width="1" stroke-dasharray="4 3" />`);
      }
    }

    // TTM Common Dividend line
    const divPts = [];
    pts.forEach((p, idx) => {
      if (p.ttmCommonDiv === null || !Number.isFinite(p.ttmCommonDiv)) return;
      divPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p.ttmCommonDiv / scale), fp: p.fiscalPeriod });
    });
    if (divPts.length >= 2) {
      parts.push(`<polyline fill="none" stroke="#D97706" stroke-width="2.2" points="${divPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
    }
    for (const s of divPts) {
      const dotR = isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0";
      parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="#D97706" stroke="#FFFFFF" stroke-width="1.1" />`);
    }

    // Split-adjusted share index line
    if (hasShareIdx) {
      const shPts = [];
      shareIdxArr.forEach((sv, idx) => {
        if (sv === null) return;
        shPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toSY(sv), fp: pts[idx].fiscalPeriod });
      });
      if (shPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="#7C3AED" stroke-width="1.9" points="${shPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      for (const s of shPts) {
        if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.4" : (isLong ? (s.fp === targetFp ? "3.4" : "1.8") : "2.6");
        parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="#7C3AED" stroke="#FFFFFF" stroke-width="1" />`);
      }
    }

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        const sIdx = shareIdxArr[idx];
        el.addEventListener("mouseenter", () => {
          const sDelta = sIdx !== null ? (sIdx - 100) : null;
          const sTag = sDelta === null ? "--" : (sDelta <= -0.5 ? `${sDelta.toFixed(2)}% (回购收缩)` : (sDelta >= 0.5 ? `+${sDelta.toFixed(2)}% (增发稀释)` : `${sDelta >= 0 ? "+" : ""}${sDelta.toFixed(2)}% (基本稳定)`));
          const divFcfStr = p.divToFcfPct !== null ? `${p.divToFcfPct.toFixed(0)}%` : (p.ttmFcf !== null && p.ttmFcf <= 0 && p.ttmCommonDiv > 0 ? "FCF≤0 (透支分红)" : "--");
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">${esc(baseLbl)}</span><span class="tt-val">${esc(fmtMoneyShort(p[baseKey]))}</span></div>
            <div class="tt-row"><span class="tt-lbl">TTM 现金分红 (估算)</span><span class="tt-val" style="color:#FBBF24;">${esc(fmtMoneyShort(p.ttmCommonDiv))}</span></div>
            ${!isFin ? `<div class="tt-row"><span class="tt-lbl">分红 / FCF 覆盖</span><span class="tt-val">${esc(divFcfStr)}</span></div>` : ""}
            <div class="tt-row"><span class="tt-lbl">分红 / 归母净利</span><span class="tt-val">${p.divToNpPct != null ? p.divToNpPct.toFixed(0) + "%" : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">还原股本较首期变动</span><span class="tt-val" style="color:#C4B5FD;">${esc(sTag)}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 235, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (mode === "growth_leverage") {
    const isFin = report.isFinancial;
    const midKey = isFin ? "opProfYoY" : "coreOpYoY";
    const midLbl = isFin ? "单季营业利润YoY" : "单季主业利润YoY";
    const thirdKey = isFin ? "npYoY" : "ocfYoY";
    const thirdLbl = isFin ? "单季归母净利YoY" : "单季OCF YoY";
    const thirdColor = isFin ? "#4F46E5" : "#D97706";

    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-line" style="background:#111827;height:2px;"></span><span>单季营收YoY</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#0F766E;height:2.2px;"></span><span>${esc(midLbl)}</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed ${thirdColor};height:0;width:12px;background:transparent;"></span><span>${esc(thirdLbl)}</span></span>` +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const clampG = (v) => clamp(v, -120, 200);
    const gVals = [0];
    for (const p of pts) {
      if (p.revYoY !== null) gVals.push(clampG(p.revYoY));
      if (p[midKey] !== null) gVals.push(clampG(p[midKey]));
      if (p[thirdKey] !== null) gVals.push(clampG(p[thirdKey]));
    }
    if (gVals.length <= 1) {
      svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无单季同比增速数据</text>`;
      return;
    }

    let yMin = Math.min(...gVals, -20);
    let yMax = Math.max(...gVals, 20);
    const spanY = Math.max(20, yMax - yMin);
    yMin = Math.max(-130, yMin - spanY * 0.12);
    yMax = Math.min(220, yMax + spanY * 0.12);
    const toY = (v) => pad.t + plotH - ((clampG(v) - yMin) / (yMax - yMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const gv = yMin + ((yMax - yMin) * i) / 4;
      const py = pad.t + plotH - ((gv - yMin) / (yMax - yMin)) * plotH;
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${gv > 0 ? "+" : ""}${gv.toFixed(0)}%</text>`);
    }

    drawXAxisTicksAndGuides(parts, "rgba(15,118,110,0.16)");

    const zeroY = toY(0);
    parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1.1" />`);

    const drawGrLine = (key, color, width, dash = "", showDots = true) => {
      const segPts = [];
      pts.forEach((p, idx) => {
        if (p[key] === null || !Number.isFinite(p[key])) return;
        segPts.push({ cx: pad.l + (idx + 0.5) * slotW, cy: toY(p[key]), fp: p.fiscalPeriod });
      });
      if (segPts.length >= 2) {
        parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${width}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${segPts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
      }
      if (showDots) {
        for (const s of segPts) {
          if (isUltraLong && targetFp && s.fp !== targetFp) continue;
        const dotR = isUltraLong ? "2.5" : (isLong ? (s.fp === targetFp ? "3.8" : "2.0") : "3.0");
          parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="${color}" stroke="#FFFFFF" stroke-width="1.1" />`);
        }
      }
    };

    drawGrLine(thirdKey, thirdColor, 1.5, "3 2", false);
    drawGrLine("revYoY", "#111827", 1.9, "", true);
    drawGrLine(midKey, "#0F766E", 2.2, "", true);

    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          const rv = p.revYoY;
          const mv = p[midKey];
          const tv = p[thirdKey];
          let verdictTag = "基本同步";
          if (rv !== null && mv !== null) {
            if (rv > 0 && mv > rv + 5) verdictTag = "正经营杠杆（利润增速跑赢营收）";
            else if (rv > 3 && mv < 0) verdictTag = "增收不增利（留意价格战/成本压力）";
            else if (rv < 0 && mv < rv - 8) verdictTag = "负经营杠杆（利润降幅大于营收）";
            else if (rv < 0 && mv > 0) verdictTag = "逆势控本（营收降而主业利润增）";
          }
          if (!isFin && mv !== null && tv !== null && mv > 10 && tv < -10) {
            verdictTag += " · 现金流背离";
          }
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">单季营收 YoY</span><span class="tt-val">${rv != null ? fmtPct(rv, 1, true) : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">${esc(midLbl)}</span><span class="tt-val" style="color:#6EE7B7;">${mv != null ? fmtPct(mv, 1, true) : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">${esc(thirdLbl)}</span><span class="tt-val" style="color:${isFin ? "#A5B4FC" : "#FBBF24"};">${tv != null ? fmtPct(tv, 1, true) : "--"}</span></div>
            <div class="tt-row"><span class="tt-lbl">当季剪刀差定性</span><span class="tt-val">${esc(verdictTag)}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 235, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (report.isFinancial) {
    if (legendEl) {
      legendEl.innerHTML =
        `<span class="legend-item"><span class="legend-swatch" style="background:#0F766E;"></span><span>单季净利润(利润表)</span></span>` +
        `<span class="legend-item"><span class="legend-swatch" style="background:#4F46E5;"></span><span>隐含OCI(表外净额)</span></span>` +
        `<span class="legend-item"><span class="legend-line" style="background:#111827;height:2px;"></span><span>隐含综合收益</span></span>` +
        (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
    }

    const scale = 1e8;
    const vals = [0];
    for (const p of pts) {
      if (p.qNetProfit !== null) vals.push(p.qNetProfit / scale);
      if (p.qImpliedOci !== null) vals.push(p.qImpliedOci / scale);
      if (p.qComprehensiveIncome !== null) vals.push(p.qComprehensiveIncome / scale);
    }
    let yMin = Math.min(...vals);
    let yMax = Math.max(...vals);
    const spanY = Math.max(1e-3, yMax - yMin);
    yMax += spanY * 0.14;
    if (yMin < 0) yMin -= spanY * 0.14;
    const toY = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

    const parts = [];
    parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
    for (let i = 0; i <= 4; i++) {
      const tv = yMin + ((yMax - yMin) * i) / 4;
      const py = toY(tv);
      parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
      const tickTxt = Math.abs(tv) >= 100 ? tv.toFixed(0) : tv.toFixed(1);
      parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${tickTxt}</text>`);
    }
    drawXAxisTicksAndGuides(parts);
    const zeroY = toY(0);
    parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);

    const pairW = clamp(slotW * 0.36, 2.5, 18);
    const linePts = [];
    pts.forEach((p, idx) => {
      const cx = pad.l + (idx + 0.5) * slotW;
      if (p.qNetProfit !== null) {
        const v = p.qNetProfit / scale;
        const yT = toY(Math.max(0, v));
        const yB = toY(Math.min(0, v));
        parts.push(`<rect x="${(cx - pairW - 0.8).toFixed(1)}" y="${yT.toFixed(1)}" width="${pairW.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${v >= 0 ? "#0F766E" : "#B91C1C"}" fill-opacity="0.82" />`);
      }
      if (p.qImpliedOci !== null) {
        const v = p.qImpliedOci / scale;
        const yT = toY(Math.max(0, v));
        const yB = toY(Math.min(0, v));
        parts.push(`<rect x="${(cx + 0.8).toFixed(1)}" y="${yT.toFixed(1)}" width="${pairW.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${v >= 0 ? "#4F46E5" : "#DC2626"}" fill-opacity="0.86" />`);
      }
      if (p.qComprehensiveIncome !== null) {
        linePts.push({ cx, cy: toY(p.qComprehensiveIncome / scale), fp: p.fiscalPeriod });
      }
    });

    if (linePts.length >= 2) {
      parts.push(`<polyline fill="none" stroke="#111827" stroke-width="1.8" stroke-dasharray="4 2.5" points="${linePts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
    }
    for (const s of linePts) {
      if (isUltraLong && targetFp && s.fp !== targetFp) continue;
      const dotR = isUltraLong ? "2.4" : (isLong ? (s.fp === targetFp ? "3.4" : "1.8") : "2.8");
      parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="#111827" stroke="#FFFFFF" stroke-width="1" />`);
    }
    pts.forEach((p, idx) => {
      parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
    });
    parts.push(`<text x="${pad.l + 4}" y="${pad.t + 11}" font-size="9" fill="#9CA3AF" font-family="Noto Sans SC, sans-serif">单位: 亿元</text>`);
    svg.innerHTML = parts.join("");

    if (tt) {
      svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
        const idx = Number(el.dataset.trIdx);
        const p = pts[idx];
        el.addEventListener("mouseenter", () => {
          tt.innerHTML = `
            <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
            <div class="tt-row"><span class="tt-lbl">单季净利润</span><span class="tt-val">${esc(fmtMoneyShort(p.qNetProfit))}</span></div>
            <div class="tt-row"><span class="tt-lbl">单季归母净利</span><span class="tt-val">${esc(fmtMoneyShort(p.qParentNp))}</span></div>
            <div class="tt-row"><span class="tt-lbl">净资产环比 ΔE</span><span class="tt-val">${esc(fmtMoneyShort(p.qEquityDelta))}</span></div>
            <div class="tt-row"><span class="tt-lbl">当季除权派息</span><span class="tt-val">${esc(fmtMoneyShort(p.qExactCommonDiv || 0))}</span></div>
            <div class="tt-row"><span class="tt-lbl">隐含 OCI (表外净额)</span><span class="tt-val" style="color:#A5B4FC;">${esc(fmtMoneyShort(p.qImpliedOci))}</span></div>
            <div class="tt-row"><span class="tt-lbl">隐含综合收益</span><span class="tt-val">${esc(fmtMoneyShort(p.qComprehensiveIncome))}</span></div>
          `;
          tt.style.display = "block";
          const cx = pad.l + (idx + 0.5) * slotW;
          const tw = Math.min(tt.offsetWidth || 210, w - 12);
          const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
          tt.style.left = `${tx}px`;
          tt.style.top = `${Math.max(6, pad.t + 6)}px`;
        });
        el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
      });
    }
    return;
  }

  if (legendEl) {
    legendEl.innerHTML =
      `<span class="legend-item"><span class="legend-swatch" style="background:#0F766E;"></span><span>核心经营利润(主业)</span></span>` +
      `<span class="legend-item"><span class="legend-swatch" style="background:#D97706;"></span><span>非核心损益(投资/公允/补助/减值)</span></span>` +
      `<span class="legend-item"><span class="legend-line" style="background:#111827;height:2px;"></span><span>单季利润总额</span></span>` +
      (isLong && targetFp ? `<span class="legend-item" style="color:var(--ink-faint);">● 历年 ${esc(targetFp)} 同季</span>` : "");
  }

  const scale = 1e8;
  const vals = [0];
  for (const p of pts) {
    if (p.qCoreOp !== null) vals.push(p.qCoreOp / scale);
    if (p.qNonCoreNet !== null) vals.push(p.qNonCoreNet / scale);
    if (p.qProfitTotal !== null) vals.push(p.qProfitTotal / scale);
  }
  let yMin = Math.min(...vals);
  let yMax = Math.max(...vals);
  const spanY = Math.max(1e-3, yMax - yMin);
  yMax += spanY * 0.14;
  if (yMin < 0) yMin -= spanY * 0.14;
  const toY = (v) => pad.t + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  const parts = [];
  parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
  for (let i = 0; i <= 4; i++) {
    const tv = yMin + ((yMax - yMin) * i) / 4;
    const py = toY(tv);
    parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
    const tickTxt = Math.abs(tv) >= 100 ? tv.toFixed(0) : tv.toFixed(1);
    parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#6B7280" font-family="JetBrains Mono, monospace">${tickTxt}</text>`);
  }
  drawXAxisTicksAndGuides(parts);
  const zeroY = toY(0);
  parts.push(`<line x1="${pad.l}" y1="${zeroY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);

  const pairW = clamp(slotW * 0.36, 2.5, 18);
  const linePts = [];
  pts.forEach((p, idx) => {
    const cx = pad.l + (idx + 0.5) * slotW;
    if (p.qCoreOp !== null) {
      const v = p.qCoreOp / scale;
      const yT = toY(Math.max(0, v));
      const yB = toY(Math.min(0, v));
      parts.push(`<rect x="${(cx - pairW - 0.8).toFixed(1)}" y="${yT.toFixed(1)}" width="${pairW.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${v >= 0 ? "#0F766E" : "#B91C1C"}" fill-opacity="0.82" />`);
    }
    if (p.qNonCoreNet !== null) {
      const v = p.qNonCoreNet / scale;
      const yT = toY(Math.max(0, v));
      const yB = toY(Math.min(0, v));
      parts.push(`<rect x="${(cx + 0.8).toFixed(1)}" y="${yT.toFixed(1)}" width="${pairW.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="2" fill="${v >= 0 ? "#D97706" : "#DC2626"}" fill-opacity="0.86" />`);
    }
    if (p.qProfitTotal !== null) {
      linePts.push({ cx, cy: toY(p.qProfitTotal / scale), fp: p.fiscalPeriod });
    }
  });

  if (linePts.length >= 2) {
    parts.push(`<polyline fill="none" stroke="#111827" stroke-width="1.8" stroke-dasharray="4 2.5" points="${linePts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
  }
  for (const s of linePts) {
    if (isUltraLong && targetFp && s.fp !== targetFp) continue;
    const dotR = isUltraLong ? "2.4" : (isLong ? (s.fp === targetFp ? "3.4" : "1.8") : "2.8");
    parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${dotR}" fill="#111827" stroke="#FFFFFF" stroke-width="1" />`);
  }
  pts.forEach((p, idx) => {
    parts.push(`<rect class="ea-hover-col" data-tr-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
  });
  parts.push(`<text x="${pad.l + 4}" y="${pad.t + 11}" font-size="9" fill="#9CA3AF" font-family="Noto Sans SC, sans-serif">单位: 亿元</text>`);
  svg.innerHTML = parts.join("");

  if (tt) {
    svg.querySelectorAll(".ea-hover-col[data-tr-idx]").forEach(el => {
      const idx = Number(el.dataset.trIdx);
      const p = pts[idx];
      el.addEventListener("mouseenter", () => {
        const share = (p.qNonCoreNet !== null && p.qProfitTotal)
          ? `${((Math.abs(p.qNonCoreNet) / Math.max(Math.abs(p.qProfitTotal), Math.abs(p.qCoreOp || 0), 1e6)) * 100).toFixed(1)}%`
          : "--";
        tt.innerHTML = `
          <div class="tt-date">${esc(p.label)} (${esc(p.periodEnd)})</div>
          <div class="tt-row"><span class="tt-lbl">核心经营利润(主业)</span><span class="tt-val">${esc(fmtMoneyShort(p.qCoreOp))}</span></div>
          <div class="tt-row"><span class="tt-lbl">非核心损益净额</span><span class="tt-val" style="color:#FBBF24;">${esc(fmtMoneyShort(p.qNonCoreNet))} (${share})</span></div>
          <div class="tt-row"><span class="tt-lbl">单季利润总额</span><span class="tt-val">${esc(fmtMoneyShort(p.qProfitTotal))}</span></div>
          <div class="tt-row"><span class="tt-lbl">非核心变动占比(同比)</span><span class="tt-val">${p.nonCoreSwingSharePct != null ? p.nonCoreSwingSharePct.toFixed(0) + "%" : "--"}</span></div>
        `;
        tt.style.display = "block";
        const cx = pad.l + (idx + 0.5) * slotW;
        const tw = Math.min(tt.offsetWidth || 210, w - 12);
        const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
        tt.style.left = `${tx}px`;
        tt.style.top = `${Math.max(6, pad.t + 6)}px`;
      });
      el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
    });
  }
}

function renderAnnualReturnSvg(report, span = "20", domIds = null) {
  const wrap = document.getElementById(domIds?.wrapId || "ea-sh-wrap");
  const svg = document.getElementById(domIds?.svgId || "ea-sh-svg");
  const tt = document.getElementById(domIds?.ttId || "ea-sh-tooltip");
  const legendEl = document.getElementById(domIds?.legendId || "ea-sh-legend");
  if (!wrap || !svg) return;
  if (tt) tt.style.display = "none";

  const isFin = report.isFinancial;
  const allYears = (report.annualReturns || []).filter(p => p.fwdEpsYear !== null || p.fwdDpsYear > 0);
  const spanMap = { "8": 3, "20": 5, "40": 10 };
  const maxYears = span === "all" ? allYears.length : (spanMap[String(span)] || 5);
  const pts = (span === "all" || maxYears >= allYears.length)
    ? allYears
    : allYears.slice(-Math.max(1, maxYears));

  const w = Math.max(300, wrap.clientWidth || 540);
  const h = 250;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);

  if (!pts.length) {
    svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#6B7280" font-size="12">暂无历年每股收益与分红数据</text>`;
    return;
  }

  const hasFcf = !isFin && pts.some(p => p.fwdFcfPerShare !== null && Number.isFinite(p.fwdFcfPerShare));
  const hasPayout = pts.some(p => p.payoutPct !== null && Number.isFinite(p.payoutPct));
  if (legendEl) {
    legendEl.innerHTML =
      `<span class="legend-item"><span class="legend-swatch" style="background:rgba(15,118,110,0.82);"></span><span>每股分红DPS(左·元)</span></span>` +
      `<span class="legend-item"><span class="legend-swatch" style="background:rgba(15,118,110,0.24);"></span><span>每股留存(合计=EPS)</span></span>` +
      (hasFcf ? `<span class="legend-item"><span class="legend-line" style="background:#4F46E5;height:2px;"></span><span>每股FCF(左·元)</span></span>` : "") +
      (hasPayout ? `<span class="legend-item"><span class="legend-line" style="border-top:2px dashed #D97706;height:0;width:12px;background:transparent;"></span><span>派息率(右·%)</span></span>` : "");
  }

  const pad = { l: 48, r: 44, t: 18, b: 36 };
  const plotW = Math.max(120, w - pad.l - pad.r);
  const plotH = Math.max(90, h - pad.t - pad.b);
  const slotW = plotW / pts.length;

  const leftVals = [0];
  const rightVals = [];
  for (const p of pts) {
    if (p.fwdEpsYear !== null && Number.isFinite(p.fwdEpsYear)) leftVals.push(p.fwdEpsYear);
    if (p.fwdDpsYear > 0) leftVals.push(p.fwdDpsYear);
    if (hasFcf && p.fwdFcfPerShare !== null && Number.isFinite(p.fwdFcfPerShare)) leftVals.push(p.fwdFcfPerShare);
    if (p.payoutPct !== null && Number.isFinite(p.payoutPct)) rightVals.push(clamp(p.payoutPct, 0, 150));
  }

  let lMin = Math.min(...leftVals, 0);
  let lMax = Math.max(...leftVals, 0.5);
  const lSpanRaw = Math.max(0.2, lMax - lMin);
  lMax += lSpanRaw * 0.16;
  if (lMin < 0) lMin -= lSpanRaw * 0.16;

  const rMin = 0;
  const rPeak = rightVals.length ? Math.max(60, ...rightVals) : 100;
  const rMax = Math.max(100, Math.min(160, Math.ceil((rPeak * 1.1) / 20) * 20));

  const toLY = (v) => pad.t + plotH - ((v - lMin) / Math.max(1e-4, lMax - lMin)) * plotH;
  const toRY = (v) => pad.t + plotH - ((clamp(v, 0, rMax) - rMin) / Math.max(1, rMax - rMin)) * plotH;

  const fmtPerShareTick = (v) => {
    const abs = Math.abs(v);
    if (abs >= 10) return v.toFixed(0);
    if (abs >= 1) return v.toFixed(1);
    return v.toFixed(2);
  };

  const parts = [];
  parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1" />`);
  for (let i = 0; i <= 4; i++) {
    const lv = lMin + ((lMax - lMin) * i) / 4;
    const py = toLY(lv);
    parts.push(`<line x1="${pad.l}" y1="${py.toFixed(1)}" x2="${pad.l + plotW}" y2="${py.toFixed(1)}" stroke="#F3F4F6" stroke-width="1" />`);
    parts.push(`<text x="${pad.l - 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#0F766E" font-family="JetBrains Mono, monospace">¥${fmtPerShareTick(lv)}</text>`);
    if (hasPayout) {
      const rv = rMin + ((rMax - rMin) * i) / 4;
      parts.push(`<text x="${pad.l + plotW + 5}" y="${(py + 3.5).toFixed(1)}" text-anchor="start" font-size="9" fill="#D97706" font-family="JetBrains Mono, monospace">${rv.toFixed(0)}%</text>`);
    }
  }

  const maxLabels = Math.max(5, Math.min(10, Math.floor(plotW / 44)));
  const step = pts.length > maxLabels ? Math.ceil(pts.length / maxLabels) : 1;
  pts.forEach((p, idx) => {
    const cx = pad.l + (idx + 0.5) * slotW;
    const showLbl = idx === pts.length - 1 || (idx % step === 0 && (pts.length - 1 - idx) * slotW >= 34);
    if (showLbl) {
      parts.push(`<text x="${cx.toFixed(1)}" y="${(pad.t + plotH + 16).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#4B5563" font-family="JetBrains Mono, monospace">${esc(p.label)}</text>`);
    }
  });

  const zeroLY = toLY(0);
  parts.push(`<line x1="${pad.l}" y1="${zeroLY.toFixed(1)}" x2="${pad.l + plotW}" y2="${zeroLY.toFixed(1)}" stroke="#9CA3AF" stroke-width="1" />`);

  const bw = clamp(slotW * 0.52, 4, 28);
  const fcfLinePts = [];
  const payoutLinePts = [];

  pts.forEach((p, idx) => {
    const cx = pad.l + (idx + 0.5) * slotW;
    const eps = p.fwdEpsYear;
    const dps = Math.max(0, p.fwdDpsYear || 0);

    if (eps !== null && Number.isFinite(eps)) {
      if (eps >= 0) {
        const divPart = Math.min(dps, eps);
        const retainedPart = Math.max(0, eps - dps);
        const overDivPart = Math.max(0, dps - eps);
        if (divPart > 1e-4) {
          const yT = toLY(divPart);
          parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, zeroLY - yT).toFixed(1)}" rx="1.5" fill="rgba(15,118,110,0.82)" />`);
        }
        if (retainedPart > 1e-4) {
          const yT = toLY(eps);
          const yB = toLY(divPart);
          parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="1.5" fill="rgba(15,118,110,0.24)" />`);
        }
        if (overDivPart > 1e-4) {
          const yT = toLY(dps);
          const yB = toLY(eps);
          parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - yT).toFixed(1)}" rx="1.5" fill="rgba(217,119,6,0.72)" />`);
        }
      } else {
        const yB = toLY(eps);
        parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${zeroLY.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, yB - zeroLY).toFixed(1)}" rx="1.5" fill="rgba(220,38,38,0.62)" />`);
        if (dps > 1e-4) {
          const yT = toLY(dps);
          parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, zeroLY - yT).toFixed(1)}" rx="1.5" fill="rgba(217,119,6,0.72)" />`);
        }
      }
    } else if (dps > 1e-4) {
      const yT = toLY(dps);
      parts.push(`<rect x="${(cx - bw / 2).toFixed(1)}" y="${yT.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, zeroLY - yT).toFixed(1)}" rx="1.5" fill="rgba(15,118,110,0.82)" />`);
    }

    if (hasFcf && p.fwdFcfPerShare !== null && Number.isFinite(p.fwdFcfPerShare)) {
      fcfLinePts.push({ cx, cy: toLY(p.fwdFcfPerShare) });
    }
    if (hasPayout && p.payoutPct !== null && Number.isFinite(p.payoutPct)) {
      payoutLinePts.push({ cx, cy: toRY(p.payoutPct) });
    }
  });

  if (payoutLinePts.length >= 2) {
    parts.push(`<polyline fill="none" stroke="#D97706" stroke-width="1.6" stroke-dasharray="3 2" points="${payoutLinePts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
  }
  for (const s of payoutLinePts) {
    parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${pts.length > 15 ? "1.9" : "2.6"}" fill="#D97706" stroke="#FFFFFF" stroke-width="1" />`);
  }

  if (fcfLinePts.length >= 2) {
    parts.push(`<polyline fill="none" stroke="#4F46E5" stroke-width="1.9" points="${fcfLinePts.map(s => `${s.cx.toFixed(1)},${s.cy.toFixed(1)}`).join(" ")}" />`);
  }
  for (const s of fcfLinePts) {
    parts.push(`<circle cx="${s.cx.toFixed(1)}" cy="${s.cy.toFixed(1)}" r="${pts.length > 15 ? "2.1" : "2.9"}" fill="#4F46E5" stroke="#FFFFFF" stroke-width="1" />`);
  }

  parts.push(`<text x="${pad.l + 4}" y="${pad.t + 11}" font-size="8.8" fill="#9CA3AF" font-family="Noto Sans SC, sans-serif">前复权口径(元/股)</text>`);
  pts.forEach((p, idx) => {
    parts.push(`<rect class="ea-hover-col" data-ar-idx="${idx}" x="${(pad.l + idx * slotW).toFixed(1)}" y="${pad.t}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`);
  });
  svg.innerHTML = parts.join("");

  if (tt) {
    svg.querySelectorAll(".ea-hover-col[data-ar-idx]").forEach(el => {
      const idx = Number(el.dataset.arIdx);
      const p = pts[idx];
      el.addEventListener("mouseenter", () => {
        const epsColor = (p.fwdEpsYear ?? 0) >= 0 ? "#6EE7B7" : "#FCA5A5";
        const epsYoYStr = p.epsYoYPct !== null ? ` (${fmtPct(p.epsYoYPct, 1, true)})` : "";
        const bbTag = p.buybackYieldPct === null
          ? "--"
          : `${p.buybackYieldPct > 0 ? "+" : ""}${p.buybackYieldPct.toFixed(2)}%${p.buybackNote ? ` (${p.buybackNote})` : ""}`;
        tt.innerHTML = `
          <div class="tt-date">${esc(p.year)}年${p.isYtd ? " (TTM口径)" : ""} · 前复权每股回报</div>
          <div class="tt-row"><span class="tt-lbl">每股净收益 (EPS)</span><span class="tt-val" style="color:${epsColor};">${p.fwdEpsYear != null ? "¥" + p.fwdEpsYear.toFixed(2) : "--"}${esc(epsYoYStr)}</span></div>
          <div class="tt-row"><span class="tt-lbl">每股分红 (DPS) / 派息率</span><span class="tt-val" style="color:#FBBF24;">¥${p.fwdDpsYear.toFixed(2)} / ${p.payoutPct != null ? p.payoutPct.toFixed(0) + "%" : "--"}</span></div>
          <div class="tt-row"><span class="tt-lbl">每股留存收益 (EPS−DPS)</span><span class="tt-val">${p.fwdRetainedEps != null ? "¥" + p.fwdRetainedEps.toFixed(2) : "--"}</span></div>
          ${!isFin ? `<div class="tt-row"><span class="tt-lbl">每股自由现金流 (FCF/股)</span><span class="tt-val" style="color:#A5B4FC;">${p.fwdFcfPerShare != null ? "¥" + p.fwdFcfPerShare.toFixed(2) : "--"}</span></div>` : ""}
          <div class="tt-row"><span class="tt-lbl">每股净资产 / 账面含息回报</span><span class="tt-val">${p.fwdBvpsYear != null ? "¥" + p.fwdBvpsYear.toFixed(2) : "--"} / ${p.intrinsicRoePct != null ? fmtPct(p.intrinsicRoePct, 1, true) : "--"}</span></div>
          <div class="tt-row"><span class="tt-lbl">参考：当年股息率 / 净回购</span><span class="tt-val">${p.divYieldPct != null ? p.divYieldPct.toFixed(2) + "%" : "--"} / ${esc(bbTag)}</span></div>
        `;
        tt.style.display = "block";
        const cx = pad.l + (idx + 0.5) * slotW;
        const tw = Math.min(tt.offsetWidth || 255, w - 12);
        const tx = clamp(cx + 12 + tw > w ? cx - tw - 12 : cx + 12, 6, Math.max(6, w - tw - 6));
        tt.style.left = `${tx}px`;
        tt.style.top = `${Math.max(6, pad.t + 6)}px`;
      });
      el.addEventListener("mouseleave", () => { tt.style.display = "none"; });
    });
  }
}

// ==================== Chart Help Popover ====================

let _eaHelpCtx = { isFinancial: false, chartMode: "capex_fcf", shMode: "cash_shares" };
let _eaHelpBound = false;

function getChartHelpSpec(key, isFin, chartMode, shMode = "cash_shares") {
  if (key === "waterfall") {
    return isFin
      ? {
          title: "单季利润转化与隐含 OCI（瀑布桥）",
          what: "拆解当季营收→营业利润→归母净利，并对照表外隐含 OCI 与综合收益。",
          terms: "隐含 OCI = Δ净资产 − 净利润 + 派息，衡量未进利润表的公允价值浮盈/亏。",
          conclusions: [
            "净利承压但隐含 OCI 大正 → 资产端有表外浮盈缓冲（常见于险企/银行）。",
            "净利漂亮但隐含 OCI 大负 → 谨防利润表掩盖净资产真实缩水。"
          ]
        }
      : {
          title: "单季利润转化与非核心损益拆解（瀑布桥）",
          what: "还原当季营收扣除成本费用后，主业赚了多少、非核心撑了多少、真现金收回多少。",
          terms: "主业 = 营收 − 营业总成本；非核心 = 投资/公允变动/补助/减值等；OCF/FCF 为经营/自由现金流。",
          conclusions: [
            "主业高且 OCF ≈ 归母净利 → 盈利含金量高、主业扎实。",
            "非核心柱子占比大或方向与主业相反 → 业绩靠一次性收益/炒股撑起，持续性存疑。"
          ]
        };
  }
  if (key === "main_trend") {
    if (!isFin && chartMode === "capex_fcf") {
      return {
        title: "资本开支与自由现金流周期（CapEx）",
        what: "追踪近 4 季滚动 OCF、CapEx、FCF 及扩产强度（CapEx/OCF、CapEx/营收）。",
        terms: "TTM = 近 4 季滚动合计；CapEx = 购建固定/无形资产现金；FCF = OCF − CapEx。",
        conclusions: [
          "CapEx/OCF > 100% 且 FCF 转负 → 重资本扩产期，关注后续产能消化与折旧压力。",
          "CapEx 从高位回落、FCF 转正放大 → 资本开支见顶，进入收获与高分红拐点。"
        ]
      };
    }
    return isFin
      ? {
          title: "单季净利润 vs 隐含 OCI（利润来源）",
          what: "对照历季账面净利润与表外隐含 OCI，看净资产真实增值节奏。",
          terms: "综合收益 = 净利润 + 隐含 OCI；金融业投资浮盈常在 OCI 中波动。",
          conclusions: [
            "综合收益长期稳步高于或匹配净利 → 账面业绩扎实。",
            "连续多季 OCI 大幅为负 → 资产端估值承压，警惕后续传导至利润表。"
          ]
        }
      : {
          title: "核心经营利润 vs 非核心损益（利润来源）",
          what: "拉长周期看利润总额是由主业稳步推动，还是频繁靠非核心损益起伏。",
          terms: "核心经营利润 = 剔除投资/公允/补助/减值后的纯主业利润。",
          conclusions: [
            "绿色主业柱子稳健抬升、黄色非核心接近 0 → 高质量内生增长。",
            "主业下滑但非核心反复顶高 → 靠卖资产/理财/补助粉饰业绩。"
          ]
        };
  }
  if (key === "working_cap") {
    return isFin
      ? {
          title: "期末净资产与隐含 OCI 占比",
          what: "观察金融公司净资产扩张斜率，以及单季表外 OCI 对净资产的冲击幅度。",
          terms: "隐含 OCI / 净资产：衡量单季债市/股市波动对净资产的直接扰动比例。",
          conclusions: [
            "净资产平稳抬升、OCI 波动温和 → 资产负债表稳健。",
            "OCI 连续剧烈负波动 → 权益资产或久期敞口较大，需盯紧市场利率与股市波动。"
          ]
        }
      : {
          title: "压货囤货与营运资金占用",
          what: "监控存货周转天数(DIO)、应收周转天数(DSO)及 TTM 净利−OCF（营运吞噬）。",
          terms: "DSO = 应收/TTM营收×365；DIO = 存货(代理)/TTM成本×365；净利−OCF > 0 表示利润被应收/存货吃掉。",
          conclusions: [
            "DSO 明显拉长 + 营运吞噬转正 → 警惕放宽账期、向渠道压货冲营收。",
            "DIO 连续多季上行突破 3Y 中位 → 需核查是主动备料，还是下游滞销囤货。"
          ]
        };
  }
  if (key === "margin_expense") {
    return isFin
      ? {
          title: "金融营业利润率与有效税率",
          what: "跟踪单季营业利润率、TTM 税前利润率与有效税率的变化。",
          terms: "有效税率 = 所得税费用 / 利润总额，可侧面反映免税国债配置或递延税变化。",
          conclusions: [
            "营业利润率稳定或抬升 → 息差/赔付率或费用控制向好。",
            "利润率骤降伴随税率剧烈跳变 → 留意信用减值拨备计提或一次性税务调整。"
          ]
        }
      : {
          title: "毛利率、销管费用率与研发投入",
          what: "对照单季毛利率与销+管费用率（TTM/单季）及单季研发费用率。",
          terms: "销+管率 = (销售+管理费用)/营收；研发率 = 研发费用/营收；毛销差体现真实定价权。",
          conclusions: [
            "毛利率抬升 + 销管率下行 → 品牌定价权强、规模效应释放。",
            "毛利率下滑且靠砍研发/砍销售撑利润 → 竞争力受损信号；反之研发稳增代表长期投入。"
          ]
        };
  }
  if (key === "dupont") {
    return isFin
      ? {
          title: "资本回报与杜邦拆解（金融）",
          what: "拆解 TTM ROE、ROA 与权益乘数，判断回报来自资产盈利能力还是高杠杆。",
          terms: "ROE ≈ ROA × 权益乘数；权益乘数 = 总资产 / 归母净资产。",
          conclusions: [
            "ROA 稳健抬升带动 ROE → 资产质量与息差/承保盈利真正改善。",
            "ROA 下滑仅靠拉高权益乘数保 ROE → 杠杆偏高，安全边际收窄。"
          ]
        }
      : {
          title: "资本回报与杜邦三因子拆解",
          what: "追踪 TTM ROE、ROIC 与净利率、总资产周转率，看赚钱效率的真实驱动力。",
          terms: "ROE = 净利率 × 资产周转率 × 权益乘数；ROIC 剔除杠杆干扰，衡量投入资本真实回报。",
          conclusions: [
            "ROIC/ROE 长期 ≥ 15% 且与净利率/周转率共振 → 具备强护城河的优质复利生意。",
            "ROIC 从谷底拐头 + CapEx 收缩 → 周期出清、业绩反转的高赔率信号。"
          ]
        };
  }
  if (key === "cash_debt") {
    return isFin
      ? {
          title: "资产扩张与杠杆倍数（金融）",
          what: "观察总资产、净资产扩张节奏以及权益乘数的长期趋势。",
          terms: "权益乘数 = 总资产 / 归母净资产，反映金融机构的资本杠杆水平。",
          conclusions: [
            "净资产增速跟上总资产、杠杆稳定 → 内生资本充足，无需频繁融资稀释。",
            "资产猛扩但杠杆持续攀升 → 关注资本充足率与再融资压力。"
          ]
        }
      : {
          title: "现金债务安全与产业链话语权",
          what: "对照货币资金、债务、净现金，以及资产负债率与无息经营负债占比。",
          terms: "净现金 = 现金 − 债务；无息经营负债(OPM) = 总负债 − 有息债务，含应付账款/预收款。",
          conclusions: [
            "净现金持续抬升 → 资产负债表极安全，具备提分红/回购潜力。",
            "负债率偏高但无息负债占比高 → 靠占用上下游资金运转，反而是强话语权；若现金与有息债同暴增则警惕存贷双高。"
          ]
        };
  }
  if (key === "shareholder") {
    if (shMode === "annual_return") {
      return {
        title: "股东历年回报（前复权每股收益 EPS / 分红 DPS / FCF）",
        what: "剔除股价估值波动，按统一前复权股本看每年每一股赚了多少钱(EPS)、分给股东多少(DPS)、留存再投资多少，并对照每股 FCF 与派息率。",
        terms: "EPS = 每股分红(DPS) + 每股留存收益；前复权口径已剥离送转拆股，自然体现回购增厚与增发稀释。",
        conclusions: [
          "EPS 柱子年年拔高且深绿分红层变厚、每股 FCF 紧跟或高于 EPS → 顶级真复利印钞机。",
          "利润总额在涨但前复权 EPS 停滞 → 频繁增发稀释吃掉了每股价值；若橙色超额分红或 FCF 远低于 EPS，警惕吃老本。"
        ]
      };
    }
    return {
      title: "股东回报、真分红与股本变化",
      what: `对比 ${isFin ? "TTM 归母净利" : "TTM FCF"} 与 TTM 现金分红，并叠加剔除送转后的还原股本指数。`,
      terms: "还原股本指数(首期=100)已剥离送转拆股影响：<100 代表回购注销，>100 代表定增/转债稀释。",
      conclusions: [
        isFin
          ? "分红稳定且股本不扩张 → 扎实的红利回报型标的。"
          : "分红 ≤ FCF 且还原股本下降 → 真金白银回馈股东（真红利+回购注销）。",
        isFin
          ? "股本持续上行 → 留意频繁融资对每股价值的摊薄。"
          : "分红长期大于 FCF 或股本不断上行 → 谨防借钱分红、吃老本或高频增发稀释。"
      ]
    };
  }
  return {
    title: "成长质量与经营杠杆（三增速剪刀差）",
    what: isFin
      ? "对比单季营收、营业利润与归母净利的同比增速剪刀差（纵轴钳位 -120%~+200%，悬停看真值）。"
      : "对比单季营收、主业利润与 OCF 的同比增速剪刀差（纵轴钳位 -120%~+200%，悬停看真值）。",
    terms: "经营杠杆 = 利润增速相对营收增速的弹性；正剪刀差代表固定成本摊薄带来利润加速。",
    conclusions: isFin
      ? [
          "营业利润增速跑赢营收 → 成本/拨备压力减轻，盈利弹性释放。",
          "营收增长但利润转负 → 关注资产减值计提或投资损益拖累。"
        ]
      : [
          "营收加速 + 主业利润增速 > 营收增速 → 正经营杠杆主升浪。",
          "营收涨但主业利润掉头向下 → 增收不增利（价格战/内卷）；OCF 长期跑输利润 → 谨防纸面富贵。"
        ]
  };
}

function initEarningsHelpPopovers() {
  if (_eaHelpBound) return;
  const pop = document.getElementById("ea-help-popover");
  if (!pop) return;
  _eaHelpBound = true;

  const showPop = (badge) => {
    const key = badge.dataset.eaHelp || "";
    const spec = getChartHelpSpec(key, _eaHelpCtx.isFinancial, _eaHelpCtx.chartMode, _eaHelpCtx.shMode);
    pop.innerHTML = `
      <div class="ehp-title">${esc(spec.title)}</div>
      <div class="ehp-sec"><strong>看什么：</strong>${esc(spec.what)}</div>
      <div class="ehp-sec"><strong>术语：</strong>${esc(spec.terms)}</div>
      <div class="ehp-sec"><strong>结论参考：</strong><ul>${spec.conclusions.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>
    `;
    pop.style.display = "block";
    const rect = badge.getBoundingClientRect();
    const pw = pop.offsetWidth || 320;
    const ph = pop.offsetHeight || 160;
    let left = rect.left + rect.width / 2 - pw / 2;
    left = clamp(left, 10, Math.max(10, window.innerWidth - pw - 10));
    let top = rect.bottom + 8;
    if (top + ph > window.innerHeight - 10) {
      top = Math.max(10, rect.top - ph - 8);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };
  const hidePop = () => { pop.style.display = "none"; };

  document.querySelectorAll(".ea-help-badge[data-ea-help]").forEach(badge => {
    badge.addEventListener("mouseenter", () => showPop(badge));
    badge.addEventListener("mouseleave", hidePop);
    badge.addEventListener("focus", () => showPop(badge));
    badge.addEventListener("blur", hidePop);
  });
  window.addEventListener("scroll", hidePop, { passive: true });
}

// ==================== DOM Controller ====================

export function renderEarningsAudit() {
  const finData = STATE.stock.valFinData || STATE.stock.finData;
  const shareData = STATE.stock.shareData;
  const selPeriod = document.getElementById("sel-ea-period");
  const summaryEl = document.getElementById("ea-summary-bar");
  const kpiGrid = document.getElementById("ea-kpi-grid");
  const tbody = document.getElementById("ea-checks-tbody");
  const descEl = document.getElementById("ea-header-desc");
  if (!summaryEl || !kpiGrid || !tbody) return;

  const report = analyzeEarningsReport(finData, shareData, {
    periodLabel: STATE.stock.eaPeriod || "",
    klineData: STATE.stock.valKlineData || STATE.stock.klineData || null
  });

  if (!report.ready) {
    summaryEl.innerHTML = `<span class="flat">暂无财报数据可供体检</span>`;
    kpiGrid.innerHTML = "";
    tbody.innerHTML = `<tr><td colspan="5" class="center flat" style="padding:20px;">暂无财报数据</td></tr>`;
    return;
  }

  if (selPeriod) {
    const optsHtml = report.availablePeriods.map((p, i) =>
      `<option value="${esc(p.label)}"${p.label === report.target.label ? " selected" : ""}>${esc(p.label)}${i === 0 ? " (最新)" : ""}</option>`
    ).join("");
    selPeriod.innerHTML = optsHtml;
    STATE.stock.eaPeriod = report.target.label;
  }

  if (descEl) {
    descEl.textContent = report.isInsurance
      ? `${report.target.label}（报告期末 ${report.target.periodEnd || "--"} · 披露日 ${report.target.reportDate || "--"}）· IFRS 9/17 隐含 OCI 与净资产真实增值透视（对比利润表净利与表外浮盈缓冲）`
      : (report.isFinancial
        ? `${report.target.label}（报告期末 ${report.target.periodEnd || "--"} · 披露日 ${report.target.reportDate || "--"}）· 金融业营收/营业利润拆解与净资产隐含 OCI 综合收益校验`
        : `${report.target.label}（报告期末 ${report.target.periodEnd || "--"} · 披露日 ${report.target.reportDate || "--"}）· 自动拆解单季主业与非核心损益波动，并排查压货、囤货代理与现金含金量异常`);
  }

  const wfTitleEl = document.getElementById("ea-waterfall-title");
  const wfSubEl = document.getElementById("ea-waterfall-sub");
  const capexBtn = document.getElementById("btn-ea-mode-capex");
  const profitBtn = document.getElementById("btn-ea-mode-profit");
  if (wfTitleEl) wfTitleEl.textContent = report.isFinancial ? "单季利润转化与表外隐含 OCI 对照（瀑布桥）" : "单季利润转化与非核心损益拆解（瀑布桥）";
  if (wfSubEl) wfSubEl.textContent = report.isFinancial ? "对比账面净利与净资产真实增值" : "识别非核心收益撑利润";
  if (capexBtn) capexBtn.classList.toggle("hidden", report.isFinancial);
  if (profitBtn) profitBtn.textContent = report.isFinancial ? "净利vsOCI" : "利润来源";

  const { fail, warn, clue = 0, pass } = report.counts;
  const scopeNote = report.isInsurance
    ? (report.hasExactOci ? "保险新准则口径（精确 OCI 科目）" : "保险新准则口径（干净盈余倒推隐含 OCI · 含FVOCI权益/债/准备金净额）")
    : (report.isFinancial
      ? `金融业口径（投资收益计入营收）· ${report.hasExactOci ? "精确 OCI" : "干净盈余隐含 OCI"}`
      : `${report.invProfile?.label || "一般实业"} · ${report.hasExactInventory ? "精确存货" : "代理存货(多期连增)"} · ${report.hasExactShortDebt ? "精确短债" : "存贷×债务代理"}`);

  summaryEl.innerHTML = `
    <div class="ea-summary-left">
      <span class="status-pill ${fail > 0 ? "pill-fail" : "pill-pass"}">${fail} 项异常</span>
      <span class="status-pill ${warn > 0 ? "pill-warn" : "pill-pass"}">${warn} 项关注</span>
      <span class="status-pill ${clue > 0 ? "pill-clue" : "pill-clue-muted"}">${clue} 项藏利线索</span>
      <span class="status-pill pill-pass">${pass} 项正常</span>
      <span class="ea-verdict">${esc(report.verdict)}</span>
    </div>
    <span class="mini-pill" title="若后端后续补齐 other_comprehensive_income / goodwill / asset_impairment_loss / contract_liabilities / invest_income / inventory 细分字段，系统将自动切换精确科目">${esc(scopeNote)}</span>
  `;

  const t = report.target;
  const k = report.kpis;
  const fmtDelta = (v, unit = "%") => v === null ? "--" : `<span class="${clsSign(v)}">${v > 0 ? "+" : ""}${v.toFixed(1)}${unit}</span>`;
  const ncColor = (k.qNonCoreSharePct !== null && k.qNonCoreSharePct >= 35) || (k.nonCoreSwingSharePct !== null && k.nonCoreSwingSharePct >= 60)
    ? "var(--crimson)"
    : ((k.qNonCoreSharePct !== null && k.qNonCoreSharePct >= 20) ? "var(--ochre)" : "var(--ink)");

  if (report.isFinancial) {
    const opMarginPct = (t.qOpProf !== null && t.qRev > 1e6) ? (t.qOpProf / t.qRev) * 100 : null;
    const ociSignificantPos = t.qImpliedOci !== null && t.qImpliedOci > 0 && t.equity > 1e6 && (t.qImpliedOci / t.equity) >= 0.01;
    const ociColor = (t.qImpliedOci ?? 0) < 0 ? "var(--crimson)" : (ociSignificantPos ? "#4F46E5" : "var(--ink)");
    const compColor = (t.qComprehensiveIncome ?? 0) < 0 ? "var(--crimson)" : "#0F766E";
    kpiGrid.innerHTML = `
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季营收 (${esc(t.label)})</div>
        <div class="ea-kpi-val" style="color:${(t.qRev ?? 0) < 0 ? "var(--crimson)" : "var(--ink)"};">${esc(fmtMoneyShort(t.qRev))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qRevYoY)} · 环比 ${fmtDelta(k.qRevQoQ)}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季营业利润</div>
        <div class="ea-kpi-val" style="color:${(t.qOpProf ?? 0) < 0 ? "var(--crimson)" : "var(--ink)"};">${esc(fmtMoneyShort(t.qOpProf))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qOpProfYoY)} · 营业率 ${opMarginPct != null ? opMarginPct.toFixed(1) + "%" : "--"}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季隐含 OCI (表外浮盈)</div>
        <div class="ea-kpi-val" style="color:${ociColor};">${esc(t.qImpliedOci != null && t.qImpliedOci > 0 ? "+" + fmtMoneyShort(t.qImpliedOci) : fmtMoneyShort(t.qImpliedOci))}</div>
        <div class="ea-kpi-sub">Δ净资产 ${esc(fmtMoneyShort(t.qEquityDelta))} · 除权派息 ${esc(fmtMoneyShort(t.qExactCommonDiv || 0))}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季归母净利润</div>
        <div class="ea-kpi-val" style="color:${(t.qParentNp ?? 0) < 0 ? "var(--crimson)" : "var(--ink)"};">${esc(fmtMoneyShort(t.qParentNp))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qNpYoY)} · 环比 ${fmtDelta(k.qNpQoQ)}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季隐含综合收益</div>
        <div class="ea-kpi-val" style="color:${compColor};">${esc(fmtMoneyShort(t.qComprehensiveIncome))}</div>
        <div class="ea-kpi-sub">TTM综合 ${esc(fmtMoneyShort(t.ttmComprehensiveIncome))} · 占净资产 ${t.qOciToEquityPct != null ? (t.qOciToEquityPct > 0 ? "+" : "") + t.qOciToEquityPct.toFixed(1) + "%" : "--"}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">期末净资产 / 负债率</div>
        <div class="ea-kpi-val">${esc(fmtMoneyShort(t.equity))}</div>
        <div class="ea-kpi-sub">负债率 ${t.debtRatioPct != null ? t.debtRatioPct.toFixed(1) + "%" : "--"} · 归母占比 ${t.qParentSharePct != null ? t.qParentSharePct.toFixed(1) + "%" : "--"}</div>
      </div>
    `;
  } else {
    kpiGrid.innerHTML = `
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季营收 (${esc(t.label)})</div>
        <div class="ea-kpi-val">${esc(fmtMoneyShort(t.qRev))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qRevYoY)} · 环比 ${fmtDelta(k.qRevQoQ)}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季核心经营利润(主业)</div>
        <div class="ea-kpi-val" style="color:${(t.qCoreOp ?? 0) < 0 ? "var(--crimson)" : "var(--ink)"};">${esc(fmtMoneyShort(t.qCoreOp))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qCoreOpYoY)} · 主业率 ${t.qCoreOpMarginPct != null ? t.qCoreOpMarginPct.toFixed(1) + "%" : "--"}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季非核心损益净额</div>
        <div class="ea-kpi-val" style="color:${ncColor};">${esc(fmtMoneyShort(t.qNonCoreNet))}</div>
        <div class="ea-kpi-sub">占利润 ${k.qNonCoreSharePct != null ? k.qNonCoreSharePct.toFixed(1) + "%" : "--"} · 波动贡献 ${k.nonCoreSwingSharePct != null ? k.nonCoreSwingSharePct.toFixed(0) + "%" : "--"}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季归母净利润</div>
        <div class="ea-kpi-val" style="color:${(t.qParentNp ?? 0) < 0 ? "var(--crimson)" : "var(--ink)"};">${esc(fmtMoneyShort(t.qParentNp))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qNpYoY)} · 环比 ${fmtDelta(k.qNpQoQ)}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季 OCF / 净现比</div>
        <div class="ea-kpi-val">${esc(fmtMoneyShort(t.qOcf))}</div>
        <div class="ea-kpi-sub">同比 ${fmtDelta(k.qOcfYoY)} · TTM净现 ${t.ttmCashConv != null ? t.ttmCashConv.toFixed(2) + "x" : "--"}</div>
      </div>
      <div class="ea-kpi-card">
        <div class="ea-kpi-lbl">单季毛利率 / 营运占用</div>
        <div class="ea-kpi-val">${t.qGrossMarginPct != null ? t.qGrossMarginPct.toFixed(1) + "%" : "--"}</div>
        <div class="ea-kpi-sub">毛利同比 ${fmtDelta(k.qGmYoYPp, "pp")} · 存货代理 ${fmtDelta(k.invYoY)}</div>
      </div>
    `;
  }

  let chartMode = STATE.stock.eaChartMode === "profit_mix" ? "profit_mix" : "capex_fcf";
  if (report.isFinancial) {
    chartMode = "profit_mix";
  }
  const allTrendLen = (report.trendAll || report.trend8 || []).length;
  const resolveSpan = (val, fallback = "20") => {
    const s = String(val || "");
    if (s === "8" || s === "20" || s === "40" || s === "all") return s;
    if (s === "36") return "40";
    return String(fallback);
  };
  const spanCount = (spanVal) => (spanVal === "all" ? allTrendLen : Math.min(Number(spanVal), allTrendLen || Number(spanVal)));
  const spanPrefix = (spanVal) => {
    const n = spanCount(spanVal);
    return spanVal === "all" ? `全期 ${n} 季` : `近 ${n} 季`;
  };
  const syncSpanSeg = (segId, spanVal) => {
    document.querySelectorAll(`#${segId} button`).forEach(b => {
      b.classList.toggle("active", b.dataset.val === String(spanVal));
    });
  };

  const mainFallback = chartMode === "capex_fcf" ? "20" : "8";
  const effSpan = resolveSpan(STATE.stock.eaTrendSpan, mainFallback);

  const trendTitleEl = document.getElementById("ea-trend-title");
  if (trendTitleEl) {
    if (chartMode === "capex_fcf") {
      trendTitleEl.textContent = `${spanPrefix(effSpan)}资本开支`;
    } else {
      trendTitleEl.textContent = report.isFinancial ? `${spanPrefix(effSpan)}净利OCI` : `${spanPrefix(effSpan)}利润来源`;
    }
  }
  syncSpanSeg("seg-ea-trend-span", effSpan);
  document.querySelectorAll("#seg-ea-chart-mode button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === chartMode);
  });

  const shMode = STATE.stock.eaShareholderMode === "annual_return" ? "annual_return" : "cash_shares";
  _eaHelpCtx = { isFinancial: report.isFinancial, chartMode, shMode };
  initEarningsHelpPopovers();

  const wcSpan = resolveSpan(STATE.stock.eaWcSpan, "20");
  const wcTitleEl = document.getElementById("ea-wc-title");
  if (wcTitleEl) {
    wcTitleEl.textContent = report.isFinancial ? `${spanPrefix(wcSpan)}净资产OCI` : `${spanPrefix(wcSpan)}压货囤货`;
  }
  syncSpanSeg("seg-ea-wc-span", wcSpan);

  const meSpan = resolveSpan(STATE.stock.eaMeSpan, "20");
  const meTitleEl = document.getElementById("ea-me-title");
  if (meTitleEl) {
    meTitleEl.textContent = report.isFinancial ? `${spanPrefix(meSpan)}营业利润率` : `${spanPrefix(meSpan)}毛利费用`;
  }
  syncSpanSeg("seg-ea-me-span", meSpan);

  const dupontSpan = resolveSpan(STATE.stock.eaDupontSpan, "20");
  const dupontTitleEl = document.getElementById("ea-dupont-title");
  if (dupontTitleEl) {
    dupontTitleEl.textContent = `${spanPrefix(dupontSpan)}资本回报与杜邦`;
  }
  syncSpanSeg("seg-ea-dupont-span", dupontSpan);

  const debtSpan = resolveSpan(STATE.stock.eaDebtSpan, "20");
  const debtTitleEl = document.getElementById("ea-debt-title");
  if (debtTitleEl) {
    debtTitleEl.textContent = report.isFinancial ? `${spanPrefix(debtSpan)}资产与杠杆` : `${spanPrefix(debtSpan)}现金债务与话语权`;
  }
  syncSpanSeg("seg-ea-debt-span", debtSpan);

  const shSpan = resolveSpan(STATE.stock.eaShareholderSpan, "20");
  const shTitleEl = document.getElementById("ea-sh-title");
  if (shTitleEl) {
    if (shMode === "annual_return") {
      const totalYrs = (report.annualReturns || []).filter(p => p.fwdEpsYear !== null || p.fwdDpsYear > 0).length;
      const yrMap = { "8": 3, "20": 5, "40": 10 };
      const shownYrs = shSpan === "all" ? totalYrs : Math.min(yrMap[shSpan] || 5, totalYrs || (yrMap[shSpan] || 5));
      shTitleEl.textContent = shSpan === "all" ? `全期 ${shownYrs} 年股东历年回报` : `近 ${shownYrs} 年股东历年回报`;
    } else {
      shTitleEl.textContent = `${spanPrefix(shSpan)}股东回报与股本`;
    }
  }
  const shSpanLabels = shMode === "annual_return"
    ? { "8": "3年", "20": "5年", "40": "10年", "all": "全期" }
    : { "8": "8季", "20": "20季", "40": "40季", "all": "全期" };
  document.querySelectorAll("#seg-ea-sh-span button").forEach(b => {
    const v = b.dataset.val;
    if (shSpanLabels[v]) b.textContent = shSpanLabels[v];
    b.classList.toggle("active", v === String(shSpan));
  });
  document.querySelectorAll("#seg-ea-sh-mode button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === shMode);
  });

  const shFinEl = document.getElementById("ea-sh-fin-strip");
  if (shFinEl) {
    const sf = report.shareholderFin || {};
    const hasSf = [sf.divToFinAll, sf.divToFin5y, sf.cumDivAll, sf.cumEqFinAll].some(v => v !== null && Number.isFinite(v));
    if (!hasSf) {
      shFinEl.classList.add("hidden");
      shFinEl.innerHTML = "";
    } else {
      const fmtRatio = (v, infLbl) => {
        if (v === null || !Number.isFinite(v)) return `<strong class="mono">--</strong>`;
        if (v >= 9990) return `<strong class="mono" style="color:var(--emerald);">${esc(infLbl)}</strong>`;
        const col = v >= 1.0 ? "var(--emerald)" : (v >= 0.5 ? "var(--ochre)" : "var(--crimson)");
        return `<strong class="mono" style="color:${col};">${v.toFixed(2)}x</strong>`;
      };
      const sinceLbl = sf.sinceYr ? `${String(sf.sinceYr).slice(-2)}起` : "上市起";
      const allTag = (sf.divToFinAll !== null && Number.isFinite(sf.divToFinAll))
        ? ` <span style="font-size:10.5px;color:${sf.divToFinAll >= 1.0 ? "var(--emerald)" : "var(--crimson)"};">${sf.divToFinAll >= 1.0 ? "净反哺" : "净抽血"}</span>`
        : "";
      const y5Val = (sf.netShYield5y !== null && Number.isFinite(sf.netShYield5y)) ? sf.netShYield5y : null;
      const y5Html = y5Val !== null
        ? `<strong class="mono" style="color:${y5Val >= 3.0 ? "var(--emerald)" : (y5Val >= 1.0 ? "var(--ochre)" : (y5Val >= 0 ? "var(--ink)" : "var(--crimson)"))};">${y5Val > 0 ? "+" : ""}${y5Val.toFixed(2)}%/年</strong>`
        : `<strong class="mono">--</strong>`;
      const f5Sub = (sf.divToFin5y !== null && Number.isFinite(sf.divToFin5y))
        ? ` <span class="mono" style="font-size:10.5px;color:var(--ink-faint);">${sf.divToFin5y >= 9990 ? "5Y无再融资" : `5Y ${sf.divToFin5y.toFixed(2)}x`}</span>`
        : "";
      const net = (sf.cumDivAll !== null && sf.cumEqFinAll !== null) ? (sf.cumDivAll - sf.cumEqFinAll) : null;
      const netColor = net === null ? "var(--ink)" : (net >= 0 ? "var(--emerald)" : "var(--crimson)");
      shFinEl.classList.remove("hidden");
      shFinEl.innerHTML = `
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">全史回报/融资 (${esc(sinceLbl)} · 门槛)</span><div>${fmtRatio(sf.divToFinAll, "无融资(∞)")}${allTag}</div></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">5Y年均净回报 / 再融资</span><div>${y5Html}${f5Sub}</div></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">累计分红+回购 (${esc(sinceLbl)})</span><strong class="mono">${esc(sf.cumDivAll !== null ? fmtMoneyShort(sf.cumDivAll) : "--")}</strong></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">累计股权融资 / 净反哺</span><strong class="mono">${esc(sf.cumEqFinAll !== null ? fmtMoneyShort(sf.cumEqFinAll) : "--")} <span style="font-size:10.5px;color:${netColor};">${net !== null ? `(${net >= 0 ? "+" : ""}${fmtMoneyShort(net)})` : ""}</span></strong></div>
      `;
    }
  }

  const growthSpan = resolveSpan(STATE.stock.eaGrowthSpan, "20");
  const growthTitleEl = document.getElementById("ea-growth-title");
  if (growthTitleEl) {
    growthTitleEl.textContent = `${spanPrefix(growthSpan)}三增速剪刀差`;
  }
  syncSpanSeg("seg-ea-growth-span", growthSpan);

  const growthStripEl = document.getElementById("ea-growth-strip");
  if (growthStripEl) {
    const k = report.kpis || {};
    const t = report.target || {};
    const isFin = Boolean(report.isFinancial);
    const revYoY = Number.isFinite(k.qRevYoY) ? k.qRevYoY : null;
    const profYoY = isFin
      ? (Number.isFinite(k.qOpProfYoY) ? k.qOpProfYoY : null)
      : (Number.isFinite(k.qCoreOpYoY) ? k.qCoreOpYoY : (Number.isFinite(k.qOpProfYoY) ? k.qOpProfYoY : null));
    const ocfYoY = Number.isFinite(k.qOcfYoY) ? k.qOcfYoY : null;
    const cashConv = Number.isFinite(t.ttmCashConv) ? t.ttmCashConv : null;
    const profRevSpread = (profYoY !== null && revYoY !== null) ? (profYoY - revYoY) : null;
    const ocfProfSpread = (ocfYoY !== null && profYoY !== null) ? (ocfYoY - profYoY) : null;
    const hasGrowth = [revYoY, profYoY, ocfYoY, cashConv].some(v => v !== null);
    if (!hasGrowth) {
      growthStripEl.classList.add("hidden");
      growthStripEl.innerHTML = "";
    } else {
      const fmtSgn = (v, unit = "%") => {
        if (v === null || !Number.isFinite(v)) return `<span class="flat">--</span>`;
        const col = v >= 0 ? "var(--emerald)" : "var(--crimson)";
        return `<span style="color:${col};">${v >= 0 ? "+" : ""}${v.toFixed(1)}${unit}</span>`;
      };
      const prCol = profRevSpread === null ? "var(--ink)" : (profRevSpread >= 0 ? "var(--emerald)" : (profRevSpread < -10 ? "var(--crimson)" : "var(--ochre)"));
      const prTag = profRevSpread === null ? "" : (profRevSpread >= 0 ? "弹性扩张" : (profRevSpread < -10 ? "增收不增利" : "略承压"));
      const opCol = ocfProfSpread === null ? "var(--ink)" : (ocfProfSpread >= -5 ? "var(--emerald)" : (ocfProfSpread < -25 ? "var(--crimson)" : "var(--ochre)"));
      const opTag = ocfProfSpread === null ? "" : (ocfProfSpread >= -5 ? "现金印证" : (ocfProfSpread < -25 ? "回款滞后" : "基本匹配"));
      const convCol = cashConv === null ? "var(--ink-muted)" : (cashConv >= 0.85 ? "var(--emerald)" : (cashConv < 0.5 ? "var(--crimson)" : "var(--ochre)"));
      growthStripEl.classList.remove("hidden");
      growthStripEl.innerHTML = `
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">当季营收 / ${isFin ? "营业利润" : "主业利润"} YoY (${esc(t.label || "--")})</span><strong class="mono">${fmtSgn(revYoY)} <span class="flat">/</span> ${fmtSgn(profYoY)}</strong></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">当季 OCF 同比 / TTM净现比</span><strong class="mono">${fmtSgn(ocfYoY)} <span style="font-size:10.5px;color:${convCol};">${cashConv !== null ? `(${cashConv.toFixed(2)}x)` : ""}</span></strong></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">利润−营收剪刀差 (经营杠杆)</span><strong class="mono" style="color:${prCol};">${profRevSpread !== null ? `${profRevSpread >= 0 ? "+" : ""}${profRevSpread.toFixed(1)}pp` : "--"} ${prTag ? `<span style="font-size:10.5px;font-weight:600;">${esc(prTag)}</span>` : ""}</strong></div>
        <div class="ea-sh-fin-item"><span class="ea-sh-fin-lbl">现金流−利润剪刀差 (盈利兑现)</span><strong class="mono" style="color:${opCol};">${ocfProfSpread !== null ? `${ocfProfSpread >= 0 ? "+" : ""}${ocfProfSpread.toFixed(1)}pp` : "--"} ${opTag ? `<span style="font-size:10.5px;font-weight:600;">${esc(opTag)}</span>` : ""}</strong></div>
      `;
    }
  }

  const allSevenSpans = [effSpan, wcSpan, meSpan, dupontSpan, debtSpan, shSpan, growthSpan];
  const unifiedSpan = allSevenSpans.every(v => v === allSevenSpans[0]) ? allSevenSpans[0] : "";
  syncSpanSeg("seg-ea-all-span", unifiedSpan);

  renderWaterfallSvg(report);
  renderTrendSvg(report, chartMode, effSpan);
  renderTrendSvg(report, "working_cap", wcSpan, {
    wrapId: "ea-wc-wrap",
    svgId: "ea-wc-svg",
    ttId: "ea-wc-tooltip",
    legendId: "ea-wc-legend"
  });
  renderTrendSvg(report, "margin_expense", meSpan, {
    wrapId: "ea-me-wrap",
    svgId: "ea-me-svg",
    ttId: "ea-me-tooltip",
    legendId: "ea-me-legend"
  });
  renderTrendSvg(report, "dupont", dupontSpan, {
    wrapId: "ea-dupont-wrap",
    svgId: "ea-dupont-svg",
    ttId: "ea-dupont-tooltip",
    legendId: "ea-dupont-legend"
  });
  renderTrendSvg(report, "cash_debt", debtSpan, {
    wrapId: "ea-debt-wrap",
    svgId: "ea-debt-svg",
    ttId: "ea-debt-tooltip",
    legendId: "ea-debt-legend"
  });
  if (shMode === "annual_return") {
    renderAnnualReturnSvg(report, shSpan, {
      wrapId: "ea-sh-wrap",
      svgId: "ea-sh-svg",
      ttId: "ea-sh-tooltip",
      legendId: "ea-sh-legend"
    });
  } else {
    renderTrendSvg(report, "shareholder", shSpan, {
      wrapId: "ea-sh-wrap",
      svgId: "ea-sh-svg",
      ttId: "ea-sh-tooltip",
      legendId: "ea-sh-legend"
    });
  }
  renderTrendSvg(report, "growth_leverage", growthSpan, {
    wrapId: "ea-growth-wrap",
    svgId: "ea-growth-svg",
    ttId: "ea-growth-tooltip",
    legendId: "ea-growth-legend"
  });

  const filterMode = STATE.stock.eaFilter || "issues";
  document.querySelectorAll("#seg-ea-filter button").forEach(b => {
    b.classList.toggle("active", b.dataset.val === filterMode);
  });
  const rowsToShow = filterMode === "issues"
    ? report.checks.filter(c => c.level === "fail" || c.level === "warn" || c.level === "clue")
    : report.checks;

  if (!rowsToShow.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="center flat" style="padding:18px;">本期未触发任何异常、关注或藏利线索 ✓</td></tr>`;
    return;
  }

  const levelBadge = (lvl) => {
    if (lvl === "fail") return `<span class="status-pill pill-fail">异常</span>`;
    if (lvl === "warn") return `<span class="status-pill pill-warn">关注</span>`;
    if (lvl === "clue") return `<span class="status-pill pill-clue">藏利线索</span>`;
    if (lvl === "pass") return `<span class="status-pill pill-pass">正常</span>`;
    return `<span class="status-pill" style="background:#F3F4F6;color:#6B7280;">免算</span>`;
  };

  tbody.innerHTML = rowsToShow.map(c => `
    <tr class="ea-row-${c.level}">
      <td class="left"><span class="mini-pill">${esc(c.category)}</span></td>
      <td class="left" style="font-weight:600;color:var(--ink);">${esc(c.title)}</td>
      <td class="center">${levelBadge(c.level)}</td>
      <td class="mono">${esc(c.metric)}<br><small class="flat" style="font-size:10.5px;">${esc(c.benchmark)}</small></td>
      <td class="left ea-detail-cell">${esc(c.detail)}</td>
    </tr>
  `).join("");
}

/**
 * Lazy-load latest earnings report status & anomaly count for all watchlist stocks.
 */
export async function loadWatchlistEarningsRadar(onPickStock) {
  const panel = document.getElementById("ea-watchlist-radar");
  const tbody = document.getElementById("ea-wl-tbody");
  const statusEl = document.getElementById("ea-wl-status");
  if (!panel || !tbody) return;

  const list = STATE.watchlist || [];
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="center flat" style="padding:14px;">自选池为空，请先收藏关注标的</td></tr>`;
    return;
  }

  if (statusEl) statusEl.textContent = `正在体检 ${list.length} 只自选标的最新财报…`;
  tbody.innerHTML = `<tr><td colspan="7" class="center flat" style="padding:14px;">并发拉取自选池财报中…</td></tr>`;

  const results = await Promise.all(list.map(async (it) => {
    try {
      const fin = (STATE.stock.code === it.code && (STATE.stock.valFinData || STATE.stock.finData))
        ? (STATE.stock.valFinData || STATE.stock.finData)
        : await fetchFinancialsChecked(it.code, 16);
      const rep = analyzeEarningsReport(fin, null, {});
      return { item: it, name: fin?.symbol?.name || it.name || it.code, rep, err: null };
    } catch (e) {
      return { item: it, name: it.name || it.code, rep: null, err: e?.message || "加载失败" };
    }
  }));

  results.sort((a, b) => {
    const da = a.rep?.target?.reportDate || "";
    const db = b.rep?.target?.reportDate || "";
    if (db !== da) return db.localeCompare(da);
    return (b.rep?.counts?.fail || 0) - (a.rep?.counts?.fail || 0);
  });

  if (statusEl) {
    const totalFails = results.reduce((s, r) => s + (r.rep?.counts?.fail || 0), 0);
    statusEl.textContent = `已体检 ${results.length} 只自选股 · 共检出 ${totalFails} 项红灯异常（点击行切换查看）`;
  }

  tbody.innerHTML = results.map(r => {
    if (!r.rep?.ready) {
      return `<tr><td class="left mono">${esc(r.item.code)}</td><td class="left">${esc(r.name)}</td><td colspan="5" class="left flat">${esc(r.err || "无数据")}</td></tr>`;
    }
    const t = r.rep.target;
    const k = r.rep.kpis;
    const { fail, warn, clue = 0 } = r.rep.counts;
    const topIssue = r.rep.checks.find(c => c.level === "fail" || c.level === "warn")
      || r.rep.checks.find(c => c.level === "clue");
    const statusHtml = fail > 0
      ? `<span class="status-pill pill-fail">${fail}红 ${warn}黄${clue > 0 ? ` ${clue}线索` : ""}</span>`
      : (warn > 0
        ? `<span class="status-pill pill-warn">${warn}黄${clue > 0 ? ` ${clue}线索` : ""}</span>`
        : (clue > 0
          ? `<span class="status-pill pill-clue">${clue}线索</span>`
          : `<span class="status-pill pill-pass">正常</span>`));
    return `
      <tr class="clickable" data-ea-wl-code="${esc(r.item.code)}">
        <td class="left mono"><strong>${esc(r.item.code)}</strong></td>
        <td class="left">${esc(r.name)}</td>
        <td class="mono">${esc(t.label)}<br><small class="flat">${esc(t.reportDate || "--")}</small></td>
        <td class="mono ${clsSign(k.qRevYoY)}">${k.qRevYoY != null ? fmtPct(k.qRevYoY, 1, true) : "--"}</td>
        <td class="mono ${clsSign(k.qNpYoY)}">${k.qNpYoY != null ? fmtPct(k.qNpYoY, 1, true) : "--"}</td>
        <td class="center">${statusHtml}</td>
        <td class="left" style="white-space:normal;min-width:180px;">${topIssue ? esc(`${topIssue.title}：${topIssue.metric}`) : "主业与现金流无明显异常"}</td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("tr[data-ea-wl-code]").forEach(tr => {
    tr.addEventListener("click", () => {
      const code = tr.dataset.eaWlCode;
      if (code && onPickStock) onPickStock(code);
    });
  });
}
