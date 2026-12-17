/* ============================================================
 * PMC 个人智能工作台 V2.2 · 云端版 AI 模块 (v22-ai.js)  V2.3
 * 本次升级（针对“只会原样复读本地素材、不会加工”的问题）：
 *   1) 修通链路：请求同时带 Authorization / X-Password / body.password 三种凭证，
 *      兼容 Node(Render) 与 Cloudflare Workers 两套中转；测试连接 maxTokens 提到 512
 *      （deepseek 类是思考型模型，16 个 token 会被思考过程吃光）
 *   2) 重写系统提示：角色 + 专业加工授权 + 事实边界 + 输出纪律
 *   3) 新增「写作标准库」集合 d.standards：日报/周报/STAR/问题闭环/PMC口径/岗位对标
 *      生成时按场景自动注入 → 这是“标准化写法”的来源
 *   4) 新增「提示词生成器」页：让 AI 产出可复用提示词并一键存入 aiPrompts
 *   5) 上下文扩容：记录/素材/计划/节点/订单/词汇/面试/SOP 全量可选，单条 200 字、总量 6000 字
 *   6) 交互增强：小助手支持「补充要求」；本地快照按钮改名，避免和 AI 输出混淆
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-p2.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const esc=s=>S().esc(s),db=()=>S().db(),save=()=>S().save(),persist=()=>S().persist(),toast=m=>S().toast(m);
  const uid=p=>S().uid(p),T=()=>S().TODAY();
  const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const head=(t,s)=>C().head(t,s);
  const empty=(t,sub)=>`<div class="empty"><b>${esc(t)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
  const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
  const R=(id,g,t,fn)=>N().registerPage(id,{group:g,title:t,render:fn});
  const val=(id,d='')=>{const e=$(id);return e?e.value:d};
  const on=(a,fn)=>S().on(a,fn);
  const clone=x=>S().clone(x);
  const REFRESH=()=>N().renderMain();
  const CAPS=['通用对话','长文本分析','结构化提取','标准格式生成','提示词生成','多轮改写'];
  const cut=(s,n)=>{s=String(s||'');return s.length>n?s.slice(0,n)+'…':s};
  const I=window.PMCICONS||{};

  /* ============================================================
   * 〇、导航挂载（页面必须出现在 NAVTREE 才能被路由）
   * ============================================================ */
  function injectNav(){
    try{
      const tree=N()&&N().NAVTREE;if(!tree)return;
      const g=tree.find(x=>x.id==='g8')||tree.find(x=>x.items&&x.items.some(i=>i.id==='v22-aihome'));
      if(!g)return;
      const add=(id,t)=>{if(!g.items.some(i=>i.id===id))g.items.push({id,t})};
      add('v22-standards','写作标准库');
      add('v22-ai-promptgen','提示词生成器');
    }catch{}
  }
  injectNav();

  /* ============================================================
   * 一、提示词内核（角色 / 事实边界 / 输出纪律）
   * ============================================================ */
  const SYS=[
    '你是「PMC 个人智能工作台」内置的资深 PMC / 供应链计划专家助理，同时具备项目经理、简历顾问与英语教练的能力。',
    '服务对象是一名消费电子制造企业的 PMC（生产计划与物料控制）从业者，日常工作涉及 BOM、齐套、排产、交期跟催、新品试产与跨部门协同。',
    '',
    '【事实边界】',
    '1. 事实与数据只能来自「参考资料」和「写作标准」。不得虚构数字、客户名、项目名、日期、人名。',
    '2. 但你必须做专业加工：归纳分类、计算比例与差值、判断优先级、识别风险、补齐专业表述、按标准格式重写。这些是正常工作，不属于编造。',
    '3. 确实缺失且影响结论的关键信息，用一行「（待确认：xxx）」集中标注，不要每段都写“待补充”。',
    '',
    '【写作标准】',
    '- 若提供了「写作标准」段落，必须严格按它的结构、口径与用词输出，不得自行改动章节顺序。',
    '- 若没有对应标准，使用通用标准：结论先行 → 分条陈述 → 每条“动作 + 对象 + 结果”；能用数字就用数字；不用“大概/可能/一些/差不多”等模糊词。',
    '',
    '【输出纪律】',
    '- 中文输出；用 Markdown 分层（## / 有序列表）；段落之间空一行。',
    '- 不要寒暄、不要复述我的问题、不要解释你在做什么、不要说“以下是”。',
    '- 直接给可交付内容，我要能整段复制进日报、周报、简历或邮件。',
    '- 篇幅服从任务要求；没有要求时，一个任务不超过 600 字。'
  ].join('\n');

  /* 各场景的输出格式（追加在任务后面，强制结构） */
  const OUTFMT={
    daily:'【输出格式】按三段输出：一、今日工作完成情况（每条：动作+对象+结果，含数字）；二、今日问题及处理情况（问题→原因→措施→状态）；三、下一步工作计划（动词开头+对象+时间点）。',
    weekly:'【输出格式】开头一行写本周关键数字（本周记录 N 条 / 闭环问题 N 个 / 推进节点 N 个 / 完成学习 N 项）。然后四部分输出：一、本周成果（按项目分组，每条写 动作+对象+结果+量化影响）；二、问题及改善（问题→原因→措施→状态）；三、风险与下周计划（下周 3~5 条，动词开头+明确对象+明确时间点）；四、可分享的小结（一句结论+一条可复用做法）。',
    todo:'【输出格式】按四部分输出：一、任务理解（一句话复述目标与交付物；若与原表述有偏差先指出）；二、拆解结果（编号列表，每条包含：任务名｜交付物｜前置依赖｜预计耗时｜建议截止日｜优先级 P0/P1/P2｜责任人或协作方，未知写“（待确认：xxx）”）；三、关键路径（哪几条决定整体完成时间，为什么）；四、风险与卡点（可能卡在哪、提前做什么）。必须拆到“一个人一天内能独立完成”的粒度，禁止出现“跟进一下”“关注进度”这类不可执行动作。',
    minutes:'【输出格式】按五部分输出：一、会议信息（主题、时间、参会人、主持人，缺失写“（待确认：xxx）”）；二、结论与决议（编号，每条一句话，写清“定了什么”）；三、待办事项（逐条：事项｜责任人｜截止时间｜验收标准）；四、争议与未决项（谁有不同意见、卡在哪、下次什么时候讨论）；五、风险提示（可能影响交期、成本、协同的点）。只使用原文信息，不要补写原文没有的讨论内容。',
    achv:'【输出格式】按 STAR 输出：S 情境（一句话）、T 任务、A 行动（≤3 条，动词开头）、R 结果（必须量化，无精确值写可核对范围并注明口径）。最后一行给一句话摘要（≤30字，可直接进简历）。',
    issue:'【输出格式】按四段输出：问题（现象+时间+影响范围）、原因（直接原因与根因分开）、措施（临时对策与长期对策，各带责任人/时间）、状态（待处理/处理中/已闭环/已升级+下一检查点）。最后给优先级与理由。',
    retro:'【输出格式】按六段输出：目标、实际结果、差距、原因、改进措施、可复用经验。差距必须量化。',
    resume:'【输出格式】输出 3~6 条简历要点：动词开头、含数字或可核对范围、每条≤30字、不夸大；再给一行“可补充证据”提示我补什么材料。',
    interview:'【输出格式】输出 3~5 个面试问题（从我的真实经历出发），每题给：考察点、基于我经历的答题要点（STAR 四句）、可能的追问及应对。',
    english:'【输出格式】输出三块：1. 英文短文（≤80词，A1-A2 水平，主题取自我的工作内容）；2. 中文翻译；3. 3 个供应链词汇（英文+音标+中文释义+例句）。',
    chat:''
  };

  /* ============================================================
   * 二、写作标准库（d.standards · 生成时的“专业母版”）
   * ============================================================ */
  const SCENES=[['all','通用'],['daily','日报'],['weekly','周报'],['todo','待办拆解'],['minutes','会议纪要'],['star','成果卡/STAR'],['issue','问题分析'],['retro','复盘'],['resume','简历'],['interview','面试'],['english','英语'],['chat','对话']];
  const sceneLabel=k=>{const f=SCENES.find(x=>x[0]===k);return f?f[1]:k};
  const SEED_STD=[
    {id:'STD_DAILY',name:'日报标准写法',scene:'daily',content:
'1. 三段固定结构：一、今日工作完成情况；二、今日问题及处理情况；三、下一步工作计划。\n'+
'2. 每条句式：动词 + 对象 + 结果（含数量/进度/交付物）。例：核对 示范项目A BOM 136 项，确认齐套 132 项，缺料 4 项已下单。\n'+
'3. 问题条目必须闭环四要素：问题现象 → 原因 → 措施 → 当前状态（含责任人/时间）。\n'+
'4. 计划条目必须可执行：动词开头 + 明确对象 + 明确时间点，不写“继续跟进”这类空话。\n'+
'5. 全文不出现“大概、可能、一些、差不多”；数字写具体值。\n'+
'6. 篇幅：完成情况≤6条，问题≤3条，计划≤4条。'},
    {id:'STD_WEEKLY',name:'周报标准写法',scene:'weekly',content:
'1. 开头一行关键数字：本周记录 N 条、闭环问题 N 个、推进节点 N 个、完成学习 N 项。\n'+
'2. 三部分：个人成果 / 问题及改善 / 可分享的小结。\n'+
'3. 成果按项目分组，每条给：动作 + 结果 + 量化影响（提前/延后天数、齐套率、准交率、成本、工时）。\n'+
'4. 问题用「问题→原因→措施→状态」四段式，并注明是否已闭环。\n'+
'5. 小结写方法论，不写流水账：一句结论 + 一条可复用做法。'},
    {id:'STD_TODO',name:'待办拆解标准',scene:'todo',content:
'1. 先写任务理解：目标是什么、最终交付物是什么、由谁验收。\n'+
'2. 拆到可执行粒度：每条待办一个人一天内能独立完成，动词开头。\n'+
'3. 每条待办必须写全七项：任务名｜交付物｜前置依赖｜预计耗时（小时）｜建议截止日｜优先级 P0/P1/P2｜责任人或协作方。\n'+
'4. 优先级口径：P0=阻塞交期或产线，48 小时内必须有动作；P1=影响一周内节点；P2=可按周推进。\n'+
'5. 标出关键路径：哪 2~3 条直接决定整体完成时间。\n'+
'6. 写风险与卡点：可能卡在哪、提前一天要做什么。\n'+
'7. 禁止出现“跟进一下”“持续关注”“加强沟通”这类不可执行动作；无法确定的信息写“（待确认：xxx）”。'},
    {id:'STD_MINUTES',name:'会议纪要标准',scene:'minutes',content:
'1. 会议信息四要素：主题、时间、参会人、主持人；缺失项写“（待确认：xxx）”，不要编造。\n'+
'2. 结论与决议：只写“定了什么”，每条一句话，编号；没有形成结论的写进争议项，不放进决议。\n'+
'3. 待办事项：每条必须有责任人、截止时间、验收标准；责任人未明确的写“待指派”，不要默认给某个人。\n'+
'4. 争议与未决项：谁有不同意见、卡在什么条件上、下次什么时候讨论。\n'+
'5. 风险提示：指向交期、齐套、成本、跨部门协同的具体影响。\n'+
'6. 不写会议过程的客套与讨论细节，不复述发言，不补充原文没有的信息。\n'+
'7. 全文控制在 500 字内，便于直接发群或邮件。'},
    {id:'STD_STAR',name:'成果卡 STAR 标准',scene:'star',content:
'1. S 情境：一句话交代背景（项目、规模、时间）。\n'+
'2. T 任务：我负责的具体目标与约束（交期、成本、资源）。\n'+
'3. A 行动：≤3 条，动词开头，写我本人做的动作与方法，不写团队泛泛而谈。\n'+
'4. R 结果：必须量化——齐套率、准交率、提前天数、库存周转、节省工时/成本；无精确数字时写可核对的范围并注明口径。\n'+
'5. 最后一行一句话摘要（≤30字），可直接放简历。'},
    {id:'STD_ISSUE',name:'问题闭环标准',scene:'issue',content:
'1. 问题：现象 + 发生时间 + 影响范围（订单/产线/客户）。\n'+
'2. 原因：区分直接原因与根因（人机料法环；计划-采购-生产-品质）。\n'+
'3. 措施：分临时对策与长期对策，各写责任人与完成时间。\n'+
'4. 状态：待处理 / 处理中 / 已闭环 / 已升级，并写下一检查点。\n'+
'5. 优先级判断与理由：影响交期（高）> 影响成本（中）> 影响效率（低）。'},
    {id:'STD_TERMS',name:'PMC 口径与术语',scene:'all',content:
'写作时统一使用以下口径：\n'+
'- 齐套率 = 已齐套物料项数 ÷ BOM 应齐套项数 × 100%\n'+
'- 准交率 = 按期交付订单数 ÷ 应交付订单数 × 100%\n'+
'- 物料状态四分类：未下单 / 在途 / 已到未检 / 已入库（跟催动作各不相同）\n'+
'- 生产节点：备料 → SMT → 组装 → 测试 → 包装\n'+
'- 新品阶段：EVT / DVT / PVT / MP\n'+
'- 风险三级：影响交期（高）/ 影响成本（中）/ 影响效率（低）'},
    {id:'STD_ABILITY',name:'PMC 岗位能力对标',scene:'all',content:
'PMC 四项核心能力（用于自评、差距分析与提升计划）：\n'+
'1. 计划能力：MPS/MRP 逻辑、排产优先级、产能负荷平衡。\n'+
'2. 物料能力：BOM 层级与替代料、采购提前期、安全库存、齐套与缺料跟催。\n'+
'3. 协同能力：产销协调、异常升级、跨部门确认留痕。\n'+
'4. 数据能力：齐套率/准交率/周转率计算、Excel 透视表与条件格式预警。\n'+
'写能力相关内容时按：能力项 → 当前水平（了解/掌握/熟练/可带人）→ 证据（做过什么）→ 差距 → 提升动作。'}
  ];
  function standards(){
    const d=S().ensure();
    if(!Array.isArray(d.standards))d.standards=SEED_STD.map(x=>Object.assign({on:true,builtin:true},clone(x)));
    return d.standards;
  }
  function standardsText(scene){
    const list=standards().filter(s=>s.on!==false&&(!s.scene||s.scene==='all'||s.scene===scene));
    let out='';
    for(const s of list){
      const block='## '+s.name+'\n'+(s.content||'')+'\n\n';
      if((out+block).length>3200)break;
      out+=block;
    }
    return out.trim();
  }

  /* ============================================================
   * 三、后端配置（三种凭证同时发送，兼容 Node 与 Workers）
   * ============================================================ */
  const BKEY='pmc_v22_backend';
  /* 两种可选方式：mode='key'（浏览器用你自己的 API Key 直连）/ mode='gateway'（你自己的中转网关）
   * 默认 'off'，不配置、不请求；公开版没有任何公共网关或公共 Key。 */
  function defBackend(){
    const d=window.PMC_DEFAULT_BACKEND||{};
    return {baseUrl:normUrl(d.baseUrl),password:String(d.password||'')};
  }
  function normUrl(u){return String(u||'').trim().replace(/\/+$/,'')}
  function stored(){
    let b={};
    try{b=JSON.parse(localStorage.getItem(BKEY)||'{}')}catch{b={}}
    return b||{};
  }
  function backend(){
    const def=defBackend(),s=stored();
    const mode = (s.mode==='key'||s.mode==='gateway'||s.mode==='off') ? s.mode
      : (s.apiKey?'key':(s.baseUrl?'gateway':'off'));
    if(mode==='off')return {mode:'off',baseUrl:'',password:'',apiKey:'',model:'',verifiedAt:'',verifiedModel:'',verifiedSig:'',fromDefault:false};
    const baseUrl = normUrl(s.baseUrl) || (mode==='gateway'?def.baseUrl:'');
    return {
      mode,
      baseUrl,
      password: mode==='gateway' ? (String(s.password||'').trim()||def.password) : '',
      apiKey: mode==='key' ? String(s.apiKey||'').trim() : '',
      model: String(s.model||'').trim(),
      verifiedAt: s.verifiedAt||'',
      verifiedModel: s.verifiedModel||'',
      verifiedSig: s.verifiedSig||'',
      fromDefault: mode==='gateway' && !normUrl(s.baseUrl) && !!def.baseUrl
    };
  }
  /* 配置指纹：地址/模型/Key 任一改动，都视为“未验证”，必须重新测试 */
  function sigOf(b){return [b.mode,b.baseUrl,b.model,(b.apiKey||'').slice(-6),b.password?'1':'0'].join('|')}
  function isVerified(){
    const b=backend();
    return b.mode!=='off' && !!b.verifiedAt && b.verifiedSig===sigOf(b);
  }
  function available(){return isVerified()}
  function setBackend(cfg){
    const mode=cfg.mode==='key'?'key':(cfg.mode==='gateway'?'gateway':'off');
    if(mode==='off'){localStorage.removeItem(BKEY);return}
    localStorage.setItem(BKEY,JSON.stringify({
      mode,
      baseUrl:normUrl(cfg.baseUrl),
      password:mode==='gateway'?String(cfg.password||'').trim():'',
      apiKey:mode==='key'?String(cfg.apiKey||'').trim():'',
      model:mode==='key'?String(cfg.model||'').trim():'',
      verifiedAt:cfg.verifiedAt||'',verifiedModel:cfg.verifiedModel||'',verifiedSig:cfg.verifiedSig||''
    }));
  }
  function markVerified(model){
    const b=backend();
    if(b.mode==='off')return;
    setBackend({...b,verifiedAt:new Date().toISOString(),verifiedModel:model||b.model||'（网关）',verifiedSig:sigOf(b)});
    try{document.dispatchEvent(new Event('pmc-ai-changed'))}catch(e){}
  }
  function statusText(){
    const b=backend();
    if(b.mode==='off')return 'AI 增强未启用，基础功能可以正常使用。';
    if(isVerified())return 'AI 增强已连接（实测通过）：'+(b.mode==='key'?(b.verifiedModel||b.model):'你的中转网关');
    return '已填写配置但未通过测试：AI 仍为不可用，基础功能不受影响。';
  }
  function defaultConfig(){const b=backend();return available()?{id:'BACKEND',name:b.mode==='key'?'本机 Key':'后端中转',model:b.verifiedModel||b.model||'',baseUrl:b.baseUrl}:null}
  function defaultName(){return available()?(backend().mode==='key'?(backend().verifiedModel||backend().model||'本机 Key'):'后端中转'):''}
  function maskKey(k){if(!k)return'（未填写）';if(k.length<=4)return'••••';return k.slice(0,2)+'••••••'+k.slice(-2)}
  /* 调用记录：P1 批准的最小字段集（scene/confirmed 之外不新增任何键）
     不保存提示词正文、响应正文、API Key。confirmed 只记真实确认状态（默认 false）。 */
  function logCall(ok,ms,chars,err,scene){
    const rec={id:uid('CALL'),at:new Date().toISOString(),configId:'BACKEND',model:'服务端配置',
      scene:String(scene||'unknown'),confirmed:false,ok:!!ok,latency:Number(ms||0),
      promptChars:Number(chars||0),error:String(err||'').slice(0,200)};
    const SVC=window.PMCAISVC;
    if(SVC&&SVC.usage&&SVC.usage.log){
      /* 统一走服务层 usageLog，避免两套字段口径 */
      return SVC.usage.log({scene:rec.scene,confirmed:false,ok:rec.ok,latency:rec.latency,promptChars:rec.promptChars,error:rec.error});
    }
    const d=S().ensure();
    d.aiCallLogs.unshift(rec);
    if(d.aiCallLogs.length>120)d.aiCallLogs.length=120;
    persist();
    return rec;
  }
  /* 统一调用入口：支持「本机 Key 直连」与「自己的中转网关」两种方式 */
  async function call(messages,opts={}){
    const scene=opts.scene||'unknown';
    const emit=rec=>{try{if(typeof opts.onLog==='function')opts.onLog(rec)}catch(e){}};
    const b=backend();
    if(b.mode==='off')throw new Error('AI 增强未启用（基础功能不受影响）');
    if(!b.baseUrl)throw new Error('未填写服务地址，请到「系统设置 → AI后端配置」填写');
    if(b.mode==='key'&&!b.apiKey)throw new Error('未填写 API Key');
    if(b.mode==='key'&&!b.model)throw new Error('未填写模型名');
    const ctrl=new AbortController();
    if(opts.signal)opts.signal.addEventListener('abort',()=>ctrl.abort());
    const to=setTimeout(()=>ctrl.abort(),Math.max(5,opts.timeout||90)*1000);
    const t0=Date.now(),chars=JSON.stringify(messages).length;
    const maxTok=Number(opts.maxTokens||(b.mode==='key'?2048:4096)), temp=Number(opts.temperature??0.6);
    const url=b.mode==='key'?(/\/chat\/completions$/i.test(b.baseUrl)?b.baseUrl:b.baseUrl+'/chat/completions'):(b.baseUrl+'/api/chat');
    const headers={'Content-Type':'application/json'};
    let body;
    if(b.mode==='key'){
      headers.Authorization='Bearer '+b.apiKey;
      body={model:b.model,messages,temperature:temp,max_tokens:maxTok,stream:false};
    }else{
      headers.Authorization='Bearer '+b.password;
      body={password:b.password,messages,temperature:temp,max_tokens:maxTok};
    }
    try{
      const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),signal:ctrl.signal});
      const txt=await r.text();
      let data;try{data=JSON.parse(txt)}catch{throw new Error('服务返回的不是有效 JSON（'+txt.slice(0,120)+'）')}
      if(!r.ok){
        const em=(data&&data.error&&(data.error.message||data.error.type))||('HTTP '+r.status);
        if(r.status===401||r.status===403)throw new Error('API Key / 密码无效或没有权限（'+r.status+'）：'+em);
        if(r.status===404)throw new Error('地址或模型名不对（404）：'+em);
        if(r.status===429)throw new Error('额度不足或被限流（429）：'+em+'。可能已产生费用，请到服务商后台核对。');
        throw new Error(em);
      }
      const content=data&&data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content;
      if(!content||!String(content).trim()){
        const rt=data&&data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.reasoning_content;
        throw new Error(rt?'模型只输出了思考过程、正文为空（token 被思考耗尽），请重试或把输出要求写得更具体':'服务返回内容为空');
      }
      emit(logCall(true,Date.now()-t0,chars,'',scene));
      return String(content);
    }catch(e){
      const raw=e.message||'调用失败';
      const netDown=/Failed to fetch|NetworkError|ERR_CONNECTION|load failed|fetch failed/i.test(raw);
      let msg;
      if(e.name==='AbortError')msg='请求超时：模型可能在排队或网络慢，请稍后重试';
      else if(netDown&&b.mode==='key')msg='连不上这个服务：可能它不允许浏览器直接调用（跨域被拦）。本项目不会用代理绕过跨域限制，请换一个支持浏览器直连的服务，或自己部署网关。';
      else if(netDown)msg='连不上你配置的网关（'+b.baseUrl+'）。请检查地址与密码，或到「AI后端配置」关闭——不影响其它功能';
      else msg=raw;
      emit(logCall(false,Date.now()-t0,chars,msg,scene));
      throw new Error(msg);
    }finally{clearTimeout(to)}
  }
  async function testConn(){
    const b=backend();
    if(b.mode==='off')return {ok:false,error:'当前是关闭状态，先填配置再测试'};
    if(!b.baseUrl)return {ok:false,error:'请先填写服务地址'};
    if(b.mode==='key'&&!b.apiKey)return {ok:false,error:'请先填写 API Key'};
    if(b.mode==='key'&&!b.model)return {ok:false,error:'请先填写模型名'};
    const t0=Date.now();
    try{
      const content=await call([{role:'user',content:'只回复两个字：可用'}],{timeout:90,maxTokens:64,temperature:0});
      return {ok:true,ms:Date.now()-t0,content:String(content).slice(0,60),model:b.mode==='key'?b.model:'网关'};
    }catch(e){return {ok:false,ms:Date.now()-t0,error:e.message}}
  }
  async function testAndReport(){
    toast('正在用一次真实请求测试连接…（可能产生极小额度消耗）');
    const r=await testConn();
    if(r.ok){
      try{markVerified(r.model)}catch{}
      toast('✅ 连接成功（'+r.ms+'ms）：'+String(r.content||'').slice(0,20));
    }else{
      toast('❌ 测试未通过：'+r.error);
    }
    REFRESH();
  }

  /* 组装消息：系统角色 + 写作标准 + 参考资料 + 任务（任务放最后，模型对末尾指令最敏感） */
  function buildMessages(scene,task,ctxLines,hist){
    const msgs=[{role:'system',content:SYS}];
    const std=standardsText(scene);
    if(std)msgs.push({role:'system',content:'【写作标准（必须遵守，结构不得改动）】\n'+std});
    const ctx=(ctxLines||[]).filter(Boolean);
    if(ctx.length)msgs.push({role:'system',content:'【参考资料（唯一事实来源）】\n'+ctx.map(t=>'- '+t).join('\n')});
    if(hist&&hist.length)msgs.push(...hist);
    msgs.push({role:'user',content:task});
    return msgs;
  }
  function readable(msgs){
    return msgs.map(m=>'【'+(m.role==='system'?'系统':m.role==='user'?'用户':'助手')+'】\n'+m.content).join('\n\n');
  }

  /* 后端配置卡（AI配置页 + 系统信息页注入共用） */
  function backendCardHTML(compact){
    const b=backend(),st=isVerified();
    const stat=`<div class="notice ${st?'':'warn'}" id="be-status">${st?'✅ ':'⚪ '}${esc(statusText())}</div>`;
    if(compact){
      return `<div class="card" id="be-card"><h3 class="sectiontitle">${I.settings||''} AI 增强（可选）</h3>
        ${stat}
        <p class="muted">基础功能不需要 AI，也不需要任何配置。想启用请到「系统设置 → AI模型配置」。</p>
        <div class="toolbar"><button data-action="v22-be-off">关闭 AI 增强</button></div>
      </div>`;
    }
    return `<div class="card" id="be-card"><h3 class="sectiontitle">${I.settings||''} AI 增强（可选，默认关闭）</h3>
      ${stat}
      <p class="muted">工作记录、项目、日报周报模板、成果卡、简历、英语复习、附件、备份、CSV <b>都不依赖 AI</b>。启用 AI 会消耗<b>你自己的</b>模型额度，可能产生费用。</p>
      <div class="toolbar"><button data-action="v22-be-off">关闭 AI 增强（清除全部配置）</button></div>
    </div>
    <div class="card"><h3 class="sectiontitle">① 用你自己的 API Key（浏览器直连）</h3>
      <div class="field"><label>服务地址 *</label><input id="be-k-url" value="${esc(b.mode==='key'?b.baseUrl:'')}" placeholder="https://api.deepseek.com/v1"></div>
      <div class="field"><label>模型名 *</label><input id="be-k-model" value="${esc(b.mode==='key'?b.model:'')}" placeholder="deepseek-chat"></div>
      <div class="field"><label>API Key *（只存在本机浏览器）</label><input id="be-k-key" type="password" value="${esc(b.mode==='key'?b.apiKey:'')}" placeholder="sk-…" autocomplete="off"></div>
      <div class="toolbar"><button class="primary" data-action="v22-be-ksave">保存并测试</button>
        <button data-action="v22-be-kdel">删除 Key 并关闭 AI</button></div>
      <div class="notice">⚠️ 启用后每次生成都从<b>你的</b>账号扣额度，费用由你自己承担，本项目不代付、不分摊。<br>🔐 Key 存在本机浏览器 localStorage，<b>不是绝对安全</b>：共用电脑/被装插件都可能读到，用完请点「删除 Key」。<br>🚫 浏览器直连要求服务商允许跨域（CORS）；不支持的服务会连不上，本项目<b>不会用代理绕过</b>。</div>
    </div>
    <div class="card"><h3 class="sectiontitle">② 用你自己的中转网关（进阶，可选）</h3>
      <div class="field"><label>网关地址 *</label><input id="be-url" value="${esc(b.mode==='gateway'?b.baseUrl:'')}" placeholder="https://你的网关域名"></div>
      <div class="field"><label>访问密码（你网关的 ACCESS_PASSWORD）</label><input id="be-pass" type="password" value="${esc(b.mode==='gateway'?b.password:'')}" placeholder="自己部署时设置的密码"></div>
      <div class="toolbar"><button class="primary" data-action="v22-be-gsave">保存并测试</button>
        <button data-action="v22-be-gdel">清除网关配置</button></div>
      <div class="notice">接口约定 <code>POST /api/chat</code>。本站<b>不提供、不托管</b>任何公共网关，也不承担其调用费用；没有自建网关就留空。</div>
    </div>`;
  }

  /* ============================================================
   * 四、AI 后端配置页
   * ============================================================ */
  R('v22-aiconfig','系统设置','AI后端配置',()=>{
    const logs=S().ensure().aiCallLogs;
    return `${head('AI后端配置','基础功能默认全开，AI 默认关闭。这里只对接你自己准备的 Key 或网关：Key 存本机浏览器，费用由你承担，本站不提供公共网关、不代付。')}
    ${backendCardHTML(false)}
    <div class="card"><h3 class="sectiontitle">${I.flask||''} 连不上时按顺序看</h3>
      <ol class="steplist">
        <li>先点「保存并测试」：只有<b>实测通过</b>的配置才会显示“已连接”，否则 AI 一律不可用。</li>
        <li>401/403：Key 或密码不对，或该 Key 没有这个模型的权限。</li>
        <li>404：服务地址要多一级或少一级、模型名拼错（如 <code>/v1</code>、<code>deepseek-chat</code>）。</li>
        <li>提示“连不上 / 跨域被拦”：该服务不允许浏览器直连。换一个支持 CORS 的服务，或自己部署网关——<b>不要</b>找公共代理转发。</li>
        <li>429：额度用完或被限流，可能已产生费用，去服务商后台核对。</li>
      </ol></div>
    <div class="card"><h3 class="sectiontitle">${I.history||''} 调用历史与错误记录</h3>
      <p class="muted">仅记录时间、耗时、字符数与错误信息，不保存对话正文。</p>
      <div class="tablewrap keep"><table><thead><tr><th>时间</th><th>结果</th><th>耗时</th><th>请求字符</th><th>错误</th></tr></thead><tbody>
      ${logs.slice(0,30).map(l=>`<tr><td>${esc((l.at||'').slice(5,16).replace('T',' '))}</td><td>${l.ok?badge('成功','ok'):badge('失败','bad')}</td><td>${l.latency}ms</td><td>${l.promptChars}</td><td class="clip">${esc(l.error||'')}</td></tr>`).join('')||`<tr><td colspan="5">${empty('暂无调用记录','每次生成预览或正式输出都会在这里留一条。')}</td></tr>`}
      </tbody></table></div>
      <div class="toolbar"><button data-action="v22-be-clearlogs">清空调用记录</button></div></div>`;
  });
  const COST_WARN='启用前请确认：\n\n· 之后每次 AI 生成都会消耗你自己的模型额度，可能产生费用，费用由你承担；\n· Key 只保存在本机浏览器 localStorage，不是绝对安全，共用电脑请用完删除；\n· 基础功能不依赖 AI，随时可以关闭；\n· 浏览器直连需要服务商支持跨域（CORS），不支持就会连不上。\n\n继续保存并测试连接？';
  on('v22-be-ksave',()=>{
    const baseUrl=normUrl(val('#be-k-url')),model=String(val('#be-k-model')||'').trim(),apiKey=String(val('#be-k-key')||'').trim();
    if(!/^https?:\/\//i.test(baseUrl)){toast('服务地址需以 http(s):// 开头');return}
    if(!model){toast('请填写模型名');return}
    if(!apiKey){toast('请填写 API Key');return}
    if(!confirm(COST_WARN))return;
    setBackend({mode:'key',baseUrl,model,apiKey});
    testAndReport();
  });
  on('v22-be-gsave',()=>{
    let baseUrl=normUrl(val('#be-url')),password=String(val('#be-pass')||'').trim();
    if(/\/api\/chat$/i.test(baseUrl))baseUrl=baseUrl.replace(/\/api\/chat$/i,'');
    if(!/^https?:\/\//i.test(baseUrl)){toast('网关地址需以 http(s):// 开头');return}
    if(!confirm(COST_WARN))return;
    setBackend({mode:'gateway',baseUrl,password});
    testAndReport();
  });
  on('v22-be-kdel',()=>{
    if(!confirm('删除本机保存的 API Key 并关闭 AI 增强？\n\n删除后 AI 立即停止调用，基础功能不受影响。'))return;
    localStorage.removeItem(BKEY);
    try{document.dispatchEvent(new Event('pmc-ai-changed'))}catch(e){}
    toast('已删除 API Key，AI 增强已关闭');
    REFRESH();
  });
  on('v22-be-gdel',()=>{
    if(!confirm('清除网关配置并关闭 AI 增强？'))return;
    localStorage.removeItem(BKEY);
    try{document.dispatchEvent(new Event('pmc-ai-changed'))}catch(e){}
    toast('已清除网关配置，AI 增强已关闭');
    REFRESH();
  });
  on('v22-be-off',()=>{
    if(!confirm('关闭 AI 增强并清除本机保存的 Key / 网关配置？\n\n基础功能不受影响。'))return;
    localStorage.removeItem(BKEY);
    try{document.dispatchEvent(new Event('pmc-ai-changed'))}catch(e){}
    toast('AI 增强已关闭');
    REFRESH();
  });
  on('v22-be-clearlogs',()=>{if(!confirm('清空调用记录？'))return;S().ensure().aiCallLogs=[];save();toast('已清空调用记录');REFRESH()});

  /* ============================================================
   * 五、提示词管理
   * ============================================================ */
  const BUILTIN_PROMPTS=[
    {key:'daily',ver:1,name:'日报生成',content:'基于提供的真实记录生成三段式日报：一、今日工作完成情况；二、今日问题及处理情况；三、下一步工作计划。不得编造。'},
    {key:'weekly',ver:2,name:'周报生成',content:'生成四部分周报：一、本周成果（按项目分组，动作+结果+量化影响）；二、问题及改善（问题→原因→措施→状态）；三、风险与下周计划（3~5条可执行计划，含时间点）；四、可分享的小结（一句结论+一条可复用做法）。开头先写一行关键数字。只使用提供事实。'},
    {key:'todo',ver:1,name:'待办拆解',content:'把一句话目标或一条任务拆成可执行待办：先复述任务理解与交付物，再逐条给出「任务名｜交付物｜前置依赖｜预计耗时｜建议截止日｜优先级P0/P1/P2｜责任人」，标出关键路径与风险卡点。拆到一人一天能独立完成的粒度，不写“跟进一下”。'},
    {key:'minutes',ver:1,name:'会议纪要',content:'把会议原文整理成纪要：一、会议信息（主题/时间/参会人/主持人）；二、结论与决议（只写定了什么）；三、待办事项（事项｜责任人｜截止时间｜验收标准）；四、争议与未决项；五、风险提示。不改写事实、不补写原文没有的内容。'},
    {key:'achv',ver:1,name:'成果提炼(STAR)',content:'用STAR法提炼成果：情境(S)、任务(T)、行动(A)、结果(R，尽量量化)。只使用提供事实。'},
    {key:'issue',ver:1,name:'问题分析',content:'把问题整理为：问题、原因、措施、状态，并给出优先级与下一步建议。'},
    {key:'retro',ver:1,name:'复盘',content:'复盘结构：目标、实际结果、差距、原因、改进措施、可复用经验。'},
    {key:'resume',ver:1,name:'简历优化',content:'把素材改写为简历要点：动词开头、量化结果、每条不超过两行、不夸大。'},
    {key:'interview',ver:1,name:'面试辅导',content:'根据经历生成可能的面试问题，并给出基于真实经历的参考回答要点。'},
    {key:'english',ver:1,name:'英语学习',content:'生成A1-A2水平英语短文（80词内），附中文翻译与3个供应链词汇解释。'}
  ];
  function prompts(){
    const d=S().ensure();
    if(!d.aiPrompts.length){d.aiPrompts=BUILTIN_PROMPTS.map((p,i)=>({id:'PR_'+(i+1),...p,builtin:true,bver:p.ver||1}));return d.aiPrompts}
    /* 内置模板随版本升级：只同步“仍是内置且没被用户改过”的项，新增的内置项自动补齐 */
    let changed=false;const byKey={};d.aiPrompts.forEach(p=>{if(p.key)byKey[p.key]=p});
    BUILTIN_PROMPTS.forEach((bp,i)=>{
      const cur=byKey[bp.key];
      if(!cur){d.aiPrompts.push({id:'PR_'+(i+1),...bp,builtin:true,bver:bp.ver||1});changed=true;return}
      if(cur.builtin&&Number(cur.bver||1)<Number(bp.ver||1)){cur.name=bp.name;cur.content=bp.content;cur.bver=bp.ver||1;changed=true}
    });
    if(changed)save();
    return d.aiPrompts;
  }
  R('v22-aiprompts','系统设置','AI提示词管理',()=>{
    const ps=prompts();
    return `${head('AI提示词管理','内置提示词可复制为自定义版本再修改；业务 AI 页面默认使用对应提示词')}
    <div class="card"><div class="toolbar"><button class="primary" data-action="v22-ai-pr-new">＋ 新增提示词</button>
      <button data-action="v22-ai-pr-reset">恢复内置</button>
      <button data-action="v22-ai-pr-gen">${I.sparkles||''} 用 AI 生成一条提示词</button></div>
    ${ps.map(p=>`<div class="card promptcard"><div class="rowitem"><div><b>${esc(p.name)}</b> ${p.builtin?badge('内置','info'):badge('自定义','ok')}<div class="muted">${esc(p.key||'')}</div></div>
      <span class="nowrap"><button class="small" data-action="v22-ai-pr-edit" data-id="${esc(p.id)}">编辑</button>
      <button class="small" data-action="v22-ai-pr-copy" data-id="${esc(p.id)}">复制</button>
      <button class="small danger" data-action="v22-ai-pr-del" data-id="${esc(p.id)}">删除</button></span></div>
      <pre class="promptpre">${esc(p.content)}</pre></div>`).join('')}</div>`;
  });
  function promptForm(p){
    const m=C().modal({title:p?'编辑提示词':'新增提示词',html:`<form id="prform">
      <div class="field"><label>名称 *</label><input name="name" required value="${esc(p?.name||'')}"></div>
      <div class="field"><label>标识（可选）</label><input name="key" value="${esc(p?.key||'')}" placeholder="例如：daily"></div>
      <div class="field"><label>提示词内容 *</label><textarea name="content" rows="10" required>${esc(p?.content||'')}</textarea></div>
      <div class="toolbar"><button class="primary">保存</button><button type="button" id="prcancel">取消</button></div></form>`});
    m.querySelector('#prcancel').onclick=()=>m.remove();
    m.querySelector('#prform').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);
      const data={name:f.get('name').trim(),key:f.get('key').trim(),content:f.get('content')};
      if(!data.name||!data.content){toast('名称和内容不能为空');return}
      if(p){const before=clone(p);Object.assign(p,data,{builtin:false});S().logOp({source:'提示词',action:'修改提示词',entityType:'提示词',entityId:p.id,before,after:clone(p),summary:p.name})}
      else{const rec={id:uid('PR'),...data,builtin:false};S().ensure().aiPrompts.unshift(rec);S().logOp({source:'提示词',action:'新增提示词',entityType:'提示词',entityId:rec.id,before:null,after:clone(rec),summary:rec.name})}
      save();m.remove();toast('提示词已保存');REFRESH()};
  }
  on('v22-ai-pr-new',()=>promptForm(null));
  on('v22-ai-pr-edit',id=>{const p=prompts().find(x=>x.id===id);if(p)promptForm(p)});
  on('v22-ai-pr-copy',id=>{const p=prompts().find(x=>x.id===id);if(!p)return;const rec={...clone(p),id:uid('PR'),name:p.name+'（副本）',key:'',builtin:false};S().ensure().aiPrompts.unshift(rec);save();toast('已复制提示词');REFRESH()});
  on('v22-ai-pr-del',id=>{const p=prompts().find(x=>x.id===id);if(!p)return;if(!confirm('删除提示词「'+p.name+'」？'))return;const r=S().softDelete('提示词',id,'删除提示词');toast(r.msg);REFRESH()});
  on('v22-ai-pr-reset',()=>{const d=S().ensure(),have=new Set(d.aiPrompts.map(x=>x.key));let n=0;
    BUILTIN_PROMPTS.forEach((p,i)=>{if(!have.has(p.key)){d.aiPrompts.push({id:uid('PR'),...p,builtin:true});n++}});
    save();toast(n?'已恢复 '+n+' 条内置提示词':'内置提示词均存在');REFRESH()});
  on('v22-ai-pr-gen',()=>N().navigate('v22-ai-promptgen'));

  /* ============================================================
   * 六、写作标准库（新增页）
   * ============================================================ */
  R('v22-standards','写作标准库','写作标准库',()=>{
    const list=standards();
    return `${head('写作标准库','这是让 AI「像专业系统」而不是复读素材的关键：生成时按场景自动引用下列标准')}
    <div class="card">
      <div class="toolbar"><button class="primary" data-action="v22-std-new">＋ 新增标准</button>
        <button data-action="v22-std-reset">恢复内置标准</button>
        <span class="badge info">共 ${list.length} 条 · 引用上限 3200 字</span></div>
      <div class="notice">✍️ 写标准的方法：固定章节顺序 + 每条句式 + 必须出现的要素 + 禁止出现的模糊词。标准写得越具体，AI 输出越稳定。<br>🔒 标准里不要放客户名、报价等敏感信息，它会随每次生成一起发送给模型。</div>
    </div>
    ${list.map(s=>`<div class="card"><div class="rowitem"><div><b>${esc(s.name)}</b> ${badge(sceneLabel(s.scene),'info')} ${s.builtin?badge('内置',''):badge('自定义','ok')} ${s.on===false?badge('已停用','warn'):''}</div>
      <span class="nowrap"><button class="small" data-action="v22-std-edit" data-id="${esc(s.id)}">编辑</button>
      <button class="small" data-action="v22-std-toggle" data-id="${esc(s.id)}">${s.on===false?'启用':'停用'}</button>
      <button class="small danger" data-action="v22-std-del" data-id="${esc(s.id)}">删除</button></span></div>
      <pre class="promptpre">${esc(s.content||'')}</pre></div>`).join('')||empty('暂无标准','点「新增标准」，或「恢复内置标准」把默认清单装回来。')}`;
  });
  function stdForm(s){
    const m=C().modal({title:s?'编辑标准':'新增标准',html:`<form id="stdform">
      <div class="field"><label>名称 *</label><input name="name" required value="${esc(s?.name||'')}"></div>
      <div class="field"><label>适用场景</label><select name="scene">${SCENES.map(([k,t])=>`<option value="${k}" ${s&&s.scene===k?'selected':''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>标准内容 *（写清章节顺序与句式）</label><textarea name="content" rows="12" required>${esc(s?.content||'')}</textarea></div>
      <div class="toolbar"><button class="primary">保存</button><button type="button" id="stdcancel">取消</button></div></form>`});
    m.querySelector('#stdcancel').onclick=()=>m.remove();
    m.querySelector('#stdform').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);
      const data={name:f.get('name').trim(),scene:f.get('scene'),content:f.get('content')};
      if(!data.name||!data.content){toast('名称和内容不能为空');return}
      const arr=standards();
      if(s){Object.assign(s,data,{builtin:false});S().logOp({source:'标准库',action:'修改标准',entityType:'标准',entityId:s.id,before:null,after:clone(s),summary:s.name})}
      else{arr.unshift({id:uid('STD'),...data,on:true,builtin:false,createdAt:new Date().toISOString()})}
      save();m.remove();toast('标准已保存');REFRESH()};
  }
  on('v22-std-new',()=>stdForm(null));
  on('v22-std-edit',id=>{const s=standards().find(x=>x.id===id);if(s)stdForm(s)});
  on('v22-std-toggle',id=>{const s=standards().find(x=>x.id===id);if(!s)return;s.on=s.on===false;save();toast(s.on===false?'已停用（生成时不再引用）':'已启用');REFRESH()});
  on('v22-std-del',id=>{const s=standards().find(x=>x.id===id);if(!s)return;if(!confirm('删除标准「'+s.name+'」？'))return;
    const d=S().ensure();d.standards=d.standards.filter(x=>x.id!==id);save();toast('已删除');REFRESH()});
  on('v22-std-reset',()=>{const d=S().ensure();const have=new Set((d.standards||[]).map(x=>x.id));let n=0;
    SEED_STD.forEach(x=>{if(!have.has(x.id)){d.standards.unshift(Object.assign({on:true,builtin:true},clone(x)));n++}});
    save();toast(n?'已恢复 '+n+' 条内置标准':'内置标准均存在');REFRESH()});

  /* ============================================================
   * 七、业务 AI 工作台
   * ============================================================ */
  const BENCHES={
    'ai-daily':{title:'AI日报生成',sub:'勾选真实记录 → 按《日报标准写法》生成 → 编辑后保存',scene:'daily',save:'daily',log:'report-daily'},
    'ai-weekly':{title:'AI周报生成',sub:'勾选本周真实记录与素材 → 按《周报标准写法》生成',scene:'weekly',save:'weekly',log:'report-weekly'},
    'ai-todo':{title:'AI待办拆解',sub:'写一句话目标或粘一段需求 → 拆成带交付物/依赖/耗时/优先级/责任人的待办清单',scene:'todo',save:'none',pickCtx:true,
      raw:{label:'要拆解的目标或任务',ph:'一句话也可以，例如：示范项目A 新品要在 12/20 完成试产，帮我把齐套、排产、试产准备拆到人头上。也可以直接粘一段客户/领导的需求原文。'}},
    'ai-minutes':{title:'AI会议纪要',sub:'粘会议记录或口述原稿 → 出结论、决议、待办、未决项、风险',scene:'minutes',save:'none',
      raw:{label:'会议原文（口述转写、手记、聊天记录都行，越原始越好）',ph:'把会议记录粘在这里…\n例如：今天跟采购、品质、生产开 示范项目A 试产会，同事A说连接器 12/12 才到，试产要顺延…'}},
    'ai-achv':{title:'AI成果提炼',sub:'从真实记录提炼 STAR 成果卡草稿（含量化口径）',scene:'star',save:'achv'},
    'ai-issue':{title:'AI问题分析',sub:'把问题整理为问题/原因/措施/状态并给优先级',scene:'issue',save:'insight'},
    'ai-retro':{title:'AI项目复盘',sub:'按目标/结果/差距/原因/改进/可复用经验复盘',scene:'retro',save:'retro'},
    'ai-resume':{title:'AI简历优化',sub:'把真实素材改写为简历要点，不夸大',scene:'resume',save:'resume'},
    'ai-interview':{title:'AI面试辅导',sub:'基于真实经历生成面试问题与回答要点',scene:'interview',save:'insight'},
    'ai-english':{title:'AI英语学习',sub:'基于今日工作生成英语短文与词汇讲解',scene:'english',save:'none'}
  };
  const BENCH_TASK={
    'ai-daily':'请把下面的真实记录整理成今天可以直接提交的日报。',
    'ai-weekly':'请把下面的真实记录整理成本周可以直接提交的周报。',
    'ai-todo':'请把下面的目标拆解成可以直接派活的待办清单。',
    'ai-minutes':'请把下面的会议原文整理成可以直接发群或邮件的会议纪要。',
    'ai-achv':'请从下面的真实记录中提炼 1~2 条最有分量的成果，写成 STAR 成果卡。',
    'ai-issue':'请把下面的问题整理成可直接汇报的问题闭环分析，并给优先级与下一步动作。',
    'ai-retro':'请对下面的项目内容做一次复盘。',
    'ai-resume':'请把下面的真实素材改写为简历要点。',
    'ai-interview':'请基于下面的真实经历，为我准备面试问题与答法。',
    'ai-english':'请基于下面的工作内容，生成今天的英语学习材料。'
  };
  /* 上下文池：全部业务集合，单条 200 字、总量 6000 字 */
  function ctxPool(){
    const d=db(),out=[];
    (d.records||[]).slice(0,40).forEach(r=>out.push({t:'记录',label:`${r.date||''} ${r.title||''}`,
      text:cut(`[工作记录 ${r.date||''}] ${r.title||''}｜完成：${r.done||r.content||'—'}｜学习：${r.learn||'—'}｜心得：${r.insight||'—'}｜问题：${r.issue||'—'}${r.reason?'｜原因：'+r.reason:''}${r.measure?'｜措施：'+r.measure:''}${r.status?'｜状态：'+r.status:''}${r.project?'｜项目：'+r.project:''}`,200)}));
    (d.projects||[]).forEach(p=>out.push({t:'项目',label:p.name,
      text:cut(`[项目] ${p.name}｜阶段：${p.stage||'—'}｜状态：${p.status||'—'}｜${p.description||''}`,200)}));
    (d.milestones||[]).filter(x=>x.status!=='已闭环').forEach(x=>out.push({t:'节点',label:x.title||x.model||x.id,
      text:cut(`[未闭环节点] ${x.title||x.model||''}｜项目：${x.projectName||x.project||''}｜到期：${x.due||'未设'}｜状态：${x.status||'—'}｜缺口：${x.gap||'—'}`,200)}));
    (d.demands||[]).slice(0,20).forEach(x=>out.push({t:'订单',label:`${x.name||x.id} ${x.customer||''}`,
      text:cut(`[订单/需求] ${x.name||''}｜客户：${x.customer||'—'}｜数量：${x.qty||'—'}｜交期：${x.due||'—'}｜状态：${x.status||'—'}`,200)}));
    (d.plans||[]).filter(x=>x.status!=='完成').forEach(x=>out.push({t:'计划',label:x.name,
      text:cut(`[学习/改进计划] ${x.name}｜截止：${x.due||'—'}｜状态：${x.status||'—'}｜${x.content||''}`,200)}));
    (d.achievementCards||[]).forEach(c=>out.push({t:'成果卡',label:c.title,text:cut(`[已有成果卡] ${c.title}｜${c.summary||''}`,200)}));
    (d.sops||[]).slice(0,10).forEach(x=>out.push({t:'SOP',label:x.title||x.name||'',
      text:cut(`[工作方法/SOP] ${x.title||x.name||''}｜${x.content||x.body||''}`,200)}));
    /* P2 硬排除：applications / interviews / vocab 永不进入业务 AI 上下文，
       不提供单次手动勾选放行入口（未来需另立独立场景）。 */
    const F=window.PMCAISVC;
    return F&&F.privacy?F.privacy.filterContext(out).allowed:out;
  }
  function ctxItems(){return ctxPool()}

  function benchNotice(){
    const b=backend();
    return available()
      ? '当前使用：'+(b.mode==='key'?('你的 API Key（'+esc(b.verifiedModel||b.model)+'）'):('你的中转网关 '+esc(b.baseUrl)))
      : '⚪ AI 增强未启用，基础功能可以正常使用。生成会被拒绝（不会产生假内容）。可到「系统设置 → AI模型配置」自行开启，或点「复制 Prompt」粘贴到豆包网页手动使用。';
  }
  function benchHTML(key){
    const b=BENCHES[key],items=ctxItems();
    const stds=standards().filter(s=>s.on!==false&&(!s.scene||s.scene==='all'||s.scene===b.scene));
    const rawCard=b.raw?`<div class="card"><h3 class="sectiontitle">① 原文输入（必填）</h3>
      <div class="muted" style="margin-bottom:8px">${esc(b.raw.label)}</div>
      <textarea id="raw-${key}" rows="8" placeholder="${esc(b.raw.ph||'')}"></textarea>
      <div class="toolbar"><button class="small" data-action="v22-ai-rawdemo" data-id="${key}">填一个示例</button><span class="muted">不填原文不会生成，避免 AI 编内容</span></div>
    </div>`:'';
    return `${head(b.title,b.sub)}
    ${rawCard}
    <div class="card"><h3 class="sectiontitle">${b.raw?'②':'①'} 选择要发送的上下文（只发送勾选内容 · 共 ${items.length} 条可选）</h3>
      <div class="toolbar"><button class="small" data-action="v22-ai-ctxall" data-id="${key}">全选</button><button class="small" data-action="v22-ai-ctxnone" data-id="${key}">清空</button>
      <span class="badge info">隐私：默认不发送未勾选数据</span><span class="badge">单条上限 200 字 / 总量 6000 字</span></div>
      <div class="notice" id="hardexcl-${key}">${hardExcludeNotice()}</div>
      <div class="ctxwrap" id="ctx-${key}">${items.map((x,i)=>`<label class="ctxitem"><input type="checkbox" class="ctxchk" data-text="${esc(x.text)}" data-grp="${esc(x.t)}"><span><em>${esc(x.t)}</em>${esc(x.label)}</span></label>`).join('')||empty('暂无可用上下文','先到「工作记录」录入内容，再回来勾选。')}</div>
    </div>
    <div class="card"><h3 class="sectiontitle">${b.raw?'③':'②'} 任务要求（可修改）</h3>
      <textarea id="task-${key}" rows="3">${esc(BENCH_TASK[key]||'')}</textarea>
      <div class="toolbar"><button class="primary" data-action="v22-ai-run" data-id="${key}">${I.robot||''} 生成</button>
        <button data-action="v22-ai-stop">${I.stop||''} 停止</button>
        <button data-action="v22-ai-copyprompt" data-id="${key}" title="后端不可用时，复制完整 Prompt 到豆包等网页使用">${I.clipboard||''} 复制 Prompt（降级）</button>
        <span id="ai-status-${key}" class="muted"></span></div>
      <div class="notice">📐 将自动引用标准：${stds.map(s=>esc(s.name)).join('、')||'（无，建议到「写作标准库」补一条）'} ｜ <a href="#" data-nav="v22-standards">去维护标准</a></div>
      <div class="notice ${available()?'':'warn'}">${benchNotice()}</div>
    </div>
    <div class="card"><h3 class="sectiontitle">${b.raw?'④':'③'} 结果（可编辑后保存）</h3>
      <textarea id="out-${key}" rows="16" placeholder="生成结果会出现在这里；也可手动撰写后保存"></textarea>
      <div class="toolbar"><button class="primary" data-action="v22-ai-saveout" data-id="${key}">${I.hardDrive||''} 保存结果</button>
        <button data-action="v22-ai-copyout" data-id="${key}">${I.clipboard||''} 复制</button>
        <button data-action="v22-ai-out-record" data-id="${key}">→ 转成工作记录</button>
        ${key==='ai-todo'?'<button data-action="v22-ai-todo-commit" data-id="'+key+'" title="把清单逐条写成待办节点，今天新建的会出现在「今日待办」">'+(I.pin||'')+' 写入今日待办</button>':''}
        <button data-action="v22-ai-rewrite" data-id="${key}">${I.repeat||''} 再改一版（更简洁/更量化）</button>
        <span class="muted">AI 结果必须人工核对后再使用</span></div>
    </div>`;
  }
  Object.keys(BENCHES).forEach(key=>R('v22-'+key,'AI智能助手',BENCHES[key].title,()=>benchHTML(key)));

  /* 隐私硬排除说明：只显示类别与条数，不回显被排除数据正文 */
  function hardExcludeNotice(){
    const F=window.PMCAISVC;
    if(!F||!F.privacy)return '';
    const list=F.privacy.hardCounts().filter(x=>x.count>0);
    if(!list.length)return '🔒 隐私硬排除：求职、面试、英语词汇三类数据已被永久排除在业务 AI 上下文之外（本机暂无这类数据）。';
    return '🔒 隐私硬排除：'+list.map(x=>`${x.label} ${x.count} 条`).join('、')+
      ' 已被永久排除在业务 AI 上下文之外，<b>不支持单次手动放开</b>；只显示类别与条数，不显示正文。';
  }
  let abortCtrl=null;
  function setStatus(key,txt){const e=$('#ai-status-'+key);if(e)e.textContent=txt}
  /* 勾选内容 → 隐私过滤（硬排除在请求组装前执行）→ 预算裁剪 */
  let lastExcluded=[];
  const lastTrace={};
  function pickedCtx(key){
    const nodes=[...$$(`#ctx-${key} .ctxchk:checked`)].map(c=>({t:c.dataset.grp,text:c.dataset.text}));
    const F=window.PMCAISVC;
    const f=F&&F.privacy?F.privacy.filterContext(nodes):{allowed:nodes,excluded:[]};
    lastExcluded=f.excluded||[];
    let s='',out=[];
    for(const it of f.allowed){if((s+it.text).length>6000)break;out.push(it.text);s+=it.text+'\n'}
    if(lastExcluded.length)setStatus(key,'已按隐私规则排除：'+lastExcluded.map(x=>x.label+' '+x.count+' 条').join('、'));
    return out;
  }
  function taskOf(key){
    const b=BENCHES[key];
    let s=(val('#task-'+key)||BENCH_TASK[key]||'')+'\n'+(OUTFMT[b.scene]||'');
    if(b.raw){const raw=(val('#raw-'+key)||'').trim();if(raw)s+='\n\n【原文】\n'+raw.slice(0,6000)}
    return s;
  }
  function needRaw(key){const b=BENCHES[key];return !!(b&&b.raw)&&!(val('#raw-'+key)||'').trim()}
  on('v22-ai-rawdemo',key=>{
    const d={ 'ai-todo':'示范项目A 新品要在 12/20 完成试产，帮我把齐套、排产、试产准备拆到人头上。现在连接器还差 4 项没到，A 线 12/15 起产能紧张。',
              'ai-minutes':'今天跟采购、品质、生产开 示范项目A 试产会。同事A说连接器 12/12 才到货，试产可能要顺延到 12/16。同事B提出先做半套试产验证治具，品质同意出首件报告。结论：试产顺延到 12/16，12/13 前完成治具验证。' };
    const el=$('#raw-'+key); if(el&&!el.value.trim()){el.value=d[key]||'';toast('已填入示例，可直接改')}else toast('已有内容，未覆盖');
  });
  on('v22-ai-ctxall',key=>{$$(`#ctx-${key} .ctxchk`).forEach(c=>c.checked=true);toast('已全选上下文')});
  on('v22-ai-ctxnone',key=>{$$(`#ctx-${key} .ctxchk`).forEach(c=>c.checked=false);toast('已清空选择')});
  on('v22-ai-stop',()=>{if(abortCtrl){abortCtrl.abort();abortCtrl=null;toast('已请求停止')}else toast('当前没有进行中的生成')});
  on('v22-ai-copyprompt',key=>{
    if(needRaw(key)){toast('请先填写原文再生成');return}
    const ctx=pickedCtx(key);
    if(!ctx.length&&!BENCHES[key].raw){toast('请先勾选要发送的上下文');return}
    window.PMCP2.copyText(readable(buildMessages(BENCHES[key].scene,taskOf(key),ctx)));
  });
  on('v22-ai-run',async key=>{
    const b=BENCHES[key];if(!b)return;
    if(!available()){toast('AI 增强未启用，已拒绝生成（可点「复制 Prompt」离线使用）');return}
    if(needRaw(key)){toast('请先填写原文（会议记录/任务目标）再生成');return}
    const ctx=pickedCtx(key);
    if(!ctx.length&&!b.raw){toast('请先勾选要发送的上下文');return}
    if(!confirmSendOnce(ctx.length))return;
    setStatus(key,'生成中…（可点停止）');
    abortCtrl=new AbortController();
    try{
      const SVC=window.PMCAISVC;
      let content='',trace=null;
      if(SVC&&SVC.invoke){
        const r=await SVC.invoke(buildMessages(b.scene,taskOf(key),ctx),{signal:abortCtrl.signal,temperature:0.6,scene:b.log||b.scene});
        if(!r.ok){setStatus(key,'❌ '+(r.error?r.error.message:'生成失败')+'（可点「复制 Prompt」降级使用）');toast('生成失败：'+(r.error?r.error.message:''));return}
        content=r.text;trace=r.trace;lastTrace[key]=trace;
      }else{
        content=await call(buildMessages(b.scene,taskOf(key),ctx),{signal:abortCtrl.signal,temperature:0.6,scene:b.scene});
      }
      $('#out-'+key).value=content;
      setStatus(key,'✅ 完成，请核对后保存'+(lastExcluded.length?'（已排除私密类别 '+lastExcluded.length+' 类）':''));
    }catch(e){
      setStatus(key,'❌ '+e.message+'（可点「复制 Prompt」降级使用）');
      toast('生成失败：'+e.message);
    }
    finally{abortCtrl=null}
  });
  /* 预览确认弹层：T1.7 唯一写库路径（确认前不落库，取消/关闭即丢弃） */
  function previewDialog(title,pv,okLabel,after){
    const SVC=window.PMCAISVC;
    const m=C().modal({title,html:`${SVC.preview.html({preview:pv})}
      <div class="toolbar"><button class="primary" id="pv-ok">${esc(okLabel||'确认写入')}</button>
      <button id="pv-cancel">取消（丢弃预览）</button></div>`});
    m.querySelector('#pv-cancel').onclick=()=>{SVC.preview.cancel();m.remove();toast('已取消：预览内容已丢弃，未写入任何数据')};
    m.querySelector('#pv-ok').onclick=()=>{
      const r=SVC.preview.confirm(pv.id);m.remove();
      toast(r.ok?(r.message||'已写入'):(r.message||'写入失败'));
      if(r.ok&&typeof after==='function')after(r);
    };
    return m;
  }
  function legacyOutRecord(b,text,title){
    const rec={id:uid('R'),date:T(),title,project:'',tags:[b.scene],done:text,issue:'',public:false,createdAt:new Date().toISOString(),source:'AI生成'};
    S().ensure().records.unshift(rec);
    S().logOp({source:'AI生成',action:'转为工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
    save();toast('已转成工作记录，可到「工作记录」页查看');
  }
  on('v22-ai-out-record',key=>{
    const b=BENCHES[key],text=(val('#out-'+key)||'').trim();
    if(!text){toast('结果为空，先生成或手写一版再转');return}
    const first=(text.split('\n').find(x=>x.trim())||'AI结果').replace(/^[#*\-\s\d.、]+/,'').slice(0,28);
    const title=(b.title.replace(/^AI/,'')+'：'+first).slice(0,40);
    const SVC=window.PMCAISVC;
    if(!SVC||!SVC.preview){legacyOutRecord(b,text,title);return}
    const cand={id:uid('R'),date:T(),title,project:'',tags:[b.scene],done:text,issue:'',public:false,createdAt:new Date().toISOString(),source:'AI生成'};
    const pv=SVC.preview.open({
      scene:b.scene,candidates:[{title,date:cand.date,preview:text.slice(0,400)}],
      sources:[{type:'ai-output',id:key,label:'本次 AI 生成结果'}],
      summary:'将新建 1 条工作记录（确认前不写库）',trace:lastTrace[key]||null,
      apply:()=>{const rec=clone(cand);S().ensure().records.unshift(rec);
        S().logOp({source:'AI生成',action:'转为工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
        save();return {written:1,message:'已转成工作记录，可到「工作记录」页查看'}}});
    previewDialog('预览：转为工作记录',pv,'确认写入工作记录');
  });
  /* 把「待办拆解」的输出逐条写成待办节点（milestones），今天新建的会进「今日待办」 */
  function parseDueDate(s){
    const t=T(),y=Number(t.slice(0,4)),curM=Number(t.slice(5,7));
    const pad=n=>String(n).padStart(2,'0');
    let m=s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if(m)return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m=s.match(/(\d{1,2})\s*[月\/]\s*(\d{1,2})/);
    if(m){const mo=Number(m[1]),da=Number(m[2]);if(mo>=1&&mo<=12&&da>=1&&da<=31){const yy=mo<curM-6?y+1:y;return `${yy}-${pad(mo)}-${pad(da)}`}}
    m=s.match(/(\d{1,2})\s*[日号]/);
    if(m){const da=Number(m[1]);if(da>=1&&da<=31)return `${y}-${pad(curM)}-${pad(da)}`}
    return '';
  }
  function parseTodoItems(text){
    const out=[];
    String(text||'').replace(/\r/g,'').split('\n').forEach(l=>{
      const m=l.match(/^\s*(?:\d+[.、)]|[-*•])\s+(.+)$/);
      if(!m)return;
      const body=m[1].replace(/\*\*/g,'').replace(/`/g,'').trim();
      if(!/[｜|]/.test(body))return;                       /* 只认带分隔符的清单行，避免把结论/风险也写进去 */
      const parts=body.split(/[｜|]/).map(x=>x.trim()).filter(Boolean);
      let title=(parts[0]||'').replace(/^(任务名|任务|待办)[：:]\s*/,'').replace(/^\*\*|\*\*$/g,'').trim();
      if(!title)return;
      if(title.length>44)title=title.slice(0,44);
      /* 日期优先取“截止/时间”那一栏，其次才扫全行，避免抓成交付物里的日期 */
      let dueField='';
      parts.forEach(p=>{ if(/截止|完成时间|交付日期|due|deadline/i.test(p))dueField+=' '+p; });
      const prField=parts.filter(p=>/优先级|priority|^P[0-2]$/i.test(p)).join(' ');
      const pr=(prField.match(/\bP[0-2]\b/i)||body.match(/\bP[0-2]\b/i)||[''])[0].toUpperCase();
      const due=parseDueDate(dueField)||parseDueDate(body);
      out.push({title,pr,due,body:body.slice(0,300)});
    });
    return out;
  }
  on('v22-ai-todo-commit',key=>{
    const text=(val('#out-'+key)||'').trim();
    if(!text){toast('先生成一版待办清单');return}
    const SVC=window.PMCAISVC;
    let items=parseTodoItems(text);
    if(!items.length){
      const first=text.split('\n').map(x=>x.replace(/^[#*\-\s\d.、]+/,'').trim()).find(Boolean)||'待办拆解结果';
      if(!confirm('没识别到带“｜”分栏的清单结构。要不要把整段结果写成 1 条待办节点？'))return;
      items=[{title:first.slice(0,44),pr:'',due:'',body:text.slice(0,300)}];
    }
    if(!SVC||!SVC.preview){
      /* 降级：保持旧路径（服务层未加载时） */
      commitTodo(items,'待办拆解');return;
    }
    const v=SVC.validate(text,'todo');
    const pv=SVC.preview.open({
      scene:'todo-extract',candidates:items,
      sources:[{type:'ai-output',id:key,label:'本次待办拆解结果'}],
      summary:`候选待办 ${items.length} 条${v.ok?'':'（格式校验告警：'+v.errors.join('；')+'）'}`,
      warnings:v.errors,trace:lastTrace[key]||null,
      apply:cands=>commitTodo(cands,'待办拆解')});
    previewDialog('预览：写入今日待办',pv,'确认写入 '+items.length+' 条待办');
  });
  function commitTodo(items,projectName){
    const d=S().ensure(),now=new Date().toISOString(),t=T();
    let n=0,skip=0;
    (items||[]).forEach(it=>{
      const dup=(d.milestones||[]).some(x=>x.status!=='已闭环'&&(x.title||'')===it.title);
      if(dup){skip++;return}
      d.milestones.unshift({id:uid('MS'),title:it.title,projectName:projectName||'待办拆解',model:'',
        gap:it.pr?'优先级 '+it.pr:'',action:'',due:it.due||t,status:'待办',createdAt:now,source:'AI待办拆解',note:it.body});
      n++;
    });
    if(n){S().logOp({source:'AI生成',action:'写入待办',entityType:'节点',entityId:'',before:null,after:null,summary:`新增 ${n} 条待办节点`});save()}
    return {written:n,message:n?`已写入 ${n} 条待办节点${skip?'，跳过 '+skip+' 条重复':''}`:(skip?'这些待办都已在列表里，没有新增':'没有可写入的条目')};
  }
  on('v22-ai-rewrite',async key=>{
    if(!available()){toast('AI 增强未启用，无法改写');return}
    const cur=val('#out-'+key);if(!cur.trim()){toast('先生成一版结果再改写');return}
    setStatus(key,'改写中…');
    abortCtrl=new AbortController();
    try{
      const msgs=[{role:'system',content:SYS},
        {role:'system',content:'【写作标准（必须遵守）】\n'+standardsText(BENCHES[key].scene)},
        {role:'user',content:'下面是我上一版的结果。请在不添加任何新事实的前提下，改写得更简洁、更量化、更符合标准：句子更短，数字更显式，删掉空话套话。只输出改写后的正文。\n\n'+cur}];
      const content=await call(msgs,{signal:abortCtrl.signal,temperature:0.5});
      $('#out-'+key).value=content;setStatus(key,'✅ 已改写，请核对');
    }catch(e){setStatus(key,'❌ '+e.message)}
    finally{abortCtrl=null}
  });
  function confirmSendOnce(n){
    if(localStorage.getItem('pmc_v22_ai_privacy_ok'))return true;
    const ok=confirm(`即将把您勾选的 ${n} 条内容经自有网关转发到大模型服务。\n\n· 只发送勾选内容，不发送全部工作数据\n· 会同时附带「写作标准库」中对应场景的标准\n· 密钥保存在服务端，不经过本页面\n· 敏感信息请先脱敏\n\n确定发送？`);
    if(ok)localStorage.setItem('pmc_v22_ai_privacy_ok','1');
    return ok;
  }
  on('v22-ai-copyout',key=>{const t=val('#out-'+key);if(!t){toast('结果为空');return}window.PMCP2.copyText(t)});
  /* 保存生成结果：涉及业务数据写入，先走内存预览确认（T1.7） */
  const SAVE_LABEL={daily:'今日日报',weekly:'本周周报',achv:'成果卡草稿',retro:'项目复盘',resume:'简历版本',none:'工作心得'};
  on('v22-ai-saveout',key=>{
    const b=BENCHES[key],text=val('#out-'+key);
    if(!text.trim()){toast('结果为空，未保存');return}
    const SVC=window.PMCAISVC;
    if(!SVC||!SVC.preview){commitSaveOut(key,text);return}
    const pv=SVC.preview.open({
      scene:b.scene,candidates:[{title:'保存为'+(SAVE_LABEL[b.save]||'工作内容'),chars:String(text).length}],
      sources:[{type:'ai-output',id:key,label:'本次生成结果'}],
      summary:(b.save==='daily'||b.save==='weekly')
        ? '确认后把结果带入「'+(b.save==='daily'?'日报生成':'周报生成')+'」页的编辑框（仍不会直接写库，保存由页面按钮完成）；取消即丢弃'
        : '确认后写入「'+(SAVE_LABEL[b.save]||'工作心得')+'」；取消即丢弃，不写库',
      trace:lastTrace[key]||null,apply:()=>commitSaveOut(key,text)});
    previewDialog('预览：保存生成结果',pv,'确认保存');
  });
  function commitSaveOut(key,text){
    const b=BENCHES[key];
    const d=S().ensure(),now=new Date().toISOString();
    if(b.save==='daily'){
      handoffReport('daily',T(),text);
      return {written:0,message:'草稿已带入日报页编辑框，核对后点「保存日报」才会落库'};
    }else if(b.save==='weekly'){
      handoffReport('weekly',S().weekStart(),text);
      return {written:0,message:'草稿已带入周报页编辑框，核对后点「保存周报」才会落库'};
    }else if(b.save==='achv'){
      const first=text.split('\n').find(x=>x.trim())||'成果卡草稿';
      const rec={id:uid('AC'),title:first.replace(/^[#*\-\s\d.、]+/,'').slice(0,40),summary:text,public:false,createdAt:now,source:'ai'};
      d.achievementCards.unshift(rec);S().logOp({source:'AI生成',action:'生成成果卡草稿',entityType:'成果卡',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
      save();toast('已生成成果卡草稿（私密）');
    }else if(b.save==='retro'){
      const rec={id:uid('RT'),date:T(),project:(matchProjectLoose(text)||''),content:text,createdAt:now,source:'ai'};
      d.retros.unshift(rec);S().logOp({source:'AI生成',action:'保存项目复盘',entityType:'复盘',entityId:rec.id,before:null,after:clone(rec),summary:T()+' 复盘'});
      save();toast('已保存到项目复盘');
    }else if(b.save==='resume'){
      const rec={id:uid('RV'),name:'AI优化_'+now.slice(0,10),content:text,createdAt:now,source:'ai'};
      d.resumeVersions.unshift(rec);save();toast('已保存为简历版本');
    }else{
      const rec={id:uid('IN'),date:T(),title:'AI分析_'+now.slice(5,16).replace('T',' '),content:text,createdAt:now,source:'ai'};
      d.insights.unshift(rec);S().logOp({source:'AI生成',action:'保存心得/分析',entityType:'心得',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
      save();toast('已保存到工作心得');
    }
    REFRESH();
    return {written:1,message:'已保存：'+(SAVE_LABEL[b.save]||'工作心得')};
  }
  function matchProjectLoose(text){const p=db().projects.find(x=>text.includes(x.name));return p?p.name:''}
  /* 日报/周报的唯一写入口是「日报生成 / 周报生成」页：台架只把结果作为会话草稿带过去。
     不再直接写 p1、不再覆盖已保存版本、不再产生无 sources 的记录。 */
  function handoffReport(kind,key,text){
    const P=window.PMCP2;
    if(P&&P.setReportDraft)P.setReportDraft(kind,key,text);
    else{try{localStorage.setItem('pmc_p2_ai_draft',JSON.stringify({kind,key,at:new Date().toISOString(),draft:{p1:String(text||''),p2:'',p3:''}}))}catch(e){}}
    N().navigate(kind==='daily'?'v22-daily':'v22-weekly');
    toast('已带入'+(kind==='daily'?'日报页':'周报页')+'草稿：核对后点「保存」才会写入（未改动任何已保存版本）');
  }

  /* ============================================================
   * 八、提示词生成器（让 AI 产出可复用提示词）
   * ============================================================ */
  R('v22-ai-promptgen','AI智能助手','提示词生成器',()=>{
    return `${head('提示词生成器','描述你要做什么，AI 产出一条可直接复用的提示词；可一键存入提示词库')}
    <div class="card"><h3 class="sectiontitle">① 描述需求</h3>
      <div class="field"><label>用途 / 场景 *</label><input id="pg-scene" placeholder="例如：把每天的零散记录整理成部门周会汇报稿"></div>
      <div class="field"><label>AI 的角色</label><input id="pg-role" value="资深 PMC / 供应链计划专家"></div>
      <div class="field"><label>要 AI 做什么 *</label><textarea id="pg-do" rows="3" placeholder="例如：把 5 条工作记录合并成一份 1 页汇报，突出交期风险与下一步动作"></textarea></div>
      <div class="field"><label>我会提供什么输入</label><textarea id="pg-input" rows="2" placeholder="例如：每天的工作记录、项目节点、缺料清单"></textarea></div>
      <div class="field"><label>输出格式要求</label><textarea id="pg-out" rows="2" placeholder="例如：分三节、结论先行、每条不超过 40 字、可整段复制进邮件"></textarea></div>
      <div class="field"><label>额外约束（可选）</label><textarea id="pg-rule" rows="2" placeholder="例如：不编造数字；缺数据处标注待确认；不用英文缩写"></textarea></div>
      <div class="toolbar"><button class="primary" data-action="v22-pg-run">${I.sparkles||''} 生成提示词</button>
        <button data-action="v22-pg-example">填入一个示例</button>
        <span id="pg-status" class="muted"></span></div>
    </div>
    <div class="card"><h3 class="sectiontitle">② 生成的提示词</h3>
      <textarea id="pg-result" rows="16" placeholder="生成后会出现在这里，可继续手工修改"></textarea>
      <div class="toolbar"><input id="pg-name" placeholder="提示词名称（保存用）" style="max-width:260px">
        <button class="primary" data-action="v22-pg-save">${I.hardDrive||''} 存入提示词库</button>
        <button data-action="v22-pg-copy">${I.clipboard||''} 复制</button>
        <button data-action="v22-pg-use">${I.play||''} 直接试跑</button></div>
      <div class="notice">生成的提示词遵循五段结构：角色 / 任务 / 输入说明 / 输出格式 / 约束。存入后可在「AI提示词管理」里查看与复制。</div>
    </div>
    <div class="card"><h3 class="sectiontitle">③ 试跑结果</h3>
      <textarea id="pg-try" rows="12" placeholder="点「直接试跑」后，会用这条提示词 + 你勾选不到的通用上下文跑一次，用来验证效果"></textarea>
    </div>`;
  });
  const PG_META='你是提示词工程师。请根据下面这份需求，产出一条可直接复制使用的中文提示词。\n要求：\n1. 只输出提示词正文，不要解释、不要客套、不要用代码块包裹、不要加“提示词：”前缀。\n2. 必须包含五段且用【】标出：【角色】【任务】【输入说明】【输出格式】【约束】。\n3. 语气具体可执行，禁止“尽可能”“合理地”“适当地”这类模糊表述。\n4. 把“不得编造事实数据”和“允许专业加工”同时写进【约束】。\n5. 全文 300~600 字。';
  on('v22-pg-example',()=>{
    const set=(id,v)=>{const e=$(id);if(e)e.value=v};
    set('#pg-scene','把每天零散的工作记录整理成部门周会口头汇报稿');
    set('#pg-do','把 5~10 条工作记录合并成一份 3 分钟能讲完的汇报：先讲结果，再讲风险，最后讲需要谁配合');
    set('#pg-input','每天的工作记录（含完成情况、问题、项目、日期）');
    set('#pg-out','分三节：本周结果 / 风险与卡点 / 需要协同的事项；每节 3 条以内；每条一句话说完');
    set('#pg-rule','不编造数字；缺数据处标注“待确认”；不用英文缩写');
    toast('已填入示例，可直接点生成');
  });
  on('v22-pg-run',async()=>{
    if(!available()){toast('AI 增强未启用，无法生成提示词');return}
    const scene=val('#pg-scene').trim(),doit=val('#pg-do').trim();
    if(!scene||!doit){toast('请至少填写「用途/场景」和「要 AI 做什么」');return}
    const st=$('#pg-status');if(st)st.textContent='生成中…';
    try{
      const user=[
        '【用途/场景】'+scene,
        '【AI 的角色】'+(val('#pg-role').trim()||'资深 PMC / 供应链计划专家'),
        '【要 AI 做什么】'+doit,
        '【我会提供的输入】'+(val('#pg-input').trim()||'（未填写）'),
        '【输出格式要求】'+(val('#pg-out').trim()||'（未填写）'),
        '【额外约束】'+(val('#pg-rule').trim()||'（未填写）')
      ].join('\n');
      const content=await call([{role:'system',content:PG_META},{role:'user',content:user}],{temperature:0.7,maxTokens:2048});
      $('#pg-result').value=content;
      if(!val('#pg-name'))$('#pg-name').value=scene.slice(0,20);
      if(st)st.textContent='✅ 已生成';
    }catch(e){if(st)st.textContent='❌ '+e.message;toast('生成失败：'+e.message)}
  });
  on('v22-pg-copy',()=>{const t=val('#pg-result');if(!t.trim()){toast('还没有生成内容');return}window.PMCP2.copyText(t)});
  on('v22-pg-save',()=>{
    const t=val('#pg-result');if(!t.trim()){toast('还没有生成内容');return}
    const name=(val('#pg-name')||'AI生成提示词').trim();
    const d=S().ensure();
    const rec={id:uid('PR'),name,key:'',content:t,builtin:false,from:'promptgen',createdAt:new Date().toISOString()};
    d.aiPrompts.unshift(rec);save();toast('已存入提示词库：'+name);
  });
  on('v22-pg-use',async()=>{
    const t=val('#pg-result');if(!t.trim()){toast('还没有生成内容');return}
    if(!available()){toast('AI 增强未启用，无法试跑');return}
    const ctx=ctxItems().slice(0,12).map(x=>x.text);
    try{
      const content=await call(buildMessages('chat',t+'\n\n【本次可用资料】见系统消息中的参考资料；若没有资料，请说明你需要我补充什么。',ctx),{temperature:0.6});
      $('#pg-try').value=content;toast('试跑完成');
    }catch(e){toast('试跑失败：'+e.message)}
  });

  /* ============================================================
   * 九、AI 助手（多轮对话页）
   * ============================================================ */
  const SESS='pmc_v22_aisession';
  const session=()=>localStorage.getItem(SESS)||(()=>{const s='S'+Date.now().toString(36);localStorage.setItem(SESS,s);return s})();
  let chatCtx=[];
  function chatMessages(){return S().ensure().aiHistory.filter(m=>m.sessionId===session())}
  function pushMsg(role,content,ctx){
    const d=S().ensure();
    d.aiHistory.push({id:uid('M'),sessionId:session(),role,content,ctx:ctx||null,at:new Date().toISOString()});
    if(d.aiHistory.length>800)d.aiHistory=d.aiHistory.slice(-800);
    persist();
  }
  R('v22-aihome','AI智能助手','AI助手首页',()=>{
    const msgs=chatMessages(),items=ctxItems();
    const stds=standards().filter(s=>s.on!==false);
    return `${head('AI助手','多轮对话，可选择业务记录/项目/成果卡作为上下文；自动套用写作标准')}
    <div class="aichat">
      <div class="card chatmain">
        <div class="chatlog" id="chatlog">${msgs.length?msgs.map(m=>chatBubble(m)).join(''):`<div class="nl-welcome"><div class="nl-wicon">${I.robot||''}</div><b>AI助手</b><p>选择下方上下文后提问，或直接输入。它会基于你的真实数据做加工（归纳、算比例、排优先级、按标准重写），而不是复读素材。</p><p class="muted">当前引用标准：${stds.map(s=>esc(s.name)).join('、')||'（无）'}</p></div>`}</div>
        <div class="chatctxbar"><details><summary>${I.attach||''} 上下文选择（${chatCtx.length} 条已选，只发送勾选内容）</summary>
          <div class="toolbar"><button class="small" data-action="v22-ai-chat-ctxall">全选</button><button class="small" data-action="v22-ai-chat-ctxnone">清空</button></div>
          <div class="ctxwrap small">${items.map((x,i)=>`<label class="ctxitem"><input type="checkbox" class="chatctx" data-idx="${i}" data-text="${esc(x.text)}" ${chatCtx.includes(x.text)?'checked':''}><span><em>${esc(x.t)}</em>${esc(x.label)}</span></label>`).join('')||empty('暂无上下文','上下文可用时来源于当前页面的项目、记录与成果。')}</div>
        </details></div>
        <div class="chatinput"><textarea id="chatInput" rows="2" placeholder="问点什么，例如：把这周的记录总结成三点，按周报标准写…"></textarea>
          <div class="toolbar"><button class="primary" data-action="v22-ai-chat-send">发送 ↵</button><button data-action="v22-ai-chat-stop">${I.stop||''} 停止</button><button data-action="v22-ai-chat-new">＋ 新对话</button><button data-action="v22-ai-chat-clear">清空当前</button></div></div>
        <div class="notice ${available()?'':'warn'}">${benchNotice()}</div>
      </div>
      <div class="card chatside">
        <h3 class="sectiontitle">${I.zap||''} 一键模板</h3>
        <div class="toolbar" style="flex-wrap:wrap">
          <button class="small" data-nav="v22-ai-daily">${I.file||''} 日报</button>
          <button class="small" data-nav="v22-ai-weekly">${I.calendar||''} 周报</button>
          <button class="small" data-nav="v22-ai-todo">${I.puzzle||''} 待办拆解</button>
          <button class="small" data-nav="v22-ai-minutes">${I.note||''} 会议纪要</button>
          <button class="small" data-nav="v22-ai-achv">${I.trophy||''} 成果提炼</button>
          <button class="small" data-nav="v22-ai-issue">⚠️ 问题分析</button>
          <button class="small" data-nav="v22-ai-retro">${I.search||''} 项目复盘</button>
          <button class="small" data-nav="v22-ai-resume">${I.note||''} 简历优化</button>
          <button class="small" data-nav="v22-ai-interview">${I.target||''} 面试辅导</button>
          <button class="small" data-nav="v22-ai-english">${I.globe||''} 英语学习</button>
        </div>
        <p class="muted">进模板页 → 勾选/粘贴素材 → 一键生成，结果可转成工作记录。</p>
        <h3 class="sectiontitle">${I.bulb||''} 可保存为</h3>
        <p class="muted">每条回答下方可：复制 / 转成工作记录 / 转成学习计划 / 转成成果卡草稿。</p>
        <h3 class="sectiontitle">📐 当前写作标准</h3>
        <div class="muted">${stds.slice(0,6).map(s=>esc(s.name)).join('、')||'暂无'}</div>
        <div class="toolbar"><button class="small" data-nav="v22-standards">去维护标准</button><button class="small" data-nav="v22-ai-promptgen">生成提示词</button></div>
        <h3 class="sectiontitle">${I.clock||''} 最近对话</h3>
        ${recentSessions().map(s=>`<div class="rowitem"><span class="muted">${esc((s.at||'').slice(5,16).replace('T',' '))}</span><span>${s.n} 条</span><button class="small" data-action="v22-ai-chat-open" data-id="${esc(s.id)}">打开</button></div>`).join('')||empty('暂无历史对话','问过一次 AI 后，这里会按时间留下会话。')}
      </div>
    </div>`;
  });
  function chatBubble(m){
    if(m.role==='user')return `<div class="nl-msg user"><div class="nl-bubble">${esc(m.content)}</div></div>`;
    return `<div class="nl-msg sys"><div class="nl-card"><div class="chatmeta">${I.robot||''} ${esc((m.at||'').slice(5,16).replace('T',' '))}</div><div class="chattext asst-md">${markdownHtml(m.content)}</div>
      <div class="nl-acts"><button class="small" data-action="v22-ai-msg-copy" data-id="${esc(m.id)}">复制</button>
      <button class="small" data-action="v22-ai-msg-record" data-id="${esc(m.id)}">转工作记录</button>
      <button class="small" data-action="v22-ai-msg-plan" data-id="${esc(m.id)}">转学习计划</button>
      <button class="small" data-action="v22-ai-msg-achv" data-id="${esc(m.id)}">转成果卡</button></div></div></div>`;
  }
  function recentSessions(){
    const d=S().ensure();const map={};
    d.aiHistory.forEach(m=>{const s=m.sessionId;map[s]=map[s]||{id:s,n:0,at:m.at};map[s].n++;if(m.at>map[s].at)map[s].at=m.at});
    return Object.values(map).sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,8);
  }
  on('v22-ai-chat-ctxall',()=>{chatCtx=[...$$('.chatctx')].map(c=>c.dataset.text);$$('.chatctx').forEach(c=>c.checked=true);toast('已全选 '+chatCtx.length+' 条上下文')});
  on('v22-ai-chat-ctxnone',()=>{chatCtx=[];$$('.chatctx').forEach(c=>c.checked=false);toast('已清空上下文')});
  on('v22-ai-chat-send',async()=>{
    const inp=$('#chatInput'),text=inp?inp.value.trim():'';
    if(!text)return;
    if(!available()){toast('AI 增强未启用，已拒绝回答');return}
    chatCtx=[...$$('.chatctx:checked')].map(c=>c.dataset.text);
    if(!confirmSendOnce(Math.max(1,chatCtx.length)))return;
    pushMsg('user',text);
    inp.value='';
    const hist=chatMessages().slice(-8,-1).map(m=>({role:m.role,content:m.content}));
    let s='',ctx=[];
    const intent=detectIntent(text),scene=intent.scope;
    const source=chatCtx.length?chatCtx:asstCtx(scene,text);
    for(const l of source){if((s+l).length>7500)break;ctx.push(l);s+=l+'\n'}
    const task=scene!=='chat'?intent.task+'\n我的原始要求：'+text:text;
    const msgs=buildMessages(scene,task,ctx,hist);
    REFRESH();
    abortCtrl=new AbortController();
    try{
      const content=await call(msgs,{signal:abortCtrl.signal,temperature:0.6});
      pushMsg('assistant',content,ctx);
    }catch(e){pushMsg('assistant','⚠️ 调用失败：'+e.message+'\n可用小助手面板的「复制 Prompt」降级到豆包网页。')}
    finally{abortCtrl=null}
    REFRESH();
  });
  on('v22-ai-chat-stop',()=>{if(abortCtrl){abortCtrl.abort();abortCtrl=null;toast('已请求停止')}else toast('当前没有进行中的回答')});
  on('v22-ai-chat-new',()=>{localStorage.setItem(SESS,'S'+Date.now().toString(36));chatCtx=[];toast('已新建对话');REFRESH()});
  on('v22-ai-chat-clear',()=>{if(!confirm('清空当前对话？（历史记录将从本机删除）'))return;
    const d=S().ensure(),s=session();d.aiHistory=d.aiHistory.filter(m=>m.sessionId!==s);save();toast('已清空当前对话');REFRESH()});
  on('v22-ai-chat-open',id=>{localStorage.setItem(SESS,id);chatCtx=[];toast('已打开历史对话');REFRESH()});
  const findMsg=id=>S().ensure().aiHistory.find(m=>m.id===id);
  on('v22-ai-msg-copy',id=>{const m=findMsg(id);if(m)window.PMCP2.copyText(m.content)});
  on('v22-ai-msg-record',id=>{const m=findMsg(id);if(!m)return;
    const rec={id:uid('R'),date:T(),title:(m.content.split('\n').find(x=>x.trim())||'AI对话记录').replace(/^[#*\-\s\d.、]+/,'').slice(0,40),
      project:'',tags:[],done:m.content,issue:'',public:false,createdAt:new Date().toISOString(),source:'AI助手'};
    S().ensure().records.unshift(rec);
    S().logOp({source:'AI助手',action:'转为工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
    save();toast('已转为工作记录（私密）');REFRESH()});
  on('v22-ai-msg-plan',id=>{const m=findMsg(id);if(!m)return;
    const rec={id:uid('PL'),name:(m.content.split('\n').find(x=>x.trim())||'AI学习计划').replace(/^[#*\-\s\d.、]+/,'').slice(0,40),priority:'中',due:S().addDays(T(),7),status:'进行中',skill:'',content:m.content,createdAt:new Date().toISOString()};
    S().ensure().plans.unshift(rec);
    S().logOp({source:'AI助手',action:'转为学习计划',entityType:'计划',entityId:rec.id,before:null,after:clone(rec),summary:rec.name});
    save();toast('已转为学习计划');REFRESH()});
  on('v22-ai-msg-achv',id=>{const m=findMsg(id);if(!m)return;
    const rec={id:uid('AC'),title:(m.content.split('\n').find(x=>x.trim())||'成果卡').replace(/^[#*\-\s\d.、]+/,'').slice(0,40),summary:m.content,public:false,createdAt:new Date().toISOString(),source:'AI助手'};
    S().ensure().achievementCards.unshift(rec);
    S().logOp({source:'AI助手',action:'转为成果卡草稿',entityType:'成果卡',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
    save();toast('已转为成果卡草稿（私密）');REFRESH()});

  R('v22-ai-history','AI智能助手','AI对话历史',()=>{
    const d=S().ensure();
    return `${head('AI对话历史','按会话分组；可打开继续或删除')}
    <div class="card"><div class="toolbar"><button class="primary" data-action="v22-ai-chat-new">＋ 新对话</button><button data-action="v22-ai-chat-clearall">清空全部历史</button><span class="badge info">共 ${d.aiHistory.length} 条消息</span></div>
    ${recentSessions().map(s=>{
      const ms=d.aiHistory.filter(m=>m.sessionId===s.id);
      return `<div class="sessbox"><div class="rowitem"><b>${esc((ms.find(m=>m.role==='user')||{}).content||'（空对话）').slice(0,50)}</b>
        <span><span class="muted">${esc((s.at||'').slice(0,16).replace('T',' '))} · ${ms.length} 条</span>
        <button class="small" data-action="v22-ai-chat-open" data-id="${esc(s.id)}">打开</button></span></div>
        <div class="muted">${ms.slice(-2).map(m=>esc((m.role==='user'?'我：':'AI：')+m.content.slice(0,80))).join(' / ')}</div></div>`}).join('')||empty('暂无对话历史','在左侧问题框里问一句，这里会留下历史。')}</div>`;
  });
  on('v22-ai-chat-clearall',()=>{if(!confirm('清空全部 AI 对话历史？此操作不可撤销。'))return;S().ensure().aiHistory=[];save();toast('已清空全部对话历史');N().renderApp()});

  /* ============================================================
   * 十、PC 小助手悬浮侧边面板
   * ============================================================ */
  const AKEY='pmc_v22_assistant',ACOLLAPSE='pmc_v22_asst_collapsed';
  function aHist(){try{return JSON.parse(localStorage.getItem(AKEY)||'[]')}catch{return[]}}
  function aPush(role,content,extra){
    const h=aHist();h.push({role,content,at:new Date().toISOString(),...(extra||{})});
    if(h.length>200)localStorage.setItem(AKEY,JSON.stringify(h.slice(-200)));
    else localStorage.setItem(AKEY,JSON.stringify(h));
  }
  /* 自由输入先识别真实意图，不再把所有话都当普通聊天 */
  function detectIntent(text){
    const s=String(text||'');
    const has=re=>re.test(s);
    if(has(/会议纪要|会议记录|会议总结|开会|纪要/))return {scope:'minutes',task:'把下面的会议原文整理成可以直接发群的会议纪要。'};
    if(has(/待办|拆解|拆分任务|拆任务|派活|任务分解/))return {scope:'todo',task:'把下面的目标拆解成可执行待办清单。'};
    if(has(/日报|今日总结|今天.*总结/))return {scope:'daily',task:'请根据我选定日期的真实记录与素材，直接生成可以提交的日报。'};
    if(has(/周报|本周总结|周会汇报/))return {scope:'weekly',task:'请根据本周真实记录、项目与节点，直接生成可以提交的周报。'};
    if(has(/逾期|延期|超时/))return {scope:'overdue',task:'列出全部逾期事项，按影响交期、成本、效率排序，并给出第一步动作。'};
    if(has(/本周学什么|学习计划|提升计划/))return {scope:'study',task:'结合我的计划、素材和PMC能力标准，生成本周学习安排。'};
    if(has(/进度|进展|完成情况/))return {scope:'progress',task:'汇总我的真实进度：整体完成度、各项目已完成事项、进行中事项与主要风险。'};
    if(has(/下一步|行动建议|优先做什么/))return {scope:'advice',task:'给出3~5条按优先级排列的下一步行动建议。'};
    if(has(/成果卡|STAR|工作成果|业绩提炼/))return {scope:'star',task:'从真实经历中提炼最有分量的成果，按STAR格式输出。'};
    if(has(/复盘/))return {scope:'retro',task:'基于真实资料做项目复盘，量化目标与结果差距。'};
    if(has(/简历/))return {scope:'resume',task:'把真实素材改写为可直接放入简历的成果要点。'};
    if(has(/面试/))return {scope:'interview',task:'结合真实经历生成面试问题、考察点与回答要点。'};
    if(has(/英语|英文|口语|词汇/))return {scope:'english',task:'结合我的工作与词汇库生成英语学习材料。'};
    if(has(/问题分析|原因分析|根因/))return {scope:'issue',task:'把真实问题整理成问题、原因、措施、状态的闭环分析。'};
    return {scope:'chat',task:s};
  }
  function asstCtx(scope,question){
    const d=db(),t=T(),out=[];
    const recLine=r=>cut(`[记录 ${r.date||''}] ${r.title||''}｜项目：${r.project||'—'}｜完成：${r.done||r.content||'—'}｜学习：${r.learn||'—'}｜心得：${r.insight||'—'}｜问题：${r.issue||'—'}${r.reason?'｜原因：'+r.reason:''}${r.measure?'｜措施：'+r.measure:''}${r.status?'｜状态：'+r.status:''}`,240);
    const msOpen=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const plansOpen=(d.plans||[]).filter(x=>x.status!=='完成');
    const projectLines=()=>{(d.projects||[]).forEach(p=>out.push(cut(`[项目] ${p.name}｜阶段：${p.stage||'—'}｜状态：${p.status||'—'}｜说明：${p.description||'—'}`,220)))};
    const nodeLines=()=>msOpen.slice(0,14).forEach(x=>out.push(cut(`[节点] ${x.title||x.model||''}｜项目：${x.projectName||x.project||''}｜到期：${x.due||'未设'}｜状态：${x.status||'—'}｜缺口：${x.gap||'—'}｜措施：${x.action||'—'}`,220)));
    if(scope==='daily'){
      let day=t;
      let recs=(d.records||[]).filter(r=>r.date===day);
      if(!recs.length){const dates=[...new Set((d.records||[]).map(r=>r.date).filter(Boolean))].sort().reverse();if(dates.length){day=dates[0];recs=(d.records||[]).filter(r=>r.date===day)}}
      out.push(`[生成口径] 日报日期=${day}；今天=${t}；${day===t?'使用今日记录':'今日无记录，自动使用最近有记录的工作日'}`);
      recs.forEach(r=>out.push(recLine(r)));
      projectLines();nodeLines();
    }else if(scope==='weekly'){
      const ws=S().weekStart(),we=S().weekEnd(ws);
      out.push(`[生成口径] 周报周期=${ws}~${we}`);
      (d.records||[]).filter(r=>r.date>=ws&&r.date<=we).forEach(r=>out.push(recLine(r)));
      projectLines();nodeLines();
    }else if(scope==='minutes'){
      out.push('[说明] 会议原文由我直接输入；仅用原文信息，不要补写原文没有的讨论。');
      projectLines();
    }else if(scope==='todo'){
      out.push(`[生成口径] 参考我在办节点与未完成计划，把目标拆到人头上；今天=${t}`);
      nodeLines();plansOpen.slice(0,10).forEach(p=>out.push(cut(`[在办计划] ${p.name}｜截止：${p.due||'—'}｜状态：${p.status||'—'}`,200)));
      (d.records||[]).slice(0,8).forEach(r=>out.push(recLine(r)));
    }else if(scope==='progress'||scope==='advice'||scope==='chat'||scope==='star'||scope==='retro'||scope==='resume'){
      (d.records||[]).slice(0,scope==='chat'?14:24).forEach(r=>out.push(recLine(r)));
      projectLines();nodeLines();
      (d.achievementCards||[]).slice(0,8).forEach(c=>out.push(cut(`[成果卡] ${c.title||''}｜${c.summary||''}`,220)));
    }
    if(scope==='study'){
      plansOpen.slice(0,14).forEach(p=>out.push(cut(`[学习计划] ${p.name}｜截止：${p.due||'—'}｜状态：${p.status||'—'}｜内容：${p.note||p.content||'—'}`,220)));
      out.push(`[英语] 单词共 ${(d.vocab||[]).length} 个，错词 ${(d.vocab||[]).filter(v=>v.state==='错词').length} 个`);
      (d.sops||[]).slice(0,6).forEach(s=>out.push(cut(`[SOP] ${s.title||s.name||''}｜${s.content||s.body||''}`,220)));
    }
    if(scope==='overdue'||scope==='advice'){
      msOpen.filter(x=>x.due&&x.due<t).forEach(x=>out.push(`[逾期节点] ${x.title||x.model||''}｜项目：${x.projectName||x.project||''}｜到期：${x.due}｜缺口：${x.gap||'—'}`));
      plansOpen.filter(x=>x.due&&x.due<t).forEach(x=>out.push(`[逾期计划] ${x.name}｜到期：${x.due}`));
      (d.demands||[]).filter(x=>x.due&&x.due<t&&!['已交付','已完成'].includes(x.status)).forEach(x=>out.push(`[逾期订单] ${x.name||''}｜客户：${x.customer||'—'}｜到期：${x.due}`));
    }
    if(scope==='interview'){
      (d.applications||[]).slice(0,8).forEach(a=>out.push(`[投递] ${a.company||''} ${a.role||a.position||''}｜状态：${a.status||'—'}`));
      (d.interviews||[]).slice(0,8).forEach(i=>out.push(cut(`[面试 ${i.date||''}] ${i.company||''}｜岗位：${i.role||i.position||'—'}｜结果：${i.result||'—'}｜JD：${i.jd||'—'}`,220)));
      (d.records||[]).slice(0,12).forEach(r=>out.push(recLine(r)));
    }
    if(scope==='english'){
      (d.vocab||[]).slice(0,24).forEach(v=>out.push(cut(`[词汇] ${v.word||v.en||''}｜${v.meaning||v.cn||''}｜例句：${v.example||'—'}`,160)));
      (d.records||[]).slice(0,6).forEach(r=>out.push(recLine(r)));
    }
    if(scope==='issue'){
      (d.records||[]).filter(r=>r.issue).slice(0,16).forEach(r=>out.push(recLine(r)));
      nodeLines();
    }
    if(scope==='chat'){
      out.push(`[概览] 记录 ${(d.records||[]).length} 条｜项目 ${(d.projects||[]).length} 个｜未闭环节点 ${msOpen.length} 个｜进行中计划 ${plansOpen.length} 个｜单词 ${(d.vocab||[]).length} 个`);
    }
    let s='',arr=[];
    for(const line of [...new Set(out)]){if((s+line).length>7500)break;arr.push(line);s+=line+'\n'}
    return arr;
  }
  const QUICK=[
    {k:'progress',ic:'chart',label:'我的进度',q:'基于下面的真实数据，汇总我最近的工作进度：完成了什么、进行中的事项、主要风险。按项目分组，能用数字就用数字。'},
    {k:'study',ic:'books',label:'本周学什么',q:'基于下面的真实数据，告诉我本周该学什么，并按 PMC 能力项（计划/物料/协同/数据）给出每日可执行安排。'},
    {k:'overdue',ic:'clock',label:'哪些逾期',q:'列出下面数据中所有逾期事项，按“影响交期>影响成本>影响效率”排序，并给处理优先级与第一步动作。'},
    {k:'advice',ic:'target',label:'下一步建议',q:'基于下面的真实数据给出 3~5 条下一步行动建议，每条写清：做什么、为什么、什么时候做、需要谁配合。'},
    {k:'goto-todo',ic:'puzzle',label:'待办拆解',goto:'v22-ai-todo'},
    {k:'goto-minutes',ic:'note',label:'会议纪要',goto:'v22-ai-minutes'}
  ];
  let asstLastPrompt='',asstBusy=false;
  function inlineMd(s){
    return esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  }
  function markdownHtml(text){
    const lines=String(text||'').replace(/\r/g,'').split('\n');let html='',list='';
    const close=()=>{if(list){html+=list==='ol'?'</ol>':'</ul>';list=''}};
    for(const line of lines){
      const h=line.match(/^(#{1,4})\s+(.+)/),num=line.match(/^\s*\d+[.、]\s+(.+)/),bul=line.match(/^\s*[-*•]\s+(.+)/);
      if(h){close();const n=Math.min(h[1].length+1,5);html+=`<h${n}>${inlineMd(h[2])}</h${n}>`}
      else if(num){if(list!=='ol'){close();html+='<ol>';list='ol'}html+='<li>'+inlineMd(num[1])+'</li>'}
      else if(bul){if(list!=='ul'){close();html+='<ul>';list='ul'}html+='<li>'+inlineMd(bul[1])+'</li>'}
      else if(!line.trim()){close()}
      else{close();html+='<p>'+inlineMd(line)+'</p>'}
    }
    close();return html;
  }
  function asstBubble(m,idx){
    if(m.role==='user')return `<div class="asst-msg user"><div class="asst-bub">${esc(m.content)}</div></div>`;
    const saveBtn=m.intent&&['daily','weekly','star','retro','resume'].includes(m.intent)?`<button class="asst-copy" data-asst="saveanswer" data-idx="${idx}">${I.hardDrive||''} 保存到系统</button>`:'';
    const copyBtn=m.prompt?`<button class="asst-copy" data-asst="copyprompt">${I.clipboard||''} 复制 Prompt</button>`
      :(m.copyable?`<button class="asst-copy" data-asst="copymsg" data-idx="${idx}">${I.clipboard||''} 复制</button>${saveBtn}`:'');
    return `<div class="asst-msg ai"><div class="asst-bub ai asst-md">${markdownHtml(m.content)}</div><div class="asst-actions">${copyBtn}</div></div>`;
  }
  function asstRender(){
    const log=$('#asstLog');if(!log)return;
    const h=aHist();
    log.innerHTML=(h.length?h.map((m,i)=>asstBubble(m,i)).join('')
      :`<div class="asst-welcome"><b>${I.robot||''} PMC 智能助手</b><p>直接说需求即可：自动识别日报、周报、进度、逾期、成果提炼与英语学习，并自动读取对应素材。</p><div class="asst-samples"><button data-asst="sample">生成本周周报</button><button data-asst="sample">汇总各项目进度和风险</button><button data-asst="sample">把最近记录提炼成STAR成果</button></div><p class="asst-muted">${available()?'AI 在线 · 自动匹配写作标准':'AI 增强未启用 · 本地业务可正常使用'}</p></div>`)+(asstBusy?'<div class="asst-thinking"><span></span><span></span><span></span> 正在读取素材并生成…</div>':'');
    log.scrollTop=log.scrollHeight;
  }
  function asstOpen(o){
    const p=$('#asstPanel');if(!p)return;
    p.classList.toggle('open',o);
    localStorage.setItem(ACOLLAPSE,o?'0':'1');
    if(o)asstRender();
  }
  async function asstAsk(scope,question){
    if(asstBusy){toast('正在生成，请稍候');return}
    const extra=($('#asstExtra')?.value||'').trim();
    const intent=scope==='chat'?detectIntent(question):{scope,task:question};
    const actualScope=intent.scope;
    let q=(scope==='chat'&&actualScope!=='chat'?intent.task+'\n我的原始要求：'+question:question);
    if(extra)q+='\n补充要求：'+extra;
    if(OUTFMT[actualScope])q+='\n'+OUTFMT[actualScope];
    const ctx=asstCtx(actualScope,question);
    const needFacts=['daily','weekly','progress','overdue','star','retro','resume','issue'].includes(actualScope);
    const hasFacts=actualScope==='chat'||ctx.some(x=>/^\[(记录|素材|项目|节点|逾期)/.test(x));
    aPush('user',question+(extra?'｜'+extra:''));
    if(needFacts&&!hasFacts){
      aPush('assistant','暂时没有可引用的工作记录或项目素材。请先录入一条工作记录；如果你要写的是不依赖真实记录的方案、文案或学习计划，可以直接告诉我主题和要求。',{copyable:true});
      asstRender();return;
    }
    const hist=aHist().filter(m=>(m.role==='user'||m.role==='assistant')&&!m.intent).slice(-4).map(m=>({role:m.role,content:m.content}));
    const msgs=buildMessages(actualScope,q,ctx,hist);
    asstLastPrompt=readable(msgs);
    asstBusy=true;asstRender();
    if(!available()){
      aPush('assistant','⚠️ AI 后端未配置。本地业务不受影响；可点下方「复制 Prompt」到其他 AI 工具继续。',{prompt:true});
      asstBusy=false;asstRender();return;
    }
    try{
      const content=await call(msgs,{timeout:120});
      aPush('assistant',content,{copyable:true,intent:actualScope});
    }catch(e){
      aPush('assistant','⚠️ 本次生成失败：'+e.message+'\n可重试，或点下方「复制 Prompt」降级使用。',{prompt:true});
    }
    asstBusy=false;asstRender();
  }
  function saveAssistantAnswer(idx){
    const m=aHist()[+idx];if(!m||!m.content)return;
    const d=S().ensure(),now=new Date().toISOString(),text=m.content;
    if(m.intent==='daily'){
      const marker=text.match(/20\d{2}-\d{2}-\d{2}/),date=marker?marker[0]:T();
      const prev=d.dailyReports.find(x=>x.date===date);
      if(prev){prev.p1=text;prev.updatedAt=now}else d.dailyReports.unshift({id:uid('DR'),date,p1:text,p2:'',p3:'',updatedAt:now,source:'assistant'});
      save();toast('已保存到 '+date+' 日报');
    }else if(m.intent==='weekly'){
      const ws=S().weekStart(),prev=d.weeklyReports.find(x=>x.ws===ws);
      if(prev){prev.p1=text;prev.updatedAt=now}else d.weeklyReports.unshift({id:uid('WR'),ws,we:S().weekEnd(ws),p1:text,p2:'',p3:'',updatedAt:now,source:'assistant'});
      save();toast('已保存到本周周报');
    }else if(m.intent==='star'){
      const first=text.split('\n').find(x=>x.trim())||'AI成果卡';
      d.achievementCards.unshift({id:uid('AC'),title:first.replace(/^[#*\-\s\d.、]+/,'').slice(0,40),summary:text,public:false,createdAt:now,source:'assistant'});
      save();toast('已保存为私密成果卡');
    }else if(m.intent==='retro'){
      d.retros.unshift({id:uid('RT'),date:T(),project:matchProjectLoose(text),content:text,createdAt:now,source:'assistant'});save();toast('已保存到项目复盘');
    }else if(m.intent==='resume'){
      d.resumeVersions.unshift({id:uid('RV'),name:'AI简历素材_'+now.slice(0,10),content:text,createdAt:now,source:'assistant'});save();toast('已保存为简历版本');
    }
  }
  /* 本地素材快照（纯本地规则拼装，未经 AI 加工 —— 仅作素材底稿） */
  function asstLocal(kind){
    try{
      if(kind==='daily'){
        const g=window.PMCP2.genDaily(T());
        const txt=g.warn?('⚠️ '+g.warn):`📋 本地素材快照（未经 AI 加工，仅作底稿）\n\n【一、今日工作完成情况】\n${g.p1||'（空）'}\n\n【二、今日问题及处理情况】\n${g.p2||'（无）'}\n\n【三、下一步工作计划】\n${g.p3||'（无）'}\n\n${g.note||''}\n\n👉 想要成稿，请点上方的「📈 我的进度」或到「AI日报生成」页勾选记录后生成。`;
        aPush('assistant',txt,{copyable:true});
      }else{
        const ws=S().weekStart(),we=S().weekEnd(ws);
        const g=window.PMCP2.genWeekly(ws,we);
        const txt=g.warn?('⚠️ '+g.warn):`📋 本地素材快照（未经 AI 加工，仅作底稿）\n\n【第一部分：个人成果】\n${g.p1||'（空）'}\n\n【第二部分：问题及改善】\n${g.p2||'（无）'}\n\n【第三部分：可分享的小结】\n${g.p3||'（无）'}\n\n${g.note||''}\n\n👉 想要成稿，请到「AI周报生成」页勾选记录后生成。`;
        aPush('assistant',txt,{copyable:true});
      }
    }catch(e){aPush('assistant','⚠️ 本地生成失败：'+e.message)}
    asstRender();
  }
  function asstInject(){
    if(!$('#v22-asst-style')){
      const st=document.createElement('style');st.id='v22-asst-style';
      st.textContent=ASST_CSS;
      document.head.appendChild(st);
    }
    if($('#asstBall'))return;
    const ball=document.createElement('button');ball.id='asstBall';ball.title='PMC 小助手';
    ball.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.7 4.6L18.3 9l-4.6 1.7L12 15.3 10.3 10.7 5.7 9l4.6-1.4L12 3z"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z"/></svg>';
    const panel=document.createElement('div');panel.id='asstPanel';
    panel.innerHTML=`<div class="asst-head"><b>${I.robot||''} PMC 智能助手</b><span class="asst-st" id="asstSt">…</span><button data-asst="close" title="收起">✕</button></div>
      <div class="asst-tabs">${QUICK.map(q=>`<button data-asst="quick" data-k="${q.k}">${I[q.ic]||''}${q.label}</button>`).join('')}</div>
      <div class="asst-local"><button class="ai" data-asst="ai-daily">${I.file||''} 生成日报</button><button class="ai" data-asst="ai-weekly">${I.calendar||''} 生成周报</button><button class="ai" data-asst="ai-todo">${I.puzzle||''} 待办拆解</button><button class="ai" data-asst="ai-minutes">${I.note||''} 会议纪要</button></div>
      <div id="asstLog"></div>
      <div class="asst-extra"><input id="asstExtra" placeholder="补充要求（可选）：按周报标准、要量化、300字以内…"></div>
      <div class="asst-input"><textarea id="asstInput" placeholder="直接提需求，如：生成日报 / 汇总项目风险 / 写一份PMC面试自我介绍"></textarea><button data-asst="send">发送</button></div>`;
    document.body.appendChild(ball);document.body.appendChild(panel);
    ball.onclick=()=>{updAsstStatus();asstOpen(true)};
    if(localStorage.getItem(ACOLLAPSE)==='0'){panel.classList.add('open');asstRender()}
    updAsstStatus();
  }
  function updAsstStatus(){const e=$('#asstSt');if(e){e.textContent=available()?'在线':'未配置';e.classList.toggle('off',!available())}}
  let asstEventsBound=false;
  function asstBindEvents(){
    if(asstEventsBound)return;asstEventsBound=true;
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-asst]');if(!b)return;
      const a=b.dataset.asst;
      if(a==='close')asstOpen(false);
      else if(a==='quick'){const q=QUICK.find(x=>x.k===b.dataset.k);if(!q)return;if(q.goto)N().navigate(q.goto);else asstAsk(q.k,q.q)}
      else if(a==='ai-daily')asstAsk('daily','请生成日报');
      else if(a==='ai-weekly')asstAsk('weekly','请生成本周周报');
      else if(a==='ai-todo')N().navigate('v22-ai-todo');
      else if(a==='ai-minutes')N().navigate('v22-ai-minutes');
      else if(a==='local-daily')asstAsk('daily','请生成日报');
      else if(a==='local-weekly')asstAsk('weekly','请生成本周周报');
      else if(a==='sample'){const inp=$('#asstInput');if(inp)inp.value=b.textContent;asstAsk('chat',b.textContent)}
      else if(a==='saveanswer')saveAssistantAnswer(+b.dataset.idx);
      else if(a==='copyprompt'){if(asstLastPrompt)window.PMCP2.copyText(asstLastPrompt)}
      else if(a==='copymsg'){const h=aHist();const m=h[+b.dataset.idx];if(m)window.PMCP2.copyText(m.content)}
      else if(a==='send'){
        const inp=$('#asstInput'),text=inp?inp.value.trim():'';
        if(!text)return;inp.value='';asstAsk('chat',text);
      }
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey&&document.activeElement&&document.activeElement.id==='asstInput'){
        e.preventDefault();const inp=$('#asstInput'),text=inp.value.trim();if(text){inp.value='';asstAsk('chat',text)}
      }
    });
  }

  /* ============================================================
   * 十一、系统信息页注入「AI 后端服务」配置卡
   * ============================================================ */
  function injectSettingsCard(){
    try{
      if(N().current!=='v22-sysinfo')return;
      const main=document.getElementById('main');if(!main||main.querySelector('#be-card'))return;
      const div=document.createElement('div');div.innerHTML=backendCardHTML(true);
      const card=div.firstChild;
      const anchor=main.querySelector('.card')||null;
      main.insertBefore(card,anchor?anchor.nextSibling:main.firstChild);
    }catch(e){}
  }
  function ensureInjected(){
    if(!document.body)return;
    asstInject();
    injectSettingsCard();
  }
  let ensureTimer=null;
  function scheduleEnsure(){
    if(ensureTimer)return;
    ensureTimer=setTimeout(()=>{ensureTimer=null;ensureInjected()},0);
  }
  const ASST_CSS=`
#asstBall{position:fixed;right:16px;bottom:96px;z-index:9990;width:52px;height:52px;border-radius:50%;border:0;cursor:pointer;
  background:linear-gradient(135deg,var(--primary),var(--accent-2,var(--primary)));color:#fff;font-size:24px;box-shadow:0 6px 18px rgba(0,0,0,.25);transition:transform .15s}
#asstBall:hover{transform:scale(1.06)}
#asstPanel{position:fixed;right:0;top:0;bottom:0;width:min(420px,100vw);z-index:9991;display:flex;flex-direction:column;
  background:var(--bg-2,var(--bg));border-left:1px solid var(--border);box-shadow:-8px 0 24px rgba(0,0,0,.18);
  transform:translateX(105%);transition:transform .25s ease;color:var(--text)}
#asstPanel.open{transform:translateX(0)}
.asst-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--border);background:var(--bg-3,var(--bg))}
.asst-head b{font-size:14px}.asst-head .asst-st{font-size:11px;padding:2px 8px;border-radius:99px;background:var(--primary-soft);color:var(--primary);font-weight:600}
.asst-head .asst-st.off{background:var(--bg);color:var(--muted)}
.asst-head button{margin-left:auto;border:1px solid var(--border);background:transparent;color:var(--muted);border-radius:8px;padding:4px 8px;cursor:pointer}
.asst-tabs{display:flex;gap:6px;padding:10px 12px;border-bottom:1px solid var(--border);flex-wrap:wrap;background:var(--bg)}
.asst-tabs button{flex:1 1 45%;border:1px solid var(--border);background:var(--bg-2,var(--bg));color:var(--text);border-radius:10px;padding:7px 4px;font-size:12px;cursor:pointer;white-space:nowrap}
.asst-tabs button:hover{border-color:var(--primary);color:var(--primary)}
.asst-local{display:flex;gap:6px;padding:0 12px 8px;border-bottom:1px solid var(--border);background:var(--bg)}
.asst-local button{flex:1;border:1px dashed var(--border);background:transparent;color:var(--muted);border-radius:10px;padding:6px;font-size:12px;cursor:pointer}
.asst-local button:hover{color:var(--primary);border-color:var(--primary)}
.asst-local button.ai{color:var(--primary);border-style:solid;font-weight:600;background:var(--primary-soft)}
.asst-actions{display:flex;gap:6px;flex-wrap:wrap}
.asst-md{min-width:0}
.asst-md h2,.asst-md h3,.asst-md h4,.asst-md h5{font-size:14px;line-height:1.45;margin:12px 0 6px;color:var(--primary)}
.asst-md h2:first-child,.asst-md h3:first-child{margin-top:0}
.asst-md p{margin:5px 0;line-height:1.7}
.asst-md ul,.asst-md ol{margin:5px 0 8px;padding-left:20px}
.asst-md li{margin:4px 0;line-height:1.65}
.asst-md strong{font-weight:700;color:var(--text)}
.asst-md code{font-size:12px;background:var(--bg);padding:1px 4px;border-radius:4px}
.asst-samples{display:flex;flex-direction:column;gap:6px;margin:12px 0}
.asst-samples button{border:1px solid var(--border);border-radius:9px;background:var(--bg);color:var(--text);padding:7px;font-size:12px;cursor:pointer;text-align:left}
.asst-thinking{display:flex;align-items:center;gap:4px;color:var(--muted);font-size:12px;padding:6px}
.asst-thinking span{width:6px;height:6px;border-radius:50%;background:var(--primary);animation:asstPulse 1s infinite alternate}
.asst-thinking span:nth-child(2){animation-delay:.2s}.asst-thinking span:nth-child(3){animation-delay:.4s}
@keyframes asstPulse{to{opacity:.25;transform:translateY(-3px)}}
#asstLog{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.asst-welcome{text-align:center;color:var(--muted);font-size:13px;padding:18px 8px;line-height:1.7}
.asst-muted{font-size:12px;color:var(--muted)}
.asst-msg{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.asst-msg.user{align-items:flex-end}
.asst-bub{max-width:92%;padding:9px 12px;border-radius:12px;font-size:13px;line-height:1.6;background:var(--primary);color:#fff;border-bottom-right-radius:4px;word-break:break-word}
.asst-bub.ai{background:var(--bg-3,var(--bg));color:var(--text);border:1px solid var(--border);border-bottom-left-radius:4px;border-bottom-right-radius:12px}
.asst-copy{align-self:flex-start;border:1px solid var(--border);background:transparent;color:var(--primary);border-radius:8px;padding:3px 10px;font-size:12px;cursor:pointer}
.asst-extra{padding:8px 12px 0;background:var(--bg)}
.asst-extra input{width:100%;box-sizing:border-box;border:1px dashed var(--border);border-radius:8px;padding:7px 10px;font-size:12px;background:transparent;color:var(--text);font-family:inherit}
.asst-input{display:flex;gap:6px;padding:10px 12px;border-top:1px solid var(--border);background:var(--bg)}
.asst-input textarea{flex:1;min-height:38px;max-height:90px;resize:vertical;border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:13px;background:var(--bg-2,var(--bg));color:var(--text);font-family:inherit}
.asst-input button{border:0;border-radius:10px;padding:0 16px;background:var(--primary);color:#fff;cursor:pointer;font-size:13px;white-space:nowrap}
@media(max-width:900px){
  #asstPanel{width:100vw;border-left:0;top:auto;height:72vh}
  #asstBall{bottom:76px;right:12px;width:46px;height:46px}
}`;
  asstBindEvents();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initInject);
  else initInject();
  function initInject(){
    ensureInjected();
    try{new MutationObserver(scheduleEnsure).observe(document.body,{childList:true,subtree:true})}catch{}
  }

  /* ============================================================
   * 十二、对外 API
   * ============================================================ */
  window.PMCAI={call,testConn,available,defaultConfig,defaultName,maskKey,CAPS,
    PRESETS:{后端中转:{note:'密钥在服务端环境变量'}},BUILTIN_PROMPTS,ctxItems,BENCHES,
    backend,setBackend,asstOpen,asstAsk,
    standards,standardsText,buildMessages,SYS,OUTFMT,SCENES};
})();
