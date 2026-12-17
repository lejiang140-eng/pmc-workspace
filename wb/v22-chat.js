/* ============================================================
 * PMC 个人智能工作台 · 群消息记录与研判 (v22-chat.js)
 * 功能：微信 txt 三段式解析 + 进度表截图存档/视觉识别 + AI 研判增强
 *       + 本地规则兜底粗筛待办/风险 + 人工勾选确认后转正式记录。
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-p2.js
 * 原则：只读取真实录入内容，不编造责任人/时限/结果；正式入库一律人工确认。
 * 图片：先入本机附件库存档；未配置视觉模型时仅存档，不猜测文字。
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE, N=()=>window.PMCV22, S=()=>window.PMCSTORE;
  const esc=s=>S().esc(s), db=()=>S().db(), save=()=>S().save(), toast=m=>S().toast(m);
  const on=(a,fn)=>S().on(a,fn);
  const refresh=()=>N().renderMain();
  const uid=p=>S().uid(p), clone=x=>S().clone(x);
  const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
  const val=(id,def='')=>{const e=$(id);return e?e.value:def};

  /* ---------- 解析与研判口径（与需求稿第四、五节一致） ---------- */
  const TIME_RE=/^\s*(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\d{1,2}):(\d{2})\s*$/;
  const TODO_WORDS=['跟进','确认','反馈','提供','对齐','安排','补发','修改','跟催','归档','更新','下订单','下单','编码申请','过编码'];
  const RISK_GROUPS={
    '延期':['推迟','顺延','来不及','赶不上','延误','延期'],
    '缺料':['缺料','缺件','不到料','缺货','物料缺'],
    '卡点':['阻塞','做不了','异常','报错','不合格','返工','卡住','无法完成'],
    '责任':['没人接','推诿','责任不清','没人跟进']
  };
  const DUE_RE=/今天|明天|后天|下周|周[一二三四五六日天]|\d{1,2}月\d{1,2}日|\d{1,2}\/\d{1,2}|[^，。；;]{1,6}前/;

  const VISION_PROMPT='这是一张工作进度表 / 排期表 / 群聊截图。请把图中可见的文字尽量逐条转写为纯文本，'
    +'保留事项、责任人、日期/时限、状态等字段；看不清的写“未识别”，禁止编造。如果是表格，就一行数据一行文字。';

  const AI_PROMPT='你是项目沟通研判助手。下面是一个工作群聊记录（其中标注「进度表截图」的条目来自图片识别文字）。'
    +'只依据原文判断，不要编造原文没有的责任人、时限或风险；原文没有的要素留空。\n'
    +'严格只输出下面这种 JSON，不要任何解释文字：\n'
    +'{"todos":[{"msg":消息序号,"item":"待办事项原文归纳","owner":"责任人，没有留空","due":"时限，没有留空"}],\n'
    +' "risks":[{"msg":消息序号,"category":"延期|缺料|卡点|责任","desc":"风险描述","impact":"影响，没有留空"}]}\n'
    +'没有对应条目就给空数组。';

  function mentionOf(c){const out=[],re=/@([^\s　，。,、：:！!？?）)]+)/g;let m;while((m=re.exec(c)))out.push(m[1]);return out}
  function addressOf(c){const m=c.match(/^([^，,。\s]{1,10})[，,]\s*你/);return m?m[1]:''}

  /* 三段式切分：时间行锚点；上一非空行为发言人；其后到下一块前为内容 */
  function parseChatText(text){
    const lines=String(text||'').split(/\r?\n/);
    const timeIdx=[];
    lines.forEach((l,i)=>{if(TIME_RE.test(l.trim()))timeIdx.push(i)});
    const senders=new Set();
    timeIdx.forEach(t=>{let s=t-1;while(s>=0&&!lines[s].trim())s--;if(s>=0&&!TIME_RE.test(lines[s].trim()))senders.add(s)});
    const consumed=new Set(), messages=[];
    timeIdx.forEach((t,k)=>{
      consumed.add(t);
      const m=lines[t].trim().match(TIME_RE);
      const date=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
      const time=`${m[4].padStart(2,'0')}:${m[5].padStart(2,'0')}`;
      let sender='';
      // 发言人即时间行正上方最近的非空行
      let su=t-1;while(su>=0&&!lines[su].trim())su--;
      if(su>=0&&senders.has(su)){sender=lines[su].trim();consumed.add(su)}
      const next=k+1<timeIdx.length?timeIdx[k+1]:lines.length;
      let content=lines.slice(t+1,next).map((x,j)=>({gi:t+1+j,x:x.replace(/\s+$/,'')})).filter(o=>!senders.has(o.gi));
      content.forEach(o=>consumed.add(o.gi));
      content=content.map(o=>o.x);
      while(content.length&&!content[0].trim())content.shift();
      while(content.length&&!content[content.length-1].trim())content.pop();
      const contentText=content.join('\n').trim();
      if(contentText)messages.push({date,time,sender,content:contentText,mentions:mentionOf(contentText)});
    });
    const unresolved=[];
    lines.forEach((l,i)=>{if(!consumed.has(i)&&l.trim())unresolved.push(l.trim())});
    return {messages,unresolved};
  }

  /* 本地规则兜底：返回 todos / risks 要素；疑问句、简短答复排除；不编造要素 */
  function ruleJudge(msg){
    const c=msg.content.trim();
    const isQuestion=/[?？]\s*$/.test(c);
    const isAck=/^(收到|好的|好|嗯|嗯嗯|明白|了解|可以|行|OK|ok|收到了)[，,。！!]?/.test(c);
    const riskCat=Object.keys(RISK_GROUPS).find(cat=>RISK_GROUPS[cat].some(w=>c.includes(w)));
    const todoHits=TODO_WORDS.filter(w=>c.includes(w));
    const todos=[],risks=[];
    if(isQuestion||isAck)return {todos,risks};
    if(riskCat)risks.push({desc:c,impact:'',category:riskCat});
    if(todoHits.length){
      const owner=msg.mentions[0]||addressOf(c)||'';
      const dm=c.match(DUE_RE);
      todos.push({item:c,owner,due:dm?dm[0]:''});
    }
    return {todos,risks};
  }

  /* 解析 AI 返回的 JSON：容忍代码块包裹、前后解释文字 */
  function parseAiJson(text){
    let s=String(text||'').trim();
    s=s.replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
    const a=s.indexOf('{'),b=s.lastIndexOf('}');
    if(a<0||b<=a)return null;
    let obj=null;
    try{obj=JSON.parse(s.slice(a,b+1))}catch(e){return null}
    const todos=Array.isArray(obj&&obj.todos)?obj.todos:(Array.isArray(obj)?obj:[]);
    const risks=Array.isArray(obj&&obj.risks)?obj.risks:[];
    if(!Array.isArray(todos)||!Array.isArray(risks))return null;
    return {todos,risks};
  }

  function blobToDataUrl(blob){
    return new Promise((res,rej)=>{
      const fr=new FileReader();
      fr.onload=()=>res(String(fr.result||''));
      fr.onerror=()=>rej(new Error('图片读取失败'));
      fr.readAsDataURL(blob);
    });
  }

  /* ---------- 页面状态（展开的批次） ---------- */
  const UIKEY='pmc_v22_chat';
  let ui={open:[]};
  try{ui={...ui,...JSON.parse(localStorage.getItem(UIKEY)||'{}')}}catch{}
  const persistUI=()=>{try{localStorage.setItem(UIKEY,JSON.stringify(ui))}catch{}};
  const isOpen=id=>ui.open.includes(id);
  const toggleOpen=id=>{ui.open=isOpen(id)?ui.open.filter(x=>x!==id):[...ui.open,id];persistUI()};

  const STATUS_BADGE={pending:['warn','待确认'],accepted:['ok','已采纳'],ignored:['private','已忽略'],converted:['info','已转化']};
  const IMG_STATUS={none:['private','仅存档'],pending:['warn','识别中'],done:['ok','已识别'],failed:['bad','识别失败']};
  const ENGINE_LABEL={rule:'规则粗筛',ai:'AI 研判'};

  function projOptions(){
    const names=[...new Set((db().projects||[]).map(p=>p.name).filter(Boolean))];
    return ['（未关联）',...names];
  }

  function judgeSource(msgs,j){
    return msgs.find(m=>m.id===j.messageId);
  }

  function candidateRow(j,msg){
    const f=j.fields||{};
    const typeLabel=j.type==='todo'?'待办':'风险';
    const typeBadge=j.type==='todo'?'info':'bad';
    const [sc,st]=STATUS_BADGE[j.status]||STATUS_BADGE.pending;
    const chips=j.type==='todo'
      ? [f.owner?`责任人：${esc(f.owner)}`:'', f.due?`时限：${esc(f.due)}`:''].filter(Boolean).map(x=>`<span class="badge">${x}</span>`).join('')
      : [f.category?`类别：${esc(f.category)}`:'', f.impact?`影响：${esc(f.impact)}`:''].filter(Boolean).map(x=>`<span class="badge">${x}</span>`).join('');
    const main=j.type==='todo'?(f.item||''):(f.desc||'');
    const source=msg?`${esc(msg.sender||'未知')} · ${esc(msg.date||'')} ${esc(msg.time||'')}`:'';
    return `<div class="rowitem" style="display:flex;gap:10px;align-items:flex-start;padding:10px 0">
      <input type="checkbox" class="jc-pick" data-jid="${esc(j.id)}" style="margin-top:4px">
      <div style="flex:1">
        <div><span class="badge ${typeBadge}">${typeLabel}</span><span class="badge ${sc}">${st}</span><span class="muted" style="font-size:11.5px">${ENGINE_LABEL[j.engine]||ENGINE_LABEL.rule}</span></div>
        <div style="margin:6px 0">${esc(main)}</div>
        <div>${chips}</div>
        <div class="muted" style="margin-top:4px">来源：${source}</div>
      </div>
      <div class="toolbar" style="flex-direction:column;gap:6px">
        ${j.status==='converted'
          ? `<span class="muted" style="font-size:11.5px">已转化 → 记录 ${esc(j.recordId||'')}</span>`
          : j.status==='accepted'
            ? `<button class="primary small" data-action="v22-chat-convert" data-id="${esc(j.id)}">转记录</button>
               <button class="small danger" data-action="v22-chat-judge-set" data-id="${esc(j.id)}::ignored">忽略</button>`
            : `<button class="small" data-action="v22-chat-judge-set" data-id="${esc(j.id)}::accepted">采纳</button>
               <button class="small danger" data-action="v22-chat-judge-set" data-id="${esc(j.id)}::ignored">忽略</button>`}
      </div>
    </div>`;
  }

  function imageRows(b){
    const imgs=b.imageItems||[];
    if(!imgs.length)return '';
    return `<div class="muted" style="margin:10px 0 4px">存档图片（${imgs.length}）</div>
    ${imgs.map(it=>{
      const [sc,st]=IMG_STATUS[it.ocrStatus]||IMG_STATUS.none;
      return `<div class="rowitem" style="padding:6px 0">
        <div><span class="badge">${esc(it.name||'图片')}</span><span class="badge ${sc}">${st}</span>${it.model?`<span class="muted" style="font-size:11.5px"> · ${esc(it.model)}</span>`:''}</div>
        ${it.ocrText?`<div style="margin-top:4px;white-space:pre-line">${esc(it.ocrText)}</div>`:''}
        ${it.error?`<div class="muted" style="margin-top:2px;color:#b91c1c">${esc(it.error)}</div>`:''}
        ${it.ocrStatus==='failed'?`<button class="small" style="margin-top:4px" data-action="v22-chat-vision-retry" data-id="${esc(b.id)}::${esc(it.id)}">重试识别</button>`:''}
      </div>`;
    }).join('')}`;
  }

  function batchCard(b){
    const d=db();
    const msgs=(d.chatMessages||[]).filter(m=>m.batchId===b.id);
    const js=(d.chatJudgments||[]).filter(j=>j.batchId===b.id);
    const todoN=js.filter(j=>j.type==='todo'&&j.status!=='ignored').length;
    const riskN=js.filter(j=>j.type==='risk'&&j.status!=='ignored').length;
    const open=isOpen(b.id);
    const aiOn=window.PMCAI&&window.PMCAI.available();
    const msgRows=msgs.map(m=>`<div class="rowitem" style="padding:8px 0">
      <div><b>${esc(m.sender||'未知')}</b> <span class="muted">${esc(m.date||'')} ${esc(m.time||'')}</span>${(m.mentions||[]).map(x=>`<span class="badge">@${esc(x)}</span>`).join('')}</div>
      <div style="margin-top:4px;white-space:pre-line">${esc(m.content)}</div></div>`).join('');
    const pendingJs=js.filter(j=>j.status!=='ignored');
    const acceptedJs=js.filter(j=>j.status==='accepted');
    const candRows=pendingJs.map(j=>candidateRow(j,judgeSource(msgs,j))).join('');
    return `<div class="card" style="margin-bottom:12px">
      <div class="toolbar" style="flex-wrap:wrap;align-items:center">
        <b>${esc(b.groupName||'未命名群')}</b>
        <span class="muted">${esc(b.date||'')} · 项目：${esc(b.project||'未关联')}</span>
        <span class="badge">消息 ${msgs.length}</span>
        <span class="badge info">待办 ${todoN}</span>
        <span class="badge bad">风险 ${riskN}</span>
        ${(b.imageItems||[]).length?`<span class="badge">图片 ${b.imageItems.length}</span>`:''}
        ${(b.unresolved||[]).length?`<span class="badge warn">未解析 ${b.unresolved.length} 行</span>`:''}
        <span style="flex:1"></span>
        ${aiOn?`<button class="small" data-action="v22-chat-ai-judge" data-id="${esc(b.id)}">AI 重新研判</button>`:''}
        <button data-action="v22-chat-toggle" data-id="${esc(b.id)}">${open?'收起':'展开'}</button>
        <button class="danger small" data-action="v22-chat-batch-del" data-id="${esc(b.id)}">删除批次</button>
      </div>
      ${b.note?`<p class="muted" style="margin:6px 0 0">备注：${esc(b.note)}</p>`:''}
      ${open?`<div style="margin-top:10px">
        ${imageRows(b)}
        <div class="muted" style="margin:10px 0 4px">原始消息（${msgs.length} 条）</div>
        ${msgRows||'<div class="muted">无消息</div>'}
        ${(b.unresolved||[]).length?`<div class="muted" style="margin:6px 0">未解析行：${esc(b.unresolved.slice(0,5).join(' / '))}${b.unresolved.length>5?' …':''}</div>`:''}
        <div class="muted" style="margin:10px 0 4px">研判候选（对照原文复核；确认后下一阶段转正式记录）</div>
        ${candRows||'<div class="empty"><b>本批次无待办与风险候选</b><span>这批消息里没有需要转成待办或风险的句子。</span></div>'}
        ${pendingJs.length?`<div class="toolbar" style="margin-top:10px">
          <button class="primary small" data-action="v22-chat-judge-bulk" data-id="accepted">采纳所选</button>
          <button class="small danger" data-action="v22-chat-judge-bulk" data-id="ignored">忽略所选</button>
          ${acceptedJs.length?`<button class="primary" data-action="v22-chat-convert-batch" data-id="${esc(b.id)}">转化已采纳（${acceptedJs.length}）</button>`:''}
        </div>`:''}
      </div>`:''}
    </div>`;
  }

  function page(){
    const d=db();
    const batches=(d.chatBatches||[]).slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const msgs=d.chatMessages||[], js=d.chatJudgments||[];
    const todoN=js.filter(j=>j.type==='todo'&&j.status!=='ignored').length;
    const riskN=js.filter(j=>j.type==='risk'&&j.status!=='ignored').length;
    const opts=projOptions().map(o=>`<option ${o==='（未关联）'?'selected':''}>${esc(o)}</option>`).join('');
    const aiOn=window.PMCAI&&window.PMCAI.available();
    const visOn=window.PMC_VISION&&window.PMC_VISION.enabled();
    return `${C().head('群消息研判','上传群聊 txt 与进度表截图，研判待办与风险，人工确认后转记录')}
    <div class="card">
      <div class="toolbar" style="flex-wrap:wrap;align-items:center">
        <select id="ch-project">${opts}</select>
        <input id="ch-group" placeholder="来源群名（必填）" style="max-width:200px">
        <input id="ch-note" placeholder="录入备注（可选）" style="max-width:200px">
        <input id="ch-file" type="file" accept=".txt,text/plain">
        <input id="ch-imgs" type="file" accept="image/*" multiple title="进度表 / 群聊截图，先存档再识别">
        <button class="primary" data-action="v22-chat-import">上传并研判</button>
      </div>
      <div class="muted" style="margin-top:6px">可同时上传微信导出的 txt 与多张进度表截图。图片先存本机附件库${visOn?'':'；当前未配置图片识别代理，图片仅存档不转文字'}${aiOn?'':'；当前 AI 后端未连接，研判仅用本地规则'}。所有候选都要对照原文人工确认，未确认不会写入正式记录。</div>
    </div>
    <div class="cards" style="margin:12px 0">
      <div class="kpi c-blue"><div class="label">消息批次</div><div class="num">${batches.length}</div></div>
      <div class="kpi c-teal"><div class="label">消息条数</div><div class="num">${msgs.length}</div></div>
      <div class="kpi c-green"><div class="label">待办候选</div><div class="num">${todoN}</div></div>
      <div class="kpi c-red"><div class="label">风险候选</div><div class="num">${riskN}</div></div>
    </div>
    ${batches.map(batchCard).join('')||'<div class="empty"><b>暂无群消息批次</b><span>上传微信导出的 txt 或进度表截图，开始第一批研判。</span></div>'}`;
  }

  /* ---------- 图片存档与视觉识别 ---------- */
  async function recognizeImage(batchId,imageId){
    const d=db(), b=d.chatBatches.find(x=>x.id===batchId);
    const it=(b&&(b.imageItems||[])).find(x=>x.id===imageId);
    if(!b||!it)return;
    const V=window.PMC_VISION;
    if(!V||!V.enabled()){it.ocrStatus='none';save();return}
    let rec=null;
    try{rec=await S().getFile(imageId)}catch(e){rec=null}
    if(!rec||!rec.blob){it.ocrStatus='failed';it.error='附件本体读取失败';save();refresh();return}
    it.ocrStatus='pending';save();
    try{
      const dataUrl=await blobToDataUrl(rec.blob);
      const r=await V.extract({dataUrl,maxTokens:1200,prompt:VISION_PROMPT});
      const text=String(r.text||'').trim();
      it.model=r.model||'';
      if(text){
        it.ocrText=text; it.ocrStatus='done';
        appendOcrMessage(b,it,text);
      }else{
        it.ocrStatus='failed'; it.error='模型未返回可识别文字';
      }
      save();refresh();
    }catch(e){
      it.ocrStatus='failed';
      it.error=V&&V.explain?V.explain(e):(e&&e.message||String(e));
      save();refresh();
    }
  }

  function appendOcrMessage(batch,imgItem,text){
    const d=db(), now=new Date().toISOString();
    const m={id:uid('CHM'),batchId:batch.id,date:S().TODAY(),time:new Date().toTimeString().slice(0,5),
      sender:'（进度表截图）',content:text,mentions:[],attachmentIds:[imgItem.id],
      ocrText:text,ocrStatus:'done',sourceImageId:imgItem.id};
    d.chatMessages.push(m);
    const {todos,risks}=ruleJudge(m);
    todos.forEach(f=>d.chatJudgments.push({id:uid('CHJ'),messageId:m.id,batchId:batch.id,type:'todo',fields:f,engine:'rule',status:'pending',updatedAt:now}));
    risks.forEach(f=>d.chatJudgments.push({id:uid('CHJ'),messageId:m.id,batchId:batch.id,type:'risk',fields:f,engine:'rule',status:'pending',updatedAt:now}));
  }

  /* ---------- AI 研判增强（失败/未配置则保留规则候选） ---------- */
  function pushAiJudgment(batch,m,type,fields,now){
    const d=db();
    const dup=d.chatJudgments.some(j=>j.batchId===batch.id&&j.messageId===m.id&&j.type===type&&j.engine==='ai'
      &&(type==='todo'?j.fields.item===fields.item:j.fields.desc===fields.desc));
    if(dup)return false;
    d.chatJudgments.push({id:uid('CHJ'),messageId:m.id,batchId:batch.id,type,fields,engine:'ai',status:'pending',updatedAt:now});
    return true;
  }

  async function aiJudgeBatch(batchId){
    const d=db(), b=d.chatBatches.find(x=>x.id===batchId);
    if(!b)return;
    const msgs=d.chatMessages.filter(m=>m.batchId===batchId);
    if(!msgs.length){toast('本批次没有可研判的消息');return}
    if(!window.PMCAI||!window.PMCAI.available()){toast('AI 研判未启用，已保留本地规则候选');return}
    const transcript=msgs.map((m,i)=>`${i+1}. [${m.sender||'未知'} ${m.date||''} ${m.time||''}]\n${m.content}`).join('\n\n');
    const prompt=AI_PROMPT+'\n\n群名：'+(b.groupName||'未命名群')+'\n\n'+transcript;
    let parsed=null;
    try{
      const txt=await window.PMCAI.call([{role:'user',content:prompt}],{temperature:0.2,maxTokens:1600,timeout:45});
      parsed=parseAiJson(txt);
    }catch(e){toast('AI 研判失败，已保留规则候选：'+(e.message||e));return}
    if(!parsed){toast('AI 返回格式无法解析，已保留规则候选');return}
    const now=new Date().toISOString(); let n=0;
    (parsed.todos||[]).forEach(t=>{
      const m=msgs[Number(t.msg)-1];
      const item=String(t.item||'').trim();
      if(!m||!item)return;
      if(pushAiJudgment(b,m,'todo',{item,owner:String(t.owner||'').trim(),due:String(t.due||'').trim()},now))n++;
    });
    (parsed.risks||[]).forEach(r=>{
      const m=msgs[Number(r.msg)-1];
      const desc=String(r.desc||'').trim();
      if(!m||!desc)return;
      if(pushAiJudgment(b,m,'risk',{desc,category:String(r.category||'卡点').trim(),impact:String(r.impact||'').trim()},now))n++;
    });
    save();toast(n?`AI 补充候选 ${n} 条（需人工复核）`:'AI 未补充新的候选，规则结果保留中');refresh();
  }

  /* ---------- 采纳候选转正式记录 ---------- */
  function convertJudgment(j,batch,msg){
    const d=db(), now=new Date().toISOString(), f=j.fields||{};
    const sourceText=`群：${batch.groupName||'未命名群'} · ${msg?`${msg.sender||'未知'} ${msg.date||''} ${msg.time||''}`:'来源消息已删除'}`;
    let rec;
    if(j.type==='todo'){
      const item=f.item||'';
      rec={id:uid('REC'),date:S().TODAY(),project:batch.project||'',title:item.slice(0,30)||'群消息待办',
        tags:['群消息'],done:item,learn:'',issue:'',public:false,
        source:sourceText,sourceRef:{batchId:batch.id,messageId:j.messageId,judgmentId:j.id},createdAt:now,updatedAt:now};
    }else{
      const issue=[f.category?`类别：${f.category}`:'',f.desc||'',f.impact?`影响：${f.impact}`:''].filter(Boolean).join('\n');
      rec={id:uid('REC'),date:S().TODAY(),project:batch.project||'',title:`风险：${f.category||'异常'}`,
        tags:['群消息'],done:'',learn:'',issue,public:false,
        source:sourceText,sourceRef:{batchId:batch.id,messageId:j.messageId,judgmentId:j.id},createdAt:now,updatedAt:now};
    }
    d.records.unshift(rec);
    j.status='converted'; j.recordId=rec.id; j.updatedAt=now;
    S().logOp({source:'群消息研判',action:'转化记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:`${j.type==='todo'?'待办':'风险'}转记录：${rec.title}`});
    return rec;
  }

  /* ---------- 动作 ---------- */
  on('v22-chat-import',async()=>{
    const groupName=val('#ch-group').trim();
    const project=val('#ch-project');
    const note=val('#ch-note').trim();
    const txtEl=$('#ch-file'), imgEl=$('#ch-imgs');
    const txtFile=txtEl&&txtEl.files[0];
    const imgFiles=[...((imgEl&&imgEl.files)||[])];
    if(!groupName){toast('请填写来源群名');return}
    if(!txtFile&&!imgFiles.length){toast('请选择微信导出的 txt，或至少一张进度表截图');return}

    let messages=[], unresolved=[];
    if(txtFile){
      try{
        messages=await new Promise((res,rej)=>{
          const r=new FileReader();
          r.onload=()=>{try{res(parseChatText(String(r.result||'')))}catch(e){rej(e)}};
          r.onerror=()=>rej(new Error('txt 读取失败'));
          r.readAsText(txtFile,'utf-8');
        });
        unresolved=messages.unresolved; messages=messages.messages;
      }catch(e){toast('txt 解析失败：'+(e.message||e));return}
    }
    if(!messages.length&&!imgFiles.length){toast('txt 未识别到三段式消息，请检查格式（发言人 / 日期时间 / 内容）');return}

    const d=db(), now=new Date().toISOString();
    const batch={id:uid('CHB'),date:S().TODAY(),groupName,project:project==='（未关联）'?'':project,note,createdAt:now,unresolved,imageItems:[]};
    d.chatBatches.unshift(batch);
    const msgs=messages.map(m=>({id:uid('CHM'),batchId:batch.id,date:m.date,time:m.time,sender:m.sender,content:m.content,mentions:m.mentions,attachmentIds:[],ocrText:'',ocrStatus:'none'}));
    d.chatMessages.push(...msgs);
    const judgments=[];
    msgs.forEach(m=>{
      const {todos,risks}=ruleJudge(m);
      todos.forEach(f=>judgments.push({id:uid('CHJ'),messageId:m.id,batchId:batch.id,type:'todo',fields:f,engine:'rule',status:'pending',updatedAt:now}));
      risks.forEach(f=>judgments.push({id:uid('CHJ'),messageId:m.id,batchId:batch.id,type:'risk',fields:f,engine:'rule',status:'pending',updatedAt:now}));
    });
    d.chatJudgments.push(...judgments);

    /* 图片先入附件库；识别为异步，失败/未启用只存档不编造 */
    if(imgFiles.length){
      let recs=[];
      try{recs=await S().uploadFiles(imgFiles,{date:S().TODAY(),project:batch.project})}catch(e){toast('附件保存失败：'+(e.message||e))}
      const visOn=window.PMC_VISION&&window.PMC_VISION.enabled();
      batch.imageItems=(recs||[]).map(r=>({id:r.id,name:r.name,size:r.size,ocrText:'',ocrStatus:visOn?'pending':'none',model:'',error:''}));
    }

    S().logOp({source:'群消息研判',action:'录入批次',entityType:'群消息批次',entityId:batch.id,before:null,after:clone(batch),
      summary:`录入「${groupName}」${msgs.length} 条消息、${batch.imageItems.length} 张图片，规则候选 ${judgments.length} 条`});
    save();toast(`已录入 ${msgs.length} 条消息、${batch.imageItems.length} 张图片；规则候选 ${judgments.length} 条（待人工确认）`);refresh();

    /* 异步：逐张视觉识别；再视配置跑 AI 研判 */
    batch.imageItems.forEach(it=>recognizeImage(batch.id,it.id));
    if(msgs.length&&window.PMCAI&&window.PMCAI.available())aiJudgeBatch(batch.id);
  });

  on('v22-chat-toggle',id=>{toggleOpen(id);refresh()});

  on('v22-chat-batch-del',id=>{
    const d=db();
    const b=d.chatBatches.find(x=>x.id===id);
    if(!b)return;
    if(!confirm(`删除批次「${b.groupName}」及其消息、研判候选？原始 txt 与截图不保留在本系统内，删除后不可恢复。`))return;
    d.chatBatches=d.chatBatches.filter(x=>x.id!==id);
    d.chatMessages=d.chatMessages.filter(x=>x.batchId!==id);
    d.chatJudgments=d.chatJudgments.filter(x=>x.batchId!==id);
    S().logOp({source:'群消息研判',action:'删除批次',entityType:'群消息批次',entityId:id,before:clone(b),after:null,summary:`删除「${b.groupName}」`});
    save();toast('批次已删除');refresh();
  });

  on('v22-chat-judge-set',idv=>{
    const [id,status]=String(idv||'').split('::');
    const j=db().chatJudgments.find(x=>x.id===id);
    if(!j)return;
    const before=clone(j);
    j.status=status; j.updatedAt=new Date().toISOString();
    S().logOp({source:'群消息研判',action:status==='accepted'?'采纳候选':'忽略候选',entityType:'研判候选',entityId:id,before,after:clone(j),summary:`${status==='accepted'?'采纳':'忽略'} ${j.type==='todo'?'待办':'风险'}候选`});
    save();refresh();
  });

  on('v22-chat-judge-bulk',status=>{
    const ids=[...$$('.jc-pick:checked')].map(c=>c.dataset.jid);
    if(!ids.length){toast('请先勾选候选');return}
    const d=db(), now=new Date().toISOString();
    let n=0;
    d.chatJudgments.forEach(j=>{if(ids.includes(j.id)){j.status=status;j.updatedAt=now;n++}});
    S().logOp({source:'群消息研判',action:status==='accepted'?'批量采纳':'批量忽略',entityType:'研判候选',entityId:ids.join(','),before:null,after:null,summary:`${status==='accepted'?'采纳':'忽略'} ${n} 条候选`});
    save();toast(`已${status==='accepted'?'采纳':'忽略'} ${n} 条候选`);refresh();
  });

  on('v22-chat-convert',id=>{
    const d=db(), j=d.chatJudgments.find(x=>x.id===id);
    if(!j)return;
    if(j.status==='converted'){toast('该候选已转化');return}
    if(j.status!=='accepted'){toast('请先采纳该候选，再转记录');return}
    const b=d.chatBatches.find(x=>x.id===j.batchId), m=d.chatMessages.find(x=>x.id===j.messageId);
    if(!b){toast('所属批次不存在');return}
    convertJudgment(j,b,m);save();toast('已转为工作记录');refresh();
  });

  on('v22-chat-convert-batch',bid=>{
    const d=db(), b=d.chatBatches.find(x=>x.id===bid);
    if(!b)return;
    const js=d.chatJudgments.filter(x=>x.batchId===bid&&x.status==='accepted');
    if(!js.length){toast('本批次没有待转化的已采纳候选');return}
    js.forEach(j=>convertJudgment(j,b,d.chatMessages.find(x=>x.id===j.messageId)));
    save();toast(`已转化 ${js.length} 条候选为工作记录`);refresh();
  });

  on('v22-chat-vision-retry',idv=>{
    const [bid,iid]=String(idv||'').split('::');
    recognizeImage(bid,iid);
  });

  on('v22-chat-ai-judge',id=>{aiJudgeBatch(id)});

  N().registerPage('v22-chat-judge',{group:'工作素材管理',title:'群消息研判',render:page});
})();
