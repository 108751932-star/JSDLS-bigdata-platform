/* ===== 核心：全局状态、API 封装、工具函数、路由、菜单、图表配置 ===== */
(function () {
  const { reactive } = Vue;

  const store = reactive({
    token: localStorage.getItem('jsdls_token') || '',
    user: JSON.parse(localStorage.getItem('jsdls_user') || 'null'),
    unread: 0,
    collapsed: false,
    route: { path: '/home', query: {} },
    toasts: [],
    tick: 0,
  });

  // ---------- 路由（hash 模式） ----------
  function parseHash() {
    const h = location.hash.replace(/^#/, '') || '/home';
    const [p, qs] = h.split('?');
    const query = {};
    if (qs) new URLSearchParams(qs).forEach((v, k) => { query[k] = v; });
    store.route = { path: p || '/home', query };
  }
  function navigate(path, query) {
    let qs = '';
    if (query && Object.keys(query).length) {
      qs = '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    }
    const target = '#' + path + qs;
    if (location.hash === target) parseHash();
    else location.hash = target;
  }
  window.addEventListener('hashchange', () => { parseHash(); window.scrollTo(0, 0); });
  parseHash();

  // ---------- API ----------
  async function request(method, url, body, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (store.token) headers.Authorization = 'Bearer ' + store.token;
    let full = url;
    if (opts.params) {
      const qs = new URLSearchParams(Object.entries(opts.params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
      if (qs) full += (full.includes('?') ? '&' : '?') + qs;
    }
    let res;
    try {
      res = await fetch(full, { method, headers, body: body !== undefined && body !== null ? JSON.stringify(body) : undefined });
    } catch (e) {
      if (!opts.silent) toast('网络异常，请检查后端服务是否已启动', 'error');
      throw new Error('网络异常');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401) {
      if (store.token) {
        store.token = ''; store.user = null; localStorage.removeItem('jsdls_token'); localStorage.removeItem('jsdls_user');
        toast('登录已过期，请重新登录', 'error');
      }
      throw new Error((data && data.msg) || '未登录');
    }
    if (!res.ok || (data && data.code !== 0 && data.code !== undefined)) {
      const msg = (data && (data.msg || data.detail)) || ('请求失败（' + res.status + '）');
      if (!opts.silent) toast(msg, 'error');
      throw new Error(msg);
    }
    return data ? data.data : null;
  }
  const api = {
    get: (url, params, opts) => request('GET', url, null, { ...(opts || {}), params }),
    post: (url, body, opts) => request('POST', url, body || {}, opts),
    put: (url, body, opts) => request('PUT', url, body || {}, opts),
    del: (url, opts) => request('DELETE', url, null, opts),
  };

  // ---------- 提示 ----------
  let toastId = 0;
  function toast(msg, type = 'success', ms = 2600) {
    const id = ++toastId;
    store.toasts.push({ id, msg, type });
    setTimeout(() => {
      const i = store.toasts.findIndex(t => t.id === id);
      if (i >= 0) store.toasts.splice(i, 1);
    }, ms);
  }

  // ---------- 格式化 ----------
  function fmtNum(n) {
    n = Number(n || 0);
    if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + '亿';
    if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, '') + '万';
    return n.toLocaleString('zh-CN');
  }
  function fmtInt(n) { return Number(n || 0).toLocaleString('zh-CN'); }
  function fmtDate(s) { return s ? String(s).slice(0, 10) : '—'; }
  function fmtTime(s) { return s ? String(s).slice(0, 16) : '—'; }
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }

  // ---------- 状态映射 ----------
  const STATUS = {
    catalog: { draft: ['草稿', 'gray'], pending: ['待审核', 'orange'], published: ['已发布', 'blue'], online: ['已上线', 'green'], offline: ['已下线', 'gray'], rejected: ['已退回', 'red'] },
    order: { pending_center: ['待中心审核', 'orange'], pending_provider: ['待提供部门审核', 'blue'], approved: ['已通过', 'green'], rejected: ['已退回', 'red'], withdrawn: ['已撤销', 'gray'] },
    task: { pending: ['待执行', 'gray'], processing: ['执行中', 'blue'], completed: ['已完成', 'green'], overdue: ['已超期', 'red'], paused: ['已暂停', 'orange'] },
    shareTask: { running: ['运行中', 'green'], paused: ['已暂停', 'orange'], completed: ['已完成', 'blue'] },
    objection: { pending: ['待受理', 'orange'], accepted: ['已受理', 'blue'], processing: ['处理中', 'blue'], replied: ['已反馈', 'green'], closed: ['已办结', 'gray'] },
    demand: { submitted: ['待分发', 'orange'], distributed: ['已分发', 'blue'], responsible: ['已认领', 'cyan'], supplied: ['已供给', 'green'], closed: ['已办结', 'gray'] },
    appeal: { submitted: ['待受理', 'orange'], accepted: ['已受理', 'blue'], replied: ['已反馈', 'green'], rejected: ['不予受理', 'red'], closed: ['已办结', 'gray'] },
    alert: { open: ['未处理', 'red'], acked: ['已确认', 'orange'], resolved: ['已处置', 'green'] },
    evalTask: { draft: ['草稿', 'gray'], running: ['进行中', 'blue'], paused: ['已暂停', 'orange'], finished: ['已完成', 'green'] },
    evalResult: { generated: ['已生成', 'blue'], confirmed: ['已确认', 'cyan'], appealed: ['申诉中', 'orange'], published: ['已发布', 'green'] },
    issue: { open: ['待处理', 'red'], notified: ['已通知', 'orange'], fixed: ['已整改', 'green'], ignored: ['已忽略', 'gray'] },
    user: { active: ['正常', 'green'], disabled: ['已停用', 'gray'] },
    priority: { '高': 'red', '普通': 'blue', '低': 'gray' },
    level: { '紧急': 'red', '重要': 'orange', '一般': 'blue', '普通': 'gray' },
    msg: { unread: ['未读', 'red'], read: ['已读', 'gray'] },
    scope: { '共享': 'blue', '开放': 'cyan' },
  };
  function st(group, val) { return (STATUS[group] && STATUS[group][val]) || [val || '—', 'gray']; }

  // ---------- 菜单 ----------
  const MENU = [
    { group: '工作台', items: [
      { path: '/home', label: '门户首页', icon: 'home' },
      { path: '/search', label: '统一全文检索', icon: 'search' },
      { path: '/profile', label: '个人中心', icon: 'user' },
    ]},
    { group: '一门户两网站', items: [
      { path: '/portal/resources', label: '统一资源共享', icon: 'share' },
      { path: '/open/portal', label: '公共数据开放网站', icon: 'globe' },
      { path: '/share/stats', label: '共享统计分析', icon: 'chart' },
    ]},
    { group: '目录与共享', items: [
      { path: '/catalog/list', label: '资源目录管理', icon: 'folder' },
      { path: '/catalog/categories', label: '目录分类', icon: 'layers' },
      { path: '/share/approval', label: '申请审批', icon: 'check' },
      { path: '/share/tasks', label: '共享任务', icon: 'flow' },
      { path: '/share/objections', label: '数据异议', icon: 'alert' },
    ]},
    { group: '归集与治理', items: [
      { path: '/collect/tasks', label: '归集任务', icon: 'inbox' },
      { path: '/collect/jobs', label: '归集作业', icon: 'refresh' },
      { path: '/collect/rules', label: '校验规则', icon: 'shield' },
      { path: '/collect/quality', label: '质量问题', icon: 'checkc' },
      { path: '/collect/stats', label: '归集统计', icon: 'bars' },
    ]},
    { group: '供需对接', items: [
      { path: '/demand/list', label: '需求管理', icon: 'swap' },
      { path: '/demand/stats', label: '供需分析', icon: 'target' },
    ]},
    { group: '运行监控', items: [
      { path: '/monitor/overview', label: '运行总览', icon: 'activity' },
      { path: '/monitor/alerts', label: '告警中心', icon: 'bell' },
      { path: '/monitor/rules', label: '告警规则', icon: 'sliders' },
    ]},
    { group: '统计评估', items: [
      { path: '/evaluation/overview', label: '评估总览', icon: 'award' },
      { path: '/evaluation/indicators', label: '指标体系', icon: 'list' },
      { path: '/evaluation/models', label: '评估模型', icon: 'cube' },
      { path: '/evaluation/tasks', label: '评估任务', icon: 'calendar' },
      { path: '/evaluation/results', label: '评估结果', icon: 'medal' },
      { path: '/evaluation/appeals', label: '申诉管理', icon: 'message' },
    ]},
    { group: '标签画像', items: [
      { path: '/tag/overview', label: '标签总览', icon: 'tag' },
      { path: '/tag/list', label: '标签管理', icon: 'tags' },
      { path: '/tag/categories', label: '标签分类', icon: 'tree' },
      { path: '/tag/portraits', label: '画像管理', icon: 'portrait' },
    ]},
    { group: '统一支撑', items: [
      { path: '/system/users', label: '用户管理', icon: 'users' },
      { path: '/system/orgs', label: '组织机构', icon: 'building' },
      { path: '/system/roles', label: '角色权限', icon: 'key' },
      { path: '/system/apps', label: '应用管理', icon: 'grid' },
      { path: '/message/list', label: '消息中心', icon: 'mail' },
      { path: '/message/config', label: '消息配置', icon: 'settings' },
      { path: '/log/list', label: '日志查询', icon: 'file' },
      { path: '/log/overview', label: '日志分析', icon: 'pie' },
    ]},
    { group: '统一事务', items: [
      { path: '/portal/notices', label: '通知公告', icon: 'megaphone' },
      { path: '/portal/projects', label: '项目管理', icon: 'kanban' },
      { path: '/portal/kb', label: '知识中心', icon: 'book' },
    ]},
  ];

  // ---------- 图标（内联 SVG） ----------
  const ICON_PATHS = {
    home: 'M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM21 21l-4.3-4.3',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 21c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 15.7c2.4.6 4 2.3 4 5.3',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7.5 7.5 12 3l4.5 4.5',
    globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    bars: 'M4 20h16M6 16v-5M10 16V8M14 16v-8M18 16v-3',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    layers: 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5',
    check: 'M4 5h16v15H4zM8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5',
    flow: 'M5 4h6v5H5zM13 15h6v5h-6zM8 9v6h5M16 9v6',
    alert: 'M12 3 2 21h20zM12 9v6M12 18h.01',
    inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z',
    refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
    shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM8.5 12l2.5 2.5 4.5-5',
    checkc: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8 12.5l2.8 2.8L16.5 9',
    swap: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4',
    target: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2z',
    activity: 'M2 12h4l3-8 5 16 3-8h5',
    bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0',
    sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
    award: 'M12 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM8.5 14 7 22l5-3 5 3-1.5-8',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    cube: 'M12 3 3 7.5v9L12 21l9-4.5v-9zM3 7.5 12 12l9-4.5M12 12v9',
    calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
    medal: 'M8 3h8l-1 7H9zM12 10a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z',
    message: 'M4 5h16v12H9l-5 4z',
    tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
    tags: 'M3 11V4h7l8 8-7 7zM7 8h.01M14 4l7 7-7 7',
    tree: 'M12 3v5M6 8h12M6 8v4M18 8v4M6 12h.01M18 12h.01M12 8v4M12 12h.01',
    portrait: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 21c0-4 3.2-6.5 7-6.5s7 2.5 7 6.5',
    building: 'M4 21V5l8-2v18M12 21h8V9h-8M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2',
    key: 'M14 3a6 6 0 1 1-3.5 10.9L4 20.5V17h-2v-3h3l4-4A6 6 0 0 1 14 3zM16 7h.01',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    settings: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM19 12l2 1-2 4-2-1-2 1-1 2h-4l-1-2-2-1-2 1-2-4 2-1v-2L3 9l2-4 2 1 2-1 1-2h4l1 2 2 1 2-1 2 4-2 1z',
    file: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
    pie: 'M12 3a9 9 0 1 0 9 9h-9zM14 3.5V10h6.5A9 9 0 0 0 14 3.5z',
    megaphone: 'M3 10v4l4 1 3 5h3l-2-4 9 3V5L8 9H4a1 1 0 0 0-1 1z',
    kanban: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
    book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13',
    logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
    lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
    plus: 'M12 5v14M5 12h14',
    clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3 2',
    star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z',
  };
  function iconSvg(name, size = 18) {
    const p = ICON_PATHS[name] || ICON_PATHS.grid;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg>`;
  }

  // ---------- 图表配置 ----------
  const PALETTE = ['#1b5fdc', '#0e9fb5', '#7c3aed', '#f59e0b', '#16a34a', '#ef4444', '#3b82f6', '#14b8a6', '#a855f7', '#f97316'];
  function lineOption(series, opts = {}) {
    return {
      color: PALETTE,
      tooltip: { trigger: 'axis' },
      legend: series.length > 1 ? { top: 0, right: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: '#6b7280', fontSize: 12 } } : undefined,
      grid: { left: 8, right: 12, top: series.length > 1 ? 34 : 14, bottom: 4, containLabel: true },
      xAxis: { type: 'category', data: opts.categories || [], boundaryGap: false, axisLine: { lineStyle: { color: '#e5e9f2' } }, axisLabel: { color: '#8a94a6', fontSize: 11 }, axisTick: { show: false } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef1f6' } }, axisLabel: { color: '#8a94a6', fontSize: 11, formatter: opts.yFmt || '{value}' } },
      series: series.map(s => ({
        name: s.name, type: 'line', smooth: true, symbol: 'circle', symbolSize: 5, showSymbol: false,
        data: s.data, lineStyle: { width: 2.5 }, areaStyle: s.area === false ? undefined : {
          opacity: 0.12, color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: s.color || PALETTE[0] }, { offset: 1, color: 'rgba(255,255,255,0)' }])
        },
      })),
    };
  }
  function barOption(categories, values, opts = {}) {
    const horizontal = opts.horizontal;
    const cat = { type: 'category', data: categories, axisLine: { lineStyle: { color: '#e5e9f2' } }, axisTick: { show: false }, axisLabel: { color: '#6b7280', fontSize: 11, width: opts.labelWidth || 90, overflow: 'truncate' } };
    const val = { type: 'value', splitLine: { lineStyle: { color: '#eef1f6' } }, axisLabel: { color: '#8a94a6', fontSize: 11, formatter: opts.yFmt || '{value}' } };
    return {
      color: [opts.color || '#1b5fdc'],
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 16, top: 14, bottom: 4, containLabel: true },
      xAxis: horizontal ? val : cat, yAxis: horizontal ? { ...cat, inverse: true } : val,
      series: [{ type: 'bar', data: values, barMaxWidth: opts.maxWidth || 20, itemStyle: { borderRadius: horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0], color: opts.gradient === false ? undefined : new echarts.graphic.LinearGradient(0, 0, horizontal ? 1 : 0, horizontal ? 0 : 1, [{ offset: 0, color: opts.color2 || '#60a5fa' }, { offset: 1, color: opts.color || '#1b5fdc' }]) } }],
    };
  }
  function pieOption(data, opts = {}) {
    return {
      color: opts.colors || PALETTE,
      tooltip: { trigger: 'item', formatter: '{b}：{c}（{d}%）' },
      legend: { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: '#6b7280', fontSize: 11 } },
      series: [{ type: 'pie', radius: opts.ring === false ? ['0%', '62%'] : ['48%', '72%'], center: ['50%', '44%'], avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
        label: { show: !!opts.label, formatter: '{b}\n{d}%', fontSize: 11, color: '#4b5563' }, labelLine: { show: false }, data }],
    };
  }
  function radarOption(indicators, values) {
    return {
      color: ['#1b5fdc'],
      tooltip: {},
      radar: { indicator: indicators.map(i => ({ name: i.name, max: i.max || 20 })), radius: '62%', splitNumber: 4, axisName: { color: '#6b7280', fontSize: 11 }, splitArea: { areaStyle: { color: ['#f8fafd', '#fff'] } }, splitLine: { lineStyle: { color: '#e5e9f2' } }, axisLine: { lineStyle: { color: '#e5e9f2' } } },
      series: [{ type: 'radar', data: [{ value: values, name: '平均得分', areaStyle: { opacity: 0.18 }, lineStyle: { width: 2 } }] }],
    };
  }

  window.JS = { store, api, toast, navigate, parseHash, fmtNum, fmtInt, fmtDate, fmtTime, pct, st, STATUS, MENU, iconSvg, PALETTE, lineOption, barOption, pieOption, radarOption };
})();
