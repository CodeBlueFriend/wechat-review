import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parseJSON, readOptionalJSON} from '../packages/core/util.js';
import {alerts, propose} from '../packages/updater/index.js';
import {collect} from '../packages/collectors/index.js';

test('重复字段不能覆盖原证据，包括嵌套对象及转义键', () => {
 for (const text of [
  '{"result":"fail","result":"pass"}',
  '{"items":[{"result":false,"result":true}]}',
  '{"pass":false,"pa\\u0073s":true}',
 ]) assert.throws(() => parseJSON(text), /JSON 键重复/);
 assert.throws(() => parseJSON('{\n"x":1,\n"x":2}'), /第 3 行/);
});

test('不同对象同名字段、带引号的字符串与 UTF-8 BOM 可以正常读取', () => {
 const value = {items:[{status:'pass'},{status:'fail'}],text:'{"status":"fail","status":"pass"}'};
 assert.deepEqual(parseJSON('\uFEFF'+JSON.stringify(value)),value);
 assert.equal(parseJSON('null'),null);
 assert.equal(parseJSON('42'),42);
 assert.throws(() => parseJSON('{"secret":"private-value",}'), error =>
  error instanceof Error && !error.message.includes('private-value'));
});

test('可选 JSON 只在文件不存在时使用默认值，损坏或重复字段必须报错', async () => {
 const dir=await mkdtemp(path.join(os.tmpdir(),'wx-json-'));
 try {
  const file=path.join(dir,'state.json');
  assert.deepEqual(await readOptionalJSON(file,[]),[]);
  for (const text of ['{','{"pending_review":true,"pending_review":false}']) {
   await writeFile(file,text);
   await assert.rejects(readOptionalJSON(file,[]),/无法读取 JSON/);
  }
 } finally {await rm(dir,{recursive:true,force:true});}
});

test('损坏的来源健康状态不能清空警告，更新不能覆盖原始记录', async () => {
 const dir=await mkdtemp(path.join(os.tmpdir(),'wx-health-'));
 try {
  const text='{"W02":{"pending_review":true},"W02":{"pending_review":false}}';
  await writeFile(path.join(dir,'health.json'),text);
  await assert.rejects(alerts(dir),/JSON 键重复/);
  let fetched=false;
  await assert.rejects(propose({timezone:'Asia/Shanghai',sources:[{id:'W02',url:'https://developers.weixin.qq.com/',min_length:5,scope:'daily'}]},dir,'daily',async()=>{fetched=true;return '正文';}),/JSON 键重复/);
  assert.equal(fetched,false);
 } finally {await rm(dir,{recursive:true,force:true});}
});

test('重复 AppID 项目配置不选择最后一个账号，并保留未解析诊断', async () => {
 const dir=await mkdtemp(path.join(os.tmpdir(),'wx-config-'));
 try {
  await writeFile(path.join(dir,'project.config.json'),'{"appid":"wx-first","appid":"wx-last"}');
  const collection=await collect(dir);
  assert.deepEqual(collection.appids,[]);
  assert.equal(collection.coverage.failed,1);
  assert.match(collection.diagnostics[0].message,/JSON 键重复/);
 } finally {await rm(dir,{recursive:true,force:true});}
});
