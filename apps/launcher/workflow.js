// 工作台交互状态独立于已签发报告；离线报告不调用本机 API。
let workspaceTasks=[];
let taskDrafts=new Map();
let importedRuns=new Set();
let taskRole='全部';
let taskStatus='all';
let historyQuery='';
let workspaceWarnings=[];
let localMaintenance=null;
let maintenanceLoading=false;
let maintenanceError='';
let preparation=null;
let preparationStale=false;
let scanProgress={stage:'idle',busy:false,id:''};
let progressTimer;
const taskStatusNames={open:'未开始',in_progress:'处理中',waiting:'等待材料',ready_for_recheck:'待重新核验'};
const progressStages=[['prepare','检查输入'],['collect','读取项目'],['assess','规则与原件核验'],['publish','保存本轮结果']];
const sameTarget=(a,b)=>a.run_id===b.run_id||(a.target.appid_masked!=='未提供'&&b.target.appid_masked!=='未提供'&&a.fixture===b.fixture&&importedRuns.has(a.run_id)===importedRuns.has(b.run_id)&&a.target.identity_hash===b.target.identity_hash&&a.target.stage===b.target.stage);
const currentTask=(r,id)=>taskDrafts.get(r.run_id+':'+id)||workspaceTasks.find(t=>t.run_id===r.run_id&&t.action_id===id&&t.input_digest===r.input_digest)||{status:'open',note:''};
function workspacePipeline(r){
 const steps=[['new','准备输入','源码、构建与业务'],['report','初审与复核','保留事实和缺口'],['tasks','整改与补证','按责任人推进'],['new','重新核验','新构建与新证据'],['report','提审交接','保留本轮正式结论']];
 const active=!r||page==='new'?0:page==='tasks'||page==='evidence'?2:r&&['READY_FOR_SUBMISSION','READY_FOR_STAGE','READY_WITH_NOTES'].includes(r.gate)?4:1;
 return '<nav class="workflow-rail" aria-label="审查全流程">'+steps.map(([destination,label,hint],index)=>'<button type="button" '+(index===3?'data-action="recheck"':'data-page="'+destination+'"')+' '+(index===active?'aria-current="step"':'')+'><span class="step-number">'+(index+1)+'</span><span><strong>'+label+'</strong><small>'+hint+'</small></span></button>').join('')+'</nav>';
}
function workspaceHomeView(){
 const real=reports.filter(r=>!r.fixture&&!importedRuns.has(r.run_id));
 const latest=real.at(-1);
 return '<section class="workdesk"><div><span class="desk-label">微审 / 本地审查工作区</span><h1>把合规问题看清楚。</h1><p>从第一份代码到提审交接，每一步都有依据，也有下一步。</p><div class="button-row">'+button(icon('new')+' 检查本地项目','new','primary')+button(icon('play')+' 体验示例报告','demo','secondary')+'</div></div><aside><span class="desk-label">当前工作</span><strong>'+e(latest?latest.target.name:'开始你的第一次审查')+'</strong><p>'+e(latest?latest.first_action:'先选项目。不必等所有材料准备好，程序会列出需要补齐的事实。')+'</p>'+(latest?'<button class="text-button" data-snapshot="'+reports.indexOf(latest)+'" data-open-report="true">继续查看本地报告 '+icon('arrow')+'</button>':'<span class="desk-local">'+icon('lock')+' 不执行项目脚本，材料留在本机</span>')+'</aside></section>'+workspacePipeline(latest)+
 '<div class="home-workgrid"><section class="panel recent-panel"><div class="panel-heading"><div><h2>最近的真实审查</h2><p>从本地签发记录恢复，不包含虚构示例</p></div><span class="pill">'+real.length+' 轮</span></div>'+(real.length?'<div class="recent-list">'+real.slice(-5).reverse().map(r=>'<button class="recent-row" data-snapshot="'+reports.indexOf(r)+'" data-open-report="true"><span class="file-icon">'+icon('report')+'</span><span><strong>'+e(r.target.name)+'</strong><small>'+e(stageNames[r.target.stage]||r.target.stage)+' / '+e(r.evaluation_date)+' / '+e(r.target.appid_masked)+'</small></span>'+gateTag(r.gate)+icon('chevron')+'</button>').join('')+'</div>':'<div class="recent-empty"><span class="empty-illustration">'+icon('report')+'</span><h3>还没有项目审查记录</h3><p>运行检查后，本地记录会在刷新和重新启动时恢复。</p>'+button('开始第一次检查','new','text-button')+'</div>')+'</section><section class="panel getting-started" id="getting-started"><div class="panel-heading"><div><h2>从这里继续</h2><p>按你现在的工作选择入口</p></div></div><div class="journey-links"><button data-page="new"><span>'+icon('folder')+'</span><div><strong>准备审查输入</strong><small>已有项目，或先记录一个业务想法</small></div>'+icon('chevron')+'</button><button data-page="tasks"><span>'+icon('check')+'</span><div><strong>推进整改和补证</strong><small>记录处理状态，再用新证据核验</small></div>'+icon('chevron')+'</button><button data-page="history"><span>'+icon('history')+'</span><div><strong>查看历史与复查</strong><small>按项目区分每一轮决定</small></div>'+icon('chevron')+'</button><button data-page="settings"><span>'+icon('settings')+'</span><div><strong>检查本地规则状态</strong><small>看清已覆盖范围和待核来源</small></div>'+icon('chevron')+'</button></div></section></div>'+
 '<section class="workspace-principles"><span>'+icon('evidence')+' 确认问题和缺证分开</span><span>'+icon('history')+' 旧结论保留，新一轮复验</span><span>'+icon('shield')+' 人工进度不改变审核结论</span></section>'+footer();
}
function tasksView(r){
 if(!r)return emptyView();
 const canEdit=!importedRuns.has(r.run_id)&&(!!payload.launcher||r.fixture);
 const source=r.actions.filter(a=>a.plan_kind!=='no_action');
 const tasks=source.filter(a=>(taskRole==='全部'||a.owner_roles.includes(taskRole))&&(taskStatus==='all'||currentTask(r,a.id).status===taskStatus));
 return head('行动队列','按负责人推进处理。只有新的审查结果才能验证问题已经解决。',button('导出全部交接任务','export','secondary')+button('带新材料重新检查','recheck','primary'))+
 '<div class="context-bar"><span>当前项目 <strong>'+e(r.target.name)+'</strong></span><span>'+e(r.target.appid_masked)+' / '+e(stageNames[r.target.stage]||r.target.stage)+'</span></div><div class="notice compact">'+icon('info')+(r.fixture?'这是虚构示例，任务状态只在本页体验。':importedRuns.has(r.run_id)?'这是导入报告，仅供查看；请重新检查后建立真实任务记录。':!payload.launcher?'离线报告可以查看和复制任务；在本机工作台恢复记录后可保存处理进度。':'任务进度单独保存在本机，不改写报告、证据或正式决定。')+'</div>'+workspacePipeline(r)+
 '<div class="task-summary-strip">'+Object.entries(taskStatusNames).map(([key,label])=>'<button data-task-status="'+key+'" aria-pressed="'+(taskStatus===key)+'"><strong>'+source.filter(a=>currentTask(r,a.id).status===key).length+'</strong><span>'+label+'</span></button>').join('')+'</div>'+
 '<div class="task-toolbar"><div class="filters" role="group" aria-label="按任务负责人筛选">'+['全部','开发','产品','测试','运营'].map(value=>'<button data-task-role="'+value+'" class="filter '+(taskRole===value?'active':'')+'" aria-pressed="'+(taskRole===value)+'">'+value+'</button>').join('')+'</div><label>处理状态 <select id="task-status"><option value="all">全部状态</option>'+Object.entries(taskStatusNames).map(([value,label])=>'<option value="'+value+'" '+(taskStatus===value?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
 (tasks.length?'<div class="task-list">'+tasks.map(a=>{const saved=currentTask(r,a.id);return '<details class="work-task" open data-task-id="'+e(a.id)+'"><summary><span class="task-kind">'+e(a.plan_kind==='required_change'?'整改':'补证')+'</span><span><strong>'+e(a.title)+'</strong><small>'+e(a.owner_roles.join(' / '))+' · '+e(a.item_refs.join('、'))+'</small></span><span class="work-state">'+e(taskStatusNames[saved.status])+'</span></summary><div class="work-task-body"><div><h3>处理与验收</h3><ol>'+a.steps.map(s=>'<li>'+e(s)+'</li>').join('')+'</ol><p class="acceptance"><strong>复验时看什么</strong><br>'+e(a.acceptance.join('；'))+'</p><div class="button-row"><button data-copy="'+e(a.id)+'" class="secondary">复制交接任务</button><button data-toggle="'+e(a.id)+'" class="text-button">展开任务文本</button></div><textarea id="task-'+e(a.id)+'" aria-label="可手动复制的任务文本" readonly hidden>'+e(a.codex_task)+'</textarea></div><section class="work-note"><label for="state-'+e(a.id)+'">本机处理进度</label><select id="state-'+e(a.id)+'" data-task-draft="'+e(a.id)+'" '+(!canEdit?'disabled':'')+'>'+Object.entries(taskStatusNames).map(([value,label])=>'<option value="'+value+'" '+(saved.status===value?'selected':'')+'>'+label+'</option>').join('')+'</select><label for="note-'+e(a.id)+'">处理备注</label><textarea id="note-'+e(a.id)+'" data-task-draft="'+e(a.id)+'" '+(!canEdit?'disabled':'')+' maxlength="2000" placeholder="例如：已联系运营补充完整类目截图；不要填写密码或密钥。">'+e(saved.note)+'</textarea><button data-save-task="'+e(a.id)+'" class="primary" '+(!canEdit?'disabled':'')+'>保存处理进度</button><small>“待重新核验”表示材料已备好，不表示原问题已关闭。</small></section></div></details>';}).join('')+'</div>':'<section class="panel empty"><h2>没有匹配的处理任务</h2><p>可调整角色或处理状态；项目结论保持不变。</p><button data-task-status="all">显示全部处理状态</button></section>')+
 (r.gaps.length?'<section class="panel scope-tasks"><h2>还需补齐的审查范围</h2>'+r.gaps.map(g=>'<div><span class="tag unknown">'+e(g.owner_role)+'</span><strong>'+e(g.reason)+'</strong><p>'+e(g.steps)+'</p></div>').join('')+'</section>':'')+footer();
}
function workspaceHistoryView(r){
 const matches=reports.map((report,index)=>({report,index})).filter(({report})=>!historyQuery||(report.target.name+' '+report.target.appid_masked+' '+report.gate+' '+report.evaluation_date).toLowerCase().includes(historyQuery.toLowerCase())).reverse();
 return head('复查记录','不同项目分别保留。历史结论只说明当时的构建、规则和证据。',payload.launcher?button('打开本地报告 JSON','open-report','secondary')+button('发起新的审查','new','primary'):'')+(r?snapshots():'')+
 '<section class="panel history-panel"><div class="panel-heading"><div><h2>本地审查轮次</h2><p>真实记录、虚构示例和导入报告始终标明来源</p></div><label class="history-search-label"><span class="sr-only">搜索历史记录</span><input id="history-search" type="search" value="'+e(historyQuery)+'" placeholder="搜索项目、账号或结论"></label></div>'+
 (matches.length?'<div class="history-list">'+matches.map(({report:i,index})=>'<button class="history-record '+(index===selected?'selected':'')+'" data-snapshot="'+index+'" data-open-report="true"><span class="history-record-date">'+e(i.evaluation_date)+'<small>'+e(stageNames[i.target.stage]||i.target.stage)+'</small></span><span><strong>'+e(i.target.name)+'</strong><small>'+e(i.target.appid_masked)+' / '+e(i.target.version)+' / '+e(i.review_mode==='partial'?'局部复查':'全量核验')+'</small></span><span class="pill '+(i.fixture?'demo':'')+'">'+(importedRuns.has(i.run_id)?'导入只读':i.fixture?'虚构示例':'本地记录')+'</span>'+gateTag(i.gate)+'</button>').join('')+'</div>':'<div class="history-empty">'+(historyQuery?'没有匹配记录，请换一个关键词。':'还没有本地记录。可以发起检查，或打开已有报告只读查看。')+'</div>')+'</section>'+
 (r?'<section class="panel"><div class="panel-heading"><div><h2>所选轮次与上一轮的差异</h2><p>'+e(r.target.name)+' / '+e(r.decision.id)+'</p></div>'+button('用新材料复查','recheck','secondary')+'</div>'+(r.delta.length?'<div class="table-wrap"><table><thead><tr><th>事项</th><th>变化</th><th>依据</th></tr></thead><tbody>'+r.delta.map(d=>'<tr><td>'+e(d.item_id)+'</td><td>'+e(d.status)+'</td><td>'+e(d.reason)+'</td></tr>').join('')+'</tbody></table></div>':'<p>本轮尚无可对比的上一轮。跨账号、跨阶段的报告不能作为修复证明。</p>')+'</section>':'')+footer();
}
function maintenanceView(){
 if(!payload.launcher){const r=reports[selected];return r?settingsView(r):emptyView();}
 return head('规则维护','本地规则、官方来源和能力边界集中查看。读取状态不会联网更新。',button(maintenanceLoading?'正在读取…':'刷新本地状态','maintenance','secondary'))+
 (maintenanceError?'<div class="error-summary" role="alert"><h2>状态读取未完成</h2><p>'+e(maintenanceError)+'</p>'+button('重试读取','maintenance')+'</div>':'')+
 (!localMaintenance?'<section class="panel empty"><h2>'+(maintenanceLoading?'正在读取本地基线…':'先读取本地规则状态')+'</h2><p>确认规则包、类目覆盖及来源记录；不依赖某一轮报告。</p>'+button('读取本地规则状态','maintenance','primary')+'</section>':
 (localMaintenance.active_error?'<div class="error-summary"><h2>本机激活记录需要检查</h2><p>'+e(localMaintenance.active_error)+'</p></div>':'')+'<div class="notice compact">'+icon('info')+e(localMaintenance.scope)+'</div><div class="maintenance-grid"><section class="panel"><h2>本地基线</h2><dl class="state-definition"><dt>程序版本</dt><dd>'+e(localMaintenance.doctor.engine)+'</dd><dt>规则包</dt><dd>'+e(localMaintenance.doctor.policy_version)+'</dd><dt>基线类目完整性</dt><dd>'+e(localMaintenance.doctor.catalog_complete?'已声明完整':'尚未完成')+'</dd><dt>系统定时任务</dt><dd>'+e(localMaintenance.doctor.scheduler_installed?'已安装':'未安装')+'</dd><dt>最近候选采集</dt><dd>'+e(localMaintenance.doctor.last_update?.checked_at||'尚无本机采集记录')+'</dd></dl></section><section class="panel"><h2>目录覆盖</h2><p>分母未知时不显示虚假的完成百分比。</p><dl class="state-definition"><dt>官方分母</dt><dd>'+e(localMaintenance.coverage.denominator??'未知')+'</dd><dt>已导入叶子</dt><dd>'+e(localMaintenance.coverage.imported_leaves)+'</dd><dt>已审定映射</dt><dd>'+e(localMaintenance.coverage.reviewed)+'</dd><dt>未映射</dt><dd>'+e(localMaintenance.coverage.unmapped)+'</dd></dl></section></div><section class="panel"><h2>来源登记</h2><p>已登记与已核验分开；历史核验日期不代表今天仍然有效。</p><div class="table-wrap"><table><thead><tr><th>来源</th><th>登记状态</th><th>核验日期</th><th>复核窗口</th></tr></thead><tbody>'+localMaintenance.sources.map(s=>'<tr><td><strong>'+e(s.id)+'</strong> '+e(s.title)+'</td><td>'+e({verified:'有历史核验记录',pending:'待核验',unavailable:'当前不可用'}[s.status]||s.status)+'</td><td>'+e(s.verified_at||'未核验')+'</td><td>'+e(s.freshness_days)+' 天</td></tr>').join('')+'</tbody></table></div></section><section class="panel"><h2>更新与发布流程</h2><ol class="maintenance-steps"><li>显式联网采集，保留官方原文和摘要。</li><li>对变化的条款、适用条件和反例进行复核。</li><li>验证候选包，审批后激活，再生成新的规则锁。</li><li>用新规则和匹配证据重新检查项目；旧报告不改写。</li></ol><details><summary>查看维护命令</summary><pre class="code">wx-review rules propose-update --online --scope daily\nwx-review rules validate --bundle reviewed.json\nwx-review rules activate --candidate reviewed.json\nwx-review rules refresh-lock --out policy.lock.json</pre></details></section>')+footer();
}
function preparationView(){
 if(!preparation)return '';
 return '<section class="preparation-panel"><div><h3>输入准备情况</h3><span class="pill">'+(preparationStale?'输入已变更，请重新检查':preparation.errors.length?'需要修正输入':'可以开始初检')+'</span></div><p>这是输入检查，不是合规结论。</p><ul>'+preparation.checks.map(check=>'<li><span class="check-symbol '+check.status+'">'+icon(check.status==='ready'?'check':'info')+'</span><span><strong>'+e({root:'项目目录',artifact:'待审产物',profile:'业务画像',evidence:'脱敏证据',lock:'规则锁',baseline:'复查基线'}[check.label]||check.label)+'</strong><small>'+e(check.detail)+'</small></span></li>').join('')+'</ul></section>';
}
function progressView(){
 const active=Math.max(0,progressStages.findIndex(([stage])=>stage===scanProgress.stage));
 return '<div class="scan-progress" aria-label="本轮检查进度"><ol>'+progressStages.map(([stage,label],i)=>'<li class="'+(i<active?'done':i===active?'current':'')+'" '+(i===active?'aria-current="step"':'')+'><span>'+(i<active?icon('check'):i+1)+'</span>'+label+'</li>').join('')+'</ol><p>显示程序实际阶段，不估算完成百分比。取消后仍保留已完成的历史记录。</p></div>';
}
function showInputErrors(fields,message){
 const status=document.getElementById('scan-status');if(!status){toast(message);return;}
 status.className='error';status.innerHTML='<section class="error-summary" tabindex="-1" role="alert"><h2>请先修正这些输入</h2>'+(fields?.length?'<ul>'+fields.map(f=>'<li><a href="#'+e(f.field)+'" data-error-field="'+e(f.field)+'">'+e(f.message)+'</a></li>').join('')+'</ul>':'<p>'+e(message)+'</p>')+'</section>';
 for(const field of fields||[]){const input=document.getElementById(field.field);if(input){input.setAttribute('aria-invalid','true');const note=document.createElement('small');note.className='field-error';note.id='error-'+field.field;note.textContent=field.message;input.closest('.field')?.append(note);input.setAttribute('aria-describedby',note.id);}}
 document.title='输入错误 · 微审';status.querySelector('.error-summary')?.focus();
}
function materialText(r){return '# '+r.target.name+' · 补证清单\n\n本轮 '+r.decision.id+'\n构建 '+(r.target.build||'尚未提供')+'\n\n'+r.actions.filter(a=>a.plan_kind==='evidence_request').map(a=>'## '+a.title+'\n负责人：'+a.owner_roles.join('、')+'\n'+a.steps.join('\n')+'\n复验：'+a.acceptance.join('；')).join('\n\n')+'\n\n'+r.gaps.map(g=>'## '+g.reason+'\n负责人：'+g.owner_role+'\n'+g.steps).join('\n\n')+'\n\n材料须匹配真实账号、构建、采集日期和核验人。不要在共享材料中填写密码或密钥。';}
async function loadWorkspace(){
 if(!payload.launcher)return;
 try {const data=await api('/api/session',{});const current=reports[selected]?.run_id;for(const local of data.reports)importedRuns.delete(local.run_id);const retained=reports.filter(r=>r.fixture||importedRuns.has(r.run_id));reports=[...data.reports,...retained.filter(r=>!data.reports.some(real=>real.run_id===r.run_id))];selected=Math.max(0,reports.findIndex(r=>r.run_id===current));if(!current)selected=Math.max(0,data.reports.length-1);for(const [id,file]of Object.entries(data.report_paths))reportPaths.set(id,file);workspaceTasks=data.tasks;workspaceWarnings=data.warnings;render();}
 catch(error){workspaceWarnings=['本地记录尚未恢复：'+error.message];render();}
}
async function loadMaintenance(){
 if(maintenanceLoading)return;maintenanceLoading=true;maintenanceError='';if(page==='settings')render();
 try {localMaintenance=await api('/api/maintenance',{});}catch(error){maintenanceError=error.message;}finally{maintenanceLoading=false;if(page==='settings')render();}
}
function startProgress(version){
 clearInterval(progressTimer);
 progressTimer=setInterval(async()=>{
  try {const value=await api('/api/progress',{});if(!busy||version!==requestVersion)return;const changed=scanProgress.stage!==value.stage;scanProgress=value;if(changed&&page==='new'){const target=document.getElementById('live-progress');if(target)target.innerHTML=progressView();}}catch{}
 },450);
}
function stopProgress(){clearInterval(progressTimer);}
function saveTaskDraft(id){const r=reports[selected];if(!r)return;const status=document.getElementById('state-'+id);const note=document.getElementById('note-'+id);taskDrafts.set(r.run_id+':'+id,{status:status?.value||'open',note:note?.value||''});}
document.addEventListener('click',async event=>{
 const errorLink=event.target.closest('[data-error-field]');if(errorLink){event.preventDefault();const input=document.getElementById(errorLink.dataset.errorField);if(input){input.closest('.advanced-form')?.setAttribute('open','');input.focus();input.scrollIntoView({block:'center'});}return;}
 const b=event.target.closest('button');if(!b)return;
 if(b.dataset.taskRole){taskRole=b.dataset.taskRole;render();return;}
 if(b.dataset.taskStatus){taskStatus=b.dataset.taskStatus;render();return;}
 if(b.dataset.saveTask){const r=reports[selected];const id=b.dataset.saveTask;saveTaskDraft(id);const draft=currentTask(r,id);b.disabled=true;try {if(!r.fixture){const result=await api('/api/tasks/save',{run_id:r.run_id,action_id:id,status:draft.status,note:draft.note});workspaceTasks=workspaceTasks.filter(t=>!(t.run_id===r.run_id&&t.action_id===id)).concat(result.item);}toast(r.fixture?'示例进度已暂存，本轮合规结论未改变':'处理进度已保存；请重新核验后确认结果');render();}catch(error){toast(error.message);b.disabled=false;}return;}
 if(b.dataset.template){try {if(!payload.launcher){toast('请在本机工作台下载模板，或使用仓库 templates 目录。');return;}const data=await api('/api/template',{kind:b.dataset.template});download(data.name,JSON.stringify(data.value,null,2),'application/json');toast('模板已下载，请填写真实信息后重新选择文件。');}catch(error){toast(error.message);}return;}
 if(b.dataset.action==='maintenance')await loadMaintenance();
 if(b.dataset.action==='prepare'){saveForm();b.disabled=true;try {preparation=await api('/api/prepare',formValues);preparationStale=false;render();if(preparation.errors.length)showInputErrors(preparation.errors,preparation.errors[0].message);}catch(error){showInputErrors([],error.message);}finally{b.disabled=false;}return;}
 if(b.dataset.action==='open-report'){try {const selectedFile=await api('/api/choose',{kind:'file'});if(!selectedFile.path)return;const {report}=await api('/api/report/open',{path:selectedFile.path});const exists=reports.findIndex(r=>r.run_id===report.run_id);if(exists<0){reports.push(report);importedRuns.add(report.run_id);reportPaths.set(report.run_id,selectedFile.path);selected=reports.length-1;}else selected=exists;resetFilters();navigate('report');toast('已打开报告原件；没有重新签发或修改历史结论。');}catch(error){toast(error.message);}return;}
});
document.addEventListener('input',event=>{
 if(event.target.dataset.taskDraft)saveTaskDraft(event.target.dataset.taskDraft);
 if(event.target.closest('#scan-form'))preparationStale=true;
 if(event.target.id==='history-search'){historyQuery=event.target.value;const position=event.target.selectionStart;render();const input=document.getElementById('history-search');input.focus();input.setSelectionRange(position,position);}
});
document.addEventListener('change',event=>{
 if(event.target.dataset.taskDraft)saveTaskDraft(event.target.dataset.taskDraft);
 if(event.target.id==='task-status'){taskStatus=event.target.value;render();}
 if(event.target.id==='stage'){saveForm();render();}
});
