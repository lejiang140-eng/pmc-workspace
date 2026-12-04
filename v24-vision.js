/* PMC V2.4 · 视觉（图片理解）前端模块
 * 职责：
 *   1) 所有图片请求只发往本机代理 http://127.0.0.1:8790，浏览器里没有 Key；
 *   2) 设置页里给出「代理地址 / 模型 ID 或 Endpoint ID / 调用开关 / 费用提示 / 测试连接」；
 *   3) 客户端做格式与体积检查，失败重试一次，错误翻成人话；
 *   4) 不在前端伪造「连接成功」：所有结论都来自代理真实返回。
 */
(function () {
  const KEY = 'pmc_v24_vision';
  const DEFAULTS = {
    enabled: false,
    proxy: '',
    model: 'doubao-seed-2-1-lite-260915',
    modelType: 'modelId',      // modelId | endpointId
    timeout: 75,               // 秒（前端兜底超时；代理内部更长，26 秒会有“还在处理”提示）
    maxMB: 8,                  // 单图上限
    deep: false,               // 深度识别：开模型思考，更全但慢约 10 倍、贵约 30 倍
    showCost: true
  };

  /* 一次性迁移：旧版把方舟 Key 存浏览器 localStorage；现在 Key 只在服务端，清掉浏览器副本 */
  (function migrate() {
    try {
      if (localStorage.getItem('pmc_ark_key')) localStorage.removeItem('pmc_ark_key');
      const raw = localStorage.getItem('pmc_v22_backend');
      if (raw) {
        const b = JSON.parse(raw) || {};
        if (/ark\.cn-beijing\.volces\.com/i.test(b.baseUrl || '')) localStorage.removeItem('pmc_v22_backend');
      }
    } catch (e) { /* 忽略 */ }
  })();

  function cfg() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
    return Object.assign({}, DEFAULTS, saved);
  }
  function save(patch) {
    const next = Object.assign(cfg(), patch || {});
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  }
  function base() { return String(cfg().proxy || '').replace(/\/+$/, ''); }
  function enabled() { return !!cfg().enabled && !!base(); }

  /* 调用统计（只记次数与 token，不记图片内容） */
  const STATS = 'pmc_v24_vision_stats';
  function stats() {
    try { return JSON.parse(localStorage.getItem(STATS) || '{}') || {}; } catch (e) { return {}; }
  }
  function addStats(patch) {
    const s = Object.assign({ calls: 0, ok: 0, fail: 0, promptTokens: 0, completionTokens: 0, lastAt: '', lastModel: '', lastKB: 0 }, stats(), patch || {});
    localStorage.setItem(STATS, JSON.stringify(s));
    return s;
  }
  /* 费用估算：方舟公开价目表 doubao-seed-2.1-lite 输入 0.4 元/百万 token 起、输出 6 元/百万 token 起
     （分段计费，以控制台账单为准）。这里只做量级提示，不声称免费。 */
  const PRICE = { in: 0.4 / 1e6, out: 6 / 1e6 };
  function estimate(usage) {
    if (!usage) return null;
    const pt = Number(usage.prompt_tokens || 0), ct = Number(usage.completion_tokens || 0);
    const cost = pt * PRICE.in + ct * PRICE.out;
    return { promptTokens: pt, completionTokens: ct, cost, text: cost < 0.0001 ? '<0.0001 元' : cost.toFixed(4) + ' 元' };
  }

  /* fetch 直接被浏览器拦掉时，最常见两种原因：代理没启动 / 浏览器不放行"本地网络访问" */
  function lnaText(e) {
    const m = String((e && e.message) || e || '');
    const loopbackPage = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
    if (loopbackPage) {
      return '连不上本机 AI 代理（' + base() + '）。\n请双击桌面「⑥ 启动 AI 代理」，或在项目目录执行 node server/pmc-ai-proxy.js。';
    }
    return '浏览器拦住了这次请求（Failed to fetch）。两种可能：\n' +
      '① 本机 AI 代理没启动 → 双击桌面「⑥ 启动 AI 代理」；\n' +
      '② 浏览器不允许这个网页访问本地网络 → 看地址栏左侧的权限图标，把「本地网络访问」设为允许；\n' +
      '   或者直接用本机入口打开工作台：http://127.0.0.1:8790/v24/ （同源，不需要授权）。';
  }

  function errText(code, message) {
    const map = {
      model_not_open: message,
      model_not_found: message,
      ark_key_invalid: message,
      rate_limited: message,
      too_large: message,
      bad_format: message,
      empty_content: message,
      proxy_down: '连不上本机 AI 代理（' + base() + '）。\n请双击桌面「⑥ 启动 AI 代理」，或在项目目录执行：node server/pmc-ai-proxy.js',
      timeout: '识别超时（' + cfg().timeout + ' 秒）。图片太大或网络慢时可以重试一次；连续超时请把图片压小一点。'
    };
    return map[code] || message || ('调用失败（' + code + '）');
  }

  async function jfetch(url, opt, ms) {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), ms || 15000);
    try {
      const r = await fetch(url, Object.assign({ signal: ctrl.signal }, opt || {}));
      const txt = await r.text();
      let data = null;
      try { data = JSON.parse(txt); } catch (e) { data = { raw: txt }; }
      return { status: r.status, data };
    } finally { clearTimeout(to); }
  }

  async function health() {
    try {
      const r = await jfetch(base() + '/health', { method: 'GET' }, 6000);
      if (r.status === 200 && r.data && r.data.ok) return { ok: true, ...r.data };
      return { ok: false, code: 'health', message: '代理返回异常：HTTP ' + r.status };
    } catch (e) {
      return { ok: false, code: 'proxy_down', message: errText('proxy_down') };
    }
  }

  async function selfTest(modelOverride) {
    const model = String(modelOverride || cfg().model || '').trim();
    const t0 = Date.now();
    try {
      const r = await jfetch(base() + '/api/vision/self-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model })
      }, (cfg().timeout + 20) * 1000);
      const d = r.data || {};
      if (d.steps && d.steps.length) return { ok: !!d.ok, steps: d.steps, model: d.model, latencyMs: d.latencyMs, usage: d.usage, code: d.code, message: d.message, totalMs: Date.now() - t0 };
      return { ok: false, steps: [{ name: '代理可达', ok: r.status === 200, detail: 'HTTP ' + r.status }], message: (d.error && d.error.message) || '自检失败', code: 'selftest' };
    } catch (e) {
      return {
        ok: false, totalMs: Date.now() - t0,
        steps: [{ name: '本地代理可达', ok: false, detail: errText('proxy_down') }],
        code: 'proxy_down', message: errText('proxy_down')
      };
    }
  }

  function checkImage(dataUrl) {
    const m = String(dataUrl || '').match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
    if (!m) throw { code: 'bad_format', message: '图片读取失败：只支持 PNG / JPEG / WEBP 等常见格式' };
    const mime = m[1].toLowerCase();
    if (!/^image\/(png|jpe?g|webp|gif|bmp)$/.test(mime)) throw { code: 'bad_format', message: '这个格式（' + mime + '）模型看不了，请转成 PNG 或 JPG' };
    const bytes = Math.floor(m[2].length * 0.75);
    const max = Number(cfg().maxMB || 8) * 1024 * 1024;
    if (bytes > max) throw { code: 'too_large', message: '图片约 ' + (bytes / 1048576).toFixed(1) + 'MB，超过 ' + cfg().maxMB + 'MB 上限，请先压缩' };
    return { mime, bytes };
  }

  /* 前端再压一道：长边 >1600 或 >1.6MB 时重采样，避免上传大图 */
  async function shrink(dataUrl, mime) {
    const maxSide = 1600, maxBytes = 1.6 * 1024 * 1024;
    const bytes = Math.floor((dataUrl.split(',')[1] || '').length * 0.75);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('图片解码失败'));
      i.src = dataUrl;
    });
    if (bytes <= maxBytes && Math.max(img.width, img.height) <= maxSide) return dataUrl;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale);
    cv.height = Math.round(img.height * scale);
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, cv.width, cv.height);
    cx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.86);
  }

  async function extract(opt) {
    const o = opt || {};
    if (!enabled()) throw { code: 'disabled', message: '免费公开版未启用图片理解（不调用任何付费模型）。图片会作为附件保存在你的浏览器；文字内容请手动输入或用「粘贴文本」方式录入。如你自建了本机代理，可在「系统设置 → AI后端配置 → 图片识别」里自行开启。' };
    const c = checkImage(o.dataUrl);
    const dataUrl = await shrink(o.dataUrl, c.mime);
    const payload = {
      image: { dataUrl, mime: (dataUrl.match(/^data:(image\/[a-z0-9.+-]+);/i) || [])[1] || c.mime },
      prompt: o.prompt || '',
      model: String(cfg().model || '').trim(),
      maxTokens: o.maxTokens || 1600,
      thinking: (o.thinking || (cfg().deep ? 'auto' : 'disabled'))
    };

    let lastErr = null;
    const rounds = 2;
    for (let i = 0; i < rounds; i++) {
      const t0 = Date.now();
      try {
        const r = await jfetch(base() + '/api/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }, cfg().timeout * 1000);
        const d = r.data || {};
        if (r.status === 200 && d.ok) {
          const est = estimate(d.usage);
          addStats({
            calls: stats().calls + 1, ok: stats().ok + 1,
            promptTokens: (stats().promptTokens || 0) + (est ? est.promptTokens : 0),
            completionTokens: (stats().completionTokens || 0) + (est ? est.completionTokens : 0),
            lastAt: new Date().toISOString(), lastModel: d.model, lastKB: d.imageKB || 0
          });
          return { ok: true, text: d.text, model: d.model, usage: d.usage, estimate: est, latencyMs: d.latencyMs || (Date.now() - t0), imageKB: d.imageKB };
        }
        lastErr = { code: d.code || 'vision_failed', message: errText(d.code, d.message), status: r.status };
        /* 未开通 / 参数错 / 鉴权错：重试没意义，直接返回 */
        if (!/rate_limited|upstream|network|empty_content/.test(lastErr.code)) break;
      } catch (e) {
        const aborted = e && e.name === 'AbortError';
        lastErr = { code: aborted ? 'timeout' : 'network', message: aborted ? errText('timeout') : lnaText(e) };
      }
      if (i < rounds - 1) await new Promise(r => setTimeout(r, 800));
    }
    addStats({ calls: stats().calls + 1, fail: stats().fail + 1, lastAt: new Date().toISOString() });
    throw lastErr;
  }

  /* ---------------- 设置页卡片 ---------------- */
  const CARD_ID = 'pmcVisionCard';

  function injectStyle() {
    if (document.getElementById('pv-style')) return;
    const css = document.createElement('style');
    css.id = 'pv-style';
    css.textContent = [
      '#pmcVisionCard .pv-field{margin:0 0 14px}',
      '#pmcVisionCard .pv-field>label{display:block;font-size:13px;font-weight:600;color:var(--text,#344054);margin-bottom:6px}',
      '#pmcVisionCard .pv-field>input,#pmcVisionCard .pv-field>select{width:100%;box-sizing:border-box}',
      '#pmcVisionCard .pv-field .t,#pmcVisionCard .pv-tip{font-size:12px;color:var(--muted,#8a94a6);margin-top:5px;line-height:1.6}',
      '#pmcVisionCard .pv-check{display:inline-flex;align-items:center;gap:8px;font-weight:400;font-size:13px;color:var(--text,#344054);cursor:pointer}',
      '#pmcVisionCard .pv-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
      '#pmcVisionCard .pv-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:4px}',
      '#pmcVisionCard code{background:rgba(102,136,232,.1);padding:1px 5px;border-radius:4px}',
      '#pmcVisionCard ol{padding-left:20px}',
      '@media(max-width:560px){#pmcVisionCard .pv-row{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(css);
  }

  function cardHTML() {
    const c = cfg();
    const s = stats();
    const h = window.__visionHealth || null;
    const dot = !c.enabled ? '⚪ 已关闭' : (!h ? '⚪ 未检测' : (h.ok ? '🟢 代理正常' : '🔴 代理未连上'));
    return `<div class="card" id="${CARD_ID}">
      <h3 class="sectiontitle">🖼 图片识别（视觉模型）</h3>
      <div class="notice ${c.enabled ? '' : 'warn'}">
        图片只发给你自己电脑上的代理（${base()}），再由代理转给火山方舟；<b>浏览器里没有 API Key</b>，图片也不会发给任何第三方。
        <br>状态：<b>${dot}</b> ｜ 模型：<code>${esc(c.model || '未填')}</code>（${c.modelType === 'endpointId' ? 'Endpoint ID' : 'Model ID'}）
      </div>
      <div class="pv-field">
        <label>① 调用开关</label>
        <label class="pv-check"><input type="checkbox" id="pv-enabled" ${c.enabled ? 'checked' : ''}> 允许上传图片做识别（关闭后图片只存附件，不发送）</label>
      </div>
      <div class="pv-field"><label>② 本机代理地址</label>
        <input id="pv-proxy" value="${esc(c.proxy)}" placeholder="http://127.0.0.1:8790">
        <div class="t">代理就是 <code>server/pmc-ai-proxy.js</code>，Key 在它自己的 secrets.json 里，不在网页里。启动方式：双击桌面「⑥ 启动 AI 代理」。</div>
        <div class="t">📌 现在这个代理<b>同时也能直接打开工作台</b>：<code>http://127.0.0.1:8790/v24/</code>。用云端网址打开时，浏览器首次会问「是否允许访问本地网络」，点<b>允许</b>即可；不想授权就用上面这个本机入口（同源，不需要授权，但浏览器数据与云端入口是分开的两份）。</div>
      </div>
      <div class="pv-field"><label>③ 模型标识类型</label>
        <select id="pv-modeltype">
          <option value="modelId" ${c.modelType !== 'endpointId' ? 'selected' : ''}>Model ID（形如 doubao-seed-2-1-lite-260915）</option>
          <option value="endpointId" ${c.modelType === 'endpointId' ? 'selected' : ''}>Endpoint ID（形如 ep-2024xxxx-xxxxx，仅当你建了推理接入点）</option>
        </select>
        <div class="t">两者不能混填：Model ID 直接填模型名；只有你在方舟「在线推理 → 创建推理接入点」之后，才有 <code>ep-</code> 开头的 Endpoint ID。</div>
      </div>
      <div class="pv-field"><label>④ 视觉模型</label>
        <input id="pv-model" value="${esc(c.model)}" placeholder="doubao-seed-2-1-lite-260915">
        <div class="t">这里改的是「图片识别」用的模型，<b>不影响</b>文本模型（文本仍走上面的 AI 后端）。</div>
      </div>
      <div class="pv-row">
        <div class="pv-field"><label>超时（秒）</label><input id="pv-timeout" type="number" min="10" max="120" value="${c.timeout}"></div>
        <div class="pv-field"><label>单图上限（MB）</label><input id="pv-maxmb" type="number" min="1" max="20" value="${c.maxMB}"></div>
      </div>
      <div class="pv-field">
        <label class="pv-check"><input type="checkbox" id="pv-deep" ${c.deep ? 'checked' : ''}> 深度识别（开模型思考：看得更全，但慢约 10 倍、贵约 30 倍）</label>
        <div class="t">默认关闭：一张表 3～4 秒、约 0.002 元。开启后同样的图要 30～50 秒、约 0.04 元，适合信息特别密的整页截图。</div>
      </div>
      <div class="pv-bar">
        <button class="primary" data-action="pv-save">保存设置</button>
        <button data-action="pv-test">测试连接（真实调用）</button>
        <span class="badge ${h && h.ok ? 'ok' : 'warn'}" id="pv-badge">${h && h.ok ? '代理已连上' : '未检测'}</span>
      </div>
      <div id="pv-result" style="margin-top:10px"></div>
      <div class="notice" style="margin-top:12px">
        💰 <b>费用</b>：方舟按 token 计费，不是永久免费。公开价目表里 doubao-seed-2.1-lite 输入约 0.4 元/百万 tokens 起、输出约 6 元/百万 tokens 起（分段计费，以控制台账单为准）。
        本机累计：<b>${s.calls || 0}</b> 次调用（成功 ${s.ok || 0} / 失败 ${s.fail || 0}），累计输入 ${s.promptTokens || 0} tokens、输出 ${s.completionTokens || 0} tokens，
        粗略估算 <b>${(((s.promptTokens || 0) * PRICE.in) + ((s.completionTokens || 0) * PRICE.out)).toFixed(4)} 元</b>。
        <br>建议：先用小图测试；确认准确后再批量用。额度/欠费以方舟控制台为准。
      </div>
    </div>`;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderTest(r) {
    const box = document.getElementById('pv-result');
    if (!box) return;
    const steps = (r.steps || []).map(s => `<li style="margin:4px 0">${s.ok ? '✅' : '❌'} <b>${esc(s.name)}</b>：<span style="color:${s.ok ? '#15803d' : '#b91c1c'}">${esc(s.detail || '')}</span></li>`).join('');
    const est = r.usage ? estimate(r.usage) : null;
    box.innerHTML = `<div class="notice ${r.ok ? '' : 'warn'}">
      <b>${r.ok ? '测试通过：图片确实进了模型并读出了内容' : '测试未通过'}</b>${r.totalMs ? '（' + r.totalMs + 'ms）' : ''}
      <ol style="margin:8px 0 0;padding-left:20px">${steps || '<li>没有返回步骤</li>'}</ol>
      ${r.code ? `<div style="margin-top:6px;color:#b91c1c">错误码：<code>${esc(r.code)}</code></div>` : ''}
      ${est ? `<div style="margin-top:6px">本次消耗：输入 ${est.promptTokens} tokens、输出 ${est.completionTokens} tokens，约 ${est.text}</div>` : ''}
    </div>`;
  }

  function bindCard() {
    const card = document.getElementById(CARD_ID);
    if (!card || card.__bound) return;
    card.__bound = true;

    card.querySelector('[data-action="pv-save"]').onclick = () => {
      const proxy = card.querySelector('#pv-proxy').value.trim();
      if (proxy && !/^https?:\/\//i.test(proxy)) return alert('代理地址要以 http:// 或 https:// 开头');
      save({
        enabled: card.querySelector('#pv-enabled').checked,
        proxy,
        modelType: card.querySelector('#pv-modeltype').value,
        model: card.querySelector('#pv-model').value.trim(),
        timeout: Math.max(10, Math.min(120, Number(card.querySelector('#pv-timeout').value) || 75)),
        maxMB: Math.max(1, Math.min(20, Number(card.querySelector('#pv-maxmb').value) || 8)),
        deep: !!(card.querySelector('#pv-deep') && card.querySelector('#pv-deep').checked)
      });
      if (window.PMCV22 && PMCV22.toast) PMCV22.toast('图片识别设置已保存');
      window.PMCV22 && PMCV22.navigate && PMCV22.navigate('v22-aiconfig');
    };

    card.querySelector('[data-action="pv-test"]').onclick = async () => {
      const btn = card.querySelector('[data-action="pv-test"]');
      const box = document.getElementById('pv-result');
      btn.disabled = true;
      if (box) box.innerHTML = '<div class="notice">正在真实调用：① 检查代理 ② 检查 Key ③ 调模型 ④ 让模型读一张自检图片…最长约 40 秒。</div>';
      const model = card.querySelector('#pv-model').value.trim();
      const r = await selfTest(model);
      window.__visionHealth = { ok: r.ok, at: Date.now() };
      const badge = document.getElementById('pv-badge');
      if (badge) { badge.textContent = r.ok ? '代理 + 模型均正常' : '未通过'; badge.className = 'badge ' + (r.ok ? 'ok' : 'warn'); }
      renderTest(r);
      btn.disabled = false;
    };
  }

  function injectCard() {
    if (window.PMCV22 && PMCV22.ui && (PMCV22.ui.lastPage || PMCV22.ui.page) !== 'v22-aiconfig') return;
    injectStyle();
    if (document.getElementById(CARD_ID)) { bindCard(); return; }
    const be = document.getElementById('be-card');
    if (!be) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHTML();
    be.parentNode.insertBefore(wrap.firstElementChild, be.nextSibling);
    bindCard();
    /* 顺带检测一次代理，卡片上直接显示状态 */
    health().then(h => {
      window.__visionHealth = { ok: h.ok, at: Date.now() };
      const badge = document.getElementById('pv-badge');
      if (badge && h.ok) { badge.textContent = '代理已连上'; badge.className = 'badge ok'; }
    });
  }

  /* 页面渲染钩子：复用 V2.4 fx 的 navigate 钩法，但独立挂，避免相互影响 */
  function hook() {
    const N = () => window.PMCV22;
    if (!N() || !N().navigate || N().navigate.__pvHooked) return setTimeout(hook, 600);
    const orig = N().navigate;
    const wrapped = function () {
      const r = orig.apply(this, arguments);
      setTimeout(injectCard, 60);
      return r;
    };
    wrapped.__pvHooked = true;
    N().navigate = wrapped;
    setTimeout(injectCard, 800);
  }
  hook();
  document.addEventListener('click', () => setTimeout(injectCard, 80), true);

  window.PMC_VISION = {
    cfg, save, enabled, health, selfTest, extract,
    estimate, stats,
    costText(usage) { const e = estimate(usage); return e ? e.text : ''; },
    /* 给 composer 用：返回可读的失败原因 */
    explain(err) { return errText(err && err.code, err && err.message); }
  };
})();

