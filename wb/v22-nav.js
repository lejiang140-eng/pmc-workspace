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
  const M=(p)=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const T=(p)=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const TIC={
    menu:T('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    sparkles:T('<path d="M12 3l1.7 4.6L18.3 9l-4.6 1.7L12 15.3 10.3 10.7 5.7 9l4.6-1.4L12 3z"/>'),
    eye:T('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    lock:T('<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    palette:T('<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="14" r="1.1" fill="currentColor" stroke="none"/>'),
    download:T('<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
    help:T('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-.9 1-.9 1.8"/><circle cx="12" cy="16.5" r=".5" fill="currentColor" stroke="none"/>'),
    info:T('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".5" fill="currentColor" stroke="none"/>'),
    clock:T('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    star:T('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.8 6.6 20l1-6.1L3.2 9.5l6.1-.9z"/>'),
    chart:T('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    search:T('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>')
  };
  const MIC={
    home:M('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>'),
    rec:M('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    add:M('<path d="M12 5v14M5 12h14"/>'),
    eng:M('<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>'),
    menu:M('<path d="M4 7h16M4 12h16M4 17h16"/>')
  };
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
      I('v22-home','工作台首页'),I('v22-today','今日工作概览'),I('v22-week','本周工作概览')]),
    G('g2','🗂️','工作素材管理',[
      I('v22-daily','日报生成',{phase:2}),I('v22-weekly','周报生成',{phase:2}),
      I('records','工作记录'),I('v22-timeline','统一事项时间线'),I('v22-chat-judge','群消息研判'),I('v22-workcal','工作日历'),I('tags','素材分类与标签'),
      I('attachments','素材附件库'),I('v22-recycle','素材回收站',{phase:3})]),
    G('g3','📁','项目管理',[
      I('projects','项目总览'),I('milestones','里程碑管理'),I('v22-exception','项目异常管理'),
      I('v22-materialready','物料齐套管理',{phase:5}),I('v22-retro','项目复盘',{phase:5}),
      I('v22-pilot','试产准备管理',{phase:5}),I('v22-demand','需求与订单跟踪',{phase:5}),I('v22-projectfiles','项目附件',{phase:5})]),
    G('g4','🏆','成果与能力管理',[
      I('achievements','成果总览'),I('v22-star','STAR成果提炼',{phase:5}),I('v22-insights','心得与分析',{phase:5}),I('v22-sops','工作方法/SOP',{phase:5}),I('plans','学习任务')]),
    G('g5','💼','求职与面试管理',[
      I('jobs','求职工作台'),I('v22-apps','投递记录',TAB('jobs','jobtab','apps')),I('v22-companies','企业信息'),
      I('v22-positions','岗位信息'),I('v22-interviewcal','面试日历'),I('v22-interviews','面试记录',TAB('jobs','jobtab','interviews')),
      I('v22-questions','面试问题库',TAB('jobs','jobtab','questions')),I('v22-reviews','面试复盘',TAB('jobs','jobtab','reviews')),
      I('v22-jobstats','求职数据统计')]),
    G('g6','🇬🇧','英语学习中心',[
      I('english','英语学习首页'),I('v22-engdaily','每日学习任务'),I('v22-vocab','供应链英语词库',TAB('english','etab','vocab')),
      I('v22-wordbook','我的生词本'),I('v22-flash','单词卡片',TAB('english','etab','flash')),I('v22-review','间隔复习',TAB('english','etab','flash')),
      I('v22-wrongbook','错词本'),I('v22-essays','场景英语文章',TAB('english','etab','essays')),I('v22-dictation','打字默写 / 听写'),I('v22-shadow','英语跟读',TAB('english','etab','speaking')),
      I('v22-speaking','口语录音',TAB('english','etab','speaking')),I('v22-transcribe','语音转文字',TAB('english','etab','speaking')),
      I('v22-engretro','口语复盘'),I('v22-engstats','学习进度统计')]),
    G('g7','📄','简历与个人档案',[
      I('v22-profile','我的个人档案'),I('v22-resume-config','简历成果配置'),I('v22-resume-preview','简历实时预览',{route:'resume'}),
      I('v22-resume-versions2','简历版本管理',{phase:5}),I('v22-resume-export','简历导出')]),
    G('g8','🤖','AI智能助手',[
      I('v22-aihome','AI助手首页',{phase:3}),I('v22-ai-history','AI对话历史',{phase:4})]),
    G('g9','📊','数据中心',[
      I('v22-stats-work','工作数据统计'),I('v22-stats-achv','工作成果统计'),
      I('v22-backup','数据备份',{route:'v21backup'})]),
    G('g10','⚙️','系统设置',[
      I('v22-profileset','个人信息设置',{route:'v22-profile'}),I('v22-theme','外观与主题'),I('v22-navsettings','导航栏设置'),
      I('v22-homelayout','首页布局设置'),I('v22-aiconfig','AI模型配置',{phase:4}),I('v22-aiprompts','AI提示词管理',{phase:4}),
      I('v22-storage','数据存储设置'),I('v22-privacy','隐私与公开权限'),I('v22-attachmgr','附件管理',{route:'attachments'}),
      I('v22-backupstrategy','数据备份策略'),I('v22-sysinfo','系统信息'),I('v22-help','使用帮助',{action:'help'})])
  ];
  /* v22-resume-versions 在 G5 中已存在，G7 中改用 v22-resume-versions2 去重 */

  const PAGES={};                 // id -> {title, group, render(), phase?, after?}
  /* P1-4 返回栈：只记录用户主动跳转的页面，最多 10 层；不入 localStorage */
  let pageHist=[], navGoBack=false;
  const takeBack=()=>{
    if(!pageHist.length)return '';
    const prev=pageHist[pageHist.length-1];
    return `<button class="v22-backbtn" id="v22BackBtn" title="返回上一页：${esc(labelOf(prev))}">← 返回</button>`;
  };
  const goBack=()=>{
    const prev=pageHist.pop();
    if(prev){navGoBack=true;navigate(prev)}
  };
  const registerPage=(id,meta)=>{PAGES[id]=meta};
  const routeOf=id=>{ for(const g of NAVTREE){for(const it of g.items){if(it.id===id)return {it,group:g}} } return null };
  const labelOf=id=>{ const r=routeOf(id); if(r)return r.it.t; return V1PAGES[id]||PAGES[id]?.title||id };
  const groupOf=id=>{ const r=routeOf(id); if(r)return r.group.label; return (PAGES[id]?.group)||'页面' };

  /* ---------- 顶部/侧栏/抽屉外壳 ---------- */
  function shell(){
    const pub=C().publicMode;
    return `<div class="v22-shell">
    <div id="v25NetBar" class="netbar" hidden>当前离线：数据仍保存在本机浏览器，恢复网络后自动继续</div>
    <header class="v22-topbar">
      <button class="v22-icobtn" id="v22MenuBtn" title="菜单">${TIC.menu}</button>
      <div class="v22-brand"><span class="logo">💎</span><span class="btext"><span class="bt">PMC工作台 · 免费公开版</span><small class="brand-sub">PERSONAL WORKSPACE · CHATGPT EDITION</small></span><span class="ver">V4.4</span></div>
      <div class="v22-search"><input id="v22Search" placeholder="搜索页面、记录、项目、节点、词汇、面试…" value="${esc(C().searchTerm)}" autocomplete="off"><button type="button" class="v22-searchclose" id="v22SearchClose">取消</button><div id="v22SearchResults" class="v22-search-res"></div></div>
      <div class="v22-topactions">
        <button class="tbtn searchbtnonly" id="v22SearchBtn" title="搜索">${TIC.search||'🔍'}</button>
        <button class="tbtn v22-cmdbtn" id="v22CmdBtn" title="全局命令面板（⌘K / Ctrl+K）">⌘ <span class="k">K</span></button>
        <button class="tbtn ai" id="v22AIBtn">${TIC.sparkles} AI指令</button>
        <button class="tbtn ${pub?'on':''}" id="v22ModeBtn">${pub?TIC.eye+' 简历视图':TIC.lock+' 自用系统'}</button>
        <button class="tbtn" id="v22ThemeBtn" title="外观与主题">${TIC.palette}</button>
        <button class="tbtn sys" id="v22BackupBtn" title="数据备份">${TIC.download}</button>
        <button class="tbtn sys" id="v22HelpBtn" title="帮助">${TIC.help}</button>
        <button class="tbtn sys desktoponly" id="v22DrawerBtn" title="辅助信息">${TIC.info}</button>
      </div>
    </header>
    <div class="v22-globalbar" id="v22GlobalBar">
      <span class="gb-label">${TIC.sparkles} <b>AI智能工作指令</b></span>
      <input id="v22GlobalInput" placeholder="直接告诉系统你想做什么，例如：记录今天的新品进度、修改昨天的工作记录、生成本周周报……">
      <button class="primary" id="v22GlobalSend">发送 ↵</button>
      <button id="v22GlobalHistory" title="历史指令">${TIC.clock}</button>
    </div>
    <div class="v22-body">
      <aside class="v22-sidebar" id="v22Sidebar">
        <div class="v22-navsearch"><input id="v22MenuSearch" placeholder="搜索菜单…"><button class="navcmpbtn ${ui.compact?'on':''}" id="v22CompactNav" aria-pressed="${ui.compact?'true':'false'}" title="${ui.compact?'已精简：隐藏 P3+ 规划页，再点显示全部':'精简导航：隐藏 P3+ 规划页'}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 9.5 12 5l4.5 4.5"/><path d="M7.5 14.5 12 19l4.5-4.5"/></svg></button></div>
        <div id="v22Fav"></div>
        <nav id="v22Nav">${navHTML()}</nav>
        <div class="v22-side-note">本地体验版 · 数据保存在当前浏览器，更换设备请先导出 JSON 备份。</div>
      </aside>
      <main class="v22-main">
        <div class="v22-crumb" id="v22Crumb"></div>
        <div id="v24ComposerHost"></div>
        <div id="main"></div>
      </main>
      <aside class="v22-drawer ${ui.drawerOpen?'':'closed'}" id="v22Drawer">${drawerHTML()}</aside>
    </div>
    <div class="v22-mask" id="v22Mask"></div>
    <nav class="mobiletabs">${[['v22-home',MIC.home,'工作台'],['records',MIC.rec,'记录'],['__add',MIC.add,'新增'],['english',MIC.eng,'英语'],['__menu',MIC.menu,'更多']]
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
    return `<div class="v22-favbox"><div class="favtitle">${TIC.star} 常用收藏</div>${ui.fav.map(id=>{
      const r=routeOf(id);if(!r)return '';const a=C().page===id?'active':'';
      return `<div class="navitem fav ${a}" data-nav="${id}"><span class="ni-t">${esc(r.it.t)}</span></div>`}).join('')}</div>`;
  }
  function drawerHTML(){
    const db=C().db();
    const rec=ui.recents.slice(0,8).map(id=>`<div class="navitem" data-nav="${id}"><span class="ni-t">${esc(labelOf(id))}</span></div>`).join('')||'<div class="muted">暂无访问记录</div>';
    return `<div class="dbox"><h3>${TIC.clock} 最近访问</h3>${rec}</div>
    <div class="dbox"><h3>${TIC.chart} 数据概览</h3><div class="dgrid">
      <div class="dcell"><b>${db.records.length}</b><span>工作记录</span></div><div class="dcell"><b>${db.projects.length}</b><span>项目</span></div>
      <div class="dcell"><b>${db.attachments.length}</b><span>附件</span></div><div class="dcell"><b>${db.achievementCards.length}</b><span>成果卡</span></div>
      <div class="dcell"><b>${db.vocab.length}</b><span>词汇</span></div><div class="dcell"><b>${db.applications.length}</b><span>投递</span></div></div></div>
    <div class="dbox"><h3>⚠️ 待办提醒</h3><div id="v22DrawerTodo">${C().todoList()}</div></div>`;
  }

  /* ---------- 渲染主流程 ---------- */
  /* V4.1：body 重建会把 toast 一起清掉，导致「已保存」提示一闪都没有；
     这里先把 toast 摘下来，重建后再挂回，保证任何保存路径的反馈都看得见。 */
  function renderApp(){
    const c=C();
    if(c.publicMode&&!['resume','records'].includes(c.page)){c.page='resume'}
    const tt=document.querySelector('.toast');if(tt)tt.remove();
    document.body.innerHTML=shell();
    if(tt)document.body.append(tt);
    $('#v22Fav').innerHTML=favHTML();
    renderMain();
    bindChrome();
    netSync();
    persistUI();
  }
  /* V4.1：断网提示条状态同步（条本身在 shell() 里，重建后自动存在） */
  function netSync(){
    const b=document.getElementById('v25NetBar');if(!b)return;
    let off=false;try{off=!navigator.onLine}catch(e){}
    b.hidden=!off;
    if(off)document.body.classList.add('net-off');else document.body.classList.remove('net-off');
  }
  window.addEventListener('online',()=>netSync());
  window.addEventListener('offline',()=>netSync());
  function renderMain(){
    const c=C(), page=c.page;
    const meta=PAGES[page];
    const html=meta?meta.render():c.pageView();
    $('#main').innerHTML=html;
    try{c.bindMain()}catch{}
    /* V3.5.33：V1 页没有 c.bindMain，统一在此再跑一次卡片操作收敛 */
    if(c.compactCardActions){try{c.compactCardActions()}catch{}}
    /* v22/v21/v24 动作交由 V22ACTION 分发（V1 bindMain 不认识这些代码，会给它们绑上无效 onclick） */
    document.querySelectorAll('[data-action]').forEach(el=>{const a=el.dataset.action;
      if(a&&(a.startsWith('v22-')||a.startsWith('v21-')||a.startsWith('v24-')))el.onclick=null});
    /* 深链 V1 页内 Tab */
    const tab=ui.pendingTab;ui.pendingTab=null;
    if(tab){const el=document.querySelector(`[data-${tab.type}="${tab.value}"]`);if(el&&el.onclick)el.onclick()}
    /* 面包屑与导航高亮 */
    const crumbEl=$('#v22Crumb');
    if(crumbEl)crumbEl.innerHTML=`${takeBack()}<span class="c1">${esc(groupOf(page))}</span><span class="sep">›</span><span class="c2">${esc(labelOf(page))}</span>
      <span class="crumb-right">${c.publicMode?'<span class="badge public">简历视图·仅公开内容</span>':''}<span class="muted" style="font-size:12px">${new Date().toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</span></span>`;
    const backBtn=$('#v22BackBtn');
    if(backBtn)backBtn.onclick=()=>goBack();
    /* P1-4 批量按钮收敛：手机上默认折起，点「批量操作」再展开（只改展示，不动业务） */
    try{
      const batchBtn=$('#main [data-action="batch-record-delete"]')||$('#main [data-action="batch-record-public"]');
      if(batchBtn){
        const tb=batchBtn.closest('.toolbar');
        if(tb&&!tb.querySelector('.batch-toggle')){
          const tgl=document.createElement('button');
          tgl.className='batch-toggle';tgl.type='button';tgl.textContent='批量操作 ▾';
          tgl.onclick=()=>{const open=tb.classList.toggle('batch-open');tgl.textContent=open?'批量操作 ▴':'批量操作 ▾'};
          tb.insertBefore(tgl,tb.firstChild);
          tb.classList.add('batch-collapsed');
        }
      }
    }catch{}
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
    if(!navGoBack&&target!==c.page&&c.page){pageHist.push(c.page);if(pageHist.length>10)pageHist.shift()}
    navGoBack=false;
    c.page=target;
    if(route&&route.it.tab)ui.pendingTab=route.it.tab;
    if(route&&route.it.action==='help'){c.help();return}
    ui.lastPage=target;
    if(!ui.recents.includes(target))ui.recents.unshift(target);ui.recents=ui.recents.filter(x=>V1PAGES[x]||PAGES[x]).slice(0,12);
    document.body.classList.remove('nav-open');
    renderApp();
  }

  /* ---------- 全局跨模块搜索（P1-3：覆盖全部主要集合，支持键盘上下选择） ---------- */
  function globalResults(q){
    const d=C().db(), ql=q.toLowerCase();
    const hit=obj=>JSON.stringify(obj||{}).toLowerCase().includes(ql);
    const groups=[];
    const push=(group,items)=>{if(items.length)groups.push({group,items:items.slice(0,6)})};
    const recs=(d.records||[]).filter(hit).map(r=>({title:r.title||r.id,sub:(r.date||'')+' · '+(r.project||'未关联')+((r.tags||[]).length?' · '+r.tags.join('/'):''),page:'records',action:'view-record',id:r.id}));
    const projs=(d.projects||[]).filter(hit).map(p=>({title:p.name,sub:[p.brand,p.category,p.stage].filter(Boolean).join(' · '),page:'projects'}));
    const ms=(d.milestones||[]).filter(hit).map(x=>({title:x.title||x.name||x.model||x.id,sub:(x.projectName||x.project||'')+' · 到期 '+(x.due||x.date||'未设')+' · '+(x.status||''),page:'milestones',action:'edit-milestone',id:x.id}));
    const ch=(d.changes||[]).filter(hit).map(x=>({title:x.title||x.id,sub:(x.projectName||'')+' · '+(x.status||''),page:'changes',action:'edit-change',id:x.id}));
    const cm=(d.chatMessages||[]).filter(hit).map(m=>({title:(m.sender||'未知')+' · '+(m.date||''),sub:String(m.content||'').slice(0,40),page:'v22-chat-judge'}));
    const cb=(d.chatBatches||[]).filter(hit).map(b=>({title:b.groupName||b.note||b.id,sub:b.note||'群消息批次',page:'v22-chat-judge'}));
    const vc=(d.vocab||[]).filter(hit).map(v=>({title:v.word||v.en||v.id,sub:v.meaning||v.cn||'',page:'english'}));
    const ap=(d.applications||[]).filter(hit).map(a=>({title:(a.company||'')+' '+(a.role||a.position||''),sub:a.status||'',page:'jobs'}));
    const iv=(d.interviews||[]).filter(hit).map(i=>({title:(i.company||'')+' '+(i.role||i.position||''),sub:(i.date||'')+' · '+(i.result||''),page:'jobs'}));
    const ac=(d.achievementCards||[]).filter(hit).map(a=>({title:a.title||a.id,sub:a.summary||'',page:'achievements'}));
    const at=(d.attachments||[]).filter(hit).map(a=>({title:a.name||a.id,sub:a.project||'未关联',page:'attachments'}));
    /* P1-3 补齐：日报/周报/需求/SOP/复盘/心得/试产/齐套/学习任务/标签/模板 */
    const dr=(d.dailyReports||[]).filter(hit).map(x=>({title:(x.date||'')+' 日报',sub:[x.p1,x.p2,x.p3].filter(Boolean).join(' / ').slice(0,60),page:'v22-daily'}));
    const wr=(d.weeklyReports||[]).filter(hit).map(x=>({title:(x.ws||'')+'~'+(x.we||'')+' 周报',sub:[x.p1,x.p2,x.p3].filter(Boolean).join(' / ').slice(0,60),page:'v22-weekly'}));
    const dm=(d.demands||[]).filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.project||x.projectName,x.status].filter(Boolean).join(' · '),page:'v22-demand'}));
    const so=(d.sops||[]).filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.scene||x.category,x.summary||x.content].filter(Boolean).join(' · ').slice(0,60),page:'v22-sops'}));
    const rt=[...(d.reviews||[]),...(d.retros||[])].filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.project||x.projectName,x.date].filter(Boolean).join(' · '),page:'v22-retro',action:'edit-review',id:x.id}));
    const ins=(d.insights||[]).filter(hit).map(x=>({title:x.title||x.id,sub:String(x.content||x.summary||'').slice(0,60),page:'v22-insights'}));
    const pi=(d.pilotItems||[]).filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.project||x.projectName,x.status].filter(Boolean).join(' · '),page:'v22-pilot'}));
    const mr=(d.materialReady||[]).filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.project||x.projectName,x.status].filter(Boolean).join(' · '),page:'v22-materialready'}));
    const pl=(d.plans||[]).filter(hit).map(x=>({title:x.title||x.name||x.id,sub:[x.date||x.due,x.status].filter(Boolean).join(' · '),page:'plans'}));
    const tg=(d.tags||[]).filter(hit).map(x=>({title:'#'+(x.name||x.id),sub:'素材标签',page:'tags'}));
    const tp=(Array.isArray(d.templates)?d.templates:[]).filter(hit).map(x=>({title:x.name||x.title||'模板',sub:String(x.text||x.content||'').slice(0,40),page:'records'}));
    /* P1-3：顶栏搜索同时命中「页面与功能」，与 ⌘K 面板口径合并（只读，点击即跳转） */
    const pgItems=[];
    (NAVTREE||[]).forEach(g=>{(g.items||[]).forEach(it=>{
      const lab=String(it.t||it.label||labelOf(it.id)||'');
      if(!lab||!lab.toLowerCase().includes(ql))return;
      if(pgItems.some(x=>x.page===it.id))return;
      pgItems.push({title:lab,sub:'页面 · '+String(g.label||''),page:it.id});
    })});
    push('页面与功能',pgItems);
    push('工作记录',recs);push('项目',projs);push('跟踪节点',ms);push('需求变更',ch);
    push('群消息',[...cb,...cm]);push('日报',dr);push('周报',wr);push('需求与订单',dm);push('SOP',so);push('复盘',rt);
    push('心得与分析',ins);push('试产事项',pi);push('物料齐套',mr);push('学习任务',pl);push('词汇',vc);
    push('投递/面试',[...ap,...iv]);push('成果卡',ac);push('附件',at);push('标签',tg);push('模板',tp);
    return groups;
  }
  function gsOpen(row){
    if(!row)return;
    const page=row.dataset.gsPage, action=row.dataset.gsAction, id=row.dataset.gsId, title=row.dataset.gsTitle||'';
    const box=$('#v22SearchResults'), inp=$('#v22Search');
    navigate(page);
    if(action&&id)setTimeout(()=>{try{C().action(action,id)}catch{}},120);
    if(box)box.innerHTML='';
    if(inp)inp.value='';
    document.body.classList.remove('search-open');
    /* 跳转后在目标页做一次临时高亮，帮助用户在长列表里找到那一条（只读、不改数据） */
    if(title){
      setTimeout(()=>{
        const m=document.getElementById('main');
        if(!m)return;
        const key=title.slice(0,12);
        const els=[...m.querySelectorAll('li,tr,.card,.v24-card,.row,.item')];
        const el=els.find(x=>x.textContent&&x.textContent.includes(key));
        if(el){
          el.style.outline='2px solid var(--primary)';el.style.outlineOffset='2px';
          el.scrollIntoView({block:'center'});
          setTimeout(()=>{el.style.outline='';el.style.outlineOffset=''},1800);
        }
      },260);
    }
  }
  function renderGlobalSearch(q){
    const box=$('#v22SearchResults');if(!box)return;
    if(!q){box.innerHTML='';return}
    const groups=globalResults(q);
    /* P4.2：问句特征时在面板顶部叠加「智能问答」块（纯本地规则，不改原有条目逻辑） */
    const qa=(window.PMCQA&&window.PMCQA.isQuestion(q))?window.PMCQA.block(q):'';
    if(!groups.length&&!qa){box.innerHTML='<div class="gs-row muted">没有匹配的页面、记录、项目、节点或素材</div>';return}
    const total=groups.reduce((n,g)=>n+g.items.length,0);
    const listHtml=groups.length?`<div class="gs-count muted">命中 ${total} 项 · ↑↓ 选择 · Enter 打开 · Esc 关闭</div>`+groups.map(g=>
      `<div class="gs-group"><div class="gs-gtitle">${esc(g.group)}</div>`+g.items.map(it=>
        `<div class="gs-row" data-gs-page="${esc(it.page)}" data-gs-action="${esc(it.action||'')}" data-gs-id="${esc(it.id||'')}" data-gs-title="${esc(it.title||'')}"><b>${esc(it.title)}</b><span class="muted">${esc(it.sub||'')}</span></div>`).join('')+`</div>`).join(''):'';
    box.innerHTML=qa+listHtml;
    const rows=[...box.querySelectorAll('.gs-row')];
    if(rows.length)rows[0].classList.add('gs-sel');
    rows.forEach(r=>r.onclick=()=>gsOpen(r));
    [...box.querySelectorAll('.qa-more')].forEach(b=>b.onclick=()=>{
      const page=b.dataset.qaPage,term=b.dataset.qaTerm||'';
      try{C().searchTerm=term}catch{}
      navigate(page);
      box.innerHTML='';
      const inp=$('#v22Search');if(inp)inp.value='';
      document.body.classList.remove('search-open');
    });
  }
  function gsMove(delta){
    const box=$('#v22SearchResults');if(!box)return;
    const rows=[...box.querySelectorAll('.gs-row')];if(!rows.length)return;
    let i=rows.findIndex(r=>r.classList.contains('gs-sel'));
    if(i<0)i=0;
    i=Math.max(0,Math.min(rows.length-1,i+delta));
    rows.forEach(r=>r.classList.remove('gs-sel'));
    rows[i].classList.add('gs-sel');
    rows[i].scrollIntoView({block:'nearest'});
  }
  function gsSelected(){
    const box=$('#v22SearchResults');if(!box)return null;
    return box.querySelector('.gs-row.gs-sel')||box.querySelector('.gs-row');
  }

  /* ---------- 外壳事件 ---------- */
  function bindChrome(){
    const c=C(), $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
    const bindGroups=()=>{ $$('#v22Nav .navgroup-head').forEach(h=>h.onclick=()=>{const g=h.dataset.gtoggle;
      ui.closed=ui.closed.includes(g)?ui.closed.filter(x=>x!==g):[...ui.closed,g];
      h.parentElement.classList.toggle('closed');persistUI()}) };
    bindGroups();
    $$('#v22Fav .navitem').forEach(n=>n.onclick=()=>navigate(n.dataset.nav));
    $$('[data-fav]').forEach(b=>b.onclick=e=>{e.stopPropagation();const id=b.dataset.fav;
      ui.fav=ui.fav.includes(id)?ui.fav.filter(x=>x!==id):[...ui.fav,id];
      $('#v22Fav').innerHTML=favHTML();$$('#v22Fav .navitem').forEach(n=>n.onclick=()=>navigate(n.dataset.nav));persistUI()});
    const rebindNav=()=>{ bindGroups();
      $$('#v22Nav .navitem').forEach(n=>n.onclick=ev=>{if(ev.target.dataset.fav)return;navigate(n.dataset.nav)});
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
      cmpBtn.setAttribute('aria-pressed',ui.compact?'true':'false');
      cmpBtn.title=ui.compact?'已精简：隐藏 P3+ 规划页，再点显示全部':'精简导航：隐藏 P3+ 规划页';
      $('#v22Nav').innerHTML=navHTML();rebindNav();persistUI();
      if(c.toast)c.toast(ui.compact?'精简导航：已隐藏 P3+ 规划页':'已显示全部导航项')};
    $('#v22MenuBtn').onclick=()=>{if(matchMedia('(max-width:900px)').matches)document.body.classList.toggle('nav-open');
      else{ui.sbCollapsed=!ui.sbCollapsed;document.body.classList.toggle('sbcollapsed',ui.sbCollapsed);persistUI()}};
    $('#v22Mask').onclick=()=>document.body.classList.remove('nav-open');
    let t=null;
    const searchBox=$('#v22Search'), resBox=$('#v22SearchResults');
    let searchTimer=null;
    searchBox.oninput=e=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>renderGlobalSearch(e.target.value.trim()),180)};
    searchBox.onfocus=()=>{if(searchBox.value.trim())renderGlobalSearch(searchBox.value.trim())};
    /* P1-3：键盘操作 —— ↑↓ 选择、Enter 打开、Esc 关闭 */
    searchBox.onkeydown=e=>{
      if(e.key==='ArrowDown'){e.preventDefault();gsMove(1);return}
      if(e.key==='ArrowUp'){e.preventDefault();gsMove(-1);return}
      if(e.key==='Enter'){e.preventDefault();gsOpen(gsSelected());return}
      if(e.key==='Escape'){resBox.innerHTML='';searchBox.value='';document.body.classList.remove('search-open');searchBox.blur();return}
    };
    document.addEventListener('click',e=>{if(resBox&&!e.target.closest('.v22-search'))resBox.innerHTML=''});
    /* P1-3：手机端搜索入口（≤560px 顶栏只有放大镜按钮，点开为覆盖面板） */
    const mobBtn=$('#v22SearchBtn');
    if(mobBtn)mobBtn.onclick=()=>{const on=document.body.classList.toggle('search-open');
      if(on){try{searchBox.focus()}catch{}}else{resBox.innerHTML=''}};
    const mobClose=$('#v22SearchClose');
    if(mobClose)mobClose.onclick=()=>{document.body.classList.remove('search-open');resBox.innerHTML=''};;
    /* 侧栏菜单搜索的重渲染统一走 bindChrome 里的 rebindNav（含分组头）；旧实现在这里把
       .navgroup-head 的 onclick 置空，导致搜索一次后分组点不动 */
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




