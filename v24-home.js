/* ============================================================
 * PMC V3.6 · 行动中心首页 (v24-home.js)
 * 五层布局：① 页头 → ② 统计卡片 → ③ 今日行动 / 快速入口
 *          → ④ 近期工作动态 / 项目进度 → ⑤ 其余沉淀与辅助模块
 * 所有数字来自 PMC_CORE.db()，不使用演示数据；空库显示空态引导。
 * 只读聚合：不新增集合、不改字段、不改存储方式。
 * ============================================================ */
(()=>{
  const N=window.PMCV22, C=()=>window.PMC_CORE;
  if(!N||!C())return;

  /* 数据兜底：非数组（例如历史遗留的对象容器）也按列表处理；取名称时避免拼出 [object Object] */
  const asArr=v=>Array.isArray(v)?v.filter(Boolean):(v&&typeof v==='object'?Object.values(v).filter(Boolean):[]);
  const T=v=>typeof v==='string'?v:(v&&typeof v==='object'?(typeof v.name==='string'?v.name:(typeof v.title==='string'?v.title:(typeof v.label==='string'?v.label:''))):(v==null?'':String(v)));
  const esc=s=>String((s&&typeof s==='object'?T(s):s)??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* 线性图标（Lucide 风格，stroke=currentColor） */
  const S=(p)=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const IC={
    todo:S('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M8 12l2.5 2.5L16 9"/>'),
    week:S('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    projects:S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    achv:S('<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0V4z"/><path d="M7 6H4a1 1 0 0 0-1 1c0 2.2 1.8 4 4 4M17 6h3a1 1 0 0 1 1 1c0 2.2-1.8 4-4 4"/>'),
    rec:S('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    folder:S('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    node:S('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    change:S('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    alert:S('<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>'),
    attach:S('<path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 1 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>'),
    sparkles:S('<path d="M12 3l1.7 4.6L18.3 9l-4.6 1.7L12 15.3 10.3 10.7 5.7 9l4.6-1.4L12 3z"/>'),
    file:S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
    calendar:S('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 9h18"/>')
  };
  const ymd=d=>{const z=d||new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};
  const addD=(b,n)=>{const d=new Date(b+'T00:00:00');d.setDate(d.getDate()+n);return ymd(d)};
  const today=()=>ymd();
  const weekStart=()=>{const d=new Date(),w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return ymd(d)};
  const inR=(s,a,b)=>String(s||'')>=a&&String(s||'')<=b;
  const fmt=s=>String(s||'').slice(5,10).replace('-','/');
  const wd=['周日','周一','周二','周三','周四','周五','周六'][new Date().getDay()];
  /* 周目标：允许数字或 {goal:12} 这类旧写法，异常一律回到 12 */
  function weekGoal(){
    let n=NaN;
    try{const raw=localStorage.getItem('pmc_v23_week_goal');n=Number(raw);
      if(!isFinite(n)||n<=0){const o=JSON.parse(raw||'null');if(o&&typeof o==='object')n=Number(o.goal??o.value??o.n)}}
    catch(e){}
    if(!isFinite(n)||n<=0)n=12;
    return Math.min(200,Math.round(n));
  }

  /* 布局偏好：沿用 pmc_v22_home；每次渲染重新读取，保存后无需刷新即生效 */
  const homePref=()=>{try{return JSON.parse(localStorage.getItem('pmc_v22_home')||'{}')}catch{return{}}};
  let hp=homePref();
  /* S1：板块键从旧 12 项收敛为 6 项。旧偏好按 LEGMAP 映射，读不到就默认显示，
     保证用户升级后自定义排序/开关不会全部丢失（TC-13）。 */
  const LEGMAP={focus:'focus',todo:'focus',due:'focus',achv:'focus',study:'focus',eng:'focus',cal:'focus',
    quick:'kpi',overview:'ai',recent:'feed',week:'week',proj:'proj'};
  const show=k=>{
    /* 旧偏好优先：k 有旧键映射时，任一旧键为开即显示（避免把一个旧区块的关闭
       扩大到整块新分区，TC-13）；没有旧键才看新键；都没有默认显示 */
    const leg=Object.keys(LEGMAP).filter(x=>LEGMAP[x]===k&&x!==k&&hp[x]!==undefined);
    if(leg.length)return leg.some(x=>!!hp[x]);
    if(hp[k]!==undefined)return !!hp[k];
    return true;
  };
  const STALE_DAYS=30; // 停滞项目：N 天内无关联记录且无未闭环节点

  /* ---------- P1-2 快捷录入：一句话 → 本轮预览 → 确认保存 → 10 秒内可撤销 ---------- */
  let capText='',capPv=null,capMsg='',capUndoId=null,capTimer=null;
  const CAP_DAYS={'今天':0,'昨天':-1,'前天':-2,'明天':1};
  /* 纯本地规则解析：日期 / 已有项目名 / #标签 / 卡点；不做语义推测，解析结果先给用户看 */
  function capParseText(txt){
    let text=String(txt||'').replace(/\s+/g,' ').trim();
    if(!text)return null;
    const out={date:today(),project:'',title:'',tags:[],issue:'',raw:text};
    let dateWord='';
    Object.keys(CAP_DAYS).forEach(k=>{if(!dateWord&&text.indexOf(k)>=0){dateWord=k;out.date=addD(today(),CAP_DAYS[k])}});
    const md=text.match(/(?<!\d)(\d{1,2})\s*[月/-]\s*(\d{1,2})\s*日?/);
    if(md){const mm=+md[1],dd=+md[2];if(mm>=1&&mm<=12&&dd>=1&&dd<=31)
      out.date=today().slice(0,4)+'-'+String(mm).padStart(2,'0')+'-'+String(dd).padStart(2,'0')}
    out.tags=(text.match(/#[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/g)||[]).map(x=>x.slice(1)).slice(0,5);
    const mi=text.match(/(?:卡点|问题|阻塞|难点|风险)\s*[:：]?\s*([^。；;\n]+)/);
    if(mi)out.issue=mi[1].trim();
    let names=[];
    try{names=(C().db().projects||[]).map(p=>p.name).filter(Boolean)}catch(e){names=[]}
    const hit=names.slice().sort((a,b)=>String(b).length-String(a).length).find(n=>text.indexOf(n)>=0);
    if(hit)out.project=hit;
    let t=text;
    out.tags.forEach(x=>{t=t.split('#'+x).join(' ')});
    if(mi)t=t.split(mi[0]).join(' ');
    if(dateWord)t=t.split(dateWord).join(' ');
    t=t.replace(/^[，,、:：\s-]+|[，,、:：\s-]+$/g,'').replace(/\s+/g,' ').trim();
    out.title=t.slice(0,80)||'工作记录';
    return out;
  }
  function capBar(){
    const p=capPv;
    const pv=p?`<div class="v24-cap-pv">
        <div class="cap-line"><b>将保存：</b><span>${esc(p.date)}</span>${p.project?` · <span class="tagx blue">${esc(p.project)}</span>`:' · 未关联项目'}${p.tags.length?p.tags.map(t=>`<span class="tagx">#${esc(t)}</span>`).join(''):''}</div>
        <div class="cap-title">${esc(p.title)}</div>
        ${p.issue?`<div class="cap-issue">卡点：${esc(p.issue)}</div>`:''}
        <div class="toolbar" style="margin-top:8px">
          <button class="small primary" data-action="v24-cap-save">保存记录</button>
          <button class="small" data-action="v24-cap-full">补充字段（完整表单）</button>
          <button class="small" data-action="v24-cap-cancel">取消</button>
          <span class="muted" style="font-size:12px">不改再按回车也直接保存</span>
        </div></div>`:'';
    const msg=capMsg?`<div class="v24-cap-msg">${esc(capMsg)}${capUndoId?`<button class="small" data-action="v24-cap-undo">撤销</button>`:''}</div>`:'';
    return `<div class="v24-capture">
      <div class="cap-row"><span class="cap-ico">${IC.rec||''}</span>
        <input id="v24CapInput" type="text" maxlength="200" autocomplete="off" value="${esc(capText)}"
          placeholder="一句话记录：项目 + 动作 + #标签">
        <button class="small primary" data-action="v24-cap-parse">解析</button>
      </div>${pv}${msg}</div>`;
  }
  const capFocus=()=>{try{const el=document.getElementById('v24CapInput');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}catch(e){}};
  function capPreview(){
    capPv=capParseText(capText);
    capMsg='';
    N.renderMain();capFocus();
  }
  function capCommit(){
    const p=capPv;if(!p)return;
    const C0=window.PMC_CORE;if(!C0){try{N.toast('核心存储未加载，已取消保存')}catch(e){}return}
    const d=C0.db();
    const rec={id:'R'+Date.now().toString(36),date:p.date,project:p.project||'',title:p.title,tags:p.tags.slice(),
      issue:p.issue||'',done:'',learn:'',insight:'',public:false};
    d.records=(Array.isArray(d.records)?d.records:[]);
    d.records.unshift(rec);
    try{window.PMCSTORE.save()}catch(e){try{N.toast('保存失败：'+(e&&e.message||e))}catch(_){}return}
    capUndoId=rec.id;capPv=null;capText='';
    capMsg='已保存 1 条：'+p.title+'（10 秒内可撤销）';
    if(capTimer)clearTimeout(capTimer);
    capTimer=setTimeout(()=>{capUndoId=null;capMsg='';try{N.renderMain()}catch(e){}},10000);
    N.renderMain();
    try{N.toast('已保存到工作记录；要补完成情况点「补充字段」')}catch(e){}
  }
  function capUndo(){
    if(!capUndoId)return;
    const C0=window.PMC_CORE;if(!C0)return;
    const d=C0.db();
    d.records=(Array.isArray(d.records)?d.records:[]).filter(r=>r.id!==capUndoId);
    try{window.PMCSTORE.save()}catch(e){}
    if(capTimer)clearTimeout(capTimer);
    capUndoId=null;capMsg='已撤销，这条记录未写入';
    N.renderMain();
  }
  /* 输入框回车：先出预览；预览未改动时再按回车直接保存 */
  document.addEventListener('keydown',e=>{
    const el=e.target;
    if(!el||el.id!=='v24CapInput'||e.key!=='Enter')return;
    e.preventDefault();
    capText=String(el.value||'');
    if(capPv&&capPv.raw===capText)capCommit();else capPreview();
  });
  document.addEventListener('input',e=>{const el=e.target;if(el&&el.id==='v24CapInput')capText=String(el.value||'')});

  /* S1 驾驶舱 6 板块：与「首页布局设置」的 HOME_BLOCKS 必须逐字一致 */
  const LAYOUT_BLOCKS=[['kpi','今日工作概览（4 指标）'],['focus','今日重点（5 条）'],['ai','AI 工作助手'],
    ['week','本周节奏'],['proj','项目进度'],['feed','近期动态与风险']];
  const DEF_ORDER=LAYOUT_BLOCKS.map(x=>x[0]);
  /* order 里缺失的板块按默认顺序补在后面；旧键经 LEGMAP 迁移；脏值一律回落默认 */
  function homeOrder(){
    let saved=[];
    try{saved=Array.isArray(hp&&hp.order)?hp.order.map(String):[]}catch(e){saved=[]}
    const out=[];
    saved.forEach(k=>{const nk=LEGMAP[k]||k;if(DEF_ORDER.includes(nk)&&out.indexOf(nk)<0)out.push(nk)});
    DEF_ORDER.forEach(k=>{if(out.indexOf(k)<0)out.push(k)});
    return out;
  }

  function data(){
    const d=C().db(),t=today(),ws=weekStart();
    /* 异常数据兜底：数组里的空元素先剔掉；非数组容器按值列表处理，避免首页任一卡片取值报错 */
    ['records','projects','milestones','plans','vocab','demands','materialReady','chatJudgments','achievementCards','changes','interviews','attachments'].forEach(k=>{d[k]=asArr(d[k])});
    const days=Array.from({length:7},(_,i)=>addD(ws,i));
    const todayR=d.records.filter(x=>x.date===t);
    const weekR=d.records.filter(x=>inR(x.date,ws,days[6]));
    const openMs=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const overdue=openMs.filter(x=>x.due&&x.due<t).sort((a,b)=>String(a.due).localeCompare(String(b.due)));
    const dueSoon=openMs.filter(x=>x.due&&x.due>=t&&x.due<=addD(t,3));
    const due7=openMs.filter(x=>x.due&&x.due>=t&&x.due<=addD(t,7));
    const duePlans=(d.plans||[]).filter(x=>x.status!=='完成'&&x.due&&x.due<=t);
    const planDue7=(d.plans||[]).filter(x=>x.status!=='完成'&&x.due&&x.due>=t&&x.due<=addD(t,7));
    const dueVocab=(d.vocab||[]).filter(x=>x.next&&x.next<=t);
    const activeP=(d.projects||[]).filter(x=>x.status!=='已完成'&&x.status!=='归档');
    const cards=d.achievementCards||[];
    const carded=new Set(cards.map(x=>x.recordId).filter(Boolean));
    const pendingAchv=d.records.filter(x=>(x.done||'').length>=8&&!carded.has(x.id));

    /* —— 项目风险聚合（只读） —— */
    const shortMat=(d.materialReady||[]).filter(x=>x.status==='缺料');
    const lateDemands=(d.demands||[]).filter(x=>x.status==='逾期'||(x.due&&x.due<t&&x.status!=='已交付'));
    const riskJudg=(d.chatJudgments||[]).filter(x=>x.type==='risk'&&x.status!=='ignored'&&x.status!=='converted');
    const openGapMs=openMs.filter(x=>x.gap);
    const issueRecs=d.records.filter(x=>x.issue);
    const stale=activeP.filter(p=>{
      const name=p.name||'';
      if(openMs.some(m=>m.projectName===name))return false;
      const last=d.records.filter(r=>r.project===name).map(r=>r.date||'').sort().pop()||'';
      return !last||last<addD(t,-STALE_DAYS);
    });
    const needQuant=cards.filter(c=>{
      const r=c.result||(c.star&&c.star.r)||'';
      return !String(r).trim()||/请补充可核实的结果/.test(r);
    });
    const demandDue7=(d.demands||[]).filter(x=>x.due&&x.due>=t&&x.due<=addD(t,7)&&x.status!=='已交付');

    const allMs=asArr(d.milestones);
    const closedMs=allMs.filter(x=>x&&x.status==='已闭环').length;

    /* —— 近期动态混合时间线 —— */
    const feed=[];
    d.records.slice(0,30).forEach(r=>feed.push({date:r.date||'',type:'记录',title:r.title||'工作记录',meta:r.project||''}));
    allMs.forEach(m=>{if(m.closed)feed.push({date:m.closed,type:'节点',title:m.title||m.model||'节点',meta:m.projectName||''})});
    (d.changes||[]).forEach(c=>feed.push({date:c.date||'',type:'变更',title:c.title||c.what||'项目变更',meta:c.projectName||''}));
    const recentFeed=feed.sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,6);

    let streak=0,cur=t;
    if(!d.records.some(x=>x.date===cur))cur=addD(t,-1);
    while(d.records.some(x=>x.date===cur)){streak++;cur=addD(cur,-1)}
    const byDay=days.map(x=>d.records.filter(r=>r.date===x).length);
    const upcome=(d.interviews||[]).filter(x=>x.date&&x.date>=t).sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0];

    /* —— 项目进度聚合（只读：节点闭环率 + 最近未闭环节点） —— */
    const projProgress=activeP.map(p=>{
      const ms=allMs.filter(m=>m.projectName===p.name);
      const closed=ms.filter(x=>x.status==='已闭环').length;
      const total=ms.length;
      const pct=total?Math.round(closed/total*100):0;
      const openMs=ms.filter(x=>x.status!=='已闭环').sort((a,b)=>String(a.due||'').localeCompare(String(b.due||'')));
      return {name:p.name,stage:p.stage||p.status||'进行中',status:p.status,brand:p.brand||p.category||'',pct,total,closed,next:openMs[0]||null};
    }).slice(0,5);

    const riskN=shortMat.length+lateDemands.length+riskJudg.length+stale.length+overdue.length+openGapMs.length;
    return {d,t,ws,days,todayR,weekR,openMs,overdue,dueSoon,due7,duePlans,planDue7,dueVocab,activeP,
      cards,pendingAchv,shortMat,lateDemands,riskJudg,openGapMs,issueRecs,stale,needQuant,demandDue7,
      closedMs,allMs,recentFeed,streak,byDay,upcome,riskN,projProgress};
  }

  const kpi=(tone,ico,label,val,unit,desc,nav,guide)=>`<div class="v24-kpi" data-tone="${tone}" ${nav?`data-nav="${nav}"`:''} style="cursor:pointer">
    <div class="k"><i>${IC[ico]||''}</i>${esc(label)}</div>
    <div class="v">${val}<small>${unit}</small></div>
    <div class="d">${desc}</div>
    ${guide&&!Number(val)?`<button class="kpi-guide" type="button" data-nav="${guide.nav}">${esc(guide.text)}</button>`:''}</div>`;

  /* ① 今日待办：工作项（节点）与个人学习提醒分组，工作优先 */
  function focusRows(s){
    const work=[],study=[];
    s.overdue.slice(0,3).forEach(x=>work.push({tag:'danger',t:'逾期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.dueSoon.slice(0,2).forEach(x=>work.push({tag:'warn',t:'将到期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,x.due?'截止 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.duePlans.slice(0,2).forEach(x=>study.push({tag:'warn',t:'计划',title:x.name||'学习计划',
      meta:['学习计划',x.due?'到期 '+fmt(x.due):''].filter(Boolean),act:`data-action="plan-done" data-id="${esc(x.id)}"`,btn:'完成'}));
    if(s.dueVocab.length)study.push({tag:'ok',t:'英语',title:`英语词汇复习 ${s.dueVocab.length} 个到期`,
      meta:['闪卡 / 听写 / 跟读 任选'],nav:'v22-flash',btn:'开始'});
    return {work:work.slice(0,4),study:study.slice(0,3)};
  }

  /* ② 项目风险面板 */
  function riskRows(s){
    const rows=[];
    s.shortMat.slice(0,3).forEach(x=>rows.push({tag:'danger',t:'缺料',title:x.material||'物料缺料',
      meta:[x.project,x.due?'需求日 '+fmt(x.due):''].filter(Boolean),nav:'v22-materialready'}));
    s.lateDemands.slice(0,3).forEach(x=>rows.push({tag:'danger',t:'逾期订单',title:x.orderNo||x.customer||'逾期订单',
      meta:[x.customer,x.due?'交付 '+fmt(x.due):''].filter(Boolean),nav:'v22-demand'}));
    s.riskJudg.slice(0,3).forEach(x=>{const f=x.fields||{};rows.push({tag:'danger',t:'风险研判',title:f.category||f.desc||'待处理风险',
      meta:['群消息研判','未处理'],nav:'v22-chat-judge'})});
    s.stale.slice(0,3).forEach(x=>rows.push({tag:'warn',t:'停滞',title:x.name||'长期未更新项目',
      meta:[`${STALE_DAYS} 天无关联记录`],nav:'projects'}));
    s.overdue.slice(0,2).forEach(x=>rows.push({tag:'danger',t:'逾期节点',title:x.title||x.model||'节点',
      meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),nav:'v22-projalert'}));
    s.openGapMs.slice(0,2).forEach(x=>rows.push({tag:'warn',t:'缺口节点',title:x.title||x.model||'节点',
      meta:[x.projectName,'缺口未闭环'],nav:'v22-exception'}));
    return rows;
  }

  /* ③ 即将到期（7 天） */
  function dueRows(s){
    const rows=[];
    s.due7.forEach(x=>rows.push({tag:'warn',t:'节点',title:x.title||x.model||'节点',meta:[x.projectName,fmt(x.due)].filter(Boolean),
      act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.planDue7.forEach(x=>rows.push({tag:'ok',t:'计划',title:x.name||'学习计划',meta:['学习计划',fmt(x.due)],
      act:`data-action="plan-done" data-id="${esc(x.id)}"`,btn:'完成'}));
    s.demandDue7.forEach(x=>rows.push({tag:'ok',t:'订单',title:x.orderNo||x.customer||'需求订单',meta:[x.customer,fmt(x.due)],nav:'v22-demand'}));
    return rows.sort((a,b)=>String(a.meta[1]||'').localeCompare(String(b.meta[1]||''))).slice(0,6);
  }

  /* ③ 智能概览（T1.9）：本地规则优先，AI 可选；AI 结果只存内存，采纳不落库 */
  let ov={text:'',mode:'local',at:''},ovPv=null;
  function localOv(s){
    const parts=[];
    parts.push(`今日记录 ${s.todayR.length} 条 · 本周 ${s.weekR.length} 条 · 连续 ${s.streak} 天`);
    const first=s.overdue[0];
    if(first)parts.push(`最需要先处理：${first.title||first.model||'逾期节点'}（应完成 ${fmt(first.due)}${first.projectName?'，项目 '+first.projectName:''}）`);
    if(s.due7.length)parts.push(`7 天内到期 ${s.due7.length} 个节点 · 待沉淀成果 ${s.pendingAchv.length} 条`);
    parts.push(`风险合计 ${s.riskN} 项（缺料 ${s.shortMat.length} / 逾期订单 ${s.lateDemands.length} / 停滞项目 ${s.stale.length}）`);
    return parts.join('\n');
  }
  function privacyLine(){
    const SVC=window.PMCAISVC;if(!SVC||!SVC.privacy)return '';
    const list=SVC.privacy.hardCounts().filter(x=>x.count>0);
    return `<div class="muted" style="font-size:12px;margin-top:6px">🔒 业务 AI 硬排除：${list.length?list.map(x=>x.label+' '+x.count+' 条').join(' / '):'本机暂无求职、面试、词汇数据'}；不支持单次手动放开。</div>`;
  }

  function achvBlock(s){
    const list=s.pendingAchv.slice(0,3);
    const rows=list.map(x=>`<div class="v24-mini"><span class="tagx ai">待整理</span><b>${esc(T(x.title||'工作记录').slice(0,24))}</b><span class="muted">${esc(x.date||'')}</span></div>`).join('');
    const q=s.needQuant.slice(0,3).map(x=>`<div class="v24-mini"><span class="tagx warn">待补量化</span><b>${esc(T(x.title||'成果卡').slice(0,24))}</b><span class="muted">结果/量化待补充</span></div>`).join('');
    return `${rows||`<div class="v24-empty">${s.cards.length?'已有成果卡 '+s.cards.length+' 张，简历素材来自这里':'还没有待整理成果。记录里填了「完成情况」后，这里会自动出现候选'}</div>`}
      ${q}
      <div class="v24-mini" style="border:none;padding-top:4px"><span class="tagx ok">简历</span><b>${esc(s.cards.filter(x=>x.public).length)} 张公开成果卡</b><span class="muted">会被简历页直接引用</span></div>`;
  }

  function engBlock(s){
    const d=s.d;
    const due=s.dueVocab.length,total=(d.vocab||[]).length;
    const mastered=(d.vocab||[]).filter(x=>(x.level||0)>=3).length;
    const todayEssay=(d.essays||[]).filter(x=>x.date===s.t).length;
    return `${total?`<div class="v24-mini"><span class="tagx ${due?'warn':'ok'}">${due?'待复习':'已完成'}</span><b>${due} 个词今天到期</b><span class="muted">共 ${total} 词 · 已掌握 ${mastered}</span></div>
      <div class="v24-mini"><span class="tagx">写作</span><b>今日作文 ${todayEssay} 篇</b><span class="muted">听写 / 跟读 / 默写任一即可</span></div>`
      :`<div class="v24-empty">还没有词汇，去「英语学习」导入或手动加 10 个词，系统会按 1/2/4/7/15/30 天排复习</div>`}
      <div class="v24-mini" style="border:none"><span class="tagx ok">连续</span><b>${s.streak} 天</b><span class="muted">记工作记录</span></div>`;
  }

  function homeCal(){
    try{return Object.assign({sel:today(),y:today().slice(0,4),m:today().slice(5,7)},JSON.parse(localStorage.getItem('pmc_home_cal')||'{}'))}catch{return{sel:today(),y:today().slice(0,4),m:today().slice(5,7)}}
  }
  function calBlock(s){
    const cal=homeCal();
    const firstDow=(new Date(+cal.y,+cal.m-1,1).getDay()+6)%7;
    const daysIn=new Date(+cal.y,+cal.m,0).getDate();
    const recDays=new Set((s.d.records||[]).map(x=>x.date));
    const cells=[];
    for(let i=0;i<firstDow;i++)cells.push('<span class="hc-day empty"></span>');
    for(let day=1;day<=daysIn;day++){
      const ymd=cal.y+'-'+String(cal.m).padStart(2,'0')+'-'+String(day).padStart(2,'0');
      const has=recDays.has(ymd),sel=ymd===cal.sel,isToday=ymd===today();
      cells.push(`<button type="button" class="hc-day ${sel?'sel':''} ${isToday?'today':''}" data-action="home-cal-day" data-id="${ymd}">${day}${has?'<i class="hc-dot"></i>':''}</button>`);
    }
    const dayR=(s.d.records||[]).filter(x=>x.date===cal.sel);
    return `<div class="hc-head"><button type="button" data-action="home-cal-prev" class="hc-nav" aria-label="上一月">‹</button><b>${cal.y}年${cal.m}月</b><button type="button" data-action="home-cal-next" class="hc-nav" aria-label="下一月">›</button></div>
    <div class="hc-grid">${['一','二','三','四','五','六','日'].map(w=>`<span class="hc-wd">${w}</span>`).join('')}${cells.join('')}</div>
    <div class="hc-daylist">${dayR.length?dayR.slice(0,6).map(x=>`<div class="v24-mini"><b>${esc(T(x.title||'工作记录').slice(0,22))}</b><span class="muted">${esc(x.project||'')}</span></div>`).join(''):'<div class="v24-empty">当天暂无工作记录</div>'}</div>`;
  }

  /* 项目进度行（只读聚合：节点闭环率 + 最近未闭环节点） */
  function projRow(x){
    const meta=x.total?`节点闭环 ${x.closed}/${x.total} · ${x.pct}%`:'暂无跟踪节点';
    const next=x.next?` · 关键节点：${esc(x.next.title||x.next.model||'未命名节点')}${x.next.due?'（'+fmt(x.next.due)+'）':''}`:'';
    return `<div class="v24-proj" data-nav="projects" style="cursor:pointer">
      <div class="pr-top"><b>${esc(x.name)}</b><span class="tagx blue">${esc(x.stage)}</span></div>
      <div class="pr-bar"><i style="width:${x.pct}%"></i></div>
      <div class="pr-meta">${meta}${next}</div></div>`;
  }

  /* 本周节奏里的“事项名称”：优先报最近未闭环节点，全部闭环时明确说明 */
  function msNext(s){
    const open=s.allMs.filter(x=>x&&x.status!=='已闭环');
    if(!open.length)return ' · 节点已全部闭环';
    const nx=open.slice().sort((a,b)=>String(a.due||'~').localeCompare(String(b.due||'~')))[0];
    const name=T(nx.title)||T(nx.model)||T(nx.name)||'未命名节点';
    const when=nx.due?'（'+fmt(nx.due)+'）':'';
    return ` · 最近未闭环：${esc(name)}${when}`;
  }

  /* 「今天先做」：固定规则取前 3 条（逾期节点 → 今日到期节点 → 逾期订单 → 缺料物料
     → 今日到期学习计划 → 停滞项目 → 待沉淀成果 → 今日未记录提醒）
     纯本地规则，不调用 AI；无数据给空态，数据过多给「还有 N 项」兜底 */
  function focusPick(s){
    const all=[];
    s.overdue.forEach(x=>all.push({tag:'danger',t:'逾期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),
      act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.openMs.filter(x=>x.due===s.t).forEach(x=>all.push({tag:'warn',t:'今日到期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,'今天到期'].filter(Boolean),
      act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    /* 逾期订单：按交期升序，最先交付的排前面（只读既有字段，不新增统计口径） */
    s.lateDemands.slice().sort((a,b)=>String(a.due||'9999').localeCompare(String(b.due||'9999')))
      .forEach(x=>all.push({tag:'danger',t:'逾期订单',title:x.orderNo||x.customer||'逾期订单',
        meta:[x.customer&&x.orderNo?x.customer:'',x.project||'',x.due?'交期 '+fmt(x.due):''].filter(Boolean),
        nav:'v22-demand',btn:'查看'}));
    /* 缺料物料：阻塞试产/交付的硬约束 */
    s.shortMat.forEach(x=>all.push({tag:'danger',t:'缺料',title:x.material||x.title||'物料缺料',
      meta:[x.project||x.projectName||'','齐套状态 缺料'].filter(Boolean),nav:'v22-materialready',btn:'处理'}));
    s.duePlans.forEach(x=>all.push({tag:'warn',t:'学习计划',title:x.name||'学习计划',
      meta:['学习计划',x.due?'到期 '+fmt(x.due):''].filter(Boolean),
      act:`data-action="plan-done" data-id="${esc(x.id)}"`,btn:'完成'}));
    s.stale.forEach(x=>all.push({tag:'warn',t:'停滞项目',title:x.name||'长期未更新项目',
      meta:[`${STALE_DAYS} 天无关联记录`],nav:'projects',btn:'查看'}));
    s.pendingAchv.forEach(x=>all.push({tag:'ok',t:'待沉淀',title:T(x.title||'工作记录')||'工作记录',
      meta:['写了完成情况，可提炼成果卡',x.date||''].filter(Boolean),nav:'achievements',btn:'整理'}));
    if(!s.todayR.length)all.push({tag:'',t:'提醒',title:'今天还没有工作记录',
      meta:['花 3 分钟写一条，本周节奏才开始算'],act:'data-action="new-record"',btn:'去记录'});
    return {rows:all.slice(0,3),more:Math.max(0,all.length-3)};
  }

  function render(){
    hp=homePref(); /* 布局改动即时生效（保存/上移/恢复默认后无需刷新） */
    const s=data(),d=s.d,t=s.t;
    const {work:rows, study:studyRows}=focusRows(s);
    const risk=riskRows(s);
    const due=dueRows(s);
    const maxBar=Math.max(1,...s.byDay);
    const pct=Math.min(100,Math.round(s.weekR.length/Math.max(1,weekGoal())*100));
    const goal=weekGoal();
    const hour=new Date().getHours();
    const hello=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上';
    /* 称呼来自「首页布局设置」本地偏好，空值回落到不带称呼的原文案 */
    let call='';try{call=String((hp&&hp.call)||'').trim().slice(0,12)}catch(e){call=''};
    const helloText=call?hello+'，'+call:hello;
    const riskRate=s.allMs.length?Math.round(s.closedMs/s.allMs.length*100):0;
    const msStat=s.allMs.length?`节点闭环率 ${riskRate}%（${s.closedMs}/${s.allMs.length}）${msNext(s)}`:'节点闭环率 — · 本周还没有跟踪节点，添加节点后自动统计';

    /* —— 板块卡片：与「首页布局设置」LAYOUT_BLOCKS 一一对应，关掉即不渲染 —— */
    const focus=focusPick(s);
    const cards={};
    cards.focus=show('focus')?`<div class="v24-card v24-card-focus">
          <div class="ch"><h3>今天先做</h3><span class="muted" style="font-size:12px">本地规则 · 按优先级取前 3</span></div>
          ${focus.rows.length?focus.rows.map((r,i)=>`<div class="v24-todo">
            <span class="v24-ord">${i+1}</span>
            <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
            <span class="tagx ${r.tag}">${r.t}</span>
            <button class="small" ${r.act||`data-nav="${r.nav}"`}>${r.btn}</button>
          </div>`).join(''):`<div class="v24-empty">今天没有逾期、今日到期、停滞或待沉淀项，按自己的节奏推进。</div>`}
          ${focus.more?`<div class="v24-mini" style="border:none"><span class="tagx">还有</span><b>${focus.more} 项待处理</b><span class="muted"><button class="link" data-nav="v22-projalert">全部提醒 →</button></span></div>`:''}
        </div>`:'';
    cards.todo=show('todo')?`<div class="v24-card">
          <div class="ch"><h3>今日行动</h3><button class="link" data-nav="v22-projalert">全部提醒 →</button></div>
          <div class="v24-group-label">工作待办与临近节点</div>
          ${rows.length?rows.map(r=>`<div class="v24-todo">
            <span class="dot" ${r.act||`data-nav="${r.nav}"`} title="${r.btn}"></span>
            <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
            <span class="tagx ${r.tag}">${r.t}</span>
            <button class="small" ${r.act||`data-nav="${r.nav}"`}>${r.btn}</button>
          </div>`).join(''):`<div class="v24-empty">今天没有逾期或到期的待办。<br>用「快捷录入」写一句「记录今天…」，系统就开始帮你算节奏。</div>`}
          <div class="v24-group-label">风险提醒</div>
          ${risk.length?risk.map(r=>`<div class="v24-mini" ${r.nav?`data-nav="${r.nav}"`:''} style="cursor:pointer">
            <span class="tagx ${r.tag}">${r.t}</span><b>${esc(r.title)}</b><span class="muted">${r.meta.map(esc).join(' · ')}</span></div>`).join('')
          :`<div class="v24-empty">暂无缺料、逾期、停滞或缺口风险，节奏健康。</div>`}
          ${studyRows.length?`<div class="v24-group-label v24-group-study">个人学习提醒（辅助）</div>
          ${studyRows.map(r=>`<div class="v24-todo v24-todo-study">
            <span class="dot" ${r.act||`data-nav="${r.nav}"`} title="${r.btn}"></span>
            <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
            <span class="tagx ${r.tag}">${r.t}</span>
            <button class="small" ${r.act||`data-nav="${r.nav}"`}>${r.btn}</button>
          </div>`).join('')}`:''}
        </div>`:'';
    cards.quick=show('quick')?`<div class="v24-card">
          <div class="ch"><h3>快速入口</h3><span class="muted" style="font-size:12px">直达真实表单，本地保存</span></div>
          <div class="v24-quick">
            <button class="small" data-action="new-record"><span class="qi">${IC.rec}</span><span>工作记录</span></button>
            <button class="small" data-action="new-project"><span class="qi">${IC.folder}</span><span>新建项目</span></button>
            <button class="small" data-action="new-milestone"><span class="qi">${IC.node}</span><span>添加节点</span></button>
            <button class="small" data-action="new-change"><span class="qi">${IC.change}</span><span>需求变更</span></button>
            <button class="small" data-action="new-record"><span class="qi">${IC.alert}</span><span>异常登记</span></button>
            <button class="small" data-nav="attachments"><span class="qi">${IC.attach}</span><span>附件上传</span></button>
          </div>
          <button class="small v24-quick-report" data-v24ask="把这周的工作记录整理成周报，按成果/问题/小结三段">${IC.sparkles} 生成周报</button>
          <div class="v24-quick-local">
            <button class="small" data-v25local="daily">${IC.file} 本地日报</button>
            <button class="small" data-v25local="weekly">${IC.calendar} 本地周报</button>
          </div>
          <div class="v24-quick-tip">建议每天花 3 分钟记录：完成事项、异常问题、跟进动作和下一步计划。</div>
        </div>`:'';
    cards.overview=show('overview')?`<div class="v24-card v24-card-overview">
          <div class="ch"><h3>智能概览</h3><span class="muted" style="font-size:12px">${ov.mode==='ai'?'AI 已采纳（仅本次会话）':'本地规则 · 可核对'}</span></div>
          <div class="v24-mini"><span class="tagx ${s.overdue.length?'danger':'ok'}">待办</span><b>逾期 ${s.overdue.length} · 7 天内 ${s.due7.length}</b><span class="muted">待沉淀成果 ${s.pendingAchv.length} 条</span></div>
          <div class="notice" style="white-space:pre-wrap">${esc(ovPv?ovPv.summary:(ov.text||localOv(s)))}</div>
          <div class="toolbar">
            ${ovPv?`<button class="small primary" data-action="v24-overview-accept">采纳概览</button><button class="small" data-action="v24-overview-drop">丢弃</button>`
              :`<button class="small" data-action="v24-overview-ai">生成概览</button><button class="small" data-nav="v22-projalert">全部提醒 →</button>`}
          </div>
          ${privacyLine()}
        </div>`:'';
    cards.proj=show('proj')?`<div class="v24-card v24-card-proj">
          <div class="ch"><h3>项目进度</h3><button class="link" data-nav="projects">项目管理 →</button></div>
          ${s.projProgress.map(projRow).join('')||`<div class="v24-empty">添加新品项目后，在这里查看项目概况、阶段与关键节点。</div>`}
        </div>`:'';
    cards.recent=show('recent')?`<div class="v24-card v24-card-recent">
          <div class="ch"><h3>近期工作动态</h3><button class="link" data-nav="v22-week">全部记录 →</button></div>
          ${s.recentFeed.map(x=>`<div class="v24-mini"><span class="tagx">${esc(x.type)}</span><b>${esc(T(x.title||'').slice(0,24))}</b><span class="muted">${esc(x.meta||'')}${x.date?' · '+fmt(x.date):''}</span></div>`).join('')
          ||'<div class="v24-empty">还没有动态，用上方「快捷录入」或「工作记录」写入第一条</div>'}
          <div class="v24-mini" style="border:none"><span class="tagx ok">闭环</span><b>记录 → 成果卡 → 简历</b><span class="muted">素材 ${d.records.filter(x=>x.done||x.learn||x.issue).length} · 附件 ${(d.attachments||[]).length}</span></div>
        </div>`:'';
    cards.due=show('due')?`<div class="v24-card">
          <div class="ch"><h3>即将到期（7 天）</h3><span class="muted" style="font-size:12px">节点 / 计划 / 订单</span></div>
          ${due.length?due.map(r=>`<div class="v24-todo">
            <span class="dot" ${r.act||`data-nav="${r.nav}"`} title="${r.btn||'查看'}"></span>
            <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
            <span class="tagx ${r.tag}">${r.t}</span>
            ${r.act?`<button class="small" ${r.act}>${r.btn}</button>`:`<button class="small" ${r.nav?`data-nav="${r.nav}"`:''}>查看</button>`}
          </div>`).join(''):`<div class="v24-empty">未来 7 天暂无到期事项。</div>`}
        </div>`:'';
    cards.achv=show('achv')?`<div class="v24-card">
          <div class="ch"><h3>成果沉淀</h3><button class="link" data-nav="achievements">成果卡 →</button><button class="link" data-nav="v22-insights">心得 →</button></div>
          ${achvBlock(s)}
          ${s.upcome?`<div class="v24-mini" style="border:none"><span class="tagx ai">面试</span><b>${esc(fmt(s.upcome.date))}</b><span class="muted">${esc(s.upcome.company||'')}</span></div>`:''}
        </div>`:'';
    cards.study=show('study')?`<div class="v24-card">
          <div class="ch"><h3>学习计划</h3><button class="link" data-nav="plans">学习计划 →</button></div>
          ${s.duePlans.length?s.duePlans.slice(0,3).map(x=>`<div class="v24-mini"><span class="tagx warn">计划</span><b>${esc(x.name||'学习计划')}</b><span class="muted">${x.due?'到期 '+fmt(x.due):''}</span></div>`).join(''):''}
          ${s.dueVocab.length?`<div class="v24-mini"><span class="tagx ok">英语</span><b>${s.dueVocab.length} 个词今天到期</b><span class="muted">去闪卡复习</span></div>`:''}
          ${!s.duePlans.length&&!s.dueVocab.length?'<div class="v24-empty">今天没有到期的学习任务。</div>':''}
        </div>`:'';
    cards.week=show('week')?`<div class="v24-card">
          <div class="ch"><h3>本周节奏与趋势</h3><span class="muted" style="font-size:12px">${s.weekR.length} / ${goal} 条 · 目标完成 ${pct}%</span></div>
          <div class="v24-bars">
            ${s.byDay.every(n=>!n)?`<div class="v24-empty" style="flex:1;align-self:center">本周还没有记录，记一条这里就长出柱子</div>`
            :s.days.map((dt,i)=>`<div class="b ${s.byDay[i]?'on':''}" style="height:${Math.max(6,Math.round(s.byDay[i]/maxBar*56))}px" title="${dt}：${s.byDay[i]} 条"><span>${['一','二','三','四','五','六','日'][i]}</span></div>`).join('')}
          </div>
          <div style="height:16px"></div>
          <div class="muted" style="font-size:12px">${msStat} · 问题记录 ${s.issueRecs.length} 条 · 含完成情况 ${s.weekR.filter(x=>x&&x.done).length} 条</div>          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="small" data-nav="v22-week">本周明细</button>
            <button class="small" data-v24ask="把这周的工作记录整理成周报，按成果/问题/小结三段">${IC.sparkles} 生成周报</button>
          </div>
        </div>`:'';
    cards.eng=show('eng')?`<div class="v24-card">
          <div class="ch"><h3>英语成长</h3><button class="link" data-nav="english">英语中心 →</button></div>
          ${engBlock(s)}
        </div>`:'';
    cards.cal=show('cal')?`<div class="v24-card">
          <div class="ch"><h3>工作日历</h3><button class="link" data-nav="v22-workcal">完整日历 →</button></div>
          ${calBlock(s)}
        </div>`:'';
    const order=homeOrder().filter(k=>cards[k]);
    const boardHtml=order.length
      ?`<div class="v24-grid">${order.map(k=>cards[k]).join('')}</div>`
      :`<div class="v24-grid"><div class="v24-card"><div class="ch"><h3>首页板块已全部关闭</h3><button class="link" data-nav="v22-homelayout">去「首页布局设置」开启 →</button></div><div class="v24-empty">上方的 KPI 与快捷区仍然可用，建议至少保留「今天先做」和「近期工作动态」。</div></div></div>`;

    return `<div class="v24-home">
      <!-- 第一层：页面标题 -->
      <div class="v24-pagehead">
        <div class="ph-main">
          <div class="eyebrow">PERSONAL COMMAND CENTER</div>
          <h1>工作台首页</h1>
          <div class="sub">${helloText}，今天把 1–2 件事推进一点 · ${t} ${wd} · 本周已记 ${s.weekR.length} 条 · 连续 ${s.streak} 天</div>
        </div>
        <div class="ph-actions">
          <button class="primary" data-action="new-record">＋ 新增工作记录</button>
        </div>
      </div>

      <!-- 第二层：统计卡片（口径不变：本周记录仍为本周累计） -->
      <div class="v24-kpis">
        ${kpi('blue','todo','今日待办',s.overdue.length+s.duePlans.length,' 项',`逾期 ${s.overdue.length} · 到期计划 ${s.duePlans.length}`,'v22-today-todo')}
        ${kpi('violet','week','本周记录',s.weekR.length,' 条',`今日 ${s.todayR.length} 条 · 目标完成 ${pct}%`,'v22-week',{nav:'records',text:'记录今天的工作'})}
        ${kpi('green','projects','在办项目',s.activeP.length,' 个',`未闭环节点 ${s.openMs.length} 个`,'projects',{nav:'projects',text:'创建第一个新品项目'})}
        ${kpi('amber','achv','待沉淀成果',s.pendingAchv.length,' 条',`已有成果卡 ${s.cards.length} 张`,'achievements',{nav:'achievements',text:'从工作记录提炼成果'})}
      </div>

      ${capBar()}

      <!-- 手机端四列紧凑快捷区（桌面隐藏；复用既有真实动作） -->
      <div class="v24-quick-mobile">
        <button data-action="new-record"><span class="qi">${IC.rec}</span><span>工作记录</span></button>
        <button data-action="new-project"><span class="qi">${IC.folder}</span><span>新建项目</span></button>
        <button data-action="new-milestone"><span class="qi">${IC.node}</span><span>添加节点</span></button>
        <button data-action="new-record"><span class="qi">${IC.alert}</span><span>异常登记</span></button>
      </div>

      ${boardHtml}
    </div>`;
  }

  /* ==================== S1 · 驾驶舱首页（新骨架） ====================
     只在开关未开旧版时接管渲染；旧 render() 原样保留用于回滚。
     本轮范围：统一操作区 / 4 指标 / 今日重点（5 条去重）/ AI 折叠卡。
     本周节奏、项目进度、近期动态暂沿用既有卡片，S2、S3 再按新设计重做。 */
  const LEGACY=()=>{try{return localStorage.getItem('pmc_home_v24legacy')==='1'}catch(e){return false}};
  const aiEnabled=()=>{const S=window.PMCAISVC;try{return !!(S&&S.config&&S.config().enabled)}catch(e){return false}};
  const aiState=()=>aiEnabled()?'AI 已配置':(window.PMCAISVC?'AI 未启用 · 基础功能正常':'智能服务层未加载');
  const jumpSearch=q=>{if(!q)return;const el=document.getElementById('v22Search');if(!el)return;
    el.value=q;try{el.dispatchEvent(new Event('input',{bubbles:true}))}catch(e){}el.focus()};

  /* 风险：6 类来源合并，同一实体只算 1 条（节点既逾期又有缺口时只出现一次） */
  function riskList(s){
    const out=[],seen={};
    const add=(k,o)=>{if(!k||seen[k])return;seen[k]=1;out.push(o)};
    s.shortMat.forEach(x=>add('mr:'+x.id,{tag:'danger',t:'缺料',title:x.material||x.title||'物料缺料',meta:[x.project||x.projectName,'齐套 缺料'].filter(Boolean),nav:'v22-materialready'}));
    s.lateDemands.forEach(x=>add('dm:'+x.id,{tag:'danger',t:'逾期订单',title:x.orderNo||x.customer||'逾期订单',meta:[x.customer,x.due?'交期 '+fmt(x.due):''].filter(Boolean),nav:'v22-demand'}));
    s.riskJudg.forEach(x=>{const f=x.fields||{};add('cj:'+x.id,{tag:'danger',t:'风险',title:f.category||f.desc||'待处理风险',meta:['群消息研判','未处理'],nav:'v22-chat-judge'})});
    s.stale.forEach(x=>add('p:'+(x.name||x.id),{tag:'warn',t:'停滞',title:x.name||'长期未更新项目',meta:[STALE_DAYS+' 天无关联记录'],nav:'projects'}));
    s.overdue.forEach(x=>add('ms:'+x.id,{tag:'danger',t:'逾期',title:x.title||x.model||'节点',meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),nav:'v22-projalert'}));
    s.openGapMs.forEach(x=>add('ms:'+x.id,{tag:'warn',t:'缺口',title:x.title||x.model||'节点',meta:[x.projectName,'缺口未闭环'].filter(Boolean),nav:'v22-exception'}));
    return out;
  }

  /* 今日重点：统一队列（逾期 → 今日到期 → 逾期订单 → 缺料 → 7 天内到期 → 缺口 → 停滞 → 待沉淀 → 无记录提醒） */
  function focusQueue(s){
    const out=[],seen={};
    const add=(k,o)=>{if(!k||seen[k])return;seen[k]=1;out.push(o)};
    s.overdue.forEach(x=>add('ms:'+x.id,{tag:'danger',t:'逾期',title:x.title||x.model||'未命名节点',meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.openMs.filter(x=>x.due===s.t).forEach(x=>add('ms:'+x.id,{tag:'warn',t:'今日到期',title:x.title||x.model||'未命名节点',meta:[x.projectName,'今天到期'].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.lateDemands.slice().sort((a,b)=>String(a.due||'9999').localeCompare(String(b.due||'9999'))).forEach(x=>add('dm:'+x.id,{tag:'danger',t:'逾期订单',title:x.orderNo||x.customer||'逾期订单',meta:[x.customer,x.project,x.due?'交期 '+fmt(x.due):''].filter(Boolean),nav:'v22-demand',btn:'查看'}));
    s.shortMat.forEach(x=>add('mr:'+x.id,{tag:'danger',t:'缺料',title:x.material||x.title||'物料缺料',meta:[x.project||x.projectName||'','齐套状态 缺料'].filter(Boolean),nav:'v22-materialready',btn:'处理'}));
    s.due7.forEach(x=>add('ms:'+x.id,{tag:'info',t:'7 天内',title:x.title||x.model||'未命名节点',meta:[x.projectName,x.due?'到期 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.openGapMs.forEach(x=>add('ms:'+x.id,{tag:'warn',t:'缺口',title:x.title||x.model||'节点',meta:[x.projectName,'缺口未闭环'].filter(Boolean),nav:'v22-exception',btn:'查看'}));
    s.stale.forEach(x=>add('p:'+(x.name||x.id),{tag:'warn',t:'停滞',title:x.name||'长期未更新项目',meta:[STALE_DAYS+' 天无关联记录'],nav:'projects',btn:'查看'}));
    s.pendingAchv.forEach(x=>add('rec:'+x.id,{tag:'ok',t:'待沉淀',title:T(x.title||'工作记录')||'工作记录',meta:['写了完成情况，可提炼成果卡',x.date||''].filter(Boolean),nav:'achievements',btn:'整理'}));
    if(!s.todayR.length)add('hint',{tag:'',t:'提醒',title:'今天还没有工作记录',meta:['花 3 分钟写一条，本周节奏才开始算'],act:'data-action="new-record"',btn:'去记录'});
    return out;
  }

  /* ---------- S2 视觉改版：按参考图的两列卡片布局 ---------- */
  const lastQA=()=>{try{const v=JSON.parse(localStorage.getItem('pmc_ck_lastqa')||'null');return v&&v.q?v:null}catch(e){return null}};
  const setLastQA=v=>{try{if(v)localStorage.setItem('pmc_ck_lastqa',JSON.stringify(v));else localStorage.removeItem('pmc_ck_lastqa')}catch(e){}};
  /* 纯本地规则问答：直接用 P4.2 的 PMCQA.run，不联网、不外发；问不出结果就给中性提示 */
  const answerOf=q=>{
    try{
      const R=window.PMCQA&&window.PMCQA.run?window.PMCQA.run(q):null;
      if(!R)return {q:q,a:'问答模块未加载，可先用顶栏搜索。',n:0};
      const first=R.groups.filter(g=>g.total>0)[0]||null;
      const row=first&&first.rows&&first.rows[0]?first.rows[0]:null;
      let a;
      if(!R.total)a='没有找到匹配的记录。可以加上项目名或时间范围再说一次（例如「上周」「本月」「近 7 天」）。';
      else{
        const names=R.groups.filter(g=>g.total>0).map(g=>g.label+' '+g.total+' 条').slice(0,3);
        a='找到 '+R.total+' 条：'+names.join('、')+(row?'；其中「'+String(row.title||'').slice(0,26)+'」最相关。':'');
      }
      return {q:q,a:a,n:R.total};
    }catch(e){return {q:q,a:'本地问答计算失败，请稍后重试。',n:0}}
  };

  const cardH=(t,extra)=>`<div class="ck2-h"><h3>${t}</h3>${extra||''}</div>`;

  /* 统一操作区：一句话记录 + 高频动作（细单行，和参考图同一视觉重量） */
  function opBar(){
    return `<div class="ck-op ck2-op">
      <div class="ck-op-q">${capBar()}</div>
      <div class="ck-op-a">
        <button class="ck2-opa" data-action="new-record">${IC.rec||''}记一条</button>
        <button class="ck2-opa" data-action="new-project">${IC.folder||''}项目</button>
        <button class="ck2-opa" data-action="new-milestone">${IC.node||''}节点</button>
        <button class="ck2-opa" data-action="new-change">${IC.change||''}变更</button>
        <button class="ck2-opa" data-nav="v22-projalert">${IC.alert||''}异常</button>
      </div>
    </div>`;
  }

  /* 智能问答卡：常显输入行；有最近一问就显示 Q/A 预览，没有就给示例问句；AI 未配置时显示未启用态但问答仍可用 */
  function aiCard(){
    const last=lastQA();
    let aiOn=false;try{aiOn=!!(window.PMCAI&&typeof PMCAI.available==='function'&&PMCAI.available())}catch(e){aiOn=false}
    const sub=aiOn?'已接入 AI · 问答仍走本地规则，联网需你手动确认':'AI 未启用 · 本地规则问答可用，不影响其他模块';
    const offTag=aiOn?'':'<em class="ck2-off">未启用</em>';
    const chips=`<div class="ck-ai-chips">
      <button class="small" data-action="v24-ck-ai-chip" data-id="上周有没有异常没关闭">上周有没有异常没关闭</button>
      <button class="small" data-action="v24-ck-ai-chip" data-id="本月「新品 A1」有哪些工作记录">本月「新品 A1」有哪些记录</button>
      <button class="small" data-action="v24-ck-ai-chip" data-id="本周工作记录">本周工作记录</button>
      <button class="small" data-v25local="daily">生成今日日报</button>
      <button class="small" data-v25local="weekly">生成本周周报</button>
    </div>`;
    return `<div class="v24-card ck-ai ck2-ai">
      <div class="ck2-h ck2-aih"><span class="ck2-ic">${IC.sparkles||''}</span>
        <div class="ck2-t"><b>智能问答${offTag}</b><span>${sub}</span></div></div>
      <div class="qa-row">
        <input id="ckAiInput" type="text" autocomplete="off" placeholder="搜索或直接提问：上周有没有异常没关闭">
        <button class="qa-send" data-action="v24-ck-ai-ask" aria-label="提问"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg></button>
      </div>
      <div class="ck-ai-body">
        ${last?`<div class="qa-pair">
          <div class="qa-q"><span class="qa-ic">Q</span><p>${esc(last.q)}</p><span class="qa-n">命中 ${last.n} 条</span></div>
          <div class="qa-a"><span class="qa-ic a">A</span><p>${esc(last.a)}</p></div>
          <div class="qa-foot"><button class="link" data-action="v24-ck-ai-open">在搜索结果里看全部 →</button>
            <button class="link" data-action="v24-ck-ai-clear">清除</button></div>
        </div>`:''}
        ${chips}
      </div>
    </div>`;
  }

  /* 今日概览：4 个真实指标，数字在前、口径在后 */
  function kpiBlock(s){
    const msToday=s.openMs.filter(x=>x.due&&x.due===s.t).length;
    const risk=riskList(s).length;
    const goal=weekGoal();
    const pctW=Math.min(100,Math.round(s.weekR.length/Math.max(1,goal)*100));
    const tile=(ico,tone,label,val,unit,desc,nav)=>`<div class="v24-kpi ck2-ktile" data-tone="${tone}" ${nav?`data-nav="${nav}"`:''}>
      <div class="ck2-kh"><i>${IC[ico]||''}</i><span class="k">${esc(label)}</span><b class="ck2-ar">›</b></div>
      <div class="v">${val}<small>${unit}</small></div>
      <div class="d">${desc}</div></div>`;
    return `<div class="v24-card ck-kpic"><div class="ck2-h"><h3>今日概览</h3><span class="ck2-ico">${IC.week||""}</span></div><div class="ck-kpis ck2-kpis">
      ${tile('todo','blue','今日待办',s.overdue.length+msToday+s.duePlans.length,' 项',`逾期 ${s.overdue.length} · 今日到期 ${msToday} · 计划 ${s.duePlans.length}`,'v22-today-todo')}
      ${tile('projects','green','进行中项目',s.activeP.length,' 个',`未闭环节点 ${s.openMs.length} 个`,'projects')}
      ${tile('alert','amber','待处理风险',risk,' 项',`缺料 ${s.shortMat.length} · 逾期订单 ${s.lateDemands.length} · 停滞 ${s.stale.length}`,'v22-projalert')}
      ${tile('week','violet','本周记录',s.weekR.length,' 条',`今日 ${s.todayR.length} 条 · 目标完成 ${pctW}%`,'v22-week')}
    </div></div>`;
  }

  /* 今日任务：统一队列前 5 条 + 余数 */
  function focusCard(s,q){
    /* 手机端一屏更松：只列 4 条，桌面仍 5 条（D1 口径不变，余量走「还有 N 项」） */
    const LIM=(window.matchMedia&&matchMedia('(max-width:640px)').matches)?4:5;
    const top=q.slice(0,LIM),more=Math.max(0,q.length-LIM);
    const rows=top.map((r,i)=>`<div class="v24-todo ck2-row">
      <span class="ck2-sq ${r.tag}">${({danger:IC.alert,warn:IC.node,info:IC.rec,ok:IC.achv}[r.tag])||IC.rec||""}</span>
      <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
      <span class="tagx ${r.tag}">${r.t}</span>
      <button class="ck2-chev" ${r.act||`data-nav="${r.nav}"`}><span class="ck2-lbl">${r.btn}</span><span class="ck2-go">›</span></button>
    </div>`).join('');
    return `<div class="v24-card ck-focus">
      ${cardH('今日任务','<button class="link" data-nav="v22-projalert">查看全部 ›</button>')}
      ${top.length?rows:`<div class="v24-empty">今天没有逾期、今日到期或待沉淀项，按自己的节奏推进。</div>`}
      ${more?`<div class="v24-mini ck2-more"><span class="tagx">还有</span><b>${more} 项</b><button class="link" data-nav="v22-projalert">全部提醒 →</button></div>`:''}
      <div class="ck-links"><span class="muted">学习与个人成长</span>
        <button class="link" data-nav="plans">学习计划</button>
        <button class="link" data-nav="english">英语中心</button>
        <button class="link" data-nav="v22-workcal">工作日历</button>
        <button class="link" data-nav="achievements">成果卡</button></div>
    </div>`;
  }

  /* 项目进度：3 个最需要关注的项目，百分比 = 节点闭环率（与项目页同口径） */
  function projCard(s){
    /* 最需要关注 = 逾期节点多的优先，其次进度低的优先（100% 完成的排后面） */
    const lateN=n=>s.openMs.filter(m=>m.projectName===n&&m.due&&m.due<s.t&&m.due!==s.t).length;
    const list=(s.projProgress||[]).slice().sort((a,b)=>(lateN(b.name)-lateN(a.name))||((b.total?1:0)-(a.total?1:0))||(a.pct-b.pct)||String(a.name).localeCompare(String(b.name))).slice(0,3);
    const rows=list.map((p,i)=>`<div class="ck2-pr">
      <span class="ck2-pj p${i}">${esc(String(p.name||'').slice(0,1))}</span>
      <div class="ck2-pb">
        <div class="ck2-pt"><b>${esc(p.name)}</b><span class="ck2-pv">${p.total?p.pct+'%':'—'}</span></div>
        <div class="ck2-bar"><i style="width:${p.total?p.pct:0}%"></i></div>
        <div class="ck2-pm">${esc(p.stage)}${p.total?' · 节点闭环 '+p.closed+'/'+p.total:' · 还没有跟踪节点'}${p.next&&p.next.due?' · 最近 '+(p.next.title||'节点')+' '+fmt(p.next.due):''}</div>
      </div>
    </div>`).join('');
    return `<div class="v24-card ck-proj">
      ${cardH('<span class="ck2-d">项目进度</span><span class="ck2-m">最近项目</span>','<button class="link" data-nav="projects">查看全部 ›</button>')}
      ${list.length?rows:`<div class="v24-empty">添加新品项目后，这里显示项目阶段与节点闭环率。</div>`}
    </div>`;
  }

  /* 本周节奏：工作记录条数（不做工时推算） */
  function weekCard(s){
    const goal=weekGoal(),pctW=Math.min(100,Math.round(s.weekR.length/Math.max(1,goal)*100)),maxBar=Math.max(1,...s.byDay);
    const lv=n=>!n?'lv0':(n>=maxBar?'lv3':(n>maxBar*0.5?'lv2':'lv1'));
    return `<div class="v24-card ck-week">
      ${cardH('本周节奏',`<span class="ck2-rt">${s.weekR.length} / ${goal} 条 · <button class="link" data-nav="v22-week">明细 ›</button></span>`)}
      <div class="v24-bars ck2-bars">
        ${s.days.map((dt,i)=>`<div class="b ${lv(s.byDay[i])}" style="height:${Math.max(8,Math.round(s.byDay[i]/maxBar*72))}px" title="${dt}：${s.byDay[i]} 条"></div>`).join('')}
      </div>
      <div class="ck2-xlab">${['周一','周二','周三','周四','周五','周六','周日'].map(x=>`<span>${x}</span>`).join('')}</div>
      <div class="ck2-wsum"><span class="ck2-pill">本周记录</span><b>${s.weekR.length} 条</b><span class="muted">连续 ${s.streak} 天 · 目标完成 ${pctW}% · 口径按记录条数</span></div>
    </div>`;
  }

  /* 近期动态与风险：动态时间线 3 条 + 待处理风险汇总一行（风险明细留在异常管理页，避免与今日任务重复） */
  function feedCard(s){
    const rows=(s.recentFeed||[]).slice(0,3).map(x=>{
      const tone=x.type==='节点'?'green':(x.type==='变更'?'violet':'blue');
      return `<div class="ck2-fd"><i class="ck2-dot ${tone}"></i>
        <span class="ck2-ft">${esc(String(x.title||'').slice(0,22))}</span>
        <span class="ck2-fm">${esc(x.meta||'')}</span>
        <span class="ck2-fdate">${x.date?fmt(x.date):''}</span></div>`;
    }).join('');
    const risks=riskList(s);
    const parts=[s.shortMat.length?`缺料 ${s.shortMat.length}`:'',s.lateDemands.length?`逾期订单 ${s.lateDemands.length}`:'',s.stale.length?`停滞 ${s.stale.length}`:''].filter(Boolean);
    const riskLine=risks.length?`<div class="ck2-fd ck2-risk"><i class="ck2-dot danger"></i>
        <span class="ck2-ft">待处理风险 <b>${risks.length}</b> 项</span>
        <span class="ck2-fm">${esc(parts.join(' · ')||'详见异常管理')}</span>
        <button class="link ck2-fgo" data-nav="v22-projalert">去处理 ›</button></div>`:'';
    return `<div class="v24-card ck-feed">
      ${cardH('近期动态与风险','<button class="link" data-nav="v22-week">查看全部 ›</button>')}
      ${rows||'<div class="v24-empty">还没有动态，用上方「记一条」写入第一条</div>'}
      ${riskLine}
    </div>`;
  }

  function renderCockpit(){
    hp=homePref();
    const s=data(),d=s.d,t=s.t;
    const q=focusQueue(s);
    const hour=new Date().getHours();
    const hello=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上';
    let call='';try{call=String((hp&&hp.call)||'').trim().slice(0,12)}catch(e){call=''}
    const helloText=call?hello+'，'+call:hello;
    const L=[show('ai')?aiCard():'',show('kpi')?kpiBlock(s):'',show('focus')?focusCard(s,q):''].filter(Boolean).join('');
    const R=[show('week')?weekCard(s):'',show('proj')?projCard(s):'',show('feed')?feedCard(s):''].filter(Boolean).join('');
    const body=(L||R)?`<div class="ck-grid"><div class="ck-col">${L}</div><div class="ck-col">${R}</div></div>`
      :`<div class="v24-card ck-empty">
          ${cardH('首页板块已全部关闭','<button class="link" data-nav="v22-homelayout">去「首页布局设置」开启 →</button>')}
          <div class="v24-empty">记录条、搜索与导航菜单仍然可用。建议至少保留「今日任务」和「本周节奏」，首页才有可看的状态。</div>
        </div>`;
    return `<div class="v24-home ck-home">
      <div class="ck2-mhead"><h1>首页</h1><span class="ck2-av">${esc((call||'').slice(0,1)||'P')}</span></div>
      <div class="ck2-greet">
        <div><b>${helloText}</b><span class="ck2-sub">${t} ${wd} · 本周已记 ${s.weekR.length} 条 · 连续 ${s.streak} 天 · ${s.activeP.length} 个在办项目</span></div>
        <span class="ck2-stat">${d.records.length} 条记录 · ${d.projects.length} 个项目</span>
      </div>
      ${opBar()}
      ${body}
    </div>`;
  }

  N.registerPage('v22-home',{group:'今天',title:'工作台首页',render:()=>{
    try{return LEGACY()?render():renderCockpit()}catch(e){
      try{console.error('[v24-home] render failed',e)}catch(_){}
      return `<div class="v24-home"><div class="notice warn">首页数据异常，已降级显示：${esc(String(e&&e.message||e))}。<br>可在「数据备份」导出后做一致性检查，或刷新重试。</div>
        <div style="margin-top:12px"><button class="small" data-nav="v21backup">打开数据备份与检查</button></div></div>`;
    }
  }});

  /* ---------- T1.9 智能概览动作：服务层生成 → 内存预览 → 采纳/丢弃 ---------- */
  const onA=(a,fn)=>{try{window.PMCSTORE&&PMCSTORE.on(a,fn)}catch(e){}};
  onA('v24-cap-parse',()=>{const el=document.getElementById('v24CapInput');if(el)capText=String(el.value||'');capPreview()});
  onA('v24-cap-save',()=>capCommit());
  onA('v24-cap-cancel',()=>{capPv=null;capMsg='';N.renderMain();capFocus()});
  onA('v24-cap-undo',()=>capUndo());
  onA('v24-cap-full',()=>{
    const p=capPv;if(!p)return;
    if(typeof window.action!=='function'&&!(window.PMC_CORE&&window.PMC_CORE.action)){try{N.toast('完整表单未加载，请先直接保存或到工作记录页新增')}catch(e){}return}
    try{(window.PMC_CORE&&window.PMC_CORE.action)?window.PMC_CORE.action('new-record'):window.action('new-record')}catch(e){try{N.toast('打开完整表单失败')}catch(_){}return}
    const form=document.querySelector('.modal #form');
    if(!form)return;
    const set=(k,v)=>{const el=form.elements[k];if(el&&v!==undefined&&v!==null&&String(v)!=='')el.value=v};
    set('date',p.date);set('project',p.project);set('title',p.title);set('tags',p.tags.join(','));
    if(p.issue)set('issue',p.issue);
    const idea=form.querySelector('#recIdea');if(idea)idea.value=p.raw;
    try{N.toast('已把解析结果填进完整表单，可补完成情况后再保存')}catch(e){}
  });
  onA('v24-overview-ai',async()=>{
    const SVC=window.PMCAISVC;
    if(!SVC){try{N.toast('智能服务层未加载，无法生成概览')}catch(e){}return}
    const ctx=SVC.context.buildContext('home-overview');
    const s=data();
    ovPv=null;
    if(!SVC.config().enabled){
      ov={text:SVC.localSummary('home-overview'),mode:'local',at:''};
      N.renderMain();
      try{N.toast('AI 未启用：已用本地规则生成概览（数字来自本机真实数据）')}catch(e){}
      return;
    }
    try{N.toast('正在生成概览…（只发送勾选的业务上下文，已硬排除求职/面试/词汇）')}catch(e){}
    const msgs=[
      {role:'system',content:'你是 PMC 工作台的概览助手。只能使用给定事实归纳，不得新增或推测任何数字与结论。输出 3~5 行纯文本，每行一个要点，不要 Markdown 标题与列表符号。'},
      {role:'system',content:'【唯一事实来源】\n'+ctx.lines.map(l=>'- '+l).join('\n')},
      {role:'user',content:'请用 3~5 行概括今天最该关注的 1~3 件事，并写明来源类别（记录/节点/项目/订单/计划）。'}
    ];
    const r=await SVC.invoke(msgs,{scene:'home-overview',temperature:0.3,maxTokens:600});
    if(!r.ok){
      ov={text:SVC.localSummary('home-overview')+'\n（AI 调用失败，已回退本地规则：'+((r.error&&r.error.message)||'未知错误')+'）',mode:'local',at:''};
      N.renderMain();
      try{N.toast('AI 生成失败，已回退本地规则概览')}catch(e){}
      return;
    }
    ovPv=SVC.preview.open({scene:'home-overview',candidates:[],sources:ctx.sources,summary:r.text,trace:r.trace});
    N.renderMain();
    try{N.toast('已生成预览：点「采纳概览」才显示；不写库，刷新即丢弃')}catch(e){}
  });
  onA('v24-overview-accept',()=>{
    const SVC=window.PMCAISVC;
    if(!ovPv||!SVC){try{N.toast('没有待采纳的概览')}catch(e){}return}
    const text=ovPv.summary,at=ovPv.at;
    SVC.preview.confirm(ovPv.id);
    ov={text,mode:'ai',at};ovPv=null;
    N.renderMain();
    try{N.toast('已采纳本次概览（仅内存，刷新即丢弃，不写库）')}catch(e){}
  });
  onA('v24-overview-drop',()=>{
    const SVC=window.PMCAISVC;
    if(SVC&&ovPv)SVC.preview.cancel();
    ovPv=null;N.renderMain();
    try{N.toast('已丢弃预览，未产生任何写入')}catch(e){}
  });

  /* S1 驾驶舱：AI 卡折叠 / 跳搜索 / 示例问句 */
  /* S2 智能问答：问题与答案直接显示在卡里（纯本地规则），需要看全部再跳顶栏搜索 */
  onA('v24-ck-ai-ask',()=>{const el=document.getElementById('ckAiInput');const q=String((el&&el.value)||'').trim();
    if(!q){try{N.toast('先写一句要问的，例如「上周有没有异常没关闭」')}catch(e){}return}
    setLastQA(answerOf(q));N.renderMain()});
  onA('v24-ck-ai-chip',id=>{setLastQA(answerOf(String(id||'')));N.renderMain()});
  onA('v24-ck-ai-open',()=>{const l=lastQA();if(l)jumpSearch(l.q)});
  onA('v24-ck-ai-clear',()=>{setLastQA(null);N.renderMain()});
})();







