/* ============================================================
 * PMC 工作台 · 免费公开版 V3.0 · 本地数据层与启动器 (v25-local.js)
 * 职责：
 *  1) 统一数据访问：IndexedDB 为主存，localStorage 只做小体量兜底镜像；
 *  2) 启动顺序：先取本地数据，再按顺序加载业务脚本（保证首屏就有真实数据）；
 *  3) 每位访问者独立：workspace_id 随机生成、只存在本浏览器，不上传、不共享；
 *  4) 隐私面板：备份/恢复/CSV/示例数据/清空/用量/PWA 安装；
 *  5) 未来预留：user_id / workspace_id / visibility / created_at / updated_at / schemaVersion。
 * 依赖：无第三方库、无网络请求。
 * ============================================================ */
(function () {
  'use strict';
  var IDB_NAME = 'PMC_SHARE', IDB_VER = 1, WS_ID = 'workspace';
  var LS_KEY = 'pmc_erp_v1', META_LS = 'pmc_share_meta', VAULT = 'PMC_ERP_V2_Vault';
  var SCHEMA = 'pmc-share-1';
  var cache = null, meta = null, idbPromise = null, saveTimer = null, lastQuotaWarn = 0;
  var installEvt = null;

  /* ---------- 基础工具 ---------- */
  function nowISO() { return new Date().toISOString(); }
  function rid(p) { return (p || 'WS') + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  /* ---------- IndexedDB ---------- */
  function openIDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (res, rej) {
      var r;
      try { r = indexedDB.open(IDB_NAME, IDB_VER); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('ws')) d.createObjectStore('ws', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('log')) d.createObjectStore('log', { keyPath: 'id', autoIncrement: true });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('IndexedDB 打开失败')); };
      r.onblocked = function () { rej(new Error('IndexedDB 被其他标签页占用')); };
    });
    return idbPromise;
  }
  function idbGet(store, key) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, 'readonly').objectStore(store).get(key);
        t.onsuccess = function () { res(t.result || null); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  function idbPut(store, val) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, 'readwrite').objectStore(store).put(val);
        t.onsuccess = function () { res(true); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }

  /* ---------- 元数据（本浏览器身份，不上传） ---------- */
  function loadMeta() {
    var m = null;
    try { m = JSON.parse(lsGet(META_LS) || 'null'); } catch (e) {}
    if (!m || !m.workspace_id) {
      m = { workspace_id: rid('WS'), user_id: null, created_at: nowISO(), schema: SCHEMA, visibility: 'private' };
      lsSet(META_LS, JSON.stringify(m));
    }
    m.schema = SCHEMA;
    return m;
  }

  /* ---------- 写盘（防抖 + 配额兜底） ---------- */
  function flush() {
    if (!cache) return Promise.resolve(false);
    var payload = {
      id: WS_ID, data: cache, updated_at: nowISO(),
      meta: { workspace_id: meta.workspace_id, user_id: null, visibility: 'private', created_at: meta.created_at, schema: SCHEMA }
    };
    return idbPut('ws', payload).catch(function (e) {
      // IDB 写失败：退回 localStorage 并提示
      if (!lsSet(LS_KEY, JSON.stringify(cache))) notifyQuota();
      return false;
    });
  }
  function saveSync(raw) {
    try { cache = JSON.parse(raw || '{}'); } catch (e) { cache = cache || {}; }
    if (!cache.meta) cache.meta = {};
    cache.meta.workspace_id = meta.workspace_id;
    cache.meta.user_id = null;
    cache.meta.visibility = 'private';
    cache.meta.schema = SCHEMA;
    cache.meta.updated_at = nowISO();
    cache.meta.created_at = cache.meta.created_at || meta.created_at;
    var quota = false;
    // localStorage 只做兜底镜像：写不进去不算失败（IDB 才是主存）
    var mirror = JSON.stringify(cache);
    if (mirror.length <= 1572864) { if (!lsSet(LS_KEY, mirror)) quota = true; } else { lsDel(LS_KEY); }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
    if (quota) notifyQuota();
    return { quota: quota };
  }
  function notifyQuota() {
    var t = Date.now();
    if (t - lastQuotaWarn < 20000) return;
    lastQuotaWarn = t;
    try {
      if (window.PMCSTORE && PMCSTORE.toast) PMCSTORE.toast('浏览器本地空间紧张：数据仍会写入 IndexedDB，建议立刻「数据与隐私 → 立即备份」');
      var b = document.getElementById('v25QuotaBar');
      if (!b) {
        b = document.createElement('div'); b.id = 'v25QuotaBar';
        b.innerHTML = '⚠️ 本地存储空间紧张，部分写入被拒绝。请先备份，再清理旧附件或快照。<button id="v25QuotaClose">知道了</button>';
        document.body.appendChild(b);
        document.getElementById('v25QuotaClose').onclick = function () { b.remove(); };
      }
    } catch (e) {}
  }

  /* ---------- 启动：先取数据，再顺序加载业务脚本 ---------- */
  var SCRIPTS = [
    'wb/config.js', 'wb/app.js', 'wb/v22-theme.js', 'wb/v22-nav.js', 'wb/v22-store.js',
    'wb/v22-pages.js', 'wb/v22-p2.js', 'wb/v22-timeline.js', 'wb/v22-chat.js', 'wb/v22-nl.js', 'wb/v22-ai.js', 'wb/v22-p5.js', 'wb/v22-calendar.js',
    'wb/v22-eng.js', 'wb/v22-polish.js', 'wb/v22-palette.js',
    'v24-nav.js', 'v24-home.js', 'wb/v22-core.js', 'v24-composer.js', 'v24-vision.js', 'v24-fx.js'
  ];
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('脚本加载失败：' + src)); };
      document.head.appendChild(s);
    });
  }
  function bootError(msg) {
    var box = document.getElementById('app') || document.body;
    box.innerHTML = '<div class="v25-boot v25-boot-err"><b>启动失败</b><div>' + msg + '</div>' +
      '<div class="t">可以先在浏览器设置里清理本站数据后重试；如果反复失败，请换一个浏览器（Chrome / Edge / Safari 新版）。</div></div>';
  }

  function boot() {
    meta = loadMeta();
    // 先尝试 IndexedDB；失败时退回 localStorage，保证能用
    idbGet('ws', WS_ID).then(function (rec) {
      if (rec && rec.data) {
        cache = rec.data;
        if (rec.meta && rec.meta.created_at) meta.created_at = rec.meta.created_at;
        lsSet(LS_KEY, JSON.stringify(cache)); // 兜底镜像
      } else {
        var raw = lsGet(LS_KEY);
        if (raw) {
          try { cache = JSON.parse(raw); } catch (e) { cache = null; }
          if (cache) {
            cache.meta = cache.meta || {};
            cache.meta.workspace_id = meta.workspace_id;
            cache.meta.schema = SCHEMA;
            cache.meta.created_at = cache.meta.created_at || meta.created_at;
            flush();
          }
        }
      }
      if (!cache) cache = {};
    }).catch(function () {
      var raw = lsGet(LS_KEY);
      try { cache = raw ? JSON.parse(raw) : {}; } catch (e) { cache = {}; }
      notifyQuota();
    }).then(function () {
      window.PMC_V22_ACTIVE = true; window.PMC_V23_ACTIVE = true; window.PMC_V24_ACTIVE = true;
      window.PMC_SHARE_ACTIVE = true; window.PMCCLOUD = null;
      var chain = Promise.resolve();
      SCRIPTS.forEach(function (s) { chain = chain.then(function () { return loadScript(s); }); });
      return chain;
    }).then(afterBoot).catch(function (e) { bootError(e.message || String(e)); });
  }

  /* ---------- 启动后：隐私面板、AI 说明、本地生成、PWA ---------- */
  var barClosed = false, guardTimer = null;
  function afterBoot() {
    setTimeout(function () {
      injectUI();
      wrapNavigate();
      injectLocalGenButtons();
      aiNotice();
      registerSW();
      // 业务层会整体重写 body.innerHTML，重写后把本地数据入口补回来
      try {
        new MutationObserver(function () {
          if (guardTimer) return;
          guardTimer = setTimeout(function () {
            guardTimer = null;
            if (!document.getElementById('v25Fab')) injectUI();
            if (!barClosed && !document.getElementById('v25AiBar')) aiNotice();
          }, 120);
        }).observe(document.body, { childList: true });
      } catch (e) {}
    }, 400);
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
  }

  function aiBackend() {
    try {
      var b = JSON.parse(lsGet('pmc_v22_backend') || '{}');
      var mode = b.mode;
      if (mode !== 'key' && mode !== 'gateway') return '';
      if (!b.verifiedAt || !b.verifiedSig) return '';
      var baseUrl = String(b.baseUrl || '').replace(/\/+$/, '');
      var sig = [mode, baseUrl, String(b.model || ''), String(b.apiKey || '').slice(-6), b.password ? '1' : '0'].join('|');
      if (sig !== b.verifiedSig) return '';
      return baseUrl;
    } catch (e) { return ''; }
  }
  function aiNotice() {
    if (aiBackend()) return;
    if (document.getElementById('v25AiBar')) return;
    var bar = document.createElement('div');
    bar.id = 'v25AiBar';
    bar.innerHTML = '<span class="v25-ai-long">⚪ <b>AI 增强未启用，基础功能可以正常使用。</b>记录、项目、成果卡、简历、英语、日报周报、备份导入导出全部可用；想用 AI 可自行配置自己的 API Key，费用自负。</span>' +
      '<span class="v25-ai-short">⚪ <b>AI 增强未启用</b> · 基础功能全部可用</span>' +
      '<span class="v25-ai-acts"><button id="v25GenDaily">本地生成日报</button><button id="v25GenWeekly">本地生成周报</button><button id="v25AiClose">收起</button></span>';
    document.body.appendChild(bar);
    document.body.classList.add('v25-aibar');
    document.getElementById('v25AiClose').onclick = function () { barClosed = true; bar.remove(); document.body.classList.remove('v25-aibar'); };
    document.getElementById('v25GenDaily').onclick = function () { localDraft('daily'); };
    document.getElementById('v25GenWeekly').onclick = function () { localDraft('weekly'); };
  }
  /* AI 配置变化时同步提示条：启用后收起，关闭/删除后再出现 */
  document.addEventListener('pmc-ai-changed', function () {
    var b = document.getElementById('v25AiBar');
    if (aiBackend()) {
      if (b) { b.remove(); document.body.classList.remove('v25-aibar'); }
      return;
    }
    if (!b && !barClosed) aiNotice();
  });

  /* 本地模板生成（纯规则，不联网） */
  function localDraft(kind) {
    try {
      var P = window.PMCP2, S = window.PMCSTORE;
      if (!P || !S) return alert('页面还没加载完，请稍后再试');
      var g, title;
      if (kind === 'daily') { g = P.genDaily(S.TODAY()); title = '本地日报草稿（规则生成，未联网）'; }
      else { var ws = S.weekStart(), we = S.weekEnd(ws); g = P.genWeekly(ws, we); title = '本地周报草稿（规则生成，未联网）'; }
      if (g.warn) return alert(g.warn);
      var txt = '';
      if (kind === 'daily') {
        txt = '【一、今日工作完成情况】\n' + (g.p1 || '（空）') + '\n\n【二、今日问题及处理情况】\n' + (g.p2 || '（无）') + '\n\n【三、下一步工作计划】\n' + (g.p3 || '（无）');
      } else {
        txt = '【第一部分：个人成果】\n' + (g.p1 || '（空）') + '\n\n【第二部分：问题及改善】\n' + (g.p2 || '（无）') + '\n\n【第三部分：可分享的小结】\n' + (g.p3 || '（无）');
      }
      var filled = fillReportTextarea(kind, txt);
      showText(title, txt, filled ? '已填入页面文本框，可直接修改后保存。' : '页面里没有可写入的文本框，已复制到剪贴板。');
      if (!filled && navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {});
    } catch (e) { alert('本地生成失败：' + e.message); }
  }
  function fillReportTextarea(kind, txt) {
    var ids = kind === 'daily' ? ['out-ai-daily', 'ai-daily-out', 'dailyOut'] : ['out-ai-weekly', 'ai-weekly-out', 'weeklyOut'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) { el.value = txt; el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    }
    var tas = document.querySelectorAll('#main textarea');
    for (var j = 0; j < tas.length; j++) {
      if (tas[j].offsetParent && (tas[j].closest('[id*="ai"]') || tas[j].closest('[class*="ai"]'))) { tas[j].value = txt; return true; }
    }
    return false;
  }
  function showText(title, txt, note) {
    var mask = document.createElement('div'); mask.className = 'v25-mask';
    mask.innerHTML = '<div class="v25-dialog"><h3>' + title + '</h3><p class="t">' + note + '</p>' +
      '<textarea readonly></textarea><div class="v25-row"><button class="primary" id="v25Copy">复制全文</button><button id="v25Close">关闭</button></div></div>';
    document.body.appendChild(mask);
    mask.querySelector('textarea').value = txt;
    mask.querySelector('#v25Close').onclick = function () { mask.remove(); };
    mask.querySelector('#v25Copy').onclick = function () {
      var ta = mask.querySelector('textarea'); ta.select(); document.execCommand('copy');
      try { navigator.clipboard.writeText(txt); } catch (e) {}
      mask.querySelector('#v25Copy').textContent = '已复制';
    };
  }

  /* 页面切换后补一次「本地生成」按钮 */
  function wrapNavigate() {
    var N = window.PMCV22;
    if (!N || N.__v25wrapped) return;
    var orig = N.navigate;
    if (typeof orig !== 'function') return;
    N.navigate = function () { var r = orig.apply(this, arguments); setTimeout(injectLocalGenButtons, 350); return r; };
    N.__v25wrapped = true;
  }
  function injectLocalGenButtons() {
    var main = document.getElementById('main'); if (!main) return;
    if (main.querySelector('#v25LocalGen')) return;
    var host = main.querySelector('.toolbar') || main.firstElementChild;
    if (!host) return;
    var isReport = /日报|周报/.test(main.innerText.slice(0, 200));
    if (!isReport) return;
    var kind = /周报/.test(main.innerText.slice(0, 200)) ? 'weekly' : 'daily';
    var b = document.createElement('button');
    b.id = 'v25LocalGen'; b.className = 'v25-genbtn';
    b.textContent = '⚡ 本地生成（不用 AI）';
    b.onclick = function () { localDraft(kind); };
    host.appendChild(b);
  }

  /* ---------- 隐私 / 数据面板 ---------- */
  function injectUI() {
    if (document.getElementById('v25Fab')) return;
    var fab = document.createElement('button');
    fab.id = 'v25Fab'; fab.title = '数据与隐私'; fab.innerHTML = '🔒<span>数据</span>';
    document.body.appendChild(fab);
    var panel = document.createElement('div');
    panel.id = 'v25Panel'; panel.className = 'v25-panel';
    panel.innerHTML = [
      '<div class="v25-ph"><b>🔒 数据与隐私</b><button id="v25PClose">✕</button></div>',
      '<div class="v25-pb">',
      '<div class="v25-note">你的工作记录、项目、简历、附件、英语数据<b>只保存在这台设备的这个浏览器</b>，不会上传到任何服务器，也不会被其他访问者看到。换设备或换浏览器时，请用备份文件迁移。</div>',
      '<div class="v25-kv"><span>本机工作区</span><code id="v25Ws">-</code></div>',
      '<div class="v25-kv"><span>本地占用（含离线缓存）</span><code id="v25Usage">统计中…</code></div>',
      '<div class="v25-grp">',
      '<button id="v25Backup" class="primary">⬇️ 立即备份（含附件）</button>',
      '<button id="v25Restore">⬆️ 从备份恢复</button>',
      '<button id="v25Csv">📄 导出工作记录 CSV</button>',
      '</div>',
      '<div class="v25-grp">',
      '<button id="v25Demo">🧪 载入示例数据（虚构）</button>',
      '<button id="v25Install" style="display:none">📱 添加到主屏幕 / 安装应用</button>',
      '<a class="v25-link" href="privacy.html" target="_blank" rel="noopener">阅读隐私与数据存储说明</a>',
      '</div>',
      '<div class="v25-grp v25-danger">',
      '<button id="v25Wipe">🗑 清空本机所有数据</button>',
      '</div>',
      '<div class="t">提示：浏览器清理缓存/无痕模式关闭/设备损坏都可能丢数据，建议每周点一次「立即备份」。</div>',
      '</div>'
    ].join('');
    document.body.appendChild(panel);

    document.getElementById('v25Fab').onclick = function () { panel.classList.toggle('open'); refreshPanel(); };
    document.getElementById('v25PClose').onclick = function () { panel.classList.remove('open'); };
    document.getElementById('v25Backup').onclick = exportBackup;
    document.getElementById('v25Restore').onclick = importBackup;
    document.getElementById('v25Csv').onclick = exportCsv;
    document.getElementById('v25Demo').onclick = loadDemo;
    document.getElementById('v25Wipe').onclick = wipeAll;
    document.getElementById('v25Install').onclick = function () {
      if (!installEvt) return alert('当前浏览器没有提供安装入口：可在浏览器菜单里选「安装应用 / 添加到主屏幕」。');
      installEvt.prompt(); installEvt = null;
    };
    refreshPanel();
  }
  function refreshPanel() {
    var ws = document.getElementById('v25Ws'); if (ws) ws.textContent = meta.workspace_id;
    var u = document.getElementById('v25Usage'); if (!u) return;
    var out = [];
    try {
      var d = window.PMCSTORE ? PMCSTORE.db() : cache || {};
      var recs = (d.records || []).length, atts = (d.attachments || []).length;
      out.push(recs + ' 条记录 / ' + atts + ' 个附件');
    } catch (e) {}
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (e) {
        out.push('约 ' + (e.usage / 1048576).toFixed(1) + ' MB（配额 ' + (e.quota / 1048576).toFixed(0) + ' MB）');
        u.textContent = out.join(' · ');
      }).catch(function () { u.textContent = out.join(' · '); });
    } else { u.textContent = out.join(' · '); }
    var ib = document.getElementById('v25Install');
    if (ib && installEvt) ib.style.display = '';
  }

  /* ---------- 备份 / 恢复（含附件本体） ---------- */
  function readVault() {
    return new Promise(function (res) {
      var r;
      try { r = indexedDB.open(VAULT, 1); } catch (e) { return res([]); }
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
      r.onsuccess = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('files')) { d.close(); return res([]); }
        var req = d.transaction('files', 'readonly').objectStore('files').getAll();
        req.onsuccess = function () {
          var rows = req.result || [];
          d.close();
          if (!rows.length) return res([]);
          var out = [], pending = rows.length, done = 0;
          var tick = function (entry) { out.push(entry); if (++done === pending) res(out); };
          rows.forEach(function (v) {
            var blob = v.blob || v.data || v;
            if (blob instanceof Blob) {
              var fr = new FileReader();
              fr.onload = function () { tick({ key: v.id || v.key, name: v.name || (blob.name || ''), type: blob.type, size: blob.size, data: String(fr.result).split(',')[1] }); };
              fr.onerror = function () { tick({ key: v.id || v.key, name: v.name || '', type: blob.type, size: blob.size, data: '' }); };
              fr.readAsDataURL(blob);
            } else {
              tick({ key: v.id || v.key, name: v.name || '', type: '', size: 0, data: '' });
            }
          });
        };
        req.onerror = function () { d.close(); res([]); };
      };
      r.onerror = function () { res([]); };
    });
  }
  function writeVault(files) {
    return new Promise(function (res) {
      if (!files || !files.length) return res(0);
      var r;
      try { r = indexedDB.open(VAULT, 1); } catch (e) { return res(0); }
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
      r.onsuccess = function () {
        var d = r.result; var n = 0;
        var tx = d.transaction('files', 'readwrite').objectStore('files');
        files.forEach(function (f) {
          try {
            var bin = atob(f.data || ''); var arr = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            tx.put(new Blob([arr], { type: f.type || 'application/octet-stream' }), f.key);
            n++;
          } catch (e) {}
        });
        tx.oncomplete = function () { d.close(); res(n); };
        tx.onerror = function () { d.close(); res(n); };
      };
      r.onerror = function () { res(0); };
    });
  }
  function exportBackup() {
    var d = window.PMCSTORE ? PMCSTORE.db() : cache;
    var btn = document.getElementById('v25Backup');
    if (btn) { btn.disabled = true; btn.textContent = '正在打包附件…'; }
    readVault().then(function (files) {
      var pack = {
        schema: 'PMC_SHARE_BACKUP_1', exported_at: nowISO(),
        workspace: { workspace_id: meta.workspace_id, schema: SCHEMA, visibility: 'private' },
        data: d,
        attachments: files
      };
      var txt = JSON.stringify(pack);
      var blob = new Blob([txt], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'PMC工作台备份_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      lsSet('pmc_share_last_backup', nowISO());
      if (btn) { btn.disabled = false; btn.textContent = '⬇️ 立即备份（含附件）'; }
      alert('已导出：' + (txt.length / 1024).toFixed(0) + ' KB，含 ' + files.length + ' 个附件。请把文件存到电脑网盘或 U 盘。');
    });
  }
  function importBackup() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.id = 'v25ImportInput'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var pack;
        try { pack = JSON.parse(fr.result); } catch (e) { return alert('备份文件不是有效 JSON，导入已取消（现有数据未改动）。'); }
        if (!pack || !pack.data) return alert('备份文件结构不认识（缺少 data 字段），导入已取消。');
        if (!confirm('恢复会用备份内容覆盖当前浏览器里的数据。\n记录：' + ((pack.data.records || []).length) + ' 条；附件：' + ((pack.attachments || []).length) + ' 个。\n\n确定继续？')) return;
        cache = pack.data;
        cache.meta = cache.meta || {};
        cache.meta.workspace_id = meta.workspace_id;
        cache.meta.updated_at = nowISO();
        Promise.resolve(flush()).then(function () { return writeVault(pack.attachments || []); }).then(function (n) {
          alert('恢复完成：' + ((cache.records || []).length) + ' 条记录，' + n + ' 个附件已写回。页面会重新加载。');
          location.reload();
        });
      };
      fr.readAsText(f);
    };
    inp.click();
  }
  function exportCsv() {
    var d = window.PMCSTORE ? PMCSTORE.db() : cache || {};
    var rows = [['日期', '编号', '标题', '项目', '标签', '完成情况', '问题/卡点', '是否公开', '更新时间']];
    (d.records || []).forEach(function (r) {
      rows.push([r.date || '', r.id || '', r.title || '', r.project || '', r.tags || '', r.done || '', r.issue || '', r.public ? '公开' : '私密', r.updated_at || r.updatedAt || '']);
    });
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var csv = '\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'PMC工作记录_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function loadDemo() {
    if (!confirm('将写入一组**虚构示例数据**（标题都带「示例」前缀，不含任何真实工作内容）。\n用于预览功能，可随时在「清空本机所有数据」里删掉。继续？')) return;
    var S = window.PMCSTORE; if (!S) return;
    var d = S.db(); var t = S.TODAY();
    d.projects = d.projects || []; d.records = d.records || []; d.achievementCards = d.achievementCards || [];
    d.vocab = d.vocab || [];
    var pid = S.uid('P');
    d.projects.unshift({ id: pid, name: '示例项目 · 虚构新品 A', brand: 'DEMO', status: '进行中', owner: '示例', goal: '演示用：验证节点与齐套跟踪', createdAt: nowISO() });
    d.records.unshift({ id: S.uid('R'), date: t, title: '示例记录：核对虚构物料到料', project: '示例项目 · 虚构新品 A', tags: '示例', done: '演示用文本：完成 2 项虚构物料确认。', issue: '演示用文本：1 项虚构物料待确认。', createdAt: nowISO() });
    d.records.unshift({ id: S.uid('R'), date: t, title: '示例记录：整理虚构周报素材', project: '示例项目 · 虚构新品 A', tags: '示例', done: '演示用文本：整理 3 条虚构进展。', createdAt: nowISO() });
    d.achievementCards.unshift({ id: S.uid('A'), title: '示例成果卡：虚构排期可视化', scenario: '项目管理', project: '示例项目 · 虚构新品 A', summary: '演示用文本：把虚构排期做成一张甘特图。', result: '演示用文本：评审通过（虚构数据）', public: false, createdAt: nowISO() });
    d.vocab.unshift({ id: S.uid('V'), word: 'demo', meaning: '示例（虚构词条）', next: t, state: '新词', createdAt: nowISO() });
    S.save();
    var done = function () { alert('已载入虚构示例数据。所有标题带「示例」前缀，便于识别和删除。'); location.reload(); };
    if (window.PMCLOCAL && PMCLOCAL.flush) { Promise.resolve(PMCLOCAL.flush()).then(done, done); } else setTimeout(done, 400);
  }
  function wipeAll() {
    var a = prompt('这会删除本浏览器里的全部工作台数据（记录、项目、简历、附件、英语、备份标记），且无法撤销。\n\n请输入「清空」两个字确认：');
    if (a !== '清空') return alert('已取消，数据未改动。');
    if (!confirm('最后确认一次：真的清空？建议先点「立即备份」。')) return;
    try { indexedDB.deleteDatabase(IDB_NAME); } catch (e) {}
    try { indexedDB.deleteDatabase(VAULT); } catch (e) {}
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^pmc_/i.test(k)) keys.push(k); }
      keys.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    alert('已清空。页面将重新加载为空白工作台。');
    location.reload();
  }

  /* ---------- PWA ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  window.PMCLOCAL = {
    boot: boot, loadSync: function () { return cache || {}; }, saveSync: saveSync,
    meta: function () { return meta; }, flush: flush, exportBackup: exportBackup,
    importBackup: importBackup, exportCsv: exportCsv, wipeAll: wipeAll, loadDemo: loadDemo,
    localDraft: localDraft, idbGet: idbGet, idbPut: idbPut, openIDB: openIDB,
    SCHEMA: SCHEMA, IDB_NAME: IDB_NAME
  };

  window.addEventListener('pagehide', function () { try { flush(); } catch (e) {} });
  boot();
})();
