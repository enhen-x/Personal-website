---
title: 动态调仓到底有没有效？A股跨行业龙头 30 万次回测的多因素实证
date: 2026-12-10
description: 严格复刻本站「自选组合」优化引擎，跨 9 个标的池、7 种权重方案、4 种再平衡周期与 4 档回看窗口执行 302,400 组主析因样本外回测（2011–2026），结合行业刀切法显著性检验、停牌偏差修复与 A 股历史周期特征，回答最优权重方案、最佳均线/波动回看窗口与未来可迁移性。
tags:
  - 量化实证
  - A股
  - 资产配置
  - 风险平价
  - 低波动异象
---

<style>
  .mf-kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
    margin: 1.75rem 0 !important;
  }
  .mf-kpi {
    border: 1px solid #e2e8f0;
    border-radius: 0.85rem;
    padding: 0.9rem 1rem;
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  }
  .mf-kpi-label {
    font-size: 0.74rem;
    color: #64748b;
    letter-spacing: 0.04em;
    line-height: 1.35;
  }
  .mf-kpi-val {
    margin-top: 0.3rem;
    font-size: 1.28rem;
    font-weight: 750;
    color: #0f172a;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }
  .mf-kpi-val.teal { color: #0f766e; }
  .mf-kpi-val.red { color: #b91c1c; }
  .mf-kpi-sub {
    margin-top: 0.25rem;
    font-size: 0.72rem;
    color: #64748b;
    line-height: 1.4;
  }
  .mf-callout {
    border: 1px solid #ccfbf1;
    border-left: 3.5px solid #0f766e;
    background: #f0fdfa;
    border-radius: 0.85rem;
    padding: 1.05rem 1.25rem;
    margin: 1.65rem 0 !important;
    font-size: 0.94rem;
    line-height: 1.82;
    color: #134e4a;
  }
  .mf-callout strong { color: #0f172a; }
  .mf-warn {
    border: 1px solid #fde68a;
    border-left: 3.5px solid #d97706;
    background: #fffbeb;
    border-radius: 0.85rem;
    padding: 1.05rem 1.25rem;
    margin: 1.65rem 0 !important;
    font-size: 0.93rem;
    line-height: 1.82;
    color: #451a03;
  }
  .mf-formula {
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 0.75rem;
    padding: 0.85rem 1.1rem;
    margin: 1.2rem 0 !important;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Noto Sans SC', monospace;
    font-size: 0.86rem;
    line-height: 1.78;
    color: #0f172a;
    overflow-x: auto;
    white-space: pre-wrap;
  }
  .mf-table-wrap {
    width: 100%;
    overflow-x: auto;
    margin: 1.5rem 0 0.6rem !important;
    border: 1px solid #e2e8f0;
    border-radius: 0.9rem;
    background: #ffffff;
    -webkit-overflow-scrolling: touch;
  }
  .entry-content table.mf-table {
    width: 100% !important;
    min-width: 560px;
    table-layout: auto !important;
    border-collapse: collapse !important;
    border: 0 !important;
    border-radius: 0 !important;
    font-size: 0.8rem !important;
    line-height: 1.48 !important;
    font-variant-numeric: tabular-nums;
    margin: 0 !important;
  }
  .entry-content table.mf-table.compact {
    min-width: 480px;
    font-size: 0.78rem !important;
  }
  .entry-content table.mf-table th,
  .entry-content table.mf-table td {
    width: auto !important;
    padding: 0.56rem 0.68rem !important;
    text-align: right !important;
    vertical-align: middle !important;
    white-space: nowrap;
    border-bottom: 1px solid #eef2f6 !important;
    word-break: normal !important;
  }
  .entry-content table.mf-table th:first-child,
  .entry-content table.mf-table td:first-child {
    width: auto !important;
    text-align: left !important;
    font-weight: 600;
    color: #0f172a;
  }
  .entry-content table.mf-table td.wrap-col,
  .entry-content table.mf-table th.wrap-col {
    white-space: normal;
    min-width: 145px;
    text-align: left !important;
  }
  .entry-content table.mf-table thead th {
    background: #f8fafc !important;
    color: #334155 !important;
    font-weight: 700 !important;
    font-size: 0.75rem !important;
    border-bottom: 1.5px solid #cbd5e1 !important;
  }
  .entry-content table.mf-table tbody tr:last-child td {
    border-bottom: 0 !important;
  }
  .entry-content table.mf-table tbody tr.hi {
    background: #f0fdfa;
  }
  .entry-content table.mf-table tbody tr.lo {
    background: #fef2f2;
  }
  .entry-content table.mf-table tbody tr.sep td {
    border-top: 1.5px solid #cbd5e1 !important;
    background: #f8fafc;
  }
  .mf-pos { color: #0f766e; font-weight: 650; }
  .mf-neg { color: #b91c1c; font-weight: 650; }
  .mf-muted { color: #64748b; }
  .mf-tcap {
    margin-top: 0.45rem !important;
    margin-bottom: 1.4rem !important;
    font-size: 0.8rem !important;
    line-height: 1.65 !important;
    color: #64748b;
  }
  .mf-badge {
    display: inline-block;
    padding: 0.08rem 0.42rem;
    border-radius: 999px;
    font-size: 0.69rem;
    font-weight: 650;
    line-height: 1.45;
  }
  .mf-badge.hi { background: #ccfbf1; color: #0f766e; }
  .mf-badge.mid { background: #fef3c7; color: #92400e; }
  .mf-badge.lo { background: #fee2e2; color: #991b1b; }
  @media (max-width: 720px) {
    .mf-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>

在搭建本站的[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「3. 自选组合」模块时，一个很自然的实战疑问随之浮现：当我们跨行业挑出 3 到 7 只龙头股后，**究竟应该用哪种动态权重方案调仓？** 波动率与均线回看窗口选 **60 日、120 日、250 日还是 500 日**？在少数几只熟悉的白马股（如招商银行、伊利股份、紫金矿业等）上，「最小波动 + 120 日」或「相对乖离率/波动」往往能跑出很漂亮的净值曲线——但这究竟是可复现的统计规律，还是特定几只股票上的小样本巧合与后视镜偏差？

为了给出经得起统计拷问的回答，本文**严格复刻工作台「自选组合」的求解器与回测引擎**，将样本扩大到申万一级全行业，覆盖 **2011-01-04 至 2026-12-09 共 3,869 个交易日（15.35 个交易年）**，并在 9 个独立标的池上执行了 **302,400 组全析因样本外日频回测**（另加 99,000 组精细回看扫描、机制消融与敏感性检验，合计逾 **40.1 万次**日频全收益回测）。

<div class="mf-kpi-grid">
  <div class="mf-kpi">
    <div class="mf-kpi-label">主析因样本外回测</div>
    <div class="mf-kpi-val">302,400</div>
    <div class="mf-kpi-sub">9 个标的池 × 300 组合 × 112 参数（另含 9.9 万次消融）</div>
  </div>
  <div class="mf-kpi">
    <div class="mf-kpi-label">点估计 9/9 池夺冠</div>
    <div class="mf-kpi-val teal">最小波动</div>
    <div class="mf-kpi-sub">Pool P 净年化 10.58%，较等权 +2.23 pp（t = 3.15）</div>
  </div>
  <div class="mf-kpi">
    <div class="mf-kpi-label">统计稳健度最高</div>
    <div class="mf-kpi-val teal">ERC / 1/σ</div>
    <div class="mf-kpi-sub">Pool P Δ夏普 t = 4.36，配对胜率 96%–99%，换手仅 33%</div>
  </div>
  <div class="mf-kpi">
    <div class="mf-kpi-label">9/9 池显著垫底</div>
    <div class="mf-kpi-val red">最大夏普</div>
    <div class="mf-kpi-sub">Pool P 净年化 6.79%，换手 120%，弱于等权与不调仓</div>
  </div>
</div>

<div class="mf-callout">
  <strong>核心结论速览（TL;DR）</strong><br/>
  <strong>1. 什么权重方案在统计上最显著？</strong> 最大的单步红利首先来自<strong>「纪律性再平衡本身」</strong>（相对买入持有不调仓，等权定期再平衡在个股池稳定增厚 <strong>+1.74 ～ +2.73 pp/年</strong>）。在 7 种权重方案之间，全部 9 个标的池呈现出完全一致的四层排序（Friedman 检验 χ<sup>2</sup> = 473.8 ～ 907.3，p &lt; 10<sup>-98</sup>）：<strong>最小波动（MinVol）</strong>在 9/9 池中包揽净年化、净夏普、最低波动与最小回撤四项第一；<strong>风险平价（ERC）与波动率倒数（InvVol）</strong>因集中度更低、换手几乎减半（约 33% vs 60%），经行业刀切法聚类校正后的 <strong>t 值与胜率最高</strong>（Pool P 相对等权 Δ夏普 t = 4.36，Holm p = 0.0009，胜率 96.3%）；<strong>最大分散度（MaxDiv）与相对乖离/波动（RelBias）</strong>稳居中游——消融实验坦诚揭示，后者在全市场大池中的超额主要来自其 1/σ 底仓而非 120 日逆向偏离；<strong>历史最大夏普（MaxSharpe）</strong>在 9/9 池中全部垫底。<br/>
  <strong>2. 均线/波动回看窗口选多少日最好？</strong> 回看窗口是典型的<strong>二阶参数</strong>（仅解释组合内部净夏普方差的 <strong>0.11%–0.57%</strong>，60–500 日极差多在 0.1–0.3 pp/年），不存在放之四海皆准的单一魔数，最优值取决于<strong>策略类型 × 资产层级</strong>：<br/>
  · <strong>一线行业龙头股 + 风险权重（MinVol / ERC / InvVol / MaxDiv）</strong>：<strong>120 交易日（半年线，EWMA 半衰期 40 日）</strong>在 5 个龙头主池中全部位居均值第一，90–180 日构成平坦高原。<br/>
  · <strong>逆向「相对乖离/波动」（RelBias）</strong>：<strong>短窗 40–60 交易日</strong>在全部 7 个基础池中 <strong>7/7 单调胜出</strong>；窗口拉长到 250–500 日会误把基本面趋势分化当成情绪偏离。<br/>
  · <strong>高相关行业指数 / 高噪声二三线个股 + MinVol</strong>：<strong>长窗 250–500 交易日</strong>单调更优，用以压制协方差矩阵求逆误差。<br/>
  <strong>3. 调仓频率：</strong> <strong>季度与半年度</strong>是跨池性价比最高区间；月度换手翻倍（约 105%/年）且在多数池子连毛收益都略降，年度在个股池明显偏慢。
</div>

---

## 一、实验设计、数学口径与两项关键去偏

### 1. 五因子全析因设计

所有价格数据均直接取自本站量化后端（复权全收益序列，含分红再投资），并与工作台「3. 自选组合」保持完全一致的 **Walk-Forward 严格样本外机制**——每个调仓日 <em>t</em> 仅允许使用 <em>t</em> 日及之前的历史收盘价与收益率估算参数，当日收盘按目标权重调仓，单边交易成本按 **15 bps（双边往返 0.30%）**实时扣减净值，无风险利率统一取 <em>r<sub>f</sub></em> = 2.0%，默认双边权重约束为 **[5%, 50%]**（另设 **[5%, 35%]** 与 **[0%, 50%]** 两个完整全析因对照池）。

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th>实验因子</th>
        <th>水平数</th>
        <th class="wrap-col">具体取值与设计意图</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>因素一：标的池（Universe）</td>
        <td>7 + 2</td>
        <td class="wrap-col"><strong>Pool A</strong>（2026 市值 Top-1，30 个申万一级）；<strong>Pool P</strong>（2010-12-31 历史时点 PIT Top-1，30 行业，消除前视选股偏差，与 A 重合 19 只、更替 11 只）；<strong>P_clean</strong>（Pool P 剔除 000792 盐湖股份与 002027 分众传媒，28 行业）；<strong>Pool B</strong>（2026 Top-2，27 行业，与 A 零重合）；<strong>Pool M</strong>（成熟同行 #3–#4，27 行业）；<strong>Pool C</strong>（申万一级 31 个动态流通市值加权全收益指数，2011–2026）；<strong>C_long</strong>（同上，拉长至 2007-06–2026-12，含 2008 熊市，4,747 交易日）。另加 Pool A 权重上下限对照池 <code>A_tight [5%,35%]</code> 与 <code>A_no_floor [0%,50%]</code>。</td>
      </tr>
      <tr>
        <td>因素二：组合个数 K</td>
        <td>5</td>
        <td class="wrap-col"><code>K ∈ {3, 4, 5, 6, 7}</code>。每个 K 按行业大类分层不重复抽样 <strong>60 个跨行业组合</strong>（单池共 <strong>300 个配对组合</strong>，同池所有策略在完全相同的 300 组篮子上逐一配对 PK）。</td>
      </tr>
      <tr>
        <td>因素三：调仓权重方案</td>
        <td>7 (+1)</td>
        <td class="wrap-col">最小波动（<code>min_vol</code>）、风险平价（<code>erc</code>）、波动率倒数（<code>inv_vol</code>）、最大分散度（<code>max_div</code>）、相对乖离率/波动（<code>rel_bias</code>）、等权定期再平衡（<code>equal</code>）、历史最大夏普（<code>max_sharpe</code>）；另以 0 换手的<strong>等权买入持有（<code>buy_hold</code>）</strong>作为原始基准。</td>
      </tr>
      <tr>
        <td>因素四：再平衡周期</td>
        <td>4</td>
        <td class="wrap-col">月度（<code>monthly</code>）、季度（<code>quarterly</code>）、半年度（<code>semiannual</code>）、年度（<code>annual</code>），均在跨月/季/半年/年的首个交易日触发。</td>
      </tr>
      <tr>
        <td>因素五：回看窗口 L</td>
        <td>4</td>
        <td class="wrap-col"><code>L ∈ {60, 120, 250, 500}</code> 个交易日（约 3 月 / 半年 / 1 年 / 2 年）。波动与协方差默认采用 EWMA 指数加权，半衰期 <code>h = max(15, L / 3)</code>，与工作台完全一致；另设 9 档精细曲线（<code>20, 40, 60, 90, 120, 180, 250, 360, 500d</code>）与等权简单滚动对照。</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">注：单池全析因规模 = 300 组合 × 7 策略 × 4 频率 × 4 窗口 = 33,600 次日频回测；9 池合计 302,400 次（另含 2,700 条买入持有基准）。申万一级 31 个行业中，仅「电子」当前前十大市值股中缺乏 2009 年前上市且无长期数据缺口的老股，故个股龙头池覆盖 30/31 行业，指数池覆盖全部 31/31 行业。</p>

为彻底杜绝「500 日窗口比 60 日晚启动两年、恰好避开熊市」导致的**起跑线偏移偏差**，所有 2011 池均从 2008-01-02 起加载预热数据，但**统一定格样本外绩效起算日为 2011-01-04**（`C_long` 从 2005-01-05 预热、统一自 2007-06-01 起算）。

各池的基础横截面统计特征（2011–2026 同步连续交易日口径）如下：

- **全 A 流通市值加权基准**：2011–2026 年化收益 **5.13%**、波动率 **20.46%**、最大回撤 **-48.78%**、夏普 **0.153**；2007–2026 年化 **3.32%**、波动率 **24.41%**、最大回撤 **-71.80%**、夏普 **0.054**。
- **个股池（A / P / B / M）**：平均两两相关系数高度接近（**0.312 ～ 0.318**），个股平均年化波动率随龙头地位递减而上升——`Pool A` **35.8%**、`Pool P` **36.0%**、`Pool B` **37.4%**、`Pool M` **40.2%**。
- **行业指数池（Pool C）**：行业内分散抹平了个股特质波动（平均年化波动降至 **28.4%**），但同时大幅推高了行业间相关性（平均两两相关系数飙升至 **0.637**，几乎是个股池的 **2 倍**）。这一结构差异将在后文直接解释两个关键现象：再平衡红利的 3 倍落差，以及回看窗口的长短分化。

### 2. 七种权重求解器公式（与工作台 `portfolio-opt.js` 同源）

设调仓日 <em>t</em> 上，篮子内 <em>K</em> 只标的经预热窗口 <em>L</em> 估计出的年化均值收益向量为 <strong>μ</strong>、年化协方差矩阵为 <strong>Σ</strong>、单资产年化波动率为 σ<sub>i</sub> = √Σ<sub>ii</sub>，可行域为双边盒式单纯形 Ω = { w ∈ R<sup>K</sup> : Σw<sub>i</sub> = 1, w<sub>min</sub> ≤ w<sub>i</sub> ≤ w<sub>max</sub> }：

<div class="mf-formula">1. 等权再平衡 (equal)       :  w<sub>i</sub> = 1 / K
2. 波动率倒数 (inv_vol)     :  w<sub>i</sub> ∝ 1 / σ<sub>i</sub>                                 （经拉格朗日二分截断投影至 Ω）
3. 最小波动   (min_vol)     :  min<sub>w∈Ω</sub>  w<sup>T</sup> Σ w                            （全局最小方差组合 GMV）
4. 风险平价   (erc)         :  w<sub>i</sub> · (Σw)<sub>i</sub> = w<sub>j</sub> · (Σw)<sub>j</sub>  ∀i, j         （各标的边际风险贡献相等）
5. 最大分散度 (max_div)     :  max<sub>w∈Ω</sub>  (w<sup>T</sup> σ) / √(w<sup>T</sup> Σ w)              （Choueifaty–Coignard 分散比率 DR）
6. 相对乖离/波动 (rel_bias) :  B<sub>i</sub> = P<sub>i,t</sub> / MA<sub>i,L</sub> − 1，ΔB<sub>i</sub> = B<sub>i</sub> − mean(B)
                               w<sub>i</sub> ∝ (1 / σ<sub>i</sub>) · exp( −γ · clip(ΔB<sub>i</sub> / σ<sub>i</sub>, −2.5, 2.5) )，默认 γ = 1.0
7. 最大夏普   (max_sharpe)  :  max<sub>w∈Ω</sub>  (w<sup>T</sup> μ − r<sub>f</sub>) / √(w<sup>T</sup> Σ w)         （r<sub>f</sub> = 2.0%，回看均值为期望收益）</div>

### 3. 方法论纠偏一：A 股「停牌零收益伪低波陷阱」

这是本次实验在第一轮体检中捕获、极具 A 股本土价值的真实回测坑。2018 年底交易所停复牌新规出台前，A 股并购重组动辄停牌数月乃至逾年——在我们的样本池中，**盐湖股份（000792.SZ）曾于 2021-08-10 复牌前连续停牌 311 个交易日，复牌首日暴涨 +306.1%**；东阳光（253 日）、豫园股份（216 日）、首旅酒店（193 日）、上海家化（167 日）、格力电器（135 日）、万科 A（130 日）、新希望（129 日）、万华化学（119 日）、中国船舶（114 日）均有逾百日停牌记录。

如果按业内粗糙做法直接用前值填充收盘价（forward-fill），停牌期间每日收益率记为 0%，会同时制造两个致命失真：① 波动率优化器误把长期停牌的重整股当成**波动率为 0% 的「无风险国债」**，强行推满 50% 权重；② 回测引擎在停牌日「成交」买入了现实中根本买不到的停牌股，白白吃下复牌首日 +306.1% 的跳空！我们在首轮核查中立刻捕捉到了异常信号——**Pool P 中 `min_vol` 的实现波动率竟高达 27.59%，反常地高于 `equal` 的 25.68%**。

为此，本文对引擎实施了四项停牌真实性修复：① **活跃交易日窗口**——计算均线 MA<sub>L</sub>、漂移与波动率时跳过停牌日，向前回溯取满最近 <em>L</em> 个实际交易日（故停牌期间风险估计锚定停牌前真实波动，设 8% 年化波动下限）；② **复牌跳空布朗桥折算**——对跨 <em>g</em> &gt; 1 个交易日的复牌首日对数收益 ln(1 + <em>r</em>)，漂移按 ln(1 + <em>r</em>) / <em>g</em>、波动按 ln(1 + <em>r</em>) / √<em>g</em> 折算，既保留跳空风险又避免单日方差数值爆炸；③ **双边同步相关性**——仅在两只股票**同时连续正常交易**的日期估算 EWMA 相关系数，配对样本不足 30 日时向 0.30 线性收缩；④ **调仓日停牌仓位冻结**——若标的当日停牌，维持其现有市值不变（零成交），仅将可交易资金按目标权重比例再平衡。

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th>Pool P 策略对比</th>
        <th>修复前净年化</th>
        <th>修复后净年化</th>
        <th>虚增差值</th>
        <th>修复前波动</th>
        <th>修复后波动</th>
        <th>修复前/后 Δ年化 t 值</th>
      </tr>
    </thead>
    <tbody>
      <tr class="hi">
        <td>最小波动 MinVol</td>
        <td>11.50%</td>
        <td>10.58%</td>
        <td class="mf-neg">-0.92 pp</td>
        <td class="mf-neg">27.59%</td>
        <td class="mf-pos">23.84%</td>
        <td>3.04 → <strong>3.15</strong></td>
      </tr>
      <tr>
        <td>风险平价 ERC</td>
        <td>10.15%</td>
        <td>9.46%</td>
        <td class="mf-neg">-0.69 pp</td>
        <td class="mf-neg">27.53%</td>
        <td class="mf-pos">24.33%</td>
        <td>2.65 → <strong>4.19</strong></td>
      </tr>
      <tr>
        <td>波动率倒数 InvVol</td>
        <td>9.99%</td>
        <td>9.29%</td>
        <td class="mf-neg">-0.70 pp</td>
        <td class="mf-neg">27.42%</td>
        <td class="mf-pos">24.21%</td>
        <td>2.44 → <strong>3.56</strong></td>
      </tr>
      <tr>
        <td>相对乖离/波动 RelBias</td>
        <td>9.91%</td>
        <td>9.21%</td>
        <td class="mf-neg">-0.70 pp</td>
        <td class="mf-neg">27.89%</td>
        <td class="mf-pos">24.63%</td>
        <td>2.12 → 1.54</td>
      </tr>
      <tr class="sep">
        <td>等权再平衡 Equal</td>
        <td>8.43%</td>
        <td>8.35%</td>
        <td>-0.08 pp</td>
        <td>25.68%</td>
        <td>25.42%</td>
        <td>基准（0）</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表1　「停牌零收益伪低波陷阱」修复前后对比（Pool P，2010 PIT 无前视池）。修复后，全部 9 个标的池的 <code>min_vol</code> 实现波动率均严格低于 <code>equal</code>（低 1.12 ～ 1.67 pp），9/9 通过合理性检验。</p>

<div class="mf-warn">
  <strong>给所有做 A 股回测者的警示：</strong> 未处理停牌前值填充时，仅盐湖股份等重组股就给 <code>min_vol</code> 凭空虚增了 <strong>+0.92 pp/年</strong> 收益并扭曲了 <strong>+3.75 pp</strong> 波动率；但极其耐人寻味的是，<strong>剔除虚假红利后，`min_vol` / `erc` / `inv_vol` 的净夏普反而小幅上升，且 ERC 的行业刀切法 t 值从 2.65 跃升至 4.19</strong>——说明风险权重在 A 股的超额绝非停牌 bug 幻觉，停牌噪声反而掩盖了其真实的降波稳定性。下文中全部数据均严格基于<strong>修复后口径</strong>。
</div>

### 4. 方法论纠偏二：为什么不能直接相信「300 个组合的普通 t 检验」？

300 个跨行业随机组合是从同一个 30 只行业龙头池中抽样生成的，彼此共享大量重叠股票——它们**并非 300 个独立样本**！如果直接套用普通配对 t 检验（`naiveT`），Pool P 上 `erc` 相对 `equal` 的 Δ夏普 t 值会虚高到惊人的 **28.59**（`min_vol` 高达 **23.09**），几乎任何 0.05 pp 的微小噪音都会显得「显著」。

因此，本文采用远为严苛的 **Delete-1-Industry Jackknife（逐行业留一刀切法）聚类标准误**：依次将整个宇宙中的第 <em>u</em> 个申万一级行业（及所有包含该行业的组合）完整剔除，重新计算剩余组合的平均策略差值 θ<sub>(−u)</sub>，以 <em>U</em> 个留一估计值的离散度构造标准误（自由度 <em>df = U − 1</em>，即 Pool A / P 仅为 **29** 而非 299），再对 6 组策略两两比较施加 **Holm-Bonferroni 多重检验校正**。在如此严苛的口径下，Pool P 中 `erc` 的 Δ夏普 t 值从 28.59 挤干水分至 **4.36**——**但依然高度显著（Holm p = 0.0009）**！与此同时，我们在全池排序上辅以 Friedman 非参数区组检验（控制 300 个组合固定效应）。

---

## 二、多因素方差分解：到底什么真正决定了组合结果？

在钻进「哪个调仓公式更强」之前，多因素方差分析（ANOVA）先给了我们一盆清醒而宝贵的冷水——把 Pool A、Pool P、P_clean 与 Pool C 各自 **33,600 组**回测结果的总方差拆成「持股个数 K」「组内选股差异（买的是哪几只）」「调仓设计总计（策略 + 频率 + 回看 + 交互）」，再把「锁定组合后的内部方差」进一步拆解：

<div class="mf-table-wrap">
  <table class="mf-table">
    <thead>
      <tr>
        <th>标的池 / 指标</th>
        <th>选股差异（总）</th>
        <th>个数 K（总）</th>
        <th>调仓总计（总）</th>
        <th>↳ 权重方案</th>
        <th>↳ 再平衡周期</th>
        <th>↳ 回看窗口</th>
        <th>↳ 交互项合计</th>
        <th>↳ 高阶残差</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Pool P · 净年化收益</td>
        <td>61.52%</td>
        <td>1.29%</td>
        <td>37.19%</td>
        <td class="mf-pos">27.70%</td>
        <td>1.87%</td>
        <td>0.19%</td>
        <td>6.04%</td>
        <td class="mf-muted">64.20%</td>
      </tr>
      <tr class="hi">
        <td>Pool P · 净夏普比</td>
        <td>62.07%</td>
        <td>2.96%</td>
        <td>34.97%</td>
        <td class="mf-pos">42.23%</td>
        <td>1.86%</td>
        <td>0.19%</td>
        <td>5.02%</td>
        <td class="mf-muted">50.69%</td>
      </tr>
      <tr>
        <td>Pool P · 年化波动率</td>
        <td>54.05%</td>
        <td>14.51%</td>
        <td>31.44%</td>
        <td class="mf-pos">57.75%</td>
        <td>0.77%</td>
        <td>0.00%</td>
        <td>6.74%</td>
        <td class="mf-muted">34.73%</td>
      </tr>
      <tr>
        <td>Pool P · 最大回撤</td>
        <td>67.53%</td>
        <td>7.16%</td>
        <td>25.31%</td>
        <td class="mf-pos">43.58%</td>
        <td>1.20%</td>
        <td>0.29%</td>
        <td>3.96%</td>
        <td class="mf-muted">50.96%</td>
      </tr>
      <tr class="sep">
        <td>Pool A · 净夏普比</td>
        <td>60.83%</td>
        <td>9.62%</td>
        <td>29.55%</td>
        <td class="mf-pos">34.96%</td>
        <td>2.76%</td>
        <td>0.11%</td>
        <td>5.10%</td>
        <td class="mf-muted">57.07%</td>
      </tr>
      <tr>
        <td>Pool A · 年化波动率</td>
        <td>50.21%</td>
        <td>15.70%</td>
        <td>34.09%</td>
        <td class="mf-pos">80.76%</td>
        <td>3.58%</td>
        <td>0.03%</td>
        <td>5.06%</td>
        <td class="mf-muted">10.56%</td>
      </tr>
      <tr>
        <td>Pool C · 净夏普比</td>
        <td>68.57%</td>
        <td>3.56%</td>
        <td>27.87%</td>
        <td class="mf-pos">23.24%</td>
        <td>0.76%</td>
        <td>0.57%</td>
        <td>13.07%</td>
        <td class="mf-muted">62.37%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表2　两级多因素方差分解（前 3 列之和 = 100% 全样本总方差；后 5 列「↳」之和 = 100% 锁定具体股票篮子后的调仓内部方差）。交互项合计 = 策略×频率 + 策略×回看 + 频率×回看 + K×策略。</p>

![多因素方差分解与净年化收益四因子归因拆解](/photos/经济/a-share-rebalancing-multifactor-study/fig4_anova_and_attribution.svg)

图1　多因素方差分解与净年化收益四因子归因拆解（Pool P，2010 PIT 无前视池）。

这张方差分解表确立了组合构建的**铁律优先级**：

1. **选股仍然是第一决定力量（占总方差 58%–76%）**：在 `C_long` 上甚至高达 **76.34%**。没有任何调仓算法能把 5 只长期基本面崩塌的股票点石成金。
2. **锁定标的篮子后，「权重方案」是压倒性的第一工程杠杆**：它单独解释了 **23.2%–42.2%** 的净夏普组内方差、**24.7%–43.6%** 的最大回撤组内方差，以及惊人的 **57.8%–80.8%** 的年化波动率组内方差（`A_no_floor` 上高达 **83.27%**）。
3. **「再平衡周期」居次（约 0.8%–4.0%）**，而 **「回看窗口」的主效应微乎其微（仅 0.11%–0.57%）**，甚至显著**小于「策略 × 回看」交互项**（Pool P 中 0.74% vs 0.19%，Pool C 中 2.30% vs 0.57%）！原因很快就会揭晓：不同策略对回看窗口的偏好方向是**相反**的，在全策略边际平均中彼此抵消了大半。

---

## 三、权重方案横向统计学裁决

### 1. 主实验结果：先看无前视偏差的 Pool P（2010 PIT Top-1）

为了避免「站在 2026 年回头挑过去 15 年的大赢家」污染判断，我们把 **Pool P（2010 年底真实时点各申万一级市值第一名）**作为主裁决池，并与 **Pool A（2026 Top-1）**并列报告：

<div class="mf-table-wrap">
  <table class="mf-table">
    <thead>
      <tr>
        <th>权重方案</th>
        <th>毛年化</th>
        <th>净年化</th>
        <th>年波动</th>
        <th>最大回撤</th>
        <th>净夏普</th>
        <th>年换手</th>
        <th>均秩</th>
        <th>Δ年化 vs 等权 (t / p<sub>Holm</sub>)</th>
        <th>Δ夏普 vs 等权 (t / p<sub>Holm</sub> / 胜率)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="hi">
        <td>最小波动 MinVol</td>
        <td>10.78%</td>
        <td><strong>10.58%</strong></td>
        <td><strong>23.84%</strong></td>
        <td><strong>-45.7%</strong></td>
        <td><strong>0.372</strong></td>
        <td>60.5%</td>
        <td><strong>1.82</strong></td>
        <td class="mf-pos">+2.23 pp (3.15 / 0.015*)</td>
        <td class="mf-pos">+0.116 (3.54 / 0.005** / 91.7%)</td>
      </tr>
      <tr class="hi">
        <td>风险平价 ERC</td>
        <td>9.57%</td>
        <td>9.46%</td>
        <td>24.33%</td>
        <td>-47.4%</td>
        <td>0.316</td>
        <td>33.2%</td>
        <td>3.06</td>
        <td class="mf-pos">+1.11 pp (4.19 / 0.001**)</td>
        <td class="mf-pos">+0.060 (4.36 / 0.0009** / 96.3%)</td>
      </tr>
      <tr class="hi">
        <td>波动率倒数 InvVol</td>
        <td>9.40%</td>
        <td>9.29%</td>
        <td>24.21%</td>
        <td>-47.4%</td>
        <td>0.310</td>
        <td>33.5%</td>
        <td>3.51</td>
        <td class="mf-pos">+0.94 pp (3.56 / 0.007**)</td>
        <td class="mf-pos">+0.053 (4.21 / 0.001** / 98.3%)</td>
      </tr>
      <tr>
        <td>最大分散度 MaxDiv</td>
        <td>9.66%</td>
        <td>9.50%</td>
        <td>25.07%</td>
        <td>-48.0%</td>
        <td>0.310</td>
        <td>50.4%</td>
        <td>3.68</td>
        <td class="mf-pos">+1.14 pp (2.96 / 0.018*)</td>
        <td class="mf-pos">+0.054 (2.78 / 0.028* / 81.0%)</td>
      </tr>
      <tr>
        <td>相对乖离/波动 RelBias</td>
        <td>9.43%</td>
        <td>9.21%</td>
        <td>24.63%</td>
        <td>-47.8%</td>
        <td>0.299</td>
        <td>68.3%</td>
        <td>3.95</td>
        <td>+0.86 pp (1.54 / 0.268)</td>
        <td>+0.043 (1.92 / 0.065 / 77.7%)</td>
      </tr>
      <tr class="sep">
        <td>等权再平衡 Equal</td>
        <td>8.42%</td>
        <td>8.35%</td>
        <td>25.42%</td>
        <td>-49.1%</td>
        <td>0.256</td>
        <td>19.5%</td>
        <td>5.66</td>
        <td class="mf-muted">对照组（0）</td>
        <td class="mf-muted">对照组（0）</td>
      </tr>
      <tr class="lo">
        <td>最大夏普 MaxSharpe</td>
        <td>7.18%</td>
        <td>6.79%</td>
        <td>29.08%</td>
        <td>-55.4%</td>
        <td>0.170</td>
        <td>119.8%</td>
        <td>6.32</td>
        <td class="mf-neg">-1.56 pp (-1.52 / 0.268)</td>
        <td class="mf-neg">-0.086 (-2.28 / 0.060 / 20.7%)</td>
      </tr>
      <tr class="sep">
        <td>买入持有 B&amp;H（0换手）</td>
        <td>6.62%</td>
        <td>6.62%</td>
        <td>25.59%</td>
        <td>-51.8%</td>
        <td>0.186</td>
        <td>0.0%</td>
        <td>—</td>
        <td class="mf-neg">-1.74 pp (-2.80)</td>
        <td class="mf-neg">-0.070 (-2.78)</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表3　<strong>Pool P（2010 PIT 无前视 Top-1，30 行业，33,600 次回测）</strong>七种权重方案边际绩效（跨 4 周期 × 4 窗口 × 300 组合均值）。Friedman 检验：净夏普 χ<sup>2</sup> = 907.33（p = 9.76×10<sup>-193</sup>），净年化 χ<sup>2</sup> = 662.99（p = 5.98×10<sup>-140</sup>）。均秩为 300 组合净夏普平均排名（1=最优，7=最差）。t 值为逐行业留一刀切法 t（df = 29），* p<sub>Holm</sub> &lt; 0.05，** p<sub>Holm</sub> &lt; 0.01。</p>

![Pool P 风险-收益前沿与行业刀切法显著性检验](/photos/经济/a-share-rebalancing-multifactor-study/fig1_strategy_frontier.svg)

图2　2010 PIT 无前视龙头池（Pool P）扣费风险–收益前沿与相对等权的 Δ净夏普森林图（95% 行业刀切法置信区间）。

再看 **Pool A（2026 市值 Top-1，含现实中常见的「当代龙头」视角）**——同样是 30 个申万一级行业，其中 11 个行业发生了王座更替：

<div class="mf-table-wrap">
  <table class="mf-table">
    <thead>
      <tr>
        <th>权重方案（Pool A）</th>
        <th>毛年化</th>
        <th>净年化</th>
        <th>年波动</th>
        <th>最大回撤</th>
        <th>净夏普</th>
        <th>年换手</th>
        <th>均秩</th>
        <th>Δ年化 vs 等权 (t)</th>
        <th>Δ夏普 vs 等权 (t / 胜率)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="hi">
        <td>最小波动 MinVol</td>
        <td>12.32%</td>
        <td><strong>12.12%</strong></td>
        <td><strong>22.77%</strong></td>
        <td><strong>-47.4%</strong></td>
        <td><strong>0.455</strong></td>
        <td>59.9%</td>
        <td><strong>2.58</strong></td>
        <td class="mf-pos">+0.84 pp (1.07)</td>
        <td class="mf-pos">+0.067 (1.93 / 76.7%)</td>
      </tr>
      <tr class="hi">
        <td>风险平价 ERC</td>
        <td>11.92%</td>
        <td>11.81%</td>
        <td>23.19%</td>
        <td>-48.8%</td>
        <td>0.431</td>
        <td>32.8%</td>
        <td>3.01</td>
        <td class="mf-pos">+0.52 pp (1.45)</td>
        <td class="mf-pos">+0.042 (2.68 / 88.3%)</td>
      </tr>
      <tr class="hi">
        <td>波动率倒数 InvVol</td>
        <td>11.86%</td>
        <td>11.75%</td>
        <td>23.24%</td>
        <td>-48.9%</td>
        <td>0.427</td>
        <td>33.0%</td>
        <td>3.29</td>
        <td class="mf-pos">+0.46 pp (1.36)</td>
        <td class="mf-pos">+0.038 (2.69 / 89.0%)</td>
      </tr>
      <tr>
        <td>最大分散度 MaxDiv</td>
        <td>11.92%</td>
        <td>11.76%</td>
        <td>23.41%</td>
        <td>-49.2%</td>
        <td>0.425</td>
        <td>50.0%</td>
        <td>3.52</td>
        <td class="mf-pos">+0.47 pp (1.10)</td>
        <td class="mf-pos">+0.037 (1.84 / 75.3%)</td>
      </tr>
      <tr>
        <td>相对乖离/波动 RelBias</td>
        <td>11.77%</td>
        <td>11.54%</td>
        <td>23.62%</td>
        <td>-48.5%</td>
        <td>0.409</td>
        <td>68.4%</td>
        <td>4.23</td>
        <td>+0.26 pp (0.39)</td>
        <td>+0.021 (0.79 / 64.7%)</td>
      </tr>
      <tr class="sep">
        <td>等权再平衡 Equal</td>
        <td>11.35%</td>
        <td>11.29%</td>
        <td>24.25%</td>
        <td>-50.1%</td>
        <td>0.388</td>
        <td>19.4%</td>
        <td>5.07</td>
        <td class="mf-muted">对照组（0）</td>
        <td class="mf-muted">对照组（0）</td>
      </tr>
      <tr class="lo">
        <td>最大夏普 MaxSharpe</td>
        <td>10.31%</td>
        <td>9.91%</td>
        <td>27.67%</td>
        <td>-55.5%</td>
        <td>0.290</td>
        <td>120.9%</td>
        <td>6.31</td>
        <td class="mf-neg">-1.38 pp (-1.51)</td>
        <td class="mf-neg">-0.098 (-3.17* / 13.0%)</td>
      </tr>
      <tr class="sep">
        <td>买入持有 B&amp;H（0换手）</td>
        <td>9.16%</td>
        <td>9.16%</td>
        <td>25.18%</td>
        <td>-51.9%</td>
        <td>0.290</td>
        <td>0.0%</td>
        <td>—</td>
        <td class="mf-neg">-2.13 pp (-4.45)</td>
        <td class="mf-neg">-0.098 (-5.03)</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表4　<strong>Pool A（2026 市值 Top-1，30 行业，33,600 次回测）</strong>边际绩效。Friedman 检验：净夏普 χ<sup>2</sup> = 660.03（p = 2.60×10<sup>-139</sup>）。注：<code>erc</code> / <code>inv_vol</code> 在 Pool A 紧上限版（<code>A_tight [5%,35%]</code>）下均通过 Holm 校正（p<sub>Holm</sub> = 0.049），<code>max_sharpe</code> 在 Pool A 主池显著负向（p<sub>Holm</sub> = 0.021）。</p>

### 2. 第一步拆解：纯再平衡红利（Fernholz–Shay 理论验证）

观察表3、表4 与图1B，**整个回测中收益/费率性价比最高的一步，甚至不是任何复杂矩阵优化，而是从「买入持有不调仓（0% 换手）」迈向「等权定期再平衡（仅 19.5% 年换手）」**！它在 Pool A 带来 **+2.13 pp/年**（t = 4.45，Δ夏普 +0.098，t = 5.03），在 Pool P 带来 **+1.74 pp/年**（t = 2.80），在 Pool B 带来 **+2.73 pp/年**（t = 5.00），在 Pool M 带来 **+2.02 pp/年**（t = 3.59），而在行业指数池 Pool C 仅带来 **+0.53 pp/年**（t = 2.21）。

为什么个股池的纯再平衡红利是行业指数池的 **3.2 ～ 5.1 倍**？随机组合理论（Fernholz &amp; Shay, 1982）给出的等权组合**理论超额增长率（Excess Growth Rate）**公式给出了精准的定量解释：

<div class="mf-formula">γ<sup>*</sup><sub>equal</sub> ≈ (1 / 2) · σ̄<sup>2</sup> · (1 − ρ̄) · (K − 1) / K</div>

代入各池实测的年化波动率 σ̄、平均两两相关系数 ρ̄ 以及中位持股数 <em>K</em> = 5：

- **Pool A**（σ̄ = 35.8%, ρ̄ = 0.316）：理论连续再平衡上限 `3.51 pp/年` → 实测毛红利 **`2.19 pp/年`**
- **Pool P**（σ̄ = 36.0%, ρ̄ = 0.318）：理论上限 `3.54 pp/年` → 实测毛红利 **`1.80 pp/年`**
- **Pool B**（σ̄ = 37.4%, ρ̄ = 0.314）：理论上限 `3.84 pp/年` → 实测毛红利 **`2.80 pp/年`**
- **Pool C 指数**（σ̄ = 28.4%, ρ̄ = 0.637）：理论上限 `1.17 pp/年` → 实测毛红利 **`0.57 pp/年`**

理论比值（`3.51 / 1.17 = 3.0×`）与实测比值（`2.19 / 0.57 = 3.8×`）高度吻合！（实测低于连续再平衡理论值约 35%–50%，系离散调仓间隔以及跨行业长期漂移分化所致。）换言之，**再平衡红利不是玄学，而是高特质波动（高 σ̄）与低行业相关（低 ρ̄）共同驱动的数学几何复利效应**。

### 3. 第二步拆解：七种权重方案的四层统计梯队

在等权再平衡的红利之上，全部 7 个基础宇宙（加上 2 个上下限池共 9/9）给出了极其罕见的跨池一致四层梯队：

1. **第一梯队 A — 点估计之王：`最小波动（MinVol）`（7 池均秩 2.29 / 7）**。唯一同时利用个体波动率 σ<sub>i</sub> **和** 完整协方差结构 ρ<sub>ij</sub> 的纯风险优化器。它在 9/9 池中**全部拿下净年化 #1、净夏普 #1、年波动最低 #1、最大回撤最小 #1**。但需注意其代价：它会把较大仓位集中到银行、公用事业、煤炭、铁路/公路等低波防御资产上（故行业刀切法标准误较大：SE<sub>SR</sub> ≈ 0.033，约为 ERC 的 2.4 倍），且年化换手约 **60%**。
2. **第一梯队 B — 统计稳健度之王：`风险平价（ERC，均秩 3.10）` 与 `波动率倒数（InvVol，均秩 3.43）`**。两者不走极端权重，在 300 组随机篮子中表现出**碾压级的稳定性**：在 Pool P 上，ERC 相对等权的净夏普增量 `t = 4.36`（p<sub>Holm</sub> = 0.0009，**配对胜率 96.3%**），InvVol 胜率高达 **98.3%**；在剔除盐湖股份与分众传媒的纯净池 `P_clean` 上，**ERC 与 InvVol 击败等权的胜率同时达到惊人的 99.0%（t = 4.57 / 4.71，p<sub>Holm</sub> = 0.0005 / 0.0004）**，而年化单边换手仅 **33%**（只比等权高约 13.5 pp，年费率拖累仅多 0.05 pp！）。ERC 相对 InvVol 在 9/9 池中均微幅胜出（+0.04 ～ +0.17 pp/年），因为 ERC 额外惩罚了「组内彼此高相关」的同质行业。
3. **第二梯队 — 稳居中游：`最大分散度（MaxDiv，均秩 3.66）` 与 `相对乖离/波动（RelBias，均秩 4.15）`**。`MaxDiv` 同样在 9/9 池击败等权，但在高相关或估计噪声下权重容易向低相关小众行业倾斜，换手（~50%）与波动均高于 ERC。`RelBias` 在 9/9 池净夏普均高于等权、8/9 池净年化高于等权（仅 Pool M 持平 -0.06 pp），且在 Pool A / P 上将最大回撤额外收敛了 **1.3–1.6 pp**（t = 2.05 / 2.54）；但在直接配对 PK 中，全窗口平均的 `RelBias (γ = 1.0)` 均略逊于 `InvVol`（Pool P 差 -0.08 pp，Pool A 差 -0.20 pp）与 `MinVol`（Pool P Δ夏普 -0.073，t = -2.22，p = 0.034）。原因见下文消融实验！
4. **第三梯队 — 明确统计输家：`历史最大夏普（MaxSharpe，均秩 6.12 / 7）`**。在 **9/9 池全部垫底**，年化换手高达 **120%–128%**（无下限时更飙升至 **153.2%**），年波动比等权高出 **+3.1 ～ +3.7 pp**（t 高达 11.58），最大回撤加深 **-5.4 ～ -6.3 pp**（t = -4.31），甚至在 Pool P 上扣费净夏普 **0.170** 低于躺平不动的买入持有 **0.186**！这正是 Michaud（1989）经典命题的 A 股教科书级验证：均值–方差切点组合是**「估计误差放大器（Error Maximizer）」**——二阶矩（协方差 Σ）在金融市场中具有高度持续性，而一阶矩（用过去 3–24 个月涨跌幅外推未来期望收益 μ）在 A 股几乎全是噪音与反转陷阱，经 Σ<sup>-1</sup>μ 放大后，组合会反复把仓位重押在刚刚暴涨完的高波板块顶部。

### 4. 坦诚剖析：「相对乖离率/波动（RelBias）」消融实验

`rel_bias` 是本站工作台的特色方案：`w<sub>i</sub> ∝ (1 / σ<sub>i</sub>) · exp(−γ · ΔB<sub>i</sub> / σ<sub>i</sub>)`。它把两个机制打包在一起：**① `1/σ` 低波底仓**，以及 **② `exp(−γ · ΔB / σ)` 逆向乖离偏离**。究竟是谁贡献了超额收益？我们在季度再平衡、120 日回看下做了完整控制变量消融（Pool A 与 Pool P 同步验证）：

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th>变体设定（季度 · 120 日）</th>
        <th>Pool A 净年化</th>
        <th>Pool A 净夏普</th>
        <th>Pool A 换手</th>
        <th>Pool P 净年化</th>
        <th>Pool P 净夏普</th>
        <th>Pool P 回撤</th>
        <th>Pool P 换手</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>纯逆向乖离（剥离 1/σ，γ=1.0）</td>
        <td>10.98%</td>
        <td>0.379</td>
        <td>68.0%</td>
        <td>8.36%</td>
        <td>0.260</td>
        <td>-48.26%</td>
        <td>67.7%</td>
      </tr>
      <tr>
        <td>逆向相对乖离/波动（γ=2.2 极激进）</td>
        <td>11.07%</td>
        <td>0.385</td>
        <td>109.3%</td>
        <td>9.00%</td>
        <td>0.289</td>
        <td>-47.37%</td>
        <td>110.3%</td>
      </tr>
      <tr>
        <td>逆向相对乖离/波动（γ=1.6 激进）</td>
        <td>11.29%</td>
        <td>0.400</td>
        <td>95.2%</td>
        <td>9.24%</td>
        <td>0.303</td>
        <td>-46.81%</td>
        <td>95.9%</td>
      </tr>
      <tr>
        <td>逆向相对乖离/波动（γ=1.0 标准）</td>
        <td>11.52%</td>
        <td>0.416</td>
        <td>76.1%</td>
        <td>9.48%</td>
        <td>0.317</td>
        <td>-46.48%</td>
        <td>76.8%</td>
      </tr>
      <tr>
        <td>逆向相对乖离/波动（γ=0.5 温和）</td>
        <td>11.72%</td>
        <td>0.429</td>
        <td>57.0%</td>
        <td>9.66%</td>
        <td>0.327</td>
        <td><strong>-46.47%</strong></td>
        <td>57.8%</td>
      </tr>
      <tr class="hi">
        <td>纯波动率倒数（γ=0，无乖离倾斜）</td>
        <td>11.90%</td>
        <td><strong>0.437</strong></td>
        <td>37.8%</td>
        <td>9.79%</td>
        <td><strong>0.332</strong></td>
        <td>-46.78%</td>
        <td>39.1%</td>
      </tr>
      <tr class="hi">
        <td>顺势相对乖离/波动（动量 γ=0.5）</td>
        <td><strong>11.97%</strong></td>
        <td>0.435</td>
        <td><strong>30.9%</strong></td>
        <td><strong>9.80%</strong></td>
        <td>0.328</td>
        <td>-47.39%</td>
        <td><strong>31.6%</strong></td>
      </tr>
      <tr>
        <td>顺势相对乖离/波动（动量 γ=1.0）</td>
        <td>11.85%</td>
        <td>0.419</td>
        <td>42.7%</td>
        <td>9.65%</td>
        <td>0.314</td>
        <td>-48.31%</td>
        <td>42.1%</td>
      </tr>
      <tr class="sep">
        <td>等权季度再平衡（对照）</td>
        <td>11.29%</td>
        <td>0.390</td>
        <td>19.7%</td>
        <td>8.38%</td>
        <td>0.259</td>
        <td>-48.64%</td>
        <td>20.0%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表5　「相对乖离率/波动」控制变量消融实验（Pool A 与 Pool P，固定季度再平衡、120 日回看，单边费率 15 bps）。</p>

结果非常坦诚，没有任何粉饰余地：

- **一旦剥离 `1/σ` 底仓**，120 日纯逆向乖离在 Pool A 上掉回 **10.98%（弱于等权 11.29%）**，在 Pool P 上掉回 **8.36%（持平等权 8.38%）**，换手却高出 3.4 倍（68% vs 20%）。可见在全行业宽池上，`rel_bias (γ=1.0)` 跑赢等权的 **90% 以上功劳其实来自 `1/σ` 底仓**。
- **在 120 日季度口径下，逆向强度 γ 越大，净收益与夏普单调下滑**：`γ` 从 `0` 提到 `2.2`，Pool P 净年化从 `9.79%` 降至 `9.00%`，换手从 `39.1%` 暴涨至 `110.3%`（连毛收益都从 `9.92%` 降至 `9.36%`，说明不只是手续费拖累，更是**逆基本面长期趋势接飞刀**）。
- **两个令人意外的优化方向**：① 若坚持用逆向乖离，**把回看窗口缩到 40–60 日、把强度降到温和 `γ = 0.5`**，可以在几乎不牺牲 `1/σ` 夏普的前提下把最大回撤再压低约 `0.3–0.5 pp`；② 若保留 120 日窗口，把方向改为**温和顺势（动量 `γ = 0.5`）**叠加 `1/σ` 底仓，反而取得最高净年化（Pool A `11.97%`、Pool P `9.80%`）且**换手率比纯 `1/σ` 更低**（`30.9%` vs `37.8%`）——因为上涨资产自然漂移变重，顺势倾斜顺应了价格漂移而不必逆势频繁割赢家！
- **如何解释它此前在精选 5–6 只白马股上表现很好？** 当投资者凭基本面深度研究**提前排除了长期基本面下滑的行业输家**（例如全池都是高 ROE 现金牛、没有万科/中铝式的长期戴维斯双杀），跨股价格偏离更接近平稳均值回归过程，逆向乖离就会有效得多；但一旦放进**随机抽取的 30 行业大池**（赢家与衰落龙头共存），过强、过长周期的机械逆向就会演变成「不断卖出茅台/紫金，补仓地产/钢铁」。

---

## 四、均线/波动回看窗口与再平衡周期的最优解

### 1. 为什么「120 日最好」只对了一半？——关键的 `策略 × 回看` 交互

先把 6 个动态策略取平均看大盘边际（`60 / 120 / 250 / 500d`）：在全部 **5 个一线龙头股池**（`Pool A`、`Pool P`、`P_clean`、`A_tight`、`A_no_floor`）中，**120 交易日确实全部排名第一**（例如 `Pool A`：`120d 11.56% / 0.410` &gt; `250d 11.53% / 0.408` &gt; `500d 11.42% / 0.403` ≈ `60d 11.41% / 0.403`；`Pool P`：`120d 9.28% / 0.302` &gt; `60d 9.17% / 0.297` &gt; `250d 9.13% / 0.296` &gt; `500d 8.98% / 0.289`）。在 `A_tight` 与 `A_no_floor` 上，120 日显著优于 60 日（`p = 0.025 / 0.029`）。

然而，**一旦切换到 `Pool M`（成熟 #3–#4 同行）和 `Pool C / C_long`（申万一级行业指数），方向彻底翻转——500 日单调第一！** 在 `Pool C` 上：`500d 5.29% (0.143)` &gt; `250d 5.18% (0.139)` &gt; `120d 5.04% (0.134)` &gt; `60d 4.95% (0.131)`，`500d` 显著战胜 `120d`（`+0.25 pp, t = 2.32, p = 0.027`）与 `60d`（`+0.33 pp, t = 2.51`）；`C_long`（2007–2026）完全复现（`500d vs 120d: +0.20 pp, t = 2.25, p = 0.032`）。

把每个策略拆开来看 **`策略 × 回看窗口`** 交互矩阵，所有谜团瞬间豁然开朗：

<div class="mf-table-wrap">
  <table class="mf-table">
    <thead>
      <tr>
        <th>池 / 策略（净年化 / 净夏普）</th>
        <th>60 日（季线）</th>
        <th>120 日（半年线）</th>
        <th>250 日（年线）</th>
        <th>500 日（两年线）</th>
        <th>窗口形态</th>
        <th>120d vs 500d 刀切 t（夏普）</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Pool P · 最小波动 MinVol</td>
        <td>10.52% / 0.365</td>
        <td class="mf-pos"><strong>10.86% / 0.383</strong></td>
        <td>10.58% / 0.374</td>
        <td>10.36% / 0.366</td>
        <td>倒 U（峰 120d）</td>
        <td>+1.10（年化 +0.51 pp）</td>
      </tr>
      <tr>
        <td>Pool P · 风险平价 ERC</td>
        <td>9.60% / 0.322</td>
        <td class="mf-pos"><strong>9.63% / 0.323</strong></td>
        <td>9.41% / 0.314</td>
        <td>9.22% / 0.305</td>
        <td>倒 U（峰 120d）</td>
        <td class="mf-pos"><strong>+2.60*</strong>（p = 0.015，胜率 84%）</td>
      </tr>
      <tr>
        <td>Pool P · 波动率倒数 InvVol</td>
        <td>9.41% / 0.315</td>
        <td class="mf-pos"><strong>9.43% / 0.316</strong></td>
        <td>9.25% / 0.308</td>
        <td>9.08% / 0.299</td>
        <td>倒 U（峰 120d）</td>
        <td class="mf-pos"><strong>+2.31*</strong>（p = 0.028，胜率 83%）</td>
      </tr>
      <tr>
        <td>Pool P · 最大分散度 MaxDiv</td>
        <td>9.40% / 0.303</td>
        <td class="mf-pos"><strong>9.64% / 0.316</strong></td>
        <td>9.51% / 0.311</td>
        <td>9.42% / 0.308</td>
        <td>倒 U（峰 120d）</td>
        <td>+1.06（120 vs 60d p=0.046*）</td>
      </tr>
      <tr>
        <td>Pool P · 相对乖离 RelBias</td>
        <td class="mf-pos"><strong>9.61% / 0.319</strong></td>
        <td>9.37% / 0.309</td>
        <td>9.07% / 0.293</td>
        <td>8.78% / 0.275</td>
        <td><strong>单调递减（短窗优）</strong></td>
        <td>+1.89（60 vs 500d +0.83 pp）</td>
      </tr>
      <tr>
        <td>Pool P · 最大夏普 MaxSharpe</td>
        <td>6.47% / 0.159</td>
        <td>6.72% / 0.165</td>
        <td>6.94% / 0.175</td>
        <td class="mf-pos"><strong>7.04% / 0.182</strong></td>
        <td><strong>单调递增（少亏）</strong></td>
        <td>-0.58（换手 164%→77%）</td>
      </tr>
      <tr class="sep">
        <td>Pool A · 最小波动 MinVol</td>
        <td>12.06% / 0.447</td>
        <td class="mf-pos"><strong>12.33% / 0.464</strong></td>
        <td>12.12% / 0.457</td>
        <td>11.97% / 0.451</td>
        <td>倒 U（峰 120d）</td>
        <td>+0.79（年化 +0.36 pp）</td>
      </tr>
      <tr>
        <td>Pool A · 相对乖离 RelBias</td>
        <td class="mf-pos"><strong>11.78% / 0.424</strong></td>
        <td>11.65% / 0.417</td>
        <td>11.43% / 0.402</td>
        <td>11.31% / 0.393</td>
        <td><strong>单调递减（短窗优）</strong></td>
        <td>+1.29（60 vs 500d +0.47 pp）</td>
      </tr>
      <tr class="sep">
        <td>Pool C 指数 · 最小波动 MinVol</td>
        <td>5.36% / 0.158</td>
        <td>5.56% / 0.167</td>
        <td>5.83% / 0.178</td>
        <td class="mf-pos"><strong>6.18% / 0.193</strong></td>
        <td><strong>单调递增（长窗优）</strong></td>
        <td>500d 较 60d +0.82 pp</td>
      </tr>
      <tr>
        <td>Pool C 指数 · 风险平价 ERC</td>
        <td>5.25% / 0.143</td>
        <td>5.26% / 0.143</td>
        <td>5.27% / 0.143</td>
        <td>5.27% / 0.143</td>
        <td><strong>完全平坦（差 0.02 pp）</strong></td>
        <td>对窗口完全钝感</td>
      </tr>
      <tr>
        <td>Pool C 指数 · 相对乖离 RelBias</td>
        <td class="mf-pos"><strong>5.27% / 0.141</strong></td>
        <td>5.09% / 0.133</td>
        <td>4.84% / 0.122</td>
        <td>4.94% / 0.125</td>
        <td><strong>短窗 60d 胜出</strong></td>
        <td>7/7 基础池一致短窗优</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表6　<code>策略 × 回看窗口</code> 交互绩效表（跨 4 种再平衡周期 × 300 组合均值）。注：在纯净池 <code>P_clean</code> 中，ERC 的 120d 同样显著优于 250d（p = 0.034）与 500d（t = 2.56, p = 0.016）。</p>

为了排除只看 4 个离散刻度可能遗漏的极值，我们固定季度再平衡与 2011-01-04 统一起跑线，在 `Pool A`、`Pool P`、`Pool C` 上扫描了 **20 / 40 / 60 / 90 / 120 / 180 / 250 / 360 / 500 日**共 9 档精细曲线：

![9 档精细回看窗口曲线（20–500 交易日）](/photos/经济/a-share-rebalancing-multifactor-study/fig3_lookback_curve.svg)

图3　9 档精细回看窗口曲线（20–500 交易日，固定季度再平衡与统一起跑线 2011-01-04）。

图3 揭示了三条极具美感的统计规律：

1. **三股相反的经济学力量决定了不同策略的最优窗口**：
   - **一线龙头风险权重（MinVol / ERC / InvVol / MaxDiv）→ `120 日`（90–180 日宽高原）**：20–40 日短窗被财报季与情绪尖峰扰动，换手过高（MinVol 60d 年换手 93% vs 120d 67%）；500 日长窗（半衰期 167 日）又反应过慢，在 A 股典型的 6–12 个月行情加速期里，未能及时识别出正在「赶顶放波」的标的。**120 交易日（EWMA 半衰期 40 日，约两个月）**恰好卡在「过滤短期噪声」与「捕捉 A 股中期波动率体制切换」的黄金平衡点上——这也从大样本上独立解释了为何在工作台里「最小波动 + 120 日」屡屡拔得头筹。（不过若你的唯一目标是压低回撤与换手而非极致夏普，`min_vol` 的最大回撤从 60d 到 500d 仍在缓慢收敛：Pool P 从 `-47.1%` 降至 `-44.7%`，年换手从 `93%` 腰斩至 `34%`，故 `250d` 是更省心的备选。）
   - **逆向 `rel_bias` → `40–60 日`（7/7 池铁律！）**：无论是 2026 龙头、2010 PIT 龙头、Top-2、#3–#4 同行，还是 2007/2011 申万一级行业指数，**`rel_bias` 在全部 7 个基础池都是 `60d` 胜过 `120d / 250d / 500d`**！9 档精细曲线进一步把峰值锁定在 **`40 日`**（Pool A 净夏普 0.434 / 年化 11.88%；Pool P 0.329 / 9.75%；Pool C 0.145 / 5.33%）。原因直指行为金融学：A 股由主题轮动与拥挤交易驱动的过度反应，均值回归半衰期在 **1–3 个月（40–60 个交易日）**；一旦拉长至 1–2 年（250–500 日），相对均线乖离率测量的不再是「超买超卖」，而是**产业景气周期与盈利剪刀差**，此时逆向等于螳臂当车。
   - **`max_sharpe` → `250–500 日`**：历史收益均值信噪比极低，短窗 60d 等于高频追涨杀跌（年换手 **165%**），拉长窗口只能「减轻失血」，无法扭转其跑输等权的命运。
2. **为什么行业指数（Pool C）与二三线个股（Pool M）上的 `MinVol` 反而越长越好（500d 夺冠）？** 矩阵条件数决定一切。行业指数平均两两相关系数高达 **0.637**（个股仅 **0.316**），协方差矩阵 <strong>Σ</strong> 的最小特征值被高度压缩；二三线个股（Pool M）平均波动高达 **40.2%**、特质噪音极大。根据随机矩阵理论（Marchenko–Pastur 定律），对高相关或高噪声的短窗样本协方差直接求逆 <strong>Σ</strong><sup>-1</sup>，估计误差会剧烈放大，因此**必须拉长至 250–500 日**换取更稳定的相关性结构。作为反证，**不求逆矩阵的 `ERC` 在 Pool C 上横跨 60d 到 500d（窗口放大 8.3 倍），净年化分别是 `5.25% / 5.26% / 5.27% / 5.27%`，稳如磐石！**
3. **谨防过度拟合「精确天数」**：在 `120d` 与 `250d` 之间，一线龙头池大多数差异仅 **0.04–0.21 pp/年**（刀切法 p &gt; 0.25）。真正有意义的是选对**窗口量级区间**（风险权重选 120–250d、逆向乖离选 40–60d、行业指数 MinVol 选 250–500d），而非纠结 118 日还是 126 日。

### 2. 再平衡周期：季度与半年度的黄金甜区

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th>Pool P 策略 × 周期（净年化 / 净夏普 / 年换手）</th>
        <th>月度</th>
        <th>季度</th>
        <th>半年度</th>
        <th>年度</th>
      </tr>
    </thead>
    <tbody>
      <tr class="hi">
        <td>最小波动 MinVol</td>
        <td>9.94% / 0.355 / 109%</td>
        <td class="mf-pos"><strong>11.19% / 0.399 / 64%</strong></td>
        <td class="mf-pos">11.18% / 0.394 / 42%</td>
        <td>10.00% / 0.341 / 26%</td>
      </tr>
      <tr>
        <td>风险平价 ERC</td>
        <td>9.17% / 0.309 / 58%</td>
        <td>9.72% / 0.328 / 35%</td>
        <td class="mf-pos"><strong>9.85% / 0.330 / 24%</strong></td>
        <td>9.11% / 0.297 / 15%</td>
      </tr>
      <tr>
        <td>波动率倒数 InvVol</td>
        <td>9.04% / 0.304 / 58%</td>
        <td class="mf-pos"><strong>9.61% / 0.324 / 36%</strong></td>
        <td>9.65% / 0.322 / 25%</td>
        <td>8.88% / 0.288 / 16%</td>
      </tr>
      <tr>
        <td>最大分散度 MaxDiv</td>
        <td>9.20% / 0.301 / 97%</td>
        <td>9.55% / 0.312 / 53%</td>
        <td class="mf-pos"><strong>9.89% / 0.325 / 32%</strong></td>
        <td>9.34% / 0.300 / 19%</td>
      </tr>
      <tr>
        <td>相对乖离/波动 RelBias</td>
        <td>8.30% / 0.269 / 127%</td>
        <td>9.39% / 0.310 / 72%</td>
        <td class="mf-pos"><strong>9.74% / 0.316 / 46%</strong></td>
        <td>9.41% / 0.300 / 29%</td>
      </tr>
      <tr class="sep">
        <td>等权再平衡 Equal</td>
        <td>8.30% / 0.257 / 34%</td>
        <td>8.38% / 0.259 / 20%</td>
        <td class="mf-pos"><strong>8.62% / 0.265 / 14%</strong></td>
        <td>8.11% / 0.244 / 10%</td>
      </tr>
      <tr>
        <td>最大夏普 MaxSharpe</td>
        <td class="mf-pos">8.22% / 0.214 / 253%</td>
        <td>6.98% / 0.174 / 121%</td>
        <td>6.40% / 0.160 / 67%</td>
        <td class="mf-neg">5.58% / 0.133 / 39%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表7　<code>策略 × 再平衡周期</code> 交互绩效（Pool P，跨 4 档回看窗口 × 300 组合均值）。全 112 组参数组合中的总冠军：<strong>Pool A</strong> 为 <code>MinVol / 半年度 / 120d</code>（净年化 13.17%，净夏普 0.494）；<strong>Pool P</strong> 同样为 <code>MinVol / 半年度 / 120d</code>（11.62%，0.412，与 <code>季度 / 120d</code> 的 11.50% / 0.410 几乎持平）；<strong>P_clean</strong> 为 <code>MinVol / 季度 / 120d</code>（11.18%，0.412）；<strong>Pool C 指数</strong>为 <code>MinVol / 半年度 / 500d</code>（6.39%，0.202）。</p>

![再平衡周期交互热力图与持股个数 K=3..7 分散放大效应](/photos/经济/a-share-rebalancing-multifactor-study/fig5_heatmaps_and_k.svg)

图4　左：Pool P `策略 × 再平衡周期` 净夏普热力图；右：Pool A 组合持股数 `K = 3–7` 的分散与优化放大效应。

为何除 `Pool B` 略偏月度外，绝大多数标的池（`A / P / P_clean / M / C`）上**月度连毛收益都输给季度与半年度**（例如 Pool A 7 策略平均毛年化：月度 `11.47%` &lt; 季度 `11.74%` &lt; 半年度 `12.08%`，换手却从 `35.8%` 暴增至 `105.2%`）？因为个股与行业在 1–2 个月内常存在短期趋势延续，**月度调仓过早截断了尚未走完的季度波段**，且付出了 `0.35 pp/年` 的摩擦成本；相反，**季度与半年度**（恰好对应 A 股季报/中报/年报业绩窗口，以及 6 月/12 月指数调样与资金结算节奏）既让赢家充分奔跑了一段，又能在半年级别均值回归发生前锁定波动红利；**年度调仓**在行业指数上尚可（波动慢、相关性高），但在个股池错过了大量年内振幅（如 2015 年上半年冲顶与下半年腰斩均发生在同一年内），净年化较半年度骤降 `0.70–0.94 pp/年`。

---

## 五、持股个数 K、权重上下限、EWMA 与费率稳健性

1. **持股个数 K = 3 → 7：双重红利叠加**。跨申万一级行业将持股从 3 只增至 7 只，不仅带来了传统的**分散降波红利**（Pool A `MinVol` 最大回撤从 `-52.3%` 骤降至 **`-43.1%`**，整整收敛 **9.2 pp**；Pool P 从 `-51.0%` 降至 **`-42.3%`**，收敛 **8.7 pp**），更带来了**优化器自由度红利**——只有 3 只股票时，`[5%, 50%]` 约束几乎锁死了调整空间；扩到 7 只后，`MinVol` 相对 `Equal` 的净夏普增益从 `K=3` 的 **`+0.046`** 翻倍至 `K=7` 的 **`+0.096`**（Pool A，见图4B），在 Pool C 上更从 **`+0.029`** 几乎三倍放大至 **`+0.083`**！实操中，**5–7 个低相关行业**是个人投资者兼顾研究精力与组合优化威力的甜区。
2. **单股上下限 `[floor, cap]`：防止「卖飞」的保费很便宜**。在工作台新增的「最低持仓下限」保护有多贵？单股上下限敏感性检验（季度 120d）显示：
   - 对 `ERC` 与 `InvVol`，权重天生温和，在 `0%–100%` 到 `5%–50%` 之间几乎完全不变（`9.92% → 9.91%`）。
   - 对 `MinVol`，从 `0%–50%` 加上 **5% 最低底仓**变为 `5%–50%`，Pool A 净年化仅微降 **0.09 pp**（`12.54% → 12.45%`），Pool P 降 **0.47 pp**（`11.97% → 11.50%`），却彻底消除了把未来十倍周期股（如紫金矿业）清零卖飞的心理踏空风险；若进一步收紧到 `5%–35%`，Pool A 仍达 `12.37% / 0.462`、Pool P `10.99% / 0.384`，换手率同步下降约 10–15 pp。
   - 对 `MaxSharpe`，无约束 `0%–100%` 是灾难（Pool P 跌至 **`4.67% / 0.075`**），强行收紧到 `10%–35%` 后反而「被救活」到 `7.77% / 0.217`——进一步印证其超额来自约束强迫它向等权靠拢。
3. **EWMA 指数加权 vs 简单等权滚动**：在全部 4 个纯风险策略上，两者扣费净夏普几乎**毫无差异**（差值均在 **±0.004** 以内！如 Pool A `MinVol`：EWMA `12.45% / 0.472` vs Simple `12.46% / 0.471`；Pool P：EWMA `11.50% / 0.410` vs Simple `11.42% / 0.408`），但简单滚动能把年换手率再省下 **4–9 pp**（`MinVol` 从 `72%` 降至 `62%`）。如果你偏向极简低换手，选简单滚动完全不吃亏。
4. **交易成本压力测试（单边 0 / 15 / 30 / 50 bps）**：即便把摩擦成本放大到极端恶劣的**单边 0.50%（往返 1.0%，含高冲击成本与旧印花税）**，在季度 120d 口径下，`MinVol`、`ERC`、`InvVol`、`MaxDiv` **在 Pool A 与 Pool P 上仍全部跑赢 `Equal`**（Pool P 50 bps 净年化：`MinVol 10.93%` &gt; `ERC 9.62%` &gt; `InvVol 9.49%` &gt; `MaxDiv 9.22%` &gt; `RelBias 8.89%` &gt; `Equal 8.22%` &gt;&gt; `MaxSharpe 5.96%`）；唯有 `RelBias (γ=1.0)` 在 Pool A 上于 50 bps 时被高换手拖累、小幅跌破等权（`10.93%` vs `11.13%`）。当前 A 股低佣金 + 单边千 0.5 印花税下，大盘龙头实盘单边综合成本通常仅 `8–15 bps`，**核心结论对交易摩擦高度免疫**。

---

## 六、结合 A 股历史周期与市场微观结构的机理剖析

统计相关性若缺乏经济机理支撑，在样本外极易失效。把 2011–2026 拆成四轮风格截然不同的 A 股大周期（表8 与图5A），我们可以清楚看见**风险权重凭什么赚钱、又在什么时候一定跑输**：

<div class="mf-table-wrap">
  <table class="mf-table">
    <thead>
      <tr>
        <th>Pool P 历史阶段（扣费年化 / 最大回撤）</th>
        <th>最小波动</th>
        <th>风险平价</th>
        <th>波动倒数</th>
        <th>相对乖离</th>
        <th>等权再平衡</th>
        <th>最大夏普</th>
        <th>买入持有</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>2011–2013 紧缩分化熊</td>
        <td class="mf-pos"><strong>-5.3% / -35.6%</strong></td>
        <td>-6.7% / -37.9%</td>
        <td>-6.8% / -38.5%</td>
        <td>-6.4% / -39.2%</td>
        <td>-7.6% / -40.2%</td>
        <td class="mf-neg">-11.2% / -44.9%</td>
        <td>-7.8% / -39.4%</td>
      </tr>
      <tr>
        <td>2014–2015 杠杆疯牛与股灾</td>
        <td class="mf-pos"><strong>+58.9% / -39.8%</strong></td>
        <td>+52.1% / -41.9%</td>
        <td>+51.1% / -41.9%</td>
        <td class="mf-pos">+55.6% / -40.9%</td>
        <td>+47.5% / -43.0%</td>
        <td class="mf-neg">+37.7% / -47.1%</td>
        <td>+43.5% / -42.7%</td>
      </tr>
      <tr>
        <td>2016–2020 核心资产抱团牛</td>
        <td>+11.8% / <strong>-32.1%</strong></td>
        <td>+11.2% / -32.6%</td>
        <td>+11.4% / -32.6%</td>
        <td class="mf-neg">+9.8% / -33.4%</td>
        <td>+10.3% / -34.4%</td>
        <td>+12.2% / -37.3%</td>
        <td class="mf-pos"><strong>+13.8%</strong> / -36.4%</td>
      </tr>
      <tr>
        <td>2021–2026 红利与资源周期</td>
        <td class="mf-pos"><strong>+9.4% / -29.4%</strong></td>
        <td>+8.0% / -30.1%</td>
        <td>+7.8% / -29.9%</td>
        <td>+7.1% / -31.4%</td>
        <td>+6.4% / -32.6%</td>
        <td class="mf-neg">+6.3% / -39.6%</td>
        <td class="mf-neg">+0.3% / -40.9%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表8　A 股四轮历史大周期分阶段绩效（Pool P，2010 PIT 无前视池；Pool A 与 Pool C 方向完全同构）。</p>

![A 股四轮历史市场周期表现与相对乖离/波动消融实验](/photos/经济/a-share-rebalancing-multifactor-study/fig6_regimes_and_ablation.svg)

图5　左：Pool P 四轮 A 股大周期中各策略相对「等权再平衡」的超额年化收益；右：`rel_bias` 剥离 `1/σ` 与调整强度 `γ` 的消融实验。

为什么「只看波动与相关、完全不预测收益」的策略，竟然在 2014–2015 疯牛中跑赢等权 **+11.3 pp/年**、在 2011–2013 熊市少跌 **+2.3 pp/年**、在 2021–2026 震荡红利期领先 **+3.0 pp/年**（较买入持有领先高达 **+9.0 pp/年**）？背后是四条高度契合 A 股基因的结构性机理：

1. **A 股独有的「慢涨缩波、赶顶放波」非对称性**：与美股「慢牛极低波、崩盘急放波」的纯杠杆效应不同，A 股由于缺乏低成本个股做空工具且存在大量高换手散户与游资，**泡沫后半段往往伴随着剧烈的双向宽幅震荡与天量放波**（2015 年上半年的 TMT/中字头、2021 年初的茅指数/锂电光伏无不如此）。以 120 日 EWMA 衡量的 `MinVol / ERC` 在主升浪尾声波动率飙升时**自动、机械地减仓泡沫品种**，把筹码切向当时无人问津、波动收敛到冰点的低估值防御板块——这正是 2014–2015 周期中 `MinVol`（+58.9%）与 `RelBias`（+55.6%，在 Pool C 指数池更拿下 +52.1% 第一！）反杀 `MaxSharpe`（+37.7%）的直接原因。
2. **卖空受限与博彩偏好下的低波异象（BAB / Idiosyncratic Volatility Puzzle）**：Baker 等（2011）、Frazzini &amp; Pedersen（2014）证明，当市场参与者面临杠杆约束、无法轻易做空高波股票，同时个人投资者偏好高波动「彩票型」标的并支付过高溢价时，**高波资产的长期风险调整收益乃至绝对收益反而系统性低于低波资产**。A 股的 T+1、涨跌停吸引打板资金、融券极度稀缺，以及公募基金「相对排名锦标赛」激励（落后基金被迫追买高 Beta 板块博弹性），都在制度层面显著放大了低波异象。
3. **几何复利的方差损耗（Volatility Drag）**：单资产与组合的长期几何复合年化增长率近似满足 `g ≈ μ − ½σ²`。当个股年化波动率高达 36%–40% 时，`½σ²` 每年就会硬生生吞噬掉 **6.5%–8.0%** 的复利！通过跨行业再平衡与风险权重把组合波动压低 `1.5–1.8 pp`，哪怕算术平均收益 μ 完全不变，几何年化也会自动增厚约 `0.4 pp/年`，并在熊市少跌 3–6 pp 时大幅降低后续「回本涨幅门槛」。
4. **它的「阿喀琉斯之踵」——2016–2020 核心资产单边抱团牛**：没有任何策略能穿越所有季节不跑输。2016–2020 年外资北向持续流入、棚改货币化与供给侧改革叠加，造就了长达 5 年的单边结构性慢牛（茅台、格力、万华、恒瑞连涨数倍且趋势平滑）。在这样的环境里，**越勤快地逆势再平衡、越早削减飘红赢家，就越跑输「买入持有」**（表8：`Buy &amp; Hold +13.8%` &gt; `MaxSharpe +12.2%` &gt; `MinVol +11.8%` &gt; `ERC +11.2%` &gt; `RelBias +9.8%`；Pool A 差距更大：`Buy &amp; Hold +16.0%` vs `RelBias +11.7%`）。不过值得欣慰的是，**即便在最不利于风险权重的 2016–2020，`MinVol / ERC` 依然守住了最低最大回撤（`-29.2% / -29.6%` vs `Buy &amp; Hold -33.9%` on Pool A），且一旦进入 2021–2026 风格反转，`Buy &amp; Hold` 此前集中暴露在高位抱团股上的仓位立即遭遇 `-40.9%` 回撤与 `0.3%/年` 的五年停滞，把前 5 年的多赚悉数回吐！**

---

## 七、跨池可迁移性评估与边界条件

### 1. 横向可迁移性：7 个独立标的池 + 前视偏差定量度量

![跨标的池稳健性矩阵](/photos/经济/a-share-rebalancing-multifactor-study/fig2_cross_pool_ranking.svg)

图6　跨标的池稳健性矩阵：7 个独立宇宙中的 Δ净夏普（相对同池等权再平衡）与 Friedman 平均名次。

把视角拉到全部 **7 个独立标的池**（2026 Top-1、2010 PIT Top-1、剔除盐湖/分众的纯净池 `P_clean`、与 A 零重合的 `Top-2` 龙二池、更高波动的 `成熟 #3–#4` 池、以及 2011 / 2007 两个申万一级行业指数池），图6 与下述两组发现直接支撑了结论的横截面与跨时期稳健性：

- **策略排序 7/7 池零反转**：`MinVol` 在 7 个池中均秩 **2.29**（全部第一），`ERC` **3.10**，`InvVol` **3.43**，`MaxDiv` **3.66**，`RelBias` **4.15**，`Equal` **5.26**，`MaxSharpe` **6.12**（全部垫底）。从 2007 年 6,124 点前夕起算的 **19 年超长周期 `C_long`**（4,747 交易日，经历 2008 年 -71.8% 股灾）同样保持完全一致的梯队。
- **剔除极端个股（`P_clean`）结论纹丝不动**：同时删掉 311 日停牌的盐湖股份（000792.SZ）与 2015 年借壳上市的分众传媒（002027.SZ，2010 年底原壳股七喜控股总市值仅约 19.5 亿元）后，`MinVol` 仍以 `10.14% / 0.364`（较等权 `+2.02 pp, t = 2.78, p<sub>Holm</sub> = 0.040`）夺冠，`ERC / InvVol` 胜率高达 **99.0%**（`t = 4.57 / 4.71`）。
- **意外发现 — 前视偏差量化与「防王座更替缓冲垫」**：对比完全相同 30 个行业的 `Pool A`（2026 龙头）与 `Pool P`（2010 龙头），11/30 的行业龙头更替竟然给 `Buy &amp; Hold` 虚增了 **`+2.54 pp/年`**（`9.16%` vs `6.62%`）、给 `Equal` 虚增了 **`+2.94 pp/年`**（`11.29%` vs `8.35%`）、给 `MaxSharpe` 虚增了 **`+3.12 pp/年`**——但给 `MinVol` 只虚增了 **`+1.54 pp/年`**！换句话说，**在没有上帝视角的真实投资（Pool P）里，风险权重相对等权的超额不仅没有缩小，反而从 +0.84 pp 扩大到了 +2.23 pp（t 值从 1.07 跳升至 3.15）！** 因为真实世界里，你今天买下的行业龙头，15 年后注定有约三分之一会跌落神坛（中铝、华能、上汽、万科、国航等），而衰退期往往伴随着高波动与趋势恶化，风险权重起到了天然的「自动减配衰落龙头」保险作用。

### 2. 纵向可迁移性：面向未来 10 年 A 股的衰减与留存评估

历史 15–19 年的规律，能否直接照搬到 2027 年以后的 A 股？随着**低利率常态化、ETF 与险资等机构化占比提升、退市与再融资监管收紧、以及 2021–2026 红利低波赛道本身的交易拥挤度抬升**，我们必须区分哪些结论是「数学/统计底层铁律」，哪些只是「阶段性宏观红利」：

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th class="wrap-col">实证结论</th>
        <th>未来可迁移性</th>
        <th class="wrap-col">留存逻辑与可能失效的触发条件</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="wrap-col">① 避免用历史均值做 <code>MaxSharpe</code> 优化</td>
        <td><span class="mf-badge hi">极高</span></td>
        <td class="wrap-col">数理统计铁律（均值估计误差 ≫ 协方差误差），在美股、欧股、日股与商品跨资产文献（DeMiguel 等 2009）中同样成立，永不过时。</td>
      </tr>
      <tr>
        <td class="wrap-col">② 跨低相关行业持股（5–7 行业）+ 季/半年再平衡</td>
        <td><span class="mf-badge hi">高</span></td>
        <td class="wrap-col">基于方差损耗与 Fernholz–Shay 几何复利。即便未来机构化使个股波动率从 36% 降至 26%（红利幅度从 ~2.0 pp 收敛至 ~1.0 pp），只要相关性保持低位且无极端单边抱团，正方向依然稳健。</td>
      </tr>
      <tr>
        <td class="wrap-col">③ <code>MinVol / ERC / InvVol</code> 的<strong>降波与夏普优势</strong></td>
        <td><span class="mf-badge hi">中高</span></td>
        <td class="wrap-col">波动率聚集性是全球金融市场的普适实证规律。降波（-1.0 ～ -1.6 pp）几乎必然延续；但<strong>需要注意</strong>：2021–2026 的低波<strong>绝对收益</strong>红利叠加了无风险利率下行（十年期国债走低推动银行/煤炭/公用事业估值重估）。</td>
      </tr>
      <tr>
        <td class="wrap-col">④ <code>MinVol</code> 跑赢等权高达 +2 pp/年的<strong>绝对收益差</strong></td>
        <td><span class="mf-badge mid">中等（预期收敛）</span></td>
        <td class="wrap-col">若未来进入「经济强复苏 + 利率上行 + AI/科技长周期单边牛市」（类似 2016–2020 抱团或 2023–2025 美股七巨头），或红利低波 ETF 极度拥挤导致低波股估值偏贵，<code>MinVol</code> 的绝对收益可能阶段性连续 2–3 年跑输等权与买入持有，<strong>长期合理预期应下调至 +0.3 ～ +1.0 pp/年（仍伴随更低波动）</strong>。</td>
      </tr>
      <tr>
        <td class="wrap-col">⑤ 风险权重 <code>120d</code> vs <code>250d</code> 的精确微差</td>
        <td><span class="mf-badge mid">中等</span></td>
        <td class="wrap-col">若 A 股逐步去散户化、波动周期拉长并向美股/港股靠拢，风险权重最优高原可能从 <code>90–180d</code> 平滑右移至 <code>120–250d</code>；<code>ERC / InvVol</code> 对窗口不敏感，迁移风险最小。</td>
      </tr>
      <tr>
        <td class="wrap-col">⑥ <code>RelBias (40–60d)</code> 短期跨行业逆向</td>
        <td><span class="mf-badge lo">中低（依赖标的筛选）</span></td>
        <td class="wrap-col">高度依赖「市场仍以短期情绪过度反应为主」且「组合内不含永久性基本面恶化标的」。一旦退市常态化或产业出清加快，无基本面过滤的机械越跌越买风险显著上升。</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表9　核心实证结论面向未来 A 股市场的纵向可迁移性评级。</p>

### 3. 四条可直接在本站工作台落地的配置建议

结合上述统计结论，打开[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「3. 自选组合」时，可按以下四档模板直接配置（**前提永远是先完成跨行业选股，确保篮子内两两平均相关系数尽量低于 0.40**）：

1. **默认核心稳健档（推荐大多数人）**：**`风险平价 ERC`** + **`半年度或季度再平衡`** + **`120 日或 250 日`** + 单股上下限 **`5% ～ 35%`**（5–7 个低相关申万一级行业龙头）。统计胜率最高（96%–99%）、换手仅 24%–35%/年、不依赖极端押注单只红利股、对回看窗口几乎钝感。
2. **防御与极致夏普档**：**`最小波动 MinVol`** + **`季度或半年度再平衡`** + **`120 日（个股）/ 250–500 日（行业指数）`** + 单股上下限 **`5% ～ 50%`**（强烈建议保留 **≥5% 最低底仓**，以极小的收益保费避免彻底卖飞弹性周期龙头）。
3. **精选高质量白马的波段增强档**：仅当你对篮子内 **每一只股票的 5 年基本面护城河都有充分信心**（排除地产/强衰退周期陷阱）时，再启用 **`相对乖离/波动 RelBias`**，并将**回看窗口调短至 `60 日`**、**偏离强度设为温和 `γ = 0.5`**、**半年度/季度调仓**；若更偏好顺应中期趋势并压低换手，则选择 **`顺势 γ = 0.5`** 或直接退回 **`波动率倒数 InvVol`**。
4. **明确避坑项**：**不要直接把 `历史最大夏普` 当作未来实盘调仓指令**——在工作台中它仅适合作为「事后回顾过去谁涨得最好」的参照标尺。

---

## 附录：Pool A vs Pool P 龙头对照表与研究局限

### 1. 研究方法论局限声明

- **幸存者与退市偏差（残留）**：`Pool P` 虽然严格按 **2010-12-31 历史真实总市值** 从现存 2010 年前上市股票中选出行业第一（105 只候选股全部拉取历史时点市值），解决了「龙头更替前视偏差」，但未纳入 2011–2026 年间已**退市**的公司。不过由于各申万一级 2010 年的市值第一名几乎均为超大型央国企或全国性龙头，该层级的实际退市率极低，仅少量行业（如重组后的盐湖股份、借壳的分众传媒）存在特殊事件，本文已通过 `P_clean` 池（28 行业）单独验证结论稳健。
- **涨跌停板与流动性冲击**：调仓日停牌已实现仓位冻结，但未对极端行情下「一字涨跌停无法按收盘价成交」做顺延撮合；不过大盘龙头除 2015 年 7 月千股跌停极少数交易日外，绝大多数季/半年首日均可正常成交，且 50 bps 单边费率压力测试已留出充足安全垫。
- **税费与现金流简化**：全收益复权价假设分红免税即时再投资，未计入持股不足 1 年的差异化红利税（季/半年调仓中 `ERC / InvVol` 年换手仅 24%–36%，底仓多数持股逾年，实际红利税拖累较小）。
- **无宏观估值择时**：本文聚焦「全仓内部动态权重」的纯净对比，未引入权益估值温度计或股债动态配比（后者可配合工作台「1. 大盘估值」联动使用）。

### 2. Pool A（2026 Top-1）与 Pool P（2010 PIT Top-1）30 行业完整对照

下表列出两个核心龙头池的全部 30 个申万一级行业代表股（19 个行业 16 年间维持同一龙头，**11 个行业发生王座更替**，已标注「更替」；公用事业因长江电力在 2008–2009 年重组停牌约一年、预热期有效交易日不足 500 日，由国投电力与华能国际分别代表）：

<div class="mf-table-wrap">
  <table class="mf-table compact">
    <thead>
      <tr>
        <th>申万一级行业</th>
        <th>Pool A（2026 Top-1）</th>
        <th>Pool P（2010 PIT Top-1）</th>
        <th>状态</th>
        <th>申万一级行业</th>
        <th>Pool A（2026 Top-1）</th>
        <th>Pool P（2010 PIT Top-1）</th>
        <th>状态</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>银行</td><td>工商银行 601398</td><td>工商银行 601398</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">钢铁</td><td>宝钢股份 600019</td><td>宝钢股份 600019</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>石油石化</td><td>中国石油 601857</td><td>中国石油 601857</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">公用事业</td><td>国投电力 600886</td><td>华能国际 600011</td><td><span class="mf-badge mid">更替</span></td>
      </tr>
      <tr>
        <td>食品饮料</td><td>贵州茅台 600519</td><td>贵州茅台 600519</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">建筑材料</td><td>中国巨石 600176</td><td>海螺水泥 600585</td><td><span class="mf-badge mid">更替</span></td>
      </tr>
      <tr>
        <td>煤炭</td><td>中国神华 601088</td><td>中国神华 601088</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">建筑装饰</td><td>中国中铁 601390</td><td>中国中铁 601390</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>非银金融</td><td>中国人寿 601628</td><td>中国人寿 601628</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">计算机</td><td>科大讯飞 002230</td><td>科大讯飞 002230</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>有色金属</td><td>紫金矿业 601899</td><td>中国铝业 601600</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">传媒*</td><td>分众传媒 002027</td><td>分众传媒 002027</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>医药生物</td><td>恒瑞医药 600276</td><td>恒瑞医药 600276</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">商贸零售</td><td>小商品城 600415</td><td>小商品城 600415</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>国防军工</td><td>中国船舶 600150</td><td>中国船舶 600150</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">综合</td><td>东阳光 600673</td><td>东阳光 600673</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>交通运输</td><td>中远海控 601919</td><td>中国国航 601111</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">房地产</td><td>保利发展 600048</td><td>万科 A 000002</td><td><span class="mf-badge mid">更替</span></td>
      </tr>
      <tr>
        <td>基础化工*</td><td>万华化学 600309</td><td>盐湖股份 000792</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">纺织服饰</td><td>雅戈尔 600177</td><td>雅戈尔 600177</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>家用电器</td><td>格力电器 000651</td><td>格力电器 000651</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">轻工制造</td><td>太阳纸业 002078</td><td>太阳纸业 002078</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>电力设备</td><td>国电南瑞 600406</td><td>东方电气 600875</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">农林牧渔</td><td>新希望 000876</td><td>北大荒 600598</td><td><span class="mf-badge mid">更替</span></td>
      </tr>
      <tr>
        <td>机械设备</td><td>中国中车 601766</td><td>三一重工 600031</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">环保</td><td>瀚蓝环境 600323</td><td>首创环保 600008</td><td><span class="mf-badge mid">更替</span></td>
      </tr>
      <tr>
        <td>汽车</td><td>潍柴动力 000338</td><td>上汽集团 600104</td><td><span class="mf-badge mid">更替</span></td>
        <td style="text-align:left;font-weight:600;color:#0f172a">社会服务</td><td>锦江酒店 600754</td><td>锦江酒店 600754</td><td class="mf-muted">蝉联</td>
      </tr>
      <tr>
        <td>通信</td><td>中国联通 600050</td><td>中国联通 600050</td><td class="mf-muted">蝉联</td>
        <td style="text-align:left;font-weight:600;color:#0f172a">美容护理</td><td>上海家化 600315</td><td>上海家化 600315</td><td class="mf-muted">蝉联</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="mf-tcap">表10　Pool A 与 Pool P 全部 30 个申万一级行业龙头对照表。标 * 两行（盐湖股份 311 日破产重整停牌、分众传媒 2015 年借壳七喜控股）在纯净对照池 <code>P_clean</code> 中已同步剔除。</p>

---

## 参考文献与数据来源

- **数据来源与在线复现**：本站[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「3. 自选组合」引擎及 v5 量化数据接口（2005–2026 申万一级动态流通市值加权全收益指数与个股后复权日线，1 年新股缓冲期）。
- **Fernholz, R., &amp; Shay, B. (1982).** *Stochastic Portfolio Theory and Stock Market Equilibrium.* Journal of Finance, 37(2), 615–624.（等权定期再平衡超额增长率公式来源。）
- **Michaud, R. O. (1989).** *The Markowitz Optimization Enigma: Is ‘Optimized’ Optimal?* Financial Analysts Journal, 45(1), 31–42.（均值–方差最大夏普组合「估计误差放大器」理论。）
- **DeMiguel, V., Garlappi, L., &amp; Uppal, R. (2009).** *Optimal Versus Naive Diversification: How Inefficient is the 1/N Portfolio Strategy?* Review of Financial Studies, 22(5), 1915–1953.（参数估计误差下 1/N 基准与风险优化组合的经典样本外对比。）
- **Maillard, S., Roncalli, T., &amp; Teïletche, J. (2010).** *The Properties of Equally Weighted Risk Contribution Portfolios.* Journal of Portfolio Management, 36(4), 60–70.（风险平价 ERC 的理论性质与介于等权与最小方差之间的波动位置。）
- **Choueifaty, Y., &amp; Coignard, Y. (2008).** *Toward Maximum Diversification.* Journal of Portfolio Management, 35(1), 40–51.（最大分散度组合与分散比率 DR。）
- **Frazzini, A., &amp; Pedersen, L. H. (2014).** *Betting Against Beta.* Journal of Financial Economics, 111(1), 1–25; **Baker, M., Bradley, B., &amp; Wurgler, J. (2011).** *Benchmarks as Limits to Arbitrage: Understanding the Low-Volatility Anomaly.* Financial Analysts Journal, 67(1), 40–54.（低波动异象的杠杆约束与相对排名行为机理。）
- **Ledoit, O., &amp; Wolf, M. (2004).** *Honey, I Shrunk the Sample Covariance Matrix.* Journal of Portfolio Management, 30(4), 110–119.（高相关或短窗口下样本协方差矩阵求逆误差的来源与收缩原理。）
