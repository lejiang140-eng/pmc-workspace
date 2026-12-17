/* ============================================================
 * PMC 个人智能工作台 V2.2 · 页面渲染层 (v22-pages.js)
 * 依赖：app.js(PMC_CORE) · v22-nav.js(PMCV22) · v22-theme.js(PMCT)
 * 原则：真实读取业务数据（db），不编造内容；未实现的功能
 *       以"阶段路线图"卡片如实标注（P2/P3/P4/P5），不用模拟成功提示。
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22;
  const I=window.PMCICONS||{};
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
  const empty=(t,sub)=>`<div class="empty"><b>${t}</b>${sub?`<span>${sub}</span>`:''}</div>`;
  const T=(head,rows)=>`<div class="card"><div class="tablewrap keep"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
  const settings=(key,def)=>{try{const v=JSON.parse(localStorage.getItem(key)||'null');return v??def}catch{return def}};
  const setSettings=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v))}catch{}};

  /* ==================== 01 工作台 ==================== */
  /* 首页板块清单：键必须与 v24-home.js 的 LAYOUT_BLOCKS 完全一致（P1-1 起由单一清单驱动开关+排序） */
  /* 首页板块清单：键必须与 v24-home.js 的 LAYOUT_BLOCKS 完全一致（S1 起收敛为 6 块，
     旧 12 键在 v24-home.js 内按 LEGMAP 自动迁移，这里的旧键仅用于兼容已存偏好） */
  const HOME_BLOCKS=[['kpi','今日概览（4 指标）'],['focus','今日任务（桌面 5 条 / 手机 4 条）'],['ai','智能问答'],
    ['week','本周节奏'],['proj','项目进度（手机显示「最近项目」）'],['feed','近期动态与风险']];
  const HOME_KEYS=HOME_BLOCKS.map(x=>x[0]);
  try{window.PMC_HOME_ORDER=HOME_KEYS.slice()}catch(e){}
  const homePrefRaw=()=>{try{const v=JSON.parse(localStorage.getItem('pmc_v22_home')||'{}');return (v&&typeof v==='object')?v:{}}catch(e){return{}}};
  const homeOrderNow=()=>{const p=homePrefRaw();const out=[];
    (Array.isArray(p.order)?p.order:[]).forEach(k=>{if(HOME_KEYS.indexOf(k)>=0&&out.indexOf(k)<0)out.push(k)});
    HOME_KEYS.forEach(k=>{if(out.indexOf(k)<0)out.push(k)});return out};
  const HOMEPREF=()=>{const p=homePrefRaw();const o={};HOME_KEYS.forEach(k=>{o[k]=p[k]===undefined?1:(p[k]?1:0)});o.order=homeOrderNow();return o};
  /* 周记录目标：与 v24-home.js weekGoal() 同一读取口径（数字或 {goal:n} 旧写法，脏值回落 12） */
  const weekGoalNow=()=>{let n=NaN;
    try{const raw=localStorage.getItem('pmc_v23_week_goal');n=Number(raw);
      if(!isFinite(n)||n<=0){const o=JSON.parse(raw||'null');if(o&&typeof o==='object')n=Number(o.goal??o.value??o.n)}}catch(e){}
    if(!isFinite(n)||n<=0)n=12;return Math.min(200,Math.round(n))};
  /* 称呼：空值不显示，只在问候语后追加 */
  const homeCall=()=>{const p=homePrefRaw();return String(p.call||'').trim().slice(0,12)};

  R('v22-today-todo','工作台','今日待办',()=>{
    const d=db(),t=today();
    /* 今日待办：到期/逾期节点 + 今天新建的待办节点（AI 拆解写入的会立刻出现在这里） */
    const ms=d.milestones.filter(x=>x.status!=='已闭环'&&((!x.due||x.due<=t)||(x.createdAt||'').slice(0,10)===t)).map(x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b><span><span class="muted">${esc(x.projectName||'')}</span> ${x.due&&x.due<t?badge('逾期','warn'):(x.due&&x.due>t?badge('新建 · '+esc(x.due),''):badge('今日到期',''))} ${x.gap?badge(x.gap,'info'):''} <button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button></span></div>`).join('');
    const pl=d.plans.filter(x=>x.status!=='完成'&&(!x.due||x.due<=t)).map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><span><button class="small" data-action="plan-done" data-id="${x.id}">完成</button></span></div>`).join('');
    const vw=d.vocab.filter(x=>x.next&&x.next<=t).slice(0,20).map(x=>`<div class="rowitem"><b>${esc(x.word)}</b><span><button class="small" data-action="word-review" data-id="${x.id}">复习</button></span></div>`).join('');
    return `${C().head('今日待办','到期与逾期的节点、学习计划、词汇复习')}
    ${(window.PMC_P3&&PMC_P3.panel)?PMC_P3.panel():''}
    <div class="card"><h3 class="sectiontitle">${I.folder||''} 节点待办</h3>${ms||empty('暂无到期节点','节点到期或新建后会自动排到这里。')}</div>
    <div class="card"><h3 class="sectiontitle">${I.books||''} 学习计划</h3>${pl||empty('暂无到期计划','在「能力档案 · 学习计划」新建一条并设截止日。')}</div>
    <div class="card"><h3 class="sectiontitle">${I.globe||''} 词汇复习</h3>${vw||empty('暂无到期词汇','到「英语中心 · 词库」导入 CSV，或先手动加几个词。')}<div class="toolbar"><button data-nav="v22-flash">进入闪卡</button></div></div>`;
  });

  R('v22-today','工作台','今日工作概览',()=>{
    const t=today(),rs=db().records.filter(x=>x.date===t);
    return `${C().head('今日工作概览','今天录入的记录与素材覆盖情况')}
    <div class="cards">${KPI('记录数',rs.length,'c-blue',I.note||'')+KPI('含工作素材',rs.filter(x=>x.done).length,'c-teal',I.inbox||'')+KPI('含学习素材',rs.filter(x=>x.learn).length,'c-purple',I.books||'')+KPI('含问题记录',rs.filter(x=>x.issue).length,'c-orange','⚠️')}</div>
    <div class="card"><h3 class="sectiontitle">今日记录</h3>${rs.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join('')||empty('今天还没有记录','点下方「＋ 补录今日记录」写入第一条。')}<div class="toolbar"><button class="primary" data-action="new-record">＋ 补录今日记录</button></div></div>`;
  });

  R('v22-week','工作台','本周工作概览',()=>{
    const ws=weekStart(),we=weekEnd(),rs=db().records.filter(x=>inRange(x.date,ws,we));
    const g=rs.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('本周工作概览',fmt(ws)+' ~ '+fmt(we)+' · '+rs.length+' 条记录')}
    <div class="card"><h3 class="sectiontitle">按项目分组</h3>${Object.entries(g).map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span class="muted">${v.length} 条 · ${v.filter(x=>x.done).length} 含完成情况</span></div>`).join('')||empty('本周暂无记录','本周记上两条后，这里会按项目分组统计。')}</div>
    <div class="card"><h3 class="sectiontitle">明细</h3>${rs.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-action="v22-week-draft">导出周报草稿(MD)</button><button data-nav="v22-weekly">正式周报</button></div>`;
  });

  R('v22-projalert','工作台','项目进度提醒',()=>{
    const t=today(),ms=db().milestones.filter(x=>x.status!=='已闭环').sort((a,b)=>String(a.due||'~').localeCompare(String(b.due||'~')));
    const row=x=>`<div class="rowitem"><b>${esc(x.title||x.model)}</b><span>${esc(x.projectName||'')} ${x.due?(x.due<t?badge('逾期 '+fmt(x.due),'bad'):x.due<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)?badge(fmt(x.due),'warn'):badge(fmt(x.due))):badge('未设日期')} ${(window.PMC_P4?PMC_P4.nodeBadge(x):'')} <button class="small" data-action="close-milestone" data-id="${x.id}">闭环</button></span>${(window.PMC_P4&&PMC_P4.reasonOf(x))?`<div class="muted" style="font-size:12px">${PMC_P4.reasonOf(x)}</div>`:''}</div>`;
    return `${C().head('项目进度提醒','未闭环节点按到期日排序，逾期优先处理')}
    <div class="card"><h3 class="sectiontitle">🔴 已逾期</h3>${ms.filter(x=>x.due&&x.due<t).map(row).join('')||empty('无逾期节点','新建节点时填截止日，逾期会自动落到这一栏。')}</div>
    <div class="card"><h3 class="sectiontitle">🟠 7 天内到期</h3>${ms.filter(x=>x.due&&x.due>=t&&x.due<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)).map(row).join('')||empty('近期无到期','未来 7 天没有截止节点；到期前后会在这里提示。')}</div>
    <div class="card"><h3 class="sectiontitle">${I.clipboard||''} 其余未闭环</h3>${ms.filter(x=>!x.due||x.due>new Date(Date.now()+7*864e5).toISOString().slice(0,10)).map(row).join('')||empty('全部闭环 🎉','当前所有节点都已闭环，没有挂起项。')}</div>`;
  });

  R('v22-quick','工作台','快捷操作',()=>{const ds=db();
    const qeProjs=[...new Set((ds.projects||[]).map(p=>String(p.name||'').trim()).filter(Boolean))].slice(0,60);
    const qeRecs=(ds.records||[]).slice(0,3);
    return `${C().head('快捷操作','高频动作直达，全部调用真实业务功能')}
    <div class="card" id="v22QuickEntry"><h3 class="sectiontitle">${I.zap||''} 随手记一条（不弹窗）</h3>
      <p class="muted">写一句话点「记下」即入库：日期默认今天，标题必填；例「T5 挂柜样机节点确认」。完成情况、心得等可之后到「工作记录」补充。</p>
      <div class="qe-row">
        <input id="qeTitle" maxlength="80" autocomplete="off" placeholder="一句话：今天推进了什么？">
        <input id="qeProject" list="qeProjList" autocomplete="off" placeholder="关联项目（可留空）">
        <input id="qeTags" autocomplete="off" placeholder="标签，逗号分隔（可留空）">
        <button class="primary" data-action="v22-qe-save">记下 ↵</button>
      </div>
      <datalist id="qeProjList">${qeProjs.map(p=>`<option value="${esc(p)}"></option>`).join('')}</datalist>
      <div class="qe-recent" id="qeRecent">${qeRecs.length?`<div class="muted">最近记下</div>`+qeRecs.map(r=>`<div class="qe-item"><b>${esc(fmt(r.date))} ${esc(r.title)}</b>${r.project?` <span class="muted">· ${esc(r.project)}</span>`:''}<button class="small" data-action="view-record" data-id="${esc(r.id)}">打开</button></div>`).join(''):`<div class="muted">还没有记录，写下第一条吧。</div>`}</div>
    </div>
    <div class="card"><h3 class="sectiontitle">${I.note||''} 录入</h3><div class="toolbar">
      <button class="primary" data-action="new-record">＋ 工作记录</button><button data-action="new-project">＋ 项目</button>
      <button data-action="new-milestone">＋ 节点</button><button data-action="new-change">＋ 变更</button>
      <button data-action="new-plan">＋ 学习计划</button><button data-action="new-word">＋ 词汇</button></div></div>
    <div class="card"><h3 class="sectiontitle">${I.briefcase||''} 求职</h3><div class="toolbar">
      <button data-action="new-app">＋ 投递</button><button data-action="new-interview">＋ 面试</button>
      <button data-action="new-question">＋ 面试题</button><button data-action="new-review">＋ 复盘</button></div></div>
    <div class="card"><h3 class="sectiontitle">${I.target||''} 常用页面</h3><div class="toolbar">
      ${['records','projects','v22-daily','v22-weekly','v21backup','v22-theme','v22-navsettings','v22-sysinfo'].map(id=>`<button data-nav="${id}">${esc(N().labelOf(id))}</button>`).join('')}</div></div>`});

  /* ==================== 02 工作素材管理 ==================== */
