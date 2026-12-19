/* ===== 统一日志系统：日志查询、日志分析 ===== */
(function () {
  const { Pager, Chart, StatCard } = Components;
  const { fmtTime, fmtDate, fmtNum, fmtInt } = JS;

  const COLS = {
    login: [
      { key: 'username', label: '登录账号', width: '130px' }, { key: 'real_name', label: '姓名', width: '110px' },
      { key: 'ip', label: '登录IP', width: '150px' }, { key: 'result', label: '结果', width: '90px', tag: true },
      { key: 'reason', label: '失败原因' }, { key: 'created_at', label: '登录时间', width: '160px' },
    ],
    operation: [
      { key: 'username', label: '账号', width: '110px' }, { key: 'real_name', label: '姓名', width: '90px' },
      { key: 'module', label: '业务模块', width: '150px' }, { key: 'action', label: '操作', width: '170px' },
      { key: 'target', label: '操作对象' }, { key: 'detail', label: '操作详情' }, { key: 'ip', label: 'IP地址', width: '140px' },
      { key: 'created_at', label: '操作时间', width: '160px' },
    ],
    access: [
      { key: 'username', label: '账号', width: '110px' }, { key: 'real_name', label: '姓名', width: '90px' },
      { key: 'module', label: '访问模块', width: '150px' }, { key: 'path', label: '访问路径' },
      { key: 'ip', label: 'IP地址', width: '150px' }, { key: 'result', label: '访问结果', width: '100px', tag: true },
      { key: 'created_at', label: '访问时间', width: '160px' },
    ],
    service: [
      { key: 'caller', label: '调用方', width: '150px' }, { key: 'service_name', label: '服务名称' },
      { key: 'method', label: '方法', width: '80px' }, { key: 'path', label: '接口路径' },
      { key: 'status_code', label: '状态码', width: '80px' }, { key: 'duration_ms', label: '耗时(ms)', width: '90px' },
      { key: 'result', label: '调用结果', width: '90px' }, { key: 'created_at', label: '调用时间', width: '160px' },
    ],
  };

  window.Pages['LogList'] = {
    components: { Pager },
    data() {
      return {
        kind: 'login', rows: [], total: 0, page: 1, size: 12, keyword: '', result: '', loading: false,
        tabs: [['login', '登录日志'], ['operation', '操作日志'], ['access', '访问日志'], ['service', '服务调用日志']],
        resultOpts: { login: ['成功', '失败'], operation: [], access: ['正常', '越权拦截'], service: ['成功', '失败'] },
      };
    },
    computed: {
      cols() { return COLS[this.kind]; },
      results() { return this.resultOpts[this.kind] || []; },
    },
    mounted() { this.load(); },
    methods: {
      fmtTime,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/system/logs/' + this.kind, { page: this.page, page_size: this.size, keyword: this.keyword, result: this.result });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      switchTab(k) { this.kind = k; this.result = ''; this.keyword = ''; this.load(1); },
      reset() { this.keyword = ''; this.result = ''; this.load(1); },
      tagClass(v) { return (v === '成功' || v === '正常') ? 'tag-green' : 'tag-red'; },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>日志查询</b></div>
            <h2>日志查询</h2>
            <p>统一汇聚平台登录日志、操作日志、访问日志与服务调用日志，支持按关键字与结果检索审计</p>
          </div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: kind === t[0]}" @click="switchTab(t[0])">{{t[1]}}</div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" :placeholder="kind === 'service' ? '搜索调用方 / 服务名称 / 路径' : '搜索账号 / 姓名 / 模块 / 操作对象'" @keyup.enter="load(1)" />
            <select class="select" v-if="results.length" v-model="result" @change="load(1)">
              <option value="">结果（全部）</option>
              <option v-for="r in results" :key="r" :value="r">{{r}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条日志</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th v-for="c in cols" :key="c.key" :style="{width: c.width || 'auto'}">{{c.label}}</th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.id">
                  <td v-for="c in cols" :key="c.key">
                    <span v-if="c.tag" class="tag" :class="tagClass(r[c.key])">{{r[c.key]}}</span>
                    <span v-else-if="c.key === 'created_at'" class="muted">{{fmtTime(r[c.key])}}</span>
                    <span v-else-if="c.key === 'path'" style="font-family:Consolas,monospace;font-size:12px">{{r[c.key]}}</span>
                    <span v-else :class="{muted: !r[c.key]}">{{r[c.key] || '—'}}</span>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td :colspan="cols.length"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无日志数据'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  window.Pages['LogOverview'] = {
    components: { Chart, StatCard },
    data() { return { d: null }; },
    computed: {
      moduleOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_module || []).map(x => x.name), (this.d.by_module || []).map(x => x.value), { horizontal: true, color: '#1b5fdc', color2: '#60a5fa', labelWidth: 120 });
      },
      serviceOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_service || []).map(x => x.name), (this.d.by_service || []).map(x => x.value), { horizontal: true, color: '#0e9fb5', color2: '#5eead4', labelWidth: 140 });
      },
      dayOption() {
        if (!this.d) return {};
        return JS.lineOption([{ name: '登录次数', data: (this.d.by_day || []).map(x => x.value) }], { categories: (this.d.by_day || []).map(x => (x.name || '').slice(5)) });
      },
    },
    mounted() { this.load(); },
    methods: {
      fmtNum,
      async load() { try { this.d = await JS.api.get('/api/system/logs-overview'); } catch (e) {} },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>日志分析</b></div>
            <h2>日志分析</h2>
            <p>平台登录、操作、访问与服务调用日志的整体运行情况统计分析</p>
          </div>
        </div>
        <div class="grid grid-4" v-if="d">
          <StatCard label="登录次数" :value="d.summary.login_total" sub="次" icon="user" color="#1b5fdc" bg="#e8f0fe" :foot="'登录失败 <b class=\\'down\\'>' + d.summary.login_fail + '</b> 次'" />
          <StatCard label="操作日志" :value="d.summary.op_total" sub="条" icon="file" color="#0e9fb5" bg="#e0f5f8" foot="覆盖全部业务系统操作" />
          <StatCard label="访问日志" :value="d.summary.access_total" sub="条" icon="shield" color="#7c3aed" bg="#f1eafe" :foot="'越权拦截 <b class=\\'down\\'>' + d.summary.access_deny + '</b> 次'" />
          <StatCard label="服务调用" :value="d.summary.service_total" sub="次" icon="activity" color="#16a34a" bg="#e7f7ee" :foot="'调用失败 <b class=\\'down\\'>' + d.summary.service_fail + '</b> 次 · 平均耗时 <b>' + d.summary.avg_duration + '</b> ms'" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1.3fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">业务模块操作分布 <span class="sub">操作日志条数</span></h3>
            <Chart :option="moduleOption" :height="300" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">每日登录次数趋势 <span class="sub">次</span></h3>
            <Chart :option="dayOption" :height="300" />
          </div>
        </div>

        <div class="card card-pad mt-16" v-if="d">
          <h3 class="card-title">服务调用 TOP8 <span class="sub">按服务名称</span></h3>
          <Chart :option="serviceOption" :height="280" />
        </div>
      </div>`,
  };
})();
