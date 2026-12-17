/* ============================================================
 * PMC 个人智能工作台 V2.2 · 核心层 (v22-core.js)
 * 1) V2.1 功能层移植并真实生效：关联中心 / 快照恢复 / 完整备份 /
 *    一致性检查（原 v21-addon.js 在 V2.1 发行版中从未运行，见 PROJECT_AUDIT.md）
 * 2) V22ACTION：v22- 与 v21- 前缀动作分发；未知动作回落到 V1 action()
 * 3) 带格式校验的备份导入（修复审计发现 C）
 * 依赖：app.js → v22-theme.js → v22-nav.js → v22-pages.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22;
  const I=window.PMCICONS||{};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone=x=>JSON.parse(JSON.stringify(x));
  const db=()=>C().db();
  const save=()=>C().save();
  const renderApp=()=>N().renderApp();
  const toast=m=>C().toast(m);
  const download=(t,n,ty)=>C().download(t,n,ty);
  const $=s=>document.querySelector(s);

  /* ---------- 数据结构保证（不落盘，避免无谓写库） ---------- */
  (function ensure(){const d=db();d.v21Links=d.v21Links||[];d.snapshots=d.snapshots||[];d.attachments=d.attachments||[];d.achievementCards=d.achievementCards||[]})();

  /* ---------- 增强 V2.1 快照：记录修改前后完整内容，可恢复 ---------- */
  function V22Snap(type,record,act){
    C().snap(type,record,act);
    try{const s=db().snapshots[0];if(s){s.after=clone(record);s.entityType=type;s.restorable=!!(record&&record.id);s.id=record?.id}}catch{}
  }

  /* ---------- 附件库（P4.6-A：统一走 PMCFS，已并入 PMC_SHARE/files 主库） ---------- */
  const FS=()=>window.PMCFS;
  const blob64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
  const dataURLBlob=url=>{const [h,data]=url.split(',');const mime=(h.match(/:(.*?);/)||[])[1]||'application/octet-stream';
    const bin=atob(data),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);return new Blob([arr],{type:mime})};

  /* ---------- 完整备份（v3：业务白名单 + 附件本体；AI 对话/提示词/日志默认排除） ---------- */
  const SVC=()=>window.PMCAISVC;
  function exportSel(){
    const nodes=[...document.querySelectorAll('[data-expcat]')];
    if(!nodes.length)return null;                       /* 页面未渲染勾选框时按全部业务类别 */
    return nodes.filter(x=>x.checked).map(x=>x.dataset.expcat);
  }
  async function fullBackup(){
    const S=SVC();
    if(!S){toast('智能服务层未加载，已取消导出');return}
    try{
      const plan=S.backup.exportPlan({scope:'full',groups:exportSel()});
      try{
        const all=await FS().getAll();
        const files=[];for(const f of all){
          if(String(f.id||'').indexOf('SNAP:')===0)continue;   /* 快照附件本体不重复导出 */
          files.push({id:f.id,name:f.name,type:f.type,size:f.size,data:await blob64(f.blob)});
        }
        plan.payload.files=files;
        plan.payload.filesCount=files.length;
        download(JSON.stringify(plan.payload),plan.fileName,'application/json');
        localStorage.setItem('pmc_v22_lastbackup',new Date().toISOString());
        toast('完整备份已导出：业务数据 '+(plan.summary.groups.reduce((a,g)=>a+g.count,0))+' 条 + 附件 '+files.length+' 个（不含 AI 对话正文/提示词/日志/Key）');
      }catch(e){toast('附件编码失败：'+e.message)}
    }catch(e){toast('备份失败：'+e.message)}
  }

  /* ---------- 旧版兼容包（回退用）：格式与 v4.5 导出的 v3 备份完全一致 ---------- */
  async function legacyPack(){
    const S=SVC();
    if(!S){toast('智能服务层未加载，已取消导出');return}
    try{
      const plan=S.backup.exportPlan({scope:'full'});   /* 回退包必须全量：不吃页面勾选，避免漏集合导致旧版打不开 */
      const all=await FS().getAll();
      const files=[];
      for(const f of all){
        if(String(f.id||'').indexOf('SNAP:')===0)continue;
        files.push({id:f.id,name:f.name,type:f.type,size:f.size,data:await blob64(f.blob)});
      }
      const p=plan.payload;
      p.files=files;p.filesCount=files.length;
      /* 兼容自检：旧版 planImport 只认这些硬性形状，不满足就不导出，避免"生成了但旧版打不开" */
      const dbj=p.db||{},arrKeys=Object.keys(dbj).filter(k=>Array.isArray(dbj[k])),bad=[];
      if(p.schema!=='PMC_ERP_V22_FULL')bad.push('schema');
      if(Number(p.version)!==3)bad.push('version=3');
      if(arrKeys.length<2)bad.push('业务集合');
      if(files.some(f=>!f.id||!f.name||typeof f.data!=='string'||f.data.indexOf('data:')!==0))bad.push('附件字段');
      if(bad.length){toast('旧版兼容包自检未通过（'+bad.join(' / ')+'），已取消导出');return}
      const fileName=String(plan.fileName||'pmc-backup.json').replace(/\.json$/i,'')+'-旧版兼容-v4.5.json';
      download(JSON.stringify(p),fileName,'application/json');
      localStorage.setItem('pmc_v22_lastbackup',new Date().toISOString());
      toast('旧版兼容包已导出：业务集合 '+arrKeys.length+' 个 / 附件 '+files.length+' 个，可在 v4.5 及更早版本直接导入');
    }catch(e){toast('旧版兼容包生成失败：'+e.message)}
  }

  /* ---------- 带格式校验的导入（v3 分类恢复 / v2.2 兼容 + 原子保护） ---------- */
  const KNOWN=['records','projects','milestones','changes','reviews','skills','plans','applications','interviews','questions','vocab','essays','speaking','attachments','tags','snapshots','templates','achievementCards','v21Links','version','chatBatches','chatMessages','chatJudgments','materials','materialArchive','dailyReports','weeklyReports','pilotItems','materialReady','demands','retros','resumeVersions','sops','insights','opLog','recycleBin','aiPrompts','aiHistory','aiCallLogs','standards'];
  function importJSON(){
    const i=document.createElement('input');i.type='file';i.accept='.json,application/json';
    i.onchange=()=>{const f=i.files[0];if(!f)return;const r=new FileReader();
      r.onload=()=>{
        let x=null;
        try{x=JSON.parse(r.result)}catch(e){toast('备份文件无效：不是合法 JSON');return}
        const S=SVC();
        if(!S){toast('智能服务层未加载，已取消导入');return}
        const plan=S.backup.planImport(x);
        if(!plan.ok){toast('备份文件无效：'+plan.error);return}
        importDialog(x,plan);
      };
      r.onerror=()=>toast('文件读取失败');
      r.readAsText(f)};
    i.click();
  }
  function importDialog(x,plan){
    const S=SVC();
    if(plan.kind==='ai-assets'){
      const ps=(x.aiAssets&&x.aiAssets.prompts)||[];
      const html=`${S.backup.importSummaryHTML(plan)}
        <div style="margin:8px 0"><b>选择要合并的 AI 资产</b></div>
        ${ps.length?ps.map(p=>`<label class="ctxitem"><input type="checkbox" data-imppr value="${esc(p.id||p.key||'')}"><span><em>${esc(p.builtin?'内置':'自定义')}</em>${esc(p.name||p.id||'')}</span></label>`).join(''):'<div class="muted">文件内没有自定义提示词</div>'}
        <label class="ctxitem"><input type="checkbox" data-impstd><span><em>标准</em>自定义写作标准</span></label>
        ${(x.aiChat||[]).length?`<label class="ctxitem"><input type="checkbox" data-impchat><span><em>对话</em>历史 AI 对话正文 ${x.aiChat.length} 条（默认不导入）</span></label>`:''}
        <div class="toolbar"><button class="primary" id="imp-ok">确认合并（不覆盖业务数据）</button><button id="imp-cancel">取消</button></div>`;
      const m=C().modal({title:'导入 AI 资产',html});
      m.querySelector('#imp-cancel').onclick=()=>m.remove();
      m.querySelector('#imp-ok').onclick=async()=>{
        const prompts=[...m.querySelectorAll('[data-imppr]:checked')].map(e=>e.value);
        const includeStandards=!!m.querySelector('[data-impstd]')&&m.querySelector('[data-impstd]').checked;
        const includeChat=!!m.querySelector('[data-impchat]')&&m.querySelector('[data-impchat]').checked;
        m.remove();
        const r=await S.backup.applyImport(x,{prompts,includeStandards,includeChat});
        toast(r.ok?r.message:('导入失败：'+r.message));
        if(r.ok)renderApp();
      };
      return;
    }
    const groups=plan.groups.filter(g=>g.inFile);
    const html=`${S.backup.importSummaryHTML(plan)}
      <div class="muted" style="margin:8px 0">选择要恢复的业务类别（未勾选的类别逐集合保持原值，不会被覆盖）：</div>
      ${groups.map(g=>`<label class="ctxitem"><input type="checkbox" data-impcat value="${esc(g.id)}" checked><span><em>${esc(g.label)}</em>${g.count} 条</span></label>`).join('')}
      ${(plan.ai.legacyPrompts||plan.ai.prompts||plan.ai.chat)?`<div style="margin:8px 0"><b>AI 资产（默认不恢复）</b></div>
      ${ (plan.kind==='v3'?plan.ai.prompts:plan.ai.legacyPrompts)?`<label class="ctxitem"><input type="checkbox" data-imppr-all><span><em>提示词</em>自定义提示词 ${plan.kind==='v3'?plan.ai.prompts:plan.ai.legacyPrompts} 条（合并，不覆盖业务）</span></label>`:''}
      ${plan.ai.chat?`<label class="ctxitem"><input type="checkbox" data-impchat><span><em>对话</em>历史 AI 对话正文 ${plan.ai.chat} 条（可能含私密内容，默认不导入）</span></label>`:''}`:''}
      <div class="notice warn">导入前会自动生成「导入前快照」，并<b>完整暂存本机现有附件本体</b>（不是摘要/文件名），可在版本历史一键回退。若本地空间不足或快照写入校验不通过，会直接取消导入，业务数据与附件均不改变。</div>
      <div class="toolbar"><button class="primary" id="imp-ok">确认导入</button><button id="imp-cancel">取消</button></div>`;
    const m=C().modal({title:'导入备份（分类恢复）',html});
    m.querySelector('#imp-cancel').onclick=()=>m.remove();
    m.querySelector('#imp-ok').onclick=async()=>{
      const sel={groups:[...m.querySelectorAll('[data-impcat]:checked')].map(e=>e.value),
        aiPrompts:!!(m.querySelector('[data-imppr-all]')&&m.querySelector('[data-imppr-all]').checked)};
      const includeChat=!!(m.querySelector('[data-impchat]')&&m.querySelector('[data-impchat]').checked);
      if(!sel.groups.length&&!sel.aiPrompts&&!includeChat){toast('至少勾选一个类别');return}
      if(!confirm('确认按所选类别恢复？未勾选的类别不会被覆盖；恢复前会自动生成快照。'))return;
      m.remove();
      toast('正在恢复…（先暂存附件，失败会自动回滚）');
      try{
        const r=await S.backup.applyImport(x,sel);
        toast(r.ok?r.message:('导入失败：'+r.message));
        if(r.ok)renderApp();
      }catch(e){toast('导入失败，已保持原数据：'+e.message)}
    };
  }
  /* 从「导入前快照」回退：业务数据 + 附件本体一起回退；校验不通过不执行任何写入 */
  async function restoreImportSnapshot(idv){
    const S=SVC();
    if(!S){toast('智能服务层未加载，已取消回退');return}
    const s=(db().snapshots||[]).find(x=>x&&x.id===idv);
    if(!s){toast('找不到该快照（可能已被清理）');return}
    const files=s.filesIncluded?` + 附件本体 ${s.fileCount||(s.beforeFull&&s.beforeFull.files||[]).length} 个`:'（该快照不含附件，附件不会改变）';
    const ask=`回退到「${s.date||''}」的导入前状态？当前业务数据${files}会被替换；校验不通过会自动中止，不做任何写入。`;
    if(!confirm(ask))return;
    toast('正在校验快照完整性并回退…');
    try{
      const r=await S.backup.restoreBeforeSnapshot(idv);
      toast(r.ok?r.message:('回退失败：'+r.message));
      if(r.ok)renderApp();
    }catch(e){toast('回退失败，当前数据未改变：'+e.message)}
  }

  /* ---------- 一致性检查 ---------- */
  async function integrityCheck(){
    const d=db();const issues=[];
    const arrays=['records','projects','milestones','changes','reviews','skills','plans','applications','interviews','questions','vocab','essays','speaking','attachments','snapshots','achievementCards','v21Links'];
    for(const a of arrays){if(!Array.isArray(d[a]))issues.push(`${a}: 缺少或非数组`);
      else{const ids=d[a].map(x=>x.id).filter(Boolean);if(new Set(ids).size!==ids.length)issues.push(`${a}: ID重复`)}}
    const idsByType={'项目':d.projects,'工作记录':d.records,'节点':d.milestones,'变更':d.changes,'附件':d.attachments,'成果卡':d.achievementCards};
    for(const l of d.v21Links){for(const [t,id] of [[l.fromType,l.fromId],[l.toType,l.toId]])
      if(idsByType[t]&&!idsByType[t].some(x=>x.id===id))issues.push(`关联 ${l.id}: ${t} ${id} 不存在`)}
    try{
      const all=await FS().getAll();
      const present=new Set(all.map(x=>x.id));
      d.attachments.forEach(x=>{if(!present.has(x.id))issues.push(`附件 ${x.name||x.id}: 文件本体缺失`)});
      show(issues);
    }catch(e){issues.push('附件库不可用，附件本体未检查');show(issues)}
    function show(a){const msg=a.length?`发现 ${a.length} 项：\n\n`+a.slice(0,80).join('\n'):'检查通过：未发现重复ID或已登记关联的孤儿对象。';
      C().modal({title:'数据一致性检查',html:`<pre style="white-space:pre-wrap;font:inherit">${esc(msg)}</pre>`});
      d.v21LastCheck={date:new Date().toISOString(),issues:a};save()}
  }

  /* ---------- 快照恢复 ---------- */
  function restoreSnapshot(i){
    const s=db().snapshots[+i];if(!s)return;
    if(!s.after||!s.after.id){toast('此旧快照没有可恢复的完整内容');return}
    if(!confirm('恢复快照将把对象替换为快照内容（并新产生一条恢复历史，不删除历史）。继续？'))return;
    const maps={'项目':'projects','工作单据':'records','工作记录':'records','节点':'milestones','变更':'changes','复盘':'reviews','成果卡':'achievementCards','附件':'attachments','关联':'v21Links','词汇':'vocab'};
    const arr=db()[maps[s.type]||s.entityType];
    if(!arr){toast('暂不支持此对象类型恢复');return}
    const cur=arr.find(x=>x.id===s.id);
    if(cur){const before=clone(cur);Object.assign(cur,clone(s.after));V22Snap(s.type,cur,'从历史恢复')}
    else arr.unshift(clone(s.after));
    save();renderApp();toast('已恢复快照');
  }

  /* ============================================================
   * 页面：关联中心 / 完整备份与测试 / 历史快照（覆盖 V1 历史页）
   * ============================================================ */
  const head=(t,s)=>C().head(t,s);
  const RP=(id,group,title,render)=>N().registerPage(id,{group,title,render});
  RP('v21backup','数据中心 · 备份','完整备份与数据检查',()=>{
    const S=SVC();
    const gs=S?S.backup.groupStats():[];
    const ai=S?S.backup.aiStats():{prompts:[],customPrompts:0,chat:0,logs:0};
    const totalBiz=gs.reduce((a,g)=>a+g.count,0);
    return `${head('完整备份与数据检查','业务数据 + 附件本体一并导出；AI 对话/提示词/日志/Key 默认不进备份')}
    <div class="grid2">
    <div class="card"><h3 class="sectiontitle">${I.download||''} 导出（分类）</h3>
    <p class="muted">先勾选要导出的类别：<b>当前共 ${totalBiz} 条业务数据</b>。完整备份含附件本体（Base64），文件可能较大。</p>
    <div class="ctxwrap">${gs.map(g=>`<label class="ctxitem"><input type="checkbox" data-expcat value="${esc(g.id)}" checked><span><em>${esc(g.label)}</em>${g.count} 条${g.risk?' · '+esc(g.risk):''}</span></label>`).join('')}</div>
    <div class="notice warn">${esc(S?S.backup.riskText('biz'):'')}<br>附件本体只在「完整备份」中携带；业务 JSON 不含附件、不含 AI 对话正文、不含自定义提示词。</div>
    <div class="toolbar"><button class="primary" data-action="v21-full-backup">导出完整备份（业务+附件）</button>
    <button data-action="v22-export-json">导出业务数据 JSON（不含附件）</button>
    <button data-action="v22-legacy-pack">生成旧版兼容包（回退用）</button></div>
    <p class="muted">旧版兼容包与 v4.5 的 v3 备份格式完全相同，用于新版出问题时退回旧版导入；<b>始终导出全部业务集合</b>（不受上面勾选影响），导出前会自检 schema / version / 业务集合 / 附件字段，不达标直接取消。</p>
    <ul class="muted" style="margin:8px 0 0;line-height:1.7">
    <li>完整 JSON：勾选的业务集合 + 附件本体（Base64），可完整恢复。</li>
    <li>业务数据 JSON：勾选的业务集合，<b>不含附件二进制本体</b>；附件请用完整备份恢复。</li>
    <li>CSV：仅记录 / 词汇表格数据，用于分析或交换，<b>不等同完整系统备份</b>。</li></ul></div>

    <div class="card"><h3 class="sectiontitle">${I.lock||''} AI 资产（独立导出）</h3>
    <p class="muted">内置提示词不导出（可用内置模板恢复）；只有你勾选的自定义提示词会写入 <b>aiAssets.prompts</b>。默认不导出对话正文、不导出调用日志、不含 API Key。</p>
    ${ai.prompts.length?`<div class="ctxwrap">${ai.prompts.map(p=>`<label class="ctxitem"><input type="checkbox" data-expai value="${esc(p.id||'')}"><span><em>自定义</em>${esc(p.name||p.id||'')}</span></label>`).join('')}</div>`
      :'<div class="empty"><b>暂无自定义提示词</b><span>内置提示词不会导出，自定义的才会出现在这里。</span></div>'}
    <div class="toolbar"><label class="muted"><input type="checkbox" id="ai-exp-std"> 含自定义写作标准</label>
      <label class="muted"><input type="checkbox" id="ai-exp-chat"> 含历史 AI 对话正文（默认关）</label></div>
    <div class="notice">AI 对话正文 ${ai.chat} 条、调用日志 ${ai.logs} 条默认都不导出；导出后文件名会标注为「AI资产」。</div>
    <div class="toolbar"><button data-action="v22-export-ai">导出 AI 资产（仅勾选项）</button></div></div>

    <div class="card"><h3 class="sectiontitle">${I.upload||''} 导入（分类恢复 + 原子保护）</h3>
    <p class="muted">导入前展示文件内类别与条数；v3 备份按勾选类别恢复，未勾选类别逐集合保持原值；v2.2 旧备份兼容读取但不再无提示全量覆盖。</p>
    <div class="toolbar"><button class="primary" data-action="v21-full-restore">导入完整/业务/AI 资产备份</button><button data-action="v22-merge-import">合并导入（只追加）</button></div>
    <div class="notice warn">恢复前自动生成「导入前快照」：完整暂存现有附件本体（不是摘要），可一键完整回退；空间不足或校验失败会直接取消导入，不做破坏性写入。</div>
    <p class="muted">「合并导入」用于把外部表格拆出来的数据补进现有台账：先预览新增与跳过，确认后只追加，不覆盖已有条目。</p></div>

    <div class="card"><h3 class="sectiontitle">${I.search||''} 一致性检查</h3>
    <p class="muted">检查数组完整性、重复ID、关联孤儿与附件本体缺失；只报告，不自动修改。</p>
    <div class="toolbar"><button class="primary" data-action="v21-check">运行检查</button></div></div>
    <div class="card"><h3 class="sectiontitle">${I.clock||''} 建议备份节奏</h3><ul>
    <li>重要工作记录完成后 / 项目节点闭环时</li><li>成果卡公开前</li><li>每周至少一次</li></ul></div></div>`;
  });
  RP('history','系统设置 · 历史快照','版本历史与恢复',()=>{
    const d=db();
    return `${head('版本历史与恢复','导入前快照含完整附件本体（P0-1 起），校验通过才允许回退；旧快照仅保留摘要')}
    <div class="card">${d.snapshots.slice(0,100).map((s,i)=>{
      const canRoll=!!(s.beforeFull&&s.beforeFull.db)&&!s.bundleExpired;
      const btnText=s.filesIncluded?'回退业务+附件':'回退导入前';
      return `<div class="rowitem">
    <div><b>${esc(s.type)} · ${esc(s.action)}</b><div class="muted">${esc(s.date)} · ${esc(s.id||'无ID')} · ${esc(s.summary||'')}</div></div>
    ${canRoll?`<button class="small" data-action="v22-import-restore" data-id="${esc(s.id)}">${btnText}</button>`
      :(s.bundleExpired?badge('附件快照已清理，不可回退','warn')
      :(s.after&&s.id?`<button class="small" data-action="v21-restore-snapshot" data-id="${i}">恢复此快照</button>`:badge('仅摘要','warn')))}</div>`}).join('')||'<div class="empty"><b>暂无历史快照</b><span>每次保存、编辑、删除都会留一条摘要，做过一次操作就会出现在这里。</span></div>'}</div>
    <p class="muted">提示：V2.2 之后的编辑（经成果卡等 v22 流程）会产生可恢复快照；V1 时代旧快照只保留摘要，用于追溯。「回退业务+附件」会同时恢复业务数据与附件本体；附件本体只保留最近 5 个快照，更早的快照仍可回退业务数据，但附件需用备份文件恢复。</p>`;
  });

  /* ============================================================
   * V22ACTION 分发器
   * ============================================================ */
  window.V22ACTION=function(a,idv){
    const T=window.PMCT,ui=N().ui;
    switch(a){
      /* ---- 主题 ---- */
      case 'v22-theme-select':T.setId(idv);renderApp();toast('主题已切换：'+T.THEMES[idv].name);return;
      case 'v22-theme-custom':T.setCustom({primary:$('#tc-primary')?.value,bg:$('#tc-bg')?.value,text:$('#tc-text')?.value});renderApp();toast('自定义颜色已应用');return;
      case 'v22-theme-clearcustom':T.setCustom(null);renderApp();toast('已清除自定义颜色');return;
      case 'v22-theme-reset':T.reset();renderApp();toast('已恢复默认主题');return;
      /* ---- 档案 ---- */
      case 'v22-save-profile':{const p={name:$('#pf-name')?.value,role:$('#pf-role')?.value,city:$('#pf-city')?.value,tel:$('#pf-tel')?.value,email:$('#pf-email')?.value,summary:$('#pf-summary')?.value};
        localStorage.setItem('pmc_v22_profile',JSON.stringify(p));toast('个人档案已保存');return}
      /* ---- 成果卡公开切换（带快照） ---- */
      case 'v22-toggle-achv':{const x=db().achievementCards.find(y=>y.id===idv);if(!x)return;
        V22Snap('成果卡',x,'修改公开状态');x.public=!x.public;save();renderApp();toast('公开状态已更新');return}
      /* ---- 简历 ---- */
      case 'v22-print-resume':N().navigate('resume');setTimeout(()=>window.print(),400);return;
      /* ---- 导航设置 ---- */
      case 'v22-nav-savefav':{ui.fav=[...document.querySelectorAll('[data-favset]:checked')].map(el=>el.dataset.favset);
        N().persistUI();renderApp();toast('常用收藏已保存');return}
      case 'v22-nav-expandall':ui.closed=[];renderApp();toast('已展开全部菜单');return;
      case 'v22-nav-collapseall':ui.closed=N().NAVTREE.map(g=>g.id);renderApp();toast('已收起全部菜单');return;
      case 'v22-nav-clearrecents':ui.recents=[];N().persistUI();renderApp();toast('最近访问已清空');return;
      case 'v22-nav-reset':ui.closed=[];ui.fav=[];ui.recents=[];ui.sbCollapsed=false;N().persistUI();renderApp();toast('导航已恢复默认');return;
      /* ---- 首页布局（P1-1：开关 + 顺序，键与首页 LAYOUT_BLOCKS 一致） ---- */
      case 'v22-home-save':{const p={};document.querySelectorAll('[data-homeset]').forEach(el=>p[el.dataset.homeset]=el.checked?1:0);
        const ord=[...document.querySelectorAll('[data-homeord]')].map(el=>el.dataset.homeord).filter(Boolean);
        if(ord.length)p.order=ord;
        /* 个性化：称呼存进同一份偏好；周目标沿用 pmc_v23_week_goal（写数字，兼容旧 {goal:n} 读取） */
        const callEl=$('#homeCall'),goalEl=$('#homeWeekGoal');
        if(callEl)p.call=String(callEl.value||'').trim().slice(0,12);
        let goalMsg='';
        if(goalEl){const g=Math.max(1,Math.min(200,Math.round(Number(goalEl.value)||12)));
          localStorage.setItem('pmc_v23_week_goal',String(g));goalMsg='，周目标 '+g+' 条'}
        localStorage.setItem('pmc_v22_home',JSON.stringify(p));renderApp();toast('首页布局已保存'+goalMsg);return}
      case 'v22-home-move':{const raw=String(idv||''),bar=raw.lastIndexOf('|'),k=raw.slice(0,bar),dir=+(raw.slice(bar+1)||0);
        if(!k||!dir)return;
        const base=(window.PMC_HOME_ORDER||[]).slice();
        const pref=(()=>{try{const v=JSON.parse(localStorage.getItem('pmc_v22_home')||'{}');return (v&&typeof v==='object')?v:{}}catch(e){return{}}})();
        const ord=[];(Array.isArray(pref.order)?pref.order:[]).forEach(x=>{if(base.indexOf(x)>=0&&ord.indexOf(x)<0)ord.push(x)});
        base.forEach(x=>{if(ord.indexOf(x)<0)ord.push(x)});
        const i=ord.indexOf(k),j=i+dir;
        if(i<0||j<0||j>=ord.length)return;
        const tmp=ord[i];ord[i]=ord[j];ord[j]=tmp;
        pref.order=ord;localStorage.setItem('pmc_v22_home',JSON.stringify(pref));
        renderApp();toast(dir<0?'已上移':'已下移');return}
      case 'v22-home-reset':{localStorage.removeItem('pmc_v22_home');renderApp();toast('首页布局已恢复默认');return}
      /* ---- 备份策略 ---- */
      case 'v22-bk-save':{const v=Math.max(1,Math.min(60,+($('#bk-remind')?.value||7)));
        localStorage.setItem('pmc_v22_backupcfg',JSON.stringify({remind:v}));toast('备份策略已保存');renderApp();return}
      case 'v22-export-json':{const S=SVC();
        if(!S){toast('智能服务层未加载，已取消导出');return}
        try{
          const plan=S.backup.exportPlan({scope:'biz',groups:exportSel()});
          download(JSON.stringify(plan.payload,null,2),plan.fileName,'application/json');
          localStorage.setItem('pmc_v22_lastbackup',new Date().toISOString());
          toast('业务数据已导出：'+plan.summary.groups.reduce((a,g)=>a+g.count,0)+' 条（不含附件本体、不含 AI 对话正文/提示词/日志/Key）');
        }catch(e){toast('导出失败：'+e.message)}
        return}
      case 'v22-export-ai':{const S=SVC();
        if(!S){toast('智能服务层未加载，已取消导出');return}
        try{
          const prompts=[...document.querySelectorAll('[data-expai]:checked')].map(x=>x.value);
          const includeStandards=!!($('#ai-exp-std')&&$('#ai-exp-std').checked);
          const includeChat=!!($('#ai-exp-chat')&&$('#ai-exp-chat').checked);
          if(!prompts.length&&!includeStandards&&!includeChat){toast('请至少勾选 1 条自定义提示词（或勾选含标准/含对话）');return}
          const plan=S.backup.exportPlan({scope:'ai',prompts,includeStandards,includeChat});
          download(JSON.stringify(plan.payload,null,2),plan.fileName,'application/json');
          toast('AI 资产已导出：提示词 '+plan.summary.prompts+' 条、标准 '+plan.summary.standards+' 条'+(includeChat?'、对话正文 '+plan.summary.chat+' 条':'、不含对话正文')+'（不含 Key）');
        }catch(e){toast('导出失败：'+e.message)}
        return}
      case 'v22-import-restore':restoreImportSnapshot(idv);return;
      case 'v22-week-draft':{download(C().weekly(),'周报草稿_'+todayStr()+'.md','text/markdown');toast('周报草稿已导出');return}
      case 'v22-checkidb':{FS().getAll({includeSnapshots:true}).then(all=>{
        const real=(all||[]).filter(x=>String(x.id||'').indexOf('SNAP:')!==0);
        toast('附件库（PMC_SHARE/files）：'+real.length+' 个业务文件本体（另含 '+(all.length-real.length)+' 个快照副本）')
      }).catch(()=>toast('附件库不可用'));return}
      /* ---- V2.1 移植功能 ---- */
      case 'v21-restore-snapshot':restoreSnapshot(idv);return;
      case 'v21-full-backup':fullBackup();return;
      case 'v22-legacy-pack':legacyPack();return;
      case 'v21-full-restore':importJSON();return;
      case 'v21-check':integrityCheck();return;
      default:
        /* 阶段2~5 的新动作通过 PMCSTORE.on() 注册，无需修改本 switch */
        if(window.V22_HANDLERS&&window.V22_HANDLERS[a])return window.V22_HANDLERS[a](idv);
        C().action(a,idv);
    }
  };
  function todayStr(){return new Date().toISOString().slice(0,10)}

  /* ---------- 启动 ---------- */
  window.PMCBACKUP={export:fullBackup,import:importJSON};
  N().init();
})();