const recList=(title,list,field)=>`<div class="card"><h3 class="sectiontitle">${title}</h3>${list.map(x=>`<div class="rowitem"><b>${fmt(x.date)} ${esc(x.title)}</b><span class="muted">${esc(x.project||'')}</span></div>${x[field]?`<p class="snippet">${esc(x[field])}</p>`:''}`).join('')||empty('暂无内容','先在对应页面记一条，这里会自动汇总。')}</div>`;

  /* ==================== 03 项目管理 ==================== */
  R('v22-exception','项目管理','项目异常管理',()=>{
    return `${C().head('项目异常管理','四层结构：事实 / 用户原因 / 措施 / 待验证；关闭条件逐项检查，分析只读')}
    ${(window.PMC_P4&&PMC_P4.exceptionHTML)?PMC_P4.exceptionHTML():''}`;
  });

  /* ==================== 04 成果与能力 ==================== */
  /* ==================== 05 求职与面试 ==================== */
  R('v22-companies','求职与面试管理','企业信息',()=>{
    const g=db().applications.reduce((m,x)=>{const k=x.company||'未知企业';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('企业信息','按投递记录聚合的企业视图')}
    <div class="grid2">${Object.entries(g).map(([k,v])=>`<div class="card"><h3>${esc(k)}</h3><p class="muted">投递 ${v.length} 个岗位 · 最新 ${fmt(v[0].date||'')}</p>${v.map(x=>`<div class="rowitem"><b>${esc(x.role||'')}</b><span>${badge(x.status||'')}</span></div>`).join('')}</div>`).join('')||empty('暂无投递记录','在「求职管理」新建一条投递，写清岗位、渠道与状态。')}</div>`;
  });
  R('v22-positions','求职与面试管理','岗位信息',()=>{
    const g=db().applications.reduce((m,x)=>{const k=x.role||'未记录岗位';(m[k]=m[k]||[]).push(x);return m},{});
    return `${C().head('岗位信息','按岗位聚合的投递情况')}
    <div class="grid2">${Object.entries(g).map(([k,v])=>`<div class="card"><h3>${esc(k)}</h3>${v.map(x=>`<div class="rowitem"><b>${esc(x.company||'')}</b><span>${badge(x.status||'')} ${esc(x.channel||'')}</span></div>`).join('')}</div>`).join('')||empty('暂无岗位记录','在「招聘台账」新建岗位，写清公司、岗位与状态。')}</div>`;
  });
  R('v22-interviewcal','求职与面试管理','面试日历',()=>{
    const t=today(),iv=db().interviews.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    return `${C().head('面试日历','全部面试记录（默认私密）')}
    ${iv.map(x=>`<div class="card"><div class="recordtop"><h3>${fmt(x.date)} ${esc(x.company||'')} · ${esc(x.role||'')}</h3><span>${badge(x.type||'面试')}${badge(x.stage||'')}${x.date&&x.date>=t?badge('待进行','warn'):badge('已结束')}</span></div>
    <p class="muted">结果：${esc(x.result||'未记录')}</p>${x.jd?`<p class="snippet">JD：${esc(x.jd)}</p>`:''}</div>`).join('')||empty('暂无面试记录','每场面试结束就补一条，写清轮次、问题与结果。')}
    <div class="toolbar"><button class="primary" data-action="new-interview">＋ 登记面试</button></div>`;
  });

  /* ==================== 06 英语学习 ==================== */
  R('v22-engdaily','英语学习中心','每日学习任务',()=>{
    const t=today(),due=db().vocab.filter(x=>x.next&&x.next<=t);
    return `${C().head('每日学习任务','今日到期的词汇复习任务')}
    <div class="cards">${KPI('今日到期',due.length,'c-teal',I.globe||'')+KPI('词汇总量',db().vocab.length,'c-blue',I.book||'')+KPI('短文',db().essays.length,'c-purple',I.edit||'')+KPI('口语记录',db().speaking.length,'c-orange',I.mic||'')}</div>
    <div class="card"><h3 class="sectiontitle">今日复习清单</h3>${due.map(x=>`<div class="rowitem"><b>${esc(x.word)}</b><span class="muted">${esc((x.meaning||'').slice(0,40))}</span><button class="small" data-action="word-review" data-id="${x.id}">复习</button></div>`).join('')||empty('今日无到期词汇','词库里排到期的词才会出现在这张清单。')}</div>
    <div class="toolbar"><button class="primary" data-nav="v22-flash">闪卡复习</button><button data-nav="v22-essays">场景短文</button></div>`;
  });
  R('v22-wordbook','英语学习中心','我的生词本',()=>{
    const d=db(),cats=[...new Set(d.vocab.map(x=>x.category).filter(Boolean))];
    return `${C().head('我的生词本','全部词汇（含状态与下次复习日期）')}
    <div class="card"><h3 class="sectiontitle">分类：${cats.map(c=>badge(c)).join('')||'未分类'}</h3>
    <div class="wordlist">${d.vocab.map(x=>`<div class="worditem"><b>${esc(x.word)}</b><div class="muted">${esc((x.meaning||'').slice(0,60))}</div><div>${badge(x.state||'未标记')}${x.next?badge('下次 '+fmt(x.next),'warn'):''}</div></div>`).join('')||empty('词库还是空的','到词库页导入 CSV，或先手动加几个词。')}</div></div>
    <div class="toolbar"><button class="primary" data-action="new-word">＋ 新词</button><button data-nav="v22-vocab">词库管理</button></div>`;
  });
R('v22-engretro','英语学习中心','口语复盘',()=>{
    const d=db();
    return `${C().head('口语复盘','口语记录与短文回顾')}
    <div class="card"><h3 class="sectiontitle">${I.mic||''} 口语记录 (${d.speaking.length})</h3>${d.speaking.slice(0,10).map(x=>`<div class="rowitem"><b>${fmt(x.date||x.createdAt||'')}</b><span class="muted">${esc(String(x.text||x.note||'').slice(0,60))}</span></div>`).join('')||empty('暂无口语记录','点「＋ 新口语练习」录一条，按日期归档。')}</div>
    <div class="card"><h3 class="sectiontitle">${I.edit||''} 场景短文 (${d.essays.length})</h3>${d.essays.slice(0,5).map(x=>`<div class="rowitem"><b>${esc(x.title||'')}</b><span class="muted">${fmt(x.date||'')}</span></div>`).join('')||empty('暂无短文','点「＋ 生成短文」或收藏一篇，这里会列出来。')}</div>
    <div class="toolbar"><button data-nav="v22-speaking">去录音</button><button data-nav="v22-essays">看短文</button></div>`;
  });
  R('v22-engstats','英语学习中心','学习进度统计',()=>{
    const d=db(),t=today(),due=d.vocab.filter(x=>x.next&&x.next<=t);
    const cats={};d.vocab.forEach(x=>{const k=x.category||'未分类';cats[k]=(cats[k]||0)+1});
    return `${C().head('学习进度统计','词汇/短文/口语真实计数')}
    <div class="cards">${KPI('词汇',d.vocab.length,'c-teal',I.book||'')+KPI('待复习',due.length,'c-orange',I.clock||'')+KPI('短文',d.essays.length,'c-purple',I.edit||'')+KPI('口语',d.speaking.length,'c-blue',I.mic||'')}</div>
    <div class="card"><h3 class="sectiontitle">词库分类分布</h3>${Object.entries(cats).map(([k,v])=>`<div class="rowitem"><b>${esc(k)}</b><span>${badge(v+' 词')}</span></div>`).join('')||empty('词库为空','先导词或手动加词，这里会按分类统计。')}</div>`;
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
    ${d.records.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><button class="small" data-action="toggle-public-record" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无记录','在「工作记录」写一条，再回来决定公开还是私密。')}</div>
    <div class="card"><h3 class="sectiontitle">公开项目 (${d.projects.filter(x=>x.public).length}/${d.projects.length})</h3>
    ${d.projects.map(x=>`<div class="rowitem"><b>${esc(x.name)}</b><button class="small" data-action="toggle-project" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无项目','在「项目总览」建档后，这里可逐个切换公开状态。')}</div>
    <div class="card"><h3 class="sectiontitle">成果卡 (${d.achievementCards.filter(x=>x.public).length}/${d.achievementCards.length})</h3>
    ${d.achievementCards.map(x=>`<div class="rowitem"><b>${esc(x.title)}</b><button class="small" data-action="v22-toggle-achv" data-id="${x.id}">${x.public?'设为私密':'设为公开'}</button></div>`).join('')||empty('暂无成果卡','先在「成果卡」建一张，或从工作记录转卡。')}</div>`;
  });
  R('v22-public','简历与个人档案','公开内容管理',()=>`${C().head('公开内容管理','对外公开内容的集中检查')}
    <div class="card"><h3 class="sectiontitle">公开范围检查</h3>
    ${[['工作记录',db().records],['项目',db().projects],['复盘',db().reviews],['附件',db().attachments],['成果卡',db().achievementCards]].map(([t,arr])=>`<div class="rowitem"><b>${t}</b><span>${badge('公开 '+arr.filter(x=>x.public).length,'public')} ${badge('私密 '+arr.filter(x=>!x.public).length,'private')}</span></div>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-nav="v22-resume-config">去配置</button><button data-nav="v22-privacy">隐私说明</button></div>
    <p class="muted">⚠️ 静态本地应用的"公开/私密"只是界面与导出隔离，不是加密；请勿公开敏感信息。</p>`);
  R('v22-resume-export','简历与个人档案','简历导出',()=>`${C().head('简历导出','预览后打印/另存PDF')}
    <div class="card"><div class="toolbar">
    <button class="primary" data-nav="v22-resume-preview">打开简历预览</button>
    <button data-action="v22-print-resume">预览后打印/另存PDF</button></div>
    <p class="muted">浏览器打印对话框中选择"另存为 PDF"即可导出文件。简历包含当前公开素材。</p></div>`);

  /* ==================== 08 AI智能助手（第3/4阶段） ==================== */
  const AIRM=(id,t,phase,fs)=>R(id,'AI智能助手',t,()=>`${C().head(t,'第 ${phase} 阶段实现'.replace('${phase}',phase))}${ROADMAP(phase,fs)}`);
AIRM('v22-ai-daily','AI日报生成',3,['基于当日真实素材生成三段式日报草稿，人工确认后保存']);
  AIRM('v22-ai-weekly','AI周报生成',3,['汇总一周素材生成三部分周报，问题→原因→措施→状态']);
  AIRM('v22-ai-achv','AI成果提炼',3,['从记录中提炼可写入简历的成果候选（需人工核实）']);
  AIRM('v22-ai-issue','AI问题分析',3,['把异常记录整理成 问题/原因/措施/状态 结构']);
  AIRM('v22-ai-retro','AI项目复盘',3,['按项目生成复盘初稿']);
  AIRM('v22-ai-resume','AI简历优化',4,['连接模型后优化简历表达，保留人工修改权']);
  AIRM('v22-ai-interview','AI面试辅导',4,['基于面试问题库的模拟问答']);
  AIRM('v22-ai-english','AI英语学习',4,['A1 短文生成、PMC 场景翻译']);

  /* ==================== 09 数据中心 ==================== */
  const byMonth=(arr,f=x=>x.date)=>{const m={};arr.forEach(x=>{const k=(f(x)||'').slice(0,7);if(k)m[k]=(m[k]||0)+1});return Object.entries(m).sort().reverse().slice(0,6)};
  const bar=(v,max)=>`<div class="bar"><span style="width:${max?Math.round(v/max*100):0}%"></span></div>`;
  R('v22-stats-work','数据中心','工作数据统计',()=>{const rs=db().records;const m=byMonth(rs);const max=Math.max(...m.map(x=>x[1]),1);
    return `${C().head('工作数据统计','按月/项目/标签的真实计数')}
    <div class="cards">${KPI('记录总数',rs.length,'c-blue',I.note||'')+KPI('本月',rs.filter(x=>(x.date||'').slice(0,7)===today().slice(0,7)).length,'c-teal',I.calendar||'')+KPI('问题记录',rs.filter(x=>x.issue).length,'c-orange','⚠️')+KPI('学习收获',rs.filter(x=>x.learn).length,'c-purple',I.books||'')}</div>
    <div class="card"><h3 class="sectiontitle">近 6 个月记录量</h3>${m.map(([k,v])=>`<div class="rowitem"><b>${k}</b><span class="barwrap">${bar(v,max)} ${badge(v+' 条')}</span></div>`).join('')||empty('暂无记录','攒够几条记录后，这里会按月份统计。')}</div>`});
  R('v22-stats-achv','数据中心','工作成果统计',()=>{const d=db();
    return `${C().head('工作成果统计','成果卡与重点标签的真实计数')}
    <div class="cards">${KPI('成果卡',d.achievementCards.length,'c-green',I.trophy)+KPI('重点标签记录',d.records.filter(x=>(x.tags||[]).includes('简历重点成果')).length,'c-teal',I.star)+KPI('公开记录',d.records.filter(x=>x.public).length,'c-blue',I.eye)+KPI('附件',d.attachments.length,'c-purple',I.attach)}</div>`});

  /* ==================== 10 系统设置 ==================== */
  R('v22-theme','系统设置','外观与主题',()=>{
    const T=window.PMCT,st=T.get(),cur=st.id,custom=st.custom||{};
    return `${C().head('外观与主题','7 套内置主题 + 自定义颜色 · CSS Variables 全局生效 · 保存后桌面/手机同步')}
    <div class="grid2">${Object.entries(T.THEMES).map(([id,t])=>`<div class="card theme-card ${id===cur?'selected':''}" data-action="v22-theme-select" data-id="${id}">
      <div class="theme-head"><b>${t.name}</b>${id===cur?badge('当前','public'):''}</div>
      <div class="dots">${['#2563eb','#7c3aed','#16a34a','#f59e0b','#dc2626','#0891b2'].map(c=>id==='auto'?`<span class="dot half"></span>`:`<span class="dot" style="background:${t.primary||'#2563eb'}"></span><span class="dot" style="background:${t.accent||'#7c3aed'}"></span><span class="dot" style="background:${t.ok||'#16a34a'}"></span>`).join('')}</div>
      <p class="muted">${id==='auto'?'按系统深浅色自动切换 business / dark':(t.dark?'暗色界面':'明亮界面')}</p></div>`).join('')}</div>
    <div class="card"><h3 class="sectiontitle">${I.palette||''} 自定义</h3>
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
    <div class="card"><h3 class="sectiontitle">${I.bookmark||''} 常用菜单收藏（${ui.fav.length}）</h3>
    <div class="favgrid">${all.map(([id,t])=>`<label class="checkboxline"><input type="checkbox" ${ui.fav.includes(id)?'checked':''} data-favset="${id}"> ${esc(t)}</label>`).join('')}</div>
    <div class="toolbar"><button class="primary" data-action="v22-nav-savefav">保存收藏</button></div></div>
    <div class="card"><h3 class="sectiontitle">${I.target||''} 导航状态</h3><div class="toolbar">
    <button data-action="v22-nav-expandall">全部展开</button><button data-action="v22-nav-collapseall">全部收起</button>
    <button data-action="v22-nav-clearrecents">清空最近访问</button><button data-action="v22-nav-reset">恢复默认导航</button></div>
    <p class="muted">菜单展开/收起、收藏、最近访问、上次页面均已自动记忆（本地存储）。</p></div>`;
  });
  R('v22-homelayout','系统设置','首页布局设置',()=>{
    const pref=HOMEPREF(),order=pref.order,label={};HOME_BLOCKS.forEach(([k,t])=>label[k]=t);
    return `${C().head('首页布局设置','勾选要显示的板块，用 ↑↓ 调整先后顺序；保存后首页立即生效')}
    <div class="card">
      <h3 class="sectiontitle">个性化</h3>
      <div class="field" style="margin:0 0 16px"><label for="homeWeekGoal">本周记录目标（条）</label>
        <input id="homeWeekGoal" type="number" min="1" max="200" step="1" value="${weekGoalNow()}">
        <p class="muted" style="margin:6px 0 0">首页「本周节奏」的柱状图分母用它，默认 12；范围 1–200。</p></div>
      <div class="field" style="margin:0 0 14px"><label for="homeCall">问候称呼（可留空）</label>
        <input id="homeCall" type="text" maxlength="12" value="${esc(homeCall())}" placeholder="例：小江（留空则只显示早上好）">
        <p class="muted" style="margin:6px 0 0">最多 12 字，只影响首页问候语，不进导出备份。</p></div>
      <p class="muted" style="margin:0">上面两项与下面的板块开关一并由「保存布局」提交。</p>
    </div>
    <div class="card">
      ${order.map((k,i)=>`<div data-homeord="${k}" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:9px 2px;border-bottom:1px solid var(--line)">
        <div style="display:inline-flex;gap:6px;align-items:center">
          <button class="small" data-action="v22-home-move" data-id="${k}|-1" ${i===0?'disabled':''} aria-label="上移">↑</button>
          <button class="small" data-action="v22-home-move" data-id="${k}|1" ${i===order.length-1?'disabled':''} aria-label="下移">↓</button></div>
        <div style="flex:1;min-width:110px">${label[k]}<div class="muted" style="font-size:12px">${k}</div></div>
        <label style="display:inline-flex;align-items:center;gap:6px;min-height:40px;cursor:pointer">
          <input type="checkbox" ${pref[k]?'checked':''} data-homeset="${k}"><span style="font-size:13px">显示</span></label>
      </div>`).join('')}
      <p class="muted" style="margin-top:10px">关掉的板块不渲染。桌面为左右两列固定分区：↑↓ 只影响「今日任务 / 本周节奏」所在行的左右顺序，其余板块位置固定；手机端为单列，顺序固定为「智能问答 → 今日概览 → 今日任务 → 最近项目 → 本周节奏 → 近期动态与风险」。旧版偏好会自动迁移，不会清零。</p>
      <div class="toolbar"><button class="primary" data-action="v22-home-save">保存布局</button><button data-action="v22-home-reset">恢复默认</button></div>
    </div>`;
  });
  R('v22-storage','系统设置','数据存储设置',()=>{
    let total=0,rows='';for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i),v=(localStorage.getItem(k)||'').length;total+=v;rows+=`<div class="rowitem"><b>${esc(k)}</b><span>${badge((v/1024).toFixed(1)+' KB')}</span></div>`}
    return `${C().head('数据存储设置','本地存储用量一览（只读展示，不执行清理）')}
    <div class="cards">${KPI('LocalStorage 总量',(total/1024).toFixed(1)+'KB','c-teal',I.hardDrive)+KPI('业务记录',db().records.length,'c-blue',I.note)+KPI('操作历史',(db().opLog||[]).length,'c-orange',I.clipboard)+KPI('回收站',(db().recycleBin||[]).length,'c-purple',I.trash)}</div>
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
    <div class="card"><h3 class="sectiontitle">${I.clock||''} 最近一次备份</h3><p>${last?esc(last):'<span class="muted">尚未在本机导出过备份</span>'}</p>
    ${last&&((Date.now()-new Date(last).getTime())/864e5>b.remind)?badge('已超过提醒周期，请尽快备份','warn'):badge('备份节奏正常','public')}</div>
    <div class="toolbar"><button class="primary" data-nav="v21backup">立即完整备份</button></div>`;
  });
  R('v22-sysinfo','系统设置','系统信息',()=>{
    const d=db();
    const buildVer=(document.querySelector('meta[name="pmc-build"]')||{}).content||'';
    return `${C().head('系统信息','版本、模块与运行状态')}
    ${T(['项目','信息'],[
      `<tr><td>系统版本</td><td>PMC个人智能工作台 · 本地免费公开版（纯静态、数据存本机浏览器）${buildVer?' · '+esc(buildVer):''}</td></tr>`,
      `<tr><td>核心模块（记录/项目/节点/求职/英语/简历）</td><td>✅ 运行中 · 记录 ${d.records.length} 条</td></tr>`,
      `<tr><td>内联层（附件库/成果卡）</td><td>✅ 运行中 · IndexedDB 附件库 · 附件 ${d.attachments.length} · 成果卡 ${d.achievementCards.length}</td></tr>`,
      `<tr><td>数据层（关联/快照恢复/完整备份/一致性检查）</td><td>✅ 已启用</td></tr>`,
      `<tr><td>扩展模块（日报周报/复盘沉淀 SOP/AI 助手/英语学习）</td><td>✅ 已上线</td></tr>`,
      `<tr><td>浏览器</td><td>${esc(navigator.userAgent.slice(0,80))}…</td></tr>`,
      `<tr><td>主题引擎</td><td>✅ ${window.PMCT.get().id}（${window.PMCT.isDark()?'暗色':'明亮'}）</td></tr>`
    ].join(''))}
    <div class="toolbar"><button data-nav="v22-help">使用帮助</button></div>`;
  });

  /* ---------- v22-help：菜单项 action 处理，无需页面 ---------- */
})();
