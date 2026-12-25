import type {Action,Report,Rule,Delta} from '../core/types.js';
export function makeActions(report:Report,rules:Rule[]):Action[]{
 if(report.decision.publication_state!=='issued')throw new Error('方案仅能引用已签发决定');
 return report.items.map(item=>{const rule=rules.find(r=>r.id===item.rule_id)!;const kind=item.result==='fail'?'required_change':item.result==='unknown'||item.result==='error'?'evidence_request':'no_action';
 const steps=kind==='required_change'?[rule.remedy,'保留本轮允许的其他业务行为；在隔离测试环境复验并绑定新构建。']:kind==='evidence_request'?[rule.remedy,`待核事实：${rule.evidence_keys.join('、')}`, '提供脱敏原始材料、AppID 范围、采集时间、有效期及核验记录；暂不确定可保留待核。']:['无需整改；业务、材料或规则变化后重新核验。'];
 const acceptance=[rule.verification,'使用本轮锁定规则与新证据重新运行全量 gate；标为已处理不能替代复验。'];
 return {id:'A-'+item.id,decision_ref:report.decision.id,item_refs:[item.id],review_refs:[item.review_ref],plan_kind:kind,owner_roles:item.owner_roles,title:item.title,steps,acceptance,codex_task:[`目标：${report.target.name} / ${report.target.appid_masked} / ${report.target.version}`,`正式决定：${report.decision.id}；事项：${item.id}`,`范围：${item.feature}；阶段：${report.target.stage}；结果：${item.result}`,`依据：${item.source_refs.map(s=>s.title+' '+s.locator+' '+s.url).join('；')}`,`原始证据引用：${item.evidence_refs.join('、')||'缺失，须补证'}`,`定位：${item.location?item.location.layer+' '+item.location.path+':'+item.location.line:'后台材料或实际业务场景；源码映射未提供'}`,...steps.map(x=>'行动：'+x),...acceptance.map(x=>'验收：'+x)].join('\n'),workflow_status:'open'};
 });
}
export function compare(previous:any,current:Report):Delta[]{
 if(previous.schema_version!=='1.3')return [{item_id:'legacy',status:'历史分类待重评',reason:'原件保留历史口径；无本版复核记录。无条款技术阻断不能记为业务已修复。'}];
 if(previous.target.identity_hash!==current.target.identity_hash||previous.target.stage!==current.target.stage)return [{item_id:'target',status:'无法比较',reason:'目标身份或审查阶段不同，不继承历史状态'}];
 const changes:Delta[]=[];
 for(const item of current.items){const old=previous.items.find((x:any)=>x.fingerprint===item.fingerprint);let status='无变化';let reason='同一义务的新一轮复核';
 if(!old){status=item.result==='fail'?'新发现':'新增核验';}
 else if(old.result==='fail'&&item.result==='pass'){status='已验证解决';reason='本轮有效证据及独立复核支持通过';}
 else if((old.result==='unknown'||old.result==='error')&&item.result==='pass'){status='补证已核验';reason='本轮补充证据及独立复核支持本项义务已满足；不记为代码修复';}
 else if(old.result==='fail'&&item.result==='not_applicable'){status='已核实不再适用';reason='业务适用范围发生变化；不记为代码修复';}
 else if((old.result==='unknown'||old.result==='error')&&item.result==='not_applicable'){status='已核实不再适用';reason='本轮补充适用性证据经独立复核，支持排除本项义务；不记为代码修复';}
 else if(old.result!=='fail'&&item.result==='fail'){status='再次出现';}
 else if(item.result==='unknown'){status='无法验证';reason='材料缺失、失效、来源变化或必需事实仍未明确';}
 else if(item.result==='error'){status='无法验证';reason='本轮核验发生错误，不能确认义务已满足或原问题已解决';}
 else if(item.result==='fail'){status='仍存在';}
 if(old&&old.rule_revision!==item.rule_revision)reason='规则版本变化；'+reason;
 changes.push({item_id:item.id,status,reason});}
 for(const old of previous.items)if(!current.items.some(x=>x.fingerprint===old.fingerprint))changes.push({item_id:old.id,status:'无法验证',reason:'本轮未覆盖旧义务，文件或检测器消失不证明问题已修复'});
 return changes;
}
export function handoff(report:Report,filter:{issue?:string;role?:string}={}):string{if(report.schema_version!=='1.3')return '历史报告：无本版复核记录。请保留原件并重新运行当前版本 gate 后导出行动任务。';return [`# ${report.target.name} · ${report.fixture?'虚构示例':'本地审查'}`,`正式决定 ${report.decision.id} · 全项目 ${report.gate}`, ...report.actions.filter(a=>(!filter.issue||a.item_refs.includes(filter.issue)||a.id===filter.issue)&&(!filter.role||a.owner_roles.includes(filter.role))).filter(a=>a.plan_kind!=='no_action').map(a=>'\n## '+a.title+'\n\n'+a.codex_task),...report.gaps.map(g=>'\n待补范围：'+g.reason+'\n'+g.steps)].join('\n\n');}
