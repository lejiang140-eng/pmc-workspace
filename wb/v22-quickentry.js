/* ============================================================
 * PMC 个人智能工作台 · P1-2 快捷录入（随手记一条）
 * 位置：快捷操作页顶部卡片（#v22QuickEntry），不弹窗
 * 原则：只写一条真实记录，字段与「新增工作记录」一致；
 *       不改数据库结构、不调 AI、不新增集合。
 * 依赖：window.PMCSTORE（db / save / logOp / renderApp / toast）
 * 加载顺序：晚于 wb/v22-core.js（包装 V22ACTION 分发器）。
 * ============================================================ */
(() => {
  const S = window.PMCSTORE;
  if (!window.PMCV22 || !S || !S.db || !S.save) return;
  const today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const uid = () => 'R' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase();
  const val = id => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
  const say = m => { try { S.toast(m); } catch (e) {} };
  let busy = false;

  function focusTitle(clear) {
    setTimeout(() => {
      const t = document.getElementById('qeTitle');
      if (!t) return;
      if (clear) t.value = '';
      try { t.focus(); } catch (e) {}
    }, 60);
  }

  function saveOne() {
    if (busy) return;
    busy = true;
    setTimeout(() => { busy = false; }, 400);
    const title = val('qeTitle');
    if (!title) {
      say('先写一句话，再点「记下」');
      focusTitle(false);
      return;
    }
    const project = val('qeProject').slice(0, 60);
    const tags = val('qeTags').split(/[,，\s、]+/).filter(Boolean).slice(0, 8).join(',');
    const rec = {
      id: uid(), date: today(), title: title.slice(0, 80), project,
      tags, done: '', learn: '', insight: '', issue: '',
      public: false, createdAt: new Date().toISOString()
    };
    const d = S.db();
    d.records = d.records || [];
    d.records.unshift(rec);
    try { S.logOp({ entityType: '工作记录', entityId: rec.id, before: null, after: rec, action: '新建', summary: '快捷录入「' + rec.title + '」' }); } catch (e) {}
    S.save();
    try { S.renderApp(); } catch (e) {}
    say('已记下：' + rec.title);
    focusTitle(true);
  }

  const oldAction = window.V22ACTION;
  window.V22ACTION = function (a, idv) {
    if (a === 'v22-qe-save') { saveOne(); return; }
    return oldAction ? oldAction(a, idv) : undefined;
  };

  document.addEventListener('keydown', e => {
    const t = e.target;
    if (!t || !t.id) return;
    if (t.id !== 'qeTitle' && t.id !== 'qeProject' && t.id !== 'qeTags') return;
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveOne(); }
  });

  window.PMCQE = { save: saveOne, version: 'V3.5.30' };
})();
