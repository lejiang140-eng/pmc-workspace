(()=>{
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I=window.PMCICONS||{};
const KEY='pmc_erp_v1';
const COL_KEYS=['records','projects','milestones','changes','reviews','skills','plans','applications','interviews','questions','vocab','essays','speaking','attachments','snapshots','chatBatches','chatMessages','chatJudgments','achievementCards','materials','materialArchive','dailyReports','weeklyReports','opLog','recycleBin','pilotItems','materialReady','demands','retros','resumeVersions','sops','aiPrompts','aiHistory','aiCallLogs','insights'];
let db=load(),page='dashboard',publicMode=false,searchTerm='',recFilterProject='',flashIndex=0,flashReveal=false,flashSet=null,recorder=null,recChunks=[],currentAudio=null;
function fresh(){return {records:[],projects:[],milestones:[],changes:[],reviews:[],skills:[],plans:[],applications:[],interviews:[],questions:[],vocab:[],essays:[],speaking:[],attachments:[],achievementCards:[],materials:[],materialArchive:[],dailyReports:[],weeklyReports:[],opLog:[],recycleBin:[],pilotItems:[],materialReady:[],demands:[],retros:[],resumeVersions:[],sops:[],aiPrompts:[],aiHistory:[],aiCallLogs:[],insights:[],tags:APP_CONFIG.tags.map((name,i)=>({name,color:['#3c78a8','#548b6a','#ad7b45','#8b6ba9','#5a91a5','#ba6969'][i%6],active:true})),snapshots:[],templates:APP_CONFIG.templates,chatBatches:[],chatMessages:[],chatJudgments:[]}}
function load(){try{const raw=window.PMCLOCAL?PMCLOCAL.loadSync():JSON.parse(localStorage.getItem(KEY)||'{}');const base={...fresh(),...(raw||{})};return normalizeDb(base).db}catch{return fresh()}}
/* 标签统一拆分：兼容字符串 / 数组 / 空值，去重去空 */
function splitTags(v){if(Array.isArray(v))return v.map(t=>String(t??'').trim()).filter(Boolean);if(v==null||v==='')return [];return String(v).split(/[,，、\s;；]+/).map(t=>t.trim()).filter(Boolean)}
/* 数据归一：坏备份集合非数组则降级为空数组；高频条目字段做类型兜底；单条脏数据跳过不中断整库 */
function normalizeDb(d){if(!d||typeof d!=='object')return {db:{},downgraded:false};let downgraded=false;COL_KEYS.forEach(k=>{if(!Array.isArray(d[k])){d[k]=[];downgraded=true}});const normPublic=it=>{try{it.public=!!it.public}catch(e){}};COL_KEYS.forEach(k=>(d[k]||[]).forEach(normPublic));const norm=it=>{try{it.tags=[...new Set(splitTags(it.tags))];it.date=String(it.date??'');it.title=String(it.title??'');it.project=String(it.project??'');if(!it.id)it.id=id()}catch(e){}};d.records.forEach(norm);d.achievementCards.forEach(it=>{try{it.tags=[...new Set(splitTags(it.tags))];it.project=String(it.project??'');if(!it.id)it.id=id()}catch(e){}});return {db:d,downgraded}}
function save(o){const quiet=!!(o&&o.quiet);try{const raw=JSON.stringify(db);if(window.PMCLOCAL){const r=PMCLOCAL.saveSync(raw);if(!quiet)toast(r&&r.quota?'已保存（本地空间紧张，建议尽快备份）':'已保存到本机浏览器')}else{localStorage.setItem(KEY,raw);if(!quiet)toast('已保存到本地')}}catch(e){toast('保存失败：浏览器存储可能已满，请先备份再清理空间')}}
function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.append(t)}t.textContent=msg;t.classList.remove('hide');setTimeout(()=>t.classList.add('hide'),2400)}
function id(){return 'R'+Date.now().toString(36).toUpperCase()}
function today(){return new Date().toISOString().slice(0,10)}
function snap(type,record,action){db.snapshots.unshift({date:new Date().toISOString(),type,id:record.id,action,summary:record.title||record.summary||record.name||record.word||''});db.snapshots=db.snapshots.slice(0,400)}
function safeText(v){return esc(v).replace(/\n/g,'<br>')}
const nav=[['📊','工作台驾驶舱','dashboard','工作台'],['🏷️','标签字典管理','tags','管理'],['📝','日常工作单据','records','工作'],['📁','新品项目管理','projects','项目'],['📈','齐套&上市跟踪','milestones','节点'],['🔄','需求变更记录','changes','变更'],['🧩','能力与学习计划','skills','能力'],['📋','面试求职档案','jobs','求职'],['🇬🇧','专业英语学习','english','英语'],['🧾','简历成果输出','resume','简历'],['🗃️','历史快照','history','更多']];
function shell(){return `<div class="shell"><header class="topbar"><div class="mobilebar"><button id="menuBtn">☰</button></div><div class="brand">${esc(APP_CONFIG.title)}</div><div class="search"><input id="globalSearch" placeholder="搜索记录、项目、词汇、面试…" value="${esc(searchTerm)}"></div><div class="top-actions"><button class="desktop" id="modeBtn">${publicMode?'自用系统':'简历视图'}</button><button class="desktop" id="themeBtn">☼</button><button class="desktop" id="exportBtn">备份</button><button class="desktop" id="importBtn">导入</button><button id="helpBtn">帮助</button></div></header><div class="layout"><aside class="sidebar">${nav.map(([ic,n,p])=>`<div class="navitem ${page===p?'active':''}" data-page="${p}">${ic} ${n}</div>`).join('')}<div class="nav-group">数据与设置</div><div class="navitem" data-action="export">⬇️ 全量备份</div><div class="navitem" data-action="import">⬆️ 导入备份</div><div class="navitem" data-action="help">❔ 使用说明</div></aside><main class="main" id="main"></main></div><nav class="mobiletabs">${[['dashboard','⌂','工作台'],['english','🇬🇧','英语'],['records','＋','新建单据'],['resume','▤','简历'],['jobs','☰','更多']].map(([p,i,n])=>`<button data-page="${p}" class="${page===p?'active':''}"><span>${i}</span>${n}</button>`).join('')}</nav></div>`}
function render(){if(window.PMC_V22_ACTIVE&&window.PMCV22&&window.PMCV22.renderApp){window.PMCV22.renderApp();return}/* V4.1：重建 body 会抹掉 toast，先摘下再挂回，保证保存反馈可见 */const _tt=$('.toast');if(_tt)_tt.remove();document.body.innerHTML=shell();if(_tt)document.body.append(_tt);$('#main').innerHTML=pageView();bind();}
function head(title,sub=''){return `<div class="pagehead"><div><h1>${title}</h1>${sub?`<div class="sub">${sub}</div>`:''}</div><div class="toolbar">${page==='records'?'<button class="primary" data-action="new-record">＋ 新建工作单</button>':''}${page==='projects'?'<button class="primary" data-action="new-project">＋ 新建项目</button>':''}${page==='milestones'?'<button class="primary" data-action="new-milestone">＋ 新建跟踪节点</button>':''}</div></div>`}
function countOpen(){return db.milestones.filter(x=>x.status!=='已闭环').length}
function pageView(){if(publicMode&&page!=='resume'&&page!=='records')page='resume';switch(page){case'dashboard':return dashboard();case'tags':return tagsPage();case'records':return recordsPage();case'projects':return projectsPage();case'milestones':return milestonesPage();case'changes':return changesPage();case'skills':return skillsPage();case'plans':return skillsPage();case'jobs':return jobsPage();case'english':return englishPage();case'resume':return resumePage();case'history':return historyPage();default:return dashboard()}}
function dashboard(){let pub=db.records.filter(x=>x.public).length+db.reviews.filter(x=>x.public).length;let due=db.plans.filter(x=>x.status!=='完成'&&x.due&&new Date(x.due)<=new Date()).length+db.vocab.filter(x=>x.next&&new Date(x.next)<=new Date()).length;return `${head('工作台驾驶舱','新品计划工作、项目风险、成果沉淀与个人学习统一入口')}<div class="tabs"><div class="tab active" data-dtab="overview">综合工作看板</div><div class="tab" data-dtab="resume">简历成果专项</div></div><div id="dashTab"><div class="cards"><div class="card kpi"><div class="label">本月工作单据</div><div class="num">${db.records.filter(x=>x.date?.slice(0,7)===new Date().toISOString().slice(0,7)).length}</div></div><div class="card kpi"><div class="label">在跟项目</div><div class="num">${db.projects.filter(x=>x.status!=='已完成').length}</div></div><div class="card kpi"><div class="label">待跟进节点</div><div class="num">${countOpen()}</div></div><div class="card kpi"><div class="label">待复习/逾期</div><div class="num">${due}</div></div><div class="card kpi"><div class="label">工作附件</div><div class="num">${db.attachments.length}</div></div><div class="card kpi"><div class="label">能力学习计划</div><div class="num">${db.plans.filter(x=>x.status!=='完成').length}</div></div><div class="card kpi"><div class="label">投递/面试</div><div class="num">${db.applications.length}/${db.interviews.length}</div></div><div class="card kpi"><div class="label">英语词汇</div><div class="num">${db.vocab.length}</div></div></div><div class="grid2"><div class="card"><h3 class="sectiontitle">待办预警</h3>${todoList()}</div><div class="card"><h3 class="sectiontitle">快捷入口</h3><div class="toolbar"><button class="primary" data-action="new-record">＋ 工作记录</button><button data-page="projects">项目档案</button><button data-page="english">词汇复习</button><button data-page="jobs">投递台账</button><button data-page="resume">简历预览</button></div><h3 class="sectiontitle">近期记录</h3>${db.records.slice(0,4).map(x=>`<div style="padding:8px;border-bottom:1px solid var(--border)"><b>${esc(x.title||x.id)}</b><div class="muted">${esc(x.date||'')} · ${x.public?'公开':'私密'}</div></div>`).join('')||'<div class="empty"><b>尚无记录</b><span>用顶部「记一条」写入第一条。</span></div>'}</div></div></div>`}
function todoList(){let a=db.milestones.filter(x=>x.status!=='已闭环').map(x=>({title:x.title||x.model,date:x.due,type:'新品节点'}));let b=db.plans.filter(x=>x.status!=='完成').map(x=>({title:x.name,date:x.due,type:'学习计划'}));let c=db.vocab.filter(x=>x.next&&new Date(x.next)<=new Date()).map(x=>({title:x.word,date:x.next,type:'词汇复习'}));let all=[...a,...b,...c].sort((x,y)=>(x.date||'').localeCompare(y.date||'')).slice(0,8);return all.length?all.map(x=>`<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><div>${esc(x.title)}<div class="muted">${x.type}</div></div><span class="badge ${x.date&&new Date(x.date)<new Date()?'warn':''}">${esc(x.date||'未设日期')}</span></div>`).join(''):'<div class="empty"><b>当前没有待办</b><span>节点、学习计划或词汇到期后会出现在这里。</span></div>'}
function tagsPage(){return `${head('标签字典管理','全局标签跨模块共享')}<div class="card"><div class="toolbar"><button class="primary" data-action="new-tag">＋ 新增标签</button></div>${db.tags.map((t,i)=>`<div class="recordcard" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span><span class="badge" style="background:${esc(t.color)}20;color:${esc(t.color)}">${esc(t.name)}</span>${t.active?'':' <span class="muted">已停用</span>'}</span><div><button class="small" data-action="edit-tag" data-id="${i}">编辑</button><button class="small" data-action="toggle-tag" data-id="${i}">${t.active?'停用':'启用'}</button></div></div>`).join('')}</div>`}
function recordsPage(){
  const arr=db.records.filter(x=>!publicMode||x.public).filter(x=>!searchTerm||JSON.stringify(x).toLowerCase().includes(searchTerm.toLowerCase())).filter(x=>!recFilterProject||recSameProject(x.project,recFilterProject));
  const projs=recProjectOptions('');
  return `${head('每日工作记录单','ERP单据：工作进展、学习沉淀、卡点与成果')}
  <div class="toolbar"><button data-action="weekly">生成周报草稿</button><button data-action="csv-records" title="仅表格数据，用于分析交换，不等同完整备份">导出CSV</button></div>
  <div class="card">
    ${!publicMode&&recFilterProject?`<div class="rec-filterbar" style="margin-bottom:10px"><span class="muted">已按项目筛选：</span><b>${esc(recFilterProject)}</b> <button class="small" data-action="clear-rec-filter">✕ 清除筛选</button></div>`:''}
    <div class="toolbar" style="margin-bottom:10px;flex-wrap:wrap">
      <label class="muted"><input type="checkbox" id="recAll" onchange="document.querySelectorAll('.rec-pick').forEach(c=>c.checked=this.checked)"> 全选</label>
      <select id="recBatchProject" style="max-width:260px"><option value="">选择要关联的项目…</option>${projs.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select>
      <button data-action="batch-record-project">批量关联项目</button>
      <input id="recBatchTags" placeholder="批量加标签（逗号分隔）" style="max-width:220px">
      <button data-action="batch-record-tags">批量加标签</button>
      ${publicMode?'':`<button class="danger" data-action="batch-record-delete">批量删除</button><button data-action="batch-record-public">批量公开</button><button data-action="batch-record-private">批量转私密</button>`}
      <span class="muted">勾选后可批量绑定；STAR 成果提炼按这里关联的项目聚合</span>
    </div>
    <div class="tablewrap"><table><thead><tr><th></th><th>日期</th><th>编号</th><th>关联项目</th><th>标签</th><th>摘要</th><th>状态</th><th>操作</th></tr></thead><tbody>${arr.map(x=>`<tr><td><input type="checkbox" class="rec-pick" value="${x.id}"></td><td>${esc(x.date)}</td><td>${esc(x.id)}</td><td>${esc(x.project||'')}</td><td>${tagBadges(x.tags)}</td><td>${esc(x.title)}</td><td>${pubBadge(x.public)}</td><td>${recordActions(x)}</td></tr>`).join('')}</tbody></table></div>
    <div class="mobilecards">${arr.map(x=>`<div class="recordcard"><div class="recordtop"><b><input type="checkbox" class="rec-pick" value="${x.id}"> ${esc(x.title||x.id)}</b>${pubBadge(x.public)}</div><div class="muted">${esc(x.date)} · ${esc(x.id)} · ${esc(x.project||'未关联')}</div>${tagBadges(x.tags)}<div class="toolbar">${recordActions(x,true)}</div></div>`).join('')}</div>
    ${arr.length?'':'<div class="empty"><b>还没有工作记录</b><span>用顶部「记一条」写入第一条，首页「今日任务」与「本周节奏」会自动出现。</span></div>'}
  </div>`
}
function recordActions(x,mobile){
  const more=`<button class="small" data-action="achv-from-record" data-id="${x.id}">转成果卡</button><button class="small" data-action="edit-record" data-id="${x.id}">编辑</button><button class="small" data-action="toggle-public-record" data-id="${x.id}">${x.public?'转私密':'公开'}</button><button class="small danger" data-action="delete-record" data-id="${x.id}">删除</button>`;
  /* V3.5.32（P1-6）：手机端卡片默认只露「查看」+「更多 ⋯」，其余动作收进展开区，避免 5 个按钮折两行 */
  if(mobile)return `<button class="small" data-action="view-record" data-id="${x.id}">查看</button>${publicMode?'':`<button class="small rec-morebtn" data-action="rec-more" data-id="${x.id}" aria-expanded="false">更多 ⋯</button><div class="rec-more" hidden>${more}</div>`}`;
  return `<button class="small" data-action="view-record" data-id="${x.id}">查看</button>${publicMode?'':more}`}
