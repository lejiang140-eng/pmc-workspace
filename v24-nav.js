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

/* 共享线性图标字典：供二级页卡片标题、按钮前缀使用（Lucide 风格，stroke=currentColor，跟随主题令牌色）。
 * 独立挂载，不依赖导航层初始化；各页面在渲染时读取 window.PMCICONS.<key>。 */
(()=>{
  const S=(p)=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  window.PMCICONS={
    lock:S('<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
    download:S('<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
    upload:S('<path d="M12 20V9M7 14l5-5 5 5"/><path d="M5 4h14"/>'),
    file:S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    flask:S('<path d="M9 3h6M10 3v6L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3"/><path d="M7.5 14h9"/>'),
    trash:S('<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14H6L5 6"/>'),
    settings:S('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
    history:S('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'),
    sparkles:S('<path d="M12 3l1.7 4.6L18.3 9l-4.6 1.7L12 15.3 10.3 10.7 5.7 9l4.6-1.4L12 3z"/>'),
    image:S('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>'),
    pin:S('<path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    attach:S('<path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 1 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>'),
    volume:S('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>'),
    link:S('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
    trophy:S('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M7 6H4a1 1 0 0 0-1 1c0 2.2 1.8 4 4 4M17 6h3a1 1 0 0 1 1 1c0 2.2-1.8 4-4 4"/>'),
    monitor:S('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    search:S('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
    clock:S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    zap:S('<path d="M13 2 3 14h7l-1 8 10-12h-7z"/>'),
    star:S('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.8 6.6 20l1-6.1L3.2 9.5l6.1-.9z"/>'),
    eye:S('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>'),
    hardDrive:S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h18M7 16h4"/>'),
    clipboard:S('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a3 3 0 0 1 6 0M9 11h6M9 15h4"/>'),
    inbox:S('<path d="M3 13l3-7h12l3 7v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l2 3h4l2-3h5"/>'),
    chart:S('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    megaphone:S('<path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 0 1-5.8-1.6"/>'),
    mail:S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
    repeat:S('<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
    puzzle:S('<path d="M9 3a3 3 0 1 1 3 3M15 5a3 3 0 1 1 3 3M9 21a3 3 0 1 0 3-3M15 19a3 3 0 1 0-3-3"/>'),
    note:S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    play:S('<path d="M7 4l13 8-13 8z"/>'),
    stop:S('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
    calendar:S('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 9h18"/>'),
    target:S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
    globe:S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>'),
    bulb:S('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.8.6 1.5 1.6 1.5 2.6h4c0-1 .7-2 1.5-2.6A6 6 0 0 0 12 3z"/>'),
    briefcase:S('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>'),
    box:S('<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>'),
    books:S('<path d="M4 19V5a2 2 0 0 1 2-2h9v16H6a2 2 0 0 0-2 2zM15 5h4a2 2 0 0 1 2 2v12h-6"/>'),
    book:S('<path d="M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M8 7h6"/>'),
    mic:S('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/>'),
    folder:S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    wrench:S('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.8-2.8z"/>'),
    robot:S('<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M8 13h.01M16 13h.01M9 20v2M15 20v2"/>'),
    edit:S('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    bookmark:S('<path d="M6 3h12v18l-6-4-6 4z"/>'),
    undo:S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12H9"/>'),
    palette:S('<path d="M12 2a10 10 0 1 0 0 20c1.7 0 2-1 2-2.5 0-1.5-1-2-1-3.5 0-1 .8-2 2.5-2H17a5 5 0 0 0 5-5c0-4.4-4.5-7-10-7z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/><circle cx="17" cy="11" r="1"/>')
  };
})();
