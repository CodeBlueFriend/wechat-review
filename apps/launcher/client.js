'use strict';
const payload = JSON.parse(document.getElementById('review-data').textContent);
let reports = payload.reports;
let selected = 0;
let page = reports.length ? 'report' : 'home';
let role = '全部';
let statusFilter = 'all';
let issueQuery = '';
let busy = false;
let scanController;
let requestVersion = 0;
let demoLoading = false;
let formValues = {};
let advancedOpen = false;
let lastFocus;
const names = {home:'工作台',report:'审查报告',new:'发起审查',evidence:'材料与证据',history:'复查记录',coverage:'类目与规则',settings:'规则维护'};
const labels = {BLOCKED:'建议先整改',INCOMPLETE:'还需补充核验',READY_FOR_SUBMISSION:'本次提审范围已就绪',READY_FOR_STAGE:'本阶段已就绪',READY_WITH_NOTES:'已就绪，含阶段提示',TOOL_ERROR:'本次检查未完成'};
const results = {fail:'确认问题',unknown:'待核验',pass:'已满足',not_applicable:'不适用',error:'取证未完成'};
const stageNames = {idea:'立项预判',submit:'代码提审',launch:'准备上线',operation:'运营变更'};
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => {
 const paths = {
  home:'M3 10 12 3l9 7 M5 9v12h5v-7h4v7h5V9',
  report:'M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h6',
  new:'M12 5v14 M5 12h14',
  coverage:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  history:'M3 11a9 9 0 1 1 3 8 M3 4v7h7 M12 7v6l4 2',
  evidence:'M8 4h10v16H4V8z M8 4v4H4 M8 12h6 M8 16h8',
  settings:'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.5 5.5l2 2 M16.5 16.5l2 2 M5.5 18.5l2-2 M16.5 7.5l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  folder:'M3 7V5h6l2 2h10v13H3z M3 10h18',
  shield:'M12 3 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6z M8 12l3 3 5-6',
  arrow:'M5 12h14 M14 7l5 5-5 5',
  check:'M5 12l4 4L19 6',
  lock:'M7 10V7a5 5 0 0 1 10 0v3 M5 10h14v11H5z M12 14v3',
  play:'M9 5l11 7-11 7z',
  close:'M6 6l12 12 M18 6 6 18',
  download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',
  chevron:'M9 5l7 7-7 7',
  terminal:'m4 6 6 6-6 6 M13 18h7',
  info:'M12 11v6 M12 7h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0'
 };
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name] || paths.report)+'"/></svg>';
};
function button(text, action, cls = '') {return '<button type="button" class="'+cls+'" data-action="'+action+'">'+text+'</button>';}
function navItem(key) {return '<button type="button" class="nav '+(page===key?'active':'')+'" data-page="'+key+'" aria-label="'+names[key]+'" '+(page===key?'aria-current="page"':'')+'>'+icon(key)+'<span>'+names[key]+'</span>'+(key==='report'&&reports[selected]?'<span class="nav-count">'+reports[selected].counts.blocked+'</span>':'')+'</button>';}
function render() {
 const r = reports[selected];
 document.getElementById('app').innerHTML = '<a class="skip-link" href="#main-content">跳到主要内容</a><div class="app"><aside class="sidebar" aria-label="侧栏"><button class="brand" data-page="home" aria-label="微审工作台"><span class="brand-mark">'+icon('shield')+'</span><span><span class="brand-name">微审</span><span class="brand-caption">微信发布合规工作台</span></span></button><div class="workspace-switch"><span class="workspace-avatar">'+icon('folder')+'</span><div><strong>本地工作区</strong><small>源码与材料留在本机</small></div></div><nav aria-label="工作区"><div class="navs"><span class="nav-label">开始</span>'+['home','new'].map(navItem).join('')+'<span class="nav-label">项目审查</span>'+['report','evidence','history'].map(navItem).join('')+'<span class="nav-label">规则管理</span>'+['coverage','settings'].map(navItem).join('')+'</div></nav><div class="sidebar-bottom"><div class="sidebar-tip">'+icon('lock')+'<div><strong>本地只读，安心检查</strong><p>不运行项目脚本，不上传源码。</p></div></div><div class="sidebar-foot"><span><i class="local-dot"></i>本地引擎运行</span><span>v1.3.0</span></div></div></aside><main class="main" id="main-content" tabindex="-1"><header class="topbar"><div class="crumb"><span>本地工作区</span>'+icon('chevron')+'<strong>'+names[page]+'</strong></div><div class="top-meta"><button class="search-trigger" data-action="search" aria-label="快捷查找，Control 或 Command 加 K">'+icon('search')+'<span>查找页面与事项</span><kbd>⌘ K</kbd></button>'+(r?.fixture?'<span class="pill demo">虚构示例</span>':'<span class="connection"><i class="local-dot"></i>本地模式</span>')+'</div></header><div class="workspace '+(page==='home'?'home-workspace':'')+'">'+(page==='home'?homeView():page==='new'?newView():!r?emptyView():page==='report'?reportView(r):page==='history'?historyView(r):page==='coverage'?coverageView(r):page==='evidence'?evidenceView(r):settingsView(r))+'</div></main></div><dialog id="command-dialog" aria-labelledby="command-title"><div class="command-top">'+icon('search')+'<label class="sr-only" id="command-title" for="command-input">查找页面与本轮事项</label><input id="command-input" placeholder="查找页面、规则或待办事项…" autocomplete="off"><button class="icon-button" data-action="close-search" aria-label="关闭查找">'+icon('close')+'</button></div><div id="command-results"></div><div class="command-foot">输入关键词查找 <kbd>Esc</kbd> 关闭</div></dialog>';
 restoreForm();
}
function head(title, sub, actions = '') {return '<div class="page-head"><div><h1>'+title+'</h1><p class="subtitle">'+sub+'</p></div><div class="button-row">'+actions+'</div></div>';}
function homeView() {
 const r = reports[selected];
 const recent = reports.filter(r=>!r.fixture);
 return '<div class="home-greeting"><span class="section-kicker">发布准备，从这里开始</span><span class="home-local">'+icon('lock')+' 私有项目 · 本地审查</span></div><section class="welcome"><div class="welcome-copy"><h1>发布前，<br>把合规问题看清楚。</h1><p>从代码、业务到账号材料，一次检查厘清国内监管与微信准入。知道先改什么，也知道改完怎样复查。</p><div class="button-row">'+button(icon('new')+' 检查本地项目','new','primary')+button(icon('play')+' 体验示例报告','demo','secondary')+'</div><div class="welcome-caption"><span>'+icon('check')+' 支持小程序与小游戏</span><span>'+icon('check')+' 缺材料也能先检查</span></div></div><div class="review-map" aria-label="审查流程示意"><div class="map-heading"><span>'+icon('shield')+' 一次审查，两套独立判断</span><span class="map-live">本地</span></div><div class="map-input">'+icon('folder')+'<div><strong>你的项目与材料</strong><small>代码 · 待审构建 · 账号证据</small></div></div><div class="map-branches"><div>'+icon('evidence')+'<strong>国内监管</strong><small>法律、行业与属地义务</small></div><div>'+icon('shield')+'<strong>微信准入</strong><small>服务类目与账号资格</small></div></div><div class="map-output"><span>'+icon('check')+' 独立复核与正式结论</span><small>具体事项 · 责任人 · 验收方法</small></div></div></section><div class="home-actions"><button data-action="new" class="entry-card"><span class="entry-icon">'+icon('folder')+'</span><span><strong>检查现有项目</strong><small>选择代码目录，先做只读初检</small></span>'+icon('arrow')+'</button><button data-action="demo" class="entry-card"><span class="entry-icon">'+icon('play')+'</span><span><strong>先看完整示例</strong><small>体验从阻断、整改到补证复查</small></span>'+icon('arrow')+'</button><button data-action="guide" class="entry-card"><span class="entry-icon">'+icon('evidence')+'</span><span><strong>第一次使用？</strong><small>三步了解输入、结论与交接</small></span>'+icon('arrow')+'</button></div><div class="home-bottom"><section class="panel recent-panel"><div class="panel-heading"><div><h2>本次会话的审查</h2><p>查看已经运行的项目与版本</p></div><span class="pill">'+recent.length+' 次检查</span></div>'+(recent.length?'<div class="recent-list">'+reports.map((r,index)=>r.fixture?'':'<button class="recent-row" data-snapshot="'+index+'" data-open-report="true"><span class="file-icon">'+icon('report')+'</span><span><strong>'+e(r.target.name)+'</strong><small>'+e(r.target.version)+' · '+e(r.evaluation_date)+'</small></span>'+gateTag(r.gate)+icon('chevron')+'</button>').join('')+'</div>':'<div class="recent-empty"><span class="empty-illustration">'+icon('report')+'</span><h3>还没有项目审查记录</h3><p>运行第一次检查，结论和后续动作会出现在这里。</p>'+button('开始第一次检查','new','text-button')+'</div>')+'</section><section class="panel getting-started" id="getting-started"><div class="panel-heading"><div><h2>第一次使用</h2><p>无需先备齐所有材料</p></div></div><ol class="starter-steps"><li><span>1</span><div><strong>选择项目</strong><p>支持源码初检；有待审构建时一起提供。</p></div></li><li><span>2</span><div><strong>先看结论与下一步</strong><p>确认问题与待补材料分开，按角色交接。</p></div></li><li><span>3</span><div><strong>修改后再验证</strong><p>带上新构建或材料，核对哪些真正解决。</p></div></li></ol><div class="guide-foot">'+icon('info')+' 本工具提供检查结论，微信作最终审核。</div></section></div>'+footer();
}
function emptyView() {return '<section class="panel empty"><span class="empty-illustration">'+icon(page==='evidence'?'evidence':'report')+'</span><h1>先有一次审查，再看'+e(names[page])+'</h1><p>选择本地项目开始检查，或用虚构商城体验完整流程。</p><div class="button-row">'+button('检查本地项目','new','primary')+button('查看商城示例','demo','secondary')+'</div></section>';}
function snapshots() {
 if(reports.length<2)return '';
 return '<div class="snapshots" role="group" aria-label="选择审查快照">'+reports.map((r,i)=>{
  const ordinal=reports.slice(0,i).filter(previous=>previous.fixture===r.fixture&&previous.target.name===r.target.name).length;
  const title=!r.fixture?'第 '+(ordinal+1)+' 次检查':r.target.name==='青禾生活商城'?['首次检查','隐私整改复查','账号补证复查'][ordinal]||'后续复查':['合规正例','确认问题反例','缺证样例'][ordinal]||'其他样例';
  return '<button class="snapshot '+(selected===i?'active':'')+'" data-snapshot="'+i+'" aria-pressed="'+(selected===i)+'"><span class="snapshot-number">'+(ordinal+1)+'</span><span>'+e(title)+'<small>'+e(r.target.version)+' · '+e(r.gate==='BLOCKED'?'需整改':r.gate==='INCOMPLETE'?'待核验':'本次范围已完成')+'</small></span></button>';
 }).join('')+'</div>';
}
function gateTag(g) {return '<span class="tag '+(g==='BLOCKED'?'fail':g==='INCOMPLETE'?'unknown':'pass')+'"><i></i>'+e(g==='BLOCKED'?'需整改':g==='INCOMPLETE'?'待核验':'已完成')+'</span>';}
function footer() {return '<footer class="workspace-footer"><span>'+icon('lock')+' 代码与材料在本地处理</span><span>微审 · 微信发布合规工作台</span></footer>';}
function reportView(r) {
 const cls = r.gate==='BLOCKED'?'blocked':r.gate==='INCOMPLETE'?'incomplete':'ready';
 const matches = (title,reason) => !issueQuery || (title+' '+reason).toLowerCase().includes(issueQuery.toLowerCase());
 const visible = r.items.filter(i=>['fail','unknown','error'].includes(i.result)&&(role==='全部'||i.owner_roles.includes(role))&&(statusFilter==='all'||statusFilter===i.result)&&matches(i.title+' '+i.rule_id,i.reason));
 const gaps = r.gaps.filter(g=>(role==='全部'||role===g.owner_role)&&(statusFilter==='all'||statusFilter==='unknown')&&matches(g.reason,g.steps));
 const queryActive = role!=='全部'||statusFilter!=='all'||issueQuery;
 return head('审查报告','每一项结论，都能找到依据与下一步。',button(icon('download')+' 导出交接清单','export','secondary')+button(icon('history')+' 重新检查','recheck','primary'))+
 '<div class="project-heading"><span class="project-icon">'+icon('folder')+'</span><div><h2>'+e(r.target.name)+'</h2><p>微信'+(r.target.kind==='minigame'?'小游戏':'小程序')+'<span>·</span>'+e(r.target.appid_masked)+'<span>·</span>版本 '+e(r.target.version)+'</p></div><span class="pill">'+e(stageNames[r.target.stage]||r.target.stage)+'</span></div>'+snapshots()+
 (r.fixture?'<p class="notice compact">'+icon('info')+' 虚构示例，用于体验流程。审批、资质和运行记录均为模拟数据。</p>':'')+(r.review_mode==='partial'?'<p class="notice">局部复查不能作为正式提审信号，请按当前规则运行全量检查。</p>':'')+
 '<div class="report-layout"><div class="report-main"><section class="hero '+cls+'" aria-label="项目结论"><div class="hero-body"><div class="state-icon" aria-hidden="true">'+(cls==='blocked'?'!':cls==='incomplete'?'…':icon('check'))+'</div><div><div class="status-line"><h2>'+labels[r.gate]+'</h2><span class="status-code">'+e(r.gate)+'</span></div><p>全项目 <strong>'+r.counts.blocked+'</strong> 项确认问题，<strong>'+r.counts.pending+'</strong> 项待核验。'+(r.gate==='READY_FOR_SUBMISSION'?'本次范围必需检查已完成。':'先处理确认问题，再补齐判断需要的证据。')+'</p></div></div><div class="next-action"><strong>先做这一件</strong><span>'+e(r.first_action)+'</span></div></section><div class="decision-row"><div class="domain"><span class="domain-icon">'+icon('evidence')+'</span><div><h3>国内监管要求</h3><p>法律、行业与属地义务</p></div>'+gateTag(r.domestic.gate)+'</div><div class="domain"><span class="domain-icon">'+icon('shield')+'</span><div><h3>微信平台要求</h3><p>类目、资格与发布条件</p></div>'+gateTag(r.wechat.gate)+'</div></div><section class="issues-section"><div class="section-head"><h2>需要处理的事项<span class="count">全项目 '+(r.counts.blocked+r.counts.pending)+' 项</span></h2></div><div class="issue-toolbar"><div class="filters" role="group" aria-label="按责任角色筛选">'+['全部','开发','产品','测试','运营'].map(x=>'<button class="filter '+(role===x?'active':'')+'" data-role="'+x+'" aria-pressed="'+(role===x)+'">'+x+'</button>').join('')+'</div><div class="issue-search-wrap">'+icon('search')+'<input id="issue-search" type="search" value="'+e(issueQuery)+'" aria-label="搜索本轮事项" placeholder="搜索事项或规则"><label class="sr-only" for="issue-status">事项状态</label><select id="issue-status"><option value="all" '+(statusFilter==='all'?'selected':'')+'>全部状态</option><option value="fail" '+(statusFilter==='fail'?'selected':'')+'>确认问题</option><option value="unknown" '+(statusFilter==='unknown'?'selected':'')+'>待核验</option></select></div></div>'+(queryActive?'<div class="filter-description">当前显示 '+(visible.length+gaps.length)+' 项，项目结论及全局数量保持不变。'+button('清除筛选','clear','text-button')+'</div>':'')+'<div class="list">'+(visible.length+gaps.length===0?'<div class="empty list-empty">'+icon('check')+'<h3>'+(queryActive?'没有匹配的待办事项':'本轮没有待处理事项')+'</h3><p>'+(queryActive?'可以清除筛选，查看全项目事项。':'保留这份报告，在构建或规则变化后重新核验。')+'</p>'+ (queryActive?button('显示全部角色','clear','secondary small'):'')+'</div>':visible.sort((a,b)=>(a.result==='fail'?-1:1)-(b.result==='fail'?-1:1)).map((i,n)=>issueView(r,i,n===0)).join('')+gaps.map(g=>'<details class="issue"><summary><span class="tag unknown">范围缺口</span><span class="issue-title">'+e(g.reason)+'<small>'+e(g.owner_role)+' · '+(g.domain==='domestic'?'国内监管':'微信平台')+'</small></span></summary><div class="issue-content"><p>'+e(g.steps)+'</p></div></details>').join(''))+'</div></section>'+reviewView(r)+'</div><aside class="report-aside"><section class="panel report-meta"><div class="aside-heading">本轮审查</div><dl><dt>评估日期</dt><dd>'+e(r.evaluation_date)+'</dd><dt>检查范围</dt><dd>'+(r.review_mode==='full'?'全量检查':'局部复查')+'</dd><dt>已满足</dt><dd>'+r.counts.passed+' 项</dd><dt>有据排除</dt><dd>'+r.counts.excluded+' 项</dd><dt>方案状态</dt><dd>'+e({ready:'可交接',pending:'生成中',error:'待恢复'}[r.plan_status]||r.plan_status)+'</dd></dl><div class="meta-rule">规则包<span>'+e(r.policy.version)+'</span></div></section><section class="panel handoff-panel"><div class="aside-heading">把下一步交给负责人</div><p>按角色查看任务，复制或导出即可交接。</p>'+['开发','测试','运营'].map(x=>'<button data-role="'+x+'" class="owner-link"><span>'+icon(x==='开发'?'terminal':x==='测试'?'check':'evidence')+x+'任务</span>'+icon('chevron')+'</button>').join('')+'</section><p class="aside-note">'+icon('info')+' 本工具的就绪结论不等于微信审核已通过，最终以真实审核结果为准。</p></aside></div>'+footer();
}
function issueView(r,i,opened){const a=r.actions.find(a=>a.item_refs.includes(i.id));return '<details id="issue-'+e(i.id)+'" class="issue" '+(opened?'open':'')+'><summary><span class="tag '+i.result+'">'+e(results[i.result])+'</span><span class="issue-title">'+e(i.title)+'<small>'+(i.domain==='domestic'?'国内监管':'微信平台')+' &nbsp; '+e(i.owner_roles.join('、'))+' &nbsp; '+e(i.rule_id)+'</small></span></summary><div class="issue-content"><div class="detail-grid"><span class="detail-label">为什么影响结论</span><div class="detail-value">'+e(i.reason)+'</div><span class="detail-label">适用范围</span><div class="detail-value">'+e(i.feature)+' · '+e(i.mode)+'<p>'+e(i.exceptions)+'</p></div><span class="detail-label">依据与条款</span><div class="detail-value">'+i.source_refs.map(s=>'<p>'+(s.url.startsWith('https://')?'<a href="'+e(s.url)+'" target="_blank" rel="noreferrer">'+e(s.title)+'</a>':e(s.title))+' &nbsp; '+e(s.locator)+(s.fixture?' <span class="pill demo">模拟核验状态</span>':'')+'</p>').join('')+'</div><span class="detail-label">实现 / 后台位置</span><div class="detail-value">'+(i.location?'<span class="code">'+e(i.location.path)+':'+i.location.line+'</span><p>'+e(i.location.layer==='artifact'?'待审产物位置；未验证源码映射，不推断源文件行号。':'已读取的源代码位置')+'</p>':'目标账号 / 服务类目 / 当前审批结果；核对实际业务入口。')+'</div><span class="detail-label">证据记录</span><div class="detail-value">'+e(i.evidence_refs.join('、')||'尚未取得有效原件；缺材料不证明违规')+'</div></div>'+(a?'<div class="task-box"><h3>'+(a.plan_kind==='required_change'?'整改与验收':'补证与核验')+'</h3><ol>'+a.steps.map(s=>'<li>'+e(s)+'</li>').join('')+'</ol><p><strong>完成标准：</strong>'+e(a.acceptance[0])+'</p><div class="button-row"><button class="primary small" data-copy="'+e(a.id)+'">复制'+(a.owner_roles.includes('开发')?' Codex 任务':'补证清单')+'</button><button class="small" data-toggle="'+e(a.id)+'">展开任务文本</button></div><textarea id="task-'+e(a.id)+'" aria-label="可手动复制的任务文本" readonly hidden>'+e(a.codex_task)+'</textarea></div>':'<div class="notice">方案尚未完成；正式决定仍有效，可通过 CLI plan retry 恢复方案。</div>')+'</div></details>';}
function reviewView(r){return '<details class="review-flow"><summary><span>结论如何形成</span><span class="flow-note">初审 → 独立复核 → 签发 → 行动方案</span></summary><div class="process"><span>总负责人确定范围</span><b>›</b><span>初审形成草案</span><b>›</b><span>原始资料独立复核</span><b>›</b><span>冻结正式决定</span></div>'+r.reviews.map(v=>{const p=r.initial_assessments.find(p=>p.id===v.proposal_ref);return '<div class="review-entry"><span class="tag '+(v.disposition==='return'?'fail':v.result==='unknown'?'unknown':'pass')+'">'+e({accept:'采纳',return:'退回重审',request_evidence:'要求补证',dismiss:'排除线索'}[v.disposition])+'</span> &nbsp; '+e(v.rule_id)+'<p>初审第 '+(p?.revision??'?')+' 稿：'+e(p?.reason)+'</p><p>独立复核：'+e(v.reason)+'</p><span class="code">'+e(v.component)+' / '+e(v.id)+'</span></div>';}).join('')+'<div class="review-entry"><strong>总负责人已签发 '+e(r.decision.id)+'</strong><p>'+e(r.review_run.method)+'。方案状态：'+e(r.plan_status)+'；正式决定与方案分别保存。</p><p>输入摘要 '+e(r.input_digest.slice(0,24))+'…</p></div></details>';}
function historyView(r){return head('复查记录','每轮保留独立结论。修改进度不等于已验证解决。',button('运行新的复查','recheck','primary'))+snapshots()+'<div class="panel"><h2>本轮与上一轮的差异</h2>'+(r.delta.length?'<div class="table-wrap"><table><thead><tr><th>事项</th><th>复查状态</th><th>变化依据</th></tr></thead><tbody>'+r.delta.map(d=>'<tr><td>'+e(d.item_id)+'</td><td>'+e(d.status)+'</td><td>'+e(d.reason)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="history-empty">这是首轮检查。新构建或材料核验完成后，会在这里显示变化依据。</div>')+'</div>'+reviewView(r);}
function coverageView(r){const c=r.policy.coverage;return head('类目与规则','逐叶登记导入范围和映射状态。官方目录与账号资格分别核对。')+'<div class="panel"><h2>'+e(c.scope)+'</h2>'+(r.fixture?'<p class="notice">以下数量仅为模拟目录。不能用来宣称微信全类目覆盖。</p>':'')+'<div class="table-wrap"><table><thead><tr><th>目录分母</th><th>已导入叶子</th><th>已审定映射</th><th>部分映射</th><th>未映射</th></tr></thead><tbody><tr><td>'+e(c.denominator??'未知')+'</td><td>'+c.imported_leaves+'</td><td>'+c.reviewed+'</td><td>'+c.partial+'</td><td>'+c.unmapped+'</td></tr></tbody></table></div><p>全类目验收：'+(r.fixture?'未完成（模拟范围）':c.full_category_acceptance?'本导入范围完成':'未完成')+'</p></div><div class="panel"><h2>本轮应审与排除清单</h2><div class="table-wrap"><table><thead><tr><th>义务</th><th>判定域</th><th>状态</th><th>范围</th></tr></thead><tbody>'+r.items.map(i=>'<tr><td>'+e(i.title)+'<br><span class="code">'+e(i.rule_id)+'</span></td><td>'+e(i.domain)+'</td><td>'+e(results[i.result])+'</td><td>'+e(i.feature)+'</td></tr>').join('')+'</tbody></table></div></div>';}
function evidenceView(r){return head('材料与证据','只展示脱敏引用。证照图片的存在不能证明资质有效。',button('导出运营材料清单','materials'))+'<div class="panel"><h2>本次证据引用</h2><div class="table-wrap"><table><thead><tr><th>核验事项</th><th>证据引用</th><th>当前结果</th></tr></thead><tbody>'+r.items.filter(i=>i.result!=='not_applicable').map(i=>'<tr><td>'+e(i.title)+'</td><td>'+e(i.evidence_refs.join('、')||'待提供匹配的原始资料')+'</td><td>'+e(results[i.result])+'</td></tr>').join('')+'</tbody></table></div><p>构建 SHA-256：<span class="code">'+e(r.target.build??'未提供待审产物')+'</span></p></div><div class="panel"><h2>怎样补充材料</h2><p>在本地材料模板中填写脱敏附件引用、采集日期、适用账号和构建。账号截图须说明可见范围；运行记录须覆盖拒绝与允许路径。提交新材料后重新核验。</p><pre class="code">wx-review recheck ./project --baseline report.json\n  --artifact ./new-build --evidence ./evidence.json --out ./recheck-out</pre>'+button('选择新材料并复查','recheck','primary')+'</div>';}
function settingsView(r){return head('规则维护','项目审查固定使用本地规则锁。联网更新只生成待复核候选。')+'<div class="panel"><h2>来源状态</h2><div class="table-wrap"><table><thead><tr><th>来源</th><th>本轮健康状态</th></tr></thead><tbody>'+r.source_health.map(s=>'<tr><td>'+e(s.id)+'</td><td>'+e(s.status)+(r.fixture?'（模拟）':'')+'</td></tr>').join('')+'</tbody></table></div></div><div class="panel"><h2>独立更新作业</h2><p>Asia/Shanghai：每日 09:00 监测、周一 09:30 专项复核、每月 1 日 10:00 目录对账。部署配置见 integrations；本机尚未安装系统定时任务。</p><pre class="code">wx-review rules propose-update --online --scope daily\nwx-review rules validate --bundle reviewed.json\nwx-review rules activate --candidate reviewed.json\nwx-review rules refresh-lock --out policy.lock.json</pre><p>抓取成功不等于规则评审通过。验证码、登录页和异常空响应不刷新成功时间。</p></div>';}
function field(label, name, placeholder, wide=false, help='') {
 return '<div class="field '+(wide?'wide':'')+'"><label for="'+name+'">'+label+'</label><div class="input-row"><input id="'+name+'" name="'+name+'" placeholder="'+placeholder+'" '+(name==='root'?'required':'')+' autocomplete="off" spellcheck="false">'+(['root','artifact'].includes(name)?'<button type="button" class="secondary" data-choose="'+name+'" aria-label="选择'+label+'">'+icon('folder')+' 浏览</button>':'')+'</div>'+(help?'<small>'+help+'</small>':'')+'</div>';
}
function newView() {
 return head('发起一次审查','先选择项目，其余材料可以稍后补充。',button(icon('play')+' 先看商城示例','demo','secondary'))+
 (!payload.launcher?'<div class="notice">当前为离线报告。运行 npm start 打开本机工作台，即可检查真实项目。</div>':'')+
 '<div class="setup-layout"><form id="scan-form" class="scan-form"><section class="panel project-form"><div class="form-section-heading"><span class="form-section-icon">'+icon('folder')+'</span><div><h2>选择待审项目</h2><p>代码初检也能开始，不必等到所有材料准备完毕。</p></div></div><button type="button" class="directory-picker" data-choose="root"><span>'+icon('folder')+'</span><strong>选择本地项目目录</strong><small>支持原生小程序、小游戏及可读取的框架产物</small><span class="picker-label">浏览项目文件夹 '+icon('arrow')+'</span></button>'+field('项目目录','root','选择目录，或粘贴本地项目路径',true,'仅读取这个目录，不运行项目中的构建或安装脚本。')+field('待审构建目录（可选）','artifact','有待审产物时，选择实际上传的目录',true,'暂时没有构建也可以初检；正式提审结论需要绑定实际产物。')+'<div class="form-grid"><div class="field"><label for="stage">本次阶段</label><select id="stage" name="stage"><option value="submit">代码提审</option><option value="idea">立项预判</option><option value="launch">准备上线</option><option value="operation">运营变更</option></select></div><div class="field"><label for="appid">目标 AppID（可选）</label><input name="appid" id="appid" placeholder="通常可从项目配置识别" autocomplete="off" spellcheck="false"><small>同一目录有多个目标时，请明确指定。</small></div></div></section><details class="panel advanced-form" '+(advancedOpen?'open':'')+'><summary><span><strong>补充已有材料</strong><small>业务画像、脱敏证据、规则锁和上次报告</small></span><span class="optional-label">可选</span></summary><div class="advanced-content"><p class="form-note">文件仍留在本机。没有这些材料时，会先显示能确定的结果和需要补充的事实。</p><div class="form-grid">'+field('业务画像 JSON（可选）','profile','业务说明与主体、地区')+field('脱敏证据 JSON 或目录（可选）','evidence','账号、资质及运行证据')+field('规则锁 JSON（可选）','lock','已锁定的规则版本')+field('上次报告 JSON（复查时填写）','baseline','用于对比整改前后的结论')+'</div></div></details><div class="scan-actions"><div class="scan-actions-note">'+icon('lock')+' 仅在本地处理，默认不联网</div><div class="button-row">'+(busy?button('取消检查','cancel','secondary'):'')+'<button type="submit" class="primary" '+(busy?'disabled':'')+'>'+icon(busy?'search':'shield')+(busy?'正在检查所选范围…':'开始只读检查')+'</button></div></div><div id="scan-status" role="status" aria-live="polite">'+(busy?'<div class="progress-track"><span></span></div><p class="busy-note">正在读取项目、核对规则与证据。请稍候。</p>':'')+'</div></form><aside class="setup-aside"><section class="panel check-guide"><div class="aside-heading">这次会检查什么</div><div class="check-guide-row"><span>'+icon('terminal')+'</span><div><strong>代码与待审产物</strong><p>识别目标、功能线索和可核对的实现位置。</p></div></div><div class="check-guide-row"><span>'+icon('evidence')+'</span><div><strong>国内与行业义务</strong><p>按业务、主体和地区核对适用要求。</p></div></div><div class="check-guide-row"><span>'+icon('shield')+'</span><div><strong>微信准入与材料</strong><p>核对服务类目、账号资格与发布条件。</p></div></div></section><section class="setup-tip"><span>'+icon('info')+'</span><h3>资料不齐，也能先看结果</h3><p>程序会把已确认的问题与待核事实分开，告诉你缺什么、谁来补、怎样复查。</p></section><details class="cli-details"><summary>'+icon('terminal')+' 习惯用命令行？</summary><pre>wx-review scan ./project\n  --artifact ./dist/wechat\n  --out ./review-out</pre><p>只有想法或刚收到驳回，也可先用 CLI 导入业务画像或脱敏原文。</p></details></aside></div>'+footer();
}
function restoreForm() {
 if(page!=='new')return;
 for(const [key,value] of Object.entries(formValues)){const field=document.querySelector('[name="'+key+'"]');if(field)field.value=value;}
}
function saveForm() {
 const form = document.getElementById('scan-form');
 if(form)formValues={...formValues,...Object.fromEntries(new FormData(form))};
 const advanced=document.querySelector('.advanced-form');if(advanced)advancedOpen=advanced.open;
}
function navigate(next) {saveForm();page=next;render();window.scrollTo({top:0,behavior:'instant'});}
function toast(text) {
 document.querySelector('.toast')?.remove();
 const node=document.createElement('div');node.className='toast';node.setAttribute('role','status');node.textContent=text;document.body.append(node);setTimeout(()=>node.remove(),4000);
}
function download(name,text,type='text/markdown') {
 const a=document.createElement('a');const url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportText(r,owner) {return '# '+r.target.name+'\n\n'+r.decision.id+' · 全项目 '+r.gate+'\n\n'+r.actions.filter(a=>a.plan_kind!=='no_action'&&(!owner||a.owner_roles.includes(owner))).map(a=>a.codex_task).join('\n\n---\n\n')+'\n\n'+r.gaps.filter(g=>!owner||g.owner_role===owner).map(g=>g.reason+'\n'+g.steps).join('\n\n');}
async function api(endpoint,body,signal) {
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Review-Token':payload.launcher.token},body:JSON.stringify(body),signal});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'请求未完成');return result;
}
function commandResults(query='') {
 const q=query.trim().toLowerCase();
 const pages=Object.entries(names).filter(([,label])=>!q||label.toLowerCase().includes(q));
 const items=(reports[selected]?.items||[]).filter(i=>!q||(i.title+' '+i.rule_id).toLowerCase().includes(q)).slice(0,8);
 document.getElementById('command-results').innerHTML=(pages.length?'<div class="command-group-label">页面</div>'+pages.map(([key,label])=>'<button data-command-page="'+key+'">'+icon(key)+'<span>'+label+'</span>'+icon('chevron')+'</button>').join(''):'')+(items.length?'<div class="command-group-label">本轮事项</div>'+items.map(i=>'<button data-command-issue="'+e(i.id)+'">'+icon('report')+'<span>'+e(i.title)+'<small>'+e(i.rule_id)+'</small></span></button>').join(''):'')+(!pages.length&&!items.length?'<div class="command-empty">没有找到匹配的页面或事项。</div>':'');
}
function openCommand() {saveForm();lastFocus=document.activeElement;commandResults();const d=document.getElementById('command-dialog');d.showModal();document.getElementById('command-input').focus();}
function closeCommand() {document.getElementById('command-dialog').close();lastFocus?.focus();}
function resetFilters() {role='全部';statusFilter='all';issueQuery='';}
async function showDemo() {
 if(demoLoading)return;
 const existing=reports.findIndex(r=>r.fixture);
 if(existing>=0){selected=existing;resetFilters();navigate('report');return;}
 if(!payload.launcher){toast('运行 wx-review demo --out demo-out 可以生成完整示例');return;}
 demoLoading=true;toast('正在准备三轮示例报告…');
 try {const data=await api('/api/demo',{});reports=[...reports.filter(r=>!r.fixture),...data.reports];selected=reports.length-data.reports.length;resetFilters();document.querySelector('.toast')?.remove();navigate('report');}
 catch(err){toast(err.message);}finally{demoLoading=false;}
}
const reportPaths = new Map();
document.addEventListener('click',async event=>{
 const b=event.target.closest('button');if(!b)return;
 if(b.dataset.page){navigate(b.dataset.page);return;}
 if(b.dataset.commandPage){closeCommand();navigate(b.dataset.commandPage);return;}
 if(b.dataset.commandIssue){const id=b.dataset.commandIssue;closeCommand();resetFilters();page='report';render();const item=document.getElementById('issue-'+id);if(item){item.open=true;item.scrollIntoView({block:'center'});item.querySelector('summary')?.focus();}return;}
 if(b.dataset.snapshot!==undefined){selected=Number(b.dataset.snapshot);if(b.dataset.openReport)page='report';render();return;}
 if(b.dataset.role){role=b.dataset.role;render();return;}
 if(b.dataset.copy){const a=reports[selected].actions.find(a=>a.id===b.dataset.copy);try{await navigator.clipboard.writeText(a.codex_task);toast('已复制，可交给对应负责人');}catch{const t=document.getElementById('task-'+a.id);t.hidden=false;t.focus();t.select();toast('请在任务文本中手动复制');}return;}
 if(b.dataset.toggle){const t=document.getElementById('task-'+b.dataset.toggle);t.hidden=!t.hidden;if(!t.hidden)t.focus();return;}
 if(b.dataset.choose){
  if(!payload.launcher){toast('目录选择只在本机工作台中可用');return;}saveForm();
  try {b.disabled=true;const value=await api('/api/choose',{kind:'directory'});if(value.path){formValues[b.dataset.choose]=value.path;const input=document.getElementById(b.dataset.choose);if(input)input.value=value.path;}}
  catch(err){toast(err.message);}finally{b.disabled=false;}return;
 }
 const action=b.dataset.action;
 if(action==='search')openCommand();
 else if(action==='close-search')closeCommand();
 else if(action==='clear'){resetFilters();render();}
 else if(action==='new')navigate('new');
 else if(action==='recheck'){const current=reports[selected];const baseline=current&&!current.fixture?reportPaths.get(current.run_id):undefined;if(baseline){formValues.baseline=baseline;advancedOpen=true;}else if(current?.fixture){delete formValues.baseline;}navigate('new');if(current?.fixture)toast('示例可切换已有快照；检查真实项目请在这里选择目录。');}
 else if(action==='export')download('fix-plan.md',exportText(reports[selected]));
 else if(action==='materials')download('materials.md',exportText(reports[selected],'运营'));
 else if(action==='guide'){document.getElementById('getting-started')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});}
 else if(action==='cancel'){saveForm();requestVersion++;scanController?.abort();busy=false;render();toast('已取消，本次输入和已有报告已保留');}
 else if(action==='demo')await showDemo();
});
document.addEventListener('input',event=>{
 if(event.target.id==='command-input'){commandResults(event.target.value);return;}
 if(event.target.closest('#scan-form')){saveForm();return;}
 if(event.target.id==='issue-search'){
  const position=event.target.selectionStart;issueQuery=event.target.value;render();const field=document.getElementById('issue-search');field.focus({preventScroll:true});try{field.setSelectionRange(position,position);}catch{}
 }
});
document.addEventListener('change',event=>{
 if(event.target.closest('#scan-form'))saveForm();
 if(event.target.id==='issue-status'){statusFilter=event.target.value;render();}
});
document.addEventListener('keydown',event=>{
 if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();const d=document.getElementById('command-dialog');d.open?closeCommand():openCommand();}
 if(event.key==='ArrowDown'&&document.getElementById('command-dialog').open){event.preventDefault();const entries=[...document.querySelectorAll('#command-results button')];const i=entries.indexOf(document.activeElement);entries[(i+1)%entries.length]?.focus();}
 if(event.key==='ArrowUp'&&document.getElementById('command-dialog').open){event.preventDefault();const entries=[...document.querySelectorAll('#command-results button')];const i=entries.indexOf(document.activeElement);if(i<=0)document.getElementById('command-input').focus();else entries[i-1].focus();}
});
document.addEventListener('submit',async event=>{
 if(event.target.id!=='scan-form')return;event.preventDefault();
 if(!payload.launcher){toast('运行 npm start 打开本机工作台后即可检查');return;}
 if(busy)return;saveForm();busy=true;scanController=new AbortController();const version=++requestVersion;render();
 try {
  const data=await api('/api/scan',formValues,scanController.signal);
  if(version!==requestVersion)return;
  reports=data.reports;selected=reports.length-1;if(data.baseline_path)reportPaths.set(reports[selected].run_id,data.baseline_path);busy=false;resetFilters();navigate('report');toast('检查已完成，报告已保存在本地');
 } catch(err) {
  if(version!==requestVersion)return;
  busy=false;if(page==='new')render();
  if(err.name!=='AbortError'){const status=document.getElementById('scan-status');if(status){status.className='error';status.textContent=err.message;}else toast(err.message);}
 }
});
render();
