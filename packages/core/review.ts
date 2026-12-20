import type {ReviewRecord,Rule,Profile,Evidence,InitialAssessment,Result,Source} from './types.js';
import {originalFacts} from './evidence.js';import {evaluate} from './logic.js';
export function sourceUsable(s:Source,date:string,fixture:boolean){return (!s.fixture||fixture)&&s.status==='verified'&&!!s.sha256&&!!s.verified_at&&Date.parse(s.verified_at)<=Date.parse(date+'T23:59:59+08:00')&&Date.parse(date)-Date.parse(s.verified_at)<=s.freshness_days*86400000&&(!s.effective_from||s.effective_from<=date)&&(!s.effective_to||s.effective_to>date);}
// 与初审独立的入口：从冻结原件重建事实，不信任草案的 result 或 evidence_refs。
export function verify(rule:Rule,proposal:InitialAssessment,profile:Profile,evidence:Evidence[],sources:Source[],build:string|null,date:string,fixture:boolean,digest:string):ReviewRecord{
 if(proposal.input_digest!==digest)throw new Error('旧输入的初审不能覆盖当前轮');
 const raw=originalFacts(rule,profile,evidence,build,date,fixture);const applicable=evaluate(rule.applies_if,raw.facts);let result:Result='unknown';let reason='关键事实待核；请提供与账号、业务和构建匹配的原始材料';
 if(applicable===false){result='not_applicable';reason='重新核对业务范围，现有适用性事实支持排除；范围变化须重审';}
 else if(applicable===true){
  const current=rule.sources.every(id=>{const s=sources.find(x=>x.id===id);return s&&sourceUsable(s,date,fixture);});
  if(!current){reason='来源尚未核验、失鲜、未生效或已失效；不能确认本项满足或违反';}
  else {
   const pass=evaluate(rule.pass_if,raw.facts),fail=rule.fail_if?evaluate(rule.fail_if,raw.facts):'unknown';
   if(pass===true&&fail===true){reason='通过与失败条件冲突，须复核规则及原始证据';}
   else if(raw.refs.length&&pass===true){result='pass';reason='独立读取原始记录，目标、版本、有效期、义务和反例一致，支持通过';}
   else if(raw.refs.length&&fail===true){result='fail';reason='独立读取原始记录，已证实行为与本阶段适用的强制义务冲突';}
  }
 }
 if(raw.issues.length)reason+='。'+raw.issues.join('；');
 const disposition=proposal.result!==result?'return':result==='unknown'?'request_evidence':'accept';
 if(disposition==='return')reason=`退回草案“${proposal.result}”：原始证据只支持“${result}”。`+reason;
 return {id:`R-${rule.id}.${proposal.revision}`,proposal_ref:proposal.id,rule_id:rule.id,disposition,result,reason,raw_evidence_refs:raw.refs,input_digest:digest,component:'independent-verifier/1.3',checked_scope:true};
}
