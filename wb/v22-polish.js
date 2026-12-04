/* ============================================================
 * PMC 个人智能工作台 V2.3 · 动效与视觉打磨层 (v22-polish.js)
 * 纯 CSS 增强，不改任何业务逻辑：可整体回退（删掉本文件引用即可）
 * 参照开源设计体系的做法：设计令牌 + 克制动效 + 焦点可见 + 密度切换
 * ============================================================ */
(()=>{
  const DKEY='pmc_density';
  const css=`
  /* ---------- 设计令牌：曲线 / 时长 / 层级 ---------- */
  :root{
    --ease:cubic-bezier(.22,.68,.34,1);
    --ease-spring:cubic-bezier(.2,.9,.25,1.15);
    --t-fast:120ms;--t-base:200ms;--t-slow:280ms;
    --ring:0 0 0 3px color-mix(in srgb,var(--primary) 22%,transparent);
    --lift:0 2px 4px rgba(16,24,40,.04),0 16px 34px -18px rgba(16,24,40,.28);
  }
  html[data-density="compact"]{--pad-card:11px 13px;--gap-grid:9px;font-size:14px}
  html[data-density="compact"] .card{padding:var(--pad-card)}
  html[data-density="compact"] .cards{gap:var(--gap-grid)}
  html[data-density="compact"] .rowitem{padding:7px 0}
  html[data-density="compact"] .toolbar{margin:10px 0}

  /* ---------- 卡片：轻微抬升 + 边框呼吸，不做夸张位移 ---------- */
  .card{transition:transform var(--t-base) var(--ease),box-shadow var(--t-base) var(--ease),border-color var(--t-base) var(--ease)}
  .card:hover{transform:translateY(-2px);box-shadow:var(--lift);
    border-color:color-mix(in srgb,var(--primary) 20%,var(--border))}
  .card.kpi:hover{transform:translateY(-3px)}

  /* ---------- 按钮：按下有反馈，焦点可见 ---------- */
  button{transition:transform var(--t-fast) var(--ease),background var(--t-fast) var(--ease),
    border-color var(--t-fast) var(--ease),color var(--t-fast) var(--ease),box-shadow var(--t-fast) var(--ease)}
  button:active{transform:scale(.972)}
  button.primary:hover{box-shadow:0 6px 16px -8px color-mix(in srgb,var(--primary) 65%,transparent)}
  button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,[tabindex]:focus-visible{
    outline:2px solid color-mix(in srgb,var(--primary) 60%,transparent);outline-offset:2px}

  /* ---------- 页面切换：淡入上移，短而轻 ---------- */
  .v22-main #main{animation:pmcIn var(--t-slow) var(--ease) both}
  @keyframes pmcIn{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
  .v22-crumb{animation:pmcIn var(--t-base) var(--ease) both}

  /* ---------- 侧栏：滑动指示 + 悬停位移 ---------- */
  .navitem{transition:background var(--t-fast) var(--ease),color var(--t-fast) var(--ease),transform var(--t-fast) var(--ease);position:relative}
  .navitem:hover{transform:translateX(2px)}
  .navitem.active::before{content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:3px;
    background:var(--primary);box-shadow:0 0 12px color-mix(in srgb,var(--primary) 60%,transparent)}
  .navgroup-items{transition:max-height var(--t-slow) var(--ease)}

  /* ---------- 顶栏：毛玻璃，滚动时仍有层次 ---------- */
  .v22-topbar{backdrop-filter:saturate(1.35) blur(12px);-webkit-backdrop-filter:saturate(1.35) blur(12px)}

  /* ---------- 列表行：悬停时给一条很淡的底 ---------- */
  .rowitem{transition:background var(--t-fast) var(--ease),padding-left var(--t-fast) var(--ease);border-radius:8px}
  .rowitem:hover{background:color-mix(in srgb,var(--primary) 5%,transparent)}

  /* ---------- 表格/输入：统一圆角与悬停 ---------- */
  input,select,textarea{transition:border-color var(--t-fast) var(--ease),box-shadow var(--t-fast) var(--ease)}
  input:hover,select:hover,textarea:hover{border-color:color-mix(in srgb,var(--primary) 35%,var(--border))}

  /* ---------- 骨架屏：AI 生成/加载时用 ---------- */
  .pmc-skel{background:linear-gradient(90deg,color-mix(in srgb,var(--border) 55%,transparent) 25%,
    color-mix(in srgb,var(--border) 25%,transparent) 37%,color-mix(in srgb,var(--border) 55%,transparent) 63%);
    background-size:400% 100%;animation:pmcSkel 1.3s linear infinite;border-radius:6px;height:14px;margin:8px 0}
  @keyframes pmcSkel{0%{background-position:100% 0}100%{background-position:0 0}}

  /* ---------- 徽标：给状态点加呼吸光 ---------- */
  .badge{transition:transform var(--t-base) var(--ease-spring)}
  .badge.warn{animation:pmcPulse 2.4s ease-in-out infinite}
  @keyframes pmcPulse{0%,100%{opacity:1}50%{opacity:.72}}

  /* ---------- 滚动条 ---------- */
  *{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--muted) 35%,transparent) transparent}
  ::-webkit-scrollbar{width:10px;height:10px}
  ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--muted) 30%,transparent);border-radius:8px;
    border:3px solid transparent;background-clip:content-box}
  ::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--muted) 55%,transparent);background-clip:content-box}

  /* ---------- 侧栏搜索行：搜索框 + 精简开关 ---------- */
  .v22-navsearch{display:flex;align-items:center;gap:6px}
  .v22-navsearch input{flex:1;min-width:0}
  .navcmpbtn{flex:none;width:30px;height:30px;border-radius:8px;border:1px solid var(--border);
    background:transparent;color:var(--muted);cursor:pointer;font-size:13px;line-height:1}
  .navcmpbtn:hover{color:var(--primary);border-color:color-mix(in srgb,var(--primary) 40%,var(--border))}
  .navcmpbtn.on{background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);
    border-color:color-mix(in srgb,var(--primary) 45%,var(--border))}

  /* ---------- 尊重系统"减少动效" ---------- */
  @media (prefers-reduced-motion: reduce){
    *,*::before,*::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;
      transition-duration:.001ms !important;transform:none !important}
  }
  `;
  function inject(){
    if(document.getElementById('pmcPolishCss'))return;
    const s=document.createElement('style');s.id='pmcPolishCss';s.textContent=css;
    document.head.appendChild(s);
  }
  function density(v){
    const val=v||localStorage.getItem(DKEY)||'comfortable';
    document.documentElement.dataset.density=val;
    try{localStorage.setItem(DKEY,val)}catch(e){}
    return val;
  }
  function toggleDensity(){
    const cur=document.documentElement.dataset.density==='compact'?'comfortable':'compact';
    density(cur);
    if(window.PMCSTORE&&PMCSTORE.toast)PMCSTORE.toast(cur==='compact'?'已切换紧凑密度':'已切换舒适密度');
    return cur;
  }
  inject();
  density();
  window.PMCPOLISH={density,toggleDensity,inject};
})();
