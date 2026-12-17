/* ============================================================
 * PMC 工作台 · P4.1.4 项目与异常智能分析（v22-p4.js）
 * 只读：项目体检（闭环率/逾期/临界/无截止/阻塞/关联存疑）
 *       节点风险与原因摘要、异常四层（事实/原因/措施/待验证）、
 *       关闭条件检查、跟进→P3 候选（经确认才写库）
 * 边界：不改项目主数据、不自动闭环、不新增集合/字段；日期与状态全部本地规则计算
 * ============================================================ */
(() => {
  const S = () => window.PMCSTORE, C = () => window.PMC_CORE, N = () => window.PMCV22;
  const db = () => S().db(), esc = s => S().esc(s), toast = m => S().toast(m);
  const TODAY = () => S().TODAY();
  const days = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);
  const plus = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

  /* 名称归一化：与 app.js recNormName 同口径（只读派生，不建外键） */
  const normName = s => String(s || '').replace(/[\s｜|·\-—_/\\,，。:：;；()（）\[\]【】]/g, '').toLowerCase();
  const sameProject = (raw, name) => !!normName(raw) && normName(raw) === normName(name);

  function agg(name) {
    const d = db();
    return {
      records: (d.records || []).filter(r => sameProject(r.project, name)),
      milestones: (d.milestones || []).filter(m => sameProject(m.projectName, name)),
      changes: (d.changes || []).filter(c => sameProject(c.projectName, name))
    };
  }
  /* 关联存疑：归一化相等但原始写法不同（大小写/空格/标点）→ 提示核对，不静默并表 */
  function suspects(name) {
    const d = db(), out = [];
    const push = (raw, where) => {
      if (sameProject(raw, name) && String(raw).trim() !== String(name).trim())
        out.push({ raw: String(raw).trim(), where });
    };
    (d.milestones || []).forEach(m => push(m.projectName, '节点'));
    (d.records || []).forEach(r => push(r.project, '记录'));
    (d.changes || []).forEach(c => push(c.projectName, '变更'));
    const seen = {};
    return out.filter(x => (seen[x.raw + x.where] ? false : (seen[x.raw + x.where] = 1)));
  }

  /* ---------- 项目体检 ---------- */
  function health(name) {
    const a = agg(name), t = TODAY();
    const total = a.milestones.length;
    const closed = a.milestones.filter(m => m.status === '已闭环').length;
    const open = a.milestones.filter(m => m.status !== '已闭环');
    const overdue = open.filter(m => m.due && m.due < t);
    const maxOver = overdue.length ? Math.max(...overdue.map(m => days(t, m.due))) : 0;
    const soon = open.filter(m => m.due && m.due >= t && m.due <= plus(3)).length;
    const noDue = open.filter(m => !m.due).length;
    const blocked = a.records.filter(r => String(r.issue || '').trim()).length + open.filter(m => String(m.gap || '').trim()).length;
    const lastRecord = a.records.map(r => r.date).filter(Boolean).sort().slice(-1)[0] || '';
    return {
      name, total, closed, open: total - closed,
      rate: total ? Math.round(closed / total * 100) : null,
      overdue: overdue.length, maxOverdueDays: maxOver, soon, noDue, blocked, lastRecord,
      suspects: suspects(name)
    };
  }

  const kpi = (k, v, tip) => `<div style="border:1px solid rgba(28,58,110,.10);border-radius:12px;padding:10px;background:rgba(28,58,110,.03)"><div class="muted" style="font-size:12px">${esc(k)}</div><div style="font-size:22px;font-weight:700">${esc(v)}</div>${tip ? `<div class="muted" style="font-size:11.5px">${esc(tip)}</div>` : ''}</div>`;

  function healthHTML(name, full) {
    const h = health(name);
    const sus = h.suspects.length
      ? `<div class="muted" style="font-size:12px;margin-top:6px">🔎 关联存疑（写法不一致，建议核对后再并表）：${h.suspects.slice(0, 4).map(x => `${esc(x.where)}「${esc(x.raw)}」`).join('、')}</div>`
      : '';
    const body = `<div class="grid2" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:8px">
        ${kpi('节点闭环率', h.rate === null ? '无节点' : h.rate + '%', h.rate === null ? '还没有可统计的节点' : `${h.closed}/${h.total} 已闭环`)}
        ${kpi('逾期节点', h.overdue, h.overdue ? `最久逾期 ${h.maxOverdueDays} 天` : '无逾期')}
        ${kpi('3 天内到期', h.soon, h.noDue ? `另有 ${h.noDue} 个未设截止` : '截止日期齐全')}
      </div>
      <div class="muted" style="font-size:12.5px;margin-top:8px">阻塞 ${h.blocked} 项 · 最近记录 ${esc(h.lastRecord || '—')} · 关联节点 ${h.total} · 关联记录 ${agg(name).records.length}</div>
      ${sus}
      ${full ? `<div class="muted" style="font-size:11.5px;margin-top:8px">口径：节点闭环率 = 已闭环节点 / 全部节点；逾期与临界按本地日期计算。分析只读，不会修改任何项目或节点数据。</div>` : ''}`;
    return `<div class="card" id="p4-health-${esc(normName(name)).slice(0, 18)}" style="margin-top:10px">
      <h3 class="sectiontitle">🩺 项目体检 <span class="badge info">只读 · 本地规则</span></h3>${body}</div>`;
  }

  /* ---------- 节点风险（日期/状态本地计算） ---------- */
  function nodeBadge(m) {
    const t = TODAY();
    if (!m.due) return '<span class="badge">无截止</span>';
    const dd = days(m.due, t);
    if (dd > 0) return `<span class="badge warn">临界 ${dd} 天</span>`;
    if (dd === 0) return '<span class="badge warn">今日到期</span>';
    return `<span class="badge bad">逾期 ${-dd} 天</span>`;
  }
  /* 原因摘要：只取与当前节点标题有词面关联的最新记录，避免同项目所有节点重复同一句 */
  function reasonOf(m) {
    const t = String(m.title || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
    const grams = [];
    for (let i = 0; i < t.length - 1; i++) grams.push(t.slice(i, i + 2));
    const hit = g => /\d/.test(g) ? false : !['齐套', '确认', '节点'].includes(g);
    const rel = agg(m.projectName).records
      .filter(r => String(r.issue || '').trim() || String(r.cause || '').trim())
      .filter(r => {
        const txt = String(r.issue || '') + String(r.cause || '') + String(r.title || '');
        return grams.some(g => hit(g) && txt.indexOf(g) >= 0);
      })
      .slice(-1)[0];
    if (!rel) return '';
    return `原因：${esc((rel.issue || rel.cause || '').slice(0, 40))}`;
  }

  /* ---------- 异常四层 ---------- */
  function layer(tag, cls, text, empty) {
    return `<div class="rowitem" style="align-items:flex-start"><b style="flex:0 0 72px;font-size:12px"><span class="badge ${cls}">${tag}</span></b>
      <div style="flex:1 1 auto;font-size:12.5px;white-space:pre-line">${text ? esc(text) : `<span class="muted">未填${empty ? '（' + esc(empty) + '）' : ''}</span>`}</div></div>`;
  }
  function checkList(items) {
    return items.map(x => `<div class="muted" style="font-size:12px">${x.ok ? '✅' : '❌'} ${esc(x.k)}${x.ok ? '' : ' — <b style="color:var(--warn)">缺 ' + esc(x.k) + '</b>'}</div>`).join('');
  }

  /* P3「待办提取」写入的节点把优先级放在 gap 里，此时事实层改用标题，优先级单独作徽标 */
  const prioOnly = g => /^优先级\s*P[0-2]\s*$/i.test(String(g || '').trim());
  const cleanTitle = t => String(t || '').replace(/^补齐/, '').replace(/^[「"]/, '').replace(/[」"]$/, '');

  function exceptionHTML() {
    const d = db(), t = TODAY();
    const openMs = (d.milestones || []).filter(m => m.status !== '已闭环' && String(m.gap || '').trim());
    const issueRecs = (d.records || []).filter(r => String(r.issue || '').trim());
    const cards = [];

    openMs.forEach(m => {
      const a = agg(m.projectName);
      const checks = [
        { k: '缺口描述', ok: !!String(m.gap || '').trim() },
        { k: '措施', ok: !!String(m.action || '').trim() },
        { k: '截止日期', ok: !!m.due },
        { k: '跟进记录', ok: a.records.length > 0 }
      ];
      const miss = checks.filter(c => !c.ok).map(c => c.k);
      cards.push(`<div class="card p4-ex" data-ex="ms:${esc(m.id)}">
        <div class="rowitem"><div><b>${esc(m.title || m.model || '')}</b><div class="muted" style="font-size:12px">${esc(m.projectName || '')} · ${esc(m.status || '')} · 截止 ${esc(m.due || '未设')}</div></div>${prioOnly(m.gap) ? `<span class="badge">${esc(String(m.gap).trim())}</span>` : ''} ${nodeBadge(m)}</div>
        ${layer('事实', 'info', prioOnly(m.gap) ? cleanTitle(m.title) : String(m.gap || ''), '缺口未填')}
        ${layer('用户原因', 'warn', '', '暂无记录原因')}
        ${layer('措施', 'public', String(m.action || ''), '尚未写措施')}
        ${layer('待验证', '', miss.length ? '关闭前还缺：' + miss.join('、') : '四项齐全，可核对后关闭', '')}
        <div style="border-top:1px dashed rgba(28,58,110,.12);margin-top:8px;padding-top:8px">${checkList(checks)}</div>
        <div class="toolbar wrap" style="margin-top:8px">
          <button class="small" data-p4-follow data-id="ms:${esc(m.id)}">加入待办候选</button>
          <button class="small" data-action="close-milestone" data-id="${esc(m.id)}" ${miss.length ? 'title="缺项未补齐，请核对后再闭环"' : ''}>闭环</button>
          <span class="muted" style="font-size:11.5px">分析只读；闭环与写入都需你手动操作</span>
        </div></div>`);
    });

    issueRecs.forEach(r => {
      const a = agg(r.project);
      const checks = [
        { k: '问题描述', ok: !!String(r.issue || '').trim() },
        { k: '原因', ok: !!String(r.cause || '').trim() },
        { k: '措施', ok: !!String(r.action || '').trim() },
        { k: '后续记录', ok: a.records.some(x => x.id !== r.id && (x.date || '') >= (r.date || '')) }
      ];
      const miss = checks.filter(c => !c.ok).map(c => c.k);
      cards.push(`<div class="card p4-ex" data-ex="rec:${esc(r.id)}">
        <div class="rowitem"><div><b>${esc(r.date || '')} ${esc(r.title || '')}</b><div class="muted" style="font-size:12px">${esc(r.project || '')} · ${esc(r.status || '')}</div></div></div>
        ${layer('事实', 'info', String(r.issue || ''))}
        ${layer('用户原因', 'warn', String(r.cause || ''), '未记录原因')}
        ${layer('措施', 'public', String(r.action || ''), '尚未写措施')}
        ${layer('待验证', '', miss.length ? '待补：' + miss.join('、') : '四项齐全，可核对后关闭', '')}
        <div style="border-top:1px dashed rgba(28,58,110,.12);margin-top:8px;padding-top:8px">${checkList(checks)}</div>
        <div class="toolbar wrap" style="margin-top:8px">
          <button class="small" data-p4-follow data-id="rec:${esc(r.id)}">加入待办候选</button>
          <button class="small" data-p4-guess data-id="rec:${esc(r.id)}">AI 推测原因（可选）</button>
          <span class="muted" style="font-size:11.5px">AI 推测只作提示，需你核实；不写入任何数据</span>
        </div>
        <div class="p4-guess-slot" data-slot="rec:${esc(r.id)}"></div></div>`);
    });

    const aiOn = !!(window.PMCAISVC && PMCAISVC.config().enabled);
    return `${openMs.length + issueRecs.length ? cards.join('') : '<div class="card"><div class="empty"><b>暂无需要分析的异常</b><span>有未闭环节点或带问题的记录时，这里会自动生成分析卡。</span></div></div>'}
      <div class="muted" style="font-size:11.5px;margin:8px 2px">AI 推测${aiOn ? '已启用（仅在你点击时生成，带「AI 推测·需核实」标注）' : '未启用：以上分析全部由本地规则完成，0 网络请求'}。</div>`;
  }

  /* AI 推测：仅在用户点击时调用，只读展示，带标注，不写库 */
  async function guess(idv) {
    const [kind, id] = String(idv || '').split(':');
    const d = db();
    const obj = kind === 'ms' ? (d.milestones || []).find(x => x.id === id) : (d.records || []).find(x => x.id === id);
    const slot = document.querySelector(`.p4-guess-slot[data-slot="${idv}"]`) || document.querySelector(`.p4-guess-slot[data-slot="${esc(idv)}"]`);
    if (!obj || !slot) return;
    const facts = kind === 'ms'
      ? `项目：${obj.projectName || ''}\n节点：${obj.title || ''}\n状态：${obj.status || ''}\n截止：${obj.due || '未设'}\n缺口：${obj.gap || ''}\n措施：${obj.action || ''}`
      : `项目：${obj.project || ''}\n记录：${obj.title || ''}\n问题：${obj.issue || ''}\n原因：${obj.cause || ''}\n措施：${obj.action || ''}`;
    slot.innerHTML = '<div class="muted" style="font-size:12px">正在生成推测…</div>';
    const r = await window.PMCAISVC.invoke([
      { role: 'system', content: '你是 PMC 计划助理。只根据给定事实推测可能的根因与下一步核查动作，不要编造数字，不要下结论式判定。输出 3 条以内，每条一行。' },
      { role: 'user', content: facts }
    ], { scene: 'p4-exception-guess' });
    if (!r || !r.ok) {
      slot.innerHTML = `<div class="muted" style="font-size:12px">AI 未启用或调用失败（${esc((r && r.error && r.error.code) || 'unknown')}），本地分析不受影响。</div>`;
      return;
    }
    slot.innerHTML = `<div class="rowitem" style="align-items:flex-start"><b style="flex:0 0 72px;font-size:12px"><span class="badge warn">AI 推测·需核实</span></b>
      <div style="flex:1 1 auto;font-size:12.5px;white-space:pre-line">${esc(String(r.text || '').slice(0, 600))}</div></div>`;
  }

  /* 跟进 → P3 候选（唯一写入口仍是 P3 的确认写入） */
  function follow(idv) {
    const [kind, id] = String(idv || '').split(':');
    const d = db();
    const obj = kind === 'ms' ? (d.milestones || []).find(x => x.id === id) : (d.records || []).find(x => x.id === id);
    if (!obj) { toast('未找到来源条目'); return; }
    const srcText = kind === 'ms' && prioOnly(obj.gap) ? cleanTitle(obj.title) : (kind === 'ms' ? obj.gap : obj.issue);
    const raw = String(srcText || obj.title || '').slice(0, 30);
    const title = kind === 'ms'
      ? (/^补齐|^补全|^推动/.test(raw) ? raw : `补齐「${raw}」`)
      : (/^处理|^跟进/.test(raw) ? raw : `处理「${raw}」`);
    const item = {
      title, projectName: (kind === 'ms' ? obj.projectName : obj.project) || '',
      due: (kind === 'ms' ? obj.due : '') || '',
      srcType: 'exception', srcId: id, srcLabel: '异常·跟进',
      note: kind === 'ms' ? `缺口：${obj.gap || ''}｜措施：${obj.action || ''}` : `问题：${obj.issue || ''}｜措施：${obj.action || ''}`,
      kind: '异常'
    };
    if (window.PMC_P3 && PMC_P3.stage) {
      PMC_P3.stage(item);
      N().navigate('v22-today-todo');
      toast('已加入待办候选，请在今日待办页确认后写入');
    } else {
      toast('待办提取模块未加载，无法加入候选');
    }
  }

  document.addEventListener('click', e => {
    const hp = e.target.closest('[data-p4-health]');
    if (hp) {
      const p = (db().projects || []).find(x => x.id === hp.dataset.p4Health);
      if (!p) { toast('未找到该项目'); return; }
      C().modal({ title: '项目体检 · ' + (p.name || ''), html: healthHTML(p.name, true) });
      return;
    }
    const fo = e.target.closest('[data-p4-follow]');
    if (fo) { follow(fo.dataset.id); return; }
    const gu = e.target.closest('[data-p4-guess]');
    if (gu) { guess(gu.dataset.id); return; }
  });

  window.PMC_P4 = { health, healthHTML, nodeBadge, reasonOf, exceptionHTML, agg, suspects, guess, follow };
})();