function tagBadges(tags){return [...new Set(splitTags(tags))].map(t=>`<span class="badge">${esc(t)}</span>`).join('')}
function pubBadge(v){return `<span class="badge ${v?'public':'private'}">${v?'公开':'私密'}</span>`}
function projectsPage(){let arr=db.projects.filter(x=>!searchTerm||JSON.stringify(x).toLowerCase().includes(searchTerm.toLowerCase()));return `${head('新品项目档案','项目主数据：背景、职责、目标、阶段与关联单据')}<div class="toolbar"><button class="primary" data-action="gen-project-from-records">＋ 从记录生成项目档案</button><button data-action="batch-project-public">同步公开状态</button><button data-action="project-audit">${I.link||''} 关联体检</button></div><div class="card">${arr.map(x=>{const ag=projectAgg(x.name);const mTot=ag.milestones.length,mCl=ag.milestones.filter(m=>m.status==='已闭环').length,mPct=mTot?Math.round(mCl/mTot*100):null;return `<div class="recordcard" style="margin-bottom:10px"><div class="recordtop"><h3>${esc(x.name)}</h3>${pubBadge(x.public)}</div><div class="muted">${esc(x.brand||'')} · ${esc(x.category||'')} · ${esc(x.stage||'')}</div><div class="muted" style="margin:4px 0">记录 ${ag.records.length} · 节点 ${ag.milestones.length} · 变更 ${ag.changes.length} · 附件 ${ag.attachments.length} · 成果卡 ${ag.achvs.length}</div><div class="muted" style="margin:2px 0 4px"><span class="p3-rate">节点闭环率 ${mPct===null?'无节点':mPct+'%'}${mTot?`（${mCl}/${mTot} 已闭环）`:''}</span></div><p>${safeText(x.description||'')}</p><div class="toolbar"><button class="small" data-action="project-detail" data-id="${x.id}">详情</button><button class="small" data-action="edit-project" data-id="${x.id}">编辑</button><button class="small" data-action="project-details" data-id="${x.id}">关联记录</button><button class="small" data-p4-health="${x.id}">体检</button><button class="small" data-action="toggle-project" data-id="${x.id}">${x.public?'转私密':'公开'}</button><button class="small danger" data-action="delete-project" data-id="${x.id}">删除</button></div></div>`}).join('')||'<div class="empty"><b>还没有项目档案</b><span>点上方「＋ 从记录生成项目档案」按已有记录建档；也可以先写两条记录再来生成。</span></div>'}</div>`}
function milestonesPage(){const nl=v=>esc(String(v||'')).replace(/\n/g,'<br>');const gapAct=x=>`${x.gap?'<span class="muted">缺口</span> '+nl(x.gap):''}${x.action?(x.gap?'<br>':'')+'<span class="muted">措施</span> '+nl(x.action):''}`;let arr=db.milestones.filter(x=>!searchTerm||JSON.stringify(x).toLowerCase().includes(searchTerm.toLowerCase()));return `${head('新品齐套&上市跟踪','节点风险、样品进度、内销需求、缺口、措施与截止日期')}<div class="toolbar"><button class="primary" data-action="new-milestone">＋ 新建节点</button></div><div class="card"><div class="tablewrap"><table><thead><tr><th>项目/型号</th><th>节点</th><th>缺口/措施</th><th>截止</th><th>状态</th><th>操作</th></tr></thead><tbody>${arr.map(x=>`<tr><td>${esc(x.model||x.projectName||'')}</td><td>${esc(x.title)}</td><td>${gapAct(x)}</td><td>${esc(x.due||'')}</td><td>${esc(x.status||'')}</td><td><button class="small" data-action="edit-milestone" data-id="${x.id}">编辑</button><button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button><button class="small" data-action="node-to-records" data-id="${x.id}">记录</button></td></tr>`).join('')}</tbody></table></div><div class="mobilecards">${arr.map(x=>`<div class="recordcard"><b>${esc(x.model||x.projectName||'')} · ${esc(x.title)}</b><p>${gapAct(x)}</p><div class="muted">截止：${esc(x.due||'')} · ${esc(x.status||'')}</div><button class="small" data-action="edit-milestone" data-id="${x.id}">编辑</button><button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button><button class="small" data-action="node-to-records" data-id="${x.id}">记录</button></div>`).join('')}</div>${arr.length?'':'<div class="empty"><b>还没有跟踪节点</b><span>点「＋ 新建节点」按项目建第一个截止节点；逾期或缺口会自动进首页风险。</span></div>'}</div>`}
function changesPage(){return `${head('需求变更记录','记录变更来源、影响评估、对策及闭环状态')}<div class="toolbar"><button class="primary" data-action="new-change">＋ 新建变更</button></div><div class="card">${db.changes.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.title)}</b><div class="muted">${esc(x.date||'')} · ${esc(x.projectName||'')}</div><p>${safeText(x.content||'')}</p><p><b>PMC影响：</b>${safeText(x.impact||'')}</p><p><b>对策：</b>${safeText(x.action||'')}</p><div>${esc(x.status||'处理中')} ${pubBadge(x.public)}</div><button class="small" data-action="edit-change" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>还没有需求变更</b><span>点「＋ 新建变更」记录来源、影响与对策；对策闭环后首页不再提示。</span></div>'}</div>`}
function skillsPage(){return `${head('能力与学习计划','能力档案、关联项目与阶段性学习目标')}<div class="toolbar"><button class="primary" data-action="new-skill">＋ 新增能力</button><button class="primary" data-action="new-plan">＋ 新建学习计划</button></div><div class="grid2"><div class="card"><h3 class="sectiontitle">能力档案</h3>${db.skills.map(x=>`<div class="recordcard" style="margin-bottom:8px"><b>${esc(x.name)}</b><div class="muted">${esc(x.category||'')} · ${esc(x.level||'待提升')}</div><p>${esc(x.note||'')}</p><button class="small" data-action="edit-skill" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>还没有能力档案</b><span>点「＋ 新增能力」写下你能独立交付的事；成果卡会自动引用这里的标签。</span></div>'}</div><div class="card"><h3 class="sectiontitle">学习计划</h3>${db.plans.map(x=>`<div class="recordcard" style="margin-bottom:8px"><b>${esc(x.name)}</b><div class="muted">截止：${esc(x.due||'')} · ${esc(x.priority||'普通')}</div><span class="badge">${esc(x.status||'待开始')}</span><button class="small" data-action="plan-done" data-id="${x.id}">完成打卡</button><button class="small" data-action="edit-plan" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>还没有学习计划</b><span>点「＋ 新建学习计划」定一个截止日；英语与技能提升都记在这里。</span></div>'}</div></div>`}
function jobsPage(){return `${head('面试求职档案管理','默认私密；仅在自用模式可见')}<div class="tabs"><div class="tab active" data-jobtab="apps">投递台账</div><div class="tab" data-jobtab="interviews">面试台账</div><div class="tab" data-jobtab="questions">问题库</div><div class="tab" data-jobtab="reviews">复盘记录</div></div><div id="jobtab"><div class="toolbar"><button class="primary" data-action="new-app">＋ 新增投递</button><button data-action="new-interview">＋ 新增面试</button><button data-action="new-question">＋ 面试问题</button><button data-action="new-review">＋ 面试复盘</button></div>${jobList('apps')}</div>`}
function jobList(which){if(which==='apps')return `<div class="card">${db.applications.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.company)} · ${esc(x.role)}</b><div class="muted">投递：${esc(x.date||'')} · ${esc(x.channel||'')} · ${esc(x.status||'')}</div><p>${esc(x.note||'')}</p><button class="small" data-action="edit-app" data-id="${x.id}">编辑</button><button class="small danger" data-action="del-app" data-id="${x.id}">删除</button></div>`).join('')||'<div class="empty"><b>暂无投递记录</b><span>点「＋ 新投递」记下公司、岗位、渠道与状态。</span></div>'}</div>`;if(which==='interviews')return `<div class="card">${db.interviews.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.company)} · ${esc(x.role)}</b><div class="muted">${esc(x.date||'')} · ${esc(x.type||'')} · ${esc(x.stage||'')}</div><p>${esc(x.jd||'')}</p><button class="small" data-action="edit-interview" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>暂无面试</b><span>每场面试结束补一条，记下轮次、问题与结果。</span></div>'}</div>`;if(which==='questions')return `<div class="card">${db.questions.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.question)}</b><div class="muted">${esc(x.company||'')} · ${esc(x.tags||'')}</div><p><b>回答要点：</b>${safeText(x.answer||'')}</p><p><b>优化：</b>${safeText(x.improve||'')}</p><button class="small" data-action="edit-question" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>暂无问题</b><span>把面试里被问到的问题和回答要点记下来，下次直接复用。</span></div>'}`;return `<div class="card">${db.reviews.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.company||'')} · ${esc(x.date||'')}</b><p><b>亮点：</b>${safeText(x.highlights||'')}</p><p><b>不足：</b>${safeText(x.weakness||'')}</p><p><b>改进计划：</b>${safeText(x.plan||'')}</p><button class="small" data-action="edit-review" data-id="${x.id}">编辑</button><button class="small" data-action="export-review" data-id="${x.id}">导出MD</button></div>`).join('')||'<div class="empty"><b>暂无复盘记录</b><span>面完一轮就写一条：亮点、不足、改进计划。</span></div>'}`}
function englishPage(){let due=db.vocab.filter(x=>x.next&&new Date(x.next)<=new Date());return `${head('专业英语学习管理','词汇库、艾宾浩斯复习、闪卡、短文、录音审查')}<div class="tabs"><div class="tab active" data-etab="vocab">词汇库</div><div class="tab" data-etab="flash">闪卡</div><div class="tab" data-etab="essays">短文</div><div class="tab" data-etab="speaking">口语练习</div></div><div id="engtab"><div class="toolbar"><button class="primary" data-action="new-word">＋ 新词</button><button data-action="csv-vocab" title="仅表格数据，用于分析交换，不等同完整备份">导出CSV</button><button data-action="import-vocab">导入CSV</button><button data-action="essay-gen">短文生成器</button><button data-action="flash">开始复习 (${due.length})</button></div><div class="card">${vocabList()}</div></div>`}
function vocabList(){return db.vocab.map(x=>`<div class="recordcard" style="margin-bottom:8px"><div class="recordtop"><b>${esc(x.word)}</b><span class="badge">${esc(x.category||'')}</span></div><div>${esc(x.meaning||'')}</div><div class="muted">${esc(x.example||'')} · ${x.next?'复习：'+esc(x.next):'未排期'}</div><div class="toolbar"><button class="small" data-action="edit-word" data-id="${x.id}">编辑</button><button class="small" data-action="word-review" data-id="${x.id}">复习打卡</button><button class="small danger" data-action="del-word" data-id="${x.id}">删除</button></div></div>`).join('')||'<div class="empty"><b>词汇库还是空的</b><span>点「＋ 新词」加一条，或用「导入CSV」批量导入。</span></div>'}
function resumePage(){let rec=db.records.filter(x=>x.public),proj=db.projects.filter(x=>x.public),reviews=db.reviews.filter(x=>x.public),template=window.resumeTemplate||'pmc';return `${head(publicMode?'HR简历只读视图':'简历成果输出',publicMode?'仅显示公开素材，内部模块不可见':'根据公开记录自动生成，原始记录修改后同步刷新')}<div class="toolbar">${publicMode?'<button data-action="readonly-work">查看我的工作台账（只读）</button>':'<button data-action="template-pmc">PMC新品计划岗模板</button><button data-action="template-sales">销售支持岗模板</button><button data-action="print-resume">导出PDF（打印）</button><button data-action="resume-config">公开内容配置</button><button data-action="toggle-resume-view">HR只读视图</button><button data-action="share-resume">生成HR分享文件</button>'}</div><div class="resume" id="resumePreview"><h2>个人简历</h2><div class="muted">供应链计划 / PMC / 新品计划方向</div><h3>核心能力</h3><p>新品计划协同、物料齐套跟踪、需求对接、跨部门沟通、订单与数据分析。</p><h3>工作经历｜${template==='pmc'?'PMC新品计划岗':'销售支持岗'}</h3><ul>${rec.map(x=>`<li>${esc(x.title)}：${safeText(x.done||x.summary||x.content||'')}</li>`).join('')||'<li>暂无公开工作成果。请在原始记录中标记公开。</li>'}</ul><h3>项目经历</h3>${proj.map(x=>`<h4>${esc(x.name)}</h4><p>${safeText(x.description||'')}</p>`).join('')||'<p>暂无公开项目</p>'}<h3>项目复盘/成果补充</h3>${reviews.map(x=>`<p>${esc(x.highlights||x.plan||'')}</p>`).join('')||'<p>暂无公开复盘</p>'}</div>`}
function historyPage(){return `${head('变更历史快照','记录保存、编辑、删除等操作的摘要')}<div class="card">${db.snapshots.slice(0,100).map(x=>`<div style="padding:10px;border-bottom:1px solid var(--border)"><b>${esc(x.type)} · ${esc(x.action)}</b><div class="muted">${esc(x.date)} · ${esc(x.id)} · ${esc(x.summary)}</div></div>`).join('')||'<div class="empty"><b>暂无历史快照</b><span>每次保存、编辑、删除后会自动留一条摘要，做过一次操作就会出现在这里。</span></div>'}</div>`}
function bind(){ $$('[data-page]').forEach(el=>el.onclick=()=>{let p=el.dataset.page;if(publicMode&&!['resume','records'].includes(p))return;page=p;if(!publicMode)publicMode=false;render()});$('#globalSearch')?.addEventListener('input',e=>{searchTerm=e.target.value;$('#main').innerHTML=pageView();bindMain()});$('#modeBtn')?.addEventListener('click',()=>{publicMode=!publicMode;page=publicMode?'resume':'dashboard';render()});$('#exportBtn')?.addEventListener('click',exportBackup);$('#importBtn')?.addEventListener('click',importBackup);$('#helpBtn')?.addEventListener('click',help);$('#themeBtn')?.addEventListener('click',theme);$('#menuBtn')?.addEventListener('click',mobileMenu);bindMain()}
/* V3.5.33（列表页操作区统一收敛）：窄屏卡片只留 1 个主操作，其余收进「更多 ⋯」；宽屏自动还原 */
function opNarrow(){try{return window.matchMedia('(max-width:650px)').matches}catch(e){return false}}
function compactCardActions(){
  document.querySelectorAll('#main .recordcard').forEach(card=>{
    if(card.querySelector('.rec-morebtn'))return;
    if(card.querySelector('.op-more')){
      if(opNarrow())return;
      const f=card.querySelector('.op-more'),b=card.querySelector('.op-morebtn');
      if(f&&b){f.replaceWith(...[...f.childNodes]);b.remove()}
      return;
    }
    if(!opNarrow())return;
    const tb=card.querySelector('.toolbar');
    const acts=[...(tb||card).querySelectorAll('button')].filter(b=>b.dataset.action||b.getAttribute('data-p4-health')||typeof b.onclick==='function');
    if(acts.length<=2)return;
    const host=tb||(()=>{const t=document.createElement('div');t.className='toolbar';card.appendChild(t);return t})();
    const box=document.createElement('div');box.className='op-more';box.hidden=true;
    acts.slice(1).forEach(b=>box.appendChild(b));
    const tgl=document.createElement('button');tgl.type='button';tgl.className='small op-morebtn';tgl.textContent='更多 ⋯';tgl.setAttribute('aria-expanded','false');
    tgl.onclick=()=>{const open=box.hidden;box.hidden=!open;tgl.textContent=open?'收起':'更多 ⋯';tgl.setAttribute('aria-expanded',open?'true':'false')};
    host.appendChild(tgl);host.appendChild(box);
  });
}
window.addEventListener('resize',()=>{clearTimeout(window.__opT);window.__opT=setTimeout(()=>{try{compactCardActions()}catch(e){}},200)});
function bindMain(){ $$('[data-action]').forEach(el=>el.onclick=()=>action(el.dataset.action,el.dataset.id));$$('[data-dtab]').forEach(el=>el.onclick=()=>{if(el.dataset.dtab==='resume')$('#dashTab').innerHTML=`<div class="cards"><div class="card kpi"><div class="label">公开成果</div><div class="num">${db.records.filter(x=>x.public).length}</div></div><div class="card kpi"><div class="label">公开项目</div><div class="num">${db.projects.filter(x=>x.public).length}</div></div><div class="card kpi"><div class="label">简历重点标签</div><div class="num">${db.records.filter(x=>(x.tags||[]).includes('简历重点成果')).length}</div></div><div class="card kpi"><div class="label">附件素材</div><div class="num">${db.attachments.length}</div></div></div><div class="card"><button data-page="records">筛选简历重点成果</button></div>`;bindMain()});$$('[data-jobtab]').forEach(el=>el.onclick=()=>{$$('.tab[data-jobtab]').forEach(t=>t.classList.remove('active'));el.classList.add('active');$('#jobtab').innerHTML=jobList(el.dataset.jobtab);bindMain()});$$('[data-etab]').forEach(el=>el.onclick=()=>{$$('.tab[data-etab]').forEach(t=>t.classList.remove('active'));el.classList.add('active');$('#engtab').innerHTML=engTab(el.dataset.etab);bindMain()});try{compactCardActions()}catch(e){}}
function engTab(t){if(t==='vocab')return `<div class="toolbar"><button class="primary" data-action="new-word">＋ 新词</button><button data-action="csv-vocab" title="仅表格数据，用于分析交换，不等同完整备份">导出CSV</button><button data-action="import-vocab">导入CSV</button><button data-action="essay-gen">短文生成</button><button data-action="flash">闪卡复习</button></div>${vocabList()}`;if(t==='flash')return flashPage();if(t==='essays')return `<div class="toolbar"><button class="primary" data-action="essay-gen">＋ 生成短文</button><button data-action="voice-panel">${I.volume||''} 朗读音色：${esc(window.PMC_VOICE?PMC_VOICE.label():'默认')}</button></div>${db.essays.map(x=>`<div class="recordcard" style="margin-bottom:10px"><h3>${esc(x.title)}</h3><p>${safeText(x.text)}</p>${x.source?`<div class="muted" style="font-size:12px">来源：${esc(x.source)}${x.url?` · <a href="${esc(x.url)}" target="_blank" rel="noopener">打开原文 ↗</a>`:''}</div>`:''}<button class="small" data-action="read-essay" data-id="${x.id}">朗读</button><button class="small" data-action="read-essay-en" data-id="${x.id}">只读英文</button><button class="small" data-action="essay-flash" data-id="${x.id}">加入复习</button><button class="small" data-action="del-essay" data-id="${x.id}">删除</button></div>`).join('')||'<div class="empty"><b>暂无收藏短文</b><span>点「＋ 生成短文」写一篇，或把读到的原文收进来。</span></div>'}`;return `<div class="toolbar"><button class="primary" data-action="new-speaking">＋ 新口语练习</button><button data-action="export-speaking">导出Markdown</button></div>${db.speaking.map(x=>`<div class="recordcard" style="margin-bottom:10px"><b>${esc(x.topic)}</b><div class="muted">${esc(x.date||'')} · 下次：${esc(x.next||'')}</div><p>${safeText(x.transcript||'')}</p><div>发音 ${x.pron||'-'} · 流利度 ${x.fluency||'-'} · 用词 ${x.words||'-'} · 语法 ${x.grammar||'-'} · 逻辑 ${x.logic||'-'}</div><button class="small" data-action="edit-speaking" data-id="${x.id}">编辑</button></div>`).join('')||'<div class="empty"><b>尚无口语练习记录</b><span>点「＋ 新口语练习」录一段，写话题与自评，按日期归档。</span></div>'}`}
function flashPage(){let words=flashSet||db.vocab.filter(x=>!x.next||new Date(x.next)<=new Date());if(!words.length)words=db.vocab;let x=words[flashIndex%Math.max(words.length,1)];return words.length?`<div class="sub">${flashIndex+1}/${words.length} · 点击卡片任意位置翻面（空格也可）</div><div class="flash" id="flashCard" data-action="flash-flip" title="点击卡片翻面" style="cursor:pointer">${flashReveal?`<div class="word">${esc(x.word)}</div><div class="meaning">${esc(x.meaning||'')}</div><p>${esc(x.example||'')}</p>`:`<div><div class="word">${esc(x.word)}</div><div class="muted">点击卡片查看释义</div></div>`}</div><div class="toolbar" style="justify-content:center"><button data-action="flash-prev">← 上一张</button><button class="primary" data-action="flash-flip">翻面</button><button data-action="flash-next">下一张 →</button><button data-action="flash-known">已掌握</button><button data-action="flash-unknown">未掌握</button></div><div class="toolbar"><button data-action="flash-due">只复习到期词汇</button><button data-action="flash-all">全部词汇</button><button data-action="voice-panel">${I.volume||''} 发音音色：${esc(window.PMC_VOICE?PMC_VOICE.label():'默认')}</button></div>`:'<div class="empty"><b>词汇库暂无词汇</b><span>先到词库页加几个词，或导入 CSV，再回来翻卡。</span></div>'}
function curFlash(){let w=flashSet||db.vocab.filter(x=>!x.next||new Date(x.next)<=new Date());if(!w.length)w=db.vocab;return w[flashIndex%Math.max(w.length,1)]}
function action(a,idv){let obj=(arr)=>arr.find(x=>x.id===idv);switch(a){case'batch-record-project':batchRecordProject();break;case'batch-record-tags':batchRecordTags();break;case'batch-record-delete':batchRecordDelete();break;case'batch-record-public':batchRecordState(true);break;case'batch-record-private':batchRecordState(false);break;case'home-cal-day':{let hc;try{hc=Object.assign({sel:today(),y:today().slice(0,4),m:today().slice(5,7)},JSON.parse(localStorage.getItem('pmc_home_cal')||'{}'))}catch{hc={sel:today(),y:today().slice(0,4),m:today().slice(5,7)}};hc.sel=String(idv);const dd=new Date(hc.sel+'T00:00:00');hc.y=String(dd.getFullYear());hc.m=String(dd.getMonth()+1).padStart(2,'0');try{localStorage.setItem('pmc_home_cal',JSON.stringify(hc))}catch{};render();break}case'home-cal-prev':case'home-cal-next':{let hc;try{hc=Object.assign({sel:today(),y:today().slice(0,4),m:today().slice(5,7)},JSON.parse(localStorage.getItem('pmc_home_cal')||'{}'))}catch{hc={sel:today(),y:today().slice(0,4),m:today().slice(5,7)}};const dt=new Date(+hc.y,+hc.m-1,1);dt.setMonth(dt.getMonth()+(a==='home-cal-prev'?-1:1));hc.y=String(dt.getFullYear());hc.m=String(dt.getMonth()+1).padStart(2,'0');try{localStorage.setItem('pmc_home_cal',JSON.stringify(hc))}catch{};render();break;}case'new-record':case'edit-record':recordForm(a==='edit-record'?obj(db.records):null);break;case'view-record':viewRecord(obj(db.records));break;case'rec-more':{const btn=[...document.querySelectorAll('.rec-morebtn')].find(b=>b.dataset.id===idv);if(btn){const p=btn.parentElement.querySelector('.rec-more');if(p){const open=p.hidden;p.hidden=!open;btn.textContent=open?'收起':'更多 ⋯';btn.setAttribute('aria-expanded',open?'true':'false')}}break};case'toggle-public-record':{let x=obj(db.records);x.public=!x.public;snap('工作单据',x,'修改公开状态');save();render();break}case'delete-record':{const rec=obj(db.records);const usedBy=(db.achievementCards||[]).filter(c=>String(c.sourceIds||'').split(/[,，\s、]+/).includes(idv));const attN=(rec&&rec.attachmentIds||[]).length;const extra=usedBy.length?`\n⚠️ 该记录被 ${usedBy.length} 张成果卡作为来源引用：${usedBy.map(c=>c.title||c.id).slice(0,3).join('、')}${usedBy.length>3?' 等':''}。删除后成果卡来源将显示缺失。`:'';const msg=`删除此记录？\n会先移入「素材回收站」，可恢复。${attN?`\n附带 ${attN} 个附件仍在附件库，记录恢复后可重新关联。`:''}${extra}`;if(confirm(msg)){let r=PMCSTORE.softDelete('工作记录',idv,'手动删除');toast(r.ok?r.msg:'删除失败：'+r.msg);if(r.ok)render()}break}case'gen-project-from-records':genProjectFromRecords();break;case'new-project':case'edit-project':projectForm(a==='edit-project'?obj(db.projects):null);break;case'toggle-project':{let x=obj(db.projects);x.public=!x.public;snap('项目',x,'公开状态切换');save();render();break}case'delete-project':{const pr=obj(db.projects);const ag=pr?projectAgg(pr.name):null;const rel=ag?[`记录 ${ag.records.length}`,`节点 ${ag.milestones.length}`,`变更 ${ag.changes.length}`,`附件 ${ag.attachments.length}`,`成果卡 ${ag.achvs.length}`].filter(s=>!s.endsWith(' 0')).join('、'):'无';const msg=`删除项目「${pr?pr.name:idv}」？\n关联对象：${rel}。\n项目本身会先移入回收站，可恢复；关联记录/节点/变更/附件/成果卡仍保留在库，不会一并删除。`;if(confirm(msg)){let r=PMCSTORE.softDelete('项目',idv,'手动删除');toast(r.ok?r.msg:'删除失败：'+r.msg);if(r.ok)render()}break}case'project-detail':projectDetail(idv);break;case'project-details':{const p=obj(db.projects);if(p){recFilterProject=p.name||'';page='records';render()}break}case'node-to-records':{const m=obj(db.milestones);recFilterProject=(m&&(m.projectName||m.model))||'';page='records';render();break}case'clear-rec-filter':recFilterProject='';render();break;case'batch-project-public':batchProject();break;case'project-audit':projectAudit();break;case'new-milestone':case'edit-milestone':milestoneForm(a==='edit-milestone'?obj(db.milestones):null);break;case'close-milestone':{let x=obj(db.milestones);x.status='已闭环';x.closed=new Date().toISOString().slice(0,10);save();render();break}case'new-change':case'edit-change':changeForm(a==='edit-change'?obj(db.changes):null);break;case'new-skill':case'edit-skill':skillForm(a==='edit-skill'?obj(db.skills):null);break;case'new-plan':case'edit-plan':planForm(a==='edit-plan'?obj(db.plans):null);break;case'plan-done':obj(db.plans).status='完成';save();render();break;case'new-app':case'edit-app':appForm(a==='edit-app'?obj(db.applications):null);break;case'del-app':db.applications=db.applications.filter(x=>x.id!==idv);save();render();break;case'new-interview':case'edit-interview':interviewForm(a==='edit-interview'?obj(db.interviews):null);break;case'new-question':case'edit-question':questionForm(a==='edit-question'?obj(db.questions):null);break;case'new-review':case'edit-review':reviewForm(a==='edit-review'?obj(db.reviews):null);break;case'export-review':download(mdReview(obj(db.reviews)),'面试复盘.md','text/markdown');break;case'new-word':case'edit-word':wordForm(a==='edit-word'?obj(db.vocab):null);break;case'del-word':db.vocab=db.vocab.filter(x=>x.id!==idv);save();render();break;case'word-review':reviewWord(obj(db.vocab));break;case'flash':flashSet=null;flashIndex=0;flashReveal=false;switchEng('flash');break;case'flash-flip':flashReveal=!flashReveal;$('#engtab').innerHTML=flashPage();bindMain();break;case'flash-next':flashIndex++;flashReveal=false;$('#engtab').innerHTML=flashPage();bindMain();break;case'flash-prev':flashIndex=Math.max(0,flashIndex-1);flashReveal=false;$('#engtab').innerHTML=flashPage();bindMain();break;case'flash-known':reviewWord(curFlash(),true);flashIndex++;flashReveal=false;$('#engtab').innerHTML=flashPage();bindMain();break;case'flash-unknown':reviewWord(curFlash(),false);flashIndex++;flashReveal=false;$('#engtab').innerHTML=flashPage();bindMain();break;case'flash-due':flashSet=db.vocab.filter(x=>!x.next||new Date(x.next)<=new Date());flashIndex=0;switchEng('flash');break;case'voice-panel':voicePanel();break;case'voice-set':{let parts=String(idv||'').split('|');window.PMC_VOICE.set({accent:parts[0],gender:parts[1]});document.querySelectorAll('.modal').forEach(x=>x.remove());voicePanel();toast('已切换：'+window.PMC_VOICE.label());window.PMC_VOICE.speak(VOICE_DEMO);break}case'voice-rate':window.PMC_VOICE.set({rate:+idv||1});document.querySelectorAll('.modal').forEach(x=>x.remove());voicePanel();break;case'voice-test':window.PMC_VOICE.speak(VOICE_DEMO);break;case'flash-all':flashSet=db.vocab;flashIndex=0;switchEng('flash');break;case'essay-gen':essayForm();break;case'read-essay':speak(obj(db.essays).text);break;case'read-essay-en':speak(obj(db.essays).en||obj(db.essays).text);break;case'essay-flash':toast('短文已加入待复习提示（收藏短文可继续练习）');break;case'del-essay':db.essays=db.essays.filter(x=>x.id!==idv);save();render();break;case'new-speaking':case'edit-speaking':speakingForm(a==='edit-speaking'?obj(db.speaking):null);break;case'export-speaking':download(db.speaking.map(x=>`# ${x.topic}\n${x.transcript}\n评分：发音${x.pron}/流利度${x.fluency}/用词${x.words}/语法${x.grammar}/逻辑${x.logic}\n改进：${x.improve}`).join('\n\n'),'口语审查.md','text/markdown');break;case'csv-vocab':download(csv(db.vocab,['word','meaning','category','tags','example','state','next']),'词汇库.csv','text/csv');break;case'import-vocab':importVocab();break;case'csv-records':download(csv(db.records,['date','id','title','done','learn','insight','issue','tags','public']),'工作单据.csv','text/csv');break;case'weekly':download(weekly(),'周报草稿.md','text/markdown');break;case'new-tag':tagForm();break;case'edit-tag':tagForm(db.tags[+idv],+idv);break;case'toggle-tag':db.tags[+idv].active=!db.tags[+idv].active;save();render();break;case'template-pmc':window.resumeTemplate='pmc';render();break;case'template-sales':window.resumeTemplate='sales';render();break;case'print-resume':window.print();break;case'toggle-resume-view':publicMode=!publicMode;render();break;case'resume-config':resumeConfig();break;case'readonly-work':publicWork();break;case'share-resume':shareResume();break;case'export':exportBackup();break;case'import':importBackup();break;case'help':help();break;case'menu':mobileMenu();break;}}
function switchEng(t){$$('[data-etab]').forEach(x=>{x.classList.toggle('active',x.dataset.etab===t)});$('#engtab').innerHTML=engTab(t);bindMain()}
function modal(content){let m=document.createElement('div');m.className='modal';m.innerHTML=`<div class="modalbox"><div class="modalhead"><h2 style="margin:0">${content.title||'录入'}</h2><button id="modalClose">✕</button></div>${content.html||content}</div>`;document.body.append(m);if(String(content.html||content).includes('form-actions'))m.querySelector('.modalbox').classList.add('has-actions');$('#modalClose').onclick=()=>m.remove();m.onclick=e=>{if(e.target===m)m.remove()};return m}
function formHTML(fields,data={},saveLabel='保存'){let html=`<form id="form" class="formgrid">`;for(let f of fields){let val=data[f.key]??f.default??'';let cls=f.full?'field full':'field';html+=`<div class="${cls}"><label>${esc(f.label)}</label>`;if(f.type==='textarea')html+=`<textarea name="${f.key}" ${f.required?'required':''}>${esc(val)}</textarea>`;else if(f.type==='select')html+=`<select name="${f.key}">${f.options.map(o=>`<option ${val===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`;else if(f.type==='combobox')html+=`<input name="${f.key}" list="dl-${f.key}" value="${esc(val)}" ${f.placeholder?`placeholder="${esc(f.placeholder)}"`:''}><datalist id="dl-${f.key}">${f.options.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`;else if(f.type==='checkbox')html+=`<input name="${f.key}" type="checkbox" ${val?'checked':''}>`;else html+=`<input name="${f.key}" type="${f.type||'text'}" value="${esc(val)}" ${f.required?'required':''} ${f.placeholder?`placeholder="${esc(f.placeholder)}"`:''}>`;html+='</div>'}html+=`<div class="field full form-actions"><button class="primary" type="submit" aria-label="${esc(saveLabel)}" title="${esc(saveLabel)}"><span class="save-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg></span><span class="save-txt">${esc(saveLabel)}</span></button></div></form>`;return html}
function submitModal(title,fields,data,saveFn){let m=modal({title,html:formHTML(fields,data)});m.querySelector('#form').onsubmit=e=>{e.preventDefault();let fd=new FormData(e.target),v={};fields.forEach(f=>v[f.key]=f.type==='checkbox'?e.target.elements[f.key].checked:fd.get(f.key));saveFn(v);m.remove();render()}}
/* 项目名称归一化：仅做无损规范化——去除首尾/内部空白与分隔标点、统一全半角、转小写；
   不删除型号、数字、关键后缀等具有业务意义的字符。 */
function recNormName(s){return String(s||'').replace(/[\s｜|·\-—_/\\,，。:：;；()（）\[\]【】]/g,'').toLowerCase()}
/* 项目同属判定（只读派生，不加外键、不改数据结构）：
   第一层：两侧都携带可靠 projectId 时，优先按 ID 精确相等；
   第二层：无可靠 ID 时，仅允许项目全称归一化后完全相等；
   第三层：短名称、子串包含、相似名称不建立确定性关联；
   第四层：无法确定的关系保持未匹配，不擅自推断。
   入参 a/b 可为项目名称字符串，或携带 project/projectId 的对象（兼容未来落库 ID）。 */
function recSameProject(a,b){
  const ao=a&&typeof a==='object'?a:null, bo=b&&typeof b==='object'?b:null;
  const aId=ao&&ao.projectId, bId=bo&&bo.projectId;
  if(aId&&bId)return String(aId)===String(bId);   // 两侧都有可靠 ID：ID 精确相等
  if(aId||bId)return false;                        // 仅一侧有 ID：不凭名称推断
  const x=recNormName(ao?ao.project:a), y=recNormName(bo?bo.project:b);
  if(!x||!y)return false;
  return x===y;                                    // 全称归一化全等，不做子串包含
}
function recProjectOptions(cur){
  const names=(db.projects||[]).map(p=>p.name).filter(Boolean);
  if(cur&&!names.some(n=>recNormName(n)===recNormName(cur)))names.unshift(cur);
  return names;
}
/* 项目改名：把其他集合里匹配旧名的关联项同步成新名（不迁 ID，保留名称字段兼容旧备份） */
function syncProjectRename(oldName,newName){
  if(!oldName||!newName||recNormName(oldName)===recNormName(newName))return 0;
  const sets=[['records','project'],['milestones','projectName'],['changes','projectName'],
    ['attachments','project'],['chatBatches','project'],['achievementCards','project']];
  let n=0;
  sets.forEach(([col,field])=>{(db[col]||[]).forEach(it=>{
    const cur=it[field]||'';
    if(cur&&recSameProject(cur,oldName)&&!recSameProject(cur,newName)){it[field]=newName;n++}
  })});
  return n;
}
/* 一句话事项 → 摘要/完成工作（本地规则，不编内容） */
function recIdeaVariants(text,project){
  let t=String(text||'').replace(/\s+/g,' ').trim().replace(/^(今天|今日|我|我们)[，,]?\s*/,'');
  if(!t)return null;
  const core=t.split(/[。；;\n]+/).filter(Boolean)[0]||t;
  const clauses=t.split(/[，,]/).map(s=>s.trim()).filter(Boolean);
  const tools=['GitHub Pages','IndexedDB','原生 JS','JavaScript','TypeScript','Vue','React','Python','Excel','Figma','PWA','Service Worker','API','CSV','IndexedDB'];
  const used=[...new Set(tools.filter(k=>t.toLowerCase().includes(k.toLowerCase())))];
  const nums=[...new Set(t.match(/\d+(?:\.\d+)?\s*(?:%|％|个|项|条|件|套|天|人|次|倍|页|版)/g)||[])];
  const shortProj=String(project||'').split(/[｜|]/)[0].trim();
  const first=clauses[0]||core;
  const titleCore=first.replace(/^(完成|推进|做了|做了个|改成|改为|把|将)/,'').replace(/[，,。；;]+$/,'').slice(0,24);
  const title=shortProj?`${shortProj}｜${titleCore}`:titleCore;
  const dots=/(。|！|？)$/.test(t)?'':'。';
  const v1=t.replace(/[。；;]+$/,'')+dots;
  const v2=clauses.map(c=>c.replace(/[。；;]$/,'')).join('\n');
  const v3=clauses.map((c,i)=>`${i+1}) ${c.replace(/[。；;]$/,'')}`).join('\n');
  return {title,variants:[{label:'原句整理',text:v1},{label:'按句分行',text:v2},{label:'编号条目',text:v3}]};
}
function recTextSents(t){return String(t||'').split(/[\n。；;]+/).map(s=>s.replace(/^\s*[-·•\d\)\.]+\s*/,'').trim()).filter(s=>s.length>=4)}
function recToolsIn(t){const ts=['GitHub Pages','IndexedDB','原生 JS','JavaScript','TypeScript','Vue','React','Python','Excel','Figma','PWA','Service Worker','API','CSV','PowerShell','Node','齐套','缺料','到料','物料','供应商','会议','纪要','跟进','试产','验收','部署','测试','周报','日报','风险','复盘','英语','面试','简历','样品','素材','进度','核对'];return [...new Set(ts.filter(k=>String(t||'').toLowerCase().includes(k.toLowerCase())))]}
function recDraftLearn(title,done){
  const tools=recToolsIn([title,done].join(' ')),first=recTextSents(done)[0]||'';
  return `复盘「${title||'本次工作'}」：${tools.length?'本次主要用到 '+tools.join('、')+'；':''}${first?'完成情况：'+first.replace(/。$/,'')+'；':''}可复用的点是先明确目标与验收口径，再分步执行并留下记录。`;
}
function recDraftIssue(done,title){
  const hits=recTextSents(done).filter(s=>/(问题|修复|异常|失败|卡点|兼容|回退|报错|崩溃|风险|延迟|缺料|阻塞|返工)/.test(s));
  if(hits.length)return `已遇到并处理：${hits.slice(0,2).join('；')}\n待确认：同类场景是否复现、是否需要补验收项（按实际情况补充）。`;
  return `今日未出现明显卡点；待确认：${title||'本项工作'} 的验收口径与后续排期。`;
}
function recDraftInsight(title,learn,done){
  return `复盘「${title||'本次工作'}」：先明确目标与验收口径，再分步执行并留下记录；同类事项可复用这套跟进节奏（按实际情况修改）。`;
}
function recDraftTitle(done,idea){
  const s=(recTextSents(done)[0]||idea||'').trim();
  return s.replace(/^(今天|今日|我|我们|完成|推进|做了|改成|改为|把|将)[，,]?\s*/,'').replace(/[，,。；;]+$/,'').slice(0,24)||'本次工作';
}
function recDraftTags(title,done){
  const tools=recToolsIn([title,done].join(' '));
  const brack=[];const re=/[「『【\[“"]([^」』】\]”"]{2,10})[」』】\]”"]/g;let m;const src=[title,done].join(' ')||'';
  while((m=re.exec(src))){brack.push(m[1])}
  const all=[...new Set([...tools,...brack])];if(!all.length)all.push('工作记录');return all.slice(0,4);
}
function batchRecordProject(){
  const ids=[...document.querySelectorAll('.rec-pick:checked')].map(c=>c.value);
  const pj=(document.getElementById('recBatchProject')||{}).value||'';
  if(!ids.length){toast('请先勾选工作记录');return}
  if(!pj){toast('请选择要关联的项目');return}
  let n=0;ids.forEach(id=>{const r=db.records.find(x=>x.id===id);if(r){r.project=pj;r.updatedAt=new Date().toISOString();n++}});
  save();render();toast(`已把 ${n} 条记录关联到「${pj}」`);
}
function batchRecordTags(){
  const ids=[...document.querySelectorAll('.rec-pick:checked')].map(c=>c.value);
  const add=String((document.getElementById('recBatchTags')||{}).value||'').split(/[,，]/).map(s=>s.trim()).filter(Boolean);
  if(!ids.length){toast('请先勾选工作记录');return}
  if(!add.length){toast('请输入要加的标签');return}
  let n=0;ids.forEach(id=>{const r=db.records.find(x=>x.id===id);if(r){const have=new Set(r.tags||[]);add.forEach(t=>have.add(t));r.tags=[...have];r.updatedAt=new Date().toISOString();n++}});
  save();render();toast(`已给 ${n} 条记录加上标签：${add.join('、')}`);
}
function batchRecordDelete(){
  const ids=[...document.querySelectorAll('.rec-pick:checked')].map(c=>c.value);
  if(!ids.length){toast('请先勾选工作记录');return}
  if(!confirm(`将把勾选的 ${ids.length} 条记录移入回收站，可在回收站恢复。确定？`))return;
  let n=0;ids.forEach(id=>{const r=PMCSTORE.softDelete('工作记录',id,'批量删除');if(r.ok)n++});
  save();render();toast(`已把 ${n} 条记录移入回收站（可恢复）`);
}
function batchRecordState(target){
  const ids=[...document.querySelectorAll('.rec-pick:checked')].map(c=>c.value);
  if(!ids.length){toast('请先勾选工作记录');return}
  const recs=ids.map(id=>db.records.find(x=>x.id===id)).filter(Boolean);
  const projNames=[...new Set(recs.map(r=>r.project||'').filter(Boolean))];
  const inProj=name=>projNames.includes(name||'');
  recs.forEach(r=>{r.public=target;snap('工作单据',r,target?'批量公开':'批量转私密')});
  db.projects.filter(p=>inProj(p.name)).forEach(p=>{p.public=target;snap('项目',p,target?'批量公开（级联）':'批量转私密（级联）')});
  db.records.forEach(x=>{if(inProj(x.project))x.public=target});
  db.milestones.forEach(x=>{if(inProj(x.projectName))x.public=target});
  db.changes.forEach(x=>{if(inProj(x.projectName))x.public=target});
  save();render();toast(`已把 ${recs.length} 条记录${target?'公开':'转为私密'}${projNames.length?'，并级联项目：'+projNames.join('、'):''}`);
}
/* L3 起素材已并入工作记录：记录的学习/心得即素材来源，原 L2 镜像到独立素材集合的链路退役。 */

/* 截图识别填草稿：提示词 / JSON 解析 / 图片读 dataUrl（复用 v24-vision 链路，不持有 Key） */
const VISION_DRAFT_PROMPT='这是一张工作截图（进度表 / 排期表 / 群聊 / 会议纪要 / 清单）。请把图中可见信息整理成一条工作记录草稿。'
  +'只写图片里真实可见的内容，看不清写「未识别」，禁止编造责任人、日期、数量或结论。\n'
  +'只输出下面这种 JSON，不要解释文字：\n'
  +'{"title":"≤30字事项标题","done":"完成工作：事项与结果","learn":"学习沉淀：方法/要点，没有留空","insight":"心得小结：反思，没有留空","issue":"问题卡点：风险/缺料/责任人/时限，没有留空","tags":"逗号分隔关键词，没有留空"}';
function parseVisionJSON(text){
  const m=String(text||'').match(/\{[\s\S]*\}/);
  if(!m)return null;
  try{return JSON.parse(m[0])}catch{return null}
}
function fileToDataUrl(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('图片读取失败'));r.readAsDataURL(file)})}

