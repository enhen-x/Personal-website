---
title: A股行业内基本面因子的阶次分化、披露日错觉与领先—滞后结构：基于全收益与精确首次披露日的实证研究
date: 2026-12-11
description: 基于本站自有 A 股全收益与财务数据库，跨 31 个申万一级行业均匀随机抽样 799 只个股（2010Q1—2026Q3，37,555 个公司-季度，98.4% 精确还原单日首次披露日），系统检验 0 阶水平、1 阶变动、2 阶加速及估值/现金流因子的领先—滞后谱系、真实可交易漂移、跨期限锚定演变与分行业异质性。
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
    font-size: 0.78rem !important;
    line-height: 1.48 !important;
    font-variant-numeric: tabular-nums;
    margin: 0 !important;
  }
  .entry-content table.three-line.narrow {
    min-width: 460px;
  }
  .entry-content table.three-line.compact {
    font-size: 0.71rem !important;
    line-height: 1.38 !important;
  }
  .entry-content table.three-line th,
  .entry-content table.three-line td {
    width: auto !important;
    padding: 0.44rem 0.50rem !important;
    text-align: right !important;
    vertical-align: middle !important;
    white-space: nowrap;
    border: 0 !important;
    background: transparent !important;
    color: #1f2937;
    word-break: normal !important;
  }
  .entry-content table.three-line.compact th,
  .entry-content table.three-line.compact td {
    padding: 0.33rem 0.34rem !important;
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
    min-width: 145px;
    vertical-align: top !important;
  }
  .entry-content table.three-line thead th {
    background: #ffffff !important;
    color: #111827 !important;
    font-weight: 700 !important;
    font-size: 0.73rem !important;
    border-bottom: 0.9px solid #1f2937 !important;
    padding-top: 0.52rem !important;
    padding-bottom: 0.48rem !important;
  }
  .entry-content table.three-line.compact thead th {
    font-size: 0.68rem !important;
  }
  .entry-content table.three-line tr.mid-rule td {
    border-top: 0.65px solid #9ca3af !important;
  }
  .entry-content table.three-line tr.panel-row td {
    border-top: 0.65px solid #9ca3af !important;
    border-bottom: 0.5px solid #d1d5db !important;
    padding-top: 0.46rem !important;
    padding-bottom: 0.34rem !important;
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
    font-size: 0.93rem;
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
    font-size: 0.85rem;
    color: #4b5563;
    font-variant-numeric: tabular-nums;
  }
  .acad-ref p {
    font-size: 0.89rem !important;
    line-height: 1.78 !important;
    padding-left: 2rem;
    text-indent: -2rem;
    color: #374151;
    margin-top: 0.65rem !important;
  }
</style>

> <strong>摘要：</strong> 作为前文<a href="/economics/a-share-rebalancing-multifactor-study">《动态再平衡与风险权重配置的有效性检验》</a>的姊妹篇，本文聚焦「资产配置之前」的核心前置问题——<strong>在各个行业内部，究竟是哪一阶次的财务基本面因子驱动个股全收益分化？市场对这些信息究竟是提前抢跑（lead）、同步计价，还是在公告后持续滞后漂移（lag / PEAD）？</strong> 基于本站<a href="/economics/a-share-quant-workbench">《A股投研与组合工作台》</a>同源数据库，本文以固定随机种子在全部 31 个申万 2021 一级行业内均匀随机抽样（每行业上限 26 只、保留并标记 28 只 ST 股以规避事后龙头选择偏差），得到 799 只匹配个股、2010Q1—2026Q3 共 67 个季度（37,555 个公司-季度）的面板样本，并通过后复权因子闭式反推精确重构历史未复权价、时点总市值与股息率（519 只 2008 年后上市次新股首日反推复权因子中位数为 <strong>1.0000</strong>）。在数据审计中，本文识别并修复了底层财报库 81.2% 原始 <code>report_date</code> 被次年同期比较列覆盖的问题——利用上一年比较列 <code>raw_report_date(t−4)</code> 精确还原了 <strong>36,958 / 37,555（98.4%）</strong> 个样本的单日首次披露日，使 <code>dROE</code> 公告当日（<em>τ</em> = 0）行业内 Rank IC 由 +9.94% 锐化至 <strong>+13.01%</strong>（<em>ddROE</em> 由 +8.30% 锐化至 <strong>+11.60%</strong>）。结合 Newey–West 稳健推断与 Benjamini–Hochberg 错误发现率（FDR）校正，本文围绕 41 项 0 阶水平、1 阶变动、2 阶加速及估值/现金流因子得到六项核心发现：（1）<strong>显著的阶次相位分离</strong>：在精确首次披露日视角下，公告窗 [−1, +1] 爆发的「意外信息占比」随差分阶次单调跃升——0 阶 <code>ROE_L</code> 仅为 <strong>15.1%</strong>（事前已提前计价 77.8%，公告后 [+2, +20] 跌至 −2.77% 呈「见光死」），1 阶 <code>dROE</code> 升至 <strong>28.9%</strong>（事前 57.3%，公告窗 +14.58%，<em>t</em> = +10.5），2 阶环比加速 <code>ddROE</code> 高达 <strong>56.5%</strong>（事前仅 25.5%，<em>τ</em> = −1 仅 +0.54% 而 <em>τ</em> = 0 暴冲至 +11.60%）；相反，应计项 <code>ACC_L</code> 有 <strong>64.8%</strong> 的负向定价发生在公告之后，印证 Sloan (1996) 的现金流质量消化滞后假说。（2）<strong>披露日错觉与真实可交易漂移</strong>：按报告期末对齐时 <code>dROE</code> 在 <em>k</em> = +1 呈现 +15.40% 的惊人相关，但其中约 69% 属于财报于次季披露的前视错觉；剔除披露窗后，严格事后 [+2, +60] 仍留存 <strong>+4.75%</strong>（<em>t</em> = +4.2，<em>q</em> = 0.001）的真实 PEAD（避开涨停延后至 [+3, +60] 仍为 +4.55%），且与季度盈余自相关符号结构（<em>ρ</em><sub>1</sub> = +0.301，<em>ρ</em><sub>2</sub> = +0.191，<em>ρ</em><sub>4</sub> = −0.185）吻合；分季度看，一季报 PEAD 最强（<code>dROE</code> +9.5%，<em>t</em> = +5.4），而 39.8% 的年报与一季报在 3 日内叠期披露，削弱了年报独立冲击。（3）<strong>法定财报日可交易回测中，1 阶变动独占鳌头</strong>：在 4/30、8/31、10/31 严格事后调仓（50 期，2010-05-04 至 2026-11-02，双边 30 bps 交易成本）下，单独使用 0 阶 <code>ROE_L</code>（IC = +0.46%，扣费多空 −1.12%/年）与 <code>GPA_L</code>（+0.58%，−1.54%/年）在全样本失效；1 阶变动全面显著且严格单调，<code>SUE_ROE</code> 等权扣费多空达 <strong>+10.71%/年</strong>（<em>t</em> = +7.3，净夏普 1.19，最大回撤 −6.1%，市值加权净年化 +10.67%），1 阶复合组合达 <strong>+11.16%/年</strong>（净夏普 1.21）；低应计（做多 Q1 做空 Q5 扣费 <strong>+4.74%/年</strong>）与经营现金流（<code>OCFA_L</code> 净年化 +3.41%）同样稳健有效。剔除最小 30% 壳市值股后（Liu, Stambaugh, &amp; Yuan, 2019），小盘效应由 −7.38% 归零至 −1.16%（<em>t</em> = −0.5），同时估值与股息因子爆发（<code>EP</code> IC 由 +4.37% 跃升至 <strong>+8.33%</strong>，全维复合组合 IC 达 <strong>+8.52%</strong>、净年化 <strong>+9.80%</strong>）。（4）<strong>2 阶加速的独立增量有限且换手高昂</strong>：<code>ddROE</code>/<code>ddROA</code>/<code>ddGPA</code> 单因子可交易收益显著（扣费 +4.11% 至 +6.00%/年），且在公告后首月 [+2, +20] 反应快于 1 阶（<code>ddROE</code> +2.46%，<em>t</em> = +3.4 vs <code>dROE</code> +0.82%），但年化双边换手高达 ~490%；Fama–MacBeth 多元回归显示，控制 <code>dROE</code> 与 <code>dRevA</code> 后，2 阶加速在 60 日 PEAD（<em>β</em> = −0.12，<em>t</em> = −0.7）与全样本法定调仓（<em>β</em> = +0.26，<em>t</em> = +1.4）中被基本吸收，仅在非金融样本法定调仓（<em>β</em> = +0.37，<em>t</em> = +2.1）及持续盈利低波子样本（He &amp; Narayanamoorthy, 2020；<code>ddROE</code> IC 升至 +3.99%，<code>ddRevA</code> 升至 +4.84%）中保留独立增量。（5）<strong>「短期投票机，长期称重机」</strong>：持有期由 1 季度拉长至 5 年，基本面对行业内同期全收益的调整后 <em>R</em><sup>2</sup> 由 <strong>6.75% 跃升至 30.68%</strong>（累计利润增量 IC 达 +44.10%，区间均值 ROE 达 +34.52%），但严格前瞻预测主导权完全轮换——1 季度看 1 阶变动（+4.60%）与估值，5 年期则由期初 <code>BM</code>（+20.04%）、<code>EP</code>（+12.58%）、<code>DY</code>（+12.25%）、低应计 <code>ACC_L</code>（−8.89%）与克制扩产 <code>AG</code>（−8.59%）全面接管。（6）<strong>行业异质性与时代效率跃迁</strong>：31 个行业中 26 个行业 <code>dROE</code> 呈正向 PEAD、31 个行业法定可交易 IC 全部为正；大金融与公用基建偏重估值股息，大消费（尤以食品饮料 <code>ACC_L</code> = −14.5% 为甚）高度敏感于应计质量与营收变动，TMT 科技 3 年期营收锚（+42.9%）高于 ROE 锚（+31.8%），上游资源与中游制造周期拐点弹性突出。跨时代对比揭示 2018—2026 年机构化与量化资金使公告窗 [−1, +1] 定价效率翻倍（<code>dROE</code> +9.66% → <strong>+19.08%</strong>，<code>ddROE</code> +6.18% → <strong>+16.06%</strong>），1 阶 PEAD 压缩约 58% 但仍显著（+7.72% → <strong>+3.27%</strong>，<em>t</em> = +3.0），2 阶加速事后漂移趋于衰减（+4.00% → +1.07%，<em>t</em> = +1.3），而应计质量（−1.29% → <strong>−3.55%</strong>，<em>t</em> = −6.6）、价值与高股息反而显著强化。最后，对 Hou (2007) 行业内龙头→小盘扩散假说的检验在季频（<em>β</em> = −0.0015，<em>p</em> = 0.949）与 20 日月频（<em>β</em> = +0.0232，<em>p</em> = 0.198）均未获统计显著支持，本文亦如实报告并讨论其实务启示与研究局限。
>
> <strong>关键词：</strong> 行业内因子；一阶与二阶财务因子；盈余公告后漂移（PEAD）；领先—滞后结构；精确披露日还原；全收益回测；A股市场

---

## 一、引言

在前文<a href="/economics/a-share-rebalancing-multifactor-study">《动态再平衡与风险权重配置的有效性检验》</a>中，两级多因素方差分解给出了一个令人警醒的量化基准：在 3 至 7 只跨行业股票组合的全部绩效方差中，<strong>选股差异（标的池内组合间方差）占比高达 58%–76%</strong>，而风险权重优化与定期再平衡的作用，是在「选定标的之后」稳健地收敛波动并收割再平衡红利。换言之，一个完整的自下而上投研框架必须回答其前半段问题：<strong>在剥离了行业 β 之后，同一申万一级行业内部，究竟是哪些财务基本面特征区分了长期赢家与输家？这些特征在时间轴上究竟领先于股价、同步于股价，还是滞后于股价？</strong>

围绕会计信息与股票收益的领先—滞后关系，过去近六十年的国际实证会计与资产定价文献已形成四条高度清晰的演进脉络：

第一，<strong>「价格领先盈余」与静态水平因子的定价效率</strong>。Ball &amp; Brown (1968)<sup>[1]</sup> 在开创性研究中指出，年度盈余变动所包含的绝大部分价值相关信息（约 85%–90%）在年报正式发布之前已被股价逐步吸收。Kothari &amp; Sloan (1992)<sup>[3]</sup> 与 Collins 等 (1994)<sup>[4]</sup> 进一步证明，由于会计确认遵循权责发生制与稳健性原则，股票价格往往领先会计盈余 1 至 3 个年/季度，从而造成同期收益—盈余回归斜率（ERC）与 <em>R</em><sup>2</sup> 在短窗口显著偏低、但随检验窗口拉长而大幅攀升。与之相对，Novy-Marx (2013)<sup>[12]</sup>、Fama &amp; French (2015)<sup>[13]</sup> 与 Asness 等 (2019)<sup>[17]</sup> 发现美股横截面中毛利资产比（<em>GP/A</em>）、营业盈利能力（<em>RMW</em>）与综合质量（<em>QMJ</em>）等 <strong>0 阶静态盈利水平</strong>仍具显著正溢价；然而，Ball 等 (2016)<sup>[14]</sup> 与 Sloan (1996)<sup>[5]</sup> 强调，静态利润中真正具备持续性与前瞻预测力的是<strong>现金流成分</strong>而非容易被操纵或反转的<strong>应计项（accruals）</strong>。

第二，<strong>1 阶变动因子与盈余公告后漂移（PEAD）</strong>。尽管大部分盈余信息在公告前已被计价，Bernard &amp; Thomas (1989)<sup>[2]</sup> 发现股票价格在季报发布后的 60 个交易日内仍会沿标准化未预期盈余（SUE）方向持续漂移，且漂移方向与季度盈余变动的序列自相关结构高度对应（滞后 1–3 季正相关、滞后 4 季基数反转负相关）。随后，Jegadeesh &amp; Livnat (2006)<sup>[8]</sup> 证明 <strong>1 阶营收意外</strong>（收入增长不易受非经常损益和会计估计调节）在控制盈余意外后仍能提供独立增量漂移；Soliman (2008)<sup>[10]</sup> 通过杜邦分解指出利润率变动（ΔPM）与资产周转率变动（ΔATO）具有差异化持续性；Piotroski (2000)<sup>[6]</sup>、Mohanram (2005)<sup>[7]</sup> 与 Akbas 等 (2017)<sup>[15]</sup> 进一步证实，基本面的「边际改善方向与趋势」较静态水平更能分离同业强弱；而在投资维度，Cooper 等 (2008)<sup>[11]</sup> 发现了著名的<strong>总资产扩张异象</strong>（高 <code>AG</code> 伴随更低未来收益）。

第三，<strong>2 阶财务因子（加速度与预期增长）的兴起</strong>。实务投研常讲「一阶看景气，二阶看拐点」。在学术界，He &amp; Narayanamoorthy (2020)<sup>[19]</sup> 于 <em>Journal of Accounting and Economics</em> 正式定义<strong>盈余加速度（earnings acceleration）</strong>，即季度盈余同比变动的环比差分（<em>Δ<sub>q</sub>Δ<sub>4</sub>E</em>），发现美股做多加速组、做空减速组可获得可观异常收益，且该效应在持续盈利、盈余波动率较低的公司中更为强劲，而在亏损/高波动噪声样本中明显弱化。几乎同期，Hou, Mo, Xue, &amp; Zhang (2021)<sup>[21]</sup> 在 <em>q</em><sup>5</sup> 模型中引入预期投资增长（二阶资本扩张变化），说明高阶财务变化在资产定价中具有潜在地位，但也伴随着更高的估计噪声与换手成本<sup>[20]</sup>。

第四，<strong>中国 A 股的制度异质性与同业内信息扩散</strong>。A 股并非美股的简单镜像。于李胜与王艳艳 (2006)<sup>[26]</sup>、孔东民 (2008)<sup>[27]</sup> 以及游家兴等 (2026)<sup>[28]</sup> 的系列研究表明，信息不确定性、卖空限制与有限套利、市场边缘化关注度不足塑造了中国市场独特的 PEAD 形态；Hsu 等 (2018)<sup>[16]</sup> 与 Li 等 (2024)<sup>[22]</sup> 的大规模异象复制显示，A 股横截面中盈利动量/基本面趋势、估值与低换手/反转稳健性突出，而部分美股经典异象（如静态资产扩张 <code>AG</code> 在短期窗口）表现分化；尤为关键的是，Liu, Stambaugh, &amp; Yuan (2019)<sup>[18]</sup> 指出，由于历史上 IPO 管制赋予小市值公司显著的「壳价值」期权，A 股全样本中市值最小的 30% 个股会严重扭曲 <code>E/P</code> 等价值与盈利因子的横截面关系。此外，A 股存在严格的<strong>法定财报披露日历</strong>（一季报 4/30、中报 8/31、三季报 10/31、年报次年 4/30），致使大量公司在 4 月下旬同期扎堆披露年报与一季报。与此同时，Hou (2007)<sup>[9]</sup> 在 <em>Review of Financial Studies</em> 提出，同行业大市值龙头往往比小市值同行更快吸收行业共同信息，从而产生<strong>行业内由龙头向小盘的单向领先—滞后扩散</strong>；这一机制在散户参与度高、板块联动极快的 A 股是否延续至月度与季度尺度，亦亟待大样本直接检验。

基于上述文献与 A 股制度背景，本文提出并依次检验四项核心研究假说：

- <strong>H1（阶次相位分离假说）：</strong> 因时间序列持续性依次递减（0 阶 &gt; 1 阶 &gt; 2 阶），股价在财报公告前对 0 阶静态水平的提前计价比例最高，公告窗 [−1, +1] 爆发的未预期跳价占比则随差分阶次单调上升（2 阶 &gt; 1 阶 &gt; 0 阶）；现金流与应计质量因信息加工复杂度更高，其定价滞后程度高于表观会计利润。
- <strong>H2（披露日错觉与高阶增量假说）：</strong> 按会计报告期末对齐会因「财报于次季披露」混入公告跳价而大幅夸大滞后相关性；转入精确首次披露日与法定财报截止日后，1 阶盈利与营收变动仍留存显著的真实可交易漂移（PEAD），但 2 阶加速度能否在控制 1 阶变动与交易成本后提供独立增量，取决于其低估摩擦是否超过高换手噪声（且应在持续盈利、低盈余波动子样本中更强）。
- <strong>H3（跨期限锚定轮换假说）：</strong> 随着评估期从 1 季度拉长至 5 年，基本面对行业内同期累计全收益的解释度（调整后 <em>R</em><sup>2</sup>）大幅抬升；但严格前瞻预测的主导因子将由短期的 1 阶景气变动，轮换为长期的期初估值、股息率、现金流/应计质量与克制资本扩张。
- <strong>H4（结构异质性与时代效率演进假说）：</strong> 上述领先—滞后格局在行业周期/研发/商业模式维度上存在显著分化；同时，随着 2018 年以来陆股通扩容、机构与量化资金占比抬升及退市/商誉出清常态化，公告窗即时定价效率应显著提高、传统盈余漂移收敛，而应计质量与红利价值定价趋于强化。

---

## 二、文献脉络、样本构建与计量方法

### 2.1 样本抽样、偏差控制与精确首次披露日还原

本研究全部底层行情、复权事件、股本变动、三大财务报表及申万 2021 一级行业映射均直接取自本站<a href="/economics/a-share-quant-workbench">《A股投研与组合工作台》</a>后端自有数据库（日频覆盖 2005-01-04 至 2026-12-09 共 5,326 个基准交易日；财报覆盖至 2026 年三季报）。为在 API 抓取规模与统计无偏性之间取得严谨平衡，本文落实四项样本控制：

