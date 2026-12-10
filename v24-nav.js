/* ============================================================
 * PMC 个人智能工作台 V3.6 · 导航重构层（六区域）
 * 目标：10 组 / 高频+兜底 → 六区域：
 *   工作台 / 工作管理 / 成果与能力 / 学习中心 / 职业发展 / 系统设置
 * 原则：
 *   1) 不改页面 id、不改 PAGES 注册，只重排 NAVTREE 分组与顺序，
 *      全部注册页与内核页保留、零丢失；
 *   2) 退役重复入口用别名兼容：旧 id 跳到保留页（旧链接/收藏/快照可达）；
 *   3) 未列入高频项进「更多功能」兜底（默认折叠）；
 *   4) 与「精简导航」开关兼容：P3+ 规划页仍可一键隐藏。
 * 加载顺序：必须晚于 v22-nav.js、早于 v22-core.js（启动渲染前）。
 * ============================================================ */
(()=>{
  const N=window.PMCV22;
  if(!N||!Array.isArray(N.NAVTREE))return;

  const OLD=N.NAVTREE.slice();
  const POOL={};
  OLD.forEach(g=>g.items.forEach(it=>{POOL[it.id]=it}));

  /* POOL 外补录（孤儿页 / V1 页），保证导航可达 */
  const EXTRA=[
    {id:'v22-today-todo',t:'今日待办'},
    {id:'v22-projalert',t:'项目提醒'},
    {id:'v22-quick',t:'快捷操作'},
    {id:'v22-public',t:'公开内容管理'},
    {id:'v22-standards',t:'写作标准库'},
    {id:'v22-ai-promptgen',t:'提示词生成器'},
    {id:'history',t:'历史快照/恢复'},
    {id:'changes',t:'需求变更'},
    {id:'skills',t:'能力档案'}
  ];
  EXTRA.forEach(it=>{if(!POOL[it.id])POOL[it.id]=it});

  /* 退役重复/别名入口：旧 id → 保留页（兼容旧链接、收藏、历史快照） */
  const ALIAS={
    'v22-projectfiles':'attachments',
    'v22-stats-job':'v22-jobstats',
    'v22-stats-study':'v22-engstats',
    'v22-resume-versions':'v22-resume-versions2',
    'v22-profileset':'v22-profile',
    'v22-attachmgr':'attachments'
  };
  const oldNav=N.navigate;
  N.navigate=id=>{ if(ALIAS[id]){id=ALIAS[id];} oldNav(id); };

  /* 六区域（顺序即使用频率） */
  const GROUPS=[
    ['n1','🏠','工作台',['v22-home','v22-today','v22-week','v22-today-todo','v22-projalert','v22-quick','v22-workcal','v22-timeline','v22-chat-judge']],
    ['n2','🗂️','工作管理',['records','projects','milestones','changes','v22-exception','v22-materialready','v22-pilot','v22-demand','v22-retro','attachments','v22-daily','v22-weekly','tags','v22-recycle']],
    ['n3','🏆','成果与能力',['achievements','v22-star','v22-insights','v22-sops','skills','v22-stats-work','v22-stats-achv']],
    ['n4','🔤','学习中心',['english','plans','v22-engdaily','v22-vocab','v22-wordbook','v22-flash','v22-review','v22-wrongbook','v22-essays','v22-dictation','v22-shadow','v22-speaking','v22-transcribe','v22-engretro','v22-engstats']],
    ['n5','💼','职业发展',['v22-profile','v22-resume-config','v22-resume-preview','v22-resume-versions2','v22-resume-export','jobs','v22-apps','v22-companies','v22-positions','v22-interviewcal','v22-interviews','v22-questions','v22-reviews','v22-jobstats','v22-public']],
    ['n6','⚙️','系统设置',['v22-aiconfig','v22-aiprompts','v22-standards','v22-ai-promptgen','v22-theme','v22-navsettings','v22-homelayout','v22-storage','v22-privacy','v22-backupstrategy','v22-sysinfo','v22-help','v22-backup','v22-ai-history','v22-aihome','history']]
  ];

  /* 线性分组图标（Lucide 风格，stroke=currentColor，随主题变量） */
  const S=(p)=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const NAVICONS={
    n1:S('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>'),
    n2:S('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    n3:S('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M7 6H4a1 1 0 0 0-1 1c0 2.2 1.8 4 4 4M17 6h3a1 1 0 0 1 1 1c0 2.2-1.8 4-4 4"/>'),
    n4:S('<path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/>'),
    n5:S('<rect x="2" y="7" width="20" height="14" rx="3"/><path d="M16 21V11a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v10"/><path d="M2 13h20"/>'),
    n6:S('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
    n9:S('<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>')
  };

  const pick=ids=>ids.map(id=>POOL[id]).filter(Boolean);
  const used=new Set();
  GROUPS.forEach(([, , , ids])=>ids.forEach(id=>used.add(id)));
  const REST=Object.keys(POOL).filter(id=>!used.has(id)&&!ALIAS[id]);

  const TREE=GROUPS.map(([id,icon,label,ids])=>({id,icon:NAVICONS[id]||icon,label,items:pick(ids)})).filter(g=>g.items.length);
  if(REST.length)TREE.push({id:'n9',icon:NAVICONS.n9,label:'更多功能',items:REST.map(id=>POOL[id])});

  /* 就地替换（routeOf / navHTML 都读同一数组引用） */
  N.NAVTREE.length=0;
  TREE.forEach(g=>N.NAVTREE.push(g));

  /* 「更多功能」首次默认折叠；之后尊重用户自己的展开状态 */
  const ui=N.ui||{};
  if(!ui.__v24){
    ui.closed=[...new Set([...(ui.closed||[]),'n9'])];
    ui.__v24=true;
    try{N.persistUI&&N.persistUI()}catch(e){}
  }

  /* 首次进入：直接落在首页（之后仍记住上次页面） */
  try{
    if(!localStorage.getItem('pmc_v24_landed')){
      ui.lastPage='v22-home';
      ui.drawerOpen=false;
      localStorage.setItem('pmc_v24_landed','1');
      N.persistUI&&N.persistUI();
    }
  }catch(e){}

  /* 供调试/文档使用：分组与数量的真实统计 */
  window.PMCV24_NAV={
    groups:N.NAVTREE.length,
    itemsTotal:Object.keys(POOL).length,
    visible:N.NAVTREE.filter(g=>g.id!=='n9').reduce((s,g)=>s+g.items.length,0),
    rest:REST.length,
    restItems:REST
  };
})();
