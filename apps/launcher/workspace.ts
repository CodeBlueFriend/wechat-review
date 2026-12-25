import path from 'node:path';
import {lstat, readFile, readdir, stat} from 'node:fs/promises';
import {atomic, locked, readJSON, readOptionalJSON} from '../../packages/core/util.js';
import {validateInput} from '../../packages/core/validation.js';
import {migrateProfile} from '../../packages/core/history.js';
import {resource} from '../../packages/cli/demo.js';
import {loadBundle, coverage} from '../../packages/policy/index.js';
import {doctor} from '../../packages/updater/index.js';
import type {Report} from '../../packages/core/types.js';

export type TaskStatus = 'open'|'in_progress'|'waiting'|'ready_for_recheck';
export interface WorkItem {run_id:string; action_id:string; input_digest:string; status:TaskStatus; note:string; updated_at:string;}
export interface Preparation {errors:{field:string;message:string}[];warnings:string[];checks:{label:string;status:'ready'|'missing';detail:string}[];}

export function viewableReport(value:unknown):Report {
 validateInput('report',value);
 const r=value as Report;
 if(!r.target?.identity_hash||!r.policy?.coverage||!r.collection?.coverage||!r.counts||!Array.isArray(r.source_health)||!Array.isArray(r.gaps)||!Array.isArray(r.actions)||!Array.isArray(r.delta)||!Array.isArray(r.items))throw new Error('报告缺少完整的展示及目标字段');
 if(r.decision.gate!==r.gate||r.decision.input_digest!==r.input_digest)throw new Error('报告与原正式决定不一致');
 return r;
}

export async function openReport(file:string):Promise<Report> {
 const info=await lstat(file);
 if(!info.isFile()||info.size>5_000_000)throw new Error('请选择小于 5 MB 的普通报告 JSON 文件');
 return viewableReport(await readJSON(file));
}

