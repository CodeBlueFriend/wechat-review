import type {Evidence,Profile,Rule,Facts} from './types.js';
import {dateValid} from './util.js';
export function evidenceIssue(e:Evidence,profile:Profile,build:string|null,date:string,fixture:boolean):string|null{
 if(e.fixture&&!fixture)return '模拟材料不可用于真实审查';
 if(!profile.appid||e.appid!==profile.appid)return 'AppID 不匹配';
 if(e.stage!=='all'&&e.stage!==profile.stage)return '阶段不匹配';
 if(!dateValid(e.collected_at)||Date.parse(e.collected_at)>Date.parse(date+'T23:59:59+08:00'))return '采集时间无效或在未来';
 if(e.valid_until&&!dateValid(e.valid_until))return '有效期格式无效';
 if(e.valid_until&&Date.parse(e.valid_until)<Date.parse(date))return '材料已过期';
 if(e.persistent){if(e.strength!=='official_record'||!e.valid_until)return '跨构建材料必须是有有效期的正式记录';}
 else if(!build||e.build!==build)return '材料未绑定本次构建';
 if(e.strength!=='owner_attested'&&!e.verified_by)return '尚无核验人或核验组件记录';
 if(e.key==='account.category_status'&&!e.scope_complete)return '账号审批快照范围不完整';
 if(!e.reference)return '缺少脱敏原始资料引用';return null;
}
export function originalFacts(rule:Rule,profile:Profile,evidence:Evidence[],build:string|null,date:string,fixture:boolean):{facts:Facts;refs:string[];issues:string[]}{
 const facts:Facts={...(profile.facts??{}),'target.kind':profile.kind,'target.stage':profile.stage};const refs:string[]=[];const issues:string[]=[];
 // 业务声明只用于适用性；义务满足与否必须重新读取受约束的原始证据。
 for(const key of rule.evidence_keys){facts[key]='unknown';const candidates=evidence.filter(e=>e.key===key&&e.feature===rule.feature);const valid=candidates.filter(e=>{const issue=evidenceIssue(e,profile,build,date,fixture);if(issue)issues.push(`${e.id}：${issue}`);return !issue&&rule.strengths.includes(e.strength);});
  const values=new Set(valid.map(e=>JSON.stringify(e.value)));
  if(values.size===1){facts[key]=valid[0].value;refs.push(...valid.map(e=>e.id));}else if(values.size>1){issues.push(`${key}：有效证据互相冲突`);refs.push(...valid.map(e=>e.id));}
 }
 return {facts,refs,issues};
}
