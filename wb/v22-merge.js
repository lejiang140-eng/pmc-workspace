/* ============================================================
 * PMC 工作台 · 合并导入（只追加） (v22-merge.js)
 * 与「导入备份」的区别：不覆盖、不全量替换，只做三件事——
 *   1) 读文件 → 2) 预览新增/跳过（去重报告）→ 3) 确认后按 id 追加
 * 写入前自动留「合并前快照」到 localStorage，合并后提供「撤销本次合并」。
 * 依赖：app.js(PMC_CORE) + v22-store.js(PMCSTORE)
 * ============================================================ */
(() => {
  const C = () => window.PMC_CORE;
  const S = () => window.PMCSTORE;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => C().toast(m);

  const COLS = [
    { key: 'projects', label: '项目', name: x => x.name || x.id, sub: x => [x.brand, x.category, x.stage].filter(Boolean).join(' · '), fp: x => [x.name || '', x.brand || '', x.sku || ''].join('|') },
    { key: 'milestones', label: '节点', name: x => x.title || x.id, sub: x => [x.projectName, x.model, x.due].filter(Boolean).join(' · '), fp: x => [x.projectName || '', x.title || '', x.due || ''].join('|') },
    { key: 'records', label: '记录', name: x => x.title || x.id, sub: x => [x.date, x.project].filter(Boolean).join(' · '), fp: x => [x.date || '', x.title || '', x.project || ''].join('|') },
    { key: 'changes', label: '变更', name: x => x.title || x.id, sub: x => [x.projectName, x.date].filter(Boolean).join(' · '), fp: x => [x.projectName || '', x.title || '', x.date || ''].join('|') }
  ];

  function newId(col) { return 'MRG-' + col + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase() }

  /* 从文件里取集合：兼容 pmc-merge-v1 数据包 与 备份 JSON（裸库/带 backupDate） */
  function normalizeSource(x) {
    if (!x || typeof x !== 'object') return null;
    const src = {};
    COLS.forEach(c => { if (Array.isArray(x[c.key])) src[c.key] = x[c.key] });
    const n = Object.keys(src).reduce((a, k) => a + src[k].length, 0);
    if (!n) return null;
    return { src, schema: x.schema || (x.backupDate ? 'backup' : 'bare'), version: x.version || '', total: n };
  }

  /* 计划：逐条判定 新增 / 跳过（重复 id / 内容重复） */
  function buildPlan(src) {
    const d = S().db();
    const plan = {};
    COLS.forEach(c => {
      const list = src[c.key] || [];
      if (!list.length) return;
      const ids = new Set((d[c.key] || []).map(i => i.id));
      const fps = new Set((d[c.key] || []).map(c.fp));
      const added = [], skipped = [];
      const localIds = new Set();
      list.forEach(it => {
        if (!it || typeof it !== 'object') return;
        const fp = c.fp(it);
        const hasId = it.id && String(it.id).trim();
        if (hasId && ids.has(it.id)) {
          const same = (d[c.key] || []).find(e => e.id === it.id);
          const diff = same && c.fp(same) !== fp;
          skipped.push({ name: c.name(it), reason: diff ? 'id 已存在（内容不同，未覆盖）' : 'id 已存在' });
          return;
        }
        if (fps.has(fp) || localIds.has(fp)) {
          skipped.push({ name: c.name(it), reason: '内容重复（按 ' + (c.key === 'projects' ? '项目名+品牌' : c.key === 'milestones' ? '项目+节点+截止' : '日期+标题+项目') + ' 判重）' });
          return;
        }
        const item = Object.assign({}, it);
        if (!hasId) item.id = newId(c.key);
        if ('public' in item) item.public = !!item.public;
        localIds.add(fp);
        added.push(item);
      });
      plan[c.key] = { label: c.label, added, skipped };
    });
    return plan;
  }

  function summaryRow(k) {
    const p = plan[k];
    const bad = p.skipped.length;
    return `<label class="ctxitem"><input type="checkbox" data-mrgcol value="${k}" checked>
      <span><em>${esc(p.label)}</em>新增 <b>${p.added.length}</b> 条${bad ? ` · 跳过 ${bad} 条` : ''}</span></label>`;
  }

  let plan = null, sourceInfo = null;

  function renderDialog(plan, sourceInfo) {
    const totalAdd = Object.values(plan).reduce((a, p) => a + p.added.length, 0);
    const totalSkip = Object.values(plan).reduce((a, p) => a + p.skipped.length, 0);
    const detail = k => {
      const p = plan[k];
      const addRows = p.added.slice(0, 6).map(x => `<div class="rowitem"><b>${esc(COLS.find(c => c.key === k).name(x))}</b><span class="muted">${esc(COLS.find(c => c.key === k).sub(x))}</span></div>`).join('');
      const skipRows = p.skipped.slice(0, 8).map(x => `<div class="rowitem"><b>${esc(x.name)}</b><span class="muted">${esc(x.reason)}</span></div>`).join('');
      return `<details style="margin:6px 0"><summary class="muted">${esc(p.label)}明细（新增 ${p.added.length} / 跳过 ${p.skipped.length}）</summary>
        ${addRows || '<div class="muted">无新增</div>'}${p.added.length > 6 ? `<div class="muted">…共 ${p.added.length} 条</div>` : ''}
        ${skipRows ? `<div class="muted" style="margin-top:6px">已跳过（前 8 条）</div>${skipRows}` : ''}</details>`;
    };
    const html = `
      <div class="notice">文件：<b>${esc(sourceInfo.schema)}</b> · 共 ${sourceInfo.total} 条。合并只<b>追加</b>新条目，<b>不会覆盖或删除</b>已有数据；写入前自动留一份合并前快照。</div>
      <div class="ctxwrap" style="margin:10px 0">${Object.keys(plan).map(summaryRow).join('')}</div>
      <div class="card" style="padding:10px 12px">
        <div><b>本次合计：新增 ${totalAdd} 条 · 跳过 ${totalSkip} 条</b></div>
        <div class="muted" style="margin-top:4px">去重口径：先按 id，再按内容指纹（项目＝名称+品牌，节点＝项目+节点+截止，记录＝日期+标题+项目）。</div>
      </div>
      ${Object.keys(plan).map(detail).join('')}
      <div class="toolbar"><button class="primary" id="mrg-ok" ${totalAdd ? '' : 'disabled'}>开始合并（只追加 ${totalAdd} 条）</button><button id="mrg-cancel">取消</button></div>`;
    const m = C().modal({ title: '合并导入（只追加）', html });
    m.querySelector('#mrg-cancel').onclick = () => m.remove();
    m.querySelector('#mrg-ok').onclick = () => {
      const keys = Array.from(m.querySelectorAll('[data-mrgcol]:checked')).map(e => e.value);
      const pick = Object.assign({}, plan);
      Object.keys(pick).forEach(k => { if (keys.indexOf(k) < 0) delete pick[k] });
      m.remove();
      apply(pick);
    };
  }

  let lastMerge = null; // {key, ids:{col:[...]}, ts}

  function apply(pick) {
    const d = S().db();
    const ts = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
    const snapKey = 'pmc_premerge_' + ts;
    let snapOk = true;
    try { localStorage.setItem(snapKey, JSON.stringify(d)) } catch (e) { snapOk = false }
    const ids = {};
    const counts = {};
    Object.keys(pick).forEach(k => {
      const p = pick[k];
      const arr = Array.isArray(d[k]) ? d[k] : (d[k] = []);
      ids[k] = [];
      p.added.forEach(it => {
        arr.unshift(it);
        ids[k].push(it.id);
      });
      counts[k] = p.added.length;
    });
    if (window.PMCSTORE && PMCSTORE.logOp) {
      try { PMCSTORE.logOp({ source: 'merge-import', action: '合并导入', entityType: 'merge', entityId: snapKey, after: ids, summary: Object.keys(counts).map(k => (pick[k].label) + ' ' + counts[k]).join(' / ') }) } catch (e) { }
    }
    S().save();
    lastMerge = { key: snapKey, ids, ts };
    C().render();
    toast('合并完成：' + Object.keys(counts).map(k => pick[k].label + ' ' + counts[k] + ' 条').join('，'));
    report(pick, counts, snapKey, snapOk, ids);
  }

  function report(pick, counts, snapKey, snapOk, ids) {
    const rows = Object.keys(counts).map(k => `<div class="rowitem"><b>${esc(pick[k].label)}</b><span>新增 ${counts[k]} 条</span></div>`).join('');
    const html = `<div class="notice">已追加写入并保存。合并前快照：<code>${esc(snapKey)}</code>${snapOk ? '' : '（空间不足，快照未写入，建议立即导出完整备份）'}</div>
      ${rows}
      <div class="muted" style="margin-top:6px">合并是追加操作，已有条目的内容不会被改写。若要回退，可直接删除本次新增条目。</div>
      <div class="toolbar"><button id="mrg-undo">撤销本次合并</button><button class="primary" id="mrg-close">知道了</button></div>`;
    const m = C().modal({ title: '合并导入结果', html });
    m.querySelector('#mrg-close').onclick = () => m.remove();
    m.querySelector('#mrg-undo').onclick = () => {
      const d = S().db();
      let removed = 0;
      Object.keys(ids).forEach(k => {
        const arr = Array.isArray(d[k]) ? d[k] : [];
        const set = new Set(ids[k]);
        for (let i = arr.length - 1; i >= 0; i--) { if (set.has(arr[i].id)) { arr.splice(i, 1); removed++ } }
      });
      S().save(); C().render(); m.remove();
      toast('已撤销本次合并，删除 ' + removed + ' 条');
    };
  }

  function open() {
    document.querySelectorAll('input[data-mrg]').forEach(x => x.remove());
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = '.json,application/json';
    i.dataset.mrg = '1';
    i.style.display = 'none';
    document.body.appendChild(i);
    i.onchange = () => {
      const f = i.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        let x = null;
        try { x = JSON.parse(r.result) } catch (e) { toast('文件不是合法 JSON'); return }
        sourceInfo = normalizeSource(x);
        if (!sourceInfo) { toast('文件里没有可合并的项目/节点/记录'); return }
        plan = buildPlan(sourceInfo.src);
        renderDialog(plan, sourceInfo);
        try { i.remove() } catch (e) { }
      };
      r.onerror = () => { toast('文件读取失败'); try { i.remove() } catch (e) { } };
      r.readAsText(f);
    };
    i.click();
  }

  window.PMCMERGE = { open, buildPlan, normalizeSource };
  if (window.PMCSTORE && PMCSTORE.on) PMCSTORE.on('v22-merge-import', () => open());
})();
