/* ============================================================
 * PMC 个人智能工作台 V2.2 · 阶段3 全局自然语言智能操作中心 (v22-nl.js)
 * 流程：输入 → 意图识别 → 业务对象识别 → 数据查询 → 操作计划 →
 *       风险判断 → 结果预览 → 用户确认 → 执行 → 写入数据库 →
 *       记录操作历史 → 返回结果（可撤销）
 * 原则：本地规则引擎真实执行，不假装成功；关键信息缺失必须追问；
 *       低风险直接执行并展示，中风险预览确认，高风险二次确认。
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-p2.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const I=window.PMCICONS||{};
  const esc=s=>S().esc(s),db=()=>S().db(),save=()=>S().save(),toast=m=>S().toast(m);
  const clone=x=>S().clone(x),uid=p=>S().uid(p);
  const T=()=>S().TODAY(),addD=(d,n)=>S().addDays(d,n),WS=s=>S().weekStart(s),WE=s=>S().weekEnd(s),MS=s=>S().monthStart(s);
  const cnDate=s=>S().cnDate(s),dow=s=>S().dow(s),ymd=d=>S().ymd(d);
  const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const renderMain=()=>N().renderMain();
  const refresh=()=>{try{renderMain()}catch{}};

  /* ============================================================
   * 一、日期与实体解析
   * ============================================================ */
  function dateRef(text,base){
    const b=base||T();
    if(!text)return null;
    if(/前天/.test(text))return addD(b,-2);
    if(/昨天|昨日/.test(text))return addD(b,-1);
    if(/今天|今日|当天/.test(text))return b;
    if(/明天|明日/.test(text))return addD(b,1);
    const rel=text.match(/(\d+)\s*天前/);if(rel)return addD(b,-parseInt(rel[1],10));
    const a1=text.match(/(20\d{2})\s*[-年\/\.]\s*(\d{1,2})\s*[-月\/\.]\s*(\d{1,2})/);
    if(a1)return `${a1[1]}-${String(+a1[2]).padStart(2,'0')}-${String(+a1[3]).padStart(2,'0')}`;
    const a2=text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
    if(a2){const y=b.slice(0,4);let mm=+a2[1],dd=+a2[2];if(mm<1||mm>12||dd<1||dd>31)return null;return `${y}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`}
    const a3=text.match(/(?:^|[^\d])(\d{1,2})[-](\d{1,2})(?!\d)/);
    if(a3){let mm=+a3[1],dd=+a3[2];if(mm>=1&&mm<=12&&dd>=1&&dd<=31)return `${b.slice(0,4)}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`}
    return null;
  }
  function rangeRef(text){
    const t=T();
    if(/上周|上个星期|上一周|上个周/.test(text))return {a:addD(WS(t),-7),b:addD(WE(t),-7),label:'上周'};
    if(/本周|这周|这一周|这个星期|本星期/.test(text))return {a:WS(t),b:WE(t),label:'本周'};
    if(/上个月|上月/.test(text)){const d=S().parseYmd(MS(t));const s=new Date(d.getFullYear(),d.getMonth()-1,1);const e=new Date(d.getFullYear(),d.getMonth(),0);return {a:ymd(s),b:ymd(e),label:'上个月'}}
    if(/本月|这个月|当月/.test(text))return {a:MS(t),b:t,label:'本月'};
    if(/过去一个月|近一个月|最近一个月|过去30天|近30天|最近30天/.test(text))return {a:addD(t,-30),b:t,label:'过去一个月'};
    if(/过去一周|最近一周|近一周|过去7天|近7天|最近7天/.test(text))return {a:addD(t,-7),b:t,label:'过去一周'};
    if(/过去一年|今年|本年度/.test(text))return {a:t.slice(0,4)+'-01-01',b:t,label:'今年'};
    return null;
  }
  function matchProject(text){
    const ps=db().projects||[];if(!ps.length)return null;
    let hit=ps.find(p=>p.name&&text.includes(p.name));
    if(hit)return hit;
    const codes=[...text.matchAll(/\b([A-Za-z]{1,8}\d{1,5})\b/g)].map(m=>m[1].toUpperCase());
    for(const c of codes){hit=ps.find(p=>String(p.name||'').toUpperCase().replace(/\s/g,'').includes(c));if(hit)return hit}
    hit=ps.find(p=>{const n=String(p.name||'').replace(/[\s新品项目系列]+/g,'').slice(0,2);return n.length>=2&&text.includes(n)});
    return hit||null;
  }
  function keywords(text){
    return text.replace(/[，。,.；;：:！!？?、\s]+/g,' ').split(' ').map(w=>w.trim()).filter(w=>w.length>=2&&!/^(帮我|请|麻烦|一下|记录|把|这条|那条|的|了|吗|呢)$/.test(w));
  }
  const isLastRef=t=>/上一条|上一笔|刚才|刚刚|最新一条|最近一条|这条记录|这个记录|当前记录/.test(t);
  function grams(s){
    const out=new Set(),ok=c=>/[\u4e00-\u9fa5A-Za-z0-9]/.test(c);
    for(let i=0;i<s.length-1;i++){const g=s.slice(i,i+2);if(ok(g[0])&&ok(g[1]))out.add(g)}
    return [...out];
  }
  function matchRecords(text,date,limit=5){
    const all=[...(db().records||[])],kw=keywords(text);
    const score=hay=>{let sc=0;for(const w of kw){if(hay.includes(w)){sc+=w.length>=3?3:2;continue}for(const g of grams(w))if(hay.includes(g))sc+=0.6}return sc};
    const pick=arr=>arr.map(r=>({r,sc:score([r.title,r.done,r.issue,r.project,(r.tags||[]).join(' ')].join(' '))}))
      .filter(x=>x.sc>0.5).sort((a,b)=>b.sc-a.sc||String(b.r.date).localeCompare(String(a.r.date))).map(x=>x.r).slice(0,limit||5);
    if(date){const f=pick(all.filter(r=>r.date===date));if(f.length)return f}
    return pick(all);
  }
  const FIELD_LABEL={date:'日期',title:'标题',project:'关联项目',done:'完成情况',issue:'问题/风险',reason:'原因',measure:'措施',status:'状态',tags:'标签',public:'可见性'};

  /* ============================================================
   * 二、意图识别
   * ============================================================ */
  const EX_CHIPS=[
    '记录今天跟进示范项目A新品试产，研发反馈测试延期两天，原因待确认',
    '找出本周还没有关闭的问题',
    '把本周工作按项目分类',
    '生成本周周报',
    '查出过去一个月的新品延期记录',
    '复习20个供应链英语单词',
    '查看本周我录入了多少条工作记录',
    '撤销上一步'
  ];
  function parse(text){
    const raw=String(text||'').trim();
    if(!raw)return {intent:'empty',reply:'请输入指令，例如：记录今天的新品进度、找出本周未关闭的问题、生成本周周报。'};
    const t=raw;

    /* 英语学习（优先，避免“多少单词”被当成查询） */
    if(/单词|词汇|生词|英语|英文|翻译|短文|跟读|口语/.test(t)){
      return parseEnglish(t);
    }
    /* 撤销 */
    if(/^(撤销|回退|undo)|撤销上一步|撤销刚才|撤回/.test(t))return {intent:'undo'};
    /* 删除 */
    if(/删除|删掉|移除|清除掉|不要这条/.test(t))return parseDelete(t);
    /* 修改 */
    if(/改成|改为|修改|调整为|更正|写错|改一下|订正/.test(t))return parseModify(t);
    /* 查询（强信号） */
    /* 查询（强信号）：补上“查一下/查查/看一下/看下”等口语说法。
       之前只认“查询/查出/找出/列出/查看…”，用户说“查一下某项目本周的工作记录”会被
       后面的“记录”抢走、误判成新增（验收时实测复现），这里先把口语问法收进来。 */
    if(/多少|几条|几个|查询|查出|查一下|查一查|查查|查找|找出|列出|查看|看一下|看下|看一眼|有哪些|哪些|有没有|统计|搜索|汇总一下|看看/.test(t)&&!/整理|周报|日报|提炼/.test(t))return parseQuery(t);
    /* 整理总结 */
    if(/整理|总结|汇总|提炼|周报|日报|汇报|按项目分类|复盘/.test(t))return parseSummarize(t);
    /* 项目操作 */
    if(/新建|创建|立项|关联到|关联至|更新阶段|项目阶段|未关闭节点|项目待办|试产准备/.test(t))return parseProjectOp(t);
    /* 新增素材 */
    if(/素材/.test(t)&&/记录|录入|添加|新增|记一下|写/.test(t))return parseAddMaterial(t);
    /* 新增工作记录 */
    if(/记录|记一下|记一条|新增|添加|录入|跟进|完成|处理了/.test(t))return parseAddRecord(t);
    if(/帮助|怎么用|示例|能做什么|help/i.test(t))return {intent:'help'};
    return {intent:'unknown',reply:`当前是本地规则引擎，暂时没理解这条指令。\n\n可以试试：\n· 记录今天跟进示范项目A新品试产，测试延期两天，原因待确认\n· 找出本周还没有关闭的问题\n· 把本周工作按项目分类\n· 生成本周周报\n· 复习20个供应链英语单词\n\n复杂语义可在「系统设置 → AI模型配置」接入大模型后增强理解（仍会先预览再执行）。`};
  }

  /* ---------- 新增工作记录 ---------- */
  function parseAddRecord(t){
    const date=dateRef(t)||T();
    const proj=matchProject(t);
    let body=t.replace(/^(帮我|请|麻烦|你能不能)?\s*(记录一下|记录下来|记录|记一下|记一条|新增|添加|录入|写一条|写个)\s*[:：]?/,'').trim();
    body=body.replace(/^(今天|今日|昨天|昨日|前天)\s*/,'').replace(/^(的)?(工作|记录)\s*[:：]?/,'').trim();
    const segs=body.split(/[，,。；;]/).map(s=>s.trim()).filter(Boolean);
    if(!segs.length||!body)return {intent:'add_record',risk:'mid',fail:true,
      reply:'请说明要记录什么内容，例如：记录今天跟进示范项目A试产，研发反馈测试延期两天，原因待确认。'};
    const confirmed=[],pending=[],issues=[];
    for(const s of segs){
      if(/待确认|未确认|还没有确认|还没确认|待定|不确定|需确认|确认中|原因不明/.test(s))pending.push(s);
      else if(/延期|风险|异常|问题|缺料|逾期|失败|卡住|阻塞|投诉|返工/.test(s))issues.push(s);
      else confirmed.push(s);
    }
    const tags=[];
    for(const tg of (db().tags||[]))if(t.includes(tg.name))tags.push(tg.name);
    const title=(confirmed[0]||segs[0]||'工作记录').replace(/^(跟进|处理|完成)/,'$1').slice(0,42);
    return {intent:'add_record',risk:'mid',entities:{date,project:proj?proj.name:'',title,
      done:confirmed.join('；'),issue:[...issues,...pending.map(p=>'【待确认】'+p)].join('；'),tags,public:false}};
  }
  /* ---------- 新增/更新素材 ---------- */
  function parseAddMaterial(t){
    const date=dateRef(t)||T();
    const proj=matchProject(t);
    let body=t.replace(/^(帮我|请|麻烦)?\s*(记录|录入|添加|新增|记一下|写)\s*[:：]?/,'').replace(/^(今天|今日|昨天|昨日)的?/,'').replace(/素材/g,'').trim();
    const segs=body.split(/[，,。；;]/).map(s=>s.trim()).filter(Boolean);
    const isLearn=/学习|学到|课程|看书|教程/.test(t), isInsight=/心得|体会|复盘|感悟|启发/.test(t);
    const text=segs.join('；');
    return {intent:'add_material',risk:'mid',entities:{date,project:proj?proj.name:'',
      learn:isLearn?text:'',work:!isLearn&&!isInsight?text:'',insight:isInsight?text:'',tags:[]}};
  }
  /* ---------- 修改 ---------- */
  function parseModify(t){
    const sep=/(改成|改为|修改为|调整为|更正为|订正为)/;
    const parts=t.split(sep);
    const head=parts[0]||'',after=parts.slice(2).join('')||'';
    let field=null,value=null;
    const newDate=after?dateRef(after):null;
    if(/日期|时间|哪天/.test(head)&&newDate){field='date';value=newDate}
    else if(/项目/.test(head)&&!/日期|时间/.test(head)){
      field='project';const p=matchProject(after);value=p?p.name:after.replace(/[。.\s]/g,'').replace(/项目$/,'')}
    else if(/标题|题目/.test(head)){field='title';value=after.replace(/[。.\s]/g,'')}
    else if(/完成情况|工作内容|做了什么/.test(head)){field='done';value=after.trim()}
    else if(/问题|风险/.test(head)){field='issue';value=after.trim()}
    else if(/原因/.test(head)){field='reason';value=after.trim()}
    else if(/措施|对策/.test(head)){field='measure';value=after.trim()}
    else if(/状态/.test(head)){field='status';value:after.trim()}
    else if(/标签/.test(head)){field='tags';value:after.split(/[、,，\s]+/).filter(Boolean)}
    else if(/公开|可见/.test(head)){field='public';value:!/私密|不公开|隐藏/.test(after)}
    else if(newDate){field='date';value=newDate}
    if(!field||value===''||value===null)return {intent:'modify',risk:'mid',fail:true,
      reply:'我需要知道「改哪个字段」和「改成什么」才能修改。\n例如：把昨天那条新品跟进记录的日期改成11月30日 / 把项目改成示范项目A / 把状态改成已关闭。'};
    /* 目标记录 */
    const explicitLast=isLastRef(t);
    let cands=explicitLast?db().records.slice(0,1):matchRecords(head,dateRef(head),5);
    if(!cands.length){const d0=dateRef(head);if(d0)cands=db().records.filter(r=>r.date===d0).slice(0,3)}
    if(!cands.length)return {intent:'modify',risk:'mid',fail:true,needTarget:true,
      reply:`没有找到要修改的记录${dateRef(head)?'（'+dateRef(head)+'）':''}。\n请说明日期或关键词，例如：把昨天那条「新品跟进」记录的日期改成11月30日。`};
    return {intent:'modify',risk:'mid',entities:{candidates:cands.map(r=>({id:r.id,date:r.date,title:r.title,project:r.project})),field,value,label:FIELD_LABEL[field]}};
  }
  /* ---------- 删除 ---------- */
  function parseDelete(t){
    const explicitLast=isLastRef(t);
    const cands=explicitLast?db().records.slice(0,1):matchRecords(t,dateRef(t),5);
    if(!cands.length)return {intent:'delete',risk:'high',fail:true,
      reply:'请先说明要删除哪一条记录（日期或关键词），例如：删除昨天那条「错误记录」。删除会先放入回收站，可恢复。'};
    return {intent:'delete',risk:'high',entities:{candidates:cands.map(r=>({id:r.id,date:r.date,title:r.title}))}};
  }
  /* ---------- 查询 ---------- */
  function parseQuery(t){
    const rg=rangeRef(t),proj=matchProject(t);
    if(/多少条|多少|几条|统计/.test(t)&&/记录|条数|工作/.test(t))
      return {intent:'query',risk:'low',entities:{q:'count',range:rg,project:proj?proj.name:''}};
    if(/未关闭|没有关闭|没关闭|未闭环|没闭环|待处理|进行中.*问题/.test(t))
      return {intent:'query',risk:'low',entities:{q:'open_issues',range:rg,project:proj?proj.name:''}};
    if(/延期|逾期|超期/.test(t))
      return {intent:'query',risk:'low',entities:{q:'delay',range:rg,project:proj?proj.name:''}};
    if(/变更|需求变更|计划变更|进度变更|最近一次/.test(t))
      return {intent:'query',risk:'low',entities:{q:'changes',range:rg,project:proj?proj.name:''}};
    if(/成果卡|成果|简历重点/.test(t))
      return {intent:'query',risk:'low',entities:{q:'no_achv',range:rg,project:proj?proj.name:''}};
    if(/节点|里程碑|进度/.test(t))
      return {intent:'query',risk:'low',entities:{q:'milestones',range:rg,project:proj?proj.name:''}};
    if(/单词|词汇/.test(t))
      return {intent:'query',risk:'low',entities:{q:'vocab',range:rg}};
    /* 关键字里剔除“查一下/本周/工作记录”这类指令词，否则会把结果过滤空 */
    const STOP=/^(查一下|查一查|查查|查询|查找|查看|看一下|看下|看看|找出|列出|统计|搜索|汇总|本周|上周|本月|今天|昨天|这个|那个|项目|记录|工作|的|了)$/;
    const kws=keywords(t).filter(w=>!STOP.test(w));
    return {intent:'query',risk:'low',entities:{q:'records',range:rg,project:proj?proj.name:'',kw:kws}};
  }
  /* ---------- 整理总结 ---------- */
  function parseSummarize(t){
    const rg=rangeRef(t),proj=matchProject(t);
    if(/周报/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'weekly',range:rg||{a:WS(T()),b:WE(T()),label:'本周'}}};
    if(/日报|今天的工作|今日工作/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'daily',date:dateRef(t)||T()}};
    if(/按项目分类|按项目|分类/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'by_project',range:rg||{a:WS(T()),b:WE(T()),label:'本周'}}};
    if(/问题|异常/.test(t)&&/原因|措施|状态/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'issue4',range:rg||{a:addD(T(),-30),b:T(),label:'过去一个月'}}};
    if(/成果|简历/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'achv',range:rg||{a:MS(T()),b:T(),label:'本月'}}};
    if(/正式|汇报语言|书面|汇报稿/.test(t))return {intent:'summarize',risk:'low',entities:{kind:'formal',range:rg||{a:addD(T(),-3),b:T(),label:'最近三天'}}};
    return {intent:'summarize',risk:'low',entities:{kind:'daily',date:dateRef(t)||T()}};
  }
  /* ---------- 项目操作 ---------- */
  function parseProjectOp(t){
    if(/新建|创建|立项/.test(t)){
      const p=matchProject(t);
      let name=(t.match(/(?:新建|创建|立项)(?:一个|个)?(?:新的?)?(?:新品)?(?:项目)?[：:，,]?\s*([^\s，,。]{2,20})/)||[])[1];
      if(!name){const m=t.match(/名称(?:是|为|叫)?[：:]?\s*([^\s，,。]{2,20})/);if(m)name=m[1]}
      if(name)name=name.replace(/项目$/,'').trim();
      const stage=(t.match(/\b(EVT|DVT|PVT|MP|立项|概念|计划|量产)\b/i)||[])[1];
      return {intent:'project_new',risk:'mid',entities:{name:name||'',stage:stage?stage.toUpperCase():'立项',category:'',brand:'',start:T()}};
    }
    if(/关联到|关联至|归到|挂到/.test(t)){
      const p=matchProject(t);
      if(!p)return {intent:'project_link',risk:'mid',fail:true,reply:'请说明要关联到哪个项目（项目名或代号，例如 示范项目A）。'};
      const explicitLast=isLastRef(t);
      const cands=explicitLast?db().records.slice(0,1):matchRecords(t,dateRef(t),5);
      if(!cands.length)return {intent:'project_link',risk:'mid',fail:true,reply:'没找到要关联的记录，请说明日期或关键词。'};
      return {intent:'project_link',risk:'mid',entities:{project:p.name,projectId:p.id,candidates:cands.map(r=>({id:r.id,date:r.date,title:r.title}))}};
    }
    if(/更新阶段|项目阶段|阶段改/.test(t)){
      const p=matchProject(t);const st=(t.match(/\b(EVT|DVT|PVT|MP|立项|概念|计划|量产)\b/i)||[])[1];
      if(!p||!st)return {intent:'project_stage',risk:'mid',fail:true,reply:'请说明项目与目标阶段，例如：把示范项目A项目阶段更新为PVT。'};
      return {intent:'project_stage',risk:'mid',entities:{projectId:p.id,project:p.name,stage:st.toUpperCase()}};
    }
    return {intent:'query',risk:'low',entities:{q:'milestones',range:null,project:(matchProject(t)||{}).name||''}};
  }
  /* ---------- 英语 ---------- */
  function parseEnglish(t){
    if(/生词本|加入.*生词|记到生词/.test(t)){
      const w=t.match(/[「“"']?([A-Za-z][A-Za-z\- ]{1,30})[」”"']?\s*(?:加入|记到|放到)/)||t.match(/(?:把|将)\s*([A-Za-z][A-Za-z\- ]{1,30})\s*(?:加入|记到)/);
      return {intent:'word_add',risk:'mid',entities:{word:w?w[1].trim():''}};
    }
    if(/复习/.test(t)){
      const n=(t.match(/(\d+)\s*(?:个|条|张)?/)||[])[1];
      return {intent:'word_review',risk:'low',entities:{n:Math.min(50,Math.max(1,parseInt(n||'10',10))),category:/供应链/.test(t)?'供应链':''}};
    }
    if(/翻译|短文|跟读|口语|对话|写作|润色/.test(t)){
      return {intent:'english_ai',risk:'low',entities:{sub:/翻译/.test(t)?'translate':/短文/.test(t)?'essay':'speak'}};
    }
    return {intent:'query',risk:'low',entities:{q:'vocab'}};
  }

  /* ============================================================
   * 三、执行器（真实写库，全程留痕，可撤销）
   * ============================================================ */
  function doAddRecord(e){
    const d=db();
    const rec={id:uid('R'),date:e.date,title:e.title,project:e.project||'',tags:e.tags||[],done:e.done||'',issue:e.issue||'',public:false,createdAt:new Date().toISOString(),source:'自然语言指令'};
    d.records.unshift(rec);
    const op=S().logOp({source:'自然语言指令',action:'新增工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:`${rec.date} ${rec.title}`});
    save();
    return {ok:true,html:`✅ 已新增工作记录：<b>${esc(rec.title)}</b><div class="muted">${esc(rec.date)}${rec.project?' · '+esc(rec.project):''}${rec.tags.length?' · '+rec.tags.map(esc).join('/'):''}</div>${rec.done?`<div class="nl-kv"><span>已完成</span>${esc(rec.done)}</div>`:''}${rec.issue?`<div class="nl-kv"><span>问题/待确认</span>${esc(rec.issue)}</div>`:''}`,opId:op.id};
  }
  function doAddMaterial(e){
    const d=db(),now=new Date().toISOString();
    const prev=d.records.find(x=>x.date===e.date);
    let rec;
    if(prev){
      const before=clone(prev);
      if(e.learn)prev.learn=prev.learn?prev.learn+'；'+e.learn:e.learn;
      if(e.work)prev.done=prev.done?prev.done+'；'+e.work:e.work;
      if(e.insight)prev.insight=prev.insight?prev.insight+'；'+e.insight:e.insight;
      if(e.project)prev.project=e.project;
      if(e.tags)prev.tags=[...new Set([...(prev.tags||[]),...e.tags])];
      prev.updatedAt=now;rec=prev;
      S().logOp({source:'自然语言指令',action:'更新记录',entityType:'工作记录',entityId:rec.id,before,after:clone(rec),summary:rec.date+' 记录'});
    }else{
      const firstLine=String(e.work||e.learn||e.insight||'').split(/[\n。；;]/)[0].trim();
      const title=firstLine.slice(0,40)||`${e.project||'未关联项目'} · ${e.date} 记录`;
      rec={id:uid('R'),date:e.date,title,project:e.project||'',tags:e.tags||[],done:e.work||'',learn:e.learn||'',insight:e.insight||'',issue:'',content:'',attachmentIds:[],public:false,createdAt:now,updatedAt:now,source:'自然语言指令'};
      d.records.unshift(rec);
      S().logOp({source:'自然语言指令',action:'新增记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.date+' 记录'});
    }
    save();
    return {ok:true,html:`✅ 已保存 ${esc(rec.date)} 的记录${prev?'（合并到已有记录）':''}<div class="nl-kv"><span>学习</span>${esc(rec.learn||'—')}</div><div class="nl-kv"><span>工作</span>${esc(rec.done||'—')}</div><div class="nl-kv"><span>心得</span>${esc(rec.insight||'—')}</div>`,opId:null};
  }
  function doModify(recId,field,value){
    const r=db().records.find(x=>x.id===recId);if(!r)return {ok:false,html:'要修改的记录已不存在'};
    const before=clone(r);
    if(field==='public')r.public=!!value;else if(field==='tags')r.tags=Array.isArray(value)?value:String(value).split(/[、,，\s]+/).filter(Boolean);else r[field]=value;
    S().logOp({source:'自然语言指令',action:'修改'+FIELD_LABEL[field],entityType:'工作记录',entityId:r.id,before,after:clone(r),summary:`${r.date} ${r.title} · ${FIELD_LABEL[field]}：${String(field==='public'?(value?'公开':'私密'):before[field]||'空')} → ${String(field==='public'?(value?'公开':'私密'):value)}`});
    save();
    return {ok:true,html:`✅ 已修改<b>${esc(r.title)}</b>的${FIELD_LABEL[field]}：<div class="nl-diff"><div><span>修改前</span>${esc(String(before[field]??'空'))}</div><div><span>修改后</span>${esc(String(field==='public'?(value?'公开':'私密'):value))}</div></div>`,opId:db().opLog[0].id};
  }
  function doLink(recId,projName,projId){
    const r=db().records.find(x=>x.id===recId);if(!r)return {ok:false,html:'记录不存在'};
    const before=clone(r);r.project=projName;
    db().v21Links.unshift({id:uid('LINK'),fromType:'工作记录',fromId:r.id,toType:'项目',toId:projId,kind:'资料关联',note:'自然语言指令关联',createdAt:new Date().toISOString()});
    S().logOp({source:'自然语言指令',action:'关联项目',entityType:'工作记录',entityId:r.id,before,after:clone(r),summary:`${r.title} → ${projName}`});
    save();
    return {ok:true,html:`✅ 已将<b>${esc(r.title)}</b>关联到项目 <b>${esc(projName)}</b>（同时建立了资料关联，可在「关联中心」查看）`,opId:db().opLog[0].id};
  }
  function doProjectStage(pid,stage){
    const p=db().projects.find(x=>x.id===pid);if(!p)return {ok:false,html:'项目不存在'};
    const before=clone(p);const old=p.stage||'未设置';p.stage=stage;
    S().logOp({source:'自然语言指令',action:'更新项目阶段',entityType:'项目',entityId:p.id,before,after:clone(p),summary:`${p.name} ${old}→${stage}`});
    save();
    return {ok:true,html:`✅ 项目 <b>${esc(p.name)}</b> 阶段已从 ${esc(old)} 更新为 <b>${esc(stage)}</b>`,opId:db().opLog[0].id};
  }
  function doProjectNew(e){
    const d=db();
    const p={id:uid('P'),name:e.name,brand:e.brand||'',category:e.category||'',stage:e.stage||'立项',start:e.start||T(),status:'进行中',description:'',public:false};
    d.projects.unshift(p);
    const op=S().logOp({source:'自然语言指令',action:'新建项目',entityType:'项目',entityId:p.id,before:null,after:clone(p),summary:p.name});
    save();
    return {ok:true,html:`✅ 已新建项目 <b>${esc(p.name)}</b>（阶段：${esc(p.stage)}，起始：${esc(p.start)}）`,opId:op.id};
  }
  function doDelete(id){
    const r=db().records.find(x=>x.id===id);
    const res=S().softDelete('工作记录',id,'自然语言指令删除');
    if(!res.ok)return {ok:false,html:res.msg};
    return {ok:true,html:`🗑️ 已删除<b>${esc(r?.title||id)}</b>并移入回收站，可随时恢复。`,opId:db().opLog[0].id,binId:res.binId};
  }
  function doWordAdd(word){
    if(!word)return {ok:false,html:'请说明要加入生词本的单词，例如：把 bottleneck 加入生词本。'};
    const d=db();
    const exist=d.vocab.find(v=>String(v.word).toLowerCase()===word.toLowerCase());
    if(exist)return {ok:true,html:`ℹ️ 单词 <b>${esc(word)}</b> 已在词库中（状态：${esc(exist.state||'生词')}）。`};
    const rec={id:uid('W'),word,meaning:'',category:'供应链',state:'生词',next:T(),createdAt:new Date().toISOString()};
    d.vocab.unshift(rec);
    S().logOp({source:'自然语言指令',action:'加入生词本',entityType:'词汇',entityId:rec.id,before:null,after:clone(rec),summary:word});
    save();
    return {ok:true,html:`✅ 已将 <b>${esc(word)}</b> 加入生词本（释义为空，请到词库补充）`,opId:db().opLog[0].id};
  }
  function doReviewWords(n,category){
    const d=db(),t=T();
    let pool=[...d.vocab].filter(v=>!category||v.category===category);
    if(!pool.length)return {ok:false,html:`词库里没有${category||''}单词，请先到「供应链英语词库」添加。`};
    pool.sort((a,b)=>{const an=a.next||'9999',bn=b.next||'9999';return an.localeCompare(bn)});
    const list=pool.slice(0,n);
    reviewIds=list.map(v=>v.id);
    return {ok:true,review:true,html:`📚 为你挑选了 <b>${list.length}</b> 个待复习单词（按下次复习日排序）：<div class="nl-words">${list.map(v=>`<div class="nl-word"><b>${esc(v.word)}</b><span>${esc(v.meaning||'（待补充释义）')}</span><em>${esc(v.category||'')}</em></div>`).join('')}</div><div class="muted">点下方「标记已复习」会按间隔复习更新下次复习日期（真实写入词库）。</div>`,actions:[{id:'review-done',label:'标记已复习',cls:'primary'}]};
  }
  function markReviewed(){
    const ids=reviewIds||[];if(!ids.length)return {ok:false,html:'没有待标记的单词'};
    const d=db();let n=0;
    for(const id of ids){const v=d.vocab.find(x=>x.id===id);if(!v)continue;
      const lv=+v.level||0;v.level=Math.min(lv+1,6);
      const gap=[1,2,4,7,15,30,60][v.level]||1;v.next=addD(T(),gap);v.state=v.level>=3?'熟悉':'复习中';v.lastReview=T();n++}
    S().logOp({source:'自然语言指令',action:'标记已复习',entityType:'词汇',entityId:ids.join(','),before:null,after:{ids},summary:`复习 ${n} 个单词`});
    save();reviewIds=[];
    return {ok:true,html:`✅ 已标记 ${n} 个单词为已复习，并按间隔复习更新了下次日期。<div class="muted">可在「间隔复习 / 学习进度统计」查看。</div>`,opId:db().opLog[0].id};
  }

  /* ---------- 查询执行 ---------- */
  function runQuery(e){
    const d=db();
    const inRange=x=>!e.range||(String(x.date||'')>=e.range.a&&String(x.date||'')<=e.range.b);
    const label=e.range?`${e.range.label}（${e.range.a} ~ ${e.range.b}）`:'全部';
    if(e.q==='count'){
      const rs=d.records.filter(x=>inRange(x)&&(!e.project||x.project===e.project));
      return {ok:true,html:`📊 <b>${label}</b>${e.project?' · '+esc(e.project):''}：<div class="nl-stats"><div><b>${rs.length}</b><span>工作记录</span></div><div><b>${rs.filter(x=>x.learn||x.insight).length}</b><span>含学习/心得</span></div><div><b>${rs.filter(x=>x.issue).length}</b><span>含问题记录</span></div></div>`};
    }
    if(e.q==='open_issues'){
      const ms=d.milestones.filter(x=>x.status!=='已闭环'&&(!e.project||x.projectName===e.project));
      const rs=d.records.filter(x=>inRange(x)&&x.issue&&!/已关闭|已解决|关闭/.test(x.status||'')&&(!e.project||x.project===e.project));
      return {ok:true,html:`🔎 <b>${label}</b> 未关闭问题：<div class="nl-list">${rs.map(r=>`<div><b>${esc(r.date)} ${esc(r.title)}</b><span>${esc(r.issue)}${r.status?'（'+esc(r.status)+'）':''}</span></div>`).join('')}${ms.map(x=>`<div><b>节点 ${esc(x.title||x.model||x.id)}</b><span>${esc(x.projectName||'')} · 到期 ${esc(x.due||'未设')}${x.gap?' · 缺口：'+esc(x.gap):''}</span></div>`).join('')}</div>${rs.length+ms.length?'':'<div class="muted">没有未关闭的问题 🎉</div>'}`};
    }
    if(e.q==='delay'){
      const rs=d.records.filter(x=>inRange(x)&&(/延期|逾期|超期/.test([x.issue,x.done,x.title].join(' ')))&&(!e.project||x.project===e.project));
      const ms=d.milestones.filter(x=>x.due&&x.due<T()&&x.status!=='已闭环'&&(!e.project||x.projectName===e.project));
      return {ok:true,html:`⏰ <b>${label}</b> 延期/逾期：<div class="nl-list">${rs.map(r=>`<div><b>${esc(r.date)} ${esc(r.title)}</b><span>${esc(r.issue||'')}</span></div>`).join('')}${ms.map(x=>`<div><b>逾期节点 ${esc(x.title||x.model)}</b><span>到期 ${esc(x.due)} · ${esc(x.projectName||'')}</span></div>`).join('')}</div>${rs.length+ms.length?'':'<div class="muted">没有延期记录</div>'}`};
    }
    if(e.q==='changes'){
      const cs=d.changes.filter(x=>inRange(x)&&(!e.project||x.project===e.project)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      const ms=d.milestones.filter(x=>x.status!=='已闭环'&&(!e.project||x.projectName===e.project));
      if(cs.length)return {ok:true,html:`🔁 <b>${label}</b> 变更记录：<div class="nl-list">${cs.slice(0,10).map(x=>`<div><b>${esc(x.date)} ${esc(x.title||x.id)}</b><span>${esc(x.content||x.reason||'')}</span></div>`).join('')}</div>`};
      return {ok:true,html:`🔁 ${e.project?esc(e.project):''}暂无变更记录。当前未闭环节点：<div class="nl-list">${ms.slice(0,10).map(x=>`<div><b>${esc(x.title||x.model)}</b><span>${esc(x.due||'')} · ${esc(x.status)}</span></div>`).join('')||'<div class="muted">无</div>'}</div>`};
    }
    if(e.q==='no_achv'){
      const tagged=d.records.filter(x=>(x.tags||[]).includes('简历重点成果'));
      const carded=new Set((d.achievementCards||[]).map(c=>c.recordId).filter(Boolean));
      const todo=d.records.filter(x=>inRange(x)&&(x.done||x.issue)&&!carded.has(x.id)&&!/已整理/.test(x.status||''));
      return {ok:true,html:`🏆 <b>${label}</b> 待整理成果的候选记录：<div class="nl-list">${todo.slice(0,15).map(r=>`<div><b>${esc(r.date)} ${esc(r.title)}</b><span>${esc((r.done||r.issue||'').slice(0,100))}</span></div>`).join('')}</div><div class="muted">已标记简历重点成果 ${tagged.length} 条 · 已有成果卡 ${(d.achievementCards||[]).length} 张。可到「STAR成果提炼」生成草稿。</div>`};
    }
    if(e.q==='milestones'){
      const ms=d.milestones.filter(x=>x.status!=='已闭环'&&(!e.project||x.projectName===e.project))
        .sort((a,b)=>String(a.due||'~').localeCompare(String(b.due||'~')));
      return {ok:true,html:`📍 ${e.project?esc(e.project)+' ':''}未闭环节点：<div class="nl-list">${ms.map(x=>`<div><b>${esc(x.title||x.model||x.id)}</b><span>${esc(x.projectName||'')} · 到期 ${esc(x.due||'未设')} · ${x.due&&x.due<T()?'<em class="nl-bad">已逾期</em>':esc(x.status||'')}</span></div>`).join('')||'<div class="muted">全部闭环 🎉</div>'}</div>`};
    }
    if(e.q==='vocab'){
      const v=d.vocab;
      return {ok:true,html:`🇬🇧 词库共 <b>${v.length}</b> 个单词，今日到期 <b>${v.filter(x=>x.next&&x.next<=T()).length}</b> 个。<div class="nl-list">${v.slice(0,10).map(x=>`<div><b>${esc(x.word)}</b><span>${esc(x.meaning||'')}</span></div>`).join('')}</div>`};
    }
    /* records 默认 */
    let rs=d.records.filter(x=>inRange(x)&&(!e.project||x.project===e.project));
    if(e.kw&&e.kw.length)rs=rs.filter(r=>e.kw.some(w=>[r.title,r.done,r.issue,r.project].join(' ').includes(w)));
    rs=rs.slice(0,15);
    return {ok:true,html:`📋 <b>${label}</b> 共 ${rs.length} 条：<div class="nl-list">${rs.map(r=>`<div><b>${esc(r.date)} ${esc(r.title)}</b><span>${esc(r.project||'')}${r.issue?' · 问题：'+esc(r.issue.slice(0,50)):''}</span></div>`).join('')||'<div class="muted">没有匹配记录</div>'}</div>`};
  }

  /* ---------- 整理总结执行 ---------- */
  function runSummarize(e){
    const d=db();
    if(e.kind==='daily'){
      const g=window.PMCP2.genDaily(e.date);
      if(g.warn)return {ok:false,html:'⚠️ '+esc(g.warn)};
      return {ok:true,html:`📝 <b>${esc(e.date)} 日报草稿</b>（基于真实素材）<div class="nl-report"><h4>一、今日工作完成情况</h4><pre>${esc(g.p1)}</pre><h4>二、今日问题及处理情况</h4><pre>${esc(g.p2||'（无）')}</pre><h4>三、下一步工作计划</h4><pre>${esc(g.p3)}</pre></div><div class="muted">${esc(g.note||'')}</div>`,actions:[{id:'goto-daily',label:'到日报页编辑保存',cls:'primary'}]};
    }
    if(e.kind==='weekly'){
      const g=window.PMCP2.genWeekly(e.range.a,e.range.b);
      if(g.warn)return {ok:false,html:'⚠️ '+esc(g.warn)};
      return {ok:true,html:`📅 <b>${esc(e.range.a)} ~ ${esc(e.range.b)} 周报草稿</b>（基于真实素材）<div class="nl-report"><h4>第一部分：个人成果</h4><pre>${esc(g.p1)}</pre><h4>第二部分：问题及改善</h4><pre>${esc(g.p2)}</pre><h4>第三部分：可分享小结</h4><pre>${esc(g.p3)}</pre></div><div class="muted">${esc(g.note||'')}</div>`,actions:[{id:'goto-weekly',label:'到周报页编辑保存',cls:'primary'}]};
    }
    if(e.kind==='by_project'){
      const rs=d.records.filter(x=>x.date>=e.range.a&&x.date<=e.range.b);
      const g=rs.reduce((m,x)=>{const k=x.project||'未关联项目';(m[k]=m[k]||[]).push(x);return m},{});
      if(!rs.length)return {ok:false,html:`⚠️ ${esc(e.range.a)} ~ ${esc(e.range.b)} 没有工作记录，无法分类整理（未编造内容）。`};
      return {ok:true,html:`🗂️ <b>${esc(e.range.label)}</b> 共 ${rs.length} 条，按项目分类：<div class="nl-groups">${Object.entries(g).map(([k,v])=>`<div class="nl-group"><h4>${esc(k)} <em>${v.length} 条</em></h4>${v.map(r=>`<div>· ${esc(r.title)}${r.issue?'（问题：'+esc(r.issue.slice(0,40))+'）':''}</div>`).join('')}</div>`).join('')}</div>`};
    }
    if(e.kind==='achv'){
      const rs=d.records.filter(x=>x.date>=e.range.a&&x.date<=e.range.b&&(/完成|优化|提升|落地|推动|输出|改善|降低|缩短/.test((x.done||'')+(x.title||''))||(x.tags||[]).includes('简历重点成果')));
      if(!rs.length)return {ok:false,html:`⚠️ ${esc(e.range.label)} 的记录中未识别到成果类内容（未编造）。可先在记录中写清结果与数据。`};
      return {ok:true,html:`🏆 <b>${esc(e.range.label)}</b> 可提炼成果（来自真实记录）：<div class="nl-list">${rs.slice(0,12).map(r=>`<div><b>${esc(r.date)} ${esc(r.title)}</b><span>${esc(r.done||'')}</span><em>STAR：任务/行动已有，建议补充「结果（数据）」</em></div>`).join('')}</div><div class="muted">可到「STAR成果提炼」生成成果卡草稿，或到简历中引用。</div>`,actions:[{id:'goto-star',label:'去 STAR 成果提炼'}]};
    }
    if(e.kind==='issue4'){
      const rs=d.records.filter(x=>x.issue&&x.date>=e.range.a&&x.date<=e.range.b);
      if(!rs.length)return {ok:false,html:`⚠️ ${esc(e.range.label)} 没有登记问题的记录（未编造）。`};
      return {ok:true,html:`⚠️ <b>${esc(e.range.label)}</b> 问题四段式整理：<div class="nl-groups">${rs.slice(0,12).map(r=>`<div class="nl-group"><h4>${esc(r.title)}</h4><div>问题：${esc(r.issue)}</div><div>原因：${esc(r.reason||'待确认')}</div><div>措施：${esc(r.measure||r.done||'待补充')}</div><div>状态：${esc(r.status||'进行中')}</div></div>`).join('')}</div>`};
    }
    /* formal 正式汇报语言 */
    const rs=d.records.filter(x=>x.date>=e.range.a&&x.date<=e.range.b);
    if(!rs.length)return {ok:false,html:`⚠️ ${esc(e.range.label)} 没有记录，无法整理为汇报语言（未编造）。`};
    const lines=rs.map(r=>`针对${r.project?r.project+'的':''}${r.title||'相关工作'}，${r.done?r.done.replace(/[。；]$/,''):'按计划推进'}${r.issue?`；期间出现${r.issue}${r.measure?'，已采取'+r.measure:'，正在跟进'}，当前状态为${r.status||'进行中'}`:''}。`);
    return {ok:true,html:`✍️ <b>${esc(e.range.label)}</b> 汇报语言（基于 ${rs.length} 条真实记录整理，请核对）：<div class="nl-report"><pre>${esc(lines.join('\n'))}</pre></div>`,actions:[{id:'copy-last',label:'复制'}]};
  }

  /* ============================================================
   * 四、请求处理（预览 → 确认 → 执行）
   * ============================================================ */
  const state={open:false,messages:[],pending:null,busy:false,draft:''};
  let reviewIds=[];
  const NLH='pmc_v22_nlhistory';
  const histGet=()=>{try{return JSON.parse(localStorage.getItem(NLH)||'[]')}catch{return []}};
  const histPush=(text,intent)=>{try{const h=histGet();h.unshift({at:new Date().toISOString(),text,intent});localStorage.setItem(NLH,JSON.stringify(h.slice(0,100)))}catch{}};
  const pushUser=text=>state.messages.push({role:'user',text});
  const pushSys=(html,actions)=>state.messages.push({role:'sys',html,actions:actions||[]});

  function previewFields(fields){
    return `<div class="nl-form">${fields.map(f=>`<div class="field"><label>${esc(f.label)}</label>${f.type==='textarea'?`<textarea rows="3" data-nlfield="${f.key}">${esc(f.value??'')}</textarea>`:f.type==='select'?`<select data-nlfield="${f.key}">${f.options.map(o=>`<option value="${esc(o.v)}" ${String(o.v)===String(f.value)?'selected':''}>${esc(o.t)}</option>`).join('')}</select>`:`<input data-nlfield="${f.key}" value="${esc(f.value??'')}">`}</div>`).join('')}</div>`;
  }
  function handle(text){
    const raw=String(text||'').trim();if(!raw)return;
    pushUser(raw);state.draft='';
    const p=parse(raw);
    histPush(raw,p.intent);

    if(p.intent==='empty')return renderPanel();
    if(p.intent==='help'){pushSys(`<b>我能做什么</b><div class="nl-list"><div>· 新增：记录今天跟进示范项目A新品试产，测试延期两天，原因待确认</div><div>· 查询：找出本周还没有关闭的问题</div><div>· 修改：把昨天那条新品跟进记录的日期改成11月30日</div><div>· 删除：删除昨天那条错误记录（软删除，可恢复）</div><div>· 整理：把本周工作按项目分类 / 生成本周周报 / 提炼本月成果</div><div>· 项目：把这条记录关联到示范项目A / 把示范项目A阶段更新为PVT</div><div>· 英语：复习20个供应链英语单词 / 把 bottleneck 加入生词本</div><div>· 撤销：撤销上一步</div></div>`);return renderPanel()}
    if(p.intent==='unknown'||p.fail){pushSys(esc(p.reply||'暂时无法执行，请换个说法。'));return renderPanel()}
    if(p.intent==='undo'){const r=S().undoLast();pushSys(r.ok?'↩️ '+esc(r.msg):'⚠️ '+esc(r.msg));refresh();return renderPanel()}

    if(p.intent==='query'){const r=runQuery(p.entities);pushSys(r.html);return renderPanel()}
    if(p.intent==='summarize'){const r=runSummarize(p.entities);pushSys(r.html,r.actions);return renderPanel()}
    if(p.intent==='word_review'){const r=doReviewWords(p.entities.n,p.entities.category);pushSys(r.html,r.actions);return renderPanel()}
    if(p.intent==='word_add'){
      if(!p.entities.word){pushSys('请说明要加入生词本的单词，例如：把 bottleneck 加入生词本。');return renderPanel()}
      state.pending={kind:'word_add',entities:p.entities,risk:'mid'};
      pushSys(`<b>确认加入生词本</b>${previewFields([{key:'word',label:'单词',value:p.entities.word}])}<div class="nl-risk mid">中风险：将写入个人词库</div>`,[{id:'confirm',label:'确认执行',cls:'primary'},{id:'cancel',label:'取消'}]);
      return renderPanel();
    }
    if(p.intent==='english_ai'){
      const has=window.PMCAI&&window.PMCAI.available&&window.PMCAI.available();
      pushSys(has?`该能力需要调用大模型，请到「AI智能助手 → AI英语学习」执行，结果可保存再返回。`:`⚠️ 当前未配置大模型，无法翻译/生成短文。\n\n请到「系统设置 → AI模型配置」添加 OpenAI 兼容模型后再试；或使用「英语学习中心 → 场景英语文章」中的现成素材。\n（系统不会假装生成结果。）`);
      return renderPanel();
    }

    if(p.intent==='add_record'){
      const e=p.entities;state.pending={kind:'add_record',entities:e,risk:'mid'};
      pushSys(`<b>将新增工作记录，请确认</b>（可直接修改字段）${previewFields([
        {key:'date',label:'日期',value:e.date},{key:'title',label:'标题',value:e.title},
        {key:'project',label:'关联项目',value:e.project||'（未关联）'},
        {key:'done',label:'已完成 / 已确认事实',value:e.done,type:'textarea'},
        {key:'issue',label:'问题 / 待确认信息',value:e.issue,type:'textarea'}])}
        ${e.tags&&e.tags.length?`<div class="muted">标签：${e.tags.map(esc).join('、')}</div>`:''}
        <div class="nl-risk mid">中风险：确认后写入工作记录，可在「素材回收站 → 操作历史」撤销</div>`,
        [{id:'confirm',label:'确认保存',cls:'primary'},{id:'cancel',label:'取消'}]);
      return renderPanel();
    }
    if(p.intent==='add_material'){
      const e=p.entities;state.pending={kind:'add_material',entities:e,risk:'mid'};
      pushSys(`<b>将保存工作记录，请确认</b>${previewFields([
        {key:'date',label:'记录日期',value:e.date},{key:'project',label:'关联项目',value:e.project||'（未关联）'},
        {key:'learn',label:'学习',value:e.learn,type:'textarea'},{key:'work',label:'工作',value:e.work,type:'textarea'},{key:'insight',label:'心得',value:e.insight,type:'textarea'}])}
        <div class="nl-risk mid">中风险：同日已有记录时会合并，不覆盖原内容</div>`,
        [{id:'confirm',label:'确认保存',cls:'primary'},{id:'cancel',label:'取消'}]);
      return renderPanel();
    }
    if(p.intent==='modify'){
      const e=p.entities;
      if(e.candidates.length===1){
        state.pending={kind:'modify',entities:{...e,recordId:e.candidates[0].id},risk:'mid'};
        const r=db().records.find(x=>x.id===e.candidates[0].id)||{};
        pushSys(`<b>将修改这条记录</b><div class="nl-target">${esc(r.date)} ${esc(r.title)}${r.project?' · '+esc(r.project):''}</div>${previewFields([{key:'value',label:'新的'+e.label,value:Array.isArray(e.value)?e.value.join('、'):(typeof e.value==='boolean'?(e.value?'是':'否'):e.value),type:'textarea'}])}<div class="nl-diff"><div><span>修改前</span>${esc(String(e.field==='public'?(r.public?'公开':'私密'):(r[e.field]??'空')))}</div></div><div class="nl-risk mid">中风险：保留修改前后内容，可撤销</div>`,
          [{id:'confirm',label:'确认修改',cls:'primary'},{id:'cancel',label:'取消'}]);
      }else{
        state.pending={kind:'modify_pick',entities:e,risk:'mid'};
        pushSys(`<b>找到 ${e.candidates.length} 条可能匹配的记录，请选择要修改的一条</b><div class="nl-list pick">${e.candidates.map((c,i)=>`<div><button class="small pickbtn" data-nlact="pick" data-idx="${i}">选择</button><b>${esc(c.date)} ${esc(c.title)}</b><span>${esc(c.project||'')}</span></div>`).join('')}</div><div class="muted">要修改的字段：${esc(e.label)} → ${esc(Array.isArray(e.value)?e.value.join('、'):String(e.value))}</div>`);
      }
      return renderPanel();
    }
    if(p.intent==='delete'){
      const e=p.entities;
      if(e.candidates.length===1){
        state.pending={kind:'delete',entities:{...e,recordId:e.candidates[0].id},risk:'high'};
        const r=e.candidates[0];
        pushSys(`<b>⚠️ 即将删除记录</b><div class="nl-target">${esc(r.date)} ${esc(r.title)}</div><div class="nl-risk high">高风险：将移入回收站（可恢复），需要二次确认</div>`,[{id:'confirm',label:'确认删除',cls:'danger'},{id:'cancel',label:'取消'}]);
      }else{
        state.pending={kind:'delete_pick',entities:e,risk:'high'};
        pushSys(`<b>⚠️ 找到 ${e.candidates.length} 条可能匹配的记录，请选择要删除的一条</b><div class="nl-list pick">${e.candidates.map((c,i)=>`<div><button class="small pickbtn" data-nlact="pick" data-idx="${i}">选择</button><b>${esc(c.date)} ${esc(c.title)}</b></div>`).join('')}</div><div class="nl-risk high">高风险：删除前会二次确认，删除后可在回收站恢复</div>`);
      }
      return renderPanel();
    }
    if(p.intent==='project_new'){
      const e=p.entities;state.pending={kind:'project_new',entities:e,risk:'mid'};
      pushSys(`<b>将新建项目</b>${previewFields([{key:'name',label:'项目名称',value:e.name},{key:'stage',label:'阶段',value:e.stage,type:'select',options:['立项','概念','EVT','DVT','PVT','MP','量产'].map(v=>({v,t:v}))},{key:'category',label:'品类',value:e.category},{key:'start',label:'起始日期',value:e.start}])}<div class="nl-risk mid">中风险：写入项目库，可编辑</div>`,[{id:'confirm',label:'确认创建',cls:'primary'},{id:'cancel',label:'取消'}]);
      return renderPanel();
    }
    if(p.intent==='project_link'){
      const e=p.entities;
      if(e.candidates.length===1){
        state.pending={kind:'project_link',entities:{...e,recordId:e.candidates[0].id},risk:'mid'};
        pushSys(`<b>将记录关联到项目</b><div class="nl-target">${esc(e.candidates[0].date)} ${esc(e.candidates[0].title)} → <b>${esc(e.project)}</b></div><div class="nl-risk mid">中风险：修改记录的项目字段并建立资料关联</div>`,[{id:'confirm',label:'确认关联',cls:'primary'},{id:'cancel',label:'取消'}]);
      }else{
        state.pending={kind:'project_link_pick',entities:e,risk:'mid'};
        pushSys(`<b>请选择要关联到「${esc(e.project)}」的记录</b><div class="nl-list pick">${e.candidates.map((c,i)=>`<div><button class="small pickbtn" data-nlact="pick" data-idx="${i}">选择</button><b>${esc(c.date)} ${esc(c.title)}</b></div>`).join('')}</div>`);
      }
      return renderPanel();
    }
    if(p.intent==='project_stage'){
      const e=p.entities;state.pending={kind:'project_stage',entities:e,risk:'mid'};
      const pj=db().projects.find(x=>x.id===e.projectId)||{};
      pushSys(`<b>将更新项目阶段</b><div class="nl-target">${esc(e.project)}：${esc(pj.stage||'未设置')} → <b>${esc(e.stage)}</b></div><div class="nl-risk mid">中风险：修改项目阶段，可撤销</div>`,[{id:'confirm',label:'确认更新',cls:'primary'},{id:'cancel',label:'取消'}]);
      return renderPanel();
    }
    pushSys(p.reply||'暂时无法执行，请换个说法或使用表单操作。');
    renderPanel();
  }

  function confirmPending(){
    const p=state.pending;if(!p)return;
    /* 读取预览表单编辑后的值 */
    const vals={};$$('#nlBody [data-nlfield]').forEach(el=>{vals[el.dataset.nlfield]=el.value});
    const e=Object.assign({},p.entities,vals);
    if(p.kind==='add_record'){
      if(!e.title||!e.title.trim()){pushSys('⚠️ 标题不能为空，请填写后再确认。');return renderPanel()}
      const r=doAddRecord(e);state.pending=null;pushSys(r.html,[{id:'undo:'+r.opId,label:'撤销此操作'}]);
    }
    else if(p.kind==='add_material'){const r=doAddMaterial(e);state.pending=null;pushSys(r.html)}
    else if(p.kind==='modify'){const r=doModify(e.recordId,e.field,e.value);state.pending=null;pushSys(r.html,r.opId?[{id:'undo:'+r.opId,label:'撤销此修改'}]:[])}
    else if(p.kind==='delete'){const r=doDelete(e.recordId);state.pending=null;pushSys(r.html,[{id:'goto-recycle',label:'去回收站查看'}])}
    else if(p.kind==='project_new'){if(!e.name||!e.name.trim()){pushSys('⚠️ 项目名称不能为空');return renderPanel()}const r=doProjectNew(e);state.pending=null;pushSys(r.html,[{id:'undo:'+r.opId,label:'撤销此操作'}])}
    else if(p.kind==='project_link'){const r=doLink(e.recordId,e.project,e.projectId);state.pending=null;pushSys(r.html,[{id:'undo:'+r.opId,label:'撤销此操作'}])}
    else if(p.kind==='project_stage'){const r=doProjectStage(e.projectId,e.stage);state.pending=null;pushSys(r.html,[{id:'undo:'+r.opId,label:'撤销此操作'}])}
    else if(p.kind==='word_add'){const r=doWordAdd(vals.word);state.pending=null;pushSys(r.html,r.opId?[{id:'undo:'+r.opId,label:'撤销'}]:[])}
    refresh();renderPanel();
  }
  function pickCandidate(idx){
    const p=state.pending;if(!p)return;
    const c=p.entities.candidates[idx];if(!c)return;
    if(p.kind==='modify_pick'){
      const e=p.entities;state.pending={kind:'modify',entities:{...e,recordId:c.id},risk:'mid'};
      const r=db().records.find(x=>x.id===c.id)||{};
      pushSys(`<b>将修改这条记录</b><div class="nl-target">${esc(r.date)} ${esc(r.title)}</div>${previewFields([{key:'value',label:'新的'+e.label,value:Array.isArray(e.value)?e.value.join('、'):(typeof e.value==='boolean'?(e.value?'是':'否'):e.value),type:'textarea'}])}<div class="nl-diff"><div><span>修改前</span>${esc(String(e.field==='public'?(r.public?'公开':'私密'):(r[e.field]??'空')))}</div></div>`,[{id:'confirm',label:'确认修改',cls:'primary'},{id:'cancel',label:'取消'}]);
    }else if(p.kind==='delete_pick'){
      state.pending={kind:'delete',entities:{...p.entities,recordId:c.id},risk:'high'};
      pushSys(`<b>⚠️ 即将删除</b><div class="nl-target">${esc(c.date)} ${esc(c.title)}</div><div class="nl-risk high">高风险：需二次确认，删除后可恢复</div>`,[{id:'confirm',label:'确认删除',cls:'danger'},{id:'cancel',label:'取消'}]);
    }else if(p.kind==='project_link_pick'){
      state.pending={kind:'project_link',entities:{...p.entities,recordId:c.id},risk:'mid'};
      pushSys(`<b>将关联</b><div class="nl-target">${esc(c.date)} ${esc(c.title)} → <b>${esc(p.entities.project)}</b></div>`,[{id:'confirm',label:'确认关联',cls:'primary'},{id:'cancel',label:'取消'}]);
    }
    renderPanel();
  }

  /* ============================================================
   * 五、面板 UI
   * ============================================================ */
  function msgHTML(m){
    if(m.role==='user')return `<div class="nl-msg user"><div class="nl-bubble">${esc(m.text)}</div></div>`;
    const armed=!!(state.pending&&state.pending.confirmArmed);
    const acts=(m.actions||[]).map(a=>{
      let id=a.id,label=a.label,cls=a.cls||'';
      if(id==='confirm'&&armed){id='confirm2';label='再次确认删除';cls='danger'}
      return `<button class="small ${cls}" data-nlact="${esc(id)}">${esc(label)}</button>`;
    }).join('');
    return `<div class="nl-msg sys"><div class="nl-card">${m.html}${acts?`<div class="nl-acts">${acts}</div>`:''}</div></div>`;
  }
  function renderPanel(){
    const body=$('#nlBody');if(!body)return;
    if(!state.messages.length){
      body.innerHTML=`<div class="nl-welcome"><div class="nl-wicon">${I.sparkles||''}</div><b>AI智能工作指令</b><p>直接告诉系统你想做什么，系统帮你完成记录、查询、修改、整理和分析。</p>
        <div class="nl-hints">${EX_CHIPS.map(c=>`<button class="nl-hint" data-nlact="hint" data-text="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <p class="muted">当前为本地规则引擎：真实执行、关键信息缺失会追问、中高风险先预览确认、所有修改可撤销。配置大模型后可增强语义理解。</p></div>`;
    }else body.innerHTML=state.messages.map(msgHTML).join('');
    body.scrollTop=body.scrollHeight;
    const mi=$('#nlModelInfo');
    if(mi)mi.textContent=(window.PMCAI&&window.PMCAI.available&&window.PMCAI.available())?('模型：'+(window.PMCAI.defaultName?window.PMCAI.defaultName():'已配置')):'AI 增强未启用 · 本地规则引擎';
  }
  function open(prefill){
    if(!$('#nlPanel'))buildPanel();
    state.open=true;document.body.classList.add('nl-open');
    const p=$('#nlPanel');p.classList.add('open');
    if(prefill){$('#nlInput').value=prefill}
    setTimeout(()=>$('#nlInput')&&$('#nlInput').focus(),60);
    renderPanel();
  }
  function close(){state.open=false;document.body.classList.remove('nl-open');const p=$('#nlPanel');if(p)p.classList.remove('open')}
  function buildPanel(){
    const el=document.createElement('div');
    el.innerHTML=`<div class="nl-mask" id="nlMask"></div>
    <aside class="nl-panel" id="nlPanel" role="dialog" aria-label="AI智能工作指令">
      <div class="nl-head"><div class="nl-title"><span class="nl-logo">${I.sparkles||''}</span><div><b>AI智能工作指令</b><div class="nl-sub">直接告诉系统你想做什么，系统帮你完成记录、查询、修改、整理和分析</div></div></div>
        <div class="nl-headact"><button class="small" id="nlHistoryBtn">${I.clock||''} 历史</button><button class="small" id="nlClearBtn">清空</button><button class="small" id="nlCloseBtn">✕</button></div></div>
      <div class="nl-body" id="nlBody"></div>
      <div class="nl-inputwrap">
        <div class="nl-chips">${EX_CHIPS.slice(0,4).map(c=>`<button class="nl-chip" data-nlact="hint" data-text="${esc(c)}">${esc(c.length>22?c.slice(0,22)+'…':c)}</button>`).join('')}</div>
        <textarea id="nlInput" rows="2" placeholder="告诉我你想做什么，例如：记录今天的新品进度、修改昨天的工作记录、生成本周周报……"></textarea>
        <div class="nl-sendrow"><span class="muted" id="nlModelInfo">本地规则引擎（未配置大模型）</span><span class="nl-tip">Enter 发送 · Shift+Enter 换行</span><button class="primary" id="nlSend">发送 ↵</button></div>
      </div>
    </aside>`;
    document.body.appendChild(el);
    $('#nlMask').onclick=close;
    $('#nlCloseBtn').onclick=close;
    $('#nlClearBtn').onclick=()=>{state.messages=[];state.pending=null;renderPanel()};
    $('#nlHistoryBtn').onclick=()=>{
      const h=histGet().slice(0,20);
      pushSys(`<b>最近指令</b><div class="nl-list">${h.map(x=>`<div><button class="small" data-nlact="hint" data-text="${esc(x.text)}">再用</button><span>${esc(x.text)}</span><em>${esc((x.at||'').slice(5,16).replace('T',' '))}</em></div>`).join('')||'<div class="muted">暂无历史</div>'}</div>`);
      renderPanel();
    };
    $('#nlSend').onclick=()=>send();
    $('#nlInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}});
    /* 面板内动作委托 */
    $('#nlPanel').addEventListener('click',e=>{
      const b=e.target.closest('[data-nlact]');if(!b)return;
      const act=b.dataset.nlact;
      if(act==='hint'){const i=$('#nlInput');i.value=b.dataset.text;i.focus();return}
      if(act==='confirm'){
        /* 高风险操作必须二次确认：第一次点击只进入“待二次确认”状态 */
        if(state.pending&&state.pending.risk==='high'&&!state.pending.confirmArmed){
          state.pending.confirmArmed=true;
          pushSys('⚠️ 这是高风险操作（删除）。请再点击一次「再次确认删除」才会执行；点「取消」可放弃。');
          renderPanel();return;
        }
        confirmPending();return;
      }
      if(act==='confirm2'){confirmPending();return}
      if(act==='cancel'){state.pending=null;pushSys('已取消，未执行任何修改。');renderPanel();return}
      if(act==='pick'){pickCandidate(+b.dataset.idx);return}
      if(act==='review-done'){const r=markReviewed();pushSys(r.html);refresh();renderPanel();return}
      if(act==='goto-daily'){close();N().navigate('v22-daily');return}
      if(act==='goto-weekly'){close();N().navigate('v22-weekly');return}
      if(act==='goto-star'){close();N().navigate('v22-star');return}
      if(act==='goto-recycle'){close();N().navigate('v22-recycle');return}
      if(act==='copy-last'){const last=[...state.messages].reverse().find(m=>m.role==='sys');if(last){const tmp=document.createElement('div');tmp.innerHTML=last.html;window.PMCP2.copyText(tmp.innerText||tmp.textContent||'')}return}
      if(act.startsWith('undo:')){const id=act.slice(5);const r=S().undoById(id);pushSys(r.ok?'↩️ '+esc(r.msg):'⚠️ '+esc(r.msg));refresh();renderPanel();return}
    });
  }
  function send(){
    const i=$('#nlInput');if(!i)return;
    const text=i.value.trim();if(!text)return;
    i.value='';handle(text);
  }
  /* 全局绑定：顶部指令条 / 首页卡片 / Enter */
  function bindGlobal(){
    /* 用 document 级委托，避免每次重渲染丢失绑定 */
    if(bindGlobal._done)return;bindGlobal._done=true;
    document.addEventListener('click',e=>{
      const t=e.target;
      if(t.id==='v22GlobalSend'||t.id==='homeAISend'){e.preventDefault();e.stopPropagation();
        const src=t.id==='homeAISend'?$('#homeAIInput'):$('#v22GlobalInput');
        const v=src?src.value.trim():'';open();if(v){src.value='';handle(v)}return}
      if(t.id==='v22GlobalHistory'){e.preventDefault();open();setTimeout(()=>$('#nlHistoryBtn')&&$('#nlHistoryBtn').click(),80);return}
    },true);
    document.addEventListener('keydown',e=>{
      const t=e.target;
      if((t.id==='v22GlobalInput'||t.id==='homeAIInput')&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();
        const v=t.value.trim();open();if(v){t.value='';handle(v)}}
      if(e.key==='Escape'&&state.open)close();
    });
    /* 首页卡片 textarea 自动聚焦提示不需要额外绑定 */
  }

  window.PMCNL={open,close,send,handle,parse,bindGlobal,state,renderPanel,
    get pending(){return state.pending}};
})();
