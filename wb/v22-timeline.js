/* ============================================================
 * PMC · A3 统一事项时间线（L1 只读合并视图）
 * 把工作记录 records 与每日素材 materials 按日期合并展示；
 * 不改动两套存储、不改任何日报/周报/导出消费方；编辑仍回原模块。
 * 依赖：app.js → v22-nav.js → v22-store.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE, N=()=>window.PMCV22, S=()=>window.PMCSTORE;
  const esc=s=>S().esc(s);
  const db=()=>S().db();
  const KEY='pmc_v22_timeline';
  const DEFAULTS={q:'',project:'',from:'',to:'',source:'all'};
  let state={...DEFAULTS};
  try{state={...state,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
  const setS=(k,v)=>{state[k]=v;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};

  const norm=s=>String(s||'').trim().toLowerCase();
  const tagBadges=tags=>(tags||[]).filter(Boolean).map(t=>`<span class="badge info">${esc(t)}</span>`).join('');
  const pubBadge=pub=>pub?`<span class="badge public">公开</span>`:`<span class="badge private">私密</span>`;
  const KPI=(l,n,cls,i='')=>`<div class="card kpi ${cls}"><div class="label">${i} ${l}</div><div class="num">${n}</div></div>`;

  function projectOptions(){
    const d=db(),set=new Set();
    (d.projects||[]).forEach(p=>p.name&&set.add(p.name));
    (d.records||[]).forEach(r=>r.project&&set.add(r.project));
    (d.materials||[]).forEach(m=>m.project&&set.add(m.project));
    return [...set].sort((a,b)=>norm(a).localeCompare(norm(b)));
  }
  const matchProject=own=>!state.project||norm(own)===norm(state.project);
  const inRange=date=>(!state.from||date>=state.from)&&(!state.to||date<=state.to);
  function hitQ(...parts){
    if(!state.q.trim())return true;
    return parts.map(x=>String(x||'')).join(' ').toLowerCase().includes(state.q.trim().toLowerCase());
  }

  function collect(){
    const d=db(),items=[];
    (d.records||[]).forEach(r=>{
      if(state.source==='mat')return;
      if(!matchProject(r.project)||!inRange(r.date))return;
      if(!hitQ(r.title,r.project,r.done,r.learn,r.issue,(r.tags||[]).join(' ')))return;
      items.push({kind:'rec',date:r.date||'',id:r.id,title:r.title||r.id,project:r.project,
        tags:r.tags||[],done:r.done,learn:r.learn,issue:r.issue,public:!!r.public});
    });
    (d.materials||[]).forEach(m=>{
      if(state.source==='rec')return;
      if(!matchProject(m.project)||!inRange(m.date))return;
      if(!hitQ(m.project,m.learn,m.work,m.insight,(m.tags||[]).join(' ')))return;
      items.push({kind:'mat',date:m.date||'',id:m.id,project:m.project,
        tags:m.tags||[],learn:m.learn,work:m.work,insight:m.insight,
        atts:(m.attachments||[]).length,public:!!m.public});
    });
    items.sort((a,b)=>b.date.localeCompare(a.date)||(a.kind===b.kind?0:(a.kind==='rec'?-1:1)));
    return items;
  }
  function groupByDate(items){
    const map=new Map();
    items.forEach(it=>{if(!map.has(it.date))map.set(it.date,[]);map.get(it.date).push(it)});
    return [...map.entries()].sort((a,b)=>b[0].localeCompare(a[0]));
  }

  function recRow(it){
    return `<div class="tl-item tl-rec">
      <div class="tl-top"><b>${esc(it.title)}</b>${pubBadge(it.public)}
        <span class="tl-ops"><button class="small" data-action="view-record" data-id="${esc(it.id)}">查看</button></span></div>
      <div class="tl-meta">${esc(it.project||'未关联项目')} · ${tagBadges(it.tags)}</div>
      ${it.done?`<div class="tl-line">✅ ${esc(it.done)}</div>`:''}
      ${it.learn?`<div class="tl-line tl-learn">📖 学习：${esc(it.learn)}</div>`:''}
      ${it.issue?`<div class="tl-line tl-issue">⚠️ 卡点：${esc(it.issue)}</div>`:''}
    </div>`;
  }
  function matRow(it){
    const segs=[];
    if(it.learn)segs.push(['📖 学习',it.learn,'learn']);
    if(it.work)segs.push(['🛠️ 工作',it.work,'work']);
    if(it.insight)segs.push(['💡 心得',it.insight,'insight']);
    return `<div class="tl-item tl-mat">
      <div class="tl-top"><b>每日素材</b>${pubBadge(it.public)}
        <span class="tl-ops"><button class="small" data-nav="v22-materials">去素材库</button></span></div>
      <div class="tl-meta">${esc(it.project||'未关联项目')} · ${tagBadges(it.tags)} · 📎 ${it.atts} 附件</div>
      ${segs.map(([l,t,c])=>`<div class="tl-line tl-${c}">${l}：${esc(t)}</div>`).join('')||'<div class="tl-line muted">（无文字内容）</div>'}
    </div>`;
  }

  function render(){
    const items=collect(),groups=groupByDate(items),d=db();
    const today=S().TODAY(),todayN=items.filter(x=>x.date===today).length;
    const projs=projectOptions();
    return `${C().head('统一事项时间线','工作记录与每日素材按日期合并查看；本视图只读，编辑请到对应原模块')}
    <div class="cards">
      ${KPI('记录条数',(d.records||[]).length,'c-blue','📝')}
      ${KPI('素材天数',(d.materials||[]).length,'c-purple','🗂️')}
      ${KPI('覆盖天数',groups.length,'c-teal','📅')}
      ${KPI('今日事项',todayN,'c-green','✅')}
    </div>
    <div class="card"><div class="toolbar" style="flex-wrap:wrap">
      <input id="tl-q" placeholder="关键词：标题 / 项目 / 内容 / 标签" value="${esc(state.q)}" style="max-width:260px">
      <select id="tl-project"><option value="">全部项目</option>${projs.map(p=>`<option value="${esc(p)}" ${state.project===p?'selected':''}>${esc(p)}</option>`).join('')}</select>
      <label class="muted">起 <input type="date" id="tl-from" value="${esc(state.from)}"></label>
      <label class="muted">止 <input type="date" id="tl-to" value="${esc(state.to)}"></label>
      <select id="tl-source"><option value="all" ${state.source==='all'?'selected':''}>全部来源</option><option value="rec" ${state.source==='rec'?'selected':''}>仅工作记录</option><option value="mat" ${state.source==='mat'?'selected':''}>仅每日素材</option></select>
      <button class="small" id="tl-reset">重置筛选</button>
    </div></div>
    <div class="tl-list">
      ${groups.map(([date,arr])=>`
        <div class="tl-day"><b>${esc(date)}</b><span class="muted">${esc(S().dow(date))}</span><span class="muted tl-count">${arr.length} 条</span></div>
        ${arr.map(it=>it.kind==='rec'?recRow(it):matRow(it)).join('')}
      `).join('')||'<div class="empty">当前筛选下没有事项。可调整关键词、项目或日期范围。</div>'}
    </div>`;
  }

  /* ---------- 筛选控件委托（重渲染后委托持续生效） ---------- */
  let qTimer=null;
  document.addEventListener('input',e=>{
    const t=e.target;
    if(t.id==='tl-q'){clearTimeout(qTimer);qTimer=setTimeout(()=>{setS('q',t.value);N().renderMain()},180)}
    else if(t.id==='tl-project'){setS('project',t.value);N().renderMain()}
    else if(t.id==='tl-from'){setS('from',t.value);N().renderMain()}
    else if(t.id==='tl-to'){setS('to',t.value);N().renderMain()}
    else if(t.id==='tl-source'){setS('source',t.value);N().renderMain()}
  });
  document.addEventListener('change',e=>{
    const t=e.target;
    if(['tl-project','tl-from','tl-to','tl-source'].includes(t.id)){setS(t.id==='tl-project'?'project':t.id==='tl-from'?'from':t.id==='tl-to'?'to':'source',t.value);N().renderMain()}
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('#tl-reset'))return;
    state={...DEFAULTS};try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}
    N().renderMain();
  });

  N().registerPage('v22-timeline',{group:'工作素材管理',title:'统一事项时间线',render});
})();
