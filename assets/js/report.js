/*
 * HALL LAB — report builder, Markdown preview renderer, zip export.
 */
(function (window) {
  'use strict';

  const U = window.HallUI;
  const P = window.HallPhysics;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
  function mdCell(v) {
    return String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  }
  function table(headers, rows, align) {
    const aligns = align || headers.map(() => 'left');
    const sep = a => (a === 'right' || a === '---:') ? '---:' : (a === 'center' || a === ':---:') ? ':---:' : '---';
    return [
      '| ' + headers.map(mdCell).join(' | ') + ' |',
      '| ' + aligns.map(sep).join(' | ') + ' |',
      ...rows.map(r => '| ' + r.map(mdCell).join(' | ') + ' |')
    ].join('\n');
  }
  function img(uri, alt) {
    if (!uri) return '';
    return `![${alt.replace(/]/g, '')}](${uri})`;
  }
  function caption(text) { return `*${text}*`; }
  function n(v, d) { return U.fmt(v, d == null ? 3 : d); }
  function srcLabel(moduleKey, dataSource) {
    if (moduleKey === 'angle') return '计算机仿真生成（仿真模块）';
    if (dataSource === 'demo') return '平台演示数据（非实测，仅用于功能展示）';
    return '实验实测录入';
  }
  function metaBlock(meta, dataSource, moduleKey) {
    const lines = [
      `> **实验平台**：HALL LAB · 基于霍尔效应的多模块应用拓展实验平台  `,
      `> **实验人**：${meta.operator || '未填写'} ｜ **小组**：${meta.group || '未填写'} ｜ **实验日期**：${meta.date || meta.today || '—'}  `,
      `> **仪器编号**：${meta.device || '未填写'} ｜ **报告生成**：${U.dateTime(meta.generatedAt || new Date().toISOString())}  `,
      `> **数据来源**：${srcLabel(moduleKey, dataSource)}  `
    ];
    return lines.join('\n');
  }
  function simNotice() {
    return '> **注：本模块数据由计算机仿真生成，用于验证传感器只对垂直分量敏感的理论特性。**\n\n';
  }
  function notesBlock(notes) {
    if (!notes) return '';
    return `\n### 附：实验备注\n\n${String(notes).split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => '- ' + l).join('\n')}\n`;
  }
  function dataSourceNote(moduleKey, dataSource) {
    if (moduleKey === 'angle') return '本报告的全部电压数据由计算机仿真生成，仅用于验证角度响应理论，不代表实物测量结果。';
    if (dataSource === 'demo') return '本报告使用了平台内置的演示数据，仅用于展示分析、绘图与报告流程，不能作为实验实测依据。';
    return '本报告数据由实验者通过平台手工录入；原始读数未经平台修改。';
  }

  /* ===================== module reports ===================== */

  function calibrationReport(a, meta, images) {
    const s = a.sensitivity;
    const u0 = a.u0;
    const modelText = a.model.type === 'finite'
      ? `有限长修正模型：B = μ₀NI / √(D² + L²)`
      : `长螺线管近似：B = μ₀(N/L)I`;
    const rawRows = a.rows.map((r, i) => [
      i + 1, n(r.I, 3), n(r.U, 2), n(r.B_mT, 4), n(r.B_G, 2), n(r.dU, 2), n(r.pred, 2), n(r.residual, 2), n(r.relResidualPct, 2)
    ]);
    const extraReadings = a.u0Readings.map((v, i) => [i + 1, n(v, 2)]);
    const sensRows = [
      ['灵敏度 S', n(s.mV_mT, 3), 'mV/mT'],
      ['灵敏度 S', n(s.mV_G, 3), 'mV/G'],
      ['灵敏度 S', n(s.V_T, 3), 'V/T'],
      ['拟合截距 b₀', n(a.fit.intercept, 3), 'mV'],
      ['决定系数 R²', n(a.fit.R2, 5), '—'],
      ['线性度', n(a.fit.linearityPct, 2), '%'],
      ['最大非线性偏差', n(a.fit.nonlinearityPct, 2), '% FS'],
      ['平均绝对残差', n(a.fit.meanAbsResidual, 3), 'mV'],
      ['平均相对残差', n(a.fit.meanRelResidual, 2), '%'],
      ['最大相对残差', n(a.fit.maxRelResidual, 2), '%']
    ];
    const uncRows = [
      ['零点电压 U₀', n(u0.mean, 2), n(u0.uA, 3), n(u0.uB, 3), n(u0.uC, 3), n(u0.expanded, 3), 'mV'],
      ['灵敏度 S', n(s.V_T, 3), n(s.uA, 3), n(s.uB, 3), n(s.uC, 3), n(s.expanded, 3), 'V/T']
    ];
    const pass = a.fit.R2 >= 0.98;
    const conclusions = [
      `零点电压 $U_0 = ${n(u0.mean, 2)} \\pm ${n(u0.expanded, 2)}\\ \\mathrm{mV}$（$k=2$，$n=${u0.n}$）。`,
      `灵敏度 $S = ${n(s.mV_G, 3)}\\ \\mathrm{mV/G} = ${n(s.V_T, 3)}\\ \\mathrm{V/T}$，拟合决定系数 $R^2 = ${n(a.fit.R2, 4)}$，线性度 ${n(a.fit.linearityPct, 2)}%。`,
      `R² ${pass ? '达到' : '未达到'}预期指标 R² > 0.98；${pass ? '标定曲线可用于后续模块的磁场换算。' : '建议检查读数稳定性、线圈发热或重新布点后再标定。'}`,
      `本模块采用${a.model.type === 'finite' ? '有限长修正' : '长螺线管近似'}，L/D = ${n(a.model.LoverD, 2)}。`
    ];
    const md = [
      '# 基于霍尔效应的多模块应用拓展实验报告',
      '',
      '## 模块一 · 传感器零点与标定',
      '',
      metaBlock(meta, a.dataSource, 'calibration'),
      '',
      '---',
      '',
      '### 一、实验目的',
      '',
      '1. 测量 SS49E 线性霍尔传感器的零点电压，并通过多次重复读数评定零点漂移与不确定度。',
      '2. 以自制螺线管中心磁场为已知磁场源，建立传感器输出电压增量 $\\Delta U = U - U_0$ 与磁感应强度 $B$ 的定量关系。',
      '3. 由最小二乘拟合得到灵敏度 $S$、决定系数 $R^2$ 与线性度，为后续角度响应、非接触电流测量和二维磁场可视化提供标定依据。',
      '',
      '### 二、实验原理',
      '',
      '线性霍尔传感器在恒定供电下，其输出电压与穿过感测面的磁感应强度法向分量近似呈线性关系：',
      '',
      '- 霍尔电压：`V_H = K_H · I · B · cos θ`',
      '- SS49E 静态模型：`U = U₀ + S · B⊥`',
      '',
      '螺线管中心磁感应强度按长径比 $L/D$ 选择模型：',
      '',
      `- 当 $L/D < 10$ 时，${modelText}；`,
      '- 当 $L/D ≥ 10$ 时，长螺线管近似：`B = μ₀ · (N/L) · I`。',
      '',
      '其中 $\\mu_0 = 4\\pi\\times10^{-7}\\ \\mathrm{T\\cdot m/A}$，$N$ 为匝数，$L$ 与 $D$ 分别为螺线管长度与直径。平台在本数据下实际采用：**' + (a.model.type === 'finite' ? '有限长修正' : '长螺线管近似') + '**。',
      '',
      '单位换算：`1 mT = 10 G`，`1 mV/G = 10 V/T`。',
      '',
      '### 三、实验参数与条件',
      '',
      table(['参数', '数值', '单位'], [
        ['螺线管匝数 N', n(a.solenoid.N, 0), '匝'],
        ['螺线管长度 L', n(a.solenoid.Lcm, 2), 'cm'],
        ['螺线管直径 D', n(a.solenoid.Dcm, 2), 'cm'],
        ['长径比 L/D', n(a.model.LoverD, 3), '—'],
        ['磁场模型', a.model.type === 'finite' ? '有限长修正' : '长螺线管近似', '—'],
        ['零点重复测量次数', String(u0.n), '次'],
        ['万用表分辨率', n(a.resolution, 2), 'mV'],
        ['磁场模型相对不确定度', n(a.fieldRel, 2), '%'],
        ['标定电流点数', String(a.rows.length), '点']
      ]),
      '',
      '### 四、原始数据',
      '',
      '#### 4.1 零点电压重复读数',
      '',
      table(['序号', 'U₀ / mV'], extraReadings),
      '',
      '#### 4.2 电流—电压标定数据与理论磁场',
      '',
      table(['序号', 'I / A', 'U / mV', 'B / mT', 'B / G', 'ΔU / mV', '拟合值 / mV', '残差 / mV', '相对残差 / %'], rawRows, ['---', '---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      '> 表中 B 由螺线管参数与电流按上述模型计算；ΔU = U − U₀（U₀ 取重复读数平均值）。相对残差 = |拟合残差| / |ΔU| × 100%。',
      '',
      '### 五、数据处理与结果',
      '',
      '#### 5.1 零点电压统计',
      '',
      table(['n', '平均值 / mV', '标准差 s / mV', 'uA / mV', 'uB / mV', 'uC / mV', 'U(k=2) / mV'], [[
        u0.n, n(u0.mean, 2), n(u0.s, 3), n(u0.uA, 3), n(u0.uB, 3), n(u0.uC, 3), n(u0.expanded, 3)
      ]], ['---:', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      '#### 5.2 线性拟合',
      '',
      `拟合模型：$\\Delta U = S\\,B + b_0$。最小二乘结果如下：`,
      '',
      table(['项目', '数值', '单位'], sensRows, ['---', '---:', '---:']),
      '',
      `拟合方程：\`ΔU = ${n(s.mV_mT, 3)} · B + (${n(a.fit.intercept, 3)})\`，其中 ΔU 单位 mV，B 单位 mT。`,
      '',
      images.fit ? img(images.fit, '标定曲线与线性拟合') : '',
      '',
      caption('图 1　传感器输出增量 ΔU 对螺线管中心磁场 B 的散点图与最小二乘拟合线。'),
      '',
      '#### 5.3 灵敏度换算',
      '',
      table(['表示方式', '数值', '单位'], [
        ['S（斜率）', n(s.mV_mT, 3), 'mV/mT'],
        ['S', n(s.mV_G, 3), 'mV/G'],
        ['S', n(s.V_T, 3), 'V/T']
      ], ['---', '---:', '---:']),
      '',
      '### 六、误差与不确定度分析',
      '',
      '#### 6.1 评定方法',
      '',
      '- **A 类不确定度**：由零点电压的重复读数（以及拟合斜率的标准误）评定，$u_A = s/\\sqrt{n}$。',
      '- **B 类不确定度**：万用表分辨率 $a$ 按均匀分布处理，$u_B = a/\\sqrt{3}$；灵敏度还计入磁场模型相对不确定度。',
      '- **合成与扩展**：$u_C = \\sqrt{u_A^2 + u_B^2}$，扩展不确定度 $U = 2u_C$（$k=2$，近似 95%）。',
      '',
      table(['被测量', '平均值', 'uA', 'uB', 'uC', 'U(k=2)', '单位'], uncRows, ['---', '---:', '---:', '---:', '---:', '---:', '---']),
      '',
      '#### 6.2 主要误差来源',
      '',
      '- 线圈通电发热导致电阻与电流缓慢变化，读数应在通电后尽快完成（单次不超过 30 s）。',
      '- 传感器感测面与螺线管轴线未严格垂直，会引入 $\\cos\\theta$ 型系统偏差。',
      '- 地磁场、附近铁磁物体与电源纹波构成环境干扰。',
      '- 螺线管匝数、长度与直径的测量误差通过磁场模型传播到灵敏度。',
      `- 当前设置的磁场模型相对不确定度为 ${n(a.fieldRel, 2)}%，已计入灵敏度的 B 类不确定度。`,
      '',
      '### 七、结论',
      '',
      conclusions.map(c => '- ' + c).join('\n'),
      '',
      '### 八、备注与局限',
      '',
      '- ' + dataSourceNote('calibration', a.dataSource),
      '- 标定结果依赖当前供电电压与温度；更换电源或长时间通电后建议复测零点。',
      a.model.type === 'finite'
        ? '- 本数据使用有限长修正模型。后续模块若用长螺线管公式反演电流，将引入约 ' + n((1 - a.model.correction) * 100, 2) + '% 的系统偏差。'
        : '- 本数据满足 L/D ≥ 10，采用长螺线管近似，端部效应的影响小于约 0.5%。',
      '- 线性度按“1 − 最大残差 / 输出满量程”计算，原始非线性偏差见 5.2 节。',
      notesBlock(meta.notes)
    ].filter(x => x !== '').join('\n');

    return {
      markdown: md,
      title: '模块一 · 传感器零点与标定',
      summary: `S = ${n(s.mV_G, 2)} mV/G · R² = ${n(a.fit.R2, 4)} · 线性度 ${n(a.fit.linearityPct, 1)}%`
    };
  }

  function angleReport(a, meta, images) {
    const k = a.k;
    const avgRows = a.averages.map(r => [n(r.theta, 0), n(r.cos, 4), n(r.Umean, 2), n(r.s, 3), n(r.pred, 2), n(r.residual, 2), n(r.relResidualPct, 2), r.n]);
    const rawRows = a.rows.map((r, i) => [i + 1, n(r.theta, 0), n(Math.cos(r.theta * Math.PI / 180), 4), n(r.U, 2)]);
    const conclusions = [
      `拟合斜率 $m = ${n(a.fit.slope, 3)}\\ \\mathrm{mV}$（每单位 cos θ），截距 $b = ${n(a.fit.intercept, 2)}\\ \\mathrm{mV}$，$R^2 = ${n(a.fit.R2, 4)}$。`,
      `角度响应系数 $k = m/B = ${n(k.V_T, 3)}\\ \\mathrm{V/T} = ${n(k.mV_G, 3)}\\ \\mathrm{mV/G}$。`,
      `R² ${a.fit.R2 >= 0.98 ? '达到' : '未达到'}预期指标 R² > 0.98；${a.fit.R2 >= 0.98 ? '数据支持 U 随 cos θ 线性变化的理论预期。' : '建议检查角度零位、转轴偏心与读数稳定性。'}`,
      `当 θ = 90° 时预测输出 ${n(a.fit.intercept, 2)} mV，与零点参考 ${n(a.u0_ref, 2)} mV 相差 ${n(a.fit.intercept - a.u0_ref, 2)} mV，符合“只对法向分量敏感”的结论。`
    ];
    const md = [
      '# 基于霍尔效应的多模块应用拓展实验报告',
      '',
      '## 模块二 · 角度响应（仿真实验）',
      '',
      metaBlock(meta, 'simulation', 'angle'),
      '',
      simNotice(),
      '---',
      '',
      '### 一、实验目的',
      '',
      '验证线性霍尔传感器的输出电压只取决于磁场垂直于感测面的分量，即满足 $U = U_0 + kB\\cos\\theta$；通过 $U$–$\\cos\\theta$ 线性拟合检验角度响应特性。',
      '',
      '### 二、实验原理',
      '',
      '霍尔电压与磁场法向分量成正比。固定螺线管中心磁场 $B$，令传感器感测面法线与磁场方向夹角为 $\\theta$，则：',
      '',
      '- `U = U₀ + k · B · cos θ`',
      '- 线性化：`U = b + m · cos θ`，其中 `m = k · B`',
      '- 角度响应系数：`k = m / B`',
      '',
      '若传感器只对垂直分量敏感，$U$ 对 $\\cos\\theta$ 应为直线；当 $\\theta = 90°$ 时 $U \\approx U_0$。',
      '',
      '> 受仪器精度、安装误差、环境地磁场与外部电磁干扰等因素影响，角度响应的实测数据难以精准测量和保证数据稳定性。为此，本实验构建 AI 辅助虚拟仿真平台，在可控条件下模拟角度响应过程；本模块数据由计算机仿真生成。',
      '',
      '### 三、实验参数与条件',
      '',
      table(['参数', '数值', '单位'], [
        ['固定磁感应强度 B', n(a.B_mT, 3), 'mT'],
        ['B 的相对不确定度', n(a.B_rel, 2), '%'],
        ['零点来源', a.u0_source === 'calibration' ? '模块一标定结果' : '手工输入', '—'],
        ['零点参考 U₀', n(a.u0_ref, 2), 'mV'],
        ['角度分辨率', n(a.angleRes, 3), '°'],
        ['电压分辨率', n(a.resolution, 2), 'mV'],
        ['角度点数', String(a.averages.length), '个'],
        ['原始读数行数', String(a.rows.length), '行']
      ]),
      '',
      `> 零点参考来自${a.u0_source === 'calibration' ? '模块一“传感器零点与标定”的分析结果' : '本模块手工输入'}；U₀ = ${n(a.u0_ref, 2)} mV${Number.isFinite(a.u0_uC) ? `，uC(U₀) ≈ ${n(a.u0_uC, 3)} mV` : ''}。角度拟合仍自由估计截距 b，便于检验两者是否一致。`,
      '',
      '### 四、原始数据',
      '',
      '#### 4.1 原始读数',
      '',
      table(['序号', 'θ / °', 'cos θ', 'U / mV'], rawRows, ['---', '---:', '---:', '---:']),
      '',
      '#### 4.2 按角度平均',
      '',
      table(['θ / °', 'cos θ', 'U 平均 / mV', '标准差 / mV', '拟合 / mV', '残差 / mV', '相对残差 / %', '重复次数'], avgRows, ['---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      '### 五、数据处理与结果',
      '',
      `对 ${a.averages.length} 个角度平均值作最小二乘拟合，结果如下：`,
      '',
      table(['项目', '数值', '单位'], [
        ['斜率 m', n(a.fit.slope, 4), 'mV / (cos θ)'],
        ['截距 b', n(a.fit.intercept, 3), 'mV'],
        ['决定系数 R²', n(a.fit.R2, 5), '—'],
        ['斜率标准误', n(a.fit.seSlope, 4), 'mV / (cos θ)'],
        ['残差标准差', n(a.fit.syx, 4), 'mV'],
        ['平均绝对残差', n(a.fit.meanAbsResidual, 3), 'mV'],
        ['平均相对残差', n(a.fit.meanRelResidual, 3), '%'],
        ['最大相对残差', n(a.fit.maxRelResidual, 3), '%'],
        ['角度响应系数 k', n(k.V_T, 4), 'V/T'],
        ['角度响应系数 k', n(k.mV_G, 4), 'mV/G']
      ], ['---', '---:', '---:']),
      '',
      `拟合方程：\`U = ${n(a.fit.intercept, 3)} + ${n(a.fit.slope, 4)} · cos θ\`。`,
      '',
      images.fit ? img(images.fit, '角度响应拟合曲线') : '',
      '',
      caption('图 1　传感器输出电压 U 对 cos θ 的散点图与线性拟合。'),
      '',
      '### 六、误差与不确定度分析',
      '',
      '- **A 类**：拟合斜率标准误 $u_A = ${n(k.uA, 4)}\\ \\mathrm{V/T}$。',
      '- **B 类**：由角度分辨率、电压分辨率（蒙特卡洛传播）与 B 的相对不确定度合成，$u_B = ${n(k.uB, 4)}\\ \\mathrm{V/T}$。',
      `- **合成**：$u_C = ${n(k.uC, 4)}\\ \\mathrm{V/T}$；扩展不确定度 $U = 2u_C = ${n(k.expanded, 4)}\\ \\mathrm{V/T}$（$k=2$）。`,
      '',
      '主要系统误差包括：转盘轴线与感测面不严格垂直、传感器中心偏离螺线管轴线、角度零位未校准，以及环境磁场随方向变化。仿真数据不含真实装调误差，因此不确定度主要用于评估读数分辨率与角度量化误差的影响。',
      '',
      '### 七、结论',
      '',
      conclusions.map(c => '- ' + c).join('\n'),
      '',
      '> **注：本模块数据由计算机仿真生成，用于验证传感器只对垂直分量敏感的理论特性。**',
      '',
      '### 八、备注与局限',
      '',
      '- ' + dataSourceNote('angle', 'simulation'),
      '- 仿真平台采用理想 $\\cos\\theta$ 模型叠加读数噪声，不对装调偏心、磁场非均匀性等实物误差建模。',
      '- 若需将本模块用于真实实验，应使用量角器/打印刻度盘，保持传感器中心位于螺线管轴线上，并对每个角度重复测量 3 次取平均。',
      notesBlock(meta.notes)
    ].filter(x => x !== '').join('\n');
    return {
      markdown: md,
      title: '模块二 · 角度响应（仿真实验）',
      summary: `k = ${n(k.V_T, 3)} V/T · R² = ${n(a.fit.R2, 4)} · 仿真数据`
    };
  }

  function currentReport(a, meta, images) {
    const s = a.summary;
    const rows = a.rows.map((r, i) => [
      i + 1, n(r.Istd, 3), n(r.U, 2), n(r.B_mT, 4), n(r.Icalc, 3), n(r.absErr, 3), n(r.relErr, 2), n(r.uC, 4), n(r.expanded, 4)
    ]);
    const pass = s.meanRel < 10;
    const conclusions = [
      `在 ${s.n} 个电流点上，反推电流与标准电流的平均相对误差为 ${n(s.meanRel, 2)}%，最大相对误差 ${n(s.maxRel, 2)}%，${pass ? '满足' : '未满足'}“相对误差小于 10%”的预期指标。`,
      `$I_{\\text{反推}}$ 对 $I_{\\text{标准}}$ 的拟合斜率为 ${n(s.fitSlope, 4)}（理想值 1），截距 ${n(s.fitIntercept, 4)} A，$R^2 = ${n(s.R2, 4)}$。`,
      `单点合成标准不确定度平均约 ${n(s.meanU, 4)} A，扩展不确定度约 ${n(s.meanExpanded, 4)} A（$k=2$）。`,
      a.finiteBias
        ? `由于标定采用有限长修正，而反演按长螺线管公式计算，预期存在约 ${n(a.finiteBias.pct, 2)}% 的系统偏低；这与拟合斜率略小于 1 的方向一致。`
        : '标定与反演采用同一长螺线管模型，系统偏差主要来自线圈几何参数与读数分辨率。'
    ];
    const md = [
      '# 基于霍尔效应的多模块应用拓展实验报告',
      '',
      '## 模块三 · 非接触电流测量',
      '',
      metaBlock(meta, a.dataSource, 'current'),
      '',
      '---',
      '',
      '### 一、实验目的',
      '',
      '利用已标定的 SS49E 测量螺线管中心磁场，再由磁场反推线圈电流，实现不直接串入电路的非接触电流测量，并与万用表标准电流比较，评价测量准确度。',
      '',
      '### 二、实验原理',
      '',
      '由标定曲线把电压换算为磁感应强度：`B = (U − U₀) / S`。对于长螺线管中心：',
      '',
      '- `B = μ₀ · (N/L) · I`',
      '- 反推电流：`I反推 = (B · L) / (μ₀ · N)`',
      '- 相对误差：`δ = |I反推 − I标准| / I标准 × 100%`',
      '',
      '理想情况下 $I_{\\text{反推}}$ 对 $I_{\\text{标准}}$ 应为斜率 1、截距 0 的直线。',
      '',
      '### 三、实验参数与条件',
      '',
      table(['参数', '数值', '单位'], [
        ['标定来源', a.source === 'calibration' ? '模块一标定结果' : '手工输入', '—'],
        ['灵敏度 S', n(a.calib.S_mV_mT, 3), 'mV/mT'],
        ['零点 U₀', n(a.calib.U0_mV, 2), 'mV'],
        ['螺线管匝数 N', n(a.calib.N, 0), '匝'],
        ['螺线管长度 L', n(a.calib.L_cm, 2), 'cm'],
        ['螺线管直径 D', n(a.calib.D_cm, 2), 'cm'],
        ['万用表分辨率', n(a.resolution, 2), 'mV'],
        ['电流点数', String(a.rows.length), '点']
      ]),
      '',
      '### 四、原始数据与逐点反演',
      '',
      table(['序号', 'I标准 / A', 'U / mV', 'B / mT', 'I反推 / A', '绝对误差 / A', '相对误差 / %', 'uC / A', 'U(k=2) / A'], rows, ['---', '---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      '### 五、数据处理与结果',
      '',
      table(['指标', '数值', '单位'], [
        ['平均绝对误差', n(s.meanAbsErr, 4), 'A'],
        ['平均相对误差', n(s.meanRel, 2), '%'],
        ['最大相对误差', n(s.maxRel, 2), '%'],
        ['均方根误差 RMSE', n(s.rmse, 4), 'A'],
        ['拟合斜率', n(s.fitSlope, 4), '—'],
        ['拟合截距', n(s.fitIntercept, 4), 'A'],
        ['决定系数 R²', n(s.R2, 5), '—']
      ], ['---', '---:', '---:']),
      '',
      images.fit ? img(images.fit, '反推电流与标准电流对比') : '',
      '',
      caption('图 1　反推电流 I反推 对标准电流 I标准 的散点图、线性拟合与理想斜率 1 参考线。'),
      '',
      images.bars ? img(images.bars, '各电流点相对误差') : '',
      '',
      caption('图 2　各测量点的相对误差与 10% 目标线。'),
      '',
      '### 六、误差与不确定度分析',
      '',
      '单点不确定度按下式传播：',
      '',
      '`uC(I)/I = √[ (uS/S)² + (uΔU/ΔU)² + (uL/L)² ]`，其中 `uΔU² = uU² + uU0²`。',
      '',
      '- **A 类**：来自模块一零点重复读数（$u_A(U_0)$）与标定拟合斜率标准误（$u_A(S)$）。',
      '- **B 类**：万用表分辨率（$a/\\sqrt{3}$）、螺线管长度测量分辨率，以及手工标定时的 S 相对不确定度。',
      `- 本组数据的单点合成标准不确定度平均为 ${n(s.meanU, 4)} A，扩展不确定度平均为 ${n(s.meanExpanded, 4)} A（$k=2$）。`,
      '- 逐点结果已列于第四部分；不确定度随电流减小而增大，因为 ΔU 较小时其相对误差更大。',
      '',
      '#### 系统偏差说明',
      '',
      a.finiteBias
        ? `模块一使用有限长修正计算 B，而本模块按长螺线管公式反演 I，两者相差因子 L/√(D²+L²)。对本组参数，预期反推电流偏低约 ${n(a.finiteBias.pct, 2)}%。报告保留这一系统偏差，以呈现真实实验链路中的模型不一致问题。`
        : '本组标定满足长径比条件，标定与反演模型一致，未引入额外的有限长系统偏差。',
      '',
      '### 七、结论',
      '',
      conclusions.map(c => '- ' + c).join('\n'),
      '',
      '### 八、备注与局限',
      '',
      '- ' + dataSourceNote('current', a.dataSource),
      '- 非接触测量依赖事先标定的 S 与 U₀；任何零点漂移都会直接进入电流误差。',
      '- 螺线管连续通电不宜超过 30 s，线圈发热会改变电阻与电流，并引起传感器温漂。',
      notesBlock(meta.notes)
    ].filter(x => x !== '').join('\n');
    return {
      markdown: md,
      title: '模块三 · 非接触电流测量',
      summary: `平均相对误差 ${n(s.meanRel, 2)}% · 斜率 ${n(s.fitSlope, 3)} · ${pass ? '达标' : '未达标'}`
    };
  }

  function polarityReport(a, meta, images) {
    const rows = a.rows.map((r, i) => [
      i + 1, n(r.UN, 2), n(r.US, 2), r.dist === '' || r.dist == null ? '—' : n(r.dist, 1),
      n(r.dUN, 2), n(r.dUS, 2), r.verdictN, r.verdictS
    ]);
    const u0Rows = a.u0Readings.map((v, i) => [i + 1, n(v, 2)]);
    const conclusions = [
      `零点电压 $U_0 = ${n(a.u0.mean, 2)}\\ \\mathrm{mV}$；N 极靠近时 $\\Delta U_N = ${n(a.dUN.mean, 2)}\\ \\mathrm{mV}$，S 极靠近时 $\\Delta U_S = ${n(a.dUS.mean, 2)}\\ \\mathrm{mV}$。`,
      `按电压增量极性判定：**${a.verdictN.text}**；**${a.verdictS.text}**。`,
      `N 极判定与 S 极判定的符号一致率分别为 ${n(a.consistencyN, 1)}% 与 ${n(a.consistencyS, 1)}%，${Math.min(a.consistencyN, a.consistencyS) >= 80 ? '重复性良好，判定规律稳定。' : '一致性偏低，建议检查磁铁距离、传感器姿态与零点漂移。'}`,
      `电压变化的显著性：N 极 $|\\Delta U_N|$ 为扩展不确定度的 ${n(Math.abs(a.dUN.mean) / (a.dUN.expanded || 1), 1)} 倍；S 极 $|\\Delta U_S|$ 为 ${n(Math.abs(a.dUS.mean) / (a.dUS.expanded || 1), 1)} 倍。`
    ];
    const md = [
      '# 基于霍尔效应的多模块应用拓展实验报告',
      '',
      '## 模块四 · 磁极识别',
      '',
      metaBlock(meta, a.dataSource, 'polarity'),
      '',
      '---',
      '',
      '### 一、实验目的',
      '',
      '利用 SS49E 输出电压相对零点电压的变化极性，实现非接触式永磁体 N 极与 S 极判定，并通过多次重复测量检验判据的稳定性。',
      '',
      '### 二、实验原理',
      '',
      '传感器感测面朝向磁极时，穿过感测面的磁场法向分量方向随磁极极性反转，因此输出电压相对零点的增量符号反转：',
      '',
      '- `ΔU_N = U_N − U₀`',
      '- `ΔU_S = U_S − U₀`',
      '- 本实验采用判据：`ΔU > 0 → 电压升高 → N 极`；`ΔU < 0 → 电压降低 → S 极`。',
      '',
      '判据成立的前提是传感器感测面朝向、磁铁靠近方向与距离保持一致，且零点在无磁环境中测得。',
      '',
      '### 三、实验参数与条件',
      '',
      table(['参数', '数值', '单位'], [
        ['零点来源', a.u0_source === 'calibration' ? '模块一标定结果' : '手工输入', '—'],
        ['零点重复次数', String(a.u0.n), '次'],
        ['N/S 重复组数', String(a.rows.length), '组'],
        ['万用表分辨率', n(a.resolution, 2), 'mV'],
        ['典型靠近距离', a.meanDistance == null ? '—' : n(a.meanDistance, 1), 'cm']
      ]),
      '',
      `> 零点参考来自${a.u0_source === 'calibration' ? '模块一“传感器零点与标定”的分析结果' : '本模块手工录入'}；U₀ = ${n(a.u0.mean, 2)} mV，uC(U₀) ≈ ${n(a.u0.uC, 3)} mV，n = ${a.u0.n}。`,
      '',
      '### 四、原始数据',
      '',
      '#### 4.1 零点电压',
      '',
      table(['序号', 'U₀ / mV'], u0Rows),
      '',
      '#### 4.2 N / S 极响应与逐组判定',
      '',
      table(['序号', 'U_N / mV', 'U_S / mV', '距离 / cm', 'ΔU_N / mV', 'ΔU_S / mV', 'N 极判定', 'S 极判定'], rows, ['---', '---:', '---:', '---:', '---:', '---:', '---', '---']),
      '',
      '### 五、数据处理与结果',
      '',
      table(['量', '平均值 / mV', 's / mV', 'uA / mV', 'uB / mV', 'uC / mV', 'U(k=2) / mV'], [
        ['U₀', n(a.u0.mean, 2), n(a.u0.s, 3), n(a.u0.uA, 3), n(a.u0.uB, 3), n(a.u0.uC, 3), n(a.u0.expanded, 3)],
        ['U_N', n(a.UN.mean, 2), n(a.UN.s, 3), n(a.UN.uA, 3), n(a.UN.uB, 3), n(a.UN.uC, 3), n(a.UN.expanded, 3)],
        ['U_S', n(a.US.mean, 2), n(a.US.s, 3), n(a.US.uA, 3), n(a.US.uB, 3), n(a.US.uC, 3), n(a.US.expanded, 3)],
        ['ΔU_N', n(a.dUN.mean, 2), '—', n(a.dUN.uA, 3), n(a.dUN.uB, 3), n(a.dUN.uC, 3), n(a.dUN.expanded, 3)],
        ['ΔU_S', n(a.dUS.mean, 2), '—', n(a.dUS.uA, 3), n(a.dUS.uB, 3), n(a.dUS.uC, 3), n(a.dUS.expanded, 3)]
      ], ['---', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      images.bars ? img(images.bars, 'N/S 极电压增量对比') : '',
      '',
      caption('图 1　N 极与 S 极靠近时的电压增量 ΔU 及扩展不确定度误差棒。'),
      '',
      '### 六、误差与不确定度分析',
      '',
      '- **A 类**：由 U₀、U_N、U_S 的重复读数标准偏差评定；ΔU 的 A 类不确定度由两端按方和根合成。',
      '- **B 类**：万用表分辨率按均匀分布 $u_B = a/\\sqrt{3}$。',
      '- **判定显著性**：当 $|\\Delta U| > 2u_C$ 时认为电压变化显著；否则判为“变化不显著”，应增加重复次数或缩短距离。',
      '- 主要系统误差：磁铁未垂直接近、每次距离不一致、零点在磁铁移开后未完全恢复，以及地磁场与附近铁磁物干扰。',
      '',
      '### 七、结论',
      '',
      conclusions.map(c => '- ' + c).join('\n'),
      '',
      '### 八、备注与局限',
      '',
      '- ' + dataSourceNote('polarity', a.dataSource),
      '- 本模块只给出磁极的**相对**判定；若磁铁本身未标注 N/S，仍需以已知磁极的磁铁或霍尔探头方向作为参照。',
      notesBlock(meta.notes)
    ].filter(x => x !== '').join('\n');
    return {
      markdown: md,
      title: '模块四 · 磁极识别',
      summary: `ΔU_N = ${n(a.dUN.mean, 1)} mV · ΔU_S = ${n(a.dUS.mean, 1)} mV · ${a.verdictN.short}/${a.verdictS.short}`
    };
  }

  function fieldmapReport(a, meta, images) {
    const rows = a.rows.map((r, i) => [i + 1, n(r.x, 2), n(r.y, 2), n(r.U, 2), n(r.B, 3), n(r.uB, 3), n(r.relU, 1)]);
    const st = a.stats;
    const conclusions = [
      `扫描区域为 x ∈ [${n(a.domain.xmin, 1)}, ${n(a.domain.xmax, 1)}] cm、y ∈ [${n(a.domain.ymin, 1)}, ${n(a.domain.ymax, 1)}] cm，共 ${st.n} 个有效测点。`,
      `B 的范围为 ${n(st.Bmin, 2)} ~ ${n(st.Bmax, 2)} mT，平均绝对值 ${n(st.Babsmean, 2)} mT；最大局部梯度约 ${n(st.maxGrad, 2)} mT/cm。`,
      `热图与等值线显示磁场的空间分布与极性过渡；梯度图给出局部变化最快的方向，B–r 曲线用于定量读取选定轴线上的衰减规律。`,
      '本模块定位为“磁场可视化展示”，插值场仅用于图形呈现，不替代逐点测量值。'
    ];
    const md = [
      '# 基于霍尔效应的多模块应用拓展实验报告',
      '',
      '## 模块五 · 永磁体二维磁场可视化',
      '',
      metaBlock(meta, a.dataSource, 'fieldmap'),
      '',
      '---',
      '',
      '### 一、实验目的',
      '',
      '在二维坐标纸上逐点扫描永磁体上方的磁场，利用已标定的 SS49E 把电压换算为磁感应强度，绘制热图、等值线图、梯度图与选定轴线的 B–r 曲线，直观展示磁场空间分布。',
      '',
      '### 二、实验原理',
      '',
      '- 电压—磁场换算：`B(x, y) = (U(x, y) − U₀) / S`。',
      '- 平台对离散测点采用反距离加权（IDW，最近 16 点）重建规则网格，仅用于可视化；在测点上保留原始读数。',
      '- 梯度由测点的局部加权平面拟合估计：`∇B = (∂B/∂x, ∂B/∂y)`，单位 mT/cm。',
      '- 等值线采用 Marching Squares 算法在插值网格上提取，零等值线加粗显示极性过渡。',
      '',
      '### 三、实验参数与条件',
      '',
      table(['参数', '数值', '单位'], [
        ['标定来源', a.source === 'calibration' ? '模块一标定结果' : '手工输入', '—'],
        ['灵敏度 S', n(a.calib.S_mV_mT, 3), 'mV/mT'],
        ['零点 U₀', n(a.calib.U0_mV, 2), 'mV'],
        ['测点数', String(st.n), '点'],
        ['x 范围', `${n(a.domain.xmin, 1)} ~ ${n(a.domain.xmax, 1)}`, 'cm'],
        ['y 范围', `${n(a.domain.ymin, 1)} ~ ${n(a.domain.ymax, 1)}`, 'cm'],
        ['网格规模', `${a.settings.gridW} × ${a.settings.gridH}`, '节点'],
        ['色阶', a.settings.colorMode === 'diverging' ? '极性（红正 / 蓝负）' : '幅值（单色顺序）', '—'],
        ['轴线', a.axis.which === 'x' ? `y = ${n(a.axis.offset, 1)} cm` : `x = ${n(a.axis.offset, 1)} cm`, '—']
      ]),
      '',
      '### 四、原始数据与换算结果',
      '',
      table(['序号', 'x / cm', 'y / cm', 'U / mV', 'B / mT', 'uC(B) / mT', '相对不确定度 / %'], rows, ['---', '---:', '---:', '---:', '---:', '---:', '---:']),
      '',
      '### 五、数据处理与可视化',
      '',
      table(['统计量', '数值', '单位'], [
        ['B 最小值', n(st.Bmin, 3), 'mT'],
        ['B 最大值', n(st.Bmax, 3), 'mT'],
        ['B 平均值', n(st.Bmean, 3), 'mT'],
        ['B 平均绝对值', n(st.Babsmean, 3), 'mT'],
        ['最大局部梯度', n(st.maxGrad, 2), 'mT/cm'],
        ['单点 uC(B) 中位数', n(a.medianU, 3), 'mT'],
        ['单点相对不确定度中位数', n(a.medianRelU, 2), '%']
      ], ['---', '---:', '---:']),
      '',
      images.heatmap ? img(images.heatmap, '二维磁场热图') : '',
      '',
      caption(`图 1　永磁体二维磁场热图。${a.settings.colorMode === 'sequential' ? '颜色编码 |B| 的幅值，符号请结合等值线与读数' : '颜色编码 B 的正负与大小'}，点击/方向键可读取任意位置插值值。`),
      '',
      images.contour ? img(images.contour, '二维磁场等值线图') : '',
      '',
      caption('图 2　二维磁场等值线图；零等值线加粗显示极性过渡。'),
      '',
      images.gradient ? img(images.gradient, '磁场梯度图') : '',
      '',
      caption('图 3　磁场梯度图。箭头方向为 B 增长最快的方向，箭头长度与背景色表示梯度模。'),
      '',
      images.curve ? img(images.curve, '选定轴线 B–r 曲线') : '',
      '',
      caption(`图 4　沿 ${a.axis.which === 'x' ? `y = ${n(a.axis.offset, 1)} cm` : `x = ${n(a.axis.offset, 1)} cm`} 的 B–r 曲线（蓝线为插值，橙点为邻近实测点）。`),
      '',
      '### 六、误差与不确定度分析',
      '',
      '单点 B 的不确定度由电压与灵敏度传播：',
      '',
      '`uC(B)/|B| ≈ √[ (uU/ΔU)² + (uS/S)² + (uU0/ΔU)² ]`。',
      '',
      `- **A 类**：本扫描每个测点只读一次，单点 A 类分量为 0；若对同一网格重复扫描，可按测点计算标准差并纳入 A 类。`,
      '- **B 类**：来自本次读数分辨率 $a/\\sqrt{3}$，以及模块一标定给出的 S、U₀ 合成不确定度。两类按方和根合成为 $u_C(B)$。',
      `- 以本组参数估算，单点 B 的相对扩展不确定度中位数约为 ${n(a.medianRelU, 2)}%（$k=2$，仅计读数分辨率与标定不确定度，不含定位误差）。`,
      '',
      '主要误差来源：',
      '',
      '- 传感器感测面与坐标纸不平行、扫描高度不一致，导致 B 随 z 变化被误读为平面分布。',
      '- 坐标定位误差（约半个网格）在梯度图与加密区域被放大。',
      '- 磁铁附近磁场梯度大，传感器有效感测面积有限，点测量值存在空间平均效应。',
      '- 插值会在测点之间产生平滑，等值线与热图不应被当作未测区域的精确值。',
      '',
      '### 七、结论',
      '',
      conclusions.map(c => '- ' + c).join('\n'),
      '',
      '### 八、备注与局限',
      '',
      '- ' + dataSourceNote('fieldmap', a.dataSource),
      '- 扫描方案参考开题：2 cm 网格覆盖 20 cm × 15 cm 区域，并在磁铁附近用 1 cm 网格加密，总点数控制在 120–150 点。',
      '- 每点读数应等待稳定约 3 s；连续测量时注意线圈/磁铁温漂与传感器零点漂移。',
      '- 可视化结果用于展示磁场分布，不替代原始逐点数据。',
      notesBlock(meta.notes)
    ].filter(x => x !== '').join('\n');
    return {
      markdown: md,
      title: '模块五 · 永磁体二维磁场可视化',
      summary: `${st.n} 点 · B ${n(st.Bmin, 1)} ~ ${n(st.Bmax, 1)} mT · 最大梯度 ${n(st.maxGrad, 1)} mT/cm`
    };
  }

  function build(moduleKey, analysis, meta, images) {
    if (!analysis) throw new Error('请先生成分析结果');
    images = images || {};
    const builders = {
      calibration: calibrationReport,
      angle: angleReport,
      current: currentReport,
      polarity: polarityReport,
      fieldmap: fieldmapReport
    };
    if (!builders[moduleKey]) throw new Error('未知模块报告类型');
    return builders[moduleKey](analysis, meta, images);
  }

  /* ===================== CSV ===================== */

  function csv(moduleKey, a) {
    if (!a) throw new Error('没有分析结果');
    if (moduleKey === 'calibration') {
      return {
        name: 'data.csv',
        content: U.toCSV(
          ['I_A', 'U_mV', 'B_mT', 'B_G', 'dU_mV', 'fit_mV', 'residual_mV', 'rel_residual_pct'],
          a.rows.map(r => [r.I, r.U, r.B_mT, r.B_G, r.dU, r.pred, r.residual, r.relResidualPct])
        )
      };
    }
    if (moduleKey === 'angle') {
      return {
        name: 'data.csv',
        content: U.toCSV(
          ['theta_deg', 'cos_theta', 'U_mV'],
          a.rows.map(r => [r.theta, Math.cos(r.theta * Math.PI / 180), r.U])
        )
      };
    }
    if (moduleKey === 'current') {
      return {
        name: 'data.csv',
        content: U.toCSV(
          ['I_std_A', 'U_mV', 'B_mT', 'I_calc_A', 'abs_err_A', 'rel_err_pct', 'uC_A', 'U95_A'],
          a.rows.map(r => [r.Istd, r.U, r.B_mT, r.Icalc, r.absErr, r.relErr, r.uC, r.expanded])
        )
      };
    }
    if (moduleKey === 'polarity') {
      return {
        name: 'data.csv',
        content: U.toCSV(
          ['U0_mV', 'UN_mV', 'US_mV', 'dist_cm', 'dUN_mV', 'dUS_mV', 'verdict_N', 'verdict_S'],
          a.rows.map((r, i) => [i === 0 ? a.u0Readings[0] : '', r.UN, r.US, r.dist, r.dUN, r.dUS, r.verdictN, r.verdictS])
        )
      };
    }
    return {
      name: 'data.csv',
      content: U.toCSV(
        ['x_cm', 'y_cm', 'U_mV', 'B_mT', 'uC_B_mT', 'rel_uncertainty_pct'],
        a.rows.map(r => [r.x, r.y, r.U, r.B, r.uB, r.relU])
      )
    };
  }

  /* ===================== Markdown renderer ===================== */

  function latexToHtml(raw) {
    let s = String(raw);
    const greek = {
      '\\Delta': 'Δ', '\\delta': 'δ', '\\theta': 'θ', '\\mu': 'μ', '\\pi': 'π',
      '\\sigma': 'σ', '\\rho': 'ρ', '\\omega': 'ω', '\\Omega': 'Ω',
      '\\pm': '±', '\\times': '×', '\\cdot': '·', '\\approx': '≈',
      '\\le': '≤', '\\ge': '≥', '\\infty': '∞', '\\partial': '∂',
      '\\nabla': '∇', '\\to': '→', '\\perp': '⊥', '\\circ': '°'
    };
    // commands with braced arguments first (allow nesting one level)
    for (let i = 0; i < 3; i++) {
      s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
      s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
      s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');
    }
    s = s.replace(/\\cos\s*/g, 'cos ');
    s = s.replace(/\\sin\s*/g, 'sin ');
    s = s.replace(/\\tan\s*/g, 'tan ');
    s = s.replace(/\\log\s*/g, 'log ');
    s = s.replace(/\\left\s*|\\right\s*/g, '');
    s = s.replace(/\\[,;:! ]/g, ' ');
    s = s.replace(/\\quad|\\qquad/g, '　');
    s = s.replace(/\\%|\\_|\\&|\\#/g, m => m.slice(1));
    Object.keys(greek).forEach(k => { s = s.split(k).join(greek[k]); });
    // subscripts and superscripts (simple and braced)
    s = s.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
    s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>');
    s = s.replace(/_([0-9A-Za-zµμΔθ]+)/g, '<sub>$1</sub>');
    s = s.replace(/\^([0-9A-Za-z+\-−]+)/g, '<sup>$1</sup>');
    s = s.replace(/~/g, ' ');
    s = s.replace(/\\([A-Za-z]+)/g, '$1');
    return s;
  }

  function renderInline(text) {
    const tokens = [];
    let s = String(text == null ? '' : text);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
      tokens.push({ type: 'img', alt, url });
      return `\u0000${tokens.length - 1}\u0000`;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      tokens.push({ type: 'link', label, url });
      return `\u0000${tokens.length - 1}\u0000`;
    });
    s = esc(s);
    s = s.replace(/\$([^$\n]+)\$/g, (m, math) => `<span class="math">${latexToHtml(math)}</span>`);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/\u0000(\d+)\u0000/g, (m, idx) => {
      const t = tokens[Number(idx)];
      if (!t) return '';
      if (t.type === 'img') {
        const ok = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(t.url) ||
          /^https?:\/\//i.test(t.url) || /^[\w./-]+$/i.test(t.url);
        if (!ok) return esc(t.alt);
        return `<img src="${esc(t.url)}" alt="${esc(t.alt)}" loading="lazy">`;
      }
      if (/^https?:\/\//i.test(t.url)) {
        return `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.label)}</a>`;
      }
      return esc(t.label);
    });
    return s;
  }

  function splitPipeRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells = [];
    let buf = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && s[i + 1] === '|') { buf += '|'; i++; continue; }
      if (c === '|') { cells.push(buf.trim()); buf = ''; continue; }
      buf += c;
    }
    cells.push(buf.trim());
    return cells;
  }

  function renderMarkdown(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      if (/^```/.test(line)) {
        const code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
        continue;
      }
      let m = line.match(/^(#{1,6})\s+(.*)$/);
      if (m) {
        const lv = Math.min(6, m[1].length);
        out.push(`<h${lv}>${renderInline(m[2])}</h${lv}>`);
        i++;
        continue;
      }
      if (/^\s*---+\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(line)) {
        const q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          q.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + q.map(x => renderInline(x)).join('<br>') + '</blockquote>');
        continue;
      }
      // table
      if (line.includes('|') && i + 1 < lines.length &&
        /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
        const headers = splitPipeRow(line);
        const sep = splitPipeRow(lines[i + 1]);
        const aligns = sep.map(x => {
          const l = x.startsWith(':'), r = x.endsWith(':');
          return l && r ? 'center' : r ? 'right' : l ? 'left' : 'left';
        });
        i += 2;
        const body = [];
        while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) {
          if (/^#{1,6}\s/.test(lines[i])) break;
          body.push(splitPipeRow(lines[i]));
          i++;
        }
        out.push('<div class="md-table-wrap"><table><thead><tr>' +
          headers.map((h, k) => `<th class="md-${aligns[k] || 'left'}">${renderInline(h)}</th>`).join('') +
          '</tr></thead><tbody>' +
          body.map(r => '<tr>' + headers.map((h, k) => `<td class="md-${aligns[k] || 'left'}">${renderInline(r[k] || '')}</td>`).join('') + '</tr>').join('') +
          '</tbody></table></div>');
        continue;
      }
      if (/^\s*([-*+])\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
        const ordered = /^\s*\d+\.\s+/.test(line);
        const items = [];
        const re = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
        while (i < lines.length && re.test(lines[i])) {
          items.push(lines[i].replace(re, '$1'));
          i++;
        }
        out.push(`<${ordered ? 'ol' : 'ul'}>` + items.map(t => `<li>${renderInline(t)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>`);
        continue;
      }
      const para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) &&
        !/^(#{1,6})\s+/.test(lines[i]) &&
        !/^\s*---+\s*$/.test(lines[i]) &&
        !/^>\s?/.test(lines[i]) &&
        !/^```/.test(lines[i]) &&
        !/^\s*([-*+])\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1]))) {
        para.push(lines[i]);
        i++;
      }
      if (para.length) out.push('<p>' + para.map(x => renderInline(x)).join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  /* ===================== zip ===================== */

  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function u16(a, o, v) { a[o] = v & 255; a[o + 1] = (v >>> 8) & 255; }
  function u32(a, o, v) { a[o] = v & 255; a[o + 1] = (v >>> 8) & 255; a[o + 2] = (v >>> 16) & 255; a[o + 3] = (v >>> 24) & 255; }
  function zipStore(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() / 2) & 31);
    const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      u32(local, 0, 0x04034b50);
      u16(local, 4, 20);
      u16(local, 6, 0x0800);
      u16(local, 8, 0);
      u16(local, 10, dosTime);
      u16(local, 12, dosDate);
      u32(local, 14, crc);
      u32(local, 18, data.length);
      u32(local, 22, data.length);
      u16(local, 26, name.length);
      u16(local, 28, 0);
      local.set(name, 30);
      chunks.push(local, data);
      const cen = new Uint8Array(46 + name.length);
      u32(cen, 0, 0x02014b50);
      u16(cen, 4, 20);
      u16(cen, 6, 20);
      u16(cen, 8, 0x0800);
      u16(cen, 10, 0);
      u16(cen, 12, dosTime);
      u16(cen, 14, dosDate);
      u32(cen, 16, crc);
      u32(cen, 20, data.length);
      u32(cen, 24, data.length);
      u16(cen, 28, name.length);
      u16(cen, 30, 0);
      u16(cen, 32, 0);
      u16(cen, 34, 0);
      u16(cen, 36, 0);
      u32(cen, 38, 0);
      u32(cen, 42, offset);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    }
    const centralSize = central.reduce((s, c) => s + c.length, 0);
    const end = new Uint8Array(22);
    u32(end, 0, 0x06054b50);
    u16(end, 4, 0);
    u16(end, 6, 0);
    u16(end, 8, files.length);
    u16(end, 10, files.length);
    u32(end, 12, centralSize);
    u32(end, 16, offset);
    u16(end, 20, 0);
    return new Blob([...chunks, ...central, end], { type: 'application/zip' });
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bundle(report, moduleKey, csvFile, meta) {
    let md = report.markdown;
    const files = [];
    const seen = new Map();
    md = md.replace(/!\[([^\]]*)\]\((data:image\/(png|svg\+xml);base64,([^)]+))\)/g, (m, alt, uri, mime, b64) => {
      const key = mime + b64.length + b64.slice(0, 48);
      let name = seen.get(key);
      if (!name) {
        const ext = mime === 'svg+xml' ? 'svg' : 'png';
        name = `chart-${seen.size + 1}.${ext}`;
        files.push({ name: 'charts/' + name, data: b64ToBytes(b64) });
        seen.set(key, name);
      }
      return `![${alt}](charts/${name})`;
    });
    const root = `HALL-LAB-${moduleKey}-${(meta.date || U.todayISO()).replace(/-/g, '')}`;
    const entries = [
      { name: `${root}/report.md`, data: md },
      { name: `${root}/README.txt`, data: 'HALL LAB — 霍尔效应多模块应用拓展实验平台\n\n本报告包包含：\n- report.md：完整实验报告\n- charts/：报告内嵌图表（PNG/SVG）\n- data.csv：原始数据与计算结果\n\n报告由平台根据已录入数据自动生成；请人工复核公式与结果。\n' }
    ];
    if (csvFile) entries.push({ name: `${root}/${csvFile.name}`, data: csvFile.content });
    files.forEach(f => entries.push({ name: `${root}/${f.name}`, data: f.data }));
    return { blob: zipStore(entries), root };
  }

  function downloadMarkdown(report, base) {
    if (!report) throw new Error('尚未生成报告');
    U.downloadText((base || 'HALL-LAB-report') + '.md', report.markdown);
  }

  function downloadBundle(report, moduleKey, csvFile, meta, base) {
    if (!report) throw new Error('尚未生成报告');
    const b = bundle(report, moduleKey, csvFile, meta || {});
    U.download((base || b.root) + '.zip', b.blob);
  }

  function preview(report, opts) {
    opts = opts || {};
    const meta = opts.meta || {};
    const body = document.createElement('div');
    body.className = 'report-preview';
    const info = document.createElement('div');
    info.className = 'report-preview-meta';
    info.innerHTML = `<span class="chip chip-blue">Markdown 报告</span>
      <span>${U.escapeHTML(report.title || '')}</span>
      <span class="dot-sep">·</span>
      <span>${U.escapeHTML(U.dateTime(report.generatedAt || new Date().toISOString()))}</span>
      <span class="dot-sep">·</span>
      <span>${U.escapeHTML(U.prettyBytes(new Blob([report.markdown]).size))}</span>`;
    body.appendChild(info);
    const article = document.createElement('article');
    article.className = 'report-md';
    article.innerHTML = renderMarkdown(report.markdown);
    body.appendChild(article);
    const base = opts.base || ('HALL-LAB-' + (opts.moduleKey || 'report') + '-' + U.todayISO().replace(/-/g, ''));
    const m = U.modal({
      title: '实验报告预览',
      eyebrow: 'REPORT PREVIEW',
      body,
      wide: true,
      actions: [
        {
          label: '复制 Markdown', kind: 'ghost', keepOpen: true,
          onClick: async () => {
            const ok = await U.copyText(report.markdown);
            U.toast(ok ? 'Markdown 已复制到剪贴板' : '复制失败，请手动选择文本', ok ? 'success' : 'error');
          }
        },
        {
          label: '下载 .md', kind: 'ghost', keepOpen: true,
          onClick: () => { downloadMarkdown(report, base); U.toast('Markdown 报告已开始下载', 'success'); }
        },
        {
          label: '下载报告包 .zip', kind: 'primary', keepOpen: true,
          onClick: () => {
            downloadBundle(report, opts.moduleKey || 'report', opts.csv, meta, base);
            U.toast('报告包（含图表与数据）已开始下载', 'success');
          }
        },
        { label: '关闭', kind: 'ghost' }
      ]
    });
    return m;
  }

  window.HallReport = {
    build, csv, renderMarkdown, preview,
    downloadMarkdown, downloadBundle, zipStore, crc32,
    bundle: (report, moduleKey, csvFile, meta) => bundle(report, moduleKey, csvFile, meta)
  };
})(window);