1. <strong>规避「事后龙头选择偏差」的行业分层均匀随机抽样：</strong> 若直接挑选 2026 年各行业市值前 <em>N</em> 大龙头，将不可避免地把过去十余年跑出来的事后超级赢家塞入历史样本，系统性高估高 <code>ROE_L</code> 与高成长因子的表现。因此，本文在全市场 5,587 只标的中剔除北交所及无申万一级分类个股后（共 5,225 只非北交所映射标的），以固定种子 <code>seed = 20261211</code> 在全部 31 个申万一级行业内执行<strong>不放回均匀随机抽样</strong>，每行业上限设为 26 只（不足 26 只的综合行业 20 只全部纳入），共抽取 800 只个股（最终行情与财报成功匹配 <strong>799 只</strong>）。
2. <strong>保留并标记 ST 标的：</strong> 抽样阶段<strong>未</strong>依据 2026 年末的 ST 状态事后剔除困境股，样本完整保留并标记了 28 只 ST/*ST 标的（并在第八节稳健性检验中单独报告剔除 ST 后的对照结果）。
3. <strong>新股上市缓冲与金融业科目隔离：</strong> 财务因子自 2007Q4 起算以提供 8 季度滚动预热期（用于同比差分、二阶差分及 <code>SUE_ROE</code> 8 季标准差估计），正式实证窗口为 <strong>2010Q1—2026Q3（共 67 个季度）</strong>。逐季剔除上市未满 180 个自然日的新股-季度观测（共剔除 4,778 条，规避次新股上市炒作与前瞻期不足），最终构成 <strong>37,555 个公司-季度</strong>主面板（年均截面由 2010 年的 322 只平稳扩充至 2026 年的 792 只）。同时，由于银行（42 只）与非银金融（78 只）报表结构特殊、缺乏可比营业成本/毛利/研发/传统营运资本应计科目，所有涉及毛利、周转率、自由现金流、应计项、资本开支与研发的指标（<code>GPA_L</code>、<code>GPM_L</code>、<code>ATO_L</code>、<code>FCFA_L</code>、<code>ACC_L</code>、<code>CapExA_L</code>、<code>RD_L</code> 及对应 1/2 阶指标）均严格在 29 个非金融行业内计算。
4. <strong>精确单日首次披露日还原（关键数据审计发现）：</strong> 在对原始利润表 <code>report_date</code> 进行首次时点审计时，本文发现上游数据源在同步新一期财报时，会连带将其「上年同期比较列」的报告日覆写至旧年份记录，导致原始样本中有 <strong>34,389 / 42,333（81.2%）</strong> 的历史 <code>report_date</code> 落在次年（<em>y</em><sub>raw</sub> = <em>y</em><sub>expected</sub> + 1）。若仅按后端常规做法将年份截断回原法定披露年（例如将 2026-10-24 直接截为 2025-10-24），由于公司每年实际披露日期存在数日至数周漂移，仍有 <strong>18.2%</strong> 的样本偏移超过 5 个自然日（P90 偏移达 <strong>11.0 天</strong>，均值 3.8 天），进而将公告日真实跳价「抹平」并部分渗入事后窗口。然而，正是这一覆写机制留下了完整无损的时间戳线索——<strong>报告期 <em>t</em> − 4 利润表行上当前记录的原始 <code>raw_report_date(t−4)</code>，恰恰就是报告期 <em>t</em> 正式发布当天的精确自然日！</strong> 据此，本文按「本行 <code>raw_report_date(t)</code>（3,166 条）→ 上年同期行 <code>raw_report_date(t−4)</code>（33,791 条）→ 两年前同期行 <code>raw_report_date(t−8)</code>（1 条）」的优先级逐条校验是否落入法定区间 (<em>period_end<sub>t</sub></em>, <em>deadline<sub>t</sub></em>]，成功为 <strong>36,958 / 37,555（98.4%）</strong> 的公司-季度观测还原出精确到单日的首次披露日；仅余 597 条（1.6%）缺乏比较列锚点，在第四节事件研究中<strong>予以严格剔除</strong>，仅在法定截止日组合回测中按法定截止日入池。

### 2.2 历史未复权价与时点总市值的闭式重构

所有收益率均基于<strong>含分红再投资的后复权日收盘价</strong>（全收益口径，Total Return）计算，以与工作台及前文保持一致。为在每个历史季度末、精确披露日与法定调仓日计算无前视偏差的时点估值（<code>EP</code>、<code>BM</code>、<code>OCFP</code>、<code>DY</code>）与总市值（<code>SIZE</code>），本文依据本站日频同步脚本的后复权递推公式执行精确闭式逆推：

<div class="acad-eq"><span class="eq-body"><em>f</em><sub><em>t</em>−1</sub> = ( <em>B</em><sub><em>t</em>−1</sub> · <em>f<sub>t</sub></em> ) / [ <em>B</em><sub><em>t</em>−1</sub>(1 + <em>s<sub>t</sub></em> + <em>r<sub>t</sub></em>) − <em>f<sub>t</sub></em>(−<em>d<sub>t</sub></em> + <em>r<sub>t</sub>p<sub>t</sub></em>) ]，&nbsp;&nbsp;<em>P</em><sub><em>t</em></sub><sup>unadj</sup> = <em>B<sub>t</sub></em> / <em>f<sub>t</sub></em></span><span class="eq-num">(1)</span></div>

其中 <em>B<sub>t</sub></em> 为后复权收盘价，<em>f<sub>t</sub></em> 为后复权因子（由最新交易日已知未复权收盘价与复权因子锚定向前逐日反推），<em>d<sub>t</sub></em>、<em>s<sub>t</sub></em>、<em>r<sub>t</sub></em>、<em>p<sub>t</sub></em> 分别为除权除息日 <em>t</em> 的每股现金分红、送转股比例、配股比例与配股价。交叉检验显示，样本中全部 519 只 2008 年及以后上市的次新股，其上市首日反推后复权因子中位数精确等于 <strong>1.0000</strong>（平安银行 2007-06-20 反推未复权价 31.19 元、2017-05-17 为 8.77 元；工商银行 2007-06-01 为 5.43 元、复权因子 1.0000，2017-03-17 为 4.69 元），证明历史复权链条无系统漂移。时点总市值由 <em>MC<sub>i,t</sub></em> = <em>P</em><sub><em>i,t</em></sub><sup>unadj</sup> × <em>TotalShares</em><sub><em>i,t</em></sub> 给出，滚动 12 个月股息率 <code>DY</code> 对窗口内除息分红按后续送转股比例折算后再除以当期未复权价，并截断至 [0, 30%] 以剔除极端异常记录。

<p class="tbl-title">表1 样本筛选漏斗、精确首次披露日还原口径与法定披露时滞特征（2010Q1—2026Q3）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th class="tl">筛选 / 诊断项目</th>
        <th>数量 / 指标值</th>
        <th>占比 / 区间</th>
        <th class="wrap">口径说明与偏差控制意义</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="4">Panel A：行业分层均匀随机抽样与公司-季度面板漏斗</td></tr>
      <tr><td>数据库全市场证券总数</td><td>5,587 只</td><td>100.0%</td><td class="wrap">行情区间 2005-01-04 至 2026-12-09（5,326 交易日）</td></tr>
      <tr><td>剔除北交所及无申万分类后</td><td>5,225 只</td><td>93.5%</td><td class="wrap">完整覆盖 31 个申万 2021 一级行业</td></tr>
      <tr><td>分层不放回均匀随机抽样</td><td>800 只</td><td>每业上限 26</td><td class="wrap">固定种子 20261211，综合（20 只）全取；规避事后龙头偏差</td></tr>
      <tr><td>日频全收益 ∩ 财报包成功匹配</td><td><strong>799 只</strong></td><td>99.9%</td><td class="wrap">保留并标记 28 只 ST/*ST 股，规避事后困境剔除偏差</td></tr>
      <tr><td>2010Q1—2026Q3 原始公司-季度</td><td>42,333 条</td><td>67 个季度</td><td class="wrap">2007Q4—2009Q4 作为同比及 8 季滚动预热期</td></tr>
      <tr><td>剔除上市未满 180 自然日次新股</td><td>−4,778 条</td><td>−11.3%</td><td class="wrap">规避次新股异常波动与上市初期财报历史不足</td></tr>
      <tr class="mid-rule"><td><strong>最终有效主面板（含 ST）</strong></td><td><strong>37,555 条</strong></td><td>年均 322→792 只</td><td class="wrap">法定日可交易回测 50 期（2010-05-04 至 2026-11-02）</td></tr>
      <tr class="panel-row"><td colspan="4">Panel B：精确首次披露日还原来源（基于最终主面板 37,555 条）</td></tr>
      <tr><td>本行原始 <code>raw_report_date(t)</code></td><td>3,166 条</td><td>8.4%</td><td class="wrap">主要为尚无次年比较列覆写的 2025Q4—2026Q3</td></tr>
      <tr><td>上年同期比较列 <code>raw_report_date(t−4)</code></td><td>33,791 条</td><td>90.0%</td><td class="wrap">精确反推历史各季首次发布自然日</td></tr>
      <tr><td>两年前比较列 <code>raw_report_date(t−8)</code></td><td>1 条</td><td>&lt;0.1%</td><td class="wrap">个案补齐</td></tr>
      <tr><td><strong>精确单日披露样本合计（事件研究）</strong></td><td><strong>36,958 条</strong></td><td><strong>98.4%</strong></td><td class="wrap">相对后端旧年截断日：P90 偏移 11.0 天，&gt;5 天占 18.2%</td></tr>
      <tr><td>缺失比较列（回退法定截止日）</td><td>597 条</td><td>1.6%</td><td class="wrap">在事件研究中严格剔除，仅参与法定截止日回测</td></tr>
      <tr class="panel-row"><td colspan="4">Panel C：各报告期真实披露时滞（精确披露日 − 报告期末，自然日）与叠期率</td></tr>
      <tr><td>一季报（Q1，法定截止 04-30）</td><td>中位 27 天</td><td>IQR 25–29 天</td><td class="wrap"><em>n</em> = 9,317；紧邻截止日高度扎堆</td></tr>
      <tr><td>半年报（Q2，法定截止 08-31）</td><td>中位 57 天</td><td>IQR 51–60 天</td><td class="wrap"><em>n</em> = 9,425；跨度较长，伴随中报业绩预告</td></tr>
      <tr><td>三季报（Q3，法定截止 10-31）</td><td>中位 28 天</td><td>IQR 26–30 天</td><td class="wrap"><em>n</em> = 9,570；与一季报同样短促集中</td></tr>
      <tr><td>年报（Q4，法定截止次年 04-30）</td><td>中位 108 天</td><td>IQR 88–116 天</td><td class="wrap"><em>n</em> = 8,646；<strong>39.8%</strong>（约 3,426/8,609 对）与次年 Q1 在 ≤3 日内同窗披露</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>原始利润表 <code>report_date</code> 与 <code>effective_report_date</code> 不一致记录为 34,389 / 42,333（81.2%）。需要诚实说明的是，本还原修正了<strong>披露时间戳</strong>，但底层报表会计数值本身仍为数据源当前存储的合并报表重述后终值（未区分初报与次年追溯调整差异），详见第八节研究局限。</p>

### 2.3 三阶财务因子定义与计量设定

为避免 A 股强烈的季节性干扰，<strong>0 阶水平因子</strong>的流量项均采用过去 4 个连续单季度严格加总（TTM），存量分母取期末与上年同期的均值（<em>Ā<sub>t</sub></em> = (<em>A<sub>t</sub></em> + <em>A</em><sub><em>t</em>−4</sub>)/2）；<strong>1 阶变动因子</strong>对严格单季度流量（后端已校验连续季度 <em>q</em> − 1 存在才做累计拆分）执行<strong>同比差分（YoY，<em>Δ</em><sub>4</sub>）</strong>并尽量以滞后总资产或滞后净资产作为标度分母，以规避微利/亏损股百分比增速爆炸；<strong>2 阶加速因子</strong>遵循 He &amp; Narayanamoorthy (2020)<sup>[19]</sup> 的经典定义，主口径采用<strong>同比变动的环比一阶差分（QoQ-of-YoY）</strong>以捕捉最新单季的景气斜率拐点，并辅以同比二阶差分（YoY-of-YoY）作稳健性对照：

<div class="acad-eq"><span class="eq-body"><strong>0 阶水平：</strong>&nbsp;<em>X</em><sub><em>i,t</em></sub><sup>(0)</sup> = Flow<sub><em>i,t</em></sub><sup>TTM</sup> / <em>Ā<sub>i,t</sub></em>，&nbsp;&nbsp;<em>ACC<sub>i,t</sub></em> = ( <em>NP</em><sub><em>i,t</em></sub><sup>TTM</sup> − <em>OCF</em><sub><em>i,t</em></sub><sup>TTM</sup> ) / <em>Ā<sub>i,t</sub></em></span><span class="eq-num">(2)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>1 阶变动：</strong>&nbsp;<em>Δ</em><sub>4</sub><em>x<sub>i,t</sub></em> = <em>q<sub>i,t</sub></em> / <em>S</em><sub><em>i,t</em>−4</sub> − <em>q</em><sub><em>i,t</em>−4</sub> / <em>S</em><sub><em>i,t</em>−8</sub>，&nbsp;&nbsp;<em>SUE_ROE<sub>i,t</sub></em> = <em>dROE<sub>i,t</sub></em> / <em>σ</em>(<em>dROE</em><sub><em>i,t</em>−7:<em>t</em></sub>)</span><span class="eq-num">(3)</span></div>
<div class="acad-eq"><span class="eq-body"><strong>2 阶加速：</strong>&nbsp;<em>ddX<sub>i,t</sub></em> = <em>Δ</em><sub>4</sub><em>x<sub>i,t</sub></em> − <em>Δ</em><sub>4</sub><em>x</em><sub><em>i,t</em>−1</sub>（主口径）；&nbsp;&nbsp;<em>ddX</em><sub><em>i,t</em></sub><sup>yoy</sup> = <em>Δ</em><sub>4</sub><em>x<sub>i,t</sub></em> − <em>Δ</em><sub>4</sub><em>x</em><sub><em>i,t</em>−4</sub>（对照）</span><span class="eq-num">(4)</span></div>

为彻底剥离行业 β 与宏观风格暴露，本文在每个截面期 <em>t</em> 仅在<strong>同一申万一级行业 <em>j</em> 内部</strong>计算因子 <em>X</em> 与收益率 <em>R</em> 的 Spearman 秩相关系数 <em>ρ<sub>j,t</sub></em>（保留有效标的数 <em>n<sub>j,t</sub></em> ≥ 5 的行业），再按 Fisher <em>z</em> 渐近逆方差权重（<em>n<sub>j,t</sub></em> − 3）加权聚合为当期全市场行业内 Rank IC：

<div class="acad-eq"><span class="eq-body"><em>IC<sub>t</sub></em> = [ Σ<sub><em>j</em>: <em>n<sub>j,t</sub></em>≥5</sub> (<em>n<sub>j,t</sub></em> − 3) · <em>ρ<sub>j,t</sub></em> ] / [ Σ<sub><em>j</em>: <em>n<sub>j,t</sub></em>≥5</sub> (<em>n<sub>j,t</sub></em> − 3) ]</span><span class="eq-num">(5)</span></div>

时间序列均值显著性统一采用 <strong>Newey &amp; West (1987)<sup>[24]</sup> 异方差自相关稳健（HAC）<em>t</em> 检验</strong>（季频与常规事件窗取 <code>lag = 4</code>，法定三期/年调仓取 <code>lag = 3</code>，长窗口取 <code>lag = H + 2</code>），并在核心多因子扫描中同步执行 <strong>Benjamini &amp; Hochberg (1995)<sup>[25]</sup> 错误发现率（FDR）校正</strong>（报告 <em>q</em> 值）。在领先—滞后谱系（<em>k</em> = −4, …, +4）中，定义正向相关性（沿因子峰值符号 <em>s</em> ∈ &#123;−1, +1&#125;）的<strong>相位重心 <em>CoG</em></strong> 为：

<div class="acad-eq"><span class="eq-body"><em>CoG</em> = [ Σ<sub><em>k</em>=−4</sub><sup>4</sup> <em>k</em> · max(0, <em>s</em> · <em>IC<sub>k</sub></em>) ] / [ Σ<sub><em>k</em>=−4</sub><sup>4</sup> max(0, <em>s</em> · <em>IC<sub>k</sub></em>) ]</span><span class="eq-num">(6)</span></div>

其中 <em>CoG</em> &lt; 0 表示相关性重心偏左（股价领先会计报告期），<em>CoG</em> &gt; 0 表示重心偏右（股价反应滞后）。在精确披露日事件研究中，按因子经济学预期方向 <em>s</em><sub>econ</sub>（对 <code>ACC_L</code>、<code>AG</code>、<code>LEV_L</code>、<code>SIZE</code>、<code>MOM_1Q</code> 取 −1，其余取 +1）将累计正向 Rank IC 分解为事前抢跑（[−120, −61] + [−60, −21] + [−20, −2]）、公告窗集中跳价（[−1, +1]）与公告后真实漂移（[+2, +60] + [+61, +120] + [+121, +250]）三阶段占比。多元增量检验采用 <strong>Fama &amp; MacBeth (1973)<sup>[23]</sup></strong> 两步回归（每期对因变量与解释变量做 1%/99% 缩尾、按申万一级行业去均值吸收行业固定效应，并将去均值后的自变量标准化为单位标准差，使斜率系数 <em>β<sub>m</sub></em> 直接解读为「行业内提高 1 个标准差对应的百分点收益变化」）：

<div class="acad-eq"><span class="eq-body"><em>R̃<sub>i,j,t</sub></em> = Σ<sub><em>m</em>=1</sub><sup><em>M</em></sup> <em>β<sub>m,t</sub></em> · <em>z</em>(<em>X̃<sub>i,j,t</sub><sup>(m)</sup></em>) + <em>ε<sub>i,j,t</sub></em></span><span class="eq-num">(7)</span></div>

<p class="tbl-title">表2 核心财务与对照因子定义、代表文献及实测季度行业内秩自相关（2010Q1—2026Q3）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子代码</th>
        <th class="tl">中文名称</th>
        <th class="tl">阶次</th>
        <th class="wrap">计算公式与口径（* 仅非金融行业）</th>
        <th class="tc">自相关 ρ<sub>1</sub>/ρ<sub>2</sub>/ρ<sub>4</sub></th>
        <th class="tl">代表文献</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>ROE_L / ROA_L</td><td class="tl">净/总资产收益率</td><td class="tc">0 阶</td><td class="wrap">TTM 归母净利 / 均净资产；TTM 净利 / 均总资产</td><td class="tc">0.90 / 0.81 / 0.62</td><td class="tl">FF (2015)<sup>[13]</sup></td></tr>
      <tr><td>GPA_L*</td><td class="tl">毛利资产比</td><td class="tc">0 阶</td><td class="wrap">TTM (营收 − 营业成本) / 均总资产</td><td class="tc">0.94 / 0.89 / 0.78</td><td class="tl">Novy-Marx (2013)<sup>[12]</sup></td></tr>
      <tr><td>GPM_L* / ATO_L*</td><td class="tl">毛利率 / 周转率</td><td class="tc">0 阶</td><td class="wrap">TTM 毛利 / 营收；TTM 营收 / 均总资产</td><td class="tc">—</td><td class="tl">Soliman (2008)<sup>[10]</sup></td></tr>
      <tr><td>OCFA_L / FCFA_L*</td><td class="tl">经营/自由现金流</td><td class="tc">0 阶</td><td class="wrap">TTM 经营现金流（扣资本开支）/ 均总资产</td><td class="tc">0.79 / 0.65 / 0.39</td><td class="tl">Ball et al. (2016)<sup>[14]</sup></td></tr>
      <tr><td>ACC_L*</td><td class="tl">总应计项比率</td><td class="tc">0 阶</td><td class="wrap">TTM (净利润 − 经营现金流) / 均总资产（负向预期）</td><td class="tc">—</td><td class="tl">Sloan (1996)<sup>[5]</sup></td></tr>
      <tr><td>RD_L*</td><td class="tl">研发费用率</td><td class="tc">0 阶</td><td class="wrap">TTM 研发费用 / 营收（2018Q3 准则单列后检验）</td><td class="tc">—</td><td class="tl">Mohanram (2005)<sup>[7]</sup></td></tr>
      <tr class="mid-rule"><td>dROE / dROA</td><td class="tl">单季盈利同比变动</td><td class="tc">1 阶</td><td class="wrap"><em>q<sub>t</sub></em>/<em>E</em><sub><em>t</em>−4</sub> − <em>q</em><sub><em>t</em>−4</sub>/<em>E</em><sub><em>t</em>−8</sub>；(<em>NP<sub>q,t</sub></em> − <em>NP</em><sub><em>q,t</em>−4</sub>)/<em>A</em><sub><em>t</em>−4</sub></td><td class="tc">0.30 / 0.19 / −0.18</td><td class="tl">BT (1989)<sup>[2]</sup></td></tr>
      <tr><td>SUE_ROE</td><td class="tl">标准化盈余意外</td><td class="tc">1 阶</td><td class="wrap"><code>dROE</code> 除以过去 6–8 季滚动样本标准差</td><td class="tc">0.30 / 0.20 / −0.14</td><td class="tl">BT (1989)<sup>[2]</sup></td></tr>
      <tr><td>dGPA* / dGPM* / dATO*</td><td class="tl">毛利与杜邦变动</td><td class="tc">1 阶</td><td class="wrap">单季毛利增量/滞后资产；毛利率与周转率同比差</td><td class="tc">—</td><td class="tl">Soliman (2008)<sup>[10]</sup></td></tr>
      <tr><td>dRevA / RevG</td><td class="tl">单季营收变动/增速</td><td class="tc">1 阶</td><td class="wrap">(<em>Rev<sub>q,t</sub></em> − <em>Rev</em><sub><em>q,t</em>−4</sub>)/<em>A</em><sub><em>t</em>−4</sub>；同比增长率</td><td class="tc">0.47 / 0.34 / 0.01</td><td class="tl">JL (2006)<sup>[8]</sup></td></tr>
      <tr><td>NpG / dOCFA</td><td class="tl">净利增速/现金流变</td><td class="tc">1 阶</td><td class="wrap">单季归母净利同比增速；经营现金流增量/滞后资产</td><td class="tc">—</td><td class="tl">Piotroski (2000)<sup>[6]</sup></td></tr>
      <tr><td>AG / dLEV</td><td class="tl">资产增速/杠杆变动</td><td class="tc">1 阶</td><td class="wrap">(<em>A<sub>t</sub></em> − <em>A</em><sub><em>t</em>−4</sub>)/<em>A</em><sub><em>t</em>−4</sub>；资产负债率同比差</td><td class="tc">0.75 / 0.59 / 0.31</td><td class="tl">CGS (2008)<sup>[11]</sup></td></tr>
      <tr class="mid-rule"><td>ddROE / ddROA</td><td class="tl">盈余二阶加速度</td><td class="tc">2 阶</td><td class="wrap"><code>dROE<sub>t</sub> − dROE<sub>t−1</sub></code>（环比差分捕捉斜率拐点）</td><td class="tc">−0.32 / −0.00 / −0.33</td><td class="tl">HN (2020)<sup>[19]</sup></td></tr>
      <tr><td>ddGPA* / ddGPM*</td><td class="tl">毛利二阶加速度</td><td class="tc">2 阶</td><td class="wrap"><code>dGPA<sub>t</sub> − dGPA<sub>t−1</sub></code>；<code>dGPM<sub>t</sub> − dGPM<sub>t−1</sub></code></td><td class="tc">—</td><td class="tl">HN (2020)<sup>[19]</sup></td></tr>
      <tr><td>ddRevA / ddRevG / ddNpG</td><td class="tl">营收/净利加速度</td><td class="tc">2 阶</td><td class="wrap">对应 1 阶同比变动/增速的季度环比差分</td><td class="tc">−0.28 / 0.00 / −0.33</td><td class="tl">JL (2006)<sup>[8]</sup>; HN (2020)<sup>[19]</sup></td></tr>
      <tr><td>ddROE_yoy</td><td class="tl">ROE 同比二阶加速</td><td class="tc">2 阶</td><td class="wrap"><code>dROE<sub>t</sub> − dROE<sub>t−4</sub></code>（跨年二阶差分稳健口径）</td><td class="tc">0.24 / 0.10 / −0.48</td><td class="tl">HN (2020)<sup>[19]</sup></td></tr>
      <tr class="mid-rule"><td>EP / BM / OCFP</td><td class="tl">时点估值收益率</td><td class="tc">估值</td><td class="wrap">TTM 归母净利、归母净资产、经营现金流 / 时点总市值</td><td class="tc">0.89 / 0.80 / 0.63</td><td class="tl">LSY (2019)<sup>[18]</sup></td></tr>
      <tr><td>DY / SIZE / MOM_1Q</td><td class="tl">股息/规模/动量</td><td class="tc">对照</td><td class="wrap">除权调整 TTM 股息率；ln(时点市值)；前 60 日收益</td><td class="tc">0.82 / 0.73 / 0.57</td><td class="tl">Li et al. (2024)<sup>[22]</sup></td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>「自相关 <em>ρ</em><sub>1</sub>/<em>ρ</em><sub>2</sub>/<em>ρ</em><sub>4</sub>」列报告 67 个季度内该因子横截面排名的行业内平均滞后 1、2、4 季 Spearman 秩相关系数（组合行中列出首项因子值，例如 <code>ddROA</code> 为 −0.34 / +0.01 / −0.32）。0 阶水平高度黏性（<em>ρ</em><sub>1</sub> ≈ 0.89–0.94），1 阶变动呈中度正延续并于第 4 季基数反转（<code>dROE</code>：+0.30 / +0.19 / −0.19），2 阶环比加速则因共享 −<em>Δ</em><sub>4</sub><em>x</em><sub><em>t</em>−1</sub> 项而天生呈强负滞后 1 季自相关（<code>ddROE</code>：<em>ρ</em><sub>1</sub> = −0.32）。</p>

---

## 三、全谱系领先—同步—滞后结构（会计报告期视角）

作为基线扫描，表3与图1首先以<strong>会计报告期末（period_end）</strong>为原点 <em>k</em> = 0（其中 <em>k</em> 季收益率定义为第 <em>t</em> + <em>k</em> − 1 季末至第 <em>t</em> + <em>k</em> 季末的季度全收益），横向展示 36 个核心因子在 <em>k</em> = −4 至 <em>k</em> = +4 共 9 个季度（跨越两年多）上的行业内 Spearman Rank IC 全谱系。

![会计报告期末视角行业内 Spearman Rank IC 全谱系热力图与相位移动曲线](/photos/经济/a-share-intra-industry-fundamental-factors/fig1_lead_lag_spectrum.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图1 会计报告期末视角（<em>k</em> = −4 至 +4 季）行业内 Rank IC 全谱系热力图与 0/1/2 阶核心因子相位移动曲线（2010Q1—2026Q3，<em>T</em> = 67 季；虚线框与浅色阴影标示财报集中披露重叠季 <em>k</em> = +1）</p>

<p class="tbl-title">表3 会计报告期末视角（<em>k</em> = −4 至 +4）行业内 Spearman Rank IC 全谱系（%）与相位重心</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子</th>
        <th class="tl">名称</th>
        <th>−4</th>
        <th>−3</th>
        <th>−2</th>
        <th>−1</th>
        <th>0</th>
        <th>+1</th>
        <th>+2</th>
        <th>+3</th>
        <th>+4</th>
        <th class="tc">峰值 <em>k</em>*</th>
        <th>重心 CoG</th>
        <th class="tc">前/同/后 (%)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="14">Panel A：0 阶静态水平与现金流质量因子</td></tr>
      <tr><td>ROE_L</td><td class="tl">ROE 水平</td><td>+10.06</td><td>+10.89</td><td><strong>+11.96</strong></td><td>+10.55**</td><td>+7.58**</td><td>+4.75**</td><td>+0.24</td><td>−0.71</td><td>−1.18</td><td class="tc">−2</td><td>−1.82</td><td class="tc">77.6 / 13.5 / 8.9</td></tr>
      <tr><td>ROA_L</td><td class="tl">ROA 水平</td><td>+9.28</td><td>+10.01</td><td><strong>+10.85</strong></td><td>+9.31**</td><td>+6.72**</td><td>+4.56**</td><td>+0.52</td><td>−0.44</td><td>−0.84</td><td class="tc">−2</td><td>−1.81</td><td class="tc">77.0 / 13.1 / 9.9</td></tr>
      <tr><td>GPA_L</td><td class="tl">毛利资产比</td><td>+7.00</td><td>+7.22</td><td><strong>+7.35</strong></td><td>+6.26**</td><td>+4.68**</td><td>+3.18*</td><td>+0.66</td><td>+0.17</td><td>−0.32</td><td class="tc">−2</td><td>−1.80</td><td class="tc">76.2 / 12.8 / 11.0</td></tr>
      <tr><td>GPM_L</td><td class="tl">销售毛利率</td><td>+3.55</td><td>+3.88</td><td><strong>+4.26</strong></td><td>+3.75**</td><td>+2.92**</td><td>+1.77</td><td>+0.12</td><td>−0.02</td><td>−0.24</td><td class="tc">−2</td><td>−1.78</td><td class="tc">76.3 / 14.4 / 9.3</td></tr>
      <tr><td>ATO_L</td><td class="tl">总资产周转率</td><td><strong>+4.79</strong></td><td>+4.48</td><td>+4.23</td><td>+3.40**</td><td>+2.67**</td><td>+1.75*</td><td>+0.85</td><td>+0.10</td><td>−0.22</td><td class="tc">−4</td><td>−1.83</td><td class="tc">75.9 / 12.0 / 12.1</td></tr>
      <tr><td>OCFA_L</td><td class="tl">经营现金流/资产</td><td>+3.21</td><td>+3.50</td><td>+4.41</td><td><strong>+4.43**</strong></td><td>+3.70**</td><td>+3.56**</td><td>+1.92</td><td>+0.83</td><td>+0.67</td><td class="tc">−1</td><td>−0.92</td><td class="tc">59.3 / 14.1 / 26.6</td></tr>
      <tr><td>FCFA_L</td><td class="tl">自由现金流/资产</td><td>+2.11</td><td>+2.86</td><td>+3.44</td><td><strong>+4.26**</strong></td><td>+3.77**</td><td>+4.03**</td><td>+2.52</td><td>+1.49</td><td>+1.29</td><td class="tc">−1</td><td>−0.37</td><td class="tc">49.2 / 14.6 / 36.2</td></tr>
      <tr><td>ACC_L</td><td class="tl">应计项/资产</td><td>+3.78</td><td><strong>+4.04</strong></td><td>+3.97</td><td>+2.17**</td><td>+0.65</td><td>−0.93</td><td>−2.30</td><td>−1.31</td><td>−1.48</td><td class="tc">−3</td><td>−2.56</td><td class="tc">95.6 / 4.4 / 0.0</td></tr>
      <tr><td>LEV_L</td><td class="tl">资产负债率</td><td><strong>−0.85</strong></td><td>−0.85</td><td>−0.57</td><td>−0.53</td><td>−0.27</td><td>−0.40</td><td>+0.01</td><td>−0.34</td><td>−0.40</td><td class="tc">−4</td><td>−1.09</td><td class="tc">66.4 / 6.5 / 27.1</td></tr>
      <tr class="panel-row"><td colspan="14">Panel B：1 阶同比变动与扩张速度因子</td></tr>
      <tr><td>dROE</td><td class="tl">单季 ROE 同比变动</td><td>+0.06</td><td>+0.27</td><td>+7.54</td><td>+11.57**</td><td>+11.66**</td><td><strong>+15.40**</strong></td><td>+3.74</td><td>+1.56</td><td>+0.31</td><td class="tc">+1</td><td>+0.02</td><td class="tc">37.3 / 22.4 / 40.3</td></tr>
      <tr><td>SUE_ROE</td><td class="tl">标准化盈余意外</td><td>+0.71</td><td>+0.28</td><td>+7.24</td><td>+10.80**</td><td>+11.51**</td><td><strong>+15.29**</strong></td><td>+3.69</td><td>+1.71</td><td>+0.15</td><td class="tc">+1</td><td>−0.01</td><td class="tc">37.0 / 22.4 / 40.6</td></tr>
      <tr><td>dROA</td><td class="tl">单季 ROA 同比变动</td><td>+1.42</td><td>+1.15</td><td>+8.54</td><td>+11.84**</td><td>+12.00**</td><td><strong>+16.44**</strong></td><td>+3.89</td><td>+1.42</td><td>−0.23</td><td class="tc">+1</td><td>−0.17</td><td class="tc">40.5 / 21.2 / 38.4</td></tr>
      <tr><td>dGPA</td><td class="tl">单季毛利增量/资产</td><td>+3.16</td><td>+3.43</td><td>+9.08</td><td>+10.73**</td><td>+11.01**</td><td><strong>+12.69**</strong></td><td>+4.43</td><td>+2.18</td><td>+0.92</td><td class="tc">+1</td><td>−0.35</td><td class="tc">45.8 / 19.1 / 35.1</td></tr>
      <tr><td>dGPM</td><td class="tl">单季毛利率同比变动</td><td>−0.29</td><td>+0.38</td><td>+4.09</td><td>+6.18**</td><td>+7.83**</td><td><strong>+9.16**</strong></td><td>+2.49</td><td>+2.12</td><td>+1.02</td><td class="tc">+1</td><td>+0.27</td><td class="tc">32.0 / 23.5 / 44.5</td></tr>
      <tr><td>dATO</td><td class="tl">单季周转率同比变动</td><td>+1.15</td><td>+3.09</td><td>+6.26</td><td><strong>+8.15**</strong></td><td>+6.43**</td><td>+7.54**</td><td>+2.52</td><td>+1.44</td><td>+0.62</td><td class="tc">−1</td><td>−0.41</td><td class="tc">50.1 / 17.3 / 32.6</td></tr>
      <tr><td>RevG</td><td class="tl">单季营收同比增速</td><td>+3.26</td><td>+3.47</td><td>+6.20</td><td>+7.93**</td><td>+6.84**</td><td><strong>+8.20**</strong></td><td>+2.62</td><td>+0.56</td><td>+0.36</td><td class="tc">+1</td><td>−0.69</td><td class="tc">52.9 / 17.3 / 29.8</td></tr>
      <tr><td>dRevA</td><td class="tl">单季营收增量/资产</td><td>+3.61</td><td>+4.17</td><td>+6.86</td><td>+8.03**</td><td>+6.91**</td><td><strong>+8.51**</strong></td><td>+2.78</td><td>+0.76</td><td>+0.19</td><td class="tc">+1</td><td>−0.76</td><td class="tc">54.2 / 16.5 / 29.3</td></tr>
      <tr><td>NpG</td><td class="tl">单季净利同比增速</td><td>+0.96</td><td>+1.02</td><td>+7.47</td><td>+11.20**</td><td>+11.07**</td><td><strong>+15.60**</strong></td><td>+3.60</td><td>+1.32</td><td>−0.10</td><td class="tc">+1</td><td>−0.12</td><td class="tc">39.5 / 21.2 / 39.3</td></tr>
      <tr><td>dOCFA</td><td class="tl">单季经营现金流变动</td><td>+0.14</td><td>−1.04</td><td>+1.25</td><td>+2.29**</td><td>+1.57**</td><td><strong>+3.33**</strong></td><td>+2.69</td><td>+0.31</td><td>+0.73</td><td class="tc">+1</td><td>+0.59</td><td class="tc">29.9 / 12.8 / 57.3</td></tr>
      <tr><td>AG</td><td class="tl">总资产同比增速</td><td>+7.01</td><td><strong>+8.16</strong></td><td>+7.52</td><td>+5.28**</td><td>+3.13**</td><td>+0.70</td><td>−0.90</td><td>−1.70</td><td>−1.39</td><td class="tc">−3</td><td>−2.27</td><td class="tc">88.0 / 9.8 / 2.2</td></tr>
      <tr><td>dLEV</td><td class="tl">资产负债率同比变动</td><td>−2.80</td><td>−2.16</td><td><strong>−2.82</strong></td><td>−2.05*</td><td>−1.04</td><td>+0.59</td><td>+1.79</td><td>+1.20</td><td>+0.78</td><td class="tc">−2</td><td>−2.33</td><td class="tc">90.4 / 9.6 / 0.0</td></tr>
      <tr class="panel-row"><td colspan="14">Panel C：2 阶加速度（增速的变动）因子</td></tr>
      <tr><td>ddROE</td><td class="tl">ROE 环比二阶加速</td><td>−0.43</td><td>−6.46</td><td>−2.78</td><td>−0.81</td><td>−1.99*</td><td><strong>+9.60**</strong></td><td>+1.67</td><td>+1.02</td><td>+1.60</td><td class="tc">+1</td><td>+1.61</td><td class="tc">0.0 / 0.0 / 100.0</td></tr>
      <tr><td>ddROA</td><td class="tl">ROA 环比二阶加速</td><td>+0.43</td><td>−5.71</td><td>−2.27</td><td>−0.63</td><td>−2.45**</td><td><strong>+10.24**</strong></td><td>+2.04</td><td>+1.56</td><td>+1.29</td><td class="tc">+1</td><td>+1.44</td><td class="tc">2.8 / 0.0 / 97.2</td></tr>
      <tr><td>ddGPA</td><td class="tl">毛利环比二阶加速</td><td>−0.15</td><td>−5.07</td><td>−1.77</td><td>−1.28</td><td>−0.95</td><td><strong>+7.78**</strong></td><td>+2.01</td><td>+1.85</td><td>+1.84</td><td class="tc">+1</td><td>+1.83</td><td class="tc">0.0 / 0.0 / 100.0</td></tr>
      <tr><td>ddGPM</td><td class="tl">毛利率环比二阶加速</td><td>−0.27</td><td>−3.80</td><td>−1.85</td><td>−1.57*</td><td>−0.50</td><td><strong>+6.07**</strong></td><td>+0.19</td><td>+1.25</td><td>+1.17</td><td class="tc">+1</td><td>+1.71</td><td class="tc">0.0 / 0.0 / 100.0</td></tr>
      <tr><td>ddRevA</td><td class="tl">营收环比二阶加速</td><td>−0.64</td><td>−2.86</td><td>−0.60</td><td>+0.43</td><td>−1.04</td><td><strong>+5.62**</strong></td><td>+1.79</td><td>+1.01</td><td>+1.21</td><td class="tc">+1</td><td>+1.65</td><td class="tc">4.3 / 0.0 / 95.7</td></tr>
      <tr><td>ddRevG</td><td class="tl">营收增速环比变动</td><td>+0.14</td><td>−3.09</td><td>−0.77</td><td>+0.94</td><td>−1.38*</td><td><strong>+5.73**</strong></td><td>+1.79</td><td>+0.44</td><td>+2.08</td><td class="tc">+1</td><td>+1.57</td><td class="tc">9.7 / 0.0 / 90.3</td></tr>
      <tr><td>ddNpG</td><td class="tl">净利增速环比变动</td><td>−0.65</td><td>−4.21</td><td>−1.99</td><td>+0.08</td><td>−3.14**</td><td><strong>+9.16**</strong></td><td>+2.05</td><td>+1.13</td><td>+1.57</td><td class="tc">+1</td><td>+1.63</td><td class="tc">0.6 / 0.0 / 99.4</td></tr>
      <tr><td>ddOCFA</td><td class="tl">现金流环比二阶加速</td><td>+0.98</td><td>−1.39</td><td>−0.88</td><td>−0.07</td><td>−0.70</td><td>+0.41</td><td><strong>+1.54</strong></td><td>−0.46</td><td>+0.25</td><td class="tc">+2</td><td>−1.32</td><td class="tc">66.8 / 20.0 / 13.2</td></tr>
      <tr><td>dAG</td><td class="tl">资产增速环比变动</td><td>−0.54</td><td>+1.23</td><td>+3.15</td><td>+2.78**</td><td><strong>+5.22**</strong></td><td>+2.82**</td><td>+1.74</td><td>+0.22</td><td>+0.53</td><td class="tc">0</td><td>−0.21</td><td class="tc">40.5 / 29.5 / 30.0</td></tr>
      <tr><td>ddROE_yoy</td><td class="tl">ROE 同比二阶加速</td><td>−7.10</td><td>−8.89</td><td>+2.55</td><td>+6.31**</td><td>+7.33**</td><td><strong>+10.39**</strong></td><td>+2.31</td><td>+2.26</td><td>+0.85</td><td class="tc">+1</td><td>+0.43</td><td class="tc">27.7 / 22.9 / 49.4</td></tr>
      <tr class="panel-row"><td colspan="14">Panel D：估值、股息与规模对照因子（以报告期末市值计价）</td></tr>
      <tr><td>EP</td><td class="tl">盈利收益率</td><td>+5.04</td><td>+5.72</td><td>+6.59</td><td>+5.08*</td><td>+1.28</td><td><strong>+9.70**</strong></td><td>+3.74</td><td>+2.83</td><td>+2.17</td><td class="tc">+1</td><td>−0.50</td><td class="tc">53.2 / 3.0 / 43.8</td></tr>
      <tr><td>BM</td><td class="tl">账面市值比</td><td>−8.56</td><td>−9.08</td><td>−9.79</td><td>−10.92**</td><td><strong>−12.79**</strong></td><td>+9.24**</td><td>+6.05</td><td>+5.38</td><td>+5.54</td><td class="tc">0</td><td>−1.80</td><td class="tc">75.0 / 25.0 / 0.0</td></tr>
      <tr><td>OCFP</td><td class="tl">经营现金流收益率</td><td>−0.57</td><td>−0.28</td><td>+0.51</td><td>+0.80</td><td>−0.65</td><td><strong>+5.80**</strong></td><td>+3.87</td><td>+2.66</td><td>+2.53</td><td class="tc">+1</td><td>+1.84</td><td class="tc">8.1 / 0.0 / 91.9</td></tr>
      <tr><td>DY</td><td class="tl">滚动 12 月股息率</td><td>+0.97</td><td>+0.77</td><td>−0.67</td><td>−1.77</td><td>−3.17*</td><td><strong>+3.30*</strong></td><td>+3.00</td><td>+2.67</td><td>+2.80</td><td class="tc">+1</td><td>−0.55</td><td class="tc">43.5 / 56.5 / 0.0</td></tr>
      <tr><td>SIZE</td><td class="tl">对数总市值</td><td>+5.55</td><td>+5.81</td><td>+5.76</td><td>+6.10*</td><td>+6.90**</td><td><strong>−6.91**</strong></td><td>−5.34</td><td>−4.62</td><td>−4.42</td><td class="tc">+1</td><td>−1.90</td><td class="tc">77.1 / 22.9 / 0.0</td></tr>
      <tr class="mid-rule"><td>RD_L<sup>†</sup></td><td class="tl">研发费用率(2018Q3+)</td><td>−0.68</td><td>−1.42</td><td>−1.91</td><td>−0.82</td><td>−0.83</td><td>−0.27</td><td>+0.42</td><td>+1.24</td><td>+0.81</td><td class="tc">−2</td><td>—</td><td class="tc">—</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em><em>k</em> 季收益为第 <em>t</em> + <em>k</em> − 1 季度末至第 <em>t</em> + <em>k</em> 季度末的含分红后复权全收益（<em>k</em> &lt; 0 表示股价领先于会计报告期，<em>k</em> = +1 包含大多数季报的实际披露日）。<em>k</em> ∈ &#123;−1, 0, +1&#125; 列标注 Benjamini–Hochberg FDR 校正显著性（* <em>q</em> &lt; 0.05，** <em>q</em> &lt; 0.01，基于 Newey–West <code>lag = 4</code>）；加粗数字为各行 |IC| 峰值。「前/同/后」为沿峰值符号计算的正向 Rank IC 在 <em>k</em> ≤ −1、<em>k</em> = 0、<em>k</em> ≥ +1 的占比之和（100%）。<sup>†</sup><code>RD_L</code> 自 2018Q3 会计准则要求利润表单列研发费用起算。</p>

表3与图1清晰揭示了四层关键结构特征：

1. <strong>0 阶静态盈利水平严重「滞后于股价」（股价提前 2–4 季充分计价）：</strong> <code>ROE_L</code>、<code>ROA_L</code>、<code>GPA_L</code> 与 <code>GPM_L</code> 的相关性全部在 <strong><em>k</em>* = −2</strong>（报告期末之前半年！）见顶（<code>ROE_L</code> 高达 <strong>+11.96%</strong>，<code>ROA_L</code> 为 +10.85%，<code>GPA_L</code> 为 +7.35%），相位重心全部左偏至 <strong>−1.78 至 −1.83 季</strong>，75.9%–77.6% 的正向相关发生在报告期结束之前（<em>k</em> ≤ −1）。到了财报真正全部落地之后的 <em>k</em> = +2、+3、+4 季，<code>ROE_L</code> 的相关性分别骤降至 +0.24%（<em>t</em> = +0.15）、−0.71% 与 −1.18%。背后的计量机制一目了然：如表2所示，<code>ROE_L</code> 与 <code>GPA_L</code> 的滞后 1 季秩自相关高达 <strong>0.899 与 0.942</strong>，且 TTM 口径包含过去四个季度本身，因此看到静态高 ROE 时，股价早已在过去 6–12 个月完成了定价（完全印证 Kothari &amp; Sloan, 1992<sup>[3]</sup>）。同样，高资本扩张 <code>AG</code> 亦是高度滞后的「历史牛股标签」（<em>k</em>* = −3 达 +8.16%，<em>CoG</em> = −2.27 季），在 <em>k</em> ≥ +2 后即转为负值（−0.90% 至 −1.70%）。
2. <strong>现金流与应计项明显右移（定价慢于会计利润）：</strong> 同属 0 阶水平，<code>OCFA_L</code>（<em>CoG</em> = −0.92 季）与 <code>FCFA_L</code>（<em>CoG</em> = −0.37 季）的滞后占比高达 26.6% 与 36.2%，在 <em>k</em> = +2 仍保持 +1.92%（<em>t</em> = +1.93）与 +2.52%（<em>t</em> = +2.60）的正相关。与之形成尖锐镜像的是应计项 <code>ACC_L</code>：其在 <em>k</em> = −4 至 −2 呈显著正相关（+3.78% 至 +4.04%，对应股价上涨期伴随利润扩张与应收/存货膨胀），但在 <em>k</em> = +1 迅速翻负（−0.93%），并于 <strong><em>k</em> = +2 砸至 −2.30%（<em>t</em> = −3.48）</strong>，且 <em>k</em> = +3、+4 持续为负（−1.31%、−1.48%）。
3. <strong>1 阶变动于 <em>k</em> = +1 冲出全表最高峰，但内含「披露重叠」：</strong> 盈利与毛利同比变动在 <em>k</em> = −1 与 <em>k</em> = 0 已录得 +10.7% 至 +12.0% 的强劲相关（<em>q</em> &lt; 0.001），随后在 <strong><em>k</em> = +1 进一步冲高至全表峰值</strong>（<code>dROA</code> <strong>+16.44%</strong>，<code>NpG</code> +15.60%，<code>dROE</code> <strong>+15.40%</strong>，<code>SUE_ROE</code> +15.29%，<code>dGPA</code> +12.69%，<code>dRevA</code> +8.51%），重心居中（<em>CoG</em> = −0.76 至 +0.02 季）。在完全剔除季报披露重叠的 <em>k</em> = +2 季，1 阶变动仍留存高度显著的正相关（<code>dGPA</code> +4.43%，<em>t</em> = +3.54；<code>dROA</code> +3.89%，<em>t</em> = +3.07；<code>dROE</code> +3.74%，<em>t</em> = +3.65；<code>dRevA</code> +2.78%，<em>t</em> = +3.05）。此外，2018Q3 准则单列后的研发费用率 <code>RD_L</code> 在任何滞后期均未呈现显著正向预测力（<em>k</em> = +1 为 −0.27%，<em>k</em> = +2 为 +0.42%，<em>k</em> = +3 为 +1.24%，均不显著）。
4. <strong>2 阶环比加速的「负—正断崖」是基数效应与披露时滞的合成品：</strong> 乍看表3 Panel C 极易产生戏剧性误读——<code>ddROE</code> 在 <em>k</em> = −3 为 −6.46%、<em>k</em> = 0 为 −1.99%（<em>q</em> = 0.013），到了 <em>k</em> = +1 却凭空跃升至 <strong>+9.60%（<em>q</em> &lt; 0.001）</strong>（<code>ddROA</code> 由 −2.45% 跃至 <strong>+10.24%</strong>，<code>ddRevA</code> 由 −1.04% 跃至 +5.62%），表面上呈现「100% 滞后（<em>CoG</em> = +1.61 季）」。其实这背后有两个严密的代数原因：（i）由定义 <em>ddROE<sub>t</sub></em> = <em>dROE<sub>t</sub></em> − <em>dROE</em><sub><em>t</em>−1</sub>，其中的负项 <strong>−<em>dROE</em><sub><em>t</em>−1</sub> 恰恰在第 <em>t</em> 季（<em>k</em> = 0）内完成披露</strong>，因此在 <em>k</em> = 0 拉低了 <code>ddROE</code> 与收益的相关性；同理，<em>k</em> = −3 对应 <em>dROE</em><sub><em>t</em>−1</sub> 的早期基数；（ii）正项 +<em>dROE<sub>t</sub></em> 的实际公告日落在第 <em>t</em> + 1 季（<em>k</em> = +1），使 <em>ddROE<sub>t</sub></em> 的全部惊喜集中释放于 <em>k</em> = +1。相比之下，同比二阶加速 <code>ddROE_yoy</code> = <em>dROE<sub>t</sub></em> − <em>dROE</em><sub><em>t</em>−4</sub> 不含上一季负项，其滞后 1 季自相关保持为正（<em>ρ</em><sub>1</sub> = +0.237），因而形态更接近 1 阶变动（<em>k</em> = −1: +6.31%，<em>k</em> = 0: +7.33%，<em>k</em> = +1: +10.39%，仅在 <em>k</em> = −4/−3 呈现基数负谷 −7.10%/−8.89%）。
5. <strong>估值与市值的机械分母反转：</strong> 表3 Panel D 中 <code>BM</code> 在 <em>k</em> ≤ 0 呈 −8.56% 至 −12.79% 的深负相关、<code>SIZE</code> 呈 +5.55% 至 +6.90% 的正相关，纯属分母/分子同源的机械会计恒等式（前期暴涨 → 期末市值上升 → <code>SIZE</code> 变大、<code>BM</code> 与 <code>DY</code> 压低）；因此，检验估值因子的真实作用必须严格锁定在 <em>k</em> ≥ +1 的前瞻窗口，或下一节的披露日/法定调仓日口径。

---

## 四、披露日错觉与真实可交易漂移（PIT 事件研究与法定财报日回测）

表3虽然揭示了相位轮廓，但按报告期末对齐有一个致命陷阱：<strong>一季报、中报、三季报分别在报告期结束后的中位 27、57、28 个自然日发布（全部落在 <em>k</em> = +1 季内），年报则在中位 108 个自然日发布（横跨 <em>k</em> = +1 与 <em>k</em> = +2）</strong>。因此，<em>k</em> = +1 的高 Rank IC 是「不可交易的公告日跳价」与「可交易的事后漂移」的混合体。本节从<strong>精确首次披露日事件研究</strong>与<strong>法定财报截止日模拟实盘</strong>两个完全无前视偏差的口径彻底切开这一错觉。

### 4.1 精确首次披露日还原校验与逐日冲击脉冲

首先，表4A 验证了第二章「利用上年同期比较列 <code>raw_report_date(t−4)</code> 还原精确首次披露日」的效果。对 6 个核心 1/2 阶因子而言，切换至精确披露日（<em>N</em> = 36,958）后，<strong>公告当日（<em>τ</em> = 0）的单日行业内 Rank IC 全部大幅锐化 +1.93 至 +3.50 个百分点</strong>：<code>dROE</code> 由 +9.94%（<em>t</em> = +8.1）跃升至 <strong>+13.01%（<em>t</em> = +9.2）</strong>，<code>dROA</code> 由 +11.19% 跃升至 <strong>+14.53%（<em>t</em> = +10.7）</strong>，<code>ddROE</code> 由 +8.30% 跃升至 <strong>+11.60%（<em>t</em> = +7.2）</strong>，<code>ddROA</code> 由 +9.26% 跃升至 <strong>+12.76%（<em>t</em> = +7.4）</strong>；三日公告窗 [−1, +1] 同步抬升 +1.48 至 +2.64 个百分点。这一锐化幅度从反面以 <em>t</em> &gt; 10 的强度证实了所还原日期的真实性与单日精度。

<p class="tbl-title">表4A 披露日还原精度对照：精确还原首次披露日（<em>N</em> = 36,958）vs 后端旧年截断日（Rank IC, %）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子</th>
        <th>精确日 τ=0</th>
        <th>旧截断 τ=0</th>
        <th>Δ(τ=0)</th>
        <th>精确 [−1,+1] (<em>t</em>)</th>
        <th>旧截断 [−1,+1] (<em>t</em>)</th>
        <th>精确 [+2,+20] (<em>t</em>)</th>
        <th>旧截断 [+2,+20] (<em>t</em>)</th>
        <th>精确 [+2,+60] (<em>t</em>)</th>
        <th>旧截断 [+2,+60] (<em>t</em>)</th>
        <th class="tc" colspan="2">识别改进</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="12">Panel A：披露日还原精度检验——精确还原首次披露日（<em>N</em> = 36,958）vs 后端旧年截断日（Rank IC, %；括号内为 NW <em>t</em>）</td></tr>
      <tr><td>dROE</td><td>+13.01</td><td>+9.94</td><td>+3.07</td><td>+14.58 (+10.5)</td><td>+12.10 (+9.2)</td><td>+0.82 (+1.2)</td><td>+0.93 (+1.3)</td><td>+4.75 (+4.2)</td><td>+4.23 (+3.6)</td><td class="tc" colspan="2">锐化 +3.07 pp</td></tr>
      <tr><td>dROA</td><td>+14.53</td><td>+11.19</td><td>+3.34</td><td>+16.38 (+12.3)</td><td>+13.87 (+10.2)</td><td>+1.19 (+1.3)</td><td>+1.03 (+1.2)</td><td>+5.59 (+3.7)</td><td>+4.88 (+3.3)</td><td class="tc" colspan="2">锐化 +3.34 pp</td></tr>
      <tr><td>dRevA</td><td>+6.52</td><td>+4.59</td><td>+1.93</td><td>+7.95 (+6.8)</td><td>+6.47 (+5.5)</td><td>+0.41 (+0.5)</td><td>+0.61 (+0.7)</td><td>+3.40 (+3.1)</td><td>+3.26 (+3.1)</td><td class="tc" colspan="2">锐化 +1.93 pp</td></tr>
      <tr><td>ddROE</td><td>+11.60</td><td>+8.30</td><td>+3.30</td><td>+11.34 (+7.4)</td><td>+8.76 (+6.1)</td><td>+2.46 (+3.4)</td><td>+2.57 (+4.1)</td><td>+2.30 (+3.0)</td><td>+1.49 (+1.8)</td><td class="tc" colspan="2">锐化 +3.30 pp</td></tr>
      <tr><td>ddROA</td><td>+12.76</td><td>+9.26</td><td>+3.50</td><td>+12.41 (+7.7)</td><td>+9.77 (+6.3)</td><td>+2.82 (+3.2)</td><td>+2.70 (+3.7)</td><td>+2.94 (+3.8)</td><td>+2.23 (+2.9)</td><td class="tc" colspan="2">锐化 +3.50 pp</td></tr>
      <tr><td>ddRevA</td><td>+7.36</td><td>+4.92</td><td>+2.44</td><td>+6.91 (+4.3)</td><td>+5.22 (+3.7)</td><td>+1.45 (+2.2)</td><td>+1.07 (+1.8)</td><td>+1.54 (+2.9)</td><td>+1.12 (+2.3)</td><td class="tc" colspan="2">锐化 +2.44 pp</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em><em>τ</em> = 0 定义为精确首次披露日当天或之后的第一个交易日（因 A 股公告多于前一日盘后或周末见报/挂网巨潮资讯，<code>px[0]/px[−1] − 1</code> 对应首个可反应交易日收益）；[+2, +20] 与 [+2, +60] 严格以 <em>τ</em> + 1 日收盘价作为入场基准，并要求入场日存在真实成交（停牌股顺延或剔除）。</p>

![精确首次披露日逐日冲击脉冲、全事件窗轨迹与信息吸收三阶段结构分解](/photos/经济/a-share-intra-industry-fundamental-factors/fig2_pit_event_study.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图2 精确首次披露日（<em>τ</em> = 0，<em>N</em> = 36,958）事件研究：（a）[−5, +5] 逐日冲击脉冲（含旧年截断日 <code>dROE</code> 对照叉号）；（b）全事件窗累计 Rank IC 轨迹（* <em>q</em> &lt; 0.05，** <em>q</em> &lt; 0.01）；（c）按经济学方向分解的事前抢跑 / 公告跳价 / 事后漂移三阶段占比</p>

观察图2(a) 的逐日 [−5, +5] 脉冲曲线，不同阶次因子在财报落地的 48 小时内呈现出极具冲击力的行为分化：

- <strong>0 阶 <code>ROE_L</code>——典型「买预期、卖事实（见光死）」：</strong> 在 <em>τ</em> = −2 与 −1 尚有 +3.81% 与 +4.27% 的最后冲刺，到了公告当日 <em>τ</em> = 0 反而骤冷至 <strong>+0.90%</strong>（<em>τ</em> = +1 仅 +0.70%），从 <em>τ</em> = +2 起<strong>连续四个交易日翻负</strong>（−1.15%、−0.69%、−1.64%、−1.49%），累计 [+2, +20] 录得 <strong>−2.77%（<em>t</em> = −1.8）</strong>。
- <strong>1 阶 <code>dROE</code>——「渐进抢跑 + 爆发跳价 + 缓慢二段漂移」：</strong> 公告前五日持续升温（−5: +2.03%，−3: +2.96%，−2: +4.08%，−1: +4.54%），反映业绩预告、产业链高频数据与盈利延续性预期；公告当日 <em>τ</em> = 0 竖直拔起至 <strong>+13.01%</strong>，次日 <em>τ</em> = +1 消化涨停与隔夜反应（+5.58%），<em>τ</em> = +2、+3 回落至 +1.53%、+0.91%，<em>τ</em> = +4 归零（+0.08%）。
- <strong>2 阶 <code>ddROE</code>——「事前几乎失明 + 公告日剧烈错愕 + 首月快速补涨」：</strong> 与 <code>dROE</code> 形成惊人反差，<code>ddROE</code> 在 <em>τ</em> = −2（<strong>+0.31%</strong>）与 <em>τ</em> = −1（<strong>+0.54%</strong>）几乎完全没有提前泄漏；但财报一经披露，<em>τ</em> = 0 单日瞬间暴冲至 <strong>+11.60%</strong>（几乎追平 <code>dROE</code>！），<em>τ</em> = +1 为 +4.90%，<em>τ</em> = +2、+3 仍保持 +2.04%、+1.25% 的较强余震（<code>ddRevA</code> 亦如此：<em>τ</em> = −1 为 −0.45%，<em>τ</em> = 0 骤升至 +7.36%）。这说明市场参与者能够线性外推高 ROE 与既有增长趋势，却<strong>反复被环比增速的二阶拐点打个措手不及</strong>。
- <strong>应计项 <code>ACC_L</code>——「事前视而不见 + 公告日初觉异常 + 长期缓跌」：</strong> <em>τ</em> = −1 甚至微正（+1.35%），<em>τ</em> = 0 随着现金流量表全文落地才猛然转负（<strong>−3.34%</strong>），并在随后半年至一年持续阴跌。

### 4.2 全事件窗吸收结构、漂移节律与披露季节性

<p class="tbl-title">表4B 精确首次披露日（<em>τ</em> = 0）全事件窗行业内 Spearman Rank IC（%）与三阶段信息吸收占比</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子</th>
        <th>[−120,−61]</th>
        <th>[−60,−21]</th>
        <th>[−20,−2]</th>
        <th>[−1,+1]</th>
        <th>[+2,+20]</th>
        <th>[+2,+60]</th>
        <th>[+3,+60]</th>
        <th>[+61,+120]</th>
        <th>[+2,+120]</th>
        <th>[+121,+250]</th>
        <th class="tc">前/公/后 (%)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="12">Panel A：0 阶静态水平与现金流质量因子</td></tr>
      <tr><td>ROE_L</td><td>+10.88</td><td>+1.81</td><td>+4.54</td><td>+3.34*</td><td>−2.77</td><td>+1.57</td><td>+1.67</td><td>−0.95</td><td>−0.06</td><td>−2.90</td><td class="tc">77.8 / 15.1 / 7.1</td></tr>
      <tr><td>ROA_L</td><td>+10.42</td><td>+1.07</td><td>+4.30</td><td>+2.74</td><td>−1.69</td><td>+1.90</td><td>+2.05</td><td>−0.99</td><td>+0.34</td><td>−2.39</td><td class="tc">77.3 / 13.4 / 9.3</td></tr>
      <tr><td>GPA_L</td><td>+6.86</td><td>−0.45</td><td>+2.69</td><td>+2.61*</td><td>−0.95</td><td>+2.40</td><td>+2.30</td><td>−1.75</td><td>+0.04</td><td>−1.60</td><td class="tc">65.6 / 18.0 / 16.5</td></tr>
      <tr><td>GPM_L</td><td>+5.68</td><td>−0.64</td><td>+0.77</td><td>+2.61*</td><td>+0.06</td><td>+3.08</td><td>+3.01</td><td>−2.67</td><td>+0.11</td><td>−0.47</td><td class="tc">53.1 / 21.5 / 25.4</td></tr>
      <tr><td>ATO_L</td><td>+2.01</td><td>+0.30</td><td>+2.34</td><td>+0.32</td><td>−1.79</td><td>−0.26</td><td>−0.37</td><td>+1.22</td><td>−0.01</td><td>−1.54</td><td class="tc">75.1 / 5.2 / 19.7</td></tr>
      <tr><td>OCFA_L</td><td>+4.57</td><td>+1.06</td><td>+2.21</td><td><strong>+2.87**</strong></td><td>−0.79</td><td>+2.29</td><td>+2.02</td><td>+1.16</td><td>+1.56</td><td>−0.35</td><td class="tc">55.4 / 20.2 / 24.4</td></tr>
      <tr><td>FCFA_L</td><td>+3.38</td><td>+2.64</td><td>+1.92</td><td><strong>+3.32**</strong></td><td>−0.45</td><td>+2.50</td><td>+2.09</td><td>+1.66</td><td>+2.25</td><td>+1.08</td><td class="tc">48.1 / 20.1 / 31.8</td></tr>
      <tr><td>ACC_L</td><td>+2.37</td><td>−1.56</td><td>+0.88</td><td>−1.81*</td><td>−0.77</td><td>−1.74</td><td>−1.24</td><td>−2.64</td><td>−2.79*</td><td>−1.84</td><td class="tc">16.3 / 18.9 / 64.8</td></tr>
      <tr><td>LEV_L</td><td>−2.32</td><td>+0.85</td><td>−0.26</td><td>+0.57</td><td>−2.18</td><td>−1.51</td><td>−1.64</td><td>+1.15</td><td>−0.34</td><td>−1.21</td><td class="tc">48.6 / 0.0 / 51.4</td></tr>
      <tr class="panel-row"><td colspan="12">Panel B：1 阶同比变动与扩张速度因子</td></tr>
      <tr><td>dROE</td><td>+11.34</td><td>+8.81</td><td>+8.80</td><td><strong>+14.58**</strong></td><td>+0.82</td><td><strong>+4.75**</strong></td><td>+4.55</td><td>+2.25</td><td>+5.55**</td><td>−1.09</td><td class="tc">57.3 / 28.9 / 13.9</td></tr>
      <tr><td>SUE_ROE</td><td>+10.98</td><td>+8.39</td><td>+7.73</td><td><strong>+15.11**</strong></td><td>+0.71</td><td><strong>+4.79**</strong></td><td>+4.19</td><td>+2.39</td><td>+5.71**</td><td>−1.18</td><td class="tc">54.9 / 30.6 / 14.5</td></tr>
      <tr><td>dROA</td><td>+12.98</td><td>+7.83</td><td>+8.81</td><td><strong>+16.38**</strong></td><td>+1.19</td><td><strong>+5.59**</strong></td><td>+5.25</td><td>+2.24</td><td>+6.16**</td><td>−1.70</td><td class="tc">55.0 / 30.4 / 14.5</td></tr>
      <tr><td>dGPA</td><td>+12.22</td><td>+5.99</td><td>+7.56</td><td><strong>+12.41**</strong></td><td>+0.78</td><td><strong>+5.01**</strong></td><td>+4.50</td><td>+2.34</td><td>+6.21**</td><td>−0.63</td><td class="tc">56.6 / 27.3 / 16.1</td></tr>
      <tr><td>dGPM</td><td>+7.36</td><td>+5.05</td><td>+5.35</td><td><strong>+7.92**</strong></td><td>+0.41</td><td>+2.59*</td><td>+2.40</td><td>+2.61</td><td>+4.26**</td><td>−0.16</td><td class="tc">57.5 / 25.6 / 16.8</td></tr>
      <tr><td>dATO</td><td>+6.76</td><td>+5.77</td><td>+4.10</td><td><strong>+5.73**</strong></td><td>+0.44</td><td><strong>+2.73**</strong></td><td>+2.54</td><td>+0.80</td><td>+3.28**</td><td>+0.10</td><td class="tc">64.0 / 22.0 / 13.9</td></tr>
      <tr><td>RevG</td><td>+7.85</td><td>+4.36</td><td>+4.61</td><td><strong>+8.06**</strong></td><td>+0.15</td><td><strong>+2.92**</strong></td><td>+2.59</td><td>+0.71</td><td>+3.61**</td><td>−1.30</td><td class="tc">59.0 / 28.3 / 12.7</td></tr>
      <tr><td>dRevA</td><td>+7.90</td><td>+4.21</td><td>+4.55</td><td><strong>+7.95**</strong></td><td>+0.41</td><td><strong>+3.40**</strong></td><td>+3.01</td><td>+0.98</td><td>+3.83**</td><td>−1.33</td><td class="tc">57.5 / 27.4 / 15.1</td></tr>
      <tr><td>NpG</td><td>+11.72</td><td>+7.49</td><td>+8.45</td><td><strong>+15.95**</strong></td><td>+0.49</td><td><strong>+4.93**</strong></td><td>+4.66</td><td>+2.23</td><td>+5.31**</td><td>−2.16</td><td class="tc">54.5 / 31.4 / 14.1</td></tr>
      <tr><td>dOCFA</td><td>+2.21</td><td>+1.59</td><td>+1.29</td><td><strong>+4.59**</strong></td><td>+0.59</td><td>+1.85*</td><td>+1.52</td><td>+1.17</td><td>+2.10*</td><td>−0.14</td><td class="tc">40.1 / 36.1 / 23.8</td></tr>
      <tr><td>AG</td><td>+5.04</td><td>−0.39</td><td>+2.82</td><td>+0.33</td><td>−1.57</td><td>−1.14</td><td>−1.02</td><td>−0.98</td><td>−1.68</td><td>−3.58</td><td class="tc">6.4 / 0.0 / 93.6</td></tr>
      <tr><td>dLEV</td><td>−1.37</td><td>+0.07</td><td>+0.02</td><td>−0.63</td><td>+1.65</td><td>+1.79</td><td>+1.73</td><td>+1.44</td><td>+2.90**</td><td>+2.14</td><td class="tc">1.7 / 0.0 / 98.3</td></tr>
      <tr class="panel-row"><td colspan="12">Panel C：2 阶加速度因子</td></tr>
      <tr><td>ddROE</td><td>−1.49</td><td>+1.92</td><td>+3.21</td><td><strong>+11.34**</strong></td><td>+2.46*</td><td><strong>+2.30**</strong></td><td>+1.87</td><td>+0.86</td><td>+2.36**</td><td>+0.46</td><td class="tc">25.5 / 56.5 / 18.0</td></tr>
      <tr><td>ddROA</td><td>−1.54</td><td>+2.00</td><td>+3.28</td><td><strong>+12.41**</strong></td><td>+2.82*</td><td><strong>+2.94**</strong></td><td>+2.42</td><td>+0.99</td><td>+2.91**</td><td>+0.79</td><td class="tc">23.6 / 55.4 / 21.1</td></tr>
      <tr><td>ddGPA</td><td>−0.38</td><td>+1.99</td><td>+2.65</td><td><strong>+10.37**</strong></td><td>+2.19*</td><td><strong>+2.02**</strong></td><td>+1.58</td><td>+1.56</td><td>+3.19**</td><td>+1.37</td><td class="tc">23.3 / 52.0 / 24.8</td></tr>
      <tr><td>ddRevA</td><td>−0.20</td><td>+1.31</td><td>+1.23</td><td><strong>+6.91**</strong></td><td>+1.45</td><td><strong>+1.54**</strong></td><td>+1.15</td><td>+0.47</td><td>+2.07**</td><td>+1.60</td><td class="tc">19.5 / 52.9 / 27.6</td></tr>
      <tr><td>ddRevG</td><td>−0.34</td><td>+1.17</td><td>+1.66</td><td><strong>+6.99**</strong></td><td>+1.89*</td><td><strong>+2.65**</strong></td><td>+1.96</td><td>+0.22</td><td>+2.75**</td><td>+1.24</td><td class="tc">20.3 / 50.1 / 29.5</td></tr>
      <tr><td>ddNpG</td><td>−1.45</td><td>+0.69</td><td>+3.16</td><td><strong>+12.46**</strong></td><td>+1.75</td><td><strong>+2.98**</strong></td><td>+2.46</td><td>+1.21</td><td>+2.72**</td><td>+1.01</td><td class="tc">17.9 / 57.9 / 24.2</td></tr>
      <tr><td>ddOCFA</td><td>−0.10</td><td>+0.18</td><td>−0.59</td><td><strong>+2.57**</strong></td><td>+0.11</td><td>+0.36</td><td>+0.20</td><td>+0.27</td><td>+0.37</td><td>−0.03</td><td class="tc">5.2 / 76.1 / 18.7</td></tr>
      <tr><td>ddROE_yoy</td><td>+6.94</td><td>+6.14</td><td>+5.86</td><td><strong>+9.76**</strong></td><td>+0.54</td><td><strong>+2.67**</strong></td><td>+2.43</td><td>+2.40</td><td>+4.04**</td><td>+0.25</td><td class="tc">55.7 / 28.7 / 15.7</td></tr>
      <tr><td>ddRevA_yoy</td><td>+5.04</td><td>+4.08</td><td>+2.82</td><td><strong>+4.96**</strong></td><td>+1.20</td><td><strong>+3.25**</strong></td><td>+3.16</td><td>+1.54</td><td>+4.31**</td><td>+1.23</td><td class="tc">52.1 / 21.6 / 26.3</td></tr>
      <tr class="panel-row"><td colspan="12">Panel D：估值、股息与规模对照因子（以精确披露日市值计价）</td></tr>
      <tr><td>EP</td><td>+5.21</td><td>−2.04</td><td>+0.76</td><td>+1.99</td><td>−0.21</td><td>+5.50*</td><td>+5.31</td><td>+2.90</td><td>+5.51*</td><td>+2.04</td><td class="tc">32.4 / 10.8 / 56.8</td></tr>
      <tr><td>BM</td><td>−10.20</td><td>−7.43</td><td>−8.27</td><td><strong>−2.56**</strong></td><td>+4.98**</td><td><strong>+8.26**</strong></td><td>+7.87</td><td>+5.98</td><td>+10.29**</td><td>+8.01</td><td class="tc">0.0 / 0.0 / 100.0</td></tr>
      <tr><td>OCFP</td><td>+0.01</td><td>−0.84</td><td>−0.46</td><td>+2.07*</td><td>+0.26</td><td><strong>+4.08**</strong></td><td>+3.56</td><td>+3.59</td><td>+4.54**</td><td>+2.71</td><td class="tc">0.1 / 16.6 / 83.3</td></tr>
      <tr><td>DY</td><td>+0.66</td><td>−4.08</td><td>−1.98</td><td>−0.21</td><td>+0.41</td><td><strong>+4.56**</strong></td><td>+4.43</td><td>+2.27</td><td>+4.08*</td><td>+3.96</td><td class="tc">5.7 / 0.0 / 94.3</td></tr>
      <tr><td>SIZE</td><td>+8.64</td><td>+1.38</td><td>+5.07</td><td>+4.14*</td><td>−8.48**</td><td>−6.10</td><td>−5.79</td><td>−5.19</td><td>−8.89*</td><td>−8.40</td><td class="tc">0.0 / 0.0 / 100.0</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>仅纳入拥有精确单日首次披露日的样本（<em>N</em> = 36,958，覆盖 67 个季度；<code>SUE_ROE</code> 63 季，<code>ddROE_yoy</code> 64 季）。[−1,+1]、[+2,+20]、[+2,+60]、[+2,+120] 四列标注 BH-FDR 校正显著性（* <em>q</em> &lt; 0.05，** <em>q</em> &lt; 0.01）。[+3,+60] 将入场点进一步延后至 <em>τ</em> + 2 日收盘，用于检验一字涨跌停锁死影响。「前/公/后」按经济学预期方向将 [−120,−2]、[−1,+1] 与 [+2,+250]（即 [+2,+60]+[+61,+120]+[+121,+250]）三段非重叠正向 IC 归一化为 100%。</p>

从表4B 与图2(c) 可以提炼出三项核心证据，<strong>全面支持假说 H1 并揭示了 1 阶与 2 阶漂移的「时间差」</strong>：

1. <strong>公告窗意外占比随阶次呈「15% → 29% → 57%」阶梯跃升：</strong> 0 阶 <code>ROE_L</code> 的信息吸收结构为 <strong>77.8% 事前 / 15.1% 公告 / 7.1% 事后</strong>（<code>ROA_L</code> 为 77.3% / 13.4% / 9.3%）；1 阶 <code>dROE</code> 为 <strong>57.3% / 28.9% / 13.9%</strong>（<code>SUE_ROE</code>、<code>dROA</code>、<code>dRevA</code>、<code>NpG</code> 全部紧密聚拢在事前 55%–58%、公告 27%–31%、事后 14%–15%）；而 2 阶加速 <code>ddROE</code> 骤变为 <strong>25.5% 事前 / 56.5% 公告 / 18.0% 事后</strong>（<code>ddROA</code> 55.4% 公告，<code>ddNpG</code> 57.9% 公告，<code>ddRevA</code> 52.9% 公告）。另一方面，应计项 <code>ACC_L</code> 的三阶段占比为 <strong>16.3% / 18.9% / 64.8%</strong>（[+2, +120] 达 −2.79%，<em>q</em> = 0.010；[+2, +250] 达 −3.32%，<em>t</em> = −2.73），自由现金流 <code>FCFA_L</code>（31.8% 事后）与经营现金流 <code>OCFA_L</code>（24.4% 事后）的事后占比亦是 <code>ROE_L</code>（7.1%）的 3.4 至 4.5 倍。
2. <strong>披露日错觉吃掉 69% 的表观 IC，但真实 PEAD 经得起涨停延后检验：</strong> 对比表3 <code>dROE</code> 在 <em>k</em> = +1 的 +15.40% 与表4B 严格事后 [+2, +60] 的 <strong>+4.75%（<em>t</em> = +4.2，<em>q</em> = 0.001）</strong>，约 <strong>69.2%</strong> 的表观滞后相关源于财报于次季披露造成的公告窗混入（<code>ddROE</code> 更是从 +9.60% 降至 +2.30%，76.0% 为公告窗混入）。然而，即便将入场日推迟整整两个完整交易日至 <strong><em>τ</em> + 2 日收盘（[+3, +60]）</strong>以避开财报利好涨停无法买入的摩擦，1 阶与 2 阶漂移几乎毫发无损：<code>dROA</code> +5.25%（<em>t</em> = +3.5）、<code>dROE</code> +4.55%（<em>t</em> = +3.9）、<code>dGPA</code> +4.50%（<em>t</em> = +2.7）、<code>dRevA</code> +3.01%（<em>t</em> = +2.8）、<code>ddROA</code> +2.42%（<em>t</em> = +3.1）、<code>ddROE</code> +1.87%（<em>t</em> = +2.4）。
3. <strong>1 阶与 2 阶事后漂移的节律迥异：</strong> 在披露后<strong>首月 [+2, +20]</strong>，几乎所有 1 阶因子都处于平淡期（<code>dROE</code> 仅 +0.82%，<em>t</em> = +1.2；<code>dRevA</code> +0.41%，<em>t</em> = +0.5，均不显著），反而是 <strong>2 阶加速因子迅速发力</strong>（<code>ddROA</code> <strong>+2.82%</strong>，<em>q</em> = 0.016；<code>ddROE</code> <strong>+2.46%</strong>，<em>q</em> = 0.014；<code>ddGPA</code> +2.19%，<em>q</em> = 0.046），且几乎在首月内就走完了 [+2, +120] 的全部漂移幅度（<code>ddROE</code>：+2.46% → +2.30% → +2.36%）。相反，1 阶因子是在<strong>第 2 至第 6 个月</strong>持续积累超额收益（<code>dROE</code> 从 [+2, +20] 的 +0.82% 抬升至 [+2, +60] 的 <strong>+4.75%</strong> 与 [+2, +120] 的 <strong>+5.55%</strong>，<em>q</em> &lt; 0.001），随后在第 7 至第 12 个月 <strong>[+121, +250] 出现 −1.09% 的温和反转</strong>（<code>NpG</code> 反转 −2.16%，<code>dROA</code> 反转 −1.70%）。这一「首季续漂、半年见顶、满年回吐」的波形，与表2 实测的季度盈余序列自相关（<em>ρ</em><sub>1</sub> = +0.301，<em>ρ</em><sub>2</sub> = +0.191，<em>ρ</em><sub>4</sub> = −0.185）严丝合缝，构成了 Bernard &amp; Thomas (1989)<sup>[2]</sup> 「投资者对季报盈余自相关低估（天真季节随机游走预期）」在 A 股的教科书级证据。

<p class="tbl-title">表4C 分报告期（Q1—Q4）公告窗 [−1, +1] 与事后 60 日 PEAD Rank IC（%）——四月叠期效应</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl" rowspan="2">因子</th>
        <th class="tc" colspan="2">一季报 Q1（4月底）</th>
        <th class="tc" colspan="2">半年报 Q2（8月底）</th>
        <th class="tc" colspan="2">三季报 Q3（10月底）</th>
        <th class="tc" colspan="2">年报 Q4（次年3–4月）</th>
      </tr>
      <tr>
        <th>公告窗</th>
        <th>Post60</th>
        <th>公告窗</th>
        <th>Post60</th>
        <th>公告窗</th>
        <th>Post60</th>
        <th>公告窗</th>
        <th>Post60</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>ROE_L</td><td>+2.0</td><td>+5.1</td><td>+1.6</td><td>−6.4</td><td>+5.3*</td><td>+6.1**</td><td>+4.5</td><td>+1.8</td></tr>
      <tr><td>dROE</td><td>+20.2**</td><td>+9.5**</td><td>+12.9**</td><td>−0.1</td><td>+17.0**</td><td>+4.8</td><td>+7.8**</td><td>+4.7**</td></tr>
      <tr><td>SUE_ROE</td><td>+19.4**</td><td>+10.5**</td><td>+15.9**</td><td>+0.2</td><td>+17.5**</td><td>+4.6*</td><td>+7.2**</td><td>+3.8*</td></tr>
      <tr><td>dRevA</td><td>+10.9**</td><td>+7.7**</td><td>+6.5**</td><td>−1.7</td><td>+8.4**</td><td>+4.1**</td><td>+5.8**</td><td>+3.6*</td></tr>
      <tr><td>ddROE</td><td>+9.1**</td><td>+1.3</td><td>+14.2**</td><td>+1.2</td><td>+16.0**</td><td>+3.8*</td><td>+5.7**</td><td>+3.0*</td></tr>
      <tr><td>ddRevA</td><td>+6.8**</td><td>+2.3*</td><td>+7.4*</td><td>+0.8</td><td>+9.1**</td><td>+1.1</td><td>+4.2*</td><td>+1.9</td></tr>
      <tr><td>OCFA_L</td><td>+3.2</td><td>+2.2</td><td>+1.3</td><td>+0.4</td><td>+4.5**</td><td>+4.9**</td><td>+2.4</td><td>+1.7</td></tr>
      <tr><td>ACC_L</td><td>−2.7</td><td>+1.2</td><td>−1.4</td><td>−6.1**</td><td>−2.6*</td><td>−1.7</td><td>−0.5</td><td>−0.3</td></tr>
      <tr><td>AG</td><td>−0.3</td><td>+1.5</td><td>−0.4</td><td>−7.8**</td><td>+0.8</td><td>+1.4</td><td>+1.2</td><td>+0.6</td></tr>
      <tr><td>EP</td><td>+0.5</td><td>+7.1</td><td>+2.5</td><td>−0.8</td><td>+4.1</td><td>+11.0**</td><td>+0.8</td><td>+5.0</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>* 表示 |<em>t</em><sub>NW</sub>| ≥ 1.96，** 表示 |<em>t</em><sub>NW</sub>| ≥ 2.58（分季序列 <code>lag = 2</code>，每季 16–17 个独立年度截面）。Q1 与 Q4 在 4 月下旬存在 39.8% 的 ≤3 自然日同窗叠期披露。</p>

表4C 进一步曝光了 A 股独具特色的<strong>财报日历季节性</strong>：（1）<strong>一季报（Q1）是全年信息含金量与 PEAD 最强的报告期</strong>——<code>dROE</code> 公告窗冲击高达 <strong>+20.2%**</strong>、事后 60 日继续漂移 <strong>+9.5%**</strong>（<code>SUE_ROE</code> 高达 <strong>+10.5%**</strong>，<code>dRevA</code> +7.7%**），这既因为一季报定调全年景气开局且业绩真空期最长（上一次财报为半年前的三季报），也因为一季报结束至次月法定截止仅有短短 27 天（中位），事前抢跑时间最短。（2）<strong>年报（Q4）的独立冲击明显被 4 月叠期稀释</strong>——由于披露滞后长达 108 天、业绩预告与快报已充分泄密，加之 39.8% 的公司与次年 Q1 在 3 日内捆绑发布，<code>dROE</code> 年报公告窗仅为 +7.8%**（不足一季报四成）。（3）<strong>半年报（Q2）后出现显著的风格切换</strong>——尽管 Q2 盈余公告窗反应强劲（<code>dROE</code> +12.9%**），但事后 60 日（9—11 月）<code>dROE</code> 与 <code>SUE_ROE</code> 漂移归零（−0.1% 与 +0.2%），高 <code>ROE_L</code> 甚至回撤 −6.4%，而同一窗口内<strong>低应计（<code>ACC_L</code> = −6.1%**，<em>t</em> = −6.7）与低扩产（<code>AG</code> = −7.8%**，<em>t</em> = −3.7）</strong>爆发全年最强防御效应。（4）<strong>三季报（Q3）后盈利动量与估值共振</strong>（<code>dROE</code> +4.8%，<code>ddROE</code> +3.8%*，<code>EP</code> 高达 <strong>+11.0%**</strong>，<code>ROE_L</code> +6.1%**，<code>OCFA_L</code> +4.9%**），精准对应 A 股经典的年底「估值切换」窗口。

### 4.3 法定财报截止日（4/30、8/31、10/31）100% 可交易组合回测

事件研究对不同公司的公告日错开对齐，而在真实组合管理中，投资者通常于三个法定披露截止日（<strong>4 月 30 日、8 月 31 日、10 月 31 日</strong>）之后的<strong>首个交易日收盘</strong>统一调仓（每年 3 次，2010-05-04 至 2026-11-02 共 <strong>50 期</strong>、约 16.5 年），仅使用截至法定日已披露的最新季报与前一日收盘市值。在每个申万一级行业内部将标的按因子均分为 5 组（<code>Q1</code> 最低至 <code>Q5</code> 最高），跨行业汇总构成<strong>行业中性多空组合（Q5 − Q1）</strong>，同时测试<strong>等权（EW）</strong>、<strong>单股上限 5% 市值加权（VW）</strong>以及<strong>剔除全市场最小 30% 壳市值股（ex-shell30）</strong>三种口径，并按实际双边换手扣除单边 15 bps（双边 30 bps）交易成本。

![法定财报日单因子可交易 IC 森林图与多空组合扣费前后年化收益](/photos/经济/a-share-intra-industry-fundamental-factors/fig3_tradable_portfolios.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图3 法定财报截止日（4/30、8/31、10/31，<em>T</em> = 50 期，2010-05-04 至 2026-11-02）100% 可交易检验：（a）行业内 Spearman Rank IC 及 95% NW 置信区间（* <em>q</em> &lt; 0.05，** <em>q</em> &lt; 0.01）；（b）行业中性多空组合扣费前后年化收益对比（<code>−ACC_L</code> 已按做多低应计 Q1、做空高应计 Q5 翻正方向并扣除换手成本）</p>

<p class="tbl-title">表5 法定财报截止日（4/30、8/31、10/31）行业中性可交易五分位组合绩效总表（%/年，<em>T</em> = 50 期）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子 / 复合组合</th>
        <th>IC (%)</th>
        <th>FDR <em>q</em></th>
        <th>Q1</th>
        <th>Q3</th>
        <th>Q5</th>
        <th>EW毛多空</th>
        <th>EW净多空</th>
        <th><em>t</em><sub>NW</sub></th>
        <th>净夏普</th>
        <th>年换手%</th>
        <th>最大回撤</th>
        <th>VW净 (<em>t</em>)</th>
        <th>去壳30 IC/净</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="14">Panel A：0 阶静态水平与现金流质量因子</td></tr>
      <tr><td>ROE_L</td><td>+0.46</td><td>0.854</td><td>+9.9</td><td>+9.3</td><td>+9.2</td><td>−0.67</td><td>−1.12</td><td>−0.28</td><td>−0.11</td><td>153</td><td>−32.5</td><td>+0.38 (+0.2)</td><td>+2.81 / +0.73</td></tr>
      <tr><td>GPA_L</td><td>+0.58</td><td>0.777</td><td>+11.3</td><td>+9.0</td><td>+10.1</td><td>−1.17</td><td>−1.54</td><td>−0.42</td><td>−0.15</td><td>124</td><td>−42.7</td><td>+0.27 (+0.1)</td><td>+2.09 / +2.21</td></tr>
      <tr><td>OCFA_L</td><td>+1.85</td><td>0.182</td><td>+7.9</td><td>+9.4</td><td>+12.0</td><td>+4.08</td><td>+3.41</td><td>+2.31</td><td>+0.50</td><td>228</td><td>−17.8</td><td>+4.16 (+2.0)</td><td>+3.76 / +4.66</td></tr>
      <tr><td>FCFA_L</td><td>+2.39</td><td>0.086</td><td>+8.4</td><td>+11.1</td><td>+11.6</td><td>+3.13</td><td>+2.48</td><td>+1.51</td><td>+0.34</td><td>223</td><td>−19.6</td><td>+0.74 (+0.5)</td><td>+3.74 / +3.50</td></tr>
      <tr><td>ACC_L</td><td>−2.47*</td><td>0.016</td><td>+12.4</td><td>+10.2</td><td>+6.9</td><td>−5.44</td><td><strong>−6.14</strong></td><td>−3.95</td><td>−0.84</td><td>239</td><td>−66.1</td><td>−5.49 (−2.2)</td><td>−2.44 / −5.37</td></tr>
      <tr class="panel-row"><td colspan="14">Panel B：1 阶同比变动与扩张速度因子</td></tr>
      <tr><td>SUE_ROE</td><td>+5.44**</td><td>&lt;0.001</td><td>+5.2</td><td>+7.3</td><td>+17.1</td><td>+11.84</td><td><strong>+10.71</strong></td><td>+7.26</td><td>+1.19</td><td>383</td><td>−6.1</td><td>+10.67 (+4.6)</td><td>+5.24 / +8.69</td></tr>
      <tr><td>dROA</td><td>+5.70**</td><td>&lt;0.001</td><td>+5.1</td><td>+9.0</td><td>+16.6</td><td>+11.48</td><td><strong>+10.40</strong></td><td>+6.11</td><td>+1.16</td><td>368</td><td>−7.8</td><td>+7.60 (+2.3)</td><td>+5.62 / +8.64</td></tr>
      <tr><td>dGPA</td><td>+5.69**</td><td>0.001</td><td>+4.1</td><td>+10.3</td><td>+14.4</td><td>+10.33</td><td><strong>+9.34</strong></td><td>+4.87</td><td>+1.11</td><td>338</td><td>−12.9</td><td>+9.45 (+2.5)</td><td>+6.27 / +9.84</td></tr>
      <tr><td>dROE</td><td>+5.41**</td><td>&lt;0.001</td><td>+5.8</td><td>+9.4</td><td>+15.7</td><td>+9.86</td><td><strong>+8.76</strong></td><td>+5.74</td><td>+1.06</td><td>376</td><td>−8.2</td><td>+7.21 (+2.7)</td><td>+5.38 / +6.77</td></tr>
      <tr><td>NpG</td><td>+4.82**</td><td>0.001</td><td>+6.0</td><td>+9.1</td><td>+15.3</td><td>+9.33</td><td>+8.21</td><td>+5.55</td><td>+1.05</td><td>381</td><td>−7.2</td><td>+8.60 (+3.0)</td><td>+4.89 / +8.50</td></tr>
      <tr><td>dRevA</td><td>+3.72**</td><td>0.004</td><td>+5.5</td><td>+10.1</td><td>+13.8</td><td>+8.39</td><td><strong>+7.46</strong></td><td>+5.49</td><td>+1.07</td><td>315</td><td>−4.9</td><td>+6.96 (+2.0)</td><td>+3.66 / +7.69</td></tr>
      <tr><td>RevG</td><td>+3.24**</td><td>0.007</td><td>+6.2</td><td>+8.5</td><td>+13.3</td><td>+7.13</td><td>+6.14</td><td>+4.82</td><td>+0.99</td><td>336</td><td>−4.6</td><td>+5.38 (+1.9)</td><td>+3.45 / +7.27</td></tr>
      <tr><td>dGPM</td><td>+4.02**</td><td>&lt;0.001</td><td>+6.9</td><td>+9.0</td><td>+13.0</td><td>+6.09</td><td>+5.00</td><td>+3.96</td><td>+0.84</td><td>371</td><td>−7.8</td><td>+5.64 (+2.8)</td><td>+3.63 / +5.77</td></tr>
      <tr><td>dATO</td><td>+3.24**</td><td>&lt;0.001</td><td>+5.8</td><td>+12.7</td><td>+13.6</td><td>+7.75</td><td>+6.77</td><td>+4.86</td><td>+0.96</td><td>333</td><td>−10.2</td><td>+5.31 (+2.3)</td><td>+2.78 / +5.75</td></tr>
      <tr><td>dOCFA</td><td>+1.90**</td><td>0.007</td><td>+8.2</td><td>+9.2</td><td>+10.6</td><td>+2.47</td><td>+1.13</td><td>+2.92</td><td>+0.25</td><td>454</td><td>−11.9</td><td>+0.89 (+1.4)</td><td>+2.43 / +0.65</td></tr>
      <tr><td>dLEV</td><td>+2.78**</td><td>0.004</td><td>+7.6</td><td>+9.6</td><td>+12.9</td><td>+5.26</td><td>+4.46</td><td>+3.17</td><td>+0.65</td><td>272</td><td>−7.1</td><td>+7.33 (+2.9)</td><td>+1.70 / +2.89</td></tr>
      <tr><td>AG</td><td>−1.26</td><td>0.208</td><td>+10.4</td><td>+8.8</td><td>+9.9</td><td>−0.53</td><td>−1.24</td><td>−0.39</td><td>−0.18</td><td>241</td><td>−29.2</td><td>+1.71 (+0.9)</td><td>−0.50 / +1.72</td></tr>
      <tr class="panel-row"><td colspan="14">Panel C：2 阶加速度因子</td></tr>
      <tr><td>ddGPA</td><td>+3.28**</td><td>&lt;0.001</td><td>+7.5</td><td>+8.7</td><td>+13.7</td><td>+6.24</td><td>+4.79</td><td>+4.87</td><td>+0.71</td><td>496</td><td>−9.5</td><td>+4.92 (+3.1)</td><td>+3.45 / +3.15</td></tr>
      <tr><td>ddNpG</td><td>+3.10**</td><td>&lt;0.001</td><td>+7.9</td><td>+9.8</td><td>+14.6</td><td>+6.75</td><td>+5.30</td><td>+3.97</td><td>+0.69</td><td>493</td><td>−7.2</td><td>+4.89 (+3.3)</td><td>+2.71 / +3.99</td></tr>
      <tr><td>ddROA</td><td>+2.57**</td><td>0.004</td><td>+7.0</td><td>+10.3</td><td>+14.5</td><td>+7.45</td><td>+6.00</td><td>+3.89</td><td>+0.68</td><td>494</td><td>−8.9</td><td>+7.66 (+3.1)</td><td>+2.75 / +6.21</td></tr>
      <tr><td>ddROE</td><td>+2.48**</td><td>0.004</td><td>+7.3</td><td>+10.2</td><td>+12.9</td><td>+5.54</td><td>+4.11</td><td>+3.35</td><td>+0.50</td><td>488</td><td>−11.5</td><td>+4.76 (+2.4)</td><td>+2.65 / +2.99</td></tr>
      <tr><td>ddRevA</td><td>+2.27**</td><td>0.003</td><td>+7.2</td><td>+10.1</td><td>+11.5</td><td>+4.27</td><td>+2.83</td><td>+3.17</td><td>+0.48</td><td>491</td><td>−10.6</td><td>+1.41 (+1.6)</td><td>+2.88 / +1.67</td></tr>
      <tr><td>ddOCFA</td><td>−0.03</td><td>0.958</td><td>+10.5</td><td>+10.4</td><td>+10.1</td><td>−0.43</td><td>−1.95</td><td>−0.52</td><td>−0.49</td><td>516</td><td>−31.9</td><td>−1.97 (−0.2)</td><td>−0.37 / −1.53</td></tr>
      <tr><td>dAG</td><td>+1.80*</td><td>0.015</td><td>+7.9</td><td>+9.8</td><td>+11.7</td><td>+3.72</td><td>+2.35</td><td>+2.70</td><td>+0.35</td><td>465</td><td>−10.8</td><td>+6.42 (+3.3)</td><td>+2.51 / +2.98</td></tr>
      <tr><td>ddROE_yoy</td><td>+3.86**</td><td>0.001</td><td>+5.9</td><td>+9.1</td><td>+13.0</td><td>+7.09</td><td>+5.93</td><td>+4.94</td><td>+0.87</td><td>396</td><td>−5.8</td><td>+2.89 (+2.0)</td><td>+4.13 / +5.01</td></tr>
      <tr><td>ddROA_yoy</td><td>+4.32**</td><td>&lt;0.001</td><td>+6.3</td><td>+9.3</td><td>+14.1</td><td>+7.77</td><td>+6.60</td><td>+6.04</td><td>+1.03</td><td>398</td><td>−4.9</td><td>+4.19 (+2.1)</td><td>+3.85 / +3.06</td></tr>
      <tr><td>ddRevA_yoy</td><td>+3.73**</td><td>&lt;0.001</td><td>+6.0</td><td>+10.6</td><td>+13.5</td><td>+7.50</td><td>+6.41</td><td>+5.59</td><td>+1.14</td><td>372</td><td>−4.7</td><td>+6.01 (+2.7)</td><td>+2.44 / +3.52</td></tr>
      <tr class="panel-row"><td colspan="14">Panel D：估值、股息与价量对照因子</td></tr>
      <tr><td>BM</td><td>+7.74**</td><td>&lt;0.001</td><td>+5.7</td><td>+9.9</td><td>+12.3</td><td>+6.63</td><td><strong>+6.22</strong></td><td>+2.46</td><td>+0.53</td><td>139</td><td>−18.6</td><td>+7.30 (+1.8)</td><td>+9.45 / +7.48</td></tr>
      <tr><td>EP</td><td>+4.37*</td><td>0.040</td><td>+9.8</td><td>+10.7</td><td>+11.7</td><td>+1.91</td><td>+1.45</td><td>+0.66</td><td>+0.14</td><td>157</td><td>−30.0</td><td>+5.36 (+1.5)</td><td>+8.33 / +6.45</td></tr>
      <tr><td>OCFP</td><td>+4.12**</td><td>0.003</td><td>+8.4</td><td>+9.1</td><td>+12.8</td><td>+4.41</td><td>+3.75</td><td>+2.54</td><td>+0.51</td><td>224</td><td>−12.3</td><td>+6.81 (+3.3)</td><td>+6.88 / +9.16</td></tr>
      <tr><td>DY</td><td>+3.62*</td><td>0.026</td><td>+9.7</td><td>+8.6</td><td>+11.2</td><td>+1.48</td><td>+1.01</td><td>+0.74</td><td>+0.10</td><td>159</td><td>−23.1</td><td>+2.34 (+0.7)</td><td>+6.87 / +5.61</td></tr>
      <tr><td>SIZE</td><td>−7.38*</td><td>0.022</td><td>+16.1</td><td>+7.3</td><td>+6.2</td><td>−9.86</td><td>−10.15</td><td>−2.71</td><td>−0.70</td><td>98</td><td>−85.3</td><td>−5.10 (−1.0)</td><td>−1.16 / −2.00</td></tr>
      <tr><td>MOM_1Q</td><td>−2.31</td><td>0.105</td><td>+8.6</td><td>+9.6</td><td>+9.0</td><td>+0.37</td><td>−0.95</td><td>+0.21</td><td>−0.11</td><td>448</td><td>−30.7</td><td>+2.51 (+1.1)</td><td>−1.57 / −1.32</td></tr>
      <tr class="panel-row"><td colspan="14">Panel E：多阶等权复合评分组合（行业内秩 Z 分数合成）</td></tr>
      <tr><td>复合·0阶质量</td><td>+1.64</td><td>t=+1.0</td><td>+9.4</td><td>+7.7</td><td>+11.3</td><td>+1.92</td><td>+1.26</td><td>+0.89</td><td>+0.17</td><td>222</td><td>−21.4</td><td class="tc">胜率 60%</td><td class="tc">ICIR +0.33</td></tr>
      <tr><td>复合·1阶变动</td><td>+5.93**</td><td>t=+5.2</td><td>+5.1</td><td>+9.1</td><td>+17.4</td><td>+12.27</td><td><strong>+11.16</strong></td><td>+7.19</td><td>+1.21</td><td>378</td><td>−6.5</td><td class="tc">胜率 78%</td><td class="tc">ICIR +1.34</td></tr>
      <tr><td>复合·2阶加速</td><td>+2.66**</td><td>t=+3.6</td><td>+6.7</td><td>+10.0</td><td>+11.9</td><td>+5.18</td><td>+3.69</td><td>+3.80</td><td>+0.53</td><td>505</td><td>−8.2</td><td class="tc">胜率 68%</td><td class="tc">ICIR +0.83</td></tr>
      <tr><td>复合·估值股息</td><td>+5.48**</td><td>t=+3.0</td><td>+8.7</td><td>+10.2</td><td>+11.9</td><td>+3.18</td><td>+2.65</td><td>+1.09</td><td>+0.24</td><td>182</td><td>−26.0</td><td class="tc">胜率 70%</td><td class="tc">ICIR +0.77</td></tr>
      <tr><td>复合·全维等权</td><td>+5.53**</td><td>t=+3.2</td><td>+7.0</td><td>+8.8</td><td>+13.8</td><td>+6.75</td><td>+5.93</td><td>+3.05</td><td>+0.71</td><td>277</td><td>−10.6</td><td class="tc">胜率 74%</td><td class="tc">ICIR +0.95</td></tr>
      <tr><td>复合·全维市值加权</td><td>+5.53**</td><td>t=+3.2</td><td>+3.3</td><td>+5.7</td><td>+10.2</td><td>+6.82</td><td>+5.92</td><td>+1.95</td><td>+0.45</td><td>307</td><td>−28.9</td><td class="tc">胜率 74%</td><td class="tc">ICIR +0.95</td></tr>
      <tr><td>复合·全维去壳30%</td><td>+8.52**</td><td>t=+5.6</td><td>+2.0</td><td>+7.2</td><td>+12.7</td><td>+10.69</td><td><strong>+9.80</strong></td><td>+5.44</td><td>+0.95</td><td>302</td><td>−11.5</td><td class="tc">胜率 82%</td><td class="tc">ICIR +1.44</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>单因子 Q5 − Q1 统一按「高分组 − 低分组」报告并扣除双边实际换手 × 15 bps 成本（故对负向因子 <code>ACC_L</code>，直接做多 Q5 空 Q1 扣费为 −6.14%，换手成本 0.70 pp/年；若反向交易「做多低应计 Q1、做空高应计 Q5」，毛年化为 +5.44%、<strong>扣费净年化为 +4.74%</strong>，VW 净年化 +3.95%，图3(b) 已按反向实盘口径绘制）。Panel A–D 的 <em>t</em><sub>NW</sub> 为 EW 毛多空收益的 Newey–West <em>t</em> 值（<code>lag = 3</code>），<code>VW净 (t)</code> 括号内为 VW 毛多空 <em>t</em> 值；「年换手%」为多空两腿合计年化单边换手率。复合组合成分权重：0 阶质量（0.40 ROE_L + 0.35 OCFA_L − 0.25 ACC_L）、1 阶变动（0.40 dROE + 0.30 SUE_ROE + 0.30 dRevA）、2 阶加速（0.50 ddROE + 0.50 ddRevA）、估值股息（0.45 EP + 0.30 OCFP + 0.25 DY）、全维复合（0.15 ROE_L + 0.15 OCFA_L − 0.10 ACC_L + 0.15 dROE + 0.10 dRevA + 0.05 ddROE − 0.10 AG + 0.15 EP + 0.05 DY）。</p>

表5与图3呈现的实盘图景极为鲜明，可浓缩为四点核心结论：

1. <strong>静态盈利水平单独选股无效，现金流质量与低应计有效：</strong> 全样本内单独买高 <code>ROE_L</code> 或高 <code>GPA_L</code>，其行业内 Rank IC 仅为 +0.46%（<em>q</em> = 0.854）与 +0.58%（<em>q</em> = 0.777），五分位毫无单调性（<code>ROE_L</code> 的 Q1 与 Q5 年化分别为 +9.9% 与 +9.2%，扣费多空 <strong>−1.12%/年</strong>）。相反，现金流质量因子稳健跑赢：<strong>低应计（<code>Q1 − Q5</code>）</strong>实现毛年化 +5.44%、<strong>扣费净年化 +4.74%</strong>（<em>t</em> = 4.0，夏普 0.84，VW 净年化 +3.95%），<code>OCFA_L</code> 净年化 <strong>+3.41%</strong>（<em>t</em> = +2.3，VW 净年化 +4.16%，剔除最小 30% 壳股后更跃升至 <strong>+4.66%/年</strong>，<em>t</em> = +3.3）。
2. <strong>1 阶变动是单维度无可争议的王者，且大小盘通吃、严格单调：</strong> 除资产增速 <code>AG</code>（IC = −1.26%，不显著，与 Li 等 2024<sup>[22]</sup> 结论一致）外，Panel B 中<strong>全部 11 个 1 阶变动因子均在 FDR <em>q</em> &lt; 0.01 水平高度显著</strong>。<code>SUE_ROE</code> 的五个等权分位呈阶梯状单调攀升（+5.2% → +7.7% → +7.3% → +11.3% → +17.1%），多空毛年化 <strong>+11.84%</strong>、扣费净年化 <strong>+10.71%</strong>（<em>t</em> = +7.3，净夏普 <strong>1.19</strong>，16.5 年最大回撤仅 <strong>−6.1%</strong>），且在 5% 上限市值加权下几乎零衰减（VW 净年化 <strong>+10.67%</strong>，<em>t</em> = +4.6，夏普 0.89），在去壳 30% 样本中仍保持 +8.69% 净年化（<em>t</em> = +5.7）！<code>dROA</code>（净 +10.40%）、<code>dGPA</code>（净 +9.34%，去壳净 <strong>+9.84%</strong>）、<code>dROE</code>（净 +8.76%，严格单调 +5.8% → +7.5% → +9.4% → +12.7% → +15.7%）、<code>dRevA</code>（净 +7.46%，最大回撤仅 <strong>−4.9%</strong>）全线表现优异。杜邦 1 阶分解（Soliman, 2008<sup>[10]</sup>）表明，<strong>毛利率改善（<code>dGPM</code>，净 +5.00%，<em>t</em> = +4.0）与周转率改善（<code>dATO</code>，净 +6.77%，<em>t</em> = +4.9）均独立有效</strong>。有趣的是，杠杆同比变动 <code>dLEV</code> 呈显著正收益（IC = +2.78%，净 +4.46%，VW 净 +7.33%），在行业内往往反映企业信用可得性强、主动顺周期加杠杆扩产或银行/头部国企获信贷倾斜。将三个 1 阶代表因子合成 <strong><code>L1_Velocity</code></strong> 后，等权多空净年化高达 <strong>+11.16%</strong>（IC = +5.93%，年化 ICIR = 1.34，50 期胜率 78%，净夏普 <strong>1.21</strong>，最大回撤仅 <strong>−6.5%</strong>）。
3. <strong>2 阶加速度单因子有效，但换手成本吃掉约四分之一收益：</strong> <code>ddGPA</code>（净 +4.79%，<em>q</em> &lt; 0.001）、<code>ddNpG</code>（净 +5.30%，<em>q</em> &lt; 0.001）、<code>ddROA</code>（净 +6.00%，VW 净 <strong>+7.66%</strong>，<em>t</em> = +3.1）、<code>ddROE</code>（净 +4.11%，VW 净 +4.76%）与 <code>ddRevA</code>（净 +2.83%）单因子均在 1% FDR 下显著，但因负滞后 1 季自相关（表2），双边年化换手率高达 <strong>488%–496%</strong>（每年 3 次调仓每次几乎换掉八成持仓），交易成本每年拖累 1.43–1.45 个百分点（较 1 阶换手 315%–383% 高出逾 110 pp）。<code>ddOCFA</code> 则完全是噪声（IC = −0.03%，扣费 −1.95%）。相比之下，同比二阶加速（<code>ddROA_yoy</code> 净 +6.60%，夏普 1.03；<code>ddRevA_yoy</code> 净 +6.41%，夏普 1.14；<code>ddROE_yoy</code> 净 +5.93%，夏普 0.87）换手更低（~396%）、夏普显著更高。
4. <strong>完美复现 Liu–Stambaugh–Yuan (2019)<sup>[18]</sup> 壳市值扭曲：</strong> 在全样本等权下，<code>SIZE</code> 呈现出强烈的负向小盘溢价（IC = −7.38%，<em>t</em> = −2.6，<code>Q1</code> 最小盘年化 +16.1% vs <code>Q5</code> 大盘 +6.2%，多空 −9.86%/年）；与此同时，微利/亏损壳股涌入 <code>EP</code> 与 <code>DY</code> 的最低分位 Q1（拉高 Q1 至 +9.8% / +9.7%），致使全样本 <code>EP</code>（净 +1.45%，<em>t</em> = +0.7）与 <code>DY</code>（净 +1.01%，<em>t</em> = +0.7）等权多空表现平庸。然而，<strong>一旦剔除全市场市值最小的 30% 个股（去壳 30%），<code>SIZE</code> 效应瞬间彻底消失（IC = −1.16%，毛多空 −1.50%/年，<em>t</em> = −0.5）！</strong> 与此同时，全部估值、股息与现金流因子集体爆发：<code>EP</code> IC 由 +4.37% 翻倍至 <strong>+8.33%</strong>（净年化 +6.45%，<em>t</em> = +2.6）、<code>OCFP</code> 净年化由 +3.75% 跃升至 <strong>+9.16%</strong>（<em>t</em> = +5.2，夏普 1.00）、<code>DY</code> IC 由 +3.62% 跃升至 <strong>+6.87%</strong>（净年化 +5.61%，<em>t</em> = +2.8）、<code>BM</code> IC 达 <strong>+9.45%</strong>（净年化 +7.48%）。相应地，<strong><code>All_Combined_ex30</code></strong> 全维复合组合的行业内 Rank IC 跃升至全表最高的 <strong>+8.52%（<em>t</em> = +5.6，年化 ICIR = 1.44，50 期胜率 82%）</strong>，扣费净年化达 <strong>+9.80%</strong>（<em>Q1</em> = +2.0% 严格单调攀升至 <em>Q5</em> = +12.7%）。

---

## 五、一阶与二阶因子的独立增量：Fama–MacBeth 多元横截面回归

单因子排序无法排除因子共线性——由于 <em>ddROE<sub>t</sub></em> = <em>dROE<sub>t</sub></em> − <em>dROE</em><sub><em>t</em>−1</sub> 天然与 <em>dROE<sub>t</sub></em> 高度正相关，表5中 2 阶加速度的 +4% 至 +6% 收益究竟是<strong>独立的新信息（He &amp; Narayanamoorthy, 2020<sup>[19]</sup>）</strong>，还是仅仅披着二阶外衣的 <strong>1 阶盈余动量代理变量</strong>？表6报告了 9 组行业内去均值 Fama–MacBeth (1973)<sup>[23]</sup> 多元回归结果。需要特别强调的是，在列 (1)（领先季 <em>k</em> = −1）与列 (3)（同步季 <em>k</em> = 0）中，为杜绝当期价格进入估值分母或动量变量引发的内生性与完全共线性，<code>EP</code>、<code>DY</code>、<code>SIZE</code> 与 <code>MOM_1Q</code> 均严格替换为<strong>期初前定值</strong>（分别取 <em>t</em> − 2 季末与 <em>t</em> − 1 季末数据）。

<p class="tbl-title">表6 行业内去均值 Fama–MacBeth (1973) 多元横截面回归结果（斜率单位：百分点 / 行业内标准差）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">解释变量</th>
<th class="tc">(1)<br>领先 k=−1</th><th class="tc">(2)<br>同步 仅阶次</th><th class="tc">(3)<br>同步 全控制</th><th class="tc">(4)<br>PEAD 20日</th><th class="tc">(5)<br>PEAD 60日</th><th class="tc">(6)<br>PEAD 全控</th><th class="tc">(7)<br>法定 全样本</th><th class="tc">(8)<br>法定 去壳30</th><th class="tc">(9)<br>法定 非金融</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>ROE_L</td><td><strong>+0.71**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.1)</span></td><td>+0.37<br><span style="color:#6b7280;font-size:0.68rem;">(+1.3)</span></td><td>+0.08<br><span style="color:#6b7280;font-size:0.68rem;">(+0.3)</span></td><td>−0.18<br><span style="color:#6b7280;font-size:0.68rem;">(−1.4)</span></td><td>−0.21<br><span style="color:#6b7280;font-size:0.68rem;">(−0.6)</span></td><td>−0.44<br><span style="color:#6b7280;font-size:0.68rem;">(−1.8)</span></td><td><strong>−0.89**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.0)</span></td><td>−0.75<br><span style="color:#6b7280;font-size:0.68rem;">(−1.7)</span></td><td class="tc">—</td></tr>
      <tr><td>GPA_L</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td>−0.08<br><span style="color:#6b7280;font-size:0.68rem;">(−0.3)</span></td></tr>
      <tr><td>dROE</td><td><strong>+2.09**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+6.5)</span></td><td><strong>+2.15**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+8.2)</span></td><td><strong>+2.34**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+9.1)</span></td><td>+0.21<br><span style="color:#6b7280;font-size:0.68rem;">(+1.7)</span></td><td><strong>+0.75**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.6)</span></td><td><strong>+0.80**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.9)</span></td><td><strong>+0.57**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.5)</span></td><td>+0.47*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.0)</span></td><td><strong>+0.50**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.0)</span></td></tr>
      <tr><td>ddROE</td><td><strong>−1.28**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−5.7)</span></td><td><strong>−1.49**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−8.2)</span></td><td><strong>−1.45**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−7.2)</span></td><td>+0.06<br><span style="color:#6b7280;font-size:0.68rem;">(+0.6)</span></td><td>−0.04<br><span style="color:#6b7280;font-size:0.68rem;">(−0.2)</span></td><td>−0.12<br><span style="color:#6b7280;font-size:0.68rem;">(−0.7)</span></td><td>+0.26<br><span style="color:#6b7280;font-size:0.68rem;">(+1.4)</span></td><td>+0.24<br><span style="color:#6b7280;font-size:0.68rem;">(+1.2)</span></td><td>+0.37*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.1)</span></td></tr>
      <tr><td>dRevA</td><td><strong>+0.81**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+4.4)</span></td><td><strong>+0.85**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.7)</span></td><td><strong>+0.88**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.7)</span></td><td>+0.18*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.5)</span></td><td>+0.49*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.5)</span></td><td><strong>+0.55**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.3)</span></td><td><strong>+0.56**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+2.6)</span></td><td>+0.55*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.3)</span></td><td>+0.58*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.5)</span></td></tr>
      <tr><td>ddRevA</td><td>−0.34<br><span style="color:#6b7280;font-size:0.68rem;">(−1.6)</span></td><td>−0.31*<br><span style="color:#6b7280;font-size:0.68rem;">(−2.2)</span></td><td>−0.31*<br><span style="color:#6b7280;font-size:0.68rem;">(−2.4)</span></td><td>+0.06<br><span style="color:#6b7280;font-size:0.68rem;">(+0.8)</span></td><td>−0.12<br><span style="color:#6b7280;font-size:0.68rem;">(−0.7)</span></td><td>−0.07<br><span style="color:#6b7280;font-size:0.68rem;">(−0.4)</span></td><td>+0.16<br><span style="color:#6b7280;font-size:0.68rem;">(+0.9)</span></td><td>+0.23<br><span style="color:#6b7280;font-size:0.68rem;">(+1.2)</span></td><td>+0.21<br><span style="color:#6b7280;font-size:0.68rem;">(+1.2)</span></td></tr>
      <tr><td>OCFA_L</td><td>+0.38*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.0)</span></td><td class="tc">—</td><td>+0.32*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.1)</span></td><td>−0.05<br><span style="color:#6b7280;font-size:0.68rem;">(−0.8)</span></td><td class="tc">—</td><td>+0.19<br><span style="color:#6b7280;font-size:0.68rem;">(+1.3)</span></td><td>+0.45*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.5)</span></td><td><strong>+0.59**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.4)</span></td><td class="tc">—</td></tr>
      <tr><td>ACC_L</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td class="tc">—</td><td><strong>−0.54**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.7)</span></td></tr>
      <tr><td>AG</td><td>+0.36*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.1)</span></td><td class="tc">—</td><td>+0.17<br><span style="color:#6b7280;font-size:0.68rem;">(+1.2)</span></td><td>+0.09<br><span style="color:#6b7280;font-size:0.68rem;">(+1.1)</span></td><td class="tc">—</td><td>−0.05<br><span style="color:#6b7280;font-size:0.68rem;">(−0.3)</span></td><td>+0.09<br><span style="color:#6b7280;font-size:0.68rem;">(+0.6)</span></td><td>+0.12<br><span style="color:#6b7280;font-size:0.68rem;">(+0.6)</span></td><td>+0.06<br><span style="color:#6b7280;font-size:0.68rem;">(+0.3)</span></td></tr>
      <tr><td>EP<sup>†</sup></td><td><strong>+0.71**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.4)</span></td><td class="tc">—</td><td><strong>+0.70**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+2.8)</span></td><td>+0.05<br><span style="color:#6b7280;font-size:0.68rem;">(+0.3)</span></td><td class="tc">—</td><td>+0.36<br><span style="color:#6b7280;font-size:0.68rem;">(+1.0)</span></td><td>+0.67*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.4)</span></td><td>+0.69*<br><span style="color:#6b7280;font-size:0.68rem;">(+2.4)</span></td><td>+0.38<br><span style="color:#6b7280;font-size:0.68rem;">(+1.5)</span></td></tr>
      <tr><td>DY<sup>†</sup></td><td>+0.08<br><span style="color:#6b7280;font-size:0.68rem;">(+0.9)</span></td><td class="tc">—</td><td><strong>+0.26**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.3)</span></td><td><strong>+0.25**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.7)</span></td><td class="tc">—</td><td><strong>+0.57**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+4.0)</span></td><td><strong>+0.59**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+4.1)</span></td><td><strong>+0.62**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+3.5)</span></td><td><strong>+0.66**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(+4.0)</span></td></tr>
      <tr><td>SIZE<sup>†</sup></td><td><strong>−1.40**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.7)</span></td><td class="tc">—</td><td><strong>−1.24**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.3)</span></td><td><strong>−0.81**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.7)</span></td><td class="tc">—</td><td>−0.95*<br><span style="color:#6b7280;font-size:0.68rem;">(−2.3)</span></td><td><strong>−1.08**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−2.7)</span></td><td>−0.31<br><span style="color:#6b7280;font-size:0.68rem;">(−1.1)</span></td><td><strong>−1.24**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.1)</span></td></tr>
      <tr><td>MOM_1Q<sup>†</sup></td><td><strong>−0.88**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.2)</span></td><td class="tc">—</td><td><strong>−0.94**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.5)</span></td><td><strong>−0.63**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.4)</span></td><td class="tc">—</td><td><strong>−0.96**</strong><br><span style="color:#6b7280;font-size:0.68rem;">(−3.2)</span></td><td>−0.40*<br><span style="color:#6b7280;font-size:0.68rem;">(−2.0)</span></td><td>−0.36<br><span style="color:#6b7280;font-size:0.68rem;">(−1.8)</span></td><td>−0.43*<br><span style="color:#6b7280;font-size:0.68rem;">(−2.2)</span></td></tr>
      <tr class="mid-rule"><td>截面期数 <em>T</em></td><td>67</td><td>67</td><td>67</td><td>67</td><td>66</td><td>66</td><td>50</td><td>50</td><td>50</td></tr>
      <tr><td>期均样本数 <em>N</em></td><td>504</td><td>507</td><td>505</td><td>489</td><td>489</td><td>485</td><td>493</td><td>339</td><td>461</td></tr>
      <tr><td>组内平均 <em>R</em><sup>2</sup></td><td>12.75%</td><td>5.58%</td><td>12.72%</td><td>8.39%</td><td>3.37%</td><td>9.44%</td><td>8.09%</td><td>8.91%</td><td>8.25%</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>括号内为 Newey–West 稳健 <em>t</em> 值（列 (1)–(6) <code>lag = 4</code>，列 (7)–(9) <code>lag = 3</code>）；* 表示 |<em>t</em>| ≥ 1.96，** 表示 |<em>t</em>| ≥ 2.58。每期横截面均对因变量与自变量做 1%/99% 缩尾、按申万一级行业去均值并标准化为单位标准差。<sup>†</sup>在列 (1) 中 <code>EP/DY/SIZE</code> 取自 <em>t</em> − 2 季末、<code>MOM_1Q</code> 为 <em>k</em> = −2 季收益；列 (3) 中取自 <em>t</em> − 1 季末、<code>MOM_1Q</code> 为 <em>k</em> = −1 季收益（杜绝分母内生性与共线性）；列 (4)–(6) 取自精确披露日 <em>τ</em> = 0（<code>MOM_1Q</code> 为 [−61, −1]）；列 (7)–(9) 取自法定调仓日前一交易日收盘。列 (4)–(6) 仅含精确披露日样本。</p>

表6的多元回归给出了四个单因子排序无法看到的深刻计量结论：

1. <strong>在领先与同步季（列 1–3），2 阶加速系数高度显著为负：</strong> 同步季全控模型列 (3)（组内平均 <em>R</em><sup>2</sup> = 12.72%）中，<code>dROE</code> 斜率高达 <strong>+2.34 pp/SD（<em>t</em> = +9.1）</strong>，<code>dRevA</code> 为 <strong>+0.88 pp/SD（<em>t</em> = +3.7）</strong>，而 <code>ddROE</code> 却为 <strong>−1.45 pp/SD（<em>t</em> = −7.2）</strong>。这一看似反直觉的负号具有严密的代数解释：在<strong>锁定当期 <em>dROE<sub>t</sub></em> 不变</strong>的条件下，<em>ddROE<sub>t</sub></em> = <em>dROE<sub>t</sub></em> − <em>dROE</em><sub><em>t</em>−1</sub> 越大，数学上等价于<strong>上一季 <em>dROE</em><sub><em>t</em>−1</sub> 越差</strong>——而上一季财报恰好在第 <em>t</em> 季内披露并压低了第 <em>t</em> 季股价！同时，一旦控制 <code>dROE</code>，静态 <code>ROE_L</code> 在同步季的解释力即由单因子 +7.58% 彻底清零（+0.08 pp，<em>t</em> = +0.3）。
2. <strong>在披露后可交易窗口（列 4–9），2 阶加速的独立增量大幅收敛（部分修正 H2）：</strong> 令人意外的是，在 60 日 PEAD（列 5–6）中，控制 1 阶 <code>dROE</code>（<strong>+0.80 pp，<em>t</em> = +3.9</strong>）与 <code>dRevA</code>（<strong>+0.55 pp，<em>t</em> = +3.3</strong>）后，<strong><code>ddROE</code>（−0.12 pp，<em>t</em> = −0.7）与 <code>ddRevA</code>（−0.07 pp，<em>t</em> = −0.4）被完全吸收</strong>！在首月 20 日 PEAD（列 4）中，控制短期反转 <code>MOM_1Q</code>（−0.63 pp，<em>t</em> = −3.4）与市值 <code>SIZE</code>（−0.81 pp，<em>t</em> = −3.7）后，<code>ddROE</code> 的线性斜率亦收敛至 +0.06 pp（<em>t</em> = +0.6）（提示表4B 中 <code>ddROE</code> 在 [+2, +20] 的 +2.46% 秩相关部分得益于其天然回避了前期暴涨的 1 阶老强势股，即隐含了部分 A 股短期反转暴露）。在法定财报日 4 个月持有期（列 7–8）中，<code>ddROE</code> 恢复为正值（+0.26 / +0.24 pp），但仅达弱边缘水平（<em>t</em> = +1.4 / +1.2）；<strong>仅在剔除金融股并控制 <code>GPA_L</code> 与 <code>ACC_L</code> 的非金融样本（列 9）中，<code>ddROE</code> 跨过 5% 显著门槛（+0.37 pp，<em>t</em> = +2.1）</strong>。换言之，对绝大多数 A 股组合而言，<strong>2 阶加速更适合作为 1 阶盈余变动的辅助确认项或非金融拐点微调项，而不宜替代 1 阶作为主因子</strong>。
3. <strong>「盈利变动 + 营收变动」与「股息 + 估值 + 现金流/低应计」构成五根彼此正交的独立支柱：</strong> 在列 (6)、(7)、(9) 中，<strong><code>dROE</code> 与 <code>dRevA</code> 始终同时显著为正</strong>（法定全样本分别贡献 +0.57 pp, <em>t</em> = +3.5 与 +0.56 pp, <em>t</em> = +2.6），强有力地验证了 Jegadeesh &amp; Livnat (2006)<sup>[8]</sup> ——<strong>有收入增量支撑的盈利改善远比单纯削减费用或非经常损益支撑的盈利更具持续性</strong>。同时，<code>DY</code>（+0.57 至 +0.66 pp，<em>t</em> = +3.5 至 +4.1）、<code>EP</code>（列 7–8 为 +0.67 至 +0.69 pp，<em>t</em> = +2.4）、<code>OCFA_L</code>（列 8 达 +0.59 pp，<em>t</em> = +3.4）以及非金融 <code>ACC_L</code>（列 9 达 <strong>−0.54 pp，<em>t</em> = −3.7</strong>）在互相控制及控制市值、短期反转（<code>MOM_1Q</code> 稳定为负 −0.36 至 −0.99 pp）后全部保持显著！
4. <strong>为何控制 <code>EP</code> 与 <code>dROE</code> 后 <code>ROE_L</code> 反而显著为负（列 7：−0.89 pp，<em>t</em> = −3.0）？</strong> 这并非「高 ROE 公司更差」，而是基本的估值恒等式映射：<em>ROE</em> = (<em>E</em>/<em>P</em>) × (<em>P</em>/<em>B</em>)。当回归方程已经固定了盈利收益率 <code>EP</code>、现金流 <code>OCFA_L</code> 与盈利改善 <code>dROE</code> 时，更高的 <code>ROE_L</code> 在数学上等价于<strong>更高的市净率 <em>P/B</em>（更贵的账面估值）</strong>；结合表5 中 <code>BM</code> 极强的正向溢价，边际系数自然呈负。在列 (8) 剔除最小 30% 壳股后，<code>SIZE</code> 从 −1.08 pp（<em>t</em> = −2.7）骤缩为 −0.31 pp（<em>t</em> = −1.1），再次印证 LSY (2019)<sup>[18]</sup> 壳效应。

---

## 六、「短期投票机，长期称重机」：跨期限（1Q—5Y）基本面锚定演变

前文检验聚焦于 1 个月至 1 个财报季（约 4 个月）的短中期窗口。那么，若将格雷厄姆的名言「短期是投票机，长期是称重机」置于申万一级行业内部做严格量化，随着持有期从 <strong>1 季度（1Q）→ 1 年（4Q）→ 3 年（12Q）→ 5 年（20Q）</strong>拉长，基本面对同期股价分化的解释度能攀升多高？更重要的是，<strong>站在期初严格前瞻（不偷看未来财报）时，真正能穿越 3–5 年牛熊的选股锚究竟是什么？</strong>

![跨期限（1Q—5Y）行业内基本面调整后 R² 演变与同期/前瞻 Rank IC 轮换](/photos/经济/a-share-intra-industry-fundamental-factors/fig4_horizon_anchoring.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图4 跨持有期（1Q、1Y、3Y、5Y）基本面锚定演变：（a）行业内横截面调整后 <em>R</em><sup>2</sup> 分解及严格前瞻全模型对比；（b）同期实现基本面指标与累计全收益的 Rank IC 轨迹；（c）严格基于披露日已知信息的前瞻 Rank IC 期限轮换</p>

<p class="tbl-title">表7 跨持有期（1Q、1Y、3Y、5Y）行业内调整后 <em>R</em><sup>2</sup> 分解与同期 / 严格前瞻 Rank IC（%）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th class="tl">模型维度 / 基本面因子</th>
        <th>1 季度 (1Q)</th>
        <th>1 年 (4Q)</th>
        <th>3 年 (12Q)</th>
        <th>5 年 (20Q)</th>
      </tr>
    </thead>
    <tbody>
      <tr class="panel-row"><td colspan="5">Panel A：行业内横截面调整后 <em>R</em><sup>2</sup>（%）</td></tr>
      <tr><td class="tl">同期 · 仅 0 阶水平（区间均值 ROE / GPA / OCFA）</td><td>2.50%</td><td>4.65%</td><td>8.35%</td><td>14.56%</td></tr>
      <tr><td class="tl">同期 · 仅增长与变动（累计营收增速 / 净利增量 / ROE 变动）</td><td>2.38%</td><td>10.88%</td><td>19.03%</td><td>23.12%</td></tr>
      <tr><td class="tl">同期 · 仅期初估值与股息（EP / DY）</td><td>2.82%</td><td>2.53%</td><td>2.55%</td><td>2.99%</td></tr>
      <tr><td class="tl"><strong>同期 · 全基本面模型（水平 + 增长 + 估值）</strong></td><td>6.75%</td><td>16.00%</td><td>24.91%</td><td>30.68%</td></tr>
      <tr><td class="tl">严格前瞻 · 仅凭披露日已知因子预测未来累计收益</td><td>3.92%</td><td>4.16%</td><td>6.21%</td><td>6.81%</td></tr>
      <tr class="panel-row"><td colspan="5">Panel B：同期累计全收益 Rank IC（%，括号内为 NW <em>t</em>，lag = <em>H</em> + 2）</td></tr>
      <tr><td class="tl">区间平均 ROE（avg_ROE）</td><td>+8.12** (+4.7)</td><td>+17.01** (+5.4)</td><td>+25.14** (+4.6)</td><td>+34.52** (+5.8)</td></tr>
      <tr><td class="tl">区间平均毛利资产比（avg_GPA）</td><td>+5.02** (+4.0)</td><td>+9.48** (+4.0)</td><td>+15.62** (+4.3)</td><td>+21.55** (+5.0)</td></tr>
      <tr><td class="tl">区间平均经营现金流（avg_OCFA）</td><td>+3.99** (+3.8)</td><td>+7.48** (+3.7)</td><td>+12.76** (+3.5)</td><td>+19.06** (+4.1)</td></tr>
      <tr><td class="tl">区间累计利润增量/期初资产（cum_NPA）</td><td>+12.65** (+12.2)</td><td>+29.79** (+13.8)</td><td>+40.40** (+26.3)</td><td>+44.10** (+33.2)</td></tr>
      <tr><td class="tl">区间 ROE 累计变化（chg_ROE）</td><td>+12.43** (+14.1)</td><td>+28.53** (+17.6)</td><td>+37.09** (+33.7)</td><td>+36.80** (+28.5)</td></tr>
      <tr><td class="tl">区间累计营收增速（cum_RevG）</td><td>+6.90** (+9.6)</td><td>+18.24** (+11.5)</td><td>+26.08** (+10.9)</td><td>+30.46** (+11.5)</td></tr>
      <tr><td class="tl">期末二阶加速度（end_ddROE）</td><td>−2.00** (−2.8)</td><td>−6.52** (−11.2)</td><td>−4.14** (−6.5)</td><td>−3.72** (−7.2)</td></tr>
      <tr><td class="tl">期初盈利收益率（beg_EP）</td><td>+9.33** (+5.5)</td><td>+8.90** (+3.1)</td><td>+6.46 (+1.2)</td><td>+7.85 (+1.3)</td></tr>
      <tr><td class="tl">期初总资产增速（beg_AG）</td><td>+0.66 (+0.7)</td><td>−2.04 (−1.7)</td><td>−7.72** (−4.9)</td><td>−8.54** (−8.6)</td></tr>
      <tr class="panel-row"><td colspan="5">Panel C：严格前瞻（披露后）累计全收益 Rank IC（%，括号内为 NW <em>t</em>）</td></tr>
      <tr><td class="tl">历史 ROE 水平（ROE_L）</td><td>+1.64 (+0.8)</td><td>−2.52 (−0.9)</td><td>−4.58 (−0.8)</td><td>+1.54 (+0.4)</td></tr>
      <tr><td class="tl">经营现金流/资产（OCFA_L）</td><td>+2.21 (+1.6)</td><td>+1.03 (+0.6)</td><td>+2.96 (+0.8)</td><td>+7.78* (+2.1)</td></tr>
      <tr><td class="tl">自由现金流/资产（FCFA_L）</td><td>+2.26 (+1.7)</td><td>+2.68 (+1.5)</td><td>+4.42 (+1.7)</td><td>+6.77* (+2.2)</td></tr>
      <tr><td class="tl">应计项/资产（ACC_L）</td><td>−1.52 (−1.8)</td><td>−3.55** (−3.1)</td><td>−5.90** (−3.4)</td><td>−8.89** (−5.2)</td></tr>
      <tr><td class="tl">总资产同比增速（AG）</td><td>−1.22 (−1.0)</td><td>−4.21** (−3.1)</td><td>−7.68** (−5.5)</td><td>−8.59** (−8.7)</td></tr>
      <tr><td class="tl">单季 ROE 同比变动（dROE）</td><td>+4.60** (+4.3)</td><td>+3.75** (+3.4)</td><td>+0.10 (+0.1)</td><td>+3.50** (+3.2)</td></tr>
      <tr><td class="tl">单季营收增量/资产（dRevA）</td><td>+2.94** (+2.9)</td><td>+1.99 (+1.7)</td><td>−3.68* (−2.2)</td><td>−0.60 (−0.5)</td></tr>
      <tr><td class="tl">ROE 二阶加速（ddROE）</td><td>+1.68* (+2.2)</td><td>+1.88** (+3.6)</td><td>+2.11** (+2.9)</td><td>+0.55 (+0.9)</td></tr>
      <tr><td class="tl">营收二阶加速（ddRevA）</td><td>+1.47** (+2.6)</td><td>+2.65** (+4.8)</td><td>+1.76** (+3.7)</td><td>+1.39** (+4.8)</td></tr>
      <tr><td class="tl">账面市值比（BM）</td><td>+8.91** (+6.9)</td><td>+12.50** (+5.8)</td><td>+18.19** (+8.2)</td><td>+20.04** (+22.0)</td></tr>
      <tr><td class="tl">盈利收益率（EP）</td><td>+5.91** (+2.8)</td><td>+4.61 (+1.5)</td><td>+5.88 (+1.0)</td><td>+12.58** (+3.9)</td></tr>
      <tr><td class="tl">滚动股息率（DY）</td><td>+4.98** (+3.5)</td><td>+4.49 (+1.9)</td><td>+7.45 (+1.8)</td><td>+12.25** (+5.3)</td></tr>
      <tr><td class="tl">对数总市值（SIZE）</td><td>−6.09* (−2.0)</td><td>−13.33** (−3.0)</td><td>−16.25* (−2.2)</td><td>−7.48 (−1.6)</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>括号内为考虑重叠窗口自相关的 Newey–West 稳健 <em>t</em> 值（滞后阶数设为 <em>H</em> + 2，即 1Q/1Y/3Y/5Y 分别取 3/6/14/22 季）；* 表示 |<em>t</em>| ≥ 1.96，** 表示 |<em>t</em>| ≥ 2.58。Panel B 同期累计收益起止于报告期末（度量「若能完美预知未来 <em>H</em> 期基本面，多大程度上决定行业内排名」）；Panel C 严格从精确首次披露日之后起算未来 <em>H</em> 期累计全收益。</p>

表7与图4完整刻画了<strong>「事后归因」与「事前预测」在跨期限上的巨大分野</strong>（验证假说 H3）：

1. <strong>同期「称重机」效应随期限放大 4.5 倍：</strong> 在单一季度内，估值波动、情绪与流动性噪声占据主导，全部基本面因子合计仅能解释行业内全收益横截面方差的 <strong>6.75%</strong>。但随时间拉长，噪声相互抵消而复利不断累积，同期调整后 <em>R</em><sup>2</sup> 单调跃升至 1 年的 <strong>16.00%</strong>、3 年的 <strong>24.91%</strong> 与 5 年的 <strong>30.68%</strong>（其中 0 阶水平独立解释度放大 <strong>5.8 倍</strong>：2.50% → 14.56%；累计增长/变动放大 <strong>9.7 倍</strong>：2.38% → 23.12%）。在 5 年维度上，谁的利润累计增量最大（<code>cum_NPA</code> IC = <strong>+44.10%</strong>，<em>t</em> = +33.2）、ROE 抬升最多（<code>chg_ROE</code> <strong>+36.80%</strong>）、平均盈利中枢最高（<code>avg_ROE</code> <strong>+34.52%</strong>，<em>t</em> = +5.8）、营收扩张最快（<code>cum_RevG</code> <strong>+30.46%</strong>，<em>t</em> = +11.5），就压倒性地主导了同业排名。相比之下，期末 2 阶加速度 <code>end_ddROE</code> 在所有期限上均为弱负值（−2.00% 至 −6.52%），纯属高频瞬态信号。
2. <strong>「未来 ROE」称重 vs 「过去 ROE」不称重——价值投资的经典陷阱：</strong> 对比 Panel B 与 Panel C 最发人深省的一行是 <code>ROE</code>：5 年<strong>未来实现的</strong> <code>avg_ROE</code> 与 5 年股价的相关性高达 <strong>+34.52%**</strong>，但 5 年<strong>期初已知的</strong>历史 <code>ROE_L</code> 预测未来 3 年收益的 IC 为 −4.58%（<em>t</em> = −0.8），预测未来 5 年收益仅为 <strong>+1.54%（<em>t</em> = +0.4）</strong>！原因在于竞争壁垒的均值回归与高静态 ROE 往往已被赋予高估值溢价——<strong>单凭后视镜高 ROE 不问价格买入并不能获得长期超额，真正决定长期回报的是「未来能否维持/抬升 ROE」以及「期初为之支付了什么价格」。</strong>
3. <strong>严格前瞻因子的彻底期限轮换：</strong> 观察 Panel C（完全不偷看未来），全模型前瞻解释度由 1Q 的 3.92% 温和增至 5Y 的 <strong>6.81%</strong>，但内部主力发生完全换防：（i）<strong>短窗（1Q—1Y）</strong>由 1 阶盈利动量（<code>dROE</code>：+4.60%** → +3.75%**）与估值共舞；（ii）到 <strong>3Y 维度</strong>，1 阶盈利动量衰减归零（<code>dROE</code> +0.10%），1 阶营收增速甚至<strong>显著反转至 −3.68%*（<code>RevG</code> −3.81%**）</strong>——提示 A 股对阶段性高景气收入扩张存在典型的过度外推，3 年后往往面临产能释放与业绩均值回归；（iii）到 <strong>5Y 维度</strong>，<strong>慢变量全面统治前瞻收益</strong>——期初低估值（<code>BM</code> <strong>+20.04%**</strong>，<em>t</em> = +22.0；<code>EP</code> <strong>+12.58%**</strong>，<em>t</em> = +3.9）、高股息率（<code>DY</code> <strong>+12.25%**</strong>，<em>t</em> = +5.3）、低应计项（<code>ACC_L</code> <strong>−8.89%**</strong>，<em>t</em> = −5.2）、<strong>低资产扩张纪律（<code>AG</code> 从 1Q 不显著的 −1.22%，单调深化至 1Y −4.21%**、3Y −7.68%**、5Y −8.59%**，<em>t</em> = −8.7！）</strong>以及充沛现金流（<code>OCFA_L</code> <strong>+7.78%*</strong>，<code>FCFA_L</code> <strong>+6.77%*</strong>）全部大放异彩。值得注意的是，Cooper 等 (2008)<sup>[11]</sup> 的资产扩张异象在 A 股并非「不存在」，而是<strong>兑现周期长达 1–5 年</strong>（对应一轮完整的建厂—投产—产能过剩—折旧拖累周期）。

---

## 七、分行业异质性与同业内龙头—同行信息扩散（Hou, 2007）

### 7.1 七大宏观板块与 31 个申万一级行业画像

不同行业的商业模式、资本开支周期、高频数据透明度与投资者结构千差万别，不存在「一招鲜吃遍 31 个行业」的单一基本面密码。表8与图5(a) 汇总了七大宏观板块的法定财报日可交易 Rank IC、<code>dROE</code> 三阶段吸收占比与 3 年期同期锚定分化（全部 31 个申万一级行业的完整明细见附录 <strong>附表1</strong>）。

![七大板块法定财报日可交易 Rank IC 热力图与 31 个申万一级行业抢跑—漂移分布](/photos/经济/a-share-intra-industry-fundamental-factors/fig5_industry_heterogeneity.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图5 行业异质性画像：（a）七大宏观板块法定财报日可交易 Rank IC 及右侧 3 年期同期 <code>avg_ROE / cum_RevG</code> IC（* |<em>t</em>| ≥ 1.96，** |<em>t</em>| ≥ 2.58）；（b）31 个申万一级行业 <code>dROE</code> 公告前计价占比与事后 [+2, +60] PEAD 的散点分布（气泡面积正比于季均有效标的数）</p>

<p class="tbl-title">表8 七大宏观板块法定财报日可交易 Rank IC（%）、<code>dROE</code> 吸收结构与 3 年期同期锚定</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">宏观板块</th>
        <th>ROE_L</th>
        <th>OCFA_L</th>
        <th>ACC_L</th>
        <th>dROE</th>
        <th>dRevA</th>
        <th>ddROE</th>
        <th>AG</th>
        <th>EP</th>
        <th>DY</th>
        <th>PEAD<sub>dROE</sub></th>
        <th class="tc">dROE 前/公/后%</th>
        <th class="tc">3Y ROE/Rev</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>大金融</td><td>+0.5</td><td>+4.0</td><td class="tc">—</td><td>+4.0</td><td>+3.2</td><td>+0.9</td><td>−3.8</td><td>+7.6*</td><td>+6.3</td><td>+5.1</td><td class="tc">51.7 / 32.1 / 16.2</td><td class="tc">20.0% / 23.0%</td></tr>
      <tr><td>上游资源</td><td>+0.1</td><td>+4.3**</td><td>−3.4</td><td>+7.1**</td><td>+3.0</td><td>+3.2</td><td>−2.9*</td><td>+3.5</td><td>+1.5</td><td>+6.8</td><td class="tc">55.3 / 30.9 / 13.8</td><td class="tc">30.8% / 23.3%</td></tr>
      <tr><td>中游制造与材料</td><td>0.0</td><td>−0.8</td><td>0.0</td><td>+5.5**</td><td>+3.1</td><td>+3.5**</td><td>−3.3</td><td>+3.9</td><td>+5.8**</td><td>+2.9</td><td class="tc">65.0 / 27.3 / 7.7</td><td class="tc">26.9% / 34.5%</td></tr>
      <tr><td>大消费</td><td>+1.2</td><td>+2.4</td><td>−4.9**</td><td>+5.6**</td><td>+5.9**</td><td>+2.3</td><td>−0.9</td><td>+3.6</td><td>+2.6</td><td>+2.8</td><td class="tc">57.2 / 29.6 / 13.2</td><td class="tc">18.9% / 24.9%</td></tr>
      <tr><td>医药生物<sup>†</sup></td><td>−1.0</td><td>+1.6</td><td>+1.4</td><td>+8.8</td><td>+0.5</td><td>+5.9</td><td>+2.9</td><td>+1.0</td><td>−2.0</td><td>+6.8</td><td class="tc">59.5 / 23.3 / 17.2</td><td class="tc">17.3% / 33.2%</td></tr>
      <tr><td>TMT科技</td><td>+0.9</td><td>+1.2</td><td>−2.6</td><td>+6.7**</td><td>+8.5**</td><td>+3.0</td><td>−0.8</td><td>+4.3</td><td>+1.3</td><td>+8.5</td><td class="tc">61.9 / 17.7 / 20.4</td><td class="tc">31.8% / 42.9%</td></tr>
      <tr><td>公用基建</td><td>+0.5</td><td>+0.1</td><td>−0.7</td><td>+4.0*</td><td>+1.5</td><td>+1.4</td><td>+2.0</td><td>+5.8*</td><td>+5.8*</td><td>+4.7</td><td class="tc">52.6 / 32.2 / 15.2</td><td class="tc">25.8% / 18.5%</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>* 表示 |<em>t</em><sub>NW</sub>| ≥ 1.96，** 表示 |<em>t</em><sub>NW</sub>| ≥ 2.58（基于法定调仓 <code>lag = 3</code>）。各板块口径按行业内 <em>n</em> ≥ 5 聚合：大金融（银行、非银）、上游资源（煤炭、石油石化、有色、钢铁）、中游制造与材料（电力设备、机械设备、汽车、国防军工、基础化工、建筑材料）、大消费（食品饮料、家用电器、农林牧渔、纺织服饰、轻工制造、商贸零售、社会服务、美容护理）、医药生物（单行业）、TMT 科技（电子、计算机、通信、传媒）、公用基建（公用事业、交通运输、环保、建筑装饰、房地产、综合）。<sup>†</sup>医药生物为单行业板块，2010—2015 年早期 26 只随机抽样中部分季度有效精确披露标的介于 5–6 只；表8 采用 <em>n</em> ≥ 5 门槛（涵盖早期截面，PEAD = +6.8%、可交易 = +8.8%），而附表1 为确保单行业稳健性统一采用 <em>n</em> ≥ 7 门槛（<em>q</em><sub>≥8</sub> = 44 季，偏重 2016 年后样本，PEAD = −0.5%、可交易 = +3.5%），特此说明。</p>

结合表8、图5 与附录附表1（31 个一级行业中，<strong>31/31 个行业 <code>dROE</code> 法定可交易 IC 为正，26/31 个行业事后 60 日 PEAD 为正</strong>），七大板块展现出高度契合产业常识的定价指纹：

- <strong>大金融（估值与股息堡垒）：</strong> 静态 <code>ROE_L</code> 几近无效（+0.5%），真正主导同业超额的是 <strong><code>EP</code>（可交易 +7.6%*，PEAD +9.9%）与 <code>DY</code>（+6.3%，PEAD +7.7%）</strong>，其中<strong>银行</strong>尤为极端——法定可交易 <code>EP</code> = <strong>+17.5%</strong>、<code>DY</code> = <strong>+14.7%</strong>、<code>dROE</code> = +9.4%；非银金融则更偏重短期 <code>dROE</code> 弹性（PEAD +6.2%，法定回测衰减至 +0.4%，与券商跟随市场 β 脉冲一致）。
- <strong>上游资源（景气变动 + 现金流 + 2 阶拐点 + 成本曲线）：</strong> <code>dROE</code>（+7.1%**，尤以<strong>煤炭</strong> PEAD +10.4%、<em>t</em> = +4.13 与可交易 +9.0% 最强）、<code>OCFA_L</code>（+4.3%**）与低扩产 <code>AG</code>（−2.9%*）同步显著，且 2 阶加速在事件窗内最为突出（PEAD <code>ddROE</code> = +4.6%，<strong>钢铁</strong>高达 +9.1%）。3 年期同期锚中，<strong><code>avg_ROE</code>（30.8%）显著高于 <code>cum_RevG</code>（23.3%）</strong>——印证大宗商品同质化竞争下，决定长期赢家的是<strong>资源禀赋与低成本盈利能力</strong>而非盲目做大规模。
- <strong>中游制造与材料（最高抢跑度 + 反内卷扩产约束）：</strong> 该板块 <code>dROE</code> <strong>事前抢跑占比高达 65.0%（七大板块最高），事后占比仅 7.7%（最低）</strong>！基础化工（同步 <code>dROE</code> 高达 +24.8%，抢跑率 94.3%）、电力设备（92.7%）、汽车（100%）、机械设备（100%）的股价高度依赖月度产销量、排产、化工品现货价差与出口高频跟踪，财报落地前已定价充分（部分年份甚至出现明显「见光死」，如汽车 PEAD −4.8%、机械设备 −6.3%）。同时，中游制造对高扩产 <code>AG</code> 惩罚最严（PEAD −4.5%、可交易 −3.3%），且高股息 <code>DY</code>（+5.8%**）与 2 阶拐点 <code>ddROE</code>（+3.5%**）具备显著筛选价值。
- <strong>大消费（收入动量 + 应计排雷核心战场）：</strong> <code>dRevA</code>（<strong>+5.9%**</strong>）甚至略强于 <code>dROE</code>（+5.6%**），而<strong>应计项 <code>ACC_L</code>（−4.9%**，<em>t</em> = −4.1）是七大板块中最强</strong>！附表1 显示，<strong>食品饮料</strong>的法定可交易 <code>ACC_L</code> 高达惊人的 <strong>−14.5%</strong>——在经销商压货、应收账款与合同负债/现金回款极易粉饰或提前确认收入的消费品行业，核验「净利润有没有变成真金白银的经营现金流」是最具杀伤力的同业排雷器。
- <strong>TMT 科技（最强 PEAD 滞后 + 营收长期主锚）：</strong> <code>dRevA</code>（<strong>+8.5%**</strong>，<em>t</em> = +4.0）与 <code>dROE</code>（<strong>+6.7%**</strong>；PEAD 达 +8.5%，事后占比 20.4% 为全市场最高，代表行业为<strong>通信</strong> PEAD +11.4%、<em>t</em> = +2.56 与<strong>电子</strong> PEAD +8.6%、<em>t</em> = +2.10）双双领跑；3 年期同期锚中，<strong><code>cum_RevG</code>（42.9%）大幅压倒 <code>avg_ROE</code>（31.8%）</strong>，符合科技成长行业前期高研发/投入、以市占率与收入渗透率定义长期赢家的定价逻辑。
- <strong>公用基建（红利价值 + 盈利稳态）：</strong> <code>EP</code>（+5.8%*）、<code>DY</code>（+5.8%*，尤以环保 +8.9%、建筑装饰 +8.7%、房地产 +7.4%、交通运输 +6.9% 突出）与 <code>dROE</code>（+4.0%*）共同驱动；3 年期 <code>avg_ROE</code>（25.8%）高于 <code>cum_RevG</code>（18.5%），偏好稳健现金回报。
- <strong>医药生物：</strong> 全期 <em>n</em> ≥ 5 下 <code>dROE</code>（+8.8%）与 <code>ddROE</code>（+5.9%）弹性较大，3 年期亦以 <code>cum_RevG</code>（33.2%）主导于 <code>avg_ROE</code>（17.3%）；但在 2016 年后样本权重更高的 <em>n</em> ≥ 7 单行业检验中（附表1），受集采政策扰动与创新药管线定价迁移影响，<code>dROE</code> 事后 PEAD 降至 −0.5%，高股息 <code>DY</code> 升至 +9.0%。

### 7.2 同业内龙头—跟随者（Hou, 2007）信息扩散检验

Hou (2007)<sup>[9]</sup> 在美股证明，由于机构覆盖与交易流动性集中于行业头部，同行业大市值龙头（前 1/3 市值）的滞后收益与基本面冲击能够显著预测同行业小市值跟随者（后 1/3 市值）的未来收益，而反向（小盘 → 龙头）则不显著。本文在满足每季至少 9 只有效标的的申万一级行业内，分别构造前 1/3（<code>big</code>）与后 1/3（<code>small</code>）等权组合，执行跨行业 Fama–MacBeth 回归并设置反向安慰剂检验：

<div class="acad-eq"><span class="eq-body"><em>R</em><sub><em>j,t</em>+1</sub><sup>small</sup> = <em>α<sub>t</sub></em> + <em>β</em><sub>1,<em>t</em></sub> · <em>R<sub>j,t</sub></em><sup>big</sup> + <em>β</em><sub>2,<em>t</em></sub> · <em>R<sub>j,t</sub></em><sup>small</sup> + <em>u<sub>j,t</sub></em>&nbsp;&nbsp;（及其基本面拓展 <em>dROE<sub>j,t</sub></em><sup>big</sup>, <em>dRevA<sub>j,t</sub></em><sup>big</sup>）</span><span class="eq-num">(8)</span></div>

<p class="tbl-title">表9 行业内龙头—跟随者（Hou, 2007）信息扩散检验与反向安慰剂对照（2010—2026）</p>
<div class="acad-tbl-wrap">
  <table class="three-line">
    <thead>
      <tr>
        <th class="tl">检验设定</th>
        <th class="tl">回归方程 / 控制项</th>
        <th class="tc">单位</th>
        <th>期数 <em>T</em></th>
        <th>均系数 <em>β</em></th>
        <th><em>t</em><sub>NW</sub></th>
        <th><em>p</em> 值</th>
      </tr>
    </thead>
    <tbody>
      <tr><td class="tl">月频（20 交易日）· 龙头滞后收益 → 小盘下期收益</td><td class="tl">R<sub>small,t+1</sub> ~ R<sub>big,t</sub> + R<sub>small,t</sub></td><td class="tc">收益弹性 β</td><td>205</td><td>+0.0232</td><td>+1.29</td><td>0.198</td></tr>
      <tr><td class="tl">月频反向安慰剂 · 小盘滞后收益 → 龙头下期收益</td><td class="tl">R<sub>big,t+1</sub> ~ R<sub>small,t</sub> + R<sub>big,t</sub></td><td class="tc">收益弹性 β</td><td>205</td><td>+0.0084</td><td>+0.41</td><td>0.684</td></tr>
      <tr class="mid-rule"><td class="tl">季频（自然季）· 龙头滞后收益 → 小盘下季收益</td><td class="tl">R<sub>small,q+1</sub> ~ R<sub>big,q</sub> + R<sub>small,q</sub></td><td class="tc">收益弹性 β</td><td>67</td><td>−0.0015</td><td>−0.06</td><td>0.949</td></tr>
      <tr><td class="tl">季频自身滞后 · 小盘滞后收益自回归项</td><td class="tl">同上（<em>R</em><sub>small,q</sub> 系数）</td><td class="tc">收益弹性 β</td><td>67</td><td>−0.0314</td><td>−0.73</td><td>0.471</td></tr>
      <tr><td class="tl">季频反向安慰剂 · 小盘滞后收益 → 龙头下季收益</td><td class="tl">R<sub>big,q+1</sub> ~ R<sub>small,q</sub> + R<sub>big,q</sub></td><td class="tc">收益弹性 β</td><td>67</td><td>+0.0129</td><td>+0.27</td><td>0.786</td></tr>
      <tr class="mid-rule"><td class="tl">季频基本面溢出 · 龙头 dROE → 小盘下季收益</td><td class="tl">控制小盘自身 dROE 与滞后收益</td><td class="tc">pp / SD</td><td>67</td><td>+0.35</td><td>+1.55</td><td>0.126</td></tr>
      <tr><td class="tl">季频基本面对照 · 小盘自身 dROE → 小盘下季收益</td><td class="tl">同上（自身 dROE 系数）</td><td class="tc">pp / SD</td><td>67</td><td><strong>+0.91**</strong></td><td>+4.19</td><td>&lt;0.001</td></tr>
      <tr><td class="tl">季频基本面溢出 · 龙头 dRevA → 小盘下季收益</td><td class="tl">控制小盘自身 dRevA 与滞后收益</td><td class="tc">pp / SD</td><td>67</td><td>+0.38</td><td>+1.44</td><td>0.155</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>每期纳入至少包含 9 只有效标的的申万一级行业（均超过 12 个行业参与横截面回归）；Newey–West 稳健标准误取 <code>lag = 4</code>。基本面溢出回归中将龙头与小盘组内中位 <code>dROE</code>（或 <code>dRevA</code>）在跨行业截面上标准化为单位标准差。</p>

如表9 与图6(c) 所示，本文<strong>未</strong>在季频与 20 交易日月频上发现统计显著的 Hou (2007)<sup>[9]</sup> 龙头→小盘收益扩散效应：（1）<strong>季频价格扩散完全不存在</strong>（<em>β</em> = −0.0015，<em>t</em> = −0.06，<em>p</em> = 0.949）；（2）<strong>20 交易日月频</strong>上龙头→小盘系数为正（<em>β</em> = +0.0232，<em>t</em> = +1.29，<em>p</em> = 0.198）且约为反向安慰剂（+0.0084，<em>t</em> = +0.41，<em>p</em> = 0.684）的 2.8 倍，方向虽符合预期但 95% 置信区间显著跨零，表明在 A 股高度活跃的板块联动与日内主题炒作生态下（「龙头一字涨停 → 补涨龙当日或数日内跟风」），价格层面的同业扩散很可能在<strong>日频至周频</strong>即已完成套利，难以留存至月季调仓周期；（3）<strong>跨季度基本面溢出</strong>给出微弱的经济学正向线索——控制小盘股自身 <code>dROE</code>（<strong>+0.91 pp/SD，<em>t</em> = +4.19，<em>p</em> &lt; 0.001</strong>）与滞后收益后，龙头中位 <code>dROE</code> 与 <code>dRevA</code> 分别对应小盘股下季 +0.35 pp（<em>t</em> = +1.55，<em>p</em> = 0.126）与 +0.38 pp（<em>t</em> = +1.44，<em>p</em> = 0.155），量级约为自身盈余变动的 39%，但受限于 67 个季度与 31 个行业截面规模，在 5% 水平上<strong>不具统计显著性</strong>。实务中若想捕捉龙头业绩对二三线同行（如先披露年报/中报龙头对未披露同行）的映射，应缩短至<strong>财报季内数日级事件窗</strong>，而非等待下个季度。

---

## 八、稳健性检验、研究局限与实践启示

### 8.1 时代迁移（2010—2017 vs 2018—2026）与七维子样本稳健性

为检验上述结论是否依赖特定历史阶段、小盘壳股、ST 困境股、特定板块制度或高波动亏损样本，表10 与图6(a)–(b) 沿七个维度对 14 个核心因子执行全套稳健性复验。

![时代迁移对比、七维子样本可交易 Rank IC 矩阵与 Hou (2007) 龙头扩散检验](/photos/经济/a-share-intra-industry-fundamental-factors/fig6_regime_robustness.png)

<p style="text-align:center; font-size:0.9em; color:#666;">图6 稳健性与结构演进检验：（a）2010—2017 与 2018—2026 两个时代在公告窗 [−1, +1]（上）与法定可交易持有期（下）的 Rank IC 对比；（b）六类子样本法定财报日可交易 Rank IC 矩阵（* |<em>t</em>| ≥ 1.96，** |<em>t</em>| ≥ 2.58）；（c）Hou (2007) 龙头—跟随者收益弹性与基本面溢出斜率（误差棒为 95% NW 置信区间）</p>

<p class="tbl-title">表10 时代迁移与七维子样本稳健性检验（法定财报日可交易 Rank IC，%；末列为公告窗 [−1, +1] 演变）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl">因子</th>
        <th>全样本</th>
        <th>2010–17</th>
        <th>2018–26</th>
        <th>去壳30%</th>
        <th>去ST</th>
        <th>主板</th>
        <th>创/科板</th>
        <th>稳健盈利</th>
        <th class="tc">公告窗 前→后 (%)</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>ROE_L</td><td>+0.46</td><td>+2.12</td><td>−1.07</td><td>+2.81</td><td>+0.47</td><td>+1.28</td><td>−3.59</td><td>+2.29</td><td class="tc">+5.2 → +1.6</td></tr>
      <tr><td>GPA_L</td><td>+0.58</td><td>+2.73</td><td>−1.40</td><td>+2.09</td><td>+0.49</td><td>+1.23</td><td>−4.45</td><td>+1.55</td><td class="tc">+4.1 → +1.3</td></tr>
      <tr><td>OCFA_L</td><td>+1.85</td><td>+2.52</td><td>+1.23</td><td>+3.76**</td><td>+1.71</td><td>+1.98</td><td>+0.69</td><td>+2.27</td><td class="tc">+2.0 → +3.7</td></tr>
      <tr><td>ACC_L</td><td>−2.47**</td><td>−1.29</td><td>−3.55**</td><td>−2.44*</td><td>−2.34*</td><td>−2.10</td><td>−2.73</td><td>−0.97</td><td class="tc">−0.1 → −3.4</td></tr>
      <tr><td>dROE</td><td>+5.41**</td><td>+7.72**</td><td>+3.27**</td><td>+5.38**</td><td>+5.62**</td><td>+5.27**</td><td>−3.36</td><td>+7.15**</td><td class="tc">+9.7 → +19.1</td></tr>
      <tr><td>SUE_ROE</td><td>+5.44**</td><td>+8.21**</td><td>+3.20*</td><td>+5.24**</td><td>+5.65**</td><td>+5.46**</td><td>+0.20</td><td>+6.90**</td><td class="tc">+9.5 → +19.6</td></tr>
      <tr><td>dRevA</td><td>+3.72**</td><td>+4.96**</td><td>+2.58</td><td>+3.66**</td><td>+3.65**</td><td>+3.67**</td><td>−0.15</td><td>+3.79</td><td class="tc">+4.2 → +11.4</td></tr>
      <tr><td>ddROE</td><td>+2.48**</td><td>+4.00**</td><td>+1.07</td><td>+2.65**</td><td>+2.49**</td><td>+2.37**</td><td>−1.35</td><td>+3.99**</td><td class="tc">+6.2 → +16.1</td></tr>
      <tr><td>ddROE_yoy</td><td>+3.86**</td><td>+5.13**</td><td>+2.83**</td><td>+4.13**</td><td>+3.91**</td><td>+3.95**</td><td>−2.01</td><td>+3.73*</td><td class="tc">+5.1 → +13.6</td></tr>
      <tr><td>ddRevA</td><td>+2.27**</td><td>+3.09**</td><td>+1.52</td><td>+2.88**</td><td>+2.41**</td><td>+2.22**</td><td>+4.05</td><td>+4.84**</td><td class="tc">+1.4 → +11.9</td></tr>
      <tr><td>AG</td><td>−1.26</td><td>−0.54</td><td>−1.92</td><td>−0.50</td><td>−1.36</td><td>−0.55</td><td>−4.99*</td><td>−1.51</td><td class="tc">+0.5 → +0.1</td></tr>
      <tr><td>EP</td><td>+4.37*</td><td>+5.56</td><td>+3.27</td><td>+8.33**</td><td>+4.46*</td><td>+5.15*</td><td>+2.34</td><td>+9.98**</td><td class="tc">+3.7 → +0.4</td></tr>
      <tr><td>BM</td><td>+7.74**</td><td>+5.61**</td><td>+9.71**</td><td>+9.45**</td><td>+7.81**</td><td>+7.97**</td><td>+11.68**</td><td>+9.34**</td><td class="tc">−3.7 → −1.5</td></tr>
      <tr><td>DY</td><td>+3.62*</td><td>+2.06</td><td>+5.06*</td><td>+6.87**</td><td>+3.59*</td><td>+4.22*</td><td>+3.91</td><td>+9.12**</td><td class="tc">+0.6 → −0.9</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>* 表示 |<em>t</em><sub>NW</sub>| ≥ 1.96，** 表示 |<em>t</em><sub>NW</sub>| ≥ 2.58。「稳健盈利」列复现 He &amp; Narayanamoorthy (2020)<sup>[19]</sup> 过滤条件：要求过去连续 4 个单季度归母净利润均为正，且 <code>dROE</code> 滚动标准差低于当期截面中位数。末列「公告窗 前→后」报告精确首次披露日 [−1, +1] 窗口 Rank IC 由 2010—2017 至 2018—2026 的变化。</p>

表10 揭示了四项对当下（2026 年）A 股实盘具有决定性意义的规律（全面印证假说 H4）：

1. <strong>2018—2026 年的「定价效率跃迁」——公告跳价翻倍、盈余漂移腰斩、质量与红利崛起：</strong> 这是本文最具现实警醒价值的发现。以 2018 年（MSCI 纳入 A 股、陆股通大规模流入、量化多因子扩容、商誉暴雷与资管新规落地）为分水岭，<strong>财报公告窗 [−1, +1] 的即时定价强度全线翻倍甚至数倍跃升</strong>：<code>dROE</code> 从 +9.7% 翻倍至 <strong>+19.1%</strong>，<code>SUE_ROE</code> 从 +9.5% 翻倍至 <strong>+19.6%</strong>，<code>dRevA</code> 从 +4.2% 增至 <strong>+11.4%</strong>（2.7 倍），<code>ddROE</code> 从 +6.2% 跃升至 <strong>+16.1%</strong>（2.6 倍），<code>ddRevA</code> 从 +1.4% 狂飙至 <strong>+11.9%</strong>（8.5 倍）！随之而来的是套利拥挤导致的事后漂移大幅收敛：<code>dROE</code> 法定可交易 IC 从 +7.72%** 压缩约 58% 至 <strong>+3.27%**（<em>t</em> = +3.0）</strong>（事后 60 日 PEAD 亦从 +6.67%** 降至 +2.95%*），虽仍稳健显著但已告别早期躺赢时代；而 2 阶环比加速 <code>ddROE</code> 则从 +4.00%** 衰减至 <strong>+1.07%（<em>t</em> = +1.3，不再显著）</strong>（仅同比二阶 <code>ddROE_yoy</code> 保持 +2.83%** 显著）。<strong>然而，并非所有基本面因子都在衰减——恰恰相反，两类慢因子在 2018—2026 年变得空前强大：</strong> 应计质量 <code>ACC_L</code> 的法定可交易 IC 从 −1.29%（不显著）猛增至 <strong>−3.55%**（<em>t</em> = −6.6！）</strong>（公告窗亦从 −0.1% 锐化至 −3.4%），表明退市趋严与爆雷记忆使市场对「纸面富贵」的惩罚空前严厉；深价值 <code>BM</code>（+5.61%** → <strong>+9.71%**</strong>）与高股息 <code>DY</code>（+2.06% → <strong>+5.06%*</strong>）同样大幅强化。
2. <strong>精确复现 He &amp; Narayanamoorthy (2020)<sup>[19]</sup> 的质量过滤放大效应：</strong> 在「连续 4 季盈利且盈余波动率低于中位数」的<strong>稳健盈利</strong>子样本中，高阶与估值因子的信噪比全面飙升：<code>ddROE</code> 法定 IC 从 +2.48%** 跃升至 <strong>+3.99%**</strong>（PEAD +3.60%**），<code>ddRevA</code> 从 +2.27%** 翻倍至 <strong>+4.84%**</strong>，<code>dROE</code> 升至 <strong>+7.15%**</strong>（PEAD <strong>+7.80%**</strong>），<code>EP</code> 与 <code>DY</code> 更是飙升至 <strong>+9.98%** 与 +9.12%**</strong>。可见，2 阶加速度在亏损反转与暴涨暴跌的低质股中多为基数噪声，<strong>唯有叠加盈利稳定性底线过滤，二阶拐点才显现真正的预测价值</strong>。
3. <strong>主板 vs 创业/科创板制度分化：</strong> 剔除 ST 与限定主板后，全部主结论几乎完全不变（主板 <code>dROE</code> +5.27%**、<code>ddROE</code> +2.37%**、<code>BM</code> +7.97%**、<code>EP</code> +5.15%*、<code>DY</code> +4.22%*）。相反，在<strong>创业板/科创板</strong>（注册制后 20% 涨跌幅大幅加快单日定价吸收、成长预期博弈前置）中，<code>dROE</code> 在同期季（+14.47%）、公告前 60 日（+11.42%）与公告窗（+13.54%）反应极为剧烈，但<strong>公告后完全不留漂移</strong>（PEAD −0.57%，法定可交易 −3.36%，<em>t</em> = −0.9），反而呈现强烈的估值均值回归（<code>BM</code> <strong>+11.68%**</strong>）与反盲目扩张（<code>AG</code> <strong>−4.99%*</strong>）。需要提示的是，由于每个行业仅均匀抽样 26 只，早期截面中同行业内创业/科创板个股数量较少，该列估计方差大于主板，宜作方向性参考。
4. <strong>剔除最小 30% 壳股（LSY 2019）全面增厚基本面有效性：</strong> 除 1 阶/2 阶变动纹丝不动（<code>dROE</code> +5.38%**、<code>ddROE</code> +2.65%**）外，<code>OCFA_L</code>（+1.85% → <strong>+3.76%**</strong>）、<code>EP</code>（+4.37%* → <strong>+8.33%**</strong>）、<code>BM</code>（+7.74%** → <strong>+9.45%**</strong>）与 <code>DY</code>（+3.62%* → <strong>+6.87%**</strong>）全线强化。

### 8.2 五项诚实的研究局限

对照专业资产定价实证标准，本文明确列出五项无法完全消除的局限，以便读者审慎评估结论外推边界：

1. <strong>残余退市生存者偏差：</strong> 尽管本文采用行业分层均匀随机抽样规避了「2026 年事后大龙头选择偏差」并保留了 28 只现存 ST/*ST 股，但自有数据库仅收录当前在市证券，不包含 2010—2026 年间已退市摘牌公司。考虑到退市股多集中于低盈利、高应计、业绩恶化且最小市值的尾部分位，其缺失大概率会<strong>略微低估</strong>高 <code>dROE</code>、低 <code>ACC_L</code> 与去壳质量因子的真实多空收益，但同时可能<strong>高估</strong>全样本 <code>SIZE</code> 最小盘 <code>Q1</code>（+16.1%）的壳股收益。
2. <strong>财务数值的追溯重述属性：</strong> 虽然本文创新性地利用 <code>raw_report_date(t−4)</code> 将 98.4% 样本的<strong>首次披露日期</strong>精确还原至单日，但上游财报库仅保存各报告期的最终合并报表数值，未保留「初报快照（as-first-reported）」。少数经历重大同一控制下并购或会计差错更正的公司，其历史重述数字与披露当日市场可见数字可能存在偏差。
3. <strong>静态申万 2021 一级行业分类：</strong> 全样本沿用最新申万 2021 行业标签，未还原历史跨行业重组/主业变更前的旧分类，对极少数借壳转型标的的早期同业分组可能造成轻微归类噪声。
4. <strong>每行业上限 26 只的抽样方差：</strong> 为兼顾全史抓取负载，电子（497 只）、机械设备（543 只）、医药生物（480 只）、基础化工（413 只）等大行业按 26 只/业抽取（约占 5%–6%），虽在全市场聚合（799 只、37,555 条观测）与大板块层面统计功效极高，但<strong>附表1 中单个大行业的点估计存在不可忽略的抽样误差</strong>（因此单行业极值不宜机械过度拟合，应结合表8 大板块规律理解）。
5. <strong>多空卖空限制与微观冲击成本：</strong> 表5 的 <code>Q5 − Q1</code> 属于学术标准的多空因子剥离口径；A 股现实中融券成本高昂且券源受限，个人投资者主要执行<strong>纯多头（做多 Q5 行业内优胜股、规避 Q1 尾部雷股）</strong>。观察表5 的 Q5 与 Q3 相对收益（例如 <code>L1_Velocity</code> 的 <code>Q5 = +17.4%</code> 跑赢中位组 <code>Q3 = +9.1%</code> 达 +8.3 pp，同时 <code>Q1 = +5.1%</code> 落后 Q3 达 −4.0 pp），可知<strong>多头端贡献了约三分之二的超额收益</strong>，在纯多头约束下依然高度可落地；但 15 bps 单边固定费率未对小盘股冲击成本或极少数财报次日涨停买不进做差异化加罚（不过表4B 的 [+3, +60] 延后检验已验证涨停锁死对 1 阶漂移影响不足 0.25 pp）。

### 8.3 对个人投研与本站工作台的落地建议

将本篇与姊妹篇<a href="/economics/a-share-rebalancing-multifactor-study">《动态再平衡与风险权重配置的有效性检验》</a>串联，恰好形成一套可在本站<a href="/economics/a-share-quant-workbench">《A股投研与组合工作台》</a>直接落地的<strong>「两步法」纪律框架</strong>：

- <strong>第一步 · 在「多维筛选」与「同业对比」中做行业内选股（本篇结论）：</strong>（1）<strong>先设底线排除壳股与噪声</strong>——剔除全市场市值后 30% 与连续亏损/盈余剧烈波动标的，让估值、股息与现金流指标恢复正常辨识度；（2）<strong>看财报盯紧「1 阶双验证 + 现金流/低应计」</strong>——不要只盯着静态高 ROE 买在情绪高点，而应优先筛选同业内 <code>dROE</code>（或 <code>SUE_ROE</code>）与 <code>dRevA</code>（营收增量）<strong>双双同比改善</strong>、且经营现金流覆盖净利润（低 <code>ACC_L</code>，消费/医药尤为关键）的标的；<strong>2 阶加速 <code>ddROE</code> 仅在稳健盈利的非金融股中作为拐点加分项</strong>，切忌围绕亏损股的季度环比暴增频繁追高换手；（3）<strong>分持有期切换核心锚</strong>——按 4/30、8/31、10/31 三个财报窗口做年度 3 次跟踪调仓时（尤其是一季报后与三季报后），给予 1 阶盈利与营收变动更高权重；若计划 <strong>3–5 年长期持股</strong>，则必须把「期初合理/偏低估值（<code>BM</code>/<code>EP</code>）、真实现金股息（<code>DY</code>）、低应计质量（低 <code>ACC_L</code>）与克制扩产（低 <code>AG</code>）」置于首位，并把研究精力投入到判断「未来 3–5 年 ROE 能否维持或抬升」而非背诵过去 5 年 ROE；（4）<strong>分行业因地制宜</strong>——银行/公用/基建重估值股息，大消费死守回款与低应计，TMT 科技盯紧营收扩张，上游资源与中游制造结合低成本盈利与克制扩产（低 <code>AG</code>）防内卷，创业/科创板切忌财报利好落地后再盲目追涨 PEAD。
- <strong>第二步 · 在「行业相关性」与「自选组合」中做跨行业配权（前文结论）：</strong> 在各低相关行业内按上述标准选出 3–7 只候选标的并组成跨行业池后，采用<strong>风险平价（ERC）、波动率倒数（IV）或最大分散度（MD）</strong>配合 <strong>250–500 日波动率回看窗口</strong>与<strong>季度/半年度定期再平衡</strong>，在不预测个股短期涨跌的前提下收敛组合回撤、稳健收割跨行业再平衡红利。
- <strong>顺带附注一项数据库优化建议：</strong> 鉴于本次审计发现上游比较列覆写导致历史利润表 <code>report_date</code> 漂移 1 年，工作台后端后续计算历史 PIT 首次披露日时，建议将 <code>compute_effective_report_date</code> 由「直接按年截断」升级为「优先回溯取 <code>t − 4</code> 比较行原始 <code>report_date</code>」，即可无痛将事件日精度覆盖提升至 98% 以上。

---

## 九、结论

本文以 2010Q1—2026Q3 跨 31 个申万一级行业均匀随机抽样的 799 只 A 股（37,555 个公司-季度全收益面板）为样本，在精确还原 98.4% 单日首次披露日与闭式重构历史未复权市值/股息率的基础上，系统检验了行业内 0 阶水平、1 阶变动、2 阶加速及估值/现金流因子的领先—滞后关系与可交易有效性。核心结论如下：

1. <strong>市场对不同阶次财务信息的定价节奏截然分层：</strong> 0 阶静态盈利水平（<code>ROE_L</code>）因高度自相关（<em>ρ</em><sub>1</sub> = 0.899）而被提前 2 个季度充分计价（事前占 77.8%，公告后首月呈 −2.77%「见光死」）；1 阶同比变动（<code>dROE</code>）事前计价 57.3%、公告窗跳价 28.9%、事后留存 13.9% 真实漂移；2 阶环比加速（<code>ddROE</code>）事前仅被预期 25.5%、高达 <strong>56.5%</strong> 的价值重估集中爆发于公告窗 [−1, +1]。与利润表数字相反，应计质量 <code>ACC_L</code> 有 <strong>64.8%</strong> 的定价发生于公告之后。
2. <strong>区分「报告期末」与「精确披露日」至关重要：</strong> 朴素报告期末对齐 <em>k</em> = +1 呈现的 +15.40%（<code>dROE</code>）与 +9.60%（<code>ddROE</code>）中，约 69%–76% 属于财报于次季披露的前视错觉；但严格在精确首次披露日后入场，1 阶盈利与营收变动仍在 [+2, +60] 留存 +3.40% 至 +5.59% 的真实 PEAD（<code>q</code> &lt; 0.01），且一季报后最强（+9.5%）、中报后向低应计与低扩产切换。
3. <strong>1 阶变动主导中短期可交易超额，2 阶加速属高换手辅助项：</strong> 在 4/30、8/31、10/31 严格事后 50 期回测中，1 阶复合组合实现扣费净年化 <strong>+11.16%</strong>（净夏普 1.21，最大回撤 −6.5%），且 <code>SUE_ROE</code> 在等权（+10.71%）与市值加权（+10.67%）下几乎零衰减；2 阶加速单因子虽显著但年换手近 500%，在 Fama–MacBeth 回归中多被 <code>dROE</code> 与 <code>dRevA</code> 吸收，仅在非金融样本法定调仓与持续盈利低波子样本中提供显著独立增量。
4. <strong>基本面定价在「时间」与「时代」双维度上发生深刻轮换：</strong> 横跨持有期，同期解释度由 1Q 的 6.75% 升至 5Y 的 30.68%，但前瞻预测由短期的 1 阶景气变动让位于 5 年期的期初低估值、高股息、低应计、充沛现金流与克制资产扩张；横跨时代，2018—2026 年公告窗即时跳价强度翻倍、传统盈余漂移压缩近六成（<code>dROE</code> 仍维持 +3.27%** 显著，而 <code>ddROE</code> 衰减至 +1.07% 不显著），但应计质量（−3.55%**，<em>t</em> = −6.6）、账面价值（+9.71%**）与高股息（+5.06%*）反而愈发锋利。
5. <strong>壳股过滤与行业匹配缺一不可，且月季尺度的同业龙头扩散不显著：</strong> 剔除最小 30% 壳市值股后，小盘效应归零，估值/股息/现金流全面释放（全维复合 IC 跃升至 <strong>+8.52%</strong>、净年化 <strong>+9.80%</strong>）。Hou (2007) 龙头→小盘滞后扩散在季频（<em>p</em> = 0.949）与 20 日月频（<em>p</em> = 0.198）均未获统计显著证实，提示同业景气映射交易仅宜在更短的财报事件日频窗口审慎评估。

---

## 附录

<p class="tbl-title">附表1 全部 31 个申万 2021 一级行业样本覆盖与核心基本面因子 Rank IC 全表（按 <code>dROE</code> 事后 60 日 PEAD 降序排列）</p>
<div class="acad-tbl-wrap">
  <table class="three-line compact">
    <thead>
      <tr>
        <th class="tl" rowspan="2">申万一级</th>
        <th class="tl" rowspan="2">板块</th>
        <th rowspan="2">非北交</th>
        <th rowspan="2">抽样</th>
        <th rowspan="2">季均N</th>
        <th rowspan="2">≥8季</th>
        <th class="tc" colspan="2">同步 k=0 (%)</th>
        <th class="tc" colspan="4">事后 PEAD [+2,+60] (%)</th>
        <th class="tc" colspan="4">法定可交易 IC (%)</th>
        <th rowspan="2">dROE<br>抢跑率</th>
      </tr>
      <tr>
        <th>ROE_L</th>
        <th>dROE</th>
        <th>dROE</th>
        <th><em>t</em><sub>NW</sub></th>
        <th>dRevA</th>
        <th>ddROE</th>
        <th>dROE</th>
        <th>EP</th>
        <th>DY</th>
        <th>ACC_L</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>通信</td><td class="tl">TMT科</td><td>122</td><td>26</td><td>16.6</td><td>64</td><td>+16.2</td><td>+19.4</td><td>+11.4</td><td>+2.56</td><td>+11.4</td><td>+6.4</td><td>+11.5</td><td>+5.2</td><td>−2.2</td><td>−4.2</td><td>79.9%</td></tr>
      <tr><td>煤炭</td><td class="tl">上游资源</td><td>33</td><td>26</td><td>24.8</td><td>67</td><td>+13.8</td><td>+13.3</td><td>+10.4</td><td>+4.13</td><td>+3.1</td><td>+4.6</td><td>+9.0</td><td>+9.1</td><td>+4.2</td><td>−5.9</td><td>76.4%</td></tr>
      <tr><td>交通运输</td><td class="tl">公用基建</td><td>126</td><td>26</td><td>21.8</td><td>67</td><td>+8.3</td><td>+12.4</td><td>+8.9</td><td>+2.55</td><td>−0.6</td><td>+4.1</td><td>+10.8</td><td>+11.1</td><td>+6.9</td><td>−0.4</td><td>79.5%</td></tr>
      <tr><td>电子</td><td class="tl">TMT科</td><td>497</td><td>26</td><td>12.3</td><td>44</td><td>+9.9</td><td>+12.9</td><td>+8.6</td><td>+2.10</td><td>+0.5</td><td>+6.6</td><td>+5.6</td><td>+6.4</td><td>+5.3</td><td>−5.9</td><td>73.3%</td></tr>
      <tr><td>钢铁</td><td class="tl">上游资源</td><td>44</td><td>26</td><td>24.1</td><td>67</td><td>+11.4</td><td>+18.5</td><td>+7.7</td><td>+1.95</td><td>+5.5</td><td>+9.1</td><td>+4.6</td><td>+1.1</td><td>+5.0</td><td>−2.2</td><td>82.5%</td></tr>
      <tr><td>环保</td><td class="tl">公用基建</td><td>130</td><td>26</td><td>15.1</td><td>60</td><td>+3.7</td><td>+5.6</td><td>+7.4</td><td>+1.52</td><td>−4.5</td><td>+2.6</td><td>+2.8</td><td>+3.4</td><td>+8.9</td><td>+0.7</td><td>81.0%</td></tr>
      <tr><td>非银金融</td><td class="tl">大金融</td><td>78</td><td>26</td><td>19.6</td><td>67</td><td>+2.0</td><td>+11.4</td><td>+6.2</td><td>+1.74</td><td>+6.3</td><td>+3.8</td><td>+0.4</td><td>+0.4</td><td>−0.3</td><td class="tc">—</td><td>80.8%</td></tr>
      <tr><td>商贸零售</td><td class="tl">大消费</td><td>99</td><td>26</td><td>22.2</td><td>67</td><td>+6.3</td><td>+7.3</td><td>+5.8</td><td>+2.22</td><td>+7.3</td><td>+1.9</td><td>+7.1</td><td>+6.1</td><td>+7.0</td><td>−4.5</td><td>79.1%</td></tr>
      <tr><td>传媒</td><td class="tl">TMT科</td><td>129</td><td>26</td><td>19.8</td><td>65</td><td>+7.6</td><td>+11.6</td><td>+5.5</td><td>+1.68</td><td>+7.2</td><td>−1.2</td><td>+3.3</td><td>+3.3</td><td>+3.0</td><td>+3.8</td><td>81.4%</td></tr>
      <tr><td>建筑材料</td><td class="tl">中游制造</td><td>72</td><td>26</td><td>19.5</td><td>67</td><td>+10.6</td><td>+13.5</td><td>+5.4</td><td>+1.29</td><td>+1.8</td><td>−4.4</td><td>+4.5</td><td>+3.9</td><td>+6.6</td><td>+2.4</td><td>84.8%</td></tr>
      <tr><td>轻工制造</td><td class="tl">大消费</td><td>156</td><td>26</td><td>13.7</td><td>60</td><td>+4.9</td><td>+17.1</td><td>+5.4</td><td>+1.22</td><td>+2.7</td><td>+2.9</td><td>+8.3</td><td>+0.5</td><td>+2.4</td><td>−0.8</td><td>84.2%</td></tr>
      <tr><td>银行</td><td class="tl">大金融</td><td>42</td><td>26</td><td>17.2</td><td>67</td><td>+9.6</td><td>+9.6</td><td>+4.6</td><td>+1.12</td><td>−1.6</td><td>+0.9</td><td>+9.4</td><td>+17.5</td><td>+14.7</td><td class="tc">—</td><td>82.5%</td></tr>
      <tr><td>国防军工</td><td class="tl">中游制造</td><td>137</td><td>26</td><td>15.1</td><td>67</td><td>+10.3</td><td>+10.8</td><td>+4.5</td><td>+1.21</td><td>+4.1</td><td>+3.2</td><td>+8.2</td><td>+4.6</td><td>+4.6</td><td>+4.4</td><td>78.3%</td></tr>
      <tr><td>食品饮料</td><td class="tl">大消费</td><td>122</td><td>26</td><td>17.8</td><td>67</td><td>+8.2</td><td>+14.2</td><td>+4.3</td><td>+0.98</td><td>+4.1</td><td>+1.5</td><td>+4.7</td><td>−0.3</td><td>+0.3</td><td>−14.5</td><td>90.7%</td></tr>
      <tr><td>石油石化</td><td class="tl">上游资源</td><td>47</td><td>26</td><td>23.4</td><td>67</td><td>+9.8</td><td>+10.3</td><td>+4.3</td><td>+1.47</td><td>+5.2</td><td>+2.8</td><td>+7.7</td><td>+2.7</td><td>−2.4</td><td>−3.3</td><td>83.3%</td></tr>
      <tr><td>房地产</td><td class="tl">公用基建</td><td>95</td><td>26</td><td>23.8</td><td>67</td><td>+8.6</td><td>+2.1</td><td>+4.1</td><td>+1.24</td><td>+5.3</td><td>+2.9</td><td>+3.4</td><td>+8.2</td><td>+7.4</td><td>+2.6</td><td>80.3%</td></tr>
      <tr><td>纺织服饰</td><td class="tl">大消费</td><td>105</td><td>26</td><td>16.5</td><td>60</td><td>+3.8</td><td>+15.6</td><td>+4.1</td><td>+1.07</td><td>−0.4</td><td>0.0</td><td>+11.0</td><td>+3.7</td><td>−1.0</td><td>−2.7</td><td>89.3%</td></tr>
      <tr><td>有色金属</td><td class="tl">上游资源</td><td>141</td><td>26</td><td>19.4</td><td>67</td><td>+4.4</td><td>+8.1</td><td>+3.8</td><td>+1.05</td><td>+1.5</td><td>+1.4</td><td>+7.1</td><td>+1.3</td><td>−0.7</td><td>−0.7</td><td>88.8%</td></tr>
      <tr><td>公用事业</td><td class="tl">公用基建</td><td>137</td><td>26</td><td>22.7</td><td>67</td><td>+5.1</td><td>+9.2</td><td>+3.8</td><td>+1.27</td><td>+1.7</td><td>+1.3</td><td>+2.8</td><td>+4.3</td><td>+5.5</td><td>−4.2</td><td>86.6%</td></tr>
      <tr><td>电力设备</td><td class="tl">中游制造</td><td>379</td><td>26</td><td>14.0</td><td>64</td><td>+8.7</td><td>+15.2</td><td>+3.7</td><td>+0.78</td><td>+5.0</td><td>+2.7</td><td>+7.3</td><td>+0.6</td><td>+5.5</td><td>−5.9</td><td>92.7%</td></tr>
      <tr><td>基础化工</td><td class="tl">中游制造</td><td>413</td><td>26</td><td>17.3</td><td>65</td><td>+6.9</td><td>+24.8</td><td>+3.2</td><td>+0.91</td><td>−0.7</td><td>+0.3</td><td>+5.4</td><td>−0.5</td><td>+3.0</td><td>−0.1</td><td>94.3%</td></tr>
      <tr><td>综合</td><td class="tl">公用基建</td><td>20</td><td>20</td><td>19.8</td><td>67</td><td>+7.4</td><td>+8.1</td><td>+2.7</td><td>+0.97</td><td>+4.9</td><td>+4.7</td><td>+3.1</td><td>+0.2</td><td>−0.3</td><td>−0.5</td><td>87.6%</td></tr>
      <tr><td>计算机</td><td class="tl">TMT科</td><td>335</td><td>26</td><td>17.3</td><td>65</td><td>+11.4</td><td>+12.8</td><td>+2.0</td><td>+0.60</td><td>+5.3</td><td>+1.1</td><td>+2.2</td><td>+0.7</td><td>+3.1</td><td>−8.8</td><td>94.7%</td></tr>
      <tr><td>社会服务</td><td class="tl">大消费</td><td>82</td><td>26</td><td>17.3</td><td>67</td><td>+4.6</td><td>+5.1</td><td>+1.8</td><td>+0.60</td><td>+4.7</td><td>−4.0</td><td>+7.4</td><td>+9.2</td><td>+5.7</td><td>−4.2</td><td>93.0%</td></tr>
      <tr><td>家用电器</td><td class="tl">大消费</td><td>92</td><td>26</td><td>15.6</td><td>61</td><td>+6.1</td><td>+13.2</td><td>+1.6</td><td>+0.34</td><td>+11.5</td><td>−1.2</td><td>+2.1</td><td>+5.7</td><td>+2.4</td><td>−2.8</td><td>95.5%</td></tr>
      <tr><td>建筑装饰</td><td class="tl">公用基建</td><td>147</td><td>26</td><td>19.8</td><td>66</td><td>+8.6</td><td>+8.4</td><td>+1.5</td><td>+0.36</td><td>−2.4</td><td>−4.1</td><td>+1.8</td><td>+8.8</td><td>+8.7</td><td>−1.4</td><td>94.3%</td></tr>
      <tr><td>医药生物</td><td class="tl">医药生物</td><td>480</td><td>26</td><td>13.7</td><td>44</td><td>+4.7</td><td>+19.6</td><td>−0.5</td><td>−0.10</td><td>+1.6</td><td>+1.6</td><td>+3.5</td><td>+1.8</td><td>+9.0</td><td>−3.5</td><td>100.0%</td></tr>
      <tr><td>农林牧渔</td><td class="tl">大消费</td><td>103</td><td>26</td><td>20.5</td><td>67</td><td>+8.1</td><td>+12.4</td><td>−1.3</td><td>−0.46</td><td>−1.3</td><td>+1.3</td><td>+0.5</td><td>+0.5</td><td>−0.7</td><td>−1.2</td><td>100.0%</td></tr>
      <tr><td>美容护理</td><td class="tl">大消费</td><td>28</td><td>26</td><td>12.3</td><td>34</td><td>+4.1</td><td>+18.9</td><td>−2.7</td><td>−0.72</td><td>+7.0</td><td>+2.6</td><td>+1.6</td><td>−7.8</td><td>+0.7</td><td>−3.5</td><td>100.0%</td></tr>
      <tr><td>汽车</td><td class="tl">中游制造</td><td>291</td><td>26</td><td>13.8</td><td>44</td><td>+5.9</td><td>+15.7</td><td>−4.8</td><td>−1.07</td><td>−0.6</td><td>+2.0</td><td>+1.3</td><td>+2.1</td><td>+0.8</td><td>−9.1</td><td>100.0%</td></tr>
      <tr><td>机械设备</td><td class="tl">中游制造</td><td>543</td><td>25</td><td>13.8</td><td>44</td><td>+4.6</td><td>+4.0</td><td>−6.3</td><td>−1.41</td><td>+6.0</td><td>+1.5</td><td>+0.4</td><td>+11.1</td><td>+13.8</td><td>−0.4</td><td>100.0%</td></tr>
    </tbody>
  </table>
</div>
<p class="tbl-note"><em>注：</em>单行业截面计算统一要求当季该行业有效标的数 <em>n</em> ≥ 7（以抑制极小样本秩相关方差）；「非北交」为该行业在数据库中剔除北交所后的在市证券总数（合计 5,225 只），「抽样」为实际成功匹配家数（合计 799 只，其中机械设备 1 只因有效日频行情不足 60 日未入池），「季均 N」为 2010Q1—2026Q3 季均通过 IPO ≥ 180 日门槛的标的数。「dROE 抢跑率」定义为 max(0, Pre) / [max(0, Pre) + max(0, Post60)]，其中 Pre 为公告前三个非重叠窗口（[−120,−61]、[−60,−21]、[−20,−2]）<code>dROE</code> Rank IC 之和（不含公告窗 [−1,+1]）；当 Post60 ≤ 0 时记为 100.0%。因每行业抽样上限为 26 只，单个大行业估计方差较大，宜结合表8 七大板块稳健解读。</p>

---

### 参考文献

<div class="acad-ref">

[1] Ball, R., &amp; Brown, P. (1968). An empirical evaluation of accounting income numbers. *Journal of Accounting Research*, 6(2), 159–178.

[2] Bernard, V. L., &amp; Thomas, J. K. (1989). Post-earnings-announcement drift: Delayed price response or risk premium? *Journal of Accounting Research*, 27(Supplement), 1–36.

[3] Kothari, S. P., &amp; Sloan, R. G. (1992). Information in prices about future earnings: Implications for earnings response coefficients. *Journal of Accounting and Economics*, 15(2–3), 143–171.

[4] Collins, D. W., Kothari, S. P., Shanken, J., &amp; Sloan, R. G. (1994). Lack of timeliness and noise as explanations for the low contemporaneous return-earnings association. *Journal of Accounting and Economics*, 18(3), 289–324.

[5] Sloan, R. G. (1996). Do stock prices fully reflect information in accruals and cash flows about future earnings? *The Accounting Review*, 71(3), 289–315.

[6] Piotroski, J. D. (2000). Value investing: The use of historical financial statement information to separate winners from losers. *Journal of Accounting Research*, 38(Supplement), 1–41.

[7] Mohanram, P. S. (2005). Separating winners from losers among low book-to-market stocks using financial statement analysis. *Review of Accounting Studies*, 10(2), 133–170.

[8] Jegadeesh, N., &amp; Livnat, J. (2006). Revenue surprises and stock returns. *Journal of Accounting and Economics*, 41(1–2), 147–171.

[9] Hou, K. (2007). Industry information diffusion and the lead-lag effect in stock returns. *Review of Financial Studies*, 20(4), 1113–1138.

[10] Soliman, M. T. (2008). The use of DuPont analysis by market participants. *The Accounting Review*, 83(3), 823–853.

[11] Cooper, M. J., Gulen, H., &amp; Schill, M. J. (2008). Asset growth and the cross-section of stock returns. *Journal of Finance*, 63(4), 1609–1651.

[12] Novy-Marx, R. (2013). The other side of value: The gross profitability premium. *Journal of Financial Economics*, 108(1), 1–28.

[13] Fama, E. F., &amp; French, K. R. (2015). A five-factor asset pricing model. *Journal of Financial Economics*, 116(1), 1–22.

[14] Ball, R., Gerakos, J., Linnainmaa, J. T., &amp; Nikolaev, V. (2016). Accruals, cash flows, and operating profitability in the cross section of stock returns. *Journal of Financial Economics*, 121(1), 28–45.

[15] Akbas, F., Jiang, C., &amp; Koch, P. D. (2017). The trend in firm profitability and the cross-section of stock returns. *The Accounting Review*, 92(5), 1–32.

[16] Hsu, J., Viswanathan, V., Wang, M., &amp; Wool, P. (2018). Anomalies in Chinese A-shares. *Journal of Portfolio Management*, 44(7), 108–123.

[17] Asness, C. S., Frazzini, A., &amp; Pedersen, L. H. (2019). Quality minus junk. *Review of Accounting Studies*, 24(1), 34–112.

[18] Liu, J., Stambaugh, R. F., &amp; Yuan, Y. (2019). Size and value in China. *Journal of Financial Economics*, 134(1), 48–69.

[19] He, S., &amp; Narayanamoorthy, G. (2020). Earnings acceleration and stock returns. *Journal of Accounting and Economics*, 69(1), 101238.

[20] Hou, K., Xue, C., &amp; Zhang, L. (2020). Replicating anomalies. *Review of Financial Studies*, 33(5), 2019–2133.

[21] Hou, K., Mo, H., Xue, C., &amp; Zhang, L. (2021). An augmented *q*-factor model with expected growth. *Review of Finance*, 25(1), 1–41.

[22] Li, Z., Liu, L. X., Liu, X., &amp; Wei, K. C. J. (2024). Replicating and digesting anomalies in the Chinese A-share market. *Management Science*, 70, 5066–5090.

[23] Fama, E. F., &amp; MacBeth, J. D. (1973). Risk, return, and equilibrium: Empirical tests. *Journal of Political Economy*, 81(3), 607–636.

[24] Newey, W. K., &amp; West, K. D. (1987). A simple, positive semi-definite, heteroskedasticity and autocorrelation consistent covariance matrix. *Econometrica*, 55(3), 703–708.

[25] Benjamini, Y., &amp; Hochberg, Y. (1995). Controlling the false discovery rate: A practical and powerful approach to multiple testing. *Journal of the Royal Statistical Society: Series B*, 57(1), 289–300.

[26] 于李胜, 王艳艳. (2006). 信息不确定性与盈余公告后漂移现象(PEAD)——来自中国上市公司的经验证据. *管理世界*, (3), 40–49.

[27] 孔东民. (2008). 有限套利与盈余公告后价格漂移. *中国管理科学*, (6), 16–23.

[28] 游家兴, 邵平平, 刘淳. (2026). 市场边缘化公司盈余公告后价格漂移现象研究. *金融研究*, (2), 152–169.

</div>
