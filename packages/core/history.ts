import {escapeHTML,hash,mask} from './util.js';
import type {Profile,Report,Evidence} from './types.js';
export function migrateProfile(raw:any):Profile {
 if(raw.schema_version==='1.3')return raw;
 return {...raw,schema_version:'1.3',subject:raw.subject??raw.subject_type??'unknown',facts:{...(raw.facts??{})},regions:raw.regions??['unknown']};
}
export function legacyHTML(report:any):string {
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>历史审查报告</title><style>body{max-width:960px;margin:40px auto;padding:0 20px;font:16px/1.7 system-ui;color:#1a2e3c}aside{background:#fff7e6;padding:18px;border-left:4px solid #815513}pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:18px;background:#f5f7fa}button{padding:10px}</style><h1>历史审查报告</h1><aside>原版本 '+escapeHTML(report.schema_version??'未知')+'：无本版复核记录。以下为历史口径，不能作为当前正式提审信号；本页不补写签发人或复核人。请保留原件，以实际构建和现行规则重新运行完整 gate。</aside><h2>原始结论：'+escapeHTML(report.gate??'未记录')+'</h2><pre>'+escapeHTML(JSON.stringify(report,(key,value)=>/password|token|secret|private.?key|session|raw_user/i.test(key)?'[已脱敏]':/appid/i.test(key)&&typeof value==='string'?mask(value):value,2))+'</pre></html>';
}
export function dispute(report:Report,issue:string,evidence:Evidence[],reason:string){
 const item=report.items.find(i=>i.id===issue||i.rule_id===issue);if(!item)throw new Error('异议事项不属于该报告');
 if(!reason.trim())throw new Error('请填写异议理由及可推翻原判断的事实');
 return {schema_version:'1.3',id:'DISPUTE-'+hash({decision:report.decision.id,item:item.id,evidence,reason}).slice(0,20),decision_ref:report.decision.id,item_ref:item.id,target_hash:report.target.identity_hash,input_digest:report.input_digest,reason,evidence_refs:evidence.map(e=>e.id),evidence_digest:hash(evidence),status:'pending_new_run',next:'异议不直接改写旧结论；将反证与原有材料合并，用 gate --baseline 创建关联的新轮。'};
}
