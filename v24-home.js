/* ============================================================
 * PMC V2.4 · 任务驱动首页 (v24-home.js)
 * 结构：AI 指令编辑区(全局组件) → 统计卡 → 今日聚焦 → 项目动态与异常
 *       → 成果与简历 → 英语与成长 → 最近动态
 * 所有数字来自 PMC_CORE.db()，不使用演示数据；空库显示空态引导。
 * ============================================================ */
(()=>{
  const N=window.PMCV22, C=()=>window.PMC_CORE;
  if(!N||!C())return;

  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ymd=d=>{const z=d||new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};
  const addD=(b,n)=>{const d=new Date(b+'T00:00:00');d.setDate(d.getDate()+n);return ymd(d)};
  const today=()=>ymd();
  const weekStart=()=>{const d=new Date(),w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return ymd(d)};
  const inR=(s,a,b)=>String(s||'')>=a&&String(s||'')<=b;
  const fmt=s=>String(s||'').slice(5,10).replace('-','/');
  const wd=['周日','周一','周二','周三','周四','周五','周六'][new Date().getDay()];

  function data(){
    const d=C().db(),t=today(),ws=weekStart();
    const days=Array.from({length:7},(_,i)=>addD(ws,i));
    const todayR=d.records.filter(x=>x.date===t);
    const weekR=d.records.filter(x=>inR(x.date,ws,days[6]));
    const openMs=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const overdue=openMs.filter(x=>x.due&&x.due<t).sort((a,b)=>String(a.due).localeCompare(String(b.due)));
    const dueSoon=openMs.filter(x=>x.due&&x.due>=t&&x.due<=addD(t,3));
    const duePlans=(d.plans||[]).filter(x=>x.status!=='完成'&&x.due&&x.due<=t);
    const dueVocab=(d.vocab||[]).filter(x=>x.next&&x.next<=t);
    const activeP=(d.projects||[]).filter(x=>x.status!=='已完成'&&x.status!=='归档');
    const cards=d.achievementCards||[];
    const carded=new Set(cards.map(x=>x.recordId).filter(Boolean));
    const pendingAchv=d.records.filter(x=>(x.done||'').length>=8&&!carded.has(x.id));
    const todoN=overdue.length+duePlans.length;
    let streak=0,cur=t;
    if(!d.records.some(x=>x.date===cur))cur=addD(t,-1);
    while(d.records.some(x=>x.date===cur)){streak++;cur=addD(cur,-1)}
    const byDay=days.map(x=>d.records.filter(r=>r.date===x).length);
    const upcome=(d.interviews||[]).filter(x=>x.date&&x.date>=t).sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0];
    return {d,t,ws,days,todayR,weekR,openMs,overdue,dueSoon,duePlans,dueVocab,activeP,todoN,streak,byDay,upcome,cards,pendingAchv};
  }

  const kpi=(tone,ico,label,val,unit,desc,nav)=>`<div class="v24-kpi" data-tone="${tone}" ${nav?`data-nav="${nav}"`:''} style="cursor:pointer">
    <div class="k"><i>${ico}</i>${esc(label)}</div>
    <div class="v">${val}<small>${unit}</small></div>
    <div class="d">${desc}</div></div>`;

  function focusRows(s){
    const rows=[];
    s.overdue.slice(0,3).forEach(x=>rows.push({tag:'danger',t:'逾期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,x.due?'应完成 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.dueSoon.slice(0,2).forEach(x=>rows.push({tag:'warn',t:'将到期',title:x.title||x.model||'未命名节点',
      meta:[x.projectName,x.due?'截止 '+fmt(x.due):''].filter(Boolean),act:`data-action="close-milestone" data-id="${esc(x.id)}"`,btn:'闭环'}));
    s.duePlans.slice(0,2).forEach(x=>rows.push({tag:'warn',t:'计划',title:x.name||'学习计划',
      meta:['学习计划',x.due?'到期 '+fmt(x.due):''].filter(Boolean),act:`data-action="plan-done" data-id="${esc(x.id)}"`,btn:'完成'}));
    if(s.dueVocab.length)rows.push({tag:'ok',t:'英语',title:`英语词汇复习 ${s.dueVocab.length} 个到期`,
      meta:['闪卡 / 听写 / 跟读 任选'],nav:'v22-flash',btn:'开始'});
    return rows.slice(0,6);
  }

  function projBlock(s){
    const d=s.d;
    const risk=s.overdue.slice(0,3);
    const changes=(d.changes||[]).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,2);
    const rows=[];
    risk.forEach(x=>rows.push(`<div class="v24-mini"><span class="tagx danger">逾期</span><b>${esc(x.title||'节点')}</b><span class="muted">${esc(x.projectName||'')} · ${esc(fmt(x.due))}</span></div>`));
    changes.forEach(x=>rows.push(`<div class="v24-mini"><span class="tagx">变更</span><b>${esc((x.title||x.what||'项目变更')).slice(0,26)}</b><span class="muted">${esc(x.date||'')}</span></div>`));
    if(!rows.length)rows.push(`<div class="v24-empty">${s.activeP.length?'在办项目暂无逾期节点，节奏健康':'还没有项目，去「项目」建一个，节点和异常会自动汇总到这里'}</div>`);
    return rows.join('');
  }

  function achvBlock(s){
    const d=s.d;
    const list=s.pendingAchv.slice(0,3);
    const rows=list.map(x=>`<div class="v24-mini"><span class="tagx ai">待整理</span><b>${esc((x.title||'工作记录').slice(0,24))}</b><span class="muted">${esc(x.date||'')}</span></div>`).join('');
    return `${rows||`<div class="v24-empty">${s.cards.length?'已有成果卡 '+s.cards.length+' 张，简历素材来自这里':'还没有待整理成果。记录里填了「完成情况」后，这里会自动出现候选'}</div>`}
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
    <div class="hc-daylist">${dayR.length?dayR.slice(0,6).map(x=>`<div class="v24-mini"><b>${esc((x.title||'工作记录').slice(0,22))}</b><span class="muted">${esc(x.project||'')}</span></div>`).join(''):'<div class="v24-empty">当天暂无工作记录</div>'}</div>`;
  }

  function render(){
    const s=data(),d=s.d,t=s.t;
    const rows=focusRows(s);
    const maxBar=Math.max(1,...s.byDay);
    const pct=Math.min(100,Math.round(s.weekR.length/Math.max(1,Number(localStorage.getItem('pmc_v23_week_goal')||12))*100));
    const hour=new Date().getHours();
    const hello=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好';

    return `<div class="v24-home">
      <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:2px 2px 0">
        <div style="font-size:18px;font-weight:650;color:var(--text-strong)">${hello}，今天把 1–2 件事推进一点</div>
        <div class="muted" style="font-size:12.5px">${t} ${wd} · 本周已记 ${s.weekR.length} 条 · 连续 ${s.streak} 天</div>
      </div>

      <div class="v24-kpis">
        ${kpi('blue','📌','今日待办',s.todoN,' 项',`逾期 ${s.overdue.length} · 到期计划 ${s.duePlans.length}`,'v22-today-todo')}
        ${kpi('violet','📝','本周记录',s.weekR.length,' 条',`今日 ${s.todayR.length} 条 · 目标完成 ${pct}%`,'v22-week')}
        ${kpi('green','📦','在办项目',s.activeP.length,' 个',`未闭环节点 ${s.openMs.length} 个`,'projects')}
        ${kpi('amber','🏅','待整理成果',s.pendingAchv.length,' 条',`成果卡 ${s.cards.length} 张`,'achievements')}
      </div>

      <div class="v24-grid">
        <div class="v24-card">
          <div class="ch"><h3>📌 今日工作聚焦</h3>
            <span class="muted" style="font-size:12px">${rows.length?rows.length+' 项 · 点右侧按钮直接完成':'暂无到期项'}</span></div>
          ${rows.length?rows.map(r=>`<div class="v24-todo">
            <span class="dot" ${r.act||`data-nav="${r.nav}"`} title="${r.btn}"></span>
            <div class="tx"><div>${esc(r.title)}</div><div class="meta">${r.meta.map(esc).join(' · ')}</div></div>
            <span class="tagx ${r.tag}">${r.t}</span>
            <button class="small" ${r.act||`data-nav="${r.nav}"`}>${r.btn}</button>
          </div>`).join(''):`<div class="v24-empty">今天没有逾期或到期的待办。<br>用上方指令写一句「记录今天…」，系统就开始帮你算节奏。</div>`}
        </div>

        <div class="v24-card">
          <div class="ch"><h3>📈 本周节奏</h3><span class="muted" style="font-size:12px">${s.weekR.length} / ${Number(localStorage.getItem('pmc_v23_week_goal')||12)} 条</span></div>
          <div class="v24-bars">
            ${s.byDay.every(n=>!n)?`<div class="v24-empty" style="flex:1;align-self:center">本周还没有记录，记一条这里就长出柱子</div>`
            :s.days.map((dt,i)=>`<div class="b ${s.byDay[i]?'on':''}" style="height:${Math.max(6,Math.round(s.byDay[i]/maxBar*56))}px" title="${dt}：${s.byDay[i]} 条"><span>${['一','二','三','四','五','六','日'][i]}</span></div>`).join('')}
          </div>
          <div style="height:16px"></div>
          <div class="muted" style="font-size:12px">含完成情况 ${s.weekR.filter(x=>x.done).length} 条 · 含问题 ${s.weekR.filter(x=>x.issue).length} 条 · 可直接生成周报</div>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="small" data-nav="v22-week">本周明细</button>
            <button class="small" data-v24ask="把这周的工作记录整理成周报，按成果/问题/小结三段">✨ 生成周报</button>
          </div>
        </div>
      </div>

      <div class="v24-grid">
        <div class="v24-card">
          <div class="ch"><h3>🚨 项目动态与异常</h3><button class="link" data-nav="v22-projalert">全部异常 →</button></div>
          ${projBlock(s)}
        </div>
        <div class="v24-card">
          <div class="ch"><h3>🏅 成果积累与简历</h3><button class="link" data-nav="achievements">成果卡 →</button><button class="link" data-nav="v22-insights">心得 →</button></div>
          ${achvBlock(s)}
          ${s.upcome?`<div class="v24-mini" style="border:none"><span class="tagx ai">面试</span><b>${esc(fmt(s.upcome.date))}</b><span class="muted">${esc(s.upcome.company||'')}</span></div>`:''}
        </div>
      </div>

      <div class="v24-grid">
        <div class="v24-card">
          <div class="ch"><h3>🔤 英语学习与成长</h3><button class="link" data-nav="english">英语中心 →</button></div>
          ${engBlock(s)}
        </div>
        <div class="v24-card">
          <div class="ch"><h3>🕒 最近动态</h3><span class="muted" style="font-size:12px">真实记录</span></div>
          ${d.records.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,3)
            .map(x=>`<div class="v24-mini"><span class="tagx">${esc((x.date||'').slice(5))}</span><b>${esc((x.title||'工作记录').slice(0,24))}</b><span class="muted">${esc((x.project||'').slice(0,12))}</span></div>`).join('')
            ||'<div class="v24-empty">还没有动态，从上方指令条开始第一条</div>'}
          <div class="v24-mini" style="border:none"><span class="tagx ok">闭环</span><b>记录 → 成果卡 → 简历</b><span class="muted">素材 ${d.records.filter(x=>x.done||x.learn||x.issue).length} · 附件 ${(d.attachments||[]).length}</span></div>
        </div>
      </div>

      <div class="v24-grid">
        <div class="v24-card">
          <div class="ch"><h3>📅 工作日历</h3><button class="link" data-nav="v22-workcal">完整日历 →</button></div>
          ${calBlock(s)}
        </div>
      </div>
    </div>`;
  }

  N.registerPage('v22-home',{group:'今天',title:'工作台首页',render});
})();
