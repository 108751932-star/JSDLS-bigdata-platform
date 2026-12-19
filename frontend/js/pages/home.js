/* ===== 门户首页 ===== */
window.Pages['Home'] = {
  components: { StatCard: Components.StatCard, Chart: Components.Chart, StatusTag: Components.StatusTag },
  data() {
    return { d: null, loading: true, tick: 0 };
  },
  computed: {
    hour() { return new Date().getHours(); },
    greet() { return this.hour < 12 ? '上午好' : this.hour < 18 ? '下午好' : '晚上好'; },
    trendOption() {
      if (!this.d) return {};
      const keys = ['归集量(亿条)', '共享调用量(万次)', '开放调用量(万次)'];
      const series = this.d.series.filter(s => keys.includes(s.name)).map(s => ({ name: s.name.replace(/\(.*\)/, ''), data: s.values }));
      return JS.lineOption(series, { categories: (this.d.series[0] || {}).periods || [] });
    },
    typeOption() {
      if (!this.d) return {};
      return JS.pieOption(this.d.type_dist.map(x => ({ name: x.name, value: x.value })), { colors: ['#1b5fdc', '#0e9fb5', '#7c3aed'] });
    },
    rankOption() {
      if (!this.d) return {};
      return JS.barOption(this.d.dept_rank.map(x => x.name), this.d.dept_rank.map(x => x.value), { horizontal: true, color: '#1b5fdc', color2: '#60a5fa' });
    },
    qualityOption() {
      if (!this.d) return {};
      return JS.barOption(this.d.quality.map(x => x.name.replace('省', '')), this.d.quality.map(x => x.value), { horizontal: true, color: '#0e9fb5', color2: '#5eead4', maxWidth: 14 });
    },
    cards() {
      const c = this.d ? this.d.cards : {};
      return [
        { label: '资源目录总数', value: c.catalog_total || 0, sub: '个', foot: '已上线 <b class="up">' + (c.catalog_online || 0) + '</b> 个 · 上线率 ' + (c.catalog_total ? Math.round(c.catalog_online / c.catalog_total * 100) : 0) + '%', icon: 'folder', color: '#1b5fdc', bg: '#e8f0fe', to: '/catalog/list' },
        { label: '共享申请', value: c.apply_total || 0, sub: '件', foot: '待审核 <b class="down">' + (c.apply_pending || 0) + '</b> 件', icon: 'swap', color: '#7c3aed', bg: '#f1eafe', to: '/share/approval' },
        { label: '累计归集数据量', value: JS.fmtNum(c.collect_rows || 0), sub: '条', foot: '覆盖 <b>' + (c.org_total || 0) + '</b> 家单位', icon: 'inbox', color: '#0e9fb5', bg: '#e0f5f8', to: '/collect/stats' },
        { label: '开放服务调用', value: JS.fmtNum(c.open_calls || 0), sub: '次', foot: '开放服务持续运行', icon: 'globe', color: '#16a34a', bg: '#e7f7ee', to: '/open/portal' },
        { label: '数据需求办结率', value: c.demand_total ? Math.round(c.demand_done / c.demand_total * 100) + '%' : '0%', sub: '', foot: '需求 <b>' + (c.demand_total || 0) + '</b> 项 · 已供给 <b class="up">' + (c.demand_done || 0) + '</b> 项', icon: 'target', color: '#d97706', bg: '#fef3e2', to: '/demand/stats' },
      ];
    },
  },
  mounted() { this.load(); },
  methods: {
    async load() {
      this.loading = true;
      try { this.d = await JS.api.get('/api/portal/overview'); } finally { this.loading = false; }
    },
    go(path) { JS.navigate(path); },
    async doneTodo(t) {
      try { await JS.api.post('/api/portal/todos/' + t.id + '/done'); JS.toast('待办已办结'); this.load(); } catch (e) {}
    },
    todoLink(t) {
      const map = { catalog: '/catalog/list', share: '/share/approval', demand: '/demand/list', evaluation: '/evaluation/appeals', collect: '/collect/tasks', objection: '/share/objections' };
      JS.navigate(map[t.biz_module] || '/home');
    },
  },
  template: `
    <div>
      <div class="hero">
        <div>
          <h2>{{greet}}，{{$root.user?.real_name}}！</h2>
          <p>今天是 {{new Date().toLocaleDateString('zh-CN', {year:'numeric', month:'long', day:'numeric', weekday:'long'})}} · 您当前有 {{d?.todos?.length || 0}} 项待办，{{d?.cards?.alert_open || 0}} 条告警待处理</p>
        </div>
        <div class="quick">
          <button class="qb" @click="go('/portal/resources')">资源申请</button>
          <button class="qb" @click="go('/catalog/list')">目录管理</button>
          <button class="qb" @click="go('/share/approval')">申请审批</button>
          <button class="qb" @click="go('/monitor/overview')">运行监控</button>
        </div>
      </div>

      <div class="grid grid-5 mt-16">
        <StatCard v-for="c in cards" :key="c.label" v-bind="c" @click="go(c.to)" style="cursor:pointer" />
      </div>

      <div class="grid mt-16" style="grid-template-columns: 2fr 1fr">
        <div class="card card-pad">
          <h3 class="card-title">平台运行趋势 <span class="sub">2026年 1-12月</span></h3>
          <Chart :option="trendOption" :height="290" />
        </div>
        <div class="card card-pad">
          <h3 class="card-title">共享资源类型分布 <span class="sub">已上线资源</span></h3>
          <Chart :option="typeOption" :height="290" />
        </div>
      </div>

      <div class="grid mt-16" style="grid-template-columns: 1fr 1.25fr 1fr">
        <div class="card card-pad">
          <h3 class="card-title">部门资源目录 TOP8 <span class="sub">已上线</span></h3>
          <Chart :option="rankOption" :height="290" />
        </div>
        <div class="card card-pad">
          <h3 class="card-title">我的待办 <span class="sub"><a href="#/portal/notices" @click.prevent="go('/home')">共 {{d?.todos?.length || 0}} 项</a></span></h3>
          <div v-if="d && d.todos.length">
            <div class="todo-item" v-for="t in d.todos" :key="t.id">
              <span class="dot" :class="{high: t.priority === '高'}"></span>
              <div class="grow">
                <div class="tt" @click="todoLink(t)">{{t.title}}</div>
                <div class="meta"><span>{{t.todo_type}}</span><span>{{t.org_name}}</span><span>截止 {{JS.fmtDate(t.due_at)}}</span></div>
              </div>
              <button class="btn btn-sm" @click="doneTodo(t)">办结</button>
            </div>
          </div>
          <div v-else class="empty"><div class="big">✓</div>暂无待办事项</div>
        </div>
        <div class="card card-pad">
          <h3 class="card-title">通知公告 <span class="sub"><a href="#/portal/notices" @click.prevent="go('/portal/notices')">更多 ›</a></span></h3>
          <div v-for="n in (d?.notices || [])" :key="n.id" class="todo-item" style="cursor:pointer" @click="go('/portal/notices?id=' + n.id)">
            <span class="dot" :class="{high: n.pinned}"></span>
            <div class="grow">
              <div class="tt ellipsis">{{n.title}}</div>
              <div class="meta"><span class="tag" :class="n.category === '政策法规' ? 'tag-purple' : (n.category === '工作动态' ? 'tag-cyan' : 'tag-blue')">{{n.category}}</span><span>{{JS.fmtDate(n.published_at)}}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid mt-16" style="grid-template-columns: 1fr 1fr 1.1fr">
        <div class="card card-pad">
          <h3 class="card-title">部门数据归集质量 <span class="sub">平均合格率 %</span></h3>
          <Chart :option="qualityOption" :height="270" />
        </div>
        <div class="card card-pad">
          <h3 class="card-title">待处理告警 <span class="sub"><a href="#/monitor/alerts" @click.prevent="go('/monitor/alerts')">告警中心 ›</a></span></h3>
          <div v-if="d && d.alerts.length">
            <div class="alert-item" v-for="a in d.alerts" :key="a.id">
              <span class="lv" :class="a.level"></span>
              <div class="grow">
                <div class="tt">{{a.rule_name}} <span class="tag" :class="'tag-'+JS.st('alert', a.status)[1]" style="margin-left:4px">{{JS.st('alert', a.status)[0]}}</span></div>
                <div class="cc">{{a.object}} · {{a.content}}</div>
              </div>
            </div>
          </div>
          <div v-else class="empty"><div class="big">✓</div>暂无告警</div>
        </div>
        <div class="card card-pad">
          <h3 class="card-title">目录状态分布 <span class="sub">全部目录</span></h3>
          <div class="rank-list" style="margin-top:6px">
            <div class="rank-item" v-for="s in (d?.status_dist || [])" :key="s.name">
              <span class="no">{{s.value}}</span>
              <span class="nm">{{JS.st('catalog', s.name)[0]}}</span>
              <div class="bar"><i :style="{width: (d.cards.catalog_total ? s.value / d.cards.catalog_total * 100 : 0) + '%'}"></i></div>
              <span class="val">{{d.cards.catalog_total ? Math.round(s.value / d.cards.catalog_total * 100) : 0}}%</span>
            </div>
          </div>
          <div class="flex-between mt-16" style="border-top:1px dashed var(--border);padding-top:12px">
            <span class="muted small">平台用户 / 接入应用</span>
            <span class="bold">{{d?.cards?.user_total || 0}} 人 · {{d?.cards?.org_total || 0}} 家单位</span>
          </div>
        </div>
      </div>
    </div>`,
};