function recordForm(x){
  const projs=recProjectOptions(x&&x.project);
  const f=[{key:'date',label:'日期',type:'date',default:new Date().toISOString().slice(0,10)},
    {key:'project',label:'关联项目（可选已有项目，也可直接输入新名称）',type:'combobox',options:projs,placeholder:'选择或输入项目名，留空=未关联'},
    {key:'title',label:'工作摘要',required:true},
    {key:'tags',label:'标签（逗号分隔）',placeholder:'公开部署,验收'},
    {key:'done',label:'今日完成工作',type:'textarea',full:true},
    {key:'learn',label:'学习沉淀',type:'textarea',full:true},
    {key:'insight',label:'心得小结',type:'textarea',full:true},
    {key:'issue',label:'问题卡点（默认私密）',type:'textarea',full:true},
    {key:'public',label:'对外公开',type:'checkbox'}];
  const data=Object.assign({},x||{public:false});
  if(!data.project)data.project='';
  const m=modal({title:x?'编辑工作记录':'新增工作记录',html:formHTML(f,data)});
  const form=m.querySelector('#form');
  form.insertAdjacentHTML('afterbegin',`<div class="field full" style="background:#f8faff;border:1px solid #e3e9ff;border-radius:12px;padding:12px">
    <label>${I.sparkles||''} 一句话事项（自动优化成摘要 + 完成工作，可再改）</label>
    <textarea id="recIdea" rows="2" placeholder="例：改成纯静态版本部署到 GitHub Pages，公开免注册访问，做了全量验收"></textarea>
    <div class="toolbar" style="margin-top:8px"><button type="button" class="primary" id="recIdeaGo">优化文案</button><button type="button" id="recFillBlank">本地补全空白项</button><button type="button" id="recAiFill">AI 润色补全</button><span class="muted">只基于你写的内容整理，不编数据；需确认后才写入</span></div>
    <div id="recIdeaOut"></div>
  </div><div id="recAiPreview"></div>`);
  const attIds=[...((x&&x.attachmentIds)||[])];
  const visionFiles=[];   // 截图识别选中的本地 File，保存时并入附件上传
  const renderAttList=()=>{
    const wrap=form.querySelector('#recAttList');if(!wrap)return;
    if(!attIds.length){wrap.innerHTML='<div class="muted">暂无附件</div>';return}
    wrap.innerHTML=attIds.map(aid=>{const a=db.attachments.find(z=>z.id===aid);return `<div class="muted" style="margin:3px 0">${I.attach||''} ${esc(a?a.name:aid)} <button type="button" class="small" data-att-del="${esc(aid)}">移除</button></div>`}).join('');
    wrap.querySelectorAll('[data-att-del]').forEach(b=>b.onclick=()=>{const i=attIds.indexOf(b.dataset.attDel);if(i>=0)attIds.splice(i,1);renderAttList()});
  };
  form.insertAdjacentHTML('beforeend',`<div class="field full" style="background:#f8faff;border:1px solid #e3e9ff;border-radius:12px;padding:12px">
    <label>${I.image||''} 从截图识别填草稿</label>
    <div class="toolbar" style="margin-top:8px">
      <button type="button" class="primary" id="recVisionPick">选择截图识别</button>
      <span id="recVisionStatus" class="muted">未识别</span>
    </div>
    <input type="file" id="recVisionFile" accept="image/*" hidden>
    <div class="muted" style="margin-top:6px;line-height:1.6">识别结果只填草稿，保存前可修改；图片会一并挂到记录。未配置图片识别时仅存档、不发送任何请求。</div>
  </div>`);
  form.insertAdjacentHTML('beforeend',`<div class="field full">
    <label>附件（可选，文件只存本机浏览器，不进 JSON 备份）</label>
    <div id="recAttList"></div>
    <input type="file" id="recAttFiles" multiple>
  </div>`);
  renderAttList();
  /* V3.5.32（P1-6）：记录表单后追加了截图与附件区，保存行要挪到最末，手机端吸底才落在抽屉底部 */
  const saveRow=form.querySelector('.form-actions');if(saveRow)form.appendChild(saveRow);
  const grab=k=>form.querySelector(`[name=${k}]`);
  const fillBlank=()=>{
    const title=grab('title').value.trim(),done=grab('done').value.trim(),idea=(form.querySelector('#recIdea')||{}).value.trim();
    let n=0;
    if(!grab('title').value.trim()&&(done||idea)){grab('title').value=recDraftTitle(done,idea);n++}
    if(!grab('tags').value.trim()&&(title||done)){grab('tags').value=recDraftTags(title,done).join(',');n++}
    if(!grab('learn').value.trim()&&(done||title)){grab('learn').value=recDraftLearn(title,done);n++}
    if(!grab('insight').value.trim()&&(done||title)){grab('insight').value=recDraftInsight(title,grab('learn').value,done);n++}
    if(!grab('issue').value.trim()&&(done||title)){grab('issue').value=recDraftIssue(done,title);n++}
    return n;
  };
  fillBlank();
  form.querySelector('#recFillBlank').onclick=()=>{const n=fillBlank();toast(n?`已补全 ${n} 个空白项，可直接修改`:'没有需要补全的空白项')};
  /* 截图识别填草稿：D1-A 只填空不覆盖；D2-A 单张识别；D3-A 自动挂附件；D4-A 项目不由模型填 */
  const visionPick=form.querySelector('#recVisionPick');
  const visionFile=form.querySelector('#recVisionFile');
  const visionStatus=form.querySelector('#recVisionStatus');
  const setVisionStatus=(txt,busy)=>{visionStatus.textContent=txt;visionPick.disabled=!!busy};
  visionPick.onclick=()=>visionFile.click();
  visionFile.onchange=async()=>{
    const files=[...(visionFile.files||[])];
    if(!files.length)return;
    files.forEach(f=>{if(!visionFiles.includes(f))visionFiles.push(f)});
    const V=window.PMC_VISION;
    if(!V||!V.enabled()){
      setVisionStatus('图片理解未启用：图片已留作附件，文字请手动输入');
      toast('图片理解未启用，图片只存本机浏览器；可在「系统设置 → AI后端配置 → 图片识别」开启');
      return;
    }
    const file=files[0];
    setVisionStatus('识别中…（模型 '+(V.cfg().model||'视觉模型')+'，最长 '+(V.cfg().timeout||45)+' 秒）',true);
    try{
      const dataUrl=await fileToDataUrl(file);
      const r=await V.extract({dataUrl,maxTokens:1600,prompt:VISION_DRAFT_PROMPT});
      const j=parseVisionJSON(r.text);
      if(!j){setVisionStatus('模型未返回可识别内容，可手动填写');toast('模型未返回结构化内容，未编造');return}
      ['title','done','learn','insight','issue','tags'].forEach(k=>{
        const el=grab(k);if(!el)return;
        const v=String(j[k]||'').trim();
        if(v&&!el.value.trim()){el.value=v}
      });
      fillBlank();
      const cost=r.estimate?('｜约 '+r.estimate.text):'';
      setVisionStatus('已填入识别草稿，可修改后保存'+cost);
      toast('识别完成，草稿已填入，保存前可修改');
    }catch(err){
      const msg=V&&V.explain?V.explain(err):(err&&err.message||String(err));
      setVisionStatus('识别失败：'+msg);
      toast('识别失败，未编造内容：'+msg);
    }
  };
  const aiFillBtn=form.querySelector('#recAiFill');
  const aiPrev=form.querySelector('#recAiPreview');
  /* P2/P4.1.5 T5.1（修 X6）：AI 结果先入内存预览，逐项勾选确认后才写表单；已填字段默认跳过、不覆盖 */
  const AI_FIELDS=[['title','摘要标题'],['tags','标签'],['learn','学习沉淀'],['insight','心得小结'],['issue','问题卡点']];
  const aiPrevClear=()=>{if(aiPrev)aiPrev.innerHTML=''};
  const aiRenderCands=(id,cands)=>{
    if(!aiPrev)return;
    if(!cands.length){aiPrev.innerHTML='<div class="muted" style="margin-top:8px">AI 没有可补充的空白项（已有内容的字段一律不改写）。</div>';return}
    const skipped=cands.filter(c=>c.filled).length;
    aiPrev.innerHTML=`<div class="card" style="margin-top:10px;padding:10px;background:#fbfdff">
      <div class="muted">AI 候选（确认前不写入表单，刷新或取消即丢弃）${skipped?'；已填字段 '+skipped+' 项默认跳过':''}</div>
      ${cands.map(c=>`<div style="margin:8px 0">
        <label style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" data-ai-f="${esc(c.field)}" ${c.filled?'disabled':'checked'} style="flex:0 0 auto;width:18px;height:18px;margin:0">
          <b>${esc(c.label)}</b>${c.filled?' <span class="muted">（已有内容，跳过）</span>':''}
        </label>
        <div class="muted" style="margin-left:26px;white-space:pre-wrap">${esc(c.value)}</div></div>`).join('')}
      <div class="toolbar" style="margin-top:8px"><button type="button" class="primary" id="recAiApply">采用选中</button><button type="button" id="recAiDrop">取消</button></div>
      <div class="muted">候选会在「保存」时随记录一起入库；未勾选的不写入。</div></div>`;
    aiPrev.querySelector('#recAiApply').onclick=()=>{
      const SVC=window.PMCAISVC;
      const p=SVC&&SVC.preview?SVC.preview.get():null;
      if(!p){aiPrevClear();toast('候选已失效，请重新生成');return}
      const r=SVC.preview.confirm(p.id);
      if(!r||!r.ok){toast((r&&r.message)||'写入失败');return}
      aiPrevClear();
      toast('已写入 '+((r.written)||0)+' 项'+(r.skipped?('，跳过已填 '+r.skipped+' 项'):'')+'，可直接修改后保存');
    };
    aiPrev.querySelector('#recAiDrop').onclick=()=>{
      const SVC=window.PMCAISVC;const p=SVC&&SVC.preview?SVC.preview.get():null;
      if(p)SVC.preview.cancel();
      aiPrevClear();toast('已取消，表单内容未变');
    };
  };
  aiFillBtn.onclick=async()=>{
    if(!(window.PMCAI&&PMCAI.available&&PMCAI.available())){aiPrevClear();const n=fillBlank();toast('AI 未启用，已按本地规则补全空白 '+n+' 项；配置本机 Key 后可 AI 润色');return}
    aiFillBtn.disabled=true;aiFillBtn.textContent='AI 生成中…';aiPrevClear();
    const ctx={title:grab('title').value,done:grab('done').value,learn:grab('learn').value,insight:grab('insight').value,issue:grab('issue').value,tags:grab('tags').value,idea:form.querySelector('#recIdea').value};
    try{
      const msgs=PMCAI.buildMessages('record','基于我写的工作记录，补全并优化摘要标题、标签（逗号分隔）、学习沉淀、心得小结、问题卡点；只整理不编造；我已提供内容的字段请一律返回空字符串，不要改写我的内容。只返回 JSON：{"title":"","tags":"","learn":"","insight":"","issue":""}',[JSON.stringify(ctx)],[]);
      /* 走服务层：统一记调用元数据，失败按错误码回退本地规则 */
      const SVC=window.PMCAISVC;
      let text='',trace=null;
      if(SVC&&SVC.invoke){
        const r=await SVC.invoke(msgs,{scene:'record',timeout:60});
        if(!r||!r.ok)throw new Error((r&&r.error&&r.error.message)||'AI 调用失败');
        text=r.text;trace=r.trace||null;
      }else{text=await PMCAI.call(msgs,{timeout:60})}
      let j={};const m=String(text||'').match(/\{[\s\S]*\}/);if(m){try{j=JSON.parse(m[0])}catch{}}
      const cands=AI_FIELDS.map(([f,label])=>{
        const el=grab(f);const cur=el?String(el.value||'').trim():'';
        const val=String(j[f]==null?'':j[f]).trim();
        if(!val)return null;
        return {field:f,label,value:val,filled:!!cur};
      }).filter(Boolean);
      if(!cands.length){aiPrevClear();toast('AI 没有返回可补充的内容，未写入任何字段');return}
      if(!SVC||!SVC.preview){aiPrevClear();toast('预览组件不可用，未写入任何字段');return}
      SVC.preview.open({scene:'record',candidates:cands,sources:[],summary:'记录润色候选（确认后写入表单）',trace,
        apply:(list)=>{
          let written=0,skipped=0;
          (list||[]).forEach(c=>{
            const box=aiPrev&&aiPrev.querySelector(`[data-ai-f="${c.field}"]`);
            const el=grab(c.field);if(!el)return;
            const cur=String(el.value||'').trim();
            if(cur){skipped++;return}
            if(!box||box.disabled||!box.checked)return;
            el.value=c.value;written++;
          });
          return {ok:true,written,skipped};
        }});
      aiRenderCands(SVC.preview.get().id,cands);
      toast('AI 候选已生成：确认后才会写入表单');
    }catch(err){aiPrevClear();const n=fillBlank();toast('AI 生成失败，已用本地规则补全 '+n+' 项：'+(err&&err.message||err))}
    finally{aiFillBtn.disabled=false;aiFillBtn.textContent='AI 润色补全'}
  };
  form.querySelector('#recIdeaGo').onclick=()=>{
    const r=recIdeaVariants(form.querySelector('#recIdea').value,grab('project').value==='（未关联）'?'':grab('project').value);
    const out=form.querySelector('#recIdeaOut');
    if(!r){out.innerHTML='<div class="muted">先写一句事项，例如：部署到 GitHub Pages 并完成验收</div>';return}
    out.innerHTML=`<div class="muted" style="margin:8px 0 4px">选一个版本套用：</div>`+r.variants.map((v,i)=>`<div class="card" style="margin:6px 0;padding:10px"><b>${v.label}</b><p style="white-space:pre-line;margin:6px 0">${esc(v.text)}</p><button type="button" class="small" data-v="${i}">用这个</button></div>`).join('');
    out.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>{
      grab('title').value=r.title;grab('done').value=r.variants[+b.dataset.v].text;
      toast('已填入摘要与完成工作，可继续修改');out.innerHTML='<div class="muted">已套用，保存前可再润色。</div>';
    });
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const fd=new FormData(form),v={};f.forEach(q=>v[q.key]=q.type==='checkbox'?form.elements[q.key].checked:fd.get(q.key));
    if(!v.project||v.project==='（未关联）')v.project='';v.project=String(v.project).trim();
    let newIds=[];
    const fileInput=form.querySelector('#recAttFiles');
    const pickedMap=new Map();
    [...(fileInput&&fileInput.files?[...fileInput.files]:[]),...visionFiles].forEach(f=>pickedMap.set(f.name+'|'+f.size,f));
    const picked=[...pickedMap.values()];
    if(picked.length){
      try{const ups=await PMCSTORE.uploadFiles(picked,{project:v.project,tags:String(v.tags||'')});newIds=(ups||[]).map(a=>a.id)}catch(err){toast('附件保存失败：'+(err&&err.message||err))}
    }
    const r={...v,id:(x&&x.id)||id(),attachmentIds:[...attIds,...newIds],tags:(v.tags||'').split(/[,，]/).map(s=>s.trim()).filter(Boolean),public:!!v.public,insight:String(v.insight||'').trim()};
    if(x){Object.assign(x,r);snap('工作单据',x,'编辑')}else{db.records.unshift(r);snap('工作单据',r,'新建')}
    save();m.remove();render();
  };
}
function sourceRefBlock(ref){
  if(!ref||!ref.batchId)return '';
  const b=db.chatBatches.find(x=>x.id===ref.batchId);
  const m=db.chatMessages.find(x=>x.id===ref.messageId);
  let html='<div class="field full" style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px"><h3 style="margin:0 0 6px">来源回溯</h3>';
  if(b)html+=`<div class="muted">批次：${esc(b.groupName||'未命名群')}${b.note?' · '+esc(b.note):''}</div>`;
  if(m)html+=`<div style="margin-top:4px">${esc(m.sender||'未知')} ${esc(m.date||'')} ${esc(m.time||'')}<br>${safeText(m.content||'')}</div>`;
  const imgs=(b&&b.imageItems)||[];
  if(imgs.length)html+='<div style="margin-top:6px">'+imgs.map(it=>`<div class="muted">${I.attach||''} ${esc(it.name||'截图')} <button type="button" class="small" data-action="v2-open-file" data-id="${esc(it.id)}">打开</button></div>`).join('')+'</div>';
  if(!b&&!m)html+='<div class="muted">原始来源已删除或不可用。</div>';
  html+='</div>';return html;
}
/* 同项目节点：按项目名只读派生（recSameProject 精确匹配，不加外键） */
function sameProjMilestones(rec){return (db.milestones||[]).filter(m=>recSameProject(rec.project,m.projectName))}
/* 引用本记录的成果卡：sourceIds 精确匹配记录 id（只读派生，不回写记录） */
function refAchvs(rid){return (db.achievementCards||[]).filter(c=>String(c.sourceIds||'').split(/[,，\s、]+/).includes(rid))}
/* 附件被哪些记录引用：attachmentIds 精确匹配附件 id */
function attRefRecords(aid){return (db.records||[]).filter(r=>Array.isArray(r.attachmentIds)&&r.attachmentIds.includes(aid))}
function recordMilestoneBlock(rec){
  const ms=sameProjMilestones(rec);if(!ms.length)return '';
  const rows=ms.map(m=>`<div class="rowitem"><div><b>${esc(m.title||m.model||m.id)}</b><div class="muted">${esc(m.due||'未设日期')} · ${esc(m.status||'待跟进')}</div></div><span class="nowrap"><button class="small" data-act="edit-milestone" data-id="${m.id}">查看/编辑</button></span></div>`).join('');
  return `<div class="field full" style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px"><h3 style="margin:0 0 6px">同项目节点（${ms.length}）</h3>${rows}</div>`;
}
function recordAchvRefBlock(rec){
  const cs=refAchvs(rec.id);if(!cs.length)return '';
  const rows=cs.map(c=>`<div class="rowitem"><div><b>${esc(c.title||c.id)}</b><div class="muted">${esc(c.project||'未关联')}</div></div><span class="nowrap"><button class="small" data-act="v2-view-src" data-id="${c.id}">来源记录</button></span></div>`).join('');
  return `<div class="field full" style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px"><h3 style="margin:0 0 6px">引用本记录的成果卡（${cs.length}）</h3>${rows}</div>`;
}
function recordAttBlock(rec){
  const ids=rec.attachmentIds||[];if(!ids.length)return '';
  const items=ids.map(aid=>{const a=db.attachments.find(z=>z.id===aid);return `<div class="muted" style="margin:3px 0">${I.attach||''} ${esc(a?a.name:aid)} <button type="button" class="small" data-action="v2-open-file" data-id="${esc(aid)}">打开</button></div>`}).join('');
  return `<div class="field full" style="margin-top:8px"><h3 style="margin:0 0 6px">记录附件</h3>${items}</div>`;
}
function viewRecord(x){const m=modal({title:x.title,html:`<div><p><b>日期：</b>${esc(x.date||'')}　${pubBadge(x.public)}</p><p><b>关联项目：</b>${esc(x.project||'')}</p>${x.source?`<p><b>来源：</b>${esc(x.source)}</p>`:''}${sourceRefBlock(x.sourceRef)}${recordMilestoneBlock(x)}${recordAttBlock(x)}${recordAchvRefBlock(x)}<p><b>标签：</b>${tagBadges(x.tags)}</p><h3>完成工作</h3><p>${safeText(x.done||'')}</p><h3>学习沉淀</h3><p>${safeText(x.learn||'')}</p>${x.insight?`<h3>心得小结</h3><p>${safeText(x.insight)}</p>`:''}<h3>问题卡点</h3><p>${safeText(x.issue||'')}</p>${publicMode?'':`<button class="small" data-action="achv-from-record" data-id="${x.id}">转成果卡</button>`}<button data-action="edit-record" data-id="${x.id}">编辑</button></div>`});m.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{action(b.dataset.act,b.dataset.id)})}
function genProjectFromRecords(){
  const used=new Set((db.projects||[]).map(p=>p.name));
  const names=[...new Set((db.records||[]).map(r=>(r.project||'').trim()).filter(Boolean))].filter(n=>!used.has(n));
  if(!names.length){toast('没有可归档的新项目（现有记录都已建过项目档案）');return}
  const m=modal({title:'从工作记录生成项目档案',html:`<p class="muted">按记录里的「关联项目」自动汇总，生成后可直接编辑补充。</p><div class="field"><label>选择项目</label><select id="gpName">${names.map(n=>`<option value="${esc(n)}">${esc(n)}（${db.records.filter(r=>(r.project||'').trim()===n).length} 条）</option>`).join('')}</select></div><button class="primary" id="gpOk">生成项目草稿</button>`});
  m.querySelector('#gpOk').onclick=()=>{
    const name=m.querySelector('#gpName').value;
    const rs=(db.records||[]).filter(r=>(r.project||'').trim()===name).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
    const d0=(rs[0]&&rs[0].date)||'',d1=(rs[rs.length-1]&&rs[rs.length-1].date)||'',span=d0?(d0===d1?d0:d0+' ~ '+d1):'';
    const tags=[...new Set(rs.flatMap(r=>r.tags||[]))].slice(0,4);
    const titles=[...new Set(rs.map(r=>r.title).filter(Boolean))].slice(0,3);
    const ms=(db.milestones||[]).filter(x=>x.projectName===name),closed=ms.filter(x=>x.status==='已闭环').length;
    const p={id:id(),name,brand:'',category:tags.join('/'),stage:'',start:d0,status:'进行中',public:false,
      description:`背景：${span?span+' 期间':'近期'}推进「${name}」，累计沉淀 ${rs.length} 条工作记录。\n职责：负责该项目的执行、跟进与过程记录（按实际修改）。\n目标：完成${titles.length?'「'+titles.join('」「')+'」等':''}工作并形成可复用成果（按实际修改）。\n成果：${ms.length?closed+'/'+ms.length+' 个节点闭环，':''}过程记录完整可追溯；量化结果待补充。`,
      createdAt:new Date().toISOString(),source:'记录自动汇总'};
    db.projects.unshift(p);snap('项目',p,'从记录生成');save();m.remove();render();toast('项目草稿已生成，可点编辑补充');
  };
}
function projectDraftDesc(v){
  const name=v.name||'本项目',kind=v.category||v.brand||'个人项目';
  return `背景：${name} 属于${kind}方向的项目${v.stage?'，当前阶段为「'+v.stage+'」':''}${v.start?'，周期 '+v.start:''}。`+
    `\n职责：负责需求梳理、方案设计、执行推进与验收复盘。`+
    `\n目标：按阶段推进关键节点，形成可核实的产出与记录。`+
    `\n成果：待补充（阶段完成后回填可核实结果）。`;
}
function projAutoDesc(name,base){
  const rs=(db.records||[]).filter(r=>recSameProject(r.project,name)).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  if(!rs.length)return projectDraftDesc(base);
  const d0=(rs[0]&&rs[0].date)||'',d1=(rs[rs.length-1]&&rs[rs.length-1].date)||'',span=d0?(d0===d1?d0:d0+' ~ '+d1):'';
  const titles=[...new Set(rs.map(r=>r.title).filter(Boolean))].slice(0,3);
  const learns=rs.flatMap(r=>recTextSents(r.learn)).slice(0,1);
  const ms=(db.milestones||[]).filter(x=>recSameProject(x.projectName,name)),closed=ms.filter(x=>x.status==='已闭环').length;
  return `背景：${span?span+' 期间':'近期'}推进「${name}」，累计 ${rs.length} 条工作记录${rs.filter(r=>r.project).length?'，均已关联本项目':''}。\n`+
    `职责：负责该项目的执行、跟进、问题处理与过程记录（按实际修改）。\n`+
    `目标：完成${titles.length?'「'+titles.join('」「')+'」等':''}工作，形成可复用成果（按实际修改）。\n`+
    `成果：${ms.length?closed+'/'+ms.length+' 个节点闭环，':''}${learns.length?'沉淀：'+learns[0]+'；':''}过程可追溯，量化结果待补充。`;
}
function projectForm(x){
  const f=[{key:'name',label:'项目名称',required:true},{key:'brand',label:'品牌/产品'},{key:'category',label:'品类'},{key:'stage',label:'项目阶段'},{key:'start',label:'项目周期'},{key:'status',label:'状态',type:'select',options:['进行中','已完成','暂停']},{key:'description',label:'背景、职责、目标、成果',type:'textarea',full:true},{key:'public',label:'公开项目',type:'checkbox'}];
  const data=Object.assign({status:'进行中',public:false},x||{});
  const m=modal({title:x?'编辑项目档案':'新建项目档案',html:formHTML(f,data)});
  const form=m.querySelector('#form'),nameEl=form.querySelector('[name=name]'),descEl=form.querySelector('[name=description]');
  descEl.insertAdjacentHTML('beforebegin',`<div class="toolbar" style="margin:-4px 0 6px"><button type="button" id="projAuto">${I.sparkles||''} 按工作记录自动生成描述</button><span class="muted">只汇总已有记录，不编数据，可再改</span></div>`);
  if(!String(data.description||'').trim()&&data.name){
    const auto=projAutoDesc(data.name,data);
    if(auto!==projectDraftDesc(data))descEl.value=auto;
  }
  form.querySelector('#projAuto').onclick=()=>{
    const name=(nameEl.value||'').trim();
    if(!name){toast('先填项目名称，才能匹配工作记录');nameEl.focus();return}
    if(descEl.value.trim()&&!confirm('描述已有内容，是否用工作记录汇总覆盖？'))return;
    const fd=new FormData(form),base={name,brand:fd.get('brand'),category:fd.get('category'),stage:fd.get('stage'),start:fd.get('start')};
    descEl.value=projAutoDesc(name,base);toast('描述已生成，可按实际修改');
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const fd=new FormData(form),v={};f.forEach(q=>v[q.key]=q.type==='checkbox'?form.elements[q.key].checked:fd.get(q.key));
    v.id=(x&&x.id)||id();v.public=!!v.public;
    if(!v.description)v.description=projAutoDesc(v.name,v);
    let renamed=0;
    if(x){
      const oldName=x.name;
      Object.assign(x,v);snap('项目',x,'编辑');
      if(recNormName(oldName)!==recNormName(v.name)){
        renamed=syncProjectRename(oldName,v.name);
        if(window.PMCSTORE&&PMCSTORE.logOp)PMCSTORE.logOp({source:'项目档案',action:'改名同步关联',entityType:'项目',entityId:v.id,before:oldName,after:v.name,summary:`项目「${oldName}」改名为「${v.name}」，同步 ${renamed} 条关联项`});
      }
    }else db.projects.unshift(v);
    save();m.remove();render();
    if(renamed>0)toast(`项目已改名，同步更新 ${renamed} 条关联项`);
  };
}
function batchProject(){if(!db.projects.length)return toast('没有项目');let m=modal({title:'批量同步项目公开状态',html:`<p>选择后，项目下关联工作记录、节点和变更将同步状态。</p><select id="batchState"><option value="true">公开</option><option value="false">私密</option></select><button class="primary" id="batchOk">同步所有项目</button>`});$('#batchOk').onclick=()=>{let p=$('#batchState').value==='true';db.projects.forEach(x=>x.public=p);db.records.forEach(x=>{if(db.projects.some(p=>p.name===x.project))x.public=p});db.milestones.forEach(x=>{if(db.projects.some(p=>p.name===x.projectName))x.public=p});db.changes.forEach(x=>{if(db.projects.some(p=>p.name===x.projectName))x.public=p});save();m.remove();render()}}
const PROJECT_SETS=[['records','project','工作记录'],['milestones','projectName','节点'],['changes','projectName','变更'],['attachments','project','附件'],['chatBatches','project','群批次'],['achievementCards','project','成果卡']];
function scanDangling(){
  const projNames=(db.projects||[]).map(p=>p.name).filter(Boolean),byKey={};
  PROJECT_SETS.forEach(([col,field,label])=>{(db[col]||[]).forEach(it=>{
    const cur=String(it[field]||'').trim();if(!cur)return;
    if(projNames.some(n=>recSameProject(cur,n)))return;
    const k=recNormName(cur);(byKey[k]=byKey[k]||{name:cur,count:0,types:new Set()});byKey[k].count++;byKey[k].types.add(label);
  })});
  return {byKey,list:Object.values(byKey)};
}
function projectAudit(){
  const {byKey,list}=scanDangling();
  const projs=(db.projects||[]).map(p=>p.name).filter(Boolean);
  let body;
  if(!list.length){body='<div class="empty"><b>关联体检通过</b><span>没有悬空项目名；新建项目或改名后，可以再跑一次体检。</span></div>'}
  else{
    const rows=list.map(d=>`<div class="recordcard" style="margin:6px 0"><b>${esc(d.name)}</b><div class="muted">${d.count} 条 · ${[...d.types].join('、')}</div></div>`).join('');
    body=`<p class="muted">以下条目关联的项目已不存在。可归并到现存项目，或清空其项目关联（不删除条目本体）。</p>
      <div class="toolbar"><select id="pa-target">${projs.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select><button class="primary" id="pa-merge">归并到所选项目</button><button id="pa-clear">清空全部悬空关联</button></div>
      <div>${rows}</div>`;
  }
  const m=modal({title:'项目关联体检',html:body});
  const mergeBtn=m.querySelector('#pa-merge'),clearBtn=m.querySelector('#pa-clear');
  const apply=(fn)=>{const keys=new Set(Object.keys(byKey));let n=0;
    PROJECT_SETS.forEach(([col,field])=>{(db[col]||[]).forEach(it=>{const cur=String(it[field]||'').trim();if(!cur)return;if(keys.has(recNormName(cur))){it[field]=fn();n++}})});return n};
  if(mergeBtn)mergeBtn.onclick=()=>{
    const target=m.querySelector('#pa-target').value;
    if(!target)return toast('请先选择目标项目');
    const n=apply(()=>target);
    if(window.PMCSTORE&&PMCSTORE.logOp)PMCSTORE.logOp({source:'关联体检',action:'归并悬空项目',entityType:'项目',entityId:'audit',before:Object.keys(byKey).join('、'),after:target,summary:`体检归并 ${n} 条悬空关联到「${target}」`});
    save();m.remove();render();toast(`已归并 ${n} 条到「${target}」`);
  };
  if(clearBtn)clearBtn.onclick=()=>{
    if(!confirm('将清空所有悬空条目的项目关联，条目本身保留。确定？'))return;
    const n=apply(()=>'');
    if(window.PMCSTORE&&PMCSTORE.logOp)PMCSTORE.logOp({source:'关联体检',action:'清空悬空关联',entityType:'项目',entityId:'audit',before:Object.keys(byKey).join('、'),after:null,summary:`体检清空 ${n} 条悬空项目关联`});
    save();m.remove();render();toast(`已清空 ${n} 条悬空关联`);
  };
}
/* ---------- P3 项目聚合：按项目名只读派生关联（记录/节点/变更/附件/成果卡），不新增外键、不改字段 ---------- */
function projectAgg(name){
  const d=db;
  const match=v=>recSameProject(v,name);
  return {
    records:(d.records||[]).filter(r=>match(r.project)),
    milestones:(d.milestones||[]).filter(m=>match(m.projectName)),
    changes:(d.changes||[]).filter(c=>match(c.projectName)),
    attachments:(d.attachments||[]).filter(a=>match(a.project)),
    achvs:(d.achievementCards||[]).filter(a=>match(a.project))
  };
}
function projectDetail(idv){
  const p=db.projects.find(x=>x.id===idv);if(!p){toast('未找到该项目');return}
  const ag=projectAgg(p.name);
  const sec=(title,list,render)=>`<div class="field full" style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px"><h3 style="margin:0 0 6px">${title}（${list.length}）</h3>${list.length?list.map(render).join(''):'<div class="muted">无</div>'}</div>`;
  const recRow=r=>`<div class="rowitem"><div><b>${esc(r.title||r.id)}</b><div class="muted">${esc(r.date||'')} · ${esc(r.id)}</div></div><span class="nowrap"><button class="small" data-act="view-record" data-id="${r.id}">查看</button></span></div>`;
  const msRow=m=>`<div class="rowitem"><div><b>${esc(m.title||m.model||m.id)}</b><div class="muted">${esc(m.projectName||'')} · ${esc(m.due||'未设日期')} · ${esc(m.status||'待跟进')}</div></div><span class="nowrap"><button class="small" data-act="edit-milestone" data-id="${m.id}">查看/编辑</button></span></div>`;
  const chRow=c=>`<div class="rowitem"><div><b>${esc(c.title||c.id)}</b><div class="muted">${esc(c.date||'')} · ${esc(c.status||'处理中')}</div></div><span class="nowrap"><button class="small" data-act="edit-change" data-id="${c.id}">查看/编辑</button></span></div>`;
  const attRow=a=>`<div class="rowitem"><div><b>${esc(a.name||a.id)}</b><div class="muted">${esc(a.date||'')} · ${esc(a.type||'')}</div></div><span class="nowrap"><button class="small" data-act="v2-open-file" data-id="${a.id}">打开</button></span></div>`;
  const avRow=c=>`<div class="rowitem"><div><b>${esc(c.title||c.id)}</b><div class="muted">${esc(c.project||'未关联')}</div></div><span class="nowrap"><button class="small" data-act="v2-view-src" data-id="${c.id}">来源记录</button></span></div>`;
  const html=`<div class="muted">${esc(p.brand||'')} · ${esc(p.category||'')} · ${esc(p.stage||'')} · ${esc(p.status||'进行中')}</div>
    ${p.description?`<p style="white-space:pre-line">${safeText(p.description)}</p>`:''}
    ${sec('工作记录',ag.records,recRow)}
    ${sec('跟踪节点',ag.milestones,msRow)}
    ${sec('需求变更',ag.changes,chRow)}
    ${sec('附件证据',ag.attachments,attRow)}
    ${sec('成果卡',ag.achvs,avRow)}
    ${(window.PMC_P4&&PMC_P4.healthHTML)?PMC_P4.healthHTML(p.name):''}`;
  const m=modal({title:'项目详情 · '+p.name,html});
  m.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
    const act=b.dataset.act;
    if(act!=='v2-open-file')m.remove();
    action(act,b.dataset.id);
  });
}
function milestoneForm(x){let f=[{key:'projectName',label:'项目名称'},{key:'model',label:'型号/产品'},{key:'title',label:'节点',required:true},{key:'sample',label:'样品进度'},{key:'demand',label:'内销需求'},{key:'gap',label:'缺口/风险',type:'textarea',full:true},{key:'action',label:'措施',type:'textarea',full:true},{key:'due',label:'截止日期',type:'date'},{key:'status',label:'状态',type:'select',options:['待跟进','进行中','已闭环']},{key:'public',label:'公开',type:'checkbox'}];submitModal(x?'编辑跟踪节点':'新增跟踪节点',f,x||{status:'待跟进',public:false},v=>{v.id=x?.id||id();v.public=!!v.public;if(x)Object.assign(x,v);else db.milestones.unshift(v);snap('跟踪节点',v,x?'编辑':'新建');save()})}
function changeForm(x){let f=[{key:'title',label:'变更名称',required:true},{key:'projectName',label:'关联项目'},{key:'date',label:'日期',type:'date'},{key:'source',label:'变更来源'},{key:'content',label:'变更内容',type:'textarea',full:true},{key:'impact',label:'PMC影响',type:'textarea',full:true},{key:'action',label:'对策/风险',type:'textarea',full:true},{key:'status',label:'状态',type:'select',options:['处理中','已闭环']},{key:'public',label:'公开',type:'checkbox'}];submitModal('需求变更记录',f,x||{status:'处理中',public:false},v=>{v.id=x?.id||id();v.public=!!v.public;if(x)Object.assign(x,v);else db.changes.unshift(v);snap('需求变更',v,x?'编辑':'新建');save()})}
function skillForm(x){let f=[{key:'name',label:'能力名称',required:true},{key:'category',label:'能力分类'},{key:'level',label:'掌握等级',type:'select',options:['入门','初级','中级','熟练','待提升']},{key:'note',label:'说明/证据',type:'textarea',full:true}];submitModal('能力档案',f,x||{},v=>{v.id=x?.id||id();if(x)Object.assign(x,v);else db.skills.unshift(v);save()})}
function planForm(x){let f=[{key:'name',label:'学习计划名称',required:true},{key:'priority',label:'优先级',type:'select',options:['高','中','低']},{key:'due',label:'截止日期',type:'date'},{key:'status',label:'状态',type:'select',options:['待开始','进行中','完成']},{key:'skill',label:'关联能力'},{key:'note',label:'计划内容',type:'textarea',full:true}];submitModal('学习计划',f,x||{priority:'中',status:'待开始'},v=>{v.id=x?.id||id();if(x)Object.assign(x,v);else db.plans.unshift(v);save()})}
function appForm(x){let f=[{key:'company',label:'公司',required:true},{key:'role',label:'岗位',required:true},{key:'date',label:'投递日期',type:'date'},{key:'channel',label:'渠道'},{key:'resume',label:'简历版本'},{key:'status',label:'状态',type:'select',options:['已投递','已回复','已拒绝','待跟进','已关闭']},{key:'note',label:'备注',type:'textarea',full:true}];submitModal('投递台账',f,x||{status:'已投递'},v=>{v.id=x?.id||id();if(x)Object.assign(x,v);else db.applications.unshift(v);save()})}
function interviewForm(x){let f=[{key:'company',label:'公司',required:true},{key:'role',label:'岗位'},{key:'date',label:'面试日期',type:'date'},{key:'type',label:'形式',type:'select',options:['线上','线下']},{key:'stage',label:'阶段',type:'select',options:['初面','复面','终面','HR面','其他']},{key:'result',label:'结果'},{key:'jd',label:'JD摘要',type:'textarea',full:true}];submitModal('面试台账',f,x||{},v=>{v.id=x?.id||id();if(x)Object.assign(x,v);else db.interviews.unshift(v);save()})}
function questionForm(x){let f=[{key:'question',label:'面试问题',required:true},{key:'company',label:'公司/岗位'},{key:'tags',label:'标签'},{key:'answer',label:'回答要点',type:'textarea',full:true},{key:'improve',label:'优化方向',type:'textarea',full:true}];submitModal('面试问题库',f,x||{},v=>{v.id=x?.id||id();if(x)Object.assign(x,v);else db.questions.unshift(v);save()})}
function reviewForm(x){let f=[{key:'company',label:'公司'},{key:'date',label:'日期',type:'date'},{key:'highlights',label:'亮点',type:'textarea',full:true},{key:'weakness',label:'不足',type:'textarea',full:true},{key:'plan',label:'改进计划',type:'textarea',full:true},{key:'public',label:'公开（仅简历素材）',type:'checkbox'}];submitModal('面试复盘',f,x||{public:false},v=>{v.id=x?.id||id();v.public=!!v.public;if(x)Object.assign(x,v);else db.reviews.unshift(v);save()})}
function wordForm(x){let f=[{key:'word',label:'英文词汇/短语',required:true},{key:'meaning',label:'中文释义',required:true},{key:'category',label:'分类',placeholder:'PMC / 供应链 / 商务'},{key:'tags',label:'标签'},{key:'example',label:'例句',type:'textarea',full:true},{key:'state',label:'记忆状态',type:'select',options:['新词','学习中','掌握']},{key:'next',label:'下次复习',type:'date'}];submitModal('专业英语词汇',f,x||{state:'新词'},v=>{v.id=x?.id||id();v.next=v.next||nextReview(0);if(x)Object.assign(x,v);else db.vocab.unshift(v);save()})}
function nextReview(level){let days=[1,2,4,7,15,30][Math.max(0,Math.min(level,5))];let d=new Date();d.setDate(d.getDate()+days);return d.toISOString().slice(0,10)}
function reviewWord(x,known=true){if(!x)return;let lv=+(x.level||0);x.level=known?Math.min(lv+1,5):0;x.state=known?'学习中':'新词';x.next=nextReview(known?lv+1:0);snap('词汇',x,known?'掌握复习':'未掌握复习');save()}
function essayForm(){let m=modal({title:'零基础短文生成器',html:`<div class="field"><label>场景</label><select id="essayScene"><option>PMC日常</option><option>样品跟进</option><option>商务面试自我介绍</option><option>销售对接</option></select></div><div class="field"><label>选用词汇（留空使用库中全部词汇）</label><textarea id="essayWords" placeholder="逗号分隔词汇"></textarea></div><button class="primary" id="genEssay">生成简易双语短文</button><div id="essayOut"></div>`});$('#genEssay').onclick=()=>{let scene=$('#essayScene').value,ws=($('#essayWords').value||'').split(/[,，]/).map(s=>s.trim()).filter(Boolean);if(!ws.length)ws=db.vocab.map(x=>x.word);let pairs=ws.slice(0,8).map(w=>db.vocab.find(x=>x.word.toLowerCase()===w.toLowerCase())).filter(Boolean);let textEN=scene==='样品跟进'?'I check the sample status every day. I ask the team about the delivery date. I record the risk and follow up.':scene==='商务面试自我介绍'?'I work as a planning assistant. I support new product planning. I communicate with different teams and track project progress.':scene==='销售对接'?'I collect sales needs. I check the order information. I share updates with the planning team.':'I follow the new product plan. I check the materials and the schedule. I communicate with sales and other teams. I update the record every day.';let textCN=scene==='样品跟进'?'我每天检查样品状态。我向团队确认交付日期。我记录风险并持续跟进。':scene==='商务面试自我介绍'?'我是一名计划助理。我支持新品计划。我与不同团队沟通并跟踪项目进度。':scene==='销售对接'?'我收集销售需求。我核对订单信息。我与计划团队共享最新情况。':'我跟进新品计划。我检查物料和进度。我与销售和其他团队沟通。我每天更新记录。';let words=pairs.map(x=>x.word).join(', ');$('#essayOut').innerHTML=`<div class="card"><h3>${esc(scene)}</h3><p>${esc(textEN)}</p><p>${esc(textCN)}</p><p class="muted">词汇参考：${esc(words)}</p><div class="toolbar"><button id="saveEssay">收藏短文</button><button id="speakEssay">朗读</button></div></div>`;$('#saveEssay').onclick=()=>{db.essays.unshift({id:id(),title:scene,text:textEN+'\n'+textCN,words});save();toast('短文已收藏')};$('#speakEssay').onclick=()=>speak(textEN)}}
function speakingForm(x){let f=[{key:'topic',label:'练习主题',required:true},{key:'date',label:'练习日期',type:'date'},{key:'transcript',label:'语音转写/练习文本',type:'textarea',full:true},{key:'pron',label:'发音评分（1-5）'},{key:'fluency',label:'流利度（1-5）'},{key:'words',label:'用词准确（1-5）'},{key:'grammar',label:'语法（1-5）'},{key:'logic',label:'逻辑（1-5）'},{key:'highlights',label:'亮点',type:'textarea',full:true},{key:'problems',label:'问题',type:'textarea',full:true},{key:'improve',label:'改进方向',type:'textarea',full:true},{key:'next',label:'下次复习日期',type:'date'}];let m=modal({title:'口语练习与审查',html:`${formHTML(f,x||{date:new Date().toISOString().slice(0,10)})}<div class="toolbar"><button id="recordBtn" class="primary">开始/结束录音</button><button id="transcribeBtn">语音转写</button><button id="stopRec">停止</button></div><div id="recordStatus" class="muted">录音存储在本地浏览器临时会话中，关闭页面后请另行保存音频。</div>`});m.querySelector('#form').onsubmit=e=>{e.preventDefault();let fd=new FormData(e.target),v={};f.forEach(q=>v[q.key]=fd.get(q.key));v.id=x?.id||id();if(x)Object.assign(x,v);else db.speaking.unshift(v);save();m.remove();render()};$('#recordBtn').onclick=startRecording;$('#stopRec').onclick=stopRecording;$('#transcribeBtn').onclick=startTranscription}
async function startRecording(){if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('此浏览器不支持录音');return}try{let stream=await navigator.mediaDevices.getUserMedia({audio:true});recorder=new MediaRecorder(stream);recChunks=[];recorder.ondataavailable=e=>recChunks.push(e.data);recorder.onstop=()=>{let blob=new Blob(recChunks,{type:recorder.mimeType||'audio/webm'});currentAudio=URL.createObjectURL(blob);$('#recordStatus').innerHTML=`录音已结束：<audio controls src="${currentAudio}"></audio><button id="saveAudio">下载录音</button>`;$('#saveAudio').onclick=()=>downloadBlob(blob,'口语练习录音.webm')};recorder.start();$('#recordStatus').textContent='正在录音…';toast('录音已开始')}catch(e){toast('录音权限未开启或设备不可用')}}
function stopRecording(){if(recorder&&recorder.state!=='inactive'){recorder.stop();recorder.stream?.getTracks().forEach(t=>t.stop())}}
function startTranscription(){let SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast('此浏览器未提供语音识别接口，无法转写。');return}let r=new SR();r.lang='en-US';r.interimResults=true;r.onresult=e=>{let t='';for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;let ta=$('#form')?.elements.transcript;if(ta)ta.value=t};r.onerror=e=>toast('语音识别异常：'+e.error);r.start();toast('开始语音识别，请说英语')}
function tagForm(x,i){let f=[{key:'name',label:'标签名称',required:true},{key:'color',label:'颜色',default:'#3c78a8'}];submitModal('标签维护',f,x||{},v=>{if(i!==undefined)Object.assign(db.tags[i],v);else db.tags.push({...v,active:true});save()})}
function shareResume(){let html=`<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>工作成果简历</title><style>body{font-family:Arial,Microsoft YaHei,sans-serif;color:#243447;background:#f4f6f8;margin:0;padding:24px}.resume{max-width:850px;margin:auto;background:white;padding:36px;border:1px solid #ddd}h2{border-bottom:2px solid #314b67;padding-bottom:10px}li{margin:10px 0}</style></head><body><main class=\"resume\"><h2>个人简历｜PMC新品计划方向</h2><p>供应链计划 / PMC / 新品计划</p><h3>核心能力</h3><p>新品计划协同、物料齐套跟踪、需求对接、跨部门沟通、订单与数据分析。</p><h3>工作成果</h3><ul>${db.records.filter(x=>x.public).map(x=>`<li><b>${esc(x.title)}</b><br>${esc(x.done||x.summary||x.content||'')}</li>`).join('')}</ul><h3>项目经历</h3>${db.projects.filter(x=>x.public).map(x=>`<h4>${esc(x.name)}</h4><p>${esc(x.description||'')}</p>`).join('')}<h3>成果补充</h3>${db.reviews.filter(x=>x.public).map(x=>`<p>${esc(x.highlights||x.plan||'')}</p>`).join('')}</main></body></html>`;download(html,'HR只读简历.html','text/html');toast('已导出独立HR简历文件；不含内部台账与英语模块')};
function resumeConfig(){modal({title:'简历公开素材说明',html:`<p>简历自动读取标记公开的工作记录、项目和复盘。请在原始记录上调整公开开关。</p><p>当前公开记录：${db.records.filter(x=>x.public).length}；公开项目：${db.projects.filter(x=>x.public).length}；公开复盘：${db.reviews.filter(x=>x.public).length}</p><button data-page="records">打开工作记录</button>`})}
function publicWork(){page='records';publicMode=true;render();$('#main').insertAdjacentHTML('afterbegin',`<div class="card"><b>只读台账</b><p>仅显示公开工作记录；私密模块已隐藏。</p></div>`)}
function weekly(){let week=db.records.slice(0,7);return '# 周报草稿\n\n'+week.map(x=>`## ${x.date} ${x.title}\n${x.done||''}\n${x.issue?'风险：'+x.issue:''}`).join('\n\n')}
function mdReview(x){return `# 面试复盘\n公司：${x.company||''}\n日期：${x.date||''}\n\n## 亮点\n${x.highlights||''}\n\n## 不足\n${x.weakness||''}\n\n## 改进计划\n${x.plan||''}`}
function csv(arr,fields){let rows=[fields.join(',')];arr.forEach(x=>rows.push(fields.map(k=>'"'+String(x[k]??'').replace(/"/g,'""')+'"').join(',')));return rows.join('\n')}
function download(text,name,type){downloadBlob(new Blob([text],{type:type+';charset=utf-8'}),name)}function downloadBlob(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
function exportBackup(){let data={...db,backupDate:new Date().toISOString(),version:APP_CONFIG.version};download(JSON.stringify(data,null,2),'PMC工作台账备份.json','application/json')}
function importBackup(){let i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=()=>{let f=i.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{try{let x=JSON.parse(r.result);if(!confirm('导入将覆盖现有本地数据。确定继续？'))return;db={...fresh(),...x};const n=normalizeDb(db);if(n.downgraded)toast('部分旧数据格式不识别，已做兼容处理，建议备份后核对');if(window.PMCSTORE&&PMCSTORE.migrateMaterialsToRecords)PMCSTORE.migrateMaterialsToRecords();save();render();toast('备份导入成功')}catch(e){toast('JSON格式不正确')}};r.readAsText(f)};i.click()}
function importVocab(){let i=document.createElement('input');i.type='file';i.accept='.csv,text/csv';i.onchange=()=>{let f=i.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{let lines=r.result.split(/\r?\n/).filter(Boolean),head=lines.shift().split(',').map(x=>x.replace(/^"|"$/g,''));lines.forEach(line=>{let vals=line.match(/("[^"]*(?:""[^"]*)*"|[^,]*)/g)||[],obj={};head.forEach((h,j)=>obj[h]=(vals[j]||'').replace(/^"|"$/g,'').replace(/""/g,'"'));if(obj.word)db.vocab.push({...obj,id:id(),next:obj.next||nextReview(0)})});save();render();toast('CSV词汇导入完成')};r.readAsText(f)};i.click()}
function theme(){document.body.classList.toggle('dark');let dark=document.body.classList.contains('dark');if(dark){document.documentElement.style.setProperty('--bg','#17212d');document.documentElement.style.setProperty('--panel','#202d3a');document.documentElement.style.setProperty('--text','#e4edf5');document.documentElement.style.setProperty('--border','#394958')}else{['--bg','--panel','--text','--border'].forEach(k=>document.documentElement.style.removeProperty(k))}}
function help(){modal({title:'使用说明与风险提示',html:`<h3>本地存储与备份</h3><p>数据保存在浏览器LocalStorage。清理浏览器缓存、换设备或使用隐私模式可能导致数据丢失，请定期导出JSON备份。</p><h3>录音与语音</h3><p>录音依赖浏览器MediaRecorder与设备权限；语音转写依赖浏览器SpeechRecognition实现，可能使用浏览器/系统服务，不保证纯离线或各平台一致。录音文件不包含在JSON备份中，请单独下载保存。</p><h3>使用方式</h3><p>双击index.html即可尝试打开；语音、录音、导出等能力在部分浏览器中需要HTTPS或localhost。GitHub Pages部署提供HTTPS，建议正式使用。</p><h3>简历公开</h3><p>公开视图仅读取公开记录、项目与复盘；英语模块、面试台账和私密工作卡点不参与简历渲染。请勿在公开素材中写入个人敏感信息。</p><h3>CSV词汇模板</h3><p>字段建议：word,meaning,category,tags,example,state,next</p>`})}
function mobileMenu(){modal({title:'快捷导航',html:nav.map(([ic,n,p])=>`<div class="navitem" style="color:var(--text)" data-page="${p}">${ic} ${n}</div>`).join('')+`<div class="toolbar"><button data-action="export">备份</button><button data-action="import">导入</button><button data-action="help">帮助</button></div>`});bindMain()}
/* ===== 统一发音设置：口音（美音/英音）× 性别（女/男），全站共用 ===== */
const VOICE_KEY='pmc_voice_pref';
const VOICE_FEMALE=/samantha|zira|aria|jenny|michelle|hazel|susan|karen|moira|tessa|fiona|serena|female|woman|xiaoxiao|xiaoyi|libby|sonia|nicky|veena|ava|allison|joanna|kendra|kimberly|salli|ivy|emma|amy|maisie|google us english|google uk english female/i;
const VOICE_MALE=/david|mark|guy|george|daniel|alex\b|fred|ravi|tom\b|ryan|male|man\b|guy|james|eric|christopher|brian|arthur|oliver|thomas|liam|brandon|matthew|justin|joey|stephen|carter|davis|andrew|guy/i;
window.PMC_VOICE={
  get(){
    let p={accent:'en-US',gender:'female',rate:1};
    try{Object.assign(p,JSON.parse(localStorage.getItem(VOICE_KEY)||'{}'))}catch(e){}
    return p;
  },
  set(patch){
    const p=Object.assign(this.get(),patch||{});
    try{localStorage.setItem(VOICE_KEY,JSON.stringify(p))}catch(e){}
    return p;
  },
  all(){try{return (window.speechSynthesis?window.speechSynthesis.getVoices():[])||[]}catch(e){return[]}},
  /* 只统计英语语音，供界面显示“本机可选 N 个” */
  english(){return this.all().filter(v=>/^en([-_]|$)/i.test(v.lang||''))},
  resolve(pref){
    const p=Object.assign(this.get(),pref||{});
    const want=/gb|uk/i.test(p.accent||'')?'en-GB':'en-US';
    const list=this.english();
    const sameAccent=list.filter(v=>new RegExp(want.replace('-','[-_]'),'i').test(v.lang||''));
    const fem=p.gender!=='male';
    const pick=(arr)=>arr.find(v=>fem?VOICE_FEMALE.test(v.name||''):VOICE_MALE.test(v.name||''))
      || arr.find(v=>fem?!VOICE_MALE.test(v.name||''):!VOICE_FEMALE.test(v.name||''));
    return pick(sameAccent)||pick(list)||null;
  },
  label(){
    const p=this.get(),v=this.resolve();
    return `${p.accent==='en-GB'?'英音':'美音'} · ${p.gender==='male'?'男声':'女声'}${v?`（${v.name}）`:'（系统默认）'}`;
  },
  speak(text,opt){
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){if(window.PMCSTORE&&PMCSTORE.toast)PMCSTORE.toast('浏览器不支持朗读，请用 Chrome/Edge');return false}
    const o=opt||{},p=this.get(),v=this.resolve();
    const run=()=>{
      try{
        const u=new SpeechSynthesisUtterance(String(text||''));
        u.lang=v?v.lang:(p.accent==='en-GB'?'en-GB':'en-US');
        if(v)u.voice=v;
        u.rate=o.rate||p.rate||1;u.pitch=o.pitch||1;
        if(o.onend)u.onend=o.onend;
        window.speechSynthesis.speak(u);
        return true;
      }catch(e){console.warn('[voice] speak',e);return false}
    };
    /* 首次进入时 voices 可能还没加载完 */
    if(!this.all().length){
      let done=false;
      const fire=()=>{if(done)return;done=true;run()};
      try{window.speechSynthesis.onvoiceschanged=fire}catch(e){}
      setTimeout(fire,400);
      return true;
    }
    return run();
  }
};
function speak(text){if(!window.speechSynthesis){toast('浏览器不支持朗读');return}window.speechSynthesis.cancel();window.PMC_VOICE.speak(text)}
/* 发音音色选择面板：口音 × 性别，即时试听并记住 */
function voicePanel(){
  const p=window.PMC_VOICE.get();
  const opts=(accent,gender,label)=>{
    const v=PMC_VOICE.resolve({accent,gender});
    return `<button class="small ${p.accent===accent&&p.gender===gender?'primary':''}" data-action="voice-set" data-id="${accent}|${gender}">${label}${v?` · ${v.name}`:''}</button>`;
  };
  const m=modal({title:`${I.volume||''} 朗读音色设置`,html:`
    <p class="muted">用浏览器自带语音朗读，免费、不联网。本机可用英语语音 ${PMC_VOICE.english().length} 个。</p>
    <div style="margin:8px 0"><b>美式发音（en-US）</b><div class="toolbar">${opts('en-US','female','女声')}${opts('en-US','male','男声')}</div></div>
    <div style="margin:8px 0"><b>英式发音（en-GB）</b><div class="toolbar">${opts('en-GB','female','女声')}${opts('en-GB','male','男声')}</div></div>
    <div style="margin:8px 0"><b>语速</b><div class="toolbar">
      <button class="small" data-action="voice-rate" data-id="0.75">慢 0.75</button>
      <button class="small" data-action="voice-rate" data-id="0.9">0.9</button>
      <button class="small" data-action="voice-rate" data-id="1">正常 1.0</button>
      <button class="small" data-action="voice-rate" data-id="1.15">快 1.15</button>
    </div></div>
    <div class="toolbar"><button class="primary" data-action="voice-test">${I.play||''} 试听这段（含英/美音关键词）</button></div>
    <p class="muted">当前：${esc(PMC_VOICE.label())} · 语速 ${p.rate||1}</p>`});
  return m;
}
const VOICE_DEMO='Schedule, supplier and shipment are the key words in our weekly meeting. Please confirm the delivery date.';
/* 闪卡键盘操作：空格翻面，左右切卡 */
document.addEventListener('keydown',e=>{
  if(!document.querySelector('#engtab'))return;
  const tag=(e.target&&e.target.tagName||'').toLowerCase();
  if(tag==='input'||tag==='textarea'||tag==='select'||(e.target&&e.target.isContentEditable))return;
  if(e.key===' '){e.preventDefault();action('flash-flip');}
  else if(e.key==='ArrowRight'){action('flash-next');}
  else if(e.key==='ArrowLeft'){action('flash-prev');}
});
function essaySave(){ }
function resumeTemplate(){ }
function resumeText(){return $('#resumePreview')?.innerText||''}
function addFile(){ }
// V2 incremental upgrade layer: attachment vault, achievement cards, richer snapshots, project links.
(function(){
  if(typeof db==='undefined') return;
  const V2KEY='pmc_erp_v2_migration';
  db.achievementCards=db.achievementCards||[]; db.attachments=db.attachments||[];
  db.snapshots=db.snapshots||[]; db.vocab=db.vocab||[];
  nav.push(['📎','附件证据库','attachments','附件']); nav.push(['🏆','简历成果卡','achievements','成果']);
  const originalPageView=pageView;
  pageView=function(){if(publicMode&&!['resume','records'].includes(page))page='resume';if(page==='attachments')return attachmentsPage();if(page==='achievements')return achievementsPage();return originalPageView()};
  const originalAction=action;
  action=function(a,idv){if(a==='achv-from-record'){achvFromRecord(idv);return}if(a==='v2-add-file'){uploadFiles();return}if(a==='v2-open-file'){openFile(idv);return}if(a==='v2-delete-file'){deleteAttachment(idv);return}if(a==='v2-new-achievement'||a==='v2-edit-achievement'){achievementForm(a==='v2-edit-achievement'?db.achievementCards.find(x=>x.id===idv):null);return}if(a==='v2-sync-achievement'){const c=db.achievementCards.find(x=>x.id===idv);if(c){c.sourceSig=achvSrc(c).sig;c.sourceCheckedAt=new Date().toISOString();save();toast('已核对最新来源记录');render()}return}if(a==='v2-delete-achievement'){const c=db.achievementCards.find(x=>x.id===idv);const st=c?achvSrc(c):{n:0};if(!confirm(`删除这张成果卡「${c?c.title||c.id:idv}」？\n${st.n?`来源记录 ${st.n} 条保留在工作台账，不会被删除。\n`:''}此操作不可恢复。`))return;db.achievementCards=db.achievementCards.filter(x=>x.id!==idv);save();render();return}if(a==='v2-export-achievements'){download(JSON.stringify(db.achievementCards,null,2),'简历成果卡.json','application/json');return}if(a==='v2-view-src'){viewAchvSrc(idv);return}originalAction(a,idv)};
  const oldSave=save;save=function(o){try{db.version=2;db.v2UpdatedAt=new Date().toISOString();}catch{}oldSave(o)};
  function attachmentsPage(){let list=db.attachments.filter(x=>!publicMode||x.public);let q=searchTerm.toLowerCase();list=list.filter(x=>!q||JSON.stringify(x).toLowerCase().includes(q));
    const byProj=list.reduce((m,a)=>{const k=a.project||'未关联项目';(m[k]=m[k]||[]).push(a);return m},{});
    const attCard=a=>{const refs=attRefRecords(a.id);
      const refHtml=refs.length?`<div class="muted" style="margin-top:3px">引用：${refs.map(r=>`<button class="small" data-action="view-record" data-id="${r.id}">${esc(r.title||r.id)}</button>`).join('、')}</div>`:'';
      return `<div class="recordcard"><div class="recordtop"><b>${esc(a.name||a.id)}</b>${pubBadge(a.public)}</div><div class="muted">${esc(a.date||'')} · ${esc(a.type||'')} · ${esc(a.project||'未关联')}</div>${a.tags?`<div>${tagBadges(a.tags)}</div>`:''}${refHtml}<div class="toolbar"><button class="small" data-action="v2-open-file" data-id="${a.id}">打开/下载</button><button class="small" data-action="v2-delete-file" data-id="${a.id}">删除</button></div></div>`;};
    const rows=list.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.type||'')}</td><td>${esc(x.project||'未关联')}</td><td>${esc(x.tags||'')}</td><td>${pubBadge(x.public)}</td><td><button class="small" data-action="v2-open-file" data-id="${x.id}">打开/下载</button><button class="small" data-action="v2-delete-file" data-id="${x.id}">删除</button></td></tr>`).join('');
    const groups=Object.entries(byProj).map(([k,v])=>`<div class="card" style="margin-bottom:10px"><h3 class="sectiontitle">${esc(k)} <em>${v.length} 个</em></h3>${v.map(a=>{const refs=attRefRecords(a.id);const refHtml=refs.length?`<div class="muted" style="margin-top:3px">引用：${refs.map(r=>`<button class="small" data-action="view-record" data-id="${r.id}">${esc(r.title||r.id)}</button>`).join('、')}</div>`:'';return `<div class="rowitem"><div><b>${esc(a.name)}</b><div class="muted">${esc(a.date||'')} · ${esc(a.type||'')}</div>${refHtml}</div></div><span class="nowrap"><button class="small" data-action="v2-open-file" data-id="${a.id}">打开/下载</button><button class="small danger" data-action="v2-delete-file" data-id="${a.id}">删除</button></span></div>`}).join('')}</div>`).join('');
    return `${head('附件证据库','V2｜统一管理文件、关联项目与工作单据，公开附件可用于成果输出')}<div class="toolbar"><button class="primary" data-action="v2-add-file">＋ 上传附件</button><button data-action="export">备份业务数据</button></div><div class="card"><div class="tablewrap"><table><thead><tr><th>文件名</th><th>类型</th><th>项目关联</th><th>标签</th><th>公开状态</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div><div class="mobilecards">${list.map(attCard).join('')}</div>${list.length?'':'<div class="empty"><b>附件库还是空的</b><span>点「＋ 上传附件」建立证据索引；附件本体存于 IndexedDB，完整备份会打包本体，业务数据 JSON 与 CSV 不含二进制。</span></div>'}</div><div class="card"><h3 class="sectiontitle">${I.attach||''} 按项目分组</h3>${groups||'<div class="empty"><b>还没有按项目归类的附件</b><span>上传时选一个关联项目，这里会自动按项目分组。</span></div>'}</div>`}
  /* 成果卡 ↔ 来源记录 变更检测：保存时记指纹，渲染时对比，用于提示“原记录已改” */
  function achvSrc(x){
    try{
      const ids=String(x.sourceIds||'').split(/[,，\s、]+/).filter(Boolean);
      if(!ids.length)return {n:0,sig:''};
      const rs=ids.map(i=>db.records.find(r=>r.id===i)).filter(Boolean);
      if(!rs.length)return {n:0,sig:''};
      const raw=rs.map(r=>[r.id,r.date,r.title,r.done||'',r.issue||'',r.project||''].join('\u0001')).join('\u0002');
      let h=0;for(let i=0;i<raw.length;i++)h=(h*31+raw.charCodeAt(i))>>>0;
      return {n:rs.length,sig:String(h),list:rs};
    }catch(e){return {n:0,sig:''}}
  }
  function achievementsPage(){let cards=db.achievementCards.filter(x=>!publicMode||x.public);return `${head('简历成果卡','V2｜将工作记录整理为可复用成果，不直接覆盖原始记录')}<div class="toolbar"><button class="primary" data-action="v2-new-achievement">＋ 新建成果卡</button><button data-action="v2-export-achievements">导出JSON</button></div><div class="grid2">${cards.map(x=>{const st=achvSrc(x);const stale=!!(st.n&&x.sourceSig&&x.sourceSig!==st.sig);return `<div class="card"><div class="recordtop"><h3>${esc(x.title)}</h3>${pubBadge(x.public)}</div><p style="white-space:pre-line">${esc(x.summary||'')}</p><div class="muted">模板：${esc(x.scenario||'PMC新品计划')} · 项目：${esc(x.project||'未关联')}</div><p><b>行动：</b>${esc(x.action||'')}</p><p><b>方法：</b>${esc(x.method||'')}</p><p><b>结果：</b>${esc(x.result||'')}</p><p><b>证据：</b>${esc(x.evidence||x.sourceIds||'')}${st.n?` <button class="small" data-action="v2-view-src" data-id="${x.id}">${I.attach||''} 查看 ${st.n} 条来源记录</button>`:''}</p>${stale?'<div class="notice warn">⚠️ 来源记录已更新，本卡的“结果/证据”可能已过期，请核对后点「同步来源」。</div>':''}<div class="toolbar"><button class="small" data-action="v2-edit-achievement" data-id="${x.id}">编辑</button>${st.n?`<button class="small" data-action="v2-sync-achievement" data-id="${x.id}">同步来源</button>`:''}<button class="small danger" data-action="v2-delete-achievement" data-id="${x.id}">删除</button></div></div>`}).join('')||'<div class="empty"><b>还没有成果卡</b><span>点「＋ 新建成果卡」，或在一条工作记录里点「转成果卡」；建议每周整理一次。</span></div>'}</div>`}
  function achievementForm(x){let fields=[{key:'title',label:'成果标题',required:true},{key:'scenario',label:'简历模板场景',type:'select',options:['PMC新品计划','销售支持','供应链分析','项目管理']},{key:'project',label:'关联项目名称'},{key:'sourceIds',label:'来源记录/证据编号'},{key:'summary',label:'成果概述',type:'textarea',full:true},{key:'action',label:'行动内容',type:'textarea',full:true},{key:'method',label:'方法/工具',type:'textarea',full:true},{key:'result',label:'实际结果（只填写已核实数据）',type:'textarea',full:true},{key:'tags',label:'标签'},{key:'public',label:'对外公开',type:'checkbox'}];const editing=!!(x&&x.id);submitModal(editing?'编辑成果卡':'从记录生成成果卡',fields,x||{public:false,scenario:'PMC新品计划'},v=>{v.id=editing?x.id:id();v.public=!!v.public;v.sourceSig=achvSrc(v).sig;v.sourceCheckedAt=new Date().toISOString();if(editing){let before={...x};Object.assign(x,v);snap('成果卡',x,'编辑');x.history=x.history||[];x.history.push({at:new Date().toISOString(),before})}else{db.achievementCards.unshift(v);snap('成果卡',v,'新建')}})}
  function achvFirstLine(s){return String(s||'').split(/\n/).map(t=>t.trim()).filter(Boolean)[0]||''}
  function mapRecordToAchv(r){const method=[r.learn,r.insight].filter(Boolean).join('\n').trim();const summary=[r.title,achvFirstLine(r.done)].filter(Boolean).join('：');const tags=Array.isArray(r.tags)?r.tags:String(r.tags||'').split(/[,，、]/).map(t=>t.trim()).filter(Boolean);return {title:r.title||'',project:r.project||'',sourceIds:r.id||'',summary,action:r.done||'',method,result:'',tags:tags.join(', '),scenario:'PMC新品计划',public:false}}
  function achvFromRecord(rid){const r=db.records.find(x=>x.id===rid);if(!r){toast('未找到该记录');return}document.querySelectorAll('.modal').forEach(x=>x.remove());achievementForm(mapRecordToAchv(r))}
  function viewAchvSrc(idv){const c=db.achievementCards.find(x=>x.id===idv);if(!c){toast('未找到该成果卡');return}const st=achvSrc(c);if(!st.list||!st.list.length){toast('该成果卡没有关联记录');return}if(st.list.length===1){viewRecord(st.list[0]);return}const rows=st.list.map((r,i)=>`<div class="recordcard" style="margin-bottom:8px"><b>${esc(r.title||r.id)}</b><div class="muted">${esc(r.date||'')} · ${esc(r.id)}</div><button class="small" data-src-open="${i}">查看记录</button></div>`).join('');const m=modal({title:'来源记录（'+st.list.length+'）',html:rows});m.querySelectorAll('[data-src-open]').forEach(b=>b.onclick=()=>{m.remove();viewRecord(st.list[+b.dataset.srcOpen])})}
  // Attachments: binary stored in IndexedDB, metadata in the existing application store.
  let vaultDB;function openVault(){return new Promise((resolve,reject)=>{let req=indexedDB.open('PMC_ERP_V2_Vault',1);req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'});req.onsuccess=()=>{vaultDB=req.result;resolve(vaultDB)};req.onerror=()=>reject(req.error);})}
  async function uploadFiles(){let inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.onchange=async()=>{if(!inp.files?.length)return;let m=modal({title:'附件关联设置',html:`<div class="field"><label>关联项目名称（可留空）</label><input id="v2Project"></div><div class="field"><label>标签</label><input id="v2Tags"></div><label><input id="v2Public" type="checkbox"> 对外公开（谨慎）</label><p class="muted">新附件默认私密。公开附件请确认不包含客户信息、内部文件或敏感内容。</p><button class="primary" id="v2Confirm">保存关联信息并上传</button>`});m.querySelector('#v2Confirm').onclick=async()=>{try{let vault=await openVault(),tx=vault.transaction('files','readwrite'),store=tx.objectStore('files');for(let f of inp.files){let aid=id(),blob=f;store.put({id:aid,blob,name:f.name,type:f.type,size:f.size});db.attachments.unshift({id:aid,name:f.name,type:f.type,size:f.size,project:$('#v2Project').value,tags:$('#v2Tags').value,public:$('#v2Public').checked,date:new Date().toISOString()});snap('附件',db.attachments[0],'上传')}tx.oncomplete=()=>{save();m.remove();render();toast('附件上传完成')};tx.onerror=()=>toast('附件写入失败')}catch(e){toast('附件存储失败：'+e)}}};inp.click()}
  async function openFile(aid){try{let vault=await openVault();let tx=vault.transaction('files','readonly');let req=tx.objectStore('files').get(aid);req.onsuccess=()=>{let f=req.result;if(!f){toast('未找到附件文件本体');return}let u=URL.createObjectURL(f.blob);let a=document.createElement('a');a.href=u;a.download=f.name;a.target='_blank';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}}catch(e){toast('读取附件失败')}}
  async function deleteAttachment(aid){
    const refs=(db.records||[]).filter(r=>Array.isArray(r.attachmentIds)&&r.attachmentIds.includes(aid));
    let msg='删除附件元数据与本地文件？此操作不可恢复。';
    if(refs.length)msg+=`\n⚠️ 被 ${refs.length} 条记录引用：${refs.map(r=>r.title||r.id).slice(0,3).join('、')}${refs.length>3?' 等':''}。删除后这些记录将丢失该附件。`;
    if(!confirm(msg))return;
    db.attachments=db.attachments.filter(x=>x.id!==aid);try{let vault=await openVault(),tx=vault.transaction('files','readwrite');tx.objectStore('files').delete(aid);tx.oncomplete=()=>{save();render()}}catch{save();render()}}
  // Click row actions are handled by original delegated binder. Provide download/open through metadata click affordance in future; current library focuses index/association.
  // Add an integrity-preserving backup note and V2 helper card to workbench.
  const oldDashboard=dashboard;dashboard=function(){let base=oldDashboard();return base.replace('</div></div>',`<div class="card"><h3>V2沉淀提醒</h3><p>附件证据库：${db.attachments.length} · 成果卡：${db.achievementCards.length}</p><div class="toolbar"><button data-page="attachments">附件库</button><button data-page="achievements">成果卡</button></div></div></div></div>`)};
  const oldResumePage=resumePage;resumePage=function(){let base=oldResumePage();let cards=db.achievementCards.filter(x=>x.public);if(publicMode)cards=cards.filter(x=>x.public);let block=cards.length?`<h3>成果卡</h3>${cards.map(x=>`<div><h4>${esc(x.title)}</h4><p style="white-space:pre-line">${esc(x.summary||'')}</p><p>${esc(x.action||'')} ${esc(x.method||'')}</p><p>${esc(x.result||'')}</p></div>`).join('')}`:'';return base.replace('</div>`','</div>'+block+'`')};
  // Upgrade review intervals to configurable schedule and improve existing cards without rewriting legacy data.
  nextReview=function(level){let schedule=[1,3,7,14,30,60];let d=new Date();d.setDate(d.getDate()+schedule[Math.max(0,Math.min(level,5))]);return d.toISOString().slice(0,10)};
  // Merge old V1 data safely; avoid destructive migration.
  try{if(!localStorage.getItem(V2KEY)){db.version=2;db.achievementCards=[];db.attachments=db.attachments||[];localStorage.setItem(V2KEY,'done');save()}}catch{}
  // backup warning to help user understand IndexedDB file bytes aren't included in legacy JSON backup
  const oldHelp=help;help=function(){oldHelp();setTimeout(()=>{let box=document.querySelector('.modalbox');if(box)box.insertAdjacentHTML('beforeend','<hr><h3>V2 备份口径说明</h3><p>① 完整 JSON 备份：业务数据 + 附件本体（Base64）一并打包，可完整恢复。② 业务数据 JSON：仅含业务集合，不含附件二进制本体。③ CSV：仅记录 / 词汇表格数据，用于分析交换，不等同完整系统备份。附件二进制存于 IndexedDB，重要附件请用完整备份或另存电脑 / 云盘。</p><p>成果卡独立于原始工作记录，可编辑简历表达，但不要虚构或未经核实的量化结果。</p>')},0)};
})();

// ===== V2.2 PMC_CORE bridge (phase 1): exposes internals for the V2.2 layer. Zero changes to V1 logic above. =====
window.PMC_CORE={
  db:()=>db, setDb:v=>{db=v}, save:(o)=>save(o), load, fresh, normalizeDb, splitTags, render:()=>render(), pageView:()=>pageView(),
  bindMain:()=>bindMain(), compactCardActions:()=>compactCardActions(), action:(a,i)=>action(a,i), snap, toast, esc, id, head, modal, submitModal, formHTML,
  download, csv, weekly, todoList, help:()=>help(), countOpen:()=>countOpen(),
  get page(){return page}, set page(v){page=v},
  get publicMode(){return publicMode}, set publicMode(v){publicMode=v},
  get searchTerm(){return searchTerm}, set searchTerm(v){searchTerm=v},
  get nav(){return nav},
  KEY
};

if(!window.PMC_V22_ACTIVE)render();
})();



