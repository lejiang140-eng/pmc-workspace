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
  var IDB_NAME = 'PMC_SHARE', IDB_VER = 2, WS_ID = 'workspace';
  var LS_KEY = 'pmc_erp_v1', LS_SUM = 'pmc_erp_v1_sum', META_LS = 'pmc_share_meta', VAULT = 'PMC_ERP_V2_Vault';
  var SCHEMA = 'pmc-share-2', SCHEMA_V1 = 'pmc-share-1';
  var LOCK_TTL = 120000, LOCK_HB = 20000, LOCK_POLL = 15000;
  var cache = null, meta = null, idbPromise = null, saveTimer = null, lastQuotaWarn = 0;
  var installEvt = null;
  /* P4.6-A：写锁 / 只读 / 迁移 / 广播 状态 */
  var TAB_ID = 'T' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 7).toUpperCase();
  var HAS_LOCK = false, IS_READONLY = false, LOCK_DEGRADED = false;
  var legacyOk = false, hbTimer = null, pollTimer = null, bc = null;
  var migratedNow = false, dirtySinceLoad = false, lockBarEl = null;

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
        /* P4.6-A：附件 / 快照 / 审计并入同一库，业务与附件可同事务 */
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('snapshots')) d.createObjectStore('snapshots', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('audit')) d.createObjectStore('audit', { keyPath: 'id' });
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
  function idbAll(store) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, 'readonly').objectStore(store).getAll();
        t.onsuccess = function () { res(t.result || []); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  function idbDel(store, key) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, 'readwrite').objectStore(store).delete(key);
        t.onsuccess = function () { res(true); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  function toastLocal(m) {
    try { if (window.PMCSTORE && PMCSTORE.toast) return PMCSTORE.toast(m); } catch (e) {}
    try { if (window.PMC_CORE && PMC_CORE.toast) return PMC_CORE.toast(m); } catch (e) {}
  }

  /* ---------- 旧附件库（只读）：迁移来源，永不写入 ---------- */
  var legacyCache = null, legacyChecked = false;
  function legacyFiles() {
    return new Promise(function (res) {
      var r, created = false;
      try { r = indexedDB.open(VAULT, 1); } catch (e) { return res([]); }
      r.onupgradeneeded = function () { created = true; };
      r.onsuccess = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('files')) {
          d.close();
          if (created) { try { indexedDB.deleteDatabase(VAULT); } catch (e) {} }
          return res([]);
        }
        try {
          var tx = d.transaction('files', 'readonly');
          var rq = tx.objectStore('files').getAll();
          rq.onsuccess = function () { var out = rq.result || []; d.close(); res(out); };
          rq.onerror = function () { d.close(); res([]); };
        } catch (e) { d.close(); res([]); }
      };
      r.onerror = function () { res([]); };
      r.onblocked = function () { res([]); };
    });
  }
  function legacyAllCached() {
    if (legacyChecked) return Promise.resolve(legacyCache || []);
    return legacyFiles().then(function (l) { legacyCache = l || []; legacyChecked = true; return legacyCache; });
  }
  function replaceFiles(records, keepSnap) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('files', 'readwrite'), st = tx.objectStore('files');
        var putAll = function () { (records || []).forEach(function (r) { st.put(r); }); };
        if (!keepSnap) { st.clear(); putAll(); }
        else {
          var keys = st.getAllKeys();
          keys.onsuccess = function () {
            (keys.result || []).forEach(function (k) { if (String(k).indexOf('SNAP:') !== 0) st.delete(k); });
            putAll();
          };
          keys.onerror = function () { rej(keys.error || new Error('读取附件键失败')); };
        }
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { rej(tx.error || new Error('写入附件库失败')); };
        tx.onabort = function () { rej(tx.error || new Error('写入附件库被中止')); };
      });
    });
  }

  /* ---------- 统一附件门面 PMCFS：新库优先，旧库只读兜底 ---------- */
  var PMCFS = {
    get: function (id) {
      return idbGet('files', id).then(function (r) {
        if (r) return r;
        if (!legacyOk) return null;
        return legacyAllCached().then(function (list) {
          for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
          return null;
        });
      });
    },
    put: function (rec) { return idbPut('files', rec); },
    remove: function (id) { return idbDel('files', id); },
    getAll: function (opt) {
      var withSnap = !(opt && opt.includeSnapshots === false);
      return idbAll('files').then(function (all) {
        if (withSnap) return all;
        return all.filter(function (r) { return String(r.id || '').indexOf('SNAP:') !== 0; });
      });
    },
    replace: function (records, opt) { return replaceFiles(records, !(opt && opt.preserveSnapshots === false)); },
    count: function () { return idbAll('files').then(function (a) { return a.length; }).catch(function () { return -1; }); },
    mode: function () { return { legacyOk: legacyOk, schema: (cache && cache.meta && cache.meta.schemaVersion) || null }; }
  };
  window.PMCFS = PMCFS;

  /* ---------- 写锁（单写者，抢不到即只读） ---------- */
  function lockCAS(force) {
    return openIDB().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('ws', 'readwrite'), st = tx.objectStore('ws'), got = false;
        var rq = st.get('lock');
        rq.onsuccess = function () {
          var l = rq.result, now = Date.now();
          var free = !l || l.owner === TAB_ID || (now - (Number(l.at) || 0)) >= (Number(l.ttl) || LOCK_TTL);
          if (free || force) { got = true; st.put({ id: 'lock', owner: TAB_ID, at: now, ttl: LOCK_TTL }); }
        };
        rq.onerror = function () { rej(rq.error || new Error('读取写锁失败')); };
        tx.oncomplete = function () { res(got); };
        tx.onerror = function () { rej(tx.error || new Error('写锁事务失败')); };
        tx.onabort = function () { rej(tx.error || new Error('写锁事务中止')); };
      });
    });
  }
  function lockForce() { return lockCAS(true).catch(function () { return false; }); }
  function lockRefresh() {
    return idbGet('ws', 'lock').then(function (l) {
      if (l && l.owner === TAB_ID) return idbPut('ws', { id: 'lock', owner: TAB_ID, at: Date.now(), ttl: LOCK_TTL });
      if (l && l.owner !== TAB_ID) { HAS_LOCK = false; setReadonly(true); }
      return false;
    }).catch(function () { return false; });
  }
  function releaseLock() {
    if (!HAS_LOCK && !LOCK_DEGRADED) return Promise.resolve(false);
    HAS_LOCK = false;
    return idbGet('ws', 'lock').then(function (l) {
      if (l && l.owner === TAB_ID) return idbDel('ws', 'lock');
    }).then(function () { broadcast({ type: 'lock-free', from: TAB_ID }); return true; })
      .catch(function () { return false; });
  }
  function startHeartbeat() {
    clearInterval(hbTimer);
    hbTimer = setInterval(function () {
      if (!HAS_LOCK) return;
      lockRefresh();
    }, LOCK_HB);
    clearInterval(pollTimer);
    pollTimer = setInterval(function () {
      if (!IS_READONLY || HAS_LOCK) return;
      lockCAS(false).then(function (got) {
        if (got) { HAS_LOCK = true; setReadonly(false); toastLocal('已获得写入权限，可继续编辑'); }
      }).catch(function () {});
    }, LOCK_POLL);
  }
  function broadcast(msg) { try { if (bc) bc.postMessage(msg); } catch (e) {} }
  function bcInit() {
    try {
      if (!window.BroadcastChannel) return;
      bc = new BroadcastChannel('pmc_sync');
      bc.onmessage = function (ev) {
        var m = (ev && ev.data) || {};
        if (m.type === 'lock-free' || m.type === 'lock-taken') {
          if (IS_READONLY && !HAS_LOCK) {
            lockCAS(false).then(function (got) {
              if (got) { HAS_LOCK = true; setReadonly(false); toastLocal('另一个标签页已退出，本页恢复可写'); }
            }).catch(function () {});
          }
        }
      };
    } catch (e) { bc = null; }
  }
  function setReadonly(v) {
    IS_READONLY = !!v;
    try { window.PMC_READONLY = IS_READONLY; } catch (e) {}
    if (v) showLockBar(); else hideLockBar();
    try { document.dispatchEvent(new CustomEvent('pmc-readonly', { detail: { readonly: IS_READONLY, tab: TAB_ID } })); } catch (e) {}
  }
  function showLockBar() {
    if (lockBarEl && lockBarEl.isConnected) return;
    lockBarEl = null;
    if (!document.body) { document.addEventListener('DOMContentLoaded', showLockBar, { once: true }); return; }
    var b = document.createElement('div');
    b.id = 'v25LockBar';
    b.innerHTML = '<span>🔒 另一个标签页正在使用工作台，本页为<b>只读</b>（编辑不会保存）。</span>' +
      '<button id="v25LockRefresh">刷新页面</button><button id="v25LockTake">接管写权限</button>';
    document.body.appendChild(b);
    lockBarEl = b;
    b.querySelector('#v25LockRefresh').onclick = function () { location.reload(); };
    b.querySelector('#v25LockTake').onclick = function () {
      if (!confirm('接管后，另一个标签页会变成只读。确定接管写权限？')) return;
      lockForce().then(function (ok) {
        if (ok) { HAS_LOCK = true; setReadonly(false); toastLocal('已接管写权限'); broadcast({ type: 'lock-taken', from: TAB_ID }); }
        else toastLocal('接管失败，请稍后刷新重试');
      });
    };
  }
  function hideLockBar() { if (lockBarEl) { try { lockBarEl.remove(); } catch (e) {} lockBarEl = null; } }

  /* ---------- 元数据（本浏览器身份，不上传） ---------- */
  function loadMeta() {
    var m = null;
    try { m = JSON.parse(lsGet(META_LS) || 'null'); } catch (e) {}
    if (!m || !m.workspace_id) {
      m = { workspace_id: rid('WS'), user_id: null, created_at: nowISO(), schema: SCHEMA_V1, visibility: 'private' };
      lsSet(META_LS, JSON.stringify(m));
    }
    if (!m.schema) m.schema = SCHEMA_V1;
    return m;
  }

  /* ---------- 写盘（防抖；主存 IDB；localStorage 只留摘要） ---------- */
  function flush() {
    if (!cache) return Promise.resolve(false);
    var payload = {
      id: WS_ID, data: cache, updated_at: nowISO(),
      meta: { workspace_id: meta.workspace_id, user_id: null, visibility: 'private', created_at: meta.created_at, schema: SCHEMA, rev: (cache.meta && cache.meta.rev) || 0 }
    };
    /* 写盘前复核锁归属：被别人抢走就降级只读，绝不覆盖别人的数据 */
    return idbGet('ws', 'lock').then(function (l) {
      if (l && l.owner !== TAB_ID) { HAS_LOCK = false; setReadonly(true); return false; }
      return idbPut('ws', payload).then(function () { writeSummary(); return true; }).catch(function (e) {
        notifyQuota();
        return false;
      });
    }).catch(function () {
      return idbPut('ws', payload).then(function () { writeSummary(); return true; }).catch(function (e) {
        notifyQuota(); return false;
      });
    });
  }
  function writeSummary() {
    try {
      var c = {};
      ['projects', 'milestones', 'records', 'attachments'].forEach(function (k) { c[k] = ((cache && cache[k]) || []).length; });
      lsSet(LS_SUM, JSON.stringify({ at: nowISO(), schema: SCHEMA, rev: (cache && cache.meta && cache.meta.rev) || 0, counts: c }));
    } catch (e) {}
  }
  function saveSync(raw) {
    try { cache = JSON.parse(raw || '{}'); } catch (e) { cache = cache || {}; }
    if (!cache.meta) cache.meta = {};
    if (IS_READONLY) {
      try { window.PMC_READONLY = true; } catch (e) {}
      return { readonly: true };
    }
    cache.meta.rev = Number(cache.meta.rev || 0) + 1;
    cache.meta.workspace_id = meta.workspace_id;
    cache.meta.user_id = null;
    cache.meta.visibility = 'private';
    cache.meta.schema = SCHEMA;
    cache.meta.schemaVersion = SCHEMA;
    cache.meta.updated_at = nowISO();
    cache.meta.created_at = cache.meta.created_at || meta.created_at;
    dirtySinceLoad = true;
    writeSummary();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
    return { quota: false, rev: cache.meta.rev };
  }

  /* ---------- P4.6-A 迁移（1→2）：先快照，再搬附件，校验不过零写入 ---------- */
  function migrateIfNeeded() {
    var from = (cache && cache.meta && cache.meta.schemaVersion) || SCHEMA_V1;
    if (from === SCHEMA) { legacyOk = true; return Promise.resolve({ ok: true, skipped: true }); }
    var ts = Date.now(), snapId = 'SNAP_MIG_' + ts;
    return idbPut('snapshots', { id: snapId, at: nowISO(), kind: 'pre-migrate', from: from, beforeFull: { db: cache } })
      .catch(function (e) { throw new Error('迁移前快照写入失败：' + (e.message || e)); })
      .then(function () { return legacyAllCached(); })
      .then(function (list) {
        var ids = [], chain = Promise.resolve();
        list.forEach(function (f) { ids.push(f.id); chain = chain.then(function () { return idbPut('files', f); }); });
        return chain.then(function () {
          if (!list.length) return { ids: [] };
          return idbAll('files').then(function (now) {
            var have = {};
            now.forEach(function (x) { have[x.id] = 1; });
            var miss = ids.filter(function (id) { return !have[id]; });
            if (miss.length) throw new Error('迁移校验失败：缺 ' + miss.length + ' 个附件本体');
            return { ids: ids };
          });
        }).catch(function (e) {
          var undo = Promise.resolve();
          ids.forEach(function (id) { undo = undo.then(function () { return idbDel('files', id); }); });
          return undo.then(function () { throw e; });
        });
      })
      .then(function (res) {
        cache.meta = cache.meta || {};
        cache.meta.schemaVersion = SCHEMA;
        cache.meta.migratedFrom = from;
        cache.meta.migratedAt = nowISO();
        legacyOk = true; migratedNow = true;
        return flush().then(function () {
          return idbPut('audit', { id: 'AUD_MIG_' + ts, at: nowISO(), kind: 'migrate', from: from, to: SCHEMA, tab: TAB_ID, files: (res.ids || []).length });
        }).then(function () { return { ok: true, count: (res.ids || []).length }; });
      })
      .catch(function (e) {
        legacyOk = true; /* 迁移失败：业务数据未动，附件仍可从旧库只读读取 */
        return { ok: false, error: (e && e.message) || String(e) };
      });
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
    'wb/v22-pages.js', 'wb/v22-p2.js', 'wb/v22-p3.js', 'wb/v22-p4.js', 'wb/v22-timeline.js', 'wb/v22-chat.js', 'wb/v22-nl.js', 'wb/v22-ai.js', 'wb/v22-ai-service.js', 'wb/v22-p5.js', 'wb/v22-calendar.js', 'wb/v22-qa.js',
    'wb/v22-eng.js', 'wb/v22-polish.js', 'wb/v22-palette.js',
    'v24-nav.js', 'v24-home.js', 'wb/v22-core.js', 'wb/v22-merge.js', 'wb/v22-quickentry.js', 'v24-composer.js', 'v24-vision.js', 'v24-fx.js'
  ];
  var ASSET_VER = '?v=20261217d'; /* 版本串：发布后强制刷新模块脚本，避免旧缓存导致新旧代码混跑 */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src + ASSET_VER; s.async = false;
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
    bcInit();
    /* 先抢写锁；抢不到就只读（仍可正常查看），抢锁设施异常则降级放行 */
    var lockStep = lockCAS(false).then(function (got) {
      HAS_LOCK = got; return got;
    }).catch(function (e) {
      LOCK_DEGRADED = true; return false;
    });
    // 先尝试 IndexedDB；失败时退回 localStorage，保证能用
    lockStep.then(function () { return idbGet('ws', WS_ID); }).then(function (rec) {
      var fromMirror = false;
      if (rec && rec.data) {
        cache = rec.data;
        if (rec.meta && rec.meta.created_at) meta.created_at = rec.meta.created_at;
      } else {
        var raw = lsGet(LS_KEY);
        if (raw) {
          try { cache = JSON.parse(raw); } catch (e) { cache = null; }
          if (cache) {
            fromMirror = true;
            cache.meta = cache.meta || {};
            cache.meta.workspace_id = meta.workspace_id;
            cache.meta.created_at = cache.meta.created_at || meta.created_at;
          }
        }
      }
      if (!cache) cache = {};
      return migrateIfNeeded().then(function (m) {
        if (fromMirror && m && m.ok) { cache.meta.schemaVersion = SCHEMA; flush(); }
        if (m && !m.ok) { try { console.warn('[PMC] 迁移未完成：', m.error); } catch (e) {} }
        startHeartbeat();
        if (!HAS_LOCK && !LOCK_DEGRADED) setReadonly(true);
        else if (LOCK_DEGRADED) { try { console.warn('[PMC] 写锁不可用，已降级为单写者模式'); } catch (e) {} }
      });
    }).catch(function () {
      var raw = lsGet(LS_KEY);
      try { cache = raw ? JSON.parse(raw) : {}; } catch (e) { cache = {}; }
      notifyQuota();
      legacyOk = true;
      startHeartbeat();
    }).then(function () {
      window.PMC_V22_ACTIVE = true; window.PMC_V23_ACTIVE = true; window.PMC_V24_ACTIVE = true;
      window.PMC_SHARE_ACTIVE = true; window.PMCCLOUD = null;
      window.PMC_READONLY = IS_READONLY;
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
      /* 业务层首屏渲染会重写 body，渲染完再补一次只读横幅 */
      if (IS_READONLY) { lockBarEl = null; showLockBar(); }
      // 业务层会整体重写 body.innerHTML，重写后把本地数据入口补回来
      try {
        new MutationObserver(function () {
          if (guardTimer) return;
          guardTimer = setTimeout(function () {
            guardTimer = null;
            if (!document.getElementById('v25Fab')) injectUI();
            if (IS_READONLY && !document.getElementById('v25LockBar')) { lockBarEl = null; showLockBar(); }
            if (!document.getElementById('v25AiBar') && !document.getElementById('v25AiPill')) { barClosed = false; aiNotice(); }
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
  /* 提示条收起状态：本地记忆，收起后折叠为左下角小胶囊，可随时展开 */
  function aiBarCollapsed() { return lsGet('pmc_v25_aibar_collapsed') === '1'; }
  function setAiBarCollapsed(v) { lsSet('pmc_v25_aibar_collapsed', v ? '1' : '0'); }
  function removeAiBar() {
    var b = document.getElementById('v25AiBar');
    if (b) b.remove();
    document.body.classList.remove('v25-aibar');
  }
  function aiPill() {
    if (aiBackend()) return;
    if (document.getElementById('v25AiPill')) return;
    var p = document.createElement('button');
    p.id = 'v25AiPill';
    p.type = 'button';
    p.className = 'v25-aibar-pill';
    p.title = '点击展开「AI 未启用」提示';
    p.innerHTML = '<span class="dot"></span>AI 说明';
    p.onclick = function () {
      setAiBarCollapsed(false);
      p.remove();
      barClosed = false;
      aiNotice();
    };
    document.body.appendChild(p);
  }
  function aiNotice() {
    if (aiBackend()) { removeAiBar(); var q = document.getElementById('v25AiPill'); if (q) q.remove(); return; }
    if (document.getElementById('v25AiBar')) return;
    if (aiBarCollapsed()) { barClosed = true; aiPill(); return; }
    var bar = document.createElement('div');
    bar.id = 'v25AiBar';
    bar.innerHTML = '<span class="v25-ai-long">⚪ <b>AI 增强未启用，基础功能可以正常使用。</b>记录、项目、成果卡、简历、英语、日报周报、备份导入导出全部可用；想用 AI 可自行配置自己的 API Key，费用自负。</span>' +
      '<span class="v25-ai-short">⚪ <b>AI 增强未启用</b> · 基础功能全部可用</span>' +
      '<span class="v25-ai-acts"><button id="v25GenDaily">本地生成日报</button><button id="v25GenWeekly">本地生成周报</button><button id="v25AiClose" title="收起为左下角小按钮，可随时展开">收起</button></span>';
    document.body.appendChild(bar);
    document.body.classList.add('v25-aibar');
    var pill = document.getElementById('v25AiPill');
    if (pill) pill.remove();
    document.getElementById('v25AiClose').onclick = function () {
      barClosed = true;
      setAiBarCollapsed(true);
      removeAiBar();
      aiPill();
    };
    document.getElementById('v25GenDaily').onclick = function () { localDraft('daily'); };
    document.getElementById('v25GenWeekly').onclick = function () { localDraft('weekly'); };
  }
  /* AI 配置变化时同步提示条：启用后收起，关闭/删除后再出现 */
  document.addEventListener('pmc-ai-changed', function () {
    var b = document.getElementById('v25AiBar');
    if (aiBackend()) {
      if (b) { b.remove(); document.body.classList.remove('v25-aibar'); }
      var p = document.getElementById('v25AiPill'); if (p) p.remove();
      return;
    }
    if (!b && !document.getElementById('v25AiPill')) aiNotice();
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
    var I = window.PMCICONS || {};
    var fab = document.createElement('button');
    fab.id = 'v25Fab'; fab.title = '数据与隐私'; fab.innerHTML = (I.lock || '') + '<span>数据</span>';
    document.body.appendChild(fab);
    var panel = document.createElement('div');
    panel.id = 'v25Panel'; panel.className = 'v25-panel';
    panel.innerHTML = [
      '<div class="v25-ph"><b>' + (I.lock || '') + ' 数据与隐私</b><button id="v25PClose">✕</button></div>',
      '<div class="v25-pb">',
      '<div class="v25-note">你的工作记录、项目、简历、附件、英语数据<b>只保存在这台设备的这个浏览器</b>，不会上传到任何服务器，也不会被其他访问者看到。换设备或换浏览器时，请用备份文件迁移。</div>',
      '<div class="v25-kv"><span>本机工作区</span><code id="v25Ws">-</code></div>',
      '<div class="v25-kv"><span>本地占用（含离线缓存）</span><code id="v25Usage">统计中…</code></div>',
      '<div class="v25-grp">',
      '<button id="v25Backup" class="primary">' + (I.download || '') + ' 立即备份（含附件）</button>',
      '<button id="v25Restore">' + (I.upload || '') + ' 从备份恢复</button>',
      '<button id="v25Csv">' + (I.file || '') + ' 导出工作记录 CSV</button>',
      '</div>',
      '<div class="v25-grp">',
      '<button id="v25Demo">' + (I.flask || '') + ' 载入示例数据（虚构）</button>',
      '<button id="v25Install" style="display:none">' + (I.monitor || '') + ' 添加到主屏幕 / 安装应用</button>',
      '<a class="v25-link" href="privacy.html" target="_blank" rel="noopener">阅读隐私与数据存储说明</a>',
      '</div>',
      '<div class="v25-grp v25-danger">',
      '<button id="v25Wipe">' + (I.trash || '') + ' 清空本机所有数据</button>',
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

  /* ---------- 备份 / 恢复（统一走 core.js 一套实现；兼容完整备份/面板备份/裸库三种格式） ---------- */
  function exportBackup() {
    if (window.PMCBACKUP && PMCBACKUP.export) return PMCBACKUP.export();
    toast('备份模块尚未就绪');
  }
  function importBackup() {
    if (window.PMCBACKUP && PMCBACKUP.import) return PMCBACKUP.import();
    toast('备份模块尚未就绪');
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
    try { HAS_LOCK = false; } catch (e) {}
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
    localDraft: localDraft, idbGet: idbGet, idbPut: idbPut, idbAll: idbAll, openIDB: openIDB,
    files: function () { return PMCFS; },
    lock: {
      has: function () { return HAS_LOCK; }, readonly: function () { return IS_READONLY; },
      release: releaseLock, take: lockForce, refresh: lockRefresh, tabId: function () { return TAB_ID; }
    },
    status: function () {
      return {
        tab: TAB_ID, hasLock: HAS_LOCK, readonly: IS_READONLY, degraded: LOCK_DEGRADED,
        schema: (cache && cache.meta && cache.meta.schemaVersion) || null, migratedNow: migratedNow,
        legacyOk: legacyOk, rev: (cache && cache.meta && cache.meta.rev) || 0
      };
    },
    SCHEMA: SCHEMA, IDB_NAME: IDB_NAME
  };

  /* 首页/抽屉内「本地日报 / 周报」按钮（纯规则、不联网，复用既有 localDraft） */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-v25local]');
    if (b) localDraft(b.dataset.v25local);
  });

  window.addEventListener('pagehide', function () { try { flush(); } catch (e) {} releaseLock(); });
  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return;
    if (HAS_LOCK || IS_READONLY) return;
    lockCAS(false).then(function (got) { if (got) { HAS_LOCK = true; setReadonly(false); } }).catch(function () {});
  });
  boot();
})();

