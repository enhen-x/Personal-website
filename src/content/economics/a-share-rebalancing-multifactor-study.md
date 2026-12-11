---
title: 动态再平衡与风险权重配置的有效性检验：基于 A 股跨行业龙头的多因素实证研究
date: 2026-12-10
description: 基于本站「自选组合」优化引擎，跨 9 个标的池执行 302,400 组五因子全析因样本外日频回测（2011—2026），系统检验 A 股跨行业龙头组合的权重方案有效性、回看窗口交互结构与长期可迁移性。
---

<style>
  .entry-content p > img {
    border-radius: 0 !important;
    box-shadow: none !important;
    margin-top: 1.9rem !important;
    background: #ffffff;
  }
  .entry-content p.tbl-title {
    margin-top: 2rem !important;
    margin-bottom: 0.45rem !important;
    font-family: 'Noto Serif SC', serif;
    font-size: 0.94rem !important;
    font-weight: 700;
    color: #111827;
    text-align: center;
    line-height: 1.5 !important;
  }
  .entry-content p.tbl-note {
    margin-top: 0.45rem !important;
    margin-bottom: 1.65rem !important;
    font-size: 0.8rem !important;
    line-height: 1.68 !important;
    color: #6b7280;
  }
  .acad-tbl-wrap {
    width: 100%;
    overflow-x: auto;
    margin: 0 !important;
    -webkit-overflow-scrolling: touch;
  }
  .entry-content table.three-line {
    width: 100% !important;
    min-width: 540px;
    table-layout: auto !important;
    border-collapse: collapse !important;
    border: 0 !important;
    border-top: 1.5px solid #111827 !important;
    border-bottom: 1.5px solid #111827 !important;
    border-radius: 0 !important;
    background: #ffffff !important;
    font-size: 0.79rem !important;
    line-height: 1.5 !important;
    font-variant-numeric: tabular-nums;
    margin: 0 !important;
  }
  .entry-content table.three-line.narrow {
    min-width: 460px;
  }
  .entry-content table.three-line th,
  .entry-content table.three-line td {
    width: auto !important;
    padding: 0.46rem 0.56rem !important;
    text-align: right !important;
    vertical-align: middle !important;
    white-space: nowrap;
    border: 0 !important;
    background: transparent !important;
    color: #1f2937;
    word-break: normal !important;
  }
  .entry-content table.three-line th:first-child,
  .entry-content table.three-line td:first-child {
    width: auto !important;
    text-align: left !important;
    color: #111827;
  }
  .entry-content table.three-line th.tl,
  .entry-content table.three-line td.tl {
    text-align: left !important;
  }
  .entry-content table.three-line th.tc,
  .entry-content table.three-line td.tc {
    text-align: center !important;
  }
  .entry-content table.three-line th.wrap,
  .entry-content table.three-line td.wrap {
    white-space: normal;
    text-align: left !important;
    min-width: 150px;
    vertical-align: top !important;
  }
  .entry-content table.three-line thead th {
    background: #ffffff !important;
    color: #111827 !important;
    font-weight: 700 !important;
    font-size: 0.75rem !important;
    border-bottom: 0.9px solid #1f2937 !important;
    padding-top: 0.55rem !important;
    padding-bottom: 0.52rem !important;
  }
  .entry-content table.three-line tr.mid-rule td {
    border-top: 0.65px solid #9ca3af !important;
  }
  .entry-content table.three-line tr.panel-row td {
    border-top: 0.65px solid #9ca3af !important;
    border-bottom: 0.5px solid #d1d5db !important;
    padding-top: 0.48rem !important;
    padding-bottom: 0.36rem !important;
    font-style: italic;
    font-weight: 600;
    color: #111827;
    text-align: left !important;
  }
  .entry-content table.three-line tbody tr:first-child.panel-row td {
    border-top: 0 !important;
  }
  .acad-eq {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin: 0.95rem 0 !important;
    padding: 0.35rem 0.4rem;
    font-family: 'Noto Serif SC', 'Times New Roman', Georgia, serif;
    font-size: 0.94rem;
    line-height: 1.75;
    color: #111827;
    overflow-x: auto;
  }
  .acad-eq .eq-body {
    flex: 1 1 auto;
    text-align: center;
    white-space: nowrap;
  }
  .acad-eq .eq-num {
    flex: 0 0 auto;
    font-size: 0.86rem;
    color: #4b5563;
    font-variant-numeric: tabular-nums;
  }
  .acad-ref p {
    font-size: 0.9rem !important;
    line-height: 1.78 !important;
    padding-left: 2rem;
    text-indent: -2rem;
    color: #374151;
    margin-top: 0.65rem !important;
  }
</style>

