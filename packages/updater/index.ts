import {ENGINE_VERSION} from '../core/version.js';
import path from 'node:path';import {mkdir,readFile,readdir,rm} from 'node:fs/promises';
import {atomic,hash,locked,readJSON,readOptionalJSON,within} from '../core/util.js';import {validatePolicy,loadBundle} from '../policy/index.js';import type {PolicyBundle} from '../core/types.js';
export interface UpdateSource {id:string;url:string;min_length:number;scope:string;}
export interface UpdateConfig {timezone:string;sources:UpdateSource[];}
export interface UpdateRecord {id:string;url:string;status:'unchanged'|'candidate'|'failed';reason:string;sha256?:string;previous_sha256?:string;last_success?:string;checked_at:string;body_ref?:string;pending_review?:boolean;}
const officialHost=(host:string)=>host==='gov.cn'||host.endsWith('.gov.cn')||host==='weixin.qq.com'||host.endsWith('.weixin.qq.com')||host==='wechatpay.cn'||host.endsWith('.wechatpay.cn')||host.endsWith('.tencentads.com');
export function inspectResponse(body:string,minLength:number,previous?:string):string|null {
 if(body.length<minLength)return '正文异常缩短或空响应';
 if(/<title[^>]*>[^<]*(?:登录|login|验证码|访问验证|404|出错|安全检查)/i.test(body)||/captcha|访问过于频繁|验证您是否为真人|扫码登录|请开启JavaScript并刷新/i.test(body))return '登录、验证码、错误页或访问挑战';
 if(previous&&body.length<previous.length*.55)return '页数或正文范围异常缩减，需人工核对';return null;
}
export function normalizeBody(body:string){return body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();}
async function fetchOfficial(url:string):Promise<string>{
 let current=url;for(let i=0;i<5;i++){
  const u=new URL(current);if(u.protocol!=='https:'||!officialHost(u.hostname)||u.username||u.password)throw new Error('仅获取登记的官方 HTTPS 来源，不访问登录态或私有网络');
  const r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':`wx-review/${ENGINE_VERSION} policy-monitor`}});
  if([301,302,303,307,308].includes(r.status)){current=new URL(r.headers.get('location')??'',u).href;continue;}
  if(!r.ok)throw new Error('HTTP '+r.status);const length=Number(r.headers.get('content-length')??0);if(length>5_000_000)throw new Error('附件超过本版采集上限，请人工导入');
  const reader=r.body?.getReader();if(!reader)throw new Error('无响应正文');const chunks:Uint8Array[]=[];let bytes=0;while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>5_000_000){await reader.cancel();throw new Error('响应超过本版采集上限');}chunks.push(part.value);}const buf=Buffer.concat(chunks);if(buf.subarray(0,4).toString()==='%PDF')throw new Error('PDF 需保留页码后人工导入；本版不自动 OCR');return buf.toString('utf8');
 }throw new Error('重定向次数过多');
}
export async function propose(config:UpdateConfig,state:string,scope='daily',fetcher:(url:string)=>Promise<string>=fetchOfficial,now=new Date().toISOString()):Promise<UpdateRecord[]>{
 return locked(path.join(state,'update.lock'),async()=>{await mkdir(path.join(state,'snapshots'),{recursive:true});const health=await readOptionalJSON<Record<string,UpdateRecord>>(path.join(state,'health.json'),{});
 const records:UpdateRecord[]=[];for(const s of config.sources.filter(s=>scope==='all'||scope==='catalog'||scope==='weekly'||s.scope===scope)){
  const old=health[s.id];let record:UpdateRecord={id:s.id,url:s.url,status:'failed',reason:'',checked_at:now,last_success:old?.last_success};
  try{
   const body=await fetcher(s.url);let previous:string|undefined;if(old?.body_ref){try{previous=await readFile(path.join(state,old.body_ref),'utf8');}catch{}}
   const invalid=inspectResponse(body,s.min_length,previous);if(invalid)throw new Error(invalid);const digest=hash(body);const semantic=normalizeBody(body);const changed=!previous||normalizeBody(previous)!==semantic;
   const body_ref='snapshots/'+digest+'.html';await atomic(path.join(state,body_ref),body);
   record={...record,status:changed?'candidate':'unchanged',reason:changed?'正文或结构发生变化；需核对条款、例外、目录完整性及生效日':'已读取，规范化正文未变化；不自动延长规则的人工复核日期',sha256:digest,previous_sha256:old?.sha256,last_success:now,pending_review:changed||!!old?.pending_review,body_ref};
   if(changed)await atomic(path.join(state,'candidates',hash({id:s.id,semantic})+'.json'),{schema_version:'1.3',source_id:s.id,change_type:'pending',review_status:'pending',record,impact:'按 source → rule → feature → project 复核；未审定不自动发布'});
  }catch(err){record.reason=(err as Error).message;record.sha256=old?.sha256;record.body_ref=old?.body_ref;record.pending_review=old?.pending_review;}
  health[s.id]=record;records.push(record);
 }
 await atomic(path.join(state,'health.json'),health);await atomic(path.join(state,'last-update.json'),{scope,timezone:config.timezone,checked_at:now,records});return records;
 });
}
export async function activate(candidate:string,state:string){
 const b=await loadBundle(candidate);if(b.fixture)throw new Error('不允许发布模拟规则库');if(!b.reviewed_by)throw new Error('候选包缺少规则维护人评审记录');
 for(const r of b.rules.filter(r=>r.lifecycle==='active'||r.lifecycle==='reviewed'))for(const id of r.sources){const s=b.sources.find(s=>s.id===id)!;if(s.status!=='verified'||!s.verified_at||!s.body_ref||!s.sha256)throw new Error(`来源 ${id} 尚无可核对正文及核验日期`);const resolved=path.resolve(path.dirname(candidate),s.body_ref);if(!within(path.dirname(candidate),resolved))throw new Error('来源正文须在候选目录内');if(hash(await readFile(resolved))!==s.sha256)throw new Error(`来源 ${id} 正文摘要不匹配`);if(!officialHost(new URL(s.url).hostname))throw new Error('强制规则必须引用登记的官方域名');}
 const digest=hash(b);await locked(path.join(state,'update.lock'),async()=>{const health=await readOptionalJSON<Record<string,UpdateRecord>>(path.join(state,'health.json'),{});const versionDir=path.join(state,'releases',digest);await mkdir(versionDir,{recursive:true});for(const s of b.sources){if(s.body_ref){const resolved=path.resolve(path.dirname(candidate),s.body_ref);if(!within(path.dirname(candidate),resolved))throw new Error('来源路径越界');await atomic(path.join(versionDir,s.body_ref),await readFile(resolved,'utf8'));}}await atomic(path.join(versionDir,'bundle.json'),b);await atomic(path.join(state,'active.json'),{digest,version:b.version,bundle:`releases/${digest}/bundle.json`,activated_at:new Date().toISOString()});for(const s of b.sources){const record=health[s.id];if(record&&record.sha256===s.sha256&&s.status==='verified')health[s.id]={...record,pending_review:false,status:'unchanged',reason:'本摘要已由当前发布规则包评审接纳'};}if(Object.keys(health).length)await atomic(path.join(state,'health.json'),health);});return {digest,version:b.version};
}
export async function refreshLock(bundle:PolicyBundle,out:string,sourceRoot=path.resolve('policy')){validatePolicy(bundle);if(bundle.fixture)throw new Error('真实项目不能生成模拟规则锁');const snapshots:Record<string,string>={};for(const s of bundle.sources.filter(s=>s.status==='verified')){if(!s.body_ref)throw new Error('已核验来源缺正文引用');const file=path.resolve(sourceRoot,s.body_ref);if(!within(sourceRoot,file))throw new Error('来源正文路径越界');const body=await readFile(file,'utf8');if(hash(body)!==s.sha256)throw new Error('来源正文摘要不匹配');snapshots[s.id]=body;}await atomic(out,{schema_version:'1.3',engine_min:'1.3.0',digest:hash(bundle),created_at:new Date().toISOString(),bundle,snapshots});return hash(bundle);}
export async function loadLock(file:string):Promise<PolicyBundle>{const lock=await readJSON(file);if(lock.schema_version!=='1.3'||lock.engine_min!=='1.3.0'||hash(lock.bundle)!==lock.digest)throw new Error('规则锁摘要或引擎兼容性校验失败');validatePolicy(lock.bundle);for(const s of lock.bundle.sources.filter((s:any)=>s.status==='verified'))if(!lock.snapshots?.[s.id]||hash(lock.snapshots[s.id])!==s.sha256)throw new Error('规则锁来源快照缺失或摘要不匹配');return lock.bundle;}
export async function rollback(state:string,digest:string){if(!/^[a-f0-9]{64}$/.test(digest))throw new Error('回滚需指定有效版本摘要');const b=await loadBundle(path.join(state,'releases',digest,'bundle.json'));await locked(path.join(state,'update.lock'),async()=>{const revoked=await readOptionalJSON<string[]>(path.join(state,'revoked.json'),[]);if(revoked.includes(digest))throw new Error('已撤回包不能恢复为当前版本');await atomic(path.join(state,'active.json'),{digest,version:b.version,bundle:`releases/${digest}/bundle.json`,rolled_back_at:new Date().toISOString()});});return b.version;}
export async function alerts(state:string):Promise<string[]>{const health=await readOptionalJSON<Record<string,UpdateRecord>>(path.join(state,'health.json'),{});return Object.values(health).filter(r=>r.pending_review||r.status==='candidate'||r.status==='failed').map(r=>r.id);}
export function nextSchedules(now=new Date()){
 const local=new Date(now.getTime()+8*3600000);const y=local.getUTCFullYear(),m=local.getUTCMonth(),d=local.getUTCDate();
 const next=(kind:string,hour:number,minute:number)=>{for(let offset=0;offset<40;offset++){const day=new Date(Date.UTC(y,m,d+offset));const match=kind==='daily'||kind==='weekly'&&day.getUTCDay()===1||kind==='catalog'&&day.getUTCDate()===1;const time=new Date(day.getTime()+(hour-8)*3600000+minute*60000);if(match&&time>now)return time.toISOString();}return null;};
 return [{name:'daily',local:'每日 09:00',utc_cron:'0 1 * * *',next_run:next('daily',9,0)},{name:'weekly',local:'周一 09:30',utc_cron:'30 1 * * 1',next_run:next('weekly',9,30)},{name:'catalog',local:'每月 1 日 10:00',utc_cron:'0 2 1 * *',next_run:next('catalog',10,0)}];
}
export async function doctor(state:string,bundle:PolicyBundle){const last=await readOptionalJSON<any>(path.join(state,'last-update.json'),null);return {engine:ENGINE_VERSION,timezone:'Asia/Shanghai',policy_version:bundle.version,active_rules:bundle.rules.filter(r=>r.lifecycle==='active'||r.lifecycle==='reviewed').length,catalog_complete:bundle.catalog.complete,fixture:bundle.fixture,source_gaps:bundle.sources.filter(s=>s.status!=='verified').map(s=>s.id),last_update:last,schedules:nextSchedules(),scheduler_installed:false,notice:'调度配置已提供，未自动安装系统任务。缺官方目录或已审定来源时，真实严格 gate 保持 INCOMPLETE。'};}
