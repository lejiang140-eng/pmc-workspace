/* ============================================================
 * PMC 个人智能工作台 V2.2 · 阶段5 (v22-p5.js)
 * 项目管理闭环（试产准备/物料齐套/需求订单/项目复盘/项目附件）
 * 成果卡 STAR 提炼 · 简历版本 · 求职统计 · 错词本
 * 原则：全部真实 CRUD（写入 db + 操作留痕 + 软删除），不做静态展示。
 * 依赖：app.js → v22-nav.js → v22-store.js → v22-p2.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const I=window.PMCICONS||{};
  const esc=s=>S().esc(s),db=()=>S().db(),save=()=>S().save(),toast=m=>S().toast(m);
  const uid=p=>S().uid(p),T=()=>S().TODAY(),clone=x=>S().clone(x);
  const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const head=(t,s)=>C().head(t,s);
  const empty=(t,sub)=>`<div class="empty"><b>${esc(t)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
  const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
  const R=(id,g,t,fn)=>N().registerPage(id,{group:g,title:t,render:fn});
  const on=(a,fn)=>S().on(a,fn);
  const REFRESH=()=>N().renderMain();
  const KPI=(l,n,c,i='')=>`<div class="card kpi ${c}"><div class="label">${i} ${l}</div><div class="num">${n}</div></div>`;
  const st={q:{},pf:{}};
  const statusBadge=s=>{const map={'已完成':'ok','已到货':'ok','已关闭':'ok','进行中':'','未开始':'warn','风险':'bad','缺料':'bad','逾期':'bad','在途':'info','未下单':'warn','已投递':'info','面试中':'warn','已offer':'ok','已拒绝':'bad'};return badge(s,map[s]||'')};

  /* ============================================================
   * 一、通用 CRUD 引擎
   * ============================================================ */
  const CFG={
    'v22-pilot':{id:'pilot',group:'项目管理',title:'试产准备管理',sub:'按项目维护试产准备事项、责任人、期限与状态；完成率自动统计',
      coll:'pilotItems',entity:'试产事项',projectFilter:true,
      fields:[{k:'project',l:'所属项目',t:'project',req:true},{k:'item',l:'准备事项',t:'text',req:true},{k:'owner',l:'责任人',t:'text'},
        {k:'due',l:'完成期限',t:'date'},{k:'status',l:'状态',t:'select',opts:['未开始','进行中','已完成','风险']},{k:'note',l:'备注',t:'textarea'}],
      cols:[{k:'item',l:'准备事项'},{k:'owner',l:'责任人'},{k:'due',l:'期限'},{k:'status',l:'状态',badge:true},{k:'project',l:'项目'}],
      summary:arr=>{const done=arr.filter(x=>x.status==='已完成').length,risk=arr.filter(x=>x.status==='风险').length,doing=arr.filter(x=>x.status==='进行中').length;
        return KPI('准备事项',arr.length,'c-blue',I.inbox||'')+KPI('已完成',done,'c-green','✅')+KPI('进行中',doing,'c-teal',I.repeat||'')+KPI('风险',risk,'c-red','⚠️')}},
    'v22-materialready':{id:'matready',group:'项目管理',title:'物料齐套管理',sub:'按项目维护物料需求、到料数量与齐套状态；齐套率自动计算',
      coll:'materialReady',entity:'齐套项',projectFilter:true,
      fields:[{k:'project',l:'所属项目',t:'project',req:true},{k:'material',l:'物料名称/编码',t:'text',req:true},{k:'needQty',l:'需求数量',t:'number'},
        {k:'arrivedQty',l:'已到数量',t:'number'},{k:'due',l:'需求日期',t:'date'},{k:'status',l:'状态',t:'select',opts:['未下单','在途','已到货','缺料']},{k:'note',l:'备注',t:'textarea'}],
      cols:[{k:'material',l:'物料'},{k:'needQty',l:'需求'},{k:'arrivedQty',l:'已到'},{k:'due',l:'需求日'},{k:'status',l:'状态',badge:true},{k:'project',l:'项目'}],
      summary:arr=>{const ok=arr.filter(x=>x.status==='已到货').length,short=arr.filter(x=>x.status==='缺料').length;
        const rate=arr.length?Math.round(ok/arr.length*100):0;
        return KPI('物料项',arr.length,'c-blue',I.box||'')+KPI('齐套率',rate+'%','c-green',I.chart||'')+KPI('已到货',ok,'c-teal','✅')+KPI('缺料',short,'c-red','⚠️')}},
    'v22-demand':{id:'demand',group:'项目管理',title:'需求与订单跟踪',sub:'维护客户需求与订单交付节点，逾期自动标红',
      coll:'demands',entity:'需求',projectFilter:true,
      fields:[{k:'project',l:'关联项目',t:'project'},{k:'customer',l:'客户',t:'text'},{k:'orderNo',l:'订单号',t:'text'},
        {k:'qty',l:'数量',t:'number'},{k:'due',l:'交付日期',t:'date'},{k:'status',l:'状态',t:'select',opts:['待确认','已排产','生产中','已交付','逾期']},{k:'note',l:'备注',t:'textarea'}],
      cols:[{k:'orderNo',l:'订单号'},{k:'customer',l:'客户'},{k:'qty',l:'数量'},{k:'due',l:'交付日'},{k:'status',l:'状态',badge:true},{k:'project',l:'项目'}],
      summary:arr=>{const late=arr.filter(x=>x.status==='逾期'||(x.due&&x.due<T()&&x.status!=='已交付')).length;
        return KPI('订单/需求',arr.length,'c-blue',I.clipboard||'')+KPI('总数量',arr.reduce((a,x)=>a+(+x.qty||0),0),'c-teal',I.box||'')+KPI('已交付',arr.filter(x=>x.status==='已交付').length,'c-green','✅')+KPI('逾期',late,'c-red','⚠️')}},
    'v22-retro':{id:'retro',group:'项目管理',title:'项目复盘',sub:'目标 → 结果 → 差距 → 原因 → 改进；复盘结论可沉淀为 SOP',
      coll:'retros',entity:'复盘',projectFilter:true,
      fields:[{k:'project',l:'项目',t:'project',req:true},{k:'date',l:'复盘日期',t:'date'},{k:'goal',l:'原定目标',t:'textarea'},
        {k:'result',l:'实际结果',t:'textarea'},{k:'gap',l:'差距',t:'textarea'},{k:'reason',l:'原因分析',t:'textarea'},
        {k:'action',l:'改进措施',t:'textarea'},{k:'lesson',l:'可复用经验',t:'textarea'}],
      cols:[{k:'date',l:'日期'},{k:'project',l:'项目'},{k:'goal',l:'目标'},{k:'gap',l:'差距'},{k:'action',l:'改进措施'}],
      summary:arr=>KPI('复盘次数',arr.length,'c-purple',I.search||'')+KPI('覆盖项目',new Set(arr.map(x=>x.project).filter(Boolean)).size,'c-blue',I.folder||'')+KPI('改进措施',arr.filter(x=>x.action).length,'c-green',I.wrench||'')+KPI('可复用经验',arr.filter(x=>x.lesson).length,'c-teal',I.bulb||'')}
  };
  function cell(c,r){
    const v=r[c.k];
    if(c.badge&&v)return statusBadge(v);
    if(v===undefined||v===null||v==='')return '<span class="muted">—</span>';
    const s=String(v);
    return esc(s.length>60?s.slice(0,60)+'…':s);
  }
  function tableHTML(cfg){
    const arr=(db()[cfg.coll]||[]).slice().sort((a,b)=>String(b.date||b.due||'').localeCompare(String(a.date||a.due||'')));
    return `<div class="tablewrap keep"><table><thead><tr>${cfg.cols.map(c=>`<th>${esc(c.l)}</th>`).join('')}<th>操作</th></tr></thead><tbody>
    ${arr.map(r=>`<tr data-p5row data-proj="${esc(r.project||r.projectName||'')}" data-txt="${esc((JSON.stringify(r)||'').toLowerCase().slice(0,400))}">
      ${cfg.cols.map(c=>`<td>${cell(c,r)}</td>`).join('')}
      <td class="nowrap"><button class="small" data-action="v22-p5-edit" data-id="${cfg.id}::${esc(r.id)}">编辑</button>
      <button class="small danger" data-action="v22-p5-del" data-id="${cfg.id}::${esc(r.id)}">删除</button>
      ${cfg.id==='retro'?`<button class="small" data-action="v22-retro-to-sop" data-id="${esc(r.id)}">沉淀 SOP</button>`:''}</td></tr>`).join('')
      ||`<tr><td colspan="${cfg.cols.length+1}">${empty('暂无记录','点「＋ 新增」开始记录第一条。')}</td></tr>`}
    </tbody></table></div>`;
  }
  function crudPage(cfg){
    const arr=db()[cfg.coll]||[];
    return `${head(cfg.title,cfg.sub)}
    <div class="cards">${cfg.summary?cfg.summary(arr):''}</div>
    <div class="card"><div class="toolbar">
      <button class="primary" data-action="v22-p5-new" data-id="${cfg.id}">＋ 新增</button>
      <input id="p5q-${cfg.id}" placeholder="搜索内容…">
      ${cfg.projectFilter?`<select id="p5pf-${cfg.id}"><option value="">全部项目</option>${(db().projects||[]).map(p=>`<option>${esc(p.name)}</option>`).join('')}</select>`:''}
      <button data-action="v22-p5-csv" data-id="${cfg.id}">导出 CSV</button>
      <span class="muted" id="p5cnt-${cfg.id}">共 ${arr.length} 条</span>
    </div>${tableHTML(cfg)}</div>
    <div class="card"><h3 class="sectiontitle">${I.bulb||''} 使用建议</h3><ul class="tips">
      <li>所有记录真实保存到本机数据库，并写入操作历史（可在「素材回收站 → 操作历史」撤销）。</li>
      <li>删除为软删除，可在回收站恢复。</li>
      <li>${cfg.id==='matready'?'齐套率 = 已到货项 / 总项数；缺料项建议同步到项目异常管理。':'与项目字段联动，可在项目总览中按项目筛选。'}</li></ul></div>`;
  }
  Object.keys(CFG).forEach(id=>{const c=CFG[id];R(id,c.group,c.title,()=>crudPage(c))});

  /* 表单 */
  function fieldHTML(f,v){
    if(f.t==='textarea')return `<div class="field full"><label>${esc(f.l)}</label><textarea name="${f.k}" rows="3">${esc(v??'')}</textarea></div>`;
    if(f.t==='select')return `<div class="field"><label>${esc(f.l)}</label><select name="${f.k}">${f.opts.map(o=>`<option ${String(v)===o?'selected':''}>${esc(o)}</option>`).join('')}</select></div>`;
    if(f.t==='project')return `<div class="field"><label>${esc(f.l)}</label><select name="${f.k}"><option value="">未指定</option>${(db().projects||[]).map(p=>`<option ${v===p.name?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>`;
    return `<div class="field"><label>${esc(f.l)}</label><input name="${f.k}" type="${f.t==='number'?'number':f.t==='date'?'date':'text'}" value="${esc(v??'')}" ${f.req?'required':''}></div>`;
  }
  function openForm(cfg,rec){
    const toSopBox=cfg.id==='retro'?`<label class="field full"><input type="checkbox" name="toSop"> 沉淀为可复用 SOP（把改进措施/可复用经验写入 SOP 库）</label>`:'';
    const m=C().modal({title:(rec?'编辑':'新增')+cfg.title.replace(/管理|跟踪/,''),html:`<form id="p5form"><div class="formgrid">${cfg.fields.map(f=>fieldHTML(f,rec?rec[f.k]:undefined)).join('')}</div>${toSopBox}
      <div class="toolbar" style="margin-top:12px"><button class="primary">保存</button><button type="button" id="p5cancel">取消</button></div></form>`});
    m.querySelector('#p5cancel').onclick=()=>m.remove();
    m.querySelector('#p5form').onsubmit=e=>{e.preventDefault();const fd=new FormData(e.target),data={};
      cfg.fields.forEach(f=>{let v=fd.get(f.k);if(f.t==='number')v=v===''?'':+v;data[f.k]=v});
      const toSop=cfg.id==='retro'&&fd.get('toSop')==='on';
      const arr=db()[cfg.coll];
      if(rec){const before=clone(rec);Object.assign(rec,data);S().logOp({source:'项目管理',action:'编辑'+cfg.entity,entityType:cfg.entity,entityId:rec.id,before,after:clone(rec),summary:String(rec[cfg.cols[0].k]||rec.id)})}
      else{const r={id:uid(cfg.id.toUpperCase().slice(0,3)),...data,createdAt:new Date().toISOString()};arr.unshift(r);
        S().logOp({source:'项目管理',action:'新增'+cfg.entity,entityType:cfg.entity,entityId:r.id,before:null,after:clone(r),summary:String(r[cfg.cols[0].k]||r.id)})}
      if(cfg.id==='retro'&&toSop){
        const sop=sopFromRetro(data);S().ensure().sops.unshift(sop);
        S().logOp({source:'项目复盘',action:'沉淀为 SOP',entityType:'SOP',entityId:sop.id,before:null,after:clone(sop),summary:sop.title});
      }
      save();m.remove();toast(cfg.entity+'已保存');REFRESH()};
  }
  on('v22-p5-new',id=>{const key=Object.keys(CFG).find(k=>CFG[k].id===id);if(!key)return;openForm(CFG[key],null)});
  on('v22-p5-edit',v=>{const [cid,rid]=String(v).split('::');const key=Object.keys(CFG).find(k=>CFG[k].id===cid);if(!key)return;
    const cfg=CFG[key],rec=(db()[cfg.coll]||[]).find(x=>x.id===rid);if(rec)openForm(cfg,rec)});
  on('v22-p5-del',v=>{const [cid,rid]=String(v).split('::');const key=Object.keys(CFG).find(k=>CFG[k].id===cid);if(!key)return;
    const cfg=CFG[key],rec=(db()[cfg.coll]||[]).find(x=>x.id===rid);if(!rec)return;
    if(!confirm(`删除这条${cfg.entity}记录？将移入回收站，可恢复。`))return;
    const r=S().softDelete(cfg.entity,rid,'项目管理删除');toast(r.msg);REFRESH()});
  on('v22-p5-csv',id=>{const key=Object.keys(CFG).find(k=>CFG[k].id===id);if(!key)return;const cfg=CFG[key];
    S().exportCSV(cfg.title,cfg.cols.map(c=>c.l),db()[cfg.coll].map(r=>cfg.cols.map(c=>r[c.k]??'')));
    toast('CSV 已导出')});
  /* 搜索与项目筛选（DOM 过滤，不重渲染） */
  document.addEventListener('input',e=>{
    const m=e.target.id&&e.target.id.match(/^p5q-(.+)$/);if(!m)return;
    const q=e.target.value.trim().toLowerCase();filterRows(m[1],q);
  });
  document.addEventListener('change',e=>{
    const m=e.target.id&&e.target.id.match(/^p5pf-(.+)$/);if(!m)return;
    filterRows(m[1],null,e.target.value);
  });
  function filterRows(cid,q,pf){
    const cfg=Object.keys(CFG).map(k=>CFG[k]).find(c=>c.id===cid);if(!cfg)return;
    const qq=q!==null&&q!==undefined?q:($('#p5q-'+cid)?$('#p5q-'+cid).value.trim().toLowerCase():'');
    const pp=pf!==undefined?pf:($('#p5pf-'+cid)?$('#p5pf-'+cid).value:'');
    let n=0;
    $$('tr[data-p5row]').forEach(tr=>{const ok=(!qq||tr.dataset.txt.includes(qq))&&(!pp||tr.dataset.proj===pp);tr.style.display=ok?'':'none';if(ok)n++});
    const cnt=$('#p5cnt-'+cid);if(cnt)cnt.textContent='显示 '+n+' 条';
  }

  /* ============================================================
   * 二、STAR 成果提炼
   * ============================================================ */
  R('v22-star','成果与能力管理','STAR成果提炼',()=>{
    const d=db(),all=(d.records||[]).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const projs=(d.projects||[]).slice();
    const cntOf=n=>all.filter(r=>starSameProj(r.project,n)).length;
    const cur=(()=>{if(window.__starProj!==undefined)return window.__starProj;const top=projs.map(p=>({n:p.name,c:cntOf(p.name)})).sort((a,b)=>b.c-a.c)[0];return top&&top.c>0?top.n:''})();
    const listed=cur?all.filter(r=>starSameProj(r.project,cur)):all;
    const pre=listed.length?starBuild(cur,listed):null;
    return `${head('STAR成果提炼','选项目 → 自动汇总该项目全部记录 → 一键生成 STAR 与成果卡')}
    <div class="card"><h3 class="sectiontitle">① 选项目（自动汇总该项目全部记录）</h3>
      <div class="toolbar">
        <select id="star-proj" style="max-width:340px"><option value="">全部项目（${all.length} 条）</option>${projs.map(p=>`<option value="${esc(p.name)}" ${starSameProj(p.name,cur)?'selected':''}>${esc(p.name)}（${cntOf(p.name)} 条）</option>`).join('')}</select>
        <button data-action="v22-p5-star-proj">切换项目</button>
        <button class="primary" data-action="v22-p5-star-load">${I.zap||''} 智能聚合</button>
        <button data-action="v22-p5-star-clear">清空</button>
      </div>
      <div class="muted">当前范围：<b>${esc(cur||'全部项目')}</b> · 共 ${listed.length} 条记录。可取消勾选不参与提炼的记录。</div>${cur&&!listed.length?'<div class="notice warn">这个项目下还没有绑定记录：去「工作记录」勾选 → 选择该项目 → 点「批量关联到选中记录」，再回来聚合。</div>':''}
      <div class="starpick">${listed.map(r=>`<label><input type="checkbox" class="star-pick" value="${esc(r.id)}" checked><span><b>${esc(r.date||'')}</b> ${esc(r.title||'')}${r.project?`<span class="meta"> · ${esc(r.project)}</span>`:''}</span></label>`).join('')||'<div class="muted">暂无工作记录，请先在「工作记录」里新增。</div>'}</div>
    </div>
    <div class="reportgrid">
      <div class="card"><h3 class="sectiontitle">② STAR 四要素（自动生成，可修改）</h3>
        <div class="field"><label>S 情境（背景/项目/时间）</label><textarea id="star-s" rows="3">${esc(pre?pre.s:'')}</textarea></div>
        <div class="field"><label>T 任务（目标/职责）</label><textarea id="star-t" rows="3">${esc(pre?pre.t:'')}</textarea></div>
        <div class="field"><label>A 行动（具体做法，自动分条）</label><textarea id="star-a" rows="5">${esc(pre?pre.a:'')}</textarea></div>
        <div class="field"><label>R 结果（只写可核实的数据）</label><textarea id="star-r" rows="4">${esc(pre?pre.r:'')}</textarea></div>
        <div class="field"><label>方法/工具（写入成果卡）</label><textarea id="star-method" rows="2">${esc(pre?pre.method:'')}</textarea></div>
        <div class="field"><label>证据（记录日期与标题，写入成果卡）</label><textarea id="star-evidence" rows="2">${esc(pre?pre.evidence:'')}</textarea></div>
        <div id="star-layers">${starLayersHTML(pre)}</div>
      </div>
      <div class="card"><h3 class="sectiontitle">③ 成果卡预览</h3>
        <div class="field"><label>成果标题</label><input id="star-title" value="${esc(pre?pre.title:'')}" placeholder="例如：PMC个人智能工作台｜搭建、上线"></div>
        <div class="field"><label>标签</label><input id="star-tags" value="${esc(pre?pre.tags:'')}" placeholder="用逗号分隔"></div>
        <div class="field"><label>简历模板场景</label><select id="star-scenario">${['项目管理','PMC新品计划','供应链分析','销售支持'].map(o=>`<option ${pre&&pre.scenario===o?'selected':''}>${o}</option>`).join('')}</select></div>
        <div class="field"><label>归属项目</label><select id="star-proj-save"><option value="">不关联</option>${projs.map(p=>`<option value="${esc(p.name)}" ${starSameProj(p.name,cur)?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>
        <pre id="star-preview" class="promptpre">${esc(pre?starText(pre):'（点「智能聚合」后在此预览）')}</pre>
        <div class="toolbar"><button class="primary" data-action="v22-p5-star-save">${I.hardDrive||''} 保存为成果卡（私密）</button><button data-action="v22-p5-star-preview">刷新预览</button><button data-action="v22-p5-star-resume">简历要点建议</button></div>
        <div id="star-resume"></div>
        <div class="muted">保存后自动带入项目、行动、方法、结果、证据，不再出现「未关联 / 空字段」。</div>
      </div>
    </div>`;
  });
  /* ---------- 本地规则聚合引擎（零 AI 依赖） ---------- */
  function starClean(s){return String(s==null?'':s).replace(/\r/g,'').replace(/^[\s\-•·*]+/,'').replace(/\s+/g,' ').trim()}
  function starSents(t){return String(t||'').split(/[\n。；;！!？?]+/).map(starClean).filter(x=>x.length>=4)}
  function starClamp(s,n){s=starClean(s);return s.length>n?s.slice(0,n)+'…':s}
  function starUniq(arr){const out=[],keys=[];arr.forEach(raw=>{const s=starClean(raw);if(!s)return;const k=s.replace(/[\s，,。.;；、:："'“”‘’（）()【】\[\]<>《》]/g,'').toLowerCase();if(!k)return;if(keys.some(y=>y===k||(k.length>8&&y.includes(k))||(y.length>8&&k.includes(y))))return;keys.push(k);out.push(s)});return out}
  function starGrab(desc,label){const m=String(desc||'').match(new RegExp('(?:^|[\\n，,；;。\\s])'+label+'\\s*[：:]\\s*([^\\n。；;]+)'));return m?starClean(m[1]):''}
  function starVerbs(text){const vs=['搭建','上线','部署','重构','改造','设计','实现','开发','优化','验收','测试','迁移','整合','落地','发布','复盘','规划'];return vs.filter(v=>text.includes(v))}
  function starTools(text){const ts=['原生 JS','JavaScript','TypeScript','IndexedDB','GitHub Pages','HTML','CSS','PWA','Service Worker','Excel','Python','Figma','Vue','React'];return ts.filter(t=>text.includes(t))}
  function starSameProj(a,b){const n=s=>String(s||'').replace(/[\s｜|·\-—_\/\\,，。:：;；()（）\[\]【】]/g,'').toLowerCase();const x=n(a),y=n(b);if(!x||!y)return false;return x===y||x.includes(y)||y.includes(x)}
  function starBuild(prjName,recs){
    const d=db(),prj=(d.projects||[]).find(p=>starSameProj(p.name,prjName))||null,desc=prj?(prj.description||''):'';
    const dates=recs.map(r=>r.date).filter(Boolean).sort();
    const span=dates.length?(dates[0]===dates[dates.length-1]?dates[0]:dates[0]+' ~ '+dates[dates.length-1]):'';
    const total=recs.length,type=prj?[prj.brand,prj.category,prj.stage].filter(Boolean).join(' · '):'';
    const bg=starGrab(desc,'背景')||starGrab(desc,'项目背景');
    const s=[bg?starClamp(bg,80):'',`${prj?'负责':'围绕'}「${prj?prj.name:(prjName||'多项工作')}」${type?'（'+type+'）':''}${span?'，'+span+' 期间':''}累计 ${total} 条工作记录。`].filter(Boolean).join('。');
    const duty=starGrab(desc,'职责')||starGrab(desc,'个人职责'),goal=starGrab(desc,'目标')||starGrab(desc,'项目目标');
    const ms=(d.milestones||[]).filter(m=>prjName&&m.projectName===prjName);
    const t=(duty||goal)?[duty?'负责：'+starClamp(duty.replace(/^(独立|主要|个人)?负责[：:，,]?/,''),60):'',goal?'目标：'+starClamp(goal,60):''].filter(Boolean).join('；')
      :(ms.length?`负责「${prjName}」的推进与交付，覆盖 ${starUniq(ms.map(m=>m.title)).slice(0,4).join('、')} 等 ${ms.length} 个节点。`
      :`承担「${prjName||'该项目'}」的规划、执行与交付${span?'（'+span+'）':''}，过程保留 ${total} 条可追溯记录。`);
    const bullets=starUniq(recs.flatMap(r=>starSents((r.done&&r.done.trim())?r.done:(r.title||'')))).map(x=>starClamp(x,72)).slice(0,6);
    const a=bullets.map((x,i)=>`${i+1}) ${x}`).join('\n');
    const allText=recs.map(r=>[r.title,r.done,r.learn,r.issue].filter(Boolean).join(' ')).join(' ');
    const numHits=[];
    recs.forEach(r=>starSents([r.done,r.issue].filter(Boolean).join('\n')).forEach(sn=>{
      if(/\d+(?:\.\d+)?\s*(?:%|％|个|项|条|件|套|天|人|次|倍|万|台|款)/.test(sn)&&/(提升|降低|缩短|节省|覆盖|完成|达到|闭环|上线|交付|减少|压缩|通过)/.test(sn))numHits.push(starClamp(sn,48));
    }));
    const closed=ms.filter(m=>m.status==='已闭环').length;
    const resLabel=starGrab(desc,'成果')||starGrab(desc,'项目成果');
    const rParts=[];
    if(resLabel)rParts.push(starClamp(resLabel,70));
    starUniq(numHits).slice(0,2).forEach(x=>rParts.push(x));
    rParts.push(`完成 ${total} 条过程记录${ms.length?`，${closed}/${ms.length} 个节点闭环`:''}${prj&&prj.status?`，项目状态：${prj.status}`:''}。`);
    const r=starUniq(rParts).join('；');
    const vs=starVerbs(allText).sort((a,b)=>allText.indexOf(a)-allText.indexOf(b)),tools=starTools(allText);
    const title=prj?`${prj.name}｜${vs.length?vs.slice(0,2).join('、'):'项目成果'}`:starClamp((recs[0]&&recs[0].title)||'成果卡',40);
    const tags=starUniq([...(prj?String(prj.category||'').split(/[\/、·,，]/):[]),...recs.flatMap(r=>r.tags||[])]).slice(0,6).join(',');
    const method=tools.length?`技术/工具：${tools.slice(0,6).join('、')}`:(bullets.find(x=>/^(采用|使用|通过|基于)/.test(x))||'');
    const evidence=recs.slice(0,6).map(r=>`${r.date||''} ${starClamp(r.title||'',24)}`).join('；')+(recs.length>6?` 等 ${recs.length} 条`:'');
    const scenario=/销售/.test(allText)?'销售支持':(/供应链|物料|齐套|BOM/.test(allText)?'供应链分析':(/Web|前端|网站|工具|小程序|IndexedDB|GitHub/i.test(allText)?'项目管理':'PMC新品计划'));
    /* P2/P4.1.5 T5.2：三态分层 —— 事实层取记录原文；AI 表达层是规则改写；待确认层只放无记录依据的断言 */
    const facts=starFacts(recs);
    const ground=[...facts.map(f=>f.text),`${total} 条记录`,`${ms.length} 个节点`,`${closed} 个节点`,`${recs.length} 条`].join(' ');
    const pending=starPending({s,t,a,r},ground,facts);
    return {s,t,a,r,title,tags,method,evidence,scenario,ids:recs.map(r=>r.id),total,span,facts,pending};
  }
  /* ---------- 三态分层辅助（T5.2）：事实层只引用原文，待确认层只收无依据断言 ---------- */
  function starFacts(recs){
    const out=[];
    (recs||[]).forEach(r=>{
      const done=String(r.done||'').trim();
      const text=done||String(r.title||'').trim();
      if(!text)return;
      out.push({recordId:r.id,date:r.date||'',title:starClamp(r.title||r.id,30),
        field:done?'done':'title',text:starClamp(text,80)});
    });
    return out;
  }
  function starPending(x,ground,facts){
    const src=[x.s,x.t,...String(x.a||'').split('\n'),...String(x.r||'').split('；')];
    const factText=facts.map(f=>f.text).join(' ')||'';
    const judge=/提升|降低|缩短|节省|减少|压缩|领先|显著|最佳|最大化|翻倍/;
    const out=[];const seen=new Set();
    src.map(starClean).filter(s=>s.length>=6).forEach(raw=>{
      /* 去掉列表序号与日期，避免把 "1)" 或 "2026-12-08" 误判成编造数字 */
      const s=raw.replace(/^\s*\d+\s*[)）、.]\s*/,'');
      if(factText.includes(s.replace(/[，。；、]/g,' ')))return;
      const noDate=s.replace(/\d{4}\s*[-年\/\.]\s*\d{1,2}\s*[-月\/\.]\s*\d{1,2}\s*[日号]?/g,' ').replace(/(?:19|20)\d{2}\s*年?/g,' ');
      const nums=(noDate.match(/\d+(?:\.\d+)?/g)||[]).filter(n=>!ground.includes(n));
      const hitJudge=nums.length||judge.test(s);
      if(!hitJudge)return;
      const k=s.slice(0,40);if(seen.has(k))return;seen.add(k);
      out.push({id:'PD'+String(out.length+1),text:s,reason:nums.length?('数字 '+nums.join('、')+' 无记录依据'):'结论性表述需人工确认',confirmed:false});
    });
    return out;
  }
  function starLayersHTML(v){
    if(!v)return '<div class="muted">点「智能聚合」后在此按三层展示。</div>';
    window.__starLayers={facts:v.facts||[],pending:v.pending||[]};
    const facts=(v.facts||[]).map(f=>`<div class="rowitem" style="padding:6px 0"><div><b>${esc(f.date||'')} ${esc(f.title||'')}</b><div class="muted" style="white-space:pre-wrap">${esc(f.text)}</div></div><span class="nowrap"><button type="button" class="small" data-action="view-record" data-id="${esc(f.recordId)}">回链</button></span></div>`).join('');
    const pend=(v.pending||[]).map(p=>`<label style="display:block;margin:5px 0;line-height:1.6"><input type="checkbox" class="star-confirm" data-pid="${esc(p.id)}" ${p.confirmed?'checked':''}> ${esc(p.text)}<div class="muted" style="margin-left:22px">${esc(p.reason)} · 勾选=确认为事实</div></label>`).join('');
    return `<div class="card" style="margin-top:10px;background:#fbfdff">
      <h3 class="sectiontitle">三态分层（事实只读 / AI 表达可改 / 待确认需勾选）</h3>
      <div class="muted" style="margin:6px 0">① 事实层：来自记录原文，只读，点「回链」可跳到原记录</div>
      <div id="star-facts">${facts||'<div class="empty"><b>所选记录没有可引用原文</b><span>换一条写了完成情况或问题的记录，或先补写原文再来生成。</span></div>'}</div>
      <div class="muted" style="margin:10px 0 6px">② AI 表达层：上方 S/T/A/R 文本即此层，可自由修改</div>
      <div class="muted" style="margin:10px 0 6px">③ 待确认层：无记录依据的数字或结论，勾选后才视为事实</div>
      <div id="star-pending">${pend||'<div class="empty"><b>无待确认项</b><span>全部表述都能追溯到记录，可以直接生成。</span></div>'}</div>
    </div>`;
  }
  function starPendingState(){
    return [...document.querySelectorAll('.star-confirm')].map(b=>({id:b.dataset.pid,text:(b.parentElement?b.parentElement.textContent.trim():''),confirmed:b.checked}));
  }
  function starData(){const v=k=>{const e=$('#star-'+k);return e?e.value:''};return {s:v('s'),t:v('t'),a:v('a'),r:v('r'),method:v('method'),evidence:v('evidence'),title:v('title'),tags:v('tags'),scenario:($('#star-scenario')||{}).value||'项目管理',project:($('#star-proj-save')||{}).value||'',ids:[...document.querySelectorAll('.star-pick:checked')].map(e=>e.value)}}
  function starText(x){return `S 情境：${x.s||'—'}\nT 任务：${x.t||'—'}\nA 行动：${(x.a||'—').replace(/\n/g,'；')}\nR 结果：${x.r||'—（请补充可核实的结果）'}`}
  function starFill(v){const set=(k,val)=>{const e=$('#star-'+k);if(e)e.value=val||''};set('s',v.s);set('t',v.t);set('a',v.a);set('r',v.r);set('title',v.title);set('tags',v.tags);set('method',v.method);set('evidence',v.evidence);const sc=$('#star-scenario');if(sc)sc.value=v.scenario;$('#star-preview').textContent=starText(v);
    const lay=$('#star-layers');
    if(lay&&(v.facts||v.pending)){window.__starLayers={facts:v.facts||[],pending:v.pending||[]};lay.innerHTML=starLayersHTML(window.__starLayers)}}
  on('v22-p5-star-proj',()=>{window.__starProj=($('#star-proj')||{}).value||'';REFRESH()});
  on('v22-p5-star-load',()=>{
    const ids=[...document.querySelectorAll('.star-pick:checked')].map(e=>e.value);
    if(!ids.length){toast('请至少勾选一条记录');return}
    const recs=db().records.filter(r=>ids.includes(r.id));
    const pj=($('#star-proj')||{}).value||window.__starProj||'';
    starFill(starBuild(pj,recs));
    toast(`已聚合 ${recs.length} 条记录并生成 STAR`);
  });
  on('v22-p5-star-clear',()=>{['s','t','a','r','method','evidence','title','tags'].forEach(k=>{const e=$('#star-'+k);if(e)e.value=''});$('#star-preview').textContent='（已清空）'});
  on('v22-p5-star-preview',()=>{$('#star-preview').textContent=starText(starData())});
  on('v22-p5-star-save',()=>{
    const x=starData();
    if(!x.title.trim()&&!x.a.trim()){toast('请先点「智能聚合」或填写内容');return}
    const recs=(db().records||[]).filter(r=>x.ids.includes(r.id));
    const lay=window.__starLayers||{facts:[],pending:[]};
    const pend=starPendingState();
    const cits=(lay.facts||[]).map(f=>({recordId:f.recordId,date:f.date,title:f.title})).filter((c,i,a)=>a.findIndex(z=>z.recordId===c.recordId)===i);
    const rec={id:uid('AC'),title:x.title.trim()||x.t.slice(0,40)||'成果卡',summary:starText(x),
      star:{s:x.s,t:x.t,a:x.a,r:x.r,title:x.title,tags:x.tags,method:x.method,evidence:x.evidence},
      factsSnapshot:lay.facts||[],aiExpr:{s:x.s,t:x.t,a:x.a,r:x.r,method:x.method,title:x.title,tags:x.tags},
      pendingItems:pend,citations:cits,
      tags:x.tags.split(/[,，、]/).map(s=>s.trim()).filter(Boolean),public:false,date:T(),createdAt:new Date().toISOString(),
      source:'STAR提炼',scenario:x.scenario||'项目管理',project:x.project||'',action:x.a,method:x.method,result:x.r,
      evidence:x.evidence,sourceIds:recs.map(r=>r.id).join(','),recordIds:recs.map(r=>r.id),
      sourceRecords:recs.map(r=>({id:r.id,date:r.date,title:r.title}))};
    S().ensure().achievementCards.unshift(rec);
    S().logOp({source:'STAR提炼',action:'生成成果卡',entityType:'成果卡',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
    save();toast(`成果卡已保存（私密，关联 ${recs.length} 条记录，引用 ${cits.length} 条）`);N().navigate('achievements')});
  /* T5.3 简历表达建议：只读当前成果草稿，不给公开状态、不写简历库；AI 不可用时退化为本地要点摘取 */
  on('v22-p5-star-resume',async()=>{
    const x=starData(),box=$('#star-resume');if(!box)return;
    if(!String(x.a||'').trim()&&!String(x.s||'').trim()){toast('先生成或填写 STAR 内容');return}
    const lay=window.__starLayers||{facts:[]};
    const factText=(lay.facts||[]).map(f=>f.text).join('；').slice(0,400);
    const localBullets=[];
    const rSents=String(x.r||'').split('；').map(s=>s.trim()).filter(Boolean);
    (rSents.length?rSents:String(x.r||'').split('\n')).slice(0,2).forEach(s=>localBullets.push(s));
    String(x.a||'').split('\n').map(s=>s.replace(/^[0-9]+[)）]\s*/,'').trim()).filter(Boolean).slice(0,2).forEach(s=>localBullets.push(s));
    const render=(bullets,note)=>{
      box.innerHTML=`<div class="notice info">仅建议，不写入简历库、不改公开状态；可直接复制到简历。</div>
        <ol class="muted" style="line-height:1.8">${bullets.map(b=>`<li>${esc(b)}</li>`).join('')}</ol>
        <div class="muted">${esc(note)}</div>`;
    };
    const AI=window.PMCAISVC,hasAI=window.PMCAI&&PMCAI.available&&PMCAI.available();
    if(!hasAI){render(localBullets.slice(0,3),'AI 未启用：以上为本地规则摘取，只引用记录里已有表述');return}
    try{
      const payload={S:x.s,T:x.t,A:x.a,R:x.r,方法:x.method,事实:factText};
      const msgs=(PMCAI.buildMessages?PMCAI.buildMessages('record','把这份成果草稿改写成简历要点：最多 3 条，每条一句，只可用草稿里已有的数字，不得新增或推算任何数据；不要提及公司机密与个人信息。只返回 JSON：{"bullets":[""]}',[JSON.stringify(payload)],[]):[{role:'user',content:JSON.stringify(payload)}]);
      const r=AI&&AI.invoke?await AI.invoke(msgs,{scene:'resume-suggest',timeout:45}):{ok:false,text:''};
      if(!r||!r.ok){render(localBullets.slice(0,3),'AI 调用失败（'+(r&&r.error&&r.error.message||'未知')+'），以上为本地规则摘取');return}
      const m=String(r.text||'').match(/\{[\s\S]*\}/);let j={};if(m){try{j=JSON.parse(m[0])}catch{}}
      const bullets=(j.bullets||[]).map(s=>String(s||'').trim()).filter(Boolean).slice(0,3);
      if(!bullets.length){render(localBullets.slice(0,3),'模型未返回可用要点，未编造；以上为本地规则摘取');return}
      const numsFacts=(factText.match(/\d+(?:\.\d+)?/g)||[]);
      const bad=bullets.filter(b=>(b.match(/\d+(?:\.\d+)?/g)||[]).some(n=>!numsFacts.includes(n)));
      if(bad.length){render(localBullets.slice(0,3),'模型给出了草稿里没有的数字，已拦下未采用；以上为本地规则摘取');return}
      render(bullets,'AI 建议（数字已核对只在草稿里出现）');
    }catch(err){render(localBullets.slice(0,3),'AI 生成失败：'+(err&&err.message||err)+'；以上为本地规则摘取')}
  });

  /* ============================================================
   * 四、简历版本管理
   * ============================================================ */
  function profile(){try{return JSON.parse(localStorage.getItem('pmc_v22_profile')||'{}')}catch{return {}}}
  function snapshot(){
    const p=profile(),d=db();
    const pubRecs=(d.records||[]).filter(r=>r.public);
    const pubCards=(d.achievementCards||[]).filter(c=>c.public);
    const pubProjs=(d.projects||[]).filter(x=>x.public);
    return {profile:p,records:pubRecs.map(r=>({date:r.date,title:r.title,project:r.project,done:r.done})),
      cards:pubCards.map(c=>({title:c.title,summary:c.summary})),projects:pubProjs.map(x=>({name:x.name,stage:x.stage,status:x.status})),
      generatedAt:new Date().toISOString()};
  }
  function snapshotText(s){
    const p=s.profile||{};
    return `${p.name||'个人姓名'}${p.role?' · '+p.role:''}${p.city?' · '+p.city:''}
${p.tel?'电话：'+p.tel:''}${p.email?'　邮箱：'+p.email:''}
${p.summary?'\n个人简介\n'+p.summary:''}

公开项目（${s.projects.length}）
${s.projects.map(x=>`· ${x.name}（${x.stage||''} ${x.status||''}）`).join('\n')||'（暂无公开项目）'}

公开成果卡（${s.cards.length}）
${s.cards.map(c=>`· ${c.title}\n  ${(c.summary||'').replace(/\n/g,' / ')}`).join('\n')||'（暂无公开成果卡）'}

公开工作记录（${s.records.length}）
${s.records.map(r=>`· ${r.date} ${r.title}${r.project?'（'+r.project+'）':''}\n  ${r.done||''}`).join('\n')||'（暂无公开记录）'}

生成时间：${s.generatedAt.replace('T',' ').slice(0,16)}
说明：本版本仅包含标记为公开的内容。`;
  }
  function resumeVersionsPage(){
    const d=S().ensure(),vs=(d.resumeVersions||[]).slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    return `${head('简历版本管理','为当前"公开内容"生成快照版本，便于对比投递；仅包含公开数据')}
    <div class="card"><div class="toolbar"><button class="primary" data-action="v22-p5-rv-new">＋ 创建当前简历快照</button>
      <button data-action="v22-p5-rv-preview">预览当前公开内容</button><span class="badge info">共 ${vs.length} 个版本</span></div>
      <div class="notice">快照只记录当时的公开内容，不影响原始记录；后续修改记录不会改变历史版本。</div></div>
    ${vs.map(v=>`<div class="card"><div class="rowitem"><div><b>${esc(v.name)}</b><div class="muted">${esc((v.createdAt||'').slice(0,16).replace('T',' '))} · ${esc(v.meta||'')}</div></div>
      <span class="nowrap"><button class="small" data-action="v22-p5-rv-view" data-id="${esc(v.id)}">查看</button>
      <button class="small" data-action="v22-p5-rv-word" data-id="${esc(v.id)}">导出Word</button>
      <button class="small danger" data-action="v22-p5-rv-del" data-id="${esc(v.id)}">删除</button></span></div>
      <pre class="promptpre">${esc((v.content||'').slice(0,300))}${(v.content||'').length>300?'…':''}</pre></div>`).join('')||empty('还没有简历版本','点「创建当前简历快照」生成第一版。')}`;
  }
  R('v22-resume-versions2','简历与个人档案','简历版本管理',resumeVersionsPage);
  on('v22-p5-rv-new',()=>{
    const s=snapshot(),text=snapshotText(s);
    const name=prompt('给这个版本命名（例如：投递-某某科技-PMC专员）',`版本_${T()}`);
    if(name===null)return;
    const rec={id:uid('RV'),name:name||('版本_'+T()),content:text,data:s,meta:`公开记录 ${s.records.length} · 成果卡 ${s.cards.length} · 项目 ${s.projects.length}`,createdAt:new Date().toISOString()};
    S().ensure().resumeVersions.unshift(rec);
    S().logOp({source:'简历版本',action:'创建快照',entityType:'简历版本',entityId:rec.id,before:null,after:clone(rec),summary:rec.name});
    save();toast('已创建简历版本');REFRESH();
  });
  on('v22-p5-rv-preview',()=>{const s=snapshot();C().modal({title:'当前公开内容预览',html:`<pre style="white-space:pre-wrap;font:inherit">${esc(snapshotText(s))}</pre>`})});
  on('v22-p5-rv-view',id=>{const v=S().ensure().resumeVersions.find(x=>x.id===id);if(!v)return;C().modal({title:v.name,html:`<pre style="white-space:pre-wrap;font:inherit">${esc(v.content)}</pre>`})});
  on('v22-p5-rv-word',id=>{const v=S().ensure().resumeVersions.find(x=>x.id===id);if(!v)return;
    S().wordDoc(v.name,`<h1>${esc(v.name)}</h1><pre style="white-space:pre-wrap;font-family:inherit">${esc(v.content)}</pre>`);toast('Word 已导出')});
  on('v22-p5-rv-del',id=>{const v=S().ensure().resumeVersions.find(x=>x.id===id);if(!v)return;
    if(!confirm(`删除版本「${v.name}」？`))return;const r=S().softDelete('简历版本',id,'删除简历版本');toast(r.msg);REFRESH()});

  /* ============================================================
   * 五、求职数据统计
   * ============================================================ */
  R('v22-jobstats','求职与面试管理','求职数据统计',()=>{
    const d=db(),apps=d.applications||[],ivs=d.interviews||[];
    const stCount=apps.reduce((m,a)=>{const k=a.status||'已投递';m[k]=(m[k]||0)+1;return m},{});
    const chCount=apps.reduce((m,a)=>{const k=a.channel||'未记录';m[k]=(m[k]||0)+1;return m},{});
    const offered=apps.filter(a=>/offer/i.test(a.status||'')).length;
    const interviewed=apps.filter(a=>/面试/.test(a.status||'')).length;
    const funnel=[['投递',apps.length],['进入面试',Math.max(interviewed,ivs.length)],['Offer',offered]];
    const maxF=Math.max(1,...funnel.map(f=>f[1]));
    const last8=Array.from({length:8},(_,i)=>{const d2=new Date();d2.setDate(d2.getDate()-(7-i)*7);const a=S().ymd(d2);
      const b=S().ymd(new Date(d2.getTime()+6*864e5));return {label:a.slice(5).replace('-','/'),n:apps.filter(x=>x.date>=a&&x.date<=b).length}});
    const maxW=Math.max(1,...last8.map(x=>x.n));
    return `${head('求职数据统计','基于真实投递与面试记录统计，不用估算')}
    <div class="cards">${KPI('投递总数',apps.length,'c-blue',I.mail)+KPI('面试记录',ivs.length,'c-purple',I.megaphone)+KPI('Offer',offered,'c-green',I.trophy)+KPI('面试转化率',(apps.length?Math.round(Math.max(interviewed,ivs.length)/apps.length*100):0)+'%','c-teal',I.chart)+KPI('简历重点成果',d.records.filter(x=>(x.tags||[]).includes('简历重点成果')).length,'c-green',I.trophy)+KPI('复盘',d.reviews.length,'c-teal',I.repeat)}</div>
    <div class="grid2">
      <div class="card"><h3 class="sectiontitle">漏斗</h3>
        ${funnel.map(([l,n])=>`<div class="fnl"><span class="fnl-l">${l}</span><div class="bar"><span style="width:${Math.round(n/maxF*100)}%"></span></div><b>${n}</b></div>`).join('')}</div>
      <div class="card"><h3 class="sectiontitle">状态分布</h3>
        ${Object.entries(stCount).map(([k,v])=>`<div class="rowitem"><span>${statusBadge(k)}</span><b>${v}</b></div>`).join('')||empty('暂无投递记录','在「投递记录」新建一条，这里会按状态统计。')}</div>
      <div class="card"><h3 class="sectiontitle">渠道分布</h3>
        ${Object.entries(chCount).map(([k,v])=>`<div class="rowitem"><span>${esc(k)}</span><b>${v}</b></div>`).join('')||empty('暂无渠道数据','投递时填上渠道，这里会按渠道汇总。')}</div>
      <div class="card"><h3 class="sectiontitle">近 8 周投递趋势</h3>
        <div class="weekbars">${last8.map(x=>`<div class="wb"><div class="wb-bar" style="height:${Math.round(x.n/maxW*100)}%"><b>${x.n}</b></div><span>${x.label}</span></div>`).join('')}</div></div>
    </div>
    <div class="card"><h3 class="sectiontitle">明细</h3>
      <div class="tablewrap keep"><table><thead><tr><th>日期</th><th>公司</th><th>岗位</th><th>渠道</th><th>状态</th></tr></thead><tbody>
      ${apps.slice(0,40).map(a=>`<tr><td>${esc(a.date||'')}</td><td>${esc(a.company||'')}</td><td>${esc(a.role||'')}</td><td>${esc(a.channel||'')}</td><td>${statusBadge(a.status||'已投递')}</td></tr>`).join('')||`<tr><td colspan="5">${empty('暂无投递记录','到「投递记录」新增一条，这里会自动列出。')}</td></tr>`}
      </tbody></table></div>
      <div class="toolbar"><button data-nav="jobs">去投递台账维护</button><button data-nav="v22-interviewcal">面试日历</button></div></div>`;
  });

  /* ============================================================
   * 六、错词本（真实逻辑）
   * ============================================================ */
  R('v22-wrongbook','英语学习中心','错词本',()=>{
    const d=db();
    const ws=(d.vocab||[]).filter(v=>(v.wrongCount>0||v.state==='错词')&&v.state!=='已掌握');
    return `${head('错词本','记录复习错误次数与最近错误日期；可标记已掌握或重新加入复习')}
    <div class="cards">${KPI('错词数',ws.length,'c-red','❌')+KPI('累计错误次数',ws.reduce((a,v)=>a+(+v.wrongCount||0),0),'c-orange',I.repeat||'')+KPI('已掌握',(d.vocab||[]).filter(v=>v.state==='已掌握').length,'c-green','✅')+KPI('词库总数',(d.vocab||[]).length,'c-teal',I.books||'')}</div>
    <div class="card"><div class="toolbar"><button data-nav="english">去词库</button><button data-nav="v22-flash">间隔复习</button><span class="muted">在闪卡复习中标记「不认识」会自动累计错误次数</span></div>
    ${ws.length?`<div class="tablewrap keep"><table><thead><tr><th>单词</th><th>释义</th><th>分类</th><th>错误次数</th><th>最近错误</th><th>操作</th></tr></thead><tbody>
      ${ws.map(v=>`<tr><td><b>${esc(v.word)}</b></td><td>${esc(v.meaning||'')}</td><td>${esc(v.category||'')}</td><td>${v.wrongCount||0}</td><td>${esc(v.lastWrong||'—')}</td>
      <td class="nowrap"><button class="small" data-action="v22-p5-word-master" data-id="${esc(v.id)}">标记已掌握</button>
      <button class="small" data-action="v22-p5-word-again" data-id="${esc(v.id)}">重新复习</button></td></tr>`).join('')}
      </tbody></table></div>`:empty('还没有错词记录','复习时标记「不认识」的词会自动进错词本。')}</div>`;
  });
  on('v22-p5-word-master',id=>{const v=db().vocab.find(x=>x.id===id);if(!v)return;const before=clone(v);v.state='已掌握';v.next=S().addDays(T(),30);
    S().logOp({source:'错词本',action:'标记已掌握',entityType:'词汇',entityId:id,before,after:clone(v),summary:v.word});save();toast('已标记为已掌握');REFRESH()});
  on('v22-p5-word-again',id=>{const v=db().vocab.find(x=>x.id===id);if(!v)return;const before=clone(v);v.state='复习中';v.next=T();v.level=0;
    S().logOp({source:'错词本',action:'重新加入复习',entityType:'词汇',entityId:id,before,after:clone(v),summary:v.word});save();toast('已重新加入今日复习');REFRESH()});

  /* ============================================================
   * 七、心得与分析（AI 问题/面试/英语结果回流查看）
   * ============================================================ */
  R('v22-insights','成果与能力管理','心得与分析',()=>{
    const arr=(db().insights||[]).slice().sort((a,b)=>String(b.date||b.createdAt||'').localeCompare(String(a.date||a.createdAt||'')));
    return `${head('心得与分析','AI 问题分析、面试辅导、英语学习结果汇总到这里，可转工作记录或移入回收站')}
    <div class="cards">${KPI('心得/分析',arr.length,'c-purple',I.bulb||'')+KPI('AI 来源',arr.filter(x=>x.source==='ai').length,'c-blue',I.robot||'')}</div>
    <div class="card">
      ${arr.length?`<div class="tablewrap keep"><table><thead><tr><th>日期</th><th>标题</th><th>内容</th><th>来源</th><th>操作</th></tr></thead><tbody>
        ${arr.map(x=>`<tr>
          <td>${esc(x.date||'')}</td>
          <td><b>${esc(x.title||'')}</b></td>
          <td>${esc(String(x.content||'').slice(0,80))}</td>
          <td>${badge(x.source==='ai'?'AI':'手动','info')}</td>
          <td class="nowrap">
            <button class="small" data-action="v22-insight-to-record" data-id="${esc(x.id)}">→ 转记录</button>
            <button class="small danger" data-action="v22-insight-del" data-id="${esc(x.id)}">删除</button>
          </td></tr>`).join('')}
        </tbody></table></div>`
      :empty('还没有心得与分析','AI 问题分析、面试辅导、英语学习结果会汇总到这里。')}
    </div>`;
  });
  on('v22-insight-to-record',id=>{
    const x=(db().insights||[]).find(y=>y.id===id);if(!x){toast('找不到这条心得');return}
    const rec={id:uid('R'),date:T(),title:String(x.title||'AI分析').slice(0,40),project:'',tags:['心得'],
      done:String(x.content||''),issue:'',public:false,createdAt:new Date().toISOString(),source:'心得回流'};
    S().ensure().records.unshift(rec);
    S().logOp({source:'心得与分析',action:'转为工作记录',entityType:'工作记录',entityId:rec.id,before:null,after:clone(rec),summary:rec.title});
    save();toast('已转成工作记录，可到「工作记录」页查看');
  });
  on('v22-insight-del',id=>{
    const x=(db().insights||[]).find(y=>y.id===id);if(!x)return;
    if(!confirm('删除这条心得/分析？将移入回收站，可恢复。'))return;
    const r=S().softDelete('心得',id,'心得删除');toast(r.msg);REFRESH();
  });

  /* ============================================================
   * 八、工作方法 / SOP（复盘可复用经验沉淀）
   * ============================================================ */
  function sopFromRetro(r){
    const parts=[r.action?('改进措施：'+r.action):'',r.lesson?('可复用经验：'+r.lesson):''].filter(Boolean);
    return {id:uid('SOP'),title:String(r.project||'复盘')+' · '+(r.goal||r.date||'未命名').slice(0,24),
      project:r.project||'',body:parts.join('\n'),source:'retro',createdAt:new Date().toISOString()};
  }
  R('v22-sops','成果与能力管理','工作方法/SOP',()=>{
    const arr=(db().sops||[]).slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    return `${head('工作方法 / SOP','从复盘沉淀的可复用方法与步骤；AI 上下文会引用已有 SOP')}
    <div class="cards">${KPI('SOP 条目',arr.length,'c-teal','📘')}</div>
    <div class="card">
      ${arr.length?arr.map(x=>`<div class="rowitem">
        <div><b>${esc(x.title||'未命名 SOP')}</b>
          <div class="muted">${esc(x.project||'')} · ${esc((x.createdAt||'').slice(0,10))}${x.source==='retro'?' · 来自复盘':''}</div>
          <div style="margin-top:6px;white-space:pre-wrap">${esc(String(x.body||''))}</div></div>
        <div class="nowrap">
          <button class="small" data-action="v22-sop-copy" data-id="${esc(x.id)}">复制</button>
          <button class="small danger" data-action="v22-sop-del" data-id="${esc(x.id)}">删除</button>
        </div></div>`).join('')
      :empty('还没有 SOP','在「项目复盘」保存时勾选「沉淀为可复用 SOP」，可复用经验会汇总到这里。')}
    </div>`;
  });
  on('v22-sop-copy',id=>{const x=(db().sops||[]).find(y=>y.id===id);if(!x)return;
    if(window.PMCP2&&window.PMCP2.copyText)window.PMCP2.copyText(x.title+'\n'+(x.body||''));toast('SOP 已复制')});
  on('v22-sop-del',id=>{const x=(db().sops||[]).find(y=>y.id===id);if(!x)return;
    if(!confirm('删除这条 SOP？将移入回收站，可恢复。'))return;
    const r=S().softDelete('SOP',id,'SOP删除');toast(r.msg);REFRESH()});
  on('v22-retro-to-sop',id=>{const r=(db().retros||[]).find(y=>y.id===id);if(!r){toast('找不到这条复盘');return}
    const sop=sopFromRetro(r);S().ensure().sops.unshift(sop);
    S().logOp({source:'项目复盘',action:'沉淀为 SOP',entityType:'SOP',entityId:sop.id,before:null,after:clone(sop),summary:sop.title});
    save();toast('已沉淀为 SOP，可到「工作方法/SOP」查看');REFRESH()});

  window.PMCP5={CFG,snapshot,snapshotText,statusBadge};
})();