export async function history(state:string){
 let files:string[]=[];const warnings:string[]=[];
 try {files=await readdir(path.join(state,'runs'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const entries=await Promise.all(files.filter(f=>/^RUN-[a-f0-9]{20}\.json$/.test(f)).map(async name=>{
  const file=path.join(state,'runs',name);
  try {const info=await lstat(file);return info.isFile()?{file,mtime:info.mtimeMs}:null;}catch{return null;}
 }));
 const reports:Report[]=[];const report_paths:Record<string,string>={};
 for(const entry of entries.filter((e):e is NonNullable<typeof e>=>!!e).sort((a,b)=>b.mtime-a.mtime).slice(0,100)){
  try {const r=await openReport(entry.file);if(r.fixture)continue;if(path.basename(entry.file)!==r.run_id+'.json')throw new Error('文件与运行编号不匹配');reports.push(r);report_paths[r.run_id]=entry.file;}
  catch {warnings.push('一份本地历史记录无法读取，已保留原文件并跳过展示。');}
 }
 reports.sort((a,b)=>a.created_at.localeCompare(b.created_at));
 return {reports,report_paths,warnings};
}

export async function workItems(state:string):Promise<WorkItem[]> {
 const items=await readOptionalJSON<WorkItem[]>(path.join(state,'work-items.json'),[]);
 if(!Array.isArray(items)||items.length>5000||items.some(i=>!i||typeof i.run_id!=='string'||typeof i.action_id!=='string'||typeof i.note!=='string'||i.note.length>2000||!['open','in_progress','waiting','ready_for_recheck'].includes(i.status)||typeof i.input_digest!=='string'))throw new Error('任务进度文件损坏；请保留原件后重新核对');
 return items;
}

export async function saveWorkItem(state:string,report:Report,input:{action_id:string;status:TaskStatus;note:string}){
 if(report.fixture)throw new Error('示例任务只能在本页体验，不保存为真实项目进度');
 if(!report.actions.some(a=>a.id===input.action_id&&a.plan_kind!=='no_action'))throw new Error('任务不属于本轮已签发方案');
 if(!['open','in_progress','waiting','ready_for_recheck'].includes(input.status)||typeof input.note!=='string'||input.note.length>2000)throw new Error('任务状态或备注格式无效');
 return locked(path.join(state,'work-items.lock'),async()=>{
  const items=await workItems(state);
  const item:WorkItem={run_id:report.run_id,action_id:input.action_id,input_digest:report.input_digest,status:input.status,note:input.note,updated_at:new Date().toISOString()};
  const filtered=items.filter(i=>!(i.run_id===item.run_id&&i.action_id===item.action_id));
  if(filtered.length>=5000)throw new Error('本地任务记录达到上限，请先归档旧进度');
  await atomic(path.join(state,'work-items.json'),[...filtered,item]);return item;
 });
}

export async function prepare(input:Record<string,string>):Promise<Preparation> {
 const result:Preparation={errors:[],warnings:[],checks:[]};
 if(!input.root?.trim()&&!input.profile?.trim()&&!input.description?.trim())result.errors.push({field:'root',message:'请选择项目目录，或在立项阶段填写业务想法。'});
 if(!input.root?.trim()&&input.stage!=='idea'&&(input.profile?.trim()||input.description?.trim()))result.errors.push({field:'root',message:'这个阶段需要项目目录；只有想法时请选择立项预判。'});
 for(const field of ['root','artifact','profile','evidence','lock','baseline']){
  const file=input[field]?.trim();if(!file)continue;
  try {
   const info=await stat(file);
   if(['root','artifact'].includes(field)&&!info.isDirectory())throw new Error('需要文件夹');
   if(['profile','lock','baseline'].includes(field)&&!info.isFile())throw new Error('需要 JSON 文件');
   if(info.isFile()&&info.size>5_000_000)throw new Error('JSON 文件超过 5 MB');
   if(field==='profile')validateInput('profile',migrateProfile(await readJSON(file)));
   if(field==='baseline')await openReport(file);
   if(field==='evidence'&&info.isFile()){const value=await readJSON(file);for(const item of Array.isArray(value)?value:[value])validateInput('evidence',item);}
   if(field==='lock')await readJSON(file);
   result.checks.push({label:field,status:'ready',detail:'已找到并完成可执行的格式核对'});
  } catch(error){result.errors.push({field,message:'无法使用这份'+({root:'项目目录',artifact:'待审产物',profile:'业务画像',evidence:'证据材料',lock:'规则锁',baseline:'上次报告'}[field]??'输入')+'：'+(error as Error).message});}
 }
 for(const [field,message]of [['artifact','没有待审产物，可以先初检；本轮不能形成完整提审就绪。'],['profile','尚未提供业务画像，主体与业务范围可能需要补充。'],['evidence','尚未提供核验材料，程序会列出需要补充的事实。']])if(!input[field]){result.warnings.push(message);result.checks.push({label:field,status:'missing',detail:message});}
 return result;
}

export async function maintenance(state:string){
 const bundle=await loadBundle(resource('policy/baseline.json'));
 let activeVersion:string|null=null;let activeError:string|null=null;
 try {const active=await readOptionalJSON<any>(path.join(state,'active.json'),null);if(active)activeVersion=active.version??null;}catch(error){activeError=(error as Error).message;}
 return {doctor:await doctor(state,bundle),coverage:coverage(bundle),sources:bundle.sources.map(s=>({id:s.id,title:s.title,status:s.status,verified_at:s.verified_at??null,freshness_days:s.freshness_days})),capabilities:await readJSON(resource('capabilities.json')),active_version:activeVersion,active_error:activeError,scope:'以下为随程序提供的本地基线。具体审查可能使用所选规则锁；其结论见对应报告。'};
}

export async function materialTemplate(kind:string){
 if(!['profile','evidence'].includes(kind))throw new Error('不支持这种模板');
 const value=await readJSON(resource('templates/'+kind+'.json'));
 if(kind==='evidence')for(const item of value){item.collected_at='YYYY-MM-DD';item.verified_by=null;}
 return {name:kind+'.json',value};
}
