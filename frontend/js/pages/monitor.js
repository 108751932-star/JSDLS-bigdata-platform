/* ===== 数据运行监控系统：运行总览、告警中心、告警规则 ===== */
(function () {
  const { Chart, StatCard, Pager } = Components;
  const { fmtNum, fmtInt, fmtDate, fmtTime, st } = JS;

  window.Pages['MonitorOverview'] = {
    components: { Chart, StatCard },
    data() { return { d: null, timer: null }; },
    computed: {
      trendOption() {
        if (!this.d) return {};
        const keys = ['归集量(亿条)', '共享调用量(万次)', '开放调用量(万次)'];
        const series = (this.d.series || []).filter(s => keys.includes(s.name)).map(s => ({ name: s.name.replace(/\(.*\)/, ''), data: s.values }));
        return JS.lineOption(series, { categories: ((this.d.series || [])[0] || {}).periods || [] });
      },
      collectStatusOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.collect_status || []).map(x => ({ name: st('task', x.name)[0], value: x.value })), { colors: ['#94a3b8', '#3b82f6', '#16a34a', '#ef4444', '#f59e0b'] });
      },
      shareStatusOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.share_status || []).map(x => ({ name: st('shareTask', x.name)[0], value: x.value })), { colors: ['#16a34a', '#f59e0b', '#3b82f6'] });
      },
      typeOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.task_types || []).map(x => ({ name: x.name, value: x.value })), { ring: false });
      },
      deptQualityOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.dept_quality || []).map(x => x.name.replace('省', '')), (this.d.dept_quality || []).map(x => x.value), { horizontal: true, color: '#16a34a', color2: '#86efac', maxWidth: 14, yFmt: '{value}%' });
      },
      deptRowsOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.dept_rows || []).map(x => x.name.replace('省', '')), (this.d.dept_rows || []).map(x => x.value), { horizontal: true, color: '#1b5fdc', color2: '#60a5fa', yFmt: v => JS.fmtNum(v) });
      },
    },
    mounted() { this.load(); this.timer = setInterval(() => this.load(), 30000); },
    beforeUnmount() { if (this.timer) clearInterval(this.timer); },
    methods: {
      fmtNum, fmtTime, st,
      async load() { try { this.d = await JS.api.get('/api/monitor/overview'); } catch (e) {} },
      go(p) { JS.navigate(p); },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">运行监控 / <b>运行总览</b></div>
            <h2>运行监控总览</h2>
            <p>平台数据归集、共享交换、开放服务与接口调用运行态势实时监控（每 30 秒自动刷新）</p>
          </div>
          <div class="actions"><button class="btn" @click="load">立即刷新</button></div>
        </div>

        <div class="grid grid-5" v-if="d">
          <StatCard label="目录上线情况" :value="d.cards.catalog_online" sub="/ {{d.cards.catalog_total}} 个" icon="folder" color="#1b5fdc" bg="#e8f0fe" :foot="'上线率 <b class=\\'up\\'>' + (d.cards.catalog_total ? Math.round(d.cards.catalog_online / d.cards.catalog_total * 100) : 0) + '%</b>'" />
          <StatCard label="累计归集数据量" :value="fmtNum(d.cards.collect_rows)" sub="条" icon="inbox" color="#0e9fb5" bg="#e0f5f8" :foot="'执行中 <b>' + d.cards.collect_processing + '</b> 个 · 超期 <b class=\\'down\\'>' + d.cards.collect_overdue + '</b> 个'" />
          <StatCard label="共享任务" :value="d.cards.share_running" sub="个运行中" icon="flow" color="#16a34a" bg="#e7f7ee" :foot="'累计交换 <b>' + fmtNum(d.cards.share_rows) + '</b> 条'" />
          <StatCard label="接口调用成功率" :value="d.cards.exchange_success + '%'" icon="activity" color="#7c3aed" bg="#f1eafe" :foot="'开放服务累计调用 <b>' + fmtNum(d.cards.open_calls) + '</b> 次'" />
          <StatCard label="待处理告警" :value="d.cards.alert_open" sub="条" icon="bell" color="#dc2626" bg="#fdecec" :foot="'待处理质量问题 <b class=\\'down\\'>' + d.cards.issue_open + '</b> 项'" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 2fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">平台数据运行趋势 <span class="sub">2026年 1-12月</span></h3>
            <Chart :option="trendOption" :height="290" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">归集任务状态分布 <span class="sub">全部任务</span></h3>
            <Chart :option="collectStatusOption" :height="290" />
          </div>
        </div>

        <div class="grid grid-3 mt-16" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">共享任务运行状态 <span class="sub">全部任务</span></h3>
            <Chart :option="shareStatusOption" :height="250" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">归集数据类型分布 <span class="sub">按资源类型</span></h3>
            <Chart :option="typeOption" :height="250" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">部门数据质量合格率 <span class="sub">%</span></h3>
            <Chart :option="deptQualityOption" :height="250" />
          </div>
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1.2fr 1fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">开放服务调用 TOP8 <span class="sub">次</span></h3>
            <div class="table-wrap">
              <table class="data">
                <thead><tr><th>服务名称</th><th style="width:90px">提供部门</th><th style="width:90px">调用次数</th><th style="width:70px">状态</th></tr></thead>
                <tbody>
                  <tr v-for="s in d.service_top" :key="s.name">
                    <td class="ellipsis" style="max-width:200px" :title="s.name">{{s.name}}</td>
                    <td class="muted">{{s.provider_dept}}</td>
                    <td class="bold">{{fmtNum(s.calls)}}</td>
                    <td><span class="tag tag-green">{{s.status_code}}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="card card-pad">
            <h3 class="card-title">最新告警事件 <span class="sub"><a href="javascript:;" @click="go('/monitor/alerts')">告警中心 ›</a></span></h3>
            <div v-if="d.alerts.length">
              <div class="alert-item" v-for="a in d.alerts" :key="a.id">
                <span class="lv" :class="a.level"></span>
                <div class="grow">
                  <div class="tt">{{a.rule_name}} <span class="tag" :class="'tag-'+st('alert', a.status)[1]" style="margin-left:4px">{{st('alert', a.status)[0]}}</span></div>
                  <div class="cc">{{a.object}} · {{a.content}}</div>
                  <div class="cc">{{fmtTime(a.created_at)}}</div>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">✓</div>暂无告警事件</div>
          </div>
          <div class="card card-pad">
            <h3 class="card-title">待处理质量问题 <span class="sub"><a href="javascript:;" @click="go('/collect/quality')">质量问题 ›</a></span></h3>
            <div v-if="d.issues.length">
              <div class="alert-item" v-for="i in d.issues" :key="i.id">
                <span class="lv" :class="i.issue_count > 200 ? '紧急' : '一般'"></span>
                <div class="grow">
                  <div class="tt">{{i.dept_name}} · {{i.rule_name}}</div>
                  <div class="cc">{{i.table_name}}.{{i.field}} · 问题 {{fmtInt(i.issue_count)}} 条</div>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">✓</div>暂无质量问题</div>
          </div>
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">部门归集数据量 TOP10 <span class="sub">条</span></h3>
            <Chart :option="deptRowsOption" :height="280" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">部门质量合格率对比 <span class="sub">%</span></h3>
            <Chart :option="deptQualityOption" :height="280" />
          </div>
        </div>
      </div>`,
  };

  window.Pages['MonitorAlerts'] = {
    components: { Pager },
    data() {
      return {
        rows: [], total: 0, counts: {}, page: 1, size: 10, keyword: '', status: '', level: '', loading: false,
        tabs: [['', '全部'], ['open', '未处理'], ['acked', '已确认'], ['resolved', '已处置']],
        levels: ['紧急', '重要', '一般'],
      };
    },
    computed: { totalCount() { return Object.values(this.counts).reduce((a, b) => a + b, 0); } },
    mounted() { this.load(); },
    methods: {
      fmtTime, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/monitor/alerts', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status, level: this.level });
          this.rows = d.list; this.total = d.total; this.counts = d.counts || {};
        } finally { this.loading = false; }
      },
      setTab(s) { this.status = s; this.load(1); },
      reset() { this.keyword = ''; this.status = ''; this.level = ''; this.load(1); },
      async act(a, action, label) {
        try { await JS.api.post('/api/monitor/alerts/' + a.id + '/action?action=' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">运行监控 / <b>告警中心</b></div>
            <h2>告警中心</h2>
            <p>归集超期、质量异常、接口故障等告警事件的统一汇聚与处置跟踪</p>
          </div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="setTab(t[0])">
              {{t[1]}}<span class="cnt">{{t[0] === '' ? totalCount : (counts[t[0]] || 0)}}</span>
            </div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索告警内容 / 对象 / 规则" @keyup.enter="load(1)" />
            <select class="select" v-model="level" @change="load(1)">
              <option value="">告警级别（全部）</option>
              <option v-for="l in levels" :key="l" :value="l">{{l}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:160px">告警规则</th><th style="width:80px">级别</th><th style="width:170px">告警对象</th><th>告警内容</th>
                <th style="width:150px">发生时间</th><th style="width:90px">状态</th><th style="width:150px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="a in rows" :key="a.id">
                  <td class="bold">{{a.rule_name}}</td>
                  <td><span class="tag" :class="'tag-' + st('level', a.level)[1]">{{a.level}}</span></td>
                  <td>{{a.object}}</td>
                  <td class="muted">{{a.content}}</td>
                  <td class="muted">{{fmtTime(a.created_at)}}</td>
                  <td><span class="tag" :class="'tag-' + st('alert', a.status)[1]">{{st('alert', a.status)[0]}}</span></td>
                  <td class="ops">
                    <button v-if="a.status === 'open'" class="link-btn warn" @click="act(a, 'ack', '确认告警')">确认</button>
                    <button v-if="['open','acked'].includes(a.status)" class="link-btn ok" @click="act(a, 'resolve', '处置告警')">处置</button>
                    <span v-if="a.status === 'resolved'" class="muted small">已处置 {{fmtTime(a.resolved_at)}}</span>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="7"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无告警事件'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  window.Pages['MonitorRules'] = makeCrud({
    title: '告警规则', desc: '配置平台运行监控告警规则，按指标阈值触发不同级别告警并推送通知',
    entity: '告警规则', api: '/api/monitor/alert-rules', createText: '新增规则', pageSize: 20, search: false,
    columns: [
      { key: 'name', label: '规则名称', type: 'strong' },
      { key: 'metric', label: '监控指标' },
      { key: 'threshold', label: '触发阈值' },
      { key: 'level', label: '告警级别', type: 'tagtext', color: 'orange', width: '90px' },
      { key: 'channel', label: '通知渠道', width: '150px' },
      { key: 'enabled', label: '状态', type: 'tagtext', color: 'green', width: '80px', map: { 1: '启用', 0: '停用' } },
      { key: 'created_at', label: '创建时间', type: 'date', width: '110px' },
    ],
    formFields: [
      { key: 'name', label: '规则名称', required: true, full: true },
      { key: 'metric', label: '监控指标', type: 'select', options: ['接口调用成功率', '归集任务超期数', '数据质量合格率', '共享任务异常数', '服务响应时长(ms)', '目录更新及时率'].map(v => ({ value: v, label: v })), default: '接口调用成功率' },
      { key: 'threshold', label: '触发阈值', required: true, placeholder: '如：< 99%' },
      { key: 'level', label: '告警级别', type: 'select', options: ['紧急', '重要', '一般'].map(v => ({ value: v, label: v })), default: '一般' },
      { key: 'channel', label: '通知渠道', type: 'select', options: ['站内消息', '短信', '邮件', '站内消息、短信'].map(v => ({ value: v, label: v })), default: '站内消息' },
      { key: 'enabled', label: '是否启用', type: 'select', options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }], default: 1 },
    ],
  });
})();
