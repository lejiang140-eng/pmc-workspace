/* ============================================================
 * PMC 工作台 · P4.1.3 待办智能提取（v22-p3.js）
 * 只读扫描：工作记录(问题/措施) / 未闭环节点缺口 / 逾期计划 /
 *           已采纳群消息研判 / 未关闭需求与订单
 * 规则去重 + 本地优先级建议 → 候选区人工勾选 → 确认后写入 milestones
 * 边界：不新增集合、不新增字段、不改已有待办（只新增，不删不改不闭环）
 * ============================================================ */
(() => {
  const S = () => window.PMCSTORE, N = () => window.PMCV22, C = () => window.PMC_CORE;
  const db = () => S().db(), save = () => S().save(), toast = m => S().toast(m);
  const esc = s => S().esc(s), uid = p => S().uid(p), TODAY = () => S().TODAY();
  const on = (a, fn) => S().on(a, fn);
  const KEY = 'pmc_v22_p3_candidates';
  let state = null;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { state = null; }
  const persist = () => { try { state ? localStorage.setItem(KEY, JSON.stringify(state)) : localStorage.removeItem(KEY); } catch (e) {} };
  const refresh = () => N().renderMain();

  /* ---------- 归一化（去空格/标点/常见前缀，转小写） ---------- */
  function norm(t) {
    let s = String(t || '').toLowerCase()
      .replace(/[\s\u3000]+/g, '')
      .replace(/[，。、；：,.;:!?！？（）()［］\[\]【】《》<>"'“”‘’·…—\-+/]/g, '');
    /* 连续前缀（如“请补齐…”）需反复剥离，否则同一事项不同写法会漏判重 */
    const pre = /^(请|继续|跟进一下|跟进|补充一下|补充|补齐|补|催|确认一下|确认|推动)/;
    for (let k = 0; k < 3; k++) { if (!pre.test(s)) break; s = s.replace(pre, ''); }
    return s.slice(0, 60);
  }
  /* ---------- 本地优先级建议 ---------- */
  function priority(due) {
    if (!due) return 'P2';
    const t = TODAY();
    if (due < t) return 'P0';
    if (due === t) return 'P0';
    const d3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    if (due <= d3) return 'P1';
    return 'P2';
  }
  const hasAct = s => /待|需|要|跟进|确认|提交|补齐|补|回复|协调|对齐|催|处理|闭环|推进|核对/i.test(String(s || ''));
  const doneWord = s => /^(已|完成|已完成)/.test(String(s || ''));

  /* ---------- 跨来源抽取 ---------- */
  function collect() {
    const d = S().ensure ? S().ensure() : db();
    const t = TODAY(), cut = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    const out = [];
    const push = (o) => { if (o && o.title && String(o.title).trim()) out.push(o); };

    /* 1) 工作记录：措施未完成 / 问题描述里含行动词 */
    (d.records || []).filter(x => !x.date || x.date >= cut).forEach(r => {
      const act = String(r.action || '').trim(), iss = String(r.issue || '').trim();
      if (act && !doneWord(act)) {
        push({ title: act, projectName: r.project || '', srcType: 'records', srcId: r.id, srcLabel: '记录·措施',
          note: `${r.date || ''} ${r.title || ''}｜措施：${act}`, kind: '记录' });
      } else if (iss && hasAct(iss)) {
        push({ title: iss, projectName: r.project || '', srcType: 'records', srcId: r.id, srcLabel: '记录·问题',
          note: `${r.date || ''} ${r.title || ''}｜问题：${iss}`, kind: '记录' });
      }
    });

    /* 2) 未闭环节点：缺口即待办；逾期且无缺口则“推动闭环” */
    (d.milestones || []).filter(x => x.status !== '已闭环').forEach(m => {
      const gap = String(m.gap || '').trim();
      if (gap) {
        push({ title: gap, projectName: m.projectName || '', due: m.due || '', srcType: 'milestones', srcId: m.id, srcLabel: '节点·缺口',
          note: `${m.title || m.model || ''}｜缺口：${gap}`, kind: '节点' });
      } else if (m.due && m.due < t) {
        push({ title: `推动「${m.title || m.model || ''}」闭环`, projectName: m.projectName || '', due: m.due,
          srcType: 'milestones', srcId: m.id, srcLabel: '节点·逾期', note: `${m.title || ''}｜到期 ${m.due}`, kind: '节点' });
      }
    });

    /* 3) 逾期未完成的计划 */
    (d.plans || []).filter(x => x.status !== '完成' && x.due && x.due <= t).forEach(p => {
      push({ title: `完成计划「${p.name || ''}」`, projectName: p.project || '', due: p.due,
        srcType: 'plans', srcId: p.id, srcLabel: '计划·逾期', note: `${p.name || ''}｜到期 ${p.due}`, kind: '计划' });
    });

    /* 4) 已采纳但未转出的群消息研判（todo） */
    const msgs = d.chatMessages || [];
    (d.chatJudgments || []).filter(j => j.type === 'todo' && j.status === 'accepted' && !j.convertedRecordId).forEach(j => {
      const f = j.fields || {};
      const ts = (msgs.find(m => m.id === j.messageId) || {});
      const title = f.item || f.task || f.title || String(ts.content || '').slice(0, 44);
      push({ title, projectName: '', srcType: 'chat', srcId: j.id, srcLabel: '群消息·研判',
        note: `${ts.sender || '群消息'}｜${String(ts.content || '').slice(0, 80)}`, kind: '群消息' });
    });

    /* 5) 未关闭的需求与订单 */
    (d.demands || []).filter(x => x.status && !/关闭|完成|已结/.test(x.status)).forEach(x => {
      const nm = x.name || x.title || x.demand || '';
      const due = x.due || x.needDate || '';
      if (!due || due > new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)) return;
      push({ title: `跟进需求「${nm}」`, projectName: x.project || x.projectName || '', due,
        srcType: 'demands', srcId: x.id, srcLabel: '需求·未关闭', note: `${nm}｜状态 ${x.status}`, kind: '需求' });
    });

    /* 归一化 + 去重（键含项目，跨项目不合并） */
    const live = (d.milestones || []).filter(x => x.status !== '已闭环');
    const seen = {};
    live.forEach(x => { seen[norm(x.title || '') + '|' + norm(x.projectName || '')] = 1; });
    const res = [];
    out.forEach(c => {
      c.title = String(c.title).replace(/\s+/g, ' ').trim().slice(0, 44);
      c.normKey = norm(c.title);
      c.key = c.normKey + '|' + norm(c.projectName || '');
      c.pr = priority(c.due);
      c.dup = !!seen[c.key];
      if (!seen[c.key]) seen[c.key] = 1;      /* 批内也互查，防止同一批重复 */
      res.push(c);
    });
    return res.slice(0, 40);
  }

  /* ---------- 候选区 ---------- */
  function row(c, i) {
    return `<tr class="p3-tr">
      <td><input type="checkbox" class="p3-ck" data-i="${i}" ${c.dup ? '' : 'checked'}></td>
      <td><input class="p3-title" data-i="${i}" value="${esc(c.title)}" style="min-width:200px"></td>
      <td class="muted">${esc(c.projectName || '—')}</td>
      <td><input type="date" class="p3-due" data-i="${i}" value="${esc(c.due || '')}"></td>
      <td><select class="p3-pr" data-i="${i}">${['P0', 'P1', 'P2'].map(p => `<option ${p === c.pr ? 'selected' : ''}>${p}</option>`).join('')}</select></td>
      <td><button class="small" data-action="v22-p3-src" data-id="${esc(c.srcType)}:${esc(c.srcId)}">${esc(c.srcLabel)}</button></td>
      <td>${c.dup ? '<span class="badge warn">已存在</span>' : '<span class="badge info">新</span>'}</td>
    </tr>`;
  }
  function panel() {
    const items = (state && state.items) || [];
    const n = items.length, dup = items.filter(x => x.dup).length;
    const list = items.length ? `<div class="tablewrap keep"><table class="p3-tb"><thead><tr>
        <th style="width:34px"></th><th>待办标题（可改）</th><th>项目</th><th>建议截止</th><th>优先级</th><th>来源</th><th>状态</th>
      </tr></thead><tbody>${items.map(row).join('')}</tbody></table></div>` : '';
    return `<div class="card" id="p3-panel">
      <h3 class="sectiontitle">🧩 待确认候选${n ? ` <span class="badge info">${n}</span>${dup ? ` <span class="badge warn">已存在 ${dup}</span>` : ''}` : ''}</h3>
      <div class="muted" style="font-size:12.5px">从工作记录（措施/问题）、未闭环节点缺口、逾期计划、已采纳群消息研判、未关闭需求里只读扫描；不勾选不写库，写入只新增节点（<b>status=待办</b>），不改、不删、不闭环任何已有待办。</div>
      ${list}
      <div class="toolbar wrap" style="margin-top:10px">
        <button class="primary" data-action="v22-p3-scan">扫描候选</button>
        ${n ? '<button data-action="v22-p3-write">写入所选</button><button class="danger" data-action="v22-p3-ignore">全部忽略</button>' : ''}
      </div>
      ${state && state.scannedAt ? `<div class="muted" style="font-size:12px">上次扫描：${esc(new Date(state.scannedAt).toLocaleString('zh-CN'))}</div>` : ''}
    </div>`;
  }

  /* ---------- 动作 ---------- */
  on('v22-p3-scan', () => {
    const items = collect();
    state = { items, scannedAt: Date.now() };
    persist();
    refresh();
    const dup = items.filter(x => x.dup).length;
    toast(items.length ? `扫描完成：${items.length} 条候选${dup ? `，其中 ${dup} 条已存在` : ''}` : '没有扫到新的候选待办');
  });

  on('v22-p3-write', () => {
    if (!state || !state.items || !state.items.length) { toast('先扫描候选'); return; }
    const d = S().ensure(), now = new Date().toISOString(), t = TODAY();
    const picked = [];
    state.items.forEach((c, i) => {
      const ck = document.querySelector(`.p3-ck[data-i="${i}"]`);
      if (!ck || !ck.checked) return;
      const ti = document.querySelector(`.p3-title[data-i="${i}"]`);
      const du = document.querySelector(`.p3-due[data-i="${i}"]`);
      const pr = document.querySelector(`.p3-pr[data-i="${i}"]`);
      const title = String((ti && ti.value) || c.title).trim().slice(0, 44);
      if (!title) return;
      picked.push({ title, due: (du && du.value) || c.due || t, pr: (pr && pr.value) || c.pr,
        projectName: c.projectName || '', srcLabel: c.srcLabel, srcType: c.srcType, srcId: c.srcId, note: c.note, dup: c.dup });
    });
    if (!picked.length) { toast('没有勾选任何候选'); return; }
    if (!confirm(`写入 ${picked.length} 条待办到「节点/今日待办」？只新增，不改动已有待办。`)) return;

    /* 写入前再按最新库态去重（防止扫描后别人又建了同名节点） */
    const live = (d.milestones || []).filter(x => x.status !== '已闭环');
    const keys = {};
    live.forEach(x => { keys[norm(x.title || '') + '|' + norm(x.projectName || '')] = 1; });
    let n = 0, skip = 0;
    picked.forEach(p => {
      const k = norm(p.title) + '|' + norm(p.projectName || '');
      if (keys[k]) { skip++; return; }
      keys[k] = 1;
      d.milestones.unshift({
        id: uid('MS'), title: p.title, projectName: p.projectName || '待办提取',
        model: '', gap: p.pr ? '优先级 ' + p.pr : '', action: '',
        due: p.due, status: '待办', createdAt: now,
        source: p.srcLabel || '待办提取',
        note: `来源：${p.srcLabel || ''}（${p.srcType}:${p.srcId}）· ${String(p.note || '').slice(0, 200)}`
      });
      n++;
    });
    if (n) {
      S().logOp({ source: '待办提取', action: '写入待办', entityType: '节点', entityId: '', before: null, after: null, summary: `写入 ${n} 条待办（跳过重复 ${skip}）` });
      save();
    }
    state = null; persist();
    refresh();
    toast(n ? `已写入 ${n} 条待办${skip ? `，跳过重复 ${skip} 条` : ''}` : (skip ? `全部 ${skip} 条已存在，没有新增` : '没有可写入的条目'));
  });

  on('v22-p3-ignore', () => {
    state = null; persist(); refresh(); toast('已清空本次候选');
  });

  /* 来源回链（只读跳转） */
  on('v22-p3-src', (idv) => {
    const [type, id] = String(idv || '').split(':');
    const map = { records: 'records', milestones: 'milestones', chat: 'v22-chat-judge', demands: 'v22-demand', plans: 'v22-today-todo' };
    const page = map[type];
    if (!page) { toast('该来源暂不支持跳转'); return; }
    N().navigate(page);
    toast(`已跳到来源页：${type} ${id}`);
  });

  /* 外部入口：把单条事项送入候选区（P4.1.4 异常跟进用），仍需用户确认才写库 */
  function stage(item) {
    if (!item || !item.title) return false;
    const d = S().ensure ? S().ensure() : db();
    const now = Date.now();
    const c = Object.assign({}, item);
    c.title = String(c.title).replace(/\s+/g, ' ').trim().slice(0, 44);
    c.normKey = norm(c.title);
    c.key = c.normKey + '|' + norm(c.projectName || '');
    c.pr = priority(c.due);
    const live = (d.milestones || []).filter(x => x.status !== '已闭环');
    const keys = {};
    live.forEach(x => { keys[norm(x.title || '') + '|' + norm(x.projectName || '')] = 1; });
    c.dup = !!keys[c.key];
    const st = state || { items: [], scannedAt: now };
    if (st.items.some(x => x.key === c.key)) { toast('该事项已在候选列表里'); return false; }
    st.items.unshift(c);
    st.scannedAt = now;
    state = st;
    persist();
    return true;
  }

  window.PMC_P3 = { collect, panel, norm, priority, stage, jumpMap: true };
})();
