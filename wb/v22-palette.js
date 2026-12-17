/* ============================================================
 * PMC 个人智能工作台 V2.3 · 全局命令面板 (v22-palette.js)
 * 交互范式参照开源项目 cmdk（MIT）：模糊过滤 + 键盘上下选择 + 最近使用
 * 纯手写 vanilla 实现，不引入任何依赖，不联网
 * 入口：⌘K / Ctrl+K / 点击顶栏「⌘K」/ 未聚焦输入时按 "/"
 * 覆盖范围：106 个页面 · 工作记录 · 项目 · 词汇 · 短文 · 待办 · 快捷操作
 * ============================================================ */
const CSS=`
  #pmcPalette{position:fixed;inset:0;z-index:9999;display:none}
  #pmcPalette.on{display:block}
  #pmcPalette .pmp-mask{position:absolute;inset:0;background:rgba(10,14,22,.46);
    backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:pmpFade .18s ease both}
  @keyframes pmpFade{from{opacity:0}to{opacity:1}}
  #pmcPalette .pmp-dialog{position:relative;width:min(640px,92vw);margin:11vh auto 0;
    background:var(--card,var(--panel,#fff));color:var(--text,#111);
    border:1px solid color-mix(in srgb,var(--primary,#2563eb) 22%,var(--border,#e5e7eb));
    border-radius:16px;overflow:hidden;
    box-shadow:0 24px 70px -20px rgba(8,12,20,.55),0 2px 8px rgba(8,12,20,.12);
    animation:pmpPop .22s cubic-bezier(.2,.9,.25,1.1) both}
  @keyframes pmpPop{from{opacity:0;transform:translateY(-10px) scale(.985)}to{opacity:1;transform:none}}
  #pmcPalette .pmp-head{display:flex;align-items:center;gap:10px;padding:14px 16px;
    border-bottom:1px solid var(--border,#e5e7eb)}
  #pmcPalette .pmp-ico{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;
    background:color-mix(in srgb,var(--primary,#2563eb) 14%,transparent);color:var(--primary,#2563eb);
    font-size:14px;font-weight:700}
  #pmcPalette input{flex:1;border:0!important;outline:0!important;background:transparent!important;
    font-size:15px;color:inherit;padding:4px 0!important;box-shadow:none!important}
  #pmcPalette kbd{font-family:ui-monospace,Menlo,monospace;font-size:11px;padding:2px 6px;border-radius:5px;
    border:1px solid var(--border,#d1d5db);color:var(--muted,#6b7280);background:color-mix(in srgb,var(--border,#e5e7eb) 28%,transparent)}
  #pmcPalette .pmp-list{max-height:min(56vh,460px);overflow:auto;padding:8px}
  #pmcPalette .pmp-group{font-size:11px;letter-spacing:.08em;text-transform:uppercase;
    color:var(--muted,#6b7280);padding:10px 10px 6px}
  #pmcPalette .pmp-item{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:9px;cursor:pointer;
    position:relative;transition:background .12s ease,transform .12s ease}
  #pmcPalette .pmp-item.active{background:color-mix(in srgb,var(--primary,#2563eb) 12%,transparent)}
  #pmcPalette .pmp-item.active::before{content:"";position:absolute;left:3px;top:8px;bottom:8px;width:3px;
    border-radius:3px;background:var(--primary,#2563eb)}
  #pmcPalette .pi-t{font-size:14px;font-weight:600}
  #pmcPalette .pi-t mark{background:color-mix(in srgb,var(--primary,#2563eb) 24%,transparent);
    color:inherit;border-radius:3px;padding:0 1px}
  #pmcPalette .pi-s{font-size:12px;color:var(--muted,#6b7280);flex:1;overflow:hidden;
    text-overflow:ellipsis;white-space:nowrap}
  #pmcPalette .pi-go{opacity:0;font-size:12px;color:var(--primary,#2563eb)}
  #pmcPalette .pmp-item.active .pi-go{opacity:1}
  #pmcPalette .pmp-empty{padding:34px 16px;text-align:center;color:var(--muted,#6b7280);font-size:14px;line-height:1.7}
  #pmcPalette .pmp-empty span{font-size:12px;opacity:.8}
  #pmcPalette .pmp-foot{display:flex;align-items:center;gap:14px;padding:9px 14px;
    border-top:1px solid var(--border,#e5e7eb);font-size:11px;color:var(--muted,#6b7280)}
  #pmcPalette .pmp-foot span{display:flex;align-items:center;gap:4px}
  #pmcPalette .pmp-count{margin-left:auto}
  /* 顶栏入口按钮 */
  .v22-cmdbtn{display:inline-flex;align-items:center;gap:6px}
  .v22-cmdbtn .k{font-family:ui-monospace,Menlo,monospace;font-size:11px;padding:1px 5px;border-radius:4px;
    border:1px solid currentColor;opacity:.55}
  @media (max-width:640px){#pmcPalette .pmp-dialog{margin-top:6vh;width:94vw}
    #pmcPalette .pmp-foot span:nth-child(3){display:none}}
`;
window.PMCP=(()=>{
  const C=()=>window.PMC_CORE;
  const FKEY='pmc_palette_frec';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let root=null,input=null,listEl=null,active=0,items=[],openFlag=false;

  /* ---------- frecency：常用 + 近期，权重衰减 ---------- */
  function frec(){try{return JSON.parse(localStorage.getItem(FKEY)||'{}')}catch(e){return {}}}
  function bump(key){
    const f=frec(),now=Date.now(),o=f[key]||{n:0,ts:0};
    f[key]={n:(o.n||0)+1,ts:now};
    // 只留最近 60 条，防止无限膨胀
    const ks=Object.keys(f);
    if(ks.length>60){ks.sort((a,b)=>(f[a].ts||0)-(f[b].ts||0)).slice(0,ks.length-60).forEach(k=>delete f[k])}
    try{localStorage.setItem(FKEY,JSON.stringify(f))}catch(e){}
  }
  function fscore(key){
    const o=frec()[key];if(!o)return 0;
    const days=(Date.now()-o.ts)/86400000;
    return Math.min(o.n,6)*10/(1+days/3);
  }

  /* ---------- 模糊匹配：子序列 + 连续/词首加权 ---------- */
  function fuzzy(q,text){
    if(!q)return 1;
    const t=text.toLowerCase(),qq=q.toLowerCase();
    if(t===qq)return 1000;
    if(t.startsWith(qq))return 500+t.length;
    const idx=t.indexOf(qq);
    if(idx>=0)return 300-idx;
    let ti=0,score=0,streak=0;
    for(const ch of qq){
      const p=t.indexOf(ch,ti);
      if(p<0)return 0;
      streak=(p===ti&&ti>0)?streak+1:0;
      score+=10+streak*6;
      if(p===0||/[\s·\-/（(]/.test(t[p-1]||''))score+=8;
      ti=p+1;
    }
    return score;
  }

  /* ---------- 数据源 ---------- */
  function pages(){
    const out=[],nav=window.PMCV22&&PMCV22.NAVTREE;
    if(!nav)return out;
    for(const g of nav)for(const it of g.items)out.push({k:'p:'+it.id,t:it.t,sub:g.label,kind:'页面',id:it.id,p:9});
    return out;
  }
  function fromDB(){
    const c=C();if(!c||!c.db)return [];
    const d=c.db(),out=[];
    (d.vocab||[]).forEach((v,i)=>{
      if(!v||!v.word)return;
      out.push({k:'v:'+i,t:v.word,sub:(v.meaning||'')+(v.category?` · ${v.category}`:''),kind:'词汇',id:'v22-vocab',p:7});
    });
    (d.essays||[]).forEach((e,i)=>{
      if(!e||!e.title)return;
      out.push({k:'e:'+i,t:e.title,sub:`短文 · ${e.level||''} ${e.scene||''}`.trim(),kind:'短文',id:'v22-essays',p:7});
    });
    (d.records||[]).slice(0,300).forEach((r,i)=>{
      if(!r||!r.title)return;
      out.push({k:'r:'+i,t:r.title,sub:`${r.date||''} ${r.model||''}`.trim(),kind:'工作记录',id:'records',p:6});
    });
    (d.projects||[]).forEach((p0,i)=>{
      if(!p0||!p0.name)return;
      out.push({k:'j:'+i,t:p0.name,sub:'项目',kind:'项目',id:'projects',p:6});
    });
    (d.milestones||[]).forEach((m,i)=>{
      if(!m||!m.title||m.status==='已闭环')return;
      out.push({k:'m:'+i,t:m.title,sub:`待办 · ${m.due||'无截止'}`,kind:'待办',id:'v22-today-todo',p:7});
    });
    return out;
  }
  const ACTS=[
    {t:'新建工作记录',sub:'立刻记一条今天的进展',kind:'快捷操作',run:()=>window.V22ACTION&&V22ACTION('new-record'),p:9},
    {t:'开始打字默写（听写）',sub:'英语 · 听音 → 打字 → 三级提示',kind:'快捷操作',id:'v22-dictation',p:9},
    {t:'英语闪卡',sub:'单词卡片翻面练习',kind:'快捷操作',id:'v22-flash',p:8},
    {t:'今日待办',sub:'今天要推的节点',kind:'快捷操作',id:'v22-today-todo',p:9},
    {t:'AI 生成日报',sub:'用今天的记录自动汇总',kind:'快捷操作',id:'v22-ai-daily',p:8},
    {t:'AI 待办拆解',sub:'把一句话拆成可执行清单',kind:'快捷操作',id:'v22-ai-todo',p:8},
    {t:'切换深浅主题',sub:'外观与主题面板',kind:'快捷操作',run:()=>document.getElementById('v22ThemeBtn')?.click(),p:6},
    {t:'切换导航密度（舒适/紧凑）',sub:'信息密度',kind:'快捷操作',run:()=>window.PMCPOLISH&&PMCPOLISH.toggleDensity(),p:5},
    {t:'导出数据备份',sub:'本地 JSON 下载',kind:'快捷操作',run:()=>window.V22ACTION&&V22ACTION('export'),p:6},
    {t:'合并导入（只追加）',sub:'预览新增/跳过后追加，不覆盖已有',kind:'快捷操作',run:()=>window.V22ACTION&&V22ACTION('v22-merge-import'),p:6},
  ];

  /* ---------- 打开 / 关闭 ---------- */
  function build(){
    if(root)return;
    root=document.createElement('div');
    root.id='pmcPalette';
    root.innerHTML=`<div class="pmp-mask"></div>
    <div class="pmp-dialog" role="dialog" aria-modal="true" aria-label="全局命令面板">
      <div class="pmp-head"><span class="pmp-ico">⌘</span>
        <input id="pmcpInput" placeholder="搜索页面、记录、项目、词汇，或直接输入要做的事…" autocomplete="off" spellcheck="false">
        <kbd>ESC</kbd></div>
      <div class="pmp-list" id="pmcpList"></div>
      <div class="pmp-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>↵</kbd> 打开</span>
        <span><kbd>⌘K</kbd> 随时唤起</span><span class="pmp-count" id="pmcpCount"></span></div>
    </div>`;
    document.body.appendChild(root);
    input=root.querySelector('#pmcpInput');
    listEl=root.querySelector('#pmcpList');
    root.querySelector('.pmp-mask').addEventListener('click',close);
    input.addEventListener('input',()=>render(input.value));
    input.addEventListener('keydown',onKey);
    const st=document.getElementById('pmcPaletteCss');
    if(!st){
      const s=document.createElement('style');s.id='pmcPaletteCss';s.textContent=CSS;
      document.head.appendChild(s);
    }
  }
  function open(q=''){
    // 工作台的 renderApp 会整体重写 body.innerHTML，面板 DOM 会被销毁，这里按需重建
    if(root&&!root.isConnected)root=null;
    build();
    root.classList.add('on');openFlag=true;active=0;
    input.value=q;render(q);
    setTimeout(()=>input.focus(),10);
  }
  function close(){
    if(!root)return;
    root.classList.remove('on');openFlag=false;
  }

  /* ---------- 渲染 ---------- */
  function collect(q){
    const all=[...ACTS.map(a=>({...a,k:'a:'+a.t})),...pages(),...fromDB()];
    const scored=[];
    for(const it of all){
      const hay=`${it.t} ${it.sub||''} ${it.kind||''}`;
      let s=fuzzy(q,hay);
      if(!q){s=it.p*10+fscore(it.k)}
      else if(s>0){s+=fscore(it.k)*1.5+(it.p||5)}
      if(s>0)scored.push({it,s});
    }
    scored.sort((a,b)=>b.s-a.s);
    return scored.slice(0,60).map(x=>x.it);
  }
  function render(q){
    if(!listEl)return;
    items=collect(q.trim());
    active=0;
    if(!items.length){
      listEl.innerHTML=`<div class="pmp-empty">没找到「${esc(q)}」<br><span>试试页面名、记录标题、单词，或"新建"</span></div>`;
      document.getElementById('pmcpCount').textContent='';
      return;
    }
    let html='',lastKind='',shown=0;
    items.forEach((it,i)=>{
      if(it.kind!==lastKind){
        lastKind=it.kind;
        html+=`<div class="pmp-group">${esc(it.kind)}</div>`;
      }
      html+=`<div class="pmp-item ${i===0?'active':''}" data-i="${i}">
        <span class="pi-t">${hl(it.t,q)}</span>
        ${it.sub?`<span class="pi-s">${esc(it.sub)}</span>`:''}
        <span class="pi-go">↵</span></div>`;
      shown++;
    });
    listEl.innerHTML=html;
    document.getElementById('pmcpCount').textContent=`${shown} 项`;
    listEl.querySelectorAll('.pmp-item').forEach(el=>{
      el.addEventListener('mouseenter',()=>setActive(+el.dataset.i));
      el.addEventListener('click',()=>run(+el.dataset.i));
    });
  }
  function hl(text,q){
    if(!q)return esc(text);
    const i=text.toLowerCase().indexOf(q.toLowerCase());
    if(i<0)return esc(text);
    return esc(text.slice(0,i))+'<mark>'+esc(text.slice(i,i+q.length))+'</mark>'+esc(text.slice(i+q.length));
  }
  function setActive(i){
    active=i;
    const els=listEl.querySelectorAll('.pmp-item');
    els.forEach((el,k)=>el.classList.toggle('active',k===i));
    const el=els[i];if(el)el.scrollIntoView({block:'nearest'});
  }
  function onKey(e){
    if(e.key==='ArrowDown'){e.preventDefault();setActive(Math.min(active+1,items.length-1))}
    else if(e.key==='ArrowUp'){e.preventDefault();setActive(Math.max(active-1,0))}
    else if(e.key==='Enter'){e.preventDefault();run(active)}
    else if(e.key==='Escape'){e.preventDefault();close()}
  }
  function run(i){
    const it=items[i];if(!it)return;
    bump(it.k);
    close();
    if(it.run){setTimeout(()=>it.run(),60);return}
    if(it.id&&window.PMCV22){
      // 词汇/短文/记录/项目：跳页顺带把关键词填进该页搜索框
      const kw=(it.kind==='词汇'||it.kind==='短文'||it.kind==='工作记录')?it.t:'';
      PMCV22.navigate(it.id);
      if(kw){
        setTimeout(()=>{
          const s=document.querySelector('#main input[type="search"],#main input[placeholder*="搜索"]');
          if(s){s.value=kw;s.dispatchEvent(new Event('input',{bubbles:true}))}
        },220);
      }
    }
  }

  /* ---------- 全局快捷键 ---------- */
  window.addEventListener('keydown',e=>{
    const mod=e.metaKey||e.ctrlKey;
    if(mod&&(e.key==='k'||e.key==='K')){e.preventDefault();openFlag?close():open();return}
    if(openFlag&&e.key==='Escape'){close();return}
    if(e.key==='/'&&!openFlag){
      const t=e.target,tag=(t.tagName||'').toLowerCase();
      if(tag==='input'||tag==='textarea'||t.isContentEditable)return;
      e.preventDefault();open();
    }
  },true);

  return {open,close,get isOpen(){return openFlag}};
})();
