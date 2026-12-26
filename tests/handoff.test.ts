import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {makeDemo} from '../packages/cli/demo.js';
import {handoff} from '../packages/remediation/index.js';
import {compare} from '../packages/remediation/index.js';
import {writeReports} from '../packages/reporters/index.js';
import type {Report} from '../packages/core/types.js';

const temporary = await mkdtemp(path.join(os.tmpdir(), 'wx-handoff-'));
let reports: Report[];
test.before(async () => { reports = await makeDemo(temporary); });
test.after(async () => { await rm(temporary, {recursive:true, force:true}); });

test('最终就绪交接包含全部已完成事项、排除项、复查变化与原始核验依据', () => {
  const report = reports[2];
  const original = JSON.stringify(report);
  const text = handoff(report);
  assert.match(text, /## 已完成事项/);
  assert.match(text, /## 有据排除/);
  assert.match(text, /\| 事项 \| 变化 \| 核验依据 \|\n\| --- \| --- \| --- \|\n\|/);
  assert.match(text, /本轮没有待处理事项/);
  for (const item of report.items) {
    assert.ok(text.includes(item.id));
    assert.ok(text.includes(item.reason));
    assert.ok(text.includes(item.review_ref));
    for (const reference of item.evidence_refs) assert.ok(text.includes(reference));
    const review = report.reviews.find(review => review.id === item.review_ref)!;
    assert.ok(text.includes(review.reason));
    for (const source of item.source_refs) {
      assert.ok(text.includes(source.title));
      assert.ok(text.includes(source.locator));
      assert.ok(text.includes(source.url));
    }
  }
  for (const delta of report.delta) {
    assert.ok(text.includes(delta.item_id));
    assert.ok(text.includes(delta.status));
    assert.ok(text.includes(delta.reason));
  }
  assert.ok(text.includes(report.decision.id));
  assert.ok(text.includes(report.gate));
  assert.ok(text.includes(report.previous_run!));
  assert.ok(text.includes(report.target.build!));
  assert.ok(text.includes(report.policy.digest));
  assert.match(text, /确认问题：0.*待核验：0.*已满足：2.*有据排除：5/);
  assert.equal(JSON.stringify(report), original);
});

test('首次和中间轮保留未完成任务、位置、整改步骤、验收标准及缺证说明', () => {
  for (const report of reports.slice(0, 2)) {
    const text = handoff(report);
    for (const action of report.actions.filter(action => action.plan_kind !== 'no_action')) {
      for (const step of [...action.steps, ...action.acceptance]) assert.ok(text.includes(step));
    }
    assert.ok(text.includes(report.gate));
    assert.match(text, /缺材料不证明违规/);
  }
  assert.match(handoff(reports[0]), /pages\/checkout\/index.js:1/);
  assert.match(handoff(reports[0]), /首轮或未提供可比较差异/);
});

test('角色和单项导出保留全项目结论，明确筛选范围且不混入其他事项', () => {
  const report = reports[2];
  const text = handoff(report, {role:'运营'});
  assert.ok(text.includes(report.gate));
  assert.match(text, /导出范围：.*运营/);
  assert.match(text, /全项目统计/);
  assert.match(text, /I-WX-QUALIFICATION-001/);
  assert.ok(!text.includes('I-CN-PRIVACY-LOCATION-001'));
  assert.ok(!text.includes('解除普通邮寄'));
  assert.ok(!handoff(reports[0], {role:'运营'}).includes('解除普通邮寄'));
  assert.match(handoff(report, {issue:'A-I-WX-QUALIFICATION-001'}), /补证已核验/);
});

test('无法比较和本轮缺失旧义务的差异仍原样导出，不记为完成', () => {
  const report = structuredClone(reports[2]);
  report.items = report.items.filter(item => item.id !== 'I-WX-QUALIFICATION-001');
  report.delta = compare(reports[1], report);
  assert.match(handoff(report), /本轮未覆盖旧义务/);
  report.target.stage = 'operation';
  report.delta = compare(reports[1], report);
  assert.match(handoff(report, {role:'运营'}), /无法比较/);
  assert.match(handoff(report, {role:'运营'}), /目标身份或审查阶段不同/);
});

test('方案未就绪、局部复查和范围缺口不会因导出而变成完成', () => {
  const report = structuredClone(reports[1]);
  report.plan_status = 'error';
  report.actions = [];
  report.review_mode = 'partial';
  report.gaps = [{id:'test-gap', domain:'wechat', reason:'完整审批范围待核', owner_role:'运营', steps:'补齐完整审批范围后全量复验'}];
  const text = handoff(report);
  assert.match(text, /局部复查不能作为正式提审信号/);
  assert.match(text, /方案尚未完成/);
  assert.match(text, /完整审批范围待核/);
  assert.match(text, /补齐完整审批范围后全量复验/);
  assert.ok(text.includes(report.items.find(item => item.result === 'unknown')!.id));
});

test('文件输出与直接交接使用同一完整内容，旧报告只读保留原口径', async () => {
  const report = reports[2];
  const output = path.join(temporary, 'exports');
  await writeReports(report, output);
  assert.equal(await readFile(path.join(output, 'fix-plan.md'), 'utf8'), handoff(report));
  assert.equal(await readFile(path.join(output, 'materials.md'), 'utf8'), handoff(report, {role:'运营'}));
  assert.match(handoff({schema_version:'1.1'} as unknown as Report), /历史报告/);
  assert.ok(!handoff({schema_version:'1.1'} as unknown as Report).includes('已签发'));
});

test('共享交接只引用脱敏报告，并转义正文 HTML 和表格分隔符', () => {
  const report = structuredClone(reports[2]);
  report.target.name = '<img src=x onerror=alert(1)> | 测试';
  const text = handoff(report);
  assert.ok(!text.includes('<img'));
  assert.match(text, /&lt;img/);
  assert.ok(text.includes('\\|'));
  assert.ok(!text.includes('wxdemoreview000001'));
  assert.match(text, /虚构示例/);
  assert.match(text, /不等于微信审核已通过/);
});
