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

  /* ---------- IndexedDB 附件库 ---------- */
  const openIDB=()=>new Promise((res,rej)=>{const r=indexedDB.open('PMC_ERP_V2_Vault',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  const blob64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
  const dataURLBlob=url=>{const [h,data]=url.split(',');const mime=(h.match(/:(.*?);/)||[])[1]||'application/octet-stream';
    const bin=atob(data),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);return new Blob([arr],{type:mime})};

  /* ---------- 完整备份（业务数据 + 附件本体 base64） ---------- */
  async function fullBackup(){
    try{
      const vault=await openIDB(),tx=vault.transaction('files','readonly'),req=tx.objectStore('files').getAll();
      req.onsuccess=async()=>{
        try{
          const files=[];for(const f of req.result)files.push({id:f.id,name:f.name,type:f.type,size:f.size,data:await blob64(f.blob)});
          const out={schema:'PMC_ERP_V22_FULL',version:2.2,exportedAt:new Date().toISOString(),db:clone(db()),files};
          download(JSON.stringify(out),'PMC工作台账V2.2完整备份.json','application/json');
          localStorage.setItem('pmc_v22_lastbackup',new Date().toISOString());
          toast('完整备份已导出');
        }catch(e){toast('附件编码失败：'+e.message)}
      };
    }catch(e){toast('备份失败：IndexedDB不可用')}
  }

  /* ---------- 带格式校验的导入（审计发现 C 修复） ---------- */
  const KNOWN=['records','projects','milestones','changes','reviews','skills','plans','applications','interviews','questions','vocab','essays','speaking','attachments','tags','snapshots','templates','achievementCards','v21Links','version','chatBatches','chatMessages','chatJudgments'];
  function importJSON(){
    const i=document.createElement('input');i.type='file';i.accept='.json,application/json';
    i.onchange=()=>{const f=i.files[0];if(!f)return;const r=new FileReader();
      r.onload=async()=>{
        try{
          const x=JSON.parse(r.result);
          const src=x.db&&x.schema?x.db:x;                    // 兼容裸备份与完整备份两种格式
          const knownArrs=['records','projects','milestones','changes','plans','applications','vocab'];
          const hit=knownArrs.filter(k=>Array.isArray(src[k])).length;
          if(hit<2)throw Error('不是本系统的备份文件（未识别出业务集合）');
          const unknown=Object.keys(src).filter(k=>!KNOWN.includes(k));
          const msg=`识别到业务数据：${knownArrs.join('、')} 等集合。\n`+
            (unknown.length?`⚠️ 发现 ${unknown.length} 个未知字段：${unknown.slice(0,8).join('、')}${unknown.length>8?'…':''}\n`:'')+
            (x.files?`包含 ${x.files.length} 个附件本体，将恢复到 IndexedDB。\n`:'')+
            '导入将覆盖当前本地数据，建议先导出备份。确定继续？';
          if(!confirm(msg))return;
          if(x.files){
            const v=await openIDB(),tx=v.transaction('files','readwrite');
            tx.objectStore('files').clear();
            for(const file of x.files)tx.objectStore('files').put({id:file.id,name:file.name,type:file.type,size:file.size,blob:dataURLBlob(file.data)});
            tx.oncomplete=()=>{C().setDb({...C().fresh(),...src});save();toast('完整备份恢复成功');renderApp()};
            tx.onerror=()=>toast('附件恢复失败（业务数据已恢复）');
          }else{
            C().setDb({...C().fresh(),...src});save();toast('备份导入成功');renderApp();
          }
        }catch(e){toast('备份文件无效：'+e.message)}};
      r.readAsText(f)};
    i.click();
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
      const v=await openIDB(),r=v.transaction('files','readonly').objectStore('files').getAll();
      r.onsuccess=()=>{const present=new Set(r.result.map(x=>x.id));
        d.attachments.forEach(x=>{if(!present.has(x.id))issues.push(`附件 ${x.name||x.id}: 文件本体缺失`)});
        show(issues)};
    }catch{issues.push('IndexedDB不可用，附件本体未检查');show(issues)}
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
  function autoCandidates(){
    const d=db();
    const all=[...d.records.map(x=>({type:'工作记录',title:x.title||x.id,project:x.project||x.projectId,id:x.id})),
      ...d.milestones.map(x=>({type:'节点',title:x.title||x.name||x.id,project:x.project||x.projectName,id:x.id})),
      ...d.changes.map(x=>({type:'变更',title:x.title||x.id,project:x.project||x.projectId,id:x.id})),
      ...d.attachments.map(x=>({type:'附件',title:x.name||x.id,project:x.project||x.projectId,id:x.id})),
      ...d.achievementCards.map(x=>({type:'成果卡',title:x.title||x.id,project:x.project||x.projectId,id:x.id}))];
    return all.filter(x=>x.project);
  }
  RP('v21links','数据中心 · 关联中心','关联中心',()=>{
    const d=db(),links=d.v21Links;
    return `${head('关联中心','将项目、工作记录、附件、成果卡和节点串联；关系独立存储，不改写原始资料')}
    <div class="toolbar"><button class="primary" data-action="v21-link">＋ 创建关联</button>
    <button data-nav="projects">项目</button><button data-nav="records">工作记录</button><button data-nav="attachments">附件库</button><button data-nav="achievements">成果卡</button></div>
    <div class="card"><div class="tablewrap"><table><thead><tr><th>类型</th><th>来源</th><th>关联对象</th><th>备注</th><th>操作</th></tr></thead>
    <tbody>${links.map(l=>`<tr><td>${esc(l.kind||'关联')}</td><td>${esc(l.fromType)} · ${esc(l.fromId)}</td><td>${esc(l.toType)} · ${esc(l.toId)}</td><td>${esc(l.note||'')}</td><td><button class="small danger" data-action="v21-unlink" data-id="${l.id}">解除</button></td></tr>`).join('')||`<tr><td colspan="5">${'<div class="empty">暂无关联。建议将项目、工作单、附件、成果卡互相建立证据链。</div>'}</td></tr>`}</tbody></table></div></div>
    <div class="grid2"><div class="card"><h3 class="sectiontitle">数据概览</h3>
    <p>项目 ${d.projects.length} · 记录 ${d.records.length} · 节点 ${d.milestones.length} · 变更 ${d.changes.length}</p>
    <p>附件 ${d.attachments.length} · 成果卡 ${d.achievementCards.length} · 关联 ${d.v21Links.length}</p></div>
    <div class="card"><h3 class="sectiontitle">自动关联线索（按项目字段）</h3>
    ${autoCandidates().slice(0,12).map(x=>`<div class="muted">${esc(x.type)} · ${esc(x.title)} → ${esc(x.project)}</div>`).join('')||'暂无候选'}</div></div>`;
  });
  RP('v21backup','数据中心 · 备份','完整备份与数据检查',()=>{
    return `${head('完整备份与数据检查','业务数据 + 附件本体一并导出；导入前强制格式校验')}
    <div class="grid2">
    <div class="card"><h3 class="sectiontitle">⬇️ 导出</h3>
    <p class="muted">完整备份包含业务数据库、快照、关联、附件元数据与附件本体（Base64）。文件可能较大，请保存到其他设备或云盘。</p>
    <div class="toolbar"><button class="primary" data-action="v21-full-backup">导出完整备份</button>
    <button data-action="v22-export-json">仅导出业务数据(JSON)</button></div></div>
    <div class="card"><h3 class="sectiontitle">⬆️ 导入（带校验）</h3>
    <p class="muted">导入前校验文件格式、识别未知字段并提示覆盖风险；异构系统的备份会被拒绝。</p>
    <div class="toolbar"><button class="primary" data-action="v21-full-restore">导入完整/业务备份</button></div></div>
    <div class="card"><h3 class="sectiontitle">🔍 一致性检查</h3>
    <p class="muted">检查数组完整性、重复ID、关联孤儿与附件本体缺失；只报告，不自动修改。</p>
    <div class="toolbar"><button class="primary" data-action="v21-check">运行检查</button></div></div>
    <div class="card"><h3 class="sectiontitle">🕘 建议备份节奏</h3><ul>
    <li>重要工作记录完成后 / 项目节点闭环时</li><li>成果卡公开前</li><li>每周至少一次</li></ul></div></div>`;
  });
  RP('history','系统设置 · 历史快照','版本历史与恢复',()=>{
    const d=db();
    return `${head('版本历史与恢复','V2.2 起产生的快照含完整恢复数据（旧快照仅摘要）')}
    <div class="card">${d.snapshots.slice(0,100).map((s,i)=>`<div class="rowitem">
    <div><b>${esc(s.type)} · ${esc(s.action)}</b><div class="muted">${esc(s.date)} · ${esc(s.id||'无ID')} · ${esc(s.summary||'')}</div></div>
    ${s.after&&s.id?`<button class="small" data-action="v21-restore-snapshot" data-id="${i}">恢复此快照</button>`:badge('仅摘要','warn')}</div>`).join('')||'<div class="empty">暂无历史快照</div>'}</div>
    <p class="muted">提示：V2.2 之后的编辑（经关联中心/成果卡等 v22 流程）会产生可恢复快照；V1 时代旧快照只保留摘要，用于追溯。</p>`;
  });

  /* ---------- 关联表单 ---------- */
  function linkForm(){
    const types=['项目','工作记录','节点','变更','附件','成果卡'];
    const m=C().modal({title:'建立资料关联',html:`<form id="v21form"><div class="field"><label>来源类型</label><select name="fromType">${types.map(t=>`<option>${t}</option>`).join('')}</select></div>
    <div class="field"><label>来源编号</label><input name="fromId" required placeholder="对象ID，可在各列表查看"></div>
    <div class="field"><label>目标类型</label><select name="toType">${types.map(t=>`<option>${t}</option>`).join('')}</select></div>
    <div class="field"><label>目标编号</label><input name="toId" required placeholder="对象ID"></div>
    <div class="field"><label>关联说明</label><textarea name="note"></textarea></div>
    <button class="primary">保存关联</button></form>`});
    m.querySelector('#v21form').onsubmit=e=>{e.preventDefault();
      const f=new FormData(e.target);
      const x={id:'link_'+Date.now(),fromType:f.get('fromType'),fromId:f.get('fromId').trim(),toType:f.get('toType'),toId:f.get('toId').trim(),note:f.get('note'),kind:'资料关联',createdAt:new Date().toISOString()};
      db().v21Links.unshift(x);V22Snap('关联',x,'新建');save();m.remove();renderApp()};
  }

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
      /* ---- 简历/HR ---- */
      case 'v22-hr-view':C().publicMode=true;C().page='resume';renderApp();toast('已进入 HR 只读视图（仅公开内容）');return;
      case 'v22-print-resume':N().navigate('resume');setTimeout(()=>window.print(),400);return;
      /* ---- 导航设置 ---- */
      case 'v22-nav-savefav':{ui.fav=[...document.querySelectorAll('[data-favset]:checked')].map(el=>el.dataset.favset);
        N().persistUI();renderApp();toast('常用收藏已保存');return}
      case 'v22-nav-expandall':ui.closed=[];renderApp();toast('已展开全部菜单');return;
      case 'v22-nav-collapseall':ui.closed=N().NAVTREE.map(g=>g.id);renderApp();toast('已收起全部菜单');return;
      case 'v22-nav-clearrecents':ui.recents=[];N().persistUI();renderApp();toast('最近访问已清空');return;
      case 'v22-nav-reset':ui.closed=[];ui.fav=[];ui.recents=[];ui.sbCollapsed=false;N().persistUI();renderApp();toast('导航已恢复默认');return;
      /* ---- 首页布局 ---- */
      case 'v22-home-save':{const p={};document.querySelectorAll('[data-homeset]').forEach(el=>p[el.dataset.homeset]=el.checked?1:0);
        localStorage.setItem('pmc_v22_home',JSON.stringify(p));renderApp();toast('首页布局已保存');return}
      /* ---- 备份策略 ---- */
      case 'v22-bk-save':{const v=Math.max(1,Math.min(60,+($('#bk-remind')?.value||7)));
        localStorage.setItem('pmc_v22_backupcfg',JSON.stringify({remind:v}));toast('备份策略已保存');renderApp();return}
      case 'v22-export-json':{download(JSON.stringify({...db(),backupDate:new Date().toISOString(),version:'2.2'},null,2),'PMC工作台账备份.json','application/json');
        localStorage.setItem('pmc_v22_lastbackup',new Date().toISOString());toast('业务数据已导出（附件本体请用完整备份）');return}
      case 'v22-week-draft':{download(C().weekly(),'周报草稿_'+todayStr()+'.md','text/markdown');toast('周报草稿已导出');return}
      case 'v22-checkidb':{openIDB().then(v=>{const r=v.transaction('files','readonly').objectStore('files').getAll();
        r.onsuccess=()=>toast('附件库 IndexedDB：'+r.result.length+' 个文件本体');r.onerror=()=>toast('读取附件库失败')}).catch(()=>toast('IndexedDB不可用'));return}
      /* ---- V2.1 移植功能 ---- */
      case 'v21-link':linkForm();return;
      case 'v21-unlink':{db().v21Links=db().v21Links.filter(x=>x.id!==idv);V22Snap('关联',{id:idv,title:'解除关联'},'解除');save();renderApp();return}
      case 'v21-restore-snapshot':restoreSnapshot(idv);return;
      case 'v21-full-backup':fullBackup();return;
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
  N().init();
})();
