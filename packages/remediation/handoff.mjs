// @ts-check
/**
 * Shared by the CLI, generated files and the embedded offline/browser UI.
 * Only renders the frozen report; never infers completion from task progress.
 * @param {import('../core/types.js').Report} report
 * @param {{issue?: string, role?: string}} filter
 * @returns {string}
 */
export function formatHandoff(report, filter = {}) {
  if (report.schema_version !== '1.3') return '历史报告：无本版复核记录。请保留原件并重新运行当前版本 gate 后导出行动任务。';
  /** @param {unknown} value */
  const md = value => String(value ?? '未记录')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*\[\]|]/g, '\\$&').replace(/\r\n|\r|\n/g, '<br>');
  const resultNames = {fail:'确认问题', unknown:'待核验', pass:'已满足', not_applicable:'不适用', error:'取证未完成'};
  const dispositions = {accept:'采纳', return:'退回重审', request_evidence:'要求补证', dismiss:'排除线索'};
  const selectedActions = report.actions.filter(action =>
    (!filter.issue || action.id === filter.issue || action.item_refs.includes(filter.issue)) &&
    (!filter.role || action.owner_roles.includes(filter.role)));
  const items = report.items.filter(item =>
    (!filter.issue || item.id === filter.issue || selectedActions.some(action => action.item_refs.includes(item.id))) &&
    (!filter.role || item.owner_roles.includes(filter.role)));
  const itemIds = new Set(items.map(item => item.id));
  const filtered = !!(filter.role || filter.issue);
  const deltas = report.delta.filter(delta => !filtered || itemIds.has(delta.item_id) || !report.items.some(item => item.id === delta.item_id));
  const lines = [
    `# ${md(report.target.name)} · 交接清单 · ${report.fixture ? '虚构示例' : '本地审查'}`,
    report.fixture ? '虚构示例：审批、资质和运行记录均为模拟数据。' : '本地报告记录；本清单不重新核验或重新签发。',
    '## 本轮结论与范围',
    `正式决定：${md(report.decision.id)}；签发状态：${md(report.decision.publication_state)}；签发时间：${md(report.decision.issued_at)}`,
    `全项目：${md(report.gate)}；国内监管：${md(report.domestic.gate)}；微信平台：${md(report.wechat.gate)}`,
    `全项目统计：确认问题：${report.counts.blocked}；待核验：${report.counts.pending}；已满足：${report.counts.passed}；有据排除：${report.counts.excluded}`,
    `目标账号：${md(report.target.appid_masked)}；应用版本：${md(report.target.version)}；阶段：${md(report.target.stage)}；地区：${report.target.regions.map(md).join('、')}`,
    `检查范围：${report.review_mode === 'full' ? '全量检查' : '局部复查'}；评估日期：${md(report.evaluation_date)}；报告生成时间：${md(report.created_at)}`,
    `本轮运行：${md(report.run_id)}；上一轮运行：${md(report.previous_run ?? '未提供')}`,
    `构建 SHA-256：${md(report.target.build ?? '未提供，不能确认实际产物')}`,
    `程序版本：${md(report.engine_version)}；输入摘要：${md(report.input_digest)}`,
    `规则包：${md(report.policy.version)}；规则摘要：${md(report.policy.digest)}；类目目录：${md(report.policy.catalog)}`,
    `全类目分母：${md(report.policy.coverage.denominator ?? '未知')}；已审定映射：${report.policy.coverage.reviewed}；部分映射：${report.policy.coverage.partial}；未映射：${report.policy.coverage.unmapped}`,
    `复核方式：${md(report.review_run.method)}；方案状态：${md(report.plan_status)}`,
    `导出范围：${filtered ? [filter.role && `责任角色 ${md(filter.role)}`, filter.issue && `事项 ${md(filter.issue)}`].filter(Boolean).join('；') : '全项目全部事项'}；全项目结论与统计不随筛选改变。`,
    filtered ? '先做：查看当前筛选范围内的行动与验收；全项目优先事项见完整清单。' : `先做：${md(report.first_action)}`,
    '事项状态、复查差异和核验依据均来自所选报告；本机任务进度与备注不作为完成依据。',
  ];
  if (report.review_mode === 'partial') lines.push('局部复查不能作为正式提审信号，请按当前规则运行全量检查。');
  if (report.plan_status !== 'ready') lines.push('方案尚未完成；以下保留正式事项和核验记录，不能把缺少行动方案视为已完成。');

  lines.push('## 复查差异');
  if (!report.delta.length) lines.push('首轮或未提供可比较差异；不推断历史事项已解决。');
  else if (!deltas.length) lines.push('当前筛选范围无对应差异；不代表全项目无变化。');
  else {
    lines.push(['| 事项 | 变化 | 核验依据 |', '| --- | --- | --- |',
      ...deltas.map(delta => `| ${md(delta.item_id)} | ${md(delta.status)} | ${md(delta.reason)} |`)].join('\n'));
    if (filtered && deltas.some(delta => !report.items.some(item => item.id === delta.item_id))) lines.push('未匹配当前事项的历史差异仍保留，责任范围需核对。');
  }

  for (const [heading, results] of [
    ['未完成事项', ['fail', 'unknown', 'error']],
    ['已完成事项', ['pass']],
    ['有据排除', ['not_applicable']],
  ]) {
    lines.push(`## ${heading}`);
    const group = items.filter(item => results.includes(item.result));
    if (!group.length) {
      lines.push(heading === '未完成事项' ? (filtered ? '当前筛选范围无待处理事项；全项目以本轮结论为准。' : report.gaps.length ? '本轮无未完成的规则事项；仍有全项目范围缺口，见后文。' : '本轮没有待处理事项；仍需保留已完成及排除事项的依据。') : '当前导出范围无此类事项。');
      continue;
    }
    for (const item of group) {
      lines.push(`### ${md(item.title)}`, `事项：${md(item.id)}；规则：${md(item.rule_id)}；规则版本：${item.rule_revision}`,
        `当前结果：${resultNames[item.result]}（${item.result}）；责任角色：${item.owner_roles.map(md).join('、')}`,
        `判定原因：${md(item.reason)}`,
        `适用范围：${md(item.feature)}；审查方式：${md(item.mode)}；适用性及例外：${md(item.exceptions)}`);
      if (item.location) {
        lines.push(`位置：${md(item.location.layer)} ${md(item.location.path)}:${item.location.line}:${item.location.column}`);
        if (item.location.layer === 'artifact') lines.push('待审产物位置；未验证源码映射，不推断源文件行号。');
      } else lines.push('位置：后台材料或实际业务场景；未提供已验证的源码映射。');
      lines.push('#### 规则与证据');
      if (!item.source_refs.length) lines.push('未提供规则来源引用，不能据此补写核验依据。');
      for (const source of item.source_refs) {
        const health = report.source_health.find(entry => entry.id === source.id);
        lines.push(`- ${md(source.id)} · ${md(source.title)}；条款：${md(source.locator)}；${md(source.url)}`,
          `  来源状态：${md(source.status)}；核验日期：${md(source.verified_at ?? '未记录')}；本轮来源健康：${md(health?.status ?? '未记录')}${source.fixture ? '；模拟核验状态' : ''}`);
      }
      lines.push(`原始证据引用：${item.evidence_refs.length ? item.evidence_refs.map(md).join('、') : '尚未取得有效原件；缺材料不证明违规'}`);
      lines.push('#### 复核记录');
      const review = report.reviews.find(entry => entry.id === item.review_ref);
      lines.push(`本项最终复核引用：${md(item.review_ref)}`);
      // Include the returned drafts too, as shown in the page's review history.
      for (const record of report.reviews.filter(entry => entry.rule_id === item.rule_id)) {
        const assessment = report.initial_assessments.find(entry => entry.id === record.proposal_ref);
        if (assessment) lines.push(`初审第 ${assessment.revision} 稿：${md(assessment.reason)}；草案：${md(assessment.id)}；结果：${md(assessment.result)}`);
        lines.push(`独立复核：${md(record.reason)}`,
          `记录：${md(record.id)}；处理：${dispositions[record.disposition]}；结果：${md(record.result)}；组件：${md(record.component)}；范围已核对：${record.checked_scope ? '是' : '否'}`,
          `复核原件引用：${record.raw_evidence_refs.map(md).join('、') || '未记录'}；复核输入摘要：${md(record.input_digest)}`);
      }
      if (!review) lines.push('未取得本项对应的最终复核记录，不能补写已核验结论。');
      for (const action of selectedActions.filter(action => action.item_refs.includes(item.id))) {
        lines.push('#### 行动与验收', `方案：${md(action.id)}；决定引用：${md(action.decision_ref)}；复核引用：${action.review_refs.map(md).join('、')}`);
        for (const step of action.steps) lines.push(`- 行动：${md(step)}`);
        for (const acceptance of action.acceptance) lines.push(`- 验收：${md(acceptance)}`);
      }
    }
  }
  lines.push('## 全项目范围缺口');
  if (!report.gaps.length) lines.push('本轮报告未记录额外范围缺口。');
  for (const gap of report.gaps) lines.push(`### ${md(gap.reason)}`, `缺口：${md(gap.id)}；责任角色：${md(gap.owner_role)}；范围：${md(gap.domain)}`, md(gap.steps));
  lines.push('## 交接说明', '有据排除仅说明本轮范围不适用，不代表完成了代码整改。业务、构建、材料或规则变化后应重新核验。',
    '本清单保留所选报告的原结论与原差异，导出不重新签发，也不验证材料当前仍然有效。',
    '本工具的就绪结论不等于微信审核已通过，最终以真实审核结果为准。');
  return lines.join('\n\n') + '\n';
}
