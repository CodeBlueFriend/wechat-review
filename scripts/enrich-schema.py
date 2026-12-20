import json,pathlib
p=pathlib.Path(__file__).resolve().parent.parent/'schemas/contracts.json';s=json.loads(p.read_text());d=s['$defs'];string={'type':'string','minLength':1};boolean={'type':'boolean'};num={'type':'integer','minimum':0};strings={'type':'array','items':string};sha={'type':'string','pattern':'^[a-f0-9]{64}$'}
ref=lambda x:{'$ref':'#/$defs/'+x}
arr=lambda x:{'type':'array','items':ref(x)}
enum=lambda *x:{'enum':list(x)}
def props(key,**v):d[key]['properties'].update(v)
def obj(ps,req=None):return dict(type='object',properties=ps,required=req or list(ps))
result=enum('pass','fail','unknown','not_applicable','error');gate=enum('BLOCKED','INCOMPLETE','READY_WITH_NOTES','READY_FOR_SUBMISSION','READY_FOR_STAGE','TOOL_ERROR');domain=enum('domestic','wechat')
d['predicate']={'oneOf':[dict(type='object',properties={op:{'type':'array','minItems':1,'items':ref('predicate')}},required=[op],additionalProperties=False) for op in ['all','any']]+[dict(type='object',properties={'not':ref('predicate')},required=['not'],additionalProperties=False)]+[dict(type='object',properties={op:{'type':'array','prefixItems':[string,{} if op=='eq' else {'type':'array'}],'minItems':2,'maxItems':2}},required=[op],additionalProperties=False) for op in ['eq','in']]+[dict(type='object',properties={'exists':string},required=['exists'],additionalProperties=False)]}
props('profile',name=string,version=string,description={'type':'string'})
props('source',id=string,title=string,url={'type':'string','pattern':'^https://'},publisher=string,locator=string,status=enum('verified','pending','unavailable'),freshness_days={'type':'integer','minimum':1},sha256=sha,fixture=boolean,body_ref=string,verified_at=string,effective_from=string,effective_to=string)
props('rule',id=string,revision={'type':'integer','minimum':1},domain=domain,title=string,lifecycle=enum('draft','reviewed','active','superseded','retired'),mandatory=boolean,severity=enum('high','medium','low'),detector={'const':'facts'},stages={'type':'array','minItems':1,'items':enum('idea','submit','launch','operation')},applies_if=ref('predicate'),pass_if=ref('predicate'),fail_if=ref('predicate'),sources={'type':'array','minItems':1,'items':string},evidence_keys={'type':'array','minItems':1,'items':string},strengths={'type':'array','minItems':1,'items':enum('official_record','account_snapshot','runtime_observed','owner_attested')},owner_roles=strings,remedy=string,verification=string,feature=string,exceptions=string,counterexample=string)
d['category']=obj(dict(id=string,path={'type':'array','minItems':1,'items':string},kind=string,subjects=strings,status=enum('open','conditional','directed','closed','unknown'),mapping=enum('reviewed','partial','unmapped'),rule_ids=strings,source_id=string))
props('catalog',id=string,complete=boolean,scope=string,categories=arr('category'))
d['bundle']=obj(dict(schema_version={'const':'1.3'},version=string,fixture=boolean,sources=arr('source'),rules=arr('rule'),catalog=ref('catalog')))
for n in ['initial_assessment','review_record']:
 for k in ['id','rule_id','reason','input_digest','component']:props(n,**{k:string})
 props(n,result=result)
props('initial_assessment',item_id=string,revision={'type':'integer','minimum':1},evidence_refs=strings,component={'const':'assessor/1.3'})
props('review_record',proposal_ref=string,disposition=enum('accept','return','request_evidence','dismiss'),raw_evidence_refs=strings,checked_scope=boolean,component={'const':'independent-verifier/1.3'})
props('review_run',scope=strings,input_digest=sha,method=string)
props('final_decision',id=string,issued_by={'const':'coordinator'},publication_state=enum('draft','issued'),input_digest=sha,review_refs=strings,domestic_gate=gate,wechat_gate=gate,gate=gate,issued_at=string)
props('action',id=string,decision_ref=string,item_refs=strings,review_refs=strings,plan_kind=enum('required_change','evidence_request','optional_improvement','no_action'),owner_roles=strings,title=string,steps=strings,acceptance=strings,codex_task=string,workflow_status=enum('open','done_pending_recheck'))
d['location']=obj(dict(path=string,line={'type':'integer','minimum':1},column={'type':'integer','minimum':1},layer=enum('source','artifact','backend')))
d['item']=obj(dict(id=string,rule_id=string,rule_revision={'type':'integer','minimum':1},domain=domain,title=string,result=result,record_type=enum('compliance_finding','verification_task','satisfied','excluded'),reason=string,source_refs=arr('source'),evidence_refs=strings,review_ref=string,fingerprint=sha,feature=string,mandatory=boolean,owner_roles=strings,target={'type':'object'},mode=string,exceptions=string));d['item']['properties']['location']=ref('location')
d['collection']=obj(dict(kind=string,appids=strings,build={'type':['string','null']},manifest={'type':'array'},locations=arr('location'),signals=strings,diagnostics={'type':'array'},coverage={'type':'object'}))
props('report',fixture=boolean,run_id=string,input_digest=sha,gate=gate,exit_code=enum(0,1,2,3),plan_status=enum('ready','error','pending'),review_mode=enum('full','partial'),items=arr('item'),findings=arr('item'),tasks=arr('item'),collection=ref('collection'),domestic=obj({'gate':gate}),wechat=obj({'gate':gate}))
p.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
