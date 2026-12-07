/* ============================================================
 * PMC 个人智能工作台 V2.2 · 全局多级导航 (v22-nav.js)
 * 一级/二级菜单 · 面包屑 · 菜单搜索 · 收藏 · 最近访问
 * 展开状态记忆 · 上次页面记忆 · 侧栏折叠 · 移动端抽屉与底部导航
 * 依赖：app.js(PMC_CORE) → v22-theme.js(PMCT)
 * ============================================================ */
window.PMCV22=(()=>{
  const C=()=>window.PMC_CORE;
  const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const UIKEY='pmc_v22_ui';
  let ui={closed:[],fav:[],recents:[],sbCollapsed:false,lastPage:'v22-home',drawerOpen:true,pendingTab:null};
  try{const s=JSON.parse(localStorage.getItem(UIKEY)||'null');if(s)ui={...ui,...s}}catch{}
  const persistUI=()=>{try{localStorage.setItem(UIKEY,JSON.stringify(ui))}catch{}};

  /* ---------- V1 页面（app.js 内部路由，含内联 V2 层的 attachments/achievements） ---------- */
  const V1PAGES={dashboard:'工作台驾驶舱',tags:'标签字典管理',records:'日常工作单据',projects:'新品项目管理',milestones:'齐套&上市跟踪',changes:'需求变更记录',skills:'能力与学习计划',jobs:'面试求职档案',english:'专业英语学习',resume:'简历成果输出',history:'历史快照',attachments:'附件证据库',achievements:'简历成果卡'};

  /* ---------- 导航树：10 个一级菜单 + 二级菜单（全部绑定真实页面） ---------- */
  const G=(id,icon,label,items)=>({id,icon,label,items});
  const I=(id,t,o={})=>({id,t,...o});
  const TAB=(page,type,value)=>({route:page,tab:{type,value}});
  const NAVTREE=[
    G('g1','🏠','工作台',[
      I('v22-home','工作台首页'),I('v22-today-todo','今日待办'),I('v22-today','今日工作概览'),I('v22-week','本周工作概览'),
      I('v22-projalert','项目进度提醒'),I('v22-studyalert','学习计划提醒'),I('v22-quick','快捷操作')]),
    G('g2','🗂️','工作素材管理',[
      I('v22-materials','个人素材数据库'),I('v22-material-new','每日素材录入',{phase:2}),I('v22-daily','日报生成',{phase:2}),I('v22-weekly','周报生成',{phase:2}),
      I('records','工作记录'),I('v22-chat-judge','群消息研判'),I('v22-workcal','工作日历'),I('v22-study-records','学习记录'),I('v22-insights','工作心得'),I('tags','素材分类与标签'),
      I('attachments','素材附件库'),I('v22-recycle','素材回收站',{phase:3})]),
    G('g3','📁','项目管理',[
      I('projects','项目总览'),I('v22-npi','新品NPI项目'),I('v22-project-init','项目立项信息'),I('v22-stage','项目阶段管理'),
      I('v22-progress','新品进度跟踪',{route:'milestones'}),I('milestones','里程碑管理'),I('v22-pilot','试产准备管理',{phase:5}),
      I('v22-materialready','物料齐套管理',{phase:5}),I('v22-demand','需求与订单跟踪',{phase:5}),I('changes','计划变更记录'),
      I('v22-exception','项目异常管理'),I('v22-retro','项目复盘',{phase:5}),I('v22-projectfiles','项目附件')]),
    G('g4','🏆','成果与能力管理',[
      I('achievements','成果总览'),I('v22-achv-cards','个人成果卡',{route:'achievements'}),I('v22-star','STAR成果提炼',{phase:5}),
      I('skills','能力画像'),I('v22-gap','能力差距分析'),I('v22-improve','能力提升计划',{route:'plans'}),I('plans','学习任务'),
      I('v22-sop','工作方法与SOP'),I('v22-growth','个人成长档案')]),
    G('g5','💼','求职与面试管理',[
      I('jobs','求职工作台'),I('v22-apps','投递记录',TAB('jobs','jobtab','apps')),I('v22-companies','企业信息'),
      I('v22-positions','岗位信息'),I('v22-interviewcal','面试日历'),I('v22-interviews','面试记录',TAB('jobs','jobtab','interviews')),
      I('v22-questions','面试问题库',TAB('jobs','jobtab','questions')),I('v22-reviews','面试复盘',TAB('jobs','jobtab','reviews')),
      I('v22-resume-versions','简历投递版本',{phase:5}),I('v22-jobstats','求职数据统计')]),
    G('g6','🇬🇧','英语学习中心',[
      I('english','英语学习首页'),I('v22-engdaily','每日学习任务'),I('v22-vocab','供应链英语词库',TAB('english','etab','vocab')),
      I('v22-wordbook','我的生词本'),I('v22-flash','单词卡片',TAB('english','etab','flash')),I('v22-review','间隔复习',TAB('english','etab','flash')),
      I('v22-wrongbook','错词本'),I('v22-essays','场景英语文章',TAB('english','etab','essays')),I('v22-dictation','打字默写 / 听写'),I('v22-shadow','英语跟读',TAB('english','etab','speaking')),
      I('v22-speaking','口语录音',TAB('english','etab','speaking')),I('v22-transcribe','语音转文字',TAB('english','etab','speaking')),
      I('v22-engretro','口语复盘'),I('v22-engstats','学习进度统计')]),
    G('g7','📄','简历与个人档案',[
      I('v22-profile','我的个人档案'),I('v22-resume-pmc','PMC新品计划简历',{route:'resume'}),I('v22-resume-sales','销售支持简历',{route:'resume'}),
      I('v22-resume-config','简历成果配置'),I('v22-resume-preview','简历实时预览',{route:'resume'}),I('v22-resume-versions2','简历版本管理',{phase:5}),
      I('v22-public','公开内容管理'),I('v22-hr','HR只读视图'),I('v22-resume-export','简历导出')]),
    G('g8','🤖','AI智能助手',[
      I('v22-aihome','AI助手首页',{phase:3}),I('v22-ai-daily','AI日报生成',{phase:3}),I('v22-ai-weekly','AI周报生成',{phase:3}),
      I('v22-ai-todo','AI待办拆解',{phase:3}),I('v22-ai-minutes','AI会议纪要',{phase:3}),
      I('v22-ai-achv','AI成果提炼',{phase:3}),I('v22-ai-issue','AI问题分析',{phase:3}),I('v22-ai-retro','AI项目复盘',{phase:3}),
      I('v22-ai-resume','AI简历优化',{phase:4}),I('v22-ai-interview','AI面试辅导',{phase:4}),I('v22-ai-english','AI英语学习',{phase:4}),
      I('v22-ai-history','AI对话历史',{phase:4})]),
    G('g9','📊','数据中心',[
      I('v22-stats-work','工作数据统计'),I('v22-stats-proj','项目数据统计'),I('v22-stats-npi','新品进度分析'),
      I('v22-stats-achv','工作成果统计'),I('v22-stats-study','学习数据分析'),
      I('v22-backup','数据备份',{route:'v21backup'}),I('v22-restore','数据恢复',{route:'v21backup'}),
      I('v22-import','数据导入',{route:'v21backup'}),I('v22-export','数据导出',{route:'v21backup'})]),
    G('g10','⚙️','系统设置',[
      I('v22-profileset','个人信息设置',{route:'v22-profile'}),I('v22-theme','外观与主题'),I('v22-navsettings','导航栏设置'),
      I('v22-homelayout','首页布局设置'),I('v22-aiconfig','AI模型配置',{phase:4}),I('v22-aiprompts','AI提示词管理',{phase:4}),
      I('v22-storage','数据存储设置'),I('v22-privacy','隐私与公开权限'),I('v22-attachmgr','附件管理',{route:'attachments'}),
      I('v22-backupstrategy','数据备份策略'),I('v22-sysinfo','系统信息'),I('v22-help','使用帮助',{action:'help'})])
  ];
  /* v22-resume-versions 在 G5 中已存在，G7 中改用 v22-resume-versions2 去重 */

  const PAGES={};                 // id -> {title, group, render(), phase?, after?}
  const registerPage=(id,meta)=>{PAGES[id]=meta};
  const routeOf=id=>{ for(const g of NAVTREE){for(const it of g.items){if(it.id===id)return {it,group:g}} } return null };
  const labelOf=id=>{ const r=routeOf(id); if(r)return r.it.t; return V1PAGES[id]||PAGES[id]?.title||id };
  const groupOf=id=>{ const r=routeOf(id); if(r)return r.group.label; return (PAGES[id]?.group)||'页面' };

  /* ---------- 顶部/侧栏/抽屉外壳 ---------- */
  function shell(){
    const pub=C().publicMode;
    return `<div class="v22-shell">
    <header class="v22-topbar">
      <button class="v22-icobtn" id="v22MenuBtn" title="菜单">☰</button>
      <div class="v22-brand"><span class="logo">💎</span><span class="bt">PMC工作台 · 免费公开版</span><span class="ver">V3.1</span></div>
      <div class="v22-search"><input id="v22Search" placeholder="搜索记录、项目、词汇、面试…" value="${esc(C().searchTerm)}"></div>
      <div class="v22-topactions">
        <button class="tbtn v22-cmdbtn" id="v22CmdBtn" title="全局命令面板（⌘K / Ctrl+K）">⌘ <span class="k">K</span></button>
        <button class="tbtn ai" id="v22AIBtn">✨ AI指令</button>
        <button class="tbtn ${pub?'on':''}" id="v22ModeBtn">${pub?'👁 简历视图':'🔒 自用系统'}</button>
        <button class="tbtn" id="v22ThemeBtn" title="外观与主题">🎨</button>
        <button class="tbtn" id="v22BackupBtn" title="数据备份">⬇️</button>
        <button class="tbtn" id="v22HelpBtn" title="帮助">❔</button>
        <button class="tbtn desktoponly" id="v22DrawerBtn" title="辅助信息">ℹ</button>
      </div>
    </header>
    <div class="v22-globalbar" id="v22GlobalBar">
      <span class="gb-label">✨ <b>AI智能工作指令</b></span>
      <input id="v22GlobalInput" placeholder="直接告诉系统你想做什么，例如：记录今天的新品进度、修改昨天的工作记录、生成本周周报……">
      <button class="primary" id="v22GlobalSend">发送 ↵</button>
      <button id="v22GlobalHistory" title="历史指令">🕘</button>
    </div>
    <div class="v22-body">
      <aside class="v22-sidebar" id="v22Sidebar">
        <div class="v22-navsearch"><input id="v22MenuSearch" placeholder="搜索菜单…"><button class="navcmpbtn ${ui.compact?'on':''}" id="v22CompactNav" title="精简导航：隐藏 P3 及以后的规划页">⇕</button></div>
        <div id="v22Fav"></div>
        <nav id="v22Nav">${navHTML()}</nav>
      </aside>
      <main class="v22-main">
        <div class="v22-crumb" id="v22Crumb"></div>
        <div id="v24ComposerHost"></div>
        <div id="main"></div>
      </main>
      <aside class="v22-drawer ${ui.drawerOpen?'':'closed'}" id="v22Drawer">${drawerHTML()}</aside>
    </div>
    <div class="v22-mask" id="v22Mask"></div>
    <nav class="mobiletabs">${[['v22-home','⌂','工作台'],['records','📝','记录'],['__add','＋','新增'],['english','🇬🇧','英语'],['__menu','☰','更多']]
      .map(([p,i,n])=>`<button data-mtab="${p}" class="${C().page===p?'active':''}"><span>${i}</span>${n}</button>`).join('')}</nav>
  </div>`;
  }
  function navHTML(q=''){
    return NAVTREE.map(g=>{
      const items=g.items.filter(it=>!q||it.t.toLowerCase().includes(q)||g.label.includes(q))
        .filter(it=>q||!ui.compact||!(it.phase>=3));
      if(!items.length)return '';
      const closed=ui.closed.includes(g.id)&&!q;
      return `<div class="navgroup ${closed?'closed':''}" data-group="${g.id}">
        <div class="navgroup-head" data-gtoggle="${g.id}"><span class="chev">▾</span><span class="gic">${g.icon}</span><span class="gt">${g.label}</span><span class="gcount">${items.length}</span></div>
        <div class="navgroup-items">${items.map(it=>itemHTML(it)).join('')}</div></div>`;
    }).join('');
  }
  function itemHTML(it){
    const cur=C().page, active=cur===it.id||(it.route&&cur===it.route);
    const fav=ui.fav.includes(it.id);
    return `<div class="navitem ${active?'active':''}" data-nav="${it.id}" title="${esc(it.t)}">
      <span class="ni-t">${esc(it.t)}${it.phase?`<em class="phasechip">P${it.phase}</em>`:''}</span>
      <button class="favbtn ${fav?'on':''}" data-fav="${it.id}" title="收藏">${fav?'★':'☆'}</button></div>`;
  }
  function favHTML(){
    if(!ui.fav.length)return '';
    return `<div class="v22-favbox"><div class="favtitle">⭐ 常用收藏</div>${ui.fav.map(id=>{
      const r=routeOf(id);if(!r)return '';const a=C().page===id?'active':'';
      return `<div class="navitem fav ${a}" data-nav="${id}"><span class="ni-t">${esc(r.it.t)}</span></div>`}).join('')}</div>`;
  }
  function drawerHTML(){
    const db=C().db();
    const rec=ui.recents.slice(0,8).map(id=>`<div class="navitem" data-nav="${id}"><span class="ni-t">${esc(labelOf(id))}</span></div>`).join('')||'<div class="muted">暂无访问记录</div>';
    return `<div class="dbox"><h3>🕒 最近访问</h3>${rec}</div>
    <div class="dbox"><h3>📈 数据概览</h3><div class="dgrid">
      <div class="dcell"><b>${db.records.length}</b><span>工作记录</span></div><div class="dcell"><b>${db.projects.length}</b><span>项目</span></div>
      <div class="dcell"><b>${db.attachments.length}</b><span>附件</span></div><div class="dcell"><b>${db.achievementCards.length}</b><span>成果卡</span></div>
      <div class="dcell"><b>${db.vocab.length}</b><span>词汇</span></div><div class="dcell"><b>${db.applications.length}</b><span>投递</span></div></div></div>
    <div class="dbox"><h3>⚠️ 待办提醒</h3><div id="v22DrawerTodo">${C().todoList()}</div></div>`;
  }

  /* ---------- 渲染主流程 ---------- */
  function renderApp(){
    const c=C();
    if(c.publicMode&&!['resume','records'].includes(c.page)){c.page='resume'}
    document.body.innerHTML=shell();
    $('#v22Fav').innerHTML=favHTML();
    renderMain();
    bindChrome();
    persistUI();
  }
  function renderMain(){
    const c=C(), page=c.page;
    const meta=PAGES[page];
    const html=meta?meta.render():c.pageView();
    $('#main').innerHTML=html;
    try{c.bindMain()}catch{}
    /* v22/v21 动作交由 V22ACTION 分发（V1 bindMain 不认识这些代码） */
    document.querySelectorAll('[data-action]').forEach(el=>{const a=el.dataset.action;
      if(a&&(a.startsWith('v22-')||a.startsWith('v21-')))el.onclick=null});
    /* 深链 V1 页内 Tab */
    const tab=ui.pendingTab;ui.pendingTab=null;
    if(tab){const el=document.querySelector(`[data-${tab.type}="${tab.value}"]`);if(el&&el.onclick)el.onclick()}
    /* 面包屑与导航高亮 */
    const crumbEl=$('#v22Crumb');
    if(crumbEl)crumbEl.innerHTML=`<span class="c1">${esc(groupOf(page))}</span><span class="sep">›</span><span class="c2">${esc(labelOf(page))}</span>
      <span class="crumb-right">${c.publicMode?'<span class="badge public">简历视图·仅公开内容</span>':''}<span class="muted" style="font-size:12px">${new Date().toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</span></span>`;
    window.scrollTo(0,0);
  }
  function navigate(id){
    const c=C();
    if(id==='__add'){c.action('new-record');return}
    if(id==='__menu'){document.body.classList.add('nav-open');return}
    const route=id&&routeOf(id), v1=V1PAGES[id]!==undefined, meta=PAGES[id];
    if(!route&&!v1&&!meta)return;
    if(c.publicMode&&!['resume','records'].includes(id)){c.toast&&c.toast('简历视图下仅可访问简历与公开记录');return}
    const target=route&&route.it.route?route.it.route:id;
    c.page=target;
    if(route&&route.it.tab)ui.pendingTab=route.it.tab;
    if(route&&route.it.action==='help'){c.help();return}
    ui.lastPage=target;
    if(!ui.recents.includes(target))ui.recents.unshift(target);ui.recents=ui.recents.filter(x=>V1PAGES[x]||PAGES[x]).slice(0,12);
    document.body.classList.remove('nav-open');
    renderApp();
  }

  /* ---------- 外壳事件 ---------- */
  function bindChrome(){
    const c=C(), $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
    $$('#v22Nav .navgroup-head').forEach(h=>h.onclick=()=>{const g=h.dataset.gtoggle;
      ui.closed=ui.closed.includes(g)?ui.closed.filter(x=>x!==g):[...ui.closed,g];
      h.parentElement.classList.toggle('closed');persistUI()});
    $$('#v22Fav .navitem').forEach(n=>n.onclick=()=>navigate(n.dataset.nav));
    $$('[data-fav]').forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.fav;
      ui.fav=ui.fav.includes(id)?ui.fav.filter(x=>x!==id):[...ui.fav,id];
      $('#v22Fav').innerHTML=favHTML();$$('#v22Fav .navitem').forEach(n=>n.onclick=()=>navigate(n.dataset.nav));persistUI()});
    const rebindNav=()=>{ $$('#v22Nav .navitem').forEach(n=>n.onclick=ev=>{if(ev.target.dataset.fav)return;navigate(n.dataset.nav)});
      $$('#v22Nav [data-fav]').forEach(b=>b.onclick=ev=>{ev.stopPropagation();const id=b.dataset.fav;
        ui.fav=ui.fav.includes(id)?ui.fav.filter(x=>x!==id):[...ui.fav,id];
        $('#v22Fav').innerHTML=favHTML();$$('#v22Fav .navitem').forEach(n=>n.onclick=()=>navigate(n.dataset.nav));persistUI()}) };
    rebindNav();
    $('#v22MenuSearch').oninput=e=>{$('#v22Nav').innerHTML=navHTML(e.target.value.trim().toLowerCase());rebindNav()};
    /* 全局命令面板（⌘K）：点顶栏按钮唤起；模块未加载时给出提示，不静默失败 */
    const cmdBtn=$('#v22CmdBtn');
    if(cmdBtn)cmdBtn.onclick=()=>{if(window.PMCP&&PMCP.open)PMCP.open();else if(c.toast)c.toast('命令面板模块未加载')};
    /* 精简导航：隐藏 P3+ 规划页，减少 106 项平铺的压迫感 */
    const cmpBtn=$('#v22CompactNav');
    if(cmpBtn)cmpBtn.onclick=()=>{ui.compact=!ui.compact;cmpBtn.classList.toggle('on',ui.compact);
      $('#v22Nav').innerHTML=navHTML();rebindNav();persistUI();
      if(c.toast)c.toast(ui.compact?'精简导航：已隐藏 P3+ 规划页':'已显示全部导航项')};
    $('#v22MenuBtn').onclick=()=>{if(matchMedia('(max-width:900px)').matches)document.body.classList.toggle('nav-open');
      else{ui.sbCollapsed=!ui.sbCollapsed;document.body.classList.toggle('sbcollapsed',ui.sbCollapsed);persistUI()}};
    $('#v22Mask').onclick=()=>document.body.classList.remove('nav-open');
    let t=null;
    $('#v22Search').oninput=e=>{clearTimeout(t);t=setTimeout(()=>{c.searchTerm=e.target.value;
      $('#main').innerHTML=PAGES[c.page]?PAGES[c.page].render():c.pageView();
      try{c.bindMain()}catch{}},200)};
    $('#v22MenuSearch').oninput=e=>{$('#v22Nav').innerHTML=navHTML(e.target.value.trim().toLowerCase());
      $$('#v22Nav .navitem').forEach(n=>n.onclick=ev=>{if(ev.target.dataset.fav!==undefined)return;navigate(n.dataset.nav)});
      $$('#v22Nav .navgroup-head').forEach(h=>h.onclick=()=>{});};
    $('#v22ModeBtn').onclick=()=>{c.publicMode=!c.publicMode;c.page=c.publicMode?'resume':'v22-home';renderApp()};
    $('#v22ThemeBtn').onclick=()=>navigate('v22-theme');
    $('#v22BackupBtn').onclick=()=>navigate('v21backup');
    $('#v22HelpBtn').onclick=()=>c.help();
    $('#v22AIBtn').onclick=()=>{if(window.PMCNL&&window.PMCNL.open)window.PMCNL.open();else navigate('v22-aihome')};
    $('#v22DrawerBtn')?.addEventListener('click',()=>{ui.drawerOpen=!ui.drawerOpen;$('#v22Drawer').classList.toggle('closed',!ui.drawerOpen);persistUI()});
    $$('.mobiletabs [data-mtab]').forEach(b=>b.onclick=()=>navigate(b.dataset.mtab));
    /* 全局智能输入框（阶段3的 NL 模块挂载；未加载时给出明确提示，不假装执行） */
    if(window.PMCNL&&window.PMCNL.bindGlobal)window.PMCNL.bindGlobal();
    else if($('#v22GlobalSend'))$('#v22GlobalSend').onclick=()=>{if(window.PMC_CORE.toast)window.PMC_CORE.toast('智能指令模块未加载，请使用各模块表单操作')};
  }

  /* ---------- 全局委托：data-page / data-action（未被 V1 bindMain 接管的元素） ---------- */
  document.addEventListener('click',e=>{
    const pg=e.target.closest('[data-page]');
    if(pg&&!pg.onclick){navigate(pg.dataset.page);return}
    /* 页面内容区里的 data-nav 快捷跳转（侧栏内由 rebindNav 单独绑定，避免重复渲染） */
    const nv=e.target.closest('[data-nav]');
    if(nv&&!nv.closest('#v22Nav')&&!nv.closest('#v22Fav')&&!nv.closest('#v22Drawer')&&!nv.dataset.page){navigate(nv.dataset.nav);return}
    const ac=e.target.closest('[data-action]');
    if(ac&&!ac.onclick&&window.V22ACTION)V22ACTION(ac.dataset.action,ac.dataset.id);
  });

  /* ---------- 启动 ---------- */
  function init(){
    const c=C();
    const start=(V1PAGES[ui.lastPage]||PAGES[ui.lastPage]||routeOf(ui.lastPage))?ui.lastPage:'v22-home';
    c.page=start;
    renderApp();
  }
  return {renderApp,renderMain,navigate,registerPage,PAGES,NAVTREE,V1PAGES,init,ui,persistUI,
    get current(){return C().page},labelOf,groupOf};
})();
