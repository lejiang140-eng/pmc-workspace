/* ============================================================
 * PMC V2.4 · 全局智能工作指令编辑器 (v24-composer.js)
 * - 桌面初始高度 160px，随内容自动增高，最大 40vh 后内部滚动
 * - 附件 / 图片 / 语音 / 模型 / 发送；上下文显式展示
 * - 文本走 PMCNL（真实增删改查 + 预览 + 确认 + 撤销）
 * - 图片走视觉模型提取；模型不支持时如实说明，不编造
 * ============================================================ */
(()=>{
  const S=()=>window.PMCSTORE, N=()=>window.PMCV22;
  const VISION_KEY='pmc_v24_vision_model';
  const state={files:[], imgs:[], busy:false, lastResult:'', lastImgs:[], ctx:null};
  let host=null, ta=null, mounted=false;

  /* 线性图标（Lucide 风格，stroke=currentColor，颜色随主题变量） */
  const IC={
    sparkles:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.7 4.6L18.3 9l-4.6 1.7L12 15.3 10.3 10.7 5.7 9l4.6-1.4L12 3z"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z"/></svg>',
    chevronUp:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>',
    chevronDown:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    paperclip:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 1 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
    image:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>',
    mic:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>',
    settings:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    pin:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    file:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>'
  };
  const setToggle=open=>{const t=ID('ccToggle');if(!t)return;t.setAttribute('aria-expanded',open?'true':'false');t.innerHTML=(open?IC.chevronUp:IC.chevronDown)+'<span>'+(open?'收起':'展开')+'</span>'};
  const openComposer=()=>{document.body.classList.add('composer-open');setToggle(true)};

  const esc=s=>S()?S().esc(String(s==null?'':s)):String(s==null?'':s);

  function visionModel(){
    return (localStorage.getItem(VISION_KEY)||'').trim() || window.PMC_ARK_MODEL || '';
  }
  function ctxLabel(){
    if(state.ctx&&state.ctx.text)return state.ctx.text;
    const u=(N()&&N().ui)||{};
    const page=u.lastPage||u.page||'v22-home';
    let label='工作台首页';
    try{label=(N().labelOf&&N().labelOf(page))||label}catch(e){}
    let extra='';
    try{
      if(page==='projects'||page==='milestones'){const p=sessionStorage.getItem('pmc_ctx_project');if(p)extra=' · 项目：'+p}
      if(page==='records'){const r=sessionStorage.getItem('pmc_ctx_record');if(r)extra=' · 记录：'+r}
    }catch(e){}
    const n=state.files.length+state.imgs.length;
    return label+extra+(n?' · 本轮附件 '+n+' 个':'');
  }
  const ctxHTML=()=>IC.pin+' 上下文：'+esc(ctxLabel());
  /* 页面可显式声明上下文：PMCComposer.setContext({text:'项目：示范项目A'} / null 清除) */
  function setContext(ctx){
    state.ctx=ctx&&ctx.text?ctx:null;
    const c=document.getElementById('ccCtx');
    if(c)c.innerHTML=ctxHTML();
  }

  function html(){
    return `<div class="pmc-composer" id="pmcComposer">
      <div class="cc-head">
        <span class="cc-title"><em>${IC.sparkles}</em> AI 工作助手</span>
        <span class="cc-hint">需要时展开，记录 / 周报 / 分析都可在这里发起</span>
        <span class="cc-ctx" id="ccCtx">${IC.pin} 上下文：工作台首页</span>
        <button class="cc-toggle" id="ccToggle" type="button" aria-expanded="false">${IC.chevronDown}<span>展开</span></button>
      </div>
      <textarea class="cc-input" id="ccInput" placeholder="直接说人话，例如：&#10;· 记录今天跟进 示范项目A 新品试产，研发反馈测试延期三天&#10;· 把这周工作整理成周报&#10;· 我把进度截图拖进来，帮我提取成工作记录&#10;Shift+Enter 换行，回车发送；可粘贴多段文字或拖入图片"></textarea>
      <div class="cc-attachments" id="ccAttach"></div>
      <div class="cc-status" id="ccStatus" style="display:none"></div>
      <div class="cc-bar">
        <button class="cc-tool" id="ccFile" title="添加附件（Word/Excel/PDF 等）">${IC.paperclip}<span class="lbl"> 附件</span></button>
        <button class="cc-tool" id="ccImg" title="添加图片（仅保存在本机附件库，不上传）">${IC.image}<span class="lbl"> 图片</span></button>
        <button class="cc-tool" id="ccVoice" title="语音输入（浏览器支持时）">${IC.mic}<span class="lbl"> 语音</span></button>
        <div class="cc-modelwrap">
          <button class="cc-tool" id="ccModel" title="查看/设置模型">${IC.settings}<span class="lbl"> <span id="ccModelName">模型</span></span></button>
          <div class="cc-pop" id="ccPop">
            <div style="font-size:12.5px;font-weight:600;color:var(--text-strong)">模型设置</div>
            <label>视觉模型（图片识别用，可留空）</label>
            <input id="ccVision" placeholder="例如 doubao-vision-pro-32k">
            <div class="t">文本指令走系统已配置的 AI 后端；视觉模型只在图片识别时使用。留空则用后端默认模型——若它不支持图片，界面会如实提示，不会编造内容。</div>
            <div class="cc-actions"><button class="primary" id="ccSaveModel" style="padding:7px 12px;border-radius:8px;font-size:12px">保存</button></div>
          </div>
        </div>
        <span class="cc-spacer"></span>
        <span class="cc-count" id="ccCount">0 字</span>
        <button class="cc-send" id="ccSend">发送 ↵</button>
      </div>
      <input type="file" id="ccFileInput" multiple style="display:none" accept=".doc,.docx,.xls,.xlsx,.pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.webp">
      <input type="file" id="ccImgInput" multiple accept="image/*" style="display:none">
    </div>`;
  }

  function grow(){
    if(!ta)return;
    const vh=window.innerHeight||800;
    const min=window.innerWidth<=560?132:160;
    const max=Math.min(vh*(window.innerWidth<=560?0.5:0.4),600);
    /* 空输入用最小高度：否则占位提示的换行会把框撑高，看起来像“一开始就很大” */
    if(!ta.value){ta.style.height=min+'px';ta.style.overflowY='hidden';return}
    ta.style.height='auto';
    const h=Math.max(min,Math.min(ta.scrollHeight+2,max));
    ta.style.height=h+'px';
    ta.style.overflowY=ta.scrollHeight+2>max?'auto':'hidden';
  }

  function paintAttach(){
    const box=document.getElementById('ccAttach');if(!box)return;
    const imgs=state.imgs.map((it,i)=>`<div class="cc-thumb"><img src="${it.dataUrl}" alt="${esc(it.name)}"><button data-rm="${i}" title="移除">✕</button></div>`).join('');
    const files=state.files.map((it,i)=>`<span class="cc-file">${IC.file} ${esc(it.name)}<button data-rmf="${i}" title="移除">✕</button></span>`).join('');
    box.innerHTML=imgs+files;
    box.style.display=(state.imgs.length||state.files.length)?'flex':'none';
    if(state.imgs.length||state.files.length)openComposer();
    updateCtx();
  }

  function setStatus(txt,spin){
    const el=document.getElementById('ccStatus');if(!el)return;
    if(!txt){el.style.display='none';el.innerHTML='';return}
    el.style.display='flex';
    el.innerHTML=(spin?'<span class="cc-spin"></span>':'')+'<span>'+esc(txt)+'</span>';
  }

  function showResult(text,allowCreate){
    openComposer();
    const c=document.getElementById('pmcComposer');if(!c)return;
    const old=ID('ccResultBox');if(old)old.remove();
    const div=document.createElement('div');
    div.id='ccResultBox';
    div.className='cc-result';
    div.innerHTML=esc(text)+`<div class="cc-actions">
      ${allowCreate?'<button class="primary" id="ccCreate" style="padding:7px 12px;border-radius:8px;font-size:12px">保存为工作记录</button>':''}
      <button id="ccKeep" style="padding:7px 12px;border-radius:8px;font-size:12px;background:var(--card);border:1px solid var(--line);color:var(--text)">仅保存附件</button>
      <button id="ccDrop" style="padding:7px 12px;border-radius:8px;font-size:12px;background:var(--card);border:1px solid var(--line);color:var(--muted)">放弃</button></div>`;
    c.appendChild(div);
    ID('ccCreate')&&(ID('ccCreate').onclick=()=>createRecordFromResult(text));
    ID('ccKeep')&&(ID('ccKeep').onclick=()=>{S().toast('图片已保存到「附件」，可在关联中心挂到项目或记录');reset();});
    ID('ccDrop')&&(ID('ccDrop').onclick=()=>reset());
  }

  function ID(id){return document.getElementById(id)}

  function reset(){
    state.imgs=[];state.files=[];state.lastResult='';
    if(ta)ta.value='';
    paintAttach();setStatus('');grow();
    const r=ID('ccResultBox');r&&r.remove();
    const cnt=ID('ccCount');if(cnt)cnt.textContent='0 字';
  }

  async function persistAttachments(){
    const all=[...state.imgs.map(x=>x.file),...state.files.map(x=>x.file)].filter(Boolean);
    if(!all.length)return [];
    try{
      const recs=await S().uploadFiles(all,{date:S().TODAY(),project:''});
      return recs||[];
    }catch(e){setStatus('附件保存失败：'+(e.message||e));return []}
  }

  /* ---------------- 一图多条：把模型返回的 JSON 解析成待确认的行 ---------------- */
  function parseRows(text){
    let s=String(text||'').trim();
    s=s.replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
    const a=s.indexOf('{'),b=s.lastIndexOf('}');
    if(a<0||b<=a)return null;
    let obj=null;
    try{obj=JSON.parse(s.slice(a,b+1))}catch(e){return null}
    let arr=Array.isArray(obj)?obj:(obj&&Array.isArray(obj.rows)?obj.rows:null);
    if(!arr||!arr.length)return null;
    const rows=arr.slice(0,10).map(r=>({
      title:String(r.title||r['事项']||r.name||'图片识别记录').trim().slice(0,60),
      issue:String(r.issue||r['风险']||r.risk||'').trim(),
      source:String(r.source||r['来源']||'').trim()
    })).filter(r=>r.title);
    return rows.length?rows:null;
  }

  function showRows(rows,atts,meta){
    openComposer();
    const c=document.getElementById('pmcComposer');if(!c)return;
    const old=ID('ccResultBox');if(old)old.remove();
    const div=document.createElement('div');
    div.id='ccResultBox';div.className='cc-result';div.style.maxHeight='none';
    const items=rows.map((r,i)=>`<label class="cc-row">
      <input type="checkbox" data-row="${i}" checked>
      <span><b>${esc(r.title)}</b>${r.issue?'<span class="cc-row-issue">风险：'+esc(r.issue)+'</span>':''}${r.source?'<span class="cc-row-src">来源：'+esc(r.source)+'</span>':''}</span>
    </label>`).join('');
    div.innerHTML=`<div class="cc-rows-head">识别出 <b>${rows.length}</b> 条${meta||''}</div>
      <div class="cc-rows">${items}</div>
      <div class="cc-actions" style="margin-top:10px">
        <button class="primary" id="ccSaveRows" style="padding:7px 12px;border-radius:8px;font-size:12px">保存选中的 ${rows.length} 条为工作记录</button>
        <button id="ccAll" style="padding:7px 12px;border-radius:8px;font-size:12px;background:var(--card);border:1px solid var(--line);color:var(--text)">全选/取消</button>
        <button id="ccKeep" style="padding:7px 12px;border-radius:8px;font-size:12px;background:var(--card);border:1px solid var(--line);color:var(--text)">仅保存附件</button>
        <button id="ccDrop" style="padding:7px 12px;border-radius:8px;font-size:12px;background:var(--card);border:1px solid var(--line);color:var(--muted)">放弃</button>
      </div>`;
    c.appendChild(div);
    const boxes=()=>[...div.querySelectorAll('input[data-row]')];
    const sync=()=>{const n=boxes().filter(x=>x.checked).length;const b=div.querySelector('#ccSaveRows');b.textContent='保存选中的 '+n+' 条为工作记录';b.disabled=n===0;};
    boxes().forEach(x=>x.addEventListener('change',sync));
    div.querySelector('#ccAll').onclick=()=>{const all=boxes();const allOn=all.every(x=>x.checked);all.forEach(x=>x.checked=!allOn);sync()};
    div.querySelector('#ccKeep').onclick=()=>{S().toast('图片已保存到「附件」，可在关联中心挂到项目或记录');reset()};
    div.querySelector('#ccDrop').onclick=()=>reset();
    div.querySelector('#ccSaveRows').onclick=()=>{
      const picked=[...div.querySelectorAll('input[data-row]')].filter(x=>x.checked).map(x=>rows[+x.dataset.row]);
      if(!picked.length){S().toast('至少勾选一条');return}
      createRecordsFromRows(picked,atts);
    };
    sync();
  }

  async function createRecordsFromRows(rows,atts){
    try{
      const d=S().ensure();
      const ids=[];
      rows.forEach(r=>{
        const rec={id:S().uid('R'),date:S().TODAY(),project:'',title:r.title,
          done:'',issue:(r.issue||'')+(r.source?'（来源：'+r.source+'）':''),
          cause:'',action:'',status:'进行中',tags:['图片识别'],public:false,
          createdAt:new Date().toISOString(),source:'AI图片提取'};
        d.records.unshift(rec);ids.push(rec.id);
        (atts||[]).forEach(a=>{
          d.v21Links.push({id:S().uid('LK'),fromType:'工作记录',fromId:rec.id,toType:'附件',toId:a.id,note:'图片识别来源'});
        });
        S().logOp({source:'AI图片提取',action:'新增工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:S().clone(rec),summary:rec.title});
      });
      (atts||[]).forEach((a,i)=>{if(!a.recordId)a.recordId=ids[0]});
      S().save();
      S().toast('已保存 '+ids.length+' 条工作记录，图片关联到每一条');
      reset();
      N().navigate('records');
    }catch(e){S().toast('保存失败：'+(e.message||e))}
  }

  function splitExtraction(text){
    const lines=String(text||'').split(/\n+/).map(x=>x.trim()).filter(Boolean);
    const get=re=>{const l=lines.find(x=>re.test(x));return l?l.replace(re,'').replace(/^[:：\s-]+/,'').trim():''};
    const title=get(/^(事项|标题|工作内容|记录)[:：]/)||lines[0]||'图片识别记录';
    const issue=get(/^(风险|问题|异常)[:：]/);
    const source=get(/^(来源|数据来源)[:：]/);
    return {title:title.slice(0,60),issue,source};
  }

  async function createRecordFromResult(text){
    try{
      const d=S().ensure();
      const parts=splitExtraction(text);
      const rec={id:S().uid('R'),date:S().TODAY(),project:'',title:parts.title,
        done:'',issue:(parts.issue||'')+(parts.source?'（来源：'+parts.source+'）':''),
        cause:'',action:'',status:'进行中',tags:['图片识别'],public:false,
        createdAt:new Date().toISOString(),source:'AI图片提取'};
      d.records.unshift(rec);
      const atts=await persistAttachments();
      atts.forEach(a=>{a.recordId=rec.id;
        d.v21Links.push({id:S().uid('LK'),fromType:'工作记录',fromId:rec.id,toType:'附件',toId:a.id,note:'图片识别来源'})});
      S().logOp({source:'AI图片提取',action:'新增工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:S().clone(rec),summary:rec.title});
      S().save();
      S().toast('已保存工作记录，并关联 '+atts.length+' 个附件');
      reset();
      N().navigate('records');
    }catch(e){S().toast('保存失败：'+(e.message||e))}
  }

  async function visionExtract(){
    const instruction=ta.value.trim()||'请提取这张图片中的工作信息，整理成一条可保存的工作记录。';
    const img=state.imgs[0];
    const V=window.PMC_VISION;

    /* 新链路：走本机代理（Key 在服务端），前端不再持有任何密钥 */
    if(V&&V.enabled()){
      setStatus('正在识别图片…（模型 '+(V.cfg().model||'视觉模型')+'，最长 '+(V.cfg().timeout||45)+' 秒）',true);
      /* 保留 26 秒节点的显式提示：不是放弃，而是告诉你它还在跑 */
      const tick=setTimeout(()=>{try{setStatus('已等 26 秒，模型还在处理这张图（可以继续等，或点「发送」旁的取消重来）…',true)}catch(e){}},26000);
      try{
        const r=await V.extract({
          dataUrl:img.dataUrl,
          maxTokens:1600,
          prompt:instruction+'\n\n只写图片中真实可见的信息，看不清写“未识别”，禁止编造。\n'+
            '如果图片是表格/多条工单/多条待办，就一行数据一条记录（最多 8 条）；不是表格就只给 1 条。\n'+
            '必须只输出下面这种 JSON，不要任何解释文字：\n'+
            '{"rows":[{"title":"不超过30字的事项","issue":"风险或备注，没有就空","source":"来源，如画面标题"}]}'
        });
        clearTimeout(tick);
        state.lastResult=r.text;
        setStatus('');
        const atts=await persistAttachments();
        const cost=r.estimate?('｜消耗 '+(r.estimate.promptTokens)+' 输入 + '+r.estimate.completionTokens+' 输出 tokens，约 '+r.estimate.text):'';
        const meta='（模型 '+r.model+'，'+(Math.round(r.latencyMs/100)/10)+'s'+cost+'，图片已存 '+atts.length+' 个附件）';
        const rows=parseRows(r.text);
        if(rows&&rows.length){
          showRows(rows,atts,meta);
        }else{
          showResult('识别结果'+meta+'\n\n'+r.text,true);
        }
        return;
      }catch(e){
        clearTimeout(tick);
        setStatus('');
        const atts=await persistAttachments();
        const msg=V.explain?V.explain(e):(e.message||String(e));
        const isCfg=/proxy_down|disabled/.test((e&&e.code)||'');
        showResult((isCfg?'':('识别失败：'+msg+'\n\n'))+(isCfg?msg:'')+
          '\n\n图片已作为附件保存（'+atts.length+' 个），没有猜测或编造内容。'+
          (isCfg?'':'\n\n修好后到「系统设置 → AI后端配置 → 图片识别」点「测试连接」重测；也可先只存附件。'),false);
        return;
      }
    }

    /* 兜底：老链路（浏览器直连）。Key 不在前端时自然走不通，会如实报错 */
    if(!window.PMCAI||!window.PMCAI.available()){
      setStatus('');
      const atts=await persistAttachments();
      showResult('图片理解未启用：图片只作为附件保存在你自己的浏览器（当前 '+atts.length+' 个），不发送给任何服务器。\n\n图片里的文字请手动输入，或直接把文字发给我，我帮你建记录。\n\n（图片识别需要你自己准备代理，不属于基础功能；不开启不影响任何基础功能。）',false);
      return;
    }
    const prev=localStorage.getItem(VISION_KEY);
    if(prev)window.PMC_ARK_MODEL=prev;
    setStatus('正在识别图片…（最多等 25 秒，超时会如实说明，不会编造内容）',true);
    try{
      const content=[
        {type:'text',text:instruction+'\n\n要求：只写图片中真实可见的信息；无法确认的写“未识别”；禁止编造。输出格式：\n事项：\n风险：\n来源：'},
        {type:'image_url',image_url:{url:img.dataUrl}}
      ];
      /* 双保险：PMCAI.call 自身有 timeout 中止，但历史上出现过 fetch 挂住不返回，
         这里再包一层 26 秒硬超时，保证界面一定给结论（成功/失败），不会一直转圈 */
      const txt=await Promise.race([
        window.PMCAI.call([{role:'user',content}],{temperature:0.2,maxTokens:1200,timeout:25}),
        new Promise((_,rej)=>setTimeout(()=>rej(new Error('识别超时：26 秒内没有拿到结果')),26000))
      ]);
      state.lastResult=txt;
      setStatus('');
      const atts=await persistAttachments();
      showResult('识别结果（来源：你上传的图片，共 '+atts.length+' 个附件已保存）\n\n'+txt,true);
    }catch(e){
      const msg=String(e&&e.message||e);
      setStatus('');
      const unsupported=/image|vision|multimodal|content.*(invalid|unsupported)|400/i.test(msg);
      const atts=await persistAttachments();
      showResult((unsupported
        ? '当前模型不支持图片识别（'+msg.slice(0,80)+'）。\n\n图片已作为附件保存（'+atts.length+' 个），原文没有被猜测或编造。可在「⚙️ 模型」里填一个视觉模型再试。'
        : '识别失败：'+msg+'\n\n图片已作为附件保存（'+atts.length+' 个）。'),false);
    }
  }

  function send(){
    if(state.busy)return;
    const text=(ta&&ta.value||'').trim();
    if(!text&&!state.imgs.length&&!state.files.length){setStatus('先写一句你想做什么，或拖入一张图片');return}
    if(state.imgs.length){state.busy=true;visionExtract().finally(()=>{state.busy=false});return}
    if(state.files.length){persistAttachments().then(a=>{
      if(!text){setStatus('已保存 '+a.length+' 个附件');paintAttachReset();return}
      fire(text);
    });return}
    fire(text);
  }
  function paintAttachReset(){state.files=[];paintAttach()}
  function fire(text){
    try{
      if(!window.PMCNL)throw new Error('指令引擎未加载');
      openComposer();
      /* 必须先开面板：handle() 只往面板里写预览，面板没开用户就看不到确认按钮 */
      window.PMCNL.open();
      window.PMCNL.handle(text);
      if(ta)ta.value='';
      grow();
      ID('ccCount').textContent='0 字';
      setStatus('已识别，请在右侧面板核对预览后确认；改动/删除会二次确认，执行后可撤销');
      setTimeout(()=>setStatus(''),5000);
    }catch(e){setStatus('执行失败：'+(e.message||e))}
  }

  function readImages(files){
    [...files].forEach(f=>{
      if(!/^image\//.test(f.type)){state.files.push({file:f,name:f.name});return}
      const fr=new FileReader();
      fr.onload=()=>{
        const img=new Image();
        img.onload=()=>{
          const max=1280,w0=img.width,h0=img.height;
          const sc=Math.min(1,max/Math.max(w0,h0));
          const cv=document.createElement('canvas');cv.width=Math.round(w0*sc);cv.height=Math.round(h0*sc);
          cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
          const dataUrl=cv.toDataURL('image/jpeg',0.86);
          const blob=dataUrl.split(',')[1];
          const bin=atob(blob);const arr=new Uint8Array(bin.length);
          for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
          const nf=new File([arr],(f.name||'image')+'.jpg',{type:'image/jpeg'});
          state.imgs.push({file:nf,name:f.name||'图片',dataUrl});
          paintAttach();grow();
        };
        img.src=fr.result;
      };
      fr.readAsDataURL(f);
    });
  }

  function bind(){
    if(!mounted)return;
    ta=ID('ccInput');
    const tog=ID('ccToggle');
    if(tog)tog.onclick=()=>{const open=document.body.classList.toggle('composer-open');setToggle(open)};
    setToggle(document.body.classList.contains('composer-open'));
    ta.addEventListener('input',()=>{grow();ID('ccCount').textContent=ta.value.trim().length+' 字'});
    ta.addEventListener('focus',()=>{if(ID('ccCtx'))ID('ccCtx').innerHTML=ctxHTML()});
    ta.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}
    });
    ta.addEventListener('paste',e=>{
      const items=[...(e.clipboardData&&e.clipboardData.items||[])];
      const imgs=items.filter(i=>i.type&&/^image\//.test(i.type)).map(i=>i.getAsFile()).filter(Boolean);
      if(imgs.length){e.preventDefault();readImages(imgs)}
    });
    ID('ccSend').addEventListener('click',send);
    ID('ccFile').addEventListener('click',()=>ID('ccFileInput').click());
    ID('ccImg').addEventListener('click',()=>ID('ccImgInput').click());
    ID('ccFileInput').addEventListener('change',e=>{state.files.push(...[...e.target.files].map(f=>({file:f,name:f.name})));paintAttach();e.target.value=''});
    ID('ccImgInput').addEventListener('change',e=>{readImages(e.target.files);e.target.value=''});
    document.getElementById('ccAttach').addEventListener('click',e=>{
      const rm=e.target.dataset.rm,rf=e.target.dataset.rmf;
      if(rm!=null){state.imgs.splice(+rm,1);paintAttach()}
      if(rf!=null){state.files.splice(+rf,1);paintAttach()}
    });
    /* 语音（免费公开版：不调用任何在线语音服务，避免不可控的第三方额度） */
    ID('ccVoice').addEventListener('click',()=>{
      setStatus('免费公开版不启用在线语音识别（第三方免费额度无法保证）。请用手机或系统输入法的「语音转文字」，把文字粘贴进来即可。',false);
    });
    /* 模型弹层 */
    ID('ccModel').addEventListener('click',e=>{e.stopPropagation();ID('ccPop').classList.toggle('open')});
    document.addEventListener('click',e=>{const p=ID('ccPop');if(p&&!p.contains(e.target)&&e.target.id!=='ccModel')p.classList.remove('open')});
    ID('ccVision').value=(window.PMC_VISION?PMC_VISION.cfg().model:localStorage.getItem(VISION_KEY))||'';
    ID('ccSaveModel').addEventListener('click',()=>{
      const v=ID('ccVision').value.trim();
      if(window.PMC_VISION&&v)PMC_VISION.save({model:v});
      if(v)localStorage.setItem(VISION_KEY,v);else localStorage.removeItem(VISION_KEY);
      ID('ccPop').classList.remove('open');
      setStatus(v?'视觉模型已设为 '+v:'已恢复默认模型');
    });
    ID('ccModelName').textContent=(window.PMC_VISION?PMC_VISION.cfg().model:localStorage.getItem(VISION_KEY))?'视觉模型':'默认模型';
    grow();
    window.addEventListener('resize',grow);
  }

  function mount(){
    const main=document.querySelector('.v22-main');
    if(!main)return;
    let el=document.getElementById('pmcComposer');
    if(el&&el.isConnected){updateCtx();return}
    /* 外壳里已经预留了 #v24ComposerHost（见 wb/v22-nav.js），优先复用它 */
    host=document.getElementById('v24ComposerHost');
    if(!host){host=document.createElement('div');host.id='v24ComposerHost'}
    host.innerHTML=html();
    if(!host.isConnected){
      const pageBox=document.getElementById('main');
      const crumb=document.getElementById('v22Crumb');
      if(pageBox&&pageBox.parentNode===main)main.insertBefore(host,pageBox);
      else if(crumb&&crumb.parentNode===main)main.insertBefore(host,crumb.nextSibling);
      else main.insertBefore(host,main.firstChild);
    }
    mounted=true;
    bind();
    updateCtx();
  }
  function updateCtx(){
    const c=document.getElementById('ccCtx');
    if(c)c.innerHTML=ctxHTML();
  }

  /* 页面内部还会再渲染一次（例如 bindMain 触发的重绘），单次挂载会被冲掉，
     所以每次渲染后补几次挂载，全部幂等。 */
  /* 页面内部可能晚几百毫秒再渲染一次，把输入框冲掉。
     用一段短时的逐帧自检（只做一次 getElementById，代价可忽略）保证“冲掉即补回”，
     比定时器更及时，也不会像 MutationObserver 那样和别的观察者互相触发。 */
  let watchUntil=0, watching=false;
  function ensureSoon(ms){
    watchUntil=Date.now()+(ms||2500);
    if(watching)return;
    watching=true;
    requestAnimationFrame(function loop(){
      if(Date.now()>watchUntil){watching=false;return}
      const el=document.getElementById('pmcComposer');
      if(!el){try{mount()}catch(e){}}
      else{ /* 切页时同步上下文胶囊，值没变就不写 DOM */
        const c=document.getElementById('ccCtx');
        if(c){const t='上下文：'+ctxLabel();if(c.textContent!==t)c.innerHTML=ctxHTML()}
      }
      requestAnimationFrame(loop);
    });
  }

  function boot(){
    try{mount()}catch(e){window.__v24err='mount:'+(e.message||e)}
    try{
      const N0=window.PMCV22;
      if(N0&&!N0.__v24composerHooked){
        N0.__v24composerHooked=true;
        ['navigate','renderMain','renderApp'].forEach(k=>{
          const f=N0[k];
          if(typeof f!=='function')return;
          N0[k]=function(){const r=f.apply(this,arguments);ensureSoon();return r};
        });
      }
    }catch(e){window.__v24err='hook:'+(e.message||e)}
    /* 首屏渲染可能早于本文件执行 */
    ensureSoon(6000);
    window.addEventListener('load',()=>ensureSoon(3000));
    document.addEventListener('click',e=>{
      const t=e.target.closest&&e.target.closest('.navitem,.gbtn,[data-nav],[data-mtab]');
      if(!t)return;
      ensureSoon(2500);
      setTimeout(()=>{if(document.getElementById('pmcComposer'))updateCtx()},90);
    },true);
  }

  window.PMCComposer={boot,mount,send:()=>send(),focus:()=>{mount();openComposer();ID('ccInput')&&ID('ccInput').focus()},
    setContext,html:()=>html(),state};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,300));
  else setTimeout(boot,300);
})();
