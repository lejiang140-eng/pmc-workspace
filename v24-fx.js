/* ============================================================
 * PMC 个人智能工作台 V2.4 · 外壳细节 (v24-fx.js)
 * 版本徽标 / 侧栏角标 / 主题切换 / 一句话 chips / 移动端抽屉
 *
 * 设计约束（V2.4 修复）：本文件**不再使用 MutationObserver**。
 * 原因：renderApp() 会用 document.body.innerHTML 整体重建外壳，
 * 观察者回调里再插节点会与 V2.2 的 AI 悬浮球观察者互相触发，
 * 形成 microtask 死循环，整页白屏卡死（已实测复现）。
 * 现在改为：事件驱动（导航/渲染钩子）+ 轻量 800ms 自检，
 * 所有绘制函数幂等，只在“确实缺东西”时写 DOM。
 * ============================================================ */
(()=>{
  const KEY='pmc_v24_theme';
  const THEMES=[['blue','商务蓝'],['violet','蓝紫'],['green','清新绿'],['amber','暖橙'],['gray','浅灰'],['dark','暗色']];
  /* 旧主题引擎（设置页）→ V2.4 调色板，保证两处入口不打架 */
  const FROM_PMCT={business:'blue',vibrant:'violet',green:'green',orange:'amber',gray:'gray',dark:'dark'};
  const TO_PMCT={blue:'business',violet:'vibrant',green:'green',amber:'orange',gray:'gray',dark:'dark'};
  /* PMCT.apply() 写在 <html style> 上的行内变量会盖掉设计令牌，取回控制权时必须清掉 */
  const PMCT_VARS=['--primary','--accent','--accent-2','--ok','--good','--warn','--bad','--info',
    '--bg','--panel','--text','--muted','--border','--side','--side2','--side-text','--primary-soft'];

  let painting=false;
  /* 正式版已关闭调试开关（原 ?fx=hook,timer,badge,theme 仅用于定位卡死问题） */
  const _off=new Set();

  function clearInlineTheme(){
    const s=document.documentElement.style;
    PMCT_VARS.forEach(k=>s.removeProperty(k));
  }

  function currentTheme(){
    const t=document.documentElement.getAttribute('data-v24-theme');
    return THEMES.some(x=>x[0]===t)?t:'blue';
  }

  function applyTheme(t){
    if(!THEMES.some(x=>x[0]===t))t='blue';
    document.documentElement.setAttribute('data-theme',t);
    document.documentElement.setAttribute('data-v24-theme',t);
    clearInlineTheme();
    try{localStorage.setItem(KEY,t)}catch(e){}
    /* 同步旧主题引擎的状态，避免“设置页显示商务蓝、界面是暖橙”；
       注意顺序：PMCT.apply() 会把 data-theme 改回 light/dark，所以要在它之后再写回我们的属性 */
    try{
      const want=TO_PMCT[t];
      if(window.PMCT&&PMCT.get&&want&&PMCT.get().id!==want){
        PMCT.setId(want);
        document.documentElement.setAttribute('data-theme',t);
        clearInlineTheme();
      }
    }catch(e){}
    const sel=document.getElementById('v24ThemeSel');
    if(sel&&sel.value!==t)sel.value=t;
  }

  function badgeCounts(){
    try{
      const d=window.PMCSTORE.db(),t=window.PMCSTORE.TODAY();
      const todo=[];
      (d.milestones||[]).forEach(x=>{if(x.status!=='已闭环'&&x.due&&x.due<t)todo.push(1)});
      (d.plans||[]).forEach(x=>{if(x.status!=='完成'&&x.due&&x.due<=t)todo.push(1)});
      const vocab=(d.vocab||[]).filter(x=>x.next&&x.next<=t).length;
      return {todo:todo.length,vocab};
    }catch(e){return {todo:0,vocab:0}}
  }

  /* 只处理真实导航项上的角标；文字一致就不写，避免无谓重排 */
  function setNavBadge(navId,n,color){
    document.querySelectorAll('.navitem[data-nav="'+navId+'"]').forEach(item=>{
      let b=item.querySelector('.badge');
      if(n>0){
        if(!b){b=document.createElement('span');b.className='badge';item.appendChild(b)}
        const txt=String(n);
        if(b.textContent!==txt)b.textContent=txt;
        const css='margin-left:auto;font-size:10px;border-radius:999px;padding:1px 6px;background:'+(color==='ok'?'var(--ok-weak)':'var(--warn-weak)')+';color:'+(color==='ok'?'var(--ok)':'var(--warn)');
        if(b.getAttribute('data-s')!==css){b.setAttribute('data-s',css);b.style.cssText=css}
      }else if(b){b.remove()}
    });
  }

  function injectThemePicker(){
    if(document.getElementById('v24ThemeSel'))return false;
    const actions=document.querySelector('.v22-topactions');
    if(!actions)return false;
    const wrap=document.createElement('span');
    wrap.className='v24-theme';
    wrap.innerHTML='<select id="v24ThemeSel" title="外观主题">'+THEMES.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')+'</select>';
    actions.insertBefore(wrap,actions.firstChild);
    /* 外壳重绘会重建这个 select，必须把当前主题写回，否则界面是暗色、下拉还停在第一个选项 */
    wrap.querySelector('select').value=currentTheme();
    wrap.querySelector('select').addEventListener('change',e=>applyTheme(e.target.value));
    return true;
  }

  function stampVersion(){
    document.querySelectorAll('.v22-brand .ver').forEach(v=>{if(v.textContent.trim()!=='V3.5.35')v.textContent='V3.5.35'});
  }

  /* 幂等绘制：缺什么补什么，已对就不碰 */
  function paint(){
    if(painting)return;
    painting=true;
    try{
      stampVersion();
      injectThemePicker();
      const c=badgeCounts();
      setNavBadge('v22-today-todo',c.todo,'warn');
      setNavBadge('v22-flash',c.vocab,'ok');
    }catch(e){/* 绘制失败不影响业务功能 */}
    finally{painting=false}
  }

  let raf=null;
  function schedule(){
    if(raf)return;
    raf=requestAnimationFrame(()=>{raf=null;paint()});
  }

  function bindChips(){
    if(bindChips._done)return;bindChips._done=true;
    document.addEventListener('click',e=>{
      const chip=e.target.closest&&e.target.closest('[data-v24ask],[data-v23ask]');
      if(chip){
        e.preventDefault();
        const txt=chip.getAttribute('data-v24ask')||chip.getAttribute('data-v23ask')||'';
        if(window.PMCComposer&&window.PMCComposer.focus){
          window.PMCComposer.focus();
          const ta=document.getElementById('ccInput');
          if(ta){ta.value=txt;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.focus();
            ta.setSelectionRange(txt.length,txt.length)}
        }
        return;
      }
      /* 移动端抽屉 */
      const menu=e.target.closest&&e.target.closest('#v22MenuBtn,[data-mtab="__menu"]');
      if(menu){const s=document.getElementById('v22Sidebar');if(s)s.classList.toggle('open');return}
      const side=document.getElementById('v22Sidebar');
      if(side&&side.classList.contains('open')&&!side.contains(e.target)&&!e.target.closest('#v22MenuBtn')){
        side.classList.remove('open');
      }
      /* 任何导航/动作点击后补一次绘制（不拦截事件） */
      if(e.target.closest&&e.target.closest('.navitem,.gbtn,[data-nav],[data-action],.tbtn'))setTimeout(paint,80);
    },true);
  }

  /* 钩住公开渲染入口：导航后立刻补绘制（内部调用另有自检兜底） */
  function hookRender(){
    const N=window.PMCV22;
    if(!N||N.__v24hooked)return;
    N.__v24hooked=true;
    ['navigate','renderApp','renderMain'].forEach(k=>{
      const f=N[k];
      if(typeof f!=='function')return;
      N[k]=function(){const r=f.apply(this,arguments);schedule();return r};
    });
  }

  function boot(){
    try{if(!_off.has('theme'))applyTheme(localStorage.getItem(KEY)||currentTheme()||'blue')}catch(e){}
    bindChips();
    if(!_off.has('hook'))hookRender();
    if(!_off.has('paint'))paint();
    setTimeout(()=>{if(!_off.has('hook'))hookRender();if(!_off.has('paint'))paint()},300);
    setTimeout(()=>{if(!_off.has('paint'))paint()},1200);
    /* 廉价的兜底自检：只查 id 是否存在，不写 DOM 就不产生新任务 */
    if(!_off.has('timer'))setInterval(()=>{
      if(!document.getElementById('v24ThemeSel'))paint();
      else if(!document.querySelector('.v22-brand .ver'))stampVersion();
    },1200);
    window.addEventListener('load',()=>{if(!_off.has('hook'))hookRender();paint()});
  }

  window.PMCV24={applyTheme,themes:THEMES,paint,
    get theme(){return currentTheme()}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();

