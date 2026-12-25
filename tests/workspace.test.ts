import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile,symlink} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {startLauncher} from '../apps/launcher/server.js';
import {history,materialTemplate,openReport,prepare,saveWorkItem,workItems} from '../apps/launcher/workspace.js';
import {fixtureBundle,fixtureProfile} from '../packages/cli/demo.js';
import {review} from '../packages/core/workflow.js';
import {scan} from '../packages/cli/service.js';
import {atomic,hash} from '../packages/core/util.js';
import {html} from '../packages/reporters/index.js';

const temp=()=>mkdtemp(path.join(os.tmpdir(),'wx-workspace-'));
async function example(){
 const r=await review({profile:fixtureProfile(),bundle:await fixtureBundle(),fixture:true,date:'2026-11-25'});
 // 此测试只验证本机任务账本，不把模拟来源用于真实合规求值。
 return {...r,fixture:false};
}
test('导入报告的统计与覆盖字段必须是正确类型，HTML 生成同样拒绝异常字段',async()=>{
 const dir=await temp();try {
  const r=await example();const file=path.join(dir,'report.json');
  for(const mutate of [
   (value:any)=>{value.counts.blocked='<img src=x onerror=alert(1)>';},
   (value:any)=>{value.policy.coverage.reviewed='not-a-number';},
   (value:any)=>{value.delta=[null];},
   (value:any)=>{value.target.stage={unexpected:true};},
   (value:any)=>{value.source_health=[null];},
  ]){
   const bad=structuredClone(r);mutate(bad);await atomic(file,bad);
   await assert.rejects(openReport(file),/校验失败/);
   assert.throws(()=>html([bad]),/校验失败/);
  }
 } finally {await rm(dir,{recursive:true,force:true});}
});
test('材料预检查区分硬输入错误、可初检的缺证和想法输入',async()=>{
 const bad=await prepare({root:'/not/a/project',stage:'submit'});
 assert.equal(bad.errors[0].field,'root');assert.ok(bad.warnings.length);
 const idea=await prepare({stage:'idea',description:'一款尚未实现的工具，主体与收费方式待定'});
 assert.equal(idea.errors.length,0);assert.ok(idea.warnings.some(w=>w.includes('产物')));
 const dir=await temp();try{const ready=await prepare({root:dir,stage:'submit'});assert.equal(ready.errors.length,0);assert.ok(ready.warnings.length);}finally{await rm(dir,{recursive:true,force:true});}
});
test('历史恢复保持原件，跳过损坏记录和符号链接',async()=>{
 const dir=await temp();try {
  const r=await example();const file=path.join(dir,'runs',r.run_id+'.json');await atomic(file,r);
  const original=hash(await readFile(file));
  await atomic(path.join(dir,'runs','RUN-'+('b'.repeat(20))+'.json'),'{broken');
  await symlink(file,path.join(dir,'runs','RUN-'+('c'.repeat(20))+'.json'));
  const restored=await history(dir);
  assert.equal(restored.reports.length,1);assert.equal(restored.warnings.length,1);
  assert.equal(restored.report_paths[r.run_id],file);assert.equal(hash(await readFile(file)),original);
 } finally {await rm(dir,{recursive:true,force:true});}
});
test('任务进度跨会话保存且不改写正式决定，不接受陌生任务和示例',async()=>{
 const dir=await temp();try {
  const r=await example();const before=JSON.stringify(r);const action=r.actions.find(a=>a.plan_kind!=='no_action')!;assert.ok(action);
  await saveWorkItem(dir,r,{action_id:action.id,status:'ready_for_recheck',note:'已准备新材料，待复验'});
  const stored=await workItems(dir);assert.equal(stored.length,1);assert.equal(stored[0].input_digest,r.input_digest);assert.equal(stored[0].status,'ready_for_recheck');assert.equal(JSON.stringify(r),before);
  await assert.rejects(saveWorkItem(dir,r,{action_id:'other-task',status:'open',note:''}),/不属于/);
  await assert.rejects(saveWorkItem(dir,{...r,fixture:true},{action_id:action.id,status:'open',note:''}),/示例/);
 } finally {await rm(dir,{recursive:true,force:true});}
});
test('没有报告也能查看真实本地规则状态；恢复历史后可保存进度',async()=>{
 const state=await temp();const r=await example();await atomic(path.join(state,'runs',r.run_id+'.json'),r);
 const server=await startLauncher({port:0,state});
 try {
  const base='http://127.0.0.1:'+(server.address() as any).port;
  const page=await(await fetch(base)).text();const payload=JSON.parse(page.match(/<script id="review-data" type="application\/json">(.*?)<\/script>/s)![1]);
  const post=(endpoint:string,body:any={})=>fetch(base+endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Review-Token':payload.launcher.token},body:JSON.stringify(body)});
  const session=await(await post('/api/session')).json();assert.equal(session.reports[0].run_id,r.run_id);
  const health=await(await post('/api/maintenance')).json();assert.equal(health.coverage.full_category_acceptance,false);assert.equal(health.doctor.scheduler_installed,false);assert.ok(health.sources.length);
  assert.equal((await post('/api/choose',{kind:'arbitrary-script'})).status,400);
  const action=r.actions.find(a=>a.plan_kind!=='no_action')!;
  assert.equal((await post('/api/tasks/save',{run_id:r.run_id,action_id:action.id,status:'waiting',note:'等待材料'})).status,200);
  const after=await(await post('/api/session')).json();assert.equal(after.tasks[0].status,'waiting');assert.equal(after.reports[0].gate,r.gate);
 } finally {server.close();await rm(state,{recursive:true,force:true});}
});
test('模板不预填核验人或伪造采集日期，报告打开不接受符号链接',async()=>{
 const template=await materialTemplate('evidence');assert.equal(template.value[0].collected_at,'YYYY-MM-DD');assert.equal(template.value[0].verified_by,null);
 const dir=await temp();try {
  const r=await example();const file=path.join(dir,'report.json');await atomic(file,r);await symlink(file,path.join(dir,'link.json'));
  assert.equal((await openReport(file)).run_id,r.run_id);
  await assert.rejects(openReport(path.join(dir,'link.json')),/普通报告/);
 } finally {await rm(dir,{recursive:true,force:true});}
});
test('进度事件来自实际审查阶段，想法初检不伪造就绪',async()=>{
 const state=await temp();const phases:string[]=[];
 try {
  const r=await scan({stage:'idea',description:'支付与主体均待确定的项目想法',state,onProgress:stage=>phases.push(stage)});
  assert.deepEqual(phases,['prepare','collect','assess','publish']);assert.equal(r.gate,'INCOMPLETE');
 } finally {await rm(state,{recursive:true,force:true});}
});
