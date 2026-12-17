/* ============================================================
 * 工作日历（v22-calendar.js）
 * 月视图 + 按日期查看工作记录 + 时间范围筛选
 * 纯本地读取，不依赖 AI、不发请求
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const esc=s=>S().esc(s),db=()=>S().db(),$=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const R=(id,g,t,fn)=>N().registerPage(id,{group:g,title:t,render:fn});
  const on=(a,fn)=>S().on(a,fn);
  const REFRESH=()=>N().renderMain();
  const pad=n=>String(n).padStart(2,'0');
  const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const TODAY=ymd(new Date());
  const WD=['一','二','三','四','五','六','日'];
  const parse=k=>{const a=String(k||'').split('-').map(Number);return {y:a[0]||2026,m:a[1]||1,d:a[2]||1}};
  function monthShift(mk,delta){const p=parse(mk+'-01');const d=new Date(p.y,p.m-1+delta,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`}
  function recTitle(r){return r.title||r.content||r.id}
  function dayList(recs){return recs.map(r=>`<div class="rowitem" style="align-items:flex-start">
      <div style="flex:1;min-width:0"><b>${esc(recTitle(r))}</b>
      <div class="muted">${esc(String(r.date||'').slice(0,10))}${r.project?' · '+esc(r.project):''}${(r.tags||[]).length?' · '+esc((r.tags||[]).join('/')):''}</div></div>
      <div class="toolbar" style="margin:0"><button class="small" data-action="view-record" data-id="${r.id}">查看</button><button class="small" data-action="edit-record" data-id="${r.id}">编辑</button></div>
    </div>`).join('')}

  R('v22-workcal','工作素材管理','工作日历',()=>{
    const d=db(),all=(d.records||[]).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const mk=window.__calMonth||TODAY.slice(0,7);
    const p=parse(mk+'-01');
    const sel=window.__calSel||'';
    const by={};
    all.forEach(r=>{const k=String(r.date||'').slice(0,10);if(k)(by[k]=by[k]||[]).push(r)});
    const daysIn=new Date(p.y,p.m,0).getDate();
    const startIdx=(new Date(p.y,p.m-1,1).getDay()+6)%7;
    const cells=[];
    for(let i=0;i<startIdx;i++)cells.push('');
    for(let i=1;i<=daysIn;i++)cells.push(`${p.y}-${pad(p.m)}-${pad(i)}`);
    while(cells.length%7)cells.push('');
    const monthRecs=all.filter(r=>String(r.date||'').startsWith(mk));
    const activeDays=Object.keys(by).filter(k=>k.startsWith(mk)).length;
    const selRecs=sel?(by[sel]||[]):[];
    const range=window.__calRange||{from:'',to:''};
    const ranged=(range.from||range.to)?all.filter(r=>{const k=String(r.date||'').slice(0,10);return (!range.from||k>=range.from)&&(!range.to||k<=range.to)}):[];
    const groups={};
    ranged.forEach(r=>{const k=String(r.date||'').slice(0,10);(groups[k]=groups[k]||[]).push(r)});
    const rangeKeys=Object.keys(groups).sort((a,b)=>b.localeCompare(a));
    return `${C().head('工作日历','按月查看工作记录，或按时间范围筛选；点日期看当天明细，可直接编辑')}
    <div class="calwrap">
    <div class="card">
      <div class="toolbar" style="justify-content:space-between;flex-wrap:wrap">
        <div class="toolbar" style="margin:0">
          <button data-action="v22-cal-prev">‹ 上月</button>
          <b style="font-size:18px;min-width:120px;text-align:center">${p.y} 年 ${p.m} 月</b>
          <button data-action="v22-cal-next">下月 ›</button>
          <button data-action="v22-cal-today">回到今天</button>
        </div>
        <div class="muted">本月 ${monthRecs.length} 条记录 · ${activeDays} 天有记录</div>
      </div>
      <div class="calgrid">
        ${WD.map(w=>`<div class="calwd">${w}</div>`).join('')}
        ${cells.map(k=>{
          if(!k)return '<div class="calcell empty"></div>';
          const n=(by[k]||[]).length,isToday=k===TODAY,isSel=k===sel;
          return `<div class="calcell${isToday?' today':''}${isSel?' sel':''}" data-action="v22-cal-day" data-id="${k}">
            <div class="cald">${+k.slice(8)}${isToday?'<span class="caltodaytag">今天</span>':''}</div>
            ${n?`<div class="caldot">${n} 条</div>`:''}
          </div>`;
        }).join('')}
      </div>
      <div class="muted" style="margin-top:8px">有记录的日期显示条数；点任意日期查看当天记录。</div>
    </div>
    <div>
    <div class="card">
      <h3 class="sectiontitle">${sel?esc(sel)+' 的工作记录':'选择日期查看当天记录'}</h3>
      ${sel?(selRecs.length?dayList(selRecs):`<div class="empty"><b>这天没有工作记录</b><span>点「＋ 补一条」记下当天的事。</span><button class="small" data-action="new-record">＋ 补一条</button></div>`):'<div class="muted">点上方日历中的日期，这里显示当天的全部记录。</div>'}
    </div>
    <div class="card">
      <h3 class="sectiontitle">按时间范围筛选</h3>
      <div class="toolbar" style="flex-wrap:wrap">
        <label class="muted">从 <input type="date" id="cal-from" value="${esc(range.from)}"></label>
        <label class="muted">到 <input type="date" id="cal-to" value="${esc(range.to)}"></label>
        <button class="primary" data-action="v22-cal-range">筛选</button>
        <button data-action="v22-cal-clear">清除</button>
        <span class="muted">${(range.from||range.to)?`命中 ${ranged.length} 条 · ${rangeKeys.length} 天`:'不限时间'}</span>
      </div>
      ${(range.from||range.to)?(rangeKeys.length?rangeKeys.map(k=>`<div class="rowitem" style="align-items:flex-start"><div style="flex:1"><b>${esc(k)}</b><div class="muted">${esc((groups[k]||[]).map(recTitle).slice(0,3).join('、'))}${groups[k].length>3?' 等':''}</div></div><button class="small" data-action="v22-cal-day" data-id="${k}">看当天 ${groups[k].length} 条</button></div>`).join(''):'<div class="empty"><b>该时间范围内没有记录</b><span>放宽日期范围，或先把记录补上。</span></div>'):''}
    </div>
    </div>
    </div>`;
  });

  on('v22-cal-prev',()=>{window.__calMonth=monthShift(window.__calMonth||TODAY.slice(0,7),-1);REFRESH()});
  on('v22-cal-next',()=>{window.__calMonth=monthShift(window.__calMonth||TODAY.slice(0,7),1);REFRESH()});
  on('v22-cal-today',()=>{window.__calMonth=TODAY.slice(0,7);window.__calSel=TODAY;REFRESH()});
  on('v22-cal-day',id=>{window.__calSel=String(id||'').slice(0,10);REFRESH()});
  on('v22-cal-range',()=>{window.__calRange={from:($('#cal-from')||{}).value||'',to:($('#cal-to')||{}).value||''};REFRESH()});
  on('v22-cal-clear',()=>{window.__calRange={from:'',to:''};REFRESH()});
})();
