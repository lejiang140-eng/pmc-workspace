/* ============================================================
 * PMC 个人智能工作台 V2.4 · 导航重构层（沿用 V2.3 分组） (v23-nav.js)
 * 目标：10 组 / 106 项 → 8 个高频组 + 1 个「更多功能」兜底组
 * 原则：
 *   1) 不改任何页面 id、不改 PAGES 注册，只重排 NAVTREE 的分组与顺序，
 *      所以 V2.2 的 76 个注册页 + 13 个内核页全部保留、零丢失；
 *   2) 低频项自动归入「更多功能」（默认折叠），没有硬编码清单可漏；
 *   3) 与「精简导航」开关兼容：P3+ 规划页仍可一键隐藏。
 * 加载顺序：必须晚于 v22-nav.js、早于 v22-core.js（启动渲染前）。
 * ============================================================ */
(()=>{
  const N=window.PMCV22;
  if(!N||!Array.isArray(N.NAVTREE))return;

  const OLD=N.NAVTREE.slice();
  const POOL={};
  OLD.forEach(g=>g.items.forEach(it=>{POOL[it.id]=it}));
  const pick=ids=>ids.map(id=>POOL[id]).filter(Boolean);

  /* 高频入口：顺序即使用频率，短标签 = 更少的视觉噪音 */
  const GROUPS=[
    ['n1','🏡','今天',['v22-home','v22-today-todo','v22-today','v22-week','v22-quick']],
    ['n2','✍️','记录与素材',['v22-materials','records','v22-chat-judge','v22-material-new','v22-daily','v22-weekly','v22-study-records','v22-insights','tags','attachments']],
    ['n3','📦','项目',['projects','v22-npi','milestones','v22-projalert','v22-stage','v22-project-init','changes','v22-exception','v22-projectfiles']],
    ['n4','🏅','成果与成长',['achievements','v22-achv-cards','v22-star','skills','v22-gap','v22-improve','plans','v22-sop','v22-growth']],
    ['n5','💼','求职',['jobs','v22-apps','v22-interviews','v22-questions','v22-reviews','v22-companies','v22-positions','v22-interviewcal','v22-jobstats']],
    ['n6','🔤','英语',['english','v22-dictation','v22-flash','v22-vocab','v22-essays','v22-wordbook','v22-wrongbook','v22-shadow','v22-speaking','v22-engdaily','v22-engstats']],
    ['n7','✨','AI 助手',['v22-ai-todo','v22-ai-daily','v22-ai-weekly','v22-ai-minutes','v22-ai-achv','v22-ai-issue','v22-ai-retro','v22-aihome','v22-ai-resume','v22-ai-interview','v22-ai-english','v22-ai-history']],
    ['n8','📊','数据与设置',['v22-stats-work','v22-stats-proj','v22-stats-study','v22-backup','v22-theme','v22-navsettings','v22-profileset','v22-sysinfo','v22-help']]
  ];

  const used=new Set();
  GROUPS.forEach(([, , , ids])=>ids.forEach(id=>used.add(id)));
  const REST=Object.keys(POOL).filter(id=>!used.has(id));

  const TREE=GROUPS.map(([id,icon,label,ids])=>({id,icon,label,items:pick(ids)}))
    .filter(g=>g.items.length);
  if(REST.length)TREE.push({id:'n9',icon:'🧰',label:'更多功能',items:REST.map(id=>POOL[id])});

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

  /* 首次进入 V2.3：直接落在新首页（之后仍记住上次页面） */
  try{
    if(!localStorage.getItem('pmc_v24_landed')){
      ui.lastPage='v22-home';
      ui.drawerOpen=false;          /* 首页已含概览与提醒，右侧抽屉默认收起 */
      localStorage.setItem('pmc_v24_landed','1');
      N.persistUI&&N.persistUI();
    }
  }catch(e){}

  /* 供调试/文档使用：分组与数量的真实统计 */
  window.PMCV24_NAV={
    groups:N.NAVTREE.length,
    itemsTotal:Object.keys(POOL).length,
    visible:N.NAVTREE.filter(g=>g.id!=='n9').reduce((s,g)=>s+g.items.length,0),
    rest:REST.length
  };
})();

