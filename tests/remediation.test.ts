import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {makeDemo} from '../packages/cli/demo.js';
import {compare} from '../packages/remediation/index.js';
import type {Report, Result} from '../packages/core/types.js';

const qualification = 'I-WX-QUALIFICATION-001';
const temporary = await mkdtemp(path.join(os.tmpdir(), 'wx-review-delta-'));
let reports: Report[];
test.before(async () => { reports = await makeDemo(temporary); });
test.after(async () => { await rm(temporary, {recursive:true, force:true}); });

test('三轮商城示例：类目补证通过显示补证已核验，定位整改仍显示已验证解决', () => {
  assert.equal(reports[1].items.find(item => item.id === qualification)?.result, 'unknown');
  assert.equal(reports[2].items.find(item => item.id === qualification)?.result, 'pass');
  const change = reports[2].delta.find(item => item.item_id === qualification);
  assert.equal(change?.status, '补证已核验');
  assert.match(change!.reason, /本轮.*证据.*独立复核/);
  assert.match(change!.reason, /不记为代码修复/);
  assert.equal(reports[1].delta.find(item => item.item_id === 'I-CN-PRIVACY-LOCATION-001')?.status, '已验证解决');
});

const transitions: [Result, Result, string][] = [
  ['unknown', 'pass', '补证已核验'],
  ['error', 'pass', '补证已核验'],
  ['unknown', 'not_applicable', '已核实不再适用'],
  ['error', 'not_applicable', '已核实不再适用'],
  ['unknown', 'unknown', '无法验证'],
  ['pass', 'unknown', '无法验证'],
  ['fail', 'error', '无法验证'],
  ['pass', 'error', '无法验证'],
  ['fail', 'pass', '已验证解决'],
  ['fail', 'fail', '仍存在'],
  ['pass', 'pass', '无变化'],
  ['not_applicable', 'not_applicable', '无变化'],
];
for (const [before, after, expected] of transitions) {
  test(`同一义务 ${before} → ${after}：${expected}`, () => {
    const previous = structuredClone(reports[1]);
    const current = structuredClone(reports[2]);
    previous.items.find(item => item.id === qualification)!.result = before;
    current.items.find(item => item.id === qualification)!.result = after;
    const originals = JSON.stringify([previous, current]);
    assert.equal(compare(previous, current).find(item => item.item_id === qualification)?.status, expected);
    assert.equal(JSON.stringify([previous, current]), originals, '比较不得改写任何一轮报告');
  });
}

test('补证核验结果保留规则版本变化提示', () => {
  const current = structuredClone(reports[2]);
  current.items.find(item => item.id === qualification)!.rule_revision++;
  const change = compare(reports[1], current).find(item => item.item_id === qualification);
  assert.equal(change?.status, '补证已核验');
  assert.match(change!.reason, /^规则版本变化；/);
});

for (const mismatch of ['identity_hash', 'stage'] as const) {
  test(`补证通过也不能跨 ${mismatch} 比较`, () => {
    const current = structuredClone(reports[2]);
    current.target[mismatch] = 'another-target-or-stage';
    assert.deepEqual(compare(reports[1], current).map(change => change.status), ['无法比较']);
  });
}

test('旧义务在本轮消失，不能算补证已核验', () => {
  const current = structuredClone(reports[2]);
  current.items = current.items.filter(item => item.id !== qualification);
  assert.equal(compare(reports[1], current).find(item => item.item_id === qualification)?.status, '无法验证');
});
