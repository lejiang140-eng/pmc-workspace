/* ============================================================
 * PMC 个人智能工作台 · P4.1.1 · 统一智能服务层 (wb/v22-ai-service.js)
 * T1.1 骨架与配置适配 / T1.2 隐私硬排除 / T1.3 上下文与预算
 * T1.4 规则引擎 / T1.5 请求响应与错误分类 / T1.6 结构化校验
 * T1.7 内存预览与追溯 / T1.8 调用记录脱敏
 * T1.11 备份导出白名单 / 分类恢复 / 原子性 / 恢复前快照
 * 约束：不改任何集合结构；不新增 IndexedDB 存储；不新增配置入口；
 *      不保存提示词正文/响应正文/API Key；预览只存内存。
 * 依赖：app.js(PMC_CORE) → v22-store.js(PMCSTORE) → v22-ai.js(PMCAI)
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE, S=()=>window.PMCSTORE, A=()=>window.PMCAI, N=()=>window.PMCV22;
  const db=()=>C().db(), save=()=>C().save();
  const clone=x=>JSON.parse(JSON.stringify(x));
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid=p=>p+'_'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
  const APP_VERSION=()=>{try{return (document.querySelector('meta[name="pmc-build"]')||{}).content||'unknown'}catch{return 'unknown'}};
  const ymd=()=>{const z=new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};

  /* ============================================================
   * 一、配置适配 configAdapter（复用 PMCAI.backend/isVerified/defaultName）
   * ============================================================ */
  function config(){
    const ai=A();
    if(!ai||typeof ai.available!=='function')return {enabled:false,mode:'off',modelLabel:'',reason:'AI 模块未加载'};
    let enabled=false,label='',reason='';
    try{enabled=!!ai.available()}catch(e){enabled=false;reason='配置读取失败：'+e.message}
    try{if(enabled)label=ai.defaultName?String(ai.defaultName()||''):''}catch(e){}
    if(!enabled){
      let mode='off';
      try{mode=(ai.defaultConfig&&ai.defaultConfig())?'unknown':'off'}catch(e){}
      reason=reason||'AI 增强未启用，基础功能不受影响';
      return {enabled:false,mode:'off',modelLabel:'',reason};
    }
    return {enabled:true,mode:'verified',modelLabel:label||'已配置',reason:'AI 增强已连接（实测通过）'};
  }

  /* ============================================================
   * 二、隐私硬排除 privacyFilter（P2：applications/interviews/vocab）
   * 请求组装前执行；不提供单次手选放行；排除清单只给类别+条数。
   * ============================================================ */
  const HARD_EXCLUDE=['applications','interviews','vocab'];
  const HARD_LABEL={applications:'求职投递',interviews:'面试记录',vocab:'英语词汇'};
  const HARD_PREFIX=['[投递]','[面试','[词汇]'];
  function hardCounts(){
    const d=db(),out=[];
    HARD_EXCLUDE.forEach(k=>out.push({key:k,label:HARD_LABEL[k],count:Array.isArray(d[k])?d[k].length:0}));
    return out;
  }
  function isHardItem(it){
    if(!it)return false;
    const label=String(it.t||it.label||'').trim();
    for(const k of HARD_EXCLUDE)if(label===HARD_LABEL[k])return true;
    const text=String(it.text||'').trim();
    return HARD_PREFIX.some(p=>text.startsWith(p));
  }
  /* items: [{t,label,text}] → {allowed,excluded:[{label,count}],dropped} */
  function filterContext(items){
    const allowed=[],dropped=[];let blocked=false;
    (items||[]).forEach(it=>{if(isHardItem(it)){dropped.push(it);blocked=true}else allowed.push(it)});
    const byLabel={};
    dropped.forEach(it=>{const l=String(it.t||it.label||'硬排除');byLabel[l]=(byLabel[l]||0)+1});
    /* 即使页面被绕过，库里存在的三类数据也要在排除清单里如实体现（只给条数） */
    const excluded=hardCounts().filter(x=>x.count>0).map(x=>({label:x.label,count:x.count}));
    Object.keys(byLabel).forEach(l=>{if(!excluded.some(x=>x.label===l))excluded.push({label:l,count:byLabel[l]})});
    return {allowed,excluded,dropped,blocked};
  }
  /* 发送前最终闸门：文本行同样过滤（防止 data-text 被篡改） */
  function filterLines(lines){
    const allowed=[],excluded=[];
    (lines||[]).forEach(l=>{
      const text=String(l||'');
      if(HARD_PREFIX.some(p=>text.trim().startsWith(p))){excluded.push('硬排除')}
      else allowed.push(text);
    });
    return {allowed,excluded};
  }

  /* ============================================================
   * 三、上下文组装 contextBuilder（场景白名单 + 预算 + 来源清单）
   * ============================================================ */
  const LIMIT={item:200,total:6000};
  const SCENES={
    'home-overview':{label:'首页智能概览',keys:['milestones','records','projects','demands','plans']},
    'record-assist':{label:'记录整理',keys:['records','projects','milestones']},
    'project-analysis':{label:'项目分析',keys:['projects','milestones','records','changes','reviews']},
    'milestone-risk':{label:'节点风险',keys:['milestones','projects','demands','materialReady']},
    'todo-extract':{label:'待办拆解',keys:['milestones','records','plans','demands']},
    'report-daily':{label:'日报组织',keys:['records','milestones','plans']},
    'report-weekly':{label:'周报组织',keys:['records','milestones','plans','achievementCards','demands']},
    'achv-refine':{label:'成果提炼',keys:['records','achievementCards','projects']},
    'english':{label:'英语学习',keys:['records','insights']},
    'default':{label:'通用业务',keys:['records','projects','milestones','plans','demands','achievementCards','sops','insights']}
  };
  const cut=(s,n)=>{const t=String(s||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n)+'…':t};
  const REC_TYPES={records:'工作记录',projects:'项目',milestones:'节点',demands:'需求/订单',plans:'计划',
    achievementCards:'成果卡',sops:'SOP',insights:'心得',changes:'变更',reviews:'复盘',materialReady:'齐套',dailyReports:'日报',weeklyReports:'周报'};
  function textOf(k,x){
    switch(k){
      case 'records':return `[工作记录 ${x.date||''}] ${x.title||''}｜完成：${x.done||x.content||'—'}｜学习：${x.learn||'—'}｜心得：${x.insight||'—'}｜问题：${x.issue||'—'}${x.project?'｜项目：'+x.project:''}`;
      case 'projects':return `[项目] ${x.name||''}｜阶段：${x.stage||'—'}｜状态：${x.status||'—'}｜${x.description||''}`;
      case 'milestones':return `[节点] ${x.title||x.model||''}｜项目：${x.projectName||x.project||''}｜到期：${x.due||'未设'}｜状态：${x.status||'—'}｜缺口：${x.gap||'—'}`;
      case 'demands':return `[需求/订单] ${x.name||x.orderNo||''}｜客户：${x.customer||'—'}｜数量：${x.qty||'—'}｜交期：${x.due||'—'}｜状态：${x.status||'—'}`;
      case 'plans':return `[计划] ${x.name||''}｜截止：${x.due||'—'}｜状态：${x.status||'—'}｜${x.content||''}`;
      case 'achievementCards':return `[成果卡] ${x.title||''}｜${x.summary||''}`;
      case 'sops':return `[SOP] ${x.title||x.name||''}｜${x.content||x.body||''}`;
      case 'insights':return `[心得] ${x.title||''}｜${x.content||x.text||''}`;
      case 'changes':return `[变更 ${x.date||''}] ${x.title||x.what||''}｜项目：${x.projectName||''}`;
      case 'reviews':return `[复盘] ${x.title||''}｜${x.content||x.summary||''}`;
      case 'materialReady':return `[齐套] ${x.material||x.name||''}｜项目：${x.project||''}｜状态：${x.status||'—'}｜需求日：${x.due||'—'}`;
      case 'dailyReports':return `[日报 ${x.date||''}] ${x.p1||''}｜问题：${x.p2||''}｜下一步：${x.p3||''}`;
      case 'weeklyReports':return `[周报 ${x.ws||''}~${x.we||''}] ${x.p1||''}｜${x.p2||''}｜${x.p3||''}`;
      default:return '';
    }
  }
  function labelOf(k,x){
    switch(k){
      case 'records':return `${x.date||''} ${x.title||''}`.trim();
      case 'projects':return x.name||x.id||'';
      case 'milestones':return x.title||x.model||x.id||'';
      case 'demands':return `${x.name||x.orderNo||''} ${x.customer||''}`.trim();
      case 'plans':return x.name||'';
      case 'achievementCards':return x.title||'';
      default:return x.title||x.name||x.id||'';
    }
  }
  /* 取数上限：记录 40、其余全量（与现状口径一致），单条 200 字、总量 6000 字 */
  const CAPS={records:40,demands:20,sops:10,insights:20};
  function buildContext(scene,opts={}){
    const sc=SCENES[scene]||SCENES.default,d=db();
    const items=[];
    sc.keys.forEach(k=>{
      const arr=d[k];if(!Array.isArray(arr))return;
      let list=arr;
      if(k==='milestones')list=arr.filter(x=>x.status!=='已闭环');
      if(k==='plans')list=arr.filter(x=>x.status!=='完成');
      if(CAPS[k])list=list.slice(0,CAPS[k]);
      list.forEach(x=>{
        const text=textOf(k,x);if(!text)return;
        items.push({t:REC_TYPES[k]||k,key:k,id:x.id||'',label:labelOf(k,x),text:cut(text,LIMIT.item)});
      });
    });
    /* 硬排除闸门：场景白名单本身不含三类数据，这里再兜一次底 */
    const filtered=filterContext(items);
    let total=0,used=[];
    for(const it of filtered.allowed){
      if(total+it.text.length>LIMIT.total)break;
      total+=it.text.length;used.push(it);
    }
    const sources=used.map(it=>({type:it.key,id:it.id,label:it.label}));
    return {scene,sceneLabel:sc.label,lines:used.map(x=>x.text),items:used,sources,
      budget:{max:LIMIT.total,used:total,itemMax:LIMIT.item,count:used.length},
      excluded:filtered.excluded,blocked:filtered.blocked};
  }

  /* ============================================================
   * 四、规则引擎 ruleEngine（本地确定性，AI 不可用时兜底）
   * ============================================================ */
  function parseDueDate(s){
    const t=ymd(),y=Number(t.slice(0,4)),curM=Number(t.slice(5,7));
    const pad=n=>String(n).padStart(2,'0');
    let m=String(s||'').match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if(m)return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m=String(s||'').match(/(\d{1,2})\s*[月\/]\s*(\d{1,2})/);
    if(m){const mo=Number(m[1]),da=Number(m[2]);if(mo>=1&&mo<=12&&da>=1&&da<=31){const yy=mo<curM-6?y+1:y;return `${yy}-${pad(mo)}-${pad(da)}`}}
    m=String(s||'').match(/(\d{1,2})\s*[日号]/);
    if(m){const da=Number(m[1]);if(da>=1&&da<=31)return `${y}-${pad(curM)}-${pad(da)}`}
    return '';
  }
  /* 只认带“｜”分栏的编号/项目符号清单行，避免把结论、风险写进待办 */
  function parseTodoList(text){
    const out=[];
    String(text||'').replace(/\r/g,'').split('\n').forEach(l=>{
      const m=l.match(/^\s*(?:\d+[.、)]|[-*•])\s+(.+)$/);if(!m)return;
      const body=m[1].replace(/\*\*/g,'').replace(/`/g,'').trim();
      if(!/[｜|]/.test(body))return;
      const parts=body.split(/[｜|]/).map(x=>x.trim()).filter(Boolean);
      let title=(parts[0]||'').replace(/^(任务名|任务|待办)[：:]\s*/,'').replace(/^\*\*|\*\*$/g,'').trim();
      if(!title)return;if(title.length>44)title=title.slice(0,44);
      let dueField='';parts.forEach(p=>{if(/截止|完成时间|交付日期|due|deadline/i.test(p))dueField+=' '+p});
      const prField=parts.filter(p=>/优先级|priority|^P[0-2]$/i.test(p)).join(' ');
      const pr=(prField.match(/\bP[0-2]\b/i)||body.match(/\bP[0-2]\b/i)||[''])[0].toUpperCase();
      const due=parseDueDate(dueField)||parseDueDate(body);
      out.push({title,pr,due,body:body.slice(0,300)});
    });
    return out;
  }
  function uniqById(list){const seen=new Set();return (list||[]).filter(x=>{if(!x||!x.id)return true;if(seen.has(x.id))return false;seen.add(x.id);return true})}
  function isOverdue(x,t){return !!(x&&x.due&&x.status!=='已闭环'&&x.due<t)}
  function dueState(due,t){
    if(!due)return '未设';
    if(due<t)return '逾期';
    const diff=Math.round((new Date(due+'T00:00:00')-new Date(t+'T00:00:00'))/864e5);
    if(diff===0)return '今天到期';
    if(diff<=3)return '3 天内到期';
    if(diff<=7)return '7 天内到期';
    return '未到期';
  }
  /* 本地兜底摘要（AI 不可用也能给出可核对的事实清单） */
  function localSummary(scene){
    const d=db(),t=ymd(),ctx=buildContext(scene);
    const openMs=(d.milestones||[]).filter(x=>x.status!=='已闭环');
    const overdue=openMs.filter(x=>isOverdue(x,t));
    const todayR=(d.records||[]).filter(x=>x.date===t);
    const out=[];
    out.push(`今日记录 ${todayR.length} 条，未闭环节点 ${openMs.length} 个，其中逾期 ${overdue.length} 个。`);
    if(overdue.length)out.push('逾期节点：'+overdue.slice(0,3).map(x=>`${x.title||x.model||'节点'}（${x.due}）`).join('、')+'。');
    const soon=openMs.filter(x=>x.due&&x.due>=t&&x.due<=addDays(t,7));
    if(soon.length)out.push('7 天内到期：'+soon.slice(0,3).map(x=>`${x.title||x.model||'节点'}（${x.due}）`).join('、')+'。');
    if(ctx.excluded.length)out.push('已排除私密类别：'+ctx.excluded.map(x=>`${x.label} ${x.count} 条`).join('、')+'（不会发送给外部 AI）。');
    return out.join('\n');
  }
  function addDays(s,n){const dt=new Date(s+'T00:00:00');dt.setDate(dt.getDate()+n);return dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0')}

  /* ============================================================
   * 五、请求响应 invoke + 错误分类 errorClassifier（复用 PMCAI.call）
   * ============================================================ */
  const ERR={AI_OFF:'AI_OFF',NO_URL:'NO_URL',NO_KEY:'NO_KEY',NO_MODEL:'NO_MODEL',AUTH:'AUTH',
    NOTFOUND:'NOTFOUND',RATE:'RATE',TIMEOUT:'TIMEOUT',CORS:'CORS',NET:'NET',EMPTY:'EMPTY',FORMAT:'FORMAT',UNKNOWN:'UNKNOWN'};
  function classify(e){
    const raw=String((e&&e.message)||e||'调用失败');
    const fb='local';
    if(/AI 增强未启用/i.test(raw))return {code:ERR.AI_OFF,message:'AI 增强未启用，基础功能不受影响',fallback:fb};
    if(/未填写 API Key/i.test(raw))return {code:ERR.NO_KEY,message:raw,fallback:fb};
    if(/未填写模型名/i.test(raw))return {code:ERR.NO_MODEL,message:raw,fallback:fb};
    if(/未填写服务地址/i.test(raw))return {code:ERR.NO_URL,message:raw,fallback:fb};
    if(/401|403|API Key|密码无效|没有权限/i.test(raw))return {code:ERR.AUTH,message:raw,fallback:fb};
    if(/404|模型名不对/i.test(raw))return {code:ERR.NOTFOUND,message:raw,fallback:fb};
    if(/429|限流|额度/i.test(raw))return {code:ERR.RATE,message:raw,fallback:fb};
    if(/超时|AbortError/i.test(raw))return {code:ERR.TIMEOUT,message:'请求超时：模型排队或网络慢，请稍后重试',fallback:fb};
    if(/跨域|Failed to fetch|NetworkError|ERR_CONNECTION|load failed|fetch failed/i.test(raw))
      return {code:ERR.CORS,message:raw,fallback:fb};
    if(/不是有效 JSON|内容为空|正文为空/i.test(raw))return {code:ERR.FORMAT,message:raw,fallback:fb};
    return {code:ERR.UNKNOWN,message:raw,fallback:fb};
  }
  async function invoke(messages,opts={}){
    const scene=opts.scene||'unknown',cfg=config();
    const chars=JSON.stringify(messages||[]).length;
    if(!cfg.enabled){
      const err={code:ERR.AI_OFF,message:'AI 增强未启用，基础功能不受影响',fallback:'local'};
      const rec=usageLog({scene,confirmed:false,ok:false,latency:0,promptChars:chars,error:err.code});
      return {ok:false,mode:'local',error:err,text:'',trace:{scene,at:new Date().toISOString(),logId:rec&&rec.id}};
    }
    const t0=Date.now();
    let logged=null;
    const o=Object.assign({},opts,{scene,onLog:rec=>{logged=rec}});
    try{
      const text=await A().call(messages,o);
      const logId=(logged&&logged.id)||((S().db().aiCallLogs[0]||{}).id);
      return {ok:true,mode:'ai',text:String(text||''),
        trace:{scene,at:new Date().toISOString(),modelLabel:cfg.modelLabel,chars,logId}};
    }catch(e){
      const err=classify(e);
      const logId=(logged&&logged.id)||((S().db().aiCallLogs[0]||{}).id);
      return {ok:false,mode:'local',error:err,text:'',
        trace:{scene,at:new Date().toISOString(),ms:Date.now()-t0,logId}};
    }
  }

  /* ============================================================
   * 六、结构化校验 schemaValidator（校验失败不写库）
   * ============================================================ */
  function validate(text,schema){
    const raw=String(text||'');const errors=[];
    if(schema==='todo'){
      const data=parseTodoList(raw);
      if(!data.length)errors.push('未识别到带“｜”分栏的清单行');
      data.forEach((it,i)=>{
        if(!it.title)errors.push(`第 ${i+1} 条缺少任务名`);
        if(it.due&&!/^\d{4}-\d{2}-\d{2}$/.test(it.due))errors.push(`第 ${i+1} 条截止日期格式异常`);
        if(it.pr&&!/^P[0-2]$/.test(it.pr))errors.push(`第 ${i+1} 条优先级异常`);
      });
      return {ok:!errors.length,data,errors,raw};
    }
    if(schema==='text'){
      if(!raw.trim())errors.push('正文为空');
      return {ok:!errors.length,data:raw.trim(),errors,raw};
    }
    if(schema==='lines'){
      const data=raw.split('\n').map(x=>x.trim()).filter(Boolean);
      if(!data.length)errors.push('正文为空');
      return {ok:!errors.length,data,errors,raw};
    }
    return {ok:!!raw.trim(),data:raw,errors:raw.trim()?[]:['正文为空'],raw};
  }

  /* ============================================================
   * 七、预览会话 previewSession（Q2：仅内存，刷新/取消即丢弃）
   * ============================================================ */
  let SESSION=null;
  function openPreview(o={}){
    SESSION={id:uid('PV'),scene:o.scene||'unknown',at:new Date().toISOString(),
      candidates:clone(o.candidates||[]),sources:clone(o.sources||[]),summary:String(o.summary||''),
      warnings:clone(o.warnings||[]),trace:o.trace||null,
      apply:typeof o.apply==='function'?o.apply:null};
    return snapshotPreview();
  }
  function snapshotPreview(){
    if(!SESSION)return null;
    return {id:SESSION.id,scene:SESSION.scene,at:SESSION.at,candidates:clone(SESSION.candidates),
      sources:clone(SESSION.sources),summary:SESSION.summary,warnings:clone(SESSION.warnings),trace:SESSION.trace};
  }
  function getPreview(){return snapshotPreview()}
  function updatePreview(patch){if(!SESSION)return null;Object.assign(SESSION,patch||{});return snapshotPreview()}
  function cancelPreview(){const was=SESSION;SESSION=null;return {ok:true,cancelled:!!was}}
  function confirmPreview(id){
    if(!SESSION||(id&&id!==SESSION.id))return {ok:false,message:'预览会话已失效（刷新或已取消），请重新生成'};
    let r={ok:true,written:0};
    try{
      if(SESSION.apply)r=SESSION.apply(clone(SESSION.candidates),clone(SESSION.sources))||r;
      usageConfirmed((SESSION.trace&&SESSION.trace.logId)||'');
      SESSION=null;
      return Object.assign({ok:true},r);
    }catch(e){
      return {ok:false,message:'写入失败：'+e.message}
    }
  }
  function previewHTML(o={}){
    const p=o.preview||snapshotPreview();if(!p)return `<div class="empty"><b>预览已失效</b><span>重新点一次「生成预览」即可。</span></div>`;
    const src=p.sources.length?p.sources.map(s=>`<div class="v24-mini"><span class="tagx">${esc(REC_TYPES[s.type]||s.type)}</span><b>${esc((s.label||'').slice(0,26))}</b><span class="muted">${esc(s.id||'')}</span></div>`).join(''):'<div class="v24-empty">本次无来源条目</div>';
    return `<div class="notice info">以下内容只在内存中预览：不刷新不落库，点「取消」或刷新页面即丢弃。</div>
      ${p.summary?`<pre class="promptpre" style="white-space:pre-wrap">${esc(p.summary)}</pre>`:''}
      ${p.candidates.length?`<ul class="muted" style="line-height:1.8">${p.candidates.map(c=>`<li>${esc(typeof c==='string'?c:(c.title||c.name||JSON.stringify(c)))}</li>`).join('')}</ul>`:''}
      <div class="muted" style="margin:6px 0 0">来源追溯（${p.sources.length} 条）：</div>${src}`;
  }

  /* ============================================================
   * 八、调用记录 usageLog（P1：仅被批准的元数据字段）
   * ============================================================ */
  const LOG_FIELDS=['id','at','configId','model','scene','confirmed','ok','latency','promptChars','error'];
  function usageLog(o={}){
    const d=S().ensure();
    /* 只写批准字段，不写提示词正文、响应正文、API Key */
    const rec={id:uid('CALL'),at:new Date().toISOString(),configId:o.configId||'BACKEND',
      model:o.model||'服务端配置',scene:String(o.scene||'unknown'),
      confirmed:o.confirmed===true,ok:o.ok===true,latency:Number(o.latency||0),
      promptChars:Number(o.promptChars||0),error:String(o.error||'').slice(0,200)};
    d.aiCallLogs.unshift(rec);
    if(d.aiCallLogs.length>120)d.aiCallLogs.length=120;
    S().persist();
    return rec;
  }
  function usageConfirmed(logId){
    if(!logId)return false;
    const d=S().ensure(),rec=(d.aiCallLogs||[]).find(x=>x.id===logId);
    if(!rec)return false;
    rec.confirmed=true; /* 只改真实发生的确认状态 */
    S().persist();
    return true;
  }

  /* ============================================================
   * 九、备份导出白名单 applyExportPolicy（T1.11.1/2/3/6）
   * ============================================================ */
  const GROUPS=[
    {id:'work',label:'工作与项目',keys:['records','projects','milestones','changes','reviews','achievementCards','v21Links'],risk:''},
    {id:'plan',label:'计划与执行',keys:['plans','pilotItems','materialReady','demands','retros','sops','insights'],risk:''},
    {id:'report',label:'日报与周报',keys:['dailyReports','weeklyReports'],risk:''},
    {id:'career',label:'求职与面试',keys:['applications','interviews','questions'],risk:'含求职与面试私密信息（仅入备份，永不进入 AI 上下文）'},
    {id:'english',label:'英语学习',keys:['vocab','essays','speaking'],risk:'含个人学习记录（永不进入业务 AI 上下文）'},
    {id:'chat',label:'群消息与研判',keys:['chatBatches','chatMessages','chatJudgments'],risk:'含群聊原文与图片识别文本，可能含他人信息'},
    {id:'assets',label:'简历与资料',keys:['resumeVersions','attachments','tags','templates','materials','materialArchive'],risk:''},
    {id:'system',label:'系统与历史',keys:['snapshots','opLog','recycleBin','version'],risk:'含操作历史与回收站，可回溯被删内容'}
  ];
  const AI_KEYS=['aiPrompts','aiHistory','aiCallLogs','standards'];
  /* 内置提示词不导出（可通过内置模板恢复） */
  const isCustomPrompt=p=>!!p&&p.builtin!==true;
  function groupStats(){
    const d=db();
    return GROUPS.map(g=>{
      let count=0,present=[];
      g.keys.forEach(k=>{if(Array.isArray(d[k])){count+=d[k].length;present.push(k)}});
      return {id:g.id,label:g.label,keys:g.keys,risk:g.risk,count,present};
    });
  }
  function aiStats(){
    const d=db();
    const prompts=(d.aiPrompts||[]).filter(isCustomPrompt);
    const standards=(d.standards||[]).filter(isCustomPrompt);
    return {customPrompts:prompts.length,customStandards:standards.length,
      chat:(d.aiHistory||[]).length,logs:(d.aiCallLogs||[]).length,
      prompts:prompts,standards};
  }
  /* 导出策略：业务段永远剔除 AI 对话/日志/提示词/草稿 */
  const BASE_POLICY={aiChat:'excluded',aiPrompts:'excluded',aiLogs:'excluded',drafts:'excluded',apiKey:'never'};
  function stripOpLog(list){
    /* 操作历史里可能留有自定义提示词/标准的正文副本，导出前剔除相关条目 */
    return (list||[]).filter(o=>!['提示词','标准'].includes(o.entityType));
  }
  function buildBusinessDb(groups){
    const d=db(),out={};
    const sel=GROUPS.filter(g=>(groups||GROUPS.map(x=>x.id)).includes(g.id));
    sel.forEach(g=>{
      g.keys.forEach(k=>{
        if(!Array.isArray(d[k]))return;
        out[k]=k==='opLog'?stripOpLog(d[k]):clone(d[k]);
      });
    });
    out._exportPolicy={groups:sel.map(g=>g.id),excluded:['aiHistory','aiPrompts','aiCallLogs','standards','未确认草稿'],at:new Date().toISOString()};
    return out;
  }
  function exportPlan(opts={}){
    const scope=opts.scope||'full'; /* full | biz | ai */
    const d=db(),stats=groupStats();
    if(scope==='ai'){
      const a=aiStats();
      const prompts=(opts.prompts||[]).map(id=>(a.prompts.find(p=>p.id===id)||null)).filter(Boolean).map(clone);
      const stds=opts.includeStandards?a.standards.map(clone):[];
      const chat=opts.includeChat?clone(d.aiHistory||[]):[];
      return {ok:true,scope:'ai-assets',payload:{
        schema:'PMC_ERP_V22_FULL',version:3,appVersion:APP_VERSION(),scope:'ai-assets',
        exportedAt:new Date().toISOString(),
        policy:{aiChat:opts.includeChat?'included':'excluded',aiPrompts:'custom-only',aiLogs:'excluded',apiKey:'never'},
        aiAssets:{prompts,standards:stds},aiChat:chat},
        summary:{prompts:prompts.length,standards:stds.length,chat:chat.length},
        fileName:`PMC_AI资产_${ymd()}.json`
      };
    }
    const groups=opts.groups;
    const payload={schema:'PMC_ERP_V22_FULL',version:3,appVersion:APP_VERSION(),scope:'business',
      exportedAt:new Date().toISOString(),policy:Object.assign({},BASE_POLICY),
      db:buildBusinessDb(groups)};
    const selStats=stats.filter(s=>(groups||stats.map(x=>x.id)).includes(s.id));
    return {ok:true,scope:scope==='full'?'full':'business',payload,
      summary:{groups:selStats.map(s=>({label:s.label,count:s.count})),files:scope==='full'},
      fileName:scope==='full'?`PMC工作台账完整备份_v3_${ymd()}.json`:`PMC工作台账业务数据_v3_${ymd()}.json`};
  }
  function riskText(scope){
    if(scope==='ai')return 'AI 资产导出：默认不含对话正文、不含日志、不含 API Key；只导出你勾选的自定义提示词/标准。';
    return '本次导出只包含业务数据：不含 AI 对话正文、不含 AI 调用日志、不含内置/自定义提示词、不含未确认草稿、不含 API Key。';
  }

  /* ============================================================
   * 十、备份导入计划与原子恢复（T1.11.4 / T1.11.5）
   * ============================================================ */
  const KNOWN_ARRS=['records','projects','milestones','changes','plans','applications','vocab'];
  function planImport(x){
    const src=x&&(x.db||x.data||x);
    if(!src||typeof src!=='object')return {ok:false,kind:'invalid',error:'不是本系统的备份文件（无法解析 JSON）'};
    const hit=KNOWN_ARRS.filter(k=>Array.isArray(src[k])).length;
    if(hit<2)return {ok:false,kind:'invalid',error:'不是本系统的备份文件（未识别出业务集合）'};
    const isAI=x.scope==='ai-assets';
    const v=Number(x.version||0);
    const kind=isAI?'ai-assets':(v>=3?'v3':'legacy');
    const groups=GROUPS.map(g=>{
      const present=[],counts={};
      g.keys.forEach(k=>{if(Array.isArray(src[k])){present.push(k);counts[k]=src[k].length}});
      const count=present.reduce((a,k)=>a+(counts[k]||0),0);
      const inFile=g.keys.some(k=>Array.isArray(src[k]));
      return {id:g.id,label:g.label,keys:g.keys.map(k=>({key:k,count:counts[k]||0,present:present.includes(k)})),
        count,risk:g.risk,inFile};
    });
    const ai={prompts:(Array.isArray(x.aiAssets&&x.aiAssets.prompts)?x.aiAssets.prompts.length:0),
      standards:(Array.isArray(x.aiAssets&&x.aiAssets.standards)?x.aiAssets.standards.length:0),
      chat:(Array.isArray(src.aiHistory)?src.aiHistory.length:0),
      logs:(Array.isArray(src.aiCallLogs)?src.aiCallLogs.length:0),
      legacyPrompts:(Array.isArray(src.aiPrompts)?src.aiPrompts.filter(isCustomPrompt).length:0),
      legacyStandards:(Array.isArray(src.standards)?src.standards.filter(isCustomPrompt).length:0)};
    const files=(x.files||x.attachments||[]).length;
    const unknown=Object.keys(src).filter(k=>!['records','projects','milestones','changes','reviews','skills','plans','applications','interviews','questions','vocab','essays','speaking','attachments','tags','snapshots','templates','achievementCards','v21Links','version','chatBatches','chatMessages','chatJudgments','materials','materialArchive','dailyReports','weeklyReports','pilotItems','materialReady','demands','retros','resumeVersions','sops','insights','opLog','recycleBin','aiPrompts','aiHistory','aiCallLogs','standards','_exportPolicy','meta'].includes(k));
    return {ok:true,kind,version:v,schema:x.schema||'',scope:x.scope||'business',
      counts:{records:(src.records||[]).length,projects:(src.projects||[]).length},
      groups,ai,files,unknown,src,x};
  }
  function importSummaryHTML(plan){
    if(!plan.ok)return `<div class="notice warn">${esc(plan.error)}</div>`;
    const rows=plan.groups.map(g=>`<div class="rowitem"><div><b>${esc(g.label)}</b><div class="muted">${g.keys.filter(k=>k.present).map(k=>`${esc(k.key)} ${k.count}`).join(' · ')||'文件内无此类别'}</div></div><span class="badge ${g.inFile?'info':''}">${g.inFile?g.count+' 条':'—'}</span></div>`).join('');
    const warns=[];
    if(plan.kind==='legacy'){
      if(plan.ai.chat)warns.push(`旧格式备份含历史 AI 对话正文 ${plan.ai.chat} 条`);
      if(plan.ai.legacyPrompts)warns.push(`含自定义提示词 ${plan.ai.legacyPrompts} 条`);
      if(plan.ai.logs)warns.push(`含 AI 调用日志 ${plan.ai.logs} 条`);
      warns.push('旧格式默认只恢复业务数据；AI 对话与提示词必须单独勾选确认，不会自动写入当前数据库');
    }
    if(plan.unknown.length)warns.push(`发现 ${plan.unknown.length} 个未知字段：${plan.unknown.slice(0,8).join('、')}${plan.unknown.length>8?'…':''}`);
    if(plan.files)warns.push(`包含 ${plan.files} 个附件本体（Base64），将整体替换本机附件库`);
    return `<div class="notice ${warns.length?'warn':'info'}">识别为 <b>${esc(plan.kind)}</b> 备份（version ${esc(plan.version||'—')}）。${warns.map(w=>'<br>· '+esc(w)).join('')}</div>
      <div class="muted" style="margin:6px 0">文件内业务类别与条数：</div>${rows}`;
  }
  /* 附件库：业务附件与「导入前快照附件」共用同一对象仓库，靠保留前缀区分（不改任何存储结构） */
  const SNAP_PREFIX='SNAP:';
  const SNAP_MAX_BYTES=80*1024*1024;   /* 单个快照附件本体总量上限：超过即判定“无法完整保存”，直接阻断导入 */
  const SNAP_KEEP=5;                   /* 仅保留最近 5 个含附件快照的本体，更早的标记为过期（业务数据仍可回退） */
  const isSnapRec=r=>!!r&&String(r.id||'').indexOf(SNAP_PREFIX)===0;
  const snapFileId=(sid,fid)=>SNAP_PREFIX+sid+':'+fid;
  function fmtSize(n){const b=Number(n)||0;
    if(b<1024)return b+' B';
    if(b<1048576)return (b/1024).toFixed(1)+' KB';
    if(b<1073741824)return (b/1048576).toFixed(1)+' MB';
    return (b/1073741824).toFixed(2)+' GB'}
  function idbOpen(){
    return new Promise((res,rej)=>{const r=indexedDB.open('PMC_ERP_V2_Vault',1);
      r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('files'))r.result.createObjectStore('files',{keyPath:'id'})};
      r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  }
  function idbAll(opt){
    const withSnap=!!(opt&&opt.includeSnapshots);
    return idbOpen().then(v=>new Promise((res,rej)=>{
      const tx=v.transaction('files','readonly'),rq=tx.objectStore('files').getAll();
      rq.onsuccess=()=>{const all=rq.result||[];res(withSnap?all:all.filter(r=>!isSnapRec(r)))};
      rq.onerror=()=>rej(rq.error||new Error('读取附件库失败'))}));
  }
  /* 整体替换附件：默认保留快照专用记录，否则回退/导入会把快照附件本体一并清掉 */
  function idbReplace(records,opt){
    const keepSnap=!(opt&&opt.preserveSnapshots===false);
    return idbOpen().then(v=>new Promise((res,rej)=>{
      const tx=v.transaction('files','readwrite'),st=tx.objectStore('files');
      const putAll=()=>{(records||[]).forEach(r=>st.put(r))};
      if(!keepSnap){st.clear();putAll()}
      else{
        const keys=st.getAllKeys();
        keys.onsuccess=()=>{(keys.result||[]).forEach(k=>{if(String(k).indexOf(SNAP_PREFIX)!==0)st.delete(k)});putAll()};
        keys.onerror=()=>rej(keys.error||new Error('读取附件键失败'));
      }
      tx.oncomplete=()=>res(true);
      tx.onerror=()=>rej(tx.error||new Error('写入附件库失败'));
      tx.onabort=()=>rej(tx.error||new Error('写入附件库被中止'))}));
  }
  /* 写入快照附件本体并回读校验；任一处不符即视为“快照不完整” */
  async function blobHash(blob){
    try{
      const buf=await blob.arrayBuffer();
      if(!(window.crypto&&crypto.subtle))return '';
      const dg=await crypto.subtle.digest('SHA-256',buf);
      return Array.from(new Uint8Array(dg)).map(b=>b.toString(16).padStart(2,'0')).join('');
    }catch(e){return ''}
  }
  async function writeBundle(snapId,files){
    const recs=await Promise.all((files||[]).map(async f=>({id:snapFileId(snapId,f.id),name:String(f.name||''),type:String(f.type||''),
      size:Number(f.size||(f.blob&&f.blob.size)||0),blob:f.blob,snapOf:snapId,sha256:await blobHash(f.blob)})));
    if(!recs.length)return [];
    await idbOpen().then(v=>new Promise((res,rej)=>{
      const tx=v.transaction('files','readwrite'),st=tx.objectStore('files');
      recs.forEach(r=>st.put(r));
      tx.oncomplete=()=>res(true);
      tx.onerror=()=>rej(tx.error||new Error('写入快照附件失败'));
      tx.onabort=()=>rej(tx.error||new Error('写入快照附件被中止'))}));
    const back=await idbAll({includeSnapshots:true});
    const got=back.filter(r=>String(r.id).indexOf(SNAP_PREFIX+snapId+':')===0);
    if(got.length!==recs.length)throw new Error('快照附件写入后校验失败（数量不符）');
    for(const r of recs){
      const hit=got.find(x=>x.id===r.id);
      if(!hit||!hit.blob||Number(hit.size)!==Number(r.size))throw new Error('快照附件写入后校验失败（缺失或大小不符）');
    }
    return recs.map(r=>({id:r.id.slice((SNAP_PREFIX+snapId+':').length),name:r.name,type:r.type,size:r.size,sha256:r.sha256}));
  }
  async function deleteBundle(snapId){
    return idbOpen().then(v=>new Promise((res,rej)=>{
      const tx=v.transaction('files','readwrite'),st=tx.objectStore('files');
      const keys=st.getAllKeys();
      keys.onsuccess=()=>{(keys.result||[]).forEach(k=>{if(String(k).indexOf(SNAP_PREFIX+snapId+':')===0)st.delete(k)})};
      keys.onerror=()=>rej(keys.error||new Error('读取附件键失败'));
      tx.oncomplete=()=>res(true);
      tx.onerror=()=>rej(tx.error||new Error('清理快照附件失败'))}));
  }
  async function pruneBundles(keepId){
    const list=(db().snapshots||[]).filter(Boolean);
    const older=list.filter(x=>x.filesIncluded&&!x.bundleExpired&&x.id!==keepId);
    const keep=older.slice(0,Math.max(0,SNAP_KEEP-1)).map(x=>x.id);
    const drop=older.filter(x=>!keep.includes(x.id)).map(x=>x.id);
    /* 顺手清理无归属的旧快照副本（例如快照条目被旧备份覆盖后残留），避免越攒越多 */
    const known=new Set(list.map(x=>x.id));known.add(keepId);
    let orphans=[];
    try{
      const all=await idbAll({includeSnapshots:true});
      const ids=new Set();
      all.forEach(r=>{const k=String(r.id||'');if(k.indexOf(SNAP_PREFIX)!==0)return;
        const rest=k.slice(SNAP_PREFIX.length),i=rest.indexOf(':');if(i>0)ids.add(rest.slice(0,i))});
      orphans=[...ids].filter(sid=>!known.has(sid)&&!drop.includes(sid));
    }catch(e){}
    for(const sid of drop.concat(orphans)){try{await deleteBundle(sid)}catch(e){}}
    return drop;
  }
  async function storageRoom(needBytes){
    try{
      if(!(navigator.storage&&navigator.storage.estimate))return {known:false,ok:true};
      const est=await navigator.storage.estimate();
      const quota=Number(est.quota||0),usage=Number(est.usage||0);
      if(!quota)return {known:false,ok:true};
      const free=Math.max(0,quota-usage);
      return {known:true,ok:free>=needBytes,quota,usage,free};
    }catch(e){return {known:false,ok:true,error:e.message}}
  }
  /* 生成完整快照：附件本体完整暂存并回读校验；无法完整保存则返回 error，调用方必须中止导入 */
  async function makeSnapshot(beforeDb,files,withFiles){
    const snapId=uid('SNAP');
    let manifest=[],total=0;
    const sizeOf=f=>Number(f.size||(f.blob&&f.blob.size)||0);
    if(withFiles){
      total=(files||[]).reduce((a,f)=>a+sizeOf(f),0);
      if(total>SNAP_MAX_BYTES)
        return {error:`附件合计 ${fmtSize(total)}，超过单个快照可完整保存的上限 ${fmtSize(SNAP_MAX_BYTES)}，无法生成完整恢复快照，已取消本次导入（业务数据与附件均未改变）`};
      const need=Math.round(total*2.2+JSON.stringify(beforeDb||{}).length*1.2);
      const room=await storageRoom(need);
      if(room.known&&!room.ok)
        return {error:`本地可用空间不足（剩余约 ${fmtSize(room.free)}，完整保存附件本体约需 ${fmtSize(need)}），已取消本次导入（业务数据与附件均未改变）`};
      try{manifest=await writeBundle(snapId,files||[])}
      catch(e){
        try{await deleteBundle(snapId)}catch(_){}
        return {error:'写入快照附件失败，已取消本次导入（业务数据与附件均未改变）：'+(e&&e.message||e)};
      }
    }
    return {snap:{id:snapId,snapV:2,type:'全库',action:'导入前自动快照',date:new Date().toISOString(),
      filesIncluded:!!withFiles,fileCount:manifest.length,restorable:true,bundleExpired:false,
      summary:withFiles?`导入前全量快照（业务数据 + 附件本体 ${manifest.length} 个，${fmtSize(total)}，已完整暂存，可完整回退）`
        :'导入前业务快照（本次导入不涉及附件，附件未改动；可回退业务数据）',
      beforeFull:{db:clone(beforeDb),files:manifest,filesIncluded:!!withFiles}}};
  }
  function blob64(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)})}
  function dataURLBlob(url){
    const s=String(url||'');const i=s.indexOf(',');
    if(i<0)throw new Error('附件数据格式无效');
    const h=s.slice(0,i),data=s.slice(i+1);
    if(!/^data:/.test(h))throw new Error('附件数据不是 Base64 DataURL');
    const mime=(h.match(/:(.*?);/)||[])[1]||'application/octet-stream';
    const bin=atob(data),arr=new Uint8Array(bin.length);
    for(let k=0;k<bin.length;k++)arr[k]=bin.charCodeAt(k);
    return new Blob([arr],{type:mime});
  }
  /* 生成 v3 业务库（只替换勾选类别，未勾选逐集合保持原值） */
  function nextDbFor(plan,sel){
    const cur=db(),next={...clone(cur)};
    const groups=(sel&&sel.groups)||[];
    plan.groups.forEach(g=>{
      if(!groups.includes(g.id))return;
      g.keys.forEach(item=>{
        const k=item&&item.key?item.key:item;
        if(Array.isArray(plan.src[k]))next[k]=clone(plan.src[k]);
      });
    });
    /* AI 集合永不被旧文件覆盖，除非用户明确勾选 AI 资产恢复 */
    next.aiHistory=clone(cur.aiHistory||[]);
    next.aiCallLogs=clone(cur.aiCallLogs||[]);
    next.aiPrompts=clone(cur.aiPrompts||[]);
    if(Array.isArray(cur.standards))next.standards=clone(cur.standards);
    if(sel&&sel.aiPrompts&&plan.kind!=='ai-assets'){
      const incoming=(plan.kind==='v3'?(plan.x.aiAssets&&plan.x.aiAssets.prompts):plan.src.aiPrompts)||[];
      const custom=incoming.filter(isCustomPrompt).map(clone);
      const have=new Set((next.aiPrompts||[]).map(x=>x.key||x.id));
      custom.forEach(p=>{if(!have.has(p.key||p.id))next.aiPrompts.push(p)});
    }
    return next;
  }
  /* 原子导入：任一步失败 → 业务库与附件本体均保持导入前状态
     P0-1：快照必须含附件本体；无法完整保存则中止导入，绝不留下“半套快照”再执行破坏性恢复 */
  async function applyImport(x,sel={}){
    const plan=planImport(x);
    if(!plan.ok)return {ok:false,message:plan.error};
    if(plan.kind==='ai-assets')return applyAIAssets(plan,sel);
    const groups=(sel.groups&&sel.groups.length)?sel.groups:GROUPS.filter(g=>g.inFile).map(g=>g.id);
    const srcFiles=(x.files||x.attachments||[]);
    /* 1) 先把附件全部解码暂存；任一损坏直接终止，不触库 */
    let staged=null;
    if(srcFiles.length){
      try{staged=srcFiles.map(f=>({id:f.id||f.key,name:f.name||'',type:f.type||'',size:Number(f.size)||0,blob:dataURLBlob(f.data||'')}))}
      catch(e){return {ok:false,message:'附件数据损坏，已取消导入（业务数据与附件均未改变）：'+e.message}}
    }
    const beforeDb=clone(db());
    let beforeFiles=null;
    if(staged){
      try{beforeFiles=await idbAll()}catch(e){return {ok:false,message:'读取现有附件库失败，已取消导入：'+e.message}}
    }
    let next;
    try{next=nextDbFor(plan,{groups,aiPrompts:!!sel.aiPrompts})}catch(e){return {ok:false,message:'组装恢复数据失败：'+e.message}}
    /* 2) 恢复前快照：附件本体完整入库并回读校验；保存失败/空间不足 → 直接中止，不写任何业务数据 */
    const made=await makeSnapshot(beforeDb,staged?beforeFiles:[],!!staged);
    if(made.error)return {ok:false,message:made.error};
    const snap=made.snap;
    const dropped=await pruneBundles(snap.id);
    next.snapshots=Array.isArray(next.snapshots)?next.snapshots:[];
    next.snapshots=next.snapshots.map(s0=>{
      if(!s0||!dropped.includes(s0.id))return s0;
      return Object.assign({},s0,{bundleExpired:true,
        summary:'导入前快照（附件本体已按“仅保留最近 '+SNAP_KEEP+' 个”清理；业务数据仍可回退，附件需用备份文件恢复）'});
    });
    next.snapshots.unshift(snap);
    if(next.snapshots.length>200)next.snapshots.length=200;
    /* 3) 附件：整体替换，失败回滚到导入前附件（快照记录保留） */
    if(staged){
      try{await idbReplace(staged)}
      catch(e){
        try{if(beforeFiles)await idbReplace(beforeFiles)}catch(e2){}
        try{await deleteBundle(snap.id)}catch(e3){}
        return {ok:false,message:'附件恢复失败，已回滚，业务数据与附件均未改变：'+e.message}
      }
    }
    /* 4) 业务库：一次 setDb，失败回滚业务与附件 */
    try{
      C().setDb(next);save();
    }catch(e){
      try{C().setDb(beforeDb);save()}catch{}
      try{if(staged&&beforeFiles)await idbReplace(beforeFiles)}catch{}
      try{await deleteBundle(snap.id)}catch{}
      return {ok:false,message:'业务数据恢复失败，已回滚，业务数据与附件均保持导入前状态：'+e.message}
    }
    try{S().logOp({source:'备份恢复',action:'导入备份',entityType:'',entityId:'',before:null,
      after:{snapshotId:snap.id,groups,kind:plan.kind},summary:'导入 '+plan.kind+' 备份（'+groups.length+' 个业务类别）'})}catch{}
    try{save()}catch{}
    if(window.PMCV22&&PMCV22.renderApp)PMCV22.renderApp();
    const restored=plan.groups.filter(g=>groups.includes(g.id)).reduce((a,g)=>a+g.count,0);
    return {ok:true,kind:plan.kind,snapshotId:snap.id,restored,groups,
      message:`导入完成：恢复业务数据 ${restored} 条，AI 对话/提示词未自动恢复；已生成导入前快照${snap.filesIncluded?'（含附件本体 '+snap.fileCount+' 个，可完整回退）':'（本次不涉及附件）'}`};
  }
  /* 回退到「导入前快照」：业务数据与附件本体一起回退；校验不通过则不执行任何写入 */
  async function restoreBeforeSnapshot(snapId){
    const s=(db().snapshots||[]).find(x=>x&&x.id===snapId);
    if(!s)return {ok:false,message:'找不到该快照（可能已被清理）'};
    if(!s.beforeFull||!s.beforeFull.db)return {ok:false,message:'该快照生成于旧版本，只保留摘要、没有可回退的完整内容；请用导入前导出的备份文件恢复'};
    if(s.bundleExpired)return {ok:false,message:'该快照的附件本体已被清理（仅保留最近 '+SNAP_KEEP+' 个），无法完整回退；请用导入前导出的备份文件恢复'};
    const needFiles=!!s.filesIncluded;
    let bundle=null;
    if(needFiles){
      const manifest=s.beforeFull.files||[];
      let all=null;
      try{all=await idbAll({includeSnapshots:true})}catch(e){return {ok:false,message:'读取附件库失败，已取消回退，当前数据未改变：'+e.message}}
      const rows=all.filter(r=>String(r.id).indexOf(SNAP_PREFIX+snapId+':')===0);
      if(rows.length!==manifest.length)
        return {ok:false,message:`该快照的附件本体不完整（应有 ${manifest.length} 个，实存 ${rows.length} 个），已阻止回退，当前业务数据与附件均未改变`};
      for(const m of manifest){
        const hit=rows.find(x=>x.id===snapFileId(snapId,m.id));
        if(!hit||!hit.blob||Number(hit.size)!==Number(m.size))
          return {ok:false,message:'该快照的附件本体校验失败（缺失或大小不符），已阻止回退，当前业务数据与附件均未改变'};
        if(m.sha256){const h=await blobHash(hit.blob);
          if(h&&m.sha256&&h!==m.sha256)
            return {ok:false,message:'该快照的附件本体校验失败（内容摘要不符），已阻止回退，当前业务数据与附件均未改变'}}
        (bundle=bundle||[]).push({id:m.id,name:hit.name,type:hit.type,size:hit.size,blob:hit.blob});
      }
    }
    const beforeDb=clone(db());
    let beforeFiles=null;
    try{beforeFiles=await idbAll()}catch(e){return {ok:false,message:'读取现有附件库失败，已取消回退，当前数据未改变：'+e.message}}
    const target=Object.assign({},C().fresh(),clone(s.beforeFull.db));
    target.snapshots=[clone(s)].concat(Array.isArray(target.snapshots)?target.snapshots:[]).slice(0,200); /* 保留该快照，可反复回退 */
    if(needFiles){
      try{await idbReplace(bundle||[])}
      catch(e){
        try{if(beforeFiles)await idbReplace(beforeFiles)}catch(e2){}
        return {ok:false,message:'附件回滚失败，已恢复原附件，业务数据未改变：'+e.message}
      }
    }
    try{C().setDb(target);save()}
    catch(e){
      try{C().setDb(beforeDb);save()}catch{}
      try{if(needFiles&&beforeFiles)await idbReplace(beforeFiles)}catch{}
      return {ok:false,message:'业务回滚失败，已恢复原数据：'+e.message}
    }
    return {ok:true,message:'已回退到导入前：业务数据 + 附件 '+(needFiles?(bundle||[]).length:'未改变（快照不含附件）'),files:needFiles?(bundle||[]).length:0};
  }
  function applyAIAssets(plan,sel={}){
    const d=S().ensure();
    const prompts=((plan.x.aiAssets&&plan.x.aiAssets.prompts)||[]).filter(isCustomPrompt);
    const stds=((plan.x.aiAssets&&plan.x.aiAssets.standards)||[]).filter(isCustomPrompt);
    const ids=(sel.prompts||[]).map(String);
    const picked=prompts.filter(p=>ids.includes(String(p.id))||ids.includes(String(p.key)));
    const haveP=new Set((d.aiPrompts||[]).map(x=>x.key||x.id));
    let np=0;picked.forEach(p=>{if(!haveP.has(p.key||p.id)){d.aiPrompts.push(clone(p));haveP.add(p.key||p.id);np++}});
    let ns=0;
    if(sel.includeStandards){
      d.standards=Array.isArray(d.standards)?d.standards:[];
      const haveS=new Set(d.standards.map(x=>x.id));
      stds.forEach(s=>{if(!haveS.has(s.id)){d.standards.push(clone(s));ns++}});
    }
    if(sel.includeChat&&Array.isArray(plan.x.aiChat)&&plan.x.aiChat.length){
      d.aiHistory=(d.aiHistory||[]).concat(clone(plan.x.aiChat)).slice(-500);
    }
    save();
    if(window.PMCV22&&PMCV22.renderApp)PMCV22.renderApp();
    return {ok:true,kind:'ai-assets',promptsAdded:np,standardsAdded:ns,
      message:`AI 资产导入完成：新增提示词 ${np} 条、标准 ${ns} 条；业务数据未被覆盖`};
  }

  /* ============================================================
   * 对外接口
   * ============================================================ */
  window.PMCAISVC={
    version:'P4.1.1',APP_VERSION,ymd,
    config,
    privacy:{HARD_EXCLUDE,HARD_LABEL,hardCounts,filterContext,filterLines,isHardItem},
    context:{SCENES,LIMIT,buildContext},
    rules:{parseDueDate,parseTodoList,uniqById,isOverdue,dueState,addDays},
    localSummary,
    invoke,classify,ERR,
    validate,
    preview:{open:openPreview,get:getPreview,update:updatePreview,cancel:cancelPreview,confirm:confirmPreview,html:previewHTML},
    usage:{LOG_FIELDS,log:usageLog,confirmed:usageConfirmed},
    backup:{GROUPS,AI_KEYS,isCustomPrompt,groupStats,aiStats,exportPlan,riskText,
      planImport,importSummaryHTML,applyImport,restoreBeforeSnapshot,buildBusinessDb,BASE_POLICY,
      idbAll,idbReplace,SNAP_PREFIX,SNAP_KEEP,SNAP_MAX_BYTES}
  };
})();
