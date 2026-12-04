/* ============================================================
 * PMC 个人智能工作台 V2.2 · 页面渲染层 (v22-pages.js)
 * 依赖：app.js(PMC_CORE) · v22-nav.js(PMCV22) · v22-theme.js(PMCT)
 * 原则：真实读取业务数据（db），不编造内容；未实现的功能
 *       以"阶段路线图"卡片如实标注（P2/P3/P4/P5），不用模拟成功提示。
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const db=()=>C().db();
  const R=(id,group,title,render,extra={})=>N().registerPage(id,{group,title,render,...extra});
  /* 本地日期：修正 V1 用 toISOString() 在东八区凌晨产生的跨日偏差 */
  const ymd=d=>{const z=d||new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};
  const today=()=>ymd();
  const weekStart=()=>{const d=new Date(),w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return ymd(d)};
  const weekEnd=()=>{const d=new Date(weekStart()+'T00:00:00');d.setDate(d.getDate()+6);return ymd(d)};
  const inRange=(date,a,b)=>{const s=String(date||'');return s>=a&&s<=b};
  const fmt=s=>String(s||'').slice(5,10).replace('-','/');
  const badge=(t,cls='')=>`<span class="badge ${cls}">${esc(t)}</span>`;
  const KPI=(label,num,cls,icon='')=>`<div class="card kpi ${cls}"><div class="label">${icon} ${label}</div><div class="num">${num}</div></div>`;
  const ROADMAP=(phase,features)=>`<div class="card roadmap"><div class="rm-head"><span class="rm-tag">第 ${phase} 阶段实现</span><span class="muted">本页当前为规划占位，不含模拟数据</span></div>
    <ul class="rm-list">${features.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>
    <p class="muted">开发计划按阶段推进，完成后本页将接入真实数据与操作。</p></div>`;
  const empty=t=>`<div class="empty">${t}</div>`;
  const T=(head,rows)=>`<div class="card"><div class="tablewrap"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
  const settings=(key,def)=>{try{const v=JSON.parse(localStorage.getItem(key)||'null');return v??def}catch{return def}};
  const setSettings=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v))}catch{}};

  /* ==================== 01 工作台 ==================== */
  const HOMEPREF=()=>settings('pmc_v22_home',{todo:1,today:1,week:1,projects:1,risk:1,achv:1,study:1,eng:1,recent:1,ai:1});
  R('v22-home','工作台','工作台首页',()=>{
    const d=db(),t=today(),ws=weekStart(),we=weekEnd(),pref=HOMEPREF();
    const todayR=d.records.filter(x=>x.date===t),weekR=d.records.filter(x=>inRange(x.date,ws,we));
    const openMs=d.milestones.filter(x=>x.status!=='已闭环'),overdue=openMs.filter(x=>x.due&&x.due<t);
    const dueVocab=d.vocab.filter(x=>x.next&&x.next<=t),activeP=d.projects.filter(x=>x.status!=='已完成');
    const keyAchv=d.records.filter(x=>(x.tags||[]).includes('简历重点成果'));
    /* 今日待办 = 逾期未闭环节点 + 今天新建的待办节点 + 今日到期词汇 + 今日到期未完成计划 */
    const newToday=d.milestones.filter(x=>x.status!=='已闭环'&&(x.createdAt||'').slice(0,10)===t&&!(x.due&&x.due<t));
    const todoN=overdue.length+newToday.length+dueVocab.length+d.plans.filter(x=>x.status!=='完成'&&x.due&&x.due<=t).length;
    /* 兼容两种调用：card(key,cls,icon,title,inner) 与 card(key,'',colorClass,title,inner) */
    const card=(key,cls,a,b,c)=>{
      let cls2=cls,icon='',title='',inner='';
      if(!cls&&/^c-/.test(a)){cls2=a;title=b;inner=c}      // card(key,'',colorClass,title,inner)
      else{cls2=cls;icon=a;title=b;inner=c}                // card(key,cls,icon,title,inner)
      return pref[key]?`<div class="card ${cls2}"><h3 class="sectiontitle">${icon?icon+' ':''}${title}</h3>${inner}</div>`:''};
    return `${C().head('工作台首页','今日待办 · 工作概览 · 项目风险 · 学习计划 统一入口')}
    <div class="cards">${KPI('今日待办',todoN,'c-blue','📌')+KPI('今日记录',todayR.length,'c-teal','📝')+KPI('本周记录',weekR.length,'c-purple','📅')+KPI('逾期节点',overdue.length,'c-red','⚠️')}</div>
    ${card('ai','aibox','✨','AI智能工作指令',`<div class="ai-input"><textarea id="homeAIInput" rows="2" placeholder="告诉我你想做什么，例如：记录今天的新品进度、修改昨天的工作记录、生成本周周报……"></textarea><div class="ai-foot"><button class="primary small" id="homeAISend">发送</button><button class="small" data-nav="v22-aihome">AI助手对话</button><span class="badge info">本地规则引擎 · 真实执行</span><span class="muted" style="font-size:12px">关键信息缺失会追问，修改可撤销</span></div></div>`)}
    <div class="grid2">
      ${card('todo','','c-blue','📌 今日待办',C().todoList())}
      ${card('today','','c-teal','📝 今日工作记录',todayR.length?todayR.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join(''):empty('今天还没有工作记录，点右上"新增"或用快捷操作录入'))}
      ${card('week','','c-purple','📅 本周工作概览（'+fmt(ws)+' ~ '+fmt(we)+'）',
        weekR.length?Object.entries(weekR.reduce((m,x)=>{const k=x.project||'未关联';(m[k]=m[k]||[]).push(x);return m},{})).map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span class="muted">${v.length} 条</span></div>`).join(''):empty('本周暂无记录'))}
      ${card('projects','','c-blue','📁 进行中的新品项目',activeP.length?activeP.map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span class="muted">${esc(x.stage||'')} · ${esc(x.status||'')}</span></div>`).join(''):empty('暂无进行中项目'))}
      ${card('risk','','c-orange','⚠️ 项目风险提醒',overdue.length?overdue.map(x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b>${badge('逾期 '+fmt(x.due),'warn')}</div>`).join(''):openMs.filter(x=>x.due&&x.due<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)).map(x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b>${badge('临近 '+fmt(x.due),'warn')}</div>`).join('')||empty('暂无风险节点'))}
      ${card('achv','','c-green','🏆 待整理成果',`<p>简历重点标签记录 ${keyAchv.length} 条 · 成果卡 ${d.achievementCards.length} 张</p><div class="toolbar"><button class="small" data-nav="achievements">成果卡</button><button class="small" data-nav="v22-star">STAR提炼</button></div>`)}
      ${card('study','','c-purple','📚 学习计划',d.plans.filter(x=>x.status!=='完成').slice(0,5).map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span class="muted">${esc(x.due||'')}</span></div>`).join('')||empty('暂无进行中的学习计划'))}
      ${card('eng','','c-teal','🇬🇧 今日英语复习',`今日到期 ${dueVocab.length} 个词汇`+(dueVocab.length?`<div class="toolbar"><button class="small primary" data-nav="v22-flash">开始闪卡复习</button></div>`:'<div class="muted">今日无到期词汇，保持节奏 👍</div>'))}
    </div>
    ${card('recent','','c-blue','🕒 最近使用',(N().ui.recents||[]).slice(0,6).map(id=>`<button class="small" data-nav="${id}">${esc(N().labelOf(id))}</button>`).join('')||empty('暂无最近访问'))}
    <div class="card"><h3 class="sectiontitle">⚡ 快捷操作</h3><div class="toolbar">
      <button class="primary" data-action="new-record">＋ 工作记录</button><button data-action="new-project">＋ 项目</button>
      <button data-action="new-milestone">＋ 节点</button><button data-action="new-plan">＋ 学习计划</button>
      <button data-action="new-word">＋ 词汇</button><button data-nav="v22-quick">全部快捷操作</button></div></div>`;
  });

  R('v22-today-todo','工作台','今日待办',()=>{
    const d=db(),t=today();
    /* 今日待办：到期/逾期节点 + 今天新建的待办节点（AI 拆解写入的会立刻出现在这里） */
    const ms=d.milestones.filter(x=>x.status!=='已闭环'&&((!x.due||x.due<=t)||(x.createdAt||'').slice(0,10)===t)).map(x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b><span><span class="muted">${esc(x.projectName||'')}</span> ${x.due&&x.due<t?badge('逾期','warn'):(x.due&&x.due>t?badge('新建 · '+esc(x.due),''):badge('今日到期',''))} ${x.gap?badge(x.gap,'info'):''} <button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button></span></div>`).join('');
    const pl=d.plans.filter(x=>x.status!=='完成'&&(!x.due||x.due<=t)).map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span><button class="small" data-action="plan-done" data-id="${x.id}">完成</button></span></div>`).join('');
    const vw=d.vocab.filter(x=>x.next&&x.next<=t).slice(0,20).map(x=>`<div class="rowitem"><b>${esc(x.word)}</b><span><button class="small" data-action="word-review" data-id="${x.id}">复习</button></span></div>`).join('');
    return `${C().head('今日待办','到期与逾期的节点、学习计划、词汇复习')}
    <div class="card"><h3 class="sectiontitle">📁 节点待办</h3>${ms||empty('暂无到期节点')}</div>
    <div class="card"><h3 class="sectiontitle">📚 学习计划</h3>${pl||empty('暂无到期计划')}</div>
    <div class="card"><h3 class="sectiontitle">🇬🇧 词汇复习</h3>${vw||empty('暂无到期词汇')}<div class="toolbar"><button data-nav="v22-flash">进入闪卡</button></div></div>`;
  });

  R('v22-today','工作台','今日工作概览',()=>{
    const t=today(),rs=db().records.filter(x=>x.date===t);
    return `${C().head('今日工作概览','今天录入的记录与素材覆盖情况')}
    <div class="cards">${KPI('记录数',rs.length,'c-blue','📝')+KPI('含工作素材',rs.filter(x=>x.done).length,'c-teal','🧱')+KPI('含学习素材',rs.filter(x=>x.learn).length,'c-purple','📚')+KPI('含问题记录',rs.filter(x=>x.issue).length,'c-orange','⚠️')}</div>
    <div class="card"><h3 class="sectiontitle">今日记录</h3>${rs.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join('')||empty('今天还没有记录')}<div class="toolbar"><button class="primary" data-action="new-record">＋ 补录今日记录</button></div></div>`;
  });

  R('v22-week','工作台','本周工作概览',()=>{
    const ws=weekStart(),we=weekEnd(),rs=db().records.filter(x=>inRange(x.date,ws,we));
    const g=rs.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('本周工作概览',fmt(ws)+' ~ '+fmt(we)+' · '+rs.length+' 条记录')}
    <div class="card"><h3 class="sectiontitle">按项目分组</h3>${Object.entries(g).map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span class="muted">${v.length} 条 · ${v.filter(x=>x.done).length} 含完成情况</span></div>`).join('')||empty('本周暂无记录')}</div>
    <div class="card"><h3 class="sectiontitle">明细</h3>${rs.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-action="v22-week-draft">导出周报草稿(MD)</button><button data-nav="v22-weekly">正式周报（第2阶段）</button></div>`;
  });

  R('v22-projalert','工作台','项目进度提醒',()=>{
    const t=today(),ms=db().milestones.filter(x=>x.status!=='已闭环').sort((a,b)=>String(a.due||'~').localeCompare(String(b.due||'~')));
    const row=x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b><span>${esc(x.projectName||'')} ${x.due?(x.due<t?badge('逾期 '+fmt(x.due),'bad'):x.due<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)?badge(fmt(x.due),'warn'):badge(fmt(x.due))):badge('未设日期')} <button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button></span></div>`;
    return `${C().head('项目进度提醒','未闭环节点按到期日排序，逾期优先处理')}
    <div class="card"><h3 class="sectiontitle">🔴 已逾期</h3>${ms.filter(x=>x.due&&x.due<t).map(row).join('')||empty('无逾期节点')}</div>
    <div class="card"><h3 class="sectiontitle">🟠 7 天内到期</h3>${ms.filter(x=>x.due&&x.due>=t&&x.due<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)).map(row).join('')||empty('近期无到期')}</div>
    <div class="card"><h3 class="sectiontitle">📋 其余未闭环</h3>${ms.filter(x=>!x.due||x.due>new Date(Date.now()+7*864e5).toISOString().slice(0,10)).map(row).join('')||empty('全部闭环 🎉')}</div>`;
  });

  R('v22-studyalert','工作台','学习计划提醒',()=>{
    const t=today(),d=db();
    return `${C().head('学习计划提醒','学习计划与词汇复习的到期情况')}
    <div class="card"><h3 class="sectiontitle">📚 学习计划</h3>${d.plans.filter(x=>x.status!=='完成').sort((a,b)=>String(a.due||'~').localeCompare(String(b.due||'~'))).map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span>${x.due?(x.due<t?badge('逾期 '+fmt(x.due),'warn'):badge(fmt(x.due))):badge('未设')} <button class="small" data-action="plan-done" data-id="${x.id}">完成</button></span></div>`).join('')||empty('暂无进行中计划')}</div>
    <div class="card"><h3 class="sectiontitle">🇬🇧 词汇复习</h3><p>到期 ${d.vocab.filter(x=>x.next&&x.next<=t).length} / 总 ${d.vocab.length}</p><div class="toolbar"><button class="primary" data-nav="v22-flash">开始复习</button></div></div>`;
  });

  R('v22-quick','工作台','快捷操作',()=>`${C().head('快捷操作','高频动作直达，全部调用真实业务功能')}
    <div class="card"><h3 class="sectiontitle">📝 录入</h3><div class="toolbar">
      <button class="primary" data-action="new-record">＋ 工作记录</button><button data-action="new-project">＋ 项目</button>
      <button data-action="new-milestone">＋ 节点</button><button data-action="new-change">＋ 变更</button>
      <button data-action="new-plan">＋ 学习计划</button><button data-action="new-word">＋ 词汇</button></div></div>
    <div class="card"><h3 class="sectiontitle">💼 求职</h3><div class="toolbar">
      <button data-action="new-app">＋ 投递</button><button data-action="new-interview">＋ 面试</button>
      <button data-action="new-question">＋ 面试题</button><button data-action="new-review">＋ 复盘</button></div></div>
    <div class="card"><h3 class="sectiontitle">🧭 常用页面</h3><div class="toolbar">
      ${['v22-materials','records','projects','v22-daily','v22-weekly','v21backup','v22-theme','v22-navsettings','v22-sysinfo'].map(id=>`<button data-nav="${id}">${esc(N().labelOf(id))}</button>`).join('')}</div></div>`);

  /* ==================== 02 工作素材管理 ==================== */
  R('v22-materials','工作素材管理','个人素材数据库',()=>{
    const d=db(),rs=d.records;
    const days=[...new Set(rs.map(x=>x.date).filter(Boolean))].sort().reverse().slice(0,14);
    const cover=k=>rs.filter(x=>x[k]).length;
    return `${C().head('个人素材数据库','素材 = 工作记录中的完成情况/学习收获/问题处理三段结构')}
    <div class="cards">${KPI('记录总数',rs.length,'c-blue','🗂')+KPI('含工作素材',cover('done'),'c-teal','🧱')+KPI('含学习素材',cover('learn'),'c-purple','📚')+KPI('含问题素材',cover('issue'),'c-orange','⚠️')}</div>
    <div class="card"><h3 class="sectiontitle">近期素材日</h3>${days.map(dt=>{const list=rs.filter(x=>x.date===dt);return `<div class="rowitem"><b>${fmt(dt)}</b><span class="muted">${list.length} 条 · 工作${list.filter(x=>x.done).length}/学习${list.filter(x=>x.learn).length}/问题${list.filter(x=>x.issue).length}</span></div>`}).join('')||empty('暂无素材记录')}</div>
    <div class="toolbar"><button class="primary" data-action="new-record">＋ 每日素材录入</button><button data-nav="records">进入工作记录</button><button data-nav="attachments">附件库</button><button data-nav="tags">标签管理</button></div>
    ${ROADMAP(2,['自助思考·学习/工作/心得联动清单（三段式勾选填入）','日报生成（三段式）与周报生成（三部分）','按主题分类的联动模板管理与导入导出'])}`;
  });
  const recList=(title,list,field)=>`<div class="card"><h3 class="sectiontitle">${title}</h3>${list.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>${x[field]?`<p class="snippet">${esc(x[field])}</p>`:''}`).join('')||empty('暂无内容')}</div>`;
  R('v22-study-records','工作素材管理','学习记录',()=>{const rs=db().records.filter(x=>x.learn);return `${C().head('学习记录','来自工作记录中的"学习收获"字段')}${recList('按时间',rs.slice().reverse(),'learn')}`});
  R('v22-insights','工作素材管理','工作心得',()=>{
    const rs=db().records.filter(x=>x.learn),g=rs.reduce((m,x)=>{const k=x.project||'未关联';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('工作心得','按项目沉淀的心得与学习收获')}${Object.entries(g).map(([k,v])=>`<div class="card"><h3 class="sectiontitle">📁 ${esc(k)}</h3>${v.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b></div><p class="snippet">${esc(x.learn)}</p>`).join('')}</div>`).join('')||empty('暂无心得记录，录入工作记录时填写"学习收获"即可沉淀')}`;
  });
  R('v22-material-new','工作素材管理','每日素材录入',()=>`${C().head('每日素材录入','第 2 阶段实现')}${ROADMAP(2,['按 学习/工作/心得 三栏的每日素材录入','项目关联、标签、附件、公开/私密（默认私密）','与联动清单模板一键填入'])}`);
  R('v22-daily','工作素材管理','日报生成',()=>`${C().head('日报生成','第 2 阶段实现')}${ROADMAP(2,['选择日期 → 检查当日素材 → 三段式日报（完成情况/问题处理/明日计划）','生成、编辑、保存、复制、导出'])}`);
  R('v22-weekly','工作素材管理','周报生成',()=>`${C().head('周报生成','第 2 阶段实现')}${ROADMAP(2,['周份选择/上一周/下一周','"帮我找成果 / 帮我找问题"AI 辅助','三部分输出：个人成果 / 问题→原因→措施→状态 / 可分享小结','编辑、保存、复制、Word/PDF/PPT 导出'])}`);
  R('v22-recycle','工作素材管理','素材回收站',()=>`${C().head('素材回收站','第 3 阶段实现')}${ROADMAP(3,['软删除机制：删除进入回收站而非直接清除','回收站内恢复 / 彻底删除（二次确认）','与自然语言删除指令联动'])}`);

  /* ==================== 03 项目管理 ==================== */
  R('v22-npi','项目管理','新品NPI项目',()=>{
    const d=db(),ps=d.projects,open=ps.filter(x=>x.status!=='已完成');
    return `${C().head('新品NPI项目','进行中的新品项目与其节点缺口')}
    ${T(['项目','品牌/品类','阶段','开始','状态','未闭环节点'],open.map(x=>{const ms=d.milestones.filter(m=>m.projectName===x.name&&m.status!=='已闭环');return `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.brand||'')}${x.category?' · '+esc(x.category):''}</td><td>${esc(x.stage||'')}</td><td>${esc(x.start||'')}</td><td>${badge(x.status||'进行中')}</td><td>${ms.length?ms.length+' 个'+badge('缺口 '+ms.filter(m=>m.gap).length,'warn'):'—'}</td></tr>`}).join('')||`<tr><td colspan="6">${empty('暂无进行中项目')}</td></tr>`)}
    <div class="toolbar"><button class="primary" data-action="new-project">＋ 新建项目</button><button data-nav="projects">项目总览</button><button data-nav="v22-progress">进度跟踪</button></div>`;
  });
  R('v22-project-init','项目管理','项目立项信息',()=>{
    const ps=db().projects;
    return `${C().head('项目立项信息','项目档案中的立项要素一览')}
    ${T(['项目名称','品牌','品类','阶段','启动日期','状态','公开'],ps.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.brand||'')}</td><td>${esc(x.category||'')}</td><td>${esc(x.stage||'')}</td><td>${esc(x.start||'')}</td><td>${badge(x.status||'')}</td><td>${x.public?badge('公开','public'):badge('私密','private')}</td></tr>`).join('')||`<tr><td colspan="7">${empty('暂无项目')}</td></tr>`)}
    <div class="toolbar"><button class="primary" data-action="new-project">＋ 立项</button></div>`;
  });
  R('v22-stage','项目管理','项目阶段管理',()=>{
    const d=db(),ps=d.projects;
    return `${C().head('项目阶段管理','项目档案阶段 × 节点闭环情况')}
    ${ps.map(p=>{const ms=d.milestones.filter(m=>m.projectName===p.name),done=ms.filter(m=>m.status==='已闭环').length;
      return `<div class="card"><div class="recordtop"><h3>${esc(p.name)}</h3><span>${badge(p.stage||'未设阶段')} · ${done}/${ms.length} 闭环</span></div>
      <div class="bar"><span style="width:${ms.length?Math.round(done/ms.length*100):0}%"></span></div>
      <p class="muted">${ms.filter(m=>m.status!=='已闭环').map(m=>esc(m.title||m.model)).join(' · ')||'全部闭环 ✔'}</p></div>`}).join('')||empty('暂无项目')}`;
  });
  R('v22-exception','项目管理','项目异常管理',()=>{
    const d=db();
    const ms=d.milestones.filter(x=>x.gap&&x.status!=='已闭环'),rs=d.records.filter(x=>x.issue);
    return `${C().head('项目异常管理','未闭环缺口节点 + 含问题的记录（问题→措施→状态）')}
    <div class="card"><h3 class="sectiontitle">⚠️ 缺口未闭环节点</h3>${ms.map(x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b><span>${esc(x.projectName||'')} ${badge('缺口','warn')}</span></div><p class="snippet">缺口：${esc(x.gap)}${x.action?' → 措施：'+esc(x.action):''}</p>`).join('')||empty('暂无缺口节点')}</div>
    <div class="card"><h3 class="sectiontitle">🧾 问题记录</h3>${rs.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div><p class="snippet">${esc(x.issue)}</p>`).join('')||empty('暂无问题记录')}</div>`;
  });
  R('v22-projectfiles','项目管理','项目附件',()=>{
    const d=db(),g=d.attachments.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('项目附件','附件库按项目归组（元数据；本体存于 IndexedDB）')}
    ${Object.entries(g).map(([k,v])=>`<div class="card"><h3 class="sectiontitle">📁 ${esc(k)} · ${v.length}</h3>${v.map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span class="muted">${esc(x.type||'')} · ${((x.size||0)/1024).toFixed(1)}KB ${x.public?badge('公开','public'):badge('私密','private')}</span></div>`).join('')}</div>`).join('')||empty('附件库为空')}
    <div class="toolbar"><button class="primary" data-nav="attachments">进入附件库上传</button></div>`;
  });
  const RM5=(id,t,fs)=>R(id,'项目管理',t,()=>`${C().head(t,'第 5 阶段实现')}${ROADMAP(5,fs)}`);
  RM5('v22-pilot','试产准备管理',['试产准备检查表与责任项跟踪','与项目待办、物料齐套联动']);
  RM5('v22-materialready','物料齐套管理',['齐套率计算与缺口清单','与节点缺口字段联动']);
  RM5('v22-demand','需求与订单跟踪',['需求/订单台账与变更影响分析','与计划变更记录联动']);
  RM5('v22-retro','项目复盘',['项目复盘模板（结果/差距/经验）','沉淀为成果卡与SOP']);

  /* ==================== 04 成果与能力 ==================== */
  R('v22-gap','成果与能力管理','能力差距分析',()=>{
    const d=db(),skillNames=d.skills.map(x=>x.name||x.title||x.name);
    const planned=new Set(d.plans.filter(x=>x.status!=='完成').map(x=>x.skill||x.name));
    const gaps=d.skills.filter(x=>!planned.has(x.name||x.title));
    return `${C().head('能力差距分析','有能力项但没有进行中提升计划的方向')}
    <div class="card"><h3 class="sectiontitle">🎯 能力项 (${d.skills.length})</h3>${d.skills.map(x=>`<div class="rowitem"><b>${esc(x.name||x.title||'')}</b>${planned.has(x.name||x.title)?badge('提升中','public'):badge('无计划','warn')}</div>`).join('')||empty('暂无能力项')}</div>
    <div class="card"><h3 class="sectiontitle">⚠️ 建议补齐提升计划</h3>${gaps.map(x=>`<div class="rowitem"><b>${esc(x.name||x.title||'')}</b><button class="small" data-action="new-plan">＋ 计划</button></div>`).join('')||empty('所有能力均有进行中计划 ✔')}</div>`;
  });
  R('v22-sop','成果与能力管理','工作方法与SOP',()=>{
    const tpl=APP_CONFIG.templates,tags=db().tags;
    return `${C().head('工作方法与SOP','内置记录模板 = 标准工作法')}
    <div class="grid2">${Object.entries(tpl).map(([k,v])=>`<div class="card"><h3>${esc(k)}</h3><p class="snippet">${esc(v)}</p><div class="toolbar"><button class="small primary" data-action="new-record">按此模板记录</button></div></div>`).join('')}</div>
    <div class="card"><h3 class="sectiontitle">🏷 标签字典</h3><div class="toolbar">${tags.map(x=>badge(x.name)).join('')}</div></div>`;
  });
  R('v22-growth','成果与能力管理','个人成长档案',()=>{
    const d=db(),months=[...new Set([...d.records,...d.achievementCards].map(x=>(x.date||x.createdAt||'').slice(0,7)).filter(Boolean))].sort().reverse();
    return `${C().head('个人成长档案','按月回看记录与成果沉淀')}
    ${months.map(m=>{const r=d.records.filter(x=>(x.date||'').startsWith(m)),a=d.achievementCards.filter(x=>(x.createdAt||'').startsWith(m));
      return `<div class="card"><h3 class="sectiontitle">${m}</h3><p>记录 ${r.length} 条 · 成果卡 ${a.length} 张 · 学习收获 ${r.filter(x=>x.learn).length} 条</p>
      ${r.slice(0,3).map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join('')}</div>`}).join('')||empty('暂无数据')}`;
  });
  R('v22-star','成果与能力管理','STAR成果提炼',()=>`${C().head('STAR成果提炼','第 5 阶段实现')}${ROADMAP(5,['从工作记录/项目复盘半自动提炼 STAR（情境-任务-行动-结果）','人工确认后生成成果卡，不虚构量化数据'])}`);

  /* ==================== 05 求职与面试 ==================== */
  R('v22-companies','求职与面试管理','企业信息',()=>{
    const g=db().applications.reduce((m,x)=>{const k=x.company||'未知企业';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('企业信息','按投递记录聚合的企业视图')}
    <div class="grid2">${Object.entries(g).map(([k,v])=>`<div class="card"><h3>${esc(k)}</h3><p class="muted">投递 ${v.length} 个岗位 · 最新 ${fmt(v[0].date||'')}</p>${v.map(x=>`<div class="rowitem"><b>${esc(x.role||'')}</b><span>${badge(x.status||'')}</span></div>`).join('')}</div>`).join('')||empty('暂无投递记录')}</div>`;
  });
  R('v22-positions','求职与面试管理','岗位信息',()=>{
    const g=db().applications.reduce((m,x)=>{const k=x.role||'未记录岗位';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('岗位信息','按岗位聚合的投递情况')}
    <div class="grid2">${Object.entries(g).map(([k,v])=>`<div class="card"><h3>${esc(k)}</h3>${v.map(x=>`<div class="rowitem"><b>${esc(x.company||'')}</b><span>${badge(x.status||'')} ${esc(x.channel||'')}</span></div>`).join('')}</div>`).join('')||empty('暂无岗位记录')}</div>`;
  });
  R('v22-interviewcal','求职与面试管理','面试日历',()=>{
    const t=today(),iv=db().interviews.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    return `${C().head('面试日历','全部面试记录（默认私密）')}
    ${iv.map(x=>`<div class="card"><div class="recordtop"><h3>${fmt(x.date)} ${esc(x.company||'')} · ${esc(x.role||'')}</h3><span>${badge(x.type||'面试')}${badge(x.stage||'')}${x.date&&x.date>=t?badge('待进行','warn'):badge('已结束')}</span></div>
    <p class="muted">结果：${esc(x.result||'未记录')}</p>${x.jd?`<p class="snippet">JD：${esc(x.jd)}</p>`:''}</div>`).join('')||empty('暂无面试记录')}
    <div class="toolbar"><button class="primary" data-action="new-interview">＋ 登记面试</button></div>`;
  });
  const jobStatsBody=()=>{const d=db(),apps=d.applications,iv=d.interviews;
    const by=f=>{const m={};apps.forEach(x=>{const k=x[f]||'未记录';m[k]=(m[k]||0)+1});return Object.entries(m)};
    return `<div class="cards">${KPI('投递',apps.length,'c-blue','📮')+KPI('面试',iv.length,'c-purple','🤝')+KPI('简历重点成果',d.records.filter(x=>(x.tags||[]).includes('简历重点成果')).length,'c-green','🏆')+KPI('复盘',d.reviews.length,'c-teal','🔁')}</div>
    <div class="grid2"><div class="card"><h3 class="sectiontitle">投递状态</h3>${by('status').map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span>${badge(v+' 个')}</span></div>`).join('')||empty('暂无投递')}</div>
    <div class="card"><h3 class="sectiontitle">渠道分布</h3>${by('channel').map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span>${badge(v+' 个')}</span></div>`).join('')||empty('暂无数据')}</div></div>`};
  R('v22-jobstats','求职与面试管理','求职数据统计',()=>`${C().head('求职数据统计','投递/面试/复盘的真实计数')}${jobStatsBody()}`);
  R('v22-resume-versions','求职与面试管理','简历投递版本',()=>`${C().head('简历投递版本','第 5 阶段实现')}${ROADMAP(5,['记录每次投递使用的简历版本','版本对比与回滚（快照机制复用）'])}`);

  /* ==================== 06 英语学习 ==================== */
  R('v22-engdaily','英语学习中心','每日学习任务',()=>{
    const t=today(),due=db().vocab.filter(x=>x.next&&x.next<=t);
    return `${C().head('每日学习任务','今日到期的词汇复习任务')}
    <div class="cards">${KPI('今日到期',due.length,'c-teal','🇬🇧')+KPI('词汇总量',db().vocab.length,'c-blue','📖')+KPI('短文',db().essays.length,'c-purple','✍️')+KPI('口语记录',db().speaking.length,'c-orange','🎙')}</div>
    <div class="card"><h3 class="sectiontitle">今日复习清单</h3>${due.map(x=>`<div class="rowitem"><b>${esc(x.word)}</b><span class="muted">${esc((x.meaning||'').slice(0,40))}</span><button class="small" data-action="word-review" data-id="${x.id}">复习</button></div>`).join('')||empty('今日无到期词汇')}</div>
    <div class="toolbar"><button class="primary" data-nav="v22-flash">闪卡复习</button><button data-nav="v22-essays">场景短文</button></div>`;
  });
  R('v22-wordbook','英语学习中心','我的生词本',()=>{
    const d=db(),cats=[...new Set(d.vocab.map(x=>x.category).filter(Boolean))];
    return `${C().head('我的生词本','全部词汇（含状态与下次复习日期）')}
    <div class="card"><h3 class="sectiontitle">分类：${cats.map(c=>badge(c)).join('')||'未分类'}</h3>
    <div class="wordlist">${d.vocab.map(x=>`<div class="worditem"><b>${esc(x.word)}</b><div class="muted">${esc((x.meaning||'').slice(0,60))}</div><div>${badge(x.state||'未标记')}${x.next?badge('下次 '+fmt(x.next),'warn'):''}</div></div>`).join('')||empty('词库为空，可在词库页导入CSV')}</div></div>
    <div class="toolbar"><button class="primary" data-action="new-word">＋ 新词</button><button data-nav="v22-vocab">词库管理</button></div>`;
  });
  R('v22-wrongbook','英语学习中心','错词本',()=>{
    const d=db(),wrong=d.vocab.filter(x=>/错|易错/.test(String(x.state||'')));
    return `${C().head('错词本','复习中标记为"错/易错"的词汇（依赖复习操作写入状态）')}
    <div class="card">${wrong.map(x=>`<div class="worditem"><b>${esc(x.word)}</b><div class="muted">${esc((x.meaning||'').slice(0,60))}</div><button class="small" data-action="word-review" data-id="${x.id}">再复习</button></div>`).join('')||empty('暂无标记错词——复习时选择"记错"会自动进入这里')}</div>`;
  });
  R('v22-engretro','英语学习中心','口语复盘',()=>{
    const d=db();
    return `${C().head('口语复盘','口语记录与短文回顾')}
    <div class="card"><h3 class="sectiontitle">🎙 口语记录 (${d.speaking.length})</h3>${d.speaking.slice(0,10).map(x=>`<div class="rowitem"><b>${fmt(x.date||x.createdAt||'')}</b><span class="muted">${esc(String(x.text||x.note||'').slice(0,60))}</span></div>`).join('')||empty('暂无口语记录')}</div>
    <div class="card"><h3 class="sectiontitle">✍️ 场景短文 (${d.essays.length})</h3>${d.essays.slice(0,5).map(x=>`<div class="rowitem"><b>${esc(x.title||'')}</b><span class="muted">${fmt(x.date||'')}</span></div>`).join('')||empty('暂无短文')}</div>
    <div class="toolbar"><button data-nav="v22-speaking">去录音</button><button data-nav="v22-essays">看短文</button></div>`;
  });
  R('v22-engstats','英语学习中心','学习进度统计',()=>{
    const d=db(),t=today(),due=d.vocab.filter(x=>x.next&&x.next<=t);
    const cats={};d.vocab.forEach(x=>{const k=x.category||'未分类';cats[k]=(cats[k]||0)+1});
    return `${C().head('学习进度统计','词汇/短文/口语真实计数')}
    <div class="cards">${KPI('词汇',d.vocab.length,'c-teal','📖')+KPI('待复习',due.length,'c-orange','⏰')+KPI('短文',d.essays.length,'c-purple','✍️')+KPI('口语',d.speaking.length,'c-blue','🎙')}</div>
    <div class="card"><h3 class="sectiontitle">词库分类分布</h3>${Object.entries(cats).map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span>${badge(v+' 词')}</span></div>`).join('')||empty('词库为空')}</div>`;
  });

  /* ==================== 07 简历与个人档案 ==================== */
  const PROF=()=>settings('pmc_v22_profile',{name:'',role:'PMC 新品计划/生产物料计划',city:'',tel:'',email:'',summary:''});
  R('v22-profile','简历与个人档案','我的个人档案',()=>{
    const p=PROF();
    return `${C().head('我的个人档案','个人信息档案（本地存储，默认私密）')}
    <div class="card"><div class="formgrid">
      <div class="field"><label>姓名</label><input id="pf-name" value="${esc(p.name)}"></div>
      <div class="field"><label>职业方向</label><input id="pf-role" value="${esc(p.role)}"></div>
      <div class="field"><label>城市</label><input id="pf-city" value="${esc(p.city)}"></div>
      <div class="field"><label>电话</label><input id="pf-tel" value="${esc(p.tel)}"></div>
      <div class="field"><label>邮箱</label><input id="pf-email" value="${esc(p.email)}"></div>
      <div class="field full"><label>个人简介</label><textarea id="pf-summary">${esc(p.summary)}</textarea></div>
    </div><div class="toolbar"><button class="primary" data-action="v22-save-profile">保存档案</button></div>
    <p class="muted">⚠️ 本应用为本地静态系统，请勿在此存放密码等敏感信息。</p></div>`;
  });
  R('v22-resume-config','简历与个人档案','简历成果配置',()=>{
    const d=db();
    const pub=(t,flag)=>flag?badge('公开','public'):badge('私密','private');
    return `${C().head('简历成果配置','控制哪些内容进入简历/HR视图（默认全部私密）')}
    <div class="card"><h3 class="sectiontitle">公开记录 (${d.records.filter(x=>x.public).length}/${d.records.length})</h3>
    ${d.records.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><button class="small" data-action="toggle-public-record" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无记录')}</div>
    <div class="card"><h3 class="sectiontitle">公开项目 (${d.projects.filter(x=>x.public).length}/${d.projects.length})</h3>
    ${d.projects.map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><button class="small" data-action="toggle-project" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无项目')}</div>
    <div class="card"><h3 class="sectiontitle">成果卡 (${d.achievementCards.filter(x=>x.public).length}/${d.achievementCards.length})</h3>
    ${d.achievementCards.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><button class="small" data-action="v22-toggle-achv" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无成果卡')}</div>`;
  });
  R('v22-public','简历与个人档案','公开内容管理',()=>`${C().head('公开内容管理','对外公开内容的集中检查')}
    <div class="card"><h3 class="sectiontitle">公开范围检查</h3>
    ${[['工作记录',db().records],['项目',db().projects],['复盘',db().reviews],['附件',db().attachments],['成果卡',db().achievementCards]].map(([t,arr])=>`<div class="rowitem"><b>${t}</b><span>${badge('公开 '+arr.filter(x=>x.public).length,'public')} ${badge('私密 '+arr.filter(x=>!x.public).length,'private')}</span></div>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-nav="v22-resume-config">去配置</button><button data-nav="v22-privacy">隐私说明</button></div>
    <p class="muted">⚠️ 静态本地应用的"公开/私密"只是界面与导出隔离，不是加密；请勿公开敏感信息。</p>`);
  R('v22-hr','简历与个人档案','HR只读视图',()=>`${C().head('HR只读视图','以公开内容进入简历视图')}
    <div class="card"><p>点击下方按钮进入 HR 只读视图：仅显示标记为公开的记录、项目与复盘，其余模块不可访问。</p>
    <div class="toolbar"><button class="primary" data-action="v22-hr-view">进入 HR 视图</button></div>
    <p class="muted">提示：HR 视图为界面级筛选；分享前请先在"公开内容管理"核对内容。</p></div>`);
  R('v22-resume-export','简历与个人档案','简历导出',()=>`${C().head('简历导出','预览后打印/另存PDF')}
    <div class="card"><div class="toolbar">
    <button class="primary" data-nav="v22-resume-preview">打开简历预览</button>
    <button data-action="v22-print-resume">预览后打印/另存PDF</button></div>
    <p class="muted">浏览器打印对话框中选择"另存为 PDF"即可导出文件。简历包含当前公开素材。</p></div>`);
  R('v22-resume-versions2','简历与个人档案','简历版本管理',()=>`${C().head('简历版本管理','第 5 阶段实现')}${ROADMAP(5,['简历版本快照与对比','投递时关联版本（与求职模块联动）'])}`);

  /* ==================== 08 AI智能助手（第3/4阶段） ==================== */
  const AIRM=(id,t,phase,fs)=>R(id,'AI智能助手',t,()=>`${C().head(t,'第 ${phase} 阶段实现'.replace('${phase}',phase))}${ROADMAP(phase,fs)}`);
  R('v22-aihome','AI智能助手','AI助手首页',()=>`${C().head('AI智能助手','全局自然语言操作中心 · 第 3/4 阶段接入真实大模型')}
    <div class="card aibox"><h3 class="sectiontitle">✨ AI智能工作指令（设计预览，尚未生效）</h3>
    <div class="ai-input"><textarea rows="2" placeholder="告诉我你想做什么，例如：记录今天的新品进度、修改昨天的工作记录、生成本周周报……" disabled></textarea>
    <div class="ai-foot"><span class="badge warn">第 3 阶段上线</span><span class="badge">新增/查询/修改/删除/关联/撤销</span><span class="badge">低中高风险分级确认</span></div></div>
    <p class="muted">当前为界面设计预览，不产生任何模拟成功提示；接入后须真实调用业务功能并写入数据库。</p></div>
    ${ROADMAP(3,['意图识别 → 业务对象识别 → 数据查询 → 操作计划 → 结果预览 → 用户确认 → 执行 → 记录操作历史 → 可撤销','新增/修改/删除/查询/整理总结/项目操作/英语学习 七类指令','软删除入回收站、高风险二次确认'])}
    ${ROADMAP(4,['OpenAI-compatible 模型配置中心（多模型/测试连接/调用历史）','AI助手多轮对话与上下文引用','AI日报/周报/成果提炼/简历优化等业务AI功能'])}`);
  AIRM('v22-ai-daily','AI日报生成',3,['基于当日真实素材生成三段式日报草稿，人工确认后保存']);
  AIRM('v22-ai-weekly','AI周报生成',3,['汇总一周素材生成三部分周报，问题→原因→措施→状态']);
  AIRM('v22-ai-achv','AI成果提炼',3,['从记录中提炼可写入简历的成果候选（需人工核实）']);
  AIRM('v22-ai-issue','AI问题分析',3,['把异常记录整理成 问题/原因/措施/状态 结构']);
  AIRM('v22-ai-retro','AI项目复盘',3,['按项目生成复盘初稿']);
  AIRM('v22-ai-resume','AI简历优化',4,['连接模型后优化简历表达，保留人工修改权']);
  AIRM('v22-ai-interview','AI面试辅导',4,['基于面试问题库的模拟问答']);
  AIRM('v22-ai-english','AI英语学习',4,['A1 短文生成、PMC 场景翻译']);
  AIRM('v22-ai-history','AI对话历史',4,['对话记录保存、检索与转存为工作记录']);

  /* ==================== 09 数据中心 ==================== */
  const byMonth=(arr,f=x=>x.date)=>{const m={};arr.forEach(x=>{const k=(f(x)||'').slice(0,7);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort().reverse().slice(0,6)};
  const bar=(v,max)=>`<div class="bar"><span style="width:${max?Math.round(v/max*100):0}%"></span></div>`;
  R('v22-stats-work','数据中心','工作数据统计',()=>{const rs=db().records;const m=byMonth(rs);const max=Math.max(...m.map(x=>x[1]),1);
    return `${C().head('工作数据统计','按月/项目/标签的真实计数')}
    <div class="cards">${KPI('记录总数',rs.length,'c-blue','📝')+KPI('本月',rs.filter(x=>(x.date||'').slice(0,7)===today().slice(0,7)).length,'c-teal','📆')+KPI('问题记录',rs.filter(x=>x.issue).length,'c-orange','⚠️')+KPI('学习收获',rs.filter(x=>x.learn).length,'c-purple','📚')}</div>
    <div class="card"><h3 class="sectiontitle">近 6 个月记录量</h3>${m.map(([k,v])=>`<div class="rowitem"><b>${k}</b><span class="barwrap">${bar(v,max)} ${badge(v+' 条')}</span></div>`).join('')||empty('暂无记录')}</div>`});
  R('v22-stats-proj','数据中心','项目数据统计',()=>{const d=db();const ps=d.projects;const by=f=>{const m={};ps.forEach(x=>{const k=x[f]||'未记录';m[k]=(m[k]||0)+1});return Object.entries(m)};
    return `${C().head('项目数据统计','项目状态与阶段分布')}
    <div class="cards">${KPI('项目总数',ps.length,'c-blue','📁')+KPI('进行中',ps.filter(x=>x.status!=='已完成').length,'c-teal','🚀')+KPI('节点',d.milestones.length,'c-purple','📈')+KPI('未闭环',d.milestones.filter(x=>x.status!=='已闭环').length,'c-orange','⭕')}</div>
    <div class="grid2"><div class="card"><h3 class="sectiontitle">按状态</h3>${by('status').map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b>${badge(v+' 个')}</div>`).join('')||empty('暂无项目')}</div>
    <div class="card"><h3 class="sectiontitle">按阶段</h3>${by('stage').map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b>${badge(v+' 个')}</div>`).join('')||empty('暂无项目')}</div></div>`});
  R('v22-stats-npi','数据中心','新品进度分析',()=>{const d=db();
    return `${C().head('新品进度分析','各项目节点闭环率')}
    ${d.projects.map(p=>{const ms=d.milestones.filter(m=>m.projectName===p.name);const done=ms.filter(m=>m.status==='已闭环').length;const pct=ms.length?Math.round(done/ms.length*100):0;
    return `<div class="card"><div class="recordtop"><h3>${esc(p.name)}</h3><span>${badge(pct+'%')} ${badge(done+'/'+ms.length)}</span></div>${bar(pct,100)}<p class="muted">缺口节点 ${ms.filter(m=>m.gap&&m.status!=='已闭环').length} 个</p></div>`}).join('')||empty('暂无项目')}`});
  R('v22-stats-achv','数据中心','工作成果统计',()=>{const d=db();
    return `${C().head('工作成果统计','成果卡与重点标签的真实计数')}
    <div class="cards">${KPI('成果卡',d.achievementCards.length,'c-green','🏆')+KPI('重点标签记录',d.records.filter(x=>(x.tags||[]).includes('简历重点成果')).length,'c-teal','⭐')+KPI('公开记录',d.records.filter(x=>x.public).length,'c-blue','👁')+KPI('附件',d.attachments.length,'c-purple','📎')}</div>`});
  R('v22-stats-study','数据中心','学习数据分析',()=>`${C().head('学习数据分析','词汇与计划的真实计数')}${N().PAGES['v22-engstats'].render()}`);
  R('v22-stats-job','数据中心','求职数据统计',()=>`${C().head('求职数据统计','投递/面试/复盘的真实计数')}${jobStatsBody()}`);

  /* ==================== 10 系统设置 ==================== */
  R('v22-theme','系统设置','外观与主题',()=>{
    const T=window.PMCT,st=T.get(),cur=st.id,custom=st.custom||{};
    return `${C().head('外观与主题','7 套内置主题 + 自定义颜色 · CSS Variables 全局生效 · 保存后桌面/手机同步')}
    <div class="grid2">${Object.entries(T.THEMES).map(([id,t])=>`<div class="card theme-card ${id===cur?'selected':''}" data-action="v22-theme-select" data-id="${id}">
      <div class="theme-head"><b>${t.name}</b>${id===cur?badge('当前','public'):''}</div>
      <div class="dots">${['#2563eb','#7c3aed','#16a34a','#f59e0b','#dc2626','#0891b2'].map(c=>id==='auto'?`<span class="dot half"></span>`:`<span class="dot" style="background:${t.primary||'#2563eb'}"></span><span class="dot" style="background:${t.accent||'#7c3aed'}"></span><span class="dot" style="background:${t.ok||'#16a34a'}"></span>`).join('')}</div>
      <p class="muted">${id==='auto'?'按系统深浅色自动切换 business / dark':(t.dark?'暗色界面':'明亮界面')}</p></div>`).join('')}</div>
    <div class="card"><h3 class="sectiontitle">🎨 自定义</h3>
    <div class="formgrid">
      <div class="field"><label>主色调</label><input type="color" id="tc-primary" value="${custom.primary||'#2563eb'}"></div>
      <div class="field"><label>背景色</label><input type="color" id="tc-bg" value="${custom.bg||'#eef2f7'}"></div>
      <div class="field"><label>文字颜色</label><input type="color" id="tc-text" value="${custom.text||'#1e293b'}"></div>
    </div><div class="toolbar"><button class="primary" data-action="v22-theme-custom">应用自定义颜色</button>
    <button data-action="v22-theme-clearcustom">清除自定义</button><button data-action="v22-theme-reset">恢复默认</button></div>
    <p class="muted">设置即时保存于本地（localStorage），刷新后保留；同一浏览器桌面/手机端同步。</p></div>
    <div class="card"><h3 class="sectiontitle">主题说明</h3><p class="muted">主题切换会同步作用于：页面、卡片、按钮、导航栏、表格、弹窗与抽屉。功能色规范：蓝=操作/工作，紫=AI/学习，绿=完成/成功，橙=待办/提醒，红=异常/逾期，青=数据/统计。</p></div>`;
  });
  R('v22-navsettings','系统设置','导航栏设置',()=>{
    const ui=N().ui;
    const all=[];N().NAVTREE.forEach(g=>g.items.forEach(it=>all.push([it.id,it.t])));
    return `${C().head('导航栏设置','收藏、展开状态、最近访问管理')}
    <div class="card"><h3 class="sectiontitle">⭐ 常用菜单收藏（${ui.fav.length}）</h3>
    <div class="favgrid">${all.map(([id,t])=>`<label class="checkboxline"><input type="checkbox" ${ui.fav.includes(id)?'checked':''} data-favset="${id}"> ${esc(t)}</label>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-action="v22-nav-savefav">保存收藏</button></div></div>
    <div class="card"><h3 class="sectiontitle">🧭 导航状态</h3><div class="toolbar">
    <button data-action="v22-nav-expandall">全部展开</button><button data-action="v22-nav-collapseall">全部收起</button>
    <button data-action="v22-nav-clearrecents">清空最近访问</button><button data-action="v22-nav-reset">恢复默认导航</button></div>
    <p class="muted">菜单展开/收起、收藏、最近访问、上次页面均已自动记忆（本地存储）。</p></div>`;
  });
  R('v22-homelayout','系统设置','首页布局设置',()=>{
    const pref=HOMEPREF();
    const items=[['ai','AI智能输入框（第3阶段预览）'],['todo','今日待办'],['today','今日工作记录'],['week','本周工作概览'],['projects','进行中项目'],['risk','项目风险提醒'],['achv','待整理成果'],['study','学习计划'],['eng','今日英语复习'],['recent','最近使用']];
    return `${C().head('首页布局设置','控制工作台首页显示哪些卡片')}
    <div class="card"><div class="formgrid">${items.map(([k,t])=>`<label class="checkboxline"><input type="checkbox" ${pref[k]?'checked':''} data-homeset="${k}"> ${t}</label>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-action="v22-home-save">保存布局</button></div></div>`;
  });
  R('v22-storage','系统设置','数据存储设置',()=>{
    let total=0,rows='';for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i),v=(localStorage.getItem(k)||'').length;total+=v;rows+=`<div class="rowitem"><b>${esc(k)}</b><span>${badge((v/1024).toFixed(1)+' KB')}</span></div>`}
    return `${C().head('数据存储设置','本地存储用量一览（只读展示，不执行清理）')}
    <div class="cards">${KPI('LocalStorage 总量',(total/1024).toFixed(1)+'KB','c-teal','💾')+KPI('业务记录',db().records.length,'c-blue','📝')+KPI('操作历史',(db().opLog||[]).length,'c-orange','🧾')+KPI('回收站',(db().recycleBin||[]).length,'c-purple','🗑')}</div>
    ${total/1024>3800?`<div class="card"><div class="notice danger">⚠️ 本地存储接近浏览器上限（约 5MB）。建议先到「数据备份」导出完整备份，再精简操作历史或清理已导出的附件。</div></div>`:''}
    <div class="card"><h3 class="sectiontitle">存储键明细</h3>${rows}</div>
    <div class="toolbar"><button class="primary" data-nav="v21backup">完整备份（含附件）</button><button data-action="v22-checkidb">检查附件库 IndexedDB</button><button data-action="v22-trim-ops">精简操作历史</button></div>
    <p class="muted">数据保存在当前浏览器。清缓存/换设备会丢失，请定期导出完整备份。此处不提供任何一键清库操作。</p>`;
  });
  R('v22-privacy','系统设置','隐私与公开权限',()=>`${C().head('隐私与公开权限','隐私边界说明')}
    <div class="card"><ul>
    <li>求职、面试、英语等模块数据<b>默认私密</b>，不参与简历渲染。</li>
    <li>"公开/私密"是<b>界面与导出隔离</b>，静态本地应用无法提供真正的鉴权或加密。</li>
    <li>请勿在系统内存储密码、身份证明等敏感信息；完整备份文件请妥善保管。</li>
    <li>HR 只读视图仅筛选当时标记为公开的内容，分享前请在"公开内容管理"逐条核对。</li></ul>
    <div class="toolbar"><button class="primary" data-nav="v22-public">公开内容管理</button><button data-nav="v22-resume-config">简历成果配置</button></div></div>`);
  const BK=()=>settings('pmc_v22_backupcfg',{remind:7});
  R('v22-backupstrategy','系统设置','数据备份策略',()=>{
    const b=BK(),last=localStorage.getItem('pmc_v22_lastbackup')||'';
    return `${C().head('数据备份策略','备份提醒与最近备份时间')}
    <div class="card"><div class="field"><label>提醒周期（天）</label><input id="bk-remind" type="number" min="1" max="60" value="${b.remind}"></div>
    <div class="toolbar"><button class="primary" data-action="v22-bk-save">保存策略</button></div></div>
    <div class="card"><h3 class="sectiontitle">🕘 最近一次备份</h3><p>${last?esc(last):'<span class="muted">尚未在本机导出过备份</span>'}</p>
    ${last&&((Date.now()-new Date(last).getTime())/864e5>b.remind)?badge('已超过提醒周期，请尽快备份','warn'):badge('备份节奏正常','public')}</div>
    <div class="toolbar"><button class="primary" data-nav="v21backup">立即完整备份</button></div>`;
  });
  R('v22-sysinfo','系统设置','系统信息',()=>{
    const d=db();
    return `${C().head('系统信息','版本、模块与运行状态')}
    ${T(['项目','信息'],[
      `<tr><td>系统版本</td><td>PMC个人智能工作台 V2.2（第1阶段：审计/导航/UI/主题）</td></tr>`,
      `<tr><td>V1 核心（工作/项目/求职/英语/简历）</td><td>✅ 运行中 · localStorage 键 pmc_erp_v1 · 记录 ${d.records.length} 条</td></tr>`,
      `<tr><td>V2 内联层（附件库/成果卡）</td><td>✅ 运行中 · IndexedDB PMC_ERP_V2_Vault · 附件 ${d.attachments.length} · 成果卡 ${d.achievementCards.length}</td></tr>`,
      `<tr><td>V2.1 功能层（关联/快照恢复/完整备份/检查）</td><td>✅ 已在本阶段移植生效（原版为死代码，见 PROJECT_AUDIT.md）</td></tr>`,
      `<tr><td>V2.2 新功能</td><td>多级导航/主题系统已上线；素材库·日报周报=第2阶段；AI指令=第3/4阶段</td></tr>`,
      `<tr><td>浏览器</td><td>${esc(navigator.userAgent.slice(0,80))}…</td></tr>`,
      `<tr><td>主题引擎</td><td>✅ ${window.PMCT.get().id}（${window.PMCT.isDark()?'暗色':'明亮'}）</td></tr>`
    ].join(''))}
    <div class="toolbar"><button data-nav="v22-help">使用帮助</button></div>`;
  });
  R('v22-aiconfig','系统设置','AI模型配置',()=>`${C().head('AI模型配置','第 4 阶段实现')}${ROADMAP(4,['OpenAI-compatible 多模型配置：BaseURL/Key/Model/超时/Temperature','启用/停用/默认模型/测试连接/调用历史','密钥仅在本地保存并明示风险'])}`);
  R('v22-aiprompts','系统设置','AI提示词管理',()=>`${C().head('AI提示词管理','第 4 阶段实现')}${ROADMAP(4,['业务提示词模板库（日报/周报/成果/复盘/面试）','自定义编辑与版本管理'])}`);

  /* ---------- v22-help：菜单项 action 处理，无需页面 ---------- */
})();
