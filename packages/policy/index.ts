import path from 'node:path';import {readFile} from 'node:fs/promises';
import type {PolicyBundle,ReturnTypeCoverage,Rule} from '../core/types.js';
import {validateInput} from '../core/validation.js';
import {readJSON,hash,dateValid,within} from '../core/util.js';
export function coverage(bundle:PolicyBundle):ReturnTypeCoverage {const c=bundle.catalog;return {denominator:c.complete?c.categories.length:null,imported_leaves:c.categories.length,reviewed:c.categories.filter(x=>x.mapping==='reviewed').length,partial:c.categories.filter(x=>x.mapping==='partial').length,unmapped:c.categories.filter(x=>x.mapping==='unmapped').length,full_category_acceptance:c.complete&&c.categories.length>0&&!c.categories.some(x=>x.mapping!=='reviewed'),scope:c.scope};}
export function validatePolicy(b:PolicyBundle){
 validateInput('bundle',b);
 if(b.schema_version!=='1.3'||!Array.isArray(b.rules)||!Array.isArray(b.sources)||!b.catalog||!Array.isArray(b.catalog.categories))throw new Error('规则包契约不完整（需要 schema_version 1.3 / rules / sources / catalog）');
 if(b.revoked)throw new Error('规则包已撤回，不能用于当前放行');
 const unique=(ids:string[],label:string)=>{if(new Set(ids).size!==ids.length)throw new Error(label+' ID 重复');};unique(b.rules.map(r=>r.id),'规则');unique(b.sources.map(s=>s.id),'来源');unique(b.catalog.categories.map(c=>c.id),'类目');
 for(const s of b.sources){if(!/^https:\/\//.test(s.url)||!s.title||!s.locator||s.freshness_days<=0)throw new Error(`来源 ${s.id} 缺官方位置或有效窗口`);if(s.verified_at&&!dateValid(s.verified_at))throw new Error(`来源 ${s.id} 日期无效`);}
 const expr=(e:any):void=>{if(!e||typeof e!=='object'||Object.keys(e).length!==1)throw new Error('表达式只能含一个注册运算符');const op=Object.keys(e)[0];if(op==='all'||op==='any'){if(!Array.isArray(e[op])||!e[op].length)throw new Error('组合条件不能为空');e[op].forEach(expr);}else if(op==='not')expr(e.not);else if(op==='eq'||op==='in'){if(!Array.isArray(e[op])||e[op].length!==2||typeof e[op][0]!=='string'||(op==='in'&&!Array.isArray(e[op][1])))throw new Error('比较表达式格式错误');}else if(op==='exists'){if(typeof e.exists!=='string')throw new Error('exists 需要字段名');}else throw new Error('未注册运算符 '+op);};
 for(const r of b.rules){
  if(r.detector!=='facts'||!['domestic','wechat'].includes(r.domain))throw new Error(`规则 ${r.id} 的检测器或归属域无效`);
  expr(r.applies_if);expr(r.pass_if);if(r.fail_if)expr(r.fail_if);
  if(!r.sources.length||r.sources.some(id=>!b.sources.some(s=>s.id===id))||!r.evidence_keys.length||!r.strengths.length||!r.counterexample||!r.exceptions)throw new Error(`规则 ${r.id} 缺依据、证据策略、例外或反例`);
  if(['active','reviewed'].includes(r.lifecycle)&&!r.reviewed_by)throw new Error(`规则 ${r.id} 尚无评审记录`);
  if(r.effective_from&&r.effective_to&&r.effective_from>=r.effective_to)throw new Error(`规则 ${r.id} 生效区间无效`);
 }
 for(const c of b.catalog.categories)if(c.rule_ids.some(id=>!b.rules.some(r=>r.id===id)))throw new Error(`类目 ${c.id} 引用了不存在的规则`);
 return true;
}
export async function loadBundle(file:string):Promise<PolicyBundle>{const b=await readJSON<PolicyBundle>(file);validatePolicy(b);for(const s of b.sources){if(!b.fixture&&s.status==='verified'){if(!s.body_ref||!s.sha256)throw new Error(`来源 ${s.id} 缺少可核对正文`);const sourcePath=path.resolve(path.dirname(file),s.body_ref);if(!within(path.dirname(file),sourcePath)||hash(await readFile(sourcePath))!==s.sha256)throw new Error(`来源 ${s.id} 正文摘要不匹配`);}}return b;}
export function activeRules(b:PolicyBundle,date:string):Rule[]{return b.rules.filter(r=>(r.lifecycle==='active'||r.lifecycle==='reviewed')&&(!r.effective_from||r.effective_from<=date)&&(!r.effective_to||r.effective_to>date));}
export const policyDigest=(b:PolicyBundle)=>hash(b);
