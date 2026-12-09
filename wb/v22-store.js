/* ============================================================
 * PMC 个人智能工作台 V2.2 · 公共数据层 (v22-store.js)
 * 新数据集合保证 / 操作历史与撤销 / 软删除回收站 / 真实文件导出
 * 依赖：app.js(PMC_CORE) → v22-nav.js(PMCV22)
 * 说明：所有新集合挂在同一个 db 对象上，沿用原 KEY，不清库、不覆盖真实数据。
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE, N=()=>window.PMCV22;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const db=()=>C().db(), renderApp=()=>N().renderApp(), renderMain=()=>N().renderMain();
  /* 保存前先做一次操作历史体积治理，避免 localStorage 被历史快照撑满 */
  const save=()=>{try{pruneLog()}catch(e){}return C().save()};
  /* 静默保存：用于写日志/调用记录等不应打扰用户的场景（不弹“已保存”提示） */
  const persist=()=>{try{if(window.PMCLOCAL)PMCLOCAL.saveSync(JSON.stringify(db()));else localStorage.setItem(C().KEY,JSON.stringify(db()))}catch{}};
  const toast=m=>C().toast(m);
  const uid=(p='X')=>p+'_'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
  const clone=x=>JSON.parse(JSON.stringify(x));

  /* ---------- 本地日期（修正 V1 用 UTC 导致的跨日偏差，仅新代码使用） ---------- */
  const ymd=d=>{const z=d||new Date();return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};
  const parseYmd=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?new Date(+m[1],+m[2]-1,+m[3]):null};
  const addDays=(s,n)=>{const d=parseYmd(s)||new Date();d.setDate(d.getDate()+n);return ymd(d)};
  const TODAY=()=>ymd();
  const weekStart=s=>{const d=parseYmd(s||TODAY())||new Date();const w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return ymd(d)};
  const weekEnd=s=>addDays(weekStart(s),6);
  const monthStart=s=>(s||TODAY()).slice(0,7)+'-01';
  const cnDate=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${+m[2]}月${+m[3]}日`:esc(s||'')};
  const weekLabel=s=>{const a=weekStart(s),b=weekEnd(s);const y=a.slice(0,4),n=Math.ceil(((parseYmd(a)-new Date(+y,0,1))/864e5+new Date(+y,0,1).getDay()+1)/7);return `${y} 年第 ${n} 周（${cnDate(a)} ~ ${cnDate(b)}）`};
  const DOW=['周日','周一','周二','周三','周四','周五','周六'];
  const dow=s=>{const d=parseYmd(s);return d?DOW[d.getDay()]:''};

  /* ---------- 新数据集合（幂等、不落盘直到真正保存） ---------- */
  const COLLECTIONS={
    materials:[],            // 每日素材（L3 起停止写入，旧数据迁移到 records；保留空数组兼容旧库读取）
    materialArchive:[],      // L3 迁移前旧素材的归档快照，可回溯，不参与日常展示
    linkTemplates:[],        // 学习/工作/心得联动清单模板 {id,topic,learn,work,insight,builtin}
    dailyReports:[],         // 日报 {id,date,p1,p2,p3,source,updatedAt}
    weeklyReports:[],        // 周报 {id,ws,we,p1,p2,p3,achievements,issues,updatedAt}
    opLog:[],                // 全量操作历史 {id,at,source,action,entityType,entityId,before,after,summary,undone}
    recycleBin:[],           // 软删除 {id,type,data,deletedAt,source,reason}
    pilotItems:[],           // 试产准备事项
    materialReady:[],        // 物料齐套
    demands:[],              // 需求与订单
    retros:[],               // 项目复盘
    resumeVersions:[],       // 简历版本
    sops:[],                 // 工作方法与SOP
    wrongWords:[],           // 错词本
    aiConfigs:[],            // 大模型配置
    aiPrompts:[],            // AI提示词
    aiHistory:[],            // AI对话历史
    aiCallLogs:[],           // 模型调用与错误记录
    nlHistory:[],            // 自然语言指令历史
    insights:[],             // 工作心得（独立条目）
    studyRecords:[],         // 学习记录（独立条目）
    achievementCards:[],     // 成果卡（V2 既有集合，此处兜底确保存在）
    chatBatches:[],         // 群消息批次 {id,date,groupName,project,source,note,createdAt}
    chatMessages:[],        // 群消息条目 {id,batchId,time,sender,content,mentions[],attachmentIds[],ocrText,ocrStatus}
    chatJudgments:[]        // 研判候选 {id,messageId,batchId,type,todo|risk,fields,engine,status,note,updatedAt}
  };
  function ensure(){const d=db();for(const k in COLLECTIONS){if(!Array.isArray(d[k]))d[k]=clone(COLLECTIONS[k])}return d}

  /* ---------- L3 迁移：旧 materials 逐条迁入 records；旧素材归档可回溯；幂等可重复调用 ---------- */
  function matFingerprint(o){return [o.date||'',o.learn||'',o.work||o.done||'',o.insight||''].join('|')}
  function migrateMaterialsToRecords(){
    const d=ensure();
    if(!Array.isArray(d.materials)||!d.materials.length)return {migrated:0,archived:(d.materialArchive||[]).length};
    try{localStorage.setItem('pmc_pre_l3_backup',JSON.stringify(d))}catch{} // 迁前整库快照（独立键，覆盖保留最近一份）
    const existing=new Set((d.records||[]).map(r=>r._legacyId||matFingerprint(r)));
    const archive=Array.isArray(d.materialArchive)?clone(d.materialArchive):[];
    let n=0;
    d.materials.forEach(m=>{
      const fp=matFingerprint(m);
      const dup=existing.has(m.id)||existing.has(fp);
      if(!archive.some(a=>a.id===m.id))archive.push(clone(m));
      if(dup)return;
      const attIds=(m.attachments||[]).map(a=>a&&a.id).filter(Boolean);
      const firstLine=String(m.work||m.learn||m.insight||'').split(/[\n。；;]/)[0].trim();
      const title=firstLine.slice(0,40)||`${m.project||'未关联项目'} · ${m.date||''} 素材沉淀`;
      d.records.unshift({id:uid('R'),date:m.date||TODAY(),project:m.project||'',title,
        tags:[...(m.tags||[])],done:m.work||'',learn:m.learn||'',insight:m.insight||'',issue:'',
        attachmentIds:attIds,public:!!m.public,source:'L3迁移',_legacyId:m.id,
        createdAt:m.createdAt||new Date().toISOString(),updatedAt:m.updatedAt||new Date().toISOString()});
      existing.add(m.id);existing.add(fp);n++;
    });
    d.materialArchive=archive;
    d.materials=[];
    logOp({source:'L3迁移',action:'素材迁入记录',entityType:'工作记录',entityId:'',before:null,after:{migrated:n},summary:`迁移 ${n} 条旧素材到工作记录`});
    if(n>0)save();
    return {migrated:n,archived:archive.length};
  }

  /* ---------- 初始联动清单模板（5 主题 · 三段式；仅模板，绝不自动写入真实日报） ---------- */
  const SEED_TEMPLATES=[
    {topic:'A. 生产流程与工艺认知',learn:'学习从备料→SMT→组装→测试→包装的整机流程，理解每道工序的节拍与质检点。',work:'今天跟线核对了试产工单的实际工序流转，记录了 2 处与工艺文件不一致的地方。',insight:'工艺文件是计划排程的依据；现场节拍与文件不一致时，计划要预留缓冲并推动文件更新。'},
    {topic:'B. PMC计划与生产协同',learn:'学习主生产计划(MPS)与物料需求计划(MRP)的联动逻辑，以及产销协调会的关键输入。',work:'根据订单变动重算了未来两周排产，与生产、采购确认了可执行的齐套节点。',insight:'计划的价值不在表本身，而在把变更同步到所有相关方并留下可追溯的确认记录。'},
    {topic:'C. 新品NPI管理',learn:'学习 NPI 各阶段（EVT/DVT/PVT/MP）的 gate 评审要素与准入准出标准。',work:'跟进 CX 系列新品 EVT 试产，汇总研发测试排期与样品缺口，输出进度跟踪表。',insight:'新品进度风险多来自"未确认信息"；把待确认项单列并指定责任人与截止日，比笼统写"延期"更有用。'},
    {topic:'D. 物料与供应链管理',learn:'学习 BOM 层级、齐套率计算、安全库存与采购提前期的设置方法。',work:'核对新品 BOM 136 项物料齐套情况，定位 2 项缺料并推动采购给出到料承诺。',insight:'齐套检查要区分"未下单/在途/已到未检"，不同状态对应完全不同的跟催动作。'},
    {topic:'E. 数据分析与Excel',learn:'学习用数据透视表与 SUMIFS/COUNTIFS 做多维统计，以及条件格式做风险预警。',work:'把本周记录按项目、状态汇总成透视表，对逾期节点自动标红并生成周报数据源。',insight:'先定义统计口径再建表；口径不清的报表会让人反复返工，甚至得出相反结论。'}
  ];
  function seedTemplates(){
    const d=ensure();
    if(d.linkTemplates.length)return;
    /* 仅内存种子：不主动写库、不弹提示，避免启动时覆盖用户数据；
       用户首次保存素材/模板时才随业务数据一起落盘。 */
    d.linkTemplates=SEED_TEMPLATES.map((t,i)=>({id:'LT_'+(i+1),...t,builtin:true,createdAt:new Date().toISOString()}));
  }

  /* ---------- 操作历史 / 撤销 ---------- */
  /* 体积治理：单条上限 200 条、总载荷约 700KB，超限丢弃最旧记录（撤销仅对保留区有效） */
  const OP_MAX=200, OP_BYTES=700*1024, LS_SOFT=4.2*1024*1024;
  function sizeOf(o){try{return JSON.stringify(o).length}catch(e){return 0}}
  function pruneLog(){
    const d=ensure();if(!Array.isArray(d.opLog))return;
    let total=0;for(const o of d.opLog)total+=(o.sz||0);
    while(d.opLog.length>OP_MAX||total>OP_BYTES){
      const x=d.opLog.pop();if(!x)break;total-=Math.min(total,x.sz||0);
    }
  }
  /* 存储用量与“接近配额”检测（每 3 秒最多序列化一次，避免频繁开销） */
  let lastMeasure=0;
  function storageStats(){
    let ls=0;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);ls+=(localStorage.getItem(k)||'').length+(k||'').length}}
    catch(e){}
    const d=ensure(),ops=d.opLog||[];
    return {localStorageChars:ls,opCount:ops.length,opChars:ops.reduce((a,o)=>a+(o.sz||0),0),
      recycle:d.recycleBin.length,attachments:d.attachments.length,records:d.records.length,
      nearLimit:ls>LS_SOFT};
  }
  function trimOps(keep=40){
    const d=ensure();const before=d.opLog.length;
    d.opLog=d.opLog.slice(0,Math.max(0,keep));
    save();return {ok:true,removed:before-d.opLog.length,msg:'已精简 '+(before-d.opLog.length)+' 条历史操作记录'};
  }
  function logOp(o){
    const d=ensure();
    const rec={id:uid('OP'),at:new Date().toISOString(),source:o.source||'v22',action:o.action||'修改',
      entityType:o.entityType||'',entityId:o.entityId||'',before:o.before===undefined?null:clone(o.before),
      after:o.after===undefined?null:clone(o.after),summary:o.summary||'',undone:false,extra:o.extra||null};
    rec.sz=sizeOf(rec);
    d.opLog.unshift(rec);
    pruneLog();
    return rec;
  }
  const ARRAY_OF={
    '工作记录':'records','记录':'records','素材':'records','项目':'projects','节点':'milestones','里程碑':'milestones',
    '计划':'plans','成果卡':'achievementCards','词汇':'vocab','词汇本':'vocab','投递':'applications','面试':'interviews',
    '附件':'attachments','关联':'v21Links','模板':'linkTemplates','日报':'dailyReports','周报':'weeklyReports',
    '试产事项':'pilotItems','齐套项':'materialReady','需求':'demands','复盘':'retros','简历版本':'resumeVersions',
    'SOP':'sops','错词':'wrongWords','心得':'insights','学习记录':'studyRecords','模型':'aiConfigs','提示词':'aiPrompts',
    '变更':'changes','技能':'skills','标签':'tags','文章':'essays','口语':'speaking','问题':'questions','回顾':'reviews'
  };
  function arrOf(type){const k=ARRAY_OF[type]||type;return ensure()[k]||null}
  function undoById(opId){
    const d=ensure(),op=d.opLog.find(x=>x.id===opId);
    if(!op)return {ok:false,msg:'找不到该操作记录'};
    if(op.undone)return {ok:false,msg:'该操作已撤销'};
    const arr=arrOf(op.entityType);
    if(!arr)return {ok:false,msg:'不支持撤销的对象类型：'+op.entityType};
    const idx=arr.findIndex(x=>x.id===op.entityId);
    if(op.before===null){ // 原本是新增 → 删除该对象
      if(idx<0)return {ok:false,msg:'对象已不存在，可能已被删除'};
      arr.splice(idx,1);
    }else if(idx>=0){Object.keys(arr[idx]).forEach(k=>delete arr[idx][k]);Object.assign(arr[idx],clone(op.before))}
    else arr.unshift(clone(op.before));
    op.undone=true;
    logOp({source:'撤销',action:'撤销：'+op.action,entityType:op.entityType,entityId:op.entityId,
      after:op.before,summary:'撤销操作 '+op.id});
    save();return {ok:true,msg:'已撤销：'+op.summary};
  }
  function undoLast(){
    const d=ensure(),op=d.opLog.find(x=>!x.undone&&x.source!=='撤销');
    if(!op)return {ok:false,msg:'没有可撤销的操作'};
    return undoById(op.id);
  }

  /* ---------- 软删除回收站 ---------- */
  function softDelete(type,idv,reason=''){
    const arr=arrOf(type);if(!arr)return {ok:false,msg:'未知对象类型'};
    const i=arr.findIndex(x=>x.id===idv);if(i<0)return {ok:false,msg:'对象不存在'};
    const data=clone(arr[i]);arr.splice(i,1);
    ensure().recycleBin.unshift({id:uid('RB'),type,entityType:type,data,deletedAt:new Date().toISOString(),source:reason||'用户删除',reason});
    logOp({source:reason||'软删除',action:'软删除',entityType:type,entityId:idv,before:data,after:null,summary:`软删除 ${type} ${data.title||data.name||idv}`});
    save();return {ok:true,msg:'已移入回收站（可恢复）',binId:ensure().recycleBin[0].id,data};
  }
  function restoreBin(binId){
    const d=ensure(),i=d.recycleBin.findIndex(x=>x.id===binId);if(i<0)return {ok:false,msg:'回收站条目不存在'};
    const item=d.recycleBin[i],arr=arrOf(item.type);if(!arr)return {ok:false,msg:'未知对象类型'};
    arr.unshift(clone(item.data));d.recycleBin.splice(i,1);
    logOp({source:'回收站',action:'恢复',entityType:item.type,entityId:item.data.id,before:null,after:item.data,summary:'从回收站恢复 '+(item.data.title||item.data.name||item.data.id)});
    save();return {ok:true,msg:'已恢复到原模块'};
  }
  function purgeBin(binId){
    const d=ensure();d.recycleBin=d.recycleBin.filter(x=>x.id!==binId);save();return {ok:true,msg:'已永久删除'};
  }

  /* ---------- 附件库（IndexedDB，与 core 层同库同表） ---------- */
  const openIDB=()=>new Promise((res,rej)=>{const r=indexedDB.open('PMC_ERP_V2_Vault',1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('files'))r.result.createObjectStore('files',{keyPath:'id'})};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  const blob64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
  async function uploadFiles(fileList,meta={}){
    const out=[],vault=await openIDB();
    for(const f of fileList){
      const id=uid('AT'),b64=await blob64(f);
      await new Promise((res,rej)=>{const tx=vault.transaction('files','readwrite');tx.objectStore('files').put({id,name:f.name,type:f.type,size:f.size,blob:f});tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});
      const rec={id,name:f.name,type:f.type||f.name.split('.').pop(),size:f.size,project:meta.project||'',date:meta.date||TODAY(),public:false,createdAt:new Date().toISOString(),dataUrl:''};
      out.push(rec);ensure().attachments.unshift(rec);
    }
    save();return out;
  }
  async function getFile(id){
    try{const v=await openIDB();return await new Promise(res=>{const r=v.transaction('files','readonly').objectStore('files').get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null)})}catch{return null}
  }
  async function attachMetaCount(){
    try{const v=await openIDB();return await new Promise(res=>{const r=v.transaction('files','readonly').objectStore('files').getAll();r.onsuccess=()=>res(r.result.length);r.onerror=()=>res(-1)})}catch{return -1}
  }

  /* ============================================================
   * 真实文件导出：Word(.doc) / PDF(打印) / PPTX(OOXML zip) / MD / CSV / JSON
   * ============================================================ */
  function downloadBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000)}
  function dl(text,name,type){downloadBlob(new Blob([text],{type:(type||'text/plain')+';charset=utf-8'}),name)}
  const escHtml=s=>esc(s).replace(/\n/g,'<br>');
  function wordDoc(title,bodyHtml){
    const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>@page{size:A4;margin:2cm}body{font-family:"Microsoft YaHei",SimSun,sans-serif;font-size:11pt;line-height:1.7;color:#222}h1{font-size:18pt;color:#1d4ed8;border-bottom:2px solid #1d4ed8;padding-bottom:6px}h2{font-size:13pt;color:#0f172a;margin-top:18px}h3{font-size:11.5pt}p{margin:6px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:6px;font-size:10pt}.muted{color:#64748b}</style></head><body>${bodyHtml}</body></html>`;
    dl('\ufeff'+html,title.replace(/[\\/:*?"<>|]/g,'_')+'.doc','application/msword');
    return true;
  }
  function printPDF(title,bodyHtml){
    const w=window.open('','_blank');if(!w)return false;
    w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:18mm}body{font-family:"Microsoft YaHei",sans-serif;font-size:11pt;line-height:1.7;color:#222}h1{font-size:18pt;color:#1d4ed8}h2{font-size:13pt;margin-top:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:6px}p{margin:6px 0}</style></head><body>${bodyHtml}<script>setTimeout(()=>window.print(),350)<\/script></body></html>`);
    w.document.close();return true;
  }
  /* --- 最小 ZIP（stored）--- */
  const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRCT[(c^u8[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
  function zipStore(files){
    const enc=new TextEncoder(),locals=[],centrals=[];let off=0;
    const u16=n=>[n&255,(n>>8)&255],u32=n=>[n&255,(n>>8)&255,(n>>16)&255,(n>>>24)&255];
    for(const f of files){
      const name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,c=crc32(data);
      const lh=[].concat([0x50,0x4b,0x03,0x04],u16(20),u16(0),u16(0),u16(0),u16(0),u32(c),u32(data.length),u32(data.length),u16(name.length),u16(0),[...name],[...data]);
      locals.push(new Uint8Array(lh));
      const ch=[].concat([0x50,0x4b,0x01,0x02],u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(c),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off),[...name]);
      centrals.push(new Uint8Array(ch));off+=lh.length;
    }
    const cSize=centrals.reduce((a,b)=>a+b.length,0);
    const eocd=new Uint8Array([].concat([0x50,0x4b,0x05,0x06],u16(0),u16(0),u16(files.length),u16(files.length),u32(cSize),u32(off),u16(0)));
    return new Blob([...locals,...centrals,eocd],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  }
  function pptxXmlEsc(s){return esc(s).replace(/\r/g,'')}
  function pptxSlide(title,lines){
    const tx=(x,y,w,h,text,sz,bold)=>`<p:sp><p:nvSpPr><p:cNvPr id="${Math.floor(Math.random()*9000)+100}" name="tb"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p>${text.split('\n').map((ln,i)=>`${i?'<a:br/>':''}<a:r><a:rPr lang="zh-CN" sz="${sz}" b="${bold?1:0}" dirty="0"><a:solidFill><a:srgbClr val="${bold?'1D4ED8':'1E293B'}"/></a:solidFill></a:rPr><a:t>${pptxXmlEsc(ln)}</a:t></a:r>`).join('')}</a:p></p:txBody></p:sp>`;
    let body='';let y=1250000;
    for(const l of lines){const t=String(l).replace(/^[-•]\s*/,'');body+=tx(700000,y,10600000,420000,t,1400,false);y+=460000}
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${tx(700000,400000,10600000,700000,title,2600,true)}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
  function exportPPTX(fileName,sections){
    // sections: [{title, lines:[]}]
    const n=sections.length,enc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const files=[];
    files.push({name:'[Content_Types].xml',data:enc+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${sections.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`});
    files.push({name:'_rels/.rels',data:enc+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`});
    files.push({name:'docProps/core.xml',data:enc+`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${pptxXmlEsc(fileName)}</dc:title><dc:creator>PMC个人智能工作台 V2.2</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created></cp:coreProperties>`});
    files.push({name:'docProps/app.xml',data:enc+`<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>PMC Workbench V2.2</Application><Slides>${n}</Slides></Properties>`});
    files.push({name:'ppt/presentation.xml',data:enc+`<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sections.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${2+i}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/></p:presentation>`});
    files.push({name:'ppt/_rels/presentation.xml.rels',data:enc+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId${n+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>${sections.map((_,i)=>`<Relationship Id="rId${2+i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i+1}.xml"/>`).join('')}</Relationships>`});
    const theme=enc+`<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PMC"><a:themeElements><a:clrScheme name="PMC"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="2563EB"/></a:accent1><a:accent2><a:srgbClr val="7C3AED"/></a:accent2><a:accent3><a:srgbClr val="059669"/></a:accent3><a:accent4><a:srgbClr val="EA580C"/></a:accent4><a:accent5><a:srgbClr val="0891B2"/></a:accent5><a:accent6><a:srgbClr val="DC2626"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="PMC"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="PMC"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    files.push({name:'ppt/theme/theme1.xml',data:theme});
    const layout=enc+`<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
    files.push({name:'ppt/slideLayouts/slideLayout1.xml',data:layout});
    files.push({name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:enc+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`});
    const master=enc+`<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
    files.push({name:'ppt/slideMasters/slideMaster1.xml',data:master});
    files.push({name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:enc+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`});
    sections.forEach((s,i)=>{
      files.push({name:`ppt/slides/slide${i+1}.xml`,data:pptxSlide(s.title,(s.lines||[]).slice(0,11))});
      files.push({name:`ppt/slides/_rels/slide${i+1}.xml.rels`,data:enc+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`});
    });
    downloadBlob(zipStore(files),fileName.replace(/[\\/:*?"<>|]/g,'_')+'.pptx');
    return true;
  }
  function exportCSV(name,headers,rows){
    const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    dl('\ufeff'+[headers.map(q).join(','),...rows.map(r=>r.map(q).join(','))].join('\r\n'),name+'.csv','text/csv');
  }

  /* ---------- 动作扩展注册（供后续阶段挂载，不改 core 的 switch） ---------- */
  window.V22_HANDLERS=window.V22_HANDLERS||{};
  const on=(a,fn)=>{window.V22_HANDLERS[a]=fn};
  /* 维护动作：精简操作历史（不动业务数据，二次确认） */
  on('v22-trim-ops',()=>{
    if(!confirm('精简操作历史？只保留最近 40 条，更早的记录将无法撤销（业务数据与回收站不受影响）。'))return;
    const r=trimOps(40);toast(r.msg);renderMain();
  });

  window.PMCSTORE={ensure,seedTemplates,uid,clone,db,save,persist,renderApp,renderMain,toast,esc,
    ymd,parseYmd,addDays,TODAY,weekStart,weekEnd,monthStart,cnDate,weekLabel,dow,
    logOp,undoById,undoLast,arrOf,softDelete,restoreBin,purgeBin,openIDB,uploadFiles,getFile,attachMetaCount,storageStats,trimOps,
    migrateMaterialsToRecords,
    dl,downloadBlob,wordDoc,printPDF,exportPPTX,exportCSV,zipStore,escHtml,on,SEED_TEMPLATES,ARRAY_OF};
  ensure();seedTemplates();migrateMaterialsToRecords();
})();
