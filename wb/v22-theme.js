/* ============================================================
 * PMC 个人智能工作台 V2.2 · 主题引擎 (v22-theme.js)
 * CSS Variables 统一控制全局主题：7 内置主题 + 自定义 + 跟随系统
 * 持久化：localStorage 'pmc_v22_theme'（桌面/手机端同一浏览器同步）
 * ============================================================ */
window.PMCT=(()=>{
  const KEY='pmc_v22_theme';
  const THEMES={
    business:{name:'商务蓝',dark:false,primary:'#2563eb',accent:'#7c3aed',ok:'#16a34a',warn:'#f59e0b',bad:'#dc2626',info:'#0891b2',bg:'#eef2f7',panel:'#ffffff',text:'#1e293b',muted:'#64748b',border:'#e2e8f0',side:'#1d3557',side2:'#26405e',sideText:'#dbe7f4'},
    vibrant:{name:'活力蓝紫',dark:false,primary:'#4f46e5',accent:'#a855f7',ok:'#16a34a',warn:'#f59e0b',bad:'#e11d48',info:'#06b6d4',bg:'#eef0fb',panel:'#ffffff',text:'#25254f',muted:'#63667f',border:'#e3e4f0',side:'#312e81',side2:'#3b38a8',sideText:'#e2e0ff'},
    green:{name:'清新绿',dark:false,primary:'#059669',accent:'#7c3aed',ok:'#16a34a',warn:'#d97706',bad:'#dc2626',info:'#0891b2',bg:'#edf5f1',panel:'#ffffff',text:'#1b332c',muted:'#5c7468',border:'#dceae2',side:'#14532d',side2:'#1d6a41',sideText:'#d7efe1'},
    orange:{name:'暖橙色',dark:false,primary:'#ea580c',accent:'#7c3aed',ok:'#16a34a',warn:'#d97706',bad:'#dc2626',info:'#0891b2',bg:'#fbf2ea',panel:'#ffffff',text:'#3a2a20',muted:'#7a6a5d',border:'#efe0d3',side:'#7c2d12',side2:'#93402a',sideText:'#f7e4d7'},
    gray:{name:'商务灰',dark:false,primary:'#475569',accent:'#7c3aed',ok:'#16a34a',warn:'#d97706',bad:'#dc2626',info:'#0891b2',bg:'#f1f3f6',panel:'#ffffff',text:'#2b3643',muted:'#67748a',border:'#e2e6ec',side:'#334155',side2:'#3f4f63',sideText:'#d9e1ea'},
    dark:{name:'暗色模式',dark:true,primary:'#3b82f6',accent:'#a78bfa',ok:'#4ade80',warn:'#fbbf24',bad:'#f87171',info:'#22d3ee',bg:'#0f172a',panel:'#1e293b',text:'#e2e8f0',muted:'#94a3b8',border:'#334155',side:'#0b1222',side2:'#132033',sideText:'#c7d4e4'},
    auto:{name:'跟随系统',auto:true}
  };
  let state={id:'business',custom:null};   // custom:{primary,bg,text} 可选覆盖
  try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&THEMES[s.id])state={id:s.id,custom:s.custom||null}}catch{}
  const resolve=()=>state.id==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?THEMES.dark:THEMES.business):THEMES[state.id];
  function apply(){
    const t=resolve(),r=document.documentElement.style;
    document.documentElement.dataset.theme=t.dark?'dark':'light';
    const set=(k,v)=>v?r.setProperty(k,v):r.removeProperty(k);
    set('--primary',t.primary);set('--accent',t.primary);set('--accent-2',t.accent);
    set('--ok',t.ok);set('--good',t.ok);set('--warn',t.warn);set('--bad',t.bad);set('--info',t.info);
    set('--bg',t.bg);set('--panel',t.panel);set('--text',t.text);set('--muted',t.muted);set('--border',t.border);
    set('--side',t.side);set('--side2',t.side2);set('--side-text',t.sideText);
    set('--primary-soft',t.dark?'rgba(59,130,246,.18)':'rgba(37,99,235,.09)');
    // 自定义覆盖（外观与主题设置页）
    if(state.custom){
      set('--primary',state.custom.primary||t.primary);set('--accent',state.custom.primary||t.primary);
      set('--bg',state.custom.bg||t.bg);set('--text',state.custom.text||t.text);
    }
  }
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}}
  function setId(id){if(!THEMES[id])return false;state.id=id;apply();persist();return true}
  function setCustom(c){state.custom=c&&Object.values(c).some(Boolean)?{primary:c.primary||null,bg:c.bg||null,text:c.text||null}:null;apply();persist()}
  function reset(){state={id:'business',custom:null};apply();persist()}
  const isDark=()=>resolve().dark;
  apply();
  if(state.id==='auto'){try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',apply)}catch{}}
  return {THEMES,resolve,get:()=>({...state}),setId,setCustom,reset,apply,isDark};
})();
