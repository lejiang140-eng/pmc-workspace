/* ============================================================
 * PMC 个人智能工作台 V2.2 · 阶段2 (v22-p2.js)
 * 个人素材数据库 / 每日素材录入 / 自助思考·学习工作心得联动清单 /
 * 日报生成 / 周报生成 / 回收站 / 学习记录 / 工作心得
 * 原则：读取真实素材，不编造；示例仅模板，绝不自动写入真实日报。
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-pages.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const esc=s=>S().esc(s);
  const db=()=>S().db(),save=()=>S().save(),toast=m=>S().toast(m);
  const R=(id,group,title,render)=>N().registerPage(id,{group,title,render});
  const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const uid=p=>S().uid(p);
  const head=(t,s)=>C().head(t,s);
  const badge=(t,cls='')=>`<span class="badge ${cls}">${esc(t)}</span>`;
  const empty=t=>`<div class="empty">${esc(t)}</div>`;
  const KPI=(l,n,cls,i='')=>`<div class="card kpi ${cls}"><div class="label">${i} ${l}</div><div class="num">${n}</div></div>`;
  const D=()=>S();
  const TODAY=()=>D().TODAY();
  const clone=x=>S().clone(x);
  const KEY='pmc_v22_p2';
  let state={materialDate:'',dailyDate:'',weeklyWs:'',matQ:'',ltQ:''};
  try{state={...state,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
  const setS=(k,v)=>{state[k]=v;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
  if(!state.materialDate)state.materialDate=TODAY();
  if(!state.dailyDate)state.dailyDate=TODAY();
  if(!state.weeklyWs)state.weeklyWs=D().weekStart();

  /* ---------- 通用小工具 ---------- */
  function copyText(t){
    const done=()=>toast('已复制到剪贴板');
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done).catch(()=>fallback());
    else fallback();
    function fallback(){const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity=0;document.body.append(a);a.select();try{document.execCommand('copy');done()}catch{toast('复制失败，请手动选择文本')}a.remove()}
  }
  const nl2p=t=>esc(t||'').split(/\n/).map(x=>`<p>${x||'&nbsp;'}</p>`).join('');
  function modalBox(title,html){return C().modal({title,html})}
  const val=(id,def='')=>{const e=$(id);return e?e.value:def};

  /* ============================================================
   * 一、个人素材数据库
   * ============================================================ */
  R('v22-materials','工作素材管理','个人素材数据库',()=>{
    const d=db(),ms=[...d.materials].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const month=TODAY().slice(0,7);
    const q=state.matQ.trim();
    const list=ms.filter(m=>!q||[m.date,m.project,m.learn,m.work,m.insight,(m.tags||[]).join(' ')].join(' ').toLowerCase().includes(q.toLowerCase()));
    return `${head('个人素材数据库','每日学习 / 工作 / 心得三段式素材；默认私密，可单独设置公开')}
    <div class="cards">${KPI('素材总天数',ms.length,'c-blue','🗂️')+KPI('本月素材',ms.filter(x=>String(x.date).startsWith(month)).length,'c-teal','📅')+KPI('公开素材',ms.filter(x=>x.public).length,'c-green','🌐')+KPI('关联附件',ms.reduce((a,x)=>a+(x.attachments||[]).length,0),'c-purple','📎')}</div>
    <div class="card"><div class="toolbar">
      <button class="primary" data-nav="v22-material-new">＋ 每日素材录入</button>
      <input id="mat-q" placeholder="搜索日期 / 项目 / 内容 / 标签" value="${esc(state.matQ)}" style="max-width:280px">
      <button data-action="v22-p2-mt-export">导出 CSV</button>
      <button data-nav="v22-daily">日报生成</button><button data-nav="v22-weekly">周报生成</button>
      <button data-nav="v22-recycle">回收站 (${d.recycleBin.length})</button>
    </div></div>
    <div class="card"><div class="tablewrap"><table><thead><tr><th>日期</th><th>学习素材</th><th>工作素材</th><th>心得素材</th><th>项目 / 标签</th><th>附件</th><th>可见性</th><th>操作</th></tr></thead><tbody>
    ${list.map(m=>`<tr data-matrow="${esc(m.id)}"><td><b>${esc(m.date)}</b><div class="muted">${esc(D().dow(m.date))}</div></td>
      <td class="clip">${esc((m.learn||'').slice(0,60))||'<span class="muted">—</span>'}</td>
      <td class="clip">${esc((m.work||'').slice(0,60))||'<span class="muted">—</span>'}</td>
      <td class="clip">${esc((m.insight||'').slice(0,60))||'<span class="muted">—</span>'}</td>
      <td>${esc(m.project||'未关联')}<div class="muted">${(m.tags||[]).map(t=>esc(t)).join(' · ')||'无标签'}</div></td>
      <td>${(m.attachments||[]).length}</td><td>${m.public?badge('公开','ok'):badge('私密')}</td>
      <td class="nowrap"><button class="small" data-action="v22-p2-mt-edit" data-id="${esc(m.id)}">编辑</button>
        <button class="small" data-action="v22-p2-mt-pub" data-id="${esc(m.id)}">${m.public?'转私密':'设公开'}</button>
        <button class="small danger" data-action="v22-p2-mt-del" data-id="${esc(m.id)}">删除</button></td></tr>`).join('')||`<tr><td colspan="8">${empty(q?'没有匹配的素材':'还没有素材，点「＋ 每日素材录入」开始')}</td></tr>`}
    </tbody></table></div></div>
    <div class="card"><h3 class="sectiontitle">📌 素材使用规则</h3><ul class="tips">
      <li>素材是日报 / 周报的唯一事实来源：生成只读取真实录入内容，不编造工作事项。</li>
      <li>生成结果保存在日报 / 周报集合中，<b>不会覆盖</b>原始素材；可反复编辑。</li>
      <li>默认私密；公开后才会出现在简历视图与 HR 只读视图。</li>
      <li>删除采用软删除，可在「素材回收站」恢复。</li></ul></div>`;
  });

  /* ============================================================
   * 二、每日素材录入 + 自助思考 · 学习/工作/心得联动清单
   * ============================================================ */
  function tagPicker(sel=[]){
    const tags=(db().tags||[]).filter(x=>x.active!==false);
    if(!tags.length)return '<span class="muted">暂无标签，可在「素材分类与标签」维护</span>';
    return tags.map(t=>`<label class="tagchk"><input type="checkbox" class="mt-tag" value="${esc(t.name)}" ${sel.includes(t.name)?'checked':''}>${esc(t.name)}</label>`).join('');
  }
  function projectOptions(sel=''){
    return `<option value="">未关联项目</option>`+(db().projects||[]).map(p=>`<option value="${esc(p.name)}" ${sel===p.name?'selected':''}>${esc(p.name)}${p.stage?' · '+esc(p.stage):''}</option>`).join('');
  }
  function chainList(q=''){
    const tpls=(db().linkTemplates||[]).filter(t=>!q||[t.topic,t.learn,t.work,t.insight].join(' ').toLowerCase().includes(q.toLowerCase()));
    if(!tpls.length)return empty('没有匹配的联动模板');
    return tpls.map(t=>`<div class="chain" data-chain="${esc(t.id)}">
      <div class="chain-head">
        <label class="chain-title"><input type="checkbox" class="lt-row" data-tpl="${esc(t.id)}"><b>${esc(t.topic)}</b>${t.builtin?badge('内置','info'):badge('自定义','ok')}</label>
        <span class="chain-ops">
          <button class="small" data-action="v22-p2-tpl-edit" data-id="${esc(t.id)}">编辑</button>
          <button class="small" data-action="v22-p2-tpl-copy" data-id="${esc(t.id)}">复制</button>
          <button class="small danger" data-action="v22-p2-tpl-del" data-id="${esc(t.id)}">删除</button>
        </span>
      </div>
      ${[['learn','学习','learn'],['work','工作','work'],['insight','心得','insight']].map(([k,label,cls])=>
        `<label class="chain-seg"><input type="checkbox" class="lt-seg" data-tpl="${esc(t.id)}" data-seg="${k}"><span class="seg-tag ${cls}">${label}</span><span class="seg-text">${esc(t[k]||'')}</span></label>`).join('')}
    </div>`).join('');
  }
  R('v22-material-new','工作素材管理','每日素材录入',()=>{
    const m=(db().materials||[]).find(x=>x.date===state.materialDate);
    const learn=m?.learn||'',work=m?.work||'',insight=m?.insight||'';
    return `${head('每日素材录入','学习 / 工作 / 心得三段式录入；联动清单仅作思考模板，需人工确认后才填入')}
    <div class="card formcard">
      <div class="fieldrow">
        <div class="field"><label>素材日期</label><input type="date" id="mt-date" value="${esc(state.materialDate)}"></div>
        <div class="field"><label>项目关联</label><select id="mt-project">${projectOptions(m?.project||'')}</select></div>
        <div class="field"><label>可见性（默认私密）</label><select id="mt-public"><option value="0" ${m?.public?'':'selected'}>🔒 私密</option><option value="1" ${m?.public?'selected':''}>🌐 公开</option></select></div>
      </div>
      <div class="field"><label>标签</label><div class="tagpick">${tagPicker(m?.tags||[])}</div></div>
      <div class="field"><label>📚 今日学习素材</label><textarea id="mt-learn" rows="3" placeholder="今天学到的知识、方法、工具、流程…">${esc(learn)}</textarea></div>
      <div class="field"><label>🧱 今日工作素材</label><textarea id="mt-work" rows="4" placeholder="今天完成的工作、跟进的项目、会议结论、数据结果…">${esc(work)}</textarea></div>
      <div class="field"><label>💡 今日心得素材</label><textarea id="mt-insight" rows="3" placeholder="复盘、方法论、可改进点、可写进简历的提炼…">${esc(insight)}</textarea></div>
      <div class="field"><label>附件（可多选，真实写入本地附件库）</label><input type="file" id="mt-files" multiple><div class="muted">已有附件：${(m?.attachments||[]).length} 个${(m?.attachments||[]).length?' · '+m.attachments.map(a=>esc(a.name)).join('、'):''}</div></div>
      <div class="toolbar"><button class="primary" data-action="v22-p2-save-material">💾 保存素材</button>
        <span class="muted">${m?'该日期已有素材，保存将更新并保留历史版本':'该日期尚无素材'}${m?.updatedAt?' · 最后更新 '+esc(m.updatedAt.slice(0,16).replace('T',' ')):''}</span>
        <button data-nav="v22-materials">返回素材库</button></div>
    </div>

    <div class="card chaincard"><h3 class="sectiontitle">🧠 自助思考 · 学习 / 工作 / 心得联动清单</h3>
      <p class="muted">每条联动链包含「学习 → 工作 → 心得」三段。可整条勾选、单段勾选；填入时按类别分别进入上方三个输入框。<b>示例内容仅为模板，不会自动进入真实日报。</b></p>
      <div class="toolbar chaintoolbar">
        <input id="lt-search" placeholder="搜索主题或内容" value="${esc(state.ltQ)}" style="max-width:240px">
        <button data-action="v22-p2-lt-all">全选</button><button data-action="v22-p2-lt-clear">清空勾选</button>
        <button class="primary" data-action="v22-p2-fill">➡️ 填入素材框</button>
        <span class="badge info" id="lt-count">已选 0 段</span>
      </div>
      <div id="lt-list">${chainList()}</div>
      <div class="toolbar"><button data-action="v22-p2-tpl-new">＋ 新增模板</button>
        <button data-action="v22-p2-tpl-export">导出模板</button><button data-action="v22-p2-tpl-import">导入模板</button>
        <button data-action="v22-p2-tpl-reset">恢复内置模板</button>
        <span class="muted">共 ${(db().linkTemplates||[]).length} 条模板</span></div>
    </div>`;
  });

  /* ============================================================
   * 三、日报生成（三段式，读取真实素材）
   * ============================================================ */
  function srcRef(date){
    const d=db();
    const m=(d.materials||[]).find(x=>x.date===date);
    const recs=(d.records||[]).filter(x=>x.date===date);
    const ms=(d.milestones||[]).filter(x=>x.status!=='已闭环'&&x.due&&x.due<=date);
    return {records:recs.map(r=>r.id),material:m?m.id:'',milestones:ms.map(x=>x.id)};
  }
  function srcRefWeek(ws,we){
    const d=db();
    return {records:(d.records||[]).filter(x=>x.date>=ws&&x.date<=we).map(r=>r.id),
      materials:(d.materials||[]).filter(x=>x.date>=ws&&x.date<=we).map(m=>m.id)};
  }
  function srcTitles(ids,type){
    const d=db(),arr=type==='records'?d.records:(type==='materials'?d.materials:d.milestones||[]);
    return (ids||[]).map(id=>{const x=(arr||[]).find(y=>y.id===id);return x?(x.title||x.date||x.id):'（已删除）'});
  }
  function srcLine(ref){
    if(!ref)return '';
    const r=srcTitles(ref.records,'records'),m=srcTitles(ref.material?[ref.material]:[],'materials'),mi=srcTitles(ref.milestones,'milestones');
    const parts=[];
    if(r.length)parts.push('工作记录 '+r.length+' 条：'+r.slice(0,3).map(x=>esc(x)).join('、')+(r.length>3?' 等':''));
    if(m.length)parts.push('当日素材 1 条');
    if(mi.length)parts.push('未闭环节点 '+mi.length+' 个');
    return parts.length?parts.join('；'):'（原始素材已被删除或改动）';
  }
  function dailySource(date){
    const d=db();
    const m=(d.materials||[]).find(x=>x.date===date);
    const recs=(d.records||[]).filter(x=>x.date===date);
    const openMs=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const plans=(d.plans||[]).filter(x=>x.status!=='完成');
    return {m,recs,openMs,plans};
  }
  function genDaily(date){
    const {m,recs,openMs,plans}=dailySource(date);
    if(!m&&!recs.length)return {p1:'',p2:'',p3:'',warn:`${date} 没有录入任何素材或工作记录，日报内容保持空白。请先到「每日素材录入」或「工作记录」补录。`};
    const sents=t=>String(t||'').split(/[\n。；;]+/).map(s=>s.replace(/^\s*[\-·•]\s*/,'').trim()).filter(s=>s.length>=4);
    const p1=[
      ...recs.map(r=>`· ${r.title||'工作记录'}：${r.done||r.content||'（未填写完成情况）'}`),
      m&&m.work?`· ${m.work}`:''
    ].filter(Boolean).join('\n');
    const issueHits=[];
    recs.forEach(r=>{
      if(r.issue)issueHits.push(`· ${r.title||'记录'}：${r.issue}${r.reason?'｜原因：'+r.reason:''}${r.measure?'｜措施：'+r.measure:''}${r.status?'｜状态：'+r.status:''}`);
      sents(r.done).filter(s=>/(问题|修复|异常|失败|卡点|兼容|回退|报错|崩溃|风险|延迟|缺料|阻塞|返工)/.test(s)).slice(0,2).forEach(s=>issueHits.push(`· ${r.title||'记录'}：${s}`));
    });
    const p2=[
      ...issueHits.slice(0,6),
      ...openMs.filter(x=>x.due&&x.due<=date).map(x=>`· 节点「${x.title||x.model||x.id}」${x.due<date?'已逾期':'今日到期'}（${x.due}）${x.gap?'，缺口：'+x.gap:''}`)
    ].filter(Boolean).join('\n')||'· 今日未记录明确问题；待确认：影响进度的事项、待确认信息与处理进展（草稿，可修改）。';
    const nextHits=[];
    recs.forEach(r=>sents([r.learn,r.issue,r.done].filter(Boolean).join('\n')).filter(s=>/(下一步|后续|明天|明日|待完成|计划|将继续|需要|准备)/.test(s)).slice(0,2).forEach(s=>nextHits.push(`· ${r.title||'记录'}：${s}`)));
    const projNames=[...new Set(recs.map(r=>r.project).filter(Boolean))];
    const p3=[
      ...plans.filter(x=>!x.due||x.due>=date).slice(0,5).map(x=>`· 推进「${x.name}」${x.due?'（计划 '+x.due+' 前完成）':''}`),
      ...openMs.filter(x=>!x.due||x.due>date).slice(0,5).map(x=>`· 跟进节点「${x.title||x.model||x.id}」${x.due?'（'+x.due+'）':''}`),
      ...nextHits.slice(0,3),
      m&&m.insight?`· 沉淀：${m.insight}`:''
    ].filter(Boolean).join('\n')||(projNames.length?`· 推进「${projNames[0]}」：按今日结果补充待办并复查（草稿，可修改）。`:'· 明日优先：补齐今日记录中的问题与下一步计划（草稿，可修改）。');
    return {p1,p2,p3,note:`依据 ${recs.length} 条工作记录、${m?'1 条当日素材':'0 条当日素材'}、${openMs.length} 个未闭环节点生成；第二、三部分优先取用记录原文，取不到时给草稿，可人工修改。`};
  }
  function dailyReportText(){
    return `【一、今日工作完成情况】\n${val('#dr-p1')}\n\n【二、今日问题及处理情况】\n${val('#dr-p2')}\n\n【三、下一步工作计划】\n${val('#dr-p3')}`;
  }
  R('v22-daily','工作素材管理','日报生成',()=>{
    const d=db(),date=state.dailyDate;
    const saved=(d.dailyReports||[]).find(x=>x.date===date);
    const g=saved||genDaily(date);
    const autoDraft=saved?genDaily(date):null;
    const pv=k=>(g[k]&&String(g[k]).trim())?g[k]:(autoDraft&&autoDraft[k])?autoDraft[k]:'';
    const autoFilled=saved?['p1','p2','p3'].filter(k=>!(g[k]||'').trim()&&autoDraft&&String(autoDraft[k]||'').trim()):[];
    const src=dailySource(date);
    return `${head('日报生成',`选择日期 → 检查当天素材 → 生成 → 编辑 → 保存 / 复制 / 导出（${D().cnDate(date)} ${D().dow(date)}）`)}
    <div class="reportgrid">
      <div class="card"><h3 class="sectiontitle">① 日期与素材检查</h3>
        <div class="field"><label>日报日期</label><input type="date" id="dr-date" value="${esc(date)}"></div>
        <div class="toolbar"><button class="primary" data-action="v22-p2-daily-check">检查当天素材</button><button data-action="v22-p2-daily-gen">🤖 生成日报</button><button data-action="v22-p2-daily-fill">补全空白段落</button></div>
        ${autoFilled.length?`<div class="notice">✍️ 已保存版本中第 ${autoFilled.map(k=>k.slice(1)).join('、')} 部分为空，已按当天记录自动补草稿（灰色提示，可直接改，保存后生效）。</div>`:''}
        <div class="srclist">
          <div><b>当日素材</b>：${src.m?'已录入（学习 '+((src.m.learn||'').length)+' 字 / 工作 '+((src.m.work||'').length)+' 字 / 心得 '+((src.m.insight||'').length)+' 字）':badge('未录入','warn')}</div>
          <div><b>工作记录</b>：${src.recs.length} 条 ${src.recs.length?'· '+src.recs.map(r=>esc(r.title||'')).join('、').slice(0,80):''}</div>
          <div><b>关联附件</b>：${(src.m?.attachments||[]).length} 个</div>
        </div>
        ${g.warn?`<div class="notice warn">⚠️ ${esc(g.warn)}</div>`:''}
        ${g.note?`<div class="notice">${esc(g.note)}</div>`:''}
        <h3 class="sectiontitle" style="margin-top:16px">③ 输出</h3>
        <div class="toolbar"><button class="primary" data-action="v22-p2-daily-save">💾 保存日报</button><button data-action="v22-p2-daily-copy">📋 复制</button></div>
        <div class="toolbar"><button data-action="v22-p2-daily-md">Markdown</button><button data-action="v22-p2-daily-word">Word (.doc)</button><button data-action="v22-p2-daily-pdf">PDF (打印)</button><button data-action="v22-p2-daily-ppt">PPT (.pptx)</button></div>
        <p class="muted">导出内容来自上方编辑框的真实文本；PDF 通过浏览器打印另存为 PDF，PPT 每部分一页可继续编辑。</p>
      </div>
      <div class="card"><h3 class="sectiontitle">② 三段式日报（可编辑）</h3>
        <div class="field"><label>一、今日工作完成情况</label><textarea id="dr-p1" rows="7">${esc(pv('p1'))}</textarea></div>
        <div class="field"><label>二、今日问题及处理情况</label><textarea id="dr-p2" rows="6">${esc(pv('p2'))}</textarea></div>
        <div class="field"><label>三、下一步工作计划</label><textarea id="dr-p3" rows="6">${esc(pv('p3'))}</textarea></div>
        <div class="muted">${saved?'已保存版本 · 更新于 '+esc((saved.updatedAt||'').slice(0,16).replace('T',' ')):'尚未保存，生成后请点击「保存日报」'}</div>
        ${saved&&saved.sources?`<div class="notice">📍 本份日报的数据来源：${srcLine(saved.sources)}　<button class="small" data-nav="records">去核对原始记录</button></div>`:''}
      </div>
    </div>
    <div class="card"><h3 class="sectiontitle">📄 已保存日报</h3>
      ${(d.dailyReports||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,20).map(x=>`<div class="rowitem"><b>${esc(x.date)}</b><span class="muted">${esc((x.p1||'').slice(0,40))}…</span><button class="small" data-action="v22-p2-daily-open" data-id="${esc(x.date)}">打开</button></div>`).join('')||empty('暂无已保存日报')}</div>`;
  });

  /* ============================================================
   * 四、周报生成
   * ============================================================ */
  function weeklySource(ws,we){
    const d=db();
    const mats=(d.materials||[]).filter(x=>x.date>=ws&&x.date<=we);
    const recs=(d.records||[]).filter(x=>x.date>=ws&&x.date<=we);
    const days=[...new Set([...mats.map(x=>x.date),...recs.map(x=>x.date)])].sort();
    return {mats,recs,days};
  }
  function genWeekly(ws,we){
    const d=db(),{mats,recs,days}=weeklySource(ws,we);
    if(!mats.length&&!recs.length)return {p1:'',p2:'',p3:'',warn:`${ws} ~ ${we} 没有素材或工作记录，周报内容保持空白。可切换周份或先补录素材。`};
    const achv=recs.filter(r=>(r.tags||[]).includes('简历重点成果')||r.achievement);
    const cards=(d.achievementCards||[]).filter(c=>c.date>=ws&&c.date<=we||c.weekStart===ws);
    const byProj=recs.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
    const p1=[
      ...achv.map(r=>`· ${r.title||'成果'}：${r.done||r.content||''}`),
      ...cards.map(c=>`· ${c.title}：${c.summary||''}`),
      ...mats.filter(m=>m.insight).map(m=>`· ${m.date} 心得沉淀：${m.insight.split('\n')[0]}`)
    ].filter(Boolean).join('\n')||'（本周记录中未标记成果，可在右侧「个人成果」补充，或点「帮我找成果」从真实记录中筛选候选）';
    const issues=recs.filter(r=>r.issue);
    const p2=issues.length?issues.map(r=>`· 问题：${r.issue}\n  原因：${r.reason||'待确认'}\n  措施：${r.measure||r.done||'待补充'}\n  状态：${r.status||'进行中'}`).join('\n'):'（本周记录中没有登记问题；如确有异常，请在右侧补充或点「帮我找问题」检索）';
    const p3=`本周共录入 ${recs.length} 条工作记录、${mats.length} 天素材，覆盖 ${days.length} 天。\n`+
      Object.entries(byProj).map(([k,v])=>`· ${k}：${v.length} 条记录`).join('\n')+
      (mats.length?`\n· 学习/心得素材：${mats.filter(m=>m.learn).length} 天学习、${mats.filter(m=>m.insight).length} 天心得。`:'')+
      '\n（以上数字均由系统按真实记录统计，可改写为更口语化的分享小结）';
    return {p1,p2,p3,note:`依据 ${recs.length} 条工作记录、${mats.length} 天素材、${days.length} 个有记录日期统计生成，可人工修改；原始素材不受影响。`};
  }
  function weeklyText(){
    return `【第一部分：个人成果】\n${val('#wr-p1')}\n\n【第二部分：遇到的问题及改善（问题→原因→措施→状态）】\n${val('#wr-p2')}\n\n【第三部分：可分享的小结】\n${val('#wr-p3')}`;
  }
  R('v22-weekly','工作素材管理','周报生成',()=>{
    const d=db(),ws=state.weeklyWs,we=D().weekEnd(ws),{mats,recs,days}=weeklySource(ws,we);
    const saved=(d.weeklyReports||[]).find(x=>x.ws===ws);
    const g=saved||genWeekly(ws,we);
    const dateList=Array.from({length:7},(_,i)=>D().addDays(ws,i));
    return `${head('周报生成',`${D().weekLabel(ws)} · 已录入素材 ${days.length}/7 天`)}
    <div class="card"><div class="weeknav">
      <button data-action="v22-p2-week-prev">← 上一周</button>
      <div class="weekcenter"><b>${esc(ws)}</b> ~ <b>${esc(we)}</b><div class="muted">${D().weekLabel(ws)}</div></div>
      <button data-action="v22-p2-week-next">下一周 →</button>
      <button data-action="v22-p2-week-this">回到本周</button>
      <span class="badge info">已录入 ${days.length}/7 天</span>
    </div>
    <div class="datelist">${dateList.map(dt=>{
      const has=days.includes(dt),isToday=dt===TODAY();
      return `<button class="daycell ${has?'has':''} ${isToday?'today':''}" data-action="v22-p2-week-day" data-id="${dt}"><b>${dt.slice(5).replace('-','/')}</b><span>${D().dow(dt)}</span><em>${has?'● 有素材':'○ 无'}</em></button>`}).join('')}</div>
    <p class="muted">点击日期可跳转到该日素材录入（用于补录）。周报只读取本周真实素材与记录，不编造工作内容。</p></div>

    <div class="reportgrid">
      <div class="card"><h3 class="sectiontitle">补充输入（人工填写，AI 仅辅助检索）</h3>
        <div class="field"><label>个人成果</label><textarea id="wr-extra-achv" rows="4" placeholder="本周额外成果，例如：完成 XX 齐套方案并获采纳…">${esc(saved?.achievements||'')}</textarea></div>
        <div class="toolbar"><button data-action="v22-p2-week-find-achv">🔍 帮我找成果</button></div>
        <div class="field"><label>遇到的问题与改善</label><textarea id="wr-extra-issue" rows="4" placeholder="按 问题 → 原因 → 措施 → 状态 补充…">${esc(saved?.issues||'')}</textarea></div>
        <div class="toolbar"><button data-action="v22-p2-week-find-issue">🔍 帮我找问题</button></div>
        <div class="notice">「帮我找成果 / 帮我找问题」从本周真实记录与素材中检索候选并列出，由你勾选补充；未配置大模型时同样可用，不会生成虚构内容。</div>
        <h3 class="sectiontitle" style="margin-top:16px">操作</h3>
        <div class="toolbar"><button class="primary" data-action="v22-p2-week-gen">🤖 生成周报</button><button class="primary" data-action="v22-p2-week-save">💾 保存周报</button><button data-action="v22-p2-week-copy">📋 复制</button></div>
        <div class="toolbar"><button data-action="v22-p2-week-md">Markdown</button><button data-action="v22-p2-week-word">Word</button><button data-action="v22-p2-week-pdf">PDF</button><button data-action="v22-p2-week-ppt">PPT</button></div>
        ${g.warn?`<div class="notice warn">⚠️ ${esc(g.warn)}</div>`:''}${g.note?`<div class="notice">${esc(g.note)}</div>`:''}
      </div>
      <div class="card"><h3 class="sectiontitle">周报输出（三部分 · 可编辑）</h3>
        <div class="field"><label>第一部分：个人成果</label><textarea id="wr-p1" rows="7">${esc(g.p1||'')}</textarea></div>
        <div class="field"><label>第二部分：遇到的问题及改善（问题→原因→措施→状态）</label><textarea id="wr-p2" rows="7">${esc(g.p2||'')}</textarea></div>
        <div class="field"><label>第三部分：可分享的小结</label><textarea id="wr-p3" rows="5">${esc(g.p3||'')}</textarea></div>
        <div class="muted">${saved?'已保存版本 · 更新于 '+esc((saved.updatedAt||'').slice(0,16).replace('T',' ')):'尚未保存'}</div>
        ${saved&&saved.sources?`<div class="notice">📍 本份周报的数据来源：${srcLine(saved.sources)}　<button class="small" data-nav="records">去核对原始记录</button></div>`:''}
      </div>
    </div>
    <div class="card"><h3 class="sectiontitle">📚 本周真实素材明细（只读，生成依据）</h3>
      <div class="tablewrap"><table><thead><tr><th>日期</th><th>类型</th><th>内容摘要</th></tr></thead><tbody>
      ${[...mats.map(m=>({date:m.date,type:'素材',text:`学习 ${(m.learn||'').slice(0,30)}｜工作 ${(m.work||'').slice(0,40)}｜心得 ${(m.insight||'').slice(0,30)}`})),
        ...recs.map(r=>({date:r.date,type:'工作记录',text:`${r.title||''}｜${(r.done||'').slice(0,50)}${r.issue?'｜问题：'+r.issue.slice(0,30):''}`}))]
        .sort((a,b)=>String(a.date).localeCompare(String(b.date)))
        .map(x=>`<tr><td>${esc(x.date)}</td><td>${badge(x.type,x.type==='素材'?'info':'')}</td><td class="clip">${esc(x.text)}</td></tr>`).join('')||`<tr><td colspan="3">${empty('本周暂无素材与记录')}</td></tr>`}
      </tbody></table></div></div>`;
  });

  /* ============================================================
   * 五、回收站 / 学习记录 / 工作心得
   * ============================================================ */
  R('v22-recycle','工作素材管理','素材回收站',()=>{
    const d=db(),bin=d.recycleBin||[];
    return `${head('素材回收站','软删除的对象在此保留，可恢复到原模块或永久删除')}
    <div class="card"><div class="toolbar"><span class="muted">共 ${bin.length} 条</span><button data-nav="v22-materials">返回素材库</button></div>
    ${bin.map(x=>`<div class="rowitem"><div><b>${esc(x.data?.title||x.data?.name||x.data?.topic||x.data?.date||x.data?.id||'对象')}</b>
      <div class="muted">${esc(x.type)} · 删除于 ${esc((x.deletedAt||'').slice(0,16).replace('T',' '))} · 来源 ${esc(x.source||'用户删除')} ${x.reason?'· '+esc(x.reason):''}</div></div>
      <span class="nowrap"><button class="small" data-action="v22-p2-rb-restore" data-id="${esc(x.id)}">恢复</button>
      <button class="small danger" data-action="v22-p2-rb-purge" data-id="${esc(x.id)}">永久删除</button></span></div>`).join('')||empty('回收站为空')}</div>
    <div class="card"><h3 class="sectiontitle">🕘 操作历史与撤销</h3>
      <p class="muted">所有经 V2.2 流程的修改都记录操作时间、对象、修改前后内容与来源。可撤销最近一次未撤销的操作。</p>
      <div class="toolbar"><button class="primary" data-action="v22-p2-undo">↩️ 撤销最近一次操作</button></div>
      ${(d.opLog||[]).slice(0,25).map(o=>`<div class="rowitem"><div><b>${esc(o.action)} · ${esc(o.entityType||'')}</b>
        <div class="muted">${esc((o.at||'').slice(0,16).replace('T',' '))} · ${esc(o.source||'')} · ${esc(o.summary||'')}</div></div>
        ${o.undone?badge('已撤销',''):`<button class="small" data-action="v22-p2-undo-one" data-id="${esc(o.id)}">撤销</button>`}</div>`).join('')||empty('暂无操作历史')}</div>`;
  });
  R('v22-study-records','工作素材管理','学习记录',()=>{
    const d=db(),ms=(d.materials||[]).filter(x=>x.learn).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    return `${head('学习记录','自动汇总每日素材中的「学习素材」段；独立学习条目单独录入')}
    <div class="card"><div class="toolbar"><button class="primary" data-action="v22-p2-study-new">＋ 新增学习记录</button><button data-nav="v22-material-new">去每日素材录入</button></div></div>
    <div class="card"><h3 class="sectiontitle">来自每日素材（${ms.length} 天）</h3>
      ${ms.slice(0,60).map(m=>`<div class="rowitem"><b>${esc(m.date)} · ${esc(m.project||'未关联项目')}</b><div class="muted">${esc((m.learn||'').slice(0,120))}</div></div>`).join('')||empty('暂未录入学习素材')}</div>
    <div class="card"><h3 class="sectiontitle">独立学习条目</h3>
      ${(d.studyRecords||[]).map(x=>`<div class="rowitem"><b>${esc(x.title||x.date)}</b><span class="muted">${esc(x.date||'')} · ${esc(x.category||'')}</span><button class="small danger" data-action="v22-p2-study-del" data-id="${esc(x.id)}">删除</button></div>`).join('')||empty('暂无独立学习条目')}</div>`;
  });
  R('v22-insights','工作素材管理','工作心得',()=>{
    const d=db(),ms=(d.materials||[]).filter(x=>x.insight).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    return `${head('工作心得','自动汇总每日素材中的「心得素材」段，可提炼为成果卡与简历素材')}
    <div class="card"><div class="toolbar"><button class="primary" data-action="v22-p2-insight-new">＋ 新增心得</button><button data-nav="v22-material-new">去每日素材录入</button></div></div>
    <div class="card"><h3 class="sectiontitle">来自每日素材（${ms.length} 天）</h3>
      ${ms.slice(0,60).map(m=>`<div class="rowitem"><b>${esc(m.date)} · ${esc(m.project||'未关联项目')}</b><div class="muted">${esc((m.insight||'').slice(0,140))}</div></div>`).join('')||empty('暂未录入心得')}</div>
    <div class="card"><h3 class="sectiontitle">独立心得条目</h3>
      ${(d.insights||[]).map(x=>`<div class="rowitem"><b>${esc(x.title||x.date)}</b><span class="muted">${esc(x.date||'')}</span><button class="small danger" data-action="v22-p2-insight-del" data-id="${esc(x.id)}">删除</button></div>`).join('')||empty('暂无独立心得')}</div>`;
  });

  /* ============================================================
   * 动作处理
   * ============================================================ */
  const on=(a,fn)=>S().on(a,fn);
  const refresh=()=>N().renderMain();

  /* --- 素材保存 --- */
  on('v22-p2-save-material',async()=>{
    const date=val('#mt-date');if(!date){toast('请选择素材日期');return}
    let files=[];const fi=$('#mt-files');
    if(fi&&fi.files.length){try{toast('正在写入附件…');files=await S().uploadFiles(fi.files,{date,project:val('#mt-project')})}catch(e){toast('附件写入失败：'+e.message);return}}
    const d=db(),now=new Date().toISOString();
    const data={date,learn:val('#mt-learn'),work:val('#mt-work'),insight:val('#mt-insight'),
      project:val('#mt-project'),tags:[...$$('.mt-tag:checked')].map(x=>x.value),
      public:val('#mt-public')==='1',attachments:files.map(f=>({id:f.id,name:f.name,size:f.size}))};
    if(![data.learn,data.work,data.insight,data.project].some(Boolean)&&!files.length){toast('内容为空，未保存（请至少填写一段或上传附件）');return}
    const prev=d.materials.find(x=>x.date===date);
    if(prev){
      const before=clone(prev);
      Object.assign(prev,data,{updatedAt:now,history:[...(prev.history||[]),{at:now,before}]});
      S().logOp({source:'素材录入',action:'修改素材',entityType:'素材',entityId:prev.id,before,after:clone(prev),summary:`更新 ${date} 素材`});
    }else{
      const rec={id:uid('MT'),...data,createdAt:now,updatedAt:now,history:[]};
      d.materials.unshift(rec);
      S().logOp({source:'素材录入',action:'新增素材',entityType:'素材',entityId:rec.id,before:null,after:clone(rec),summary:`新增 ${date} 素材`});
    }
    setS('materialDate',date);save();toast('素材已保存（原始内容未被生成结果覆盖）');refresh();
  });
  on('v22-p2-mt-edit',id=>{const m=db().materials.find(x=>x.id===id);if(!m)return;setS('materialDate',m.date);N().navigate('v22-material-new')});
  on('v22-p2-mt-pub',id=>{const m=db().materials.find(x=>x.id===id);if(!m)return;
    const before=clone(m);m.public=!m.public;S().logOp({source:'素材库',action:'修改可见性',entityType:'素材',entityId:id,before,after:clone(m),summary:(m.public?'公开 ':'转私密 ')+m.date});
    save();toast(m.public?'已设为公开':'已转为私密');refresh()});
  on('v22-p2-mt-del',id=>{const m=db().materials.find(x=>x.id===id);if(!m)return;
    if(!confirm(`确定删除 ${m.date} 的素材吗？将移入回收站，可恢复。`))return;
    const r=S().softDelete('素材',id,'素材库删除');toast(r.msg);refresh()});
  on('v22-p2-mt-export',()=>{
    S().exportCSV('个人素材库',['日期','学习素材','工作素材','心得素材','项目','标签','附件数','公开'],
      db().materials.map(m=>[m.date,m.learn||'',m.work||'',m.insight||'',m.project||'',(m.tags||[]).join('|'),(m.attachments||[]).length,m.public?'公开':'私密']));
    toast('素材库 CSV 已导出')});

  /* --- 联动清单勾选交互（全局委托，避免重渲染丢失绑定） --- */
  document.addEventListener('change',e=>{
    const t=e.target;
    if(t.classList.contains('lt-row')){const box=t.closest('.chain');box.querySelectorAll('.lt-seg').forEach(c=>c.checked=t.checked);updateLtCount()}
    else if(t.classList.contains('lt-seg'))updateLtCount();
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='lt-search'){state.ltQ=e.target.value;setS('ltQ',e.target.value);
      const q=e.target.value.trim().toLowerCase();$$('.chain').forEach(c=>c.style.display=c.textContent.toLowerCase().includes(q)?'':'none')}
    if(e.target.id==='mat-q'){state.matQ=e.target.value;setS('matQ',e.target.value);
      const q=e.target.value.trim().toLowerCase();$$('[data-matrow]').forEach(r=>r.style.display=r.textContent.toLowerCase().includes(q)?'':'none')}
  });
  function updateLtCount(){const n=$$('.lt-seg:checked').length;const el=$('#lt-count');if(el)el.textContent=`已选 ${n} 段（学习 ${$$('.lt-seg[data-seg="learn"]:checked').length} / 工作 ${$$('.lt-seg[data-seg="work"]:checked').length} / 心得 ${$$('.lt-seg[data-seg="insight"]:checked').length}）`}
  function checkedSegs(){
    const tpls=db().linkTemplates,out={learn:[],work:[],insight:[]};
    $$('.lt-seg:checked').forEach(cb=>{const t=tpls.find(x=>x.id===cb.dataset.tpl);if(t&&t[cb.dataset.seg])out[cb.dataset.seg].push(t[cb.dataset.seg])});
    return out;
  }
  on('v22-p2-lt-all',()=>{$$('.lt-seg').forEach(c=>{if(c.closest('.chain').style.display!=='none')c.checked=true});$$('.lt-row').forEach(c=>{const b=c.closest('.chain');if(b.querySelectorAll('.lt-seg:checked').length===3)c.checked=true});updateLtCount()});
  on('v22-p2-lt-clear',()=>{$$('.lt-seg,.lt-row').forEach(c=>c.checked=false);updateLtCount()});
  on('v22-p2-fill',()=>{
    const segs=checkedSegs(),total=segs.learn.length+segs.work.length+segs.insight.length;
    if(!total){toast('请先勾选要填入的段（可整条或单段勾选）');return}
    const names={learn:'今日学习素材',work:'今日工作素材',insight:'今日心得素材'};
    const hasContent=['mt-learn','mt-work','mt-insight'].some(k=>(val('#'+k)||'').trim());
    const preview=Object.entries(segs).filter(([,v])=>v.length).map(([k,v])=>`<div class="fillprev"><b>${names[k]}（${v.length} 段）</b><p>${esc(v.join('\n')).replace(/\n/g,'<br>')}</p></div>`).join('');
    const m=modalBox('填入素材框 · 确认',`<p>将按类别分别填入上方三个输入框，共 <b>${total}</b> 段。</p>${preview}
      ${hasContent?'<div class="notice warn">⚠️ 检测到输入框已有内容。为保护已录入内容，必须选择「追加」或「替换」，系统不会直接覆盖。</div>':'<div class="notice">输入框当前为空，可直接填入。</div>'}
      <div class="toolbar"><button class="primary" id="fill-append">➕ 追加到现有内容</button><button id="fill-replace">🔄 替换现有内容</button><button id="fill-cancel">取消</button></div>`);
    m.querySelector('#fill-cancel').onclick=()=>m.remove();
    m.querySelector('#fill-append').onclick=()=>applyFill(segs,'append',m);
    m.querySelector('#fill-replace').onclick=()=>{if(hasContent&&!confirm('替换将清除三个输入框当前未保存的内容，确定继续？'))return;applyFill(segs,'replace',m)};
  });
  function applyFill(segs,mode,m){
    const map={learn:'#mt-learn',work:'#mt-work',insight:'#mt-insight'},cnt={};
    for(const k in map){const el=$(map[k]);if(!el||!segs[k].length)continue;
      const txt=segs[k].join('\n');el.value=mode==='replace'?txt:(el.value.trim()?el.value.trim()+'\n'+txt:txt);cnt[k]=segs[k].length}
    m.remove();updateLtCount();
    toast(`已按类别填入：学习 ${cnt.learn||0} 段 / 工作 ${cnt.work||0} 段 / 心得 ${cnt.insight||0} 段（${mode==='replace'?'替换':'追加'}）；请确认后点「保存素材」`);
  }

  /* --- 模板管理 --- */
  function tplForm(t){
    const m=modalBox(t?'编辑联动模板':'新增联动模板',`<form id="ltform">
      <div class="field"><label>主题</label><input name="topic" required value="${esc(t?.topic||'')}" placeholder="例如：F. 跨部门沟通"></div>
      <div class="field"><label>学习段</label><textarea name="learn" rows="3">${esc(t?.learn||'')}</textarea></div>
      <div class="field"><label>工作段</label><textarea name="work" rows="3">${esc(t?.work||'')}</textarea></div>
      <div class="field"><label>心得段</label><textarea name="insight" rows="3">${esc(t?.insight||'')}</textarea></div>
      <div class="toolbar"><button class="primary">保存模板</button><button type="button" id="ltcancel">取消</button></div></form>`);
    m.querySelector('#ltcancel').onclick=()=>m.remove();
    m.querySelector('#ltform').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);
      const data={topic:f.get('topic').trim(),learn:f.get('learn'),work:f.get('work'),insight:f.get('insight')};
      if(!data.topic){toast('请填写主题');return}
      if(t){const before=clone(t);Object.assign(t,data,{builtin:false});S().logOp({source:'联动模板',action:'修改模板',entityType:'模板',entityId:t.id,before,after:clone(t),summary:t.topic})}
      else{const rec={id:uid('LT'),...data,builtin:false,createdAt:new Date().toISOString()};db().linkTemplates.unshift(rec);
        S().logOp({source:'联动模板',action:'新增模板',entityType:'模板',entityId:rec.id,before:null,after:clone(rec),summary:rec.topic})}
      save();m.remove();toast('模板已保存');refresh()};
  }
  on('v22-p2-tpl-new',()=>tplForm(null));
  on('v22-p2-tpl-edit',id=>{const t=db().linkTemplates.find(x=>x.id===id);if(t)tplForm(t)});
  on('v22-p2-tpl-copy',id=>{const t=db().linkTemplates.find(x=>x.id===id);if(!t)return;
    const rec={...clone(t),id:uid('LT'),topic:t.topic+'（副本）',builtin:false,createdAt:new Date().toISOString()};
    db().linkTemplates.unshift(rec);S().logOp({source:'联动模板',action:'复制模板',entityType:'模板',entityId:rec.id,before:null,after:clone(rec),summary:rec.topic});
    save();toast('已复制模板');refresh()});
  on('v22-p2-tpl-del',id=>{const t=db().linkTemplates.find(x=>x.id===id);if(!t)return;
    if(!confirm(`删除模板「${t.topic}」？将移入回收站，可恢复。`))return;
    const r=S().softDelete('模板',id,'联动模板删除');toast(r.msg);refresh()});
  on('v22-p2-tpl-export',()=>{S().dl(JSON.stringify({schema:'PMC_LINK_TEMPLATES',version:2.2,exportedAt:new Date().toISOString(),templates:db().linkTemplates},null,2),'联动清单模板.json','application/json');toast('模板已导出')});
  on('v22-p2-tpl-import',()=>{
    const i=document.createElement('input');i.type='file';i.accept='.json,application/json';
    i.onchange=()=>{const f=i.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{
      try{const x=JSON.parse(r.result),arr=Array.isArray(x)?x:x.templates;
        if(!Array.isArray(arr)||!arr.length)throw Error('未识别到模板数组');
        const valid=arr.filter(t=>t.topic&&(t.learn||t.work||t.insight));
        if(!valid.length)throw Error('模板缺少 topic / 三段内容');
        if(!confirm(`识别到 ${valid.length} 条有效模板（共 ${arr.length} 条）。选择「确定」追加到现有模板，「取消」放弃导入。`))return;
        valid.forEach(t=>db().linkTemplates.unshift({id:uid('LT'),topic:String(t.topic),learn:String(t.learn||''),work:String(t.work||''),insight:String(t.insight||''),builtin:false,createdAt:new Date().toISOString()}));
        save();toast(`已追加 ${valid.length} 条模板`);refresh();
      }catch(e){toast('模板导入失败：'+e.message)}};r.readAsText(f)};i.click()});
  on('v22-p2-tpl-reset',()=>{
    const d=db(),have=new Set(d.linkTemplates.map(x=>x.topic));
    let n=0;S().SEED_TEMPLATES.forEach(t=>{if(!have.has(t.topic)){d.linkTemplates.push({id:uid('LT'),...t,builtin:true,createdAt:new Date().toISOString()});n++}});
    save();toast(n?`已恢复 ${n} 条内置模板（未覆盖自定义）`:'内置模板均已存在');refresh()});

  /* --- 日报动作 --- */
  function readDaily(){return {p1:val('#dr-p1'),p2:val('#dr-p2'),p3:val('#dr-p3')}}
  function applyDaily(g){if($('#dr-p1'))$('#dr-p1').value=g.p1||'';if($('#dr-p2'))$('#dr-p2').value=g.p2||'';if($('#dr-p3'))$('#dr-p3').value=g.p3||'';
    if(g.warn)toast(g.warn);else toast('已依据真实素材生成日报草稿，请人工修改后保存');}
  on('v22-p2-daily-check',()=>{const date=val('#dr-date')||state.dailyDate;setS('dailyDate',date);refresh();toast(date+' 素材检查完成')});
  on('v22-p2-daily-gen',()=>{const date=val('#dr-date')||state.dailyDate;setS('dailyDate',date);applyDaily(genDaily(date))});
  on('v22-p2-daily-fill',()=>{
    const date=val('#dr-date')||state.dailyDate,g=genDaily(date),filled=[];
    [['p1',1],['p2',2],['p3',3]].forEach(([k,n])=>{const el=$('#dr-'+k);if(el&&!el.value.trim()&&g[k]){el.value=g[k];filled.push(n)}});
    toast(filled.length?`已补全第 ${filled.join('、')} 部分（草稿，可修改后保存）`:'没有空白段落需要补全');
  });
  on('v22-p2-daily-open',id=>{setS('dailyDate',id);refresh()});
  on('v22-p2-daily-save',()=>{
    const date=val('#dr-date')||state.dailyDate,p=readDaily(),d=db(),now=new Date().toISOString();
    if(![p.p1,p.p2,p.p3].some(Boolean)){toast('日报内容为空，未保存');return}
    const prev=d.dailyReports.find(x=>x.date===date);
    if(prev){const before=clone(prev);Object.assign(prev,p,{updatedAt:now,sources:srcRef(date)});S().logOp({source:'日报生成',action:'修改日报',entityType:'日报',entityId:prev.id,before,after:clone(prev),summary:date+' 日报'})}
    else{const rec={id:uid('DR'),date,...p,updatedAt:now,source:'daily',sources:srcRef(date)};d.dailyReports.unshift(rec);
      S().logOp({source:'日报生成',action:'保存日报',entityType:'日报',entityId:rec.id,before:null,after:clone(rec),summary:date+' 日报'})}
    save();toast('日报已保存（原始素材未改动）');refresh()});
  on('v22-p2-daily-copy',()=>copyText(`日报 ${val('#dr-date')}\n\n`+dailyReportText()));
  function dailyHtml(){const date=val('#dr-date');return `<h1>工作日报 · ${esc(date)} ${esc(D().dow(date))}</h1><h2>一、今日工作完成情况</h2>${nl2p(val('#dr-p1'))}<h2>二、今日问题及处理情况</h2>${nl2p(val('#dr-p2'))}<h2>三、下一步工作计划</h2>${nl2p(val('#dr-p3'))}<p class="muted">数据来源：PMC个人智能工作台 · 真实录入素材与工作记录</p>`}
  on('v22-p2-daily-md',()=>{S().dl(`# 工作日报 ${val('#dr-date')}\n\n${dailyReportText()}`,'日报_'+val('#dr-date')+'.md','text/markdown');toast('Markdown 已导出')});
  on('v22-p2-daily-word',()=>{S().wordDoc('工作日报_'+val('#dr-date'),dailyHtml());toast('Word 已导出')});
  on('v22-p2-daily-pdf',()=>{if(!S().printPDF('工作日报_'+val('#dr-date'),dailyHtml()))toast('打印窗口被拦截，请允许弹出窗口')});
  on('v22-p2-daily-ppt',()=>{const date=val('#dr-date');S().exportPPTX('工作日报_'+date,[
    {title:`工作日报 · ${date}`,lines:[D().dow(date),'PMC个人智能工作台 · 真实素材生成']},
    {title:'一、今日工作完成情况',lines:(val('#dr-p1')||'（无）').split('\n')},
    {title:'二、今日问题及处理情况',lines:(val('#dr-p2')||'（无）').split('\n')},
    {title:'三、下一步工作计划',lines:(val('#dr-p3')||'（无）').split('\n')}]);toast('PPTX 已导出')});

  /* --- 周报动作 --- */
  on('v22-p2-week-prev',()=>{setS('weeklyWs',D().addDays(state.weeklyWs,-7));refresh()});
  on('v22-p2-week-next',()=>{setS('weeklyWs',D().addDays(state.weeklyWs,7));refresh()});
  on('v22-p2-week-this',()=>{setS('weeklyWs',D().weekStart());refresh()});
  on('v22-p2-week-day',dt=>{setS('materialDate',dt);N().navigate('v22-material-new');toast('已切换到 '+dt+' 的素材录入')});
  on('v22-p2-week-gen',()=>{const g=genWeekly(state.weeklyWs,D().weekEnd(state.weeklyWs));
    if($('#wr-p1'))$('#wr-p1').value=g.p1||'';if($('#wr-p2'))$('#wr-p2').value=g.p2||'';if($('#wr-p3'))$('#wr-p3').value=g.p3||'';
    if(g.warn)toast(g.warn);else toast('已依据本周真实素材生成周报草稿，请人工修改')});
  on('v22-p2-week-save',()=>{
    const ws=state.weeklyWs,d=db(),now=new Date().toISOString();
    const p={p1:val('#wr-p1'),p2:val('#wr-p2'),p3:val('#wr-p3'),achievements:val('#wr-extra-achv'),issues:val('#wr-extra-issue')};
    if(![p.p1,p.p2,p.p3].some(Boolean)){toast('周报内容为空，未保存');return}
    const prev=d.weeklyReports.find(x=>x.ws===ws);
    if(prev){const before=clone(prev);Object.assign(prev,p,{we:D().weekEnd(ws),updatedAt:now,sources:srcRefWeek(ws,D().weekEnd(ws))});S().logOp({source:'周报生成',action:'修改周报',entityType:'周报',entityId:prev.id,before,after:clone(prev),summary:ws+' 周报'})}
    else{const rec={id:uid('WR'),ws,we:D().weekEnd(ws),...p,updatedAt:now,sources:srcRefWeek(ws,D().weekEnd(ws))};d.weeklyReports.unshift(rec);
      S().logOp({source:'周报生成',action:'保存周报',entityType:'周报',entityId:rec.id,before:null,after:clone(rec),summary:ws+' 周报'})}
    save();toast('周报已保存（原始素材未改动）');refresh()});
  on('v22-p2-week-copy',()=>copyText(`周报 ${state.weeklyWs} ~ ${D().weekEnd(state.weeklyWs)}\n\n`+weeklyText()));
  function weeklyHtml(){const ws=state.weeklyWs,we=D().weekEnd(ws);return `<h1>工作周报 · ${esc(ws)} ~ ${esc(we)}</h1><h2>第一部分：个人成果</h2>${nl2p(val('#wr-p1'))}<h2>第二部分：遇到的问题及改善</h2>${nl2p(val('#wr-p2'))}<h2>第三部分：可分享的小结</h2>${nl2p(val('#wr-p3'))}<p class="muted">数据来源：PMC个人智能工作台 · 本周真实素材与工作记录</p>`}
  on('v22-p2-week-md',()=>{S().dl(`# 工作周报 ${state.weeklyWs} ~ ${D().weekEnd(state.weeklyWs)}\n\n${weeklyText()}`,'周报_'+state.weeklyWs+'.md','text/markdown');toast('Markdown 已导出')});
  on('v22-p2-week-word',()=>{S().wordDoc('工作周报_'+state.weeklyWs,weeklyHtml());toast('Word 已导出')});
  on('v22-p2-week-pdf',()=>{if(!S().printPDF('工作周报_'+state.weeklyWs,weeklyHtml()))toast('打印窗口被拦截，请允许弹出窗口')});
  on('v22-p2-week-ppt',()=>{const ws=state.weeklyWs;S().exportPPTX('工作周报_'+ws,[
    {title:`工作周报 · ${ws} ~ ${D().weekEnd(ws)}`,lines:[D().weekLabel(ws),'PMC个人智能工作台 · 真实素材生成']},
    {title:'第一部分：个人成果',lines:(val('#wr-p1')||'（无）').split('\n')},
    {title:'第二部分：遇到的问题及改善',lines:(val('#wr-p2')||'（无）').split('\n')},
    {title:'第三部分：可分享的小结',lines:(val('#wr-p3')||'（无）').split('\n')}]);toast('PPTX 已导出')});

  /* 帮我找成果 / 帮我找问题：真实检索本周记录，供人工勾选，绝不编造 */
  function findCandidates(kind){
    const ws=state.weeklyWs,we=D().weekEnd(ws),d=db();
    const recs=d.records.filter(x=>x.date>=ws&&x.date<=we);
    const mats=d.materials.filter(x=>x.date>=ws&&x.date<=we);
    let items;
    if(kind==='achv'){
      items=[...recs.filter(r=>(r.tags||[]).includes('简历重点成果')||r.achievement||/完成|优化|提升|落地|推动|输出/.test(r.done||'')).map(r=>({id:r.id,label:`${r.date} ${r.title||''}`,text:(r.done||'').slice(0,120)})),
        ...mats.filter(m=>m.insight).map(m=>({id:m.id,label:`${m.date} 心得素材`,text:m.insight.slice(0,120)}))];
    }else{
      items=[...recs.filter(r=>r.issue).map(r=>({id:r.id,label:`${r.date} ${r.title||''}`,text:`问题：${r.issue}${r.reason?'｜原因：'+r.reason:''}${r.measure?'｜措施：'+r.measure:''}${r.status?'｜状态：'+r.status:''}`})),
        ...d.milestones.filter(x=>x.status!=='已闭环'&&x.gap).map(x=>({id:x.id,label:`节点 ${x.title||x.model||x.id}`,text:`缺口/风险：${x.gap}${x.due?'｜到期 '+x.due:''}`}))];
    }
    if(!items.length){toast(kind==='achv'?'本周记录中没有可识别的成果候选（未编造内容）':'本周记录中没有登记问题或风险缺口（未编造内容）');return}
    const m=modalBox(kind==='achv'?'帮我找成果 · 真实记录候选':'帮我找问题 · 真实记录候选',
      `<p class="muted">以下候选全部来自本周真实工作记录 / 素材 / 未闭环节点，勾选后将追加到对应补充输入框。</p>
      <div class="candlist">${items.map(x=>`<label class="cand"><input type="checkbox" class="candchk" value="${esc(x.label+'：'+x.text)}"><span><b>${esc(x.label)}</b><div class="muted">${esc(x.text)}</div></span></label>`).join('')}</div>
      <div class="toolbar"><button class="primary" id="candok">追加到补充输入</button><button id="candcancel">取消</button></div>`);
    m.querySelector('#candcancel').onclick=()=>m.remove();
    m.querySelector('#candok').onclick=()=>{
      const sel=[...m.querySelectorAll('.candchk:checked')].map(c=>'· '+c.value);
      if(!sel.length){toast('未勾选任何候选');return}
      const id=kind==='achv'?'#wr-extra-achv':'#wr-extra-issue',el=$(id);
      if(el)el.value=(el.value.trim()?el.value.trim()+'\n':'')+sel.join('\n');
      m.remove();toast(`已追加 ${sel.length} 条真实候选，请人工确认与润色`)};
  }
  on('v22-p2-week-find-achv',()=>findCandidates('achv'));
  on('v22-p2-week-find-issue',()=>findCandidates('issue'));

  /* --- 回收站 / 撤销 --- */
  on('v22-p2-rb-restore',id=>{const r=S().restoreBin(id);toast(r.msg);refresh()});
  on('v22-p2-rb-purge',id=>{if(!confirm('永久删除后无法恢复，确定继续？'))return;const r=S().purgeBin(id);toast(r.msg);refresh()});
  on('v22-p2-undo',()=>{const r=S().undoLast();toast(r.msg);N().renderApp()});
  on('v22-p2-undo-one',id=>{const r=S().undoById(id);toast(r.msg);N().renderApp()});

  /* --- 学习记录 / 心得 独立条目 --- */
  function simpleEntry(kind){
    const arr=kind==='study'?db().studyRecords:db().insights;
    const m=modalBox(kind==='study'?'新增学习记录':'新增工作心得',`<form id="seform">
      <div class="field"><label>日期</label><input type="date" name="date" value="${TODAY()}"></div>
      <div class="field"><label>标题</label><input name="title" required></div>
      ${kind==='study'?'<div class="field"><label>分类</label><input name="category" placeholder="例如：NPI / Excel / 供应链英语"></div>':''}
      <div class="field"><label>内容</label><textarea name="content" rows="4"></textarea></div>
      <div class="toolbar"><button class="primary">保存</button><button type="button" id="secancel">取消</button></div></form>`);
    m.querySelector('#secancel').onclick=()=>m.remove();
    m.querySelector('#seform').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);
      const rec={id:uid(kind==='study'?'SR':'IN'),date:f.get('date'),title:f.get('title'),category:f.get('category')||'',content:f.get('content'),createdAt:new Date().toISOString()};
      arr.unshift(rec);S().logOp({source:'素材管理',action:'新增'+(kind==='study'?'学习记录':'心得'),entityType:kind==='study'?'学习记录':'心得',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
      save();m.remove();toast('已保存');refresh()};
  }
  on('v22-p2-study-new',()=>simpleEntry('study'));
  on('v22-p2-insight-new',()=>simpleEntry('insight'));
  on('v22-p2-study-del',id=>{const r=S().softDelete('学习记录',id,'学习记录删除');toast(r.msg);refresh()});
  on('v22-p2-insight-del',id=>{const r=S().softDelete('心得',id,'心得删除');toast(r.msg);refresh()});

  /* 供阶段3/4调用的真实业务能力（不经过 AI 猜测） */
  window.PMCP2={genDaily,genWeekly,dailySource,weeklySource,copyText,
    createMaterial:o=>{const d=db(),now=new Date().toISOString(),rec={id:uid('MT'),date:o.date||TODAY(),learn:o.learn||'',work:o.work||'',insight:o.insight||'',project:o.project||'',tags:o.tags||[],attachments:[],public:!!o.public,createdAt:now,updatedAt:now,history:[]};
      d.materials.unshift(rec);S().logOp({source:o.source||'自然语言指令',action:'新增素材',entityType:'素材',entityId:rec.id,before:null,after:clone(rec),summary:rec.date+' 素材'});save();return rec}};
})();
