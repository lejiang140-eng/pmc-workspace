/* ============================================================
 * PMC 个人智能工作台 · P4.2 全局搜索「历史工作智能问答」(v22-qa.js)
 * 纯本地规则：问句解析（日期 / 项目 / 集合意图 / 关键词）+ 白名单检索
 * 不做模型调用、不外发数据、不改数据结构；结果每条可回链
 * 依赖：app.js(PMC_CORE) → v22-nav.js（挂载到顶栏搜索面板）
 * ============================================================ */
(() => {
  const C = () => window.PMC_CORE;
  const esc = s => (C().esc ? C().esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const day = d => { const z = new Date(d); z.setHours(0, 0, 0, 0); return z; };
  const shift = (d, n) => { const z = day(d); z.setDate(z.getDate() + n); return z; };

  /* 敏感集合：默认不进上下文；只有用户显式点名才查（P2 硬排除 + 简历素材） */
  const SENSITIVE = ['applications', 'interviews', 'vocab', 'essays', 'speaking', 'achievementCards'];

  /* 集合意图词 → 集合键 */
  const SETS = [
    { set: 'records', re: /工作记录|记录|日志|进展|干过/ },
    { set: 'dailyReports', re: /日报/ },
    { set: 'weeklyReports', re: /周报/ },
    { set: 'projects', re: /项目|新品|产品/ },
    { set: 'milestones', re: /节点|里程碑/ },
    { set: 'exception', re: /异常|风险|卡点|阻塞/ },
    { set: 'changes', re: /变更/ },
    { set: 'demands', re: /需求|订单/ },
    { set: 'sops', re: /SOP|流程|作业指导/ },
    { set: 'retro', re: /复盘/ },
    { set: 'insights', re: /心得|感悟|体会/ },
    { set: 'pilot', re: /试产/ },
    { set: 'materialReady', re: /齐套|物料|缺料/ },
    { set: 'attachments', re: /附件|素材文件/ },
    { set: 'achievementCards', re: /成果卡|成果/ },
    { set: 'plans', re: /待办|学习任务|计划项/ },
    { set: 'vocab', re: /词汇|单词/ },
    { set: 'applications', re: /投递|求职/ },
    { set: 'interviews', re: /面试/ },
    { set: 'essays', re: /短文|英文文章/ },
    { set: 'speaking', re: /口语/ }
  ];

  const STOP = ['哪些', '哪个', '有没有', '有多少', '多少', '帮我', '请帮', '查一下', '找一下', '列出', '看看', '一下', '给我', '相关', '关于', '以来', '清单', '汇总', '跟进', '处理', '情况', '怎么样', '什么', '最近', '有哪些', '有什么', '有哪', '关闭', '闭环', '解决', '完成', '仍未', '还没', '仍在'];

  /* 只有集合意图、不该当关键词的通用词 */
  const GENERIC = ['工作记录', '记录', '日志', '进展', '项目', '新品', '产品', '节点', '里程碑', '异常', '风险', '卡点', '变更', '需求', '订单', '日报', '周报', '复盘', '心得', '试产', '齐套', '物料', '附件', '成果卡', '成果', '待办', '学习任务', '词汇', '单词', '投递', '求职', '面试', '短文', '口语', 'SOP', '流程'];

  const QUESTION = /哪些|哪个|有没有|多少|列出|找出|最近|本周|这周|上周|本月|这个月|上个月|近\s*\d+\s*天|近一周|近一个月|近三个月|以来|汇总|清单/;

  function isQuestion(q) {
    const s = String(q || '').trim();
    return s.length >= 3 && QUESTION.test(s);
  }

  /* ---------- 日期解析 ---------- */
  function parseDate(q) {
    const now = new Date(), T = day(now);
    const mk = (a, b, label) => ({ a: ymd(a), b: ymd(b), label });
    let m;
    m = q.match(/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}(?:日|号)?/);
    if (m) {
      const nums = m[0].match(/\d+/g).map(Number);
      const d = new Date(nums[0], nums[1] - 1, nums[2]);
      return { ...mk(d, d, '单日 ' + ymd(d)), raw: m[0] };
    }
    m = q.match(/(\d{1,2})月(\d{1,2})(?:日|号)/);
    if (m) {
      const d = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]));
      return { ...mk(d, d, '单日 ' + ymd(d)), raw: m[0] };
    }
    m = q.match(/(\d{1,2})[-/](\d{1,2})(?!\d)/);
    if (m && Number(m[1]) <= 12) {
      const d = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]));
      return { ...mk(d, d, '单日 ' + ymd(d)), raw: m[0] };
    }
    if (/前天/.test(q)) { const d = shift(T, -2); return { ...mk(d, d, '前天 ' + ymd(d)), raw: '前天' }; }
    if (/昨天/.test(q)) { const d = shift(T, -1); return { ...mk(d, d, '昨天 ' + ymd(d)), raw: '昨天' }; }
    if (/今天/.test(q)) return { ...mk(T, T, '今天 ' + ymd(T)), raw: '今天' };
    const ws = shift(T, -((T.getDay() + 6) % 7));
    if (/本周|这周/.test(q)) return { ...mk(ws, shift(ws, 6), '本周 ' + ymd(ws) + '~' + ymd(shift(ws, 6))), raw: q.match(/本周|这周/)[0] };
    if (/上周/.test(q)) { const p = shift(ws, -7); return { ...mk(p, shift(p, 6), '上周 ' + ymd(p) + '~' + ymd(shift(p, 6))), raw: '上周' }; }
    if (/近一周|最近一周|近7天|最近7天|过去一周/.test(q)) { const p = shift(T, -6); return { ...mk(p, T, '近 7 天'), raw: q.match(/近一周|最近一周|近7天|最近7天|过去一周/)[0] }; }
    m = q.match(/(?:近|最近|过去)\s*(\d{1,2})\s*天/);
    if (m) { const N = Math.min(365, Number(m[1])); const p = shift(T, -(N - 1)); return { ...mk(p, T, '近 ' + N + ' 天'), raw: m[0] }; }
    if (/近三个月|最近三个月|近3个月/.test(q)) { const p = shift(T, -89); return { ...mk(p, T, '近 3 个月'), raw: q.match(/近三个月|最近三个月|近3个月/)[0] }; }
    if (/最近一个月|近一个月|最近30天|近30天|过去一个月/.test(q)) { const p = shift(T, -29); return { ...mk(p, T, '近 30 天'), raw: q.match(/最近一个月|近一个月|最近30天|近30天|过去一个月/)[0] }; }
    if (/上个月/.test(q)) {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      return { ...mk(first, last, '上个月 ' + ymd(first) + '~' + ymd(last)), raw: '上个月' };
    }
    if (/本月|这个月/.test(q)) { const first = new Date(now.getFullYear(), now.getMonth(), 1); return { ...mk(first, T, '本月'), raw: q.match(/本月|这个月/)[0] }; }
    return null;
  }

  /* ---------- 问句解析（纯函数） ---------- */
  function parse(q) {
    const s = String(q || '').trim();
    const d = C().db();
    const date = parseDate(s);
    const sets = [];
    SETS.forEach(x => { if (x.re.test(s)) sets.push(x.set); });
    /* 项目识别：库里已有的项目名，最长优先 */
    const projects = [];
    (d.projects || []).forEach(p => {
      const name = String(p.name || '').trim();
      if (name && name.length >= 2 && s.includes(name) && !projects.includes(name)) projects.push(name);
    });
    projects.sort((a, b) => b.length - a.length);
    const quoted = s.match(/「([^」]{2,20})」|“([^”]{2,20})”|"([^"]{2,20})"/);
    const quotedName = quoted ? (quoted[1] || quoted[2] || quoted[3]) : '';
    /* 关键词：剔除日期、项目名、通用意图词、停用词后的残留 */
    let rest = s;
    if (date && date.raw) rest = rest.replace(date.raw, ' ');
    projects.forEach(p => { rest = rest.replace(p, ' '); });
    if (quotedName) rest = rest.replace(quotedName, ' ');
    GENERIC.forEach(w => { rest = rest.split(w).join(' '); });
    STOP.forEach(w => { rest = rest.split(w).join(' '); });
    rest = rest.replace(/[，。、；：！？（）()【】\[\],.;:!?「」『』“”"'’‘《》<>]/g, ' ').replace(/\s+/g, ' ').trim();
    const keywords = rest ? rest.split(' ').map(x => x.replace(/^[的了在和与及对按把没未还把]+/, '').replace(/[的了在和与及吗呢]+$/, '')).filter(x => x.length >= 2 && x.length <= 14) : [];
    /* 显式点名敏感集合 → 只查这些集合 */
    const explicitSensitive = sets.filter(x => SENSITIVE.includes(x));
    const effectiveSets = explicitSensitive.length ? explicitSensitive : sets.filter(x => !SENSITIVE.includes(x));
    /* 状态词：未关闭/已关闭（只影响异常与节点类结果，不额外查别处） */
    let status = '';
    if (/未关闭|没关闭|未闭环|没闭环|未解决|没解决|还没|仍未/.test(s)) status = 'open';
    else if (/已关闭|已闭环|已解决|已完成/.test(s)) status = 'closed';
    return { q: s, date, projects, quoted: quotedName, sets, keywords, explicitSensitive, effectiveSets, status };
  }

  /* ---------- 白名单集合的文本与字段 ---------- */
  const COLL = {
    records: { label: '工作记录', page: 'records', dateF: 'date', projF: 'project', fields: ['title', 'done', 'learn', 'insight', 'issue', 'tags', 'project'], action: 'view-record' },
    projects: { label: '项目', page: 'projects', dateF: 'v2UpdatedAt', projF: 'name', fields: ['name', 'description', 'goal', 'stage', 'status', 'brand', 'category'] },
    milestones: { label: '跟踪节点', page: 'milestones', dateF: 'due', projF: 'projectName', fields: ['title', 'gap', 'action', 'status', 'projectName'], action: 'edit-milestone' },
    changes: { label: '需求变更', page: 'changes', dateF: 'date', projF: 'projectName', fields: ['title', 'content', 'status', 'projectName'], action: 'edit-change' },
    demands: { label: '需求与订单', page: 'v22-demand', dateF: 'date', projF: 'project', fields: ['title', 'name', 'content', 'status', 'project'] },
    sops: { label: 'SOP', page: 'v22-sops', dateF: 'date', projF: 'project', fields: ['title', 'name', 'summary', 'content', 'scene'] },
    retro: { label: '复盘', page: 'v22-retro', dateF: 'date', projF: 'project', fields: ['title', 'name', 'content', 'project'] },
    insights: { label: '心得与分析', page: 'v22-insights', dateF: 'date', projF: 'project', fields: ['title', 'content', 'summary'] },
    pilot: { label: '试产事项', page: 'v22-pilot', dateF: 'date', projF: 'project', fields: ['title', 'name', 'content', 'status', 'project'] },
    materialReady: { label: '物料齐套', page: 'v22-materialready', dateF: 'date', projF: 'project', fields: ['title', 'name', 'content', 'status', 'project'] },
    attachments: { label: '附件', page: 'attachments', dateF: 'date', projF: 'project', fields: ['name', 'project', 'type', 'tags'] },
    plans: { label: '待办/学习任务', page: 'plans', dateF: 'date', projF: 'project', fields: ['title', 'name', 'content', 'status'] },
    dailyReports: { label: '日报', page: 'v22-daily', dateF: 'date', projF: '', fields: ['p1', 'p2', 'p3', 'date'] },
    weeklyReports: { label: '周报', page: 'v22-weekly', dateF: 'we', projF: '', fields: ['p1', 'p2', 'p3', 'ws', 'we'] },
    achievementCards: { label: '成果卡', page: 'achievements', dateF: 'date', projF: 'project', fields: ['title', 'summary', 'facts'] },
    vocab: { label: '词汇', page: 'english', dateF: '', projF: '', fields: ['word', 'meaning', 'example'] },
    applications: { label: '投递', page: 'jobs', dateF: 'date', projF: '', fields: ['company', 'role', 'status'] },
    interviews: { label: '面试', page: 'jobs', dateF: 'date', projF: '', fields: ['company', 'role', 'result', 'note'] },
    essays: { label: '英文短文', page: 'english', dateF: 'date', projF: '', fields: ['title', 'en', 'zh'] },
    speaking: { label: '口语练习', page: 'english', dateF: 'date', projF: '', fields: ['topic', 'transcript'] }
  };

  function textOf(obj, fields) {
    const parts = [];
    fields.forEach(f => {
      const v = obj[f];
      if (Array.isArray(v)) parts.push(v.join(' '));
      else if (v != null && typeof v !== 'object') parts.push(String(v));
    });
    return parts.join(' ').toLowerCase();
  }

  /* 异常：没有独立集合，由「节点缺口 + 记录里的问题」派生 */
  function exceptionRows(d) {
    const rows = [];
    (d.milestones || []).forEach(m => {
      if (String(m.gap || '').trim() && String(m.status || '') !== '已闭环') rows.push({ kind: '节点', obj: m, date: m.due || '', proj: m.projectName || '', blob: [m.title, m.gap, m.action, m.projectName].join(' '), page: 'milestones', action: 'edit-milestone', id: m.id });
    });
    (d.records || []).forEach(r => {
      if (String(r.issue || '').trim()) rows.push({ kind: '记录', obj: r, date: r.date || '', proj: r.project || '', blob: [r.title, r.issue, r.cause, r.action, r.project].join(' '), page: 'records', action: 'view-record', id: r.id });
    });
    return rows;
  }

  function inRange(dateStr, range) {
    if (!range) return true;
    const s = String(dateStr || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return s >= range.a && s <= range.b;
  }

  /* ---------- 检索 ---------- */
  function run(q) {
    const t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    const P = parse(q);
    const d = C().db();
    const kws = P.keywords.map(k => k.toLowerCase());
    const matchAll = blob => kws.every(k => blob.indexOf(k) >= 0);
    const projHit = (name, project) => {
      if (P.projects.length) return P.projects.some(p => String(project || '').includes(p) || String(name || '') === p);
      return true;
    };
    const keySet = P.effectiveSets.length ? P.effectiveSets : [];
    const allow = k => keySet.length ? keySet.includes(k) : (k === 'records' || k === 'projects' || k === 'milestones' || k === 'changes' || k === 'demands' || k === 'plans' || k === 'dailyReports' || k === 'weeklyReports');
    const groups = [];

    const push = (label, items, more) => { if (items.length) groups.push({ label, items: items.slice(0, 5), total: items.length, more }); };

    if (allow('records')) {
      const rows = (d.records || []).filter(r => inRange(r.date, P.date) && projHit(r.title, r.project) && (kws.length ? matchAll(textOf(r, COLL.records.fields)) : true))
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map(r => ({ title: (r.date || '') + ' ' + (r.title || (r.done || '').slice(0, 24) || r.id), sub: (r.project || '未关联') + ((r.tags || []).length ? ' · ' + r.tags.join('/') : ''), page: 'records', action: 'view-record', id: r.id }));
      push('工作记录', rows, { page: 'records', term: kws[0] || '' });
    }
    if (allow('exception')) {
      const closedRe = /已闭环|已关闭|已解决|已完成|完成/;
      const rows = exceptionRows(d).filter(x => {
        if (!inRange(x.date, P.date)) return false;
        if (!projHit('', x.proj)) return false;
        if (P.status) {
          const isClosed = closedRe.test(String(x.obj.status || ''));
          if (P.status === 'open' && isClosed) return false;
          if (P.status === 'closed' && !isClosed) return false;
        }
        return kws.length ? matchAll(x.blob.toLowerCase()) : true;
      })
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map(x => ({ title: x.kind + ' · ' + (x.obj.title || x.obj.id), sub: (x.proj || '未关联') + ' · ' + (x.obj.status || (x.kind === '节点' ? '节点缺口' : '记录问题')), page: x.page, action: x.action, id: x.id }));
      push('异常/风险', rows, { page: 'v22-exception', term: '' });
    }
    ['projects', 'milestones', 'changes', 'demands', 'sops', 'retro', 'insights', 'pilot', 'materialReady', 'attachments', 'plans', 'dailyReports', 'weeklyReports', 'achievementCards', 'vocab', 'applications', 'interviews', 'essays', 'speaking'].forEach(k => {
      if (!allow(k)) return;
      const cfg = COLL[k];
      const list = k === 'retro' ? [...(d.reviews || []), ...(d.retros || [])] : (d[k] || []);
      const rows = list.filter(o => {
        if (cfg.projF && !projHit('', o[cfg.projF])) return false;
        if (P.date) {
          if (k === 'projects') {
            /* 项目没有天然日期：用「该项目在时间范围内是否有记录」判断活动 */
            const has = (d.records || []).some(r => String(r.project || '') === String(o.name || '') && inRange(r.date, P.date));
            if (!has) return false;
          } else if (cfg.dateF) { if (!inRange(o[cfg.dateF], P.date)) return false; }
        }
        return kws.length ? matchAll(textOf(o, cfg.fields)) : true;
      }).map(o => {
        const title = o.title || o.name || o.word || o.company || String(o.id || '');
        const sub = [o.project || o.projectName || '', o.status || o.role || o.meaning || '', (o.date || o.due || o.we || '')].filter(Boolean).join(' · ');
        return { title: title, sub: sub, page: cfg.page, action: cfg.action || '', id: o.id || '' };
      });
      push(cfg.label, rows, { page: cfg.page, term: kws[0] || '' });
    });

    const total = groups.reduce((n, g) => n + g.total, 0);
    const ms = ((window.performance && performance.now) ? performance.now() : Date.now()) - t0;
    return { parse: P, groups, total, ms: Math.round(ms * 100) / 100 };
  }

  /* ---------- 结果面板 HTML ---------- */
  function scopeText(P) {
    const parts = [];
    if (P.date) parts.push(P.date.label);
    if (P.projects.length) parts.push('项目：' + P.projects.join('、'));
    if (P.explicitSensitive.length) parts.push('仅 ' + Array.from(new Set(P.explicitSensitive)).map(k => COLL[k].label).join('、') + '（敏感集合，按你的点名查询）');
    if (P.keywords.length) parts.push('关键词：' + P.keywords.join('、'));
    return parts.join(' · ') || '全部业务集合';
  }

  function block(q) {
    if (!isQuestion(q)) return '';
    const r = run(q);
    const head = `<div class="qa-head"><b>智能问答</b><span class="qa-n">命中 ${r.total} 条</span><span class="qa-scope">范围：${esc(scopeText(r.parse))} · 按日期倒序</span></div>`;
    if (!r.total) {
      return `<div class="qa-block" data-qa="1">${head}<div class="qa-empty">没有找到符合条件的记录</div>` +
        `<div class="qa-tip">可以试试：加项目名、缩短时间范围，或换关键词（如「齐套」「评审」）。本次为本地规则匹配，未调用 AI，也不会编造结果。</div></div>`;
    }
    const body = r.groups.map(g => `<div class="qa-group"><div class="qa-gtitle">${esc(g.label)} <em>${g.total}</em></div>` +
      g.items.map(it => `<div class="gs-row qa-row" data-gs-page="${esc(it.page)}" data-gs-action="${esc(it.action || '')}" data-gs-id="${esc(it.id || '')}" data-gs-title="${esc(it.title || '')}"><b>${esc(it.title)}</b><span class="muted">${esc(it.sub || '')}</span></div>`).join('') +
      (g.total > g.items.length && g.more && g.more.page ? `<button type="button" class="qa-more" data-qa-page="${esc(g.more.page)}" data-qa-term="${esc(g.more.term || '')}">查看更多（${g.total} 条）</button>` : '') +
      `</div>`).join('');
    return `<div class="qa-block" data-qa="1">${head}${body}<div class="qa-tip">本次为本地规则匹配，未调用 AI；结果均来自你的原始记录，点条目可回到原处。</div></div>`;
  }

  window.PMCQA = { parse, run, block, isQuestion, COLL, SENSITIVE, scopeText };
})();

