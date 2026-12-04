/* 可自行修改系统名称、阶段标签与模板配置 */
window.APP_CONFIG={title:'PMC 个人智能工作台 · 免费公开版',version:'1.0.0',phases:['阶段一：业务支持','阶段二：新品计划'],tags:['简历重点成果','样品跟进','内销上市','压力面问题','PMC术语','供应链词汇','商务口语'],templates:{'新品齐套跟进':'记录新品节点、样品进度、需求、缺口及措施。','需求对接':'记录需求来源、变更内容、影响评估与跟进结论。','周报素材':'本周完成、风险事项、跨部门协同、下周计划。','复盘记录':'做对了什么、哪里卡住、下次怎么改。'}};

/* ===== AI 后端默认配置（V2.4.1 起）=====
 * 前端不再直连火山方舟、也不再持有任何 API Key。
 * 所有 AI 请求（文本 + 图片）都发到本机代理 server/pmc-ai-proxy.js，
 * 代理在自己的 secrets.json 里拿 Key 再转发方舟 —— 浏览器、网页源码、LocalStorage 里都没有密钥。
 *
 * 启动代理：双击桌面「⑥ 启动 AI 代理」，或在项目目录执行  node server/pmc-ai-proxy.js
 * 想换回自建网关：把 baseUrl 改成网关域名、password 填访问口令即可（接口约定同为 /api/chat）。
 */
window.PMC_DEFAULT_BACKEND={
  baseUrl:'http://127.0.0.1:8790',
  password:''
};

/* 个人云端素材库：已改接到本环境 CloudBase PostgreSQL（public.pmc_workspace 表，
 * 按 auth.uid() 行级隔离），与站点首页共用邮箱登录态；同源即可自动带上会话。 */
window.PMC_CLOUD_CONFIG={enabled:false,autoSync:false};window.PMC_DEFAULT_BACKEND={baseUrl:'',password:''};

/* 文本模型名（仅老链路兜底用；新链路以代理的 secrets.json 为准） */
window.PMC_ARK_MODEL='deepseek-v4-1-flash-261017';

/* ===== 旧版 Key 托管配置（保留但不再使用）=====
 * V2.4.1 起前端不再读取这张表里的 Key：Key 由本机代理在服务端使用。
 * 保留这段是为了兼容老版本页面（/v231/、/workbench/）仍能工作。
 */
window.PMC_SECRETS={env:'pmc-d8gpezgu98be84868',accessKey:'eyJhbGciOiJSUzI1NiIsImtpZCI6ImJkNmZkMDljLWZiNTEtNDFhNS1hOTIzLTdkMjE3ZTA4OTY3MCJ9.eyJpc3MiOiJodHRwczovL3BtYy1kOGdwZXpndTk4YmU4NDg2OC5hcC1zaGFuZ2hhaS50Y2ItYXBpLnRlbmNlbnRjbG91ZGFwaS5jb20iLCJzdWIiOiJhbm9uIiwiYXVkIjoicG1jLWQ4Z3Blemd1OThiZTg0ODY4IiwiZXhwIjo0MDk5OTUwNjMwLCJpYXQiOjE3OTYyNjc0MzAsIm5vbmNlIjoib1d0OG8yWnhUbnktR0pTd2g1RDV5USIsImF0X2hhc2giOiJvV3Q4bzJaeFRueS1HSlN3aDVENXlRIiwibmFtZSI6IkFub255bW91cyIsInNjb3BlIjoiYW5vbnltb3VzIiwicHJvamVjdF9pZCI6InBtYy1kOGdwZXpndTk4YmU4NDg2OCIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.R-MttZRvx8mNsDEi1ScXv-IKcWqnfPd9OSm4w0ttiKALp5rp7xEooRYbFVlb6FxzBEw-Cwy_NnmWV3LgS-OKqTFW75A2OgkoaQB1_-12XZZ4HzD-4ofqdVjZfy48qk4nTUdPExuF72VAoY4Zmx94BaHxFsllpin2KMP8n6_ZxgmLcMJWxcz38IJDPd00NtC_FQ1VoQtZGmssmPNwpUg0HX1x9LTT--VY0eZqg6bJ3ftB13yi530pImsqWEU7h1qgWvb3QqlTKAUXytNLV9TPGYFkGjAAqrLTHNRnLmhHln4lrN7ZRm9Q_jngDRVBDv7njanCAoyvnxEXT_n-kDO4iA',table:'pmc_secrets',column:'ark_api_key',modelColumn:'model'};
