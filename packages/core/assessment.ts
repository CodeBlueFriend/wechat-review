import type {InitialAssessment,Rule,Profile,Evidence,Result} from './types.js';
import {evaluate} from './logic.js';import {originalFacts} from './evidence.js';
export function assess(rule:Rule,profile:Profile,evidence:Evidence[],build:string|null,date:string,fixture:boolean,digest:string,revision=1):InitialAssessment{
 const raw=originalFacts(rule,profile,evidence,build,date,fixture);const applicability=evaluate(rule.applies_if,raw.facts);let result:Result='unknown';
 if(applicability===false)result='not_applicable';else if(applicability===true){if(evaluate(rule.pass_if,raw.facts)===true)result='pass';else if(rule.fail_if&&evaluate(rule.fail_if,raw.facts)===true)result='fail';}
 return {id:`P-${rule.id}.${revision}`,item_id:`I-${rule.id}`,revision,rule_id:rule.id,result,reason:result==='unknown'?'适用条件或必需事实未明；资料缺失不证明违规':result==='not_applicable'?'已提供业务事实排除本义务':result==='fail'?'可信证据与具体义务冲突':'有效证据支持本项义务已满足',evidence_refs:raw.refs,input_digest:digest,component:'assessor/1.3'};
}