> **摘要：** 本文与本站[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「自选组合」模块的滚动样本外求解框架保持同源，以 2011 年 1 月 4 日至 2026 年 12 月 9 日（3,869 个交易日）为统一评估区间，构建包含 2010 年底静态历史时点（Point-in-Time）老股龙头在内的 9 个主实验标的池（另设 3 个覆盖 2016/2019/2021—2026、纳入宁德时代/比亚迪/工业富联/中际旭创等新经济龙头的当代对照池），针对标的宇宙、组合持股数（<em>K</em> = 3–7）、权重配置方案（7 种策略及买入持有基准）、再平衡周期（月度、季度、半年度、年度）与均线/波动率回看窗口（<em>L</em> = 60, 120, 250, 500 交易日）五个因素，执行 302,400 组全析因日频回测及精细窗口扫描、消融与稳健性补验。针对 A 股长期停牌导致的「零收益伪低波」与交集丢日失真实施活跃交易日估计与停牌仓位冻结修正，并同时从截面（逐行业留一刀切法 + Holm–Bonferroni 校正、无重叠 <em>K</em> = 5 行业划分）与时间序列（16 个自然年度截面 Friedman 检验、Newey–West <em>t</em> 检验与循环块自助法）两个维度进行统计推断。实证结果表明：（1）在全样本方差中，选股差异占比达 58%–76%；锁定组合后，权重方案解释了 23.2%–42.2% 的净夏普比组内方差，而回看窗口主效应仅为 0.11%–0.57%。（2）相对买入持有基准，等权定期再平衡本身在个股池稳定产生 +1.74 至 +2.73 个百分点/年的超额收益，其与行业指数池（+0.53 个百分点/年）的量级差异与 Fernholz–Shay 理论超额增长率一致。（3）在 7 种权重方案中，全部 9 个主实验池呈现高度一致的四层排序（主池 Pool P 年度截面 Friedman <em>p</em> = 0.045，无重叠 <em>K</em> = 5 划分中位 <em>p</em> = 0.0025）：全局最小方差组合（GMV，对应工作台「最小波动」）在 9 个主池的净收益率、净夏普比、波动率与最大回撤指标上均位列第一；风险平价（ERC）与波动率倒数（IV）因换手率较低（约 33%/年）与分散度更高，具备最高的统计稳健性与跨样本普适性（Pool P 相对等权 Δ净夏普 <em>t</em><sub>JK</sub> = 4.36，<em>p</em><sub>Holm</sub> = 0.0009，胜率 96.3%；循环块自助法 <em>p</em> = 0.002；在 16 个年度中 12 年跑赢等权，剔除最佳 2 年后仍留存 +1.03 pp/年）；进一步分解表明，Pool P 上 GMV/ERC/IV 相对等权的绝对超额有 **84%–91%** 源于滚动动态调权而非静态重仓低波股（GMV 跑赢自身全期静态平均权重 +2.65 pp/年，<em>t</em><sub>JK</sub> = 2.76）。相对乖离率/波动率倾斜组合（RB）在宽池中的超额主要源于其 1/<em>σ</em> 底仓（时间序列不显著，<em>p</em> = 0.379）；历史最大夏普组合（MSR）在全部主池排名末位。（4）在含 15 位新经济龙头的 2016/2019—2026 事后当代池中，GMV 仍显著降波降回撤，但因压低高波成长牛股绝对收益落后等权（−2.02 至 −3.93 pp/年），而 **ERC、IV、MD 的净夏普比在全部 10 个基础与新经济池中实现 10/10 胜出等权**。（5）回看窗口呈现显著的策略交互与时代迁移：2011—2026 全样本一线老龙头风险权重在 <em>L</em> = 120 交易日（90–180 日高原）占优，但 **2016—2026 近十年（无论新老龙头池）均已右移至 250–500 交易日**；逆向乖离策略于短窗（40–60 交易日）占优；行业指数池 GMV 在 250–500 交易日单调改善。（6）季度与半年度为综合性价比最优的再平衡频率。最后，本文结合 A 股四轮周期特征辨析了收益来源机理与未来可迁移边界。
>
> **关键词：** 动态再平衡；投资组合优化；低波动异象；回看窗口；多因素方差分析；A股市场

---

## 一、引言

在经典现代投资组合理论框架下，均值—方差切点组合在总体参数已知时能够实现最高夏普比。然而，大量样本外实证研究表明，预期收益率一阶矩的估计误差远大于协方差二阶矩的估计误差，直接以样本均值驱动优化往往沦为「估计误差放大器」<sup>[2]</sup>，致使复杂优化模型在样本外难以稳定战胜朴素等权配置（1/<em>N</em>）<sup>[3]</sup>。为规避收益率预测偏差，后续研究转向仅依赖风险结构的配置范式，包括全局最小方差组合（GMV，对应本站工作台中的「最小波动」按钮，因标准差为方差的严格单调递增函数，二者数学解完全等价）、波动率倒数组合（IV）、最大分散度组合（MD）<sup>[5]</sup>以及等风险贡献/风险平价组合（ERC）<sup>[4]</sup>。此外，结合 A 股高波动、强均值回归的交易特征，实务界亦常在波动率倒数基础上叠加相对均线乖离率倾斜（RB），试图兼顾风险收敛与逆向波段收益。

在个人或机构构建 3 至 7 只跨行业龙头股票组合的实务场景中，两个基础性问题长期缺乏大样本、无前视偏差的系统检验：第一，在扣除交易成本并控制重叠抽样相关性之后，**究竟哪类动态权重方案能够相对「买入持有」与「等权定期再平衡」产生统计上最显著的风险调整收益改进**？第二，**均线与波动率回看窗口（60、120、250 与 500 交易日）是否存在跨策略、跨资产层级一致的最优刻度**？在少数人工精选的绩优白马股上观察到的局部优势（如 120 日最小方差或逆向乖离的高收益率），究竟源于可复现的统计规律，还是源于小样本偶然性与事后选股偏差？

针对上述问题，本文在研究设计上落实四项口径控制。其一，**回测引擎与实务工具双向对齐**：核心信号估计、指数加权移动平均（EWMA）衰减口径与双边权重约束均与本站[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「3. 自选组合」模块保持一致；本次审计发现并修复的停牌日历对齐、仓位冻结、扣费日收益计入及「同起点对比」切换亦已同步合入线上工作台（含长期停牌股篮子对拍误差 ≤ 0.0005 个百分点）。其二，**多重样本偏差控制**：通过回溯 105 只当代存活候选股的 2010 年底历史时点（Point-in-Time, PIT）总市值构建无龙头更替前视偏差的静态老股池（Pool P），并与 2026 年当代老股龙头池（Pool A）对比以度量前视偏差；同时增设 2016/2019/2021—2026 三个含新经济龙头的当代子池检验老股门槛影响，并对所有窗口固定统一起算日以消除延迟入场错配。其三，**A 股停牌失真修正**：量化了前值填充诱发的「零收益伪低波陷阱」以及传统交易日取交集（inner join）引发的丢日年化虚高偏差，引入基准日历对齐、活跃交易日窗口、复牌跳空布朗桥折算与停牌仓位冻结机制。其四，**截面与时序双重统计推断**：放弃忽略组合股票重叠的常规配对 <em>t</em> 检验与组合区组 Friedman 检验，截面采用逐行业留一刀切法（Delete-1-Industry Jackknife）与 Holm–Bonferroni 校正（辅以无重叠 <em>K</em> = 5 行业划分），时间序列补充 16 个年度截面 Friedman、Newey–West <em>t</em> 检验与循环块自助法。

---

## 二、研究设计、样本构建与计量方法

### 1. 数据来源与多标的池样本构建

本文所使用的日频全收益价格序列（等比后复权，假设分红即时再投资）、2010 年底历史总市值及申万一级动态流通市值加权全收益指数均来自本站量化数据库（v5 版本，行业指数含 365 天新股缓冲期）。全样本覆盖 2008 年 1 月 2 日至 2026 年 12 月 9 日，其中 2008—2010 年专门作为最长 500 交易日回看窗口的预热期，**所有主实验池的样本外绩效评估统一定格于 2011 年 1 月 4 日至 2026 年 12 月 9 日（共 3,869 个交易日，折合 15.35 个交易年）**。此外，另设超长周期行业指数池 C_long，自 2005 年 1 月 5 日预热、2007 年 6 月 1 日起算（共 4,747 个交易日，18.84 年），以纳入 2007—2008 年极端牛熊周期。

在申万一级 31 个行业中，仅「电子」行业当前前十大市值成分股缺少 2009 年前上市且无长期数据缺口的老股，因此个股池覆盖 30 个申万一级行业（Top-2 与成熟同行池中满足上市时长与预热期交易日 ≥ 500 日条件的行业为 27 个），行业指数池覆盖全部 31 个行业。公用事业行业因长江电力在 2008—2009 年重大资产重组停牌约一年、预热期有效交易日不足，分别由国投电力（Pool A）与华能国际（Pool P）代表。各标的池的构建规则与 2011—2026 年同步连续交易日横截面统计特征汇总于表1。

<p class="tbl-title">表1　各标的池构建规则与横截面描述性统计</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>标的池代码</th>
        <th class="wrap">构建规则与样本定位</th>
        <th>标的数</th>
        <th>样本外起止</th>
        <th>与 Pool A 重合</th>
        <th>均值年化波动</th>
        <th>均两两相关系数</th>
        <th>平均停牌率</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Pool A</td>
        <td class="wrap">2026 年各申万一级市值第 1 名（当代龙头）</td>
        <td>30</td>
        <td>2011-01—2026-12</td>
        <td>30</td>
        <td>35.8%</td>
        <td>0.316</td>
        <td>2.20%</td>
      </tr>
      <tr>
        <td>Pool P</td>
        <td class="wrap">2010-12-31 历史时点（PIT）市值第 1 名（主检验池）</td>
        <td>30</td>
        <td>2011-01—2026-12</td>
        <td>19</td>
        <td>36.0%</td>
        <td>0.318</td>
        <td>2.20%</td>
      </tr>
      <tr>
        <td>P_clean</td>
        <td class="wrap">Pool P 剔除盐湖股份（000792）与分众传媒（002027）</td>
        <td>28</td>
        <td>2011-01—2026-12</td>
        <td>18</td>
        <td>35.5%</td>
        <td>0.323</td>
        <td>1.92%</td>
      </tr>
      <tr>
        <td>Pool B</td>
        <td class="wrap">2026 年各申万一级市值第 2 名（零重合对照）</td>
        <td>27</td>
        <td>2011-01—2026-12</td>
        <td>0</td>
        <td>37.4%</td>
        <td>0.314</td>
        <td>2.32%</td>
      </tr>
      <tr>
        <td>Pool M</td>
        <td class="wrap">2026 年成熟同行第 3—4 名（高波动对照）</td>
        <td>27</td>
        <td>2011-01—2026-12</td>
        <td>0</td>
        <td>40.2%</td>
        <td>0.312</td>
        <td>1.73%</td>
      </tr>
      <tr>
        <td>Pool C</td>
        <td class="wrap">申万一级动态流通市值加权全收益指数</td>
        <td>31</td>
        <td>2011-01—2026-12</td>
        <td>—</td>
        <td>28.4%</td>
        <td>0.637</td>
        <td>0.00%</td>
      </tr>
      <tr>
        <td>C_long</td>
        <td class="wrap">申万一级动态流通市值加权全收益指数（超长周期）</td>
        <td>31</td>
        <td>2007-06—2026-12</td>
        <td>—</td>
        <td>31.8%</td>
        <td>0.691</td>
        <td>0.00%</td>
      </tr>
      <tr class="mid-rule">
        <td>全A基准</td>
        <td class="wrap">全市场流通市值加权全收益指数（2011 / 2007 起）</td>
        <td>全市场</td>
        <td>2011-01 / 2007-06</td>
        <td>—</td>
        <td>20.5% / 24.4%</td>
        <td>—</td>
        <td>0.00%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>均值年化波动率按各标的活跃交易日收益率标准差乘以 √252 计算，跨日复牌跳空按 √<em>g</em> 折算；均两两相关系数仅基于双边同步连续正常交易日估算。另在 Pool A 上增设两个完整全析因权重边界对照池：A_tight（单股权重 [5%, 35%]）与 A_no_floor（单股权重 [0%, 50%]）。全A基准在 2011—2026 年化收益率为 5.13%、最大回撤 −48.78%、夏普比 0.153；2007—2026 年化收益率为 3.32%、最大回撤 −71.80%、夏普比 0.054。</p>

表1 呈现出一项重要的横截面结构差异：四个个股池（Pool A、P、B、M）的平均两两相关系数高度稳定在 0.312—0.318 之间，而平均年化波动率随市值位次递减单调攀升（由 Pool A 的 35.8% 升至 Pool M 的 40.2%）。相比之下，行业指数池（Pool C）经行业内市值加权分散后，平均波动率降至 28.4%，但行业间平均两两相关系数跃升至 0.637（C_long 为 0.691），约为个股池的 2 倍。这一特征将在后文直接解释两类资产在再平衡红利量级与最优回看窗口上的显著分化。

### 2. 五因子全析因实验设计与参数口径

本文采用配对随机区组五因子全析因实验设计（表2）。在每个标的池内，对每种持股个数 <em>K</em> ∈ {3, 4, 5, 6, 7} 从 <em>U</em> 个申万一级行业代表股中**均匀无放回随机抽取** 60 个跨行业不重复组合（每行业至多入选 1 只，固定随机种子），形成不变的 300 个测试篮子。同池内全部 7 种权重方案、4 种再平衡周期与 4 档回看窗口（共 112 组策略参数）均在完全相同的 300 个篮子上运行，从而以配对差值消除抽样基线噪声。单个标的池包含 300 × 112 = 33,600 次日频样本外回测，9 个全析因池合计 **302,400 次**（另含 2,700 条零换手买入持有基准轨迹）。在此基础上，进一步执行两类补充实验：在 Pool A、Pool P 与 Pool C 上开展季度再平衡、9 档精细回看窗口（20, 40, 60, 90, 120, 180, 250, 360, 500 交易日）扫描（48,600 次）；在 Pool A 与 Pool P 上开展 RB 策略消融、权重边界、波动率估计方法及交易费率敏感性检验（50,400 次）。

<p class="tbl-title">表2　五因子全析因实验设计明细</p>
<div class="acad-tbl-wrap">
  <table class="three-line narrow">
    <thead>
      <tr>
        <th>实验因子</th>
        <th class="tc">水平数</th>
        <th class="wrap">具体取值与执行口径</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>因素一：标的池（Universe）</td>
        <td class="tc">7 + 2</td>
        <td class="wrap">7 个基础宇宙（Pool A、P、P_clean、B、M、C、C_long）及 2 个 Pool A 权重约束对照池（A_tight、A_no_floor）。</td>
      </tr>
      <tr>
        <td>因素二：组合个数（<em>K</em>）</td>
        <td class="tc">5</td>
        <td class="wrap"><em>K</em> ∈ {3, 4, 5, 6, 7}，每一水平从 <em>U</em> 个申万一级行业中均匀无放回随机抽取 60 个跨行业不重复组合（每行业至多 1 只），单池合计 300 组。</td>
      </tr>
      <tr>
        <td>因素三：权重方案（Strategy）</td>
        <td class="tc">7 (+1)</td>
        <td class="wrap">GMV（工作台称「最小波动」）、ERC、IV、MD、RB、EW、MSR 七种定期调仓方案，另设等权买入持有（BH，零换手）作为被动基准。</td>
      </tr>
      <tr>
        <td>因素四：再平衡周期（Freq）</td>
        <td class="tc">4</td>
        <td class="wrap">月度、季度、半年度、年度，于跨周期首个交易日收盘按样本外目标权重调仓。</td>
      </tr>
      <tr>
        <td>因素五：回看窗口（<em>L</em>）</td>
        <td class="tc">4</td>
        <td class="wrap"><em>L</em> ∈ {60, 120, 250, 500} 交易日（约 3 个月、半年、1 年、2 年）；EWMA 半衰期设定为 <em>h</em> = max(15, <em>L</em> / 3)。</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>基准单边交易费率设定为 15 bps（双边往返 0.30%，按实际单边换手率 <em>TO<sub>t</sub></em> = 0.5 · Σ<sub><em>i</em></sub> |<em>w<sub>i,t</sub></em><sup>+</sup> − <em>w<sub>i,t</sub></em><sup>−</sup>| 扣除净值），涵盖佣金、印花税与大盘股常规冲击成本；无风险利率取 <em>r<sub>f</sub></em> = 2.0%/年；主实验双边权重约束为 <em>w<sub>i</sub></em> ∈ [0.05, 0.50]。</p>

### 3. 权重优化模型设定

设在任意调仓日 <em>t</em>，组合包含 <em>K</em> 只跨行业标的，仅利用截至 <em>t</em> 日的历史回看窗口 <em>L</em> 内的样本信息，通过 EWMA 衰减因子 <em>λ</em> = 0.5<sup>1/<em>h</em></sup>（其中 <em>h</em> = max(15, <em>L</em>/3)）估计年化收益率均值向量 <strong><em>μ</em></strong><sub><em>t</em></sub> 与年化协方差矩阵 <strong><em>Σ</em></strong><sub><em>t</em></sub>，令单资产年化波动率 <em>σ<sub>i,t</sub></em> = (<em>Σ<sub>ii,t</sub></em>)<sup>1/2</sup>，并定义双边盒式单纯形可行域 <em>Ω</em> = {<strong><em>w</em></strong> ∈ ℝ<sup><em>K</em></sup> : <strong>1</strong><sup>T</sup><strong><em>w</em></strong> = 1, <em>w</em><sub>min</sub> ≤ <em>w<sub>i</sub></em> ≤ <em>w</em><sub>max</sub>}。七种权重方案的数学表达式如下：

<div class="acad-eq"><span class="eq-body"><strong>等权定期再平衡（EW）：</strong>&nbsp;&nbsp;<em>w<sub>i,t</sub></em> = 1 / <em>K</em></span><span class="eq-num">(1)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>波动率倒数（IV）：</strong>&nbsp;&nbsp;<em>w<sub>i,t</sub></em> = Π<sub><em>Ω</em></sub><sup>wf</sup>( <em>σ<sub>i,t</sub></em><sup>−1</sup> / Σ<sub><em>j</em>=1</sub><sup><em>K</em></sup> <em>σ<sub>j,t</sub></em><sup>−1</sup> )</span><span class="eq-num">(2)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>全局最小方差（GMV，即「最小波动」）：</strong>&nbsp;&nbsp;<strong><em>w</em></strong><sub><em>t</em></sub> = arg min<sub><strong><em>w</em></strong>∈<em>Ω</em></sub> &nbsp;<strong><em>w</em></strong><sup>T</sup> <strong><em>Σ</em></strong><sub><em>t</em></sub> <strong><em>w</em></strong></span><span class="eq-num">(3)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>风险平价（ERC）<sup>[4]</sup>：</strong>&nbsp;&nbsp;求 <strong><em>w</em></strong><sub><em>t</em></sub> ∈ <em>Ω</em>，最小化 &nbsp;Σ<sub><em>i</em>=1</sub><sup><em>K</em></sup> Σ<sub><em>j</em>=1</sub><sup><em>K</em></sup> [ <em>w<sub>i</sub></em>(<strong><em>Σ</em></strong><sub><em>t</em></sub><strong><em>w</em></strong>)<sub><em>i</em></sub> − <em>w<sub>j</sub></em>(<strong><em>Σ</em></strong><sub><em>t</em></sub><strong><em>w</em></strong>)<sub><em>j</em></sub> ]<sup>2</sup></span><span class="eq-num">(4)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>最大分散度（MD）<sup>[5]</sup>：</strong>&nbsp;&nbsp;<strong><em>w</em></strong><sub><em>t</em></sub> = arg max<sub><strong><em>w</em></strong>∈<em>Ω</em></sub> &nbsp;(<strong><em>w</em></strong><sup>T</sup> <strong><em>σ</em></strong><sub><em>t</em></sub>) / (<strong><em>w</em></strong><sup>T</sup> <strong><em>Σ</em></strong><sub><em>t</em></sub> <strong><em>w</em></strong>)<sup>1/2</sup></span><span class="eq-num">(5)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>相对乖离率/波动率倾斜（RB）：</strong>&nbsp;&nbsp;<em>R<sub>i,t</sub></em> = <em>P<sub>i,t</sub></em> / MA<sub><em>i,t</em></sub>(<em>L</em>)，&nbsp;Δ<em>B<sub>i,t</sub></em> = <em>R<sub>i,t</sub></em> / <em>R̄<sub>t</sub></em> − 1，&nbsp;<em>w̃<sub>i,t</sub></em> = <em>σ<sub>i,t</sub></em><sup>−1</sup> · exp[ −<em>γ</em> · clip(Δ<em>B<sub>i,t</sub></em> / <em>σ<sub>i,t</sub></em>, −2.5, 2.5) ]</span><span class="eq-num">(6)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>切点最大夏普（MSR）：</strong>&nbsp;&nbsp;<strong><em>w</em></strong><sub><em>t</em></sub> = arg max<sub><strong><em>w</em></strong>∈<em>Ω</em></sub> &nbsp;(<strong><em>w</em></strong><sup>T</sup> <strong><em>μ</em></strong><sub><em>t</em></sub> − <em>r<sub>f</sub></em>) / (<strong><em>w</em></strong><sup>T</sup> <strong><em>Σ</em></strong><sub><em>t</em></sub> <strong><em>w</em></strong>)<sup>1/2</sup></span><span class="eq-num">(7)</span></div>

其中，式 (2) 与式 (6) 的原始权重通过精确拉格朗日二分截断算子 Π<sub><em>Ω</em></sub><sup>wf</sup> 映射至可行域 <em>Ω</em>；式 (6) 中 <em>R̄<sub>t</sub></em> = <em>K</em><sup>−1</sup>Σ<sub><em>j</em>=1</sub><sup><em>K</em></sup> <em>R<sub>j,t</sub></em>（故 Δ<em>B<sub>i,t</sub></em> 为相对均线比值的比值偏离，与工作台前端代码 <code>R_i / mean(R) - 1</code> 完全一致），默认采用逆向方向（负号）与基准倾斜强度 <em>γ</em> = 1.0，MA<sub><em>i,t</em></sub>(<em>L</em>) 为标的 <em>i</em> 最近 <em>L</em> 个活跃交易日的收盘价算术均值；无风险利率基准取 <em>r<sub>f</sub></em> = 2.0%/年，双边基准费率为单边 15 bps（往返 0.30%）。在数值求解上，式 (3) GMV 与式 (7) MSR 采用盒式单纯形投影梯度迭代求解；大规模离线全析因中，式 (4) ERC 先以循环坐标下降求解无约束解再单次投影至 <em>Ω</em>，式 (5) MD 先对相关系数矩阵求无约束最小方差解、按 1/<em>σ<sub>i,t</sub></em> 缩放后再经水注法截断至 <em>Ω</em>。专项精度核查（季度再平衡，<em>L</em> = 120）确认，上述快速求解与严格盒式约束投影梯度精化解的差异极小：在 [5%, 50%] 主约束下，Pool P 上 ERC 平均单边权重差仅 0.02%（净年化 9.91% vs 9.91%，Δ夏普 +0.0001），MD 平均单边差 0.59%（9.67% vs 9.70%，Δ夏普 +0.0005）；即便收紧至 [5%, 35%]，ERC 与 MD 的净年化差亦仅为 +0.02 与 +0.12 个百分点，不改变任何策略排序（线上工作台现已进一步开启热启动投影梯度精化）。绩效评估采用扣费后的几何年化复合收益率（<em>CAGR</em>）、日收益年化波动率（<em>Vol</em>，已将调仓费率跳变计入净日收益）、最大回撤（<em>MaxDD</em>）及几何口径年化夏普比 <em>SR</em> = (<em>CAGR</em> − <em>r<sub>f</sub></em>) / <em>Vol</em>。

### 4. 停牌前值填充偏差识别与修正

2018 年底沪深交易所修订停复牌指引之前，A 股上市公司因重大资产重组长期停牌的现象较为普遍。统计样本外期间（2011—2026）连续停牌时长可见，盐湖股份（000792.SZ）曾于 2021 年 8 月 10 日复牌前连续停牌 311 个交易日，复牌首日单日涨幅达 +306.1%；此外，东阳光（253 日）、豫园股份（216 日）、首旅酒店（193 日）、上海家化（167 日）、格力电器（135 日）、万科 A（130 日）、新希望（129 日）、万华化学（119 日）与中国船舶（114 日）均存在超过百日的单次停牌记录。

若沿用常规做法对停牌日收盘价直接前值填充（forward-fill）并视停牌期日收益率为零，将同时引发两类严重偏误：一是低波优化器会把长期停牌股误判为波动率趋近于零的「无风险资产」，赋予其上限权重（50%）；二是回测引擎假设能在停牌日以静默价格成交，提前买入现实中不可交易的股票并捕获复牌跳空收益。在初始数据诊断中，Pool P 的 GMV 实现年化波动率竟达 27.59%，反常地高于 EW 的 25.68%（+1.91 个百分点），直接暴露了上述偏误。

据此，本文在信号估计与交易撮合两个环节引入四项修正：（1）**活跃交易日回溯**——计算 MA<sub><em>i,t</em></sub>(<em>L</em>)、均值与波动率时跳过停牌日，向前回溯取满最近 <em>L</em> 个实际交易日，并施加 8% 年化波动率下限；（2）**复牌跳空布朗桥折算**——对跨 <em>g</em> &gt; 1 个交易日的复牌首日对数收益 ln(1 + <em>r<sub>i,k</sub></em>)，均值项按 ln(1 + <em>r<sub>i,k</sub></em>) / <em>g</em>、方差项按 ln(1 + <em>r<sub>i,k</sub></em>) / √<em>g</em> 折算，以兼顾跳空风险刻画与数值稳定性；（3）**双边同步相关性估计**——任意两只标的的相关系数仅使用双方同时连续正常交易（<em>g<sub>i,k</sub></em> = <em>g<sub>j,k</sub></em> = 1）的观测日计算，同步样本不足 30 日时向 0.30 线性收缩，存在缺口时对非对角元施加 2% 轻度收缩以维持矩阵半正定性；（4）**调仓日停牌仓位冻结**——若标的在调仓日停牌，保持其持仓市值不变且不计换手，仅对剩余可交易仓位按目标权重比例进行再平衡。

<p class="tbl-title">表3　停牌前值填充偏误修正前后绩效对比（Pool P，2011—2026）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>权重方案</th>
        <th>修正前净年化</th>
        <th>修正后净年化</th>
        <th>差值 (pp)</th>
        <th>修正前波动率</th>
        <th>修正后波动率</th>
        <th>修正前夏普比</th>
        <th>修正后夏普比</th>
        <th>Δ年化 <em>t</em> 值演变</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>GMV</td>
        <td>11.50%</td>
        <td>10.58%</td>
        <td>−0.92</td>
        <td>27.59%</td>
        <td>23.84%</td>
        <td>0.367</td>
        <td>0.372</td>
        <td>3.04 → 3.15</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>10.15%</td>
        <td>9.46%</td>
        <td>−0.69</td>
        <td>27.53%</td>
        <td>24.33%</td>
        <td>0.312</td>
        <td>0.316</td>
        <td>2.65 → 4.19</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>9.99%</td>
        <td>9.29%</td>
        <td>−0.70</td>
        <td>27.42%</td>
        <td>24.21%</td>
        <td>0.307</td>
        <td>0.310</td>
        <td>2.44 → 3.56</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>9.91%</td>
        <td>9.21%</td>
        <td>−0.70</td>
        <td>27.89%</td>
        <td>24.63%</td>
        <td>0.297</td>
        <td>0.299</td>
        <td>2.12 → 1.54</td>
      </tr>
      <tr class="mid-rule">
        <td>EW（基准）</td>
        <td>8.43%</td>
        <td>8.35%</td>
        <td>−0.08</td>
        <td>25.68%</td>
        <td>25.42%</td>
        <td>0.257</td>
        <td>0.256</td>
        <td>—</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>修正后，全部 9 个标的池的 GMV 实现年化波动率均严格低于 EW（降幅介于 1.12 至 1.67 个百分点），全部通过合理性检验。Δ年化 <em>t</em> 值为相对 EW 的逐行业留一刀切法统计量（<em>df</em> = 29）。下文中全部实证结果均基于修正后口径。</p>

表3 揭示了两点方法论事实：一方面，忽略停牌不可交易性会使 Pool P 中 GMV 的年化收益率虚增 0.92 个百分点、实现波动率虚高 3.75 个百分点；另一方面，剔除该虚假红利后，GMV、ERC 与 IV 的净夏普比反而小幅上升，且 ERC 相对等权的刀切法 <em>t</em> 值由 2.65 升至 4.19。这说明风险权重在 A 股的超额收益并非由停牌数据缺陷驱动，相反，停牌噪声扩大了横截面离差并掩盖了其真实的降波稳健性。

此外，另一类常见工程做法是对组合内所有股票的交易日取严格交集（inner join，工作台旧版曾采用该口径）。在 Pool P（季度再平衡，<em>L</em> = 120）上的对拍测试显示，取交集会因「任一成分股停牌即整日剔除」导致每组 3—7 只股票平均丢失 **404 个交易日**（最多 **971 日**），将跨停牌期累计涨跌压缩为单日收益并缩短年化分母 <em>N</em>/252，致使 GMV 净年化收益率虚高 +1.69 个百分点（13.19% vs 11.50%）、年化波动率虚高 +2.77 个百分点（26.72% vs 23.95%），EW 亦虚高 +1.17 个百分点（9.55% vs 8.38%）。目前线上工作台已同步切换为本文的基准日历与停牌冻结口径。同时，针对成对同步日相关性估计可能偶发非半正定（PSD）的问题，本文遍历核查了 Pool P、A、B、M、C 共 **384,000 个** <em>K</em> × <em>K</em> 子协方差矩阵（<em>L</em> ∈ {60, 120, 250, 500}）：指数池 Pool C 负特征值占比为 **0.000%**（0/76,800），4 个个股池仅 **0.012%—0.063%**（9—48 个，全部集中于 2015—2016 年停牌潮的 <em>L</em> = 60 短窗，最小特征值 −0.1136），对实验均值无实质扰动；线上工作台已额外加入最小特征值 10<sup>−6</sup> 截断保护。

### 5. 统计推断框架：行业留一刀切法与多重检验校正

由于同一标的池内的 300 个随机组合系从 <em>U</em> 个（27—31 个）申万一级行业代表股中抽样生成，不同组合之间共享大量重叠成分股，观测值不满足独立同分布假设。若直接套用常规配对 <em>t</em> 检验，标准误将被严重低估——例如在 Pool P 上，ERC 相对 EW 的 Δ净夏普常规配对 <em>t</em> 值高达 28.59（GMV 为 23.09），导致微小的样本噪声亦呈现高度显著。

为控制成分股重叠引发的截面聚类相关性，本文采用<strong>逐行业留一刀切法（Delete-1-Industry Jackknife）</strong>估计策略差值均值 θ̂ 的标准误：依次剔除第 <em>u</em> 个行业（<em>u</em> = 1, …, <em>U</em>）以及所有包含该行业的组合，基于剩余组合重新计算配对差值均值 θ̂<sub>(−<em>u</em>)</sub>，其刀切法标准误与检验统计量定义为：

<div class="acad-eq"><span class="eq-body"><em>SE</em><sub>JK</sub>(θ̂) = [ (<em>U</em> − 1) / <em>U</em> · Σ<sub><em>u</em>=1</sub><sup><em>U</em></sup> (θ̂<sub>(−<em>u</em>)</sub> − θ̄<sub>(·)</sub>)<sup>2</sup> ]<sup>1/2</sup>，&nbsp;&nbsp;<em>t</em><sub>JK</sub> = θ̂ / <em>SE</em><sub>JK</sub>(θ̂) ~ <em>t</em>(<em>U</em> − 1)</span><span class="eq-num">(8)</span></div>

其中 θ̄<sub>(·)</sub> = <em>U</em><sup>−1</sup> Σ<sub><em>u</em>=1</sub><sup><em>U</em></sup> θ̂<sub>(−<em>u</em>)</sub>，检验自由度严格收紧至 <em>df</em> = <em>U</em> − 1（Pool A 与 Pool P 仅为 29）。在此基础上，针对 6 种动态策略与 EW 的多重比较施加 Holm–Bonferroni 逐步校正（记为 <em>p</em><sub>Holm</sub>），以控制族系第一类错误率（FWER）。需要强调的是，若直接以存在股票重叠的 300 个组合作为区组执行常规 Friedman 检验，其 <em>χ</em><sup>2</sup> 同样会因违背独立假定而严重膨胀，因此本文**不采信**重叠组合的 Friedman <em>p</em> 值，仅保留平均秩作描述性排序；而在整体秩检验与时间序列维度（第六节表11b），改用三项更严谨的补充检验：（1）以 **16 个自然年度（2011—2026）**为区组的年度截面 Friedman 检验；（2）100 次随机将 <em>U</em> 个行业划分为**互不重叠的 <em>K</em> = 5 独立组合**（每轮 6 组，零成分股共享）后的 Friedman 中位 <em>p</em> 值；以及（3）基于 300 组等权合成日净收益序列的**循环块自助法**（Circular Block Bootstrap，块长 <em>b</em> = 63 与 126 交易日，2,000 次重抽样）与年度超额收益 Newey–West 校正 <em>t</em> 检验（滞后 2 期），以控制所有行业共享同一条 15.35 年宏观路径引发的时间序列相关性。

---

## 三、多因素方差分解与绩效归因

在比较具体调仓策略之前，有必要借助两级多因素方差分析（ANOVA）识别各设计维度在组合绩效变异中的相对重要性。第一级将单池 33,600 组观测值的总平方和（TSS）分解为组合持股数 <em>K</em>、嵌套于 <em>K</em> 内的选股差异（portfolio within <em>K</em>）以及锁定具体组合后的调仓设计总变异；第二级进一步将组内调仓设计变异拆分为权重方案、再平衡周期、回看窗口三项主效应、四项二阶交互项及高阶残差。结果汇总于表4 与图1。

<p class="tbl-title">表4　两级多因素方差分解结果（%）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>标的池与绩效指标</th>
        <th>选股差异</th>
        <th>持股数 <em>K</em></th>
        <th>调仓总计</th>
        <th>权重方案</th>
        <th>再平衡周期</th>
        <th>回看窗口</th>
        <th>二阶交互</th>
        <th>高阶残差</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="9">Panel A：总方差分解占比（第 2—4 列合计 100%）与组内调仓方差占比（第 5—9 列合计 100%）</td></tr>
      <tr>
        <td>Pool P · 净年化收益率</td>
        <td>61.52</td>
        <td>1.29</td>
        <td>37.19</td>
        <td>27.70</td>
        <td>1.87</td>
        <td>0.19</td>
        <td>6.04</td>
        <td>64.20</td>
      </tr>
      <tr>
        <td>Pool P · 净夏普比</td>
        <td>62.07</td>
        <td>2.96</td>
        <td>34.97</td>
        <td>42.23</td>
        <td>1.86</td>
        <td>0.19</td>
        <td>5.02</td>
        <td>50.69</td>
      </tr>
      <tr>
        <td>Pool P · 年化波动率</td>
        <td>54.05</td>
        <td>14.51</td>
        <td>31.44</td>
        <td>57.75</td>
        <td>0.77</td>
        <td>0.00</td>
        <td>6.74</td>
        <td>34.73</td>
      </tr>
      <tr>
        <td>Pool P · 最大回撤</td>
        <td>67.53</td>
        <td>7.16</td>
        <td>25.31</td>
        <td>43.58</td>
        <td>1.20</td>
        <td>0.29</td>
        <td>3.96</td>
        <td>50.96</td>
      </tr>
      <tr class="mid-rule">
        <td>Pool A · 净夏普比</td>
        <td>60.83</td>
        <td>9.62</td>
        <td>29.55</td>
        <td>34.96</td>
        <td>2.76</td>
        <td>0.11</td>
        <td>5.10</td>
        <td>57.07</td>
      </tr>
      <tr>
        <td>Pool A · 年化波动率</td>
        <td>50.21</td>
        <td>15.70</td>
        <td>34.09</td>
        <td>80.76</td>
        <td>3.58</td>
        <td>0.03</td>
        <td>5.06</td>
        <td>10.56</td>
      </tr>
      <tr>
        <td>P_clean · 净夏普比</td>
        <td>59.61</td>
        <td>6.06</td>
        <td>34.33</td>
        <td>40.85</td>
        <td>2.34</td>
        <td>0.13</td>
        <td>5.70</td>
        <td>50.97</td>
      </tr>
      <tr>
        <td>Pool C · 净夏普比</td>
        <td>68.57</td>
        <td>3.56</td>
        <td>27.87</td>
        <td>23.24</td>
        <td>0.76</td>
        <td>0.57</td>
        <td>13.07</td>
        <td>62.37</td>
      </tr>
      <tr>
        <td>C_long · 净夏普比</td>
        <td>76.34</td>
        <td>0.25</td>
        <td>23.41</td>
        <td>23.57</td>
        <td>0.37</td>
        <td>0.51</td>
        <td>10.50</td>
        <td>65.05</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>单池样本量 <em>N</em> = 33,600。二阶交互项为「策略 × 周期」「策略 × 回看」「周期 × 回看」与「<em>K</em> × 策略」四项方差贡献之和；高阶残差包含组合固定效应与策略参数的交互项（即同一策略在不同股票篮子上的异质性表现）。</p>

![两级多因素方差分解与相对买入持有的净超额收益归因](/photos/经济/a-share-rebalancing-multifactor-study/fig1_anova_attribution.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图1 两级多因素方差分解与相对买入持有（BH）的净超额收益归因（Pool P，2011—2026）</p>

方差分解明确了跨行业组合构建的因子层级。首先，**资产选择仍是决定组合绩效差异的首要因素**，其解释了全样本 59.6%—76.3% 的净夏普比总方差以及 67.5%（Pool P）至 78.9%（Pool C）的最大回撤总方差。其次，**在标的篮子给定的条件下，权重配置方案构成最具支配力的调仓设计变量**，单独解释了 23.2%—42.2% 的净夏普比组内方差与 57.8%—80.8% 的年化波动率组内方差（在无下限对照池 A_no_floor 上高达 83.27%）。再次，**再平衡周期的边际解释力居次（0.37%—2.76%）**，而**回看窗口的主效应极为微弱（0.11%—0.57%）**，且普遍低于「策略 × 回看」二阶交互项（Pool P 中交互项为 0.74%，Pool C 中为 2.30%）。这一统计特征预示着不同权重方案对回看窗口的响应方向存在结构性分歧，单纯考察跨策略边际均值会掩盖真实机制。

---

## 四、权重配置方案的实证比较

### 1. 基准检验：无前视偏差池（Pool P）与当代龙头池（Pool A）

为排除「站在 2026 年反向遴选历史胜出者」引入的样本选择偏误，本文以 2010 年底历史时点池 Pool P 作为基准检验样本，并在表5 Panel B 并列报告当代龙头池 Pool A 的边际绩效（跨 4 种再平衡周期、4 档回看窗口与 300 个配对组合平均）。图2 进一步给出 Pool P 的扣费风险—收益前沿与行业刀切法 95% 置信区间森林图。

<p class="tbl-title">表5　七种权重配置方案边际绩效与统计显著性检验（2011—2026）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>策略</th>
        <th>毛年化</th>
        <th>净年化</th>
        <th>波动率</th>
        <th>最大回撤</th>
        <th>净夏普</th>
        <th>年换手</th>
        <th>均秩</th>
        <th>Δ年化 vs EW (<em>t</em><sub>JK</sub>)</th>
        <th>Δ夏普 vs EW (<em>t</em><sub>JK</sub> / 胜率)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="10">Panel A：Pool P — 2010 年底 PIT 静态老股龙头池（<em>U</em> = 30, <em>df</em> = 29；无重叠 <em>K</em> = 5 秩检验中位 <em>p</em> = 0.0025；年度 Friedman <em>p</em> = 0.045）</td></tr>
      <tr>
        <td>GMV</td>
        <td>10.78%</td>
        <td>10.58%</td>
        <td>23.84%</td>
        <td>−45.7%</td>
        <td>0.372</td>
        <td>60.5%</td>
        <td>1.82</td>
        <td>+2.23 pp (3.15*)</td>
        <td>+0.116 (3.54** / 91.7%)</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>9.57%</td>
        <td>9.46%</td>
        <td>24.33%</td>
        <td>−47.4%</td>
        <td>0.316</td>
        <td>33.2%</td>
        <td>3.06</td>
        <td>+1.11 pp (4.19**)</td>
        <td>+0.060 (4.36** / 96.3%)</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>9.40%</td>
        <td>9.29%</td>
        <td>24.21%</td>
        <td>−47.4%</td>
        <td>0.310</td>
        <td>33.5%</td>
        <td>3.51</td>
        <td>+0.94 pp (3.56**)</td>
        <td>+0.053 (4.21** / 98.3%)</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>9.66%</td>
        <td>9.50%</td>
        <td>25.07%</td>
        <td>−48.0%</td>
        <td>0.310</td>
        <td>50.4%</td>
        <td>3.68</td>
        <td>+1.14 pp (2.96*)</td>
        <td>+0.054 (2.78* / 81.0%)</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>9.43%</td>
        <td>9.21%</td>
        <td>24.63%</td>
        <td>−47.8%</td>
        <td>0.299</td>
        <td>68.3%</td>
        <td>3.95</td>
        <td>+0.86 pp (1.54)</td>
        <td>+0.043 (1.92 / 77.7%)</td>
      </tr>
      <tr>
        <td>EW</td>
        <td>8.42%</td>
        <td>8.35%</td>
        <td>25.42%</td>
        <td>−49.1%</td>
        <td>0.256</td>
        <td>19.5%</td>
        <td>5.66</td>
        <td>0.00（基准）</td>
        <td>0.000（基准）</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>7.18%</td>
        <td>6.79%</td>
        <td>29.08%</td>
        <td>−55.4%</td>
        <td>0.170</td>
        <td>119.8%</td>
        <td>6.32</td>
        <td>−1.56 pp (−1.52)</td>
        <td>−0.086 (−2.28 / 20.7%)</td>
      </tr>
      <tr class="mid-rule">
        <td>BH</td>
        <td>6.62%</td>
        <td>6.62%</td>
        <td>25.59%</td>
        <td>−51.8%</td>
        <td>0.186</td>
        <td>0.0%</td>
        <td>—</td>
        <td>−1.74 pp (−2.80)</td>
        <td>−0.070 (−2.78)</td>
      </tr>
      <tr class="panel-row"><td colspan="10">Panel B：Pool A — 2026 年当代老股龙头池（<em>U</em> = 30, <em>df</em> = 29；无重叠 <em>K</em> = 5 秩检验中位 <em>p</em> = 0.032；年度 Friedman <em>p</em> = 0.775）</td></tr>
      <tr>
        <td>GMV</td>
        <td>12.32%</td>
        <td>12.12%</td>
        <td>22.77%</td>
        <td>−47.4%</td>
        <td>0.455</td>
        <td>59.9%</td>
        <td>2.58</td>
        <td>+0.84 pp (1.07)</td>
        <td>+0.067 (1.93 / 76.7%)</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>11.92%</td>
        <td>11.81%</td>
        <td>23.19%</td>
        <td>−48.8%</td>
        <td>0.431</td>
        <td>32.8%</td>
        <td>3.01</td>
        <td>+0.52 pp (1.45)</td>
        <td>+0.042 (2.68 / 88.3%)</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>11.86%</td>
        <td>11.75%</td>
        <td>23.24%</td>
        <td>−48.9%</td>
        <td>0.427</td>
        <td>33.0%</td>
        <td>3.29</td>
        <td>+0.46 pp (1.36)</td>
        <td>+0.038 (2.69 / 89.0%)</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>11.92%</td>
        <td>11.76%</td>
        <td>23.41%</td>
        <td>−49.2%</td>
        <td>0.425</td>
        <td>50.0%</td>
        <td>3.52</td>
        <td>+0.47 pp (1.10)</td>
        <td>+0.037 (1.84 / 75.3%)</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>11.77%</td>
        <td>11.54%</td>
        <td>23.62%</td>
        <td>−48.5%</td>
        <td>0.409</td>
        <td>68.4%</td>
        <td>4.23</td>
        <td>+0.26 pp (0.39)</td>
        <td>+0.021 (0.79 / 64.7%)</td>
      </tr>
      <tr>
        <td>EW</td>
        <td>11.35%</td>
        <td>11.29%</td>
        <td>24.25%</td>
        <td>−50.1%</td>
        <td>0.388</td>
        <td>19.4%</td>
        <td>5.07</td>
        <td>0.00（基准）</td>
        <td>0.000（基准）</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>10.31%</td>
        <td>9.91%</td>
        <td>27.67%</td>
        <td>−55.5%</td>
        <td>0.290</td>
        <td>120.9%</td>
        <td>6.31</td>
        <td>−1.38 pp (−1.51)</td>
        <td>−0.098 (−3.17* / 13.0%)</td>
      </tr>
      <tr class="mid-rule">
        <td>BH</td>
        <td>9.16%</td>
        <td>9.16%</td>
        <td>25.18%</td>
        <td>−51.9%</td>
        <td>0.290</td>
        <td>0.0%</td>
        <td>—</td>
        <td>−2.13 pp (−4.45)</td>
        <td>−0.098 (−5.03)</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>均秩为 300 个配对组合按净夏普比排序的平均名次（1 为最优，7 为最差）；胜率为该策略在 300 个配对组合中净夏普比高于 EW 的比例。*、** 分别表示经 Holm–Bonferroni 多重比较校正后 <em>p</em><sub>Holm</sub> &lt; 0.05 与 <em>p</em><sub>Holm</sub> &lt; 0.01（Pool A 中 ERC 与 IV 的未校正双尾 <em>p</em> 分别为 0.012 与 0.012，<em>p</em><sub>Holm</sub> 均为 0.058；在紧上限池 A_tight [5%, 35%] 中两者 <em>p</em><sub>Holm</sub> 均为 0.049）。BH 行括号内 <em>t</em> 值反映 EW 相对 BH 的配对显著性。</p>

![Pool P 风险-收益空间与行业刀切法置信区间森林图](/photos/经济/a-share-rebalancing-multifactor-study/fig2_frontier_forest.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图2 无前视偏差池（Pool P）扣费风险–收益空间与相对等权的 Δ净夏普行业刀切法置信区间（* <em>p</em><sub>Holm</sub> &lt; 0.05，** <em>p</em><sub>Holm</sub> &lt; 0.01）</p>

结合表5 与图1(c) 的净超额收益归因，七种权重方案呈现出清晰的四层统计梯队：

**第一梯队（点估计最优）：GMV。** 作为唯一同时利用波动率异质性与完整相关性矩阵进行方差最小化的策略，GMV 在 Pool P 与 Pool A（以及后文其余 7 个对照池）中均取得最高的净年化收益率（10.58% / 12.12%）、最高的净夏普比（0.372 / 0.455）、最低的年化波动率（23.84% / 22.77%）与最小的最大回撤（−45.7% / −47.4%）。在 Pool P 上，GMV 较 EW 年化超额 +2.23 个百分点（<em>t</em><sub>JK</sub> = 3.15, <em>p</em><sub>Holm</sub> = 0.015），Δ净夏普 +0.116（<em>t</em><sub>JK</sub> = 3.54, <em>p</em><sub>Holm</sub> = 0.005）。其结构性代价在于权重向低波防御行业集中，因此行业刀切法标准误相对较大（<em>SE</em><sub>SR</sub> = 0.0328，约为 ERC 的 2.4 倍），且年化单边换手率达 60.5%。

**第一梯队（统计稳健性最优）：ERC 与 IV。** 与 GMV 相比，ERC 与 IV 的权重分配更为平缓（理论波动率介于 GMV 与 EW 之间<sup>[4]</sup>），年化换手率仅约 33%（年费率拖累 0.11 个百分点，仅比 EW 多 0.05 个百分点）。在极度严格的行业聚类标准误下，二者反而取得**最高的 <em>t</em> 统计量与配对胜率**：在 Pool P 上，ERC 相对 EW 的 Δ净年化为 +1.11 个百分点（<em>t</em><sub>JK</sub> = 4.19, <em>p</em><sub>Holm</sub> = 0.001），Δ净夏普为 +0.060（<em>t</em><sub>JK</sub> = 4.36, <em>p</em><sub>Holm</sub> = 0.0009，胜率 96.3%）；IV 胜率达 98.3%（<em>t</em><sub>JK</sub> = 4.21, <em>p</em><sub>Holm</sub> = 0.001）。在剔除极端样本的 P_clean 池上，ERC 与 IV 战胜 EW 的配对胜率均达到 99.0%（<em>t</em><sub>JK</sub> = 4.57 与 4.71）。此外，ERC 在全部 9 个标的池中均小幅优于 IV（净年化高 +0.04 至 +0.17 个百分点），体现出额外惩罚组内高相关行业的边际价值。

**第二梯队（稳健中游）：MD 与 RB。** MD 在 Pool P 上亦显著优于 EW（Δ净夏普 +0.054, <em>t</em><sub>JK</sub> = 2.78, <em>p</em><sub>Holm</sub> = 0.028），但其对相关性矩阵边界的敏感度高于 ERC，年换手率升至 50.4%。RB 在 Pool P（+0.86 个百分点，<em>t</em><sub>JK</sub> = 1.54）与 Pool A（+0.26 个百分点，<em>t</em><sub>JK</sub> = 0.39）中均跑赢 EW，且显著收敛最大回撤（Pool A 较 EW 收敛 1.61 个百分点，<em>t</em><sub>JK</sub> = 2.54；Pool P 收敛 1.29 个百分点，<em>t</em><sub>JK</sub> = 2.05）；但在与纯风险策略的直接配对检验中，全窗口平均的 RB（<em>γ</em> = 1.0）略逊于 IV（Pool P 差 −0.08 个百分点，<em>t</em><sub>JK</sub> = −0.18）与 GMV（Pool P Δ净夏普 −0.073，<em>t</em><sub>JK</sub> = −2.22，<em>p</em> = 0.034）。

**第三梯队（显著负向）：MSR。** 历史最大夏普组合在 Pool P 与 Pool A 中均位列末席（均秩 6.32 与 6.31）。受均值估计误差放大的影响<sup>[2]</sup>，MSR 年化换手率高达 120%，年化波动率较 EW 上升 3.41—3.66 个百分点（Pool A <em>t</em><sub>JK</sub> = 11.58），最大回撤加深 5.40—6.34 个百分点（<em>t</em><sub>JK</sub> = −4.31）。在 Pool P 上，MSR 扣除 0.39 个百分点/年费率后净夏普仅 0.170，弱于零换手的买入持有基准（0.186），与 DeMiguel 等（2009）的跨市场实证结论高度吻合<sup>[3]</sup>。

### 2. 再平衡红利的 Fernholz–Shay 理论校验

值得注意的是，表5 中单个决策维度上收益—换手比最高的一步，是从「等权买入持有（BH）」切换至「等权定期再平衡（EW）」。仅付出约 19.5% 的年换手率（费率拖累 0.06 个百分点/年），EW 便在四个个股池中相对 BH 增厚了 +1.74 至 +2.73 个百分点/年的净收益率；但在行业指数池 Pool C 中，该红利收窄至 +0.53 个百分点/年（C_long 为 +0.36 个百分点/年）。

根据 Fernholz 与 Shay（1982）的随机组合理论<sup>[1]</sup>，在资产波动率同质且连续再平衡的近似条件下，<em>K</em> 资产等权组合相对买入持有的**理论超额增长率**（excess growth rate）可表示为：

<div class="acad-eq"><span class="eq-body"><em>γ</em><sup>*</sup><sub>EW</sub> ≈ (1 / 2) · <em>σ̄</em><sup>2</sup> · (1 − <em>ρ̄</em>) · (<em>K</em> − 1) / <em>K</em></span><span class="eq-num">(9)</span></div>

将表1 中各标的池实测的平均年化波动率 <em>σ̄</em>、平均两两相关系数 <em>ρ̄</em> 及中位持股数 <em>K</em> = 5 代入式 (9)，与实测毛/净再平衡红利对照如下（表6）：

<p class="tbl-title">表6　等权定期再平衡红利的 Fernholz–Shay 理论值与实测值对照（<em>K</em> = 5，pp/年）</p>
<div class="acad-tbl-wrap">
  <table class="three-line narrow">
    <thead>
      <tr>
        <th>标的池</th>
        <th>均值波动 <em>σ̄</em></th>
        <th>均相关系数 <em>ρ̄</em></th>
        <th>理论上限 <em>γ</em><sup>*</sup><sub>EW</sub></th>
        <th>实测毛红利</th>
        <th>实测净红利</th>
        <th>实现比例（毛/理）</th>
        <th>刀切 <em>t</em><sub>JK</sub>（净）</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Pool A</td>
        <td>35.8%</td>
        <td>0.316</td>
        <td>3.51</td>
        <td>2.19</td>
        <td>2.13</td>
        <td>62.4%</td>
        <td>4.45</td>
      </tr>
      <tr>
        <td>Pool P</td>
        <td>36.0%</td>
        <td>0.318</td>
        <td>3.54</td>
        <td>1.80</td>
        <td>1.74</td>
        <td>50.8%</td>
        <td>2.80</td>
      </tr>
      <tr>
        <td>Pool B</td>
        <td>37.4%</td>
        <td>0.314</td>
        <td>3.84</td>
        <td>2.80</td>
        <td>2.73</td>
        <td>72.9%</td>
        <td>5.00</td>
      </tr>
      <tr>
        <td>Pool M</td>
        <td>40.2%</td>
        <td>0.312</td>
        <td>4.45</td>
        <td>2.09</td>
        <td>2.02</td>
        <td>47.0%</td>
        <td>3.59</td>
      </tr>
      <tr class="mid-rule">
        <td>Pool C（指数）</td>
        <td>28.4%</td>
        <td>0.637</td>
        <td>1.17</td>
        <td>0.57</td>
        <td>0.53</td>
        <td>48.7%</td>
        <td>2.21</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>实测毛（净）红利为 EW 相对 BH 的毛（净）年化收益率配对均值差（表5 中四舍五入可能造成 0.01 pp 尾差）。实测实现比例集中于 47%—73%，低于连续再平衡理论上限的原因在于离散调仓间隔及成分股长期均值收益漂移分化。</p>

理论与经验在跨宇宙尺度上高度一致：Pool A 与 Pool C 的理论红利之比为 3.00 倍（3.51 / 1.17），实测毛红利之比为 3.84 倍（2.19 / 0.57）。这表明定期再平衡红利本质上源于**高个体方差与低横截面相关性共同驱动的几何复利分散收益**，而非特定样本的偶然现象。

### 3. 相对乖离率/波动率倾斜策略（RB）的机制消融

由式 (6) 可知，RB 策略同时复合了「1/<em>σ</em> 波动率倒数底仓」与「exp(−<em>γ</em> · Δ<em>B</em>/<em>σ</em>) 相对乖离倾斜」两个子模块。为剥离二者各自的边际贡献，表7 固定季度再平衡与 <em>L</em> = 120 交易日，在 Pool A 与 Pool P 上开展控制变量消融实验，并同步考察倾斜方向反转为顺势动量（+<em>γ</em>）后的表现。

<p class="tbl-title">表7　RB 策略子模块与倾斜强度消融检验（季度再平衡，<em>L</em> = 120）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>模型设定</th>
        <th>A 净年化</th>
        <th>A 净夏普</th>
        <th>A 换手率</th>
        <th>P 毛年化</th>
        <th>P 净年化</th>
        <th>P 净夏普</th>
        <th>P 最大回撤</th>
        <th>P 换手率</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>纯逆向乖离（无 1/<em>σ</em> 底仓，<em>γ</em> = 1.0）</td>
        <td>10.98%</td>
        <td>0.379</td>
        <td>68.0%</td>
        <td>8.58%</td>
        <td>8.36%</td>
        <td>0.260</td>
        <td>−48.26%</td>
        <td>67.7%</td>
      </tr>
      <tr>
        <td>逆向 RB（<em>γ</em> = 2.2）</td>
        <td>11.07%</td>
        <td>0.385</td>
        <td>109.3%</td>
        <td>9.36%</td>
        <td>9.00%</td>
        <td>0.289</td>
        <td>−47.37%</td>
        <td>110.3%</td>
      </tr>
      <tr>
        <td>逆向 RB（<em>γ</em> = 1.6）</td>
        <td>11.29%</td>
        <td>0.400</td>
        <td>95.2%</td>
        <td>9.55%</td>
        <td>9.24%</td>
        <td>0.303</td>
        <td>−46.81%</td>
        <td>95.9%</td>
      </tr>
      <tr>
        <td>逆向 RB（<em>γ</em> = 1.0，默认）</td>
        <td>11.52%</td>
        <td>0.416</td>
        <td>76.1%</td>
        <td>9.73%</td>
        <td>9.48%</td>
        <td>0.317</td>
        <td>−46.48%</td>
        <td>76.8%</td>
      </tr>
      <tr>
        <td>逆向 RB（<em>γ</em> = 0.5）</td>
        <td>11.72%</td>
        <td>0.429</td>
        <td>57.0%</td>
        <td>9.85%</td>
        <td>9.66%</td>
        <td>0.327</td>
        <td>−46.47%</td>
        <td>57.8%</td>
      </tr>
      <tr class="mid-rule">
        <td>纯波动率倒数 IV（<em>γ</em> = 0）</td>
        <td>11.90%</td>
        <td>0.437</td>
        <td>37.8%</td>
        <td>9.92%</td>
        <td>9.79%</td>
        <td>0.332</td>
        <td>−46.78%</td>
        <td>39.1%</td>
      </tr>
      <tr>
        <td>顺势 RB（动量，<em>γ</em> = 0.5）</td>
        <td>11.97%</td>
        <td>0.435</td>
        <td>30.9%</td>
        <td>9.90%</td>
        <td>9.80%</td>
        <td>0.328</td>
        <td>−47.39%</td>
        <td>31.6%</td>
      </tr>
      <tr>
        <td>顺势 RB（动量，<em>γ</em> = 1.0）</td>
        <td>11.85%</td>
        <td>0.419</td>
        <td>42.7%</td>
        <td>9.79%</td>
        <td>9.65%</td>
        <td>0.314</td>
        <td>−48.31%</td>
        <td>42.1%</td>
      </tr>
      <tr class="mid-rule">
        <td>等权季调 EW（对照）</td>
        <td>11.29%</td>
        <td>0.390</td>
        <td>19.7%</td>
        <td>8.44%</td>
        <td>8.38%</td>
        <td>0.259</td>
        <td>−48.64%</td>
        <td>20.0%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>A、P 列分别对应 Pool A 与 Pool P 在 300 个配对组合上的均值。</p>

消融结果给出三点清晰的机制判别。第一，剔除 1/<em>σ</em> 底仓后，120 日纯逆向乖离在 Pool A 上的净年化收益降至 10.98%（弱于 EW 的 11.29%），在 Pool P 上降至 8.36%（与 EW 的 8.38% 基本持平），而换手率高出 3.4 倍；可见在全行业宽池上，默认 RB 策略相对 EW 的超额绝大部分由 1/<em>σ</em> 风险权重底仓贡献。第二，在 <em>L</em> = 120 交易日下，随着逆向强度 <em>γ</em> 由 0 递升至 2.2，两个池子的毛收益率、净收益率与净夏普比均单调下降，表明绩效衰减并非单纯源于换手摩擦，而是反映了在长期盈利分化的宽行业池中过度逆势加仓下行标的的「价值陷阱」成本。第三，若维持 120 日窗口而采用温和逆向（<em>γ</em> = 0.5），最大回撤可较 IV 进一步收敛 0.31—0.46 个百分点；若改为温和顺势倾斜（动量 <em>γ</em> = 0.5）叠加 1/<em>σ</em> 底仓，则在取得最高净年化收益（Pool A 11.97%、Pool P 9.80%）的同时，因顺应持仓自然漂移而将年化换手率降至 30.9%—31.6%。需要指出的是，RB 在人工精选的少数高 ROE 绩优股篮子中往往表现更优，其前提是事前基本面筛选排除了永久性衰退标的，使相对价格偏离更接近平稳均值回归过程；在未经过滤的 30 行业池中，该前提并不成立。

### 4. 反事实分解：静态低波倾斜 vs 滚动动态调权

一个至关重要的实盘追问是：GMV、ERC 与 IV 跑赢等权，究竟只是因为它们**长期静态超配了银行、石油石化、煤炭等低波动股票**，还是**随滚动窗口动态调整权重**本身真的创造了增量？为剥离二者，表7b 对每个随机组合构造三条静态/慢速固定比例对照基准（同样执行季度再平衡与单边 15 bps 扣费）：（1）<strong>首期冻结（Init）</strong>：永远按 2011 年初首期权重 <strong><em>w</em></strong><sub>0</sub> 再平衡；（2）<strong>全期均值（FullAvg）</strong>：按该策略在 16 年全部 64 期调仓中的事后平均权重 <strong><em>w̄</em></strong> 固定再平衡（度量静态行业/低波倾斜的严格贡献）；（3）<strong>递推均值（ExpAvg）</strong>：仅用截至当期的历史平均权重再平衡（无前视慢速版）。

<p class="tbl-title">表7b　静态低波权重倾斜与滚动动态调权绩效分解（Pool P，季度再平衡，<em>L</em> = 120，[5%, 50%]）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>策略</th>
        <th>首期冻结 Init<br/>(净年化 / 夏普)</th>
        <th>全期均值 FullAvg<br/>(净年化 / 波动 / 夏普)</th>
        <th>递推均值 ExpAvg<br/>(净年化 / 夏普)</th>
        <th>滚动动态 Dyn<br/>(净年化 / 波动 / 夏普)</th>
        <th>静态倾斜<br/>FullAvg−EW (<em>t</em><sub>JK</sub>)</th>
        <th>动态择权<br/>Dyn−FullAvg (<em>t</em><sub>JK</sub>)</th>
        <th>动态收益<br/>贡献占比</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>GMV</td>
        <td>8.34% / 0.270</td>
        <td>8.84% / 23.71% / 0.300</td>
        <td>9.37% / 0.322</td>
        <td><strong>11.50%</strong> / 23.95% / <strong>0.410</strong></td>
        <td>+0.47 pp (1.39)</td>
        <td><strong>+2.65 pp (2.76**)</strong></td>
        <td>85%</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>8.50% / 0.273</td>
        <td>8.61% / 24.38% / 0.280</td>
        <td>8.78% / 0.287</td>
        <td><strong>9.91%</strong> / 24.23% / <strong>0.336</strong></td>
        <td>+0.24 pp (1.66)</td>
        <td><strong>+1.29 pp (3.44**)</strong></td>
        <td>84%</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>8.35% / 0.265</td>
        <td>8.50% / 24.44% / 0.274</td>
        <td>8.68% / 0.282</td>
        <td><strong>9.79%</strong> / 24.10% / <strong>0.332</strong></td>
        <td>+0.12 pp (0.82)</td>
        <td><strong>+1.29 pp (3.39**)</strong></td>
        <td>91%</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>8.57% / 0.275</td>
        <td>8.89% / 24.35% / 0.293</td>
        <td>8.95% / 0.295</td>
        <td>9.67% / 25.19% / 0.317</td>
        <td>+0.52 pp (2.84**)</td>
        <td>+0.78 pp (1.55)</td>
        <td>60%</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>8.06% / 0.253</td>
        <td>8.28% / 24.66% / 0.262</td>
        <td>8.73% / 0.281</td>
        <td>9.48% / 24.14% / 0.317</td>
        <td>−0.10 pp (−0.74)</td>
        <td>+1.20 pp (1.69)</td>
        <td>—</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>8.67% / 0.243</td>
        <td>9.08% / 24.60% / 0.296</td>
        <td>8.21% / 0.257</td>
        <td>6.97% / 30.02% / 0.171</td>
        <td>+0.70 pp (3.27**)</td>
        <td>−2.11 pp (−1.66)</td>
        <td>负贡献</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>Pool P 季度等权 EW 基准为净年化 8.38%、年化波动 25.23%、净夏普 0.259。<em>t</em><sub>JK</sub> 为逐行业留一刀切法配对统计量（<em>df</em> = 29，* <em>p</em> &lt; 0.05，** <em>p</em> &lt; 0.01，单检验双侧）。Pool P 上 GMV 相对等权平均超配前五为银行/工商银行（+25.3 pp）、石油石化/中国石油（+17.4 pp）、纺织服饰/雅戈尔（+10.1 pp）、食品饮料/贵州茅台（+5.9 pp）与煤炭/中国神华（+5.7 pp）；低配前五为计算机/科大讯飞（−9.1 pp）、国防军工/中国船舶（−8.0 pp）、传媒/分众传媒（−7.8 pp）、电力设备/东方电气（−7.3 pp）与有色金属/中国铝业（−6.9 pp）。Pool A 与 Pool C 方向一致：Pool A 上 GMV 静态倾斜为 −0.20 pp、动态择权为 +1.35 pp（ERC：−0.05 pp / +0.71 pp）；Pool C 上 GMV 为 +0.21 pp / +0.59 pp（ERC：+0.13 pp / +0.33 pp, <em>t</em><sub>JK</sub> = 2.75）。</p>

表7b 揭示了一个极具辨识度的「<strong>降波靠静态，增收靠动态</strong>」分工结构：在波动率维度，全期静态平均权重几乎已经完成了全部降波任务（如 GMV 由 EW 的 25.23% 降至 23.71%，与滚动动态的 23.95% 相当）；但在收益维度，**静态重仓低波股仅贡献了 +0.12 至 +0.47 pp/年，GMV、ERC 与 IV 相对等权高达 84%—91% 的超额收益来自滚动动态调权**（即便对照拥有事后全期平均权重信息的 FullAvg，三者仍显著跑赢 +1.29 至 +2.65 pp/年，<em>t</em><sub>JK</sub> = 2.76—3.44）。相反，MSR 事后 FullAvg 虽因隐含赢家信息跑赢 EW（+0.70 pp），但其滚动动态择权净亏损 **−2.11 pp/年**且推高波动 +5.42 个百分点，直观对比出「按历史波动逆周期调权有效、按历史收益顺周期追高有害」的底层差异。

---

## 五、回看窗口、再平衡周期与组合规模的交互检验

### 1. 回看窗口主效应与「策略 × 回看」交互结构

从 6 种动态策略的边际均值看，在全部 5 个一线行业龙头股池（Pool A、Pool P、P_clean、A_tight 与 A_no_floor）上，**<em>L</em> = 120 交易日均位列净收益率与净夏普比第一**（如 Pool A：120d 为 11.56%/0.410，250d 为 11.53%/0.408，500d 为 11.42%/0.403，60d 为 11.41%/0.403；在 A_tight 与 A_no_floor 上，120d 显著优于 60d，双尾 <em>p</em> = 0.025 与 0.029）。然而，在波动率更高的成熟同行池 Pool M 及行业指数池 Pool C、C_long 上，方向完全逆转：**<em>L</em> = 500 交易日单调最优**（Pool C：500d 较 120d 高 +0.25 个百分点，<em>t</em><sub>JK</sub> = 2.32, <em>p</em> = 0.027；C_long：500d 较 120d 高 +0.20 个百分点，<em>t</em><sub>JK</sub> = 2.25, <em>p</em> = 0.032）。进一步将结果按「策略 × 回看窗口」展开（表8），并绘出固定统一起跑线与季度再平衡的 9 档精细曲线（图3），可以完整识别其内在交互机理。

<p class="tbl-title">表8　「策略 × 回看窗口」交互绩效（净年化收益率 / 净夏普比）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>标的池与策略</th>
        <th><em>L</em> = 60 日</th>
        <th><em>L</em> = 120 日</th>
        <th><em>L</em> = 250 日</th>
        <th><em>L</em> = 500 日</th>
        <th class="tc">响应形态</th>
        <th>120d vs 500d <em>t</em><sub>JK</sub>（夏普）</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="7">Panel A：Pool P（2010 年底 PIT 龙头池）</td></tr>
      <tr>
        <td>GMV</td>
        <td>10.52% / 0.365</td>
        <td><strong>10.86% / 0.383</strong></td>
        <td>10.58% / 0.374</td>
        <td>10.36% / 0.366</td>
        <td class="tc">倒 U 型</td>
        <td>+1.10 (<em>p</em> = 0.281)</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>9.60% / 0.322</td>
        <td><strong>9.63% / 0.323</strong></td>
        <td>9.41% / 0.314</td>
        <td>9.22% / 0.305</td>
        <td class="tc">倒 U 型</td>
        <td>+2.60* (<em>p</em> = 0.015)</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>9.41% / 0.315</td>
        <td><strong>9.43% / 0.316</strong></td>
        <td>9.25% / 0.308</td>
        <td>9.08% / 0.299</td>
        <td class="tc">倒 U 型</td>
        <td>+2.31* (<em>p</em> = 0.028)</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>9.40% / 0.303</td>
        <td><strong>9.64% / 0.316</strong></td>
        <td>9.51% / 0.311</td>
        <td>9.42% / 0.308</td>
        <td class="tc">倒 U 型</td>
        <td>+1.06 (<em>p</em> = 0.298)</td>
      </tr>
      <tr>
        <td>RB</td>
        <td><strong>9.61% / 0.319</strong></td>
        <td>9.37% / 0.309</td>
        <td>9.07% / 0.293</td>
        <td>8.78% / 0.275</td>
        <td class="tc">单调递减</td>
        <td>+1.89 (<em>p</em> = 0.069)</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>6.47% / 0.159</td>
        <td>6.72% / 0.165</td>
        <td>6.94% / 0.175</td>
        <td><strong>7.04% / 0.182</strong></td>
        <td class="tc">单调递增</td>
        <td>−0.58 (<em>p</em> = 0.568)</td>
      </tr>
      <tr class="panel-row"><td colspan="7">Panel B：Pool A（2026 年当代龙头池，代表策略）</td></tr>
      <tr>
        <td>GMV</td>
        <td>12.06% / 0.447</td>
        <td><strong>12.33% / 0.464</strong></td>
        <td>12.12% / 0.457</td>
        <td>11.97% / 0.451</td>
        <td class="tc">倒 U 型</td>
        <td>+0.79 (<em>p</em> = 0.433)</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>11.81% / 0.431</td>
        <td><strong>11.90% / 0.435</strong></td>
        <td>11.80% / 0.430</td>
        <td>11.71% / 0.425</td>
        <td class="tc">倒 U 型</td>
        <td>+1.25 (<em>p</em> = 0.222)</td>
      </tr>
      <tr>
        <td>RB</td>
        <td><strong>11.78% / 0.424</strong></td>
        <td>11.65% / 0.417</td>
        <td>11.43% / 0.402</td>
        <td>11.31% / 0.393</td>
        <td class="tc">单调递减</td>
        <td>+1.29 (<em>p</em> = 0.206)</td>
      </tr>
      <tr class="panel-row"><td colspan="7">Panel C：Pool C（申万一级行业指数池，<em>ρ̄</em> = 0.637）</td></tr>
      <tr>
        <td>GMV</td>
        <td>5.36% / 0.158</td>
        <td>5.56% / 0.167</td>
        <td>5.83% / 0.178</td>
        <td><strong>6.18% / 0.193</strong></td>
        <td class="tc">单调递增</td>
        <td>长窗优势 +0.82 pp</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>5.25% / 0.143</td>
        <td>5.26% / 0.143</td>
        <td><strong>5.27% / 0.143</strong></td>
        <td><strong>5.27% / 0.143</strong></td>
        <td class="tc">完全平坦</td>
        <td>全窗极差仅 0.02 pp</td>
      </tr>
      <tr>
        <td>RB</td>
        <td><strong>5.27% / 0.141</strong></td>
        <td>5.09% / 0.133</td>
        <td>4.84% / 0.122</td>
        <td>4.94% / 0.125</td>
        <td class="tc">短窗占优</td>
        <td>7/7 基础池一致</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>3.47% / 0.060</td>
        <td>3.84% / 0.073</td>
        <td>4.51% / 0.099</td>
        <td><strong>4.66% / 0.105</strong></td>
        <td class="tc">单调递增</td>
        <td>换手大幅收敛</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>加粗数值表示同行最优回看窗口。* 表示未校正双尾行业刀切法 <em>p</em> &lt; 0.05。在纯净池 P_clean 上，ERC 的 120d 亦显著优于 250d（<em>t</em><sub>JK</sub> = 2.23, <em>p</em> = 0.034）与 500d（<em>t</em><sub>JK</sub> = 2.56, <em>p</em> = 0.016）；Pool P 中 MD 的 120d 显著优于 60d（<em>t</em><sub>JK</sub> = 2.09, <em>p</em> = 0.046）。</p>

![9 档精细回看窗口净夏普曲线](/photos/经济/a-share-rebalancing-multifactor-study/fig3_lookback_sweep.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图3 9 档精细回看窗口（20—500 交易日，对数横轴）的扣费年化夏普比曲线（季度再平衡，阴影区示风险权重高原）</p>

上述结果揭示了支配回看窗口选择的三重统计机制。第一，对于**一线龙头股上的纯风险配置策略（GMV、ERC、IV、MD）**，20—40 日短窗易受季报与短期情绪冲击，推高换手率（GMV 在 60d 年换手 93%，120d 降至 67%）；而 500 日长窗（EWMA 半衰期 167 日）滞后过深，难以及时响应 A 股 6—12 个月尺度的波动率状态切换。**<em>L</em> = 120 交易日（EWMA 半衰期 40 日）在噪声过滤与体制追踪之间达成均衡**，并在 90—180 日区间形成平滑高原。需要区分的是，若仅以风险最小化而非夏普比最大化为目标，GMV 的实现最大回撤在 60d 至 500d 之间仍呈微弱单调收敛（Pool P 由 −47.07% 收敛至 −44.71%，年换手由 93.0% 降至 33.7%）。

第二，对于**逆向 RB 策略**，**短窗口（40—60 交易日）在全部 7 个基础标的池中呈 7/7 一致占优**（9 档精细扫描的峰值在 Pool A、Pool P 与 Pool C 上均位于 40 交易日，夏普比分别为 0.434、0.329 与 0.145）。其经济学含义在于，A 股由主题轮动与拥挤交易引发的过度反应，均值回归半衰期集中于 1—3 个月；当均线拉长至 1—2 年（250—500 日）时，相对乖离率所测度的已不再是短期超买超卖，而是跨年度产业景气与基本面分化。

第三，对于**行业指数池（Pool C、C_long）及高波动同行池（Pool M）上的 GMV**，窗口越长绩效越优。为检验该现象是否源于短窗协方差矩阵病态求逆<sup>[8]</sup>，本文进一步在 Pool P 与 Pool C 上测试了向常相关系数矩阵的线性收缩（收缩强度 <em>α</em> = 0.2 与 0.4，季度再平衡）。实测显示，在 <em>K</em> = 3—7 且叠加 [5%, 50%] 盒式约束的小维度设定下，线性收缩仅带来 +0.00 至 +0.11 个百分点/年的微幅改善（Pool P 在 <em>L</em> = 120 为 11.50% → 11.54% → 11.56%；Pool C 在 <em>L</em> = 60 为 5.47% → 5.49% → 5.49%，在 <em>L</em> = 500 仍升至 6.14% → 6.16% → 6.17%），并未改变 Pool C 偏好 500d 的斜率。这说明 [5%, 50%] 约束已吸收了大部分小维求逆噪声，行业指数池 GMV 随窗口单调改善主要源于**行业指数经内部市值加权分散后，短期特质波动反转减弱、跨行业相关性体制持续周期更长**，从而延长窗口即可在保留状态追踪力的同时大幅压低换手率（60d 年换手 91.3% → 500d 降至 31.6%）。与之对照，ERC 在 Pool C 上横跨 60 至 500 交易日，净年化收益率分别为 5.25%、5.26%、5.27% 与 5.27%，对回看窗口几乎完全钝感。同时需强调，就单个风险策略而言，120d 与 250d 之间的多数配对差异仅 0.04—0.21 个百分点/年（<em>p</em> &gt; 0.25），实务中应把握合理区间而非对精确天数过度拟合。

### 2. 再平衡周期与换手摩擦权衡

表9 与图4(a) 报告了 Pool P 上「策略 × 再平衡周期」的交互绩效。除 Pool B 略倾向月度外，在 Pool A、Pool P、P_clean、Pool M 与 Pool C 等主要标的池中，所有风险权重策略与 EW 均在**季度至半年度**达到最优净夏普比（例如 Pool A 上 7 策略平均毛年化：月度 11.47%、季度 11.74%、半年度 12.08%、年度 11.24%）。月度调仓不仅使年换手率由半年度的 35.9%（季度 57.3%）跃升至 105.1%（费率拖累由 0.12 个百分点增至 0.34 个百分点），且因过早截断 1—2 个月的短期价格延续而在多数池子连毛收益亦低于季度与半年度；年度调仓则因错失年内显著振幅，在五个个股池上净收益率均较半年度回落 0.16—0.94 个百分点/年。MSR 是唯一随周期拉长而单调衰减的策略（Pool P 净夏普由月度 0.214 降至年度 0.133），因其依赖的短期历史收益动量在半年以上迅速反转。

<p class="tbl-title">表9　「策略 × 再平衡周期」交互绩效（Pool P，净年化 / 净夏普 / 年换手）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>策略</th>
        <th>月度</th>
        <th>季度</th>
        <th>半年度</th>
        <th>年度</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>GMV</td>
        <td>9.94% / 0.355 / 109%</td>
        <td><strong>11.19% / 0.399 / 64%</strong></td>
        <td>11.18% / 0.394 / 42%</td>
        <td>10.00% / 0.341 / 26%</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td>9.17% / 0.309 / 58%</td>
        <td>9.72% / 0.328 / 35%</td>
        <td><strong>9.85% / 0.330 / 24%</strong></td>
        <td>9.11% / 0.297 / 15%</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>9.04% / 0.304 / 58%</td>
        <td><strong>9.61% / 0.324 / 36%</strong></td>
        <td>9.65% / 0.322 / 25%</td>
        <td>8.88% / 0.288 / 16%</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>9.20% / 0.301 / 97%</td>
        <td>9.55% / 0.312 / 53%</td>
        <td><strong>9.89% / 0.325 / 32%</strong></td>
        <td>9.34% / 0.300 / 19%</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>8.30% / 0.269 / 127%</td>
        <td>9.39% / 0.310 / 72%</td>
        <td><strong>9.74% / 0.316 / 46%</strong></td>
        <td>9.41% / 0.300 / 29%</td>
      </tr>
      <tr>
        <td>EW</td>
        <td>8.30% / 0.257 / 34%</td>
        <td>8.38% / 0.259 / 20%</td>
        <td><strong>8.62% / 0.265 / 14%</strong></td>
        <td>8.11% / 0.244 / 10%</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td><strong>8.22% / 0.214 / 253%</strong></td>
        <td>6.98% / 0.174 / 121%</td>
        <td>6.40% / 0.160 / 67%</td>
        <td>5.58% / 0.133 / 39%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>加粗数值为同行按净夏普比最优的再平衡周期。在全部 112 组策略参数组合中，净夏普比最高配置如下：Pool A 与 Pool P 均为「GMV + 半年度 + 120d」（13.17% / 0.494 与 11.62% / 0.412）；P_clean 为「GMV + 季度 + 120d」（11.18% / 0.412）；Pool C 为「GMV + 半年度 + 500d」（6.39% / 0.202）。</p>

![策略×再平衡周期矩阵与组合持股规模演进](/photos/经济/a-share-rebalancing-multifactor-study/fig4_freq_matrix_k.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图4 策略 × 再平衡周期净夏普矩阵（Pool P，单元格下行为净年化/年换手）与组合持股规模 <em>K</em> = 3–7 演进（Pool A）</p>

### 3. 组合规模（<em>K</em>）与参数稳健性检验

当跨行业持股数 <em>K</em> 由 3 增至 7 时（图4(b)），组合同时获得传统分散化效应与优化自由度扩张效应。在 Pool A 上，GMV 的最大回撤由 <em>K</em> = 3 时的 −52.33% 收敛至 <em>K</em> = 7 时的 −43.09%（降幅 9.24 个百分点；Pool P 亦由 −51.04% 收敛至 −42.32%）；同时，GMV 相对 EW 的 Δ净夏普增益由 <em>K</em> = 3 的 +0.046 扩大至 <em>K</em> = 7 的 +0.096（Pool C 上由 +0.029 扩大至 +0.083）。这是因为在 <em>w<sub>i</sub></em> ∈ [5%, 50%] 约束下，资产数量增加拓宽了低风险前沿的可行域。

表10 进一步汇总了 Pool P（季度再平衡，<em>L</em> = 120）在单股权重边界、波动率估计方式（EWMA 与等权简单滚动）及单边交易成本（0—50 bps）三项敏感性设定下的稳健性结果。

<p class="tbl-title">表10　权重边界、波动率估计器与交易成本稳健性检验（Pool P，季度再平衡，<em>L</em> = 120）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>检验设定</th>
        <th>GMV</th>
        <th>ERC</th>
        <th>IV</th>
        <th>MD</th>
        <th>RB</th>
        <th>EW</th>
        <th>MSR</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="8">Panel A：单股权重上下限约束（净年化收益率 / 净夏普比）</td></tr>
      <tr>
        <td>[0%, 100%]（无约束）</td>
        <td>11.84% / 0.422</td>
        <td>9.92% / 0.337</td>
        <td>9.80% / 0.333</td>
        <td>9.68% / 0.317</td>
        <td>9.52% / 0.319</td>
        <td>8.38% / 0.259</td>
        <td>4.67% / 0.075</td>
      </tr>
      <tr>
        <td>[0%, 50%]（无底仓）</td>
        <td>11.97% / 0.429</td>
        <td>9.91% / 0.336</td>
        <td>9.79% / 0.332</td>
        <td>9.62% / 0.313</td>
        <td>9.50% / 0.318</td>
        <td>8.38% / 0.259</td>
        <td>6.71% / 0.154</td>
      </tr>
      <tr>
        <td>[5%, 50%]（主实验）</td>
        <td>11.50% / 0.410</td>
        <td>9.91% / 0.336</td>
        <td>9.79% / 0.332</td>
        <td>9.67% / 0.317</td>
        <td>9.48% / 0.317</td>
        <td>8.38% / 0.259</td>
        <td>6.97% / 0.171</td>
      </tr>
      <tr>
        <td>[5%, 35%]（较紧上限）</td>
        <td>10.99% / 0.384</td>
        <td>9.68% / 0.325</td>
        <td>9.59% / 0.322</td>
        <td>9.27% / 0.298</td>
        <td>9.31% / 0.309</td>
        <td>8.38% / 0.259</td>
        <td>7.71% / 0.211</td>
      </tr>
      <tr>
        <td>[10%, 35%]（高底仓）</td>
        <td>10.28% / 0.353</td>
        <td>9.64% / 0.323</td>
        <td>9.51% / 0.318</td>
        <td>9.33% / 0.302</td>
        <td>9.15% / 0.301</td>
        <td>8.38% / 0.259</td>
        <td>7.77% / 0.217</td>
      </tr>
      <tr class="panel-row"><td colspan="8">Panel B：波动率与协方差估计方式（净年化收益率 / 净夏普比 / 年换手）</td></tr>
      <tr>
        <td>EWMA（<em>h</em> = 40d）</td>
        <td>11.50% / 0.410 / 73%</td>
        <td>9.91% / 0.336 / 38%</td>
        <td>9.79% / 0.332 / 39%</td>
        <td>9.67% / 0.317 / 59%</td>
        <td>9.48% / 0.317 / 77%</td>
        <td>—</td>
        <td>6.97% / 0.171 / 136%</td>
      </tr>
      <tr>
        <td>简单等权滚动（120d）</td>
        <td>11.42% / 0.408 / 64%</td>
        <td>9.81% / 0.332 / 34%</td>
        <td>9.70% / 0.328 / 34%</td>
        <td>9.68% / 0.319 / 51%</td>
        <td>9.49% / 0.318 / 72%</td>
        <td>—</td>
        <td>7.49% / 0.186 / 119%</td>
      </tr>
      <tr class="panel-row"><td colspan="8">Panel C：单边交易成本敏感性（净年化收益率，%）</td></tr>
      <tr>
        <td>0 bps（无摩擦）</td>
        <td>11.74%</td>
        <td>10.03%</td>
        <td>9.92%</td>
        <td>9.87%</td>
        <td>9.73%</td>
        <td>8.44%</td>
        <td>7.41%</td>
      </tr>
      <tr>
        <td>15 bps（基准）</td>
        <td>11.50%</td>
        <td>9.91%</td>
        <td>9.79%</td>
        <td>9.67%</td>
        <td>9.48%</td>
        <td>8.38%</td>
        <td>6.97%</td>
      </tr>
      <tr>
        <td>30 bps（往返 0.6%）</td>
        <td>11.25%</td>
        <td>9.78%</td>
        <td>9.66%</td>
        <td>9.48%</td>
        <td>9.22%</td>
        <td>8.31%</td>
        <td>6.54%</td>
      </tr>
      <tr>
        <td>50 bps（往返 1.0%）</td>
        <td>10.93%</td>
        <td>9.62%</td>
        <td>9.49%</td>
        <td>9.22%</td>
        <td>8.89%</td>
        <td>8.22%</td>
        <td>5.96%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>Pool A 上三项敏感性检验方向完全一致：设置 5% 底仓（[0%, 50%] → [5%, 50%]）使 GMV 净年化仅由 12.54% 微降至 12.45%；EWMA 与简单滚动净夏普差值均在 ±0.004 以内；在单边 50 bps 极端费率下，GMV（11.88%）、ERC（11.66%）、IV（11.61%）与 MD（11.43%）仍全部跑赢 EW（11.13%），仅高换手的 RB（10.93%）与 MSR（9.27%）低于 EW。</p>

由表10 可见：（1）为 GMV 增设 5% 最低持仓底仓的长期收益代价温和（Pool A 仅 0.09 个百分点/年，Pool P 为 0.47 个百分点/年），却能有效避免在极端阶段将弹性龙头完全清仓；相反，收紧约束显著「挽救」了 MSR（无约束 4.67% → [10%, 35%] 7.77%），进一步印证其超额改善源于向 1/<em>N</em> 的强制收缩。（2）EWMA 与简单等权滚动在纯风险策略上的净夏普比几乎无异（差值 ≤ 0.004），后者可额外降低年化换手率 4—9 个百分点。（3）即便将交易摩擦放大至单边 50 bps（往返 1.0%），纯风险配置梯队对 EW 的相对优势依然完整存续。

---

## 六、分周期动态特征与市场机理辨析

### 1. 四轮市场周期的分阶段表现

将 2011—2026 年划分为四轮宏观环境与市场风格迥异的历史阶段，检验 Pool P 上各策略的跨周期一致性（表11 与图5(a)；图5(b) 并列呈现表7 的 RB 消融对比）。

<p class="tbl-title">表11　A 股四轮历史市场周期分阶段绩效（Pool P，扣费年化收益率 / 最大回撤）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>市场周期与阶段特征</th>
        <th>GMV</th>
        <th>ERC</th>
        <th>IV</th>
        <th>RB</th>
        <th>EW</th>
        <th>MSR</th>
        <th>BH</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>2011—2013 紧缩分化熊</td>
        <td><strong>−5.3% / −35.6%</strong></td>
        <td>−6.7% / −37.9%</td>
        <td>−6.8% / −38.5%</td>
        <td>−6.4% / −39.2%</td>
        <td>−7.6% / −40.2%</td>
        <td>−11.2% / −44.9%</td>
        <td>−7.8% / −39.4%</td>
      </tr>
      <tr>
        <td>2014—2015 杠杆牛与股灾</td>
        <td><strong>+58.9% / −39.8%</strong></td>
        <td>+52.1% / −41.9%</td>
        <td>+51.1% / −41.9%</td>
        <td>+55.6% / −40.9%</td>
        <td>+47.5% / −43.0%</td>
        <td>+37.7% / −47.1%</td>
        <td>+43.5% / −42.7%</td>
      </tr>
      <tr>
        <td>2016—2020 核心资产抱团</td>
        <td>+11.8% / <strong>−32.1%</strong></td>
        <td>+11.2% / −32.6%</td>
        <td>+11.4% / −32.6%</td>
        <td>+9.8% / −33.4%</td>
        <td>+10.3% / −34.4%</td>
        <td>+12.2% / −37.3%</td>
        <td><strong>+13.8%</strong> / −36.4%</td>
      </tr>
      <tr>
        <td>2021—2026 红利与资源</td>
        <td><strong>+9.4% / −29.4%</strong></td>
        <td>+8.0% / −30.1%</td>
        <td>+7.8% / −29.9%</td>
        <td>+7.1% / −31.4%</td>
        <td>+6.4% / −32.6%</td>
        <td>+6.3% / −39.6%</td>
        <td>+0.3% / −40.9%</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>Pool A 与 Pool C 的分阶段方向同构。在 2014—2015 周期的 Pool C 行业指数池中，RB 曾以 +52.14% 居首位（GMV 为 +50.84%）；在 2016—2020 周期的 Pool A 中，BH 年化达 +16.03%，高于 GMV（+12.55%）与 RB（+11.71%），但随后在 2021—2026 周期 BH 回落至 +3.96%（最大回撤 −37.87%），而 GMV 保持 +11.08%（最大回撤 −27.67%）。</p>

![四轮市场周期分阶段表现与 RB 策略消融检验](/photos/经济/a-share-rebalancing-multifactor-study/fig5_regimes_ablation.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图5 四轮 A 股市场周期相对等权的超额年化收益率与 RB 策略绩效/换手率消融（Pool P，季度再平衡）</p>

为进一步检验优势在**时间维度**上是否稳定（防止 15.35 年结果仅由 1—2 个极端年份主导），表11b 基于 300 个随机组合的等权合成日净收益序列，汇总了 2011—2026 共 16 个自然年度的逐年胜率、剔除表现最好 2 年后的年化超额、年度超额 Newey–West <em>t</em> 检验（<em>lag</em> = 2）及循环块自助法（Circular Block Bootstrap，块长 <em>b</em> = 63 与 126 交易日，2,000 次重抽样）结果。

<p class="tbl-title">表11b　时间序列维度稳健性：2011—2026 逐年胜率、去极端年与块自助法检验（季度再平衡，<em>L</em> = 120）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>标的池 / 策略</th>
        <th>年度胜率<br/>vs EW</th>
        <th>年度胜率<br/>vs BH</th>
        <th>均年超额 vs EW<br/>(NW <em>t</em> / <em>p</em>)</th>
        <th>去最佳1年<br/>超额 CAGR</th>
        <th>去最佳2年<br/>超额 CAGR</th>
        <th>块自助法 <em>b</em>=63d<br/>Δ夏普 (<em>p</em> 值)</th>
        <th><em>b</em>=126d<br/><em>p</em> 值</th>
        <th>超额最高 2 年</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="9">Panel A：Pool P（年度 Friedman <em>χ</em><sup>2</sup> = 12.86, <em>p</em> = 0.045；无重叠 <em>K</em> = 5 划分中位 <em>p</em> = 0.0025，96% &lt; 0.05）</td></tr>
      <tr>
        <td>GMV</td>
        <td>11 / 16</td>
        <td><strong>13 / 16</strong></td>
        <td>+3.00 pp (2.27 / 0.039*)</td>
        <td>+2.46 pp</td>
        <td><strong>+1.97 pp</strong></td>
        <td>+0.212 (0.0015**)</td>
        <td>0.0025**</td>
        <td>2015(+15.2), 2016(+8.5)</td>
      </tr>
      <tr>
        <td>ERC</td>
        <td><strong>12 / 16</strong></td>
        <td>12 / 16</td>
        <td>+1.36 pp (2.74 / 0.015*)</td>
        <td>+1.21 pp</td>
        <td><strong>+1.03 pp</strong></td>
        <td>+0.091 (0.0020**)</td>
        <td>0.0020**</td>
        <td>2015(+5.2), 2016(+3.5)</td>
      </tr>
      <tr>
        <td>IV</td>
        <td>10 / 16</td>
        <td>12 / 16</td>
        <td>+1.19 pp (2.56 / 0.022*)</td>
        <td>+1.12 pp</td>
        <td>+0.92 pp</td>
        <td>+0.081 (0.0040**)</td>
        <td>0.0035**</td>
        <td>2014(+4.3), 2016(+3.7)</td>
      </tr>
      <tr>
        <td>MD</td>
        <td>11 / 16</td>
        <td>12 / 16</td>
        <td>+1.38 pp (2.35 / 0.033*)</td>
        <td>+1.00 pp</td>
        <td>+0.69 pp</td>
        <td>+0.090 (0.0065**)</td>
        <td>0.0065**</td>
        <td>2015(+8.7), 2021(+6.0)</td>
      </tr>
      <tr>
        <td>RB</td>
        <td>10 / 16</td>
        <td>11 / 16</td>
        <td>+0.97 pp (0.91 / 0.379)</td>
        <td>+0.56 pp</td>
        <td>+0.27 pp</td>
        <td>+0.061 (0.1289)</td>
        <td>0.1429</td>
        <td>2015(+8.1), 2014(+6.7)</td>
      </tr>
      <tr>
        <td>MSR</td>
        <td>8 / 16</td>
        <td>10 / 16</td>
        <td>−0.19 pp (−0.10 / 0.920)</td>
        <td>−0.93 pp</td>
        <td>−1.51 pp</td>
        <td>−0.031 (0.6302)</td>
        <td>0.6097</td>
        <td>2021(+9.8), 2019(+9.8)</td>
      </tr>
      <tr class="panel-row"><td colspan="9">Panel B：对照池摘要（GMV / ERC；年度 Friedman：Pool A <em>p</em> = 0.775，Pool C <em>p</em> = 0.725）</td></tr>
      <tr>
        <td>Pool A · GMV</td>
        <td>9 / 16</td>
        <td>10 / 16</td>
        <td>+0.99 pp (0.64 / 0.532)</td>
        <td>+0.75 pp</td>
        <td>+0.42 pp</td>
        <td>+0.121 (0.0850)</td>
        <td>0.1069</td>
        <td>2015(+8.4), 2014(+7.9)</td>
      </tr>
      <tr>
        <td>Pool A · ERC</td>
        <td>9 / 16</td>
        <td>11 / 16</td>
        <td>+0.46 pp (0.72 / 0.483)</td>
        <td>+0.41 pp</td>
        <td>+0.25 pp</td>
        <td>+0.054 (0.0760)</td>
        <td>0.0905</td>
        <td>2014(+3.6), 2024(+3.1)</td>
      </tr>
      <tr>
        <td>Pool C · GMV</td>
        <td>10 / 16</td>
        <td>10 / 16</td>
        <td>+0.58 pp (0.55 / 0.592)</td>
        <td>+0.55 pp</td>
        <td>+0.19 pp</td>
        <td>+0.057 (0.2464)</td>
        <td>0.2939</td>
        <td>2014(+7.4), 2016(+4.8)</td>
      </tr>
      <tr>
        <td>Pool C · ERC</td>
        <td>10 / 16</td>
        <td>11 / 16</td>
        <td>+0.33 pp (1.01 / 0.330)</td>
        <td>+0.26 pp</td>
        <td>+0.14 pp</td>
        <td>+0.025 (0.1739)</td>
        <td>0.1864</td>
        <td>2026(+2.7), 2024(+2.1)</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>基于 300 组等权合成日净收益序列测算（因跨组合分散降低合成波动，Δ夏普量级大于表5 单组合均值）；超额最高 2 年括号内单位为百分点（pp）。Pool P 逐年明细显示，ERC 仅在 4 个单边上涨/成长年份小幅跑输 EW（2017 −0.1、2019 −1.3、2020 −1.1、2025 −1.3 pp），GMV 仅额外在 2013 微弱落后 −0.1 pp（其余跑输年为 2017 −2.1、2019 −4.3、2020 −3.4、2025 −3.2 pp）。</p>

表11b 同时确立了优势的持续性与边界：在无龙头更替前视偏差的主池 Pool P 上，GMV、ERC、IV 与 MD **全部通过时间序列维度的双重显著性检验**（NW <em>p</em> = 0.015—0.039，块自助法 <em>b</em> = 63d/126d 均 <em>p</em> ≤ 0.0065）；即使硬性剔除超额最高的 2015 与 2016 两个大年，GMV 与 ERC 仍分别领先等权 **+1.97** 与 **+1.03 pp/年**，说明并非孤立年份的偶然红利。相对地，RB 的年度超额未通过时间序列检验（NW <em>p</em> = 0.379，去最佳 2 年后降至 +0.27 pp/年）；而在含事后赢家的 Pool A 及高相关行业指数池 Pool C 上，纯风险权重虽保持 9—10/16 年胜率与正超额方向，但时间序列未达 5% 显著门槛（Pool A 块自助法 <em>p</em> ≈ 0.08 为边际显著；Pool C <em>p</em> = 0.17—0.25 表明行业 ETF 轮动中风险权重的价值更多体现为降波与降回撤，而非统计显著的收益增强）。

### 2. A 股微观结构与收益来源辨析

结合表11，纯风险配置策略在紧缩熊市（2011—2013）、高波动泡沫与出清期（2014—2015）及低利率震荡红利期（2021—2026）三类周期中全面领先，仅在长达五年的单边结构性慢牛（2016—2020）中落后于被动持有。这一非对称特征对应四项互为支撑的金融经济学机理。

**非对称的波动率—收益动态。** 不同于成熟市场以「下跌急放波」为主的传统杠杆效应，A 股由于缺乏低成本个股融券机制且个人投资者交易占比长期偏高，泡沫扩张后半段常伴随成交急剧放大与双向宽幅震荡（如 2015 年上半年与 2021 年初）。以 120 日 EWMA 度量的风险优化器会在上涨尾段波动率抬升之际被动削减高拥挤标的权重，转配波动率收敛的滞涨低估板块，从而在 2014—2015 完整牛熊周期内录得相对 EW 达 +11.3 个百分点/年的超额收益。

**卖空受限与行为偏误下的低波动异象。** 已有研究表明，当投资者面临杠杆约束、难以有效做空高波动资产，且兼具博彩偏好（高估「彩票型」高波股）与相对排名锦标赛激励（落后机构在牛市中被迫追逐高 Beta 板块）时，高波动股票的长期风险调整收益乃至绝对收益往往系统性低于低波动股票<sup>[6][7]</sup>。A 股的 T+1 交易制度、涨跌停板微观结构及稀缺的融券供给在制度层面强化了这一异象，使 GMV 与 ERC 同时享有降波收益与低波因子溢价。

**几何复利的方差损耗收敛。** 由二阶泰勒展开，资产组合的长期几何复合增长率近似满足 <em>g</em> ≈ <em>μ</em> − 0.5 · <em>σ</em><sup>2</sup>。在个股平均年化波动率高达 36%—40% 的环境中，方差损耗每年侵蚀约 6.5%—8.0% 的复合收益。GMV 与 ERC 稳定压低组合年化波动率 1.0—1.6 个百分点，即便不依赖算术均值收益 <em>μ</em> 的提升，亦可在几何复利维度内生增厚长期收益并降低深跌后的回本弹性要求。

**策略的周期失效边界：单边持久趋势。** 2016—2020 年间，北向资金持续净流入叠加供给侧改革与消费升级，催生了持续五年的核心资产单边低波趋势行情。在此类高度持久且波动平缓的趋势环境中，任何周期性逆向再平衡均意味着持续减持漂移扩张的领涨资产，因而必然跑输买入持有（Pool P 中 EW 与 RB 分别落后 BH 3.5 与 4.0 个百分点/年）。然而需要指出，风险权重在该阶段依然维持了最低的最大回撤（−32.1%），并在随后 2021—2026 年风格切换中避免了 BH 高位集中暴露引发的长期停滞（BH 年化骤降至 0.3%，最大回撤 −40.9%）。

---

## 七、跨池迁移性、研究局限与实践启示

### 1. 跨标的池一致性与前视偏差定量分解

图6 汇总了 7 个独立标的池（累计 235,200 次主池回测）中各策略相对同池 EW 的 Δ净夏普比、行业刀切法 <em>t</em> 值及 7 池 Friedman 平均秩。

![跨 7 个独立标的池的 Δ净夏普与排名一致性矩阵](/photos/经济/a-share-rebalancing-multifactor-study/fig6_cross_pool_matrix.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图6 跨 7 个独立标的池的 Δ净夏普比（分设个股池与行业指数池独立色标，* <em>p</em><sub>Holm</sub> &lt; 0.05，** <em>p</em><sub>Holm</sub> &lt; 0.01）与 7 池 Friedman 平均秩及全距</p>

横向检验呈现三点稳健证据。第一，**四层策略排序在全部 7 个独立宇宙中未发生一次根本性反转**：7 池净夏普平均秩依次为 GMV（2.29）、ERC（3.10）、IV（3.43）、MD（3.66）、RB（4.15）、EW（5.26）与 MSR（6.12）。即使在覆盖 2008 年股灾（全A最大回撤 −71.8%）的 18.84 年超长周期 C_long 上，上述结构依然成立。第二，**结论对极端重组与借壳个股高度稳健**：在同时剔除盐湖股份（311 日停牌）与分众传媒（2015 年借壳七喜控股，2010 年底原壳股市值约 19.5 亿元）的 P_clean 池中，GMV 仍以 10.14%（<em>SR</em> = 0.364，相对 EW Δ年化 +2.02 个百分点，<em>t</em><sub>JK</sub> = 2.78, <em>p</em><sub>Holm</sub> = 0.040）领跑，ERC 与 IV 的 Δ净夏普 <em>t</em> 值分别为 4.57 与 4.71（<em>p</em><sub>Holm</sub> = 0.0005 与 0.0004，胜率均为 99.0%）。第三，**定量比较 Pool A 与 Pool P 揭示了前视偏差的非对称影响**：16 年间 11/30 个行业发生龙头更替，这一事后信息分别给 MSR、EW 与 BH 的年化收益率虚增了 +3.12、+2.94 与 +2.54 个百分点，但仅给 GMV 虚增了 +1.54 个百分点。换言之，**在缺乏未来信息的真实历史组合（Pool P）中，风险权重相对 EW 的超额优势反而显著扩大**（GMV 由 +0.84 扩大至 +2.23 个百分点，<em>t</em><sub>JK</sub> 由 1.07 升至 3.15）。其内在原因在于，行业王座更替过程中被淘汰的旧龙头（如中国铝业、万科 A、华能国际、中国国航等）往往伴随长期波动率抬升与趋势弱化，风险权重在客观上充当了「自动减配衰退龙头」的缓冲机制。

### 2. 补充稳健性：纳入新经济龙头的近十年当代对照池

由于主实验要求 2008 年底前上市以满足 500 日预热期，2009 年后上市的当代核心成长龙头被整体排除。为检验「老股门槛」对结论的影响，表12a 按**2026 年市值第 1 名**放宽上市时间限制，构建 `Pool_N16`（2016—2026，29/31 行业，新增/替换中际旭创、比亚迪、美的集团、海康威视、长江电力等 9 位龙头）、`Pool_N19`（2019-07—2026-12，完整 31/31 行业，进一步纳入电子·工业富联、电力设备·宁德时代、医药·药明康德、传媒·世纪华通等，共替换/新增 15 位龙头）与 `Pool_N21`（2021—2026，31/31 行业，避开 2019—2020 成长主升浪），并与同区间老股池 `Pool A`、`Pool P` 并列对照。

<p class="tbl-title">表12a　含新经济龙头当代池与同区间老股池对比（季度再平衡，<em>L</em> = 120 及回看窗口对比，[5%, 50%]）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>标的池（样本期 / 行业数）</th>
        <th>BH</th>
        <th>EW<br/>(年化 / 波动 / 夏普)</th>
        <th>GMV<br/>(年化 / 波动 / 夏普)</th>
        <th>ERC<br/>(年化 / 波动 / 夏普)</th>
        <th>MD<br/>(年化 / 夏普)</th>
        <th>RB<br/>(年化 / 夏普)</th>
        <th>MSR<br/>(年化 / 回撤 / 夏普)</th>
        <th>GMV 窗口夏普<br/>60→120→250→500d</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Pool_N16（2016—26 / 29）</td>
        <td>15.78%</td>
        <td>16.82% / 22.6% / 0.655</td>
        <td>14.80% / <strong>20.2%</strong> / 0.648</td>
        <td>15.80% / 20.8% / <strong>0.672</strong></td>
        <td>16.14% / <strong>0.682</strong></td>
        <td>14.56% / 0.605</td>
        <td>18.23% / −40.9% / 0.605</td>
        <td>.642→.648→.662→<strong>.680</strong></td>
      </tr>
      <tr>
        <td>Pool A 老池（2016—26 / 30）</td>
        <td>10.61%</td>
        <td>11.18% / 21.9% / 0.425</td>
        <td><strong>11.64%</strong> / <strong>20.4%</strong> / <strong>0.485</strong></td>
        <td>11.58% / 20.7% / 0.473</td>
        <td>11.43% / 0.461</td>
        <td>10.55% / 0.418</td>
        <td>11.78% / −41.3% / 0.379</td>
        <td>.474→.485→.484→<strong>.498</strong></td>
      </tr>
      <tr class="mid-rule">
        <td>Pool_N19（2019.7—26 / 31）</td>
        <td>16.13%</td>
        <td>18.92% / 22.9% / 0.735</td>
        <td>14.99% / <strong>19.9%</strong> / 0.662</td>
        <td>17.20% / 20.6% / <strong>0.745</strong></td>
        <td>17.45% / <strong>0.746</strong></td>
        <td>15.63% / 0.658</td>
        <td>20.82% / −39.2% / 0.672</td>
        <td>.648→.662（预热限）</td>
      </tr>
      <tr>
        <td>Pool A 老池（2019.7—26 / 30）</td>
        <td>10.68%</td>
        <td>11.56% / 21.3% / 0.451</td>
        <td>11.27% / <strong>19.8%</strong> / 0.478</td>
        <td>11.69% / 20.0% / <strong>0.493</strong></td>
        <td>11.57% / 0.478</td>
        <td>11.15% / 0.459</td>
        <td>11.23% / −37.3% / 0.355</td>
        <td>.472→.478（预热限）</td>
      </tr>
      <tr>
        <td>Pool P 老池（2019.7—26 / 30）</td>
        <td>6.93%</td>
        <td>7.80% / 23.2% / 0.248</td>
        <td><strong>9.35%</strong> / <strong>22.1%</strong> / <strong>0.345</strong></td>
        <td>8.82% / 22.1% / 0.314</td>
        <td>8.77% / 0.290</td>
        <td>7.86% / 0.277</td>
        <td>8.21% / −40.0% / 0.196</td>
        <td>.345→.345（预热限）</td>
      </tr>
      <tr class="mid-rule">
        <td>Pool_N21（2021—26 / 31）</td>
        <td>11.73%</td>
        <td>13.06% / 22.1% / 0.501</td>
        <td>13.58% / <strong>19.4%</strong> / <strong>0.632</strong></td>
        <td>13.30% / 19.9% / 0.592</td>
        <td><strong>13.60%</strong> / 0.598</td>
        <td>12.81% / 0.557</td>
        <td>12.86% / −38.9% / 0.394</td>
        <td>.623→.632→.648→<strong>.661</strong></td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>Pool_N16/N19/N21 均按 2026 年末市值事后入选，隐含极强的新兴超级赢家前视偏差（同期全 A 年化仅 4.33%、5.80% 与 2.85%，Pool_N19 的 EW 年化高达 18.92%，较同区间无前视 Pool P 高出 11.12 个百分点/年）。IV 表现与 ERC 高度接近：三个新经济池净夏普比分别为 0.661、0.738 与 0.583，同样全部高于 EW。</p>

表12a 带来两项对实盘极为关键的边界修正。第一，**当组合内事后包含大量高波动十倍成长赢家（如中际旭创、宁德时代、工业富联）并覆盖 2019—2020 成长主升浪时，激进的 GMV 会因大幅压低高波权重而付出 −2.02 至 −3.93 pp/年的绝对收益「卖飞代价」**（Pool_N19 夏普比 0.662 低于 EW 的 0.735）；一旦剔除该主升浪（Pool_N21），GMV 立即恢复 +0.51 pp 收益与 +0.132 夏普领先（胜率 80.3%）。相比之下，**ERC、IV 与 MD 的净夏普比在全部 3 个新经济池中依然 100% 高于 EW**（连同前文 7 个基础池合计 **10/10 胜出**），且均降低波动 1.9—2.3 个百分点、收窄回撤 2.7—3.4 个百分点；而默认 120d 的 RB 在 Pool_N16（胜率 30.0%）与 Pool_N19（胜率 26.7%）中均明显落后。第二，**进入 2016—2026 近十年后，无论新经济池还是老股池 Pool A，纯风险权重的最优回看窗口均已由全样本的 120 交易日单调右移至 250—500 交易日**（Pool_N16 的 GMV 由 0.642 升至 0.680，Pool A 老池由 0.474 升至 0.498，Pool_N21 由 0.623 升至 0.661）。这说明全样本 120d 占优很大程度上受益于 2014—2015 杠杆牛熊的剧烈短周期波动切换；随着 2016 年后 A 股机构化加深与风格周期拉长，更平滑的 250—500 日窗口已在近期数据中展现出更高的性价比（而 ERC 跨窗口极差仍 ≤ 0.015 夏普，对窗口选择最不敏感）。

### 3. 结构演进背景下的纵向可迁移性评估

面向未来，随着中国经济步入低利率常态化区间、ETF 与保险资金推动投资者结构持续机构化、退市与再融资监管趋严，以及红利低波风格自身拥挤度抬升，历史 15—19 年的实证发现并非具有同等的前瞻外推强度。表12 按底层机理属性对各项结论的纵向可迁移性进行分级评估。

<p class="tbl-title">表12　核心实证结论面向未来 A 股市场的纵向可迁移性评估</p>
<div class="acad-tbl-wrap">
  <table class="three-line narrow">
    <thead>
      <tr>
        <th class="wrap">实证结论</th>
        <th class="tc">可迁移性</th>
        <th class="wrap">理论留存逻辑与潜在失效条件</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="wrap">规避以样本均值直接驱动的 MSR 优化</td>
        <td class="tc">极高</td>
        <td class="wrap">源自预期收益估计误差远高于协方差误差的数理统计规律<sup>[2][3]</sup>，跨国市场普遍成立，不随制度演进消失。</td>
      </tr>
      <tr>
        <td class="wrap">跨低相关行业分散（5—7 行业）与季/半年再平衡</td>
        <td class="tc">高</td>
        <td class="wrap">源自 Fernholz–Shay 几何复利与方差损耗<sup>[1]</sup>。若未来机构化压低个股波动率（如由 36% 降至 26%），红利绝对幅度将相应收敛，但方向仍稳健为正。</td>
      </tr>
      <tr>
        <td class="wrap">GMV / ERC / IV 的降波与风险调整收益优势</td>
        <td class="tc">中高</td>
        <td class="wrap">波动率聚集性具普适特征，降波效应（−1.0 至 −1.6 pp）外推可靠；但需注意低波股估值拥挤度对短期夏普比的扰动。</td>
      </tr>
      <tr>
        <td class="wrap">GMV 相对 EW 高达约 +2 pp/年的绝对收益差</td>
        <td class="tc">中（预期收敛）</td>
        <td class="wrap">2021—2026 年绝对收益叠加了无风险利率下行带来的红利估值重估。若未来进入利率上行叠加科技成长单边牛市，GMV 可能连续数年跑输 EW 与 BH。</td>
      </tr>
      <tr>
        <td class="wrap">风险权重 <em>L</em> = 120d 相对 250—500d 的领先</td>
        <td class="tc">中低（已发生右移）</td>
        <td class="wrap">全样本 120d 占优显著受 2014—2015 剧烈波动周期拉动；表12a 显示 2016—2026 近十年无论新老龙头池均已右移至 250—500d。ERC/IV 对窗口极不敏感，参数风险最低。</td>
      </tr>
      <tr>
        <td class="wrap">RB 策略（40—60d）的短期跨行业逆向倾斜</td>
        <td class="tc">中低（有条件）</td>
        <td class="wrap">依赖短期情绪过度反应及组合内无永久性基本面恶化标的。在退市常态化与产业加速出清背景下，缺乏基本面过滤的机械逆向风险上升。</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>纵向评级综合考虑了跨市场学术文献共识、宏观利率周期暴露以及交易拥挤度敏感性。</p>

### 4. 研究局限与实践启示

本文存在五项边界局限需在解读结论时予以保留。第一，**静态老股池与新经济 IPO 排除偏差**：Pool P 系从存活至 2026 年的 105 只 2008 年前上市老股中回溯 2010 年底市值构建，且 16 年间未做逐年动态换龙头；一方面存在极低比例的残余退市偏差，另一方面电子板块及宁德时代、比亚迪、药明康德等 2009 年后上市的高弹性新经济龙头未能进入全样本（表12a 的事后当代池虽已补充验证并揭示了 GMV 在成长牛股池中的绝对收益代价，但仍受限于缺乏逐年全市场历史行业分类与无前视动态 PIT 重排）。第二，**单条宏观时间序列约束**：行业留一刀切法控制的是截面股票重叠，表11b 的块自助法虽在 Pool P 上通过了时间序列检验，但 Pool A 仅边际显著、行业指数池 Pool C 未达 5% 显著水平，且归因讨论尚未接入 CH-3/CH-4 或 FF5 等正式多因子定价回归以分离红利/价值因子暴露。第三，**涨跌停板流动性约束**：回测冻结了停牌日仓位，但未对极端行情下「一字涨跌停无法按收盘价成交」作顺延撮合；不过大盘龙头在季/半年首个交易日遭遇全天封板的比例极低，且单边 50 bps 压力测试提供了充足缓冲。第四，**税收与现金流简化**：全收益复权序列隐含分红免税再投资，未计入持股不满一年的差异化红利税（低换手策略 ERC/IV 底仓多数持股逾年，受影响较小）。第五，**全仓静态资产类别假定**：本文聚焦纯权益组合内部权重配置，未引入权益整体估值择时或股债大类轮动。

在上述边界内，针对本站[《A股投研与组合工作台》](/economics/a-share-quant-workbench)「3. 自选组合」的实际应用，可归纳出三项稳健配置原则：（1）**以选股与低相关分散为先决条件**，优先构建 5—7 个不同申万一级行业、平均两两相关系数低于 0.40 的标的篮子，比较不同回看窗口时建议保持默认的「同起点对比」模式；（2）**以 ERC 作为全天候默认配置（兼顾成长弹性与 10/10 池夏普胜率）、以 GMV（工作台「最小波动」）作为防御/稳健池配置**，配合**季度或半年度再平衡**，回看窗口建议设定于 **250 交易日**附近（若预期重演高波动剧烈切换可取 120—250 日；行业指数池 GMV 建议 250—500 日），并保留 **5%—10% 单股最低持仓下限**以降低在成长牛股上「卖飞」的代价；（3）**谨慎使用 RB 与 MSR**——默认 120 日 RB 在宽池时间序列与近十年新经济池中均未稳定跑赢等权，仅当篮子内全部个股均经严格基本面筛选、长期盈利韧性可靠时，再考虑启用短窗（40—60 交易日）与温和强度（<em>γ</em> = 0.5）的 RB 倾斜；MSR 则不宜直接作为实盘样本外调仓指令。

---

## 八、结论

本文以 A 股跨行业龙头为研究对象，在严格消除起跑线偏移、修正停牌零收益伪低波偏误并控制组合重叠聚类相关性的前提下，完成了逾 40 万次（含 302,400 次五因子主析因）样本外日频全收益回测，得出以下核心结论：

第一，在决定长期投资结果的因素排序中，**选股差异居于主导地位**（占总方差 58%–76%）；锁定标的组合后，**权重配置方案是决定风险调整收益与波动率的首要可调杠杆**（占净夏普组内方差 23.2%–42.2%），再平衡周期居次，而回看窗口主效应微弱（仅占 0.11%–0.57%），表现为典型的二阶宽高原参数。

第二，动态调仓在 A 股跨行业龙头组合中**具有稳健且显著的统计有效性**，其收益可拆解为三层：一是定期再平衡本身带来的 **Fernholz–Shay 几何分散红利**（个股池 +1.74 至 +2.73 个百分点/年）；二是静态低波权重倾斜贡献的**波动率压降**（与 +0.12 至 +0.47 pp/年温和收益）；三是纯风险权重**滚动动态调权**贡献的核心超额收益（Pool P 上 GMV/ERC/IV 分别跑赢自身全期静态平均权重 +2.65、+1.29 与 +1.29 pp/年，占相对等权超额的 84%—91%）。在主池 Pool P 上，GMV（工作台「最小波动」）、ERC 与 IV 均同时通过截面刀切法与时间序列块自助法检验（<em>p</em> ≤ 0.004），剔除最佳 2 年后仍领先等权 +0.92 至 +1.97 pp/年。在纳入 15 位新经济龙头的 2016/2019—2026 事后当代池中，GMV 虽仍最低波动但绝对收益让位于等权（−2.02 至 −3.93 pp/年），唯有 **ERC、IV 与 MD 在全部 10 个基础与新经济池的夏普比上实现 10/10 胜出等权**。RB 的宽池超额主要源于 1/<em>σ</em> 底仓且时间序列不显著；依赖样本均值的 MSR 在全部主池显著垫底（动态择权净亏损 −2.11 pp/年）。

第三，回看窗口不存在脱离策略、资产层级与市场阶段的单一最优值：2011—2026 全样本一线老龙头纯风险配置方案在 **120 交易日**（90—180 日高原）表现最佳，但进入 **2016—2026 近十年（无论新老龙头池）均已右移至 250—500 交易日**；逆向乖离策略在全部基础池均于 **40—60 交易日**单调占优；行业指数池 GMV 则在 **250—500 交易日**单调改善（小维线性收缩检验确认其主要源于更长的行业相关性持续期而非矩阵病态求逆）。再平衡频率以**季度至半年度**综合表现最优。

第四，A 股「赶顶放波」的非对称波动动态、卖空约束下的低波动异象以及长期龙头更替中的自动减配机制共同解释了风险权重的历史超额。面向未来，规避 MSR、保持低相关分散与季/半年再平衡以及依托风险权重降低组合波动具备高度可迁移性，但对其绝对收益超额幅度的长期预期需充分计入宏观利率周期变化与低波赛道拥挤度。

---

## 附录：核心标的池行业代表股对照

附表1 列出本文两个核心 30 行业龙头池（Pool A 与 Pool P）的全部申万一级行业代表股。2010 年底至 2026 年间，19 个行业维持同一市值龙头，11 个行业发生龙头更替。

<p class="tbl-title">附表1　Pool A（2026 Top-1）与 Pool P（2010-12-31 PIT Top-1）行业代表股对照</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th>申万一级</th>
        <th class="tl">Pool A（2026）</th>
        <th class="tl">Pool P（2010 PIT）</th>
        <th class="tc">状态</th>
        <th class="tl">申万一级</th>
        <th class="tl">Pool A（2026）</th>
        <th class="tl">Pool P（2010 PIT）</th>
        <th class="tc">状态</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>银行</td><td class="tl">工商银行 (601398)</td><td class="tl">工商银行 (601398)</td><td class="tc">一致</td>
        <td class="tl">钢铁</td><td class="tl">宝钢股份 (600019)</td><td class="tl">宝钢股份 (600019)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>石油石化</td><td class="tl">中国石油 (601857)</td><td class="tl">中国石油 (601857)</td><td class="tc">一致</td>
        <td class="tl">公用事业</td><td class="tl">国投电力 (600886)</td><td class="tl">华能国际 (600011)</td><td class="tc">更替</td>
      </tr>
      <tr>
        <td>食品饮料</td><td class="tl">贵州茅台 (600519)</td><td class="tl">贵州茅台 (600519)</td><td class="tc">一致</td>
        <td class="tl">建筑材料</td><td class="tl">中国巨石 (600176)</td><td class="tl">海螺水泥 (600585)</td><td class="tc">更替</td>
      </tr>
      <tr>
        <td>煤炭</td><td class="tl">中国神华 (601088)</td><td class="tl">中国神华 (601088)</td><td class="tc">一致</td>
        <td class="tl">建筑装饰</td><td class="tl">中国中铁 (601390)</td><td class="tl">中国中铁 (601390)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>非银金融</td><td class="tl">中国人寿 (601628)</td><td class="tl">中国人寿 (601628)</td><td class="tc">一致</td>
        <td class="tl">计算机</td><td class="tl">科大讯飞 (002230)</td><td class="tl">科大讯飞 (002230)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>有色金属</td><td class="tl">紫金矿业 (601899)</td><td class="tl">中国铝业 (601600)</td><td class="tc">更替</td>
        <td class="tl">传媒<sup>†</sup></td><td class="tl">分众传媒 (002027)</td><td class="tl">分众传媒 (002027)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>医药生物</td><td class="tl">恒瑞医药 (600276)</td><td class="tl">恒瑞医药 (600276)</td><td class="tc">一致</td>
        <td class="tl">商贸零售</td><td class="tl">小商品城 (600415)</td><td class="tl">小商品城 (600415)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>国防军工</td><td class="tl">中国船舶 (600150)</td><td class="tl">中国船舶 (600150)</td><td class="tc">一致</td>
        <td class="tl">综合</td><td class="tl">东阳光 (600673)</td><td class="tl">东阳光 (600673)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>交通运输</td><td class="tl">中远海控 (601919)</td><td class="tl">中国国航 (601111)</td><td class="tc">更替</td>
        <td class="tl">房地产</td><td class="tl">保利发展 (600048)</td><td class="tl">万科 A (000002)</td><td class="tc">更替</td>
      </tr>
      <tr>
        <td>基础化工<sup>†</sup></td><td class="tl">万华化学 (600309)</td><td class="tl">盐湖股份 (000792)</td><td class="tc">更替</td>
        <td class="tl">纺织服饰</td><td class="tl">雅戈尔 (600177)</td><td class="tl">雅戈尔 (600177)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>家用电器</td><td class="tl">格力电器 (000651)</td><td class="tl">格力电器 (000651)</td><td class="tc">一致</td>
        <td class="tl">轻工制造</td><td class="tl">太阳纸业 (002078)</td><td class="tl">太阳纸业 (002078)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>电力设备</td><td class="tl">国电南瑞 (600406)</td><td class="tl">东方电气 (600875)</td><td class="tc">更替</td>
        <td class="tl">农林牧渔</td><td class="tl">新希望 (000876)</td><td class="tl">北大荒 (600598)</td><td class="tc">更替</td>
      </tr>
      <tr>
        <td>机械设备</td><td class="tl">中国中车 (601766)</td><td class="tl">三一重工 (600031)</td><td class="tc">更替</td>
        <td class="tl">环保</td><td class="tl">瀚蓝环境 (600323)</td><td class="tl">首创环保 (600008)</td><td class="tc">更替</td>
      </tr>
      <tr>
        <td>汽车</td><td class="tl">潍柴动力 (000338)</td><td class="tl">上汽集团 (600104)</td><td class="tc">更替</td>
        <td class="tl">社会服务</td><td class="tl">锦江酒店 (600754)</td><td class="tl">锦江酒店 (600754)</td><td class="tc">一致</td>
      </tr>
      <tr>
        <td>通信</td><td class="tl">中国联通 (600050)</td><td class="tl">中国联通 (600050)</td><td class="tc">一致</td>
        <td class="tl">美容护理</td><td class="tl">上海家化 (600315)</td><td class="tl">上海家化 (600315)</td><td class="tc">一致</td>
      </tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>标 † 的两个行业在稳健性纯净池 P_clean 中予以剔除（盐湖股份 2020—2021 年破产重整连续停牌 311 个交易日；分众传媒于 2015 年借壳七喜控股上市）。</p>

---

### 参考文献

<div class="acad-ref">

[1] Fernholz, R., &amp; Shay, B. (1982). Stochastic portfolio theory and stock market equilibrium. *Journal of Finance*, 37(2), 615–624.

[2] Michaud, R. O. (1989). The Markowitz optimization enigma: Is "optimized" optimal? *Financial Analysts Journal*, 45(1), 31–42.

[3] DeMiguel, V., Garlappi, L., &amp; Uppal, R. (2009). Optimal versus naive diversification: How inefficient is the 1/<em>N</em> portfolio strategy? *Review of Financial Studies*, 22(5), 1915–1953.

[4] Maillard, S., Roncalli, T., &amp; Teïletche, J. (2010). The properties of equally weighted risk contribution portfolios. *Journal of Portfolio Management*, 36(4), 60–70.

[5] Choueifaty, Y., &amp; Coignard, Y. (2008). Toward maximum diversification. *Journal of Portfolio Management*, 35(1), 40–51.

[6] Baker, M., Bradley, B., &amp; Wurgler, J. (2011). Benchmarks as limits to arbitrage: Understanding the low-volatility anomaly. *Financial Analysts Journal*, 67(1), 40–54.

[7] Frazzini, A., &amp; Pedersen, L. H. (2014). Betting against beta. *Journal of Financial Economics*, 111(1), 1–25.

[8] Ledoit, O., &amp; Wolf, M. (2004). Honey, I shrunk the sample covariance matrix. *Journal of Portfolio Management*, 30(4), 110–119.

</div>
