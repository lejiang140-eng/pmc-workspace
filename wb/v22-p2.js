/* ============================================================
 * PMC 个人智能工作台 V2.2 · 阶段2 (v22-p2.js)
 * 个人素材数据库 / 每日素材录入 / 自助思考·学习工作心得联动清单 /
 * 日报生成 / 周报生成 / 回收站 / 学习记录 / 工作心得
 * 原则：读取真实素材，不编造；示例仅模板，绝不自动写入真实日报。
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-pages.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const I=window.PMCICONS||{};
  const esc=s=>S().esc(s);
  const db=()=>S().db(),save=()=>S().save(),toast=m=>S().toast(m);
  const R=(id,group,title,render)=>N().registerPage(id,{group,title,render});
  const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const uid=p=>S().uid(p);
  const head=(t,s)=>C().head(t,s);
  const badge=(t,cls='')=>`<span class="badge ${cls}">${esc(t)}</span>`;
  const empty=(t,sub)=>`<div class="empty"><b>${esc(t)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
  const D=()=>S();
  const TODAY=()=>D().TODAY();
  const clone=x=>S().clone(x);
  const KEY='pmc_v22_p2';
  let state={dailyDate:'',weeklyWs:''};
  try{state={...state,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
  const setS=(k,v)=>{state[k]=v;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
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
   * 三、日报生成（三段式，读取真实素材）
   * ============================================================ */
  function srcRef(date){
    const d=db();
    const recs=(d.records||[]).filter(x=>x.date===date);
    const ms=(d.milestones||[]).filter(x=>x.status!=='已闭环'&&x.due&&x.due<=date);
    return {records:recs.map(r=>r.id),material:'',milestones:ms.map(x=>x.id)};
  }
  function srcRefWeek(ws,we){
    const d=db();
    return {records:(d.records||[]).filter(x=>x.date>=ws&&x.date<=we).map(r=>r.id)};
  }
  function srcTitles(ids,type){
    const d=db(),arr=type==='records'?d.records:(d.milestones||[]);
    return (ids||[]).map(id=>{const x=(arr||[]).find(y=>y.id===id);return x?(x.title||x.date||x.id):'（已删除）'});
  }
  function srcLine(ref){
    if(!ref)return '';
    const r=srcTitles(ref.records,'records'),mi=srcTitles(ref.milestones,'milestones');
    const parts=[];
    if(r.length)parts.push('工作记录 '+r.length+' 条：'+r.slice(0,3).map(x=>esc(x)).join('、')+(r.length>3?' 等':''));
    if(mi.length)parts.push('未闭环节点 '+mi.length+' 个');
    return parts.length?parts.join('；'):'（原始素材已被删除或改动）';
  }
  function dailySource(date){
    const d=db();
    const recs=(d.records||[]).filter(x=>x.date===date);
    const openMs=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const plans=(d.plans||[]).filter(x=>x.status!=='完成');
    return {recs,openMs,plans};
  }
  function genDaily(date){
    const {recs,openMs,plans}=dailySource(date);
    if(!recs.length)return {p1:'',p2:'',p3:'',warn:`${date} 没有录入任何工作记录，日报内容保持空白。请先到「每日素材录入」或「工作记录」补录。`};
    const sents=t=>String(t||'').split(/[\n。；;]+/).map(s=>s.replace(/^\s*[\-·•]\s*/,'').trim()).filter(s=>s.length>=4);
    const p1=[
      ...recs.map(r=>`· ${r.title||'工作记录'}：${r.done||r.content||'（未填写完成情况）'}`)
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
      ...nextHits.slice(0,3)
    ].filter(Boolean).join('\n')||(projNames.length?`· 推进「${projNames[0]}」：按今日结果补充待办并复查（草稿，可修改）。`:'· 明日优先：补齐今日记录中的问题与下一步计划（草稿，可修改）。');
    return {p1,p2,p3,note:`依据 ${recs.length} 条工作记录、${openMs.length} 个未闭环节点生成；第二、三部分优先取用记录原文，取不到时给草稿，可人工修改。`};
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
        <div class="toolbar wrap"><button class="primary" data-action="v22-p2-daily-check">检查当天素材</button><button data-action="v22-p2-daily-gen">${I.robot||''} 生成日报</button><button data-action="v22-p2-daily-ai" title="只把当天真实素材整理成三段文字，先预览确认再填入编辑框；不配置 AI 时用左侧本地生成">${I.robot||''} AI 组织文字</button><button data-action="v22-p2-daily-fill">补全空白段落</button></div>
        ${draftBanner('daily',date)}
        ${autoFilled.length?`<div class="notice">✍️ 已保存版本中第 ${autoFilled.map(k=>k.slice(1)).join('、')} 部分为空，已按当天记录自动补草稿（灰色提示，可直接改，保存后生效）。</div>`:''}
        <div class="srclist">
          <div><b>工作记录</b>：${src.recs.length} 条 ${src.recs.length?'· '+src.recs.map(r=>esc(r.title||'')).join('、').slice(0,80):''}</div>
          <div><b>学习 / 心得</b>：学习 ${src.recs.filter(r=>r.learn).length} 条 · 心得 ${src.recs.filter(r=>r.insight).length} 条</div>
          <div><b>关联附件</b>：${src.recs.reduce((a,r)=>a+(r.attachmentIds||[]).length,0)} 个</div>
        </div>
        ${g.warn?`<div class="notice warn">⚠️ ${esc(g.warn)}</div>`:''}
        ${g.note?`<div class="notice">${esc(g.note)}</div>`:''}
        <h3 class="sectiontitle" style="margin-top:16px">③ 输出</h3>
        <div class="toolbar"><button class="primary" data-action="v22-p2-daily-save">${I.hardDrive||''} 保存日报</button><button data-action="v22-p2-daily-copy">${I.clipboard||''} 复制</button></div>
        <div class="toolbar"><button data-action="v22-p2-daily-md">Markdown</button><button data-action="v22-p2-daily-word">Word (.doc)</button><button data-action="v22-p2-daily-pdf">PDF (打印)</button><button data-action="v22-p2-daily-ppt">PPT (.pptx)</button></div>
        <p class="muted">导出内容来自上方编辑框的真实文本；PDF 通过浏览器打印另存为 PDF，PPT 每部分一页可继续编辑。</p>
      </div>
      <div class="card"><h3 class="sectiontitle">② 三段式日报（可编辑）</h3>
        <div class="field"><label>一、今日工作完成情况</label><textarea id="dr-p1" rows="7">${esc(pv('p1'))}</textarea></div>
        <div class="field"><label>二、今日问题及处理情况</label><textarea id="dr-p2" rows="6">${esc(pv('p2'))}</textarea></div>
        <div class="field"><label>三、下一步工作计划</label><textarea id="dr-p3" rows="6">${esc(pv('p3'))}</textarea></div>
        <div class="muted">${saved?'已保存版本 · 更新于 '+esc((saved.updatedAt||'').slice(0,16).replace('T',' ')):'尚未保存，生成后请点击「保存日报」'}</div>
        ${saved&&saved.sources?`<div class="notice">${I.pin||''} 本份日报的数据来源：${srcLine(saved.sources)}　<button class="small" data-nav="records">去核对原始记录</button></div>`:''}
      </div>
    </div>
    <div class="card"><h3 class="sectiontitle">${I.file||''} 已保存日报</h3>
      ${(d.dailyReports||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,20).map(x=>`<div class="rowitem"><b>${esc(x.date)}</b><span class="muted">${esc((x.p1||'').slice(0,40))}…</span><button class="small" data-action="v22-p2-daily-open" data-id="${esc(x.date)}">打开</button></div>`).join('')||empty('暂无已保存日报','在「日报」页点保存后，这里会留一份可回看的稿子。')}</div>`;
  });

  /* ============================================================
   * 四、周报生成
   * ============================================================ */
  function weeklySource(ws,we){
    const d=db();
    const recs=(d.records||[]).filter(x=>x.date>=ws&&x.date<=we);
    const days=[...new Set(recs.map(x=>x.date))].sort();
    return {recs,days};
  }
  function genWeekly(ws,we){
    const d=db(),{recs,days}=weeklySource(ws,we);
    if(!recs.length)return {p1:'',p2:'',p3:'',warn:`${ws} ~ ${we} 没有工作记录，周报内容保持空白。可切换周份或先补录。`};
    const achv=recs.filter(r=>(r.tags||[]).includes('简历重点成果')||r.achievement);
    const cards=(d.achievementCards||[]).filter(c=>c.date>=ws&&c.date<=we||c.weekStart===ws);
    const byProj=recs.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
    const p1=[
      ...achv.map(r=>`· ${r.title||'成果'}：${r.done||r.content||''}`),
      ...cards.map(c=>`· ${c.title}：${c.summary||''}`),
      ...recs.filter(r=>r.insight).map(r=>`· ${r.date} 心得沉淀：${r.insight.split('\n')[0]}`)
    ].filter(Boolean).join('\n')||'（本周记录中未标记成果，可在右侧「个人成果」补充，或点「帮我找成果」从真实记录中筛选候选）';
    const issues=recs.filter(r=>r.issue);
    const p2=issues.length?issues.map(r=>`· 问题：${r.issue}\n  原因：${r.reason||'待确认'}\n  措施：${r.measure||r.done||'待补充'}\n  状态：${r.status||'进行中'}`).join('\n'):'（本周记录中没有登记问题；如确有异常，请在右侧补充或点「帮我找问题」检索）';
    const p3=`本周共录入 ${recs.length} 条工作记录，覆盖 ${days.length} 天。\n`+
      Object.entries(byProj).map(([k,v])=>`· ${k}：${v.length} 条记录`).join('\n')+
      '\n（以上数字均由系统按真实记录统计，可改写为更口语化的分享小结）';
    return {p1,p2,p3,note:`依据 ${recs.length} 条工作记录、${days.length} 个有记录日期统计生成，可人工修改；原始记录不受影响。`};
  }
  function weeklyText(){
    return `【第一部分：个人成果】\n${val('#wr-p1')}\n\n【第二部分：遇到的问题及改善（问题→原因→措施→状态）】\n${val('#wr-p2')}\n\n【第三部分：可分享的小结】\n${val('#wr-p3')}`;
  }
  R('v22-weekly','工作素材管理','周报生成',()=>{
    const d=db(),ws=state.weeklyWs,we=D().weekEnd(ws),{recs,days}=weeklySource(ws,we);
    const saved=(d.weeklyReports||[]).find(x=>x.ws===ws);
    const g=saved||genWeekly(ws,we);
    const dateList=Array.from({length:7},(_,i)=>D().addDays(ws,i));
    return `${head('周报生成',`${D().weekLabel(ws)} · 已录入素材 ${days.length}/7 天`)}
    ${draftBanner('weekly',ws)}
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
        <div class="toolbar"><button data-action="v22-p2-week-find-achv">${I.search||''} 帮我找成果</button></div>
        <div class="field"><label>遇到的问题与改善</label><textarea id="wr-extra-issue" rows="4" placeholder="按 问题 → 原因 → 措施 → 状态 补充…">${esc(saved?.issues||'')}</textarea></div>
        <div class="toolbar"><button data-action="v22-p2-week-find-issue">${I.search||''} 帮我找问题</button></div>
        <div class="notice">「帮我找成果 / 帮我找问题」从本周真实记录与素材中检索候选并列出，由你勾选补充；未配置大模型时同样可用，不会生成虚构内容。</div>
        <h3 class="sectiontitle" style="margin-top:16px">操作</h3>
        <div class="toolbar wrap"><button class="primary" data-action="v22-p2-week-gen">${I.robot||''} 生成周报</button><button data-action="v22-p2-week-ai" title="只把本周真实素材整理成三部分文字，先预览确认再填入编辑框；不配置 AI 时用左侧本地生成">${I.robot||''} AI 组织文字</button><button class="primary" data-action="v22-p2-week-save">${I.hardDrive||''} 保存周报</button><button data-action="v22-p2-week-copy">${I.clipboard||''} 复制</button></div>
        <div class="toolbar"><button data-action="v22-p2-week-md">Markdown</button><button data-action="v22-p2-week-word">Word</button><button data-action="v22-p2-week-pdf">PDF</button><button data-action="v22-p2-week-ppt">PPT</button></div>
        ${g.warn?`<div class="notice warn">⚠️ ${esc(g.warn)}</div>`:''}${g.note?`<div class="notice">${esc(g.note)}</div>`:''}
      </div>
      <div class="card"><h3 class="sectiontitle">周报输出（三部分 · 可编辑）</h3>
        <div class="field"><label>第一部分：个人成果</label><textarea id="wr-p1" rows="7">${esc(g.p1||'')}</textarea></div>
        <div class="field"><label>第二部分：遇到的问题及改善（问题→原因→措施→状态）</label><textarea id="wr-p2" rows="7">${esc(g.p2||'')}</textarea></div>
        <div class="field"><label>第三部分：可分享的小结</label><textarea id="wr-p3" rows="5">${esc(g.p3||'')}</textarea></div>
        <div class="muted">${saved?'已保存版本 · 更新于 '+esc((saved.updatedAt||'').slice(0,16).replace('T',' ')):'尚未保存'}</div>
        ${saved&&saved.sources?`<div class="notice">${I.pin||''} 本份周报的数据来源：${srcLine(saved.sources)}　<button class="small" data-nav="records">去核对原始记录</button></div>`:''}
      </div>
    </div>
    <div class="card"><h3 class="sectiontitle">${I.books||''} 本周真实素材明细（只读，生成依据）</h3>
      <div class="tablewrap keep"><table><thead><tr><th>日期</th><th>类型</th><th>内容摘要</th></tr></thead><tbody>
      ${[...recs.map(r=>({date:r.date,type:'工作记录',text:`${r.title||''}｜${(r.done||r.content||'').slice(0,50)}${r.issue?'｜问题：'+r.issue.slice(0,30):''}`}))]
        .sort((a,b)=>String(a.date).localeCompare(String(b.date)))
        .map(x=>`<tr><td>${esc(x.date)}</td><td>${badge(x.type,x.type==='素材'?'info':'')}</td><td class="clip">${esc(x.text)}</td></tr>`).join('')||`<tr><td colspan="3">${empty('本周暂无记录','本周还没有写入任何记录，先到「工作记录」补两条。')}</td></tr>`}
      </tbody></table></div></div>`;
  });

  /* ============================================================
   * 五、回收站 / 学习记录 / 工作心得
   * ============================================================ */
  R('v22-recycle','工作素材管理','素材回收站',()=>{
    const d=db(),bin=d.recycleBin||[];
    return `${head('素材回收站','软删除的对象在此保留，可恢复到原模块或永久删除')}
    <div class="card"><div class="toolbar"><span class="muted">共 ${bin.length} 条</span><button data-nav="records">返回工作记录</button></div>
    ${bin.map(x=>`<div class="rowitem"><div><b>${esc(x.data?.title||x.data?.name||x.data?.topic||x.data?.date||x.data?.id||'对象')}</b>
      <div class="muted">${esc(x.type)} · 删除于 ${esc((x.deletedAt||'').slice(0,16).replace('T',' '))} · 来源 ${esc(x.source||'用户删除')} ${x.reason?'· '+esc(x.reason):''}</div></div>
      <span class="nowrap"><button class="small" data-action="v22-p2-rb-restore" data-id="${esc(x.id)}">恢复</button>
      <button class="small danger" data-action="v22-p2-rb-purge" data-id="${esc(x.id)}">永久删除</button></span></div>`).join('')||empty('回收站为空','永久删除的批次会先放这里，确认无误后清空即可。')}</div>
    <div class="card"><h3 class="sectiontitle">${I.history||''} 操作历史与撤销</h3>
      <p class="muted">所有经 V2.2 流程的修改都记录操作时间、对象、修改前后内容与来源。可撤销最近一次未撤销的操作。</p>
      <div class="toolbar"><button class="primary" data-action="v22-p2-undo">${I.undo||''} 撤销最近一次操作</button></div>
      ${(d.opLog||[]).slice(0,25).map(o=>`<div class="rowitem"><div><b>${esc(o.action)} · ${esc(o.entityType||'')}</b>
        <div class="muted">${esc((o.at||'').slice(0,16).replace('T',' '))} · ${esc(o.source||'')} · ${esc(o.summary||'')}</div></div>
        ${o.undone?badge('已撤销',''):`<button class="small" data-action="v22-p2-undo-one" data-id="${esc(o.id)}">撤销</button>`}</div>`).join('')||empty('暂无操作历史','每确认写入一次就留一条，可在回收站里撤销。')}</div>`;
  });
  /* ============================================================
   * 动作处理
   * ============================================================ */
  const on=(a,fn)=>S().on(a,fn);
  const refresh=()=>N().renderMain();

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
  on('v22-p2-week-day',dt=>{N().navigate('records');toast('已切换到工作记录（'+dt+'）')});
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
    let items;
    if(kind==='achv'){
      items=[...recs.filter(r=>(r.tags||[]).includes('简历重点成果')||r.achievement||/完成|优化|提升|落地|推动|输出/.test(r.done||'')).map(r=>({id:r.id,label:`${r.date} ${r.title||''}`,text:(r.done||r.content||'').slice(0,120)})),
        ...recs.filter(r=>r.insight).map(r=>({id:r.id,label:`${r.date} 心得沉淀`,text:(r.insight||'').slice(0,120)}))];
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

  /* ============================================================
   * 六、AI 组织日报 / 周报（P4.1.2 · T2.1/T2.2/T2.3）
   * 铁律：素材与日期由程序决定；AI 只做归类与措辞；结果先预览确认，
   *       确认后只填入编辑框，保存仍走页面「保存」按钮（写库只此一条）。
   *       AI 未启用/失败/格式不符 → 一律不写库，本地生成照常可用。
   * ============================================================ */
  const AISVC=()=>window.PMCAISVC;
  const DRAFT_KEY='pmc_p2_ai_draft';
  function aiReady(){const F=AISVC();try{return !!(F&&F.config&&F.config().enabled)}catch(e){return false}}
  /* 当段素材（日报=当天；周报=当周），隐私硬排除 + 单条 200 字 / 总量 6000 字预算 */
  function reportNodes(kind,a,b){
    const d=db(),items=[];
    const add=(t,x)=>{const s=String(x||'').replace(/\s+/g,' ').trim();if(s)items.push({t,text:s.length>200?s.slice(0,200)+'…':s})};
    const recLine=r=>`[工作记录 ${r.date}] ${r.title||''}｜完成：${r.done||r.content||'—'}｜学习：${r.learn||'—'}｜心得：${r.insight||'—'}｜问题：${r.issue||'—'}${r.reason?'｜原因：'+r.reason:''}${r.measure?'｜措施：'+r.measure:''}${r.status?'｜状态：'+r.status:''}${r.project?'｜项目：'+r.project:''}`;
    const msLine=x=>`[未闭环节点] ${x.title||x.model||''}｜项目：${x.projectName||x.project||''}｜到期：${x.due||'未设'}｜状态：${x.status||'—'}｜缺口：${x.gap||'—'}`;
    if(kind==='daily'){
      (d.records||[]).filter(x=>x.date===a).forEach(r=>add('记录',recLine(r)));
      (d.milestones||[]).filter(x=>x.status!=='已闭环'&&x.due&&x.due<=a).forEach(x=>add('节点',msLine(x)));
    }else{
      (d.records||[]).filter(x=>x.date>=a&&x.date<=b).forEach(r=>add('记录',recLine(r)));
      (d.milestones||[]).filter(x=>x.status!=='已闭环').forEach(x=>add('节点',msLine(x)));
      (d.achievementCards||[]).filter(c=>(c.date&&c.date>=a&&c.date<=b)||c.weekStart===a).forEach(c=>add('成果卡',`[已有成果卡] ${c.title||''}｜${c.summary||''}`));
    }
    (d.plans||[]).filter(x=>x.status!=='完成').forEach(x=>add('计划',`[学习/改进计划] ${x.name||''}｜截止：${x.due||'—'}｜状态：${x.status||'—'}｜${x.content||''}`));
    const F=AISVC();
    const f=(F&&F.privacy&&F.privacy.filterContext)?F.privacy.filterContext(items):{allowed:items};
    let total=0;const lines=[];
    f.allowed.forEach(it=>{if(total+it.text.length>6000)return;total+=it.text.length;lines.push(it.text)});
    return {lines,count:lines.length};
  }
  function reportMessages(kind,label,lines){
    const what=kind==='daily'?'日报':'周报';
    const rules=kind==='daily'
      ? `【一】今日工作完成情况：逐条写今天做成的事，保留素材里的数字（物料项数、节点日期等）。\n【二】今日问题及处理情况：按「问题→原因→措施→状态」写；素材里没有问题的，只写一句"本期素材未记录明确问题"。\n【三】下一步工作计划：只能取自素材中的计划、未闭环节点，或记录里明确写出的下一步。`
      : `【一】个人成果：逐条写本周做成的成果，保留数字与口径。\n【二】遇到的问题及改善：按「问题→原因→措施→状态」写；素材里没有问题的，只写一句"本期素材未记录明确问题"。\n【三】可分享的小结：可引用素材中的统计数字（记录条数、覆盖天数），不得自行推算。`;
    return [
      {role:'system',content:'你是资深 PMC / 供应链新品计划专家，擅长把零散工作记录写成可以直接提交的'+what+'。铁律：只使用给定素材里的事实、数字、人名与结论，素材没有的一律不写、不推测、不夸大。'},
      {role:'user',content:`请把下面的真实素材整理成三段式${what}：只做归类、合并与措辞优化，不新增任何事实。\n\n【时间范围】${label}\n\n【输出格式（严格）】只输出三段，段头必须写成全角方括号：\n${rules}\n\n【真实素材（唯一事实来源）】\n${lines.join('\n')}`}
    ];
  }
  /* 三段解析：优先【一】【二】【三】，退路「一、二、三、」；识别不了返回 null（不采用） */
  function parseThree(text){
    const raw=String(text||'').replace(/\r\n?/g,'\n').replace(/```[a-zA-Z]*|```/g,'').trim();
    if(!raw)return null;
    const re=/【\s*([一二三123])\s*[、.．]?\s*】/g,mk=[];let m;
    while((m=re.exec(raw)))mk.push({i:m.index,end:re.lastIndex});
    if(mk.length>=3){
      const seg=[];
      for(let k=0;k<3;k++){const nx=mk[k+1]?mk[k+1].i:raw.length;seg.push(raw.slice(mk[k].end,nx).replace(/^\s*[、.．:：]\s*/,'').trim())}
      const r={p1:seg[0],p2:seg[1],p3:seg[2]};
      if(r.p1||r.p2||r.p3)return r;
    }
    const lines=raw.split('\n'),idx=[];
    lines.forEach((l,i)=>{if(/^\s*(?:\*\*)?\s*[一二三][、.．]\s*/.test(l))idx.push(i)});
    if(idx.length>=3){
      const seg=[];
      for(let k=0;k<3;k++){
        const st=idx[k],en=idx[k+1]!==undefined?idx[k+1]:lines.length;
        seg.push(lines.slice(st,en).map((l,j)=>j===0?l.replace(/^\s*(?:\*\*)?\s*[一二三][、.．]\s*/,''):l).join('\n').trim());
      }
      return {p1:seg[0],p2:seg[1],p3:seg[2]};
    }
    return null;
  }
  /* 数字守卫：AI 正文里出现、但素材里找不到的数字，提示人工核对（不自动改） */
  function numGuard(draft,src){
    const nums=t=>new Set(String(t||'').match(/\d+(?:\.\d+)?/g)||[]);
    const srcN=nums(src),out=[];
    ['p1','p2','p3'].forEach(k=>nums(draft[k]).forEach(n=>{
      if(/^(19|20)\d{2}$/.test(n))return;                     /* 年份不算业务事实 */
      if(!srcN.has(n)&&out.indexOf(n)<0)out.push(n);
    }));
    return out.slice(0,8);
  }
  /* 预览确认弹层：确认前不写库；采用只填编辑框 */
  function draftPreview(o){
    const m=C().modal({title:o.title,html:`<div class="notice info">AI 结果只在内存中预览：点「丢弃」不会写入任何数据；点「采用」只填入编辑框，仍需点「保存」才会落库。</div>
      ${o.note?`<div class="notice warn">${esc(o.note)}</div>`:''}
      <div class="field"><label>第一段（可微调）</label><textarea id="pv-d1" rows="6">${esc(o.draft.p1)}</textarea></div>
      <div class="field"><label>第二段（可微调）</label><textarea id="pv-d2" rows="6">${esc(o.draft.p2)}</textarea></div>
      <div class="field"><label>第三段（可微调）</label><textarea id="pv-d3" rows="5">${esc(o.draft.p3)}</textarea></div>
      <div class="toolbar"><button class="primary" id="pv-take">采用到编辑框</button><button id="pv-drop">丢弃（不写入）</button></div>`});
    const g=id=>{const e=m.querySelector(id);return e?e.value:''};
    m.querySelector('#pv-drop').onclick=()=>{m.remove();toast('已丢弃 AI 结果，未写入任何数据')};
    m.querySelector('#pv-take').onclick=()=>{
      const d={p1:g('#pv-d1'),p2:g('#pv-d2'),p3:g('#pv-d3')};
      m.remove();o.apply(d);
      const F=AISVC();if(F&&F.usage&&F.usage.confirmed&&o.logId)F.usage.confirmed(o.logId);
      toast('已填入编辑框，请核对后点「保存」');
    };
    return m;
  }
  on('v22-p2-daily-ai',async()=>{
    const F=AISVC();
    if(!F||!F.invoke){toast('AI 服务层未加载：请用「生成日报」本地生成');return}
    if(!aiReady()){toast('AI 增强未启用：未发送任何请求，请用「生成日报」本地生成（基础功能不受影响）');return}
    const date=val('#dr-date')||state.dailyDate;
    const g=genDaily(date);
    if(g.warn){toast(g.warn);return}
    const pkg=reportNodes('daily',date,date);
    if(!pkg.count){toast('当天没有可用素材，AI 不生成（避免编造）');return}
    const btn=$('[data-action="v22-p2-daily-ai"]'),old=btn?btn.innerHTML:'';
    if(btn){btn.disabled=true;btn.innerHTML='AI 组织文字中…'}
    try{
      const r=await F.invoke(reportMessages('daily',date,pkg.lines),{scene:'report-daily',temperature:0.4});
      if(!r.ok){toast('AI 调用失败：'+((r.error&&r.error.message)||'未知原因')+'（未写入任何数据，可继续用本地生成）');return}
      const d3=parseThree(r.text);
      if(!d3){toast('AI 输出未按三段格式返回，已拒绝采用（未写入任何数据）');return}
      const bad=numGuard(d3,pkg.lines.join('\n'));
      draftPreview({title:'预览：AI 组织日报 '+date,draft:d3,logId:r.trace&&r.trace.logId,
        note:bad.length?'以下数字不在素材中，请核对后再用：'+bad.join('、'):'',
        apply:v=>{['#dr-p1','#dr-p2','#dr-p3'].forEach((id,i)=>{const el=$(id);if(el)el.value=[v.p1,v.p2,v.p3][i]})}});
    }catch(e){toast('AI 调用异常：'+e.message+'（未写入任何数据）')}
    finally{if(btn){btn.disabled=false;btn.innerHTML=old}}
  });
  on('v22-p2-week-ai',async()=>{
    const F=AISVC();
    if(!F||!F.invoke){toast('AI 服务层未加载：请用「生成周报」本地生成');return}
    if(!aiReady()){toast('AI 增强未启用：未发送任何请求，请用「生成周报」本地生成（基础功能不受影响）');return}
    const ws=state.weeklyWs,we=D().weekEnd(ws);
    const g=genWeekly(ws,we);
    if(g.warn){toast(g.warn);return}
    const pkg=reportNodes('weekly',ws,we);
    if(!pkg.count){toast('本周没有可用素材，AI 不生成（避免编造）');return}
    const btn=$('[data-action="v22-p2-week-ai"]'),old=btn?btn.innerHTML:'';
    if(btn){btn.disabled=true;btn.innerHTML='AI 组织文字中…'}
    try{
      const r=await F.invoke(reportMessages('weekly',`${ws} ~ ${we}`,pkg.lines),{scene:'report-weekly',temperature:0.4});
      if(!r.ok){toast('AI 调用失败：'+((r.error&&r.error.message)||'未知原因')+'（未写入任何数据，可继续用本地生成）');return}
      const d3=parseThree(r.text);
      if(!d3){toast('AI 输出未按三段格式返回，已拒绝采用（未写入任何数据）');return}
      const bad=numGuard(d3,pkg.lines.join('\n'));
      draftPreview({title:'预览：AI 组织周报 '+ws+' ~ '+we,draft:d3,logId:r.trace&&r.trace.logId,
        note:bad.length?'以下数字不在素材中，请核对后再用：'+bad.join('、'):'',
        apply:v=>{['#wr-p1','#wr-p2','#wr-p3'].forEach((id,i)=>{const el=$(id);if(el)el.value=[v.p1,v.p2,v.p3][i]})}});
    }catch(e){toast('AI 调用异常：'+e.message+'（未写入任何数据）')}
    finally{if(btn){btn.disabled=false;btn.innerHTML=old}}
  });
  /* 台架 → 页面草稿带入（方案A：单一写入口在日报/周报页） */
  function readDraft(kind,key){
    try{
      const o=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null');
      if(!o||o.kind!==kind||o.key!==key)return null;
      if(Date.now()-Date.parse(o.at||0)>86400000){localStorage.removeItem(DRAFT_KEY);return null}
      return o;
    }catch(e){return null}
  }
  function draftBanner(kind,key){
    const o=readDraft(kind,key);if(!o)return '';
    const d=o.draft||{};
    return `<div class="notice info" id="p2-draft-banner">📥 已从「AI 智能助手」带入一份草稿（${esc(String(o.at||'').slice(5,16).replace('T',' '))}，未写入任何数据）
      <div class="muted">三段字数：${String(d.p1||'').length} / ${String(d.p2||'').length} / ${String(d.p3||'').length}</div>
      <div class="toolbar"><button class="primary" data-action="v22-p2-draft-take" data-id="${kind}">采用到编辑框</button><button data-action="v22-p2-draft-drop" data-id="${kind}">丢弃草稿</button></div></div>`;
  }
  on('v22-p2-draft-take',kind=>{
    const key=kind==='daily'?(val('#dr-date')||state.dailyDate):state.weeklyWs;
    const o=readDraft(kind,key);if(!o){toast('草稿已过期，请重新生成');return}
    const d=o.draft||{};
    const ids=kind==='daily'?['#dr-p1','#dr-p2','#dr-p3']:['#wr-p1','#wr-p2','#wr-p3'];
    ids.forEach((id,i)=>{const el=$(id);if(el)el.value=[d.p1,d.p2,d.p3][i]||''});
    localStorage.removeItem(DRAFT_KEY);
    const b=$('#p2-draft-banner');if(b)b.innerHTML='✅ 已采用到编辑框，请核对后点「保存」。';
    toast('已采用草稿，请核对后点「保存」');
  });
  on('v22-p2-draft-drop',()=>{
    localStorage.removeItem(DRAFT_KEY);
    const b=$('#p2-draft-banner');if(b)b.remove();
    toast('已丢弃草稿，未写入任何数据');
  });

  /* --- 回收站 / 撤销 --- */
  on('v22-p2-rb-restore',id=>{const r=S().restoreBin(id);toast(r.msg);refresh()});
  on('v22-p2-rb-purge',id=>{if(!confirm('永久删除后无法恢复，确定继续？'))return;const r=S().purgeBin(id);toast(r.msg);refresh()});
  on('v22-p2-undo',()=>{const r=S().undoLast();toast(r.msg);N().renderApp()});
  on('v22-p2-undo-one',id=>{const r=S().undoById(id);toast(r.msg);N().renderApp()});

  /* 供阶段3/4调用的真实业务能力（不经过 AI 猜测） */
  window.PMCP2={genDaily,genWeekly,dailySource,weeklySource,copyText,parseThree,numGuard,
    /* 台架 → 页面草稿带入：只写会话草稿，不写业务数据 */
    setReportDraft:(kind,key,text)=>{
      const d3=parseThree(text)||{p1:String(text||''),p2:'',p3:''};
      try{localStorage.setItem(DRAFT_KEY,JSON.stringify({kind,key,at:new Date().toISOString(),draft:d3}))}catch(e){}
      if(kind==='daily')setS('dailyDate',key);else setS('weeklyWs',key);
      return d3;
    },
    createMaterial:o=>{const d=db(),now=new Date().toISOString(),
      firstLine=String(o.work||o.learn||o.insight||'').split(/[\n。；;]/)[0].trim(),
      title=firstLine.slice(0,40)||`${o.project||'未关联项目'} · ${o.date||TODAY()} 记录`,
      rec={id:uid('R'),date:o.date||TODAY(),learn:o.learn||'',done:o.work||'',insight:o.insight||'',project:o.project||'',tags:o.tags||[],attachmentIds:[],public:!!o.public,title,createdAt:now,updatedAt:now,source:o.source||'自然语言指令',issue:'',content:''};
      d.records.unshift(rec);S().logOp({source:o.source||'自然语言指令',action:'新增记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.date+' 记录'});save();return rec}};
})();
